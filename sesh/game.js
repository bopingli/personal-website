/* Sesh: camera, thumb, tutorial, menus and the board. Rules are in sim.js, the band in song.js, the tutorial's steps in coach.js.
   There are two looks. The 3D one is filmed by world.js and live.js. The zine is drawn right here, on a flat canvas. */
{
'use strict';
const S = SESH, M = SONG, nz = INKED.nz, STARS = BEST.STARS, $ = id => document.getElementById(id), VER = 3, TZ = 'America/Chicago', ISSUE0 = S.dayNumber('2026-12-25') - 8;
const still = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const cv = $('stage'), field = $('field'), g = cv.getContext('2d', {alpha: false}), fmt = n => Math.round(n).toLocaleString('en-US'), clamp = (v, a, b) => v < a ? a : v > b ? b : v, show = (id, on) => { $(id).hidden = !on; };
const ARROW = {L: '←', R: '→', U: '↑', D: '↓'}, WORD = {L: 'left', R: 'right', U: 'up', D: 'down'}, RS = 1.36;
let L = LOOKS.real, A = L.A, P = L.P, X = L.W, INK = L.INK, WHT = L.WHT;
const caption = z => L.hw + z * L.hz + 'px ' + L.HAND, lab = (id, t) => { const b = $(id); (b.querySelector('span') || b).textContent = t; };

/* ---------- what this device remembers ---------- */
const KEY = 'sesh:v2'; let mem = {look: 'real', tone: 1, top: 0, hat: 0, sound: true, name: '', days: {}, runs: 0, taught: 0, got: {}, falls: 0};
try { const o = JSON.parse(localStorage.getItem('sesh:v1') || 'null'); if (o) { mem.name = o.name || ''; mem.sound = o.sound !== false; } const q = JSON.parse(localStorage.getItem(KEY) || '{}'); if (q && typeof q === 'object') Object.assign(mem, q); } catch (e) {}
/* what was saved may be damaged. Keep what makes sense */
{ const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, num = v => +v > 0 ? +v : 0; mem.days = obj(mem.days); mem.got = obj(mem.got); mem.name = typeof mem.name === 'string' ? mem.name : ''; for (const k of ['runs', 'falls', 'tone', 'top', 'hat']) mem[k] = num(mem[k]); for (const d in mem.days) { const r = mem.days[d] = obj(mem.days[d]); r.best = num(r.best); r.tries = num(r.tries); r.sent = num(r.sent); r.run = typeof r.run === 'string' ? r.run : ''; if (!Array.isArray(r.combos)) delete r.combos; } }
/* The rules got kinder in version 3. Recent bests are skated again under the new ones, so nobody loses a run */
if (mem.rules !== VER) { for (const d of Object.keys(mem.days).sort().slice(-8)) { const r = mem.days[d]; r.sent = 0; if (r.run) try { const q = S.verify(S.buildDay(d), r.run); r.best = q.score; r.combos = q.combos.map(c => [Math.round(c.x0), Math.round(c.x1), c.v]); } catch (e) { r.best = 0; r.run = ''; } } mem.rules = VER; }
if (!mem.seen) { mem.look = 'real'; mem.seen = 1; }   /* everybody gets to see the 3D look once, whatever they had on before */
const save = () => { try { const d = Object.keys(mem.days).sort(); /* a month in full, and just the score before that, so a long streak keeps counting */ while (d.length > 1000) delete mem.days[d.shift()]; for (const k of d.slice(0, -30)) { const r = mem.days[k]; if (r.best > 0) mem.days[k] = {best: r.best, run: '', tries: r.tries, sent: r.sent}; else delete mem.days[k]; } localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} };
const rec = d => mem.days[d] || (mem.days[d] = {best: 0, run: '', tries: 0, sent: 0});

/* ---------- the day: a new issue at midnight US Central, for everyone ---------- */
const parts = () => { const o = {}; new Intl.DateTimeFormat('en-CA', {timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'}).formatToParts(new Date()).forEach(p => o[p.type] = p.value); return o; };
const today = () => { const p = parts(); return p.year + '-' + p.month + '-' + p.day; };
const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const nice = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', Object.assign({timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric'}, o));
const issue = d => S.dayNumber(d) - ISSUE0;
const starName = f => f === 'grind' ? 'Grinds' : f === 'manual' ? 'Manuals' : S.TRICKS[f].n;
const gesture = f => f === 'grind' ? 'Rails, benches, ledges, all of it.' : f === 'manual' ? 'Hold as you land.' : (touch ? 'Flick ' : '') + [...f].map(c => touch ? WORD[c] : '<kbd>' + ARROW[c] + '</kbd>').join(touch ? ', ' : '') + (f === 'U' ? ' and hang on. Let go before you land.' : ' in the air.');

let day = today(), tr, T, mode = 'menu', sim = null, rep = null, ghost = null, ghostIs = null, pick = null, watching = null, result = null, acc = 0, then = 0, time = 0, idle = 0, ts = 1, paused = false, frozen = false, endAt = 0, shownAt = 0, rolled = false;
let seen = day, queued = null, due = false, sending = false;
let W = 0, H = 0, Z = 1, Zb = 1, Q = 1, DPR = 1, camY = 0, base = 0, shake = 0, punch = 0, crouch = 0, heat = 0, sad = 0, cheer = 0, mult = {n: 0, t: 9}, smashed = new Map(), bits = [], loose = null, tag = null, fallen = [], murmur = null, trail = [], bang = null, taken = new Set(), lastTxt = {}, sheetIs = '', opener = null, lit = 0, wanted = null, back = null, padAt = 0, over = false;

function loadDay(d) {
  coach = null; day = d; rolled = false; queued = null; tr = S.buildDay(d); paint(); P.forget(); size(); M.day(tr); locals(); attract(); menu(); stage();
}
/* the 3D world has to be fetched and built. If this device can't show it, the drawn look steps in */
function stage(f) { if (L.three) LIVE.show(tr, () => { size(); if (f) return f(); if (mode === 'menu') menu(); if (mode === 'result') results(true); tapped(); }, () => { if (L.three) { wear('zine'); redo(); f ? f() : tapped(); } }); else if (f) f(); }
/* Play was pressed while the park was still coming: go as soon as it's there, unless they've moved on */
function later(f) { if (!L.three || LIVE.up) return false; queued = {f, at: sheetIs}; if (mem.sound) M.start(); return true; }
function tapped() { const q = queued; queued = null; if (q && mode === 'menu' && q.at === sheetIs) q.f(); }
/* the day's colours, in the look that's on */
function paint() { T = L.THEMES[tr.theme]; const st = document.documentElement.style; for (const [k, v] of [['paper', T.paper], ['spot', T.spot], ['on', T.on], ['wall', T.wall || T.paper], ['shade', T.shade || '20,30,50'], ['air', T.air || '20,30,50']]) st.setProperty('--' + k, v); }
/* put a look on: pictures, words, page styles, lettering */
function wear(k) {
  L = LOOKS[k] || LOOKS.real; A = L.A; P = L.P; X = L.W; INK = L.INK; WHT = L.WHT; document.documentElement.dataset.look = L.key; for (const q in LOOKS) $('css-' + q).media = q === L.key ? 'all' : 'not all';
  for (const [id, t] of [['play', X.play], ['again', X.again], ['bboard', X.board], ['btricks', X.tricks], ['brider', X.rider], ['bschool', X.SCHOOL.name], ['rschool', X.SCHOOL.name], ['tskip', X.SCHOOL.skip], ['rboard', X.board], ['rmenu', X.home], ['ptitle', X.pause], ['ptext', X.pauseText], ['resume', X.resume]]) lab(id, t); show('ptext', !!X.pauseText); $('tsound').setAttribute('aria-label', X.sound); $('tquit').setAttribute('aria-label', X.quit); $('lads').setAttribute('aria-label', X.lads);
  for (const p of document.querySelectorAll('.page')) { if (L.key !== 'zine') { p.style.clipPath = ''; continue; } const a = [], n = 26; for (let i = 0; i <= n; i++) a.push(i / n * 100 + '% ' + (nz(i * 13 + 3) * 3 + 4).toFixed(1) + 'px'); for (let i = n; i >= 0; i--) a.push(i / n * 100 + '% calc(100% - ' + (nz(i * 11 + 90) * 3 + 4).toFixed(1) + 'px)'); p.style.clipPath = 'polygon(' + a.join(',') + ')'; }
  const mine = L, ready = () => { if (document.fonts && document.fonts.load) Promise.all(mine.fonts.map(f => document.fonts.load(f, 'ABCabc123×'))).then(() => { if (L !== mine) return; P.forget(); size(); profFor = null; if (mode === 'menu') menu(); if (mode === 'result') results(true); }).catch(() => {}); };
  if (L.href && !document.querySelector('link[data-look="' + L.key + '"]')) { const e = document.createElement('link'); e.rel = 'stylesheet'; e.href = L.href; e.dataset.look = L.key; e.onload = ready; document.head.append(e); } else ready();
}
function setLook(k) { if (k === L.key) return; mem.look = k; save(); wear(k); redo(); }
function redo() { soft = 1; level = 0; fixed = lag = false; was = slowT = slowN = 0; paint(); P.forget(); size(); profFor = null; if (mode === 'menu') attract(); menu(); if (mode === 'result') results(true); stage(); }
/* Three scores to beat, the same every day, and somebody to show you how each is done. Mort is the fourth: he rides the best run there is.
   best.js works their runs out from the route, a little at a time while nobody is skating */
const LADS = [{n: 'Gary', top: 2, hat: 1, down: 'That was my only cap.'}, {n: 'Shins', top: 3, hat: 3, down: 'Careful, it’s glued on.'}, {n: 'Nana', top: 4, hat: 4, down: 'Fine. Wash it first.'}, {n: 'Mort', top: 1, hat: 2, down: '...'}];
const starsOf = v => { let k = 0; while (k < 3 && v >= STARS[k]) k++; return k; }, starText = k => '★'.repeat(k) + '☆'.repeat(3 - k), known = new Map(); let plan = null, runs = [];
const lad = i => Object.assign({}, LADS[i], runs[i], {i, name: LADS[i].n, tip: X.RIDE[i]});
function locals() { plan = known.get(day); if (!plan) { plan = BEST.today(tr); known.set(day, plan); if (known.size > 9) known.delete(known.keys().next().value); } runs = plan.runs; wanted = null; }
/* somebody tapped one: show it, or as soon as it's ready */
function example(i, race) { if (!runs[i]) { wanted = [i, race]; return; } wanted = null; race ? start(Object.assign(lad(i), {day})) : watch(lad(i)); }
function think() {
  if (!plan || plan.done || (inRun() && !paused) || (L.three && !LIVE.up)) return; const n = runs.length; plan.work(wanted ? 22 : 5); if (runs.length === n) return;
  if (wanted && runs[wanted[0]]) return example(...wanted); if (mode === 'result') results(true); if (sheetIs === 'board') board(true);
}
/* clothes you have to earn. hat number: whose it was. top number: how */
const owns = (key, i) => !(key === 'hat' ? X.HATHOW : X.TOPHOW)[i] || !!mem.got[key[0] + i];
function earn(sm) {
  const news = [], give = (k, t, key, i) => { if (!mem.got[k]) { mem.got[k] = 1; news.push([t, key, i]); } }, best = Math.max(sm.score, rec(day).best); LADS.forEach((l, i) => { if (i < 3 ? best >= STARS[i] : runs[3] && best > runs[3].score) give('h' + l.hat, l.n + ': “' + l.down + '”', 'hat', l.hat); });
  if (sm.combos.some(c => c.m >= 10)) give('t1', X.news.t1, 'top', 1); if (sm.perfects >= 10) give('t3', X.news.t3, 'top', 3); if (Object.values(mem.days).filter(d => d.best > 0).length >= 3) give('t4', X.news.t4, 'top', 4); if (mem.falls >= 20) give('t5', X.news.t5, 'top', 5); return news;
}
/* who you skate against: whoever shows the next star. After that Mort, and after him yourself */
const rival = r => { const k = starsOf(r.best); if (k < 3) return runs[k] ? lad(k) : null; if (runs[3] && r.best <= runs[3].score) return lad(3); return r.run ? {run: r.run, name: 'your best', top: mem.top, hat: mem.hat, tone: mem.tone} : null; };

/* ---------- size ---------- */
let grain = null, soft = 1, slowT = 0, slowN = 0;
/* If frames are slow, try a softer picture once or twice. If that doesn't help (a phone saving battery, say), put it back. */
/* in 3D there are three settings: everything, smaller shadows, no shadows, each a bit softer than the last. A phone that is simply held at 30 frames a second goes back to everything */
let level = 0, before = 0;
function pace3(raw) {
  if (raw <= 0 || raw > .5 || document.hidden || fixed || !LIVE.up) return; slowT += raw; if (++slowN < 24 || slowT < 1.1) return; const avg = slowT / slowN, held = v => Math.abs(v - 1 / 30) < .002; slowT = slowN = 0; if (avg < .0215) return;
  if (inRun() && avg < .045) { lag = !held(avg); return; } if (level && held(avg) && held(before)) { level = 0; fixed = true; } else if (level < 2) { before = avg; level++; } else fixed = true; soft = [1, .78, .56][level]; size();
}
function pace(dt) {
  if (dt <= 0 || document.hidden || fixed) return; slowT += dt; if (++slowN < 80) return; const avg = slowT / slowN; slowT = slowN = 0; if (inRun()) { lag = avg > .0215; return; }
  if (was && avg > was * .9) { soft = Math.min(1, soft + .22); was = 0; fixed = true; return size(); } if (avg > .0215 && soft > .56) { was = avg; soft -= .22; size(); } else was = 0;
}
let was = 0, fixed = false;
let lag = false;
function size() {
  DPR = Math.max(L.three ? .7 : 1, Math.min(2, devicePixelRatio || 1) * soft); W = innerWidth; H = innerHeight; if (L.three) { cv.width = cv.height = 1; return LIVE.size(W, H, DPR, soft > .9 ? 0 : soft > .6 ? 1 : 2); } cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); const tall = H > W, foot = H * (tall ? .665 : .74);
  Z = tall ? clamp(W / 530, .56, 1.5) : clamp(Math.min(H / 560, W / 900), .5, 2); Zb = clamp(foot / (tall ? 600 : 540), .5, 1.5); if (tr) P.make(tr.theme, Math.min(2.1, Zb * DPR)); L.clear(); grain = L.grain ? g.createPattern(INKED.GRAIN, 'repeat') : null; $('menu').style.setProperty('--head', Math.round(titleH() + L.titleGap(tall)) + 'px');
}
const titleH = () => Math.round(L.titleH(W, H));

