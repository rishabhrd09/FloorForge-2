// Dream Lake City — Himshikhar Cricket: the people on the square and their kit.
//
// Every figure is a 30-bone people-kit person (3 draws: skin, clothes + pads/gloves, hair + cap) driven by a small
// pose description in the pitch frame (see makePose) and a solver that does the forward kinematics of the spine, two-
// bone IK for legs and arms (exact, twist-free hinge bases as in the people kit), planted feet, hand orientation and
// finger curl. Pose generators are pure functions of a small state (and time), so a replay re-evaluates them exactly.
//
// The bowler's delivery is a deterministic plan built from a footfall schedule: walk-off from the mark, accelerating
// run-up strides with arm pump, gather and bound, back-foot contact, front-foot plant at the popping crease, straight-arm
// rotation with release at the top, then a decelerating follow-through that veers off the danger area. Feet are locked
// to the ground while in stance (no sliding) and the pelvis drops where a stride would otherwise over-reach.
//
// Pitch frame: +x from the striker's stumps towards the bowler, +y across (north), +z up. A figure's local frame in the
// rig is the people-kit one (+Y up, forward -Z, its right +X).

import * as THREE from 'three';
import { AVATAR_META } from '../bungalow-live/avatar-asset.generated.js';
import { B, loadPeopleAssets, createSculptedPerson } from '../lake-city/people-kit.js';
import { BAT, PITCH, qRotate } from './cricket-ball.js';

const D = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------------------------------------------------------------
// Rig constants
// ---------------------------------------------------------------------------------------------------------------------
const BONES = AVATAR_META.bones;
const BPOS = BONES.map((b) => new THREE.Vector3(...b.pos));
const PARENT = BONES.map((b) => (b.parent == null ? -1 : BONES.findIndex((o) => o.name === b.parent)));
const OFF = BPOS.map((p, i) => (PARENT[i] < 0 ? p.clone() : p.clone().sub(BPOS[PARENT[i]])));
const THIGH = BPOS[B.THIGH_L].y - BPOS[B.SHIN_L].y;     // 0.435
const SHIN = BPOS[B.SHIN_L].y - BPOS[B.FOOT_L].y;       // 0.437
const UARM = BPOS[B.UARM_L].y - BPOS[B.FARM_L].y;       // 0.254
const FARM = BPOS[B.FARM_L].y - BPOS[B.HAND_L].y;       // 0.261
const PALM = 0.056;
export const RIG = { THIGH, SHIN, UARM, FARM, PALM, LEG: THIGH + SHIN, ARM: UARM + FARM + PALM, ANKLE: BPOS[B.FOOT_L].y, HIP: BPOS[B.HIPS].y };

const LMK = AVATAR_META.landmarks;
const KNUCKLE = [0, 1].map((s) => {
  const k = s ? 'R' : 'L';
  const ax = new THREE.Vector3(...LMK['index' + k]).sub(new THREE.Vector3(...LMK['pinky' + k])).normalize();
  const side = s ? 1 : -1;
  if (new THREE.Vector3().crossVectors(ax, new THREE.Vector3(0, -1, 0)).x * -side < 0) ax.negate();
  return ax;
});

// ---------------------------------------------------------------------------------------------------------------------
// Kit: whites, caps, pads and gloves appended to the people-kit clothes / hair geometry (no extra draws)
// ---------------------------------------------------------------------------------------------------------------------
function shapeBuf() { return { p: [], n: [], uv: [], c: [], bi: [], bw: [], idx: [] }; }

/** Add an (ellipsoidal / custom) lathe-like grid: f(u, v) -> [x, y, z, nx, ny, nz]; weights w(x,y,z) -> [boneA, boneB, wA]. */
function addGrid(buf, nu, nv, f, color, weight) {
  const base = buf.p.length / 3;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const r = f(i / nu, j / nv);
      buf.p.push(r[0], r[1], r[2]);
      const l = Math.hypot(r[3], r[4], r[5]) || 1;
      buf.n.push(r[3] / l, r[4] / l, r[5] / l);
      buf.uv.push(i / nu, j / nv);
      buf.c.push(color[0], color[1], color[2]);
      const w = weight(r[0], r[1], r[2]);
      buf.bi.push(w[0], w[1], 0, 0);
      buf.bw.push(w[2], 1 - w[2], 0, 0);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      // wind each quad so its geometric normal agrees with the supplied normals
      const P = buf.p, N = buf.n;
      const e1x = P[c * 3] - P[a * 3], e1y = P[c * 3 + 1] - P[a * 3 + 1], e1z = P[c * 3 + 2] - P[a * 3 + 2];
      const e2x = P[b * 3] - P[a * 3], e2y = P[b * 3 + 1] - P[a * 3 + 1], e2z = P[b * 3 + 2] - P[a * 3 + 2];
      const gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x;
      const dot = gx * (N[a * 3] + N[d * 3]) + gy * (N[a * 3 + 1] + N[d * 3 + 1]) + gz * (N[a * 3 + 2] + N[d * 3 + 2]);
      if (dot >= 0) buf.idx.push(a, c, b, b, c, d); else buf.idx.push(a, b, c, b, d, c);
    }
  }
}

/** A closed ellipsoid around a centre with radii; bump(u,v) scales the radius (for glove finger rolls). */
function addEllipsoid(buf, cx, cy, cz, rx, ry, rz, color, weight, bump = null, nu = 14, nv = 10) {
  addGrid(buf, nu, nv, (u, v) => {
    const th = u * Math.PI * 2, ph = v * Math.PI;
    const s = bump ? bump(u, v) : 1;
    const nx = Math.sin(ph) * Math.cos(th), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th);
    return [cx + nx * rx * s, cy + ny * ry * s, cz + nz * rz * s, nx / rx, ny / ry, nz / rz];
  }, color, weight);
}

const one = (bone) => () => [bone, 0, 1];

function addCap(buf, color, brim = 'peak') {
  // dome over the crown, a band and a peak (or a full brim for the umpire's hat)
  const hc = [0, 1.705, -0.028];
  const W = one(B.HEAD);
  addGrid(buf, 20, 7, (u, v) => {
    const th = u * Math.PI * 2, ph = v * Math.PI * 0.5;
    const nx = Math.sin(ph) * Math.cos(th), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th);
    const rx = 0.104, ry = 0.098, rz = 0.118;
    return [hc[0] + nx * rx, hc[1] + 0.005 + ny * ry, hc[2] + nz * rz, nx, ny, nz];
  }, color, W);
  if (brim === 'peak') {
    addGrid(buf, 12, 3, (u, v) => {
      const th = Math.PI * (1.18 + u * 0.64);        // the front (-Z) half arc
      const r0 = 0.1, r1 = 0.1 + 0.075 * Math.sin(Math.PI * (0.08 + 0.84 * u)) ** 0.6;
      const r = lerp(r0, r1, v);
      return [hc[0] + Math.cos(th) * r * 1.04, hc[1] + 0.012 - v * 0.016 + 0.002 * Math.sin(u * Math.PI), hc[2] + Math.sin(th) * r * 1.1, 0, 1, -0.15];
    }, color, W);
    addGrid(buf, 12, 1, (u, v) => {
      const th = Math.PI * (1.18 + u * 0.64);
      const r = lerp(0.1, 0.1 + 0.075 * Math.sin(Math.PI * (0.08 + 0.84 * u)) ** 0.6, 1 - v);
      return [hc[0] + Math.cos(th) * r * 1.04, hc[1] + 0.004 - (1 - v) * 0.016, hc[2] + Math.sin(th) * r * 1.1, 0, -1, 0];
    }, color, W);
  } else {
    addGrid(buf, 24, 2, (u, v) => {
      const th = u * Math.PI * 2, r = 0.11 + v * 0.075;
      return [hc[0] + Math.cos(th) * r, hc[1] + 0.004 - v * 0.022, hc[2] + Math.sin(th) * r * 1.08, 0, 1, 0];
    }, color, W);
    addGrid(buf, 24, 1, (u, v) => {
      const th = u * Math.PI * 2, r = 0.185 - v * 0.075;
      return [hc[0] + Math.cos(th) * r, hc[1] - 0.026 + v * 0.022, hc[2] + Math.sin(th) * r * 1.08, 0, -1, 0];
    }, color, W);
  }
}

function legWeight(side) {
  const thigh = side ? B.THIGH_R : B.THIGH_L, shin = side ? B.SHIN_R : B.SHIN_L;
  return (x, y) => [shin, thigh, smooth(0.6, 0.5, y)];
}

/** Batting / keeping pads: a curved shell with vertical bolsters in front of the shin, a knee roll, flaps. */
function addPads(buf, color, keeper = false) {
  for (const side of [0, 1]) {
    const sx = side ? 0.109 : -0.109;
    const top = keeper ? 0.66 : 0.72, bot = 0.075;
    addGrid(buf, 14, 16, (u, v) => {
      const a = (-0.62 + 1.24 * u) * Math.PI;           // around the front of the leg (front = -Z)
      const y = lerp(bot, top, v);
      const bolster = 1 + 0.05 * Math.abs(Math.cos(u * Math.PI * 7));
      const knee = 1 + 0.18 * Math.exp(-(((y - 0.55) / 0.05) ** 2));
      const r = 0.078 * bolster * knee * (1 - 0.18 * smooth(0.18, 0.08, y));
      const ox = Math.sin(a) * r * 1.05, oz = -Math.cos(a) * r * 1.12 - 0.012;
      return [sx + ox, y, oz, Math.sin(a), 0, -Math.cos(a)];
    }, color, legWeight(side));
    // straps (dark band) just below the knee and above the ankle
    for (const yb of [0.4, 0.2]) {
      addGrid(buf, 10, 1, (u, v) => {
        const a = (0.42 + 1.16 * u) * Math.PI;          // behind the calf
        const r = 0.062;
        return [sx + Math.sin(a) * r, yb + v * 0.025, -Math.cos(a) * r * 1.1 + 0.005, Math.sin(a), 0, -Math.cos(a)];
      }, [0.1, 0.1, 0.12], legWeight(side));
    }
  }
}

