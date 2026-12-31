// Living eyes for everyone in the city: where they look, how they get there, and the lids.
//
// Nothing here knows about a skeleton. A LiveFace is told where the head points and where the interest lies (both as
// yaw / pitch from the body's front, radians, + left / + up) and says how far the eyes turn in the head and how far
// the lids are down. Eyes move the way eyes do: they rest on one spot (turning back against the head while it moves),
// then jump to the next in a few hundredths of a second; so they are always at a new target before the head is.
// Blinks close the lid all the way, fast down and slower up, at uneven intervals drawn from the person's own seed, so
// two people never keep time. The timelines carry their remainder from frame to frame: the same person lives the same
// minute at 30, 60 or 120 frames a second. No allocation after construction.
export const EYE_YAW = 0.46, EYE_UP = 0.24, EYE_DOWN = 0.34;      // (how far eyes turn in the head, rad)
export const BLINK = Object.freeze({ down: 0.075, shut: 0.045, up: 0.17, least: 1.3, spread: 3.1, most: 9.5 });
const JUMP = 0.075, REST_MIN = 0.16, FAST = 62;                    // rad off target before the eyes jump; s between jumps; 1/s of the jump itself

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (x) => x * x * (3 - 2 * x);

export class LiveFace {
  /** `seed` any number: the same seed gives the same person. */
  constructor(seed = 1) {
    this.a = (Math.imul(Math.floor(Math.abs(seed) * 977) + 11, 0x9e3779b1) ^ 0x5bd1e995) >>> 0; this.b = (this.a ^ 0x1b873593) >>> 0;
    for (let i = 0; i < 4; i++) { this._r(0); this._r(1); }
    /** Outputs: eye turn in the head, lid closure 0 open .. 1 shut, and how far the lids follow a lowered gaze (rad). */
    this.eyeYaw = 0; this.eyePitch = 0; this.shut = 0; this.lid = 0;
    this.fx = 0; this.fp = 0; this.ox = 0; this.op = 0; this.since = 1; this.wander = 0.4 + this._r(1) * 2;
    this.next = 0.6 + this._r(0) * 4.5; this.t = -1; this.depth = 1; this.k = 1; this.twice = false;
    this.blinks = 0; this.jumps = 0; this.lead = 0; this.life = 0; this.ph = 0;
  }
  // two streams, one for the lids and one for the gaze, so the order of their events never mixes them
  _r(which) { let s = which ? this.b : this.a; s = (s + 0x6d2b79f5) >>> 0; if (which) this.b = s; else this.a = s; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  _wait() { return Math.min(BLINK.most, BLINK.least - Math.log(1 - this._r(0) * 0.97) * BLINK.spread); }
  _blink(over) {
    const q = this._r(0); this.depth = q < 0.10 ? 0.55 : 1; this.k = q > 0.90 ? 1.7 : 0.9 + q * 0.25; this.twice = q > 0.2 && q < 0.31;   // (now and then a half blink, a slow one, or two in a row)
    this.t = over; this.blinks++; this.next = this.twice ? 0.34 : this._wait();
  }
  /** Blink now (a large turn of the head, a splash of rain): ignored while one is running. */
  blink() { if (this.t < 0) this._blink(0); }

  /**
   * One step. `headYaw`, `headPitch` where the head points now; `wantYaw`, `wantPitch` where the interest lies;
   * `calm` 0..1 stills the wandering (someone absorbed in what they do).
   */
  update(dt, headYaw, headPitch, wantYaw = headYaw, wantPitch = headPitch, calm = 0) {
    dt = dt > 0 ? Math.min(dt, 0.25) : 0; this.life += dt;
    // ---- the gaze
    this.since += dt; this.wander -= dt;
    if (this.wander <= 0) {
      const far = this._r(1) < 0.2 ? 2.6 : 1; this.wander += far > 1 ? 0.35 + this._r(1) * 0.5 : 0.45 + this._r(1) * 2.3; if (this.wander < 0) this.wander = 0.1;
      this.ox = (this._r(1) - 0.5) * 0.17 * far * (1 - 0.8 * calm); this.op = (this._r(1) - 0.55) * 0.09 * far * (1 - 0.8 * calm); this.since = Math.max(this.since, REST_MIN);
    }
    const tx = clamp(wantYaw + this.ox, headYaw - EYE_YAW, headYaw + EYE_YAW), tp = clamp(wantPitch + this.op, headPitch - EYE_DOWN, headPitch + EYE_UP), off = Math.hypot(tx - this.fx, tp - this.fp);
    if (this.since >= REST_MIN && off > JUMP) {
      if (off > 0.34 && this.t < 0 && this._r(1) < 0.45) this._blink(0);      // a long jump of the eyes often comes with a blink
      this.fx = tx; this.fp = tp; this.since = 0; this.jumps++;
    }
    // the point looked at stays put while the head turns under it; at the end of their travel the eyes go along
    this.fx = clamp(this.fx, headYaw - EYE_YAW, headYaw + EYE_YAW); this.fp = clamp(this.fp, headPitch - EYE_DOWN, headPitch + EYE_UP);
    const k = 1 - Math.exp(-dt * FAST); this.eyeYaw += (this.fx - headYaw - this.eyeYaw) * k; this.eyePitch += (this.fp - headPitch - this.eyePitch) * k;
    this.lead = Math.abs(wantYaw - headYaw) > 0.12 ? (this.eyeYaw * Math.sign(wantYaw - headYaw)) : 0;
    // ---- the lids
    if (this.t >= 0) this.t += dt; this.next -= dt; if (this.next <= 0) this._blink(-this.next);
    let c = 0;
    if (this.t >= 0) {
      const d = BLINK.down * this.k, s = d + BLINK.shut * this.k, u = s + BLINK.up * this.k; c = this.t < d ? ease(this.t / d) : this.t < s ? 1 : this.t < u ? 1 - ease((this.t - s) / (u - s)) : 0; if (this.t >= u) this.t = -1;
    }
    this.shut = c * this.depth; this.lid = this.eyePitch < 0 ? this.eyePitch * 0.85 : this.eyePitch * 0.45;
    return this;
  }
  /** Blinks a minute so far. */
  get rate() { return this.life > 1 ? this.blinks * 60 / this.life : 0; }
}

/**
 * Where a head that follows its target at `rate` (1/s) is being turned to, from its own motion: an exponential
 * follower moves at rate * (target - head), so the target is head + velocity / rate. Lets the eyes lead a head whose
 * driver only hands over the eased angle.
 */
export const aimAhead = (head, last, dt, rate = 3, max = 0.6) => (dt > 1e-4 ? head + clamp((head - last) / dt / rate, -max, max) : head);
