/* ui.js: the chrome around the canvas: tools, the style panel, boards, export, unlock, shortcuts. */
import * as D from './draw.js';
import {S, on, emit, setTool, setLock, setSt, select, selected, replaceItems, addItems, removeItems, begin, end, undo, redo,
  canUndo, canRedo, arrange, align, distribute, duplicate, deleteSelected, nudge, selectAll, contentsOf, cloneItems, sheetUnder,
  boardList, open, newBoard, renameBoard, setShown, setBg, duplicateBoard, deleteBoard, importBoard, unlock, lockUp} from './store.js';
import {cam, zoomBy, zoomStep, fit, viewCentre, setInsets, addImageFiles, addSheet, editText, isEditing, pointerWorld, textStyle, preloadFont, ui as redrawOverlay} from './stage.js';
import {targets, preferred, download, copyPNG, boardFile} from './export.js';

const $ = s => document.querySelector(s);
const typing = el => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

/* ---------- icons ---------- */
const I = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  select: I('<path class="f" d="M6.6 3.6v15.6l4.2-4.1 2.8 6 2.6-1.2-2.8-5.9 5.8-.4z"/>'),
  hand: I('<path d="M8.3 11.4V5.8a1.4 1.4 0 0 1 2.8 0v4.5m0-.3V4.4a1.4 1.4 0 0 1 2.8 0v5.7m0-.2V5.9a1.4 1.4 0 0 1 2.8 0v7.4c0 4-2.4 6.9-6 6.9-2.6 0-4-1.1-5.4-3.2l-3.4-4.5a1.4 1.4 0 0 1 2.2-1.7l2.2 2.4"/>'),
  pen: I('<path d="M4.6 19.4 5.8 15 15.9 4.9a2 2 0 0 1 2.9 0l.3.3a2 2 0 0 1 0 2.9L9 18.2zM14.3 6.5l3.2 3.2"/>'),
  marker: I('<path d="m7.6 13.4 7.9-7.9a1.8 1.8 0 0 1 2.5 0l.4.4a1.8 1.8 0 0 1 0 2.5l-7.9 7.9zm0 0 2.9 2.9-1.8 1.8H5.3v-3.4zM13.5 7.5l2.9 2.9"/><path class="u" d="M3.5 21h9"/>'),
  eraser: I('<path d="M9.2 20h10.6M4.9 15.5l9.5-9.5a2 2 0 0 1 2.8 0l2.4 2.4a2 2 0 0 1 0 2.8L11.1 20H8.7l-3.8-3.8a.5.5 0 0 1 0-.7zM9.6 10.8l5.4 5.4"/>'),
  rect: I('<rect x="4" y="6" width="16" height="12" rx="1.2"/>'),
  ellipse: I('<ellipse cx="12" cy="12" rx="8.5" ry="6.8"/>'),
  triangle: I('<path d="M12 4.6 20.4 19H3.6z"/>'),
  diamond: I('<path d="M12 3.4 20.6 12 12 20.6 3.4 12z"/>'),
  star: I('<path d="m12 3.6 2.5 5.3 5.8.7-4.3 4 1.1 5.7-5.1-2.8-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/>'),
  hexagon: I('<path d="M12 3.5 19.4 7.8v8.4L12 20.5l-7.4-4.3V7.8z"/>'),
  line: I('<path d="M5 19 19 5"/>'),
  arrow: I('<path d="M5 19 19 5m-8.5 0H19v8.5"/>'),
  text: I('<path d="M5 7.2V4.8h14v2.4M12 4.8v14.4m-3 0h6"/>'),
  image: I('<rect x="3.5" y="5" width="17" height="14" rx="1.6"/><circle cx="9" cy="10" r="1.7"/><path d="m4 17.6 5-4.6 3.6 3.2 2.8-2.4 4.6 4"/>'),
  sheet: I('<path d="M6 3.5h8.6l3.9 3.9v13.1H6zm8.4 0v4h4"/>'),
  lock: I('<rect x="5.5" y="10.5" width="13" height="9.5" rx="1.6"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  pin: I('<path d="M9 4h6l-1 5 3.5 3.5v1.5h-11v-1.5L10 9zm3 10v6.5"/>'),
  undo: I('<path d="M9 14 4.5 9.5 9 5m-4.5 4.5h9a5.5 5.5 0 0 1 0 11h-3"/>'),
  redo: I('<path d="m15 14 4.5-4.5L15 5m4.5 4.5h-9a5.5 5.5 0 0 0 0 11h3"/>'),
  boards: I('<rect x="3.5" y="4" width="7" height="7" rx="1.2"/><rect x="13.5" y="4" width="7" height="7" rx="1.2"/><rect x="3.5" y="14" width="7" height="6" rx="1.2"/><rect x="13.5" y="14" width="7" height="6" rx="1.2"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  minus: I('<path d="M5 12h14"/>'),
  fit: I('<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>'),
  close: I('<path d="m6 6 12 12M18 6 6 18"/>'),
  more: I('<circle class="f" cx="5.5" cy="12" r="1.4"/><circle class="f" cx="12" cy="12" r="1.4"/><circle class="f" cx="18.5" cy="12" r="1.4"/>'),
  eye: I('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  eyeOff: I('<path d="m3.5 3.5 17 17M10 5.8c.6-.2 1.3-.3 2-.3 6 0 9.5 6.5 9.5 6.5s-1 1.9-2.9 3.7M6.4 6.9C3.9 8.6 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.5 4.2-1.1M9.9 9.9a2.8 2.8 0 0 0 4.2 4.2"/>'),
  trash: I('<path d="M4.5 7h15m-10-.2V4.5h5v2.3M6.5 7l1 13h9l1-13M10 10.5v6m4-6v6"/>'),
  copy: I('<rect x="8.5" y="8.5" width="11" height="11" rx="1.5"/><path d="M15.5 8.5v-3a1 1 0 0 0-1-1h-9a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3"/>'),
  front: I('<rect x="4" y="4" width="11" height="11" rx="1.2"/><rect class="f" x="9" y="9" width="11" height="11" rx="1.2"/>'),
  back: I('<rect class="f" x="9" y="9" width="11" height="11" rx="1.2"/><rect class="p" x="4" y="4" width="11" height="11" rx="1.2"/>'),
  forward: I('<rect x="5" y="11" width="14" height="9" rx="1.2"/><path d="M12 14V3.8M8.6 7.2 12 3.8l3.4 3.4"/>'),
  backward: I('<rect x="5" y="4" width="14" height="9" rx="1.2"/><path d="M12 10v10.2m-3.4-3.4 3.4 3.4 3.4-3.4"/>'),
  left: I('<path d="M4.5 3.5v17"/><rect x="7.5" y="6" width="11" height="4" rx="1"/><rect x="7.5" y="14" width="7" height="4" rx="1"/>'),
  hcenter: I('<path d="M12 3.5v17"/><rect x="5.5" y="6" width="13" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/>'),
  right: I('<path d="M19.5 3.5v17"/><rect x="5.5" y="6" width="11" height="4" rx="1"/><rect x="9.5" y="14" width="7" height="4" rx="1"/>'),
  top: I('<path d="M3.5 4.5h17"/><rect x="6" y="7.5" width="4" height="11" rx="1"/><rect x="14" y="7.5" width="4" height="7" rx="1"/>'),
  vmiddle: I('<path d="M3.5 12h17"/><rect x="6" y="5.5" width="4" height="13" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/>'),
  bottom: I('<path d="M3.5 19.5h17"/><rect x="6" y="5.5" width="4" height="11" rx="1"/><rect x="14" y="9.5" width="4" height="7" rx="1"/>'),
  distx: I('<path d="M4 3.5v17m16-17v17"/><rect x="9.5" y="7" width="5" height="10" rx="1"/>'),
  disty: I('<path d="M3.5 4h17m-17 16h17"/><rect x="7" y="9.5" width="10" height="5" rx="1"/>'),
  aleft: I('<path d="M4.5 6h15m-15 4h9m-9 4h15m-15 4h9"/>'),
  acenter: I('<path d="M4.5 6h15m-12 4h9m-12 4h15m-12 4h9"/>'),
  aright: I('<path d="M4.5 6h15m-9 4h9m-15 4h15m-9 4h9"/>'),
  solid: I('<path d="M3.5 12h17"/>'),
  dashed: I('<path d="M3.5 12h4m2.5 0h4m2.5 0h4"/>'),
  dotted: I('<path class="dots" d="M4 12h.01M8 12h.01M12 12h.01M16 12h.01M20 12h.01"/>'),
  hnone: I('<path d="M4 12h16"/>'),
  hend: I('<path d="M4 12h16m-5-5 5 5-5 5"/>'),
  hboth: I('<path d="M4 12h16m-5-5 5 5-5 5M9 7l-5 5 5 5"/>'),
  download: I('<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>'),
  help: I('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6m0 3.1h.01"/>'),
  drop: I('<path d="m14.6 5.6 3.8 3.8m-1.8-6a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8l-2.4 2.4-4-4zM14.2 7.8l-8.7 8.7-.9 3 3-.9 8.7-8.7"/>'),
  open: I('<path d="M4 18.5V6a1.5 1.5 0 0 1 1.5-1.5H10l2 2h6.5A1.5 1.5 0 0 1 20 8v10.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z"/>'),
  door: I('<path d="M14 4.5H6.5v15H14m-4-7.5h10.5m-3.5-3.5 3.5 3.5-3.5 3.5"/>')
};

/* ---------- small DOM helper ---------- */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

/* ---------- toasts ---------- */
const toastEl = $('#toast');
let toastT = 0;
export function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { toastEl.hidden = true; }, 2800);
}
on('toast', toast);