/* ---------- runs ---------- */
function reset() { acc = 0; bits = []; fallen = []; tag = null; murmur = null; loose = null; trail = []; bang = null; smashed = new Map(); taken = new Set(); shake = punch = crouch = sad = cheer = heat = 0; nagged = 0; lateAt = -1; mult = {n: 0, t: 9}; endAt = 0; ts = 1; frozen = false; Q = Z; base = camY = S.ground(tr, 60); lastTxt = {}; if (L.three) { LIVE.cut(); LIVE.start(); } }
/* the zine's cover has somebody skating behind it. In 3D everybody is just standing about */
function attract() { if (L.three) { rep = null; ghost = null; watching = null; sim = new S.Sim(tr); mode = 'menu'; return reset(); } const b = S.bot(tr, 104, .7); rep = new S.Replay(tr, S.encode(b.log)); sim = rep.sim; ghost = null; watching = null; mode = 'menu'; reset(); }
function begin() { thumb = null; for (const k in held) held[k] = false; if (lag && !fixed && soft > .56) { if (L.three) soft = [1, .78, .56][level = Math.min(2, level + 1)]; else soft -= .22; lag = false; size(); } M.start(); M.mute(!mem.sound); M.stop(false); M.seek(tr.beat); if (document.activeElement) document.activeElement.blur(); paused = over = false; plainPause(); hideSheet(); for (const s of ['menu', 'result', 'pause', 'pad', 'tip']) show(s, false); show('hud', true); $('pause').inert = false; for (const s of ['tskip', 'steps']) show(s, !!coach); show('tretry', !coach); $('tretry').classList.remove('nag'); }
function start(who) {
  if (later(() => start(who))) return; if (!mem.taught && !who && day === today()) return school('play'); wanted = back = null; const r = rec(day); r.tries++; mem.runs++; save(); if (who) pick = who; begin(); sim = new S.Sim(tr); rep = null; watching = null; mode = 'run'; reset();
  if (!who && pick && pick.i < 3 && starsOf(r.best) > pick.i) pick = null;   /* got that one. On to the next */
  const q = pick && pick.day === day ? pick : rival(r); ghostIs = q; ghost = q ? new S.Replay(tr, q.run) : null; lit = starsOf(r.best);
}
/* just the one of them, with their thumb showing. from: where to go back to */
function watch(row, from) { if (later(() => watch(row, from))) return; back = from !== undefined ? from : mode === 'result' ? result : null; wanted = null; begin(); rep = new S.Replay(tr, row.run); sim = rep.sim; ghost = null; watching = row; mode = 'watch'; reset(); padAt = 0; $('pad').className = ''; put('tip', row.tip || ''); show('pad', true); show('tip', !!row.tip); }
/* out of a run or a replay, to wherever that was started from */
function leave() { const q = back; back = null; if (mode !== 'watch' || !q) return home(); hideSheet(); for (const k of ['hud', 'pause']) show(k, false); M.wheels(); M.stop(false); rep = null; watching = null; ghost = null; paused = over = false; sim = q.sim; mode = 'result'; result = q; endAt = performance.now() - 4000; if (L.three) LIVE.cut(); show('result', true); results(true); }
/* they've finished. your turn */
function yourTurn() { over = true; paused = true; $('pad').className = ''; lab('ptitle', X.turn); lab('ptext', watching.tip || ''); show('ptext', !!watching.tip); lab('resume', X.race(watching.name)); lab('prestart', X.rewatch); lab('pquit', X.back); show('psound', false); show('pause', true); M.wheels(); }
function plainPause() { $('pause').classList.remove('end'); lab('ptitle', X.pause); lab('ptext', X.pauseText); show('ptext', !!X.pauseText); lab('resume', X.resume); lab('prestart', 'Start over'); lab('pquit', 'Quit'); show('psound', true); }
function home() { paused = over = false; back = pick = wanted = null; hideSheet(); for (const s of ['hud', 'result', 'pause']) show(s, false); show('menu', true); M.wheels(); M.stop(false); mode = 'menu'; if (coach) return outside(); if (day !== today() && rolled) { loadDay(today()); return refresh(); } attract(); menu(); }
const value = s => s.score + (s.combo ? Math.round(s.combo.p) * Math.max(1, s.combo.m) : 0);
function finish() {
  if (coach) return passed(); const r = rec(day), v = sim.score, old = r.best; result = {v, old, k0: starsOf(old), sim, run: S.encode(sim.log)}; if (v > r.best) { r.best = v; r.run = result.run; r.combos = sim.combos.map(c => [Math.round(c.x0), Math.round(c.x1), c.v]); }
  mem.falls += sim.bails; result.news = earn(sim); mem.taught = 1; save(); mode = 'result'; idle = sim.n / tr.beat; shownAt = performance.now(); show('hud', false); show('result', true); $('result').firstElementChild.scrollTop = 0; results();
}
function setPause(on) { if ((mode !== 'run' && mode !== 'watch') || over) return; paused = on; show('pause', on); M.wheels(); if (!on) { then = 0; catchUp(); if (document.activeElement) document.activeElement.blur(); } }

/* a thumb or key that came up while it was paused comes up now */
function catchUp() { if (mode !== 'run' || sim.done) return; if (coach) { if (sim.hold && !held.P && !thumb) act('p'); if (sim.upHeld && !held.U && !thumb) act('<'); if (sim.down && !held.D && !thumb) act('>'); return; } const log = sim.log; for (const [a, b] of [['P', 'p'], ['U', '<'], ['D', '>']]) { let i = log.length - 1; while (i > 0 && log[i] !== a && log[i] !== b) i -= 2; if (i > 0 && log[i] === a && !held[a] && !(thumb && (a === 'P' || thumb.d === a))) sim.input(b); } }
const handsOff = () => { for (const k in held) held[k] = false; thumb = null; };

