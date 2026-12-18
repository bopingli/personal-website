/* draw.js: what every kind of thing on a board looks like. Pure functions shared by the live canvas
   (SVG), the exporters (SVG and canvas) and the thumbnails. Items are plain, immutable objects:

   common   id, t (type), x, y, w, h, r (radians, about the centre), op (opacity), blend ('normal'|'multiply')
   pen      pts [[x,y,pressure?]...] in the item's original box pw×ph, size, stroke, sim (no real pressure)
   marker   pts, pw, ph, size, stroke
   shapes   t = rect|ellipse|triangle|diamond|star|hexagon, stroke, fill, sw, dash, rad (rect corners)
   line     a, b (ends, local to x,y), stroke, sw, dash, head ('none'|'end'|'both')
   text     text, font, size, weight, align, lh, fill, fixed (wraps at w)
   image    src (image id)
   sheet    name, fill (paper colour); never rotated, drawn under everything else */

export const TAU = Math.PI * 2;
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const f1 = v => Math.round(v * 10) / 10;
const f2 = v => Math.round(v * 100) / 100;
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const SHAPES = ['rect', 'ellipse', 'triangle', 'diamond', 'star', 'hexagon'];
export const isShape = t => SHAPES.includes(t);
export const isInk = t => t === 'pen' || t === 'marker';

/* colours: ink, paper and the riso drum colours used on boping.li */
export const INKS = [
  ['#1d1d1b', 'Ink'], ['#ffffff', 'White'], ['#8b8d8c', 'Grey'], ['#0078bf', 'Blue'], ['#3255a4', 'Medium blue'],
  ['#5ec8e5', 'Aqua'], ['#00838a', 'Teal'], ['#00a95c', 'Green'], ['#ffe800', 'Yellow'], ['#ffb511', 'Sunflower'],
  ['#ff6c2f', 'Orange'], ['#f15060', 'Bright red'], ['#ff48b0', 'Fluorescent pink'], ['#a75154', 'Brick']
];
export const FONTS = [
  ['Instrument Sans', 'Instrument Sans', [400, 500, 600, 700]],
  ['Archivo', 'Archivo', [400, 600, 800, 900]],
  ['Bricolage Grotesque', 'Bricolage', [400, 600, 800]],
  ['Anton', 'Anton', [400]],
  ['Instrument Serif', 'Instrument Serif', [400]],
  ['Fraunces', 'Fraunces', [400, 600, 900]],
  ['Space Mono', 'Space Mono', [400, 700]],
  ['Caveat', 'Caveat', [400, 700]]
];
export const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo:wdth,wght@62..125,400..900&family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Caveat:wght@400..700&family=Fraunces:opsz,wght@9..144,400..900&family=Instrument+Sans:wght@400..700&family=Instrument+Serif&family=Space+Mono:wght@400;700&display=swap';
/* paper sizes, in points (1/72 inch) so a sheet exported at 1x is that size at 72 dpi */
export const SHEETS = [
  ['a4', 'A4', 595, 842], ['a4l', 'A4 landscape', 842, 595], ['letter', 'Letter', 612, 792], ['a3', 'A3', 842, 1191],
  ['poster', 'Poster 18×24 in', 1296, 1728], ['square', 'Square post', 1080, 1080], ['story', 'Story', 1080, 1920],
  ['screen', 'Screen 16:9', 1920, 1080], ['card', 'Business card', 252, 144]
];
export const BGS = [
  ['green', 'Green mat', '#2d6a4f'], ['blue', 'Blue mat', '#24557f'], ['graphite', 'Graphite mat', '#323538'],
  ['pink', 'Pink mat', '#e9a2b7'], ['paper', 'Dotted paper', '#f1efe8'], ['white', 'Plain white', '#ffffff']
];
export const bgColour = id => (BGS.find(b => b[0] === id) || BGS[0])[2];

