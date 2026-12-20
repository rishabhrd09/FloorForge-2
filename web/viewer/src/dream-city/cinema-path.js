// Dream Lake City — cinema camera path engine (pure maths, no three.js, no DOM; used by ./cinema.js).
//
// A shot is plain JSON in plan space (x east, y north, z up, degrees for angles):
//   { kind: 'dolly' | 'rail' | 'orbit' | 'pan', duration, ease, keys: [{ t, eye, target, fov, roll?, ease? }], orbit, pan }
// compileShot() turns it into a sampler-friendly object once; sampleShot(compiled, time01, out) is then a pure,
// allocation-free function of time — so real-time playback, timeline scrubbing and frame-by-frame 4K export all see
// exactly the same camera.
//
//   dolly  centripetal Catmull-Rom through the eye keys, arc-length reparameterised (even speed inside a segment);
//          key times are honoured and blended with a monotone cubic time warp, so speed changes smoothly at keys.
//          Per-key ease shapes the segment that LEAVES the key (linear / inout / cinematic).
//   rail   the same track ridden at one constant speed (key times are replaced by arc length).
//   orbit  centre + radius + eye height + start angle + sweep (radius / height / lens may ease to an end value).
//   pan    a fixed eye sweeping its heading (tripod pan).
// The lens is interpolated as a focal length (full-frame mm), linear in path progress: dolly towards a subject while
// the keys widen the lens and you get a true dolly-zoom.

export const EASES = ['linear', 'inout', 'cinematic'];
export const KINDS = ['dolly', 'rail', 'orbit'];
export const MAX_KEYS = 24;
const SUB = 20; // arc-length samples per spline segment
const D2R = Math.PI / 180;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Vertical FOV (deg) <-> full-frame focal length (36 x 24 mm sensor). */
export const fovToFocal = (fov) => 12 / Math.tan(clamp(fov, 1, 170) * D2R * 0.5);
export const focalToFov = (mm) => (2 * Math.atan(12 / Math.max(1, mm))) / D2R;

const smooth = (u) => u * u * (3 - 2 * u);

/** Whole-shot envelope: time fraction -> progress fraction. */
export function easeEnvelope(id, u) {
  u = clamp(u, 0, 1);
  if (id === 'inout') return smooth(u);
  if (id === 'cinematic') {
    // Slow-in / slow-out ramps around a constant-speed cruise; never fully static, so the frame stays alive.
    const r = 0.22, v0 = 0.12, vc = 1 / (1 - r * (1 - v0));
    const ramp = (x) => { const y = x / r; return vc * r * (v0 * y + (1 - v0) * (y * y * y - 0.5 * y * y * y * y)); };
    if (u < r) return ramp(u);
    if (u > 1 - r) return 1 - ramp(1 - u);
    return ramp(r) + vc * (u - r);
  }
  return u;
}

// How much of a segment's cruising speed survives at its ends for each per-key ease.
const END_SPEED = { linear: 1, cinematic: 0.18, inout: 0 };

const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const vec3 = (v, d) => (Array.isArray(v) && v.length >= 3 && v.every((c) => Number.isFinite(Number(c)))
  ? [Number(v[0]), Number(v[1]), Number(v[2])] : (d ? [d[0], d[1], d[2]] : null));