/* ---------- things that fly off ---------- */
const throwBits = (k, n, x, y, col, sp, up, life, sz) => { if (L.three) return LIVE.toss(k, n, x, y, col, sp, up, life, sz); if (still) return; for (let i = 0; i < n && bits.length < 160; i++) bits.push({k, x: x + (Math.random() - .5) * 16, y, vx: (Math.random() - .5) * sp + (k === 'puff' ? 40 : 90), vy: Math.random() * up, l: life * (.6 + Math.random() * .6), t: 0, c: col[i % col.length], s: sz * (.6 + Math.random() * .8), r: Math.random() * 6, w: (Math.random() - .5) * 14}); };
const drop = p => { if (L.three || p.x === undefined) return; fallen.push(Object.assign(p, {vx: 20 + Math.random() * 150, vy: -200 - Math.random() * 80, vr: (Math.random() - .5) * 6, ft: 0})); if (fallen.length > 6) fallen.shift(); };
const slap = (txt, kind, sz) => { if (L.three) return; if (tag) drop(tag); tag = {txt, kind: kind || '', sz: sz || 24, t: 0, r: (Math.random() - .5) * .15}; };
const whisper = (txt, bad) => { if (L.three) return LIVE.note(txt, bad); murmur = {txt, t: 0}; };
const buzz = n => { try { if (touch && navigator.vibrate) navigator.vibrate(n); } catch (e) {} };
const fallApart = s => { loose = L.three ? null : scatter(s); };
function scatter(s) { return A.PIECES.map((k, i) => { const [hx, hy, z] = A.PIECEAT[i], q = L.tumble[k] || [6, 1], v = z || 1; return {k, x: s.x + hx, y: s.y + hy, hx, hy, vx: 430 + (Math.random() * 620 - 210) * v, vy: (240 + Math.random() * 480 + (k === 'skull' ? 120 : 0)) * (v < 1 ? .8 : 1), a: 0, w: (Math.random() - .5) * 26 * q[1], f: q[0], on: k === 'body'}; }); }
const glint = () => L.glint || [T.spot, WHT, INK];
function events(s) {
  const loud = mode !== 'menu';
  for (const e of s.ev) {
    const sfx = (k, a) => { if (loud) M.sfx(k, a); };
    if (e.k === 'pop') { sfx('pop', e.perfect); throwBits('puff', 4, s.x - 14, s.y + 4, [WHT], 120, 40, .4, 9); if (e.perfect) { punch = .035; throwBits('star', 5, s.x - 6, s.y + 6, glint(), 320, 260, .45, 9); if (loud) whisper(X.perfect); buzz(8); } if (e.mega && loud) { M.stop(true); M.sfx('rise', (tr.mega.b1 - tr.mega.b0) * tr.beat / S.HZ / .66); } }
    if (e.k === 'land') { sfx('land', e.v); crouch = Math.min(1, .45 + e.v / 1500); shake = Math.max(shake, clamp((e.v - 700) / 160, 0, 9)); bang = {x: s.x, y: s.y, t: 0, p: clamp(e.v / 1500, .3, 1.2)}; throwBits('puff', 5, s.x, s.y + 3, [WHT], 300, 60, .45, 10); if (e.roof && loud) { slap('High line', 'star', 26); } if (s.x > tr.mega.x1 - 60 && loud) { M.stop(false); M.sfx('cheer'); cheer = 1; shake = 14; throwBits('scrap', 60, s.x + 40, s.y + 60, L.scrap(T), 760, 700, 1.6, 12); } buzz(12); }
    if (e.k === 'grind') { sfx('grind'); crouch = .7; buzz(10); if (loud && mode === 'run' && !coach && mem.runs < 9) whisper(X.slide); }
    if (e.k === 'start' && loud && !e.up) crouch = 0;
    if (e.k === 'late' && mode === 'run' && e.id !== 'D' && lateAt !== s.airFrom && !(coach && coach.ask)) { lateAt = s.airFrom; whisper(X.late); }
    if (e.k === 'trick' && !e.flat) { if (loud) { if (e.stale) { sfx('stale'); if (mode === 'run' && !coach && S.TRICKS[e.id] && mem.runs < 25 && !nagged) { nagged = 1; whisper(X.same); } } else sfx('trick', s.combo ? s.combo.m : 1); if (L.three) LIVE.trick(e.name, e.star, e.stale); if (!/^h\d/.test(e.id) && !(e.id === 'manual' && e.stale) && !(e.id === 'g-' && e.stale)) slap(e.name + (e.star ? ' ×3' : ''), e.star ? 'star' : '', e.p >= 900 ? 30 : e.p >= 300 ? 26 : 22); } if (e.p >= 900) punch = .05; if (loud && s.combo) { const m = s.combo.m, k = m - e.m; for (const t of [10, 20, 30]) if (k < t && m >= t) { M.sfx('cheer', .5); shake = Math.max(shake, 5); } } }
    if (e.k === 'clutch') { sfx('clutch'); if (loud) whisper(X.clutch(e.p)); throwBits('star', 9, s.x, s.y + 6, glint(), 420, 280, .55, 10); }
    if (e.k === 'sketchy' && loud) whisper(X.shaky);
    if (e.k === 'note') { taken.add(e.q); sfx('note', e.q.d); throwBits('star', L.glint ? 4 : 2, e.q.x, e.q.y, glint(), 200, 160, .35, 7); }
    if (e.k === 'bail') { sfx('bail'); if (loud) M.stop(false); shake = 15; sad = 1.5; heat *= .3; fallApart(s); if (loud) { slap(X.WHY[e.why][0], 'bad', 30); if (!coach) whisper(e.why === 'trick' ? X.done(e.what) : L.three ? X.WHY[e.why][0] : X.WHY[e.why][1], 1); if (mode === 'run' && !coach) { const b = $('tretry'); b.classList.remove('nag'); void b.offsetWidth; b.classList.add('nag'); clearTimeout(nagT); nagT = setTimeout(() => b.classList.remove('nag'), 2600); } } buzz([30, 40, 30]); throwBits('puff', 7, s.x, s.y + 10, [WHT], 460, 180, .6, 13); }
    if (e.k === 'lost' && loud && L.three) LIVE.lost(e.v);
    if (e.k === 'lost' && e.v > 400 && loud) drop({txt: '-' + fmt(e.v), kind: 'bad', sz: 24, t: 1, r: .1, x: W * .3, y: H * .3});
    if (e.k === 'up') { sfx('up'); loose = null; throwBits('puff', 6, s.x, s.y + 20, [WHT], 220, 120, .4, 12); }
    if (e.k === 'smash') smashed.set(e.o, 0);
    if (e.k === 'bank') { sfx('bank', e.count); if (loud && L.three) { LIVE.banked(e.v); bump = e.v > 200 ? 1 : 0; } if (loud && e.v >= 200) { drop({txt: '+' + fmt(e.v), kind: e.v > 2e4 ? 'star' : '', sz: e.v > 2e4 ? 40 : 28, t: 1, r: -.05, bank: 1, x: W * .5, y: H * .175}); bump = 1; } if (e.v > 5000) throwBits('scrap', Math.min(46, 8 + e.v / 1800), s.x, s.y + 70, L.scrap(T), 640, 520, 1.1, 11); }
    if (e.k === 'finish' && loud) { sfx('end'); cheer = 1; throwBits('scrap', 60, s.x + 60, s.y + 80, L.scrap(T), 820, 640, 1.5, 12); }
  }
  s.ev.length = 0;
}
let bump = 0, nagT = 0, lateAt = -1, nagged = 0;
/* a star the moment the points are in, not when the run is over */
function star() { if (mode !== 'run') return; const k = starsOf(sim.score); if (k <= lit) return; lit = k; M.sfx('cheer', .8); cheer = 1; if (L.three) LIVE.star(k, X.GOT[k]); else slap(X.GOT[k], 'star', 40); throwBits('scrap', 34, sim.x + 30, sim.y + 80, L.scrap(T), 620, 560, 1.3, 11); }
/* the thumb of whoever you're watching */
function pad() { if (mode !== 'watch') return; const l = rep.log, e = $('pad'); for (; padAt < rep.i; padAt += 2) { const c = l[padAt + 1]; if (c === 'P') e.classList.add('on'); else if (c === 'p') e.classList.remove('on'); else if (c === 'D' && sim.mode === 'ground') e.classList.add('on'); else if (c === '>' && sim.mode === 'ground' && !sim.hold) e.classList.remove('on'); else if (WORD[c]) { const i = e.querySelector('.' + c); i.classList.remove('hit'); void i.offsetWidth; i.classList.add('hit'); } } }

/* ---------- the tutorial ---------- */
/* a park of its own, with the coach along. None of it touches the day: no tries, no best, no stars. on: 'play' carries straight on to today's run when it's over */
let coach = null, onward = '', told = '-', shownStep = -1; const parks = {};
function school(on) {
  if (later(() => school(on))) return; onward = on || ''; wanted = back = pick = queued = null; const p = parks[tr.theme] || (parks[tr.theme] = S.practice(tr.theme)), same = tr === p; coach = COACH.start(p); shownStep = -1; told = '-';
  const go = () => { begin(); sim = coach.sim; rep = ghost = ghostIs = watching = null; mode = 'run'; reset(); lit = 9; steps(); }; if (same) return go(); tr = p; P.forget(); size(); M.day(tr); if (mem.sound) M.start(); for (const id of UNDER) $(id).inert = true;   /* it takes a moment to build. begin() gives the buttons back */ stage(go);
}
/* back out to the real park, and what to do there */
function outside(f) { coach = null; over = paused = false; tell(); show('hud', false); $('pause').inert = true; loadDay(rolled ? today() : day); refresh(); if (f) f(); }
const skip = () => { const on = onward; mem.taught = 1; save(); on === 'play' ? outside(() => start()) : home(); };
function passed() {
  if (over) return; over = true; idle = sim.n / tr.beat; mem.taught = 1; save(); shownAt = performance.now(); const W = X.SCHOOL; plainPause(); $('pause').classList.add('end'); lab('ptitle', W.end[0]); lab('ptext', W.end[1]); show('ptext', true); lab('resume', day === today() || rolled ? W.play : X.play); lab('prestart', W.redo); lab('pquit', X.home); show('psound', false); show('hud', false); show('pause', true); $('say').textContent = W.end.join('. ');
}
/* what you do goes to the coach first: with the clock stopped, only the thing being asked for counts */
function act(c) {
  if (mode !== 'run' || paused || sim.done) return; if (!coach) return sim.input(c); if (coach.tape || coach.fail) return; const was = coach.ask, no = coach.wrong; if (coach.take(c, sim)) sim.input(c); if (was && !coach.ask) carryOn(); else if (was && coach.wrong > no) { const e = $('teach'); e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); }
}
const carryOn = () => { if (frozen) M.seek(sim.n + acc * S.HZ + tr.beat); frozen = false; ts = 1; };
/* the clock glides to a stop when there's something to show you, and the tape runs back when it went wrong. true: nothing else moves this frame */
function drill(dt) {
  if (coach.tape) {
    if (!coach.tape.on) { coach.tape.on = 1; ts = 1; loose = null; tag = murmur = null; M.stop(false); M.sfx('back', coach.tape.len); if (L.three) LIVE.start(); }
    const x = sim.x; sim = coach.reel(dt, !!(held.P || thumb)); acc = 0; endAt = 0; if (coach.tape) return true; for (const q of taken) if (q.x > sim.x) taken.delete(q); smashed.clear(); bang = null; trail = []; if (Math.abs(sim.x - x) > 400 && L.three) LIVE.cut(); M.seek(sim.n + tr.beat); frozen = !!coach.ask; if (frozen) { ts = 0; idle = sim.n / tr.beat; } return true;
  }
  if (coach.ask) { coach.tick(dt); if (coach.ask && !frozen) { ts = Math.max(0, ts - dt * 10); if (!ts) { frozen = true; idle = sim.n / tr.beat; if (coach.keys) freshThumb(); } } } if (!coach.ask && frozen) carryOn(); return frozen;
}
/* a thumb that is still down from the last flick starts again from where it is, so it can go the same way twice */
function freshThumb() { if (!thumb || !thumb.d) return; const c = OFF[thumb.d]; thumb.d = ''; if (c) act(c); }
/* how far along */
function steps() { const e = $('steps'), n = coach.n; if (n === shownStep) return; const up = shownStep >= 0 && n > shownStep; shownStep = n; if (e.children.length !== coach.of) e.replaceChildren(...Array.from({length: coach.of}, () => document.createElement('i'))); [...e.children].forEach((q, i) => q.className = i < n ? up && i === n - 1 ? 'on new' : 'on' : i === n ? 'now' : ''); if (up) { M.sfx('clutch'); throwBits('star', 12, sim.x, sim.y + 40, glint(), 420, 320, .6, 10); } }
/* what the coach says, and a picture of what to do with your thumb, or which key it is */
function tell() {
  const e = $('teach'), c = coach; if (!c || mode !== 'run' || over) { if (told !== '-') { told = '-'; e.hidden = true; $('hud').classList.remove('halt'); } return; } steps(); const stop = !!c.ask && frozen; if (c.ask && !stop) return;
  const k = stop ? c.ask : c.line(sim), d = stop && c.keys ? c.keys[Math.floor(c.wait / 1.3) % c.keys.length] : ''; if (told !== k + stop) {
    told = k + stop; drawn = ''; e.hidden = !k; $('hud').classList.toggle('halt', stop); if (!k) return; const w = X.SCHOOL[k]; e.className = stop ? 'stop' : c.fail || c.tell ? 'live oops' : 'live'; $('teach1').textContent = stop ? w[0] : w; $('teach2').textContent = stop ? w[1] : ''; e.classList.toggle('low', inTheWay(e, stop)); $('gest').replaceChildren(); if (stop) light(e, k); $('say').textContent = stop ? w.join('. ') : w;
  }
  if (stop && drawn !== d + c.two + '.') { drawn = d + c.two + '.'; picture(k, d, c); }
}
let drawn = '', body = null;
/* the words go above the skater, or below when that's where they are */
function inTheWay(e, stop) { const at = L.three ? LIVE.where() : body, b = e.firstElementChild; return !!at && (stop || sim.mode !== 'ground') && at[1] < b.offsetTop + b.offsetHeight + 4; }
/* everything goes dark except where you are, and the arrow over your head if that's what it's about */
function light(e, k) { const at = L.three ? LIVE.where() : body; if (!at) return; const m = (at[2] - at[1]) / 2.05, arrow = k === 'tap' || k === 'now' || k === 'lift', st = e.style; st.setProperty('--x', at[0].toFixed(0) + 'px'); st.setProperty('--y', (at[2] - m * (arrow ? 1.4 : 1)).toFixed(0) + 'px'); st.setProperty('--r', (m * (arrow ? 1.7 : 1.3)).toFixed(0) + 'px'); }
function picture(k, d, c) {
  const box = $('gest'), one = (tag, cls, t) => { const e = document.createElement(tag); e.className = cls; if (t) e.textContent = t; return e; }, all = k === 'two' ? 'LD' : c.keys; box.className = (touch ? 'thumb ' : 'keys ') + (d ? 'go' + d : k);
  if (touch) return box.replaceChildren(...[...all].map(q => one('u', q + (q === d ? ' on' : k === 'two' && c.two && q === 'L' ? ' did' : ''))), one('i', ''));
  if (!d) return box.replaceChildren(one('b', 'wide', k === 'drop' ? ARROW.U : 'space')); box.replaceChildren(...[...'ULDR'].map(q => one('b', q + (q === d ? ' on' : all.includes(q) ? '' : ' off') + (k === 'two' && c.two && q === 'L' ? ' did' : ''), ARROW[q])));
}