/* ---------- geometry ---------- */
export const rotate = (p, c, a) => {
  const s = Math.sin(a), k = Math.cos(a), x = p[0] - c[0], y = p[1] - c[1];
  return [c[0] + x * k - y * s, c[1] + x * s + y * k];
};
export const centre = it => [it.x + it.w / 2, it.y + it.h / 2];
export function corners(it) {
  const pts = [[it.x, it.y], [it.x + it.w, it.y], [it.x + it.w, it.y + it.h], [it.x, it.y + it.h]];
  if (!it.r) return pts;
  const c = centre(it);
  return pts.map(p => rotate(p, c, it.r));
}
export function bbox(it) {
  const cs = corners(it);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of cs) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}
export function boxOf(items) {
  if (!items.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of items) { const b = bbox(it); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}
export const overlaps = (a, b) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
export const inside = (a, b) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

/* ---------- making things ---------- */
export function makeInk(t, raw, size, stroke, sim, extra = {}) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of raw) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const pad = t === 'pen' ? size * 0.85 + 1 : size / 2 + 1, x = x0 - pad, y = y0 - pad, w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
  const pts = raw.map(p => sim || p[2] == null ? [f1(p[0] - x), f1(p[1] - y)] : [f1(p[0] - x), f1(p[1] - y), f2(p[2])]);
  return {id: uid(), t, x: f1(x), y: f1(y), w: f1(w), h: f1(h), r: 0, pw: f1(w), ph: f1(h), pts, size, stroke, sim: !!sim, op: 1, blend: 'normal', ...extra};
}
export const makeShape = (t, b, st) => ({id: uid(), t, x: f1(b.x), y: f1(b.y), w: f1(b.w), h: f1(b.h), r: 0, stroke: st.stroke, fill: st.fill, sw: st.sw, dash: st.dash, rad: t === 'rect' ? st.rad : 0, op: st.op, blend: st.blend});
export const makeSheet = (b, name, paper = '#ffffff') => ({id: uid(), t: 'sheet', x: f1(b.x), y: f1(b.y), w: f1(b.w), h: f1(b.h), r: 0, name, fill: paper});
export function lineFrom(it, A, B) {
  const x = Math.min(A[0], B[0]), y = Math.min(A[1], B[1]);
  return {...it, r: 0, x: f1(x), y: f1(y), w: Math.max(1, f1(Math.abs(A[0] - B[0]))), h: Math.max(1, f1(Math.abs(A[1] - B[1]))), a: [f1(A[0] - x), f1(A[1] - y)], b: [f1(B[0] - x), f1(B[1] - y)]};
}
export const makeLine = (A, B, st) => lineFrom({id: uid(), t: 'line', stroke: st.stroke, sw: st.sw, dash: st.dash, head: st.head, op: st.op, blend: st.blend}, A, B);
export const lineEnds = it => [[it.x + it.a[0], it.y + it.a[1]], [it.x + it.b[0], it.y + it.b[1]]];
export function makeText(p, st, text = '') {
  return fitText({id: uid(), t: 'text', x: f1(p[0]), y: f1(p[1] - st.size * 0.6), w: 10, h: 10, r: 0, text, font: st.font, size: st.size, weight: st.weight, align: st.align, lh: 1.2, fill: st.color, fixed: false, op: 1, blend: 'normal'});
}

