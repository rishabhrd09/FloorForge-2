// The makhan hour in the aangan of Nand Bhavan, shared by Dream Lake City's Gokul and by Krishna's World.
//
//   nandAangan(K, spec)      what stands still, built with the Braj kit: a woven mat with one clay handi of fresh makhan
//                            resting on it, leaf bowls, the churning pot on its ring of rope, the timber post beside it
//   createManthan(spec, who) what moves: the madhani, and the netra, the twin ends of one cotton rope wound round the
//                            staff and held by a small wooden toggle in each of Yashoda Maiya's hands. The rope has one
//                            length: what one hand draws off the staff the other gives back, and the staff turns by just
//                            that much, so rope, hands and staff can never part company.
//
// Spec (plan coordinates, metres; `yaw` in radians counter-clockwise from +x):
//   { z, mat: { at, size: [w, d], yaw }, handi: { at, r }, churn: { pot, r, post, wrap, top, by }, glow?: [[x, y, height, strength, colour], ...] }
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { B } from './vrindavan-figures.js';
import { C, PAL, TAU, garland, hash3, mul } from './vrindavan-kit.js';

export const ROPE = C('#cdb488'), CURD = C('#f4ecd8'), BUTTER = C('#fbeebc'), CLAY = C('#b5673a');
const STRAW = C('#c9ab76'), STRAWD = C('#b99a66'), MADDER = C('#7c3a2c'), INDIGO = C('#4d5560'), LIME = C('#eadfc6'), COTTON = C('#e4d3ae');

/** A thrown pot from its profile [[radius, height], ...] (in units of `r` and `h`), with lime bands [[from, to], ...] painted round it between those heights. */
function thrown(K, x, y, z, r, h, prof, bands, seg, col, dark) {
  const at = (k) => { for (let i = 1; i < prof.length; i++) if (prof[i][1] >= k && prof[i - 1][1] <= k) { const t = (k - prof[i - 1][1]) / Math.max(1e-6, prof[i][1] - prof[i - 1][1]); return prof[i - 1][0] + (prof[i][0] - prof[i - 1][0]) * t; } return prof[0][0]; };
  const top = prof.reduce((m, p, i) => (p[1] > prof[m][1] ? i : m), 0), pts = prof.map(([a, b], i) => [a, b, i > top ? dark : col]), e = 0.004;
  for (const [p, q] of bands) for (const [k, c] of [[p - e, col], [p, LIME], [q, LIME], [q + e, col]]) { let i = 1; while (i < pts.length && pts[i][1] < k) i++; pts.splice(i, 0, [at(k) * 1.001, k, c]); }
  K.R.kind = 'clay'; K.R.lathe(x, y, pts.map(([a, b]) => [a * r, z + b * h]), seg, (i) => pts[Math.min(i, pts.length - 1)][2], { smooth: true });
}
/** A row of small painted petals round a pot. */
function petals(K, x, y, z, r, n, s) { const R = K.R; R.kind = 'plain'; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, c = Math.cos(a), q = Math.sin(a), p = (u, v, o = 1.004) => [x + (c * r - q * u) * o, y + (q * r + c * u) * o, z + v]; R.quad(p(0, -s), p(s * 0.62, 0, 1.002), p(0, s), p(-s * 0.62, 0, 1.002), LIME); } }

/** A round-bellied clay pot with painted lines; returns the height of its lip. */
export function matki(K, x, y, z, r = 0.16, { col = CLAY, fill = null } = {}) {
  const h = r * 1.62; thrown(K, x, y, z, r, h, [[0.3, 0], [0.6, 0.04], [0.84, 0.16], [0.97, 0.3], [1, 0.42], [0.95, 0.56], [0.8, 0.7], [0.62, 0.8], [0.52, 0.86], [0.52, 0.91], [0.62, 0.985], [0.6, 1], [0.5, 0.985], [0.43, 0.86]], [[0.5, 0.525], [0.6, 0.615]], 18, col, mul(col, 0.5));
  if (fill) { const R = K.R; R.kind = 'plain'; R.lathe(x, y, [[r * 0.46, z + h * 0.93], [r * 0.3, z + h * 1.0], [0.001, z + h * 1.02]], 14, fill, { smooth: true }); }
  return z + h;
}

