// Dream Lake City — story mode sculpting kit.
// A tiny procedural "clay" toolkit for the story characters: swept tubes with rounded caps, ellipsoids, rings and
// thin cloth lenses are appended to one welded, vertex-coloured, skin-weighted buffer (smooth normals are computed
// once at the end), so a whole character is a single SkinnedMesh / single draw call. The rig helper keeps a
// root-space forward-kinematics cache so two-bone IK and "set this bone's root-space orientation" stay allocation-free.
import * as THREE from 'three';

const _col = new THREE.Color();
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _q0 = new THREE.Quaternion();
const _m0 = new THREE.Matrix4();
const _b0 = new THREE.Vector3();
const _b1 = new THREE.Vector3();
const _qs = new THREE.Quaternion();
const _qi = new THREE.Quaternion();

/** Per-vertex surface ids read by the story figure shader (story-figures.js createFigureMaterial). */
export const MAT = { skin: 0, cloth: 1, silk: 2, gold: 3, hair: 4, eye: 5, glow: 6, feather: 7, velvet: 8, gem: 9, lip: 10 };

/** sRGB hex -> linear [r, g, b]. */
export function rgb(hex) {
  _col.set(hex);
  return [_col.r, _col.g, _col.b];
}
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

function fnOf(v, fallback) {
  if (typeof v === 'function') return v;
  if (v === undefined || v === null) return () => fallback;
  return () => v;
}

export class Sculpt {
  constructor() {
    this.p = [];
    this.c = [];
    this.si = [];
    this.sw = [];
    this.fin = [];
    this.ix = [];
    this.mat = 0; // current surface id (see MAT) written per vertex
  }

  // legacy alias: finish 1 = polished gold, 0 = matte
  set finish(v) { this.mat = v ? MAT.gold : MAT.cloth; }

  get vcount() { return this.p.length / 3; }
  get tris() { return this.ix.length / 3; }
  mark() { return [this.vcount, this.ix.length]; }

  vert(x, y, z, col, skin) {
    const i = this.p.length / 3;
    this.p.push(x, y, z);
    this.c.push(col[0], col[1], col[2]);
    if (typeof skin === 'number') { this.si.push(skin, 0, 0, 0); this.sw.push(1, 0, 0, 0); }
    else {
      const w0 = skin[1], w1 = skin.length > 2 ? skin[3] : 0;
      const s = w0 + w1 || 1;
      this.si.push(skin[0], skin.length > 2 ? skin[2] : 0, 0, 0);
      this.sw.push(w0 / s, w1 / s, 0, 0);
    }
    this.fin.push(this.mat);
    return i;
  }

