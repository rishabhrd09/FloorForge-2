// The animals of Braj: Gir, Sahiwal and Tharparkar cows with their calves, chital deer, peacocks that open their trains,
// swans and ducks. Bodies are polygonised from smooth unions of tapered capsules (muscle and bone run into one another
// as they do in life), skinned to a small rig, and moved by hooves that stay where they are put.
//
// A herd is ONE skinned mesh and one draw call, whatever its size; two detail levels, no allocation while running.
// Local frame of every animal: x its right, y up, facing -z; yaw as in ./vrindavan-motion.js.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { angleDelta, yawTo } from './vrindavan-motion.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _c = new THREE.Color();
const lin = (hex) => { _c.set(hex); return [_c.r, _c.g, _c.b]; };
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------------------------------------------------------------------------------------------------------------------
// smooth unions of tapered capsules -> triangles (surface nets)
// ---------------------------------------------------------------------------------------------------------------------
/** prims: { a, b, ra, rb, sx (squeeze across x), k (blend), bone }. Mirrored ones carry `mir: true`. */
export function blobMesh(prims, cell, blend = 0.05) {
  const P = [];
  for (const q of prims) { P.push(q); if (q.mir) P.push({ ...q, a: [-q.a[0], q.a[1], q.a[2]], b: [-q.b[0], q.b[1], q.b[2]], bone: q.bone.replace(/R/, 'L') }); }
  const F = 14, np = P.length, A = new Float64Array(np * F), bones = [...new Set(P.map((q) => q.bone))], lo = [9, 9, 9], hi = [-9, -9, -9];
  P.forEach((q, i) => {
    const s = q.sx || 1, dx = (q.b[0] - q.a[0]) / s, dy = q.b[1] - q.a[1], dz = q.b[2] - q.a[2], r = Math.max(q.ra, q.rb) + blend * 0.5;
    A.set([q.a[0], q.a[1], q.a[2], dx, dy, dz, 1 / Math.max(1e-9, dx * dx + dy * dy + dz * dz), q.ra, q.rb - q.ra, 1 / s, Math.min(1, (1 + s) / 2), q.k || blend, bones.indexOf(q.bone), 0], i * F);
    for (let e = 0; e < 3; e++) { lo[e] = Math.min(lo[e], q.a[e] - r, q.b[e] - r); hi[e] = Math.max(hi[e], q.a[e] + r, q.b[e] + r); }
  });
  const one = (o, x, y, z) => {
    const ax = (x - A[o]) * A[o + 9], ay = y - A[o + 1], az = z - A[o + 2], dx = A[o + 3], dy = A[o + 4], dz = A[o + 5];
    let t = (ax * dx + ay * dy + az * dz) * A[o + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax - dx * t, ey = ay - dy * t, ez = az - dz * t;
    return (Math.sqrt(ex * ex + ey * ey + ez * ez) - A[o + 7] - A[o + 8] * t) * A[o + 10];
  };
  const all = Array.from({ length: np }, (_, i) => i * F);
  const field = (x, y, z, L = all) => {
    let d = 9;
    for (let i = 0; i < L.length; i++) { const e = one(L[i], x, y, z), k = A[L[i] + 11], a = d - e, h = k - (a < 0 ? -a : a); if (e < d) d = e; if (h > 0) d -= (h * h) / (k * 4); }
    return d;
  };
  const n = [0, 1, 2].map((e) => Math.ceil((hi[e] - lo[e]) / cell) + 3), o = lo.map((v) => v - cell), nx = n[0], ny = n[1], nz = n[2], S = 4, reach = cell * S * 0.87 * 1.6;
  const g = new Float32Array(nx * ny * nz).fill(9), at = (i, j, k) => i + nx * (j + ny * k), bx = Math.ceil(nx / S), by = Math.ceil(ny / S), lists = new Array(bx * by * Math.ceil(nz / S)), D = new Float64Array(np);
  // blocks of 4 x 4 x 4 samples: far from the surface one value serves; near it only the capsules in reach are asked
  for (let k0 = 0, bk = 0; k0 < nz; k0 += S, bk++) for (let j0 = 0, bj = 0; j0 < ny; j0 += S, bj++) for (let i0 = 0, bi = 0; i0 < nx; i0 += S, bi++) {
    const x = o[0] + (i0 + S / 2 - 0.5) * cell, y = o[1] + (j0 + S / 2 - 0.5) * cell, z = o[2] + (k0 + S / 2 - 0.5) * cell;
    let dm = 9; for (let q = 0; q < np; q++) { D[q] = one(q * F, x, y, z); if (D[q] < dm) dm = D[q]; }
    const far = dm > reach + blend || dm < -reach - blend;
    let L = null; if (!far) { L = []; for (let q = 0; q < np; q++) if (D[q] < dm + blend + reach * 2) L.push(q * F); lists[bi + bx * (bj + by * bk)] = L; }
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
  const m = pos.length / 3, nrm = new Float32Array(m * 3), h = cell * 0.35, near = [], best = new Float64Array(bones.length);
  for (let i = 0; i < m; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], L = src[i], a = field(x + h, y, z, L) - field(x - h, y, z, L), b = field(x, y + h, z, L) - field(x, y - h, z, L), c = field(x, y, z + h, L) - field(x, y, z - h, L), l = Math.hypot(a, b, c) || 1;
    nrm[i * 3] = a / l; nrm[i * 3 + 1] = b / l; nrm[i * 3 + 2] = c / l;
    // weights: how close each bone's own flesh is
    best.fill(9); let d0 = 9; for (let q = 0; q < L.length; q++) { const e = one(L[q], x, y, z), w = A[L[q] + 12]; if (e < best[w]) best[w] = e; if (e < d0) d0 = e; }
    let r = []; for (let w = 0; w < bones.length; w++) { const v = Math.exp((d0 - best[w]) / 0.03); if (v > 0.02) r.push([bones[w], v]); }
    if (r.length > 4) { r.sort((p, q) => q[1] - p[1]); r = r.slice(0, 4); }
    const sum = r.reduce((p, e) => p + e[1], 0); for (const e of r) e[1] /= sum; near.push(r);
  }
  return { pos, nrm, idx, near, field };
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

// Growing buffers for one animal: position, normal, colour, kind (0 hide, 1 bare skin, 2 horn and hoof, 3 eye, 4 cloth
// and flowers, 5 brass), bone weights by name.
class Beast {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.b = []; this.ix = []; }
  v(p, n, c, k, w) { this.p.push(...p); this.n.push(...n); this.c.push(...c); this.k.push(k); this.b.push(typeof w === 'string' ? [[w, 1]] : w); return this.k.length - 1; }
  blob(m, colour) { const o = this.k.length; for (let i = 0; i < m.pos.length; i += 3) { const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], n = [m.nrm[i], m.nrm[i + 1], m.nrm[i + 2]], [c, k] = colour(p, n); this.v(p, n, c, k, m.near[i / 3]); } for (const i of m.idx) this.ix.push(o + i); }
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
  leaf(mid, half, side, cup, cOut, cIn, w) {
    const nu = 4, N = mid.length;
    for (const f of [1, -1]) {
      const o = this.k.length;
      for (let i = 0; i < N; i++) {
        const p0 = mid[Math.max(0, i - 1)], p1 = mid[Math.min(N - 1, i + 1)], T = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize(), S = new THREE.Vector3(...side).addScaledVector(T, -T.dot(new THREE.Vector3(...side))).normalize(), U = new THREE.Vector3().crossVectors(T, S);
        for (let j = 0; j <= nu; j++) { const s = (j / nu) * 2 - 1, h = half[i], z = cup * h * (1 - s * s) + f * 0.003, n = U.clone().multiplyScalar(f).addScaledVector(S, s * cup * 1.4 * f); n.normalize(); this.v([mid[i][0] + S.x * s * h + U.x * z, mid[i][1] + S.y * s * h + U.y * z, mid[i][2] + S.z * s * h + U.z * z], [n.x, n.y, n.z], f > 0 ? cOut : cIn, f > 0 ? 0 : 1, w); }
        if (i) for (let j = 0; j < nu; j++) { const e = o + (i - 1) * (nu + 1) + j, d = e + nu + 1; if (f > 0) this.ix.push(e, e + 1, d + 1, e, d + 1, d); else this.ix.push(e, d + 1, e + 1, e, d, d + 1); }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// quadrupeds
// ---------------------------------------------------------------------------------------------------------------------
// Rest positions of the joints of a full-grown cow (metres); calves and deer are other proportions of the same rig.
const COW = {
  cell: 0.027, blend: 0.075, hump: 1, dewlap: 1, belly: 0.335, chest: 1, limb: 1, neckLen: 1, headK: 1, udder: 1, legY: 1,
};
const KINDS = {
  cow: COW,
  calf: { ...COW, cell: 0.026, hump: 0.08, dewlap: 0.2, belly: 0.25, chest: 0.8, limb: 0.88, neckLen: 0.76, headK: 1.3, udder: 0 },
  deer: { ...COW, cell: 0.024, blend: 0.06, hump: 0, dewlap: 0, belly: 0.215, chest: 0.66, limb: 0.6, neckLen: 1.0, headK: 0.78, udder: 0, deer: true },
};
const LEG = { FR: [0.15, -0.42], HR: [0.155, 0.5] };
function joints(K) {
  const nl = K.neckLen, hz = -0.62 - 0.52 * nl, hy = K.deer ? 1.56 : 1.06 + 0.24 * nl;
  return {
    body: [0, 0.95, 0], neck: [0, 1.06, -0.52], neck2: [0, lerp(1.06, hy, 0.5), lerp(-0.52, hz, 0.5)], head: [0, hy, hz], jaw: [0, hy - 0.07 * K.headK, hz - 0.05 * K.headK],
    earR: [0.1 * K.headK, hy + 0.05 * K.headK, hz - 0.02], earL: [-0.1 * K.headK, hy + 0.05 * K.headK, hz - 0.02], tail: [0, 1.12, 0.67], tail2: [0, 0.84, 0.75], tail3: [0, 0.56, 0.75],
    FRu: [0.15, 0.88, -0.42], FRl: [0.15, 0.415, -0.405], FLu: [-0.15, 0.88, -0.42], FLl: [-0.15, 0.415, -0.405],
    HRu: [0.155, 0.92, 0.45], HRl: [0.155, 0.47, 0.63], HLu: [-0.155, 0.92, 0.45], HLl: [-0.155, 0.47, 0.63],
  };
}
const HOOF_F = [0.05, -0.415], HOOF_H = [0.05, 0.575];         // (height and z of the fetlock's end, front and hind)
const PARENT = { body: null, neck: 'body', neck2: 'neck', head: 'neck2', jaw: 'head', earR: 'head', earL: 'head', tail: 'body', tail2: 'tail', tail3: 'tail2', FRu: 'body', FRl: 'FRu', FLu: 'body', FLl: 'FLu', HRu: 'body', HRl: 'HRu', HLu: 'body', HLl: 'HLu' };
const NAMES = Object.keys(PARENT);

function quadPrims(K, J) {
  const L = K.limb, C = K.chest, bl = K.belly, h = J.head, H = K.headK, P = [], add = (bone, a, b, ra, rb, o = {}) => P.push({ bone, a, b, ra, rb, ...o });
  const up = K.deer ? -0.02 : 0;
  // trunk: ribs, belly, loin, rump, hip bones, spine
  add('body', [0, 0.95 + up, 0.36], [0, 0.93 + up, -0.32], bl * 0.94, bl, { sx: 0.86 }); add('body', [0, 0.86 + up, 0.1], [0, 0.85 + up, -0.12], bl * 0.98, bl * 0.98, { sx: 0.9 });
  add('body', [0, 1.0, 0.5], [0, 0.97, 0.56], 0.25 * C, 0.2 * C, { sx: 0.98 }); add('body', [0.13 * C, 1.13, 0.36], [0.1 * C, 1.1, 0.58], 0.075 * C, 0.06 * C, { mir: true, bone: 'body' });
  add('body', [0, 1.19 - (1 - C) * 0.14, 0.52], [0, 1.2 - (1 - C) * 0.12, -0.3], 0.06, 0.07); add('body', [0, 0.9, -0.44], [0, 0.95, -0.5], 0.27 * C, 0.2 * C, { sx: 0.82 });
  add('body', [0.13 * C, 1.05, -0.36], [0.155 * C, 0.82, -0.46], 0.1 * C, 0.1 * C, { mir: true, bone: 'body' });
  if (K.hump > 0.1) add('body', [0, 1.17, -0.37], [0, 1.2 + 0.15 * K.hump, -0.3], 0.15, 0.1, { sx: 0.7, k: 0.11 });
  if (K.udder) { add('body', [0, 0.67, 0.27], [0, 0.65, 0.4], 0.1, 0.11, { k: 0.05 }); for (const z of [0.27, 0.37]) add('body', [0.045, 0.58, z], [0.05, 0.52, z], 0.02, 0.014, { mir: true, bone: 'body', k: 0.03 }); }
  // neck, throat, dewlap
  const nb = J.neck, n2 = J.neck2;
  add('neck', [0, nb[1] - 0.02, nb[2] + 0.05], n2, 0.19 * C, 0.145 * C, { sx: 0.72 }); add('neck2', n2, [0, h[1] + 0.0, h[2] + 0.1], 0.145 * C, 0.108 * Math.min(1, H), { sx: 0.76 });
  if (K.dewlap > 0.1) { const d = K.dewlap; add('neck', [0, 0.82, -0.6], [0, lerp(0.9, n2[1] - 0.17, 0.7), n2[2] + 0.02], 0.12 * d, 0.075 * d, { sx: 0.34, k: 0.06 }); add('neck2', [0, n2[1] - 0.17, n2[2]], [0, h[1] - 0.17, h[2] + 0.02], 0.075 * d, 0.045 * d, { sx: 0.36, k: 0.05 }); }
  // head: the Gir's domed brow, cheeks, a straight tapering face, the wide wet muzzle, the lower jaw
  const at = (x, y, z) => [x * H, h[1] + y * H, h[2] + z * H];
  add('head', at(0, 0.02, 0.0), at(0, 0.035, -0.07), 0.112 * H, 0.106 * H, { sx: 0.94, k: 0.04 }); if (!K.deer) add('head', at(0, 0.075, -0.045), at(0, 0.05, -0.1), 0.088 * H, 0.08 * H, { sx: 1.05, k: 0.05 });
  add('head', at(0, -0.005, -0.09), at(0, K.deer ? -0.12 : -0.15, K.deer ? -0.3 : -0.31), 0.092 * H, 0.052 * H, { sx: 0.88, k: 0.04 }); add('head', at(0.055, -0.045, -0.05), at(0.045, -0.075, -0.13), 0.06 * H, 0.05 * H, { mir: true, bone: 'head', k: 0.04 });
  add('head', at(0.018, -0.158, -0.335), at(0.026, -0.165, -0.345), 0.047 * H, 0.043 * H, { mir: true, bone: 'head', k: 0.03 });
  add('head', at(0.052, 0.045, -0.115), at(0.048, 0.04, -0.13), 0.034 * H, 0.03 * H, { mir: true, bone: 'head', k: 0.03 });     // the brow over the eye
  add('jaw', at(0, -0.095, -0.06), at(0, -0.2, -0.29), 0.058 * H, 0.038 * H, { sx: 0.8, k: 0.022 });
  // legs: forearm, knee, cannon, fetlock; thigh, gaskin, hock, cannon, fetlock
  const f = J.FRu, fk = J.FRl, hq = J.HRu, hk = J.HRl;
  add('FRu', [0.15, 0.86, -0.42], [0.152, 0.66, -0.4], 0.115 * L * C, 0.082 * L, { mir: true }); add('FRu', [0.152, 0.66, -0.4], fk, 0.08 * L, 0.05 * L, { mir: true, k: 0.05 }); add('FRl', [fk[0], fk[1] + 0.012, fk[2] - 0.006], [fk[0], fk[1] - 0.03, fk[2] - 0.004], 0.054 * L, 0.048 * L, { mir: true, k: 0.04 });
  add('FRl', fk, [0.15, 0.17, -0.4], 0.042 * L, 0.036 * L, { mir: true, k: 0.03 }); add('FRl', [0.15, 0.165, -0.402], [0.15, 0.085, -0.42], 0.044 * L, 0.04 * L, { mir: true, k: 0.03 });
  add('HRu', hq, [0.165, 0.7, 0.4], 0.19 * C * (0.4 + 0.6 * L), 0.12 * L, { mir: true, k: 0.08 }); add('HRu', [0.165, 0.7, 0.42], hk, 0.115 * L, 0.052 * L, { mir: true, k: 0.05 }); add('HRl', [hk[0], hk[1] + 0.02, hk[2] + 0.012], [hk[0], hk[1] - 0.03, hk[2] - 0.004], 0.052 * L, 0.05 * L, { mir: true, k: 0.04 });
  add('HRl', hk, [0.155, 0.17, 0.57], 0.045 * L, 0.037 * L, { mir: true, k: 0.03 }); add('HRl', [0.155, 0.165, 0.568], [0.155, 0.085, 0.565], 0.045 * L, 0.041 * L, { mir: true, k: 0.03 });
  void f; return P;
}

export const COATS = {
  // base, patch, how much patch, how broken it is, points (legs and face darkening), muzzle
  gir: { base: '#7f3b22', patch: '#ead9c0', amt: 0.42, frec: 1, point: '#5e2614', muzzle: '#4a332c' },
  girLight: { base: '#d9bfa0', patch: '#96471f', amt: 0.46, frec: 1, point: '#b98a64', muzzle: '#7a5a50' },
  sahiwal: { base: '#9a5230', patch: '#b56a42', amt: 0.3, frec: 0, point: '#6a321c', muzzle: '#b98474' },
  tharparkar: { base: '#ded8cc', patch: '#b7b0a4', amt: 0.4, frec: 0, point: '#96907e', muzzle: '#3c3632' },
  kapila: { base: '#c78a4e', patch: '#e2b27a', amt: 0.35, frec: 0, point: '#8a5428', muzzle: '#c09082' },
  fawn: { base: '#b9743e', patch: '#f3e6d0', amt: 0.24, frec: 0, point: '#8e5128', muzzle: '#c49a8c' },
  cream: { base: '#efe3cf', patch: '#c08a58', amt: 0.35, frec: 0, point: '#cbb394', muzzle: '#cfa398' },
  chital: { base: '#a5672f', patch: '#f4e6cc', amt: 0, frec: 2, point: '#7a4a22', muzzle: '#2a211d' },
};
const _flesh = new Map();
function sculptQuad(kind, coat, cellK, rnd, { horns = 'gir', garland = false, bell = false } = {}) {
  const K = KINDS[kind], J = joints(K), Bt = new Beast(), H = K.headK, h = J.head, base = lin(coat.base), point = lin(coat.point), muz = lin(coat.muzzle), pale = mix(base, [0.85, 0.78, 0.66], 0.55);
  const fk = `${kind}|${cellK}`; let m = _flesh.get(fk); if (!m) _flesh.set(fk, (m = blobMesh(quadPrims(K, J), K.cell * cellK, K.blend)));   // (every coat of a kind has the same body)
  Bt.blob(m, (p, n) => {
    const face = p[2] < h[2] - 0.02 && p[1] < h[1] + 0.2, dz = (h[2] - p[2]) / H, dy = (p[1] - h[1]) / H, wet = face ? sm(0.27, 0.315, dz) * (dy < -0.09 ? 1 : 0.6) : 0;
    if (wet > 0.4) return [mix(base, muz, wet), 1];
    if (K.udder && p[1] < 0.63 && p[2] > 0.12 && p[2] < 0.55 && Math.abs(p[0]) < 0.12) return [lin('#c79a88'), 1];
    if (p[1] < 0.075) return [lin('#2f2722'), 2];
    // countershaded belly and inner legs, darker points
    let c = mix(base, pale, clamp(-n[1] - 0.2, 0, 1) * (p[1] > 0.5 ? 0.6 : 0.2)); c = mix(c, point, sm(0.5, 0.1, p[1]) * 0.55 + (face ? sm(0.1, 0.28, dz) * 0.35 : 0) + (K.hump > 0.5 ? sm(1.24, 1.42, p[1]) * sm(-0.6, -0.4, p[2]) * 0.3 : 0));
    return [c, 0];
  });
  // hooves: two toes each
  for (const [bone, x, z] of [['FR', 0.15, HOOF_F[1]], ['FL', -0.15, HOOF_F[1]], ['HR', 0.155, HOOF_H[1]], ['HL', -0.155, HOOF_H[1]]]) for (const s of [-1, 1]) Bt.tube([[x + s * 0.02 * K.limb, 0.088, z + 0.004], [x + s * 0.023 * K.limb, 0.05, z - 0.014], [x + s * 0.025 * K.limb, 0.004, z - 0.03]], (t) => (0.028 + 0.012 * t) * K.limb ** 0.5, 9, (t) => mix(lin('#3a302a'), lin('#1e1815'), t), 2, `${bone}l`);
  // eyes: dark, wet, with a rim of lid and lashes
  for (const s of [-1, 1]) {
    const e = [s * 0.088 * H, h[1] + 0.022 * H, h[2] - 0.128 * H], r = 0.0235 * H;
    Bt.ball(e, [r * 0.78, r, r * 1.12], (d) => mix(lin('#100a08'), lin('#4a2814'), sm(0.1, -0.7, d[1]) * 0.7), 3, 'head', 12, 9);
    Bt.tube([[e[0] - s * 0.002, e[1] + r * 0.45, e[2] + r * 1.25], [e[0] + s * r * 0.52, e[1] + r * 0.98, e[2] + r * 0.4], [e[0] + s * r * 0.5, e[1] + r * 0.95, e[2] - r * 0.5], [e[0] - s * 0.002, e[1] + r * 0.2, e[2] - r * 1.3]], 0.0052 * H, 5, mix(base, [0.02, 0.015, 0.01], 0.6), 0, 'head');
    Bt.tube([[e[0], e[1] - r * 0.5, e[2] + r * 1.15], [e[0] + s * r * 0.48, e[1] - r * 0.95, e[2]], [e[0], e[1] - r * 0.35, e[2] - r * 1.2]], 0.0042 * H, 5, mix(base, [0.03, 0.02, 0.015], 0.4), 0, 'head');
    // nostril
    Bt.ball([s * 0.034 * H, h[1] - 0.148 * H, h[2] - 0.378 * H], [0.013 * H, 0.0085 * H, 0.006 * H], lin('#140c0a'), 1, 'head', 8, 5);
    // ears: the Gir's long folded leaves; short upright cups on a deer
    const E = J[s > 0 ? 'earR' : 'earL'], inner = mix(lin('#d8a08e'), base, 0.25), eb = s > 0 ? 'earR' : 'earL';
    if (K.deer) Bt.leaf([[E[0], E[1], E[2]], [E[0] + s * 0.05, E[1] + 0.045, E[2] + 0.005], [E[0] + s * 0.1, E[1] + 0.075, E[2] + 0.01], [E[0] + s * 0.145, E[1] + 0.095, E[2] + 0.012]], [0.018, 0.036, 0.032, 0.004], [0, 0.5, s * 0.1 - 0.6], s * 0.5, base, inner, eb);
    else { const L = kind === 'calf' ? 0.85 : 1; Bt.leaf([[E[0] * 0.92, E[1], E[2]], [E[0] + s * 0.06 * L, E[1] - 0.02, E[2] - 0.004], [E[0] + s * 0.115 * L, E[1] - 0.085 * L, E[2] - 0.012], [E[0] + s * 0.14 * L, E[1] - 0.17 * L, E[2] - 0.02], [E[0] + s * 0.142 * L, E[1] - 0.245 * L, E[2] - 0.03]], [0.022, 0.048, 0.058, 0.044, 0.006], [0, 0.35, -1], s * 0.45, mix(base, point, 0.35), inner, eb); }
    // horns: Gir sweep back and down before turning up; a lyre on the Tharparkar; antlers on a stag
    const Hh = (x, y, z) => [s * x * H, h[1] + y * H, h[2] + z * H], hornC = (t) => mix(lin('#8a7a62'), lin('#1f1a17'), sm(0.1, 0.75, t));
    if (horns === 'gir') Bt.tube(curve([Hh(0.07, 0.115, 0.0), Hh(0.13, 0.13, 0.05), Hh(0.185, 0.09, 0.13), Hh(0.2, 0.05, 0.215), Hh(0.17, 0.075, 0.3), Hh(0.125, 0.14, 0.335)], 16), (t) => 0.031 * (1 - 0.78 * t), 9, hornC, 2, 'head');
    else if (horns === 'lyre') Bt.tube(curve([Hh(0.06, 0.12, -0.01), Hh(0.13, 0.19, 0.0), Hh(0.17, 0.3, 0.01), Hh(0.15, 0.4, 0.0), Hh(0.115, 0.47, -0.03)], 16), (t) => 0.027 * (1 - 0.75 * t), 9, hornC, 2, 'head');
    else if (horns === 'antler') { const main = curve([Hh(0.05, 0.12, 0.02), Hh(0.13, 0.24, 0.1), Hh(0.25, 0.42, 0.18), Hh(0.3, 0.63, 0.13), Hh(0.26, 0.82, 0.02)], 14); Bt.tube(main, (t) => 0.021 * (1 - 0.6 * t), 7, lin('#7a5c3a'), 2, 'head'); Bt.tube(curve([Hh(0.07, 0.15, 0.04), Hh(0.09, 0.22, -0.05), Hh(0.1, 0.34, -0.11)], 7), (t) => 0.014 * (1 - 0.7 * t), 6, lin('#8a6a44'), 2, 'head'); Bt.tube(curve([main[9], [main[9][0] + s * 0.05, main[9][1] + 0.08, main[9][2] + 0.09], [main[9][0] + s * 0.06, main[9][1] + 0.2, main[9][2] + 0.1]], 7), (t) => 0.013 * (1 - 0.7 * t), 6, lin('#8a6a44'), 2, 'head'); }
  }
  // tail: a cord with a full switch
  const tw = (t) => (t < 0.2 ? [['body', 1 - t * 5], ['tail', t * 5]] : t < 0.45 ? 'tail' : t < 0.6 ? [['tail', (0.6 - t) / 0.15], ['tail2', (t - 0.45) / 0.15]] : t < 0.8 ? 'tail2' : [['tail2', (1 - t) * 5], ['tail3', 1 - (1 - t) * 5]]);
  if (K.deer) Bt.tube(curve([[0, 1.1, 0.66], [0, 1.04, 0.74], [0, 0.93, 0.77], [0, 0.86, 0.77]], 9), (t) => 0.03 * (1 - 0.7 * t), 7, (t, g) => (Math.sin(g) > 0 ? base : [0.8, 0.74, 0.64]), 0, 'tail');
  else { Bt.tube(curve([[0, 1.13, 0.64], [0, 1.06, 0.735], [0, 0.84, 0.755], [0, 0.6, 0.75], [0, 0.46, 0.745]], 16), (t) => lerp(0.034, 0.013, sm(0, 0.35, t)), 7, base, 0, tw); Bt.tube(curve([[0, 0.5, 0.746], [0, 0.42, 0.75], [0, 0.32, 0.748], [0, 0.2, 0.742]], 9), (t) => 0.012 + 0.03 * Math.sin(Math.PI * clamp(t * 0.8 + 0.1, 0, 1)) * (1 - 0.6 * t), 8, mix(point, [0.02, 0.015, 0.012], 0.7), 0, 'tail3'); }
  if (garland) {
    const N = 30, cols = ['#f29a1e', '#f4c430', '#c8284a', '#f6f1e4'].map(lin), R = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, sa = Math.sin(a), ca = Math.cos(a); let r = 0.05; const c = [0, J.neck[1] - 0.03, J.neck[2] - 0.12], d = [sa * 0.8, ca * 0.92, ca * 0.4]; while (r < 0.45 && m.field(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r) < 0.012) r += 0.012; R.push([c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r]); }
    R.forEach((p, i) => { Bt.ball(p, [0.028, 0.028, 0.026], (d) => mix(cols[i % 4], [cols[i % 4][0] * 0.6, cols[i % 4][1] * 0.55, cols[i % 4][2] * 0.5], 0.5 + 0.5 * Math.sin(Math.atan2(d[0], d[2]) * 6)), 4, [['neck', 0.6], ['body', 0.4]], 9, 5); });
  }
  if (bell) { const p = [0, J.neck2[1] - 0.2 * K.chest - 0.02, J.neck2[2] - 0.0]; Bt.ball([p[0], p[1] - 0.04, p[2]], [0.034, 0.045, 0.034], lin('#c79a3a'), 5, 'neck2', 10, 6); const N = 22, L = []; for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, c = J.neck2, d = [Math.sin(a), Math.cos(a) * 0.9, Math.cos(a) * 0.42]; let r = 0.03; while (r < 0.4 && m.field(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r) < 0.006) r += 0.01; L.push([c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r]); } Bt.tube(L, 0.009, 6, lin('#a8322c'), 4, 'neck2'); }
  void rnd; return { b: Bt, J };
}
function curve(p, n) { const c = new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))); return c.getPoints(n).map((v) => [v.x, v.y, v.z]); }

