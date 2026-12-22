// Dream Lake City — story mode character animation.
// Procedural, principle-driven animation for the story children (Bal Krishna, Balram): blendable locomotion states
// (calm walk <-> joyful skip <-> dance) with a step planner that plants each foot in the world (no sliding) and lifts
// it on an arc, pelvis bob and weight shift over the stance foot, two-bone IK legs and arms, arm "pose layers" that
// ease in and out along arcs (flute, clap, reach, hold, wave, dance, ropes …), a look-at with the eyes leading the head,
// blinks and saccades, breathing, a small face rig (smile, jaw, lids, brows, pucker) and spring-lagged secondary
// motion on hair, earrings, feather, garland, pleats and sash tails. Everything is allocation-free per frame.
import * as THREE from 'three';
import { Spring, sstep, lerp, clamp01, drift } from './story-sculpt.js';
import { FINGERS, FLUTE_HOLES } from './story-figures.js';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _p = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qA = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const SIDES = ['L', 'R'];

/**
 * Root-space hand orientation from a palm normal P and a finger direction d (bind: fingers -Y, palm towards the body,
 * i.e. palm normal = local -X for the left hand and +X for the right; thumb +Z).
 */
function handQuat(out, P, d, sd) {
  _x.copy(P).multiplyScalar(-sd).normalize();
  _y.copy(d).multiplyScalar(-1);
  _y.addScaledVector(_x, -_y.dot(_x)).normalize();
  _z.crossVectors(_x, _y);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m);
}
const _P = new THREE.Vector3();
const _D = new THREE.Vector3();

const smooth5 = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrapA = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
/** exponential approach that is frame-rate independent */
const approach = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

// Locomotion profiles; the actor blends walk -> skip by `joy` and walk -> dance by the dance pose weight.
const GAITS = {
  walk: { dur: 0.40, lift: 0.045, bob: 0.012, swing: 0.32, lean: 0.06, thresh: 0.85 },
  skip: { dur: 0.30, lift: 0.105, bob: 0.050, swing: 0.75, lean: 0.11, thresh: 0.95 },
  dance: { dur: 0.26, lift: 0.085, bob: 0.024, swing: 0.15, lean: 0.02, thresh: 0.9 },
};

/** Two-axis damped spring (secondary motion). */
export class Spring2 {
  constructor(freq, damp) { this.a = new Spring(freq, damp); this.b = new Spring(freq, damp); }
  step(ta, tb, dt) { this.a.step(ta, dt); this.b.step(tb, dt); }
  get x() { return this.a.x; }
  get y() { return this.b.x; }
}

// one arm pose layer output (preallocated)
class ArmOut {
  constructor() { this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.hasQuat = false; this.pole = new THREE.Vector3(); this.curl = [0, 0, 0, 0, 0]; }
}

/**
 * A story child driven by goals. The director sets, every frame:
 *   goTo(x, y, speed) | stop() | face(yaw)            locomotion (yaw = root rotation.y, see yawOf)
 *   joy (0 calm .. 1 joyful skip), dance (0..1)       blend of locomotion states
 *   pose.<layer> = target weight (flute, clap, reachL, reachR, hold, eat, wave, dance, ropes, rest)
 *   targets.* (scene Vector3s for reach/hold/ropes), lookAt(v | null), face params (smile, open, brows …)
 *   sit(seatScenePos, yaw, height) / stand(), crouch (0..1)
 */
