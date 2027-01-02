/* Sesh: everything in the park. World units, y down (callers pass -height). */
(function (root) {
'use strict';
const S = root.SESH, I = root.INKED, {INK, WHT, TAU, THEMES, nz, sk, curve, shape, box, oval, dot, rect, inside, tone, hatch, bone, skull, skullFront} = I;
let tick = 0;                                   /* changes about 8 times a second, so drawn lines breathe */
const setTick = t => { tick = t; };
const type = (c, txt, x, y, size, col, font, align, max) => { c.font = size + 'px ' + (font || '"Sedgwick Ave Display",cursive'); c.textAlign = align || 'center'; c.fillStyle = col; if (max) c.fillText(txt, x, y, max); else c.fillText(txt, x, y); c.textAlign = 'left'; };

/* ---------- the skater ---------- */
function ik(ax, ay, bx, by, l1, l2, bend) { let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || .01; const m = l1 + l2 - .1; if (d > m) { bx = ax + dx / d * m; by = ay + dy / d * m; dx = bx - ax; dy = by - ay; d = m; } const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))), t = Math.atan2(dy, dx) + a * bend; return [[ax, ay], [ax + Math.cos(t) * l1, ay + Math.sin(t) * l1], [bx, by]]; }
const limb = (c, p, w, col, out) => { c.lineCap = c.lineJoin = 'round'; for (const [W, f] of [[w + 5.2, INK], [w, col]]) { if (W > w && out === 0) continue; c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.lineWidth = W; c.strokeStyle = f; c.stroke(); } };
function board(c, T, roll, yaw, pitch) {
  const cr = Math.cos(roll), sr = Math.sin(roll), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), TL = .36;
  const P = (x, y, z) => { const y1 = y * cr - z * sr, z1 = y * sr + z * cr, x2 = x * cp - z1 * sp, z2 = x * sp + z1 * cp; return [x2 * cy - y1 * sy, -(z2 * .94 + (x2 * sy + y1 * cy) * TL)]; };
  const xs = [-31, -26, -18, 18, 26, 31], zs = [8, 4.5, 0, 0, 4.5, 8], ws = [4, 7, 7.6, 7.6, 7, 4], top = cr * cp > -.02;
  const wheels = () => { for (const y of [5.5, -5.5]) for (const x of [-16, 16]) { const a = P(x, y, -7.5); dot(c, a[0], a[1], 5.4, INK); dot(c, a[0], a[1], 3.1, WHT); } };
  const deck = () => { const p = xs.map((x, i) => P(x, ws[i], zs[i])).concat(xs.map((x, i) => P(x, -ws[i], zs[i])).reverse()); c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 6.4; c.strokeStyle = INK; c.stroke(); c.lineWidth = 2.6; c.strokeStyle = top ? WHT : T.spot; c.stroke(); c.fillStyle = top ? INK : T.spot; c.fill(); if (!top) { const a = P(-11, 0, -.5), b = P(11, 0, -.5); c.lineWidth = 3.2; c.strokeStyle = T.on; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); } };
  if (top) { wheels(); deck(); } else { deck(); wheels(); }
}
/* what the skater can wear */
const TOPS = ['Hoodie', 'Black hoodie', 'White tee', 'Stripes', 'Checkers', 'Nothing'], HATS = ['Beanie', 'Backwards cap', 'Traffic cone', 'Mohawk wig', 'Bucket hat', 'Bald'];
function cloth(c, T, top, pts, seed) {
  const fill = top === 0 ? T.spot : top === 1 ? INK : WHT; shape(c, pts, fill, seed, {w: 2.8, amp: .5, off: top === 1 ? 0 : 1.2, line: INK});
  if (top === 3 || top === 4) { let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const p of pts) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); d = Math.min(d, p[1]); e = Math.max(e, p[1]); } inside(c, pts, () => { if (top === 3) for (let y = d + 5; y < e; y += 9) rect(c, a - 2, y, b - a + 4, 4.4, T.spot); else for (let y = d, j = 0; y < e; y += 6, j++) for (let x = a + (j % 2) * 6; x < b; x += 12) rect(c, x, y, 6, 6, INK); }); sk(c, pts, 2.8, INK, seed, .5, true); }
}
function hat(c, T, k, X, Y, r, a) {
  c.save(); c.translate(X, Y); c.rotate(a || 0); c.scale(r / 14, r / 14); if (k !== 3) c.translate(0, k === 0 ? -6 : -3.4); const s = {w: 2.7, amp: .3, off: .8};
  if (k === 0) { shape(c, curve([[-14.5, -5], [-13, -14], [-4, -21], [6, -20], [13, -12], [14.5, -5]], false, 3), T.spot, 4, s); shape(c, box(-16.5, -9, 32.5, 7), WHT, 5, s); dot(c, 1, -23, 6, INK); dot(c, 1, -23, 3.6, WHT); }
  else if (k === 1) { shape(c, curve([[-14, -4], [-13, -13], [-3, -19], [8, -17], [14, -8], [13.5, -5]], false, 3), INK, 4, s); shape(c, [[-13, -8], [-25, -4], [-24, .5], [-12, -2]], T.spot, 6, s); }
  else if (k === 2) { shape(c, [[-13, -8], [-3.5, -36], [3.5, -36], [14, -8]], '#ff6a1f', 4, s); shape(c, [[-9.5, -17], [-7, -24], [7, -24], [10, -17]], WHT, 5, {w: 0, off: 0}); shape(c, box(-18, -9, 37, 5), '#ff6a1f', 6, s); }
  else if (k === 3) { const p = []; for (let i = 0; i <= 5; i++) { const t = -2.75 + i * .42; p.push([Math.cos(t - .18) * 14, Math.sin(t - .18) * 14 - 2], [Math.cos(t) * 30, Math.sin(t) * 28 - 2]); } p.push([Math.cos(-.5) * 14, Math.sin(-.5) * 14 - 2]); shape(c, p, T.spot, 4, s); }
  else if (k === 4) { shape(c, curve([[-12, -6], [-10, -18], [9, -18], [12, -6]], false, 3), WHT, 4, s); shape(c, [[-12, -9], [12, -9], [20, -1], [-20, -1]], WHT, 5, s); rect(c, -11, -11, 22, 2.6, T.spot); }
  c.restore();
}
function flames(c, T, x, y, r, t) { for (const [k, f] of [[1, T.spot], [.62, WHT]]) { const p = [], n = 11; for (let i = 0; i <= n; i++) { const u = i / n, a = Math.PI * (.62 + u * 1.2), tip = i % 2, bulge = Math.sin(u * Math.PI), q = tip ? r * (1.15 + bulge * (.95 + .3 * nz(t * 11 + i * 17)) * k) : r * (.95 + bulge * .22 * k); p.push([x + Math.cos(a) * q - (tip ? r * .25 * bulge : 0), y + Math.sin(a) * q - (tip ? r * .35 * bulge : 0)]); } shape(c, p, f, (t * 8 | 0) + 2, {w: k === 1 ? 2.8 : 0, amp: .6, off: 0}); } }

