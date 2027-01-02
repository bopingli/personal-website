/* People: one body by Kenney, thirteen sets of clothes, and the poses that make it skate.
   There are no recorded animations. Each frame says where the hips, hands and feet should be
   and the arms and legs are bent to reach. */
import * as THREE from './three.js';
import {people, normals, rgb, single, model, matte, clamp, smooth, METRE} from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Qn = () => new THREE.Quaternion(), E = new THREE.Euler();
const turnTo = (p, y, r) => Qn().setFromEuler(E.set(p, y, r, 'YXZ'));
let body = null, hats = {}, geo = null; const skins = new Map(), texes = new THREE.TextureLoader();

/* ---------- who's who ---------- */
/* the free ones, by tone; then the ones you earn, by top */
export const FREE = ['max', 'tasha', 'leo', 'ruby', 'hank'], EARNED = {1: 'racer', 3: 'office', 4: 'astro', 5: 'zombie'};
const HAIR = {tasha: ['tail', '#1d0f12'], ruby: ['tail', '#d8452b'], nana: ['bob', '#d9dce3'], leo: null};
const CREW = {Gary: ['gary', 1], Shins: ['shins', 3], Nana: ['nana', 4], Mort: ['mort', 2]};
/* anything with a name, tone, top and hat becomes a person: a rival, you, or somebody on the board */
export function who(q) { const c = q && q.n && CREW[q.n]; if (c) return {skin: c[0], hat: q.bare ? 0 : c[1]}; const top = q ? q.top | 0 : 0, tone = q && q.tone !== undefined ? clamp(q.tone | 0, 0, 4) : 1; return {skin: EARNED[top] || FREE[tone], hat: q ? q.hat | 0 : 0}; }

