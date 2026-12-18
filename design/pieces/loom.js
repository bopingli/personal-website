/* Loom: an elementary cellular automaton woven as cloth.
   Each row is one generation. Where a cell is on, the warp thread (running down) passes over;
   where it is off, the weft thread (running across) shows. */
(() => {
const S = window.Studio;
const PAIRS = [['blue', 'yellow'], ['pink', 'teal'], ['black', 'orange'], ['red', 'aqua'], ['mblue', 'sun'], ['green', 'pink'], ['teal', 'yellow'], ['black', 'pink']];
const GOOD = [30, 90, 110, 150, 45, 73, 105, 18, 57, 225, 60, 122, 126, 137, 169, 26, 22, 161, 129, 54];
const WOOD = '#c99560';

const step = (row, rule) => {
  const n = row.length, out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (rule >> (row[(i - 1 + n) % n] << 2 | row[i] << 1 | row[(i + 1) % n])) & 1;
  return out;
};
const seedRow = (n, kind, rnd) => {
  const r = new Uint8Array(n);
  if (kind === 'one') r[n >> 1] = 1;
  else for (let i = 0; i < n; i++) r[i] = rnd() < (kind === 'sparse' ? 0.1 : 0.5) ? 1 : 0;
  return r;
};

/* thread tiles, drawn once per size and colour. weft: 0 plain, 1 shadow left, 2 shadow right, 3 both.
   warp: 0 runs on, 1 dips under at the top, 2 at the bottom, 3 both */
const mk = s => { const c = document.createElement('canvas'); c.width = c.height = s; return c; };
function weftTile(s, col, v) {
  const c = mk(s), x = c.getContext('2d');
  x.fillStyle = col; x.fillRect(0, 0, s, s);
  const g = x.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.2, 'rgba(0,0,0,.04)'); g.addColorStop(0.4, 'rgba(255,255,255,.3)');
  g.addColorStop(0.62, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  x.strokeStyle = 'rgba(255,255,255,.17)'; x.lineWidth = Math.max(1, s * 0.07);
  for (let i = -s; i < s * 2; i += s / 2.6) { x.beginPath(); x.moveTo(i, s * 0.12); x.lineTo(i + s * 0.3, s * 0.88); x.stroke(); }
  const side = (x0, x1) => { const g2 = x.createLinearGradient(x0, 0, x1, 0); g2.addColorStop(0, 'rgba(0,0,0,.42)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g2; x.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), s); };
  if (v & 1) side(0, s * 0.32);
  if (v & 2) side(s, s * 0.68);
  return c;
}
function warpTile(s, col, v) {
  const c = mk(s), x = c.getContext('2d'), m = Math.max(1, s * 0.08), w = s - 2 * m;
  x.fillStyle = 'rgba(0,0,0,.38)'; x.fillRect(0, 0, m, s); x.fillRect(s - m, 0, m, s);
  x.save();
  x.beginPath();
  const top = v & 1 ? s * 0.04 : -2, bot = v & 2 ? s * 0.96 : s + 2, r = w * 0.42;
  x.roundRect ? x.roundRect(m, top, w, bot - top, [v & 1 ? r : 0, v & 1 ? r : 0, v & 2 ? r : 0, v & 2 ? r : 0]) : x.rect(m, top, w, bot - top);
  x.clip();
  x.fillStyle = col; x.fillRect(0, 0, s, s);
  const g = x.createLinearGradient(m, 0, s - m, 0);
  g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.22, 'rgba(0,0,0,.02)'); g.addColorStop(0.42, 'rgba(255,255,255,.32)');
  g.addColorStop(0.64, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.48)');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = Math.max(1, s * 0.07);
  for (let i = -s; i < s * 2; i += s / 2.6) { x.beginPath(); x.moveTo(s * 0.12, i); x.lineTo(s * 0.88, i + s * 0.3); x.stroke(); }
  const end = (y0, y1) => { const g2 = x.createLinearGradient(0, y0, 0, y1); g2.addColorStop(0, 'rgba(0,0,0,.5)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g2; x.fillRect(0, Math.min(y0, y1), s, Math.abs(y1 - y0)); };
  if (v & 1) end(0, s * 0.4);
  if (v & 2) end(s, s * 0.6);
  x.restore();
  return c;
}
const tileCache = new Map();
const tiles = (s, hex, warp) => {
  const k = s + hex + warp;
  if (!tileCache.has(k)) tileCache.set(k, [0, 1, 2, 3].map(v => (warp ? warpTile : weftTile)(s, hex, v)));
  return tileCache.get(k);
};

/* rows of cells plus the weft colour each row was woven with */
class Cloth {
  constructor(cols, rule, first, weft) { this.cols = cols; this.rule = rule; this.rows = [first]; this.wefts = [weft]; }
  grow(weft) { this.rows.push(step(this.rows[this.rows.length - 1], this.rule)); this.wefts.push(weft); }
  redo(from) { for (let r = from + 1; r < this.rows.length; r++) this.rows[r] = step(this.rows[r - 1], this.rule); }
  /* draw rows; prog (0..1) reveals the newest row from one side, like a shuttle pass */
  draw(ctx, s, W, H, warpHex, prog = 1, rtl = false, bottom = false) {
    const R = this.rows, n = R.length, cols = this.cols, wp = tiles(s, warpHex, true);
    const fit = Math.ceil(H / s), start = bottom ? Math.max(0, n - fit - 1) : 0, limNew = Math.round(prog * cols);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#2a2622';
    ctx.fillRect(0, 0, W, H);
    for (let r = start; r < n; r++) {
      const y = bottom && n > fit ? H - (n - r) * s : r * s, row = R[r], up = R[r - 1], dn = R[r + 1], wf = tiles(s, this.wefts[r], false), newest = r === n - 1;
      if (y > H || y + s < 0) continue;
      const lim = newest ? limNew : cols;
      if (newest && lim < cols) for (let k = lim; k < cols; k++) ctx.drawImage(wp[0], (rtl ? cols - 1 - k : k) * s, y);
      for (let k = 0; k < lim; k++) {
        const c = rtl ? cols - 1 - k : k, x = c * s;
        if (row[c]) {
          ctx.drawImage(wf[0], x, y);
          const below = dn && dn[c] && (r + 1 < n - 1 || this.shown(c, limNew, rtl));
          ctx.drawImage(wp[(up && up[c] ? 0 : 1) | (below ? 0 : 2)], x, y);
        } else ctx.drawImage(wf[(row[(c - 1 + cols) % cols] ? 1 : 0) | (row[(c + 1) % cols] ? 2 : 0)], x, y);
      }
    }
    /* the warp threads hang on below the cloth until they are woven */
    if (!(bottom && n > fit)) for (let y = n * s; y < H; y += s) for (let c = 0; c < cols; c++) ctx.drawImage(wp[0], c * s, y);
    return {fit, y: bottom && n > fit ? H - s : (n - 1) * s};
  }
  shown(c, lim, rtl) { return rtl ? c >= this.cols - lim : c < lim; }
}

function shuttle(ctx, x, y, s, weftHex, rtl) {
  const L = s * 3.4, h = s * 0.95;
  ctx.save();
  ctx.translate(x, y + s / 2);
  if (rtl) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath(); ctx.ellipse(s * 0.25, s * 0.35, L / 2, h / 2, 0, 0, 7); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-L / 2, 0); ctx.quadraticCurveTo(-L / 4, -h / 2, 0, -h / 2); ctx.quadraticCurveTo(L / 4, -h / 2, L / 2, 0);
  ctx.quadraticCurveTo(L / 4, h / 2, 0, h / 2); ctx.quadraticCurveTo(-L / 4, h / 2, -L / 2, 0); ctx.closePath();
  ctx.fillStyle = WOOD; ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.08); ctx.strokeStyle = '#7a4c22'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-L * 0.3, -h * 0.32, L * 0.6, h * 0.12);
  ctx.fillStyle = weftHex; ctx.fillRect(-L * 0.18, -h * 0.22, L * 0.36, h * 0.44);
  ctx.restore();
}

S.pieces.loom = {
  mini(cv) {
    const ctx = cv.getContext('2d'), rnd = S.rng(S.seed());
    let sz, s, cloth, warp, weftHexes, prog = 0, rtl = false, age = 0;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const setup = () => {
      sz = S.size(cv);
      s = Math.max(6, Math.round(8 * sz.d));
      const pair = pick(PAIRS);
      warp = S.ink(pair[0]).hex;
      weftHexes = [S.ink(pair[1]).hex, ...S.inks.filter(k => k.hex !== warp).map(k => k.hex)];
      const cols = Math.ceil(sz.W / s);
      cloth = new Cloth(cols, pick(GOOD), seedRow(cols, rnd() < 0.4 ? 'one' : 'random', rnd), weftHexes[0]);
      prog = 1; age = 0;
    };
    /* the cloth is drawn whole once per row into a buffer; each frame only covers the part of the
       newest row the shuttle hasn't reached yet, which keeps this preview cheap */
    const buf = document.createElement('canvas'), bctx = buf.getContext('2d');
    let at = null;
    const bake = () => {
      if (buf.width !== sz.W || buf.height !== sz.H) { buf.width = sz.W; buf.height = sz.H; }
      at = cloth.draw(bctx, s, sz.W, sz.H, warp, 1, rtl, true);
    };
    setup();
    return {
      frame() {
        prog += 0.14;
        if (prog >= 1) {
          prog = 0; rtl = !rtl; age++;
          if (age % 70 === 0) { cloth.rule = pick(GOOD); }
          cloth.grow(age % 70 < 35 ? weftHexes[0] : weftHexes[1 + (Math.floor(age / 70) % 3)]);
          if (cloth.rows.length > 400) { cloth.rows.splice(0, 200); cloth.wefts.splice(0, 200); }
          bake();
        }
        if (!at) bake();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(buf, 0, 0);
        const cols = cloth.cols, lim = Math.round(Math.min(1, prog) * cols), wp = tiles(s, warp, true);
        if (lim < cols) {
          ctx.fillStyle = '#2a2622';
          ctx.fillRect(rtl ? 0 : lim * s, at.y, (cols - lim) * s, s);
          for (let k = lim; k < cols; k++) ctx.drawImage(wp[0], (rtl ? cols - 1 - k : k) * s, at.y);
        }
        shuttle(ctx, (rtl ? 1 - prog : prog) * sz.W, at.y, s, cloth.wefts[cloth.wefts.length - 1], rtl);
      },
      still() { for (let i = 0; i < 60; i++) cloth.grow(weftHexes[0]); cloth.draw(ctx, s, sz.W, sz.H, warp, 1, false, true); },
      resize() { setup(); at = null; }
    };
  },

  full(stage, tray) {
    const ui = S.ui, h = S.h, cv = h('canvas', {'aria-label': 'Woven cloth. Tap a stitch to flip it.'});
    stage.append(cv);
    stage.style.background = '#2a2622';
    const ctx = cv.getContext('2d');
    let rule = 30, pair = PAIRS[0], seedKind = 'one', size = 12, keep = false, sz, s, cloth, prog = 1, rtl = false, raf = 0, weaving = false;
    const q = new URLSearchParams(location.hash.slice(1));
    if (+q.get('rule') >= 0 && +q.get('rule') <= 255 && q.get('rule') !== null) rule = +q.get('rule');
    const rnd = S.rng(S.seed());

    const fresh = () => {
      sz = S.size(cv);
      s = Math.max(4, Math.round(size * sz.d));
      const cols = Math.ceil(sz.W / s);
      cloth = new Cloth(cols, rule, seedRow(cols, seedKind, rnd), S.ink(pair[1]).hex);
    };
    const paint = () => {
      const at = cloth.draw(ctx, s, sz.W, sz.H, S.ink(pair[0]).hex, weaving ? prog : 1, rtl, keep);
      if (weaving && prog < 1) shuttle(ctx, (rtl ? 1 - prog : prog) * sz.W, at.y, s, S.ink(pair[1]).hex, rtl);
      return at;
    };
    const full = () => cloth.rows.length * s >= sz.H + s;
    /* weave row by row; stops when the sheet is full unless "Keep weaving" is on */
    const weave = () => {
      cancelAnimationFrame(raf);
      weaving = true; prog = 1;
      const tick = () => {
        prog += 0.12;
        if (prog >= 1) {
          if (full() && !keep) { weaving = false; paint(); playBtn.textContent = 'Weave again'; return; }
          prog = 0; rtl = !rtl; cloth.grow(S.ink(pair[1]).hex);
          if (cloth.rows.length > 600) { cloth.rows.splice(0, 300); cloth.wefts.splice(0, 300); }
        }
        paint();
        raf = requestAnimationFrame(tick);
      };
      playBtn.textContent = 'Pause';
      tick();
    };
    const stop = () => { cancelAnimationFrame(raf); weaving = false; paint(); playBtn.textContent = full() ? 'Weave again' : 'Keep going'; };
    /* fill the sheet at once (used after edits) */
    const instant = () => { cancelAnimationFrame(raf); weaving = false; while (!full()) cloth.grow(S.ink(pair[1]).hex); paint(); playBtn.textContent = 'Weave again'; };
    const rebuild = () => { const n = cloth ? cloth.rows.length : 0; fresh(); while (cloth.rows.length < n || !full()) cloth.grow(S.ink(pair[1]).hex); paint(); };

    cv.addEventListener('pointerdown', e => {
      const [x, y] = S.at(cv, e), c = Math.floor(x * sz.d / s);
      const n = cloth.rows.length, fit = Math.ceil(sz.H / s);
      const r = keep && n > fit ? n - Math.ceil((sz.H - y * sz.d) / s) : Math.floor(y * sz.d / s);
      if (r < 0 || r >= n || c < 0 || c >= cloth.cols) return;
      if (weaving) stop();
      cloth.rows[r][c] ^= 1;
      cloth.redo(r);
      paint();
    });

    /* rule: number, eight-case truth table, presets */
    const num = h('output', {class: 'rule-n', id: 'rule-n'}, String(rule));
    const cases = h('div', {class: 'cases', role: 'group', 'aria-label': 'Rule table'});
    for (let k = 7; k >= 0; k--) {
      const b = h('button', {class: 'case', type: 'button', 'data-k': k});
      b.innerHTML = `<span class="in">${[4, 2, 1].map(m => `<i class="${k & m ? 'on' : ''}"></i>`).join('')}</span><span class="out"><i></i></span>`;
      cases.append(b);
    }
    const showRule = () => {
      num.textContent = rule;
      cases.querySelectorAll('.case').forEach(b => {
        const k = +b.dataset.k, on = (rule >> k) & 1, pat = [4, 2, 1].map(m => k & m ? 'on' : 'off').join(', ');
        b.querySelector('.out i').className = on ? 'on' : '';
        b.setAttribute('aria-pressed', !!on);
        b.setAttribute('aria-label', `${pat} becomes ${on ? 'on' : 'off'}`);
      });
      presets.set(rule);
      history.replaceState(null, '', '#rule=' + rule);
    };
    const setRule = v => { rule = (v + 256) % 256; cloth.rule = rule; cloth.redo(0); showRule(); if (!weaving) paint(); };
    cases.addEventListener('click', e => { const b = e.target.closest('.case'); if (b) setRule(rule ^ (1 << +b.dataset.k)); });
    const presets = ui.pick([30, 90, 110, 150, 45, 73, 105, 18].map(v => ({v, label: String(v)})), rule, v => setRule(+v));

    const playBtn = ui.button('Pause', () => weaving ? stop() : (full() && !keep ? (fresh(), weave()) : weave()), {id: 'play'});
    ui.group(tray, null, h('p', {class: 'hint'}, h('b', {}, 'Tap a stitch'), ' to flip it; everything below re-weaves.'),
      ui.row(playBtn, ui.button('Fill at once', instant, {id: 'instant', quiet: true})));
    ui.group(tray, 'Rule', h('div', {class: 'rule-row'}, ui.button('−', () => setRule(rule - 1), {id: 'rule-dn', title: 'Previous rule'}), num, ui.button('+', () => setRule(rule + 1), {id: 'rule-up', title: 'Next rule'})), cases, presets);
    ui.group(tray, 'First row', ui.pick([{v: 'one', label: 'One thread'}, {v: 'random', label: 'Random'}, {v: 'sparse', label: 'Sparse'}], seedKind, v => { seedKind = v; fresh(); weave(); }));
    ui.group(tray, 'Thread colours', ui.pick(PAIRS.map((p, i) => ({v: i, aria: S.ink(p[0]).name + ' warp, ' + S.ink(p[1]).name + ' weft', title: S.ink(p[0]).name + ' × ' + S.ink(p[1]).name, style: `--c:linear-gradient(90deg,${S.ink(p[0]).hex} 50%,${S.ink(p[1]).hex} 50%)`})), 0, v => {
      pair = PAIRS[+v];
      cloth.wefts = cloth.wefts.map(() => S.ink(pair[1]).hex);
      if (!weaving) paint();
    }, 'swatch'));
    ui.group(tray, 'Thread size', ui.slider({label: 'Thickness', id: 'size', min: 5, max: 24, value: size, fmt: v => v + ' px', onInput: v => { size = v; rebuild(); }}),
      ui.row(ui.toggle('Keep weaving', false, v => { keep = v; if (v && !weaving) weave(); }, 'keep')));
    ui.group(tray, null, ui.row(ui.button('Save as PNG', () => S.save(cv, 'woven-rule-' + rule), {id: 'save'})));
    tray.insertAdjacentHTML('beforeend', `<style>
.rule-row{display:flex;align-items:center;gap:10px;margin-bottom:10px}.rule-n{font:800 30px/1 Archivo,sans-serif;font-stretch:75%;min-width:2.4em;text-align:center}
.cases{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-bottom:10px}
.case{display:grid;justify-items:center;gap:4px;padding:7px 4px 6px;min-height:44px;border:1.5px solid rgba(29,29,27,.3);border-radius:8px;background:#fff;cursor:pointer;transition:transform .08s}
.case:hover{transform:translateY(-1px)}.case:active{transform:translateY(1px)}
.case i{display:block;width:11px;height:11px;border:1.5px solid var(--ink);background:#fff}.case i.on{background:var(--ink)}
.case .in{display:flex;gap:2px}.case .out i{width:13px;height:13px;border-color:var(--ink)}.case .out i.on{background:#ff48b0;border-color:#ff48b0}
</style>`);

    let lastW = 0, lastH = 0;
    new ResizeObserver(() => {
      if (stage.clientWidth === lastW && stage.clientHeight === lastH) return;
      const first = !lastW;
      lastW = stage.clientWidth; lastH = stage.clientHeight;
      if (first) { fresh(); showRule(); S.reduced ? instant() : weave(); } else rebuild();
    }).observe(stage);
  }
};
})();
