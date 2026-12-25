// Movement for the figures of ./vrindavan-figures.js: a gait whose stance foot stays where it was put, two-bone solvers
// for arms and legs, and the daily activities of Braj (the flute, the churn, the well, garlands, play, the court).
//
// Everything is authored in the figure's own rest space (metres, an adult 1.79 m tall facing -z, +x its right hand);
// children map through the same childMap as their mesh. Scene space elsewhere: x east, y up, z south.
import * as THREE from 'three';
import { armIK, curlHand, relaxHand } from './cast.js';
import { B, XB, clamp, clamp01, lerp, smooth } from './vrindavan-figures.js';

const TAU = Math.PI * 2, PALM = 0.082, HAND_GRIP = 0.1065;     // (metres down the grown hand: the middle of the palm, the knuckles)
import { Life } from './vrindavan-life.js';
import { FB } from './vrindavan-heads.js';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _a = V(), _b = V(), _c = V(), _d = V(), _u = V(), _p = V(), _x = V(), _y = V(), _z = V(), _q = Q(), _q1 = Q(), _q2 = Q(), _m = new THREE.Matrix4(), _o = [0, 0, 0];
const _hipQ = Q(), _thQ = Q(), _shQ = Q(), _t = V(), _t2 = V(), _hq = Q();

/** Yaw of a figure looking along (dx, dz) in the scene (0 = towards -z). */
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const angleDelta = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

/** Rest-space point of an adult figure -> this figure's rest space. */
function restPoint(f, x, y, z, out) { if (f.map) { f.map(x, y, z, _o); return out.set(_o[0], _o[1], _o[2]); } return out.set(x, y, z); }

function reset(f) {
  const b = f.bones;
  for (let i = 0; i < XB.UMB; i++) b[i].quaternion.identity();
  b[B.HIPS].position.copy(f.rest[B.HIPS]);
}

// One leg to a foot placed at `foot` (rig space: the ankle's position), knee towards `knee`, the sole turned by yaw/pitch.
function leg(f, right, foot, knee, yaw = 0, pitch = 0) {
  const b = f.bones, r = f.rest, iT = right ? B.THIGH_R : B.THIGH_L, iS = right ? B.SHIN_R : B.SHIN_L, iF = right ? B.FOOT_R : B.FOOT_L, hips = b[B.HIPS];
  _hipQ.copy(hips.quaternion);
  const hip = _a.copy(r[iT]).sub(r[B.HIPS]).applyQuaternion(_hipQ).add(hips.position);
  const L1 = r[iT].distanceTo(r[iS]), L2 = r[iS].distanceTo(r[iF]);
  _d.copy(foot).sub(hip);
  const D = clamp(_d.length(), Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.9985);
  _d.normalize();
  _p.copy(knee).addScaledVector(_d, -knee.dot(_d)); if (_p.lengthSq() < 1e-6) _p.set(0, 0, -1); _p.normalize();
  const cB = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), sB = Math.sqrt(1 - cB * cB);
  _u.copy(_d).multiplyScalar(cB).addScaledVector(_p, sB);
  _y.copy(_u).negate(); _z.copy(_p).negate(); _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z);
  _thQ.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  const k = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
  _shQ.setFromAxisAngle(X, -k);
  b[iT].quaternion.copy(_hipQ).invert().multiply(_thQ);
  b[iS].quaternion.copy(_shQ);
  _q1.copy(_thQ).multiply(_shQ).invert();
  _q2.setFromAxisAngle(Y, yaw).multiply(_q.setFromAxisAngle(X, pitch));
  b[iF].quaternion.copy(_q1).multiply(_q2);
  return k;
}
const FWD = new THREE.Vector3(0, 0, -1), _k = V();

const rx = (bone, a) => bone.rotateX(a), ry = (bone, a) => bone.rotateY(a), rz = (bone, a) => bone.rotateZ(a);

// Feet placed on the ground, the weight carried by the pelvis at (px, drop).
function stand(f, { lx = -0.1, lz = 0.0, rx: rX = 0.1, rz: rZ = 0.0, ly = 0, ry: rY = 0, lp = 0, rp = 0, lyaw = 0.12, ryaw = -0.12, px = 0, drop = 0.012, pz = 0, kneeL = null, kneeR = null } = {}) {
  const h = f.bones[B.HIPS], r = f.rest;
  h.position.set(px, r[B.HIPS].y - drop, r[B.HIPS].z + pz);
  const s = f.child ? r[B.HIPS].y / 0.98 : 1;
  if (f.skirted) { lz = lz * 0.35 - 0.018; rZ = rZ * 0.35 - 0.018; lx = Math.max(lx, -0.085); rX = Math.min(rX, 0.085); lyaw *= 0.7; ryaw *= 0.7; }   // the feet stay under the hem of a long skirt
  _t.set(lx * s, r[B.FOOT_L].y + ly, r[B.FOOT_L].z + lz * s); f.kl = leg(f, false, _t, kneeL || FWD, lyaw, lp);
  _t.set(rX * s, r[B.FOOT_R].y + rY, r[B.FOOT_R].z + rZ * s); f.kr = leg(f, true, _t, kneeR || FWD, ryaw, rp);
}

const breathe = (f, t, k = 1) => { const b = f.bones, w = Math.sin(t * 1.5 + f.index) * 0.012 * k; rx(b[B.SPINE1], w); rx(b[B.SPINE2], w * 0.8); };
function head(f, yaw = 0, pitch = 0, tilt = 0) {
  const n = f.bones[B.NECK], h = f.bones[B.HEAD];
  ry(n, yaw * 0.4); rx(n, pitch * 0.4); rz(n, tilt * 0.4); ry(h, yaw * 0.6); rx(h, pitch * 0.6); rz(h, tilt * 0.6);
}

// ---------------------------------------------------------------------------------------------------------------------
// hands
// ---------------------------------------------------------------------------------------------------------------------
/** World rotation of a hand whose fingers point along `fx..` and whose palm faces `nx..` (both in the figure's space). */
function handTurn(f, right, fx, fy, fz, nx, ny, nz, out = _hq) {
  // rest: fingers -y, palm towards the body (-x of the right hand)
  _y.set(-fx, -fy, -fz).normalize(); _x.set(nx, ny, nz).multiplyScalar(right ? -1 : 1); _x.addScaledVector(_y, -_x.dot(_y)).normalize(); _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)).premultiply(_q.setFromAxisAngle(Y, f.root.rotation.y));
}
/** A child's hand against an adult's (its own rest skeleton says). */
const handScale = (f) => (f.hand ??= f.child ? f.rest[B.GRIP_R].distanceTo(f.rest[B.HAND_R]) / HAND_GRIP : 1);
/** Wrist to a rest-space target (the palm's centre lands on it when the hand's turn is known). */
function reach(f, right, x, y, z, { w = 1, turn = null, out = 0.3, raw = false } = {}) {
  if (raw) _t2.set(x, y, z); else { restPoint(f, x, y, z, _t2); }
  if (turn) { _t.set(0, PALM * handScale(f), 0).applyQuaternion(turn).applyQuaternion(_q.setFromAxisAngle(Y, -f.root.rotation.y)); _t2.add(_t); }
  f.rig.localToWorld(_t2);
  armIK(f.P, right, _t2, w, f.root.rotation.y, turn, out);
}
const palm = (f, right, out) => { const h = f.bones[right ? B.HAND_R : B.HAND_L]; h.updateWorldMatrix(true, false); const k = handScale(f); out.set((right ? -0.02 : 0.02) * k, -PALM * k, 0); return f.rig.worldToLocal(h.localToWorld(out)); };
const grip = (f, right, g) => curlHand(f.bones, right, g), relax = (f, right, open = 0, curl = 0) => relaxHand(f.bones, right, open, curl);

function show(f, slot, p, q = null, s = 1) { const b = f.bones[slot]; b.scale.setScalar(s); b.position.copy(p); if (q) b.quaternion.copy(q); else b.quaternion.identity(); }
const hide = (f, slot) => f.bones[slot].scale.setScalar(0);
const armRest = (f, t, k = 0.1) => {
  const b = f.bones, w = Math.sin(t * 0.8 + f.index * 2.1) * 0.02;
  for (const right of [false, true]) {
    const s = right ? 1 : -1; b[right ? B.UARM_R : B.UARM_L].rotation.set(0.05 + w * s, 0, s * k); b[right ? B.FARM_R : B.FARM_L].rotation.set(0.22 + w, 0, -s * 0.04); relax(f, right);
  }
};