/* ---------- freehand ink ---------- */
const smoothPts = (raw, k, gap) => {
  const s = [[raw[0][0], raw[0][1], raw[0][2] ?? 0.5]];
  for (let i = 1; i < raw.length; i++) {
    const q = s[s.length - 1], p = raw[i], x = q[0] + (p[0] - q[0]) * k, y = q[1] + (p[1] - q[1]) * k;
    if (Math.hypot(x - q[0], y - q[1]) < gap) continue;
    s.push([x, y, p[2] ?? 0.5]);
  }
  const L = raw[raw.length - 1], q = s[s.length - 1];
  if (raw.length > 1 && Math.hypot(L[0] - q[0], L[1] - q[1]) > gap * 0.5) s.push([L[0], L[1], L[2] ?? 0.5]);
  return s;
};
const closed = pts => {
  const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[n - 1], pts[0]);
  let d = `M${f1(m0[0])} ${f1(m0[1])}`;
  for (let i = 0; i < n; i++) { const p = pts[i], m = mid(p, pts[(i + 1) % n]); d += `Q${f1(p[0])} ${f1(p[1])} ${f1(m[0])} ${f1(m[1])}`; }
  return d + 'Z';
};
const ease = t => 1 - (1 - t) * (1 - t);
/* a pressure-shaped outline around the pen's path, filled as one shape */
export function outline(raw, size, sim) {
  if (!raw.length) return '';
  const s = smoothPts(raw, 0.6, Math.max(0.25, size * 0.04)), m = s.length;
  const len = [0];
  for (let i = 1; i < m; i++) len.push(len[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]));
  const total = len[m - 1], rad = [];
  let pr = 0.5;
  for (let i = 0; i < m; i++) {
    let p = s[i][2];
    if (sim) { const sp = Math.min(1, (i ? len[i] - len[i - 1] : 0) / (size * 0.9)); pr += (0.62 - 0.42 * sp - pr) * 0.35; p = pr; }
    let r = size / 2 * (0.4 + 1.2 * clamp(p, 0, 1));
    if (sim && total > size) { const tp = size * 2.4; r *= 0.5 + 0.5 * Math.min(ease(Math.min(1, len[i] / tp)), ease(Math.min(1, (total - len[i]) / tp))); }
    rad.push(Math.max(0.3, r));
  }
  if (m === 1 || total < 0.5) {
    const [x, y] = s[0], r = rad[0];
    return `M${f1(x - r)} ${f1(y)}A${f1(r)} ${f1(r)} 0 1 0 ${f1(x + r)} ${f1(y)}A${f1(r)} ${f1(r)} 0 1 0 ${f1(x - r)} ${f1(y)}Z`;
  }
  const L = [], R = [], dir = i => { const a = s[Math.max(0, i - 1)], b = s[Math.min(m - 1, i + 1)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  for (let i = 0; i < m; i++) {
    const a = dir(i), nx = -Math.sin(a), ny = Math.cos(a);
    L.push([s[i][0] + nx * rad[i], s[i][1] + ny * rad[i]]);
    R.push([s[i][0] - nx * rad[i], s[i][1] - ny * rad[i]]);
  }
  const cap = (c, r, a0, a1) => { const out = []; for (let k = 1; k < 8; k++) { const a = a0 + (a1 - a0) * k / 8; out.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } return out; };
  const ae = dir(m - 1), as = dir(0);
  return closed([...L, ...cap(s[m - 1], rad[m - 1], ae + Math.PI / 2, ae - Math.PI / 2), ...R.reverse(), ...cap(s[0], rad[0], as - Math.PI / 2, as - Math.PI * 1.5)]);
}
const inkCache = new WeakMap();
export function inkPath(it) {
  const c = inkCache.get(it.pts);
  if (c && c.size === it.size && c.t === it.t) return c.d;
  const d = it.t === 'pen' ? outline(it.pts, it.size, it.sim) : markerPath(it.pts);
  inkCache.set(it.pts, {size: it.size, t: it.t, d});
  return d;
}
export function markerPath(raw) {
  if (!raw.length) return '';
  const s = smoothPts(raw, 0.5, 0.8), m = s.length;
  if (m === 1) return `M${f1(s[0][0])} ${f1(s[0][1])}l0.01 0`;
  let d = `M${f1(s[0][0])} ${f1(s[0][1])}`;
  for (let i = 1; i < m - 1; i++) { const p = s[i], q = s[i + 1]; d += `Q${f1(p[0])} ${f1(p[1])} ${f1((p[0] + q[0]) / 2)} ${f1((p[1] + q[1]) / 2)}`; }
  return d + `L${f1(s[m - 1][0])} ${f1(s[m - 1][1])}`;
}

/* ---------- shapes ---------- */
const unitPoly = pts => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return pts.map(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)]);
};
const ring = (n, inner) => {
  const out = [], k = inner ? 2 * n : n;
  for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + i * TAU / k, r = inner && i % 2 ? inner : 1; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return unitPoly(out);
};
const UNIT = {triangle: [[0.5, 0], [1, 1], [0, 1]], diamond: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], star: ring(5, 0.46), hexagon: ring(6)};
export function shapePath(it) {
  const w = it.w, h = it.h;
  if (it.t === 'rect' || it.t === 'sheet') {
    const r = Math.min(it.rad || 0, w / 2, h / 2);
    if (!r) return `M0 0H${f1(w)}V${f1(h)}H0Z`;
    return `M${r} 0H${f1(w - r)}A${r} ${r} 0 0 1 ${f1(w)} ${r}V${f1(h - r)}A${r} ${r} 0 0 1 ${f1(w - r)} ${f1(h)}H${r}A${r} ${r} 0 0 1 0 ${f1(h - r)}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
  }
  if (it.t === 'ellipse') return `M0 ${f1(h / 2)}A${f1(w / 2)} ${f1(h / 2)} 0 1 0 ${f1(w)} ${f1(h / 2)}A${f1(w / 2)} ${f1(h / 2)} 0 1 0 0 ${f1(h / 2)}Z`;
  const u = UNIT[it.t] || UNIT.triangle;
  return 'M' + u.map(([x, y]) => `${f1(x * w)} ${f1(y * h)}`).join('L') + 'Z';
}
export function linePath(it) {
  const [a, b] = [it.a, it.b];
  let d = `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  const head = (tip, from) => {
    const an = Math.atan2(tip[1] - from[1], tip[0] - from[0]), L = Math.max(9, it.sw * 3.4), s = 0.48;
    return `M${f1(tip[0] - L * Math.cos(an - s))} ${f1(tip[1] - L * Math.sin(an - s))}L${tip[0]} ${tip[1]}L${f1(tip[0] - L * Math.cos(an + s))} ${f1(tip[1] - L * Math.sin(an + s))}`;
  };
  if (it.head === 'end' || it.head === 'both') d += head(b, a);
  if (it.head === 'both') d += head(a, b);
  return d;
}
export const dashOf = it => it.dash === 'dashed' ? [it.sw * 2.6, it.sw * 2] : it.dash === 'dotted' ? [0.01, it.sw * 2.2] : [];

/* ---------- text ---------- */
const mctx = document.createElement('canvas').getContext('2d');
const tcache = new Map();
export const fontOf = (it, z = 1) => `${it.weight || 400} ${it.size * z}px "${it.font}"`;
export function layout(it) {
  const key = `${it.font}|${it.weight}|${it.size}|${it.lh}|${it.fixed ? it.w : ''}|${it.text}`;
  let L = tcache.get(key);
  if (L) return L;
  mctx.font = fontOf(it);
  const meas = s => mctx.measureText(s).width, max = it.fixed ? Math.max(it.size * 0.6, it.w) : Infinity, lines = [];
  for (const para of String(it.text || '').split('\n')) {
    if (max === Infinity) { lines.push(para); continue; }
    let line = '';
    for (const word of para.split(/(?<=\s)/)) {
      if (line && meas((line + word).trimEnd()) > max) { lines.push(line.trimEnd()); line = word; } else line += word;
      while (line.length > 1 && meas(line.trimEnd()) > max) {
        let k = line.length - 1;
        while (k > 1 && meas(line.slice(0, k)) > max) k--;
        lines.push(line.slice(0, k)); line = line.slice(k);
      }
    }
    lines.push(line.trimEnd());
  }
  const mt = mctx.measureText('Hxgjy'), asc = mt.fontBoundingBoxAscent ?? it.size * 0.92, desc = mt.fontBoundingBoxDescent ?? it.size * 0.26;
  const lh = it.size * (it.lh || 1.2), widths = lines.map(meas);
  const w = it.fixed ? max : Math.max(it.size * 0.4, ...widths);
  L = {lines, widths, lh, w: Math.ceil(w + 1), h: Math.ceil(lines.length * lh), base: (lh - (asc + desc)) / 2 + asc};
  if (tcache.size > 600) tcache.clear();
  tcache.set(key, L);
  return L;
}
export const forgetText = () => tcache.clear();
export function fitText(it) {
  const L = layout(it);
  return {...it, w: it.fixed ? it.w : L.w, h: Math.max(L.h, it.size * (it.lh || 1.2))};
}

/* ---------- SVG ---------- */
export const deg = r => f2(r * 180 / Math.PI);
export const frame = it => `translate(${f1(it.x)} ${f1(it.y)})` + (it.r ? ` rotate(${deg(it.r)} ${f1(it.w / 2)} ${f1(it.h / 2)})` : '');
const strokeAttrs = it => {
  if (!it.stroke || !it.sw) return 'stroke="none"';
  const d = dashOf(it);
  return `stroke="${it.stroke}" stroke-width="${it.sw}" stroke-linejoin="round"${d.length ? ` stroke-dasharray="${d.map(f2).join(' ')}" stroke-linecap="round"` : ''}`;
};
/* the inside of an item, in its own coordinates. imgs maps image ids to data URLs */
export function inner(it, imgs, live = false) {
  switch (it.t) {
    case 'pen': case 'marker': {
      const sc = it.w !== it.pw || it.h !== it.ph ? ` transform="scale(${f2(it.w / it.pw)} ${f2(it.h / it.ph)})"` : '';
      const d = inkPath(it);
      const body = it.t === 'pen' ? `<path d="${d}" fill="${it.stroke}"/>` : `<path d="${d}" fill="none" stroke="${it.stroke}" stroke-width="${it.size}" stroke-linecap="round" stroke-linejoin="round"/>`;
      const hit = live ? `<path d="${d}" fill="none" stroke="transparent" stroke-width="12" vector-effect="non-scaling-stroke" stroke-linecap="round"/>` : '';
      return `<g${sc}>${body}${hit}</g>`;
    }
    case 'line': {
      const d = linePath(it);
      return `<path d="${d}" fill="none" ${strokeAttrs(it)} stroke-linecap="round"/>` + (live ? `<path d="${d}" fill="none" stroke="transparent" stroke-width="14" vector-effect="non-scaling-stroke"/>` : '');
    }
    case 'text': {
      const L = layout(it), anchor = it.align === 'center' ? 'middle' : it.align === 'right' ? 'end' : 'start';
      const tx = it.align === 'center' ? it.w / 2 : it.align === 'right' ? it.w : 0;
      const spans = L.lines.map((ln, i) => `<tspan x="${f1(tx)}" y="${f1(L.base + i * L.lh)}">${esc(ln) || ' '}</tspan>`).join('');
      return (live ? `<rect width="${it.w}" height="${it.h}" fill="transparent"/>` : '') + `<text font-family="${esc(it.font)}" font-size="${it.size}" font-weight="${it.weight}" fill="${it.fill}" text-anchor="${anchor}" style="white-space:pre">${spans}</text>`;
    }
    case 'image': {
      const src = imgs && imgs.get(it.src);
      return src ? `<image href="${src}" width="${f1(it.w)}" height="${f1(it.h)}" preserveAspectRatio="none"/>` : `<rect width="${f1(it.w)}" height="${f1(it.h)}" fill="#d9d6cc"/>`;
    }
    case 'sheet':
      return (live ? `<rect x="2" y="5" width="${f1(it.w)}" height="${f1(it.h)}" fill="#000" opacity=".12"/><rect x="5" y="12" width="${f1(it.w)}" height="${f1(it.h)}" fill="#000" opacity=".07"/>` : '') + `<rect width="${f1(it.w)}" height="${f1(it.h)}" fill="${it.fill || '#ffffff'}"/>`;
    default:
      return `<path d="${shapePath(it)}" fill="${it.fill || 'none'}" ${strokeAttrs(it)}${live ? ' pointer-events="all"' : ''}/>`;
  }
}
export function outer(it, imgs) {
  const blend = it.blend === 'multiply' ? ' style="mix-blend-mode:multiply"' : '';
  const op = it.op != null && it.op < 1 ? ` opacity="${it.op}"` : '';
  return `<g transform="${frame(it)}"${op}${blend}>${inner(it, imgs)}</g>`;
}

/* ---------- canvas (exports and thumbnails) ---------- */
export function paint(ctx, it, imgEls) {
  ctx.save();
  ctx.translate(it.x, it.y);
  if (it.r) { ctx.translate(it.w / 2, it.h / 2); ctx.rotate(it.r); ctx.translate(-it.w / 2, -it.h / 2); }
  ctx.globalAlpha *= it.op ?? 1;
  ctx.globalCompositeOperation = it.blend === 'multiply' ? 'multiply' : 'source-over';
  ctx.lineJoin = 'round';
  switch (it.t) {
    case 'pen': case 'marker': {
      ctx.scale(it.w / it.pw, it.h / it.ph);
      const p = new Path2D(inkPath(it));
      if (it.t === 'pen') { ctx.fillStyle = it.stroke; ctx.fill(p); }
      else { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.size; ctx.lineCap = 'round'; ctx.stroke(p); }
      break;
    }
    case 'line':
      if (it.stroke && it.sw) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.sw; ctx.lineCap = 'round'; ctx.setLineDash(dashOf(it)); ctx.stroke(new Path2D(linePath(it))); }
      break;
    case 'text': {
      const L = layout(it);
      ctx.font = fontOf(it);
      ctx.fillStyle = it.fill;
      ctx.textAlign = it.align === 'center' ? 'center' : it.align === 'right' ? 'right' : 'left';
      ctx.textBaseline = 'alphabetic';
      const tx = it.align === 'center' ? it.w / 2 : it.align === 'right' ? it.w : 0;
      L.lines.forEach((ln, i) => ctx.fillText(ln, tx, L.base + i * L.lh));
      break;
    }
    case 'image': { const im = imgEls && imgEls.get(it.src); if (im && im.complete && im.naturalWidth) ctx.drawImage(im, 0, 0, it.w, it.h); break; }
    case 'sheet': ctx.fillStyle = it.fill || '#ffffff'; ctx.fillRect(0, 0, it.w, it.h); break;
    default: {
      const p = new Path2D(shapePath(it));
      if (it.fill) { ctx.fillStyle = it.fill; ctx.fill(p); }
      if (it.stroke && it.sw) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.sw; ctx.setLineDash(dashOf(it)); ctx.lineCap = it.dash === 'dotted' ? 'round' : 'butt'; ctx.stroke(p); }
    }
  }
  ctx.restore();
}