/* ---------- toolbar ---------- */
const toolsEl = $('#tools');
const TOOLS = [['select', 'Select', 'V'], ['hand', 'Hand', 'H'], 0, ['pen', 'Pen', 'P'], ['marker', 'Marker', 'M'], ['eraser', 'Eraser', 'E'], 0,
  ['shape', 'Shapes', 'R'], ['line', 'Line', 'L'], ['arrow', 'Arrow', 'A'], ['text', 'Text', 'T'], ['image', 'Picture', 'I'], ['sheet', 'Sheet of paper', 'S'], 0,
  ['lock', 'Keep the tool after drawing', 'Q']];
function buildTools() {
  toolsEl.replaceChildren(...TOOLS.map(t => t === 0 ? h('span', {class: 'sep', 'aria-hidden': 'true'}) : h('button', {
    class: 'tool' + (t[0] === 'lock' ? ' lockbtn' : ''), 'data-t': t[0], 'data-tip': t[1], 'data-key': t[2], 'aria-label': `${t[1]} (${t[2]})`, type: 'button',
    html: t[0] === 'shape' ? ICON[S.st.shape.kind] : t[0] === 'lock' ? ICON.pin : ICON[t[0]],
    onclick: () => {
      if (t[0] === 'lock') { setLock(!S.lock); return; }
      if (t[0] === 'image') { pickImages(); return; }
      setTool(t[0]);
    }
  })));
  syncTools();
}
function syncTools() {
  for (const b of toolsEl.querySelectorAll('.tool')) {
    const t = b.dataset.t;
    b.setAttribute('aria-pressed', t === 'lock' ? String(S.lock) : String(t === S.tool));
  }
  const sb = toolsEl.querySelector('[data-t=shape]');
  if (sb && sb.dataset.kind !== S.st.shape.kind) { sb.dataset.kind = S.st.shape.kind; sb.innerHTML = ICON[S.st.shape.kind]; }
}
const fileIn = $('#file'), boardIn = $('#file-board');
let pickAt = null;
export function pickImages(at = null) { pickAt = at; fileIn.value = ''; fileIn.click(); }
fileIn.addEventListener('change', () => { if (fileIn.files.length) addImageFiles(fileIn.files, pickAt); pickAt = null; });
on('pick-image', p => pickImages(p));
boardIn.addEventListener('change', async () => {
  const f = boardIn.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'design.boping.li') throw new Error('not a board file');
    await importBoard(data);
    closeDrawer();
    toast(`Opened “${data.name || 'board'}”`);
  } catch (e) { toast("That file isn't a board from here"); }
});

/* ---------- the style panel ---------- */
const panel = $('#panel'), ptitle = $('#panel-title'), pbody = $('#panel-body');
let pRaf = 0, busy = false, queued = false, selfSt = false, collapsed = innerWidth <= 700;
panel.classList.toggle('collapsed', collapsed);
panel.addEventListener('pointerdown', () => { busy = true; });
addEventListener('pointerup', () => { if (busy) { busy = false; if (queued) { queued = false; requestPanel(); } } }, true);
addEventListener('pointercancel', () => { busy = false; }, true);
$('#panel-toggle').setAttribute('aria-expanded', String(!collapsed));
$('.phead').addEventListener('click', () => {
  if (innerWidth > 700) return;
  collapsed = !collapsed;
  panel.classList.toggle('collapsed', collapsed);
  $('#panel-toggle').setAttribute('aria-expanded', String(!collapsed));
});
function requestPanel() {
  if (busy) { queued = true; return; }
  if (!pRaf) pRaf = requestAnimationFrame(renderPanel);
}
const differs = (a, b) => { for (const k in a) if (a[k] !== b[k]) return true; return false; };
function applySel(p, types, phase) {
  if (phase === 'live') begin();
  const map = new Map();
  for (const it of selected()) {
    if (types && !types.includes(it.t)) continue;
    const n = D.restyle(it, p);
    if (differs(n, it)) map.set(it.id, n);
  }
  if (map.size) replaceItems(map);
  if (phase === 'done') end();
}
const toolSet = (...groups) => p => { selfSt = true; for (const g of groups) setSt(g, p); selfSt = false; syncTools(); };
const selSet = (types, ...groups) => { const ts = groups.length ? toolSet(...groups) : null; return (p, phase) => { if (ts) ts(p); applySel(p, types, phase); }; };

