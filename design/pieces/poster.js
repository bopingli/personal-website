/* Poster press: two-colour risograph posters. Each ink is its own layer (solids plus halftone tints),
   the second drum lands a little off register, and grain gives the texture of stencil ink on uncoated paper. */
(() => {
const S = window.Studio;
const PAPER = [248, 245, 236];
const WORDS = ['MAKE THINGS', 'PLAY', 'NOISE', 'HELLO', 'INK', 'STUDIO', 'PAPER', 'SIGNAL', 'LOOP', 'DRAFT', 'OPEN LATE', 'NEW WORK'];
const PAIRS = [['blue', 'pink'], ['pink', 'yellow'], ['teal', 'orange'], ['mblue', 'yellow'], ['red', 'aqua'], ['black', 'yellow'], ['blue', 'orange'], ['green', 'pink']];
const TAU = Math.PI * 2;

const font = (c, size, weight = 900, stretch = 'normal') => {
  c.font = `${stretch === 'normal' ? '' : stretch + ' '}${weight} ${size}px Archivo, "Arial Black", sans-serif`;
  if ('fontStretch' in c) c.fontStretch = stretch;
};
/* font size that makes text fill a width (capped so its capitals fit a height) */
const fit = (c, text, w, h = 1e9, weight = 900, stretch = 'normal') => {
  font(c, 100, weight, stretch);
  return Math.min(w / Math.max(1, c.measureText(text).width) * 100, h / 0.73);
};
const lines = t => {
  const w = t.trim().split(/\s+/);
  if (w.length < 2) return [t.trim()];
  let best = 1, diff = 1e9;
  for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < diff) { diff = d; best = i; } }
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
};