/* ---------- drawing one frame ---------- */
const inRun = () => mode === 'run' || mode === 'watch', beatNow = () => mode === 'result' || frozen ? idle : (sim.n + acc * S.HZ) / tr.beat;
function pose(s, main) {
  const t = s.trick, onG = s.mode === 'ground', tilt = onG ? -Math.atan(s.slope()) : s.mode === 'rail' ? -Math.atan(S.railSlope(s.rail, s.x)) : clamp(-s.vy / 2600, -.22, .3), b = beatNow(), bf = b - Math.floor(b), falling = s.mode === 'air' && s.vy < -520;
  return {mode: s.mode, trick: t ? t.id : null, k: t ? (S.TRICKS[t.id].grab ? Math.min(1, t.t / 20) * (t.held ? 1 : Math.max(0, 1 - t.tail / 10)) : t.t / t.dur) : 0, vy: s.vy, tilt, t: time, crouch: main ? crouch : 0, man: s.man && onG, wob: clamp(s.manual / S.MANUAL_MAX, 0, 1), grind: s.grind, nod: s.mode === 'air' ? 0 : (1 - bf) * (1 - bf), eyes: falling ? 'wide' : main && heat > .6 ? 'grin' : 'open', look: s.mode === 'air' ? [.7, s.vy > 0 ? -.6 : .8] : [1, .1], jaw: falling ? .8 : main && heat > .75 ? .5 : 0, fire: main && s.combo && s.combo.m >= 14};
}
function skyStuff(beat) {
  const tall = H > W, r = tall ? W * .092 : H * .075; P.sky(g, T, tall ? W - r * 1.9 - 12 : W * .87, tall ? H * (mode === 'menu' ? .325 : .205) : H * .24, r, beat, heat, sad > 0 ? -1 : 0);
}
function skyFront(beat) {
  const tall = H > W; if (mode === 'menu') return L.title(g, W, H, tall, beat, titleH(), DPR, T);
  const c = sim.combo, n = c ? Math.max(1, c.m) : 0; if (n !== mult.n) mult = {n, t: 0, was: mult.n}; mult.t += 1 / 60; if (!n || !inRun()) return;
  L.meter(g, {n, pts: c.p, T, z: DPR, time, h: Math.round(H * (tall ? .125 : .17)), x: W * (tall ? .47 : .52), y: H * .4, hot: n >= 14, kick: 1 + .3 * Math.max(0, 1 - mult.t * 7), fill: sim.man ? 1 - sim.manual / S.MANUAL_MAX : sim.mode === 'ground' ? clamp(sim.win / S.COMBO_TICKS, 0, 1) : 1});
}
/* what the 3D look needs to know to film this moment */
function film(dt) {
  const s = sim, m = s.combo ? s.combo.m : 0, sd = dt * ts, aim = clamp((m - 1) / 14, 0, 1); heat += (aim - heat) * Math.min(1, dt * (aim > heat ? 3 : 1.4)); sad = Math.max(0, sad - dt); cheer = Math.max(0, cheer - dt * .25); crouch = Math.max(0, crouch - sd * 4.6); shake = Math.max(0, shake - dt * 40);
  LIVE.frame(dt * (mode === 'run' || mode === 'watch' ? frozen ? 0 : ts : 1), {mode, s, tr, acc, going: inRun() && !frozen && !paused && !(coach && coach.tape), playing: inRun() && !over, card: !!coach && over, tape: !!(coach && coach.tape), rest: s.done ? (performance.now() - endAt) / 1000 : 0, good: mode === 'result' ? result.good : !!coach || s.score > rec(day).best || !s.bails, me: watching || mem, ghost: mode === 'run' ? ghost : null, ghostIs, crouch, shake, cheer, beat: beatNow(), taken, smashed, sheet: sheetIs, lads: LADS, stars: STARS, waiting: wanted ? wanted[0] : -1, best: rec(day).best, tap: i => example(i)});
  for (const [o, t] of smashed) smashed.set(o, t + sd);
  tell();
}
function frame(dt) {
  if (L.three) return film(dt); const s = sim, tall = H > W, onMenu = mode === 'menu', foot = H * (onMenu ? L.foot(tall) : tall ? .665 : .74), beat = beatNow(), sd = dt * ts, tk = still ? 0 : Math.floor(time * 8); A.setTick(tk);
  const m = s.combo ? s.combo.m : 0, aim = clamp((m - 1) / 14, 0, 1); heat += (aim - heat) * Math.min(1, dt * (aim > heat ? 3 : 1.4)); sad = Math.max(0, sad - dt); cheer = Math.max(0, cheer - dt * .25); crouch = Math.max(0, crouch - sd * 4.6); punch = Math.max(0, punch - dt * .22);
  /* The camera keeps the landing in sight, and rides up with you when the air gets silly. */
  const ahead = S.cell(tr, tr.safe, s.x + 110); let want = ahead, left = 0; if (s.mode === 'air') { left = s.landIn(300); want = Math.min(ahead, s.landY); } if (s.plat) want = s.plat.y - 120; base += (want - base) * Math.min(1, dt * (s.mode === 'air' ? 3.4 : 5.4));
  const topY = onMenu ? H * .2 : tall ? H * .2 : H * .16, need = clamp((foot - topY) / Math.max(1, s.y - base + 140), Z * .64, Z); Q += (need * (1 + punch) - Q) * Math.min(1, dt * (need < Q ? 6 : 2.6)); const lift = Math.max(0, s.y + 140 - (foot - topY) / Q - base), to = base + lift; camY += (to - camY) * Math.min(1, dt * (lift ? 10 : 8));
  const sh = still ? 0 : shake; shake = Math.max(0, shake - dt * 40); const ox = Math.round((Math.random() - .5) * sh * DPR) / DPR, oy = Math.round((Math.random() - .5) * sh * DPR) / DPR, camX = s.x - W / Q * (tall ? .2 : .27), px = Math.round(DPR * 100) / 100;
  g.setTransform(px, 0, 0, px, ox * px, oy * px); P.back(g, W, H, Zb * (onMenu ? L.foot(tall) / (tall ? .665 : .74) * .94 : 1), T, s.x, foot + clamp((camY - base) * Zb * .5, -40, 260) + (s.plat || lift ? 0 : 0) + 6, time, () => skyStuff(beat), () => { streaks(tk, foot); skyFront(beat); }, DPR); if (!L.floats) peeled(dt);
  g.setTransform(Q * px, 0, 0, Q * px, (ox - camX * Q) * px, (oy + foot + camY * Q) * px); const x0 = camX - 20, x1 = camX + W / Q + 20, bottom = -camY + (H - foot) / Q + 30;
  A.finish(g, tr, T, x0, x1, beat, cheer); A.parts(g, tr, T, x0, x1, beat, true); if (A.platsFirst) A.plats(g, tr, T, x0, x1); A.terrain(g, tr, T, x0, x1, bottom); if (!onMenu || A.platsFirst) A.crowd(g, tr, T, x0, x1, bottom, beat, onMenu ? 0 : heat, sad > 0); if (!A.platsFirst) A.plats(g, tr, T, x0, x1); A.parts(g, tr, T, x0, x1, beat); A.rails(g, tr, T, x0, x1, s.rail); A.marks(g, tr, T, x0, x1, beat, s.x - 20);
  const pulse = 1 + .16 * Math.pow(1 - (beat - Math.floor(beat)), 2); for (const q of tr.notes) { if (q.x < x0 || q.x > x1 || taken.has(q)) continue; g.globalAlpha = q.x < s.x - 14 ? .25 : 1; A.note(g, T, q.x, -q.y, 1.06 * pulse, Math.sin(time * 3 + q.x) * .14, q.hi || q.mega, still ? 0 : time * 3.2 + q.x * .011); } g.globalAlpha = 1;
  for (const o of tr.obs) if (o.x1 > x0 - 80 && o.x0 < x1 + 80) { let h = smashed.get(o); if (h !== undefined) smashed.set(o, h += sd); if (h === undefined || h < 1.2) A.thing(g, o, tr, T, h || 0); }
  /* a marker stroke behind you, fatter as the combo grows */
  if (!still) { trail.push([s.x - 12, -(s.y + 13)]); if (trail.length > 20) trail.shift(); if (m > 2 && s.mode !== 'bail') L.trail(g, trail, m, heat, T); }
  if (ghost && !ghost.sim.done && ghost.sim.mode !== 'bail' && mode === 'run') { const q = ghost.sim; g.save(); g.globalAlpha = .4; g.translate(q.x, -q.y); g.scale(RS, RS); A.rider(g, T, ghostIs, pose(q)); g.restore(); if (Math.abs(q.y - s.y) > 70) { g.globalAlpha = .75; L.tag(g, ghostIs.name, q.x, -q.y - 146); g.globalAlpha = 1; } }
  if (s.mode === 'air') {
    const gy = S.cell(tr, tr.safe, s.x), k = 1 - clamp((s.y - gy) / 340, 0, .75); g.fillStyle = 'rgba(' + L.SHADE + ',.32)'; g.beginPath(); g.ellipse(s.x, -gy + 3, 34 * k, 5 * k, 0, 0, 7); g.fill();
    if (inRun() && left > 12) { const lx = s.x + left * S.VX * S.DT, r = 16 + Math.min(26, left * .3), ly = -s.landY; g.setLineDash([9, 8]); for (const [w, col] of [[7, INK], [3, WHT]]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.ellipse(lx, ly, r, r * .26, 0, 0, 7); g.stroke(); } g.setLineDash([]); }
  }
  if (loose) pieces(s, sd, loose, watching || mem); else { g.save(); g.translate(s.x, -s.y); g.scale(RS, RS); A.rider(g, T, watching || mem, pose(s, true)); g.restore(); if (inRun() && s.trick && s.mode === 'air') gauge(s, left); }
  if (s.mode === 'rail') throwBits('spark', L.glint ? 2 : 1, s.x - 18, s.y, L.glint || [T.spot, WHT], 260, 260, .3, 9); flying(sd);
  if (bang) { bang.t += dt; if (bang.t > .2) bang = null; else { const k = bang.t / .2; for (let i = 0; i < 9; i++) { const a = Math.PI * (1.04 + i * .115), r0 = 30 + k * 46 * bang.p, r1 = r0 + 26 * bang.p * (1 - k); L.line(g, [[bang.x + Math.cos(a) * r0 * 1.4, -bang.y + Math.sin(a) * r0 * .7], [bang.x + Math.cos(a) * r1 * 1.4, -bang.y + Math.sin(a) * r1 * .7]], 4.4, L.glint ? WHT : INK, i, .3); } } }
  weather(dt); g.setTransform(px, 0, 0, px, 0, 0); { const y = foot - (s.y - camY) * Q; words(dt, (s.x - camX) * Q, y); body = [(s.x - camX) * Q, y - 150 * Q, y]; } tell();
  if (grain) { g.setTransform(1, 0, 0, 1, (tk * 97) % 320, (tk * 61) % 320); g.fillStyle = grain; g.fillRect(-320, -320, cv.width + 640, cv.height + 640); } g.setTransform(1, 0, 0, 1, 0, 0);
}
/* the ring over your head: how much of the trick is done, or how long you can still hang on */
function gauge(s, left) { const t = s.trick, grab = S.TRICKS[t.id].grab, ok = grab ? left > 15 : t.dur - t.t <= left, k = grab ? clamp(left / 100, 0, 1) : t.t / t.dur, x = s.x + 8, y = -s.y - 158 + (ok ? 0 : (Math.random() - .5) * 5); L.dot(g, x, y, 19, INK); L.dot(g, x, y, 15.4, WHT); g.beginPath(); g.moveTo(x, y); g.arc(x, y, 15.4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.closePath(); g.fillStyle = ok ? L.OK || T.spot : L.OK ? '#ff4f63' : INK; g.fill(); if (!ok) { g.lineWidth = 4; g.strokeStyle = WHT; g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); } }
function pieces(s, dt, set, R) { const back = clamp((24 - s.bailT) / 24, 0, 1); for (const p of set) { if (dt) { p.vy -= 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt; const f = S.cell(tr, tr.safe, p.x) + p.f; if (p.y < f) { p.y = f; p.vy = Math.abs(p.vy) * .46; p.vx *= .93; p.w *= -.6; } } const e = back * back, x = p.x + (s.x + p.hx * RS - p.x) * e, y = p.y + (s.y + p.hy * RS - p.y) * e; if (p.on && L.dust && e < .1) { g.save(); g.translate(x, -y); g.scale(RS, RS); L.dust(g, 0, 0, time); g.restore(); } g.save(); g.translate(x, -y); g.rotate(p.a * (1 - e)); g.scale(RS, RS); A.piece(g, T, R, p.k); g.restore(); } }
function flying(dt) {
  for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; if (b.t > b.l) { bits.splice(i, 1); continue; } const k = b.t / b.l; b.x += b.vx * dt; if (b.k !== 'puff') b.vy -= (b.k === 'scrap' ? 620 : 900) * dt; else { b.vx *= .95; b.vy *= .95; } b.y += b.vy * dt; if (b.k === 'scrap' && b.vy < -170) b.vy = -170;
    if (b.k === 'puff') { const r = b.s * (.5 + k) * (k > .7 ? (1 - k) / .3 : 1); L.puff(g, b.x, -b.y, r, b.c); } else if (b.k === 'spark') { g.lineWidth = 3.6; g.strokeStyle = b.c; g.lineCap = 'round'; g.beginPath(); g.moveTo(b.x, -b.y); g.lineTo(b.x - b.vx * .035, -b.y + b.vy * .035); g.stroke(); } else { g.save(); g.translate(b.x, -b.y); g.rotate(b.r + b.t * b.w); if (b.k === 'star') { const q = b.s * (1 - k * .6); g.fillStyle = b.c; g.beginPath(); for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, r = j % 2 ? q * .34 : q; j ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(r, 0); } g.closePath(); g.fill(); if (!L.glint) { g.lineWidth = 2; g.strokeStyle = INK; g.stroke(); } } else { g.scale(1, Math.cos(b.t * 7 + b.r)); L.rect(g, -b.s / 2, -b.s / 2, b.s, b.s * .8, b.c); } g.restore(); } }
}
function streaks(tk, foot) { const v = clamp(heat * 1.3 - .3, 0, 1) + (sim.mode === 'air' && sim.vy < -900 ? .5 : 0); if (still || v <= 0 || !inRun() || frozen) return; for (let i = 0; i < 9 * v; i++) { const y = H * .16 + (nz(tk * 7 + i * 31) * .5 + .5) * (foot - H * .2), x = (nz(tk * 13 + i * 17) * .5 + .5) * W * 1.2 - W * .1, l = 50 + (nz(tk + i * 5) + 1) * 80; L.line(g, [[x, y], [x + l, y]], L.glint ? 4 : 2.6, L.glint ? 'rgba(255,255,255,.7)' : i % 3 ? INK : WHT, i + tk, .8); } }
let flakes = [];
const AIR = {snow: 46, boardwalk: 0, rooftops: 0, desert: 9, schoolyard: 13, metro: 0};
function weather(dt) { const n = still ? 0 : AIR[tr.theme]; if (!n) return; g.setTransform(DPR, 0, 0, DPR, 0, 0); if (mode === 'menu') { g.save(); g.beginPath(); g.rect(0, 0, W, H * L.foot(H > W)); g.clip(); } while (flakes.length < n) flakes.push({x: Math.random() * W, y: Math.random() * H, s: Math.random(), p: Math.random() * 6}); flakes.length = n; const mv = frozen || paused || mode === 'result' ? 20 : S.VX * Z * .5; for (const f of flakes) { f.x -= (mv * (.4 + f.s) + 16) * dt; f.y += (tr.theme === 'snow' ? 60 + f.s * 70 : tr.theme === 'desert' ? 0 : 54 + f.s * 30) * dt + Math.sin(time * 2 + f.p) * .4; if (f.x < -40) { f.x = W + 20; f.y = Math.random() * H; } if (f.y > H) f.y = -10; if (tr.theme === 'snow') L.dot(g, f.x, f.y, 1.8 + f.s * 2.8, WHT); else if (tr.theme === 'desert') { g.lineWidth = 2.4; g.strokeStyle = WHT; g.globalAlpha = .7; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x + 30 + f.s * 40, f.y); g.stroke(); g.globalAlpha = 1; } else { g.save(); g.translate(f.x, f.y); g.rotate(time * 2 + f.p); L.rect(g, -6, -3.5, 12, 7, f.s > .5 ? T.spot : L.glint ? '#6fdc8c' : INK); g.restore(); } } if (mode === 'menu') g.restore(); }
const big = () => clamp(Z * 1.42, .92, 1.5), label = (p, x, y, k) => { const q = L.label(p.txt, Math.round(p.sz * big()), T, p.kind, DPR); g.save(); g.translate(x, y); g.rotate(p.r); g.scale(k, k); g.drawImage(q.cv, -q.w / 2, -q.h / 2, q.w, q.h); g.restore(); };
/* trick names get slapped on, then either float off or peel away and drop behind the ground */
function peeled(dt) { if (mode === 'menu') return; for (let i = fallen.length - 1; i >= 0; i--) { const p = fallen[i]; if (p.bank) continue; p.ft += dt; if (L.floats) { const k = p.ft / .26; if (k > 1) { fallen.splice(i, 1); continue; } g.globalAlpha = (1 - k) * (1 - k); label(p, p.x, p.y - 12 - k * 58, 1 - k * .2); g.globalAlpha = 1; continue; } p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; if (p.y > H + 60 || p.ft > 1.4) { fallen.splice(i, 1); continue; } label(p, p.x, p.y, 1); } }
function words(dt, rx, ry) {
  if (mode === 'menu') return; const z = big(); if (L.floats) peeled(dt);
  for (let i = fallen.length - 1; i >= 0; i--) { const p = fallen[i]; if (!p.bank) continue; p.ft += dt; const k = clamp(p.ft / .55 - .5, 0, 1), e = k * k; if (p.ft > .85) { fallen.splice(i, 1); continue; } label(p, p.x + (70 - p.x) * e, p.y + (62 - p.y) * e - Math.sin(Math.min(1, p.ft * 6) * Math.PI) * 8, (p.ft < .1 ? 1.6 - p.ft * 6 : 1) * (1 - e * .6)); }
  if (tag) { tag.t += dt; const q = L.label(tag.txt, Math.round(tag.sz * z), T, tag.kind, DPR), k = tag.t < .09 ? 1.7 - tag.t / .09 * .7 : 1; tag.x = clamp(rx + W * .06 + q.w / 2, q.w / 2 + 8, W - q.w / 2 - 8); tag.y = clamp(ry - 120 * Q, H * .455, H * .53); tag.h = q.h; label(tag, tag.x, tag.y, k); if (tag.t > .95) { drop(tag); tag = null; } }
  if (murmur) { const u = murmur; u.t += dt; if (u.t > 1.1) murmur = null; else { g.font = caption(25 * z); const w = g.measureText(u.txt).width, x = clamp(tag ? tag.x - w / 2 : rx + 60 * Q, 10, W - w - 10), y = tag ? tag.y + (tag.h || 40) * .3 + 26 * z : clamp(ry - 96 * Q - u.t * 16, 120, H - 90); g.save(); g.translate(x, y); g.rotate(-.05); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = L.floats ? INK : WHT; g.strokeText(u.txt, 0, 0); g.fillStyle = L.floats ? WHT : INK; g.fillText(u.txt, 0, 0); g.restore(); } }
}