const lbl = (text, extra) => h('div', {class: 'lbl'}, h('span', {}, text), extra);
const same = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();
function swatches(label, value, set, {none = false, list = D.INKS} = {}) {
  const row = h('div', {class: 'sw', role: 'group', 'aria-label': label});
  if (none) row.append(h('button', {type: 'button', class: 'swb none', title: 'None', 'aria-label': 'None', 'aria-pressed': String(!value), onclick: () => set(null)}));
  for (const [c, name] of list) row.append(h('button', {type: 'button', class: 'swb', style: `--c:${c}`, title: name, 'aria-label': name, 'aria-pressed': String(same(c, value)), onclick: () => set(c)}));
  const custom = value && !list.some(([c]) => same(c, value));
  row.append(h('label', {class: 'swb any' + (custom ? ' on' : ''), title: 'Any colour', style: custom ? `--c:${value}` : ''},
    h('input', {type: 'color', value: /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#000000', 'aria-label': `${label}: any colour`,
      oninput: e => set(e.target.value, 'live'), onchange: e => set(e.target.value, 'done')})));
  if (window.EyeDropper) row.append(h('button', {type: 'button', class: 'swb pick', title: 'Pick a colour off the screen', 'aria-label': 'Pick a colour off the screen', html: ICON.drop,
    onclick: async () => { try { const r = await new window.EyeDropper().open(); set(r.sRGBHex); } catch (e) { /* cancelled */ } }}));
  return h('div', {class: 'ctl'}, lbl(label), row);
}
function slider(label, value, min, max, step, set, fmt = v => v, toVal = v => v, fromVal = v => v) {
  const out = h('output', {}, fmt(value));
  return h('div', {class: 'ctl'}, lbl(label, out), h('input', {type: 'range', min, max, step, value: fromVal(value), 'aria-label': label,
    oninput: e => { const v = toVal(+e.target.value); out.textContent = fmt(v); set(v, 'live'); },
    onchange: e => set(toVal(+e.target.value), 'done')}));
}
function seg(label, opts, value, set, cls = '') {
  return h('div', {class: 'ctl'}, label && lbl(label), h('div', {class: 'seg ' + cls, role: 'group', 'aria-label': label || ''},
    opts.map(([v, t, ic]) => h('button', {type: 'button', class: ic ? 'ic' : '', 'aria-pressed': String(v === value), title: t, 'aria-label': t, html: ic || D.esc(t), onclick: () => set(v)}))));
}
const pct = v => Math.round(v * 100) + '%';
const opacity = (v, set) => slider('Opacity', v ?? 1, 5, 100, 1, set, pct, x => x / 100, x => Math.round(x * 100));
const blend = (v, set) => seg('Printing', [['normal', 'Normal'], ['multiply', 'Overprint']], v || 'normal', b => set({blend: b}));
const KINDS = D.SHAPES.map(k => [k, k[0].toUpperCase() + k.slice(1), ICON[k]]);
const WEIGHTS = {400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black'};

function textControls(v, set) {
  const f = D.FONTS.find(x => x[0] === v.font) || D.FONTS[0];
  const sizeIn = h('input', {type: 'number', class: 'num', min: 4, max: 800, value: v.size, 'aria-label': 'Text size',
    onchange: e => { const n = D.clamp(Math.round(+e.target.value || v.size), 4, 800); set({fsize: n}); }});
  for (const [name, , ws] of D.FONTS) preloadFont(name, ws[0]);
  return [
    h('div', {class: 'ctl'}, lbl('Font'), h('div', {class: 'fonts'}, D.FONTS.map(([name, label, ws]) => h('button', {type: 'button', 'aria-pressed': String(name === v.font), style: `font-family:"${name}";font-weight:${ws.includes(700) ? 700 : ws[ws.length - 1]}`,
      onclick: () => { const w = ws.includes(v.weight) ? v.weight : ws.reduce((a, b) => Math.abs(b - v.weight) < Math.abs(a - v.weight) ? b : a); set({font: name, weight: w}); }}, label)))),
    h('div', {class: 'ctl'}, lbl('Size', sizeIn), h('input', {type: 'range', min: 0, max: 100, step: 0.1, value: Math.log(v.size / 8) / Math.log(400 / 8) * 100, 'aria-label': 'Text size',
      oninput: e => { const n = Math.round(8 * Math.pow(400 / 8, +e.target.value / 100)); sizeIn.value = n; set({fsize: n}, 'live'); },
      onchange: e => set({fsize: Math.round(8 * Math.pow(400 / 8, +e.target.value / 100))}, 'done')})),
    f[2].length > 1 && seg('Weight', f[2].map(w => [w, WEIGHTS[w] || String(w)]), v.weight, w => set({weight: w}), 'wrap'),
    seg('Align', [['left', 'Left', ICON.aleft], ['center', 'Centre', ICON.acenter], ['right', 'Right', ICON.aright]], v.align, a => set({align: a})),
    swatches('Colour', v.color, (c, ph) => set({color: c}, ph))
  ];
}
function shapeControls(v, set, kinds = true) {
  return [
    kinds && seg('Shape', KINDS, v.kind, k => set({kind: k}), 'kinds'),
    swatches('Fill', v.fill, (c, ph) => set({fill: c}, ph), {none: true}),
    swatches('Outline', v.sw ? v.color : null, (c, ph) => set(c ? {color: c, ...(v.sw ? {} : {sw: 3})} : {sw: 0}, ph), {none: true}),
    v.sw > 0 && slider('Outline width', v.sw, 1, 40, 1, (n, ph) => set({sw: n}, ph), n => n + ' px'),
    v.sw > 0 && seg('Outline style', [['solid', 'Solid', ICON.solid], ['dashed', 'Dashed', ICON.dashed], ['dotted', 'Dotted', ICON.dotted]], v.dash || 'solid', d => set({dash: d})),
    v.kind === 'rect' && slider('Corners', v.rad || 0, 0, 200, 1, (n, ph) => set({rad: n}, ph), n => n + ' px'),
    opacity(v.op, (n, ph) => set({op: n}, ph)),
    blend(v.blend, set)
  ];
}
function lineControls(v, set) {
  return [
    swatches('Colour', v.color, (c, ph) => set({color: c}, ph)),
    slider('Width', v.sw, 1, 40, 1, (n, ph) => set({sw: n}, ph), n => n + ' px'),
    seg('Style', [['solid', 'Solid', ICON.solid], ['dashed', 'Dashed', ICON.dashed], ['dotted', 'Dotted', ICON.dotted]], v.dash || 'solid', d => set({dash: d})),
    seg('Ends', [['none', 'Plain', ICON.hnone], ['end', 'Arrow', ICON.hend], ['both', 'Both ends', ICON.hboth]], v.head || 'none', x => set({head: x})),
    opacity(v.op, (n, ph) => set({op: n}, ph))
  ];
}
const PAPERS = [['#ffffff', 'White'], ['#f6f1e4', 'Cream'], ['#ece7da', 'Newsprint'], ['#d9d6cc', 'Grey board'], ['#1d1d1b', 'Black'], ['#ffe800', 'Yellow'], ['#ff48b0', 'Pink'], ['#5ec8e5', 'Aqua'], ['#0078bf', 'Blue']];
function sheetSizeSelect(it) {
  const cur = D.SHEETS.find(s => Math.abs(s[2] - it.w) < 1 && Math.abs(s[3] - it.h) < 1);
  return h('div', {class: 'ctl'}, lbl('Size'), h('select', {'aria-label': 'Sheet size', onchange: e => {
    const pr = D.SHEETS.find(s => s[0] === e.target.value);
    if (pr) replaceItems(new Map([[it.id, {...it, w: pr[2], h: pr[3]}]]));
  }}, !cur && h('option', {value: '', selected: true}, `Custom ${Math.round(it.w)} × ${Math.round(it.h)}`), D.SHEETS.map(s => h('option', {value: s[0], selected: cur && cur[0] === s[0]}, `${s[1]}  ${s[2]} × ${s[3]}`))));
}

function sections() {
  const out = [];
  if (S.tool === 'select' || S.tool === 'hand') {
    const sel = S.tool === 'select' ? selected() : [];
    if (sel.length) return ['sel', selSections(sel)];
    return ['board', boardSections()];
  }
  const t = S.tool, st = S.st[t] || {};
  if (t === 'pen') out.push(swatches('Colour', st.color, c => toolSet('pen')({color: c})), slider('Size', st.size, 1, 48, 1, n => toolSet('pen')({size: n}), n => n + ' px'),
    h('p', {class: 'hint'}, 'A stylus draws with pressure. With a mouse, faster strokes come out thinner.'));
  else if (t === 'marker') out.push(swatches('Colour', st.color, c => toolSet('marker')({color: c})), slider('Size', st.size, 2, 96, 1, n => toolSet('marker')({size: n}), n => n + ' px'),
    opacity(st.op, n => toolSet('marker')({op: n})), blend(st.blend, p => toolSet('marker')(p)));
  else if (t === 'eraser') out.push(seg('Erase', [['rub', 'Rub out ink'], ['whole', 'Whole things']], st.mode, m => toolSet('eraser')({mode: m}), 'wide'),
    slider('Size', st.size, 6, 160, 1, n => toolSet('eraser')({size: n}), n => n + ' px'),
    h('p', {class: 'hint'}, st.mode === 'rub' ? 'Rubs out pen and marker lines where you drag.' : 'Lifts anything you drag across: shapes, text, pictures, lines.'));
  else if (t === 'shape') out.push(...shapeControls(st, (p) => toolSet('shape')(p)));
  else if (t === 'line' || t === 'arrow') out.push(...lineControls(st, p => toolSet(t)(p)));
  else if (t === 'text') out.push(...textControls({...st, size: st.fsize}, p => toolSet('text')(p)), h('p', {class: 'hint'}, 'Click to type. Drag first to make a box that wraps.'));
  else if (t === 'sheet') out.push(h('div', {class: 'ctl'}, lbl('Lay down a sheet'), h('div', {class: 'presets'}, D.SHEETS.map(s => h('button', {type: 'button', 'aria-pressed': String(st.preset === s[0]),
    onclick: () => { toolSet('sheet')({preset: s[0]}); addSheet(s[0]); }}, h('span', {class: 'pv', style: `--w:${s[2]};--h:${s[3]}`}), h('span', {}, s[1]), h('small', {}, `${s[2]} × ${s[3]}`))))),
    swatches('Paper', st.color, c => toolSet('sheet')({color: c}), {list: PAPERS}),
    h('p', {class: 'hint'}, 'Or drag on the mat to cut a sheet to any size. Things on a sheet move with it and export with it.'));
  return ['tool', out];
}
function selSections(sel) {
  const out = [];
  const texts = sel.filter(i => i.t === 'text'), shapes = sel.filter(i => D.isShape(i.t)), lines = sel.filter(i => i.t === 'line');
  const inks = sel.filter(i => D.isInk(i.t)), sheets = sel.filter(i => i.t === 'sheet'), rest = sel.filter(i => i.t !== 'sheet');
  if (sheets.length && sheets.length === sel.length) {
    const s0 = sheets[0];
    if (sheets.length === 1) out.push(h('div', {class: 'ctl'}, lbl('Name'), h('input', {type: 'text', class: 'txt', value: s0.name || '', maxlength: 60, 'aria-label': 'Sheet name',
      onchange: e => applySel({name: e.target.value.trim() || 'Sheet'}, ['sheet']), onkeydown: e => { if (e.key === 'Enter') e.target.blur(); }})), sheetSizeSelect(s0));
    out.push(swatches('Paper', s0.fill, (c, ph) => applySel({color: c || '#ffffff'}, ['sheet'], ph), {list: PAPERS}));
    if (sheets.length === 1 && sel.length === 1) out.push(h('div', {class: 'ctl'}, h('button', {type: 'button', class: 'btn wide', onclick: () => openExport(`sheet:${s0.id}`)}, ICON.download && h('span', {html: ICON.download}), 'Export this sheet')));
  }
  if (texts.length) {
    const t0 = texts[0];
    out.push(...textControls({font: t0.font, size: t0.size, weight: t0.weight, align: t0.align, color: t0.fill}, selSet(['text'], 'text')));
  }
  if (shapes.length) {
    const s0 = shapes[0];
    out.push(...shapeControls({kind: s0.t, fill: s0.fill, color: s0.stroke, sw: s0.sw, dash: s0.dash, rad: s0.rad, op: s0.op, blend: s0.blend}, selSet(D.SHAPES, 'shape'), true));
  }
  if (lines.length) { const l0 = lines[0]; out.push(...lineControls({color: l0.stroke, sw: l0.sw, dash: l0.dash, head: l0.head, op: l0.op}, selSet(['line']))); }
  if (inks.length) {
    const k0 = inks[0];
    out.push(swatches(shapes.length || texts.length || lines.length ? 'Ink colour' : 'Colour', k0.stroke, (c, ph) => applySel({color: c}, ['pen', 'marker'], ph)),
      slider('Line size', k0.size, 1, 96, 1, (n, ph) => applySel({size: n}, ['pen', 'marker'], ph), n => n + ' px'));
  }
  if (rest.length && !shapes.length && !lines.length) out.push(opacity(rest[0].op, (n, ph) => applySel({op: n}, null, ph)), blend(rest[0].blend, p => applySel(p, null)));
  const acts = [];
  if (rest.length) acts.push(h('div', {class: 'ctl'}, lbl('Order'), h('div', {class: 'seg icons'}, [['back', 'To back  Shift+['], ['backward', 'Backward  ['], ['forward', 'Forward  ]'], ['front', 'To front  Shift+]']].map(([k, t]) => h('button', {type: 'button', title: t, 'aria-label': t, html: ICON[k], onclick: () => arrange(k)})))));
  const onSheet = sel.length === 1 && rest.length === 1 && sheetUnder(sel[0]);
  if (sel.length > 1 || onSheet) acts.push(h('div', {class: 'ctl'}, lbl(onSheet ? 'Align on the sheet' : 'Align'), h('div', {class: 'seg icons'},
    [['left', 'Left'], ['hcenter', 'Centre'], ['right', 'Right'], ['top', 'Top'], ['vmiddle', 'Middle'], ['bottom', 'Bottom']].map(([k, t]) => h('button', {type: 'button', title: t, 'aria-label': `Align ${t.toLowerCase()}`, html: ICON[k], onclick: () => align(k)})),
    sel.length > 2 && [['distx', 'Space evenly across', 'x'], ['disty', 'Space evenly down', 'y']].map(([k, t, ax]) => h('button', {type: 'button', title: t, 'aria-label': t, html: ICON[k], onclick: () => distribute(ax)})))));
  acts.push(h('div', {class: 'ctl acts'},
    texts.length === 1 && sel.length === 1 && h('button', {type: 'button', class: 'btn ghost', onclick: () => editText(texts[0].id)}, 'Edit text'),
    h('button', {type: 'button', class: 'btn ghost', title: 'Duplicate  Ctrl+D', onclick: duplicate}, h('span', {html: ICON.copy}), 'Duplicate'),
    h('button', {type: 'button', class: 'btn ghost danger', title: 'Delete  Del', onclick: deleteSelected}, h('span', {html: ICON.trash}), 'Delete')));
  return [...out, ...acts];
}
function boardSections() {
  const b = S.board;
  if (!b) return [];
  return [
    h('div', {class: 'ctl'}, lbl('Mat'), h('div', {class: 'mats'}, D.BGS.map(([id, name, c]) => h('button', {type: 'button', class: 'mat-' + id, title: name, 'aria-label': name, 'aria-pressed': String(b.bg === id), style: `--c:${c}`, onclick: () => setBg(id)})))),
    h('div', {class: 'ctl'}, h('label', {class: 'switch'}, h('input', {type: 'checkbox', checked: b.shown, onchange: e => { setShown(b.id, e.target.checked); toast(e.target.checked ? 'Visitors can see this board now' : 'Only you can see this board now'); }}),
      h('span', {class: 'knob', 'aria-hidden': 'true'}), h('span', {}, 'Show on design.boping.li')),
    h('p', {class: 'hint'}, b.shown ? 'Anyone with the link can look at this board. Only you can change it.' : 'Only you can see this board.')),
    h('p', {class: 'hint tips'}, matchMedia('(pointer: coarse)').matches ? 'Drag the mat with one finger to look around, and pinch to zoom.' : 'Hold Space and drag, or scroll, to move around. Ctrl + scroll zooms. Press ? for every shortcut.')
  ];
}
const TITLES = {pen: 'Pen', marker: 'Marker', eraser: 'Eraser', shape: 'Shapes', line: 'Line', arrow: 'Arrow', text: 'Text', sheet: 'Sheets'};
const NAMES = {pen: 'drawing', marker: 'marker line', text: 'text', image: 'picture', sheet: 'sheet', line: 'line'};
function renderPanel() {
  pRaf = 0;
  if (!S.owner || !S.ready) { panel.hidden = true; return; }
  const [kind, list] = sections();
  let title;
  if (kind === 'sel') {
    const sel = selected(), t0 = sel[0].t, one = sel.every(i => i.t === t0 || (D.isShape(i.t) && D.isShape(t0)));
    title = sel.length === 1 ? (D.isShape(t0) ? 'Shape' : (NAMES[t0] || t0)[0].toUpperCase() + (NAMES[t0] || t0).slice(1)) : `${sel.length} ${one ? (D.isShape(t0) ? 'shapes' : (NAMES[t0] || t0) + 's') : 'things'}`;
  } else title = kind === 'board' ? 'Board' : TITLES[S.tool] || '';
  ptitle.textContent = title;
  pbody.replaceChildren(...list.filter(Boolean));
  panel.hidden = false;
  panel.dataset.kind = kind;
}

/* ---------- top bar ---------- */
const nameEl = $('#b-name'), statusEl = $('#status'), undoB = $('#b-undo'), redoB = $('#b-redo'), shownEl = $('#b-shown');
const STATUS = {idle: '', loading: 'Opening…', saving: 'Saving…', saved: 'Saved', offline: 'Saved on this device', error: 'Not synced yet', locked: 'Unlock again to sync'};
function renderTop() {
  const b = S.board;
  nameEl.textContent = b ? b.name : 'design.boping.li';
  document.title = b ? `${b.name} · design.boping.li` : 'design.boping.li';
  shownEl.hidden = !(S.owner && b && b.shown);
  undoB.disabled = !canUndo(); redoB.disabled = !canRedo();
  renderStatus();
}
function renderStatus() {
  const s = S.owner ? STATUS[S.status] || '' : S.status === 'offline' ? "Can't reach the boards right now" : '';
  statusEl.textContent = s;
  statusEl.dataset.s = S.status;
}
nameEl.addEventListener('click', () => {
  if (!S.owner || !S.board) { if (!S.owner) openDrawer(); return; }
  const b = S.board;
  const inp = h('input', {type: 'text', class: 'dymo-in', value: b.name, maxlength: 80, 'aria-label': 'Board name'});
  nameEl.hidden = true;
  nameEl.after(inp);
  inp.focus(); inp.select();
  let done = false;
  const finish = ok => { if (done) return; done = true; if (ok) renameBoard(b.id, inp.value); inp.remove(); nameEl.hidden = false; renderTop(); };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
  inp.addEventListener('blur', () => finish(true));
});
undoB.innerHTML = ICON.undo; redoB.innerHTML = ICON.redo;
undoB.addEventListener('click', undo);
redoB.addEventListener('click', redo);
$('#b-boards').innerHTML = ICON.boards;
$('#b-boards').addEventListener('click', () => drawerOpen ? closeDrawer() : openDrawer());
$('#b-export').addEventListener('click', () => openExport());
$('#b-me').addEventListener('click', e => openUnlock(e.currentTarget));
$('#b-help').innerHTML = ICON.help;
$('#b-help').addEventListener('click', e => openHelp(e.currentTarget));

/* ---------- zoom ---------- */
const zoomEl = $('#zoom');
zoomEl.replaceChildren(
  h('button', {type: 'button', 'aria-label': 'Zoom out', title: 'Zoom out  −', html: ICON.minus, onclick: () => zoomStep(-1)}),
  h('button', {type: 'button', class: 'pctb', id: 'zoom-pct', title: 'Back to 100%  Shift+0', onclick: () => zoomBy(1 / cam.z)}, '100%'),
  h('button', {type: 'button', 'aria-label': 'Zoom in', title: 'Zoom in  +', html: ICON.plus, onclick: () => zoomStep(1)}),
  h('button', {type: 'button', 'aria-label': 'Fit everything', title: 'Fit everything  Shift+1', html: ICON.fit, onclick: () => fit(null, 2)}));
on('cam', () => { $('#zoom-pct').textContent = Math.round(cam.z * 100) + '%'; });

/* ---------- popovers ---------- */
const pop = $('#pop');
let popFor = null;
function openPop(anchor, kids, cls = '') {
  pop.className = 'pop ' + cls;
  pop.replaceChildren(...kids.filter(Boolean));
  pop.hidden = false;
  popFor = anchor;
  const r = anchor ? anchor.getBoundingClientRect() : null;
  if (r && innerWidth > 700) {
    const w = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    pop.style.top = r.top > innerHeight / 2 ? '' : (r.bottom + 8) + 'px';
    pop.style.bottom = r.top > innerHeight / 2 ? (innerHeight - r.top + 8) + 'px' : '';
  } else { pop.style.left = ''; pop.style.top = ''; pop.style.bottom = ''; }
  const f = pop.querySelector('[autofocus]') || pop.querySelector('button, input, select');
  if (f && innerWidth > 700) f.focus({preventScroll: true});
}
function closePop() { if (pop.hidden) return false; pop.hidden = true; pop.replaceChildren(); popFor = null; return true; }
addEventListener('pointerdown', e => {
  if (!pop.hidden && !pop.contains(e.target) && !(popFor && popFor.contains(e.target))) closePop();
}, true);

let exFmt = 'png', exScale = 2;
function openExport(want) {
  const list = targets();
  if (!list.length) { toast('Nothing to export yet'); return; }
  let t = list.find(x => x.id === want) || preferred(list);
  const sizeNote = h('small', {class: 'note'});
  const scaleRow = h('div', {class: 'ctl'});
  const draw = () => {
    scaleRow.replaceChildren(...(exFmt === 'svg' ? [h('p', {class: 'hint'}, 'Vector file. Text stays text; it uses the fonts from Google Fonts when opened in a browser.')] : [seg('Size', [[1, '1×'], [2, '2×'], [3, '3×'], [4, '4×']], exScale, v => { exScale = v; draw(); })]));
    const it = S.board.items.find(i => i.id === t.sid);
    sizeNote.textContent = exFmt === 'svg' ? '' : t.kind === 'sheet' && it ? `${Math.round(it.w * exScale)} × ${Math.round(it.h * exScale)} px` : '';
    fmtRow.replaceChildren(seg('Format', [['png', 'PNG'], ['jpg', 'JPG'], ['svg', 'SVG']], exFmt, v => { exFmt = v; draw(); }));
  };
  const fmtRow = h('div');
  const pick = h('select', {'aria-label': 'What to export', onchange: e => { t = list.find(x => x.id === e.target.value); draw(); }}, list.map(x => h('option', {value: x.id, selected: x.id === t.id}, x.kind === 'sheet' ? `Sheet: ${x.label}` : x.label)));
  const go = h('button', {type: 'button', class: 'btn', autofocus: true, onclick: async () => {
    go.disabled = true; go.textContent = 'Making…';
    try { await download(t, exFmt, exScale); closePop(); } catch (e) { toast(e.message || 'Export failed'); go.disabled = false; go.textContent = 'Download'; }
  }}, 'Download');
  const copy = navigator.clipboard && window.ClipboardItem ? h('button', {type: 'button', class: 'btn ghost', onclick: async () => {
    try { await copyPNG(t, exScale); toast('Copied as a picture'); closePop(); } catch (e) { toast("Couldn't copy here. Try Download."); }
  }}, 'Copy picture') : null;
  draw();
  openPop($('#b-export'), [
    h('h2', {}, 'Export'),
    h('div', {class: 'ctl'}, lbl('What'), pick),
    fmtRow, scaleRow, sizeNote,
    h('div', {class: 'row'}, go, copy),
    S.owner && h('div', {class: 'foot'}, h('button', {type: 'button', class: 'link', onclick: () => { boardFile(S.board); closePop(); }}, 'Download the board file (.json)'), h('small', {}, 'Keeps everything, pictures included. Open it again from Boards.'))
  ], 'export');
}
function openUnlock(anchor) {
  const err = h('p', {class: 'err', role: 'alert'});
  const inp = h('input', {type: 'password', id: 'pp', autocomplete: 'current-password', autofocus: true, 'aria-label': 'Passphrase', placeholder: 'Passphrase'});
  const btn = h('button', {type: 'submit', class: 'btn'}, 'Unlock');
  const form = h('form', {class: 'unlock', onsubmit: async e => {
    e.preventDefault();
    if (!inp.value.trim()) { inp.focus(); return; }
    btn.disabled = true; btn.textContent = 'Checking…'; err.textContent = '';
    try {
      if (await unlock(inp.value)) { btn.textContent = 'Welcome back'; location.reload(); return; }
      err.textContent = "That's not it.";
    } catch (x) { err.textContent = "Couldn't check right now. Try again in a minute."; }
    btn.disabled = false; btn.textContent = 'Unlock';
    inp.select();
  }}, h('label', {for: 'pp'}, 'This is Boping’s space. If it’s you, unlock to make things.'), inp, btn, err);
  openPop(anchor, [h('h2', {}, "It's me"), form], 'unlockpop');
}
const KEYLIST = [['V', 'Select'], ['H or Space', 'Move around'], ['P', 'Pen'], ['M', 'Marker'], ['E', 'Eraser'], ['R / O', 'Rectangle / ellipse'], ['L / A', 'Line / arrow'], ['T', 'Text'], ['I', 'Picture'], ['S', 'Sheet of paper'], ['Q', 'Keep the tool'],
  ['Double-click', 'Edit a text, or start one'], ['Enter / Esc', 'Edit text / finish'], ['Shift while drawing', 'Square, circle, 15° steps'], ['Alt + drag', 'Copy while moving'], ['Ctrl while moving', 'No snapping'], ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'], ['Ctrl+D', 'Duplicate'], ['Ctrl+C / Ctrl+V', 'Copy / paste'],
  ['[ and ]', 'Backward / forward'], ['Arrows', 'Nudge (Shift: 10)'], ['Ctrl + scroll', 'Zoom'], ['Shift+1 / Shift+2', 'Fit all / fit selection'], ['Ctrl+E', 'Export']];
function openHelp(anchor) {
  openPop(anchor, [h('h2', {}, 'Shortcuts'), h('dl', {class: 'keys'}, (S.owner ? KEYLIST : KEYLIST.filter(k => /Move|Zoom|Fit/.test(k[1]))).map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))], 'help');
}

