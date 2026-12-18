/* store.js: boards, selection, undo and saving. Every board is kept on this device (IndexedDB) and,
   for the owner, in Supabase (cloud.js), so it opens on any device. Visitors only read shown boards. */
import {uid, f1, boxOf, bbox, inside, overlaps} from './draw.js';
import * as cloud from './cloud.js';

/* ---------- events ---------- */
const subs = {};
export const on = (type, fn) => (subs[type] ||= new Set()).add(fn);
export const emit = (type, data) => { for (const fn of subs[type] || []) fn(data); };

/* ---------- tool styles (remembered on this device) ---------- */
const ST0 = {
  pen: {color: '#1d1d1b', size: 4},
  marker: {color: '#ff48b0', size: 18, op: 0.85, blend: 'multiply'},
  eraser: {size: 28, mode: 'rub'},
  shape: {kind: 'rect', fill: '#0078bf', color: '#1d1d1b', sw: 0, dash: 'solid', rad: 0, op: 1, blend: 'multiply'},
  line: {color: '#1d1d1b', sw: 3, dash: 'solid', head: 'none', op: 1},
  arrow: {color: '#1d1d1b', sw: 3, dash: 'solid', head: 'end', op: 1},
  text: {color: '#1d1d1b', font: 'Archivo', fsize: 48, weight: 800, align: 'left'},
  sheet: {preset: 'a4', color: '#ffffff'}
};
function loadSt() {
  const st = structuredClone(ST0);
  try { const saved = JSON.parse(localStorage.getItem('design.st') || '{}'); for (const k in st) Object.assign(st[k], saved[k] || {}); } catch (e) { /* defaults */ }
  return st;
}
export function setSt(group, patch) {
  Object.assign(S.st[group], patch);
  try { localStorage.setItem('design.st', JSON.stringify(S.st)); } catch (e) { /* private mode */ }
  emit('st', group);
}

export const S = {
  owner: false, pass: '',
  boards: new Map(), board: null,
  sel: new Set(), tool: 'select', lock: false,
  st: loadSt(),
  imgURL: new Map(), imgData: new Map(),
  status: 'idle', ready: false
};

export function setTool(t) {
  if (S.tool === t) return;
  S.tool = t;
  emit('tool');
}
export function setLock(v) { S.lock = v; emit('tool'); }
export function setStatus(s) { if (S.status !== s) { S.status = s; emit('status'); } }

/* ---------- IndexedDB ---------- */
let dbp = null;
function db() {
  return dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('design.boping.li', 1);
    r.onupgradeneeded = () => { for (const s of ['boards', 'images']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, {keyPath: 'id'}); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blocked'));
  });
}
async function idb(store, mode, fn) {
  try {
    const d = await db();
    return await new Promise((res, rej) => {
      const t = d.transaction(store, mode), req = fn(t.objectStore(store));
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = t.onabort = () => rej(t.error);
    });
  } catch (e) { console.warn('storage', e); return undefined; }
}
const dbAll = s => idb(s, 'readonly', o => o.getAll());
const dbGet = (s, k) => idb(s, 'readonly', o => o.get(k));
const dbPut = (s, v) => idb(s, 'readwrite', o => o.put(v));
const dbDel = (s, k) => idb(s, 'readwrite', o => o.delete(k));

const pack = b => ({id: b.id, name: b.name, shown: b.shown, bg: b.bg, items: b.items, cam: b.cam, updated: b.updated, rev: b.rev, dirty: b.dirty, ver: b.ver, loaded: b.loaded, thumb: b.thumb});
const blank = name => ({id: uid(), name, shown: false, bg: 'green', items: [], cam: null, updated: Date.now(), rev: null, dirty: false, ver: 0, loaded: true, thumb: null});
const fromRemote = r => ({id: r.id, name: r.name, shown: r.shown, bg: 'green', items: [], cam: null, updated: Date.parse(r.updated_at), rev: r.updated_at, dirty: false, ver: 0, loaded: false, thumb: r.thumb || null});
export const boardList = () => [...S.boards.values()].sort((a, b) => b.updated - a.updated);

