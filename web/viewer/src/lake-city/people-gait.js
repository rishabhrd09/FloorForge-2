// Feet that stay where they are put, for every resident, walker, vendor and festival guest on the shared skeleton.
//
// The upper body keeps its keyed pose; this decides where the two feet are. A planted foot is held at its place in the
// WORLD until it leaves the ground: it lands on the heel, rolls flat, carries the body over, rises on the ball and
// lets go. A foot in the air travels from where it left to where the body will be when it lands. The pelvis rides as
// high as the standing legs allow (so it dips when both feet are far apart and rises over the standing leg), and both
// legs are then reached to the feet exactly. Standing people turn and shift by taking small steps, one foot at a time.
// Works from the root's own motion, so the pace, the stride length and the frame rate can be anything. Allocation-free.
import * as THREE from 'three';
import { aimBoneQuaternion } from '../bungalow-live/ik.js';
import { limbReach } from './boat-pose.js';

const PI = Math.PI, TAU = PI * 2, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = (a) => a - TAU * Math.round(a / TAU);
const v3 = () => new THREE.Vector3(), q4 = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
/** The shares of a step cycle and the shape of a foot (metres from the ankle, adult size). */
export const GAIT = Object.freeze({ duty: 0.61, ahead: 0.45, heel: 0.055, ball: -0.150, ankle: 0.098, strike: 0.30, push: 0.62, clear: 0.030, half: 0.052, stand: 0.088, toeOut: 0.10 });
const FIRST = PI * (1 - GAIT.duty);          // (the walk phase at which the left heel lands: the keyed arms and hips are widest just after)
const REACH = 0.994;

const foot = () => ({ air: false, x: 0, y: 0, z: 0, yaw: 0, p: 0, sx: 0, sy: 0, sz: 0, syaw: 0, sp: 0, dur: 0.4, tx: 0, ty: 0, tz: 0, tyaw: 0, pitch: 0, own: false, used: false, slide: 0, str: 0, us: 0, ax: 0, ay: 0, az: 0, hx: 0, hy: 0, hz: 0 });
const _m = new THREE.Matrix4(), _hq = q4(), _rq = q4(), _t = v3(), _h = v3(), _k = v3(), _e = v3(), _d = v3(), _pole = v3(), _qa = q4(), _qb = q4(), _qf = q4(), _P = v3();

/** Where the ankle is when a foot whose flat place has its ankle at the origin is pitched about the heel (toe up, +) or the ball (heel up, -). */
export function ankleRoll(pitch, k, out) {
  const pz = (pitch > 0 ? GAIT.heel : GAIT.ball) * k, py = -GAIT.ankle * k, c = Math.cos(pitch), s = Math.sin(pitch);
  return out.set(0, py - (py * c - pz * s), pz - (py * s + pz * c));        // P - Rx(pitch) P
}
/** The pitch of a planted foot through its time on the ground, u 0 landing .. 1 leaving; `k` how strongly it rolls. */
export const stancePitch = (u, k) => GAIT.strike * k * (1 - smooth(0, 0.16, u)) - GAIT.push * k * Math.pow(clamp((u - 0.60) / 0.40, 0, 1), 1.7);

export class PeopleGait {
  /** @param {{ bones, B, root, rig }} who the figure; `size` its foot and leg size against the adult skeleton (children less than 1) */
  constructor({ bones, B, root, rig, size = 1 }) {
    this.root = root; this.rig = rig || root; this.size = size; this.hips = bones[B.HIPS];
    this.legs = [[bones[B.THIGH_L], bones[B.SHIN_L], bones[B.FOOT_L]], [bones[B.THIGH_R], bones[B.SHIN_R], bones[B.FOOT_R]]]; this.f = [foot(), foot()];
    this.a = Math.abs(this.legs[0][1].position.y); this.b = Math.abs(this.legs[0][2].position.y); this.on = false; this.px = this.py = this.pz = 0; this.phase = 0; this.vx = this.vz = 0; this.w = 0; this.grade = 0; this.drop = null;
    /** The worst slide of a planted foot in the step now ending and over all steps so far, metres; and steps taken. */
    this.slide = 0; this.maxSlide = 0; this.steps = 0; this.miss = 0;
  }
  reset() { this.on = false; }

