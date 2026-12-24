// Dream Lake City — Vrindavan Dham: Shri Radha-Krishna Mandir & sacred garden precinct (world module).
//
// Everything is laid out from spec.dream.vrindavan (floorforge/dream_lake_city_layout.py::_vrindavan): the torana gate,
// the processional paving, Kamal Kund (stepped lotus tank), the west-facing Nagara mandir on its jagati, the Yamuna
// ghat on Lago Brienz, the kadamba / champa groves, tulsi vrindavan, jhula, gau-seva meadow and the peacocks.
//
// Draw-call plan: all architecture is baked into a handful of static vertex-coloured meshes. Marble (with the brass
// folded into the same draw) and sandstone wear the Lake City heritage PBR sets (pbr.js getHeritageMarbleTex /
// getHeritageSandstoneTex, shared with Raj Niwas: no extra textures) on world-anchored ashlar UVs; the garden mesh sways
// with the engine's botanical wind patch; props and plumage stay plain and fold into the shared static draws. Live
// pieces (7 draws, `live` sub-group): kund water (thin-film shader on the shared wind / rain / sun uniforms), lamp glow,
// flames, bells, floating diyas, the wind-cloth pennant and the swing.
// Geometry is authored in plan metres (x east, y north, z up) and emitted in scene space (x, z, -y).
//
// The altar is deliberately aniconic: a marble simhasan with a flute, peacock feathers, garlands, lamps and a radiant
// aureole — no sculpted figures.
import * as THREE from 'three';
import { s2t } from '../lake-city/geo.js';
import {
  chainCompile, getHeritageMarbleTex, getHeritageSandstoneTex, patchBotanicalCard, patchShorelineWetBand, patchWindCloth,
} from '../lake-city/pbr.js';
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

