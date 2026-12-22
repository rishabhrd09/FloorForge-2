// Dream Lake City — story mode creatures and props: calves (velvet coat, big soft eyes, four rigged legs), peacocks
// (iridescent neck, a train of eyed feathers that rises into a full fan) and the story props (makhan pot, flower
// jhula seat, leaf lamps). Several animals share ONE SkinnedMesh (one skeleton with a bone set per animal) so a herd
// or a group of peacocks is a single draw call. Animation controllers live here too (gaits, idles, display).
import * as THREE from 'three';
import { Sculpt, Rig, MAT, Spring, rgb, mix3, scale3, sstep, lerp, clamp01, drift } from './story-sculpt.js';
import { GOLD, add3, unit } from './story-figures.js';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const LEGS = [['HL', 0], ['FL', 0.25], ['HR', 0.5], ['FR', 0.75]];
const PEA_LEGS = [['L', 0], ['R', Math.PI]];
const wrapA = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const approach = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const gold = (t = 0) => (t >= 0 ? mix3(GOLD.base, GOLD.light, clamp01(t)) : mix3(GOLD.base, GOLD.deep, clamp01(-t)));

/** Build N animals into one skinned mesh. sculptOne(S, bone(name) -> index, variant) appends one animal. */
function herdMesh(n, boneDefs, sculptOne, variants, material) {
  const S = new Sculpt();
  const defs = [];
  for (let i = 0; i < n; i++) {
    const off = defs.length;
    const idx = Object.fromEntries(boneDefs.map((d, j) => [d.name, off + j]));
    for (const d of boneDefs) defs.push({ name: `${d.name}${i}`, parent: d.parent ? `${d.parent}${i}` : null, pos: d.pos });
    sculptOne(S, idx, variants[i % variants.length], i);
  }
  const rig = new Rig(defs);
  const geometry = S.toGeometry();
  const mesh = new THREE.SkinnedMesh(geometry, material);
  for (const node of rig.nodes) if (!node.parent) mesh.add(node.bone);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(rig.bones));
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = false;
  mesh.userData.skipDielectricSanitize = true;
  return { mesh, rig, geometry, tris: S.tris };
}

// ---- calf ------------------------------------------------------------------------------------------------------------
const CALF_BONES = [
  { name: 'body', parent: null, pos: [0, 0.60, 0] }, { name: 'neck', parent: 'body', pos: [0, 0.66, 0.25] }, { name: 'head', parent: 'neck', pos: [0, 0.80, 0.40] },
  { name: 'earL', parent: 'head', pos: [0.070, 0.865, 0.455] }, { name: 'earR', parent: 'head', pos: [-0.070, 0.865, 0.455] },
  { name: 'tail1', parent: 'body', pos: [0, 0.640, -0.345] }, { name: 'tail2', parent: 'tail1', pos: [0, 0.45, -0.40] }, { name: 'bell', parent: 'neck', pos: [0, 0.69, 0.43] },
  { name: 'FLu', parent: 'body', pos: [0.072, 0.53, 0.20] }, { name: 'FLl', parent: 'FLu', pos: [0.074, 0.29, 0.215] },
  { name: 'FRu', parent: 'body', pos: [-0.072, 0.53, 0.20] }, { name: 'FRl', parent: 'FRu', pos: [-0.074, 0.29, 0.215] },
  { name: 'HLu', parent: 'body', pos: [0.078, 0.55, -0.25] }, { name: 'HLl', parent: 'HLu', pos: [0.080, 0.29, -0.29] },
  { name: 'HRu', parent: 'body', pos: [-0.078, 0.55, -0.25] }, { name: 'HRl', parent: 'HRu', pos: [-0.080, 0.29, -0.29] },
];
export const CALF_VARIANTS = [
  // fawn Gir-style calves: honey coats, cream bellies and muzzles, a small white blaze
  { coat: rgb('#c8935e'), patch: rgb('#e9d2b2'), patchAmt: 0.25, muzzle: rgb('#ecc7b4'), blaze: 1, seed: 1 },
  { coat: rgb('#d9ab78'), patch: rgb('#f3e6d2'), patchAmt: 0.30, muzzle: rgb('#e9c2ae'), blaze: 1, seed: 2 },
  { coat: rgb('#f0e6d6'), patch: rgb('#b98352'), patchAmt: 0.45, muzzle: rgb('#e6b4a6'), blaze: 0, seed: 3 },
];

