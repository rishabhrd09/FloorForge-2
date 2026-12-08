// Instanced layered botanical engine for Villa Lago (Bungalow Lake City):
//   - Bosco Smeraldo 3-tier surreal emerald forest sanctuary
//   - Arashiyama Sentiero di Bambu (towering emerald bamboo corridor + woven fence edging)
//   - Viale Verde overarching neem tree-tunnel boulevard
//   - Kawaguchiko Sakura framing grove + northern Sakura Blossom Rail Tunnel
//   - Isole Cipressi & Lake Como slender Italian cypress avenues
//   - Weeping willows draping over lake islands, lagoons & ponds
//   - Hero ancient cloud-pruned olive tree + Lake Garda cycads & Canary palms
//   - Monsoon-lush variegated snow-bush explosions + Hokkaido 3D flower clumps
import * as THREE from 'three';
import { buildSpecies } from '../plant-builders.js';
import { mulberry32 } from '../util.js';
import { distToPolyline, polyBounds, s2t, samplePolyline } from './geo.js';

// Deterministic golden-ratio hash in [0, 1) for spatially uniform botanical decimation.
const hash01 = (i) => (((Math.imul(i + 1, 2654435761) >>> 0)) / 4294967296);

function copySubsetGeo(geo, keptTris, scaleCenters = null, scaleBoost = 1.0) {
  const srcIdx = geo.index.array;
  const oldToNew = new Int32Array(geo.attributes.position.count).fill(-1);
  const newVerts = [];
  const newIdx = new Uint32Array(keptTris.length * 3);
  for (let i = 0; i < keptTris.length; i++) {
    const t = keptTris[i] * 3;
    for (let k = 0; k < 3; k++) {
      const ov = srcIdx[t + k];
      let nv = oldToNew[ov];
      if (nv < 0) {
        nv = newVerts.length;
        oldToNew[ov] = nv;
        newVerts.push(ov);
      }
      newIdx[i * 3 + k] = nv;
    }
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const itemSize = attr.itemSize;
    const dst = new Float32Array(newVerts.length * itemSize);
    const src = attr.array;
    for (let i = 0; i < newVerts.length; i++) {
      const so = newVerts[i] * itemSize;
      const doff = i * itemSize;
      for (let c = 0; c < itemSize; c++) dst[doff + c] = src[so + c];
    }
    if (name === 'position' && scaleCenters && scaleBoost !== 1.0) {
      for (let i = 0; i < newVerts.length; i++) {
        const ov = newVerts[i];
        const ci = scaleCenters.vertToComp[ov];
        if (ci < 0) continue;
        const cx = scaleCenters.cx[ci], cy = scaleCenters.cy[ci], cz = scaleCenters.cz[ci];
        const o = i * 3;
        dst[o] = cx + (dst[o] - cx) * scaleBoost;
        dst[o + 1] = cy + (dst[o + 1] - cy) * scaleBoost;
        dst[o + 2] = cz + (dst[o + 2] - cz) * scaleBoost;
      }
    }
    out.setAttribute(name, new THREE.BufferAttribute(dst, itemSize, attr.normalized));
  }
  const finalIdx = newVerts.length <= 65535 ? new Uint16Array(newIdx) : newIdx;
  out.setIndex(new THREE.BufferAttribute(finalIdx, 1));
  out.computeBoundingSphere();
  geo.dispose();
  return out;
}

