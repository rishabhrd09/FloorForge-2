// The playable avatar at the oars of a rowboat and at the wheel of a launch.
//
//   poseRowing(avatar, { dt, seat, hull, facing, leftHand, rightHand, leftAxis, rightAxis, sweep, drive, floor, lookYaw, lookPitch })
//   poseHelm(avatar,   { dt, seat, hull, leftHand, rightHand, wheel, steer, throttle, floor, lookYaw, lookPitch })
//
// Hand targets are WORLD points (THREE.Vector3): the middle of the oar handle or of the wheel rim, where the palm
// closes. `left` and `right` are the person's own hands: a rower who faces the stern holds the starboard oar in the
// left hand. Everything is a function of its inputs (no springs), so the pose is the same at any frame rate; whoever
// drives the oars drives the body. No allocation per call. Both return the shared REACH record: how far each palm
// ended from its target, metres.
import * as THREE from 'three';
import { REST, seatedHipsHeight } from '../bungalow-live/avatar.js';
import { aimBoneQuaternion } from '../bungalow-live/ik.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const num = (x, d = 0) => (Number.isFinite(x) ? x : d);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const v3 = () => new THREE.Vector3(), q4 = () => new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/** Palm-to-target distances of the last pose, metres, and the lean the torso took (radians, + forward). */
export const REACH = { left: 0, right: 0, lean: 0 };

// ---- limbs, without a single allocation ------------------------------------------------------------------------
const _r = v3(), _d = v3(), _p = v3(), _m = v3(), _e = v3(), _f = v3(), _qb = q4(), _qp = q4();
/** Two-bone reach: writes the middle joint and the end, returns how far the end falls short of the target. */
export function limbReach(root, target, pole, a, b, mid, end) {
  _d.subVectors(target, root); const raw = _d.length(), d = clamp(raw, Math.abs(a - b) + 0.004, (a + b) * 0.997);
  if (raw < 1e-5) _d.set(0, -1, 0); else _d.multiplyScalar(1 / raw);
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_p.lengthSq() < 1e-8) { _p.set(0, 0, 1).addScaledVector(_d, -_d.z); if (_p.lengthSq() < 1e-8) _p.set(1, 0, 0); } _p.normalize();
  const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), s = Math.sqrt(Math.max(0, 1 - c * c));
  mid.copy(root).addScaledVector(_d, c * a).addScaledVector(_p, s * a); end.copy(root).addScaledVector(_d, d);
  return Math.abs(raw - d);
}
/** Turns an arm (`fold` -1: the elbow points along the pole) or a leg (+1: the knee does) so its end lands on a world point. */
export function placeLimb(upper, lower, a, b, target, pole, fold) {
  upper.updateWorldMatrix(true, false); _r.setFromMatrixPosition(upper.matrixWorld);
  const miss = limbReach(_r, target, pole, a, b, _m, _e); _f.copy(pole).multiplyScalar(fold);
  _d.subVectors(_m, _r); aimBoneQuaternion(_d, _f, true, _qb); upper.parent.getWorldQuaternion(_qp).invert(); upper.quaternion.multiplyQuaternions(_qp, _qb); upper.updateWorldMatrix(false, false);
  _d.subVectors(_e, _m); aimBoneQuaternion(_d, _f, true, _qp); lower.quaternion.multiplyQuaternions(_qb.invert(), _qp); lower.updateWorldMatrix(false, false);
  return miss;
}
const _x = v3(), _y = v3(), _z = v3(), _b0 = new THREE.Matrix4(), _b1 = new THREE.Matrix4(), _want = q4(), _tw = q4(), _id = q4(), _ql = q4();
/** The world turn of a hand whose fingers run along `fingers` and whose palm faces `palm` (world directions). */
function handTurn(side, fingers, palm, out) {
  _x.copy(fingers).normalize(); _y.copy(palm).addScaledVector(_x, -palm.dot(_x)).normalize(); _z.crossVectors(_x, _y); _b1.makeBasis(_x, _y, _z);
  _x.set(0, -1, 0); _y.set(-side, 0, 0); _z.crossVectors(_x, _y); _b0.makeBasis(_x, _y, _z).transpose();
  return out.setFromRotationMatrix(_b1.multiply(_b0));
}
const _t = v3(), _pw = v3(), _s = v3();
/** Where the wrist has to be for the palm's grip socket to lie on `target`; the hand's world turn is left in _want. */
function wristFor(arm, target, fingers, palm, scale, out) {
  handTurn(arm.fingers.side, fingers, palm, _want); _t.copy(arm.socket.position).multiplyScalar(scale).applyQuaternion(_want); return out.subVectors(target, _t);
}
/** Palm on a world point: the grip socket (not the wrist) lands on it; half of the forearm's twist goes to the forearm. */
export function gripPoint(arm, target, fingers, palm, pole, scale) {
  wristFor(arm, target, fingers, palm, scale, _t);
  placeLimb(arm.shoulder, arm.elbow, REST.uArmLen * scale, REST.fArmLen * scale, _t, pole, -1);
  arm.elbow.getWorldQuaternion(_ql).invert().multiply(_want); _tw.set(0, _ql.y, 0, _ql.w);
  if (_tw.lengthSq() > 1e-8) { _tw.normalize(); if (_tw.w < 0) _tw.set(-_tw.x, -_tw.y, -_tw.z, -_tw.w); _tw.slerp(_id, 0.5); arm.elbow.quaternion.multiply(_tw); arm.elbow.updateWorldMatrix(false, false); arm.elbow.getWorldQuaternion(_ql).invert().multiply(_want); }
  arm.wrist.quaternion.copy(_ql); arm.wrist.updateWorldMatrix(false, true);
  return _s.setFromMatrixPosition(arm.socket.matrixWorld).distanceTo(target);
}