// ---------------------------------------------------------------------------------------------------------------------
// material: hide (coat pattern, hair grain, sheen), bare skin, horn, eyes, flowers; feathers with a view-angle shimmer
// ---------------------------------------------------------------------------------------------------------------------
const NOISE = `
float bh(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(mix(bh(i), bh(i+vec3(1,0,0)), f.x), mix(bh(i+vec3(0,1,0)), bh(i+vec3(1,1,0)), f.x), f.y), mix(mix(bh(i+vec3(0,0,1)), bh(i+vec3(1,0,1)), f.x), mix(bh(i+vec3(0,1,1)), bh(i+vec3(1,1,1)), f.x), f.y), f.z); }`;
export function createHideMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, sheen: 0.55, sheenRoughness: 0.42, sheenColor: new THREE.Color('#fff2dc'), specularIntensity: 0.5 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aHide;\nattribute vec4 aPatch;\nattribute vec3 aRest;\nvarying vec4 vHide;\nvarying vec4 vPatch;\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHide = aHide; vPatch = aPatch; vRest = aRest;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vHide;\nvarying vec4 vPatch;\nvarying vec3 vRest;\nfloat hKind, hGrain;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  hKind = floor(vHide.x + 0.5); hGrain = 0.0;
  if (hKind < 0.5) {
    vec3 q = vRest + vHide.y * 7.3;
    float fade = 1.0 - smoothstep(4.0, 14.0, length(vViewPosition));
    // patches with broken, freckled edges; the chital's rows of spots
    float n = bn(q * vec3(3.4, 3.0, 2.6)) * 0.62 + bn(q * 8.0) * 0.26 + bn(q * 24.0) * 0.12;
    float patchy = smoothstep(1.0 - vHide.z - 0.05, 1.0 - vHide.z + 0.05, n + (bn(q * 46.0) - 0.5) * 0.24 * vHide.w);
    if (vHide.w > 1.5) { vec3 g = vRest * vec3(15.0, 15.0, 11.5); g.z += floor(g.y) * 0.5; vec3 c = fract(g) - 0.5; c.yz += (vec2(bh(floor(g.xyz)), bh(floor(g.yzx))) - 0.5) * 0.3; patchy = smoothstep(0.27, 0.19, length(c.yz)) * smoothstep(0.5, 0.62, vRest.y) * smoothstep(1.24, 1.16, vRest.y) * smoothstep(-0.62, -0.5, vRest.z); }
    diffuseColor.rgb = mix(diffuseColor.rgb, vPatch.rgb, patchy);
    // the lie of the hair: short strokes running back and down
    vec2 st = vec2(dot(vRest, vec3(150.0, 190.0, 60.0)), dot(vRest, vec3(12.0, 10.0, 26.0)));
    hGrain = (bn(vec3(st, vHide.y)) - 0.5) * fade;
    diffuseColor.rgb *= 1.0 + hGrain * 0.2 + (bn(vRest * 9.0 + 3.0) - 0.5) * 0.14;
  } else if (hKind < 1.5) diffuseColor.rgb *= 0.9 + 0.25 * bn(vRest * 210.0);
  else if (hKind > 5.5) {
    float fnv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    if (hKind < 6.5) {
      // a train feather: vRest = (across the vane in metres, along it from the eye's centre, half width there)
      float x = vRest.x, y = vRest.y, e = length(vec2(x / 0.036, (y + 0.004 * smoothstep(0.02, 0.0, abs(x))) / 0.041));
      float b = (y - abs(x) * 1.25) * 210.0, aa = fwidth(b), gap = smoothstep(0.5 - 0.2 * vHide.y, 0.75, abs(fract(b) - 0.5) * 2.0) * (1.0 - smoothstep(0.35, 1.1, aa));
      if (y > 0.0 && length(vec2(x / 0.047, y / 0.054)) > 1.0 - 0.12 * abs(fract(b) - 0.5)) discard;
      if (abs(x) > vRest.z || (e > 1.2 && gap > 0.55)) discard;
      vec3 bronze = vec3(0.23, 0.15, 0.035), green = mix(vec3(0.035, 0.19, 0.055), vec3(0.12, 0.2, 0.03), fnv);
      vec3 f = mix(green, bronze, clamp(0.3 + 0.35 * sin(abs(x) * 160.0 + y * 40.0) + 0.5 * smoothstep(-0.02, -0.5, y), 0.0, 1.0));
      if (e < 1.2) f = mix(vec3(0.16, 0.24, 0.045), green, smoothstep(1.02, 1.2, e));
      if (e < 1.02) f = mix(vec3(0.42, 0.24, 0.055), vec3(0.16, 0.24, 0.045), smoothstep(0.86, 1.0, e));
      if (e < 0.72) f = mix(mix(vec3(0.01, 0.23, 0.27), vec3(0.02, 0.33, 0.17), 1.0 - fnv), vec3(0.42, 0.24, 0.055), smoothstep(0.62, 0.72, e));
      if (e < 0.5) f = mix(mix(vec3(0.012, 0.035, 0.32), vec3(0.08, 0.02, 0.34), 1.0 - fnv), vec3(0.01, 0.23, 0.27), smoothstep(0.42, 0.5, e));
      if (e < 0.3) f = vec3(0.006, 0.006, 0.05);
      float fr = mix(fract(b), 0.5, smoothstep(0.22, 0.7, aa));   // the barbs melt together before they can shimmer
      diffuseColor.rgb = (vHide.y > 0.5 ? f : mix(vec3(0.25, 0.2, 0.145), vec3(0.17, 0.135, 0.1), smoothstep(0.004, 0.03, abs(x))) * (1.0 + 0.25 * smoothstep(1.3, 0.6, e))) * (0.85 + 0.3 * fr);
    } else if (hKind < 7.5) {
      // iridescent plumage, scaled: sapphire turning teal and violet with the angle of view (green-gold on the back)
      vec2 g = vec2(vRest.x + vRest.z, vRest.y) * vec2(62.0, 74.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 c = fract(g) - vec2(0.5, 0.15);
      float sc = smoothstep(0.62, 0.38, length(c)) * (1.0 - smoothstep(2.5, 9.0, length(vViewPosition)));
      vec3 lo = vHide.y > 0.5 ? vec3(0.05, 0.2, 0.05) : vec3(0.008, 0.055, 0.42), hi = vHide.y > 0.5 ? vec3(0.32, 0.22, 0.04) : vec3(0.0, 0.3, 0.42);
      diffuseColor.rgb = mix(mix(lo, hi, smoothstep(0.25, 0.95, fnv)), vec3(0.11, 0.02, 0.38), smoothstep(0.45, 0.1, fnv) * (1.0 - vHide.y)) * (0.75 + 0.5 * sc);
    } else {
      // barred and scalloped plumage
      float bar = sin(vRest.z * 190.0 + bn(vRest * 60.0) * 5.0), sc = 0.5 + 0.5 * sin(vRest.z * 95.0) * sin(vRest.x * 120.0 + vRest.y * 60.0);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.9 + 0.12 * sc), vPatch.rgb, vHide.z * smoothstep(-0.1, 0.35, bar));
    }
  }
  else if (hKind < 2.5) diffuseColor.rgb *= 0.82 + 0.3 * bn(vec3(vRest.x * 30.0, vRest.y * 150.0, vRest.z * 60.0));
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = hKind < 0.5 ? 0.6 + hGrain * 0.25 : hKind < 1.5 ? 0.34 : hKind < 2.5 ? 0.42 : hKind < 3.5 ? 0.06 : hKind < 4.5 ? 0.78 : hKind < 5.5 ? 0.3 : hKind < 7.5 ? 0.36 : 0.62;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = hKind > 4.5 && hKind < 5.5 ? 1.0 : hKind > 5.5 && hKind < 7.5 ? (hKind < 6.5 && vHide.y < 0.5 ? 0.0 : 0.35) : 0.0;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (hKind < 0.5) normal = normalize(normal + vec3(dFdx(hGrain), dFdy(hGrain), 0.0) * 0.22);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif (hKind > 0.5) material.sheenColor *= 0.15;');
  };
  mat.customProgramCacheKey = () => 'vrindavan-hide-v3';
  return mat;
}

