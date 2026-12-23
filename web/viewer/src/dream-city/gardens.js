// Dream Lake City — gardens of the new bungalows.
// The baked bungalow packs carry garden anchors (entry.garden: topiary, urn plants, window boxes, lotus, trees).
// Tall ground trees are handed to the shared forest (real species, wind, LOD). Everything else is planted here the
// way the Lake City engine plants its own villas (lake-city/villas.js):
//   - leaf masses and fronds are opaque vertex-coloured foliage carrying the engine's botanical wind patch
//     (pbr.js patchBotanicalCard): travelling gusts, leaf flutter and backlit translucency from the shared wind / sun
//     uniforms. uv.y is the sway weight (0 at the root, rising with height), so crowns move and pots do not;
//   - loose sprigs, flower sprays and trailing stems are the engine's alpha-tested flower-spray cards
//     (addCrossedCard), drawn with the villas' own card material so they join its draw call (./botanical.js);
//   - pots, soil and lily pads are plain static geometry.
// All of it folds into the engine's shared static draws (draw-merge.js): zero extra draw calls, no new textures.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { addCrossedCard } from '../lake-city/pbr.js';
import { DL } from './veg-atlas.js';
import { buildDreamClump, buildDreamSpecies } from './veg-species.js';
import { matchBatch, sprayMaterial, swayMaterial } from './botanical.js';

const TREE_SPECIES = {
  cypress: 'italian_cypress', champa: 'sakura_blossom', sakura: 'sakura_blossom', birch: 'silver_birch', maple: 'japanese_maple',
  fir: 'alpine_fir', olive: 'cloud_olive', palm: 'palm_canary', shade: 'tree_shade', kadamba: 'dream_kadamba',
};
const BLOOM = {
  rosebed: ['#d9506a', '#f2a1b3', '#fbe3e6'], geranium: ['#d8323c', '#f06a7a', '#f7b3bd'], windowbox: ['#d8323c', '#f58aa0', '#fff1f3'],
  lavender: ['#8a6fc9', '#b49be0', '#6d56ad'], marigold: ['#f29a1f', '#f7c540', '#e36a14'], flowerbed: ['#f2a1b3', '#f7c540', '#ffffff'],
  jasmine: ['#ffffff', '#fbf3d0', '#f4f7ee'], hydrangea: ['#7fa8dc', '#b9a0dd', '#e6eefb'], alpenrose: ['#d94a78', '#f08fb0', '#fbd9e4'],
  bougainvillea: ['#d63a8c', '#e86aa8', '#b82874', '#f0a2c6'],
};
// [shade tone, sunlit tone] pairs: clipped box, fresh growth, olive, blue-green, palm
const TONES = {
  box: [['#24482a', '#4d8440'], ['#284f2c', '#588c42'], ['#214430', '#467c44'], ['#2c4e2c', '#648c44']],
  soft: [['#2a5230', '#5c8f46'], ['#2f5a2c', '#6c9a4a'], ['#27503a', '#4f8a52'], ['#345a2a', '#7a9c48']],
  palm: [['#2b5a30', '#5f9648'], ['#2f6236', '#6aa04e'], ['#28522e', '#588c40']],
};
const MULCH = [[0.17, 0.12, 0.078], [0.2, 0.142, 0.092], [0.15, 0.125, 0.07]];   // bark mulch (linear): rim, crown, mossy edge
const SWAY = 0.06;            // foliage sway (m) at full weight; cards use the villas' material (0.024)
const SWAY_REF = 1.8;         // height (m) above the root at which a plant sways at full weight
const TAU = Math.PI * 2;

const ICO = [0, 1, 2, 3].map((d) => { const g = new THREE.IcosahedronGeometry(1, d); const a = Float32Array.from(g.attributes.position.array); g.dispose(); return a; });
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const _c = new THREE.Color();
const lin = (hex) => { _c.set(hex); return [_c.r, _c.g, _c.b]; };
const mix3 = (a, b, t, m = 1) => [Math.min(0.84, (a[0] + (b[0] - a[0]) * t) * m), Math.min(0.84, (a[1] + (b[1] - a[1]) * t) * m), Math.min(0.84, (a[2] + (b[2] - a[2]) * t) * m)];
const bucket = () => ({ pos: [], nor: [], uv: [], col: [] });
const bloomTint = (c) => { const m = Math.max(1e-3, ...c); return c.map((q) => q / m); };
const _leafTri = [null, null, null];

class PlantMesher {
  constructor(seed) {
    this.rnd = mulberry32(seed);
    this.solid = bucket();    // pots, soil, lily pads
    this.stem = bucket();     // trunks and stalks that sway with their crown
    this.leaf = bucket();     // foliage
    this.card = bucket();     // alpha-tested sprays
    this.zBase = 0;           // root height of the plant being built (sway weights are measured from it)
    this.wMul = 1;
    this.dream = [];          // Dream leaf-card clipped balls (scene-space geometry for the forest's static foliage batch)
    this._junk = bucket();
  }

