/* Light table: two transparencies printed with fine patterns. Slide or turn the top one and
   the beat between the two patterns shows up as big moving shapes (moiré). */
(() => {
const S = window.Studio;
const TAU = Math.PI * 2;
/* pattern tiles are drawn once per kind, spacing and ink, then reused every frame */
const tiles = new Map();
const tile = (key, s, draw) => {
  if (!tiles.has(key)) {
    const c = document.createElement('canvas');
    c.width = c.height = Math.max(2, Math.round(s));
    draw(c.getContext('2d'), c.width);
    if (tiles.size > 40) tiles.clear();
    tiles.set(key, c);
  }
  return tiles.get(key);
};
const PATTERNS = {
  rings: (c, s, R) => { c.lineWidth = s * 0.5; for (let r = s; r < R; r += s) { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); } },
  rays: (c, s, R) => { const n = Math.max(24, Math.round(TAU * R * 0.32 / s)); c.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * TAU, w = TAU / n * 0.25; c.moveTo(0, 0); c.arc(0, 0, R, a - w, a + w); c.closePath(); } c.fill(); },
  lines: (c, s, R) => { const ink = c.strokeStyle; c.fillStyle = c.createPattern(tile('l' + s + ink, s, (x, n) => { x.fillStyle = ink; x.fillRect(0, 0, n * 0.5, n); }), 'repeat'); c.fillRect(-R, -R, 2 * R, 2 * R); },
  grid: (c, s, R) => { const ink = c.strokeStyle; c.fillStyle = c.createPattern(tile('g' + s + ink, s, (x, n) => { x.fillStyle = ink; x.fillRect(0, 0, n * 0.34, n); x.fillRect(0, 0, n, n * 0.34); }), 'repeat'); c.fillRect(-R, -R, 2 * R, 2 * R); },
  dots: (c, s, R) => { const ink = c.strokeStyle; c.fillStyle = c.createPattern(tile('d' + s + ink, s, (x, n) => { x.fillStyle = ink; x.beginPath(); x.arc(n / 2, n / 2, n * 0.32, 0, TAU); x.fill(); }), 'repeat'); c.fillRect(-R, -R, 2 * R, 2 * R); },
  spiral: (c, s, R) => { c.lineWidth = s * 0.5; c.beginPath(); for (let t = 0, end = R / s * TAU; t < end; t += 0.06) { const r = s * t / TAU; c.lineTo(r * Math.cos(t), r * Math.sin(t)); } c.stroke(); }
};
const NAMES = Object.keys(PATTERNS);

/* one sheet of film: a pattern clipped to a rounded rectangle, centred at (x,y), turned by a */
function sheet(ctx, pat, x, y, a, w, h, s, ink) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(a);
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2, -h / 2, w, h, 6 * s / 8) : ctx.rect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = 'rgba(214,232,240,.22)'; ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(40,60,70,.28)'; ctx.stroke();
  ctx.clip();
  ctx.fillStyle = ctx.strokeStyle = ink;
  PATTERNS[pat](ctx, s, Math.hypot(w, h) / 2 + s);
  ctx.restore();
}
function table(ctx, W, H) {
  ctx.globalCompositeOperation = 'source-over';
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.62);
  g.addColorStop(0, '#fffefa'); g.addColorStop(1, '#ebe6da');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

