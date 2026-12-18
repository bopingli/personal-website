/* mat.js: the home page. Lays the pieces out on the cutting mat, runs their live previews, and lets a mouse
   pan the mat and move things around. The knife cuts the mat (it heals), the pencil draws on it, and the
   eraser rubs the pencil out. On touch screens the mat simply scrolls and every card is a link. */
(() => {
const S = window.Studio;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const table = $('#table'), world = $('#world'), mat = $('#mat'), marks = $('#marks'), note = $('#note'), tidyBtn = $('#tidy');
const cards = $$('.card'), tools = $$('.tool'), papers = [note, ...cards], all = [...papers, ...tools];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), f = v => v.toFixed(1);
const idOf = el => el === note ? 'note' : el.dataset.id || 'tool:' + el.dataset.tool;

S.matPicker($('#mats'));

/* each card's tape goes on a little differently */
{ const r = S.rng(31); cards.forEach(c => { c.style.setProperty('--tr', f(-7 + r() * 12) + 'deg'); c.style.setProperty('--tx', f((r() - 0.5) * 50) + 'px'); }); }

/* ---------- where everything goes ---------- */
const MODES = {
  wide: {cols: 3, gx: 72, gy: 66, padX: 136, padT: 118, padB: 170, desk: 60, rot: 2.3},
  two: {cols: 2, gx: 44, gy: 54, padX: 44, padT: 100, padB: 140, desk: 22, rot: 1.9},
  one: {cols: 1, gx: 0, gy: 42, padX: 16, padT: 88, padB: 134, desk: 10, rot: 1.3}
};
/* the wide layout is fixed: the note sits in the middle of the table */
const WIDE = [['marbling', 'loom', 'stamps'], ['harmonograph', 'note', 'moire'], ['poster', 'scope', 'traces']];
const modeOf = w => w >= 1080 ? 'wide' : w >= 740 ? 'two' : 'one';
const widthOf = (mode, w) => mode === 'wide' ? clamp(w * 0.25, 320, 420) : mode === 'two' ? Math.min(400, (w - 2 * (22 + 44) - 44) / 2) : Math.min(460, w - 2 * (10 + 16));
/* tools: centre point on the mat and a turn in degrees; a tool left out stays off that layout */
const SPOTS = {
  wide: (w, h) => ({pencil: [124, 62, -17], tape: [w - 96, 88, 0], knife: [w - 62, h * 0.5, 84], eraser: [62, h * 0.55, 11], ruler: [w * 0.5 + 30, h - 70, -1.4], scraps: [w - 118, h - 92, -6]}),
  two: (w, h) => ({knife: [214, 50, 3], pencil: [w - 176, 54, -5], ruler: [w - 300, h - 64, -1.2], eraser: [76, h - 78, 9]}),
  one: (w, h) => ({pencil: [w / 2 + 16, 46, -3], ruler: [w / 2, h - 58, -2], eraser: [70, h - 106, 8]})
};

let L = null, zTop = 10;
const store = (() => { try { return JSON.parse(localStorage.getItem('studio.layout')) || {}; } catch (e) { return {}; } })();
const persist = () => { try { localStorage.setItem('studio.layout', JSON.stringify(store)); } catch (e) {} };

function layout() {
  const vw = table.clientWidth, vh = table.clientHeight, mode = modeOf(vw), M = MODES[mode];
  const cw = Math.round(widthOf(mode, vw));
  table.classList.toggle('narrow', mode === 'one');
  papers.forEach(el => el.style.setProperty('--w', cw + 'px'));
  const hOf = {};
  papers.forEach(el => { hOf[idOf(el)] = el.offsetHeight; });
  let cols = WIDE;
  if (mode !== 'wide') {
    cols = Array.from({length: M.cols}, () => []);
    const hs = cols.map(() => 0);
    papers.map(idOf).forEach(id => { const k = hs.indexOf(Math.min(...hs)); cols[k].push(id); hs[k] += hOf[id] + M.gy; });
  }
  const colH = cols.map(c => c.reduce((s, id) => s + hOf[id], 0) + (c.length - 1) * M.gy);
  const cH = Math.max(...colH), mw = M.cols * cw + (M.cols - 1) * M.gx + 2 * M.padX, mh = cH + M.padT + M.padB;
  const ww = Math.max(vw, mw + 2 * M.desk), wh = Math.max(vh, mh + 2 * M.desk);
  const mx = Math.round((ww - mw) / 2), my = Math.round(Math.max(M.desk, (wh - mh) / 2));
  const rnd = S.rng(1218), home = {}, j = mode === 'one' ? 0 : 1;
  cols.forEach((c, i) => {
    let y = my + M.padT + (cH - colH[i]) / 2;
    c.forEach(id => {
      const dx = (rnd() - 0.5) * 26 * j, dy = (rnd() - 0.5) * 14 * j, r = (rnd() * 2 - 1) * M.rot * (id === 'note' ? 0.45 : 1);
      home[id] = [Math.round(mx + M.padX + i * (cw + M.gx) + dx), Math.round(y + dy), r];
      y += hOf[id] + M.gy;
    });
  });
  const spots = SPOTS[mode](mw, mh);
  tools.forEach(el => {
    const s = spots[el.dataset.tool];
    el.classList.toggle('off', !s);
    if (s) home[idOf(el)] = [Math.round(mx + s[0] - el.offsetWidth / 2), Math.round(my + s[1] - el.offsetHeight / 2), s[2]];
  });
  world.style.width = ww + 'px';
  world.style.height = wh + 'px';
  Object.assign(mat.style, {left: mx + 'px', top: my + 'px', width: mw + 'px', height: mh + 'px'});
  const resized = !L || L.mat.w !== mw || L.mat.h !== mh || L.mode !== mode;
  L = {mode, vw, mat: {x: mx, y: my, w: mw, h: mh}, world: {w: ww, h: wh}, home};
  if (resized) { drawMarks(mw, mh, mode); sizeGraphite(); }
  all.forEach(place);
  showTidy();
}

function place(el) {
  const id = idOf(el), h = L.home[id];
  if (!h) return;
  const o = (store[L.mode] || {})[id] || [0, 0], w = el.offsetWidth, ht = el.offsetHeight;
  el.style.left = clamp(h[0] + o[0], 60 - w, L.world.w - 60) + 'px';
  el.style.top = clamp(h[1] + o[1], 60 - ht, L.world.h - 60) + 'px';
  el.style.setProperty('--r', h[2].toFixed(2) + 'deg');
}

/* ---------- the printing on the mat ---------- */
function drawMarks(w, h, mode) {
  const cm = 32, rnd = S.rng(77);
  marks.setAttribute('width', w);
  marks.setAttribute('height', h);
  marks.setAttribute('viewBox', `0 0 ${w} ${h}`);
  let s = '<defs><radialGradient id="cup"><stop offset="0" stop-color="#3b2410" stop-opacity=".015"/><stop offset=".8" stop-color="#3b2410" stop-opacity=".025"/><stop offset=".935" stop-color="#3b2410" stop-opacity=".24"/><stop offset=".97" stop-color="#3b2410" stop-opacity=".1"/><stop offset="1" stop-color="#3b2410" stop-opacity="0"/></radialGradient><filter id="blot" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter></defs>';
  /* centimetres along the top and down the left side */
  s += '<g class="num">';
  for (let i = 1; i * cm <= w - cm; i++) s += `<text x="${i * cm - 16}" y="20" text-anchor="middle">${i}</text>`;
  for (let i = 2; i * cm <= h - cm; i++) s += `<text x="16" y="${i * cm - 12}" text-anchor="middle">${i}</text>`;
  s += '</g>';
  /* old cuts the mat has healed */
  for (let i = 0; i < 11; i++) {
    const x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI, l = 60 + rnd() * 340;
    s += `<path class="scar" d="M${f(x)} ${f(y)}L${f(x + Math.cos(a) * l)} ${f(y + Math.sin(a) * l)}"/>`;
  }
  /* a protractor and angle guides in the bottom-left corner */
  s += '<g class="g">';
  for (const r of [64, 128, 192]) s += `<path d="M0 ${h - r}A${r} ${r} 0 0 1 ${r} ${h}"/>`;
  for (let a = 5; a < 90; a += 5) {
    const r = a * Math.PI / 180, l = a % 15 ? 6 : 12, c = Math.cos(r), n = Math.sin(r);
    s += `<path d="M${f(c * 192)} ${f(h - n * 192)}L${f(c * (192 + l))} ${f(h - n * (192 + l))}"/>`;
  }
  s += '</g>';
  for (const a of [30, 45, 60]) {
    const r = a * Math.PI / 180, c = Math.cos(r), n = Math.sin(r), t = Math.min(w / c, h / n);
    s += `<path class="g d" d="M0 ${h}L${f(c * t)} ${f(h - n * t)}"/>`;
    s += `<text class="lbl" transform="translate(${f(c * 214)} ${f(h - n * 214)}) rotate(${-a})" x="2" y="4">${a}°</text>`;
  }
  /* somebody put a mug down */
  const cx = mode === 'one' ? w - 34 : w * 0.66, cy = mode === 'one' ? 26 : 62;
  s += `<g filter="url(#blot)"><circle cx="${f(cx)}" cy="${cy}" r="45" fill="url(#cup)"/><circle cx="${f(cx + 8)}" cy="${cy + 5}" r="43" fill="url(#cup)" opacity=".45"/></g>`;
  s += `<text class="brand" x="${f(w / 2)}" y="${h - 13}" text-anchor="middle">Self-healing cutting mat · design.boping.li · ${Math.round(w / cm)} × ${Math.round(h / cm)} cm</text>`;
  s += '<g id="cuts"></g>';
  marks.innerHTML = s;
}

/* pencil lines live on a canvas over the mat */
let gcv = null, gctx = null, pencilled = false;
function sizeGraphite() {
  if (!gcv) return;
  gcv.width = L.mat.w;
  gcv.height = L.mat.h;
  gcv.style.width = L.mat.w + 'px';
  gcv.style.height = L.mat.h + 'px';
  pencilled = false;
}
function graphite() {
  if (!gcv) { gcv = document.createElement('canvas'); gcv.className = 'graphite'; mat.append(gcv); sizeGraphite(); gctx = gcv.getContext('2d'); }
  return gctx;
}

function untidy() { const o = store[L.mode]; return pencilled || !!(o && Object.keys(o).length); }
function showTidy() { tidyBtn.classList.toggle('away', !untidy()); }
tidyBtn.addEventListener('click', () => {
  delete store[L.mode];
  persist();
  world.classList.add('tidying');
  all.forEach(place);
  if (gctx) { gctx.clearRect(0, 0, gcv.width, gcv.height); pencilled = false; }
  showTidy();
  setTimeout(() => world.classList.remove('tidying'), 650);
});

/* ---------- the live previews ---------- */
const live = new Map(), seen = new Set();
let raf = 0, last = 0, pace = 16.7, turn = 0;
function startMinis() {
  cards.forEach(c => {
    const p = S.pieces[c.dataset.id], cv = c.querySelector('canvas');
    if (!p || !p.mini) return;
    try {
      const m = p.mini(cv);
      live.set(c, {m, cv, w: cv.clientWidth, h: cv.clientHeight});
      if (S.reduced) m.still();
    } catch (err) { console.error(err); }
  });
  if (S.reduced) return;
  const io = new IntersectionObserver(es => {
    es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target));
    if (seen.size && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }, {root: table, rootMargin: '80px'});
  cards.forEach(c => io.observe(c));
}
/* previews count frames, so step them about 60 times a second whatever the screen's refresh rate.
   If the machine can't keep up, they take turns instead of dragging the whole page down. */