function sculptCalf(S, B, V) {
  const m0 = S.vcount;
  const { coat: white, patch: fawn, muzzle: pink } = V;
  const cream = mix3(white, rgb('#d6c8b2'), 0.6), hoof = rgb('#3e3029'), dark = rgb('#141012');
  const coat = (p, shade = 0) => {
    const n = Math.sin(p[0] * 9 + V.seed * 1.7) * Math.sin(p[1] * 7 + p[2] * 5.2 + V.seed) + 0.7 * Math.sin(p[2] * 6.3 + 2 + p[0] * 3 + V.seed * 2.3);
    const c = mix3(white, fawn, sstep(0.55, 0.95, n) * V.patchAmt);
    return mix3(c, cream, clamp01(-shade) * 0.7);
  };
  S.mat = MAT.velvet;
  // barrel and chest
  S.tube({
    path: [[0, 0.585, -0.34], [0, 0.615, -0.20], [0, 0.605, 0.0], [0, 0.620, 0.17], [0, 0.650, 0.27]],
    radius: [[0.088, 0.104], [0.136, 0.158], [0.144, 0.166], [0.134, 0.160], [0.100, 0.122]], seg: 18, rings: 14, up: [0, 1, 0], capA: 0.9, capB: 0.5,
    color: (t, phi, p) => coat(p, -Math.sin(phi) * 0.9 - 0.2), skin: B.body,
  });
  // neck
  S.tube({
    path: [[0, 0.645, 0.24], [0, 0.735, 0.34], [0, 0.820, 0.405]], radius: [[0.085, 0.104], [0.064, 0.078], [0.056, 0.062]], seg: 14, rings: 8, up: [0, 0.6, -0.8], capA: 0, capB: 0,
    color: (t, phi, p) => coat(p, 0.2), skin: (t) => (t < 0.5 ? [B.body, 1 - t * 2, B.neck, t * 2] : [B.neck, 2 - t * 2, B.head, t * 2 - 1]),
  });
  // head: broad forehead, soft muzzle
  S.ball({ c: [0, 0.845, 0.465], r: [0.072, 0.074, 0.088], seg: 16, rings: 11, color: (dx, dy, dz, p) => mix3(coat(p, dy * 0.3), rgb('#fbf5ea'), (V.blaze || 0) * sstep(0.30, 0.12, Math.abs(dx)) * sstep(0.35, 0.7, dz) * sstep(-0.35, 0.1, dy)), skin: B.head });
  S.tube({
    path: [[0, 0.835, 0.505], [0, 0.812, 0.565], [0, 0.796, 0.612]], radius: [[0.060, 0.058], [0.050, 0.046], [0.046, 0.038]], seg: 14, rings: 7, up: [0, 1, 0.3], capA: 0, capB: 0.85,
    color: (t, phi, p) => mix3(coat(p), pink, sstep(0.66, 1.0, t) * 0.85), skin: B.head,
  });
  S.mat = MAT.gem; // wet nose
  for (const sd of [1, -1]) S.ball({ c: [sd * 0.019, 0.800, 0.640], r: [0.007, 0.005, 0.004], seg: 6, rings: 4, color: scale3(pink, 0.45), skin: B.head });
  for (const sd of [1, -1]) {
    // big soft eye: dark glossy ball, a catch-light, a lid and long lashes
    S.mat = MAT.eye;
    S.ball({ c: [sd * 0.058, 0.862, 0.515], r: [0.0115, 0.0150, 0.0150], rot: [0, sd * 0.55, 0], seg: 12, rings: 9, color: (dx, dy, dz) => mix3(dark, rgb('#4a2e22'), 0.35 * sstep(0.2, -0.8, dy)), skin: B.head });
    S.mat = MAT.glow;
    S.ball({ c: [sd * 0.0645, 0.8705, 0.5245], r: [0.0022, 0.0028, 0.0012], rot: [0, sd * 0.55, 0], seg: 6, rings: 4, color: rgb('#fff8ee'), skin: B.head });
    S.mat = MAT.velvet;
    S.ball({ c: [sd * 0.056, 0.871, 0.512], r: [0.0130, 0.0088, 0.0160], rot: [0.2, sd * 0.55, 0], seg: 10, rings: 6, color: coat([0, 0.87, 0.5], 0), skin: B.head });
    S.mat = MAT.hair;
    for (let l = 0; l < 6; l++) {
      const a = lerp(-0.7, 0.8, l / 5), c = [sd * (0.058 + 0.012 * Math.sin(0.55) + Math.sin(a) * 0.006), 0.8655, 0.515 + Math.cos(a) * 0.012];
      S.tube({ path: [c, add3(c, [sd * 0.006, 0.004, 0.008]), add3(c, [sd * 0.012, 0.010, 0.010])], radius: [0.0009, 0.0006, 0.0002], seg: 4, rings: 3, capA: 0, color: dark, skin: B.head });
    }
    // horn buds, ears: big, soft, leaf-shaped with a pink lining
    S.mat = MAT.velvet;
    S.ball({ c: [sd * 0.038, 0.912, 0.455], r: [0.012, 0.014, 0.012], seg: 7, rings: 5, color: mix3(cream, rgb('#c8b496'), 0.5), skin: B.head });
    S.ball({ c: [sd * 0.130, 0.850, 0.455], r: [0.072, 0.032, 0.011], rot: [0.45, sd * 0.25, sd * -0.50], seg: 14, rings: 9, shape: (dx) => 1 - 0.35 * Math.max(0, dx * sd) ** 2, color: (dx, dy, dz) => mix3(dz > 0.1 ? pink : fawn, white, 0.35 + 0.2 * dy), skin: sd > 0 ? B.earL : B.earR });
  }
  // legs, modelled straight: upper (to the knee / hock) and lower bones
  const leg = (x, z, hind, u, l) => {
    S.mat = MAT.velvet;
    S.tube({
      path: [[x, 0.56, z], [x * 1.02, 0.42, z + (hind ? -0.03 : 0.006)], [x * 1.03, 0.29, z + (hind ? -0.04 : 0.015)], [x * 1.03, 0.16, z + (hind ? -0.035 : 0.012)], [x * 1.03, 0.040, z + (hind ? -0.03 : 0.016)]],
      radius: [hind ? 0.074 : 0.066, hind ? 0.052 : 0.045, 0.036, 0.030, 0.032], seg: 10, rings: 12, capA: 0.5, capB: 0.4,
      color: (t, phi, p) => (t > 0.88 ? hoof : mix3(coat(p, 0.2), cream, 0.3 * t)),
      skin: (t, p) => { const w = sstep(0.33, 0.25, p[1]); return p[1] > 0.33 ? u : [u, 1 - w, l, w]; },
    });
  };
  leg(0.074, 0.20, 0, B.FLu, B.FLl); leg(-0.074, 0.20, 0, B.FRu, B.FRl); leg(0.080, -0.25, 1, B.HLu, B.HLl); leg(-0.080, -0.25, 1, B.HRu, B.HRl);
  // tail with a soft tuft
  S.tube({
    path: [[0, 0.640, -0.345], [0, 0.53, -0.395], [0, 0.40, -0.405], [0, 0.31, -0.40]], radius: [0.018, 0.012, 0.009, 0.008], seg: 7, rings: 10, capB: 0.5,
    color: (t, phi, p) => coat(p, 0.3), skin: (t) => (t < 0.35 ? [B.body, 1 - t / 0.35, B.tail1, t / 0.35] : [B.tail1, 1 - sstep(0.35, 0.8, t), B.tail2, sstep(0.35, 0.8, t)]),
  });
  S.mat = MAT.hair;
  S.ball({ c: [0, 0.275, -0.40], r: [0.020, 0.048, 0.020], seg: 8, rings: 6, color: (dx, dy) => mix3(fawn, cream, 0.4 + 0.4 * dy), skin: B.tail2 });
  // collar, brass bell, marigold garland
  S.mat = MAT.cloth;
  S.torus({ c: [0, 0.745, 0.375], axis: [0, 0.62, 0.78], ref: [1, 0, 0], R: [0.066, 0.078], r: 0.009, flat: 1.6, seg: 20, tube: 5, color: rgb('#b8343a'), skin: B.neck });
  S.mat = MAT.gold;
  S.ball({ c: [0, 0.660, 0.440], r: [0.018, 0.022, 0.018], seg: 10, rings: 7, shape: (dx, dy) => 1 + 0.15 * Math.max(0, -dy), color: (dx, dy) => gold(0.3 + 0.4 * dy), skin: B.bell });
  S.mat = MAT.velvet;
  const mar = [rgb('#f6a01e'), rgb('#f6cc3c'), rgb('#ec7a1a')];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const c = [Math.cos(a) * 0.094, 0.705 + Math.sin(a) * 0.062 * 0.62 - 0.02, 0.31 - Math.sin(a) * 0.062 * 0.78 + 0.02];
    S.ball({ c, r: 0.018, seg: 7, rings: 4, shape: (dx, dy, dz) => 1 + 0.15 * Math.cos(Math.atan2(dx, dz) * 6), color: (dx, dy) => scale3(mar[i % 3], 0.8 + 0.2 * dy), skin: [B.body, 0.5, B.neck, 0.5] });
  }
  // baby proportions: shorter, plumper legs, the body lower, a bigger head (same warp as the bones, see calfY)
  const legs = new Set([B.FLu, B.FLl, B.FRu, B.FRl, B.HLu, B.HLl, B.HRu, B.HRl]), heads = new Set([B.head, B.earL, B.earR]);
  const HJ = CALF_BONES.find((d) => d.name === 'head').pos;
  for (let v = m0; v < S.vcount; v++) {
    const i = v * 3, bi = S.si[v * 4], y = S.p[i + 1];
    if (heads.has(bi)) { for (let a = 0; a < 3; a++) S.p[i + a] = HJ[a] + (S.p[i + a] - HJ[a]) * CALF_HEAD; }
    if (legs.has(bi) && y < 0.58) {
      const lx = S.p[i] - Math.sign(S.p[i]) * 0.077, lz = S.p[i + 2] - (S.p[i + 2] > 0 ? 0.205 : -0.27);
      S.p[i] = Math.sign(S.p[i]) * 0.077 + lx * 1.28; S.p[i + 2] = (S.p[i + 2] > 0 ? 0.205 : -0.27) + lz * 1.28;
    }
    S.p[i + 1] = calfY(S.p[i + 1]);
  }
}
const CALF_DROP = 0.13, CALF_HEAD = 1.26;
function calfY(y) { return y < 0.56 ? y * (0.56 - CALF_DROP) / 0.56 : y - CALF_DROP; }