function assemble(list, defs, material, name) {
  // list: [{ b: Beast, J, scale }] -> one skinned mesh; defs(i) names its bones
  const bones = [], geos = [];
  for (const [lod, items] of list.entries()) {
    let nv = 0, ni = 0; for (const it of items) { nv += it.b.k.length; ni += it.b.ix.length; }
    const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Float32Array(nv * 3), hide = new Float32Array(nv * 4), pat = new Uint8Array(nv * 4), rest = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), ix = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, q = 0, first = 0;
    items.forEach((it, a) => {
      const { b } = it, o = v, base = first, patch = lin(it.coat?.patch || '#ffffff').map((x) => Math.round(clamp(x, 0, 1) * 255));
      pos.set(b.p, v * 3); rest.set(b.r?.length === b.p.length ? b.r : b.p, v * 3); col.set(b.c, v * 3);
      for (let i = 0; i < b.n.length; i++) nrm[v * 3 + i] = Math.round(clamp(b.n[i], -1, 1) * 127);
      for (let i = 0; i < b.k.length; i++, v++) {
        hide.set([b.k[i], it.seed || 0, it.coat?.amt || 0, it.coat?.frec || 0], v * 4); pat.set([...patch, 255], v * 4);
        const w = b.b[i]; for (let j = 0; j < Math.min(4, w.length); j++) { si[v * 4 + j] = base + it.names.indexOf(w[j][0]); sw[v * 4 + j] = w[j][1]; }
      }
      for (const i of b.ix) ix[q++] = o + i;
      if (lod === 0) for (const nm of it.names) { const bone = new THREE.Bone(); bone.name = `${nm}${a}`; bones.push(bone); const p = it.parents[nm]; bone.position.set(...it.J[nm]); if (p) { const pi = base + it.names.indexOf(p); bone.position.sub(new THREE.Vector3(...it.J[p])); bones[pi].add(bone); } }
      first += it.names.length;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aHide', new THREE.BufferAttribute(hide, 4)); g.setAttribute('aPatch', new THREE.BufferAttribute(pat, 4, true)); g.setAttribute('aRest', new THREE.BufferAttribute(rest, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    geos.push(g);
  }
  void defs;
  const mesh = new THREE.SkinnedMesh(geos[0], material); mesh.name = name;
  for (const b of bones) if (!b.parent) mesh.add(b);
  mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true; mesh.receiveShadow = true; Object.assign(mesh.userData, { skipDielectricSanitize: true, noSpeckCull: true, skipPlanarRefl: true });
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  return { mesh, bones, geos };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
/** Two bones in the sagittal plane: upper from `h`, lower ends at `t`; `fwd` bends the joint towards -z (+1) or +z (-1). */
function limb(up, low, hy, hz, ty, tz, L1, L2, fwd, ru, rl) {
  const dy = hy - ty, dz = tz - hz, D = clamp(Math.hypot(dy, dz), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.0015), a = Math.atan2(-dz, dy), c1 = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), c2 = clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1);
  // angles from straight down, positive = towards -z
  const u = a + fwd * Math.acos(c1), l = u - fwd * (Math.PI - Math.acos(c2));
  up.rotation.x = u - ru; low.rotation.x = l - u - (rl - ru); return l;
}

