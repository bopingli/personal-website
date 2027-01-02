/* Sesh: works out how today's route should be ridden.
   When you take off decides how a jump flies; the tricks never change that. So a route is a map of places to be
   (this tick, on this surface) joined by rolls and jumps. We walk the map forwards and, at each place, keep the
   most promising ways of having got there: which tricks are used up, the points so far, the multiplier so far.
   Only + - * / and comparisons, and never the clock, so every device finds the same runs. */
(function (root) {
'use strict';
const S = typeof module !== 'undefined' ? require(process.env.SIM || './sim.js') : root.SESH, {DT, VX, G, POP, X0, TRICKS} = S, COY = 10;
const IDS = ['L', 'R', 'D', 'U', 'LL', 'RD', 'DD', 'LD', 'DU', 'LDL', 'RDR', 'UD', 'UDU'], NT = 13, U = 3, DUR = IDS.map(k => TRICKS[k].t), PTS = IDS.map(k => TRICKS[k].p), MUL = IDS.map(k => TRICKS[k].m);
const px = n => X0 + n * VX * DT, MAN = 1 << 31, G1 = 1 << 29, G2 = 1 << 30, GK = 26, GAP = 6, QUICK = 8, WIN = S.COMBO_TICKS;

/* One star, two stars, three stars, and everything there is. Each rider shows one more idea than the last.
   use: tricks they know. per: how many in one jump. hold: do they keep the combo going on the ground. slide: changes on a rail.
   soon: flick straight after take-off. If a way of riding doesn't get the star on some route, the next one is tried */
const STARS = [5000, 50000, 250000], EASY = ['L', 'R', 'D'], MORE = ['L', 'R', 'D', 'U', 'LL', 'RD', 'DD', 'LD', 'DU'];
const RIDERS = [
  [{use: EASY, per: 1, hold: 0, slide: 0, soon: 1, K: 24}],
  [{use: EASY, per: 1, hold: 1, slide: 0, soon: 1, K: 24}, {use: EASY, per: 1, hold: 1, slide: 0, K: 24}, {use: [...EASY, 'U'], per: 1, hold: 1, slide: 0, K: 24}, {use: MORE, per: 1, hold: 1, slide: 0, K: 40}],
  [{use: MORE, per: 1, hold: 1, slide: 1, K: 60}, {use: MORE, per: 1, hold: 1, slide: 2, K: 60}, {use: [...MORE, 'LDL'], per: 1, hold: 1, slide: 2, K: 60}, {use: MORE, per: 2, hold: 1, slide: 2, K: 60}, {use: [...MORE, 'LDL', 'RDR'], per: 2, hold: 1, slide: 2, K: 60}, {use: IDS, per: 2, hold: 1, slide: 2, K: 60}],
  [{use: IDS, per: 4, hold: 1, slide: 4, K: 200}]
];

/* what fits in a jump of A ticks: only sets that leave no room for one more. sk: the one landed early, for half */
function packer(use, per) {
  const seen = new Map(), all = use.map(k => IDS.indexOf(k)).sort((a, b) => a - b), need = k => k === U ? 31 : DUR[k];
  return A => {
    let r = seen.get(A); if (r) return r; r = []; const cur = [];
    const go = (from, left) => {
      let more = false; if (cur.length < per) for (const k of all) if (!cur.includes(k) && need(k) <= left) { more = true; if (k >= from) { cur.push(k); go(k + 1, left - need(k)); cur.pop(); } }
      if (cur.length && (!more || per === 1)) r.push({k: cur.slice(), sk: -1, u: 31 + left});
      if (cur.length < per && per > 1) for (const k of all) if (k !== U && !cur.includes(k)) { const d = Math.ceil(DUR[k] * .88) + 1; if (DUR[k] > left && d <= left) r.push({k: cur.concat(k), sk: k, u: 31 + left - d}); }
    };
    go(0, A); seen.set(A, r); return r;
  };
}

/* ---------- the map ---------- */
function* survey(tr) {
  let N = Math.floor((tr.len - X0) / (VX * DT)) - 2; while (px(N) < tr.len) N++;
  const rails = tr.rails, plats = tr.plats, P = plats.length, notes = tr.notes;
  const lower = x => { let l = 0, h = notes.length; while (l < h) { const m = (l + h) >> 1; if (notes[m].x <= x) l = m + 1; else h = m; } return l; };
  /* one flight from (n, y, vy). Gives back where it comes down */
  const fly = (n, y, vy) => {
    let got = 0, i = lower(px(n)); const n0 = n; while (n <= N) {
      n++; const x = px(n); vy -= G * DT; const py = y; y += vy * DT; let hit = -1;
      if (vy < 0) { for (let j = 0; j < rails.length; j++) { const q = rails[j]; if (x < q.x0 || x > q.x1) continue; const r = S.railY(q, x); if (py >= r - 5 && y <= r) { hit = 1 + P + j; y = r; break; } } if (hit < 0) for (let j = 0; j < P; j++) { const q = plats[j]; if (x >= q.x0 && x <= q.x1 && py >= q.y - 6 && y <= q.y) { hit = 1 + j; y = q.y; break; } } }
      if (hit < 0) { const g = S.ground(tr, x), f = S.cell(tr, tr.f, x); if (y <= g) { if (g - y > 15 - vy * DT * 1.25 || f === 2) return null; y = g; hit = 0; } else if (f === 1 && y < S.cell(tr, tr.safe, x) - 30) return null; }
      for (const o of tr.obs) if (x > o.x0 - 8 && x < o.x1 + 8 && y < o.y + o.h - 5) return null;
      while (i < notes.length && notes[i].x <= x) { const q = notes[i++]; if (q.y > y - 34 && q.y < y + 160) got++; }
      if (x >= tr.len) return {n, to: -1, A: n - n0, got}; if (hit >= 0) return {n, to: hit, A: n - n0, got};
    } return null;
  };
  const pop = (n, y, s) => { const x = px(n); let m = null; for (const q of tr.marks) { const d = q.x - x; if (d < 27 && d > -19 && Math.abs(q.y - y) < 38) { m = q; break; } } if (!m) return null; s = Math.max(s, m.s); const e = fly(n, y, s > 0 ? POP + s * VX : POP); if (e) { e.from = n; e.pop = 1; } return e; };
  /* surface 0 is the ground, then roofs, then rails. For every tick: can you be there, what if you just roll on, what if you jump */
  const surf = [];
  for (let s = 0; s < 1 + P + rails.length; s++) {
    const q = s === 0 ? null : s <= P ? plats[s - 1] : rails[s - 1 - P], rail = s > P, a = q ? Math.max(0, Math.floor((q.x0 - X0) / (VX * DT))) : 0, b = q ? Math.min(N, Math.ceil((q.x1 - X0) / (VX * DT)) + 1) : N, at = [];
    for (let n = a; n <= b; n++) {
      if (n % 60 === 0) yield; const x = px(n), y = q ? rail ? S.railY(q, x) : q.y : S.ground(tr, x), e = {y, pop: null, roll: 1, off: null}; if ((q && (x < q.x0 || x > q.x1)) || (!q && S.cell(tr, tr.f, x)) || tr.obs.some(o => x > o.x0 - 8 && x < o.x1 + 8 && y < o.y + o.h - 5)) { at.push(null); continue; }
      const sl = q ? 0 : S.cell(tr, tr.s, x), x1 = px(n + 1); e.pop = pop(n, y, sl); let y1 = y, vy = 0, ps = 0, air = false;
      if (rail) { if (x1 > q.x1) { air = true; vy = Math.min(0, S.railSlope(q, q.x1) * VX * .5); } } else if (q) air = x1 > q.x1; else { const g = S.ground(tr, x1), s1 = S.cell(tr, tr.s, x1), d = g - y; if (d > 14) e.roll = 0; else if (d < -12 || (sl > .25 && s1 < sl - .3)) { air = true; ps = sl; vy = Math.max(0, sl) * VX; y1 = y + vy * DT; } }
      /* rolled off the edge: drop, or jump a moment late. Nobody here forgets to jump at the top of a ramp */
      if (air) { e.roll = 0; e.off = []; const f0 = ps > 0 ? null : fly(n + 1, y1, vy); if (f0) { f0.from = n + 1; e.off.push(f0); } let yy = y1, v = vy; for (let j = 0; j <= COY; j++) { const p2 = pop(n + 1 + j, yy, ps); if (p2) e.off.push(p2); v -= G * DT; yy += v * DT; if (yy <= S.ground(tr, px(n + 2 + j))) break; } }
      at.push(e);
    }
    /* notes picked up by rolling: a running total */
    const sum = new Float64Array(at.length + 1); for (let i = 0; i < at.length; i++) { let c = 0; const e = at[i]; if (e && a + i > 0) for (let j = lower(px(a + i - 1)); j < notes.length && notes[j].x <= px(a + i); j++) if (notes[j].y > e.y - 34 && notes[j].y < e.y + 160) c++; sum[i + 1] = sum[i] + c; }
    surf.push({a, b, rail, roof: !!q && !rail, at, sum});
  }
  /* the longest jump still to come, and how many slides the rails ahead have room for */
  const far = new Int32Array(N + 2), slides = new Int32Array(N + 2); for (let n = N; n >= 0; n--) { if (n % 400 === 0) yield; let m = far[n + 1], c = 0; for (const f of surf) { const e = n >= f.a && n <= f.b ? f.at[n - f.a] : null; if (e) { if (e.pop && e.pop.A > m) m = e.pop.A; if (e.off) for (const q of e.off) if (q.A > m) m = q.A; } if (f.rail && f.a + 12 >= n) c += Math.max(0, Math.floor((f.b - f.a - 20) / 16)); } far[n] = m; slides[n] = Math.min(4, c); }
  /* how much time in the air is still to be had from here: the most any way through gives */
  const left = new Float64Array(N + 2), ahead = surf.map(f => new Float64Array(f.at.length + 1)), from = q => q.to < 0 || q.n > N ? q.A : q.A + (q.n >= surf[q.to].a && q.n <= surf[q.to].b ? ahead[q.to][q.n - surf[q.to].a] : -1e9);
  for (let n = N; n >= 0; n--) { if (n % 400 === 0) yield; let m = 0; surf.forEach((f, s) => { if (n < f.a || n > f.b) return; const i = n - f.a, e = f.at[i]; let v = -1e9; if (e) { if (px(n) >= tr.len) v = 0; if (e.roll && n < f.b) v = Math.max(v, ahead[s][i + 1]); if (e.pop) v = Math.max(v, from(e.pop)); if (e.off) for (const q of e.off) v = Math.max(v, from(q)); } ahead[s][i] = v; if (v > m) m = v; }); left[n] = m; }
  return {N, surf, far, slides, left};
}

/* ---------- the search ---------- */
function search(tr, map, o) {
  const {N, surf, far, slides, left} = map, K = o.K, F = tr.focus, star = IDS.map(k => k === F ? 3 : 1), gs = F === 'grind' ? 3 : 1, ms = F === 'manual' ? 3 : 1, sets = packer(o.use, o.per), knows = IDS.map(k => o.use.includes(k)), share = o.per > 1 ? .8 : .5;
  /* what the tricks you haven't done yet could still bring, by which ones they are */
  const order = [...Array(NT).keys()].filter(k => knows[k]).sort((a, b) => (PTS[b] * star[b] * 34 + MUL[b] * 26000) / DUR[b] - (PTS[a] * star[a] * 34 + MUL[a] * 26000) / DUR[a] || a - b), EP = [], EM = [];
  const hope = n => { const b = Math.min(N, n) >> 5; if (EP[b]) return b; const ep = EP[b] = new Float64Array(8192), em = EM[b] = new Float64Array(8192), at = b << 5, C0 = left[Math.min(N, at + 31)] * share, lim = far[Math.min(N, at + 8)]; for (let mask = 0; mask < 8192; mask++) { let C = C0, p = 0, m = 0; for (const k of order) if (!(mask >> k & 1)) { const d = DUR[k]; if (d <= C && d * .88 <= lim) { C -= d; p += PTS[k] * star[k] * (d > lim ? .5 : 1.2); m += MUL[k] * .6; } } ep[mask] = p + C * 3.6; em[mask] = m; } return b; };
  let H = 0, cap = 1 << 14, hPar = new Int32Array(cap); const hSet = [], hEdge = [], keep = (par, set, e) => { if (H === cap) { cap *= 2; const b = new Int32Array(cap); b.set(hPar); hPar = b; } hPar[H] = par; hSet[H] = set; hEdge[H] = e; return H++; };
  const pile = c => ({c, key: new Int32Array(c), s: new Float64Array(c), p: new Float64Array(c), m: new Int32Array(c), land: new Int32Array(c), h: new Int32Array(c)}), none = pile(0), live = surf.map(() => none), due = new Map(); let best = null;
  /* one scratch table, stamped instead of wiped */
  const HB = 14, HM = (1 << HB) - 1, MX = 11000, tab = new Int32Array(1 << HB), stamp = new Int32Array(1 << HB), ck = new Int32Array(MX), cs = new Float64Array(MX), cp = new Float64Array(MX), cm = new Int32Array(MX), ca = new Int32Array(MX), cb = new Int32Array(MX), cl = new Int32Array(MX), cf = new Float64Array(MX), idx = new Int32Array(MX); let st = 0, c = 0;
  const put = (key, s, p, m, a, b, land) => { let h = Math.imul(key, -1640531527) >>> (32 - HB), i; for (;;) { if (stamp[h] !== st) { if (c >= MX) return; stamp[h] = st; tab[h] = i = c++; ck[i] = key; break; } i = tab[h]; if (ck[i] === key) { if (s + p * m <= cs[i] + cp[i] * cm[i]) return; break; } h = (h + 1) & HM; } cs[i] = s; cp[i] = p; cm[i] = m; ca[i] = a; cb[i] = b; cl[i] = land; };
  /* keep the K best of the scratch pile, best guesses included */
  const cut = n => { const b = hope(n), ep = EP[b], em = EM[b], r = Math.min(o.slide ? 4 : 0, slides[Math.min(N, n)]); for (let i = 0; i < c; i++) { const k = ck[i], u = k & 8191, g = Math.min(4 - ((k >>> GK) & 7), r); cf[i] = o.hold ? cs[i] + (cp[i] + ep[u] + g * 80 * gs) * (cm[i] + em[u] + g + (k & G1 ? 0 : r ? 1 : 0) + (k & MAN ? 0 : 1)) : cs[i] + cp[i] * cm[i]; idx[i] = i; } if (c <= K) return c; let lo = 0, hi = c - 1; while (lo < hi) { const pv = cf[idx[(lo + hi) >> 1]]; let i = lo, j = hi; while (i <= j) { while (cf[idx[i]] > pv) i++; while (cf[idx[j]] < pv) j--; if (i <= j) { const t = idx[i]; idx[i] = idx[j]; idx[j] = t; i++; j--; } } if (K - 1 <= j) hi = j; else if (K - 1 >= i) lo = i; else break; } return K; };
  /* everybody on this surface, as they'd be if they left it now */
  const L = pile(K + 1); let lc = 0;
  const leave = (f, B, n) => { lc = B.c; const i1 = f.sum[n - f.a + 1]; for (let i = 0; i < B.c; i++) { let k = B.key[i], s = B.s[i], p = B.p[i], m = B.m[i]; const g = n - B.land[i], tune = (i1 - f.sum[B.land[i] - f.a + 1]) * 20;
    if (f.rail) { p += tune + g * 4 * gs; const g0 = (k >>> GK) & 7, w = Math.min(4 - g0, o.slide, Math.floor(Math.max(0, g - 3) / 16)); if (w > 0) { p += 80 * gs * w; m += w; k = (k & ~(7 << GK)) | ((g0 + w) << GK); } }
    else if (o.hold) { p += tune; if (g >= QUICK) { if (!(k & MAN)) { k |= MAN; m++; p += 60 * ms; } else p += 15 * ms; p += (g - GAP) * 2 * ms; } } else { p += tune; if (g >= WIN) { s += p * Math.max(1, m); p = m = k = 0; } }
    L.key[i] = k; L.s[i] = s; L.p[i] = p; L.m[i] = m; L.h[i] = B.h[i]; } };
  const jump = e => {
    const T = sets(e.A), nt = T.length; st++; c = 0; busy += lc * nt + 400; const extra = e.got * 20 + (e.pop ? 50 : 0), down = e.to >= 0;
    for (let i = 0; i < lc; i++) {
      const k0 = L.key[i], s0 = L.s[i], p0 = L.p[i] + extra, m0 = L.m[i]; if (!nt) { put(k0, s0, p0, m0, i, -1, 0); continue; }
      for (let j = 0; j < nt; j++) { const q = T[j], a = q.k; if (!down && q.sk >= 0) continue; let key = k0, p = p0, m = m0, top = 0; for (let z = 0; z < a.length; z++) { const k = a[z]; let v = (k === U ? 60 + 5 * (a.length === 1 ? Math.max(31, q.u - 10) : q.u) : PTS[k]) * star[k]; if (k0 >> (k + 13) & 1) v *= .25; else if (k0 >> k & 1) { v *= .5; key |= 1 << (k + 13); } else { key |= 1 << k; m += MUL[k]; } if (k === q.sk) v *= .5; else if (v > top) top = v; p += v; } if (q.sk < 0 && down) p += top * .5; put(key, s0, p, m, i, j, 0); }
    }
    if (!down) { for (let i = 0; i < c; i++) { const v = cs[i] + cp[i] * Math.max(1, cm[i]); if (!best || v > best.v) best = {v, h: keep(L.h[ca[i]], cb[i] < 0 ? null : T[cb[i]], e)}; } return; }
    const t = surf[e.to], n = cut(e.n), B = pile(n), key = e.n * 64 + e.to; for (let z = 0; z < n; z++) { const i = idx[z]; let k = ck[i], p = cp[i], m = cm[i]; if (t.rail) { if (!(k & G1)) { k |= G1; m++; p += 80 * gs; } else if (!(k & G2)) { k |= G2; p += 40 * gs; } else p += 20 * gs; } else if (t.roof) { p += 400; m++; } B.key[z] = k; B.s[z] = cs[i]; B.p[z] = p; B.m[z] = m; B.land[z] = e.n; B.h[z] = keep(L.h[ca[i]], cb[i] < 0 ? null : T[cb[i]], e); } if (due.has(key)) due.get(key).push(B); else due.set(key, [B]);
  };
  { const B = pile(1); B.h[0] = -1; if (!o.hold) B.key[0] = 0; live[0] = B; }
  let busy = 0, over = false; const BREATH = 26000; function* walk() { for (let n = 0; n <= N; n++) { busy += 40;
    for (let s = 0; s < surf.length; s++) {
      const f = surf[s]; if (n < f.a || n > f.b) continue; const e = f.at[n - f.a], q = due.get(n * 64 + s), rate = f.rail ? 4 * gs : o.hold ? 2 * ms : 0, i1 = f.sum[n - f.a + 1];
      if (q) { due.delete(n * 64 + s); st++; c = 0; q.unshift(live[s]); const from = []; for (const Q of q) for (let i = 0; i < Q.c; i++) { from.push(Q.h[i]); put(Q.key[i], Q.s[i], Q.p[i] + (i1 - f.sum[Q.land[i] - f.a + 1]) * 20 + (n - Q.land[i]) * rate, Q.m[i], from.length - 1, 0, Q.land[i]); } const kept = cut(n), Z = pile(kept); for (let z = 0; z < kept; z++) { const i = idx[z]; Z.key[z] = ck[i]; Z.s[z] = cs[i]; Z.p[z] = cp[i] - (i1 - f.sum[cl[i] - f.a + 1]) * 20 - (n - cl[i]) * rate; Z.m[z] = cm[i]; Z.land[z] = cl[i]; Z.h[z] = from[ca[i]]; } live[s] = Z; }
      const B = live[s]; if (!B.c) continue; if (!e) { live[s] = none; continue; } leave(f, B, n);
      if (px(n) >= tr.len) { for (let i = 0; i < lc; i++) { const v = L.s[i] + L.p[i] * Math.max(1, L.m[i]); if (!best || v > best.v) best = {v, h: L.h[i]}; } live[s] = none; continue; }
      if (e.pop) jump(e.pop); if (e.off) { for (const a of e.off) { jump(a); if (busy > BREATH) { busy = 0; yield; leave(f, B, n); } } live[s] = none; } else if (!e.roll) live[s] = none;
    } if (busy > BREATH) { busy = 0; yield; } } }
  return {go: walk(), get guess() { return best ? best.v : 0; }, path() { const a = []; if (best) for (let h = best.h; h >= 0; h = hPar[h]) a.push({set: hSet[h], e: hEdge[h]}); return a.reverse(); }};
}

/* ---------- turn a plan into thumb presses ---------- */
function press(tr, map, path, o, skip) {
  const log = [], at = (n, k) => log.push([Math.round(n), log.length, k]), {surf} = map; let land = 0, on = 0, slid = 0, man = true, turn = 0; const SL = ['D', 'L', 'R', 'U'];
  if (o.hold) at(4, 'D');
  path.forEach((q, i) => {
    const e = q.e, a = e.from, b = e.n, f = surf[on], g = a - land;
    /* what happens before take-off: slides on a rail, a second manual on a very long flat, and the thumb comes up */
    if (f.rail && o.slide) for (let j = 1, w = 0; w < o.slide && slid < 4 && land + 16 * j + (o.slide > 1 ? 0 : 6) < a - 2; j++, w++) { const d = SL[slid++], t = land + 16 * j + (o.slide > 1 ? 0 : 6); at(t, d); if (d === 'U') at(t + 6, '<'); if (d === 'D') at(t + 6, '>'); }
    else if (o.hold && g > 255 && i) for (let t = land + 262; t < a - 12; t += 262) at(t, 'D');
    if (e.pop) { if (i === 0) { if (o.hold) at(a - GAP, '>'); } else if (path[i - 1].up === undefined) { at(Math.max(a - GAP, g < QUICK ? a - 3 : land + 1), '>'); at(Math.max(a - GAP, g < QUICK ? a - 3 : land + 1), 'p'); } at(a, 'P'); }
    /* the tricks: small ones first, the biggest last so that it lands just in time */
    const T = q.set; if (T) {
      let list = T.k.slice().sort((x, y) => x === T.sk ? 1 : y === T.sk ? -1 : PTS[x] * (IDS[x] === tr.focus ? 3 : 1) - PTS[y] * (IDS[y] === tr.focus ? 3 : 1)); let u = T.u; if (o.soon) { const fit = o.use.filter(k => DUR[IDS.indexOf(k)] <= b - a - 14); list = fit.length && !(skip && skip(i)) ? [IDS.indexOf(fit[turn++ % fit.length])] : []; }
      const len = k => k === T.sk ? Math.ceil(DUR[k] * .88) : DUR[k]; let sum = 0; for (const k of list) if (k !== U) sum += len(k); if (list.includes(U)) { u = b - a - sum; const spare = u - 31; u -= Math.min(spare, 10); if (list.length === 1 && o.per === 1) u = Math.min(u, 96); sum += u; }
      const slack = b - a - sum, end = T.sk >= 0 ? 0 : Math.min(4, slack), early = o.soon ? Math.min(slack, 14) : Math.min(slack - end, o.per === 1 ? Math.round((slack - end) * .5) : 10); let t = a + early, rest = o.soon ? 0 : slack - end - early;
      list.forEach((k, j) => { if (j === list.length - 1) t += rest; const id = IDS[k]; if (k === U) { at(t, 'U'); at(t + u - 10, '<'); t += u; return; } [...id].forEach((c, z) => { at(t + z * 6, c); if (c === 'U') at(t + z * 6 + 5, '<'); if (c === 'D') at(t + z * 6 + 5, '>'); }); t += DUR[k]; });
    }
    if (!o.hold && e.pop) at(a + 9, 'p');
    land = b; on = e.to < 0 ? 0 : e.to;
  });
  log.sort((x, y) => x[0] - y[0] || x[1] - y[1]); const out = []; for (const [n, , k] of log) out.push(n, k); return out;
}

/* All four runs for a day. Call next() until it's done: each go is a millisecond or two, so it can happen behind the menu.
   Fills in runs[0..3] as they come */
function* plan(tr, runs) {
  const map = yield* survey(tr);
  for (let i = 0; i < RIDERS.length; i++) {
    let done = null; for (let j = 0; j < RIDERS[i].length; j++) {
      const o = RIDERS[i][j], job = search(tr, map, o); yield* job.go; const path = job.path(), ride = skip => { const run = S.encode(press(tr, map, path, o, skip)), s = S.verify(tr, run); return {score: s.score, run, falls: s.bails, way: j, combos: s.combos.length}; }; let q = ride(); yield;
      /* the first one started this week: the fewest flicks that still get the star with a little to spare */
      if (i === 0) for (const [n, k, on] of [[3, 0, 2], [3, 1, 2], [3, 2, 2], [2, 0, 1], [2, 1, 1], [3, 0, 1], [3, 1, 1], [3, 2, 1], [4, 0, 1], [4, 1, 1], [4, 2, 1], [4, 3, 1]]) { const z = ride(b => (b + k) % n >= on); if (!z.falls && z.score >= STARS[0] * 1.2 && z.score < q.score) q = z; yield; }
      if (!done || (done.falls && !q.falls) || q.score > done.score) done = q; if (!q.falls && q.score >= (STARS[i] || 0) * 1.02) break;
    }
    runs[i] = done;
  }
}
const today = tr => { const runs = [], it = plan(tr, runs); let over = false; return {runs, get done() { return over; }, work(ms) { const t = Date.now(); do { over = over || it.next().done; } while (!over && (ms === undefined || Date.now() - t < ms)); return over; }}; };
const API = {today, survey: tr => { const it = survey(tr); let r; do r = it.next(); while (!r.done); return r.value; }, search, press, RIDERS, STARS, IDS};
if (typeof module !== 'undefined') module.exports = API; else root.BEST = API;
})(this);
