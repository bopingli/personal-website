/* stage.js: the canvas. Draws the board as SVG over the cutting mat, owns the camera, and turns
   pointer input into drawing, moving, resizing and rotating. */
import * as D from './draw.js';
import {S, on, emit, setItems, replaceItems, addItems, removeItems, begin, end, cancel as cancelG, select, toggle, selected,
  byId, moveBy, cloneItems, contentsOf, saveCam, setTool, addImage} from './store.js';

const NS = 'http://www.w3.org/2000/svg';
const $ = s => document.querySelector(s);
const stage = $('#stage'), svg = $('#canvas'), camG = $('#cam'), Ls = $('#L-sheets'), Li = $('#L-items'), Ld = $('#L-draft'), Lui = $('#L-ui'), editor = $('#editor');
const f1 = D.f1;
const coarse = matchMedia('(pointer: coarse)');

export const cam = {x: 0, y: 0, z: 1};
let rect = stage.getBoundingClientRect();
let insetsFn = () => ({l: 72, r: 16, t: 64, b: 16});
export const setInsets = fn => { insetsFn = fn; };
const insets = () => insetsFn();

/* style adapters: the panel's keys to the item makers' keys */
export const shapeStyle = s => ({stroke: s.color, fill: s.fill, sw: s.sw, dash: s.dash, rad: s.rad, op: s.op, blend: s.blend});
export const lineStyle = s => ({stroke: s.color, sw: s.sw, dash: s.dash, head: s.head, op: s.op, blend: s.blend || 'normal'});
export const textStyle = s => ({size: s.fsize, font: s.font, weight: s.weight, align: s.align, color: s.color});

/* ---------- coordinates ---------- */
export const toWorld = (cx, cy) => [(cx - rect.left - cam.x) / cam.z, (cy - rect.top - cam.y) / cam.z];
const toScr = (x, y) => [x * cam.z + cam.x, y * cam.z + cam.y];
export function viewCentre() {
  const I = insets();
  return toWorld(rect.left + I.l + (rect.width - I.l - I.r) / 2, rect.top + I.t + (rect.height - I.t - I.b) / 2);
}
export const viewSize = () => { const I = insets(); return [(rect.width - I.l - I.r) / cam.z, (rect.height - I.t - I.b) / cam.z]; };

/* ---------- camera ---------- */
let camTimer = 0;
function applyCam() {
  camG.setAttribute('transform', `translate(${f1(cam.x)} ${f1(cam.y)}) scale(${cam.z})`);
  let g = 32 * cam.z;
  while (g < 10) g *= 5;
  while (g > 160) g /= 5;
  const st = stage.style;
  st.setProperty('--g', g + 'px'); st.setProperty('--G', g * 5 + 'px');
  st.setProperty('--ox', f1(cam.x) + 'px'); st.setProperty('--oy', f1(cam.y) + 'px');
  if (edit) placeEditor();
  ui();
  clearTimeout(camTimer);
  camTimer = setTimeout(() => saveCam(cam), 400);
  emit('cam');
}
export function zoomAt(cx, cy, f) {
  const z = D.clamp(cam.z * f, 0.04, 16);
  if (z === cam.z) return;
  const sx = cx - rect.left, sy = cy - rect.top;
  cam.x = sx - (sx - cam.x) * z / cam.z;
  cam.y = sy - (sy - cam.y) * z / cam.z;
  cam.z = z;
  applyCam();
}
export function zoomBy(f) {
  const I = insets();
  zoomAt(rect.left + I.l + (rect.width - I.l - I.r) / 2, rect.top + I.t + (rect.height - I.t - I.b) / 2, f);
}
const STEPS = [0.05, 0.1, 0.25, 0.33, 0.5, 0.67, 1, 1.5, 2, 3, 4, 6, 8, 12, 16];
export function zoomStep(dir) {
  const z = cam.z;
  const next = dir > 0 ? STEPS.find(s => s > z * 1.01) || 16 : [...STEPS].reverse().find(s => s < z / 1.01) || 0.04;
  zoomBy(next / z);
}
export function fit(items, max = 1) {
  const list = items || (S.board ? S.board.items : []);
  const B = D.boxOf(list), I = insets();
  const W = Math.max(80, rect.width - I.l - I.r), Hh = Math.max(80, rect.height - I.t - I.b);
  if (!B) { cam.z = 1; cam.x = I.l + W / 2; cam.y = I.t + Hh / 2; applyCam(); return; }
  const z = D.clamp(Math.min(W / (B.w + 48 / cam.z), Hh / (B.h + 48 / cam.z), max), 0.04, 16);
  cam.z = z;
  cam.x = I.l + W / 2 - (B.x + B.w / 2) * z;
  cam.y = I.t + Hh / 2 - (B.y + B.h / 2) * z;
  applyCam();
}
export function panBy(dx, dy) { cam.x += dx; cam.y += dy; applyCam(); }

/* ---------- rendering the board ---------- */
const els = new Map();
const SKIP = new Set(['x', 'y', 'r', 'op', 'blend', 'id']);
function sameBody(a, b) {
  if (a.t !== b.t) return false;
  for (const k in b) if (!SKIP.has(k) && a[k] !== b[k]) return false;
  for (const k in a) if (!(k in b)) return false;
  return true;
}
function paint(e, it) {
  const g = e.g;
  g.setAttribute('transform', D.frame(it));
  if (it.op != null && it.op < 1) g.setAttribute('opacity', it.op); else g.removeAttribute('opacity');
  g.style.mixBlendMode = it.blend === 'multiply' ? 'multiply' : '';
  if (e.it && sameBody(e.it, it)) return;
  g.innerHTML = D.inner(it, S.imgURL, true);
}
function place(layer, list) {
  let cur = layer.firstChild;
  for (const g of list) { if (g === cur) cur = cur.nextSibling; else layer.insertBefore(g, cur); }
  while (cur) { const n = cur.nextSibling; cur.remove(); cur = n; }
}
function render() {
  const items = S.board ? S.board.items : [];
  const seen = new Set(), sheets = [], rest = [];
  ensureFonts(items);
  for (const it of items) {
    seen.add(it.id);
    let e = els.get(it.id);
    if (!e) { e = {it: null, g: document.createElementNS(NS, 'g')}; e.g.dataset.id = it.id; els.set(it.id, e); }
    if (e.it !== it) { paint(e, it); e.it = it; }
    (it.t === 'sheet' ? sheets : rest).push(e.g);
  }
  for (const [id, e] of els) if (!seen.has(id)) { e.g.remove(); els.delete(id); }
  place(Ls, sheets); place(Li, rest);
  if (edit) { const e = els.get(edit.id); if (e) e.g.style.visibility = 'hidden'; }
  ui();
}
function repaint(pred) {
  for (const e of els.values()) if (!pred || (e.it && pred(e.it))) { const it = e.it; e.it = null; paint(e, it); e.it = it; }
}

