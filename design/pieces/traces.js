/* Circuit garden: plant parts and their pins grow copper traces across a grid, keeping a cell of
   clearance, running straight with the odd 45° jog, and ending in a via when they run out of room.
   Printed in two inks: traces in one, pads and vias in the other, overprinting where they meet. */
(() => {
const S = window.Studio;
const TAU = Math.PI * 2;
const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const PAPER = '#f7f4ec';

class Board {
  constructor(cols, rows, rnd) {
    this.c = cols; this.r = rows; this.rnd = rnd;
    this.occ = new Int32Array(cols * rows).fill(-1);
    this.parts = []; this.traces = []; this.id = 0; this.n = {U: 0, R: 0, J: 0, C: 0};
  }
  at(x, y) { return x < 0 || y < 0 || x >= this.c || y >= this.r ? -2 : this.occ[y * this.c + x]; }
  set(x, y, id) { if (x >= 0 && y >= 0 && x < this.c && y < this.r) this.occ[y * this.c + x] = id; }
  /* a cell a trace may enter: empty, inside the margin, and no other net next to it */
  ok(x, y, id) {
    if (x < 1 || y < 1 || x >= this.c - 1 || y >= this.r - 1 || this.at(x, y) !== -1) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const o = this.at(x + dx, y + dy); if (o !== -1 && o !== id) return false; }
    return true;
  }
  /* place a part centred near (cx,cy); returns false if it doesn't fit */
  place(kind, cx, cy) {
    const r = this.rnd, cells = [], pins = [];
    let box, ref;
    if (kind === 'chip') {
      const w = 2 * (2 + Math.floor(r() * 4)) + 1, hh = 3 + Math.floor(r() * 2), x0 = cx - (w >> 1), y0 = cy - (hh >> 1);
      for (let y = y0; y < y0 + hh; y++) for (let x = x0; x < x0 + w; x++) cells.push([x, y]);
      for (let x = x0 + 1; x < x0 + w; x += 2) { pins.push([x, y0 - 1, 6]); pins.push([x, y0 + hh, 2]); }
      box = [x0, y0, w, hh]; ref = 'U';
    } else if (kind === 'res') {
      const vert = r() < 0.4, L = 1 + Math.floor(r() * 2);
      for (let k = -L; k <= L; k++) cells.push(vert ? [cx, cy + k] : [cx + k, cy]);
      pins.push(vert ? [cx, cy - L - 1, 6] : [cx - L - 1, cy, 4], vert ? [cx, cy + L + 1, 2] : [cx + L + 1, cy, 0]);
      box = vert ? [cx, cy - L, 1, 2 * L + 1] : [cx - L, cy, 2 * L + 1, 1]; ref = L > 1 ? 'R' : 'C';
    } else {
      const n = 4 + Math.floor(r() * 4), dir = r() < 0.5 ? 6 : 2, x0 = cx - n + 1;
      for (let k = 0; k < n; k++) pins.push([x0 + 2 * k, cy, dir]);
      box = [x0 - 1, cy - 1, 2 * n - 1, 3]; ref = 'J';
      for (let x = box[0]; x < box[0] + box[2]; x++) for (const y of [cy - 1, cy + 1]) cells.push([x, y]);
    }
    const all = cells.concat(pins.map(p => [p[0], p[1]]));
    for (const [x, y] of all) {
      if (x < 2 || y < 2 || x >= this.c - 2 || y >= this.r - 2) return false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.at(x + dx, y + dy) !== -1) return false;
    }
    const pid = this.id++;
    cells.forEach(([x, y]) => this.set(x, y, pid));
    const part = {kind, box, ref: ref + (++this.n[ref]), pins: []};
    for (const [x, y, d] of pins) {
      const id = this.id++;
      this.set(x, y, id);
      const t = {id, x, y, dir: d, pts: [[x, y]], len: 0, max: 6 + Math.floor(r() * 34), jog: 0, alive: true};
      this.traces.push(t);
      part.pins.push([x, y, id]);
    }
    this.parts.push(part);
    return true;
  }
  /* move every live trace one cell */
  grow() {
    let any = false;
    for (const t of this.traces) {
      if (!t.alive) continue;
      any = true;
      if (t.len >= t.max) { t.alive = false; continue; }
      const r = this.rnd, d = t.dir, opts = [];
      if (t.jog > 0) { t.jog--; opts.push(d); if (!t.jog) opts.unshift((d + (r() < 0.5 ? 1 : 7)) % 8); }
      else if (d % 2) opts.push((d + 1) % 8, (d + 7) % 8, d);
      else if (r() < 0.12) { const nd = (d + (r() < 0.5 ? 1 : 7)) % 8; t.jog = 1 + Math.floor(r() * 4); opts.push(nd, d); }
      else opts.push(d);
      opts.push((d + 1) % 8, (d + 7) % 8, (d + 2) % 8, (d + 6) % 8);
      let moved = false;
      for (const nd of opts) {
        const [dx, dy] = DIRS[nd], nx = t.x + dx, ny = t.y + dy;
        if (!this.ok(nx, ny, t.id)) continue;
        if (nd % 2 && (this.at(t.x + dx, t.y) > -1 && this.at(t.x + dx, t.y) !== t.id || this.at(t.x, t.y + dy) > -1 && this.at(t.x, t.y + dy) !== t.id)) continue;
        if (nd !== t.dir) t.pts.push([t.x, t.y]);
        t.dir = nd; t.x = nx; t.y = ny; t.len++;
        this.set(nx, ny, t.id);
        moved = true;
        break;
      }
      if (!moved) t.alive = false;
    }
    return any;
  }
  draw(ctx, g, d, inkT, inkP, hot = -1) {
    const W = ctx.canvas.width, H = ctx.canvas.height, k = g * d, c = v => (v + 0.5) * k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.lineCap = ctx.lineJoin = 'round';
    const line = t => { ctx.beginPath(); ctx.moveTo(c(t.pts[0][0]), c(t.pts[0][1])); for (const p of t.pts.slice(1)) ctx.lineTo(c(p[0]), c(p[1])); ctx.lineTo(c(t.x), c(t.y)); };
    if (hot >= 0) { const t = this.traces.find(q => q.id === hot); if (t) { ctx.strokeStyle = '#ffe800'; ctx.lineWidth = k * 1.2; line(t); ctx.stroke(); } }
    ctx.globalCompositeOperation = 'multiply';
    ctx.strokeStyle = inkT; ctx.lineWidth = k * 0.42;
    for (const t of this.traces) { line(t); ctx.stroke(); }
    /* silkscreen outlines and names */
    ctx.strokeStyle = '#1d1d1b'; ctx.fillStyle = '#1d1d1b'; ctx.lineWidth = Math.max(1, k * 0.08);
    ctx.font = `600 ${Math.max(8, k * 0.75)}px "Instrument Sans", sans-serif`;
    for (const p of this.parts) {
      const [x0, y0, w, hh] = p.box, X = x0 * k + k * 0.15, Y = y0 * k + k * 0.15, Wd = w * k - k * 0.3, Hd = hh * k - k * 0.3;
      ctx.strokeRect(X, Y, Wd, Hd);
      if (p.kind === 'chip') { ctx.beginPath(); ctx.arc(X, Y + Hd / 2, k * 0.35, -Math.PI / 2, Math.PI / 2); ctx.stroke(); ctx.fillText(p.ref, X + k * 0.6, Y + Hd / 2 + k * 0.28); }
      else ctx.fillText(p.ref, X, Y - k * 0.25);
    }
    /* pads and vias in the second ink */
    ctx.fillStyle = inkP;
    for (const p of this.parts) for (const [x, y] of p.pins) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(c(x) - k * 0.42, c(y) - k * 0.42, k * 0.84, k * 0.84, k * 0.18) : ctx.rect(c(x) - k * 0.42, c(y) - k * 0.42, k * 0.84, k * 0.84); ctx.fill(); }
    for (const t of this.traces) if (!t.alive && t.len > 0) { ctx.beginPath(); ctx.arc(c(t.x), c(t.y), k * 0.4, 0, TAU); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = PAPER;
    for (const p of this.parts) for (const [x, y] of p.pins) { ctx.beginPath(); ctx.arc(c(x), c(y), k * 0.15, 0, TAU); ctx.fill(); }
    for (const t of this.traces) if (!t.alive && t.len > 0) { ctx.beginPath(); ctx.arc(c(t.x), c(t.y), k * 0.15, 0, TAU); ctx.fill(); }
  }
}
const KINDS = ['chip', 'chip', 'res', 'res', 'header'];

