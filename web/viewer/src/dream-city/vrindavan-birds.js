// The small life of the Braj sky and courtyards: a skein of sarus cranes with white egrets behind them, parakeets, mynas
// and sparrows that hop and peck in the courts and burst up when somebody walks among them, butterflies on the flowers.
//
// Three instanced draws at most, none for what is not about (night, rain, nobody near). Wings beat in the vertex shader
// from one angle per bird: the arm leads, the hand follows a moment later, the flight feathers bend against the stroke,
// close on the way down and open like fingers on the way up. The skein flies like birds do: a leader steers with a
// limited turn, banks into it, the rest follow the very air the leader flew through. When the sun is low the leader
// takes the skein across it as seen from where the visitor stands; then down to the river, wingtips on the water.
//
// createBrajBirds({ groundAt, river, courts, flowers, sun, state, waterFx }) works in plan coordinates (x east, y north,
// z up, metres): river [[x, y], ...] a line over open water with `riverZ`; courts [{ at, r, z?, kinds: [..] }];
// flowers [[x, y], ...]; sun() -> scene direction to the sun; state() -> { night, dusk, rain }.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { angleDelta, yawTo } from './vrindavan-motion.js';
import { TAU, blobMesh, clamp, lerp, lin, mix, sm } from './vrindavan-creature-mesh.js';

const root = (c) => c.map((v) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255));

// ---------------------------------------------------------------- geometry
class Shape {
  constructor() { this.p = []; this.n = []; this.a = []; this.c = []; this.d = []; this.w = []; this.ix = []; }
  v(p, n, c, { alt = p, calt = c, w = [0, 0, -1, 0] } = {}) { this.p.push(...p); const l = Math.hypot(...n) || 1; this.n.push(n[0] / l, n[1] / l, n[2] / l); this.a.push(...alt); this.c.push(...root(c), 255); this.d.push(...root(calt), 255); this.w.push(...w); return this.p.length / 3 - 1; }
  grid(o, nu, nv, flip = false) { for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = o + i * (nu + 1) + j, b = a + nu + 1; if (flip) this.ix.push(a, b, b + 1, a, b + 1, a + 1); else this.ix.push(a, b + 1, b, a, a + 1, b + 1); } }
  /** Rings along z: [z, y, rx, ry, colour] and the same for the second species. */
  loft(R, A, seg = 10, w) { const o = this.p.length / 3; R.forEach((r, i) => { const b = A ? A[i] : r; for (let j = 0; j <= seg; j++) { const g = (j / seg) * TAU, c = Math.cos(g), s = Math.sin(g), q = R[Math.min(R.length - 1, i + 1)], e = R[Math.max(0, i - 1)], slope = (q[2] - e[2]) / ((q[0] - e[0]) || 1e-3), pick = (k) => (typeof k === 'function' ? k(s) : k); this.v([c * r[2], r[1] + s * r[3], r[0]], [c, s, -slope], pick(r[4]), { alt: [c * b[2], b[1] + s * b[3], b[0]], calt: pick(b[4]), w }); } }); this.grid(o, seg, R.length - 1, R[0][0] < R[R.length - 1][0]); }
  /** A flight feather: root, direction (in x, z), length, half width; one sheet, seen from both sides. */
  quill(p, dx, dz, len, hw, c, o = {}, cut = 0.72) { const f = this.p.length / 3, l = Math.hypot(dx, dz), x = dx / l, z = dz / l, W = [0.55, 1, 0.86, 0.12], T = [0, 0.34, cut, 1]; for (let i = 0; i < 4; i++) for (const e of [-1, 1]) { const q = [p[0] + x * len * T[i] + z * hw * W[i] * e, p[1] + (o.dy || 0) * len * T[i] - 0.004 * Math.abs(e) * 0, p[2] + z * len * T[i] - x * hw * W[i] * e], ex = o.at ? o.at(i / 3, e) : null; this.v(q, [e * 0.22 * z, 1, -e * 0.22 * x], typeof c === 'function' ? c(T[i], e) : c, { alt: ex || q, calt: typeof (o.calt || c) === 'function' ? (o.calt || c)(T[i], e) : o.calt || c, w: o.w }); } const up = z > 0 || (Math.abs(z) < 1e-6 && x > 0); for (let i = 0; i < 3; i++) { const a = f + i * 2; if (up) this.ix.push(a, a + 3, a + 1, a, a + 2, a + 3); else this.ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  done(n) {
    // every sheet and shell faces the way its own normals say
    const P = this.p, N = this.n; for (let i = 0; i < this.ix.length; i += 3) { const [a, b, c] = [this.ix[i] * 3, this.ix[i + 1] * 3, this.ix[i + 2] * 3], u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = [0, 1, 2].map((e) => N[a + e] + N[b + e] + N[c + e]); if (x[0] * m[0] + x[1] * m[1] + x[2] * m[2] < 0) { const t = this.ix[i + 1]; this.ix[i + 1] = this.ix[i + 2]; this.ix[i + 2] = t; } }
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('aAlt', F(this.a, 3)); g.setAttribute('aCa', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aCb', new THREE.BufferAttribute(new Uint8Array(this.d), 4, true)); g.setAttribute('aW', F(this.w, 4)); g.setIndex(this.ix);
    const iW = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), iX = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); iW.setUsage(THREE.DynamicDrawUsage); iX.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iW', iW); g.setAttribute('iX', iX); return g;
  }
}

