// Dream Lake City — Himshikhar Cricket: ball flight, pitch contact, bat and stump collisions (pure maths, no DOM/GL).
//
// Frame: the "pitch frame" in metres. Origin on the turf at the striker's middle stump, +x down the pitch towards the
// bowler, +y across (north on the Himshikhar square), +z up. Everything here is allocation-free per step and runs on
// a fixed 960 Hz step (well above the 240 Hz floor), so a 150 km/h ball moves ~4.3 cm per step and every contact is
// also resolved by an exact time-of-impact test on the swept segment, so nothing tunnels.
//
// Forces: gravity; quadratic drag (Cd 0.40, rho 1.12 for a 1.2 km hill ground); Magnus lift from spin
// (C_L = 0.5 * r|w|/|v|, i.e. a = k (w x v)); conventional swing as a side force across the line of flight from the
// seam angle, strongest at 28-36 m/s and fading at 41+ m/s, before the first bounce only. Pitch contact: normal
// restitution plus Coulomb friction on the contact-point slip (rolling sphere, I = 2/5 m r^2), which turns side-spin
// into turn, top-spin into skid and back-spin into a check; a little seam movement off the surface; a harder,
// bouncier band on a back-of-a-length. Outfield: softer, grabbier, then a rolling ball with grass resistance.

export const BALL = { mass: 0.163, radius: 0.036 };
BALL.area = Math.PI * BALL.radius * BALL.radius;
export const AIR = { rho: 1.12, cd: 0.40 };
export const G = 9.81;
export const STEP = 1 / 960;
export const KMH = 3.6;

const R = BALL.radius;
const K_DRAG = (0.5 * AIR.rho * AIR.cd * BALL.area) / BALL.mass;          // a = K_DRAG |v| v
const K_MAG = (0.25 * AIR.rho * BALL.area * R) / BALL.mass;              // a = K_MAG (w x v)
const K_SIDE = (0.5 * AIR.rho * BALL.area) / BALL.mass;                   // a = K_SIDE Cs v^2
const I_RATIO = 0.4;                                                      // I / (m r^2) for a solid sphere

/** Pitch geometry in the pitch frame (Laws of Cricket). */
export const PITCH = {
  length: 20.12, stumpH: 0.711, stumpR: 0.0175, stumpGap: 0.1143 - 0.0175, popping: 1.22, halfWidth: 1.525,
  bailZ: 0.724,
};

/** Surface table: restitution, friction and the rolling resistance once a ball runs along the ground. */
export const SURFACE = {
  pitch: { e: 0.55, mu: 0.26 },
  outfield: { e: 0.36, mu: 0.46 },
  rollDecel: 2.4,           // m/s^2 grass resistance on a rolling ball (plus drag)
  hardBand: [7, 12.5],      // metres from the striker's stumps where the strip is hardest (back of a length / short)
  hardBonus: 0.08,          // so a short ball climbs to the chest while a good length is at the top of off stump
};

export function onStrip(x, y) {
  return x > -2.6 && x < PITCH.length + 2.6 && Math.abs(y) < PITCH.halfWidth;
}

/** Conventional swing side-force coefficient for a seam angle (rad) at speed v (m/s); signed like the seam. */
export function swingCoefficient(seamAngle, v) {
  const a = Math.abs(seamAngle);
  if (a < 1e-4) return 0;
  // grows with seam angle up to ~20 degrees, then the boundary layer trips on both sides
  const angle = Math.sin(Math.min(a, 0.6) * 2.4) * Math.min(1, a / 0.35);
  const rise = smooth(14, 26, v), fall = 1 - smooth(37, 43, v);
  return Math.sign(seamAngle) * 0.19 * angle * rise * fall;
}

function smooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

export function createBall() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0,
    seam: 0,          // seam angle (rad, + towards +y) for swing
    seamDev: 0,       // lateral seam movement (m/s) taken off the first bounce on the strip
    bounces: 0, rolling: false, hitBat: false, t: 0,
    bounceX: NaN, bounceY: NaN, bounceT: NaN,
    // last contact info written by the collision routines
    contact: { kind: 0, t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, along: 0, across: 0, face: 0, e: 0, batSpeed: 0, inSpeed: 0, outSpeed: 0 },
  };
}

