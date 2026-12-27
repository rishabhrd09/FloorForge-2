// "Krishna Gyan": the waterfall sanctuary between Vrindavan Dham and Gokul. A mossy cliff with a jharna that drops in
// three leaps to a turquoise lotus pool, stepping stones across its lip, a garden of carved marble lotus fountains, and
// an open mandap where Kishor Krishna plays the bansuri in slanting morning light.
//
// The place is authored in its own frame (origin at the middle of the plunge pool, +y towards the cliff, 1 unit = 1 m)
// and built with ./vrindavan-kit.js, so Shri Krishna's World raises the same garden on a grander scale.
import * as THREE from 'three';
import {
  C, PAL, TAU, banana, column, createBrajMaterials, createKit, creeper, cuspArch, diya, fern, flowers, garland, hash3, kalash, lampPost, lerp,
  lotusFountain, lotusPatch, lotusStone, mul, reeds, amalaka, udgama, mix,
} from './vrindavan-kit.js';
import { nandAangan } from './vrindavan-aangan.js';
import { landings, runWater, waterNear } from './vrindavan-flow.js';

/** Radial paving: rings of dressed slabs between r0 and r1, walkable. */
export function ringPave(K, x, y, z, r0, r1, rings, { base = PAL.buff, alt = PAL.buffLight, accent = null, a0 = 0, a1 = TAU } = {}) {
  const S = K.S, j = S.jit; S.jit = 0;
  for (let i = 0; i < rings; i++) {
    const ra = lerp(r0, r1, i / rings), rb = lerp(r0, r1, (i + 1) / rings), n = Math.max(6, Math.round(((a1 - a0) * (ra + rb)) / 2 / 0.85));
    for (let q = 0; q < n; q++) { const s = i % 2 ? 0.5 : 0, A = a0 + ((q + s) / n) * (a1 - a0), B = Math.min(a1 + 1e-4 + (a1 - a0 > 6.2 ? 1 : 0), a0 + ((q + 1 + s) / n) * (a1 - a0)), p = (r, a) => [x + Math.cos(a) * r, y + Math.sin(a) * r, z], c = accent && accent(i, q, n) ? accent(i, q, n) : hash3(i, q, x) > 0.7 ? alt : base; S.quad(p(ra, A), p(rb, A), p(rb, B), p(ra, B), mul(c, 0.92 + 0.12 * hash3(q, i, y)), undefined, S.slabUV(q * 1.3 + x, i * 2.1 + y)); }
  }
  S.jit = j; const n = 28; for (let q = 0; q < n; q++) { const A = a0 + (q / n) * (a1 - a0), B = a0 + ((q + 1) / n) * (a1 - a0), p = (r, a) => [x + Math.cos(a) * r, y + Math.sin(a) * r, z]; K.col.walkQuad(p(r0, A), p(r1, A), p(r1, B), p(r0, B)); }
}

/** An open pillared pavilion: eight carved columns, cusped heads, a deep eave, a ribbed crown with its kalash. */
export function carvedMandap(K, x, y, z, yaw, { half = 2.6, h = 3.1, col = PAL.marble, warm = PAL.pink, plinth = 0.45, swags = true } = {}) {
  K.inFrame(x, y, z, yaw, 1, () => {
    const { M, S, B, F } = K, P = plinth;
    S.rectSweep(0, 0, half + 0.9, half + 0.9, [[0.06, -0.12], [0.06, P * 0.34], [-0.3, P * 0.34], [-0.3, P * 0.67], [-0.6, P * 0.67], [-0.6, P], [-half - 0.9, P]], [mul(warm, 0.86), PAL.pinkLight, mul(warm, 0.9), PAL.pinkLight, warm, PAL.buffLight], { seg: 1.1 });
    for (const [i, r] of [[0, half + 0.9], [1, half + 0.6], [2, half + 0.3]]) K.col.walkRect(-r, -r, r, r, (P * (i + 1)) / 3);
    M.rectSweep(0, 0, 1.1, 1.1, [[0, P + 0.001], [0, P + 0.012], [-1.1, P + 0.012]], [PAL.marbleShade, PAL.marbleWarm]);
    const e = half - 0.12, at = [[-e, -e], [0, -e], [e, -e], [e, 0], [e, e], [0, e], [-e, e], [-e, 0]];
    for (const [cx, cy] of at) { column(M, cx, cy, P, h, { r: 0.15, col, brackets: false }); K.col.post(cx, cy, 0.24, P, P + h); }
    for (let i = 0; i < 8; i++) { const a = at[i], b = at[(i + 1) % 8]; cuspArch(M, a[0], a[1], b[0], b[1], P + h - 0.72, P + h, 0.2, col, { n: 5, rise: 0.42, depth: 0.07, trim: PAL.marbleWarm, trimW: 0.05 }); }
    const zb = P + h; M.box(-half - 0.06, -half - 0.06, zb, half + 0.06, half + 0.06, zb + 0.26, PAL.marbleWarm, { bottom: true });
    M.rectSweep(0, 0, half, half, [[0.06, zb + 0.16], [0.86, zb - 0.06], [0.88, zb + 0.0], [0.1, zb + 0.34], [-0.2, zb + 0.44], [-half, zb + 0.44]], [mul(col, 0.74), mul(col, 0.95), col, PAL.marbleWarm, col], { seg: 0.7 });
    // the roof: a phamsana of diminishing stone courses, a gavaksha gable on every face, amalaka and kalash above
    let zd = zb + 0.44; const T = 7, r0 = half * 0.95, dz = half * 0.115;
    for (let i = 0; i < T; i++) { const r = r0 * (1 - 0.86 * (i / T) ** 1.12), c = i % 2 ? PAL.marbleWarm : col, q = r * 0.92; M.rectSweep(0, 0, r, r, [[-0.1, zd], [0, zd + dz * 0.2], [0.035, zd + dz * 0.42], [0.0, zd + dz * 0.6], [-0.16, zd + dz * 0.86], [-0.16, zd + dz], [-r, zd + dz]], [mul(c, 0.7), mul(c, 0.86), c, c, mul(c, 0.8), mul(c, 0.74)], { seg: 0.6 }); if (i < T - 1 && i % 2 === 0) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) amalaka(M, sx * (q - 0.02), sy * (q - 0.02), zd + dz * 0.7, 0.13 * (1 - i / T) + 0.045, PAL.marbleWarm, 12); zd += dz; }
    for (const [ax, ay, bx, by] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) udgama(M, ax * r0 * 0.97, ay * r0 * 0.97, bx * r0 * 0.97, by * r0 * 0.97, zb + 0.46, half * 0.78, half * 0.5, 0.17, PAL.marbleWarm, 5);
    M.lathe(0, 0, [[r0 * 0.17, zd - 0.05], [r0 * 0.15, zd + 0.1], [r0 * 0.2, zd + 0.13]], 14, PAL.marbleWarm); const zt = amalaka(M, 0, 0, zd + 0.1, half * 0.22, col, 24); kalash(B, 0, 0, zt - 0.02, half * 0.27);
    if (swags) for (let i = 0; i < 8; i++) { const a = at[i], b = at[(i + 1) % 8], k = 1.045; garland(F, [a[0] * k, a[1] * k, zb - 0.12], [b[0] * k, b[1] * k, zb - 0.12], 0.26, 0.035, i % 2 ? [PAL.jasmine, PAL.rose] : [PAL.marigold, PAL.marigoldY]); garland(F, [a[0] * k, a[1] * k, zb - 0.1], [a[0] * k, a[1] * k, zb - 0.72], 0, 0.034, [PAL.marigoldY, PAL.marigold], 6); }
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) diya(K, sx * (half + 0.1), sy * (half + 0.1), P, 1.5); K.light(0, 0, P + h - 0.5, 0xffb868, 11, 1.2, 1.1);
  });
}