/** A sarus crane in flight, neck and legs stretched; `alt` is a great egret, its neck folded back into an S. */
function craneShape(n) {
  const S = new Shape(), grey = lin('#a9adb0'), pale = lin('#d6d6d2'), red = lin('#a3201c'), crown = lin('#9aa08c'), horn = lin('#8d8a70'), black = lin('#17181c'), slate = lin('#6d7378'), leg = lin('#c07a6c'), white = lin('#f4f3ee'), cream = lin('#e9e6da'), amber = lin('#dd9a22'), dark = lin('#1b1b1b');
  const belly = (a, b) => (s) => mix(a, b, sm(0.3, -0.8, s));
  S.loft([[0.46, 0.0, 0.012, 0.012, grey], [0.36, 0.0, 0.055, 0.05, grey], [0.18, 0.0, 0.108, 0.1, belly(grey, slate)], [-0.02, -0.005, 0.135, 0.13, belly(grey, slate)], [-0.2, -0.005, 0.12, 0.118, grey], [-0.34, 0.0, 0.082, 0.082, grey], [-0.44, 0.005, 0.05, 0.05, pale], [-0.56, 0.008, 0.034, 0.036, pale], [-0.7, 0.005, 0.028, 0.03, mix(pale, red, 0.5)], [-0.86, 0.004, 0.026, 0.028, red], [-0.98, 0.012, 0.029, 0.033, red], [-1.055, 0.02, 0.036, 0.04, (s) => (s > 0.35 ? crown : red)], [-1.12, 0.018, 0.027, 0.03, (s) => (s > 0.3 ? crown : red)], [-1.155, 0.012, 0.014, 0.016, horn], [-1.26, 0.004, 0.008, 0.009, horn], [-1.34, -0.002, 0.002, 0.002, horn]],
    [[0.44, 0.0, 0.012, 0.012, white], [0.34, 0.0, 0.05, 0.045, white], [0.18, 0.0, 0.092, 0.085, belly(white, cream)], [-0.02, 0.0, 0.112, 0.105, belly(white, cream)], [-0.18, -0.01, 0.1, 0.1, white], [-0.3, -0.035, 0.074, 0.085, white], [-0.39, -0.07, 0.058, 0.074, white], [-0.455, -0.075, 0.048, 0.062, white], [-0.495, -0.045, 0.042, 0.05, white], [-0.52, -0.01, 0.037, 0.042, white], [-0.55, 0.016, 0.034, 0.037, white], [-0.6, 0.025, 0.034, 0.035, white], [-0.655, 0.02, 0.025, 0.026, white], [-0.69, 0.014, 0.012, 0.014, amber], [-0.78, 0.008, 0.007, 0.008, amber], [-0.88, 0.002, 0.0015, 0.0015, amber]], 10);
  for (const s of [-1, 1]) {
    const L = [[0.2, -0.075, 0.02], [0.42, -0.04, 0.0105], [0.68, -0.03, 0.0095], [0.92, -0.045, 0.008], [1.06, -0.055, 0.005]], o = S.p.length / 3; L.forEach((q, i) => { const E = [[0.2, -0.06, 0.018], [0.4, -0.03, 0.0095], [0.56, -0.025, 0.0085], [0.72, -0.035, 0.007], [0.84, -0.045, 0.004]][i]; for (let j = 0; j <= 5; j++) { const g = (j / 5) * TAU, c = Math.cos(g), e = Math.sin(g); S.v([s * 0.045 + c * q[2], q[1] + e * q[2], q[0]], [c, e, 0], i ? leg : grey, { alt: [s * 0.04 + c * E[2], E[1] + e * E[2], E[0]], calt: i ? dark : white }); } }); S.grid(o, 5, 4);
    // the arm and the hand: a cambered sheet above the roots of the flight feathers
    const nx = 7, nz = 3, q = S.p.length / 3; for (let i = 0; i <= nx; i++) { const X = i / nx, x = 0.06 + X * 0.80, lead = lerp(-0.2, -0.165, X) - 0.055 * Math.sin(Math.PI * clamp(X * 1.12, 0, 1)) + 0.12 * sm(0.72, 1, X), chord = lerp(0.3, 0.05, sm(0.55, 1.0, X)) * (X > 0.99 ? 0.4 : 1); for (let j = 0; j <= nz; j++) { const Z = j / nz, c = mix(mix(grey, pale, 0.25 * Math.sin(Z * 5) ** 2), slate, sm(0.62, 1, X) * 0.6); S.v([s * x, 0.045 + 0.022 * Math.sin(Math.PI * (0.15 + 0.75 * Z)), lead + Z * chord], [0, 1, (Z - 0.4) * 0.5], c, { calt: white, w: [s, 0, -1, 0] }); } } S.grid(q, nz, nx);
    for (let i = 0; i < 11; i++) { const X = 0.1 + i * 0.046; S.quill([s * X, 0.04 - i * 0.0004, 0.02 + 0.012 * Math.sin(i)], s * (0.02 + 0.022 * i), 1, 0.27 - 0.004 * i, 0.034, (t) => mix(slate, i < 3 ? pale : black, 0.25 + 0.4 * t), { calt: white, w: [s, 0, -1, 0] }); }
    for (let i = 0; i < 10; i++) { const u = i / 9, a = lerp(0.42, 1.44, Math.pow(u, 0.86)), x = lerp(0.6, 0.84, u); S.quill([s * x, 0.042 - u * 0.004, lerp(-0.02, -0.135, u)], s * Math.sin(a), Math.cos(a), lerp(0.33, 0.46, Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.5)) * (i === 9 ? 0.9 : 1), 0.030, black, { calt: white, w: [s, 0, u, x] }, 0.62); }
  }
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 0.5; S.quill([Math.sin(a) * 0.03, 0.006, 0.36], Math.sin(a), Math.cos(a), 0.22, 0.026, slate, { calt: white }); }
  return S.done(n);
}

// Colours by zone for the three small birds: back, breast, crown, face, bill, wing coverts, quills, tail, legs
const PALETTE = {
  parakeet: ['#4c8a35', '#86ad50', '#5a9a40', '#c0566a', '#b3261e', '#47853a', '#2d6b3a', '#2f7487', '#8a8274'],
  myna: ['#5a3a26', '#6b4630', '#141414', '#e3b01c', '#ecb824', '#523422', '#efe9dc', '#1c1714', '#e0ac20'],
  sparrow: ['#8a5e38', '#c9beac', '#75706a', '#1d1a18', '#3a342e', '#94602f', '#5a4632', '#54453a', '#b88a70'],
};
export const SMALL_BIRDS = Object.keys(PALETTE);

