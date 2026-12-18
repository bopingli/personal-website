/* Harmonograph: a pen steered by fading pendulums. Each axis is a sum of two damped sine waves;
   near-integer frequency ratios make the knots, a small detune makes them turn as they shrink. */
(() => {
const S = window.Studio;
const PAPER = '#fbfaf4';
const RATIOS = ['1:1', '1:2', '2:3', '3:4', '3:5', '4:5', '1:3', '2:5'];
const WIDTHS = {fine: 0.8, medium: 1.3, bold: 2.2};

const make = (rnd, o = {}) => ({
  ratio: o.ratio || RATIOS[1 + Math.floor(rnd() * (RATIOS.length - 1))],
  detune: o.detune ?? +(0.15 + rnd() * 0.9).toFixed(2),
  decay: o.decay ?? Math.round(25 + rnd() * 45),
  spin: o.spin ?? (rnd() < 0.4 ? 0 : Math.round((rnd() - 0.5) * 70)),
  mix: o.mix ?? Math.round(rnd() * 60),
  seed: o.seed ?? S.seed()
});

/* the pen's path for a set of settings, in a -1..1 box */
function curve(P) {
  const [a, b] = P.ratio.split(':').map(Number), r = S.rng(P.seed), det = P.detune / 100;
  const j = () => 1 + (r() - 0.5) * 2 * det, ph = () => r() * Math.PI * 2;
  const f1 = a * j(), f2 = b * j(), f3 = b * j(), f4 = a * j(), p1 = ph(), p2 = ph(), p3 = ph(), p4 = ph();
  const d = 0.0007 + P.decay / 100 * 0.0065, A2 = P.mix / 100, n = 1 / (1 + A2), w = P.spin / 100 * 0.004;
  return {
    T: Math.min(5.2 / d, 6500),
    at(t, o) {
      const e = Math.exp(-d * t) * n;
      let x = (Math.sin(f1 * t + p1) + A2 * Math.sin(f2 * t + p2)) * e, y = (Math.sin(f3 * t + p3) + A2 * Math.sin(f4 * t + p4)) * e;
      if (w) { const c = Math.cos(w * t), s = Math.sin(w * t), X = x * c - y * s; y = x * s + y * c; x = X; }
      o.x = x; o.y = y;
    }
  };
}

/* draws a curve onto a canvas a little at a time */
function pen(cv, P, ink, width) {
  const ctx = cv.getContext('2d'), sz = S.size(cv), c = curve(P), dt = 0.02, o = {x: 0, y: 0};
  const R = Math.min(sz.w, sz.h) * 0.45, cx = sz.w / 2, cy = sz.h / 2;
  let t = 0;
  ctx.setTransform(sz.d, 0, 0, sz.d, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, sz.w, sz.h);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.78;
  c.at(0, o);
  const pos = {x: cx + o.x * R, y: cy + o.y * R};
  return {
    total: Math.ceil(c.T / dt),
    done: () => t >= c.T,
    pos,
    /* draw the next n points as one stroke */
    step(n) {
      if (t >= c.T) return;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      for (let i = 0; i < n && t < c.T; i++) {
        t += dt;
        c.at(t, o);
        pos.x = cx + o.x * R; pos.y = cy + o.y * R;
        ctx.lineTo(pos.x, pos.y);
      }
      ctx.stroke();
    },
    finish() { while (t < c.T) this.step(1500); }
  };
}

S.pieces.harmonograph = {
  mini(cv) {
    const rnd = S.rng(S.seed()), inks = ['#1d1d1b', '#0078bf', '#ff48b0', '#00838a', '#ff6c2f', '#3255a4'];
    let p, hold = 0, fade = 0, per = 1;
    const start = () => { p = pen(cv, make(rnd), inks[Math.floor(rnd() * inks.length)], 0.9); per = Math.ceil(p.total / 520); hold = 0; fade = 0; };
    start();
    return {
      frame() {
        if (!p.done()) p.step(per);
        else if (hold < 150) hold++;
        else if (fade < 24) {
          fade++;
          const ctx = cv.getContext('2d');
          ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = PAPER; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore();
        } else start();
      },
      still() { p.finish(); },
      resize() { start(); }
    };
  },

  full(stage, tray) {
    const ui = S.ui, h = S.h;
    const cv = h('canvas', {'aria-label': 'Harmonograph drawing'}), tip = h('canvas', {'aria-hidden': 'true'});
    stage.append(cv, tip);
    const speeds = {slow: 2400, normal: 820, fast: 260};
    let P = make(S.rng(S.seed())), ink = 'black', width = 'medium', speed = 'normal', p = null, raf = 0;

    /* settings live in the address, so a drawing can be shared */
    const q = new URLSearchParams(location.hash.slice(1));
    if (q.get('r') && RATIOS.includes(q.get('r'))) {
      P = {ratio: q.get('r'), detune: +q.get('t') || 0, decay: +q.get('d') || 0, spin: +q.get('s') || 0, mix: +q.get('m') || 0, seed: +q.get('n') || 1};
      if (q.get('i') && S.inks.some(k => k.id === q.get('i'))) ink = q.get('i');
      if (WIDTHS[q.get('w')]) width = q.get('w');
    }
    const remember = () => history.replaceState(null, '', '#' + new URLSearchParams({r: P.ratio, t: P.detune, d: P.decay, s: P.spin, m: P.mix, n: P.seed, i: ink, w: width}));

    const tctx = tip.getContext('2d');
    const drawTip = () => {
      const tz = S.size(tip);
      tctx.setTransform(tz.d, 0, 0, tz.d, 0, 0);
      tctx.clearRect(0, 0, tz.w, tz.h);
      if (!p || p.done()) return;
      tctx.fillStyle = 'rgba(0,0,0,.18)';
      tctx.beginPath(); tctx.arc(p.pos.x + 3, p.pos.y + 4, 6, 0, 7); tctx.fill();
      tctx.fillStyle = S.ink(ink).hex;
      tctx.beginPath(); tctx.arc(p.pos.x, p.pos.y, 4.5, 0, 7); tctx.fill();
      tctx.strokeStyle = '#fff'; tctx.lineWidth = 1.5; tctx.stroke();
    };
    const draw = animate => {
      cancelAnimationFrame(raf);
      remember();
      p = pen(cv, P, S.ink(ink).hex, WIDTHS[width]);
      if (!animate || S.reduced) { p.finish(); drawTip(); return; }
      const per = Math.ceil(p.total / speeds[speed]);
      const tick = () => { p.step(per); drawTip(); if (!p.done()) raf = requestAnimationFrame(tick); };
      tick();
    };
    let lastW = 0, lastH = 0;
    new ResizeObserver(() => { if (stage.clientWidth !== lastW || stage.clientHeight !== lastH) { lastW = stage.clientWidth; lastH = stage.clientHeight; draw(false); } }).observe(stage);

    const sliders = {};
    const setAll = () => {
      ratios.set(P.ratio);
      sliders.detune.set(P.detune); sliders.decay.set(P.decay); sliders.spin.set(P.spin); sliders.mix.set(P.mix);
    };
    const change = (k, v) => { P[k] = v; draw(false); };

    const copy = ui.button('Copy link', () => {
      const done = () => { copy.textContent = 'Link copied'; setTimeout(() => { copy.textContent = 'Copy link'; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(done, () => prompt('Copy this link', location.href));
      else prompt('Copy this link', location.href);
    }, {id: 'copy', quiet: true});
    ui.group(tray, null, h('p', {class: 'hint'}, 'A few pendulums and some friction. Change anything and it redraws at once.'),
      ui.row(ui.button('New drawing', () => { P = make(S.rng(S.seed())); setAll(); draw(true); }, {id: 'new'}),
        ui.button('Draw it again', () => draw(true), {id: 'again'})));
    const ratios = ui.pick(RATIOS.map(r => ({v: r, label: r.replace(':', ' : ')})), P.ratio, v => change('ratio', v));
    ui.group(tray, 'Frequency ratio', ratios);
    sliders.detune = ui.slider({label: 'Detune', id: 'detune', min: 0, max: 2, step: 0.05, value: P.detune, fmt: v => v.toFixed(2) + '%', onInput: v => change('detune', v)});
    sliders.decay = ui.slider({label: 'Friction', id: 'decay', min: 0, max: 100, value: P.decay, onInput: v => change('decay', v)});
    sliders.spin = ui.slider({label: 'Paper spin', id: 'spin', min: -100, max: 100, value: P.spin, onInput: v => change('spin', v)});
    sliders.mix = ui.slider({label: 'Second pendulum', id: 'mix', min: 0, max: 100, value: P.mix, fmt: v => v + '%', onInput: v => change('mix', v)});
    ui.group(tray, 'Pendulums', sliders.detune, sliders.decay, sliders.spin, sliders.mix);
    ui.group(tray, 'Pen',
      ui.inks(['black', 'blue', 'pink', 'teal', 'orange', 'red', 'mblue'], ink, v => { ink = v; draw(false); }),
      ui.pick([{v: 'fine', label: 'Fine'}, {v: 'medium', label: 'Medium'}, {v: 'bold', label: 'Bold'}], width, v => { width = v; draw(false); }));
    ui.group(tray, 'Pen speed', ui.pick([{v: 'slow', label: 'Slow'}, {v: 'normal', label: 'Normal'}, {v: 'fast', label: 'Fast'}], speed, v => { speed = v; }));
    ui.group(tray, null, ui.row(ui.button('Save as PNG', () => S.save(cv, 'harmonograph'), {id: 'save'}), copy));
    lastW = stage.clientWidth; lastH = stage.clientHeight;
    draw(true);
  }
};
})();
