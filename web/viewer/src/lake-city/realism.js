// Realism telemetry for the avatar stroll and the wildlife (opt-in: nothing is sampled until enabled, so normal play
// pays nothing). Feeds LakeCityController.getRealismTelemetry() and the Golden Mile verifier's proof loop.
//
// - Foot skate: how far a planted foot's contact moves during one stance (heel and toe are both tracked and the
//   smaller drift counts, so the heel rising over a planted toe at push-off is not mistaken for sliding). With Lake
//   City's foot planter (avatar.footContacts) a stance is every frame the planter holds the foot on the ground:
//   walking, stopping, standing and turning in place alike, from touch-down to lift-off (the stance in progress
//   counts too). Without it, stances come from the gait phase (its mid-stance core, cos(phase) < -0.25).
//   stanceCoverage: the share of those gait-phase stance frames in which the planter really has the foot down, so a
//   planter that lifted feet to dodge the measure would show. With per-point grounds (heel end, ankle, ball, toe tip),
//   each point is tracked from the moment it is on the ground (within 1.2 cm), so a toe that comes down after a
//   heel strike, or a heel after a toe-first landing, is not counted as moving; until one is down, the whole foot is.
// - Sole ground error: with per-point grounds, the worse of how deep any sole point is in the ground under it and
//   how far the nearest one is above its ground (a planted sole touches somewhere and sinks in nowhere); without,
//   the sole's lowest point against the ground the foot IK stands it on.
// - Root jumps: avatar root moving more than walking explains in one frame (teleports, stand-up snaps).
// - Falls (safe-footing rescues), camera pullbacks and camera occlusion (geometry between the look target and the
//   camera, i.e. the camera inside or behind a wall), footsteps actually triggered by walking, peacock sips.
import * as THREE from 'three';

const SOLE_LOCAL = [0.065, 0, -0.13, -0.205].map((z) => new THREE.Vector3(0, 0, z));   // heel end, ankle, ball, toe tip
const NP = SOLE_LOCAL.length;
const ON_GROUND = 0.012;      // a sole point this close to its ground is down
const STANCE_COS = -0.25;     // mid-stance core of the avatar gait (cos(phase) < -0.25); skips strike and push-off
const MAX_STEPS = 4096;
const _pts = SOLE_LOCAL.map(() => new THREE.Vector3());

function xzDist(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * (sorted.length - 1))))];
}

export class RealismTelemetry {
  constructor({ ankleHeight = 0.098 } = {}) {
    this.enabled = false;
    this.ankleHeight = ankleHeight;
    this.reset();
  }

  reset() {
    this.frames = 0;
    this.steps = [];
    this.soleErrMax = 0;
    this.soleSamples = 0;
    this.rootJumpMax = 0;
    this.rootJumps = 0;
    this.falls = 0;
    this.camPullbackFrames = 0;
    this.camOccludedFrames = 0;
    this.camClipFrames = 0;
    this.camFrames = 0;
    this.fovMin = Infinity;
    this.fovMax = -Infinity;
    this.seatFrames = 0;
    this.seatOverFrames = 0;
    this.seatGapMaxCm = -Infinity;
    this.seatGapMinCm = Infinity;
    this.footsteps = 0;
    this.footstepSurfaces = {};
    this.peacockTouchFrames = 0;
    this.peacockSipsStart = null;
    this.peacockSips = 0;
    this.peacockBeakDepthMax = 0;
    // per foot: planted, the sole points at touch-down, which are down and where each came down, drift so far
    this._feet = [0, 1].map(() => ({
      planted: false, drift: 0,
      p0: SOLE_LOCAL.map(() => new THREE.Vector3()), on: SOLE_LOCAL.map(() => false), pT: SOLE_LOCAL.map(() => new THREE.Vector3()),
    }));
    this.phaseStanceFrames = 0;
    this.phaseStanceCovered = 0;
    this._prevRoot = null;
  }