// ---- texture mapping (the heritage palaces' Makrana / Jaisalmer PBR sets: 2.4 m per repeat, 4 running-bond blocks wide) --
const UV_TILE = 2.4, UV_COLS = 4;
const UV_METAL = 64;              // whole-repeat u offset that flags brass vertices inside the marble draw (see stonePatch)
// Triangle wave in [-a, a] with unit slope: keeps texel density while a coordinate stays inside one ashlar block.
const triWave = (x, a) => { const p = 4 * a; let m = x % p; if (m < 0) m += p; return m < 2 * a ? m - a : 3 * a - m; };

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
  // uv: null (no texture coordinates) | 'stone' (ashlar mapping for the heritage PBR sets, `rows` courses per repeat)
  //     | 'metal' (stone mapping that never crosses a joint, flagged for the brass response) | 'sway' (uv.y = wind weight).
  constructor(frame, jitter = 0.03, { uv = null, rows = 8, ao = false } = {}) {
    this.f = frame; this.pos = []; this.nor = []; this.col = []; this.idx = []; this.n = 0; this.jit = jitter;
    this._ico = null; this._ico0 = null;
    this.uv = uv ? [] : null; this.sways = uv === 'sway'; this.joints = uv === 'stone'; this.rows = rows; this.ao = ao;
    this.uOff = uv === 'metal' ? UV_METAL : 0; this.patina = uv === 'metal';
    this.bu = 1.25 / UV_COLS; this.bv = 2.5 / rows;
    this.sway = 0; this.swayFn = null; this._q = new Float64Array(8);
  }

  vert(x, y, z, nx, ny, nz, c, k = 1, u, v) {
    const f = this.f;
    const wx = f.ox + (x * f.c - y * f.s) * f.k, wy = f.oy + (x * f.s + y * f.c) * f.k, wz = f.oz + z * f.k;
    this.pos.push(wx, wz, -wy);
    this.nor.push(nx * f.c - ny * f.s, nz, -(nx * f.s + ny * f.c));
    // brass: soft tarnish blotches, darker where a surface faces down (dust never polishes off there)
    if (this.patina) k *= (0.9 + 0.2 * hash3(Math.floor(wx * 6.1), Math.floor(wy * 6.1), Math.floor(wz * 6.1))) * (nz < -0.35 ? 0.78 : 1);
    this.col.push(c[0] * k, c[1] * k, c[2] * k);
    if (this.uv) {
      if (this.sways) this.uv.push(0, this.swayFn ? this.swayFn(x, y, z) : this.sway);
      else if (u === undefined) this.uv.push(this.uOff + this.bu + triWave((wx + wy * 0.61) / UV_TILE, 0.04), this.bv + triWave((wz + wy * 0.37 + wx * 0.2) / UV_TILE, 0.034));
      else this.uv.push(this.uOff + u, v);
    }
    return this.n++;
  }

  // Ashlar coordinates of a flat face (world-anchored, so neighbouring faces continue each other's courses). A face
  // too small to carry a joint keeps to the inside of one block along that axis; null = smaller than a block both ways.
  _faceUV(pts, nx, ny, nz) {
    const f = this.f, n = pts.length, out = this._q;
    const flat = Math.abs(nz) > 0.7;
    let tx = f.c, ty = f.s, vs = 1;
    if (!flat) { const nwx = nx * f.c - ny * f.s, nwy = nx * f.s + ny * f.c, l = Math.hypot(nwx, nwy) || 1; tx = -nwy / l; ty = nwx / l; vs = 1 / Math.max(0.5, l); }
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let i = 0; i < n; i++) {
      const p = pts[i], wx = f.x(p[0], p[1]), wy = f.y(p[0], p[1]);
      const U = wx * tx + wy * ty, V = flat ? wy * tx - wx * ty : f.z(p[2]) * vs;
      out[i * 2] = U; out[i * 2 + 1] = V;
      u0 = Math.min(u0, U); u1 = Math.max(u1, U); v0 = Math.min(v0, V); v1 = Math.max(v1, V);
    }
    // floors and treads: courses run along the longer side
    if (flat && v1 - v0 > u1 - u0) {
      for (let i = 0; i < n; i++) { const t = out[i * 2]; out[i * 2] = out[i * 2 + 1]; out[i * 2 + 1] = -t; }
      const a = u0, b = u1; u0 = v0; u1 = v1; v0 = -b; v1 = -a;
    }
    const uFree = u1 - u0 >= 0.5, vFree = v1 - v0 >= (flat ? 0.45 : 0.27);
    if (!uFree && !vFree) return null;
    const row = Math.floor(hash3(Math.floor((v0 + v1) * 1.65), flat ? 5.1 : 1.7, 0.3) * this.rows);
    // whole repeats are dropped per face: u stays small (large u is the brass flag) and float precision stays high
    const offU = (uFree && !vFree ? hash3(row, 3.3, Math.floor((v0 + v1) * 1.65)) : 0) - Math.floor(u0 / UV_TILE);
    const offV = -Math.floor(v0 / UV_TILE);
    for (let i = 0; i < n; i++) {
      const U = out[i * 2], V = out[i * 2 + 1];
      out[i * 2] = uFree ? U / UV_TILE + offU : this.bu + triWave(U / UV_TILE, 0.04);
      out[i * 2 + 1] = vFree ? V / UV_TILE + offV : (row + 0.5) / this.rows + triWave(V / UV_TILE, 0.034);
    }
    return out;
  }

  // One paving slab = one ashlar block of the texture, joints on the slab edges: [u0, v0, u1, v1].
  slabUV(wx, wy) {
    const r = Math.floor(hash3(wx * 1.31, wy * 0.77, 4.4) * this.rows), c = Math.floor(hash3(wx * 0.53, wy * 1.91, 8.8) * UV_COLS);
    const shift = ((this.rows - 1 - r) % 2) * 0.5;      // canvas rows count from the top (flipY)
    return [(c - shift) / UV_COLS, r / this.rows, (c + 1 - shift) / UV_COLS, (r + 1) / this.rows];
  }

  // Fold another mesher's triangles into this one (brass rides in the marble draw).
  append(o, tone = 1) {
    const base = this.n;
    for (let i = 0; i < o.pos.length; i++) { this.pos.push(o.pos[i]); this.nor.push(o.nor[i]); this.col.push(Math.min(1, o.col[i] * tone)); }
    for (let i = 0; i < o.uv.length; i++) this.uv.push(o.uv[i]);
    for (let i = 0; i < o.idx.length; i++) this.idx.push(o.idx[i] + base);
    this.n += o.n;
    o._ico?.dispose(); o._ico0?.dispose();
    o.pos = o.nor = o.col = o.idx = o.uv = null;
  }

  // Flat quad, counter-clockwise seen from outside; col shades a,b and colTop shades c,d (cheap contact shading).
  // uvs: explicit [u0, v0, u1, v1] rectangle (a = u0 v0, c = u1 v1) instead of the ashlar mapping.
  quad(a, b, c, d, col, colTop = col, uvs = null) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
    const vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const j = this.jit ? 1 + (hash3(a[0] + c[0], a[1] + c[1], a[2] + c[2]) - 0.5) * 2 * this.jit : 1;
    // baked contact shade: soffits sit in their own shadow, short risers and moulding fillets darken toward the foot
    let ka = j, kb = j, kc = j, kd = j;
    if (this.ao) {
      if (nz < -0.5) ka = kb = kc = kd = j * 0.8;
      else if (Math.abs(nz) < 0.3) {
        const zl = Math.min(a[2], b[2], c[2], d[2]), h = (Math.max(a[2], b[2], c[2], d[2]) - zl) * this.f.k;
        if (h > 0.03 && h < 0.34) {
          const lo = j * 0.86, e = zl + 1e-4;
          if (a[2] < e) ka = lo; if (b[2] < e) kb = lo; if (c[2] < e) kc = lo; if (d[2] < e) kd = lo;
        }
      }
    }
    let q = null;
    if (uvs) { q = this._q; q[0] = uvs[0]; q[1] = uvs[1]; q[2] = uvs[2]; q[3] = uvs[1]; q[4] = uvs[2]; q[5] = uvs[3]; q[6] = uvs[0]; q[7] = uvs[3]; }
    else if (this.joints) { this._p4 ||= [null, null, null, null]; const p = this._p4; p[0] = a; p[1] = b; p[2] = c; p[3] = d; q = this._faceUV(p, nx, ny, nz); }
    const i = q ? this.vert(a[0], a[1], a[2], nx, ny, nz, col, ka, q[0], q[1]) : this.vert(a[0], a[1], a[2], nx, ny, nz, col, ka);
    if (q) {
      this.vert(b[0], b[1], b[2], nx, ny, nz, col, kb, q[2], q[3]);
      this.vert(c[0], c[1], c[2], nx, ny, nz, colTop, kc, q[4], q[5]);
      this.vert(d[0], d[1], d[2], nx, ny, nz, colTop, kd, q[6], q[7]);
    } else {
      this.vert(b[0], b[1], b[2], nx, ny, nz, col, kb);
      this.vert(c[0], c[1], c[2], nx, ny, nz, colTop, kc);
      this.vert(d[0], d[1], d[2], nx, ny, nz, colTop, kd);
    }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  quad2(a, b, c, d, col, colBack = col) { this.quad(a, b, c, d, col); this.quad(d, c, b, a, colBack); }

  tri(a, b, c, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const k = this.ao && nz < -0.5 ? 0.8 : 1;
    let q = null;
    if (this.joints) { this._p3 ||= [null, null, null]; const p = this._p3; p[0] = a; p[1] = b; p[2] = c; q = this._faceUV(p, nx, ny, nz); }
    const i = q ? this.vert(a[0], a[1], a[2], nx, ny, nz, col, k, q[0], q[1]) : this.vert(a[0], a[1], a[2], nx, ny, nz, col, k);
    if (q) { this.vert(b[0], b[1], b[2], nx, ny, nz, col, k, q[2], q[3]); this.vert(c[0], c[1], c[2], nx, ny, nz, col, k, q[4], q[5]); }
    else { this.vert(b[0], b[1], b[2], nx, ny, nz, col, k); this.vert(c[0], c[1], c[2], nx, ny, nz, col, k); }
    this.idx.push(i, i + 1, i + 2);
  }

  tri2(a, b, c, col, colBack = col) { this.tri(a, b, c, col); this.tri(c, b, a, colBack); }

  // Axis-aligned box (local frame). ao darkens the bottom edge of the side faces.
  box(x0, y0, z0, x1, y1, z1, col, { top = true, bottom = false, ao = this.ao && z1 - z0 > 0.4 ? 0.07 : 0, sides = 'nesw', topCol = col } = {}) {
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
      // domes and drums wide enough for coursed masonry wrap a whole number of blocks; smaller turnings stay jointless
      let rMax = 0;
      for (const p of prof) rMax = Math.max(rMax, p[0]);
      const blocks = this.joints && rMax * this.f.k >= 0.9 ? Math.max(2, Math.round(TAU * rMax * this.f.k / (UV_TILE / UV_COLS))) : 0;
      let arc = this.f.z(prof[0][1]);
      const arcBase = Math.floor(arc / UV_TILE);
      for (let i = 0; i < np; i++) {
        const p0 = prof[Math.max(0, i - 1)], p1 = prof[Math.min(np - 1, i + 1)];
        let tr = p1[0] - p0[0], tz = p1[1] - p0[1];
        const tl = Math.hypot(tr, tz) || 1;
        tr /= tl; tz /= tl;
        const sgn = inside ? -1 : 1;
        const c = colAt(i);
        if (i) arc += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]) * this.f.k;
        for (let j = 0; j <= seg; j++) {
          const a = phase + (j / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          const r = rr(prof[i][0], a);
          if (blocks) this.vert(cx + ca * r, cy + sa * r * sy, prof[i][1], ca * tz * sgn, sa * tz * sgn, -tr * sgn, c, 1, (j / seg) * blocks / UV_COLS, arc / UV_TILE - arcBase);
          else this.vert(cx + ca * r, cy + sa * r * sy, prof[i][1], ca * tz * sgn, sa * tz * sgn, -tr * sgn, c);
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
        if (this.uv) this.uv.push(this.sways ? 0 : this.uOff + this.bu, this.sways ? this.uv[ring * 2 + 1] : this.bv);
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
    if (this.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setIndex(this.idx);
    this._ico?.dispose(); this._ico0?.dispose();
    this.pos = this.nor = this.col = this.idx = this.uv = null;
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
  if (sag > 0) n = Math.round(n * 1.5 / 2) * 2;          // enough beads for a smooth catenary
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t)]);
  }
  // a swag swings most at mid-span, a hanging string at its free lower end
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz || 1;
  const hang = sag === 0 && Math.abs(dz) > Math.hypot(dx, dy);
  F.swayFn = (x, y, z) => { const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2, 0, 1); return hang ? t * 0.7 : 4 * t * (1 - t) * (0.35 + Math.min(0.65, sag)); };
  F.tube(pts, (t) => r * (0.82 + 0.36 * (Math.round(t * n) % 2)), 6, (t, i) => mul(cols[i % cols.length], 0.9 + 0.2 * hash3(i, a[0], b[1])), { caps: true });
  F.swayFn = null;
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
    M.quad([xa, ya, z], [xa + sx, ya, z], [xa + sx, ya + sy, z], [xa, ya + sy, z], mul(c, 0.93 + 0.11 * hash3(wx, wy, 7.7)), undefined, M.joints ? M.slabUV(wx, wy) : null);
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
  F.swayFn = (lx, ly, lz) => clamp((lz - z) / (r * 1.1), 0, 1) * 0.85;      // rooted cushions, nodding flower heads
  F.blob(x, y, z + r * 0.42, r, r, r * 0.55, leaf, { detail: 0, lump: 0.2, seed: x * 3.1 + y });
  F.blob(x + (rnd() - 0.5) * r, y + (rnd() - 0.5) * r, z + r * 0.5, r * 0.7, r * 0.7, r * 0.5, PAL.leafDark, { detail: 0, lump: 0.2, seed: y * 1.7 });
  const n = 6 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.9;
    bloom(F, x + Math.cos(a) * d, y + Math.sin(a) * d, z + r * (0.78 + rnd() * 0.25) - d * 0.35, r * 0.2, pal[Math.floor(rnd() * pal.length)]);
  }
  F.swayFn = null;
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
    const F = K.R;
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
    const P = K.P, F = K.R;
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
          const bk = (q) => [q[0] - 0.02 * cl, q[1], q[2] - 0.02 * sl];
          P.quad(A, B, Cc, D, fcol(i, k));
          P.quad(bk(B), bk(A), bk(D), bk(Cc), mul(PAL.pWing, i % 2 ? 0.9 : 0.75));
        }
      }
      const fn = [cl, 0, sl];
      for (let i = 0; i < n; i++) {
        const am = -1.78 + ((i + 0.5) / n) * 3.56;
        const rr = [0.52, 0.72, 0.9][i % 3];
        const p = pt(am, rr, 1);
        const ux = -Math.cos(am) * sl, uy = Math.sin(am), uz = Math.cos(am) * cl;      // radial
        ocellus(p[0], p[1], p[2], ux, uy, uz, 0, -Math.cos(am), Math.sin(am) * cl, fn[0], fn[1], fn[2], 0.07);
        if (i % 3 === 2) { const q = pt(am, 0.42, 1); ocellus(q[0], q[1], q[2], ux, uy, uz, 0, -Math.cos(am), Math.sin(am) * cl, fn[0], fn[1], fn[2], 0.05); }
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

// ---- precinct elements -----------------------------------------------------------------------------------------------------
const INLAY = C('#d9b25c');

function buildSite(K, vr, E) {
  const { zP } = E;
  const ay = vr.axisY, kc = vr.kund.center, kh = vr.kund.half, pk = vr.parikrama, md = vr.mandir;
  const oy = pk.half[1] + pk.width / 2;                                  // outer half-width shared by kund surround and parikrama
  const xW = kc[0] - oy, xE = pk.center[0] + pk.half[0] + pk.width / 2;
  const jx0 = md.center[0] - md.jagati[0] / 2, jx1 = md.center[0] + md.jagati[0] / 2;
  const jy0 = md.center[1] - md.jagati[1] / 2, jy1 = md.center[1] + md.jagati[1] / 2;
  const tx = vr.torana.pos[0], xA0 = vr.bounds[0] + 1.0;
  Object.assign(E, { xW, xE, oy });
  pave(K, xW, ay + kh, xE, ay + oy, zP, { pattern: (cx, cy, i, k, nx, ny) => (k === ny - 1 ? PAL.pink : null) });
  pave(K, xW, ay - oy, xE, ay - kh, zP, { pattern: (cx, cy, i, k) => (k === 0 ? PAL.pink : null) });
  pave(K, xW, ay - kh, kc[0] - kh, ay + kh, zP, { pattern: (cx, cy, i) => (i === 0 ? PAL.pink : null) });
  pave(K, kc[0] + kh, ay - kh, jx0, ay + kh, zP);
  pave(K, xE - pk.width, ay - kh, xE, ay + kh, zP, { pattern: (cx, cy, i, k, nx) => (i === nx - 1 ? PAL.pink : null) });
  // processional axis: a marble runner between pink sandstone borders, lotus medallion under the torana
  const axisPat = (cx, cy, i, k, nx, ny) => (k === 0 || k === ny - 1 ? PAL.pink : (k === ny / 2 - 1 || k === ny / 2 ? PAL.marbleShade : null));
  pave(K, xA0, ay - 3, tx - 2.2, ay + 3, zP, { ny: 8, pattern: axisPat });
  pave(K, tx + 2.2, ay - 3, xW, ay + 3, zP, { ny: 8, pattern: axisPat });
  pave(K, tx - 2.2, ay - 4.4, tx + 2.2, ay + 4.4, zP, { nx: 6, ny: 12, hole: [1, 4, 4, 7], pattern: (cx, cy, i, k, nx, ny) => (i === 0 || i === nx - 1 || k === 0 || k === ny - 1 ? PAL.pink : null) });
  medallion(K.S, tx, ay, zP, 4.4 / 3);
  const MG = [PAL.marigold, PAL.marigoldY, PAL.saffron], RS = [PAL.rose, PAL.roseLight, PAL.jasmine];
  for (const sg of [1, -1]) {
    bed(K, xA0 + 0.3, ay + sg * 3.15, tx - 2.6, ay + sg * 4.05, zP - 0.02, sg > 0 ? MG : RS);
    bed(K, tx + 2.6, ay + sg * 3.15, xW - 0.65, ay + sg * 4.05, zP - 0.02, sg > 0 ? RS : MG);
    bed(K, jx0 + 0.9, sg > 0 ? jy1 + 0.42 : jy0 - 1.02, jx1 - 0.2, sg > 0 ? jy1 + 1.02 : jy0 - 0.42, zP - 0.03, sg > 0 ? MG : [PAL.marigoldY, PAL.rose, PAL.jasmine], { spacing: 1.15, kerb: false });
  }
  bed(K, jx1 + 0.45, jy0 + 0.3, jx1 + 1.25, jy1 - 0.3, zP - 0.03, MG, { spacing: 1.15, kerb: false });
}

function buildTorana(K, vr, E) {
  const tr = vr.torana, k = (tr.height || 7.2) / 7.2;
  K.inFrame(tr.pos[0], tr.pos[1], E.zP, Math.PI / 2 + (tr.yaw || 0), k, () => {
    const S = K.S, B = K.B, F = K.F;
    const hw = (tr.width || 5.6) / 2 / k;
    for (const sg of [-1, 1]) {
      const px = sg * hw;
      S.rectSweep(px, 0, 0.62, 0.62, [[0.1, -0.05], [0.1, 0.18], [0.04, 0.26], [0.04, 0.34], [0.1, 0.42], [0.1, 0.5], [0, 0.56]], [PAL.pinkDeep, PAL.pink, PAL.pinkLight, PAL.pink, PAL.pinkDeep, PAL.pink]);
      S.box(px - 0.5, -0.5, 0.56, px + 0.5, 0.5, 1.9, PAL.pink, { ao: 0.1 });
      for (const fy of [1, -1]) {
        S.box(px - 0.26, fy > 0 ? 0.5 : -0.64, 0.9, px + 0.26, fy > 0 ? 0.64 : -0.5, 0.96, PAL.pinkLight, { bottom: true });
        slabV(S, px + 0.22 * fy, fy * 0.5, px - 0.22 * fy, fy * 0.5, 0.03, [[0, 0.96], [0.44, 0.96], [0.44, 1.42], [0.22, 1.62], [0, 1.42]], PAL.redDeep);
        diya(K, px, fy * 0.575, 0.96, 1.3);
      }
      S.rectSweep(px, 0, 0.5, 0.5, [[0, 1.9], [0.08, 1.96], [0.08, 2.06], [0, 2.12]], PAL.pinkLight);
      S.lathe(px, 0, [[0.5, 2.12], [0.46, 2.2], [0.44, 3.0], [0.5, 3.05], [0.5, 3.15], [0.43, 3.2], [0.42, 3.75]], 8, (i) => (i === 3 || i === 4 ? PAL.pinkLight : PAL.pink), { phase: TAU / 16 });
      S.rectSweep(px, 0, 0.42, 0.42, [[0, 3.75], [0.14, 3.85], [0.14, 3.95], [0.26, 4.08], [0.26, 4.2]], [PAL.pink, PAL.pinkLight, PAL.pink, PAL.pinkLight]);
      spire(K, px, 0, 5.45, 0.44, 0.9, { tiers: 4, poly: RATHA3, col: PAL.marble });
      // wing wall with marble coping and an end post
      const w0 = px + sg * 0.6, w1 = px + sg * 3.5;
      S.box(Math.min(w0, w1), -0.16, -0.05, Math.max(w0, w1), 0.16, 0.95, PAL.pink, { ao: 0.12 });
      K.M.box(Math.min(w0, w1), -0.22, 0.95, Math.max(w0, w1), 0.22, 1.05, PAL.marble, { bottom: true });
      S.box(w1 - 0.26, -0.26, -0.05, w1 + 0.26, 0.26, 1.35, PAL.pinkDeep, { ao: 0.1 });
      kalash(B, w1, 0, 1.35, 0.42, PAL.brass);
      garland(F, [px - sg * 0.5, 0.53, 3.6], [px - sg * 0.5, 0.53, 2.2], 0, 0.04, [PAL.marigold, PAL.marigoldY], 10);
      K.col.box(px - 0.6, -0.6, px + 0.6, 0.6, 0, 4.2);
      K.col.box(Math.min(w0, w1), -0.22, Math.max(w0, w1) + (sg > 0 ? 0.26 : 0), 0.22, 0, 1.5);
    }
    S.box(-hw - 0.95, -0.45, 4.2, hw + 0.95, 0.45, 4.62, PAL.pink, { bottom: true });
    S.rectSweep(0, 0, hw + 0.95, 0.45, [[0, 4.62], [0.1, 4.7], [0.1, 4.78], [0, 4.84]], PAL.pinkLight);
    S.box(-hw - 0.8, -0.36, 4.84, hw + 0.8, 0.36, 5.25, PAL.pinkDeep, { top: false });
    for (let x = -hw - 0.6; x <= hw + 0.61; x += 0.4) K.M.box(x - 0.09, -0.41, 4.9, x + 0.09, 0.41, 5.19, PAL.marble, { bottom: true });
    S.rectSweep(0, 0, hw + 0.8, 0.36, [[0, 5.25], [0.16, 5.35], [0.16, 5.45], [-0.36, 5.45]], [PAL.pinkLight, PAL.pink, PAL.pinkLight]);
    cuspArch(S, -hw + 0.4, 0, hw - 0.4, 0, 3.32, 4.2, 0.36, PAL.pinkLight, { n: 9, rise: 0.8, depth: 0.1, trim: INLAY });
    udgama(S, -1.3, 0, 1.3, 0, 5.45, 2.5, 1.1, 0.5, PAL.pink, 4);
    kalash(B, 0, 0, 6.55, 0.62);
    for (const bx of [-1.25, 0, 1.25]) {
      B.tube([[bx, 0, 4.0], [bx, 0, 3.12]], 0.008, 4, PAL.bronze, { caps: false });
      B.lathe(bx, 0, [[0.1, 2.93], [0.095, 2.95], [0.07, 3.02], [0.05, 3.09], [0.02, 3.13]], 10, PAL.brass, { smooth: true, capBottom: true });
    }
    garland(F, [-hw + 0.5, 0.2, 3.5], [0, 0.2, 3.5], 0.5);
    garland(F, [0, 0.2, 3.5], [hw - 0.5, 0.2, 3.5], 0.5);
    K.light(0, 0, 3.6, 0xffb35a, 13, 1.25, 1.2);
    // young champa and hibiscus on either side of the torana
    for (const [lx, ly, species, scale] of [[hw + 4.6, 0.3, 'champa', 0.5], [-hw - 4.6, 0.3, 'champa', 0.52], [hw + 2.2, -1.6, 'gudhal', 1.15], [-hw - 2.2, -1.6, 'gudhal', 1.1]]) E.flora.push({ species, x: K.f.x(lx, ly), y: K.f.y(lx, ly), scale });
  });
}

function buildKund(K, vr, E) {
  const kd = vr.kund, [cx, cy] = kd.center, half = kd.half, wh = kd.waterHalf, wz = kd.waterZ;
  const { zP, meshZ, sampler } = E;
  const S = K.S, n = Math.max(3, kd.steps || 7);
  const zLow = wz + 0.06, riser = (zP - zLow) / n;
  // highest rendered terrain under the square ring of half-size h
  const env = (h) => {
    let m = -1e9;
    const st = Math.max(8, Math.ceil(h * 5));
    for (let i = 0; i <= st; i++) {
      const t = -h + (2 * h * i) / st;
      m = Math.max(m, meshZ(cx + t, cy + h), meshZ(cx + t, cy - h), meshZ(cx + h, cy + t), meshZ(cx - h, cy + t));
    }
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) m = Math.max(m, sampler.landHeight(cx + sx * h, cy + sy * h));
    return m;
  };
  // widest regular tread that keeps every step clear of the carved terrain (the basin cut is narrow and 3 m coarse)
  let w = 0.3, clear = 0;
  for (const cand of [0.38, 0.36, 0.34, 0.32, 0.3]) {
    let c = 1e9;
    for (let k = 1; k <= n; k++) c = Math.min(c, zP - k * riser - env(wh + cand * (n + 1 - k)));
    clear = c;
    w = cand;
    if (c >= 0.04) break;
  }
  const hS = wh + n * w;
  E.kund = { tread: w, riser, clearance: clear, stepHalf: hS };
  // rim terrace
  const tp = (cxp, cyp, i, k, nx, ny, inner) => (inner ? PAL.pink : null);
  pave(K, cx - half, cy + hS, cx + half, cy + half, zP, { tile: 0.7, pattern: (a, b, i, k) => (k === 0 ? PAL.pink : null) });
  pave(K, cx - half, cy - half, cx + half, cy - hS, zP, { tile: 0.7, pattern: (a, b, i, k, nx, ny) => (k === ny - 1 ? PAL.pink : null) });
  pave(K, cx - half, cy - hS, cx - hS, cy + hS, zP, { tile: 0.7, pattern: (a, b, i, k, nx) => (i === nx - 1 ? PAL.pink : null) });
  pave(K, cx + hS, cy - hS, cx + half, cy + hS, zP, { tile: 0.7, pattern: (a, b, i) => (i === 0 ? PAL.pink : null) });
  void tp;
  // steps: dry flight to the water, three submerged steps, bed
  const prof = [[hS - half, zP]];
  const cols = [];
  for (let k = 1; k <= n; k++) {
    const h = hS - w * (k - 1), z = zP - k * riser;
    prof.push([h - half, z], [h - w - half, z]);
    const damp = k >= n - 1 ? 0.82 : 1;
    cols.push(mul(k % 2 ? PAL.buffDeep : PAL.pinkDeep, damp), mul(PAL.buffLight, damp));
  }
  const zu1 = Math.max(wz - 0.26, env(wh) + 0.06), zu2 = Math.max(zu1 - 0.3, env(wh - 0.5) + 0.06), zb = Math.max(kd.bedZ ?? wz - 0.9, env(wh - 1.0) + 0.06);
  prof.push([wh - half, zu1], [wh - 0.5 - half, zu1], [wh - 0.5 - half, zu2], [wh - 1.0 - half, zu2], [wh - 1.0 - half, zb], [-half, zb]);
  cols.push(PAL.greyDeep, PAL.moss, PAL.greyDeep, PAL.moss, mul(PAL.greyDeep, 0.8), PAL.bed);
  S.rectSweep(cx, cy, half, half, prof, cols, { seg: 1.3 });
  for (let k = 1; k <= n; k++) {
    const ho = hS - w * (k - 1), hi = ho - w, z = zP - k * riser;
    const q = [[-ho, -ho], [ho, -ho], [hi, -hi], [-hi, -hi]];
    for (let r = 0; r < 4; r++) {
      const c = Math.cos(r * Math.PI / 2), s = Math.sin(r * Math.PI / 2);
      K.col.walkQuad(...q.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c, z]));
    }
  }
  // low unseen kerb at the water line keeps walkers on the last dry step
  K.col.box(cx - wh - 0.02, cy - wh - 0.02, cx + wh + 0.02, cy + wh + 0.02, wz - 0.3, zLow + 0.74);
  // corner chhatris on the terrace, lamp plinths flanking each descent
  const tc = half - (half - hS) / 2;
  const cs = Math.min(1.6, (half - hS) - 0.5);
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) chhatri(K, cx + sx * tc, cy + sy * tc, zP, { size: cs, colH: 1.95, lamp: true });
  for (let r = 0; r < 4; r++) {
    const c = Math.cos(r * Math.PI / 2), s = Math.sin(r * Math.PI / 2);
    const at = (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
    for (const u of [-1.9, 1.9]) {
      const [px, py] = at(u, -(hS + 0.42));
      S.lathe(px, py, [[0.26, zP], [0.26, zP + 0.1], [0.19, zP + 0.16], [0.17, zP + 0.52], [0.24, zP + 0.6], [0.24, zP + 0.66]], 8, (i) => (i > 3 ? PAL.pinkLight : PAL.pink), { phase: TAU / 16, capTop: true });
      diya(K, px, py, zP + 0.66, 2.2, PAL.brass);
      K.col.post(px, py, 0.22, zP, zP + 1.2);
    }
    for (let u = -(hS - 1.9); u <= hS - 1.89; u += 1.45) {
      if (Math.abs(u) < 2.4 || Math.abs(u) > hS - 2.0) continue;
      const [px, py] = at(u, -(hS + 0.16));
      diya(K, px, py, zP, 1.25);
    }
    const zt = zP - 4 * riser;
    for (const u of [-4.4, -2.9, 2.9, 4.4]) { const [px, py] = at(u, -(hS - 3 * w - w / 2)); diya(K, px, py, zt, 1.2); }
    const [lx, ly] = at(0, -(hS + 0.2));
    K.light(lx, ly, zP + 0.7, 0xffa95a, 9, 0.9, 0.9);
  }
  // lotus pads and blooms on the water
  const F = K.F, rnd = K.rnd;
  const placed = [];
  const zl = wz + 0.03;
  for (let i = 0, tries = 0; i < (kd.lotusCount || 24) && tries < 600; tries++) {
    const u = (rnd() * 2 - 1) * (wh - 0.55), v = (rnd() * 2 - 1) * (wh - 0.55);
    if ((Math.abs(u) < 1.1 && Math.abs(v) > wh - 2.6) || (Math.abs(v) < 1.1 && Math.abs(u) > wh - 2.6)) continue;   // diya lanes
    if (placed.some(([a, b]) => Math.hypot(a - u, b - v) < 0.8)) continue;
    placed.push([u, v]);
    const x = cx + u, y = cy + v, r = 0.3 + rnd() * 0.2, a0 = rnd() * TAU;
    F.sway = 0.05;                                                          // pads barely drift, petals tremble
    // notched pad: pale waxy centre, darker scalloped rim that curls a little off the water
    const hue = 0.9 + rnd() * 0.2, o = F.vert(x, y, zl + 0.004, 0, 0, 1, mix(PAL.pad, PAL.leafLight, 0.5), hue);
    for (let s = 0; s <= 18; s++) {
      const a = a0 + (s / 20) * TAU, rr = r * (0.94 + 0.06 * Math.cos(s * 2.4)), ca = Math.cos(a), sa = Math.sin(a);
      F.vert(x + ca * rr, y + sa * rr, zl + 0.012, -ca * 0.2, -sa * 0.2, 0.98, s % 2 ? PAL.pad : PAL.padDark, hue);
      if (s) F.idx.push(o, o + s, o + s + 1);
    }
    if (i % 3 !== 1) {
      const bx = x + Math.cos(a0) * r * 0.3, by = y + Math.sin(a0) * r * 0.3, pr = 0.15 + rnd() * 0.06;
      F.swayFn = (lx, ly, lz) => 0.05 + clamp((lz - zl - 0.02) / 0.2, 0, 1) * 0.3;
      for (const [cnt, tilt, len, col] of [[8, 0.5, 1.25, PAL.lotus], [6, 1.05, 0.95, PAL.lotusPale]]) {
        for (let p = 0; p < cnt; p++) {
          const a = a0 + (p / cnt) * TAU + tilt, ca = Math.cos(a), sa = Math.sin(a);
          const L = pr * len, ct = Math.cos(tilt), st = Math.sin(tilt);
          const tip = [bx + ca * L * ct, by + sa * L * ct, zl + 0.02 + L * st];
          const mx = bx + ca * L * ct * 0.5, my = by + sa * L * ct * 0.5, mz = zl + 0.02 + L * st * 0.45;
          F.tri2([bx, by, zl + 0.02], [mx - sa * L * 0.26, my + ca * L * 0.26, mz], tip, col, mul(col, 0.85));
          F.tri2([bx, by, zl + 0.02], tip, [mx + sa * L * 0.26, my - ca * L * 0.26, mz], col, mul(col, 0.85));
        }
      }
      F.blob(bx, by, zl + 0.05, 0.03, 0.03, 0.03, PAL.marigoldY, { detail: 0, lump: 0, shade: 0.1 });
      F.swayFn = null;
    }
    i++;
  }
  F.sway = 0;
}

// Low pierced balustrade a..b on a floor at z (posts, jaali panels, a diya on alternate posts).
function balustrade(K, ax, ay, bx, by, z, { h = 0.86, lamps = true, skipFirst = false } = {}) {
  const M = K.M;
  const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 2.05));
  const yaw = Math.atan2(by - ay, bx - ax);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    if (!(i === 0 && skipFirst)) {
      M.obox(x, y, 0.11, 0.11, z, z + h + 0.06, yaw, PAL.marble, { ao: 0.08 });
      M.lathe(x, y, [[0.1, z + h + 0.06], [0.13, z + h + 0.1], [0.07, z + h + 0.17], [0.0, z + h + 0.24]], 6, PAL.marbleWarm);
      if (lamps && i % 2 === 0) diya(K, x + Math.cos(yaw + Math.PI / 2) * 0.0, y, z + h + 0.24, 1.15);
    }
    if (i < n) {
      const x1 = ax + (bx - ax) * ((i + 1) / n), y1 = ay + (by - ay) * ((i + 1) / n);
      const ux = (x1 - x) / (len / n), uy = (y1 - y) / (len / n);
      jaali(M, x + ux * 0.11, y + uy * 0.11, x1 - ux * 0.11, y1 - uy * 0.11, z + 0.08, z + h, PAL.marble, { pitch: 0.2, bar: 0.04 });
    }
  }
  K.col.wall(ax, ay, bx, by, z, z + 1.3);
}

