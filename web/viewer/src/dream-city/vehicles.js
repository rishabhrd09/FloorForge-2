// Dream Lake City — vehicles: the Lakeside Dutch Bicycle and the Electric Garden Cart, ridden through the engine's
// scooter pipeline, plus the Dream-only ride manners shared with the scooter (eased step-on / step-off, giving way to
// residents, easing up to walls).
//
// How it plugs in (no parallel controller): a DreamRide IS-A DrivableActiva (same collision rules, ground probes and
// public surface) with its own model, handling profile and rider pose. While one is ridden it stands in for
// `lc.activa`, so the controller's ride state machine, chase camera, HUD, prompts and light pool drive it unchanged;
// the scooter itself is handed back the moment the ride ends. Each kind is one skinned draw (the ridden / last used
// one) plus one static draw per parked instance of the very same geometry (see vehicle-models.js).
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../util.js';
import { s2t } from '../lake-city/geo.js';
import { DrivableActiva } from '../lake-city/activa.js';
import { patchVertexRoughMetal } from '../lake-city/draw-merge.js';
import { chainCompile } from '../lake-city/pbr.js';
import { raycastGroundBVH, springDamper } from '../bungalow-live/ik.js';
import { REST } from '../bungalow-live/avatar.js';
import { buildBicycleModel, buildCartModel } from './vehicle-models.js';

const DEG = Math.PI / 180;
const FIXED_DT = 1 / 120;
const SUMMON_M = 30;                 // further than this the vehicle is brought to the player instead
const ZERO_INPUT = Object.freeze({ forward: 0, strafe: 0, turn: 0, run: false });
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Q_IDENT = new THREE.Quaternion();

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _fwd = new THREE.Vector3(), _up = new THREE.Vector3(), _right = new THREE.Vector3(), _pole = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _wq = new THREE.Quaternion();
const _ray = new THREE.Ray();

const PROFILES = {
  bicycle: {
    label: 'Lakeside Dutch Bicycle', short: 'the bicycle', leans: true, L: 1.16, rF: 0.34, rR: 0.34,
    steerHi: 36, steerLo: 8, steerFall: 4.4, steerRate: 7,
    accel: 2.3, accelCurve: 1.5, brake: 4.8, brakeRamp: 0.22, reverse: 0.9, reverseAccel: 1.8,
    rollDrag: 0.16, aero: 0.011, regen: 0, gravity: 0.5, boost: 1.18,
    rollHL: 0.15, maxRoll: 0.4, pitchGain: 0.0022, parkRoll: 8.5 * DEG, restLean: 5 * DEG,
    probeF: 0.6, probeR: 0.56, front: 0.96, halfW: 0.3, body: [[0, 0], [0, 0.7]],
    mount: [-0.66, 0.26], dismount: [[-0.72, 0.24], [0.72, 0.24], [0, 1.35]], swingLeg: 'legR',
    cam: { dist: 3.3, height: 1.5, look: 1.08 }, lamp: 0.6,
    status: 'Riding the Lakeside Dutch Bicycle · W pedal · S brake · A/D steer · Shift sprint · L bell · C view · E park',
  },
  golfCart: {
    label: 'Electric Garden Cart', short: 'the garden cart', leans: false, L: 1.68, rF: 0.23, rR: 0.23, track: 0.98,
    steerHi: 30, steerLo: 10, steerFall: 3.2, steerRate: 5.5,
    accel: 2.5, accelCurve: 2, brake: 5.2, brakeRamp: 0.25, reverse: 2.2, reverseAccel: 1.6,
    rollDrag: 0.22, aero: 0.008, regen: 0.75, gravity: 0.25, boost: 1.2,
    rollGain: 0.0135, rollMax: 0.06, pitchGain: 0.0085, diveMax: 0.05, squatMax: 0.03, parkRoll: 0, restLean: 0,
    probeF: 0.84, probeR: 0.84, front: 1.5, halfW: 0.64, body: [[0, 0], [-0.5, 1.25], [0.5, 1.25], [-0.5, -1.1], [0.5, -1.1]],
    mount: [1.06, 0.02], dismount: [[1.06, 0.02], [-1.06, 0.02], [0, 1.95]], swingLeg: 'legL',
    cam: { dist: 4.7, height: 1.82, look: 1.2 }, lamp: 1,
    status: 'Driving the Electric Garden Cart · W/S drive & brake · A/D steer · Shift brisk · L chime · C view · E park',
  },
};
// the scooter's step-on side (its own model and handling stay the engine's)
const SCOOTER_FIT = { front: 0.95, halfW: 0.36, L: 1.26, mount: [-0.92, 0.05], dismount: [[-0.92, 0.05], [0.92, 0.05], [0, 1.25]], swingLeg: 'legR', short: 'the scooter' };

const COLOUR_LABELS = { celeste: 'Celeste', cream: 'Cream', forest: 'Forest Green', pearl: 'Pearl', sage: 'Garden Sage', ivory: 'Pearl Ivory', slate: 'Slate Blue', burgundy: 'Burgundy' };
const COLOUR_LOCKS = { 'scooter:sage': 'scooter-colour-sage', 'golfCart:sage': 'cart-colour-sage' };

// One body material per (kind, live | parked): vertex colours, per-vertex roughness / metalness, lamp lenses lit by a
// uniform (x head, y tail). Sharing it between a Mesh and a SkinnedMesh would only cost a second program anyway.
function makeBodyMaterial(uLamp) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  patchVertexRoughMetal(m);
  return chainCompile(m, 'dlc-veh-lamp', (shader) => {
    shader.uniforms.uDlcLamp = uLamp;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aDlcLamp;\nvarying vec2 vDlcLamp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvDlcLamp = aDlcLamp;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uDlcLamp;\nvarying vec2 vDlcLamp;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * dot( vDlcLamp, uDlcLamp );');
  });
}

function linearColour(hex, maxY = 0.82) {
  const c = new THREE.Color(hex);
  const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (y > maxY) c.multiplyScalar(maxY / y);      // keep dielectric paint inside the engine's albedo range
  return c;
}