/** A round lotus-petalled standing stone, one easy step up. */
export function lotusDais(K, x, y, z, r, h = 0.26, col = PAL.marble) {
  const M = K.M, n = Math.max(26, Math.round(26.5 * r)), w = Math.PI / n, z0 = z + 0.092, z1 = z + h * 0.84;
  M.lathe(x, y, [[r + 0.16, z], [r + 0.16, z + 0.07], [r + 0.13, z + 0.09], [r * 0.95, z + 0.094], [r * 0.9, z1 - 0.02], [r * 0.985, z1 - 0.004], [r + 0.048, z1 + 0.002], [r + 0.052, z1 + 0.018], [r + 0.036, z + h], [0.0005, z + h]], r > 1.2 ? 72 : 48, (i) => (i < 3 ? PAL.pinkLight : i === 8 ? PAL.marbleWarm : col), { smooth: false });
  // the ring of petals under the slab: each swells at its heart and closes inwards and up to a soft point, as they are carved
  const at = (a, u, v) => { const q = r * 1.03 + 0.055 * (1 - v) + 0.026 * (1 - u * u) * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.12)) - 0.02 * v * v, t = a + u * w * (v < 0.4 ? 0.86 + 0.13 * Math.sin((v / 0.4) * Math.PI / 2) : 0.99 * Math.max(0, 1 - ((v - 0.4) / 0.6) ** 2.1) ** 0.62); return [x + Math.cos(t) * q, y + Math.sin(t) * q, z0 + (z1 - z0) * v]; };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, v0 = M.n, e = 0.03;
    for (let q = 0; q <= 6; q++) for (let p = 0; p <= 6; p++) {
      const u = p / 3 - 1, v = q / 6, o = at(a, u, v), uc = Math.max(-0.96, Math.min(0.96, u)), vc = Math.max(0.03, Math.min(0.9, v)), A = at(a, uc - e, vc), B = at(a, uc + e, vc), C2 = at(a, uc, vc - e), D = at(a, uc, vc + e), g = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], h2 = [D[0] - C2[0], D[1] - C2[1], D[2] - C2[2]];
      const nn = [g[1] * h2[2] - g[2] * h2[1], g[2] * h2[0] - g[0] * h2[2], g[0] * h2[1] - g[1] * h2[0]], l = Math.hypot(...nn) || 1; M.vert(...o, nn[0] / l, nn[1] / l, nn[2] / l, mix(PAL.pinkLight, col, Math.min(1, 0.25 + v)), 0.8 + 0.2 * Math.min(1, (1 - Math.abs(u)) * 3));   // (darker where two petals meet)
      if (p < 6 && q < 6) { const b = v0 + q * 7 + p; M.idx.push(b, b + 1, b + 8, b, b + 8, b + 7); }
    }
  }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, b = ((i + 1) / 16) * TAU, p = (t, q, zz) => [x + Math.cos(t) * q, y + Math.sin(t) * q, zz]; K.col.walkQuad([x, y, z + h], p(a, r, z + h), p(b, r, z + h), [x, y, z + h]); }
  return z + h;
}

/**
 * Green on a cliff, read off its finished skin `m` (what K.rock returns): ferns and moss on the ledges, thickest beside the
 * water; madhavi and jasmine let down over the lips, laid along the face below; flowering bushes at the foot. `near(x, y, z)`
 * is how far the running water is, `skip(x, y, z)` keeps plants out of pools, `foot(x, y)` says where bushes may root.
 */
