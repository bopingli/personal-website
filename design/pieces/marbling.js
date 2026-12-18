/* Marbling (suminagashi). Ink drops float on water and push each other around.
   Every drop, rake and swirl is a closed-form map applied to the outline of every earlier ink
   (Aubrey Jaffer's marbling equations), refined adaptively so curves stay smooth. */
(() => {
const S = window.Studio;
const WATER = '#f7f3ea';
const TAU = Math.PI * 2;

/* apply map f to a closed outline p, adding points where the mapped edge gets longer than E */
function refine(p, f, E, W, H) {
  const n = p.length >> 1, out = [], o = {x: 0, y: 0}, M = 30;
  const tx = new Float32Array(n), ty = new Float32Array(n);
  for (let i = 0; i < n; i++) { f(p[2 * i], p[2 * i + 1], o); tx[i] = o.x; ty[i] = o.y; }
  const off = (x, y) => x < -M || x > W + M || y < -M || y > H + M;
  const sub = (ax, ay, bx, by, tax, tay, tbx, tby, dep) => {
    const dx = tbx - tax, dy = tby - tay, e = off(tax, tay) && off(tbx, tby) ? E * 10 : E;
    if (dx * dx + dy * dy <= e * e || dep > 10) return;
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    f(mx, my, o);
    const qx = o.x, qy = o.y;
    sub(ax, ay, mx, my, tax, tay, qx, qy, dep + 1);
    out.push(qx, qy);
    sub(mx, my, bx, by, qx, qy, tbx, tby, dep + 1);
  };
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    out.push(tx[i], ty[i]);
    sub(p[2 * i], p[2 * i + 1], p[2 * j], p[2 * j + 1], tx[i], ty[i], tx[j], ty[j], 0);
  }
  /* drop points that crowd together */
  const min2 = (E * 0.3) ** 2, res = [out[0], out[1]];
  let lx = out[0], ly = out[1];
  for (let i = 2; i < out.length; i += 2) {
    const dx = out[i] - lx, dy = out[i + 1] - ly;
    if (dx * dx + dy * dy >= min2) { res.push(out[i], out[i + 1]); lx = out[i]; ly = out[i + 1]; }
  }
  return new Float32Array(res);
}

class Tray {
  constructor(w, h, E) { this.w = w; this.h = h; this.E = E; this.drops = []; this.bg = WATER; }
  apply(f) { for (const d of this.drops) d.p = refine(d.p, f, this.E, this.w, this.h); }
  /* a drop of radius r at (cx,cy) pushes every point outward so the ink keeps its area */
  drop(cx, cy, r, c) {
    const r2 = r * r;
    this.apply((x, y, o) => { const dx = x - cx, dy = y - cy, s = Math.sqrt(1 + r2 / (dx * dx + dy * dy || 1e-9)); o.x = cx + dx * s; o.y = cy + dy * s; });
    const n = Math.max(24, Math.ceil(TAU * r / this.E)), p = new Float32Array(2 * n);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; p[2 * i] = cx + r * Math.cos(a); p[2 * i + 1] = cy + r * Math.sin(a); }
    this.drops.push({c, p});
  }
  /* a stylus moving from a to b drags nearby ink along; c is how far the pull reaches */
  stroke(ax, ay, bx, by, c) {
    const L = Math.hypot(bx - ax, by - ay);
    if (L < 0.01) return;
    const mx = (bx - ax) / L, my = (by - ay) / L, lu = -Math.LN2 / c;
    this.apply((x, y, o) => {
      let t = (x - ax) * mx + (y - ay) * my;
      t = t < 0 ? 0 : t > L ? L : t;
      const qx = ax + mx * t - x, qy = ay + my * t - y, k = L * Math.exp(lu * Math.sqrt(qx * qx + qy * qy));
      o.x = x + mx * k; o.y = y + my * k;
    });
  }
  drag(ax, ay, bx, by, c) {
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / (c * 0.45)));
    for (let i = 0; i < n; i++) this.stroke(ax + (bx - ax) * i / n, ay + (by - ay) * i / n, ax + (bx - ax) * (i + 1) / n, ay + (by - ay) * (i + 1) / n, c);
  }
  /* a comb of parallel tines, gap apart, moved z along their length (wavy if amp > 0) */
  comb(vert, gap, z, c, off, amp = 0, lam = 1) {
    const lu = -Math.LN2 / c;
    this.apply((x, y, o) => {
      let u = vert ? x - amp * Math.sin(TAU * y / lam) : y - amp * Math.sin(TAU * x / lam);
      let t = (u - off) / gap;
      t -= Math.floor(t);
      const k = z * (Math.exp(lu * t * gap) + Math.exp(lu * (1 - t) * gap));
      o.x = vert ? x : x + k; o.y = vert ? y + k : y;
    });
  }
  /* turn every circle around (cx,cy) by an angle that fades with distance */
  swirl(cx, cy, th, rho) {
    this.apply((x, y, o) => {
      const dx = x - cx, dy = y - cy, a = th * Math.exp(-Math.sqrt(dx * dx + dy * dy) / rho), cs = Math.cos(a), sn = Math.sin(a);
      o.x = cx + dx * cs - dy * sn; o.y = cy + dx * sn + dy * cs;
    });
  }
  /* forget inks pushed fully out of the tray; one that now covers all of it becomes the background */
  tidy() {
    const m = this.E * 10 + 4, W = this.w, H = this.h;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const p = this.drops[i].p;
      let outside = true;
      for (let k = 0; k < p.length; k += 2) { const x = p[k], y = p[k + 1]; if (x > -m && x < W + m && y > -m && y < H + m) { outside = false; break; } }
      if (!outside) continue;
      if (inside(p, W / 2, H / 2)) { this.bg = this.drops[i].c; this.drops.splice(0, i + 1); return; }
      this.drops.splice(i, 1);
    }
  }
  draw(ctx, s, ox = 0, oy = 0) {
    ctx.setTransform(s, 0, 0, s, ox, oy);
    ctx.fillStyle = this.bg;
    ctx.fillRect(0, 0, this.w, this.h);
    for (const d of this.drops) {
      const p = d.p;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      ctx.closePath();
      ctx.fillStyle = d.c;
      ctx.fill();
    }
  }
  snap() { return {bg: this.bg, d: this.drops.map(d => ({c: d.c, p: d.p.slice()}))}; }
  load(s) { this.bg = s.bg; this.drops = s.d.map(d => ({c: d.c, p: d.p.slice()})); }
}
function inside(p, x, y) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/* a pleasing opening pattern: rings of alternating ink and water at a few spots, a sprinkle, then a comb and a wave */
function steps(tr, rnd, inks) {
  const w = tr.w, h = tr.h, m = Math.min(w, h), list = [];
  /* one spot per cell of a loose grid, so the ink covers the whole tray */
  const k = Math.max(3, Math.round(w * h / (m * m) * 2.8)), cols = Math.max(1, Math.round(Math.sqrt(k * w / h))), rows = Math.ceil(k / cols), centres = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) centres.push([w * (i + 0.5 + (rnd() - 0.5) * 0.5) / cols, h * (j + 0.4 + (rnd() - 0.5) * 0.5) / rows]);
  centres.forEach(([cx, cy], ci) => {
    for (let i = 0; i < 8; i++) {
      const water = i % 2 === 1, c = water ? WATER : inks[(ci + (i >> 1)) % inks.length];
      const r = m * (water ? 0.07 : 0.16) * (1 - i * 0.04) * (0.85 + rnd() * 0.3);
      list.push({w: 4, f: () => tr.drop(cx + (rnd() - 0.5) * 4, cy + (rnd() - 0.5) * 4, r, c)});
    }
  });
  for (let i = 0; i < 10; i++) {
    const c = i % 3 === 2 ? WATER : inks[i % inks.length];
    list.push({w: 2, f: () => tr.drop(rnd() * w, rnd() * h, m * (0.02 + rnd() * 0.035), c)});
  }
  const N = 36, gap = m * 0.12, off = rnd() * gap;
  for (let i = 0; i < N; i++) list.push({w: i === N - 1 ? 20 : 0, f: () => tr.comb(true, gap, m * 0.25 / N, m * 0.035, off)});
  for (let i = 0; i < N; i++) list.push({w: 0, f: () => tr.comb(false, gap * 1.4, m * 0.22 / N, m * 0.04, off, m * 0.05, m * 0.5)});
  list.push({w: 0, f: () => tr.tidy()});
  return list;
}
const SETS = [['#0078bf', '#ff48b0', '#ffe800'], ['#00838a', '#ff6c2f', '#1d1d1b'], ['#0078bf', '#ffe800', '#1d1d1b'], ['#ff48b0', '#00838a', '#ffb511'], ['#3255a4', '#f15060', '#5ec8e5']];