class DreamRide extends DrivableActiva {
  constructor(viewer, spec, sampler, kind, model, material, uLamp, cfg) {
    super(viewer, spec, sampler);
    this.kind = kind;
    this.P = PROFILES[kind];
    this.cfg = { maxSpeedKmh: cfg.maxSpeedKmh || 20, policyKmh: spec.dream?.vehicles?.policy?.maxSpeedKmh || 42 };
    this.uLamp = uLamp;
    this.silentDrive = true;                     // no engine note (see the guarded audio hook in the controller)
    this.dreamCam = this.P.cam;
    this.dreamSpeedCap = undefined;
    this.colorKey = '';
    this.colourOptions = [];
    this.onColour = null;
    this.group.name = `dlc-ride-${kind}`;
    this.spinF = 0; this.spinR = 0; this.crankA = Math.PI * 0.5; this.crankW = 0; this.pedalEffort = 0;
    this.brakeLevel = 0; this.lonA = 0; this.yawRate = 0;
    this.bodyRoll = 0; this.bodyRollV = 0; this.bodyPitch = 0; this.bodyPitchV = 0; this.heave = 0; this.heaveV = 0;
    this._tail = 0.2;
    this._asleep = false;
    this._res = { speedKmh: 0, braking: false, hint: '', surface: this.currentSurface, throttle: 0, grip: 1, rainLevel: 0 };
    this.roll = this.P.parkRoll;
    this.headLight = { pos: new THREE.Vector3(), color: 0xffe5a8, distance: kind === 'bicycle' ? 10 : 14, decay: 1.8, intensity: 0, priority: 4.0 };

    // rig: bones under the lean group, one rigidly skinned mesh
    const def = model.def;
    this.leanGroup = new THREE.Group();
    this.group.add(this.leanGroup);
    this.bones = {};
    const list = [];
    for (const b of def.bones) {
      const bone = new THREE.Bone();
      bone.name = b.name;
      const parent = b.parent ? this.bones[b.parent] : this.leanGroup;
      parent.add(bone);
      parent.updateWorldMatrix(true, false);
      bone.position.copy(parent.worldToLocal(_v1.set(b.pos[0], b.pos[1], b.pos[2])));
      bone.rotation.order = b.order || 'XYZ';
      if (b.rot) bone.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
      bone.updateWorldMatrix(false, false);
      this.bones[b.name] = bone;
      list.push(bone);
    }
    this.anchors = {};
    for (const [name, a] of Object.entries(def.anchors)) {
      const o = new THREE.Object3D();
      const bone = this.bones[a.bone];
      bone.add(o);
      o.position.copy(bone.worldToLocal(_v1.set(a.pos[0], a.pos[1], a.pos[2])));
      if (a.rot) o.rotation.set(a.rot[0], a.rot[1], a.rot[2]);
      this.anchors[name] = o;
    }
    if (def.gripLocal) {
      for (const s of [-1, 1]) {
        const o = new THREE.Object3D();
        o.position.set(s * def.gripLocal[0], def.gripLocal[1], def.gripLocal[2]);
        this.anchors.hands.add(o);
        this.anchors[s < 0 ? 'gripL' : 'gripR'] = o;
      }
    }
    this.fpEyeAnchor = this.anchors.fpEye;
    this.headLightAnchor = this.anchors.headLight;
    this.mesh = new THREE.SkinnedMesh(model.geo, material);
    this.mesh.name = `dlc-ride-${kind}-body`;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    this.group.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(list);
    this.mesh.bind(this.skeleton);
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), kind === 'bicycle' ? 1.5 : 2.3);
    this._syncTransform();
  }

  _buildMesh() {}                                 // the rig is built once the profile is known (constructor)

  getColorOptions() { return this.colourOptions; }

  setColor(key) { this.onColour?.(key); }

  wake() { this._asleep = false; }

  stopParked() {
    this.wake();
    this.brakeLevel = 0; this.lonA = 0; this.yawRate = 0;
    super.stopParked();
  }

  recallToVilla() {
    super.recallToVilla();
    if (!this.riderActive) this.roll = this.P.parkRoll;
    this.wake();
    this._syncTransform();
  }

  teleportToPlan(planX, planY, yaw = this.yaw, hintZ = null) {
    super.teleportToPlan(planX, planY, yaw, hintZ);
    if (!this.riderActive) this.roll = this.P.parkRoll;
    this.bodyRoll = 0; this.bodyRollV = 0; this.bodyPitch = 0; this.bodyPitchV = 0; this.heave = 0; this.heaveV = 0;
    this.lonA = 0; this.yawRate = 0; this.brakeLevel = 0;
    this.wake();
    this._syncTransform();
  }

  getRearTireWorld(out = new THREE.Vector3()) {
    this.group.updateMatrixWorld(true);
    return out.set(0, 0.02, this.P.probeR).applyMatrix4(this.group.matrixWorld);
  }

  // the whole footprint must fit (the scooter's rule checks a single point)
  _fits(px, py, yaw) {
    const fx = -Math.sin(yaw), fy = Math.cos(yaw), rx = Math.cos(yaw), ry = Math.sin(yaw);
    for (const [u, f] of this.P.body) {
      if (!this._canOccupyPlan(px + rx * u + fx * f, py + ry * u + fy * f)) {
        if (this.hintMessage) this.hintMessage = this.hintMessage.replace('Activa', this.P.short).replace('Park the', 'Park the');
        return false;
      }
    }
    return true;
  }

  step(dt, input = null) {
    if (this.dreamHooks) input = this.dreamHooks.input(this, input, dt);
    const P = this.P;
    if (this.riderActive) this._asleep = false;
    if (this._asleep) return this._res;
    const stepDt = Math.min(0.05, Math.max(0, dt));
    this.accum += stepDt;
    const surf = this.sampler?.surfaceAt ? this.sampler.surfaceAt(this.position.x, -this.position.z, this.position.y) : this.currentSurface;
    this.currentSurface = surf;
    const grip = THREE.MathUtils.lerp(surf.gripDry ?? 1.0, surf.gripWet ?? 0.68, this.rainLevel);
    const surfMul = surf.id === 'grass' ? 0.74 : surf.id === 'gravel' ? 0.84 : surf.id === 'ice' ? 0.85 : 1.0;
    const maxV = (Math.min(this.cfg.maxSpeedKmh * (input?.run ? P.boost : 1), this.cfg.policyKmh) / 3.6) * surfMul;
    const throttle = this.riderActive && input ? input.forward : 0;
    const steerIn = this.riderActive && input ? clamp(-(input.strafe || 0) + (input.turn || 0), -1, 1) : 0;
    const cap = this.riderActive ? this.dreamSpeedCap : undefined;
    const dragMul = surf.id === 'grass' ? 2.6 : surf.id === 'gravel' ? 1.9 : 1;

    while (this.accum >= FIXED_DT) {
      this.accum -= FIXED_DT;
      const dtF = FIXED_DT;
      const maxSteer = clamp(P.steerHi - Math.abs(this.speed) * P.steerFall, P.steerLo, P.steerHi) * DEG;
      this.steer = damp(this.steer, steerIn * maxSteer, P.steerRate + 3 * grip, dtF);

      // drive: progressive pedalling / motor torque, a brake that bites in over a moment, rolling + air drag
      this.braking = false;
      const pedalling = throttle > 0.02 && this.speed > -0.05;
      if (throttle > 0.02) {
        this.brakeLevel = 0;
        if (this.speed < -0.05) this.speed = Math.min(0, this.speed + P.brake * grip * dtF);
        else if (this.speed > maxV) this.speed = Math.max(maxV, this.speed - 1.4 * dtF);
        else {
          const pulse = P.leans ? 1 + 0.12 * Math.cos(2 * this.crankA) : 1;      // two power strokes per turn of the cranks
          const a = P.accel * (0.42 + 0.58 * grip) * (1 - Math.pow(clamp(this.speed / maxV, 0, 1), P.accelCurve)) * pulse;
          this.speed = Math.min(maxV, this.speed + throttle * a * dtF);
        }
      } else if (throttle < -0.02) {
        if (this.speed > 0.25) {
          this.brakeLevel = Math.min(1, this.brakeLevel + dtF / P.brakeRamp);
          this.speed = Math.max(0, this.speed - P.brake * grip * this.brakeLevel * -throttle * dtF);
          this.braking = true;
        } else {
          this.speed = Math.max(-P.reverse, this.speed + throttle * P.reverseAccel * dtF);
        }
      } else {
        this.brakeLevel = 0;
        const a = this.riderActive ? (P.rollDrag + P.aero * this.speed * this.speed) * dragMul + P.regen : 4.5;
        this.speed = Math.sign(this.speed) * Math.max(0, Math.abs(this.speed) - a * dtF);
      }
      // grades are felt (a bicycle more than a motor), but a vehicle at rest stays put
      if (this.riderActive && (Math.abs(this.speed) > 0.3 || Math.abs(throttle) > 0.02)) {
        this.speed = clamp(this.speed - 9.81 * Math.sin(this.pitch) * P.gravity * dtF, -P.reverse, maxV * 1.12);
      }
      // manners: hold still while stepping on / off, give way to residents, ease up to walls
      if (cap !== undefined) {
        if (cap < 0) {
          this.speed = Math.sign(this.speed) * Math.max(0, Math.abs(this.speed) - 5.5 * dtF);
          if (Math.abs(this.speed) > 0.2) this.braking = true;
        } else if (this.speed > cap) {
          this.speed = Math.max(cap, this.speed - 4.6 * dtF);
          this.braking = true;
        }
      }

      const yawCmd = (this.speed / P.L) * Math.tan(this.steer) * (0.68 + 0.24 * grip);
      let yawRate = yawCmd;
      if (P.leans) {
        // the bars start the lean and the lean makes the turn: above a jog the heading follows the bank angle
        let targetRoll = P.parkRoll;
        if (this.riderActive) {
          const maxRoll = P.maxRoll * (0.68 + 0.32 * grip);
          targetRoll = clamp(Math.atan2(this.speed * yawCmd, 9.81) * 1.08, -maxRoll, maxRoll);
          if (Math.abs(this.speed) < 0.35) targetRoll = P.restLean;
        }
        const sr = springDamper(this.roll, this.rollVel, targetRoll, P.rollHL, dtF);
        this.roll = sr.value; this.rollVel = sr.velocity;
        const k = this.riderActive ? smoothstep(2.2, 5, Math.abs(this.speed)) * 0.6 : 0;
        if (k > 0) yawRate = yawCmd * (1 - k) + k * (9.81 * Math.tan(this.roll) / Math.max(Math.abs(this.speed), 2.2)) * Math.sign(this.speed);
      }
      this.yawRate = yawRate;
      this.yaw += yawRate * dtF;

      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const nextX = this.position.x + fx * this.speed * dtF;
      const nextZ = this.position.z + fz * this.speed * dtF;
      if (this.speed === 0 || this._fits(nextX, -nextZ, this.yaw)) {
        this.position.x = nextX;
        this.position.z = nextZ;
        if (this.speed !== 0) this.hintMessage = '';
      } else {
        if (this._fits(nextX, -this.position.z, this.yaw)) this.position.x = nextX;
        else if (this._fits(this.position.x, -nextZ, this.yaw)) this.position.z = nextZ;
        this.speed *= 0.4;
        this.braking = true;
      }

      const ds = this.speed * dtF;
      this.spinF -= ds / P.rF;
      this.spinR -= ds / P.rR;

      const lon = clamp((this.speed - this._prevSpeed) / dtF, -12, 8);
      this._prevSpeed = this.speed;
      this.lonA = damp(this.lonA, lon, 16, dtF);
      this._rideClock += dtF * (1.0 + Math.abs(this.speed) * 1.4);
      const bump = this.riderActive && Math.abs(this.speed) > 0.6
        ? Math.sin(this._rideClock * (surf.vibeFreq || 16) * 0.45) * (surf.vibeAmp || 0.0022) * clamp(Math.abs(this.speed) / 6, 0, 1.2)
        : 0;
      if (P.leans) {
        const sp = springDamper(this.accelPitch, this.accelPitchVel, this.riderActive ? clamp(this.lonA * P.pitchGain, -0.02, 0.014) : 0, 0.1, dtF);
        this.accelPitch = sp.value; this.accelPitchVel = sp.velocity;
        this.suspBounce = bump * 0.6;
        // cranks: cadence follows the road speed while pedalling, freewheel (feet level) when coasting
        const wTarget = pedalling ? (Math.PI * 2 * Math.max(this.speed, 0.9)) / 5.2 : 0;
        this.crankW = damp(this.crankW, wTarget, pedalling ? 9 : 5, dtF);
        this.crankA += this.crankW * dtF;
        if (!pedalling && this.crankW < 1.2) {
          const level = Math.round((this.crankA - Math.PI * 0.5) / Math.PI) * Math.PI + Math.PI * 0.5;
          this.crankA = damp(this.crankA, level, 3.5, dtF);
        }
        this.pedalEffort = damp(this.pedalEffort, pedalling ? 1 : 0, 5, dtF);
      } else {
        // sprung body on four wheels: rolls out of corners, dives under braking, squats under power
        const lat = this.speed * yawRate;
        const rr = springDamper(this.bodyRoll, this.bodyRollV, clamp(-lat * P.rollGain, -P.rollMax, P.rollMax), 0.13, dtF);
        this.bodyRoll = rr.value; this.bodyRollV = rr.velocity;
        const pp = springDamper(this.bodyPitch, this.bodyPitchV, clamp(this.lonA * P.pitchGain, -P.diveMax, P.squatMax), 0.12, dtF);
        this.bodyPitch = pp.value; this.bodyPitchV = pp.velocity;
        const hh = springDamper(this.heave, this.heaveV, bump * 2.2 - Math.abs(this.bodyPitch) * 0.12, 0.09, dtF);
        this.heave = hh.value; this.heaveV = hh.velocity;
      }
    }

    // ground contact: front / rear probes for height and pitch (the scooter's scheme, this wheelbase)
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const yC = this._probeGroundY(this.position.x, this.position.z, this.position.y);
    const yF = this._probeGroundY(this.position.x + fx * P.probeF, this.position.z + fz * P.probeF, yC);
    const yR = this._probeGroundY(this.position.x - fx * P.probeR, this.position.z - fz * P.probeR, yC);
    const chordY = (yF + yR) * 0.5;
    const targetY = (Math.abs(yF - yC) < 0.35 && Math.abs(yR - yC) < 0.35) ? clamp(chordY, yC - 0.02, yC + 0.02) : yC;
    const dampedY = damp(this.position.y, targetY, 30, stepDt);
    this.position.y = Math.abs(targetY - this.position.y) <= 0.45
      ? clamp(clamp(dampedY, targetY - 0.012, targetY + 0.012), yC - 0.03, yC + 0.03)
      : dampedY;
    const rawPitch = Math.abs(yF - yR) < 0.6 ? Math.atan2(yF - yR, P.probeF + P.probeR) : 0;
    this.pitch = damp(this.pitch, clamp(rawPitch, -0.34, 0.34), 16, stepDt);

    this.standAngle = damp(this.standAngle, this.riderActive ? 0.0 : 1.0, 12, stepDt);
    this.footDownBlend = damp(this.footDownBlend, Math.abs(this.speed) < 0.5 ? 1.0 : 0.0, 8, stepDt);
    this._syncTransform();
    // parked and settled: nothing left to simulate until someone steps on
    if (!this.riderActive && this.speed === 0 && this.standAngle > 0.995 && Math.abs(this.roll - P.parkRoll) < 1e-3
      && Math.abs(this.steer) < 1e-3 && Math.abs(this.bodyRoll) + Math.abs(this.bodyPitch) < 1e-3) this._asleep = true;

    const r = this._res;
    r.speedKmh = Math.abs(this.speed) * 3.6; r.braking = this.braking; r.hint = this.hintMessage; r.surface = surf;
    r.throttle = throttle; r.grip = grip; r.rainLevel = this.rainLevel;
    return r;
  }

  _syncTransform() {
    const B = this.bones;
    if (!B) return;
    this.group.position.copy(this.position);
    this.group.rotation.order = 'YXZ';
    this.group.rotation.y = this.yaw;
    this.group.rotation.x = this.pitch;
    if (this.P.leans) {
      this.leanGroup.rotation.x = this.accelPitch;
      this.leanGroup.rotation.z = this.roll;
      this.leanGroup.position.y = this.suspBounce;
      // a touch of countersteer shows at the bars while the lean is still building
      B.steer.rotation.y = this.steer - clamp(this.rollVel * 0.05, -0.05, 0.05) * clamp(Math.abs(this.speed) / 5, 0, 1);
      B.wheelF.rotation.x = this.spinF;
      B.wheelR.rotation.x = this.spinR;
      B.crank.rotation.x = -this.crankA;
      B.pedalL.rotation.x = this.crankA;
      B.pedalR.rotation.x = this.crankA;
      B.stand.rotation.x = -1.35 * (1 - this.standAngle);
    } else {
      B.body.position.y = this.heave;
      B.body.rotation.set(this.bodyPitch, 0, this.bodyRoll);
      // Ackermann: the inner wheel turns tighter than the outer one
      let dL = 0, dR = 0;
      if (Math.abs(this.steer) > 1e-4) {
        const rt = this.P.L / Math.tan(this.steer), ht = this.P.track * 0.5;
        dL = Math.atan(this.P.L / (rt - ht));
        dR = Math.atan(this.P.L / (rt + ht));
      }
      B.wheelFL.rotation.set(this.spinF, dL, 0);
      B.wheelFR.rotation.set(this.spinF, dR, 0);
      B.wheelRL.rotation.x = this.spinR;
      B.wheelRR.rotation.x = this.spinR;
      B.steerWheel.rotation.y = this.steer * 4.2;
      this.anchors.hands.rotation.y = this.steer * 4.2 * 0.5;
    }
    this.uLamp.value.y = this.braking ? 5.5 : this._tail;
  }

  poseRider(avatar, dt) {
    if (!avatar) return;
    const A = this.anchors, P = this.P;
    this.group.updateMatrixWorld(true);
    A.riderRoot.getWorldPosition(avatar.group.position);
    avatar.group.rotation.order = 'YXZ';
    avatar.idleTime = (avatar.idleTime || 0) + dt;
    avatar._zeroJoints();
    avatar.hips.position.set(0, 0.525, 0.01);
    const inert = clamp(-this.lonA * 0.012, -0.06, 0.09);
    if (P.leans) {
      const fd = this.footDownBlend;
      avatar.group.position.y -= fd * 0.03;
      avatar.group.rotation.set(this.pitch + this.accelPitch, this.yaw, this.roll * 0.94);
      const sway = Math.sin(this.crankA) * 0.035 * this.pedalEffort;
      avatar.hips.rotation.set(-0.17, 0, sway * 0.6);
      avatar.spine.rotation.set(-0.12 - inert, 0, -this.roll * 0.14 - sway * 0.5);
      avatar.spine1.rotation.set(-0.08 - inert * 0.5, 0, -this.roll * 0.1);
      avatar.spine2.rotation.set(0.02, 0, 0);
      avatar.neck.rotation.set(0.15, this.steer * 0.35, 0);
      avatar.head.rotation.set(0.12, this.steer * 0.45, -this.roll * 0.3);
      avatar._updateBlink?.(dt, this.steer, 0);
      avatar.group.updateMatrixWorld(true);
      avatar.group.getWorldQuaternion(_wq);
      _fwd.set(0, 0, -1).applyQuaternion(_wq);
      _up.set(0, 1, 0).applyQuaternion(_wq);
      _right.set(1, 0, 0).applyQuaternion(_wq);
      // feet ride the pedals (ball of the foot over the axle); the left one comes down to the ground at a stop
      for (const [leg, bone, side] of [[avatar.legL, this.bones.pedalL, -1], [avatar.legR, this.bones.pedalR, 1]]) {
        const tgt = bone.getWorldPosition(_v1).addScaledVector(_up, 0.112).addScaledVector(_fwd, -0.105).addScaledVector(_right, -side * 0.012);
        let toe = 0.1 * Math.sin(this.crankA + (side < 0 ? Math.PI : 0));
        if (side < 0 && fd > 0.001) {
          const yawC = Math.cos(this.yaw), yawS = Math.sin(this.yaw);
          _v2.set(this.position.x - yawC * 0.27 + yawS * 0.2, this.position.y + REST.ankleY + 0.004, this.position.z + yawS * 0.27 + yawC * 0.2);
          tgt.lerp(_v2, fd);
          toe *= 1 - fd;
        }
        _pole.copy(_fwd).addScaledVector(_right, side * 0.14).addScaledVector(_up, 0.15).normalize();
        avatar.applyTwoBoneIKWorld(leg.hip, leg.knee, REST.thighLen, REST.shinLen, tgt, _pole, 1.0);
        leg.knee.getWorldQuaternion(_q1).invert();
        leg.ankle.quaternion.copy(_q1).multiply(_wq).multiply(_q2.setFromAxisAngle(X_AXIS, toe));
      }
    } else {
      avatar.group.rotation.set(this.pitch + this.bodyPitch, this.yaw, this.bodyRoll);
      const latLean = clamp(this.speed * this.yawRate * 0.012, -0.07, 0.07);
      avatar.hips.rotation.set(0.07, 0, 0);
      avatar.spine.rotation.set(0.05 - inert, 0, latLean * 0.6);
      avatar.spine1.rotation.set(0.03 - inert * 0.5, 0, latLean * 0.4);
      avatar.neck.rotation.set(-0.04, this.steer * 0.5, 0);
      avatar.head.rotation.set(-0.03, this.steer * 0.6, -latLean * 0.5);
      avatar._updateBlink?.(dt, this.steer, 0);
      const press = clamp(this._res.throttle, 0, 1) * 0.1;
      avatar.legR.hip.rotation.set(1.4, -0.04, -0.07);
      avatar.legR.knee.rotation.set(-1.2, 0, 0);
      avatar.legR.ankle.rotation.set(-0.08 + press, 0, 0);
      avatar.legL.hip.rotation.set(1.44, 0.03, 0.09);
      avatar.legL.knee.rotation.set(-1.36, 0, 0);
      avatar.legL.ankle.rotation.set(0.0, 0, 0);
      avatar.group.updateMatrixWorld(true);
      avatar.group.getWorldQuaternion(_wq);
    }
    // hands on the grips / wheel rim: two-bone arm IK
    avatar.setGrip?.(0.95, 0.95);
    avatar.group.updateMatrixWorld(true);
    for (const [arm, anchor, side] of [[avatar.armL, A.gripL, -1], [avatar.armR, A.gripR, 1]]) {
      const target = anchor.getWorldPosition(_v1);
      _pole.set(side * 0.62, -0.65, 0.45).applyQuaternion(_wq).normalize();
      arm.shoulder.getWorldPosition(_v2);
      _v3.subVectors(target, _v2).normalize();
      _v4.copy(target).addScaledVector(_v3, -0.055);
      avatar.applyTwoBoneIKWorld(arm.shoulder, arm.elbow, REST.uArmLen, REST.fArmLen, _v4, _pole, 1.0);
      arm.wrist.rotation.set(-0.22, 0, side * 0.2);
    }
    this.dreamHooks?.pose?.(this, avatar, dt);
  }

  updateLighting(gradeName, rain = 0) {
    this.rainLevel = clamp(Number(rain) || 0, 0, 1);
    const dark = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora';
    const on = this.headlightOn && this.riderActive && (dark || rain > 0.3 || gradeName === 'golden');
    this.uLamp.value.x = on ? (dark ? 7.5 : 3.0) : (this.riderActive && this.headlightOn ? 0.9 : 0.1);
    this._tail = this.riderActive ? (dark ? 2.2 : 0.8) : 0.15;
    this.uLamp.value.y = this.braking ? 5.5 : this._tail;
    this.headLight.intensity = on ? (gradeName === 'night' ? 16 : dark ? 12 : 5) * this.P.lamp : 0;
    if (this.headLight.intensity > 0) {
      this.group.updateMatrixWorld(true);
      this.headLightAnchor.getWorldPosition(this.headLight.pos);
    }
  }

  dispose() {
    this.skeleton?.dispose();
  }
}