// Decimate dense outer-park plant geometries while keeping 100% of custom vertex attributes
// and boosting surviving leaf cards / canopy spheres slightly so silhouettes stay lush & full!
function thinPlantGeo(geo, part, keepRatio, scaleBoost) {
  if (!geo?.index || keepRatio >= 0.98) return geo;
  const idx = geo.index.array;
  const pos = geo.attributes.position;
  const nTris = (idx.length / 3) | 0;
  const nVerts = pos.count;
  if (nTris < 700) return geo;

  // Fast path 1: Disjoint 4-vertex alpha leaf/blossom quads ([0,1,2, 0,2,3, 4,5,6, 4,6,7, ...])
  if (idx.length % 6 === 0 && nVerts === (idx.length / 6) * 4 &&
      idx[0] === 0 && idx[1] === 1 && idx[2] === 2 && idx[3] === 0 && idx[4] === 2 && idx[5] === 3) {
    const nQuads = (idx.length / 6) | 0;
    const keptTris = [];
    const vertToComp = new Int32Array(nVerts).fill(-1);
    const cx = [], cy = [], cz = [];
    for (let q = 0; q < nQuads; q++) {
      if (hash01(q) > keepRatio) continue;
      const ci = cx.length;
      const v0 = q * 4;
      let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < 4; k++) {
        vertToComp[v0 + k] = ci;
        sx += pos.getX(v0 + k); sy += pos.getY(v0 + k); sz += pos.getZ(v0 + k);
      }
      cx.push(sx * 0.25); cy.push(sy * 0.25); cz.push(sz * 0.25);
      keptTris.push(q * 2, q * 2 + 1);
    }
    if (keptTris.length >= 24 && keptTris.length < nTris * 0.92) {
      return copySubsetGeo(geo, keptTris, { vertToComp, cx, cy, cz }, scaleBoost);
    }
    return geo;
  }

  // Fast path 2: Watertight sphere/cluster sub-components (mass blobs & sakura UV-sphere foliage)
  if (part === 'mass' || part === 'leaves') {
    const parent = new Int32Array(nVerts);
    for (let i = 0; i < nVerts; i++) parent[i] = i;
    const find = (x) => {
      while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
      return x;
    };
    const unite = (a, b) => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };
    // Merge vertices sharing quantized 3D position for non-indexed flat-shaded spheres (e.g. neem/mass)
    const sequential = nVerts === idx.length && idx[0] === 0 && idx[1] === 1 && idx[2] === 2 && idx[3] === 3;
    if (sequential) {
      const seen = new Map();
      for (let i = 0; i < nVerts; i++) {
        const key = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
        const prev = seen.get(key);
        if (prev !== undefined) unite(prev, i);
        else seen.set(key, i);
      }
    }
    for (let t = 0; t < nTris; t++) {
      const o = t * 3;
      unite(idx[o], idx[o + 1]);
      unite(idx[o + 1], idx[o + 2]);
    }
    const rootToComp = new Map();
    const vertToComp = new Int32Array(nVerts);
    const sx = [], sy = [], sz = [], cnt = [];
    for (let i = 0; i < nVerts; i++) {
      const r = find(i);
      let ci = rootToComp.get(r);
      if (ci === undefined) {
        ci = sx.length;
        rootToComp.set(r, ci);
        sx.push(0); sy.push(0); sz.push(0); cnt.push(0);
      }
      vertToComp[i] = ci;
      sx[ci] += pos.getX(i); sy[ci] += pos.getY(i); sz[ci] += pos.getZ(i); cnt[ci]++;
    }
    const nComp = sx.length;
    if (nComp >= 8) {
      const keepComp = new Uint8Array(nComp);
      for (let c = 0; c < nComp; c++) {
        if (hash01(c * 7 + 3) <= keepRatio) keepComp[c] = 1;
        const inv = 1 / Math.max(1, cnt[c]);
        sx[c] *= inv; sy[c] *= inv; sz[c] *= inv;
      }
      const keptTris = [];
      for (let t = 0; t < nTris; t++) {
        if (keepComp[vertToComp[idx[t * 3]]]) keptTris.push(t);
      }
      if (keptTris.length >= 60 && keptTris.length < nTris * 0.90) {
        return copySubsetGeo(geo, keptTris, { vertToComp, cx: sx, cy: sy, cz: sz }, scaleBoost);
      }
    }
  }
  return geo;
}