/* fonts: text is measured with canvas, so re-measure once a face has loaded */
const fontState = new Map();
let fontTimer = 0;
function ensureFonts(items) {
  for (const it of items) {
    if (it.t !== 'text') continue;
    const key = `${it.weight} ${it.font}`;
    if (fontState.has(key)) continue;
    fontState.set(key, 0);
    document.fonts.load(`${it.weight} 32px "${it.font}"`).then(() => {
      fontState.set(key, 1);
      clearTimeout(fontTimer);
      fontTimer = setTimeout(refit, 60);
    }).catch(() => {});
  }
}
export function preloadFont(font, weight) { ensureFonts([{t: 'text', font, weight}]); }
function refit() {
  D.forgetText();
  const b = S.board; if (!b) return;
  let changed = false;
  const out = b.items.map(it => {
    if (it.t !== 'text') return it;
    const n = D.fitText(it);
    if (Math.abs(n.w - it.w) > 0.5 || Math.abs(n.h - it.h) > 0.5) { changed = true; return n; }
    return it;
  });
  if (changed && S.owner) setItems(out, false);
  else if (changed) { b.items = out; render(); }
  repaint(it => it.t === 'text');
  if (edit) placeEditor();
  ui();
}

/* ---------- overlay: selection, handles, guides ---------- */
let uiRaf = 0, hoverId = null, marq = null, guides = null, dims = null, eraserAt = null;
export function ui() { if (!uiRaf) uiRaf = requestAnimationFrame(drawUI); }
const pts = ps => ps.map(p => f1(p[0]) + ',' + f1(p[1])).join(' ');
function outline(it, cls) {
  if (it.t === 'line') {
    const [a, b] = D.lineEnds(it).map(p => toScr(p[0], p[1]));
    return `<path class="${cls}" d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}"/>`;
  }
  return `<polygon class="${cls}" points="${pts(D.corners(it).map(p => toScr(p[0], p[1])))}"/>`;
}
const CURS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
function cursorFor(fx, fy, r) {
  let a = Math.atan2(fy, fx) + r;
  a = ((a % Math.PI) + Math.PI) % Math.PI;
  return CURS[Math.round(a / (Math.PI / 4)) % 4];
}
function handles(sel) {
  const hs = coarse.matches ? 16 : 9;
  let s = '';
  if (sel.length === 1 && sel[0].t === 'line') {
    D.lineEnds(sel[0]).forEach((p, i) => {
      const [x, y] = toScr(p[0], p[1]);
      s += `<circle class="hd" data-h="${i ? 'b' : 'a'}" cx="${f1(x)}" cy="${f1(y)}" r="${hs / 2 + 1}"/>`;
    });
    return s;
  }
  let c, w, h, r = 0;
  if (sel.length === 1) { const it = sel[0]; c = toScr(...D.centre(it)); w = it.w * cam.z; h = it.h * cam.z; r = it.r || 0; }
  else {
    const B = D.boxOf(sel);
    c = toScr(B.x + B.w / 2, B.y + B.h / 2); w = B.w * cam.z; h = B.h * cam.z;
    s += `<rect class="selbox" x="${f1(c[0] - w / 2)}" y="${f1(c[1] - h / 2)}" width="${f1(w)}" height="${f1(h)}"/>`;
  }
  const cs = Math.cos(r), sn = Math.sin(r);
  const at = (fx, fy) => [c[0] + fx * w / 2 * cs - fy * h / 2 * sn, c[1] + fx * w / 2 * sn + fy * h / 2 * cs];
  const text = sel.length === 1 && sel[0].t === 'text';
  const list = [['nw', -1, -1], ['ne', 1, -1], ['se', 1, 1], ['sw', -1, 1]];
  if (w > 36) list.push(['e', 1, 0], ['w', -1, 0]);
  else if (text) list.push(['e', 1, 0]);
  if (h > 36 && !text) list.push(['n', 0, -1], ['s', 0, 1]);
  if (sel.some(i => i.t !== 'sheet')) {
    const top = at(0, -1), d = coarse.matches ? 30 : 24, rp = [top[0] + sn * d, top[1] - cs * d];
    s += `<line class="stem" x1="${f1(top[0])}" y1="${f1(top[1])}" x2="${f1(rp[0])}" y2="${f1(rp[1])}"/><circle class="hd rot" data-h="rot" cx="${f1(rp[0])}" cy="${f1(rp[1])}" r="${hs / 2 + 1.5}"/>`;
  }
  for (const [k, fx, fy] of list) {
    const [x, y] = at(fx, fy);
    s += `<rect class="hd" data-h="${k}" x="${f1(x - hs / 2)}" y="${f1(y - hs / 2)}" width="${hs}" height="${hs}" rx="2"${r ? ` transform="rotate(${D.deg(r)} ${f1(x)} ${f1(y)})"` : ''} style="cursor:${cursorFor(fx, fy, r)}"/>`;
  }
  return s;
}
function drawUI() {
  uiRaf = 0;
  const b = S.board;
  if (!b) { Lui.innerHTML = ''; return; }
  let s = '';
  for (const it of b.items) {
    if (it.t !== 'sheet') continue;
    const [x, y] = toScr(it.x, it.y), w = it.w * cam.z;
    if (w < 30) continue;
    const name = it.name || 'Sheet', max = Math.max(4, Math.floor(w / 7));
    s += `<g class="lab${S.sel.has(it.id) ? ' on' : ''}" data-sheet="${it.id}" transform="translate(${f1(x)} ${f1(y - 8)})"><rect x="-3" y="-15" width="${f1(Math.min(w, name.length * 7.4 + 10))}" height="20" fill="transparent"/><text>${D.esc(name.length > max ? name.slice(0, max - 1) + '…' : name)}</text></g>`;
  }
  if (S.owner) {
    const sel = selected();
    if (hoverId && !S.sel.has(hoverId) && !G && S.tool === 'select') { const it = byId(hoverId); if (it) s += outline(it, 'hov'); }
    for (const it of sel) s += outline(it, 'sel');
    if (sel.length && S.tool === 'select' && !edit && !(G && G.kind === 'move')) s += handles(sel);
  }
  if (marq) s += `<rect class="marq" x="${f1(marq.x * cam.z + cam.x)}" y="${f1(marq.y * cam.z + cam.y)}" width="${f1(marq.w * cam.z)}" height="${f1(marq.h * cam.z)}"/>`;
  if (guides) for (const g of guides) {
    if (g[0] === 'v') { const [x, y0] = toScr(g[1], g[2]), y1 = toScr(g[1], g[3])[1]; s += `<line class="guide" x1="${f1(x)}" y1="${f1(y0)}" x2="${f1(x)}" y2="${f1(y1)}"/>`; }
    else { const [x0, y] = toScr(g[2], g[1]), x1 = toScr(g[3], g[1])[0]; s += `<line class="guide" x1="${f1(x0)}" y1="${f1(y)}" x2="${f1(x1)}" y2="${f1(y)}"/>`; }
  }
  if (dims) {
    const B = D.bbox(dims), [x, y] = toScr(B.x + B.w / 2, B.y + B.h), label = dims.t === 'line' ? `${Math.round(Math.hypot(dims.w, dims.h))}` : `${Math.round(dims.w)} × ${Math.round(dims.h)}`;
    const w = label.length * 7 + 14;
    s += `<g class="dims" transform="translate(${f1(x)} ${f1(y + 18)})"><rect x="${-w / 2}" y="-11" width="${w}" height="20" rx="10"/><text y="3.5">${label}</text></g>`;
  }
  if (eraserAt && S.tool === 'eraser') { const [x, y] = toScr(eraserAt[0], eraserAt[1]); s += `<circle class="eraser" cx="${f1(x)}" cy="${f1(y)}" r="${S.st.eraser.size / 2}"/>`; }
  Lui.innerHTML = s;
}