// ---- the seat --------------------------------------------------------------------------------------------------
const _hq = q4(), _gq = q4(), _turn = q4(), _o = v3();
const YAW_STERN = q4().setFromAxisAngle(UP, Math.PI);
/** Puts the avatar on a seat that rolls and pitches with the hull: `seat` world middle of the seat's top. */
function sit(av, seat, hull, facing, seatTop) {
  const g = av.group;
  if (hull?.isQuaternion) _hq.copy(hull); else if (hull?.isObject3D) hull.getWorldQuaternion(_hq); else g.getWorldQuaternion(_hq);
  _turn.copy(_hq); if (hull && facing === 'stern') _turn.multiply(YAW_STERN);
  if (seat) {
    _o.set(0, -seatTop, 0).applyQuaternion(_turn).add(seat);
    if (g.parent) { g.parent.updateWorldMatrix(true, false); g.parent.worldToLocal(_o); g.parent.getWorldQuaternion(_qp).invert(); g.quaternion.multiplyQuaternions(_qp, _turn); } else g.quaternion.copy(_turn);
    g.position.copy(_o);
  }
  g.updateMatrixWorld(true); g.getWorldQuaternion(_gq); return _gq;
}
const _foot = v3(), _kp = v3(), _fq = q4(), _sq = q4(), _ft = q4();
/** Both feet on the bottom boards ahead of the seat, soles tilted against the stretcher by `tilt` (radians, toes up). */
function braceFeet(av, scale, ahead, spread, floorY, tilt, stagger) {
  for (let i = 0; i < 2; i++) {
    const leg = i ? av.legR : av.legL, side = i ? 1 : -1, t = tilt * (i ? 1 : 0.92);
    // the heel is on the boards; the ankle rises over it as the sole tilts
    _foot.set(side * spread, floorY + REST.ankleY * Math.cos(t) + 0.055 * Math.sin(t), -ahead + (i ? stagger : -stagger)).multiplyScalar(scale).applyQuaternion(_gq); _foot.add(_o.setFromMatrixPosition(av.group.matrixWorld));
    _kp.set(side * 0.16, 1, -0.45).applyQuaternion(_gq).normalize();
    placeLimb(leg.hip, leg.knee, REST.thighLen * scale, REST.shinLen * scale, _foot, _kp, 1);
    _ft.setFromAxisAngle(_x.set(1, 0, 0), t); _fq.copy(_gq).multiply(_ft); _ft.setFromAxisAngle(UP, -side * 0.10); _fq.multiply(_ft);
    leg.knee.getWorldQuaternion(_sq).invert(); leg.ankle.quaternion.multiplyQuaternions(_sq, _fq); leg.ankle.updateWorldMatrix(false, false);
  }
}
/** Torso bent forward by `lean` in all, chest and shoulders sharing it, head kept level and looking where asked. */
function bend(av, lean, twist, roll, breath, lookYaw, lookPitch) {
  av.hips.rotation.set(-lean * 0.42, twist * 0.2, 0); av.spine.rotation.set(-lean * 0.26 + breath, twist * 0.3, roll * 0.4); av.spine1.rotation.set(-lean * 0.20 + breath, twist * 0.3, roll * 0.4); av.spine2.rotation.set(-lean * 0.12, twist * 0.2, roll * 0.2);
  // neck and head give back most of the lean, so the eyes stay on the horizon
  av.neck.rotation.set(clamp(lean * 0.40 + lookPitch * 0.4, -0.45, 0.5), clamp(lookYaw * 0.42 - twist * 0.5, -0.6, 0.6), -roll * 0.5);
  av.head.rotation.set(clamp(lean * 0.36 + lookPitch * 0.5, -0.45, 0.45), clamp(lookYaw * 0.52 - twist * 0.4, -0.75, 0.75), -roll * 0.35);
}
const _sh = v3(), _hv = v3();
/** Where along the body's own forward axis a world point lies, seen from between the shoulder joints. */
function ahead(av, p) { _sh.setFromMatrixPosition(av.armL.shoulder.matrixWorld).add(_hv.setFromMatrixPosition(av.armR.shoulder.matrixWorld)).multiplyScalar(0.5); return _hv.subVectors(p, _sh); }

