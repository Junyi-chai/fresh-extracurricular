(() => {
  const sequences = document.querySelectorAll('[data-landing-sequence]');
  const CONTACT_PROGRESS = 0.72;
  const OVERHEAD_PROGRESS = 0.86;
  const ORBIT_START_PROGRESS = 0.735;
  const WIN_REVEAL_START = 0.725;
  const WIN_REVEAL_END = 0.83;
  const PAPER_REVEAL_START = 0.75;
  const OVERTURE_FADE_START = 0.035;
  const OVERTURE_FADE_END = 0.18;
  const REPLAY_DURATION = 1400;
  const LEGACY_CONTACT_PROGRESS = 0.92;
  const FINAL_FOV = 32;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const BOARD_HALF_EXTENT = window.FiveLandingMesh?.boardHalfExtent ?? 5.65;
  const CONTACT_CAMERA_DISTANCE = 10.8;
  const CONTACT_CAMERA_PITCH = 13 * Math.PI / 180;
  const PUZZLE_REWARDS = {
    'finish-the-row': 5,
    'climb-the-file': 10,
    'close-the-gate': 15,
    'hold-the-file': 20,
    'crossroads': 30,
    'four-corners': 40,
  };
  const DIFFICULTY_LABELS = {
    beginner: 'Beginner',
    standard: 'Standard',
    challenge: 'Challenge',
  };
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
    const amount = smooth(ORBIT_START_PROGRESS, OVERHEAD_PROGRESS, progress);
    const paperReveal = smooth(PAPER_REVEAL_START, OVERHEAD_PROGRESS, progress);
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
      paperReveal,
      winReveal: smooth(WIN_REVEAL_START, WIN_REVEAL_END, progress),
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
    const desktopOpeningY = canvasHeight <= 760 ? 0.43 : canvasHeight <= 800 ? 0.415 : 0.385;
    const contactPose = contactShot(mobile, canvasWidth, canvasHeight);
    const shots = [
      {
        at: 0.00,
        eye: [0, 3.35, 3.50], target: [0, 3.35, 0], fov: 25, mobileFov: openingFov,
        stoneY: 3.12, tiltX: 0.46, tiltZ: -0.035,
        screenY: desktopOpeningY, mobileScreenY: 0.448,
      },
      {
        at: 0.20,
        eye: [0, 3.35, 3.55], target: [0, 3.35, 0], fov: 25, mobileFov: openingFov,
        stoneY: 3.02, tiltX: 0.30, tiltZ: 0.04,
        screenY: 0.43, mobileScreenY: 0.47,
      },
      {
        at: 0.65,
        eye: [0, 1.38, 10.60], target: [0, -0.52, 0], fov: 24, mobileFov: 31,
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
      winReveal: 0,
    };
  }

  sequences.forEach((sequence) => {
    const stage = sequence.querySelector('[data-landing-stage]');
    const canvas = sequence.querySelector('[data-landing-canvas]');
    if (!stage || !canvas) return;
    const back = sequence.querySelector('[data-landing-back]');
    const choices = sequence.querySelector('#play-choices');
    const boardFrame = sequence.querySelector('[data-landing-board-frame]');
    const fallbackCanvas = sequence.querySelector('[data-fallback-canvas]');
    const scrollDrop = sequence.querySelector('[data-scroll-drop]');
    const hero = sequence.querySelector('.landing-hero');
    const winRow = sequence.querySelector('.landing-win-row');
    const gutterThread = sequence.querySelector('[data-gutter-thread]');
    const gutterPath = sequence.querySelector('[data-gutter-thread-path]');
    const gutterNode = sequence.querySelector('[data-gutter-thread-node]');
    const computerMeta = sequence.querySelector('[data-computer-meta]');
    const puzzlesMeta = sequence.querySelector('[data-puzzles-meta]');
    const rulesOpen = sequence.querySelector('[data-rules-open]');
    const replayButtons = [...sequence.querySelectorAll('[data-win-replay]')];
    const rulesDialog = document.querySelector('[data-rules-dialog]');
    const rulesCloseButtons = rulesDialog ? [...rulesDialog.querySelectorAll('[data-rules-close]')] : [];
    const skip = document.querySelector('.skip-link');
    const themeColor = document.querySelector('#landing-theme-color');

    let motionState = 'pending';
    sequence.dataset.motion = motionState;

    const stillQuery = window.matchMedia?.('(prefers-reduced-motion: reduce), (max-height: 540px)');
    const finePointerQuery = window.matchMedia?.('(pointer: fine)');
    let useStill = Boolean(stillQuery?.matches);
    let mesh = null;
    let frame = 0;
    let tweenFrame = 0;
    let replayFrame = 0;
    let replaying = false;
    let parallaxFrame = 0;
    let targetParallaxX = 0;
    let targetParallaxY = 0;
    let currentParallaxX = 0;
    let currentParallaxY = 0;
    let destroyed = false;
    let pausedForCache = false;
    let contextFailed = false;
    let resizeObserver = null;
    let rulesScrollY = null;

    function hydrateModeMeta() {
      let storage = null;
      try { storage = window.localStorage; } catch (_) { storage = null; }
      if (!storage) return;

      if (computerMeta) {
        let level = 'standard';
        try {
          const saved = storage.getItem('fresh-five:difficulty');
          if (saved && saved in DIFFICULTY_LABELS) level = saved;
        } catch (_) { /* ignore */ }
        computerMeta.textContent = `vs. AI · ${DIFFICULTY_LABELS[level]}`;
      }

      if (puzzlesMeta) {
        let solvedCount = 0;
        let points = 0;
        try {
          const raw = JSON.parse(storage.getItem('fresh-five:solved') || '[]');
          if (Array.isArray(raw)) {
            const seen = new Set();
            for (const id of raw) {
              if (typeof id === 'string' && id in PUZZLE_REWARDS && !seen.has(id)) {
                seen.add(id);
                solvedCount += 1;
                points += PUZZLE_REWARDS[id];
              }
            }
          }
        } catch (_) { /* ignore malformed storage */ }

        const totalPuzzles = Object.keys(PUZZLE_REWARDS).length;
        if (solvedCount === 0) puzzlesMeta.textContent = '6 tactics · up to 115 pts';
        else if (solvedCount >= totalPuzzles) puzzlesMeta.textContent = `All ${totalPuzzles} solved · ${points} GIS pts`;
        else puzzlesMeta.textContent = `${solvedCount} / ${totalPuzzles} solved · ${points} GIS pts`;
      }
    }

    function drawFallbackBoard() {
      if (!fallbackCanvas || !boardFrame) return;
      const rect = boardFrame.getBoundingClientRect();
      const side = Math.max(240, Math.round((rect.width || 480) * Math.min(window.devicePixelRatio || 1, 2)));
      if (fallbackCanvas.width !== side || fallbackCanvas.height !== side) {
        fallbackCanvas.width = side;
        fallbackCanvas.height = side;
      }
      const ctx = fallbackCanvas.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, side, side);
      grad.addColorStop(0, '#e8cb91');
      grad.addColorStop(0.5, '#dfb977');
      grad.addColorStop(1, '#d6ae68');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, side, side);

      const scale = side / (BOARD_HALF_EXTENT * 2);
      const toPx = (coord) => (coord + BOARD_HALF_EXTENT) * scale;

      ctx.strokeStyle = 'rgba(67, 45, 22, 0.85)';
      for (let i = -5; i <= 5; i += 1) {
        const pos = toPx(i);
        ctx.lineWidth = Math.abs(i) === 5 ? Math.max(1.4, scale * 0.018) : Math.max(1, scale * 0.013);
        ctx.beginPath();
        ctx.moveTo(toPx(-5), pos);
        ctx.lineTo(toPx(5), pos);
        ctx.moveTo(pos, toPx(-5));
        ctx.lineTo(pos, toPx(5));
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(67, 45, 22, 0.9)';
      for (const [sx, sz] of [[0, 0], [-3, -3], [3, -3], [-3, 3], [3, 3]]) {
        ctx.beginPath();
        ctx.arc(toPx(sx), toPx(sz), Math.max(2, scale * 0.056), 0, Math.PI * 2);
        ctx.fill();
      }

      // Cinnabar winning diagonal (-2,-2)..(2,2)
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(246, 232, 200, 0.85)';
      ctx.lineWidth = scale * 0.18;
      ctx.beginPath();
      ctx.moveTo(toPx(-2), toPx(-2));
      ctx.lineTo(toPx(2), toPx(2));
      ctx.stroke();
      ctx.strokeStyle = '#922f25';
      ctx.lineWidth = scale * 0.11;
      ctx.beginPath();
      ctx.moveTo(toPx(-2), toPx(-2));
      ctx.lineTo(toPx(2), toPx(2));
      ctx.stroke();

      for (let k = -2; k <= 2; k += 1) {
        ctx.strokeStyle = 'rgba(246, 232, 200, 0.85)';
        ctx.lineWidth = scale * 0.085;
        ctx.beginPath();
        ctx.arc(toPx(k), toPx(k), scale * 0.47, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#922f25';
        ctx.lineWidth = scale * 0.052;
        ctx.beginPath();
        ctx.arc(toPx(k), toPx(k), scale * (k === 0 ? 0.485 : 0.47), 0, Math.PI * 2);
        ctx.stroke();
      }

      const stones = [...(window.FiveLandingMesh?.boardStones || []), [0, 0, 0]];
      const r = scale * 0.42;
      for (const [sx, sz, tone] of stones) {
        const cx = toPx(sx);
        const cy = toPx(sz);
        ctx.fillStyle = 'rgba(24, 15, 8, 0.34)';
        ctx.beginPath();
        ctx.arc(cx + scale * 0.03, cy + scale * 0.04, r * 1.02, 0, Math.PI * 2);
        ctx.fill();

        const stoneGrad = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.08, cx, cy, r);
        if (tone === 0) {
          stoneGrad.addColorStop(0, '#5a544d');
          stoneGrad.addColorStop(0.38, '#23201d');
          stoneGrad.addColorStop(1, '#090908');
        } else {
          stoneGrad.addColorStop(0, '#fffdf5');
          stoneGrad.addColorStop(0.58, '#f0e2c6');
          stoneGrad.addColorStop(1, '#c3b295');
        }
        ctx.fillStyle = stoneGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function setMotion(state) {
      if (motionState === state) return;
      motionState = state;
      sequence.dataset.motion = state;
      if (state === 'still') {
        sequence.style.setProperty('--paper-reveal', '1');
        sequence.style.setProperty('--opening-glow', '0');
        sequence.style.setProperty('--overture-opacity', '0');
        setThemeColor(true);
      }
    }

    function setThemeColor(isPaper) {
      if (!themeColor) return;
      const color = isPaper ? '#f5eee0' : '#172820';
      if (themeColor.content !== color) themeColor.content = color;
    }

    let paperToneKey = '';
    let paperToneThreshold = 0.64;

    function getPaperToneThreshold() {
      const rect = stage.getBoundingClientRect();
      const key = `${rect.width.toFixed(1)}x${rect.height.toFixed(1)}`;
      if (key === paperToneKey) return paperToneThreshold;

      const originX = rect.left + rect.width * 0.5;
      const originY = rect.top + rect.height * 0.48;
      let maxDistance = 0;
      for (const element of [back, rulesOpen]) {
        if (!element) continue;
        const box = element.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        for (const [x, y] of [[box.left, box.top], [box.right, box.top], [box.left, box.bottom], [box.right, box.bottom]]) {
          maxDistance = Math.max(maxDistance, Math.hypot(x - originX, y - originY));
        }
      }

      const stageSize = Math.max(rect.width, rect.height);
      // The solid paper core is 86% of the wash radius (100vmax). Flip the
      // masthead to ink once that core has fully covered it.
      paperToneThreshold = Math.max(0.62, maxDistance / (0.86 * stageSize) + 0.012);
      paperToneKey = key;
      return paperToneThreshold;
    }

    function updatePaperTone(reveal) {
      const tone = reveal >= getPaperToneThreshold() ? 'paper' : 'ivory';
      if (sequence.dataset.paperTone !== tone) sequence.dataset.paperTone = tone;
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
      if (motionState !== 'active' || sequence.hasAttribute('data-overhead') || !choices) return;
      event.preventDefault();
      cancelReplay();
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
      const dprCap = mobile ? 2 : 2.5;
      const ratio = Math.min(window.devicePixelRatio || 1, dprCap);
      let width = Math.max(1, Math.round(rect.width * ratio));
      let height = Math.max(1, Math.round(rect.height * ratio));
      const maxPixels = mobile ? 1400000 : 2800000;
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

    function updateGutterThread() {
      if (!gutterThread || !gutterPath || !gutterNode || !hero || !winRow || !boardFrame) return;
      const heroRect = hero.getBoundingClientRect();
      const rowRect = winRow.getBoundingClientRect();
      const frameRect = boardFrame.getBoundingClientRect();
      if (!heroRect.width || !rowRect.width || !frameRect.width) return;

      const visibleChildren = [...winRow.children]
        .filter((child) => getComputedStyle(child).display !== 'none')
        .map((child) => child.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height > 0);
      const contentRight = visibleChildren.length
        ? Math.max(...visibleChildren.map((rect) => rect.right))
        : rowRect.right;

      const startX = contentRight - heroRect.left + 14;
      const startY = rowRect.top - heroRect.top + rowRect.height / 2;
      const endX = frameRect.left - heroRect.left - 1;
      const endY = frameRect.top - heroRect.top + frameRect.height / 2;
      const dx = endX - startX;
      if (dx < 28) {
        gutterThread.style.opacity = '0';
        return;
      }

      const c1 = startX + dx * 0.42;
      const c2 = endX - dx * 0.42;
      gutterPath.setAttribute('d', `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${c1.toFixed(1)} ${startY.toFixed(1)} ${c2.toFixed(1)} ${endY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`);
      gutterNode.setAttribute('cx', endX.toFixed(1));
      gutterNode.setAttribute('cy', endY.toFixed(1));
      gutterThread.style.opacity = '';
    }

    function cancelReplay() {
      if (replayFrame) window.cancelAnimationFrame(replayFrame);
      replayFrame = 0;
      replaying = false;
      sequence.removeAttribute('data-replaying');
      boardFrame?.style.removeProperty('--replay-drop');
      boardFrame?.style.removeProperty('--replay-stone-opacity');
      for (const button of replayButtons) button.classList.remove('is-replaying');
    }

    function drawReplay(progress) {
      const framing = sizeCanvas();
      if (!framing || !ensureMesh()) return false;
      const frameRect = getBoardFrameRect(framing.rect);
      const base = poseAt(1, framing.mobile, framing.cssWidth, framing.cssHeight, framing.rect, frameRect);
      const p = clamp(progress, 0, 1);
      const dropPhase = clamp((p - 0.04) / 0.44, 0, 1);
      const drop = dropPhase * dropPhase;
      const landed = dropPhase >= 1;
      mesh.draw({
        ...base,
        hideActor: !landed,
        winReveal: smooth(0.46, 0.94, p),
      });
      if (boardFrame) {
        boardFrame.style.setProperty('--replay-drop', (1 - drop).toFixed(4));
        boardFrame.style.setProperty('--replay-stone-opacity', landed ? '0' : '1');
      }
      return true;
    }

    function playWinReplay() {
      if (destroyed || pausedForCache || useStill || contextFailed) return;
      if (motionState !== 'active' || !sequence.hasAttribute('data-overhead')) return;
      if (currentProgress() < OVERHEAD_PROGRESS - 0.002) return;

      cancelReplay();
      cancelFrame();
      if (!ensureMesh()) return;

      replaying = true;
      sequence.setAttribute('data-replaying', '');
      for (const button of replayButtons) button.classList.add('is-replaying');
      if (!drawReplay(0)) {
        cancelReplay();
        return;
      }

      const t0 = performance.now();
      const step = (now) => {
        if (!replaying || destroyed || pausedForCache || useStill || contextFailed) {
          cancelReplay();
          return;
        }
        const p = clamp((now - t0) / REPLAY_DURATION, 0, 1);
        if (!drawReplay(p)) {
          cancelReplay();
          return;
        }
        if (p < 1) {
          replayFrame = window.requestAnimationFrame(step);
          return;
        }
        replayFrame = 0;
        replaying = false;
        render(1);
        sequence.removeAttribute('data-replaying');
        boardFrame?.style.removeProperty('--replay-drop');
        boardFrame?.style.removeProperty('--replay-stone-opacity');
        for (const button of replayButtons) button.classList.remove('is-replaying');
      };
      replayFrame = window.requestAnimationFrame(step);
    }

    function onReplayClick(event) {
      event.preventDefault();
      playWinReplay();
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

    function renderStill() {
      if (destroyed || pausedForCache) return;
      cancelReplay();
      setMotion('still');
      sequence.removeAttribute('data-landed');
      sequence.setAttribute('data-overhead', '');
      if (!contextFailed) {
        const framing = sizeCanvas();
        if (framing && ensureMesh()) {
          try {
            const frameRect = getBoardFrameRect(framing.rect);
            const shot = poseAt(1, framing.mobile, framing.cssWidth, framing.cssHeight, framing.rect, frameRect);
            mesh.draw(shot);
            sequence.setAttribute('data-still-webgl', '');
            sequence.removeAttribute('data-fallback-2d');
            updateGutterThread();
            return;
          } catch (_) {
            contextFailed = true;
            disposeMesh();
          }
        }
      }
      sequence.removeAttribute('data-still-webgl');
      sequence.setAttribute('data-fallback-2d', '');
      drawFallbackBoard();
      updateGutterThread();
    }

    function render(progress) {
      if (destroyed || pausedForCache || useStill || contextFailed) return false;
      const framing = sizeCanvas();
      if (!framing || !ensureMesh()) {
        if (contextFailed) renderStill();
        return false;
      }
      try {
        sequence.removeAttribute('data-still-webgl');
        sequence.removeAttribute('data-fallback-2d');
        const frameRect = getBoardFrameRect(framing.rect);
        const shot = poseAt(progress, framing.mobile, framing.cssWidth, framing.cssHeight, framing.rect, frameRect);
        const restWeight = 1 - smooth(0, 0.14, progress);
        if (restWeight > 0) {
          shot.tiltX = (shot.tiltX ?? 0) - currentParallaxY * 0.035 * restWeight;
          shot.tiltZ = (shot.tiltZ ?? 0) + currentParallaxX * 0.045 * restWeight;
        }
        const paperReveal = clamp(shot.paperReveal ?? 0, 0, 1);
        const overtureOpacity = 1 - smooth(OVERTURE_FADE_START, OVERTURE_FADE_END, progress);
        sequence.style.setProperty('--paper-reveal', paperReveal.toFixed(4));
        sequence.style.setProperty('--opening-glow', (1 - smooth(0, 0.34, paperReveal)).toFixed(4));
        sequence.style.setProperty('--overture-opacity', overtureOpacity.toFixed(4));
        updatePaperTone(paperReveal);
        mesh.draw(shot);
        const landed = progress >= CONTACT_PROGRESS;
        const overhead = progress >= OVERHEAD_PROGRESS;
        sequence.toggleAttribute('data-landed', landed);
        sequence.toggleAttribute('data-overhead', overhead);
        setThemeColor(paperReveal >= getPaperToneThreshold());
        setMotion('active');
        if (overhead) updateGutterThread();
        return true;
      } catch (error) {
        contextFailed = true;
        sequence.removeAttribute('data-landed');
        sequence.removeAttribute('data-overhead');
        disposeMesh();
        renderStill();
        console.warn('Landing scene stopped:', error);
        return false;
      }
    }

    function cancelTween() {
      if (tweenFrame) window.cancelAnimationFrame(tweenFrame);
      tweenFrame = 0;
    }

    function animateProgress(fromProgress, toProgress, durationMs) {
      if (useStill || contextFailed || destroyed) return;
      cancelReplay();
      cancelTween();
      const { start, travel } = scrollRange();
      if (travel <= 0) return;
      const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
      const t0 = performance.now();
      window.scrollTo({ top: start + travel * fromProgress, behavior: 'instant' });
      render(fromProgress);

      const step = (now) => {
        if (destroyed || useStill || contextFailed) {
          tweenFrame = 0;
          return;
        }
        const elapsed = clamp((now - t0) / durationMs, 0, 1);
        const p = mix(fromProgress, toProgress, easeInOutCubic(elapsed));
        window.scrollTo({ top: start + travel * p, behavior: 'instant' });
        render(p);
        if (elapsed < 1) tweenFrame = window.requestAnimationFrame(step);
        else tweenFrame = 0;
      };
      tweenFrame = window.requestAnimationFrame(step);
    }

    function stepParallax() {
      parallaxFrame = 0;
      if (destroyed || pausedForCache || useStill || contextFailed) return;
      const p = currentProgress();
      if (p >= 0.14) {
        currentParallaxX = targetParallaxX;
        currentParallaxY = targetParallaxY;
        return;
      }
      currentParallaxX += (targetParallaxX - currentParallaxX) * 0.14;
      currentParallaxY += (targetParallaxY - currentParallaxY) * 0.14;
      render(p);
      if (Math.hypot(targetParallaxX - currentParallaxX, targetParallaxY - currentParallaxY) > 0.002) {
        parallaxFrame = window.requestAnimationFrame(stepParallax);
      } else {
        currentParallaxX = targetParallaxX;
        currentParallaxY = targetParallaxY;
      }
    }

    function scheduleParallax() {
      if (!parallaxFrame && !useStill && !contextFailed && !destroyed && currentProgress() < 0.14) {
        parallaxFrame = window.requestAnimationFrame(stepParallax);
      }
    }

    function onPointerMove(event) {
      if (!finePointerQuery?.matches || useStill || contextFailed) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetParallaxX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      targetParallaxY = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      scheduleParallax();

      if (boardFrame) {
        const frame = boardFrame.getBoundingClientRect();
        if (!frame.width || !frame.height) return;
        const inside = event.clientX >= frame.left && event.clientX <= frame.right
          && event.clientY >= frame.top && event.clientY <= frame.bottom;
        if (inside) {
          const x = clamp((event.clientX - frame.left) / frame.width, 0, 1) * 100;
          const y = clamp((event.clientY - frame.top) / frame.height, 0, 1) * 100;
          boardFrame.style.setProperty('--sheen-x', `${x.toFixed(1)}%`);
          boardFrame.style.setProperty('--sheen-y', `${y.toFixed(1)}%`);
        } else {
          boardFrame.style.setProperty('--sheen-x', '50%');
          boardFrame.style.setProperty('--sheen-y', '50%');
        }
      }
    }

    function onPointerLeave() {
      targetParallaxX = 0;
      targetParallaxY = 0;
      if (boardFrame) {
        boardFrame.style.setProperty('--sheen-x', '50%');
        boardFrame.style.setProperty('--sheen-y', '50%');
      }
      scheduleParallax();
    }

    function onStageClick(event) {
      if (useStill || contextFailed || motionState !== 'active' || rulesDialog?.open) return;
      if (currentProgress() >= OVERHEAD_PROGRESS) return;
      if (event.target.closest('a, button, dialog')) return;
      animateProgress(currentProgress(), 1, 1150);
    }

    function onDropClick(event) {
      event.preventDefault();
      animateProgress(currentProgress(), 1, 1150);
    }

    function lockPageScroll() {
      if (rulesScrollY !== null) return;
      rulesScrollY = window.scrollY;
      const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
      document.documentElement.style.setProperty('--scrollbar-compensation', `${scrollbarWidth}px`);
      document.documentElement.classList.add('rules-open');
    }

    function unlockPageScroll() {
      if (rulesScrollY === null) return;
      const previousY = rulesScrollY;
      rulesScrollY = null;
      document.documentElement.classList.remove('rules-open');
      document.documentElement.style.removeProperty('--scrollbar-compensation');
      if (Math.abs(window.scrollY - previousY) > 1) {
        window.scrollTo({ top: previousY, behavior: 'instant' });
      }
      schedule();
    }

    function onRulesDialogClose() {
      unlockPageScroll();
    }

    function onOpenRules() {
      if (!rulesDialog || rulesDialog.open) return;
      cancelReplay();
      lockPageScroll();
      if (typeof rulesDialog.showModal === 'function') rulesDialog.showModal();
      else rulesDialog.setAttribute('open', '');
    }

    function onCloseRules() {
      if (!rulesDialog) return;
      if (typeof rulesDialog.close === 'function') rulesDialog.close();
      else rulesDialog.removeAttribute('open');
      if (!rulesDialog.open) unlockPageScroll();
    }

    function onDialogClick(event) {
      if (event.target === rulesDialog) onCloseRules();
    }

    function schedule() {
      if (destroyed || pausedForCache || contextFailed || frame) return;
      if (replaying) cancelReplay();
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (useStill) renderStill();
        else render(currentProgress());
      });
    }

    function cancelFrame() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      if (parallaxFrame) window.cancelAnimationFrame(parallaxFrame);
      parallaxFrame = 0;
      cancelTween();
      cancelReplay();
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
      sequence.removeAttribute('data-landed');
      sequence.removeAttribute('data-overhead');
      disposeMesh();
      renderStill();
    }

    function onMotionPreferenceChange(event) {
      useStill = event.matches;
      if (useStill) {
        cancelFrame();
        renderStill();
      } else if (!contextFailed) {
        sequence.removeAttribute('data-still-webgl');
        sequence.removeAttribute('data-fallback-2d');
        render(currentProgress());
      }
    }

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      cancelFrame();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('wheel', cancelTween);
      window.removeEventListener('touchstart', cancelTween);
      window.removeEventListener('storage', hydrateModeMeta);
      resizeObserver?.disconnect();
      if (stillQuery?.removeEventListener) stillQuery.removeEventListener('change', onMotionPreferenceChange);
      else stillQuery?.removeListener?.(onMotionPreferenceChange);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerleave', onPointerLeave);
      stage.removeEventListener('click', onStageClick);
      scrollDrop?.removeEventListener('click', onDropClick);
      rulesOpen?.removeEventListener('click', onOpenRules);
      rulesDialog?.removeEventListener('click', onDialogClick);
      rulesDialog?.removeEventListener('close', onRulesDialogClose);
      for (const btn of rulesCloseButtons) btn.removeEventListener('click', onCloseRules);
      for (const button of replayButtons) button.removeEventListener('click', onReplayClick);
      back?.removeEventListener('click', onBack);
      skip?.removeEventListener('click', onSkip);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      unlockPageScroll();
      disposeMesh();
      sequence.removeAttribute('data-landed');
      sequence.removeAttribute('data-overhead');
      sequence.removeAttribute('data-still-webgl');
      sequence.removeAttribute('data-fallback-2d');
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
      hydrateModeMeta();
      if (useStill) renderStill();
      else if (!contextFailed) schedule();
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(schedule);
      resizeObserver.observe(canvas);
      resizeObserver.observe(stage);
      if (boardFrame) resizeObserver.observe(boardFrame);
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('wheel', cancelTween, { passive: true });
    window.addEventListener('touchstart', cancelTween, { passive: true });
    window.addEventListener('storage', hydrateModeMeta);
    if (stillQuery?.addEventListener) stillQuery.addEventListener('change', onMotionPreferenceChange);
    else stillQuery?.addListener?.(onMotionPreferenceChange);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerleave', onPointerLeave);
    stage.addEventListener('click', onStageClick);
    scrollDrop?.addEventListener('click', onDropClick);
    rulesOpen?.addEventListener('click', onOpenRules);
    rulesDialog?.addEventListener('click', onDialogClick);
    rulesDialog?.addEventListener('close', onRulesDialogClose);
    for (const btn of rulesCloseButtons) btn.addEventListener('click', onCloseRules);
    for (const button of replayButtons) button.addEventListener('click', onReplayClick);
    back?.addEventListener('click', onBack);
    skip?.addEventListener('click', onSkip);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);

    hydrateModeMeta();
    if (useStill) renderStill();
    else render(currentProgress());

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (destroyed) return;
        if (useStill || sequence.hasAttribute('data-overhead')) updateGutterThread();
      }).catch(() => { /* The thread is decorative; ignore font loading failures. */ });
    }
  });
})();