/* ---------- snapping ---------- */
function snapTargets(excl) {
  const xs = [], ys = [];
  if (!S.board) return {xs, ys};
  for (const it of S.board.items) {
    if (excl.has(it.id) || D.isInk(it.t)) continue;
    const b = D.bbox(it);
    xs.push([b.x, b], [b.x + b.w / 2, b], [b.x + b.w, b]);
    ys.push([b.y, b], [b.y + b.h / 2, b], [b.y + b.h, b]);
  }
  return {xs, ys};
}
function snapVals(vx, vy, T, box) {
  const tol = 7 / cam.z;
  let bx = null, by = null;
  for (const v of vx) for (const [t] of T.xs) { const d = t - v; if (Math.abs(d) <= tol && (bx === null || Math.abs(d) < Math.abs(bx))) bx = d; }
  for (const v of vy) for (const [t] of T.ys) { const d = t - v; if (Math.abs(d) <= tol && (by === null || Math.abs(d) < Math.abs(by))) by = d; }
  const out = [], seen = new Map();
  const add = (kind, t, a, b) => { const k = kind + t.toFixed(2), o = seen.get(k); if (o) { o[2] = Math.min(o[2], a); o[3] = Math.max(o[3], b); } else { const g = [kind, t, a, b]; seen.set(k, g); out.push(g); } };
  const nb = {x: box.x + (bx || 0), y: box.y + (by || 0), w: box.w, h: box.h};
  if (bx !== null) for (const v of vx.map(v => v + bx)) for (const [t, b] of T.xs) if (Math.abs(t - v) < 0.01) add('v', t, Math.min(b.y, nb.y), Math.max(b.y + b.h, nb.y + nb.h));
  if (by !== null) for (const v of vy.map(v => v + by)) for (const [t, b] of T.ys) if (Math.abs(t - v) < 0.01) add('h', t, Math.min(b.x, nb.x), Math.max(b.x + b.w, nb.x + nb.w));
  return {dx: bx || 0, dy: by || 0, guides: out.length ? out : null};
}
const snapBox = (box, T, off) => off ? {dx: 0, dy: 0, guides: null} : snapVals([box.x, box.x + box.w / 2, box.x + box.w], [box.y, box.y + box.h / 2, box.y + box.h], T, box);
function snapPt(p, T, off, ax = true, ay = true) {
  if (off) return {p, guides: null};
  const s = snapVals(ax ? [p[0]] : [], ay ? [p[1]] : [], T, {x: p[0], y: p[1], w: 0, h: 0});
  return {p: [p[0] + s.dx, p[1] + s.dy], guides: s.guides};
}
const ANG = Math.PI / 12;
function snapAngle(A, P) {
  const a = Math.round(Math.atan2(P[1] - A[1], P[0] - A[0]) / ANG) * ANG, L = Math.hypot(P[0] - A[0], P[1] - A[1]);
  return [A[0] + Math.cos(a) * L, A[1] + Math.sin(a) * L];
}
const norm = r => { r %= D.TAU; if (r > Math.PI) r -= D.TAU; if (r < -Math.PI) r += D.TAU; return Math.abs(r) < 1e-4 ? 0 : Math.round(r * 1e4) / 1e4; };

/* ---------- pointer input ---------- */
const ptrs = new Map();
let G = null, penSeen = false, space = false, lastClient = null;

function hitOf(target) {
  if (!target || !target.closest) return null;
  const lab = target.closest('[data-sheet]');
  if (lab) return {id: lab.dataset.sheet, label: true};
  const g = target.closest('[data-id]');
  return g && (Ls.contains(g) || Li.contains(g)) ? {id: g.dataset.id} : null;
}
const drawTool = t => t !== 'select' && t !== 'hand';