/** Validate / normalise arbitrary JSON into a shot. Returns null when nothing usable is in there. */
export function sanitizeShot(raw, fallbackName = 'Shot') {
  if (!raw || typeof raw !== 'object') return null;
  const kind = raw.kind === 'pan' ? 'pan' : (KINDS.includes(raw.kind) ? raw.kind : 'dolly');
  const shot = {
    name: String(raw.name ?? raw.label ?? fallbackName).slice(0, 40),
    kind,
    duration: clamp(num(raw.duration, 12), 1, 600),
    ease: EASES.includes(raw.ease) ? raw.ease : 'cinematic',
    loop: ['none', 'loop', 'pingpong'].includes(raw.loop) ? raw.loop : 'none',
    keys: [],
    orbit: null,
    pan: null,
  };
  for (const k of Array.isArray(raw.keys) ? raw.keys.slice(0, MAX_KEYS) : []) {
    const eye = vec3(k?.eye), target = vec3(k?.target);
    if (!eye || !target) continue;
    shot.keys.push({
      t: clamp(num(k.t, NaN), 0, 1), eye, target, fov: clamp(num(k.fov, 46), 8, 110), roll: clamp(num(k.roll, 0), -45, 45),
      ease: EASES.includes(k.ease) ? k.ease : 'linear',
    });
  }
  normalizeKeyTimes(shot.keys);
  const o = raw.orbit || (raw.kind === 'orbit' && raw.center ? raw : null);
  if (o && vec3(o.center)) {
    shot.orbit = {
      center: vec3(o.center), radius: clamp(num(o.radius, 30), 0.5, 900), height: num(o.height, 8),
      startDeg: num(o.startDeg, 0), sweepDeg: clamp(num(o.sweepDeg, 90), -1440, 1440), fov: clamp(num(o.fov, 42), 8, 110),
      radiusEnd: o.radiusEnd == null ? null : clamp(num(o.radiusEnd, 30), 0.5, 900),
      heightEnd: o.heightEnd == null ? null : num(o.heightEnd, 8),
      fovEnd: o.fovEnd == null ? null : clamp(num(o.fovEnd, 42), 8, 110),
    };
  }
  const p = raw.pan || (raw.kind === 'pan' && raw.eye ? raw : null);
  if (p && vec3(p.eye)) {
    shot.pan = { eye: vec3(p.eye), startDeg: num(p.startDeg, 0), sweepDeg: clamp(num(p.sweepDeg, 90), -1440, 1440), pitchDeg: clamp(num(p.pitchDeg, 0), -80, 80), fov: clamp(num(p.fov, 48), 8, 110) };
  }
  if (kind === 'orbit' && !shot.orbit) shot.kind = 'dolly';
  if (kind === 'pan' && !shot.pan) shot.kind = 'dolly';
  if (!shot.keys.length && !shot.orbit && !shot.pan) return null;
  return shot;
}

/** Sort keys and make their times a clean 0 → 1 ramp (missing / colliding times are spread evenly). */
export function normalizeKeyTimes(keys) {
  const n = keys.length;
  if (!n) return keys;
  if (keys.some((k) => !Number.isFinite(k.t))) keys.forEach((k, i) => { k.t = n > 1 ? i / (n - 1) : 0; });
  keys.sort((a, b) => a.t - b.t);
  if (n === 1) { keys[0].t = 0; return keys; }
  const t0 = keys[0].t, span = keys[n - 1].t - t0;
  for (let i = 0; i < n; i++) keys[i].t = span > 1e-6 ? (keys[i].t - t0) / span : i / (n - 1);
  const gap = Math.min(0.01, 0.5 / n);
  for (let i = 1; i < n; i++) if (keys[i].t < keys[i - 1].t + gap) keys[i].t = keys[i - 1].t + gap;
  if (keys[n - 1].t > 1) { const s = 1 / keys[n - 1].t; for (const k of keys) k.t *= s; }
  keys[0].t = 0; keys[n - 1].t = 1;
  return keys;
}

// ---- centripetal Catmull-Rom ------------------------------------------------------------------------------------
function knot(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  return Math.max(1e-4, Math.sqrt(Math.sqrt(dx * dx + dy * dy + dz * dz)));
}

/** Point between p1 and p2 (u 0..1) of the centripetal Catmull-Rom through p0..p3 (Barry-Goldman pyramid). */
function crPoint(out, p0, p1, p2, p3, u) {
  const t1 = knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
  const t = t1 + u * (t2 - t1);
  for (let c = 0; c < 3; c++) {
    const a1 = (t1 - t) / t1 * p0[c] + t / t1 * p1[c];
    const a2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c];
    const a3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c];
    const b1 = (t2 - t) / t2 * a1 + t / t2 * a2;
    const b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3;
    out[c] = (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2;
  }
  return out;
}

