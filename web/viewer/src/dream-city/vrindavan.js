// Dream Lake City — Vrindavan Dham: Shri Radha-Krishna Mandir & sacred garden precinct (world module).
//
// Everything is laid out from spec.dream.vrindavan (floorforge/dream_lake_city_layout.py::_vrindavan): the torana gate,
// the processional paving, Kamal Kund (stepped lotus tank), the west-facing Nagara mandir on its jagati, the Yamuna
// ghat on Lago Brienz, the kadamba / champa groves, tulsi vrindavan, jhula, gau-seva meadow and the peacocks.
//
// Draw-call plan: all architecture is baked into a handful of static vertex-coloured MeshStandardMaterial meshes
// (marble, sandstone, brass, garden, plumage) that the engine folds into its shared static draws. Only the kund water,
// lamp glow, flames, bells, floating diyas, the pennant and the swing are separate (7 draws, in the `live` sub-group).
// Geometry is authored in plan metres (x east, y north, z up) and emitted in scene space (x, z, -y).
//
// The altar is deliberately aniconic: a marble simhasan with a flute, peacock feathers, garlands, lamps and a radiant
// aureole — no sculpted figures.
import * as THREE from 'three';
import { s2t } from '../lake-city/geo.js';
import { mulberry32 } from '../util.js';

const TAU = Math.PI * 2;
const PAVE = 0.035;               // paving lift above the levelled terrain pad (the pad mesh is 3 m coarse)
const LIT = { day: 0, overcast: 0.1, golden: 0.42, sunset: 0.78, dusk: 1, night: 1, aurora: 1 };

// ---- colour helpers (sRGB hex -> linear rgb triplets) ----------------------------------------------------------------
const _c = new THREE.Color();
const _hex = new Map();
function C(hex, k = 1) {
  let c = _hex.get(hex);
  if (!c) { _c.set(hex); c = [_c.r, _c.g, _c.b]; _hex.set(hex, c); }
  return k === 1 ? c : [c[0] * k, c[1] * k, c[2] * k];
}
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hash3 = (x, y, z) => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return h - Math.floor(h); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth01 = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };

const PAL = {
  marble: C('#efe9dd'), marbleWarm: C('#ebdfca'), marbleCool: C('#dfe2e4'), marbleShade: C('#cfc6b4'), marbleDeep: C('#b9b0a0'),
  pink: C('#cc9a7b'), pinkLight: C('#dcb297'), pinkDeep: C('#b07c5e'), red: C('#a45a3f'), redDeep: C('#8a4631'),
  buff: C('#d6ba8c'), buffLight: C('#e2cba2'), buffDeep: C('#bfa278'), grey: C('#a39c8f'), greyDeep: C('#7d776b'),
  moss: C('#5f6b4c'), bed: C('#3f5a52'),
  brass: C('#d9ab4a'), gold: C('#f0c45a'), bronze: C('#8a6a3a'), copper: C('#b9773f'), iron: C('#3b352e'),
  saffron: C('#f0861a'), marigold: C('#f29a1f'), marigoldY: C('#f7c540'), rose: C('#d4476a'), roseLight: C('#f0a0b6'),
  jasmine: C('#f6f1e4'), lotus: C('#f3a6c0'), lotusPale: C('#fbe3ec'), royal: C('#243f9a'), maroon: C('#7c2436'),
  leaf: C('#3b7040'), leafDark: C('#27502d'), leafLight: C('#5a8f4a'), tulsi: C('#4f7d48'), pad: C('#3f7a4a'), padDark: C('#2f633c'),
  wood: C('#6b4a2e'), woodDark: C('#4a3220'), thatch: C('#b89a5a'), thatchDark: C('#93793f'), hay: C('#d9bd6a'), clay: C('#a8623f'),
  cow: C('#ece6da'), cowShade: C('#cfc5b2'), muzzle: C('#7a6052'), horn: C('#9a8a70'), hoof: C('#3a3028'), eye: C('#16120f'),
  pBlue: C('#1746c8'), pTeal: C('#12908f'), pGreen: C('#1f8a4e'), pBronze: C('#9a7a2c'), pEye: C('#10226e'), pWing: C('#8a7a62'),
  pWingDark: C('#4f4436'), pWhite: C('#efece4'), pLeg: C('#8f8672'),
  flame: C('#ffb347'), glow: C('#ffcf8a'), glowDeep: C('#ff9d3a'),
};

// ---- local frame: every helper authors geometry in a local plan frame (origin, yaw about +z, uniform scale) -----------
class Frame {
  constructor() { this.set(0, 0, 0, 0, 1); }
  set(ox, oy, oz = 0, yaw = 0, k = 1) { this.ox = ox; this.oy = oy; this.oz = oz; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.k = k; this.yaw = yaw; return this; }
  reset() { return this.set(0, 0, 0, 0, 1); }
  x(lx, ly) { return this.ox + (lx * this.c - ly * this.s) * this.k; }
  y(lx, ly) { return this.oy + (lx * this.s + ly * this.c) * this.k; }
  z(lz) { return this.oz + lz * this.k; }
}

// ---- vertex-coloured mesh builder ---------------------------------------------------------------------------------------
class Mesher {
  constructor(frame, jitter = 0.03) {
    this.f = frame; this.pos = []; this.nor = []; this.col = []; this.idx = []; this.n = 0; this.jit = jitter;
    this._ico = null; this._ico0 = null;
  }

  vert(x, y, z, nx, ny, nz, c, k = 1) {
    const f = this.f;
    this.pos.push(f.ox + (x * f.c - y * f.s) * f.k, f.oz + z * f.k, -(f.oy + (x * f.s + y * f.c) * f.k));
    this.nor.push(nx * f.c - ny * f.s, nz, -(nx * f.s + ny * f.c));
    this.col.push(c[0] * k, c[1] * k, c[2] * k);
    return this.n++;
  }

  // Flat quad, counter-clockwise seen from outside; col shades a,b and colTop shades c,d (cheap contact shading).
  quad(a, b, c, d, col, colTop = col) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
    const vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const j = this.jit ? 1 + (hash3(a[0] + c[0], a[1] + c[1], a[2] + c[2]) - 0.5) * 2 * this.jit : 1;
    const i = this.vert(a[0], a[1], a[2], nx, ny, nz, col, j);
    this.vert(b[0], b[1], b[2], nx, ny, nz, col, j);
    this.vert(c[0], c[1], c[2], nx, ny, nz, colTop, j);
    this.vert(d[0], d[1], d[2], nx, ny, nz, colTop, j);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  quad2(a, b, c, d, col, colBack = col) { this.quad(a, b, c, d, col); this.quad(d, c, b, a, colBack); }

  tri(a, b, c, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const i = this.vert(a[0], a[1], a[2], nx, ny, nz, col);
    this.vert(b[0], b[1], b[2], nx, ny, nz, col);
    this.vert(c[0], c[1], c[2], nx, ny, nz, col);
    this.idx.push(i, i + 1, i + 2);
  }

  tri2(a, b, c, col, colBack = col) { this.tri(a, b, c, col); this.tri(c, b, a, colBack); }

