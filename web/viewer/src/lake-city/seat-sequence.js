// Sitting down on a Lake City bench and standing up again as one continuous movement, a hand on the armrest:
//
//   approach  the walker is steered (as if by the player) to the spot in front of the seat where the seated feet
//             will rest, going round the end of the bench if it starts behind it;
//   turn      it turns round on that spot, the foot planter stepping the feet round;
//   lower     the feet stay planted while the hips travel back and down onto the seat, the trunk leaning forward to
//             keep the weight over the feet and coming upright as the seat takes it; the hand on the armrest side
//             reaches back and settles on the armrest;
//   seated    sitting, that hand resting on the armrest, the feet where they were planted;
//   rise      the reverse: lean forward over the feet, push on the armrest, rise; the root ends where the walker
//             stands, so the walk carries on from there without a jump.
//
// A seat sits on the side of the bench nearer the player, next to that armrest. Bench geometry (bridges-props.js
// addBench): 1.76 m long, armrests at u = +-0.72 (bench right), 0.59-0.64 m high, v from -0.24 to 0.20 (forward).

import * as THREE from 'three';
import { REST } from '../bungalow-live/avatar.js';

export const LOWER_S = 1.2;
export const RISE_S = 1.3;
export const SLOT_U = 0.4;            // seat slot: this far along the bench from its middle, towards an armrest
export const ARM_BLEND_S = 0.3;        // the hand takes the armrest, and lets go of it, over at least this long
export const SEAT_RECLINE = 0.19;      // radians: settled back against a bench's backrest
export const SEAT_BACK = -0.07;        // and the hips this far along v, so that the back does rest on it (its face is at v = -0.18)
const SEAT_FEET = 0.47;                // the ankles this far ahead of the hips: thighs level over the front slat, shins near upright
const PALM_ABOVE = 0.02;              // the palm's grip socket above the surface it rests on
const PALM_BACK = 0.045;              // the palm's socket this far back from the armrest's front end
const MARGIN = 0.03;                  // clearance kept between the walker and the bench

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const BENCH_META = Object.freeze({ halfLen: 0.88, halfDepth: 0.28, armU: 0.72, armTop: 0.64, armV0: -0.24, armV1: 0.2 });

const fwdOf = (yaw, out = new THREE.Vector3()) => out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
const rightOf = (yaw, out = new THREE.Vector3()) => out.set(Math.cos(yaw), 0, -Math.sin(yaw));