/** The makhan handi: low and wide-mouthed, so small hands reach in; it sits on a ring of straw. Returns the height of the butter. */
export function makhanHandi(K, x, y, z, r = 0.16) {
  const R = K.R, h = r * 1.18; R.kind = 'cloth'; R.lathe(x, y, [[r * 0.5, z], [r * 0.7, z + 0.012], [r * 0.5, z + 0.026]], 22, STRAWD, { smooth: true });
  const z0 = z + 0.012, at = (k) => z0 + h * k;
  thrown(K, x, y, z0, r, h, [[0.34, 0], [0.62, 0.04], [0.84, 0.14], [0.96, 0.28], [1, 0.42], [0.97, 0.55], [0.88, 0.69], [0.78, 0.8], [0.72, 0.87], [0.74, 0.93], [0.81, 0.985], [0.79, 1], [0.7, 0.985], [0.665, 0.86]], [[0.3, 0.315], [0.6, 0.615]], 30, CLAY, mul(CLAY, 0.6)); petals(K, x, y, at(0.455), r * 1.0, 16, r * 0.09);
  // the butter: one soft heap, filling the mouth of the pot
  R.kind = 'plain'; R.disc(x, y, at(0.9), r * 0.67, 22, mul(BUTTER, 0.94)); R.blob(x, y, at(0.9), r * 0.7, r * 0.7, r * 0.2, BUTTER, { detail: 4, lump: 0.07, shade: 0.1, seed: 4 });
  return at(1.06);
}

/** A chatai: straw woven over and under in small squares, a madder border and a fringe. */
export function wovenMat(K, x, y, z, w, d, yaw = 0) {
  const R = K.R; K.inFrame(x, y, z, yaw, 1, () => {
    const nx = Math.round(w / 0.036), ny = Math.round(d / 0.036), sx = w / nx, sy = d / ny, t = 0.012; R.kind = 'cloth';
    R.box(-w / 2, -d / 2, 0, w / 2, d / 2, t - 0.004, STRAWD, { ao: 0 });
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const e = Math.min(i, j, nx - 1 - i, ny - 1 - j), over = (i + j) % 2, X = -w / 2 + i * sx, Y = -d / 2 + j * sy, base = e === 2 || e === 3 || (e === 5 && over) ? MADDER : e === 7 ? INDIGO : over ? STRAW : STRAWD, c = mul(base, 0.93 + 0.14 * hash3(i, j, 5)), lift = over ? 0.0016 : 0;
      R.quad([X, Y, t + (over ? 0 : lift)], [X + sx, Y, t + lift], [X + sx, Y + sy, t], [X, Y + sy, t + lift], c);
    }
    for (const s of [-1, 1]) for (let j = 0; j < ny; j += 2) { const Y = -d / 2 + (j + 0.5) * sy, k = 0.045 + 0.02 * hash3(j, s, 2); R.quad([s * w / 2, Y - 0.012, 0.007], [s * (w / 2 + k), Y - 0.007, 0.002], [s * (w / 2 + k), Y + 0.007, 0.002], [s * w / 2, Y + 0.012, 0.007], STRAW); R.quad([s * w / 2, Y + 0.012, 0.007], [s * (w / 2 + k), Y + 0.007, 0.002], [s * (w / 2 + k), Y - 0.007, 0.002], [s * w / 2, Y - 0.012, 0.007], STRAW); }
  });
}

/** A dona: a small bowl pressed from sal leaves, with a spoonful of butter. */
function dona(K, x, y, z, r, yaw) {
  const R = K.R, g = C('#6f7f3a'); R.kind = 'leaf'; R.lathe(x, y, [[r * 0.34, z + 0.002], [r * 0.8, z + r * 0.28], [r, z + r * 0.62], [r * 0.93, z + r * 0.6], [r * 0.7, z + r * 0.26], [0.001, z + r * 0.14]], 9, (i) => mul(g, i > 2 ? 0.86 : 1), { smooth: true, phase: yaw });
  R.kind = 'plain'; R.blob(x, y, z + r * 0.42, r * 0.5, r * 0.46, r * 0.3, BUTTER, { detail: 1, lump: 0.18, shade: 0.12, seed: yaw * 7 });
}