  // Axis-aligned box (local frame). ao darkens the bottom edge of the side faces.
  box(x0, y0, z0, x1, y1, z1, col, { top = true, bottom = false, ao = 0, sides = 'nesw', topCol = col } = {}) {
    const lo = ao ? mul(col, 1 - ao) : col;
    if (sides.includes('s')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], lo, col);
    if (sides.includes('e')) this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], lo, col);
    if (sides.includes('n')) this.quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], lo, col);
    if (sides.includes('w')) this.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], lo, col);
    if (top) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], topCol);
    if (bottom) this.quad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], lo);
  }

  // Centred box with its own yaw.
  obox(cx, cy, hx, hy, z0, z1, yaw, col, opts = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const p = (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
    this.prism([p(-hx, -hy), p(hx, -hy), p(hx, hy), p(-hx, hy)], z0, z1, col, opts);
  }

  // Convex polygon prism (pts counter-clockwise).
  prism(pts, z0, z1, col, { top = true, bottom = false, ao = 0, topCol = col, taper = 1 } = {}) {
    const n = pts.length;
    const lo = ao ? mul(col, 1 - ao) : col;
    let mx = 0, my = 0;
    for (const p of pts) { mx += p[0] / n; my += p[1] / n; }
    const tp = taper === 1 ? pts : pts.map((p) => [mx + (p[0] - mx) * taper, my + (p[1] - my) * taper]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.quad([pts[i][0], pts[i][1], z0], [pts[j][0], pts[j][1], z0], [tp[j][0], tp[j][1], z1], [tp[i][0], tp[i][1], z1], lo, col);
    }
    if (top) for (let i = 1; i < n - 1; i++) this.tri([tp[0][0], tp[0][1], z1], [tp[i][0], tp[i][1], z1], [tp[i + 1][0], tp[i + 1][1], z1], topCol);
    if (bottom) for (let i = 1; i < n - 1; i++) this.tri([pts[0][0], pts[0][1], z0], [pts[i + 1][0], pts[i + 1][1], z0], [pts[i][0], pts[i][1], z0], lo);
  }

  // Surface of revolution about the vertical axis through (cx, cy). prof = [[r, z], ...] bottom to top.
  // col: rgb or (ringIndex) => rgb. seg <= 8 is faceted (flat normals) unless smooth is forced.
  lathe(cx, cy, prof, seg, col, { phase = 0, smooth = seg > 8, inside = false, rib = null, sy = 1, capTop = false, capBottom = false } = {}) {
    const colAt = typeof col === 'function' ? col : () => col;
    const rr = (r, a) => (rib ? r * (1 + rib.amp * Math.cos(rib.n * a)) : r);
    if (!smooth) {
      for (let i = 0; i < prof.length - 1; i++) {
        const [r0, z0] = prof[i], [r1, z1] = prof[i + 1];
        const c0 = colAt(i), c1 = colAt(i + 1);
        for (let j = 0; j < seg; j++) {
          const a0 = phase + (j / seg) * TAU, a1 = phase + ((j + 1) / seg) * TAU;
          const A = [cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0 * sy, z0], B = [cx + Math.cos(a1) * r0, cy + Math.sin(a1) * r0 * sy, z0];
          const Cc = [cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1 * sy, z1], D = [cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1 * sy, z1];
          if (inside) this.quad(B, A, D, Cc, c0, c1); else this.quad(A, B, Cc, D, c0, c1);
        }
      }
    } else {
      const base = this.n;
      const np = prof.length;
      for (let i = 0; i < np; i++) {
        const p0 = prof[Math.max(0, i - 1)], p1 = prof[Math.min(np - 1, i + 1)];
        let tr = p1[0] - p0[0], tz = p1[1] - p0[1];
        const tl = Math.hypot(tr, tz) || 1;
        tr /= tl; tz /= tl;
        const sgn = inside ? -1 : 1;
        const c = colAt(i);
        for (let j = 0; j <= seg; j++) {
          const a = phase + (j / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          const r = rr(prof[i][0], a);
          this.vert(cx + ca * r, cy + sa * r * sy, prof[i][1], ca * tz * sgn, sa * tz * sgn, -tr * sgn, c);
        }
      }
      for (let i = 0; i < np - 1; i++) for (let j = 0; j < seg; j++) {
        const a = base + i * (seg + 1) + j, b = a + 1, d = a + seg + 1, c = d + 1;
        if (inside) this.idx.push(a, c, b, a, d, c); else this.idx.push(a, b, c, a, c, d);
      }
    }
    const cap = (i, up) => {
      const [r, z] = prof[i];
      if (r < 1e-4) return;
      const c = colAt(i);
      const o = this.vert(cx, cy, z, 0, 0, up ? 1 : -1, c);
      for (let j = 0; j <= seg; j++) {
        const a = phase + (j / seg) * TAU;
        this.vert(cx + Math.cos(a) * rr(r, a), cy + Math.sin(a) * rr(r, a) * sy, z, 0, 0, up ? 1 : -1, c);
      }
      for (let j = 0; j < seg; j++) { if (up) this.idx.push(o, o + 1 + j, o + 2 + j); else this.idx.push(o, o + 2 + j, o + 1 + j); }
    };
    if (capTop) cap(prof.length - 1, !inside);
    if (capBottom) cap(0, inside);
  }

  // Sweep a vertical profile [[offset, z], ...] along a plan polyline; the outside is on the right of the travel
  // direction (so a counter-clockwise outline faces outward). Corners are mitred. col: rgb | rgb[] | (i) => rgb per
  // profile segment. seg > 0 splits long runs into blocks (each gets its own tone jitter).
  sweep(pts, prof, col, { closed = false, seg = 0, capA = false, capB = false } = {}) {
    const n = pts.length;
    const colAt = typeof col === 'function' ? col : (Array.isArray(col[0]) ? (i) => col[Math.min(i, col.length - 1)] : () => col);
    const mit = [];
    for (let k = 0; k < n; k++) {
      const prev = closed ? pts[(k + n - 1) % n] : pts[Math.max(0, k - 1)];
      const next = closed ? pts[(k + 1) % n] : pts[Math.min(n - 1, k + 1)];
      const cur = pts[k];
      let n1x = cur[1] - prev[1], n1y = -(cur[0] - prev[0]);
      let n2x = next[1] - cur[1], n2y = -(next[0] - cur[0]);
      const l1 = Math.hypot(n1x, n1y), l2 = Math.hypot(n2x, n2y);
      if (l1 < 1e-9) { n1x = n2x / l2; n1y = n2y / l2; } else { n1x /= l1; n1y /= l1; }
      if (l2 < 1e-9) { n2x = n1x; n2y = n1y; } else { n2x /= l2; n2y /= l2; }
      const d = 1 + n1x * n2x + n1y * n2y;
      mit.push([(n1x + n2x) / Math.max(0.2, d), (n1y + n2y) / Math.max(0.2, d)]);
    }
    const edges = closed ? n : n - 1;
    for (let k = 0; k < edges; k++) {
      const k1 = (k + 1) % n;
      const A = pts[k], B = pts[k1], mA = mit[k], mB = mit[k1];
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const parts = seg > 0 ? Math.max(1, Math.round(len / seg)) : 1;
      for (let i = 0; i < prof.length - 1; i++) {
        const [o0, z0] = prof[i], [o1, z1] = prof[i + 1];
        const c = colAt(i);
        const a = [A[0] + mA[0] * o0, A[1] + mA[1] * o0], b = [B[0] + mB[0] * o0, B[1] + mB[1] * o0];
        const dd = [A[0] + mA[0] * o1, A[1] + mA[1] * o1], cc = [B[0] + mB[0] * o1, B[1] + mB[1] * o1];
        for (let s = 0; s < parts; s++) {
          const t0 = s / parts, t1 = (s + 1) / parts;
          this.quad(
            [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0, z0], [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1, z0],
            [dd[0] + (cc[0] - dd[0]) * t1, dd[1] + (cc[1] - dd[1]) * t1, z1], [dd[0] + (cc[0] - dd[0]) * t0, dd[1] + (cc[1] - dd[1]) * t0, z1], c);
        }
      }
    }
    // flat end caps for open sweeps (profile silhouette back to the path line)
    const cap = (k, flip) => {
      const P = pts[k], m = mit[k];
      for (let i = 0; i < prof.length - 1; i++) {
        const [o0, z0] = prof[i], [o1, z1] = prof[i + 1];
        if (Math.abs(z1 - z0) < 1e-6) continue;
        const a = [P[0] + m[0] * o0, P[1] + m[1] * o0, z0], b = [P[0], P[1], z0], c = [P[0], P[1], z1], d = [P[0] + m[0] * o1, P[1] + m[1] * o1, z1];
        if (flip) this.quad(a, b, c, d, colAt(i)); else this.quad(b, a, d, c, colAt(i));
      }
    };
    if (capA && !closed) cap(0, false);
    if (capB && !closed) cap(n - 1, true);
  }

  rectSweep(cx, cy, hx, hy, prof, col, opts = {}) {
    this.sweep([[cx - hx, cy - hy], [cx + hx, cy - hy], [cx + hx, cy + hy], [cx - hx, cy + hy]], prof, col, { ...opts, closed: true });
  }

  // Scale a closed plan polygon (unit size, counter-clockwise) along [[scale, z], ...] — spires and stepped roofs.
  polySweep(cx, cy, poly, prof, col) {
    const colAt = typeof col === 'function' ? col : () => col;
    const n = poly.length;
    for (let i = 0; i < prof.length - 1; i++) {
      const [s0, z0] = prof[i], [s1, z1] = prof[i + 1];
      for (let e = 0; e < n; e++) {
        const p = poly[e], q = poly[(e + 1) % n];
        this.quad([cx + p[0] * s0, cy + p[1] * s0, z0], [cx + q[0] * s0, cy + q[1] * s0, z0], [cx + q[0] * s1, cy + q[1] * s1, z1], [cx + p[0] * s1, cy + p[1] * s1, z1], colAt(i, e));
      }
    }
  }

  // Tube along a 3D polyline. radius: number | (t) => number | (t) => [side, up]. col: rgb | (t, i) => rgb.
  tube(pts, radius, seg, col, { caps = true } = {}) {
    const n = pts.length;
    const rAt = typeof radius === 'function' ? radius : () => radius;
    const colAt = typeof col === 'function' ? col : () => col;
    const base = this.n;
    for (let i = 0; i < n; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(n - 1, i + 1)], p = pts[i];
      let tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      // side = t x up (falls back to +x for near-vertical runs)
      let sx, sy, sz;
      if (Math.abs(tz) > 0.96) { sx = 0; sy = tz > 0 ? -1 : 1; sz = 0; const d = sx * tx + sy * ty; sx -= tx * d; sy -= ty * d; sz -= tz * d; } else { sx = ty; sy = -tx; sz = 0; }
      const sl = Math.hypot(sx, sy, sz) || 1;
      sx /= sl; sy /= sl; sz /= sl;
      const ux = sy * tz - sz * ty, uy = sz * tx - sx * tz, uz = sx * ty - sy * tx;
      const t = n > 1 ? i / (n - 1) : 0;
      const r = rAt(t);
      const rs = Array.isArray(r) ? r[0] : r, ru = Array.isArray(r) ? r[1] : r;
      const c = colAt(t, i);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        this.vert(p[0] + sx * ca * rs + ux * sa * ru, p[1] + sy * ca * rs + uy * sa * ru, p[2] + sz * ca * rs + uz * sa * ru,
          sx * ca + ux * sa, sy * ca + uy * sa, sz * ca + uz * sa, c);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j, b = a + 1, d = a + seg + 1, c = d + 1;
      this.idx.push(a, d, c, a, c, b);
    }
    if (caps) {
      for (const [i, dir] of [[0, -1], [n - 1, 1]]) {
        const p = pts[i], q = pts[i === 0 ? 1 : n - 2];
        let tx = (p[0] - q[0]), ty = (p[1] - q[1]), tz = (p[2] - q[2]);
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        const ring = base + i * (seg + 1);
        const c = [this.col[ring * 3], this.col[ring * 3 + 1], this.col[ring * 3 + 2]];
        // cap centre in already-transformed space: average the ring
        let px = 0, py = 0, pz = 0;
        for (let j = 0; j < seg; j++) { px += this.pos[(ring + j) * 3]; py += this.pos[(ring + j) * 3 + 1]; pz += this.pos[(ring + j) * 3 + 2]; }
        const f = this.f;
        const o = this.n++;
        this.pos.push(px / seg, py / seg, pz / seg);
        this.nor.push(tx * f.c - ty * f.s, tz, -(tx * f.s + ty * f.c));
        this.col.push(c[0], c[1], c[2]);
        for (let j = 0; j < seg; j++) { if (dir > 0) this.idx.push(o, ring + j + 1, ring + j); else this.idx.push(o, ring + j, ring + j + 1); }
      }
    }
  }

  // Lumpy ellipsoid (foliage, flower heads, soft forms).
  blob(x, y, z, rx, ry, rz, col, { detail = 1, lump = 0.12, shade = 0.3, seed = 0 } = {}) {
    if (!this._ico) { this._ico = new THREE.IcosahedronGeometry(1, 1); this._ico0 = new THREE.IcosahedronGeometry(1, 0); }
    const p = (detail ? this._ico : this._ico0).attributes.position;
    const base = this.n;
    const ph = seed + x * 1.7 + y * 2.3;
    for (let i = 0; i < p.count; i++) {
      const nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i);
      const k = 1 + lump * Math.sin(nx * 5.1 + ph) * Math.cos(nz * 4.3 + ny * 3.7 + ph);
      // icosahedron axes: (x, y-up, z) -> plan (x, z, y)
      this.vert(x + nx * rx * k, y + nz * ry * k, z + ny * rz * k, nx, nz, ny, col, 1 - shade + shade * (0.5 + 0.5 * ny));
    }
    for (let i = 0; i < p.count; i += 3) this.idx.push(base + i, base + i + 2, base + i + 1);
  }

  disc(cx, cy, z, r, seg, col, { rim = col, phase = 0 } = {}) {
    const o = this.vert(cx, cy, z, 0, 0, 1, col);
    for (let j = 0; j <= seg; j++) { const a = phase + (j / seg) * TAU; this.vert(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z, 0, 0, 1, rim); }
    for (let j = 0; j < seg; j++) this.idx.push(o, o + 1 + j, o + 2 + j);
  }

  get tris() { return this.idx.length / 3; }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.idx);
    this._ico?.dispose(); this._ico0?.dispose();
    this.pos = this.nor = this.col = this.idx = null;
    return geo;
  }
}