S.pieces.traces = {
  mini(cv) {
    const ctx = cv.getContext('2d'), rnd = S.rng(S.seed());
    let sz, b, g = 7, t = 0, planted = 0, hold = 0;
    const reset = () => { sz = S.size(cv); b = new Board(Math.floor(sz.w / g), Math.floor(sz.h / g), rnd); t = 0; planted = 0; hold = 0; };
    reset();
    return {
      frame() {
        t++;
        if (planted < 9 && t % 26 === 1) { for (let i = 0; i < 30 && !b.place(KINDS[Math.floor(rnd() * KINDS.length)], 3 + Math.floor(rnd() * (b.c - 6)), 3 + Math.floor(rnd() * (b.r - 6))); i++); planted++; }
        if (t % 2 === 0) { const live = b.grow(); if (!live && planted >= 9 && ++hold > 120) reset(); }
        b.draw(ctx, g, sz.d, '#0078bf', '#ff6c2f');
      },
      still() { for (let i = 0; i < 9; i++) for (let k = 0; k < 30 && !b.place(KINDS[i % KINDS.length], 3 + Math.floor(rnd() * (b.c - 6)), 3 + Math.floor(rnd() * (b.r - 6))); k++); while (b.grow()); b.draw(ctx, g, sz.d, '#0078bf', '#ff6c2f'); },
      resize() { reset(); }
    };
  },

  full(stage, tray) {
    const ui = S.ui, h = S.h, cv = h('canvas', {'aria-label': 'Circuit board. Tap to plant a part.'});
    stage.append(cv);
    const ctx = cv.getContext('2d'), rnd = S.rng(S.seed());
    let sz, b, g = 12, kind = 'any', inkT = 'blue', inkP = 'orange', hot = -1, auto = 0, dirty = true;
    const fresh = () => { sz = S.size(cv); b = new Board(Math.floor(sz.w / g), Math.floor(sz.h / g), rnd); dirty = true; };
    const plant = (cx, cy) => { const k = kind === 'any' ? KINDS[Math.floor(rnd() * KINDS.length)] : kind; return b.place(k, cx, cy); };
    const tick = () => {
      if (auto > 0 && Math.random() < 0.12) { for (let i = 0; i < 40; i++) if (plant(3 + Math.floor(rnd() * (b.c - 6)), 3 + Math.floor(rnd() * (b.r - 6)))) break; auto--; dirty = true; }
      if (b.grow()) dirty = true;
      if (dirty) { b.draw(ctx, g, sz.d, S.ink(inkT).hex, S.ink(inkP).hex, hot); dirty = false; }
      requestAnimationFrame(tick);
    };
    const cell = e => { const [x, y] = S.at(cv, e); return [Math.floor(x / g), Math.floor(y / g)]; };
    cv.addEventListener('pointerdown', e => { const [x, y] = cell(e); if (!plant(x, y)) { stage.animate([{transform: 'translateX(0)'}, {transform: 'translateX(-4px)'}, {transform: 'translateX(4px)'}, {transform: 'translateX(0)'}], {duration: 180}); } dirty = true; });
    cv.addEventListener('pointermove', e => {
      const [x, y] = cell(e);
      let id = -1;
      for (let dy = -1; dy <= 1 && id < 0; dy++) for (let dx = -1; dx <= 1 && id < 0; dx++) { const o = b.at(x + dx, y + dy); if (o >= 0 && b.traces.some(t => t.id === o)) id = o; }
      if (id !== hot) { hot = id; dirty = true; }
    });
    cv.addEventListener('pointerleave', () => { hot = -1; dirty = true; });

    ui.group(tray, null, h('p', {class: 'hint'}, h('b', {}, 'Tap'), ' to plant a part. Its pins sprout traces. Hover a trace to light up its net.'),
      ui.row(ui.button('Grow a board', () => { fresh(); auto = 14; }, {id: 'grow'}), ui.button('Clear', () => { fresh(); auto = 0; }, {id: 'clear', quiet: true})));
    ui.group(tray, 'Plant', ui.pick([{v: 'any', label: 'Anything'}, {v: 'chip', label: 'Chip'}, {v: 'res', label: 'Resistor'}, {v: 'header', label: 'Header'}], kind, v => { kind = v; }));
    ui.group(tray, 'Trace ink', ui.inks(['blue', 'teal', 'mblue', 'green', 'red', 'black'], inkT, v => { inkT = v; dirty = true; }));
    ui.group(tray, 'Pad ink', ui.inks(['orange', 'yellow', 'pink', 'sun', 'aqua', 'red'], inkP, v => { inkP = v; dirty = true; }));
    ui.group(tray, null, ui.row(ui.button('Save as PNG', () => S.save(cv, 'circuit-garden'), {id: 'save'})));

    let lastW = 0, lastH = 0;
    new ResizeObserver(() => {
      if (stage.clientWidth === lastW && stage.clientHeight === lastH) return;
      const first = !lastW;
      lastW = stage.clientWidth; lastH = stage.clientHeight;
      fresh(); auto = 14;
      if (first) requestAnimationFrame(tick);
    }).observe(stage);
  }
};
})();