  // One avatar frame, after updateLocomotion and the camera.
  sampleAvatar(avatar, { rootPos, speed = 0, dt = 1 / 60, onGround = true, fell = false, camPullback = false, camOccluded = false, camClip = false, fov = null } = {}) {
    if (!this.enabled || !avatar || !rootPos) return;
    this.frames++;
    if (this._prevRoot) {
      const moved = Math.hypot(rootPos.x - this._prevRoot.x, rootPos.y - this._prevRoot.y, rootPos.z - this._prevRoot.z);
      const excess = moved - speed * dt;
      if (excess > this.rootJumpMax) this.rootJumpMax = excess;
      if (excess > 0.12) this.rootJumps++;
    } else {
      this._prevRoot = new THREE.Vector3();
    }
    this._prevRoot.set(rootPos.x, rootPos.y, rootPos.z);
    if (fell) this.falls++;
    if (camPullback) this.camPullbackFrames++;
    if (camOccluded) this.camOccludedFrames++;
    if (camClip) this.camClipFrames++;
    if (Number.isFinite(fov)) {
      this.camFrames++;
      if (fov < this.fovMin) this.fovMin = fov;
      if (fov > this.fovMax) this.fovMax = fov;
    }

    const walking = onGround && (avatar.speedBlend ?? 0) > 0.08 && (avatar.airBlend ?? 0) < 0.05 && (avatar.crouchBlend ?? 0) < 0.15;
    const runB = Math.max(0, Math.min(1, avatar.runBlend ?? 0));
    const stanceCos = STANCE_COS - 0.35 * runB;   // -0.25 walking (~42% core), -0.60 sprinting (skips airborne flight phase)
    const legs = [[avatar.legL, avatar.walkPhase, avatar.footGroundL], [avatar.legR, avatar.walkPhase + Math.PI, avatar.footGroundR]];
    const contacts = avatar.footContacts;
    for (let k = 0; k < 2; k++) {
      const [leg, phase, ground] = legs[k];
      const foot = this._feet[k];
      const phaseStance = walking && Math.cos(phase) < stanceCos;
      let planted;
      if (contacts?.[k]) {
        planted = Boolean(leg?.ankle) && onGround && (avatar.airBlend ?? 0) < 0.05 && Boolean(contacts[k].planted);
        if (phaseStance) {
          this.phaseStanceFrames++;
          if (planted) this.phaseStanceCovered++;
        }
      } else {
        planted = Boolean(leg?.ankle) && phaseStance;
      }
      if (planted) {
        leg.ankle.updateWorldMatrix(true, false);
        for (let i = 0; i < NP; i++) _pts[i].copy(SOLE_LOCAL[i]).setY(-this.ankleHeight).applyMatrix4(leg.ankle.matrixWorld);
        const sole = contacts?.[k]?.soleGround;
        const perPoint = Array.isArray(sole) && sole.length === NP && sole.every(Number.isFinite);
        if (!foot.planted) {
          foot.planted = true;
          foot.drift = 0;
          for (let i = 0; i < NP; i++) { foot.p0[i].copy(_pts[i]); foot.on[i] = false; }
        }
        let d = Infinity;
        let anyOn = false;
        if (perPoint) {
          for (let i = 0; i < NP; i++) {
            if (!foot.on[i] && Math.abs(_pts[i].y - sole[i]) < ON_GROUND) { foot.on[i] = true; foot.pT[i].copy(_pts[i]); }
            if (foot.on[i]) { anyOn = true; d = Math.min(d, xzDist(_pts[i], foot.pT[i])); }
          }
        }
        if (!anyOn) d = Math.min(xzDist(_pts[0], foot.p0[0]), xzDist(_pts[NP - 1], foot.p0[NP - 1]));
        if (d > foot.drift) foot.drift = d;
        let err;
        if (perPoint) {
          let sink = 0, gap = Infinity;
          for (let i = 0; i < NP; i++) {
            const above = _pts[i].y - sole[i];
            sink = Math.max(sink, -above);
            gap = Math.min(gap, Math.max(0, above));
          }
          err = Math.max(sink, gap);
        } else {
          const groundY = Number.isFinite(ground) ? ground : rootPos.y;
          err = Math.abs(Math.min(_pts[0].y, _pts[NP - 1].y) - groundY);
        }
        if (err > this.soleErrMax) this.soleErrMax = err;
        this.soleSamples++;
      } else if (foot.planted) {
        foot.planted = false;
        if (this.steps.length < MAX_STEPS) this.steps.push(foot.drift);
      }
    }
  }

