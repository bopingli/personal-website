const $ = id => document.getElementById(id);
const CARD = { long: 85.6, short: 53.98, corner: 3.18 };   // ISO/IEC 7810 ID-1
const BLADE = 45;                                          // mm wide, when there is room
const canvas = $('blade'), note = $('note');
let mm = 0, unsaved = false;

function safe() {
  const s = getComputedStyle(document.body), n = k => parseFloat(s[k]) || 0;
  return { top: n('paddingTop'), right: n('paddingRight'), bottom: n('paddingBottom'), left: n('paddingLeft') };
}

/* ---------- the ruler ---------- */
function draw() {
  const now = Scale.get();
  mm = now.mm;
  const W = innerWidth, H = innerHeight, inset = safe();
  const upright = H > W;                       // run along the longer side
  const len = upright ? H : W, across = upright ? W : H;
  const full = across < (BLADE + 40) * mm;     // small screens: blade fills it
  const wide = full ? across : BLADE * mm;
  const start = full ? 0 : Math.round((across - wide) / 2);
  const zero = (upright ? inset.top : inset.left) + 5 * mm;

  const r = devicePixelRatio || 1;
  canvas.width = Math.round(W * r); canvas.height = Math.round(H * r);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);

  // a = along the ruler, b = across it, both in CSS px; snapped to device px
  const px = v => Math.round(v * r);
  const box = (a, b, la, lb, fill) => {
    c.fillStyle = fill;
    const a0 = px(a), b0 = px(b), a1 = Math.max(a0 + 1, px(a + la)), b1 = Math.max(b0 + 1, px(b + lb));
    upright ? c.fillRect(b0, a0, b1 - b0, a1 - a0) : c.fillRect(a0, b0, a1 - a0, b1 - b0);
  };
  const lowPad = upright ? inset.left : inset.top, highPad = upright ? inset.right : inset.bottom;
  const low = start + (full ? lowPad : 0), high = start + wide - (full ? highPad : 0);

  box(0, start, len, wide, '#ffd400');
  // steel hook; its inner edge is zero
  box(0, start, zero, wide, '#c9ced1');
  box(zero - .6 * mm, start, .6 * mm, wide, '#8d9498');

  const line = Math.max(1 / r, .16 * mm), size = 6 * mm;
  c.textBaseline = 'middle';
  const tick = (at, depth, fromLow, colour, w = line) =>
    box(zero + at * mm - w / 2, fromLow ? low : high - depth * mm, w, depth * mm, colour);
  const label = (text, at, fromLow, colour) => {
    const a = zero + at * mm;
    if (a + size * .55 > len) return;
    c.fillStyle = colour;
    c.font = `700 ${size * r}px "Saira Extra Condensed", "Arial Narrow", sans-serif`;
    const gap = 9.6 * mm;
    if (upright) {
      c.textAlign = fromLow ? 'left' : 'right';
      c.fillText(text, px(fromLow ? low + gap : high - gap), px(a));
    } else {
      c.textAlign = 'center';
      c.fillText(text, px(a), px(fromLow ? low + gap + size * .42 : high - gap - size * .42));
    }
  };
  const INK = '#141414', RED = '#b3122a', end = (len - zero) / mm;
  for (let i = 0; i <= end; i++) {
    tick(i, i % 10 === 0 ? 8.5 : i % 5 === 0 ? 6 : 4, true, INK, i % 10 === 0 ? line * 1.6 : line);
    if (i && i % 10 === 0) label(String(i / 10), i, true, INK);
  }
  for (let i = 0; i * 25.4 / 16 <= end; i++) {
    const d = i % 16 === 0 ? 8.5 : i % 8 === 0 ? 7 : i % 4 === 0 ? 5.5 : i % 2 === 0 ? 4 : 2.8;
    tick(i * 25.4 / 16, d, false, RED, i % 16 === 0 ? line * 1.6 : line);
    if (i && i % 16 === 0) label(String(i / 16), i * 25.4 / 16, false, RED);
  }
  // units, tucked beside zero
  c.font = `700 ${3.4 * mm * r}px "Saira Extra Condensed", "Arial Narrow", sans-serif`;
  c.textAlign = 'left';
  for (const [t, fromLow, col] of [['cm', true, INK], ['in', false, RED]]) {
    c.fillStyle = col;
    if (upright) { c.textAlign = fromLow ? 'left' : 'right'; c.fillText(t, px(fromLow ? low + 9.6 * mm : high - 9.6 * mm), px(zero + 2.4 * mm)); }
    else c.fillText(t, px(zero + 1.2 * mm), px(fromLow ? low + 11 * mm : high - 11 * mm));
  }

  $('status').textContent = now.from === 'card'
    ? (unsaved ? 'Matched to your card, but this browser won’t remember it.' : 'Matched to your card on this screen.')
    : now.from === 'device' ? `Estimated for ${now.name}. It should be close.` : 'This is a rough guess for your screen.';
  $('open').textContent = now.from === 'card' ? 'Match again' : 'Make it exact with a bank card';

  if (full && upright) {                       // little room: say it short
    $('status').textContent = now.from !== 'card' ? 'Estimated size' : unsaved ? 'Matched, for this visit only' : 'Matched to your card';
    $('open').textContent = now.from === 'card' ? 'Match again' : 'Match a bank card';
  }

  // where the note goes: the blade's empty middle, or under the blade
  note.className = 'note' + (full ? ' on-blade' : '') + (full && !upright ? ' line' : '');
  const s = note.style;
  s.cssText = '';
  if (full && upright) {
    s.left = low + 17 * mm + 'px'; s.right = W - high + 17 * mm + 'px';
    s.top = H * .5 + 'px'; s.transform = 'translateY(-50%)';
  } else if (full) {
    s.left = (zero + W) / 2 + 'px'; s.top = (low + high) / 2 + 'px'; s.transform = 'translate(-50%,-50%)';
  } else if (upright) {
    s.left = start + wide + 20 + 'px'; s.top = zero + 'px'; s.width = Math.max(120, W - start - wide - 36) + 'px';
  } else {
    s.left = zero + 'px'; s.top = start + wide + 20 + 'px';
  }
}