/** A small bird: `position` with the wings spread, `alt` folded along its sides. aW = (side, head weight, zone, tail 0..1). */
function perchShape(n) {
  const S = new Shape(), no = [1, 1, 1], P = [{ bone: 'b', a: [0, 0.076, -0.022], b: [0, 0.07, 0.036], ra: 0.0345, rb: 0.026, k: 0.02 }, { bone: 'b', a: [0, 0.066, 0.03], b: [0, 0.06, 0.066], ra: 0.024, rb: 0.009, k: 0.02 }, { bone: 'b', a: [0, 0.09, -0.03], b: [0, 0.113, -0.05], ra: 0.026, rb: 0.0205, k: 0.016 }, { bone: 'h', a: [0, 0.116, -0.052], b: [0, 0.114, -0.062], ra: 0.0215, rb: 0.017, k: 0.01 }, { bone: 'b', a: [0.014, 0.055, 0.006], b: [0.015, 0.036, 0.004], ra: 0.013, rb: 0.005, mir: true, k: 0.01 }];
  const m = blobMesh(P, 0.0098, 0.016), o = S.p.length / 3; for (let i = 0; i < m.pos.length; i += 3) { const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], h = sm(0.094, 0.112, p[1] - (p[2] + 0.05) * 0.4), z = h > 0.5 ? (p[1] > 0.1185 || p[2] > -0.05 ? 2 : 3) : p[1] - p[2] * 0.12 > 0.076 ? 0 : 1; S.v(p, [m.nrm[i], m.nrm[i + 1], m.nrm[i + 2]], no, { w: [0, h, z, 0] }); } for (const i of m.idx) S.ix.push(o + i);
  { const q = S.p.length / 3, R = [[-0.074, 0.1155, 0.0072], [-0.084, 0.1145, 0.0052], [-0.0935, 0.1105, 0.0022], [-0.097, 0.107, 0.0006]]; for (const r of R) for (let j = 0; j <= 6; j++) { const g = (j / 6) * TAU; S.v([Math.cos(g) * r[2], r[1] + Math.sin(g) * r[2] * 1.15, r[0]], [Math.cos(g), Math.sin(g), -0.3], no, { w: [0, 1, 4, 0] }); } S.grid(q, 6, 3); }
  for (const s of [-1, 1]) {
    { const q = S.p.length / 3, c = [s * 0.0158, 0.1195, -0.0615], r = 0.0042; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 6; j++) { const a = (i / 4) * Math.PI, g = (j / 6) * TAU, d = [Math.sin(a) * Math.cos(g), Math.cos(a), Math.sin(a) * Math.sin(g)]; S.v(c.map((v, e) => v + d[e] * r), d, no, { w: [0, 1, 9, 0] }); } S.grid(q, 6, 4); }
    for (const [a, b, r] of [[[0.0145, 0.04, 0.004], [0.015, 0.003, 0.0], 0.0021], [[0.015, 0.003, 0.0], [0.015, 0.0015, -0.018], 0.0016], [[0.015, 0.003, 0.0], [0.023, 0.0015, -0.014], 0.0014], [[0.015, 0.003, 0.0], [0.008, 0.0015, -0.014], 0.0014], [[0.015, 0.003, 0.0], [0.015, 0.0015, 0.012], 0.0014]]) { const q = S.p.length / 3, flat = Math.abs(a[1] - b[1]) < 0.02; for (const p of [a, b]) for (let j = 0; j <= 3; j++) { const g = (j / 3) * TAU, c = Math.cos(g), e = Math.sin(g), t = [s * p[0] + c * r, p[1] + (flat ? e * r : 0), p[2] + (flat ? 0 : e * r)]; S.v(t, flat ? [c, e, 0] : [c, 0, e], no, { w: [0, 0, 8, 0] }); } S.grid(q, 3, 1); }
    // coverts, then the quills: spread like a hand, or shut along the flank
    const lay = (x, y, z, back, up) => (t, e) => [s * (0.0345 - 0.006 * t + e * 0.001 - (z + back * t > 0.05 ? 0.006 : 0)), y - 0.018 * t + e * up, z + back * t]; const nc = 4; { const q = S.p.length / 3; for (let i = 0; i <= nc; i++) for (let j = 0; j <= 2; j++) { const X = i / nc, Z = j / 2; S.v([s * (0.024 + X * 0.078), 0.089 + 0.004 * Math.sin(Z * 3), -0.034 - 0.01 * Math.sin(X * 3) + Z * lerp(0.036, 0.016, X)], [0, 1, 0.1], no, { alt: [s * (0.0345 + 0.0025 * Math.sin(Math.PI * X) - 0.007 * X * X - 0.004 * (1 - Z) ** 2), 0.0835 - X * 0.012 + (0.5 - Z) * 0.034 * Math.pow(Math.sin(Math.PI * (0.16 + 0.72 * X)), 0.7), -0.037 + X * 0.066 + Z * 0.006 * (1 - X)], w: [s, 0, 5, 0] }); } S.grid(q, 2, nc); }
    for (let i = 0; i < 6; i++) S.quill([s * (0.032 + i * 0.0105), 0.0885, -0.004], s * (0.04 + 0.05 * i), 1, 0.056, 0.0085, no, { at: lay(0, 0.083 - i * 0.0025, 0.0 + i * 0.003, 0.055, 0.0085), w: [s, 0, 5.4, 0] });
    for (let i = 0; i < 8; i++) { const u = i / 7, a = lerp(0.36, 1.4, u); S.quill([s * lerp(0.086, 0.103, u), 0.0885, lerp(-0.012, -0.032, u)], s * Math.sin(a), Math.cos(a), lerp(0.062, 0.078, u), 0.0072, no, { at: lay(0, 0.075 - i * 0.0018, 0.018 + i * 0.0035, 0.066, 0.006), w: [s, 0, 6, 0] }, 0.62); }
  }
  for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 0.3; S.quill([Math.sin(a) * 0.01, 0.062 - Math.abs(i - 2) * 0.0007, 0.056], Math.sin(a), Math.cos(a), 0.078, 0.0078, no, { w: [0, 0, 7, 1], dy: -0.16 }); }
  return S.done(n);
}

/** Two pairs of wings and a body; the pattern is drawn by the shader. aW = (side, along, across, 0 fore 1 hind 2 body). */
function flutterShape(n) {
  const S = new Shape(), no = [1, 1, 1], wing = (s, pts, c, hind) => { const o = S.v([s * c[0], 0, c[1]], [0, 1, 0], no, { w: [s, 0, 0, hind] }); pts.forEach(([x, z]) => S.v([s * x, 0, z], [0, 1, 0], no, { w: [s, 1, Math.atan2(z - c[1], x - c[0]), hind] })); for (let i = 0; i < pts.length - 1; i++) S.ix.push(o, o + 1 + i, o + 2 + i); };
  for (const s of [-1, 1]) { wing(s, [[0.03, -0.1], [0.25, -0.38], [0.6, -0.62], [0.92, -0.7], [1.0, -0.62], [0.93, -0.38], [0.8, -0.14], [0.68, 0.04], [0.4, 0.07], [0.05, 0.05]], [0.03, -0.02], 0); wing(s, [[0.05, -0.04], [0.45, -0.02], [0.7, 0.06], [0.76, 0.3], [0.66, 0.54], [0.46, 0.66], [0.25, 0.6], [0.1, 0.36], [0.03, 0.14]], [0.03, 0.03], 1); }
  S.loft([[-0.3, 0.01, 0.03, 0.03, no], [-0.22, 0.012, 0.055, 0.055, no], [-0.05, 0.008, 0.06, 0.06, no], [0.14, 0.0, 0.038, 0.038, no], [0.42, -0.02, 0.01, 0.01, no]], null, 6, [0, 0, 0, 2]); for (const s of [-1, 1]) S.quill([s * 0.02, 0.02, -0.28], s * 0.42, -1, 0.32, 0.008, no, { w: [0, 0, 0, 2], dy: 0.4 });
  return S.done(n);
}

