// Lake City foot planting for the hero avatar. Runs after RealisticAvatar.updateLocomotion (which Lake City calls
// without a walker, so the avatar's own terrain foot IK stays off and the shared BP2 avatar code is untouched) and
// replaces the leg pose with world-space contacts:
//
// - Walking and running: a foot plants where it lands and holds that world position and yaw for the whole stance
//   while the body moves over it. The sole rolls heel -> flat -> toe: the heel is the pivot while the toe is up, the
//   toe tip while the heel rises, so neither slides and neither sinks into the ground. Late in each swing the foot
//   is steered onto the ground ahead of the body (half a stance's travel ahead of where the body will be), slowing
//   to rest as it arrives, so the planted foot starts exactly where the swing ended. At toe-off it hands back to the
//   gait animation through a critically damped blend that keeps its speed.
// - Standing, stopping and turning in place: a small stepping planner. Each planted foot stays put until the body
//   has moved or turned far enough from it, then takes a short lifted step to where the body wants it (one foot at
//   a time, the pelvis shifting over the standing foot). A stop lands the swinging foot beside the body; a 90 deg
//   turn takes a few steps, led by the feet.
// - Reach: the pelvis lowers just enough for the feet on (or reaching for) the ground to stay within reach; a planted
//   foot the body has left out of reach (stepping up a kerb) lifts and steps rather than hanging.
// - Support: a foot rests on the ground under its heel, ankle, ball and toe tip, not on a plane through the ground
//   at the ankle: on a lip, a kerb edge or a slope change it tilts onto the surface rather than sinking into it.
// - Footing: a stride that would land a foot across an edge (a kerb, a stair nosing, a lip) lands it a few
//   centimetres longer or shorter (or, failing that, a little to the side), so the whole sole is on one surface.
// - Holding (sitting down, sitting, standing up): the feet stay exactly where they are planted while the body
//   lowers onto a seat or rises from it, the legs folding to reach them; nothing steps. The seat carries the
//   weight, so the feet never pull the pelvis down to them (a foot just out of reach rolls onto its toes).
// - Another body (an avatar switch) can take over the feet where they are: rebind() keeps every contact.
//
// Every target moves continuously in position and speed: a landing, a toe-off, a stop, a start, a jump all hand
// over from the pose and velocity the foot has.
//
// Exposes per-foot contact state (avatar.footContacts) for the realism telemetry, the ground under each foot
// (avatar.footGroundL / footGroundR) as the avatar's own IK did, and this frame's touch-downs (events) for foley.
import * as THREE from 'three';
import { REST } from '../bungalow-live/avatar.js';
import { raycastGroundBVH } from '../bungalow-live/ik.js';

// Sole contact points relative to the ankle joint, in the foot frame (forward = -Z): the realism telemetry measures
// the same points.
export const FOOT_HEEL_Z = 0.065;
export const FOOT_BALL_Z = -0.13;
export const FOOT_TOE_Z = -0.205;
// Where the support is sampled: forward distances from the ankle (m) of the heel end, the ankle, the ball, the toe tip.
const SUPPORT_U = [-FOOT_HEEL_Z, 0, -FOOT_BALL_Z, -FOOT_TOE_Z];
const SUPPORT_MAX_SLOPE = 0.45;    // a foot resting across a step tilts at most this much (rad), then stands clear
const EVEN_TOL = 0.012;            // footing: ground under the sole within this of one plane (m) counts as one surface
const OVERHANG = 0.025;            // a sole end this far above its ground (m) overhangs: the foot rolls short of it
const LOOK_AHEAD = [0.05, 0.1, 0.15];  // a swinging foot looks this far ahead (s) along its path for a rise to clear
const LIFT_RATE = 2.4;             // ... and lifts for one at most this fast (m/s); ground under it now lifts at once
const FOOTING_REARM = 6;           // footing: frames between searches for a landing that has found none
// footing: strike-spot shifts tried, [along the travel, to the right] (m), nearest first: a stride shortens further
// than it lengthens (before a kerb down, a foot stays on the kerb rather than reaching past the edge)
const FOOTING_SHIFTS = (() => {
  const out = [];
  for (let i = 1; i <= 8; i++) {
    const d = 0.03 * i;
    if (d <= 0.151) out.push([d, 0]);
    out.push([-d, 0]);
  }
  for (const l of [0.05, 0.09]) for (const d of [0, 0.06, -0.06]) out.push([d, l], [d, -l]);
  return out;
})();

const TWO_PI = Math.PI * 2;
const WALK_SPEED_BLEND = 0.08;     // avatar.speedBlend above which the gait drives contacts (the telemetry's rule)
const PLANT_COS_WALK = 0.0;        // stance while cos(phase) < this: heel strike at the stride's forward extreme
const PLANT_COS_RUN = -0.55;       // running has a real flight phase (~31.5% stance duty factor vs 50% walking)
const STRIKE_AHEAD_WALK = 0.43;    // strike this fraction of a stance's travel ahead of the body
const STRIKE_AHEAD_RUN = 0.32;     // runners land close under the COM (midfoot strike, zero braking squat)
const STRIKE_PITCH_WALK = 0.22;    // toe up at heel strike (rad)
const STRIKE_PITCH_RUN = 0.06;     // runners land nearly flat on the midfoot
const HEEL_RISE_WALK = 0.44;       // heel up at toe-off (rad), pivoting on the toe tip
const HEEL_RISE_RUN = 0.65;
const LAND_FROM = 0.56;            // swing progress where the foot starts steering onto its landing spot
const LAND_FROM_RUN = 0.66;        // let athletic heel-kick & knee-drive finish before active paw-back landing
const ANTICIPATE_FROM = 0.28;      // ... and where the pelvis starts settling for a lower step ahead
const PITCH_RATE = 14;             // planted roll changes at most this fast (rad/s): normal gait never reaches it
const BLEND_OMEGA = 18;            // stiffness (1/s) of the critically damped hand-back to the animation
const SETTLE_OMEGA = 40;           // ... and of a heel settling onto the ground after touching down a little high
const STEP_TRIGGER = 0.11;         // standing: a planted foot further than this (m) from where the body wants it steps
const STEP_TRIGGER_YAW = 0.42;     // standing: ... or turned further than this (rad)
const STEP_LIFT = 0.065;           // standing step apex above the ground (m)
const STANCE_HALF_WIDTH = 0.102;   // standing: ankles this far either side of the body centre line (m)
const TOE_OUT = 0.07;              // standing: feet turned out a little (rad)
const REACH_SLACK = 0.996;         // keep targets within this fraction of the full leg length
const MAX_DROP = 0.22;             // never lower the pelvis further than this for reach (m): a step down a stair or a kerb
const DROP_RATE = 0.9;             // ... nor faster than this (m/s)

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _out = new THREE.Vector3();
const _sup = { ground: 0, slope: 0, ankleY: 0, c: 0, m: 0, heelZ: FOOT_HEEL_Z, toeZ: FOOT_TOE_Z, g: [0, 0, 0, 0] };
const _piv = { heelZ: FOOT_HEEL_Z, toeZ: FOOT_TOE_Z };
const _q = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _pole = new THREE.Vector3();
const _side = new THREE.Vector3();
const _hip = new THREE.Vector3();
const _r = new THREE.Vector3();
const _ftFwd = new THREE.Vector3();
const _ftRight = new THREE.Vector3();
const _he = { p: 0, v: 0 };

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mod2pi = (a) => ((a % TWO_PI) + TWO_PI) % TWO_PI;
const decay = (hl, dt) => Math.pow(0.5, dt / Math.max(1e-4, hl));
const approach = (x, target, maxStep) => x + clamp(target - x, -maxStep, maxStep);