/** A shika: a pot of makhan hanging in a knotted sling. */
export function shika(K, x, y, zHook, drop, r = 0.15) {
  const R = K.R, z = zHook - drop, h = r * 1.62; matki(K, x, y, z, r, { fill: BUTTER }); R.kind = 'plain';
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4, p = (k, zz) => [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, zz]; R.tube([p(0.2, z - 0.02), p(0.85, z + h * 0.12), p(1.05, z + h * 0.45), p(0.75, z + h * 0.95), [x, y, z + h + drop * 0.45]], 0.007, 5, ROPE, { caps: false }); }
  R.tube([[x, y, z + h + drop * 0.45], [x, y, zHook]], 0.009, 5, ROPE); R.tube([[x, y, z - 0.02], [x, y, z - 0.2]], (t) => 0.02 - 0.012 * t, 6, PAL.marigold);
}

/** The churn as it stands: a tall pot of curd on a ring of rope, the timber post, and the two loops that hold the staff. */
export function churnStand(K, { pot, r = 0.3, post, z, wrap = 0.98, top = 1.26 }) {
  const R = K.R, [x, y] = pot, [px, py] = post;
  R.kind = 'plain'; R.lathe(x, y, [[r * 0.72, z], [r * 0.9, z + 0.03], [r * 0.72, z + 0.06]], 20, ROPE, { smooth: true });
  const z0 = z + 0.04, h = r * 1.56, at = (k) => z0 + h * k;
  thrown(K, x, y, z0, r, h, [[0.32, 0], [0.6, 0.04], [0.84, 0.15], [0.97, 0.3], [1, 0.43], [0.95, 0.57], [0.82, 0.7], [0.68, 0.81], [0.6, 0.88], [0.61, 0.93], [0.7, 0.985], [0.68, 1], [0.58, 0.985], [0.53, 0.8]], [[0.26, 0.275], [0.58, 0.6], [0.63, 0.638]], 34, CLAY, mul(CLAY, 0.55)); petals(K, x, y, at(0.43), r * 1.0, 22, r * 0.075);
  R.kind = 'plain'; R.disc(x, y, at(0.86), r * 0.56, 20, CURD); for (let i = 0; i < 9; i++) { const a = i * 0.72, q = r * (0.22 + 0.2 * hash3(i, 3, 3)); R.blob(x + Math.cos(a) * q, y + Math.sin(a) * q, at(0.862), 0.02 + 0.014 * hash3(i, 1, 1), 0.018, 0.007, BUTTER, { detail: 1, lump: 0.2, shade: 0.1, seed: i }); }
  // the post, set in the floor, with a worn round head; a cotton loop from it holds the staff below and above the netra
  R.kind = 'timber'; R.lathe(px, py, [[0.12, z - 0.02], [0.12, z + 0.05], [0.055, z + 0.09], [0.048, z + top + 0.1], [0.066, z + top + 0.13], [0.066, z + top + 0.19], [0.03, z + top + 0.23], [0.001, z + top + 0.235]], 14, mul(PAL.wood, 0.95), { smooth: true });
  const L = Math.hypot(px - x, py - y), ux = (px - x) / L, uy = (py - y) / L; R.kind = 'plain';
  for (const k of [wrap - 0.2, wrap + 0.16]) {
    const loop = []; for (let i = 0; i <= 12; i++) { const a = Math.PI / 2 + (i / 12) * Math.PI, c = Math.cos(a) * 0.031, s = Math.sin(a) * 0.031; loop.push([x + ux * c - uy * s, y + uy * c + ux * s, z + k]); }
    R.tube([[px - uy * 0.045, py + ux * 0.045, z + k + 0.012], ...loop, [px + uy * 0.045, py - ux * 0.045, z + k + 0.012]], 0.0065, 6, ROPE, { caps: false });
    for (const e of [-0.008, 0.008]) R.lathe(px, py, [[0.05, z + k + e], [0.062, z + k + e + 0.008], [0.05, z + k + e + 0.016]], 12, ROPE, { smooth: true });
  }
  K.col.post(x, y, r, z, z + 1.1); K.col.post(px, py, 0.1, z, z + top);
}

