// Dream Lake City — Gokul geometry kit: plan-space (x east, y north, z up) builders that write straight into flat
// vertex-coloured buckets (scene space), plus a few organic shapes (lathe, swept tube, blob) for clay, timber and
// animals. Everything is deterministic (mulberry32 / hash noise) and allocation-light: one bucket per material.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** sRGB hex -> linear [r, g, b]. */
export function lin(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

// value noise (deterministic, cheap)
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
export const fbm = (x, y) => noise2(x, y) * 0.55 + noise2(x * 2.07, y * 2.11) * 0.3 + noise2(x * 4.3, y * 4.1) * 0.15;

/** A flat (non-indexed) bucket: positions / normals / uvs / colours in scene space. */
export class Bucket {
  constructor(name, { sway = false, anim = false } = {}) {
    this.name = name; this.pos = []; this.nor = []; this.uv = []; this.col = []; this.sw = sway ? [] : null; this.sway = 0; this.defUV = null;
    // anim: per-vertex rig data for vertex-shader idle motion: aAnim = (pivot xyz in scene space, part id), aAnim2 = (yaw, phase, flag, weight)
    this.an = anim ? [] : null; this.anim = [0, 0, 0, 0, 0, 0, 0, 0];
  }
  get count() { return this.pos.length / 3; }
  v(p, n, c, u, w) {
    if (u === undefined) { const d = this.defUV; u = d ? d[0] : 0; w = d ? d[1] : 0; }
    this.pos.push(p[0], p[2], -p[1]); this.nor.push(n[0], n[2], -n[1]); this.uv.push(u, w); this.col.push(c[0], c[1], c[2]);
    if (this.sw) this.sw.push(this.sway);
    if (this.an) { const q = this.anim; this.an.push(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]); }
  }
  /** Set the rig data for the vertices that follow: part id (0 = static), pivot (plan), yaw (plan), phase, flag. */
  rig(part, pivot = null, yaw = 0, phase = 0, flag = 0, weight = 1) {
    const q = this.anim;
    if (pivot) { q[0] = pivot[0]; q[1] = pivot[2]; q[2] = -pivot[1]; }
    q[3] = part; q[4] = yaw; q[5] = phase; q[6] = flag; q[7] = weight;
  }
  /** Triangle with a flat normal (wound so it faces `hint` when given). */
  tri(a, b, c, col, hint = null, uvs = null) {
    let n = fnorm(a, b, c);
    let t = uvs || (this.defUV ? [this.defUV, this.defUV, this.defUV] : ZUV3);
    if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { [b, c] = [c, b]; n = [-n[0], -n[1], -n[2]]; t = [t[0], t[2], t[1]]; }
    const ca = col.length === 3 && typeof col[0] === 'number' ? [col, col, col] : col;
    this.v(a, n, ca[0], t[0][0], t[0][1]); this.v(b, n, ca[1], t[1][0], t[1][1]); this.v(c, n, ca[2], t[2][0], t[2][1]);
  }
  /** Quad a-b-c-d (flat normal); col may be one colour or four. */
  quad(a, b, c, d, col, hint = null, uvs = null) {
    let n = fnorm(a, b, c);
    if (n[0] === 0 && n[1] === 0 && n[2] === 1 && Math.abs(a[2] - c[2]) > 1e-6) n = fnorm(a, c, d);
    let t = uvs || (this.defUV ? [this.defUV, this.defUV, this.defUV, this.defUV] : ZUV4);
    let cs = col.length === 3 && typeof col[0] === 'number' ? [col, col, col, col] : col;
    if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { [b, d] = [d, b]; n = [-n[0], -n[1], -n[2]]; t = [t[0], t[3], t[2], t[1]]; cs = [cs[0], cs[3], cs[2], cs[1]]; }
    this.v(a, n, cs[0], t[0][0], t[0][1]); this.v(b, n, cs[1], t[1][0], t[1][1]); this.v(c, n, cs[2], t[2][0], t[2][1]);
    this.v(a, n, cs[0], t[0][0], t[0][1]); this.v(c, n, cs[2], t[2][0], t[2][1]); this.v(d, n, cs[3], t[3][0], t[3][1]);
  }
  /** Quad with per-vertex normals (smooth shading). */
  quadN(a, b, c, d, na, nb, nc, nd, col, uvs = null) {
    if (!uvs) uvs = this.defUV ? [this.defUV, this.defUV, this.defUV, this.defUV] : ZUV4;
    const cs = col.length === 3 && typeof col[0] === 'number' ? [col, col, col, col] : col;
    this.v(a, na, cs[0], uvs[0][0], uvs[0][1]); this.v(b, nb, cs[1], uvs[1][0], uvs[1][1]); this.v(c, nc, cs[2], uvs[2][0], uvs[2][1]);
    this.v(a, na, cs[0], uvs[0][0], uvs[0][1]); this.v(c, nc, cs[2], uvs[2][0], uvs[2][1]); this.v(d, nd, cs[3], uvs[3][0], uvs[3][1]);
  }
  /** Oriented box: centre c (plan), half sizes h = [hu, hv, hw], yaw about z, optional pitch tilt about local u. */
  box(c, h, yaw, col, { tilt = 0, roll = 0, top = null, bottom = true, shade = 0.78, uvScale = 0, uvs = null } = {}) {
    const P = (u, v, w) => xf(c, yaw, tilt, roll, u, v, w);
    const [hu, hv, hw] = h;
    const p = [P(-hu, -hv, -hw), P(hu, -hv, -hw), P(hu, hv, -hw), P(-hu, hv, -hw), P(-hu, -hv, hw), P(hu, -hv, hw), P(hu, hv, hw), P(-hu, hv, hw)];
    const ct = top || col, cs = mulc(col, shade), cb = mulc(col, shade * 0.8);
    const uvf = (a, b) => (uvs ? uvs : uvScale ? [[0, 0], [a * uvScale, 0], [a * uvScale, b * uvScale], [0, b * uvScale]] : null);
    this.quad(p[4], p[5], p[6], p[7], ct, null, uvf(2 * hu, 2 * hv));
    this.quad(p[0], p[1], p[5], p[4], [cs, cs, col, col], null, uvf(2 * hu, 2 * hw));
    this.quad(p[1], p[2], p[6], p[5], [cs, cs, col, col], null, uvf(2 * hv, 2 * hw));
    this.quad(p[2], p[3], p[7], p[6], [cs, cs, col, col], null, uvf(2 * hu, 2 * hw));
    this.quad(p[3], p[0], p[4], p[7], [cs, cs, col, col], null, uvf(2 * hv, 2 * hw));
    if (bottom) this.quad(p[3], p[2], p[1], p[0], cb);
  }
  /** Axis-aligned-in-frame box from min/max corners in a frame F (Frame). */
  fbox(F, u0, v0, w0, u1, v1, w1, col, opts) {
    if (u1 - u0 < 1e-5 || v1 - v0 < 1e-5 || w1 - w0 < 1e-5) return;
    this.box(F.p((u0 + u1) / 2, (v0 + v1) / 2, (w0 + w1) / 2), [(u1 - u0) / 2, (v1 - v0) / 2, (w1 - w0) / 2], F.yaw, col, opts);
  }
  /** Beam between two plan points with a square-ish (sides) cross-section of radius r. */
  beam(p0, p1, r, col, sides = 6, r1 = r, capped = false) {
    const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const L = Math.hypot(d[0], d[1], d[2]);
    if (L < 1e-5) return;
    const t = [d[0] / L, d[1] / L, d[2] / L];
    const [a, b] = perp(t);
    const rot = sides === 4 ? Math.PI / 4 : 0;
    for (let i = 0; i < sides; i++) {
      const a0 = rot + (i / sides) * TAU, a1 = rot + ((i + 1) / sides) * TAU;
      const o = (ang, rr) => [Math.cos(ang) * a[0] * rr + Math.sin(ang) * b[0] * rr, Math.cos(ang) * a[1] * rr + Math.sin(ang) * b[1] * rr, Math.cos(ang) * a[2] * rr + Math.sin(ang) * b[2] * rr];
      const o00 = o(a0, r), o01 = o(a1, r), o10 = o(a0, r1), o11 = o(a1, r1);
      const q0 = add(p0, o00), q1 = add(p0, o01), q2 = add(p1, o11), q3 = add(p1, o10);
      if (sides >= 8) {
        const n0 = o(a0, 1), n1 = o(a1, 1);
        this.quadN(q0, q1, q2, q3, n0, n1, n1, n0, col);
      } else this.quad(q0, q1, q2, q3, col);
    }
    if (capped) {
      for (let i = 0; i < sides; i++) {
        const a0 = rot + (i / sides) * TAU, a1 = rot + ((i + 1) / sides) * TAU;
        const o = (ang, rr) => [Math.cos(ang) * a[0] * rr + Math.sin(ang) * b[0] * rr, Math.cos(ang) * a[1] * rr + Math.sin(ang) * b[1] * rr, Math.cos(ang) * a[2] * rr + Math.sin(ang) * b[2] * rr];
        this.tri(p1, add(p1, o(a0, r1)), add(p1, o(a1, r1)), col, t);
        this.tri(p0, add(p0, o(a1, r)), add(p0, o(a0, r)), col, [-t[0], -t[1], -t[2]]);
      }
    }
  }
  /**
   * Surface of revolution about a vertical axis at (x, y, z): profile [[r, h], ...] from bottom to top, smooth normals.
   * colFn(t, ang) or a colour. `squash` scales y radius (oval pots), `open` leaves the top unclosed.
   */
  lathe(x, y, z, profile, segs, col, { squash = 1, yaw = 0, capBottom = true } = {}) {
    const n = profile.length;
    const cf = typeof col === 'function' ? col : () => col;
    // profile normals from neighbours
    const nr = [], nz = [];
    for (let i = 0; i < n; i++) {
      const a = profile[Math.max(0, i - 1)], b = profile[Math.min(n - 1, i + 1)];
      const dr = b[0] - a[0], dh = b[1] - a[1];
      const l = Math.hypot(dr, dh) || 1;
      nr.push(dh / l); nz.push(-dr / l);
    }
    for (let i = 0; i < n - 1; i++) {
      const [r0, h0] = profile[i], [r1, h1] = profile[i + 1];
      for (let j = 0; j < segs; j++) {
        const a0 = yaw + (j / segs) * TAU, a1 = yaw + ((j + 1) / segs) * TAU;
        const c0 = Math.cos(a0), s0 = Math.sin(a0) * squash, c1 = Math.cos(a1), s1 = Math.sin(a1) * squash;
        const P = (r, h, c, s) => [x + r * c, y + r * s, z + h];
        const N = (k, c, s) => { const l = Math.hypot(nr[k] * c, nr[k] * s, nz[k]) || 1; return [nr[k] * c / l, nr[k] * s / l, nz[k] / l]; };
        const t0 = i / (n - 1), t1 = (i + 1) / (n - 1);
        this.quadN(P(r0, h0, c0, s0), P(r0, h0, c1, s1), P(r1, h1, c1, s1), P(r1, h1, c0, s0), N(i, c0, s0), N(i, c1, s1), N(i + 1, c1, s1), N(i + 1, c0, s0),
          [cf(t0, a0), cf(t0, a1), cf(t1, a1), cf(t1, a0)]);
      }
    }
    if (capBottom && profile[0][0] > 1e-4) {
      const [r0, h0] = profile[0];
      for (let j = 0; j < segs; j++) {
        const a0 = yaw + (j / segs) * TAU, a1 = yaw + ((j + 1) / segs) * TAU;
        this.tri([x, y, z + h0], [x + r0 * Math.cos(a1), y + r0 * Math.sin(a1) * squash, z + h0], [x + r0 * Math.cos(a0), y + r0 * Math.sin(a0) * squash, z + h0], mulc(cf(0, a0), 0.6), [0, 0, -1]);
      }
    }
  }
  /**
   * Swept tube through plan points (Catmull-Rom when > 2 points), radius r(t) number | fn -> [ra, rb] (ra across the
   * `up` hint, rb along it), smooth normals; closed with round-ish caps when caps.
   */
  tube(points, radius, { seg = 8, rings = 8, col = [0.5, 0.5, 0.5], up = [0, 0, 1], caps = true, shape = null } = {}) {
    const pts = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5) : null;
    const at = (t, out) => (curve ? curve.getPoint(t, out) : out.copy(pts[0]).lerp(pts[1], t));
    const tan = (t, out) => (curve ? curve.getTangent(t, out) : out.copy(pts[1]).sub(pts[0]).normalize());
    const rf = typeof radius === 'function' ? radius : () => radius;
    const cf = typeof col === 'function' ? col : () => col;
    const rows = [];
    const C = new THREE.Vector3(), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), U = new THREE.Vector3(up[0], up[1], up[2]);
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      at(t, C); tan(t, T);
      A.copy(U).addScaledVector(T, -U.dot(T));
      if (A.lengthSq() < 1e-6) A.set(1, 0, 0).addScaledVector(T, -T.x);
      A.normalize(); B.crossVectors(T, A);
      let r = rf(t); if (!Array.isArray(r)) r = [r, r];
      const row = [];
      for (let j = 0; j < seg; j++) {
        const ph = (j / seg) * TAU, k = shape ? shape(t, ph) : 1;
        const ca = Math.cos(ph), sa = Math.sin(ph);
        const p = [C.x + (B.x * ca * r[0] + A.x * sa * r[1]) * k, C.y + (B.y * ca * r[0] + A.y * sa * r[1]) * k, C.z + (B.z * ca * r[0] + A.z * sa * r[1]) * k];
        const nn = [B.x * ca / r[0] + A.x * sa / r[1], B.y * ca / r[0] + A.y * sa / r[1], B.z * ca / r[0] + A.z * sa / r[1]];
        const l = Math.hypot(nn[0], nn[1], nn[2]) || 1;
        row.push({ p, n: [nn[0] / l, nn[1] / l, nn[2] / l], c: cf(t, ph, p) });
      }
      rows.push({ row, c: [C.x, C.y, C.z], t: [T.x, T.y, T.z] });
    }
    for (let i = 0; i < rings; i++) {
      const r0 = rows[i].row, r1 = rows[i + 1].row;
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        this.quadN(r0[j].p, r0[j1].p, r1[j1].p, r1[j].p, r0[j].n, r0[j1].n, r1[j1].n, r1[j].n, [r0[j].c, r0[j1].c, r1[j1].c, r1[j].c]);
      }
    }
    if (caps) {
      for (const [ri, sgn] of [[0, -1], [rings, 1]]) {
        const R = rows[ri], tip = [R.c[0] + R.t[0] * sgn * 0.001, R.c[1] + R.t[1] * sgn * 0.001, R.c[2] + R.t[2] * sgn * 0.001];
        const nt = [R.t[0] * sgn, R.t[1] * sgn, R.t[2] * sgn];
        for (let j = 0; j < seg; j++) {
          const j1 = (j + 1) % seg;
          this.tri(tip, R.row[j].p, R.row[j1].p, R.row[j].c, nt);
        }
      }
    }
  }
  /** Ellipsoid blob (smooth) at c with radii r = [rx, ry, rz], yaw; colFn(nx, ny, nz) or colour. */
  blob(c, r, col, { seg = 10, ring = 7, yaw = 0, bump = null } = {}) {
    const cf = typeof col === 'function' ? col : () => col;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const P = (th, ph) => {
      const x = Math.sin(th) * Math.cos(ph), y = Math.sin(th) * Math.sin(ph), z = Math.cos(th);
      const k = bump ? bump(x, y, z) : 1;
      const lx = x * r[0] * k, ly = y * r[1] * k, lz = z * r[2] * k;
      const nx0 = x / r[0], ny0 = y / r[1], nz0 = z / r[2], nl = Math.hypot(nx0, ny0, nz0) || 1;
      return { p: [c[0] + lx * cy - ly * sy, c[1] + lx * sy + ly * cy, c[2] + lz], n: [(nx0 * cy - ny0 * sy) / nl, (nx0 * sy + ny0 * cy) / nl, nz0 / nl], c: cf(x, y, z) };
    };
    for (let i = 0; i < ring; i++) {
      const t0 = (i / ring) * Math.PI, t1 = ((i + 1) / ring) * Math.PI;
      for (let j = 0; j < seg; j++) {
        const p0 = (j / seg) * TAU, p1 = ((j + 1) / seg) * TAU;
        const a = P(t0, p0), b = P(t0, p1), cc = P(t1, p1), d = P(t1, p0);
        this.quadN(a.p, d.p, cc.p, b.p, a.n, d.n, cc.n, b.n, [a.c, d.c, cc.c, b.c]);
      }
    }
  }
  /** Cylinder (faceted or smooth) between z0 and z1. */
  cyl(x, y, z0, z1, r0, r1, segs, col, { top = true, bottom = false, smooth = segs >= 10, squash = 1, yaw = 0 } = {}) {
    const prof = [[r0, 0], [r1, z1 - z0]];
    if (smooth) this.lathe(x, y, z0, prof, segs, col, { squash, yaw, capBottom: bottom });
    else {
      for (let j = 0; j < segs; j++) {
        const a0 = yaw + (j / segs) * TAU, a1 = yaw + ((j + 1) / segs) * TAU;
        this.quad([x + r0 * Math.cos(a0), y + r0 * Math.sin(a0) * squash, z0], [x + r0 * Math.cos(a1), y + r0 * Math.sin(a1) * squash, z0],
          [x + r1 * Math.cos(a1), y + r1 * Math.sin(a1) * squash, z1], [x + r1 * Math.cos(a0), y + r1 * Math.sin(a0) * squash, z1], col);
      }
    }
    if (top && r1 > 1e-4) {
      for (let j = 0; j < segs; j++) {
        const a0 = yaw + (j / segs) * TAU, a1 = yaw + ((j + 1) / segs) * TAU;
        this.tri([x, y, z1], [x + r1 * Math.cos(a0), y + r1 * Math.sin(a0) * squash, z1], [x + r1 * Math.cos(a1), y + r1 * Math.sin(a1) * squash, z1], col, [0, 0, 1]);
      }
    }
  }
  /** Append another bucket. */
  append(b) {
    for (const k of ['pos', 'nor', 'uv', 'col']) { const s = b[k], d = this[k]; for (let i = 0; i < s.length; i++) d.push(s[i]); }
    if (this.sw) for (let i = 0; i < b.count; i++) this.sw.push(b.sw ? b.sw[i] : 0);
    if (this.an) for (let i = 0; i < b.count; i++) for (let k = 0; k < 8; k++) this.an.push(b.an ? b.an[i * 8 + k] : 0);
  }
  build({ uv = true } = {}) {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.sw) g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sw, 1));
    if (this.an) {
      const n = this.an.length / 8, a = new Float32Array(n * 4), b = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { a[i * 4 + k] = this.an[i * 8 + k]; b[i * 4 + k] = this.an[i * 8 + 4 + k]; }
      g.setAttribute('aAnim', new THREE.BufferAttribute(a, 4));
      g.setAttribute('aAnim2', new THREE.BufferAttribute(b, 4));
    }
    g.computeBoundingSphere();
    return g;
  }
}

