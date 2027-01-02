/* Live: the 3D look's side of the screen. It fetches world.js, tells the camera what is going on,
   and writes the few words that sit on top. game.js calls it; nothing here changes the rules. */
(function (root) {
'use strict';
const S = root.SESH, $ = id => document.getElementById(id), M = 56, clamp = (v, a, b) => v < a ? a : v > b ? b : v, fmt = n => Math.round(n).toLocaleString('en-US'), touch = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
/* where the three who show you the stars stand on the cover: along, back, turned, how */
const STAND = [[2.24, -1.2, .1, 'wave'], [3.24, -1.2, 0, 'folded'], [4.24, -1.2, -.12, 'hips']];
let lib = null, world = null, built = null, opening = null, dims = [1, 1, 1], wants = null, tries = 0, cut = true, me = '', rival = '', hello = 0;

/* ---------- getting it on screen ---------- */
const load = (n, of) => { const e = $('load'); if (e) e.textContent = n >= of ? '' : 'Loading ' + Math.round(n / of * 100) + '%'; };
/* show a day. done when it is on screen, fail if this device can't do it */
function show(tr, done, fail) {
  wants = tr; const page = document.documentElement.classList; if (built === tr) { page.remove('fetching', 'swap'); return done && done(); } const mine = ++tries; let n = 0; document.documentElement.classList.toggle('loading', !world); document.documentElement.classList.add('fetching'); const tick = () => { n++; if (!world || !built) load(n, 6); }; load(0, 6);
  (async () => { if (!lib) { lib = await import('./world.js'); } tick(); if (!world) { const w = new lib.World($('world'), root.__keep ? {keep: true} : null); world = w; w.size(...dims); } await world.ready(tr.theme, tick); if (mine !== tries) return; if (built) { page.add('swap'); await new Promise(f => setTimeout(f, 130)); if (mine !== tries) return; } world.build(tr); built = tr; cut = true; me = ''; page.remove('loading', 'fetching', 'swap'); load(6, 6); if (done) done(); })().catch(e => { console.warn('3D view unavailable:', e && e.message); if (mine === tries && fail) { page.remove('fetching', 'swap'); fail(); } });
}
function size(w, h, d, easy) { dims = [w, h, d]; if (world) { world.ease(easy || 0); world.size(w, h, d); } }

/* ---------- where somebody is, between two ticks of the clock ---------- */
function at(tr, s, lead) {
  const x = s.x + lead * S.VX; let y = s.y, slope = 0; if (s.mode === 'ground') { const g = s.plat ? s.plat.y : s.safeT ? S.cell(tr, tr.safe, x) : S.ground(tr, x); if (Math.abs(g - s.y) < 12) y = g; slope = s.slope(); } else if (s.mode === 'rail') { y = S.railY(s.rail, x); slope = S.railSlope(s.rail, x); } else y = Math.max(s.y + s.vy * lead, s.mode === 'bail' ? S.cell(tr, tr.safe, x) : -1e9); return {s, x, y, slope};
}
function near(tr, s) { if (s.mode !== 'ground') return 0; for (const m of tr.marks) if (m.x > s.x - 4) { if (Math.abs(m.y - s.y) > 170 || m.k === 'rail') continue; return clamp(1 - (m.x - s.x - 14) / 130, 0, 1); } return 0; }

/* ---------- one frame ---------- */
function frame(dt, o) {
  if (!world || built !== wants) return; const {s, tr} = o, rest = o.rest, lead = o.going && !s.done ? o.acc : 0, p = at(tr, s, lead), menu = o.mode === 'menu'; if (s.done) { p.x = tr.len + 290 * (1 - Math.exp(-1.45 * rest)); p.y = S.ground(tr, p.x); }
  const mine = lib.look(o.me), key = mine.skin + mine.hat; if (key !== me) { me = key; world.me.wear(mine); } if (o.ghost) { const q = lib.look(o.ghostIs), k = q.skin + q.hat; if (k !== rival) { rival = k; world.ghost.wear(q); } }
  const g = o.ghost && !o.ghost.sim.done ? at(tr, o.ghost.sim, lead) : null; if (g) g.near = near(tr, g.s);
  world.frame(dt, {mode: o.mode, shot: o.sheet === 'rider' ? 'dress' : '', s, x: p.x, y: p.y, slope: p.slope, lead, crouch: o.crouch, near: near(tr, s), beat: o.beat, taken: o.taken, smashed: o.smashed, shake: calm ? 0 : o.shake, cheer: o.cheer, rest, good: o.good, card: o.card, tape: o.tape, spots: STAND, cut, ghost: g, hello: hello > 0, away: [o.mode === 'watch' ? o.me.i : -1, o.ghost ? o.ghostIs.i : -1]}); cut = false; document.documentElement.classList.toggle('dressing', o.sheet === 'rider'); hello = Math.max(0, hello - dt);
  labels(o, menu); if (o.playing) { me3 = [p.x / M, p.y / M]; words(dt, o, p); }
}
/* where you are on the screen: across, top of the head, wheels. So words can keep out of your way */
let me3 = null; const where = () => { if (!me3) return null; const a = world.screen(me3[0], me3[1] + 1.95, 0), b = world.screen(me3[0], me3[1] - .1, 0); return [(a[0] + b[0]) / 2, a[1], b[1]]; };

/* ---------- names in the world ---------- */
const pins = [], stars = k => { const e = document.createElement('i'); e.className = 'stars'; for (let i = 0; i < k; i++) e.append(document.createElement('u')); return e; };
function pin(i, name, sub, cls, go, k) { let e = pins[i]; if (!e) { e = document.createElement('button'); $('tags').append(e); pins[i] = e; } if (e.k !== name + sub + cls + k) { e.k = name + sub + cls + k; const b = document.createElement('b'), c = document.createElement('span'); b.textContent = name; c.textContent = sub; e.replaceChildren(...(k ? [stars(k)] : []), b, c); e.className = cls; e.disabled = !go; e.setAttribute('aria-label', go ? name + ' for ' + k + (k > 1 ? ' stars' : ' star') + '. Watch ' + sub + ' do it' : name); } e.onclick = go || null; e.hidden = false; return e; }
function labels(o, menu) {
  let n = 0; const put = (e, x, y, z, dy, row) => { const [a, b, front] = world.screen(x, y, z), t = 'translate(' + a.toFixed(1) + 'px,' + ((row || b) + (dy || 0)).toFixed(1) + 'px) translate(-50%,0)'; if (e.t !== t) { e.t = t; e.style.transform = t; } e.style.visibility = front ? '' : 'hidden'; };
  if (menu && o.sheet !== 'rider' && !document.documentElement.classList.contains('fresh')) { const G = world.place.s.G, row = world.screen(STAND[1][0], G(STAND[1][0]), 0)[1]; STAND.forEach((q, i) => put(pin(n++, fmt(o.stars[i]), o.lads[i].n, 'lad' + (o.best >= o.stars[i] ? ' got' : '') + (o.waiting === i ? ' busy' : ''), () => o.tap(i), i + 1), q[0] + .06, G(q[0]), 0, 0, row)); if (o.best) put(pin(n++, 'You', fmt(o.best), 'you', null, 0), 1.12, G(1.1), 0, 0, row); }
  else if (o.ghost && o.playing && !o.ghost.sim.done && Math.abs(o.ghost.sim.y - o.s.y) > 70) put(pin(n++, o.ghostIs.name, '', 'name', null, 0), o.ghost.sim.x / M, o.ghost.sim.y / M + 2.1, world.lane, -14);
  for (let i = n; i < pins.length; i++) if (!pins[i].hidden) pins[i].hidden = true;
}

/* ---------- words during a run ---------- */
let chain = [], shown = {}, noteT = 0, going = false;
const text = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }, again = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
function start() { chain = []; shown = {}; noteT = 0; for (const id of ['combo', 'chain', 'gain', 'note', 'gotstar']) { const e = $(id); e.textContent = ''; e.className = ''; } $('fuse').hidden = $('dial').hidden = true; }
/* the run of tricks you are in the middle of, newest last */
function trick(name, star, stale) { const e = $('chain'), b = document.createElement('b'), old = document.createElement('span'); old.textContent = chain.slice(-4).map(q => q[0]).join(' + ') + (chain.length > 4 ? ' …' : ''); chain.push([name, star, stale]); b.textContent = name + (star ? ' ×3' : ''); b.className = star ? 'star' : ''; e.className = ''; e.replaceChildren(b, old); }
function banked(v) { chain = []; again($('chain'), 'off'); again($('combo'), 'off'); if (v >= 100) { const e = $('gain'); e.textContent = '+' + fmt(v); e.className = ''; again(e, 'go'); } }
function lost(v) { chain = []; again($('chain'), 'bad'); again($('combo'), 'bad'); if (v > 100) { const e = $('gain'); e.textContent = '\u2212' + fmt(v); e.className = ''; again(e, 'gone'); } }
function note(t, bad) { const e = $('note'); e.textContent = t; e.className = bad ? 'bad' : ''; again(e, 'go'); noteT = 1.2; }
function words(dt, o, p) {
  const s = o.s, c = s.combo; if (c && !going && !o.s.done) $('gain').className = ''; going = !!c; if (c) { text('combo', fmt(c.p) + ' × ' + Math.max(1, c.m)); if ($('combo').className) $('combo').className = ''; }
  const f = !c ? 1 : s.man ? 1 - s.manual / S.MANUAL_MAX : s.mode === 'ground' ? clamp(s.win / S.COMBO_TICKS, 0, 1) : 1, fuse = $('fuse'), on = !!c && f < .985; if (fuse.hidden === on) fuse.hidden = !on; if (on) { fuse.firstElementChild.style.transform = 'scaleX(' + f.toFixed(3) + ')'; }
  $('line').firstElementChild.style.transform = 'scaleX(' + clamp(s.x / o.tr.len, 0, 1).toFixed(4) + ')';
  const t = s.trick, d = $('dial'), show = !!t && s.mode === 'air'; if (d.hidden === show) d.hidden = !show; let head = null; if (show || noteT > 0) head = world.screen(p.x / M, p.y / M + 1.95, 0);
  if (show) { const left = s.landIn(300), grab = S.TRICKS[t.id].grab, ok = grab ? left > 15 : t.dur - t.t <= left, k = grab ? clamp(left / 100, 0, 1) : t.t / t.dur; d.style.setProperty('--k', k.toFixed(3)); d.style.transform = 'translate(' + (head[0] - 14).toFixed(1) + 'px,' + (head[1] - 34).toFixed(1) + 'px)'; const q = ok ? '' : 'no'; if (d.className !== q) d.className = q; }
  if (noteT > 0) { noteT -= dt; const e = $('note'), w = e.offsetWidth, x = clamp(head[0] + 34, 12, dims[0] - w - 12); e.style.left = x.toFixed(1) + 'px'; e.style.top = clamp(head[1] - 6, 150, dims[1] - 120).toFixed(1) + 'px'; }
}
/* you just got one: up it goes, big, in the middle */
function star(k, t) { const e = $('gotstar'), b = document.createElement('b'); b.textContent = t; e.replaceChildren(stars(k), b); again(e, 'go'); }
/* dust, sparks and paper, given in route units */
function toss(k, n, x, y, col, sp, up, life, sz) { if (!world || calm) return; const kind = {puff: 'dust', star: 'spark', spark: 'spark', scrap: 'chip'}[k] || 'dust'; world.bits.toss(kind, n, x / M, y / M, 0, {c: col, sp: sp / M * .8, vy: up / M, l: life, s: kind === 'dust' ? sz / M * .72 : kind === 'chip' ? .17 : .1, g: kind === 'dust' ? .6 : kind === 'chip' ? 5 : 11, drag: kind === 'dust' ? 3.5 : kind === 'chip' ? 1 : 0, vx: kind === 'dust' ? .6 : 1.6, w: kind === 'chip' ? 1.4 : .3, d: kind === 'chip' ? 2.6 : .5, sz: kind === 'chip' ? 6 : 2}); }
/* somebody's face, for lists */
function face(c, who, again) { if (!world || !world.folk) return; const w = c.clientWidth || 56, h = c.clientHeight || 56, d = Math.min(2, devicePixelRatio || 1); c.width = Math.round(w * d); c.height = Math.round(h * d); const pic = world.face(lib.look(who), Math.max(c.width, c.height), again ? null : () => { if (c.isConnected) face(c, who, 1); }); if (pic) c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height); }

root.LIVE = {show, size, frame, start, trick, banked, lost, note, star, toss, face, greet() { hello = 1.6; }, cut() { cut = true; }, where, get up() { return !!world && built === wants; }, get world() { return world; }};
})(this);