export function rockGarden(K, m, { near = () => 9, skip = () => false, foot = null, ferns = 120, hang = 44, gap = 0.72, size = 1 } = {}) {
  const { pos: P, nor: N } = m, n = P.length / 3, C6 = 0.6, cells = new Map(), key = (x, y, z) => `${Math.floor(x / C6)},${Math.floor(y / C6)},${Math.floor(z / C6)}`, got = { fern: [], drop: [], bush: [] };
  for (let i = 0; i < n; i++) { const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), c = cells.get(k); if (c) c.push(i); else cells.set(k, [i]); }
  const water = (x, y, z) => near(x, y, z) - 0.42;
  const room = (l, x, y, z, r) => l.every((q) => Math.hypot(q[0] - x, q[1] - y, q[2] - z) > r), step = n % 7919 ? 7919 : 7907;
  for (let j = 0; j < n; j++) {
    const i = (j * step) % n, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], h = hash3(x * 3.1, y * 2.7, z * 3.7), flat = Math.hypot(nx, ny) || 1, hx = nx / flat, hy = ny / flat;
    if (nz > 0.74 && z > 0.5 && got.fern.length < ferns && !skip(x, y, z)) { const d = water(x, y, z); if (d > 0.28 && h < 0.3 + 0.8 * Math.exp(-d / 2.4) && room(got.fern, x, y, z, gap * (d < 1.6 ? 0.68 : 1.1))) { got.fern.push([x, y, z]); K.sprout('fern', x, y, z - 0.05, size * (0.75 + 0.6 * h) * (y < 1.5 ? 0.5 : 1), h * 40, 0); } }
    if (nz > 0.38 && nz < 0.86 && hy < -0.25 && z > 1.2 && got.drop.length < hang && !skip(x, y, z) && room(got.drop, x, y, z, 1.5 * gap)) {
      // how far out the stone stands one, two and three steps below the lip
      let out = null, D = 0; for (const q of [0.9, 1.5, 2.1]) { let r = -1; for (let e = 0.05; e < 1.25 && r < 0; e += 0.2) if (cells.get(key(x + hx * e, y + hy * e, z - q * size))?.some((v) => N[v * 3 + 2] < 0.62)) r = e; if (r < 0) break; out = r; D = q; }
      if (D && water(x, y, z) > 0.45 && water(x + hx * out, y + hy * out, z - D * size) > 0.4) { got.drop.push([x, y, z]); K.sprout(h < 0.66 ? 'jhalar' : 'bel', x, y, z + 0.02, size * (D > 2 ? 1.1 : D > 1 ? 0.88 : 0.62) * (h < 0.66 ? 1 : 1.35), Math.atan2(hx, -hy), Math.atan2(out + 0.06, D * size)); }
    }
    if (foot && z > -0.1 && z < 0.4 && nz < 0.8) { const bx = x + hx * 0.75, by = y + hy * 0.75; if (foot(bx, by) && room(got.bush, bx, by, 0, 0.95) && ![0, 0.6, 1.2].some((q) => [-0.3, 0.3].some((e) => cells.has(key(bx + e, by, 0.35 + q)) || cells.has(key(bx, by + e, 0.35 + q))))) { const c = got.bush.length, tall = c % 6 === 2 ? 'champa' : c % 6 === 5 ? 'parijat' : null; got.bush.push([bx, by, 0]); K.plant(tall || (c % 2 ? 'mogra' : 'gudhal'), bx, by, tall ? (tall === 'champa' ? 0.4 : 0.52) + 0.1 * h : 0.85 + 0.35 * h); } }
  }
  return got;
}

/** How wet the stone is, from where the water ran: shining beside it, darker below it where it seeps, and in the spray above a pool. */
export const wetBy = (near, spray = () => 0) => (x, y, z) => { const a = near(x, y, z), b = near(x, y - 0.1, z + 0.9), s = (d, l) => { const t = Math.max(0, Math.min(1, 1 - (d - 0.2) / l)); return t * t * (3 - 2 * t); }; return Math.max(s(a, 1.25), 0.72 * s(b, 1.1), spray(x, y, z)); };

const DAIS = [2.35, -5.75];

