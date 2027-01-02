/* Sesh: the rules of the game. No drawing or sound here.
   The simulation runs at a fixed 120 ticks a second and only uses + - * / and sqrt,
   so the same inputs give the same score on every device. That is what makes
   ghosts, replays and leaderboard checking work.

   You always roll at the same speed, so a place on the route is also a moment in
   the day's song. Every take-off mark sits on a beat, and the notes you pick up
   are the tune. */
(function (root) {
'use strict';
const HZ = 120, DT = 1 / HZ, VX = 430, G = 1500, POP = 562, CELL = 2, X0 = 60;
const COMBO_TICKS = 60, UPGRADE = 32, COYOTE = 10, BUFFER = 9, MANUAL_MAX = 260, BAIL = 92, SAFE = 60, LANDED = .88, DARE = .7;

/* key = the inputs, t = ticks to finish, p = points, m = multiplier it adds */
const TRICKS = {
  L:   {n: 'Kickflip',        t: 36,  p: 100,  m: 1, roll: 1},
  R:   {n: 'Heelflip',        t: 36,  p: 100,  m: 1, roll: -1},
  D:   {n: 'Shuvit',          t: 46,  p: 150,  m: 1, yaw: .5},
  U:   {n: 'Indy grab',       t: 30,  p: 120,  m: 1, grab: 1},
  LL:  {n: 'Double kickflip', t: 62,  p: 300,  m: 2, roll: 2},
  RD:  {n: 'Varial heelflip', t: 64,  p: 320,  m: 2, roll: -1, yaw: .5},
  DD:  {n: '360 shuvit',      t: 66,  p: 350,  m: 2, yaw: 1},
  LD:  {n: '360 flip',        t: 72,  p: 400,  m: 2, roll: 1, yaw: 1},
  DU:  {n: 'Impossible',      t: 80,  p: 500,  m: 2, pitch: 1},
  LDL: {n: 'Nightmare flip',  t: 104, p: 900,  m: 3, roll: 2, yaw: 1},
  RDR: {n: 'Laser flip',      t: 108, p: 1000, m: 3, roll: -2, yaw: 1},
  UD:  {n: 'Backflip',        t: 126, p: 1300, m: 3, body: 1},
  UDU: {n: 'McTwist',         t: 156, p: 2200, m: 4, body: 1, spin: 1}
};
const GRINDS = {'-': '50-50', L: '5-0 grind', R: 'Nosegrind', D: 'Boardslide', U: 'Smith grind'};

/* What a day can be about. w = how often each park piece turns up. */
const FOCUS = [
  {id: 'LD',     w: {kick: 3, table: 3, gap: 2, hop: 3, stairs: 3, hand: 2, rail: 2, ledge: 2, block: 2, dip: 2, roof: 1}},
  {id: 'DU',     w: {kick: 3, table: 2, gap: 2, hop: 4, stairs: 4, hand: 1, rail: 1, ledge: 1, block: 3, dip: 2, roof: 1}},
  {id: 'RDR',    w: {kick: 4, table: 4, gap: 4, hop: 1, stairs: 3, hand: 1, rail: 1, ledge: 1, block: 1, dip: 3, roof: 1}},
  {id: 'LDL',    w: {kick: 4, table: 4, gap: 3, hop: 1, stairs: 3, hand: 1, rail: 1, ledge: 1, block: 2, dip: 3, roof: 1}},
  {id: 'UD',     w: {kick: 3, table: 4, gap: 5, hop: 1, stairs: 2, hand: 1, rail: 1, ledge: 1, block: 1, dip: 4, roof: 1}},
  {id: 'U',      w: {kick: 4, table: 4, gap: 3, hop: 1, stairs: 3, hand: 2, rail: 1, ledge: 1, block: 1, dip: 4, roof: 1}},
  {id: 'grind',  w: {kick: 1, table: 1, gap: 1, hop: 1, stairs: 1, hand: 5, rail: 5, ledge: 4, block: 1, dip: 1, roof: 2}},
  {id: 'manual', w: {kick: 2, table: 3, gap: 1, hop: 1, stairs: 2, hand: 1, rail: 1, ledge: 1, block: 6, dip: 2, roof: 2}}
];
const THEMES = ['snow', 'boardwalk', 'rooftops', 'desert', 'schoolyard', 'metro'];
/* ticks in one beat: every place has its own tempo */
const BEAT = {snow: 64, boardwalk: 60, rooftops: 56, desert: 66, schoolyard: 52, metro: 58};

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(a) { return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function dayNumber(day) { const p = day.split('-').map(Number); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5); }
const lim = (v, a, b) => v < a ? a : v > b ? b : v;
const rise = t => POP * t - G / 2 * t * t;            /* height of a flat jump after t seconds */

/* ---------- laying a route ---------- */
class Park {
  constructor(beat) { this.B = beat; this.bu = VX * beat / HZ; this.b = 0; this.y = 0; this.h = []; this.s = []; this.f = []; this.safe = []; this.rails = []; this.plats = []; this.obs = []; this.marks = []; this.parts = []; this.forks = []; }
  get x() { return this.h.length * CELL; }
  X(b) { return X0 + b * this.bu; }
  sec(b) { return b * this.B / HZ; }
  /* lengths in half beats that take between lo and hi seconds; whole beats are likelier */
  beats(r, lo, hi) { const a = []; for (let k = 1; k < 14; k++) { const t = this.sec(k / 2); if (t >= lo && t <= hi) { a.push(k / 2); if (k % 2 === 0) a.push(k / 2, k / 2); } } if (!a.length) { let k = 1; while (this.sec(k / 2) < lo) k++; return k / 2; } return a[Math.floor(r() * a.length)]; }
  put(h, s, f, safe) { this.h.push(h); this.s.push(s || 0); this.f.push(f || 0); this.safe.push(safe === undefined ? h : safe); }
  to(x) { while (this.x < x - 1) this.put(this.y); }
  up(w, h) { const n = Math.round(w / CELL); for (let i = 1; i <= n; i++) { const t = i / n; this.put(this.y + h * t * t, 2 * h * t / w); } }
  slope(w, dh) { const n = Math.round(w / CELL), y = this.y; for (let i = 1; i <= n; i++) { const t = i / n; this.put(y + dh * (3 * t * t - 2 * t * t * t), dh * 6 * t * (1 - t) / w); } this.y = y + dh; }
  line(w, m) { const n = Math.round(w / CELL), y = this.y; for (let i = 1; i <= n; i++) this.put(y - m * i * CELL, -m); this.y = y - m * n * CELL; }
  ease(w, m) { const n = Math.round(w / CELL), y = this.y; for (let i = 1; i <= n; i++) { const t = i / n; this.put(y - m * w * (t - t * t / 2), -m * (1 - t)); } this.y = y - m * w / 2; }
  pit(x, yEnd) { const x0 = this.x, y = this.y, w = x - x0; while (this.x < x - 1) { const t = (this.x - x0) / w; this.put(y - 900, 0, 1, y + (yEnd - y) * t); } this.parts.push({k: 'pit', x0, x1: this.x, y, y1: yEnd}); }
  mark(k, x, y, s, b, o) { this.marks.push(Object.assign({k, x, y, s: s || 0, b}, o)); }
  /* roll up to x, sometimes down a hill */
  approach(r, x, steep) { const len = x - this.x; if (len > 200 && r() < (steep || .5)) { const w = Math.min(len - 24, 300), a = (len - w) * .5; this.to(this.x + a); this.parts.push({k: 'hill', x0: this.x, x1: this.x + w, y: this.y}); this.slope(w, -w * (.24 + r() * .2)); } this.to(x); }
  next(r, min) { const t = this.sec(this.b), late = t < 9 ? 0 : t < 17 ? .25 : .5; let b = Math.ceil(this.b + Math.max(min - late, 1) - .01); if (b % 2 === 0 && r() < .42 - late * .6) b++; return b; }
}

/* a ramp whose lip is on beat bl, and a perfect jump that comes down T beats later */
function launch(p, r, bl, T, drop, land) {
  const t = p.sec(T), w = Math.min(190, p.X(bl) - p.x - 6); p.approach(r, p.X(bl) - w); const y0 = p.y, x0 = p.x;
  const s = lim((G / 2 * t * t - POP * t - drop) / (w / 2 + VX * t), .28, 1.15), h = w / 2 * s, v = POP + s * VX, yL = y0 + h + v * t - G / 2 * t * t;
  p.up(w, h); const lip = p.x, xL = p.X(bl + T); p.mark('lip', lip, y0 + h, s, bl);
  if (land === 'table' && y0 + h - yL < 26) land = 'flat';
  if (land === 'pit') { const back = 146 + r() * 36, m = .28 + r() * .2; p.parts.push({k: 'ramp', x0, x1: lip, y: y0, h}); p.y = y0; p.pit(xL - back, yL + m * back); p.y = yL + m * back; p.parts.push({k: 'lander', x0: p.x, x1: p.x + back + 110, y: yL - m * 55, h: m * back}); p.line(back, m); p.ease(110, m); }
  else if (land === 'table') { const d = y0 + h - yL, max = xL - lip - 70; let m = .52, back = d / m; if (back > max) { back = max; m = d / back; } p.y = y0 + h; p.to(xL - back); const xa = p.x; p.line(back, m); p.ease(110, m); p.parts.push({k: 'table', x0, x1: lip, x2: xa, x3: p.x, y: Math.min(y0, p.y), y0, y1: p.y, h}); }
  else { p.parts.push({k: 'ramp', x0, x1: lip, y: y0, h, y1: yL}); p.y = yL; p.to(xL + 30); }
  p.b = bl + T; return {yL, s, h};
}
function out(p, r) { const T = p.beats(r, .86, 1.14), t = p.sec(T); return {T, dy: rise(t)}; }

const PIECES = {
  kick(p, r) { launch(p, r, p.next(r, 1.5), p.beats(r, .96, 1.3), r() * 60 - 6, 'flat'); },
  table(p, r) { launch(p, r, p.next(r, 1.5), p.beats(r, 1.05, 1.55), 20 + r() * 90, 'table'); },
  gap(p, r) { launch(p, r, p.next(r, 1.5), p.beats(r, 1.05, 1.6), 20 + r() * 110, 'pit'); },
  hop(p, r) { const bm = p.next(r, 1.25); p.approach(r, p.X(bm) - 30); p.to(p.X(bm)); const T = p.beats(r, .64, .84), dy = rise(p.sec(T)), xL = p.X(bm + T), y = p.y, n = r() < .45 ? 2 : 1, mid = p.X(bm) + T * p.bu * .5 - n * 23; p.mark('flat', p.X(bm), y, 0, bm);
    p.to(mid); for (let i = 0; i < n; i++) p.obs.push({x0: mid + i * 46, x1: mid + i * 46 + 26, y, h: 28 + r() * 16, v: Math.floor(r() * 3)}); p.to(xL - 96); p.y = y + dy; p.parts.push({k: 'curb', x0: p.x, x1: p.x, y, y1: p.y}); p.to(xL + 40); p.b = bm + T; },
  stairs(p, r) { const bm = p.next(r, 1.25); p.approach(r, p.X(bm) - 30); p.to(p.X(bm)); const T = p.beats(r, .92, 1.2), dy = -rise(p.sec(T)), y = p.y, x0 = p.x, xL = p.X(bm + T), n = Math.max(3, Math.round(dy / 17)), sh = dy / n, sw = Math.min(30, (xL - x0 - 84) / n); p.mark('edge', x0, y, 0, bm);
    for (let i = 0; i < n; i++) { p.y = y - sh * (i + 1); while (p.x < x0 + sw * (i + 1) - 1) p.put(p.y, 0, 2); } p.parts.push({k: 'stairs', x0, x1: p.x, y, n, sw, sh}); p.to(xL + 40); p.b = bm + T; },
  hand(p, r) { const bm = p.next(r, 1.25); p.approach(r, p.X(bm) - 20); const y = p.y, hr = rise(p.sec(1.25)), a = p.X(bm + 1.25), L = p.beats(r, .7, 1.05), b = p.X(bm + 1.25 + L), n = Math.max(5, Math.round((b - a) / 27)), sh = 13 + r() * 4, sw = (b - a) / n, y1 = y - n * sh, e = out(p, r), pop = r() < .6;
    p.mark('flat', p.X(bm), y, 0, bm); p.to(a - 30); const x0 = p.x; for (let i = 0; i < n; i++) { p.y = y - sh * (i + 1); while (p.x < x0 + sw * (i + 1) - 1) p.put(p.y, 0, 2); } p.parts.push({k: 'stairs', x0, x1: p.x, y, n, sw, sh}); const he = 44; p.rails.push({k: 'hand', pts: [[a - 64, y + hr - 6], [a, y + hr - 8], [b, y1 + he]]});
    if (pop) { p.mark('rail', b - 6, y1 + he, 0, bm + 1.25 + L); p.y = y1; p.to(b + 60); const xL = p.X(bm + 1.25 + L + e.T), yL = Math.min(y1, y1 + he + e.dy); if (yL < y1 - 20) p.parts.push({k: 'curb', x0: p.x, x1: p.x, y: y1, y1: yL}); p.y = yL; p.to(xL + 40); p.b = bm + 1.25 + L + e.T; } else { p.y = y1; p.b = bm + 1.75 + L; p.to(p.X(p.b) + 30); } },
  rail(p, r, kind) { const bm = p.next(r, 1.25); p.approach(r, p.X(bm) - 20); const y = p.y, hr = rise(p.sec(1.25)), L = p.beats(r, .55, 1.12), a = p.X(bm + 1.25), b = p.X(bm + 1.25 + L), e = out(p, r), v = r(), pop = r() < .65, he = 40 + r() * 12, s = a - 64, w = b - s; p.mark('flat', p.X(bm), y, 0, bm);
    const pts = kind ? [[s, y + hr - 8], [b, y + hr - 8]] : v < .35 ? [[s, y + hr - 6], [b, y + he]] : v < .65 ? [[s, y + hr - 6], [s + w * .42, y + hr - 6], [s + w * .62, y + he - 6], [b, y + he - 6]] : [[s, y + hr - 6], [s + w * .3, y + hr + 26], [s + w * .5, y + hr + 34], [s + w * .7, y + hr + 26], [b, y + he]];
    p.rails.push({k: kind || 'rail', pts, base: y}); const end = pts[pts.length - 1][1];
    if (pop) { p.mark('rail', b - 6, end, 0, bm + 1.25 + L); const xL = p.X(bm + 1.25 + L + e.T), yL = Math.min(y, end + e.dy); p.to(b + 50); if (yL < y - 14) p.parts.push({k: 'curb', x0: p.x, x1: p.x, y, y1: yL}); p.y = yL; p.to(xL + 40); p.b = bm + 1.25 + L + e.T; } else { p.b = bm + 1.75 + L; p.to(p.X(p.b) + 30); } },
  ledge(p, r) { PIECES.rail(p, r, r() < .5 ? 'bench' : 'ledge'); },
  block(p, r) { let bm = p.next(r, 1.25); p.approach(r, p.X(bm) - 30); p.to(p.X(bm)); const n = r() < .35 ? 2 : 1; for (let i = 0; i < n; i++) { const T = p.beats(r, .64, .84), y = p.y, dy = lim(rise(p.sec(T)), -70, 50), L = p.beats(r, .7, 1.15), xL = p.X(bm + T); p.mark('edge', p.x, y, 0, bm); p.pit(xL - 104, y + dy); p.y = y + dy; const x0 = p.x; bm = Math.ceil(bm + T + L - .01); p.to(p.X(bm)); p.parts.push({k: 'block', x0, x1: p.x, y: p.y}); }
    const e = out(p, r), y = p.y; p.mark('edge', p.x, y, 0, bm); p.parts.push({k: 'curb', x0: p.x, x1: p.x, y, y1: y + e.dy}); p.y = y + e.dy; p.to(p.X(bm + e.T) + 40); p.b = bm + e.T; },
  dip(p, r) { const T = p.beats(r, .96, 1.4), t = p.sec(T), s = lim((G / 2 * t * t - POP * t - r() * 40) / (VX * t), .35, 1.05), d = 54 + s * 46, w = 2 * d / s, bl = p.next(r, Math.max(2.5, (w + 290) / p.bu)), xl = p.X(bl); p.approach(r, xl - w - 250, .25); const x0 = p.x, y = p.y; p.slope(200, -d); p.to(xl - w); const base = p.x; p.up(xl - base, d); p.y = y; const sl = 2 * d / (xl - base); p.mark('lip', p.x, y, sl, bl); p.parts.push({k: 'dip', x0, x1: p.x, y, h: d}); p.y = Math.min(y, y + (POP + sl * VX) * t - G / 2 * t * t); if (p.y < y - 8) p.parts.push({k: 'curb', x0: p.x, x1: p.x, y, y1: p.y}); p.to(p.X(bl + T) + 40); p.b = bl + T; },
  /* Two ways through: a perfect jump gets you onto the roof, anything less rolls under it. */
  roof(p, r) { const bl = p.next(r, 1.5), w = 200, s = .92 + r() * .12, h = 92; p.approach(r, p.X(bl) - w, .3); const y0 = p.y, x0 = p.x; p.up(w, w * s / 2); const hh = w * s / 2, lip = p.x, T1 = p.beats(r, .74, .92), v = POP + s * VX, t1 = p.sec(T1), yP = y0 + hh + v * t1 - G / 2 * t1 * t1; p.mark('lip', lip, y0 + hh, s, bl, {fork: 1}); p.parts.push({k: 'ramp', x0, x1: lip, y: y0, h: hh});
    const two = r() < .5, plats = []; let b = bl + T1, y = yP, a = p.X(b) - 76; const cuts = two ? 2 : 1;
    for (let i = 0; i < cuts; i++) { const L = p.beats(r, .7, 1.1), e = Math.ceil(b + L - .01); plats.push({x0: a, x1: p.X(e), y}); p.mark('edge', p.X(e), y, 0, e); if (i < cuts - 1) { const T = p.beats(r, .64, .84); y += lim(rise(p.sec(T)), -70, 50); b = e + T; a = p.X(b) - 84; } else b = e; }
    let T3 = p.beats(r, 1.1, 1.3), yG = y + rise(p.sec(T3)); while (yG > y0 - 10) { T3 += .5; yG = y + rise(p.sec(T3)); } const xL = p.X(b + T3);
    p.y = y0; const free = p.X(b) - lip; if (free > 900) { const ra = lip + 560, rb = Math.min(ra + 330, p.X(b) - 60); p.rails.push({k: 'rail', pts: [[ra, y0 + 44], [rb, y0 + 44]], base: y0, low: 1}); p.mark('flat', ra - 190, y0, 0, (ra - 190 - X0) / p.bu, {low: 1}); }
    const sw = Math.min(420, xL - 150 - p.X(b) + 60), sx = xL - 130 - sw; p.to(sx); p.parts.push({k: 'hill', x0: sx, x1: sx + sw, y: y0}); p.slope(sw, yG - y0); p.to(xL + 40);
    for (const q of plats) p.plats.push(Object.assign(q, {id: p.plats.length, base: y0})); p.forks.push({x0: lip - 40, x1: xL}); p.b = b + T3; }
};

/* ---------- the day's tune ---------- */
const MODES = [
  {s: [0, 3, 5, 7, 10], c: [[0, 'm'], [8, 'M'], [3, 'M'], [10, 'M']]}, {s: [0, 3, 5, 7, 10], c: [[0, 'm'], [10, 'M'], [8, 'M'], [10, 'M']]}, {s: [0, 3, 5, 7, 10], c: [[0, 'm'], [3, 'M'], [10, 'M'], [5, 'm']]},
  {s: [0, 2, 4, 7, 9], c: [[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M']]}, {s: [0, 2, 4, 7, 9], c: [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M']]}, {s: [0, 2, 4, 7, 9], c: [[9, 'm'], [5, 'M'], [0, 'M'], [7, 'M']]}
];
const RHYTHM = [[0, 3, 6, 10, 12], [0, 2, 6, 8, 11, 14], [0, 4, 6, 10, 12, 14], [0, 3, 8, 11, 14], [0, 3, 6, 8, 12], [0, 2, 4, 8, 10, 14], [0, 6, 8, 11, 14]];
function tune(r, bars) {
  const mode = MODES[Math.floor(r() * MODES.length)], root = 45 + Math.floor(r() * 8), deg = i => mode.s[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5), notes = [];
  const chordAt = b => mode.c[b % 4], tones = c => [c[0], c[0] + (c[1] === 'm' ? 3 : 4), c[0] + 7].map(v => v % 12);
  const motif = () => { const a = RHYTHM[Math.floor(r() * RHYTHM.length)]; return {a, c: a.map(() => [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)])}; };
  const A = motif(), B = motif(), C = motif(), D = motif(), form = [A, B, A, null, A, B, A, null, C, D, C, null, A, B, A, null];
  let i = 5 + Math.floor(r() * 3); const home = i;
  for (let bar = 0; bar < bars; bar++) { const c = chordAt(bar), T = tones(c), m = form[bar % 16], hi = bar % 16 > 7 && bar % 16 < 12 ? 2 : 0; if (bar % 2 === 0) i = home + hi;
    const at = m ? m.a : [0, 4, 8], st = m ? m.c : [1, -1, 0];
    at.forEach((q, k) => { i = lim(i + st[k], 2, 12); let j = i; if (q % 8 === 0 || k === at.length - 1) for (const d of [0, -1, 1, -2, 2]) if (T.includes(deg(i + d) % 12)) { j = i + d; break; } i = j; notes.push({b: bar * 4 + q / 4 - 1, d: deg(j)}); }); }
  return {root, chords: mode.c, scale: mode.s, notes};
}

function buildDay(day) {
  const n = dayNumber(day), r = rng(hash('sesh2:' + day));
  /* Focus and theme walk through shuffled decks, so neighbours never repeat. */
  const deck = (list, salt, d) => { const q = rng(hash(salt + d)), a = list.slice(0, -1); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(q() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } a.splice(1 + Math.floor(q() * (a.length - 1)), 0, list[list.length - 1]); return a; };
  const pick = (list, salt) => { const L = list.length, d = Math.floor(n / L), a = deck(list, salt, d), b = deck(list, salt, d - 1); if (a[0] === b[L - 1]) [a[0], a[1]] = [a[1], a[0]]; return a[n % L]; };
  const focus = pick(FOCUS, 'focus');
  let theme = pick(THEMES, 'theme');
  if (/-12-2[45]$/.test(day)) theme = 'snow';
  const p = new Park(BEAT[theme]), names = Object.keys(focus.w), seen = {}; let last = '', prev = '', c = 0, roofs = 0;
  p.to(p.X(1.4)); p.b = 1.7;
  while (p.sec(p.b) < 24.5) {
    const w = names.map(k => k === last || (k === 'roof' && (roofs > 1 || c < 4)) ? 0 : focus.w[k] / (1 + (seen[k] || 0) * .5) * (k === prev ? .4 : 1));
    let t = r() * w.reduce((a, b) => a + b, 0), k = names[0];
    for (let i = 0; i < names.length; i++) { t -= w[i]; if (t <= 0 && w[i] > 0) { k = names[i]; break; } }
    if (c === 0) launch(p, r, 3, p.beats(r, .95, 1.14), 0, 'flat');       /* always open with something friendly */
    else if (c === 1) { k = 'rail'; PIECES.rail(p, r); }
    else { if (!roofs && p.sec(p.b) > 13) k = 'roof'; if (k === 'roof') roofs++; PIECES[k](p, r); }
    seen[k] = (seen[k] || 0) + 1; prev = last; last = k; c++;
  }
  closer(p, p.beats(r, 1.85, 2.1)); return pack(p, {day, n, theme, focus: focus.id});
}
/* The closer: a long roll-in, one huge ramp, and a crowd at the bottom. T = beats in the air */
function closer(p, T) {
  const bl = Math.ceil(p.b + 4), t = p.sec(T), s = 1.12, w = 270, h = w * s / 2; p.to(p.x + 20); const x0 = p.x, len = p.X(bl) - w - 40 - x0, top = p.y; p.slope(len, -len * .42); p.to(p.X(bl) - w); const y0 = p.y, xr = p.x; p.up(w, h); const lip = p.x, v = POP + s * VX, yL = y0 + h + v * t - G / 2 * t * t, xL = p.X(bl + T), back = 300, m = .62;
  p.mark('lip', lip, y0 + h, s, bl, {mega: 1}); p.parts.push({k: 'mega', x0: xr, x1: lip, y: y0, h, rollin: x0, top}); p.y = y0; p.pit(xL - back, yL + m * back); p.y = yL + m * back; p.parts.push({k: 'lander', x0: p.x, x1: p.x + back + 200, y: yL - m * 100, h: m * back}); p.line(back, m); p.ease(200, m); p.b = bl + T; p.mega = {x0: lip, x1: xL, b0: bl, b1: bl + T};
}
/* a laid route, ready to ride: a finish line, and a tune to pick up along the way */
function pack(p, o) {
  const finish = p.X(p.b + 3.5); p.to(finish + 1500);
  const tr = {...o, len: finish, beat: p.B, bu: p.bu, mega: p.mega, ticks: Math.floor((finish - X0) / (VX * DT)),
    h: Float64Array.from(p.h), s: Float64Array.from(p.s), f: Uint8Array.from(p.f), safe: Float64Array.from(p.safe),
    rails: p.rails.map(q => ({...q, x0: q.pts[0][0], x1: q.pts[q.pts.length - 1][0]})), plats: p.plats, obs: p.obs, marks: p.marks.sort((a, b) => a.x - b.x), forks: p.forks, parts: p.parts, notes: []};
  /* Put the tune on the path of a perfect run, and on the low road where the route splits. */
  tr.song = tune(rng(hash('tune:' + tr.day)), Math.ceil((p.b + 1) / 4) + 1);
  const hi = trace(tr, 0), lo = p.forks.length ? trace(tr, 1) : null;
  for (const q of tr.song.notes) { const mega = q.b >= p.mega.b0 && q.b <= p.mega.b1; if (q.b < 2 || q.b > p.b + 2.5 || mega) continue; const tick = Math.round(q.b * p.B), x = X0 + tick * VX * DT, a = hi.y[tick]; if (a === undefined) continue; const fork = lo && p.forks.some(f => x > f.x0 && x < f.x1) && Math.abs(lo.y[tick] - a) > 90; tr.notes.push({x, y: a + 54, d: q.d, b: q.b, hi: !!fork}); if (fork) tr.notes.push({x, y: lo.y[tick] + 54, d: q.d - 12, b: q.b, hi: false}); }
  for (let i = 0, N = Math.round((p.mega.b1 - p.mega.b0) * 2) - 1, home = 5; i < N; i++) { const b = p.mega.b0 + .5 + i / 2, tick = Math.round(b * p.B); tr.notes.push({x: X0 + tick * VX * DT, y: hi.y[tick] + 54, d: tr.song.scale[(home + i) % 5] + 12 * Math.floor((home + i) / 5), b, hi: false, mega: true}); }
  tr.notes.sort((a, b) => a.x - b.x); tr.tuneMax = tr.notes.length;
  tr.gold = trace(tr, 0).sim; return tr;
}
/* The practice park. Always the same one, only the scenery follows the day. steps: what the lesson goes through. n is the number on it,
   k what it's about, m the arrows it uses, x0 where it starts, and where a slip takes you back to */
function practice(theme) {
  const p = new Park(BEAT[theme]), flat = () => .99, steps = [], half = t => Math.max(1, Math.round(t * HZ / p.B * 2) / 2), next = t => Math.ceil(p.b + half(t) - .01);
  const step = (n, k, lay) => { const x0 = p.x, i = p.marks.length; lay(); steps.push({n, k, x0, x1: p.x, m: p.marks.slice(i)}); };
  const ramp = (lead, air, table) => launch(p, flat, next(lead), half(air), table ? 50 : 0, table ? 'table' : 'flat');
  p.to(p.X(1.4)); p.b = 1.7;
  step(1, 'jump', () => { const b = next(2), x = p.X(b); p.to(x); p.mark('flat', x, p.y, 0, b); p.obs.push({x0: x + 142, x1: x + 170, y: p.y, h: 34, v: 0}); p.b = b + .75 * HZ / p.B; p.to(p.X(p.b) + 40); });
  step(2, 'trick', () => ramp(1.9, 1.15));
  step(2, 'other', () => ramp(2, 1.35, 1));
  step(3, 'hold', () => { ramp(1.9, 1.15); ramp(1.4, 1.2); });
  step(4, 'rail', () => { const b = next(2.8), y = p.y, a = p.X(b + 1.25), L = half(1.3), e = p.X(b + 1.25 + L), hr = rise(p.sec(1.25)); p.to(p.X(b)); p.mark('flat', p.X(b), y, 0, b); p.rails.push({k: 'rail', pts: [[a - 64, y + hr - 6], [e, y + 44]], base: y}); p.b = b + 1.75 + L; p.to(p.X(p.b) + 30); });
  step(5, 'solo', () => { ramp(2.4, 1.2); ramp(1.3, 1.35, 1); ramp(1.3, 1.2); });
  step(6, 'big', () => { p.b += half(.6); closer(p, half(1.95)); p.to(p.x + 20); });
  const tr = pack(p, {day: 'practice', n: 1, theme, focus: ''}); tr.steps = steps;
  /* picking things up on the ground keeps a combo alive by itself, which would spoil the lesson about holding on. So they are only in the air here, along the way a good jump goes */
  tr.notes = tr.notes.filter(q => q.y - 54 > ground(tr, q.x) + 14); tr.tuneMax = tr.notes.length; return tr;
}
/* a run that hits every mark dead on (low = 1 misses the jump up to the roof) */
function trace(tr, low) { const s = new Sim(tr), y = []; let i = 0, g = 0; while (!s.done && g++ < 9000) { while (i < tr.marks.length && tr.marks[i].x < s.x - 30) i++; for (let j = i; j < tr.marks.length && tr.marks[j].x - s.x < 80; j++) { const m = tr.marks[j], at = low && m.fork ? m.x - 58 : m.x - 4; if (m.low && !low) continue; if ((s.mode === 'ground' || s.mode === 'rail') && Math.abs(m.y - s.y) < 60 && s.x >= at && s.x < at + 6) { s.input('P'); s.input('p'); } } y[s.n] = s.y; s.step(); s.ev.length = 0; } return {sim: s, y}; }

function ground(tr, x) { const i = x / CELL, a = Math.floor(i), h = tr.h, n = h.length - 1; if (a < 0) return h[0]; if (a >= n) return h[n]; const d = h[a + 1] - h[a]; return d > 7 || d < -7 ? h[a] : h[a] + d * (i - a); }
function cell(tr, arr, x) { const a = Math.floor(x / CELL); return arr[a < 0 ? 0 : a >= arr.length ? arr.length - 1 : a]; }
function railY(q, x) { const p = q.pts; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const a = p[i - 1], b = p[i], t = (x - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t; } return p[p.length - 1][1]; }
function railSlope(q, x) { const p = q.pts; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0]); return 0; }

