// Small-craft dynamics for the lake: fixed-step hull motion, a real rowing stroke, and the world-space wake each hull
// leaves behind. Pure arithmetic (no Three.js), so the same route can be replayed at 30, 60 and 120 updates a second
// in the unit tests and gives the same path, the same number of blade entries and the same wake.
//
// Coordinates are FloorForge plan metres: x east, y north, yaw anticlockwise from +y. "forward" is (-sin yaw, cos yaw),
// "starboard" is (cos yaw, sin yaw).

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const finite = (v, d = 0) => (Number.isFinite(v) ? v : d);

export const BOAT_STEP = 1 / 60;
/** A disturbance on the lake loses 1/e of its height in this many seconds. */
export const LOCAL_WAVE_DECAY_S = 8;
/** Ring height per stamped metre, fitted once against the wave grid in `ripple-sim.js` (see boat-dynamics.test.js). */
const TRAIL_TO_WAVE = 0.21;

/** Accumulates frame time and runs `fn(h)` a whole number of fixed steps. A long frame is cut at `maxSteps`: the craft
 *  slows down for that one frame instead of jumping. Returns the fraction of a step left over, for interpolation. */
export class FixedStepper {
  constructor(h = BOAT_STEP, maxSteps = 6) { this.h = h; this.maxSteps = maxSteps; this.acc = 0; this.dropped = 0; }
  advance(dt, fn) {
    this.acc += clamp(finite(dt), 0, 1);
    let n = Math.floor(this.acc / this.h + 1e-6);
    if (n > this.maxSteps) { this.dropped += (n - this.maxSteps) * this.h; this.acc -= (n - this.maxSteps) * this.h; n = this.maxSteps; }
    for (let i = 0; i < n; i++) fn(this.h);
    this.acc = Math.max(0, this.acc - n * this.h);
    return clamp(this.acc / this.h, 0, 1);
  }
  reset() { this.acc = 0; }
}

// ---- Hulls ----
// waveSpeed is how fast the waves of that hull travel (m/s). It is well under the hull's own cruising speed, so the crests
// pile up into a V; the wave grid in `water.js` runs at the same number while that craft is steered, so what is drawn and
// what rocks the moored boats arrive together. stamp: every `gap` metres the hull presses the water down at the stern and
// lifts it at the bow, over these radii.
// ----------------------------------------------------------------------------------------------------------
export const HULLS = Object.freeze({
  // Varnished launch: planing hull, propeller wash, carves and banks into a turn.
  riva: Object.freeze({
    halfLength: 2.65, halfBeam: 0.92, clearance: 3.4, thrust: 7.6, thrustRun: 11.2, thrustAstern: 4.4, waveSpeed: 2.4, trailGain: 1,
    stamp: Object.freeze({ gap: 0.5, bow: 1.15, stern: 1.5, foam: 1.25 }),
    quad: 0.068, lin: 0.42, lateral: 2.3, turn: 1.15, yawLag: 3.4, maxSpeed: 8.2, maxSpeedRun: 11.5, bow: 2.5, stern: -2.75,
    trimHz: 0.72, trimZeta: 0.62, rollHz: 0.85, rollZeta: 0.5,
  }),
  // Clinker skiff: light, slippery (it keeps gliding between strokes), turned by pulling harder on one side.
  rowboat: Object.freeze({
    halfLength: 1.65, halfBeam: 0.58, clearance: 2.2, waveSpeed: 1.0, trailGain: 0.5,
    stamp: Object.freeze({ gap: 0.32, bow: 0.90, stern: 1.05, foam: 0.7 }), quad: 0.075, lin: 0.06, lateral: 1.5, turn: 1.05, yawLag: 2.4,
    maxSpeed: 3.1, maxSpeedRun: 4.4, bow: 1.45, stern: -1.5, trimHz: 0.9, trimZeta: 0.4, rollHz: 0.8, rollZeta: 0.28,
  }),
});

// ---- Rowing stroke ----------------------------------------------------------------------------------------------------
/** Oar geometry in boat space (metres). The rower faces the stern on the middle thwart, so the row-lock sits a forearm
 *  aft of the seat. blade, tip and grip are distances along the oar from the lock (grip is inboard, hence negative). */
export const OAR = Object.freeze({ lockX: 0.64, lockZ: 0.45, lockY: -0.30, blade: 1.50, tip: 1.74, grip: -0.45, inboard: -0.53 });
const DRIVE = 0.44; // share of the stroke with the blade in the water

