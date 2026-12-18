/* studio.js: shared helpers for design.boping.li (inks, random numbers, canvas sizing, the little UI kit) */
(() => {
const S = window.Studio = window.Studio || {};
S.pieces = S.pieces || {};

/* Riso ink colours, by their Riso names */
S.inks = [
  {id: 'blue', name: 'Blue', hex: '#0078bf'},
  {id: 'pink', name: 'Fluorescent Pink', hex: '#ff48b0'},
  {id: 'yellow', name: 'Yellow', hex: '#ffe800'},
  {id: 'orange', name: 'Orange', hex: '#ff6c2f'},
  {id: 'teal', name: 'Teal', hex: '#00838a'},
  {id: 'red', name: 'Bright Red', hex: '#f15060'},
  {id: 'green', name: 'Green', hex: '#00a95c'},
  {id: 'mblue', name: 'Medium Blue', hex: '#3255a4'},
  {id: 'aqua', name: 'Aqua', hex: '#5ec8e5'},
  {id: 'sun', name: 'Sunflower', hex: '#ffb511'},
  {id: 'black', name: 'Black', hex: '#1d1d1b'}
];
S.ink = id => S.inks.find(i => i.id === id) || S.inks[0];
S.rgb = hex => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/* seeded random numbers (mulberry32) and smooth 2D value noise */
S.rng = seed => {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};
S.noise = seed => {
  const r = S.rng(seed), p = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) p[i] = r();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
    const a = p[y0 | x0], b = p[y0 | x1], c = p[y1 | x0], d = p[y1 | x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
};
S.seed = () => (Math.random() * 1e9) >>> 0;

S.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
S.dpr = () => Math.min(2, window.devicePixelRatio || 1);
/* match a canvas's pixels to its layout size; returns css size (w,h) and the scale d */
S.size = cv => {
  const d = S.dpr(), w = cv.clientWidth || 1, h = cv.clientHeight || 1;
  const W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  return {w, h, d, W, H};
};
S.save = (cv, name) => {
  cv.toBlob(b => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = name + '.png';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
};
/* pointer position in a canvas's css pixels */
S.at = (cv, e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.clientWidth / r.width, (e.clientY - r.top) * cv.clientHeight / r.height]; };

/* mat colour, shared by every page */
S.mats = [
  {id: 'green', name: 'Green', hex: '#2d6a4f'},
  {id: 'blue', name: 'Blue', hex: '#24557f'},
  {id: 'graphite', name: 'Graphite', hex: '#323538'},
  {id: 'pink', name: 'Pink', hex: '#e9a2b7'}
];
S.setMat = id => {
  document.documentElement.dataset.mat = id;
  try { localStorage.setItem('studio.mat', id); } catch (e) {}
  document.querySelectorAll('[data-mat-pick]').forEach(b => b.setAttribute('aria-pressed', b.dataset.matPick === id));
};
S.matPicker = el => {
  const cur = document.documentElement.dataset.mat || 'green';
  el.innerHTML = S.mats.map(m => `<button class="swatch" type="button" data-mat-pick="${m.id}" style="--c:${m.hex}" aria-pressed="${m.id === cur}" aria-label="${m.name} mat" title="${m.name} mat"></button>`).join('');
  el.addEventListener('click', e => { const b = e.target.closest('[data-mat-pick]'); if (b) S.setMat(b.dataset.matPick); });
};

/* ---------- the little UI kit used by the work pages ---------- */
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (k === 'on') for (const ev in v) el.addEventListener(ev, v[ev]);
    else if (k === 'style') el.style.cssText = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
};
S.h = h;
S.ui = {
  group(tray, title, ...kids) { const g = h('div', {class: 'grp'}, title ? h('h2', {}, title) : null, ...kids); tray.append(g); return g; },
  row: (...kids) => h('div', {class: 'row'}, ...kids),
  button(label, onClick, attrs = {}) { return h('button', {class: 'btn' + (attrs.quiet ? ' quiet' : ''), type: 'button', id: attrs.id, title: attrs.title, on: {click: onClick}}, label); },
  toggle(label, on, onChange, id) {
    const b = h('button', {class: 'btn', type: 'button', id, 'aria-pressed': String(!!on)}, label);
    b.addEventListener('click', () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); onChange(v); });
    return b;
  },
  /* one-of-many buttons; items: [{v, label}] */
  pick(items, value, onChange, cls = 'btn') {
    const wrap = h('div', {class: 'chips', role: 'group'});
    const set = v => wrap.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v)));
    items.forEach(it => wrap.append(h('button', {class: cls, type: 'button', 'data-v': it.v, title: it.title, 'aria-label': it.aria, style: it.style}, it.label || '')));
    wrap.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.v); onChange(b.dataset.v); });
    set(value);
    wrap.set = set;
    return wrap;
  },
  inks(ids, value, onChange, extra = []) {
    const items = ids.map(id => { const k = S.ink(id); return {v: id, aria: k.name, title: k.name, style: `--c:${k.hex}`}; }).concat(extra);
    return S.ui.pick(items, value, onChange, 'swatch');
  },
  slider({label, id, min, max, step = 1, value, fmt = v => v, onInput}) {
    const out = h('output', {for: id}, fmt(+value));
    const inp = h('input', {type: 'range', id, min, max, step, value});
    inp.addEventListener('input', () => { out.textContent = fmt(+inp.value); onInput(+inp.value); });
    const el = h('label', {class: 'ctl', for: id}, h('span', {}, label, out), inp);
    el.set = v => { inp.value = v; out.textContent = fmt(+v); };
    return el;
  }
};