export function copyBall(dst, s) {
  dst.x = s.x; dst.y = s.y; dst.z = s.z; dst.vx = s.vx; dst.vy = s.vy; dst.vz = s.vz; dst.wx = s.wx; dst.wy = s.wy; dst.wz = s.wz;
  dst.seam = s.seam; dst.seamDev = s.seamDev; dst.bounces = s.bounces; dst.rolling = s.rolling; dst.hitBat = s.hitBat; dst.t = s.t;
  dst.bounceX = s.bounceX; dst.bounceY = s.bounceY; dst.bounceT = s.bounceT;
  return dst;
}

export function speedOf(s) { return Math.hypot(s.vx, s.vy, s.vz); }

/** Air acceleration (drag + Magnus + swing) at the current state, written into out[0..2]. */
function airAccel(s, out) {
  const v = Math.hypot(s.vx, s.vy, s.vz);
  let ax = -K_DRAG * v * s.vx, ay = -K_DRAG * v * s.vy, az = -K_DRAG * v * s.vz - G;
  // Magnus: w x v
  ax += K_MAG * (s.wy * s.vz - s.wz * s.vy);
  ay += K_MAG * (s.wz * s.vx - s.wx * s.vz);
  az += K_MAG * (s.wx * s.vy - s.wy * s.vx);
  if (s.bounces === 0 && !s.hitBat && s.seam !== 0 && v > 1) {
    // side force across the line of flight in the horizontal plane: L = (v x z) / |v_h|, towards +y for a ball
    // travelling to the striker (-x)
    const h = Math.hypot(s.vx, s.vy);
    if (h > 1e-3) {
      const cs = swingCoefficient(s.seam, v);
      const k = K_SIDE * cs * v * v / h;
      // (vx, vy, 0) x (0, 0, 1) = (vy, -vx, 0); for vx < 0 that points to +y
      ax += k * s.vy; ay += k * -s.vx;
    }
  }
  out[0] = ax; out[1] = ay; out[2] = az;
}

const _a = new Float64Array(3);

/**
 * Pitch / outfield contact at the current state (ball touching the ground plane z = R, moving down).
 * Normal restitution, then friction on the contact-point slip limited by mu * normal impulse.
 */
function groundContact(s, env) {
  const strip = onStrip(s.x, s.y);
  const surf = strip ? SURFACE.pitch : SURFACE.outfield;
  let e = surf.e * (env?.bounceScale ?? 1);
  if (strip && s.x > SURFACE.hardBand[0] && s.x < SURFACE.hardBand[1]) e += SURFACE.hardBonus;
  const vn = -s.vz;                                    // > 0 into the ground
  const jn = (1 + e) * vn;                             // normal impulse per unit mass
  s.vz = e * vn;
  // contact point velocity: v + w x r, r = (0, 0, -R)
  const cx = s.vx + (s.wy * -R), cy = s.vy - (s.wx * -R);
  const slip = Math.hypot(cx, cy);
  if (slip > 1e-6) {
    const mu = surf.mu * (env?.gripScale ?? 1);
    // impulse that would bring the contact point to rolling: slip / (1 + 1/I_RATIO) per unit mass
    const jStop = slip / (1 + 1 / I_RATIO);
    const jt = Math.min(mu * jn, jStop);
    const ux = -cx / slip, uy = -cy / slip;
    s.vx += jt * ux; s.vy += jt * uy;
    // torque r x J: r = (0,0,-R), J = (ux, uy, 0) jt -> (R uy, -R ux, 0) jt ; dw = that / (I_RATIO R^2)
    const k = jt / (I_RATIO * R);
    s.wx += k * uy; s.wy += -k * ux;
  }
  if (s.bounces === 0 && strip) s.vy += s.seamDev;
  // the strip and the grass both bleed some spin
  s.wx *= 0.82; s.wy *= 0.82; s.wz *= 0.7;
  if (s.bounces === 0) { s.bounceX = s.x; s.bounceY = s.y; s.bounceT = s.t; }
  s.bounces++;
  if (s.vz < 0.55) { s.vz = 0; s.rolling = true; }
}

/**
 * One fixed step of h seconds. Returns 1 if the ball touched the ground during the step, else 0.
 * env: { bounceScale?, gripScale? } (pitch character).
 */
