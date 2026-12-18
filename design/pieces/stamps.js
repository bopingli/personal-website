/* Stamp pad: rubber stamps inked unevenly (heavy edges, thin patches, bare specks, tilted pressure),
   overprinted with multiply so inks mix where they cross. */
(() => {
const S = window.Studio;
const TAU = Math.PI * 2;
const PAPER = '#fbf9f2';

/* stamp faces in a -1..1 box */
const SHAPES = {
  circle: p => p.arc(0, 0, 1, 0, TAU),
  ring: p => { p.arc(0, 0, 1, 0, TAU); p.moveTo(0.52, 0); p.arc(0, 0, 0.52, 0, TAU, true); },
  half: p => { p.moveTo(-1, 0.5); p.arc(0, 0.5, 1, Math.PI, 0); p.closePath(); },
  quarter: p => { p.moveTo(-0.8, 0.8); p.arc(-0.8, 0.8, 1.6, -Math.PI / 2, 0); p.closePath(); },
  triangle: p => { p.moveTo(0, -0.95); p.lineTo(0.98, 0.75); p.lineTo(-0.98, 0.75); p.closePath(); },
  square: p => p.rect(-0.82, -0.82, 1.64, 1.64),
  star: p => { for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = -Math.PI / 2 + i * Math.PI / 5; p[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a)); } p.closePath(); },
  plus: p => { p.rect(-0.3, -1, 0.6, 2); p.rect(-1, -0.3, 2, 0.6); },
  arch: p => { p.moveTo(-1, 0.45); p.arc(0, 0.45, 1, Math.PI, 0); p.lineTo(0.55, 0.45); p.arc(0, 0.45, 0.55, 0, Math.PI, true); p.closePath(); },
  flower: p => { for (let i = 0; i < 6; i++) { const a = i * TAU / 6, x = 0.52 * Math.cos(a), y = 0.52 * Math.sin(a); p.moveTo(x + 0.45, y); p.arc(x, y, 0.45, 0, TAU); } p.moveTo(0.42, 0); p.arc(0, 0, 0.42, 0, TAU); },
  wave: p => { const n = 48; for (let i = 0; i <= n; i++) { const x = -1 + 2 * i / n; p[i ? 'lineTo' : 'moveTo'](x, -0.2 + 0.24 * Math.sin(x * TAU)); } for (let i = n; i >= 0; i--) { const x = -1 + 2 * i / n; p.lineTo(x, 0.2 + 0.24 * Math.sin(x * TAU)); } p.closePath(); },
  dots: p => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { p.moveTo(i * 0.66 + 0.23, j * 0.66); p.arc(i * 0.66, j * 0.66, 0.23, 0, TAU); } },
  leaf: p => { p.moveTo(0, -1); p.quadraticCurveTo(0.95, 0, 0, 1); p.quadraticCurveTo(-0.95, 0, 0, -1); p.closePath(); },
  letter: null
};
const NAMES = Object.keys(SHAPES);
const paths = {};
for (const n of NAMES) if (SHAPES[n]) { const p = new Path2D(); SHAPES[n](p); paths[n] = p; }

