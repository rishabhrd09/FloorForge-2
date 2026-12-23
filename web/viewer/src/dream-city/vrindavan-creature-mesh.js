// How the animals of Braj are modelled: smooth unions of tapered capsules (muscle over bone) polygonised by surface nets,
// a finer net where a face or a hoof needs it, carved hollows, the shade that gathers in folds, and the growing buffers
// that hair, horn, garlands and single feathers are added to. Used by ./vrindavan-creatures.js and ./vrindavan-birds.js.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _c = new THREE.Color();
export const lin = (hex) => { _c.set(hex); return [_c.r, _c.g, _c.b]; };
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export function curve(p, n) { const c = new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))); return c.getPoints(n).map((v) => [v.x, v.y, v.z]); }

// ---------------------------------------------------------------------------------------------------------------------
// smooth unions of tapered capsules -> triangles (surface nets)
// ---------------------------------------------------------------------------------------------------------------------
/**
 * prims: { a, b, ra, rb, sx (squeeze across x), k (blend), bone, neg (carved away) }. Mirrored ones carry `mir: true`.
 * `box` [min, max]: only this part of the surface. Two parts of one body at different cell sizes meet without a seam:
 * both are pulled onto the same surface and take their normals from it.
 */
export function blobMesh(prims, cell, blend = 0.05, box = null) {
  const P = [];
  for (const q of prims) { P.push(q); if (q.mir) P.push({ ...q, a: [-q.a[0], q.a[1], q.a[2]], b: [-q.b[0], q.b[1], q.b[2]], bone: q.bone.replace(/R/, 'L') }); }
  const F = 14, np = P.length, A = new Float64Array(np * F), bones = [...new Set(P.map((q) => q.bone))], lo = [9, 9, 9], hi = [-9, -9, -9];
  P.forEach((q, i) => {
    const s = q.sx || 1, dx = (q.b[0] - q.a[0]) / s, dy = q.b[1] - q.a[1], dz = q.b[2] - q.a[2], r = Math.max(q.ra, q.rb) + blend * 0.5;
    A.set([q.a[0], q.a[1], q.a[2], dx, dy, dz, 1 / Math.max(1e-9, dx * dx + dy * dy + dz * dz), q.ra, q.rb - q.ra, 1 / s, Math.min(1, (1 + s) / 2), q.k || blend, bones.indexOf(q.bone), q.neg ? -1 : 1], i * F);
    for (let e = 0; e < 3; e++) { lo[e] = Math.min(lo[e], q.a[e] - r, q.b[e] - r); hi[e] = Math.max(hi[e], q.a[e] + r, q.b[e] + r); }
  });
  if (box) for (let e = 0; e < 3; e++) { lo[e] = Math.max(lo[e], box[0][e]); hi[e] = Math.min(hi[e], box[1][e]); }
  const one = (o, x, y, z) => {
    const ax = (x - A[o]) * A[o + 9], ay = y - A[o + 1], az = z - A[o + 2], dx = A[o + 3], dy = A[o + 4], dz = A[o + 5];
    let t = (ax * dx + ay * dy + az * dz) * A[o + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax - dx * t, ey = ay - dy * t, ez = az - dz * t;
    return (Math.sqrt(ex * ex + ey * ey + ez * ez) - A[o + 7] - A[o + 8] * t) * A[o + 10];
  };
  const all = Array.from({ length: np }, (_, i) => i * F), negs = P.some((q) => q.neg);
  const field = (x, y, z, L = all) => {
    let d = 9;
    for (let i = 0; i < L.length; i++) { if (A[L[i] + 13] < 0) continue; const e = one(L[i], x, y, z), k = A[L[i] + 11], a = d - e, h = k - (a < 0 ? -a : a); if (e < d) d = e; if (h > 0) d -= (h * h) / (k * 4); }
    if (negs) for (let i = 0; i < L.length; i++) { if (A[L[i] + 13] > 0) continue; const e = -one(L[i], x, y, z), k = A[L[i] + 11], a = d - e, h = k - (a < 0 ? -a : a); if (e > d) d = e; if (h > 0) d += (h * h) / (k * 4); }
    return d;
  };
  const n = [0, 1, 2].map((e) => Math.ceil((hi[e] - lo[e]) / cell) + 3), o = lo.map((v) => v - cell), nx = n[0], ny = n[1], nz = n[2], S = 4, R = cell * 2.9, lip = P.map((q) => { const v = q.sx || 1; return v < 1 ? (1 + v) / (2 * v) : 1; });
  const g = new Float32Array(nx * ny * nz).fill(9), at = (i, j, k) => i + nx * (j + ny * k), bx = Math.ceil(nx / S), by = Math.ceil(ny / S), lists = new Array(bx * by * Math.ceil(nz / S)), D = new Float64Array(np);
  // blocks of 4 x 4 x 4 samples: far from the surface one value serves; near it only the capsules in reach are asked
  for (let k0 = 0, bk = 0; k0 < nz; k0 += S, bk++) for (let j0 = 0, bj = 0; j0 < ny; j0 += S, bj++) for (let i0 = 0, bi = 0; i0 < nx; i0 += S, bi++) {
    const x = o[0] + (i0 + S / 2 - 0.5) * cell, y = o[1] + (j0 + S / 2 - 0.5) * cell, z = o[2] + (k0 + S / 2 - 0.5) * cell;
    // (each capsule's field grows no faster than its own slope: what can not reach this block is left out)
    let hiM = 9, loM = 9; for (let q = 0; q < np; q++) { const e = (D[q] = one(q * F, x, y, z)); if (A[q * F + 13] < 0) continue; const w = R * lip[q]; if (e + w < hiM) hiM = e + w; if (e - w < loM) loM = e - w; }
    let cut = false; if (negs) for (let q = 0; q < np; q++) if (A[q * F + 13] < 0 && D[q] - R * lip[q] < A[q * F + 11]) cut = true;
    const dm = loM > 0 ? loM : hiM, far = loM > blend || (hiM < -0.004 && !cut);
    let L = null; if (!far) { L = []; for (let q = 0; q < np; q++) if (A[q * F + 13] < 0 ? D[q] - R * lip[q] < A[q * F + 11] : D[q] - R * lip[q] < hiM + A[q * F + 11]) L.push(q * F); lists[bi + bx * (bj + by * bk)] = L; }
    const kE = Math.min(nz, k0 + S), jE = Math.min(ny, j0 + S), iE = Math.min(nx, i0 + S);
    for (let k = k0; k < kE; k++) for (let j = j0; j < jE; j++) for (let i = i0; i < iE; i++) g[at(i, j, k)] = far ? dm : field(o[0] + i * cell, o[1] + j * cell, o[2] + k * cell, L);
  }
  const id = new Int32Array(g.length).fill(-1), pos = [], idx = [], src = [], ox = [0, 1, 0, 1, 0, 1, 0, 1], cn = new Float64Array(8), off = ox.map((v, b) => at(b & 1, (b >> 1) & 1, b >> 2));
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = at(i, j, k), s0 = g[q] < 0; let same = true;
    for (let b = 1; b < 8; b++) if ((g[q + off[b]] < 0) !== s0) { same = false; break; }
    if (same) continue;
    for (let b = 0; b < 8; b++) cn[b] = g[q + off[b]];
    let c = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of EDGES) {
      const pa = cn[a], pb = cn[b];
      if ((pa < 0) === (pb < 0)) continue;
      const t = pa / (pa - pb); c++;
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
    }
    id[q] = pos.length / 3; pos.push(o[0] + (i + x / c) * cell, o[1] + (j + y / c) * cell, o[2] + (k + z / c) * cell);
    src.push(lists[Math.floor(i / S) + bx * (Math.floor(j / S) + by * Math.floor(k / S))] || all);
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = at(i, j, k), s = g[q] < 0, Y = nx, Zs = nx * ny;
    if (s !== g[q + 1] < 0) quad(id[q - Y - Zs], id[q - Zs], id[q], id[q - Y], s);
    if (s !== g[q + Y] < 0) quad(id[q - 1 - Zs], id[q - 1], id[q], id[q - Zs], s);
    if (s !== g[q + Zs] < 0) quad(id[q - 1 - Y], id[q - Y], id[q], id[q - 1], s);
  }
  const m = pos.length / 3, nrm = new Float32Array(m * 3), h = cell * 0.35, near = [], best = new Float64Array(bones.length), ao = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; const L = src[i];
    // (onto the surface itself: no steps of the grid are left in the outline)
    for (let it = 0; it < 1; it++) { const f0 = field(x, y, z, L), gx = field(x + h, y, z, L) - field(x - h, y, z, L), gy = field(x, y + h, z, L) - field(x, y - h, z, L), gz = field(x, y, z + h, L) - field(x, y, z - h, L), gg = (gx * gx + gy * gy + gz * gz) / (4 * h * h); if (gg < 0.05) break; const q = clamp(f0 / gg, -cell * 0.6, cell * 0.6) / (2 * h); x -= gx * q; y -= gy * q; z -= gz * q; }
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    const a = field(x + h, y, z, L) - field(x - h, y, z, L), b = field(x, y + h, z, L) - field(x, y - h, z, L), c = field(x, y, z + h, L) - field(x, y, z - h, L), l = Math.hypot(a, b, c) || 1;
    nrm[i * 3] = a / l; nrm[i * 3 + 1] = b / l; nrm[i * 3 + 2] = c / l;
    // the shade in folds and hollows: how much open space lies ahead of the skin
    let oc = 0; for (const [r, w] of [[1.2, 0.5], [3.2, 0.5]]) { const e = blend * r * 0.6; oc += w * clamp(1 - field(x + nrm[i * 3] * e, y + nrm[i * 3 + 1] * e, z + nrm[i * 3 + 2] * e, L) / e, 0, 1); } ao[i] = 1 - 0.72 * oc;
    // weights: how close each bone's own flesh is
    best.fill(9); let d0 = 9; for (let q = 0; q < L.length; q++) { if (A[L[q] + 13] < 0) continue; const e = one(L[q], x, y, z), w = A[L[q] + 12]; if (e < best[w]) best[w] = e; if (e < d0) d0 = e; }
    let r = []; for (let w = 0; w < bones.length; w++) { const v = Math.exp((d0 - best[w]) / 0.03); if (v > 0.02) r.push([bones[w], v]); }
    if (r.length > 4) { r.sort((p, q) => q[1] - p[1]); r = r.slice(0, 4); }
    const sum = r.reduce((p, e) => p + e[1], 0); for (const e of r) e[1] /= sum; near.push(r);
  }
  return { pos, nrm, idx, near, field, ao };
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