/** The jharna: the cliff with the beds its stream has worn, three leaps, the lotus pool. The water is let go at the springs and finds its own way (./vrindavan-flow.js). */
export function gyanFalls(K, { rich = 1, cell = 0.27, white = 0.35, stone = ['#a29682', '#6d665b'] } = {}) {
  const B = [
    // the massif in blocks, stepped back as it rises
    [0, 10.7, 3.2, 6.2, 3.7, 6.5, 4.6, 0.04], [-6.6, 10.4, 2.3, 4.2, 3.7, 4.9, 4.4, -0.16], [7.2, 10.6, 2.6, 4.6, 3.7, 5.5, 4.4, 0.14], [-11.4, 9.9, 0.9, 3.7, 3.1, 3.3, 3.8, 0.22], [12.0, 10, 1.1, 3.6, 3.2, 3.5, 3.8, -0.18],
    [2.9, 12.0, 8.2, 3.0, 2.5, 2.8, 4, 0.3], [-3.4, 12.1, 7.7, 2.9, 2.4, 2.9, 4, -0.25], [-2.4, 10.1, 8.9, 1.35, 1.8, 1.5, 3.8, 0.5], [2.6, 9.9, 9.0, 1.3, 1.7, 1.45, 3.8, -0.4],
    // ledges that break the fall
    [0, 7.0, 2.6, 5.3, 2.4, 3.25, 5, 0.02], [-3.9, 5.1, 0.8, 3.3, 1.9, 2.1, 4.6, -0.08], [4.2, 4.9, 0.6, 3.0, 1.8, 1.95, 4.6, 0.1], [-7.4, 6.6, 1.0, 2.5, 2.2, 2.6, 3.8, 0.4], [7.9, 6.5, 1.2, 2.4, 2.3, 2.9, 3.8, -0.35], [-4.6, 7.6, 4.6, 1.5, 1.5, 1.6, 3.4, 0.6], [4.9, 7.5, 4.9, 1.4, 1.5, 1.6, 3.4, -0.6],
    // teeth that stand in the water's way and split it
    [0.75, 4.75, 3.1, 0.72, 0.95, 0.5, 3.4, 0.3], [-0.8, 4.65, 1.75, 0.8, 1.15, 0.6, 3.4, -0.4], [1.35, 4.45, 1.0, 0.7, 1.1, 0.6, 3, 0.2], [-0.55, 6.75, 7.6, 0.7, 0.6, 0.4, 3.4, 0.2],
  ].map(([x, y, z, a, b, c, sq, yaw]) => ({ c: [x, y, z], r: [a, b, c], sq, yaw, tilt: (hash3(x, y, z) - 0.5) * 0.16 }));
  // smaller blocks shouldering out of the face, so no two metres of it are alike
  for (let i = 0; i < 46; i++) { const x = -11.5 + 23 * hash3(i, 2, 9), top = 8.6 - Math.abs(x) * 0.5, z = 0.4 + hash3(i, 5, 3) * top, q = 0.6 + 1.0 * hash3(i, 8, 4); if (Math.abs(x) < 1.7 || (Math.abs(x - 3.6) < 1.1 && z < 5) || (Math.abs(x + 3.4) < 1.2 && z < 5)) continue; B.push({ c: [x, 6.7 + 0.12 * Math.abs(x) + z * 0.05 + 0.6 * hash3(i, 1, 1), z], r: [q * 1.25, q * 0.9, q * 0.8], sq: 3.4 + 1.6 * hash3(i, 4, 4), yaw: (hash3(i, 6, 6) - 0.5) * 1.2, tilt: (hash3(i, 9, 2) - 0.5) * 0.5 }); }
  const rx = 7.4, ry = 5.0, rim = (a) => { const s = Math.sin(a), k = 1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5); return [Math.cos(a) * rx * k, s * ry * k * (s > 0 ? 1.12 : 1)]; }, zw = 0.06;
  for (let i = 0; i < 34; i++) { const a = (i / 34) * TAU, s = Math.sin(a), [x, y] = rim(a); if (s < -0.55 && Math.abs(x) < 2.6) continue; const q = 0.34 + 0.5 * hash3(i, 3, 1) + (s > 0.2 ? 0.35 : 0); B.push({ c: [x * 1.05, y * 1.05, 0.04 + q * 0.12], r: [q * 1.25, q, q * 0.78], sq: 2.7, yaw: hash3(i, 1, 2) * 3, tilt: (hash3(i, 7, 7) - 0.5) * 0.5 }); }
  for (const [x, y, q] of [[-10.6, 4.6, 1.3], [-9.2, 2.6, 0.8], [10.8, 4.2, 1.4], [9.7, 2.2, 0.85], [-14.6, 7.6, 1.2], [15, 7.4, 1.1], [2.3, 1.7, 0.75], [-1.5, 2.3, 0.6], [3.2, 0.8, 0.45], [-12.6, 5.4, 0.7]]) B.push({ c: [x, y, q * 0.3], r: [q * 1.2, q, q * 0.9], sq: 2.8, yaw: hash3(x, y, 5) * 3, tilt: 0.1 });
  // what the stream has worn: its bed above the fall, a basin on each ledge, and the notches it leaves them by
  const cuts = [
    { p: [[0.15, 14.5, 11.2], [0.1, 9.6, 10.45], [0.05, 6.0, 9.95]], r: 1.0 }, { p: [[-2.7, 6.15, 6.05], [2.8, 6.15, 6.05]], r: 0.8 }, { p: [[0.15, 6.1, 6.12], [0.2, 3.9, 5.95]], r: 0.72 }, { p: [[-2.5, 6.0, 5.88], [-2.95, 4.0, 5.72]], r: 0.44 }, { p: [[2.6, 6.0, 5.88], [3.1, 4.0, 5.72]], r: 0.42 },
    { p: [[-4.7, 4.75, 3.0], [-2.9, 4.7, 3.0]], r: 0.62 }, { p: [[-3.9, 4.7, 3.08], [-4.05, 2.4, 2.85]], r: 0.6 }, { p: [[3.3, 4.55, 2.72], [4.7, 4.55, 2.72]], r: 0.56 }, { p: [[4.0, 4.5, 2.78], [4.3, 2.4, 2.55]], r: 0.52 }, { p: [[-6.4, 10, 7.8], [-6.6, 6, 7.3]], r: 0.42 }, { p: [[6.6, 10, 8.1], [6.9, 6, 7.5]], r: 0.42 },
  ];
  const pools = [{ c: [0.05, 6.1], r: [3.3, 0.95], z: 5.58 }, { c: [-3.8, 4.72], r: [1.45, 0.72], z: 2.66 }, { c: [4.0, 4.54], r: [1.25, 0.66], z: 2.42 }];
  const springs = [
    { at: [0.12, 9.6, 9.6], dir: [0, -1], w: 1.7, v: 1.5, n: 34, fat: 0.3 }, { at: [0.18, 5.1, 5.6], dir: [0.02, -1], w: 1.25, v: 1.35, n: 32, fat: 0.25, air: 0.3 }, { at: [-2.72, 5.3, 5.6], dir: [-0.2, -1], w: 0.6, v: 1.1, n: 15, fat: 0.18, air: 0.2 }, { at: [2.8, 5.3, 5.6], dir: [0.22, -1], w: 0.6, v: 1.1, n: 14, fat: 0.18, air: 0.2 },
    { at: [-3.95, 3.92, 2.68], dir: [-0.08, -1], w: 1.0, v: 1.0, n: 18, fat: 0.2, air: 0.25 }, { at: [4.12, 3.78, 2.44], dir: [0.12, -1], w: 0.86, v: 1.0, n: 16, fat: 0.19, air: 0.25 }, { at: [-6.45, 9.2, 7.5], dir: [-0.04, -1], w: 0.3, v: 0.9, n: 9, fat: 0.12 }, { at: [6.65, 9.2, 7.8], dir: [0.06, -1], w: 0.3, v: 0.9, n: 9, fat: 0.11 },
  ];
  let tracks = [], near = null, rock = null;
  const skin = K.rock(B, cell, { color: stone[0], dark: stone[1], rough: 0.26, strata: 0.08, blend: 0.3, freq: 0.72, seed: 11, floor: -1.2, cuts, block: [1.45, 1.1, 0.74, 0.42], flow: (m) => {
    rock = m.dist; tracks = runWater(rock, springs, { pools, floor: zw, seed: 41, k: K.f.k }); near = waterNear(tracks); return wetBy(near, (x, y, z) => (z < 0.55 ? 1 - Math.max(0, z) * 1.8 : 0));
  } });
  rockGarden(K, skin, { near, skip: (x, y, z) => pools.some(({ c: [a, b], r: [c, d], z: w }) => z < w + 0.05 && z > w - 1 && Math.hypot((x - a) / c, (y - b) / d) < 1.1), foot: (x, y) => y < 9 && Math.abs(x) < 19 && Math.hypot(x / 9.2, y / 6.6) > 1 && !(Math.abs(x) < 9 && y < 2) });
  // pools on the ledges, the plunge pool below; the falls stir each one where they really come down
  const oval = ({ c, r }, n = 26) => Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU, k = 1 + 0.05 * Math.sin(t * 3 + c[0]); return [c[0] + Math.cos(t) * r[0] * k, c[1] + Math.sin(t) * r[1] * k]; });
  pools.forEach((p, i) => { const l = landings(tracks, i, 4, 0.7); K.pool(p.c, oval(p), p.z, { depth: 0.4, rings: 5, impacts: l.length ? l : [[...p.c, 0.6]], edge: 0.1 }); });
  const land = landings(tracks, -1, 7, 1.15).filter(([x, y]) => Math.hypot(x / rx, y / ry) < 1.05); K.pool([0, 0.4], Array.from({ length: 56 }, (_, i) => rim((i / 56) * TAU)), zw, { depth: 1.9, rings: 14, impacts: land });
  K.water(tracks, rock, { pools, floor: zw, spray: rich });
  // the breath of the falls: spray hanging where it strikes, drifting out over the lotuses
  for (const [x, y, k] of land) { K.mist(x, y - 0.2, zw + 0.15, { n: Math.round(15 * k * rich), r: 1.0 * k, rise: 0.5, size: 1.7 * k, alpha: 0.17, drift: [0.05, -0.4] }); K.mist(x, y - 0.6, 0.5, { n: Math.round(9 * k * rich), r: 1.7 * k, rise: 0.9, size: 3.0 * k, alpha: 0.085, drift: [0.12, -0.5] }); }
  for (const [i, k] of [[0, 1], [1, 0.6], [2, 0.6]]) for (const [x, y] of landings(tracks, i, 2, 1.4)) K.mist(x, y - 0.2, pools[i].z + 0.1, { n: Math.round(13 * k * rich), r: 0.9 * k, rise: 0.6, size: 1.6 * k, alpha: 0.15, drift: [0.05, -0.35] });
  // green on the ledges and at the feet of the cliff
  const G = [[-5.4, 7.9, 6.3], [5.9, 7.7, 6.6], [-8.3, 7.6, 3.6], [8.7, 7.3, 4.2], [-1.9, 8.0, 9.35], [2.0, 7.9, 9.45], [-6.0, 5.3, 2.6], [6.3, 5.0, 2.3], [-10.7, 7.6, 3.3], [11.2, 7.6, 3.7], [-2.1, 5.6, 5.6], [2.2, 5.4, 5.6]];
  for (const [x, y, z] of G) { for (let i = 0; i < 3 * rich; i++) fern(K, x + (K.rnd() - 0.5) * 1.3, y + (K.rnd() - 0.5) * 0.8, z - 0.05, 0.45 + 0.3 * K.rnd()); if (K.rnd() < 0.75) creeper(K, x + 0.5, y - 0.55, z + 0.05, 1.5 + 1.4 * K.rnd(), { flowers: K.rnd() < 0.55 ? [C('#d94f8c'), C('#f3b6d2')] : [PAL.jasmine, C('#f6e27a')], n: 6, spread: 0.9 }); }
  for (const [x, y, n] of [[-7.6, -1.6, 20], [7.7, -1.2, 22], [-7.4, 1.6, 16], [7.5, 1.8, 16], [-5.6, -3.7, 14], [5.9, -3.5, 14]]) reeds(K, x, y, 0, { n, r: 0.55, h: 1.25 });
  const inside = (x, y, r) => { const a = Math.atan2(y / 5.0, x / 7.4), [px, py] = rim(a); return Math.hypot(x, y) < Math.hypot(px, py) - r - 0.4 && y < 0.6 && Math.abs(x) > 1.5 && Math.hypot(x + 4.1, y - 2.4) > 2.6 && Math.hypot(x - 4.4, y - 2.3) > 2.6; };
  lotusPatch(K, -7, -5, 7, 1, zw, 34, inside, { white });
  for (const [x, y, s] of [[-12.2, 6.2, 1.15], [13.4, 5.6, 1.2], [-9.7, 5.0, 0.8]]) banana(K, x, y, 0, s, 3);
  K.sound(0, 4, 3, 'waterfall', { refDist: 6.5, maxDist: 95, gain: 0.17, rolloff: 1.2 }); K.sound(0, 4, 3, 'waterfall', { refDist: 3, maxDist: 40, gain: 0.05, filt: 'highpass', freq: 2400 });
  return { rim, waterZ: zw };
}

