(() => {
  const sequences = document.querySelectorAll('[data-landing-sequence]');
  const CONTACT_PROGRESS = 0.72;
  const OVERHEAD_PROGRESS = 0.98;
  const LEGACY_CONTACT_PROGRESS = 0.92;
  const FINAL_FOV = 32;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const mixHex = (from, to, amount) => {
    const channels = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
    const first = channels(from);
    const second = channels(to);
    return `#${first.map((value, index) => Math.round(mix(value, second[index], amount)).toString(16).padStart(2, '0')).join('')}`;
  };
  const BOARD_HALF_EXTENT = window.FiveLandingMesh?.boardHalfExtent ?? 5.65;
  const CONTACT_CAMERA_DISTANCE = 10.8;
  const CONTACT_CAMERA_PITCH = 9 * Math.PI / 180;
  let cachedContactKey = '';
  let cachedContactShot = null;
  const smooth = (a, b, value) => {
    const t = clamp((value - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function finalShot(canvasRect, frameRect) {
    const side = Math.max(1, Math.min(frameRect.width, frameRect.height));
    const distance = canvasRect.height * BOARD_HALF_EXTENT / (side * Math.tan(FINAL_FOV * Math.PI / 360));
    const centerX = frameRect.left + frameRect.width / 2;
    const centerY = frameRect.top + frameRect.height / 2;
    const offsetX = 2 * (centerX - canvasRect.left) / canvasRect.width - 1;
    const offsetY = 1 - 2 * (centerY - canvasRect.top) / canvasRect.height;
    const eyeZ = 0.001;
    return {
      eye: [0, Math.hypot(distance, eyeZ), eyeZ],
      target: [0, 0, 0],
      fov: FINAL_FOV,
      mobileFov: FINAL_FOV,
      stoneY: 0.14,
      tiltX: 0,
      tiltZ: 0,
      screenY: 0.5,
      mobileScreenY: 0.5,
      offsetX,
      offsetY,
      distance: Math.hypot(distance, eyeZ),
      elevation: Math.atan2(distance, eyeZ),
    };
  }

  function orbitShot(contact, final, progress, startOffsetX, startOffsetY) {
    const amount = smooth(CONTACT_PROGRESS, OVERHEAD_PROGRESS, progress);
    const contactDistance = Math.hypot(
      contact.eye[0] - contact.target[0],
      contact.eye[1] - contact.target[1],
      contact.eye[2] - contact.target[2],
    );
    const contactElevation = Math.atan2(contact.eye[1] - contact.target[1], contact.eye[2] - contact.target[2]);
    const distance = mix(contactDistance, final.distance, amount);
    const elevation = mix(contactElevation, final.elevation, amount);
    const targetY = mix(contact.target[1], 0, amount);
    const eye = [0, targetY + Math.sin(elevation) * distance, Math.cos(elevation) * distance];
    return {
      eye,
      target: [0, targetY, 0],
      fov: mix(contact.fov, FINAL_FOV, amount),
      stoneY: 0.14,
      tiltX: 0,
      tiltZ: 0,
      offsetX: mix(startOffsetX, final.offsetX, amount),
      offsetY: mix(startOffsetY, final.offsetY, amount),
      progress,
      paperReveal: amount,
    };
  }

  // Each shot is an absolute camera and actor pose. There is no accumulated
  // animation state, so scrolling back to any point reproduces the same frame.
  function verticalSlope(point, eyeY, eyeZ, pitch) {
    const eye = [0, eyeY, eyeZ];
    const target = [0, eyeY - Math.tan(pitch) * eyeZ, 0];
    const forwardY = target[1] - eye[1];
    const forwardZ = target[2] - eye[2];
    const forwardLength = Math.hypot(forwardY, forwardZ) || 1;
    const fY = forwardY / forwardLength;
    const fZ = forwardZ / forwardLength;
    const relativeY = point[1] - eye[1];
    const relativeZ = point[2] - eye[2];
    const depth = fY * relativeY + fZ * relativeZ;
    const projected = depth > 0
      ? (-fZ * relativeY + fY * relativeZ) / depth
      : 0;
    return { depth, projected };
  }

  function mobileOpeningFov(canvasWidth, canvasHeight) {
    // The full-bleed mobile canvas is taller than the old art slot. Preserve
    // the opening stone's former ~83% viewport width as that slot expands.
    const depth = 3.5;
    const desiredStoneWidth = canvasWidth * (325 / 390);
    const focalPixels = desiredStoneWidth * depth / 0.84;
    return 2 * Math.atan(canvasHeight / (2 * focalPixels)) * 180 / Math.PI;
  }

  function mobileFarEdgeY(canvasHeight) {
    const ratio = clamp(0.481 - (canvasHeight - 568) * 0.0000884, 0.44, 0.49);
    return canvasHeight * ratio;
  }

  function contactShot(mobile, canvasWidth, canvasHeight) {
    const cacheKey = `${mobile ? 'm' : 'd'}:${canvasWidth}x${canvasHeight}`;
    if (cacheKey === cachedContactKey && cachedContactShot) return cachedContactShot;
    const eyeZ = CONTACT_CAMERA_DISTANCE;
    const pitch = CONTACT_CAMERA_PITCH;
    const desiredStoneWidth = mobile
      ? Math.min(220, canvasWidth * 0.431)
      : clamp(canvasWidth * (240 / 1440), 220, 260);
    const farEdgeY = mobile ? mobileFarEdgeY(canvasHeight) : canvasHeight * 0.455;
    const frontEdgeY = mobile ? canvasHeight - 82 : canvasHeight - 100;
    const wantedSpan = frontEdgeY - farEdgeY;
    const farPoint = [0, 0, -BOARD_HALF_EXTENT];
    const frontPoint = [0, 0, BOARD_HALF_EXTENT];
    const stonePoint = [0, 0.14, 0];

    function frameAt(eyeY) {
      const stoneProjection = verticalSlope(stonePoint, eyeY, eyeZ, pitch);
      const farProjection = verticalSlope(farPoint, eyeY, eyeZ, pitch);
      const frontProjection = verticalSlope(frontPoint, eyeY, eyeZ, pitch);
      const focalPixels = desiredStoneWidth * stoneProjection.depth / 0.84;
      const span = focalPixels * (farProjection.projected - frontProjection.projected);
      const farDelta = -focalPixels * (farProjection.projected - stoneProjection.projected);
      return { focalPixels, span, farDelta };
    }

    // Solve the eye height so the board fills the gap from its far edge to
    // the front face while keeping the contact stone at the requested width.
    let lowEyeY = 0.35;
    let highEyeY = 2.0;
    for (let i = 0; i < 36; i += 1) {
      const midEyeY = (lowEyeY + highEyeY) / 2;
      if (frameAt(midEyeY).span < wantedSpan) lowEyeY = midEyeY;
      else highEyeY = midEyeY;
    }
    const eyeY = (lowEyeY + highEyeY) / 2;
    const frame = frameAt(eyeY);
    const fov = 2 * Math.atan(canvasHeight / (2 * frame.focalPixels)) * 180 / Math.PI;
    const screenY = clamp((farEdgeY - frame.farDelta) / canvasHeight, 0.35, 0.75);

    cachedContactKey = cacheKey;
    cachedContactShot = {
      at: LEGACY_CONTACT_PROGRESS,
      eye: [0, eyeY, eyeZ],
      target: [0, eyeY - Math.tan(pitch) * eyeZ, 0],
      fov,
      mobileFov: fov,
      stoneY: 0.14,
      tiltX: 0,
      tiltZ: 0,
      screenY,
      mobileScreenY: screenY,
    };
    return cachedContactShot;
  }

  function poseAt(progress, mobile, canvasWidth, canvasHeight, canvasRect, frameRect) {
    const t = clamp(progress, 0, 1);
    if (t > CONTACT_PROGRESS) {
      const contact = poseAt(CONTACT_PROGRESS, mobile, canvasWidth, canvasHeight, canvasRect, frameRect);
      const end = finalShot(canvasRect, frameRect);
      return orbitShot(contact, end, t, contact.offsetX ?? 0, contact.offsetY ?? 0);
    }

    // Keep the opening at its original timing, then compress only the descent
    // so the stone reaches its physical contact pose at 72%.
    const OPENING_END = 0.20;
    const legacyT = t <= OPENING_END
      ? t
      : OPENING_END + (t - OPENING_END) / (CONTACT_PROGRESS - OPENING_END)
        * (LEGACY_CONTACT_PROGRESS - OPENING_END);
    const openingFov = mobile ? mobileOpeningFov(canvasWidth, canvasHeight) : 21;
    const contactPose = contactShot(mobile, canvasWidth, canvasHeight);
    const shots = [
      {
        at: 0.00,
        eye: [0, 3.35, 3.50], target: [0, 3.35, 0], fov: 25, mobileFov: openingFov,
        stoneY: 3.12, tiltX: 0.46, tiltZ: -0.035,
        screenY: 0.35, mobileScreenY: 0.448,
      },
      {
        at: 0.20,
        eye: [0, 3.35, 3.55], target: [0, 3.35, 0], fov: 25, mobileFov: openingFov,
        stoneY: 3.02, tiltX: 0.30, tiltZ: 0.04,
        screenY: 0.43, mobileScreenY: 0.47,
      },
      {
        at: 0.65,
        eye: [0, 1.05, 10.80], target: [0, -0.66, 0], fov: 24, mobileFov: 31,
        stoneY: 0.68, tiltX: 0, tiltZ: 0,
        screenY: 0.52, mobileScreenY: 0.52,
      },
      contactPose,
    ];
    let left = shots[0];
    let right = shots[shots.length - 1];
    for (let i = 1; i < shots.length; i += 1) {
      if (legacyT <= shots[i].at) {
        left = shots[i - 1];
        right = shots[i];
        break;
      }
    }
    const phase = right.at === left.at ? 1 : smooth(left.at, right.at, legacyT);
    const vector = (key) => left[key].map((value, i) => mix(value, right[key][i], phase));
    const eye = vector('eye');
    const target = vector('target');
    const fov = (mobile
      ? mix(left.mobileFov ?? left.fov, right.mobileFov ?? right.fov, phase)
      : mix(left.fov, right.fov, phase));
    const stoneY = mix(left.stoneY, right.stoneY, phase);
    const mobileOpeningLift = mobile ? 0.5 * (1 - smooth(0.20, 0.65, legacyT)) : 0;
    eye[1] += mobileOpeningLift;
    target[1] += mobileOpeningLift;
    const liftedStoneY = stoneY + mobileOpeningLift;
    const forwardY = target[1] - eye[1];
    const forwardZ = target[2] - eye[2];
    const forwardLength = Math.hypot(forwardY, forwardZ) || 1;
    const fY = forwardY / forwardLength;
    const fZ = forwardZ / forwardLength;
    const relativeY = liftedStoneY - eye[1];
    const relativeZ = -eye[2];
    const depth = fY * relativeY + fZ * relativeZ;
    const projectedNdcY = depth > 0
      ? ((-fZ * relativeY + fY * relativeZ) / (depth * Math.tan(fov * Math.PI / 360)))
      : 0;
    const screenY = mobile
      ? mix(left.mobileScreenY ?? left.screenY, right.mobileScreenY ?? right.screenY, phase)
      : mix(left.screenY, right.screenY, phase);
    return {
      eye,
      target,
      fov,
      offsetX: 0,
      offsetY: 1 - 2 * screenY - projectedNdcY,
      stoneY: liftedStoneY,
      tiltX: mix(left.tiltX, right.tiltX, phase),
      tiltZ: mix(left.tiltZ, right.tiltZ, phase),
      progress: t,
      paperReveal: 0,
    };
  }

  sequences.forEach((sequence) => {
    const stage = sequence.querySelector('[data-landing-stage]');
    const canvas = sequence.querySelector('[data-landing-canvas]');
    if (!stage || !canvas) return;
    const back = sequence.querySelector('[data-landing-back]');
    const choices = sequence.querySelector('#play-choices');
    const boardFrame = sequence.querySelector('[data-landing-board-frame]');
    const skip = document.querySelector('.skip-link');
    const themeColor = document.querySelector('#landing-theme-color');

    let motionState = 'pending';
    sequence.dataset.motion = motionState;

    const stillQuery = window.matchMedia?.('(prefers-reduced-motion: reduce), (max-height: 540px)');
    let useStill = Boolean(stillQuery?.matches);
    let mesh = null;
    let frame = 0;
    let destroyed = false;
    let pausedForCache = false;
    let contextFailed = false;
    let resizeObserver = null;

    function setMotion(state) {
      if (motionState === state) return;
      motionState = state;
      sequence.dataset.motion = state;
      if (state === 'still') {
        sequence.style.setProperty('--paper-reveal', '1');
        sequence.style.setProperty('--opening-glow', '0');
        sequence.style.removeProperty('--tone-color');
        setThemeColor(true);
      }
    }

    function setThemeColor(isPaper) {
      if (!themeColor) return;
      const color = isPaper ? '#f5eee0' : '#172820';
      if (themeColor.content !== color) themeColor.content = color;
    }

    function updatePaperTone(reveal) {
      let tone = 'ivory';
      if (reveal >= 0.74) tone = 'paper';
      else if (reveal >= 0.46) tone = 'blend';
      // The pine-to-paper backdrop reaches a luminance of 0.18 here.
      // Both white and black clear 4.5:1 at this point.
      else if (reveal >= 0.403) tone = 'black';
      else if (reveal >= 0.32) tone = 'white';

      if (sequence.dataset.paperTone !== tone) sequence.dataset.paperTone = tone;
      if (tone === 'ivory') {
        sequence.style.setProperty('--tone-color', mixHex('#f3e5cb', '#ffffff', smooth(0.20, 0.32, reveal)));
      } else if (tone === 'blend') {
        sequence.style.setProperty('--tone-color', mixHex('#000000', '#26382d', smooth(0.46, 0.74, reveal)));
      } else {
        sequence.style.removeProperty('--tone-color');
      }
    }

    function scrollRange() {
      const start = sequence.getBoundingClientRect().top + window.scrollY;
      const stageHeight = stage.getBoundingClientRect().height;
      const travel = Math.max(0, sequence.offsetHeight - stageHeight);
      return { start, travel };
    }

    function currentProgress() {
      const { start, travel } = scrollRange();
      return travel > 0 ? clamp((window.scrollY - start) / travel, 0, 1) : 0;
    }

    function onBack(event) {
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const canReturn = window.navigation?.canGoBack || (window.history.length > 1 && Boolean(document.referrer));
      if (!canReturn) return;
      event.preventDefault();
      window.history.back();
    }

    function onSkip(event) {
      if (motionState !== 'active' || sequence.hasAttribute('data-landed') || !choices) return;
      event.preventDefault();
      const { start, travel } = scrollRange();
      window.scrollTo({ top: start + travel, behavior: 'instant' });
      cancelFrame();
      render(1);
      choices.focus({ preventScroll: true });
    }

    function sizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const mobile = window.innerWidth <= 840;
      const dprCap = mobile ? 1.5 : 2;
      const ratio = Math.min(window.devicePixelRatio || 1, dprCap);
      let width = Math.max(1, Math.round(rect.width * ratio));
      let height = Math.max(1, Math.round(rect.height * ratio));
      const maxPixels = mobile ? 900000 : 1700000;
      const scale = Math.min(1, Math.sqrt(maxPixels / (width * height)));
      width = Math.max(1, Math.floor(width * scale));
      height = Math.max(1, Math.floor(height * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      return {
        mobile,
        cssWidth: rect.width,
        cssHeight: rect.height,
        rect,
      };
    }

    function getBoardFrameRect(canvasRect) {
      const rect = boardFrame?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) return rect;

      // Keep the scene usable while old cached markup is being replaced.
      const side = Math.min(canvasRect.width, canvasRect.height) * 0.58;
      return {
        left: canvasRect.left + (canvasRect.width - side) / 2,
        top: canvasRect.top + canvasRect.height * 0.52,
        width: side,
        height: side,
        right: canvasRect.left + (canvasRect.width + side) / 2,
        bottom: canvasRect.top + canvasRect.height * 0.52 + side,
      };
    }

    function clearModeRail() {
      sequence.style.removeProperty('--mode-shift');
      sequence.style.removeProperty('--mode-width');
    }

    function updateModeRail(progress, framing, frameRect) {
      if (progress < CONTACT_PROGRESS || progress >= OVERHEAD_PROGRESS || !mesh?.projectBoardFrontEdge) {
        clearModeRail();
        return;
      }
      const frontEdge = mesh.projectBoardFrontEdge();
      if (!frontEdge) {
        clearModeRail();
        return;
      }

      const margin = framing.mobile ? 14 : 16;
      const stageWidth = stage.getBoundingClientRect().width;
      const maxWidth = Math.max(1, stageWidth - margin * 2);
      const finalWidth = Math.min(frameRect.width, maxWidth);
      const width = clamp(frontEdge.width, finalWidth, maxWidth);
      const railHeight = choices?.offsetHeight || (framing.mobile ? 80 : 96);
      const visibleY = clamp(frontEdge.centerY, 14, Math.max(14, window.innerHeight - railHeight - 3));
      sequence.style.setProperty('--mode-shift', `${(visibleY - frameRect.bottom).toFixed(2)}px`);
      sequence.style.setProperty('--mode-width', `${width.toFixed(2)}px`);
    }

    function keepBoardClearOfRules(shot, progress, framing) {
      if (progress <= CONTACT_PROGRESS || progress >= OVERHEAD_PROGRESS || !mesh?.projectBoardFarEdge) return;
      const rules = sequence.querySelector('.landing-intro')?.getBoundingClientRect();
      const farEdge = mesh.projectBoardFarEdge();
      if (!rules || !farEdge) return;
      const correction = rules.bottom + 6 - farEdge.centerY;
      if (correction <= 0) return;

      shot.offsetY -= 2 * correction / framing.cssHeight;
      mesh.draw(shot);
    }

    function ensureMesh() {
      if (mesh) return true;
      if (contextFailed || destroyed) return false;
      try {
        const renderer = window.FiveLandingMesh;
        if (!renderer || typeof renderer.create !== 'function') {
          throw new Error('Landing mesh renderer is unavailable');
        }
        mesh = renderer.create(canvas);
        if (!mesh || typeof mesh.draw !== 'function' || typeof mesh.dispose !== 'function') {
          throw new Error('Landing mesh renderer returned an invalid scene');
        }
        canvas.addEventListener('webglcontextlost', onContextLost, false);
        return true;
      } catch (error) {
        contextFailed = true;
        setMotion('still');
        console.warn('Landing scene could not start:', error);
        return false;
      }
    }

    function render(progress) {
      if (destroyed || pausedForCache || useStill || contextFailed) return false;
      const framing = sizeCanvas();
      if (!framing || !ensureMesh()) return false;
      try {
        const frameRect = getBoardFrameRect(framing.rect);
        const shot = poseAt(progress, framing.mobile, framing.cssWidth, framing.cssHeight, framing.rect, frameRect);
        const paperReveal = clamp(shot.paperReveal ?? 0, 0, 1);
        sequence.style.setProperty('--paper-reveal', paperReveal.toFixed(4));
        sequence.style.setProperty('--opening-glow', (1 - smooth(0, 0.34, paperReveal)).toFixed(4));
        updatePaperTone(paperReveal);
        mesh.draw(shot);
        keepBoardClearOfRules(shot, progress, framing);
        const landed = progress >= CONTACT_PROGRESS;
        const overhead = progress >= OVERHEAD_PROGRESS;
        sequence.toggleAttribute('data-landed', landed);
        sequence.toggleAttribute('data-overhead', overhead);
        setThemeColor(paperReveal >= 0.74);
        updateModeRail(progress, framing, frameRect);
        setMotion('active');
        return true;
      } catch (error) {
        contextFailed = true;
        clearModeRail();
        sequence.removeAttribute('data-landed');
        sequence.removeAttribute('data-overhead');
        disposeMesh();
        setMotion('still');
        console.warn('Landing scene stopped:', error);
        return false;
      }
    }

    function schedule() {
      if (destroyed || pausedForCache || useStill || contextFailed || frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        render(currentProgress());
      });
    }

    function cancelFrame() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
    }

    function disposeMesh() {
      canvas.removeEventListener('webglcontextlost', onContextLost);
      if (mesh) {
        try { mesh.dispose(); } catch (_) { /* A lost context may already be disposed. */ }
        mesh = null;
      }
    }

    function onContextLost(event) {
      event.preventDefault();
      contextFailed = true;
      cancelFrame();
      clearModeRail();
      sequence.removeAttribute('data-landed');
      sequence.removeAttribute('data-overhead');
      disposeMesh();
      setMotion('still');
    }

    function onMotionPreferenceChange(event) {
      useStill = event.matches;
      if (useStill) {
        cancelFrame();
        clearModeRail();
        sequence.removeAttribute('data-landed');
        sequence.removeAttribute('data-overhead');
        setMotion('still');
      } else if (!contextFailed) {
        render(currentProgress());
      }
    }

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      cancelFrame();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      resizeObserver?.disconnect();
      if (stillQuery?.removeEventListener) stillQuery.removeEventListener('change', onMotionPreferenceChange);
      else stillQuery?.removeListener?.(onMotionPreferenceChange);
      back?.removeEventListener('click', onBack);
      skip?.removeEventListener('click', onSkip);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      disposeMesh();
      clearModeRail();
      sequence.removeAttribute('data-landed');
      sequence.removeAttribute('data-overhead');
    }

    function onPageHide(event) {
      if (event.persisted) {
        pausedForCache = true;
        cancelFrame();
      } else {
        cleanup();
      }
    }

    function onPageShow(event) {
      if (!event.persisted || destroyed) return;
      pausedForCache = false;
      if (!useStill && !contextFailed) schedule();
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(schedule);
      resizeObserver.observe(canvas);
      resizeObserver.observe(stage);
      if (boardFrame) resizeObserver.observe(boardFrame);
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    if (stillQuery?.addEventListener) stillQuery.addEventListener('change', onMotionPreferenceChange);
    else stillQuery?.addListener?.(onMotionPreferenceChange);
    back?.addEventListener('click', onBack);
    skip?.addEventListener('click', onSkip);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);

    if (useStill) setMotion('still');
    else render(currentProgress());
  });
})();