/** Pose of one oar at `phase` (0..1). effort < 0 backs water: the same path travelled the other way.
 *  sweep > 0 = blade towards the bow, dip > 0 = blade down, feather 1 = blade upright in the water, 0 = flat over it. */
export function oarPose(phase, effort) {
  const p = (((effort < 0 ? 1 + DRIVE - phase : phase) % 1) + 1) % 1;
  const e = clamp(Math.abs(effort), 0, 1);
  const inDrive = p < DRIVE;
  const u = inDrive ? p / DRIVE : (p - DRIVE) / (1 - DRIVE);
  const ease = 0.5 - 0.5 * Math.cos(Math.PI * u);
  const reach = 0.66, finish = -0.56;
  const s = inDrive ? reach + (finish - reach) * ease : finish + (reach - finish) * ease;
  // The blade drops in at the catch and is lifted out at the finish; it is held clear on the way back.
  const wet = inDrive ? smooth(0, 0.14, u) * (1 - smooth(0.86, 1, u)) : 0;
  const lift = inDrive ? 0 : Math.sin(Math.PI * u);
  const active = smooth(0.04, 0.3, e);
  return {
    /** -1 at the catch, +1 at the finish: how far the rower has pulled. */
    pull: ((reach - s) / (reach - finish) * 2 - 1) * active,
    sweep: s * active * (0.72 + 0.28 * e),
    dip: active * (0.245 + 0.125 * wet - 0.16 * lift) + (1 - active) * 0.10,
    feather: active * wet,
    drive: inDrive ? Math.sin(Math.PI * u) * active : 0,
  };
}

/** Blade position in plan metres and its height above the boat's own waterline. side: -1 port, +1 starboard. */
export function bladePoint(st, side, pose, r = OAR.blade) {
  const cd = Math.cos(pose.dip), sd = Math.sin(pose.dip), cs = Math.cos(pose.sweep), ss = Math.sin(pose.sweep);
  const lx = side * (OAR.lockX + r * cd * cs), ly = OAR.lockY + r * cd * ss;
  const c = Math.cos(st.yaw), s = Math.sin(st.yaw);
  return { x: st.x + c * lx - s * ly, y: st.y + s * lx + c * ly, z: OAR.lockZ - r * sd };
}

export function makeCraftState(x, y, yaw) {
  return {
    x, y, yaw, speed: 0, slip: 0, yawRate: 0, throttle: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0,
    phase: 0, effortL: 0, effortR: 0, wetL: false, wetR: false, entries: 0, distance: 0,
    _bl: null, _br: null, _runL: 0, _runR: 0, _drips: [],
  };
}

/** Second-order spring towards `target`: rises, overshoots a little and settles, unlike a plain ease. */
function spring(st, key, target, hz, zeta, h) {
  const w = hz * Math.PI * 2, vk = `${key}V`;
  st[vk] += (w * w * (target - st[key]) - 2 * zeta * w * st[vk]) * h;
  st[key] += st[vk] * h;
}

/**
 * One fixed step of the craft the player is steering.
 *   input  { forward, steer, run }   steer > 0 turns to starboard
 *   env    { sd(x, y), surface(x, y), splash(x, y, radius, strength, foam) }
 *          sd: signed distance to the nearest thing the hull can touch (negative in open water)
 */