/* ---------- boards drawer ---------- */
const drawer = $('#drawer');
let drawerOpen = false, menuFor = null, renaming = null, confirming = null;
const ago = t => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`;
  return new Date(t).toLocaleDateString();
};
addEventListener('pointerdown', e => {
  if (drawerOpen && !drawer.contains(e.target) && !$('#b-boards').contains(e.target) && !pop.contains(e.target)) { e.preventDefault(); e.stopPropagation(); closeDrawer(); }
}, true);
function openDrawer() { drawerOpen = true; drawer.hidden = false; document.body.classList.add('drawer-open'); renderDrawer(); }
function closeDrawer() { drawerOpen = false; drawer.hidden = true; document.body.classList.remove('drawer-open'); menuFor = renaming = confirming = null; }
function card(b) {
  const cur = S.board && S.board.id === b.id;
  const th = b.thumb ? h('img', {src: b.thumb, alt: '', loading: 'lazy'}) : h('span', {class: 'blank', style: `--c:${D.bgColour(b.bg)}`});
  const li = h('li', {class: 'bcard' + (cur ? ' cur' : '')});
  if (renaming === b.id) {
    const inp = h('input', {type: 'text', class: 'txt', value: b.name, maxlength: 80, 'aria-label': 'Board name'});
    const save = () => { renameBoard(b.id, inp.value); renaming = null; renderDrawer(); renderTop(); };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') save(); if (e.key === 'Escape') { renaming = null; renderDrawer(); } });
    inp.addEventListener('blur', save);
    li.append(h('div', {class: 'th'}, th), inp);
    setTimeout(() => { inp.focus(); inp.select(); });
    return li;
  }
  li.append(h('button', {type: 'button', class: 'openb', 'aria-current': cur ? 'true' : null, onclick: () => { open(b.id); closeDrawer(); }},
    h('span', {class: 'th'}, th), h('span', {class: 'nm'}, b.name), h('span', {class: 'meta'}, S.owner ? `${ago(b.updated)}${b.shown ? ' · shown' : ''}` : '')));
  if (S.owner) {
    li.append(h('div', {class: 'bacts'},
      h('button', {type: 'button', class: 'ib' + (b.shown ? ' on' : ''), title: b.shown ? 'Shown on the site: click to hide' : 'Hidden: click to show on the site', 'aria-label': b.shown ? 'Hide from visitors' : 'Show to visitors', html: b.shown ? ICON.eye : ICON.eyeOff,
        onclick: () => { setShown(b.id, !b.shown); toast(!b.shown ? `“${b.name}” is hidden` : `“${b.name}” is on the site`); }}),
      h('button', {type: 'button', class: 'ib', title: 'More', 'aria-label': `More for ${b.name}`, 'aria-expanded': String(menuFor === b.id), html: ICON.more, onclick: () => { menuFor = menuFor === b.id ? null : b.id; confirming = null; renderDrawer(); }})));
    if (menuFor === b.id) {
      if (confirming === b.id) li.append(h('div', {class: 'bmenu confirm'}, h('p', {}, `Delete “${b.name}” for good? This can't be undone.`),
        h('button', {type: 'button', class: 'btn danger', onclick: async () => { menuFor = confirming = null; await deleteBoard(b.id); renderDrawer(); toast('Board deleted'); }}, 'Delete'),
        h('button', {type: 'button', class: 'btn ghost', onclick: () => { confirming = null; renderDrawer(); }}, 'Keep it')));
      else li.append(h('div', {class: 'bmenu'},
        h('button', {type: 'button', onclick: () => { renaming = b.id; menuFor = null; renderDrawer(); }}, 'Rename'),
        h('button', {type: 'button', onclick: async () => { menuFor = null; await duplicateBoard(b.id); renderDrawer(); }}, 'Duplicate'),
        h('button', {type: 'button', class: 'danger', onclick: () => { confirming = b.id; renderDrawer(); }}, 'Delete…')));
    }
  }
  return li;
}
function renderDrawer() {
  if (!drawerOpen) return;
  const list = boardList().filter(b => S.owner || b.shown);
  drawer.replaceChildren(
    h('div', {class: 'dhead'}, h('h2', {}, S.owner ? 'Your boards' : 'Boards'), h('button', {type: 'button', class: 'ib', 'aria-label': 'Close', html: ICON.close, onclick: closeDrawer})),
    S.owner && h('button', {type: 'button', class: 'btn newb', onclick: () => { newBoard(); closeDrawer(); }}, h('span', {html: ICON.plus}), 'New board'),
    list.length ? h('ul', {class: 'bcards'}, list.map(card)) : h('p', {class: 'hint'}, 'Nothing pinned up yet.'),
    h('div', {class: 'dfoot'},
      S.owner && h('button', {type: 'button', class: 'link', onclick: () => { boardIn.value = ''; boardIn.click(); }}, h('span', {html: ICON.open}), 'Open a board file'),
      S.owner && h('button', {type: 'button', class: 'link', onclick: () => lockUp()}, h('span', {html: ICON.door}), 'Lock this device'),
      !S.owner && h('button', {type: 'button', class: 'link', onclick: e => openUnlock(e.currentTarget)}, h('span', {html: ICON.lock}), "It's me"),
      h('a', {class: 'link', href: 'https://www.boping.li'}, '← boping.li')));
}