/** The tip of the first finger, wherever the hand has curled it (rig space). */
const tips = (f, right, out) => { const m = f.bones[right ? B.MID_R : B.MID_L], k = handScale(f); m.updateWorldMatrix(true, false); return f.rig.worldToLocal(m.localToWorld(out.set(0, -0.040 * k, -0.020 * k))); };
/** The middle of the lips: between the two bones the smile is hung on (rig space). */
const lips = (f, out) => { const l = f.bones[FB.SMILE_L], r = f.bones[FB.SMILE_R]; l.updateWorldMatrix(true, false); r.updateWorldMatrix(true, false); _t.setFromMatrixPosition(l.matrixWorld); return f.rig.worldToLocal(out.setFromMatrixPosition(r.matrixWorld).add(_t).multiplyScalar(0.5)); };
/** A place an activity was given (a scene point) in the figure's own space, or a place of its own (adult rest space). */
function spot(f, at, x, y, z, out) { return at ? f.rig.worldToLocal(out.set(at.x, at.y, at.z)) : restPoint(f, x, y, z, out); }
/** Where the palm of a seated figure rests: `k` 0 on the knee, 1 on the crossed shin by the ankle. */
function kneePose(f, right, o, k = 0) {
  const s = right ? 1 : -1, cs = f.rest[B.HIPS].y / 0.98, n = f.rig.worldToLocal(_kn.setFromMatrixPosition(f.bones[right ? B.SHIN_R : B.SHIN_L].matrixWorld)), a = f.rig.worldToLocal(_an.setFromMatrixPosition(f.bones[right ? B.FOOT_R : B.FOOT_L].matrixWorld));
  o.p.set(lerp(n.x, a.x, k * 0.62) - s * 0.03 * cs, lerp(n.y, a.y, k * 0.62) + (0.085 + 0.012 * k) * cs, lerp(n.z, a.z, k * 0.62) + 0.04 * cs); handTurn(f, right, -s * (0.16 + 0.5 * k), -0.4, -1, -s * 0.12, -1, 0.34, o.q); return o;
}
function kneeRest(f, right, k = 0) { const o = kneePose(f, right, _pk, k); reach(f, right, o.p.x, o.p.y, o.p.z, { raw: true, turn: o.q, out: 0.16 }); relax(f, right, 0.1, 0.55); }
/** Head and eyes on a point, or on the way from one point to the next (null: wherever the eyes wander, or the visitor). */
function regard(f, st, a, b, k, share = 0.5, tilt = 0) {
  const hd = f.rig.worldToLocal(_hd.setFromMatrixPosition(f.bones[B.HEAD].matrixWorld)), ang = (p, i) => { if (!p) return i ? -0.02 : 0; const dx = p.x - hd.x, dy = p.y - hd.y - 0.06, dz = p.z - hd.z; return i ? clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.62, 0.4) : clamp(Math.atan2(-dx, -dz), -1.15, 1.15); };
  const yaw = lerp(ang(a, 0), ang(b, 0), k) * share, pitch = lerp(ang(a, 1), ang(b, 1), k) * share * 0.6; head(f, yaw, pitch, tilt);      // (the eyes go down more than the head: the face stays open to a visitor)
  const to = k < 0.35 ? a : b; st.focus = to ? f.rig.localToWorld((st.focusAt ||= V()).copy(to)) : null;
}
/** A gesture as a list of moments [second, pose], eased from each to the next over one cycle. */
export const CYCLE = 14.4;   // two gestures of 7.2 s
const ease5 = (k) => k * k * k * (k * (k * 6 - 15) + 10), _mo = [{}, {}]; let _mi = 0;
export function moment(list, now, T = CYCLE) {
  const s = ((now % T) + T) % T; let i = list.length - 1; while (i > 0 && list[i][0] > s) i--;
  const a = list[i], b = list[(i + 1) % list.length], end = i + 1 < list.length ? b[0] : T + b[0], o = _mo[(_mi ^= 1)];
  o.a = a[1]; o.b = b[1]; o.k = a[1] === b[1] ? 0 : ease5(clamp01((s - a[0]) / Math.max(1e-6, end - a[0]))); return o;
}
/** 0 outside [on, off] of the cycle, a soft rise to 1 and back inside it. */
const bump = ([on, off], now, T = CYCLE) => { const s = ((now % T) + T) % T, k = clamp01((s - on) / (off - on)); return Math.sin(Math.PI * k) ** 2; };
/** The makhan hour, second by second: two unhurried gestures of about seven seconds each. */
const LEAN = 0.2;
export const KRISHNA = {
  hand: [[0, 'knee'], [0.8, 'knee'], [2.1, 'over'], [2.8, 'dip'], [3.4, 'dip'], [4.0, 'over'], [5.2, 'lips'], [6.3, 'lips'], [7.7, 'knee'], [8.3, 'knee'], [9.3, 'over'], [9.9, 'dip'], [10.4, 'dip'], [10.9, 'over'], [11.9, 'give'], [13.1, 'give']],
  gaze: [[0, 'friend'], [0.9, 'friend'], [1.8, 'pot'], [3.7, 'pot'], [4.7, 'visitor'], [6.6, 'visitor'], [7.4, 'mother'], [8.4, 'mother'], [9.2, 'pot'], [10.5, 'pot'], [11.3, 'friend'], [14.0, 'friend']],
  butter: [[3.2, 5.5], [10.2, 12.1]], taste: [[5.35, 6.7]], tilt: [10.6, 14.4],
};
export const BALRAM = {
  hand: [[0, 'lips'], [0.4, 'lips'], [1.7, 'knee'], [4.4, 'knee'], [5.4, 'over'], [6.0, 'dip'], [6.6, 'dip'], [7.1, 'over'], [8.2, 'lips'], [9.2, 'lips'], [10.4, 'knee'], [10.8, 'knee'], [11.8, 'take'], [12.9, 'take']],
  gaze: [[0, 'visitor'], [1.2, 'visitor'], [2.2, 'friend'], [4.4, 'friend'], [5.2, 'pot'], [6.8, 'pot'], [7.7, 'visitor'], [9.6, 'visitor'], [10.6, 'friend'], [11.6, 'meet'], [12.6, 'meet'], [13.4, 'friend']],
  butter: [[6.4, 8.5], [12.05, 14.3]], taste: [[8.35, 9.6], [13.9, 14.4]], tilt: [11.2, 13.8],
};
const _pot = V(), _meet = V(), _pal = V(), _kin = V(), _kn = V(), _an = V(), _hd = V(), _pk = { p: V(), q: Q() }, _pa = { p: V(), q: Q() }, _pb = { p: V(), q: Q() };