S.pieces.moire = {
  mini(cv) {
    const ctx = cv.getContext('2d'), rnd = S.rng(S.seed()), pairs = [['rings', 'rings'], ['rays', 'rays'], ['lines', 'rings'], ['dots', 'dots'], ['grid', 'grid'], ['spiral', 'rings'], ['rays', 'lines']];
    let sz = S.size(cv), t = rnd() * 100, k = Math.floor(rnd() * pairs.length), age = 0;
    const draw = () => {
      const W = sz.W, H = sz.H, s = 5 * sz.d;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      table(ctx, W, H);
      sheet(ctx, pairs[k][0], W / 2, H / 2, 0, W * 0.92, H * 0.92, s, '#1d1d1b');
      ctx.globalCompositeOperation = 'multiply';
      sheet(ctx, pairs[k][1], W / 2 + Math.sin(t * 0.7) * W * 0.12, H / 2 + Math.sin(t * 0.53 + 1) * H * 0.1, Math.sin(t * 0.31) * 0.08, W * 0.92, H * 0.92, s, '#1d1d1b');
      ctx.globalCompositeOperation = 'source-over';
    };
    return {
      frame() { t += 0.008; if (++age > 600) { age = 0; k = (k + 1) % pairs.length; } draw(); },
      still() { t = 2; draw(); },
      resize() { sz = S.size(cv); draw(); }
    };
  },

  full(stage, tray) {
    const ui = S.ui, h = S.h, cv = h('canvas', {'aria-label': 'Light table with two transparencies. Drag to slide the top one.'});
    stage.append(cv);
    const ctx = cv.getContext('2d');
    const st = {bottom: 'rings', top: 'rings', spacing: 7, turn: 0, inks: false, drift: true};
    let pos = null, grab = null, t = 0, sz;
    const draw = () => {
      sz = S.size(cv);
      const W = sz.W, H = sz.H, s = st.spacing * sz.d;
      if (!pos) pos = [W * 0.58, H * 0.54];
      if (st.drift && !grab) { t += 0.006; pos = [W * (0.5 + Math.sin(t * 0.8) * 0.12), H * (0.5 + Math.sin(t * 0.6 + 1) * 0.1)]; }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      table(ctx, W, H);
      sheet(ctx, st.bottom, W / 2, H / 2, 0, W * 0.8, H * 0.84, s, st.inks ? '#0078bf' : '#1d1d1b');
      ctx.globalCompositeOperation = 'multiply';
      sheet(ctx, st.top, pos[0], pos[1], (st.turn + (st.drift && !grab ? Math.sin(t * 0.4) * 2 : 0)) * Math.PI / 180, W * 0.8, H * 0.84, s, st.inks ? '#ff48b0' : '#1d1d1b');
      ctx.globalCompositeOperation = 'source-over';
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);

    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      const [x, y] = S.at(cv, e);
      grab = [x * sz.d - pos[0], y * sz.d - pos[1]];
      if (st.drift) { st.drift = false; driftBtn.setAttribute('aria-pressed', 'false'); }
    });
    cv.addEventListener('pointermove', e => { if (!grab) return; const [x, y] = S.at(cv, e); pos = [x * sz.d - grab[0], y * sz.d - grab[1]]; });
    const drop = () => { grab = null; };
    cv.addEventListener('pointerup', drop);
    cv.addEventListener('pointercancel', drop);
    cv.addEventListener('wheel', e => { e.preventDefault(); st.turn = Math.max(-45, Math.min(45, st.turn + (e.deltaY > 0 ? 0.5 : -0.5))); turnCtl.set(st.turn); }, {passive: false});

    const pats = NAMES.map(n => ({v: n, label: n[0].toUpperCase() + n.slice(1)}));
    const driftBtn = ui.toggle('Drift by itself', true, v => { st.drift = v; }, 'drift');
    const turnCtl = ui.slider({label: 'Turn the top sheet', id: 'turn', min: -45, max: 45, step: 0.5, value: 0, fmt: v => v.toFixed(1) + '°', onInput: v => { st.turn = v; }});
    ui.group(tray, null, h('p', {class: 'hint'}, h('b', {}, 'Drag'), ' to slide the top sheet; scroll or use the slider to turn it. The smallest turn makes the biggest change.'), ui.row(driftBtn));
    ui.group(tray, 'Top sheet', ui.pick(pats, st.top, v => { st.top = v; }));
    ui.group(tray, 'Bottom sheet', ui.pick(pats, st.bottom, v => { st.bottom = v; }));
    ui.group(tray, 'Film', turnCtl, ui.slider({label: 'Line spacing', id: 'spacing', min: 4, max: 16, value: st.spacing, fmt: v => v + ' px', onInput: v => { st.spacing = v; }}),
      ui.row(ui.toggle('Blue and pink', false, v => { st.inks = v; }, 'inks')));
    ui.group(tray, null, ui.row(ui.button('Save as PNG', () => S.save(cv, 'moire'), {id: 'save'})));
  }
};
})();