/** The whole garden: jharna, stepping stones, lotus fountains, mandap, planting. */
export function gyanGarden(K, { fountainY = -13.2, mandap = [-12.4, -8.2], dais = DAIS, daisR = 0.98, stone = undefined, lamps = LAMPS, sun = [0.62, 0.36, -0.7], trees = true, ground = 0, rich = 1 } = {}) {
  const pool = gyanFalls(K, { rich, stone }), fy = fountainY, z = 0.045;
  // stepping stones across the pool's lip, and a stone apron where the path meets the water
  for (let i = 0; i < 9; i++) { const t = i / 8, x = lerp(-6.2, 6.4, t); lotusStone(K, x + Math.sin(i * 2.1) * 0.12, -3.15 - 0.62 * Math.sin(Math.PI * t) + Math.sin(i * 1.7) * 0.2, 0.2, 0.52, 0.3); }
  ringPave(K, 0, fy, z, 3.62, 6.6, 4, { accent: (i, q) => (i === 3 ? (q % 2 ? PAL.pink : PAL.pinkLight) : null) });
  lotusFountain(K, 0, fy, z - 0.02, { R: 3.25, bowls: [1.55, 1.02, 0.58], jet: 3.5 });
  const minis = [[-6.9, fy + 6.3], [6.9, fy + 6.3], [-7.4, fy - 3.4], [7.4, fy - 3.4]];
  for (const [x, y] of minis) { ringPave(K, x, y, z, 1.4, 1.95, 1, { base: PAL.pinkLight, alt: PAL.pink }); lotusFountain(K, x, y, z - 0.02, { R: 1.05, bowls: [0.55, 0.3], rise: 0.9, jet: 1.9, ring: 6 }); }
  // paths of dressed slabs: south to the grove, up to the water, across to the mandap and to Gokul
  const walkway = (a, b, w) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]); K.inFrame(a[0], a[1], 0, yaw, 1, () => { const n = Math.round(L / 0.8), m = Math.max(2, Math.round(w / 0.8)), S = K.S, j = S.jit; S.jit = 0; for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const x0 = (i / n) * L, x1 = ((i + 1) / n) * L, y0 = (k / m - 0.5) * w, y1 = ((k + 1) / m - 0.5) * w; S.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], mul(hash3(i, k, a[0]) > 0.75 ? PAL.buffLight : PAL.buff, 0.9 + 0.14 * hash3(k, i, b[1])), undefined, S.slabUV(i * 1.3, k * 2.7 + a[1])); } S.jit = j; K.col.walkRect(0, -w / 2, L, w / 2, z); }); };
  walkway([0, fy + 6.5], [0, -5.2], 2.4); walkway([0, fy - 9.0], [0, fy - 6.5], 2.4); walkway([mandap[0] + 3.4, mandap[1]], [-5.6, fy + 3.5], 1.8); walkway([6.5, fy + 0.8], [16.2, fy - 2.6], 2.0);
  carvedMandap(K, mandap[0], mandap[1], 0, 0, {});
  if (dais) lotusDais(K, dais[0], dais[1], 0.045, daisR);
  // beds of flowers hugging the plaza, lamps at the paths
  const pal = [[PAL.marigold, PAL.marigoldY], [PAL.rose, PAL.roseLight], [PAL.jasmine, PAL.roseLight], [PAL.marigoldY, PAL.jasmine]];
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, c = Math.cos(a), s = Math.sin(a); if (Math.abs(c) < 0.24 || (c > 0.93) || (c < -0.7 && s > 0.2 && s < 0.7) || (dais && Math.hypot(c * 7.35 - dais[0], fy + s * 7.35 - dais[1]) < daisR + 0.77)) continue; flowers(K, c * 7.35, fy + s * 7.35, 0, 0.5 + 0.12 * K.rnd(), pal[Math.floor((i + 0.5) / 6.5) % 4]); }
  for (const [x, y] of lamps) lampPost(K, x, y, 0);
  for (const [x, y] of [[-3.9, -5.5], [6.4, -4.5]]) { for (let i = 0; i < 5; i++) flowers(K, x + (i - 2) * 0.72, y + Math.sin(i * 2) * 0.2, 0, 0.42, pal[i % 4]); }
  for (const [x, y, s] of [[-15.2, -3.6, 1.0], [15.0, -4.2, 1.1], [11.6, 1.2, 0.9]]) banana(K, x, y, 0, s, 3);
  // sunlight through the leaves
  for (const [x, y, l, w] of [[-9.5, 1.5, 16, 2.6], [-6.8, 4.0, 16, 1.7], [-4.4, -1.0, 15, 3.0], [-12.5, -5.5, 14, 2.4], [-1.5, 3.2, 15, 1.6]]) K.shaft([x, y, 11], sun, l, w);
  if (trees) for (const [sp, x, y, s] of TREES) K.plant(sp, x, y, s);
  K.light(0, 0.5, 0.9, 0x8fd8d0, 14, 0.55, 0.8); return { pool, minis, mandap, fountain: [0, fy] };
}
// the lanterns of the paths (the great fountain at -13.2)
const LAMPS = [[-1.9, -6.2], [4.6, -6.5], [-1.9, -20.8], [1.9, -20.8], [9.4, -11.8], [-9.0, -5.0]];
// banyan and kadamba over the paths, parijat and champa (white and pink blossom) near the water, dark backdrop trees
const TREES = [
  ['tree_shade', -15.6, 3.2, 1.12], ['tree_shade', 16.4, 3.0, 1.1], ['dream_kadamba', -9.4, -16.0, 0.95], ['dream_kadamba', 10.8, -8.0, 0.98], ['dream_kadamba', -15.8, -12.8, 0.9], ['parijat', 9.6, -3.6, 0.95], ['champa', -9.8, -2.2, 0.72],
  ['neem', -8.0, 14.4, 0.95], ['tree_shade', 1.2, 15.4, 1.0], ['neem', 9.0, 14.6, 0.98], ['tree_shade', -14.6, 12.6, 0.95], ['mango', 15.0, 12.4, 1.0], ['champa', 9.4, -19.2, 0.78], ['shrub_flowering', -11.0, 2.8, 1.0], ['shrub_flowering', 11.6, 3.6, 1.05], ['shrub_flowering', -5.6, -7.6, 0.8], ['shrub_flowering', 5.4, -7.6, 0.8],
  ['shrub_flowering', 13.2, -14.0, 1.0], ['shrub_flowering', -12.8, -17.6, 1.0], ['flower_clump', -8.8, -6.6, 1.0], ['flower_clump', 9.2, -10.6, 1.0], ['flower_clump', -9.6, -11.6, 1.0], ['flower_clump', 8.8, -17.0, 1.0], ['flower_clump', -4.6, -21.0, 1.0], ['flower_clump', 4.8, -21.2, 1.0],
];
export const GARDEN_TREES = TREES;