// ---- collision builder (position-only triangles in scene space; shares the local frame) ---------------------------------
class Colliders {
  constructor(frame) { this.f = frame; this.walk = []; this.obst = []; }
  _p(arr, p) { const f = this.f; arr.push(f.x(p[0], p[1]), f.z(p[2]), -f.y(p[0], p[1])); }
  _quad(arr, a, b, c, d) { for (const p of [a, b, c, a, c, d]) this._p(arr, p); }
  // counter-clockwise seen from above (the walker only stands on up-facing triangles)
  walkQuad(a, b, c, d) { this._quad(this.walk, a, b, c, d); }
  walkRect(x0, y0, x1, y1, z) { this.walkQuad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]); }
  wall(ax, ay, bx, by, z0, z1) { this._quad(this.obst, [ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1]); }
  box(x0, y0, x1, y1, z0, z1) { this.wall(x0, y0, x1, y0, z0, z1); this.wall(x1, y0, x1, y1, z0, z1); this.wall(x1, y1, x0, y1, z0, z1); this.wall(x0, y1, x0, y0, z0, z1); }
  post(x, y, r, z0, z1) { this.box(x - r, y - r, x + r, y + r, z0, z1); }
  obox(cx, cy, hx, hy, yaw, z0, z1) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const p = (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
    const q = [p(-hx, -hy), p(hx, -hy), p(hx, hy), p(-hx, hy)];
    for (let i = 0; i < 4; i++) this.wall(q[i][0], q[i][1], q[(i + 1) % 4][0], q[(i + 1) % 4][1], z0, z1);
  }
  path(pts, z0, z1, closed = false) {
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.wall(a[0], a[1], b[0], b[1], z0, z1); }
  }
  geo(arr) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    return g;
  }
}

// Rendered terrain mesh height (engine lattice, heightAt at the vertices, a->d diagonal) cached over the precinct,
// so masonry can be fitted above the real 3 m coarse triangles instead of the analytic height field.
function makeTerrainCache(sampler, x0, y0, x1, y1) {
  const GX0 = -392, GY0 = -364, DX = 784 / 262, DY = 628 / 212;
  const i0 = Math.floor((x0 - GX0) / DX), i1 = Math.ceil((x1 - GX0) / DX);
  const j0 = Math.floor((y0 - GY0) / DY), j1 = Math.ceil((y1 - GY0) / DY);
  const nx = i1 - i0 + 1, ny = j1 - j0 + 1;
  const h = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = sampler.heightAt(GX0 + (i0 + i) * DX, GY0 + (j0 + j) * DY);
  return (x, y) => {
    const u = clamp((x - GX0) / DX - i0, 0, nx - 1.000001), v = clamp((y - GY0) / DY - j0, 0, ny - 1.000001);
    const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
    const za = h[iy * nx + ix], zb = h[iy * nx + ix + 1], zc = h[(iy + 1) * nx + ix], zd = h[(iy + 1) * nx + ix + 1];
    return fx >= fy ? za + (zb - za) * fx + (zd - zb) * fy : za + (zd - zc) * fx + (zc - za) * fy;
  };
}

// ---- architectural vocabulary ---------------------------------------------------------------------------------------------
function domeProfile(r, h, n = 8, bulge = 0.06, z0 = 0) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI / 2;
    out.push([Math.max(0, r * (Math.cos(a) + bulge * Math.sin(2 * a))), z0 + h * Math.pow(Math.sin(a), 0.92)]);
  }
  return out;
}

// Brass kalash finial; returns the z of its tip.
function kalash(B, x, y, z, s = 1, col = PAL.gold) {
  const p = [[0.30, 0], [0.34, 0.04], [0.30, 0.08], [0.15, 0.13], [0.33, 0.26], [0.40, 0.38], [0.33, 0.50], [0.15, 0.58], [0.23, 0.62], [0.23, 0.65],
    [0.10, 0.68], [0.15, 0.78], [0.10, 0.88], [0.0, 1.0]].map(([r, h]) => [r * s, z + h * s]);
  B.lathe(x, y, p, s > 0.6 ? 14 : 9, col, { smooth: true });
  return z + s;
}