/** Everything of the makhan hour that stands still. */
export function nandAangan(K, S) {
  const { z, mat, handi, churn } = S, c = Math.cos(mat.yaw || 0), s = Math.sin(mat.yaw || 0), on = (u, v) => [mat.at[0] + u * c - v * s, mat.at[1] + u * s + v * c], t = z + 0.012;
  wovenMat(K, mat.at[0], mat.at[1], z, mat.size[0], mat.size[1], mat.yaw || 0);
  makhanHandi(K, handi.at[0], handi.at[1], t, handi.r); K.col.post(handi.at[0], handi.at[1], handi.r, z, z + 0.25);
  const hw = mat.size[0] / 2, hd = mat.size[1] / 2; [[hw * 0.26, -hd * 0.64, 0.05, 0.4], [-hw * 0.34, -hd * 0.6, 0.046, 2.1], [hw * 0.74, -hd * 0.12, 0.05, 1.2]].forEach(([u, v, r, a]) => dona(K, ...on(u, v), t, r, a));
  // a few petals of the morning's garlands, blown on to the mat
  const F = K.F, pal = [PAL.marigold, PAL.marigoldY, PAL.jasmine, PAL.rose]; for (let i = 0; i < 26; i++) { const p = on((hash3(i, 1, 9) * 2 - 1) * (hw + 0.5), (hash3(i, 2, 9) * 2 - 1) * (hd + 0.4)); if (Math.hypot(p[0] - handi.at[0], p[1] - handi.at[1]) < 0.3) continue; F.blob(p[0], p[1], t + 0.003, 0.013, 0.009, 0.0028, pal[i % 4], { detail: 0, lump: 0.2, shade: 0.1, seed: i }); }
  if (churn) churnStand(K, { ...churn, z });
  // where the eaves keep the low sun out, the lime-washed walls hand its glow on to the children
  for (const [x, y, h, base, col] of S.glow || []) K.light(x, y, z + h, parseInt(col.slice(1), 16), 16, base, 4, 'bounce');
  // pots of curd and butter waiting in the shade, and a frame of peeled poles hung with shikas well above small hands
  for (const [x, y, r] of S.row || []) matki(K, x, y, z, r, { col: hash3(x, y, 1) > 0.5 ? CLAY : C('#7d4426'), fill: hash3(y, x, 2) > 0.5 ? CURD : null });
  if (S.shikas) {
    const [f0, f1] = S.shikas, R = K.R, L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]), ux = (f1[0] - f0[0]) / L, uy = (f1[1] - f0[1]) / L; R.kind = 'timber';
    for (const [x, y] of S.shikas) { R.tube([[x, y, z - 0.02], [x + 0.03, y, z + 2.55]], (k) => 0.06 - 0.012 * k, 8, PAL.wood); K.col.post(x, y, 0.1, z, z + 2.4); }
    R.tube([[f0[0] - ux * 0.25, f0[1] - uy * 0.25, z + 2.5], [f1[0] + ux * 0.3, f1[1] + uy * 0.3, z + 2.52]], 0.045, 8, PAL.wood);
    for (const [k, d, r] of [[0.14, 0.95, 0.15], [0.42, 1.12, 0.17], [0.68, 0.9, 0.14], [0.92, 1.05, 0.16]]) shika(K, f0[0] + (f1[0] - f0[0]) * k, f0[1] + (f1[1] - f0[1]) * k, z + 2.49, d, r);
    garland(K.F, [f0[0], f0[1] - 0.05, z + 2.47], [f1[0], f1[1] - 0.05, z + 2.47], 0.3, 0.04);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// the netra and the madhani
// ---------------------------------------------------------------------------------------------------------------------
const STAFF_R = 0.0205, ROPE_R = 0.0046, WIND = STAFF_R + ROPE_R * 0.8, TURNS = 2.5, SIDES = 7, STEP = 0.0125;
const _h = [new THREE.Vector3(), new THREE.Vector3()], _ax = [new THREE.Vector3(), new THREE.Vector3()], _t0 = new THREE.Vector3(), _p = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** The centre of the closed fist and the line through it a toggle lies along (world space). */
export function fist(fig, right, out, axis) {
  const h = fig.bones[right ? B.HAND_R : B.HAND_L]; h.updateWorldMatrix(true, false);
  h.localToWorld(out.set(right ? -0.026 : 0.026, -0.082, -0.004)); return axis.set(0, 0, 1).transformDirection(h.matrixWorld), out;
}