/* print one impression onto ctx (device pixels). st: {shape, ch, x, y, size, rot, seed, ink} in css px; k = device scale */
const mask = document.createElement('canvas'), mctx = mask.getContext('2d', {willReadFrequently: true});
const noises = [S.noise(3), S.noise(5), S.noise(9)];
function impress(ctx, st, k) {
  const R = st.size / 2 * k, N = Math.ceil(R * 2.6) + 8, c = N / 2;
  mask.width = mask.height = N;
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.clearRect(0, 0, N, N);
  mctx.translate(c, c); mctx.rotate(st.rot);
  mctx.fillStyle = '#000';
  if (st.shape === 'letter') {
    mctx.font = `900 ${R * 2.1}px Archivo, "Arial Black", sans-serif`;
    mctx.textAlign = 'center'; mctx.textBaseline = 'alphabetic';
    mctx.fillText(st.ch || 'B', 0, R * 0.76);
  } else { mctx.scale(R, R); mctx.fill(paths[st.shape]); }
  const img = mctx.getImageData(0, 0, N, N), d = img.data, n = N * N, m = new Float32Array(n), b = new Float32Array(n), t = new Float32Array(n);
  for (let i = 0; i < n; i++) m[i] = d[i * 4 + 3] / 255;
  /* blur the mask a little: the difference shows where ink pools at the edges */
  const br = Math.max(1, Math.round(R * 0.05));
  for (let y = 0; y < N; y++) { let s = 0; for (let x = -br; x <= br; x++) s += m[y * N + Math.min(N - 1, Math.max(0, x))]; for (let x = 0; x < N; x++) { t[y * N + x] = s / (2 * br + 1); s += m[y * N + Math.min(N - 1, x + br + 1)] - m[y * N + Math.max(0, x - br)]; } }
  for (let x = 0; x < N; x++) { let s = 0; for (let y = -br; y <= br; y++) s += t[Math.min(N - 1, Math.max(0, y)) * N + x]; for (let y = 0; y < N; y++) { b[y * N + x] = s / (2 * br + 1); s += t[Math.min(N - 1, y + br + 1) * N + x] - t[Math.max(0, y - br) * N + x]; } }
  const r = S.rng(st.seed), ox = r() * 500, oy = r() * 500, ta = r() * TAU, tilt = 0.22 + r() * 0.2, tx = Math.cos(ta) * tilt, ty = Math.sin(ta) * tilt;
  const [ir, ig, ib] = S.rgb(st.ink), f = k / 2, [n1, n2, n3] = noises;
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const a = m[i];
    if (a === 0) { d[i * 4 + 3] = 0; continue; }
    const edge = Math.min(1, Math.max(0, (a - b[i]) * 3));
    const press = 1 + tx * (x - c) / R + ty * (y - c) / R;
    const blot = n2((x / f + ox) * 0.03, (y / f + oy) * 0.03), grain = n1((x / f + ox) * 0.55, (y / f + oy) * 0.55), speck = n3((x / f + oy) * 0.33, (y / f + ox) * 0.33);
    let cov = a * (0.7 + 0.3 * edge) * (0.8 + 0.2 * grain) * press * (blot < 0.3 ? 0.55 + blot * 1.5 : 1);
    if (speck > 0.8) cov *= 0.2;
    d[i * 4] = ir; d[i * 4 + 1] = ig; d[i * 4 + 2] = ib;
    d[i * 4 + 3] = Math.max(0, Math.min(1, cov * 0.96)) * 255;
  }
  mctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(mask, Math.round(st.x * k - c), Math.round(st.y * k - c));
  ctx.restore();
}
function paper(ctx, W, H) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
}
/* a small opening composition, in fractions of the sheet */
const OPENING = [
  ['circle', 0.72, 0.3, 0.3, 0, 'yellow'], ['ring', 0.72, 0.3, 0.42, 0, 'orange'], ['wave', 0.3, 0.72, 0.36, 0.05, 'blue'], ['wave', 0.55, 0.8, 0.36, -0.05, 'blue'],
  ['half', 0.24, 0.36, 0.3, 0, 'pink'], ['half', 0.31, 0.33, 0.2, 0, 'teal'], ['triangle', 0.48, 0.5, 0.16, 0.3, 'black'], ['dots', 0.86, 0.72, 0.14, 0, 'pink'],
  ['star', 0.12, 0.16, 0.1, 0.2, 'red'], ['leaf', 0.88, 0.5, 0.16, 0.9, 'green'], ['quarter', 0.1, 0.9, 0.22, 0, 'yellow'], ['flower', 0.5, 0.2, 0.12, 0, 'teal']
];