// Ribbed amalaka disc; returns its top z.
function amalaka(M, x, y, z, R, col = PAL.marble, seg = 24) {
  const p = [[0.52, 0], [0.9, 0.1], [1.0, 0.28], [0.9, 0.46], [0.52, 0.56]].map(([r, h]) => [r * R, z + h * R]);
  M.lathe(x, y, p, seg, (i) => (i === 2 ? col : mul(col, 0.92)), { smooth: true, rib: { n: seg / 2, amp: 0.075 }, capTop: true, capBottom: true });
  return z + 0.56 * R;
}

// Carved mandapa column: square plinth, octagonal lower shaft, banded round upper shaft, vase capital, roll brackets.
function column(M, x, y, z0, h, { r = 0.23, col = PAL.marble, brackets = true } = {}) {
  const cB = mul(col, 0.93), cT = PAL.marbleWarm;
  const w = r * 1.5;
  M.box(x - w, y - w, z0, x + w, y + w, z0 + 0.16, cB, { ao: 0.14 });
  M.box(x - w * 0.86, y - w * 0.86, z0 + 0.16, x + w * 0.86, y + w * 0.86, z0 + 0.26, col);
  const zb = z0 + 0.26;
  const ph = TAU / 16;
  M.lathe(x, y, [[r * 1.42, zb], [r * 1.52, zb + 0.05], [r * 1.3, zb + 0.10], [r * 1.38, zb + 0.14], [r * 1.12, zb + 0.2]], 8, col, { phase: ph });
  const z1 = zb + 0.2, z3 = z0 + h - 0.62, z2 = z1 + (z3 - z1) * 0.4;
  M.lathe(x, y, [[r * 1.12, z1], [r * 1.08, z2]], 8, (i) => (i ? col : cB), { phase: ph });
  M.lathe(x, y, [[r * 1.08, z2], [r * 1.26, z2 + 0.04], [r * 1.26, z2 + 0.09], [r, z2 + 0.13], [r * 0.95, z3 - 0.36], [r * 1.1, z3 - 0.33],
    [r * 1.1, z3 - 0.29], [r * 0.93, z3 - 0.26], [r * 0.91, z3 - 0.06], [r, z3]], 12, (i) => (i === 1 || i === 2 || i === 5 || i === 6 ? cT : col));
  M.lathe(x, y, [[r, z3], [r * 1.36, z3 + 0.10], [r * 1.48, z3 + 0.2], [r * 1.2, z3 + 0.30], [r * 1.32, z3 + 0.34]], 12, (i) => (i === 2 ? cT : col));
  const a = r * 1.62;
  M.box(x - a, y - a, z3 + 0.34, x + a, y + a, z3 + 0.46, col, { bottom: true });
  if (brackets) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const bw = 0.13;
      for (const [e, zA, zB] of [[0.36, z3 + 0.46, z3 + 0.54], [0.54, z3 + 0.54, z3 + 0.62]]) {
        const x0 = dx ? Math.min(x, x + dx * e) : x - bw, x1 = dx ? Math.max(x, x + dx * e) : x + bw;
        const y0 = dy ? Math.min(y, y + dy * e) : y - bw, y1 = dy ? Math.max(y, y + dy * e) : y + bw;
        M.box(x0, y0, zA, x1, y1, zB, e > 0.4 ? col : cB, { bottom: true, top: false });
      }
    }
  }
}

// Slim kiosk column (octagonal).
function slimColumn(M, x, y, z0, h, r, col) {
  M.lathe(x, y, [[r * 1.7, z0], [r * 1.7, z0 + 0.1], [r * 1.1, z0 + 0.17], [r, z0 + h - 0.24], [r * 1.4, z0 + h - 0.17], [r * 1.1, z0 + h - 0.1],
    [r * 1.8, z0 + h - 0.04], [r * 1.8, z0 + h]], 8, (i) => (i < 2 || i > 5 ? mul(col, 0.93) : col), { phase: TAU / 16 });
}

// Multifoil (cusped) arch panel spanning a..b: solid above the scalloped intrados up to zTop.
function cuspArch(M, ax, ay, bx, by, zSpring, zTop, thick, col, { n = 7, rise = 0.8, depth = 0.1, trim = null, trimW = 0.07, soffit = null } = {}) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
  const px = dy / len, py = -dx / len, h = thick / 2;
  const S = n * 6;
  const zb = (s) => {
    const t = Math.abs(2 * s - 1);
    return Math.min(zTop - 0.03, zSpring + rise * Math.pow(1 - Math.pow(t, 2.3), 0.62) + depth * (Math.abs(Math.sin(Math.PI * n * s)) - 1));
  };
  const sc = soffit || mul(col, 0.86);
  let x0 = ax, y0 = ay, z0 = zb(0);
  for (let i = 1; i <= S; i++) {
    const s = i / S, x = ax + dx * s, y = ay + dy * s, z = zb(s);
    for (const sg of [1, -1]) {
      const ox = px * h * sg, oy = py * h * sg;
      const A = [x0 + ox, y0 + oy, z0], Bq = [x + ox, y + oy, z];
      const lo = trim ? trimW : 0;
      const At = [A[0], A[1], Math.min(zTop, z0 + lo)], Bt = [Bq[0], Bq[1], Math.min(zTop, z + lo)];
      const Ae = [A[0], A[1], zTop], Be = [Bq[0], Bq[1], zTop];
      if (sg > 0) {
        if (trim) this_quad(M, A, Bq, Bt, At, trim);
        this_quad(M, At, Bt, Be, Ae, col);
      } else {
        if (trim) this_quad(M, Bq, A, At, Bt, trim);
        this_quad(M, Bt, At, Ae, Be, col);
      }
    }
    M.quad([x0 - px * h, y0 - py * h, z0], [x - px * h, y - py * h, z], [x + px * h, y + py * h, z], [x0 + px * h, y0 + py * h, z0], sc);
    x0 = x; y0 = y; z0 = z;
  }
}
// jitter-free quad (thin arch slices must not sparkle)
function this_quad(M, a, b, c, d, col) { const j = M.jit; M.jit = 0; M.quad(a, b, c, d, col); M.jit = j; }

// Pierced lattice screen between a and b (two crossed families of flat bars inside a frame).
function jaali(M, ax, ay, bx, by, z0, z1, col, { pitch = 0.17, bar = 0.036, frame = 0.07, thick = 0.06 } = {}) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
  const tx = dx / len, ty = dy / len, px = ty, py = -tx;
  const yaw = Math.atan2(dy, dx);
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  const ht = thick / 2;
  M.obox(mx, my, len / 2, ht, z0, z0 + frame, yaw, col);
  M.obox(mx, my, len / 2, ht, z1 - frame, z1, yaw, col, { bottom: true });
  M.obox(ax + tx * frame / 2, ay + ty * frame / 2, frame / 2, ht, z0 + frame, z1 - frame, yaw, col, { top: false });
  M.obox(bx - tx * frame / 2, by - ty * frame / 2, frame / 2, ht, z0 + frame, z1 - frame, yaw, col, { top: false });
  const U = len - 2 * frame, W = z1 - z0 - 2 * frame;
  const P = (u, w, off) => [ax + tx * (frame + u) + px * off, ay + ty * (frame + u) + py * off, z0 + frame + w];
  const step = pitch * Math.SQRT2, hb = bar * 0.7071;
  const dark = mul(col, 0.9);
  const j = M.jit; M.jit = 0;
  for (let k = -W + step * 0.5; k < U; k += step) {            // u - w = k
    const u0 = Math.max(k, 0), w0 = u0 - k, u1 = Math.min(U, k + W), w1 = u1 - k;
    M.quad2(P(u0 + hb, w0 - hb, 0.012), P(u1 + hb, w1 - hb, 0.012), P(u1 - hb, w1 + hb, 0.012), P(u0 - hb, w0 + hb, 0.012), col, dark);
  }
  for (let k = step * 0.5; k < U + W; k += step) {             // u + w = k
    const u0 = Math.min(k, U), w0 = k - u0, u1 = Math.max(0, k - W), w1 = k - u1;
    M.quad2(P(u0 + hb, w0 + hb, -0.012), P(u1 + hb, w1 + hb, -0.012), P(u1 - hb, w1 - hb, -0.012), P(u0 - hb, w0 - hb, -0.012), dark, col);
  }
  M.jit = j;
}