export async function loadPeople() {
  const rows = await people(); body = rows[0]; for (const h of rows.slice(1)) { const pal = h.palette.map(rgb), n = h.v.length / 4, p = new Float32Array(n * 3), c = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = h.v[i * 4 + k] / h.unit; c.set(pal[h.v[i * 4 + 3]], i * 3); } hats[h.name] = {p, c, i: h.i, n: normals(p, h.i), pal: h.palette}; }
  const n = body.v.length / 11, p = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const a = body.v.slice(i * 11, i * 11 + 11); for (let k = 0; k < 3; k++) { p[i * 3 + k] = a[k] / body.unit; si[i * 4 + k] = a[5 + k * 2]; sw[i * 4 + k] = a[6 + k * 2] / 100; } uv[i * 2] = a[3] / 1000; uv[i * 2 + 1] = a[4] / 1000; }
  geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(normals(p, body.i), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(body.i);
}
function skin(name) { if (!skins.has(name)) { const t = texes.load('skins/' + name + '.webp'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; skins.set(name, t); } return skins.get(name); }
const waits = new Map();
/* clothes that don't arrive get one more go, and can be asked for again after that */
const dress = (n, left) => new Promise(r => { const t = texes.load('skins/' + n + '.webp', () => r(), undefined, () => { if (left) setTimeout(() => dress(n, left - 1).then(r), 700); else { waits.delete(n); r(); } }); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const was = skins.get(n); if (was) was.userData.next = t; skins.set(n, t); });
export const loadSkins = list => Promise.all(list.map(n => { if (!waits.has(n)) waits.set(n, dress(n, 1)); return waits.get(n); }));

/* ---------- a body you can put in any position ---------- */
/* the axis each joint folds around, in the pose the body was modelled in. Get a sign wrong and the limb is wrung like a towel */
const KNEE = V(-1, 0, 0), UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const basis = (d, h, m) => { const x = d.clone().normalize(), z = h.clone().addScaledVector(x, -h.dot(x)).normalize(); return m.makeBasis(x, z.clone().cross(x), z); }, m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
export class Person {
  constructor(o) {
    this.mesh = null; this.id = {}; this.bones = body.bones.map((b, i) => { const e = new THREE.Bone(); e.name = b.n; this.id[b.n] = i; return e; }); this.bq = body.bones.map(b => new THREE.Quaternion(...b.q)); this.bp = body.bones.map(b => V(...b.p)); this.up = body.bones.map(b => b.up);
    this.lp = this.bp.map((p, i) => this.up[i] < 0 ? p.clone() : p.clone().sub(this.bp[this.up[i]]).applyQuaternion(this.bq[this.up[i]].clone().invert())); this.lq = this.bq.map((q, i) => this.up[i] < 0 ? q.clone() : this.bq[this.up[i]].clone().invert().multiply(q));
    this.bones.forEach((b, i) => { b.position.copy(this.lp[i]); b.quaternion.copy(this.lq[i]); if (this.up[i] >= 0) this.bones[this.up[i]].add(b); }); this.Q = this.bq.map(q => q.clone()); this.P = this.bp.map(p => p.clone());
    this.mat = new THREE.MeshLambertMaterial(); this.mesh = new THREE.SkinnedMesh(geo, this.mat); this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.worn = []; if (o) this.wear(o);
  }
  wear(o) { this.mat.map = skin(o.skin); this.mat.needsUpdate = true; for (const h of this.worn) { h.parent.remove(h); h.geometry.dispose(); } this.worn = []; const put = (h, at, s, col, r) => { if (!h) return; const g = this.headGear(h, s || 1, col); const e = new THREE.Mesh(g, this.hatMat || (this.hatMat = matte())); e.castShadow = true; e.position.copy(at).applyQuaternion(this.bq[this.id.Head].clone().invert()); e.quaternion.copy(this.bq[this.id.Head]).invert(); if (r) e.quaternion.multiply(turnTo(...r)); this.bones[this.id.Head].add(e); this.worn.push(e); };
    const hair = HAIR[o.skin], covered = o.hat === 3; if (hair && !covered) put(hats[hair[0]], hair[0] === 'bob' ? V(0, .27, .0) : V(0, .22, -.2), 1, hair[1]); if (o.skin === 'nana') put(hats.glasses, V(0, .2, .27), 1, '#2b3350');
    if (o.hat === 1) put(hats.cap, V(0, .31, .0), 1.03, null, [.06, 0, 0]); if (o.hat === 4) put(hats.straw, V(0, .34, .0), 1.02, '#f0c25a'); if (o.hat === 3) put(hats.helmet, V(0, .2, .02), 1.04, '#f2b92e'); if (o.hat === 2) this.cone(); }
  headGear(h, s, col) { const g = new THREE.BufferGeometry(), c = h.c.slice(); if (col) { const w = rgb(col), first = rgb(h.pal[0]), k0 = Math.max(1, first[0] + first[1] + first[2]); for (let i = 0; i < c.length; i += 3) { if (h.pal.length > 2 && Math.abs(c[i] - first[0]) + Math.abs(c[i + 1] - first[1]) + Math.abs(c[i + 2] - first[2]) > 30) continue; const k = h.pal.length > 2 ? 1 : clamp((c[i] + c[i + 1] + c[i + 2]) / k0, .75, 1); for (let j = 0; j < 3; j++) c[i + j] = w[j] * k; } } g.setAttribute('position', new THREE.BufferAttribute(h.p.map(v => v * s), 3)); g.setAttribute('normal', new THREE.BufferAttribute(h.n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setIndex(h.i); return g; }
  cone() { const e = new THREE.Mesh(single(model('common', 'cone'), {s: 1.05}), this.hatMat || (this.hatMat = matte())); e.castShadow = true; e.position.copy(V(0, .36, .0)).applyQuaternion(this.bq[this.id.Head].clone().invert()); e.quaternion.copy(this.bq[this.id.Head]).invert().multiply(turnTo(-.08, .4, .1)); this.bones[this.id.Head].add(e); this.worn.push(e); }
  /* turn a joint by rot from the way it was modelled; its position follows from its parent */
  set(i, q) { const u = this.up[i], b = this.bones[i]; this.Q[i].copy(q); if (u < 0) { b.quaternion.copy(q); return; } b.quaternion.copy(this.Q[u]).invert().multiply(q); this.P[i].copy(this.lp[i]).applyQuaternion(this.Q[u]).add(this.P[u]); }
  turn(k, rot) { const i = this.id[k]; this.set(i, rot.clone().multiply(this.bq[i])); }
  keep(k) { const i = this.id[k]; this.set(i, this.Q[this.up[i]].clone().multiply(this.lq[i])); }
  /* bend a two-part limb so its end lands on target, with the joint pushed toward pole */
  limb(a, b, c, target, pole, hinge) {
    const A = this.id[a], B = this.id[b], C = this.id[c], u = this.up[A], P = this.lp[A].clone().applyQuaternion(this.Q[u]).add(this.P[u]), l1 = this.bp[A].distanceTo(this.bp[B]), l2 = this.bp[B].distanceTo(this.bp[C]), D = target.clone().sub(P); let d = D.length(); const m = (l1 + l2) * .998, lo = Math.abs(l1 - l2) + .02; if (d > m) { D.multiplyScalar(m / d); d = m; } if (d < lo) { D.multiplyScalar(lo / (d || 1e-4)); d = lo; }
    const w = D.clone().normalize(), n = pole.clone().addScaledVector(w, -pole.dot(w)).normalize(), ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca), joint = P.clone().addScaledVector(w, l1 * ca).addScaledVector(n, l1 * sa), end = P.clone().add(D), h = w.clone().cross(n);
    for (const [i, j, from, to] of [[A, B, P, joint], [B, C, joint, end]]) { const R = basis(to.clone().sub(from), h, m1).multiply(basis(this.bp[j].clone().sub(this.bp[i]), hinge, m2).invert()); this.set(i, Qn().setFromRotationMatrix(R).multiply(this.bq[i])); }
  }
  /* p: see POSE below. feet and hands are already in body space */
  pose(p, lf, rf, fl, fr) {
    const hips = this.id.Hips; this.P[hips].set(p.hx, p.hy, p.hz); this.bones[hips].position.copy(this.P[hips]); const hq = turnTo(p.hp, p.hw, p.hr), cq = turnTo(p.cp, p.cw, p.cr), nq = turnTo(p.np, p.nw, p.nr); this.turn('Hips', hq); this.turn('Spine', hq.clone().slerp(cq, .4)); this.turn('Chest', hq.clone().slerp(cq, .75)); this.turn('UpperChest', cq); this.turn('Neck', cq.clone().slerp(nq, .5)); this.turn('Head', nq);
    this.limb('LeftUpLeg', 'LeftLeg', 'LeftFoot', lf, V(p.lkx, p.lky, p.lkz), KNEE); this.turn('LeftFoot', fl); this.keep('LeftToes'); this.limb('RightUpLeg', 'RightLeg', 'RightFoot', rf, V(p.rkx, p.rky, p.rkz), KNEE); this.turn('RightFoot', fr); this.keep('RightToes');
    this.turn('LeftShoulder', cq); this.limb('LeftArm', 'LeftForeArm', 'LeftHand', V(p.hx + p.lhx, p.hy + p.lhy, p.hz + p.lhz), V(p.lex, p.ley, p.lez), UP); this.turn('RightShoulder', cq); this.limb('RightArm', 'RightForeArm', 'RightHand', V(p.hx + p.rhx, p.hy + p.rhy, p.hz + p.rhz), V(p.rex, p.rey, p.rez), DOWN);
    for (const s of ['Left', 'Right']) { this.keep(s + 'Hand'); for (const f of ['Thumb1', 'Thumb2', 'Index1', 'Index2', 'Index3']) this.keep(s + 'Hand' + f); }
  }
}

/* ---------- poses ---------- */
/* h hips, c chest, n head (x y z position; p pitch, w turn, r roll), lf rf feet on the board, lk rk which way the knees point, lh rh hands from the hips, le re elbows, t toes. Rolling is toward +x with the chest to the camera. */
const RIDE = {hx: -.03, hy: .41, hz: -.04, hp: 0, hw: .35, hr: 0, cp: .2, cw: .6, cr: 0, np: .02, nw: 1.2, nr: 0, lfx: .26, lfy: 0, lfz: .02, rfx: -.26, rfy: 0, rfz: .02, lkx: .4, lky: 0, lkz: 1, rkx: -.4, rky: 0, rkz: 1, lhx: .54, lhy: .33, lhz: .14, rhx: -.42, rhy: .34, rhz: .2, lex: 0, ley: -1, lez: -.3, rex: 0, rey: -1, rez: -.4, lt: .15, rt: .05};
const P = o => Object.assign({}, RIDE, o);
const POSE = {
  ride: RIDE,
  crouch: P({hy: .25, hx: -.05, hz: -.12, cp: .6, hp: .12, lhx: .56, lhy: .22, lhz: .3, rhx: -.34, rhy: .24, rhz: .22, lkx: .6, rkx: -.6}),
  rise: P({hy: .47, hx: -.02, cp: .06, lhx: .42, lhy: .84, lhz: .06, rhx: -.38, rhy: .8, rhz: .12, nw: 1.1}),
  tuck: P({hy: .26, hx: -.03, hz: -.08, cp: .36, lhx: .6, lhy: .66, lhz: .12, rhx: -.4, rhy: .66, rhz: .14, lkx: .6, rkx: -.6}),
  fall: P({hy: .45, hx: -.02, cp: .26, np: .25, lhx: .57, lhy: .6, lhz: .14, rhx: -.45, rhy: .6, rhz: .18}),
  flip: P({hy: .32, hz: -.08, cp: .45, np: .36, lhx: .62, lhy: .62, lhz: .1, rhx: -.42, rhy: .64, rhz: .12, lkx: .7, rkx: -.7, nw: .75}),
  grab: P({hy: .15, hx: .0, hz: -.2, hp: .25, cp: 1.12, cw: .3, cr: .06, np: .3, nw: .95, lhx: .5, lhy: .62, lhz: .06, rhx: -.03, rhy: -.2, rhz: .37, rex: -1, rey: .1, rez: .4, lkx: .9, rkx: -.9, lky: .3, rky: .3}),
  man: P({hy: .37, hx: -.17, cp: .1, cr: .05, lhx: .5, lhy: .56, lhz: .1, rhx: -.46, rhy: .52, rhz: .2, np: .14}),
  grind: P({hy: .33, hx: -.02, hz: -.08, cp: .32, lhx: .58, lhy: .48, lhz: .16, rhx: -.42, rhy: .52, rhz: .16, np: .18}),
  five: P({hy: .34, hx: -.18, cp: .12, lhx: .52, lhy: .62, lhz: .1, rhx: -.42, rhy: .42, rhz: .2, np: .14}),
  nose: P({hy: .33, hx: .12, cp: .42, lhx: .56, lhy: .34, lhz: .2, rhx: -.42, rhy: .72, rhz: .14, np: .24}),
  slide: P({hy: .33, hx: -.05, hz: 0, hw: 1.25, cw: 1.35, cp: .3, nw: 1.5, lhx: .2, lhy: .5, lhz: -.56, rhx: .1, rhy: .5, rhz: .56, lex: -.2, lez: 0, rex: -.2, rez: 0, lkx: 1, lkz: -.35, rkx: 1, rkz: .35, lt: 1.45, rt: 1.6}),
  smith: P({hy: .32, hx: -.09, hz: -.12, cp: .42, cw: .8, lhx: .58, lhy: .36, lhz: .22, rhx: -.36, rhy: .7, rhz: .06, np: .26}),
  ball: P({hy: .24, hx: 0, hz: 0, hp: .5, cp: 1.0, hw: .9, cw: 1.1, np: .8, nw: 1.1, lfx: .24, lfy: .1, lfz: .06, rfx: -.1, rfy: .16, rfz: .1, lhx: .6, lhy: .2, lhz: .1, rhx: .3, rhy: .2, rhz: .5, lkx: .9, lkz: .4, rkx: .6, rkz: .9}),
  splat: P({hy: .1, hx: -.1, hp: -.2, hw: 1.2, cp: .35, cw: 1.3, np: .1, nw: 1.4, lfx: .4, lfy: 0, lfz: -.16, rfx: .36, rfy: 0, rfz: .2, lhx: -.1, lhy: .1, lhz: -.42, rhx: -.12, rhy: .1, rhz: .42, lkx: .3, lky: 1, lkz: 0, rkx: .3, rky: 1, rkz: 0, lt: 1.4, rt: 1.6}),
  stand: P({hy: .505, hx: .0, hz: -.01, hw: .3, cp: .03, cw: .36, np: .02, nw: .1, lhx: .27, lhy: .09, lhz: .06, rhx: -.24, rhy: .09, rhz: .16, lex: .3, ley: 0, lez: -1, rex: -.4, rey: 0, rez: -1, lfx: .15, rfx: -.15, lfz: 0, rfz: 0, lkx: .3, rkx: -.3, lt: .5, rt: .05}),
  folded: P({hy: .51, hz: 0, hx: 0, hw: .1, cp: -.03, cw: .1, np: .02, nw: .1, lhx: -.03, lhy: .33, lhz: .2, rhx: .04, rhy: .27, rhz: .22, lex: 1, ley: -.45, lez: .1, rex: -1, rey: -.45, rez: .1, lfx: .16, rfx: -.16, lfz: 0, rfz: 0, lt: .4, rt: -.3}),
  wave: P({hy: .505, hz: 0, hx: 0, hw: .2, cp: 0, cw: .25, cr: .08, np: -.04, nw: .25, nr: -.1, lhx: .42, lhy: .9, lhz: .06, rhx: -.22, rhy: .09, rhz: .1, lex: 1, ley: -.4, lez: -.2, rex: -.4, rey: 0, rez: -1, lfx: .15, rfx: -.15, lfz: 0, rfz: 0, lt: .4, rt: -.2}),
  cheer: P({hy: .5, hz: 0, hx: 0, hw: .2, cp: -.06, cw: .2, np: -.12, nw: .25, lhx: .46, lhy: .97, lhz: .06, rhx: -.42, rhy: .97, rhz: .12, lex: 1, ley: -.3, lez: 0, rex: -1, rey: -.3, rez: 0, lfx: .16, rfx: -.16, lfz: 0, rfz: 0, lt: .4, rt: -.3}),
  hips: P({hy: .505, hz: 0, hx: 0, hw: 0, cp: 0, cw: .06, np: .02, nw: .3, lhx: .25, lhy: .15, lhz: -.01, rhx: -.25, rhy: .15, rhz: .0, lex: 1, ley: .15, lez: -.35, rex: -1, rey: .15, rez: -.35, lfx: .17, rfx: -.17, lfz: 0, rfz: 0, lt: .45, rt: -.35})
};
const KEYS = Object.keys(RIDE), into = (a, b, k) => { for (const q of KEYS) a[q] += (b[q] - a[q]) * k; return a; };
const TURNS = {L: {roll: 1}, R: {roll: -1}, D: {yaw: .5}, LL: {roll: 2}, RD: {roll: -1, yaw: .5}, DD: {yaw: 1}, LD: {roll: 1, yaw: 1}, DU: {pitch: 1}, LDL: {roll: 2, yaw: 1}, RDR: {roll: -2, yaw: 1}, UD: {body: 1}, UDU: {body: 1, spin: 1}};
const DECK = .227, SOLE = .095, TAU = Math.PI * 2, still = P({});

/* ---------- somebody on a board ---------- */
export class Rider {
  constructor(o) {
    this.group = new THREE.Group(); this.lean = new THREE.Group(); this.group.add(this.lean); this.person = new Person(o); this.lean.add(this.person.mesh); this.board = new THREE.Group(); const b = new THREE.Mesh(single(model('common', 'board'), {s: 1.5, r: Math.PI / 2}), this.boardMat = matte()); b.castShadow = b.receiveShadow = true; this.deck = b; this.board.add(b); this.group.add(this.board); this.p = P({}); this.pop = 9; this.was = 'ground'; this.fell = 0; this.tilt = 0; this.loose = null; this.sway = Math.random() * 6; this.nose = 0; this.gyaw = 0; this.groll = 0; this.body = 0;
  }
  wear(o) { this.person.wear(o); if (this.ghostly) this.ghost(this.ghostly); }
  /* see-through, for the one you're racing */
  ghost(a) {
    this.ghostly = a; const veil = this.veil || (this.veil = new THREE.MeshLambertMaterial({color: '#8db9ff', emissive: '#3d78e8', emissiveIntensity: .5, transparent: true, opacity: a})), hide = this.hide || (this.hide = new THREE.MeshBasicMaterial({colorWrite: false})), all = [this.person.mesh, this.deck, ...this.person.worn]; for (const e of all) { e.material = veil; e.castShadow = false; e.renderOrder = 6; }
    /* the same shapes again, drawn first and invisibly, so you never see an arm through a chest */
    if (this.masks) for (const m of this.masks) m.parent && m.parent.remove(m); this.masks = all.map(e => { let m; if (e.isSkinnedMesh) { m = new THREE.SkinnedMesh(e.geometry, hide); m.bind(e.skeleton, e.bindMatrix); } else m = new THREE.Mesh(e.geometry, hide); m.frustumCulled = false; m.renderOrder = 5; e.add(m); return m; });
  }
  /* standing about: pose is one of the still ones above */
  hang(dt, name, time, board) { const t = P(POSE[name]), q = time + this.sway; t.hy += Math.sin(q * 2.1) * .008; t.cp += Math.sin(q * 2.1 + .6) * .02; t.nw += Math.sin(q * .55) * .25; t.np += Math.sin(q * .8) * .05; if (name === 'wave') t.lhx += Math.sin(q * 7) * .14; if (name === 'cheer') { const j = Math.abs(Math.sin(q * 5.2)); this.group.position.y += j * .16; t.lhy -= (1 - j) * .16; t.rhy -= (1 - j) * .16; t.hy -= (1 - j) * .1; } into(this.p, t, dt ? 1 - Math.exp(-9 * dt) : 1); this.board.visible = !!board; const y = board ? DECK : SOLE; this.lean.rotation.set(0, 0, 0); this.lean.position.set(0, 0, 0); this.board.position.set(0, 0, 0); this.board.rotation.set(0, 0, 0); this.group.rotation.z = 0; this.place(y); }
  place(y) { const p = this.p; const f = (x, h, z) => V(x, y + h, z), hy = p.hy; p.hy += y; this.person.pose(p, f(p.lfx, p.lfy, p.lfz), f(p.rfx, p.rfy, p.rfz), turnTo(0, p.lt, 0), turnTo(0, p.rt, 0)); p.hy = hy; }
  /* v: {s the run, x y in route units (smoothed), slope, crouch 0-1, near 0-1 (a jump is coming), time, dt} */
  ride(v) {
    const s = v.s, dt = v.dt, k = r => dt ? 1 - Math.exp(-r * dt) : 1, G = this.group, air = s.mode === 'air', t = s.trick, T = t && TURNS[t.id], time = v.time + this.sway; G.position.set(v.x / METRE, v.y / METRE, 0); this.board.visible = true;
    if (s.mode === 'bail') return this.tumble(v); if (this.was === 'bail') { this.loose = null; this.body = 0; } if (air && this.was !== 'air' && s.popped) this.pop = 0; if (air && s.popped && s.n - s.airFrom < 3) this.pop = 0; this.was = s.mode; this.pop += dt;
    /* lean with the ground, or with the arc */
    const tilt = s.mode === 'ground' ? Math.atan(v.slope) : s.mode === 'rail' ? Math.atan(v.slope) : clamp(s.vy / 2600, -.2, .26); this.tilt += (tilt - this.tilt) * k(air ? 7 : 24); G.rotation.z = this.tilt;
    /* pick a pose */
    let want = P({}), rate = 13, nose = 0, yaw = 0, roll = 0, lift = 0; const left = v.left === undefined ? 200 : v.left;
    if (s.mode === 'ground') { if (s.man) { want = P(POSE.man); const w = clamp(s.manual / 260, 0, 1); want.hx += Math.sin(time * 9) * .05 * (.4 + w); want.cr += Math.sin(time * 7.3) * .12 * (.3 + w); want.lhy += Math.sin(time * 9.4) * .14 * (.3 + w); want.rhy -= Math.sin(time * 9.4) * .14 * (.3 + w); nose = .27 + Math.sin(time * 8) * .035 * (1 + w); } else { const c = clamp(Math.max(v.crouch, v.near * .75), 0, 1); into(want, POSE.crouch, c); want.hy += Math.sin(time * 5.2) * .012; want.cw += Math.sin(time * 1.7) * .06; want.lhy += Math.sin(time * 2.6) * .05; rate = v.crouch > .3 ? 22 : 12; } }
    else if (s.mode === 'rail') { const g = {'-': 'grind', L: 'five', R: 'nose', D: 'slide', U: 'smith'}[s.grind] || 'grind'; want = P(POSE[g]); want.cr += Math.sin(time * 8) * .06; want.lhy += Math.sin(time * 7.3) * .08; want.rhy -= Math.sin(time * 7.3) * .08; nose = {L: .3, R: -.3, U: -.16}[s.grind] || 0; yaw = s.grind === 'D' ? Math.PI / 2 : s.grind === 'U' ? .3 : 0; roll = s.grind === 'U' ? .16 : 0; rate = 17; }
    else { const up = clamp(s.vy / 700, 0, 1), dn = clamp(-s.vy / 700, 0, 1), soon = clamp(1 - left / 26, 0, 1); want = P(POSE.tuck); into(want, POSE.rise, up * (1 - smooth(this.pop / .28))); into(want, POSE.fall, Math.max(soon, dn * .5)); if (t && T) into(want, POSE.flip, T.body ? 0 : .9); if (t && t.id === 'U') { want = P(POSE.grab); rate = 16; } if (T && T.body) { want = P(POSE.tuck); want.hy = .2; want.cp = .8; want.lhx = .5; want.lhy = .2; want.lhz = .3; want.rhx = -.1; want.rhy = .16; want.rhz = .5; } nose = s.popped ? .62 * Math.exp(-this.pop * 8) * smooth(this.pop / .05) : 0; nose -= dn * .08; }
    into(this.p, want, k(rate)); this.nose += (nose - this.nose) * k(20); this.gyaw += (yaw - this.gyaw) * k(16); this.groll += (roll - this.groll) * k(16);
    /* the board, and how far through its turn it is */
    let bx = 0, bw = this.gyaw, bp = this.nose, br = this.groll, spin = 0, flip = 0; if (t && T) { const q = clamp((t.t + (v.lead || 0) * 120) / t.dur, 0, 1), e = q < .5 ? 2 * q * q * .6 + q * .4 : 1 - ((1 - q) * (1 - q) * 2 * .6 + (1 - q) * .4), away = Math.sin(clamp(q / .92, 0, 1) * Math.PI); if (T.roll) bx = -T.roll * TAU * e; if (T.yaw) bw += T.yaw * TAU * e; if (T.pitch) bp += T.pitch * TAU * e; if (T.body) { flip = TAU * smooth(q * .5 + q * q * .5); if (T.spin) spin = TAU * smooth(q); } else lift = .2 * away; }
    const B = this.board, dip = lift * .55; B.position.set(0, -dip, 0); B.rotation.set(0, 0, 0); B.quaternion.copy(turnTo(0, bw, 0)).multiply(Qn().setFromAxisAngle(V(0, 0, 1), bp)).multiply(Qn().setFromAxisAngle(V(1, 0, 0), bx + br)); if (bp && !(T && T.pitch)) { const d = bp > 0 ? -.22 : .22; B.position.y += -Math.sin(bp) * d; B.position.x += d * (1 - Math.cos(bp)); } B.position.applyAxisAngle(V(0, 0, 1), 0);
    /* wheels turn over about the middle of the board */
    if (bx) { const c = V(0, .12, 0); B.position.add(c).sub(c.clone().applyQuaternion(B.quaternion)); }
    /* feet stay on the deck unless the board is off turning over by itself */
    const free = T && !T.body ? smooth(lift / .1) : 0, dq = turnTo(0, this.gyaw, 0).multiply(Qn().setFromAxisAngle(V(0, 0, 1), this.nose)).multiply(Qn().setFromAxisAngle(V(1, 0, 0), this.groll)), foot = (x, h, z, a) => { const on = V(x, DECK + h, z).applyQuaternion(dq).add(V(0, B.position.y + dip, 0)), off = V(x * 1.12, DECK + .02 + lift, z + a * .1 * free); return on.lerp(off, free); }, p = this.p, sl = s.mode === 'rail' && s.grind === 'D' ? 1 : 0, fq = r => Qn().setFromAxisAngle(V(0, 0, 1), this.nose * (1 - free)).multiply(turnTo(free * .25, r, 0));
    const lf = foot(p.lfx, p.lfy, p.lfz, -1), rf = foot(p.rfx, p.rfy, p.rfz, 1); if (sl) { lf.set(lf.x, lf.y, lf.z); } const hy = p.hy; p.hy += lift * .5 + DECK; this.person.pose(p, lf, rf, fq(p.lt), fq(p.rt)); p.hy = hy;
    /* whole-body turns happen around the belt, not the wheels */
    this.lean.position.set(0, 0, 0); this.lean.quaternion.identity(); if (flip || spin) { const c = V(0, .72, 0), R = Qn().setFromAxisAngle(V(0, 0, 1), flip).multiply(turnTo(0, spin, 0)), off = c.clone().sub(c.clone().applyQuaternion(R)); this.lean.quaternion.copy(R); this.lean.position.copy(off); B.position.applyQuaternion(R).add(off); B.quaternion.premultiply(R); }
  }
  /* down you go: one roll, a sit, and back on */
  tumble(v) {
    const s = v.s, dt = v.dt, q = clamp(1 - (s.bailT - (v.lead || 0) * 120) / 92, 0, 1), G = this.group; if (this.was !== 'bail' || !this.loose) { this.loose = {x: 0, y: .25, z: 0, vx: 2.6, vy: 3.6, vz: 1.4 * (Math.random() < .5 ? -1 : .6), a: 0, w: 9 + Math.random() * 5, yaw: 0}; this.was = 'bail'; } G.rotation.z = 0; this.tilt = 0; const roll = smooth(q / .58), sit = smooth((q - .46) / .14), up = smooth((q - .74) / .22), want = P(POSE.ball); into(want, POSE.splat, sit); into(want, POSE.ride, up); into(this.p, want, dt ? 1 - Math.exp(-20 * dt) : 1); const flail = (1 - sit) * .3; this.p.lhy += Math.sin(v.time * 21) * flail * .3; this.p.rhy += Math.cos(v.time * 19) * flail * .3;
    const L = this.loose; L.vy -= 15 * dt; L.x += L.vx * dt; L.y += L.vy * dt; L.z += L.vz * dt; L.a += L.w * dt; L.yaw += 5 * dt; const f = .02 + (v.floor === undefined ? 0 : (v.floor(L.x) - v.y) / METRE); if (L.y < f) { L.y = f; L.vy = Math.abs(L.vy) * .45; L.w *= -.55; L.vx *= .7; } const back = smooth((q - .68) / .2), B = this.board; B.position.set(L.x * (1 - back), L.y * (1 - back) + Math.sin(back * Math.PI) * .12, L.z * (1 - back)); B.quaternion.copy(turnTo(L.a * .3, L.yaw, L.a)).slerp(Qn(), back);
    const a = -TAU * roll, c = V(0, .5, 0), R = Qn().setFromAxisAngle(V(0, 0, 1), a), off = c.clone().sub(c.clone().applyQuaternion(R)); this.lean.quaternion.copy(R); this.lean.position.copy(off); const lift = SOLE + (DECK - SOLE) * up, p = this.p, hy = p.hy; p.hy += lift; const ft = (x, h, z) => V(x, lift + h, z); this.person.pose(p, ft(p.lfx, p.lfy, p.lfz), ft(p.rfx, p.rfy, p.rfz), turnTo(-.6 * sit * (1 - up), p.lt, 0), turnTo(-.6 * sit * (1 - up), p.rt, 0)); p.hy = hy;
  }
}
/* a still copy of somebody, for the crowd: one plain mesh, no skeleton */
export function statue(skinName, pose, seed) {
  const m = new Person({skin: skinName, hat: 0}), p = P(POSE[pose]); p.lhx += Math.sin(seed * 9) * .12; p.rhx += Math.sin(seed * 5) * .12; p.lhy += Math.sin(seed * 3) * .14; p.rhy += Math.sin(seed * 7) * .14; p.cr += Math.sin(seed * 4) * .1; p.hy += SOLE; m.pose(p, V(p.lfx, SOLE, p.lfz), V(p.rfx, SOLE, p.rfz), turnTo(0, p.lt, 0), turnTo(0, p.rt, 0)); m.mesh.updateMatrixWorld(true); m.mesh.skeleton.update();
  const n = geo.attributes.position.count, out = new Float32Array(n * 3), v = V(0, 0, 0); for (let i = 0; i < n; i++) { v.fromBufferAttribute(geo.attributes.position, i); m.mesh.applyBoneTransform(i, v); v.toArray(out, i * 3); } return {p: out, n: normals(out, body.i), uv: geo.attributes.uv.array, i: body.i};
}
export {POSE, skin};