svg.addEventListener('pointerdown', e => {
  if (edit) commitEdit();
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  try { svg.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ }
  if (e.pointerType === 'pen') penSeen = true;
  if (e.pointerType === 'touch' && ptrs.size === 2) {
    if (G && !G.pinch) { const g = G; G = null; if (g.kind === 'ink' && performance.now() - g.t0 > 350) g.up(e); else if (g.cancel) g.cancel(); }
    G = pinch();
    return;
  }
  if (G || ptrs.size > 2) return;
  const panning = e.button === 1 || (e.button === 0 && (space || S.tool === 'hand' || !S.owner)) || (e.pointerType === 'touch' && penSeen && drawTool(S.tool));
  if (panning) { e.preventDefault(); G = panG(e); return; }
  if (e.button !== 0) return;
  e.preventDefault();
  G = startTool(e);
  if (G) G.pid = e.pointerId;
  ui();
});
svg.addEventListener('pointermove', e => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  lastClient = [e.clientX, e.clientY];
  if (G) { if (G.pinch || G.pid === e.pointerId) G.move(e); return; }
  if (S.tool === 'eraser' && S.owner && e.pointerType !== 'touch') { eraserAt = toWorld(e.clientX, e.clientY); ui(); }
  if (e.pointerType !== 'touch' && S.owner && S.tool === 'select') {
    const h = hitOf(e.target), id = h && (h.label || byId(h.id)?.t !== 'sheet') ? h.id : null;
    if (id !== hoverId) { hoverId = id; ui(); }
  }
});
function finish(e, cancelled) {
  ptrs.delete(e.pointerId);
  if (!G) return;
  if (G.pinch) { if (ptrs.size < 2) G = null; return; }
  if (G.pid !== e.pointerId) return;
  const g = G; G = null;
  if (cancelled && g.cancel) g.cancel(); else if (g.up) g.up(e);
  ui();
}
svg.addEventListener('pointerup', e => finish(e, false));
svg.addEventListener('pointercancel', e => finish(e, true));
svg.addEventListener('lostpointercapture', e => { if (ptrs.has(e.pointerId)) finish(e, false); });
svg.addEventListener('pointerleave', () => { if (hoverId || eraserAt) { hoverId = null; if (!G) eraserAt = null; ui(); } });
svg.addEventListener('contextmenu', e => e.preventDefault());

svg.addEventListener('wheel', e => {
  e.preventDefault();
  if (edit) commitEdit();
  const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
  if (e.ctrlKey || e.metaKey) {
    const dy = e.deltaY * k, pinchy = Math.abs(dy) < 50 && !Number.isInteger(dy);
    zoomAt(e.clientX, e.clientY, Math.exp(-dy * (pinchy ? 0.012 : 0.0025)));
  } else {
    let dx = e.deltaX * k, dy = e.deltaY * k;
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    panBy(-dx, -dy);
  }
}, {passive: false});
let gScale = 1;
svg.addEventListener('gesturestart', e => { e.preventDefault(); gScale = 1; });
svg.addEventListener('gesturechange', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.scale / gScale); gScale = e.scale; });
svg.addEventListener('gestureend', e => e.preventDefault());

const typing = el => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
addEventListener('keydown', e => {
  if (e.code === 'Space' && !typing(e.target) && !e.repeat) { space = true; stage.classList.add('space'); if (e.target === document.body || svg.contains(e.target)) e.preventDefault(); }
});
addEventListener('keyup', e => { if (e.code === 'Space') { space = false; stage.classList.remove('space'); } });
addEventListener('blur', () => { space = false; stage.classList.remove('space'); });
addEventListener('resize', () => { rect = stage.getBoundingClientRect(); if (edit) placeEditor(); ui(); });