const ZUV3 = [[0, 0], [1, 0], [0, 1]];
const ZUV4 = [[0, 0], [1, 0], [1, 1], [0, 1]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export function fnorm(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz);
  return l < 1e-10 ? [0, 0, 1] : [nx / l, ny / l, nz / l];
}
export function perp(t) {
  const up = Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let a = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]];
  const l = Math.hypot(a[0], a[1], a[2]) || 1; a = [a[0] / l, a[1] / l, a[2] / l];
  const b = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]];
  return [a, b];
}
/** Local (u, v, w) about centre c with yaw (about z), then tilt (about local u) and roll (about local v). */
export function xf(c, yaw, tilt, roll, u, v, w) {
  let v1 = v, w1 = w;
  if (tilt) { const ct = Math.cos(tilt), st = Math.sin(tilt); v1 = v * ct - w * st; w1 = v * st + w * ct; }
  let u1 = u;
  if (roll) { const cr = Math.cos(roll), sr = Math.sin(roll); const uu = u1 * cr + w1 * sr; w1 = -u1 * sr + w1 * cr; u1 = uu; }
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  return [c[0] + u1 * cy - v1 * sy, c[1] + u1 * sy + v1 * cy, c[2] + w1];
}

/** A local frame: origin (x, y, z), yaw. p(u, v, w) -> plan point; d(u, v) -> plan direction. */
export class Frame {
  constructor(x, y, z = 0, yaw = 0) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  p(u, v, w = 0) { return [this.x + u * this.c - v * this.s, this.y + u * this.s + v * this.c, this.z + w]; }
  d(u, v, w = 0) { return [u * this.c - v * this.s, u * this.s + v * this.c, w]; }
  sub(u, v, w = 0, yaw = 0) { const q = this.p(u, v, w); return new Frame(q[0], q[1], q[2], this.yaw + yaw); }
}