export function stepBall(s, h, env = null) {
  if (s.rolling) {
    const v = Math.hypot(s.vx, s.vy);
    if (v < 1e-3) { s.vx = 0; s.vy = 0; s.t += h; return 0; }
    const dec = (SURFACE.rollDecel + K_DRAG * v * v) * h;
    const k = Math.max(0, v - dec) / v;
    s.vx *= k; s.vy *= k; s.vz = 0; s.z = R;
    s.x += s.vx * h; s.y += s.vy * h;
    // rolling without slipping about the horizontal axis
    s.wx = -s.vy / R; s.wy = s.vx / R; s.wz *= 0.98;
    s.t += h;
    return 0;
  }
  // semi-implicit Euler with a midpoint drag estimate (second order for the dominant terms at 960 Hz)
  airAccel(s, _a);
  const mvx = s.vx + _a[0] * h * 0.5, mvy = s.vy + _a[1] * h * 0.5, mvz = s.vz + _a[2] * h * 0.5;
  const ox = s.vx, oy = s.vy, oz = s.vz;
  s.vx = mvx; s.vy = mvy; s.vz = mvz;
  airAccel(s, _a);
  s.vx = ox + _a[0] * h; s.vy = oy + _a[1] * h; s.vz = oz + _a[2] * h;
  const z0 = s.z;
  const nz = s.z + (oz + s.vz) * 0.5 * h;
  if (nz <= R && s.vz < 0) {
    // exact time of impact inside the step (linear in z over the step)
    const f = z0 > R ? Math.max(0, Math.min(1, (z0 - R) / Math.max(1e-9, z0 - nz))) : 0;
    s.x += (ox + s.vx) * 0.5 * h * f; s.y += (oy + s.vy) * 0.5 * h * f; s.z = R;
    s.t += h * f;
    groundContact(s, env);
    const rest = h * (1 - f);
    s.x += s.vx * rest; s.y += s.vy * rest; s.z = R + s.vz * rest;
    s.t += rest;
    return 1;
  }
  s.x += (ox + s.vx) * 0.5 * h; s.y += (oy + s.vy) * 0.5 * h; s.z = nz;
  s.t += h;
  return 0;
}

// ---------------------------------------------------------------------------------------------------------------------
// Delivery solver: the release velocity (fixed speed) that lands the ball on a chosen spot under the full model.
// ---------------------------------------------------------------------------------------------------------------------
const _sim = createBall();

/** Simulate from the given launch until the first bounce; returns true and fills out {x,y,t,vz,v} on a bounce. */
export function flyToBounce(rel, vel, spin, seam, out, maxT = 3) {
  const s = _sim;
  s.x = rel[0]; s.y = rel[1]; s.z = rel[2]; s.vx = vel[0]; s.vy = vel[1]; s.vz = vel[2];
  s.wx = spin[0]; s.wy = spin[1]; s.wz = spin[2]; s.seam = seam; s.seamDev = 0; s.bounces = 0; s.rolling = false; s.hitBat = false; s.t = 0;
  while (s.t < maxT) {
    if (stepBall(s, STEP)) { out.x = s.bounceX; out.y = s.bounceY; out.t = s.bounceT; out.v = speedOf(s); return true; }
    if (s.x < -3) break;
  }
  out.x = s.x; out.y = s.y; out.t = s.t; out.v = speedOf(s);
  return false;
}

/**
 * Find the launch velocity of magnitude `speed` from `rel` [x,y,z] that pitches at `target` [x,y] (pitch frame),
 * with spin [wx,wy,wz] (rad/s) and seam angle. Writes the velocity into outVel and returns the flight time to the
 * bounce (s), or NaN if it failed. A secant/Newton iteration on (elevation, azimuth).
 */
export function solveRelease(rel, target, speed, spin, seam, outVel) {
  const dx0 = target[0] - rel[0], dy0 = target[1] - rel[1];
  const dist = Math.hypot(dx0, dy0);
  let az = Math.atan2(dy0, dx0);
  // no-drag guess for the elevation (flat, downward for pace)
  let el = Math.atan2(-rel[2] + 0.5 * G * (dist / speed) ** 2, dist);
  const res = { x: 0, y: 0, t: 0, v: 0 };
  const fire = (e, a) => {
    const c = Math.cos(e);
    outVel[0] = speed * c * Math.cos(a); outVel[1] = speed * c * Math.sin(a); outVel[2] = speed * Math.sin(e);
    flyToBounce(rel, outVel, spin, seam, res);
    // error measured along / across the aim line
    const ex = res.x - target[0], ey = res.y - target[1];
    return [ex * Math.cos(az) + ey * Math.sin(az), -ex * Math.sin(az) + ey * Math.cos(az), res.t];
  };
  let t = NaN;
  for (let it = 0; it < 12; it++) {
    const [along, across, tt] = fire(el, az);
    t = tt;
    if (Math.abs(along) < 0.01 && Math.abs(across) < 0.01) break;
    const d = 2e-4;
    const [a1] = fire(el + d, az);
    const [, c2] = fire(el, az + d);
    const dAl = (a1 - along) / d, dAz = (c2 - across) / d;
    if (Math.abs(dAl) > 1e-6) el -= Math.max(-0.08, Math.min(0.08, along / dAl));
    if (Math.abs(dAz) > 1e-6) az -= Math.max(-0.08, Math.min(0.08, across / dAz));
  }
  fire(el, az);
  return t;
}