/** animals: [{ kind: 'cow'|'calf'|'deer', coat, horns, scale, garland, bell, seed }] */
export function buildHerd(animals, material = createHideMaterial(), name = 'vrindavan-herd') {
  const cache = new Map(), lods = [1, 2.1].map((c) => animals.map((a) => {
    const coat = typeof a.coat === 'string' ? COATS[a.coat] : a.coat, key = `${a.kind}|${a.coat}|${a.horns}|${Boolean(a.garland)}|${Boolean(a.bell)}|${c}`;
    let s = cache.get(key); if (!s) cache.set(key, (s = sculptQuad(a.kind, coat, c, mulberry32(7), a)));
    return { ...s, coat, seed: a.seed ?? 1, names: NAMES, parents: PARENT };
  }));
  const h = assemble(lods, null, material, name);
  const actors = animals.map((a, i) => new Beastling(h, i, a, lods[0][i].J));
  let lod = 0;
  const herd = {
    ...h, actors, material,
    get tris() { return h.geos[lod].index.count / 3; },
    /** Moves everyone; `eye` picks the detail level. */
    update(dt, t, eye) {
      let near = 1e9; const c = h.mesh.boundingSphere.center.set(0, 0, 0);
      for (const a of actors) { a.update(dt, t); c.x += a.x / actors.length; c.y += a.y / actors.length; c.z += a.z / actors.length; }
      let r = 0; for (const a of actors) { r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z)); if (eye) near = Math.min(near, Math.hypot(a.x - eye.x, a.z - eye.z)); }
      c.y += 0.8; h.mesh.boundingSphere.radius = r + 1.9;
      if (eye) { lod = near > 21 ? 1 : 0; h.mesh.geometry = h.geos[lod]; h.mesh.castShadow = near < 42; }
      return near;
    },
    dispose() { for (const g of h.geos) g.dispose(); h.mesh.skeleton.dispose(); },
  };
  return herd;
}