// Framed blind niche with a stepped pediment and a diya ledge, on a wall face at (x, y) whose outward normal is `yaw`.
function niche(K, x, y, z, yaw, { w = 1.0, h = 1.5 } = {}) {
  K.inFrame(x, y, z, yaw - Math.PI / 2, 1, () => {
    // local: +y is the wall's outward normal, x runs along the wall
    const M = K.M;
    M.box(-w / 2 - 0.16, 0, 0, w / 2 + 0.16, 0.16, 0.1, PAL.marbleWarm, { bottom: true });
    M.box(-w / 2 - 0.12, 0, 0.1, -w / 2, 0.11, 0.1 + h, PAL.marble, { top: false });
    M.box(w / 2, 0, 0.1, w / 2 + 0.12, 0.11, 0.1 + h, PAL.marble, { top: false });
    M.quad([w / 2, 0.02, 0.1], [-w / 2, 0.02, 0.1], [-w / 2, 0.02, 0.1 + h], [w / 2, 0.02, 0.1 + h], PAL.marbleDeep, mul(PAL.marbleDeep, 0.8));
    jaali(M, -w / 2, 0.05, w / 2, 0.05, 0.1, 0.1 + h, PAL.marbleWarm, { pitch: 0.16, bar: 0.03, frame: 0.05, thick: 0.03 });
    M.box(-w / 2 - 0.2, 0, 0.1 + h, w / 2 + 0.2, 0.18, 0.22 + h, PAL.marbleWarm, { bottom: true });
    udgama(M, w / 2 + 0.2, 0.07, -w / 2 - 0.2, 0.07, 0.22 + h, w + 0.3, 0.6, 0.12, PAL.marble, 3);
    diya(K, 0, 0.1, 0.1, 1.3);
  });
}