/* ---------- undo ---------- */
const hist = new Map();
const H = b => { let h = hist.get(b.id); if (!h) hist.set(b.id, h = {u: [], r: []}); return h; };
let gest = null;
export function begin() { if (!gest && S.board) gest = {b: S.board, before: S.board.items}; }
export function end() {
  const g = gest; gest = null;
  if (g && g.b.items !== g.before) push(g.b, g.before);
  emit('history');
}
export function cancel() {
  const g = gest; gest = null;
  if (g && g.b.items !== g.before) { g.b.items = g.before; changed(g.b); pruneSel(); emit('items'); emit('sel'); }
}
export const inGesture = () => !!gest;
function push(b, items) {
  const h = H(b);
  h.u.push(items);
  if (h.u.length > 300) h.u.shift();
  h.r.length = 0;
}
export function undo() {
  const b = S.board; if (!b || gest || !S.owner) return;
  const h = H(b); if (!h.u.length) return;
  h.r.push(b.items); b.items = h.u.pop();
  changed(b); pruneSel(); emit('items'); emit('sel'); emit('history');
}
export function redo() {
  const b = S.board; if (!b || gest || !S.owner) return;
  const h = H(b); if (!h.r.length) return;
  h.u.push(b.items); b.items = h.r.pop();
  changed(b); pruneSel(); emit('items'); emit('sel'); emit('history');
}
export const canUndo = () => !!(S.board && H(S.board).u.length);
export const canRedo = () => !!(S.board && H(S.board).r.length);

/* ---------- items ---------- */
export function setItems(items, record = true) {
  const b = S.board;
  if (!b || !S.owner || items === b.items) return;
  if (record && !gest) { push(b, b.items); emit('history'); }
  b.items = items;
  changed(b);
  emit('items');
}
export const byId = id => S.board ? S.board.items.find(it => it.id === id) : null;
export const selected = () => S.board ? S.board.items.filter(it => S.sel.has(it.id)) : [];
export function select(ids) {
  const next = new Set(ids);
  if (next.size === S.sel.size && [...next].every(id => S.sel.has(id))) return;
  S.sel = next;
  emit('sel');
}
export function toggle(id) { const s = new Set(S.sel); if (s.has(id)) s.delete(id); else s.add(id); S.sel = s; emit('sel'); }
function pruneSel() {
  if (!S.board) { S.sel = new Set(); return; }
  const ids = new Set(S.board.items.map(i => i.id));
  S.sel = new Set([...S.sel].filter(id => ids.has(id)));
}
export function addItems(list, sel = true) {
  setItems([...S.board.items, ...list]);
  if (sel) select(list.map(i => i.id));
}
export function replaceItems(map, record = true) {
  if (!map.size) return;
  setItems(S.board.items.map(it => map.get(it.id) || it), record);
}
export function removeItems(ids) {
  const s = new Set(ids);
  if (!S.board.items.some(it => s.has(it.id))) return;
  setItems(S.board.items.filter(it => !s.has(it.id)));
  pruneSel(); emit('sel');
}
export const moveBy = (it, dx, dy) => ({...it, x: f1(it.x + dx), y: f1(it.y + dy)});
export const cloneItems = (list, dx = 0, dy = 0) => list.map(it => ({...moveBy(it, dx, dy), id: uid()}));
/* what sits on the given sheets (whole items inside them), so sheets carry their contents */
export function contentsOf(list) {
  const sheets = list.filter(i => i.t === 'sheet');
  if (!sheets.length || !S.board) return [];
  const ids = new Set(list.map(i => i.id));
  return S.board.items.filter(it => it.t !== 'sheet' && !ids.has(it.id) && sheets.some(s => inside(bbox(it), s)));
}
export function sheetUnder(it) {
  const b = bbox(it);
  let best = null;
  for (const s of S.board.items) if (s.t === 'sheet' && s.id !== it.id && overlaps(b, s)) best = s;
  return best;
}
export function nudge(dx, dy) { replaceItems(new Map([...selected(), ...contentsOf(selected())].map(it => [it.id, moveBy(it, dx, dy)]))); }
export function deleteSelected() { removeItems([...S.sel]); }
export function duplicate() {
  const its = selected(); if (!its.length) return;
  const B = boxOf(its), sheetsOnly = its.every(i => i.t === 'sheet');
  const dx = sheetsOnly ? B.w + 48 : 24, dy = sheetsOnly ? 0 : 24;
  const copies = cloneItems([...its, ...contentsOf(its)], dx, dy);
  setItems([...S.board.items, ...copies]);
  select(copies.slice(0, its.length).map(c => c.id));
}
export function selectAll() { if (S.board) select(S.board.items.filter(i => i.t !== 'sheet').map(i => i.id)); }