// Control points with mirrored phantom ends, so the curve leaves the first key and reaches the last one straight.
function controlPoints(pts) {
  const n = pts.length;
  const first = [0, 1, 2].map((c) => 2 * pts[0][c] - pts[Math.min(1, n - 1)][c]);
  const last = [0, 1, 2].map((c) => 2 * pts[n - 1][c] - pts[Math.max(0, n - 2)][c]);
  return [first, ...pts, last];
}

// Monotone cubic (Fritsch-Carlson) slopes of y over x: no overshoot, C1.
function pchipSlopes(x, y) {
  const n = x.length;
  const m = new Float64Array(n);
  if (n < 2) return m;
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / Math.max(1e-9, x[i + 1] - x[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) { m[i] = 0; continue; }
    const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i];
    const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  return m;
}

function hermite(y0, y1, m0, m1, h, u) {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * h * m1;
}

function compileSpline(shot) {
  const keys = shot.keys;
  const n = keys.length;
  const eyeCP = controlPoints(keys.map((k) => k.eye));
  const tgtCP = controlPoints(keys.map((k) => k.target));
  // Arc-length table: cumulative length at SUB+1 uniform parameter steps of every segment.
  const table = new Float64Array(Math.max(1, n - 1) * (SUB + 1));
  const segLen = new Float64Array(Math.max(1, n - 1));
  const a = [0, 0, 0], b = [0, 0, 0];
  let total = 0;
  for (let i = 0; i < n - 1; i++) {
    let len = 0;
    crPoint(a, eyeCP[i], eyeCP[i + 1], eyeCP[i + 2], eyeCP[i + 3], 0);
    table[i * (SUB + 1)] = 0;
    for (let j = 1; j <= SUB; j++) {
      crPoint(b, eyeCP[i], eyeCP[i + 1], eyeCP[i + 2], eyeCP[i + 3], j / SUB);
      len += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      table[i * (SUB + 1) + j] = len;
      a[0] = b[0]; a[1] = b[1]; a[2] = b[2];
    }
    segLen[i] = len;
    total += len;
  }
  // Progress (arc-length fraction) at every key, and the key times the camera actually keeps.
  const sigma = new Float64Array(n), T = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    sigma[i] = total > 1e-6 ? acc / total : (n > 1 ? i / (n - 1) : 0);
    if (i < n - 1) acc += segLen[i];
  }
  const rail = shot.kind === 'rail' && total > 1e-6;
  for (let i = 0; i < n; i++) T[i] = rail ? sigma[i] : keys[i].t;
  for (let i = 1; i < n; i++) if (T[i] < T[i - 1] + 1e-5) T[i] = T[i - 1] + 1e-5;
  // Time warp slopes: smooth through the keys, pulled down where a segment asks to ease in or out.
  const m = pchipSlopes(T, sigma);
  if (!rail) {
    for (let i = 0; i < n - 1; i++) {
      const f = END_SPEED[keys[i].ease] ?? 1;
      if (f >= 1) continue;
      const lim = f * (sigma[i + 1] - sigma[i]) / (T[i + 1] - T[i]);
      m[i] = Math.min(m[i], lim);
      m[i + 1] = Math.min(m[i + 1], lim);
    }
  }
  const idx = keys.map((_, i) => i);
  const focal = keys.map((k) => fovToFocal(k.fov));
  const roll = keys.map((k) => k.roll || 0);
  return {
    kind: shot.kind, ease: shot.ease, n, keys, eyeCP, tgtCP, table, segLen, total, sigma, T, m, rail,
    focal, focalM: pchipSlopes(idx, focal), roll, rollM: pchipSlopes(idx, roll),
  };
}