export function buildCalves(n, material) {
  const HJ = CALF_BONES.find((d) => d.name === 'head').pos;
  const bones = CALF_BONES.map((d) => {
    let p = d.pos;
    if (d.parent === 'head') p = [HJ[0] + (p[0] - HJ[0]) * CALF_HEAD, HJ[1] + (p[1] - HJ[1]) * CALF_HEAD, HJ[2] + (p[2] - HJ[2]) * CALF_HEAD];
    return { ...d, pos: [p[0], calfY(p[1]), p[2]] };
  });
  const h = herdMesh(n, bones, sculptCalf, CALF_VARIANTS, material);
  h.mesh.name = 'dream-story-calves';
  return h;
}

/** A calf that follows goals with a lateral-sequence walk, grazes, looks about, flicks ears and swishes its tail. */
export class CalfActor {
  constructor(herd, i, { groundAt, seed = 1, scale = 1 }) {
    this.rig = herd.rig; this.i = i; this.groundAt = groundAt; this.seed = seed; this.scale = scale;
    this.body = this.rig[`body${i}`];
    this.n = (name) => this.rig[`${name}${i}`];
    this.pos = new THREE.Vector3(); this.yaw = 0; this.vel = new THREE.Vector3(); this.speed = 0;
    this.goal = new THREE.Vector3(); this.hasGoal = false; this.goalSpeed = 0.6; this.faceYaw = null;
    this.phase = 0; this.graze = 0; this.grazeS = 0; this.look = new THREE.Vector3(); this.lookW = 0;
    this.headY = new Spring(1.6, 0.8); this.headX = new Spring(1.6, 0.8);
    this.tailS = new Spring(1.2, 0.2); this.bellS = new Spring(2.5, 0.12);
    this.ear = [0, 0]; this.earT = [1, 2]; this.hop = 0; this.onStep = null; this.lastStep = 0; this.visible = true;
  }
  place(x, z, yaw) { this.pos.set(x, this.groundAt(x, z), z); this.yaw = yaw; this.faceYaw = yaw; this.vel.set(0, 0, 0); this.hasGoal = false; this._apply(0, 0); return this; }
  goTo(x, z, speed = 0.6) { this.goal.set(x, 0, z); this.hasGoal = true; this.goalSpeed = speed; }
  stop() { this.hasGoal = false; }
  faceTo(x, z) { this.faceYaw = Math.atan2(x - this.pos.x, z - this.pos.z); }
  lookAt(v, w = 1) { if (v) this.look = v; this.lookW = v ? w : 0; }
  update(dt, t) {
    if (dt <= 0) return;
    dt = Math.min(dt, 1 / 20);
    let sp = 0;
    if (this.hasGoal) {
      _v.set(this.goal.x - this.pos.x, 0, this.goal.z - this.pos.z);
      const d = _v.length();
      if (d > 0.08) { sp = Math.min(this.goalSpeed, d * 1.2 + 0.05); _v.multiplyScalar(sp / d); } else { _v.set(0, 0, 0); this.hasGoal = false; }
    } else _v.set(0, 0, 0);
    _w.copy(_v).sub(this.vel); const dl = _w.length(), acc = 1.4;
    if (dl > acc * dt) _w.multiplyScalar((acc * dt) / dl);
    this.vel.add(_w);
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    let want = this.yaw;
    if (this.speed > 0.08) want = Math.atan2(this.vel.x, this.vel.z); else if (this.faceYaw !== null) want = this.faceYaw;
    this.yaw = wrapA(this.yaw + Math.max(-1.6 * dt, Math.min(1.6 * dt, wrapA(want - this.yaw) * dt * 3)));
    // gait: hoof speed in stance matches the body (stride 0.30 m), a turn in place still shuffles the legs
    const stride = 0.30 * this.scale;
    const turning = Math.abs(wrapA(want - this.yaw)) > 0.15 ? 0.25 : 0;
    this.phase += dt * (0.65 * (this.speed + turning) / stride);
    const step = Math.floor(this.phase * 4);
    if (step !== this.lastStep) { this.lastStep = step; if (this.speed > 0.1) this.onStep?.(this, step & 3); }
    this._apply(dt, t);
  }
  _apply(dt, t) {
    const n = this.n, sc = this.scale, s = this.seed;
    const b = this.body;
    const moving = Math.min(1, (this.speed + 0.0001) / 0.35);
    const ph = this.phase * TAU;
    const groundY = this.groundAt(this.pos.x, this.pos.z);
    this.pos.y = groundY;
    // body bob twice per cycle, a little roll, idle breathing
    const breath = Math.sin(t * 1.6 + s) * 0.004;
    // lying down (lie 0..1): the body settles onto folded legs
    this.lieS = approach(this.lieS ?? 0, this.lie ? 1 : 0, 1.2, dt || 1);
    const L = sstep(0, 1, this.lieS);
    b.bone.position.set(this.pos.x, groundY + (lerp(0.60 - CALF_DROP, 0.19, L) + Math.abs(Math.sin(ph * 2)) * 0.012 * moving + breath) * sc, this.pos.z);
    b.bone.quaternion.setFromAxisAngle(UP, this.yaw);
    _v.set(Math.sin(ph) * 0.03 * moving + drift(t * 0.4, s) * 0.01, 0, 0);
    b.bone.rotateZ(_v.x);
    b.bone.scale.setScalar(this.visible ? sc : 0.0001);
    // legs: lateral sequence walk (LH, LF, RH, RF); stance 65 % sweeping back, swing lifting forward
    for (const [name, off] of LEGS) {
      let p = (this.phase + off) % 1; if (p < 0) p += 1;
      const A = 0.30;
      let up, low;
      if (p < 0.65) { const u = p / 0.65; up = lerp(A, -A, u); low = 0; } else { const u = (p - 0.65) / 0.35; up = lerp(-A, A, u * u * (3 - 2 * u)); low = Math.sin(Math.PI * u) * 0.9; }
      up *= moving; low *= moving;
      const hind = name[0] === 'H';
      const side = name[1] === 'L' ? 1 : -1;
      n(name + 'u').bone.rotation.set(lerp(-up + (hind ? -low * 0.3 : 0), hind ? -1.25 : 1.15, L), 0, side * 0.25 * L);
      n(name + 'l').bone.rotation.set(lerp(hind ? -low * 0.6 : low, hind ? 2.3 : -2.35, L), 0, 0);
    }
    // head: look / graze with lag; ears flick, tail swishes, bell swings
    this.grazeS = approach(this.grazeS, this.graze, 1.5, dt || 0.016);
    let ly = drift(t * 0.31, s * 3) * 0.35, lx = drift(t * 0.27, s * 5) * 0.12;
    if (this.lookW > 0.01) {
      const dx = this.look.x - this.pos.x, dz = this.look.z - this.pos.z;
      const rel = wrapA(Math.atan2(dx, dz) - this.yaw);
      ly = lerp(ly, Math.max(-0.9, Math.min(0.9, rel)), this.lookW);
      lx = lerp(lx, Math.max(-0.3, Math.min(0.4, -Math.atan2(this.look.y - (groundY + 0.8), Math.hypot(dx, dz)))), this.lookW);
    }
    if (dt) { this.headY.step(ly * (1 - this.grazeS), dt); this.headX.step(lx * (1 - this.grazeS) + this.grazeS * 0.9 + Math.sin(ph * 2) * 0.04 * moving, dt); }
    n('neck').bone.rotation.set(this.headX.x * 0.6 + 0.08, this.headY.x * 0.5, 0);
    const chew = this.grazeS > 0.5 ? Math.sin(t * 6) * 0.03 : 0;
    n('head').bone.rotation.set(this.headX.x * 0.5 + 0.12 + chew, this.headY.x * 0.5, drift(t * 0.6, s * 7) * 0.08);
    for (let e = 0; e < 2; e++) {
      this.earT[e] -= dt || 0;
      if (this.earT[e] <= 0) { this.earT[e] = 1.2 + 3 * (0.5 + 0.5 * Math.sin(t * 3.7 + e * 2 + s)); this.ear[e] = 1; }
      this.ear[e] = approach(this.ear[e], 0, 9, dt || 0.016);
      const sd = e === 0 ? 1 : -1, fl = this.ear[e] * Math.sin(t * 30) * 0.4;
      n(e === 0 ? 'earL' : 'earR').bone.rotation.set(fl * 0.5, sd * (-0.1 + drift(t * 0.7, s + e) * 0.15), sd * (-0.10 - fl));
    }
    const sw = Math.sin(t * 2.3 + s) * (0.3 + 0.7 * sstep(0.1, 0.8, drift(t * 0.3, s * 11))) ;
    if (dt) this.tailS.step(sw * 0.4 - (this.yaw - (this._py ?? this.yaw)) * 3, dt);
    this._py = this.yaw;
    n('tail1').bone.rotation.set(0.05, 0, this.tailS.x);
    n('tail2').bone.rotation.set(-0.05, 0, Math.sin(t * 2.3 + s - 0.9) * 0.4 * Math.abs(sw) + this.tailS.x * 0.6);
    if (dt) this.bellS.step(-Math.sin(ph * 2) * 0.25 * moving - this.headX.x * 0.5, dt);
    n('bell').bone.rotation.set(this.bellS.x, 0, 0);
    this.rig.calc(b);
  }
}