// Where to sit on `seat` coming from `from`, and where to stand to sit there. Benches get a slot beside the nearer
// armrest (or the one `side` names: +1 the bench's right); other seats sit on their own position, and one with an
// `aroundSide` (a chair with a table at one elbow) is gone round on that side when it is come at from behind. `radius` is the
// walker's: the stand spot keeps it clear of the bench. Returns null for seats this cannot plan (no position).
export function planSeat(seat, from, { radius = 0.27, side: forceSide = 0 } = {}) {
  const sp = seat?.position || seat?.pos;
  if (!sp) return null;
  const yaw = seat.yaw || 0;
  const fwd = fwdOf(yaw), right = rightOf(yaw);
  const b = seat.bench || null;
  const seatV = b?.seatV ?? 0;
  const base = new THREE.Vector3(sp.x, sp.y, sp.z).addScaledVector(fwd, -seatV);
  let side = 0, slot, arm = null;
  if (b) {
    side = forceSide ? Math.sign(forceSide) : from ? (Math.sign(_t.subVectors(from, base).dot(right)) || 1) : 1;
    slot = base.clone().addScaledVector(right, side * SLOT_U).addScaledVector(fwd, SEAT_BACK);
    arm = {
      side,
      // where the palm rests: on the armrest's top near its front end, the fingers over the end (sitting back
      // against the backrest, that is where a hanging arm puts the hand; nearer the hip the elbow has to hitch up)
      contact: base.clone().addScaledVector(right, side * b.armU).addScaledVector(fwd, b.armV1 - PALM_BACK).add(_t.set(0, b.armTop, 0)),
      top: base.y + b.armTop,
      u: b.armU, v0: b.armV0, v1: b.armV1, cv: b.armV1 - PALM_BACK,
    };
  } else {
    slot = new THREE.Vector3(sp.x, sp.y, sp.z);
  }
  // where the feet go as the body comes down on a bench: in to it, one after the other (left, right)
  const feet = b ? [-1, 1].map((k) => { _t.copy(slot).addScaledVector(fwd, SEAT_FEET).addScaledVector(right, k * 0.105); return [_t.x, _t.z]; }) : null;
  // stand in front of it, clear of the bench (or the seat) for the walker
  const halfDepth = b?.halfDepth ?? 0.28;
  const standV = Math.max(seatV + 0.5, halfDepth + radius + MARGIN);
  const stand = base.clone().addScaledVector(fwd, standV);
  if (side) stand.addScaledVector(right, side * SLOT_U);
  // coming from behind or beside the seat: go round its end first (a bench's near end; a chair's open side)
  const waypoints = [];
  const around = b ? side : Math.sign(seat.aroundSide || 0);
  if (around && from) {
    const halfLen = b ? b.halfLen : (seat.halfWidth ?? 0.24);
    _t.subVectors(from, base);
    const v = _t.dot(fwd), u = _t.dot(right);
    const endU = around * (halfLen + radius + 0.3);
    if (v < halfDepth + radius) {
      if (Math.abs(u) < halfLen + radius) waypoints.push(base.clone().addScaledVector(right, endU).addScaledVector(fwd, clamp(v, -halfDepth, halfDepth)));
      waypoints.push(base.clone().addScaledVector(right, endU).addScaledVector(fwd, standV + 0.15));
    }
  }
  waypoints.push(stand.clone());
  const derived = { ...seat, position: slot, pos: slot, standPos: stand.clone(), slotSide: side };
  return { seat: derived, yaw, slot, stand, feet, arm, waypoints, seatTop: seat.seatTop ?? seat.seatH ?? 0.47 };
}

// Progress curves. Sitting: hips back over the first 85 %, the seated pose blending in, the trunk leaning forward
// (peaking mid-way) and the hand reaching back for the armrest. Rising: lean forward first, then rise and step the
// hips over the feet while the trunk comes upright; the hand pushes until the hips are well up.
export function lowerCurves(t) {
  t = clamp(t, 0, 1);
  return {
    move: smoothstep(0.05, 0.85, t),
    blend: smoothstep(0, 0.92, t),
    lean: 0.5 * Math.sin(Math.PI * smoothstep(0, 1, t)),
    arm: smoothstep(0.15, 0.6, t),
    recline: smoothstep(0.7, 1, t),
  };
}
export function riseCurves(t) {
  t = clamp(t, 0, 1);
  return {
    move: smoothstep(0.2, 0.95, t),
    blend: 1 - smoothstep(0.25, 1, t),
    lean: 0.55 * (smoothstep(0, 0.3, t) - smoothstep(0.45, 0.95, t)),
    // the hand pushes off the armrest as the weight comes forward and lets go as the hips leave the seat
    arm: 1 - smoothstep(0.14, 0.32, t),
    recline: 1 - smoothstep(0, 0.22, t),
  };
}

// Lean the trunk forward from the hips (radians), the neck taking back most of it so the gaze stays level.
export function applyTrunkLean(avatar, lean) {
  if (Math.abs(lean) < 1e-4) return;
  avatar.hips.rotation.x -= lean * 0.5;
  avatar.spine.rotation.x -= lean * 0.28;
  avatar.spine1.rotation.x -= lean * 0.17;
  avatar.neck.rotation.x += lean * 0.55;
  avatar.group.updateMatrixWorld(true);
}

const _t = new THREE.Vector3();
const _s = new THREE.Vector3();
const _w = new THREE.Vector3();
const _f = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qc = new THREE.Quaternion();
const _gq = new THREE.Quaternion();
const _sh = new THREE.Vector3();
const _d = new THREE.Vector3();
const _pp = new THREE.Vector3();
const _gqi = new THREE.Quaternion();
const FINGERS_LOCAL = [new THREE.Vector3(-0.12, -0.1, -1).normalize(), new THREE.Vector3(0.12, -0.1, -1).normalize()];
const PALM_DOWN = new THREE.Vector3(0, -1, 0);
// elbow directions in the avatar's frame (x out on the hand's side, +z back): resting, and leaning over the hand
const POLE_REST = [0.15, -0.7, 0.7];
const POLE_LEAN = [0.6, -0.1, 0.8];

