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
import { mergeStaticPlantChunks, patchFoliage } from '../vegetation.js';
import { mulberry32 } from '../util.js';
import { distToPolyline, polyBounds, s2t, samplePolyline } from './geo.js';
import { buildDreamSpecies, compactDreamGeometry, hasDreamSpecies } from '../dream-city/veg-species.js';   // >>> dream-veg <<<

// Crisp neutral-white 5-lobed Japanese Maple (Momiji) palmate leaf spray atlas (256x256)
// so vertexColors paint luminous Kyoto crimson, scarlet, burnt-orange & golden-amber foliage!
function makeAutumnMapleTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);
  const drawMapleLeaf = (cx, cy, r, rot, tone) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = tone;
    ctx.beginPath();
    const lobes = [-1.42, -0.72, 0, 0.72, 1.42];
    const lens = [0.64, 0.88, 1.04, 0.88, 0.64];
    ctx.moveTo(0, r * 0.24);
    for (let i = 0; i < lobes.length; i++) {
      const a = lobes[i] - Math.PI * 0.5;
      const lr = r * lens[i];
      const aL = a - 0.23, aR = a + 0.23;
      ctx.lineTo(Math.cos(aL) * lr * 0.42, Math.sin(aL) * lr * 0.42);
      ctx.lineTo(Math.cos(a) * lr, Math.sin(a) * lr);
      ctx.lineTo(Math.cos(aR) * lr * 0.42, Math.sin(aR) * lr * 0.42);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  const rnd = mulberry32(904411);
  // 14 overlapping palmate maple leaves arranged in a natural airy spray silhouette
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996 + (rnd() - 0.5) * 0.35;
    const rad = Math.sqrt((i + 0.4) / 14) * 78;
    const lx = 128 + Math.cos(a) * rad;
    const ly = 128 + Math.sin(a) * rad;
    const shade = 216 + Math.floor(rnd() * 38);
    drawMapleLeaf(lx, ly, 36 + rnd() * 20, a + (rnd() - 0.5) * 1.4, `rgb(${shade},${shade},${shade})`);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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

// ---- Far-forest detail levels ------------------------------------------------------------------------------------
// The forest rings the city 50-300 m from anywhere walkable, yet every tree drew its full-detail geometry: about
// 2.6 M triangles a frame at the Promenade, the largest single GPU cost there. Each heavy species/part chunk now also
// carries two reduced copies of its geometry, and instances move between the three meshes by camera distance, with
// hysteresis so a tree never flickers at a boundary. Up close nothing changes: level 0 is the original geometry.
const LOD_DIST = [55, 120];     // m: level 1 beyond 55 m, level 2 beyond 120 m
const LOD_HYST = 4;             // m either side of each boundary
const LOD_MIN_TRIS = 30000;     // chunk triangles; lighter chunks stay single-level, which bounds the extra draws
const LOD_MOVE_SQ = 1.5 * 1.5;  // re-evaluate after the camera has moved 1.5 m
const LOD_SNAP_SQ = 30 * 30;    // a jump this large (preset, spot change) goes straight to the right levels
// [keep ratio, size boost] per level. Kept cards and canopy blobs grow about their own centres so the reduced crowns
// keep most of their coverage; wood keeps whole branches, largest first (trunk and main limbs).
const LOD_RECIPES = {
  leaves: [[0.5, 1.34], [0.3, 1.66]],
  flowers: [[0.5, 1.34], [0.3, 1.66]],
  mass: [[0.66, 1.15], [0.45, 1.3]],
  wood: [[0.55], [0.32]],
};

function thinWoodGeo(geo, keepFrac) {
  if (!geo?.index) return geo;
  const idx = geo.index.array;
  const pos = geo.attributes.position;
  const nTris = (idx.length / 3) | 0;
  const nVerts = pos.count;
  const parent = new Int32Array(nVerts);
  for (let i = 0; i < nVerts; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
    return x;
  };
  for (let t = 0; t < nTris; t++) {
    const a = find(idx[t * 3]);
    for (let k = 1; k < 3; k++) { const b = find(idx[t * 3 + k]); if (b !== a) parent[b] = a; }
  }
  const comp = new Int32Array(nVerts);
  const roots = new Map();
  for (let i = 0; i < nVerts; i++) {
    const r = find(i);
    let c = roots.get(r);
    if (c === undefined) { c = roots.size; roots.set(r, c); }
    comp[i] = c;
  }
  const nComp = roots.size;
  if (nComp < 4) return geo;
  const lo = new Float32Array(nComp * 3).fill(Infinity);
  const hi = new Float32Array(nComp * 3).fill(-Infinity);
  for (let i = 0; i < nVerts; i++) {
    const c = comp[i] * 3;
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x;
    if (y < lo[c + 1]) lo[c + 1] = y; if (y > hi[c + 1]) hi[c + 1] = y;
    if (z < lo[c + 2]) lo[c + 2] = z; if (z > hi[c + 2]) hi[c + 2] = z;
  }
  const tris = new Int32Array(nComp);
  for (let t = 0; t < nTris; t++) tris[comp[idx[t * 3]]]++;
  const size = (c) => Math.hypot(hi[c * 3] - lo[c * 3], hi[c * 3 + 1] - lo[c * 3 + 1], hi[c * 3 + 2] - lo[c * 3 + 2]);
  const order = Array.from({ length: nComp }, (_, c) => c).sort((a, b) => size(b) - size(a));
  const keep = new Uint8Array(nComp);
  let kept = 0;
  for (const c of order) {
    if (kept >= keepFrac * nTris) break;
    keep[c] = 1;
    kept += tris[c];
  }
  const keptTris = [];
  for (let t = 0; t < nTris; t++) if (keep[comp[idx[t * 3]]]) keptTris.push(t);
  if (keptTris.length >= nTris * 0.92) return geo;
  return copySubsetGeo(geo, keptTris);
}

// A reduced copy of a chunk's geometry for detail level 1 or 2, or null when the part cannot be reduced.
function lodGeometry(geo, part, level) {
  const recipe = LOD_RECIPES[part]?.[level - 1];
  if (!recipe || !geo?.index) return null;
  const src = geo.clone();
  const out = part === 'wood' ? thinWoodGeo(src, recipe[0]) : thinPlantGeo(src, part, recipe[0], recipe[1]);
  if (out === src) { src.dispose(); return null; }
  return out;
}

// One instanced chunk at up to three detail levels: meshes[0] is the original mesh, meshes[1..2] the reduced ones
// (null where the part could not be reduced; their instances then stay one level nearer).
class ForestLodChunk {
  constructor(meshes, mats) {
    this.meshes = meshes;
    this.mats = mats;                    // instance matrices in build order, 16 floats each
    this.n = mats.length / 16;
    this.level = new Uint8Array(this.n); // every instance starts in the original mesh
    this.pos = null;                     // world positions, filled on the first update
  }

  _slot(level) {
    let s = level;
    while (s > 0 && !this.meshes[s]) s--;
    return s;
  }

  _positions() {
    const m = this.meshes[0];
    m.updateWorldMatrix(true, false);
    const e = m.matrixWorld.elements;
    const mt = this.mats;
    const p = new Float32Array(this.n * 3);
    for (let i = 0; i < this.n; i++) {
      const x = mt[i * 16 + 12], y = mt[i * 16 + 13], z = mt[i * 16 + 14];
      p[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      p[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      p[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    return p;
  }

  update(cx, cy, cz, snap) {
    if (!this.pos) this.pos = this._positions();
    const p = this.pos;
    let dirty = 0;                       // bit s set: mesh s gained or lost instances
    for (let i = 0; i < this.n; i++) {
      const dx = p[i * 3] - cx, dy = p[i * 3 + 1] - cy, dz = p[i * 3 + 2] - cz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const cur = this.level[i];
      let L;
      if (snap) {
        L = 0;
        while (L < 2 && d > LOD_DIST[L]) L++;
      } else {
        L = cur;
        while (L < 2 && d > LOD_DIST[L] + LOD_HYST) L++;
        while (L > 0 && d < LOD_DIST[L - 1] - LOD_HYST) L--;
      }
      if (L === cur) continue;
      this.level[i] = L;
      const a = this._slot(cur), b = this._slot(L);
      if (a !== b) dirty |= (1 << a) | (1 << b);
    }
    if (dirty) this._write(dirty);
    return dirty !== 0;
  }

  _write(dirty) {
    const counts = [0, 0, 0];
    for (let i = 0; i < this.n; i++) {
      const s = this._slot(this.level[i]);
      if (dirty & (1 << s)) this.meshes[s].instanceMatrix.array.set(this.mats.subarray(i * 16, i * 16 + 16), counts[s] * 16);
      counts[s]++;
    }
    for (let s = 0; s < 3; s++) {
      const m = this.meshes[s];
      if (!m || !(dirty & (1 << s))) continue;
      m.count = counts[s];
      m.visible = counts[s] > 0;
      m.instanceMatrix.needsUpdate = true;
      if (counts[s] > 0) m.computeBoundingSphere();
    }
  }

  forceLevel(level) {
    if (!this.pos) this.pos = this._positions();
    this.level.fill(level);
    this._write(0b111);
  }

  countsByLevel(out) {
    for (let s = 0; s < 3; s++) {
      const m = this.meshes[s];
      if (m && m.visible) out[s] += m.count;
    }
  }
}

// A tree's trunk radius near the ground, the top of its bare trunk, and its crown's underside and spread, in the
// species' own units (the instance scale applies), for the cameras (tree-camera.js). Null for plants under 3 m.
// No single trunk at the instance's centre: a clump of culms, a climber's cascade, a multi-stemmed olive.
const NO_TRUNK = new Set(['bamboo_stalk', 'bougainvillea_cascade', 'cloud_olive', 'olive_cloud']);

export function speciesCameraInfo(specObj) {
  if (!(specObj?.height >= 3)) return null;
  const wood = specObj.parts?.wood?.attributes?.position;
  if (!wood) return null;
  // the trunk: its base ring (every trunk is a tube rising from the origin; taken a little in, as it tapers), and
  // how high wood keeps near the axis
  const rs = [];
  const rsFallback = [];
  let axisTop = 0;
  for (let i = 0; i < wood.count; i++) {
    const y = wood.getY(i), r = Math.hypot(wood.getX(i), wood.getZ(i));
    if (r < 0.4) axisTop = Math.max(axisTop, y);
    if (y >= 0.04 && y <= 0.48) rs.push(r);
    if (y < 0.18) rsFallback.push(r);
  }
  const rSrc = rs.length >= 4 ? rs : rsFallback;
  if (rSrc.length < 4) return null;
  rSrc.sort((a, b) => a - b);
  const trunkR = rSrc[rSrc.length >> 1] * 0.85;
  const ys = [], crs = [];
  for (const key of ['leaves', 'flowers', 'mass']) {
    const p = specObj.parts[key]?.attributes?.position;
    if (!p) continue;
    for (let i = 0; i < p.count; i += 3) { ys.push(p.getY(i)); crs.push(Math.hypot(p.getX(i), p.getZ(i))); }
  }
  const trunkTop = Math.max(0.6, Math.min(axisTop, 4));
  if (ys.length < 30) return { trunkR, trunkTop, canopyY: Infinity, canopyR: 0 };
  ys.sort((a, b) => a - b);
  crs.sort((a, b) => a - b);
  const canopyY = ys[Math.floor(ys.length * 0.03)];
  return { trunkR, trunkTop, canopyY, canopyR: crs[Math.floor(crs.length * 0.95)] };
}

export function buildForest(viewer, spec, sampler, extraPlants = []) {
  const rnd = mulberry32(spec.seed ^ 0x2f6a91);
  const group = new THREE.Group();
  group.name = 'lake-city-forest';
  const geometries = [];
  const lodChunks = [];
  const density = Math.min(1.15, Math.max(0.32, viewer.q?.veg ?? 1.0));
  const items = []; // { species, x, y, z, scale, rot }
  const trees = []; // trunks and crowns for the cameras (tree-camera.js), scene coordinates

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
    // Protect Terrazza Infinito, Scalinata Azzurra, Borgo Pietra, Limonaia, Swiss Garden & Open Lakeside Market courts
    if (x > -46 && x < -26 && y > 6 && y < 22) return false;
    if (x > 39 && x < 49 && y > -14 && y < 38) return false;
    if (x > -2 && x < 13 && y > 52 && y < 63) return false;
    if (x > -76 && x < -48 && y > -12 && y < 18) return false;
    if (x > 24.0 && x < 41.8 && y > -16.4 && y < -3.2) return false;
    if (x > -33.0 && x < -22.2 && y > -16.0 && y < -9.0) return false;
    // Protect entire Surya Mahal open-ended Royal Territory (Private Mahal Lake, Internal Jharna, Aqueduct, Courtyard & Palace!)
    if (x > 82 && x < 198 && y > -17 && y < 50) return false;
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

  const TALL_SPECIES = new Set(['alpine_fir', 'snowy_alpine_fir', 'italian_cypress', 'neem', 'tree_shade', 'sakura_blossom', 'silver_birch', 'japanese_maple', 'weeping_willow', 'palm_canary']);
  const rootCollarMinZ = (x, y, r = 0.55) => {
    const z0 = sampler.landHeight(x, y);
    const zN = sampler.landHeight(x, y + r);
    const zS = sampler.landHeight(x, y - r);
    const zE = sampler.landHeight(x + r, y);
    const zW = sampler.landHeight(x - r, y);
    const zMin = Math.min(z0, zN, zS, zE, zW);
    const zMax = Math.max(z0, zN, zS, zE, zW);
    return { z0, zMin, zMax, span: zMax - zMin };
  };
  let rejectedSlopeOrWater = 0;
  // Opt-in keep-clear zones (spec.clearZones; Dream Lake City plots & precincts): scattered forest never lands inside.
  const clearZones = (spec.clearZones || []).map((zn) => ({ ...zn, c: Math.cos(zn.yaw || 0), s: Math.sin(zn.yaw || 0) }));
  const inClearZone = (x, y) => {
    for (const zn of clearZones) {
      const dx = x - zn.cx, dy = y - zn.cy;
      if (Math.abs(dx * zn.c + dy * zn.s) < zn.hx + 0.6 && Math.abs(dy * zn.c - dx * zn.s) < zn.hy + 0.6) return true;
    }
    return false;
  };
  // krishna-world shares the Dream plant builds and plants only what its own plan lists: none of the city's scatter below
  const dreamKin = Boolean(spec.dream?.enabled || spec.krishnaWorld?.enabled);
  let planted = false;
  const add = (species, x, y, scale, zOverride = null, rot = null, { strictGround = true, curated = false, raise = 0 } = {}) => {
    if (planted) return false;
    if (clearZones.length && !curated && inClearZone(x, y)) return false;
    const isTall = TALL_SPECIES.has(species);
    const rc = rootCollarMinZ(x, y, isTall ? 0.58 : 0.35);
    if (strictGround && isTall) {
      // Laws-of-physics enforcement: never float a tall tree over water or a >30-deg embankment cliff!
      const waterMargin = species === 'weeping_willow' ? 1.15 : 1.75;
      if (sampler.isWater(x, y, waterMargin)) { rejectedSlopeOrWater++; return false; }
      if (rc.span > 0.68 && zOverride === null) { rejectedSlopeOrWater++; return false; }
    }
    // Always seat trunk firmly into the LOWEST point of its root collar (-0.14 m; combined with -0.35 m flared buttress -> zero floating!)
    const groundedZ = zOverride !== null ? Math.min(zOverride, rc.zMin - 0.04) : (rc.zMin - 0.14);
    items.push({
      species, x, y,
      z: groundedZ + raise,
      zCollarMin: rc.zMin,
      scale,
      rot: rot !== null ? rot : rnd() * Math.PI * 2,
    });
    return true;
  };

  // ---- 1. Required Curated Plants from Paths, Villas & Districts (Cloud Olive, Cycads, Palms!) ----
  for (const ep of extraPlants) {
    if (!ep?.species) continue;
    add(ep.species, ep.x, ep.y, ep.scale ?? 1.0, ep.z ?? null, (dreamKin ? ep.dreamRot ?? null : null) /* >>> dream-veg: Dream extra plants may fix their yaw <<< */, { strictGround: ep.species !== 'bougainvillea_cascade' && ep.species !== 'ivy_curtain', curated: Boolean(ep.curated), raise: ep.raise || 0 });
  }

  planted = Boolean(spec.krishnaWorld?.enabled);

  // ---- 2. Curated Dry-Land Sakura Blossom Framing (ZERO lake-bank hovering trees!) ----
  const sakuraHero = [
    // Kawaguchiko Sakura Pier — seated cleanly inland on dry flat meadow north of Grand Promenade/bank!
    [31.8, -21.2, 0.96], [40.4, -21.2, 0.98],
    // Framing the NE Tiered Timber-and-Ivory Pagoda & Spring Pond waterfall!
    [72.5, 108.5, 1.06], [82.0, 104.5, 1.08], [45.0, 106.5, 0.98],
    // Flanking Hokkaido flower staircase entry & generous rear colorful blossom park between curated estates!
    [-109.5, 72.5, 0.96], [-98.5, 72.5, 0.98],
    [-116.0, 56.0, 0.98], [-64.0, 58.0, 1.02], [-19.8, 68.5, 0.94],
    [16.5, 62.5, 1.02], [72.5, 58.0, 1.04],
  ];
  const insideAnyVilla = (x, y, pad = 1.6) => {
    for (const v of spec.villas || []) {
      const dx = x - v.center[0], dy = y - v.center[1];
      const yaw = -(v.yaw || 0), c = Math.cos(yaw), s = Math.sin(yaw);
      const lu = dx * c - dy * s, lv = dx * s + dy * c;
      if (Math.abs(lu) < v.size[0] * 0.5 + pad && Math.abs(lv) < v.size[1] * 0.5 + pad) return true;
    }
    return false;
  };
  for (const [x, y, sc] of sakuraHero) {
    if (!insideAnyVilla(x, y)) add('sakura_blossom', x, y, sc);
  }

  // ---- 3. Outer-Rim Sakura Blossom Tunnel Along the Scenic Tramway (spacious 22 m cadence!) ----
  for (const s of samplePolyline(tramPts, 22.0 / Math.sqrt(density))) {
    for (const side of [-1, 1]) {
      if (side < 0 && Math.abs(s.x + 18) < 14) continue;
      const sx = s.x + s.nx * side * (4.8 + rnd() * 1.2);
      const sy = s.y + s.ny * side * (4.8 + rnd() * 1.2);
      add('sakura_blossom', sx, sy, 0.90 + rnd() * 0.24);
    }
  }

  // ---- 4. Curated Lakeside Evergreen Accents (ZERO cluttered center-lake tall trees!) ----
  const cypressCoords = [
    // Isola Cipresso Nord & Sud — restrained sculptural centerpiece spires seated cleanly on island crests!
    [68.0, -68.0, 0.92], [100.0, -78.0, 0.88],
    // West Mirror Reflection Pond — airy 2-tree reflection frame
    [-112.5, 24.5, 0.86], [-80.5, 29.0, 0.84],
    // Campanile & South Shore landmark framing (balanced proportions)
    [-48.5, -142.0, 0.96], [-35.5, -142.0, 0.94],
  ];
  for (const [x, y, sc] of cypressCoords) add('italian_cypress', x, y, sc);

  // Curated compact low shrubs & ornamentals for Punta Bellagio & Isola dei Fiori (preserving open Raj Niwas & central lake vistas!)
  for (const [sp, x, y, sc] of [
    ['silver_birch',    -82.0, -37.0, 0.74],
    ['silver_birch',   -112.0,  31.5, 0.76],
    ['variegated_bush',   3.2, -74.5, 0.76],
    ['variegated_bush',  16.8, -74.5, 0.76],
    ['shrub_flowering', -62.5, -48.5, 0.80],
    ['shrub_flowering', -72.0, -34.0, 0.78],
  ]) add(sp, x, y, sc);

  // ---- 5. Graceful Weeping Willows Draping Over Lagoons & Ponds (firmly seated on dry shore!) ----
  const willowCoords = [
    [-33.5, -154.0, 0.92], [-2.5, -154.0, 0.90], // South Cove Lagoon
    [62.2, 33.8, 0.80], [91.8, 34.0, 0.82],      // East Lily Pond
    [42.2, 99.0, 0.88],                          // NE Forest Spring Pond
    [35.8, 8.2, 0.62],                           // Gentle small willow near Hero-East pocket pond
    [114.8, 31.2, 0.68],                         // East Grove pocket pond NW bank
  ];
  for (const [x, y, sc] of willowCoords) add('weeping_willow', x, y, sc);

  // ---- 5b. Kyoto Momiji Japanese Autumn Fall Road (Crimson & Gold Maple Tunnel between Pebble Cove & Surya Mahal!) ----
  const autumnPath = spec.paths.find((p) => p.autumnRoad || p.id === 'east-loop-connector');
  if (autumnPath) {
    let ai = 0;
    for (const s of samplePolyline(autumnPath.points, 9.8)) {
      if (s.y > 46.5) continue;
      ai++;
      for (const side of [-1, 1]) {
        const tx = s.x + s.nx * side * (3.25 + (ai % 2) * 0.35);
        const ty = s.y + s.ny * side * (3.25 + (ai % 2) * 0.35);
        if (sampler.isWater(tx, ty, 1.5)) continue;
        if (tx > 120.0 && tx < 191.5 && ty > -12.5 && ty < 46.2) continue;
        if (Math.hypot(tx - 147.0, ty + 24.2) < 13.8) continue;
        add('japanese_maple', tx, ty, 0.86 + rnd() * 0.20);
      }
    }
    for (const [mx, my, msc] of [
      [130.5, -18.5, 0.92], [141.0, -10.6, 0.90], [145.5, -4.5, 0.96],
      [131.5, 2.5, 0.92], [128.0, 24.0, 0.96], [128.5, 39.5, 0.92],
    ]) {
      add('japanese_maple', mx, my, msc);
    }
  }

  // ---- 6. Viale Verde Sunlit Boulevard (airy 18 m spacing with graceful silver birches, sakura & autumn maples!) ----
  const viale = spec.paths.find((p) => p.id === 'viale-verde');
  if (viale) {
    let vi = 0;
    for (const s of samplePolyline(viale.points, 18.0)) {
      vi++;
      for (const side of [-1, 1]) {
        const tx = s.x + s.nx * side * 3.65;
        const ty = s.y + s.ny * side * 3.65;
        if (sampler.isWater(tx, ty, 1.8)) continue;
        if (tx > hero[0] - 1.5 && tx < hero[2] + 1.5 && ty < hero[3] + 1.5) continue;
        const sp = vi % 3 === 0 ? 'sakura_blossom' : vi % 2 === 0 ? 'silver_birch' : 'japanese_maple';
        add(sp, tx, ty, 0.80 + rnd() * 0.14);
        if (vi % 2 === 0) {
          add('variegated_bush', s.x + s.nx * side * 2.65, s.y + s.ny * side * 2.65, 0.68 + rnd() * 0.20);
        }
      }
    }
  }

  // ---- 7. Arashiyama Sentiero di Bambu — Curated Emerald Bamboo Corridor! ----
  const bamPath = spec.paths.find((p) => p.id === 'bamboo-grove-walk');
  if (bamPath) {
    const bStep = 3.4 / Math.sqrt(density);
    for (const s of samplePolyline(bamPath.points, bStep)) {
      for (const side of [-1, 1]) {
        const dist = 2.25 + rnd() * 0.95;
        const bx = s.x + s.nx * side * dist + (rnd() - 0.5) * 0.45;
        const by = s.y + s.ny * side * dist + (rnd() - 0.5) * 0.45;
        if (sampler.isWater(bx, by, 1.0)) continue;
        add('bamboo_stalk', bx, by, 0.90 + rnd() * 0.30, null, null, { strictGround: false });
      }
    }
  }

  // ---- 8. Ecologically Zoned Alpine Silver Fir & Nordic Birch Foothills (Quality over Quantity: ~60% fewer trees!) ----
  const pickForestSpecies = () => {
    const r = rnd();
    if (r < 0.46) return 'alpine_fir';
    if (r < 0.74) return 'silver_birch';
    if (r < 0.88) return 'sakura_blossom';
    return 'japanese_maple';
  };
  // North sanctuary hillside (spacious natural grove, zero overcrowded trunks!)
  const northCount = Math.round(42 * density);
  for (let i = 0; i < northCount * 2 && items.length < 240; i++) {
    const x = -170 + rnd() * 340;
    const y = 80 + rnd() * 88;
    if (canPlace(x, y)) {
      const sp = pickForestSpecies();
      add(sp, x, y, (sp === 'alpine_fir' ? 0.94 : 0.82) + rnd() * 0.30);
    }
  }
  // West, East & South outer parkland frame (restrained perimeter framing only!)
  const wrapCount = Math.round(30 * density);
  for (let i = 0; i < wrapCount; i++) {
    const zone = i % 3;
    let x, y;
    if (zone === 0) { x = -176 + rnd() * 28; y = -165 + rnd() * 240; }
    else if (zone === 1) { x = 152 + rnd() * 26; y = -165 + rnd() * 240; }
    else { x = -150 + rnd() * 300; y = -182 + rnd() * 22; }
    if (canPlace(x, y)) {
      const sp = pickForestSpecies();
      add(sp, x, y, (sp === 'alpine_fir' ? 0.92 : 0.82) + rnd() * 0.30);
    }
  }
  // Curated outer-valley headland & riverside woodland groves framing organic coves of Lago Thun, Surya Sarovar,
  // Lago Brienz & meandering Aare bends (replaces isolated random pin-dots with natural picturesque stands!)
  const outerGroves = [
    [-212, -162, 18, 7, 'alpine_fir'],    // SW Lago Thun / Surya Sarovar peninsula headland
    [-168, -196, 16, 6, 'silver_birch'],  // West Surya Sarovar birch cove
    [ -68, -204, 15, 6, 'alpine_fir'],    // South-central Surya Sarovar moraine knoll
    [  48, -206, 16, 6, 'silver_birch'],  // South-east Surya Sarovar lakeside glade
    [ 152, -172, 18, 7, 'alpine_fir'],    // SE Brienz / Sarovar headland grove
    [ 194,  -88, 17, 6, 'silver_birch'],  // East Brienz lakeside promontory
    [ 196,   38, 18, 7, 'alpine_fir'],    // NE Brienz alpine stand
    [-186,   44, 18, 7, 'alpine_fir'],    // NW Lago Thun headland grove
  ];
  for (const [gcx, gcy, grad, gcnt, primarySp] of outerGroves) {
    let placed = 0;
    const target = Math.max(3, Math.round(gcnt * density));
    for (let tries = 0; tries < target * 6 && placed < target; tries++) {
      const a = rnd() * Math.PI * 2;
      const dist = Math.sqrt(rnd()) * grad;
      const x = gcx + Math.cos(a) * dist;
      const y = gcy + Math.sin(a) * dist;
      if (sampler.isWater(x, y, 3.2)) continue;
      if (!canPlace(x, y)) continue;
      const inSnow = (sampler.swissSnowWeight?.(x, y) ?? 0) > 0.34;
      const sp = inSnow
        ? (rnd() < 0.85 ? 'snowy_alpine_fir' : 'silver_birch')
        : (rnd() < 0.68 ? primarySp : (primarySp === 'alpine_fir' ? 'silver_birch' : 'alpine_fir'));
      if (add(sp, x, y, (sp.includes('fir') ? 1.06 : 0.94) + rnd() * 0.42)) placed++;
    }
  }
  // ---- 8b. Clustered Swiss Alpine Snow-Spruce Forest Stands (eliminates sparse polka-dot snowfield trees!) ----
  const snowStands = [
    [-222, 118, 22, 11], // NW high alpine chalet backdrop stand
    [-168, 154, 24, 11], // NW snow ridge forest pocket
    [ -78, 172, 22,  9], // North-west tram ridge stand
    [  36, 176, 22,  9], // North-east tram ridge stand
    [ 158, 138, 24, 11], // NE snow pass forest behind Surya Mahal
    [ 214, 108, 22,  9], // Far NE snow slope spruce stand
  ];
  for (const [scx, scy, srad, scnt] of snowStands) {
    let placed = 0;
    const target = Math.max(4, Math.round(scnt * density));
    for (let tries = 0; tries < target * 5 && placed < target; tries++) {
      const a = rnd() * Math.PI * 2;
      const dist = Math.sqrt(rnd()) * srad;
      const x = scx + Math.cos(a) * dist;
      const y = scy + Math.sin(a) * dist;
      if (sampler.isWater(x, y, 2.8)) continue;
      if (!canPlace(x, y, { padTree: 2.8 })) continue;
      if ((sampler.swissSnowWeight?.(x, y) ?? 0) < 0.22) continue;
      if (add('snowy_alpine_fir', x, y, 1.02 + rnd() * 0.54)) placed++;
    }
  }
  // Curated open-meadow low flowering shrubs & ornamental grasses woven gently between the 8 far-spaced bungalows (ZERO tall blocking trees!)
  const gardenCount = Math.round(28 * density);
  for (let i = 0; i < gardenCount; i++) {
    const x = -138 + rnd() * 276;
    const y = -10 + rnd() * 78;
    if (!canPlace(x, y, { padPath: 1.5 })) continue;
    const r = rnd();
    const sp = r < 0.38 ? 'variegated_bush'
      : r < 0.74 ? 'shrub_flowering'
      : 'grass_ornamental';
    add(sp, x, y, 0.76 + rnd() * 0.30, null, null, { strictGround: false });
  }
  // Gentle 3D flower clumps dotting Hokkaido Collina dei Fiori slopes for rich foreground parallax!
  const hkCount = Math.round(32 * density);
  for (let i = 0; i < hkCount; i++) {
    const x = hk.x0 + 4 + rnd() * (hk.x1 - hk.x0 - 8);
    const y = hk.y0 + 3 + rnd() * (hk.y1 - hk.y0 - 6);
    if (Math.abs(x - hk.stairX) < 3.0) continue;
    add('flower_clump', x, y, 1.30 + rnd() * 0.55, null, null, { strictGround: false });
  }

  // ---- 9. Group by Species & Build GPU InstancedMesh Batches (Sharing Vegetation Wind Shaders!) ----
  const veg = viewer.vegetation;
  const localMaterials = [];
  const localTextures = [];
  let autumnMapleMat = null;
  let snowPillowMat = null;
  if (veg && veg.materials) {
    const bySpecies = new Map();
    for (const it of items) {
      if (!bySpecies.has(it.species)) bySpecies.set(it.species, []);
      bySpecies.get(it.species).push(it);
    }
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const keepLeafRatio = {
      neem: 0.72,
      mango: 0.70,
      alpine_fir: 0.90,
      snowy_alpine_fir: 0.88,
      japanese_maple: 0.92,
      silver_birch: 0.88,
      tree_shade: 0.74,
      sakura_blossom: 0.86,
      italian_cypress: 0.88,
    };
    const chunkSpecies = new Set(['neem', 'tree_shade', 'sakura_blossom', 'italian_cypress']);
    const shadowWoodSet = new Set([
      'italian_cypress', 'alpine_fir', 'snowy_alpine_fir', 'japanese_maple', 'silver_birch',
      'weeping_willow', 'palm_canary', 'olive_cloud', 'sakura_blossom', 'tree_shade', 'bamboo_stalk',
    ]);
    const staticBatches = new Map(); // merge low-triangle species sharing identical material & shadow/refl flags
    for (const [species, list] of bySpecies) {
      if (!list.length) continue;
      // Single instanced variant per species (every instance has unique rotation & height scale)
      // >>> dream-veg: Dream Lake City builds its own trees (one geometry per plant with its own distance levels)
      const dreamSp = dreamKin && hasDreamSpecies(species);
      const specObj = dreamSp ? buildDreamSpecies(species, 2026 + species.length * 37, { ground: 0.14 }) : buildSpecies(species, 2026 + species.length * 37, {});
      const cam = NO_TRUNK.has(species) ? null : speciesCameraInfo(dreamSp ? specObj.camSpec : specObj);
      // <<<
      if (cam) {
        for (const t of list) {
          const y0 = t.z - 0.14;
          trees.push({ x: t.x, z: -t.y, y0, r: cam.trunkR * t.scale, top: y0 + cam.trunkTop * t.scale, cy: y0 + cam.canopyY * t.scale, cr: cam.canopyR * t.scale, species });
        }
      }
      for (const [part, rawGeo] of Object.entries(specObj.parts)) {
        if (!rawGeo) continue;
        let mat = null;
        if (part === 'leaves' && specObj.leafAtlas === 'autumnMaple') {
          if (!autumnMapleMat) {
            const mt = makeAutumnMapleTex();
            if (mt) localTextures.push(mt);
            autumnMapleMat = new THREE.MeshStandardMaterial({
              map: mt, vertexColors: true, alphaTest: 0.36, side: THREE.DoubleSide,
              roughness: 0.56, metalness: 0.0, envMapIntensity: 0.72,
            });
            patchFoliage(autumnMapleMat, veg.uniforms, { translucency: 0.50 });
            autumnMapleMat.name = 'plant-foliage-autumn-maple';
            localMaterials.push(autumnMapleMat);
          }
          mat = autumnMapleMat;
        } else if (part === 'flowers' && specObj.flowerAtlas === 'snowPillow') {
          if (!snowPillowMat) {
            snowPillowMat = new THREE.MeshStandardMaterial({
              vertexColors: true, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.72,
            });
            patchFoliage(snowPillowMat, veg.uniforms, { translucency: 0.14 });
            snowPillowMat.name = 'plant-foliage-snow-pillow';
            localMaterials.push(snowPillowMat);
          }
          mat = snowPillowMat;
        } else {
          mat = veg.partMaterial(part, specObj);
        }
        if (!mat) continue;
        let geo = rawGeo;
        if (dreamSp) { /* >>> dream-veg: density is set by the builder <<< */ } else if (part === 'leaves') {
          const kr = keepLeafRatio[species] ?? 0.78;
          geo = thinPlantGeo(rawGeo, part, kr, species === 'sakura_blossom' ? 1.02 : (species === 'alpine_fir' || species === 'snowy_alpine_fir' || species === 'silver_birch' || species === 'japanese_maple' || species === 'italian_cypress') ? 1.06 : 1.16);
        } else if (part === 'flowers' && specObj.flowerAtlas !== 'snowPillow') {
          geo = thinPlantGeo(rawGeo, part, species === 'sakura_blossom' ? 0.78 : 0.72, 1.08);
        } else if (part === 'mass') {
          geo = thinPlantGeo(rawGeo, part, 0.64, 0.94);
        }
        const castShadow = dreamSp   // >>> dream-veg: leaf-shaped, dappled shadows from every Dream tree <<<
          || part === 'mass'
          || (part === 'wood' && shadowWoodSet.has(species))
          || ((species === 'italian_cypress' || species === 'alpine_fir' || species === 'snowy_alpine_fir' || species === 'japanese_maple') && part === 'leaves');
        const receiveShadow = (part !== 'flowers' || specObj.flowerAtlas === 'snowPillow') && species !== 'flower_clump' && species !== 'grass_ornamental';
        const skipPlanarRefl = (part === 'leaves' && species !== 'italian_cypress' && species !== 'alpine_fir' && species !== 'snowy_alpine_fir' && species !== 'japanese_maple' && species !== 'silver_birch' && species !== 'weeping_willow' && species !== 'sakura_blossom' && species !== 'palm_canary')
          || (part === 'flowers' && species !== 'sakura_blossom' && species !== 'snowy_alpine_fir')
          || species === 'flower_clump' || species === 'grass_ornamental'
          || species === 'variegated_bush' || species === 'shrub_flowering';
        const partTris = (geo.index ? geo.index.count / 3 : (geo.attributes.position?.count || 0) / 3) | 0;
        const totTris = partTris * list.length;

        // Bake low-triangle species (<= 22k expanded tris) into shared static buffers by (material, skipPlanarRefl)
        if (totTris > 0 && totTris <= 22000) {
          const mats = list.map((t, i) => {
            q4.setFromAxisAngle(up, t.rot);
            const sy = t.scale * (0.93 + ((i * 73) % 17) * 0.008);
            return new THREE.Matrix4().compose(s2t(t.x, t.y, t.z - 0.14), q4, new THREE.Vector3(t.scale, sy, t.scale));
          });
          const key = `${mat.uuid}|${skipPlanarRefl ? 1 : 0}`;
          if (!staticBatches.has(key)) {
            staticBatches.set(key, { mat, castShadow, receiveShadow, skipPlanarRefl, chunks: [] });
          } else {
            const ent = staticBatches.get(key);
            ent.castShadow = ent.castShadow || castShadow;
            ent.receiveShadow = ent.receiveShadow || receiveShadow;
          }
          staticBatches.get(key).chunks.push({ geo, matrices: mats });
          continue;
        }

        geometries.push(geo);
        // Spatially split only heavy canopies (>= 120k tris) into North / South halves so south lake views cull north forest without quadrupling draw calls!
        const doSplit = !dreamSp /* >>> dream-veg: one draw per Dream species <<< */ && chunkSpecies.has(species) && totTris >= 120000 && (part === 'leaves' || part === 'mass');
        const subLists = doSplit ? [[], []] : [list];
        if (doSplit) {
          for (const t of list) subLists[t.y >= -20 ? 1 : 0].push(t);
        }
        const lodGeos = totTris >= LOD_MIN_TRIS && !(dreamSp && partTris < 2500) ? (dreamSp ? specObj.lods : [lodGeometry(geo, part, 1), lodGeometry(geo, part, 2)]) : [null, null];   // >>> dream-veg: shrubs keep one level (no extra LOD draw) <<<
        for (const g of lodGeos) if (g) geometries.push(g);
        for (let qi = 0; qi < subLists.length; qi++) {
          const chunk = subLists[qi];
          if (!chunk.length) continue;
          const inst = new THREE.InstancedMesh(geo, mat, chunk.length);
          const lodMats = lodGeos[0] || lodGeos[1] ? new Float32Array(chunk.length * 16) : null;
          chunk.forEach((t, i) => {
            q4.setFromAxisAngle(up, t.rot);
            const sy = t.scale * (0.93 + ((i * 73 + qi * 19) % 17) * 0.008);
            m4.compose(s2t(t.x, t.y, t.z - 0.14), q4, new THREE.Vector3(t.scale, sy, t.scale));
            inst.setMatrixAt(i, m4);
            if (lodMats) m4.toArray(lodMats, i * 16);
          });
          inst.instanceMatrix.needsUpdate = true;
          inst.castShadow = castShadow;
          inst.receiveShadow = receiveShadow;
          if (skipPlanarRefl) inst.userData.skipPlanarRefl = true;
          inst.computeBoundingSphere();
          inst.name = `vlc-veg-${species}-${part}-${qi}`;
          group.add(inst);
          if (!lodMats) continue;
          // Level changes are not motion: the sun shadow cache keeps these meshes static (see sun-shadow-cache.js).
          inst.userData.lodManaged = true;
          const levels = [inst];
          for (let L = 1; L <= 2; L++) {
            const g = lodGeos[L - 1];
            if (!g) { levels.push(null); continue; }
            const lm = new THREE.InstancedMesh(g, mat, chunk.length);
            lm.count = 0;
            lm.visible = false;
            lm.castShadow = castShadow;
            lm.receiveShadow = receiveShadow;
            if (skipPlanarRefl) lm.userData.skipPlanarRefl = true;
            lm.userData.lodManaged = true;
            lm.name = `${inst.name}-lod${L}`;
            group.add(lm);
            levels.push(lm);
          }
          lodChunks.push(new ForestLodChunk(levels, lodMats));
        }
      }
    }
    // >>> dream-veg: Dream climbers built on structures (scene-space geometry) join the static Dream foliage batch
    const dreamGeos = dreamKin ? extraPlants.filter((ep) => ep?.dreamGeo) : [];
    if (dreamGeos.length) {
      const mat = veg.lazyMaterial('dreamLeaf');
      let entry = null;
      for (const [, e] of staticBatches) if (e.mat === mat && (!entry || e.skipPlanarRefl)) entry = e;
      if (!entry) { entry = { mat, castShadow: true, receiveShadow: true, skipPlanarRefl: true, chunks: [] }; staticBatches.set(`${mat.uuid}|dream`, entry); }
      entry.castShadow = true;
      for (const ep of dreamGeos) entry.chunks.push({ geo: ep.dreamGeo, matrices: [new THREE.Matrix4()] });
    }
    // <<<
    for (const [, entry] of staticBatches) {
      const merged = mergeStaticPlantChunks(entry.chunks, Boolean(entry.mat.vertexColors));
      for (const ch of entry.chunks) ch.geo.dispose();
      if (!merged) continue;
      if (entry.mat.userData?.dreamVeg) compactDreamGeometry(merged);   // >>> dream-veg: compact vertex attributes <<<
      geometries.push(merged);
      const mesh = new THREE.Mesh(merged, entry.mat);
      mesh.castShadow = entry.castShadow;
      mesh.receiveShadow = entry.receiveShadow;
      if (entry.skipPlanarRefl) mesh.userData.skipPlanarRefl = true;
      mesh.name = `vlc-veg-merged-${entry.mat.name || 'part'}`;
      group.add(mesh);
    }
  }

  const lodLast = new THREE.Vector3(1e9, 1e9, 1e9);
  let lodEnabled = true;
  const floatingCount = items.filter((it) => TALL_SPECIES.has(it.species) && it.z > (it.zCollarMin - 0.02)).length;
  return {
    group,
    count: items.length,
    trees,
    treeGroundAudit: { total: items.length, tallCount: items.filter((it) => TALL_SPECIES.has(it.species)).length, floatingCount, rejectedSlopeOrWater },
    // Call every frame with the camera position; does work only after the camera has moved 1.5 m.
    updateLod(camPos, force = false) {
      if (!lodEnabled || !lodChunks.length || !camPos) return false;
      const jumpSq = lodLast.distanceToSquared(camPos);
      if (!force && jumpSq < LOD_MOVE_SQ) return false;
      lodLast.copy(camPos);
      const snap = force || jumpSq > LOD_SNAP_SQ;
      let changed = false;
      for (const c of lodChunks) changed = c.update(camPos.x, camPos.y, camPos.z, snap) || changed;
      return changed;
    },
    // false puts every tree back at full detail and holds it there (comparisons, captures); true resumes.
    setLodEnabled(on) {
      lodEnabled = Boolean(on);
      lodLast.set(1e9, 1e9, 1e9);
      if (!lodEnabled) for (const c of lodChunks) c.forceLevel(0);
    },
    // >>> dream-veg: the Dream Ultra tier keeps full-detail trees farther out (k = 1 restores the standard distances)
    setLodScale(k = 1) {
      LOD_DIST[0] = 55 * k; LOD_DIST[1] = 120 * k;
      lodLast.set(1e9, 1e9, 1e9);
    },
    // <<<
    lodStats() {
      const instances = [0, 0, 0];
      for (const c of lodChunks) c.countsByLevel(instances);
      return { chunks: lodChunks.length, instances, dist: LOD_DIST.slice() };
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
      localTextures.forEach((t) => t.dispose());
    },
  };
}