// One cow, calf or deer: grazes, looks up, chews, walks to a new place in its patch, lies down to rest.
class Beastling {
  constructor(h, i, spec, J) {
    const base = i * NAMES.length; this.n = {}; NAMES.forEach((nm, k) => (this.n[nm] = h.bones[base + k])); this.J = J; this.spec = spec; this.K = KINDS[spec.kind];
    this.rnd = mulberry32((spec.seed ?? i) * 977 + 13); this.scale = spec.scale ?? (spec.kind === 'calf' ? 0.58 : spec.kind === 'deer' ? 0.66 : 1.0);
    this.x = this.y = this.z = 0; this.yaw = 0; this.v = 0; this.phase = this.rnd(); this.g = 0; this.r = 0; this.look = 0; this.lookT = 0; this.ear = [0, 0]; this.earT = [1, 2.3]; this.state = 'stand'; this.timer = 2 + this.rnd() * 5; this.ground = () => 0; this.rest = false; this.target = null; this.gT = 0; this.rT = 0; this.pitch = 0;
    this.dim = {};
    for (const [k, f, hoof] of [['FR', 1, HOOF_F], ['FL', 1, HOOF_F], ['HR', -1, HOOF_H], ['HL', -1, HOOF_H]]) { const a = J[`${k}u`], b = J[`${k}l`], e = [a[0], hoof[0], hoof[1]]; this.dim[k] = { f, a, b, e, L1: Math.hypot(a[1] - b[1], a[2] - b[2]), L2: Math.hypot(b[1] - e[1], b[2] - e[2]), ru: Math.atan2(-(b[2] - a[2]), a[1] - b[1]), rl: Math.atan2(-(e[2] - b[2]), b[1] - e[1]) }; }
  }

  /** patch: { at: [x, z], r, ground(x, z), rest?: lies down, still?: never walks, face? } */
  settle({ at, yaw = 0, r = 0, ground, rest = false, still = false, follow = null }) { this.home = at; this.R = r; this.ground = ground || this.ground; this.x = at[0]; this.z = at[1]; this.y = this.ground(this.x, this.z); this.yaw = yaw; this.still = still || r < 0.5; this.lie = rest; this.follow = follow; if (rest) { this.state = 'rest'; this.r = this.rT = 1; } this.pose(0, 0); return this; }