function sampleSpline(c, tau, out) {
  const n = c.n;
  const k0 = c.keys[0];
  if (n === 1) {
    out.eye[0] = k0.eye[0]; out.eye[1] = k0.eye[1]; out.eye[2] = k0.eye[2];
    out.target[0] = k0.target[0]; out.target[1] = k0.target[1]; out.target[2] = k0.target[2];
    out.fov = k0.fov; out.roll = k0.roll || 0;
    return out;
  }
  const te = easeEnvelope(c.ease, tau);
  let i = 0;
  while (i < n - 2 && te > c.T[i + 1]) i++;
  const h = c.T[i + 1] - c.T[i];
  const u = clamp((te - c.T[i]) / h, 0, 1);
  // Segment-local progress w: from the arc-length time warp, or a plain ease when the eye does not travel at all.
  const ds = c.sigma[i + 1] - c.sigma[i];
  let w;
  if (ds > 1e-9) w = clamp((hermite(c.sigma[i], c.sigma[i + 1], c.m[i], c.m[i + 1], h, u) - c.sigma[i]) / ds, 0, 1);
  else {
    const e = c.rail ? 'linear' : c.keys[i].ease;
    w = e === 'inout' ? smooth(u) : e === 'cinematic' ? 0.18 * u + 0.82 * smooth(u) : u;
  }
  // Arc-length lookup inside the segment.
  let p = w;
  const len = c.segLen[i];
  if (len > 1e-6) {
    const base = i * (SUB + 1), want = w * len;
    let lo = 0, hi = SUB;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c.table[base + mid] <= want) lo = mid; else hi = mid; }
    const l0 = c.table[base + lo], l1 = c.table[base + hi];
    p = (lo + (l1 > l0 ? (want - l0) / (l1 - l0) : 0)) / SUB;
  }
  crPoint(out.eye, c.eyeCP[i], c.eyeCP[i + 1], c.eyeCP[i + 2], c.eyeCP[i + 3], p);
  crPoint(out.target, c.tgtCP[i], c.tgtCP[i + 1], c.tgtCP[i + 2], c.tgtCP[i + 3], w);
  out.fov = focalToFov(hermite(c.focal[i], c.focal[i + 1], c.focalM[i], c.focalM[i + 1], 1, w));
  out.roll = hermite(c.roll[i], c.roll[i + 1], c.rollM[i], c.rollM[i + 1], 1, w);
  return out;
}

/** Compile a (sanitised) shot. Returns null when the shot cannot be played yet. */
export function compileShot(shot) {
  if (!shot) return null;
  if (shot.kind === 'orbit') return shot.orbit ? { kind: 'orbit', ease: shot.ease, orbit: shot.orbit, n: 0 } : null;
  if (shot.kind === 'pan') return shot.pan ? { kind: 'pan', ease: shot.ease, pan: shot.pan, n: 0 } : null;
  if (!shot.keys?.length) return null;
  return compileSpline(shot);
}

/** True when the compiled shot actually moves (a single key is a still frame, playable only as a hold). */
export const isPlayable = (c) => Boolean(c && (c.kind === 'orbit' || c.kind === 'pan' || c.n >= 2));

/** Camera at time fraction tau (0..1) -> out { eye: [x, y, z], target: [x, y, z], fov, roll }. Allocation-free. */
export function sampleShot(c, tau, out) {
  tau = clamp(tau, 0, 1);
  sampleRaw(c, tau, out);
  // the baked clearance (clearShot): a smooth eye offset, linear in tau between its samples
  const cl = c.clear;
  if (cl) {
    const f = tau * (cl.n - 1), i = Math.min(cl.n - 2, Math.floor(f)), u = f - i, o = cl.off;
    for (let k = 0; k < 3; k++) out.eye[k] += o[i * 3 + k] + (o[i * 3 + 3 + k] - o[i * 3 + k]) * u;
  }
  return out;
}

