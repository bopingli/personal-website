/* Sesh: the pen. Wobbly ink lines, photocopier dots, bone lettering, cut-out letters. */
(function (root) {
'use strict';
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
const TAU = Math.PI * 2, INK = '#14110f', WHT = '#fffdf6';
/* one long strip of smooth noise, so every wobble is the same each time it is drawn */
const NZ = new Float32Array(2048); { const r = root.SESH.rng(4242), a = Array.from(NZ, () => r() * 2 - 1); for (let i = 0; i < 2048; i++) NZ[i] = (a[i] * 2 + a[(i + 1) & 2047] + a[(i + 2047) & 2047]) / 2.6; }
const nz = i => NZ[(i | 0) & 2047];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

/* six stocks of copy shop paper, one spot ink each */
const STOCK = {
  snow: ['#8ed2ee', '#ff4024'], boardwalk: ['#ffd02e', '#2b5be0'], rooftops: ['#a88be3', '#eaff45'],
  desert: ['#ff8c3f', '#13b5a5'], schoolyard: ['#79d47c', '#ff3f8f'], metro: ['#ff96ba', '#ffe640']
};
const NAMES = {snow: 'Snow day', boardwalk: 'Boardwalk', rooftops: 'Rooftops', desert: 'Dead Man’s Ditch', schoolyard: 'After school', metro: 'Last train'};
const THEMES = {};
for (const k in STOCK) { const [paper, spot] = STOCK[k]; THEMES[k] = {key: k, name: NAMES[k], paper, spot, t1: mix(paper, INK, .09), t2: mix(paper, INK, .2), t3: mix(paper, INK, .4), t4: mix(paper, INK, .68), w1: mix(paper, WHT, .38), w2: mix(paper, WHT, .7), on: k === 'boardwalk' ? WHT : INK}; }

/* ---------- lines ---------- */
/* a hand-drawn line through points: straight runs bow a little, nothing is quite square */
function sk(c, pts, w, col, seed, amp, closed) {
  amp = amp === undefined ? 1 : amp; let n = (seed || 0) * 37 + 5; c.beginPath(); const P = closed ? pts.concat([pts[0]]) : pts; c.moveTo(P[0][0] + nz(n) * amp, P[0][1] + nz(n + 9) * amp);
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1, m = Math.max(1, Math.round(L / 26)); for (let k = 1; k <= m; k++) { const t = k / m, o = nz(n += 3) * amp, last = closed && i === P.length - 1 && k === m; if (last) c.closePath(); else c.lineTo(a[0] + dx * t - dy / L * o, a[1] + dy * t + dx / L * o); } }
  if (w) { c.lineWidth = w; c.strokeStyle = col; c.lineCap = c.lineJoin = 'round'; c.stroke(); }
}
/* points through a smooth curve */
function curve(p, closed, step) {
  const out = [], n = p.length, at = i => closed ? p[(i + n) % n] : p[i < 0 ? 0 : i >= n ? n - 1 : i]; step = step || 5;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2); for (let k = 0; k < step; k++) { const t = k / step, t2 = t * t, t3 = t2 * t; out.push([.5 * (2 * b[0] + (d[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * d[0] - e[0]) * t2 + (3 * b[0] - a[0] - 3 * d[0] + e[0]) * t3), .5 * (2 * b[1] + (d[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * d[1] - e[1]) * t2 + (3 * b[1] - a[1] - 3 * d[1] + e[1]) * t3)]); } }
  if (!closed) out.push(p[n - 1]); return out;
}
/* a filled shape with its colour printed slightly off the line, the way cheap presses do */
function shape(c, pts, fill, seed, o) { o = o || {}; const amp = o.amp === undefined ? 1 : o.amp; if (fill) { c.save(); if (o.off !== 0) c.translate(o.off === undefined ? 1.6 : o.off, o.off === undefined ? -1.3 : -o.off); sk(c, pts, 0, 0, seed, amp, true); c.fillStyle = fill; c.fill(); c.restore(); } if (o.w !== 0) sk(c, pts, o.w || 2.6, o.line || INK, seed, amp, true); }
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const oval = (x, y, rx, ry, n) => { const a = []; n = n || 14; for (let i = 0; i < n; i++) a.push([x + Math.cos(i / n * TAU) * rx, y + Math.sin(i / n * TAU) * ry]); return a; };
const dot = (c, x, y, r, f) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = f; c.fill(); };
const rect = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
/* clip to a shape, then run fn */
function inside(c, pts, fn) { c.save(); c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.clip(); fn(); c.restore(); }
/* photocopier dots that grow from r0 at the top to r1 at the bottom of a box */
function tone(c, x, y, w, h, col, gap, r0, r1, side) { c.fillStyle = col; c.beginPath(); let row = 0; for (let j = 0; j <= h; j += gap * .5, row++) for (let i = (row % 2) * gap * .5; i <= w; i += gap) { const t = side ? i / w : j / h, r = r0 + (r1 - r0) * t; if (r > .25) { c.moveTo(x + i + r, y + j); c.arc(x + i, y + j, r, 0, TAU); } } c.fill(); }
function hatch(c, x, y, w, h, col, gap, lw, seed) { for (let i = -h; i < w; i += gap) sk(c, [[x + i, y + h], [x + i + h, y]], lw, col, seed + i, .8); }