// ---------------------------------------------------------------------------------------------------------------------
// Walking and running. `phase` counts cycles; the stance foot moves back in the figure's frame exactly as fast as the
// body moves forward, so on the ground it stands still.
// ---------------------------------------------------------------------------------------------------------------------
export function strideOf(f, v) {
  const h = f.hs * (f.child ? f.rest[B.HIPS].y / 0.98 : 1), u = v / h, run = u > 2.05;
  return { run, stride: h * (run ? 1.0 + u * 0.33 : (f.skirted ? 0.62 : 0.68) + 0.46 * u), duty: run ? 0.37 : 0.62 };
}
function gait(f, t, st) {
  const b = f.bones, r = f.rest, v = Math.max(0.05, st.v), { run, stride, duty } = strideOf(f, v), w = smooth(0.02, 0.35, st.v), S = (stride * duty) / f.hs / f.bw, legL = r[B.HIPS].y;
  const half = S / 2, bob = Math.cos(st.phase * TAU * 2 + (run ? Math.PI : 0.5)) * (run ? 0.026 : 0.011) * w, H = legL - (0.012 + half * half * 0.42) * w - (run ? 0.03 : 0) * w + bob;
  const sw = Math.sin(st.phase * TAU), hips = b[B.HIPS];
  hips.position.set(Math.cos(st.phase * TAU) * 0.014 * w * (run ? 0.5 : 1), H, r[B.HIPS].z);
  // (phase 0: the right foot lands) the pelvis turns with the leading leg, the chest against it
  ry(hips, Math.cos(st.phase * TAU) * 0.075 * w); rz(hips, sw * 0.03 * w);
  const lift = run ? 0.17 : 0.055, knee = _k.set(0, 0, -1);
  for (const right of [true, false]) {
    const p = (((st.phase + (right ? 0 : 0.5)) % 1) + 1) % 1;
    let zf, y = 0, pitch;
    if (p < duty) { const k = p / duty; zf = lerp(half, -half, k); pitch = lerp(run ? 0.06 : 0.24, 0, smooth(0, 0.18, k)) - smooth(0.62, 1, k) * (run ? 0.75 : 0.5); y = smooth(0.62, 1, k) * (run ? 0.085 : 0.055); }
    else { const k = (p - duty) / (1 - duty), e = k * k * (3 - 2 * k); zf = lerp(-half, half, e); y = lerp(run ? 0.085 : 0.055, 0, k) + Math.sin(Math.PI * k) * lift * (1 - 0.35 * k); pitch = lerp(run ? -0.75 : -0.5, run ? 0.06 : 0.24, smooth(0, 0.8, k)); }
    zf *= w; y *= w; pitch *= w;
    const s = right ? 1 : -1, cs = legL / 0.98;
    _t.set(s * (run ? 0.055 : 0.08) * cs, r[B.FOOT_R].y + y * cs, r[B.FOOT_R].z - zf);
    const kn = leg(f, right, _t, knee, -s * 0.09, pitch);
    if (right) f.kr = kn; else f.kl = kn;
  }
  const lean = (run ? -0.13 : -0.035) * w + (st.lean || 0);
  rx(b[B.SPINE], lean * 0.5); rx(b[B.SPINE1], lean * 0.3); ry(b[B.SPINE1], -Math.cos(st.phase * TAU) * 0.07 * w); rx(b[B.SPINE2], lean * 0.2); ry(b[B.SPINE2], -Math.cos(st.phase * TAU) * 0.09 * w * (run ? 1.6 : 1));
  rz(b[B.SPINE1], -sw * 0.022 * w);
  const A = (run ? 0.62 : f.skirted ? 0.24 : 0.32) * w * Math.min(1.2, 0.6 + v * 0.35);
  for (const right of [true, false]) {
    const s = right ? 1 : -1, a = Math.cos(st.phase * TAU + (right ? Math.PI : 0) - 0.25), up = b[right ? B.UARM_R : B.UARM_L], fo = b[right ? B.FARM_R : B.FARM_L];
    up.rotation.set(a * A + (run ? 0.05 : 0.02), 0, s * (f.child ? 0.13 : 0.085)); fo.rotation.set((run ? 1.25 : 0.24) + Math.max(0, a) * 0.3 * w, 0, -s * (run ? 0.12 : 0.04));
    relax(f, right, 0, run ? 0.9 : 0.35);
  }
  breathe(f, t);
}

// ---------------------------------------------------------------------------------------------------------------------
// activities: (figure, time, state) after reset(); `aux` holds what the activity is given (props, targets)
// ---------------------------------------------------------------------------------------------------------------------
const sit = (f, h, { spread = 0.12, fwd = 0.46, footY = 0, back = 0.03 } = {}) => {
  // on a seat of height h metres: hips above it, feet on the ground ahead
  const r = f.rest, cs = r[B.HIPS].y / 0.98, y = h / f.hs + 0.092;
  f.bones[B.HIPS].position.set(0, y, r[B.HIPS].z + back);
  for (const right of [false, true]) { const s = right ? 1 : -1; _t.set(s * (spread - 0.01), Math.max(r[B.FOOT_R].y + footY / f.hs, y - 0.86 * cs), r[B.FOOT_R].z - fwd * cs + (right ? 0.02 : -0.015)); const k = leg(f, right, _t, _k.set(s * 0.12, 0.7, -1), -s * 0.12, 0); if (right) f.kr = k; else f.kl = k; }
  f.sit = 1;
};
const sitFloor = (f, { lean = -0.06, raise = 0 } = {}) => {
  // sukhasana: shins crossed on the ground; in a long skirt vajrasana, kneeling back on the heels
  if (f.skirted) {
    const r = f.rest, cs = r[B.HIPS].y / 0.98, y = 0.235 * cs + raise / f.hs, b = f.bones;
    b[B.HIPS].position.set(0, y, r[B.HIPS].z + 0.08 * cs);
    for (const right of [false, true]) { const s = right ? 1 : -1; _t.set(s * 0.05 * cs, y - 0.16 * cs, 0.13 * cs); const k = leg(f, right, _t, _k.set(s * 0.12, -0.2, -1), -s * 0.1, -1.35); if (right) f.kr = k; else f.kl = k; }
    rx(b[B.SPINE], lean); rx(b[B.SPINE1], lean * 0.5); f.sit = 0.6; return;
  }
  const r = f.rest, cs = r[B.HIPS].y / 0.98, ankle = (f.child ? 0.082 : 0.06) + raise / f.hs, y = (f.child ? 0.098 : 0.112) + raise / f.hs;     // (the weight on the ground, the crossed shins lying in front)
  f.bones[B.HIPS].position.set(0, y, r[B.HIPS].z + 0.05);
  for (const right of [false, true]) { const s = right ? 1 : -1; _t.set(-s * 0.13 * cs, ankle + (right ? 0.018 : 0) * cs, (right ? -0.36 : -0.27) * cs); const k = leg(f, right, _t, _k.set(s * 1, -0.05, -0.75), s * 1.05, 0.5); if (right) f.kr = k; else f.kl = k; }
  const b = f.bones; rx(b[B.SPINE], lean); rx(b[B.SPINE1], lean * 0.5); f.sit = 1;
};