// Growing buffers for one animal: position, normal, colour, kind (./vrindavan-creature-hide.js says what each number is),
// bone weights by name, the shade in its folds, and for feathers and eyes their own coordinates in place of the rest
// position (`r`) with three free numbers (`h`).
export class Beast {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.b = []; this.ix = []; this.r = []; this.h = []; this.ao = []; this.w = []; }
  v(p, n, c, k, w, r = p, h = null, ao = 1, wet = 0) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.k.push(k); this.b.push(typeof w === 'string' ? [[w, 1]] : w); this.r.push(r[0], r[1], r[2]); this.h.push(h); this.ao.push(ao); this.w.push(wet); return this.k.length - 1; }
  blob(m, colour) { const o = this.k.length; for (let i = 0; i < m.pos.length; i += 3) { const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], n = [m.nrm[i], m.nrm[i + 1], m.nrm[i + 2]], [c, k, h = null, wet = 0, r = p] = colour(p, n); this.v(p, n, c, k, m.near[i / 3], r, h, m.ao[i / 3], wet); } for (const i of m.idx) this.ix.push(o + i); }
  tube(path, r, seg, c, k, w, flat = 1) {
    const o = this.k.length, N = path.length, up = new THREE.Vector3(0, 1, 0.01), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const p0 = path[Math.max(0, i - 1)], p1 = path[Math.min(N - 1, i + 1)]; t.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize();
      if (i === 0) a.crossVectors(Math.abs(t.y) > 0.9 ? q.set(1, 0, 0) : up, t).normalize(); else a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(t, a);
      const R = typeof r === 'function' ? r(i / (N - 1)) : r;
      for (let j = 0; j < seg; j++) { const g = (j / seg) * TAU, x = Math.cos(g), y = Math.sin(g) * flat; this.v([path[i][0] + (a.x * x + b.x * y) * R, path[i][1] + (a.y * x + b.y * y) * R, path[i][2] + (a.z * x + b.z * y) * R], [a.x * x + b.x * y, a.y * x + b.y * y, a.z * x + b.z * y], typeof c === 'function' ? c(i / (N - 1), g) : c, k, typeof w === 'function' ? w(i / (N - 1)) : w); }
      if (i) for (let j = 0; j < seg; j++) { const e = o + (i - 1) * seg, j1 = (j + 1) % seg; this.ix.push(e + j, e + seg + j, e + seg + j1, e + j, e + seg + j1, e + j1); }
    }
  }
  ball(c, r, col, k, w, seg = 10, rings = 7) {
    const o = this.k.length;
    for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) { const a = (i / rings) * Math.PI, g = (j / seg) * TAU, d = [Math.sin(a) * Math.cos(g), Math.cos(a), Math.sin(a) * Math.sin(g)], n = [d[0] / r[0], d[1] / r[1], d[2] / r[2]], l = Math.hypot(...n); this.v([c[0] + d[0] * r[0], c[1] + d[1] * r[1], c[2] + d[2] * r[2]], [n[0] / l, n[1] / l, n[2] / l], typeof col === 'function' ? col(d) : col, k, w); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = o + i * seg + j, b = o + i * seg + ((j + 1) % seg); this.ix.push(a, b, b + seg, a, b + seg, a + seg); }
  }
  // a leaf (ear): midline points, half widths, both faces; `cup` folds it along the midline
  leaf(mid, half, side, cup, cOut, cIn, w, kOut = 0, kIn = 1, nu = 6) {
    const N = mid.length;
    for (const f of [1, -1]) {
      const o = this.k.length;
      for (let i = 0; i < N; i++) {
        const p0 = mid[Math.max(0, i - 1)], p1 = mid[Math.min(N - 1, i + 1)], T = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize(), S = new THREE.Vector3(...side).addScaledVector(T, -T.dot(new THREE.Vector3(...side))).normalize(), U = new THREE.Vector3().crossVectors(T, S);
        for (let j = 0; j <= nu; j++) { const s = (j / nu) * 2 - 1, h = half[i], z = cup * h * (1 - s * s) + f * 0.003, n = U.clone().multiplyScalar(f).addScaledVector(S, s * cup * 1.4 * f); n.normalize(); this.v([mid[i][0] + S.x * s * h + U.x * z, mid[i][1] + S.y * s * h + U.y * z, mid[i][2] + S.z * s * h + U.z * z], [n.x, n.y, n.z], f > 0 ? cOut : cIn, f > 0 ? kOut : kIn, typeof w === 'function' ? w(i / (N - 1)) : w); }
        if (i) for (let j = 0; j < nu; j++) { const e = o + (i - 1) * (nu + 1) + j, d = e + nu + 1; if (f > 0) this.ix.push(e, e + 1, d + 1, e, d + 1, d); else this.ix.push(e, d + 1, e + 1, e, d, d + 1); }
      }
    }
  }
  /** Everything added since `from` gets these three numbers. */
  mark(from, h) { for (let i = from; i < this.k.length; i++) this.h[i] = h; }
  // one hair, lash or barb: a slim blade along a path, seen from both sides
  blade(path, half, side, c, k, w, rr = null, h = null) {
    const N = path.length, T = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3();
    for (const f of [1, -1]) {
      const o = this.k.length;
      for (let i = 0; i < N; i++) { const p0 = path[Math.max(0, i - 1)], p1 = path[Math.min(N - 1, i + 1)], q = i / (N - 1); T.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize(); S.set(...side).addScaledVector(T, -T.dot(S.set(...side))).normalize(); U.crossVectors(T, S).multiplyScalar(f); const hw = half * (1 - 0.92 * q * q), col = typeof c === 'function' ? c(q) : c, bw = typeof w === 'function' ? w(q) : w; for (const e of [-1, 1]) this.v([path[i][0] + S.x * hw * e, path[i][1] + S.y * hw * e, path[i][2] + S.z * hw * e], [U.x + S.x * e * 0.5, U.y + S.y * e * 0.5, U.z + S.z * e * 0.5], col, k, bw, rr ? rr(q, e) : [T.x, T.y, T.z], h); }
      for (let i = 0; i < N - 1; i++) { const a = o + i * 2; if (f > 0) this.ix.push(a, a + 1, a + 3, a, a + 3, a + 2); else this.ix.push(a, a + 3, a + 1, a, a + 2, a + 3); }
    }
  }
  /**
   * One contour feather lying on the body: root at p, surface normal n, lying along t. The shader cuts it to a rounded
   * vane with barbs either side of its shaft. r = (across -1..1, along 0..1, half width m); h = [style, tint, length dm].
   */
  feather(p, n, t, len, hw, col, k, w, { style = 0, tint = 0, lift = 0.12, roll = 0, nu = 2, nv = 2, ao = 1, root = 0.38, both = false } = {}) {
    const S = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], h = [style, tint, len * 10];
    for (const f of both ? [1, -1] : [1]) {
      const o = this.k.length;
      for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) {
        const v = i / nv, u = (j / nu) * 2 - 1, up = (lift * v - 0.10 * v * v) * len - u * u * hw * 0.22 + roll * u * hw + 0.0008, x = u * hw, y = v * len;
        const a = lift * 0.9 - 0.2 * v, nx = n[0] - t[0] * a + S[0] * u * 0.36, ny = n[1] - t[1] * a + S[1] * u * 0.36, nz = n[2] - t[2] * a + S[2] * u * 0.36, l = Math.hypot(nx, ny, nz) * f;
        this.v([p[0] + S[0] * x + t[0] * y + n[0] * up, p[1] + S[1] * x + t[1] * y + n[1] * up, p[2] + S[2] * x + t[2] * y + n[2] * up], [nx / l, ny / l, nz / l], col, k, w, [u, v, hw], h, ao * (1 - root + root * v));
      }
      for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = o + i * (nu + 1) + j, b = a + nu + 1; if (f > 0) this.ix.push(a, b + 1, a + 1, a, b, b + 1); else this.ix.push(a, a + 1, b + 1, a, b + 1, b); }
    }
  }
}