/* ---------- words and numbers during a run ---------- */
const put = (id, v) => { if (lastTxt[id] !== v) { lastTxt[id] = v; $(id).textContent = v; } };
let shown = 0;
function hud(dt) {
  const s = sim; shown = s.score < shown ? s.score : shown + (s.score - shown) * Math.min(1, dt * 11); if (s.score - shown < 1) shown = s.score; put('score', fmt(shown)); if (bump > 0) { bump = Math.max(0, bump - dt * 4); $('score').style.scale = 1 + bump * .22; }
  const D = $('delta'), goal = !pick || pick.day !== day; let say = '', how = ''; if (watching) say = (watching.i < 3 ? '★'.repeat(watching.i + 1) + ' ' : '') + watching.name; else if (goal && lit < 3) { say = '★'.repeat(lit + 1) + ' ' + fmt(STARS[lit]); how = 'goal'; } else if (ghost) { const d = value(s) - value(ghost.sim); how = d > 0 ? 'up' : d < 0 ? 'down' : ''; say = d === 0 ? X.level(ghostIs.name) : (d > 0 ? X.up : X.down)(fmt(Math.abs(d)), ghostIs.name); } D.dataset.s = how; put('delta', say); if (!L.three) drawStrip();
}
let prof = null, profFor = null;
function drawStrip() {
  const c = $('strip'); if (!c.clientWidth) return; const w = c.clientWidth, h = 28, d = DPR; if (L.progress) { if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = h * d; } profFor = null; const q = c.getContext('2d'); q.setTransform(d, 0, 0, d, 0, 0); q.clearRect(0, 0, w, h); return L.progress(q, w, clamp(sim.x / tr.len, 0, 1), beatNow(), watching || mem, T); } if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = h * d; profFor = null; } if (profFor !== tr) { profFor = tr; prof = document.createElement('canvas'); prof.width = c.width; prof.height = c.height; const q = prof.getContext('2d'); q.scale(d, d); const R = L.route; route(q, w, 7, h - 6, R.ow, R.out); route(q, w, 7, h - 6, R.iw, R.in); }
  const q = c.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, c.width, c.height); q.drawImage(prof, 0, 0); q.setTransform(d, 0, 0, d, 0, 0); const at = clamp(sim.x / tr.len, 0, 1) * (w - 22) + 11; L.mark(q, at, 14, beatNow(), watching || mem, T);
}
/* the route as one pen line, without the overall slope so the bumps show */
function route(q, w, top, bot, lw, col) { const n = Math.round(w / 2), f = i => S.cell(tr, tr.safe, i / n * tr.len), a = []; for (let i = 0; i <= n; i++) a.push(f(i)); const d = (a[n] - a[0]) / n, b = a.map((v, i) => v - a[0] - d * i), lo = Math.min(...b), hi = Math.max(...b); q.beginPath(); b.forEach((v, i) => { const x = i / n * w, y = bot - (v - lo) / (hi - lo || 1) * (bot - top); i ? q.lineTo(x, y) : q.moveTo(x, y); }); q.lineWidth = lw; q.lineJoin = q.lineCap = 'round'; q.strokeStyle = col; q.stroke(); }

