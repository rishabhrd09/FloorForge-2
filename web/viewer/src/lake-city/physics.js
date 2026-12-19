// Shared real-life physical simulation kernels for Villa Lago (Bungalow Lake City):
//   1. 4-wave Trochoidal Gerstner water wave spectrum (1:1 mirrored in water.js LAKE_VERT)
//      + 3-point hull buoyancy solver for boats, swans & floating diyas.
//   2. Intermittent traveling atmospheric wind-gust field (calm lulls + sweeping gust fronts
//      + thresholded occasional leaf-rustle excitation for tall trees, flowers & grass).
//   3. 2-axis damped physical pendulum integrator (handheld & hanging lanterns).
//   4. GTA 6-inspired container liquid slosh & gravity-locked surface normal integrator
//      (peacock terracotta garden water bowl & drinking ripple excitation).

// 4 directional trochoidal Gerstner waves (wavelengths 16.0, 10.6, 7.2, 4.8 m;
// dispersion omega = sqrt(g * k) * 0.68 for sheltered alpine lake fetch; sum(Q*k*A) < 0.42 -> zero folding).
export const GERSTNER_WAVES = Object.freeze([
  Object.freeze({ dx: 0.84,  dz: 0.54,  k: 0.3927, omega: 1.335, amp: 0.044, steep: 0.42 }),
  Object.freeze({ dx: 0.48,  dz: 0.877, k: 0.5928, omega: 1.640, amp: 0.030, steep: 0.38 }),
  Object.freeze({ dx: 0.951, dz: -0.309, k: 0.8727, omega: 1.990, amp: 0.019, steep: 0.32 }),
  Object.freeze({ dx: -0.26, dz: 0.966, k: 1.3090, omega: 2.437, amp: 0.012, steep: 0.26 }),
]);

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-6, e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the exact 4-wave trochoidal Gerstner height, horizontal orbital shift,
 * and surface normal at FloorForge plan coordinates (planX, planY).
 * Matches water.js LAKE_VERT 1:1 (worldX = planX, worldZ = -planY).
 */
export function evalGerstnerWave(planX, planY, time, {
  calm = 0.52,
  rain = 0.0,
  freeze = 0.0,
  shoreDist = 12.0,
  waveScale = 1.0,
  windStrength = 1.0,
} = {}) {
  const wx = Number.isFinite(planX) ? planX : 0;
  const wz = Number.isFinite(planY) ? -planY : 0;
  const t = Number.isFinite(time) ? time : 0;

  const calmMul = 1.0 - Math.max(0, Math.min(1, calm)) * 0.62;
  const rainMul = 1.0 + Math.max(0, Math.min(1, rain)) * 0.62;
  const freezeAtten = 1.0 - smoothstep(0.0, 0.72, Math.max(0, Math.min(1, freeze)));
  const shoreAtten = smoothstep(0.45, 5.5, Math.max(0, shoreDist));
  const env = calmMul * rainMul * freezeAtten * shoreAtten * Math.max(0, waveScale) * (0.72 + 0.34 * Math.max(0, windStrength));

  if (env <= 1e-5) {
    return { height: 0, dx: 0, dz: 0, nx: 0, ny: 1, nz: 0 };
  }

  let dispX = 0, dispY = 0, dispZ = 0;
  let dHx = 0, dHz = 0, nySub = 0;
  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const amp = w.amp * env;
    const phase = w.k * (w.dx * wx + w.dz * wz) - w.omega * t;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const qa = w.steep * amp;
    dispX += qa * w.dx * c;
    dispY += amp * s;
    dispZ += qa * w.dz * c;
    const ka = w.k * amp;
    dHx += w.dx * ka * c;
    dHz += w.dz * ka * c;
    nySub += w.steep * ka * s;
  }

  const nxRaw = -dHx;
  const nyRaw = Math.max(0.25, 1.0 - nySub);
  const nzRaw = -dHz;
  const nLen = Math.hypot(nxRaw, nyRaw, nzRaw) || 1;
  return {
    height: dispY,
    dx: dispX,
    dz: dispZ,
    nx: nxRaw / nLen,
    ny: nyRaw / nLen,
    nz: nzRaw / nLen,
  };
}