// Rest the palm of the `side` (+1 right, -1 left) hand on `contact` (world), fingers forward along the armrest and
// palm down, by `weight` (0 leaves the arm as posed). The wrist target is corrected twice from where the palm
// actually lands, so the contact holds whatever the hand's proportions.
export function reachArmrest(avatar, side, contact, weight, otherGrip = 0) {
  if (!contact || weight <= 0.001) return;
  weight = weight >= 1 ? 1 : weight * weight * (3 - 2 * weight);   // eases on and off the armrest
  const arm = side > 0 ? avatar.armR : avatar.armL;
  const s = avatar.rig?.scale?.x || 1;
  const lenA = REST.uArmLen * s, lenB = REST.fArmLen * s;
  const maxReach = (lenA + lenB) * 0.985;
  avatar.group.updateMatrixWorld(true);
  avatar.group.getWorldQuaternion(_gq);
  const fingers = FINGERS_LOCAL[side > 0 ? 1 : 0];
  _f.copy(fingers).applyQuaternion(_gq);
  // where the elbow goes: back and down beside the body while the hand rests ahead of the shoulder (sitting), back
  // and out once the shoulder has come forward over the hand (leaning to sit or to stand), so the bend never lines
  // up with the reach
  arm.shoulder.getWorldPosition(_sh);
  _t.subVectors(contact, _sh).applyQuaternion(_gqi.copy(_gq).invert());
  const k = smoothstep(-0.06 * s, 0.06 * s, -_t.z);
  _pole.set(side * (POLE_LEAN[0] + (POLE_REST[0] - POLE_LEAN[0]) * k), POLE_LEAN[1] + (POLE_REST[1] - POLE_LEAN[1]) * k,
    POLE_LEAN[2] + (POLE_REST[2] - POLE_LEAN[2]) * k).applyQuaternion(_gq).normalize();
  const q0 = _qa.copy(arm.shoulder.quaternion), q1 = _qb.copy(arm.elbow.quaternion), q2 = _qc.copy(arm.wrist.quaternion);
  _s.copy(contact); _s.y += PALM_ABOVE * s;                      // where the palm's socket should be
  _w.copy(_s).addScaledVector(_f, -0.07 * s); _w.y += 0.015 * s;   // first guess at the wrist
  // never ask the arm to reach past its length (the solution flips as it straightens): an armrest just out of
  // reach gets the hand as near as the arm goes
  const clampReach = () => {
    _d.subVectors(_w, _sh);
    const L = _d.length();
    if (L > maxReach) _w.copy(_sh).addScaledVector(_d, maxReach / L);
  };
  clampReach();
  const solve = (w) => {
    // the pole square to the shoulder-to-hand line: the same bend plane, but it can never line up with the upper
    // arm (as the trunk leans forward over the armrest it otherwise does, and the arm's twist flips half a turn)
    _d.subVectors(_w, _sh).normalize();
    _pp.copy(_pole).addScaledVector(_d, -_pole.dot(_d));
    if (_pp.lengthSq() > 1e-6) _pp.normalize(); else _pp.copy(_pole);
    avatar.applyTwoBoneIKWorld(arm.shoulder, arm.elbow, lenA, lenB, _w, _pp, w);
    if (w >= 0.999) arm.wrist.rotation.set(0, 0, 0);   // a partial solve blends from the wrist the pose had
    avatar.aimHand(arm, fingers, PALM_DOWN, w);
    arm.wrist.updateMatrixWorld(true);
  };
  for (let i = 0; i < 2; i++) {
    solve(1);
    arm.socket.getWorldPosition(_t);
    _w.add(_t.subVectors(_s, _t));
    clampReach();
  }
  if (weight < 0.999) {
    arm.shoulder.quaternion.copy(q0); arm.elbow.quaternion.copy(q1); arm.wrist.quaternion.copy(q2);
    avatar.group.updateMatrixWorld(true);
  }
  solve(weight);
  const g = 0.12 * weight + otherGrip * (1 - weight);
  if (side > 0) avatar.setGrip(otherGrip, g); else avatar.setGrip(g, otherGrip);
}