/** Lean of the torso over one stroke. sweep -1 catch (arms and body reaching aft) .. +1 finish (handles at the ribs). */
export const strokeLean = (sweep) => { const s = clamp(num(sweep), -1, 1); return 0.40 * smooth(0.55, -1, s) - 0.20 * smooth(-0.1, 1, s); };

const _ax = v3(), _fw = v3(), _pl = v3(), _pole = v3(), _tl = v3(), _tr = v3(), _inv = q4(), _fwd = [v3(), v3()], _plm = [v3(), v3()], _wr = [v3(), v3()];
/**
 * Seated on the thwart with a hand on each oar.
 * @param {object} o
 * @param {number} [o.dt] seconds since the last call (blink, breath and gaze only)
 * @param {THREE.Vector3} [o.seat] world: middle of the thwart's top. Without it the avatar stays where the caller put it.
 * @param {THREE.Object3D|THREE.Quaternion} [o.hull] the boat (bow along its -Z, up along +Y): the rower rolls and pitches with it
 * @param {'stern'|'bow'} [o.facing] which way the rower sits; 'stern' (default) is how oars are pulled
 * @param {THREE.Vector3} o.leftHand world: middle of the handle in the rower's OWN left hand
 * @param {THREE.Vector3} o.rightHand
 * @param {THREE.Vector3} [o.leftAxis] world direction of that oar from the handle's end towards the oarlock (default: straight out to the side)
 * @param {THREE.Vector3} [o.rightAxis]
 * @param {number} [o.sweep] -1 catch .. +1 finish
 * @param {number} [o.drive] 0 recovery .. 1 blade loaded
 * @param {number} [o.floor] depth of the bottom boards below the thwart's top, metres
 */