/**
 * 3-point hydrostatic hull buoyancy solver (bow, port stern, starboard stern) coupled
 * directly to the Gerstner wave field. Returns heave height plus local hull pitch & roll.
 * Boat local -Z = forward (plan +Y when yaw = 0), local +X = starboard.
 */
export function sampleHullBuoyancy(planX, planY, yaw, time, {
  halfLength = 2.4,
  halfBeam = 0.85,
  calm = 0.52,
  rain = 0.0,
  freeze = 0.0,
  shoreDist = 12.0,
  windStrength = 1.0,
} = {}) {
  const fx = -Math.sin(yaw), fy = Math.cos(yaw); // forward in FloorForge plan XY
  const rx = Math.cos(yaw), ry = Math.sin(yaw);  // starboard (+X) in plan XY
  const opts = { calm, rain, freeze, shoreDist, windStrength };

  const bow = evalGerstnerWave(planX + fx * halfLength, planY + fy * halfLength, time, opts);
  const sternP = evalGerstnerWave(planX - fx * halfLength - rx * halfBeam, planY - fy * halfLength - ry * halfBeam, time, opts);
  const sternS = evalGerstnerWave(planX - fx * halfLength + rx * halfBeam, planY - fy * halfLength + ry * halfBeam, time, opts);
  const mid = evalGerstnerWave(planX, planY, time, opts);

  const sternH = (sternP.height + sternS.height) * 0.5;
  const heave = (mid.height * 0.45 + bow.height * 0.275 + sternH * 0.275);
  // Positive rotation.x lifts local -Z (bow up)!
  const pitch = Math.atan2(bow.height - sternH, Math.max(0.5, halfLength * 2.0));
  // Positive rotation.z lifts starboard (+X) and drops port (-X)
  const roll = Math.atan2(sternS.height - sternP.height, Math.max(0.4, halfBeam * 2.0));
  return { heave, pitch, roll, bowHeight: bow.height, sternHeight: sternH };
}

/**
 * Projects a world-space wave surface normal (nx, nz) into a craft's yaw-rotated local frame
 * (rotation.order = 'YXZ', local -Z = forward/bow, local +X = starboard).
 * Eliminates inverted/sideways wave tilt whenever yaw != 0!
 */
export function waveSlopeToLocalPitchRoll(nx, nz, yaw) {
  const snx = Number.isFinite(nx) ? nx : 0;
  const snz = Number.isFinite(nz) ? nz : 0;
  const y = Number.isFinite(yaw) ? yaw : 0;
  const c = Math.cos(y), s = Math.sin(y);
  // Height increases along (-nx, -nz); forward is (-sin(y), -cos(y)), starboard is (cos(y), -sin(y)).
  const pitch = snx * s + snz * c;
  const roll = -snx * c + snz * s;
  return { pitch, roll };
}

/**
 * Intermittent traveling atmospheric wind-gust field (CPU twin of GLSL foliage/grass gust shader).
 * Produces realistic calm lulls interspersed with sweeping gust fronts and occasional
 * high-frequency leaf flutter that ONLY awakens when a gust front arrives!
 */