export const ACTS = {
  idle(f, t) { const s = Math.sin(t * 0.42 + f.index * 1.7); stand(f, { px: 0.009 * s, rz: -0.03, drop: 0.012 }); rz(f.bones[B.HIPS], 0.012 * s); stand2(f); rz(f.bones[B.SPINE1], -0.014 * s); armRest(f, t); breathe(f, t); head(f, 0.16 * Math.sin(t * 0.31 + f.index), 0.02 * s); },
  walk: gait,
  // Shri Krishna playing the bansuri in tribhanga: weight on the left leg, the right foot crossed on its toes
  flute(f, t, st) {
    // now and then he turns, still playing, to the one who listens beside him (aux.watch), and the flute turns with him
    const A = st?.aux?.watch, c = ((t + 3) % 15 + 15) % 15, g = A ? smooth(4.2, 6.0, c) * (1 - smooth(11.6, 13.6, c)) : 0; if (A) st.focus = g > 0.35 ? (st.focusAt ||= V()).set(A[0].x, A[0].y, A[0].z) : null;
    const b = f.bones, s = Math.sin(t * 0.55), s2 = Math.sin(t * 1.1 + 1);
    stand(f, { lx: -0.055, lz: 0.01, lyaw: 0.2, rx: -0.115, rz: -0.12, ry: 0.052, rp: -0.72, ryaw: 0.28, px: -0.052 + 0.006 * s, drop: 0.018, kneeR: _k.set(0.55, 0, -1) });
    rz(b[B.HIPS], -0.066 - 0.008 * s); ry(b[B.HIPS], 0.04);
    // (the pelvis has turned: put the feet back where they stand)
    stand2(f);
    rz(b[B.SPINE], 0.052); rz(b[B.SPINE1], 0.066 + 0.01 * s); rz(b[B.SPINE2], 0.02); breathe(f, t, 1.4);
    head(f, -0.17 + 0.34 * g + 0.025 * s2, (f.look.divine ? -0.055 : -0.09) + 0.015 * s, -0.125 - 0.015 * s);
    f.root.updateMatrixWorld(true);
    // the flute lies across the lower lip, out to his right, a little down and forward (his smile is seen above it)
    const hd = b[B.HEAD]; _c.set(0.0, f.look.divine ? -0.0445 : -0.034, f.look.divine ? -0.1335 : -0.137); f.rig.worldToLocal(hd.localToWorld(_c));
    const q = _hq2.setFromEuler(_e.set(0.02, 0.2 + 0.3 * g, -0.1 + 0.015 * s)), dir = _b2.set(1, 0, 0).applyQuaternion(q);
    show(f, XB.PROP_R, _c, q);
    const fl = 0.5 + 0.5 * Math.sin(t * 3.1), at = (d, up, bk) => [_c.x + dir.x * d, _c.y + dir.y * d + up, _c.z + dir.z * d + bk];
    let p = at(0.125, -0.03, -0.028); reach(f, false, ...p, { raw: true, turn: handTurn(f, false, 0.8, 0.52, 0.06, 0.05, 0.1, 1, _hq), out: 0.75 });
    p = at(0.27, -0.028, 0.026); reach(f, true, ...p, { raw: true, turn: handTurn(f, true, -0.45, 0.72, -0.35, -0.12, 0.12, -1, _hq), out: 0.9 });
    curlHand(b, true, 0.42 + 0.1 * fl); curlHand(b, false, 0.42 + 0.1 * (1 - fl));
  },
  // The brothers at the handi: seated on the mat with the pot of butter on the ground between them. A small hand dips two
  // fingers, waits, brings a little to the lips and rests; every other time Bal Krishna's share is for Balram, who holds
  // out his palm for it. Both follow one clock, so a hand that gives always meets a hand that takes.
  makhan(f, t, st) {
    const b = f.bones, A = st.aux || {}, krishna = A.role !== 'balram', M = krishna ? KRISHNA : BALRAM, now = st.clock ?? t, m = moment(M.hand, now), g = moment(M.gaze, now);
    const low = (n) => (n === 'dip' || n === 'over' ? 1 : 0), bend = lerp(low(m.a), low(m.b), m.k);      // he bends a little to the pot, or a small arm would not get into it
    sitFloor(f, { lean: -0.05 - LEAN * bend, raise: A.raise ?? 0.012 }); breathe(f, t, 0.9); rz(b[B.SPINE1], 0.012 * Math.sin(t * 0.52 + f.index)); f.root.updateMatrixWorld(true);
    const pot = spot(f, A.handi, 0, 0.3, -0.62, _pot), meet = spot(f, A.meet, 0.1, 0.62, -0.5, _meet), cs = f.rest[B.HIPS].y / 0.98;
    // where he looks, head and eyes
    const pal = spot(f, A.friend, 0.5, 0.9, -0.5, _pal), kin = spot(f, A.mother, 0.9, 1.3, -2.5, _kin), G = { pot, friend: pal, mother: kin, meet, visitor: null };
    regard(f, st, G[g.a], G[g.b], g.k, 0.5, 0.11 * bump(M.tilt, now) * (krishna ? -1 : 1));
    rx(b[B.NECK], 0.17 * bend); rx(b[B.HEAD], 0.17 * bend);      // (the face stays up and open: it is the eyes that go down to the pot)
    f.root.updateMatrixWorld(true); const mouth = lips(f, _b2), hk = handScale(f);
    // the left hand lies on the knee; the right moves from pose to pose
    kneeRest(f, false, 0.8);
    const P = (name, o) => {
      switch (name) {
        case 'over': o.p.set(pot.x, pot.y + 0.1 * cs + 0.03, pot.z + 0.01); handTurn(f, true, -0.25, -0.72, -0.62, -0.35, -0.5, 0.75, o.q); o.c = 0.12; o.out = 0.24; break;
        case 'dip': o.p.set(pot.x, pot.y + 0.062 * cs + 0.012, pot.z + 0.022); handTurn(f, true, -0.2, -0.9, -0.42, -0.35, -0.3, 0.85, o.q); o.c = 0.3; o.out = 0.24; break;
        case 'lips': o.p.copy(mouth); o.p.x += 0.036 * hk; o.p.y -= 0.056 * hk; o.p.z -= 0.050 * hk; handTurn(f, true, -0.5, 0.74, 0.3, -0.34, 0.1, 1, o.q); o.c = 0.42; o.out = 0.3; break;
        case 'give': o.p.copy(meet); o.p.y += 0.02; handTurn(f, true, -0.1, -0.12, -1, -0.45, -0.85, 0.1, o.q); o.c = 0.34; o.out = 0.4; break;
        case 'take': o.p.copy(meet); o.p.y -= 0.075 * cs; handTurn(f, true, -0.12, 0.1, -1, 0, 1, 0.12, o.q); o.c = 0.24; o.out = 0.4; break;
        default: kneePose(f, true, o, 0.8); o.c = 0.3; o.out = 0.16;
      }
      return o;
    };
    P(m.a, _pa); P(m.b, _pb); _pa.p.lerp(_pb.p, m.k); _pa.q.slerp(_pb.q, m.k); if (m.a !== m.b) _pa.p.y += 0.035 * cs * Math.sin(Math.PI * m.k);
    reach(f, true, _pa.p.x, _pa.p.y, _pa.p.z, { raw: true, turn: _pa.q, out: lerp(_pa.out, _pb.out, m.k) }); curlHand(b, true, lerp(_pa.c, _pb.c, m.k));
    // the butter: a little on the fingers, gone once it has been tasted or given
    let amount = 0; for (const [on, off] of M.butter) { const s = ((now % CYCLE) + CYCLE) % CYCLE; if (s > on && s < off + 0.9) amount = Math.max(amount, smooth(on, on + 0.35, s) * (1 - smooth(off, off + 0.9, s))); }
    if (amount > 0.03) { if (!krishna && (m.a === 'take' || (m.b === 'lips' && m.a === 'take'))) { palm(f, true, _a2); _a2.y += 0.012; } else tips(f, true, _a2); show(f, XB.PROP_R, _a2, null, 0.62 * amount); } else hide(f, XB.PROP_R);
    st.taste = 0; for (const [on, off] of M.taste) st.taste = Math.max(st.taste, bump([on, off], now) * (0.55 + 0.45 * Math.sin((now - on) * 4.2)));
  },
  // sitting at ease on the mat, hands resting on the knees, watching the others with quiet delight
  satsang(f, t, st) {
    const b = f.bones, A = st.aux || {}, w = A.watch || [], n = w.length, T = 6.5, c = (st.clock ?? t) / T + f.index * 0.3, i = Math.floor(c), k = smooth(0.0, 0.2, c - i);
    sitFloor(f, { lean: -0.035, raise: A.raise ?? 0.012 }); breathe(f, t, 1.1); rz(b[B.SPINE1], 0.01 * Math.sin(t * 0.43 + f.index)); f.root.updateMatrixWorld(true);
    if (n) regard(f, st, spot(f, w[((i - 1) % n + n) % n], 0, 0.9, -1, _pal), spot(f, w[(i % n + n) % n], 0, 0.9, -1, _kin), k, 0.5, 0.05 * Math.sin(t * 0.37 + f.index)); else head(f, 0.1 * Math.sin(t * 0.21 + f.index), -0.03, 0.04 * Math.sin(t * 0.37));
    f.root.updateMatrixWorld(true); kneeRest(f, false); kneeRest(f, true);
  },
  // on tiptoe for the makhan matki hanging from the shika
  tiptoe(f, t, st) {
    const b = f.bones, s = Math.sin(t * 1.3), h = 0.055 + 0.012 * s;
    stand(f, { ly: h, ry: h, lp: -0.62, rp: -0.62, drop: -h + 0.012, lx: -0.075, rx: 0.075 }); rx(b[B.SPINE1], 0.05); rx(b[B.SPINE2], 0.06); f.root.updateMatrixWorld(true);
    const y = st.aux?.y ? st.aux.y / f.hs - h : 2.02;
    reach(f, true, 0.1, y + 0.03 * s, -0.12, { turn: handTurn(f, true, -0.1, 0.95, -0.3, 0, 0.35, -1, _hq), out: 0.55, raw: true }); reach(f, false, -0.09, y - 0.09 - 0.02 * s, -0.13, { turn: handTurn(f, false, 0.1, 0.95, -0.3, 0, 0.35, -1, _hq), out: 0.55, raw: true });
    relax(f, true, 1); relax(f, false, 0.8); head(f, 0.05 * s, 0.42, 0);
  },
  // Maiya at the churn (dahi-manthan): upright and unhurried, feet still, the netra drawn by the forearms, one hand coming
  // back as the other goes out; now and then she looks up at the children with a smile. ./vrindavan-aangan.js reads her
  // hands and lays the rope and the staff to them.
  churn(f, t, st) {
    const b = f.bones, A = st.aux || {}, s = Math.sin(t * Math.min(1.55, A.rate || 1.45)), y = 1.055;
    stand(f, { lx: -0.095, lz: -0.05, rx: 0.095, rz: 0.04, px: 0.004 * s, drop: 0.012 }); ry(b[B.SPINE1], -0.018 * s); ry(b[B.SPINE2], -0.022 * s); breathe(f, t, 0.8); f.root.updateMatrixWorld(true);
    const w = A.watch, T = 15, c = ((((st.clock ?? t) + 4) % T) + T) % T, k = w ? smooth(7.2, 8.8, c) * (1 - smooth(12.6, 14.2, c)) : 0, i = w ? Math.floor(((st.clock ?? t) + 4) / T) % w.length : 0;
    regard(f, st, spot(f, A.pot, 0, 0.98, -0.7, _pot), w ? spot(f, w[Math.abs(i)], 0, 0.6, -2, _kin) : _pot, k, 0.55, 0.05 * k); f.root.updateMatrixWorld(true);
    for (const right of [true, false]) { const q = right ? 1 : -1; reach(f, right, q * 0.078, y - 0.006 * s * q, -0.345 + 0.068 * s * q, { turn: handTurn(f, right, -q * 0.12, 0.02, -1, -q, 0.06, 0, _hq), out: 0.34 }); curlHand(b, right, 1); }
  },
  // drawing the rope at the well, hand under hand
  draw(f, t) {
    const b = f.bones, c = t * 2.0; stand(f, { lx: -0.12, lz: -0.12, rx: 0.12, rz: 0.09, drop: 0.03 }); rx(b[B.SPINE], -0.11); rx(b[B.SPINE1], -0.06 - 0.03 * Math.sin(c)); breathe(f, t); f.root.updateMatrixWorld(true);
    for (const right of [true, false]) { const p = ((c / TAU + (right ? 0 : 0.5)) % 1 + 1) % 1, pull = p < 0.6, k = pull ? smooth(0, 1, p / 0.6) : 1 - smooth(0, 1, (p - 0.6) / 0.4), q = right ? 1 : -1; reach(f, right, q * 0.05, lerp(1.46, 0.99, k), -0.36 + (pull ? 0 : 0.05 * Math.sin(Math.PI * k)), { turn: handTurn(f, right, -q * 0.9, 0.05, -0.4, -q * 0.3, 0, 1, _hq), out: 0.7 }); curlHand(b, right, pull ? 1 : 0.5); }
    head(f, 0.05, -0.3 + 0.05 * Math.sin(c));
  },
  weave(f, t) {
    const b = f.bones, s = Math.sin(t * 1.9), k = Math.sin(t * 0.95); sitFloor(f, { lean: -0.12 }); breathe(f, t); f.root.updateMatrixWorld(true);
    const y = f.bones[B.HIPS].position.y + (f.child ? 0.17 : 0.24), z = -0.29;
    reach(f, true, 0.115 + 0.05 * Math.max(0, s), y + 0.05 * Math.max(0, s), z, { raw: true, turn: handTurn(f, true, -0.75, 0.1, -0.6, -0.3, 0.9, 0.2, _hq), out: 0.5 }); reach(f, false, -0.115, y + 0.012 * k, z, { raw: true, turn: handTurn(f, false, 0.75, 0.1, -0.6, 0.3, 0.9, 0.2, _hq), out: 0.5 });
    curlHand(b, true, 0.7); curlHand(b, false, 0.7); _c.set(0, y + 0.03, z - 0.05); show(f, XB.PROP_R, _c); head(f, 0.3 * smooth(0.3, 0.9, Math.sin(t * 0.21 + f.index)), -0.34, 0.05 * k);
  },
  // seated on a cot or a step: talking with the hands
  converse(f, t, st) {
    const b = f.bones, h = st.aux?.seat ?? 0; if (h > 0.2) sit(f, h, { footY: st.aux?.footY || 0 }); else if (h === 0 && st.aux?.floor) sitFloor(f, { raise: st.aux?.raise || 0 }); else stand(f, { px: 0.016 * Math.sin(t * 0.5 + f.index), rz: -0.04 });
    breathe(f, t); f.root.updateMatrixWorld(true);
    const y0 = b[B.HIPS].position.y, talk = smooth(-0.1, 0.5, Math.sin(t * 0.37 + f.index * 2.2)), g = Math.sin(t * 2.3 + f.index), lap = h > 0.2 || st.aux?.floor, ry0 = lap ? y0 + 0.02 : y0 - 0.06, hz = lap ? -0.3 : -0.12;
    reach(f, false, lap ? -0.15 : -0.2, ry0, hz, { raw: true, turn: handTurn(f, false, 0.25, lap ? -0.15 : -1, lap ? -1 : -0.2, 0.2, lap ? -1 : 0, 0, _hq), out: 0.35 });
    reach(f, true, lerp(lap ? 0.15 : 0.2, 0.2, talk), lerp(ry0, y0 + 0.3 + 0.045 * g, talk), lerp(hz, -0.31, talk), { raw: true, turn: handTurn(f, true, lerp(-0.25, 0.1, talk), lerp(lap ? -0.15 : -1, 0.35, talk), -1, lerp(-0.2, -0.6, talk), lerp(lap ? -1 : 0, 0.8, talk), 0.1, _hq), out: 0.45 });
    relax(f, false); relax(f, true, 0.75 * talk); head(f, 0.22 * Math.sin(t * 0.33 + f.index), -0.02 + 0.05 * Math.sin(t * 1.7) * talk, 0.04 * g * talk);
  },
  // keeping the taal of a bhajan with the palms: feet still, the hands meeting softly before the chest
  clap(f, t) {
    const b = f.bones, k = 0.5 - 0.5 * Math.cos(t * 2.4 + f.index), o = k * k * (3 - 2 * k), s = Math.sin(t * 0.6 + f.index); stand(f, { px: 0.007 * s, drop: 0.012, lx: -0.085, rx: 0.085, rz: -0.02 }); breathe(f, t); f.root.updateMatrixWorld(true);
    for (const right of [true, false]) { const q = right ? 1 : -1; reach(f, right, q * (0.024 + 0.062 * o), f.child ? 1.13 : 1.18, f.child ? -0.27 : -0.3, { turn: handTurn(f, right, -q * 0.12, 0.62, -0.78, -q, 0.06, 0, _hq), out: 0.42 }); relax(f, right, 0.75); }
    head(f, 0.07 * Math.sin(t * 0.27 + f.index), -0.04, 0.035 * s);
  },
  // a girl counting out the squares of her game: the skirt held lightly at both sides, the weight going gently from one foot
  // to the other, a heel lifting and never a foot leaving the ground
  hop(f, t, st) {
    const b = f.bones, s = Math.sin(t * 1.25 + f.index), L = Math.max(0, s), R = Math.max(0, -s); st.hopY = 0; stand(f, { px: 0.022 * -s, drop: 0.016, ly: 0.02 * R, ry: 0.02 * L, lp: -0.24 * R, rp: -0.24 * L, lx: -0.085, rx: 0.085, rz: -0.02 }); rz(b[B.SPINE1], 0.016 * s); breathe(f, t); f.root.updateMatrixWorld(true);
    for (const right of [true, false]) { const q = right ? 1 : -1; reach(f, right, q * 0.225, 0.86 + 0.008 * s * q, -0.09, { turn: handTurn(f, right, q * 0.12, -1, -0.2, -q, -0.1, 0.1, _hq), out: 0.5 }); curlHand(b, right, 0.6); }
    head(f, 0.1 * Math.sin(t * 0.3 + f.index), -0.14 + 0.05 * Math.sin(t * 0.41), 0.03 * s);
  },
  // crouching at the water's edge, both hands gathering a little and letting it run back
  splash(f, t, st) {
    const b = f.bones, c = (t * 0.27 + f.index * 0.31) % 1, up = smooth(0.3, 0.55, c) * smooth(1, 0.68, c); st.splash = c > 0.66 && c < 0.7 ? 1 : 0;
    stand(f, { drop: lerp(0.3, 0.25, up), lx: -0.15, rx: 0.15, pz: 0.05, rz: -0.05, kneeL: _k.set(-0.4, 0, -1), kneeR: _k2.set(0.4, 0, -1) }); rx(b[B.SPINE], -0.34 * (1 - 0.3 * up)); rx(b[B.SPINE1], -0.16 * (1 - 0.4 * up)); breathe(f, t); f.root.updateMatrixWorld(true); const y0 = b[B.HIPS].position.y;
    for (const right of [true, false]) { const q = right ? 1 : -1; reach(f, right, q * lerp(0.075, 0.05, up), y0 + lerp(-0.42, 0.0, up) * (f.child ? 0.6 : 1), lerp(-0.42, -0.36, up) * (f.child ? 0.72 : 1), { raw: true, turn: handTurn(f, right, -q * 0.3, lerp(-0.45, 0.1, up), -1, -q * 0.35, 1, 0.1, _hq), out: 0.5 }); curlHand(b, right, 0.28); }
    head(f, 0.06 * Math.sin(t * 0.5 + f.index), 0.06 + 0.1 * up, 0.03);
  },
  // a quiet greeting: the forearm raised, the open hand turning a little from side to side
  wave(f, t) {
    const s = Math.sin(t * 2.4 + f.index); stand(f, { px: 0.006 * Math.sin(t * 0.5), rz: -0.02, drop: 0.012 }); armRest(f, t); breathe(f, t); f.root.updateMatrixWorld(true);
    reach(f, true, 0.215 + 0.022 * s, f.child ? 1.42 : 1.46, -0.2, { turn: handTurn(f, true, 0.13 * s, 1, -0.12, -0.12, 0, -1, _hq), out: 0.55 }); relax(f, true, 0.85); head(f, 0.05 * Math.sin(t * 0.33), 0.02, 0.03);
  },
  // swinging: seated on a plank, hands on the ropes; the root moves with the swing
  swing(f, t, st) { const b = f.bones, a = st.swing || 0; sit(f, 0, { fwd: 0.4, spread: 0.09 }); b[B.HIPS].position.y = f.rest[B.HIPS].y * 0.0 + 0.1; for (const right of [false, true]) { const s = right ? 1 : -1, cs = f.rest[B.HIPS].y / 0.98; _t.set(s * 0.09, b[B.HIPS].position.y - (0.4 - 0.16 * a) * cs, (-0.5 - 0.22 * a) * cs); const k = leg(f, right, _t, _k.set(s * 0.1, 0.6, -1), -s * 0.08, -0.2 + 0.4 * a); if (right) f.kr = k; else f.kl = k; } rx(b[B.SPINE], 0.1 * a); rx(b[B.SPINE1], 0.06 * a); breathe(f, t); f.root.updateMatrixWorld(true); const g = st.aux?.grip ?? 0.3; for (const right of [true, false]) { const q = right ? 1 : -1; if (st.aux?.one && right === (st.aux.one > 0)) { reach(f, right, q * 0.12, 0.16, -0.24, { raw: true, turn: handTurn(f, right, -q * 0.3, -0.1, -1, 0, -1, 0, _hq) }); relax(f, right); continue; } reach(f, right, q * g, b[B.HIPS].position.y + (f.child ? 0.38 : 0.5), -0.05, { raw: true, turn: handTurn(f, right, -q * 0.15, 0.5, -0.8, -q, 0.1, 0.1, _hq), out: 0.6 }); curlHand(b, right, 0.95); } head(f, st.aux?.look || 0.05, -0.02 - 0.08 * a, st.aux?.tilt || 0); },
  // a cowherd resting on his lathi
  lathi(f, t) { const b = f.bones, s = Math.sin(t * 0.5 + f.index); stand(f, { lx: -0.07, rx: 0.12, rz: -0.12, px: -0.035 + 0.006 * s, drop: 0.018, ryaw: -0.35 }); rz(b[B.HIPS], -0.05); stand2(f); rz(b[B.SPINE1], 0.06); breathe(f, t); f.root.updateMatrixWorld(true); _c.set(0.2, 0.945, -0.3); show(f, XB.PROP_R, _c, _hq2.setFromEuler(_e.set(-0.04, 0, 0.06))); reach(f, true, 0.19, 1.31, -0.315, { raw: true, turn: handTurn(f, true, -0.8, 0.12, -0.5, -0.4, 0, 0.9, _hq), out: 0.55 }); reach(f, false, 0.12, 1.24, -0.31, { raw: true, turn: handTurn(f, false, 0.9, 0.12, -0.35, 0.35, -0.2, 0.9, _hq), out: 0.4 }); curlHand(b, true, 0.95); curlHand(b, false, 0.8); head(f, 0.3 * Math.sin(t * 0.21 + f.index), -0.02, 0.05); },
  // the potter at his wheel: palms on the turning clay
  potter(f, t) { const b = f.bones, s = Math.sin(t * 0.8); sitFloor(f, { lean: -0.24, raise: 0.09 }); breathe(f, t); f.root.updateMatrixWorld(true); const y = 0.47 + 0.045 * s; for (const right of [true, false]) { const q = right ? 1 : -1; reach(f, right, q * 0.082, y, -0.5, { raw: true, turn: handTurn(f, right, -q * 0.15, -0.35, -1, -q, 0.1, 0, _hq), out: 0.5 }); relax(f, right, 0.3); } head(f, 0.04 * s, -0.4); },
  // aarti: the thali carried round in circles
  aarti(f, t) { const b = f.bones, c = t * 1.35, x = 0.1 * Math.sin(c), y = 1.28 + 0.1 * Math.cos(c); stand(f, { px: 0.02 * Math.sin(c), rz: -0.05 }); breathe(f, t); f.root.updateMatrixWorld(true); _c.set(x, y + 0.03, -0.45); show(f, XB.PROP_R, _c); reach(f, true, x + 0.085, y, -0.42, { raw: true, turn: handTurn(f, true, -0.4, 0.05, -1, 0, 1, 0, _hq), out: 0.5 }); reach(f, false, x - 0.085, y, -0.42, { raw: true, turn: handTurn(f, false, 0.4, 0.05, -1, 0, 1, 0, _hq), out: 0.5 }); relax(f, true, 0.7); relax(f, false, 0.7); head(f, 0.05 * Math.sin(c), 0.04); },
  // pranam: palms joined before the heart, the head a little bowed; now and then a deeper bow
  namaste(f, t) {
    const b = f.bones, s = Math.sin(t * 0.45 + f.index * 1.3), bow = smooth(0.55, 1, Math.sin(t * 0.23 + f.index * 2.1)), y = (f.child ? 1.12 : 1.2) - 0.03 * bow; stand(f, { lx: -0.075, rx: 0.075, px: 0.008 * s, rz: -0.02 * s, drop: 0.006 });
    rx(b[B.SPINE], -0.05 - 0.12 * bow); breathe(f, t); f.root.updateMatrixWorld(true);
    for (const right of [true, false]) { const q = right ? 1 : -1; reach(f, right, q * 0.021, y, -(f.child ? 0.25 : 0.305) - 0.05 * bow, { raw: true, turn: handTurn(f, right, -q * 0.05, 1, -0.42, -q, 0, 0, _hq), out: 0.62 }); relax(f, right, 1); }
    head(f, 0.05 * s, -0.12 - 0.22 * bow, 0.02 * s);
  },
  // on the throne: upright, one hand on the arm rest, the other on the sceptre standing on the knee
  throne(f, t, st) { const b = f.bones; sit(f, st.aux?.seat ?? 0.52, { spread: 0.145, fwd: 0.44, back: 0.0, footY: st.aux?.footY || 0 }); breathe(f, t, 1.2); f.root.updateMatrixWorld(true); const y0 = b[B.HIPS].position.y; _c.set(0.285, y0 + 0.31, -0.35); show(f, XB.PROP_R, _c, _hq2.setFromEuler(_e.set(-0.1, 0, -0.1))); reach(f, true, 0.272, y0 + 0.29, -0.345, { raw: true, turn: handTurn(f, true, -0.55, 0.05, -0.8, -0.85, 0, 0.5, _hq), out: 0.8 }); curlHand(b, true, 0.95); reach(f, false, -0.33, y0 + 0.235, -0.26, { raw: true, turn: handTurn(f, false, 0.05, -0.12, -1, 0, -1, 0, _hq), out: 0.8 }); relax(f, false, 0, 0.5); head(f, 0.24 * Math.sin(t * 0.19), 0.02 + 0.02 * Math.sin(t * 0.5)); },
  // a doorkeeper with his staff of office
  guard(f, t) { const b = f.bones, s = Math.sin(t * 0.3 + f.index); stand(f, { lx: -0.14, rx: 0.14, px: 0.01 * s, lyaw: 0.24, ryaw: -0.24 }); breathe(f, t); f.root.updateMatrixWorld(true); _c.set(0.33, 1.045, -0.2); show(f, XB.PROP_R, _c); reach(f, true, 0.318, 1.2, -0.2, { raw: true, turn: handTurn(f, true, -0.5, 0.05, -0.85, -0.85, 0, 0.5, _hq), out: 0.9 }); curlHand(b, true, 1); b[B.UARM_L].rotation.set(0.03, 0, -0.13); b[B.FARM_L].rotation.set(0.2, 0, 0.05); relax(f, false, 0, 0.4); head(f, 0.2 * s, 0.02); },
  // abhaya: the open palm raised in reassurance, a lotus in the other hand
  bless(f, t) { const b = f.bones, s = Math.sin(t * 0.5); stand(f, { lx: -0.085, rx: 0.09, rz: -0.04, px: -0.006, drop: 0.008 }); breathe(f, t); f.root.updateMatrixWorld(true); reach(f, true, 0.225, 1.34 + 0.008 * s, -0.27, { raw: true, turn: handTurn(f, true, 0.05, 1, -0.05, 0, 0.05, -1, _hq), out: 0.55 }); relax(f, true, 0.9); reach(f, false, -0.21, 1.09, -0.22, { raw: true, turn: handTurn(f, false, 0.5, 0.2, -0.8, 0.8, 0.3, 0.2, _hq), out: 0.4 }); curlHand(b, false, 0.7); head(f, 0.12 * Math.sin(t * 0.27), -0.02, 0.05); },
  // a hand on a cow's neck
  pet(f, t, st) { const b = f.bones, s = Math.sin(t * 1.4), y = st.aux?.y ? st.aux.y / f.hs : f.child ? 1.2 / 1 : 1.18; stand(f, { rz: -0.06, lx: -0.09 }); rx(b[B.SPINE1], -0.06); breathe(f, t); armRest(f, t); f.root.updateMatrixWorld(true); reach(f, true, 0.12 + 0.09 * s, y, -0.46 * (f.child ? 0.82 : 1), { raw: true, turn: handTurn(f, true, -0.1, 0.15, -1, -0.1, -0.9, -0.3, _hq), out: 0.5 }); relax(f, true, 0.7); head(f, -0.15 + 0.06 * s, -0.12, 0.05); },
  // Shri Radha with a lotus held before the heart, upright and still, the head a little bowed: listening
  lotus(f, t, st) {
    const b = f.bones, s = Math.sin(t * 0.5 + 1), A = st.aux || {}; stand(f, { px: 0.003 * s, lx: -0.07, rx: 0.07, rz: -0.02, drop: 0.008 }); breathe(f, t, 1.1); f.root.updateMatrixWorld(true);
    if (A.watch) { const c = ((t % 12) + 12) % 12; /* her eyes on him for a while, then on the lotus */ regard(f, st, spot(f, A.watch[0], 0, 1.5, -2, _pal), _gz.set(-0.05, 1.12, -0.55), smooth(7.4, 8.9, c) * (1 - smooth(10.4, 11.8, c)), 0.5, 0.05); } else head(f, 0.02 * s, -0.09, 0.045); f.root.updateMatrixWorld(true);
    reach(f, false, -0.022, 1.215 + 0.004 * s, -0.262, { raw: true, turn: handTurn(f, false, 0.62, 0.5, -0.5, 0.45, 0, 0.9, _hq), out: 0.36 }); curlHand(b, false, 0.8);
    reach(f, true, 0.03, 1.115 + 0.004 * s, -0.255, { raw: true, turn: handTurn(f, true, -0.8, 0.12, -0.5, -0.1, 1, 0.25, _hq), out: 0.36 }); relax(f, true, 0.35);
    palm(f, false, _a2); _a2.y += 0.03; show(f, XB.PROP_L, _a2, _hq2.setFromEuler(_e.set(0.12, 0, 0.05)));
  },
};
const _gz = V(), _e = new THREE.Euler(), _hq2 = Q(), _a2 = V(), _b2 = V(), _k2 = V();
// After the pelvis has been turned, solve both legs again to the feet they had.
const _fl = V(), _fr = V(), _qf = Q(), _qg = Q();
function stand2(f) {
  const b = f.bones, h = b[B.HIPS], turned = _qf.copy(h.quaternion); h.quaternion.identity();
  for (const [right, out] of [[false, _fl], [true, _fr]]) {
    const iT = right ? B.THIGH_R : B.THIGH_L, iS = right ? B.SHIN_R : B.SHIN_L, iF = right ? B.FOOT_R : B.FOOT_L, r = f.rest;
    _qg.copy(b[iT].quaternion); out.copy(r[iT]).sub(r[B.HIPS]).add(h.position).add(_a.copy(r[iS]).sub(r[iT]).applyQuaternion(_qg)); _qg.multiply(b[iS].quaternion); out.add(_a.copy(r[iF]).sub(r[iS]).applyQuaternion(_qg)); _qg.multiply(b[iF].quaternion);
    // where the knee points now, and the sole's own turn
    const knee = _b.copy(r[iS]).sub(r[iT]).applyQuaternion(b[iT].quaternion).add(r[iT]).sub(r[B.HIPS]).add(h.position), hip = _c.copy(r[iT]).sub(r[B.HIPS]).add(h.position);
    const k = _k2.copy(knee).sub(_a.copy(hip).add(out).multiplyScalar(0.5)).clone(), sole = _qg.clone();
    h.quaternion.copy(turned); leg(f, right, out, k.lengthSq() > 1e-5 ? k : FWD);
    b[iF].quaternion.copy(_q1).multiply(sole); h.quaternion.identity();
  }
  h.quaternion.copy(turned);
}