const lay = (list, sel, dir) => {
  if (dir === 'front') return [...list.filter(i => !sel.has(i.id)), ...list.filter(i => sel.has(i.id))];
  if (dir === 'back') return [...list.filter(i => sel.has(i.id)), ...list.filter(i => !sel.has(i.id))];
  const out = list.slice();
  if (dir === 'forward') { for (let i = out.length - 2; i >= 0; i--) if (sel.has(out[i].id) && !sel.has(out[i + 1].id)) [out[i], out[i + 1]] = [out[i + 1], out[i]]; }
  else for (let i = 1; i < out.length; i++) if (sel.has(out[i].id) && !sel.has(out[i - 1].id)) [out[i], out[i - 1]] = [out[i - 1], out[i]];
  return out;
};
export function arrange(dir) {
  if (!S.sel.size || !S.board) return;
  const all = S.board.items;
  const out = [...lay(all.filter(i => i.t === 'sheet'), S.sel, dir), ...lay(all.filter(i => i.t !== 'sheet'), S.sel, dir)];
  if (out.every((it, i) => it === all[i])) return;
  setItems(out);
}
export function align(how) {
  const its = selected(); if (!its.length) return;
  let B;
  if (its.length === 1) { const sh = its[0].t === 'sheet' ? null : sheetUnder(its[0]); if (!sh) return; B = sh; }
  else B = boxOf(its);
  const map = new Map();
  for (const it of its) {
    const b = bbox(it); let dx = 0, dy = 0;
    if (how === 'left') dx = B.x - b.x;
    else if (how === 'hcenter') dx = B.x + B.w / 2 - (b.x + b.w / 2);
    else if (how === 'right') dx = B.x + B.w - (b.x + b.w);
    else if (how === 'top') dy = B.y - b.y;
    else if (how === 'vmiddle') dy = B.y + B.h / 2 - (b.y + b.h / 2);
    else if (how === 'bottom') dy = B.y + B.h - (b.y + b.h);
    if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) map.set(it.id, moveBy(it, dx, dy));
  }
  replaceItems(map);
}
export function distribute(axis) {
  const its = selected(); if (its.length < 3) return;
  const X = axis === 'x';
  const bs = its.map(it => ({it, b: bbox(it)})).sort((p, q) => X ? p.b.x + p.b.w / 2 - (q.b.x + q.b.w / 2) : p.b.y + p.b.h / 2 - (q.b.y + q.b.h / 2));
  const first = bs[0].b, last = bs[bs.length - 1].b;
  const span = X ? last.x + last.w - first.x : last.y + last.h - first.y;
  const total = bs.reduce((s, p) => s + (X ? p.b.w : p.b.h), 0), gap = (span - total) / (bs.length - 1);
  let pos = X ? first.x : first.y;
  const map = new Map();
  for (const p of bs) {
    const d = pos - (X ? p.b.x : p.b.y);
    if (Math.abs(d) > 0.05) map.set(p.it.id, moveBy(p.it, X ? d : 0, X ? 0 : d));
    pos += (X ? p.b.w : p.b.h) + gap;
  }
  replaceItems(map);
}