// The engine's scooter is a mesh per part and material (17 draws). Seen from afar it gets a stand-in: its parked pose
// baked into one indexed mesh in the parked-vehicle material (per-vertex colour and roughness / metalness: the very
// program the parked bicycles and carts already use, so nothing compiles). Clear-coated paint keeps its gloss as a
// lower roughness; textures (number plate, speedometer) and the visor's transparency are below a pixel at that range.
const IMPOSTOR_R = 0.95;                 // bounding radius of the scooter (m)
const IMPOSTOR_ON_PX = 110;              // stand-in below this projected size ...
const IMPOSTOR_OFF_PX = 135;             // ... and the real scooter back above this one (hysteresis)
function buildScooterImpostor(scooter, material) {
  const root = scooter?.leanGroup;
  if (!root || !material) return null;
  scooter.group.updateMatrixWorld(true);
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry?.attributes.position || !o.geometry.attributes.normal) return;
    for (let a = o; a && a !== root; a = a.parent) if (!a.visible) return;
    const g = o.geometry, n = g.attributes.position.count;
    const dr = g.drawRange;
    if (dr.start !== 0 || dr.count < (g.index ? g.index.count : n)) return; // partial draws are not baked
    parts.push(o);
  });
  const far = bakeStandIn(root, parts, material, { paintMat: scooter.paintMat });
  if (!far) return null;
  far.mesh.name = 'dlc-scooter-far';
  return { ...far, root, on: false, hidden: [] };
}