function buildMandir(K, vr, E) {
  const md = vr.mandir, [mx, my] = md.center, { z0, zP } = E;
  const M = K.M, S = K.S, B = K.B, F = K.F, G = K.G;
  const zJ = z0 + md.jagatiH;
  const jx0 = mx - md.jagati[0] / 2, jx1 = mx + md.jagati[0] / 2, jy0 = my - md.jagati[1] / 2, jy1 = my + md.jagati[1] / 2;
  const sh = (md.stairW || 6.4) / 2 - 0.3, ch = sh + 1.0;      // clear stair half-width, bastion outer edge
  const nS = 7, rS = (zJ - zP) / nS, tS = 0.3;
  const sx0 = jx0 - 0.6, sxTop = sx0 + tS * (nS - 1), bx0 = jx0 - 0.75;

  // ---- jagati: moulded sandstone platform, open at the west stair --------------------------------------------------------
  const out = [[bx0, my - sh], [bx0, my - ch], [jx0, my - ch], [jx0, jy0], [jx1, jy0], [jx1, jy1], [jx0, jy1], [jx0, my + ch], [bx0, my + ch], [bx0, my + sh]];
  const JP = [[0.3, -0.06], [0.3, 0.12], [0.24, 0.2], [0.24, 0.26], [0.33, 0.32], [0.33, 0.4], [0.24, 0.46], [0.14, 0.5], [0.14, 0.86], [0.22, 0.92], [0.3, 1.0],
    [0.3, 1.06], [0.2, 1.1], [0.2, 1.22], [0.34, 1.29], [0.34, md.jagatiH], [0, md.jagatiH]].map(([o, z]) => [o, z0 + z * (md.jagatiH / 1.35)]);
  const JC = [PAL.pinkDeep, PAL.pink, PAL.pinkDeep, PAL.pinkLight, PAL.pinkLight, PAL.pink, PAL.pinkDeep, PAL.pink, PAL.pinkLight, PAL.pinkLight, PAL.pink, PAL.pinkDeep,
    PAL.pink, PAL.marbleShade, PAL.marble, PAL.marble];
  S.sweep(out, JP, JC, { seg: 1.25, capA: true, capB: true });
  // carved dado: pilaster blocks and marble diamond bosses
  for (let e = 0; e < out.length - 1; e++) {
    const a = out[e], b = out[e + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.9) continue;
    const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, nx = uy, ny = -ux, yaw = Math.atan2(uy, ux);
    const cnt = Math.max(1, Math.round(len / 1.2));
    for (let i = 0; i < cnt; i++) {
      const t = ((i + 0.5) / cnt) * len, x = a[0] + ux * t + nx * 0.16, y = a[1] + uy * t + ny * 0.16;
      S.obox(x, y, 0.13, 0.05, z0 + 0.5, z0 + 0.86, yaw, PAL.pinkLight, { top: false });
      const t2 = (i / cnt) * len;
      if (i > 0) {
        const bx = a[0] + ux * t2 + nx * 0.145, by = a[1] + uy * t2 + ny * 0.145, bz = z0 + 0.68;
        const tip = [bx + nx * 0.05, by + ny * 0.05, bz];
        const q = [[bx - ux * 0.12, by - uy * 0.12, bz], [bx, by, bz - 0.12], [bx + ux * 0.12, by + uy * 0.12, bz], [bx, by, bz + 0.12]];
        for (let k = 0; k < 4; k++) M.tri(q[k], q[(k + 1) % 4], tip, k < 2 ? PAL.marbleShade : PAL.marble);
      }
    }
  }
  K.col.path(out, z0 - 0.2, zJ);
  for (const sg of [1, -1]) {
    const y = my + sg * sh;
    const a = [bx0, y, z0], b = [sxTop, y, z0], c = [sxTop, y, zJ], d = [bx0, y, zJ];
    if (sg > 0) S.quad(a, b, c, d, PAL.pinkDeep, PAL.pink); else S.quad(b, a, d, c, PAL.pinkDeep, PAL.pink);
    K.col.wall(bx0, y, sxTop, y, z0, zJ + 0.2);
  }
  // stair
  for (let i = 1; i <= nS; i++) {
    const x = sx0 + tS * (i - 1), zl = zP + rS * (i - 1), zh = zP + rS * i;
    for (let s = 0; s < 4; s++) {
      const ya = my - sh + (s / 4) * 2 * sh, yb = my - sh + ((s + 1) / 4) * 2 * sh;
      M.quad([x, yb, zl], [x, ya, zl], [x, ya, zh], [x, yb, zh], PAL.marbleShade, PAL.marbleWarm);
      if (i < nS) M.quad([x, ya, zh], [x + tS, ya, zh], [x + tS, yb, zh], [x, yb, zh], PAL.marble);
    }
    if (i < nS) K.col.walkRect(x, my - sh, x + tS, my + sh, zh);
  }
  // floor: marble slabs with a pink inlay band following the edge
  const fpat = (cx, cy) => {
    const d = Math.min(cx - jx0, jx1 - cx, cy - jy0, jy1 - cy);
    return d > 0.85 && d < 1.7 ? PAL.pinkLight : (Math.floor(cx / 0.8) + Math.floor(cy / 0.8)) % 2 ? PAL.marbleWarm : PAL.marble;
  };
  const mp = md.mandapa, [px, py] = mp.center, hm = mp.size[0] / 2;
  const fo = { M, base: PAL.marble, alt: PAL.marbleWarm, pattern: fpat, walk: true };
  pave(K, jx0, jy0, sxTop, my - sh, zJ, fo);
  pave(K, jx0, my + sh, sxTop, jy1, zJ, fo);
  pave(K, sxTop, jy0, px - hm, jy1, zJ, fo);
  pave(K, px - hm, jy0, jx1, py - hm, zJ, fo);
  pave(K, px - hm, py + hm, jx1, jy1, zJ, fo);
  pave(K, px + hm, py - hm, jx1, py + hm, zJ, { ...fo, hole: null });
  for (const sg of [1, -1]) pave(K, bx0, sg > 0 ? my + sh : my - ch, jx0, sg > 0 ? my + ch : my - sh, zJ, { M, base: PAL.marbleWarm, alt: PAL.marble });
  // balustrade (open at the stair)
  const e = 0.14;
  balustrade(K, jx0 + e, jy0 + e, jx1 - e, jy0 + e, zJ);
  balustrade(K, jx1 - e, jy0 + e, jx1 - e, jy1 - e, zJ, { skipFirst: true });
  balustrade(K, jx1 - e, jy1 - e, jx0 + e, jy1 - e, zJ, { skipFirst: true });
  balustrade(K, jx0 + e, jy1 - e, jx0 + e, my + ch + 0.1, zJ, { skipFirst: true });
  balustrade(K, jx0 + e, my - ch - 0.1, jx0 + e, jy0 + e, zJ, { lamps: false });

  // ---- deepa-stambha lamp towers on the stair bastions -----------------------------------------------------------------------
  const stambha = (vr.lampPosts || []).filter(([x, y]) => x > bx0 - 0.5 && x < sxTop + 0.5 && Math.abs(Math.abs(y - my) - (sh + 0.5)) < 0.8);
  const spots = stambha.length === 2 ? stambha : [[jx0 + 0.4, my - sh - 0.5], [jx0 + 0.4, my + sh + 0.5]];
  E.stambha = spots;
  for (const [x, y] of spots) {
    S.lathe(x, y, [[0.44, zJ], [0.44, zJ + 0.12], [0.34, zJ + 0.2], [0.34, zJ + 0.44], [0.42, zJ + 0.52], [0.42, zJ + 0.6], [0.24, zJ + 0.68]], 8,
      (i) => (i > 3 ? PAL.pinkLight : PAL.pink), { phase: TAU / 16 });
    const H = 3.5, zb = zJ + 0.68;
    S.lathe(x, y, [[0.22, zb], [0.12, zb + H]], 8, (i) => (i ? PAL.pinkLight : PAL.pink), { phase: TAU / 16 });
    for (let t = 0; t < 5; t++) {
      const z = zb + 0.42 + t * 0.62, r = 0.22 - 0.1 * ((z - zb) / H);
      S.lathe(x, y, [[r, z - 0.07], [r + 0.2, z - 0.02], [r + 0.2, z + 0.02], [r, z + 0.04]], 8, PAL.pinkLight, { phase: TAU / 16 });
      for (let q = 0; q < 6; q++) { const a = (q / 6) * TAU + t * 0.5; diya(K, x + Math.cos(a) * (r + 0.13), y + Math.sin(a) * (r + 0.13), z + 0.02, 1.1, PAL.brass); }
    }
    S.lathe(x, y, [[0.12, zb + H], [0.26, zb + H + 0.1], [0.26, zb + H + 0.16], [0.1, zb + H + 0.22]], 8, PAL.pinkLight, { phase: TAU / 16 });
    kalash(B, x, y, zb + H + 0.2, 0.42);
    K.light(x, y, zb + 1.9, 0xffa94a, 11, 1.25, 1.3);
    K.col.post(x, y, 0.36, zJ, zJ + 2.4);
  }

  // ---- mandapa: open pillared hall ---------------------------------------------------------------------------------------------
  const zM = zJ + 0.15, hc = 3.5, zB0 = zM + hc, zB1 = zB0 + 0.42, zR = zJ + mp.h;
  M.rectSweep(px, py, hm, hm, [[0.12, zJ], [0.12, zJ + 0.09], [0.05, zM], [0, zM]], [PAL.marbleShade, PAL.marbleWarm, PAL.marble]);
  const g = [-(hm - 0.45), -2.2, 2.2, hm - 0.45];
  const R = 2 * 0.733;
  pave(K, px - hm, py - hm, px + hm, py + hm, zM, { M, nx: 14, ny: 14, hole: [5, 5, 8, 8],
    pattern: (cx, cy, i, k) => ((i + k) % 2 ? PAL.marbleCool : PAL.marble) });
  medallion(M, px, py, zM, (hm / 7) * 2, { petals: 16, ground: PAL.pinkLight, petal: PAL.marble, boss: INLAY, band: PAL.marbleWarm, outer: PAL.pink, corner: PAL.marbleCool });
  void R;
  for (const gx of g) for (const gy of g) { column(M, px + gx, py + gy, zM, hc); K.col.post(px + gx, py + gy, 0.3, zM, zM + 2.5); }
  // beams on every grid line
  for (const q of g) {
    M.box(px - hm + 0.12, py + q - 0.17, zB0, px + hm - 0.12, py + q + 0.17, zB1, PAL.marbleWarm, { bottom: true, top: false });
    M.box(px + q - 0.17, py - hm + 0.12, zB0, px + q + 0.17, py + hm - 0.12, zB1, PAL.marbleWarm, { bottom: true, top: false });
  }
  // cusped arches: every perimeter bay and the four sides of the central bay
  const arch = (ax, ay, bx, by) => {
    const wide = Math.hypot(bx - ax, by - ay) > 3.5;
    cuspArch(M, ax, ay, bx, by, zM + (wide ? 2.32 : 2.58), zB0, 0.2, PAL.marble, { n: wide ? 9 : 5, rise: wide ? 0.98 : 0.62, depth: wide ? 0.09 : 0.07, trim: INLAY });
  };
  for (let i = 0; i < 3; i++) {
    for (const q of [g[0], g[3]]) { arch(px + g[i], py + q, px + g[i + 1], py + q); arch(px + q, py + g[i], px + q, py + g[i + 1]); }
  }
  for (const q of [g[1], g[2]]) { arch(px + g[1], py + q, px + g[2], py + q); arch(px + q, py + g[1], px + q, py + g[2]); }
  // ceilings: flat coffers with rosettes in the aisles, a corbelled lotus dome over the central bay
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) {
    if (i === 1 && k === 1) continue;
    const xa = px + g[i], xb = px + g[i + 1], ya = py + g[k], yb = py + g[k + 1], cxm = (xa + xb) / 2, cym = (ya + yb) / 2;
    M.quad([xa, yb, zB1], [xb, yb, zB1], [xb, ya, zB1], [xa, ya, zB1], PAL.marbleShade);
    const rr = Math.min(xb - xa, yb - ya) * 0.3;
    for (let s = 0; s < 12; s++) {
      const a0 = (s / 12) * TAU, a1 = ((s + 1) / 12) * TAU;
      M.tri([cxm, cym, zB1 - 0.05], [cxm + Math.cos(a1) * rr, cym + Math.sin(a1) * rr, zB1 - 0.02], [cxm + Math.cos(a0) * rr, cym + Math.sin(a0) * rr, zB1 - 0.02], s % 2 ? PAL.pinkLight : INLAY);
    }
  }
  const rc = 2.36;
  M.lathe(px, py, [[rc, zB1], [rc, zB1 + 0.25], [2.0, zB1 + 0.25], [2.0, zB1 + 0.55], [1.6, zB1 + 0.78], [1.6, zB1 + 1.0], [1.15, zB1 + 1.25], [1.15, zB1 + 1.45],
    [0.6, zB1 + 1.66], [0.6, zB1 + 1.8], [0.0, zB1 + 1.86]], 16, (i) => (i % 2 ? PAL.marbleWarm : PAL.marbleShade), { inside: true, smooth: false });
  M.lathe(px, py, [[0, zB1 + 1.22], [0.16, zB1 + 1.3], [0.3, zB1 + 1.5], [0.22, zB1 + 1.7], [0.36, zB1 + 1.86]], 10, INLAY, { smooth: true });
  for (let q = 0; q < 4; q++) {
    const a = q * Math.PI / 2 + Math.PI / 4, a0 = Math.acos(2.2 / rc) + q * Math.PI / 2, a1 = Math.PI / 2 - Math.acos(2.2 / rc) + q * Math.PI / 2;
    const cnr = [px + Math.cos(a) * 2.2 * Math.SQRT2, py + Math.sin(a) * 2.2 * Math.SQRT2, zB1];
    for (let s = 0; s < 4; s++) {
      const b0 = a0 + (a1 - a0) * (s / 4), b1 = a0 + (a1 - a0) * ((s + 1) / 4);
      M.tri(cnr, [px + Math.cos(b0) * rc, py + Math.sin(b0) * rc, zB1], [px + Math.cos(b1) * rc, py + Math.sin(b1) * rc, zB1], PAL.marbleShade);
    }
  }
  // eave, fascia, roof terrace, parapet with merlons
  M.rectSweep(px, py, hm + 0.02, hm + 0.02, [[0, zB1 - 0.06], [0.86, zB1 - 0.3], [0.9, zB1 - 0.24], [0.06, zB1 + 0.12], [0.06, zR], [0.12, zR + 0.04], [0.12, zR + 0.44],
    [0.18, zR + 0.48], [0.18, zR + 0.56], [-0.14, zR + 0.56], [-0.14, zR]], [mul(PAL.marbleShade, 0.85), PAL.marbleWarm, PAL.marble, PAL.marbleWarm, PAL.marbleShade, PAL.marble, PAL.marbleWarm, PAL.marble, PAL.marbleWarm, PAL.marbleShade], { seg: 1.3 });
  M.quad([px - hm, py - hm, zR], [px + hm, py - hm, zR], [px + hm, py + hm, zR], [px - hm, py + hm, zR], PAL.marbleShade);
  for (let s = 0; s < 4; s++) {
    const c = Math.cos(s * Math.PI / 2), sn = Math.sin(s * Math.PI / 2);
    for (let u = -hm + 0.5; u <= hm - 0.49; u += 0.47) {
      const ax = px + (u - 0.16) * c + (hm + 0.02) * sn, ay = py + (u - 0.16) * sn - (hm + 0.02) * c;
      const bx = px + (u + 0.16) * c + (hm + 0.02) * sn, by = py + (u + 0.16) * sn - (hm + 0.02) * c;
      slabV(M, ax, ay, bx, by, 0.14, [[0, zR + 0.56], [0.32, zR + 0.56], [0.32, zR + 0.72], [0.16, zR + 0.86], [0, zR + 0.72]], PAL.marble);
    }
    const bxm = px + (hm + 0.45) * sn, bym = py - (hm + 0.45) * c;
    for (const q of g) M.obox(bxm + q * c, bym + q * sn, 0.09, 0.42, zB1 - 0.5, zB1 - 0.2, s * Math.PI / 2, PAL.marbleWarm, { bottom: true });
  }
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const sv = K.S; K.S = M;
    chhatri(K, px + sx * (hm - 1.0), py + sy * (hm - 1.0), zR, { size: 1.5, colH: 1.25, plinth: 0.14, body: PAL.marble, collide: false });
    K.S = sv;
  }
  // central dome on a stepped octagonal drum
  M.lathe(px, py, [[3.3, zR], [3.3, zR + 0.3], [3.02, zR + 0.3], [3.02, zR + 0.62], [2.8, zR + 0.62], [2.8, zR + 1.02], [2.98, zR + 1.08], [2.98, zR + 1.2], [2.6, zR + 1.2]], 8,
    (i) => (i % 2 ? PAL.marbleWarm : PAL.marble), { phase: TAU / 16 });
  M.lathe(px, py, domeProfile(2.62, 2.5, 11, 0.07, zR + 1.2), 32, (i) => (i < 2 ? PAL.marbleWarm : PAL.marble), { smooth: true, rib: { n: 16, amp: 0.012 } });
  const zt = zR + 3.7;
  M.lathe(px, py, [[0.55, zt - 0.08], [0.82, zt + 0.04], [0.62, zt + 0.18], [0.3, zt + 0.26]], 24, PAL.marbleWarm, { smooth: true, rib: { n: 12, amp: 0.09 }, capTop: true });
  kalash(B, px, py, zt + 0.24, 1.0);
  // hanging lamps in the aisles
  for (const [lx, ly] of [[px, py - 3.5], [px, py + 3.5], [px + 3.5, py - 3.5], [px + 3.5, py + 3.5]]) {
    B.tube([[lx, ly, zB1], [lx, ly, zM + 2.95]], 0.008, 4, PAL.bronze, { caps: false });
    B.lathe(lx, ly, [[0.03, zM + 2.62], [0.13, zM + 2.7], [0.16, zM + 2.8], [0.09, zM + 2.9], [0.02, zM + 2.96]], 10, PAL.brass, { smooth: true });
    G.lathe(lx, ly, [[0.02, zM + 2.5], [0.09, zM + 2.56], [0.1, zM + 2.63], [0.04, zM + 2.66]], 8, mul(PAL.glow, 0.8), { smooth: true });
    K.flame(lx, ly, zM + 2.5, 1.4);
  }
  K.light(px, py - 3.2, zM + 2.6, 0xffb868, 10, 1.0, 1.6);
  K.light(px, py + 3.2, zM + 2.6, 0xffb868, 10, 1.0, 1.6);
  K.col.walkRect(px - hm, py - hm, px + hm, py + hm, zM);

  // ---- antarala + garbhagriha ------------------------------------------------------------------------------------------------
  const gg = md.garbhagriha, [gx, gy] = gg.center, gh = gg.size[0] / 2, gi = gh - 0.6;
  const zA = zM + 0.15, zW = zJ + gg.h, ax0 = px + hm, ax1 = gx - gh, an = 0.86 * gh, ai = an - 0.4;
  const zC = zB1;
  // exterior skin: sandstone base mouldings, marble walls, cornice — one outline around antarala and sanctum
  const path = [[ax0, gy - an]];
  for (let q = 3; q < 6; q++) for (let i = 0; i < 9; i++) { const p = RATHA5[((q % 4) * 9 + i)]; path.push([gx + p[0] * gh, gy + p[1] * gh]); }
  path.push([ax0, gy + an]);
  S.sweep(path, [[0.16, zJ], [0.16, zJ + 0.14], [0.1, zJ + 0.2], [0.1, zJ + 0.26], [0.19, zJ + 0.33], [0.19, zJ + 0.43], [0.1, zJ + 0.5], [0.04, zJ + 0.54], [0.04, zJ + 0.62],
    [0.12, zJ + 0.68], [0.12, zJ + 0.74], [0, zJ + 0.8]], [PAL.pinkDeep, PAL.pink, PAL.pinkDeep, PAL.pinkLight, PAL.pinkLight, PAL.pink, PAL.pinkDeep, PAL.pink, PAL.pinkLight, PAL.pinkLight, PAL.pink], { capA: true, capB: true });
  const zm = zJ + 0.8 + (zW - zJ - 0.8) * 0.56;
  M.sweep(path, [[0, zJ + 0.8], [0, zm - 0.07], [0.05, zm - 0.03], [0.05, zm + 0.03], [0, zm + 0.07], [0, zW - 0.62], [0.05, zW - 0.58], [0.05, zW - 0.5], [0, zW - 0.46], [0, zW - 0.3],
    [0.1, zW - 0.24], [0.2, zW - 0.12], [0.22, zW - 0.04], [0.22, zW], [-0.4, zW]],
  [PAL.marble, PAL.marbleWarm, INLAY, PAL.marbleWarm, PAL.marble, PAL.marbleWarm, PAL.marbleWarm, PAL.marbleWarm, PAL.marble, PAL.marbleShade, PAL.marbleWarm, PAL.marble, PAL.marble, PAL.marbleWarm], { capA: true, capB: true });
  for (const [nx, ny] of [[0, -1], [1, 0], [0, 1]]) niche(K, gx + nx * gh, gy + ny * gh, zJ + 1.15, Math.atan2(ny, nx), { w: 1.05, h: 1.55 });
  for (const sg of [1, -1]) niche(K, (ax0 + ax1) / 2 + 0.2, gy + sg * an, zJ + 1.3, sg * Math.PI / 2, { w: 1.2, h: 1.4 });
  // antarala interior
  for (const sg of [1, -1]) {
    const y = gy + sg * ai;
    const a = [ax0, y, zA], b = [ax1, y, zA], c = [ax1, y, zC], d = [ax0, y, zC];
    if (sg > 0) M.quad(a, b, c, d, PAL.marbleShade, PAL.marbleWarm); else M.quad(b, a, d, c, PAL.marbleShade, PAL.marbleWarm);
    M.box(ax0, Math.min(y, gy + sg * an), zJ, ax0 + 0.02, Math.max(y, gy + sg * an), zW, PAL.marbleWarm, { top: false, sides: 'w' });
    jaali(M, ax0 + 0.55, y - sg * 0.03, ax1 - 0.55, y - sg * 0.03, zA + 0.95, zA + 2.45, PAL.marble, { pitch: 0.16, bar: 0.03, thick: 0.04 });
    K.col.box(ax0, Math.min(y, gy + sg * an), ax1, Math.max(y, gy + sg * an), zJ, zW);
  }
  pave(K, ax0, gy - ai, ax1, gy + ai, zA, { M, nx: 3, ny: 5, pattern: (cx, cy, i, k) => ((i + k) % 2 ? PAL.marbleWarm : PAL.marble) });
  M.quad([ax0, gy + ai, zM], [ax0, gy - ai, zM], [ax0, gy - ai, zA], [ax0, gy + ai, zA], PAL.marbleShade);
  M.quad([ax0, gy + ai, zC], [ax1, gy + ai, zC], [ax1, gy - ai, zC], [ax0, gy - ai, zC], PAL.marbleShade);
  M.quad([ax0, gy - an, zW], [gx - an, gy - an, zW], [gx - an, gy + an, zW], [ax0, gy + an, zW], PAL.marbleShade);
  M.quad([ax0, gy + an, zR], [ax0, gy - an, zR], [ax0, gy - an, zW], [ax0, gy + an, zW], PAL.marbleWarm);
  // sanctum doorway wall (seen from the antarala), reveal, frame
  const dw = 0.95, dh = 2.85, xi = gx - gi;
  M.quad([ax1, gy + ai, zA], [ax1, gy + dw, zA], [ax1, gy + dw, zC], [ax1, gy + ai, zC], PAL.marbleWarm);
  M.quad([ax1, gy - dw, zA], [ax1, gy - ai, zA], [ax1, gy - ai, zC], [ax1, gy - dw, zC], PAL.marbleWarm);
  M.quad([ax1, gy + dw, zA + dh], [ax1, gy - dw, zA + dh], [ax1, gy - dw, zC], [ax1, gy + dw, zC], PAL.marbleWarm);
  M.quad([ax1, gy - dw, zA], [xi, gy - dw, zA], [xi, gy - dw, zA + dh], [ax1, gy - dw, zA + dh], PAL.marbleShade);
  M.quad([xi, gy + dw, zA], [ax1, gy + dw, zA], [ax1, gy + dw, zA + dh], [xi, gy + dw, zA + dh], PAL.marbleShade);
  M.quad([ax1, gy - dw, zA + dh], [xi, gy - dw, zA + dh], [xi, gy + dw, zA + dh], [ax1, gy + dw, zA + dh], PAL.marbleShade);
  M.quad([ax1, gy - dw, zA], [ax1, gy + dw, zA], [xi, gy + dw, zA], [xi, gy - dw, zA], PAL.marbleWarm);
  for (const sg of [1, -1]) {
    M.box(ax1 - 0.1, gy + sg * dw + (sg > 0 ? 0 : -0.3), zA, ax1, gy + sg * dw + (sg > 0 ? 0.3 : 0), zA + dh + 0.2, PAL.marble, { top: false });
    B.box(ax1 - 0.115, gy + sg * dw + (sg > 0 ? 0.05 : -0.11), zA + 0.1, ax1 - 0.1, gy + sg * dw + (sg > 0 ? 0.11 : -0.05), zA + dh, PAL.gold, { top: false });
  }
  M.box(ax1 - 0.14, gy - dw - 0.45, zA + dh, ax1, gy + dw + 0.45, zA + dh + 0.36, PAL.marbleWarm, { bottom: true });
  B.box(ax1 - 0.155, gy - dw - 0.3, zA + dh + 0.06, ax1 - 0.14, gy + dw + 0.3, zA + dh + 0.11, PAL.gold);
  slabV(B, ax1 - 0.16, gy + 0.2, ax1 - 0.16, gy - 0.2, 0.03, Array.from({ length: 12 }, (_, i) => [0.2 + Math.cos((i / 12) * TAU) * 0.15, zA + dh + 0.2 + Math.sin((i / 12) * TAU) * 0.13]), PAL.gold);
  udgama(M, ax1 - 0.07, gy + dw + 0.35, ax1 - 0.07, gy - dw - 0.35, zA + dh + 0.36, 2 * dw + 0.6, 0.4, 0.12, PAL.marble, 3);
  M.prism(Array.from({ length: 9 }, (_, i) => [ax1 - 0.12 - Math.sin((i / 8) * Math.PI) * 0.62, gy + Math.cos((i / 8) * Math.PI) * 0.95]), zA, zA + 0.035, PAL.pinkLight);
  // garland rope on brass posts closes the threshold (visitors take darshan from the antarala)
  for (const sg of [1, -1]) {
    B.lathe(ax1 - 0.4, gy + sg * 0.86, [[0.07, zA], [0.03, zA + 0.05], [0.022, zA + 0.86], [0.05, zA + 0.9], [0.0, zA + 0.97]], 8, PAL.brass, { smooth: true });
  }
  garland(F, [ax1 - 0.4, gy - 0.86, zA + 0.88], [ax1 - 0.4, gy + 0.86, zA + 0.88], 0.2, 0.04, [PAL.marigold, PAL.jasmine, PAL.rose], 14);
  K.col.walkRect(ax0, gy - ai, xi, gy + ai, zA);
  K.col.box(ax1 - 0.3, gy - gh, gx + gh, gy + gh, zJ, zW);
  // sanctum interior
  const wI = mul(PAL.marbleWarm, 0.94);
  M.quad([xi, gy - gi, zA], [gx + gi, gy - gi, zA], [gx + gi, gy + gi, zA], [xi, gy + gi, zA], PAL.marbleCool);
  M.quad([xi, gy + gi, zC], [gx + gi, gy + gi, zC], [gx + gi, gy - gi, zC], [xi, gy - gi, zC], PAL.marbleShade);
  M.quad([xi, gy - gi, zA], [xi, gy - gi, zC], [gx + gi, gy - gi, zC], [gx + gi, gy - gi, zA], wI);
  M.quad([gx + gi, gy + gi, zA], [gx + gi, gy + gi, zC], [xi, gy + gi, zC], [xi, gy + gi, zA], wI);
  M.quad([gx + gi, gy - gi, zA], [gx + gi, gy - gi, zC], [gx + gi, gy + gi, zC], [gx + gi, gy + gi, zA], wI);
  M.quad([xi, gy - dw, zA], [xi, gy - dw, zC], [xi, gy - gi, zC], [xi, gy - gi, zA], wI);
  M.quad([xi, gy + gi, zA], [xi, gy + gi, zC], [xi, gy + dw, zC], [xi, gy + dw, zA], wI);
  M.quad([xi, gy + dw, zA + dh], [xi, gy + dw, zC], [xi, gy - dw, zC], [xi, gy - dw, zA + dh], wI);

  // ---- altar: marble simhasan under a gilded mandap; flute, peacock feathers, garlands, lamps, radiant aureole ----------------
  const tier = (x0, x1, hy, za, h, col) => {
    M.rectSweep((x0 + x1) / 2, gy, (x1 - x0) / 2, hy, [[0.03, za], [0.03, za + 0.06], [0, za + 0.09], [0, za + h - 0.07], [0.04, za + h - 0.04], [0.04, za + h], [-hy, za + h]],
      [PAL.marbleWarm, PAL.marbleShade, col, PAL.marbleWarm, INLAY, col]);
  };
  const xb = gx + gi;
  tier(xb - 1.9, xb, 1.55, zA, 0.4, PAL.marble);
  tier(xb - 1.5, xb, 1.2, zA + 0.4, 0.32, PAL.marbleWarm);
  const zt2 = zA + 0.72, sxc = xb - 0.75;
  { const sv = [K.S, K.M]; K.S = B; K.M = B;
    chhatri(K, sxc, gy, zt2, { size: 1.5, colH: 1.45, plinth: 0, body: PAL.gold, domeCol: PAL.gold, collide: false });
    [K.S, K.M] = sv; }
  tier(sxc - 0.5, sxc + 0.45, 0.5, zt2, 0.2, PAL.marble);
  const zs = zt2 + 0.2;
  K.P.box(sxc - 0.44, gy - 0.44, zs, sxc + 0.4, gy + 0.44, zs + 0.1, PAL.royal, { topCol: mul(PAL.royal, 1.15) });
  for (const sg of [1, -1]) K.R.tube([[sxc - 0.4, gy + sg * 0.4, zs + 0.16], [sxc + 0.36, gy + sg * 0.4, zs + 0.16]], 0.075, 7, PAL.maroon);
  // flute on a small brass rest, three peacock feathers rising behind it
  for (const sg of [1, -1]) B.tube([[sxc - 0.2, gy + sg * 0.2, zs + 0.1], [sxc - 0.2, gy + sg * 0.2, zs + 0.24]], 0.012, 5, PAL.brass);
  B.tube([[sxc - 0.2, gy - 0.3, zs + 0.25], [sxc - 0.2, gy + 0.3, zs + 0.27]], 0.014, 6, (t, i) => (i % 2 ? PAL.gold : PAL.brass));
  K.R.blob(sxc - 0.2, gy + 0.31, zs + 0.2, 0.02, 0.02, 0.06, PAL.maroon, { detail: 0, lump: 0, shade: 0.1 });
  B.lathe(sxc + 0.1, gy, [[0.05, zs + 0.1], [0.07, zs + 0.16], [0.04, zs + 0.24], [0.055, zs + 0.27]], 8, PAL.brass, { smooth: true });
  for (const fa of [-0.32, 0, 0.32]) {
    const L = fa === 0 ? 0.74 : 0.62, ty = gy + Math.sin(fa) * L, tz = zs + 0.27 + Math.cos(fa) * L, fx = sxc + 0.08;
    K.P.tube([[sxc + 0.1, gy, zs + 0.27], [fx, gy + Math.sin(fa) * L * 0.5, zs + 0.27 + Math.cos(fa) * L * 0.52], [fx, ty, tz]], 0.006, 4, PAL.pGreen, { caps: false });
    for (const [k, col, dxo] of [[1, PAL.pGreen, 0], [0.72, PAL.pBronze, 0.004], [0.46, PAL.pTeal, 0.008], [0.24, PAL.pEye, 0.012]]) {
      const pts = [];
      for (let q = 0; q < 10; q++) { const a = (q / 10) * TAU; pts.push([fx - dxo, ty + Math.sin(a) * 0.075 * k, tz - 0.02 + Math.cos(a) * 0.105 * k]); }
      for (let q = 1; q < 9; q++) K.P.tri(pts[0], pts[q + 1], pts[q], col);
    }
  }
  // aureole behind the seat
  const zr = zs + 0.78, xr = sxc + 0.52;
  const gp = (a, r) => [xr, gy + Math.sin(a) * r, zr + Math.cos(a) * r];
  for (let s = 0; s < 24; s++) {
    const a0 = (s / 24) * TAU, a1 = ((s + 1) / 24) * TAU, am = (a0 + a1) / 2;
    const i0 = G.vert(xr, gy, zr, -1, 0, 0, [1, 0.95, 0.78]);
    const pa = gp(a0, 0.4), pb = gp(a1, 0.4);
    G.vert(pb[0], pb[1], pb[2], -1, 0, 0, [1, 0.74, 0.34]); G.vert(pa[0], pa[1], pa[2], -1, 0, 0, [1, 0.74, 0.34]);
    G.idx.push(i0, i0 + 1, i0 + 2);
    const tip = gp(am, s % 2 ? 0.62 : 0.5);
    const i1 = G.vert(pa[0], pa[1], pa[2], -1, 0, 0, [0.95, 0.62, 0.24]);
    G.vert(pb[0], pb[1], pb[2], -1, 0, 0, [0.95, 0.62, 0.24]); G.vert(tip[0], tip[1], tip[2], -1, 0, 0, [0.5, 0.26, 0.06]);
    G.idx.push(i1, i1 + 2, i1 + 1);
  }
  // garlands, lamps, offerings
  const fz = zt2 + 1.45;
  garland(F, [sxc - 0.6, gy - 0.6, fz], [sxc - 0.6, gy + 0.6, fz], 0.34, 0.04, [PAL.marigold, PAL.marigoldY], 14);
  garland(F, [sxc - 0.62, gy - 0.6, fz], [sxc - 0.62, gy + 0.6, fz], 0.62, 0.035, [PAL.rose, PAL.jasmine], 14);
  for (const sg of [1, -1]) {
    garland(F, [sxc - 0.62, gy + sg * 0.6, fz], [sxc - 0.62, gy + sg * 0.6, zt2 + 0.25], 0, 0.035, [PAL.marigold, PAL.jasmine], 10);
    const lx = xb - 1.62, ly = gy + sg * 1.28, zl = zA + 0.4;
    B.lathe(lx, ly, [[0.11, zl], [0.04, zl + 0.05], [0.025, zl + 0.3], [0.05, zl + 0.34], [0.025, zl + 0.4], [0.025, zl + 0.72], [0.1, zl + 0.76], [0.11, zl + 0.8]], 10, PAL.brass, { smooth: true, capTop: true });
    for (let q = 0; q < 5; q++) K.flame(lx + Math.cos(q * 1.257) * 0.08, ly + Math.sin(q * 1.257) * 0.08, zl + 0.81, 1.0);
    // kalash with a coconut on mango leaves
    const kx = xb - 1.3, ky = gy + sg * 0.98, kz = zA + 0.72;
    B.lathe(kx, ky, [[0.05, kz], [0.1, kz + 0.06], [0.11, kz + 0.14], [0.06, kz + 0.2], [0.075, kz + 0.23]], 10, PAL.copper, { smooth: true });
    for (let q = 0; q < 5; q++) { const a = q * 1.257; F.tri2([kx, ky, kz + 0.22], [kx + Math.cos(a) * 0.13, ky + Math.sin(a) * 0.13, kz + 0.3], [kx + Math.cos(a + 0.5) * 0.06, ky + Math.sin(a + 0.5) * 0.06, kz + 0.25], PAL.leaf); }
    F.blob(kx, ky, kz + 0.29, 0.055, 0.055, 0.065, PAL.wood, { detail: 0, lump: 0, shade: 0.2 });
  }
  for (let q = -3; q <= 3; q++) diya(K, xb - 1.78, gy + q * 0.38, zA + 0.4, 1.15, PAL.brass);
  B.lathe(xb - 1.66, gy, [[0.2, zA + 0.4], [0.22, zA + 0.415], [0.23, zA + 0.43]], 12, PAL.brass, { smooth: true, capTop: true });
  for (let q = 0; q < 6; q++) bloom(F, xb - 1.66 + Math.cos(q) * 0.11, gy + Math.sin(q) * 0.11, zA + 0.46, 0.04, q % 2 ? PAL.lotus : PAL.marigoldY);
  K.light(gx - 0.2, gy, zA + 2.3, 0xffc878, 9, 1.3, 3.0, 'sanctum');

  // ---- shikhara: latina spire with engaged urushringas and corner kutas ------------------------------------------------------
  const shk = md.shikhara, hTop = z0 + (shk?.h || 15.5);
  const gs = gh * 0.985, sTop = gs * 0.34;
  const fin = 0.05 * gs + 0.13 * gs + 0.56 * sTop * 1.16 + 0.07 * gs + sTop * 1.5;
  const top = spire(K, gx, gy, zW, gs, Math.max(4, hTop - zW - fin), { tiers: 12 });
  for (const [nx, ny] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) spire(K, gx + nx * 1.62, gy + ny * 1.62, zW, 1.2, 3.9, { tiers: 7, poly: RATHA3 });
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) spire(K, gx + sx * (gs * 0.86 - 0.42), gy + sy * (gs * 0.86 - 0.42), zW, 0.62, 1.9, { tiers: 5, poly: RATHA3 });
  // sukanasa: barrel-fronted gable over the antarala with a gilded sun medallion
  const sxf = gx - gh - 0.95, so = [];
  for (let i = 0; i <= 14; i++) { const u = i / 14; so.push([3.4 * (1 - u), zW + 2.3 * Math.pow(1 - Math.pow(Math.abs(2 * u - 1), 2.2), 0.6)]); }
  slabV(M, sxf + 0.75, gy + 1.7, sxf + 0.75, gy - 1.7, 1.5, so, PAL.marble, { edge: PAL.marbleWarm });
  const ring = Array.from({ length: 16 }, (_, i) => [1.7 + Math.cos((i / 16) * TAU) * 0.62, zW + 0.98 + Math.sin((i / 16) * TAU) * 0.62]);
  slabV(M, sxf - 0.02, gy + 1.7, sxf - 0.02, gy - 1.7, 0.06, ring, PAL.marbleWarm);
  slabV(B, sxf - 0.06, gy + 1.7, sxf - 0.06, gy - 1.7, 0.04, ring.map(([u, z]) => [1.7 + (u - 1.7) * 0.72, zW + 0.98 + (z - zW - 0.98) * 0.72]), PAL.gold);
  kalash(B, sxf + 0.3, gy, zW + 2.3, 0.5);
  // flag mast
  B.tube([[gx, gy, top - 0.1], [gx, gy, top + 1.5]], 0.022, 5, PAL.brass);
  E.pennant = [gx, gy, top + 1.42];
  E.mandir = { zJ, zM, zA, zB0, sxTop, jx0, jx1, jy0, jy1, top, zR, zW, hm, px, gx, gs };
}