// ---------------------------------------------------------------- materials
const FLY = {
  crane: `
  p = mix(position, aAlt, iW.z); n = normal; float th = iW.x, A = iW.y, up = cos(th), s = aW.x;
  if (abs(s) > 0.5) {
    float X = abs(p.x) - 0.06, W = 0.46, fold = A * max(0.0, up), ang; if (aW.z >= 0.0) { float dx = X + 0.06 - aW.w; X -= dx * fold * 0.34 * (1.0 - 0.4 * aW.z); p.z += dx * fold * 0.42; }
    float a1 = 0.11 + 0.05 * (1.0 - A) + A * 0.60 * sin(th), a2 = a1 - 0.13 + A * 0.50 * sin(th - 1.2), h = max(0.0, X - W); X -= h * fold * 0.16; p.z += h * fold * 0.40; h = max(0.0, X - W);
    float bend = -up * A * 0.55 + 0.20 * (1.0 - A) + iX.y * 0.3; vec2 q = min(X, W) * vec2(cos(a1), sin(a1)); ang = mix(a1, a2 + bend * h, smoothstep(W - 0.06, W + 0.06, X)); q += h * vec2(cos(a2 + bend * h * 0.6), sin(a2 + bend * h * 0.6));
    p.x = s * (0.06 + q.x); p.y += q.y - p.z * A * up * 0.30 * smoothstep(0.1, 1.0, X); n = normalize(vec3(-s * sin(ang) * n.y + n.x * cos(ang), cos(ang) * n.y, n.z + A * up * 0.3 * smoothstep(0.1, 1.0, X))); vThin = 1.0;
  }
  p.y -= A * 0.05 * sin(th) * smoothstep(0.7, 0.1, abs(p.z + 0.0)); p.y -= smoothstep(0.3, 1.0, p.z) * 0.05 * iX.x;
  vPart = vec4(p, iW.z); vCa = mix(aCa.rgb, aCb.rgb, iW.z);`,
  perch: `
  float op = iW.y, th = iW.x, s = aW.x; p = position; n = normal; vThin = 0.0;
  if (abs(s) > 0.5) { float X = abs(p.x) - 0.024, a = 0.12 + 0.95 * sin(th) + 0.5 * smoothstep(0.05, 0.13, X) * sin(th - 1.1), sh = 1.0 - 0.32 * max(0.0, cos(th)); vec3 q = vec3(s * (0.024 + X * cos(a) * sh), p.y + X * sin(a), p.z + X * 0.35 * max(0.0, cos(th))), m = vec3(-s * sin(a), cos(a), 0.05); p = mix(aAlt, q, op); n = normalize(mix(vec3(s, 0.5, 0.1), m, op)); vThin = op; }
  if (aW.z > 6.5 && aW.z < 7.5) { float L = iX.z; p.x *= 1.0 + 1.9 * iX.w * (p.z - 0.056) / 0.078; p.yz += (p.yz - vec2(0.062, 0.056)) * L; }
  if (aW.z > 7.5 && aW.z < 8.5) { p.y = mix(p.y, 0.045, op * 0.9); p.z = mix(p.z, 0.03, op * 0.9); }
  if (aW.y > 0.0) { vec3 c = vec3(0.0, 0.098, -0.036), d = p - c; float k = aW.y, cy = cos(iX.x * k), sy = sin(iX.x * k), cx = cos(iX.y * k), sx = sin(iX.y * k); d = vec3(d.x, d.y * cx - d.z * sx, d.y * sx + d.z * cx); d = vec3(d.x * cy + d.z * sy, d.y, -d.x * sy + d.z * cy); p = c + d; n = vec3(n.x, n.y * cx - n.z * sx, n.y * sx + n.z * cx); n = vec3(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy); }
  vPart = vec4(position, aW.z); vCa = vec3(iW.z, 0.0, 0.0);`,
  flutter: `
  p = position; n = normal; vThin = 0.0; if (abs(aW.x) > 0.5) { float a = iW.x + (aW.w > 0.5 ? -0.10 : 0.0), X = abs(p.x); p.x = aW.x * X * cos(a); p.y += X * sin(a) + 0.02; n = vec3(-aW.x * sin(a), cos(a), 0.0); vThin = 1.0; }
  vPart = vec4(abs(position.x), position.z, aW.w, aW.y); vCa = vec3(iW.z, iW.w, 0.0);`,
};
const NOISE = 'float vh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(vh(i), vh(i + vec2(1, 0)), f.x), mix(vh(i + vec2(0, 1)), vh(i + 1.0), f.x), f.y); }';
const SKIN = {
  crane: 'vec3 c = vCa * vCa; c *= 0.86 + 0.22 * vn(vPart.xz * vec2(70.0, 26.0)); diffuseColor.rgb = c; roughnessFactor = 0.82;',
  perch: `float z = vPart.w; int sp = int(vCa.x * 8.0 + 0.5) * 9, zi = int(clamp(floor(z + 0.05), 0.0, 8.0)); vec3 c = uPal[sp + zi]; vec3 q = vPart.xyz; float k = vCa.x * 8.0;
    vec2 g = vec2(q.x * 150.0 + 0.5 * floor(q.z * 120.0), q.z * 120.0); float sc = length(fract(g) - vec2(0.5, 0.2)); if (z < 1.5 || z > 4.5 && z < 5.7) c *= 0.80 + 0.32 * smoothstep(0.7, 0.3, sc); c *= 0.9 + 0.2 * vn(q.zy * vec2(150.0, 420.0));
    if (k > 1.5 && z < 0.5 || k > 1.5 && z > 4.5 && z < 5.6) c = mix(c, vec3(0.045, 0.028, 0.018), smoothstep(0.35, 0.65, sin(q.x * 420.0 + vn(q.xz * 60.0) * 4.0) * 0.5 + 0.5) * 0.75);
    if (k < 0.5 && z < 3.5) { float dn = dot(q - vec3(0.0, 0.099, -0.040), vec3(0.0, 0.84, -0.54)); if (z > 1.5) c = vec3(0.105, 0.27, 0.055); c = mix(c, mix(uPal[3], vec3(0.012), smoothstep(-0.046, -0.054, q.z)), smoothstep(0.0024, 0.0012, abs(dn)) * step(-0.022, q.z * -1.0 - 0.04)); }
    if (k > 0.5 && k < 1.5 && z > 2.5 && z < 3.5) c = mix(uPal[sp + 2], c, smoothstep(0.0095, 0.0075, length(q.yz - vec2(0.1165, -0.060))));
    if (k > 1.5 && z > 2.5 && z < 3.5) c = mix(vec3(0.52, 0.47, 0.39), c, step(q.y, 0.111));
    if (k > 0.5 && k < 1.5 && z > 5.9 && z < 6.5) c = mix(vec3(0.72, 0.68, 0.60), vec3(0.018, 0.013, 0.011), smoothstep(0.125, 0.14, abs(q.x) + q.z * 0.5));
    if (z > 5.3 && z < 7.5) c *= 0.8 + 0.3 * vn(q.xz * vec2(260.0, 60.0)); if (z > 8.5) { c = vec3(0.006, 0.005, 0.005); roughnessFactor = 0.08; } else roughnessFactor = z > 3.5 && z < 4.5 ? 0.4 : 0.78; diffuseColor.rgb = c;`,
  flutter: `float x = vPart.x, z = vPart.y, hind = step(0.5, vPart.z), k = vCa.x * 8.0, body = step(1.5, vPart.z); vec3 c; vec2 q = vec2(x, z); float rim = smoothstep(0.78, 0.92, vPart.w + 0.05 * sin(atan(z, x) * 26.0)), vein = smoothstep(0.86, 0.99, abs(sin(atan(z + 0.02 * (1.0 - hind), x - 0.02) * 13.0))) * smoothstep(0.15, 0.4, vPart.w), tip = (1.0 - hind) * smoothstep(0.50, 0.58, x - z * 0.34 - 0.18), dots = smoothstep(0.055, 0.035, length(fract(vec2(atan(z, x) * 5.0, vPart.w * 7.0)) - 0.5) * 0.14);
    vec3 dk = vec3(0.022, 0.014, 0.010); if (k < 0.5) { c = mix(vec3(0.62, 0.19, 0.022), vec3(0.42, 0.10, 0.015), 1.0 - hind); c = mix(c, dk, max(max(rim, tip), vein * 0.55)); c = mix(c, vec3(0.8), max(tip * smoothstep(0.075, 0.05, abs(x - z * 0.4 - 0.93)) * step(0.3, sin(z * 60.0)), rim * dots) * 0.9); }
    else if (k < 1.5) { c = mix(vec3(0.10, 0.065, 0.045), vec3(0.03, 0.12, 0.52), hind); c = mix(c, vec3(0.62, 0.52, 0.34), (1.0 - hind) * smoothstep(0.06, 0.02, abs(x - z * 0.35 - 0.62)) * 0.8); float e = length(q - (hind > 0.5 ? vec2(0.46, 0.40) : vec2(0.66, -0.16))); c = mix(c, vec3(0.62, 0.16, 0.03), smoothstep(0.14, 0.11, e)); c = mix(c, vec3(0.01, 0.01, 0.03), smoothstep(0.085, 0.065, e)); c = mix(c, dk, rim * 0.8); }
    else if (k < 2.5) { c = vec3(0.72, 0.66, 0.20); c = mix(c, dk, max(rim * 0.7 * (1.0 - hind), tip * 0.75)); }
    else { c = mix(vec3(0.78, 0.76, 0.70), vec3(0.76, 0.52, 0.06), hind); c = mix(c, dk, max(vein * 0.85, rim * 0.7)); c = mix(c, vec3(0.62, 0.05, 0.03), hind * smoothstep(0.70, 0.76, vPart.w) * smoothstep(0.92, 0.86, vPart.w) * (1.0 - vein)); }
    c = mix(c, dk * 1.6, body); diffuseColor.rgb = c; roughnessFactor = 0.7;`,
};
function flyMaterial(kind) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide }), pal = SMALL_BIRDS.flatMap((k) => PALETTE[k]).map((h) => new THREE.Vector3(...lin(h))); mat.name = `vrindavan-birds-${kind}`;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPal = { value: pal };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aAlt; attribute vec4 aCa; attribute vec4 aCb; attribute vec4 aW; attribute vec4 iW; attribute vec4 iX; varying vec4 vPart; varying vec3 vCa; varying float vThin;
void fly(out vec3 p, out vec3 n) { vThin = 0.0; ${FLY[kind]} }`)
      .replace('#include <beginnormal_vertex>', 'vec3 fP, fN; fly(fP, fN); vec3 objectNormal = fN;').replace('#include <begin_vertex>', 'vec3 transformed = fP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vPart; varying vec3 vCa; varying float vThin; ${kind === 'perch' ? 'uniform vec3 uPal[27];' : ''}\n${NOISE}`)
      .replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{ ${SKIN[kind]} }`)
      // feathers and wings let the sun through
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );', 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F ); reflectedLight.directDiffuse += vThin * 0.42 * saturate( -dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseContribution * ( 0.4 + 0.6 * material.diffuseContribution / max( 0.05, max( material.diffuseContribution.r, max( material.diffuseContribution.g, material.diffuseContribution.b ) ) ) ) );'));
  };
  mat.customProgramCacheKey = () => `vrindavan-birds-${kind}-v1`; return mat;
}

// ---------------------------------------------------------------- the skein
const G = 9.81, TRAIL = 420, TICK = 0.1;
class Skein {
  constructor(o) { this.o = o; this.p = new THREE.Vector3(...(o.start || [0, 40, 0])); this.yaw = o.yaw || 0; this.v = o.speed; this.w = 0; this.climb = 0; this.bank = 0; this.trail = new Float32Array(TRAIL * 6); this.head = 0; this.acc = 0; this.leg = 0; this.way = []; this.low = false; this.t = 0; }
  push() { this.head = (this.head + 1) % TRAIL; const i = this.head * 6, T = this.trail; T[i] = this.p.x; T[i + 1] = this.p.y; T[i + 2] = this.p.z; T[i + 3] = this.yaw; T[i + 4] = this.bank; T[i + 5] = this.climb; }
  step(dt, plan) {
    this.t += dt; if (!this.way.length) this.way = plan(this); const q = this.way[0], dx = q.x - this.p.x, dz = q.z - this.p.z, d = Math.hypot(dx, dz); if (d < (q.r || 16) || (d < 60 && Math.abs(angleDelta(this.yaw, yawTo(dx, dz))) > 1.6)) { this.way.shift(); }
    const turn = clamp(angleDelta(this.yaw, yawTo(dx, dz)) * 0.8, -0.34, 0.34); this.w += (turn - this.w) * Math.min(1, dt * 1.3); this.yaw += this.w * dt; this.bank += (Math.atan((this.v * this.w) / G) * 1.25 - this.bank) * Math.min(1, dt * 2);
    const want = clamp((q.y - this.p.y) / Math.max(2, d / this.v), -2.4, 1.9); this.climb += (want - this.climb) * Math.min(1, dt * 0.9); this.p.x -= Math.sin(this.yaw) * this.v * dt; this.p.z -= Math.cos(this.yaw) * this.v * dt; this.p.y += this.climb * dt;
    const floor = this.o.floor(this.p.x, this.p.z) + 0.95; if (this.p.y < floor) { this.p.y += (floor - this.p.y) * Math.min(1, dt * 3); this.climb = Math.max(this.climb, 0); }
    this.acc += dt; while (this.acc >= TICK) { this.acc -= TICK; this.push(); }
  }
  /** Where the leader was `ago` seconds since. */
  at(ago, out) { const f = (ago - this.acc) / TICK + 0, k = Math.max(0, Math.floor(f)), u = clamp(f - k, 0, 1), i = (((this.head - k) % TRAIL) + TRAIL) % TRAIL * 6, j = (((this.head - k - 1) % TRAIL) + TRAIL) % TRAIL * 6, T = this.trail; if (f < 0) { out[0] = this.p.x; out[1] = this.p.y; out[2] = this.p.z; out[3] = this.yaw; out[4] = this.bank; out[5] = this.climb; return out; } for (let e = 0; e < 6; e++) out[e] = e === 3 ? T[i + 3] + angleDelta(T[i + 3], T[j + 3]) * u : lerp(T[i + e], T[j + e], u); return out; }
}

// ---------------------------------------------------------------- all of it
/** @returns {{ group, update(dt, t, eye), draws(), setPrewarm(on), telemetry(), dispose() }} */
export function createBrajBirds(env) {
  const group = new THREE.Group(); group.name = 'vrindavan-birds'; const rnd = mulberry32(env.seed ?? 5150), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), Z = new THREE.Vector3(), tmp = [0, 0, 0, 0, 0, 0];
  const nCrane = 9, nEgret = 7, nSmall = 14, nFly = 16, mk = (kind, geo, n) => { const mat = flyMaterial(kind), m = new THREE.InstancedMesh(geo, mat, n); m.name = `vrindavan-birds-${kind}`; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = kind === 'perch'; m.receiveShadow = false; m.visible = false; Object.assign(m.userData, { noSpeckCull: true, skipPlanarRefl: true, skipDielectricSanitize: true }); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) m.setMatrixAt(i, M); group.add(m); return m; };
  const sky = mk('crane', craneShape(nCrane + nEgret), nCrane + nEgret), small = env.courts?.length ? mk('perch', perchShape(nSmall), nSmall) : null, flit = env.flowers?.length ? mk('flutter', flutterShape(nFly), nFly) : null; if (small) { small.customDepthMaterial = shade(small.material); }
  const put = (m, i, x, y, z, yaw, pitch, roll, s) => { M.compose(P.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll)), Z.set(s, s, s)); m.setMatrixAt(i, M); };
  const at4 = (m, nm, i, a, b, c, d) => { const A = m.geometry.attributes[nm].array; A[i * 4] = a; A[i * 4 + 1] = b; A[i * 4 + 2] = c; A[i * 4 + 3] = d; };
  const send = (m) => { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.iW.needsUpdate = true; m.geometry.attributes.iX.needsUpdate = true; };
  const bound = (m, xs) => { let a = 1e9, b = 1e9, c = 1e9, A = -1e9, B = -1e9, C = -1e9; for (const o of xs) if (o.on !== false) { a = Math.min(a, o.x); A = Math.max(A, o.x); b = Math.min(b, o.y); B = Math.max(B, o.y); c = Math.min(c, o.z); C = Math.max(C, o.z); } if (A < a) return; m.boundingSphere.center.set((a + A) / 2, (b + B) / 2, (c + C) / 2); m.boundingSphere.radius = Math.hypot(A - a, B - b, C - c) / 2 + 1.6; };
  const ground = env.groundAt, RZ = env.riverZ ?? -1.35, floor = (x, z) => Math.max(RZ, env.landAt ? env.landAt(x, -z) : ground(x, -z)), eye = new THREE.Vector3(0, 2, 0), last = new THREE.Vector3(0, 2, 0); let seen = false, state = { night: false, dusk: false, rain: 0 }, prewarm = false, speed = 0;

  // ---- skein: across the sun, over the roofs, down to the river and along it
  const R = env.river || [[0, 0], [60, 0]], mid = R[Math.floor(R.length / 2)];
  const sunLeg = (s) => { const d = env.sun?.(); if (!seen || !d || d.y < 0.03 || d.y > 0.62) return null; const h = Math.hypot(d.x, d.z) || 1, ux = d.x / h, uz = d.z / h, far = clamp(14 / Math.max(0.1, d.y / h), 44, 72), x = eye.x + ux * far, z = eye.z + uz * far, y = Math.max(floor(x, z) + 19.5, eye.y + (far * d.y) / h), side = (s.p.x - x) * -uz + (s.p.z - z) * ux > 0 ? 1 : -1, wx = -uz * side, wz = ux * side; return [{ x: x + wx * 95, y: y + 3, z: z + wz * 95, r: 26 }, { x, y, z, r: 9 }, { x: x - wx * 95, y: y + 2, z: z - wz * 95, r: 26 }]; };
  const riverLeg = (s, y) => { const a = R[0], b = R[R.length - 1], near = Math.hypot(s.p.x - a[0], s.p.z + a[1]) < Math.hypot(s.p.x - b[0], s.p.z + b[1]), L = near ? R : [...R].reverse(), f = L[0], g = L[1], ux = f[0] - g[0], uy = f[1] - g[1], l = Math.hypot(ux, uy) || 1; return [{ x: f[0] + (ux / l) * 70, y: RZ + y + 13, z: -(f[1] + (uy / l) * 70), r: 24 }, ...L.map(([x, w]) => ({ x, y: RZ + y, z: -w, r: 13, low: true })), { x: L[L.length - 1][0] - (ux / l) * 70, y: RZ + 20, z: -(L[L.length - 1][1] - (uy / l) * 70), r: 24 }]; };
  const roam = (s, h) => { const a = s.yaw + (rnd() - 0.5) * 1.6, d = 90 + rnd() * 60, cx = seen ? eye.x : mid[0], cz = seen ? eye.z : -mid[1], x = lerp(s.p.x - Math.sin(a) * d, cx, 0.55), z = lerp(s.p.z - Math.cos(a) * d, cz, 0.55); return [{ x, y: floor(x, z) + h + rnd() * 10, z, r: 22 }]; };
  const cranes = new Skein({ speed: 11.2, floor, start: [mid[0] + 70, 34, -mid[1] - 60], yaw: 1.2 }), egrets = new Skein({ speed: 9.4, floor, start: [mid[0] - 60, 18, -mid[1] - 40], yaw: -1.3 });
  const planA = (s) => { const k = s.leg++ % 4; return (k % 2 === 0 && sunLeg(s)) || (k === 1 ? riverLeg(s, 1.25) : roam(s, 26)); }, planB = (s) => { const k = s.leg++ % 3; return k === 2 ? sunLeg(s) || roam(s, 18) : k === 0 ? riverLeg(s, 0.8) : roam(s, 15); };
  for (let i = 0; i < 480; i++) { cranes.step(0.1, planA); egrets.step(0.1, planB); }
  const flock = Array.from({ length: nCrane + nEgret }, (_, i) => { const e = i >= nCrane, k = e ? i - nCrane : i, rank = Math.ceil(k / 2), side = k % 2 ? 1 : -1; return { e, lead: e ? egrets : cranes, rank, side, lag: rank * (e ? 0.2 : 0.235) + (rnd() - 0.5) * 0.06, out: rank * (e ? 1.15 : 1.85) * side + (rnd() - 0.5) * 0.4, up: (rnd() - 0.5) * 0.5 - rank * 0.05, th: -rank * 0.5 + rnd() * 0.4, amp: 1, s: (e ? 0.62 : 1.02) * (0.95 + 0.1 * rnd()), seed: rnd() * 50, rate: (e ? 2.5 : 2.05) * (0.96 + 0.08 * rnd()), x: 0, y: 0, z: 0, wet: 0 }; });
  const flySkein = (dt, t) => {
    cranes.step(dt, planA); egrets.step(dt, planB); const fx = env.waterFx?.();
    for (const [i, b] of flock.entries()) {
      const a = b.lead.at(b.lag, tmp), c = Math.cos(a[3]), s = Math.sin(a[3]), wob = Math.sin(t * 0.43 + b.seed) * 0.32 * Math.min(1, b.rank); const o = b.out + wob; b.x = a[0] + c * o; b.z = a[2] - s * o; b.y = Math.max(a[1] + b.up + Math.sin(t * 0.61 + b.seed * 2) * 0.16 + Math.sin(a[4]) * o * -0.25, floor(b.x, b.z) + 0.62 * b.s);
      // five or six beats, then a glide that runs back through the skein; always beating when it climbs
      const cyc = (((t - b.lag * 1.6 + b.lead.o.speed) / (b.e ? 4.6 : 6.4)) % 1 + 1) % 1, want = a[5] > 0.5 ? 1 : cyc < (a[5] < -0.8 ? 0.3 : 0.66) ? 0.92 : 0.05; b.amp += (want - b.amp) * Math.min(1, dt * 2.6); b.th += dt * TAU * b.rate * (0.12 + 0.88 * sm(0.03, 0.4, b.amp));
      if (b.amp < 0.12) b.th += angleDelta(b.th % TAU, 0) * Math.min(1, dt * 2); if (b.th > 1e4) b.th -= 1e4 - (1e4 % TAU);
      put(sky, i, b.x, b.y, b.z, a[3] + Math.sin(t * 0.5 + b.seed) * 0.02, clamp(a[5] / b.lead.v, -0.3, 0.3) + 0.03, -a[4], b.s); at4(sky, 'iW', i, b.th % (TAU * 64), b.amp, b.e ? 1 : 0, 0); at4(sky, 'iX', i, b.amp * Math.sin(b.th), b.amp < 0.3 ? 0.5 : 0, 0, 0);
      // wingtips touch the river at the bottom of the stroke
      if (fx && b.y - RZ < 1.7 && Math.sin(b.th) < -0.8 && b.amp > 0.5 && t - b.wet > 0.4 && Math.hypot(b.x - eye.x, b.z - eye.z) < 60) { b.wet = t; const w = 0.95 * b.s, sd = i % 2 ? 1 : -1; fx.ripple?.(b.x + c * w * sd, -(b.z - s * w * sd), 0.7, 0.1); if (b.rank < 2) fx.splash?.(b.x + c * w * sd, -(b.z - s * w * sd), RZ, 0.22, [-s, c]); }
    }
    bound(sky, flock); send(sky);
  };

  // ---- the courts: hop, peck, look; up in a burst when the walker comes close, round once, and down again further off
  const birds = Array.from({ length: small ? nSmall : 0 }, (_, i) => ({ i, kind: 0, on: false, st: 'ground', x: 0, y: 0, z: 0, yaw: rnd() * TAU, vx: 0, vy: 0, vz: 0, th: rnd() * 6, open: 0, hop: 0, wait: rnd() * 2, peck: 0, hy: 0, hp: 0, thy: 0, pitch: 0, roll: 0, seed: rnd() * 90, s: 1, tail: 0, fear: 0 })); let court = null;
  const spot = (b, away = 0) => { for (let k = 0; k < 14; k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * court.r, x = court.at[0] + Math.cos(a) * d, y = court.at[1] + Math.sin(a) * d; if (k < 13 && away && Math.hypot(x - eye.x, -y - eye.z) < away) continue; const g = ground(x, y, court.z); if (k < 13 && Math.abs(g - (court.z ?? g)) > 0.5) continue; return [x, g, -y]; } return null; };
  const seat = () => { let best = null, d0 = 62; for (const c of env.courts) { const d = Math.hypot(c.at[0] - eye.x, -c.at[1] - eye.z) - c.r; if (d < d0) { d0 = d; best = c; } } if (court && best !== court && Math.hypot(court.at[0] - eye.x, -court.at[1] - eye.z) - court.r < 34) return; if (best === court) return; court = best; for (const b of birds) { b.on = false; if (!court) continue; const k = court.kinds[b.i % court.kinds.length], p = b.i < (court.n ?? nSmall) ? spot(b, 3.4) : null; if (!p) continue; b.kind = SMALL_BIRDS.indexOf(k); b.s = [1.02, 1, 0.66][b.kind] * (0.94 + 0.12 * rnd()); [b.x, b.y, b.z] = p; b.on = true; b.st = 'ground'; b.open = 0; b.vx = b.vy = b.vz = 0; b.wait = rnd() * 2; } };
  const flySmall = (dt, t) => {
    seat(); let any = false; for (const b of birds) {
      if (!b.on) { M.makeScale(0, 0, 0); small.setMatrixAt(b.i, M); continue; } any = true; const dx = b.x - eye.x, dz = b.z - eye.z, d = Math.hypot(dx, dz), close = d < 1.9 + Math.min(1.7, speed * 0.55) && Math.abs(eye.y - b.y) < 4;
      if (b.st === 'ground') {
        if (close && b.fear <= 0) b.fear = 0.02 + rnd() * 0.24; if (b.fear > 0 && (b.fear -= dt) <= 0) { b.st = 'up'; b.wait = 3.5 + rnd() * 4; const a = Math.atan2(dx, dz) + (rnd() - 0.5) * 1.1; b.vx = Math.sin(a) * 2.2; b.vz = Math.cos(a) * 2.2; b.vy = 2.8 + rnd(); b.cx = b.x + Math.sin(a) * (4 + rnd() * 4); b.cz = b.z + Math.cos(a) * (4 + rnd() * 4); b.cy = b.y + 3.4 + rnd() * 2.4; b.dir = rnd() < 0.5 ? -1 : 1; b.fear = 0; }
        else {
          b.wait -= dt; if (b.hop > 0) { const q = Math.min(dt, b.hop) / 0.17; b.x += b.jx * q; b.z += b.jz * q; b.hop -= dt; b.lift = Math.sin(Math.PI * clamp(1 - b.hop / 0.17, 0, 1)) * 0.035 * b.s; if (b.hop <= 0) { b.lift = 0; b.y = ground(b.x, -b.z, court.z); b.wait = b.more-- > 0 ? 0.05 : 0.5 + rnd() * 2.2; } }
          else if (b.wait <= 0) { const q = rnd(); if (q < 0.42 || b.more > 0) { if (!(b.more > 0)) { b.more = 1 + Math.floor(rnd() * 4); const hx = court.at[0] - b.x, hz = -court.at[1] - b.z, out = Math.hypot(hx, hz) > court.r; b.yaw = out ? yawTo(hx, hz) + (rnd() - 0.5) * 0.8 : b.yaw + (rnd() - 0.5) * 2; } const l = (0.09 + rnd() * 0.07) * b.s; b.jx = -Math.sin(b.yaw) * l; b.jz = -Math.cos(b.yaw) * l; b.hop = 0.17; } else if (q < 0.8) { b.peck = 0.75 + rnd() * 0.6; b.wait = b.peck + 0.2; } else { b.thy = (rnd() - 0.5) * 2.2; b.wait = 0.4 + rnd() * 1.3; } }
          b.peck = Math.max(0, b.peck - dt); const pk = b.peck > 0 ? 0.55 + 0.45 * Math.sin(b.peck * 26) : 0; b.hy += (b.thy * (b.peck > 0 ? 0 : 1) - b.hy) * Math.min(1, dt * 18); b.hp += (pk - b.hp) * Math.min(1, dt * 22); b.pitch += (-(b.peck > 0 ? 0.62 : 0) - b.pitch) * Math.min(1, dt * 12); b.open = Math.max(0, b.open - dt * 6); b.roll *= 1 - Math.min(1, dt * 8);
        }
      }
      if (b.st !== 'ground') {
        // steering: round a point over the court, then to a free place on the ground, wings open wide at the last
        b.wait -= dt; let tx, ty, tz, vmax = b.kind === 0 ? 6.4 : 5.2; if (b.st === 'up') { const a = t * 0.9 * b.dir + b.seed, r = 3.2 + (b.seed % 3); tx = b.cx + Math.cos(a) * r; tz = b.cz + Math.sin(a) * r; ty = b.cy + Math.sin(t * 1.3 + b.seed) * 0.5; if (b.wait < 0) { const p = spot(b, 4.6); if (p) { b.to = p; b.st = 'down'; } else b.wait = 1; } } else { [tx, ty, tz] = b.to; if (Math.hypot(tx - eye.x, tz - eye.z) < 2.4) { b.st = 'up'; b.wait = 2; } }
        const ex = tx - b.x, ey = ty - b.y, ez = tz - b.z, l = Math.hypot(ex, ey, ez) || 1, v = b.st === 'down' ? Math.min(vmax, 0.5 + l * 1.7) : vmax, k = Math.min(1, dt * 3.4); b.vx += ((ex / l) * v - b.vx) * k; b.vy += ((ey / l) * v - b.vy) * k; b.vz += ((ez / l) * v - b.vz) * k; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        const sp = Math.hypot(b.vx, b.vz), yw = yawTo(b.vx, b.vz), dy = angleDelta(b.yaw, yw) * Math.min(1, dt * 9); if (sp > 0.25) b.yaw += dy; b.roll += (clamp((dy / Math.max(dt, 1e-3)) * 0.22, -0.8, 0.8) - b.roll) * Math.min(1, dt * 6); b.pitch += (clamp(b.vy * 0.1 + 0.25 + (b.st === 'down' ? 0.7 * sm(1.1, 0.2, l) : 0), -0.5, 1.0) - b.pitch) * Math.min(1, dt * 7);
        // sparrows shut their wings between bursts, parakeets never do
        const bound_ = b.kind === 2 && b.st === 'up' && Math.sin(t * 7 + b.seed) > 0.45 ? 0.25 : 1; b.open += (bound_ - b.open) * Math.min(1, dt * 16); b.th += dt * TAU * [8.5, 8, 12.5][b.kind] * (b.st === 'down' && l < 1 ? 1.15 : 1); b.hy *= 0.9; b.hp *= 0.9; b.lift = 0; if (b.st === 'down' && l < 0.09) { b.st = 'ground'; b.x = tx; b.z = tz; b.y = ty; b.wait = 0.3 + rnd(); b.more = 0; }
      }
      const fl = b.st !== 'ground' ? 1 : 0; b.tail += ((fl && b.st === 'down' ? 1 : fl * 0.35) - b.tail) * Math.min(1, dt * 8); put(small, b.i, b.x, b.y + (b.lift || 0) - (b.pitch < 0 ? 0.0 : 0) - fl * 0.05 * b.s, b.z, b.yaw, b.pitch, b.roll, b.s); at4(small, 'iW', b.i, b.th % (TAU * 64), b.open, b.kind / 8, 0); at4(small, 'iX', b.i, b.hy, -b.hp * 0.7, [1.9, 0.15, 0.1][b.kind], b.tail);
    }
    if (any) { bound(small, birds); send(small); } return any;
  };

  // ---- butterflies: flower to flower, never in a straight line; they sit and slowly open and close
  const wings = Array.from({ length: flit ? nFly : 0 }, (_, i) => ({ i, on: false, x: 0, y: 0, z: 0, yaw: rnd() * TAU, th: rnd() * 9, sit: 0, kind: i % 4, s: 0.030 + 0.012 * rnd() + (i % 4 === 0 ? 0.008 : 0), seed: rnd() * 70, vx: 0, vy: 0, vz: 0, to: null })); let near = [], nearT = 0;
  const pick = (w, far) => { if (!near.length) return null; for (let k = 0; k < 8; k++) { const f = near[Math.floor(rnd() * near.length)], a = rnd() * TAU, r = rnd() * (f[3] ?? 0.45), x = f[0] + Math.cos(a) * r, y = f[1] + Math.sin(a) * r; if (Math.hypot(x - eye.x, -y - eye.z) < far) continue; return [x, floor(x, -y) + (f[2] ?? 0.42) * (0.75 + 0.35 * rnd()), -y]; } return null; };
  const flyFlit = (dt, t) => {
    if ((nearT -= dt) < 0) { nearT = 1.4; near = env.flowers.filter((f) => Math.hypot(f[0] - eye.x, -f[1] - eye.z) < 21); } let any = false;
    for (const w of wings) {
      if (w.on && Math.hypot(w.x - eye.x, w.z - eye.z) > 27) w.on = false; if (!w.on) { const p = pick(w, 5); if (p) { [w.x, w.y, w.z] = p; w.on = true; w.sit = 1 + rnd() * 5; w.vx = w.vy = w.vz = 0; } else { M.makeScale(0, 0, 0); flit.setMatrixAt(w.i, M); continue; } } any = true; let ang;
      if (w.sit > 0) { w.sit -= dt; ang = 0.75 + 0.68 * Math.sin(t * 1.25 + w.seed) * (0.6 + 0.4 * Math.sin(t * 0.31 + w.seed)); if (Math.hypot(w.x - eye.x, w.z - eye.z) < 0.9) w.sit = 0; if (w.sit <= 0) { w.to = pick(w, 0.8); w.age = 0; } }
      else {
        if (!w.to) { w.to = pick(w, 0.8) || [w.x, w.y, w.z]; w.age = 0; } w.age += dt; const ex = w.to[0] - w.x, ey = w.to[1] - w.y, ez = w.to[2] - w.z, l = Math.hypot(ex, ez) || 1e-3, ease = sm(0.05, 1.2, l), v = 0.95 * Math.min(1, 0.25 + l); const jx = Math.sin(t * 5.1 + w.seed) + Math.sin(t * 8.3 + w.seed * 2), jz = Math.cos(t * 4.4 + w.seed * 3) + Math.sin(t * 7.1 + w.seed), k = Math.min(1, dt * 4); w.vx += ((ex / l) * v + jx * 0.42 * ease - w.vx) * k; w.vz += ((ez / l) * v + jz * 0.42 * ease - w.vz) * k; w.vy += (clamp(ey + 0.45 * ease, -0.8, 0.8) * 1.4 - w.vy) * k; w.th += dt * TAU * 9.5; const beat = Math.sin(w.th); ang = 0.42 + 0.98 * beat; w.x += w.vx * dt; w.z += w.vz * dt; w.y += (w.vy + 0.42 * -Math.cos(w.th) * ease) * dt; const sp = Math.hypot(w.vx, w.vz); if (sp > 0.1) w.yaw += angleDelta(w.yaw, yawTo(w.vx, w.vz)) * Math.min(1, dt * 6); if (l < 0.05 && Math.abs(ey) < 0.05 || w.age > 14) { if (w.age <= 14) { w.y = w.to[1]; w.sit = 2.5 + rnd() * 6; } w.to = null; }
      }
      put(flit, w.i, w.x, w.y, w.z, w.yaw, w.sit > 0 ? 0.1 : 0.32, 0, w.s); at4(flit, 'iW', w.i, ang, 0, w.kind / 8, 0);
    }
    if (any) { bound(flit, wings); send(flit); } return any;
  };

  const show = { sky: false, small: false, flit: false }, apply = () => { sky.visible = show.sky || prewarm; if (small) small.visible = show.small || prewarm; if (flit) flit.visible = show.flit || prewarm; };
  return {
    group, flock, birds, wings, skeins: [cranes, egrets],
    update(dt, t, at) {
      dt = Math.min(dt, 0.1); if (at) { eye.copy(at); if (seen) speed += (Math.min(9, eye.distanceTo(last) / Math.max(dt, 1e-3)) - speed) * Math.min(1, dt * 5); last.copy(eye); if (!seen) { seen = true; cranes.way.length = 0; cranes.leg = 0; } } state = env.state?.() || state;
      show.sky = !state.night && (state.rain || 0) < 0.35; if (show.sky) flySkein(dt, t); show.small = Boolean(small) && !state.night && flySmall(dt, t); show.flit = Boolean(flit) && !state.night && !state.dusk && (state.rain || 0) < 0.2 && flyFlit(dt, t); apply();
    },
    /** For pictures and tests: takes the leading skein to the start of its flight across the sun. */
    cue(at, seconds = 0) { if (at) { eye.copy(at); seen = true; } const w = sunLeg(cranes) || riverLeg(cranes, 1.25), a = w[0], b = w[1]; cranes.p.set(a.x, a.y, a.z); cranes.yaw = yawTo(b.x - a.x, b.z - a.z); cranes.w = cranes.bank = cranes.climb = 0; for (let i = TRAIL; i > 0; i--) { cranes.head = (cranes.head + 1) % TRAIL; const j = cranes.head * 6, r = i * TICK * cranes.v; cranes.trail.set([a.x + Math.sin(cranes.yaw) * r, a.y, a.z + Math.cos(cranes.yaw) * r, cranes.yaw, 0, 0], j); } cranes.way = w.slice(1); for (let i = 0; i < seconds * 20; i++) cranes.step(0.05, planA); return w; },
    draws: () => (show.sky ? 1 : 0) + (show.small ? 1 : 0) + (show.flit ? 1 : 0),
    setPrewarm(on) { prewarm = on; for (const m of [sky, small, flit]) if (m) m.frustumCulled = !on; apply(); },
    telemetry: () => ({ cranes: nCrane, egrets: nEgret, small: birds.filter((b) => b.on).length, butterflies: wings.filter((w) => w.on).length, tris: [sky, small, flit].reduce((n, m) => n + (m ? (m.geometry.index.count / 3) * m.count : 0), 0) }),
    dispose() { for (const m of [sky, small, flit]) if (m) { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial?.dispose(); m.dispose(); } group.removeFromParent(); },
  };
}

/** Shadows of the small birds beat their wings too. */
function shade(from) { const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aAlt; attribute vec4 aW; attribute vec4 iW; attribute vec4 iX; varying vec4 vPart; varying vec3 vCa; varying float vThin;\nvoid fly(out vec3 p, out vec3 n) { vThin = 0.0; ${FLY.perch.replace('n = normal;', 'n = vec3(0.0, 1.0, 0.0);')} }`).replace('#include <begin_vertex>', 'vec3 fP, fN; fly(fP, fN); vec3 transformed = fP;'); }; mat.customProgramCacheKey = () => 'vrindavan-birds-shade-v1'; mat.name = `${from.name}-shade`; return mat; }