function sampleRaw(c, tau, out) {
  if (c.kind === 'orbit') {
    const o = c.orbit;
    const e = easeEnvelope(c.ease, tau), s = smooth(tau);
    const ang = (o.startDeg + o.sweepDeg * e) * D2R;
    const r = o.radiusEnd == null ? o.radius : o.radius + (o.radiusEnd - o.radius) * s;
    out.eye[0] = o.center[0] + Math.cos(ang) * r;
    out.eye[1] = o.center[1] + Math.sin(ang) * r;
    out.eye[2] = o.heightEnd == null ? o.height : o.height + (o.heightEnd - o.height) * s;
    out.target[0] = o.center[0]; out.target[1] = o.center[1]; out.target[2] = o.center[2];
    out.fov = o.fovEnd == null ? o.fov : focalToFov(fovToFocal(o.fov) + (fovToFocal(o.fovEnd) - fovToFocal(o.fov)) * s);
    out.roll = 0;
    return out;
  }
  if (c.kind === 'pan') {
    const p = c.pan;
    const ang = (p.startDeg + p.sweepDeg * easeEnvelope(c.ease, tau)) * D2R;
    const cp = Math.cos(p.pitchDeg * D2R);
    out.eye[0] = p.eye[0]; out.eye[1] = p.eye[1]; out.eye[2] = p.eye[2];
    out.target[0] = p.eye[0] + Math.cos(ang) * cp * 60;
    out.target[1] = p.eye[1] + Math.sin(ang) * cp * 60;
    out.target[2] = p.eye[2] + Math.sin(p.pitchDeg * D2R) * 60;
    out.fov = p.fov; out.roll = 0;
    return out;
  }
  return sampleSpline(c, tau, out);
}

/** Orbit parameters that reproduce a given eye / target (the orbit starts exactly on the current view). */
export function orbitFromView(eye, target, fov, sweepDeg = 90) {
  const dx = eye[0] - target[0], dy = eye[1] - target[1];
  return {
    center: [target[0], target[1], target[2]], radius: Math.max(0.5, Math.hypot(dx, dy)), height: eye[2],
    startDeg: Math.atan2(dy, dx) / D2R, sweepDeg, fov, radiusEnd: null, heightEnd: null, fovEnd: null,
  };
}

/** Bake any compiled shot into evenly timed keys (orbit / pan -> editable dolly). */
export function bakeKeys(c, count = 5) {
  const out = { eye: [0, 0, 0], target: [0, 0, 0], fov: 46, roll: 0 };
  const lin = { ...c, ease: 'linear' };
  const keys = [];
  for (let i = 0; i < count; i++) {
    sampleShot(lin, i / (count - 1), out);
    keys.push({ t: i / (count - 1), eye: out.eye.map((v) => +v.toFixed(3)), target: out.target.map((v) => +v.toFixed(3)), fov: +out.fov.toFixed(2), roll: 0, ease: 'linear' });
  }
  return keys;
}

// ---- clearance ----------------------------------------------------------------------------------------------------
// A path drawn between keyframes knows nothing of the city: a dolly between two views either side of a villa runs
// through its walls, an orbit sweeps through a cypress, a rail dips into the lake. clearShot() samples the eye path
// against the world (probes injected by the caller, so this file stays free of three.js) and bakes a smooth eye
// offset that sampleShot() adds: the path is pushed aside or lifted over what it would hit, eased in and out over a
// few metres so the move stays a single fluid gesture. Keyframes whose own view is clear are kept exactly.
const CLEAR_STEP = 0.5;        // m of path per sample
const CLEAR_EASE = 2.2;        // m over which a correction eases in and out

// Separable box blur (3 passes ~ a gaussian), in place, per xyz component; tmp is scratch of the same size.
function blur3(a, tmp, n, r) {
  if (r < 1) return;
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 0; k < 3; k++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) acc += a[clamp(i, 0, n - 1) * 3 + k];
      for (let i = 0; i < n; i++) {
        tmp[i * 3 + k] = acc / (2 * r + 1);
        acc += a[clamp(i + r + 1, 0, n - 1) * 3 + k] - a[clamp(i - r, 0, n - 1) * 3 + k];
      }
    }
    a.set(tmp);
  }
}

