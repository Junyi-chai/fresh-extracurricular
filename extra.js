/* Fresh Extracurricular: the hero landscape, the chess film and the soft scroll reveals.
   Both canvases draw at most 30 frames a second, only while on screen, and hold still for reduced-motion users. */
(() => {
  'use strict';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('xc-js');

  // run(draw) calls draw(t) about 30 times a second while the canvas is on screen and the tab is visible
  function loop(canvas, draw) {
    let on = false, raf = 0, last = 0;
    const t0 = performance.now();
    const tick = now => {
      raf = 0;
      if (!on || document.hidden) return;
      if (now - last >= 33) { last = now; draw((now - t0) / 1000); }
      raf = requestAnimationFrame(tick);
    };
    const go = () => { if (on && !raf && !still) raf = requestAnimationFrame(tick); };
    new IntersectionObserver(es => { on = es[0].isIntersecting; go(); }).observe(canvas);
    document.addEventListener('visibilitychange', go);
    return () => draw(still ? 6 : (performance.now() - t0) / 1000);   // a one-off redraw (after a resize)
  }
  function fit(canvas, g) {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(r.width * d)); canvas.height = Math.max(1, Math.round(r.height * d));
    g.setTransform(d, 0, 0, d, 0, 0);
    return { w: r.width, h: r.height };
  }

  /* ---------- the hero: soft hills, a low sun and seeds drifting up ---------- */
  const sky = document.querySelector('[data-xc-sky]');
  if (sky) {
    const g = sky.getContext('2d');
    let W = 0, H = 0, mx = 0, tx = 0;
    const HILLS = [
      { base: .62, amp: [.05, .025, .012], f: [1.1, 2.6, 5.3], p: [0, 1.7, .4], v: .010, col: ['#d7ead0', '#cbe3c1'], par: 6 },
      { base: .70, amp: [.045, .02, .01], f: [1.5, 3.1, 6.2], p: [2.2, .3, 1.1], v: .016, col: ['#c3dfb6', '#b2d5a3'], par: 12 },
      { base: .78, amp: [.04, .02, .008], f: [1.9, 3.7, 7.4], p: [4.1, 2.5, .9], v: .024, col: ['#a8cf98', '#96c386'], par: 20 },
      { base: .87, amp: [.035, .015, .007], f: [2.3, 4.4, 8.8], p: [1.3, 3.6, 2.2], v: .034, col: ['#8dbd80', '#7aae70'], par: 30 },
    ];
    const seeds = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: .8 + Math.random() * 2.2, s: .006 + Math.random() * .014, sw: Math.random() * 6.28, tw: Math.random() * 6.28 }));
    const ridge = (L, x, t) => { let y = L.base; for (let i = 0; i < 3; i++) y += L.amp[i] * Math.sin(x * L.f[i] * 3.14 + L.p[i] + t * L.v * (i + 1) * 3); return y; };
    function draw(t) {
      g.clearRect(0, 0, W, H);
      tx += (mx - tx) * .05;
      // the sun and its light
      const sx = W * .78, sy = H * .26, R = Math.max(W, H) * .55;
      const glow = g.createRadialGradient(sx, sy, 0, sx, sy, R);
      glow.addColorStop(0, 'rgba(255,250,222,.95)'); glow.addColorStop(.12, 'rgba(255,246,206,.55)'); glow.addColorStop(.5, 'rgba(240,248,225,.12)'); glow.addColorStop(1, 'rgba(240,248,225,0)');
      g.fillStyle = glow; g.fillRect(0, 0, W, H);
      g.save(); g.translate(sx, sy); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const a = i * .9 + Math.sin(t * .05 + i) * .08 + 1.9;
        g.beginPath(); g.moveTo(0, 0);
        g.arc(0, 0, R * 1.4, a, a + .07 + .03 * Math.sin(t * .3 + i * 2));
        g.closePath(); g.fillStyle = `rgba(255,252,232,${.05 + .03 * Math.sin(t * .4 + i)})`; g.fill();
      }
      g.restore();
      g.fillStyle = 'rgba(255,253,240,.9)'; g.beginPath(); g.arc(sx, sy, Math.min(W, H) * .045, 0, 6.283); g.fill();
      // the hills, back to front
      for (const L of HILLS) {
        const off = tx * L.par;
        g.beginPath(); g.moveTo(-40, H);
        for (let x = -40; x <= W + 40; x += 16) g.lineTo(x + off, ridge(L, x / W, t) * H);
        g.lineTo(W + 40, H); g.closePath();
        const lg = g.createLinearGradient(0, H * (L.base - .06), 0, H); lg.addColorStop(0, L.col[0]); lg.addColorStop(1, L.col[1]);
        g.fillStyle = lg; g.fill();
      }
      // seeds of light drifting up
      for (const s of seeds) {
        const y = ((s.y - t * s.s) % 1 + 1) % 1, x = s.x + Math.sin(t * .4 + s.sw) * .012;
        const a = .35 + .35 * Math.sin(t * 1.3 + s.tw);
        g.fillStyle = `rgba(255,255,236,${a * (y < .15 ? y / .15 : 1)})`;
        g.beginPath(); g.arc(x * W + tx * 8, y * H, s.r, 0, 6.283); g.fill();
      }
    }
    const redraw = loop(sky, draw);
    const size = () => { ({ w: W, h: H } = fit(sky, g)); redraw(); };
    size(); addEventListener('resize', size);
    addEventListener('pointermove', e => { mx = (e.clientX / innerWidth - .5) * -1; }, { passive: true });
  }

  /* ---------- the chess film: a knight's tour, then three tactics, on a loop ---------- */
  const board = document.querySelector('[data-xc-chess]'), cap = document.querySelector('[data-xc-chess-cap]');
  if (board) {
    const g = board.getContext('2d');
    let W = 0, H = 0;
    const sq = s => [s.charCodeAt(0) - 97, +s[1] - 1];          // 'e4' -> [4, 3]
    const ease = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
    // Warnsdorff's rule gives a full knight's tour from b1
    const tour = (() => {
      const J = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], seen = new Set(), path = [[1, 0]];
      const ok = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8 && !seen.has(f * 8 + r);
      const deg = (f, r) => J.filter(([a, b]) => ok(f + a, r + b)).length;
      seen.add(8);
      for (let i = 1; i < 64; i++) {
        const [f, r] = path[i - 1];
        const next = J.map(([a, b]) => [f + a, r + b]).filter(([a, b]) => ok(a, b)).sort((p, q) => deg(...p) - deg(...q))[0];
        if (!next) break;
        seen.add(next[0] * 8 + next[1]); path.push(next);
      }
      return path;
    })();
    // each scene: pieces (white upper-case side 'w', black 'b'), one move, then arrows that light up
    const SCENES = [
      { cap: "The knight's tour", dur: 22 },
      { cap: 'Fork: one knight, two targets', dur: 7, pieces: [['w', 'N', 'd5'], ['b', 'K', 'g8'], ['b', 'R', 'c8'], ['b', 'P', 'g7'], ['b', 'P', 'h7'], ['w', 'K', 'g1']], move: ['d5', 'e7'], arrows: [['e7', 'g8'], ['e7', 'c8']] },
      { cap: "Pin: the knight can't move", dur: 7, pieces: [['w', 'B', 'f1'], ['b', 'N', 'c6'], ['b', 'K', 'e8'], ['w', 'K', 'g1']], move: ['f1', 'b5'], arrows: [['b5', 'e8']] },
      { cap: 'Back-rank mate', dur: 7, pieces: [['w', 'R', 'a1'], ['b', 'K', 'g8'], ['b', 'P', 'f7'], ['b', 'P', 'g7'], ['b', 'P', 'h7'], ['w', 'K', 'g1']], move: ['a1', 'a8'], arrows: [['a8', 'g8']] },
    ];
    const total = SCENES.reduce((s, x) => s + x.dur, 0);
    let shown = '';
    function piece(side, type, x, y, s, a = 1) {
      g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${Math.round(s * .78)}px "Segoe UI Symbol", "Apple Symbols", "Noto Sans Symbols 2", serif`;
      g.fillStyle = 'rgba(29,59,46,.18)'; g.fillText(GLYPH[type], x + s * .03, y + s * .06);
      g.lineWidth = s * .06; g.lineJoin = 'round';
      g.strokeStyle = side === 'w' ? '#1d3b2e' : '#f4f9f1'; g.strokeText(GLYPH[type], x, y);
      g.fillStyle = side === 'w' ? '#fbfdf7' : '#1d3b2e'; g.fillText(GLYPH[type], x, y);
      g.restore();
    }
    function arrow(x1, y1, x2, y2, s, a) {
      const ang = Math.atan2(y2 - y1, x2 - x1), hl = s * .32;
      const ex = x2 - Math.cos(ang) * s * .28, ey = y2 - Math.sin(ang) * s * .28;
      g.save(); g.globalAlpha = a; g.strokeStyle = '#e07a4f'; g.fillStyle = '#e07a4f'; g.lineWidth = s * .14; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(ex - Math.cos(ang) * hl * .6, ey - Math.sin(ang) * hl * .6); g.stroke();
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex - Math.cos(ang - .5) * hl, ey - Math.sin(ang - .5) * hl); g.lineTo(ex - Math.cos(ang + .5) * hl, ey - Math.sin(ang + .5) * hl); g.closePath(); g.fill();
      g.restore();
    }
    function draw(t) {
      g.clearRect(0, 0, W, H);
      const pad = Math.min(W, H) * .07, s = (Math.min(W, H) - pad * 2) / 8, ox = (W - s * 8) / 2, oy = (H - s * 8) / 2 - s * .15;
      const at = (f, r) => [ox + (f + .5) * s, oy + (7 - r + .5) * s];
      // the board, with a soft shadow and a gentle tilt of light
      g.save(); g.shadowColor = 'rgba(29,59,46,.25)'; g.shadowBlur = s * .8; g.shadowOffsetY = s * .25;
      g.fillStyle = '#f2f8ee'; g.fillRect(ox, oy, s * 8, s * 8); g.restore();
      for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
        g.fillStyle = (f + r) % 2 ? '#f2f8ee' : '#9cc490';
        g.fillRect(ox + f * s, oy + (7 - r) * s, s + .5, s + .5);
      }
      const shine = g.createLinearGradient(ox, oy, ox + s * 8, oy + s * 8);
      shine.addColorStop(0, 'rgba(255,255,255,.18)'); shine.addColorStop(.5, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(29,59,46,.06)');
      g.fillStyle = shine; g.fillRect(ox, oy, s * 8, s * 8);

      // which scene, and how far into it
      let u = (t % total), i = 0;
      while (u > SCENES[i].dur) { u -= SCENES[i].dur; i++; }
      const S = SCENES[i], fade = Math.min(1, u / .5, (S.dur - u) / .5);
      if (cap && shown !== S.cap) { shown = S.cap; cap.textContent = S.cap; }

      if (!S.pieces) {
        // the knight's tour: one hop every .34 s, a fading trail and the squares it has visited
        const k = Math.min(u / .34, tour.length - 1), n = Math.floor(k), w = ease(k - n);
        for (let j = 0; j <= n; j++) {
          const [x, y] = at(...tour[j]);
          const age = Math.max(0, 1 - (n - j) / 16); if (!age) continue;
          g.fillStyle = `rgba(63,115,83,${(.1 + .5 * age) * fade})`;
          g.beginPath(); g.arc(x, y, s * .09, 0, 6.283); g.fill();
        }
        g.save(); g.lineWidth = s * .05; g.lineJoin = 'round'; g.lineCap = 'round';
        for (let j = Math.max(1, n - 15); j <= n; j++) {
          const [x1, y1] = at(...tour[j - 1]), [x2, y2] = at(...tour[j]);
          g.strokeStyle = `rgba(63,115,83,${(.75 * (1 - (n - j) / 16)) * fade})`;
          g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        }
        g.restore();
        const a = at(...tour[n]), b = at(...tour[Math.min(n + 1, tour.length - 1)]);
        const x = a[0] + (b[0] - a[0]) * w, y = a[1] + (b[1] - a[1]) * w - Math.sin(w * Math.PI) * s * .35;
        piece('w', 'N', x, y, s, fade);
        return;
      }
      // a tactic: the pieces settle, one piece moves, then the arrows show the idea
      const [from, to] = S.move.map(sq), mv = ease(Math.min(1, Math.max(0, (u - 1.2) / .9)));
      for (const [side, type, where] of S.pieces) {
        let [f, r] = sq(where);
        if (where === S.move[0]) { f += (to[0] - f) * mv; r += (to[1] - r) * mv; }
        if (S.cap.startsWith('Back') && type === 'K' && side === 'b' && mv >= 1) {   // the mated king glows
          const [x, y] = at(f, r); g.fillStyle = `rgba(224,122,79,${.28 * fade})`; g.fillRect(x - s / 2, y - s / 2, s, s);
        }
        const [x, y] = at(f, r);
        piece(side, type, x, y, s, fade);
      }
      if (u > 2.3) {
        const la = Math.min(1, (u - 2.3) / .6) * fade * (.75 + .25 * Math.sin(u * 4));
        for (const [p, q] of S.arrows) { const A = at(...sq(p)), B = at(...sq(q)); arrow(A[0], A[1], B[0], B[1], s, la); }
      }
    }
    const redraw = loop(board, draw);
    const size = () => { ({ w: W, h: H } = fit(board, g)); redraw(); };
    size(); addEventListener('resize', size);
  }

  /* ---------- soft reveals ---------- */
  const rise = document.querySelectorAll('.xc-rise');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    rise.forEach(el => io.observe(el));
  } else rise.forEach(el => el.classList.add('in'));
})();
