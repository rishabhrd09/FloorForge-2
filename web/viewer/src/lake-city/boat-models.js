// Hulls for everything that floats: a clinker rowing skiff, a varnished lake launch, a small sloop and the distant
// cruisers. Every hull is lofted from a few smooth curves (beam, sheer, keel) instead of a handful of flat plates, so
// the light runs along it and the waterline is a curve. Plan axes while modelling: x starboard, y towards the bow, z up.
import { addBeam, addCyl, pushQuad, pushTri, rgb } from './geo.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-7 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };

function vert(out, p, n, uv, c) { out.pos.push(p[0], p[2], -p[1]); out.nor.push(n[0], n[2], -n[1]); out.uv.push(uv[0], uv[1]); out.col.push(c[0], c[1], c[2]); }

/** A smooth patch P(i/nu, j/nv) with normals taken from the surface itself. flip turns it inside out. */
export function patch(out, nu, nv, P, C, flip = false) {
  const g = [];
  for (let i = 0; i <= nu; i++) { g[i] = []; for (let j = 0; j <= nv; j++) g[i][j] = P(i / nu, j / nv); }
  const N = (i, j) => {
    const a = sub(g[Math.min(nu, i + 1)][j], g[Math.max(0, i - 1)][j]), b = sub(g[i][Math.min(nv, j + 1)], g[i][Math.max(0, j - 1)]);
    const n = unit(cross(a, b)); return flip ? [-n[0], -n[1], -n[2]] : n;
  };
  const at = (i, j) => vert(out, g[i][j], N(i, j), [i / nu, j / nv], C(i / nu, j / nv, g[i][j]));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], order = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    for (const k of order) at(q[k][0], q[k][1]);
  }
}

/** A cushion or a block with soft edges. seam: colour of the piping lines every `every` metres across x. */
function softBox(out, x0, y0, z0, x1, y1, z1, r, col, { seam = null, every = 0.13, n = 5 } = {}) {
  const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]; r = Math.min(r, h[0], h[1], h[2]);
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, nu = a1 === 0 && seam ? Math.max(n, Math.ceil((h[0] * 2) / (every / 4))) : n, nv = a2 === 0 && seam ? Math.max(n, Math.ceil((h[0] * 2) / (every / 4))) : n;
    const pt = (u, v) => {
      const p = [0, 0, 0]; p[ax] = s * h[ax]; p[a1] = (u * 2 - 1) * h[a1]; p[a2] = (v * 2 - 1) * h[a2];
      const q = [0, 1, 2].map((k) => clamp(p[k], -h[k] + r, h[k] - r)), d = unit(sub(p, q)), soft = seam ? 1 - 0.10 * Math.pow(Math.abs(Math.cos(Math.PI * (p[0] + h[0]) / every)), 10) : 1;
      return [c[0] + q[0] + d[0] * r, c[1] + q[1] + d[1] * r * soft, c[2] + q[2] + d[2] * r * soft];
    };
    const colAt = (u, v, p) => (seam && Math.pow(Math.abs(Math.cos(Math.PI * (p[0] - x0) / every)), 14) > 0.5 ? seam : col);
    patch(out, nu, nv, pt, colAt, s < 0);
  }
}

/** Half section of a round-bilged hull at station t: u 0 = keel, 1 = gunwale. */
const roundBilge = (b, zk, zs, u, full = 0.72) => { const a = u * Math.PI * 0.5; return [b * Math.pow(Math.sin(a), full), zs - (zs - zk) * Math.pow(Math.cos(a), 1.15)]; };