/* ---------- empty board note ---------- */
const emptyEl = $('#empty');
function renderEmpty() {
  const b = S.board;
  const show = S.ready && (!b || (b.loaded && !b.items.length));
  emptyEl.hidden = !show;
  if (!show) return;
  if (!b) emptyEl.innerHTML = '<p class="t">Nothing pinned up yet.</p><p>Boping hasn’t put any boards up here so far. <a href="https://www.boping.li">Back to boping.li</a></p>';
  else if (!S.owner) emptyEl.innerHTML = '<p class="t">This board is empty.</p>';
  else emptyEl.innerHTML = '<p class="t">A clean mat.</p><p>Draw with <kbd>P</kbd>, make shapes with <kbd>R</kbd>, type with <kbd>T</kbd>, or drop a picture in. <kbd>S</kbd> lays down a sheet of paper you can export.</p>';
}

/* ---------- keyboard ---------- */
const KEYS = {v: 'select', h: 'hand', p: 'pen', m: 'marker', e: 'eraser', l: 'line', a: 'arrow', t: 'text', s: 'sheet'};
addEventListener('keydown', e => {
  if (typing(e.target) || isEditing() || e.defaultPrevented) return;
  const k = e.key, mod = e.ctrlKey || e.metaKey, lk = k.length === 1 ? k.toLowerCase() : k;
  if (k === 'Escape') {
    if (closePop()) return;
    if (drawerOpen) { closeDrawer(); return; }
    if (S.sel.size) { select([]); return; }
    if (S.tool !== 'select') setTool('select');
    return;
  }
  if (mod && lk === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && lk === 'y') { e.preventDefault(); redo(); return; }
  if (mod && (k === '=' || k === '+')) { e.preventDefault(); zoomStep(1); return; }
  if (mod && k === '-') { e.preventDefault(); zoomStep(-1); return; }
  if (mod && k === '0') { e.preventDefault(); zoomBy(1 / cam.z); return; }
  if (e.shiftKey && !mod && e.code === 'Digit0') { zoomBy(1 / cam.z); return; }
  if (e.shiftKey && !mod && e.code === 'Digit1') { fit(null, 2); return; }
  if (e.shiftKey && !mod && e.code === 'Digit2') { const s = selected(); if (s.length) fit(s, 4); return; }
  if (!mod && !e.altKey && (k === '+' || k === '=')) { zoomStep(1); return; }
  if (!mod && !e.altKey && (k === '-' || k === '_')) { zoomStep(-1); return; }
  if (k === '?') { openHelp($('#b-help')); return; }
  if (!S.owner) return;
  if (mod && lk === 'a') { e.preventDefault(); selectAll(); return; }
  if (mod && lk === 'd') { e.preventDefault(); duplicate(); return; }
  if (mod && lk === 's') { e.preventDefault(); toast('Everything saves by itself'); return; }
  if (mod && lk === 'e') { e.preventDefault(); openExport(); return; }
  if (mod || e.altKey) return;
  if (k === 'Delete' || k === 'Backspace') { if (S.sel.size) { e.preventDefault(); deleteSelected(); } return; }
  if (k === 'Enter') { const s = selected(); if (s.length === 1 && s[0].t === 'text') { e.preventDefault(); editText(s[0].id); } return; }
  if (k.startsWith('Arrow')) {
    if (!S.sel.size) return;
    e.preventDefault();
    const d = e.shiftKey ? 10 : 1;
    nudge(k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0, k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0);
    return;
  }
  if (k === ']') arrange('forward');
  else if (k === '[') arrange('backward');
  else if (k === '}') arrange('front');
  else if (k === '{') arrange('back');
  else if (lk === 'r' || lk === 'o') { toolSet('shape')({kind: lk === 'r' ? 'rect' : 'ellipse'}); setTool('shape'); requestPanel(); }
  else if (lk === 'i') pickImages();
  else if (lk === 'q') setLock(!S.lock);
  else if (KEYS[lk]) setTool(KEYS[lk]);
});