// One step of a cubic Hermite from (p, v) to rest at pe, `tau` seconds away; re-planned every frame.
function hermiteStep(p, v, pe, tau, dt) {
  if (!(tau > dt + 1e-6)) { _he.p = pe; _he.v = 0; return _he; }
  const s = dt / tau, s2 = s * s, s3 = s2 * s;
  const vt = v * tau;
  _he.p = (2 * s3 - 3 * s2 + 1) * p + (s3 - 2 * s2 + s) * vt + (-2 * s3 + 3 * s2) * pe;
  _he.v = ((6 * s2 - 6 * s) * p + (3 * s2 - 4 * s + 1) * vt + (-6 * s2 + 6 * s) * pe) / tau;
  return _he;
}

// Critically damped spring towards zero: exact step of offset o with rate ov.
function springStep(o, ov, omega, dt) {
  const j = ov + omega * o;
  const e = Math.exp(-omega * dt);
  _he.p = (o + j * dt) * e;
  _he.v = (ov - omega * j * dt) * e;
  return _he;
}

function makeFoot(index, side, leg) {
  return {
    index, side, leg,
    mode: 'free',                 // 'plant' | 'swing' | 'step' | 'free' (the animation, plus any blend offset)
    // planted flat foot: ankle position, yaw, ground pitch along the foot; current roll (+ toe up, - heel up)
    ax: 0, ay: 0, az: 0, yaw: 0, slope: 0, ground: 0, pitch: 0, p0: 0,
    gHeel: 0, gMid: 0, gBall: 0, gToe: 0,  // ground under the planted heel end, ankle, ball and toe tip
    heelZ: FOOT_HEEL_Z, toeZ: FOOT_TOE_Z,  // what the planted foot rolls on (see _support)
    sy: 0, svy: 0,                // a touch-down a little high settling onto the ground, and its rate
    lifted: false,                // a planted foot the body left out of reach: it steps rather than hangs
    // target this frame, and its velocity
    tx: 0, ty: 0, tz: 0, tYaw: 0, tPitch: 0, tvx: 0, tvy: 0, tvz: 0, valid: false,
    // blend back to the animation: offsets and their rates
    ox: 0, oy: 0, oz: 0, oYaw: 0, oPitch: 0, ovx: 0, ovy: 0, ovz: 0, ovYaw: 0, ovPitch: 0,
    // late-swing landing: strike spot, the ankle height it lands at, frames it is late, held up by the ground
    landing: false, lx: 0, lz: 0, landY: 0, late: 0, pinned: false,
    shF: 0, shR: 0, footingWait: 0, // footing: this landing's strike-spot shift (along the travel, to the right)
    // standing step: base (without lift) state, progress
    stepT: 0, stepDur: 0.3, bx: 0, by: 0, bz: 0, bvx: 0, bvy: 0, bvz: 0, fYaw: 0, fPitch: 0,
    // animated pose this frame and its velocity
    anim: { p: new THREE.Vector3(), yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0 },
    prev: new THREE.Vector3(), hasPrev: false,
  };
}

export class FootPlanter {
  constructor(avatar) {
    this.avatar = avatar;
    this.feet = [makeFoot(0, -1, avatar.legL), makeFoot(1, 1, avatar.legR)];
    this.pelvisDrop = 0;
    this.weightShift = 0;
    this.enabled = true;
    // touch-downs this frame: { foot, kind: 'strike' (walking/running) | 'step' (standing step), x, z }
    this.events = [];
    this.phaseFlips = 0;
    this._prevPhase = null;
    this._lastStanceTravel = 0.6;
    this._want = [new THREE.Vector3(), new THREE.Vector3()];
    this._wantYaw = [0, 0];
    avatar.footContacts = this.feet.map(() => ({ planted: false, mode: 'free' }));
  }

  // Teleports, seat and vehicle exits: forget every contact; the next frame plants the feet where they stand.
  reset() {
    for (const f of this.feet) {
      f.mode = 'free';
      this._clearOffsets(f);
      f.pitch = 0; f.landing = false; f.hasPrev = false; f.valid = false;
    }
    this.pelvisDrop = 0;
    this.weightShift = 0;
    this._prevPhase = null;
    this._syncContacts();
  }

  _scale() { return this.avatar.rig?.scale?.x || 1; }

  _groundAt(walker, x, yRef, z, up = 0.45, down = 0.6) {
    const hit = raycastGroundBVH(walker, x, yRef, z, up, down);
    return hit ? hit.y : null;
  }

  // Ground pitch along a foot direction (+ = toe uphill), from two probes at heel and toe.
  // The surface a flat foot rests on at (x, z) facing yaw. The ground is sampled under the heel end, the ankle, the
  // ball and the toe tip; the sole lies along the edge of their upper hull under the ankle (where the weight is), so
  // on a lip under the toe the foot rests on heel and toe rather than sinking its toe in, and on a uniform slope it
  // lies along the slope. Tilt is limited to SUPPORT_MAX_SLOPE, and a foot limited that way is raised clear.
  // The foot rolls on its heel end and toe tip (heel strike, push-off), unless one overhangs a drop: then on the
  // rearmost / foremost sample that bears on the line (a foot at a kerb edge rolls over the edge, not about a toe
  // tip in the air). The foot is rigid, so a sole end only a little above its ground stays the pivot (rolling about
  // the ball would dip the toe tip into the ground).
  // Fills out { ground (under the ankle), slope (toe up +), ankleY (the flat foot's ankle height), c, m (the line
  // y = c + m u), heelZ, toeZ (the roll pivots, foot-local z), g (the four grounds) }.
  _support(walker, x, yRef, z, yaw, out) {
    const s = this._scale();
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const gm = this._groundAt(walker, x, yRef, z);
    const g0 = gm === null ? yRef : gm;
    const g = out.g;
    for (let i = 0; i < 4; i++) {
      if (SUPPORT_U[i] === 0) { g[i] = g0; continue; }
      const u = SUPPORT_U[i] * s;
      const gi = this._groundAt(walker, x + fx * u, g0, z + fz * u, 0.25, 0.35);
      g[i] = gi === null ? g0 : gi;
    }
    // the lowest line through a sample behind (or at) the ankle and one in front (or at) it that clears all four
    let bestC = Infinity, bestM = 0;
    for (let i = 0; i < 2; i++) {
      for (let j = 1; j < 4; j++) {
        if (i === j) continue;
        const ui = SUPPORT_U[i] * s, uj = SUPPORT_U[j] * s;
        const m = (g[j] - g[i]) / (uj - ui);
        const c = g[i] - m * ui;
        let clears = true;
        for (let k = 0; k < 4; k++) if (g[k] > c + m * SUPPORT_U[k] * s + 1e-6) { clears = false; break; }
        if (!clears) continue;
        if (c < bestC - 1e-6 || (Math.abs(c - bestC) <= 1e-6 && Math.abs(m) < Math.abs(bestM))) { bestC = c; bestM = m; }
      }
    }
    if (!Number.isFinite(bestC)) { bestC = g0; bestM = 0; }
    const mMax = Math.tan(SUPPORT_MAX_SLOPE);
    if (Math.abs(bestM) > mMax) {
      bestM = clamp(bestM, -mMax, mMax);
      bestC = -Infinity;
      for (let k = 0; k < 4; k++) bestC = Math.max(bestC, g[k] - bestM * SUPPORT_U[k] * s);
    }
    const slope = Math.atan(bestM);
    out.ground = g0;
    out.slope = slope;
    out.c = bestC;
    out.m = bestM;
    let back = 3, front = 0;
    for (let k = 0; k < 4; k++) {
      if (g[k] - (bestC + bestM * SUPPORT_U[k] * s) < -0.003 * s) continue;
      back = Math.min(back, k);
      front = Math.max(front, k);
    }
    if (back > front) { back = 0; front = 3; }
    if (g[0] - (bestC + bestM * SUPPORT_U[0] * s) > -OVERHANG * s) back = 0;
    if (g[3] - (bestC + bestM * SUPPORT_U[3] * s) > -OVERHANG * s) front = 3;
    out.heelZ = -SUPPORT_U[back];
    out.toeZ = -SUPPORT_U[front];
    // the sole line y = c + m u passes h / cos(slope) below the ankle of a foot tilted by slope
    out.ankleY = bestC + REST.ankleY * s / Math.cos(slope);
    return out;
  }