// ---- 1. Rowing skiff, 3.75 m, six strakes a side ------------------------------------------------------------------
const SKIFF = {
  y0: -1.80, y1: 1.92,
  beam: (t) => 0.66 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.42) / 0.58), 2.1)), 0.80) * (1 - 0.36 * Math.pow(Math.max(0, (0.42 - t) / 0.42), 2.2)) + 0.012,
  sheer: (t) => 0.375 + 0.15 * Math.pow(Math.max(0, (t - 0.45) / 0.55), 2) + 0.05 * Math.pow(Math.max(0, (0.45 - t) / 0.45), 2),
  keel: (t) => -0.13 + 0.34 * Math.pow(Math.max(0, (t - 0.72) / 0.28), 2.4) + 0.05 * Math.pow(Math.max(0, (0.25 - t) / 0.25), 2),
};
/** hull gets the outside (tinted per boat), trim the inside, thwarts, gunwale and knees. */
export function skiff(hull, trim, { hullCol = '#ffffff' } = {}) {
  const S = SKIFF, white = rgb(hullCol), wood = rgb('#a8794c'), dark = rgb('#5d3d24'), pale = rgb('#c79c69'), Y = (t) => lerp(S.y0, S.y1, t);
  const strakes = 6, nU = 22;
  for (const s of [-1, 1]) {
    for (let k = 0; k < strakes; k++) {
      const u0 = k / strakes, u1 = (k + 1) / strakes;
      // each plank laps over the one below: it stands 7 mm proud at its lower edge, which is where the shadow line sits
      const P = (t, v) => { const u = lerp(u0, u1, v), [x, z] = roundBilge(S.beam(t), S.keel(t), S.sheer(t), u), p = 0.008 * (1 - v) * (k ? 1 : 0); return [s * (x + p), Y(t), z - p * 0.4]; };
      patch(hull, nU, 2, P, (t, v) => mix(mix(white, [0.42, 0.40, 0.38], 0.0), [0.30, 0.27, 0.25], v > 0.9 ? 0.55 : v < 0.1 ? 0.08 : 0), s < 0);
    }
    patch(trim, nU, 6, (t, v) => { const [x, z] = roundBilge(S.beam(t) - 0.018, S.keel(t) + 0.02, S.sheer(t), v); return [s * x, Y(t), z]; }, (t, v) => mix(dark, wood, 0.25 + 0.55 * v), s > 0);
    // steamed ribs and the gunwale
    for (let i = 1; i < 10; i++) { const t = i / 10; let prev = null; for (let j = 1; j <= 5; j++) { const [x, z] = roundBilge(S.beam(t) - 0.03, S.keel(t) + 0.032, S.sheer(t), 0.25 + j * 0.15), p = [s * x, Y(t), z]; if (prev) addBeam(trim, prev, p, 0.012, mix(wood, pale, 0.4), 4); prev = p; } }
    let last = null;
    for (let i = 0; i <= nU; i++) { const t = i / nU, p = [s * (S.beam(t) + 0.004), Y(t), S.sheer(t) + 0.008]; if (last) addBeam(trim, last, p, 0.024, pale, 6); last = p; }
  }
  // transom, stem, floorboards above the water inside, thwarts that stop at the planking
  patch(hull, 10, 5, (u, v) => { const a = u * 2 - 1, [x, z] = roundBilge(S.beam(0), S.keel(0), S.sheer(0), Math.min(1, Math.abs(a) + 1e-4)); return [Math.sign(a) * x, Y(0) + 0.004, lerp(z, S.sheer(0) + 0.05 * (1 - a * a), v)]; }, () => mix(white, [0.5, 0.45, 0.4], 0.15), false);
  patch(trim, 6, 2, (u, v) => [(u * 2 - 1) * (S.beam(0) - 0.02), Y(0) + 0.022, lerp(0.02, S.sheer(0) + 0.03, v)], () => wood, true);
  addBeam(trim, [0, S.y1 - 0.02, S.keel(1) - 0.02], [0, S.y1 + 0.035, S.sheer(1) + 0.09], 0.026, pale, 6);
  for (let k = -2; k <= 2; k++) { const x = k * 0.125; softBox(trim, x - 0.056, -1.35, -0.055, x + 0.056, 1.18 - Math.abs(k) * 0.16, -0.032, 0.006, mix(wood, pale, 0.25 + 0.1 * (k & 1)), { n: 2 }); }
  for (const [y, w] of [[-1.28, 0.27], [0, 0.25], [1.02, 0.22]]) {
    const t = (y - S.y0) / (S.y1 - S.y0), half = roundBilge(S.beam(t), S.keel(t), S.sheer(t), 0.80)[0] - 0.02;
    softBox(trim, -half, y - w / 2, 0.232, half, y + w / 2, 0.268, 0.012, pale, { n: 3 });
    for (const s of [-1, 1]) addBeam(trim, [s * half * 0.98, y, 0.255], [s * (S.beam(t) - 0.03), y, S.sheer(t) - 0.01], 0.018, wood, 5);
  }
}
/** The opening of the skiff at gunwale height. Drawn into the depth buffer only, it keeps the lake out of the boat. */
export function skiffLid(out) {
  const S = SKIFF;
  patch(out, 14, 2, (t, v) => { const tt = lerp(0.01, 0.985, t), b = S.beam(tt) - 0.012; return [(v * 2 - 1) * b, lerp(S.y0, S.y1, tt), S.sheer(tt) - 0.03]; }, () => [1, 1, 1], true);
}
/** The same for the launch: both cockpits, a hand's breadth under the coaming. */
export function launchLid(out) {
  for (const [a, b] of [[-0.62, 0.92], [-1.98, -0.92]]) pushQuad(out, [-0.75, a, 0.60], [0.75, a, 0.60], [0.75, b, 0.62], [-0.75, b, 0.62], [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
}

// ---- 2. Varnished lake launch, 6.5 m -----------------------------------------------------------------------------
const LAUNCH = {
  y0: -3.05, y1: 3.45,
  beam: (t) => 1.12 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.46) / 0.54), 2.5)), 0.86) * (1 - 0.17 * Math.pow(Math.max(0, (0.46 - t) / 0.46), 2)) + 0.012,
  sheer: (t) => 0.66 + 0.26 * Math.pow(Math.max(0, (t - 0.25) / 0.75), 1.6) - 0.06 * Math.pow(Math.max(0, (0.25 - t) / 0.25), 1.5),
  keel: (t) => -0.30 + 0.92 * Math.pow(Math.max(0, (t - 0.70) / 0.30), 2.3),
  chine: (t) => -0.03 + 0.50 * Math.pow(Math.max(0, (t - 0.45) / 0.55), 2.0),
};
export function launch({ mahogany, hull, leather, chrome, glass }) {
  const S = LAUNCH, Y = (t) => lerp(S.y0, S.y1, t), T = (y) => (y - S.y0) / (S.y1 - S.y0);
  const varnish = rgb('#7c3213'), deep = rgb('#4f1d0b'), red = rgb('#96441c'), holly = rgb('#e4c795'), cream = rgb('#f1ece0'), aqua = rgb('#2b7f84'), ivory = rgb('#efe7d6'), teal = rgb('#3c8f92'), bright = rgb('#e6e9ee'), tint = rgb('#a9c9d6');
  const hard = (t) => S.beam(t) * lerp(0.86, 0.46, smooth(0.55, 1, t)), camber = (t, x) => 0.055 * (1 - Math.pow(x / Math.max(0.05, S.beam(t)), 2)) * smooth(0, 0.12, S.beam(t));
  const deckZ = (y, x) => { const t = T(y); return S.sheer(t) + camber(t, x); };
  const n = 34;
  for (const s of [-1, 1]) {
    patch(hull, n, 4, (t, v) => { const x = hard(t) * v, z = lerp(S.keel(t), S.chine(t), Math.pow(v, 1.12)); return [s * x, Y(t), z]; }, () => aqua, s < 0);
    const side = (t, v) => { const f = 0.10 * Math.sin(v * Math.PI) * (1 - smooth(0.2, 0.8, t)) - 0.12 * Math.sin(v * Math.PI) * smooth(0.6, 0.95, t) * S.beam(t); return [s * (lerp(hard(t), S.beam(t), Math.pow(v, 0.8)) + f), Y(t), lerp(S.chine(t), S.sheer(t), v)]; };
    patch(hull, n, 1, (t, v) => side(t, v * 0.10), () => cream, s < 0);
    patch(mahogany, n, 8, (t, v) => side(t, 0.10 + v * 0.90), (t, v) => mix(mix(varnish, red, 0.5 + 0.5 * Math.sin(v * 46 + Math.sin(t * 19) * 1.3)), deep, 0.35 * (1 - v)), s < 0);
    // rubbing strake and spray rail in chrome
    let last = null;
    for (let i = 0; i <= n; i++) { const t = i / n, p = [s * (S.beam(t) + 0.012), Y(t), S.sheer(t) - 0.02]; if (last) addBeam(chrome, last, p, 0.016, bright, 6); last = p; }
  }
  // transom with a little rake
  patch(mahogany, 12, 5, (u, v) => { const a = u * 2 - 1, b = S.beam(0); const zb = lerp(S.keel(0), S.chine(0), Math.min(1, Math.abs(a) * b / hard(0))); const z = lerp(zb, S.sheer(0) + camber(0, a * b), v); return [a * (v < 0.4 ? lerp(hard(0), b, v / 0.4) : b), S.y0 - 0.10 * (1 - v), z]; }, (u, v) => mix(deep, red, 0.35 + 0.5 * v), false);

  // Deck: king plank, straight planks with holly seams, a dark covering board. The two cockpits are left open.
  const well = [[-0.62, 0.92, 0.76], [-1.98, -0.92, 0.76]]; // y0, y1, half width
  const inWell = (y, x) => well.some(([a, b, w]) => y > a && y < b && Math.abs(x) < w);
  const ys = []; for (let i = 0; i <= 40; i++) ys.push(lerp(S.y0, S.y1 - 0.02, i / 40)); for (const w of well) ys.push(w[0], w[1]); ys.sort((a, b) => a - b);
  const xs = [-1.2]; for (let k = -9; k <= 9; k++) { const x = k * 0.118; xs.push(x - 0.005, x + 0.005); } for (const w of [-0.76, 0.76]) xs.push(w); xs.push(1.2); xs.sort((a, b) => a - b);
  for (let i = 0; i < ys.length - 1; i++) for (let j = 0; j < xs.length - 1; j++) {
    const ya = ys[i], yb = ys[i + 1]; if (yb - ya < 1e-4 || xs[j + 1] - xs[j] < 1e-5 || inWell((ya + yb) / 2, (xs[j] + xs[j + 1]) / 2)) continue;
    const ba = S.beam(T(ya)), bb = S.beam(T(yb)), a0 = clamp(xs[j], -ba, ba), a1 = clamp(xs[j + 1], -ba, ba), b0 = clamp(xs[j], -bb, bb), b1 = clamp(xs[j + 1], -bb, bb); if (a1 - a0 < 1e-4 && b1 - b0 < 1e-4) continue;
    const xm = Math.abs((xs[j] + xs[j + 1]) / 2), seam = xs[j + 1] - xs[j] < 0.02, rim = xm > Math.min(ba, bb) - 0.12, c = seam && !rim ? holly : rim ? deep : mix(varnish, red, 0.35 + 0.5 * Math.abs(Math.sin(j * 12.7 + 3)));
    const p = [[a0, ya, deckZ(ya, a0)], [a1, ya, deckZ(ya, a1)], [b1, yb, deckZ(yb, b1)], [b0, yb, deckZ(yb, b0)]], nr = unit([0.10 * (xs[j] + xs[j + 1]) / 2, -0.09 * smooth(0, 3, ya), 1]);
    pushQuad(mahogany, ...p, nr, [0, 0], [1, 0], [1, 1], [0, 1], c);
  }
  // Cockpits: sole, lining, coaming
  for (const [a, b, w] of well) {
    pushQuad(leather, [-w, a, 0.17], [w, a, 0.17], [w, b, 0.17], [-w, b, 0.17], [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], mix(teal, [0.1, 0.12, 0.12], 0.45));
    for (const s of [-1, 1]) pushQuad(leather, [s * w, s > 0 ? b : a, 0.17], [s * w, s > 0 ? a : b, 0.17], [s * w, s > 0 ? a : b, deckZ(s > 0 ? a : b, w)], [s * w, s > 0 ? b : a, deckZ(s > 0 ? b : a, w)], [-s, 0, 0], [0, 0], [1, 0], [1, 1], [0, 1], ivory);
    pushQuad(mahogany, [-w, b, 0.17], [w, b, 0.17], [w, b, deckZ(b, 0)], [-w, b, deckZ(b, 0)], [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], varnish);
    pushQuad(mahogany, [w, a, 0.17], [-w, a, 0.17], [-w, a, deckZ(a, 0)], [w, a, deckZ(a, 0)], [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], varnish);
    const rim = [[-w, a], [w, a], [w, b], [-w, b]]; rim.forEach((p, i) => { const q = rim[(i + 1) % 4]; for (let k = 0; k < 6; k++) { const m = (f) => { const x = lerp(p[0], q[0], f), y = lerp(p[1], q[1], f); return [x, y, deckZ(y, x) + 0.012]; }; addBeam(mahogany, m(k / 6), m((k + 1) / 6), 0.022, red, 6); } });
  }
  // Seats: ivory with teal piping, deep cushions with soft edges; the sun pad aft
  const seat = (y) => { softBox(leather, -0.72, y - 0.05, 0.20, 0.72, y + 0.50, 0.56, 0.07, ivory, { seam: teal }); softBox(leather, -0.72, y - 0.20, 0.36, 0.72, y - 0.01, 0.93, 0.07, ivory, { seam: teal }); };
  seat(-0.36); seat(-1.72);
  softBox(leather, -0.74, -2.92, 0.62, 0.74, -2.06, 0.80, 0.06, ivory, { seam: teal, every: 0.185 });
  // Dashboard with two dials, raked wrap-around screen in a chrome frame
  softBox(mahogany, -0.74, 0.74, 0.50, 0.74, 0.90, 0.80, 0.03, red, { n: 3 });
  for (const x of [-0.46, -0.32, -0.18]) { addBeam(chrome, [x, 0.735, 0.70], [x, 0.745, 0.70], 0.045, bright, 14); addBeam(leather, [x, 0.728, 0.70], [x, 0.736, 0.70], 0.037, [0.03, 0.03, 0.035], 14); }
  const arc = (f, up) => { const a = f * 2 - 1, y = 1.02 - 0.72 * Math.pow(Math.abs(a), 2.6), x = a * 0.93; return [x * (1 - 0.05 * up), y - 0.20 * up, deckZ(Math.min(y, 1.02), x) + 0.01 + 0.29 * up * (1 - 0.45 * Math.pow(Math.abs(a), 4))]; };
  patch(glass, 18, 2, (u, v) => arc(u, v), () => tint, false);
  for (const up of [0, 1]) for (let i = 0; i < 18; i++) addBeam(chrome, arc(i / 18, up), arc((i + 1) / 18, up), up ? 0.013 : 0.016, bright, 6);
  for (const f of [0, 0.32, 0.68, 1]) addBeam(chrome, arc(f, 0), arc(f, 1), 0.012, bright, 6);
  // Bow: cutwater, bull-nose light, cleats; stern: flagstaff and a pair of handles
  { let last = null; for (let i = 0; i <= 8; i++) { const t = lerp(0.90, 1, i / 8), p = [0, Y(t) + 0.012, lerp(S.keel(t), S.sheer(1), Math.pow(i / 8, 3))]; if (last) addBeam(chrome, last, p, 0.018, bright, 6); last = p; } addBeam(chrome, last, [0, S.y1 + 0.01, S.sheer(1) + 0.02], 0.022, bright, 6); }
  softBox(chrome, -0.05, 2.62, deckZ(2.7, 0) - 0.01, 0.05, 2.86, deckZ(2.7, 0) + 0.075, 0.035, bright, { n: 4 });
  for (const [x, y] of [[0, 2.2], [-0.86, -2.5], [0.86, -2.5]]) { addBeam(chrome, [x, y - 0.09, deckZ(y, x) + 0.045], [x, y + 0.09, deckZ(y, x) + 0.045], 0.011, bright, 6); addBeam(chrome, [x, y, deckZ(y, x)], [x, y, deckZ(y, x) + 0.045], 0.012, bright, 6); }
  addCyl(chrome, 0, 3.02, 0.90, 1.28, 0.012, 0.008, 6, bright);
  addBeam(chrome, [-0.32, 0.76, 0.66], [-0.32, 0.33, 0.90], 0.018, bright);
}