// ---------------------------------------------------------------------------------------------------------------------
// Bat. Local frame: origin at the grip (between the hands), +y down the bat towards the toe, +z out of the face, +x
// across the face. The blade is a box, the handle a thin box; poses are {p:[x,y,z], q:[x,y,z,w]} in the pitch frame.
// ---------------------------------------------------------------------------------------------------------------------
export const BAT = {
  length: 0.86, handleTop: -0.13, bladeTop: 0.17, toe: 0.73,
  halfWidth: 0.054, face: 0.016, back: -0.034, handleR: 0.017,
  sweet: 0.56,                 // distance from the grip to the sweet spot along +y
  mass: 1.2,
};

export function makePose() { return { p: [0, 0, 0], q: [0, 0, 0, 1] }; }

export function copyPose(d, s) { d.p[0] = s.p[0]; d.p[1] = s.p[1]; d.p[2] = s.p[2]; d.q[0] = s.q[0]; d.q[1] = s.q[1]; d.q[2] = s.q[2]; d.q[3] = s.q[3]; return d; }

/** Rotate vector v by quaternion q into out. */
export function qRotate(q, x, y, z, out) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  out[0] = ix * qw + iw * -qx + iy * -qz - iz * -qy;
  out[1] = iy * qw + iw * -qy + iz * -qx - ix * -qz;
  out[2] = iz * qw + iw * -qz + ix * -qy - iy * -qx;
  return out;
}

/** Inverse-rotate (conjugate). */
export function qUnrotate(q, x, y, z, out) {
  const c = _qc; c[0] = -q[0]; c[1] = -q[1]; c[2] = -q[2]; c[3] = q[3];
  return qRotate(c, x, y, z, out);
}
const _qc = [0, 0, 0, 1];

export function qSlerp(a, b, t, out) {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];
  let cos = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let k0, k1;
  if (cos > 0.9995) { k0 = 1 - t; k1 = t; } else {
    const th = Math.acos(cos), sn = Math.sin(th);
    k0 = Math.sin((1 - t) * th) / sn; k1 = Math.sin(t * th) / sn;
  }
  out[0] = a[0] * k0 + bx * k1; out[1] = a[1] * k0 + by * k1; out[2] = a[2] * k0 + bz * k1; out[3] = a[3] * k0 + bw * k1;
  const l = Math.hypot(out[0], out[1], out[2], out[3]) || 1;
  out[0] /= l; out[1] /= l; out[2] /= l; out[3] /= l;
  return out;
}

export function lerpPose(a, b, t, out) {
  out.p[0] = a.p[0] + (b.p[0] - a.p[0]) * t; out.p[1] = a.p[1] + (b.p[1] - a.p[1]) * t; out.p[2] = a.p[2] + (b.p[2] - a.p[2]) * t;
  qSlerp(a.q, b.q, t, out.q);
  return out;
}

/** Point in bat-local coordinates -> pitch frame. */
export function batToWorld(pose, x, y, z, out) {
  qRotate(pose.q, x, y, z, out);
  out[0] += pose.p[0]; out[1] += pose.p[1]; out[2] += pose.p[2];
  return out;
}

const _l0 = [0, 0, 0], _l1 = [0, 0, 0], _w0 = [0, 0, 0], _w1 = [0, 0, 0], _n = [0, 0, 0];
const _hit = { t: 0, axis: 0, sign: 0 };

// segment p0->p1 against the box [mn, mx] (already expanded by the ball radius); entry fraction or -1
function segBox(p0, p1, mnx, mny, mnz, mxx, mxy, mxz, hit) {
  let t0 = 0, t1 = 1, axis = -1, sign = 0;
  const mn = [mnx, mny, mnz], mx = [mxx, mxy, mxz];
  for (let k = 0; k < 3; k++) {
    const d = p1[k] - p0[k];
    if (Math.abs(d) < 1e-12) {
      if (p0[k] < mn[k] || p0[k] > mx[k]) return -1;
      continue;
    }
    let ta = (mn[k] - p0[k]) / d, tb = (mx[k] - p0[k]) / d, sg = -1;
    if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; sg = 1; }
    if (ta > t0) { t0 = ta; axis = k; sign = sg; }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }
  if (axis < 0) {
    // started inside: leave through the nearest face
    let best = Infinity;
    for (let k = 0; k < 3; k++) {
      const dl = p0[k] - mn[k], dh = mx[k] - p0[k];
      if (dl < best) { best = dl; axis = k; sign = -1; }
      if (dh < best) { best = dh; axis = k; sign = 1; }
    }
    t0 = 0;
  }
  hit.t = t0; hit.axis = axis; hit.sign = sign;
  return t0;
}