/* rotary knob: drag up/down (or sideways), scroll, or use the arrow keys */
S.ui.knob = ({label, id, min, max, step = 1, value, fmt = v => v, onInput, size = 64}) => {
  let v = +value;
  const ticks = [];
  for (let i = 0; i <= 10; i++) { const a = (-135 + i * 27) * Math.PI / 180; ticks.push(`M${50 + Math.sin(a) * 44} ${50 - Math.cos(a) * 44}L${50 + Math.sin(a) * 49} ${50 - Math.cos(a) * 49}`); }
  const el = h('div', {class: 'knob', id, role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max});
  el.innerHTML = `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><path d="${ticks.join('')}" stroke="currentColor" stroke-width="2" opacity=".55"/><circle cx="50" cy="52" r="36" fill="#000" opacity=".25"/><circle cx="50" cy="50" r="35" fill="#222"/><circle cx="50" cy="50" r="29" fill="#2b2b2b" stroke="#3a3a3a" stroke-width="2"/><g class="dial"><rect x="47.5" y="18" width="5" height="22" rx="2.5" fill="#f2f0ea"/></g></svg><span class="kl">${label}</span><span class="kv"></span>`;
  const dial = el.querySelector('.dial'), kv = el.querySelector('.kv');
  const show = () => {
    const t = (v - min) / (max - min);
    dial.setAttribute('transform', `rotate(${-135 + t * 270} 50 50)`);
    kv.textContent = fmt(v);
    el.setAttribute('aria-valuenow', v);
    el.setAttribute('aria-valuetext', fmt(v));
  };
  const set = (nv, fire = true) => {
    nv = Math.min(max, Math.max(min, Math.round(nv / step) * step));
    nv = +nv.toFixed(6);
    if (nv === v) return;
    v = nv; show(); if (fire) onInput(v);
  };
  let sx = 0, sy = 0, sv = 0;
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); sx = e.clientX; sy = e.clientY; sv = v; el.classList.add('turning'); e.preventDefault(); });
  el.addEventListener('pointermove', e => {
    if (!el.hasPointerCapture(e.pointerId)) return;
    const d = (sy - e.clientY) + (e.clientX - sx);
    set(sv + d / 160 * (max - min));
  });
  const end = () => el.classList.remove('turning');
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('wheel', e => { e.preventDefault(); set(v + (e.deltaY < 0 ? step : -step)); }, {passive: false});
  el.addEventListener('keydown', e => {
    const big = (max - min) / 10;
    const k = {ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: big, PageDown: -big}[e.key];
    if (k) { e.preventDefault(); set(v + k); }
    if (e.key === 'Home') set(min);
    if (e.key === 'End') set(max);
  });
  el.set = nv => set(nv, false);
  el.get = () => v;
  show();
  return el;
};

/* boot a piece's own page */
S.open = id => {
  const p = S.pieces[id];
  if (!p) return;
  p.full(document.getElementById('stage'), document.getElementById('tray'));
};
})();