export function poseRowing(avatar, { dt = 1 / 60, seat = null, hull = null, facing = 'stern', leftHand, rightHand, leftAxis = null, rightAxis = null, sweep = 0, drive = 0, floor = 0.36, lookYaw = 0, lookPitch = 0 } = {}) {
  const av = avatar, s = av.rig?.scale?.x || 1; dt = clamp(num(dt), 0, 0.1); sweep = clamp(num(sweep), -1, 1); drive = clamp(num(drive), 0, 1); floor = clamp(num(floor, 0.36), 0.1, 0.8);
  av.idleTime = (av.idleTime || 0) + dt; av._zeroJoints(); sit(av, seat, hull, facing, floor * s);
  // breath goes with the work: out on the pull, in on the way forward
  const breath = Math.sin(av.idleTime * 1.5) * 0.008 * (1 - drive);
  av.hips.position.set(0, seatedHipsHeight(floor), 0.03 - 0.015 * sweep);
  const reach = smooth(0.2, -1, sweep), pull = drive * smooth(-1, 0.4, sweep), back = smooth(0.1, 1, sweep);
  for (let i = 0; i < 2; i++) {
    const hand = i ? rightHand : leftHand, axis = i ? rightAxis : leftAxis, side = i ? 1 : -1, F = _fwd[i], P = _plm[i]; if (!hand) continue;
    // the hand lies over the handle, knuckles across it: fingers go over the far side and curl under, the palm faces down.
    // On the way back the wrist drops a little and feathers the blade; under load it is flat.
    if (axis) _ax.copy(axis).normalize(); else _ax.set(side, 0, 0).applyQuaternion(_gq);
    P.set(0, -1, 0).applyQuaternion(_gq); P.addScaledVector(_ax, -P.dot(_ax)).normalize(); F.crossVectors(_ax, P).multiplyScalar(side);
    const roll = 0.55 - 0.20 * (1 - drive) * smooth(1, 0.6, Math.abs(sweep)), c = Math.cos(roll), n = Math.sin(roll); _x.copy(F); F.multiplyScalar(c).addScaledVector(P, n); P.multiplyScalar(c).addScaledVector(_x, -n);
    wristFor(i ? av.armR : av.armL, hand, F, P, s, _wr[i]);
  }
  // the lean the stroke asks for, then as much more or less as the handles need: arms nearly straight at the catch, never a hand short
  let lean = strokeLean(sweep); const arms = (REST.uArmLen + REST.fArmLen) * s;
  for (let k = 0; k < 7; k++) {
    bend(av, lean, 0, 0, breath, lookYaw, lookPitch);
    // shoulders: forward and open at the catch, drawn back and down through the pull
    for (let i = 0; i < 2; i++) { const side = i ? 1 : -1; (i ? av.armR : av.armL).clavicle.rotation.set(0, side * (0.20 * reach - 0.12 * back), side * 0.03 * reach); }
    av.group.updateMatrixWorld(true); if (!leftHand || !rightHand) break;
    const l = Math.max(_sh.setFromMatrixPosition(av.armL.shoulder.matrixWorld).distanceTo(_wr[0]), _sh.setFromMatrixPosition(av.armR.shoulder.matrixWorld).distanceTo(_wr[1]));
    ahead(av, _tl.addVectors(leftHand, rightHand).multiplyScalar(0.5)); _hv.applyQuaternion(_inv.copy(_gq).invert());
    const over = Math.max(0, l - arms * 0.985), near = Math.max(0, 0.13 * s + _hv.z); if (k === 6 || (over < 5e-4 && near < 5e-4)) break;
    lean = clamp(lean + over * 2.1 - near * 1.7, -0.38, 0.82);
  }
  braceFeet(av, s, 0.66, 0.115, 0, 0.30 + 0.05 * pull, 0.012);
  const closed = 0.80 + 0.16 * drive; av.setGrip(closed, closed);
  REACH.left = REACH.right = 0; REACH.lean = lean;
  for (let i = 0; i < 2; i++) {
    const hand = i ? rightHand : leftHand, side = i ? 1 : -1; if (!hand) continue;
    // elbows hang down and a little out, and pass close by the ribs at the finish
    _pole.set(side * (0.42 - 0.12 * smooth(0, 1, sweep)), -0.62, 0.50 + 0.25 * smooth(-0.2, 1, sweep)).applyQuaternion(_gq).normalize();
    const arm = i ? av.armR : av.armL, F = _fwd[i], P = _plm[i], tip = 0.24 * (1 - drive) * smooth(1, 0.6, Math.abs(sweep)); let miss = gripPoint(arm, hand, F, P, _pole, s);
    // a fist can turn about the handle: bring it in line with the forearm, so the wrist stays nearly straight
    for (let k = 0; k < 2; k++) {
      _rad.setFromMatrixPosition(arm.wrist.matrixWorld).sub(_rim.setFromMatrixPosition(arm.elbow.matrixWorld)).normalize(); _ax.crossVectors(F, P).normalize();
      _ax.addScaledVector(_rad, -_rad.dot(_ax) * 0.45).normalize(); _rad.addScaledVector(_ax, -_rad.dot(_ax)).normalize(); P.addScaledVector(_ax, -P.dot(_ax)); P.addScaledVector(_rad, -P.dot(_rad)).normalize();
      F.copy(_rad).addScaledVector(P, -0.10 - tip).normalize(); P.addScaledVector(F, -P.dot(F)).normalize(); miss = gripPoint(arm, hand, F, P, _pole, s);
    }
    if (i) REACH.right = miss; else REACH.left = miss;
  }
  av._updateBlink?.(dt, lookYaw, lookPitch); return REACH;
}