/* ---------- the cover ---------- */
/* who shows you how each score is done. n: how many of the four */
function portraits(el, n, best) {
  el.replaceChildren(); el.style.setProperty('--n', n); for (let i = 0; i < n; i++) {
    const l = LADS[i], got = i < 3 ? best >= STARS[i] : runs[3] && best > runs[3].score, b = document.createElement('button'), c = document.createElement('canvas'), t = document.createElement('b'), p = document.createElement('span'), num = i < 3 ? fmt(STARS[i]) : runs[3] ? fmt(runs[3].score) : '...'; t.textContent = i < 3 ? '★'.repeat(i + 1) : X.perfectRun; p.textContent = num; b.className = (got ? 'got' : '') + (i < 3 ? '' : ' all') + (wanted && wanted[0] === i ? ' busy' : ''); b.append(c, t, p); b.setAttribute('aria-label', (i < 3 ? X.GOT[i + 1] : X.perfectRun) + ', ' + num + (got ? ', done' : '') + '. Watch ' + l.n); b.onclick = () => { example(i); if (wanted) b.classList.add('busy'); }; el.append(b);
    const w = c.clientWidth || 76, h = c.clientHeight || 74; c.width = w * DPR; c.height = h * DPR; if (L.three) { LIVE.face(c, l); continue; } const q = c.getContext('2d'); q.scale(DPR, DPR); L.face(q, T, l, w, h, got, el.id === 'lads');
  }
}
function menu() {
  if (!tr || coach) return; const r = rec(day), old = day !== today(), f = tr.focus, fresh = !!X.first && !Object.values(mem.days).some(d => d.best > 0); $('menu').classList.toggle('fresh', fresh); document.documentElement.classList.toggle('fresh', fresh && mode === 'menu'); $('issue').textContent = L.three ? T.name : X.issue(issue(day), nice(day), T.name); $('when').textContent = nice(day); $('inside').textContent = X.inside(tr); $('starname').textContent = fresh ? X.first : L.three ? starName(f) + (f === 'grind' || f === 'manual' ? ' pay' : ' pays') + ' triple today' : starName(f); $('starhow').innerHTML = fresh ? '' : X.star(gesture(f)); if (!L.three) portraits($('lads'), 3, r.best);
  lab('bpast', old ? X.now : X.past); lab('bboard', rows.length && W > H ? X.board + ' (' + rows.length + ')' : X.board); clockArgs = [r.best ? fmt(r.best) : '', running()]; clock();
}
/* days in a row, counting today only once it's been skated */
function running() { let d = today(), n = 0; const did = x => mem.days[x] && mem.days[x].best > 0; if (!did(d)) d = shift(d, -1); while (did(d)) { n++; d = shift(d, -1); } return n; }
let clockArgs = ['', 0];
function clock() { const p = parts(), s = 86400 - (+p.hour * 3600 + +p.minute * 60 + +p.second), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; $('clock').textContent = X.clock(clockArgs[0], clockArgs[1], (h ? h + 'h ' : '') + m + 'm'); turn(); }
/* a new day has begun: the menu moves on to it, and a run or a result gets to finish first. A past day somebody chose stays put */
function turn() { const t = today(); if (t !== seen) { if (day === seen) rolled = true; seen = t; if (mode === 'result') results(true); } if (rolled && mode === 'menu' && !sheetIs) home(); }
setInterval(() => { mode === 'menu' ? clock() : turn(); }, 20000);

/* ---------- how it went ---------- */
const MWORTH = {}; for (const k in S.TRICKS) MWORTH[S.TRICKS[k].n] = S.TRICKS[k].m; for (const k in S.GRINDS) MWORTH[S.GRINDS[k]] = 1; MWORTH.Manual = MWORTH['High line'] = 1;
function where(x) { if (x > tr.mega.x0 - 60) return 'at the very end'; const near = tr.parts.filter(p => p.x0 < x + 60 && (p.x3 || p.x1) > x - 420).pop(), pl = tr.plats.some(q => x > q.x0 - 60 && x < q.x1 + 500), part = Math.floor(x / tr.len * 3); return pl ? 'coming off the roof' : near && near.k === 'stairs' ? 'at the stairs' : near && near.k === 'pit' ? 'at the gap' : ['early on', 'halfway round', 'near the end'][part]; }
/* one or two honest sentences: what it cost, and what would have scored more */
function verdict(s) {
  const out = [], lost = s.lost.slice().sort((a, b) => b.v - a.v)[0], names = new Set(), all = s.combos.concat(s.lost.map(l => ({p: l.p, m: l.m, list: []}))); let p = 0, m = 0; for (const c of s.combos) { p += c.p; for (const n of c.list) if (!names.has(n) || n === 'High line') { names.add(n); m += MWORTH[n] || 0; } }
  if (lost && lost.v > Math.max(300, s.score * .12)) out.push(['You had ' + fmt(lost.v) + ' going and lost it ' + where(lost.x) + '.', lost.why === 'trick' ? 'The ' + lost.what.toLowerCase() + ' needed more air.' : lost.why === 'grab' ? 'Let go of the grab sooner.' : X.paint]);
  const linked = Math.round(p) * m; if (s.combos.length > 1 && linked > s.score * 1.7 && linked > 1500) out.push(['Same tricks, one combo: ' + fmt(linked) + '.', X.link]);
  const f = tr.focus, did = f === 'grind' ? s.combos.some(c => c.list.some(n => Object.values(S.GRINDS).includes(n))) : f === 'manual' ? names.has('Manual') : s.landed[f]; if (out.length < 2 && !did) out.push(['No ' + starName(f).toLowerCase() + '? It’s worth triple.', '']);
  const air = s.airs.slice().sort((a, b) => (b.t - b.used) - (a.t - a.used))[0]; if (out.length < 2 && air && air.t - air.used > 70) { const fit = Object.values(S.TRICKS).filter(t => t.t < air.t - 14).sort((a, b) => b.p - a.p)[0]; out.push(['Your biggest wasted air was ' + (air.t / 120).toFixed(1) + ' seconds, ' + where(air.x) + '.', fit ? 'A ' + fit.n.toLowerCase() + ' fits in that.' : '']); }
  if (!out.length) out.push([s.score ? X.clean : X.nothing, '']); return out.slice(0, 2);
}
function results(quiet) {
  const r = rec(day), v = result.v, d = v - result.old, old = day !== today(), top = Math.max(v, r.best), k = starsOf(top), all = runs[3] && top > runs[3].score, news = result.news.filter(q => q[1] === 'hat').pop(), up = k > result.k0 || (news && news[2] === 2); $('rscore').textContent = L.three ? fmt(v) : fmt(v) + ' points'; result.good = v > result.old || up || !result.sim.bails;
  const S3 = $('rstars'); S3.setAttribute('aria-label', k + ' of 3 stars'); [...S3.children].forEach((e, i) => { e.className = i < k ? !quiet && i >= result.k0 ? 'on new' : 'on' : ''; e.style.animationDelay = (.35 + (i - result.k0) * .16).toFixed(2) + 's'; });
  if (!quiet) {
    const n = $('notes'); n.replaceChildren(); const say = (t, mark) => { const e = document.createElement('p'); e.className = 'hand'; const s = document.createElement('span'); s.textContent = t; if (mark) s.className = 'mark'; e.append(s); n.append(e); return e; }, wear = (e, key, i) => { const q = document.createElement('button'); q.className = 'wearit c2'; q.textContent = X.wear; q.onclick = () => { mem[key] = i; save(); M.sfx('click'); q.textContent = X.worn; q.disabled = true; }; e.append(q); }, shirt = result.news.find(q => q[1] === 'top');
    if (up) { const w = news && LADS.find(l => l.hat === news[2]), e = say(X.won(w && w.hat === 2 ? 4 : k, w && w.n, w && A.HATS[w.hat]), 1); if (w) wear(e, 'hat', w.hat); } else if (result.old && d > 0) say('New best, by ' + fmt(d) + '.', 1); else if (result.old && v) say(d ? fmt(-d) + ' off your best.' : X.level('your best') + '.');
    if (shirt) wear(say(shirt[0]), 'top', shirt[2]); if (!up && !shirt && (k < 3 || (runs[3] && !all))) say(X.more(fmt((k < 3 ? STARS[k] : runs[3].score + 1) - top), k < 3 ? k + 1 : 4)); for (const [a, b] of verdict(result.sim).filter(q => k < 3 || q[0] !== X.clean).slice(0, up && shirt ? 0 : 1)) { const e = say(a); if (b) e.append(' ' + b); }
  }
  portraits($('rlads'), 4, top); show('copy', k > 0); show('rschool', !k); chart(); if (quiet) bigNumber(2); const z = rows.findIndex(x => x.me), b = $('hand'); b.textContent = old ? X.now : r.sent ? (z >= 0 ? X.place(z + 1, rows.length) : X.sent) : X.submit; b.disabled = !old && !r.sent && !r.best;
}
function bigNumber(t) { if (L.three) { $('rscore').textContent = fmt(result.v * (1 - Math.pow(1 - clamp(t / .7, 0, 1), 3))); return; } const c = $('rnum'), w = c.clientWidth, h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * DPR) || c.height !== Math.round(h * DPR)) { c.width = Math.round(w * DPR); c.height = Math.round(h * DPR); } const q = c.getContext('2d'); q.setTransform(DPR, 0, 0, DPR, 0, 0); q.clearRect(0, 0, w, h); L.number(q, w, h, result.v * (1 - Math.pow(1 - clamp(t / .7, 0, 1), 3)), result.v, t, T, DPR); }
function chart() {
  const c = $('chart'), w = c.clientWidth || 400, h = c.clientHeight || 96, D = L.three ? Math.min(2, devicePixelRatio || 1) : DPR; c.width = w * D; c.height = h * D; const q = c.getContext('2d'); q.scale(D, D); const s = result.sim, all = s.combos.concat(s.lost.filter(l => l.v > 0).map(l => ({x0: l.x0, x1: l.x, v: l.v, lost: 1}))), max = Math.max(1, ...all.map(b => b.v)), f = h - 24;
  route(q, w, h - 16, h - 5, L.chartLine[1], L.chartLine[0]); all.forEach((b, i) => { const a = b.x0 / tr.len * w, z = Math.max(a + 7, b.x1 / tr.len * w), y = f - 4 - Math.sqrt(b.v / max) * (f - 12); L.bar(q, a + 1, y, z - a - 2, f - y, b.lost, i, T); });
}
async function copy() { const r = rec(day), v = r.sent || r.best, k = rows.findIndex(x => x.me), n = 14, a = Array(n).fill(0), e = $('copy'); (r.combos || []).forEach(c => { for (let i = Math.floor(c[0] / tr.len * n); i <= Math.min(n - 1, Math.floor(c[1] / tr.len * n)); i++) a[i] = Math.max(a[i], c[2]); }); const m = Math.max(1, ...a), t = X.copyHead(issue(day), T.name) + '\n' + starText(starsOf(v)) + ' ' + fmt(v) + (k >= 0 && r.sent ? ', ' + X.rank(k + 1, rows.length) : '') + ' (' + X.tries(r.tries) + ')' + '\n' + a.map(x => x ? '▁▂▃▄▅▆▇█'[Math.min(7, Math.floor(Math.sqrt(x / m) * 7.99))] : '_').join(''); try { await navigator.clipboard.writeText(t); e.textContent = 'Copied'; } catch (x) { e.textContent = 'Blocked here'; } setTimeout(() => e.textContent = 'Copy score', 1600); }