function tick(t) {
  raf = seen.size ? requestAnimationFrame(tick) : 0;
  if (t - last < 15) return;
  pace = pace * 0.9 + Math.min(200, t - last) * 0.1;
  last = t;
  const list = [...seen], n = pace > 28 && list.length > 2 ? Math.ceil(list.length / 2) : list.length;
  for (let i = 0; i < n; i++) {
    const c = list[(turn + i) % list.length], x = live.get(c);
    if (!x) continue;
    try { x.m.frame(); } catch (err) { console.error(err); live.delete(c); }
  }
  turn = (turn + n) % list.length;
}
function resizeMinis() {
  for (const x of live.values()) {
    const w = x.cv.clientWidth, h = x.cv.clientHeight;
    if (w === x.w && h === x.h) continue;
    x.w = w; x.h = h;
    x.m.resize();
    if (S.reduced) x.m.still();
  }
}

/* ---------- moving around with a mouse ---------- */
let drag = null, glide = 0, edge = 0, swallow = false;
const TIPS = {knife: [309, 20.6], pencil: [3, 14], eraser: [15, 23]};

table.addEventListener('pointerdown', e => {
  swallow = false;
  cancelAnimationFrame(glide);
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  const t = e.target;
  if (t.closest('button, input, select, textarea, label')) return;
  const el = t.closest('.card, .note, .tool');
  if (el === note && t.closest('a')) return;
  const r = world.getBoundingClientRect();
  drag = {el, pid: e.pointerId, sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, px: e.clientX - r.left, py: e.clientY - r.top, moved: false, lx: e.clientX, ly: e.clientY, lt: e.timeStamp, vx: 0, vy: 0};
  if (el) { drag.ox = parseFloat(el.style.left) || 0; drag.oy = parseFloat(el.style.top) || 0; }
  else { drag.sl = table.scrollLeft; drag.st = table.scrollTop; e.preventDefault(); }
});

addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  drag.cx = e.clientX;
  drag.cy = e.clientY;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
    drag.moved = true;
    begin();
  }
  if (drag.el) { move(); return; }
  const dt = Math.max(1, e.timeStamp - drag.lt);
  drag.vx = 0.7 * (drag.lx - e.clientX) / dt + 0.3 * drag.vx;
  drag.vy = 0.7 * (drag.ly - e.clientY) / dt + 0.3 * drag.vy;
  drag.lx = e.clientX; drag.ly = e.clientY; drag.lt = e.timeStamp;
  table.scrollLeft = drag.sl - (e.clientX - drag.sx);
  table.scrollTop = drag.st - (e.clientY - drag.sy);
});

function begin() {
  const el = drag.el;
  if (!el) { table.classList.add('panning'); return; }
  el.classList.add('lifted');
  el.style.zIndex = ++zTop;
  drag.tool = TIPS[el.dataset.tool] ? el.dataset.tool : null;
  if (drag.tool) {
    drag.last = tip(el);
    if (drag.tool === 'knife') {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'cut');
      g.innerHTML = '<path class="lo" transform="translate(.7 .9)"/><path class="hi"/>';
      $('#cuts').append(g);
      drag.cut = [drag.last];
      drag.cutEl = g;
    } else drag.ink = getComputedStyle(mat).getPropertyValue('--graphite').trim() || 'rgba(226,232,228,.62)';
  }
  /* push the view along when a dragged thing nears the edge of the window */
  const step = () => {
    if (!drag || !drag.el) return;
    const r = table.getBoundingClientRect(), m = 56;
    const push = (a, b) => (a < m ? -(1 - a / m) : 0) + (b < m ? 1 - b / m : 0);
    const ex = push(drag.cx - r.left, r.right - drag.cx), ey = push(drag.cy - r.top, r.bottom - drag.cy);
    if (ex || ey) { table.scrollLeft += ex * 14; table.scrollTop += ey * 14; move(); }
    edge = requestAnimationFrame(step);
  };
  edge = requestAnimationFrame(step);
}