function panG(e) {
  const x0 = e.clientX, y0 = e.clientY, cx = cam.x, cy = cam.y;
  stage.classList.add('panning');
  const stop = () => stage.classList.remove('panning');
  return {pid: e.pointerId, kind: 'pan', move(ev) { cam.x = cx + ev.clientX - x0; cam.y = cy + ev.clientY - y0; applyCam(); }, up: stop, cancel: stop};
}
function pinch() {
  const [a, b] = [...ptrs.values()];
  const d0 = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), z0 = cam.z;
  const w0 = toWorld((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  return {pinch: true, move() {
    const v = [...ptrs.values()]; if (v.length < 2) return;
    const [p, q] = v, d = Math.hypot(p[0] - q[0], p[1] - q[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    cam.z = D.clamp(z0 * d / d0, 0.04, 16);
    cam.x = m[0] - rect.left - w0[0] * cam.z;
    cam.y = m[1] - rect.top - w0[1] * cam.z;
    applyCam();
  }};
}

function startTool(e) {
  const p = toWorld(e.clientX, e.clientY), t = S.tool;
  if (t === 'select') return selectDown(e, p);
  if (t === 'pen' || t === 'marker') return inkG(e, p, t);
  if (t === 'eraser') return eraseG(e, p);
  if (t === 'shape' || t === 'sheet') return boxG(e, p, t);
  if (t === 'line' || t === 'arrow') return lineG(e, p, t);
  if (t === 'text') return textG(e, p);
  if (t === 'image') { emit('pick-image', p); return null; }
  return null;
}

/* select, move, marquee */
let tap = null;
// open the text editor on pointerup, so the press itself can't steal its focus
const onUp = f => ({kind: 'tap', move() {}, up: f, cancel() {}});
function selectDown(e, p) {
  const h = e.target.closest && e.target.closest('[data-h]');
  if (h) return handleG(h.dataset.h, e, p);
  const hit = hitOf(e.target);
  let it = hit && byId(hit.id);
  if (it && it.t === 'sheet' && !hit.label && !S.sel.has(it.id)) it = null;
  if (!it && S.sel.size > 1 && !e.shiftKey) {
    const B = D.boxOf(selected());
    if (B && p[0] >= B.x && p[0] <= B.x + B.w && p[1] >= B.y && p[1] <= B.y + B.h) return moveG(e, p, null);
  }
  // a second click or tap on a text edits it; a double-click on empty canvas starts one
  const now = performance.now(), again = tap && tap.id === (it ? it.id : null) && now - tap.t < 450 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12;
  tap = e.shiftKey ? null : {id: it ? it.id : null, t: now, x: e.clientX, y: e.clientY};
  if (again && it && it.t === 'text') { tap = null; const id = it.id; return onUp(() => editText(id)); }
  if (again && !it && e.pointerType === 'mouse') { tap = null; select([]); return onUp(() => newText(p)); }
  if (!it) { if (!e.shiftKey) select([]); return e.pointerType === 'touch' ? panG(e) : marqueeG(e, p); }
  if (e.shiftKey) { toggle(it.id); return S.sel.has(it.id) ? moveG(e, p, null) : null; }
  const solo = S.sel.has(it.id) && S.sel.size > 1 ? it.id : null;
  if (!S.sel.has(it.id)) select([it.id]);
  return moveG(e, p, solo);
}
function moveG(e, p0, solo) {
  const start = selected(), dup = e.altKey, touch = e.pointerType === 'touch';
  let base = null, B0 = null, moving = false;
  const T = snapTargets(new Set([...start, ...contentsOf(start)].map(i => i.id)));
  begin();
  const g = {
    kind: 'select',
    move(ev) {
      const p = toWorld(ev.clientX, ev.clientY);
      let dx = p[0] - p0[0], dy = p[1] - p0[1];
      if (!moving) {
        if (Math.hypot(dx, dy) * cam.z < (touch ? 6 : 3)) return;
        moving = true; g.kind = 'move';
        let list = [...start, ...contentsOf(start)];
        if (dup) {
          const copies = cloneItems(list);
          setItems([...S.board.items, ...copies]);
          select(copies.slice(0, start.length).map(c => c.id));
          list = copies;
        }
        base = list; B0 = D.boxOf(list.slice(0, start.length));
        stage.classList.add('moving');
      }
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const s = snapBox({x: B0.x + dx, y: B0.y + dy, w: B0.w, h: B0.h}, T, ev.ctrlKey || ev.metaKey);
      dx += s.dx; dy += s.dy; guides = s.guides;
      replaceItems(new Map(base.map(it => [it.id, moveBy(it, dx, dy)])));
      ui();
    },
    up() { stage.classList.remove('moving'); guides = null; if (!moving && solo) select([solo]); end(); },
    cancel() { stage.classList.remove('moving'); guides = null; cancelG(); }
  };
  return g;
}
function hitsBox(it, box) {
  const b = D.bbox(it);
  if (it.t === 'sheet') return D.inside(b, box);
  if (!D.overlaps(b, box)) return false;
  if (!D.isInk(it.t)) return true;
  const sx = it.w / it.pw, sy = it.h / it.ph, c = D.centre(it);
  for (const pt of it.pts) {
    let q = [it.x + pt[0] * sx, it.y + pt[1] * sy];
    if (it.r) q = D.rotate(q, c, it.r);
    if (q[0] >= box.x && q[0] <= box.x + box.w && q[1] >= box.y && q[1] <= box.y + box.h) return true;
  }
  return false;
}
function marqueeG(e, p0) {
  const base = e.shiftKey ? [...S.sel] : [];
  const stop = () => { marq = null; ui(); };
  return {
    kind: 'marquee',
    move(ev) {
      const p = toWorld(ev.clientX, ev.clientY);
      const box = {x: Math.min(p0[0], p[0]), y: Math.min(p0[1], p[1]), w: Math.abs(p[0] - p0[0]), h: Math.abs(p[1] - p0[1])};
      if (!marq && box.w * cam.z < 4 && box.h * cam.z < 4) return;
      marq = box;
      select([...new Set([...base, ...S.board.items.filter(it => hitsBox(it, box)).map(it => it.id)])]);
      ui();
    },
    up: stop, cancel: stop
  };
}

/* handles: resize, rotate, line ends */
function handleG(h, e, p0) {
  const start = selected();
  if (!start.length) return null;
  begin();
  stage.classList.add('acting');
  const stop = () => { guides = null; dims = null; stage.classList.remove('acting'); };
  const move = h === 'rot' ? rotMove(start, p0) : h === 'a' || h === 'b' ? endMove(start[0], h) : resizeMove(start, h);
  return {kind: 'handle', move, up() { stop(); end(); }, cancel() { stop(); cancelG(); }};
}
const keepAspect = (it, hx, hy, shift) => hx && hy ? (['image', 'pen', 'marker', 'text'].includes(it.t) ? !shift : shift) : false;
function resizeOne(it, hx, hy, P, keep, fromCentre) {
  const c = D.centre(it), r = it.r || 0, cs = Math.cos(r), sn = Math.sin(r), u = [cs, sn], v = [-sn, cs];
  const ay = hy || (it.t === 'text' ? -1 : 0);
  const A = fromCentre ? c : [c[0] - u[0] * hx * it.w / 2 - v[0] * ay * it.h / 2, c[1] - u[1] * hx * it.w / 2 - v[1] * ay * it.h / 2];
  const d = [P[0] - A[0], P[1] - A[1]], k = fromCentre ? 2 : 1, min = 2 / cam.z;
  let w = hx ? Math.max(min, (d[0] * u[0] + d[1] * u[1]) * hx * k) : it.w;
  let h = hy ? Math.max(min, (d[0] * v[0] + d[1] * v[1]) * hy * k) : it.h;
  if (keep) { const s = Math.max(w / it.w, h / it.h); w = it.w * s; h = it.h * s; }
  let n;
  if (it.t === 'text') {
    if (hx && hy) { const s = w / it.w; n = D.fitText({...it, size: f1(Math.max(4, it.size * s)), w: it.fixed ? it.w * s : it.w}); }
    else n = D.fitText({...it, fixed: true, w: f1(Math.max(it.size * 0.6, w))});
    w = n.w; h = n.h;
  } else n = {...it, w: f1(w), h: f1(h)};
  const nc = fromCentre ? c : [A[0] + u[0] * hx * w / 2 + v[0] * ay * h / 2, A[1] + u[1] * hx * w / 2 + v[1] * ay * h / 2];
  return {...n, x: f1(nc[0] - w / 2), y: f1(nc[1] - h / 2)};
}
function scaleItem(it, A, sx, sy) {
  const sc = (x, y) => [A[0] + (x - A[0]) * sx, A[1] + (y - A[1]) * sy];
  if (it.t === 'line') { const [a, b] = D.lineEnds(it); return D.lineFrom(it, sc(a[0], a[1]), sc(b[0], b[1])); }
  const c = D.centre(it), nc = sc(c[0], c[1]);
  if (it.t === 'text') {
    const k = Math.sqrt(sx * sy), n = D.fitText({...it, size: f1(Math.max(4, it.size * k)), w: it.fixed ? it.w * k : it.w});
    return {...n, x: f1(nc[0] - n.w / 2), y: f1(nc[1] - n.h / 2)};
  }
  let w = it.w * sx, h = it.h * sy;
  if (it.r && Math.abs(sx - sy) > 1e-6) { const k = Math.sqrt(sx * sy); w = it.w * k; h = it.h * k; }
  return {...it, x: f1(nc[0] - w / 2), y: f1(nc[1] - h / 2), w: f1(w), h: f1(h)};
}
function resizeMove(start, h) {
  const hx = h.includes('e') ? 1 : h.includes('w') ? -1 : 0, hy = h.includes('s') ? 1 : h.includes('n') ? -1 : 0;
  const T = snapTargets(new Set(start.map(i => i.id)));
  if (start.length === 1) {
    const it = start[0];
    return ev => {
      let P = toWorld(ev.clientX, ev.clientY);
      if (!it.r) { const s = snapPt(P, T, ev.ctrlKey || ev.metaKey, !!hx, !!hy); P = s.p; guides = s.guides; }
      const n = resizeOne(it, hx, hy, P, keepAspect(it, hx, hy, ev.shiftKey), ev.altKey);
      dims = n;
      replaceItems(new Map([[it.id, n]]));
      ui();
    };
  }
  const B = D.boxOf(start);
  const A = [hx > 0 ? B.x : hx < 0 ? B.x + B.w : B.x + B.w / 2, hy > 0 ? B.y : hy < 0 ? B.y + B.h : B.y + B.h / 2];
  return ev => {
    let P = toWorld(ev.clientX, ev.clientY);
    const s = snapPt(P, T, ev.ctrlKey || ev.metaKey, !!hx, !!hy); P = s.p; guides = s.guides;
    let sx = hx ? Math.max(0.01, (P[0] - A[0]) * hx / B.w) : 1, sy = hy ? Math.max(0.01, (P[1] - A[1]) * hy / B.h) : 1;
    if (hx && hy && !ev.shiftKey) { const k = Math.max(sx, sy); sx = sy = k; }
    dims = {t: 'box', x: B.x, y: B.y, w: B.w * sx, h: B.h * sy, r: 0};
    replaceItems(new Map(start.map(it => [it.id, scaleItem(it, A, sx, sy)])));
    ui();
  };
}
function rotMove(start, p0) {
  const rot = start.filter(i => i.t !== 'sheet');
  const B = D.boxOf(rot), c = [B.x + B.w / 2, B.y + B.h / 2];
  const one = rot.length === 1 && rot[0].t !== 'line' ? rot[0] : null;
  const a0 = Math.atan2(p0[1] - c[1], p0[0] - c[0]);
  return ev => {
    const p = toWorld(ev.clientX, ev.clientY);
    let da = Math.atan2(p[1] - c[1], p[0] - c[0]) - a0;
    if (one) { let r = (one.r || 0) + da; if (ev.shiftKey) r = Math.round(r / ANG) * ANG; da = r - (one.r || 0); }
    else if (ev.shiftKey) da = Math.round(da / ANG) * ANG;
    const map = new Map();
    for (const it of rot) {
      if (it.t === 'line') { const [a, b] = D.lineEnds(it); map.set(it.id, D.lineFrom(it, D.rotate(a, c, da), D.rotate(b, c, da))); continue; }
      const ic = D.rotate(D.centre(it), c, da);
      map.set(it.id, {...it, x: f1(ic[0] - it.w / 2), y: f1(ic[1] - it.h / 2), r: norm((it.r || 0) + da)});
    }
    replaceItems(map);
    ui();
  };
}
function endMove(it, which) {
  const T = snapTargets(new Set([it.id]));
  const [a, b] = D.lineEnds(it);
  return ev => {
    let P = toWorld(ev.clientX, ev.clientY);
    const other = which === 'a' ? b : a;
    if (ev.shiftKey) { P = snapAngle(other, P); guides = null; }
    else { const s = snapPt(P, T, ev.ctrlKey || ev.metaKey); P = s.p; guides = s.guides; }
    const n = which === 'a' ? D.lineFrom(it, P, b) : D.lineFrom(it, a, P);
    dims = n;
    replaceItems(new Map([[it.id, n]]));
    ui();
  };
}

/* pen and marker */
function inkG(e, p0, t) {
  const st = S.st[t], pen = e.pointerType === 'pen', sim = !pen;
  const raw = [[p0[0], p0[1], pen ? Math.max(0.05, e.pressure) : 0.5]];
  const path = document.createElementNS(NS, 'path');
  if (t === 'pen') path.setAttribute('fill', st.color);
  else {
    path.setAttribute('fill', 'none'); path.setAttribute('stroke', st.color); path.setAttribute('stroke-width', st.size);
    path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
    if (st.op < 1) path.setAttribute('opacity', st.op);
    if (st.blend === 'multiply') path.style.mixBlendMode = 'multiply';
  }
  Ld.append(path);
  let raf = 0;
  const draw = () => { raf = 0; path.setAttribute('d', t === 'pen' ? D.outline(raw, st.size, sim) : D.markerPath(raw)); };
  draw();
  const stop = () => { cancelAnimationFrame(raf); path.remove(); };
  return {
    kind: 'ink', t0: performance.now(),
    move(ev) {
      const list = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
      for (const c of list.length ? list : [ev]) {
        const p = toWorld(c.clientX, c.clientY), q = raw[raw.length - 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) * cam.z < 0.7) continue;
        raw.push([p[0], p[1], pen ? Math.max(0.05, c.pressure) : 0.5]);
      }
      if (!raf) raf = requestAnimationFrame(draw);
    },
    up() {
      stop();
      const extra = t === 'marker' ? {op: st.op, blend: st.blend || 'normal'} : {};
      addItems([D.makeInk(t, raw, st.size, st.color, sim, extra)], false);
    },
    cancel: stop
  };
}

/* eraser: rub out bits of ink, or lift whole things */
function cutInk(it, p, r) {
  const sx = it.w / it.pw, sy = it.h / it.ph, c = D.centre(it);
  const q = it.r ? D.rotate(p, c, -it.r) : p;
  const lx = (q[0] - it.x) / sx, ly = (q[1] - it.y) / sy, k = Math.sqrt(sx * sy), lr = r / k + it.size * 0.3;
  const keep = it.pts.map(pt => Math.hypot(pt[0] - lx, pt[1] - ly) > lr);
  if (keep.every(Boolean)) return null;
  const runs = [];
  let run = [];
  it.pts.forEach((pt, i) => { if (keep[i]) run.push(pt); else if (run.length) { runs.push(run); run = []; } });
  if (run.length) runs.push(run);
  return runs.filter(rn => rn.length > 1).map(rn => {
    const world = rn.map(pt => { let w = [it.x + pt[0] * sx, it.y + pt[1] * sy]; if (it.r) w = D.rotate(w, c, it.r); return pt.length > 2 ? [w[0], w[1], pt[2]] : w; });
    return D.makeInk(it.t, world, it.size * k, it.stroke, it.sim, {op: it.op, blend: it.blend});
  });
}
function idsNear(p, r) {
  const ids = new Set(), [sx, sy] = toScr(p[0], p[1]), R = r * cam.z;
  for (const [dx, dy] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
    for (const el of document.elementsFromPoint(rect.left + sx + dx * R, rect.top + sy + dy * R)) {
      const g = el.closest && el.closest('[data-id]');
      if (g && Li.contains(g)) ids.add(g.dataset.id);
    }
  }
  return ids;
}
function eraseG(e, p0) {
  const st = S.st.eraser, whole = st.mode === 'whole', lifted = new Set();
  let last = p0;
  begin();
  const step = p => {
    const r = st.size / 2 / cam.z;
    if (whole) {
      for (const id of idsNear(p, r)) if (!lifted.has(id)) { lifted.add(id); const el = els.get(id); if (el) el.g.style.opacity = '0.18'; }
      return;
    }
    let changed = false;
    const out = [];
    for (const it of S.board.items) {
      if (!D.isInk(it.t)) { out.push(it); continue; }
      const b = D.bbox(it);
      if (p[0] < b.x - r || p[0] > b.x + b.w + r || p[1] < b.y - r || p[1] > b.y + b.h + r) { out.push(it); continue; }
      const frags = cutInk(it, p, r);
      if (!frags) { out.push(it); continue; }
      changed = true; out.push(...frags);
    }
    if (changed) setItems(out);
  };
  const walk = p => {
    const r = st.size / 2 / cam.z, d = Math.hypot(p[0] - last[0], p[1] - last[1]), n = Math.max(1, Math.ceil(d / (r * 0.6)));
    for (let i = 1; i <= n; i++) step([last[0] + (p[0] - last[0]) * i / n, last[1] + (p[1] - last[1]) * i / n]);
    last = p;
  };
  eraserAt = p0;
  step(p0);
  const unfade = () => { for (const id of lifted) { const el = els.get(id); if (el) el.g.style.opacity = ''; } };
  return {
    kind: 'erase',
    move(ev) { const p = toWorld(ev.clientX, ev.clientY); walk(p); eraserAt = p; ui(); },
    up(ev) { unfade(); if (lifted.size) removeItems([...lifted]); end(); if (ev && ev.pointerType === 'touch') eraserAt = null; },
    cancel() { unfade(); cancelG(); eraserAt = null; }
  };
}

/* shapes and sheets */
function boxG(e, p0, tool) {
  let id = null;
  begin();
  const make = b => {
    let it;
    if (tool === 'sheet') it = D.makeSheet(b, `Sheet ${S.board.items.filter(i => i.t === 'sheet').length + (id ? 0 : 1)}`, S.st.sheet.color);
    else { const st = S.st.shape; it = D.makeShape(st.kind, b, shapeStyle(st)); }
    if (id) { it.id = id; if (tool === 'sheet') it.name = byId(id).name; }
    return it;
  };
  const boxFrom = (p, ev) => {
    let dx = p[0] - p0[0], dy = p[1] - p0[1];
    if (ev.shiftKey) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = (dx < 0 ? -1 : 1) * m; dy = (dy < 0 ? -1 : 1) * m; }
    if (ev.altKey) return {x: p0[0] - Math.abs(dx), y: p0[1] - Math.abs(dy), w: 2 * Math.abs(dx), h: 2 * Math.abs(dy)};
    return {x: Math.min(p0[0], p0[0] + dx), y: Math.min(p0[1], p0[1] + dy), w: Math.abs(dx), h: Math.abs(dy)};
  };
  return {
    kind: 'draw',
    move(ev) {
      const p = toWorld(ev.clientX, ev.clientY);
      if (!id && Math.hypot(p[0] - p0[0], p[1] - p0[1]) * cam.z < 5) return;
      const it = make(boxFrom(p, ev));
      if (!id) { id = it.id; addItems([it], false); } else replaceItems(new Map([[id, it]]));
      dims = it;
      ui();
    },
    up() {
      if (!id) {
        let w, h, name = null;
        if (tool === 'sheet') { const pr = D.SHEETS.find(s => s[0] === S.st.sheet.preset) || D.SHEETS[0]; w = pr[2]; h = pr[3]; name = pr[1]; }
        else { w = 160; h = S.st.shape.kind === 'rect' ? 120 : 160; }
        const it = make({x: p0[0] - w / 2, y: p0[1] - h / 2, w, h});
        if (name) it.name = name;
        id = it.id;
        addItems([it], false);
      }
      dims = null;
      end();
      select([id]);
      if (!S.lock) setTool('select');
    },
    cancel() { dims = null; cancelG(); }
  };
}
export function addSheet(preset) {
  const pr = D.SHEETS.find(s => s[0] === preset) || D.SHEETS[0];
  const sheets = S.board.items.filter(i => i.t === 'sheet');
  let x, y;
  if (sheets.length) { const B = D.boxOf(sheets); x = B.x + B.w + 64; y = B.y; }
  else { const c = viewCentre(); x = c[0] - pr[2] / 2; y = c[1] - pr[3] / 2; }
  const it = D.makeSheet({x, y, w: pr[2], h: pr[3]}, pr[1], S.st.sheet.color);
  addItems([it]);
  setTool('select');
  fit([it], 1);
}

/* lines and arrows */
function lineG(e, p0, tool) {
  let id = null;
  begin();
  return {
    kind: 'draw',
    move(ev) {
      let p = toWorld(ev.clientX, ev.clientY);
      if (!id && Math.hypot(p[0] - p0[0], p[1] - p0[1]) * cam.z < 5) return;
      if (ev.shiftKey) p = snapAngle(p0, p);
      const it = D.makeLine(p0, p, lineStyle(S.st[tool]));
      if (!id) { id = it.id; addItems([it], false); } else { it.id = id; replaceItems(new Map([[id, it]])); }
      dims = it;
      ui();
    },
    up() {
      dims = null;
      if (!id) { cancelG(); return; }
      end();
      select([id]);
      if (!S.lock) setTool('select');
    },
    cancel() { dims = null; cancelG(); }
  };
}

/* text */
let edit = null;
function textG(e, p0) {
  const hit = hitOf(e.target), hitIt = hit && byId(hit.id);
  if (hitIt && hitIt.t === 'text') return onUp(() => editText(hitIt.id));
  let box = null;
  const stop = () => { marq = null; ui(); };
  return {
    kind: 'draw',
    move(ev) {
      const p = toWorld(ev.clientX, ev.clientY);
      if (Math.abs(p[0] - p0[0]) * cam.z > 8) {
        box = {x: Math.min(p0[0], p[0]), y: p0[1], w: Math.abs(p[0] - p0[0])};
        marq = {x: box.x, y: box.y, w: box.w, h: Math.max(Math.abs(p[1] - p0[1]), S.st.text.fsize * 1.2)};
        ui();
      }
    },
    up() {
      stop();
      if (!box) return newText(p0);
      const st = textStyle(S.st.text);
      begin();
      const it = D.fitText({...D.makeText([box.x, box.y + st.size * 0.6], st), fixed: true, w: f1(Math.max(st.size, box.w))});
      addItems([it]);
      editText(it.id, true);
    },
    cancel: stop
  };
}
function newText(p) {
  const it = D.makeText(p, textStyle(S.st.text));
  begin();
  addItems([it]);
  editText(it.id, true);
}
export function editText(id, fresh = false) {
  const it = byId(id);
  if (!it || !S.owner || it.t !== 'text') return;
  if (!fresh) begin();
  edit = {id, fresh};
  select([id]);
  editor.value = it.text;
  editor.hidden = false;
  render();
  placeEditor();
  editor.focus({preventScroll: true});
  if (!fresh) editor.select();
  emit('editing', true);
  ui();
}
function placeEditor() {
  const it = edit && byId(edit.id);
  if (!it) return;
  const z = cam.z, [sx, sy] = toScr(it.x, it.y), L = D.layout(it), s = editor.style;
  const tw = it.fixed ? it.w * z : Math.max(L.w, it.size * 0.5) * z + it.size * z * 0.7 + 6;
  const extra = it.fixed ? 0 : tw - it.w * z;
  const left = sx - (it.align === 'center' ? extra / 2 : it.align === 'right' ? extra : 0);
  s.left = f1(left) + 'px'; s.top = f1(sy) + 'px';
  s.width = f1(tw) + 'px'; s.height = f1(Math.max(L.h, L.lh) * z + 2) + 'px';
  s.font = `${it.weight} ${f1(it.size * z * 100) / 100}px/${f1(L.lh * z * 100) / 100}px "${it.font}"`;
  s.color = it.fill; s.textAlign = it.align;
  s.whiteSpace = it.fixed ? 'pre-wrap' : 'pre';
  s.opacity = it.op ?? 1;
  s.transformOrigin = `${f1(it.w * z / 2 + (sx - left))}px ${f1(it.h * z / 2)}px`;
  s.transform = it.r ? `rotate(${it.r}rad)` : '';
}
editor.addEventListener('input', () => {
  const it = edit && byId(edit.id);
  if (!it) return;
  const n = D.fitText({...it, text: editor.value});
  if (!it.fixed) { if (it.align === 'center') n.x = f1(it.x + (it.w - n.w) / 2); else if (it.align === 'right') n.x = f1(it.x + it.w - n.w); }
  replaceItems(new Map([[it.id, n]]));
  placeEditor();
  ui();
});
editor.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); commitEdit(); }
});
editor.addEventListener('blur', () => commitEdit());
export function commitEdit() {
  if (!edit) return;
  const {id, fresh} = edit;
  edit = null;
  editor.hidden = true;
  if (document.activeElement === editor) editor.blur();
  const e = els.get(id);
  if (e) e.g.style.visibility = '';
  const it = byId(id);
  if (!it || !it.text.trim()) { if (fresh) cancelG(); else { removeItems([id]); end(); } }
  else end();
  if (S.tool === 'text' && !S.lock) setTool('select');
  emit('editing', false);
  ui();
}
export const isEditing = () => !!edit;