// ---------------------------------------------------------------------------------------------------------------------
// Actor: one figure with a place, a route or a game, blended between what it does.
// ---------------------------------------------------------------------------------------------------------------------
const CARRY = {
  // walking with the water pots on the head, one hand steadying them
  headPot(f, t) { const b = f.bones; b[B.HEAD].updateWorldMatrix(true, false); f.rig.worldToLocal(b[B.HEAD].localToWorld(_c.set(0, 0.172, 0.022))); show(f, XB.UMB, _c); f.root.updateMatrixWorld(true); reach(f, true, _c.x + 0.125, _c.y + 0.09, _c.z - 0.03, { raw: true, turn: handTurn(f, true, -0.35, 0.9, 0, -1, 0, 0.05, _hq), out: 0.9 }); relax(f, true, 0.8); void t; },
  lathi(f, t, st) { const s = Math.cos(st.phase * TAU + 0.4), w = smooth(0.02, 0.3, st.v); f.root.updateMatrixWorld(true); _c.set(0.27, 0.945 + 0.03 * Math.max(0, s) * w, -0.12 - 0.17 * s * w); show(f, XB.PROP_R, _c, _hq2.setFromEuler(_e.set(-0.14 * s * w, 0, 0.03))); reach(f, true, 0.262, 1.12 + 0.03 * Math.max(0, s) * w, -0.14 - 0.15 * s * w, { raw: true, turn: handTurn(f, true, -0.5, 0.05, -0.85, -0.85, 0, 0.5, _hq), out: 0.6 }); curlHand(f.bones, true, 1); },
};
export class Actor {
  /** spec: { at: [x, y, z], yaw, act, aux, route: [[x, z], ...], loop, speed, carry, stops: { i: [act, seconds, yaw?] } } (scene space) */
  constructor(fig, spec, groundAt) {
    this.f = fig; this.spec = spec; this.ground = groundAt; this.st = { v: 0, phase: fig.index * 0.37, aux: spec.aux, lean: 0 };
    this.x = 0; this.y = 0; this.z = 0; this.yaw = spec.yaw || 0; this.act = spec.act || 'idle'; this.t0 = 0; this.blend = 1; this.i = 0; this.wait = 0; this.t = fig.index * 3.1; this.acc = 0; this.slow = 0; this.near = 99;
    if (spec.route) { this.path = buildPath(spec.route, spec.loop !== false, groundAt); this.s = (spec.start || 0) * this.path.len; this.dir = 1; this.placeOnPath(); this.act = 'walk'; } else this.place(...spec.at);
    this.snap = { q: Array.from({ length: XB.UMB }, () => new THREE.Quaternion()), h: V() };
    this.life = new Life(fig); this.eye = null;
    for (const k of [XB.UMB, XB.PROP_R, XB.PROP_L]) hide(fig, k);
    this.pose(0);
  }