function addGloves(buf, colorA, colorB, big = false) {
  for (const side of [0, 1]) {
    const hand = side ? B.HAND_R : B.HAND_L;
    const p = BPOS[hand];
    const s = side ? 1 : -1;
    const k = big ? 1.28 : 1;
    // palm + fingers block, with rolls over the backs of the fingers
    addEllipsoid(buf, p.x + s * 0.004, p.y - 0.068, p.z - 0.006, 0.036 * k, 0.074 * k, 0.05 * k, colorA, one(hand),
      (u, v) => 1 + 0.07 * Math.max(0, Math.sin(u * Math.PI * 2 * 4)) * smooth(0.35, 0.6, v));
    // cuff
    addEllipsoid(buf, p.x, p.y + 0.005, p.z, 0.04 * k, 0.04, 0.046 * k, colorB, one(hand), null, 12, 6);
    // thumb
    addEllipsoid(buf, p.x - s * 0.002, p.y - 0.045, p.z - 0.045 * k, 0.017 * k, 0.04 * k, 0.018 * k, colorA, one(hand), null, 8, 6);
  }
}

/** Append a shape buffer to a people-kit skinned geometry (same attribute types). */
function appendTo(geo, buf, colorAttr) {
  const add = buf.p.length / 3;
  const n0 = geo.attributes.position.count;
  const out = new THREE.BufferGeometry();
  const total = n0 + add;
  const cat = (name, itemSize, src, conv) => {
    const a = geo.attributes[name];
    const arr = new a.array.constructor(total * itemSize);
    arr.set(a.array.subarray(0, n0 * itemSize));
    for (let i = 0; i < add * itemSize; i++) arr[n0 * itemSize + i] = conv(src[i], i % itemSize);
    out.setAttribute(name, new THREE.BufferAttribute(arr, itemSize, a.normalized));
  };
  cat('position', 3, buf.p, (v) => v);
  cat('normal', 3, buf.n, (v) => Math.round(clamp(v, -1, 1) * 127));
  cat('uv', 2, buf.uv, (v) => Math.round(clamp(v, 0, 1) * 65535));
  cat(colorAttr, 3, buf.c, (v) => Math.round(clamp(v, 0, 1) * 255));
  cat('skinIndex', 4, buf.bi, (v) => v);
  cat('skinWeight', 4, buf.bw, (v) => Math.round(clamp(v, 0, 1) * 255));
  const i0 = geo.index.array;
  const idx = new Uint32Array(i0.length + buf.idx.length);
  idx.set(i0);
  for (let i = 0; i < buf.idx.length; i++) idx[i0.length + i] = buf.idx[i] + n0;
  out.setIndex(new THREE.BufferAttribute(total < 65535 ? Uint16Array.from(idx) : idx, 1));
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.4);
  out.boundingBox = new THREE.Box3(new THREE.Vector3(-1.2, -0.2, -1.2), new THREE.Vector3(1.2, 2.4, 1.2));
  return out;
}

/** Build the kit geometries (shared by all figures; dispose with kit.dispose()). */
export function createKit() {
  const geos = loadPeopleAssets();
  const made = [];
  const make = (fn) => { const g = fn(); made.push(g); return g; };
  // garment zones: r = primary (shirt), g = accent (trousers), b = zari, rest = ivory (belt / shoes)
  const PADS = [1, 0, 0];           // pads pick up the shirt colour (white)
  const GLOVE = [0, 0, 1];          // gloves in the 'zari' slot (their own colour per role)
  const plainShirt = geos.garment_modern_shirt;
  const batter = make(() => { const b = shapeBuf(); addPads(b, PADS); addGloves(b, GLOVE, PADS); return appendTo(plainShirt, b, 'aPartMask'); });
  const keeper = make(() => { const b = shapeBuf(); addPads(b, PADS, true); addGloves(b, GLOVE, GLOVE, true); return appendTo(plainShirt, b, 'aPartMask'); });
  const capNavy = make(() => { const b = shapeBuf(); addCap(b, [0.12, 0.17, 0.34]); return appendTo(geos.hair_man_modern, b, 'color'); });
  const capGreen = make(() => { const b = shapeBuf(); addCap(b, [0.1, 0.3, 0.2]); return appendTo(geos.hair_man_modern, b, 'color'); });
  const capSober = make(() => { const b = shapeBuf(); addCap(b, [0.12, 0.17, 0.34]); return appendTo(geos.hair_man_sober, b, 'color'); });
  const hat = make(() => { const b = shapeBuf(); addCap(b, [0.93, 0.92, 0.88], 'brim'); return appendTo(geos.hair_man_sober, b, 'color'); });
  return {
    garment: { plain: plainShirt, batter, keeper, jacket: geos.garment_sober_jacket },
    hair: { capNavy, capGreen, capSober, hat },
    dispose() { for (const g of made) g.dispose(); },
  };
}

const WHITES = { primary: '#f3f1ea', accent: '#ecebe3', ivory: '#f4f4f1', roughness: 0.82, sheen: 0.32, zariMetallic: 0 };

/** Role specs: garment / hair key and colours. */
export const ROLES = {
  bowler: { garment: 'plain', hair: 'capNavy', zari: '#1d2c4f', hs: 1.02 },
  fielder: { garment: 'plain', hair: 'capNavy', zari: '#1d2c4f', hs: 0.99 },
  fielderSober: { garment: 'plain', hair: 'capSober', zari: '#1d2c4f', hs: 0.98, skinMesh: 'skin_male_sober' },
  keeper: { garment: 'keeper', hair: 'capNavy', zari: '#2f4f8a', hs: 0.97 },
  batter: { garment: 'batter', hair: 'capGreen', zari: '#1f6b47', hs: 1.0 },
  umpire: { garment: 'jacket', hair: 'hat', hs: 0.99, skinMesh: 'skin_male_sober', primary: '#f1efe6', accent: '#23262c', zari: '#23262c', ivory: '#1b1c1f' },
};

const SKINS = ['#e9c6a4', '#d9b08c', '#c99872', '#b98560', '#e4bc98', '#a8714f'];

// ---------------------------------------------------------------------------------------------------------------------
// Pose description
// ---------------------------------------------------------------------------------------------------------------------
function foot() { return { x: 0, y: 0, z: RIG.ANKLE, hd: 0, toe: 0, planted: true }; }
function arm() { return { mode: 0, x: 0, y: 0, z: 0, len: 1, pole: [0, 0, -1], fing: null, palm: null, grip: 0.15 }; }

/**
 * A pose: root on the ground at (bx, by) facing yaw (rad, pitch frame); pelvis joint position; pelvis / chest / head
 * angles relative to the facing (yaw +left, lean +forward, bend +to the figure's right, pitch +down); feet (ankle
 * targets, heading, toe pitch, planted); arms: mode 0 rest, 1 hand target (pitch frame), 2 shoulder + dir * len * reach.
 * Arm pole: the direction the elbow points. fing / palm: optional hand orientation (fingers / palm normal, pitch frame).
 */