  think() {
    const q = this.rnd();
    if (this.lie) { this.state = 'rest'; this.timer = 20; this.lookT = (q - 0.5) * 0.9; return; }
    if (this.state !== 'walk' && !this.still && q < 0.42) { const a = this.rnd() * TAU, d = Math.sqrt(this.rnd()) * this.R, c = this.follow ? [this.follow.x, this.follow.z] : this.home; this.target = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]; if (this.follow && Math.hypot(this.target[0] - this.follow.x, this.target[1] - this.follow.z) < 1.5) this.target[0] += 1.6; this.state = 'walk'; this.timer = 25; }
    else if (q < 0.8) { this.state = 'graze'; this.timer = 8 + this.rnd() * 14; } else { this.state = 'stand'; this.timer = 4 + this.rnd() * 7; this.lookT = (this.rnd() - 0.5) * 1.5; }
  }

  update(dt, t) {
    dt = Math.min(dt, 0.06); this.timer -= dt; if (this.timer <= 0) this.think();
    let want = 0;
    if (this.path) { const p = this.path; this.s = (this.s || 0) + this.v * dt; const a = p.at(this.s), ax = a[0], az = a[2], b = p.at(this.s + 0.6); this.x = ax; this.z = az; this.yaw += angleDelta(this.yaw, yawTo(b[0] - ax, b[2] - az)) * Math.min(1, dt * 2.2); want = this.pace || 0.7; this.state = 'walk'; this.v += (want - this.v) * Math.min(1, dt * 1.5); }
    else {
      if (this.state === 'walk') { const dx = this.target[0] - this.x, dz = this.target[1] - this.z, d = Math.hypot(dx, dz); if (d < 0.35) { this.state = 'graze'; this.timer = 7 + this.rnd() * 12; } else { const turn = angleDelta(this.yaw, yawTo(dx, dz)); this.yaw += clamp(turn, -0.7 * dt, 0.7 * dt); want = (this.K.deer ? 0.8 : 0.62) * this.scale ** 0.4 * (1 - 0.7 * sm(0.4, 1.3, Math.abs(turn))) * sm(0, 0.8, d); } }
      this.v += (want - this.v) * Math.min(1, dt * 1.8); this.x -= Math.sin(this.yaw) * this.v * dt; this.z -= Math.cos(this.yaw) * this.v * dt;
    }
    this.y = this.ground(this.x, this.z); this.pose(dt, t);
  }

  pose(dt, t) {
    const n = this.n, J = this.J, s = this.scale, K = this.K, seed = this.spec.seed ?? 1, k = (r) => 1 - Math.exp(-r * dt);
    this.gT = this.state === 'graze' ? 1 : 0; this.g += (this.gT - this.g) * k(1.1); this.r += ((this.lie ? 1 : 0) - this.r) * k(0.8); this.look += ((this.state === 'stand' || this.state === 'rest' ? this.lookT : 0) - this.look) * k(1.3);
    const g = sm(0, 1, this.g), L = this.r, w = sm(0.03, 0.3, this.v / s), stride = (K.deer ? 0.95 : 1.12) * s, duty = 0.66; this.phase += (this.v * dt) / stride;
    const ph = this.phase * TAU, breath = Math.sin(t * 1.25 + seed * 2) * 0.006, S = (stride * duty) / s / 2, drop = 0.55 * L, b = n.body;
    b.position.set(this.x, this.y + (J.body[1] - drop + Math.abs(Math.sin(ph * 2)) * 0.008 * w - 0.012) * s, this.z); b.scale.setScalar(s * (1 + breath * 0.5)); b.rotation.set(-0.045 * g, this.yaw, Math.sin(ph) * 0.018 * w + 0.07 * L, 'YXZ');
    // hooves
    const by = J.body[1] - drop, lean = -0.045 * g, cl = Math.cos(lean), sl = Math.sin(lean);
    for (const [key, off] of [['HL', 0], ['FL', 0.25], ['HR', 0.5], ['FR', 0.75]]) {
      const D = this.dim[key], p = (((this.phase + off) % 1) + 1) % 1; let z, y = 0;
      if (p < duty) z = lerp(-S, S, p / duty); else { const q = (p - duty) / (1 - duty); z = lerp(S, -S, q * q * (3 - 2 * q)); y = Math.sin(Math.PI * q) * 0.11; }
      const fold = D.f > 0, tz = D.e[2] + z * w, ty = D.e[1] + y * w - by;
      // (targets in the body's own frame: its lean undone; lying down, the legs fold beneath)
      let yy = ty * cl + (tz) * -sl * -1 * 0 + ty * 0, zz = tz; const ry = ty, rz = tz; yy = ry * cl + rz * sl; zz = rz * cl - ry * sl;
      if (L > 0.001) { yy = lerp(yy, -by + 0.07, L); zz = lerp(zz, fold ? D.a[2] + 0.12 : D.a[2] - 0.34, L); }
      limb(n[`${key}u`], n[`${key}l`], D.a[1] - J.body[1], D.a[2], yy, zz, D.L1, D.L2, D.f * (fold ? 1 : 1), D.ru, D.rl);
      n[`${key}u`].rotation.z = (key[1] === 'R' ? 1 : -1) * 0.16 * L;
    }
    // neck and head: down to the grass, up to look; the cud
    const chew = g > 0.6 || this.state === 'rest' || Math.sin(t * 0.12 + seed) > 0.1 ? 1 : 0, c = t * (g > 0.6 ? 7.2 : 5.4) + seed, nod = Math.sin(ph * 2 + 0.6) * 0.035 * w, dn = K.deer ? 1.42 : 0.92;
    const tear = g > 0.6 ? Math.max(0, Math.sin(t * 0.9 + seed)) * 0.09 : 0, sway = Math.sin(t * 0.33 + seed) * 0.22 * g;
    n.neck.rotation.set(-dn * g - nod - 0.12 * L + breath, this.look * 0.4 + sway, 0, 'YXZ'); n.neck2.rotation.set(-(K.deer ? 0.95 : 0.42) * g - nod * 0.5, this.look * 0.35 + sway * 0.5, 0, 'YXZ'); n.head.rotation.set((K.deer ? 0.95 : 0.3) * g + tear + 0.05 * Math.sin(t * 0.41 + seed) + 0.12 * L, this.look * 0.3, 0.05 * Math.sin(t * 0.27 + seed * 3), 'YXZ');
    n.jaw.rotation.set(chew * (0.05 + 0.05 * Math.sin(c)), chew * 0.07 * Math.cos(c), 0);
    // ears flick, the tail swats
    for (let e = 0; e < 2; e++) { this.earT[e] -= dt; if (this.earT[e] < 0) { this.earT[e] = 1.4 + this.rnd() * 4.5; this.ear[e] = 1; } this.ear[e] *= Math.exp(-6 * dt); const sd = e ? -1 : 1, f = this.ear[e] * Math.sin(t * 34) * 0.55, br = n[e ? 'earL' : 'earR']; br.rotation.set(0.1 * Math.sin(t * 0.7 + e + seed) + f * 0.4, sd * (0.12 * Math.sin(t * 0.5 + seed + e * 2)), sd * (0.08 + f + nod)); }
    const sw = Math.sin(t * 1.9 + seed) * (0.18 + 0.5 * sm(0.2, 0.9, Math.sin(t * 0.37 + seed * 5))); n.tail.rotation.set(0.05 + 0.5 * L * 0.2, 0, sw * 0.45); n.tail2.rotation.set(-0.05, 0, Math.sin(t * 1.9 + seed - 0.7) * Math.abs(sw) * 0.9); n.tail3.rotation.set(-0.04, 0, Math.sin(t * 1.9 + seed - 1.4) * Math.abs(sw) * 1.2);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// birds
// ---------------------------------------------------------------------------------------------------------------------
const SPOKES = 27, FAN = [1.42, 1.22, 1.02, 0.8, 0.58];
const BIRD_J = {
  peacock: { body: [0, 0.48, 0], neck: [0, 0.55, -0.15], neck2: [0, 0.74, -0.215], head: [0, 0.925, -0.2], tail: [0, 0.5, 0.17], wingR: [0.09, 0.53, -0.04], wingL: [-0.09, 0.53, -0.04], legR: [0.055, 0.4, 0.02], shinR: [0.06, 0.24, 0.035], legL: [-0.055, 0.4, 0.02], shinL: [-0.06, 0.24, 0.035] },
  swan: { body: [0, 0.16, 0], neck: [0, 0.22, -0.28], neck2: [0, 0.47, -0.37], head: [0, 0.72, -0.33], tail: [0, 0.2, 0.36], wingR: [0.13, 0.24, -0.08], wingL: [-0.13, 0.24, -0.08] },
};
BIRD_J.duck = { body: [0, 0.1, 0], neck: [0, 0.15, -0.15], neck2: [0, 0.23, -0.19], head: [0, 0.31, -0.185], tail: [0, 0.13, 0.2], wingR: [0.07, 0.16, -0.04], wingL: [-0.07, 0.16, -0.04] };
const BIRD_P = { body: null, neck: 'body', neck2: 'neck', head: 'neck2', tail: 'body', wingR: 'body', wingL: 'body', legR: 'body', shinR: 'legR', legL: 'body', shinL: 'legL' };
const spokeNames = Array.from({ length: SPOKES }, (_, i) => `s${i}`);

function vane(B, x0, y0, z0, len, w, bone, face, tilt) {
  // one train feather lying back along +z: a slim shaft and a card the shader cuts into barbs around its eye
  B.tube([[x0 * 0.15, y0, z0], [x0 * 0.7, y0, z0 + len * 0.5], [x0, y0, z0 + len]], (t) => 0.0024 * (1 - 0.7 * t), 4, lin('#cdbf98'), 8, bone);
  const n = 7, eye = z0 + len - 0.012;
  for (const f of [1, -1]) {
    const o = B.k.length;
    for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(z0 + len * 0.3, z0 + len + 0.055, t), hw = i === n ? 0.022 : w * (0.35 + 0.65 * sm(0.0, 0.6, t)), cx = lerp(x0 * 0.45, x0, t); for (const e of [-1, 0, 1]) { const id = B.v([cx + e * hw, y0 + f * 0.0012 + (e ? tilt : 0) * hw, z], [0, f, 0], [1, 1, 1], 6, bone); B.r[id * 3] = e * hw; B.r[id * 3 + 1] = z - eye; B.r[id * 3 + 2] = hw * (i === n ? 1 : 0.98); B.y[id] = f > 0 ? 1 : 0; } }
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = o + i * 3 + j, b = a + 3; if (f > 0) B.ix.push(a, b, b + 1, a, b + 1, a + 1); else B.ix.push(a, b + 1, b, a, a + 1, b + 1); }
  }
  void face;
}
class Plumed extends Beast { constructor() { super(); this.r = []; this.y = []; } v(p, n, c, k, w) { const i = super.v(p, n, c, k, w); this.r.push(...p); this.y.push(0); return i; } }