  /**
   * Swept tube. path: control points [[x, y, z], …] (Catmull-Rom); radius: per-control number | [rx, rz] or fn(t);
   * `up` orients the cross-section (rz lies along it, rx across); shape(t, phi) scales the radius (folds, muscles);
   * color(t, phi, p) / skin(t, p) may be constants. Round caps close both ends unless capA / capB are 0.
   */
  tube({ path, radius, seg = 12, rings = 10, capA = 1, capB = 1, color, skin = 0, shape = null, up = [0, 0, 1], straight = false, closed = false }) {
    if (closed) { capA = 0; capB = 0; straight = false; }
    const pts = path.map((q) => new THREE.Vector3(q[0], q[1], q[2]));
    const curve = pts.length > 2 && !straight ? new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.5) : null;
    let radFn = radius;
    if (typeof radius !== 'function') {
      const arr = (Array.isArray(radius) ? radius : path.map(() => radius)).map((r) => (Array.isArray(r) ? r : [r, r]));
      const rc = arr.length > 2 && !straight ? new THREE.CatmullRomCurve3(arr.map((r) => new THREE.Vector3(r[0], r[1], 0)), closed, 'catmullrom', 0.5) : null;
      radFn = (t) => {
        if (rc) { const q = rc.getPoint(t, _v4); return [Math.max(1e-4, q.x), Math.max(1e-4, q.y)]; }
        const f = t * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f)), k = f - i;
        return [lerp(arr[i][0], arr[i + 1][0], k), lerp(arr[i][1], arr[i + 1][1], k)];
      };
    }
    const colFn = fnOf(color, [0.5, 0.5, 0.5]);
    const skinFn = fnOf(skin, 0);
    const upFn = typeof up === 'function' ? up : () => up;
    const pointAt = (t, out) => {
      if (curve) return curve.getPoint(t, out);
      const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f));
      return out.copy(pts[i]).lerp(pts[i + 1], f - i);
    };
    const tanAt = (t, out) => {
      if (curve) return curve.getTangent(t, out);
      const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f));
      return out.copy(pts[i + 1]).sub(pts[i]).normalize();
    };
    // ring list: [t, along-tangent offset factor, radius factor]
    const list = [];
    const K = 2;
    if (capA) for (let k = K; k >= 1; k--) { const a = (k / (K + 1)) * Math.PI * 0.5; list.push([0, -Math.sin(a) * capA, Math.cos(a)]); }
    for (let i = 0; i <= rings - (closed ? 1 : 0); i++) list.push([i / rings, 0, 1]);
    if (capB) for (let k = 1; k <= K; k++) { const a = (k / (K + 1)) * Math.PI * 0.5; list.push([1, Math.sin(a) * capB, Math.cos(a)]); }
    const base = this.vcount;
    const c = _v0, T = _v1, A = _v2, B = _v3;
    const prevA = new THREE.Vector3();
    let firstCenter = null, lastCenter = null, firstT = null, lastT = null;
    for (let li = 0; li < list.length; li++) {
      const [t, off, rf] = list[li];
      pointAt(t, c); tanAt(t, T);
      const u = upFn(t, c);
      A.set(u[0], u[1], u[2]);
      A.addScaledVector(T, -A.dot(T));
      if (A.lengthSq() < 1e-6) { if (prevA.lengthSq() > 0.5) A.copy(prevA); else A.set(T.z, T.x, T.y).addScaledVector(T, -(T.z * T.x + T.x * T.y + T.y * T.z)).normalize(); } else A.normalize();
      prevA.copy(A);
      B.crossVectors(T, A);
      const [rx, rz] = radFn(t);
      c.addScaledVector(T, off * Math.min(rx, rz));
      if (li === 0) { firstCenter = c.clone(); firstT = T.clone(); }
      if (li === list.length - 1) { lastCenter = c.clone(); lastT = T.clone(); }
      for (let j = 0; j < seg; j++) {
        const phi = (j / seg) * Math.PI * 2;
        const k = (shape ? shape(t, phi) : 1) * rf;
        const cx = Math.cos(phi) * rx * k, cz = Math.sin(phi) * rz * k;
        const x = c.x + B.x * cx + A.x * cz, y = c.y + B.y * cx + A.y * cz, z = c.z + B.z * cx + A.z * cz;
        this.vert(x, y, z, colFn(t, phi, [x, y, z]), skinFn(t, [x, y, z]));
      }
    }
    for (let li = 0; li < list.length - (closed ? 0 : 1); li++) {
      const ln = (li + 1) % list.length;
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const a = base + li * seg + j, b = base + li * seg + j1, cc = base + ln * seg + j, d = base + ln * seg + j1;
        this.ix.push(a, cc, d, a, d, b);
      }
    }
    if (closed) return base;
    const closeEnd = (li, center, tan, sign, hasCap, t) => {
      const [rx, rz] = radFn(t);
      const tip = hasCap ? Math.min(rx, rz) * 0.07 * sign : 0;
      const x = center.x + tan.x * tip, y = center.y + tan.y * tip, z = center.z + tan.z * tip;
      const pole = this.vert(x, y, z, colFn(t, 0, [x, y, z]), skinFn(t, [x, y, z]));
      for (let j = 0; j < seg; j++) {
        const a = base + li * seg + j, b = base + li * seg + ((j + 1) % seg);
        if (sign < 0) this.ix.push(pole, a, b); else this.ix.push(pole, b, a);
      }
    };
    closeEnd(0, firstCenter, firstT, -1, capA, 0);
    closeEnd(list.length - 1, lastCenter, lastT, 1, capB, 1);
    return base;
  }

  /** Ellipsoid (welded UV sphere). r: number | [rx, ry, rz]; rot: Euler triple [x, y, z] (XYZ); shape(dir) scales. */
  ball({ c, r, rot = null, seg = 10, rings = 7, color, skin = 0, shape = null }) {
    const R = Array.isArray(r) ? r : [r, r, r];
    const colFn = fnOf(color, [0.5, 0.5, 0.5]);
    const skinFn = fnOf(skin, 0);
    if (rot) _q0.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ')); else _q0.identity();
    const base = this.vcount;
    const put = (dx, dy, dz) => {
      const k = shape ? shape(dx, dy, dz) : 1;
      _v0.set(dx * R[0] * k, dy * R[1] * k, dz * R[2] * k).applyQuaternion(_q0);
      const x = c[0] + _v0.x, y = c[1] + _v0.y, z = c[2] + _v0.z;
      return this.vert(x, y, z, colFn(dx, dy, dz, [x, y, z]), skinFn([x, y, z], dx, dy, dz));
    };
    const top = put(0, 1, 0);
    for (let i = 1; i < rings; i++) {
      const th = (i / rings) * Math.PI;
      for (let j = 0; j < seg; j++) {
        const ph = (j / seg) * Math.PI * 2;
        put(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
      }
    }
    const bot = put(0, -1, 0);
    const ring = (i) => base + 1 + (i - 1) * seg;
    for (let j = 0; j < seg; j++) {
      const j1 = (j + 1) % seg;
      this.ix.push(top, ring(1) + j1, ring(1) + j);
      for (let i = 1; i < rings - 1; i++) {
        const a = ring(i) + j, b = ring(i) + j1, cc = ring(i + 1) + j, d = ring(i + 1) + j1;
        this.ix.push(a, b, d, a, d, cc);
      }
      this.ix.push(bot, ring(rings - 1) + j, ring(rings - 1) + j1);
    }
    return base;
  }

  /** Ring / bangle: elliptical torus around `axis` at c; R: number | [Ra, Rb] (Ra along `ref`). */
  torus({ c, axis = [0, 1, 0], ref = [1, 0, 0], R, r, seg = 18, tube = 6, color, skin = 0, flat = 1 }) {
    const RR = Array.isArray(R) ? R : [R, R];
    const colFn = fnOf(color, [0.5, 0.5, 0.5]);
    const skinFn = fnOf(skin, 0);
    const N = new THREE.Vector3(axis[0], axis[1], axis[2]).normalize();
    const U = new THREE.Vector3(ref[0], ref[1], ref[2]);
    U.addScaledVector(N, -U.dot(N)).normalize();
    const V = new THREE.Vector3().crossVectors(N, U);
    const base = this.vcount;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const rr = r;
      // outward direction in the ring plane (ellipse normal approximation is fine for near-circular bangles)
      const ox = U.x * ca * RR[1] + V.x * sa * RR[0], oy = U.y * ca * RR[1] + V.y * sa * RR[0], oz = U.z * ca * RR[1] + V.z * sa * RR[0];
      const ol = Math.hypot(ox, oy, oz) || 1;
      for (let j = 0; j < tube; j++) {
        const b = (j / tube) * Math.PI * 2;
        const cb = Math.cos(b) * rr, sb = Math.sin(b) * rr * flat;
        const x = c[0] + U.x * ca * RR[0] + V.x * sa * RR[1] + (ox / ol) * cb + N.x * sb;
        const y = c[1] + U.y * ca * RR[0] + V.y * sa * RR[1] + (oy / ol) * cb + N.y * sb;
        const z = c[2] + U.z * ca * RR[0] + V.z * sa * RR[1] + (oz / ol) * cb + N.z * sb;
        this.vert(x, y, z, colFn(a, b, [x, y, z]), skinFn([x, y, z]));
      }
    }
    for (let i = 0; i < seg; i++) {
      const i1 = (i + 1) % seg;
      for (let j = 0; j < tube; j++) {
        const j1 = (j + 1) % tube;
        const a = base + i * tube + j, b = base + i * tube + j1, cc = base + i1 * tube + j, d = base + i1 * tube + j1;
        this.ix.push(a, cc, d, a, d, b);
      }
    }
    return base;
  }

  /** Flip triangle winding from an index mark (after building something inside-out). */
  flipFrom(mark) {
    for (let i = mark[1]; i < this.ix.length; i += 3) { const t = this.ix[i + 1]; this.ix[i + 1] = this.ix[i + 2]; this.ix[i + 2] = t; }
  }

  /** Rigid transform of everything appended since `mark` (used to pose props / pre-posed parts). */
  transformFrom(mark, matrix) {
    for (let i = mark[0] * 3; i < this.p.length; i += 3) {
      _v0.set(this.p[i], this.p[i + 1], this.p[i + 2]).applyMatrix4(matrix);
      this.p[i] = _v0.x; this.p[i + 1] = _v0.y; this.p[i + 2] = _v0.z;
    }
    if (matrix.determinant() < 0) this.flipFrom(mark);
  }

  /** Re-skin everything since `mark` with fn(x, y, z, oldIndex0) -> bone | [b0, w0, b1, w1]. */
  reskinFrom(mark, fn) {
    for (let v = mark[0]; v < this.vcount; v++) {
      const s = fn(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2], this.si[v * 4]);
      if (typeof s === 'number') { this.si[v * 4] = s; this.si[v * 4 + 1] = 0; this.sw[v * 4] = 1; this.sw[v * 4 + 1] = 0; }
      else {
        const w0 = s[1], w1 = s[3] || 0, k = w0 + w1 || 1;
        this.si[v * 4] = s[0]; this.si[v * 4 + 1] = s[2] || 0; this.sw[v * 4] = w0 / k; this.sw[v * 4 + 1] = w1 / k;
      }
    }
  }

  /** Mirror everything since `mark` across x = 0 (bones remapped through boneMap: index -> index). */
  mirrorFrom(mark, boneMap = null) {
    const v0 = mark[0], v1 = this.vcount, i0 = mark[1], i1 = this.ix.length;
    const off = v1 - v0;
    for (let v = v0; v < v1; v++) {
      this.p.push(-this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]);
      this.c.push(this.c[v * 3], this.c[v * 3 + 1], this.c[v * 3 + 2]);
      for (let k = 0; k < 4; k++) {
        const b = this.si[v * 4 + k];
        this.si.push(boneMap && boneMap[b] !== undefined ? boneMap[b] : b);
        this.sw.push(this.sw[v * 4 + k]);
      }
      this.fin.push(this.fin[v]);
    }
    for (let i = i0; i < i1; i += 3) this.ix.push(this.ix[i] + off, this.ix[i + 2] + off, this.ix[i + 1] + off);
  }

  /** Multiply the colour of everything since `mark` by fn(x, y, z) -> scalar | [r, g, b] (baked painterly shading). */
  tintFrom(mark, fn) {
    for (let v = mark[0]; v < this.vcount; v++) {
      const k = fn(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]);
      if (typeof k === 'number') { this.c[v * 3] *= k; this.c[v * 3 + 1] *= k; this.c[v * 3 + 2] *= k; }
      else { this.c[v * 3] *= k[0]; this.c[v * 3 + 1] *= k[1]; this.c[v * 3 + 2] *= k[2]; }
    }
  }

  // Compact upload (~29 bytes a vertex instead of 64): float positions; byte colours, surface id, normals and skinning
  // (a figure has far fewer than 256 bones, and 8-bit weights are what the engine's own residents use).
  toGeometry({ skinned = true } = {}) {
    const g = new THREE.BufferGeometry();
    const n = this.vcount;
    const u8 = (src, k) => { const out = new Uint8Array(src.length); for (let i = 0; i < src.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, src[i])) * k); return out; };
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(u8(this.c, 255), 3, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(Uint8Array.from(this.fin), 1, false));
    if (skinned) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint8Array.from(this.si), 4));
      // 8-bit weights renormalised so each vertex still sums to exactly 255
      const w = new Uint8Array(n * 4);
      for (let v = 0; v < n; v++) {
        let sum = 0, big = 0;
        for (let k = 0; k < 4; k++) { const q = Math.round(this.sw[v * 4 + k] * 255); w[v * 4 + k] = q; sum += q; if (q > w[v * 4 + big]) big = k; }
        if (sum) w[v * 4 + big] += 255 - sum;
      }
      g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true));
    }
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.ix, 1) : new THREE.Uint16BufferAttribute(this.ix, 1));
    g.computeVertexNormals();
    const fn = g.attributes.normal.array, qn = new Int8Array(n * 4);
    for (let v = 0; v < n; v++) {
      const x = fn[v * 3], y = fn[v * 3 + 1], z = fn[v * 3 + 2], l = Math.hypot(x, y, z), q = l > 1e-8 ? 127 / l : 0;
      // a vertex used only by zero-area triangles has no normal: give it one, since the vertex shader normalises it
      // (a zero normal turns NaN, and once skinning opens the triangle a NaN pixel can black out the whole post chain)
      if (!q) { qn[v * 4 + 1] = 127; continue; }
      qn[v * 4] = Math.round(x * q); qn[v * 4 + 1] = Math.round(y * q); qn[v * 4 + 2] = Math.round(z * q);
    }
    g.setAttribute('normal', new THREE.BufferAttribute(qn, 4, true));
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Rig: bones with identity bind rotations (offsets only) plus a root-space FK cache.
 * defs: [{ name, parent: name | null, pos: [x, y, z] (bind position, character space) }], parents before children.
 */