export function makePose() {
  return {
    bx: 0, by: 0, yaw: 0, px: 0, py: 0, pz: 0.96, autoPelvis: true,
    pelYaw: 0, pelLean: 0, pelBend: 0, chYaw: 0, chLean: 0, chBend: 0, hdYaw: 0, hdPitch: 0,
    feet: [foot(), foot()], arms: [arm(), arm()],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Figure: a people-kit person + the solver
// ---------------------------------------------------------------------------------------------------------------------
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const AX = new THREE.Vector3(1, 0, 0);

export class Figure {
  constructor(kit, role, { id, skin = 0, hs = null, resources } = {}) {
    const r = ROLES[role] || ROLES.fielder;
    const spec = {
      id: id || `dlc-cricket-${role}`,
      skinMesh: r.skinMesh || 'skin_male_young', garment: 'garment_modern_shirt', hair: 'hair_man_modern',
      ...WHITES, ...(r.primary ? { primary: r.primary, accent: r.accent, ivory: r.ivory } : {}), zari: r.zari,
      skinTint: SKINS[skin % SKINS.length], heightScale: hs ?? r.hs, hairTint: '#ffffff', hairSheen: '#3a2c22',
    };
    this.person = createSculptedPerson(spec, null, resources);
    this.person.garmentMesh.geometry = kit.garment[r.garment];
    this.person.hairMesh.geometry = kit.hair[r.hair];
    this.root = this.person.root;
    this.bones = this.person.bones;
    this.hs = this.person.heightScale;
    this.role = role;
    // solver state (rig space, unscaled)
    this.qw = BONES.map(() => new THREE.Quaternion());
    this.pw = BONES.map(() => new THREE.Vector3());
    for (const b of this.bones) b.matrixAutoUpdate = true;
    this.headHidden = false;
    this.yaw = 0; this.bx = 0; this.by = 0;
  }

  get meshes() { return this.person.meshes; }

  hideHead(on) {
    this.headHidden = on;
    this.bones[B.HEAD].scale.setScalar(on ? 0.001 : 1);
  }

  // pitch frame <-> rig space (unscaled), for the current root
  toRig(x, y, z, out) {
    const dx = x - this.bx, dy = y - this.by;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const f = dx * c + dy * s, l = -dx * s + dy * c;
    return out.set(-l / this.hs, z / this.hs, -f / this.hs);
  }

  dirToRig(x, y, z, out) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const f = x * c + y * s, l = -x * s + y * c;
    return out.set(-l, z, -f);
  }

  toPitch(v, out) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const f = -v.z * this.hs, l = -v.x * this.hs;
    out[0] = this.bx + f * c - l * s; out[1] = this.by + f * s + l * c; out[2] = v.y * this.hs;
    return out;
  }

  /** Solve and write the bones for a pose. `origin` maps the pitch frame into the parent group (pitch group). */
  apply(P) {
    const bones = this.bones, qw = this.qw, pw = this.pw;
    this.bx = P.bx; this.by = P.by; this.yaw = P.yaw;
    this.root.position.set(P.bx, 0, -P.by);
    this.root.rotation.set(0, P.yaw - Math.PI / 2, 0);
    // pelvis
    const hip = this.toRig(P.px, P.py, P.pz, _v);
    _e.set(-P.pelLean, P.pelYaw, -P.pelBend, 'YXZ');
    qw[B.HIPS].setFromEuler(_e);
    // keep planted feet within reach: drop the pelvis if needed
    for (let k = 0; k < 2; k++) {
      for (let s = 0; s < 2; s++) {
        const F = P.feet[s];
        if (!F.planted) continue;
        const th = s ? B.THIGH_R : B.THIGH_L;
        _v2.copy(OFF[th]).applyQuaternion(qw[B.HIPS]).add(hip);
        this.toRig(F.x, F.y, F.z, _v3);
        const dx = _v3.x - _v2.x, dz = _v3.z - _v2.z;
        const reach = RIG.LEG * 0.985;
        const h2 = reach * reach - dx * dx - dz * dz;
        const maxY = _v3.y + Math.sqrt(Math.max(0.01, h2));
        if (_v2.y > maxY) hip.y -= _v2.y - maxY;
      }
    }
    pw[B.HIPS].copy(hip);
    bones[B.HIPS].position.copy(hip);
    bones[B.HIPS].quaternion.copy(qw[B.HIPS]);
    // spine chain
    _e.set(-P.chLean / 3, P.chYaw / 3, -P.chBend / 3, 'YXZ');
    _q.setFromEuler(_e);
    for (const i of [B.SPINE, B.SPINE1, B.SPINE2]) {
      bones[i].quaternion.copy(_q);
      this.fk(i);
    }
    _e.set(-P.hdPitch * 0.35, P.hdYaw * 0.4, 0, 'YXZ');
    bones[B.NECK].quaternion.setFromEuler(_e); this.fk(B.NECK);
    _e.set(-P.hdPitch * 0.65, P.hdYaw * 0.6, 0, 'YXZ');
    bones[B.HEAD].quaternion.setFromEuler(_e); this.fk(B.HEAD);
    for (const i of [B.CLAV_L, B.CLAV_R, B.THIGH_L, B.THIGH_R]) { bones[i].quaternion.identity(); this.fk(i); }
    for (const i of [B.UARM_L, B.UARM_R]) this.fk(i);
    // legs
    for (let s = 0; s < 2; s++) this.leg(s, P.feet[s]);
    // arms
    for (let s = 0; s < 2; s++) this.arm(s, P.arms[s]);
  }

  fk(i) {
    const p = PARENT[i];
    this.qw[i].copy(this.qw[p]).multiply(this.bones[i].quaternion);
    this.pw[i].copy(OFF[i]).applyQuaternion(this.qw[p]).add(this.pw[p]);
  }

  leg(s, F) {
    const bones = this.bones, qw = this.qw, pw = this.pw;
    const th = s ? B.THIGH_R : B.THIGH_L, sh = s ? B.SHIN_R : B.SHIN_L, ft = s ? B.FOOT_R : B.FOOT_L;
    const hipP = pw[th];
    const tgt = this.toRig(F.x, F.y, F.z, _v);
    const to = _v2.subVectors(tgt, hipP);
    const raw = to.length();
    const L1 = THIGH, L2 = SHIN;
    const Dd = clamp(raw, 0.12, (L1 + L2) * 0.9995);
    const dir = to.multiplyScalar(1 / Math.max(1e-6, raw));
    // knee pole: the foot heading (forward), a little outward
    const rel = F.hd - this.yaw;
    const side = s ? 1 : -1;
    _v3.set(-Math.sin(rel) + side * 0.12, 0, -Math.cos(rel));
    _v3.addScaledVector(dir, -_v3.dot(dir));
    if (_v3.lengthSq() < 1e-6) _v3.set(0, 0, -1);
    _v3.normalize();
    const cosA = clamp((L1 * L1 + Dd * Dd - L2 * L2) / (2 * L1 * Dd), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    // knee
    _v4.copy(hipP).addScaledVector(dir, L1 * cosA).addScaledVector(_v3, L1 * sinA);
    // thigh basis: Y = -(knee - hip), Z = shin direction off the thigh axis (the knee bends the shin back = +Z)
    _Y.subVectors(_v4, hipP).normalize().negate();
    _Z.copy(dir).multiplyScalar(Dd).add(hipP).sub(_v4).normalize();      // knee -> ankle
    _Z.addScaledVector(_Y, -_Z.dot(_Y));
    if (_Z.lengthSq() < 1e-8) _Z.copy(_v3).negate();
    _Z.normalize();
    _X.crossVectors(_Y, _Z).normalize();
    _Z.crossVectors(_X, _Y).normalize();
    _m.makeBasis(_X, _Y, _Z);
    _q.setFromRotationMatrix(_m);
    _q2.copy(qw[B.HIPS]).invert();
    bones[th].quaternion.copy(_q2).multiply(_q);
    qw[th].copy(_q);
    const cosB = clamp((L1 * L1 + L2 * L2 - Dd * Dd) / (2 * L1 * L2), -1, 1);
    const bend = Math.PI - Math.acos(cosB);
    bones[sh].quaternion.setFromAxisAngle(AX, -bend);
    this.fk(sh);
    // foot: heading and toe pitch in rig space
    _e.set(F.toe, rel, 0, 'YXZ');
    _q.setFromEuler(_e);
    _q2.copy(qw[sh]).invert();
    bones[ft].quaternion.copy(_q2).multiply(_q);
    this.fk(ft);
  }

  arm(s, A) {
    const bones = this.bones, qw = this.qw, pw = this.pw;
    const ua = s ? B.UARM_R : B.UARM_L, fa = s ? B.FARM_R : B.FARM_L, hd = s ? B.HAND_R : B.HAND_L;
    if (A.mode === 0) {
      // relaxed: hanging, a touch forward and out
      _e.set(0.08, 0, s ? 0.06 : -0.06, 'YXZ');
      _q.setFromEuler(_e);
      bones[ua].quaternion.copy(_q);
      bones[fa].quaternion.setFromAxisAngle(AX, 0.2);
      bones[hd].quaternion.identity();
      this.fk(ua); this.fk(fa); this.fk(hd);
      this.curl(s, A.grip);
      return;
    }
    const sh = pw[ua];
    const L1 = UARM, L2 = FARM + PALM;
    let tgt;
    if (A.mode === 2) {
      this.dirToRig(A.x, A.y, A.z, _v).normalize();
      tgt = _v.multiplyScalar((L1 + L2) * A.len).add(sh);
    } else tgt = this.toRig(A.x, A.y, A.z, _v);
    const to = _v2.subVectors(tgt, sh);
    const raw = to.length();
    const Dd = clamp(raw, Math.abs(L1 - L2) + 0.02, (L1 + L2) * 0.9995);
    const dir = to.multiplyScalar(1 / Math.max(1e-6, raw));
    this.dirToRig(A.pole[0], A.pole[1], A.pole[2], _v3);
    _v3.addScaledVector(dir, -_v3.dot(dir));
    if (_v3.lengthSq() < 1e-6) _v3.set(0, -1, 0).addScaledVector(dir, -dir.y);
    if (_v3.lengthSq() < 1e-6) _v3.set(0, 0, 1);
    _v3.normalize();
    const cosA = clamp((L1 * L1 + Dd * Dd - L2 * L2) / (2 * L1 * Dd), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    _v4.copy(sh).addScaledVector(dir, L1 * cosA).addScaledVector(_v3, L1 * sinA);      // elbow
    _Y.subVectors(_v4, sh).normalize().negate();
    // forearm bends towards -Z: Z = -(forearm direction off the upper-arm axis); a straight arm uses the pole
    _Z.copy(dir).multiplyScalar(Dd).add(sh).sub(_v4).normalize();
    _Z.addScaledVector(_Y, -_Z.dot(_Y));
    if (_Z.lengthSq() < 1e-6) _Z.copy(_v3);
    _Z.normalize().negate();
    _X.crossVectors(_Y, _Z).normalize();
    _Z.crossVectors(_X, _Y).normalize();
    _m.makeBasis(_X, _Y, _Z);
    _q.setFromRotationMatrix(_m);
    _q2.copy(qw[PARENT[ua]]).invert();
    bones[ua].quaternion.copy(_q2).multiply(_q);
    qw[ua].copy(_q);
    const cosB = clamp((L1 * L1 + L2 * L2 - Dd * Dd) / (2 * L1 * L2), -1, 1);
    bones[fa].quaternion.setFromAxisAngle(AX, Math.PI - Math.acos(cosB));
    this.fk(fa);
    // hand orientation: fingers (-Y) and palm normal (right palm = -X, left palm = +X in the rest pose)
    if (A.fing) {
      this.dirToRig(A.fing[0], A.fing[1], A.fing[2], _Y).normalize().negate();
      this.dirToRig(A.palm[0], A.palm[1], A.palm[2], _X);
      if (s) _X.negate();
      _X.addScaledVector(_Y, -_X.dot(_Y)).normalize();
      _Z.crossVectors(_X, _Y).normalize();
      _m.makeBasis(_X, _Y, _Z);
      _q.setFromRotationMatrix(_m);
      _q2.copy(qw[fa]).invert();
      bones[hd].quaternion.copy(_q2).multiply(_q);
    } else bones[hd].quaternion.identity();
    this.fk(hd);
    this.curl(s, A.grip);
  }

  curl(s, g) {
    const b = this.bones;
    const ax = KNUCKLE[s];
    const grip = clamp(g, -0.25, 1);
    b[s ? B.GRIP_R : B.GRIP_L].quaternion.setFromAxisAngle(ax, grip * 1.05);
    b[s ? B.MID_R : B.MID_L].quaternion.setFromAxisAngle(ax, grip * 1.25);
    const side = s ? 1 : -1, gt = Math.max(0, grip);
    b[s ? B.THUMB_R : B.THUMB_L].rotation.set(0.18 + 0.14 * gt, side * (0.28 + gt * 0.34), side * (-0.22 - gt * 0.12));
  }

  /** World (pitch frame) position of a point in a bone's rig frame (offset in unscaled rig units). */
  bonePoint(bone, ox, oy, oz, out) {
    _v.set(ox, oy, oz).applyQuaternion(this.qw[bone]).add(this.pw[bone]);
    return this.toPitch(_v, out);
  }

  /** Pitch-frame direction of a bone-local axis. */
  boneDir(bone, x, y, z, out) {
    _v.set(x, y, z).applyQuaternion(this.qw[bone]);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const f = -_v.z, l = -_v.x;
    out[0] = f * c - l * s; out[1] = f * s + l * c; out[2] = _v.y;
    return out;
  }

  /** The palm grip centre of a hand (pitch frame). */
  palm(s, out, ahead = 0) { return this.bonePoint(s ? B.HAND_R : B.HAND_L, 0, -PALM - ahead, s ? -0.012 : -0.012, out); }

  shoulder(s, out) { return this.toPitch(this.pw[s ? B.UARM_R : B.UARM_L], out); }

  eyes(out) { return this.bonePoint(B.HEAD, 0, 0.045, -0.08, out); }

  dispose() {
    // the geometries are the kit's (shared); materials are per person
    for (const m of this.person.meshes) m.material.dispose();
    this.person.skeleton.dispose?.();
    this.root.removeFromParent();
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Locomotion and stances (fielders, keeper moving, umpire, non-striker, bowler walking back)
// ---------------------------------------------------------------------------------------------------------------------
/** Gait cycle time for a speed (m/s). */
export function gaitCycle(v) { return clamp(1.12 - 0.075 * v, 0.66, 1.12); }

/**
 * Stateless gait: st = { x, y, hd (heading), v (speed m/s), ph (cycle phase 0..1), crouch 0..1, lean (rad) }.
 * Feet move backwards under the body at exactly the body speed during stance (no slip at constant speed).
 */
export function gaitPose(P, st, hs = 1) {
  const v = Math.max(0, st.v);
  const run = smooth(2.2, 3.6, v);
  const T = gaitCycle(v);
  const duty = lerp(0.62, 0.36, run);
  const ch = Math.cos(st.hd), sh = Math.sin(st.hd);
  const stepW = lerp(0.1, 0.06, run) * hs;
  const crouch = st.crouch || 0;
  P.bx = st.x; P.by = st.y; P.yaw = st.hd;
  let bob = 0;
  for (let s = 0; s < 2; s++) {
    const F = P.feet[s];
    const p = (((st.ph - (s ? 0.5 : 0)) % 1) + 1) % 1;
    let off, lift = 0, toe = 0;
    const half = v * T * duty / 2;
    if (p < duty) {
      off = half - (p / duty) * 2 * half;
      F.planted = true;
      const u = p / duty;
      toe = lerp(0.08, -0.25, smooth(0.55, 1, u)) * smooth(0.3, 2, v);
      lift = 0.03 * smooth(0.6, 1, u) * smooth(0.3, 2, v);
      bob += -Math.sin(Math.PI * u) * lerp(0.015, 0.045, run);
    } else {
      const u = (p - duty) / (1 - duty);
      const e = u * u * (3 - 2 * u);
      off = -half + e * 2 * half;
      F.planted = false;
      lift = Math.sin(Math.PI * u) * lerp(0.08, 0.22, run) * smooth(0, 1.2, v);
      // running: the heel tucks up behind early in the swing
      off -= run * 0.18 * Math.sin(Math.PI * Math.min(1, u * 1.4)) * hs;
      toe = lerp(-0.35, 0.15, u) * smooth(0.3, 2, v);
    }
    const side = s ? -1 : 1;           // left foot to the left of the heading
    const w = stepW + crouch * 0.12 * hs;
    F.x = st.x + ch * off - sh * w * side;
    F.y = st.y + sh * off + ch * w * side;
    F.z = RIG.ANKLE * hs + lift;
    F.hd = st.hd + side * (0.08 + crouch * 0.25);
    F.toe = toe;
    if (v < 0.05) { F.x = st.x - sh * w * side; F.y = st.y + ch * w * side; F.z = RIG.ANKLE * hs; F.planted = true; F.toe = 0; }
  }
  if (run > 0) bob += 0.02 * run;
  P.px = st.x + ch * (0.02 + run * 0.06) * hs;
  P.py = st.y + sh * (0.02 + run * 0.06) * hs;
  P.pz = (RIG.HIP - 0.015 - crouch * 0.3) * hs + bob;
  P.pelYaw = Math.sin(st.ph * Math.PI * 2) * lerp(0.08, 0.14, run);
  P.pelLean = lerp(0.03, 0.18, run) + crouch * 0.35 + (st.lean || 0);
  P.pelBend = 0;
  P.chYaw = -Math.sin(st.ph * Math.PI * 2) * lerp(0.1, 0.22, run);
  P.chLean = lerp(0.02, 0.08, run) + crouch * 0.25;
  P.chBend = 0;
  P.hdYaw = 0; P.hdPitch = -crouch * 0.4 - run * 0.1;
  // arm swing opposite the legs; running arms are bent at ~90 degrees
  for (let s = 0; s < 2; s++) {
    const A = P.arms[s];
    const sw = Math.sin((st.ph + (s ? 0 : 0.5)) * Math.PI * 2) * lerp(0.3, 0.7, run) * smooth(0, 1.4, v);
    const bendF = lerp(0.25, 1.45, run);
    const side = s ? -1 : 1;
    // upper arm direction (heading frame): forward f, left l, up z
    const uf = Math.sin(sw), uz = -Math.cos(sw);
    const ff = Math.sin(sw + bendF), fz = -Math.cos(sw + bendF);
    const f = (uf * UARM + ff * (FARM + PALM)), z = (uz * UARM + fz * (FARM + PALM));
    const l = side * (0.06 + run * 0.04 + crouch * 0.2);
    A.mode = 2;
    const len = Math.hypot(f, z, l);
    A.x = (ch * f - sh * l) / len; A.y = (sh * f + ch * l) / len; A.z = z / len;
    A.len = len / RIG.ARM;
    A.pole[0] = -ch; A.pole[1] = -sh; A.pole[2] = 0;
    A.fing = null; A.grip = lerp(0.2, 0.6, run);
  }
  return P;
}

/** Point an arm (mode 2) along a pitch-frame direction with a reach fraction and an elbow pole. */
export function setArmDir(A, x, y, z, len, px, py, pz, grip = 0.3) {
  const l = Math.hypot(x, y, z) || 1;
  A.mode = 2; A.x = x / l; A.y = y / l; A.z = z / l; A.len = len;
  A.pole[0] = px; A.pole[1] = py; A.pole[2] = pz; A.fing = null; A.grip = grip;
}

export function setArmTarget(A, x, y, z, px, py, pz, grip = 0.3) {
  A.mode = 1; A.x = x; A.y = y; A.z = z;
  A.pole[0] = px; A.pole[1] = py; A.pole[2] = pz; A.fing = null; A.grip = grip;
}

/** Heading-frame helper: (f, l, z) relative to heading hd -> pitch-frame vector. */
function hv(hd, f, l, z, out) { const c = Math.cos(hd), s = Math.sin(hd); out[0] = c * f - s * l; out[1] = s * f + c * l; out[2] = z; return out; }
const _h = [0, 0, 0], _h2 = [0, 0, 0];

// ---------------------------------------------------------------------------------------------------------------------
// Fielders
// ---------------------------------------------------------------------------------------------------------------------
/** f = { x, y, hd, v, ph, act: 'idle'|'ready'|'walkin'|'run'|'stoop'|'throw'|'catch'|'clap'|'look', actT, tx, ty, tz, lookHd } */
export function fielderPose(P, f, time, hs = 1) {
  const st = _st;
  st.x = f.x; st.y = f.y; st.hd = f.hd; st.v = f.v; st.ph = f.ph; st.crouch = 0; st.lean = 0;
  if (f.act === 'ready' || f.act === 'walkin') st.crouch = 0.35;
  if (f.act === 'stoop') { st.crouch = 0.8 * smooth(0, 0.25, f.actT) * (1 - smooth(0.45, 0.7, f.actT)); st.v = 0; }
  gaitPose(P, st, hs);
  const t = f.actT || 0;
  if (f.act === 'idle' || f.act === 'look') {
    const sway = Math.sin(time * 0.7 + f.x) * 0.03;
    P.pz += sway * 0.2;
    // hands on hips or loose
    for (let s = 0; s < 2; s++) {
      const side = s ? -1 : 1;
      hv(f.hd, 0.02, side * 0.24, 0.98 * hs, _h);
      setArmTarget(P.arms[s], f.x + _h[0], f.y + _h[1], _h[2], ...hv(f.hd, -0.4, side * 0.6, 0, _h2), 0.5);
    }
    if (f.lookHd != null) P.hdYaw = clamp(wrapAngle(f.lookHd - f.hd), -1.1, 1.1);
  } else if (f.act === 'ready' || f.act === 'walkin') {
    // walking in with the bowler: crouched, hands low in front, eyes on the striker
    for (let s = 0; s < 2; s++) {
      const side = s ? -1 : 1;
      hv(f.hd, 0.38, side * 0.13, 0.6 * hs, _h);
      setArmTarget(P.arms[s], f.x + _h[0], f.y + _h[1], _h[2], ...hv(f.hd, -0.3, side * 0.8, -0.2, _h2), 0.25);
      P.arms[s].fing = hv(f.hd, 0.3, 0, -1, [0, 0, 0]); P.arms[s].palm = hv(f.hd, 1, side * -0.2, 0, [0, 0, 0]);
    }
    if (f.lookHd != null) P.hdYaw = clamp(wrapAngle(f.lookHd - f.hd), -1.0, 1.0);
    P.hdPitch = -0.15;
  } else if (f.act === 'stoop') {
    // bend to gather the ball: right hand to the ground in front of the right foot
    const k = smooth(0, 0.25, t) * (1 - smooth(0.45, 0.7, t));
    P.pelLean += 0.5 * k; P.chLean += 0.5 * k;
    hv(f.hd, 0.45, -0.12, lerp(0.75, 0.12, k), _h);
    setArmTarget(P.arms[1], f.x + _h[0], f.y + _h[1], _h[2], ...hv(f.hd, -0.5, -0.5, 0.2, _h2), 0.6);
    hv(f.hd, 0.4, 0.15, lerp(0.75, 0.25, k), _h);
    setArmTarget(P.arms[0], f.x + _h[0], f.y + _h[1], _h[2], ...hv(f.hd, -0.5, 0.5, 0.2, _h2), 0.3);
    P.hdPitch = 0.4 * k;
  } else if (f.act === 'throw') {
    // a flat overarm throw: wind back, step, whip through (release at t = 0.32)
    const back = smooth(0, 0.22, t), whip = smooth(0.22, 0.4, t), rec = smooth(0.4, 0.8, t);
    P.pelYaw = lerp(-0.9 * back, 0.4, whip) * (1 - rec * 0.6);
    P.chYaw = lerp(-0.5 * back, 0.5, whip) * (1 - rec * 0.6);
    P.chLean = 0.1 + 0.35 * whip * (1 - rec);
    const ang = lerp(lerp(-1.4, -2.4, back), 0.9, whip);       // around the shoulder: 0 = up, + forward
    hv(f.hd, Math.sin(ang), -0.25, Math.cos(ang), _h);
    setArmDir(P.arms[1], _h[0], _h[1], _h[2], lerp(0.92, 0.98, whip), ...hv(f.hd, -0.2, -1, 0, _h2), 0.8 * (1 - whip));
    hv(f.hd, 0.9, 0.3, 0.3 - whip * 0.9, _h);
    setArmDir(P.arms[0], _h[0], _h[1], _h[2], 0.85, ...hv(f.hd, 0, 1, -0.5, _h2), 0.3);
  } else if (f.act === 'catch') {
    // hands up to the catch point (tx, ty, tz), then pull into the chest
    const k = 1 - smooth(0.25, 0.7, t);
    for (let s = 0; s < 2; s++) {
      const side = s ? -1 : 1;
      hv(f.hd, 0.3 * (1 - k), side * 0.07, 0, _h);
      const cx = lerp(f.x + hv(f.hd, 0.25, 0, 0, _h2)[0], f.tx, k) + _h[0];
      const cy = lerp(f.y + _h2[1], f.ty, k) + _h[1];
      const cz = lerp(1.15 * hs, f.tz, k);
      setArmTarget(P.arms[s], cx, cy, cz, ...hv(f.hd, -0.2, side * 0.9, -0.5, _h2), 0.55);
      { const A = P.arms[s]; A.fing = A._fb || (A._fb = [0, 0, 0]); A.fing[0] = f.tx - f.x; A.fing[1] = f.ty - f.y; A.fing[2] = Math.max(-0.4, f.tz - 1.2); }
      P.arms[s].palm = hv(f.hd, 1, 0, 0.6, [0, 0, 0]);
    }
    P.hdPitch = clamp(-(f.tz - 1.5) * 0.4, -0.6, 0.4);
  } else if (f.act === 'clap') {
    const k = 0.5 + 0.5 * Math.sin(time * 12);
    for (let s = 0; s < 2; s++) {
      const side = s ? -1 : 1;
      hv(f.hd, 0.3, side * (0.02 + 0.08 * k), 1.2 * hs, _h);
      setArmTarget(P.arms[s], f.x + _h[0], f.y + _h[1], _h[2], ...hv(f.hd, -0.2, side, -0.6, _h2), 0.1);
      P.arms[s].fing = hv(f.hd, 0.3, 0, 1, [0, 0, 0]); P.arms[s].palm = hv(f.hd, 0, -side, 0, [0, 0, 0]);
    }
  }
  return P;
}
const _st = { x: 0, y: 0, hd: 0, v: 0, ph: 0, crouch: 0, lean: 0 };

export function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

// ---------------------------------------------------------------------------------------------------------------------
// Wicketkeeper
// ---------------------------------------------------------------------------------------------------------------------
/**
 * k = { x, y, hd, crouch 0..1 (1 = full squat), shift (lateral body offset), gx, gy, gz (gloves target, NaN = rest),
 *       ph, v }. Faces +x (towards the bowler) normally.
 */
export function keeperPose(P, k, time, hs = 1) {
  const st = _st;
  st.x = k.x; st.y = k.y + (k.shift || 0); st.hd = k.hd; st.v = k.v || 0; st.ph = k.ph || 0; st.crouch = 0; st.lean = 0;
  gaitPose(P, st, hs);
  const c = clamp(k.crouch, 0, 1);
  // wide stance, heels lifted in the squat
  for (let s = 0; s < 2; s++) {
    if (st.v > 0.3) break;
    const side = s ? -1 : 1;
    hv(k.hd, 0.02, side * lerp(0.17, 0.25, c) * hs, 0, _h);
    const F = P.feet[s];
    F.x = st.x + _h[0]; F.y = st.y + _h[1]; F.z = (RIG.ANKLE + 0.05 * c) * hs; F.toe = -0.5 * c; F.hd = k.hd + side * 0.35 * c; F.planted = true;
  }
  P.pz = lerp(RIG.HIP - 0.04, 0.42, c) * hs;
  P.pelLean = lerp(0.12, 0.55, c); P.chLean = lerp(0.1, -0.2, c);
  P.chYaw = 0; P.pelYaw = 0;
  P.hdPitch = lerp(0.1, -0.35, c);
  const gx = k.gx, gy = k.gy, gz = k.gz;
  for (let s = 0; s < 2; s++) {
    const side = s ? -1 : 1;
    let tx, ty, tz;
    if (Number.isFinite(gx)) { tx = gx; ty = gy + side * 0.075; tz = gz; }
    else { hv(k.hd, lerp(0.35, 0.42, c), side * 0.08, 0, _h); tx = st.x + _h[0]; ty = st.y + _h[1]; tz = lerp(0.75, 0.2, c) * hs; }
    setArmTarget(P.arms[s], tx, ty, tz, ...hv(k.hd, -0.3, side * 0.8, -0.3, _h2), 0.35);
    // gloves open towards the ball: fingers down for low takes, up for high ones
    const up = Number.isFinite(gz) && gz > 0.85 * hs;
    P.arms[s].fing = hv(k.hd, 0.4, 0, up ? 1 : -1, [0, 0, 0]);
    P.arms[s].palm = hv(k.hd, 1, side * 0.3, 0, [0, 0, 0]);
  }
  return P;
}

// ---------------------------------------------------------------------------------------------------------------------
// Umpire
// ---------------------------------------------------------------------------------------------------------------------
/** u = { x, y, hd, sig: null|'four'|'six'|'out'|'wide'|'noball'|'over', sigT, lean (watching crouch) } */
export function umpirePose(P, u, time, hs = 1) {
  const st = _st;
  st.x = u.x; st.y = u.y; st.hd = u.hd; st.v = u.v || 0; st.ph = u.ph || 0; st.crouch = 0; st.lean = 0;
  gaitPose(P, st, hs);
  P.pelLean += (u.lean || 0) * 0.35; P.chLean += (u.lean || 0) * 0.25;
  P.hdPitch = (u.lean || 0) * 0.1;
  // default: hands clasped in front
  for (let s = 0; s < 2; s++) {
    const side = s ? -1 : 1;
    hv(u.hd, 0.16, side * 0.03, 0.9 * hs, _h);
    setArmTarget(P.arms[s], u.x + _h[0], u.y + _h[1], _h[2], ...hv(u.hd, -0.4, side, -0.3, _h2), 0.5);
  }
  const k = smooth(0, 0.35, u.sigT || 0) * (1 - smooth(2.2, 2.6, u.sigT || 0));
  if (!u.sig || k <= 0) return P;
  const A = P.arms;
  const blend = (s, x, y, z, len, pole) => {
    // straight interpolation from the rest target by k (simple and readable)
    if (k < 1) {
      const R = A[s];
      setArmDir(R, x, y, z, len, pole[0], pole[1], pole[2], 0.2);
      R.len = lerp(0.55, len, k);
      R.z = lerp(-0.6, R.z, k);
      const l = Math.hypot(R.x, R.y, R.z); R.x /= l; R.y /= l; R.z /= l;
    } else setArmDir(A[s], x, y, z, len, pole[0], pole[1], pole[2], 0.2);
  };
  const sigT = u.sigT;
  if (u.sig === 'six') {
    for (let s = 0; s < 2; s++) { hv(u.hd, 0.15, (s ? -1 : 1) * 0.18, 1, _h); blend(s, _h[0], _h[1], _h[2], 0.97, hv(u.hd, -1, 0, 0, _h2)); }
  } else if (u.sig === 'four') {
    // right arm waved across the chest
    const w = Math.sin(sigT * 7.5) * 0.9;
    hv(u.hd, 0.8, w, -0.05, _h);
    blend(1, _h[0], _h[1], _h[2], 0.95, hv(u.hd, 0, 0, -1, _h2));
  } else if (u.sig === 'out') {
    hv(u.hd, 0.35, -0.08, 1, _h);
    blend(1, _h[0], _h[1], _h[2], 0.96, hv(u.hd, -1, 0, 0, _h2));
    A[1].grip = 0.9;
  } else if (u.sig === 'wide') {
    for (let s = 0; s < 2; s++) { hv(u.hd, 0.05, (s ? -1 : 1), 0.02, _h); blend(s, _h[0], _h[1], _h[2], 0.98, hv(u.hd, 0, 0, -1, _h2)); }
  } else if (u.sig === 'noball') {
    hv(u.hd, 0.05, -1, 0.02, _h);
    blend(1, _h[0], _h[1], _h[2], 0.98, hv(u.hd, 0, 0, -1, _h2));
  } else if (u.sig === 'bye') {
    hv(u.hd, 0.3, -0.1, 1, _h);
    blend(1, _h[0], _h[1], _h[2], 0.97, hv(u.hd, -1, 0, 0, _h2));
    A[1].grip = -0.2;
  }
  return P;
}

// ---------------------------------------------------------------------------------------------------------------------
// The bowler: a deterministic delivery plan
// ---------------------------------------------------------------------------------------------------------------------
export const BOWLER_TYPES = {
  fast: { label: 'Fast', runSteps: 12, vmax: 6.3, tMin: 0.3, tMax: 0.44, bound: 2.1, flight: 0.34, stride: 1.18, tBF: 0.12, tFR: 0.085, armR: 372, armB: 200, armExp: 1.9, ftSteps: 6, ftLen: 1.5, speed: [132, 145] },
  swing: { label: 'Swing & seam', runSteps: 10, vmax: 5.5, tMin: 0.31, tMax: 0.44, bound: 1.75, flight: 0.3, stride: 1.05, tBF: 0.13, tFR: 0.09, armR: 368, armB: 204, armExp: 1.8, ftSteps: 5, ftLen: 1.3, speed: [120, 134] },
  offspin: { label: 'Off-spin', runSteps: 5, vmax: 3.3, tMin: 0.36, tMax: 0.46, bound: 0.95, flight: 0.2, stride: 0.78, tBF: 0.16, tFR: 0.12, armR: 378, armB: 214, armExp: 1.6, ftSteps: 3, ftLen: 0.9, speed: [78, 89] },
  legspin: { label: 'Leg-spin', runSteps: 6, vmax: 3.6, tMin: 0.35, tMax: 0.46, bound: 1.0, flight: 0.21, stride: 0.8, tBF: 0.16, tFR: 0.12, armR: 380, armB: 212, armExp: 1.6, ftSteps: 3, ftLen: 0.9, speed: [76, 88], frontOn: true },
};

/**
 * Build a delivery plan. opts = { type, arm: 'right'|'left', side: 'over'|'round', hs }.
 * Times are relative to back-foot contact (t = 0). Release at plan.tR; the run starts at plan.t0.
 */
export function planBowler({ type = 'fast', arm: armSide = 'right', side = 'over', hs = 1 } = {}) {
  const T = BOWLER_TYPES[type] || BOWLER_TYPES.fast;
  const mirror = armSide === 'left' ? -1 : 1;
  // RH frame: a along the run (towards the striker), l to the bowler's right; pitch: x = 20.12 - a, y = mirror * l
  const lD = side === 'round' ? 0.55 : -0.36;
  const lFar = lD + (side === 'round' ? 0.45 : -0.45);
  const contacts = [];
  const stanceFor = (v) => clamp(0.85 / (v + 0.9), 0.11, 0.45);
  const aB = 0.02 * hs;                 // back foot just behind the bowling crease
  const aT = aB - T.bound;              // take-off (front-side foot = L)
  const vT = T.vmax;
  const stT = stanceFor(vT);
  const tTon = -T.flight - stT;
  contacts.push({ s: 0, a: aT, tOn: tTon, tOff: tTon + stT, v: vT, kind: 'takeoff' });
  let a = aT, t = tTon;
  for (let k = 1; k <= T.runSteps; k++) {
    const u = k / T.runSteps;
    const vk = T.vmax * (1 - 0.74 * Math.pow(u, 1.35));
    const Tk = lerp(T.tMin, T.tMax, Math.pow(u, 1.15));
    a -= vk * Tk; t -= Tk;
    const st = stanceFor(vk);
    contacts.push({ s: k % 2 === 1 ? 1 : 0, a, tOn: t, tOff: t + st, v: vk, kind: 'run' });
  }
  contacts.reverse();
  // the first contact is the standing foot pushing off; the other foot stands beside it until then
  const first = contacts[0];
  first.tOn = -Infinity;
  const t0 = first.tOff - 0.25;
  contacts.unshift({ s: 1 - first.s, a: first.a, tOn: -Infinity, tOff: first.tOff - 0.12, v: 0, kind: 'stand' });
  // delivery stride
  const vB = T.vmax * 0.72;
  contacts.push({ s: 1, a: aB, tOn: 0, tOff: T.tBF + T.tFR * 0.7, v: vB, kind: 'back' });
  const aF = aB + T.stride * hs;
  contacts.push({ s: 0, a: aF, tOn: T.tBF, tOff: T.tBF + T.tFR + 0.17, v: vB * 0.5, kind: 'front' });
  const tR = T.tBF + T.tFR;
  // follow-through: decelerating strides, veering away from the danger area
  let fa = aF, ft = T.tBF + T.tFR + 0.2, fv = vB * 0.75;
  for (let k = 0; k < T.ftSteps; k++) {
    const u = (k + 1) / T.ftSteps;
    const len = T.ftLen * (1 - 0.55 * u) * hs * (k === 0 ? 0.85 : 1);
    fa += len; ft += lerp(0.28, 0.42, u);
    fv = Math.max(0, fv * 0.78);
    contacts.push({ s: k % 2 === 0 ? 1 : 0, a: fa, tOn: ft, tOff: ft + stanceFor(fv) + 0.05 * k, v: fv, kind: 'follow' });
  }
  const last = contacts[contacts.length - 1];
  const tEnd = last.tOn + 0.5;
  contacts.push({ s: 1 - last.s, a: last.a, tOn: tEnd - 0.15, tOff: Infinity, v: 0, kind: 'settle' });
  last.tOff = Infinity;
  // body keyframes along the run: (t, a, v)
  const keys = [];
  keys.push({ t: -1e9, a: first.a + 0.02, v: 0 });
  keys.push({ t: t0, a: first.a + 0.02, v: 0 });
  for (const c of contacts) {
    if (c.kind === 'run' || c.kind === 'takeoff') keys.push({ t: (c.tOn === -Infinity ? first.tOff - 0.1 : (c.tOn + c.tOff) / 2), a: c.a, v: c.v });
  }
  keys.push({ t: 0, a: aB - 0.1, v: vB });
  keys.push({ t: T.tBF, a: aB + 0.42 * T.stride, v: vB * 0.75 });
  keys.push({ t: tR, a: aB + 0.68 * T.stride, v: vB * 0.6 });
  for (const c of contacts) if (c.kind === 'follow') keys.push({ t: c.tOn + 0.05, a: c.a - 0.05, v: c.v });
  keys.push({ t: tEnd, a: last.a + 0.05, v: 0 });
  keys.sort((x, y) => x.t - y.t);
  const lAt = (aa, tt) => {
    const run = lD + (lFar - lD) * smooth(-2, -12, aa);
    const veer = tt > tR ? Math.sign(lD) * 1.4 * smooth(aF, aF + 4.5, aa) : 0;
    return run + veer;
  };
  return { type, T, mirror, side, hs, contacts, keys, t0, tR, tF: T.tBF, tEnd, aB, aF, lD, lAt };
}

function hermite(keys, t, out) {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= t) i++;
  const k0 = keys[i], k1 = keys[i + 1];
  if (t <= k0.t) { out.a = k0.a; out.v = 0; return out; }
  if (t >= k1.t) { out.a = k1.a; out.v = k1.v; return out; }
  const h = k1.t - k0.t, u = (t - k0.t) / h;
  const u2 = u * u, u3 = u2 * u;
  // monotone-ish: clamp tangents so the path never runs backwards
  const dA = k1.a - k0.a;
  const m0 = Math.min(k0.v * h, 3 * Math.max(0, dA)), m1 = Math.min(k1.v * h, 3 * Math.max(0, dA));
  out.a = (2 * u3 - 3 * u2 + 1) * k0.a + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * k1.a + (u3 - u2) * m1;
  out.v = ((6 * u2 - 6 * u) * k0.a + (3 * u2 - 4 * u + 1) * m0 + (-6 * u2 + 6 * u) * k1.a + (3 * u2 - 2 * u) * m1) / h;
  return out;
}
const _ha = { a: 0, v: 0 };

/** Keyframed scalar track [[t, value], ...] with smoothstep between keys. */
function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
      const u = (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * u * u * (3 - 2 * u);
    }
  }
  return keys[keys.length - 1][1];
}

/** Bowling-arm angle (degrees, 0 = straight up, + towards the striker) at time t. */
export function bowlingArmAngle(plan, t) {
  const T = plan.T;
  const tR = plan.tR;
  if (t <= 0) return NaN;
  if (t <= tR) return T.armB + (T.armR - T.armB) * Math.pow(t / tR, T.armExp);
  const w = (T.armR - T.armB) * T.armExp / tR;          // deg/s at release
  const tau = 175 / w;
  return T.armR + w * tau * (1 - Math.exp(-(t - tR) / tau));
}

/**
 * Evaluate the bowler's pose at time t (relative to back-foot contact) into P. The bowler's mark faces -x.
 */
export function bowlerPose(P, plan, t) {
  const T = plan.T, hs = plan.hs, mir = plan.mirror;
  const X = (a) => PITCH.length - a;
  const Yp = (l) => mir * l;
  // the run heading is -x; a tiny angle as the line converges
  const hd = Math.PI;
  hermite(plan.keys, t, _ha);
  const aBody = _ha.a, vBody = Math.max(0, _ha.v);
  const lBody = plan.lAt(aBody, t);
  P.bx = X(aBody); P.by = Yp(lBody); P.yaw = hd;
  // feet from the contact schedule (RH frame: s 0 = left, 1 = right); mirrored for a left-armer
  let anyFlight = true;
  for (let s = 0; s < 2; s++) {
    let cur = null, next = null;
    for (const c of plan.contacts) {
      if (c.s !== s) continue;
      if (c.tOn <= t) cur = c; else { next = c; break; }
    }
    const fs = mir > 0 ? s : 1 - s;
    const F = P.feet[fs];
    const side = s ? 1 : -1;
    const footL = (c) => {
      let l = plan.lAt(c.a, c.tOn) + side * 0.085 * hs;
      if (c.kind === 'back') l = plan.lD + 0.06;
      if (c.kind === 'front') l = plan.lD - 0.12;
      return l;
    };
    const heading = (c) => {
      if (c.kind === 'back') return hd - mir * (plan.T.frontOn ? 0.9 : 1.25);   // back foot turned side-on
      if (c.kind === 'front') return hd - mir * 0.2;
      return hd + mir * side * 0.06;
    };
    if (cur && t <= cur.tOff) {
      F.x = X(cur.a); F.y = Yp(footL(cur)); F.z = RIG.ANKLE * hs; F.planted = true;
      const u = (t - cur.tOn) / Math.max(0.05, cur.tOff - cur.tOn);
      F.hd = heading(cur);
      F.toe = cur.kind === 'stand' || cur.kind === 'settle' ? 0 : lerp(0.05, -0.45, smooth(0.5, 1, u));
      if (cur.kind === 'back') F.toe = lerp(0, -0.6, smooth(0.4, 1, u));
      F.z += (cur.kind === 'back' ? 0.05 : 0.02) * smooth(0.5, 1, u) * hs;
      anyFlight = false;
    } else if (cur && next) {
      const u = (t - cur.tOff) / (next.tOn - cur.tOff);
      const e = u * u * (3 - 2 * u);
      const a0 = cur.a, a1 = next.a;
      const back = Math.sin(Math.PI * Math.min(1, u * 1.3)) * 0.25 * smooth(2, 5, next.v) * hs;
      F.x = X(lerp(a0, a1, e) - back);
      F.y = Yp(lerp(footL(cur), footL(next), e));
      const hgt = lerp(0.07, 0.3, smooth(1.5, 5.5, Math.max(cur.v, next.v))) * (next.kind === 'front' ? 0.8 : 1);
      F.z = RIG.ANKLE * hs + Math.sin(Math.PI * u) * hgt;
      F.hd = lerp(heading(cur), heading(next), e);
      F.toe = lerp(-0.5, 0.15, u);
      F.planted = false;
    } else {
      const c = cur || next;
      F.x = X(c.a); F.y = Yp(footL(c)); F.z = RIG.ANKLE * hs; F.planted = true; F.hd = heading(c); F.toe = 0;
      anyFlight = false;
    }
  }
  // pelvis height: bob in the run, a high bound, braced and low through the delivery stride
  const runPhase = (aBody / 1.7) * Math.PI;
  let pz = (RIG.HIP - 0.03) * hs;
  const running = smooth(0.5, 3, vBody);
  pz += running * (anyFlight ? 0.02 : -0.035);
  const bound = t > -T.flight && t < 0 ? Math.sin(Math.PI * (t + T.flight) / T.flight) * 9.81 * T.flight * T.flight / 8 : 0;
  pz += bound;
  pz -= 0.07 * hs * smooth(0, T.tBF, t) * (1 - smooth(plan.tR + 0.2, plan.tR + 0.7, t));
  // pelvis sits between the feet laterally and slightly behind the leading foot
  P.px = P.bx; P.py = P.by; P.pz = pz;
  // trunk rotation tracks (degrees): yaw (- = turned to the bowler's right = side-on for a right-armer), lean, bend
  const tB = 0, tF = plan.tF, tR = plan.tR;
  const fo = T.frontOn ? 0.62 : 1;
  const pelYaw = track([[-T.flight - 0.25, 0], [-T.flight, -20 * fo], [-T.flight / 2, -48 * fo], [tB, -58 * fo], [tF, -38 * fo], [tR, 4], [tR + 0.15, 26], [tR + 0.5, 12], [tR + 1.2, 0]], t);
  const chYaw = track([[-T.flight - 0.25, 0], [-T.flight, -35 * fo], [-T.flight / 2, -78 * fo], [tB, -88 * fo], [tF, -72 * fo], [tR, 14], [tR + 0.15, 52], [tR + 0.5, 24], [tR + 1.2, 0]], t);
  const lean = track([[-T.flight - 0.3, 12], [-T.flight, 4], [tB, -12], [tF, -6], [tR, 26], [tR + 0.16, 46], [tR + 0.55, 30], [tR + 1.3, 10]], t);
  const bend = track([[tB - 0.1, 0], [tB, 8], [tF, -2], [tR, -26], [tR + 0.2, -14], [tR + 0.7, 0]], t);
  const runSway = Math.sin(runPhase) * running * (t < -T.flight ? 1 : 0);
  P.pelYaw = mir * (pelYaw * D + runSway * 0.12);
  P.chYaw = mir * ((chYaw - pelYaw) * D - runSway * 0.2);
  P.pelLean = lean * D * 0.45; P.chLean = lean * D * 0.55;
  P.pelBend = mir * bend * D * 0.3; P.chBend = mir * bend * D * 0.7;
  // eyes on the target: undo the chest yaw
  P.hdYaw = clamp(-(P.chYaw + P.pelYaw) * 0.85, -1.3, 1.3); P.hdPitch = clamp(-lean * D * 0.5 + 0.12, -0.5, 0.6);
  // arms (RH frame indices: 1 = bowling arm, 0 = front arm), in the run frame: f along -x, l to the bowler's right
  const bowl = P.arms[mir > 0 ? 1 : 0], front = P.arms[mir > 0 ? 0 : 1];
  const dir = (f, l, z, out) => { out[0] = -f; out[1] = mir * l; out[2] = z; return out; };
  const tGather0 = -T.flight - 0.16, tGather1 = -T.flight * 0.35;
  const phi = bowlingArmAngle(plan, t);
  const pump = Math.sin(runPhase) * running;
  // run-up pump (bent arms)
  const pumpArm = (A, s, gripBall) => {
    const sw = (s ? pump : -pump) * 0.6;
    const bendF = 1.35;
    const f = Math.sin(sw) * UARM + Math.sin(sw + bendF) * (FARM + PALM), z = -Math.cos(sw) * UARM - Math.cos(sw + bendF) * (FARM + PALM);
    const l = (s ? 1 : -1) * 0.08;
    dir(f, l, z, _h);
    setArmDir(A, _h[0], _h[1], _h[2], Math.hypot(f, z, l) / RIG.ARM, ...dir(-1, 0, -0.3, _h2), gripBall ? 0.55 : 0.4);
  };
  if (t < tGather0) {
    pumpArm(bowl, 1, true); pumpArm(front, 0, false);
    if (vBody < 0.3) { // standing at the mark: ball in both hands at the waist
      for (const [A, s] of [[bowl, 1], [front, 0]]) {
        dir(0.28, (s ? 1 : -1) * 0.04, 0, _h);
        setArmTarget(A, P.bx + _h[0], P.by + _h[1], 1.02 * hs, ...dir(-0.5, (s ? 1 : -1), -0.5, _h2), 0.5);
      }
    }
  } else {
    // gather: both hands to the chin, then the front arm goes up high and the bowling hand drops behind
    const g = smooth(tGather0, tGather1, t);
    const chin = dir(0.18, 0.02, 0, _h);
    const cx = P.px + chin[0], cy = P.py + chin[1], cz = pz + 0.62 * hs;
    if (t < 0) {
      // bowling hand: near the chin, then drifting down and back towards the coil
      const coil = smooth(-T.flight * 0.35, 0, t);
      const ang = lerp(0, -1, coil);
      dir(0.12 - 0.55 * coil, 0.18, 0.15 - 0.95 * coil, _h2);
      setArmTarget(bowl, lerp(cx, P.px + _h2[0] * 0.9, coil), lerp(cy + mir * 0.05, P.py + _h2[1] * 0.9, coil), lerp(cz, pz + 0.55 * hs + _h2[2] * 0.6, coil), ...dir(-0.3, 1, -0.4, _h), 0.6);
      if (g < 1) {
        // blend in from the pump
        const k = g;
        bowl.x = lerp(P.px, bowl.x, k); bowl.z = lerp(pz + 0.35, bowl.z, k);
      }
      void ang;
    } else {
      // straight bowling arm rotating in the plane of the run
      const p = phi * D;
      dir(Math.sin(p), 0.1 + (phi > 400 ? -0.6 * smooth(400, 540, phi) : 0), Math.cos(p), _h);
      // palm faces the striker at release: elbow pole from the palm direction
      setArmDir(bowl, _h[0], _h[1], _h[2], 0.995, ...dir(Math.cos(p) * 0.3, -1, 0, _h2), t < plan.tR ? 0.62 : 0.15);
      bowl.fing = bowl._fb || (bowl._fb = [0, 0, 0]); bowl.fing[0] = _h[0]; bowl.fing[1] = _h[1]; bowl.fing[2] = _h[2];
      bowl.palm = dir(Math.cos(p), 0, -Math.sin(p), [0, 0, 0]);
    }
    // front arm
    const hi = smooth(tGather1 - 0.1, -0.04, t), pull = smooth(plan.tF - 0.02, plan.tR + 0.05, t), back = smooth(plan.tR + 0.1, plan.tR + 0.8, t);
    if (hi < 0.01) {
      setArmTarget(front, cx, cy - mir * 0.06, cz - 0.04, ...dir(-0.3, -1, -0.4, _h), 0.4);
    } else {
      dir(lerp(0.5, -0.25, pull) * (1 - back) + 0.05 * back, lerp(-0.1, -0.3, pull), lerp(0.85, -0.75, pull) * (1 - back) - 0.95 * back, _h);
      setArmDir(front, _h[0], _h[1], _h[2], lerp(0.97, 0.62, pull) * (1 - back) + 0.9 * back, ...dir(-0.5, -1, -0.2, _h2), 0.3);
      if (hi < 1) {
        front.mode = 1;
        // ease from the chin to the high arm: approximate the target from the shoulder estimate
        const sx = P.px, sy = P.py + mir * -0.2, sz = pz + 0.5 * hs;
        front.x = lerp(cx, sx + front.x * RIG.ARM * front.len * hs, hi);
        front.y = lerp(cy, sy + front.y * RIG.ARM * front.len * hs, hi);
        front.z = lerp(cz, sz + front.z * RIG.ARM * front.len * hs, hi);
      }
    }
    if (t > plan.tR + 0.9) { pumpArm(bowl, 1, false); pumpArm(front, 0, false); }
  }
  return P;
}

/** Where the ball sits in the bowling hand (pitch frame) after the figure has been posed. */
export function ballInHand(fig, plan, out) {
  const s = plan.mirror > 0 ? 1 : 0;
  return fig.bonePoint(s ? B.HAND_R : B.HAND_L, 0, -PALM - 0.03, -0.028, out);
}

// ---------------------------------------------------------------------------------------------------------------------
// The batter (self and non-striker)
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Pose a batter holding the bat at `bat` (pose {p, q} in the pitch frame; bat-local +y grip -> toe, +z face).
 * b = { hand: 'right'|'left', feet: [[x,y],[x,y]] (front, back), stride 0..1, low 0..1, hdYaw, lookAt [x,y,z] }.
 */
export function batterPose(P, b, bat, hs = 1) {
  const off = b.hand === 'left' ? 1 : -1;            // off-side sign in y
  // facing: chest towards the off side, head turned to the bowler
  const yaw = off < 0 ? -Math.PI / 2 : Math.PI / 2;
  const [fx, fy] = b.feet[0], [kx, ky] = b.feet[1];
  P.bx = (fx + kx) / 2; P.by = (fy + ky) / 2; P.yaw = yaw;
  const low = b.low || 0;
  P.px = lerp(kx, fx, 0.45 + 0.2 * (b.stride || 0)) + (b.shiftX || 0);
  P.py = (fy + ky) / 2 + (b.shiftY || 0);
  P.pz = (RIG.HIP - 0.1 - low * 0.45) * hs;
  // hips open a little towards the bowler; shoulders more so; the trunk leans over the ball
  P.pelYaw = (off < 0 ? 1 : -1) * (0.25 + 0.2 * (b.open || 0));
  P.chYaw = (off < 0 ? 1 : -1) * (0.25 + 0.35 * (b.open || 0));
  P.pelLean = 0.18 + low * 0.3; P.chLean = 0.12 + (b.lean || 0);
  P.pelBend = 0; P.chBend = (b.bend || 0);
  P.hdYaw = (off < 0 ? 1 : -1) * 1.0 - P.pelYaw - P.chYaw + (b.hdYaw || 0);
  P.hdPitch = 0.15 + (b.hdPitch || 0);
  for (let s = 0; s < 2; s++) {
    const F = P.feet[s];
    const src = s === (off < 0 ? 0 : 1) ? b.feet[0] : b.feet[1];     // RH: left foot (0) is the front foot
    F.x = src[0]; F.y = src[1]; F.z = RIG.ANKLE * hs + (src[2] || 0); F.planted = !(src[2] > 0.01);
    F.hd = yaw + (s === (off < 0 ? 0 : 1) ? (off < 0 ? 0.5 : -0.5) : 0) ;
    F.toe = src[3] || 0;
  }
  // hands on the handle: top hand (left for a right-hander) above the bottom hand
  const top = off < 0 ? 0 : 1;
  const axis = qRotate(bat.q, 0, 1, 0, _ax), face = qRotate(bat.q, 0, 0, 1, _fc), side = qRotate(bat.q, 1, 0, 0, _sd);
  for (let s = 0; s < 2; s++) {
    const A = P.arms[s];
    const along = s === top ? -0.085 : 0.035;
    const tx = bat.p[0] + axis[0] * along - face[0] * 0.018, ty = bat.p[1] + axis[1] * along - face[1] * 0.018, tz = bat.p[2] + axis[2] * along - face[2] * 0.018;
    // elbows point down and away from the body
    setArmTarget(A, tx, ty, tz, -face[0] * 0.3 + (s === top ? 1 : -1) * side[0] * 0.2, -face[1] * 0.3 + (s === top ? 1 : -1) * side[1] * 0.2, -0.9, 0.85);
    // fingers wrap the handle round its back; knuckles along the handle
    A.fing = [-face[0] + side[0] * (s === top ? 0.4 : -0.4), -face[1] + side[1] * (s === top ? 0.4 : -0.4), -face[2] + side[2] * (s === top ? 0.4 : -0.4)];
    const sg = s === top ? 1 : -1;
    A.palm = [side[0] * sg, side[1] * sg, side[2] * sg];
  }
  return P;
}
const _ax = [0, 0, 0], _fc = [0, 0, 0], _sd = [0, 0, 0];

// ---------------------------------------------------------------------------------------------------------------------
// Equipment meshes
// ---------------------------------------------------------------------------------------------------------------------
/** The bat: blade (pressed willow face, bowed back with a spine, rounded edges), splice, rubber grip, toe guard. */
export function buildBatGeometry() {
  const pos = [], nrm = [], col = [], idx = [];
  const willow = [0.86, 0.74, 0.55], edge = [0.8, 0.66, 0.46], grip = [0.12, 0.14, 0.17], label = [0.15, 0.32, 0.6];
  const ring = (y, pts, c) => {
    const base = pos.length / 3;
    for (const [x, z, nx, nz] of pts) { pos.push(x, y, z); nrm.push(nx, 0, nz); col.push(...(typeof c === 'function' ? c(x, y, z) : c)); }
    return base;
  };
  const stitch = (a, b, n) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(a + i, b + i, a + j, a + j, b + i, b + j); } };
  // blade cross-section (x across, z out of the face): flat face, rounded edges, a raised spine at the back
  const section = (y) => {
    const t = clamp((y - BAT.bladeTop) / (BAT.toe - BAT.bladeTop), 0, 1);
    const spine = lerp(0.026, 0.04, Math.sin(Math.PI * clamp(t * 1.15, 0, 1)) ** 0.7);
    const hw = BAT.halfWidth * (1 - 0.06 * smooth(0, 0.08, 0.08 - t));
    const pts = [];
    const N = 20;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const cx = Math.cos(a), sz = Math.sin(a);
      let x = cx * hw, z;
      if (sz >= 0) z = BAT.face * Math.min(1, sz * 3);                 // face side: flat
      else z = -spine * Math.pow(-sz, 0.8) * (0.55 + 0.45 * (1 - Math.abs(cx)));
      const ex = Math.abs(cx) > 0.92 ? Math.sign(cx) : cx * 0.6;
      pts.push([x, z, ex, sz >= 0 ? sz : sz * 0.8]);
    }
    return pts;
  };
  const N = 20;
  let prev = -1;
  const ys = [];
  for (let i = 0; i <= 16; i++) ys.push(lerp(BAT.bladeTop, BAT.toe, i / 16));
  for (const y of ys) {
    const c = (x, yy, z) => (Math.abs(x) > BAT.halfWidth * 0.93 ? edge : z > 0 && yy > 0.24 && yy < 0.38 ? label : willow);
    const r = ring(y, section(y), c);
    if (prev >= 0) stitch(prev, r, N);
    prev = r;
  }
  // toe cap
  const tc = pos.length / 3;
  pos.push(0, BAT.toe + 0.004, -0.008); nrm.push(0, 1, 0); col.push(...edge);
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(prev + i, prev + j, tc); }
  // shoulders: close the blade top
  const st = pos.length / 3;
  pos.push(0, BAT.bladeTop - 0.012, -0.01); nrm.push(0, -1, 0); col.push(...willow);
  const firstRing = 0;
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(firstRing + j, firstRing + i, st); }
  // handle: tapered cylinder with a rubber grip and a splice
  const H = 10, M = 12;
  let hp = -1;
  for (let i = 0; i <= H; i++) {
    const y = lerp(BAT.handleTop, BAT.bladeTop + 0.03, i / H);
    const r = BAT.handleR * (y > BAT.bladeTop - 0.04 ? 0.92 : 1);
    const pts = [];
    for (let k = 0; k < M; k++) { const a = (k / M) * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.85, Math.cos(a), Math.sin(a)]); }
    const r0 = ring(y, pts, y < BAT.bladeTop - 0.03 ? grip : willow);
    if (hp >= 0) stitch(hp, r0, M);
    hp = r0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // the bat local frame: +y grip -> toe; three.js meshes use the same local axes (we copy the quaternion)
  return g;
}

/** A red ball with a raised white seam (vertex colours), radius 0.036. */
export function buildBallGeometry() {
  const g = new THREE.SphereGeometry(0.036, 24, 16);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const seam = Math.abs(x) < 0.0045 ? 1 : 0;
    const stitch = Math.abs(x) < 0.009 && Math.abs(x) > 0.0045 ? 0.4 : 0;
    const r = 0.55 - stitch * 0.1, gg = 0.06 + seam * 0.75 + stitch * 0.2, b = 0.05 + seam * 0.7 + stitch * 0.15;
    col[i * 3] = seam ? 0.92 : r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
    void y; void z;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