// Pancharatha (five-offset) and triratha plan outlines, unit half-width, counter-clockwise.
function rathaPoly(side) {
  const out = [];
  for (let q = 0; q < 4; q++) {
    const c = Math.cos(q * Math.PI / 2), s = Math.sin(q * Math.PI / 2);
    for (const [x, y] of side) out.push([x * c - y * s, x * s + y * c]);
  }
  return out;
}
const RATHA5 = rathaPoly([[0.86, -0.86], [0.86, -0.62], [0.93, -0.62], [0.93, -0.34], [1, -0.34], [1, 0.34], [0.93, 0.34], [0.93, 0.62], [0.86, 0.62]]);
const RATHA3 = rathaPoly([[0.88, -0.88], [0.88, -0.42], [1, -0.42], [1, 0.42], [0.88, 0.42]]);

// Curvilinear Nagara spire (latina): stacked bhumi tiers with shadow grooves, neck, amalaka and kalash. Returns top z.
function spire(K, cx, cy, z0, half, height, { tiers = 10, neck = 0.34, col = PAL.marble, poly = RATHA5, kalashS = 0, power = 2.1 } = {}) {
  const M = K.M;
  const prof = [];
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers, t1 = (i + 1) / tiers;
    const s0 = half * (1 - (1 - neck) * Math.pow(t0, power)), s1 = half * (1 - (1 - neck) * Math.pow(t1, power));
    const zA = z0 + height * t0, zB = z0 + height * t1, g = (zB - zA) * 0.17;
    prof.push([s0, zA], [s1 + (s0 - s1) * 0.17, zB - g], [s1 * 0.95, zB - g], [s1 * 0.95, zB]);
  }
  const sTop = half * neck;
  prof.push([sTop * 1.04, z0 + height], [sTop * 1.04, z0 + height + 0.05 * half], [0.001, z0 + height + 0.05 * half]);
  const per = poly.length / 4;
  const warm = mix(col, PAL.marbleWarm, 0.6), shade = mul(col, 0.8), deep = mul(col, 0.66);
  M.polySweep(cx, cy, poly, prof, (i, e) => {
    const k = i % 4, r = e % per;
    if (i >= tiers * 4) return col;
    if (k === 2) return deep;
    if (k === 3) return shade;
    if (k === 1) return col;
    return r % 2 ? shade : (r === (per - 1) / 2 ? warm : col);
  });
  let z = z0 + height + 0.05 * half;
  const rn = sTop * 0.66;
  M.lathe(cx, cy, [[rn * 1.1, z], [rn, z + 0.03 * half], [rn, z + 0.13 * half]], 12, shade);
  z += 0.13 * half;
  z = amalaka(M, cx, cy, z, sTop * 1.16, col, sTop > 0.5 ? 24 : 16);
  M.lathe(cx, cy, [[sTop * 0.62, z], [sTop * 0.7, z + 0.03 * half], [sTop * 0.4, z + 0.07 * half]], 12, col, { capTop: true });
  z += 0.07 * half;
  return kalash(K.B, cx, cy, z, kalashS || sTop * 1.5);
}

// Domed chhatri kiosk on four slim columns (local frame, centred at cx, cy).
function chhatri(K, cx, cy, z0, { size = 1.7, colH = 2.0, body = PAL.pink, domeCol = PAL.marble, plinth = 0.18, arches = true, collide = true, lamp = false } = {}) {
  const S = K.S, M = K.M;
  const h = size / 2;
  if (plinth > 0) {
    S.rectSweep(cx, cy, h + 0.16, h + 0.16, [[0.04, z0], [0.04, z0 + plinth * 0.6], [0, z0 + plinth], [-h - 0.16, z0 + plinth]], [mul(body, 0.9), body, PAL.buffLight]);
    if (collide) K.col.walkRect(cx - h - 0.16, cy - h - 0.16, cx + h + 0.16, cy + h + 0.16, z0 + plinth);
  }
  const zc = z0 + plinth, r = size * 0.05, e = h - r * 2.2;
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    slimColumn(S, cx + sx * e, cy + sy * e, zc, colH, r, body);
    if (collide) K.col.post(cx + sx * e, cy + sy * e, r * 1.6, zc, zc + colH);
  }
  const zb = zc + colH;
  if (arches) {
    const sp = zb - size * 0.2;
    cuspArch(S, cx - e, cy - e, cx + e, cy - e, sp, zb, r * 1.4, body, { n: 3, rise: size * 0.15, depth: size * 0.03 });
    cuspArch(S, cx + e, cy - e, cx + e, cy + e, sp, zb, r * 1.4, body, { n: 3, rise: size * 0.15, depth: size * 0.03 });
    cuspArch(S, cx + e, cy + e, cx - e, cy + e, sp, zb, r * 1.4, body, { n: 3, rise: size * 0.15, depth: size * 0.03 });
    cuspArch(S, cx - e, cy + e, cx - e, cy - e, sp, zb, r * 1.4, body, { n: 3, rise: size * 0.15, depth: size * 0.03 });
  }
  S.box(cx - h, cy - h, zb, cx + h, cy + h, zb + size * 0.08, body, { bottom: true });
  const ze = zb + size * 0.08;
  S.rectSweep(cx, cy, h, h, [[0, ze - 0.02], [size * 0.26, ze - size * 0.06], [size * 0.27, ze - size * 0.03], [0.02, ze + size * 0.07], [-h, ze + size * 0.07]],
    [mul(body, 0.78), mul(body, 0.9), PAL.pinkLight, body]);
  const zd = ze + size * 0.07, rd = size * 0.43;
  M.lathe(cx, cy, [[rd * 1.02, zd], [rd * 1.02, zd + size * 0.07], [rd * 0.96, zd + size * 0.09]], 8, mul(domeCol, 0.92), { phase: TAU / 16 });
  M.lathe(cx, cy, domeProfile(rd * 0.97, size * 0.42, 7, 0.1, zd + size * 0.09), 16, (i) => (i < 1 ? mul(domeCol, 0.9) : domeCol), { smooth: true });
  const zt = zd + size * 0.09 + size * 0.42;
  M.lathe(cx, cy, [[rd * 0.3, zt - size * 0.03], [rd * 0.36, zt + size * 0.01], [rd * 0.18, zt + size * 0.05]], 10, PAL.marbleWarm, { capTop: true });
  kalash(K.B, cx, cy, zt + size * 0.04, size * 0.3);
  if (lamp) {
    // hanging brass lamp with a glowing bowl
    K.B.tube([[cx, cy, zb], [cx, cy, zb - size * 0.32]], 0.008, 4, PAL.bronze, { caps: false });
    K.B.lathe(cx, cy, [[0.02, zb - size * 0.32], [0.09, zb - size * 0.36], [0.11, zb - size * 0.42], [0.05, zb - size * 0.47]], 8, PAL.brass, { smooth: true, capBottom: true });
    K.flame(cx, cy, zb - size * 0.33, 1.2);
    K.light(cx, cy, zb - size * 0.4, 0xffb35a, 8, 1.1, 1.0);
  }
  return zt;
}

// Marigold swag: a beaded tube along a sagging curve.
function garland(F, a, b, sag, r = 0.035, cols = [PAL.marigold, PAL.marigoldY], n = 12) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t)]);
  }
  F.tube(pts, (t) => r * (0.82 + 0.36 * (Math.round(t * n) % 2)), 5, (t, i) => cols[i % cols.length], { caps: true });
}

// Vertical slab: a convex outline [[u, z], ...] (u metres along a->b, counter-clockwise seen from the right-hand side
// of a->b) extruded by `thick` — pediments, gables, crests, medallion discs.
function slabV(M, ax, ay, bx, by, thick, outline, col, { edge = col, back = col } = {}) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), tx = dx / len, ty = dy / len, px = ty, py = -tx, h = thick / 2;
  const F = outline.map(([u, z]) => [ax + tx * u + px * h, ay + ty * u + py * h, z]);
  const R = outline.map(([u, z]) => [ax + tx * u - px * h, ay + ty * u - py * h, z]);
  for (let i = 1; i < F.length - 1; i++) { M.tri(F[0], F[i], F[i + 1], col); M.tri(R[0], R[i + 1], R[i], back); }
  for (let i = 0; i < F.length; i++) { const j = (i + 1) % F.length; M.quad(F[i], R[i], R[j], F[j], edge); }
}