/* compositions: each draws into two layers, l.s (solid) and l.t (halftone tint), in black */
const LAYOUTS = {
  giant(L, W, H, r, txt) {
    const [a, b] = r() < 0.5 ? L : [L[1], L[0]];
    b.s.beginPath(); b.s.arc(W * (0.5 + r() * 0.3), H * (0.25 + r() * 0.18), W * (0.36 + r() * 0.14), 0, TAU); b.s.fill();
    b.t.fillStyle = 'rgba(0,0,0,.38)'; b.t.fillRect(0, H * 0.7, W, H * 0.3);
    const ls = lines(txt), st = r() < 0.5 ? 'condensed' : 'normal';
    let y = H * 0.9;
    for (const ln of ls.slice().reverse()) {
      const size = fit(a.s, ln, W * 0.9, H * 0.3, 900, st);
      font(a.s, size, 900, st);
      a.s.fillText(ln, W * 0.05, y);
      y -= size * 0.8;
    }
  },
  stack(L, W, H, r, txt) {
    const word = txt.split(/\s+/)[0] || txt, st = r() < 0.5 ? 'extra-condensed' : 'condensed';
    const size = fit(L[0].s, word, W * 0.9, H, 900, st), lh = size * 0.78, n = Math.ceil(H / lh) + 1, k = Math.floor(r() * n);
    for (let i = 0; i < n; i++) {
      const l = L[(i + (k & 1)) % 2], c = i === k ? l.t : l.s;
      if (i === k) c.fillStyle = 'rgba(0,0,0,.5)';
      font(c, size, 900, st);
      c.fillText(word, W * 0.05 + (r() - 0.5) * W * 0.04, H * 0.07 + i * lh + size * 0.72);
      c.fillStyle = '#000';
    }
  },
  shapes(L, W, H, r, txt) {
    const cols = 3, rows = 4, cw = W * 0.9 / cols, ch = H * 0.72 / rows, x0 = W * 0.05, y0 = H * 0.05;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const l = L[r() < 0.5 ? 0 : 1], tint = r() < 0.25, c = tint ? l.t : l.s, x = x0 + i * cw, y = y0 + j * ch, m = Math.min(cw, ch);
      if (tint) c.fillStyle = 'rgba(0,0,0,.45)';
      const k = Math.floor(r() * 7), rot = Math.floor(r() * 4) * Math.PI / 2;
      c.save(); c.translate(x + cw / 2, y + ch / 2); c.rotate(rot); c.beginPath();
      if (k === 0) c.arc(0, 0, m * 0.48, 0, TAU);
      else if (k === 1) { c.arc(0, m * 0.24, m * 0.48, Math.PI, TAU); c.closePath(); }
      else if (k === 2) { c.moveTo(-m / 2, m / 2); c.arc(-m / 2, m / 2, m, -Math.PI / 2, 0); c.closePath(); }
      else if (k === 3) { c.moveTo(-m / 2, m / 2); c.lineTo(0, -m / 2); c.lineTo(m / 2, m / 2); c.closePath(); }
      else if (k === 4) c.rect(-m / 2, -m / 2, m, m);
      else if (k === 5) { c.arc(0, 0, m * 0.48, 0, TAU); c.arc(0, 0, m * 0.24, 0, TAU, true); }
      c.fill(); c.restore();
      c.fillStyle = '#000';
    }
    const size = fit(L[0].s, txt, W * 0.9, H * 0.13, 900, 'expanded');
    font(L[0].s, size, 900, 'expanded');
    L[0].s.fillText(txt, W * 0.05, H * 0.92);
  },
  sun(L, W, H, r, txt) {
    const [a, b] = r() < 0.5 ? L : [L[1], L[0]], cx = W / 2, cy = H * 0.4;
    const g = b.t.createRadialGradient(cx, cy, 0, cx, cy, W * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    b.t.fillStyle = g; b.t.fillRect(0, 0, W, H);
    a.s.beginPath(); a.s.arc(cx, cy, W * 0.19, 0, TAU); a.s.fill();
    const n = 20 + Math.floor(r() * 16);
    for (let i = 0; i < n; i++) {
      const t = i / n * TAU, w = TAU / n * 0.28;
      a.s.beginPath(); a.s.moveTo(cx + Math.cos(t - w) * W * 0.25, cy + Math.sin(t - w) * W * 0.25); a.s.lineTo(cx + Math.cos(t) * W * 0.47, cy + Math.sin(t) * W * 0.47); a.s.lineTo(cx + Math.cos(t + w) * W * 0.25, cy + Math.sin(t + w) * W * 0.25); a.s.fill();
    }
    const size = fit(a.s, txt, W * 0.9, H * 0.14, 900, 'expanded');
    font(a.s, size, 900, 'expanded');
    a.s.fillText(txt, W * 0.05, H * 0.92);
  },
  tall(L, W, H, r, txt) {
    const [a, b] = r() < 0.5 ? L : [L[1], L[0]];
    let y = H * 0.05;
    while (y < H) { const hh = H * (0.03 + r() * 0.09), c = r() < 0.2 ? b.t : b.s; if (c === b.t) c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(W * 0.38, y, W * 0.62, hh); c.fillStyle = '#000'; y += hh + H * (0.02 + r() * 0.05); }
    const size = fit(a.s, txt, H * 0.9, W * 0.42, 900, 'condensed');
    a.s.save(); a.s.translate(W * 0.05 + size * 0.73, H * 0.95); a.s.rotate(-Math.PI / 2);
    font(a.s, size, 900, 'condensed'); a.s.fillText(txt, 0, 0); a.s.restore();
  },
  echo(L, W, H, r, txt) {
    const [a, b] = r() < 0.5 ? L : [L[1], L[0]], ls = lines(txt), st = 'normal';
    const size = Math.min(...ls.map(ln => fit(a.s, ln, W * 0.86, H * 0.2, 900, st))), d = W * 0.025;
    ls.forEach((ln, i) => {
      const y = H * 0.5 + (i - (ls.length - 1) / 2) * size * 0.9 + size * 0.36;
      font(a.s, size, 900, st); a.s.fillText(ln, W * 0.07, y);
      font(b.s, size, 900, st); b.s.lineWidth = size * 0.035; b.s.strokeText(ln, W * 0.07 + d, y + d);
      font(b.t, size, 900, st); b.t.fillStyle = 'rgba(0,0,0,.5)'; b.t.fillText(ln, W * 0.07 - d, y - d); b.t.fillStyle = '#000';
    });
    for (let i = 0; i < 3; i++) b.s.fillRect(W * 0.07, H * (0.12 + i * 0.03), W * (0.3 + r() * 0.5), H * 0.008);
  }
};
const NAMES = Object.keys(LAYOUTS);

/* grain for a size, cached: ink density, fine grain and bare specks for each drum */
const grainCache = new Map();
function grain(W, H) {
  const k = W + 'x' + H;
  if (grainCache.has(k)) return grainCache.get(k);
  const f = W / 900, mk = seed => {
    const n1 = S.noise(seed), n2 = S.noise(seed + 1), n3 = S.noise(seed + 2), g = new Float32Array(W * H);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const speck = n2(x * 0.42 / f, y * 0.42 / f), dens = 0.9 + 0.1 * n3(x / (110 * f), y / (110 * f));
      g[i] = dens * (0.82 + 0.18 * n1(x * 0.9 / f, y * 0.9 / f)) * (speck > 0.8 ? 0.25 : 1);
    }
    return g;
  };
  const pn = S.noise(7), paper = new Float32Array(W * H);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) paper[i] = 0.985 + 0.015 * pn(x * 0.6 / f, y * 0.25 / f);
  const g = {a: mk(11), b: mk(23), paper};
  if (grainCache.size > 3) grainCache.clear();
  grainCache.set(k, g);
  return g;
}