// Bakes parts (plain meshes under root) into one indexed mesh in root's frame, colour and roughness / metalness per
// vertex. lampOf(material) -> [x, y, colour] gives a glowing part its two lamp weights and its light's colour; tintOf
// scales the colour of a part whose texture is dropped. The mesh is added to root, hidden.
export function bakeStandIn(root, parts, material, { paintMat = null, lampOf = null, tintOf = null } = {}) {
  let nv = 0, ni = 0;
  for (const { geometry: g } of parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  if (!nv) return null;
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint8Array(nv * 3);
  const rm = new Uint8Array(nv * 4), lamp = new Uint8Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const paint = [];
  const rel = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), c = new THREE.Color(), vc = new THREE.Color();
  let o0 = 0, i0 = 0;
  for (const o of parts) {
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, VC = g.attributes.color, n = P.count;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    rel.multiplyMatrices(inv, o.matrixWorld);
    nm.getNormalMatrix(rel);
    const rough = m.clearcoat > 0 ? Math.min(m.roughness ?? 0.5, 0.5 * ((m.roughness ?? 0.5) + (m.clearcoatRoughness ?? 0.1))) : (m.roughness ?? 0.6);
    const R = Math.round(clamp(rough, 0, 1) * 255), Mt = Math.round(clamp(m.metalness ?? 0, 0, 1) * 255);
    if (m === paintMat) paint.push([o0, n]);
    const glow = lampOf?.(m) || null, tint = tintOf?.(m) ?? 1;
    for (let i = 0; i < n; i++) {
      const w = o0 + i;
      v.fromBufferAttribute(P, i).applyMatrix4(rel);
      pos[w * 3] = v.x; pos[w * 3 + 1] = v.y; pos[w * 3 + 2] = v.z;
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      nor[w * 4] = Math.round(v.x * 127); nor[w * 4 + 1] = Math.round(v.y * 127); nor[w * 4 + 2] = Math.round(v.z * 127);
      c.copy(m.color || c.setRGB(0.6, 0.6, 0.6));
      if (m.vertexColors && VC) c.multiply(vc.fromBufferAttribute(VC, i));
      if (glow) { c.copy(glow[2]); lamp[w * 2] = Math.round(glow[0] * 255); lamp[w * 2 + 1] = Math.round(glow[1] * 255); }
      c.multiplyScalar(tint);
      col[w * 3] = Math.round(clamp(c.r, 0, 1) * 255); col[w * 3 + 1] = Math.round(clamp(c.g, 0, 1) * 255); col[w * 3 + 2] = Math.round(clamp(c.b, 0, 1) * 255);
      rm[w * 4] = R; rm[w * 4 + 1] = Mt; rm[w * 4 + 2] = 64; rm[w * 4 + 3] = 128;
    }
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[i0 + i] = a[i] + o0; i0 += a.length; }
    else { for (let i = 0; i < n; i++) idx[i0 + i] = o0 + i; i0 += n; }
    o0 += n;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  geo.setAttribute('aVlcRM', new THREE.BufferAttribute(rm, 4, true));
  geo.setAttribute('aDlcLamp', new THREE.BufferAttribute(lamp, 2, true));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;           // baked in root's own frame
  mesh.visible = false;
  root.add(mesh);
  mesh.updateMatrixWorld(true);
  return { mesh, geo, paint };
}