  place(x, y, z) { this.x = x; this.y = y; this.z = z; this.f.root.position.set(x, y, z); this.f.root.rotation.y = this.yaw; }

  placeOnPath() {
    const P = this.path, p = P.at(this.s); this.x = p[0]; this.y = p[1]; this.z = p[2];
    // (P.at answers in one shared array: p is gone after the second question)
    const q = P.at(this.s + 0.25 * this.dir), want = yawTo(q[0] - this.x, q[2] - this.z); this.want = want;
  }

  setAct(act, aux) {
    if (act === this.act && aux === undefined) return;
    this.f.bones.slice(0, XB.UMB).forEach((b, i) => this.snap.q[i].copy(b.quaternion)); this.snap.h.copy(this.f.bones[B.HIPS].position);
    this.act = act; if (aux !== undefined) this.st.aux = aux; this.blend = 0;
    for (const k of [XB.UMB, XB.PROP_R, XB.PROP_L]) hide(this.f, k);
  }

  move(dt) {
    const P = this.path, sp = this.spec, st = this.st;
    if (this.wait > 0) {
      this.wait -= dt; st.v += (0 - st.v) * Math.min(1, dt * 5);
      if (this.stopYaw !== undefined && this.stopYaw !== null) this.yaw += angleDelta(this.yaw, this.stopYaw) * Math.min(1, dt * 3.5);
      if (this.wait <= 0) { this.stopYaw = null; this.setAct('walk'); }
      return;
    }
    const target = sp.speed || 0.95, nx = P.next(this.s, this.dir, sp.stops), dist = nx ? nx.d : 99, turn = Math.abs(angleDelta(this.yaw, this.want));
    // ease in, slow for sharp turns and before a stop; keep a step behind whoever is ahead
    const v = target * smooth(-0.02, target * 0.5 + 0.12, dist) * (1 - 0.65 * smooth(0.5, 1.6, turn)) * (this.hold ? 0 : 1);
    st.v += (Math.max(v, dist > 0.05 && !this.hold ? target * 0.12 : 0) - st.v) * Math.min(1, dt * 3.2);
    const ds = st.v * dt; this.s += ds * this.dir;
    st.phase += ds / strideOf(this.f, Math.max(0.05, st.v)).stride;
    if (nx && dist <= ds + 0.03 && nx.key !== this.last) { this.last = nx.key; const [act, secs, yaw, aux] = nx.stop; this.wait = secs; this.stopYaw = yaw ?? null; this.setAct(act, aux ?? sp.aux); }
    else if (nx && dist > 0.6) this.last = null;
    if (!P.loop && (this.s >= P.len || this.s <= 0)) { this.s = clamp(this.s, 0, P.len); this.dir *= -1; }
    this.placeOnPath();
    const d = angleDelta(this.yaw, this.want); this.yaw += d * Math.min(1, dt * (sp.speed > 1.6 ? 7 : 4.5)); st.lean = clamp(-Math.abs(d) * 0.02, -0.05, 0);
  }