/* ---------- clipboard ---------- */
let pasteN = 0, lastPaste = '';
addEventListener('copy', e => {
  if (typing(document.activeElement) || isEditing() || !S.owner) return;
  const its = selected();
  if (!its.length) return;
  e.preventDefault();
  e.clipboardData.setData('text/plain', JSON.stringify({app: 'design.boping.li', items: [...its, ...contentsOf(its)]}));
  pasteN = 0;
  toast(its.length === 1 ? 'Copied' : `Copied ${its.length} things`);
});
addEventListener('cut', e => {
  if (typing(document.activeElement) || isEditing() || !S.owner) return;
  const its = selected();
  if (!its.length) return;
  e.preventDefault();
  e.clipboardData.setData('text/plain', JSON.stringify({app: 'design.boping.li', items: [...its, ...contentsOf(its)]}));
  pasteN = 0;
  removeItems([...its, ...contentsOf(its)].map(i => i.id));
});
addEventListener('paste', e => {
  if (typing(document.activeElement) || isEditing() || !S.owner || !S.board) return;
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (files.length) { e.preventDefault(); addImageFiles(files); return; }
  const txt = e.clipboardData?.getData('text/plain') || '';
  if (!txt.trim()) return;
  e.preventDefault();
  try {
    const j = JSON.parse(txt);
    if (j && j.app === 'design.boping.li' && Array.isArray(j.items) && j.items.length) {
      const items = j.items.filter(it => it && it.t && typeof it.x === 'number');
      pasteN = txt === lastPaste ? pasteN + 1 : 1;
      lastPaste = txt;
      const B = D.boxOf(items), c = viewCentre(), [vw, vh] = [innerWidth / cam.z, innerHeight / cam.z];
      const visible = Math.abs(B.x + B.w / 2 - c[0]) < vw / 2 && Math.abs(B.y + B.h / 2 - c[1]) < vh / 2;
      const dx = visible ? 24 * pasteN : c[0] - (B.x + B.w / 2), dy = visible ? 24 * pasteN : c[1] - (B.y + B.h / 2);
      const copies = cloneItems(items, dx, dy);
      addItems(copies);
      setTool('select');
      return;
    }
  } catch (err) { /* plain text */ }
  const it = D.fitText(D.makeText(viewCentre(), textStyle(S.st.text), txt.slice(0, 5000)));
  addItems([{...it, x: D.f1(it.x - it.w / 2)}]);
  setTool('select');
});