/* ---------- matching a card ---------- */
const side = () => sideways ? CARD.long : CARD.short;
let trial = 0, sideways = true, origin = { x: 0, y: 0 };
const card = $('card'), edge = $('edge'), panel = $('panel');

function layCard() {
  const inset = safe(), W = innerWidth, H = innerHeight;
  origin = { x: inset.left + 16, y: inset.top + 16 };
  // On a narrow screen the card hangs over the right side and its height is matched.
  const w = CARD.long * trial, h = CARD.short * trial;
  card.className = 'card ' + (sideways ? 'across' : 'down');
  card.style.cssText = `left:${origin.x}px;top:${origin.y}px;width:${w}px;height:${h}px;border-radius:${CARD.corner * trial}px`;
  edge.setAttribute('aria-valuenow', trial.toFixed(2));
  edge.setAttribute('aria-orientation', sideways ? 'horizontal' : 'vertical');
  $('how').textContent = sideways
    ? 'Hold a bank card flat on the white shape, top left corners together. Move the pink edge until the shape is exactly as wide as your card.'
    : 'Hold a bank card on the white shape, top left corners together. It will hang over the side. Move the pink edge to the card’s bottom edge.';
  // controls go beside the card if they fit, otherwise under it
  const beside = W - origin.x - w - inset.right - 60;
  const p = panel.style;
  p.cssText = '';
  if (sideways && beside >= 210) {
    p.left = origin.x + w + 44 + 'px'; p.top = origin.y + 'px'; p.width = Math.min(420, beside) + 'px';
  } else {
    p.left = origin.x + 'px'; p.right = inset.right + 20 + 'px';
    p.top = Math.min(origin.y + h + 34, H - inset.bottom - panel.offsetHeight - 12) + 'px';
  }
}
const setTrial = v => { trial = Math.min(40, Math.max(1, v)); layCard(); };
const nudge = n => setTrial(trial + n / (devicePixelRatio || 1) / side());

function openMatch() {
  sideways = innerWidth > CARD.long * mm * 1.2;
  $('rule').hidden = true; $('match').hidden = false;
  setTrial(mm); setTrial(mm);                 // twice: the panel's height is known after the first
  edge.focus({ preventScroll: true });
}
function closeMatch(save) {
  if (save) unsaved = !Scale.save(trial);
  $('match').hidden = true; $('rule').hidden = false;
  draw();
  $('open').focus({ preventScroll: true });
}
$('open').onclick = openMatch;
$('done').onclick = () => closeMatch(true);
$('cancel').onclick = () => closeMatch(false);

let grab = null;
const along = e => sideways ? e.clientX - origin.x : e.clientY - origin.y;
edge.onpointerdown = e => { edge.setPointerCapture(e.pointerId); grab = along(e) - side() * trial; };
edge.onpointermove = e => { if (grab !== null) setTrial((along(e) - grab) / side()); };
edge.onpointerup = edge.onpointercancel = () => { grab = null; };
edge.onkeydown = e => {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (d) { e.preventDefault(); nudge(d * (e.shiftKey ? 10 : 1)); }
  if (e.key === 'Enter') closeMatch(true);
};
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('match').hidden) closeMatch(false); });

// hold - or + to keep moving
for (const [id, d] of [['less', -1], ['more', 1]]) {
  let t;
  const stop = () => clearTimeout(t);
  $(id).onpointerdown = () => { nudge(d); const go = () => { nudge(d); t = setTimeout(go, 45); }; t = setTimeout(go, 400); };
  $(id).onpointerup = $(id).onpointerleave = $(id).onpointercancel = stop;
  $(id).onclick = e => { if (e.detail === 0) nudge(d); };   // keyboard press
}

/* ---------- keep it true ---------- */
let stamp = '';
function check() {
  const s = Scale.stamp();
  if (s === stamp) return;
  const first = !stamp;
  stamp = s;
  if ($('match').hidden) draw();
  else if (!first) { mm = Scale.get().mm; openMatch(); }
}
addEventListener('resize', check);
addEventListener('focus', check);
setInterval(check, 700);                      // moving to another monitor fires no event
addEventListener('storage', () => { if ($('match').hidden) draw(); });
addEventListener('gesturestart', e => e.preventDefault());
addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
Scale.ready.then(() => { stamp = ''; check(); });
if (document.fonts) document.fonts.load('700 20px "Saira Extra Condensed"').then(() => { if ($('match').hidden) draw(); }, () => {});