// Stepped temple pediment (udgama): stacked shrinking slabs with a small crowning block.
function udgama(M, ax, ay, bx, by, z0, w, h, thick, col, tiers = 4) {
  const len = Math.hypot(bx - ax, by - ay), mid = len / 2;
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers, t1 = (i + 1) / tiers;
    const w0 = (w / 2) * (1 - t0 * 0.82), w1 = w0 * 0.9, za = z0 + h * t0, zb = z0 + h * t1;
    slabV(M, ax, ay, bx, by, thick * (1 - t0 * 0.3), [[mid - w0, za], [mid + w0, za], [mid + w1, zb], [mid - w1, zb]], i % 2 ? mul(col, 0.92) : col);
  }
}

// Stone slab paving on a regular grid (no overlaps anywhere: decorative inlays replace slabs, they never sit on top).
function pave(K, x0, y0, x1, y1, z, { M = K.S, tile = 0.8, nx = 0, ny = 0, base = PAL.buff, alt = PAL.buffLight, pattern = null, hole = null, walk = true } = {}) {
  nx = nx || Math.max(1, Math.round((x1 - x0) / tile));
  ny = ny || Math.max(1, Math.round((y1 - y0) / tile));
  const sx = (x1 - x0) / nx, sy = (y1 - y0) / ny;
  const j = M.jit; M.jit = 0;
  for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) {
    const xa = x0 + i * sx, ya = y0 + k * sy, cx = xa + sx / 2, cy = ya + sy / 2;
    if (hole && i >= hole[0] && i <= hole[2] && k >= hole[1] && k <= hole[3]) continue;
    const wx = K.f.x(cx, cy), wy = K.f.y(cx, cy);
    const h = hash3(wx * 0.731, wy * 0.917, 1.3);
    let c = pattern ? pattern(cx, cy, i, k, nx, ny) : null;
    if (!c) c = h > 0.78 ? alt : base;
    M.quad([xa, ya, z], [xa + sx, ya, z], [xa + sx, ya + sy, z], [xa, ya + sy, z], mul(c, 0.93 + 0.11 * hash3(wx, wy, 7.7)));
  }
  M.jit = j;
  if (walk) K.col.walkRect(x0, y0, x1, y1, z);
}

// Inlaid lotus medallion filling the square [cx-R, cx+R] x [cy-R, cy+R] (replaces the slabs there).
function medallion(M, cx, cy, z, R, { petals = 16, ground = PAL.red, petal = PAL.marble, boss = C('#d9b25c'), band = PAL.marble, outer = PAL.buffDeep, corner = PAL.buff } = {}) {
  const P = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
  const j = M.jit; M.jit = 0;
  const ring = (r0, r1, seg, colFn) => {
    for (let s = 0; s < seg; s++) { const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU; M.quad(P(a0, r0), P(a0, r1), P(a1, r1), P(a1, r0), colFn(s)); }
  };
  const r0 = 0.13 * R, rin = 0.25 * R, rout = 0.8 * R, rb0 = 0.85 * R, rb1 = 0.95 * R;
  M.disc(cx, cy, z, r0, 12, boss, { rim: mul(boss, 0.85) });
  ring(r0, rin, 16, (s) => (s % 2 ? mul(ground, 0.9) : ground));
  const w = TAU / petals, dr = rout - rin, pl = mul(petal, 0.86);
  for (let i = 0; i < petals; i++) {
    const a0 = i * w, a1 = a0 + w, am = a0 + w / 2;
    const pts = [P(a1, rin), P(a0, rin), P(a0 + 0.07 * w, rin + 0.45 * dr), P(am - 0.2 * w, rin + 0.8 * dr), P(am, rout), P(am + 0.2 * w, rin + 0.8 * dr), P(a1 - 0.07 * w, rin + 0.45 * dr)];
    const ctr = P(am, rin + 0.42 * dr);
    for (let k = 0; k < 7; k++) M.tri(ctr, pts[k], pts[(k + 1) % 7], k >= 1 && k <= 3 ? petal : pl);
    // ground between this petal and the next
    const b0 = a1 + w, bm = a1 + w / 2;
    const g = P(a1, rout);
    const f = [P(bm, rout), P(bm - 0.2 * w, rin + 0.8 * dr), P(a1 + 0.07 * w, rin + 0.45 * dr), P(a1, rin), P(a1 - 0.07 * w, rin + 0.45 * dr), P(am + 0.2 * w, rin + 0.8 * dr), P(am, rout)];
    void b0;
    for (let k = 0; k < 6; k++) M.tri(g, f[k], f[k + 1], k % 2 ? mul(ground, 0.94) : ground);
  }
  ring(rout, rb0, petals * 2, () => ground);
  ring(rb0, rb1, petals * 2, (s) => (s % 2 ? mul(band, 0.9) : band));
  ring(rb1, R, petals * 2, () => outer);
  for (let q = 0; q < 4; q++) {
    const a = q * Math.PI / 2;
    const cnr = [cx + Math.SQRT2 * R * Math.cos(a + Math.PI / 4), cy + Math.SQRT2 * R * Math.sin(a + Math.PI / 4), z];
    for (let s = 0; s < 6; s++) M.tri(cnr, P(a + ((s + 1) / 6) * Math.PI / 2, R), P(a + (s / 6) * Math.PI / 2, R), s % 2 ? mul(corner, 0.95) : corner);
  }
  M.jit = j;
}

// Small flower head (octahedron).
function bloom(F, x, y, z, r, col) {
  const t = [x, y, z + r * 0.8], b = [x, y, z - r * 0.5];
  const e = [[x + r, y, z], [x, y + r, z], [x - r, y, z], [x, y - r, z]];
  for (let i = 0; i < 4; i++) { F.tri(e[i], e[(i + 1) % 4], t, col); F.tri(e[(i + 1) % 4], e[i], b, mul(col, 0.7)); }
}

// Planted mound: leafy cushions with flower heads.
function mound(K, x, y, z, r, pal, leaf = PAL.leaf) {
  const F = K.F, rnd = K.rnd;
  F.blob(x, y, z + r * 0.42, r, r, r * 0.55, leaf, { detail: 0, lump: 0.2, seed: x * 3.1 + y });
  F.blob(x + (rnd() - 0.5) * r, y + (rnd() - 0.5) * r, z + r * 0.5, r * 0.7, r * 0.7, r * 0.5, PAL.leafDark, { detail: 0, lump: 0.2, seed: y * 1.7 });
  const n = 6 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.9;
    bloom(F, x + Math.cos(a) * d, y + Math.sin(a) * d, z + r * (0.78 + rnd() * 0.25) - d * 0.35, r * 0.2, pal[Math.floor(rnd() * pal.length)]);
  }
}

// Flower bed strip between two points (a row of mounds inside a low stone kerb).
function bed(K, x0, y0, x1, y1, z, pal, { spacing = 0.85, kerb = true } = {}) {
  if (kerb) {
    K.S.rectSweep((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, [[0.06, z - 0.05], [0.06, z + 0.1], [-0.04, z + 0.1], [-0.04, z + 0.02]], PAL.pinkLight, { seg: 1.2 });
    K.F.quad([x0, y0, z + 0.03], [x1, y0, z + 0.03], [x1, y1, z + 0.03], [x0, y1, z + 0.03], C('#4a3a2a'));
  }
  const lx = Math.abs(x1 - x0), ly = Math.abs(y1 - y0);
  const long = Math.max(lx, ly), wide = Math.min(lx, ly);
  const n = Math.max(1, Math.round(long / spacing));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = lx >= ly ? Math.min(x0, x1) + lx * t : (x0 + x1) / 2, y = lx >= ly ? (y0 + y1) / 2 : Math.min(y0, y1) + ly * t;
    mound(K, x + (K.rnd() - 0.5) * 0.1, y + (K.rnd() - 0.5) * 0.1, z + 0.02, Math.min(0.46, wide * 0.42), pal);
  }
}