/**
 * Coefficient of restitution of the blade at a point: best at the sweet spot, falling towards the toe, the shoulder and
 * the edges (a mis-hit loses the ball's pace into the bat's vibration).
 */
export function bladeRestitution(along, across) {
  const d = Math.abs(along - BAT.sweet);
  const toward = along > BAT.sweet ? 0.17 : 0.3;                   // the toe is closer, so it falls off faster
  const k = Math.min(1, d / toward);
  const edge = Math.min(1, Math.max(0, (Math.abs(across) - 0.028) / 0.026));
  return 0.5 - 0.27 * k * k - 0.16 * edge;
}

/** Effective (hitting) mass of the bat at a point along it: heaviest near the middle of the blade. */
export function batEffectiveMass(along) {
  const d = Math.abs(along - 0.48);
  return Math.max(0.35, 1.0 - 1.4 * d * d - 0.5 * d);
}

/**
 * Swept ball vs bat over one step: the bat moves from pose a to pose b while the ball moved from (x0,y0,z0) to its
 * current state. On contact the ball is placed at the contact point, its velocity resolved by the impulse model and
 * s.contact filled; returns true.
 */
export function collideBat(s, x0, y0, z0, a, b, h, eScale = 1) {
  // ball segment in the bat's local frame at each end of the step (relative motion -> exact for a translating bat,
  // second-order for a rotating one at 960 Hz)
  qUnrotate(a.q, x0 - a.p[0], y0 - a.p[1], z0 - a.p[2], _l0);
  qUnrotate(b.q, s.x - b.p[0], s.y - b.p[1], s.z - b.p[2], _l1);
  let t = segBox(_l0, _l1, -BAT.halfWidth - R, BAT.bladeTop - R, BAT.back - R, BAT.halfWidth + R, BAT.toe + R, BAT.face + R, _hit);
  let part = 1;
  if (t < 0) {
    t = segBox(_l0, _l1, -BAT.handleR - R, BAT.handleTop, -BAT.handleR - R, BAT.handleR + R, BAT.bladeTop, BAT.handleR + R, _hit);
    part = 2;
    if (t < 0) return false;
  }
  // contact point (local) and the local normal of the face it entered through
  const lx = _l0[0] + (_l1[0] - _l0[0]) * t, ly = _l0[1] + (_l1[1] - _l0[1]) * t, lz = _l0[2] + (_l1[2] - _l0[2]) * t;
  _n[0] = 0; _n[1] = 0; _n[2] = 0; _n[_hit.axis] = _hit.sign;
  // the blade's long edges are rounded: an edge hit leaves along a normal between the face and the side
  let face = 0;
  if (part === 1) {
    if (_hit.axis === 2 && _hit.sign > 0) face = 1;                                     // the face
    else if (_hit.axis === 2) face = -1;                                                 // the back of the bat
    else if (_hit.axis === 0) face = 2;                                                  // an edge
    if (face === 1 && Math.abs(lx) > BAT.halfWidth - 0.012) {
      const k = (Math.abs(lx) - (BAT.halfWidth - 0.012)) / 0.012;
      _n[0] = Math.sign(lx) * Math.min(1, k) * 0.9; _n[2] = 1;
      const l = Math.hypot(_n[0], _n[2]); _n[0] /= l; _n[2] /= l;
      face = k > 0.45 ? 2 : 1;
    }
  } else face = 3;
  // pose at the moment of contact, and the bat surface velocity there
  const pc = _pc; lerpPose(a, b, t, pc);
  batToWorld(a, lx, ly, lz, _w0);
  batToWorld(b, lx, ly, lz, _w1);
  const bvx = (_w1[0] - _w0[0]) / h, bvy = (_w1[1] - _w0[1]) / h, bvz = (_w1[2] - _w0[2]) / h;
  qRotate(pc.q, _n[0], _n[1], _n[2], _w0);
  const nx = _w0[0], ny = _w0[1], nz = _w0[2];
  // move the ball back to the contact point (world)
  const wx = x0 + (s.x - x0) * t, wy = y0 + (s.y - y0) * t, wz = z0 + (s.z - z0) * t;
  // relative velocity and its normal part
  const rvx = s.vx - bvx, rvy = s.vy - bvy, rvz = s.vz - bvz;
  const un = rvx * nx + rvy * ny + rvz * nz;
  const inSpeed = Math.hypot(s.vx, s.vy, s.vz);
  if (un >= 0) {
    // separating already (the bat is chasing the ball): a glancing touch, keep the ball where it is
    s.x = wx + nx * 0.002; s.y = wy + ny * 0.002; s.z = wz + nz * 0.002;
    return false;
  }
  const along = Math.max(BAT.handleTop, Math.min(BAT.toe, ly));
  let e = part === 1 ? bladeRestitution(along, lx) : 0.18;
  if (face === -1) e *= 0.7;
  e *= eScale;
  const r = BALL.mass / (part === 1 ? batEffectiveMass(along) : 0.5);
  const jn = -(1 + e) * un / (1 + r);                              // impulse per unit ball mass along n
  let vx = s.vx + jn * nx, vy = s.vy + jn * ny, vz = s.vz + jn * nz;
  // friction on the tangential slip (limited), giving the ball back-spin on a lofted shot
  const tx = rvx - un * nx, ty = rvy - un * ny, tz = rvz - un * nz;
  const tl = Math.hypot(tx, ty, tz);
  if (tl > 1e-6) {
    const jt = Math.min(0.32 * jn, tl / (1 + 1 / I_RATIO) / (1 + r));
    vx -= jt * tx / tl; vy -= jt * ty / tl; vz -= jt * tz / tl;
    // dw = (r x J) / I with r = -R n and J = -jt t: jt (n x t) / (I_RATIO R)
    const k = jt / (I_RATIO * R * tl);
    s.wx += k * (ny * tz - nz * ty);
    s.wy += k * (nz * tx - nx * tz);
    s.wz += k * (nx * ty - ny * tx);
  } else { s.wx *= 0.3; s.wy *= 0.3; s.wz *= 0.3; }
  s.vx = vx; s.vy = vy; s.vz = vz;
  s.x = wx + nx * 0.002; s.y = wy + ny * 0.002; s.z = Math.max(R, wz + nz * 0.002);
  s.hitBat = true; s.rolling = false;
  const c = s.contact;
  c.kind = part; c.t = s.t - h * (1 - t); c.x = wx; c.y = wy; c.z = wz; c.nx = nx; c.ny = ny; c.nz = nz;
  c.along = along; c.across = lx; c.face = face; c.e = e;
  c.batSpeed = Math.hypot(bvx, bvy, bvz); c.inSpeed = inSpeed; c.outSpeed = Math.hypot(vx, vy, vz);
  return true;
}
const _pc = makePose();