/* ---------- bones ---------- */
function bone(c, ax, ay, bx, by, w, o) {
  o = o || {}; const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / L, uy = dy / L, k = w * .6, out = o.out === undefined ? Math.max(1.8, w * .3) : o.out;
  const knobs = r => { for (const [x, y] of [[ax, ay], [bx, by]]) for (const s of [1, -1]) { c.moveTo(x - uy * k * s + r, y + ux * k * s); c.arc(x - uy * k * s, y + ux * k * s, r, 0, TAU); } };
  c.lineCap = 'butt'; c.strokeStyle = c.fillStyle = o.line || INK; c.lineWidth = w + out * 2; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.beginPath(); knobs(k * 1.12 + out); c.fill();
  c.strokeStyle = c.fillStyle = o.fill || WHT; c.lineWidth = w; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.beginPath(); knobs(k * 1.12); c.fill();
}
/* numbers and letters laid out in bones, seven to a character */
const SEG = {a: [[0, 0], [1, 0]], b: [[1, 0], [1, 1]], c: [[1, 1], [1, 2]], d: [[0, 2], [1, 2]], e: [[0, 1], [0, 2]], f: [[0, 0], [0, 1]], g: [[0, 1], [1, 1]]};
const GLYPH = {0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', S: 'afgcd', E: 'afged', H: 'fbgec'};
const wide = ch => ch === '1' ? .34 : ch === ',' ? .22 : ch === '×' ? .86 : 1;
function boneWidth(txt, h) { const s = h / 2, gap = s * .66; let w = 0; for (const ch of txt) w += wide(ch) * s * .92 + gap; return w - gap; }
/* each character is drawn once and kept. o: {fill, line, th, lift(i), spin(i)} */
const glyphs = new Map();
function glyph(ch, i, h, o) {
  const k = [ch, i % 5, Math.round(h), o.th || .088, o.fill || '', o.line || ''].join('|'); if (glyphs.has(k)) return glyphs.get(k); if (glyphs.size > 220) glyphs.clear();
  const s = h / 2, W = wide(ch) * s * .92, th = h * (o.th || .088), pad = h * .2, res = Math.min(2, root.devicePixelRatio || 1), cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = Math.ceil((W + pad * 2) * res); cv.height = Math.ceil((h + pad * 2) * res); c.scale(res, res); c.translate(pad, pad);
  if (ch === '×') { const m = h * .3; bone(c, 0, h * .5 - m + h * .12, W, h * .5 + m + h * .12, th, o); bone(c, W, h * .5 - m + h * .12, 0, h * .5 + m + h * .12, th, o); }
  else if (ch === ',') bone(c, W * .7, h * .93, W * .1, h * 1.14, th * .8, o);
  else { const in_ = th * 1.35; let q = 0; for (const z of GLYPH[ch] || '') { const [a, b] = SEG[z], j = nz(i % 5 * 57 + q * 13) * h * .012, n = ch === '1' ? .5 : 1, ax = a[0] * W * n, bx = b[0] * W * n, ay = a[1] * s, by = b[1] * s; q++; if (a[1] === b[1]) bone(c, ax + in_, ay + j, bx - in_, by - j, th, o); else bone(c, ax + j, ay + in_, bx - j, by - in_, th, o); } }
  const out = {cv, W, pad, w: cv.width / res, h: cv.height / res}; glyphs.set(k, out); return out;
}
function boneText(c, txt, x, y, h, o) { o = o || {}; const gap = h * .33; let i = 0, cx = x; for (const ch of txt) { const q = glyph(ch, i, h, o); c.save(); c.translate(cx + q.W / 2, y - h / 2 + (o.lift ? o.lift(i) : 0)); c.rotate(nz(i * 31 + 7) * .05 + (o.spin ? o.spin(i) : 0)); c.drawImage(q.cv, -q.W / 2 - q.pad, -h / 2 - q.pad, q.w, q.h); c.restore(); cx += q.W + gap; i++; } }

/* a skull seen from the side it is heading. r = 14 is life size. */
const CRAN = curve([[-13, 3], [-14.5, -6], [-9, -13.5], [1, -16], [9.5, -13], [14, -5.5], [13.4, 2], [10.5, 5.5], [10, 9], [-2, 10], [-7, 8]], true, 3), JAW = curve([[-3.5, 7], [10, 7], [10.5, 12], [7, 16.5], [-.5, 16], [-4, 12]], true, 3);
function skull(c, x, y, r, o) {
  o = o || {}; const k = r / 14, jaw = o.jaw || 0, L = o.look || [1, 0], fill = o.fill || WHT, line = o.line || INK, w = (o.w || 2.7);
  c.save(); c.translate(x, y); c.rotate(o.a || 0); c.scale(k * (o.flip ? -1 : 1), k);
  c.save(); c.translate(0, jaw * 5.5); c.rotate(jaw * .16); shape(c, JAW, fill, 3, {w, line, amp: .25, off: 0}); c.restore(); if (jaw > .25) { c.fillStyle = line; c.fillRect(-1.5, 8.5, 10.5, jaw * 5.5); }
  shape(c, CRAN, fill, 1, {w, line, amp: .3, off: 0}); c.strokeStyle = line; c.lineWidth = 1.3; c.lineCap = 'butt'; c.beginPath(); for (const t of [.4, 3.6, 6.8]) { c.moveTo(t, 7.2); c.lineTo(t, 10.4); if (jaw < .2) c.lineTo(t, 13); } c.stroke();
  const eyes = o.eyes || 'open', E = [[2.2, -2.4, 4.3, 5], [10, -2.4, 3, 4.5]];
  for (const [ex, ey, rx, ry] of E) {
    if (eyes === 'x') { c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(ex - rx * .75, ey - ry * .6); c.lineTo(ex + rx * .75, ey + ry * .6); c.moveTo(ex + rx * .75, ey - ry * .6); c.lineTo(ex - rx * .75, ey + ry * .6); c.stroke(); }
    else if (eyes === 'shut') { c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.arc(ex, ey - 1, rx * .85, .2, Math.PI - .2); c.stroke(); }
    else { const big = eyes === 'wide' ? 1.14 : 1; c.beginPath(); c.ellipse(ex, ey, rx * big, ry * big * (eyes === 'grin' ? .78 : 1), 0, 0, TAU); c.fillStyle = line; c.fill(); dot(c, ex + L[0] * rx * .42, ey + L[1] * ry * .45, eyes === 'wide' ? 1.1 : 1.5, o.pupil || WHT); if (eyes === 'grin') { c.fillStyle = fill; c.fillRect(ex - rx - .5, ey - ry - .5, rx * 2 + 1, ry * .62); } }
  }
  c.beginPath(); c.moveTo(7.6, 1); c.lineTo(9.6, 5); c.lineTo(6, 4.8); c.closePath(); c.fillStyle = line; c.fill(); c.restore();
}
/* the crowd: facing you, simpler */
function skullFront(c, x, y, r, o) {
  o = o || {}; const k = r / 14, fill = o.fill || WHT, line = o.line || INK; c.save(); c.translate(x, y); c.rotate(o.a || 0); c.scale(k, k); const jaw = o.jaw || 0;
  c.fillStyle = fill; c.beginPath(); c.roundRect(-7, 6 + jaw * 5, 14, 8, 4); c.fill(); if (jaw > .2) { c.fillStyle = line; c.fillRect(-5, 8, 10, jaw * 5); c.fillStyle = fill; }
  c.beginPath(); c.arc(0, -2, 13.4, 0, TAU); c.fill(); c.beginPath(); c.roundRect(-9, 3, 18, 8, 3); c.fill(); c.strokeStyle = line; c.lineWidth = 1.4; c.beginPath(); for (const t of [-4, 0, 4]) { c.moveTo(t, 6.5); c.lineTo(t, 11); } c.stroke();
  if (o.shut) { c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.arc(-5.4, -3, 3.4, .2, Math.PI - .2); c.moveTo(8.7, -2.3); c.arc(5.4, -3, 3.4, .2, Math.PI - .2); c.stroke(); } else { c.fillStyle = line; c.beginPath(); c.ellipse(-5.4, -2.6, 3.7, 4.4, 0, 0, TAU); c.ellipse(5.4, -2.6, 3.7, 4.4, 0, 0, TAU); c.fill(); if (o.look) { dot(c, -5.4 + o.look[0] * 1.6, -2.6 + o.look[1] * 2, 1.4, fill); dot(c, 5.4 + o.look[0] * 1.6, -2.6 + o.look[1] * 2, 1.4, fill); } }
  c.fillStyle = line; c.beginPath(); c.moveTo(0, 1.6); c.lineTo(2, 5); c.lineTo(-2, 5); c.closePath(); c.fill(); c.restore();
}

/* ---------- cut-out letters: every trick name is glued together from other people's headlines ---------- */
const CUTS = ['Anton', '"Abril Fatface"', '"Alfa Slab One"', '700 "Courier Prime"', '"Rubik Dirt"'], cache = new Map();
function cutout(txt, size, T, kind, scale) {
  const key = [txt, size, T.key, kind, scale].join('|'); if (cache.has(key)) return cache.get(key); if (cache.size > 160) cache.clear();
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), S = root.SESH.rng(root.SESH.hash(txt)); let x = size * .3; const L = [];
  for (const ch of txt.toUpperCase()) { if (ch === ' ') { x += size * .34; continue; } const f = CUTS[Math.floor(S() * CUTS.length)], z = size * (.88 + S() * .3), m = /^\d/.test(f) ? f.replace(/^(\d+) /, '$1 ' + z + 'px ') : z + 'px ' + f; c.font = m; const w = c.measureText(ch).width, pad = size * (.1 + S() * .1), v = S(); L.push({ch, m, w, x, pad, r: (S() - .5) * .2, y: (S() - .5) * size * .16, z, v, s: S() * 999 | 0}); x += w + pad * 1.35; }
  cv.width = Math.ceil((x + size * .4) * scale); cv.height = Math.ceil(size * 2 * scale); c.scale(scale, scale); c.textBaseline = 'alphabetic'; c.textAlign = 'center';
  for (const q of L) { const hot = kind === 'star', bg = hot ? (q.v < .5 ? T.spot : q.v < .75 ? INK : WHT) : kind === 'bad' ? (q.v < .7 ? INK : WHT) : q.v < .58 ? WHT : q.v < .78 ? INK : q.v < .9 ? T.spot : '#e9e4d4', fg = bg === INK ? WHT : bg === T.spot ? T.on : INK; c.save(); c.translate(q.x + q.w / 2, size * 1.02 + q.y); c.rotate(q.r); const a = q.w / 2 + q.pad, h = q.z * .62, e = i => nz(q.s + i * 5) * size * .06, P = [[-a + e(0), -h + e(1)], [a + e(2), -h + e(3)], [a + e(4), h + e(5)], [-a + e(6), h + e(7)]]; c.fillStyle = 'rgba(20,17,15,.9)'; const poly = d => { c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0] + d, p[1] + d) : c.moveTo(p[0] + d, p[1] + d)); c.closePath(); c.fill(); }; poly(size * .07); c.fillStyle = bg; poly(0); c.fillStyle = fg; c.font = q.m; c.fillText(q.ch, 0, q.z * .36); c.restore(); }
  const out = {cv, w: cv.width / scale, h: cv.height / scale}; cache.set(key, out); return out;
}