function move() {
  const el = drag.el, r = world.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = clamp(drag.ox + drag.cx - r.left - drag.px, 60 - w, L.world.w - 60) + 'px';
  el.style.top = clamp(drag.oy + drag.cy - r.top - drag.py, 60 - h, L.world.h - 60) + 'px';
  if (drag.tool) mark();
}

/* where a tool's working end is, in mat coordinates */
function tip(el) {
  const t = TIPS[el.dataset.tool], w = el.offsetWidth, h = el.offsetHeight, k = el.classList.contains('lifted') ? 1.03 : 1;
  const a = parseFloat(el.style.getPropertyValue('--r')) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const vx = (t[0] - w / 2) * k, vy = (t[1] - h / 2) * k;
  return [parseFloat(el.style.left) + w / 2 + vx * c - vy * s - L.mat.x, parseFloat(el.style.top) + h / 2 + vx * s + vy * c - L.mat.y];
}

function mark() {
  const p = tip(drag.el), q = drag.last;
  if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5) return;
  drag.last = p;
  if (drag.tool === 'knife') {
    drag.cut.push(p);
    const d = 'M' + drag.cut.map(v => f(v[0]) + ' ' + f(v[1])).join('L');
    drag.cutEl.querySelectorAll('path').forEach(el => el.setAttribute('d', d));
    return;
  }
  const g = graphite();
  g.save();
  g.lineCap = 'round';
  if (drag.tool === 'eraser') { g.globalCompositeOperation = 'destination-out'; g.lineWidth = 26; g.strokeStyle = '#000'; }
  else { g.lineWidth = 1.3 + Math.random() * 0.6; g.strokeStyle = drag.ink; pencilled = true; }
  g.beginPath();
  g.moveTo(q[0], q[1]);
  g.lineTo(p[0], p[1]);
  g.stroke();
  g.restore();
}

