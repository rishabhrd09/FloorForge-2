// Dream Lake City — gardens of the new bungalows.
// The baked bungalow packs carry garden anchors (entry.garden: topiary, urn plants, window boxes, lotus, trees).
// Tall ground trees are handed to the shared forest (real species, wind, LOD); everything else — clipped box,
// potted palms, bougainvillea, flower beds, window boxes, lotus pads — is one static vertex-coloured mesh that the
// engine folds into its shared static draws (zero extra draw calls).
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

const TREE_SPECIES = {
  cypress: 'italian_cypress', champa: 'sakura_blossom', sakura: 'sakura_blossom', birch: 'silver_birch', maple: 'japanese_maple',
  fir: 'alpine_fir', olive: 'cloud_olive', palm: 'palm_canary', shade: 'tree_shade', kadamba: 'tree_shade',
};
const BLOOM = {
  rosebed: ['#d9506a', '#f2a1b3', '#fbe3e6'], geranium: ['#d8323c', '#f06a7a', '#f7b3bd'], windowbox: ['#d8323c', '#f58aa0', '#fff1f3'],
  lavender: ['#8a6fc9', '#b49be0', '#6d56ad'], marigold: ['#f29a1f', '#f7c540', '#e36a14'], flowerbed: ['#f2a1b3', '#f7c540', '#ffffff'],
  jasmine: ['#ffffff', '#fbf3d0', '#f4f7ee'], hydrangea: ['#7fa8dc', '#b9a0dd', '#e6eefb'], alpenrose: ['#d94a78', '#f08fb0', '#fbd9e4'],
};
const LEAF = ['#2f5d34', '#3b7040', '#27502d', '#477c44'];

class PlantMesher {
  constructor(seed) {
    this.pos = []; this.nor = []; this.col = []; this.idx = [];
    this.rnd = mulberry32(seed);
    this._c = new THREE.Color();
    this._ico = new THREE.IcosahedronGeometry(1, 1);
    this._ico0 = new THREE.IcosahedronGeometry(1, 0);
  }

  _rgb(hex, jitter = 0.08) {
    const c = this._c.set(hex);
    const j = 1 + (this.rnd() - 0.5) * 2 * jitter;
    return [Math.min(0.84, c.r * j), Math.min(0.84, c.g * j), Math.min(0.84, c.b * j)];
  }

