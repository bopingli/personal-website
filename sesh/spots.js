/* Spots: the six places. Light, ground, and what stands where.
   Every model is by Kenney (kenney.nl), given away under CC0. This file decides the colours and does the arranging. */
import * as THREE from './three.js';
import {METRE, Solid, single, model, matte, rgb, mix, clamp, smooth, repaint, tint} from './kit.js';

const pick = (r, a) => a[Math.floor(r() * a.length)], some = (r, a, b) => a + (b - a) * r();
/* a street beside the path: verge, road, pavement, then plots cut into the hill */
const PLOT = 12.5, plot = x => Math.floor(x / PLOT), plotY = (p, x) => p.s.side(plot(x) * PLOT + 5);
function street(p, x, c) {
  const g = p.s.side(x), lo = p.s.low(x) - .35;
  return [{z0: 70, y0: lo - 6, z1: 9, y1: lo - .7, c: c.front || c.grass}, {z0: -3.3, y0: g, z1: -5.6, y1: g, c: c.verge || c.grass, face: c.wall, deep: 5}, {z0: -5.6, y0: g + .04, z1: -5.9, y1: g + .04, c: c.kerb, bridge: 1}, {z0: -5.9, y0: g - .1, z1: -11.9, y1: g - .1, c: c.road, bridge: 1}, {z0: -11.9, y0: g + .04, z1: -13.6, y1: g + .04, c: c.kerb, face: c.kerb, deep: .2, bridge: 1}, {z0: -13.6, y0: c.flat ? g + .04 : plotY(p, x), z1: -46, y1: c.flat ? g + .04 : plotY(p, x), c: c.yard || c.grass, face: c.wall, deep: 6}, {z0: -46, y0: g - .5, z1: -300, y1: g - 9, c: c.grass}];
}
/* the road carries on over the gaps, so it needs a side and a railing */
function bridge(p, q, c) { const s = p.bin(q.x0), y = x => p.s.side(x), n = 6; for (let i = 0; i < n; i++) { const a = q.x0 + (q.x1 - q.x0) * i / n, b = q.x0 + (q.x1 - q.x0) * (i + 1) / n; s.quad([a, y(a) - .7, -5.6], [b, y(b) - .7, -5.6], [b, y(b) + .06, -5.6], [a, y(a) + .06, -5.6], rgb(c)); s.quad([a, y(a) - .7, -13.6], [b, y(b) - .7, -13.6], [b, y(b) - .7, -5.6], [a, y(a) - .7, -5.6], rgb(c), .5); s.bar([a, y(a) + .95, -5.7], [b, y(b) + .95, -5.7], .05, rgb('#eef1f6'), 6, false); s.bar([a, y(a), -5.7], [a, y(a) + .95, -5.7], .04, rgb('#eef1f6'), 6, false); } }
/* white dashes down the middle of the road */
function dashes(p, z, c) { const s = p.bin(0, true); for (let x = -40; x < p.s.len + 60; x += 4.4) { const y0 = p.s.side(x) - .085, y1 = p.s.side(x + 1.8) - .085; p.bin(x, true).quad([x, y0, z + .07], [x + 1.8, y1, z + .07], [x + 1.8, y1, z - .07], [x, y0, z - .07], rgb(c)); } }
/* things that drive past. set: [model, size, paint]. dir 1 with you, -1 against you */
function traffic(p, list, z, dir, gap, speed, o) {
  o = o || {}; const mat = matte({}), n = list.length, span = gap * n; list.forEach((v, i) => { const m = model(p.tr.theme, v[0]), g = single(m, {s: v[1], r: dir > 0 ? Math.PI / 2 : -Math.PI / 2, paint: v[2], snow: p.spot.snow}), e = p.add(g, mat, {receive: true}); e.frustumCulled = true; p.movers.push((t, X) => { const at = i * gap + dir * speed * t, a = X - 26, x = a + (((at - a) % span) + span) % span, y0 = p.s.side(x - 1.4), y1 = p.s.side(x + 1.4); e.position.set(x, (y0 + y1) / 2 + (o.y === undefined ? -.1 : o.y), z); e.rotation.z = Math.atan2(y1 - y0, 2.8); }); });
}
/* a train: cars nose to tail, coming past every so often */
function train(p, names, z, dir, speed, every, o) {
  const mat = matte({}), L = o.len, cars = names.map(n => { const e = p.add(single(model(p.tr.theme, n), {s: o.s, r: dir > 0 ? Math.PI / 2 : -Math.PI / 2, paint: o.paint}), mat); return e; }); p.movers.push((t, X) => { const run = every * speed, head = X - 40 + ((t * speed + (o.off || 0)) % run); cars.forEach((e, i) => { const x = dir > 0 ? head - i * L : X + 120 - (head - X) + i * L, y0 = p.s.side(x - L * .4), y1 = p.s.side(x + L * .4); e.position.set(x, (y0 + y1) / 2 + o.y, z); e.rotation.z = Math.atan2(y1 - y0, L * .8); }); });
}
/* evenly spread, never on a gap. f(x, i) */
const along = (p, from, to, step, wob, f) => { let i = 0; for (let x = from; x < to; x += step * (1 + (p.r() - .5) * wob)) { if (p.clear(x - 1, x + 1)) f(x, i++); } };
/* plots with one building each. f returns [model, size, options] */
const plots = (p, from, to, f) => { for (let i = plot(from); i * PLOT < to; i++) { const x = i * PLOT + 5; if (!p.clear(x - 5, x + 5)) continue; f(x, i, plotY(p, x)); } };
/* buildings shoulder to shoulder, standing on a dark footing */
function row(p, from, to, z, o) { let x = from, last = ''; while (x < to) { let n = pick(p.r, o.names); if (n === last) n = pick(p.r, o.names); last = n; const m = model(p.tr.theme, n), s = (o.s || 5) * some(p.r, .95, 1.08), w = m.size[0] * s, d = m.size[2] * s; if (!p.clear(x, x + w)) { x += 3; continue; } const y = p.s.side(x + w / 2) + (o.y || 0), far = o.far; p.put(n, x + w / 2 - (m.box[0] + m.box[3]) / 2 * s, z - d / 2, {s, y, far: far || o.flat, paint: o.paint ? o.paint(p.r) : undefined}); if (!far) p.bin(x + w / 2, o.flat).box(x, y - 7, z - d, x + w, y + .03, z, rgb(o.foot || '#6a7086')); x += w + (o.gap === undefined ? .25 : o.gap * (.5 + p.r())); } }