  // A clipped ball of real leaf cards (veg-species.js) resting on (x, y, z), radius r; the old faceted mass is still
  // generated into a discarded bucket by the caller so the random sequence (and every later plant) stays put.
  dreamBall(x, y, z, r) {
    const sp = buildDreamSpecies('dream_box_ball', 4400 + this.dream.length * 13, { radius: r });
    for (const g of sp.lods || []) g?.dispose();
    const geo = sp.parts.leaves, yaw = (((x * 12.9898 + y * 78.233) % 1) + 1) * Math.PI;
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, z, -y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)));
    this.dream.push({ dreamGeo: geo });
  }
  // Any Dream species (veg-species.js) standing at (x, y, z), uniform scale s.
  dreamPlant(species, x, y, z, s = 1) {
    const sp = buildDreamSpecies(species, 4900 + this.dream.length * 19);
    for (const g of sp.lods || []) g?.dispose();
    const geo = sp.parts.leaves, yaw = (((x * 12.9898 + y * 78.233) % 1) + 1) * Math.PI;
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, z, -y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s)));
    this.dream.push({ dreamGeo: geo });
  }
  // A clipped leaf-skinned hedge (veg-species.js) of length L, width W, height H centred on (x, y), base at z, its run
  // along plan angle `yaw`.
  dreamHedge(x, y, z, L, W, H, yaw) {
    const sp = buildDreamSpecies('hedge', 4700 + this.dream.length * 17, { size: [L, W, H] });
    for (const g of sp.lods || []) g?.dispose();
    const geo = sp.parts.leaves;
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, z, -y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)));
    this.dream.push({ dreamGeo: geo });
  }
  // A Dream leaf-card clump (veg-species.js buildDreamClump) standing on (x, y, z): shrub, flower bed or window box.
  dreamClump(x, y, z, P) {
    this.dream.push({ dreamGeo: buildDreamClump({ seed: 5100 + this.dream.length * 19, x, y, z, ...P }) });
  }
  junk(on) {
    if (on) { this._keep = [this.leaf, this.card]; this.leaf = this._junk; this.card = this._junk; } else { [this.leaf, this.card] = this._keep; }
  }

  // plan (x, y, z-up) -> scene (x, z, -y)
  _v(b, p, n, c, w) {
    b.pos.push(p[0], p[2], -p[1]); b.nor.push(n[0], n[2], -n[1]); b.uv.push(0, w); b.col.push(c[0], c[1], c[2]);
  }

  weight(z) { return clamp01((z - this.zBase) / SWAY_REF) * this.wMul; }

  tri(b, p0, p1, p2, n, c0, c1 = c0, c2 = c0, twoSided = false) {
    this._v(b, p0, n, c0, this.weight(p0[2])); this._v(b, p1, n, c1, this.weight(p1[2])); this._v(b, p2, n, c2, this.weight(p2[2]));
    if (twoSided) { this._v(b, p0, n, c0, this.weight(p0[2])); this._v(b, p2, n, c2, this.weight(p2[2])); this._v(b, p1, n, c1, this.weight(p1[2])); }
  }

  // Surface of revolution about the vertical through (x, y): profile [[r, z], ...] climbing = outward facing.
  lathe(b, x, y, z0, prof, segs, col, s = 1) {
    const n = prof.length, nrm = [];
    for (let i = 0; i < n; i++) {
      const a = prof[Math.max(0, i - 1)], q = prof[Math.min(n - 1, i + 1)];
      const dr = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dr, dz) || 1;
      nrm.push([dz / l, -dr / l]);
    }
    const cOf = (i) => (typeof col === 'function' ? col(i) : col);
    for (let j = 0; j < segs; j++) {
      const a0 = (j / segs) * TAU, a1 = ((j + 1) / segs) * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      for (let i = 0; i < n - 1; i++) {
        const ra = prof[i][0] * s, rb = prof[i + 1][0] * s, za = z0 + prof[i][1] * s, zb = z0 + prof[i + 1][1] * s;
        const p00 = [x + c0 * ra, y + s0 * ra, za], p01 = [x + c1 * ra, y + s1 * ra, za], p10 = [x + c0 * rb, y + s0 * rb, zb], p11 = [x + c1 * rb, y + s1 * rb, zb];
        const na = nrm[i], nb = nrm[i + 1], ca = cOf(i), cb = cOf(i + 1);
        const n00 = [c0 * na[0], s0 * na[0], na[1]], n01 = [c1 * na[0], s1 * na[0], na[1]], n10 = [c0 * nb[0], s0 * nb[0], nb[1]], n11 = [c1 * nb[0], s1 * nb[0], nb[1]];
        if (ra > 1e-4) { this._v(b, p00, n00, ca, this.weight(za)); this._v(b, p01, n01, ca, this.weight(za)); this._v(b, p11, n11, cb, this.weight(zb)); }
        if (rb > 1e-4) { this._v(b, p00, n00, ca, this.weight(za)); this._v(b, p11, n11, cb, this.weight(zb)); this._v(b, p10, n10, cb, this.weight(zb)); }
      }
    }
  }

  pot(x, y, z, s, hex = '#a8623e', soil = '#3a2c22') {
    const c = lin(hex), dark = mix3(c, c, 0, 0.72), so = lin(soil);
    this.lathe(this.solid, x, y, z, [[0.125, 0], [0.19, 0.255], [0.216, 0.268], [0.216, 0.3], [0.188, 0.3], [0.184, 0.27], [0, 0.265]], 10,
      (i) => (i === 0 ? dark : i >= 5 ? so : c), s);
  }

  // A mass of leaves: a lumpy ellipsoid with soft, upward-biased normals, baked depth shading and tonal mottling.
  // `box` > 0 squares it off (clipped hedges). `leafy` > 0 roughens it into a clipped-foliage surface: a fine
  // displacement breaks the silhouette, each facet tips its normal and tone a little (clumps of leaves catching the
  // light differently) instead of shading as one smooth ball. Returns the phase so sprigs can sit on the same surface.
  // `floor` (plan z) closes the mass onto the ground: the underside eases down onto it and flares a little, the way a
  // clipped ball spreads where it meets the soil, instead of being sliced by the lawn along a jagged straight line.
  leafMass(x, y, z, rx, ry, rz, tone, { detail = 2, lump = 0.1, box = 0, yaw = 0, mottle = 0.16, leafy = 0, floor = null } = {}) {
    const P = ICO[detail], rnd = this.rnd, ph = rnd() * 6.28, b = this.leaf;
    const dark = lin(tone[0]), light = lin(tone[1]);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const sq = (v) => (box ? Math.sign(v) * Math.pow(Math.abs(v), 1 - box * 0.55) : v);
    const shape = (nx, ny, nz) => {
      let k = 1 + lump * (Math.sin(nx * 3.1 + ph) * Math.cos(nz * 2.7 + ny * 3.3 + ph * 1.7) * 0.6
        + Math.sin(nx * 7.3 + ny * 6.1 + ph * 2.3) * Math.sin(nz * 6.7 - ph) * 0.3 + Math.sin((nx + ny) * 13.1 + ph * 3.1) * Math.sin(nz * 12.3 + ny * 11.7) * 0.15);
      if (leafy) k += leafy * 0.03 * (Math.sin(nx * 29.3 + ny * 17.9 + ph * 4.1) * Math.sin(nz * 31.7 - nx * 13.3 + ph) + 0.6 * Math.sin(ny * 41.1 + nz * 23.9 - ph * 2.0));
      let lx = sq(nx) * rx * k, ly = sq(ny) * ry * k, pz = z + sq(nz) * rz * k;
      if (floor !== null) {
        // smooth floor: identity above the band, an exponential approach to the ground below it (C1 at the seam)
        const band = 0.16 * rz, e = pz - floor;
        if (e < band) {
          pz = floor + band * Math.exp((e - band) / band);
          const f = 1 + 0.07 * clamp01((band - e) / (rz * 0.6));
          lx *= f; ly *= f;
        }
      }
      return [x + lx * cy - ly * sy, y + lx * sy + ly * cy, pz, k];
    };
    const T = _leafTri;
    for (let i = 0; i < P.length; i += 9) {
      let fx = 0, fy = 0, fz = 0, tj = 1;
      for (let v = 0; v < 3; v++) T[v] = shape(P[i + v * 3], P[i + v * 3 + 2], P[i + v * 3 + 1]);        // ico is y-up: its y is our z
      if (leafy) {
        const a = T[0], q = T[1], c = T[2];
        const ux = q[0] - a[0], uy = q[1] - a[1], uz = q[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        fx = uy * vz - uz * vy; fy = uz * vx - ux * vz; fz = ux * vy - uy * vx;
        const fl = Math.hypot(fx, fy, fz) || 1, cx3 = P[i] + P[i + 3] + P[i + 6], cz3 = P[i + 1] + P[i + 4] + P[i + 7];
        const sgn = (fx * P[i] + fy * P[i + 2] + fz * P[i + 1]) < 0 ? -1 : 1;
        // only a hint of the facet in the normal: enough to sparkle like clipped leaves, not enough to read as a facet
        fx *= sgn * leafy * 0.12 / fl; fy *= sgn * leafy * 0.12 / fl; fz *= sgn * leafy * 0.12 / fl;
        void cx3; void cz3; tj = 1;
      }
      for (let v = 0; v < 3; v++) {
        const nx = P[i + v * 3], nz = P[i + v * 3 + 1], ny = P[i + v * 3 + 2], p = T[v];
        // soft foliage shading: normals lean to the sky and never face the ground (an underside lit only by the blue
        // of the sky reads as plastic); depth is baked into the colour instead, warm and green like light off a lawn
        const ux = nx * cy - ny * sy + fx, uy = nx * sy + ny * cy + fy, uz = Math.max(0.06, nz * 0.55 + 0.6 + fz), nl = Math.hypot(ux, uy, uz) || 1;
        const mott = 1 + mottle * Math.sin(nx * 21.7 + ph * 5.0) * Math.sin(ny * 19.3 - ph * 3.0) * Math.sin(nz * 23.1 + ph)
          + mottle * 0.6 * Math.sin(nx * 43.1 - ph) * Math.sin(ny * 39.7 + nz * 41.3 + ph * 2.0);
        const t = clamp01(0.5 + 0.62 * nz + (p[3] - 1) * 2.2);
        const ao = 0.7 + 0.3 * clamp01((p[2] - this.zBase) / 0.45), under = clamp01(0.35 - nz);
        // clumps of leaves: a fine tonal grain at leaf-cluster scale (per vertex, so it never shows the facets)
        let clump = 1;
        if (leafy) { const hv = Math.sin(nx * 57.1 + ny * 83.7 + nz * 29.3 + ph * 11.0) * 43758.5453; clump = 1 + leafy * 0.2 * ((hv - Math.floor(hv)) * 2 - 1); }
        const c = mix3(dark, light, t * t * (3 - 2 * t), mott * ao * tj * clump);
        c[0] *= 1 + 0.22 * under; c[2] *= 1 - 0.5 * under;
        // a ball closed onto the lawn keeps some green bounce in its underside instead of going black at the seam
        if (floor !== null && nz < 0) { const bounce = 1 + 0.35 * -nz; c[0] *= bounce; c[1] *= bounce; }
        this._v(b, p, [ux / nl, uy / nl, uz / nl], c, this.weight(p[2]));
      }
    }
    return ph;
  }

  // Where a clipped ball meets the lawn: a ring of bark mulch darkened under the crown (its contact shadow, baked so it
  // holds in every light) fading to a mossy rim, and a skirt of low leaf sprays that hides the seam.
  ballBase(x, y, z, s, tone) {
    const rnd = this.rnd, r = s * 1.02, dk = lin(tone[0]), lt = lin(tone[1]);
    // (linear) deep shade under the crown -> bark mulch -> a mossy rim that melts into the lawn
    const ring = [[0.028, 0.03, 0.016], [0.07, 0.05, 0.03], [0.12, 0.082, 0.048], [0.085, 0.1, 0.042], [0.055, 0.105, 0.035]];
    this.lathe(this.solid, x, y, z - 0.012, [[r * 1.09, 0], [r * 1.04, 0.01], [r * 0.97, 0.017], [r * 0.75, 0.021], [0, 0.023]], 18,
      (i) => ring[4 - Math.min(4, i)]);
    const n = Math.round(10 + s * 14), a0 = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + rnd() * 0.6) * (TAU / n), d = r * (0.93 + rnd() * 0.12), sz = (0.07 + rnd() * 0.05) * (0.6 + s * 0.8);
      addCrossedCard(this.card, x + Math.cos(a) * d, y + Math.sin(a) * d, z + 0.005, sz * 1.5, sz, rnd() * Math.PI,
        mix3(dk, lt, 0.4 + rnd() * 0.4, 1.35 + rnd() * 0.2), 0.36, false);
    }
  }

  // Small leaf cards all over a clipped mass (sides as well as top): the fuzz of a real clipped box, in its own greens.
  fuzz(x, y, z, rx, ry, rz, n, tone, size) {
    const rnd = this.rnd, dark = lin(tone[0]), light = lin(tone[1]);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, el = -0.42 + rnd() * 1.75, ce = Math.cos(el), se = Math.sin(el);
      const s = size * (0.7 + rnd() * 0.6), k = 0.92 + rnd() * 0.05;
      // the card takes the tone of the surface under it (same light-from-above ramp as leafMass), a touch fresher
      const t0 = clamp01(0.5 + 0.62 * se), lit = clamp01(t0 * t0 * (3 - 2 * t0) + (rnd() - 0.3) * 0.25);
      // (x1.6: the spray texture is darker than a flat leaf mass, so the cards need lifting to sit in its tone)
      const cm = mix3(dark, light, lit, (0.74 + 0.26 * clamp01(0.5 + se)) * (1.04 + rnd() * 0.16) * 1.6);
      if (se < 0) { cm[0] *= 1.08; cm[2] *= 0.75; }
      addCrossedCard(this.card, x + Math.cos(a) * ce * rx * k, y + Math.sin(a) * ce * ry * k, z + se * rz * k - s * 0.45, s * 1.25, s, rnd() * Math.PI, cm, 0.3, false);
    }
  }

  // Loose sprigs standing proud of a leaf mass: they break its outline and flutter on their own.
  sprigs(x, y, z, rx, ry, rz, n, tone, size = 0.2, colOf = null) {
    const rnd = this.rnd, dark = lin(tone[0]), light = lin(tone[1]);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, el = -0.15 + rnd() * 1.15, ce = Math.cos(el * 1.3), se = Math.sin(el * 1.3);
      const px = x + Math.cos(a) * ce * rx * 0.9, py = y + Math.sin(a) * ce * ry * 0.9, pz = z + se * rz * 0.88;
      const s = size * (0.75 + rnd() * 0.5);
      // new growth is paler and yellower than the clipped mass behind it
      const g = 1.35 + rnd() * 0.35, cm = mix3(dark, light, 0.6 + rnd() * 0.4, g);
      const col = colOf ? colOf(i) : [Math.min(0.84, cm[0] * 1.18), cm[1], cm[2] * 0.82];
      addCrossedCard(this.card, px, py, pz - s * 0.3, s * 1.15, s, rnd() * Math.PI, col, 0.24, false);
    }
  }

  spray(x, y, z, w, h, col, tilt = 0.2) { addCrossedCard(this.card, x, y, z, w, h, this.rnd() * Math.PI, col, tilt, false); }

  // Trailing spray hanging from (x, y, z): the card is anchored at its top, so its free end is the one that swings.
  trail(x, y, z, w, h, col) {
    const u0 = this.card.uv.length;
    addCrossedCard(this.card, x, y, z, w, h, this.rnd() * Math.PI, col, 0.16, true);
    for (let i = u0 + 1; i < this.card.uv.length; i += 2) this.card.uv[i] = 1 - this.card.uv[i];
  }

  // Pinnate palm frond arching from o along heading a.
  frond(o, a, len, rise, droop, tone, s) {
    const dx = Math.cos(a), dy = Math.sin(a), sx = -dy, sy = dx;
    const dark = lin(tone[0]), light = lin(tone[1]), rib = mix3(dark, light, 0.35, 0.8);
    const N = 8;
    const at = (t) => { const u = len * t; return [o[0] + dx * u, o[1] + dy * u, o[2] + rise * 4 * t * (1 - t) * (1 - t * 0.35) - droop * t * t]; };
    let prev = at(0);
    for (let i = 1; i <= N; i++) {
      const t = i / N, p = at(t), w = 0.012 * s * (1 - t * 0.7);
      // rachis
      this.tri(this.leaf, [prev[0] - sx * w, prev[1] - sy * w, prev[2]], [prev[0] + sx * w, prev[1] + sy * w, prev[2]], [p[0], p[1], p[2]], [0, 0, 1], rib, rib, rib, true);
      // a pair of drooping leaflets, longest mid-frond
      const L = (0.11 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.08)) ** 0.7) * s, lw = 0.05 * s;
      const tz = (p[2] - prev[2]) / (len / N), fwd = 0.38;
      for (const sd of [-1, 1]) {
        const ex = sx * sd * 0.86 + dx * fwd, ey = sy * sd * 0.86 + dy * fwd;
        const tip = [p[0] + ex * L, p[1] + ey * L, p[2] + tz * L * fwd - L * (0.42 + 0.2 * t)];
        const c0 = mix3(dark, light, 0.3 + 0.5 * t, 0.95), c1 = mix3(dark, light, 0.85, 1.05);
        this.tri(this.leaf, [p[0] - dx * lw, p[1] - dy * lw, p[2]], [p[0] + dx * lw, p[1] + dy * lw, p[2]], tip, [ex * 0.35, ey * 0.35, 0.9], c0, c0, c1, true);
      }
      prev = p;
    }
  }

  plant(g, x, y, z, yaw) {
    const s = g.s || 1;
    const rnd = this.rnd;
    this.zBase = z; this.wMul = 1;
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    switch (g.kind) {
      case 'boxball': {
        // clipped box: dense and stiff, only its newest shoots stir
        this.wMul = 0.3;
        const tone = pick(TONES.box);
        // balls on the upper terraces are only ever seen from below and afar: a lighter mesh
        const far = (g.w || 0) > 3;
        this.junk(true);
        this.leafMass(x, y, z + s * 0.93, s, s, s * 0.95, tone, { lump: 0.045, mottle: 0.22, detail: far ? 1 : 2, leafy: far ? 0.5 : 1, floor: z + 0.012 });
        this.junk(false);
        if (!far) this.ballBase(x, y, z, s, tone);
        this.junk(true);
        // (small, shallow cards: the shadows they throw on the ball read as leaf texture, not as blotches)
        this.fuzz(x, y, z + s * 0.9, s, s, s * 0.95, far ? 8 : Math.round(40 + s * 70), tone, far ? 0.12 : 0.04 + 0.035 * Math.min(1, s));
        if (far) this.sprigs(x, y, z + s * 0.9, s * 1.02, s * 1.02, s * 0.97, 3, tone, 0.14);
        this.junk(false);
        this.dreamBall(x, y, z + 0.01, s);
        break;
      }
      case 'topiary': {
        const tone = pick(TONES.box);
        this.pot(x, y, z, 0.62 * s, '#8a8378', '#33281f');
        const zt = z + 0.18 * s;
        this.lathe(this.stem, x, y, zt, [[0.03, 0], [0.024, 0.5], [0.02, 1.2]], 6, lin('#4a3a2a'), s);
        this.wMul = 0.45;
        this.junk(true);
        this.leafMass(x, y, zt + 0.78 * s, 0.42 * s, 0.42 * s, 0.4 * s, tone, { lump: 0.04 });
        this.leafMass(x, y, zt + 1.34 * s, 0.27 * s, 0.27 * s, 0.26 * s, tone, { detail: 1, lump: 0.04 });
        this.sprigs(x, y, zt + 0.78 * s, 0.42 * s, 0.42 * s, 0.4 * s, 9, tone, 0.12);
        this.sprigs(x, y, zt + 1.34 * s, 0.27 * s, 0.27 * s, 0.26 * s, 5, tone, 0.1);
        this.junk(false);
        this.dreamBall(x, y, zt + 0.78 * s - 0.874 * 0.42 * s, 0.42 * s);
        this.dreamBall(x, y, zt + 1.34 * s - 0.874 * 0.27 * s, 0.27 * s);
        break;
      }
      case 'palm_pot': {
        this.pot(x, y, z, 1.05 * s);
        const zt = z + 0.28 * s, lean = [(rnd() - 0.5) * 0.1 * s, (rnd() - 0.5) * 0.1 * s];
        const bark = lin('#6b5236'), barkD = lin('#4e3b27');
        this.lathe(this.stem, x, y, zt, [[0.062, 0], [0.05, 0.12], [0.056, 0.24], [0.046, 0.36], [0.052, 0.48], [0.04, 0.6], [0.045, 0.72]], 7, (i) => (i % 2 ? barkD : bark), s);
        const o = [x + lean[0], y + lean[1], zt + 0.7 * s];
        const tone = pick(TONES.palm), n = 8;
        // the crown is a Dream palm (modelled leaflets on arching rachises); the old triangle fronds run into the
        // discarded bucket so the random sequence stays put
        this.dreamPlant('potted_palm', o[0], o[1], o[2] - 0.05 * s, s);
        this.junk(true);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rnd() * 0.5, up = i % 3 === 0;
          this.frond(o, a, (0.85 + rnd() * 0.35) * s * (up ? 0.8 : 1), (up ? 0.62 : 0.36 + rnd() * 0.12) * s, (up ? 0.05 : 0.3 + rnd() * 0.25) * s, TONES.palm[(i + (tone === TONES.palm[0] ? 0 : 1)) % 3], s);
        }
        this.junk(false);
        break;
      }
      case 'bougainvillea_pot': {
        this.pot(x, y, z, 1.25 * s, '#b0704a');
        const zt = z + 0.36 * s, pal = BLOOM.bougainvillea.map(lin), tone = pick(TONES.soft);
        this.dreamClump(x, y, zt - 0.04 * s, { rx: 0.56 * s, ry: 0.56 * s, h: 0.95 * s, cells: [DL.small], tint: [0.38, 0.52, 0.26], density: 0.9, flowerCell: DL.bract, flowerTint: [1, 0.8, 0.94], flowerShare: 0.6 });
        this.junk(true);
        for (let i = 0; i < 3; i++) {
          const a = rnd() * TAU, d = 0.2 * s * rnd();
          this.leafMass(x + Math.cos(a) * d, y + Math.sin(a) * d, zt + (0.22 + rnd() * 0.38) * s, 0.34 * s, 0.34 * s, 0.27 * s, TONES.soft[i % 4], { detail: 1, lump: 0.13 });
        }
        this.sprigs(x, y, zt + 0.36 * s, 0.52 * s, 0.52 * s, 0.42 * s, 8, tone, 0.2 * s + 0.08);
        this.sprigs(x, y, zt + 0.4 * s, 0.56 * s, 0.56 * s, 0.46 * s, 16, tone, 0.22 * s + 0.1, (i) => mix3(pal[i % 4], pal[(i + 1) % 4], rnd(), 0.92 + rnd() * 0.16));
        for (let i = 0; i < 5; i++) {
          const a = rnd() * TAU, r = (0.34 + rnd() * 0.2) * s;
          this.trail(x + Math.cos(a) * r, y + Math.sin(a) * r, zt + (0.3 + rnd() * 0.2) * s, 0.3 * s + 0.1, 0.34 * s + 0.12, pal[i % 4]);
        }
        this.junk(false);
        break;
      }
      case 'windowbox': {
        const span = g.span || 1.2, n = Math.max(3, Math.round(span / 0.3));
        const ax = g.axis === 'v' ? [-Math.sin(yaw), Math.cos(yaw)] : [Math.cos(yaw), Math.sin(yaw)];
        const pal = (BLOOM[g.flowers] || BLOOM.windowbox).map(lin);
        for (let i = 0; i < n; i++) {
          const t = ((i + 0.5) / n - 0.5) * span + (rnd() - 0.5) * 0.06;
          const px = x + ax[0] * t, py = y + ax[1] * t, tone = TONES.soft[i % 4];
          this.dreamClump(px, py, z - 0.06, { rx: 0.2, ry: 0.17, h: 0.3, core: false, cells: [DL.small], tint: [0.4, 0.56, 0.3], card: 0.18, density: 1.4, flowerCell: DL.floret, flowerTint: bloomTint(pal[i % pal.length]), flowerShare: 0.65, droop: i % 2 === 0 ? 0.35 : 0 });
          this.junk(true);
          this.spray(px, py, z - 0.02, 0.3, 0.2, mix3(lin(tone[0]), lin(tone[1]), 0.6 + rnd() * 0.4), 0.14);
          this.spray(px, py, z + 0.02, 0.32, 0.3 + rnd() * 0.08, mix3(pal[i % pal.length], pal[(i + 1) % pal.length], rnd() * 0.5, 0.94 + rnd() * 0.12), 0.24);
          if (i % 2 === 0) this.trail(px, py, z + 0.04, 0.24, 0.26 + rnd() * 0.12, i % 4 === 0 ? pal[0] : mix3(lin(tone[0]), lin(tone[1]), 0.8));
          this.junk(false);
        }
        break;
      }
      case 'lotus': {
        const rx = Math.max(0.3, g.rx || 1), ry = Math.max(0.3, g.ry || 1);
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        const n = Math.min(14, Math.max(3, Math.round(rx * ry * 1.1)));
        const padA = lin('#3f7a4a'), padB = lin('#2f6238'), rim = lin('#557f42');
        const pinkA = lin('#e889ad'), pinkB = lin('#f9dfe9'), gold = lin('#e0b040');
        this.wMul = 0.25;
        for (let i = 0; i < n; i++) {
          const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.92;
          const lu = Math.cos(a) * rx * d, lv = Math.sin(a) * ry * d;
          const px = x + lu * c - lv * sn, py = y + lu * sn + lv * c;
          const r = 0.16 + rnd() * 0.12, a0 = rnd() * TAU, cz = z + 0.012, cc = i % 2 ? padA : padB;
          // round pad with the lily's notch
          for (let k = 0; k < 11; k++) {
            const b0 = a0 + 0.22 + (k / 11) * (TAU - 0.44), b1 = a0 + 0.22 + ((k + 1) / 11) * (TAU - 0.44);
            this.tri(this.solid, [px, py, cz + 0.004], [px + Math.cos(b0) * r, py + Math.sin(b0) * r, cz], [px + Math.cos(b1) * r, py + Math.sin(b1) * r, cz], [0, 0, 1], cc, rim, rim);
          }
          if (i % 3 !== 0) continue;
          // an open bloom: two rings of pointed petals around a golden heart
          this.zBase = z - 0.4;
          for (const [np, r0, r1, zr, zt, off] of [[8, 0.022, 0.12, 0.02, 0.075, 0], [6, 0.014, 0.07, 0.035, 0.125, 0.4]]) {
            for (let k = 0; k < np; k++) {
              const b = a0 + off + (k / np) * TAU, hw = (Math.PI / np) * 0.8, rm = (r0 + r1) * 0.55;
              const base0 = [px + Math.cos(b - hw) * rm, py + Math.sin(b - hw) * rm, cz + (zr + zt) * 0.42];
              const base1 = [px + Math.cos(b + hw) * rm, py + Math.sin(b + hw) * rm, cz + (zr + zt) * 0.42];
              const root = [px + Math.cos(b) * r0, py + Math.sin(b) * r0, cz + zr], tip = [px + Math.cos(b) * r1, py + Math.sin(b) * r1, cz + zt];
              const nn = [Math.cos(b) * 0.3, Math.sin(b) * 0.3, 0.9];
              this.tri(this.leaf, root, base0, base1, nn, pinkA, pinkB, pinkB, true);
              this.tri(this.leaf, base0, tip, base1, nn, pinkB, pinkA, pinkB, true);
            }
          }
          this.lathe(this.solid, px, py, cz + 0.03, [[0.018, 0], [0.022, 0.02], [0, 0.03]], 6, gold);
          this.zBase = z;
        }
        break;
      }
      case 'hedge': {
        const span = g.span || 2;
        const ha = g.axis === 'v' ? yaw + Math.PI / 2 : yaw, tone = pick(TONES.box);
        this.wMul = 0.3;
        // a Dream leaf-skinned hedge; the old mass and cards still run into the discarded bucket (random sequence kept)
        this.dreamHedge(x, y, z - 0.03 * s, span + 0.2, 0.6, 0.86 * s, ha);
        this.junk(true);
        this.leafMass(x, y, z + 0.4 * s, span / 2 + 0.1, 0.3, 0.44 * s, tone, { lump: 0.035, box: 0.8, yaw: ha });
        const n = Math.round(span * 7), ca = Math.cos(ha), sa = Math.sin(ha), dark = lin(tone[0]), light = lin(tone[1]);
        for (let i = 0; i < n; i++) {
          const t = (rnd() - 0.5) * span, w = (rnd() - 0.5) * 0.52, top = rnd() < 0.6, sz = 0.12 + rnd() * 0.07;
          addCrossedCard(this.card, x + ca * t - sa * w, y + sa * t + ca * w, z + (top ? 0.8 * s : (0.3 + rnd() * 0.4) * s), sz * 1.2, sz, rnd() * Math.PI,
            mix3(dark, light, 0.5 + rnd() * 0.5, 1.08), 0.24, false);
        }
        this.junk(false);
        break;
      }
      default: {
        // flower beds and shrubs: rosebed, geranium, lavender, marigold, flowerbed, jasmine, hydrangea, alpenrose...
        const pal = (BLOOM[g.kind] || BLOOM[g.flowers] || BLOOM.flowerbed).map(lin);
        const span = g.span || 0, n = span ? Math.max(2, Math.round(span / (0.7 * s))) : 1;
        const ax = g.axis === 'v' ? [-Math.sin(yaw), Math.cos(yaw)] : [Math.cos(yaw), Math.sin(yaw)];
        const tall = g.kind === 'lavender' ? 1.5 : g.kind === 'hydrangea' || g.kind === 'rosebed' ? 1.2 : 1;
        const r = 0.55 * s;
        for (let j = 0; j < n; j++) {
          const t = span ? ((j + 0.5) / n - 0.5) * span : 0, bx = x + ax[0] * t, by = y + ax[1] * t;
          // mulched soil heaped round the stems, a low mound of leaves over it (mostly hidden by the sprays, so it stays
          // light) and a skirt of low leaf sprays where the planting meets the ground
          const tone = TONES.soft[j % 4], dk = lin(tone[0]), lt = lin(tone[1]), a0 = rnd() * TAU;
          this.lathe(this.solid, bx, by, z - 0.01, [[r * 1.1, 0], [r * 0.9, 0.03 * s], [0, 0.068 * s]], 10, (i) => MULCH[i ? i - 1 : 2]);
          const lav = g.kind === 'lavender';
          this.dreamClump(bx, by, z + 0.02 * s, { rx: r * 0.95, ry: r * 0.95, h: 0.5 * s * tall, cells: [DL.small], tint: lav ? [0.5, 0.58, 0.44] : [0.4, 0.56, 0.3], card: Math.min(0.3, 0.22 * s + 0.06), density: 1.1, flowerCell: DL.floret, bloom: lav ? 'spike' : g.kind === 'rosebed' ? 'rose' : g.kind === 'marigold' ? 'marigold' : undefined, flowerTint: bloomTint(pal[j % pal.length]), flowerShare: lav ? 0.9 : 0.6 });
          this.junk(true);
          this.leafMass(bx, by, z + 0.15 * s * tall, r * 0.84, r * 0.84, 0.2 * s * tall, tone, { detail: 1, lump: 0.2 });
          for (let i = 0; i < 8; i++) {
            const a = a0 + (i + rnd() * 0.7) * (TAU / 8), d = r * (0.8 + rnd() * 0.22), sz = (0.15 + rnd() * 0.08) * s;
            addCrossedCard(this.card, bx + Math.cos(a) * d, by + Math.sin(a) * d, z + 0.02 * s, sz * 1.5, sz, rnd() * Math.PI, mix3(dk, lt, 0.3 + rnd() * 0.5, 1.0 + rnd() * 0.15), 0.34, false);
          }
          this.sprigs(bx, by, z + 0.2 * s, r, r, 0.26 * s * tall, 5, tone, 0.2 * s);
          for (let i = 0; i < 11; i++) {
            const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.95, h = (0.26 + rnd() * 0.14) * s * tall;
            this.spray(bx + Math.cos(a) * d, by + Math.sin(a) * d, z + (0.16 + rnd() * 0.1) * s * tall, (g.kind === 'lavender' ? 0.2 : 0.34) * s, h,
              mix3(pal[i % pal.length], pal[(i + 1) % pal.length], rnd() * 0.6, 0.92 + rnd() * 0.14), 0.2);
          }
          this.junk(false);
        }
      }
    }
  }

  build(b) {
    if (!b.pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    return geo;
  }
}