/**
 * A village talab: a paved rim, stone steps down into the water on every side, lotuses, reeds and a few boulders.
 * Local frame: the middle of the pond, z = 0 at the ground. rx, ry: the waterline; water, bed: heights below the ground.
 */
export function lotusTalab(K, { rx = 6.2, ry = 4.4, water = -0.55, depth = 0.75, lotuses = 26, reedsAt = [2.7, 3.1, 3.5], stone = PAL.buff, steps = 3, wave = 0.05, lamps = true, fence = false } = {}) {
  const N = 52, S = K.S, j = S.jit; S.jit = 0; const w = (a) => 1 + wave * Math.sin(a * 3), at = (a, d, z) => { const c = Math.cos(a), s = Math.sin(a), R = (rx * ry) / Math.hypot(ry * c, rx * s) * w(a) + d; return [c * R, s * R, z]; };
  // the rim, then the treads and risers down to the water and one more below it
  const rise = (0.03 - (water + 0.05)) / steps;
  const ring = (d0, z0, d1, z1, col, seed) => { for (let i = 0; i < N; i++) { const a = (i / N) * TAU, b = ((i + 1) / N) * TAU; S.quad(at(a, d1, z1), at(a, d0, z0), at(b, d0, z0), at(b, d1, z1), mul(col, 0.88 + 0.16 * hash3(i, seed, 3)), undefined, S.slabUV(i * 1.3, seed * 2.1)); } };
  ring(2.05, -0.12, 1.75, 0.012, mul(stone, 0.8), 1); ring(1.75, 0.012, 1.4, 0.035, PAL.pink, 2); ring(1.4, 0.035, 0.7, 0.035, stone, 3);
  for (let q = 1; q <= steps + 1; q++) { const d0 = 0.7 - 0.36 * (q - 1), d1 = 0.7 - 0.36 * q, z0 = 0.035 - rise * (q - 1), z1 = 0.035 - rise * q; const wet = q >= steps ? 0.56 : q === steps - 1 ? 0.86 : 1; ring(d0, z0, d0 - 0.012, z1, mul(stone, 0.78 * (q >= steps ? 0.62 : 1)), 10 + q); ring(d0 - 0.012, z1, d1, z1, mul(q % 2 ? PAL.buffLight : stone, wet), 20 + q); }
  S.jit = j; for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, b = ((i + 1) / 26) * TAU; K.col.walkQuad(at(a, 1.75, 0.03), at(b, 1.75, 0.03), at(b, 0.7, 0.03), at(a, 0.7, 0.03)); for (let q = 1; q <= steps; q++) { const z = 0.035 - rise * q; K.col.walkQuad(at(a, 0.7 - 0.36 * (q - 1), z), at(b, 0.7 - 0.36 * (q - 1), z), at(b, 0.7 - 0.36 * q, z), at(a, 0.7 - 0.36 * q, z)); } }
  if (fence) K.col.path(Array.from({ length: 30 }, (_, i) => at((i / 30) * TAU, 0.12, 0).slice(0, 2)), water - 0.4, 1.2, true);
  const edge = 0.7 - 0.36 * (steps + 1) - 0.02; K.pool([0, 0], Array.from({ length: N }, (_, i) => at((i / N) * TAU, edge + 0.3, 0).slice(0, 2)), water, { depth, rings: 12, edge: 0.22, kind: 'talab' });
  const inside = (x, y, r) => (x / (rx - 0.5 - r)) ** 2 + (y / (ry - 0.5 - r)) ** 2 < 1; lotusPatch(K, -rx, -ry, rx, ry, water, lotuses, inside, { white: 0.34, scale: 1.05 });
  for (const a of reedsAt) { const q = at(a, -0.55, water - 0.25); reeds(K, q[0], q[1], q[2], { n: 20, r: 0.65, h: 1.5 }); }
  const B = []; for (const [a, d, r] of [[reedsAt[0] - 0.25, 1.2, 0.5], [reedsAt.at(-1) + 0.3, 1.0, 0.62], [reedsAt.at(-1) + 0.52, 1.5, 0.36]]) { const q = at(a, d, 0.12); B.push({ c: q, r: [r * 1.2, r, r * 0.72], sq: 3, yaw: a }); } K.rock(B, 0.16, { solid: true });
  for (let i = 0; i < 9; i++) { const a = reedsAt[0] - 0.6 + i * 0.27, q = at(a, 2.3 + 0.4 * hash3(i, 1, 1), 0); flowers(K, q[0], q[1], 0, 0.42, [[PAL.marigold, PAL.marigoldY], [PAL.roseLight, PAL.jasmine], [PAL.rose, PAL.jasmine]][i % 3]); }
  if (lamps) for (let i = 0; i < 8; i++) { const q = at((i / 8) * TAU + 0.2, 1.55, 0.03); diya(K, q[0], q[1], q[2], 1.5); }
  return { at, edge };
}

