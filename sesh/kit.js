/* Kit: reads the model files and builds the solid shapes the route is made of.
   Everything that stands still ends up in a few big meshes with painted corners. */
import * as THREE from './three.js';

export const METRE = 56;                      /* route units in a metre */
export const rgb = h => typeof h === 'string' ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : [(h >> 16) & 255, (h >> 8) & 255, h & 255];
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export function dice(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- models ---------- */
const files = new Map(), models = new Map();
/* a file that doesn't arrive gets one more go. If that fails too it isn't remembered, so it can be asked for again later */
const grab = (name, left) => fetch('models/' + name + '.json').then(r => { if (!r.ok) throw new Error(name + ' models: ' + r.status); return r.json(); }).catch(e => { if (!left) throw e; return new Promise(r => setTimeout(r, 700)).then(() => grab(name, left - 1)); });
export function readModels(name, tick) {
  if (!files.has(name)) files.set(name, grab(name, 1).then(rows => { const pal = rows[0].palette.map(rgb), out = {}; for (const m of rows.slice(1)) out[m.name] = open(m, pal, rows[0].unit); models.set(name, out); if (tick) tick(); return out; }).catch(e => { files.delete(name); throw e; }));
  return files.get(name);
}
export const model = (set, name) => (models.get(set) || {})[name] || (models.get('common') || {})[name];
export const people = () => grab('people', 1);
/* corners that share a number share their shading, the way the artist left them */
function open(m, pal, unit) {
  const n = m.v.length / 4, p = new Float32Array(n * 3), c = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = m.v[i * 4 + k] / unit; c.set(pal[m.v[i * 4 + 3]], i * 3); }
  return {p, c, i: m.i, n: normals(p, m.i), box: m.box, size: [m.box[3] - m.box[0], m.box[4] - m.box[1], m.box[5] - m.box[2]]};
}
export function normals(p, idx) {
  const n = new Float32Array(p.length); for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; } }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n;
}