export function sampleWindGust(worldX, worldZ, time, {
  windDirX = 0.84,
  windDirZ = 0.54,
  windStrength = 1.0,
  rain = 0.0,
} = {}) {
  const wx = Number.isFinite(worldX) ? worldX : 0;
  const wz = Number.isFinite(worldZ) ? worldZ : 0;
  const t = Number.isFinite(time) ? time : 0;
  const dl = Math.hypot(windDirX, windDirZ) || 1;
  const ux = windDirX / dl, uz = windDirZ / dl;
  const px = -uz, pz = ux;

  const along = wx * ux + wz * uz;
  const across = wx * px + wz * pz;

  // Two traveling atmospheric gust fronts sweeping downwind at ~5.2 m/s & ~3.4 m/s
  const front1 = Math.sin(along * 0.048 - t * 0.42 + Math.sin(across * 0.032 + t * 0.14) * 1.45) * 0.5 + 0.5;
  const front2 = Math.sin(along * 0.095 - t * 0.71 - across * 0.041 + 1.9) * 0.5 + 0.5;
  // Slow valley breathing lull envelope (long calm spells ~10-14s, punctuated by lively gusts)
  const lull = Math.sin(t * 0.29 + along * 0.015 + Math.cos(across * 0.021) * 1.1) * 0.5 + 0.5;

  const rawFront = front1 * 0.58 + front2 * 0.42;
  const peak = smoothstep(0.36, 0.92, rawFront * (0.48 + 0.62 * lull));
  // Shaped intermittent gust intensity: calm ambient breeze (~0.14) + occasional strong gust surges!
  const rainFloor = Math.max(0, Math.min(1, rain)) * 0.34;
  const strength = Math.max(0, windStrength);
  const gust = Math.min(1.85, (0.14 + rainFloor + Math.pow(peak, 1.75) * 1.15) * strength);
  // Occasional leaf flutter ONLY activates above gust threshold (trees sit quiet between gusts!)
  const leafFlutter = smoothstep(0.28, 0.82, peak + rainFloor * 0.55) * strength;
  return { gust, peak, leafFlutter, dirX: ux, dirZ: uz };
}

/**
 * 2-axis damped physical pendulum step for hanging lanterns & Nathan's handheld lantern.
 * Restoring gravity torque (-g/L * theta), viscous damping, inertial acceleration forcing (-a/L),
 * and lateral wind-gust drag torque.
 */
export function stepPendulum(state, {
  accelX = 0,
  accelZ = 0,
  windX = 0,
  windZ = 0,
  lengthM = 0.28,
  damping = 3.2,
  maxAngle = 0.52,
} = {}, dt = 0.016) {
  const s = state || { ax: 0, az: 0, vx: 0, vz: 0 };
  const h = Math.max(0.001, Math.min(0.04, Number.isFinite(dt) ? dt : 0.016));
  const L = Math.max(0.08, lengthM);
  const omega2 = 9.81 / L;

  const safeAx = Number.isFinite(accelX) ? Math.max(-18, Math.min(18, accelX)) : 0;
  const safeAz = Number.isFinite(accelZ) ? Math.max(-18, Math.min(18, accelZ)) : 0;
  const safeWx = Number.isFinite(windX) ? windX : 0;
  const safeWz = Number.isFinite(windZ) ? windZ : 0;

  // Semi-implicit Euler sub-stepped twice for unconditional stability
  const sub = 2;
  const sh = h / sub;
  for (let i = 0; i < sub; i++) {
    const torqueX = -omega2 * s.ax - damping * s.vx - (safeAz / L) * 0.85 + safeWz * 1.15;
    const torqueZ = -omega2 * s.az - damping * s.vz + (safeAx / L) * 0.85 - safeWx * 1.15;
    s.vx += torqueX * sh;
    s.vz += torqueZ * sh;
    s.ax += s.vx * sh;
    s.az += s.vz * sh;
    if (s.ax > maxAngle) { s.ax = maxAngle; s.vx *= -0.2; }
    else if (s.ax < -maxAngle) { s.ax = -maxAngle; s.vx *= -0.2; }
    if (s.az > maxAngle) { s.az = maxAngle; s.vz *= -0.2; }
    else if (s.az < -maxAngle) { s.az = -maxAngle; s.vz *= -0.2; }
  }
  return s;
}