// ---------------------------------------------------------------------------------------------------------------------
// Stumps: three vertical cylinders at x = sx, y = -gap, 0, +gap, height 0.711 (bails to 0.724). Swept test.
// ---------------------------------------------------------------------------------------------------------------------
/** Returns the index of the stump hit (0..2) or -1; on a hit the ball is moved to the contact point. */
export function collideStumps(s, x0, y0, z0, sx = 0) {
  const rr = PITCH.stumpR + R;
  let best = 2, bi = -1;
  const dx = s.x - x0, dy = s.y - y0;
  const a = dx * dx + dy * dy;
  for (let i = 0; i < 3; i++) {
    const cy = (i - 1) * PITCH.stumpGap;
    const fx = x0 - sx, fy = y0 - cy;
    let t;
    const c = fx * fx + fy * fy - rr * rr;
    if (c <= 0) t = 0;
    else {
      if (a < 1e-12) continue;
      const bq = 2 * (fx * dx + fy * dy);
      const disc = bq * bq - 4 * a * c;
      if (disc < 0) continue;
      t = (-bq - Math.sqrt(disc)) / (2 * a);
      if (t < 0 || t > 1) continue;
    }
    const z = z0 + (s.z - z0) * t;
    if (z - R * 0.6 > PITCH.bailZ) continue;
    if (t < best) { best = t; bi = i; }
  }
  if (bi < 0) return -1;
  s.x = x0 + dx * best; s.y = y0 + dy * best; s.z = z0 + (s.z - z0) * best;
  return bi;
}