export class Rig {
  constructor(defs) {
    this.bones = [];
    this.index = {};
    this.nodes = [];
    for (const d of defs) {
      const bone = new THREE.Bone();
      bone.name = d.name;
      const parent = d.parent ? this.nodes[this.index[d.parent]] : null;
      const pos = new THREE.Vector3(d.pos[0], d.pos[1], d.pos[2]);
      const node = { name: d.name, bone, parent, bind: pos.clone(), rest: parent ? pos.clone().sub(parent.bind) : pos.clone(), wp: pos.clone(), wq: new THREE.Quaternion() };
      bone.position.copy(node.rest);
      if (parent) parent.bone.add(bone);
      this.index[d.name] = this.nodes.length;
      this.nodes.push(node);
      this.bones.push(bone);
      this[d.name] = node;
    }
    this.root = this.nodes[0];
  }

  /** Refresh the root-space position / orientation of a node from its parent's cached values. */
  calc(n) {
    const p = n.parent;
    if (!p) { n.wq.copy(n.bone.quaternion); n.wp.copy(n.bone.position); return n; }
    n.wq.multiplyQuaternions(p.wq, n.bone.quaternion);
    n.wp.copy(n.bone.position).applyQuaternion(p.wq).add(p.wp);
    return n;
  }

  /** Orient a bone so its root-space orientation becomes q (its parent's cache must be current). */
  setWorldQuat(n, q) {
    _qs.copy(n.parent.wq).invert();
    n.bone.quaternion.multiplyQuaternions(_qs, q);
    return this.calc(n);
  }