/* p = {mode, trick, k(0-1), vy, tilt, t, crouch, man, wob, grind, fire, eyes, look, jaw, nod} */
function rider(c, T, R, p) {
  c.save(); c.rotate(p.tilt || 0); const W = Math.sin(p.t * 7) * .8, seed = tick % 3 * 40;
  let hx = -2, hy = -42 + W * .4, sx = 2, sy = -63 + W * .6, f1 = [-14, -9], f2 = [14, -9], a1 = [-17, -42], a2 = [20, -46], roll = 0, yaw = 0, pit = 0, by = 0, body = 0, spin = 1, ha = (p.nod || 0) * .16, hd = (p.nod || 0) * 2.4;
  const Q = p.trick ? S.TRICKS[p.trick] : null, k = p.k || 0, e = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k), arc = Math.sin(Math.min(1, k) * Math.PI);
  if (p.mode === 'air') { const u = Math.max(-1, Math.min(1, p.vy / 700)); hy = -36; sy = -57; a1 = [-27, -60 + u * 16]; a2 = [28, -58 + u * 14]; f1[1] -= 1; f2[1] -= 1; sx = 5; ha = -u * .2; }
  if (p.mode === 'rail') { const g = p.grind; hy = -36; sy = -56; a1 = [-29, -58 + W * 3]; a2 = [30, -60 - W * 3]; if (g === 'D') yaw = 1.25; if (g === 'L') { pit = .24; hx = -8; sx = -5; } if (g === 'R') { pit = -.24; hx = 6; sx = 11; } if (g === 'U') { pit = -.14; yaw = .35; } }
  if (p.man) { const w = p.wob; pit = .3 + Math.sin(p.t * 16) * .04 * (1 + w * 4); hx = -11; hy = -40; sx = -11 + Math.sin(p.t * 14) * 3 * w; sy = -61; a1 = [-37, -58 - Math.sin(p.t * 15) * 9 * w]; a2 = [18, -66 + Math.sin(p.t * 15) * 9 * w]; f2 = [11, -16]; f1 = [-14, -6]; }
  if (p.crouch) { hy += 14 * p.crouch; sy += 19 * p.crouch; sx += 5 * p.crouch; a1[1] += 14 * p.crouch; a2[1] += 12 * p.crouch; }
  if (Q) {
    roll = (Q.roll || 0) * TAU * e; yaw = (Q.yaw || 0) * TAU * e; pit = (Q.pitch || 0) * -TAU * e; body = (Q.body || 0) * -TAU * e; if (Q.spin) spin = Math.cos(e * TAU);
    if (Q.grab) { const q = Math.min(1, k * 1.6); hy += 7 * q; sy += 14 * q; sx += 6 * q; a2 = [12, -9]; a1 = [-32 * q - 8, -74]; f1[1] -= 5 * q; f2[1] -= 5 * q; by = -5 * q; pit = .14 * q; body = -.2 * q; }
    else if (!Q.body) { f1[1] -= 17 * arc; f2[1] -= 19 * arc; f1[0] -= 3 * arc; f2[0] += 3 * arc; hy -= 5 * arc; sy -= 3 * arc; by = 2 - 1 * arc; a1[1] -= 9 * arc; a2[1] -= 9 * arc; }
    else { hy += 8 * arc; sy += 12 * arc; f1[1] -= 6 * arc; f2[1] -= 6 * arc; by = -6 * arc; a1 = [-15, -34]; a2 = [17, -34]; }
  }
  if (body || spin !== 1) { c.translate(0, -34); c.rotate(body); c.scale(Math.abs(spin) < .18 ? .18 * Math.sign(spin || 1) : spin, 1); c.translate(0, 34); }
  c.save(); c.translate(0, by - 9); board(c, T, roll, yaw, pit); c.restore();
  const short = R.top === 1 ? T.spot : INK, leg = (f, o) => { const q = ik(hx + o, hy, f[0], f[1] - 5, 17.5, 18, -1); bone(c, q[1][0], q[1][1], f[0] - 1, f[1] - 6, 3.6, {out: 2.4}); limb(c, [q[0], [q[0][0] + (q[1][0] - q[0][0]) * .82, q[0][1] + (q[1][1] - q[0][1]) * .82]], 11, short, short === INK ? 0 : 1); if (short === INK) limb(c, [q[0], [q[0][0] + (q[1][0] - q[0][0]) * .82, q[0][1] + (q[1][1] - q[0][1]) * .82]], 14, INK, 0); shape(c, curve([[f[0] - 9, f[1] - 6], [f[0] + 1, f[1] - 9], [f[0] + 11, f[1] - 4], [f[0] + 11, f[1] + 1], [f[0] - 9, f[1] + 1]], true, 3), WHT, 8, {w: 2.6, amp: .3, off: 0}); };
  const bare = R.top === 5, sleeve = R.top === 0 ? T.spot : R.top === 1 ? INK : WHT, arm = (h, o) => { const q = ik(sx + o, sy + 4, h[0], h[1], 15, 15, o > 0 ? 1 : -1), m = q[1], g = q[2]; bone(c, m[0], m[1], g[0], g[1], 3.4, {out: 2.4}); if (bare) bone(c, q[0][0], q[0][1], m[0], m[1], 3.4, {out: 2.4}); else limb(c, [q[0], [q[0][0] + (m[0] - q[0][0]) * .95, q[0][1] + (m[1] - q[0][1]) * .95]], 8.6, sleeve); dot(c, g[0], g[1], 5.4, INK); dot(c, g[0], g[1], 3.2, WHT); };
  arm(a2, 5); leg(f2, 3); leg(f1, -3);
  if (bare) { bone(c, hx, hy + 1, sx, sy, 4, {out: 2.4}); for (let i = 0; i < 3; i++) { const t = .3 + i * .25, x = hx + (sx - hx) * t, y = hy + (sy - hy) * t; c.lineCap = 'round'; for (const [w, f] of [[7.4, INK], [3, WHT]]) { c.beginPath(); c.moveTo(x - 8 - i, y - 2); c.quadraticCurveTo(x + 1, y + 5, x + 10 + i, y - 3); c.lineWidth = w; c.strokeStyle = f; c.stroke(); } } }
  else cloth(c, T, R.top, curve([[hx - 11, hy + 4], [hx - 12, (hy + sy) / 2], [sx - 11, sy + 1], [sx - 3, sy - 6], [sx + 9, sy - 2], [hx + 14, (hy + sy) / 2], [hx + 12, hy + 4]], true, 3), 6 + seed);
  const X = sx + 5, Y = sy - 16 + hd; if (p.fire) flames(c, T, X, Y, 17, p.t); if (R.top < 2 && !bare) shape(c, curve([[X - 15, Y + 4], [X - 12, Y + 16], [X + 2, Y + 18], [X + 6, Y + 12]], false, 3), R.top ? INK : T.spot, 9, {w: 2.6, amp: .3, off: 0});
  skull(c, X, Y, 16.4, {a: ha, eyes: p.eyes || 'open', look: p.look, jaw: p.jaw || 0}); hat(c, T, R.hat, X, Y, 16.4, ha); arm(a1, -4); c.restore();
}
/* one loose piece of a skater who has come apart */
const PIECES = ['skull', 'top', 'arm', 'arm', 'leg', 'leg', 'shoe', 'shoe', 'board'];
function piece(c, T, R, k) { if (k === 'skull') { skull(c, 0, 0, 16.4, {eyes: 'x', jaw: .7}); hat(c, T, R.hat, 0, 0, 16.4, 0); } else if (k === 'top') { if (R.top === 5) { bone(c, 0, -11, 0, 11, 4); for (let i = -1; i < 2; i++) bone(c, -9, i * 7, 9, i * 7, 2.6); } else cloth(c, T, R.top, curve([[-12, 12], [-13, 0], [-11, -11], [0, -15], [11, -10], [13, 2], [12, 12]], true, 3), 6); } else if (k === 'shoe') shape(c, curve([[-9, -4], [1, -7], [11, -2], [11, 4], [-9, 4]], true, 3), WHT, 8, {off: 0, amp: .3}); else if (k === 'board') board(c, T, 0, 0, 0); else bone(c, -10, 0, 10, 0, k === 'arm' ? 3.6 : 4.4); }