  update(dt, t) {
    this.t += dt; this.st.clock = t;
    if (this.path) { this.move(dt); this.f.root.position.set(this.x, this.y, this.z); this.f.root.rotation.y = this.yaw; }
    this.blend = Math.min(1, this.blend + dt * 2.4);
    this.pose(t);
    this.life.update(dt, t, { act: this.act, eye: this.eye, near: this.near, greeting: this.greeting, focus: this.st.focus, taste: this.st.taste });
  }

  pose() {
    const f = this.f, st = this.st, t = this.t; st.focus = null; st.taste = 0; st.splash = 0; f.sit = 0; f.kl = f.kr = 0;
    reset(f); st.swing = this.swing;
    f.root.updateMatrixWorld(true);
    (ACTS[this.act] || ACTS.idle)(f, t, st);
    if (this.act === 'walk' && this.spec.carry) CARRY[this.spec.carry]?.(f, t, st);
    if (this.act === 'idle' && this.spec.carry) CARRY[this.spec.carry]?.(f, t, st);
    if (this.look && this.act !== 'flute') { const h = f.bones[B.HEAD]; ry(h, this.look); }
    if (this.blend < 1) {
      const k = this.blend * this.blend * (3 - 2 * this.blend), b = f.bones;
      for (let i = 0; i < XB.UMB; i++) { _q.copy(b[i].quaternion); b[i].quaternion.slerpQuaternions(this.snap.q[i], _q, k); }
      b[B.HIPS].position.lerpVectors(this.snap.h, _t.copy(b[B.HIPS].position), k);
    }
    // cloth: creases where joints bend, a trailing lean of loose cloth with speed, the breeze
    const u = f.u, b = f.bones; u.uBend.value.set(clamp01(Math.abs(b[B.FARM_L].quaternion.x) * 1.6), clamp01(Math.abs(b[B.FARM_R].quaternion.x) * 1.6), clamp01(f.kl * 0.7), clamp01(f.kr * 0.7)); u.uBendH.value = f.sit;
    u.uSway.value.set(t * 1.1, 0.0055 + Math.min(0.012, st.v * 0.004), 0, f.index * 1.7);
  }
}