export function buildForest(viewer, spec, sampler, extraPlants = []) {
  const rnd = mulberry32(spec.seed ^ 0x2f6a91);
  const group = new THREE.Group();
  group.name = 'lake-city-forest';
  const geometries = [];
  const density = Math.min(1.15, Math.max(0.32, viewer.q?.veg ?? 1.0));
  const items = []; // { species, x, y, z, scale, rot }

  const villaRects = spec.villas.map((v) => {
    const r = Math.hypot(v.size[0], v.size[1]) * 0.5 + 2.2;
    return [v.center[0], v.center[1], r];
  });
  const pathCheck = spec.paths.filter((p) => p.tier <= 3).map((p) => ({
    pts: p.points, bb: polyBounds(p.points), hw: p.width * 0.5 + 1.45,
  }));
  const hk = spec.districts.hokkaidoHill;
  const rg = spec.districts.readingGlade;
  const hero = spec.heroPlot;
  const tramPts = spec.districts.sakuraTram.trackPoints;
  const tramBB = polyBounds(tramPts);

  const canPlace = (x, y, { allowHokkaido = false, allowHero = false, padPath = 0 } = {}) => {
    if (!allowHero && x > hero[0] - 1.5 && x < hero[2] + 1.5 && y > hero[1] - 1.5 && y < hero[3] + 1.5) return false;
    if (sampler.isWater(x, y, 1.35)) return false;
    for (const [vx, vy, vr] of villaRects) if ((x - vx) ** 2 + (y - vy) ** 2 < vr * vr) return false;
    for (const pz of spec.piazzas) if ((x - pz.center[0]) ** 2 + (y - pz.center[1]) ** 2 < (pz.radius + 1.8) ** 2) return false;
    for (const lm of spec.landmarks) if ((x - lm.pos[0]) ** 2 + (y - lm.pos[1]) ** 2 < 8.5 ** 2) return false;
    if (!allowHokkaido && x > hk.x0 - 2 && x < hk.x1 + 2 && y > hk.y0 - 2 && y < hk.y1 + 2) return false;
    if ((x - rg.center[0]) ** 2 + (y - rg.center[1]) ** 2 < (rg.radius - 1.2) ** 2) return false;
    // Protect Terrazza Infinito, Scalinata Azzurra, Borgo Pietra, Limonaia & Swiss Garden center
    if (x > -46 && x < -26 && y > 6 && y < 22) return false;
    if (x > 39 && x < 49 && y > -14 && y < 38) return false;
    if (x > -2 && x < 13 && y > 52 && y < 63) return false;
    if (x > -76 && x < -48 && y > -12 && y < 18) return false;
    // Protect Surya Mahal (Leela Palace Udaipur Court), chevron pool & Raja Bhoj Raj Ghat
    if (x > 134 && x < 198 && y > -14 && y < 50) return false;
    // Protect South Bhojtal Dakshin Ghat & Lugano tulip monument / promenade
    if (x > -14 && x < 20 && y > -134 && y < -118) return false;
    if (x > -136 && x < -96 && y > -26 && y < -10) return false;
    // Protect Interlaken Koi & Toro lantern foreground viewing sightline
    if (x > 42 && x < 64 && y > 88 && y < 110) return false;
    // Protect v3 landmarks: Ponte dei Fiori / Wisteria Villa / Café Quay, East Aare townhouses,
    // Höhematte fountain, Santorini Scala Blu, Lake Como sycamore & petunia hedge sightlines,
    // and the Nordic Aurora Forest Path northern sky slot!
    if (x > -150 && x < -120 && y > -108 && y < -44) return false;
    if (x > 138 && x < 186 && y > -54 && y < -14) return false;
    if (x > -2 && x < 28 && y > -162 && y < -136) return false;
    if (x > 128 && x < 176 && y > -150 && y < -112) return false;
    if (x > -132 && x < -102 && y > -210 && y < -174) return false;
    if (x > 56 && x < 92 && y > -210 && y < -174) return false;
    if (x > 3.0 && x < 14.2 && y > 78 && y < 142) return false;
    // Protect Bernese Oberland chalets & covered bridge approaches along Fiume Aare
    for (const ch of spec.heritage?.aareSwiss?.chalets || []) {
      if ((x - ch.pos[0]) ** 2 + (y - ch.pos[1]) ** 2 < 10.5 ** 2) return false;
    }
    if (spec.heritage?.aareSwiss?.coveredBridge) {
      const cb = spec.heritage.aareSwiss.coveredBridge.pos;
      if ((x - cb[0]) ** 2 + (y - cb[1]) ** 2 < 15 ** 2) return false;
    }
    if (spec.heritage?.aareSwiss?.eastStoneBridge) {
      const eb = spec.heritage.aareSwiss.eastStoneBridge.pos;
      if ((x - eb[0]) ** 2 + (y - eb[1]) ** 2 < 15 ** 2) return false;
    }
    // Keep Kawaguchiko mirror-peak sightline clear from Sakura Pier (36,-24) -> (16,-210)!
    if (y < -25 && y > -195) {
      const sx = 36 + (-20) * ((-24 - y) / 186);
      if (Math.abs(x - sx) < 12) return false;
    }
    if (distToPolyline(x, y, tramPts, tramBB, 4.5) < 3.6) return false;
    for (const p of pathCheck) {
      if (distToPolyline(x, y, p.pts, p.bb, p.hw + padPath + 2) < p.hw + padPath) return false;
    }
    return true;
  };

  const add = (species, x, y, scale, zOverride = null, rot = null) => {
    items.push({
      species, x, y,
      z: zOverride !== null ? zOverride : sampler.landHeight(x, y) - 0.04,
      scale,
      rot: rot !== null ? rot : rnd() * Math.PI * 2,
    });
  };

  // ---- 1. Required Curated Plants from Paths, Villas & Districts (Cloud Olive, Cycads, Palms!) ----
  for (const ep of extraPlants) {
    if (!ep?.species) continue;
    add(ep.species, ep.x, ep.y, ep.scale ?? 1.0, ep.z ?? null);
  }

  // ---- 2. Kawaguchiko Sakura Framing Trees (Overhanging Sakura Pier & Pagoda & East Shore!) ----
  const sakuraHero = [
    [31.8, -22.8, 1.08], [40.2, -22.6, 1.12], [29.0, -23.5, 0.90],
    [41.5, -24.0, 0.96], [2.5, -22.6, 0.85], [-10.5, -22.8, 0.92],
    // Framing the NE Tiered Timber-and-Ivory Pagoda & Spring Pond waterfall!
    [72.5, 108.5, 1.15], [82.0, 104.5, 1.18], [71.0, 96.5, 0.98],
    [45.0, 106.5, 1.08], [64.5, 112.0, 1.05],
    // Isola dei Fiori gentle cherry accents
    [-1.5, -67.0, 0.86], [22.0, -68.5, 0.88],
    // Flanking Hokkaido flower staircase entry
    [-109.5, 72.5, 1.02], [-98.5, 72.5, 1.04],
  ];
  for (const [x, y, sc] of sakuraHero) add('sakura_blossom', x, y, sc);

  // ---- 3. Outer-Rim Sakura Blossom Tunnel Along the Entire Scenic Tramway! ----
  for (const s of samplePolyline(tramPts, 13.0 / Math.sqrt(density))) {
    // Leave clear view right at station shelter opening south side near x=-18
    for (const side of [-1, 1]) {
      if (side < 0 && Math.abs(s.x + 18) < 11) continue;
      const sx = s.x + s.nx * side * (4.4 + rnd() * 1.4);
      const sy = s.y + s.ny * side * (4.4 + rnd() * 1.4);
      add('sakura_blossom', sx, sy, 0.96 + rnd() * 0.34);
    }
  }

  // ---- 4. Isole Cipressi, Punta Bellagio, West Mirror Pond & Campanile Italian Cypress Spires! ----
  const cypressCoords = [
    // Isola Cipresso Nord (Video 1 00:21 soaring cypress island spit!)
    [60.0, -67.0, 1.25], [63.5, -65.2, 1.42], [68.2, -68.0, 1.18],
    [73.4, -67.5, 1.36], [76.5, -69.5, 1.05], [66.0, -71.0, 0.94],
    // Isola Cipresso Sud
    [93.0, -76.5, 1.28], [97.5, -77.5, 1.45], [103.5, -79.0, 1.18], [107.0, -77.5, 0.92],
    // Punta Bellagio peninsula framing Grand Conservatory
    [-83.5, -36.0, 1.12], [-84.5, -52.0, 1.22], [-79.0, -62.5, 1.08],
    [-64.0, -62.5, 1.14], [-60.5, -35.0, 1.06],
    // West Mirror Reflection Pond formal cypress sentinel ring!
    [-112.5, 22.0, 1.15], [-112.5, 31.0, 1.22], [-104.0, 38.0, 1.18],
    [-88.0, 38.0, 1.15], [-79.8, 30.0, 1.08], [-79.8, 21.0, 1.10],
    // Campanile & South Shore landmark framing
    [-48.5, -142.0, 1.28], [-35.5, -142.0, 1.24], [-52.0, -148.0, 1.12],
    [-86.0, -142.0, 1.15], [68.0, -138.0, 1.18], [102.0, -138.0, 1.10],
    // Isola dei Fiori sentinels
    [2.5, -77.5, 1.02], [17.5, -77.5, 1.05],
  ];
  for (const [x, y, sc] of cypressCoords) add('italian_cypress', x, y, sc);

  // ---- 5. Graceful Weeping Willows Draping Over Lago Sereno Islands, Lagoons & Ponds! ----
  const willowCoords = [
    [-4.5, -73.0, 0.95], [24.0, -73.5, 0.92], // Isola dei Fiori
    [-34.0, -154.0, 1.08], [-2.0, -154.0, 1.05], [-33.0, -169.0, 1.12], // South Cove Lagoon (clear of Surya Channel!)
    [62.5, 33.5, 0.88], [91.5, 34.0, 0.92], // East Lily Pond
    [42.5, 99.0, 0.98], [52.0, 111.5, 0.92], // NE Forest Spring Pond
    [35.2, 8.5, 0.65], // Gentle small willow overhanging Hero-East pocket pond!
    [131.0, 14.5, 0.72], // Far-east pocket pond
  ];
  for (const [x, y, sc] of willowCoords) add('weeping_willow', x, y, sc);

  // ---- 6. Viale Verde Overarching Neem Tree-Tunnel Boulevard (User's Real Colony Lane Tribute!) ----
  const viale = spec.paths.find((p) => p.id === 'viale-verde');
  if (viale) {
    let vi = 0;
    for (const s of samplePolyline(viale.points, 8.8)) {
      vi++;
      for (const side of [-1, 1]) {
        const tx = s.x + s.nx * side * 3.15;
        const ty = s.y + s.ny * side * 3.15;
        if (sampler.isWater(tx, ty, 0.8)) continue;
        if (tx > hero[0] && tx < hero[2] && ty < hero[3] + 1.0) continue;
        add(vi % 3 === 0 ? 'tree_shade' : 'neem', tx, ty, 0.92 + rnd() * 0.24);
        if (vi % 2 === 0) {
          add('variegated_bush', s.x + s.nx * side * 2.55, s.y + s.ny * side * 2.55, 0.72 + rnd() * 0.30);
        }
      }
    }
  }

  // ---- 7. Arashiyama Sentiero di Bambu — Towering Emerald Bamboo Cathedral! ----
  const bamPath = spec.paths.find((p) => p.id === 'bamboo-grove-walk');
  if (bamPath) {
    const bStep = 2.25 / Math.sqrt(density);
    for (const s of samplePolyline(bamPath.points, bStep)) {
      for (const side of [-1, 1]) {
        // Dense inner row hugging walkway + layered deep grove backing!
        for (let layer = 0; layer < 2; layer++) {
          const dist = 2.05 + layer * 1.65 + rnd() * 0.85;
          const bx = s.x + s.nx * side * dist + (rnd() - 0.5) * 0.55;
          const by = s.y + s.ny * side * dist + (rnd() - 0.5) * 0.55;
          if (sampler.isWater(bx, by, 0.5)) continue;
          add('bamboo_stalk', bx, by, 0.92 + rnd() * 0.36);
        }
      }
    }
  }

  // ---- 8. Bosco Smeraldo 3-Tier Enchanted Emerald Forest Sanctuary + Side/South Framing! ----
  const pickForestSpecies = () => {
    const r = rnd();
    if (r < 0.30) return 'neem';
    if (r < 0.54) return 'tree_shade';
    if (r < 0.68) return 'araucaria';
    if (r < 0.80) return 'mango';
    if (r < 0.91) return 'italian_cypress';
    return 'sakura_blossom';
  };
  // Dense north forest canopy (strictly inside inner valley terrain bounds!)
  const northCount = Math.round(160 * density);
  for (let i = 0; i < northCount * 2 && items.length < 980; i++) {
    const x = -172 + rnd() * 344;
    const y = 78 + rnd() * 90;
    if (canPlace(x, y)) {
      const sp = pickForestSpecies();
      add(sp, x, y, (sp === 'araucaria' ? 1.18 : 0.92) + rnd() * 0.54);
      if (rnd() < 0.35) {
        add(rnd() < 0.5 ? 'variegated_bush' : 'shrub_flowering', x + (rnd() - 0.5) * 3.5, y + (rnd() - 0.5) * 3.5, 0.88 + rnd() * 0.45);
      }
    }
  }
  // West, East & South lush parkland wrap (strictly grounded on dry banks!)
  const wrapCount = Math.round(120 * density);
  for (let i = 0; i < wrapCount; i++) {
    const zone = i % 3;
    let x, y;
    if (zone === 0) { x = -176 + rnd() * 32; y = -168 + rnd() * 246; }
    else if (zone === 1) { x = 148 + rnd() * 28; y = -168 + rnd() * 246; }
    else { x = -156 + rnd() * 312; y = -182 + rnd() * 24; }
    if (canPlace(x, y)) {
      add(pickForestSpecies(), x, y, 0.98 + rnd() * 0.56);
    }
  }
  // Extended Swiss Alpine spruce/cypress/pine forest climbing outer foothills & hugging twin lakes!
  const alpineCount = Math.round(165 * density);
  for (let i = 0; i < alpineCount; i++) {
    const band = i % 4;
    let x, y;
    if (band === 0) { x = -355 + rnd() * 710; y = 142 + rnd() * 98; }        // High north alpine forest slope
    else if (band === 1) { x = -362 + rnd() * 175; y = -270 + rnd() * 410; } // West Lago Thun & Aare flanks
    else if (band === 2) { x = 185 + rnd() * 178; y = -265 + rnd() * 405; }  // East Lago Brienz / Bhojtal flanks
    else { x = -280 + rnd() * 560; y = -335 + rnd() * 145; }                 // Far south Surya Sarovar shores
    if (sampler.isWater(x, y, 3.2)) continue;
    if (!canPlace(x, y)) continue;
    const r = rnd();
    const sp = r < 0.36 ? 'araucaria' : r < 0.78 ? 'italian_cypress' : r < 0.90 ? 'tree_shade' : 'neem';
    add(sp, x, y, (sp === 'araucaria' ? 1.50 : 1.24) + rnd() * 0.65);
  }
  // Open-meadow monsoon-lush garden clusters woven softly between zero-boundary villas & pocket ponds!
  const gardenCount = Math.round(80 * density);
  for (let i = 0; i < gardenCount; i++) {
    const x = -142 + rnd() * 284;
    const y = -12 + rnd() * 82;
    if (!canPlace(x, y, { padPath: 1.0 })) continue;
    const r = rnd();
    const sp = r < 0.28 ? 'variegated_bush'
      : r < 0.50 ? 'shrub_flowering'
      : r < 0.66 ? 'grass_ornamental'
      : r < 0.78 ? 'areca'
      : r < 0.88 ? 'araucaria'
      : 'sakura_blossom';
    add(sp, x, y, sp === 'araucaria' || sp === 'sakura_blossom' ? 0.76 + rnd() * 0.25 : 0.84 + rnd() * 0.48);
  }
  // Gentle 3D flower clumps dotting Hokkaido Collina dei Fiori slopes for rich foreground parallax!
  const hkCount = Math.round(45 * density);
  for (let i = 0; i < hkCount; i++) {
    const x = hk.x0 + 4 + rnd() * (hk.x1 - hk.x0 - 8);
    const y = hk.y0 + 3 + rnd() * (hk.y1 - hk.y0 - 6);
    if (Math.abs(x - hk.stairX) < 3.0) continue;
    add('flower_clump', x, y, 1.35 + rnd() * 0.65);
  }

  // ---- 9. Group by Species & Build GPU InstancedMesh Batches (Sharing Vegetation Wind Shaders!) ----
  const veg = viewer.vegetation;
  if (veg && veg.materials) {
    const bySpecies = new Map();
    for (const it of items) {
      if (!bySpecies.has(it.species)) bySpecies.set(it.species, []);
      bySpecies.get(it.species).push(it);
    }
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const keepLeafRatio = {
      neem: 0.30,
      mango: 0.28,
      araucaria: 0.30,
      tree_shade: 0.46,
      sakura_blossom: 0.42,
    };
    const shadowWoodSet = new Set([
      'italian_cypress', 'weeping_willow', 'palm_canary', 'olive_cloud',
      'sakura_blossom', 'tree_shade', 'bamboo_stalk',
    ]);
    for (const [species, list] of bySpecies) {
      if (!list.length) continue;
      // Single instanced variant per species (every instance has unique rotation & height scale) cuts draw calls in half!
      const specObj = buildSpecies(species, 2026 + species.length * 37, {});
      for (const [part, rawGeo] of Object.entries(specObj.parts)) {
        if (!rawGeo) continue;
        const mat = veg.partMaterial(part, specObj);
        if (!mat) continue;
        let geo = rawGeo;
        if (part === 'leaves') {
          const kr = keepLeafRatio[species] ?? 0.55;
          geo = thinPlantGeo(rawGeo, part, kr, species === 'sakura_blossom' ? 1.02 : 1.44);
        } else if (part === 'flowers') {
          geo = thinPlantGeo(rawGeo, part, species === 'sakura_blossom' ? 0.34 : 0.48, 1.44);
        } else if (part === 'mass') {
          geo = thinPlantGeo(rawGeo, part, 0.56, 0.94);
        }
        geometries.push(geo);
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((t, i) => {
          q4.setFromAxisAngle(up, t.rot);
          const sy = t.scale * (0.93 + ((i * 73) % 17) * 0.008);
          m4.compose(s2t(t.x, t.y, t.z - 0.14), q4, new THREE.Vector3(t.scale, sy, t.scale));
          inst.setMatrixAt(i, m4);
        });
        inst.instanceMatrix.needsUpdate = true;
        // Cast crisp ground shadows from solid canopy masses & primary trunks — NEVER millions of micro-leaf cards!
        inst.castShadow = part === 'mass'
          || (part === 'wood' && shadowWoodSet.has(species))
          || (species === 'italian_cypress' && part === 'leaves');
        inst.receiveShadow = part !== 'flowers' && species !== 'flower_clump' && species !== 'grass_ornamental';
        // Skip redundant micro-leaf alpha cards in the lake planar-reflection pass (mass + wood + sakura + cypress + willow stay!)
        if ((part === 'leaves' && species !== 'italian_cypress' && species !== 'weeping_willow' && species !== 'sakura_blossom' && species !== 'palm_canary' && species !== 'araucaria')
            || (part === 'flowers' && species !== 'sakura_blossom')
            || species === 'flower_clump' || species === 'grass_ornamental'
            || species === 'variegated_bush' || species === 'shrub_flowering') {
          inst.userData.skipPlanarRefl = true;
        }
        inst.computeBoundingSphere();
        inst.name = `vlc-veg-${species}-${part}-0`;
        group.add(inst);
      }
    }
  }

  return {
    group,
    count: items.length,
    dispose() {
      geometries.forEach((g) => g.dispose());
    },
  };
}