// The sakura tramway is 19 draws (rails, sleepers, halt, railcar) that a lake view takes in from 100 m and more; its rails
// cross the whole north shore, so they are never outside the view. From afar the track with its halt is one mesh and the
// railcar another; the glass of the waiting booth stays as it is.
const TRAM_TRACK_ON = 72, TRAM_TRACK_OFF = 62;    // m from the nearest point of the line (scaled by the lens)
const TRAM_CAR_ON = 64, TRAM_CAR_OFF = 55;
export function buildTramFar(tram, trackPoints, uTrack, uCar) {
  const root = tram?.group, car = tram?.carGroup;
  if (!root?.children.length || !car || !trackPoints?.length) return null;
  root.updateMatrixWorld(true);
  const solid = (o) => o.isMesh && !o.material.transparent && Boolean(o.geometry?.attributes.normal);
  const lampOf = (m) => {
    if (!(m.emissive?.getHex() > 0)) return null;
    if (m.emissiveMap) return [0, 0.6, new THREE.Color('#e9e4d6')];                 // the name board, lit day and night
    if (m === tram.farLamps.window || m === tram.farLamps.soffit) return [1, 0, new THREE.Color().copy(m.color).lerp(m.emissive, 0.6)];   // glass by day, a lit window by night
    return [0, m === tram.farLamps.tail ? 0.4 : 1, m.emissive];
  };
  const tintOf = (m) => (m.map && !m.emissiveMap ? 0.92 : 1);                       // mean of the neutral textures
  const mats = [makeBodyMaterial(uTrack), makeBodyMaterial(uCar)];
  const make = (r, material) => {
    const parts = r.children.filter(solid), far = bakeStandIn(r, parts, material, { lampOf, tintOf });
    if (!far) return null;
    far.mesh.name = r === car ? 'dlc-railcar-far' : 'dlc-tramway-far';
    return { ...far, parts, on: false };
  };
  const track = make(root, mats[0]), wagon = make(car, mats[1]);
  const pts = trackPoints.map(([x, y]) => [x, -y]);
  const set = (F, on) => { if (!F || F.on === on) return; F.on = on; F.mesh.visible = on; for (const o of F.parts) o.visible = !on; };
  const q = new THREE.Vector3();
  return {
    track, wagon,
    update(cam, lens) {
      let d2 = Infinity;
      for (const [x, z] of pts) d2 = Math.min(d2, (cam.position.x - x) ** 2 + (cam.position.z - z) ** 2);
      const d = Math.sqrt(d2) * lens, c = cam.position.distanceTo(car.getWorldPosition(q)) * lens;
      set(track, track?.on ? d > TRAM_TRACK_OFF : d > TRAM_TRACK_ON);
      set(wagon, wagon?.on ? c > TRAM_CAR_OFF : c > TRAM_CAR_ON);
    },
    force(on) { set(track, on); set(wagon, on); },
    dispose() {
      this.force(false);
      for (const F of [track, wagon]) if (F) { F.mesh.removeFromParent(); F.geo.dispose(); }
      for (const m of mats) m.dispose();
    },
  };
}