/** Walks out from the axis point c along d until the body's surface; returns [point, normal]. */
export function surfaceAt(field, c, d, from = 0, max = 0.6, step = 0.006) {
  let r = from; while (r < max && field(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r) < 0) r += step;
  let a = Math.max(0, r - step), b = r; for (let i = 0; i < 7; i++) { const q = (a + b) / 2; if (field(c[0] + d[0] * q, c[1] + d[1] * q, c[2] + d[2] * q) < 0) a = q; else b = q; }
  const p = [c[0] + d[0] * b, c[1] + d[1] * b, c[2] + d[2] * b], e = 0.003, n = [0, 1, 2].map((i) => { const q = [0, 0, 0]; q[i] = e; return field(p[0] + q[0], p[1] + q[1], p[2] + q[2]) - field(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }), l = Math.hypot(...n) || 1;
  return [p, [n[0] / l, n[1] / l, n[2] / l]];
}

const NONE = [0, 0, 0];
/** One sculpted animal as compact arrays: colours as square roots in bytes, coordinates to a tenth of a millimetre. */
export function pack(it) {
  const { b } = it, nv = b.k.length, patch = lin(it.coat?.patch || '#ffffff'), dh = [0, it.coat?.amt || 0, it.coat?.frec || 0], i16 = (v, r) => Math.round(clamp(v / r, -1, 1) * 32767), rt = (v) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255), at = new Map(it.names.map((nm, i) => [nm, i]));
  const o = { nv, pos: new Float32Array(b.p), nrm: new Int8Array(nv * 4), col: new Uint8Array(nv * 4), hide: new Int16Array(nv * 4), pat: new Uint8Array(nv * 4), rest: new Int16Array(nv * 4), si: new Uint16Array(nv * 4), sw: new Uint8Array(nv * 4), own: new Uint8Array(nv), ix: new Uint32Array(b.ix), names: it.names, parents: it.parents, J: it.J };
  for (let v = 0; v < nv; v++) {
    const h = b.h[v] || (b.k[v] === 2 || b.k[v] === 3 ? NONE : dh); if (h === dh) o.own[v] = 1;
    o.hide[v * 4] = i16(b.k[v], 32); for (let e = 0; e < 3; e++) { o.hide[v * 4 + 1 + e] = i16(h[e], 32); o.nrm[v * 4 + e] = Math.round(clamp(b.n[v * 3 + e], -1, 1) * 127); o.col[v * 4 + e] = rt(b.c[v * 3 + e]); o.rest[v * 4 + e] = i16(b.r[v * 3 + e], 4); o.pat[v * 4 + e] = rt(patch[e]); }
    o.col[v * 4 + 3] = Math.round(clamp(b.ao[v], 0, 1) * 255); o.pat[v * 4 + 3] = Math.round(clamp(b.w[v], 0, 1) * 255);
    const w = b.b[v]; let left = 255; for (let j = Math.min(4, w.length) - 1; j >= 0; j--) { const x = j ? Math.min(left, Math.round(w[j][1] * 255)) : left; left -= x; o.si[v * 4 + j] = at.get(w[j][0]); o.sw[v * 4 + j] = x; }
  }
  return o;
}