// ---- the wheel -------------------------------------------------------------------------------------------------
const HOLD = 1.24, REGRIP = 0.34, SPAN = HOLD + REGRIP, APART = 0.2 * SPAN;   // (radians the rim carries a hand; the turn over which it lets go and takes hold again)
/**
 * Where a hand holds a turned wheel: it goes with the rim, and when it has been carried too far it lets go and takes
 * hold again further back, while the other hand keeps hold (the two never let go together). The left hand works
 * between nine and twelve o'clock, the right between twelve and three. A function of the angle alone.
 * Writes { angle, lift }: the hand's place on the rim relative to where it is with the wheel straight, and how far it is off the rim (0..1).
 */
export function wheelGrip(turn, right, out) {
  const at = right ? -APART : APART, u = (num(turn) + at + HOLD * 0.5) / SPAN, k = (u - Math.floor(u)) * SPAN;
  if (k < HOLD) { out.angle = k - HOLD * 0.5 - at; out.lift = 0; } else { const w = (k - HOLD) / REGRIP, e = w * w * (3 - 2 * w); out.angle = HOLD * (0.5 - e) - at; out.lift = Math.sin(w * Math.PI); }
  return out;
}
let _liftL = 0, _liftR = 0;
const _g = { angle: 0, lift: 0 }, _c = v3(), _n = v3(), _u = v3(), _rt = v3(), _rad = v3(), _rim = v3(), _tan = v3();
/**
 * Seated at the wheel of a launch.
 * @param {object} o `dt`, `seat`, `hull`, `floor`, `lookYaw`, `lookPitch` as for poseRowing; the driver faces the bow
 * @param {THREE.Vector3} [o.leftHand] world point on the rim for the left hand (needs `wheel` too for the way the hand wraps; without it a plain forward grip)
 * @param {THREE.Vector3} [o.rightHand] world point for the right hand; it may be a throttle lever: pass `rightGrip: 'lever'`
 * @param {{ center: THREE.Vector3, axis: THREE.Vector3, radius: number, angle?: number }} [o.wheel] world: hub, unit axis from the hub TOWARDS the driver, rim radius, turn (radians, + to the driver's left). Hands not given are placed on the rim by wheelGrip().
 * @param {number} [o.steer] -1..1, + to the left: the body leans into the turn and the eyes lead it
 * @param {number} [o.throttle] 0..1: the back presses into the seat as the boat gathers way
 */