/* ---------- images ---------- */
const upped = new Set();
function toURL(data) {
  try {
    const i = data.indexOf(','), mime = data.slice(5, data.indexOf(';')), bin = atob(data.slice(i + 1));
    const u8 = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
    return URL.createObjectURL(new Blob([u8], {type: mime}));
  } catch (e) { return data; }
}
function keepImage(id, data, up) {
  if (!S.imgData.has(id)) { S.imgData.set(id, data); S.imgURL.set(id, toURL(data)); }
  if (up) upped.add(id);
}
export async function addImage(data, id = uid()) {
  keepImage(id, data, false);
  if (S.owner) {
    await dbPut('images', {id, data, up: false});
    upImage(id, data);
  }
  return id;
}
async function upImage(id, data) {
  if (upped.has(id)) return true;
  try {
    if (await cloud.putImage(S.pass, id, data)) { upped.add(id); dbPut('images', {id, data, up: true}); return true; }
  } catch (e) { /* retried when the board saves */ }
  return false;
}
export async function ensureImages(items) {
  const need = [...new Set(items.filter(i => i.t === 'image').map(i => i.src))].filter(id => !S.imgURL.has(id));
  if (!need.length) return;
  const missing = [];
  for (const id of need) {
    const r = S.owner ? await dbGet('images', id) : null;
    if (r) keepImage(id, r.data, r.up); else missing.push(id);
  }
  for (let i = 0; i < missing.length; i += 4) {
    try {
      const rows = await cloud.images(S.pass, missing.slice(i, i + 4)) || [];
      for (const r of rows) { keepImage(r.id, r.data, true); if (S.owner) dbPut('images', {id: r.id, data: r.data, up: true}); }
    } catch (e) { break; }
  }
  emit('images');
}

/* ---------- saving ---------- */
export const hooks = {thumb: null};
function changed(b) {
  b.updated = Date.now(); b.dirty = true; b.ver++;
  saveLocalSoon(b); saveCloudSoon(b, 1600 + Math.min(6000, b.items.length * 4));
}
function saveLocalSoon(b, wait = 300) {
  if (!S.owner) return;
  clearTimeout(b._lt);
  b._lt = setTimeout(() => { b._lt = 0; dbPut('boards', pack(b)); }, wait);
}
function saveCloudSoon(b, wait = 1600) {
  if (!S.owner) return;
  clearTimeout(b._ct);
  b._ct = setTimeout(() => { b._ct = 0; pushBoard(b); }, wait);
  if (S.status !== 'offline' && S.status !== 'locked') setStatus('saving');
}
const anyDirty = () => [...S.boards.values()].some(b => b.dirty);
const pushing = new Set();
async function pushBoard(b) {
  if (!S.boards.has(b.id)) return;
  if (pushing.has(b.id)) { b._again = true; return; }
  pushing.add(b.id);
  const ver = b.ver;
  try {
    for (const it of b.items) if (it.t === 'image' && !upped.has(it.src)) {
      const data = S.imgData.get(it.src) || (await dbGet('images', it.src) || {}).data;
      if (data && !(await upImage(it.src, data))) throw Object.assign(new Error('image upload failed'), {offline: true});
    }
    let thumb = null;
    try { thumb = hooks.thumb ? await hooks.thumb(b) : null; } catch (e) { console.warn('thumb', e); }
    if (thumb) b.thumb = thumb;
    const t = await cloud.save(S.pass, b, {v: 1, bg: b.bg, items: b.items}, thumb);
    if (t === null) { setStatus('locked'); return; }
    b.rev = t;
    if (b.ver === ver) b.dirty = false;
    dbPut('boards', pack(b));
    setStatus(anyDirty() ? 'saving' : 'saved');
    emit('saved', b);
  } catch (e) {
    console.warn('save', e);
    setStatus(e.offline ? 'offline' : 'error');
    clearTimeout(b._ct);
    b._ct = setTimeout(() => { b._ct = 0; pushBoard(b); }, 20000);
  } finally {
    pushing.delete(b.id);
    if (b._again) { b._again = false; saveCloudSoon(b, 400); }
  }
}
export function saveCam(cam) {
  const b = S.board; if (!b) return;
  b.cam = {x: Math.round(cam.x), y: Math.round(cam.y), z: Math.round(cam.z * 1000) / 1000};
  saveLocalSoon(b, 800);
}
function flush() {
  if (!S.owner) return;
  for (const b of S.boards.values()) {
    if (b._lt) { clearTimeout(b._lt); b._lt = 0; dbPut('boards', pack(b)); }
    if (b.dirty && b._ct) {
      clearTimeout(b._ct); b._ct = 0;
      cloud.save(S.pass, b, {v: 1, bg: b.bg, items: b.items}, null, true).then(t => { if (t) { b.rev = t; b.dirty = false; dbPut('boards', pack(b)); } }).catch(() => {});
    }
  }
}
addEventListener('pagehide', flush);
let lastSync = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
  else if (S.owner && S.ready && Date.now() - lastSync > 30000) sync();
});