export class ChildActor {
  constructor(fig, { sampler, groundAt = null, name = 'child', seed = 1 } = {}) {
    this.fig = fig;
    this.rig = fig.rig;
    this.k = fig.k;
    this.lm = fig.lm;
    this.name = name;
    this.sampler = sampler;
    this.groundAt = groundAt || ((x, z) => sampler.landHeight(x, -z));
    this.seed = seed;
    this.root = new THREE.Group();
    this.root.name = `dream-story-${name}`;
    this.root.add(fig.mesh);
    // world state (scene coords)
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.vel = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.hasGoal = false;
    this.goalSpeed = 0.7;
    this.faceYaw = null;
    this.turnRate = 3.2;
    // style
    this.joy = 0; this.danceW = 0; this.mood = 0.5;
    this.crouch = 0; this.crouchS = new Spring(2.2, 0.9);
    this.bounce = 0; // idle bounce on the beat (dance / joyful listening)
    this.lean = 0; this.twist = 0; this.sideBend = 0; // extra torso pose from the director (radians)
    this.tribhanga = 0; // the classic three-bend flute stance
    // feet
    const mkFoot = (side) => ({ side, pos: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), yaw: 0, fromYaw: 0, toYaw: 0, planted: true, t: 1, dur: 0.4, lift: 0.05, since: 1, pitch: 0, forced: null });
    this.feet = { L: mkFoot(1), R: mkFoot(-1) };
    this.onFootfall = null; // (actor, side, strength)
    this.force = { side: null, dx: 0, dz: 0, lift: 0 };
    // pelvis
    this.pelvis = new THREE.Vector3();
    this.lat = new Spring(3.0, 0.8); this.bobS = new Spring(5.0, 0.55); this.hipYaw = 0;
    // seating
    this.floorY = -10; this.seated = false; this.seat = new THREE.Vector3(); this.seatYaw = 0; this.seatH = 0.4; this.kick = 0; this.external = false; this.seatPitch = 0;
    this.legDangle = new Spring2(1.4, 0.35);
    // arms
    this.pose = { rest: 1, flute: 0, clap: 0, reachL: 0, reachR: 0, hold: 0, eat: 0, wave: 0, dance: 0, ropes: 0, hips: 0, offer: 0 };
    this.poseW = { ...this.pose };
    this.targets = { reachL: new THREE.Vector3(), reachR: new THREE.Vector3(), hold: new THREE.Vector3(), ropeL: new THREE.Vector3(), ropeR: new THREE.Vector3(), offer: new THREE.Vector3() };
    this.palmDown = { L: true, R: true };
    this.out = { L: [new ArmOut(), new ArmOut()], R: [new ArmOut(), new ArmOut()] };
    this.armSprings = { L: [new Spring(3.2, 0.72), new Spring(3.2, 0.72), new Spring(3.2, 0.72)], R: [new Spring(3.2, 0.72), new Spring(3.2, 0.72), new Spring(3.2, 0.72)] };
    this.armInit = false;
    this.clapT = 0; this.clapRate = 2.0; this.clapPhase = 0; this.onClap = null;
    this.danceU = 0; this.waveT = 0;
    this.fluteNote = -1; this.fluteBreath = 0; this.fingerLift = [0, 0, 0, 0, 0, 0];
    this.butter = { L: 0, R: 0 }; this.butterCheek = 0; this.featherHand = 0;
    this.flutePlace = 'sash'; // 'hands' | 'sash' | 'none'
    // look / face
    this.look = new THREE.Vector3(); this.lookW = 0; this.lookWS = 0;
    this.headYaw = new Spring(2.0, 0.82); this.headPitch = new Spring(2.0, 0.82);
    this.eyeYaw = 0; this.eyePitch = 0; this.sacc = { t: 0, x: 0, y: 0 };
    this.blink = { t: 2 + seed % 3, k: 0, dur: 0.16 };
    this._iq = new THREE.Quaternion();
    this.bias = { smile: 0, open: 1, joy: 0, gaze: 0 };
    this.headTilt = 0; this._nod = 0; this.eatSide = 'R'; this.chew = 0;
    this.face = { smile: 0.35, open: 1, brow: 0, squint: 0, jaw: 0, pucker: 0, laugh: 0 };
    this.faceS = { ...this.face };
    this.gazeCam = 0; this.camPos = null;
    // secondary
    this.sec = {
      hairL: new Spring2(2.1, 0.22), hairR: new Spring2(2.1, 0.22), hairB: new Spring2(1.8, 0.25), earL: new Spring2(3.2, 0.12), earR: new Spring2(3.2, 0.12),
      feather: new Spring2(2.4, 0.18), gar: new Spring2(1.3, 0.28), gar2: new Spring2(1.6, 0.25), pleat: new Spring2(2.2, 0.35), sash: new Spring2(1.8, 0.22), utt: new Spring2(1.5, 0.25),
    };
    this.wind = 0.5;
    this.prevChest = new THREE.Vector3(); this.chestVel = new THREE.Vector3(); this.chestAcc = new THREE.Vector3(); this.secInit = false;
    this.time = 0;
    this.visible = true;
    this.speed = 0;
  }

  // ---- director API ---------------------------------------------------------------------------------------------------
  /** place instantly (scene coords x, z; yaw = root rotation.y) and settle the feet */
  place(x, z, yaw) {
    this.pos.set(x, this.groundAt(x, z), z);
    this.yaw = yaw; this.faceYaw = yaw;
    this.vel.set(0, 0, 0); this.hasGoal = false; this.seated = false; this.external = false;
    for (const f of [this.feet.L, this.feet.R]) {
      this._ideal(f, 0, _v);
      f.pos.copy(_v); f.yaw = yaw; f.planted = true; f.t = 1; f.since = 1;
    }
    this.pelvis.set(0, this.lm.hipH, 0);
    this.armInit = false; this.secInit = false;
    this._sync();
    return this;
  }
  goTo(x, z, speed = 0.7) { this.goal.set(x, 0, z); this.hasGoal = true; this.goalSpeed = speed; }
  stop() { this.hasGoal = false; }
  setFacing(yaw) { this.faceYaw = yaw; }
  faceTo(x, z) { this.faceYaw = Math.atan2(x - this.pos.x, z - this.pos.z); }
  /** look at a point; the vector is kept by reference so a moving target (a head, a lamp) is followed */
  lookAt(v, w = 1) { if (v) this.look = v; this.lookW = v ? w : 0; }
  /** sit with the hips seatH above a seat top (scene point); floorDrop = how far the floor is below the seat top */
  /** Sit on the ground, cross-legged (sukhasana), facing yaw; scenePos = the floor point under the hips. */
  sitFloor(scenePos, yaw) { this.sit(scenePos, yaw, 0.075 * this.k, 0); this.cross = 1; }
  sit(scenePos, yaw, seatH, floorDrop = 10) { this.cross = 0; this.seated = true; this.seat.copy(scenePos); this.seat.y += seatH; this.seatYaw = yaw; this.seatH = seatH; this.floorY = -floorDrop; this.hasGoal = false; }
  /** back to a neutral, standing state (between episodes) */
  reset() {
    for (const key in this.pose) this.pose[key] = 0;
    this.pose.rest = 1;
    Object.assign(this.face, { smile: 0.35, open: 1, brow: 0, squint: 0, jaw: 0, pucker: 0, laugh: 0 });
    this.joy = 0; this.danceW = 0; this.crouch = 0; this.lean = 0; this.twist = 0; this.sideBend = 0; this.tribhanga = 0; this.bounce = 0;
    this.gazeCam = 0; this.kick = 0; this.butter.L = 0; this.butter.R = 0; this.butterCheek = 0; this.featherHand = 0; this.flutePlace = 'sash'; this.lookW = 0; this.headTilt = 0; this._nod = 0;
    this.chew = 0; this.eatSide = 'R'; this.cross = 0; this.seated = false; this.external = false; this.seatPitch = 0; this.fingerLift.fill(0); this.force.side = null; this.wind = this.windBase ?? 0.5;
  }
  stand() { this.seated = false; for (const f of [this.feet.L, this.feet.R]) { this._ideal(f, 0, f.pos); f.pos.y = this.groundAt(f.pos.x, f.pos.z); f.planted = true; f.t = 1; } }
  /** force a step of one foot (dance): offsets in the actor's local frame (metres) */
  step(side, dx = 0, dz = 0, lift = 0.08) { this.force.side = side; this.force.dx = dx; this.force.dz = dz; this.force.lift = lift; }

  _ideal(f, lead, out) {
    // stance spot under the hip, led by the velocity so the foot lands ahead of the body
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const w = this.lm.hipW * 1.05 * f.side;
    out.set(this.pos.x + c * w, 0, this.pos.z - s * w);
    out.x += this.vel.x * lead; out.z += this.vel.z * lead;
    out.y = this.groundAt(out.x, out.z);
    return out;
  }
  toLocal(v, out) {
    if (this.external) return out.copy(v).sub(this.pos).applyQuaternion(this._iq);
    const dx = v.x - this.pos.x, dz = v.z - this.pos.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return out.set(dx * c - dz * s, v.y - this.pos.y, dx * s + dz * c);
  }

  // ---- per frame ------------------------------------------------------------------------------------------------------
  update(dt, t) {
    this.time = t;
    if (dt <= 0) return;
    dt = Math.min(dt, 1 / 20);
    const rig = this.rig, k = this.k, lm = this.lm;
    const g = this._gait();
    if (this.seated) this._updateSeated(dt, t);
    else this._updateLocomotion(dt, t, g);
    // pose weights ease in/out (critically damped feel through two-stage smoothing)
    let others = 0;
    for (const key in this.pose) {
      if (key === 'rest') continue;
      this.poseW[key] = approach(this.poseW[key], this.pose[key], 4.2, dt);
      others += this.poseW[key];
    }
    this.poseW.rest = Math.max(0, 1 - others);
    this.root.position.copy(this.pos);
    if (!this.external) this.root.quaternion.setFromAxisAngle(UP, this.yaw);
    else this._iq.copy(this.root.quaternion).invert();
    // torso
    this._torso(dt, t, g);
    // legs
    if (this.seated) this._legsSeated(dt, t); else this._legs(dt, t);
    // head, face, arms, secondary
    this._head(dt, t);
    this._arms(dt, t, g);
    this._face(dt, t);
    this._secondary(dt, t);
    void rig; void k; void lm;
  }

  _gait() {
    const a = GAITS.walk, b = GAITS.skip, d = GAITS.dance, j = clamp01(this.joy + this.bias.joy), dw = clamp01(this.danceW);
    const G = this._G || (this._G = {});
    for (const key in a) G[key] = lerp(lerp(a[key], b[key], j), d[key], dw);
    return G;
  }

  _updateLocomotion(dt, t, G) {
    const k = this.k;
    // desired velocity
    let speed = 0;
    if (this.hasGoal) {
      _v.set(this.goal.x - this.pos.x, 0, this.goal.z - this.pos.z);
      const d = _v.length();
      if (d > 0.04) {
        speed = Math.min(this.goalSpeed, d * 1.6 + 0.05);
        _v.multiplyScalar(speed / d);
      } else { _v.set(0, 0, 0); this.hasGoal = false; }
    } else _v.set(0, 0, 0);
    // accelerate (anticipation into motion, ease out of it)
    const acc = 2.4 * k;
    _w.copy(_v).sub(this.vel);
    const dl = _w.length();
    if (dl > acc * dt) _w.multiplyScalar((acc * dt) / dl);
    this.vel.add(_w);
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    this.pos.y = this.groundAt(this.pos.x, this.pos.z);
    // heading: along the motion, otherwise the requested facing
    let want = this.yaw;
    if (this.speed > 0.12) want = Math.atan2(this.vel.x, this.vel.z);
    else if (this.faceYaw !== null) want = this.faceYaw;
    const da = wrapA(want - this.yaw);
    const maxTurn = this.turnRate * dt;
    this.yaw = wrapA(this.yaw + Math.max(-maxTurn, Math.min(maxTurn, da * Math.min(1, dt * 6))));
    // step planner
    const L = this.feet.L, R = this.feet.R;
    for (let fi = 0; fi < 2; fi++) {
      const f = fi ? R : L;
      if (f.planted) { f.since += dt; continue; }
      f.t += dt / f.dur;
      const s = Math.min(1, f.t), e = smooth5(s);
      f.pos.lerpVectors(f.from, f.to, e);
      f.pos.y += f.lift * Math.pow(Math.sin(Math.PI * s), 0.85);
      f.yaw = f.fromYaw + wrapA(f.toYaw - f.fromYaw) * e;
      // toe-off then heel strike
      f.pitch = -0.55 * Math.pow(1 - s, 3) * (s < 0.4 ? 1 : 0) + 0.32 * sstep(0.45, 0.9, s) * sstep(1.0, 0.92, s);
      if (f.t >= 1) {
        f.planted = true; f.since = 0; f.pitch = 0; f.pos.copy(f.to);
        this.bobS.v -= 0.25 * (0.6 + this.joy + this.danceW); // impact: the body settles into the planted foot
        this.onFootfall?.(this, f.side, 0.5 + 0.5 * Math.min(1, f.lift / 0.08));
      }
    }
    const moving = this.speed > 0.05;
    const lead = G.dur * 0.62;
    if (L.planted && R.planted) {
      let pick = null;
      if (this.force.side) {
        pick = this.force.side === 'L' ? L : R;
        const c = Math.cos(this.yaw), s = Math.sin(this.yaw), lx = this.lm.hipW * 1.05 * pick.side + this.force.dx, lz = this.force.dz;
        pick.to.set(this.pos.x + c * lx + s * lz, 0, this.pos.z - s * lx + c * lz);
        pick.to.y = this.groundAt(pick.to.x, pick.to.z);
        pick.lift = this.force.lift * k;
        this.force.side = null;
      } else {
        const eL = this._ideal(L, lead, _a).distanceTo(L.pos) + Math.abs(wrapA(this.yaw - L.yaw)) * 0.12;
        const eR = this._ideal(R, lead, _b).distanceTo(R.pos) + Math.abs(wrapA(this.yaw - R.yaw)) * 0.12;
        const thresh = moving ? Math.max(0.05, this.speed * G.dur * G.thresh) : 0.075 * k;
        const minStance = moving ? 0.02 : 0.18;
        if (Math.max(eL, eR) > thresh) {
          pick = eL >= eR ? L : R;
          const other = pick === L ? R : L;
          if (other.since < minStance) pick = null;
        }
        if (pick) { pick.to.copy(pick === L ? _a : _b); pick.lift = G.lift * k * (moving ? 1 : 0.6); }
      }
      if (pick) {
        pick.planted = false; pick.t = 0; pick.from.copy(pick.pos); pick.fromYaw = pick.yaw; pick.toYaw = this.yaw;
        pick.dur = G.dur * (moving ? 1 : 1.15);
      }
    }
  }

  _updateSeated(dt, t) {
    if (!this.external) { this.pos.copy(this.seat); this.pos.y -= this.seatH; this.yaw = this.seatYaw; }
    this.vel.set(0, 0, 0); this.speed = 0;
  }

  _torso(dt, t, G) {
    const rig = this.rig, k = this.k, lm = this.lm;
    const L = this.feet.L, R = this.feet.R;
    const breath = Math.sin(t * (1.35 + 0.25 * this.joy) + this.seed) * 0.5 + 0.5;
    const swingFoot = !L.planted ? L : !R.planted ? R : null;
    const s = swingFoot ? Math.min(1, swingFoot.t) : 0;
    // weight over the stance foot
    let latTarget = 0;
    if (!this.seated) {
      this.toLocal(L.pos, _a); this.toLocal(R.pos, _b);
      if (swingFoot) latTarget = (swingFoot === L ? _b.x : _a.x) * 0.45 * (1 - 0.6 * this.joy);
      else latTarget = (_a.x + _b.x) * 0.5;
      this.hipYaw = approach(this.hipYaw, Math.max(-0.25, Math.min(0.25, (_a.z - _b.z) * 0.9)), 10, dt);
    } else this.hipYaw = approach(this.hipYaw, 0, 6, dt);
    this.lat.step(latTarget, dt);
    const bobT = swingFoot ? G.bob * k * Math.sin(Math.PI * s) : 0;
    this.bobS.step(bobT, dt);
    const cr = this.crouchS.step(this.crouch, dt);
    const danceBob = this.bounce * 0.018 * k * (0.5 - 0.5 * Math.cos(t * this.clapRate * TAU));
    if (this.seated) this.pelvis.set(0, this.seatH, 0);
    else this.pelvis.set(this.lat.x, lm.hipH * (1 - 0.40 * cr) + this.bobS.x - danceBob, -0.02 * cr * k);
    // keep both ankles reachable: lower the pelvis rather than over-stretch a leg
    if (!this.seated) {
      const reach = lm.legLen * 0.975;
      for (let li = 0; li < 2; li++) {
        const loc = li ? _b : _a;
        const hx = this.pelvis.x + Math.sign(loc.x || 1) * lm.hipW, dy = this.pelvis.y - 0.03 * k - (loc.y + lm.ankleH), dx = loc.x - hx, dz = loc.z - this.pelvis.z;
        const h2 = reach * reach - dx * dx - dz * dz;
        if (h2 > 0 && dy > Math.sqrt(h2)) this.pelvis.y -= dy - Math.sqrt(h2);
      }
    }
    const hips = rig.hips;
    hips.bone.position.copy(this.pelvis);
    const roll = swingFoot && !this.seated ? -swingFoot.side * 0.045 * Math.sin(Math.PI * s) : 0;
    const lean = (this.seated ? 0.02 : G.lean * Math.min(1, this.speed / 1.0)) + this.lean + 0.25 * cr;
    hips.bone.rotation.set(lean * 0.35 + this.seatPitch, this.hipYaw + this.tribhanga * 0.12, roll + this.tribhanga * 0.07);
    const sway = drift(t * 0.5, this.seed) * (0.6 + 0.4 * this.mood);
    rig.spine.bone.rotation.set(lean * 0.35 + 0.01 + breath * 0.006, -this.hipYaw * 0.5 + this.twist * 0.4, -roll * 0.6 + this.sideBend * 0.4 + sway * 0.012 - this.tribhanga * 0.10);
    rig.chest.bone.rotation.set(lean * 0.3 - 0.02 - breath * 0.012, -this.hipYaw * 0.6 + this.twist * 0.6, -roll * 0.4 + this.sideBend * 0.6 + sway * 0.008 + this.tribhanga * 0.06);
    rig.chest.bone.scale.set(1 + breath * 0.008, 1, 1 + breath * 0.012);
    rig.calc(hips); rig.calc(rig.spine); rig.calc(rig.chest);
  }

  _legs(dt) {
    const rig = this.rig, lm = this.lm;
    for (const side of SIDES) {
      const f = this.feet[side];
      const th = rig['thigh' + side], sh = rig['shin' + side], ft = rig['foot' + side], toe = rig['toe' + side];
      this.toLocal(f.pos, _p);
      const fy = wrapA(f.yaw - this.yaw);
      // ankle above the sole, rolled with the toe-off / heel-strike pitch
      _p.y += lm.ankleH * Math.cos(f.pitch) + Math.max(0, -f.pitch) * 0.05 * this.k;
      _p.z += Math.sin(-f.pitch) * 0.02 * this.k;
      rig.calc(th);
      // knee points along the foot, a little outward
      _c.set(Math.sin(fy) + f.side * 0.12, 0.05, Math.cos(fy)).normalize();
      rig.ik(th, sh, ft, _p, _c, -1);
      _e.set(-f.pitch, fy, 0, 'YXZ');
      _q.setFromEuler(_e);
      rig.setWorldQuat(ft, _q);
      // toes stay flat on toe-off
      toe.bone.rotation.set(f.pitch < 0 ? f.pitch * 0.9 : 0, 0, 0);
      rig.calc(toe);
    }
  }

  _legsSeated(dt, t) {
    const rig = this.rig, k = this.k, lm = this.lm;
    this.legDangle.step(-this.seatPitch * 1.2 + this.kick * 0.25 * Math.sin(t * 3.2), this.kick * 0.2 * Math.sin(t * 3.2 + 1.3), dt);
    for (const side of SIDES) {
      const sd = side === 'L' ? 1 : -1;
      const th = rig['thigh' + side], sh = rig['shin' + side], ft = rig['foot' + side], toe = rig['toe' + side];
      rig.calc(th);
      if (this.cross) {
        // cross-legged: knees fall open to the sides, each foot tucked in front of the other shin
        const thL = lm.thighLen ?? 0.2 * k;
        _p.set(-sd * 0.045 * k, lm.ankleH * 0.9, th.wp.z + thL * 0.78 + sd * 0.018 * k);
        _c.set(sd * 1.0, 0.9, 0.2).normalize();
        rig.ik(th, sh, ft, _p, _c, -1);
        _e.set(0.25, -sd * 1.15, sd * 0.55, 'YXZ');
        _q.setFromEuler(_e);
        rig.setWorldQuat(ft, _q);
        toe.bone.rotation.set(0, 0, 0);
        rig.calc(toe);
        continue;
      }
      const kick = this.kick * Math.sin(t * 3.4 + (sd > 0 ? 0 : Math.PI)) * 0.07 * k;
      const thighL = lm.thighLen ?? 0.228 * k, shinL = lm.shinLen ?? 0.214 * k;
      const knee = _a.set(th.wp.x + sd * 0.012 * k, th.wp.y + 0.01 * k, th.wp.z + thighL * 0.97);
      _p.set(knee.x + sd * 0.004 * k, knee.y - shinL * Math.cos(0.15 + this.legDangle.x + kick * 2), knee.z + shinL * Math.sin(0.15 + this.legDangle.x) + kick);
      _p.y = Math.max(_p.y, this.floorY + lm.ankleH + 0.01 * k); // never through the floor under the seat
      _c.set(sd * 0.1, 0.4, 1).normalize();
      rig.ik(th, sh, ft, _p, _c, -1);
      _e.set(0.35 + this.legDangle.x * 0.5 + kick * 3, sd * 0.12, 0, 'YXZ');
      _q.setFromEuler(_e);
      rig.setWorldQuat(ft, _q);
      toe.bone.rotation.set(0, 0, 0);
      rig.calc(toe);
    }
  }

  _head(dt, t) {
    const rig = this.rig;
    rig.calc(rig.neck);
    // desired gaze in the actor frame
    this.lookWS = approach(this.lookWS, this.lookW, 3, dt);
    let yaw = 0, pitch = 0;
    const gaze = Math.max(this.gazeCam, this.bias.gaze);
    const wantCam = gaze > 0.01 && this.camPos;
    if (this.lookWS > 0.01 || wantCam) {
      if (this.lookWS > 0.01) this.toLocal(this.look, _v); else _v.set(0, 0, 1);
      if (wantCam) { this.toLocal(this.camPos, _w); _v.lerp(_w, this.lookWS > 0.01 ? gaze : 1); }
      _v.sub(rig.neck.wp);
      _v.y -= 0.06 * this.k;
      const h = Math.hypot(_v.x, _v.z);
      yaw = Math.atan2(_v.x, _v.z);
      pitch = Math.atan2(_v.y, h);
      const w = Math.max(this.lookWS, gaze);
      yaw = Math.max(-1.15, Math.min(1.15, yaw)) * w; pitch = Math.max(-0.55, Math.min(0.45, pitch)) * w;
    }
    // a big head turn comes with a blink
    if (Math.abs(yaw - this.headYaw.x) > 0.55 && this.blink.k <= 0) this._startBlink(0.14);
    const hy = this.headYaw.step(yaw, dt), hp = this.headPitch.step(pitch, dt);
    // eyes lead: they jump to the target (saccade) while the head catches up
    this.sacc.t -= dt;
    if (this.sacc.t <= 0) { const r = Math.sin(t * 12.9898 + this.seed) * 43758.5453; const f = r - Math.floor(r); this.sacc.t = 0.5 + f * 1.6; this.sacc.x = (f - 0.5) * 0.10; this.sacc.y = (((f * 7.3) % 1) - 0.5) * 0.06; }
    this.eyeYaw = approach(this.eyeYaw, Math.max(-0.42, Math.min(0.42, yaw - hy + this.sacc.x)), 22, dt);
    this.eyePitch = approach(this.eyePitch, Math.max(-0.30, Math.min(0.28, pitch - hp + this.sacc.y)), 22, dt);
    const nod = this._nod || 0;
    rig.neck.bone.rotation.set(-hp * 0.35 + 0.04, hy * 0.35, 0);
    rig.calc(rig.neck);
    rig.head.bone.rotation.set(-hp * 0.65 - 0.02 + nod, hy * 0.65, this.headTilt || 0);
    rig.calc(rig.head);
  }

  _startBlink(dur = 0.16) { this.blink.k = 1e-6; this.blink.dur = dur; }

  _face(dt, t) {
    const rig = this.rig, k = this.k, F = this.face, S = this.faceS;
    for (const key in F) S[key] = approach(S[key], F[key], 7, dt);
    // blink
    const b = this.blink;
    if (b.k > 0) { b.k += dt / b.dur; if (b.k >= 1) b.k = 0; } else { b.t -= dt; if (b.t <= 0) { this._startBlink(0.13 + (this.seed % 3) * 0.02); b.t = 2.2 + 3.5 * (0.5 + 0.5 * Math.sin(t * 1.7 + this.seed * 3.1)); } }
    const blinkC = b.k > 0 ? Math.sin(Math.PI * Math.min(1, b.k)) : 0;
    const open = Math.min(1.15, clamp01(S.open) * this.bias.open) * (1 - blinkC);
    // laugh: an open, delighted mouth (jaw drops, corners lift and widen, cheeks push the lower lids up)
    const lg = S.laugh || 0;
    const smile = Math.max(-0.3, Math.min(1.5, S.smile + this.bias.smile + 0.7 * lg));
    for (const side of SIDES) {
      const sd = side === 'L' ? 1 : -1;
      rig['eye' + side].bone.rotation.set(-this.eyePitch, this.eyeYaw, 0);
      // the upper lid follows the gaze down and closes; the lower lid rises with a smile or a squint
      const close = (1 - open) * 0.95 + Math.max(0, -this.eyePitch) * 0.2 + S.squint * 0.12 + smile * 0.04 + lg * 0.09 - 0.10 * open; // wide-open baby eyes
      rig['lidU' + side].bone.rotation.set(close, this.eyeYaw * 0.2, 0);
      rig['lidL' + side].bone.rotation.set(-(S.squint * 0.30 + smile * 0.12 + lg * 0.17) * (1 - blinkC * 0.5) + Math.max(0, this.eyePitch) * -0.1, 0, 0);
      rig['glint' + side].bone.scale.setScalar(Math.max(0.001, sstep(0.25, 0.6, open)));
      const br = rig['brow' + side];
      br.bone.position.copy(br.rest);
      br.bone.position.y += (S.brow * 0.0030 + smile * 0.0008 + lg * 0.0012) * k;
      br.bone.rotation.set(0, 0, sd * (S.brow * 0.08 - S.squint * 0.05));
      const mc = rig['mouth' + side];
      mc.bone.position.copy(mc.rest);
      mc.bone.position.x += sd * (smile * 0.0012 + lg * 0.0026 - S.pucker * 0.0022) * k;
      mc.bone.position.y += (smile * 0.0042 - S.jaw * 0.002 + lg * 0.0016) * k; // the cheeks ride the corners up
      mc.bone.position.z += (-smile * 0.0012 + S.pucker * 0.0012) * k;
    }
    rig.jaw.bone.rotation.set(S.jaw * 0.22 + lg * 0.27, 0, 0);
  }

  // ---- arms ----------------------------------------------------------------------------------------------------------------
  _arms(dt, t, G) {
    const rig = this.rig, k = this.k;
    const W = this.poseW;
    for (const side of SIDES) {
      const sd = side === 'L' ? 1 : -1;
      const ua = rig['uarm' + side], fa = rig['farm' + side], hd = rig['hand' + side];
      rig.calc(ua);
      // accumulate the weighted pose layers
      const acc = this.out[side][0], tmp = this.out[side][1];
      acc.pos.set(0, 0, 0); acc.pole.set(0, 0, 0); for (let i = 0; i < 5; i++) acc.curl[i] = 0;
      let wq = 0, wsum = 0, qInit = false;
      for (const key in W) {
        const w = W[key];
        if (w < 0.002) continue;
        tmp.hasQuat = false;
        this._pose(key, side, sd, tmp, t, G);
        acc.pos.addScaledVector(tmp.pos, w); acc.pole.addScaledVector(tmp.pole, w);
        for (let i = 0; i < 5; i++) acc.curl[i] += tmp.curl[i] * w;
        wsum += w;
        if (tmp.hasQuat) {
          if (!qInit) { acc.quat.copy(tmp.quat); qInit = true; wq = w; } else { wq += w; acc.quat.slerp(tmp.quat, w / wq); }
        }
      }
      if (wsum < 1e-4) continue;
      acc.pos.multiplyScalar(1 / wsum); acc.pole.multiplyScalar(1 / wsum);
      for (let i = 0; i < 5; i++) acc.curl[i] /= wsum;
      // arcs: while a layer is changing, swing the hand out and up a little rather than cutting the straight line
      let change = 0;
      for (const key in W) if (key !== 'rest') change += Math.abs(this.pose[key] - W[key]) * W[key] * 4 * (1 - W[key]);
      acc.pos.x += sd * 0.04 * k * Math.min(1, change); acc.pos.y += 0.03 * k * Math.min(1, change);
      // hand spring only while not on the flute (exact contact there)
      const sp = this.armSprings[side];
      const exact = W.flute + W.ropes + W.reachL * (side === 'L' ? 1 : 0) + W.reachR * (side === 'R' ? 1 : 0) + W.clap;
      if (!this.armInit) { sp[0].x = acc.pos.x; sp[1].x = acc.pos.y; sp[2].x = acc.pos.z; sp[0].v = sp[1].v = sp[2].v = 0; }
      sp[0].step(acc.pos.x, dt); sp[1].step(acc.pos.y, dt); sp[2].step(acc.pos.z, dt);
      const ex = clamp01(exact);
      _p.set(lerp(sp[0].x, acc.pos.x, ex), lerp(sp[1].x, acc.pos.y, ex), lerp(sp[2].x, acc.pos.z, ex));
      rig.ik(ua, fa, hd, _p, acc.pole.normalize(), 1);
      // hand orientation: follow the forearm for the relaxed share, the layers' explicit orientation otherwise
      _q2.copy(fa.wq);
      _e.set(0.10, 0, sd * -0.12); _qA.setFromEuler(_e); _q2.multiply(_qA);
      if (qInit) _q2.slerp(acc.quat, Math.min(1, wq / wsum));
      rig.setWorldQuat(hd, _q2);
      // fingers
      for (let i = 0; i < 5; i++) {
        const fb = rig[FINGERS[i] + side];
        if (i === 0) fb.bone.rotation.set(0, sd * -acc.curl[0] * 0.6, sd * acc.curl[0] * 0.5);
        else fb.bone.rotation.set(0, 0, -sd * acc.curl[i] * 1.25);
      }
      rig.calc(hd);
    }
    this.armInit = true;
    // flute: in the hands, tucked in the sash, or hidden
    this._flute();
    // butter
    for (const side of SIDES) rig['butter' + side].bone.scale.setScalar(Math.max(0.001, this.butter[side]));
    rig.butterC.bone.scale.setScalar(Math.max(0.001, this.butterCheek));
    rig.featherH.bone.scale.setScalar(Math.max(0.001, this.featherHand));
  }

  /** shoulder-relative helper: world (actor-local) shoulder position of a side */
  _pose(key, side, sd, o, t, G) {
    const rig = this.rig, k = this.k, lm = this.lm;
    const sh = rig['uarm' + side].wp;
    const curl = o.curl;
    o.pole.set(sd * 0.55, -0.35, -0.75);
    switch (key) {
      case 'rest': {
        // natural arm swing against the legs, more with joy; elbows soften
        const fL = this.feet.L, fR = this.feet.R;
        this.toLocal(fL.pos, _a); this.toLocal(fR.pos, _b);
        const legPhase = (side === 'L' ? _b.z - _a.z : _a.z - _b.z) / (0.3 * k);
        const sw = Math.max(-1, Math.min(1, legPhase)) * G.swing * Math.min(1, this.speed / 0.6 + 0.05) + drift(t * 0.4, this.seed + (sd > 0 ? 3 : 7)) * 0.03;
        const L = lm.armLen * 0.93;
        o.pos.set(sh.x + sd * (0.025 + 0.02 * this.joy) * k, sh.y - L * Math.cos(sw), sh.z + L * Math.sin(sw) + 0.02 * k);
        if (this.seated) { o.pos.set(sd * 0.085 * k, this.seatH + 0.02 * k, 0.09 * k); o.pole.set(sd * 0.6, -0.2, -0.8); }
        curl[0] = 0.2; curl[1] = 0.15; curl[2] = 0.22; curl[3] = 0.28; curl[4] = 0.32;
        break;
      }
      case 'flute': {
        // both hands behind and under the flute, fingers curling over the top onto the holes
        const F = this._fluteFrame();
        const along = side === 'R' ? 0.226 : 0.150; // grip centres along the flute from the blow hole
        // seen from the front: the backs of the hands, fingers lying forward over the top of the flute onto the holes,
        // palms facing down towards it, thumbs underneath
        _P.copy(F.y).multiplyScalar(-0.80).addScaledVector(F.z, -0.45).normalize();
        _D.copy(F.z).multiplyScalar(-0.85).addScaledVector(F.y, -0.30).normalize();
        handQuat(o.quat, _P, _D, sd); o.hasQuat = true;
        o.pos.copy(F.o).addScaledVector(F.x, along * k).addScaledVector(_D, -0.058 * k).addScaledVector(F.y, 0.020 * k);
        o.pole.set(sd * 0.7, -0.6, -0.3);
        // fingering: three holes per hand, lifted by the note being played
        const base = side === 'L' ? 0 : 3;
        curl[0] = 0.55;
        for (let i = 1; i <= 3; i++) curl[i] = 0.95 - this.fingerLift[base + i - 1] * 0.6;
        curl[4] = 0.6;
        break;
      }
      case 'clap': {
        // anticipation: hands open wide, then snap together on the beat, rebound softly
        const ph = this.clapPhase; // 0..1, contact at 0
        const open = ph < 0.62 ? sstep(0, 0.62, ph) : 1 - smooth5((ph - 0.62) / 0.38);
        const gap = 0.010 + 0.10 * open;
        _P.set(-sd, 0, 0); _D.set(0, 0.55, 0.85).normalize();
        handQuat(o.quat, _P, _D, sd); o.hasQuat = true;
        o.pos.set(sd * gap * k, rig.chest.wp.y + (0.0 + 0.03 * open) * k, rig.chest.wp.z + 0.15 * k).addScaledVector(_D, -0.045 * k);
        o.pole.set(sd * 0.8, -0.5, -0.2);
        curl[0] = 0.1; curl[1] = 0.05; curl[2] = 0.05; curl[3] = 0.08; curl[4] = 0.1;
        break;
      }
      case 'reachL': case 'reachR': {
        const mine = (key === 'reachL') === (side === 'L');
        if (!mine) { this._pose('rest', side, sd, o, t, G); return; }
        // palm down onto the target (a calf's back, the swing seat, the pot's rim), fingers along the reach
        this.toLocal(this.targets[key], o.pos);
        _D.set(o.pos.x - sh.x, 0, o.pos.z - sh.z).normalize(); _D.y = -0.25; _D.normalize();
        _P.set(0, -1, 0);
        handQuat(o.quat, _P, _D, sd); o.hasQuat = true;
        o.pos.addScaledVector(_D, -0.048 * k); o.pos.y += 0.012 * k;
        o.pole.set(sd * 0.6, -0.6, -0.5);
        curl[0] = 0.15; curl[1] = 0.22; curl[2] = 0.25; curl[3] = 0.28; curl[4] = 0.32;
        break;
      }
      case 'hold': case 'offer': {
        // both hands cupped together in front (a leaf lamp, a ball of butter offered to a calf)
        this.toLocal(this.targets[key], o.pos);
        _P.set(-sd * 0.35, 1, 0).normalize(); _D.set(-sd * 0.35, 0, 1).normalize();
        handQuat(o.quat, _P, _D, sd); o.hasQuat = true;
        o.pos.x += sd * 0.030 * k; o.pos.y -= 0.010 * k;
        o.pos.addScaledVector(_D, -0.045 * k);
        o.pole.set(sd * 0.7, -0.7, -0.2);
        curl[0] = 0.3; curl[1] = 0.35; curl[2] = 0.38; curl[3] = 0.42; curl[4] = 0.45;
        break;
      }
      case 'eat': {
        // the right hand comes up to the mouth with a lump of butter, the other rests
        if (side !== this.eatSide) { this._pose(this.seated ? 'hips' : 'rest', side, sd, o, t, G); return; }
        _v.set(-sd * 0.012 * k, -0.105 * k, 0.085 * k).applyQuaternion(rig.head.wq);
        o.pos.copy(rig.head.wp).add(_v);
        _P.set(-sd * 0.3, 0.2, -1).applyQuaternion(rig.head.wq).normalize(); _D.set(-sd * 0.25, 1, 0.2).normalize();
        handQuat(o.quat, _P, _D, sd); o.hasQuat = true;
        o.pos.addScaledVector(_D, -0.04 * k);
        o.pole.set(sd * 0.7, -0.6, -0.3);
        curl[0] = 0.5; curl[1] = 0.6; curl[2] = 0.62; curl[3] = 0.65; curl[4] = 0.7;
        break;
      }
      case 'wave': {
        // one hand raised, waving from the wrist (calling the calves on)
        if (side === 'L') { this._pose('rest', side, sd, o, t, G); return; }
        const wv = Math.sin(t * 7.0);
        _P.set(wv * 0.45, 0, 1).normalize(); _D.set(-wv * 0.2 - 0.15, 1, 0.1).normalize();
        handQuat(o.quat, _P, _D, sd); o.hasQuat = true;
        o.pos.set(sh.x - 0.03 * k, sh.y + 0.10 * k, sh.z + 0.10 * k).addScaledVector(_D, -0.04 * k);
        o.pole.set(-0.9, -0.3, -0.3);
        curl[0] = 0.1; curl[1] = 0.05; curl[2] = 0.05; curl[3] = 0.08; curl[4] = 0.1;
        break;
      }
      case 'dance': {
        // expressive classical arms: four keyed shapes the dance phrase moves between
        const u = this.danceU;
        const i0 = ((Math.floor(u) % 4) + 4) % 4, i1 = (i0 + 1) % 4, f = smooth5(u - Math.floor(u));
        const A = DANCE_ARMS[i0][side], Bk = DANCE_ARMS[i1][side];
        o.pos.set(sh.x + lerp(A[0], Bk[0], f) * k, sh.y + lerp(A[1], Bk[1], f) * k, sh.z + lerp(A[2], Bk[2], f) * k);
        _P.set(lerp(A[3], Bk[3], f), lerp(A[4], Bk[4], f), lerp(A[5], Bk[5], f)).normalize();
        _D.set(lerp(A[6], Bk[6], f), lerp(A[7], Bk[7], f), lerp(A[8], Bk[8], f)).normalize();
        handQuat(o.quat, _P, _D, sd); o.hasQuat = true;
        o.pos.addScaledVector(_D, -0.03 * k);
        o.pole.set(sd * 0.8, -0.3, -0.4);
        curl[0] = 0.0; curl[1] = -0.1; curl[2] = 0.05; curl[3] = 0.18; curl[4] = 0.30;
        break;
      }
      case 'ropes': {
        // fists round the swing ropes
        this.toLocal(side === 'L' ? this.targets.ropeL : this.targets.ropeR, o.pos);
        _P.set(-sd, 0, 0.2).normalize(); _D.set(0, 0.2, 1).normalize();
        handQuat(o.quat, _P, _D, sd); o.hasQuat = true;
        o.pos.addScaledVector(_D, -0.035 * k); o.pos.x += sd * 0.012 * k;
        o.pole.set(sd * 0.7, -0.5, -0.4);
        curl[0] = 0.7; curl[1] = 0.9; curl[2] = 0.95; curl[3] = 0.95; curl[4] = 0.95;
        break;
      }
      case 'hips': {
        // hands resting on the hips / knees (seated)
        if (this.seated) o.pos.set(sd * 0.075 * k, this.seatH + 0.015 * k, 0.16 * k);
        else o.pos.set(sd * 0.115 * k, lm.hipH + 0.04 * k, 0.02 * k);
        o.pole.set(sd * 1, -0.2, -0.5);
        curl[0] = 0.2; curl[1] = 0.2; curl[2] = 0.25; curl[3] = 0.3; curl[4] = 0.3;
        break;
      }
      default: this._pose('rest', side, sd, o, t, G);
    }
  }

  /** flute frame in actor space: origin at the blow hole (at the lips), x towards the far end (to the right hand) */
  _fluteFrame() {
    const F = this._F || (this._F = { o: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() });
    const head = this.rig.head, k = this.k;
    // lips in head-bone space (bind offsets)
    const lips = this.lm.lips, hb = head.bind;
    F.o.set(lips[0] - hb.x, lips[1] - hb.y, lips[2] - hb.z).applyQuaternion(head.wq).add(head.wp);
    // the flute runs to the character's right (-x), angled down and slightly forward
    F.x.set(-0.965, -0.20, 0.17).normalize().applyQuaternion(head.wq);
    F.y.set(0, 1, 0).applyQuaternion(head.wq); F.y.addScaledVector(F.x, -F.y.dot(F.x)).normalize();
    F.z.crossVectors(F.x, F.y);
    // blow hole sits just at the lower lip, the flute a touch in front of the chin
    F.o.addScaledVector(F.y, -0.006 * k).addScaledVector(F.z, 0.010 * k);
    return F;
  }

  _flute() {
    const rig = this.rig, fl = rig.flute, k = this.k;
    if (!fl) return;
    const w = this.poseW.flute;
    if (this.flutePlace === 'none') { fl.bone.scale.setScalar(0.001); return; }
    fl.bone.scale.setScalar(1);
    // tucked: diagonally into the sash at the left hip (blow hole end up)
    // bone space: the flute runs along +Z (blow hole at the origin), finger holes on +Y: X = holes x run
    _p.set(0.075 * k, -0.035 * k, 0.108 * k); // hips space: blow-hole end tucked in the sash at the left hip
    _D.set(-0.28, 0.95, 0.10).normalize(); _P.set(0, 0, 1); _P.addScaledVector(_D, -_P.dot(_D)).normalize();
    _x.crossVectors(_P, _D); _m.makeBasis(_x, _P, _D); _q.setFromRotationMatrix(_m);
    _q2.copy(_q); _q.copy(rig.hips.wq).multiply(_q2); _p.applyQuaternion(rig.hips.wq).add(rig.hips.wp);
    if (w > 0.02 && this.flutePlace === 'hands') {
      const F = this._fluteFrame();
      // bone +Z along F.x (towards the far end), +Y = holes up = F.y
      _x.crossVectors(F.y, F.x).normalize();
      _m.makeBasis(_x, F.y, F.x); _q2.setFromRotationMatrix(_m);
      const hw = sstep(0.55, 0.95, w);
      _p.lerp(F.o, hw); _q.slerp(_q2, hw);
    }
    // to hips space
    _qA.copy(rig.hips.wq).invert();
    fl.bone.quaternion.copy(_qA).multiply(_q);
    fl.bone.position.copy(_p).sub(rig.hips.wp).applyQuaternion(_qA);
    rig.calc(fl);
  }

  _secondary(dt, t) {
    const rig = this.rig, s = this.sec, k = this.k;
    // chest acceleration in actor space (inertia for the dangling things)
    _v.copy(rig.chest.wp).applyQuaternion(this.root.quaternion).add(this.pos);
    if (!this.secInit) { this.prevChest.copy(_v); this.chestVel.set(0, 0, 0); this.secInit = true; }
    _w.copy(_v).sub(this.prevChest).multiplyScalar(1 / dt);
    this.chestAcc.copy(_w).sub(this.chestVel).multiplyScalar(1 / dt);
    this.chestVel.copy(_w); this.prevChest.copy(_v);
    // into actor frame
    const c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    const ax = Math.max(-12, Math.min(12, this.chestAcc.x * c - this.chestAcc.z * sn)), az = Math.max(-12, Math.min(12, this.chestAcc.x * sn + this.chestAcc.z * c)), ay = Math.max(-12, Math.min(12, this.chestAcc.y));
    const wind = this.wind;
    const gust = (drift(t * 1.3, this.seed + 9) * 0.6 + drift(t * 3.1, this.seed + 4) * 0.4) * wind;
    // head-carried things lag the head's own turn
    const hy = rig.head.bone.rotation.y + rig.neck.bone.rotation.y, hz = rig.head.bone.rotation.z, hx = rig.head.bone.rotation.x;
    const lean = rig.spine.bone.rotation.z + rig.chest.bone.rotation.z + rig.hips.bone.rotation.z;
    const pitch = rig.spine.bone.rotation.x + rig.chest.bone.rotation.x + rig.hips.bone.rotation.x;
    s.hairL.step(-hx * 0.5 - pitch * 0.4 + az * 0.012 + gust * 0.10, -hz * 0.6 - lean * 0.5 + ax * 0.012 + ay * 0.004, dt);
    s.hairR.step(-hx * 0.5 - pitch * 0.4 + az * 0.012 + gust * 0.10, -hz * 0.6 - lean * 0.5 + ax * 0.012 - ay * 0.004, dt);
    s.hairB.step(-hx * 0.6 - pitch * 0.5 + az * 0.015 + gust * 0.08, -hz * 0.5 - lean * 0.5 + ax * 0.012, dt);
    s.earL.step(-hx * 0.8 + az * 0.02, -hz * 1.0 - lean * 0.6 + ax * 0.02 - hy * 0.0, dt);
    s.earR.step(-hx * 0.8 + az * 0.02, -hz * 1.0 - lean * 0.6 + ax * 0.02, dt);
    s.feather.step(-hx * 0.5 + az * 0.01 + gust * 0.18, -hz * 0.8 + ax * 0.012 + gust * 0.12, dt);
    s.gar.step(-pitch * 0.8 + az * 0.012, -lean * 0.9 + ax * 0.014, dt);
    s.gar2.step(-pitch * 0.5 + az * 0.010 + gust * 0.05, -lean * 0.5 + ax * 0.012, dt);
    // pleats follow the thighs (so they never cut through a stepping leg) and flutter in the wind
    const th = (rig.thighL.bone.rotation.x + rig.thighR.bone.rotation.x) * 0.5;
    const thq = (rig.thighL.wq.x + rig.thighR.wq.x); // forward swing of the legs (approx.)
    s.pleat.step(thq * 0.9 + az * 0.010 + gust * 0.12, ax * 0.010 + gust * 0.05, dt);
    s.sash.step(az * 0.016 + gust * 0.22 - pitch * 0.4, -lean * 0.8 + ax * 0.016 + gust * 0.1, dt);
    s.utt.step(az * 0.016 + gust * 0.22 - pitch * 0.5, -lean * 0.8 + ax * 0.016, dt);
    void th;
    rig.hairL.bone.rotation.set(s.hairL.x, 0, s.hairL.y);
    rig.hairR.bone.rotation.set(s.hairR.x, 0, s.hairR.y);
    rig.hairB.bone.rotation.set(s.hairB.x, 0, s.hairB.y);
    rig.earringL.bone.rotation.set(s.earL.x, 0, s.earL.y);
    rig.earringR.bone.rotation.set(s.earR.x, 0, s.earR.y);
    rig.feather.bone.rotation.set(s.feather.x, 0, s.feather.y);
    rig.garland.bone.rotation.set(s.gar.x * 0.6, 0, s.gar.y * 0.6);
    rig.garland2.bone.rotation.set(s.gar2.x * 0.6, 0, s.gar2.y * 0.6);
    rig.pleat.bone.rotation.set(s.pleat.x, 0, s.pleat.y);
    rig.sashTail.bone.rotation.set(0.04 + s.sash.x, 0, s.sash.y + 0.05);
    rig.uttTail.bone.rotation.set(-0.05 + s.utt.x, 0, s.utt.y);
    void k;
  }

  _sync() { this.root.position.copy(this.pos); this.root.quaternion.setFromAxisAngle(UP, this.yaw); }
}