// Garden lamp post: sandstone pedestal, bronze post, four-pane lantern.
function lampPost(K, x, y, z0, h = 3.25) {
  const S = K.S, B = K.B, G = K.G;
  S.lathe(x, y, [[0.3, z0 - 0.05], [0.3, z0 + 0.1], [0.24, z0 + 0.16], [0.2, z0 + 0.46], [0.27, z0 + 0.52], [0.27, z0 + 0.58], [0.11, z0 + 0.64]], 8,
    (i) => (i < 2 ? PAL.pinkDeep : PAL.pink), { phase: TAU / 16 });
  B.lathe(x, y, [[0.075, z0 + 0.62], [0.06, z0 + 0.9], [0.085, z0 + 0.94], [0.05, z0 + 1.0], [0.04, z0 + h - 0.62], [0.07, z0 + h - 0.58],
    [0.04, z0 + h - 0.52], [0.035, z0 + h - 0.42]], 8, PAL.bronze, { smooth: true });
  const zl = z0 + h - 0.42;
  B.lathe(x, y, [[0.03, zl], [0.15, zl + 0.04], [0.16, zl + 0.07]], 4, PAL.bronze, { phase: TAU / 8 });
  G.lathe(x, y, [[0.14, zl + 0.07], [0.17, zl + 0.36]], 4, (i) => mul(PAL.glow, i ? 0.66 : 0.5), { phase: TAU / 8 });
  for (let q = 0; q < 4; q++) {
    const a = TAU / 8 + q * TAU / 4;
    B.tube([[x + Math.cos(a) * 0.145, y + Math.sin(a) * 0.145, zl + 0.06], [x + Math.cos(a) * 0.175, y + Math.sin(a) * 0.175, zl + 0.37]], 0.012, 4, PAL.bronze, { caps: false });
  }
  B.lathe(x, y, [[0.23, zl + 0.36], [0.2, zl + 0.39], [0.06, zl + 0.52], [0.02, zl + 0.54]], 4, PAL.bronze, { phase: TAU / 8 });
  kalash(B, x, y, zl + 0.53, 0.13, PAL.brass);
  K.flame(x, y, zl + 0.13, 1.5);
  K.light(x, y, zl + 0.2, 0xffb35a, 13, 1.3, 1.0);
  K.col.post(x, y, 0.2, z0, z0 + 2.3);
}

// Clay / brass diya with its flame.
function diya(K, x, y, z, s = 1, col = PAL.clay) {
  K.B.lathe(x, y, [[0.03 * s, z], [0.058 * s, z + 0.02 * s], [0.064 * s, z + 0.036 * s]], 6, col, { capBottom: false, capTop: true });
  K.flame(x, y, z + 0.04 * s, s);
}

// Gentle white cow or calf (zebu), facing +x of its local frame.
function cow(K, x, y, z, yaw, { scale = 1, calf = false, pose = 'stand' } = {}) {
  K.inFrame(x, y, z, yaw, scale * (calf ? 0.56 : 1), () => {
    const F = K.F;
    const hs = calf ? 1.18 : 1, lg = calf ? 1.12 : 1;
    const zb = 1.0 * lg;
    const body = [[-0.8, 0, zb + 0.02], [-0.64, 0, zb], [-0.3, 0, zb - 0.02], [0.1, 0, zb - 0.04], [0.42, 0, zb], [0.62, 0, zb + 0.04], [0.8, 0, zb + 0.08]];
    const br = [[0.09, 0.14], [0.27, 0.3], [0.33, 0.36], [0.34, 0.37], [0.3, 0.36], [0.24, 0.3], [0.15, 0.21]];
    F.tube(body, (t) => br[Math.round(t * 6)], 10, (t) => mix(PAL.cow, PAL.cowShade, 0.25 + 0.2 * Math.sin(t * 9)));
    if (!calf) F.blob(0.46, 0, zb + 0.36, 0.2, 0.15, 0.15, PAL.cow, { detail: 1, lump: 0.05, shade: 0.2 });
    // neck and head
    const graze = pose === 'graze', look = pose === 'look';
    const neck = graze
      ? [[0.7, 0, zb + 0.1], [0.98, 0, zb - 0.2], [1.14, 0, zb - 0.52], [1.24, 0, zb - 0.7], [1.38 * hs, 0, zb - 0.88]]
      : [[0.7, 0, zb + 0.12], [0.95, look ? 0.05 : 0, zb + 0.28], [1.1, look ? 0.12 : 0, zb + 0.37], [1.2, look ? 0.18 : 0, zb + 0.34], [1.4 * hs, look ? 0.32 : 0, zb + 0.2]];
    const nr = [[0.13, 0.2], [0.11, 0.15], [0.115 * hs, 0.125 * hs], [0.105 * hs, 0.11 * hs], [0.07 * hs, 0.07 * hs]];
    F.tube(neck, (t) => nr[Math.round(t * 4)], 8, (t) => (t > 0.9 ? PAL.muzzle : mix(PAL.cow, PAL.cowShade, 0.2)));
    const hd = neck[3], mz = neck[4];
    const sd = Math.atan2(mz[1] - hd[1], mz[0] - hd[0]);
    const sx = -Math.sin(sd), sy = Math.cos(sd);
    for (const sg of [1, -1]) {
      const ex = neck[2][0] + sx * 0.11 * hs * sg, ey = neck[2][1] + sy * 0.11 * hs * sg, ez = neck[2][2] + 0.05;
      F.quad2([ex, ey, ez], [ex + sx * 0.2 * hs * sg, ey + sy * 0.2 * hs * sg, ez - 0.02], [ex + sx * 0.26 * hs * sg, ey + sy * 0.26 * hs * sg, ez - 0.1],
        [ex + sx * 0.06 * hs * sg, ey + sy * 0.06 * hs * sg, ez - 0.11], PAL.cowShade, PAL.roseLight);
      if (!calf) F.tube([[ex - sx * 0.03 * sg, ey - sy * 0.03 * sg, ez + 0.05], [ex + sx * 0.02 * sg, ey + sy * 0.02 * sg, ez + 0.16], [ex + sx * 0.0 * sg + 0.03, ey, ez + 0.24]], (t) => 0.026 * (1 - t * 0.7), 5, PAL.horn);
      F.blob((hd[0] + mz[0]) / 2 - 0.03 + sx * 0.085 * hs * sg, (hd[1] + mz[1]) / 2 + sy * 0.085 * hs * sg, (hd[2] + mz[2]) / 2 + 0.05, 0.022, 0.022, 0.022, PAL.eye, { detail: 0, lump: 0, shade: 0 });
    }
    // legs
    const leg = (lx, ly, hind) => {
      const top = hind ? zb - 0.2 : zb - 0.26;
      const pts = hind ? [[lx, ly, top], [lx - 0.07, ly, top * 0.56], [lx + 0.02, ly, 0.1], [lx + 0.02, ly, 0]] : [[lx, ly, top], [lx + 0.01, ly, top * 0.5], [lx, ly, 0.1], [lx, ly, 0]];
      F.tube(pts, (t) => (t < 0.2 ? 0.1 : t < 0.6 ? 0.062 : 0.052), 6, (t) => (t > 0.9 ? PAL.hoof : mix(PAL.cow, PAL.cowShade, 0.3 + t * 0.3)));
    };
    leg(0.52, 0.17, false); leg(0.5, -0.17, false); leg(-0.56, 0.18, true); leg(-0.54, -0.18, true);
    // tail with a dark tuft
    F.tube([[-0.82, 0, zb + 0.08], [-0.93, 0.01, zb - 0.2], [-0.92, 0.03, zb - 0.6]], 0.02, 5, PAL.cowShade);
    F.blob(-0.92, 0.03, zb - 0.68, 0.04, 0.04, 0.09, PAL.woodDark, { detail: 0, lump: 0, shade: 0.2 });
    // marigold garland and a little brass bell
    const gp = [];
    const nc = neck[1];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * TAU; gp.push([nc[0] - 0.06 + Math.sin(a) * 0.05, nc[1] + Math.cos(a) * 0.15, nc[2] - 0.02 + Math.sin(a) * 0.2]); }
    F.tube(gp, 0.028, 5, (t, i) => (i % 2 ? PAL.marigold : PAL.marigoldY), { caps: false });
    K.B.lathe(nc[0] - 0.01, nc[1], [[0.035, nc[2] - 0.3], [0.03, nc[2] - 0.26], [0.012, nc[2] - 0.22]], 6, PAL.brass, { capBottom: true });
  });
}