  // Whether the ground under a support is one surface: every sample within EVEN_TOL of the sole line.
  _even(sup) {
    const s = this._scale();
    for (let k = 0; k < 4; k++) if (Math.abs(sup.g[k] - (sup.c + sup.m * SUPPORT_U[k] * s)) > EVEN_TOL * s) return false;
    return true;
  }

  // Whether an ankle at (x, y, z) is within reach of a hip at (hx, hy, hz) with the pelvis lowered by no more than
  // most of MAX_DROP.
  _reachable(x, y, z, hx, hy, hz) {
    const s = this._scale();
    const reach = (REST.thighLen + REST.shinLen) * s * REACH_SLACK;
    const dx = x - hx, dz = z - hz;
    const h2 = reach * reach - dx * dx - dz * dz;
    return h2 > 0 && hy - y - Math.sqrt(h2) <= MAX_DROP * s * 0.95;
  }

  // The nearest shift of the strike spot (x, z) (along the travel, else a little to the side) that puts the whole
  // sole on one surface within reach of where the hip will be (hx, hy, hz) at heel strike: sets f.shF / f.shR and
  // returns true, or returns false.
  _findFooting(f, walker, yRef, x, z, dirX, dirZ, yaw, hx, hy, hz) {
    const s = this._scale();
    const rx = -dirZ, rz = dirX;
    for (const [d, l] of FOOTING_SHIFTS) {
      const cx = x + (dirX * d + rx * l) * s, cz = z + (dirZ * d + rz * l) * s;
      const sup = this._support(walker, cx, yRef, cz, yaw, _sup);
      if (this._even(sup) && this._reachable(cx, sup.ankleY, cz, hx, hy, hz)) { f.shF = d * s; f.shR = l * s; return true; }
    }
    return false;
  }