// ---- planting vs architecture ---------------------------------------------------------------------------------------
// A round plant (box ball, topiary, potted palm) set down where a plinth, pier or wall already stands is moved clear
// of it, or clipped a little smaller where there is no room to move. The test runs against the house's own collision
// mesh (the showcase entry's quantised collider, in the villa's local frame), reading only its steep faces that rise
// above the plant's base: floors, lawns and the kerb a planter stands in are not obstacles.
const _cp = [0, 0, 0];
function closestOnTri(T, o, px, py, pz) {
  const ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3], by = T[o + 4], bz = T[o + 5], cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let u = 0, v = 0;
  if (d1 <= 0 && d2 <= 0) { u = 0; v = 0; } else {
    const bpx = px - bx, bpy = py - by, bpz = pz - bz;
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) { u = 1; v = 0; } else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); v = 0; } else {
        const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
        const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) { u = 0; v = 1; } else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; v = d2 / (d2 - d6); } else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { v = (d4 - d3) / ((d4 - d3) + (d5 - d6)); u = 1 - v; } else {
              const den = 1 / (va + vb + vc); u = vb * den; v = vc * den;
            }
          }
        }
      }
    }
  }
  _cp[0] = ax + abx * u + acx * v; _cp[1] = ay + aby * u + acy * v; _cp[2] = az + abz * u + acz * v;
  return _cp;
}
/** Steep faces of a showcase entry's collider, as local (u, v, w) triangles; null when the entry carries none. */
export function decodeSteepFaces(entry) {
  const col = entry?.collider;
  if (!col?.binZlibB64 || !col.vcount || !col.icount || !entry.min || !entry.size) return null;
  try {
    const bin = atob(col.binZlibB64), raw = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    const bytes = unzlibSync(raw), buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const q = new Uint16Array(buf, 0, col.vcount * 3);
    const idx = col.idxType === 'u16' ? new Uint16Array(buf, col.idxOff, col.icount) : new Uint32Array(buf, col.idxOff, col.icount);
    const [m0, m1, m2] = entry.min, k0 = entry.size[0] / 65535, k1 = entry.size[1] / 65535, k2 = entry.size[2] / 65535;
    const out = new Float32Array(col.icount * 3);
    let n = 0;
    for (let t = 0; t + 2 < col.icount; t += 3) {
      const o = n;
      for (let c = 0; c < 3; c++) { const vi = idx[t + c] * 3; out[n++] = m0 + q[vi] * k0; out[n++] = m1 + q[vi + 1] * k1; out[n++] = m2 + q[vi + 2] * k2; }
      const ux = out[o + 3] - out[o], uy = out[o + 4] - out[o + 1], uz = out[o + 5] - out[o + 2], vx = out[o + 6] - out[o], vy = out[o + 7] - out[o + 1], vz = out[o + 8] - out[o + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      if (!(l > 1e-9) || Math.abs(nz) > 0.6 * l) n = o;            // degenerate, or a floor / ceiling / gentle slope
    }
    return out.subarray(0, n);
  } catch { return null; }
}
// Round plants: [centre height, radius] per unit scale of the part that must stand clear.
const ROUND = { boxball: [0.9, 1.0], topiary: [0.96, 0.44], palm_pot: [0.2, 0.26], bougainvillea_pot: [0.2, 0.26] };
/**
 * Clear one garden anchor of the steep faces: returns { u, v, s, moved, shrunk } (the anchor's own values when it is
 * already clear, or is not a round plant).
 */
export function clearPlanting(g, faces) {
  const R = ROUND[g.kind], s0 = g.s || 1, res = { u: g.u, v: g.v, s: s0, moved: 0, shrunk: 0 };
  if (!R || !faces || !faces.length) return res;
  const w = g.w || 0, SKIN = 0.035;
  // deepest penetration of the ball at (u, v) with scale s: sets _pen = [depth, away-u, away-v]
  const probe = (u, v, s) => {
    const cz = w + R[0] * s, r = R[1] * s, zMin = w + 0.5 * R[1] * s;
    let deep = 0, au = 0, av = 0;
    for (let o = 0; o < faces.length; o += 9) {
      if (Math.max(faces[o + 2], faces[o + 5], faces[o + 8]) < zMin) continue;
      if (Math.min(faces[o], faces[o + 3], faces[o + 6]) > u + r || Math.max(faces[o], faces[o + 3], faces[o + 6]) < u - r) continue;
      if (Math.min(faces[o + 1], faces[o + 4], faces[o + 7]) > v + r || Math.max(faces[o + 1], faces[o + 4], faces[o + 7]) < v - r) continue;
      const c = closestOnTri(faces, o, u, v, cz), du = u - c[0], dv = v - c[1], d = Math.hypot(du, dv, cz - c[2]);
      if (r - d > deep) { deep = r - d; const h = Math.hypot(du, dv); if (h > 1e-5) { au = du / h; av = dv / h; } else { au = 0; av = 0; } }
    }
    _pen[0] = deep; _pen[1] = au; _pen[2] = av;
    return deep;
  };
  if (probe(g.u, g.v, s0) <= SKIN) return res;
  // 1. step clear (ground-level planting only: a terrace pot has nowhere to go), by at most ~0.7 of its radius
  if (w < 0.5) {
    let u = g.u, v = g.v;
    const lim = R[1] * s0 * 0.7 + 0.12;
    for (let it = 0; it < 6; it++) {
      const d = probe(u, v, s0);
      if (d <= SKIN) break;
      if (!_pen[1] && !_pen[2]) break;
      u += _pen[1] * (d - SKIN + 0.02); v += _pen[2] * (d - SKIN + 0.02);
    }
    const moved = Math.hypot(u - g.u, v - g.v);
    if (moved <= lim && probe(u, v, s0) <= SKIN + 0.01) { res.u = u; res.v = v; res.moved = moved; return res; }
  }
  // 2. no room: clip it smaller where it stands (by a quarter at most; a clipped ball is the gardener's answer too)
  if (g.kind === 'boxball') {
    for (const k of [0.92, 0.84, 0.75]) { res.s = s0 * k; res.shrunk = 1 - k; if (probe(g.u, g.v, res.s) <= SKIN) break; }
  }
  return res;
}
const _pen = [0, 0, 0];

export function buildDreamGardens(ctx) {
  const { lc, spec, sampler, shared } = ctx;
  const group = new THREE.Group();
  group.name = 'dream-gardens';
  const plants = [];
  const mesher = new PlantMesher((spec.seed || 20261207) ^ 0x5d2ea1);
  let anchors = 0, nudged = 0, clipped = 0;
  const fixedAt = [];             // plan positions of the plants moved / clipped clear of architecture (telemetry)
  const steep = new Map();
  for (const v of spec.villas || []) {
    const entry = v.dream && v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    if (!entry?.garden?.length) continue;
    const [cx, cy] = v.center;
    const yaw = v.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
    const zg = sampler.landHeight(cx, cy);
    if (!steep.has(v.showcaseId)) steep.set(v.showcaseId, decodeSteepFaces(entry));
    const faces = steep.get(v.showcaseId);
    for (const g0 of entry.garden) {
      let g = g0;
      if (faces && ROUND[g0.kind]) {
        const fix = clearPlanting(g0, faces);
        if (fix.moved || fix.shrunk) {
          g = { ...g0, u: fix.u, v: fix.v, s: fix.s }; if (fix.moved) nudged++; else clipped++;
          if (fixedAt.length < 16) fixedAt.push([+(cx + g.u * c - g.v * s).toFixed(2), +(cy + g.u * s + g.v * c).toFixed(2), g.kind, +fix.moved.toFixed(2), +fix.shrunk.toFixed(2)]);
        }
      }
      const x = cx + g.u * c - g.v * s, y = cy + g.u * s + g.v * c;
      const species = TREE_SPECIES[g.kind];
      if (species && (g.w || 0) < 0.5) {
        plants.push({ species, x, y, z: zg, scale: (g.s || 1) * (species === 'italian_cypress' ? 0.82 : 0.78), curated: true });
        continue;
      }
      mesher.plant(g, x, y, zg + (g.w || 0), yaw);
      anchors++;
    }
  }

  const owned = [];
  const meshes = [];
  let tris = 0;
  const parts = {};
  const add = (b, name, mat, like = null) => {
    const geo = mesher.build(b);
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    matchBatch(mesh, like);
    // the module viewer has no cascaded shadows: its single map would paint the sprays with acne
    if (lc?._stub && mat.alphaTest > 0) mesh.receiveShadow = false;
    tris += geo.attributes.position.count / 3;
    parts[name.replace('dream-garden-', '')] = geo.attributes.position.count / 3;
    meshes.push(mesh);
    group.add(mesh);
  };
  const own = (m) => { owned.push(m); return m; };
  const pots = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }));
  pots.name = 'dream-garden-pots';
  add(mesher.solid, 'dream-garden-pots', pots);
  add(mesher.stem, 'dream-garden-stems', own(swayMaterial(lc, shared, 'dream-garden-stems', { roughness: 0.84, translucency: 0, swayAmp: SWAY })));
  add(mesher.leaf, 'dream-garden-foliage', own(swayMaterial(lc, shared, 'dream-garden-foliage', { roughness: 0.78, translucency: 0.32, swayAmp: SWAY })));
  const spray = sprayMaterial(lc, shared);
  owned.push(...spray.owned);
  add(mesher.card, 'dream-garden-sprays', spray.material, spray.like);

  return {
    group, plants: [...plants, ...mesher.dream],
    telemetry: () => ({ anchors, nudged, clipped, fixedAt, trees: plants.length, tris, parts, sharedSprayDraw: Boolean(spray.like), ownDraws: group.children.length }),
    dispose() {
      // the static merge may have replaced or re-homed the geometries: dispose what each mesh holds now
      for (const m of meshes) m.geometry?.dispose();
      for (const o of owned) o.dispose();
      meshes.length = 0;
    },
  };
}