// ---- peacock -----------------------------------------------------------------------------------------------------------
const SPOKES = 23;
const PEA_BONES = [
  { name: 'body', parent: null, pos: [0, 0.40, 0] }, { name: 'neck1', parent: 'body', pos: [0, 0.47, 0.09] }, { name: 'neck2', parent: 'neck1', pos: [0, 0.57, 0.12] },
  { name: 'head', parent: 'neck2', pos: [0, 0.665, 0.135] }, { name: 'tail', parent: 'body', pos: [0, 0.43, -0.13] },
  { name: 'wingL', parent: 'body', pos: [0.07, 0.46, 0.04] }, { name: 'wingR', parent: 'body', pos: [-0.07, 0.46, 0.04] },
  { name: 'legL', parent: 'body', pos: [0.035, 0.33, 0.0] }, { name: 'shinL', parent: 'legL', pos: [0.036, 0.20, 0.02] },
  { name: 'legR', parent: 'body', pos: [-0.035, 0.33, 0.0] }, { name: 'shinR', parent: 'legR', pos: [-0.036, 0.20, 0.02] },
  ...Array.from({ length: SPOKES }, (_, i) => ({ name: `sp${i}_`, parent: 'tail', pos: [0, 0.43, -0.13] })),
];
const PEA_VARIANTS = [{ seed: 1 }, { seed: 2 }, { seed: 3 }];
function ocellusCol(e) {
  if (e < 0.26) return rgb('#0e1658');
  if (e < 0.45) return mix3(rgb('#1748c0'), rgb('#1c96ae'), sstep(0.26, 0.45, e));
  if (e < 0.62) return mix3(rgb('#28b09c'), rgb('#caa14a'), sstep(0.47, 0.62, e));
  if (e < 0.80) return mix3(rgb('#9a7430'), rgb('#2c7a3c'), sstep(0.64, 0.80, e));
  return rgb('#2a6e38');
}
function sculptPeacock(S, B) {
  const blue = rgb('#1f56d0'), blueL = rgb('#3fa0e8'), green = rgb('#2f8a5a'), bronze = rgb('#8a7a3a'), cinnamon = rgb('#b9763c'), barred = rgb('#d9c8a8'), legC = rgb('#8a8478');
  // body: plump, teardrop; iridescent blue neck and breast, scaled green-bronze back
  S.mat = MAT.feather;
  S.tube({
    path: [[0, 0.40, -0.16], [0, 0.42, -0.06], [0, 0.42, 0.04], [0, 0.44, 0.10]], radius: [[0.052, 0.052], [0.100, 0.108], [0.104, 0.112], [0.070, 0.082]], seg: 14, rings: 10, up: [0, 1, 0], capA: 0.6, capB: 0.4,
    color: (t, phi, p) => (Math.sin(phi) > 0.2 ? mix3(green, bronze, 0.5 + 0.5 * Math.sin(p[2] * 80) * Math.sin(phi * 10)) : mix3(blue, rgb('#13306e'), 0.4 * sstep(0.2, -0.8, Math.sin(phi)))),
    skin: B.body,
  });
  S.tube({
    path: [[0, 0.46, 0.08], [0, 0.53, 0.115], [0, 0.61, 0.125], [0, 0.66, 0.13]], radius: [0.050, 0.033, 0.025, 0.023], seg: 12, rings: 10, capA: 0,
    color: (t, phi) => mix3(blue, blueL, 0.35 + 0.35 * Math.cos(phi)), skin: (t) => (t < 0.45 ? [B.neck1, 1, B.body, 0] : t < 0.8 ? B.neck2 : [B.neck2, 0.5, B.head, 0.5]),
  });
  S.ball({ c: [0, 0.675, 0.140], r: [0.025, 0.026, 0.032], seg: 12, rings: 8, color: (dx, dy, dz) => (Math.abs(dx) > 0.55 && dy > -0.3 && dy < 0.35 ? (dy > 0.05 ? rgb('#f4f2ea') : rgb('#f4f2ea')) : mix3(blue, blueL, 0.5)), skin: B.head });
  S.mat = MAT.cloth;
  S.tube({ path: [[0, 0.672, 0.166], [0, 0.668, 0.192]], radius: [0.0065, 0.0025], seg: 6, rings: 3, capA: 0, color: rgb('#5a5040'), skin: B.head });
  S.mat = MAT.eye;
  for (const sd of [1, -1]) {
    S.ball({ c: [sd * 0.0215, 0.680, 0.152], r: 0.0052, seg: 8, rings: 6, color: rgb('#120c08'), skin: B.head });
    S.mat = MAT.glow; S.ball({ c: [sd * 0.0262, 0.682, 0.155], r: 0.0014, seg: 5, rings: 3, color: rgb('#ffffff'), skin: B.head }); S.mat = MAT.eye;
  }
  // crest: a little fan of fine spatulate feathers
  S.mat = MAT.feather;
  for (let i = 0; i < 9; i++) {
    const a = lerp(-0.5, 0.5, i / 8), base = [Math.sin(a) * 0.006, 0.690, 0.135];
    const tip = add3(base, [Math.sin(a) * 0.030, 0.050, -0.012 + Math.cos(a) * 0.004]);
    S.tube({ path: [base, tip], radius: [0.0008, 0.0005], seg: 3, rings: 3, capA: 0, color: rgb('#2b3a64'), skin: B.head });
    S.ball({ c: tip, r: [0.0040, 0.0040, 0.0012], rot: [0.3, 0, 0], seg: 6, rings: 4, color: blueL, skin: B.head });
  }
  // wings: cinnamon primaries, barred coverts
  S.mat = MAT.cloth;
  for (const sd of [1, -1]) {
    S.ball({ c: [sd * 0.094, 0.445, -0.02], r: [0.026, 0.066, 0.140], rot: [0.15, 0, sd * 0.12], seg: 12, rings: 8, color: (dx, dy, dz) => (dz < -0.3 ? cinnamon : mix3(barred, rgb('#3c3a2a'), 0.5 + 0.5 * Math.sin(dz * 40))), skin: sd > 0 ? B.wingL : B.wingR });
  }
  // legs
  for (const sd of [1, -1]) {
    const u = sd > 0 ? B.legL : B.legR, l = sd > 0 ? B.shinL : B.shinR;
    S.tube({ path: [[sd * 0.035, 0.36, 0.0], [sd * 0.036, 0.20, 0.02], [sd * 0.036, 0.02, 0.02]], radius: [0.010, 0.0075, 0.0065], seg: 6, rings: 6, color: legC, skin: (t) => (t < 0.45 ? u : l) });
    for (const a of [-0.5, 0, 0.5, Math.PI]) S.tube({ path: [[sd * 0.036, 0.02, 0.02], [sd * 0.036 + Math.sin(a) * 0.05, 0.006, 0.02 + Math.cos(a) * 0.05]], radius: [0.004, 0.0025], seg: 4, rings: 3, color: legC, skin: l });
  }
  // the train: spokes of eyed feathers in three lengths, flat in the bird's horizontal plane
  S.mat = MAT.feather;
  for (let i = 0; i < SPOKES; i++) {
    const bone = B[`sp${i}_`];
    for (const [len, w] of [[1.0, 0.066], [0.84, 0.064], [0.68, 0.060], [0.52, 0.056], [0.36, 0.050]]) {
      const ox = { 1: 0, 0.84: 0.034, 0.68: -0.034, 0.52: 0.017, 0.36: -0.017 }[len] || 0;
      // shaft
      S.tube({ path: [[ox * 0.2, 0.43, -0.13], [ox, 0.435, -0.13 - len * 0.6], [ox, 0.44, -0.13 - len + 0.04]], radius: [0.0028, 0.0022, 0.0012], seg: 4, rings: 6, capA: 0, color: mix3(bronze, green, 0.4), skin: bone });
      // vane and ocellus: an elliptic disc of barbs ending in the eye
      const b0 = S.vcount, nu = 8, nv = 5;
      for (const face of [1, -1]) {
        const fb = S.vcount;
        for (let a = 0; a <= nu; a++) {
          const u = a / nu, zz = -0.13 - len + 0.04 - 0.10 + u * 0.13, hw = w * Math.sin(Math.PI * (0.15 + 0.85 * u)) ** 0.7 * (u > 0.85 ? 1 - (u - 0.85) * 2 : 1);
          for (let c = 0; c <= nv; c++) {
            const v = lerp(-1, 1, c / nv);
            const ex = v * hw, ey = (zz - (-0.13 - len + 0.04 - 0.02)) ;
            const e = Math.hypot(ex / 0.042, ey / 0.046);
            S.vert(ox + ex, 0.44 + face * 0.0015 + 0.004 * (1 - v * v), zz, face > 0 ? ocellusCol(e) : scale3(mix3(bronze, green, 0.5), 0.7), bone);
          }
        }
        for (let a = 0; a < nu; a++) for (let c = 0; c < nv; c++) { const q = fb + a * (nv + 1) + c, r = q + 1, s2 = q + nv + 1, d = s2 + 1; if (face > 0) S.ix.push(q, d, r, q, s2, d); else S.ix.push(q, r, d, q, d, s2); }
      }
      void b0;
    }
  }
}