/* ---------- one run ---------- */
class Sim {
  constructor(track) {
    this.tr = track; this.n = 0; this.x = X0; this.y = ground(track, X0); this.vy = 0; this.mode = 'ground'; this.plat = null;
    this.score = 0; this.combo = null; this.trick = null; this.queue = []; this.log = [];
    this.airFrom = -99; this.popped = false; this.buf = -99; this.next = null; this.win = 0; this.bailT = 0; this.safeT = 0;
    this.manual = 0; this.man = false; this.hold = false; this.down = false; this.upHeld = false; this.rail = null; this.railT = 0; this.grind = '-'; this.swapAt = 0;
    this.doneAt = -99; this.doneP = 0; this.ev = []; this.combos = []; this.lost = []; this.bails = 0; this.landed = {}; this.done = false; this.prevSlope = 0;
    this.fresh = true; this.ni = 0; this.got = 0; this.perfects = 0; this.airs = []; this.used = 0; this.lastMark = null;
  }
  input(c) { if (!this.done) { this.queue.push(c); this.log.push(this.n, c); } }
  emit(k, o) { this.ev.push(Object.assign({k, x: this.x, y: this.y}, o)); }
  add(id, name, p, m, flat) {
    if (!this.combo) this.combo = {p: 0, m: 0, used: {}, list: [], x0: this.x};
    const c = this.combo, u = flat ? 0 : c.used[id] || 0; if (!flat) c.used[id] = u + 1;
    const f = this.tr.focus, star = f === id || (f === 'grind' && id[0] === 'g') || (f === 'manual' && id === 'manual');
    p = Math.round(p * (u === 0 ? 1 : u === 1 ? .5 : .25) * (star ? 3 : 1)); if (u) m = 0;
    c.p += p; c.m += m; if (!flat) c.list.push(name); this.win = COMBO_TICKS;
    this.emit('trick', {id, name, p, m, stale: u > 0, star, flat: !!flat}); return p;
  }
  trickle(id, p) { const f = this.tr.focus; if (this.combo) this.combo.p += p * (f === id ? 3 : 1); }
  bank() { const c = this.combo; if (!c) return; const v = Math.round(c.p) * Math.max(1, c.m); this.score += v; if (v) { this.combos.push({x0: c.x0, x1: this.x, v, p: Math.round(c.p), m: c.m, list: c.list}); this.emit('bank', {v, m: c.m, count: c.list.length}); } this.combo = null; }
  bail(why, what) {
    const c = this.combo, v = c ? Math.round(c.p) * Math.max(1, c.m) : 0; if (c) this.emit('lost', {v}); this.lost.push({x: this.x, x0: c ? c.x0 : this.x, v, why, what: what || '', p: c ? Math.round(c.p) : 0, m: c ? c.m : 0});
    this.combo = null; this.trick = null; this.next = null; this.man = false; this.rail = null; this.plat = null; this.mode = 'bail'; this.bailT = BAIL; this.vy = lim(this.vy * .1, 0, 60) + 190; this.bails++; this.emit('bail', {why, what});
  }
  floor(x) { return this.plat ? this.plat.y : ground(this.tr, x); }
  slope() { return this.plat ? 0 : cell(this.tr, this.tr.s, this.x); }
  /* ticks until touchdown, up to max */
  landIn(max) { let x = this.x, y = this.y, v = this.vy; for (let i = 1; i <= max; i++) { v -= G * DT; const py = y; y += v * DT; x += VX * DT; if (y <= ground(this.tr, x)) { this.landY = y; return i; } if (v < 0 && (this.hitRail(x, py, y) || this.hitPlat(x, py, y))) { this.landY = y; return i; } } this.landY = y; return max + 1; }
  hitRail(x, py, y) { for (const q of this.tr.rails) { if (x < q.x0 || x > q.x1) continue; const r = railY(q, x); if (py >= r - 5 && y <= r) return q; } return null; }
  hitPlat(x, py, y) { for (const q of this.tr.plats) if (x >= q.x0 && x <= q.x1 && py >= q.y - 6 && y <= q.y) return q; return null; }
  pop() {
    let v = POP, s = 0, hit = null; if (this.mode !== 'rail') s = this.mode === 'air' ? this.prevSlope : this.slope();
    for (const m of this.tr.marks) { const d = m.x - this.x; if (d < 27 && d > -19 && Math.abs(m.y - this.y) < 38 && m !== this.lastMark) { hit = m; break; } }
    if (hit) { s = Math.max(s, hit.s); this.lastMark = hit; this.perfects++; } if (s > 0) v += s * VX;
    this.vy = v; this.mode = 'air'; this.popped = true; this.rail = null; this.plat = null; this.man = false; this.buf = -99; this.airFrom = this.n; this.used = 0; this.prevSlope = 0; this.emit('pop', {perfect: !!hit, big: s > .3, mega: !!(hit && hit.mega), fork: !!(hit && hit.fork)}); if (hit) this.add('perfect', 'Perfect', 50, 0, true);
  }
  /* Is there air enough left? A trick you have only just thought of never costs you a fall: if it can't come round in time it doesn't start.
     Adding a flick to one that is already turning is a dare. You get it if it's close, and close isn't always enough. */
  room(d, done, share) { const T = TRICKS[d], n = T.grab ? 29 : Math.ceil(T.t * share - done); return n <= 1 || this.landIn(n - 1) >= n; }
  start(d) { const t = TRICKS[d]; if (!t) return; if (!this.room(d, 0, LANDED)) return this.emit('late', {id: d}); this.trick = {id: d, t: 0, dur: t.t, at: this.n, held: d === 'U' && this.upHeld, tail: 0}; this.emit('start', {id: d}); }
  dir(d) {
    if (this.mode === 'air') {
      const t = this.trick;
      if (t) { const up = t.id + d; if (TRICKS[up] && this.n - t.at <= UPGRADE && this.room(up, t.t, DARE)) { t.id = up; t.dur = TRICKS[up].t; t.at = this.n; t.held = false; this.emit('start', {id: up, up: true}); } else this.next = {d, n: this.n}; return; }
      this.start(d);
    } else if (this.mode === 'rail') {
      if (this.n - this.swapAt >= 16 && this.grind !== d && !(this.combo && this.combo.used['g' + d])) { this.grind = d; this.swapAt = this.n; this.add('g' + d, GRINDS[d], 80, 1); }
    } else if (this.mode === 'ground' && d === 'D' && !this.man) this.startManual();
    else if (this.mode === 'ground' && d === 'U') { this.upHeld = false; this.pop(); }
  }
  startManual() { this.man = true; this.manual = 0; if (this.fresh) { this.fresh = false; this.add('manual', 'Manual', 60, 1); } else if (this.combo) this.win = COMBO_TICKS; }
  finishTrick(half) {
    const t = this.trick, T = TRICKS[t.id]; let p = T.p; if (T.grab) p += Math.max(0, t.t - 12) * 5;
    this.trick = null; this.doneAt = this.n; this.used += t.t; this.doneP = this.add(t.id, T.n, half ? p / 2 : p, T.m); this.landed[t.id] = (this.landed[t.id] || 0) + 1;
    if (this.next && this.n - this.next.n < 26 && this.mode === 'air') { const d = this.next.d; this.next = null; if (d !== 'U' || this.upHeld) this.start(d); }
  }
  touch(onRail, onPlat) {
    const t = this.trick, fall = this.vy;
    if (t) { const T = TRICKS[t.id];
      if (T.grab) { if (t.held || t.tail < 8) return this.bail('grab', T.n); this.finishTrick(); }
      else if (t.t / t.dur >= LANDED) { this.finishTrick(true); this.emit('sketchy'); }
      else return this.bail('trick', T.n);
    } else if (this.n - this.doneAt <= 14 && this.combo) { const b = Math.round(this.doneP / 2); this.combo.p += b; this.emit('clutch', {p: b}); }
    if (this.popped) this.airs.push({x: this.x, t: this.n - this.airFrom, used: this.used});
    this.next = null; this.vy = 0; this.popped = false; this.fresh = true;
    if (onRail) { this.mode = 'rail'; this.rail = onRail; this.railT = 0; this.grind = '-'; this.swapAt = this.n; this.y = railY(onRail, this.x); this.add('g-', GRINDS['-'], 80, 1); this.emit('grind'); }
    else { this.mode = 'ground'; this.plat = onPlat || null; if (onPlat) { this.y = onPlat.y; this.add('h' + onPlat.id, 'High line', 400, 1); } this.win = this.combo ? COMBO_TICKS : 0; this.emit('land', {v: -fall, roof: !!onPlat}); if (this.hold || this.down) this.startManual(); }
    if (!this.hold && this.n - this.buf <= BUFFER) this.pop();        /* tapped a moment early: jump. Still holding: that's a manual */
  }
  step() {
    if (this.done) return;
    for (const c of this.queue) {
      if (c === 'P') { this.hold = true; if (this.mode === 'ground' || this.mode === 'rail' || (this.mode === 'air' && !this.popped && this.n - this.airFrom <= COYOTE)) this.pop(); else this.buf = this.n; }
      else if (c === 'p') { this.hold = false; if (!this.down) this.man = false; if (this.mode === 'ground' && this.n - this.buf <= BUFFER + 4) this.pop(); }
      else if (c === '<') { this.upHeld = false; if (this.trick) this.trick.held = false; }
      else if (c === '>') { this.down = false; if (!this.hold) this.man = false; }
      else { if (c === 'U') this.upHeld = true; if (c === 'D') this.down = true; this.dir(c); }
    }
    this.queue.length = 0; this.n++;
    const tr = this.tr, px = this.x; this.x = X0 + this.n * VX * DT; const x = this.x;
    if (this.safeT) this.safeT--;
    if (this.mode === 'bail') { const g = cell(tr, tr.safe, x); this.vy -= G * DT; this.y += this.vy * DT; if (this.y < g) { this.y = g; this.vy = this.vy < -160 ? -this.vy * .3 : 0; } if (--this.bailT <= 0 && this.y < g + 6) { this.mode = 'ground'; this.y = g; this.vy = 0; this.safeT = SAFE; this.popped = false; this.win = 0; this.down = this.hold = false; this.emit('up'); } }
    else if (this.mode === 'ground') {
      if (this.plat) { if (x > this.plat.x1) { this.plat = null; this.mode = 'air'; this.airFrom = this.n; this.popped = false; this.prevSlope = 0; this.vy = 0; this.man = false; } }
      else {
        const g = this.safeT ? cell(tr, tr.safe, x) : ground(tr, x), s = cell(tr, tr.s, x), ps = cell(tr, tr.s, px), d = g - this.y;
        if (d > 14 && !this.safeT) this.bail('wall');
        else if (!this.safeT && (d < -12 || (ps > .25 && s < ps - .3))) { this.mode = 'air'; this.airFrom = this.n; this.popped = false; this.prevSlope = ps; this.vy = Math.max(0, ps) * VX; this.y += this.vy * DT; this.man = false; }
        else this.y = g;
      }
      if (this.mode === 'ground') { if (this.man) { this.trickle('manual', 2); this.win = COMBO_TICKS; if (++this.manual > MANUAL_MAX) this.man = false; } else if (this.combo && --this.win <= 0) this.bank(); }
    } else if (this.mode === 'rail') {
      if (x > this.rail.x1) { this.mode = 'air'; this.airFrom = this.n; this.popped = false; this.vy = Math.min(0, railSlope(this.rail, this.rail.x1) * VX * .5); this.prevSlope = 0; this.rail = null; }
      else { this.y = railY(this.rail, x); this.railT++; this.trickle('grind', 4); }
    } else {
      this.vy -= G * DT; const py = this.y; this.y += this.vy * DT; const t = this.trick;
      if (t) { t.t++; if (TRICKS[t.id].grab) { if (!t.held && t.t >= t.dur - 8 && ++t.tail >= 10) this.finishTrick(); } else if (t.t >= t.dur) this.finishTrick(); }
      const q = this.vy < 0 ? this.hitRail(x, py, this.y) : null, w = !q && this.vy < 0 ? this.hitPlat(x, py, this.y) : null, g = ground(tr, x);
      if (q) this.touch(q); else if (w) this.touch(null, w);
      else if (this.y <= g) {
        const deep = g - this.y, f = cell(tr, tr.f, x);
        if (deep > 15 - this.vy * DT * 1.25) this.bail('wall'); else { this.y = g; if (f === 2) this.bail('stairs'); else this.touch(null); }
      } else if (cell(tr, tr.f, x) === 1 && this.y < cell(tr, tr.safe, x) - 30) this.bail('gap');
    }
    if (this.mode !== 'bail' && !this.safeT) for (const o of tr.obs) if (x > o.x0 - 8 && x < o.x1 + 8 && this.y < o.y + o.h - 5) { this.emit('smash', {o}); this.bail('hit'); break; }
    while (this.ni < tr.notes.length && tr.notes[this.ni].x <= x) { const q = tr.notes[this.ni++]; if (this.mode !== 'bail' && q.y > this.y - 34 && q.y < this.y + 160) { this.got++; if (this.combo) { this.combo.p += 20; if (this.mode === 'ground') this.win = Math.max(this.win, COMBO_TICKS); } else this.score += 20; this.emit('note', {q}); } }
    if (x >= tr.len) { this.trick = null; this.bank(); this.done = true; this.emit('finish'); }
  }
}
const CODE = 'PpLRUD<>';
function encode(log) { let s = '', p = 0; for (let i = 0; i < log.length; i += 2) { s += (log[i] - p).toString(36) + (log[i + 1] === 'p' ? 'Q' : log[i + 1]); p = log[i]; } return s; }
function decode(str) { const out = [], re = /([0-9a-z]+)([PQLRUD<>])/g; let m, t = 0; while ((m = re.exec(str)) && out.length < 8000) { t += parseInt(m[1], 36); out.push(t, m[2] === 'Q' ? 'p' : m[2]); } return out; }
/* Plays a saved run back. */
class Replay { constructor(track, str) { this.sim = new Sim(track); this.log = decode(str); this.i = 0; } step() { const s = this.sim, l = this.log; while (this.i < l.length && l[this.i] <= s.n) { s.input(l[this.i + 1]); this.i += 2; } s.step(); } }
function verify(track, str) { const r = new Replay(track, str); let g = 0; while (!r.sim.done && g++ < 9000) { r.step(); r.sim.ev.length = 0; } return r.sim; }