// dance arm keys: wrist offset from the shoulder [dx, dy, dz] (m at k = 1), palm normal P, finger direction d.
// Authored for the left arm; the right arm mirrors x.
const DK = [
  [[0.09, 0.14, 0.10, 0.3, 0.2, 1, 0.2, 1, -0.1], [-0.04, -0.13, 0.17, 0, 1, 0.2, -0.3, 0, 1]],
  [[0.17, -0.05, 0.07, 0, 0.3, 1, 1, 0.5, 0], [0.17, -0.05, 0.07, 0, 0.3, 1, 1, 0.5, 0]],
  [[0.04, -0.13, 0.17, 0, 1, 0.2, 0.3, 0, 1], [-0.09, 0.14, 0.10, 0.3, 0.2, 1, 0.2, 1, -0.1]],
  [[0.06, 0.18, 0.05, 0.4, 0, 1, -0.2, 1, 0], [0.06, 0.18, 0.05, 0.4, 0, 1, -0.2, 1, 0]],
];
const mirror = (a) => [-a[0], a[1], a[2], -a[3], a[4], a[5], -a[6], a[7], a[8]];
const DANCE_ARMS = DK.map(([l, r]) => ({ L: l, R: mirror(r) }));

/** Note -> which of the six holes are open (0 = covered). Simple bansuri fingering for Sa Re Ga Ma Pa Dha Ni Sa'. */
export const FINGERING = {
  0: [0, 0, 0, 0, 0, 0], 1: [0, 0, 0, 0, 0, 1], 2: [0, 0, 0, 0, 1, 1], 3: [0, 0, 0, 1, 1, 1],
  4: [0, 0, 1, 1, 1, 1], 5: [0, 1, 1, 1, 1, 1], 6: [1, 1, 1, 1, 1, 1], 7: [0, 1, 1, 1, 1, 1],
};
export { FLUTE_HOLES };