function up(e) {
  if (!drag || e.pointerId !== drag.pid) return;
  const d = drag;
  drag = null;
  cancelAnimationFrame(edge);
  if (!d.moved) return;
  swallow = true;
  if (!d.el) { table.classList.remove('panning'); fling(d); return; }
  d.el.classList.remove('lifted');
  const id = idOf(d.el), h = L.home[id];
  (store[L.mode] = store[L.mode] || {})[id] = [Math.round(parseFloat(d.el.style.left) - h[0]), Math.round(parseFloat(d.el.style.top) - h[1])];
  persist();
  if (d.cutEl) { const g = d.cutEl; requestAnimationFrame(() => g.classList.add('heal')); setTimeout(() => g.remove(), 6000); }
  showTidy();
}
addEventListener('pointerup', up);
addEventListener('pointercancel', up);
/* a drag ends with a click; it mustn't open the card underneath */
table.addEventListener('click', e => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);

/* let a flicked mat coast to a stop */
function fling(d) {
  if (performance.now() - d.lt > 90) return;
  const cap = v => clamp(v, -2.5, 2.5) * 16;
  let vx = cap(d.vx), vy = cap(d.vy);
  const step = () => {
    vx *= 0.93; vy *= 0.93;
    if (Math.abs(vx) < 0.4 && Math.abs(vy) < 0.4) return;
    table.scrollLeft += vx;
    table.scrollTop += vy;
    glide = requestAnimationFrame(step);
  };
  glide = requestAnimationFrame(step);
}
table.addEventListener('wheel', () => cancelAnimationFrame(glide), {passive: true});

/* ---------- views ---------- */
function centreOn(el) {
  table.scrollLeft = parseFloat(el.style.left) + el.offsetWidth / 2 - table.clientWidth / 2;
  table.scrollTop = parseFloat(el.style.top) + el.offsetHeight / 2 - table.clientHeight / 2;
}
function startView() {
  let v = null;
  try { v = JSON.parse(sessionStorage.getItem('studio.view')); } catch (e) {}
  if (v && v.mode === L.mode) { table.scrollLeft = v.x; table.scrollTop = v.y; }
  else if (L.mode === 'one') table.scrollTop = 0;
  else centreOn(note);
}
addEventListener('pagehide', () => { try { sessionStorage.setItem('studio.view', JSON.stringify({mode: L.mode, x: table.scrollLeft, y: table.scrollTop})); } catch (e) {} });

let rt = 0;
addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(() => {
    if (!L) return;
    if (table.clientWidth === L.vw) { world.style.height = Math.max(table.clientHeight, L.world.h) + 'px'; return; }
    const before = L.mode, fx = (table.scrollLeft + table.clientWidth / 2) / L.world.w, fy = (table.scrollTop + table.clientHeight / 2) / L.world.h;
    layout();
    resizeMinis();
    if (L.mode !== before) startView();
    else { table.scrollLeft = fx * L.world.w - table.clientWidth / 2; table.scrollTop = fy * L.world.h - table.clientHeight / 2; }
  }, 120);
});

/* lay out once the fonts are in (or soon, if they're slow), so the captions measure right */
let fontsIn = false;
const fonts = Promise.all([document.fonts.load('700 16px Archivo'), document.fonts.load('500 16px "Instrument Sans"')]).catch(() => {}).then(() => { fontsIn = true; });
Promise.race([fonts, new Promise(r => setTimeout(r, 800))]).then(() => {
  layout();
  startMinis();
  startView();
  world.classList.add('ready');
  table.focus({preventScroll: true});
  if (!fontsIn) fonts.then(() => { const x = table.scrollLeft, y = table.scrollTop; layout(); resizeMinis(); table.scrollLeft = x; table.scrollTop = y; });
});
})();