export function stepCraft(st, kind, input, h, env) {
  const H = HULLS[kind];
  const fwd = clamp(finite(input.forward), -1, 1), steer = clamp(finite(input.steer), -1, 1), run = Boolean(input.run);
  const u0 = st.speed;
  let accel = 0, trim = 0;
  if (kind === 'riva') {
    st.throttle += (fwd - st.throttle) * (1 - Math.exp(-h * (Math.abs(fwd) > Math.abs(st.throttle) ? 3.2 : 5.5)));
    accel = st.throttle >= 0 ? st.throttle * (run ? H.thrustRun : H.thrust) : st.throttle * H.thrustAstern;
    // The bow climbs over its own wave near 4 m/s, then the hull comes up on the plane and levels out.
    const a = Math.abs(u0);
    trim = 0.075 * Math.exp(-(((a - 4.3) / 1.9) ** 2)) + 0.034 * smooth(4.5, 8, a) + 0.018 * Math.max(0, st.throttle);
    if (u0 < 0) trim *= -0.45;
  } else {
    // Turning pulls harder on the outside oar; at rest one oar pulls while the other backs.
    const tl = clamp(fwd + steer * 0.7, -1, 1), tr = clamp(fwd - steer * 0.7, -1, 1);
    const k = 1 - Math.exp(-h * 4.5);
    st.effortL += (tl - st.effortL) * k; st.effortR += (tr - st.effortR) * k;
    const work = Math.max(Math.abs(st.effortL), Math.abs(st.effortR));
    const rate = 0.40 + 0.20 * (run ? 1 : 0); // strokes a second: 24 and 36 a minute
    if (work > 0.05) st.phase = (st.phase + rate * h * smooth(0.02, 0.3, work)) % 1;
    accel = rowSide(st, -1, st.effortL, run, h, env) + rowSide(st, 1, st.effortR, run, h, env);
    trim = clamp(accel * 0.012, -0.02, 0.03);
    dripBlades(st, h, env);
  }
  const maxF = run ? H.maxSpeedRun : H.maxSpeed;

  // Heading follows the rudder (or the uneven pull) with a lag; the hull's momentum does not turn with it.
  const bite = kind === 'riva' ? 0.35 + 0.65 * Math.min(1, Math.abs(u0) / 3) : 0.55 + 0.45 * Math.min(1, Math.abs(u0) / 1.5);
  const sign = kind === 'riva' && u0 < -0.2 ? -1 : 1; // rudder answers the other way going astern
  st.yawRate += (-steer * sign * H.turn * bite - st.yawRate) * (1 - Math.exp(-h * H.yawLag));
  const yaw1 = st.yaw + st.yawRate * h;
  const s0 = Math.sin(st.yaw), c0 = Math.cos(st.yaw), s1 = Math.sin(yaw1), c1 = Math.cos(yaw1);
  let vx = -s0 * u0 + c0 * st.slip, vy = c0 * u0 + s0 * st.slip;
  let u = -s1 * vx + c1 * vy, w = c1 * vx + s1 * vy;
  u += (accel - H.quad * u * Math.abs(u) - H.lin * u) * h;
  u = clamp(u, -maxF * 0.38, Math.max(maxF, Math.abs(u0) - 6 * h));
  w *= Math.exp(-h * (H.lateral + 0.35 * Math.abs(u)));
  st.yaw = yaw1;
  if (Math.abs(fwd) < 0.01 && Math.abs(u) < 0.02) u = 0;

  // Contact: lose the speed going into the bank, pier or moored hull, keep most of the speed along it.
  vx = -s1 * u + c1 * w; vy = c1 * u + s1 * w;
  if (env?.sd) {
    const nx = st.x + vx * h, ny = st.y + vy * h, d1 = env.sd(nx, ny);
    if (d1 > -H.clearance && d1 >= env.sd(st.x, st.y) - 1e-6) {
      const e = 0.25, gx = env.sd(nx + e, ny) - env.sd(nx - e, ny), gy = env.sd(nx, ny + e) - env.sd(nx, ny - e), gl = Math.hypot(gx, gy);
      if (gl > 1e-6) {
        const ax = gx / gl, ay = gy / gl, into = vx * ax + vy * ay;
        if (into > 0) {
          if (into > 0.35) env.splash?.(st.x + ax * H.halfBeam * 1.3, st.y + ay * H.halfBeam * 1.3, 0.9, Math.min(0.09, into * 0.03), Math.min(0.5, into * 0.12));
          vx -= ax * into * 1.12; vy -= ay * into * 1.12;
          const grip = Math.exp(-h * 2.2); vx *= grip; vy *= grip;
        }
      } else { vx = 0; vy = 0; }
      const tx = st.x + vx * h, ty = st.y + vy * h;
      if (env.sd(tx, ty) > -H.clearance && env.sd(tx, ty) > env.sd(st.x, st.y) + 1e-6) { vx = 0; vy = 0; }
      u = -s1 * vx + c1 * vy; w = c1 * vx + s1 * vy;
    }
  }
  st.x += vx * h; st.y += vy * h; st.distance += Math.hypot(vx, vy) * h;
  st.speed = finite(u); st.slip = finite(w);

  // A planing hull leans into the turn; a skiff is pushed the other way by its own weight.
  const lean = Math.atan2(u * st.yawRate, 9.81);
  spring(st, 'roll', clamp(kind === 'riva' ? lean * 0.62 : -lean * 0.5, -0.2, 0.2), H.rollHz, H.rollZeta, h);
  spring(st, 'pitch', trim, H.trimHz, H.trimZeta, h);
  for (const k of ['x', 'y', 'yaw', 'roll', 'pitch', 'rollV', 'pitchV', 'yawRate']) if (!Number.isFinite(st[k])) st[k] = 0;
  return st;
}