  footstep(surfaceId) {
    if (!this.enabled) return;
    this.footsteps++;
    const id = surfaceId || 'unknown';
    this.footstepSurfaces[id] = (this.footstepSurfaces[id] || 0) + 1;
  }

  // peacockDrink: { touching, sips, beakTip, waterY } from life.js (the drinking hero peacock at the bowl).
  samplePeacock(drink) {
    if (!this.enabled || !drink) return;
    if (this.peacockSipsStart === null) this.peacockSipsStart = drink.sips || 0;
    this.peacockSips = (drink.sips || 0) - this.peacockSipsStart;
    if (drink.touching && drink.beakTip) {
      this.peacockTouchFrames++;
      const depth = (drink.waterY ?? drink.beakTip.y) - drink.beakTip.y;
      if (depth > this.peacockBeakDepthMax) this.peacockBeakDepthMax = depth;
    }
  }

  // A hand resting on a bench armrest (seat-sequence.js armrestContact): how far the palm is above the top, and
  // whether it is over the armrest at all.
  sampleSeat(contact) {
    if (!this.enabled || !contact) return;
    this.seatFrames++;
    if (contact.over) this.seatOverFrames++;
    if (contact.gapCm > this.seatGapMaxCm) this.seatGapMaxCm = contact.gapCm;
    if (contact.gapCm < this.seatGapMinCm) this.seatGapMinCm = contact.gapCm;
  }

  snapshot() {
    // stances still in progress count as they stand
    const steps = [...this.steps, ...this._feet.filter((f) => f.planted).map((f) => f.drift)].sort((a, b) => a - b);
    const cm = (m) => +(m * 100).toFixed(2);
    return {
      enabled: this.enabled,
      frames: this.frames,
      footSkate: {
        steps: steps.length,
        maxCm: cm(steps.length ? steps[steps.length - 1] : 0),
        p95Cm: cm(percentile(steps, 95)),
        meanCm: cm(steps.length ? steps.reduce((a, b) => a + b, 0) / steps.length : 0),
      },
      soleGroundErrMaxCm: cm(this.soleErrMax),
      stanceCoverage: this.phaseStanceFrames ? +(this.phaseStanceCovered / this.phaseStanceFrames).toFixed(3) : null,
      soleSamples: this.soleSamples,
      rootJumpMaxM: +Math.max(0, this.rootJumpMax).toFixed(3),
      rootJumps: this.rootJumps,
      falls: this.falls,
      camPullbackFrames: this.camPullbackFrames,
      camOccludedFrames: this.camOccludedFrames,
      camClipFrames: this.camClipFrames,
      camera: this.camFrames ? { frames: this.camFrames, fovMin: +this.fovMin.toFixed(2), fovMax: +this.fovMax.toFixed(2) } : null,
      armrest: this.seatFrames ? {
        frames: this.seatFrames,
        overFrames: this.seatOverFrames,
        gapMinCm: +this.seatGapMinCm.toFixed(2),
        gapMaxCm: +this.seatGapMaxCm.toFixed(2),
      } : null,
      footsteps: { count: this.footsteps, surfaces: { ...this.footstepSurfaces } },
      peacock: { sips: this.peacockSips, touchFrames: this.peacockTouchFrames, beakDepthMaxCm: cm(this.peacockBeakDepthMax) },
    };
  }
}