/** Collision soup: flat triangle lists in scene space. */
export class Soup {
  constructor() { this.a = []; }
  tri(a, b, c) { for (const p of [a, b, c]) this.a.push(p[0], p[2], -p[1]); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Horizontal rectangle in a frame at height w. */
  rect(F, u0, v0, u1, v1, w) { this.quad(F.p(u0, v0, w), F.p(u1, v0, w), F.p(u1, v1, w), F.p(u0, v1, w)); }
  /** Solid oriented box (all six faces). */
  box(F, u0, v0, w0, u1, v1, w1) {
    const P = [F.p(u0, v0, w0), F.p(u1, v0, w0), F.p(u1, v1, w0), F.p(u0, v1, w0), F.p(u0, v0, w1), F.p(u1, v0, w1), F.p(u1, v1, w1), F.p(u0, v1, w1)];
    const f = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]];
    for (const [a, b, c, d] of f) this.quad(P[a], P[b], P[c], P[d]);
  }
  /** Vertical cylinder obstacle (n-gon). */
  cyl(x, y, z0, z1, r, n = 8) {
    for (let j = 0; j < n; j++) {
      const a0 = (j / n) * TAU, a1 = ((j + 1) / n) * TAU;
      const p = (a, z) => [x + r * Math.cos(a), y + r * Math.sin(a), z];
      this.quad(p(a0, z0), p(a1, z0), p(a1, z1), p(a0, z1));
      this.tri([x, y, z1], p(a0, z1), p(a1, z1));
    }
  }
  build() {
    if (!this.a.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.a, 3));
    return g;
  }
}