export function buildPeacocks(n, material) {
  const h = herdMesh(n, PEA_BONES, sculptPeacock, PEA_VARIANTS, material);
  h.mesh.name = 'dream-story-peacocks';
  return h;
}

/** A peacock: walks with the head-bob, pecks, and on cue raises and shivers its train into a full display. */
export class PeacockActor {
  constructor(flock, i, { groundAt, seed = 1, scale = 0.98 }) {
    this.rig = flock.rig; this.i = i; this.groundAt = groundAt; this.seed = seed; this.scale = scale;
    this.n = (name) => this.rig[`${name}${i}`];
    this.pos = new THREE.Vector3(); this.yaw = 0; this.vel = new THREE.Vector3(); this.speed = 0;
    this.goal = new THREE.Vector3(); this.hasGoal = false; this.goalSpeed = 0.35; this.faceYaw = null;
    this.phase = 0; this.fan = 0; this.fanS = new Spring(0.9, 0.55); this.shiver = 0; this.peck = 0; this.turnSpin = 0; this.visible = true;
  }
  place(x, z, yaw) { this.pos.set(x, this.groundAt(x, z), z); this.yaw = yaw; this.faceYaw = yaw; this.vel.set(0, 0, 0); this.hasGoal = false; this._apply(0, 0); return this; }
  goTo(x, z, speed = 0.35) { this.goal.set(x, 0, z); this.hasGoal = true; this.goalSpeed = speed; }
  faceTo(x, z) { this.faceYaw = Math.atan2(x - this.pos.x, z - this.pos.z); }
  update(dt, t) {
    if (dt <= 0) return;
    dt = Math.min(dt, 1 / 20);
    let sp = 0;
    if (this.hasGoal) {
      _v.set(this.goal.x - this.pos.x, 0, this.goal.z - this.pos.z);
      const d = _v.length();
      if (d > 0.06) { sp = Math.min(this.goalSpeed, d * 1.2 + 0.04); _v.multiplyScalar(sp / d); } else { _v.set(0, 0, 0); this.hasGoal = false; }
    } else _v.set(0, 0, 0);
    this.vel.lerp(_v, 1 - Math.exp(-dt * 4));
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    let want = this.yaw;
    if (this.speed > 0.06) want = Math.atan2(this.vel.x, this.vel.z); else if (this.faceYaw !== null) want = this.faceYaw;
    want += this.turnSpin;
    this.yaw = wrapA(this.yaw + Math.max(-1.2 * dt, Math.min(1.2 * dt, wrapA(want - this.yaw) * dt * 3)));
    this.phase += dt * (this.speed / (0.13 * this.scale)) * 0.5;
    this._apply(dt, t);
  }
  _apply(dt, t) {
    const n = this.n, sc = this.scale, s = this.seed;
    const moving = Math.min(1, this.speed / 0.2);
    const ph = this.phase * TAU;
    const gy = this.groundAt(this.pos.x, this.pos.z);
    this.pos.y = gy;
    const b = n('body');
    b.bone.position.set(this.pos.x, gy + (0.40 + Math.abs(Math.sin(ph)) * 0.010 * moving) * sc - 0.40 * sc + 0.40 * sc, this.pos.z);
    b.bone.position.y = gy + 0.40 * sc + Math.abs(Math.sin(ph)) * 0.010 * moving * sc;
    b.bone.quaternion.setFromAxisAngle(UP, this.yaw);
    b.bone.rotateZ(Math.sin(ph) * 0.05 * moving);
    b.bone.scale.setScalar(this.visible ? sc : 0.0001);
    // legs alternate
    for (const [side, off] of PEA_LEGS) {
      const p = Math.sin(ph + off);
      n('leg' + side).bone.rotation.set(-p * 0.35 * moving, 0, 0);
      n('shin' + side).bone.rotation.set(Math.max(0, Math.cos(ph + off)) * 0.6 * moving, 0, 0);
    }
    // head-bob: the head holds still in space, then darts forward with each step
    const bob = moving > 0.05 ? ((ph / Math.PI) % 1) : 0;
    const dart = moving * (bob < 0.6 ? -0.03 + bob * 0.05 : 0.03 - (bob - 0.6) * 0.15);
    this.peck = approach(this.peck, 0, 3, dt || 0.016);
    const look = drift(t * 0.5, s * 3) * 0.4 * (1 - this.fanS.x);
    n('neck1').bone.rotation.set(0.05 + this.peck * 0.9 - this.fanS.x * 0.15, look * 0.4, 0);
    n('neck2').bone.rotation.set(-0.05 + this.peck * 0.6 + dart * 3, look * 0.4, 0);
    n('head').bone.rotation.set(-this.peck * 0.4 - dart * 2, look * 0.3, drift(t * 0.9, s) * 0.1);
    // display: the train rises to vertical and spreads into a semicircle, shivering; wings droop
    if (dt) this.fanS.step(this.fan, dt);
    const f = clamp01(this.fanS.x);
    n('tail').bone.rotation.set(lerp(-0.42, 1.42, f), 0, 0);
    const shiver = this.shiver * f * Math.sin(t * 38) * 0.012;
    for (let i = 0; i < SPOKES; i++) {
      const u = (i / (SPOKES - 1)) * 2 - 1;
      n(`sp${i}_`).bone.rotation.set(shiver * (i % 2 ? 1 : -1), u * lerp(0.10, 1.45, f) + shiver, 0);
    }
    n('wingL').bone.rotation.set(f * 0.25, 0, -f * 0.35);
    n('wingR').bone.rotation.set(f * 0.25, 0, f * 0.35);
    this.rig.calc(b);
  }
}