/* ---------- the board: one saved page per rider ---------- */
let db = null, uid = null, docs = [], rows = [], boardState = 'loading', mineDoc = null, checked = new Map();
function connect() {
  const slow = setTimeout(() => { if (boardState === 'loading') { boardState = 'off'; refresh(); } }, 12000);
  (async () => { try { const [d, u] = await Promise.all([BOARD.use('db'), BOARD.use('user')]); if (!d) throw 0; db = d; uid = u ? await u.id() : null;
    db.collection('board').orderBy('day', 'desc').limit(400).onSnapshot(s => { clearTimeout(slow); boardState = 'on'; docs = s.docs.map(x => ({id: x.id, d: x.data() || {}, wet: !!(x.metadata && x.metadata.hasPendingWrites)})); mineDoc = docs.find(x => x.id === uid) || null; const r = rec(today());
      /* a score counts as submitted once the board has it, not while it is still on its way. If the board has none from you today, you can submit */
      if (!sending) { if (mineDoc && mineDoc.d.day === today() && mineDoc.d.v === VER) { if (!mineDoc.wet) adopt(mineDoc.d); } else if (r.sent && uid && s.metadata && s.metadata.fromCache === false && docs.length < 400) { r.sent = 0; save(); } } refresh(); }, () => { clearTimeout(slow); boardState = 'off'; refresh(); });
  } catch (e) { clearTimeout(slow); boardState = 'off'; refresh(); } })();
}
const adopt = d => { const r = rec(today()); if (r.sent) return; r.sent = +d.score || 0; if (r.sent > r.best) { r.best = r.sent; r.run = String(d.run || ''); delete r.combos; } save(); };
/* up to 14 letters, never half an emoji, nothing invisible */
const tidy = t => { let s = ''; for (const c of String(t).replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').trim()) { if (/^[\ud800-\udfff]$/.test(c)) continue; if (s.length + c.length > 14) break; s += c; } return s.trim(); };
const soon = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no({code: 'slow'}), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });
/* Every score is checked by replaying its inputs here. Ones that don't add up are left out. */
function refresh() {
  if (inRun() || coach) { due = true; return; } due = false; const list = [];   /* checking takes a moment, so never in the middle of a run */ for (const {id, d} of docs) { const e = d.day === day ? d : (d.hist || {})[day]; if (!e || (e.v || d.v) !== VER) continue; const run = String(e.run || '').slice(0, 14000), score = +e.score || 0, key = id + day + score + run; let ok = checked.get(key); if (ok === undefined) { try { ok = score > 0 && S.verify(tr, run).score === score; } catch (x) { ok = false; } checked.set(key, ok); } if (ok) list.push({id, day, me: id === uid, name: typeof d.name === 'string' && tidy(d.name) || 'somebody', top: clamp(d.top | 0, 0, 5), hat: clamp(d.hat | 0, 0, 5), tone: d.tone === undefined ? 1 : clamp(d.tone | 0, 0, 4), score, run}); }
  rows = list.sort((a, b) => b.score - a.score); if (mode === 'menu') menu(); if (mode === 'result') results(true); if (sheetIs === 'board') board(true);
}
async function handIn() {
  if (sending) return; const r = rec(day), name = tidy($('tag').value), e0 = $('err'), err = t => { e0.textContent = t; e0.hidden = !t; }, b = $('go'); if (!name) { err(X.noName); return $('tag').focus(); } if (day !== today()) return err(X.closed); mem.name = name; save();
  if (!db || !uid) return err(boardState === 'loading' ? X.stillFinding : 'Can’t reach the board. Your best is saved here either way.');
  err(''); b.disabled = true; b.textContent = X.sending; sending = true; const now = day, score = r.best, run = r.run, ref = db.doc('board/' + uid); let last = mineDoc && mineDoc.d;
  try {
    /* what the board holds right now, in case another device has been here */
    try { const s = await soon(ref.get(), 6000); last = s.exists ? s.data() : null; } catch (e) {}
    if (last && last.day === now && last.v === VER) { sending = false; adopt(last); refresh(); if (sheetIs === 'submit') board(); return; }
    const hist = Object.assign({}, last && last.v === VER ? last.hist : {}); if (last && last.day && last.v === VER) hist[last.day] = {score: last.score, run: last.run, v: VER}; Object.keys(hist).sort().slice(0, -7).forEach(k => delete hist[k]);
    await soon(ref.set({day: now, score, run, name, top: mem.top, hat: mem.hat, tone: mem.tone, v: VER, hist}), 15000); sending = false; r.sent = score; save(); refresh(); if (sheetIs === 'submit') board(); }
  catch (e) { sending = false; b.disabled = false; b.textContent = X.submit; if (mode === 'result') results(true); err(e && e.code === 'slow' ? 'This is taking a while. It may still go through, so look at the scores in a minute.' : e && e.code === 'name' ? 'That name can’t go on the board. Try another one.' : 'That didn’t go through. Check your connection and try again.'); }
}

/* ---------- loose pages ---------- */
const el = (t, x, c) => { const e = document.createElement(t); if (x !== undefined) e.textContent = x; if (c) e.className = c; return e; };
/* quiet: the same page again with newer facts on it, so no click and nothing jumps */
function sheet(kind, title, quiet) { if ($('sheet').hidden) opener = document.activeElement; if (kind !== 'board') wanted = null; if (!quiet) queued = null; sheetIs = kind; $('sheet').classList.toggle('half', kind === 'rider'); $('stitle').textContent = title; $('sbody').replaceChildren(); show('sheet', true); for (const id of UNDER) $(id).inert = true; if (!quiet) { $('sheet').firstElementChild.scrollTop = 0; $('sclose').focus({preventScroll: true}); M.sfx('click'); } return $('sbody'); }
const UNDER = ['menu', 'tags', 'hud', 'result'], hideSheet = () => { sheetIs = ''; show('sheet', false); for (const id of UNDER) $(id).inert = false; };
function closeSheet() { hideSheet(); wanted = null; if (opener && opener.isConnected) opener.focus({preventScroll: true}); if (mode === 'menu') menu(); }
function submit() {
  const r = rec(day), b = sheet('submit', X.sendTitle); b.append(el('p', X.sendText(fmt(r.best)), 'hand')); const f = el('form'), l = el('label', 'Name'), i = el('input'), go = el('button', X.submit, 'big c1'), er = el('p'); f.style.cssText = 'display:grid;gap:14px'; i.id = 'tag'; l.htmlFor = 'tag'; i.maxLength = 14; i.autocomplete = 'nickname'; i.value = mem.name; go.id = 'go'; er.id = 'err'; er.hidden = true; er.setAttribute('role', 'alert'); f.append(l, i, er, go); f.onsubmit = e => { e.preventDefault(); handIn(); }; b.append(f);
}
function board(quiet) {
  const pg = $('sheet').firstElementChild, top = pg.scrollTop, on = quiet && $('sbody').contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : '', b = sheet('board', day === today() ? X.today : X.day(issue(day)), quiet), r = rec(day), open = r.sent || day !== today(), two = (ol, x, name, i) => { const li = el('li', undefined, x.me ? 'me' : ''), w = el('button', 'Watch', 'alt'), c = el('button', 'Race', 'alt'), who = el('span', name, 'who'); w.setAttribute('aria-label', 'Watch ' + name); c.setAttribute('aria-label', 'Race ' + name); li.append(el('span', i, 'n'), who, el('span', x.score ? fmt(x.score) : '...', 'pts'), w, c); ol.append(li); return [w, c]; };
  if (boardState === 'loading') b.append(el('p', X.finding, 'hand')); else if (boardState === 'off') b.append(el('p', X.offline, 'hand')); else if (!rows.length) b.append(el('p', day === today() ? X.none : X.noneOld, 'hand')); else if (!open) b.append(el('p', X.hidden(rows.length), 'hand'));
  else { const ol = el('ol', undefined, 'list ranks'); rows.slice(0, 100).forEach((x, i) => { const [w, c] = two(ol, x, x.name, i + 1); w.onclick = () => watch(x); c.onclick = () => start(x); }); b.append(ol); }
  b.append(el('h3', X.examples)); const ul = el('ul', undefined, 'list ranks how'); LADS.forEach((l, i) => { const [w, c] = two(ul, runs[i] || {}, l.n, ''); ul.lastChild.children[1].append(el('small', i < 3 ? '★'.repeat(i + 1) : X.perfectRun)); w.onclick = () => { example(i); if (wanted) w.textContent = '...'; }; c.onclick = () => { example(i, 1); if (wanted) c.textContent = '...'; }; if (wanted && wanted[0] === i) (wanted[1] ? c : w).textContent = '...'; }); b.append(ul);
  if (quiet) { pg.scrollTop = top; const e = on && [...b.querySelectorAll('button')].find(q => q.getAttribute('aria-label') === on); if (e) e.focus({preventScroll: true}); }
}
function tricks() {
  const b = sheet('tricks', X.tricks), go = el('button', X.SCHOOL.name, 'alt'); for (const t of X.how) b.append(el('p', t, 'hand')); go.onclick = () => { closeSheet(); school(); }; b.append(go);
  const ul = el('ul', undefined, 'list'); for (const [k, t] of Object.entries(S.TRICKS)) { const li = el('li'), n = el('span', t.n, 'who'), ks = el('span', undefined, 'keys'); [...k].forEach(c => ks.append(el('kbd', ARROW[c]))); ks.setAttribute('aria-label', [...k].map(c => WORD[c]).join(', ')); n.append(el('small', (t.t / S.HZ).toFixed(1) + 's' + (t.grab ? ', longer pays more' : '') + ', ×' + t.m + (tr.focus === k ? ', triple today' : ''))); li.append(ks, n, el('span', fmt(t.p * (tr.focus === k ? 3 : 1)), 'pts')); ul.append(li); } b.append(ul);
}
/* who you are in 3D: pick a person, then a hat. Some have to be earned */
const CAST = [['Max', 'tone', 0], ['Tasha', 'tone', 1], ['Leo', 'tone', 2], ['Ruby', 'tone', 3], ['Hank', 'tone', 4], ['Racer', 'top', 1], ['Office', 'top', 3], ['Astronaut', 'top', 4], ['Zombie', 'top', 5]];
function pickSkater() {
  const b = sheet('rider', X.rider), group = (title, cls) => { if (title) b.append(el('b', title, 'hand')); const d = el('div', undefined, cls); b.append(d); return d; }, press = (d, f) => d.querySelectorAll('button').forEach((z, j) => z.setAttribute('aria-pressed', f(j))), mine = ([, k, i]) => k === 'top' ? mem.top === i : !CAST.some(c => c[1] === 'top' && c[2] === mem.top) && mem.tone === i;
  const f = group('', 'faces'); for (const c of CAST) { const [n, k, i] = c, ok = k === 'tone' || owns('top', i), q = el('button'), v = el('canvas'); q.append(v, el('span', ok ? n : X.TOPHOW[i])); q.disabled = !ok; q.setAttribute('aria-label', ok ? n : n + ', locked. ' + X.TOPHOW[i]); q.onclick = () => { if (k === 'top') mem.top = i; else { mem.tone = i; mem.top = 0; } save(); M.sfx('click'); press(f, j => mine(CAST[j])); LIVE.greet(); }; f.append(q); LIVE.face(v, {tone: k === 'tone' ? i : 0, top: k === 'top' ? i : 0, hat: 0}); } press(f, j => mine(CAST[j]));
  const hats = [0, 1, 3, 4, 2], h = group(X.head, 'wear'); for (const i of hats) { const ok = owns('hat', i), q = el('button', ok ? A.HATS[i] : X.HATHOW[i]); q.disabled = !ok; q.onclick = () => { mem.hat = i; save(); M.sfx('click'); press(h, j => hats[j] === mem.hat); LIVE.greet(); }; h.append(q); } press(h, j => hats[j] === (mem.hat === 5 ? 0 : mem.hat));
  const t = group('Theme', 'wear'); for (const k of Object.values(LOOKS)) { const q = el('button', k.name); q.setAttribute('aria-pressed', k === L); q.onclick = () => { if (k !== L) { M.sfx('click'); closeSheet(); setLook(k.key); } }; t.append(q); }
  const c = el('p', '3D models by ', 'quiet'), a = el('a', 'Kenney'); a.href = 'https://kenney.nl'; a.target = '_blank'; a.rel = 'noopener'; c.append(a, ', free to use (CC0).'); b.append(c);
}
/* what you wear, and what everything looks like */
function dress() {
  if (L.three) return pickSkater(); const b = sheet('rider', X.rider), c = el('canvas'); c.id = 'look'; b.append(c); const group = (title, cls) => { b.append(el('b', title, 'hand')); const d = el('div', undefined, cls); b.append(d); return d; }, press = (d, i) => d.querySelectorAll('button').forEach((z, j) => z.setAttribute('aria-pressed', j === i));
  const th = group('Theme', 'looks'); Object.values(LOOKS).forEach(k => { const q = el('button'), v = el('canvas'); q.append(v, el('span', k.name)); q.setAttribute('aria-pressed', k === L); q.onclick = () => { if (k === L) return; setLook(k.key); M.sfx('click'); dress(); const now = $('sbody').querySelector('.looks [aria-pressed=true]'); if (now) now.focus({preventScroll: true}); }; th.append(q); const w = v.clientWidth || 180, h = v.clientHeight || 96; v.width = w * DPR; v.height = h * DPR; const e = v.getContext('2d'); e.scale(DPR, DPR); k.scene(e, w, h, k.THEMES[tr.theme], mem, {mode: 'ground', t: 1, k: 0, vy: 0}, 0, h / (k.key === 'zine' ? 182 : 150)); });
  const set = (title, list, key) => { const d = group(title, 'wear'); list.forEach((x, i) => { const ok = owns(key, i), q = el('button', ok ? x : (key === 'hat' ? X.HATHOW : X.TOPHOW)[i]); q.disabled = !ok; q.setAttribute('aria-pressed', mem[key] === i); q.onclick = () => { mem[key] = i; save(); M.sfx('click'); press(d, i); }; d.append(q); }); }; set(X.head, A.HATS, 'hat'); set(X.body, A.TOPS, 'top'); mirror();
}
function mirror() { const c = $('look'); if (!c) return; const w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * DPR)) { c.width = Math.round(w * DPR); c.height = h * DPR; } const q = c.getContext('2d'); q.setTransform(DPR, 0, 0, DPR, 0, 0); const k = time % 2.4, p = {mode: 'ground', t: time, k: 0, vy: 0, nod: Math.pow(1 - (idle % 1), 2)}; let up = 0; if (k < .8) { const t = k / .8; up = Math.sin(t * Math.PI) * 20; Object.assign(p, {mode: 'air', trick: t < .9 ? 'LD' : null, k: clamp(t / .86, 0, 1)}); } L.scene(q, w, h, T, mem, p, up, 1); }
function past() { if (day !== today()) { loadDay(today()); return refresh(); } const b = sheet('past', X.past), ul = el('ul', undefined, 'list'); b.append(el('p', X.pastText, 'hand')); for (let i = 1; i <= 7; i++) { const d = shift(today(), -i), t = S.buildDay(d), li = el('li'), n = el('span', L.THEMES[t.theme].name, 'who'), r = mem.days[d], go = el('button', X.play, 'alt'); n.append(el('small', nice(d) + ', ' + starName(t.focus).toLowerCase() + (r && r.best ? ', ' + fmt(r.best) + (starsOf(r.best) ? ' ' + '★'.repeat(starsOf(r.best)) : '') : ''))); go.onclick = () => { closeSheet(); loadDay(d); refresh(); }; li.append(el('span', issue(d), 'n'), n, go); ul.append(li); } b.append(ul); }