export function buildVehicles(ctx) {
  const { lc, viewer, spec, city } = ctx;
  const cfgAll = spec.dream?.vehicles || {};
  const group = new THREE.Group();
  group.name = 'dream-vehicles';
  const stub = Boolean(lc._stub) || !lc.activa;
  const scooter = stub ? null : lc.activa;
  const gameplay = () => city.modules.gameplay;
  const unlocked = (kind, id) => {
    const lock = COLOUR_LOCKS[`${kind}:${id}`];
    return !lock || Boolean(gameplay()?.isUnlocked?.(lock));
  };

  const glassMat = new THREE.MeshStandardMaterial({ color: '#b9ccd2', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
  const disposables = [glassMat];
  const glassMeshes = [];                // cart windscreens: a 30 % tint nobody sees past GLASS_FAR (one draw each)

  // ---- the two kinds: one live rig + a static mesh per parked spot ------------------------------------------------
  const kinds = {};
  for (const [kind, build] of [['bicycle', buildBicycleModel], ['golfCart', buildCartModel]]) {
    const cfg = cfgAll[kind] || {};
    const model = build();
    const uLive = { value: new THREE.Vector2(0.1, 0.15) }, uPark = { value: new THREE.Vector2(0.08, 0.12) };
    const matLive = makeBodyMaterial(uLive), matPark = makeBodyMaterial(uPark);
    disposables.push(model.geo, matLive, matPark);
    if (model.glassGeo) disposables.push(model.glassGeo);
    const ride = new DreamRide(viewer, spec, lc.sampler, kind, model, matLive, uLive, cfg);
    if (scooter) { ride._extraObstacles = scooter._extraObstacles; ride._rajpathPts = scooter._rajpathPts; }
    group.add(ride.group);
    if (model.glassGeo) {
      const g = new THREE.Mesh(model.glassGeo, glassMat);
      g.name = 'dlc-ride-cart-glass';
      g.renderOrder = 2;
      ride.bones.body.add(g);
      glassMeshes.push(g);
    }
    const P = PROFILES[kind];
    const defaults = kind === 'bicycle' ? { celeste: '#9ed3d0', cream: '#efe6d2', forest: '#3f5a45' } : { pearl: '#f3eee3', sage: '#9db39c' };
    const colours = Object.entries(cfg.colors || defaults).map(([id, hex]) => ({ id, label: COLOUR_LABELS[id] || id, hex }));
    const spawns = [[...(cfg.spawn || (kind === 'bicycle' ? [-0.9, -4.6, -0.564] : [-6.5, -7.6, -0.564])), cfg.yaw ?? Math.PI], ...(cfg.extraSpawns || [])];
    const slots = spawns.map(([x, y, z, yaw], i) => {
      const gy = ride._probeGroundY(x, -y, (z ?? -0.6));
      const mesh = new THREE.Mesh(model.geo, matPark);
      mesh.name = `dlc-parked-${kind}-${i}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.rotation.order = 'YXZ';
      group.add(mesh);
      if (model.glassGeo) { const g = new THREE.Mesh(model.glassGeo, glassMat); g.renderOrder = 2; mesh.add(g); glassMeshes.push(g); }
      return { x, y, gy, yaw: yaw ?? Math.PI, mesh, pos: [x, y, gy] };
    });
    const K = { kind, P, cfg, model, ride, slots, live: 0, colours, colourId: colours[0]?.id || '', uPark, matPark, garland: false };
    kinds[kind] = K;
    ride.spawnPos.set(slots[0].x, slots[0].gy, -slots[0].y);
    ride.spawnYaw = slots[0].yaw;
    ride.position.copy(ride.spawnPos);
    ride.yaw = ride.spawnYaw;
    ride._syncTransform();
    ride.onColour = (id) => setColour(kind, id);
  }

  const placeSlot = (K, i) => {
    const s = K.slots[i];
    s.mesh.position.set(s.x, s.gy, -s.y);
    s.mesh.rotation.set(0, s.yaw, K.P.parkRoll);
    s.mesh.visible = i !== K.live;
    s.pos[0] = s.x; s.pos[1] = s.y; s.pos[2] = s.gy;
  };
  // the live rig takes over another parked spot; the one it leaves gets its static twin back, where it was left
  const moveLiveTo = (K, i) => {
    if (i === K.live) return;
    const old = K.slots[K.live], r = K.ride;
    old.x = r.position.x; old.y = -r.position.z; old.gy = r.position.y; old.yaw = r.yaw;
    const prev = K.live;
    K.live = i;
    placeSlot(K, prev);
    placeSlot(K, i);
    r.riderActive = false;
    r.teleportToPlan(K.slots[i].x, K.slots[i].y, K.slots[i].yaw, K.slots[i].gy);
    parkedDirty = true;
  };
  const syncLiveSlot = (K) => {
    const s = K.slots[K.live], r = K.ride;
    s.x = r.position.x; s.y = -r.position.z; s.gy = r.position.y; s.yaw = r.yaw;
    s.pos[0] = s.x; s.pos[1] = s.y; s.pos[2] = s.gy;
  };

  // ---- colours and unlocks -------------------------------------------------------------------------------------
  function paintSpan(K, span, hex) {
    const c = linearColour(hex);
    const col = K.model.geo.attributes.color;
    const sp = K.model.spans[span];
    if (!sp || !sp.count) return;
    for (let i = sp.start; i < sp.start + sp.count; i++) col.setXYZ(i, c.r, c.g, c.b);
    col.needsUpdate = true;
  }
  function colours(kind) {
    if (kind === 'scooter') return scooter ? scooter.getColorOptions().map((o) => ({ id: o.id, label: o.label, hex: o.color, unlocked: unlocked('scooter', o.id) })) : [];
    const K = kinds[kind];
    return K ? K.colours.map((c) => ({ ...c, unlocked: unlocked(kind, c.id) })) : [];
  }
  function setColour(kind, id) {
    if (!unlocked(kind, id)) return false;
    if (kind === 'scooter') {
      if (!scooter || !scooter.getColorOptions().some((o) => o.id === id)) return false;
      scooter.setColor(id);
    } else {
      const K = kinds[kind];
      const c = K?.colours.find((x) => x.id === id);
      if (!c) return false;
      K.colourId = id;
      K.ride.colorKey = id;
      paintSpan(K, 'paint', c.hex);
      if (kind === 'golfCart') paintSpan(K, 'accent', id === 'sage' ? '#ece6d8' : '#9db39c');   // the canopy answers the body
    }
    viewer.dirty = true;
    lc._syncUI?.();
    return true;
  }
  function refreshUnlocks() {
    for (const K of Object.values(kinds)) {
      K.ride.colourOptions = K.colours.filter((c) => unlocked(K.kind, c.id)).map((c) => ({ id: c.id, label: c.label, color: c.hex }));
    }
    const B = kinds.bicycle;
    const on = Boolean(gameplay()?.isUnlocked?.('garland-basket')) || forceGarland;
    if (B && on !== B.garland) {
      B.garland = on;
      const sp = B.model.spans.garland;
      B.model.geo.setDrawRange(0, on ? sp.istart + sp.icount : sp.istart);
      viewer.dirty = true;
    }
  }
  let forceGarland = false;
  for (const K of Object.values(kinds)) {
    K.ride.colorKey = K.colourId;
    const c = K.colours[0];
    if (c) paintSpan(K, 'paint', c.hex);
    for (let i = 0; i < K.slots.length; i++) placeSlot(K, i);
  }
  {
    const sp = kinds.bicycle.model.spans.garland;
    kinds.bicycle.model.geo.setDrawRange(0, sp.istart);
  }
  refreshUnlocks();
  const unsub = [city.on?.('progress', refreshUnlocks), city.on?.('quest', refreshUnlocks)];

  // ---- world queries -------------------------------------------------------------------------------------------
  const fitOf = (ride) => (ride.P || SCOOTER_FIT);
  const kindOf = (ride) => (ride === scooter ? 'scooter' : ride?.kind || null);
  const onFoot = () => Boolean(lc.avatarMode && !lc.ridingActiva && !lc.boating && !lc.ridingTram && !lc.seated && !lc._seatSeq && viewer.walker);

  // nearest steep (wall-like) surface along a ray, or Infinity; floors, ramps and bridge decks do not count
  function castWall(ox, oy, oz, dx, dy, dz, far) {
    const bvhs = lc._cameraColliderBVHs?.();
    if (!bvhs) return Infinity;
    _ray.origin.set(ox, oy, oz);
    _ray.direction.set(dx, dy, dz);
    let best = Infinity;
    for (let i = 0; i < bvhs.length; i++) {
      const hit = bvhs[i]?.raycastFirst?.(_ray, THREE.DoubleSide);
      if (!hit || hit.distance > far || hit.distance >= best) continue;
      const n = hit.face?.normal;
      if (n && Math.abs(n.y) > 0.62) continue;
      best = hit.distance;
    }
    return best;
  }

  const localToWorld = (ride, u, back, out) => {
    const c = Math.cos(ride.yaw), s = Math.sin(ride.yaw);
    return out.set(ride.position.x + c * u + s * back, ride.position.y, ride.position.z - s * u + c * back);
  };

  // A spot to stand beside the vehicle: real walkable ground at about its level, dry, outside buildings, and no wall
  // between it and the saddle. Returns false when no candidate qualifies (the engine's own fallback then applies).
  function standSpot(ride, candidates, out) {
    const w = viewer.walker;
    if (!w) return false;
    for (const [u, back] of candidates) {
      localToWorld(ride, u, back, out);
      const hit = raycastGroundBVH(w, out.x, out.y + 0.6, out.z, 1.2, 2.0);
      const gy = typeof hit === 'number' ? hit : hit?.y;
      if (gy === null || gy === undefined || !Number.isFinite(gy) || Math.abs(gy - ride.position.y) > 0.6) continue;
      const frozen = lc.sampler?.isFrozenIceAt?.(out.x, -out.z, 0.0);
      const body = lc.sampler?.waterBodyAt?.(out.x, -out.z, 0.0);
      if (body && !frozen && gy < body.waterZ + 0.35) continue;
      if (ride.isBlockedByStructure?.(out.x, -out.z, { onIceLevel: Boolean(frozen && gy <= frozen.waterZ + 0.35) })) continue;
      const dx = out.x - ride.position.x, dz = out.z - ride.position.z, d = Math.hypot(dx, dz);
      if (d > 0.05 && castWall(ride.position.x, ride.position.y + 0.9, ride.position.z, dx / d, 0, dz / d, d + 0.3) < d + 0.3) continue;
      out.y = gy;
      return true;
    }
    return false;
  }

  // ---- manners: give way to residents, ease up to walls and edges -------------------------------------------------
  let lastCap = Infinity, lastCapWhy = '';
  function courtesyCap(ride) {
    const fit = fitOf(ride);
    const yaw = ride.yaw;
    const fx = -Math.sin(yaw), fy = Math.cos(yaw), rx = Math.cos(yaw), ry = Math.sin(yaw);
    const px = ride.position.x, py = -ride.position.z;
    const kappa = Math.tan(ride.steer) / fit.L;
    let cap = Infinity, why = '';
    const consider = (x, y) => {
      const dx = x - px, dy = y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 > 196) return;
      const s0 = dx * fx + dy * fy;
      if (s0 < -0.4) return;
      if (d2 < 20.25 && cap > 2.8) { cap = 2.8; why = 'near'; }                 // walking pace among people
      const off = Math.abs(dx * rx + dy * ry + 0.5 * kappa * s0 * s0);          // sideways distance from the steered path
      if (off > fit.halfW + 0.6) return;
      const gap = s0 - fit.front - 1.1;
      const c = gap <= 0 ? 0 : Math.sqrt(2 * 2.4 * gap);
      if (c < cap) { cap = c; why = 'resident'; }
    };
    const life = lc.life?.residents;
    if (life && lc.residentsVisible !== false) for (let i = 0; i < life.length; i++) { const r = life[i]; if (r.px !== undefined) consider(r.px, r.py); }
    const cast = city.modules.cast?.residents?.();
    if (cast) for (let i = 0; i < cast.length; i++) { const p = cast[i].pos; if (p) consider(p[0], p[1]); }
    // walls ahead: slow so that the nose stops just short of them
    if (ride.speed > 0.2) {
      const cp = Math.cos(ride.pitch), sp = Math.sin(ride.pitch);
      const far = fit.front + 0.6 + ride.speed * 1.1;
      const lanes = fit.halfW > 0.5 ? 2 : 1;
      for (let l = 0; l < lanes; l++) {
        const u = lanes === 1 ? 0 : (l ? 0.5 : -0.5);
        for (const h of [0.22, 0.62]) {
          const d = castWall(ride.position.x + rx * u, ride.position.y + h, ride.position.z - ry * u, fx * cp, sp, -fy * cp, far);
          if (d < far) {
            const gap = d - fit.front - 0.3;
            const c = gap <= 0 ? 0 : Math.sqrt(2 * 3.2 * gap);
            if (c < cap) { cap = c; why = 'wall'; }
          }
        }
      }
      // water's edge, stairs and other no-go ground: arrive at a crawl
      if (ride.speed > 1.4) {
        const look = fit.front + 0.5 + (ride.speed * ride.speed) / 6.4;
        const hint = ride.hintMessage;
        if (!ride._canOccupyPlan(px + fx * look, py + fy * look) && cap > 1.3) { cap = 1.3; why = 'edge'; }
        ride.hintMessage = hint;
      }
    }
    lastCap = cap; lastCapWhy = why;
    return cap === Infinity ? undefined : cap;
  }

  // ---- eased step-on / step-off ---------------------------------------------------------------------------------
  const tr = {
    active: false, phase: '', stage: '', ride: null, t: 0, dur: 0.7, brakeT: 0, done: false, spotOk: false,
    pos: new THREE.Vector3(), quat: new THREE.Quaternion(), hips: new THREE.Vector3(), spot: new THREE.Vector3(),
    bones: Array.from({ length: 40 }, () => new THREE.Quaternion()),
  };
  let committing = false;
  let footPrev = false;               // on foot as of the last frame
  const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);

  function summonBeside(ride, w) {
    const c = Math.cos(w.yaw), s = Math.sin(w.yaw);
    const fit = fitOf(ride);
    const side = Math.abs(fit.mount[0]) + 0.05;
    for (const [u, back] of [[-Math.sign(fit.mount[0]) * side, 0], [Math.sign(fit.mount[0]) * side, 0], [0, -1.6], [0, 0]]) {
      const x = w.position.x + c * u + s * back, z = w.position.z - s * u + c * back;
      const ok = ride._fits ? ride._fits(x, -z, w.yaw) : ride._canOccupyPlan(x, -z);
      ride.hintMessage = '';
      if (!ok && (u || back)) continue;
      const d = Math.hypot(x - w.position.x, z - w.position.z);
      if (d > 0.05 && castWall(w.position.x, w.position.y + 0.9, w.position.z, (x - w.position.x) / d, 0, (z - w.position.z) / d, d + 0.6) < d + 0.6) continue;
      ride.riderActive = false;
      ride.teleportToPlan(x, -z, w.yaw, w.position.y);
      return true;
    }
    return false;
  }

  // Called by the controller's toggleActiva just before it mounts `lc.activa`. Returns true when the camera should
  // ease across instead of snapping (the rider was standing right there).
  function beginMount() {
    tr.active = false;
    const ride = lc.activa, av = lc.avatar, w = viewer.walker;
    if (!ride || !av || !w || !footPrev) return false;      // (the controller has already flipped its ride flags)
    const fit = fitOf(ride);
    let summoned = false;
    if (ride.distanceTo(w.position) > SUMMON_M) summoned = summonBeside(ride, w);
    const K = kinds[ride.kind];
    if (K) syncLiveSlot(K);
    localToWorld(ride, fit.mount[0], fit.mount[1], tr.spot);
    const near = Math.hypot(av.group.position.x - ride.position.x, av.group.position.z - ride.position.z) < 3.4
      && Math.abs(av.group.position.y - ride.position.y) < 1.2;
    const n = Math.min(av.bones.length, tr.bones.length);
    if (near) {
      tr.pos.copy(av.group.position);
      tr.quat.copy(av.group.quaternion);
      tr.hips.copy(av.hips.position);
      for (let i = 0; i < n; i++) tr.bones[i].copy(av.bones[i].quaternion);
    } else {
      const hit = raycastGroundBVH(w, tr.spot.x, tr.spot.y + 0.6, tr.spot.z, 1.2, 2.0);
      const gy = typeof hit === 'number' ? hit : hit?.y;
      if (Number.isFinite(gy)) tr.spot.y = gy;
      tr.pos.copy(tr.spot);
      tr.quat.setFromAxisAngle(_v1.set(0, 1, 0), ride.yaw);
      tr.hips.set(0, REST.hipsY, 0);
      for (let i = 0; i < n; i++) tr.bones[i].identity();
    }
    tr.active = true; tr.phase = 'mount'; tr.stage = 'step'; tr.ride = ride; tr.t = 0; tr.done = false;
    tr.dur = near ? clamp(0.5 + Math.hypot(av.group.position.x - tr.spot.x, av.group.position.z - tr.spot.z) * 0.14, 0.55, 0.9) : 0.6;
    ride.wake?.();
    return near && !summoned && !lc.fpActiva;
  }

  // Called first thing by the controller's dismountActiva: true = "not yet" (brake to a stop, step off, then this
  // module calls dismountActiva again to commit).
  function interceptDismount() {
    if (committing) return false;
    const ride = lc.activa;
    if (!ride || !lc.avatar || !viewer.walker || lc.fpActiva) return false;
    if (tr.active && tr.phase === 'dismount' && tr.ride === ride) return true;
    tr.active = true; tr.phase = 'dismount'; tr.stage = 'brake'; tr.ride = ride; tr.t = 0; tr.brakeT = 0; tr.done = false; tr.spotOk = false;
    return true;
  }

  // Where the rider ends up standing (validated); null = let the controller pick.
  function dismountSpot() {
    if (committing && tr.spotOk) return tr.spot.clone();
    const ride = lc.activa;
    return ride && standSpot(ride, fitOf(ride).dismount, _v4) ? _v4.clone() : null;
  }

  // weight w of the stored / standing pose over the riding pose just written by poseRider
  function mixPose(av, pos, quat, hips, bones, w) {
    av.group.position.lerp(pos, w);
    av.group.quaternion.slerp(quat, w);
    av.hips.position.lerp(hips, w);
    const n = Math.min(av.bones.length, tr.bones.length);
    for (let i = 0; i < n; i++) av.bones[i].quaternion.slerp(bones ? bones[i] : Q_IDENT, w);
  }

  const hooks = {
    input(ride, input, dt) {
      if (!ride.riderActive || !input) { ride.dreamSpeedCap = undefined; return input; }
      if (tr.active && tr.ride === ride) { ride.dreamSpeedCap = -1; return ZERO_INPUT; }
      ride.dreamSpeedCap = courtesyCap(ride);
      void dt;
      return input;
    },
    pose(ride, av, dt) {
      if (!tr.active || tr.ride !== ride) return;
      const fit = fitOf(ride);
      if (tr.phase === 'dismount' && tr.stage === 'brake') {
        tr.brakeT += dt;
        if (Math.abs(ride.speed) > 0.06 && tr.brakeT < 3) return;
        tr.stage = 'step'; tr.t = 0; tr.dur = 0.62;
        tr.spotOk = standSpot(ride, fit.dismount, tr.spot);
        if (!tr.spotOk) { tr.done = true; return; }
      }
      if (tr.done) {                                     // hold the end pose until update() commits
        if (tr.spotOk) { _q2.setFromAxisAngle(_v1.set(0, 1, 0), ride.yaw); _v2.set(0, REST.hipsY, 0); mixPose(av, tr.spot, _q2, _v2, null, 1); av.group.updateMatrixWorld(true); }
        return;
      }
      tr.t += dt;
      const k = ease(clamp(tr.t / tr.dur, 0, 1));
      const bump = Math.sin(Math.PI * k);
      if (tr.phase === 'mount') {
        mixPose(av, tr.pos, tr.quat, tr.hips, tr.bones, 1 - k);
      } else {
        _q2.setFromAxisAngle(_v1.set(0, 1, 0), ride.yaw);
        _v2.set(0, REST.hipsY, 0);
        mixPose(av, tr.spot, _q2, _v2, null, k);
      }
      // a small rise and one leg lifted across the saddle / over the sill sell the step
      av.group.position.y += bump * 0.05;
      const leg = av[fit.swingLeg];
      if (leg) {
        const lift = bump * bump * 0.7;
        leg.hip.quaternion.multiply(_q1.setFromAxisAngle(X_AXIS, lift));
        leg.knee.quaternion.multiply(_q1.setFromAxisAngle(X_AXIS, -lift * 1.2));
      }
      av.group.updateMatrixWorld(true);
      if (tr.t >= tr.dur) {
        if (tr.phase === 'mount') tr.active = false;
        else tr.done = true;
      }
    },
  };
  for (const K of Object.values(kinds)) K.ride.dreamHooks = hooks;
  if (scooter) scooter.dreamHooks = hooks;

  // ---- riding ---------------------------------------------------------------------------------------------------
  function activeKind() {
    return lc.ridingActiva ? kindOf(lc.activa) : null;
  }

  function mountSlot(kind, slotIndex = null) {
    const K = kinds[kind];
    if (!K || stub) return false;
    if (lc.boating || lc.ridingTram) { viewer.onStatus?.(`Step ashore to ride ${K.P.short}`); return false; }
    const w = viewer.walker;
    const foot = onFoot();
    let i = slotIndex;
    if (i === null) {
      // nearest parked one; beyond reach the one last used is brought over (beginMount)
      const ref = foot ? w.position : (viewer.controls?.target || viewer.camera.position);
      let best = Infinity;
      syncLiveSlot(K);
      K.slots.forEach((s, n) => { const d = Math.hypot(s.x - ref.x, -s.y - ref.z); if (d < best) { best = d; i = n; } });
      if (foot && best > SUMMON_M) i = K.live;
    }
    moveLiveTo(K, i);
    if (scooter) scooter.riderActive = false;
    lc.activa = K.ride;
    lc.toggleActiva();
    if (!lc.ridingActiva) { lc.activa = scooter; return false; }
    viewer.onStatus?.(K.P.status);
    return true;
  }

  function toggleRide(kind) {
    if (stub) return false;
    if (lc.ridingActiva) { lc.dismountActiva(); return true; }
    if (kind === 'scooter') {
      lc.activa = scooter;
      lc.toggleActiva();
      return Boolean(lc.ridingActiva);
    }
    return mountSlot(kind, null);
  }

  // the bicycle's bell and the cart's two-tone chime (true = handled; the scooter keeps its horn)
  function chime(freqs, gap, len, gain) {
    const a = lc.audio;
    a?._recordTrigger?.('bell', null, {});
    if (!a?.enabled || !a.ctx) return;
    const t0 = a.ctx.currentTime;
    freqs.forEach((f, i) => {
      for (const [mul, g] of [[1, gain], [2.76, gain * 0.35]]) {
        const osc = a.ctx.createOscillator(), env = a.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * mul, t0 + i * gap);
        env.gain.setValueAtTime(0.0001, t0 + i * gap);
        env.gain.linearRampToValueAtTime(g, t0 + i * gap + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + i * gap + len);
        osc.connect(env);
        env.connect(a.masterGain || a.ctx.destination);
        if (a.reverbSend) env.connect(a.reverbSend);
        osc.start(t0 + i * gap);
        osc.stop(t0 + i * gap + len + 0.02);
      }
    });
  }
  function horn() {
    const k = activeKind();
    if (k === 'bicycle') { chime([2090, 2090], 0.16, 0.5, 0.05); return true; }
    if (k === 'golfCart') { chime([784, 988], 0.14, 0.42, 0.045); return true; }
    return false;
  }
  // the cart's quiet motor
  let whirr = null;
  function updateWhirr() {
    const a = lc.audio;
    const cart = kinds.golfCart.ride;
    const on = lc.ridingActiva && lc.activa === cart;
    if (!whirr) {
      if (!on || !a?.enabled || !a.ctx) return;
      const osc = a.ctx.createOscillator(), filt = a.ctx.createBiquadFilter(), g = a.ctx.createGain();
      osc.type = 'triangle';
      filt.type = 'lowpass'; filt.frequency.value = 900;
      g.gain.value = 0;
      osc.connect(filt); filt.connect(g); g.connect(a.masterGain || a.ctx.destination);
      osc.start();
      whirr = { ctx: a.ctx, osc, g };
    }
    if (whirr.ctx !== a?.ctx) { whirr = null; return; }
    const sp = on ? Math.abs(cart.speed) : 0;
    const t = whirr.ctx.currentTime;
    whirr.osc.frequency.setTargetAtTime(150 + sp * 46, t, 0.08);
    whirr.g.gain.setTargetAtTime(on ? Math.min(0.016, 0.002 + sp * 0.0026) : 0, t, 0.12);
  }

  // ---- module surface -------------------------------------------------------------------------------------------
  const interactables = [];
  for (const K of Object.values(kinds)) {
    K.slots.forEach((s, i) => interactables.push({
      id: `ride-${K.kind}-${i}`, pos: s.pos, radius: 2.7, priority: 0.4,
      label: K.kind === 'bicycle' ? 'Ride the bicycle' : 'Drive the garden cart',
      enabled: () => !lc.ridingActiva && !tr.active,
      onUse: () => mountSlot(K.kind, i),
    }));
  }

  const parkedList = [];
  let parkedDirty = true;
  function parked() {
    if (!parkedDirty) return parkedList;
    parkedDirty = false;
    parkedList.length = 0;
    const cur = activeKind();
    if (scooter && cur !== 'scooter') parkedList.push({ kind: 'scooter', pos: [scooter.position.x, -scooter.position.z, scooter.position.y], yaw: scooter.yaw });
    for (const K of Object.values(kinds)) {
      syncLiveSlot(K);
      K.slots.forEach((s, i) => { if (!(cur === K.kind && i === K.live)) parkedList.push({ kind: K.kind, pos: [s.x, s.y, s.gy], yaw: s.yaw }); });
    }
    return parkedList;
  }

  let prevMode = null;
  let unlockTimer = 0;
  function update(dt) {
    if (stub) return;
    const riding = Boolean(lc.ridingActiva);
    // step-off finished: let the controller place the walker on the spot the pose already stands on
    if (tr.active && tr.phase === 'dismount' && tr.done && riding) {
      tr.active = false;
      committing = true;
      try { lc.dismountActiva(); } finally { committing = false; }
      lc._capturePoseFade?.(0.3);
    }
    if (tr.active && !lc.ridingActiva) tr.active = false;
    // the scooter gets its place back as soon as a bicycle / cart ride is over
    if (!lc.ridingActiva && lc.activa !== scooter) {
      const K = kinds[lc.activa.kind];
      lc.activa.dreamSpeedCap = undefined;
      lc.activa = scooter;
      if (K) syncLiveSlot(K);
      lc.updateLighting?.(viewer.gradeName || 'day');
      lc._syncUI?.();
      parkedDirty = true;
    }
    for (const K of Object.values(kinds)) if (lc.activa !== K.ride) K.ride.step(dt, null);
    if (lc.activa !== scooter) scooter.step(dt, null);

    const mode = lc.ridingActiva ? kindOf(lc.activa) : lc.boating ? 'boat' : lc.ridingTram ? 'tram' : null;
    if (mode !== prevMode) {
      if (prevMode) city.emit('vehicle', { kind: prevMode, riding: false });
      if (mode) city.emit('vehicle', { kind: mode, riding: true });
      prevMode = mode;
      parkedDirty = true;
      city.modules.ui?.sync?.();
    }
    updateFar();
    footPrev = onFoot();
    unlockTimer -= dt;
    if (unlockTimer <= 0) { unlockTimer = 2; refreshUnlocks(); }
    updateWhirr();
  }

  // ---- far-range stand-ins (Dream-only draw savings; hysteresis so nothing flickers at the threshold) ---------------
  const imp = scooter ? buildScooterImpostor(scooter, Object.values(kinds)[0]?.matPark) : null;
  if (imp) disposables.push(imp.geo);
  const uTrack = { value: new THREE.Vector2(0.7, 1) }, uCar = { value: new THREE.Vector2(0.35, 3.2) };
  const tramFar = stub ? null : buildTramFar(lc.tram, spec.districts?.sakuraTram?.trackPoints, uTrack, uCar);
  let prewarming = false;
  const GLASS_FAR = 46, GLASS_NEAR = 40;
  const _gp = new THREE.Vector3();
  function setImpostor(on) {
    imp.on = on;
    if (on) {
      // the paint may have been changed since the bake
      const pc = scooter.paintMat?.color, ca = imp.geo.attributes.color;
      if (pc) {
        const r = Math.round(clamp(pc.r, 0, 1) * 255), g = Math.round(clamp(pc.g, 0, 1) * 255), b = Math.round(clamp(pc.b, 0, 1) * 255);
        for (const [a, n] of imp.paint) for (let i = a; i < a + n; i++) { ca.array[i * 3] = r; ca.array[i * 3 + 1] = g; ca.array[i * 3 + 2] = b; }
        ca.needsUpdate = true;
      }
      for (const ch of imp.root.children) if (ch !== imp.mesh && ch.visible) { ch.visible = false; imp.hidden.push(ch); }
    } else {
      for (const ch of imp.hidden) ch.visible = true;
      imp.hidden.length = 0;
    }
    imp.mesh.visible = on || prewarming;
  }
  function updateFar() {
    const cam = viewer.camera;
    if (!cam?.isPerspectiveCamera || prewarming) return;
    const k = viewer.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / (cam.zoom || 1);
    if (imp && !imp.lock) {
      const own = lc.ridingActiva && lc.activa === scooter;
      const px = 2 * IMPOSTOR_R * k / Math.max(0.1, cam.position.distanceTo(scooter.group.position));
      const far = !own && (imp.on ? px < IMPOSTOR_OFF_PX : px < IMPOSTOR_ON_PX);
      if (far !== imp.on) setImpostor(far);
    }
    // distances are for the 50 degree lens; a longer one brings the real tram back from further off
    tramFar?.update(cam, Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / 0.4663 / (cam.zoom || 1));
    for (const g of glassMeshes) {
      const d2 = cam.position.distanceToSquared(g.getWorldPosition(_gp));
      const vis = g.visible ? d2 < GLASS_FAR * GLASS_FAR : d2 < GLASS_NEAR * GLASS_NEAR;
      if (vis !== g.visible) g.visible = vis;
    }
  }

  function updateLighting(grade, rain, state) {
    const dark = Boolean(state?.dark);
    for (const K of Object.values(kinds)) {
      K.ride.updateLighting(grade, rain);
      K.uPark.value.set(0.08, dark ? 0.3 : 0.12);
    }
    glassMat.opacity = dark ? 0.22 : 0.3;
    const L = lc.tram?.farLamps;
    if (L) {
      uTrack.value.x = L.soffit.emissiveIntensity;
      uCar.value.set(L.window.emissiveIntensity, L.head.emissiveIntensity);
    }
  }

  function setPrewarmVisible(on) {
    prewarming = on;
    if (imp) imp.mesh.visible = on || imp.on;
    if (on) for (const g of glassMeshes) g.visible = true;
    for (const K of Object.values(kinds)) {
      K.slots.forEach((s, i) => { s.mesh.visible = on ? true : i !== K.live; });
      const sp = K.model.spans.garland;
      if (sp) K.model.geo.setDrawRange(0, on || K.garland ? sp.istart + sp.icount : sp.istart);
    }
  }

  return {
    group,
    lightDefs: Object.values(kinds).map((K) => K.ride.headLight),
    interactables,
    toggleRide,
    activeKind,
    parked,
    colours,
    setColour,
    // controller hooks (Dream-guarded call sites in lake-city/index.js)
    beginMount,
    interceptDismount,
    dismountSpot,
    horn,
    update,
    updateLighting,
    setPrewarmVisible,
    telemetry() {
      const out = { active: activeKind(), transition: tr.active ? `${tr.phase}:${tr.stage}` : null, cap: Number.isFinite(lastCap) ? +lastCap.toFixed(2) : null, capWhy: lastCapWhy };
      for (const K of Object.values(kinds)) out[K.kind] = { tris: K.model.tris, slots: K.slots.length, live: K.live, colour: K.colourId, speedKmh: +(Math.abs(K.ride.speed) * 3.6).toFixed(1), asleep: K.ride._asleep };
      return out;
    },
    // fast-viewer / test access
    _debug: { kinds, tr, setGarland(on) { forceGarland = Boolean(on); refreshUnlocks(); }, impostor: () => imp, tramFar: () => tramFar, setImpostor: (on) => { if (!imp) return; imp.lock = on !== null; if (on !== null) setImpostor(Boolean(on)); } },
    dispose() {
      for (const u of unsub) u?.();
      if (whirr) { try { whirr.osc.stop(); whirr.g.disconnect(); } catch { /* context already closed */ } whirr = null; }
      if (scooter) {
        if (lc.activa !== scooter) lc.activa = scooter;
        delete scooter.dreamHooks;
        scooter.dreamSpeedCap = undefined;
      }
      for (const K of Object.values(kinds)) { K.ride.dreamHooks = null; K.ride.dispose(); }
      if (imp) { if (imp.on) setImpostor(false); imp.mesh.removeFromParent(); }
      tramFar?.dispose();
      for (const d of disposables) d.dispose();
      group.removeFromParent();
    },
  };
}