/* ---------- paint: change a model's colours without changing the model ---------- */
const lum = c => (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255, sat = c => { const a = Math.max(...c), b = Math.min(...c); return a ? (a - b) / a : 0; };
export const isWall = c => lum(c) > .72 && sat(c) < .16, isGreen = c => c[1] > c[0] * 1.25 && c[1] > c[2] * 1.12, isDark = c => lum(c) < .5 && sat(c) < .35;
/* wall: tint for the pale parts. roof: new colour for the green parts, keeping light and dark. trim: tint for the dark parts */
export const repaint = o => c => { if (o.wall && isWall(c)) { const w = rgb(o.wall), k = lum(c) / .93; return w.map(v => Math.min(255, v * k)); } if (o.roof && isGreen(c)) { const w = rgb(o.roof), k = lum(c) / .55; return w.map(v => Math.min(255, v * k)); } if (o.trim && isDark(c)) { const w = rgb(o.trim), k = lum(c) / .4; return w.map(v => Math.min(255, v * k)); } return c; };
export const tint = h => { const w = rgb(h).map(v => v / 255); return c => c.map((v, i) => v * w[i]); };

/* ---------- a pile of triangles ---------- */
export class Solid {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.v = 0; }
  corner(x, y, z, nx, ny, nz, c, k) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c[0] * k, c[1] * k, c[2] * k); return this.v++; }
  /* four corners, counter-clockwise from the side you look at. shade: one number, or one per corner */
  quad(a, b, c, d, col, shade) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const s = Array.isArray(shade) ? shade : [shade || 1, shade || 1, shade || 1, shade || 1], q = [a, b, c, d].map((e, i) => this.corner(e[0], e[1], e[2], x, y, z, col, s[i])); this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  tri(a, b, c, col, k) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const q = [a, b, c].map(e => this.corner(e[0], e[1], e[2], x, y, z, col, k || 1)); this.i.push(...q); }
  /* box from corner to corner. top: another colour for the lid */
  box(x0, y0, z0, x1, y1, z1, col, top, foot) { const t = top || col, k = foot || 1; this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], t); this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, [k, k, 1, 1]); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, [k, k, 1, 1]); this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, [k, k, 1, 1]); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, [k, k, 1, 1]); this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col, .7); }
  /* round bar between two points */
  bar(a, b, r, col, sides, cap) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), u = Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = u.clone().cross(d).normalize(), t = d.clone().cross(s), n = sides || 8, base = this.v;
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = s.x * Math.cos(a) + t.x * Math.sin(a), y = s.y * Math.cos(a) + t.y * Math.sin(a), z = s.z * Math.cos(a) + t.z * Math.sin(a); this.corner(A.x + x * r, A.y + y * r, A.z + z * r, x, y, z, col, 1); this.corner(B.x + x * r, B.y + y * r, B.z + z * r, x, y, z, col, 1); }
    for (let i = 0; i < n; i++) { const q = base + i * 2; this.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    if (cap !== false) for (const [e, w] of [[A, -1], [B, 1]]) { const c = this.corner(e.x, e.y, e.z, d.x * w, d.y * w, d.z * w, col, 1), k = this.v; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; this.corner(e.x + (s.x * Math.cos(a) + t.x * Math.sin(a)) * r, e.y + (s.y * Math.cos(a) + t.y * Math.sin(a)) * r, e.z + (s.z * Math.cos(a) + t.z * Math.sin(a)) * r, d.x * w, d.y * w, d.z * w, col, 1); } for (let i = 0; i < n; i++) w > 0 ? this.i.push(c, k + i, k + (i + 1) % n) : this.i.push(c, k + (i + 1) % n, k + i); }
  }
  /* a model, standing on y. o: {s size, r turn, paint, snow, lean, tall stretch, shade} */
  model(m, x, y, z, o) {
    if (!m) return; const s = o.s || 1, sy = s * (o.tall || 1), C = Math.cos(o.r || 0) , S = Math.sin(o.r || 0), n = m.p.length / 3, base = this.v, lean = o.lean || 0, h = m.box[4] - m.box[1], y0 = m.box[1], memo = new Map(), ao = o.shade === undefined ? .7 : o.shade, snow = o.snow;
    for (let i = 0; i < n; i++) { const a = m.p[i * 3] * s, b = (m.p[i * 3 + 1] - y0) * sy, c = m.p[i * 3 + 2] * s, nx = m.n[i * 3], ny = m.n[i * 3 + 1], nz = m.n[i * 3 + 2]; const key = (m.c[i * 3] << 16) | (m.c[i * 3 + 1] << 8) | m.c[i * 3 + 2]; let col = memo.get(key); if (!col) { col = [m.c[i * 3], m.c[i * 3 + 1], m.c[i * 3 + 2]]; if (o.paint) col = o.paint(col); memo.set(key, col); }
      const X = a * C + c * S, Z = -a * S + c * C; if (snow && ny > .5) col = snow; this.corner(x + X - b * lean, y + b, z + Z, nx * C + nz * S, ny, -nx * S + nz * C, col, ao + (1 - ao) * Math.min(1, b / Math.min(1.6, h * sy))); }
    for (let i = 0; i < m.i.length; i++) this.i.push(base + m.i[i]);
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); const n = this.v, N = new Int8Array(n * 4), C = new Uint8Array(n * 4).fill(255); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { N[i * 4 + k] = Math.round(this.n[i * 3 + k] * 127); C[i * 4 + k] = Math.min(255, this.c[i * 3 + k]); } g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setIndex(this.v > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); return g; }
}
/* one model as its own mesh, for things that move */
export function single(m, o) { const s = new Solid(); s.model(m, 0, 0, 0, Object.assign({shade: 1}, o)); return s.geometry(); }

/* ---------- materials ---------- */
/* corner colours are stored the way a screen shows them, so they get turned into light here */
const decode = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#ifdef USE_COLOR\n diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2));\n#endif'); };
export function matte(o) { const m = new THREE.MeshLambertMaterial(Object.assign({vertexColors: true}, o)); m.onBeforeCompile = decode; return m; }
export function flat(o) { const m = new THREE.MeshBasicMaterial(Object.assign({vertexColors: true, toneMapped: false}, o)); m.onBeforeCompile = decode; return m; }