/* ---------- layout ---------- */
setInsets(() => {
  if (!S.owner) return {l: 16, r: 16, t: 64, b: 64};
  if (innerWidth <= 700) return {l: 8, r: 8, t: 60, b: (toolsEl.offsetHeight || 56) + (panel.hidden ? 16 : Math.min(panel.offsetHeight, innerHeight * 0.4) + 24)};
  return {l: toolsEl.getBoundingClientRect().right + 16, r: panel.hidden ? 16 : innerWidth - panel.getBoundingClientRect().left + 16, t: 64, b: 24};
});

/* ---------- wiring ---------- */
on('tool', () => { syncTools(); requestPanel(); });
on('sel', requestPanel);
on('history', () => { requestPanel(); renderTop(); renderEmpty(); if (drawerOpen) renderDrawer(); });
on('st', () => { if (!selfSt) { syncTools(); requestPanel(); } });
on('board', () => { closePop(); renderTop(); requestPanel(); renderEmpty(); if (drawerOpen) renderDrawer(); });
on('items', () => { renderEmpty(); if (!canUndo() !== undoB.disabled) renderTop(); });
on('boards', () => { renderTop(); if (drawerOpen) renderDrawer(); requestPanel(); });
on('bg', requestPanel);
on('status', renderStatus);
on('saved', () => { if (drawerOpen) renderDrawer(); });
on('editing', () => requestPanel());
on('ready', () => {
  document.body.dataset.mode = S.owner ? 'owner' : 'visitor';
  buildTools(); renderTop(); renderPanel(); renderEmpty();
  $('#b-boards').hidden = !S.owner && boardList().length < 2;
  redrawOverlay();
});
export function initUI() { buildTools(); }