/** A smoothed path through ground points [x, z], with its length, a lookup by distance and the stops along it. */
export function buildPath(pts, loop, groundAt) {
  const n = pts.length, out = [], N = loop ? n : n - 1, at = (i) => pts[loop ? ((i % n) + n) % n : clamp(i, 0, n - 1)], marks = [0];
  let len = 0, last = null;
  for (let i = 0; i < N; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), k = Math.max(3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.35));
    for (let j = 0; j < k; j++) {
      const t = j / k, p = [0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t));
      if (last) len += Math.hypot(p[0] - last[0], p[1] - last[1]);
      last = p; out.push([p[0], groundAt(p[0], p[1]), p[1], len]);
    }
    marks.push(len);
  }
  const e = at(loop ? 0 : n - 1); len += Math.hypot(e[0] - last[0], e[1] - last[1]); out.push([e[0], groundAt(e[0], e[1]), e[1], len]); marks[N] = len;
  const r = [0, 0, 0];
  return {
    len, loop, marks, points: out,
    at(s) {
      if (loop) s = ((s % len) + len) % len; else s = clamp(s, 0, len);
      let lo = 0, hi = out.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (out[m][3] <= s) lo = m; else hi = m; }
      const a = out[lo], b = out[hi], k = clamp01((s - a[3]) / Math.max(1e-6, b[3] - a[3])); r[0] = lerp(a[0], b[0], k); r[1] = lerp(a[1], b[1], k); r[2] = lerp(a[2], b[2], k); return r;
    },
    next(s, dir, stops) {
      if (!stops) return null; let best = null;
      const q = loop ? ((s % len) + len) % len : s;
      for (const k in stops) { let d = (marks[k] - q) * dir; if (loop && d < -0.4) d += len; if (d < -0.4) continue; if (!best || d < best.d) best = { d: Math.max(0, d), key: k, stop: stops[k] }; }
      return best;
    },
  };
}