  /**
   * After the figure's pose for this frame: the root's place and turn, the pelvis and everything above are set.
   * `phase` the walk phase the arms swing by, `moving` 0..1, `stand` half the width between standing feet (m), `lift` a
   * higher or lower step, `hop` the pelvis raised off the ground (m), `rest` how far the knees give when standing (m).
   */
  update(dt, { phase = 0, moving = 0, stand = GAIT.stand, lift = 1, hop = 0, rest = 0.012, yaw = 0 } = {}) {
    const r = this.root, s = this.rig.scale.y * this.size, X0 = r.position.x, Y0 = r.position.y, Z0 = r.position.z; dt = dt > 0 ? Math.min(dt, 0.5) : 0;
    const mx = X0 - this.px, mz = Z0 - this.pz, moved = Math.hypot(mx, mz);
    if (!this.on || moved > 0.7 || Math.abs(Y0 - this.py) > 0.3) { this._place(phase, moving, yaw, s, stand); }
    else if (dt > 1e-4) {
      // the root's own speed and the pace of the phase, both a little smoothed
      const k = 1 - Math.exp(-dt * 11), dp = wrap(phase - this.phase); this.vx += (mx / dt - this.vx) * k; this.vz += (mz / dt - this.vz) * k; this.w += (Math.max(0, dp) / dt - this.w) * k;
      if (moved > 0.004) this.grade += (clamp((Y0 - this.py) / moved, -0.5, 0.5) - this.grade) * Math.min(1, moved * 5);
    }
    this.px = X0; this.py = Y0; this.pz = Z0; this.phase = phase;
    const speed = Math.hypot(this.vx, this.vz), walking = moving > 0.04 && speed > 0.10 && this.w > 0.4, fx = -Math.sin(yaw), fz = -Math.cos(yaw), cycle = clamp(TAU / Math.max(this.w, 0.5), 0.7, 2.4), tDown = cycle * GAIT.duty, tUp = clamp(cycle * (1 - GAIT.duty), 0.24, 0.58), str = walking ? clamp(0.35 + speed * 0.62 / s, 0.45, 1.15) : 0;
    for (let i = 0; i < 2; i++) {
      const F = this.f[i], O = this.f[1 - i], side = i ? 1 : -1, ph = phase + (i ? PI : 0) - FIRST, u = ph / TAU - Math.floor(ph / TAU), us = u / GAIT.duty;
      const w = walking ? GAIT.half * s : stand * s, out = (walking ? 0.06 : GAIT.toeOut) * -side;
      if (F.air) {
        // in the air: on towards where the body will be when it lands
        F.dur = walking ? tUp : clamp(F.dur, 0.28, 0.42); F.p = Math.min(1, F.p + dt / F.dur);
        this._aim(F, walking ? F.dur * (1 - F.p) : 0, walking ? tDown * GAIT.ahead : 0, w * side, yaw + out, fx, fz, X0, Y0, Z0);
        if (F.p >= 1) { F.air = false; F.x = F.tx; F.y = F.ty; F.z = F.tz; F.yaw = F.tyaw; F.used = walking; this.steps++; }
      }
      if (!F.air) {
        if (walking) {
          if (us < 0.8) F.used = false;                                            // (its next time in the air is still to come)
          const behind = (X0 - F.x) * fx + (Z0 - F.z) * fz;
          if ((us > 1 && !F.used && (!O.air || O.p > 0.86)) || (behind > 0.50 * s && !O.air)) this._lift(F, tUp);
        } else if (!O.air) {
          // standing: a foot left behind, or turned too far from the body, steps home; the worse of the two first
          const e = this._stray(F, side, w, yaw + out, X0, Z0, yaw), eo = this._stray(O, -side, w, yaw - out, X0, Z0, yaw); if (e > 1 && e >= eo) this._lift(F, 0.36);
        }
      }
      if (F.air) {
        const e = F.p * F.p * (3 - 2 * F.p), hi = 4 * F.p * (1 - F.p), k = this.size * this.rig.scale.y; F.x = F.sx + (F.tx - F.sx) * e; F.z = F.sz + (F.tz - F.sz) * e; F.y = F.sy + (F.ty - F.sy) * e + hi * GAIT.clear * k * (0.7 + 0.6 * str) * lift; F.yaw = F.syaw + wrap(F.tyaw - F.syaw) * e;
        F.str = str; F.pitch = F.sp + (GAIT.strike * str - F.sp) * smooth(0.05, 0.92, F.p); F.us = 0;
      } else {
        // on the ground: heel, flat, ball; a walker who stops lets the heels down
        const want = walking && !F.used ? stancePitch(clamp(us, 0, 1), str) : 0; F.pitch += (want - F.pitch) * (1 - Math.exp(-dt * (walking ? 40 : 12)));
      }
    }
    this.on = true; this._reach(dt, moving, yaw, s, rest, hop); return this;
  }
  _lift(F, dur) { this.slide = F.slide; if (F.slide > this.maxSlide) this.maxSlide = F.slide; F.slide = 0; F.air = true; F.p = 0; F.dur = dur; F.sx = F.x; F.sy = F.y; F.sz = F.z; F.syaw = F.yaw; F.sp = F.pitch; }
  _aim(F, left, ahead, across, yaw, fx, fz, X0, Y0, Z0) {
    const dx = this.vx * (left + ahead), dz = this.vz * (left + ahead), side = across; F.tx = X0 + dx - fz * side; F.tz = Z0 + dz + fx * side; F.ty = Y0 + this.grade * Math.hypot(dx, dz) * (dx * fx + dz * fz < 0 ? -1 : 1); F.tyaw = yaw;
  }
  _stray(F, side, w, yaw, X0, Z0, by) {
    const cx = X0 + Math.cos(by) * w * side, cz = Z0 - Math.sin(by) * w * side; return Math.max(Math.hypot(F.x - cx, F.z - cz) / (0.085 * this.size), Math.abs(wrap(F.yaw - yaw)) / 0.42);
  }
  // both feet where this moment of the walk (or standing) has them
  _place(phase, moving, yaw, s, stand) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), walk = moving > 0.04; this.vx = this.vz = 0; this.w = 0; this.grade = 0; this.drop = null;
    for (let i = 0; i < 2; i++) {
      const F = this.f[i], side = i ? 1 : -1, ph = phase + (i ? PI : 0) - FIRST, u = ph / TAU - Math.floor(ph / TAU), step = walk ? 0.62 * s * moving : 0, a = u < GAIT.duty ? step * (GAIT.ahead - u / GAIT.duty) : 0, w = (walk ? GAIT.half : stand) * s * side;
      F.x = this.root.position.x + fx * a - fz * w; F.z = this.root.position.z + fz * a + fx * w; F.y = this.root.position.y; F.yaw = yaw - side * (walk ? 0.06 : GAIT.toeOut); F.air = false; F.used = false; F.pitch = 0; F.slide = 0;
    }
  }
  // the pelvis as high as the standing legs allow, then both legs reached to the feet
  _reach(dt, moving, yaw, s, rest, hop) {
    const hip = this.hips, a = this.a, b = this.b, L = (a + b) * REACH, k = this.size; this.root.updateWorldMatrix(true, false); this.rig.updateWorldMatrix(false, false); _m.copy(this.rig.matrixWorld).invert(); this.root.getWorldQuaternion(_rq).invert();
    // feet in the figure's own frame
    const top = hip.position.y - (rest * (1 - moving) + 0.007 * moving) * k; let y = top;
    for (let i = 0; i < 2; i++) {
      const F = this.f[i]; ankleRoll(F.pitch, 1, _P); _P.multiplyScalar(s); const sn = Math.sin(F.yaw), cs = Math.cos(F.yaw);
      _t.set(F.x + _P.z * sn, F.y + GAIT.ankle * s + _P.y, F.z + _P.z * cs).applyMatrix4(_m); F.ax = _t.x; F.ay = _t.y; F.az = _t.z;
      _h.copy(this.legs[i][0].position).applyQuaternion(hip.quaternion); F.hx = _h.x; F.hy = _h.y; F.hz = _h.z;
      // (a foot about to land already counts, where it will land: the pelvis comes down with the step, not after it)
      let w = 1, ax = F.ax, ay = F.ay, az = F.az;
      if (F.air) {
        if (F.p < 0.3) w = 1 - smooth(0, 0.3, F.p);
        else { w = smooth(0.35, 1, F.p); const left = F.dur * (1 - F.p), py = GAIT.strike * F.str; ankleRoll(py, 1, _P); _P.multiplyScalar(s); _t.set(F.tx - this.vx * left + _P.z * sn, F.ty + GAIT.ankle * s + _P.y, F.tz - this.vz * left + _P.z * cs).applyMatrix4(_m); ax = _t.x; ay = _t.y; az = _t.z; }
      }
      const dx = ax - hip.position.x - _h.x, dz = az - hip.position.z - _h.z, room = ay + Math.sqrt(Math.max(0.05, L * L - dx * dx - dz * dz)) - _h.y;
      if (room < top) y = Math.min(y, top + (room - top) * w);
    }
    const low = Math.min(0, y - top); // eased a little, faster down than up, so a landing foot is a soft knee and not a jolt
    if (this.drop === null) this.drop = low; else this.drop += (low - this.drop) * (1 - Math.exp(-dt * (low < this.drop ? 26 : 13)));
    hip.position.y = top + this.drop + hop; this.miss = 0;
    for (let i = 0; i < 2; i++) {
      const F = this.f[i], leg = this.legs[i]; _h.set(hip.position.x + F.hx, hip.position.y + F.hy, hip.position.z + F.hz); _t.set(F.ax, F.ay + (F.air ? hop : hop * 0.9), F.az);
      // the knee points where the foot points, a little outward
      const ky = wrap(F.yaw - yaw) * 0.7 - (i ? 1 : -1) * 0.05; _pole.set(-Math.sin(ky), 0.05, -Math.cos(ky)); const miss = limbReach(_h, _t, _pole, a, b, _k, _e); if (!F.air && miss > this.miss) this.miss = miss;
      _d.subVectors(_k, _h); aimBoneQuaternion(_d, _pole, true, _qa); leg[0].quaternion.copy(_qb.copy(hip.quaternion).invert()).multiply(_qa);
      _d.subVectors(_e, _k); aimBoneQuaternion(_d, _pole, true, _qb); leg[1].quaternion.copy(_qa.invert()).multiply(_qb);
      _qf.setFromAxisAngle(Y, F.yaw); _qa.setFromAxisAngle(X, F.pitch); _qf.multiply(_qa); _qf.premultiply(_rq); leg[2].quaternion.copy(_qb.invert()).multiply(_qf);
      // how far the part of the foot on the ground really moves in the world while it carries weight
      if (!F.air) {
        _P.subVectors(_e, _t); const d = Math.hypot(_P.x, _P.z) * s; if (d > F.slide) F.slide = d;
      }
    }
  }
  /** Bend of a knee, radians, for the cloth folds. */
  knee(i) { const q = this.legs[i][1].quaternion; return 2 * Math.asin(clamp(Math.abs(q.x), 0, 1)); }
}