export function poseHelm(avatar, { dt = 1 / 60, seat = null, hull = null, leftHand = null, rightHand = null, leftGrip = 'rim', rightGrip = 'rim', wheel = null, steer = 0, throttle = 0, floor = 0.44, lookYaw = null, lookPitch = 0 } = {}) {
  const av = avatar, s = av.rig?.scale?.x || 1; dt = clamp(num(dt), 0, 0.1); steer = clamp(num(steer), -1, 1); throttle = clamp(num(throttle), 0, 1); floor = clamp(num(floor, 0.44), 0.1, 0.9);
  av.idleTime = (av.idleTime || 0) + dt; av._zeroJoints(); sit(av, seat, hull, 'bow', floor * s);
  const look = lookYaw === null ? steer * 0.45 : num(lookYaw), breath = Math.sin(av.idleTime * 1.5) * 0.010;
  av.hips.position.set(0, seatedHipsHeight(floor), 0.02);
  let lean = -0.13 - 0.05 * throttle; const arms = (REST.uArmLen + REST.fArmLen) * s; REACH.left = REACH.right = 0;
  if (wheel) {
    _n.copy(wheel.axis).normalize(); _c.copy(wheel.center);
    _u.set(0, 1, 0).applyQuaternion(_gq); _u.addScaledVector(_n, -_u.dot(_n)).normalize(); _rt.crossVectors(_u, _n);       // (the wheel's own up and the driver's right in its plane)
  }
  for (let i = 0; i < 2; i++) {
    const T = i ? _tr : _tl, given = i ? rightHand : leftHand;
    if (given) T.copy(given); else if (wheel) {
      wheelGrip(wheel.angle || 0, i === 1, _g); const a = (i ? 0.42 : Math.PI - 0.42) + _g.angle;                           // (home: ten and two)
      T.copy(_c).addScaledVector(_rt, Math.cos(a) * wheel.radius * (1 + 0.10 * _g.lift)).addScaledVector(_u, Math.sin(a) * wheel.radius * (1 + 0.10 * _g.lift)).addScaledVector(_n, 0.045 * _g.lift); if (i) _liftR = _g.lift; else _liftL = _g.lift;
    }
    if (given || !wheel) { if (i) _liftR = 0; else _liftL = 0; }
  }
  const hasL = Boolean(leftHand || wheel), hasR = Boolean(rightHand || wheel);
  for (let k = 0; k < 4 && (hasL || hasR); k++) {
    bend(av, lean, 0, steer * 0.05, breath, look, lookPitch); av.group.updateMatrixWorld(true);
    let l = 0; if (hasL) l = _sh.setFromMatrixPosition(av.armL.shoulder.matrixWorld).distanceTo(_tl); if (hasR) l = Math.max(l, _sh.setFromMatrixPosition(av.armR.shoulder.matrixWorld).distanceTo(_tr));
    const over = l - 0.085 * s - arms * 0.955; if (over < 1e-3) break; lean = clamp(lean + over * 1.8, -0.25, 0.6);
  }
  REACH.lean = lean; bend(av, lean, 0, steer * 0.05, breath, look, lookPitch); av.group.updateMatrixWorld(true);
  braceFeet(av, s, 0.55, 0.12, 0, 0.16, 0.02);
  av.setGrip(hasL ? 0.88 - 0.6 * _liftL : 0.1, hasR ? 0.88 - 0.6 * _liftR : 0.1);
  for (let i = 0; i < 2; i++) {
    const arm = i ? av.armR : av.armL, side = i ? 1 : -1, T = i ? _tr : _tl, kind = i ? rightGrip : leftGrip; let miss = 0;
    if (i ? hasR : hasL) {
      _pole.set(side * 0.55, -0.72, 0.42).applyQuaternion(_gq).normalize();
      if (kind === 'rim' && wheel) {
        // the palm meets the rim from outside and behind, fingers go over it and away from the driver
        _rad.subVectors(T, _c); _rad.addScaledVector(_n, -_rad.dot(_n)).normalize(); _tan.crossVectors(_n, _rad);
        _fw.copy(_n).multiplyScalar(-1).addScaledVector(_rad, 0.12).addScaledVector(_tan, side * 0.22); _pl.copy(_rad).multiplyScalar(-1);
      } else if (kind === 'lever') { _fw.set(-side * 0.15, -0.35, -1).applyQuaternion(_gq); _pl.set(-side * 0.35, -1, 0).applyQuaternion(_gq); }
      else { _fw.set(-side * 0.1, 0.25, -1).applyQuaternion(_gq); _pl.set(-side * 0.9, -0.4, 0).applyQuaternion(_gq); }
      miss = gripPoint(arm, T, _fw, _pl, _pole, s);
    } else {
      // a free hand rests on the thigh
      const leg = i ? av.legR : av.legL; _r.setFromMatrixPosition(leg.hip.matrixWorld); _rim.setFromMatrixPosition(leg.knee.matrixWorld).sub(_r); _fw.copy(_rim).normalize(); _u.set(0, 1, 0).applyQuaternion(_gq); _pl.copy(_u).addScaledVector(_fw, -_u.dot(_fw)).normalize();
      _tan.copy(_r).addScaledVector(_rim, 0.62).addScaledVector(_pl, (REST.thighRadius + 0.012) * s); _pl.multiplyScalar(-1); _pole.set(side * 0.35, -0.5, 0.8).applyQuaternion(_gq).normalize();
      gripPoint(arm, _tan, _fw, _pl, _pole, s);
    }
    if (i) REACH.right = miss; else REACH.left = miss;
  }
  av._updateBlink?.(dt, look, lookPitch); return REACH;
}
