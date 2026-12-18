/* export.js: PNG, JPG and SVG of a sheet, the selection or the whole board; board thumbnails; board files. */
import * as D from './draw.js';
import {S, selected, contentsOf} from './store.js';

const layers = list => [...list.filter(i => i.t === 'sheet'), ...list.filter(i => i.t !== 'sheet')];
const pad = list => { let m = 2; for (const it of list) if (it.sw && it.stroke) m = Math.max(m, it.sw * (it.t === 'line' ? 3.4 : 0.6)); return m; };
const fileName = s => String(s || 'design').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'design';

/* what can be exported right now */
export function targets() {
  const b = S.board;
  if (!b) return [];
  const out = b.items.filter(i => i.t === 'sheet').map(s => ({id: 'sheet:' + s.id, label: s.name || 'Sheet', kind: 'sheet', sid: s.id}));
  const sel = selected();
  if (sel.length && !(sel.length === 1 && sel[0].t === 'sheet')) out.unshift({id: 'sel', label: 'Selection', kind: 'sel'});
  if (b.items.length) out.push({id: 'board', label: 'Whole board', kind: 'board'});
  return out;
}
export function preferred(list) {
  const sel = selected();
  if (sel.length === 1 && sel[0].t === 'sheet') return list.find(t => t.sid === sel[0].id) || list[0];
  return list.find(t => t.kind === 'sel') || list.find(t => t.kind === 'sheet') || list[0];
}
function resolve(t) {
  const b = S.board;
  if (t.kind === 'sheet') {
    const s = b.items.find(i => i.id === t.sid);
    const region = {x: s.x, y: s.y, w: s.w, h: s.h};
    return {region, items: [s, ...b.items.filter(it => it.t !== 'sheet' && D.overlaps(D.bbox(it), region))], clip: true, bg: null, name: s.name || 'sheet'};
  }
  if (t.kind === 'sel') {
    const sel = selected(), ids = new Set([...sel, ...contentsOf(sel)].map(i => i.id));
    const items = layers(b.items.filter(i => ids.has(i.id))), B = D.boxOf(items), p = pad(items);
    return {region: {x: B.x - p, y: B.y - p, w: B.w + 2 * p, h: B.h + 2 * p}, items, clip: false, bg: null, name: b.name};
  }
  const items = layers(b.items), B = D.boxOf(items), p = 24;
  return {region: {x: B.x - p, y: B.y - p, w: B.w + 2 * p, h: B.h + 2 * p}, items, clip: false, bg: D.bgColour(b.bg), name: b.name};
}

async function prepare(items) {
  const fonts = [...new Set(items.filter(i => i.t === 'text').map(i => `${i.weight} 32px "${i.font}"`))];
  const fresh = fonts.filter(f => !document.fonts.check(f));
  await Promise.all(fonts.map(f => document.fonts.load(f).catch(() => null)));
  if (fresh.length) D.forgetText();
  const imgs = new Map();
  await Promise.all([...new Set(items.filter(i => i.t === 'image').map(i => i.src))].map(src => new Promise(res => {
    const url = S.imgURL.get(src);
    if (!url) { res(); return; }
    const im = new Image();
    im.onload = () => { imgs.set(src, im); res(); };
    im.onerror = () => res();
    im.src = url;
  })));
  return imgs;
}
async function canvasOf(t, scale) {
  const R = resolve(t), r = R.region;
  const imgs = await prepare(R.items);
  const k = Math.min(scale, 8192 / r.w, 8192 / r.h, Math.sqrt(48e6 / (r.w * r.h)));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(r.w * k)); c.height = Math.max(1, Math.round(r.h * k));
  const ctx = c.getContext('2d');
  ctx.scale(c.width / r.w, c.height / r.h);
  ctx.translate(-r.x, -r.y);
  if (R.bg) { ctx.fillStyle = R.bg; ctx.fillRect(r.x, r.y, r.w, r.h); }
  if (R.clip) { ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); }
  for (const it of R.items) D.paint(ctx, it, imgs);
  return {canvas: c, R};
}
function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const blobOf = (c, type, q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('That export is too big')), type, q));

export function svgOf(t) {
  const R = resolve(t), r = R.region, n = D.f1;
  let body = R.items.map(it => D.outer(it, S.imgData)).join('');
  if (R.clip) body = `<clipPath id="sheet"><rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}"/></clipPath><g clip-path="url(#sheet)">${body}</g>`;
  const bg = R.bg ? `<rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" fill="${R.bg}"/>` : '';
  const fonts = R.items.some(i => i.t === 'text') ? `<style><![CDATA[@import url("${D.FONT_CSS}");]]></style>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(r.w)}" height="${n(r.h)}" viewBox="${n(r.x)} ${n(r.y)} ${n(r.w)} ${n(r.h)}" style="isolation:isolate">${fonts}${bg}${body}</svg>`;
}
export async function download(t, fmt, scale) {
  if (fmt === 'svg') { save(new Blob([svgOf(t)], {type: 'image/svg+xml'}), fileName(resolve(t).name) + '.svg'); return; }
  const {canvas, R} = await canvasOf(t, scale);
  let c = canvas;
  if (fmt === 'jpg') {
    const w = document.createElement('canvas');
    w.width = c.width; w.height = c.height;
    const x = w.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w.width, w.height); x.drawImage(c, 0, 0);
    c = w;
  }
  save(await blobOf(c, fmt === 'jpg' ? 'image/jpeg' : 'image/png', 0.92), fileName(R.name) + (fmt === 'jpg' ? '.jpg' : '.png'));
}
export function copyPNG(t, scale) {
  const blob = canvasOf(t, scale).then(({canvas}) => blobOf(canvas, 'image/png'));
  return navigator.clipboard.write([new ClipboardItem({'image/png': blob})]);
}

/* a small picture of the board for the boards list */
const lastThumb = new Map();
export async function thumb(b) {
  const items = layers(b.items);
  if (!items.length) return null;
  const now = Date.now();
  if (items.length > 400 && now - (lastThumb.get(b.id) || 0) < 10000) return null;
  lastThumb.set(b.id, now);
  const B = D.boxOf(items), W = 360, H = 225;
  const imgs = await prepare(items);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = D.bgColour(b.bg); ctx.fillRect(0, 0, W, H);
  const k = Math.min((W - 28) / Math.max(B.w, 1), (H - 28) / Math.max(B.h, 1), 2);
  ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.translate(-(B.x + B.w / 2), -(B.y + B.h / 2));
  for (const it of items) D.paint(ctx, it, imgs);
  return c.toDataURL('image/jpeg', 0.72);
}

/* the whole board as one file, pictures included */
export function boardFile(b) {
  const images = {};
  for (const it of b.items) if (it.t === 'image' && S.imgData.has(it.src)) images[it.src] = S.imgData.get(it.src);
  const data = {app: 'design.boping.li', v: 1, name: b.name, bg: b.bg, items: b.items, images};
  save(new Blob([JSON.stringify(data)], {type: 'application/json'}), fileName(b.name) + '.json');
}
