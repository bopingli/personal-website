/* Sesh: the tutorial. It rides along on the practice park, says what to do next, stops the clock when something new comes up,
   and runs the tape back a few metres when it goes wrong. It draws nothing and makes no sound: game.js asks it what to show. */
(function (root) {
'use strict';
const S = typeof module !== 'undefined' ? require('./sim.js') : root.SESH, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const WHY = {hit: 'early', trick: 'slow', grab: 'grab', gap: 'arrow', wall: 'arrow', stairs: 'arrow'}, REWIND = [.4, .85], RUNUP = 780;

/* one moment of a run, to come back to */
const copy = s => {
  const c = Object.assign(Object.create(Object.getPrototypeOf(s)), s); c.queue = []; c.log = []; c.ev = []; c.combos = s.combos.slice(); c.lost = s.lost.slice(); c.airs = s.airs.slice(); c.landed = {...s.landed};
  if (s.combo) c.combo = {...s.combo, used: {...s.combo.used}, list: s.combo.list.slice()}; if (s.trick) c.trick = {...s.trick}; return c;
};

class Coach {
  constructor(tr) { this.tr = tr; this.of = tr.steps[tr.steps.length - 1].n; this.did = new Set(); this.over = false; this.ask = ''; this.fail = ''; this.tape = null; this.tell = ''; this.bank = null; this.slips = 0; this.quiet = 0; this.i = -1; this.sim = this.roll(S.X0); this.next(this.sim); }
  get n() { return this.over ? this.of : this.q.n - 1; }     /* how many are done */

  /* rolling along at x, nothing going on */
  roll(x, was) { const s = new S.Sim(this.tr), N = this.tr.notes; s.n = Math.max(0, Math.round((x - S.X0) / (S.VX * S.DT))); s.x = S.X0 + s.n * S.VX * S.DT; s.y = S.ground(this.tr, s.x); while (s.ni < N.length && N[s.ni].x <= s.x) s.ni++; if (was) { s.score = was.score; s.combos = was.combos; s.got = was.got; } return s; }
  next(s) { this.i++; this.q = this.tr.steps[this.i] || null; if (!this.q) { this.over = true; return; } this.tries = 0; this.air = null; this.tapes = []; this.start = Math.max(this.q.x0, this.q.m[0].x - RUNUP); this.had = {score: s.score, combos: s.combos.slice(), got: s.got}; this.wipe(); }
  /* the start of a step, first time or again */
  wipe() { this.j = 0; this.mine = []; this.got = 0; this.same = this.slid = this.railed = this.riding = this.said = this.sure = false; this.two = 0; }
  /* what you had going is banked between steps, so each one starts with every trick still new. Except after the one about holding on, where letting go is the point */
  pass(s) { if (this.q.n < 3) s.bank(); for (const k of this.mine) this.did.add(k); this.tell = this.ask = ''; this.next(s); }
  /* it went wrong. Let it be seen for a moment, then back we go */
  miss(why, wait, s, air) { if (this.fail) return; this.fail = why; this.ask = ''; this.at = s.n + wait; this.tries++; this.slips++; this.toAir = !!(air && this.air); }
  stop(k, keys) { this.ask = k; this.keys = keys || ''; this.wait = 0; this.wrong = 0; }

  /* before every tick */
  before(s) {
    if (this.over || this.ask || this.tape || s.n < this.quiet) return; if (this.fail) { if (s.n >= this.at) { const from = this.tapes.length - 1, to = this.toAir && this.tries < 5 ? this.airAt : clamp(Math.ceil((this.start - (this.tapes[0] || s).x) / (2 * S.VX * S.DT)), 0, Math.max(0, from)); this.tape = {t: 0, from, to, len: clamp((from - to) / 260, ...REWIND)}; } return; }
    const q = this.q, k = q.k, m = q.m[this.j], t = s.trick, up = s.mode === 'air' && s.popped, left = s.mode === 'air' ? s.landIn(110) : 0, since = s.n - s.airFrom, more = this.j < q.m.length, solo = k === 'solo', help = !solo || this.tries > 0;
    if (this.tapes.length < 1500 && s.n % 2 === 0) this.tapes.push(copy(s));
    if (t && t.id === 'U' && t.held && t.t > 10 && left <= 30) return this.stop('drop');
    if (solo && !this.said && s.mode === 'ground' && s.x > q.x0 + 40) { this.said = true; if (!this.tries) { s.bank(); return this.stop('go'); } }
    /* still on the ground, and here's the arrow */
    if (help && m && s.mode === 'ground') { const d = m.x - s.x, lead = k === 'jump' ? 36 : m.k === 'lip' ? 28 : 6; if (d < lead && d > -12) return this.stop(k === 'jump' ? 'tap' : s.hold ? 'lift' : 'now'); }
    if (up && !t) {
      if (k === 'trick' && !this.mine.length && since > 11 && left > 50) return this.stop('flick', 'L');
      if (k === 'big' && this.j && !this.two && since > 11 && left > 100) return this.stop('two', 'L');
      /* nearly too late for one, and still nothing */
      if (this.j && !this.got && left <= 78 && left > 50 && (k === 'other' || (help && (k === 'hold' || solo)))) { const used = s.combo ? s.combo.used : {}, open = [...'LRUD'].filter(c => k === 'other' ? !this.did.has(c) : c !== 'U' && !used[c]); if (open.length) return this.stop(k === 'other' ? 'other' : open.length > 2 ? 'any' : 'new', open.join('')); }
      if (this.got && more && !this.sure && (k === 'hold' || (solo && help)) && left <= 26 && left > 8) { if (k === 'hold') { this.air = copy(s); this.airAt = this.tapes.length; } return this.stop(s.hold ? 'keep' : 'hold'); }
    }
    if (k === 'rail' && s.mode === 'rail' && s.railT > 17 && !this.slid && s.rail.x1 - s.x > 130) return this.stop('slide', 'LRUD');     /* any sooner and the board won't turn yet */
  }

  /* after every tick, before anybody else has read what happened in it */
  after(s) {
    if (this.over || this.tape) return; const q = this.q, k = q.k; let down = false;
    for (const e of s.ev) {
      if (e.k === 'bail') { if (this.fail) { this.fail = ''; this.tries--; this.slips--; } return this.miss(WHY[e.why] || 'arrow', 46, s, k === 'hold' && this.j > 0 && this.air); }
      if (e.k === 'pop') { this.tell = ''; this.got = 0; this.sure = false; } if (e.k === 'land') down = true; if (e.k === 'grind') this.railed = true; if (e.k === 'trick' && /^g[LRUD]/.test(e.id)) this.slid = true;
      if (e.k === 'trick' && S.TRICKS[e.id]) { this.mine.push(e.id); if (k === 'big' && e.id.length > 1) this.two = 2; if (e.stale) this.same = true; else if (k !== 'other' || !this.did.has(e.id)) this.got++; }
      if (e.k === 'bank') { this.bank = {n: s.n, v: e.v}; if (this.j && !this.fail && (k === 'hold' ? this.riding && this.j < 2 : k === 'solo')) return this.miss(this.same ? 'same' : 'soon', k === 'hold' ? 6 : 16, s, 1); }
    }
    while (this.j < q.m.length && s.x > q.m[this.j].x + 14) this.j++; if (this.fail) return; const gone = this.j > 0, end = s.mode === 'ground' && s.x > q.x1 + 60;
    if (k === 'jump') { if (s.mode === 'ground' && s.x > this.tr.obs[0].x1 + 14) this.pass(s); }
    else if (k === 'trick') { if (down && gone) this.mine.length ? this.pass(s) : this.miss('none', 16, s); else if (end) this.miss('none', 1, s); }
    else if (k === 'other') { if (down && gone) this.got ? this.pass(s) : this.miss(this.mine.length ? 'same' : 'none', 16, s); else if (end) this.miss('none', 1, s); }
    else if (k === 'hold') {
      if (down && this.j === 1) { if (!this.mine.length) this.miss('none', 16, s); else if (!s.man) this.miss('nohold', 34, s, 1); else this.riding = true; }
      else if (down && this.j === 2) this.got && s.combo ? this.pass(s) : this.miss(this.same ? 'same' : 'none', 16, s, 1); else if (end) this.miss('arrow', 1, s, 1);
    }
    else if (k === 'rail') { const r = this.tr.rails[0]; if (this.railed && s.mode === 'ground') this.pass(s); else if (!this.railed && s.x > r.x0 + 130) this.miss('rail', 10, s); }
    else if (k === 'solo') { if (gone && s.combo && s.combo.m >= 4) this.pass(s); else if (end || (down && this.j >= q.m.length)) this.miss(this.same ? 'same' : 'each', 16, s); }
    else if (k === 'big') { if (down && gone) this.pass(s); else if (end) this.miss('arrow', 1, s); }
  }

  /* an input while the clock is stopped. true: hand it on to the run */
  take(c, s) {
    const a = this.ask; if (!a) return true; const go = v => { this.ask = ''; this.tell = ''; this.quiet = s.n + 2; /* let it happen before asking again */ return v; };
    if (c === 'p' || c === '>') { if (a === 'keep' && c === 'p') this.stop('hold'); return true; } if (c === '<') return a === 'drop' ? go(true) : true;
    if (a === 'go') return c === 'P' ? go(false) : false;
    if (a === 'tap' || a === 'now' || a === 'lift') return c === 'P' || c === 'U' ? go(true) : false;
    if (a === 'hold') { if (c !== 'P') return false; this.sure = true; return go(true); }
    if (c === 'P') { if (a !== 'slide') return true; s.hold = true; return false; }     /* a thumb coming down to flick. On a rail that would be a jump, so not now */
    if (!(a === 'flick' ? 'LRD' : this.keys).includes(c)) { this.wrong++; return false; }     /* asked for left, but any trick is a trick */
    if (a === 'two') { this.two++; if (this.two < 2) { this.keys = 'D'; return true; } return go(true); }
    return go(true);
  }
  /* time goes by while the clock is stopped */
  tick(dt) { this.wait += dt; if (this.ask === 'keep' && this.wait > 1.7) { this.ask = ''; this.sure = true; } }

  /* the tape runs back: gives the moment to show, and the last one is where you carry on from. thumb: is it down right now */
  reel(dt, thumb) {
    const T = this.tape, last = this.tries > 4, air = this.toAir && !last, to = T.to; T.t += dt; const k = last ? 1 : clamp(T.t / T.len, 0, 1), e = k * k * (3 - 2 * k), s = this.tapes[Math.max(to, Math.round(T.from + (to - T.from) * e))];
    if (k < 1 && s) return s; const why = this.fail; this.fail = ''; this.tape = null; this.tapes.length = Math.min(this.tapes.length, to);
    if (last) { this.next({...this.had, combos: this.had.combos}); this.tell = 'on'; const r = this.roll(this.over ? this.tr.len : this.q.x0, this.had); r.hold = thumb; return r; }
    this.wipe(); this.tell = why; if (!air) { const r = this.roll(this.start, this.had); r.hold = thumb; return r; }
    const r = copy(this.air); this.j = 1; this.mine = this.air.combo ? Object.keys(this.air.combo.used).filter(id => S.TRICKS[id]) : []; this.got = this.mine.length; r.hold = thumb; this.stop(thumb ? 'keep' : 'hold'); return r;
  }

  /* the line to have up while everything is moving */
  line(s) {
    if (this.over) return ''; if (this.fail || this.tell) return this.fail || this.tell; const q = this.q, k = q.k, on = s.mode === 'ground';
    if (k === 'hold') return !this.j ? 'any1' : this.j === 1 ? (on ? 'holding' : '') : on ? '' : this.got ? '' : 'new1';
    if (k === 'rail') return this.j || !on ? '' : s.combo ? (s.man ? 'bank' : 'banks') : this.bank && s.n - this.bank.n < 130 ? 'banked' : 'red';
    if (k === 'solo') return this.said && !this.j ? 'goal' : ''; if (k === 'big') return !this.j ? (on ? 'last' : '') : this.two > 1 && !s.trick && !on && s.landIn(120) > 70 ? 'more' : '';
    return this.j || s.x < 340 ? '' : {jump: 'roll', trick: 'ramp', other: 'way'}[k];     /* the camera gets there first */
  }
}
root.COACH = {start: tr => new Coach(tr)}; if (typeof module !== 'undefined') module.exports = root.COACH;
})(typeof window === 'undefined' ? {} : window);