// One oar: thrust while the blade is under, one splash per entry, a bounded trail through the pull, drops off the tip.
function rowSide(st, side, effort, run, h, env) {
  const L = side < 0, wetKey = L ? 'wetL' : 'wetR', prevKey = L ? '_bl' : '_br', runKey = L ? '_runL' : '_runR';
  const back = effort < 0;
  const pose = oarPose(st.phase, effort);
  const tip = bladePoint(st, side, pose, OAR.tip), mid = bladePoint(st, side, pose);
  const wet = tip.z < (env?.surface ? env.surface(tip.x, tip.y) : 0) && Math.abs(effort) > 0.05;
  const prev = st[prevKey];
  if (wet && !st[wetKey]) {
    st.entries++; st[runKey] = 0;
    env?.splash?.(tip.x, tip.y, 0.42, 0.030 + 0.018 * Math.abs(effort), 0.22);
  } else if (wet && prev) {
    st[runKey] += Math.hypot(mid.x - prev.x, mid.y - prev.y);
    if (st[runKey] > 0.24) { st[runKey] -= 0.24; env?.splash?.(mid.x, mid.y, 0.40, -0.020 * Math.abs(effort), 0.16); }
  } else if (!wet && st[wetKey]) {
    env?.splash?.(tip.x, tip.y, 0.34, 0.024, 0.12);
    if (st._drips.length < 12) for (const t of [0.10, 0.24, 0.43]) st._drips.push([t, side]);
  }
  st[wetKey] = wet; st[prevKey] = mid;
  if (!wet) return 0;
  // Pull is strongest while the blade is moving faster than the hull; at cruising speed it only makes up for drag.
  const slip = clamp(1 - (back ? -st.speed : st.speed) / (run ? 3.6 : 2.7), 0, 1.4);
  return effort * pose.drive * (run ? 2.9 : 2.05) * (0.28 + 1.05 * slip);
}

function dripBlades(st, h, env) {
  for (let i = st._drips.length - 1; i >= 0; i--) {
    const d = st._drips[i]; d[0] -= h;
    if (d[0] > 0) continue;
    st._drips.splice(i, 1);
    const p = bladePoint(st, d[1], oarPose(st.phase, d[1] < 0 ? st.effortL : st.effortR), OAR.tip);
    env?.splash?.(p.x, p.y, 0.28, 0.010, 0);
  }
}

// ---- Wake ---------------------------------------------------------------------------------------------------------------
/** What a hull at `speed` pushes into the water: wave height (m) and foam (0..1). Shallow water makes it stand up. */
export function wakeSource(kind, speed, throttle = 0, depth = 3) {
  const a = Math.abs(speed), shoal = 1 + 0.35 * (1 - smooth(0.4, 1.6, depth));
  if (kind === 'riva') return { height: 0.135 * smooth(0.5, 6.5, a) * shoal, foam: clamp(0.16 * a / 4 + 0.5 * Math.abs(throttle) * smooth(0, 1.5, a) + 0.25 * smooth(4, 8, a), 0, 0.95) };
  return { height: 0.060 * smooth(0.3, 2.4, a) * shoal, foam: 0.07 * smooth(1.2, 3, a) };
}

/**
 * Where a hull has been: a ring buffer of world positions a fixed distance apart. Every sample is the start of one small
 * ring wave that travels outwards at the hull's own wave speed and fades, whether or not the boat is still there. Neighbouring rings
 * add up along a V behind a moving hull and bend with its path, which is what rocks another boat some seconds later.
 */
export class WakeTrail {
  constructor({ capacity = 160, spacing = 0.5, maxAge = 24, jump = 5, speed = 2, gain = 1 } = {}) {
    this.capacity = capacity; this.spacing = spacing; this.maxAge = maxAge; this.jump = jump; this.speed = speed; this.gain = gain;
    this.x = new Float32Array(capacity); this.y = new Float32Array(capacity); this.t = new Float64Array(capacity);
    this.h = new Float32Array(capacity); this.yaw = new Float32Array(capacity);
    this.head = 0; this.count = 0; this.total = 0; this._px = null; this._py = 0; this._run = 0;
    this._reach = { t: NaN, n: -1, x0: 0, x1: 0, y0: 0, y1: 0 };
  }

  clear() { this.count = 0; this._px = null; this._run = 0; }