/**
 * One mesh, one draw. `spec`: the churn of the header with its floor height z; `who`: () => the figure whose hands hold
 * the netra. update() reads the hands where they are now and lays out rope, toggles and staff from them alone.
 */
export function createManthan(spec, who) {
  const { pot, z, wrap = 0.98, top = 1.26, r = 0.3 } = spec, O = new THREE.Vector3(pot[0], z, -pot[1]), rnd = mulberry32(91);
  const pos = [], nor = [], col = [], idx = [], wood = C('#8a5a34'), pale = C('#b98a58'), ring = (list, n, close = true) => { const b = pos.length / 3; for (const v of list) { pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); col.push(...v[6]); } const rows = list.length / n; for (let i = 0; i + 1 < rows; i++) for (let j = 0; j < (close ? n : n - 1); j++) { const a = b + i * n + j, c = b + i * n + (j + 1) % n; idx.push(a, a + n, c, c, a + n, c + n); } return b; };
  // the staff: turned below, four-sided and carved above, a lotus-bud head; its flats and painted rings show it turning
  const N = 12, staff = [], prof = [[r * 1.0, 0.019], [wrap - 0.17, 0.0205], [wrap - 0.165, 0.0245], [wrap - 0.145, 0.0245], [wrap - 0.14, 0.0205], [wrap + 0.1, 0.0205], [wrap + 0.105, 0.0245], [wrap + 0.125, 0.0245], [wrap + 0.13, 0.021], [top - 0.1, 0.021], [top - 0.09, 0.03], [top - 0.055, 0.0365], [top - 0.02, 0.028], [top + 0.012, 0.011], [top + 0.024, 0.001]];
  prof.forEach(([y, rr], i) => { for (let j = 0; j < N; j++) { const a = (j / N) * TAU, flat = i > 8 ? 1 + 0.13 * Math.cos(a * 4) : 1, rb = rr * flat, prev = prof[Math.max(0, i - 1)], next = prof[Math.min(prof.length - 1, i + 1)], sl = -(next[1] - prev[1]) / Math.max(1e-3, next[0] - prev[0]), l = Math.hypot(1, sl), band = (i === 2 || i === 3 || i === 6 || i === 7) ? C('#a3402a') : i >= 10 ? (j % 3 === 0 ? pale : wood) : mul(j % 6 === 0 ? pale : wood, 0.94 + 0.1 * rnd()); staff.push([Math.cos(a) * rb, y, Math.sin(a) * rb, Math.cos(a) / l, sl / l, Math.sin(a) / l, band]); } });
  const nStaff = staff.length; ring(staff, N);
  // two ropes: rings fixed to the cord, counted from the hand
  const reach = 0.95 + TURNS * TAU * WIND, M = Math.ceil(reach / STEP), blank = [0, 0, 0, 0, 1, 0], ropes = [0, 1].map((e) => { const L = []; for (let i = 0; i <= M; i++) for (let j = 0; j < SIDES; j++) L.push([...blank, mul(COTTON, 0.8 + 0.24 * (((i + j * 2) % SIDES) < 3 ? 1 : 0) + 0.04 * ((i + e) % 2))]); return ring(L, SIDES); });
  const G = 8, toggles = [0, 1].map(() => { const L = []; for (let i = 0; i < 6; i++) for (let j = 0; j < G; j++) L.push([...blank, i === 0 || i === 5 ? pale : wood]); return ring(L, G); });
  const geo = new THREE.BufferGeometry(), P = new Float32Array(pos), Nn = new Float32Array(nor); geo.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.3); geo.boundingBox = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1.9, 1));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }), mesh = new THREE.Mesh(geo, mat); mesh.name = 'nand-aangan-manthan'; mesh.castShadow = mesh.receiveShadow = true; mesh.position.copy(O); mesh.userData.noSpeckCull = true;
  const base = staff.map((v) => v.slice(0, 6)), total = TURNS * TAU; let turn = 0, rest = null, len = 0, err = 0;
  const put = (k, x, y, zz, nx, ny, nz) => { P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = zz; Nn[k * 3] = nx; Nn[k * 3 + 1] = ny; Nn[k * 3 + 2] = nz; };
  const loop = (b, i, c, side, up, rad) => { for (let j = 0; j < SIDES; j++) { const a = (j / SIDES) * TAU, ca = Math.cos(a), sa = Math.sin(a), nx = side.x * ca + up.x * sa, ny = side.y * ca + up.y * sa, nz = side.z * ca + up.z * sa; put(b + i * SIDES + j, c.x + nx * rad, c.y + ny * rad, c.z + nz * rad, nx, ny, nz); } };
  const api = {
    mesh, spec, get turn() { return turn; }, get error() { return err; },
    update() {
      const f = who(); if (!f) return;
      for (const e of [0, 1]) { fist(f, e === 0, _h[e], _ax[e]); _h[e].sub(O); }
      const d = [0, 1].map((e) => Math.sqrt(Math.max(1e-4, (Math.hypot(_h[e].x, _h[e].z)) ** 2 - WIND * WIND)));
      if (rest === null) { rest = (d[0] - d[1]) / 2; len = d[0] + d[1]; }
      turn = -((d[0] - d[1]) / 2 - rest) / WIND; err = d[0] + d[1] - len;
      const c = Math.cos(turn), s = Math.sin(turn); for (let i = 0; i < nStaff; i++) { const v = base[i]; put(i, v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c, v[3] * c + v[5] * s, v[4], -v[3] * s + v[5] * c); }
      // seen from above, the right hand's rope goes round the staff one way and comes off to the left hand: `split` is the
      // angle where the two halves of the cord meet, and it moves as the cord is drawn through
      const split = total / 2 + turn, yAt = (k) => wrap + 0.0125 - (k / total) * 0.025;
      for (const e of [0, 1]) {
        const h = _h[e], q = e === 0 ? 1 : -1, hd = Math.atan2(h.z, h.x), open = Math.acos(Math.min(1, WIND / Math.hypot(h.x, h.z))), A = hd + (e === 0 ? -1 : 1) * open;     // the tangent point's angle
        const k0 = e === 0 ? 0 : total, tx = Math.cos(A) * WIND, tz = Math.sin(A) * WIND, D = Math.hypot(h.x - tx, h.y - yAt(k0), h.z - tz), b = ropes[e], coil = (e === 0 ? split : total - split) * WIND;
        _t0.set(tx, yAt(k0), tz); _u.copy(_t0).sub(h).normalize(); _w.crossVectors(_u, UP).normalize(); _b.crossVectors(_w, _u);
        for (let i = 0; i <= M; i++) {
          const sL = i * STEP; let rad = ROPE_R;
          if (sL <= D) { _p.copy(h).addScaledVector(_u, sL); _p.y -= 0.004 * Math.sin((Math.PI * sL) / D); loop(b, i, _p, _w, _b, rad); continue; }
          const g = Math.min(sL - D, coil), an = A + (e === 0 ? -1 : 1) * (g / WIND), k = k0 + q * (g / WIND); if (sL - D > coil + STEP) rad = 0;
          _p.set(Math.cos(an) * WIND, yAt(k), Math.sin(an) * WIND); _w.set(Math.cos(an), 0, Math.sin(an)); _b.set(0, q, 0); loop(b, i, _p, _w, _b, rad);
        }
        // the toggle in the fist
        const a = _ax[e]; _w.crossVectors(a, UP); if (_w.lengthSq() < 1e-4) _w.set(1, 0, 0); _w.normalize(); _b.crossVectors(_w, a).normalize();
        [[-0.054, 0.004], [-0.052, 0.0115], [-0.03, 0.0095], [0.03, 0.0095], [0.052, 0.0115], [0.054, 0.004]].forEach(([o, rr], i) => { for (let j = 0; j < G; j++) { const an = (j / G) * TAU, ca = Math.cos(an), sa = Math.sin(an), nx = _w.x * ca + _b.x * sa, ny = _w.y * ca + _b.y * sa, nz = _w.z * ca + _b.z * sa; put(toggles[e] + i * G + j, h.x + a.x * o + nx * rr, h.y + a.y * o + ny * rr, h.z + a.z * o + nz * rr, nx, ny, nz); } });
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); mesh.removeFromParent(); },
  };
  return api;
}