S.pieces.stamps = {
  mini(cv) {
    const ctx = cv.getContext('2d'), rnd = S.rng(S.seed()), inks = ['blue', 'pink', 'yellow', 'orange', 'teal', 'black', 'red', 'green'];
    let sz, n = 0, t = 0, fade = 0;
    const reset = () => { sz = S.size(cv); paper(ctx, sz.W, sz.H); n = 0; t = 0; fade = 0; };
    const one = () => {
      const m = Math.min(sz.w, sz.h), shape = NAMES[Math.floor(rnd() * (NAMES.length - 1))];
      impress(ctx, {shape, x: sz.w * (0.1 + rnd() * 0.8), y: sz.h * (0.12 + rnd() * 0.76), size: m * (0.14 + rnd() * 0.3), rot: rnd() * TAU, seed: S.seed(), ink: S.ink(inks[Math.floor(rnd() * inks.length)]).hex}, sz.d);
      n++;
    };
    reset();
    return {
      frame() {
        if (n < 18) { if (++t % 22 === 0) one(); }
        else if (++t > 18 * 22 + 160) {
          if (fade++ < 20) { ctx.save(); ctx.globalAlpha = 0.18; paper(ctx, sz.W, sz.H); ctx.restore(); } else reset();
        }
      },
      still() { while (n < 18) one(); },
      resize() { reset(); }
    };
  },

  full(stage, tray) {
    const ui = S.ui, h = S.h;
    const cv = h('canvas', {'aria-label': 'Sheet of paper. Tap to stamp.'}), ghost = h('canvas', {'aria-hidden': 'true'});
    ghost.style.pointerEvents = 'none';
    stage.append(cv, ghost);
    const ctx = cv.getContext('2d'), gctx = ghost.getContext('2d');
    let sz = S.size(cv), shape = 'circle', ch = 'B', ink = 'blue', size = 120, turn = 0, randomTurn = true, scatter = false;
    let list = [], hover = null, down = null, nextRot = 0, press = 0;
    const roll = () => { nextRot = randomTurn ? Math.random() * TAU : turn * Math.PI / 180; };
    roll();

    const redraw = () => { sz = S.size(cv); S.size(ghost); paper(ctx, sz.W, sz.H); for (const st of list) impress(ctx, {...st, x: st.x * sz.w, y: st.y * sz.h, size: st.size * Math.min(sz.w, sz.h)}, sz.d); };
    const add = (x, y) => {
      const m = Math.min(sz.w, sz.h), st = {shape, ch, x: x / sz.w, y: y / sz.h, size: size / m, rot: nextRot, seed: S.seed(), ink: S.ink(ink).hex};
      list.push(st);
      impress(ctx, {...st, x, y, size}, sz.d);
      roll(); press = 1; drawGhost();
    };
    const drawGhost = () => {
      const gz = S.size(ghost);
      gctx.setTransform(gz.d, 0, 0, gz.d, 0, 0);
      gctx.clearRect(0, 0, gz.w, gz.h);
      if (!hover) return;
      const s = size / 2 * (1 - press * 0.08);
      gctx.save();
      gctx.translate(hover[0], hover[1]); gctx.rotate(nextRot);
      gctx.setLineDash([5, 4]); gctx.lineWidth = 1.4; gctx.strokeStyle = 'rgba(29,29,27,.6)';
      if (shape === 'letter') { gctx.font = `900 ${s * 2.1}px Archivo, sans-serif`; gctx.textAlign = 'center'; gctx.strokeText(ch, 0, s * 0.76); }
      else { gctx.scale(s, s); gctx.lineWidth /= s; gctx.setLineDash([5 / s, 4 / s]); gctx.stroke(paths[shape]); }
      gctx.restore();
    };
    const tick = () => { if (press > 0) { press = Math.max(0, press - 0.12); drawGhost(); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);

    cv.addEventListener('pointermove', e => {
      const p = S.at(cv, e);
      hover = e.pointerType === 'mouse' ? p : null;
      if (down && scatter && Math.hypot(p[0] - down[0], p[1] - down[1]) > size * 0.8) { add(p[0], p[1]); down = p; }
      drawGhost();
    });
    cv.addEventListener('pointerleave', () => { hover = null; drawGhost(); });
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); const p = S.at(cv, e); down = p; add(p[0], p[1]); });
    const up = () => { down = null; };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);

    const undo = () => { if (list.length) { list.pop(); redraw(); } };
    addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('input')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '[' || e.key === ']') { size = Math.max(20, Math.min(300, size + (e.key === ']' ? 12 : -12))); sizeCtl.set(size); drawGhost(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); nextRot += (e.key === 'ArrowRight' ? 1 : -1) * Math.PI / 12; drawGhost(); }
      else if (shape === 'letter' && /^[\p{L}\p{N}&?!#@*]$/u.test(e.key)) { ch = e.key.toUpperCase(); letterIn.value = ch; drawGhost(); }
    });

    /* stamp faces drawn as little icons */
    const faces = ui.pick(NAMES.map(n => ({v: n, aria: n === 'letter' ? 'Letter' : n, title: n === 'letter' ? 'Letter stamp' : n[0].toUpperCase() + n.slice(1)})), shape, v => { shape = v; letterRow.hidden = v !== 'letter'; drawGhost(); }, 'btn face');
    faces.querySelectorAll('button').forEach(b => {
      if (b.dataset.v === 'letter') { b.textContent = 'Aa'; return; }
      const c = h('canvas', {width: 56, height: 56, style: 'width:28px;height:28px'}), x = c.getContext('2d');
      x.translate(28, 28); x.scale(22, 22); x.fillStyle = '#1d1d1b'; x.fill(paths[b.dataset.v]);
      b.append(c);
    });
    const letterIn = h('input', {type: 'text', id: 'letter', value: ch, maxlength: 2, 'aria-label': 'Letter on the stamp', autocomplete: 'off'});
    letterIn.addEventListener('input', () => { ch = (letterIn.value || 'B').toUpperCase(); drawGhost(); });
    const letterRow = h('label', {class: 'ctl', for: 'letter', hidden: true}, h('span', {}, 'Letter'), letterIn);
    const sizeCtl = ui.slider({label: 'Size', id: 'size', min: 20, max: 300, value: size, fmt: v => v + ' px', onInput: v => { size = v; drawGhost(); }});
    const turnCtl = ui.slider({label: 'Turn', id: 'turn', min: 0, max: 345, step: 15, value: 0, fmt: v => v + '°', onInput: v => { turn = v; if (randomTurn) { randomTurn = false; rt.setAttribute('aria-pressed', 'false'); } roll(); drawGhost(); }});
    const rt = ui.toggle('Random turn', true, v => { randomTurn = v; roll(); drawGhost(); }, 'random-turn');

    ui.group(tray, null, h('p', {class: 'hint'}, h('b', {}, 'Tap'), ' to stamp. Turn on ', h('b', {}, 'Scatter'), ' and drag to stamp a trail.'));
    ui.group(tray, 'Stamp', faces, letterRow);
    ui.group(tray, 'Ink pad', ui.inks(['blue', 'pink', 'yellow', 'orange', 'teal', 'red', 'green', 'mblue', 'black'], ink, v => { ink = v; }));
    ui.group(tray, 'Hand', sizeCtl, turnCtl, ui.row(rt, ui.toggle('Scatter', false, v => { scatter = v; }, 'scatter')));
    ui.group(tray, 'Paper', ui.row(ui.button('Undo', undo, {id: 'undo', quiet: true}), ui.button('New sheet', () => { list = []; redraw(); }, {id: 'clear', quiet: true}), ui.button('Save as PNG', () => S.save(cv, 'stamps'), {id: 'save'})));
    tray.insertAdjacentHTML('beforeend', '<style>.face{width:48px;padding:0;font:900 17px/1 Archivo,sans-serif}.face canvas{display:block}.face[aria-pressed=true] canvas{filter:invert(1)}</style>');

    const fontReady = document.fonts ? document.fonts.load('900 100px Archivo').catch(() => {}) : Promise.resolve();
    let lastW = 0, lastH = 0;
    new ResizeObserver(() => {
      if (stage.clientWidth === lastW && stage.clientHeight === lastH) return;
      const first = !lastW;
      lastW = stage.clientWidth; lastH = stage.clientHeight;
      if (first) {
        sz = S.size(cv);
        const m = Math.min(sz.w, sz.h), rr = S.rng(42);
        list = OPENING.map(([sh, x, y, s, rot, k]) => ({shape: sh, ch: 'B', x, y, size: s * Math.max(m, sz.w * 0.62) / m, rot: rot * TAU, seed: Math.floor(rr() * 1e9), ink: S.ink(k).hex}));
        fontReady.then(redraw);
      } else redraw();
    }).observe(stage);
  }
};
})();