  // Raises a moving target until its heel and toe are above the ground under each of them (on a slope or over a
  // kerb that ground is not level with the ground under the ankle). Returns how far it was raised (0 if not).
  _clearSole(f, walker, yRef, clearance = 0) {
    const s = this._scale();
    _e.set(f.tPitch, f.tYaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    let need = 0;
    for (let i = 0; i < 2; i++) {
      _w.set(0, -REST.ankleY * s, (i ? FOOT_TOE_Z : FOOT_HEEL_Z) * s).applyQuaternion(_q);
      const g = this._groundAt(walker, f.tx + _w.x, yRef, f.tz + _w.z, 0.3, 0.45);
      if (g !== null) need = Math.max(need, g + clearance - (f.ty + _w.y));
    }
    if (need > 0) f.ty += need;
    return need;
  }

  // Plant a flat foot with its ankle above (x, z), facing yaw, starting its roll at pitch0.
  _plant(f, walker, x, yRef, z, yaw, pitch0 = 0, arriveY = null) {
    const s = this._scale();
    const sup = this._support(walker, x, yRef, z, yaw, _sup);
    f.ground = sup.ground;
    f.slope = sup.slope;
    f.ax = x; f.ay = sup.ankleY; f.az = z;
    // the ground under the heel end, the ball and the toe tip (on a slope or a kerb they differ from the ankle's)
    f.gHeel = sup.g[0]; f.gMid = sup.g[1]; f.gBall = sup.g[2]; f.gToe = sup.g[3];
    f.heelZ = sup.heelZ; f.toeZ = sup.toeZ;
    f.yaw = yaw;
    f.pitch = pitch0;
    f.p0 = pitch0;
    f.mode = 'plant';
    f.landing = false;
    f.lifted = false;
    f.late = 0;
    f.pinned = false;
    this._clearOffsets(f);
    // touched down above the ground (a heel a leg's length away): settle onto it, without moving sideways
    f.sy = 0; f.svy = 0;
    if (arriveY !== null) {
      this._rolledAnkle(f.ax, f.ay, f.az, f.yaw, f.slope, f.pitch, _w, f);
      f.sy = clamp(arriveY - _w.y, 0, 0.05 * s);
    }
  }

  // Plant the foot where its target is now (ankle at x/y/z rolled by `pitch`, ground pitch `slope` assumed): the
  // pivot of that roll stays where it is and the rest of the foot is set on the ground around it.
  _plantFromTarget(f, walker, x, y, z, yaw, worldPitch, yRef) {
    const sup = this._support(walker, x, yRef, z, yaw, _sup);
    const slope = sup.slope;
    _piv.heelZ = sup.heelZ; _piv.toeZ = sup.toeZ;
    const pitch = clamp(worldPitch - slope, -0.7, 0.45);
    this._flatFromRolled(x, y, z, yaw, slope, pitch, _out, _piv);
    this._plant(f, walker, _out.x, yRef, _out.z, yaw, pitch, y);
  }

  // The sole point a roll of `pitch` turns about: the heel (toe up) or the toe (heel up), or the pivots of the
  // support the foot rests on (piv.heelZ / piv.toeZ, foot-local z).
  _pivotLocal(pitch, out, piv = null) {
    const s = this._scale();
    const z = pitch >= 0 ? (piv ? piv.heelZ : FOOT_HEEL_Z) : (piv ? piv.toeZ : FOOT_TOE_Z);
    return out.set(0, -REST.ankleY * s, z * s);
  }

  // Ankle position of a flat foot (ankle at ax/ay/az, ground pitch slope, facing yaw) rolled by `pitch`: the heel
  // stays put while the toe is up, the toe tip while the heel is up.
  _rolledAnkle(ax, ay, az, yaw, slope, pitch, out, piv = null) {
    _e.set(slope, yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    this._pivotLocal(pitch, _w, piv).applyQuaternion(_q);
    const px = ax + _w.x, py = ay + _w.y, pz = az + _w.z;
    _e.set(slope + pitch, yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    this._pivotLocal(pitch, _w, piv).applyQuaternion(_q);
    return out.set(px - _w.x, py - _w.y, pz - _w.z);
  }

  // Inverse of _rolledAnkle: the flat foot's ankle for an ankle rolled by `pitch`.
  _flatFromRolled(x, y, z, yaw, slope, pitch, out, piv = null) {
    _e.set(slope + pitch, yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    this._pivotLocal(pitch, _w, piv).applyQuaternion(_q);
    const px = x + _w.x, py = y + _w.y, pz = z + _w.z;
    _e.set(slope, yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    this._pivotLocal(pitch, _w, piv).applyQuaternion(_q);
    return out.set(px - _w.x, py - _w.y, pz - _w.z);
  }

  _setPlantedTarget(f, dt = 0) {
    if (f.sy > 1e-5 || Math.abs(f.svy) > 1e-4) {
      const h = springStep(f.sy, f.svy, SETTLE_OMEGA, dt); f.sy = h.p; f.svy = h.v;
    } else {
      f.sy = 0; f.svy = 0;
    }
    this._rolledAnkle(f.ax, f.ay, f.az, f.yaw, f.slope, f.pitch, _out, f);
    f.tx = _out.x; f.ty = _out.y + Math.max(0, f.sy); f.tz = _out.z; f.tYaw = f.yaw; f.tPitch = f.slope + f.pitch;
  }

  // Lowest the ankle can be above the ground with the foot rolled by `pitch` (its lowest sole point on the ground).
  _minAnkleHeight(pitch) {
    const sp = Math.sin(pitch);
    return (REST.ankleY * Math.cos(pitch) + Math.max(FOOT_HEEL_Z * sp, FOOT_TOE_Z * sp)) * this._scale();
  }

  // Where a standing foot wants to be, given the body's position and yaw.
  _idleTarget(f, root, yaw, out) {
    const s = this._scale();
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    return out.set(root.x + rx * f.side * STANCE_HALF_WIDTH * s, root.y, root.z + rz * f.side * STANCE_HALF_WIDTH * s);
  }

  _readAnim(dt) {
    for (const f of this.feet) {
      const a = f.anim;
      f.leg.ankle.getWorldPosition(a.p);
      f.leg.ankle.getWorldQuaternion(_qp);
      // Gimbal-free yaw & pitch extraction: a running heel-kick pitches the foot past -90 deg behind the body,
      // where YXZ Euler flips yaw by 180 deg and inverts the knee IK pole backwards! Deriving horizontal heading
      // from the foot's local +X (right) axis keeps yaw and pitch smooth across the full [-pi, +pi] swing arc.
      _ftRight.set(1, 0, 0).applyQuaternion(_qp);
      _ftFwd.set(0, 0, -1).applyQuaternion(_qp);
      const hfx = _ftRight.z, hfz = -_ftRight.x;
      const hLen = Math.hypot(hfx, hfz);
      if (hLen > 1e-4) {
        const fx = hfx / hLen, fz = hfz / hLen;
        a.yaw = Math.atan2(-fx, -fz);
        a.pitch = Math.atan2(_ftFwd.y, _ftFwd.x * fx + _ftFwd.z * fz);
      } else {
        _e.setFromQuaternion(_qp, 'YXZ');
        a.yaw = _e.y; a.pitch = _e.x;
      }
      if (f.hasPrev) {
        a.vx = (a.p.x - f.prev.x) / dt; a.vy = (a.p.y - f.prev.y) / dt; a.vz = (a.p.z - f.prev.z) / dt;
      } else {
        a.vx = a.vy = a.vz = 0;
      }
      f.prev.copy(a.p);
      f.hasPrev = true;
    }
  }

  // yawRate: the body's turn rate (rad/s); velocity: the body's ground velocity (m/s).
  update(dt, { walker, root, yaw, yawRate = 0, velocity = null, hold = false, place = null }) {
    const av = this.avatar;
    this.events.length = 0;
    if (!this.enabled || !av?.legL || !walker) return;
    dt = clamp(dt, 1e-4, 0.05);
    const s = this._scale();
    const lenA = REST.thighLen * s, lenB = REST.shinLen * s;
    av.group.updateMatrixWorld(true);
    this._readAnim(dt);
    const run = clamp(av.runBlend ?? 0, 0, 1);
    const airborne = (av.airBlend ?? 0) > 0.05 || (av.crouchBlend ?? 0) > 0.15;
    const walking = !airborne && (av.speedBlend ?? 0) > WALK_SPEED_BLEND;
    const phase = Number.isFinite(av.walkPhase) ? av.walkPhase : 0;
    const omega = this._prevPhase === null ? 0 : (phase - this._prevPhase) / dt;
    this._prevPhase = phase;
    for (const f of this.feet) { f.ptx = f.tx; f.pty = f.ty; f.ptz = f.tz; f.tvSet = false; }

    if (hold) {
      // A seat transition: planted feet stay put (their roll settling flat), a step in progress finishes where it
      // was going, a foot that is not down plants where it is.
      for (let k = 0; k < 2; k++) {
        const f = this.feet[k];
        // (`place`: where the feet belong, [x, z] left then right: each steps there once, when the other is down)
        if (place && f.mode === 'plant' && this.feet[1 - k].mode === 'plant' && Math.hypot(place[k][0] - f.ax, place[k][1] - f.az) > 0.03) { this._want[k].set(place[k][0], f.ay, place[k][1]); this._wantYaw[k] = yaw - f.side * TOE_OUT; this._beginStep(f, 0.32); }
        if (f.mode === 'plant') {
          f.lifted = false;
          f.pitch *= decay(0.07, dt);
          if (Math.abs(f.pitch) < 1e-4) f.pitch = 0;
          this._setPlantedTarget(f, dt);
        } else if (f.mode === 'step') {
          this._advanceStep(f, walker, root, this._want[k], this._wantYaw[k], dt);
        } else {
          this._plant(f, walker, f.anim.p.x, root.y, f.anim.p.z, f.anim.yaw, 0);
        }
      }
    } else if (airborne) {
      for (const f of this.feet) {
        if (f.mode !== 'free') this._handBack(f, dt);
        f.mode = 'free';
        f.landing = false;
        this._followAnim(f, dt, walker, root.y);
      }
    } else if (walking) {
      this._walk(dt, walker, root, run, phase, omega, velocity, yaw);
    } else {
      this._stand(dt, walker, root, yaw, yawRate);
    }

    for (const f of this.feet) {
      if (f.valid && !f.tvSet) { f.tvx = (f.tx - f.ptx) / dt; f.tvy = (f.ty - f.pty) / dt; f.tvz = (f.tz - f.ptz) / dt; }
      else if (!f.valid) { f.tvx = f.tvy = f.tvz = 0; }
      f.valid = true;
    }

    // Weight over the standing foot while the other steps (standing only).
    const stepFoot = this.feet.find((f) => f.mode === 'step');
    const shiftTarget = stepFoot ? -stepFoot.side * 0.028 * Math.sin(Math.PI * clamp(stepFoot.stepT, 0, 1)) : 0;
    this.weightShift += (shiftTarget - this.weightShift) * (1 - decay(0.05, dt));
    if (Math.abs(this.weightShift) > 1e-5) av.hips.position.x += this.weightShift / s;

    this._solve(dt, lenA, lenB, airborne, hold);
    this._syncContacts();
  }

  // Another body takes over these feet (an avatar switch): the contacts stay where they are in the world, the new
  // legs reach for them from the next frame and the pelvis settles to the new leg length.
  rebind(avatar) {
    if (!avatar?.legL || avatar === this.avatar) return false;
    const contacts = this.avatar?.footContacts;
    this.avatar = avatar;
    this.feet[0].leg = avatar.legL;
    this.feet[1].leg = avatar.legR;
    avatar.footContacts = contacts || this.feet.map(() => ({ planted: false, mode: 'free' }));
    this._prevPhase = Number.isFinite(avatar.walkPhase) ? avatar.walkPhase : null;
    this._syncContacts();
    return true;
  }

  // Hand a foot back to the animation from where it is and how fast it is moving: offsets that a critically
  // damped spring takes to zero. Damp/clamp large relative velocity jumps at running toe-off so the spring
  // never slingshots the ankle backward behind the hip.
  _handBack(f, dt) {
    const a = f.anim;
    f.anticipate = 0;
    const nx = f.tx + f.tvx * dt, ny = f.ty + f.tvy * dt, nz = f.tz + f.tvz * dt;   // where the foot was heading
    f.ox = nx - a.p.x; f.oy = ny - a.p.y; f.oz = nz - a.p.z;
    f.ovx = clamp((f.tvx - a.vx) * 0.45, -2.5, 2.5);
    f.ovy = clamp((f.tvy - a.vy) * 0.45, -2.5, 2.5);
    f.ovz = clamp((f.tvz - a.vz) * 0.45, -2.5, 2.5);
    f.oYaw = wrapAngle(f.tYaw - a.yaw); f.ovYaw = 0;
    f.oPitch = wrapAngle(f.tPitch - a.pitch); f.ovPitch = 0;
    f.skipSpring = true;
    f.liftoff = 0;
  }

  _clearOffsets(f) {
    f.ox = f.oy = f.oz = f.oYaw = f.oPitch = 0;
    f.ovx = f.ovy = f.ovz = f.ovYaw = f.ovPitch = 0;
  }

  // The animated foot plus the decaying hand-back offsets, kept clear of the ground (more so while an offset still
  // carries the foot a long way).
  _followAnim(f, dt, walker, yRef) {
    const a = f.anim;
    if (f.skipSpring) {
      f.skipSpring = false;
    } else {
      let h = springStep(f.ox, f.ovx, BLEND_OMEGA, dt); f.ox = h.p; f.ovx = h.v;
      h = springStep(f.oy, f.ovy, BLEND_OMEGA, dt); f.oy = h.p; f.ovy = h.v;
      h = springStep(f.oz, f.ovz, BLEND_OMEGA, dt); f.oz = h.p; f.ovz = h.v;
      h = springStep(f.oYaw, f.ovYaw, BLEND_OMEGA, dt); f.oYaw = h.p; f.ovYaw = h.v;
      h = springStep(f.oPitch, f.ovPitch, BLEND_OMEGA, dt); f.oPitch = h.p; f.ovPitch = h.v;
    }
    f.tx = a.p.x + f.ox; f.ty = a.p.y + f.oy; f.tz = a.p.z + f.oz;
    f.tYaw = a.yaw + f.oYaw; f.tPitch = a.pitch + f.oPitch;
    // clearance eases in after leaving the ground (a toe leaving the floor rises, it does not jump)
    f.liftoff = Math.min(1, (f.liftoff ?? 1) + dt / 0.12);
    const ease = f.liftoff * f.liftoff * (3 - 2 * f.liftoff);
    if (walker) {
      // the lift goes into the blend offset, so it eases away once past what it cleared rather than dropping
      const raise = this._liftOver(f, walker, yRef ?? a.p.y, ease * (0.012 * this._scale() + Math.min(0.08 * this._scale(), 0.5 * Math.hypot(f.ox, f.oz))), dt);
      if (raise > 0) {
        f.oy += raise;
        f.ty += raise;
        if (f.ovy < 0) f.ovy = 0;
      }
    }
  }

  // How far to raise a swinging foot's target so its heel and toe clear the ground (by `clearance`) under them now
  // and where they are heading over the next LOOK_AHEAD seconds: a kerb or a stair riser ahead is lifted over
  // gradually (at most LIFT_RATE) instead of being met; ground under the foot now lifts it at once. "Under" is the
  // first surface below a point (from a little above it), so a toe leaving the ground at the foot of a riser is not
  // taken to be under the step's top: the look-ahead lifts it over. this._liftNow keeps the part the ground under
  // it now asks for (a landing held up by that has touched down). A landing knows where it is going: it looks along
  // the rest of its way to (toX, toZ) instead (along its speed it would look past a strike spot just short of a riser).
  _liftOver(f, walker, yRef, clearance, dt, toX = null, toZ = null) {
    const s = this._scale();
    _e.set(f.tPitch, f.tYaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    let now = 0, ahead = 0;
    const above = Math.max(0.04 * s, clearance + 0.01 * s);
    for (let i = 0; i < 2; i++) {
      _w.set(0, -REST.ankleY * s, (i ? FOOT_TOE_Z : FOOT_HEEL_Z) * s).applyQuaternion(_q);
      const px = f.tx + _w.x, py = f.ty + _w.y, pz = f.tz + _w.z;
      const g0 = this._groundAt(walker, px, py + above, pz, 0, 0.45);
      if (g0 !== null) now = Math.max(now, g0 + clearance - py);
      for (let k = 0; k < LOOK_AHEAD.length; k++) {
        const t = LOOK_AHEAD[k];
        const u = (k + 1) / LOOK_AHEAD.length;
        const ax = toX === null ? px + f.tvx * t : px + (toX - f.tx) * u;
        const az = toZ === null ? pz + f.tvz * t : pz + (toZ - f.tz) * u;
        const g = this._groundAt(walker, ax, yRef, az, 0.3, 0.45);
        if (g !== null) ahead = Math.max(ahead, g + clearance - py);
      }
    }
    this._liftNow = now;
    return Math.max(now, Math.min(ahead, LIFT_RATE * s * dt));
  }

  _walk(dt, walker, root, run, phase, omega, velocity, bodyYaw) {
    const s = this._scale();
    const plantCos = PLANT_COS_WALK + (PLANT_COS_RUN - PLANT_COS_WALK) * run;
    const phiS = Math.acos(plantCos);                 // strike phase (pi/2 walking)
    const stanceLen = TWO_PI - 2 * phiS;
    const swingLen = 2 * phiS;
    const strikePitch = STRIKE_PITCH_WALK + (STRIKE_PITCH_RUN - STRIKE_PITCH_WALK) * run;
    const heelRise = HEEL_RISE_WALK + (HEEL_RISE_RUN - HEEL_RISE_WALK) * run;
    const ahead = STRIKE_AHEAD_WALK + (STRIKE_AHEAD_RUN - STRIKE_AHEAD_WALK) * run;
    const landFrom = LAND_FROM + (LAND_FROM_RUN - LAND_FROM) * run;   // a running swing is short: steer sooner
    const vx = velocity?.x ?? 0, vz = velocity?.z ?? 0;
    const speed = Math.hypot(vx, vz);
    const accel = this._prevSpeed === undefined ? 0 : clamp((speed - this._prevSpeed) / dt, -12, 12);
    this._accel = (this._accel ?? 0) + (accel - (this._accel ?? 0)) * (1 - decay(0.05, dt));
    this._prevSpeed = speed;
    // ground travel during one stance (the gait's stride is fixed in metres, so this holds at any speed)
    if (omega > 0.3 && speed > 0.05) this._lastStanceTravel = clamp(speed * stanceLen / omega, 0.1, 1.4);
    const travel = this._lastStanceTravel;
    const dirX = speed > 0.25 ? vx / speed : -Math.sin(bodyYaw), dirZ = speed > 0.25 ? vz / speed : -Math.cos(bodyYaw);
    const advancing = omega > 0.05;
    for (const f of this.feet) {
      const a = f.anim;
      const psi = mod2pi(phase + (f.index === 0 ? 0 : Math.PI));
      const inStance = psi >= phiS && psi <= TWO_PI - phiS;
      if (!inStance) f.lifted = false;                               // a lifted foot rejoins the gait at its swing
      // A landing heel still above the ground (out of reach for a moment) keeps coming down for a few frames
      // before it counts as planted.
      const touching = f.mode !== 'swing' || !f.landing || f.late >= 8 || f.pinned || f.ty - f.landY <= 0.006 * s;
      if ((inStance && !f.lifted && touching) || (f.mode === 'plant' && !advancing)) {
        if (f.mode !== 'plant') {
          // touch down where the foot is now (the landing has brought it to rest on the ground)
          const nx = f.tx + f.tvx * dt, ny = f.ty + f.tvy * dt, nz = f.tz + f.tvz * dt;
          if (f.mode === 'free' && !f.valid) this._plant(f, walker, a.p.x, root.y, a.p.z, a.yaw, 0);
          else this._plantFromTarget(f, walker, nx, ny, nz, f.tYaw, f.tPitch, root.y);
          this._contact(f, 'strike');
        }
        if (inStance) {
          const u = clamp((psi - phiS) / stanceLen, 0, 1);
          const toeUp = Math.max(0, f.p0) * (1 - smoothstep(0, 0.16, u)) + Math.min(0, f.p0) * (1 - smoothstep(0, 0.3, u));
          const heelUp = heelRise * Math.pow(smoothstep(0.55, 1.0, u), 1.2);
          f.pitch = approach(f.pitch, toeUp - heelUp, PITCH_RATE * dt);
        }
        this._setPlantedTarget(f, dt);
        continue;
      }
      if (inStance && f.mode === 'swing' && f.landing && !f.lifted) f.late = (f.late || 0) + 1;
      if (f.mode !== 'swing') { f.swingTime = 0; f.late = 0; f.shF = 0; f.shR = 0; f.footingWait = 0; }
      if (f.mode === 'plant' || f.mode === 'step') this._handBack(f, dt);
      f.mode = 'swing';
      f.swingTime = (f.swingTime ?? 0) + dt;
      const v = inStance ? 1 : mod2pi(psi - (TWO_PI - phiS)) / swingLen;   // 0 at toe-off, 1 at heel strike
      f.swingV = v;
      f.anticipate = 0;
      if (f.lifted) { this._followAnim(f, dt, walker, root.y); continue; }
      if (!f.landing && v >= landFrom && advancing) { f.landing = true; f.pinned = false; }
      if (!f.landing && !(v >= ANTICIPATE_FROM && advancing)) { this._followAnim(f, dt, walker, root.y); continue; }
      // The strike spot: `ahead` of a stance's travel in front of where the body will be at heel strike, at the
      // animated foot's distance out to the side. The pelvis starts settling for it from mid-swing (see _solve).
      const tau = advancing ? this._timeToStrike((1 - v) * swingLen * travel / stanceLen, speed, dt) : 0.3;
      const rx = -dirZ, rz = dirX;                                     // right of the direction of travel
      // out to the side by as much as the animated foot is when the steering starts, with a clean minimum
      // natural track half-width so walking/running feet never cross or knock knees from behind
      if (!f.landing || f.lat === undefined) {
        const rawLat = (a.p.x - root.x) * rx + (a.p.z - root.z) * rz;
        const minTrack = (0.078 - 0.022 * run) * s;
        const maxTrack = (0.125 - 0.020 * run) * s;
        f.lat = f.side * clamp(f.side * rawLat, minTrack, maxTrack);
      }
      const lat = f.lat;
      const lead = inStance ? 0 : Math.min(tau, 0.6);
      // Account for braking deceleration when projecting the body ahead to touchdown: a decelerating body stops
      // in -speed / accel seconds rather than cruising at full speed for `lead` seconds.
      const brakeA = this._accel < -0.25 && speed > 0.1 ? this._accel : 0;
      const tEff = brakeA < 0 ? Math.min(lead, -speed / brakeA) : lead;
      const dispScale = speed > 0.1 ? (speed * tEff + 0.5 * brakeA * tEff * tEff) / speed : tEff;
      const bx = root.x + vx * dispScale, bz = root.z + vz * dispScale;
      f.lx = bx + dirX * ahead * travel + rx * lat;
      f.lz = bz + dirZ * ahead * travel + rz * lat;
      const fyaw = a.yaw + f.oYaw;
      // where the hip will be at heel strike: preserve actual body height (including stepOffset & partial speedBlend),
      // crediting only the remaining downward bob the gait itself will still perform before v -> 1, so flat ground
      // never pre-squats mid-stance/flight while touchdown always checks true hip height (0 hover on kerbs/bursts).
      const hipLead = dispScale;
      f.leg.hip.getWorldPosition(_hip);
      const av = this.avatar;
      const mBlend = clamp(av.speedBlend ?? 0, 0, 1);
      const curBob = (av.hips.position.y - REST.hipsY) * s;
      const strikeBob = (-0.036 * (1 - run) - 0.042 * run) * mBlend * s;
      const remBobFrac = 1 - smoothstep(0.45, 0.75, v);
      const strikeHipY = _hip.y + Math.min(0, strikeBob - curBob) * remBobFrac;
      const hx = _hip.x + vx * hipLead, hy = strikeHipY, hz = _hip.z + vz * hipLead;
      // footing: keep this landing's shift while it still puts the sole on one surface within reach, else look again
      // (and without one, land where the gait would)
      let sx = f.lx + dirX * f.shF + rx * f.shR, sz = f.lz + dirZ * f.shF + rz * f.shR;
      let sup = this._support(walker, sx, root.y, sz, fyaw, _sup);
      if (!(this._even(sup) && this._reachable(sx, sup.ankleY, sz, hx, hy, hz)) && f.footingWait <= 0) {
        if (!this._findFooting(f, walker, root.y, f.lx, f.lz, dirX, dirZ, fyaw, hx, hy, hz)) {
          f.shF = 0; f.shR = 0;
          f.footingWait = FOOTING_REARM;
        }
        sx = f.lx + dirX * f.shF + rx * f.shR; sz = f.lz + dirZ * f.shF + rz * f.shR;
        sup = this._support(walker, sx, root.y, sz, fyaw, _sup);
      }
      f.footingWait--;
      f.lx += dirX * f.shF + rx * f.shR;
      f.lz += dirZ * f.shF + rz * f.shR;
      const slope = sup.slope;
      this._rolledAnkle(f.lx, sup.ankleY, f.lz, fyaw, slope, strikePitch, _v, sup);
      f.landY = _v.y;
      // Settle pelvis anticipation smoothly for downward steps/kerbs; on flat ground the strike-phase hip height
      // already reaches cleanly, so anticipation stays ~0 and never crushes the mid-stance vault or running flight apex.
      f.pex = _v.x; f.pey = _v.y; f.pez = _v.z; f.leadX = vx * hipLead; f.leadZ = vz * hipLead; f.strikeHipY = strikeHipY;
      const antStart = ANTICIPATE_FROM + 0.16 * run;
      f.anticipate = Math.min(smoothstep(antStart, 0.76, v), smoothstep(0, 0.10, f.swingTime));
      if (!f.landing) { this._followAnim(f, dt, walker, root.y); continue; }
      // Landing: steer from the foot's own position and speed onto the strike spot, arriving at rest.
      let h = hermiteStep(f.tx, f.tvx, _v.x, tau, dt); f.tx = h.p; f.tvx = h.v;
      h = hermiteStep(f.ty, f.tvy, _v.y, tau, dt); f.ty = h.p; f.tvy = h.v;
      h = hermiteStep(f.tz, f.tvz, _v.z, tau, dt); f.tz = h.p; f.tvz = h.v;
      f.tvSet = true;
      const k = clamp(dt / tau, 0, 1);
      f.tYaw = fyaw;
      f.tPitch += (slope + strikePitch - f.tPitch) * k * (2 - k);
      // on its way down the foot stays above the ground under (and ahead of) its heel and toe; held up by the ground
      // under it, it has touched down
      const raise = this._liftOver(f, walker, root.y, 0, dt, _v.x, _v.z);
      if (raise > 0) {
        f.ty += raise;
        if (f.tvy < 0) f.tvy = 0;
      }
      f.pinned = this._liftNow > 0.002 * s;
    }
  }

  // Seconds until the body has covered `dist` metres at its current speed and acceleration (the walker eases up to
  // speed when starting and down when stopping), capped for a body that is not getting there.
  _timeToStrike(dist, speed, dt) {
    const a = this._accel ?? 0;
    let tau;
    if (Math.abs(a) > 0.2) {
      const disc = speed * speed + 2 * a * dist;
      tau = disc > 0 ? (-speed + Math.sqrt(disc)) / a : 0.6;
    } else {
      tau = speed > 0.05 ? dist / speed : 0.6;
    }
    return clamp(Number.isFinite(tau) ? tau : 0.6, dt, 0.6);
  }

  _stand(dt, walker, root, yaw, yawRate) {
    const av = this.avatar;
    // While turning, aim each step where the body will face when it lands (a turn is led by the feet).
    const aimYaw = yaw + clamp(yawRate, -4, 4) * 0.32;
    for (let k = 0; k < 2; k++) {
      const f = this.feet[k];
      this._idleTarget(f, root, aimYaw, this._want[k]);
      this._wantYaw[k] = aimYaw - f.side * TOE_OUT;
      if (f.mode === 'plant' && f.lifted) {
        this._beginStep(f, 0.24);
      } else if (f.mode === 'free') {
        // after a teleport: stand where the animation stands; after a jump or a crouch: settle with a short step
        if (!f.valid) this._plant(f, walker, f.anim.p.x, root.y, f.anim.p.z, f.anim.yaw, 0);
        else this._beginStep(f, 0.2);
      } else if (f.mode === 'swing') {
        this._beginStep(f, 0.22);
      }
    }
    if (!this.feet.some((f) => f.mode === 'step')) {
      let worst = null, worstErr = 1;
      for (let k = 0; k < 2; k++) {
        const f = this.feet[k];
        const d = Math.hypot(f.ax - this._want[k].x, f.az - this._want[k].z);
        const dy = Math.abs(wrapAngle(f.yaw - this._wantYaw[k]));
        const err = Math.max(d / STEP_TRIGGER, dy / STEP_TRIGGER_YAW);
        if (err > worstErr) { worst = k; worstErr = err; }
      }
      if (worst !== null) {
        const f = this.feet[worst];
        const d = Math.hypot(f.ax - this._want[worst].x, f.az - this._want[worst].z);
        this._beginStep(f, clamp(0.24 + d * 0.55, 0.24, 0.4));
      }
    }
    for (let k = 0; k < 2; k++) {
      const f = this.feet[k];
      if (f.mode === 'plant') {
        // settle the roll left from walking (heel down / forefoot down) about the pivot that is on the ground
        f.pitch *= decay(0.07, dt);
        if (Math.abs(f.pitch) < 1e-4) f.pitch = 0;
        this._setPlantedTarget(f, dt);
      } else if (f.mode === 'step') {
        this._advanceStep(f, walker, root, this._want[k], this._wantYaw[k], dt);
      }
    }
    // Starting to walk: the gait's first swing should be the foot that is stepping, else the one further behind.
    // walkPhase is settled to a multiple of pi when standing (cos = +1 is the swing foot), and shifting it by pi
    // while the gait has no amplitude changes nothing visible.
    if ((av.speedBlend ?? 0) < 0.03 && Number.isFinite(av.walkPhase)) {
      let lead = this.feet.findIndex((f) => f.mode === 'step');
      if (lead < 0) {
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        const along = (f) => (f.ax - root.x) * fx + (f.az - root.z) * fz;
        lead = along(this.feet[0]) <= along(this.feet[1]) ? 0 : 1;
      }
      const leftSwings = Math.cos(av.walkPhase) > 0;
      if ((lead === 0) !== leftSwings) {
        av.walkPhase += Math.PI;
        this._prevPhase = av.walkPhase;
        this.phaseFlips++;
      }
    }
  }

  _contact(f, kind) {
    if (this.events.length < 4) this.events.push({ foot: f.index, kind, x: f.ax, z: f.az });
  }

  _syncContacts() {
    const av = this.avatar;
    for (let k = 0; k < 2; k++) {
      const f = this.feet[k];
      const c = av.footContacts[k];
      c.planted = f.mode === 'plant';
      c.mode = f.mode;
      if (c.planted) {
        c.soleGround = c.soleGround || [0, 0, 0, 0];
        c.soleGround[0] = f.gHeel; c.soleGround[1] = f.gMid; c.soleGround[2] = f.gBall; c.soleGround[3] = f.gToe;
      }
      else c.soleGround = null;
    }
    if (this.feet[0].mode !== 'free') av.footGroundL = this.feet[0].ground;
    if (this.feet[1].mode !== 'free') av.footGroundR = this.feet[1].ground;
  }

  // A standing step from wherever the foot is now and however it is moving (planted, mid-swing, landing a jump).
  _beginStep(f, dur) {
    f.anticipate = 0;
    f.bx = f.tx; f.by = f.ty; f.bz = f.tz;
    f.bvx = f.tvx; f.bvy = f.tvy; f.bvz = f.tvz;
    f.fYaw = f.tYaw; f.fPitch = f.tPitch;
    this._clearOffsets(f);
    f.stepT = 0;
    f.stepDur = dur;
    f.mode = 'step';
    f.landing = false;
  }

  _advanceStep(f, walker, root, want, wantYaw, dt) {
    const s = this._scale();
    const tau = Math.max(dt, (1 - f.stepT) * f.stepDur);
    f.stepT = Math.min(1, f.stepT + dt / f.stepDur);
    const t = f.stepT;
    const e = t * t * (3 - 2 * t);
    const sup = this._support(walker, want.x, root.y, want.z, wantYaw, _sup);
    // push off the toe, swing level, set down flat on the surface there
    const pitch = f.fPitch * (1 - smoothstep(0, 0.35, t))
      - 0.26 * Math.sin(Math.PI * Math.min(1, t * 2)) * (t < 0.5 ? 1 : 0)
      + 0.10 * smoothstep(0.55, 0.8, t) * (1 - smoothstep(0.82, 1, t))
      + sup.slope * smoothstep(0.35, 1, t);
    let h = hermiteStep(f.bx, f.bvx, want.x, tau, dt); f.bx = h.p; f.bvx = h.v;
    h = hermiteStep(f.by, f.bvy, sup.ankleY, tau, dt); f.by = h.p; f.bvy = h.v;
    h = hermiteStep(f.bz, f.bvz, want.z, tau, dt); f.bz = h.p; f.bvz = h.v;
    const sn = Math.sin(Math.PI * t);
    const lift = STEP_LIFT * s * sn * sn;
    const liftV = STEP_LIFT * s * Math.PI * Math.sin(2 * Math.PI * t) / f.stepDur;
    f.tx = f.bx; f.tz = f.bz;
    f.tYaw = f.fYaw + wrapAngle(wantYaw - f.fYaw) * e;
    f.tPitch = pitch;
    f.ground = sup.ground;
    f.ty = f.by + lift;
    this._clearSole(f, walker, root.y, t < 1 ? 0.004 * s : 0);
    f.tvx = f.bvx; f.tvy = f.bvy + liftV; f.tvz = f.bvz;
    f.tvSet = true;
    if (t >= 1) {
      this._plant(f, walker, want.x, root.y, want.z, wantYaw, 0);
      this._setPlantedTarget(f);
      f.tvx = f.tvy = f.tvz = 0;
      this._contact(f, 'step');
    }
  }

  _reachByRoll(f, hip, reach) {
    let pivotUp = f.pitch > 1e-3;
    if (Math.abs(f.pitch) <= 1e-3) {
      // flat: ahead of the hip the toe lifts, behind it the heel does
      pivotUp = (f.ax - hip.x) * -Math.sin(f.yaw) + (f.az - hip.z) * -Math.cos(f.yaw) > 0;
    }
    const lim = pivotUp ? Math.max(f.pitch, 0.6) : Math.min(f.pitch, -1.1);
    const lift = Math.max(0, f.sy || 0);
    const dist = (p) => this._rolledAnkle(f.ax, f.ay, f.az, f.yaw, f.slope, p, _r, f).setY(_r.y + lift).distanceTo(hip);
    let lo = pivotUp ? Math.max(f.pitch, 1e-4) : Math.min(f.pitch, -1e-4), hi = lim;
    if (dist(hi) > reach) {
      lo = hi;
    } else {
      for (let i = 0; i < 14; i++) {
        const mid = 0.5 * (lo + hi);
        if (dist(mid) > reach) lo = mid; else hi = mid;
      }
      lo = hi;
    }
    f.pitch = lo;
    this._rolledAnkle(f.ax, f.ay, f.az, f.yaw, f.slope, f.pitch, _out, f);
    f.tx = _out.x; f.ty = _out.y + lift; f.tz = _out.z; f.tPitch = f.slope + f.pitch;
  }

  // Pelvis drop for reach, then two-bone IK per leg and the foot's world orientation.
  // seated: a seat carries the body (hold), so the feet never pull the pelvis down to them and never lift off to
  // step; a foot the leg cannot quite reach from the seat rolls up onto its toes.
  _solve(dt, lenA, lenB, airborne, seated = false) {
    const av = this.avatar;
    const s = this._scale();
    av.group.updateMatrixWorld(true);
    const reach = (lenA + lenB) * REACH_SLACK;
    let need = 0;
    const needFor = (x, y, z, hx, hy, hz) => {
      const dx = x - hx, dz = z - hz;
      const maxVert = Math.sqrt(Math.max(0, reach * reach - dx * dx - dz * dz));
      return Math.max(0, hy - y - maxVert);
    };
    for (const f of seated ? [] : this.feet) {
      // Feet on the ground hold the pelvis down. A swinging foot pulls it down gradually towards the reach its
      // heel strike will need (measured from where the hip will be then), so the pelvis settles into the double
      // support instead of dropping in the last frames; any other foot in the air just bends.
      if (f.mode === 'free') continue;
      f.leg.hip.getWorldPosition(_hip);
      if (f.mode === 'plant') {
        need = Math.max(need, needFor(f.tx, f.ty, f.tz, _hip.x, _hip.y, _hip.z));
      } else if (f.mode === 'step') {
        // a standing step is in the air until it sets down
        need = Math.max(need, smoothstep(0.5, 1, f.stepT) * needFor(f.tx, f.ty, f.tz, _hip.x, _hip.y, _hip.z));
      } else if (f.anticipate > 0) {
        const hyAnt = f.strikeHipY !== undefined ? Math.min(_hip.y, f.strikeHipY) : _hip.y;
        need = Math.max(need, f.anticipate * needFor(f.pex, f.pey, f.pez, _hip.x + f.leadX, hyAnt, _hip.z + f.leadZ));
      }
    }
    need = Math.min(need, MAX_DROP * s);
    // Lower no faster than a body does (a planted foot the pelvis cannot reach yet rolls further on its pivot,
    // below), recover gently.
    this.pelvisDrop = need > this.pelvisDrop
      ? Math.min(need, this.pelvisDrop + DROP_RATE * s * dt)
      : this.pelvisDrop + (need - this.pelvisDrop) * (1 - decay(airborne ? 0.06 : 0.09, dt));
    if (this.pelvisDrop > 1e-5) {
      av.hips.position.y -= this.pelvisDrop / s;
      av.group.updateMatrixWorld(true);
    }
    // A planted foot still out of reach rolls further about the point that holds the ground: the heel rises
    // higher over the toe behind the body, the toe lifts higher over the heel ahead of it. Neither moves.
    for (const f of this.feet) {
      if (f.mode !== 'plant') continue;
      f.leg.hip.getWorldPosition(_hip);
      if (_r.set(f.tx, f.ty, f.tz).distanceTo(_hip) <= reach) continue;
      this._reachByRoll(f, _hip, reach);
      // Still out of reach (the body has stepped up a kerb, or lurched away): the foot lifts and steps rather
      // than hanging in the air or being dragged.
      if (!seated && _r.set(f.tx, f.ty, f.tz).distanceTo(_hip) > reach + 0.015 * s) {
        f.lifted = true;
        this._handBack(f, dt);
        f.mode = 'swing';
        f.landing = false;
        this.lifts = (this.lifts || 0) + 1;
      }
    }
    for (const f of this.feet) {
      if (f.mode === 'free' && Math.abs(f.ox) + Math.abs(f.oy) + Math.abs(f.oz) < 1e-3 && Math.abs(f.oPitch) < 0.01) continue;
      if (f.mode !== 'plant') {
        // A foot in the air goes no further than the leg reaches from where the pelvis is: a heel reaching for
        // the ground lands a touch shorter rather than snapping down when it plants.
        f.leg.hip.getWorldPosition(_hip);
        _w.set(f.tx - _hip.x, f.ty - _hip.y, f.tz - _hip.z);
        const d = _w.length();
        if (d > reach) {
          _w.multiplyScalar(reach / d);
          f.tx = _hip.x + _w.x; f.ty = _hip.y + _w.y; f.tz = _hip.z + _w.z;
        }
      }
      _v.set(f.tx, f.ty, f.tz);
      // the knee bends along the foot's own heading (a planted foot keeps its yaw while the body turns), a touch out
      _pole.set(-Math.sin(f.tYaw), 0, -Math.cos(f.tYaw)).addScaledVector(_side.set(Math.cos(f.tYaw), 0, -Math.sin(f.tYaw)), f.side * 0.12);
      av.applyTwoBoneIKWorld(f.leg.hip, f.leg.knee, lenA, lenB, _v, _pole, 1);
      // foot orientation in world space: yaw, then roll (+ toe up)
      _e.set(f.tPitch, f.tYaw, 0, 'YXZ');
      _q.setFromEuler(_e);
      f.leg.knee.getWorldQuaternion(_qp).invert();
      f.leg.ankle.quaternion.copy(_qp.multiply(_q));
      f.leg.ankle.updateMatrixWorld(true);
    }
  }
}