/* ---------- one thumb, or a keyboard ---------- */
const KEYS = {ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', KeyA: 'L', KeyD: 'R', KeyW: 'U', KeyS: 'D', Space: 'P'}, held = {};
addEventListener('keydown', e => {
  if ((e.target.tagName === 'INPUT' && e.code !== 'Escape') || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === 'Escape') { if (!$('sheet').hidden) return closeSheet(); if (over) return leave(); if (inRun()) return setPause(!paused); if (mode === 'result') return home(); return; }
  if (inRun()) { if (KEYS[e.code]) e.preventDefault(); if (coach && over) { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && document.activeElement.tagName !== 'BUTTON' && performance.now() - shownAt > 350) outside(() => start()); return; } if (paused) { if (e.code === 'Space' && !e.repeat && document.activeElement.tagName !== 'BUTTON') over ? start(Object.assign({}, watching, {day})) : setPause(false); return; } if (e.repeat) return; if (e.code === 'KeyR' && mode === 'run') return coach ? school(onward) : start(); if (e.code === 'KeyM') return sound(); const c = KEYS[e.code]; if (c) { held[c] = true; act(c); } return; }
  const a = document.activeElement; if (e.repeat || !$('sheet').hidden || (a.tagName === 'BUTTON' && a !== $('again') && a !== $('play'))) return; if ((e.code === 'Space' || e.code === 'KeyR' || e.code === 'Enter') && (mode === 'menu' || (mode === 'result' && performance.now() - shownAt > 350))) { e.preventDefault(); start(); }
});
const OFF = {U: '<', D: '>', P: 'p'}; addEventListener('keyup', e => { const c = KEYS[e.code]; if (!c || !held[c]) return; held[c] = false; if (OFF[c]) act(OFF[c]); });
/* Press to jump, keep moving to trick, keep holding to manual. A second direction has to be meant. */
let thumb = null;
field.addEventListener('touchstart', e => e.preventDefault(), {passive: false}); for (const t of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, () => { if ((inRun() || M.ac) && mem.sound) M.start(); }, {passive: true});
field.addEventListener('pointerdown', e => { if (mode === 'menu' && !sheetIs && (L.three ? LIVE.up : e.clientY < H * L.foot(H > W))) return start(); if (mode !== 'run' || paused) return; e.preventDefault(); if (thumb) letGo(); try { field.setPointerCapture(e.pointerId); } catch (x) {} thumb = {id: e.pointerId, x: e.clientX, y: e.clientY, d: ''}; act('P'); });
field.addEventListener('pointermove', e => { const f = thumb; if (!f || e.pointerId !== f.id) return; const dx = e.clientX - f.x, dy = e.clientY - f.y, ax = Math.abs(dx), ay = Math.abs(dy), far = Math.max(ax, ay); if (far < (f.d ? 21 : 14)) return; const d = ax > ay ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'); if (d !== f.d && f.d && far < Math.min(ax, ay) * 1.35) return; f.x = e.clientX; f.y = e.clientY; if (d === f.d) return; if (OFF[f.d]) act(OFF[f.d]); f.d = d; act(d); });
const letGo = () => { const f = thumb; thumb = null; if (OFF[f.d]) act(OFF[f.d]); act('p'); }, lift = e => { if (thumb && e.pointerId === thumb.id) letGo(); }; field.addEventListener('pointerup', lift); field.addEventListener('pointercancel', lift);
function wave() { $('wave').style.display = mem.sound ? '' : 'none'; $('nowave').style.display = mem.sound ? 'none' : ''; $('tsound').setAttribute('aria-pressed', mem.sound); $('psound').setAttribute('aria-pressed', mem.sound); $('psound').textContent = mem.sound ? 'Sound on' : 'Sound off'; } function sound() { mem.sound = !mem.sound; save(); wave(); if (mem.sound) M.start(); M.mute(!mem.sound); } wave();
const on = (id, f) => $(id).addEventListener('click', f); on('play', () => start()); on('again', () => start()); on('tretry', () => mode === 'run' ? start() : watch(watching, back)); on('tquit', leave); on('tsound', () => { sound(); $('tsound').blur(); }); on('resume', () => !over ? setPause(false) : coach ? outside(() => start()) : start(Object.assign({}, watching, {day}))); on('tskip', skip); on('bschool', () => school()); on('rschool', () => school()); on('tpause', () => setPause(true)); on('pquit', leave); on('prestart', () => coach ? school(onward) : mode === 'run' ? start() : watching && watch(watching, back)); on('psound', sound); on('rmenu', home); on('rboard', () => board()); on('bboard', () => board()); on('btricks', tricks); on('brider', dress); on('bpast', past); on('sclose', closeSheet); on('copy', copy); on('hand', () => day !== today() ? (loadDay(today()), home(), refresh()) : rec(day).sent ? board() : submit());
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
addEventListener('resize', () => { size(); if (mode === 'menu') menu(); if (mode === 'result') results(true); if (paused) frame(0); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { handsOff(); setPause(true); M.sleep(); } else { M.wake(); turn(); if (mode === 'menu') clock(); } }); addEventListener('blur', () => { for (const k in held) held[k] = false; if (mode === 'run') setPause(true); });
/* ---------- the loop ---------- */
function advance(dt) { acc = Math.min(acc + dt, .1); while (acc >= S.DT && !frozen) { if (coach) { coach.before(sim); if (coach.tape) break; } acc -= S.DT; if (rep) rep.step(); else sim.step(); if (coach) coach.after(sim); if (ghost) { ghost.step(); ghost.sim.ev.length = 0; } events(sim); pad(); star(); } }
function loop(now) {
  requestAnimationFrame(loop); if (due && !inRun() && !coach) refresh(); think(); const raw = then ? (now - then) / 1000 : 0, dt = Math.min(.05, raw); then = now; if (!tr) return; L.three ? pace3(raw) : pace(dt); const live = inRun() && !paused;
  if (!paused) { time += dt; idle += dt * S.HZ / tr.beat; if (mode !== 'result' && !(L.three && mode === 'menu')) { const big = live && sim.mode === 'air' && sim.x > tr.mega.x0 && sim.x < tr.mega.x1 - 90 && sim.popped, want = big ? .64 : 1; const busy = coach && !sim.done && drill(dt); if (!busy && !(coach && coach.ask)) ts += clamp(want - ts, -dt * 4, dt * 5); if (sim.done) { if (!endAt) endAt = now; if (mode === 'menu') attract(); else if (now - endAt > 1300) { if (mode === 'run') finish(); else yourTurn(); } } else if (!frozen && !busy) advance(dt * ts); } frame(dt); }
  const s = sim, going = live && !frozen && !over && !(coach && coach.tape); if (going) M.run(sim.n + acc * S.HZ + tr.beat, ts); else if ((mode === 'result' || (coach && (frozen || over))) && !paused) M.run((idle + 1) * tr.beat, 1); M.heat(mode === 'result' ? .3 : heat, live ? (s.mode === 'bail' ? 'bail' : frozen || over ? 'back' : '') : 'back'); M.wheels(going ? (s.mode === 'rail' ? 'rail' : s.mode === 'ground' ? 'roll' : '') : '');
  if (inRun()) hud(dt); if (mode === 'result') { const t = (now - shownAt) / 1000; if (t < 1) bigNumber(t); } if (sheetIs === 'rider') mirror();
}
wear(mem.look); loadDay(day); requestAnimationFrame(loop); connect();
/* test hook */
window.__sesh = {setLook, dress, example, get plan() { return plan; }, get words() { return {fallen, tag, murmur}; }, school, outside, get coach() { return coach; }, get s() { return {sim, mode, tr, runs, rows, ghost, day, heat, ts, frozen, over, paused, result, mem}; }, start, watch, loadDay, home, finish: () => finish(), advance: n => { for (let i = 0; i < n; i++) { if (rep) rep.step(); else sim.step(); if (ghost) { ghost.step(); ghost.sim.ev.length = 0; } events(sim); pad(); star(); } }, frame: () => { frame(1 / 60); if (inRun()) hud(1 / 60); }};
}
