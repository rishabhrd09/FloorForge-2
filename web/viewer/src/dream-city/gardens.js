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
import { addCrossedCard } from '../lake-city/pbr.js';
import { matchBatch, sprayMaterial, swayMaterial } from './botanical.js';

const TREE_SPECIES = {
  cypress: 'italian_cypress', champa: 'sakura_blossom', sakura: 'sakura_blossom', birch: 'silver_birch', maple: 'japanese_maple',
  fir: 'alpine_fir', olive: 'cloud_olive', palm: 'palm_canary', shade: 'tree_shade', kadamba: 'tree_shade',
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
const SWAY = 0.06;            // foliage sway (m) at full weight; cards use the villas' material (0.024)
const SWAY_REF = 1.8;         // height (m) above the root at which a plant sways at full weight
const TAU = Math.PI * 2;

const ICO = [0, 1, 2].map((d) => { const g = new THREE.IcosahedronGeometry(1, d); const a = Float32Array.from(g.attributes.position.array); g.dispose(); return a; });
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const _c = new THREE.Color();
const lin = (hex) => { _c.set(hex); return [_c.r, _c.g, _c.b]; };
const mix3 = (a, b, t, m = 1) => [Math.min(0.84, (a[0] + (b[0] - a[0]) * t) * m), Math.min(0.84, (a[1] + (b[1] - a[1]) * t) * m), Math.min(0.84, (a[2] + (b[2] - a[2]) * t) * m)];
const bucket = () => ({ pos: [], nor: [], uv: [], col: [] });

class PlantMesher {
  constructor(seed) {
    this.rnd = mulberry32(seed);
    this.solid = bucket();    // pots, soil, lily pads
    this.stem = bucket();     // trunks and stalks that sway with their crown
    this.leaf = bucket();     // foliage
    this.card = bucket();     // alpha-tested sprays
    this.zBase = 0;           // root height of the plant being built (sway weights are measured from it)
    this.wMul = 1;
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
  // `box` > 0 squares it off (clipped hedges). Returns the phase so sprigs can sit on the same surface.
  leafMass(x, y, z, rx, ry, rz, tone, { detail = 2, lump = 0.1, box = 0, yaw = 0, mottle = 0.16 } = {}) {
    const P = ICO[detail], rnd = this.rnd, ph = rnd() * 6.28, b = this.leaf;
    const dark = lin(tone[0]), light = lin(tone[1]);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const sq = (v) => (box ? Math.sign(v) * Math.pow(Math.abs(v), 1 - box * 0.55) : v);
    const shape = (nx, ny, nz) => {
      const k = 1 + lump * (Math.sin(nx * 3.1 + ph) * Math.cos(nz * 2.7 + ny * 3.3 + ph * 1.7) * 0.6
        + Math.sin(nx * 7.3 + ny * 6.1 + ph * 2.3) * Math.sin(nz * 6.7 - ph) * 0.3 + Math.sin((nx + ny) * 13.1 + ph * 3.1) * Math.sin(nz * 12.3 + ny * 11.7) * 0.15);
      const lx = sq(nx) * rx * k, ly = sq(ny) * ry * k;
      return [x + lx * cy - ly * sy, y + lx * sy + ly * cy, z + sq(nz) * rz * k, k];
    };
    for (let i = 0; i < P.length; i += 3) {
      const nx = P[i], nz = P[i + 1], ny = P[i + 2];        // ico is y-up: its y is our z
      const p = shape(nx, ny, nz);
      // soft foliage shading: normals lean to the sky so undersides never go black; depth is baked into the colour
      const ux = nx * cy - ny * sy, uy = nx * sy + ny * cy, nl = Math.hypot(ux, uy, nz + 0.42) || 1;
      const mott = 1 + mottle * Math.sin(nx * 21.7 + ph * 5.0) * Math.sin(ny * 19.3 - ph * 3.0) * Math.sin(nz * 23.1 + ph)
        + mottle * 0.6 * Math.sin(nx * 43.1 - ph) * Math.sin(ny * 39.7 + nz * 41.3 + ph * 2.0);
      const t = clamp01(0.5 + 0.62 * nz + (p[3] - 1) * 2.2);
      const ao = 0.66 + 0.34 * clamp01((p[2] - this.zBase) / 0.45);
      this._v(b, p, [ux / nl, uy / nl, (nz + 0.42) / nl], mix3(dark, light, t * t * (3 - 2 * t), mott * ao), this.weight(p[2]));
    }
    return ph;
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
        this.leafMass(x, y, z + s * 0.9, s, s, s * 0.95, tone, { lump: 0.07, mottle: 0.3, detail: (g.w || 0) > 3 ? 1 : 2 });
        this.sprigs(x, y, z + s * 0.9, s * 1.04, s * 1.04, s * 0.98, Math.round(6 + s * 14), tone, 0.17);
        break;
      }
      case 'topiary': {
        const tone = pick(TONES.box);
        this.pot(x, y, z, 0.62 * s, '#8a8378', '#33281f');
        const zt = z + 0.18 * s;
        this.lathe(this.stem, x, y, zt, [[0.03, 0], [0.024, 0.5], [0.02, 1.2]], 6, lin('#4a3a2a'), s);
        this.wMul = 0.45;
        this.leafMass(x, y, zt + 0.78 * s, 0.42 * s, 0.42 * s, 0.4 * s, tone, { lump: 0.04 });
        this.leafMass(x, y, zt + 1.34 * s, 0.27 * s, 0.27 * s, 0.26 * s, tone, { detail: 1, lump: 0.04 });
        this.sprigs(x, y, zt + 0.78 * s, 0.42 * s, 0.42 * s, 0.4 * s, 9, tone, 0.12);
        this.sprigs(x, y, zt + 1.34 * s, 0.27 * s, 0.27 * s, 0.26 * s, 5, tone, 0.1);
        break;
      }
      case 'palm_pot': {
        this.pot(x, y, z, 1.05 * s);
        const zt = z + 0.28 * s, lean = [(rnd() - 0.5) * 0.1 * s, (rnd() - 0.5) * 0.1 * s];
        const bark = lin('#6b5236'), barkD = lin('#4e3b27');
        this.lathe(this.stem, x, y, zt, [[0.062, 0], [0.05, 0.12], [0.056, 0.24], [0.046, 0.36], [0.052, 0.48], [0.04, 0.6], [0.045, 0.72]], 7, (i) => (i % 2 ? barkD : bark), s);
        const o = [x + lean[0], y + lean[1], zt + 0.7 * s];
        const tone = pick(TONES.palm), n = 8;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rnd() * 0.5, up = i % 3 === 0;
          this.frond(o, a, (0.85 + rnd() * 0.35) * s * (up ? 0.8 : 1), (up ? 0.62 : 0.36 + rnd() * 0.12) * s, (up ? 0.05 : 0.3 + rnd() * 0.25) * s, TONES.palm[(i + (tone === TONES.palm[0] ? 0 : 1)) % 3], s);
        }
        break;
      }
      case 'bougainvillea_pot': {
        this.pot(x, y, z, 1.25 * s, '#b0704a');
        const zt = z + 0.36 * s, pal = BLOOM.bougainvillea.map(lin), tone = pick(TONES.soft);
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
        break;
      }
      case 'windowbox': {
        const span = g.span || 1.2, n = Math.max(3, Math.round(span / 0.3));
        const ax = g.axis === 'v' ? [-Math.sin(yaw), Math.cos(yaw)] : [Math.cos(yaw), Math.sin(yaw)];
        const pal = (BLOOM[g.flowers] || BLOOM.windowbox).map(lin);
        for (let i = 0; i < n; i++) {
          const t = ((i + 0.5) / n - 0.5) * span + (rnd() - 0.5) * 0.06;
          const px = x + ax[0] * t, py = y + ax[1] * t, tone = TONES.soft[i % 4];
          this.spray(px, py, z - 0.02, 0.3, 0.2, mix3(lin(tone[0]), lin(tone[1]), 0.6 + rnd() * 0.4), 0.14);
          this.spray(px, py, z + 0.02, 0.32, 0.3 + rnd() * 0.08, mix3(pal[i % pal.length], pal[(i + 1) % pal.length], rnd() * 0.5, 0.94 + rnd() * 0.12), 0.24);
          if (i % 2 === 0) this.trail(px, py, z + 0.04, 0.24, 0.26 + rnd() * 0.12, i % 4 === 0 ? pal[0] : mix3(lin(tone[0]), lin(tone[1]), 0.8));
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
        this.leafMass(x, y, z + 0.4 * s, span / 2 + 0.1, 0.3, 0.44 * s, tone, { lump: 0.035, box: 0.8, yaw: ha });
        const n = Math.round(span * 7), ca = Math.cos(ha), sa = Math.sin(ha), dark = lin(tone[0]), light = lin(tone[1]);
        for (let i = 0; i < n; i++) {
          const t = (rnd() - 0.5) * span, w = (rnd() - 0.5) * 0.52, top = rnd() < 0.6, sz = 0.12 + rnd() * 0.07;
          addCrossedCard(this.card, x + ca * t - sa * w, y + sa * t + ca * w, z + (top ? 0.8 * s : (0.3 + rnd() * 0.4) * s), sz * 1.2, sz, rnd() * Math.PI,
            mix3(dark, light, 0.5 + rnd() * 0.5, 1.08), 0.24, false);
        }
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
          // a low mound of leaves under the sprays (mostly hidden by them, so it stays light)
          this.leafMass(bx, by, z + 0.16 * s * tall, r * 0.92, r * 0.92, 0.25 * s * tall, TONES.soft[j % 4], { detail: 1, lump: 0.16 });
          for (let i = 0; i < 2; i++) {
            const a = rnd() * TAU;
            this.leafMass(bx + Math.cos(a) * r * 0.5, by + Math.sin(a) * r * 0.5, z + 0.2 * s * tall, r * 0.5, r * 0.5, 0.22 * s * tall, TONES.soft[(i + j + 1) % 4], { detail: 0, lump: 0.1 });
          }
          const tone = TONES.soft[j % 4];
          this.sprigs(bx, by, z + 0.2 * s, r, r, 0.26 * s * tall, 5, tone, 0.2 * s);
          for (let i = 0; i < 11; i++) {
            const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.95, h = (0.26 + rnd() * 0.14) * s * tall;
            this.spray(bx + Math.cos(a) * d, by + Math.sin(a) * d, z + (0.16 + rnd() * 0.1) * s * tall, (g.kind === 'lavender' ? 0.2 : 0.34) * s, h,
              mix3(pal[i % pal.length], pal[(i + 1) % pal.length], rnd() * 0.6, 0.92 + rnd() * 0.14), 0.2);
          }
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

export function buildDreamGardens(ctx) {
  const { lc, spec, sampler, shared } = ctx;
  const group = new THREE.Group();
  group.name = 'dream-gardens';
  const plants = [];
  const mesher = new PlantMesher((spec.seed || 20261207) ^ 0x5d2ea1);
  let anchors = 0;
  for (const v of spec.villas || []) {
    const entry = v.dream && v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    if (!entry?.garden?.length) continue;
    const [cx, cy] = v.center;
    const yaw = v.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
    const zg = sampler.landHeight(cx, cy);
    for (const g of entry.garden) {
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
    group, plants,
    telemetry: () => ({ anchors, trees: plants.length, tris, parts, sharedSprayDraw: Boolean(spray.like), ownDraws: group.children.length }),
    dispose() {
      // the static merge may have replaced or re-homed the geometries: dispose what each mesh holds now
      for (const m of meshes) m.geometry?.dispose();
      for (const o of owned) o.dispose();
      meshes.length = 0;
    },
  };
}