/**
 * Lawns for the city's grass carpet (veg-lawn.js): each { box, h, keep } grows blades on open ground, clear of the
 * keep-outs ([cx, cy, hx, hy, yaw] or [cx, cy, r]), of paths and of water. openZ gives the ground height, NaN where bare.
 */
export function lawnZones(lawns, sampler) {
  return (lawns || []).map((L) => ({ box: L.box, h: L.h ?? 1, holes: [], lines: [], openZ(x, y) {
    for (const k of L.keep || []) { const dx = x - k[0], dy = y - k[1]; if (k.length === 3) { if (dx * dx + dy * dy < k[2] * k[2]) return NaN; continue; } const c = Math.cos(k[4] || 0), s = Math.sin(k[4] || 0); if (Math.abs(dx * c + dy * s) < k[2] && Math.abs(-dx * s + dy * c) < k[3]) return NaN; }
    const q = sampler.surfaceAt?.(x, y); if (q && q.id !== 'grass' && q.base !== 'grass') return NaN;
    return sampler.landHeight(x, y);
  } }));
}

/** Where the lawn of the garden stops: at the brink of the pool, the dais, the plaza and the mandap. `sp`: { center, yaw, fountain, mandap, dais? } in plan metres. */
export function gyanLawn(sp, k = 1) {
  const c = Math.cos(sp.yaw || 0), s = Math.sin(sp.yaw || 0), at = (x, y, r, label) => ({ kind: 'circle', cx: sp.center[0] + (x * c - y * s) * k, cy: sp.center[1] + (x * s + y * c) * k, r: r * k, label }), [dx, dy] = sp.dais?.local || DAIS;
  return [at(0, 0.1, 5.7, 'krishna-gyan-pool'), at(-4.1, 0.4, 4.7, 'krishna-gyan-pool'), at(4.1, 0.4, 4.7, 'krishna-gyan-pool'), at(dx, dy, (sp.dais?.r ?? 0.98) + 0.57, 'krishna-gyan-dais'), at(0, -6.1, 1.5, 'krishna-gyan-path'),
    { kind: 'circle', cx: sp.fountain.pos[0], cy: sp.fountain.pos[1], r: 6.7 * k, label: 'krishna-gyan-plaza' }, { kind: 'circle', cx: sp.mandap.pos[0], cy: sp.mandap.pos[1], r: 4.2 * k, label: 'krishna-gyan-mandap' }];
}