function buildGhat(K, vr, E) {
  const gh = vr.ghat, { meshZ, sampler } = E;
  const yaw = gh.yaw, cn = Math.cos(yaw), sn = Math.sin(yaw), [gx, gy] = gh.center, hw = gh.halfWidth;
  const toLocal = ([x, y]) => [(x - gx) * cn + (y - gy) * sn, -(x - gx) * sn + (y - gy) * cn];
  const toPlan = (u, v) => [gx + u * cn - v * sn, gy + u * sn + v * cn];
  const zT = gh.topZ + PAVE, zLow = gh.waterZ + 0.05, back = -(gh.landLen + 2.5);
  // highest terrain across the ghat width, per 0.1 m of u (the shore is only carved near the water line)
  const U0 = back - 1, envA = [];
  for (let i = 0; i <= Math.ceil((gh.waterLen + 3 - U0) / 0.1); i++) {
    const u = U0 + i * 0.1;
    let m = -1e9;
    for (let v = -hw - 0.3; v <= hw + 0.31; v += 0.5) { const p = toPlan(u, v); m = Math.max(m, meshZ(p[0], p[1])); }
    for (const v of [-hw, -hw / 2, 0, hw / 2, hw]) { const p = toPlan(u, v); m = Math.max(m, sampler.heightAt(p[0], p[1])); }
    envA.push(m);
  }
  const env = (u) => { const i = clamp(Math.floor((u - U0) / 0.1), 0, envA.length - 2); return Math.max(envA[i], envA[i + 1]); };
  const firstBelow = (z, from) => { for (let u = from; u < gh.waterLen + 2.9; u += 0.05) if (env(u) < z) return u; return gh.waterLen + 2.9; };
  const n = Math.max(2, Math.ceil((zT - zLow) / 0.195)), riser = (zT - zLow) / n;
  const umin = [];
  for (let k = 1; k <= n; k++) umin.push(firstBelow(zT - k * riser - 0.04, -gh.landLen));
  let w = 0.5, uS = -gh.landLen;
  for (let c = 1.5; c >= 0.5; c -= 0.02) {
    let s = -gh.landLen;
    for (let k = 0; k < n; k++) s = Math.max(s, umin[k] - c * k);
    w = c; uS = s;
    if (s + c * n <= 0.9) break;
  }
  const levels = [];
  for (let k = 1; k <= n; k++) levels.push({ u: uS + w * (k - 1), z: zT - k * riser, dry: true });
  let prev = uS + w * n;
  for (let j = 1; j <= 4; j++) {
    const z = zLow - 0.2 * j, u = Math.max(prev, firstBelow(z - 0.03, prev));
    if (u > gh.waterLen + 1.6) break;
    levels.push({ u, z, dry: false });
    prev = u + 0.55;
  }
  const uEnd = prev;
  E.ghat = { tread: w, riser, start: uS, lip: uS + w * n, levels: levels.length };
  K.inFrame(gx, gy, 0, yaw, 1, () => {
    const S = K.S, M = K.M, B = K.B, sw = hw - 0.5;
    // terrace along the head of the steps
    pave(K, back, -hw, uS, hw, zT, { tile: 0.85, pattern: (cx, cy, i, k, nx, ny) => (i === nx - 1 || i === 0 || k === 0 || k === ny - 1 ? PAL.pink : (i === nx - 2 ? PAL.marbleShade : null)) });
    // steps
    let zp = zT;
    levels.forEach((L, i) => {
      const u1 = i + 1 < levels.length ? levels[i + 1].u : uEnd;
      const cr = L.dry ? (i % 2 ? PAL.pinkDeep : PAL.buffDeep) : PAL.greyDeep, ct = L.dry ? (i >= n - 2 ? mul(PAL.buffLight, 0.84) : PAL.buffLight) : PAL.moss;
      for (let s = 0; s < 10; s++) {
        const va = -sw + (s / 10) * 2 * sw, vb = -sw + ((s + 1) / 10) * 2 * sw;
        S.quad([L.u, va, L.z], [L.u, vb, L.z], [L.u, vb, zp], [L.u, va, zp], cr);
        S.quad([L.u, va, L.z], [u1, va, L.z], [u1, vb, L.z], [L.u, vb, L.z], ct);
      }
      if (L.dry) K.col.walkRect(L.u, -sw, u1, sw, L.z);
      const zb = env(u1) - 0.7;
      for (const sg of [1, -1]) {
        S.box(L.u, sg > 0 ? sw : -hw, zb, u1, sg > 0 ? hw : -sw, L.z + 0.42, PAL.pink, { topCol: PAL.pinkLight });
        K.col.box(L.u, sg > 0 ? sw : -hw, u1, sg > 0 ? hw : -sw, zb, L.z + 1.25);
        if (L.dry && i % 2 === 0) diya(K, (L.u + u1) / 2, sg * (hw - 0.25), L.z + 0.42, 1.3);
      }
      zp = L.z;
    });
    const zb = env(uEnd) - 0.8;
    S.quad([uEnd, -hw, zb], [uEnd, hw, zb], [uEnd, hw, zp], [uEnd, -hw, zp], PAL.greyDeep);
    const lip = uS + w * n;
    K.col.wall(lip - 0.04, -hw, lip - 0.04, hw, gh.waterZ - 0.3, zLow + 0.74);
    // chhatris on the terrace ends
    for (const p of gh.chhatris || []) {
      const [u, v] = toLocal(p);
      chhatri(K, clamp(u, back + 1.75, uS - 1.75), clamp(v, -hw + 1.75, hw - 1.75), zT, { size: 2.3, colH: 2.35, plinth: 0.2, lamp: true });
    }
    // aarti dais with a tiered brass lamp
    const [ua, va] = toLocal(gh.aartiSpot || toPlan(uS - 0.4, 0));
    const lv = levels.filter((L) => L.u <= ua).pop();
    const zD = (lv ? lv.z : zT) + 0.16, dx0 = ua - 1.2, dx1 = ua + 0.75;
    M.rectSweep((dx0 + dx1) / 2, va, (dx1 - dx0) / 2, 1.6, [[0.05, zD - 0.6], [0.05, zD - 0.06], [0, zD], [-1.6, zD]], [PAL.marbleShade, PAL.marbleWarm, PAL.marble], { seg: 1.1 });
    K.col.walkRect(dx0, va - 1.6, dx1, va + 1.6, zD);
    const lx = dx1 - 0.3;
    B.lathe(lx, va, [[0.2, zD], [0.2, zD + 0.04], [0.06, zD + 0.1], [0.035, zD + 0.5], [0.07, zD + 0.55], [0.035, zD + 0.6], [0.03, zD + 0.98], [0.06, zD + 1.02], [0.0, zD + 1.12]], 10, PAL.brass, { smooth: true });
    for (const [zt, r, cnt] of [[zD + 0.56, 0.2, 7], [zD + 0.84, 0.14, 5]]) {
      B.lathe(lx, va, [[0.04, zt - 0.03], [r + 0.03, zt], [r + 0.03, zt + 0.015]], 12, PAL.brass, { smooth: true });
      for (let q = 0; q < cnt; q++) K.flame(lx + Math.cos((q / cnt) * TAU) * r, va + Math.sin((q / cnt) * TAU) * r, zt + 0.02, 1.2);
    }
    K.flame(lx, va, zD + 1.12, 1.5);
    K.col.post(lx, va, 0.16, zD, zD + 1.2);
    K.light(lx + 0.5, va, zD + 2.3, 0xffa94a, 13, 1.2, 1.6);      // (above the flames: it lights the devotees alike, and does not blind the pujari)
    for (const [cu, cv] of [[dx0, 1.6], [dx0, -1.6], [dx1, 1.6], [dx1, -1.6]]) diya(K, cu + (cu === dx0 ? 0.12 : -0.12), va + cv * 0.93, zD, 1.3, PAL.brass);
    for (let v = -hw + 1.2; v <= hw - 1.19; v += 1.5) { if (Math.abs(v - va) > 2.1) diya(K, uS - 0.16, v, zT, 1.3); }
    for (const v of [-5.4, 5.4]) {
      const p = toPlan(uS - 0.9, v);
      E.lampAbs.push([p[0], p[1], zT]);
    }
    E.ghatLocal = { toPlan, toLocal, lip, uS, zT, back, levels, zLow };
  });
  // approach path from the parikrama corner, draped on the pad
  const ap = gh.approach || [];
  if (ap.length >= 2) {
    const ctr = [];
    for (let s = 0; s < ap.length - 1; s++) {
      const p0 = ap[Math.max(0, s - 1)], p1 = ap[s], p2 = ap[s + 1], p3 = ap[Math.min(ap.length - 1, s + 2)];
      for (let i = 0; i < 10; i++) {
        const t = i / 10, t2 = t * t, t3 = t2 * t;
        ctr.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
      }
    }
    ctr.push(ap[ap.length - 1]);
    const side = (off) => ctr.map((p, i) => {
      const a = ctr[Math.max(0, i - 1)], b = ctr[Math.min(ctr.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [p[0] - ((b[1] - a[1]) / l) * off, p[1] + ((b[0] - a[0]) / l) * off];
    });
    const clip = (pts, g) => {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const gi = g(pts[i]);
        if (i > 0) { const gp = g(pts[i - 1]); if ((gp < 0) !== (gi < 0)) { const t = gp / (gp - gi); out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]); } }
        if (gi >= 0) out.push(pts[i]);
      }
      return out;
    };
    const resample = (pts, cnt) => {
      const d = [0];
      for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const out = [];
      for (let k = 0; k <= cnt; k++) {
        const t = (k / cnt) * d[d.length - 1];
        let i = 1;
        while (i < d.length - 1 && d[i] < t) i++;
        const f = (t - d[i - 1]) / Math.max(1e-6, d[i] - d[i - 1]);
        out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]);
      }
      return out;
    };
    const g1 = (p) => p[0] - E.xE, g2 = (p) => E.ghatLocal.back - E.ghatLocal.toLocal(p)[0];
    const N = 16;
    const Lp = clip(clip(side(1.4), g1), g2), Rp = clip(clip(side(-1.4), g1), g2);
    if (Lp.length > 1 && Rp.length > 1) {
      const Ls = resample(Lp, N), Rs = resample(Rp, N);
      const zAt = (p) => Math.max(E.zP, meshZ(p[0], p[1]) + PAVE);
      const lerp = (a, b, t) => { const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return [p[0], p[1], zAt(p)]; };
      const S = K.S, j = S.jit; S.jit = 0;
      for (let i = 0; i < N; i++) {
        const fr = [0, 0.1, 0.9, 1];
        for (let s = 0; s < 3; s++) {
          const a = lerp(Rs[i], Ls[i], fr[s]), b = lerp(Rs[i + 1], Ls[i + 1], fr[s]), c = lerp(Rs[i + 1], Ls[i + 1], fr[s + 1]), d = lerp(Rs[i], Ls[i], fr[s + 1]);
          S.quad(a, b, c, d, s === 1 ? mul(i % 2 ? PAL.buff : PAL.buffLight, 0.94 + 0.08 * hash3(i, s, 3)) : PAL.pink);
        }
        K.col.walkQuad(lerp(Rs[i], Ls[i], 0), lerp(Rs[i + 1], Ls[i + 1], 0), lerp(Rs[i + 1], Ls[i + 1], 1), lerp(Rs[i], Ls[i], 1));
      }
      S.jit = j;
    }
  }
}