/**
 * Animals -> one skinned mesh. list[lod][i] = { part: pack(..), seed }. A herd's geometry at a level of detail is put
 * together from the shared parts when it is first wanted (a few copies of arrays) and let go again when it is not, so
 * the graphics card only ever holds the level in use.
 */
export function assemble(list, material, name) {
  const bones = [], held = [null, null, null]; let first = 0;
  for (const [a, { part: q }] of list[0].entries()) { const at = new Map(q.names.map((nm, i) => [nm, first + i])); for (const nm of q.names) { const bone = new THREE.Bone(), p = q.parents[nm]; bone.name = `${nm}${a}`; bones.push(bone); bone.position.set(...q.J[nm]); if (p) { bone.position.sub(new THREE.Vector3(...q.J[p])); bones[at.get(p)].add(bone); } } first += q.names.length; }
  const build = (lod) => {
    const items = list[lod]; let nv = 0, ni = 0; for (const { part: q } of items) { nv += q.nv; ni += q.ix.length; }
    const big = { pos: new Float32Array(nv * 3), nrm: new Int8Array(nv * 4), col: new Uint8Array(nv * 4), hide: new Int16Array(nv * 4), pat: new Uint8Array(nv * 4), rest: new Int16Array(nv * 4), si: new Uint16Array(nv * 4), sw: new Uint8Array(nv * 4) }, ix = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, i = 0, base = 0;
    for (const { part: q, seed = 1 } of items) {
      big.pos.set(q.pos, v * 3); for (const k of ['nrm', 'col', 'hide', 'pat', 'rest', 'si', 'sw']) big[k].set(q[k], v * 4);
      const sd = Math.round((clamp(seed, -32, 32) / 32) * 32767); for (let e = 0; e < q.nv; e++) if (q.own[e]) big.hide[(v + e) * 4 + 1] = sd; if (base) for (let e = v * 4, z = (v + q.nv) * 4; e < z; e++) big.si[e] += base; for (let e = 0; e < q.ix.length; e++) ix[i++] = q.ix[e] + v; v += q.nv; base += q.names.length;
    }
    const g = new THREE.BufferGeometry(); g.name = `${name}-${lod}`; g.setAttribute('position', new THREE.BufferAttribute(big.pos, 3));
    for (const [nm, k, norm] of [['normal', 'nrm', true], ['aCol', 'col', true], ['aHide', 'hide', true], ['aPatch', 'pat', true], ['aRest', 'rest', true], ['skinIndex', 'si', false], ['skinWeight', 'sw', true]]) g.setAttribute(nm, new THREE.BufferAttribute(big[k], 4, norm)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
  };
  const geos = { length: list.length }; for (let l = 0; l < list.length; l++) Object.defineProperty(geos, l, { enumerable: true, get: () => (held[l] ??= build(l)) });
  const start = list.length - 1, mesh = new THREE.SkinnedMesh(geos[start], material); mesh.name = name;
  for (const b of bones) if (!b.parent) mesh.add(b);
  mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true; mesh.receiveShadow = true; Object.assign(mesh.userData, { skipDielectricSanitize: true, noSpeckCull: true, skipPlanarRefl: true });
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  return { mesh, bones, geos, free(keep) { for (let l = 0; l < held.length; l++) if (held[l] && l !== keep && held[l] !== mesh.geometry) { held[l].dispose(); held[l] = null; } }, freeAll() { for (let l = 0; l < held.length; l++) { held[l]?.dispose(); held[l] = null; } } };
}

/** The sculptures of a world, kept with its material so that every herd and flock draws on the same ones. */
export function shared(material, key, make) { const m = (material.userData.parts ??= new Map()); let q = m.get(key); if (!q) m.set(key, (q = pack(make()))); return q; }

/** A damped spring on one number: hump, dewlap, bell, garland, ears, train. */
export class Sway { constructor(f = 1.6, z = 0.22) { this.w = f * TAU; this.z = z; this.x = 0; this.v = 0; } step(to, dt) { const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((to - this.x) * this.w * this.w - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; } return this.x; } }