// ---- 3. Small white sloop hull, 5.3 m -----------------------------------------------------------------------------
export function sloopHull(hull, wood) {
  const white = rgb('#f3f1ea'), navy = rgb('#24527f'), teak = rgb('#b98d5e'), dark = rgb('#7b5636');
  const y0 = -2.35, y1 = 2.95, Y = (t) => lerp(y0, y1, t);
  const beam = (t) => 0.86 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.42) / 0.58), 2.2)), 0.85) * (1 - 0.28 * Math.pow(Math.max(0, (0.42 - t) / 0.42), 2)) + 0.012;
  const sheer = (t) => 0.46 + 0.17 * Math.pow(Math.max(0, (t - 0.4) / 0.6), 1.8), keel = (t) => -0.24 + 0.44 * Math.pow(Math.max(0, (t - 0.7) / 0.3), 2) + 0.16 * Math.pow(Math.max(0, (0.22 - t) / 0.22), 1.5);
  for (const s of [-1, 1]) {
    patch(hull, 20, 8, (t, v) => { const [x, z] = roundBilge(beam(t), keel(t), sheer(t), v, 0.62); return [s * x, Y(t), z]; }, (t, v, p) => (p[2] < 0.05 ? navy : p[2] > sheer(t) - 0.09 && p[2] < sheer(t) - 0.03 ? navy : white), s < 0);
    let last = null; for (let i = 0; i <= 16; i++) { const t = i / 16, p = [s * beam(t), Y(t), sheer(t) + 0.012]; if (last) addBeam(wood, last, p, 0.022, teak, 5); last = p; }
  }
  patch(hull, 8, 3, (u, v) => { const a = u * 2 - 1, [x, z] = roundBilge(beam(0), keel(0), sheer(0), Math.min(1, Math.abs(a) + 1e-4), 0.62); return [Math.sign(a) * x, y0, lerp(z, sheer(0), v)]; }, () => white, false);
  patch(wood, 16, 6, (t, v) => { const tt = lerp(0.40, 1, t), x = (v * 2 - 1) * beam(tt); return [x, Y(tt), sheer(tt) + 0.03 * (1 - Math.pow(v * 2 - 1, 2))]; }, (t, v) => mix(teak, dark, (Math.floor(v * 12) % 2) * 0.18), true);
  patch(wood, 6, 4, (t, v) => { const tt = lerp(0, 0.40, t); return [(v * 2 - 1) * (beam(tt) - 0.10), Y(tt), 0.17]; }, () => mix(teak, dark, 0.35), true);
  for (const s of [-1, 1]) { patch(hull, 6, 1, (t, v) => { const tt = lerp(0, 0.40, t); return [s * (beam(tt) - 0.10), Y(tt), lerp(0.17, sheer(tt), v)]; }, () => white, s > 0); patch(wood, 6, 1, (t, v) => { const tt = lerp(0, 0.40, t); return [s * lerp(beam(tt) - 0.10, beam(tt), v), Y(tt), sheer(tt) + 0.004]; }, () => teak, s > 0); softBox(wood, s > 0 ? 0.36 : -0.66, -1.75, 0.30, s > 0 ? 0.66 : -0.36, -0.35, 0.34, 0.01, teak, { n: 2 }); }
  softBox(hull, -0.42, -0.24, 0.44, 0.42, 1.05, 0.74, 0.10, white, { n: 5 });
  for (const s of [-1, 1]) softBox(wood, s * 0.415 - 0.012, 0.05, 0.56, s * 0.415 + 0.012, 0.80, 0.66, 0.01, [0.05, 0.07, 0.09], { n: 2 });
}