/* pull one print onto canvas cv */
function print(cv, o) {
  const W = cv.width, H = cv.height, rnd = S.rng(o.seed);
  const L = [0, 1].map(() => {
    const mkc = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', {willReadFrequently: true}); x.fillStyle = x.strokeStyle = '#000'; return x; };
    return {s: mkc(), t: mkc()};
  });
  /* the printable area stops short of the paper's edge */
  const M = Math.round(W * 0.035);
  const mis = o.misreg * W / 900, dx = (rnd() - 0.5) * 2 * mis, dy = (rnd() - 0.5) * 2 * mis, rot = (rnd() - 0.5) * 0.004 * o.misreg / 4;
  L.forEach((l, i) => [l.s, l.t].forEach(c => {
    c.beginPath(); c.rect(M, M, W - 2 * M, H - 2 * M); c.clip();
    if (i === 1) { c.translate(W / 2 + dx, H / 2 + dy); c.rotate(rot); c.translate(-W / 2, -H / 2); }
  }));
  const name = o.layout && LAYOUTS[o.layout] ? o.layout : NAMES[Math.floor(rnd() * NAMES.length)];
  LAYOUTS[name](L, W, H, rnd, (o.text || ' ').toUpperCase());
  /* imprint along the foot */
  const fs = Math.max(9, W / 52);
  L[0].s.font = `600 ${fs}px "Instrument Sans", sans-serif`;
  L[0].s.fillText('design.boping.li', M + fs * 0.6, H - M - fs * 0.7);
  const no = 'No. ' + (o.seed % 1000);
  L[0].s.fillText(no, W - M - fs * 0.6 - L[0].s.measureText(no).width, H - M - fs * 0.7);

  const data = L.map(l => [l.s.getImageData(0, 0, W, H).data, l.t.getImageData(0, 0, W, H).data]);
  const ctx = cv.getContext('2d'), out = ctx.createImageData(W, H), d = out.data, G = grain(W, H);
  const A = S.rgb(S.ink(o.a).hex).map(v => 1 - v / 255), B = S.rgb(S.ink(o.b).hex).map(v => 1 - v / 255);
  const cell = Math.max(3.2, W / 120), gr = o.grain / 100, ka = Math.cos(0.26), sa = Math.sin(0.26), kb = Math.cos(1.31), sb = Math.sin(1.31), k2 = TAU / cell, edge = cell * 0.55;
  const dot = (x, y, c, s, t) => { const u = (x * c + y * s) * k2, v = (y * c - x * s) * k2, th = 0.5 - 0.25 * (Math.cos(u) + Math.cos(v)), e = (t - th) * edge + 0.5; return e < 0 ? 0 : e > 1 ? 1 : e; };
  const [sA, tA] = data[0], [sB, tB] = data[1];
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const j = i * 4;
    let a = sA[j + 3] / 255, b = sB[j + 3] / 255;
    if (tA[j + 3]) a = Math.max(a, dot(x, y, ka, sa, tA[j + 3] / 255));
    if (tB[j + 3]) b = Math.max(b, dot(x, y, kb, sb, tB[j + 3] / 255));
    a *= 1 - gr + gr * G.a[i]; b *= 1 - gr + gr * G.b[i];
    const p = G.paper[i];
    d[j] = PAPER[0] * p * (1 - a * A[0]) * (1 - b * B[0]);
    d[j + 1] = PAPER[1] * p * (1 - a * A[1]) * (1 - b * B[1]);
    d[j + 2] = PAPER[2] * p * (1 - a * A[2]) * (1 - b * B[2]);
    d[j + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return name;
}
const fontsReady = () => document.fonts ? Promise.all([document.fonts.load('900 100px Archivo'), document.fonts.load('600 20px "Instrument Sans"')]).catch(() => {}) : Promise.resolve();

S.pieces.poster = {
  aspect: 3 / 4,
  print,
  mini(cv) {
    const rnd = S.rng(S.seed()), buf = document.createElement('canvas'), ctx = cv.getContext('2d');
    let sz, t = 0, slide = 1, ready = false, i = Math.floor(rnd() * WORDS.length);
    const pull = () => {
      sz = S.size(cv);
      buf.width = cv.width; buf.height = cv.height;
      const pair = PAIRS[Math.floor(rnd() * PAIRS.length)];
      print(buf, {text: WORDS[i++ % WORDS.length], a: pair[0], b: pair[1], seed: S.seed(), misreg: 3, grain: 80});
      slide = 0;
    };
    fontsReady().then(() => { ready = true; pull(); });
    return {
      frame() {
        if (!ready) return;
        if (slide < 1) {
          slide = Math.min(1, slide + 0.045);
          const e = 1 - (1 - slide) ** 3;
          ctx.drawImage(buf, 0, (e - 1) * cv.height);
        } else if (++t > 170) { t = 0; pull(); }
      },
      still() { if (ready) ctx.drawImage(buf, 0, 0); else fontsReady().then(() => { pull(); ctx.drawImage(buf, 0, 0); }); },
      resize() { if (ready) pull(); }
    };
  },

  full(stage, tray) {
    const ui = S.ui, h = S.h, q = new URLSearchParams(location.hash.slice(1));
    stage.classList.add('bare');
    const cv = h('canvas', {'aria-label': 'Poster'});
    stage.append(cv);
    const o = {text: (q.get('w') || 'MAKE THINGS').slice(0, 28), a: 'blue', b: 'pink', seed: +q.get('n') || S.seed(), misreg: 3, grain: 80, layout: q.get('l') || ''};
    if (S.inks.some(k => k.id === q.get('a'))) o.a = q.get('a');
    if (S.inks.some(k => k.id === q.get('b'))) o.b = q.get('b');
    if (!LAYOUTS[o.layout]) o.layout = '';
    let timer = 0, ready = false;
    const place = () => {
      const W = stage.clientWidth, H = stage.clientHeight, w = Math.min(W, H * 0.75);
      cv.style.cssText = `width:${w}px;height:${w / 0.75}px;left:${(W - w) / 2}px;top:${(H - w / 0.75) / 2}px;right:auto;bottom:auto`;
      S.size(cv);
    };
    const go = () => {
      if (!ready) return;
      const name = print(cv, o);
      layouts.set(o.layout || '');
      cv.setAttribute('aria-label', `Two-colour poster reading ${o.text}, in ${S.ink(o.a).name} and ${S.ink(o.b).name}, ${name} layout`);
      history.replaceState(null, '', '#' + new URLSearchParams({w: o.text, a: o.a, b: o.b, n: o.seed, l: o.layout}));
    };
    const soon = () => { clearTimeout(timer); timer = setTimeout(go, 90); };

    const input = h('input', {type: 'text', id: 'words', value: o.text, maxlength: 28, 'aria-label': 'Words on the poster', autocomplete: 'off', spellcheck: 'false'});
    input.addEventListener('input', () => { o.text = input.value || ' '; soon(); });
    ui.group(tray, 'Your words', input, ui.row(ui.button('Print another', () => { o.seed = S.seed(); go(); }, {id: 'again'})));
    const layouts = ui.pick([{v: '', label: 'Any'}, ...NAMES.map(n => ({v: n, label: n[0].toUpperCase() + n.slice(1)}))], o.layout, v => { o.layout = v; go(); });
    ui.group(tray, 'Layout', layouts);
    const inks = ['blue', 'pink', 'yellow', 'orange', 'teal', 'red', 'mblue', 'aqua', 'green', 'black'];
    ui.group(tray, 'First drum', ui.inks(inks, o.a, v => { o.a = v; go(); }));
    ui.group(tray, 'Second drum', ui.inks(inks, o.b, v => { o.b = v; go(); }));
    ui.group(tray, 'Press', ui.slider({label: 'Off register', id: 'misreg', min: 0, max: 10, value: o.misreg, fmt: v => v ? v + ' px' : 'none', onInput: v => { o.misreg = v; soon(); }}),
      ui.slider({label: 'Grain', id: 'grain', min: 0, max: 100, value: o.grain, fmt: v => v + '%', onInput: v => { o.grain = v; soon(); }}));
    ui.group(tray, null, ui.row(ui.button('Save as PNG', () => S.save(cv, 'riso-' + o.text.toLowerCase().replace(/[^a-z0-9]+/g, '-')), {id: 'save'})));

    new ResizeObserver(() => { place(); go(); }).observe(stage);
    fontsReady().then(() => { ready = true; place(); go(); });
  }
};
})();