// ---- props ------------------------------------------------------------------------------------------------------------
export const PROP_LAMPS = 5;
export const SWING_ROPE = 2.12; // pivot to seat (matches the Vrindavan jhula mandap's beam height above its plinth)

/** One skinned mesh of rigid props: makhan pot, jhula seat on flower ropes, leaf lamps (with flame bones). */
export function buildProps(material) {
  const S = new Sculpt();
  const names = ['pot', 'bench', 'swing', 'swingGar', ...Array.from({ length: PROP_LAMPS }, (_, i) => `lamp${i}`), ...Array.from({ length: PROP_LAMPS }, (_, i) => `flame${i}`)];
  const B = Object.fromEntries(names.map((n, i) => [n, i]));
  const clay = rgb('#b9663a'), clayD = rgb('#86452a'), wood = rgb('#7a5636'), butter = rgb('#f7efd6'), white = rgb('#f4eee0'), red = rgb('#b8302c');
  // makhan pot (matki) on a little woven ring, butter heaped in its mouth, a cloth tied round its neck
  S.mat = MAT.cloth;
  S.torus({ c: [0, 0.025, 0], axis: [0, 1, 0], R: 0.105, r: 0.026, flat: 0.8, seg: 20, tube: 7, color: (a, b) => mix3(rgb('#c8a060'), rgb('#8a6a3a'), 0.5 + 0.5 * Math.sin(a * 24 + b)), skin: B.pot });
  S.mat = MAT.skin;
  S.tube({
    path: [[0, 0.03, 0], [0, 0.10, 0], [0, 0.19, 0], [0, 0.25, 0], [0, 0.275, 0]], radius: [0.06, 0.135, 0.125, 0.074, 0.090], seg: 22, rings: 16, capA: 0.2, capB: 0.12,
    color: (t, phi) => (t > 0.50 && t < 0.56 ? white : (t > 0.58 && t < 0.61) ? red : mix3(clay, clayD, 0.35 * Math.cos(phi + 1) + 0.2 * (1 - t))), skin: B.pot,
  });
  S.ball({ c: [0, 0.278, 0], r: [0.080, 0.042, 0.080], seg: 14, rings: 8, shape: (dx, dy, dz) => 1 + 0.07 * Math.sin(dx * 9) * Math.cos(dz * 8), color: (dx, dy) => scale3(butter, 0.88 + 0.12 * dy), skin: B.pot });
  S.mat = MAT.silk;
  S.torus({ c: [0, 0.245, 0], axis: [0, 1, 0], R: 0.078, r: 0.010, seg: 20, tube: 5, color: rgb('#e0502c'), skin: B.pot });
  S.mat = MAT.velvet;
  const fl = [rgb('#f6a01e'), rgb('#f6f0e2'), rgb('#e27a9c'), rgb('#f2cb46')];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, r = 0.19 + 0.015 * Math.sin(i * 2.4);
    S.ball({ c: [Math.cos(a) * r, 0.016, Math.sin(a) * r], r: [0.022, 0.012, 0.022], seg: 7, rings: 3, shape: (dx, dy, dz) => 1 + 0.15 * Math.cos(Math.atan2(dx, dz) * 5), color: (dx, dy) => scale3(fl[i % 4], 0.8 + 0.2 * dy), skin: B.pot });
  }
  // a low wooden patla bench (seat top at 0.36 m) for the butter episode
  S.mat = MAT.cloth;
  const teak = rgb('#8a5a34'), teakL = rgb('#b07a48');
  S.tube({ path: [[-0.62, 0.34, 0], [0.62, 0.34, 0]], radius: [[0.20, 0.022], [0.20, 0.022]], straight: true, seg: 6, rings: 1, capA: 0.15, capB: 0.15, up: [0, 1, 0], color: (t, phi) => mix3(teak, teakL, 0.35 + 0.25 * Math.sin(t * 40 + phi)), skin: B.bench });
  for (const sx of [-0.52, 0.52]) for (const sz of [-0.14, 0.14]) S.tube({ path: [[sx, 0.33, sz], [sx * 1.02, 0.0, sz * 1.1]], radius: [0.028, 0.024], seg: 8, rings: 3, straight: true, color: scale3(teak, 0.85), skin: B.bench });
  S.mat = MAT.silk;
  S.tube({ path: [[-0.50, 0.367, 0], [0.50, 0.367, 0]], radius: [[0.17, 0.006], [0.17, 0.006]], straight: true, seg: 6, rings: 1, capA: 0.2, capB: 0.2, up: [0, 1, 0], color: (t, phi) => (Math.abs(Math.cos(phi)) > 0.88 ? gold(0.2) : rgb('#c8343c')), skin: B.bench });
  // jhula seat: pivot at the bone origin, seat SWING_ROPE below; flower-wrapped ropes, a garland swag on the front edge
  const L = SWING_ROPE;
  S.mat = MAT.cloth;
  S.tube({ path: [[-0.31, -L, -0.17], [0.31, -L, -0.17]], radius: [[0.030, 0.012], [0.030, 0.012]], straight: true, seg: 4, rings: 1, capA: 0.3, capB: 0.3, color: wood, skin: B.swing, up: [0, 1, 0] });
  S.tube({ path: [[-0.31, -L, 0.17], [0.31, -L, 0.17]], radius: [[0.030, 0.012], [0.030, 0.012]], straight: true, seg: 4, rings: 1, capA: 0.3, capB: 0.3, color: wood, skin: B.swing, up: [0, 1, 0] });
  S.tube({ path: [[-0.31, -L + 0.012, 0], [0.31, -L + 0.012, 0]], radius: [[0.20, 0.010], [0.20, 0.010]], straight: true, seg: 6, rings: 1, capA: 0.15, capB: 0.15, color: (t, phi) => mix3(wood, rgb('#9a7048'), 0.3 + 0.3 * Math.sin(t * 30)), skin: B.swing, up: [0, 1, 0] });
  S.mat = MAT.silk;
  S.tube({ path: [[-0.29, -L + 0.028, 0], [0.29, -L + 0.028, 0]], radius: [[0.18, 0.008], [0.18, 0.008]], straight: true, seg: 6, rings: 1, capA: 0.2, capB: 0.2, color: (t, phi) => (Math.abs(Math.cos(phi)) > 0.9 ? gold(0.2) : rgb('#a8243c')), skin: B.swing, up: [0, 1, 0] });
  for (const sx of [-0.27, 0.27]) {
    S.mat = MAT.gold;
    S.tube({ path: [[sx, -L, 0], [sx * 0.96, 0, 0]], radius: 0.011, seg: 6, rings: 8, straight: true, color: gold(0.1), skin: B.swing });
    S.mat = MAT.velvet;
    for (let q = 1; q < 22; q++) { const t = q / 22; S.ball({ c: [sx * (1 - 0.04 * t), -L + t * L, (q % 2 ? 0.012 : -0.012)], r: 0.024, seg: 7, rings: 4, shape: (dx, dy, dz) => 1 + 0.15 * Math.cos(Math.atan2(dx, dz) * 5), color: (dx, dy) => scale3(q % 3 === 0 ? rgb('#e05a7a') : q % 2 ? rgb('#f6a01e') : rgb('#fbf3e2'), 0.8 + 0.2 * dy), skin: B.swing }); }
  }
  for (let q = 0; q < 15; q++) {
    const u = q / 14, x = lerp(-0.27, 0.27, u), sag = Math.sin(Math.PI * u) * 0.10;
    S.ball({ c: [x, -L - 0.02 - sag, 0.20], r: 0.022, seg: 7, rings: 4, shape: (dx, dy, dz) => 1 + 0.15 * Math.cos(Math.atan2(dx, dz) * 5), color: (dx, dy) => scale3(q % 2 ? rgb('#f6cc3c') : rgb('#e8506e'), 0.8 + 0.2 * dy), skin: [B.swing, 1 - Math.sin(Math.PI * u), B.swingGar, Math.sin(Math.PI * u)] });
  }
  // leaf lamps (dona): a folded leaf boat, a clay diya, a wick flame and a few petals
  for (let i = 0; i < PROP_LAMPS; i++) {
    const lb = B[`lamp${i}`], fb = B[`flame${i}`];
    S.mat = MAT.cloth;
    S.ball({ c: [0, 0.012, 0], r: [0.060, 0.022, 0.085], seg: 14, rings: 7, shape: (dx, dy, dz) => (dy > 0.2 ? 0.75 : 1) * (1 + 0.25 * Math.max(0, Math.abs(dz) - 0.6)), color: (dx, dy, dz) => mix3(rgb('#3f7a32'), rgb('#7ab050'), 0.4 + 0.3 * dy + 0.2 * Math.sin(dz * 30)), skin: lb });
    S.mat = MAT.skin;
    S.ball({ c: [0, 0.030, 0], r: [0.026, 0.012, 0.026], seg: 10, rings: 6, shape: (dx, dy) => (dy > 0.3 ? 0.7 : 1), color: (dx, dy) => (dy > 0.5 ? rgb('#e8c060') : mix3(clay, clayD, 0.4)), skin: lb });
    S.mat = MAT.velvet;
    for (let p = 0; p < 6; p++) { const a = (p / 6) * TAU + i; S.ball({ c: [Math.cos(a) * 0.040, 0.026, Math.sin(a) * 0.055], r: [0.010, 0.005, 0.010], seg: 6, rings: 3, color: p % 2 ? rgb('#f6a01e') : rgb('#e8506e'), skin: lb }); }
    S.mat = MAT.glow;
    S.ball({ c: [0, 0.058, 0], r: [0.0075, 0.018, 0.0075], seg: 8, rings: 6, shape: (dx, dy) => 1 - 0.6 * Math.max(0, dy) ** 1.5, color: (dx, dy) => mix3(rgb('#ff9a2a'), rgb('#fff2b0'), 0.4 + 0.5 * dy), skin: fb });
  }
  const defs = names.map((n) => {
    if (n.startsWith('flame')) return { name: n, parent: `lamp${n.slice(5)}`, pos: [0, 0.042, 0] };
    if (n === 'swingGar') return { name: n, parent: 'swing', pos: [0, -L, 0.20] };
    return { name: n, parent: null, pos: [0, 0, 0] };
  });
  const rig = new Rig(defs);
  const geometry = S.toGeometry();
  const mesh = new THREE.SkinnedMesh(geometry, material);
  for (const node of rig.nodes) if (!node.parent) mesh.add(node.bone);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(rig.bones));
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = false;
  mesh.userData.skipDielectricSanitize = true;
  mesh.name = 'dream-story-props';
  return { mesh, rig, geometry, tris: S.tris };
}