/* ---------- boards ---------- */
const gone = {
  get: () => { try { return JSON.parse(localStorage.getItem('design.gone') || '[]'); } catch (e) { return []; } },
  set: list => { try { localStorage.setItem('design.gone', JSON.stringify(list)); } catch (e) { /* ignore */ } }
};
let syncing = null;
export function sync() { return syncing ||= doSync().finally(() => { syncing = null; }); }
async function doSync() {
  if (!S.owner) return false;
  lastSync = Date.now();
  let list;
  try { list = await cloud.list(S.pass); } catch (e) { setStatus(e.offline ? 'offline' : 'error'); return false; }
  const dead = gone.get();
  for (const id of dead) { try { if (await cloud.remove(S.pass, id)) gone.set(gone.get().filter(x => x !== id)); } catch (e) { /* later */ } }
  const remote = new Map(list.filter(r => !dead.includes(r.id)).map(r => [r.id, r]));
  for (const r of remote.values()) {
    const b = S.boards.get(r.id), t = Date.parse(r.updated_at);
    if (!b) { const nb = fromRemote(r); S.boards.set(nb.id, nb); dbPut('boards', pack(nb)); continue; }
    if (r.thumb) b.thumb = r.thumb;
    if (b.rev && Date.parse(b.rev) === t) continue;
    if (b.dirty) continue;
    b.name = r.name; b.shown = r.shown; b.rev = r.updated_at; b.updated = t; b.loaded = false;
    dbPut('boards', pack(b));
    if (b === S.board) await load(b);
  }
  for (const b of [...S.boards.values()]) {
    if (remote.has(b.id)) { if (b.dirty) saveCloudSoon(b, 300); continue; }
    if (b.rev && !b.dirty) {
      S.boards.delete(b.id); dbDel('boards', b.id);
      if (b === S.board) await open((boardList()[0] || newBoardObj()).id);
    } else if (b.dirty || b.items.length) saveCloudSoon(b, 300);
  }
  if (!anyDirty()) setStatus('saved');
  emit('boards');
  return true;
}
async function load(b) {
  if (S.board === b) setStatus('loading');
  try {
    const r = await cloud.get(S.pass, b.id);
    if (r && r.data) {
      Object.assign(b, {items: r.data.items || [], bg: r.data.bg || b.bg, name: r.name, shown: r.shown, rev: r.updated_at, loaded: true, dirty: false});
      if (S.owner) dbPut('boards', pack(b));
    }
    if (S.board === b) setStatus(S.owner ? 'saved' : 'idle');
  } catch (e) {
    if (S.board === b) setStatus('offline');
  }
  if (S.board === b) { pruneSel(); emit('board'); ensureImages(b.items); }
}
function newBoardObj(name) {
  const n = S.boards.size + 1;
  let nm = name || `Board ${n}`;
  const names = new Set([...S.boards.values()].map(b => b.name));
  for (let k = n; names.has(nm); k++) nm = `Board ${k + 1}`;
  const b = blank(nm);
  S.boards.set(b.id, b);
  changed(b);
  return b;
}
export async function open(id) {
  const b = S.boards.get(id); if (!b) return;
  if (S.board && S.board !== b && S.board._lt) { clearTimeout(S.board._lt); S.board._lt = 0; dbPut('boards', pack(S.board)); }
  S.board = b; S.sel = new Set();
  if (S.owner) try { localStorage.setItem('design.board', id); } catch (e) { /* ignore */ }
  if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
  emit('board'); emit('sel'); emit('history');
  if (!b.loaded) await load(b);
  else ensureImages(b.items);
}
export function newBoard() { const b = newBoardObj(); open(b.id); emit('boards'); return b; }
export function renameBoard(id, name) {
  const b = S.boards.get(id); const nm = String(name || '').trim().slice(0, 80);
  if (!b || !nm || nm === b.name) return;
  b.name = nm; changed(b); emit('boards');
}
export function setShown(id, shown) { const b = S.boards.get(id); if (!b || b.shown === shown) return; b.shown = shown; changed(b); emit('boards'); }
export function setBg(bg) { const b = S.board; if (!b || b.bg === bg) return; b.bg = bg; changed(b); emit('bg'); }
export async function duplicateBoard(id) {
  const src = S.boards.get(id); if (!src) return;
  if (!src.loaded) await load(src);
  const b = newBoardObj(src.name + ' copy');
  b.bg = src.bg; b.items = src.items.map(it => ({...it}));
  changed(b); open(b.id); emit('boards');
}
export async function deleteBoard(id) {
  const b = S.boards.get(id); if (!b) return;
  clearTimeout(b._ct); clearTimeout(b._lt);
  S.boards.delete(id); hist.delete(id);
  await dbDel('boards', id);
  if (b.rev) {
    try { await cloud.remove(S.pass, id); } catch (e) { gone.set([...gone.get(), id]); }
  }
  if (S.board === b) { const next = boardList()[0] || newBoardObj('First board'); await open(next.id); }
  emit('boards');
}
export async function importBoard(data) {
  const b = newBoardObj(String(data.name || 'Imported board').slice(0, 80));
  for (const [id, d] of Object.entries(data.images || {})) if (typeof d === 'string' && d.startsWith('data:image/')) await addImage(d, id);
  b.bg = data.bg || 'green';
  b.items = Array.isArray(data.items) ? data.items.filter(it => it && it.id && it.t) : [];
  changed(b); open(b.id); emit('boards');
}