S.pieces.marbling = {
  mini(cv) {
    let tr, ctx = cv.getContext('2d'), sz, queue = [], wait = 0, hold = 0, fade = 0, rnd = S.rng(S.seed());
    const reset = () => {
      sz = S.size(cv);
      tr = new Tray(sz.w, sz.h, 1.4);
      queue = steps(tr, rnd, SETS[Math.floor(rnd() * SETS.length)]);
      hold = 0; fade = 0; wait = 0;
      tr.draw(ctx, sz.d);
    };
    reset();
    return {
      frame() {
        if (queue.length) {
          if (wait > 0) { wait--; return; }
          const q = queue.shift();
          q.f(); wait = q.w;
          tr.draw(ctx, sz.d);
        } else if (hold < 180) hold++;
        else if (fade < 30) { fade++; tr.draw(ctx, sz.d); ctx.fillStyle = `rgba(247,243,234,${fade / 30})`; ctx.fillRect(0, 0, sz.w, sz.h); }
        else reset();
      },
      still() { while (queue.length) queue.shift().f(); tr.draw(ctx, sz.d); },
      resize() { reset(); }
    };
  },

  full(stage, tray) {
    const ui = S.ui, cv = S.h('canvas', {'aria-label': 'Marbling tray. Tap to drop ink, hold for a bigger drop, drag to rake it.'});
    stage.append(cv);
    const ctx = cv.getContext('2d');
    let sz = S.size(cv), tr = new Tray(sz.w, sz.h, 1.7), view = {s: 1, ox: 0, oy: 0};
    let ink = '#0078bf', water = true, flip = false, busy = false, dirty = true, hold = null;
    const undo = [];
    const keep = () => { undo.push(tr.snap()); if (undo.length > 15) undo.shift(); };

    /* the opening pattern plays out like a demo; any touch or button finishes it at once */
    let intro = steps(tr, S.rng(S.seed()), ['#0078bf', '#ff48b0', '#ffe800']), wait = 0;
    const finish = () => { while (intro.length) intro.shift().f(); dirty = true; };
    if (S.reduced) finish();

    const fitView = () => {
      sz = S.size(cv);
      const s = Math.min(sz.w / tr.w, sz.h / tr.h);
      view = {s, ox: (sz.w - tr.w * s) / 2, oy: (sz.h - tr.h * s) / 2};
      dirty = true;
    };
    new ResizeObserver(fitView).observe(stage);
    const toTray = e => { const [x, y] = S.at(cv, e); return [(x - view.ox) / view.s, (y - view.oy) / view.s]; };
    const m = () => Math.min(tr.w, tr.h);
    const radius = ms => m() * (0.025 + 0.15 * (1 - Math.exp(-ms / 700)));
    const nextColour = () => { if (!water) return ink; flip = !flip; return flip ? ink : WATER; };

    const draw = () => {
      if (intro.length) {
        if (wait > 0) wait--;
        else { const q = intro.shift(); q.f(); wait = q.w; dirty = true; }
      }
      if (dirty || hold) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#e9e4d8';
        ctx.fillRect(0, 0, cv.width, cv.height);
        tr.draw(ctx, view.s * sz.d, view.ox * sz.d, view.oy * sz.d);
        if (hold && !hold.moved) {
          const r = radius(performance.now() - hold.t0);
          ctx.beginPath();
          ctx.arc(hold.x, hold.y, r, 0, TAU);
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 1.5 / view.s;
          ctx.strokeStyle = 'rgba(29,29,27,.55)';
          ctx.stroke();
          ctx.setLineDash([]);
        }
        dirty = false;
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);

    cv.addEventListener('pointerdown', e => {
      finish();
      if (busy) return;
      cv.setPointerCapture(e.pointerId);
      const [x, y] = toTray(e);
      keep();
      hold = {x, y, lx: x, ly: y, t0: performance.now(), moved: false};
    });
    cv.addEventListener('pointermove', e => {
      if (!hold) return;
      const [x, y] = toTray(e);
      if (!hold.moved && Math.hypot(x - hold.x, y - hold.y) > 6) { hold.moved = true; hold.lx = hold.x; hold.ly = hold.y; }
      if (hold.moved) { tr.drag(hold.lx, hold.ly, x, y, m() * 0.025); hold.lx = x; hold.ly = y; dirty = true; }
    });
    const up = () => {
      if (!hold) return;
      if (!hold.moved) tr.drop(hold.x, hold.y, radius(performance.now() - hold.t0), nextColour());
      tr.tidy();
      hold = null;
      dirty = true;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);

    const run = (n, f) => {
      finish();
      if (busy) return;
      busy = true; keep();
      let i = 0;
      const step = () => { f(i, n); dirty = true; if (++i < n) requestAnimationFrame(step); else { tr.tidy(); busy = false; } };
      step();
    };
    /* each press of a comb goes the other way, so the pattern stays in the tray */
    const dir = {true: 1, false: 1};
    const comb = (vert, btn) => {
      if (busy) return;
      const z = dir[vert] * m() * 0.25 / 30;
      dir[vert] *= -1;
      btn.textContent = vert ? (dir[vert] > 0 ? 'Comb down' : 'Comb up') : (dir[vert] > 0 ? 'Comb right' : 'Comb left');
      run(30, () => tr.comb(vert, m() * 0.09, z, m() * 0.03, m() * 0.045));
    };
    const doUndo = () => { finish(); if (busy || !undo.length) return; tr.load(undo.pop()); dirty = true; };

    ui.group(tray, null, S.h('p', {class: 'hint'}, S.h('b', {}, 'Tap'), ' to drop ink. ', S.h('b', {}, 'Hold'), ' for a bigger drop. ', S.h('b', {}, 'Drag'), ' to pull it around.'));
    ui.group(tray, 'Ink', ui.inks(['blue', 'pink', 'yellow', 'teal', 'orange', 'black', 'red', 'green'], 'blue', id => { ink = S.ink(id).hex; flip = false; }),
      ui.row(ui.toggle('Water between drops', true, v => { water = v; flip = false; }, 'water')));
    ui.group(tray, 'Rake the whole tray', ui.row(
      ui.button('Comb down', e => comb(true, e.currentTarget), {id: 'comb-v'}),
      ui.button('Comb right', e => comb(false, e.currentTarget), {id: 'comb-h'}),
      ui.button('Wave', () => run(30, () => tr.comb(true, m() * 0.14, m() * 0.22 / 30, m() * 0.035, 0, m() * 0.06, m() * 0.45)), {id: 'wave'}),
      ui.button('Swirl', () => run(40, () => tr.swirl(tr.w / 2, tr.h / 2, 0.11, m() * 0.32)), {id: 'swirl'}),
      ui.button('Sprinkle', () => run(14, () => tr.drop(Math.random() * tr.w, Math.random() * tr.h, m() * (0.015 + Math.random() * 0.035), nextColour())), {id: 'sprinkle'})));
    ui.group(tray, 'Paper', ui.row(
      ui.button('Undo', doUndo, {id: 'undo', quiet: true}),
      ui.button('Clear the water', () => { finish(); if (busy) return; keep(); tr.drops = []; tr.bg = WATER; dirty = true; }, {id: 'clear', quiet: true}),
      ui.button('Save as PNG', () => S.save(cv, 'marbled-paper'), {id: 'save'})));
    addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); } });
  }
};
})();