  /** Call once per fixed step. onSample(x, y, heightM) fires for every new point, so ripples are spaced by distance, not frames. */
  advance(t, x, y, yaw, height, onSample = null) {
    if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(t))) return;
    if (this._px === null) { this._px = x; this._py = y; this._run = 0; return; }
    const dx = x - this._px, dy = y - this._py, d = Math.hypot(dx, dy);
    if (d > this.jump) { this.clear(); this._px = x; this._py = y; return; } // fast travel: the old wake is not ours
    let run = this._run + d;
    while (run >= this.spacing && d > 1e-9) {
      run -= this.spacing;
      const f = 1 - run / d, sx = this._px + dx * f, sy = this._py + dy * f;
      if (height > 1e-4) { this._push(t, sx, sy, yaw, height); onSample?.(sx, sy, height); }
    }
    this._run = run; this._px = x; this._py = y;
  }

  _push(t, x, y, yaw, h) {
    const i = this.head; this.x[i] = x; this.y[i] = y; this.t[i] = t; this.h[i] = h; this.yaw[i] = yaw;
    this.head = (i + 1) % this.capacity; this.count = Math.min(this.capacity, this.count + 1); this.total++;
  }

  /** Height (m) of this wake at a point. `minAge` skips the newest rings: a hull must not ride the wave it is making.
   *  `open(x, y)` returning false between the source and the point means land is in the way. */
  elevation(px, py, t, { minAge = 0, open = null } = {}) {
    if (!this.count) return 0;
    const R = this._reach; if (R.t !== t || R.n !== this.total) this._measureReach(t);
    if (px < R.x0 || px > R.x1 || py < R.y0 || py > R.y1) return 0;
    let sum = 0;
    for (let n = 0, i = this.head; n < this.count; n++) {
      i = i === 0 ? this.capacity - 1 : i - 1;
      const age = t - this.t[i];
      if (age > this.maxAge) break; // samples are in time order
      if (age < minAge) continue;
      const dx = px - this.x[i], dy = py - this.y[i], front = this.speed * age, far = front + 2.6, d2 = dx * dx + dy * dy;
      if (d2 > far * far || (front > 2.6 && d2 < (front - 2.6) * (front - 2.6))) continue; // its crest is elsewhere
      const r = Math.sqrt(d2), q = r - front;
      if (open && r > 2 && !(open(this.x[i] + dx * 0.4, this.y[i] + dy * 0.4) && open(this.x[i] + dx * 0.75, this.y[i] + dy * 0.75))) continue;
      sum += this.h[i] * TRAIL_TO_WAVE * Math.exp(-age / LOCAL_WAVE_DECAY_S - r / 22 - q * q * 0.62) * Math.cos(q * 2.86) / Math.sqrt(1 + r / 1.2);
    }
    return sum * this.gain;
  }

  /** The box that the rings have reached by now, found once for a moment: most of the lake is outside it. */
  _measureReach(t) {
    const R = this._reach; R.t = t; R.n = this.total; R.x0 = R.y0 = Infinity; R.x1 = R.y1 = -Infinity;
    for (let n = 0, i = this.head; n < this.count; n++) {
      i = i === 0 ? this.capacity - 1 : i - 1;
      const age = t - this.t[i]; if (age > this.maxAge) break;
      const far = this.speed * Math.max(0, age) + 2.6, x = this.x[i], y = this.y[i];
      if (x - far < R.x0) R.x0 = x - far; if (x + far > R.x1) R.x1 = x + far;
      if (y - far < R.y0) R.y0 = y - far; if (y + far > R.y1) R.y1 = y + far;
    }
  }

  /** Seconds since the newest sample, or Infinity. */
  age(t) { return this.count ? t - this.t[(this.head - 1 + this.capacity) % this.capacity] : Infinity; }
}

/** A moored hull (or lily pad, or lantern) nudged by local waves: rocks at its own pace and keeps rocking for a while. */
export class FloatResponse {
  constructor(hz = 0.7, zeta = 0.16) { this.w = hz * Math.PI * 2; this.z = zeta; this.s = new Float64Array(6); }
  get active() { const s = this.s; return Math.abs(s[0]) + Math.abs(s[2]) + Math.abs(s[4]) + Math.abs(s[1]) + Math.abs(s[3]) + Math.abs(s[5]) > 1e-5; }
  step(heave, pitch, roll, dt) {
    const s = this.s, n = Math.max(1, Math.min(4, Math.ceil(dt / 0.017))), h = Math.min(dt, 0.068) / n;
    for (let k = 0; k < n; k++) {
      const tg = [heave, pitch, roll];
      for (let a = 0; a < 3; a++) { s[a * 2 + 1] += (this.w * this.w * (tg[a] - s[a * 2]) - 2 * this.z * this.w * s[a * 2 + 1]) * h; s[a * 2] += s[a * 2 + 1] * h; }
    }
    for (let a = 0; a < 6; a++) if (!Number.isFinite(s[a])) s[a] = 0;
    return s;
  }
}
