// Dream Lake City — Gokul: a tiny signed-distance sculpting kit. Organic bodies (the cows) are built as a smooth union
// of ellipsoids and round cones and polygonised once at build time with naive surface nets, so muscles, joints and the
// hump flow into each other as one skin instead of reading as separate balls. Deterministic, allocation-light per
// sample (flat typed arrays), narrow-band: each grid point only evaluates the primitives whose bounds reach it.

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

export class Sculpt {
  constructor() { this.prims = []; }
  /** Ellipsoid centre c, radii r = [rx, ry, rz], blend k. */
  ellipsoid(c, r, k = 0.06, tag = 0) { this.prims.push({ t: 0, c, r, k, tag, lo: [c[0] - r[0], c[1] - r[1], c[2] - r[2]], hi: [c[0] + r[0], c[1] + r[1], c[2] + r[2]] }); return this; }
  /** Round cone from a (radius ra) to b (radius rb), blend k. */
  cone(a, b, ra, rb, k = 0.05, tag = 0) {
    const m = Math.max(ra, rb);
    this.prims.push({ t: 1, a, b, ra, rb, k, tag, lo: [Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.min(a[2], b[2]) - m], hi: [Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, Math.max(a[2], b[2]) + m] });
    return this;
  }
  /** A chain of round cones through points with radii. */
  chain(pts, radii, k = 0.05, tag = 0) { for (let i = 0; i < pts.length - 1; i++) this.cone(pts[i], pts[i + 1], radii[i], radii[i + 1], k, tag); return this; }

  _d(p, i) {
    const q = this.prims[i];
    if (q.t === 0) {
      const x = (p[0] - q.c[0]) / q.r[0], y = (p[1] - q.c[1]) / q.r[1], z = (p[2] - q.c[2]) / q.r[2];
      const k0 = Math.hypot(x, y, z);
      const k1 = Math.hypot(x / q.r[0], y / q.r[1], z / q.r[2]);
      return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(q.r[0], q.r[1], q.r[2]);
    }
    // round cone (capsule with linearly varying radius; good enough for limbs)
    const ax = q.b[0] - q.a[0], ay = q.b[1] - q.a[1], az = q.b[2] - q.a[2];
    const px = p[0] - q.a[0], py = p[1] - q.a[1], pz = p[2] - q.a[2];
    const L2 = ax * ax + ay * ay + az * az;
    const h = Math.min(1, Math.max(0, (px * ax + py * ay + pz * az) / L2));
    return Math.hypot(px - ax * h, py - ay * h, pz - az * h) - (q.ra + (q.rb - q.ra) * h);
  }
  /** Distance at p using only primitives `ids` (or all). Returns the blended distance; `near` gets the closest tag. */
  dist(p, ids = null, near = null) {
    let d = 1e9, best = 1e9;
    const n = ids ? ids.length : this.prims.length;
    for (let j = 0; j < n; j++) {
      const i = ids ? ids[j] : j;
      const di = this._d(p, i);
      d = d > 1e8 ? di : smin(d, di, this.prims[i].k);
      if (near && di < best) { best = di; near.tag = this.prims[i].tag; }
    }
    return d;
  }
  /**
   * Polygonise with naive surface nets at voxel size h. emit(p, n, tag) is called for each triangle corner (local space,
   * outward normal), three per triangle.
   */
  mesh(h, emit) {
    const P = this.prims;
    if (!P.length) return 0;
    const pad = 0.04;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const q of P) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q.lo[a] - pad); hi[a] = Math.max(hi[a], q.hi[a] + pad); }
    const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
    const F = new Float32Array(nx * ny * nz);
    const p = [0, 0, 0], ids = [];
    // per z-slab candidate lists keep the narrow band cheap
    for (let k = 0; k < nz; k++) {
      p[2] = lo[2] + k * h;
      const slab = [];
      for (let i = 0; i < P.length; i++) { const q = P[i]; if (p[2] >= q.lo[2] - q.k - h && p[2] <= q.hi[2] + q.k + h) slab.push(i); }
      for (let j = 0; j < ny; j++) {
        p[1] = lo[1] + j * h;
        const row = slab.filter((i) => p[1] >= P[i].lo[1] - P[i].k - h && p[1] <= P[i].hi[1] + P[i].k + h);
        for (let i = 0; i < nx; i++) {
          p[0] = lo[0] + i * h;
          ids.length = 0;
          for (const r of row) if (p[0] >= P[r].lo[0] - P[r].k - h && p[0] <= P[r].hi[0] + P[r].k + h) ids.push(r);
          F[i + nx * (j + ny * k)] = ids.length ? this.dist(p, ids) : h * 4;
        }
      }
    }
    const at = (i, j, k) => F[i + nx * (j + ny * k)];
    // one vertex per sign-changing cell: the mean of its edge crossings
    const vid = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
    const V = [];
    const E = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let sx = 0, sy = 0, sz = 0, c = 0;
      for (const e of E) {
        const a = at(i + e[0], j + e[1], k + e[2]), b = at(i + e[3], j + e[4], k + e[5]);
        if ((a < 0) !== (b < 0)) {
          const t = a / (a - b);
          sx += i + e[0] + (e[3] - e[0]) * t; sy += j + e[1] + (e[4] - e[1]) * t; sz += k + e[2] + (e[5] - e[2]) * t; c++;
        }
      }
      if (c) { vid[i + (nx - 1) * (j + (ny - 1) * k)] = V.length / 3; V.push(lo[0] + (sx / c) * h, lo[1] + (sy / c) * h, lo[2] + (sz / c) * h); }
    }
    // normals from the field gradient at each vertex (tetrahedral taps), tags from the nearest primitive
    const nv = V.length / 3, N = new Float32Array(nv * 3), T = new Int16Array(nv);
    const e = h * 0.5, q = [0, 0, 0], near = { tag: 0 };
    const taps = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]];
    for (let v = 0; v < nv; v++) {
      let gx = 0, gy = 0, gz = 0;
      for (const t of taps) { q[0] = V[v * 3] + t[0] * e; q[1] = V[v * 3 + 1] + t[1] * e; q[2] = V[v * 3 + 2] + t[2] * e; const d = this.dist(q); gx += t[0] * d; gy += t[1] * d; gz += t[2] * d; }
      const l = Math.hypot(gx, gy, gz) || 1;
      N[v * 3] = gx / l; N[v * 3 + 1] = gy / l; N[v * 3 + 2] = gz / l;
      q[0] = V[v * 3]; q[1] = V[v * 3 + 1]; q[2] = V[v * 3 + 2]; this.dist(q, null, near); T[v] = near.tag;
    }
    const cell = (i, j, k) => vid[i + (nx - 1) * (j + (ny - 1) * k)];
    const pv = (v) => [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]], nn = (v) => [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]];
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      const o = flip ? [a, d, c, b] : [a, b, c, d];
      for (const v of [o[0], o[1], o[2], o[0], o[2], o[3]]) emit(pv(v), nn(v), T[v]);
    };
    let tris = 0;
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s0 = at(i, j, k) < 0;
      // x edge (i,j,k)-(i+1,j,k): cells around it share j-1..j, k-1..k
      if (i < nx - 1 && s0 !== (at(i + 1, j, k) < 0)) { quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), !s0); tris += 2; }
      if (j < ny - 1 && s0 !== (at(i, j + 1, k) < 0)) { quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), !s0); tris += 2; }
      if (k < nz - 1 && s0 !== (at(i, j, k + 1) < 0)) { quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), !s0); tris += 2; }
    }
    return tris;
  }
}