function buildGardens(K, vr, E) {
  const { z0, zP, plants } = E;
  const S = K.S, M = K.M, B = K.B, F = K.F;
  const ay = vr.axisY, kc = vr.kund.center, kh = vr.kund.half;
  const paved = (x, y) => (x > E.xW && x < E.xE && Math.abs(y - ay) < E.oy && (Math.abs(y - ay) > kh || x < kc[0] - kh || x > E.xE - vr.parikrama.width || (x > kc[0] + kh && x < E.mandir.jx0)))
    || (x <= E.xW && Math.abs(y - ay) < 3);
  // lamp posts (the pair on the stair bastions became the deepa-stambhas)
  for (const [x, y] of vr.lampPosts || []) {
    if ((E.stambha || []).some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 0.6)) continue;
    lampPost(K, x, y, paved(x, y) ? zP : z0);
  }
  for (const [x, y, z] of E.lampAbs) lampPost(K, x, y, z);
  // ---- tulsi vrindavan ---------------------------------------------------------------------------------------------------
  if (vr.tulsi) {
    const [x, y] = vr.tulsi.pos, zb = paved(x, y) ? zP : z0;
    S.rectSweep(x, y, 0.72, 0.72, [[0.04, zb - 0.03], [0.04, zb + 0.14], [-0.12, zb + 0.2], [-0.2, zb + 0.2]], [PAL.pinkDeep, PAL.pink, PAL.pinkLight]);
    S.box(x - 0.52, y - 0.52, zb + 0.2, x + 0.52, y + 0.52, zb + 1.02, PAL.pinkLight, { ao: 0.08 });
    M.rectSweep(x, y, 0.52, 0.52, [[0, zb + 1.02], [0.12, zb + 1.1], [0.12, zb + 1.2], [0.04, zb + 1.24], [0.04, zb + 1.3], [-0.1, zb + 1.3], [-0.1, zb + 1.22], [-0.52, zb + 1.22]],
      [PAL.marbleWarm, PAL.marble, PAL.marbleWarm, PAL.marble, PAL.marbleWarm, PAL.marbleShade, C('#4a3a2a')]);
    for (let q = 0; q < 4; q++) {
      const a = q * Math.PI / 2, nx = Math.cos(a), ny = Math.sin(a);
      const ax = x + nx * 0.525 + ny * 0.2, ayy = y + ny * 0.525 - nx * 0.2, bx = x + nx * 0.525 - ny * 0.2, by = y + ny * 0.525 + nx * 0.2;
      slabV(S, bx, by, ax, ayy, 0.02, [[0, zb + 0.34], [0.4, zb + 0.34], [0.4, zb + 0.72], [0.2, zb + 0.9], [0, zb + 0.72]], PAL.red);
      diya(K, x + nx * 0.62, y + ny * 0.62, zb + 0.2, 1.3);
      M.lathe(x + (nx - ny) * 0.52, y + (ny + nx) * 0.52, [[0.07, zb + 1.3], [0.09, zb + 1.36], [0.0, zb + 1.52]], 6, PAL.marble);
    }
    F.swayFn = (lx, ly, lz) => clamp((lz - zb - 1.28) / 0.7, 0, 1);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9, d = i ? 0.2 : 0;
      F.blob(x + Math.cos(a) * d, y + Math.sin(a) * d, zb + 1.5 + (i % 3) * 0.13, 0.22, 0.22, 0.2, i % 2 ? PAL.tulsi : PAL.leafDark, { detail: 0, lump: 0.25, seed: i });
      F.tube([[x + Math.cos(a) * d, y + Math.sin(a) * d, zb + 1.62], [x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d * 1.5, zb + 2.0 + (i % 2) * 0.08]], 0.012, 4, C('#7a5a86'));
    }
    F.swayFn = null;
    K.col.box(x - 0.72, y - 0.72, x + 0.72, y + 0.72, zb, zb + 1.5);
    K.light(x, y - 0.9, zb + 0.6, 0xffa94a, 6, 0.7, 0.8);
  }
  // ---- jhula mandap --------------------------------------------------------------------------------------------------------
  if (vr.jhula) {
    const [jx, jy] = vr.jhula.pos, yaw = vr.jhula.yaw || 0;
    K.inFrame(jx, jy, z0, yaw, 1, () => {
      S.rectSweep(0, 0, 1.95, 1.4, [[0.06, -0.05], [0.06, 0.14], [0, 0.2], [-1.4, 0.2]], [PAL.pinkDeep, PAL.pink, PAL.buffLight], { seg: 1 });
      K.col.walkRect(-1.95, -1.4, 1.95, 1.4, 0.2);
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { slimColumn(M, sx * 1.6, sy * 1.0, 0.2, 2.62, 0.085, PAL.marble); K.col.post(sx * 1.6, sy * 1.0, 0.14, 0.2, 2.8); }
      M.box(-1.8, -1.2, 2.82, 1.8, 1.2, 2.96, PAL.marbleWarm, { bottom: true });
      const nS = 10;
      for (let i = 0; i < nS; i++) {
        const u0 = -2.0 + (i / nS) * 4, u1 = -2.0 + ((i + 1) / nS) * 4;
        const zr = (u) => 3.62 - 0.34 * (u / 2) ** 2, ze = (u) => 3.0 - 0.3 * (u / 2) ** 2;
        for (const sg of [1, -1]) {
          const a = [u0, sg * 1.5, ze(u0)], b = [u1, sg * 1.5, ze(u1)], c = [u1, 0, zr(u1)], d = [u0, 0, zr(u0)];
          if (sg < 0) S.quad2(a, b, c, d, i % 2 ? PAL.pink : PAL.pinkLight, PAL.pinkDeep); else S.quad2(b, a, d, c, i % 2 ? PAL.pink : PAL.pinkLight, PAL.pinkDeep);
        }
      }
      for (const u of [-2, 2]) S.tri2([u, -1.5, 2.7], [u, 1.5, 2.7], [u, 0, 3.28], PAL.pinkLight);
      for (const u of [-1.25, 0, 1.25]) kalash(B, u, 0, 3.6 - 0.34 * (u / 2) ** 2, 0.3);
      garland(F, [-1.6, -1.02, 2.8], [1.6, -1.02, 2.8], 0.3);
      garland(F, [-1.6, 1.02, 2.8], [1.6, 1.02, 2.8], 0.3, 0.035, [PAL.rose, PAL.jasmine]);
      for (const sx of [1, -1]) { diya(K, sx * 1.7, -1.2, 0.2, 1.3); diya(K, sx * 1.7, 1.2, 0.2, 1.3); }
      K.light(0, 0, 2.4, 0xffb868, 8, 0.9, 0.9);
      E.jhula = { pivot: [K.f.x(0, 0), K.f.y(0, 0), K.f.z(2.82)], yaw };
      K.col.obox(0, 0, 0.8, 0.3, 0, 0.2, 1.3);
    });
    // stepping path from the parikrama
    const dirY = Math.sign(jy - ay) || 1, y0 = ay + dirY * E.oy, y1 = jy - dirY * 1.46;
    if (Math.abs(y1 - y0) > 0.5) pave(K, jx - 0.8, Math.min(y0, y1), jx + 0.8, Math.max(y0, y1), zP, { tile: 0.8 });
  }
  // ---- gau-seva meadow -------------------------------------------------------------------------------------------------------
  if (vr.goshala) {
    const [gx, gy] = vr.goshala.pos;
    K.inFrame(gx, gy, z0, vr.goshala.yaw || 0, 1, () => {
      for (const [px, py, h] of [[-2.1, 0.1, 2.0], [0, 0.1, 2.0], [2.1, 0.1, 2.0], [-2.1, 2.6, 2.0], [0, 2.6, 2.0], [2.1, 2.6, 2.0]]) {
        K.R.tube([[px, py, -0.05], [px, py, h]], 0.07, 6, PAL.wood);
        K.col.post(px, py, 0.12, 0, 2);
      }
      const j = K.R.jit; K.R.jit = 0.1;
      K.R.rectSweep(0, 1.35, 2.3, 1.45, [[0.55, 1.92], [0.58, 2.04], [-0.5, 2.62], [-1.45, 2.98]], [PAL.thatchDark, PAL.thatch, PAL.thatch], { seg: 0.5 });
      K.R.jit = j;
      K.R.quad([-2.85, 3.35, 1.93], [2.85, 3.35, 1.93], [2.85, -0.65, 1.93], [-2.85, -0.65, 1.93], PAL.woodDark);
      S.box(-2.2, 2.52, -0.05, 2.2, 2.72, 1.0, PAL.jasmine, { ao: 0.15, topCol: PAL.pinkLight });
      K.col.box(-2.2, 2.52, 2.2, 2.72, 0, 1.4);
      // manger with hay, stone water trough, brass milk pots
      K.R.box(-1.5, 1.7, 0.0, 0.9, 2.3, 0.5, PAL.wood, { ao: 0.2, topCol: PAL.woodDark });
      for (let i = 0; i < 5; i++) K.R.blob(-1.25 + i * 0.5, 2.0, 0.52, 0.3, 0.26, 0.13, PAL.hay, { detail: 0, lump: 0.3, seed: i });
      K.col.box(-1.5, 1.7, 0.9, 2.3, 0, 0.9);
      S.rectSweep(3.4, -0.6, 0.9, 0.38, [[0, -0.05], [0, 0.46], [-0.1, 0.46], [-0.1, 0.36], [-0.38, 0.36]], [PAL.grey, PAL.buffLight, PAL.greyDeep, C('#3f6f7a')]);
      K.col.box(2.5, -0.98, 4.3, -0.22, 0, 0.9);
      for (const [bx, by] of [[1.5, 2.1], [1.85, 1.95]]) B.lathe(bx, by, [[0.1, 0], [0.16, 0.1], [0.17, 0.22], [0.09, 0.32], [0.12, 0.36]], 10, PAL.brass, { smooth: true });
      const herd = [[-1.3, -2.2, 0.35, 'look', false], [2.0, -3.4, -2.3, 'graze', false], [-0.2, 0.95, 1.5, 'graze', false], [-2.6, -3.3, 1.0, 'stand', true], [3.3, -2.3, -0.7, 'look', true]];
      const nc = vr.goshala.cows ?? 3, nk = vr.goshala.calves ?? 2;
      let c = 0, k = 0;
      for (const [hx, hy, hyaw, pose, calf] of herd) {
        if (calf ? k++ >= nk : c++ >= nc) continue;
        if (vr.living) continue;   // (the herd is alive: ./vrindavan-avatars.js)
        cow(K, hx, hy, 0, hyaw, { calf, pose });
        K.col.obox(hx, hy, calf ? 0.55 : 0.95, calf ? 0.25 : 0.4, hyaw, 0, 1.3);
      }
      for (const [fx, fy] of [[-3.6, 1.6], [4.2, 1.2], [-3.9, -1.2]]) plants.push({ species: 'shrub_flowering', x: K.f.x(fx, fy), y: K.f.y(fx, fy), scale: 0.9, curated: true });
    });
  }
  // ---- peacocks ---------------------------------------------------------------------------------------------------------------
  (vr.living ? [] : vr.peacocks || []).forEach(([x, y, yaw], i) => {
    peacock(K, x, y, paved(x, y) ? zP : z0, yaw, { display: i % 2 === 1, seed: i + 1, scale: 1.05 });
    K.col.post(x, y, 0.22, z0, z0 + 0.9);
  });
  // ---- groves: best-candidate placement keeps trees apart and off paving / clearings --------------------------------------------
  const keep = [];
  if (vr.jhula) keep.push([vr.jhula.pos[0], vr.jhula.pos[1], 4.2], [vr.jhula.pos[0], vr.jhula.pos[1] - 3, 3.2]);
  if (vr.story?.stage) keep.push([vr.story.stage[0], vr.story.stage[1], 3.4]);
  for (const s of vr.seats || []) keep.push([s.pos[0], s.pos[1], 2.2]);
  for (const p of vr.peacocks || []) keep.push([p[0], p[1], 2.4]);
  for (const p of vr.lampPosts || []) keep.push([p[0], p[1], 2.6]);
  for (const p of vr.story?.walkLoop || []) keep.push([p[0], p[1], 2.0]);
  if (vr.goshala) keep.push([vr.goshala.pos[0], vr.goshala.pos[1], 7.5]);
  // keep canopies out of the low postcard cameras and their first metres of sight line
  for (const p of E.presets || []) {
    if (!Array.isArray(p?.eye) || !Array.isArray(p?.target) || p.eye[2] > 10) continue;
    const dx = p.target[0] - p.eye[0], dy = p.target[1] - p.eye[1], l = Math.hypot(dx, dy) || 1;
    keep.push([p.eye[0], p.eye[1], 5.6], [p.eye[0] + (dx / l) * 4.5, p.eye[1] + (dy / l) * 4.5, 4.6], [p.eye[0] + (dx / l) * 9, p.eye[1] + (dy / l) * 9, 3.6]);
  }
  const rnd = K.rnd, trees = [];
  for (const gv of vr.groves || []) {
    const [x0, y0, x1, y1] = gv.rect;
    const kadamba = gv.species === 'kadamba';
    if (kadamba && vr.story?.stage) { const t = [vr.story.stage[0] - 2.0, Math.min(y1 - 1, vr.story.stage[1] + 3.6)]; trees.push(t); plants.push({ species: 'dream_kadamba', x: t[0], y: t[1], scale: 0.98, curated: true }); }
    for (let i = trees.length ? 1 : 0; i < (gv.count || 10); i++) {
      let best = null, bd = -1;
      for (let c = 0; c < 90 && bd < 5.4; c++) {
        const x = x0 + 1 + rnd() * (x1 - x0 - 2), y = y0 + 1 + rnd() * (y1 - y0 - 2);
        if (paved(x, y) || (Math.abs(y - ay) < E.oy + 2.6 && x > E.xW - 2.6 && x < E.xE + 2.6)) continue;
        if (keep.some(([kx, ky, kr]) => Math.hypot(kx - x, ky - y) < kr)) continue;
        let d = 1e9;
        for (const t of trees) d = Math.min(d, Math.hypot(t[0] - x, t[1] - y));
        if (d > bd) { bd = d; best = [x, y]; }
      }
      if (!best || bd < 4.5) continue;
      trees.push(best);
      if (kadamba) plants.push({ species: 'dream_kadamba', x: best[0], y: best[1], scale: 0.8 + rnd() * 0.2, curated: true }); else E.flora.push({ species: i % 3 === 1 ? 'parijat' : 'champa', x: best[0], y: best[1], scale: 0.74 + rnd() * 0.18 });
    }
    for (let i = 0; i < 7; i++) {
      const x = x0 + 1 + rnd() * (x1 - x0 - 2), y = y0 + 0.8 + rnd() * (y1 - y0 - 1.6);
      if (keep.some(([kx, ky, kr]) => Math.hypot(kx - x, ky - y) < kr) || trees.some((t) => Math.hypot(t[0] - x, t[1] - y) < 1.6)) continue;
      plants.push({ species: i % 2 ? 'flower_clump' : 'shrub_flowering', x, y, scale: 0.8 + rnd() * 0.3, curated: true });
    }
  }
  E.trees = trees.length;
}

// ---- live pieces -------------------------------------------------------------------------------------------------------
// Sky the kund mirrors per grade (the heritage reflecting pools' table) + the light falling on the mirrored mandir.
const WATER_SKY = {
  day: { zen: '#164d8e', hor: '#96bee0', lift: 1.0, glow: 0.1, lit: '#f6efe2' },
  overcast: { zen: '#506472', hor: '#98a7b0', lift: 0.88, glow: 0.16, lit: '#aeb4b8' },
  golden: { zen: '#1d457c', hor: '#d6a476', lift: 0.58, glow: 0.5, lit: '#f2b877' },
  sunset: { zen: '#23245a', hor: '#c86f58', lift: 0.34, glow: 0.8, lit: '#c4735a' },
  dusk: { zen: '#09173d', hor: '#3c507c', lift: 0.08, glow: 0.92, lit: '#4a4660' },
  night: { zen: '#02060f', hor: '#0c1526', lift: 0.03, glow: 0.92, lit: '#2a2530' },
  aurora: { zen: '#030e1c', hor: '#09343a', lift: 0.05, glow: 0.92, lit: '#27323a' },
};

const KUND_WATER_VS = /* glsl */`
varying vec3 vWP;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const KUND_WATER_FS = /* glsl */`
uniform float uTime, uRain, uCitySnow, uWindStr, uSunI, uDayLift, uWarmGlow, uAxisZ, uBeamY;
uniform vec2 uWindDir;
uniform vec3 uSunDir, uSunCol, uSkyZenith, uSkyHorizon, uReflMarble, uReflStone;
uniform vec4 uKund, uT0, uT1, uT2, uT3;
uniform vec3 uStep;
varying vec3 vWP;

float vrH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

// One expanding capillary ring per cell (raindrop impact): returns its surface gradient.
vec2 vrRing(vec2 p, float t, float seed) {
  vec2 g = floor(p), f = fract(p) - 0.5;
  float h = vrH(g + seed);
  vec2 c = (vec2(vrH(g + seed + 3.1), vrH(g + seed + 7.7)) - 0.5) * 0.5;
  float ph = fract(t * (0.85 + h * 0.5) + h * 7.0);
  vec2 d = f - c;
  float r = length(d), x = (r - ph * 0.4) * 9.0;
  return d / max(r, 0.02) * sin(x * 5.0) * exp(-x * x) * (1.0 - ph) * (1.0 - ph);
}

// The mandir's massing (plinth, mandapa, dome, shikhara) met by a mirrored ray, nearest first: rgb + coverage.
vec4 vrTemple(vec3 P, vec3 R) {
  vec4 acc = vec4(0.0);
  // the tank's own flights of steps rise from the water on all four sides
  vec2 rel = P.xz - uKund.xy;
  for (int i = 0; i < 4; i++) {
    vec2 d = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
    float a = dot(rel, d) - uKund.z, ra = dot(R.xz, d), den = R.y - ra * uStep.x;
    if (ra > 0.02 && den < -1e-3) {
      float ts = a * uStep.x / den, hy = R.y * ts;
      float side = abs(dot(rel + R.xz * ts, vec2(d.y, d.x)));
      float m = 0.82 * smoothstep(uStep.z * 1.15, uStep.z * 0.7, hy) * step(side, uKund.z + hy / uStep.x) * (1.0 - acc.a);
      // ripples smear the individual steps into one warm tone, a little sky still showing through
      vec3 c = uReflStone * 0.86 * (0.84 + 0.16 * hy / uStep.z);
      acc += vec4(c * m, m);
    }
  }
  if (R.x < 0.03) return acc;
  vec3 warm = vec3(1.0, 0.62, 0.26) * uWarmGlow;
  float t = (uT0.x - P.x) / R.x; vec3 h = P + R * t; float lat = abs(h.z - uAxisZ);
  float m = smoothstep(uT0.w + 0.12, uT0.w - 0.12, lat) * smoothstep(uT0.z + 0.06, uT0.z - 0.06, h.y) * (1.0 - acc.a);
  // moulded plinth: shadowed recess courses under the lit cornice
  float jz = (h.y - uT0.y) / max(0.1, uT0.z - uT0.y);
  vec3 c = mix(uReflStone * (0.74 + 0.26 * smoothstep(0.25, 0.4, abs(jz - 0.52)) + 0.1 * step(0.86, jz)), uReflMarble * 0.9, smoothstep(3.4, 3.0, lat));
  acc += vec4(c * m, m);
  t = (uT1.x - P.x) / R.x; h = P + R * t; lat = abs(h.z - uAxisZ);
  m = smoothstep(uT1.w + 0.12, uT1.w - 0.12, lat) * smoothstep(uT1.z + 0.08, uT1.z - 0.08, h.y) * (1.0 - acc.a);
  float bay = abs(fract(lat / 3.3 + 0.5) - 0.5) * 3.3;
  float solid = max(smoothstep(uBeamY - 0.5, uBeamY - 0.1, h.y), smoothstep(0.42, 0.26, bay));
  c = mix(uReflMarble * 0.3 + warm * 0.42, uReflMarble, solid);
  acc += vec4(c * m, m);
  t = (uT2.x - P.x) / R.x; h = P + R * t; lat = abs(h.z - uAxisZ);
  vec2 e = vec2(lat / uT2.z, (h.y - uT2.y) / uT2.w);
  m = smoothstep(1.04, 0.96, length(e)) * step(0.0, e.y) * (1.0 - acc.a);
  acc += vec4(uReflMarble * (0.86 + 0.14 * e.y) * m, m);
  t = (uT3.x - P.x) / R.x; h = P + R * t; lat = abs(h.z - uAxisZ);
  float tt = clamp((h.y - uT3.y) / (uT3.z - uT3.y), 0.0, 1.0);
  float hw = uT3.w * (1.0 - 0.66 * pow(tt, 2.1));
  m = smoothstep(hw + 0.12, hw - 0.12, lat) * smoothstep(uT3.z + 0.1, uT3.z - 0.1, h.y) * (1.0 - acc.a);
  acc += vec4(uReflMarble * (0.82 + 0.18 * tt) * m, m);
  return acc;
}