function sculptBird(kind, cellK) {
  const B = new Plumed(), cock = kind === 'peacock', J = BIRD_J[kind === 'peahen' ? 'peacock' : kind], P = [], add = (bone, a, b, ra, rb, o = {}) => P.push({ bone, a, b, ra, rb, ...o });
  if (cock || kind === 'peahen') {
    add('body', [0, 0.505, -0.09], [0, 0.48, 0.14], 0.113, 0.074, { sx: 0.92 }); add('body', [0, 0.47, -0.1], [0, 0.45, 0.03], 0.1, 0.085);
    add('neck', [0, 0.55, -0.14], J.neck2, 0.072, 0.04, { sx: 0.9 }); add('neck2', J.neck2, J.head, 0.04, 0.0285, { k: 0.02 }); add('head', [0, 0.945, -0.208], [0, 0.94, -0.245], 0.034, 0.024, { sx: 0.86, k: 0.02 });
    add('legR', [0.055, 0.42, 0.01], [0.06, 0.26, 0.03], 0.05, 0.019, { mir: true, k: 0.03 });
    const m = blobMesh(P, 0.0145 * cellK, 0.05), brown = lin('#8a6a48'), cream = lin(cock ? '#7d7061' : '#e8dcc4');
    B.blob(m, (p) => { const back = p[1] > 0.5 && p[2] > -0.06; if (p[1] < 0.4) return [cream, 8]; if (!cock) return p[1] > 0.6 && p[1] < 0.86 ? [lin('#3f6a4a'), 7] : [p[1] < 0.46 ? cream : brown, 8]; const fx = Math.abs(p[0]), fy = p[1] - 0.95; if (p[1] > 0.915 && fx > 0.015 && p[2] < -0.205 && (Math.abs(fy - 0.016) < 0.006 || Math.abs(fy + 0.013) < 0.007)) return [[0.8, 0.78, 0.72], 8]; void back; return [lin('#1c4cc0'), 7]; });
    if (cock) for (let i = 0; i < m.pos.length / 3; i++) if (m.pos[i * 3 + 1] > 0.5 && m.pos[i * 3 + 2] > -0.04) B.y[i] = 1; if (!cock) for (let i = 0; i < m.pos.length / 3; i++) B.y[i] = 1;
    // wings folded over the flanks: barred coverts, cinnamon primaries
    for (const s of [1, -1]) { const w = s > 0 ? 'wingR' : 'wingL'; B.ball([s * 0.088, 0.505, 0.03], [0.028, 0.068, 0.135], lin(cock ? '#d8c6a2' : '#9a7a54'), 8.001, w, 12, 9); for (let i = 0; i < 5; i++) B.leaf([[s * 0.1, 0.5 - i * 0.012, 0.06], [s * 0.1, 0.485 - i * 0.012, 0.15], [s * 0.085, 0.47 - i * 0.011, 0.24 - i * 0.012]], [0.02, 0.024, 0.008], [0, 1, 0.1], 0.15 * s, lin(cock ? '#b0612c' : '#6e5236'), lin('#6a3c1e'), w); }
    // beak, eyes, crest
    B.tube([[0, 0.943, -0.262], [0, 0.94, -0.285], [0, 0.93, -0.302]], (t) => 0.0088 * (1 - 0.8 * t), 7, lin('#6a6252'), 2, 'head');
    for (const s of [1, -1]) B.ball([s * 0.0262, 0.952, -0.232], [0.0045, 0.0062, 0.0062], lin('#140c08'), 3, 'head', 8, 6);
    for (let i = 0; i < 17; i++) { const a = (i / 16 - 0.5) * 1.7, b = [0, 0.972, -0.205 + i * 0.0006], t = [Math.sin(a) * 0.022, 0.972 + 0.056 * Math.cos(a * 0.6), -0.2 + Math.sin(a) * 0.044 + 0.012]; B.tube([b, t], 0.0008, 3, lin('#3a4a5a'), 8, 'head'); B.ball([t[0], t[1] + 0.003, t[2]], [0.0022, 0.0062, 0.0062], lin(cock ? '#1c6ac8' : '#5a6a4a'), 8, 'head', 6, 4); }
    // legs and toes
    const lg = lin('#8d8474');
    for (const s of [1, -1]) { const l = s > 0 ? 'legR' : 'legL', h = s > 0 ? 'shinR' : 'shinL'; B.tube([[s * 0.06, 0.29, 0.03], [s * 0.06, 0.24, 0.035], [s * 0.06, 0.12, 0.015], [s * 0.06, 0.02, 0.005]], (t) => 0.0088 - 0.002 * t, 7, lg, 2, (t) => (t < 0.35 ? l : h)); for (const a of [-0.45, 0, 0.45, Math.PI]) B.tube([[s * 0.06, 0.018, 0.005], [s * 0.06 + Math.sin(a) * 0.04, 0.012, 0.005 - Math.cos(a) * 0.04], [s * 0.06 + Math.sin(a) * 0.07, 0.003, 0.005 - Math.cos(a) * (a > 3 ? 0.035 : 0.075)]], (t) => 0.0062 * (1 - 0.6 * t), 5, lg, 2, h); }
    if (cock) {
      for (let i = 0; i < SPOKES; i++) FAN.forEach((len, j) => { const off = [0, 0.034, -0.034, 0.02, -0.018][j]; vane(B, off, 0.5 + j * 0.006, 0.16, len * (1 + 0.035 * Math.sin(i * 2.3 + j)), 0.058 - j * 0.003, `s${i}`, 1, 0.12 * (j % 2 ? 1 : -1)); });
      for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.3, d = [Math.sin(a), Math.cos(a)]; B.leaf([[d[0] * 0.03, 0.488, 0.16 + d[1] * 0.03], [d[0] * 0.2, 0.482, 0.16 + d[1] * 0.2], [d[0] * 0.38, 0.482, 0.16 + d[1] * 0.38]], [0.02, 0.04, 0.03], [d[1], 0, -d[0]], 0.1, lin('#8a7a62'), lin('#75664f'), 'tail'); }
    } else for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 0.5, d = [Math.sin(a), Math.cos(a)]; B.leaf([[d[0] * 0.03, 0.49 + i % 2 * 0.004, 0.14], [d[0] * 0.2, 0.46, 0.14 + d[1] * 0.19], [d[0] * 0.36, 0.42, 0.14 + d[1] * 0.35]], [0.02, 0.032, 0.022], [d[1], 0, -d[0]], 0.12, lin('#7a5e40'), lin('#5e4932'), 'tail'); }
  } else {
    const sw = kind === 'swan', white = lin(sw ? '#f2f0ea' : '#c4702c'), k = sw ? 1 : 0.62;
    if (sw) { add('body', [0, 0.135, -0.15], [0, 0.15, 0.16], 0.148, 0.13, { sx: 1.08 }); add('body', [0, 0.19, 0.14], [0, 0.265, 0.4], 0.1, 0.018, { k: 0.09 }); add('body', [0, 0.17, -0.22], J.neck, 0.105, 0.082, { k: 0.07 }); add('neck', [0, 0.21, -0.28], [0, 0.35, -0.37], 0.076, 0.045); add('neck', [0, 0.35, -0.37], J.neck2, 0.045, 0.036); add('neck2', J.neck2, [0, 0.62, -0.31], 0.036, 0.033); add('neck2', [0, 0.62, -0.31], [0, 0.71, -0.325], 0.033, 0.036); add('head', [0, 0.725, -0.335], [0, 0.715, -0.39], 0.044, 0.028, { sx: 0.85, k: 0.03 }); add('wingR', [0.12, 0.2, -0.1], [0.085, 0.275, 0.2], 0.088, 0.062, { sx: 0.62, mir: true, k: 0.04 }); add('wingR', [0.085, 0.275, 0.2], [0.05, 0.29, 0.35], 0.055, 0.014, { sx: 0.7, mir: true, k: 0.05 }); }
    else { add('body', [0, 0.095, -0.1], [0, 0.105, 0.12], 0.085, 0.066, { sx: 1.05 }); add('body', [0, 0.115, 0.1], [0, 0.14, 0.22], 0.05, 0.012); add('neck', [0, 0.14, -0.15], J.neck2, 0.05, 0.034); add('neck2', J.neck2, J.head, 0.033, 0.031); add('head', [0, 0.322, -0.19], [0, 0.315, -0.225], 0.034, 0.022, { sx: 0.88, k: 0.02 }); add('wingR', [0.06, 0.135, -0.05], [0.04, 0.15, 0.16], 0.045, 0.022, { sx: 0.7, mir: true, k: 0.02 }); }
    const m = blobMesh(P, (sw ? 0.019 : 0.0125) * cellK, 0.05 * k + 0.01);
    B.blob(m, (p) => { if (sw) { const f = p[2] > -0.1 && p[1] > 0.12 && Math.abs(p[0]) > 0.05; return [f ? mix(white, lin('#c9ccd0'), 0.28 + 0.28 * Math.sin(p[2] * 60 + p[1] * 40)) : mix(white, lin('#e6d9bd'), sm(0.55, 0.72, p[1]) * 0.35), 8]; } if (p[2] > 0.14) return [lin('#1c1a1a'), 8]; if (!sw && p[1] > 0.25) return [lin('#e2b076'), 8]; if (!sw && Math.abs(p[0]) > 0.05 && p[1] > 0.1 && p[2] > 0) return [lin('#e8dcc8'), 8]; return [white, 8]; });
    if (sw) { B.tube([[0, 0.715, -0.4], [0, 0.7, -0.44], [0, 0.688, -0.478]], (t) => 0.021 * (1 - 0.45 * t), 9, (t) => (t < 0.2 ? lin('#1a1614') : lin('#e8792a')), 2, 'head', 0.75); B.ball([0, 0.732, -0.402], [0.012, 0.012, 0.016], lin('#1a1614'), 2, 'head', 8, 6); for (const s of [1, -1]) B.ball([s * 0.031, 0.728, -0.362], [0.004, 0.006, 0.006], lin('#120c08'), 3, 'head', 8, 5); }
    else { B.tube([[0, 0.313, -0.24], [0, 0.306, -0.265], [0, 0.302, -0.288]], (t) => 0.0135 * (1 - 0.2 * t), 8, lin('#1c1a1a'), 2, 'head', 0.45); for (const s of [1, -1]) B.ball([s * 0.026, 0.327, -0.212], [0.003, 0.0045, 0.0045], lin('#120c08'), 3, 'head', 8, 5); }
  }
  const names = [...Object.keys(J), ...(cock ? spokeNames : [])], parents = { ...BIRD_P }, JJ = { ...J }; if (cock) for (const n of spokeNames) { parents[n] = 'tail'; JJ[n] = J.tail; }
  return { b: B, J: JJ, names, parents };
}

/** birds: [{ kind: 'peacock'|'peahen'|'swan'|'duck', seed, scale }] in one draw call. */
export function buildFlock(birds, material = createHideMaterial(), name = 'vrindavan-flock') {
  const cache = new Map(), lods = [1, 1.9].map((c) => birds.map((a) => { const k = `${a.kind}|${c}`; let q = cache.get(k); if (!q) cache.set(k, (q = sculptBird(a.kind, c))); return { ...q, seed: a.seed ?? 1, coat: a.kind === 'peacock' || a.kind === 'peahen' ? { patch: '#3c3024', amt: 0.55, frec: 0 } : { patch: '#ffffff', amt: 0 } }; }));
  const h = assemble(lods, null, material, name);
  // (feathers and iridescent plumage carry which face or part they are in the seed's slot)
  h.geos.forEach((g, l) => { let v = 0; for (const it of lods[l]) { for (let i = 0; i < it.b.k.length; i++, v++) if (it.b.k[i] > 5.5) g.attributes.aHide.setY(v, it.b.y[i]); } });
  let first = 0; const actors = birds.map((a, i) => { const it = lods[0][i], b = new Bird(h, first, a, it); first += it.names.length; return b; });
  return {
    ...h, actors, material,
    update(dt, t, eye) {
      let near = 1e9; const c = h.mesh.boundingSphere.center.set(0, 0, 0);
      for (const a of actors) { a.update(dt, t); c.x += a.x / actors.length; c.y += a.y / actors.length; c.z += a.z / actors.length; }
      let r = 0; for (const a of actors) { r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z)); if (eye) near = Math.min(near, Math.hypot(a.x - eye.x, a.z - eye.z)); }
      c.y += 0.6; h.mesh.boundingSphere.radius = r + 2.1; if (eye) { h.mesh.geometry = h.geos[near > 16 ? 1 : 0]; h.mesh.castShadow = near < 32; } return near;
    },
    dispose() { for (const g of h.geos) g.dispose(); h.mesh.skeleton.dispose(); },
  };
}