const HOUSE = {wall: ['#f6e3c3', '#f2c7a4', '#cfe3ee', '#f5f0e6', '#e7d3ea', '#d6e6c8'], roof: ['#d8604a', '#4f7fc4', '#c98a45', '#7a6bb8', '#3f9d86']};
const house = (r, w, f) => repaint({wall: pick(r, w || HOUSE.wall), roof: pick(r, f || HOUSE.roof)});

export const SPOTS = {
  /* ---------------------------------------------------------------- */
  snow: {
    name: 'Snow day', accent: '#2f6fe0',
    light: {top: '#4f94dd', mid: '#9fcdf2', fog: '#dcebf7', glow: '#3a2a10', sun: [.3, .8, .62], key: '#fff0d2', power: 2.5, sky: '#c4dcff', bounce: '#dfe3ee', fill: 1.35, near: 50, far: 260},
    land: {path: '#c3cad8', edge: '#ffffff', wall: '#8892ab', lip: '#ffffff', paving: {grid: [1.1, 1.1], joint: .035, ink: .13, vary: .06}, ramp: '#d88c5c', rampSide: '#7a86ab', ledge: '#9aa4bd', roof: '#ffffff', roofSide: '#8a5a44', pit: '#a9d8f0', patch: .06, bank: '#eef4fb'},
    snow: [250, 252, 255], falling: {n: 300, c: '#ffffff', s: .13, v: 1.5, wx: -.7},
    things: [['gift-a', 1.15], ['gift-b', 1.15], ['gift-c', 1.15]],
    section(p, x) { return street(p, x, {grass: '#eef4fb', verge: '#f4f8fd', kerb: '#dfe7f1', road: '#8993a8', wall: '#8892ab', yard: '#eaf1f9'}); },
    canal(p, q) { bridge(p, q, '#8892ab'); const m = (q.x0 + q.x1) / 2; for (const z of [-8, -17, -26, 7]) p.put('bunker', q.x0 + 1.2, z, {y: q.bot, s: 1.6, r: z}); p.put('sled', m + .6, 1.4, {y: q.bot, s: 1.5, r: .4}); p.put('deer', m + 1.5, -5, {y: q.bot, s: 1.5, r: -.6}); },
    dress(p) {
      const r = p.r, end = p.s.end + 90, W = ['#d9604c', '#e8a948', '#5b8fcb', '#f3e6cf', '#7fae7a']; dashes(p, -8.9, '#c9d1de');
      along(p, -14, end, 6.4, .5, (x, i) => { const z = -4.5 - r() * .5; if (i % 3 === 0) p.put('lantern', x, -4.3, {s: 1.75, r: 0}); else if (i % 7 === 2) p.put('snowman', x, z, {s: 1.25, r: .5}); else if (i % 7 === 5) p.put('seat', x, -4.4, {s: 1.6}); else p.put(pick(r, ['tree-a', 'tree-b']), x, z - .2, {s: some(r, 1.5, 2.1), r: r() * 6}); });
      along(p, -10, end, 3.4, .7, x => p.put('pile', x, some(r, -3.7, -5.4), {s: some(r, .7, 1.2), r: r() * 6}));
      plots(p, -40, end + 40, (x, i, y) => { const n = pick(r, ['house-a', 'house-c', 'house-e', 'house-g', 'house-h', 'house-r', 'house-s']); p.put(n, x, -19.4, {s: 5.2, y, paint: repaint({wall: pick(r, W), roof: '#b5524a'})}); if (i % 2) p.put('tree-a', x + 5.6, -17, {s: some(r, 2.4, 3.2), y: y - .3}); else p.put(i % 4 ? 'tree-b' : 'xmas', x + 5.4, -16.6, {s: some(r, 2, 2.6), y: y - .3}); p.put('tree-b', x - 1, -28, {s: 3.6, y}); p.put('tree-a', x + 5, -31, {s: 4.2, y}); p.put('tree-a', x + 2, -40, {s: 5, y: y - .5, far: 1}); });
      /* the hills behind town */
      for (let i = 0; i < 20; i++) { const x = i * 24 - 60 + r() * 12, z = -120 - r() * 70; p.peak(x, z, p.s.side(x) - 14, some(r, 26, 44), some(r, 26, 46), '#8fa9cf', '#f2f7fd'); }
      along(p, -10, end, 5, .8, (x, i) => { if (i % 2) p.put('pile', x, some(r, 4.2, 6), {s: some(r, .9, 1.5), r: r() * 6}); else p.put('bunker', x, some(r, 4.8, 7), {s: some(r, .5, .8), r: r() * 3}); });
      traffic(p, [['van', 1.32], ['car', 1.35, tint('#ffffff')], ['van', 1.32, repaint({wall: '#ffd36b'})]], -10.3, 1, 47, 5.2); traffic(p, [['car', 1.35], ['van', 1.32]], -7.4, -1, 61, 6);
    }
  },
  /* ---------------------------------------------------------------- */
  boardwalk: {
    name: 'Boardwalk', accent: '#f0563c',
    light: {top: '#2f93e6', mid: '#7fcaf4', fog: '#cdeefa', glow: '#40300c', sun: [.34, .84, .5], key: '#fff3d6', power: 2.55, sky: '#c9ecff', bounce: '#ecd3a4', fill: 1.35, near: 46, far: 240},
    land: {path: '#cf9a68', edge: '#f4efe4', wall: '#9a6a48', lip: '#ffffff', paving: {grid: [.36, 40], joint: .03, jointZ: 0, ink: .3, vary: .13}, ramp: '#f2efe8', rampSide: '#3f93cf', planks: {grid: [.6, 9], joint: .02, jointZ: 0, ink: .1, vary: .03}, ledge: '#e8dcc6', roof: '#f7f3ea', roofSide: '#2f7fb8', pit: '#38b2d6', deep: 4, patch: .1, bank: '#f3d9a2'},
    things: [['crate', 1.1], ['barrel', 1.1], ['cone', 1.1]],
    sea(p) { return p.sea === undefined ? p.sea = p.s.side(p.s.end) - 1.5 : p.sea; }, shore(p, x) { return -(17 + Math.max(0, p.s.side(x) - this.sea(p) - 1.5) * 1.35); },
    section(p, x) { const g = p.s.side(x), lo = p.s.low(x) - .35, zs = this.shore(p, x), y = this.sea(p), S = '#f3d9a2'; return [{z0: 70, y0: lo - 9, z1: 9, y1: lo - .7, c: '#a9cf7a'}, {z0: -3.3, y0: g - .1, z1: -8, y1: g - .3, c: S, face: '#9a6a48', deep: 5}, {z0: -8, y0: g - .3, z1: zs + 7, y1: y + .75, c: S}, {z0: zs + 7, y0: y + .75, z1: zs, y1: y - .05, c: '#e6c589'}, {z0: zs, y0: y - .05, z1: zs - 9, y1: y - 1.6, c: '#d9b97c'}]; },
    canal(p, q) { const s = p.bin(q.x0); const m = (q.x0 + q.x1) / 2; p.put('speed', m, -7, {y: q.bot - .15, s: 1.3, r: .3}); p.put('buoy', m + 1, -15, {y: q.bot - .2, s: 1}); },
    dress(p) {
      const r = p.r, end = p.s.end + 90, y = this.sea(p), spot = this, W = ['#f7b7a3', '#ffe08a', '#9fdcd2', '#f7f3ea', '#b9c7f2', '#f5a3b5']; 
      const g = new THREE.PlaneGeometry(700, 420, 90, 54); g.rotateX(-Math.PI / 2); const m = new THREE.MeshLambertMaterial({color: '#2fb4dc', flatShading: true}), U = {t: {value: 0}}; m.onBeforeCompile = s => { s.uniforms.uT = U.t; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec2 wq = (modelMatrix * vec4(position, 1.)).xz; transformed.y += .32 * sin(wq.x * .31 + uT * 1.3) + .26 * sin(wq.y * .43 - uT * 1.1 + wq.x * .13);'); }; const sea = p.add(g, m, {cast: false, receive: false}); sea.position.set(120, y - .25, -224); p.movers.push(t => { U.t.value = t; });
      const foam = new Solid(); for (let x = -70; x < p.s.len + 190; x += 2.5) { const a = spot.shore(p, x), b = spot.shore(p, x + 2.5), k = Math.sin(x * 1.7) * .4; foam.quad([x, y + .12, a - 1.2], [x + 2.5, y + .12, b - 1.2 + Math.sin((x + 2.5) * 1.7) * .4 - k], [x + 2.5, y + .06, b - 2.3], [x, y + .06, a - 2.3], [255, 255, 255]); } p.add(foam.geometry(), matte({}), {cast: false});
      along(p, -12, end, 7.2, .5, (x, i) => { if (i % 4 === 1) p.put('lamp', x, -3.9, {s: 6, r: Math.PI}); else if (i % 4 === 3) p.put('bench', x, -4.2, {s: 1.9}); else p.put(pick(r, ['palm-a', 'palm-b', 'palm-c']), x, some(r, -4.4, -6), {s: some(r, 3.2, 4.4), r: r() * 6}); });
      along(p, 6, end, 21, .4, (x, i) => p.put(i % 2 ? 'stall-a' : 'stall-b', x, -7.4, {s: 2.6, paint: repaint({wall: pick(r, W)})}));
      along(p, -30, end + 60, 13, .5, (x, i) => { const zs = spot.shore(p, x), k = r(); if (zs < -34) { const z = some(r, -15, zs + 14), f = (z + 8) / (zs + 7 + 8), yy = p.s.side(x) - .3 + (y + .75 - p.s.side(x) + .3) * clamp(f, 0, 1); p.put(pick(r, ['house-b', 'house-h', 'house-j', 'house-n']), x, z, {s: 5, y: yy - 1, paint: repaint({wall: pick(r, W), roof: pick(r, ['#e2674d', '#f2efe8', '#3f8fc4'])})}); p.put('palm-a', x + 6, z + 5, {s: 4.4, y: yy + .4}); } else { p.put('parasol', x, some(r, -10, -12.5), {s: 4.2, y: p.s.side(x) - .6, paint: repaint({roof: pick(r, ['#f0563c', '#ffc928', '#2f9fe0', '#ff7fa8'])})}); p.put('parasol', x + 4, some(r, -10, -13), {s: 4.2, y: p.s.side(x + 4) - .7, paint: repaint({roof: pick(r, ['#f0563c', '#ffc928', '#2f9fe0', '#ff7fa8'])})}); } });
      for (let i = 0; i < 9; i++) p.put(i % 3 ? 'sail' : 'fisher', i * 31 + r() * 14, spot.shore(p, i * 31) - 14 - r() * 40, {s: some(r, 1.5, 2.2), y: y - .5, r: r() * 6, far: 1}); p.put('liner', p.s.end * .7, -150, {s: 4.5, y: y - 2, r: 1.2, far: 1}); p.put('liner', 30, -190, {s: 4.5, y: y - 2, r: -1, far: 1});
      /* the coaster, out on the sand near the finish */
      const cx = p.s.end + 14, cz = -13.5; for (let i = 0; i < 5; i++) p.put(i === 2 ? 'loop' : i % 2 ? 'hump' : 'track', cx - 24 + i * 12, cz, {s: 3, r: Math.PI / 2, y: p.s.side(cx) + 1.4, paint: tint('#ffffff')}); for (let i = 0; i < 11; i++) p.put('post', cx - 30 + i * 6, cz, {s: 1.1, y: p.s.side(cx) - .6, tall: 1.9});
      along(p, -8, end, 4.6, .8, (x, i) => p.put(i % 3 ? 'crate' : 'barrel', x, some(r, 5, 7.5), {s: 1.2, r: r() * 6}));
    }
  }
  ,
  /* ---------------------------------------------------------------- */
  rooftops: {
    name: 'Rooftops', accent: '#e2543f',
    light: {top: '#5068b8', mid: '#f0a48e', fog: '#fdd6a4', glow: '#7a3a10', sun: [.62, .5, .62], key: '#ffd0a0', power: 2.6, sky: '#d3c6f2', bounce: '#e0a890', fill: 1.55, near: 40, far: 230},
    land: {path: '#e0c6b8', edge: '#a8747a', wall: '#a35f58', lip: '#fff0dc', paving: {grid: [1.5, 1.5], joint: .04, ink: .2, vary: .09}, ramp: '#d99a66', rampSide: '#75699a', ledge: '#b98f8c', roof: '#f3dcc4', roofSide: '#4d4766', pit: '#4b4468', deep: 34, patch: .1, cliff: {out: 1.6, top: '#cfaa9f', face: '#a35f58'}},
    things: [['box', 1.05], ['crate', 1.05], ['cone', 1.1]],
    section(p, x) { const g = p.s.side(x), b = p.s.G(x); return [{z0: -3.3, y0: g, z1: -7.6, y1: g, c: '#cfaa9f', face: '#a35f58', deep: 5}, {z0: -7.6, y0: g + .55, z1: -7.95, y1: g + .55, c: '#d9b3a2', face: '#94636a', deep: .6}]; },
    canal(p, q) { /* two walls full of windows, and a street a long way down */
      const s = p.bin(q.x1), m = (q.x0 + q.x1) / 2; for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) { const z = 3.6 - i * 2.35, y = q.y1 - 2.4 - j * 2.9, lit = (i * 7 + j * 5 + Math.floor(q.x0)) % 3; s.quad([q.x1 - .02, y, z - .65], [q.x1 - .02, y, z + .65], [q.x1 - .02, y + 1.5, z + .65], [q.x1 - .02, y + 1.5, z - .65], lit === 1 ? [255, 217, 140] : lit ? [110, 120, 168] : [92, 92, 140]); }
      for (let i = 0; i < 6; i++) { const x = m + (i % 2 ? 1.8 : -1.8), z = 12 - i * 13, f = p.bin(x, true); f.box(x - .95, q.bot + .3, z - 2.1, x + .95, q.bot + 1.1, z + 2.1, rgb(i % 3 ? '#f2b92e' : '#c9cede')); f.box(x - .8, q.bot + 1.1, z - 1.1, x + .8, q.bot + 1.75, z + 1, rgb('#3a3f5c'), rgb(i % 3 ? '#f2b92e' : '#c9cede')); } },
    roof(p, x0, x1, y) { p.put('dish', x0 + 1.2, -1.75, {y, s: 1.7, r: 1.2}); },
    dress(p) {
      const r = p.r, end = p.s.end + 90, W = ['#f0b9a0', '#d98a7c', '#c9a0b4', '#e8c9a8', '#a9a3cf'], T = ['#5a4a72', '#6b4b62', '#48507e'], tone = q => repaint({wall: pick(q, W), trim: pick(q, T), roof: '#7fae8c'});
      const st = p.bin(0, true); st.quad([-120, p.s.side(p.s.end) - 40, 90], [460, p.s.side(p.s.end) - 40, 90], [460, p.s.side(p.s.end) - 40, -300], [-120, p.s.side(p.s.end) - 40, -300], rgb('#5a5078'));
      along(p, -14, end, 4.6, .6, (x, i) => { const n = ['stack', 'bush', 'tank', 'stack', 'dish', 'bush'][i % 6], z = some(r, -5, -6.6); if (i % 4 === 2) { const s = p.bin(x), y = p.level(x, -5), w = some(r, .7, 1.2); s.box(x - w, y, z - .8, x + w, y + some(r, .9, 1.5), z + .7, rgb('#d8d3dd'), rgb('#eae6ee'), .7); } else p.put(n, x, z, {s: {stack: 2.4, bush: 3.6, tank: 2.2, dish: 2.4}[n], r: n === 'dish' ? 1 + r() : 0, paint: n === 'stack' ? repaint({wall: '#c97b68'}) : undefined}); });
      const sky = (z, names, s, lo, hi, step, far) => { for (let x = -46; x < end + 90; x += step * some(r, .8, 1.25)) { const n = pick(r, names), m = model('rooftops', n), k = s * some(r, .9, 1.15), top = p.s.side(x) + some(r, lo, hi), h = m.size[1] * k; p.put(n, x, z + some(r, -3, 3), {s: k, y: top - h, r: z < -30 && r() < .5 ? Math.PI / 2 : 0, paint: tone(r), far, shade: .82}); } };
      sky(-19, ['shop-a', 'shop-d', 'shop-f', 'shop-g', 'shop-h', 'shop-a', 'shop-d'], 7, -7, 2.5, 10, 1); sky(-36, ['tower-a', 'tower-b', 'tower-c', 'tower-e'], 7.5, -6, 13, 13, 1); sky(-64, ['far-a', 'far-b', 'far-h', 'far-l', 'far-m', 'far-wide-a', 'far-wide-b'], 21, -6, 22, 13, 1); sky(-110, ['far-a', 'far-b', 'far-l', 'far-m', 'far-wide-b'], 30, 0, 30, 20, 1); sky(22, ['shop-a', 'shop-d', 'shop-h'], 7, -16, -11, 13, 1);
    }
  },
  /* ---------------------------------------------------------------- */
  desert: {
    name: 'Desert', accent: '#d9512c',
    light: {top: '#2f86d6', mid: '#8fcbea', fog: '#f7e0b8', glow: '#5a3a10', sun: [.4, .78, .56], key: '#ffedc8', power: 2.7, sky: '#cfe3fb', bounce: '#e8b47c', fill: 1.3, near: 60, far: 300},
    land: {path: '#dcc3a0', edge: '#f2e2c4', wall: '#b8643f', lip: '#fff6e2', paving: {grid: [2.4, 2.4], joint: .04, ink: .16, vary: .06}, ramp: '#c8794a', rampSide: '#8f625a', ledge: '#cf9a6c', roof: '#f3e3c6', roofSide: '#7a4a3a', pit: '#3bb0ae', deep: 7, patch: .18, bank: '#e9bd7c'},
    things: [['cactus-b', 1.35], ['rock-d', 1.05], ['barrel', 1.1]],
    section(p, x) { return street(p, x, {grass: '#e9bd7c', front: '#e3b06c', verge: '#ecc386', kerb: '#dfae6e', road: '#8b7d7b', wall: '#b8643f', yard: '#e9bd7c', flat: 1}); },
    canal(p, q) { bridge(p, q, '#b8643f'); const m = (q.x0 + q.x1) / 2; for (const [z, d] of [[-4, 1], [-15, -1], [-24, 1], [-36, -1], [8, -1]]) p.put(d > 0 ? 'rock-a' : 'rock-b', d > 0 ? q.x0 + 1.4 : q.x1 - 1.4, z, {y: q.bot - .1, s: 2.6, r: z}); p.put('mesa-c', q.x0 - 1.5, -20, {y: q.bot, s: 9, r: 1}); p.put('mesa-d', q.x1 + 2.5, -27, {y: q.bot, s: 11, r: 2}); },
    dress(p) {
      const r = p.r, end = p.s.end + 90; dashes(p, -8.9, '#ffd24a');
      along(p, -14, end, 5.4, .8, (x, i) => { const k = i % 6; if (k === 0) p.put('pole', x, -4.4, {s: 7, r: Math.PI}); else if (k === 3) p.put('rock-c', x, some(r, -4.3, -5), {s: some(r, .7, 1.3), r: r() * 6}); else if (k % 2) p.put(r() < .6 ? 'cactus-a' : 'cactus-b', x, some(r, -4.3, -5.2), {s: some(r, 2.6, 4), r: r() * 6}); else p.put('weed', x, some(r, -3.9, -5.2), {s: some(r, 1.4, 2.4), r: r() * 6}); });
      along(p, -20, end + 30, 3.6, .9, (x, i) => { const z = some(r, -15, -46), k = r(); if (k < .3) p.put('cactus-a', x, z, {s: some(r, 3.6, 5.4), r: r() * 6}); else if (k < .45) p.put('cactus-b', x, z, {s: some(r, 3, 4.6), r: r() * 6}); else if (k < .75) p.put(pick(r, ['rock-a', 'rock-b', 'rock-c']), x, z, {s: some(r, 1.4, 4), r: r() * 6}); else p.put('weed', x, z, {s: some(r, 1.6, 3), r: r() * 6}); });
      along(p, 8, end, 44, .4, (x, i) => { if (i % 3 === 0) { p.put('house', x, -19, {s: 5, paint: repaint({wall: '#f4d9ae', roof: '#c65f3e'})}); p.put('cactus-a', x + 6, -17, {s: 4.6}); } else if (i % 3 === 1) { p.put('tent', x, -18, {s: 4.4, r: .5}); p.put('fire', x + 3, -15.8, {s: 2.4}); p.put('logs', x - 3.6, -16.4, {s: 2.4, r: .6}); } else p.put('sign', x, -14.2, {s: 6.5, r: -Math.PI / 2 + .25, paint: repaint({roof: '#3f8f6b'})}); });
      along(p, -16, end, 5.2, .2, x => p.put('rail', x, -14, {s: 3.4, r: 0}));
      for (let i = 0; i < 24; i++) { const x = i * 21 - 70 + r() * 12, z = -72 - r() * 110; p.put(pick(r, ['mesa-a', 'mesa-b', 'mesa-e', 'mesa-d']), x, z, {s: some(r, 24, 46), r: r() * 6, sink: 5, y: p.s.side(x) - 6, far: 1}); }
      along(p, -10, end, 4.6, .9, (x, i) => p.put(i % 3 ? 'weed' : 'rock-c', x, some(r, 4.4, 7.4), {s: i % 3 ? some(r, 1, 1.8) : some(r, .5, .9), r: r() * 6}));
      traffic(p, [['truck', 1.35], ['truck', 1.35, repaint({roof: '#e0a03c'})]], -10.3, 1, 58, 6); traffic(p, [['truck', 1.35, repaint({roof: '#cf5a48'})], ['truck', 1.35, repaint({roof: '#4f86c9'})]], -7.4, -1, 74, 7);
    }
  },
  /* ---------------------------------------------------------------- */
  schoolyard: {
    name: 'Schoolyard', accent: '#e8542f',
    light: {top: '#2d86e4', mid: '#86c8f5', fog: '#d5eefb', glow: '#40300c', sun: [.34, .82, .56], key: '#fff2d4', power: 2.6, sky: '#cbe6ff', bounce: '#c6d79c', fill: 1.35, near: 46, far: 230},
    land: {path: '#cfd2da', edge: '#f6f7fa', wall: '#8f97a8', lip: '#ffffff', paving: {grid: [2, 2], joint: .045, ink: .15, vary: .05}, ramp: '#dd9a62', rampSide: '#5f86c4', ledge: '#b3b9c8', roof: '#f3f5f9', roofSide: '#4b6fa8', pit: '#5cc0e6', deep: 3.6, patch: .2, bank: '#86cc5e'},
    things: [['box', 1.05], ['cone', 1.15], ['crate', 1.05]],
    section(p, x) { return street(p, x, {grass: '#86cc5e', verge: '#86cc5e', kerb: '#dfe2e8', road: '#7a8292', wall: '#a07a5c', yard: '#7fc658'}); },
    canal(p, q) { bridge(p, q, '#a9b0bf'); for (const z of [-15, -21, -28, 6]) p.put('bush', q.x0 + 1, z, {y: q.bot, s: 3, r: z}); },
    dress(p) {
      const r = p.r, end = p.s.end + 90, G = ['#57b95a', '#7cc64f', '#3fae6f', '#f0a53a']; dashes(p, -8.9, '#ffffff');
      along(p, -14, end, 5.6, .5, (x, i) => { const k = i % 6; if (k === 0) p.put('lamp', x, -4.2, {s: 7, r: Math.PI}); else if (k === 3) p.put('bench', x, -4.3, {s: 1.9}); else if (k === 5) p.put('trash', x, -4.2, {s: 1.8}); else p.put(k % 2 ? 'tree-c' : 'tree-b', x, some(r, -4.5, -5), {s: k % 2 ? some(r, 2.2, 2.9) : some(r, 5.4, 7), r: r() * 6, paint: repaint({roof: pick(r, G)})}); });
      along(p, -12, end, 4.4, .8, x => p.put('flowers', x, some(r, -3.8, -4.4), {s: some(r, 1.1, 1.6), r: r() * 6}));
      plots(p, -40, end + 40, (x, i, y) => { if (i === 2) { p.put('school', x + 1, -21, {s: 6.4, y, paint: repaint({wall: '#f1c49a', trim: '#8a4a3c'})}); p.put('flag', x - 4, -15.4, {s: 5, y}); return; } p.put(pick(r, ['house-a', 'house-b', 'house-e', 'house-f', 'house-k', 'house-o', 'house-t']), x, -20, {s: 5.1, y, paint: house(r)}); p.put('tree-a', x + 5.4, -17.5, {s: some(r, 6.4, 8.4), y: y - .3, paint: repaint({roof: pick(r, G)})}); p.put('tree-c', x - 2, -29, {s: 4.2, y, paint: repaint({roof: pick(r, G)})}); p.put('tree-c', x + 4, -34, {s: 5, y, paint: repaint({roof: pick(r, G)}), far: 1}); for (let k = 0; k < 4; k++) p.put('fence', x - 4 + k * 2.5, -14.2, {s: 5.2, y, paint: tint('#ffffff')}); });
      for (let i = 0; i < 22; i++) { const x = i * 22 - 60 + r() * 12, z = -110 - r() * 70; p.peak(x, z, p.s.side(x) - 16, some(r, 30, 50), some(r, 20, 34), '#8fc79a'); }
      along(p, -10, end, 4.2, .9, (x, i) => p.put(i % 3 ? 'flowers' : 'hedge', x, some(r, 4.6, 7), {s: i % 3 ? 1.4 : 1.7, r: i % 3 ? r() * 6 : 0}));
      traffic(p, [['taxi', 1.35], ['van', 1.32], ['car', 1.35]], -10.3, 1, 43, 5.2); traffic(p, [['car', 1.35], ['van', 1.32, repaint({wall: '#ffd36b'})]], -7.4, -1, 57, 6);
    }
  },
  /* ---------------------------------------------------------------- */
  metro: {
    name: 'Train yard', accent: '#e2413a',
    light: {top: '#6f8fdc', mid: '#b4c6f2', fog: '#efe6ea', glow: '#4a2f1c', sun: [.44, .7, .6], key: '#ffe6c8', power: 2.55, sky: '#cdd8ff', bounce: '#c9b3a6', fill: 1.4, near: 40, far: 200},
    land: {path: '#bfc3cf', edge: '#f4c63c', wall: '#6d7288', lip: '#ffe08a', paving: {grid: [1.2, 1.2], joint: .035, ink: .16, vary: .07}, ramp: '#d08a5a', rampSide: '#6f769c', ledge: '#a3a9bb', roof: '#e8ebf2', roofSide: '#3f4a6b', pit: '#8b7c74', deep: 4.9, patch: .16, bank: '#a59a92'},
    things: [['cone', 1.15], ['crate', 1.05], ['barrel', 1.1]],
    section(p, x) { const g = p.s.side(x), lo = p.s.low(x) - .35, B = '#8f8078', V = '#a59a92'; return [{z0: 70, y0: lo - 6, z1: 9, y1: lo - .7, c: V}, {z0: -3.3, y0: g - .1, z1: -5, y1: g - .3, c: V, face: '#6d7288', deep: 5}, {z0: -5, y0: g - .3, z1: -13.4, y1: g - .3, c: B, bridge: 1}, {z0: -13.4, y0: g + .1, z1: -15.4, y1: g + .1, c: '#c9ccd6', face: '#9aa0b2', deep: .5, bridge: 1}, {z0: -15.4, y0: g, z1: -60, y1: g, c: '#a9a3a0', face: '#6d7288', deep: 6}, {z0: -60, y0: g - 1, z1: -300, y1: g - 8, c: '#b7b1b0'}]; },
    /* you jump over a train */
    canal(p, q) { const s = p.bin(q.x0), y = x => p.s.side(x) - .3, m = (q.x0 + q.x1) / 2; s.quad([q.x0, y(q.x0) - 1, -5], [q.x1, y(q.x1) - 1, -5], [q.x1, y(q.x1), -5], [q.x0, y(q.x0), -5], rgb('#565c74')); for (const z of [-2.2, 2.2]) for (const d of [-.7, .7]) s.box(m + z + d - .06, q.bot, -160, m + z + d + .06, q.bot + .14, 40, rgb('#c9cedb'), undefined); for (let z = 38; z > -90; z -= 1.3) s.box(m - 3.4, q.bot, z, m + 3.4, q.bot + .07, z + .35, rgb('#6a5a54'));
      const mat = matte({}), names = ['sub-a', 'sub-b', 'sub-b', 'sub-b'], cars = names.map(n => p.add(single(model('metro', n), {s: 2.1, r: 0}), mat)); p.movers.push(t => { const run = (t * 9 + q.x0 * 3) % 150; cars.forEach((e, i) => { e.position.set(m - 2.2, q.bot + .1, -110 + run - i * 5.8); e.rotation.y = 0; }); }); },
    roof(p, x0, x1, y) { p.put('sign', (x0 + x1) / 2, -2.2, {y: y, s: 2.4, r: -Math.PI / 2}); },
    dress(p) {
      const r = p.r, end = p.s.end + 90, W = ['#c9735c', '#efe0c8', '#a9bbd8', '#d9a679', '#b7c4a6', '#e3cfd0'], T = ['#3d4258', '#54424a', '#3f5560'], tone = q => repaint({wall: pick(q, W), trim: pick(q, T)});
      for (const z of [-7.2, -11.2]) { for (const d of [-.78, .78]) for (let x = -50; x < p.s.len + 90; x += 4) { const y0 = p.s.side(x) - .3, y1 = p.s.side(x + 4) - .3, s = p.bin(x); s.quad([x, y0 + .16, z + d + .06], [x + 4, y1 + .16, z + d + .06], [x + 4, y1 + .16, z + d - .06], [x, y0 + .16, z + d - .06], rgb('#dfe3ec')); s.quad([x, y0, z + d + .06], [x + 4, y1, z + d + .06], [x + 4, y1 + .16, z + d + .06], [x, y0 + .16, z + d + .06], rgb('#8d93a6')); } for (let x = -40; x < end + 40; x += .95) { const y = p.s.side(x) - .3; p.bin(x).box(x, y, z - 1.25, x + .32, y + .08, z + 1.25, rgb('#6a5a54')); } }
      along(p, -14, end, 7.4, .4, (x, i) => { const k = i % 4; if (k === 0) p.put('lamp', x, -4.4, {s: 7.4}); else if (k === 2) p.put('jersey', x, -4.3, {s: 6, r: Math.PI / 2}); else p.put(k === 1 ? 'crate' : 'barrel', x, -4.3, {s: 1.7, r: r() * 6}); });
      along(p, -12, end, 9, .4, (x, i) => { if (i % 3) p.put('tree-a', x, -14.4, {s: some(r, 5, 6.6)}); else p.put('lamp', x, -14.2, {s: 8}); });
      row(p, -46, end + 40, -16.4, {names: ['shop-a', 'shop-c', 'shop-e', 'shop-h', 'shop-i', 'shop-k'], s: 5.4, paint: tone, gap: .3, foot: '#5c6078', flat: 1});
      row(p, -46, end + 60, -33, {names: ['tower-a', 'tower-c', 'tower-e', 'shop-i', 'works'], s: 7, paint: tone, gap: 7, far: 1}); row(p, -60, end + 90, -62, {names: ['far-a', 'far-b', 'far-h', 'far-m'], s: 20, paint: tone, gap: 9, far: 1});
      along(p, -10, end, 5.6, .8, (x, i) => p.put(i % 2 ? 'pallet' : 'jersey', x, some(r, 4.8, 7), {s: i % 2 ? 2.4 : 5, r: r() * 6}));
      train(p, ['sub-a', 'sub-b', 'sub-b', 'sub-b', 'sub-b'], -7.2, 1, 12.5, 15, {s: 2.3, len: 6.25, y: -.12}); train(p, ['engine', 'freight-a', 'freight-b', 'freight-a', 'freight-b', 'freight-a'], -11.2, -1, 7, 22, {s: 2.3, len: 6.4, y: -.12, off: 40});
    }
  }
};