// The hands on the thighs, after the feet have been planted: the seated pose lays them there for level thighs, and when the
// planter brings the feet down to lower ground the thighs slope and the hands were left hanging in the air above them.
export function settleHands(avatar, weight = 1) {
  if (!(weight > 0.001)) return;
  avatar.group.updateMatrixWorld(true); avatar.group.getWorldQuaternion(_gq); _gqi.copy(_gq).invert();
  const s = avatar.rig?.scale?.x || 1;
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1, arm = i ? avatar.armR : avatar.armL, leg = i ? avatar.legR : avatar.legL;
    leg.hip.getWorldPosition(_s); leg.knee.getWorldPosition(_w); _d.subVectors(_w, _s).normalize();     // along the thigh
    _pp.set(0, 1, 0).addScaledVector(_d, -_d.y).normalize();                                             // its upper side
    _t.copy(_s).addScaledVector(_d, REST.thighLen * s * 0.46).addScaledVector(_pp, (REST.thighRadius + 0.03) * s);
    _f.set(side * 0.014, 0, 0).applyQuaternion(_gq); _t.add(_f);
    _pole.set(side * 0.34, -0.45, 0.85).applyQuaternion(_gq).normalize();
    avatar.applyTwoBoneIKWorld(arm.shoulder, arm.elbow, REST.uArmLen * s, REST.fArmLen * s, _t, _pole, weight);
    if (weight >= 0.999) arm.wrist.rotation.set(0, 0, 0);
    _d.applyQuaternion(_gqi); _d.x -= side * 0.2; _pp.applyQuaternion(_gqi).negate();
    avatar.aimHand(arm, _d, _pp, weight);
  }
}

// How much of the hand can stay on the armrest from where the shoulder is: all of it within reach, none once the
// arm would have to be straight (the body has risen past it, or has not come down to it yet). Measured to where
// the wrist goes for that palm, against the arm's length.
export function armrestReach(avatar, side, contact) {
  const arm = side > 0 ? avatar.armR : avatar.armL;
  const s = avatar.rig?.scale?.x || 1;
  const len = (REST.uArmLen + REST.fArmLen) * s;
  avatar.group.getWorldQuaternion(_gq);
  _f.copy(FINGERS_LOCAL[side > 0 ? 1 : 0]).applyQuaternion(_gq);
  _w.copy(contact).addScaledVector(_f, -0.07 * s);
  _w.y += (PALM_ABOVE + 0.015) * s;
  arm.shoulder.getWorldPosition(_t);
  return 1 - smoothstep(0.88 * len, 0.96 * len, _t.distanceTo(_w));
}

// Move the armrest hand's weight towards `target`, no faster than ARM_BLEND_S allows (reach can come and go in a
// few frames as the shoulder sweeps past; the hand cannot).
export function stepArmWeight(current, target, dt) {
  const k = dt / ARM_BLEND_S;
  return current + clamp(target - current, -k, k);
}

// How the palm sits on the armrest: its height above the top (cm) and whether it is over the armrest.
export function armrestContact(avatar, arm, yaw) {
  if (!arm) return null;
  const a = arm.side > 0 ? avatar.armR : avatar.armL;
  a.socket.getWorldPosition(_t);
  const fwd = fwdOf(yaw, _f), right = rightOf(yaw, _pole);
  _s.subVectors(_t, arm.contact);
  const du = _s.dot(right), dv = _s.dot(fwd);
  const over = Math.abs(du) <= 0.05 && dv + arm.cv >= arm.v0 - 0.02 && dv + arm.cv <= arm.v1 + 0.04;
  return { gapCm: +((_t.y - arm.top - PALM_ABOVE) * 100).toFixed(2), over, du: +du.toFixed(3), dv: +dv.toFixed(3) };
}

export const _internals = { fwdOf, rightOf, wrapAngle, PALM_ABOVE };