/* restyle an item from a panel change; keys a panel can send are listed in ui.js */
export function restyle(it, p) {
  const n = {...it}, shape = isShape(it.t);
  if ('color' in p) { if (it.t === 'text') n.fill = p.color; else if (it.t === 'sheet') n.fill = p.color; else if (it.t !== 'image') n.stroke = p.color; }
  if ('fill' in p && shape) n.fill = p.fill;
  if ('sw' in p && (shape || it.t === 'line')) n.sw = p.sw;
  if ('size' in p && isInk(it.t)) n.size = p.size;
  if ('op' in p && it.t !== 'sheet') n.op = p.op;
  if ('blend' in p && it.t !== 'sheet') n.blend = p.blend;
  if ('dash' in p && (shape || it.t === 'line')) n.dash = p.dash;
  if ('rad' in p && it.t === 'rect') n.rad = p.rad;
  if ('head' in p && it.t === 'line') n.head = p.head;
  if ('kind' in p && shape) { n.t = p.kind; if (p.kind !== 'rect') n.rad = 0; }
  if ('name' in p && it.t === 'sheet') n.name = p.name;
  if (it.t === 'text' && ('font' in p || 'fsize' in p || 'weight' in p || 'align' in p)) {
    if ('font' in p) n.font = p.font;
    if ('fsize' in p) n.size = p.fsize;
    if ('weight' in p) n.weight = p.weight;
    if ('align' in p) n.align = p.align;
    return fitText(n);
  }
  return n;
}

/* read an image file, shrinking anything bigger than max on its long side */
export function readImage(file, max = 2400) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      let w = im.naturalWidth || 800, h = im.naturalHeight || 600;
      const k = Math.min(1, max / Math.max(w, h));
      w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(im, 0, 0, w, h);
      URL.revokeObjectURL(url);
      const jpeg = /jpe?g/.test(file.type);
      let data = c.toDataURL(jpeg ? 'image/jpeg' : 'image/webp', 0.9);
      if (!jpeg && !data.startsWith('data:image/webp')) data = c.toDataURL('image/png');
      res({data, w, h});
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read that image')); };
    im.src = url;
  });
}