/* ---------- the ground, and who lives in it ---------- */
let soil = null;
function terrain(c, tr, T, x0, x1, bottom) {
  const C = 2, h = tr.h, a = Math.max(0, Math.floor(x0 / C)), b = Math.min(h.length - 1, Math.ceil(x1 / C)), runs = []; let i = a; if (!soil) soil = c.createPattern(I.TONER, 'repeat');
  while (i < b) { if (tr.f[i] === 1) { i++; continue; } const s = i; while (i < b && tr.f[i] !== 1) i++; runs.push([s, i]); }
  const W = k => nz(k * .11) * 1.3, step = 4, path = (s, e) => { c.moveTo(s * C, -h[s] + W(s)); for (let k = s + 1; k <= e; k += step) { let jump = false; for (let q = Math.max(s + 1, k - step + 1); q <= k; q++) if (Math.abs(h[q] - h[q - 1]) > 5) jump = true; if (jump) for (let q = Math.max(s + 1, k - step + 1); q <= k; q++) { if (Math.abs(h[q] - h[q - 1]) > 5) c.lineTo(q * C, -h[q - 1] + W(q)); c.lineTo(q * C, -h[q] + W(q)); } else c.lineTo(k * C, -h[k] + W(k)); } if (tr.f[e] !== 1) c.lineTo(e * C, -h[e] + W(e)); };
  for (const [s, e] of runs) { c.beginPath(); path(s, e); c.lineTo(e * C, bottom); c.lineTo(s * C, bottom); c.closePath(); c.fillStyle = soil; c.fill(); c.save(); c.clip(); c.beginPath(); path(s, e); c.lineJoin = 'round'; c.lineWidth = tr.theme === 'snow' ? 34 : 24; c.strokeStyle = WHT; c.stroke(); c.restore(); c.beginPath(); path(s, e); c.lineWidth = 4.4; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round'; c.stroke(); }
}
/* The dead under the park. They sleep until your combo is worth waking up for. */
function crowd(c, tr, T, x0, x1, bottom, beat, heat, sad) {
  const G = 156; for (let k = Math.floor(x0 / G) - 1; k <= x1 / G + 1; k++) for (let row = 0; row < 3; row++) {
    const H = (k * 73 + row * 191) & 1023, u = nz(H) * .5 + .5, v = nz(H + 77) * .5 + .5, x = k * G + (row % 2) * G / 2 + (u - .5) * 40; if (x < 20) continue; const gi = S.cell(tr, tr.safe, x), g = Math.min(gi, S.cell(tr, tr.safe, x + 34), S.cell(tr, tr.safe, x - 34)), y = -g + 96 + row * 122 + (v - .5) * 26; if (y > bottom - 10 || S.cell(tr, tr.f, x) === 1 || S.cell(tr, tr.f, x + 40) === 1 || S.cell(tr, tr.f, x - 40) === 1) continue;
    const kind = (H * 7) % 13, wake = heat * 1.25 > .12 + u * .72 + row * .06, up = wake && !sad ? Math.abs(Math.sin((beat + (H % 2) * .5) * Math.PI)) : 0; c.save(); c.translate(x, y - up * (8 + heat * 12)); c.lineCap = 'round'; if (kind < 4) c.scale(1.35, 1.35);
    if (kind === 0) { shape(c, box(-24, -14, 48, 28), null, H, {w: 2.4, line: WHT}); for (const q of [-12, 12]) { c.beginPath(); c.arc(q, 0, 7 + up * 2, 0, TAU); c.lineWidth = 2.4; c.strokeStyle = WHT; c.stroke(); dot(c, q, 0, 2.4, up > .5 ? T.spot : WHT); } sk(c, [[-10, -14], [-10, -21], [10, -21], [10, -14]], 2.4, WHT, H); }
    else if (kind === 1) { c.rotate((u - .5) * .8); bone(c, -13, 0, 13, 0, 4.4, {out: 0}); }
    else if (kind === 2) { const s = Math.sin(beat * Math.PI) * 4; sk(c, curve([[-24, s], [-12, -5 - s], [0, s], [12, -5 + s], [23, 2]], false, 4), 6, T.spot, H, 0); dot(c, 25, 1, 3.6, T.spot); dot(c, 26, 0, 1.2, INK); }
    else if (kind === 3) { shape(c, [[-13, 20], [-13, -8], [-6, -17], [6, -17], [13, -8], [13, 20]], null, H, {w: 2.4, line: WHT}); type(c, 'RIP', 0, 3, 13, WHT); }
    else {
      const s = 1.3 + v * .5, bob = wake ? 0 : Math.sin(beat * .7 + H) * 1.2; c.scale(s, s); c.lineWidth = 3.4; c.strokeStyle = WHT;
      if (wake) { const q = sad ? -1 : 1, A = up * 8, L = [[-9, 24], [-19, 15 - q * 3], [-20, sad ? 1 : -9 - A]], M = [[9, 24], [19, 15 - q * 3], [20, sad ? 1 : -9 - A * .7]]; for (const p of [L, M]) { c.beginPath(); c.moveTo(p[0][0], p[0][1]); c.lineTo(p[1][0], p[1][1]); c.lineTo(sad ? p[2][0] * .35 : p[2][0], p[2][1]); c.stroke(); dot(c, sad ? p[2][0] * .35 : p[2][0], p[2][1], 3.6, WHT); } }
      c.beginPath(); c.moveTo(0, 14); c.lineTo(0, 42); for (let i = 0; i < 3; i++) { c.moveTo(-9 + i, 21 + i * 7); c.quadraticCurveTo(0, 26 + i * 7, 9 - i, 21 + i * 7); } c.lineWidth = 2.6; c.stroke();
      skullFront(c, 0, bob, 13, {shut: !wake, jaw: wake ? (sad ? .9 : up * .9) : 0, a: wake ? Math.sin(beat * Math.PI + H) * .1 : (u - .5) * .5, look: wake ? [0, -1] : null});
      if (wake && (H & 3) === 1 && !sad) hat(c, T, H % 5, 0, 1, 12, 0); if (!wake && (H & 7) === 2) type(c, 'z', 17 + Math.sin(beat * .5) * 2, -12, 13, WHT, '"Covered By Your Grace",cursive');
    }
    c.restore();
  }
}

/* ---------- what you skate ---------- */
const STICK = ['skull', 'bolt', 'star', 'smile', 'txt'];
function sticker(c, T, x, y, k, s) { c.save(); c.translate(x, y); c.rotate(nz(k * 13) * .4); c.scale(s || 1, s || 1); const q = STICK[k % 5]; if (q === 'skull') { dot(c, 0, 0, 13, T.spot); skullFront(c, 0, 0, 9, {}); } else if (q === 'bolt') shape(c, [[-3, -14], [7, -14], [2, -3], [9, -3], [-5, 14], [-1, 1], [-8, 1]], T.spot, k, {w: 1.8, amp: .3}); else if (q === 'star') { const p = []; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - 1.57, r = i % 2 ? 6 : 13; p.push([Math.cos(a) * r, Math.sin(a) * r]); } shape(c, p, INK, k, {w: 0}); } else if (q === 'smile') { shape(c, oval(0, 0, 11, 11), T.spot, k, {w: 1.8}); dot(c, -4, -3, 1.6, INK); dot(c, 4, -3, 1.6, INK); c.beginPath(); c.arc(0, 1, 5.5, .2, Math.PI - .2); c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke(); } else { shape(c, box(-19, -8, 38, 16), INK, k, {w: 0}); type(c, 'SESH', 0, 5.5, 14, WHT); } c.restore(); }
const YELL = ['GOOD LUCK', 'YIKES', 'SEND IT', 'R.I.P.', 'SORRY MOM', 'OH NO', 'BYE'];
function parts(c, tr, T, x0, x1, beat, pits) {
  for (const p of tr.parts) {
    const end = p.x3 || p.x1; if ((p.k === 'pit') !== !!pits || end < x0 - 80 || p.x0 > x1 + 80) continue; const id = Math.round(p.x0) % 97;
    if (p.k === 'ramp' || p.k === 'mega' || p.k === 'table') {
      const top = []; for (let x = p.x0; x <= end; x += 10) top.push([x, -S.ground(tr, Math.min(x, end - 2.1))]); top.push([end, -S.ground(tr, end - 2.1)]); const base = -Math.min(p.y, p.y1 === undefined ? p.y : p.y1); const pts = top.concat([[end, Math.max(base, -p.y) + 2], [p.x0, -p.y + 2]]);
      shape(c, pts, WHT, id, {w: 3.4, amp: .8, off: 0}); inside(c, pts, () => { tone(c, p.x0, -p.y - p.h, end - p.x0, p.h + 6, T.t3, 7, .2, 2.5, true); if (p.k !== 'mega') for (let x = p.x0 + 50; x < end; x += 52) sk(c, [[x, -p.y], [x + 34, -p.y - p.h]], 2, INK, x, 1); });
      if (p.k === 'mega') { c.save(); c.translate(p.x1 - 112, -p.y - 14); c.rotate(-.12); type(c, YELL[tr.n % YELL.length], 0, 0, 40, INK, null, 'center', 190); c.restore(); sk(c, [[p.x1 - 200, -p.y - 4], [p.x1 - 30, -p.y - 24]], 4, T.spot, 3, 2); }
      else if (p.k === 'table') { c.save(); c.translate((p.x1 + p.x2) / 2 - 10, -p.y - p.h * .42); c.rotate(-.04); type(c, ['wet paint', 'no dads', 'skate or whatever', 'keep off (lol)', 'gary was here', 'free couch'][(id + tr.n) % 6], 0, 8, 31, INK, null, 'center', Math.max(90, p.x2 - p.x1 + 60)); c.restore(); }
      else if (p.h > 38) sticker(c, T, p.x1 - 24, -p.y - p.h * .42, id, .82);
      sk(c, top, 6.5, INK, id + 3, .6);
    } else if (p.k === 'stairs') { for (let i = 0; i < p.n; i++) { const X = p.x0 + i * p.sw, Y = -(p.y - p.sh * (i + 1)); rect(c, X + 1, Y - p.sh + 2, 5, p.sh - 3, T.t2); } }
    else if (p.k === 'pit') { const w = p.x1 - p.x0, y = -Math.min(p.y, p.y1), t0 = y + 4; rect(c, p.x0 - 4, t0, w + 8, y - t0 + 240, T.t1); for (let q = t0 + 26, i = 0; q < y + 60; q += 34, i++) sk(c, [[p.x0, q], [p.x0 + w * .4, q + nz(id + i) * 16], [p.x1, q + nz(id + i + 4) * 14]], 2.4, T.t3, id + i, 2.4); tone(c, p.x0, y + 10, w, 150, INK, 9, .3, 6.4); rect(c, p.x0 - 4, y + 158, w + 8, 900, INK); for (let i = 0, n = Math.floor(w / 42); i < n; i++) { const X = p.x0 + 24 + i * 42 + nz(id + i * 9) * 8, up = Math.sin(beat * Math.PI + i * 1.7) * 9, Y = y + 74 + (i % 2) * 20 - up, lean = nz(id + i * 5) * 9; bone(c, X, Y + 90, X + lean, Y + 8, 5); for (let f = -1; f < 3; f++) { const a = -1.57 + (f - .5) * .42 + nz(i + f) * .1, ex = X + lean + Math.cos(a) * 21, ey = Y + Math.sin(a) * 21; limb(c, [[X + lean + (f - .5) * 3.4, Y], [ex, ey]], 3.2, WHT); } dot(c, X + lean, Y + 1, 9, INK); dot(c, X + lean, Y + 1, 6.4, WHT); } }
    else if (p.k === 'block') { for (let i = 0, n = Math.floor((p.x1 - p.x0) / 150); i <= n; i++) if (i % 2 === id % 2) { c.save(); c.translate(p.x0 + 50 + i * 130, -p.y + 48); c.rotate(-.05); type(c, ['eat dirt', 'mind the gap', 'SESH', 'ouch', 'no dads'][(id + i) % 5], 0, 0, 24, WHT); c.restore(); } }
  }
}
/* raised roofs you can only reach with a clean jump */
const SHOP = {snow: 'HOT COCOA', boardwalk: 'COLD MILK', rooftops: 'NOODLES', desert: 'GAS', schoolyard: 'CAFETERIA', metro: 'KIOSK'};
function plats(c, tr, T, x0, x1) {
  for (const q of tr.plats) { if (q.x1 < x0 - 40 || q.x0 > x1 + 40) continue; const w = q.x1 - q.x0, y = -q.y, id = q.id * 31 + 7, n = Math.max(2, Math.round(w / 170));
    for (let i = 0; i <= n; i++) { const x = q.x0 + 16 + (w - 32) * i / n, b = -S.cell(tr, tr.safe, x); sk(c, [[x, y + 20], [x, b]], 7, INK, id + i, .8); if (i < n) { const x2 = q.x0 + 16 + (w - 32) * (i + 1) / n; sk(c, [[x, y + 34], [x2, y + 118]], 2.4, INK, id + i + 9, 1); sk(c, [[x2, y + 34], [x, y + 118]], 2.4, INK, id + i + 4, 1); } }
    const m = Math.round(w / 30); for (let i = 0; i < m; i++) { const a = q.x0 + w * i / m, b = q.x0 + w * (i + 1) / m, mid = (a + b) / 2; shape(c, [[a, y + 16], [b, y + 16], [b, y + 34], [mid, y + 46], [a, y + 34]], i % 2 ? T.spot : WHT, id + i, {w: 2.4, amp: .4, off: .8}); }
    shape(c, box(q.x0 - 3, y - 1, w + 6, 18), WHT, id, {w: 3.2, amp: .7, off: 0}); sk(c, [[q.x0 - 3, y], [q.x1 + 3, y]], 6, INK, id + 2, .5);
    if (w > 220) { c.save(); c.translate(q.x0 + w * .5, y + 84); c.rotate(-.03); shape(c, box(-74, -20, 148, 40), INK, id, {w: 0, off: 0, amp: 1.4}); type(c, SHOP[tr.theme], 0, 10, 28, WHT, null, 'center', 134); c.restore(); } }
}
function rails(c, tr, T, x0, x1, on) {
  for (const q of tr.rails) { if (q.x1 < x0 - 20 || q.x0 > x1 + 20) continue; const p = q.pts, id = Math.round(q.x0) % 89, gy = x => S.cell(tr, tr.safe, x), lit = on === q;
    if (q.k === 'ledge') { const h = p[0][1] - q.base, b = box(q.x0, -p[0][1], q.x1 - q.x0, h); shape(c, b, WHT, id, {w: 3.2, amp: .7, off: 0}); inside(c, b, () => { tone(c, q.x0, -p[0][1] + h * .4, q.x1 - q.x0, h * .6, T.t3, 7, .2, 2.6); }); for (let i = 0; i < 2; i++) if (h > 40) sticker(c, T, q.x0 + 50 + i * 120, -p[0][1] + h * .56, id + i, .8); }
    else if (q.k === 'bench') { for (let x = q.x0 + 20; x < q.x1 - 10; x += Math.max(70, (q.x1 - q.x0 - 40) / 2)) { sk(c, [[x, -p[0][1]], [x - 6, -q.base]], 6, INK, id, .6); sk(c, [[x + 10, -p[0][1]], [x + 16, -q.base]], 6, INK, id + 1, .6); } shape(c, box(q.x0, -p[0][1], q.x1 - q.x0, 13), T.spot, id, {w: 3, amp: .6}); }
    else { const n = Math.max(2, Math.round((q.x1 - q.x0) / 120)); for (let i = 0; i <= n; i++) { const x = q.x0 + 16 + (q.x1 - q.x0 - 32) * i / n; sk(c, [[x, -S.railY(q, x)], [x, -gy(x)]], 6, INK, id + i, .5); } }
    const l = p.map(a => [a[0], -a[1]]); sk(c, l, 11, INK, id, .5); if (q.k !== 'bench' || lit) sk(c, l, 5.4, lit ? T.spot : WHT, id, .5); }
}
/* the painted strip that says "jump here", and an arrow bouncing on the beat */
function marks(c, tr, T, x0, x1, beat, y) {
  const b = 1 - (beat - Math.floor(beat)); for (const m of tr.marks) { if (m.x < x0 - 60 || m.x > x1 + 60 || m.low) continue; if (m.k === 'rail') { dot(c, m.x + 2, -m.y, 8 + b * 2, INK); dot(c, m.x + 2, -m.y, 5 + b * 2, T.spot); continue; }
    const a = [m.x - 30, m.x - 1], h = x => m.s ? S.ground(tr, Math.min(x, m.x - 3)) : m.y, P = [[a[0], -h(a[0])], [a[0] + 15, -h(a[0] + 15)], [a[1], -h(a[1])]]; sk(c, P, 14, INK, 5, 0); sk(c, P, 9, T.spot, 5, 0);
    const Y = -m.y - 30 - b * b * 13 - (m.s ? 8 : 0), X = m.x - 13; if (m.x > y) shape(c, [[X - 11, Y - 15], [X + 11, Y - 15], [X, Y + 2]], T.spot, 3, {w: 3, amp: .4, off: 0}); }
}
/* things to jump over, two for each place and two that turn up everywhere */
const THINGS = {
  cone: (c, T, h) => { shape(c, [[-13, -4], [-4, -h], [4, -h], [13, -4]], '#ff6a1f', 1, {amp: .5}); shape(c, [[-10, -h * .35], [-8, -h * .56], [8, -h * .56], [10, -h * .35]], WHT, 2, {w: 0, off: 0}); shape(c, box(-18, -6, 36, 6), '#ff6a1f', 3, {amp: .4}); },
  bin: (c, T, h) => { shape(c, [[-12, 0], [-15, -h], [15, -h], [12, 0]], T.t3, 1); for (const x of [-7, 0, 7]) sk(c, [[x, -4], [x * 1.15, -h + 5]], 1.8, INK, x + 9, .4); shape(c, [[-17, -h], [-8, -h - 8], [9, -h - 7], [17, -h]], WHT, 2); shape(c, [[4, -h - 6], [7, -h - 20], [11, -h - 19], [10, -h - 6]], T.spot, 4); },
  dog: (c, T, h) => { const b = [[-17, -12], [-6, -17], [9, -15], [17, -8], [14, 0], [-17, 0]]; shape(c, curve(b, true, 3), WHT, 1, {off: 0}); shape(c, curve([[-26, -8], [-21, -17], [-12, -16], [-11, -4], [-22, -1]], true, 3), WHT, 2, {off: 0}); shape(c, curve([[-15, -17], [-10, -14], [-9, -3], [-14, -6]], true, 3), INK, 3, {off: 0}); sk(c, [[-22, -8], [-18, -8]], 1.8, INK, 4, 0); dot(c, -26, -7, 2.4, INK); type(c, 'z', -20, -h, 17, INK, '"Covered By Your Grace",cursive'); },
  snowman: (c, T, h) => { shape(c, oval(0, -h * .3, h * .42, h * .33), WHT, 1, {off: 0}); shape(c, oval(0, -h * .85, h * .3, h * .28), WHT, 2, {off: 0}); dot(c, 1, -h * .92, 1.8, INK); dot(c, 8, -h * .92, 1.8, INK); shape(c, [[4, -h * .84], [18, -h * .8], [4, -h * .75]], '#ff6a1f', 3, {w: 2, off: 0}); sk(c, [[-10, -h * .62], [10, -h * .62]], 5, T.spot, 4, .5); },
  gift: (c, T, h) => { shape(c, box(-17, -h, 34, h), T.spot, 1); rect(c, -4, -h, 8, h, WHT); sk(c, [[-4, 0], [-4, -h]], 1.6, INK, 3, .3); sk(c, [[4, 0], [4, -h]], 1.6, INK, 4, .3); shape(c, oval(-7, -h - 5, 7, 5), WHT, 5, {off: 0}); shape(c, oval(7, -h - 5, 7, 5), WHT, 6, {off: 0}); },
  ball: (c, T, h) => { shape(c, oval(0, -h * .5, h * .5, h * .5), WHT, 1, {off: 0}); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; shape(c, [[0, -h * .5], [Math.cos(a) * h * .47, -h * .5 + Math.sin(a) * h * .47], [Math.cos(a + .55) * h * .48, -h * .5 + Math.sin(a + .55) * h * .48], [Math.cos(a + 1.05) * h * .47, -h * .5 + Math.sin(a + 1.05) * h * .47]], i % 2 ? INK : T.spot, i, {w: 1.4, amp: .3}); } },
  milk: (c, T, h) => { shape(c, [[-13, 0], [-13, -h + 9], [-7, -h], [7, -h], [13, -h + 9], [13, 0]], WHT, 1, {off: 0}); rect(c, -11, -h * .55, 22, 11, T.spot); type(c, 'milk', 0, -h * .55 + 9.5, 12, T.on); },
  vent: (c, T, h) => { shape(c, box(-17, -h, 34, h), T.t2, 1); for (let i = 0; i < 3; i++) sk(c, [[-11, -h + 9 + i * 8], [11, -h + 9 + i * 8]], 2.6, INK, i, .4); shape(c, box(-20, -h - 5, 40, 7), WHT, 2, {off: 0}); },
  bird: (c, T, h) => { for (const [x, s] of [[-9, 1], [11, .85]]) { shape(c, curve([[x - 10 * s, -14 * s], [x + 2, -19 * s], [x + 10 * s, -13 * s], [x + 4, -5], [x - 5, -5]], true, 3), T.t3, 1); dot(c, x + 7 * s, -21 * s, 5.4 * s, INK); dot(c, x + 8.4 * s, -22 * s, 1.3, WHT); sk(c, [[x, -5], [x, 0]], 2, INK, 3, .2); } },
  cactus: (c, T, h) => { const l = (p, w) => { sk(c, p, w + 5, INK, 1, .4); sk(c, p, w, T.spot, 1, .4); }; l([[-11, -h * .42], [-11, -h * .68]], 7); l([[0, 0], [0, -h * 1.02]], 10); l([[-11, -h * .42], [0, -h * .36]], 7); l([[0, -h * .3], [11, -h * .34], [11, -h * .6]], 7); },
  cow: (c, T, h) => { shape(c, curve([[-9, -h * .8], [9, -h * .8], [8, -h * .45], [4, 0], [-4, 0], [-8, -h * .45]], true, 3), WHT, 1, {off: 0}); for (const s of [-1, 1]) { limb(c, [[s * 8, -h * .75], [s * 19, -h * .8], [s * 23, -h * 1.1]], 4, WHT); dot(c, s * 4.4, -h * .5, 2.7, INK); } },
  bag: (c, T, h) => { shape(c, curve([[-14, 0], [-15, -h * .7], [-7, -h], [7, -h], [15, -h * .7], [14, 0]], true, 3), T.spot, 1); shape(c, box(-9, -h * .5, 18, h * .4), WHT, 2, {w: 2, off: 0}); sk(c, [[-5, -h], [-3, -h - 7], [4, -h - 7], [5, -h]], 3, INK, 3, .3); },
  books: (c, T, h) => { let y = 0; [[36, T.spot], [30, WHT], [34, INK], [26, WHT]].forEach((q, i) => { shape(c, box(-q[0] / 2 + nz(i * 9) * 3, y - h / 4, q[0], h / 4), q[1], i, {w: 2.4, amp: .4, off: 0}); y -= h / 4; }); },
  sign: (c, T, h) => { shape(c, [[-15, 0], [-8, -h - 6], [8, -h - 6], [15, 0]], T.spot, 1); type(c, 'WET', 0, -h * .42, 14, INK); },
  case: (c, T, h) => { shape(c, box(-17, -h, 34, h - 3), WHT, 1, {off: 0}); sticker(c, T, -4, -h * .5, 3, .6); sticker(c, T, 8, -h * .4, 1, .55); sk(c, [[-7, -h], [-7, -h - 9], [7, -h - 9], [7, -h]], 3, INK, 3, .3); dot(c, -11, -2, 3, INK); dot(c, 11, -2, 3, INK); }
};
const HERE = {snow: ['snowman', 'gift', 'dog'], boardwalk: ['ball', 'milk', 'dog'], rooftops: ['vent', 'bird', 'cone'], desert: ['cactus', 'cow', 'bin'], schoolyard: ['bag', 'books', 'bin'], metro: ['sign', 'case', 'bird']};
function thing(c, o, tr, T, hit) { c.save(); c.translate((o.x0 + o.x1) / 2, -o.y); if (hit) { c.translate(hit * 300, -Math.sin(Math.min(1, hit) * Math.PI) * 130); c.rotate(hit * 9); } THINGS[HERE[tr.theme][o.v % 3]](c, T, o.h); c.restore(); }
/* a note of today's tune */
function note(c, T, x, y, s, a, hot) { c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); for (const [o, f] of [[2.6, INK], [0, hot ? T.spot : WHT]]) { c.fillStyle = c.strokeStyle = f; c.beginPath(); c.ellipse(-3, 8, 7.4 + o, 5.6 + o, -.35, 0, TAU); c.fill(); c.lineWidth = 3 + o * 2; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(3, 7); c.lineTo(3, -12); c.quadraticCurveTo(9, -9, 10, -1); c.stroke(); } c.restore(); }