  /**
   * Analytic two-bone IK in root space. upper/lower/end are consecutive nodes whose bind offsets point down -Y;
   * `pole` is the direction the middle joint bends towards; sign = +1 arms (elbow back at rest), -1 legs.
   * Returns the reach fraction (1 = fully stretched).
   */
  ik(upper, lower, end, target, pole, sign = 1) {
    this.calc(upper);
    const l1 = lower.rest.length(), l2 = end.rest.length();
    const S = upper.wp;
    const dir = _v0.copy(target).sub(S);
    let d = dir.length();
    const reach = d / (l1 + l2);
    d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-4), (l1 + l2) * 0.9995);
    dir.normalize();
    const pd = _v1.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (pd.lengthSq() < 1e-8) pd.set(0, 0, sign > 0 ? -1 : 1).addScaledVector(dir, -dir.z * (sign > 0 ? -1 : 1));
    pd.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const E = _v2.copy(S).addScaledVector(dir, a).addScaledVector(pd, h);
    const n = _v3.crossVectors(dir, pd).multiplyScalar(sign).normalize();
    // upper bone: Y = -(E - S), X = n
    const y = _v4.copy(S).sub(E).normalize();
    this._basisQuat(n, y, _qi);
    this.setWorldQuat(upper, _qi);
    this.calc(lower);
    const T2 = _v1.copy(S).addScaledVector(dir, d);
    y.copy(lower.wp).sub(T2).normalize();
    this._basisQuat(n, y, _qi);
    this.setWorldQuat(lower, _qi);
    this.calc(end);
    return reach;
  }

  _basisQuat(x, y, out) {
    const z = _b0.crossVectors(x, y).normalize();
    const xx = _b1.crossVectors(y, z).normalize();
    _m0.makeBasis(xx, y, z);
    return out.setFromRotationMatrix(_m0);
  }
}

/** Damped spring scalar (allocation-free secondary motion). */
export class Spring {
  constructor(freq = 2.2, damp = 0.5) { this.x = 0; this.v = 0; this.w = freq * Math.PI * 2; this.z = damp; }
  step(target, dt) {
    const h = Math.min(dt, 1 / 30);
    const a = this.w * this.w * (target - this.x) - 2 * this.z * this.w * this.v;
    this.v += a * h;
    this.x += this.v * h;
    return this.x;
  }
}

/** Smooth 1D value noise from incommensurate sines: no visible loop for minutes, no allocations. */
export function drift(t, seed = 0) {
  return (Math.sin(t * 0.731 + seed * 1.7) + Math.sin(t * 0.413 + seed * 3.1 + 1.3) * 0.8 + Math.sin(t * 1.177 + seed * 5.3 + 2.1) * 0.45) / 2.25;
}