/** World module for Dream Lake City: dream.vrindavan.sanctuary (the Krishna Gyan garden) and .talab (Gokul's lotus pond). */
export function buildSanctuary(ctx) {
  const vr = ctx.dream?.vrindavan || ctx.spec?.dream?.vrindavan, sp = vr?.sanctuary, group = new THREE.Group(); group.name = 'dream-krishna-gyan';
  if (!sp || !ctx.sampler) return null;
  const mats = createBrajMaterials(ctx.shared || ctx.lc?.sharedUniforms || null), P = [];
  const part = (name, seed, fn, opts) => { const g = new THREE.Group(); g.name = name; group.add(g); const K = createKit({ mats, name, seed, sampler: ctx.sampler }); fn(K); const H = K.done(g, opts); P.push({ K, H }); return K; };
  let made = null;
  const G = part('krishna-gyan', 0x9a11, (K) => { made = K.inFrame(sp.center[0], sp.center[1], sp.z, sp.yaw || 0, 1, () => gyanGarden(K, { fountainY: sp.fountain.local[1], mandap: sp.mandap.local })); }, { detail: 130, liveRange: 95 });
  G.grass.push(...gyanLawn(sp));
  const tb = vr.talab; if (tb) part('gokul-talab', 0x7a1a, (K) => {
    K.inFrame(tb.center[0], tb.center[1], tb.z, 0, 1, () => lotusTalab(K, { rx: tb.rx, ry: tb.ry, water: tb.waterZ - tb.z, depth: tb.waterZ - tb.bedZ, lotuses: tb.lotus }));
    for (const [x, y, s] of vr.greenery?.bananas || []) K.inFrame(x, y, tb.z, 0, 1, () => banana(K, 0, 0, 0, s, 3));
    for (const [x, y, s, k] of vr.greenery?.flowers || []) K.inFrame(x, y, tb.z, 0, 1, () => flowers(K, 0, 0, 0, s, [[PAL.marigold, PAL.marigoldY], [PAL.rose, PAL.roseLight], [PAL.jasmine, PAL.roseLight]][k % 3], { n: 13 }));
  }, { detail: 110, liveRange: 80 });
  if (vr.living?.aangan) part('nand-aangan', 0x91c, (K) => nandAangan(K, vr.living.aangan), { detail: 60 });
  for (const [species, x, y, s] of vr.greenery?.plants || []) G.plants.push({ species, x, y, scale: s, curated: true });
  mats.setGrade('day', 0);
  const walk = P.map((q) => q.H.walkGeometry).filter(Boolean), obst = P.map((q) => q.H.obstacleGeometry).filter(Boolean), join = (list) => { if (list.length < 2) return list[0] || null; const n = list.reduce((a, g) => a + g.attributes.position.array.length, 0), arr = new Float32Array(n); let o = 0; for (const g of list) { arr.set(g.attributes.position.array, o); o += g.attributes.position.array.length; g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); return g; };
  return {
    group, mats, walkGeometry: join(walk), obstacleGeometry: join(obst), plants: P.flatMap((q) => q.K.plants), flora: P.flatMap((q) => q.K.flora), grassObstacles: P.flatMap((q) => q.K.grass), grassPoints: [], lightDefs: P.flatMap((q) => q.H.lightDefs), sounds: P.flatMap((q) => q.K.sounds), made, parts: P.map((q) => q.H),
    update(dt, t) { mats.u.uT.value = t; const eye = ctx.viewer?.camera?.position; for (const q of P) q.H.update(eye); },
    updateLighting(grade, rain, state) { for (const q of P) q.H.updateLighting(grade, rain, state); mats.setGrade(grade, rain); },
    setPrewarmVisible: (on) => { for (const q of P) q.H.setPrewarmVisible(on); },
    telemetry: () => ({ tris: P.reduce((n, q) => n + Object.values(q.H.tris).reduce((a, b) => a + b, 0), 0), draws: P.reduce((n, q) => n + q.H.draws(), 0), lights: P.reduce((n, q) => n + q.H.lightDefs.length, 0), sounds: P.reduce((n, q) => n + q.K.sounds.length, 0) }),
    dispose() { for (const q of P) q.H.dispose(); mats.dispose(); },
  };
}