/* ---------- a rider made of rules: the medal ghosts ---------- */
const ORDER = Object.keys(TRICKS).sort((a, b) => TRICKS[b].p - TRICKS[a].p);
/* skill 0 to 1: timing, how long a trick it dares, how often it holds on to a combo */
function bot(track, seed, skill) {
  const r = rng(seed), s = new Sim(track), M = track.marks, spread = (1 - skill) * 46, margin = Math.round(30 - skill * 24), longest = 44 + skill * 122; let plan = null, g = 0, aim = null, off = 0, swap = 0;
  const noise = () => (r() + r() + r() - 1.5) * spread;
  while (!s.done && g++ < 9000) {
    const roll = s.mode === 'ground' || s.mode === 'rail';
    if (roll) {
      plan = null; const m = M.find(q => q.x > s.x - 22 && Math.abs(q.y - s.y) < (q.k === 'lip' ? 190 : 60) && !(q.low && s.y > q.y + 80)); if (m !== aim) { aim = m; off = noise() - 3; if (m && m.k !== 'lip' && off > 14) off = 4; }
      if (s.mode === 'rail') { if (skill > .35 && s.railT > 18 && s.railT % 22 === swap && r() < skill * .8) { const d = 'LRDU'[Math.floor(r() * 4)]; s.input(d); if (d === 'U') s.input('<'); if (d === 'D') s.input('>'); } if (s.railT === 1) swap = Math.floor(r() * 10); }
      if (m && s.x >= m.x + off) { if (s.hold) s.input('p'); s.input('P'); if (r() > skill * 1.15 - .15) s.input('p'); aim = null; }
      else if (s.hold && s.mode === 'ground' && !m) s.input('p');
    } else if (s.mode === 'air' && !s.trick && !plan) {
      const left = s.landIn(280) - 2, opts = ORDER.filter(k => { const T = TRICKS[k]; return T.t + margin < left && T.t <= longest && !(T.grab && left < 44); }), fresh = opts.filter(k => !(s.combo && s.combo.used[k])), from = fresh.length ? fresh : skill > .8 ? [] : opts;
      if (skill < .1 && s.used === 0 && g % 7 < 3) plan = {k: '', i: 0, n: s.n + 400}; else if (from.length && (s.vy > -200 || left > 45) && (s.used === 0 || r() < skill * .2)) { const star = from.indexOf(track.focus), k = star >= 0 && r() < .5 + skill * .4 ? from[star] : from[Math.floor(r() * r() * from.length)]; plan = {k, i: 0, n: s.n + 3, left: left + s.n}; }
    }
    if (plan && s.mode === 'air' && s.n >= plan.n + plan.i * 10 && plan.i < plan.k.length) { const c = plan.k[plan.i++]; s.input(c); if (c === 'D') s.input('>'); if (c === 'U' && plan.k !== 'U') s.input('<'); }
    if (plan && plan.k === 'U' && s.upHeld && s.n > plan.left - 20 - margin * .5) s.input('<');
    if (plan && !s.trick && plan.i >= plan.k.length && s.mode === 'air' && s.n > plan.n + plan.i * 10 + 4) plan = null;
    s.step(); s.ev.length = 0;
  }
  return s;
}
const API = {HZ, DT, VX, G, POP, X0, TRICKS, GRINDS, THEMES, FOCUS, BEAT, COMBO_TICKS, MANUAL_MAX, BAIL, Sim, Replay, buildDay, practice, ground, cell, railY, railSlope, encode, decode, verify, bot, trace, hash, rng, dayNumber};
if (typeof module !== 'undefined') module.exports = API; else root.SESH = API;
})(this);