/**
 * GTA 6 Beer-Bottle Liquid Surface Illusion Integrator:
 *   - Gravity-locked liquid normal stays level with world gravity (0, 1, 0)
 *   - Inertial slosh tilt responds dynamically to vessel acceleration / impacts (peacock beak dip, wind)
 *   - Motion-driven ripple amplitude surges proportionally to disturbance and decays smoothly
 *   - Fill-level parameter [0..1] controls vertical plane height inside the container.
 */
export function stepLiquidSlosh(state, {
  accelX = 0,
  accelZ = 0,
  impulse = 0,
  fillLevel = 0.72,
  stiffness = 28.0,
  damping = 4.6,
  rippleDecay = 1.85,
} = {}, dt = 0.016) {
  const s = state || { tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, rippleAmp: 0.06, fillLevel };
  const h = Math.max(0.001, Math.min(0.04, Number.isFinite(dt) ? dt : 0.016));
  const ax = Number.isFinite(accelX) ? Math.max(-15, Math.min(15, accelX)) : 0;
  const az = Number.isFinite(accelZ) ? Math.max(-15, Math.min(15, accelZ)) : 0;
  const imp = Number.isFinite(impulse) ? Math.max(0, impulse) : 0;

  // Damped harmonic slosh tilt against world-vertical gravity normal
  const fx = -stiffness * s.tiltX - damping * s.velX - ax * 0.35;
  const fz = -stiffness * s.tiltZ - damping * s.velZ - az * 0.35;
  s.velX += fx * h;
  s.velZ += fz * h;
  s.tiltX = Math.max(-0.32, Math.min(0.32, s.tiltX + s.velX * h));
  s.tiltZ = Math.max(-0.32, Math.min(0.32, s.tiltZ + s.velZ * h));

  // Motion-driven ripple amplitude scales with slosh velocity + discrete impact impulses
  const motionEnergy = Math.hypot(s.velX, s.velZ) * 0.45 + Math.hypot(ax, az) * 0.04 + imp;
  const targetAmp = Math.min(1.0, 0.05 + motionEnergy);
  if (targetAmp > s.rippleAmp) {
    s.rippleAmp = Math.min(1.0, s.rippleAmp + (targetAmp - s.rippleAmp) * Math.min(1, h * 14));
  } else {
    s.rippleAmp = Math.max(0.05, s.rippleAmp * Math.exp(-rippleDecay * h));
  }
  s.fillLevel = Math.max(0.05, Math.min(0.95, Number.isFinite(fillLevel) ? fillLevel : 0.72));
  return s;
}

// Reusable GLSL snippet for intermittent traveling atmospheric wind-gust fronts (calm lulls + gusts + leaf flutter).
export const GLSL_WIND_GUST_FN = /* glsl */`
vec2 vlcSampleWindGust(vec2 xz, float t, vec2 wdir, float wstr, float rain) {
  vec2 wn = normalize(wdir + vec2(1e-4));
  vec2 wp = vec2(-wn.y, wn.x);
  float along = dot(xz, wn);
  float across = dot(xz, wp);
  float f1 = sin(along * 0.048 - t * 0.42 + sin(across * 0.032 + t * 0.14) * 1.45) * 0.5 + 0.5;
  float f2 = sin(along * 0.095 - t * 0.71 - across * 0.041 + 1.9) * 0.5 + 0.5;
  float lull = sin(t * 0.29 + along * 0.015 + cos(across * 0.021) * 1.1) * 0.5 + 0.5;
  float peak = smoothstep(0.36, 0.92, (f1 * 0.58 + f2 * 0.42) * (0.48 + 0.62 * lull));
  float rFloor = clamp(rain, 0.0, 1.0) * 0.34;
  float gust = min(1.85, (0.14 + rFloor + pow(max(peak, 1e-4), 1.75) * 1.15) * wstr);
  float flutter = smoothstep(0.28, 0.82, peak + rFloor * 0.55) * wstr;
  return vec2(gust, flutter);
}
`;