  blob(x, y, z, rx, ry, rz, hex, { detail = 1, lump = 0.14, shade = 0.32 } = {}) {
    const g = detail ? this._ico : this._ico0;
    const p = g.attributes.position;
    const base = this.pos.length / 3;
    const [r, gg, b] = this._rgb(hex);
    const ph = this.rnd() * 6.28;
    for (let i = 0; i < p.count; i++) {
      const nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i);
      const k = 1 + lump * Math.sin(nx * 5.1 + ph) * Math.cos(nz * 4.3 + ny * 3.7 + ph);
      // plan (x, y, z-up) -> scene (x, z, -y)
      this.pos.push(x + nx * rx * k, z + ny * rz * k, -(y + nz * ry * k));
      this.nor.push(nx, ny, -nz);
      const s = 1 - shade + shade * (0.5 + 0.5 * ny);
      this.col.push(r * s, gg * s, b * s);
    }
    for (let i = 0; i < p.count; i += 3) this.idx.push(base + i, base + i + 1, base + i + 2);
  }

  quad(a, b, c, d, hex, n = [0, 1, 0]) {
    const base = this.pos.length / 3;
    const [r, g, bl] = this._rgb(hex, 0.05);
    for (const v of [a, b, c, d]) { this.pos.push(v[0], v[2], -v[1]); this.nor.push(n[0], n[1], n[2]); this.col.push(r, g, bl); }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
  }

  stem(x, y, z0, z1, r, hex) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 6.283, a1 = ((i + 1) / n) * 6.283;
      const p0 = [x + Math.cos(a0) * r, y + Math.sin(a0) * r], p1 = [x + Math.cos(a1) * r, y + Math.sin(a1) * r];
      const am = (a0 + a1) / 2;
      this.quad([p0[0], p0[1], z0], [p1[0], p1[1], z0], [p1[0], p1[1], z1], [p0[0], p0[1], z1], hex, [Math.cos(am), 0, -Math.sin(am)]);
    }
  }

  blooms(x, y, z, rx, ry, count, palette, size = 0.07) {
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * 6.283, d = Math.sqrt(this.rnd());
      this.blob(x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d, z + this.rnd() * 0.05, size, size, size * 0.8,
        palette[Math.floor(this.rnd() * palette.length)], { detail: 0, lump: 0, shade: 0.18 });
    }
  }

  plant(g, x, y, z, yaw) {
    const s = g.s || 1;
    const rnd = this.rnd;
    switch (g.kind) {
      case 'boxball':
        this.blob(x, y, z + s * 0.9, s, s, s * 0.95, LEAF[0]);
        break;
      case 'topiary':
        this.stem(x, y, z, z + 0.5 * s, 0.035 * s, '#5b4630');
        this.blob(x, y, z + 0.78 * s, 0.42 * s, 0.42 * s, 0.4 * s, LEAF[1]);
        this.blob(x, y, z + 1.34 * s, 0.27 * s, 0.27 * s, 0.26 * s, LEAF[0]);
        break;
      case 'palm_pot': {
        this.stem(x, y, z, z + 0.3 * s, 0.2 * s, '#b98a5e');
        this.stem(x, y, z + 0.3 * s, z + 1.0 * s, 0.05 * s, '#6b5236');
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.283 + rnd() * 0.5, len = (0.95 + rnd() * 0.35) * s, w = 0.13 * s;
          const dx = Math.cos(a), dy = Math.sin(a), tx = -dy * w, ty = dx * w;
          const m = [x + dx * len * 0.55, y + dy * len * 0.55, z + (1.45 + rnd() * 0.15) * s];
          const e = [x + dx * len, y + dy * len, z + (1.05 + rnd() * 0.2) * s];
          const o = [x, y, z + 1.0 * s];
          this.quad([o[0] - tx * 0.3, o[1] - ty * 0.3, o[2]], [o[0] + tx * 0.3, o[1] + ty * 0.3, o[2]], [m[0] + tx, m[1] + ty, m[2]], [m[0] - tx, m[1] - ty, m[2]], LEAF[i % 4]);
          this.quad([m[0] - tx, m[1] - ty, m[2]], [m[0] + tx, m[1] + ty, m[2]], [e[0] + tx * 0.2, e[1] + ty * 0.2, e[2]], [e[0] - tx * 0.2, e[1] - ty * 0.2, e[2]], LEAF[(i + 1) % 4]);
        }
        break;
      }
      case 'bougainvillea_pot':
        for (let i = 0; i < 5; i++) {
          const a = rnd() * 6.283, d = 0.22 * s * rnd();
          this.blob(x + Math.cos(a) * d, y + Math.sin(a) * d, z + (0.3 + rnd() * 0.4) * s, 0.36 * s, 0.36 * s, 0.3 * s, i % 2 ? '#c2327f' : LEAF[i % 4]);
        }
        this.blooms(x, y, z + 0.62 * s, 0.5 * s, 0.5 * s, 12, ['#d63a8c', '#e86aa8', '#b82874'], 0.085 * s);
        break;
      case 'windowbox': {
        const span = g.span || 1.2, n = Math.max(3, Math.round(span / 0.32));
        const ax = g.axis === 'v' ? [-Math.sin(yaw), Math.cos(yaw)] : [Math.cos(yaw), Math.sin(yaw)];
        const pal = BLOOM[g.flowers] || BLOOM.windowbox;
        for (let i = 0; i < n; i++) {
          const t = ((i + 0.5) / n - 0.5) * span;
          const px = x + ax[0] * t, py = y + ax[1] * t;
          this.blob(px, py, z + 0.06, 0.17, 0.17, 0.13, LEAF[i % 4], { detail: 0 });
          this.blooms(px, py, z + 0.15, 0.14, 0.14, 4, pal, 0.055);
        }
        break;
      }
      case 'lotus': {
        const rx = Math.max(0.3, g.rx || 1), ry = Math.max(0.3, g.ry || 1);
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        const n = Math.min(14, Math.max(3, Math.round(rx * ry * 1.1)));
        for (let i = 0; i < n; i++) {
          const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 0.92;
          const lu = Math.cos(a) * rx * d, lv = Math.sin(a) * ry * d;
          const px = x + lu * c - lv * sn, py = y + lu * sn + lv * c;
          const r = 0.16 + rnd() * 0.12;
          const pad = [];
          for (let k = 0; k < 6; k++) pad.push([px + Math.cos(k * 1.047) * r, py + Math.sin(k * 1.047) * r, z + 0.012]);
          this.quad(pad[0], pad[1], pad[2], pad[3], '#3f7a4a');
          this.quad(pad[0], pad[3], pad[4], pad[5], '#35693f');
          if (i % 3 === 0) {
            this.blob(px, py, z + 0.07, 0.085, 0.085, 0.07, '#f3a6c0', { detail: 0, lump: 0, shade: 0.15 });
            this.blob(px, py, z + 0.11, 0.045, 0.045, 0.05, '#fbe6ee', { detail: 0, lump: 0, shade: 0.1 });
          }
        }
        break;
      }
      case 'hedge': {
        const span = g.span || 2, n = Math.max(2, Math.round(span / 0.7));
        const ax = g.axis === 'v' ? [-Math.sin(yaw), Math.cos(yaw)] : [Math.cos(yaw), Math.sin(yaw)];
        for (let i = 0; i < n; i++) {
          const t = ((i + 0.5) / n - 0.5) * span;
          this.blob(x + ax[0] * t, y + ax[1] * t, z + 0.38 * s, 0.44, 0.44, 0.42 * s, LEAF[i % 4]);
        }
        break;
      }
      default: {
        // flower beds and shrubs: rosebed, geranium, lavender, marigold, flowerbed, jasmine, hydrangea, alpenrose, shrub...
        const pal = BLOOM[g.kind] || BLOOM[g.flowers] || BLOOM.flowerbed;
        const r = 0.55 * s;
        for (let i = 0; i < 3; i++) {
          const a = rnd() * 6.283;
          this.blob(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, z + 0.2 * s, r * 0.7, r * 0.7, 0.26 * s, LEAF[i % 4], { detail: 0 });
        }
        this.blooms(x, y, z + 0.4 * s, r, r, 11, pal, 0.07 * s);
      }
    }
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.idx);
    this._ico.dispose(); this._ico0.dispose();
    return geo;
  }
}

export function buildDreamGardens(ctx) {
  const { spec, sampler } = ctx;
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
  const geo = mesher.build();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  mat.name = 'dream-garden-plants';
  if (anchors) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'dream-garden-plants';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return {
    group, plants,
    telemetry: () => ({ anchors, trees: plants.length, tris: geo.index.count / 3 }),
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