/* ---------- start ---------- */
export async function boot(pass) {
  S.pass = pass; S.owner = !!pass;
  const hash = decodeURIComponent(location.hash.slice(1));
  if (S.owner) {
    for (const r of (await dbAll('boards')) || []) S.boards.set(r.id, {...r, items: r.items || [], dirty: !!r.dirty});
    if (!S.boards.size) await sync();
    if (!S.boards.size) newBoardObj('First board');
    let want = null;
    try { want = localStorage.getItem('design.board'); } catch (e) { /* ignore */ }
    const first = S.boards.get(hash) || S.boards.get(want) || boardList()[0];
    S.ready = true;
    await open(first.id);
    emit('ready');
    sync();
  } else {
    try {
      for (const r of await cloud.list('') || []) S.boards.set(r.id, fromRemote(r));
      setStatus('idle');
    } catch (e) { setStatus('offline'); }
    S.ready = true;
    const first = S.boards.get(hash) || boardList()[0];
    if (first) await open(first.id); else { emit('board'); }
    emit('ready');
    emit('boards');
  }
}
export async function unlock(phrase) {
  const p = cloud.clean(phrase);
  if (!p) return false;
  const ok = await cloud.checkPass(p);
  if (ok === true) { try { localStorage.setItem('design.pass', p); } catch (e) { /* ignore */ } return true; }
  return false;
}
export function lockUp() {
  flush();
  try { localStorage.removeItem('design.pass'); } catch (e) { /* ignore */ }
  location.hash = '';
  location.reload();
}
