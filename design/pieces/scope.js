/* XY scope: two signals plotted against each other on a phosphor screen, and (with sound on)
   played as stereo audio, left = X and right = Y, so what you hear is what you see. */
(() => {
const S = window.Studio;
const TAU = Math.PI * 2;
const BG = [7, 17, 11];
const BASE = 90;      /* Hz for "1" on the frequency knobs */
const LOOP = 80;      /* draw mode traces your line this many times a second */
const WAVES = {
  sine: p => Math.sin(TAU * p),
  triangle: p => 2 / Math.PI * Math.asin(Math.sin(TAU * p)),
  square: p => Math.tanh(10 * Math.sin(TAU * p)),
  saw: p => 2 * (p - Math.floor(p + 0.5))
};
const OSC = {sine: 'sine', triangle: 'triangle', square: 'square', saw: 'sawtooth'};

/* phosphor beam: slow parts glow brighter, fast jumps fade to faint lines */
function beam(ctx, pts, W, H, d, glow) {
  const s = Math.min(W, H) * 0.42, n = pts.length / 2, B = 6, parts = [];
  for (let b = 0; b < B; b++) parts.push(new Path2D());
  const all = new Path2D();
  let px = W / 2 + pts[0] * s, py = H / 2 - pts[1] * s;
  for (let i = 1; i < n; i++) {
    const x = W / 2 + pts[2 * i] * s, y = H / 2 - pts[2 * i + 1] * s, len = Math.hypot(x - px, y - py);
    const b = Math.min(B - 1, Math.floor(Math.min(1, 2.4 * d / (len + 0.4 * d)) * B));
    parts[b].moveTo(px, py); parts[b].lineTo(x, y);
    all.moveTo(px, py); all.lineTo(x, y);
    px = x; py = y;
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = 7 * d; ctx.strokeStyle = `rgba(60,255,130,${0.045 * glow})`; ctx.stroke(all);
  for (let b = 0; b < B; b++) { ctx.lineWidth = (1.1 + b * 0.14) * d; ctx.strokeStyle = `rgba(${70 + b * 22},255,${120 + b * 18},${0.1 + b * 0.17})`; ctx.stroke(parts[b]); }
  ctx.globalCompositeOperation = 'source-over';
}
const fadeTo = (ctx, W, H, a) => { ctx.fillStyle = `rgba(${BG},${a})`; ctx.fillRect(0, 0, W, H); };
function lissajous(fx, fy, ph, type, n = 1600) {
  const w = WAVES[type], pts = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) { const t = i / (n - 1); pts[2 * i] = w(fx * t + ph); pts[2 * i + 1] = w(fy * t); }
  return pts;
}
/* a drawn line as a closed loop of n evenly spaced points */
function loop(raw, n) {
  const m = raw.length / 2, acc = [0];
  for (let i = 1; i <= m; i++) { const j = i % m; acc.push(acc[i - 1] + Math.hypot(raw[2 * j] - raw[2 * i - 2], raw[2 * j + 1] - raw[2 * i - 1])); }
  const L = acc[m] || 1, out = new Float32Array(2 * n);
  for (let k = 0, i = 0; k < n; k++) {
    const t = k / n * L;
    while (i < m - 1 && acc[i + 1] < t) i++;
    const j = (i + 1) % m, f = (t - acc[i]) / ((acc[i + 1] - acc[i]) || 1);
    out[2 * k] = raw[2 * i] + (raw[2 * j] - raw[2 * i]) * f;
    out[2 * k + 1] = raw[2 * i + 1] + (raw[2 * j + 1] - raw[2 * i + 1]) * f;
  }
  return out;
}
function heart() {
  const n = 200, p = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) { const t = i / n * TAU; p[2 * i] = 16 * Math.sin(t) ** 3 / 17; p[2 * i + 1] = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.12; }
  return p;
}

S.pieces.scope = {
  mini(cv) {
    const ctx = cv.getContext('2d'), pairs = [[1, 2], [2, 3], [3, 4], [3, 5], [1, 3], [4, 5], [5, 6], [2, 5]], rnd = S.rng(S.seed());
    let sz = S.size(cv), ph = 0, k = Math.floor(rnd() * pairs.length), t = 0, type = 'sine';
    const draw = () => { fadeTo(ctx, sz.W, sz.H, 0.34); beam(ctx, lissajous(pairs[k][0], pairs[k][1], ph, type, 900), sz.W, sz.H, sz.d, 1); };
    ctx.fillStyle = `rgb(${BG})`; ctx.fillRect(0, 0, sz.W, sz.H);
    return {
      frame() {
        ph += 0.0022;
        if (++t > 420) { t = 0; k = (k + 1) % pairs.length; type = rnd() < 0.75 ? 'sine' : 'triangle'; }
        draw();
      },
      still() { ph = 0.13; for (let i = 0; i < 6; i++) draw(); },
      resize() { sz = S.size(cv); ctx.fillStyle = `rgb(${BG})`; ctx.fillRect(0, 0, sz.W, sz.H); }
    };
  },

  full(stage, tray) {
    const ui = S.ui, h = S.h;
    stage.classList.add('bare', 'scope-stage');
    const cv = h('canvas', {'aria-label': 'Oscilloscope screen'});
    const grat = h('div', {class: 'grat', 'aria-hidden': 'true'});
    grat.innerHTML = `<svg viewBox="0 0 100 80" preserveAspectRatio="none">${[...Array(9)].map((_, i) => `<line x1="${(i + 1) * 10}" y1="0" x2="${(i + 1) * 10}" y2="80"/>`).join('')}${[...Array(7)].map((_, i) => `<line x1="0" y1="${(i + 1) * 10}" x2="100" y2="${(i + 1) * 10}"/>`).join('')}${[...Array(49)].map((_, i) => `<line class="t" x1="${i * 2 + 2}" y1="39.2" x2="${i * 2 + 2}" y2="40.8"/>`).join('')}${[...Array(39)].map((_, i) => `<line class="t" x1="49.2" y1="${i * 2 + 2}" x2="50.8" y2="${i * 2 + 2}"/>`).join('')}</svg>`;
    const screen = h('div', {class: 'crt'}, cv, grat, h('div', {class: 'glass'}));
    const lamp = h('span', {class: 'lamp', 'aria-hidden': 'true'});
    const knobs = h('div', {class: 'knobs'});
    const panel = h('div', {class: 'panel'}, knobs);
    const plate = h('div', {class: 'plate'}, 'BL-28 ', h('span', {}, 'XY scope'));
    stage.append(h('div', {class: 'scope'}, h('div', {class: 'bezel'}, screen, plate), panel));
    const ctx = cv.getContext('2d');

    const st = {fx: 2, fy: 3, phase: 0, drift: 12, glow: 55, type: 'sine', mode: 'liss', sound: false};
    let sz = S.size(cv), ph = 0, last = performance.now(), drawn = heart(), pts = loop(drawn, 900), pen = null;

    /* ---- sound ---- */
    let ac = null, nodes = null;
    const stopSound = () => {
      if (!nodes) return;
      const n = nodes; nodes = null;
      n.g.gain.setTargetAtTime(0, ac.currentTime, 0.03);
      setTimeout(() => { try { n.srcs.forEach(s => s.stop()); n.g.disconnect(); } catch (e) {} }, 200);
    };
    const startSound = () => {
      stopSound();
      if (!st.sound) return;
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      ac.resume();
      const g = ac.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(0.11, ac.currentTime, 0.04);
      g.connect(ac.destination);
      if (st.mode === 'liss') {
        const merge = ac.createChannelMerger(2), ox = ac.createOscillator(), oy = ac.createOscillator(), dl = ac.createDelay(1);
        ox.type = oy.type = OSC[st.type];
        ox.frequency.value = BASE * st.fx + st.drift / 100 * 0.5;
        oy.frequency.value = BASE * st.fy;
        dl.delayTime.value = (st.phase / 360) / (BASE * st.fx);
        ox.connect(dl); dl.connect(merge, 0, 0); oy.connect(merge, 0, 1); merge.connect(g);
        ox.start(); oy.start();
        nodes = {g, ox, oy, dl, srcs: [ox, oy]};
      } else {
        const P = Math.round(ac.sampleRate / LOOP), buf = ac.createBuffer(2, P, ac.sampleRate), l = loop(pts, P), L = buf.getChannelData(0), R = buf.getChannelData(1);
        for (let i = 0; i < P; i++) { L[i] = l[2 * i] * 0.9; R[i] = l[2 * i + 1] * 0.9; }
        const src = ac.createBufferSource();
        src.buffer = buf; src.loop = true; src.connect(g); src.start();
        nodes = {g, srcs: [src]};
      }
      lamp.classList.add('on');
    };
    const tune = () => {
      if (!nodes || st.mode !== 'liss' || !nodes.ox) return;
      const t = ac.currentTime;
      nodes.ox.frequency.setTargetAtTime(BASE * st.fx + st.drift / 100 * 0.5, t, 0.02);
      nodes.oy.frequency.setTargetAtTime(BASE * st.fy, t, 0.02);
      nodes.dl.delayTime.setTargetAtTime((st.phase / 360) / (BASE * st.fx), t, 0.02);
      nodes.ox.type = nodes.oy.type = OSC[st.type];
    };

    /* ---- screen ---- */
    const frame = now => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      sz = S.size(cv);
      if (st.mode === 'liss') ph += dt * st.drift / 100 * 0.5;
      fadeTo(ctx, sz.W, sz.H, 1 - st.glow / 100 * 0.9);
      const p = st.mode === 'liss' ? lissajous(st.fx, st.fy, ph + st.phase / 360, st.type) : pen ? pen : pts;
      if (p.length >= 4) beam(ctx, p, sz.W, sz.H, sz.d, 1);
      requestAnimationFrame(frame);
    };
    ctx.fillStyle = `rgb(${BG})`; ctx.fillRect(0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);

    /* draw mode: your line becomes the signal */
    const toSig = e => { const [x, y] = S.at(cv, e), s = Math.min(cv.clientWidth, cv.clientHeight) * 0.42; return [(x - cv.clientWidth / 2) / s, -(y - cv.clientHeight / 2) / s]; };
    cv.addEventListener('pointerdown', e => {
      if (st.mode !== 'draw') { setMode('draw'); }
      cv.setPointerCapture(e.pointerId);
      const [x, y] = toSig(e);
      pen = new Float32Array([x, y]);
    });
    cv.addEventListener('pointermove', e => {
      if (!pen) return;
      const [x, y] = toSig(e), n = pen.length, lx = pen[n - 2], ly = pen[n - 1];
      if (Math.hypot(x - lx, y - ly) < 0.01) return;
      const next = new Float32Array(n + 2); next.set(pen); next[n] = x; next[n + 1] = y; pen = next;
    });
    const lift = () => {
      if (!pen) return;
      if (pen.length >= 8) { drawn = pen; pts = loop(drawn, 900); if (st.sound) startSound(); }
      pen = null;
    };
    cv.addEventListener('pointerup', lift);
    cv.addEventListener('pointercancel', lift);

    /* ---- controls on the instrument ---- */
    const kn = {
      fx: ui.knob({label: 'X freq', id: 'kx', min: 1, max: 9, value: st.fx, onInput: v => { st.fx = v; tune(); }}),
      fy: ui.knob({label: 'Y freq', id: 'ky', min: 1, max: 9, value: st.fy, onInput: v => { st.fy = v; tune(); }}),
      phase: ui.knob({label: 'Phase', id: 'kp', min: 0, max: 360, step: 5, value: st.phase, fmt: v => v + '°', onInput: v => { st.phase = v; tune(); }}),
      drift: ui.knob({label: 'Drift', id: 'kd', min: 0, max: 100, value: st.drift, onInput: v => { st.drift = v; tune(); }}),
      glow: ui.knob({label: 'Glow', id: 'kg', min: 0, max: 100, value: st.glow, onInput: v => { st.glow = v; }})
    };
    Object.values(kn).forEach(k => knobs.append(k));
    const icon = {sine: 'M2 12 C6 2 10 2 14 12 S22 22 26 12', triangle: 'M2 12 L8 3 L20 21 L26 12', square: 'M2 21 V3 H14 V21 H26 V3', saw: 'M2 21 L14 3 V21 L26 3'};
    const waves = ui.pick(Object.keys(WAVES).map(w => ({v: w, aria: w, title: w[0].toUpperCase() + w.slice(1)})), st.type, v => { st.type = v; tune(); }, 'btn wv');
    waves.querySelectorAll('button').forEach(b => { b.innerHTML = `<svg viewBox="0 0 28 24" width="28" height="24" aria-hidden="true"><path d="${icon[b.dataset.v]}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`; });
    const soundBtn = h('button', {class: 'rocker', type: 'button', id: 'sound', 'aria-pressed': 'false'}, lamp, 'Sound');
    soundBtn.addEventListener('click', () => {
      st.sound = !st.sound;
      soundBtn.setAttribute('aria-pressed', st.sound);
      if (st.sound) startSound(); else { stopSound(); lamp.classList.remove('on'); }
    });
    panel.append(h('div', {class: 'sw'}, h('span', {class: 'kl'}, 'Waveform'), waves), soundBtn);

    const modes = ui.pick([{v: 'liss', label: 'Two tones'}, {v: 'draw', label: 'Draw a shape'}], st.mode, v => setMode(v));
    const setMode = m => {
      st.mode = m; modes.set(m);
      panel.classList.toggle('dim', m === 'draw');
      hint.textContent = m === 'draw' ? 'Draw on the screen. Your line is traced 80 times a second; turn on Sound to hear it.' : 'Turn the knobs (drag up or down). Simple ratios like 2 : 3 draw still knots; Drift makes them turn.';
      if (st.sound) startSound();
    };
    const hint = h('p', {class: 'hint'});
    ui.group(tray, 'Signal', modes, hint);
    ui.group(tray, 'Shapes to try', ui.row(
      ui.button('2 : 3', () => { setMode('liss'); kn.fx.set(2); kn.fy.set(3); st.fx = 2; st.fy = 3; tune(); }, {quiet: true}),
      ui.button('3 : 4', () => { setMode('liss'); kn.fx.set(3); kn.fy.set(4); st.fx = 3; st.fy = 4; tune(); }, {quiet: true}),
      ui.button('5 : 6', () => { setMode('liss'); kn.fx.set(5); kn.fy.set(6); st.fx = 5; st.fy = 6; tune(); }, {quiet: true}),
      ui.button('Heart', () => { drawn = heart(); pts = loop(drawn, 900); setMode('draw'); }, {quiet: true})));
    ui.group(tray, null, h('p', {class: 'hint'}, 'Sound starts quiet. Headphones make the left and right channels obvious.'),
      ui.row(ui.button('Save as PNG', () => S.save(cv, 'scope'), {id: 'save'})));
    setMode('liss');
    addEventListener('pagehide', stopSound);

    tray.insertAdjacentHTML('beforeend', `<style>
.scope-stage{height:auto;min-height:0}
.scope{display:grid;grid-template-columns:minmax(0,1fr) 230px;gap:18px;background:#d9d5cb;border-radius:14px;padding:18px;box-shadow:var(--lift),inset 0 2px 0 rgba(255,255,255,.6),inset 0 -3px 0 rgba(0,0,0,.12);color:#2a2926}
.bezel{background:#2b2c2a;border-radius:12px;padding:16px 16px 10px;box-shadow:inset 0 2px 8px rgba(0,0,0,.6)}
.crt{position:relative;aspect-ratio:5/4;border-radius:20px;overflow:hidden;background:rgb(${BG});box-shadow:0 0 0 3px #111,inset 0 0 40px rgba(0,0,0,.9)}
.crt canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.grat,.glass{position:absolute;inset:0;pointer-events:none}.grat svg{width:100%;height:100%;display:block}
.grat line{stroke:rgba(170,225,190,.2);stroke-width:1;vector-effect:non-scaling-stroke}.grat line.t{stroke:rgba(170,225,190,.3)}
.glass{background:radial-gradient(120% 90% at 30% 15%,rgba(255,255,255,.09),transparent 45%),radial-gradient(closest-side,transparent 70%,rgba(0,0,0,.45))}
.plate{margin-top:10px;font:800 13px/1 Archivo,sans-serif;font-stretch:75%;color:#d9d5cb;letter-spacing:.06em}.plate span{font-weight:500;opacity:.7}
.panel{display:flex;flex-direction:column;gap:16px;align-items:stretch}.panel.dim .knob{opacity:.45}
.knobs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 8px}
.knob{display:grid;justify-items:center;gap:2px;cursor:ns-resize;touch-action:none;border-radius:10px;padding:4px 0;color:#2a2926;user-select:none}
.knob:focus-visible{outline:3px dashed #1d1d1b}.knob .kl{font-size:13px;font-weight:600}.knob .kv{font-size:12px;color:#6a675f;font-variant-numeric:tabular-nums}
.knob.turning .dial{opacity:.9}
.sw .kl{display:block;font-size:13px;font-weight:600;margin-bottom:6px}.wv{width:46px;padding:0;min-height:40px;box-shadow:0 3px 0 var(--ink)}.wv[aria-pressed=true]{background:#2b2c2a}
.rocker{display:flex;align-items:center;justify-content:center;gap:10px;min-height:48px;border-radius:10px;border:0;background:#2b2c2a;color:#f1efe8;font:600 15px/1 "Instrument Sans",sans-serif;cursor:pointer;box-shadow:0 4px 0 #111;transition:transform .08s,box-shadow .08s}
.rocker:active,.rocker[aria-pressed=true]{transform:translateY(3px);box-shadow:0 1px 0 #111}
.lamp{width:12px;height:12px;border-radius:50%;background:#5b1d17;box-shadow:inset 0 1px 2px rgba(0,0,0,.6)}.lamp.on{background:#ff5a3c;box-shadow:0 0 8px #ff5a3c,inset 0 -1px 2px rgba(0,0,0,.3)}
@media(max-width:1100px){.scope{grid-template-columns:minmax(0,1fr)}.knobs{grid-template-columns:repeat(5,minmax(0,1fr))}.panel{flex-direction:row;flex-wrap:wrap;align-items:end}.knobs{flex:1 1 100%}}
@media(max-width:520px){.knobs{grid-template-columns:repeat(3,minmax(0,1fr))}.scope{padding:12px}.bezel{padding:10px 10px 8px}}
</style>`);
  }
};
})();