// ---- 4. The lake cruiser seen far away ----------------------------------------------------------------------------
export function cruiser(out) {
  const white = rgb('#f5f5f2'), navy = rgb('#1b4570'), glassy = rgb('#26414f'), wood = rgb('#9b6a3f'), y0 = -3.4, y1 = 3.9, Y = (t) => lerp(y0, y1, t);
  const beam = (t) => 1.18 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.45) / 0.55), 2.4)), 0.85) + 0.012, sheer = (t) => 0.72 + 0.30 * Math.pow(Math.max(0, (t - 0.3) / 0.7), 1.8), keel = (t) => -0.25 + 0.7 * Math.pow(Math.max(0, (t - 0.72) / 0.28), 2.2);
  for (const s of [-1, 1]) patch(out, 14, 5, (t, v) => { const [x, z] = roundBilge(beam(t), keel(t), sheer(t), v, 0.5); return [s * x, Y(t), z]; }, (t, v) => (v < 0.5 ? navy : white), s < 0);
  pushQuad(out, [-1.19, y0, -0.1], [1.19, y0, -0.1], [1.19, y0, 0.72], [-1.19, y0, 0.72], [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], white);
  patch(out, 12, 2, (t, v) => [(v * 2 - 1) * beam(t), Y(t), sheer(t)], () => wood, true);
  softBox(out, -0.82, -1.9, 0.70, 0.82, 1.35, 1.22, 0.10, white, { n: 3 }); softBox(out, -0.80, -1.8, 1.16, 0.80, 1.20, 1.66, 0.08, glassy, { n: 3 }); softBox(out, -0.95, -2.4, 1.64, 0.95, 1.35, 1.75, 0.05, white, { n: 3 });
  for (const s of [-1, 1]) for (const y of [-2.25, -1.0, 0.2]) addBeam(out, [s * 0.84, y, 0.70], [s * 0.84, y, 1.66], 0.03, white, 5);
  pushTri(out, [0, -3.35, 1.55], [0, -3.35, 1.05], [0, -4.0, 1.40], [1, 0, 0], [0, 0], [1, 0], [0, 1], rgb('#b23a35')); addBeam(out, [0, -3.35, 0.7], [0, -3.35, 1.6], 0.02, wood, 5);
}