// Peacock facing +x of its local frame; `display` raises the train into a full fan.
function peacock(K, x, y, z, yaw, { display = false, scale = 1, seed = 1 } = {}) {
  K.inFrame(x, y, z, yaw, scale, () => {
    const P = K.P, F = K.F;
    const j = P.jit; P.jit = 0;
    // body: wings mottled brown at the back, lapis breast in front
    const body = [[-0.26, 0, 0.5], [-0.1, 0, 0.55], [0.1, 0, 0.56], [0.24, 0, 0.6], [0.3, 0, 0.66]];
    const br = [[0.06, 0.07], [0.13, 0.14], [0.14, 0.15], [0.1, 0.12], [0.055, 0.07]];
    P.tube(body, (t) => br[Math.round(t * 4)], 8, (t) => (t < 0.45 ? mix(PAL.pWingDark, PAL.pWing, 0.5 + 0.5 * Math.sin(t * 40)) : t < 0.62 ? PAL.pTeal : PAL.pBlue));
    for (const sg of [1, -1]) F.blob(-0.04, 0.12 * sg, 0.57, 0.19, 0.045, 0.1, PAL.pWing, { detail: 0, lump: 0.1, shade: 0.35 });
    // S-curved neck, head, beak, crest
    const tilt = display ? 0.02 : 0.05;
    const neck = [[0.27, 0, 0.66], [0.345 + tilt, 0, 0.8], [0.33 + tilt, 0, 0.94], [0.36 + tilt, 0, 1.05], [0.395 + tilt, 0, 1.09]];
    P.tube(neck, (t) => 0.05 - 0.02 * t, 7, (t) => mix(PAL.pBlue, PAL.pTeal, 0.25 * Math.sin(t * 6) ** 2));
    const hx = 0.41 + tilt, hz = 1.1;
    P.blob(hx, 0, hz, 0.05, 0.036, 0.04, PAL.pBlue, { detail: 0, lump: 0, shade: 0.15 });
    F.tube([[hx + 0.035, 0, hz], [hx + 0.1, 0, hz - 0.015]], (t) => 0.014 * (1 - t * 0.8), 4, PAL.horn);
    for (const sg of [1, -1]) {
      F.tri2([hx + 0.0, 0.034 * sg, hz + 0.022], [hx + 0.04, 0.03 * sg, hz + 0.008], [hx - 0.01, 0.034 * sg, hz - 0.012], PAL.pWhite);
      F.blob(hx + 0.016, 0.034 * sg, hz + 0.006, 0.008, 0.006, 0.008, PAL.eye, { detail: 0, lump: 0, shade: 0 });
    }
    for (let i = 0; i < 5; i++) {
      const a = -0.5 + i * 0.25;
      const tx = hx - 0.02 - Math.sin(a) * 0.02, tz = hz + 0.03;
      const ex = hx - 0.03 - 0.05 + Math.sin(a) * 0.01, ey = Math.sin(a) * 0.07, ez = hz + 0.15 - Math.abs(a) * 0.03;
      F.tri2([tx, 0, tz], [tx + 0.006, 0.004, tz], [ex, ey, ez], PAL.pEye);
      P.blob(ex, ey, ez + 0.004, 0.013, 0.013, 0.013, PAL.pTeal, { detail: 0, lump: 0, shade: 0.1 });
    }
    // legs and toes
    for (const sg of [1, -1]) {
      F.tube([[0.02, 0.055 * sg, 0.46], [0.0, 0.055 * sg, 0.24], [0.03, 0.055 * sg, 0.02]], 0.013, 4, PAL.pLeg);
      for (const ta of [-0.5, 0, 0.5]) F.tri2([0.03, 0.055 * sg, 0.03], [0.03 + Math.cos(ta) * 0.09, 0.055 * sg + Math.sin(ta) * 0.09, 0.005], [0.03, 0.055 * sg + 0.012, 0.005], PAL.pLeg);
    }
    const ocellus = (px, py, pz, ux, uy, uz, vx, vy, vz, nx, ny, nz, s) => {
      // three stacked 6-gons: bronze, turquoise, deep blue, each a hair in front of the last
      const layers = [[1, PAL.pBronze, 0.004], [0.66, PAL.pTeal, 0.007], [0.36, PAL.pEye, 0.01]];
      for (const [k, col, lift] of layers) {
        const cx = px + nx * lift, cy = py + ny * lift, cz = pz + nz * lift + (k < 1 ? 0 : 0);
        for (let q = 0; q < 6; q++) {
          const a0 = (q / 6) * TAU, a1 = ((q + 1) / 6) * TAU;
          const p0 = [cx + (ux * Math.cos(a0) * 0.8 + vx * Math.sin(a0)) * s * k, cy + (uy * Math.cos(a0) * 0.8 + vy * Math.sin(a0)) * s * k, cz + (uz * Math.cos(a0) * 0.8 + vz * Math.sin(a0)) * s * k];
          const p1 = [cx + (ux * Math.cos(a1) * 0.8 + vx * Math.sin(a1)) * s * k, cy + (uy * Math.cos(a1) * 0.8 + vy * Math.sin(a1)) * s * k, cz + (uz * Math.cos(a1) * 0.8 + vz * Math.sin(a1)) * s * k];
          P.tri([cx, cy, cz], p0, p1, col);
        }
      }
    };
    if (display) {
      // upright fan: a shallow dish of 27 feathers, leaning back a little, eyes in three staggered arcs
      const R = 1.28, n = 27, lean = 0.2, cz = 0.5, cx = -0.2;
      const cl = Math.cos(lean), sl = Math.sin(lean);
      const rings = [0.1, 0.36, 0.6, 0.8, 0.94, 1.0];
      const pt = (a, rr, out) => {
        // a: angle from vertical in the fan plane; dish: rim bends forward
        const r = rr * R * out, lx = Math.sin(a) * r, lz = Math.cos(a) * r, fwd = 0.16 * rr * rr;
        return [cx - lz * sl + fwd * cl, lx, cz + lz * cl + fwd * sl];
      };
      const fcol = (i, k) => {
        const tone = i % 2 ? 1 : 0.86;
        const c = k === 0 ? PAL.pTeal : k === 1 ? PAL.pGreen : k === 2 ? mix(PAL.pGreen, PAL.pBronze, 0.45) : k === 3 ? PAL.pGreen : mix(PAL.pBronze, PAL.pGreen, 0.35);
        return mul(c, tone);
      };
      for (let i = 0; i < n; i++) {
        const a0 = -1.78 + (i / n) * 3.56, a1 = -1.78 + ((i + 1) / n) * 3.56;
        const out = i % 2 ? 1 : 0.955;
        for (let k = 0; k < rings.length - 1; k++) {
          const A = pt(a0, rings[k], 1), B = pt(a1, rings[k], 1), Cc = pt(a1, rings[k + 1], k === rings.length - 2 ? out : 1), D = pt(a0, rings[k + 1], k === rings.length - 2 ? out : 1);
          P.quad(B, A, D, Cc, fcol(i, k));
          P.quad(A, B, Cc, D, mul(PAL.pWing, i % 2 ? 0.9 : 0.75));
        }
      }
      const fn = [cl, 0, sl];
      for (let i = 0; i < n; i++) {
        const am = -1.78 + ((i + 0.5) / n) * 3.56;
        const rr = [0.52, 0.72, 0.9][i % 3];
        const p = pt(am, rr, 1);
        const ux = -Math.cos(am) * sl, uy = Math.sin(am), uz = Math.cos(am) * cl;      // radial
        ocellus(p[0], p[1], p[2], ux, uy, uz, -Math.sin(am) * sl * -1 * 0 + 0, Math.cos(am), -Math.sin(am) * cl, fn[0], fn[1], fn[2], 0.07);
        if (i % 3 === 2) { const q = pt(am, 0.42, 1); ocellus(q[0], q[1], q[2], ux, uy, uz, 0, Math.cos(am), -Math.sin(am) * cl, fn[0], fn[1], fn[2], 0.05); }
      }
    } else {
      // folded train sweeping back along the ground
      const drop = 0.02 + (seed % 3) * 0.02;
      const train = [[-0.2, 0, 0.56], [-0.6, 0, 0.5], [-1.05, 0, 0.36], [-1.5, 0, 0.2 + drop], [-1.92, 0, 0.08 + drop], [-2.12, 0, 0.05]];
      const tr = [[0.09, 0.06], [0.17, 0.055], [0.23, 0.045], [0.24, 0.035], [0.16, 0.025], [0.03, 0.01]];
      P.tube(train, (t) => tr[Math.round(t * 5)], 8, (t) => (t < 0.15 ? PAL.pTeal : mix(PAL.pGreen, PAL.pBronze, 0.5 + 0.5 * Math.sin(t * 22))));
      for (let i = 0; i < 12; i++) {
        const t = 0.2 + (i / 12) * 0.74, side = ((i * 7) % 5 - 2) / 2.6;
        const k = t * 5, i0 = Math.min(4, Math.floor(k)), f = k - i0;
        const px = train[i0][0] + (train[i0 + 1][0] - train[i0][0]) * f, pz = train[i0][2] + (train[i0 + 1][2] - train[i0][2]) * f;
        const rs = tr[i0][0] + (tr[i0 + 1][0] - tr[i0][0]) * f, ru = tr[i0][1] + (tr[i0 + 1][1] - tr[i0][1]) * f;
        ocellus(px, side * rs * 0.8, pz + ru * Math.sqrt(Math.max(0.05, 1 - side * side * 0.64)), 1, 0, -0.3, 0, 1, 0, 0, 0, 1, 0.055);
      }
    }
    P.jit = j;
  });
}