void main() {
  float frz = smoothstep(0.42, 0.86, uCitySnow);
  float t = uTime * (1.0 - frz * 0.97);
  vec2 p = vWP.xz;
  vec2 wd = normalize(uWindDir + vec2(1e-4)), wp = vec2(-wd.y, wd.x);
  float rain = clamp(uRain, 0.0, 1.0);
  // a sheltered tank: slow breeze capillaries that pick up with the wind and the rain
  float breeze = 0.55 + 0.45 * clamp(uWindStr, 0.0, 2.0) + rain * 0.6;
  float patch1 = 0.55 + 0.45 * sin(dot(p, wd) * 0.42 - t * 0.31 + sin(dot(p, wp) * 0.55) * 1.3);
  float w1 = sin(dot(p, wd) * 3.8 - t * 2.0 + sin(dot(p, wp) * 1.4 + t * 0.2) * 0.6);
  float w2 = cos(dot(p, wp) * 5.6 + t * 1.5 + sin(dot(p, wd) * 0.9) * 0.8);
  float w3 = sin(dot(p, normalize(wd + wp * 0.7)) * 10.5 - t * 2.9);
  vec2 grad = (wd * w1 * 0.030 + wp * w2 * 0.020 + (wd + wp * 0.7) * w3 * 0.010) * breeze * patch1;
  vec2 rings = vec2(0.0);
  if (rain > 0.01) rings = (vrRing(p * 1.7, t, 0.0) + vrRing(p * 1.7 + 0.37, t * 1.13 + 0.4, 11.0) + vrRing(p * 2.9 + 0.11, t * 1.31, 23.0) * 0.7) * rain;
  grad += rings * 0.3;
  grad *= 1.0 - frz * 0.92;
  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
  vec3 V = normalize(cameraPosition - vWP);
  vec3 L = normalize(uSunDir);
  float ndv = max(dot(N, V), 0.035);
  float fres = 0.0204 + (1.0 - 0.0204) * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 sky = mix(uSkyHorizon * 0.80, uSkyZenith, pow(clamp(R.y, 0.0, 1.0), 0.48));
  vec4 tm = vrTemple(vWP, R);
  vec3 refl = mix(sky * mix(0.85, 1.0, uDayLift), tm.rgb / max(tm.a, 1e-3), tm.a);
  // stepped basin: shallow over the submerged steps at the rim, deep in the middle
  vec2 q = abs(p - uKund.xy);
  float inEdge = uKund.z - max(q.x, q.y);
  float depth = mix(0.24, mix(0.55, 0.92, smoothstep(0.92, 1.1, inEdge)), smoothstep(0.42, 0.6, inEdge));
  // lamps and diyas around the rim: rippled warm glints near the steps after dark
  float rim = smoothstep(2.4, 0.0, inEdge);
  refl += vec3(1.5, 0.86, 0.24) * uWarmGlow * rim * 0.16 * (0.4 + 0.6 * pow(0.5 + 0.5 * w1 * w2, 2.0));
  vec3 H = normalize(L + V);
  float sunUp = smoothstep(-0.02, 0.12, L.y) * (1.0 - rain * 0.7);
  float spec = pow(max(dot(N, H), 0.0), 220.0) * 1.6 * uSunI * uDayLift * sunUp;
  float caust = pow(clamp(0.5 + 0.30 * w1 + 0.20 * w2, 0.0, 1.0), 3.0) * (1.0 - smoothstep(0.3, 0.9, depth));
  vec3 tint = mix(vec3(0.003, 0.008, 0.011), vec3(0.050, 0.170, 0.160), uDayLift);
  float F = clamp(fres * 1.3, 0.035, 0.96);
  vec3 col = mix(tint, refl, F) + uSunCol * (spec + caust * 0.05 * uDayLift * sunUp);
  col += sky * (rings.x + rings.y) * 0.22;                         // ring crests catch the sky
  float body = 1.0 - exp(-depth * 2.3);
  float alpha = clamp(mix(body, 1.0, F), 0.0, 0.97);
  if (frz > 0.01) {
    col = mix(col, vec3(0.70, 0.79, 0.85) * mix(0.26, 0.95, uDayLift), frz);
    alpha = mix(alpha, 0.9, frz);
  }
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function flameGeometry() {
  const pos = [], col = [], idx = [];
  const w = 0.017, h = 0.064;
  for (const [ax, az] of [[1, 0], [0, 1]]) {
    const b = pos.length / 3;
    pos.push(0, 0, 0, -w * ax, h * 0.36, -w * az, 0, h, 0, w * ax, h * 0.36, w * az);
    col.push(1, 0.66, 0.2, 1, 0.42, 0.08, 0.6, 0.14, 0.02, 1, 0.42, 0.08);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const b = pos.length / 3;
  pos.push(0, 0.006, 0); col.push(0.3, 0.14, 0.035);
  for (let j = 0; j < 6; j++) { const a = (j / 6) * TAU; pos.push(Math.cos(a) * 0.14, 0.006, Math.sin(a) * 0.14); col.push(0, 0, 0); }
  for (let j = 0; j < 6; j++) idx.push(b, b + 1 + ((j + 1) % 6), b + 1 + j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

const FLOAT_POOL = 24;

/**
 * Vrindavan Dham world module.
 * @param {{ lc: object, viewer: object, spec: object, dream: object, sampler: object, shared: object, city: object }} ctx
 */
export function buildVrindavan(ctx) {
  const vr = ctx.dream?.vrindavan || ctx.spec?.dream?.vrindavan;
  const group = new THREE.Group();
  group.name = 'dream-vrindavan';
  if (!vr || !vr.mandir || !vr.kund || !vr.ghat || !ctx.sampler) return { group, dispose() { group.removeFromParent(); } };

  const f = new Frame();
  const K = {
    f, M: new Mesher(f, 0.035, { uv: 'stone', rows: 8, ao: true }), S: new Mesher(f, 0.05, { uv: 'stone', rows: 10, ao: true }),
    B: new Mesher(f, 0.02, { uv: 'metal', rows: 8 }), F: new Mesher(f, 0.05, { uv: 'sway' }), R: new Mesher(f, 0.05), P: new Mesher(f, 0), G: new Mesher(f, 0),
    col: new Colliders(f), rnd: mulberry32(0x5eed108), flames: [], lights: [],
  };
  K.flame = (x, y, z, s = 1) => { K.flames.push(f.x(x, y), f.y(x, y), f.z(z), s * f.k); };
  K.light = (x, y, z, color, distance, base, priority = 1, kind = 'lamp') => { K.lights.push({ x: f.x(x, y), y: f.y(x, y), z: f.z(z), color, distance, base, priority, kind }); };
  K.inFrame = (ox, oy, oz, yaw, k, fn) => {
    const sv = [f.ox, f.oy, f.oz, f.yaw, f.k];
    f.set(f.x(ox, oy), f.y(ox, oy), f.z(oz), f.yaw + yaw, f.k * k);
    try { fn(); } finally { f.set(...sv); }
  };
  const z0 = vr.z ?? -0.18;
  const [bx0, by0, bx1, by1] = vr.bounds || [144, 62, 204, 114];
  const E = { z0, zP: z0 + PAVE, sampler: ctx.sampler, meshZ: makeTerrainCache(ctx.sampler, bx0 - 12, by0 - 22, bx1 + 34, by1 + 12), plants: [], flora: [], lampAbs: [], presets: ctx.spec?.presets || [] };

  buildSite(K, vr, E);
  buildTorana(K, vr, E);
  buildKund(K, vr, E);
  buildMandir(K, vr, E);
  buildGhat(K, vr, E);
  buildGardens(K, vr, E);

  const md = E.mandir, kd = vr.kund, gh = vr.ghat, GL = E.ghatLocal;
  const B = K.B;
  // ---- bells: static hangers here, the bells themselves swing as one instanced draw ----------------------------------------
  const bellPts = (vr.mandir.bells || []).map(([x, y]) => [x, y]);
  const zPivot = md.zM + 2.6;
  for (const [x, y] of bellPts) {
    B.tube([[x, y, zPivot - 0.01], [x, y, md.zM + 3.56]], 0.014, 5, PAL.bronze, { caps: false });
    B.lathe(x, y, [[0.05, md.zM + 3.46], [0.028, md.zM + 3.5], [0.028, md.zM + 3.56]], 6, PAL.brass);
  }
  // ---- diya trays at the offering spots ---------------------------------------------------------------------------------------
  const tray = (x, y, z) => {
    B.lathe(x, y, [[0.0, z + 0.012], [0.2, z + 0.012], [0.23, z + 0.03], [0.24, z + 0.03], [0.21, z], [0, z]], 12, PAL.brass, { smooth: false });
    for (let q = 0; q < 5; q++) { const a = q * TAU / 5 + 0.3; B.lathe(x + Math.cos(a) * 0.12, y + Math.sin(a) * 0.12, [[0.022, z + 0.014], [0.045, z + 0.03], [0.05, z + 0.044]], 6, PAL.clay); }
    bloom(K.F, x, y, z + 0.03, 0.045, PAL.marigold);
  };
  const kc = kd.center, wh = kd.waterHalf;
  const kundStepZ = (x, y) => {
    const h = Math.max(Math.abs(x - kc[0]), Math.abs(y - kc[1]));
    if (h >= E.kund.stepHalf) return E.zP;
    return E.zP - clamp(Math.ceil((E.kund.stepHalf - h) / E.kund.tread - 1e-6), 1, kd.steps || 7) * E.kund.riser;
  };
  const kundSpots = (kd.diyaSpots || []).map(([x, y]) => {
    const dx = x - kc[0], dy = y - kc[1], horiz = Math.abs(dx) >= Math.abs(dy);
    const dir = horiz ? [-Math.sign(dx) || 1, 0] : [0, -Math.sign(dy) || 1];
    const z = kundStepZ(x, y);
    tray(x - dir[1] * 0.75, y + dir[0] * 0.75, z);
    return { x, y, z, sx: horiz ? kc[0] - dir[0] * (wh - 0.3) : x, sy: horiz ? y : kc[1] - dir[1] * (wh - 0.3), dir, where: 'kund' };
  });
  const gcs = Math.cos(gh.yaw), gsn = Math.sin(gh.yaw);
  const ghatSpots = (gh.diyaSpots || []).map((p) => {
    const v = GL.toLocal(p)[1], u = GL.lip - 0.34;
    const lv = GL.levels.filter((L) => L.dry && L.u <= u + 1e-6).pop();
    const z = lv ? lv.z : GL.zT, [x, y] = GL.toPlan(u, v), [sx, sy] = GL.toPlan(GL.lip + 0.75, v);
    K.inFrame(gh.center[0], gh.center[1], 0, gh.yaw, 1, () => tray(u, v + 0.75, z));
    return { x, y, z, sx, sy, dir: [gcs, gsn], where: 'ghat' };
  });

  // ---- static meshes ------------------------------------------------------------------------------------------------------------
  const disposables = [];
  const keepG = (g) => { disposables.push(g); return g; };
  // Stone wears the Lake City heritage PBR sets (the getters cache and share them with Raj Niwas / the lake palace, so
  // they cost no extra VRAM and are never disposed here); vertex colours still carry the albedo.
  const shared = ctx.shared || ctx.lc?.sharedUniforms || null;
  const marblePBR = getHeritageMarbleTex(), sandPBR = getHeritageSandstoneTex();
  const stoneMat = (pbr, normal, env) => new THREE.MeshStandardMaterial({
    vertexColors: true, map: pbr?.map || null, normalMap: pbr?.normalMap || null, roughnessMap: pbr?.roughnessMap || null,
    normalScale: new THREE.Vector2(normal, normal), roughness: pbr ? 1 : 0.6, metalness: 0, envMapIntensity: env,
  });
  const mats = {
    marble: stoneMat(marblePBR, 0.26, 0.88),
    sandstone: stoneMat(sandPBR, 0.44, 0.82),
    brass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 1 }),
    garden: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }),
    props: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }),
    plumage: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    flame: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    pennant: new THREE.MeshStandardMaterial({ color: 0xf07a14, vertexColors: true, roughness: 0.72, metalness: 0, side: THREE.DoubleSide }),
  };
  // Rain-wet sheen straight from the shared rain uniform (no per-frame material writes), and the brass that rides in
  // the marble draw: its vertices carry a whole-repeat u offset, which the shader reads back as "polished metal".
  const stonePatch = (mat) => chainCompile(mat, 'dream-vr-stone1', (sh) => {
    sh.uniforms.uVrRain = shared?.uRain || { value: 0 };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uVrRain;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  float vrMetal = 0.0;
  #ifdef USE_ROUGHNESSMAP
    vrMetal = step(${(UV_METAL / 2).toFixed(1)}, vRoughnessMapUv.x);
  #endif
  roughnessFactor = mix(roughnessFactor * (1.0 - 0.46 * clamp(uVrRain, 0.0, 1.0)), 0.16 + roughnessFactor * 0.34, vrMetal);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = max(metalnessFactor, vrMetal);');
  });
  stonePatch(mats.marble);
  stonePatch(mats.sandstone);
  if (shared) {
    // ghat and kund steps: capillary wet band and algae at the water line, as on the engine's embankments
    patchShorelineWetBand(mats.sandstone, shared, { algaeStrength: 0.4 });
    // garlands, flower beds, tulsi and lotus ride the city's wind (uv.y = how freely each vertex moves)
    patchBotanicalCard(mats.garden, shared, { translucency: 0.2, swayAmp: 0.055 });
    patchWindCloth(mats.pennant, shared, { amp: 0.3, freq: 5.4, pinMode: 'uvx' });
  }
  const tris = {};
  const staticMesh = (name, mesher, mat, shadow = true) => {
    tris[name] ??= mesher.tris;
    const m = new THREE.Mesh(keepG(mesher.build()), mat);
    m.name = `vrindavan-${name}`;
    m.castShadow = shadow; m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  };
  tris.marble = K.M.tris; tris.brass = K.B.tris;
  K.M.append(K.B, 1.16);                 // the marble albedo map multiplies the brass too: lift it back
  staticMesh('marble', K.M, mats.marble);
  staticMesh('sandstone', K.S, mats.sandstone);
  staticMesh('garden', K.F, mats.garden);
  staticMesh('props', K.R, mats.props);
  staticMesh('plumage', K.P, mats.plumage);

  const live = new THREE.Group();
  live.name = 'vrindavan-live';
  group.add(live);
  tris.glow = K.G.tris;
  const glow = new THREE.Mesh(keepG(K.G.build()), mats.glow);
  glow.name = 'vrindavan-glow';
  live.add(glow);

  // kund water: the heritage pools' thin-film model (wind capillaries, Schlick Fresnel, graded sky, sun glitter) plus
  // rain rings, a depth-shaded stepped basin and an analytic mirror image of the mandir's massing
  const wU = {
    uTime: shared?.uTime || { value: 0 }, uRain: shared?.uRain || { value: 0 }, uCitySnow: shared?.uCitySnow || { value: 0 },
    uWindDir: shared?.uWindDir || { value: new THREE.Vector2(0.84, 0.54) }, uWindStr: shared?.uWindStrength || { value: 1 },
    uSunDir: shared?.uSunDir || { value: new THREE.Vector3(-0.76, 0.47, 0.45).normalize() }, uSunCol: shared?.uSunCol || { value: new THREE.Color('#fff2dc') },
    uSunI: shared?.uSunIntensity || { value: 1.05 },
    uDayLift: { value: 1 }, uWarmGlow: { value: 0.14 },
    uSkyZenith: { value: new THREE.Color('#164d8e') }, uSkyHorizon: { value: new THREE.Color('#96bee0') },
    uReflMarble: { value: new THREE.Color(0.7, 0.68, 0.62) }, uReflStone: { value: new THREE.Color(0.5, 0.3, 0.2) },
    uKund: { value: new THREE.Vector4(kc[0], -kc[1], wh, kd.waterZ) }, uAxisZ: { value: -vr.mandir.center[1] },
    uT0: { value: new THREE.Vector4(md.jx0, E.zP, md.zJ, (md.jy1 - md.jy0) / 2) },
    uT1: { value: new THREE.Vector4(md.px - md.hm, md.zJ, md.zR + 0.95, md.hm + 0.9) },
    uT2: { value: new THREE.Vector4(md.px, md.zR + 1.2, 2.62, 2.5) },
    uT3: { value: new THREE.Vector4(md.gx, md.zW, md.top - 1.5, md.gs) },
    uBeamY: { value: md.zB0 },
    uStep: { value: new THREE.Vector3(E.kund.riser / E.kund.tread, E.kund.riser, E.zP - kd.waterZ) },
  };
  mats.water = new THREE.ShaderMaterial({
    uniforms: wU, transparent: true, depthWrite: false, forceSinglePass: true,
    vertexShader: KUND_WATER_VS, fragmentShader: KUND_WATER_FS,
  });
  const wg = keepG(new THREE.PlaneGeometry(2 * wh + 0.04, 2 * wh + 0.04, 1, 1));
  wg.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(wg, mats.water);
  water.name = 'vrindavan-kund-water';
  water.position.copy(s2t(kc[0], kc[1], kd.waterZ));
  water.renderOrder = 2;
  live.add(water);

  // flames (static lamps + one slot per floating diya)
  const nStatic = K.flames.length / 4, nFlames = nStatic + FLOAT_POOL;
  const uTime = { value: 0 };
  mats.flame.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = `uniform float uTime;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float vrPh = instanceMatrix[3][0] * 7.31 + instanceMatrix[3][2] * 5.17;
        float vrFl = sin(uTime * 11.0 + vrPh) * 0.55 + sin(uTime * 17.3 + vrPh * 1.7) * 0.45;
        float vrUp = step(0.01, transformed.y);
        transformed.x += vrUp * vrFl * transformed.y * 0.14;
        transformed.y *= 1.0 + vrUp * 0.2 * vrFl;
      #endif`);
  };
  mats.flame.customProgramCacheKey = () => 'vrindavan-flame';
  const flames = new THREE.InstancedMesh(keepG(flameGeometry()), mats.flame, nFlames);
  flames.name = 'vrindavan-flames';
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const AX_Z = new THREE.Vector3(0, 0, 1);
  const lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9);
  for (let i = 0; i < nStatic; i++) {
    const s = K.flames[i * 4 + 3];
    _p.set(K.flames[i * 4], K.flames[i * 4 + 2], -K.flames[i * 4 + 1]);
    lo.min(_p); hi.max(_p);
    flames.setMatrixAt(i, _m.compose(_p, _q.identity(), _s.set(s, s, s)));
  }
  _m.makeScale(0, 0, 0);
  for (let i = nStatic; i < nFlames; i++) flames.setMatrixAt(i, _m);
  flames.frustumCulled = false;
  flames.renderOrder = 3;
  flames.visible = false;
  live.add(flames);

  // bells
  const bm = new Mesher(new Frame(), 0);
  bm.tube([[0, 0, 0], [0, 0, -0.13]], 0.013, 5, PAL.bronze, { caps: false });
  bm.lathe(0, 0, [[0.0, -0.11], [0.05, -0.115], [0.085, -0.15], [0.105, -0.23], [0.118, -0.34], [0.14, -0.42], [0.185, -0.475], [0.205, -0.5], [0.19, -0.5]], 14, PAL.brass, { smooth: true });
  bm.lathe(0, 0, [[0.19, -0.5], [0.13, -0.41], [0.1, -0.3], [0.0, -0.2]], 14, mul(PAL.bronze, 0.7), { smooth: true, inside: true });
  bm.tube([[0, 0, -0.2], [0, 0, -0.47]], 0.012, 5, PAL.bronze, { caps: false });
  bm.blob(0, 0, -0.48, 0.035, 0.035, 0.035, PAL.brass, { detail: 0, lump: 0 });
  bm.lathe(0, 0, [[0.03, -0.085], [0.045, -0.1], [0.03, -0.115]], 8, PAL.gold);
  tris.bell = bm.tris;
  const nBells = bellPts.length;
  const bells = new THREE.InstancedMesh(keepG(bm.build()), mats.brass, Math.max(1, nBells));
  bells.name = 'vrindavan-bells';
  bells.count = nBells;
  bells.castShadow = true;
  const bellPos = bellPts.map(([x, y]) => s2t(x, y, zPivot));
  const bellAng = new Float32Array(nBells), bellVel = new Float32Array(nBells);
  let bellsLive = false;
  const _one = new THREE.Vector3(1, 1, 1);
  const setBell = (i) => { bells.setMatrixAt(i, _m.compose(bellPos[i], _q.setFromAxisAngle(AX_Z, bellAng[i]), _one)); };
  for (let i = 0; i < nBells; i++) setBell(i);
  // a swinging bell stays inside a 0.6 m ball around its pivot: real bounds let the frustum skip the draw
  if (nBells) {
    const bb = new THREE.Box3().setFromPoints(bellPos).expandByScalar(0.62);
    bells.boundingBox = bb;
    bells.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
  } else bells.visible = false;
  live.add(bells);

  // floating diyas (leaf boat, marigolds, clay lamp)
  const dm = new Mesher(new Frame(), 0);
  dm.disc(0, 0, 0.012, 0.13, 8, PAL.leafLight, { rim: PAL.leaf });
  dm.lathe(0, 0, [[0.13, 0.012], [0.15, 0.04]], 8, PAL.leaf);
  dm.lathe(0, 0, [[0.03, 0.014], [0.058, 0.036], [0.064, 0.052]], 6, PAL.clay, { capTop: true });
  for (let q = 0; q < 5; q++) dm.blob(Math.cos(q * TAU / 5) * 0.095, Math.sin(q * TAU / 5) * 0.095, 0.03, 0.026, 0.026, 0.018, q % 2 ? PAL.marigold : PAL.rose, { detail: 0, lump: 0 });
  tris.floatDiya = dm.tris;
  const floats = new THREE.InstancedMesh(keepG(dm.build()), mats.props, FLOAT_POOL);
  floats.name = 'vrindavan-floating-diyas';
  floats.frustumCulled = false;
  _m.makeScale(0, 0, 0);
  for (let i = 0; i < FLOAT_POOL; i++) floats.setMatrixAt(i, _m);
  floats.visible = false;                // shown while a diya floats (and for the boot prewarm)
  live.add(floats);
  // x, y, z, vx, vy, age, life, kind (0 kund / 1 ghat), phase
  const FS = 9, fl = new Float32Array(FLOAT_POOL * FS);
  let floatActive = 0, floatNext = 0, floated = 0, rung = 0, lit = 0;
  const launch = (sp) => {
    let slot = -1;
    for (let i = 0; i < FLOAT_POOL; i++) if (fl[i * FS + 6] <= 0) { slot = i; break; }
    if (slot < 0) { slot = floatNext; floatNext = (floatNext + 1) % FLOAT_POOL; } else floatActive++;
    const o = slot * FS, kund = sp.where === 'kund', j = hash3(floated, sp.x, sp.y) - 0.5;
    fl[o] = sp.sx - sp.dir[1] * j * 0.5; fl[o + 1] = sp.sy + sp.dir[0] * j * 0.5; fl[o + 2] = (kund ? kd.waterZ : gh.waterZ) + 0.004;
    const v = kund ? 0.16 : 0.24;
    fl[o + 3] = sp.dir[0] * v - sp.dir[1] * j * 0.1; fl[o + 4] = sp.dir[1] * v + sp.dir[0] * j * 0.1;
    fl[o + 5] = 0; fl[o + 6] = kund ? 75 : 40; fl[o + 7] = kund ? 0 : 1; fl[o + 8] = j * 20;
    floated++;
    floats.visible = flames.visible = true;
  };

  // pennant on the shikhara mast: a static tapering strip streaming down the city's wind; the engine's wind-cloth
  // shader (gusts, trailing-edge flutter, stronger in rain) does the motion, pinned at the mast (uv.x = 0)
  const PN = 14, pg = keepG(new THREE.BufferGeometry());
  const pPos = new Float32Array(PN * 3 * 3), pUv = new Float32Array(PN * 3 * 2), pNor = new Float32Array(PN * 3 * 3), pCol = new Float32Array(PN * 3 * 3), pIdx = [];
  for (let i = 0; i < PN; i++) {
    const u = i / (PN - 1), hh = 0.3 * (1 - u * 0.92), dy = -u * u * 0.2;
    for (let r = 0; r < 3; r++) {
      const o = i * 3 + r;
      pPos[o * 3] = u * 1.5; pPos[o * 3 + 1] = dy + hh * (1 - r); pPos[o * 3 + 2] = 0;
      pUv[o * 2] = u; pUv[o * 2 + 1] = 1 - r / 2;
      pNor[o * 3 + 2] = 1;
      pCol[o * 3] = pCol[o * 3 + 1] = pCol[o * 3 + 2] = (0.9 + 0.1 * Math.cos(u * 15 + r)) * (r === 1 ? 1 : 0.9);      // soft fold shading
    }
    if (i < PN - 1) for (let r = 0; r < 2; r++) { const a = i * 3 + r; pIdx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  }
  pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pg.setAttribute('normal', new THREE.BufferAttribute(pNor, 3));
  pg.setAttribute('uv', new THREE.BufferAttribute(pUv, 2));
  pg.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  pg.setIndex(pIdx);
  pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.75, -0.1, 0), 1.4);
  const pennant = new THREE.Mesh(pg, mats.pennant);
  pennant.name = 'vrindavan-pennant';
  if (E.pennant) {
    pennant.position.copy(s2t(E.pennant[0], E.pennant[1], E.pennant[2] - 0.34));
    const wd = shared?.uWindDir?.value;
    if (wd) pennant.rotation.y = Math.atan2(-wd.y, wd.x);
  } else pennant.visible = false;
  live.add(pennant);

  // jhula seat
  let swing = null, swingAmp = 0, swingT = 0;
  const swingAxis = new THREE.Vector3(1, 0, 0);
  if (E.jhula) {
    const sf = new Frame().set(0, 0, 0, E.jhula.yaw, 1), sm = new Mesher(sf, 0.03);
    sm.box(-0.8, -0.26, -2.2, 0.8, 0.26, -2.13, PAL.wood, { bottom: true });
    sm.box(-0.76, -0.24, -2.13, 0.76, 0.24, -2.06, PAL.maroon, { topCol: mul(PAL.maroon, 1.2) });
    sm.box(-0.8, 0.2, -2.13, 0.8, 0.27, -1.72, PAL.wood, { bottom: true });
    for (const sx of [-0.72, 0.72]) for (const sy of [-0.2, 0.22]) {
      sm.tube([[sx, sy, -2.14], [sx, sy * 0.3, 0]], 0.014, 5, PAL.brass, { caps: false });
      for (let q = 1; q < 7; q++) { const t = q / 7; bloom(sm, sx, sy * (1 - t * 0.7), -2.14 + t * 2.14, 0.035, q % 2 ? PAL.marigold : PAL.jasmine); }
    }
    for (let q = 0; q < 7; q++) bloom(sm, -0.72 + q * 0.24, 0.235, -1.7, 0.04, q % 2 ? PAL.rose : PAL.marigoldY);
    tris.swing = sm.tris;
    swing = new THREE.Mesh(keepG(sm.build()), mats.props);
    swing.name = 'vrindavan-jhula';
    swing.castShadow = true;
    swing.position.copy(s2t(E.jhula.pivot[0], E.jhula.pivot[1], E.jhula.pivot[2]));
    swingAxis.set(Math.cos(E.jhula.yaw), 0, -Math.sin(E.jhula.yaw));
    live.add(swing);
  }

  // ---- lights, colliders, interactables -------------------------------------------------------------------------------------------
  const lightDefs = K.lights.map((l) => ({ pos: s2t(l.x, l.y, l.z), color: l.color, distance: l.distance, decay: 1.6, intensity: 0, priority: l.priority, base: l.base, kind: l.kind }));
  const walkGeometry = K.col.geo(K.col.walk), obstacleGeometry = K.col.geo(K.col.obst);
  const emit = (payload) => { try { ctx.city?.emit?.('ritual', payload); } catch (err) { /* listeners must never break the ritual */ } };
  const interactables = [];
  bellPts.forEach(([x, y], i) => {
    interactables.push({
      id: `bell-${i}`, pos: [x, y, md.zM], radius: 1.8, label: 'Ring the temple bell', priority: 2,
      onUse() {
        bellVel[i] += (bellVel[i] < 0 ? -1 : 1) * 1.9;
        bellsLive = true; rung++;
        emit({ type: 'bell', index: i, pos: [x, y, zPivot - 0.3] });
      },
    });
  });
  let cool = 0;
  const diyaItem = (sp, i) => interactables.push({
    id: `diya-${sp.where}-${i}`, pos: [sp.x, sp.y, sp.z], radius: 1.7, label: 'Float a diya', enabled: () => cool <= 0,
    onUse() { cool = 0.6; launch(sp); emit({ type: 'diya', where: sp.where, index: i, pos: [sp.sx, sp.sy, sp.where === 'kund' ? kd.waterZ : gh.waterZ] }); },
  });
  kundSpots.forEach(diyaItem);
  ghatSpots.forEach(diyaItem);
  if (E.jhula && vr.jhula) {
    interactables.push({
      id: 'jhula', pos: [vr.jhula.pos[0], vr.jhula.pos[1], z0 + 0.2], radius: 2.2, label: 'Swing the flower jhula',
      onUse() { swingAmp = Math.min(0.42, swingAmp + 0.26); emit({ type: 'jhula', pos: [vr.jhula.pos[0], vr.jhula.pos[1], z0 + 0.8] }); },
    });
  }
  const anchors = {
    bells: bellPts.map(([x, y]) => [x, y, zPivot - 0.3]),
    kundDiya: kundSpots.map((s) => [s.x, s.y, s.z]),
    ghatDiya: ghatSpots.map((s) => [s.x, s.y, s.z]),
    aartiSpot: [vr.mandir.aartiSpot?.[0] ?? md.jx0 + 6, vr.mandir.aartiSpot?.[1] ?? vr.axisY, md.zM],
    ghatAarti: gh.aartiSpot ? [gh.aartiSpot[0], gh.aartiSpot[1], GL.zT] : null,
    sanctumView: [vr.mandir.sanctumView?.[0] ?? md.jx1 - 10, vr.mandir.sanctumView?.[1] ?? vr.axisY, md.zA],
    jhula: vr.jhula ? [vr.jhula.pos[0], vr.jhula.pos[1], z0 + 0.2] : null,
    storyStage: vr.story?.stage ? [vr.story.stage[0], vr.story.stage[1], z0] : null,
    torana: vr.torana ? [vr.torana.pos[0], vr.torana.pos[1], E.zP] : null,
    kundCenter: [kc[0], kc[1], kd.waterZ],
    jagatiTop: [md.jx0 + 1.2, vr.axisY, md.zJ],
  };

  // ---- per-frame ------------------------------------------------------------------------------------------------------------------
  let prewarm = false;
  const _reflPink = new THREE.Color(0.62, 0.36, 0.25);
  const applyLit = () => {
    mats.glow.color.setScalar(0.8 + 1.15 * lit);
    mats.flame.color.setScalar(0.4 + 0.6 * lit);
    flames.visible = prewarm || lit > 0.04 || floatActive > 0;
    floats.visible = prewarm || floatActive > 0;
    for (const d of lightDefs) d.intensity = d.base * 9 * (d.kind === 'sanctum' ? Math.max(lit, 0.32) : lit);
  };
  applyLit();

  function update(dt, time) {
    const h = Math.min(dt || 0, 0.05);
    if (cool > 0) cool -= h;
    if (flames.visible) uTime.value = time;
    if (bellsLive) {
      let any = false;
      for (let i = 0; i < nBells; i++) {
        bellVel[i] += (-18 * bellAng[i] - 1.1 * bellVel[i]) * h;
        bellAng[i] = clamp(bellAng[i] + bellVel[i] * h, -0.6, 0.6);
        if (Math.abs(bellAng[i]) > 0.002 || Math.abs(bellVel[i]) > 0.01) any = true; else { bellAng[i] = 0; bellVel[i] = 0; }
        setBell(i);
      }
      bells.instanceMatrix.needsUpdate = true;
      bellsLive = any;
    }
    if (floatActive > 0) {
      for (let i = 0; i < FLOAT_POOL; i++) {
        const o = i * FS;
        if (fl[o + 6] <= 0) continue;
        fl[o + 5] += h;
        const age = fl[o + 5], life = fl[o + 6], ph = fl[o + 8];
        if (fl[o + 7] === 0) {
          // kund: drift toward the middle, then idle in slow circles, kept inside the tank
          const dx = fl[o] - kc[0], dy = fl[o + 1] - kc[1], r = Math.hypot(dx, dy) + 1e-4, lim = wh - 0.45;
          const slow = Math.exp(-age * 0.09);
          fl[o] += (fl[o + 3] * slow + (-dy / r) * 0.035 + Math.sin(age * 0.31 + ph) * 0.02) * h;
          fl[o + 1] += (fl[o + 4] * slow + (dx / r) * 0.035 + Math.cos(age * 0.27 + ph) * 0.02) * h;
          fl[o] = clamp(fl[o], kc[0] - lim, kc[0] + lim); fl[o + 1] = clamp(fl[o + 1], kc[1] - lim, kc[1] + lim);
        } else {
          // ghat: out onto the lake and gently downstream
          fl[o] += (fl[o + 3] + -gsn * 0.07 + Math.sin(age * 0.4 + ph) * 0.03) * h;
          fl[o + 1] += (fl[o + 4] + gcs * 0.07 + Math.cos(age * 0.33 + ph) * 0.03) * h;
        }
        const k = age >= life ? 0 : Math.min(1, age * 3, (life - age) * 0.5);
        const z = fl[o + 2] + Math.sin(age * 1.7 + ph) * 0.006;
        _p.set(fl[o], z, -fl[o + 1]);
        floats.setMatrixAt(i, _m.compose(_p, _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, age * 0.2 + ph), _s.set(k, k, k)));
        _p.y = z + 0.052 * k;
        flames.setMatrixAt(nStatic + i, _m.compose(_p, _q.identity(), _s.set(1.3 * k, 1.3 * k, 1.3 * k)));
        if (age >= life) { fl[o + 6] = 0; floatActive--; if (floatActive <= 0) { floatActive = 0; flames.visible = prewarm || lit > 0.04; floats.visible = prewarm; } }
      }
      floats.instanceMatrix.needsUpdate = true;
      flames.instanceMatrix.needsUpdate = true;
    }
    if (swing) {
      swingT += h;
      swingAmp *= Math.exp(-h * 0.22);
      swing.quaternion.setFromAxisAngle(swingAxis, Math.sin(swingT * 1.95) * (0.035 + swingAmp));
    }
  }

  function updateLighting(grade, rain, state) {
    let L = LIT[grade];
    if (L === undefined) L = state?.night || state?.dark ? 1 : 0;
    lit = Math.max(L, Math.min(0.3, (rain || 0) * 0.3));
    applyLit();
    // kund water: sky it mirrors and the light on the reflected mandir (uniform writes only)
    const w = WATER_SKY[grade] || WATER_SKY.day, wet = 1 - 0.3 * Math.min(1, rain || 0);
    wU.uDayLift.value = w.lift;
    wU.uWarmGlow.value = Math.max(w.glow, lit * 0.9);
    wU.uSkyZenith.value.set(w.zen);
    wU.uSkyHorizon.value.set(w.hor);
    wU.uReflMarble.value.set(w.lit).multiplyScalar(0.72 * wet).add(_c.setRGB(0.26, 0.15, 0.06).multiplyScalar(lit * lit * (1 - w.lift)));   // lamp-lit facade after dark
    wU.uReflStone.value.set(w.lit).multiply(_reflPink).multiplyScalar(wet);
  }

  function setPrewarmVisible(on) {
    prewarm = Boolean(on);
    applyLit();
  }

  const staticTris = tris.marble + tris.sandstone + tris.brass + tris.garden + tris.props + tris.plumage;
  const info = {
    tris: { ...tris, static: staticTris }, staticDraws: 5, liveDraws: live.children.length, flames: nStatic, lights: lightDefs.length,
    plants: E.plants.length, groveTrees: E.trees || 0, kund: E.kund, ghat: E.ghat,
    walkTris: K.col.walk.length / 9, obstacleTris: K.col.obst.length / 9, interactables: interactables.length,
  };

  return {
    group, walkGeometry, obstacleGeometry, plants: E.plants, flora: E.flora, lightDefs, interactables, anchors,
    update, updateLighting, setPrewarmVisible,
    telemetry: () => ({ ...info, lit, bellsRung: rung, diyasFloated: floated, floating: floatActive }),
    dispose() {
      group.removeFromParent();
      for (const g of disposables) g.dispose();
      for (const m of Object.values(mats)) m.dispose();      // the heritage PBR textures are the engine's shared cache
      walkGeometry.dispose(); obstacleGeometry.dispose();
      interactables.length = 0; lightDefs.length = 0;
    },
  };
}

// The precinct's mesh builder and carved vocabulary, shared with ./vrindavan-kit.js (the sanctuary, Shri Krishna's World).
export {
  C, Colliders, Frame, LIT, Mesher, PAL, RATHA3, RATHA5, amalaka, balustrade, bed, bloom, chhatri, clamp, column, cuspArch, diya, domeProfile, flameGeometry,
  garland, hash3, jaali, kalash, lampPost, medallion, mix, mound, mul, niche, pave, rathaPoly, slabV, slimColumn, smooth01, spire, udgama,
};