class Bird {
  constructor(h, first, spec, it) {
    this.n = {}; it.names.forEach((nm, k) => (this.n[nm] = h.bones[first + k])); this.J = it.J; this.spec = spec; this.kind = spec.kind; this.water = spec.kind === 'swan' || spec.kind === 'duck'; this.scale = spec.scale ?? (spec.kind === 'peahen' ? 0.82 : 1); this.rnd = mulberry32((spec.seed ?? 1) * 641 + 9);
    this.x = this.y = this.z = this.yaw = this.v = 0; this.phase = 0; this.fan = 0; this.fanV = 0; this.display = false; this.state = 'stand'; this.timer = 1 + this.rnd() * 6; this.peck = 0; this.call = 0; this.look = 0; this.lookT = 0; this.ground = () => 0; this.home = [0, 0]; this.R = 0; this.count = Math.floor(this.rnd() * 3); this.onCall = null;
  }

  settle({ at, yaw = 0, r = 0, ground, loop = null, displayFirst = false }) { this.home = at; this.R = r; this.ground = ground || this.ground; this.x = at[0]; this.z = at[1]; this.yaw = yaw; this.loop = loop; this.s = this.rnd() * 6; if (displayFirst) { this.display = true; this.fan = 1; this.state = 'display'; this.timer = 22; } this.y = this.ground(this.x, this.z); this.pose(0, 0); return this; }

  think() {
    const q = this.rnd(); this.display = false; this.count++;
    if (this.kind === 'peacock' && this.count % (this.eager ? 1 : 3) === 0) { this.state = 'display'; this.display = true; this.timer = 16 + this.rnd() * 10; return; }
    if (this.R > 0.6 && q < 0.5) { const a = this.rnd() * TAU, d = Math.sqrt(this.rnd()) * this.R; this.target = [this.home[0] + Math.cos(a) * d, this.home[1] + Math.sin(a) * d]; this.state = 'walk'; this.timer = 20; }
    else if (q < 0.8) { this.state = 'peck'; this.timer = 4 + this.rnd() * 5; } else { this.state = 'stand'; this.timer = 3 + this.rnd() * 5; this.lookT = (this.rnd() - 0.5) * 1.8; if (this.kind === 'peacock' && this.rnd() < 0.5) { this.call = 1; this.onCall?.(this); } }
  }

  update(dt, t) {
    dt = Math.min(dt, 0.06); let want = 0;
    if (this.water) {
      // drifting round the pond on a slow loop: an ellipse whose size breathes, so no two rounds are alike
      const [rx, rz] = this.loop || [2, 1.4], w = (this.kind === 'swan' ? 0.1 : 0.15) / Math.max(1, (rx + rz) / 3); this.s += dt * w * (0.75 + 0.5 * Math.sin(t * 0.13 + this.home[0]));
      const k = 0.82 + 0.18 * Math.sin(this.s * 0.7), nx = this.home[0] + Math.cos(this.s) * rx * k, nz = this.home[1] + Math.sin(this.s) * rz * k; const dx = nx - this.x, dz = nz - this.z, d = Math.hypot(dx, dz), v = Math.min(0.5, d * 2); this.v = v; if (d > 1e-3) { this.yaw += angleDelta(this.yaw, yawTo(dx, dz)) * Math.min(1, dt * 1.4); this.x += (dx / d) * v * dt; this.z += (dz / d) * v * dt; } this.y = this.ground(this.x, this.z);
      this.pose(dt, t); return;
    }
    this.timer -= dt; if (this.timer <= 0) this.think();
    if (this.state === 'walk') { const dx = this.target[0] - this.x, dz = this.target[1] - this.z, d = Math.hypot(dx, dz); if (d < 0.15) { this.state = 'peck'; this.timer = 3 + this.rnd() * 5; } else { const turn = angleDelta(this.yaw, yawTo(dx, dz)); this.yaw += clamp(turn, -1.1 * dt, 1.1 * dt); want = 0.42 * (1 - 0.7 * sm(0.4, 1.4, Math.abs(turn))); } }
    if (this.display) this.yaw += dt * 0.16 * Math.sin(t * 0.21 + this.home[0]);
    this.v += (want - this.v) * Math.min(1, dt * 3); this.x -= Math.sin(this.yaw) * this.v * dt; this.z -= Math.cos(this.yaw) * this.v * dt; this.y = this.ground(this.x, this.z); this.pose(dt, t);
  }

  pose(dt, t) {
    const n = this.n, s = this.scale, k = (r) => 1 - Math.exp(-r * dt), sd = this.spec.seed ?? 1;
    this.look += ((this.state === 'stand' ? this.lookT : 0) - this.look) * k(2.2); this.peck += ((this.state === 'peck' && Math.sin(t * 0.8 + sd) > -0.3 ? 1 : 0) - this.peck) * k(2.6);
    if (this.water) {
      const b = n.body, up = 0.012 * Math.sin(t * 1.1 + sd * 2); b.position.set(this.x, this.y + (this.J.body[1] - 0.05) * s + up, this.z); b.scale.setScalar(s); b.rotation.set(0.02 * Math.sin(t * 0.9 + sd), this.yaw, 0.03 * Math.sin(t * 0.7 + sd), 'YXZ');
      const dip = sm(0.93, 0.99, Math.sin(t * 0.17 + sd * 1.9)), nod = Math.sin(t * 0.6 + sd) * 0.05; n.neck.rotation.set(-0.9 * dip + nod, 0.2 * Math.sin(t * 0.3 + sd), 0); n.neck2.rotation.set(-0.9 * dip - nod, 0.25 * Math.sin(t * 0.23 + sd * 2), 0); n.head.rotation.set(0.5 * dip - 0.05, 0.3 * Math.sin(t * 0.41 + sd), 0); n.wingR.rotation.z = 0.04 * Math.sin(t * 0.8); n.wingL.rotation.z = -n.wingR.rotation.z; n.tail.rotation.y = 0.12 * Math.max(0, Math.sin(t * 0.5 + sd)) * Math.sin(t * 13); return;
    }
    const w = sm(0.02, 0.2, this.v), ph = this.phase * TAU, b = n.body; this.phase += (this.v * dt) / (0.42 * s);
    // the train springs up, overshoots and settles; folded it trails behind
    const F = this.display ? 1 : 0; this.fanV += ((F - this.fan) * 3.4 - this.fanV * 3.1) * dt; this.fan = clamp(this.fan + this.fanV * dt, 0, 1.06); const f = this.fan;
    b.position.set(this.x, this.y + (this.J.body[1] + Math.abs(Math.sin(ph)) * 0.012 * w) * s, this.z); b.scale.setScalar(s); b.rotation.set(0.12 * f - 0.05 * this.peck, this.yaw, Math.sin(ph) * 0.05 * w, 'YXZ');
    for (const [L, h, o] of [['legR', 'shinR', 0], ['legL', 'shinL', Math.PI]]) { const a = Math.sin(ph + o), l = Math.max(0, Math.cos(ph + o)); n[L].rotation.x = a * 0.42 * w + l * 0.35 * w - 0.12 * f + 0.05 * this.peck; n[h].rotation.x = -l * 0.95 * w; }
    // walking, the head holds still in the air and then darts forward
    const u = ((this.phase * 2) % 1 + 1) % 1, dart = w * (u < 0.6 ? 0.22 - 0.5 * (u / 0.6) : -0.28 + 0.5 * ((u - 0.6) / 0.4)); this.call = Math.max(0, this.call - dt * 0.5); const c = Math.sin(Math.PI * clamp(this.call, 0, 1));
    n.neck.rotation.set(-1.15 * this.peck - dart + 0.28 * f + 0.1 * c + 0.03 * Math.sin(t * 0.9 + sd), this.look * 0.35, 0, 'YXZ'); n.neck2.rotation.set(-1.0 * this.peck + dart * 0.6 - 0.12 * f - 0.1 * c, this.look * 0.35, 0, 'YXZ'); n.head.rotation.set(0.75 * this.peck + dart * 0.5 + 0.25 * c - 0.1 * f + 0.06 * Math.sin(t * 2.1 + sd), this.look * 0.3 + 0.1 * Math.sin(t * 0.7 + sd), 0, 'YXZ');
    n.wingR.rotation.set(0.3 * f, 0, -0.35 * f); n.wingL.rotation.set(0.3 * f, 0, 0.35 * f);
    const e = sm(0, 1, clamp(f, 0, 1)), shiver = this.display && f > 0.85 ? sm(0.1, 0.6, Math.sin(t * 0.55 + sd)) : 0; n.tail.rotation.set(lerp(0.25, -1.72, e) + 0.02 * Math.sin(t * 0.8), 0, 0);
    if (n.s0) for (let i = 0; i < SPOKES; i++) { const q = (i / (SPOKES - 1)) * 2 - 1; n[spokeNames[i]].rotation.set(shiver * 0.016 * Math.sin(t * 46 + i * 1.7) + 0.02 * e * Math.sin(t * 0.9 + i * 0.4) + (1 - e) * 0.075 * q * q, q * lerp(0.075, 1.62, e) + shiver * 0.008 * Math.sin(t * 41 + i * 2.3), -q * 1.15 * (1 - e)); }
  }
}