/**
 * Bake clearance into a compiled shot (sets c.clear, or null when the path is already clear; returns a summary).
 *   probe(x, y, z, out3) -> writes the correction a plan-space eye point needs (zero vector when clear)
 *   cross(ax, ay, az, bx, by, bz) -> lift (m) the straight segment a -> b needs to clear what it passes through, or 0
 *   covered(x, y, z) -> lift (m) to rise above a roof / floor / deck overhead, or 0 in the open. A move between two
 *     keys in the open must not pass under cover (it would be inside a house); one from or to a key under cover (an
 *     interior, an arcade) may.
 */
export function clearShot(c, probe, cross, { iters = 4, covered = null } = {}) {
  if (!c || c.kind === 'pan' || !isPlayable(c)) { if (c) c.clear = null; return null; }
  c.clear = null;
  const tmp = { eye: [0, 0, 0], target: [0, 0, 0], fov: 46, roll: 0 };
  let len = 0, px = 0, py = 0, pz = 0;
  for (let i = 0; i <= 64; i++) {
    sampleShot(c, i / 64, tmp);
    if (i) len += Math.hypot(tmp.eye[0] - px, tmp.eye[1] - py, tmp.eye[2] - pz);
    px = tmp.eye[0]; py = tmp.eye[1]; pz = tmp.eye[2];
  }
  const n = clamp(Math.ceil(len / CLEAR_STEP) + 1, 32, 480);
  const P = new Float64Array(n * 3), off = new Float32Array(n * 3), need = new Float32Array(n * 3), scratch = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { sampleShot(c, i / (n - 1), tmp); P[i * 3] = tmp.eye[0]; P[i * 3 + 1] = tmp.eye[1]; P[i * 3 + 2] = tmp.eye[2]; }
  const step = Math.max(0.05, len / (n - 1)), r = Math.max(1, Math.round(CLEAR_EASE / step / 2.4));
  const o3 = [0, 0, 0];
  // what every sample needs, at the path as currently offset
  let measure = () => {
    let any = 0;
    for (let i = 0; i < n; i++) {
      o3[0] = 0; o3[1] = 0; o3[2] = 0;
      probe(P[i * 3] + off[i * 3], P[i * 3 + 1] + off[i * 3 + 1], P[i * 3 + 2] + off[i * 3 + 2], o3);
      need[i * 3] = o3[0]; need[i * 3 + 1] = o3[1]; need[i * 3 + 2] = o3[2];
    }
    for (let i = 0; i < n - 1; i++) {
      const a = i * 3, b = a + 3;
      const lift = cross(P[a] + off[a], P[a + 1] + off[a + 1], P[a + 2] + off[a + 2], P[b] + off[b], P[b + 1] + off[b + 1], P[b + 2] + off[b + 2]);
      if (lift > 0) { need[a + 2] = Math.max(need[a + 2], lift); need[b + 2] = Math.max(need[b + 2], lift); }
    }
    for (let i = 0; i < n * 3; i++) if (Math.abs(need[i]) > 0.01) any++;
    return any;
  };
  // keys kept exactly: a keyframe (or the orbit's opening view) that is clear on its own
  const pins = [];
  const keyEyes = c.kind === 'orbit' ? [[P[0], P[1], P[2]]] : c.keys.map((k) => k.eye);
  for (const e of keyEyes) {
    o3[0] = 0; o3[1] = 0; o3[2] = 0;
    probe(e[0], e[1], e[2], o3);
    if (Math.hypot(o3[0], o3[1], o3[2]) > 0.01) continue;
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = (P[i * 3] - e[0]) ** 2 + (P[i * 3 + 1] - e[1]) ** 2 + (P[i * 3 + 2] - e[2]) ** 2; if (d < bd) { bd = d; best = i; } }
    if (bd < 0.25) pins.push(best);
  }
  // which samples lie between two keys in the open (the orbit: all of it, when it opens in the open)
  const open = new Uint8Array(n);
  if (covered) {
    const idx = keyEyes.map((e) => {
      let best = 0, bd = Infinity;
      for (let i = 0; i < n; i++) { const d = (P[i * 3] - e[0]) ** 2 + (P[i * 3 + 1] - e[1]) ** 2 + (P[i * 3 + 2] - e[2]) ** 2; if (d < bd) { bd = d; best = i; } }
      return best;
    });
    const inOpen = keyEyes.map((e) => !(covered(e[0], e[1], e[2]) > 0));
    if (c.kind === 'orbit') open.fill(inOpen[0] ? 1 : 0);
    else for (let k = 0; k + 1 < idx.length; k++) if (inOpen[k] && inOpen[k + 1]) for (let i = idx[k]; i <= idx[k + 1]; i++) open[i] = 1;
  }
  const measure0 = measure;
  measure = () => {
    let any = measure0();
    if (covered) for (let i = 0; i < n; i++) {
      if (!open[i]) continue;
      const lift = covered(P[i * 3] + off[i * 3], P[i * 3 + 1] + off[i * 3 + 1], P[i * 3 + 2] + off[i * 3 + 2]);
      if (lift > 0.01) { if (!(Math.abs(need[i * 3 + 2]) > 0.01)) any++; need[i * 3 + 2] = Math.max(need[i * 3 + 2], lift); }
    }
    return any;
  };
  const raw = measure();
  if (!raw) return { samples: n, length: +len.toFixed(1), corrected: 0, maxShift: 0, pins: pins.length };
  const rawNeed = Float32Array.from(need);
  // 1. relax: add what is still needed, then smooth the whole offset field
  for (let it = 0; it < iters; it++) {
    if (it && !measure()) break;
    for (let i = 0; i < n * 3; i++) off[i] += need[i] * 1.15;
    blur3(off, scratch, n, r);
  }
  // 2. pin the clear keys: the offset eases to zero at them, reaching full strength by the first sample that needed it
  const hard = (i) => Math.abs(rawNeed[i * 3]) + Math.abs(rawNeed[i * 3 + 1]) + Math.abs(rawNeed[i * 3 + 2]) > 0.01;
  const wPin = new Float32Array(n).fill(1);
  for (const k of pins) {
    for (const dir of [-1, 1]) {
      let j = k + dir, R = 4 * r;
      while (j >= 0 && j < n && Math.abs(j - k) < 4 * r) { if (hard(j)) { R = Math.abs(j - k); break; } j += dir; }
      for (let i = k, d = 0; i >= 0 && i < n && d <= R; i += dir, d++) { const t = R > 0 ? d / R : 1; wPin[i] = Math.min(wPin[i], t * t * (3 - 2 * t)); }
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) off[i * 3 + k] *= wPin[i];
  // 3. whatever is still short, eased in with a raised-cosine bump either side (never touching a pinned key)
  if (measure()) {
    scratch.fill(0);
    const W = 2 * r;
    for (let i = 0; i < n; i++) {
      if (Math.abs(need[i * 3]) + Math.abs(need[i * 3 + 1]) + Math.abs(need[i * 3 + 2]) <= 0.01) continue;
      for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) {
        const w = (0.5 + 0.5 * Math.cos(Math.PI * (j - i) / (W + 1))) * (j === i ? 1 : wPin[j]);
        for (let k = 0; k < 3; k++) { const v = need[i * 3 + k] * 1.05 * w, q = scratch[j * 3 + k]; if (Math.abs(v) > Math.abs(q)) scratch[j * 3 + k] = v; }
      }
    }
    for (let i = 0; i < n * 3; i++) off[i] += scratch[i];
  }
  let maxShift = 0, maxLift = 0;
  for (let i = 0; i < n; i++) { maxShift = Math.max(maxShift, Math.hypot(off[i * 3], off[i * 3 + 1], off[i * 3 + 2])); maxLift = Math.max(maxLift, off[i * 3 + 2]); }
  const left = measure();
  c.clear = maxShift > 0.005 ? { n, off } : null;
  return { samples: n, length: +len.toFixed(1), corrected: raw, residual: left, maxShift: +maxShift.toFixed(2), maxLift: +maxLift.toFixed(2), pins: pins.length };
}