/* ---------- the end ---------- */
const SIGNS = ['10', 'HI MOM', 'NICE', '?!', 'BONES', 'WOW', '9½', 'MARRY ME'];
function finish(c, tr, T, x0, x1, beat, cheer) {
  const a = tr.mega.x1 + 170, b = tr.len + 420; if (b < x0 || a > x1) return; const y = x => -S.cell(tr, tr.safe, x);
  for (let i = 0, x = a; x < b; x += 44, i++) { if (x < x0 - 60 || x > x1 + 60 || Math.abs(x - tr.len) < 40) continue; const up = Math.abs(Math.sin((beat + (i % 2) * .5) * Math.PI)) * (6 + cheer * 12), Y = y(x) - 46 - (i % 3) * 7 - up; limb(c, [[x - 9, Y + 22], [x - 18, Y + 6], [x - 17, Y - 14 - up]], 3.6, WHT); limb(c, [[x + 9, Y + 22], [x + 18, Y + 6], [x + 17, Y - 14 - up * .6]], 3.6, WHT); shape(c, [[x - 13, y(x)], [x - 12, Y + 20], [x - 6, Y + 13], [x + 6, Y + 13], [x + 12, Y + 20], [x + 13, y(x)]], i % 3 === 0 ? T.spot : i % 3 === 1 ? INK : WHT, i, {amp: .5}); dot(c, x, Y, 15.6, INK); skullFront(c, x, Y, 13.4, {jaw: .3 + up / 22, look: [-.6, -1]}); if (i % 4 === 1) hat(c, T, i % 5, x, Y + 1, 12.5, 0); if (i % 5 === 2) { sk(c, [[x + 17, Y - 12 - up * .6], [x + 17, Y - 46 - up * .6]], 4, INK, i, .4); c.save(); c.translate(x + 17, Y - 66 - up * .6); c.rotate(nz(i * 7) * .14); shape(c, box(-32, -20, 64, 38), WHT, i, {off: 0}); type(c, SIGNS[(i + tr.n) % SIGNS.length], 0, 7, 24, INK, null, 'center', 56); c.restore(); } }
  for (let x = a - 20; x < b; x += 62) { sk(c, [[x, y(x) - 26], [x, y(x)]], 5, INK, x, .4); } sk(c, [[a - 20, y(a) - 25], [b, y(b) - 25]], 7, INK, 2, 1); sk(c, [[a - 20, y(a) - 25], [b, y(b) - 25]], 2.6, WHT, 2, 1);
  const X = tr.len, Y = y(X); for (const s of [-86, 86]) { sk(c, [[X + s, Y], [X + s, Y - 252]], 9, INK, s + 90, .8); } const w = Math.sin(beat * Math.PI) * 4, cl = curve([[X - 92, Y - 250], [X - 30, Y - 240 + w], [X + 30, Y - 240 - w], [X + 92, Y - 250], [X + 90, Y - 178], [X + 30, Y - 168 - w], [X - 30, Y - 168 + w], [X - 90, Y - 178]], false, 4); shape(c, cl, WHT, 6, {off: 0, w: 3.4}); type(c, 'FIN', X, Y - 187, 62, INK);
}