/* pictures */
export async function addImageFiles(files, at) {
  const list = [...files].filter(f => f && f.type && f.type.startsWith('image/'));
  if (!list.length || !S.owner) return;
  const c = at || viewCentre(), made = [];
  const [vw, vh] = viewSize();
  for (let i = 0; i < list.length; i++) {
    try {
      const {data, w, h} = await D.readImage(list[i]);
      const src = await addImage(data);
      const k = Math.min(1, vw * 0.6 / w, vh * 0.6 / h), iw = f1(w * k), ih = f1(h * k), off = i * 24 / cam.z;
      made.push({id: D.uid(), t: 'image', x: f1(c[0] - iw / 2 + off), y: f1(c[1] - ih / 2 + off), w: iw, h: ih, r: 0, src, op: 1, blend: 'normal'});
    } catch (err) { emit('toast', err.message || 'Could not read that picture'); }
  }
  if (made.length) { addItems(made); setTool('select'); }
}
stage.addEventListener('dragover', e => { if (S.owner && [...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); stage.classList.add('drop'); } });
stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
stage.addEventListener('drop', e => {
  stage.classList.remove('drop');
  if (!S.owner || !e.dataTransfer?.files?.length) return;
  e.preventDefault();
  addImageFiles(e.dataTransfer.files, toWorld(e.clientX, e.clientY));
});
export const pointerWorld = () => lastClient ? toWorld(lastClient[0], lastClient[1]) : null;

/* ---------- wiring ---------- */
function showBoard() {
  for (const e of els.values()) e.g.remove();
  els.clear();
  hoverId = null; marq = null; guides = null; dims = null;
  const b = S.board;
  stage.dataset.bg = b ? b.bg : 'green';
  render();
  if (b && b.cam) { Object.assign(cam, b.cam); applyCam(); } else fit(null, 1);
}
on('board', showBoard);
on('items', render);
on('sel', ui);
on('bg', () => { stage.dataset.bg = S.board ? S.board.bg : 'green'; });
on('images', () => repaint(it => it.t === 'image'));
on('tool', () => {
  stage.dataset.tool = S.tool;
  if (S.tool !== 'eraser') eraserAt = null;
  if (S.tool !== 'select') hoverId = null;
  ui();
});
document.fonts.addEventListener?.('loadingdone', () => { clearTimeout(fontTimer); fontTimer = setTimeout(refit, 60); });
stage.dataset.tool = S.tool;
applyCam();