// ---- 5. Mute swan afloat: body, folded wings with their feather edges, the long S of the neck, and the dark mask --------
export function swan(white, dark) {
  const snow = rgb('#e9e7e1'), shade = rgb('#c9cbd0'), warm = rgb('#e3dccd'), bill = rgb('#d9782a'), black = rgb('#17171a');
  const body = (t) => { // t 0 tail .. 1 breast: y, half width, top, bottom; both ends close to a point, the breast full and round
    const e = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.62) / 0.38), 2))), k = Math.pow(Math.min(1, t / 0.55), 0.75), m = lerp(0.30 * Math.pow(1 - t, 3) + 0.075, 0.095, smooth(0.6, 1, t));
    return [lerp(-0.58, 0.43, t), 0.235 * k * e + 0.004, m + 0.165 * k * e + 0.003, m - 0.185 * k * e - 0.003];
  };
  patch(white, 20, 14, (t, v) => { const [y, w, hi, lo] = body(t), a = v * Math.PI * 2, m = (hi + lo) / 2, h = Math.max(0.006, (hi - lo) / 2); return [Math.sin(a) * w, y, m - Math.cos(a) * h]; }, (t, v, p) => mix(shade, snow, smooth(-0.05, 0.12, p[2])));
  // Wings lie half open over the back; rows of feathers end in soft scallops.
  for (const s of [-1, 1]) for (const [k, y0, y1, up, out] of [[0, 0.27, -0.36, 0.0, 1.0], [1, 0.16, -0.52, 0.010, 0.94], [2, 0.03, -0.66, 0.018, 0.82]]) {
    patch(white, 14, 6, (t, v) => {
      const y = lerp(y0, y1, t), a = lerp(0.10, 1.30, v), belly = Math.pow(Math.sin(Math.PI * Math.min(1, 0.012 + t * 0.93)), 0.5), scallop = 0.020 * Math.abs(Math.sin(t * Math.PI * 5)) * v;
      return [s * (0.035 + (0.245 * out + scallop) * Math.sin(a)) * belly, y, 0.17 + up + (0.185 - 0.02 * k) * Math.cos(a) * belly + 0.13 * t * t * (1 - 0.4 * v)];
    }, (t, v) => mix(snow, shade, 0.55 * smooth(0.72, 1, v) + 0.25 * smooth(0.85, 1, t)), s < 0);
  }
  // Neck: one smooth tube along a curve through its real joints.
  const P = [[0.26, 0.12], [0.37, 0.24], [0.38, 0.40], [0.31, 0.55], [0.29, 0.69], [0.35, 0.80], [0.44, 0.815]], R = [0.092, 0.066, 0.050, 0.043, 0.041, 0.044, 0.043];
  const cr = (f, i) => { const n = P.length - 1, x = Math.min(n - 1e-4, Math.max(0, f * n)), k = Math.floor(x), u = x - k, g = (j) => P[Math.min(n, Math.max(0, j))][i], a = g(k - 1), b = g(k), c = g(k + 1), d = g(k + 2); return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); };
  const rad = (f) => { const n = R.length - 1, x = Math.min(n - 1e-4, f * n), k = Math.floor(x); return lerp(R[k], R[k + 1], smooth(0, 1, x - k)); };
  patch(white, 22, 9, (t, v) => { const y = cr(t, 0), z = cr(t, 1), dy = cr(Math.min(1, t + 0.01), 0) - cr(Math.max(0, t - 0.01), 0), dz = cr(Math.min(1, t + 0.01), 1) - cr(Math.max(0, t - 0.01), 1), l = Math.hypot(dy, dz) || 1, a = v * Math.PI * 2, q = rad(t); return [Math.sin(a) * q, y - Math.cos(a) * q * dz / l, z + Math.cos(a) * q * dy / l]; }, (t) => mix(snow, warm, 0.5 * smooth(0.7, 1, t)), true);
  const egg = (out, c, r, col, nu = 8, nv = 10) => patch(out, nu, nv, (u, v) => { const a = u * Math.PI, b = v * Math.PI * 2; return [c[0] + r[0] * Math.sin(a) * Math.sin(b), c[1] - r[1] * Math.cos(a), c[2] - r[2] * Math.sin(a) * Math.cos(b)]; }, () => col);
  egg(white, [0, 0.465, 0.822], [0.044, 0.080, 0.046], mix(snow, warm, 0.45));
  // bill: broad and flat at the tip, the mask running back to the eye, the knob above it
  patch(dark, 6, 8, (t, v) => { const a = v * Math.PI * 2, w = lerp(0.026, 0.022, t) * (t > 0.99 ? 0.2 : 1), h = lerp(0.026, 0.009, Math.pow(t, 0.6)); return [Math.sin(a) * w, lerp(0.525, 0.645, t), lerp(0.815, 0.775, t) - Math.cos(a) * h]; }, (t) => (t < 0.18 || t > 0.93 ? black : bill));
  egg(dark, [0, 0.538, 0.846], [0.013, 0.018, 0.013], black, 5, 6);
  for (const s of [-1, 1]) { egg(dark, [s * 0.037, 0.497, 0.832], [0.007, 0.009, 0.008], black, 4, 6); }
}