/* a bony finger showing you what to do */
function finger(c, x, y, s, a) { c.save(); c.translate(x, y); c.rotate(a || 0); c.scale(s, s); for (const [i, l, w] of [[3, 34, 9], [2, 42, 9.6], [1, 46, 10]]) { const X = 16 + i * 17, Y = 78 + i * 3; bone(c, X - 4, Y - l * .4, X + 2, Y + 16, w * .74); } bone(c, 2, 8, 9, 42, 9); bone(c, 11, 50, 18, 84, 9.6); bone(c, -16, 86, 8, 112, 8.6); shape(c, curve([[8, 84], [40, 78], [78, 88], [80, 132], [22, 136]], true, 4), WHT, 3, {w: 5, off: 0}); for (const q of [30, 46, 62]) sk(c, [[q, 92], [q + 2, 124]], 3.4, INK, q, .4); c.restore(); }
function keycap(c, x, y, w, h, txt, down) { const d = down ? 5 : 0; shape(c, box(x - w / 2, y - h / 2 + 8, w, h), INK, 4, {w: 5, off: 0}); shape(c, box(x - w / 2, y - h / 2 + d, w, h - 4), WHT, 5, {w: 5, off: 0}); c.font = '700 ' + h * .42 + 'px "Courier Prime",monospace'; c.textAlign = 'center'; c.fillStyle = INK; c.fillText(txt, x, y + h * .1 + d); c.textAlign = 'left'; }

root.ART = {setTick, finger, keycap, rider, piece, PIECES, TOPS, HATS, board, terrain, crowd, parts, plats, rails, marks, thing, note, finish, type, sticker, hat, limb, get soil() { return soil; }, dropSoil() { soil = null; }};
})(this);