/* ---------- textures ---------- */
function tex(w, h, fn) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; fn(cv.getContext('2d'), root.SESH.rng(w * 7 + h)); return cv; }
/* solid black from a tired photocopier */
const TONER = tex(360, 360, (c, r) => { rect(c, 0, 0, 360, 360, INK); for (let i = 0; i < 900; i++) { c.fillStyle = r() < .8 ? '#2b2622' : '#4b453f'; const s = r() * r() * 2.6 + .4; c.fillRect(r() * 360, r() * 360, s, s); } c.globalAlpha = .35; for (let i = 0; i < 5; i++) rect(c, r() * 360, 0, .8 + r() * 1.4, 360, '#2f2a26'); });
/* specks and fibres that sit over the whole page */
const GRAIN = tex(320, 320, (c, r) => { for (let i = 0; i < 1500; i++) { c.fillStyle = r() < .62 ? 'rgba(20,17,15,' + (.05 + r() * .16) + ')' : 'rgba(255,253,246,' + (.06 + r() * .22) + ')'; const s = .5 + r() * r() * 1.8; c.fillRect(r() * 320, r() * 320, s, s); } for (let i = 0; i < 9; i++) { c.strokeStyle = 'rgba(20,17,15,.16)'; c.lineWidth = .7; c.beginPath(); const x = r() * 320, y = r() * 320; c.moveTo(x, y); c.quadraticCurveTo(x + r() * 14, y - r() * 14, x + 8 + r() * 14, y + r() * 10); c.stroke(); } });

root.INKED = {INK, WHT, TAU, THEMES, nz, mix, sk, curve, shape, box, oval, dot, rect, inside, tone, hatch, bone, boneText, boneWidth, skull, skullFront, cutout, TONER, GRAIN, clearCuts: () => { cache.clear(); glyphs.clear(); }};
})(this);
