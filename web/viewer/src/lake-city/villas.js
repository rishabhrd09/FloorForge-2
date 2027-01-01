// Cohesive Flagship Villa Aurelia Neighbor Bungalows (360-degree double-fronted BP2 luxury
// architecture across 5 curated back-row estates + lakeside/garden villas & 6 Civic Landmarks).
// Uses procedural PBR TextureSynth maps + vertex colors + warm glowing dusk windows (0 extra draws).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { mulberry32 } from '../util.js';
import { isHttpRuntime, resolveAssetsBase } from './assets.js';
import {
  Frame2D, addBeam, addCyl, addRotBox, addSphere,
  buildBucketGeo, faceNormal, makeBucket, pushQuad, rgb, s2t,
} from './geo.js';
import {
  addCrossedCard, calibratedRgb, getNeutralTex, makeFlowerSprayCardTex,
  patchArchitecturalGlass, patchBotanicalCard, patchStaggeredWindows,
} from './pbr.js';
import { writeVertexSpanColor } from './draw-merge.js';
import { stampWindowRooms } from './window-rooms.js';

// Sober, rich, modern bungalow interior themes synchronized 1:1 with Villa Aurelia's Interior Themes panel!
export const VILLA_THEMES = Object.freeze({
  jaisalmer: { deep: '#2d5849', soft: '#f1e7d5', accent: '#c88c42', ground: '#cad1be', plaster: '#e7dec9', cabinet: '#7c8f77', curtain: '#f5eee0' },
  walnut:    { deep: '#3e352f', soft: '#ebe2d4', accent: '#a77449', ground: '#d8cfc0', plaster: '#dfd8cc', cabinet: '#8b735c', curtain: '#f4efe6' },
  emerald:   { deep: '#1f5045', soft: '#f1ebe0', accent: '#ba7e3d', ground: '#cad5c8', plaster: '#dee4da', cabinet: '#396457', curtain: '#f5f0e4' },
  jade:      { deep: '#195759', soft: '#eee4ce', accent: '#cd823b', ground: '#adc2af', plaster: '#aac1b0', cabinet: '#4b6e68', curtain: '#f4e8cf' },
  indigo:    { deep: '#263d63', soft: '#b9cdd6', accent: '#ae5835', ground: '#e6d7b9', plaster: '#afc3d0', cabinet: '#566d8c', curtain: '#e5e9e9' },
  rose:      { deep: '#954b3c', soft: '#f1d2ae', accent: '#536647', ground: '#dbac92', plaster: '#e5bca2', cabinet: '#b07b6b', curtain: '#f7e6da' },
});
// Curated per-villa default palette rotation so every Lake City bungalow carries a distinct sober luxury identity!
const CURATED_VILLA_THEME_BY_IDX = ['jaisalmer', 'emerald', 'indigo', 'jade', 'rose', 'walnut', 'jaisalmer'];
// Exact Tirumala-12 Jaisalmer honey-gold rectangular stone paver tones + recessed dark-honey drip mortar
const JAISALMER_HONEY_HEX = ['#dc9f5a', '#e6af6d', '#dea464', '#d69854'];

const TONE_HEX = {
  ivory:     '#f0ece4',
  cream:     '#ebe4d7',
  sand:      '#e6dccb',
  parchment: '#e8dac4',
  blush:     '#ede2d8',
  sage:      '#e4eae1',
};

const SHOWCASE_TILE_BY_BUCKET = {
  stucco: 2.6,
  limestone: 2.0,
  plinth: 2.0,
  dryStone: 1.8,
  teak: 1.4,
  roofSlate: 1.8,
  roofClay: 1.6,
  bronze: 1.6,
  brass: 1.4,
  glassDay: 2.2,
  winWarm: 2.2,
  railGlass: 2.0,
  poolWater: 2.4,
  cobalt: 1.8,
  fabric: 1.6,
  paver: 1.1,
  jaisalmer: 1.4,
  lampGlow: 1.0,
};

const _showcaseDecodeCache = new Map();
const _showcaseInteriorPayloadCache = new Map();
const _showcaseInteriorFetchInFlight = new Map();
export function clearShowcaseDecodeCache() {
  _showcaseDecodeCache.clear();
  _showcaseInteriorPayloadCache.clear();
  _showcaseInteriorFetchInFlight.clear();
}
function decodeZlibB64(b64, cacheKey) {
  if (!b64) return null;
  if (cacheKey) {
    const hit = _showcaseDecodeCache.get(cacheKey);
    if (hit) return hit;
  }
  const bin = atob(b64);
  const raw = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  const bytes = unzlibSync(raw);
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  if (cacheKey) _showcaseDecodeCache.set(cacheKey, buf);
  return buf;
}
function decodeShowcasePayload(entry) {
  if (!entry || !entry.binZlibB64) return null;
  const cacheKey = `${entry.id}:${entry.gzBytes || entry.binZlibB64.length}:${entry.binZlibB64.slice(0, 24)}`;
  return decodeZlibB64(entry.binZlibB64, cacheKey);
}

// Pure deterministic layout planner for sloped pedestrian gate garden steps.
// Returns null when span/rise would force risers > 0.21 m so the caller falls back to a smooth sloped ramp.
export function computeSlopedPedestrianSteps(apV0, apV1, zEnd, zGate) {
  const span = apV1 - apV0;
  const totalRise = zGate - zEnd;
  if (!(span >= 1.1 && totalRise > 0.12)) return null;
  const topTread = Math.min(0.30, Math.max(0.22, span * 0.25));
  const bodySpan = span - topTread;
  const maxBodyByTread = Math.max(1, Math.floor(bodySpan / 0.28));
  const nBody = Math.max(1, Math.min(11, maxBodyByTread, Math.ceil(totalRise / 0.11) - 1));
  const nSteps = nBody + 1;
  const nomRise = totalRise / (nSteps - 0.5);
  if (nomRise > 0.21) return null;
  const treadD = bodySpan / nBody;
  const steps = [];
  for (let s = 0; s < nSteps; s++) {
    const vs0 = s < nBody ? apV0 + s * treadD : apV1 - topTread;
    const vs1 = s < nBody ? apV0 + (s + 1) * treadD : apV1;
    const zLin = zEnd + ((s + 0.5) / (nSteps - 0.5)) * totalRise;
    steps.push({ s, vs0, vs1, zLin });
  }
  return { topTread, bodySpan, nBody, nSteps, treadD, nomRise, steps };
}

export function buildVillasAndLandmarks(viewer, spec, sampler, sharedUniforms = null) {
  const rnd = mulberry32(spec.seed ^ 0x7712af);
  const group = new THREE.Group();
  group.name = 'lake-city-villas';
  const geometries = [];
  const materials = [];

  const B = {
    stucco: makeBucket(),
    limestone: makeBucket(),
    plinth: makeBucket(),
    dryStone: makeBucket(),
    teak: makeBucket(),
    roofSlate: makeBucket(),
    roofClay: makeBucket(),
    bronze: makeBucket(),
    brass: makeBucket(),
    glassDay: makeBucket(),
    winWarm: makeBucket(),
    showcaseGlass: makeBucket(),
    railGlass: makeBucket(),
    poolWater: makeBucket(),
    cobalt: makeBucket(),
    fabric: makeBucket(),
    hedge: makeBucket(),
    bloom: makeBucket(),
    lampGlow: makeBucket(),
    paver: makeBucket(),
    jaisalmer: makeBucket(),
  };
  // Track contiguous vertex-color spans so live Interior Theme switches recolor every villa in <0.1 ms (0 extra draws!).
  const bucketThemeSpans = { fabric: [], stucco: [], teak: [] };
  const emitThemed = (bkName, role, villaIdx, fn) => {
    const bk = B[bkName];
    const start = bk.pos.length / 3;
    fn();
    const count = bk.pos.length / 3 - start;
    if (count > 0 && bucketThemeSpans[bkName]) {
      bucketThemeSpans[bkName].push({ role, villaIdx, start, count });
    }
  };
  const themeCol = (villaIdx, role) => {
    const palKey = CURATED_VILLA_THEME_BY_IDX[villaIdx % CURATED_VILLA_THEME_BY_IDX.length];
    return calibratedRgb(VILLA_THEMES[palKey][role] || '#e8e0d0', 1.0, 0.04, 0.80);
  };
  const obstacleB = makeBucket();
  const walkB = makeBucket();
  // Botanical requests (sakura_blossom/bougainvillea/cypress/variegated_bush) returned to forest.js
  const villaPlants = [];
  // Interactive sittable seats (e.g. Pebble-Cove Furnished Bungalow sofa, verandah swing & pebble-garden bench)
  const villaSeats = [];
  // Walk-in showcase villa placements (lazy hollow BVH + proximity-streamed furnished interiors!)
  const showcasePlacements = [];
  // Gate apron OBB footprints passed to meadow-grass.js so 3D grass blades never poke through steps or sloped ramps
  const apronExclusions = [];

  const cLime = rgb('#ede8de');
  const cPlinth = rgb('#8a8680');
  const cDry = rgb('#858983');
  const cTeak = rgb('#94623a');
  const cTeakDark = rgb('#5a3a21');
  const cTeakSoffit = rgb('#b48458');
  const cCane = rgb('#e2ba84');
  const cWardrobeIvory = rgb('#efeae0');
  const cMarbleInlay = rgb('#6d776d');
  const cBronze = rgb('#26292e');
  const cBrass = rgb('#c8a768');
  const cAntiqueGold = rgb('#ac7a39');
  const cJaisHoney = JAISALMER_HONEY_HEX.map((h) => rgb(h));
  const cJaisRecess = rgb('#966433');
  const cGlass = rgb('#7290a4');
  const cCobalt = rgb('#2556a0');
  const cHedge = rgb('#315a29');
  const cSlate = rgb('#495663');
  const cClay = rgb('#a46a4d');
  const cLamp = rgb('#ffe8b6');
  const cWinGlow = rgb('#ffd48e');
  const cCreamFab = rgb('#f3eee3');
  const cSageFab = rgb('#7f947c');

  // Helper: Tirumala-12 Jaisalmer Gold Honey-Coloured Rectangular Paving Steps (staggered pavers, bullnose overhang & drip risers!)
  const addJaisalmerSteps = (f, u0, u1, vEdge, nSteps, zBottom, zTop, {
    stepDepth = 0.35, outSign = -1, axis = 'v', walk = false, seed = 0,
  } = {}) => {
    const span = Math.abs(u1 - u0);
    const nCols = Math.max(2, Math.round(span / 0.72));
    const colW = span / nCols;
    const rise = (zTop - zBottom) / nSteps;
    const putBox = (a0, a1, b0, b1, za, zb, bk, col, tile = 1.4) => {
      if (axis === 'v') f.box(bk, a0, b0, za, a1, b1, zb, col, tile);
      else f.box(bk, b0, a0, za, b1, a1, zb, col, tile);
    };
    const putWalk = (a0, a1, b0, b1, zW) => {
      if (!walk) return;
      if (axis === 'v') {
        pushQuad(walkB, f.pt(a0, b0, zW), f.pt(a1, b0, zW), f.pt(a1, b1, zW), f.pt(a0, b1, zW),
          [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
      } else {
        pushQuad(walkB, f.pt(b0, a0, zW), f.pt(b1, a0, zW), f.pt(b1, a1, zW), f.pt(b0, a1, zW),
          [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
      }
    };
    for (let s = 0; s < nSteps; s++) {
      const zS = zBottom + (s + 1) * rise;
      const zPrev = s === 0 ? Math.min(-0.18, zBottom - 0.08) : zBottom + s * rise;
      // Front edge of step s steps inward toward vEdge as s increases
      const distOut = (nSteps - s) * stepDepth;
      const vFront = vEdge + outSign * distOut;
      const vNext = vEdge + outSign * (distOut - stepDepth);
      const b0 = Math.min(vFront, vNext);
      const b1 = Math.max(vFront, vNext);
      // Solid honey-stone waist backing underneath tread
      const bBack0 = outSign < 0 ? b0 + 0.015 : vEdge - 0.02;
      const bBack1 = outSign < 0 ? vEdge + 0.02 : b1 - 0.015;
      putBox(u0, u1, bBack0, bBack1, zPrev, zS - 0.032, B.jaisalmer, cJaisHoney[(seed + s + 2) % 4], 1.6);
      // Staggered rectangular Jaisalmer gold top pavers with crisp 1.4 cm bullnose overhang & joint gap!
      const stag = (s % 2) * 0.5;
      const bNose0 = outSign < 0 ? b0 - 0.014 : b0 + 0.002;
      const bNose1 = outSign < 0 ? b1 - 0.002 : b1 + 0.014;
      for (let c = 0; c < nCols + (s % 2); c++) {
        const pu0 = Math.max(u0, u0 + (c - stag) * colW) + 0.0025;
        const pu1 = Math.min(u1, u0 + (c + 1 - stag) * colW) - 0.0025;
        if (pu1 - pu0 < 0.06) continue;
        const col = cJaisHoney[(seed + s * 3 + c) % 4];
        putBox(pu0, pu1, bNose0, bNose1, zS - 0.032, zS, B.jaisalmer, col, 1.3);
        // Matching honey-gold rectangular riser slab naturally recessed 1.4 cm under the bullnose overhang
        const rf0 = outSign < 0 ? b0 : b1 - 0.014;
        const rf1 = outSign < 0 ? b0 + 0.014 : b1;
        putBox(pu0, pu1, rf0, rf1, Math.max(zBottom - 0.04, zS - rise), zS - 0.032, B.jaisalmer, cJaisHoney[(seed + s + c + 1) % 4], 1.3);
      }
      putWalk(u0, u1, Math.min(bNose0, bNose1), Math.max(bNose0, bNose1) + (outSign < 0 ? 0.03 : 0), zS);
    }
  };

  // Helper: Tirumala-12 Turned Dark-Teak Newel Post with Bronze Base, Brass Collars & Acorn Finial!
  const addRoyalNewel = (f, u, v, zBase, h = 1.02) => {
    f.box(B.bronze, u - 0.064, v - 0.064, zBase, u + 0.064, v + 0.064, zBase + 0.058, cBronze);
    f.box(B.teak, u - 0.054, v - 0.054, zBase + 0.058, u + 0.054, v + 0.054, zBase + 0.20, cTeakDark);
    f.box(B.brass, u - 0.060, v - 0.060, zBase + 0.195, u + 0.060, v + 0.060, zBase + 0.220, cBrass);
    // Turned tapered dark-teak shaft with brass decorative collars
    f.cyl(B.teak, u, v, zBase + 0.22, zBase + h * 0.42, 0.046, 0.034, 6, cTeakDark);
    f.cyl(B.teak, u, v, zBase + h * 0.42, zBase + h - 0.17, 0.040, 0.031, 6, cTeakDark);
    for (const zR of [zBase + 0.24, zBase + h - 0.19]) {
      f.cyl(B.brass, u, v, zR, zR + 0.016, 0.046, 0.046, 6, cBrass);
    }
    f.box(B.teak, u - 0.054, v - 0.054, zBase + h - 0.17, u + 0.054, v + 0.054, zBase + h - 0.03, cTeakDark);
    f.box(B.brass, u - 0.062, v - 0.062, zBase + h - 0.035, u + 0.062, v + 0.062, zBase + h - 0.010, cBrass);
    f.box(B.teak, u - 0.064, v - 0.064, zBase + h - 0.010, u + 0.064, v + 0.064, zBase + h + 0.018, cTeakDark);
    // Polished champagne-brass acorn finial crown
    f.cyl(B.brass, u, v, zBase + h + 0.018, zBase + h + 0.044, 0.044, 0.030, 6, cBrass);
    addSphere(B.brass, ...f.pt(u, v, zBase + h + 0.072), 0.042, 0.042, 0.052, 6, 3, cBrass);
  };

  // Helper: Tirumala-12 Sculpted Teak, Bronze & Brass Leaf Balustrade Run (between two local points p0 -> p1)
  const addRoyalBalustrade = (f, u0, v0, z0, u1, v1, z1, nBays = 6, { railH = 0.96, withNewels = true } = {}) => {
    if (withNewels) {
      addRoyalNewel(f, u0, v0, z0, railH + 0.06);
      addRoyalNewel(f, u1, v1, z1, railH + 0.06);
    }
    const r0 = f.pt(u0, v0, z0 + railH);
    const r1 = f.pt(u1, v1, z1 + railH);
    // Molded dark-teak top handrail + brass accent sub-bar + bronze lower runner
    addBeam(B.teak, r0, r1, 0.038, cTeakDark, 6);
    addBeam(B.brass, f.pt(u0, v0, z0 + railH - 0.046), f.pt(u1, v1, z1 + railH - 0.046), 0.012, cBrass, 4);
    addBeam(B.bronze, f.pt(u0, v0, z0 + railH - 0.072), f.pt(u1, v1, z1 + railH - 0.072), 0.014, cBronze, 4);
    addBeam(B.bronze, f.pt(u0, v0, z0 + 0.05), f.pt(u1, v1, z1 + 0.05), 0.014, cBronze, 4);
    for (let i = 0; i < nBays; i++) {
      for (const k of [0.24, 0.76]) {
        const t = (i + k) / nBays;
        const pu = u0 + (u1 - u0) * t;
        const pv = v0 + (v1 - v0) * t;
        const pz = z0 + (z1 - z0) * t;
        f.cyl(B.bronze, pu, pv, pz + 0.04, pz + railH - 0.06, 0.011, 0.011, 4, cBronze);
        for (const [dz, rad] of [[0.05, 0.020], [railH - 0.14, 0.016]]) {
          f.cyl(B.brass, pu, pv, pz + dz, pz + dz + 0.028, rad, rad, 4, cBrass);
        }
      }
      // Pointed champagne-brass lotus leaf medallion centered in each bay (echoing window fanlights!)
      const tm = (i + 0.5) / nBays;
      const mu = u0 + (u1 - u0) * tm;
      const mv = v0 + (v1 - v0) * tm;
      const mz = z0 + (z1 - z0) * tm + railH * 0.52;
      addSphere(B.brass, ...f.pt(mu, mv, mz), 0.036, 0.036, 0.112, 4, 3, cBrass);
    }
  };

  // Helper: Hand-Woven Geometric Patterned Dhurrie Rug (double dark/accent border + diamond field, live-themeable!)
  const addPatternedDhurrie = (f, u0, v0, u1, v1, zFloor, villaIdx, pattern = 'medallion') => {
    const cu = (u0 + u1) * 0.5, cv = (v0 + v1) * 0.5;
    const w = u1 - u0, d = v1 - v0;
    const cGnd = themeCol(villaIdx, 'ground');
    const cDp = themeCol(villaIdx, 'deep');
    const cAc = themeCol(villaIdx, 'accent');
    const cSf = themeCol(villaIdx, 'soft');
    emitThemed('fabric', 'ground', villaIdx, () => {
      f.box(B.fabric, u0, v0, zFloor, u1, v1, zFloor + 0.014, cGnd, 1.8);
    });
    const emitBorder = (inset, bandW, role, col, lift = 0.003) => {
      if (w - inset * 2 <= bandW * 2 || d - inset * 2 <= bandW * 2) return;
      emitThemed('fabric', role, villaIdx, () => {
        const za = zFloor + 0.012 + lift, zb = za + 0.005;
        f.box(B.fabric, u0 + inset, v0 + inset, za, u1 - inset, v0 + inset + bandW, zb, col, 1.4);
        f.box(B.fabric, u0 + inset, v1 - inset - bandW, za, u1 - inset, v1 - inset, zb, col, 1.4);
        f.box(B.fabric, u0 + inset, v0 + inset + bandW, za, u0 + inset + bandW, v1 - inset - bandW, zb, col, 1.4);
        f.box(B.fabric, u1 - inset - bandW, v0 + inset + bandW, za, u1 - inset, v1 - inset - bandW, zb, col, 1.4);
      });
    };
    emitBorder(0.06, 0.14, 'deep', cDp, 0.003);
    emitBorder(0.24, 0.055, 'accent', cAc, 0.004);
    emitBorder(0.34, 0.045, 'soft', cSf, 0.004);
    // Woven diamond lattice / central stepped medallion
    const nx = Math.max(2, Math.min(5, Math.round((w - 0.9) / 0.72)));
    const ny = Math.max(2, Math.min(4, Math.round((d - 0.9) / 0.72)));
    for (let ix = 0; ix < nx; ix++) {
      for (let iy = 0; iy < ny; iy++) {
        const mu = u0 + 0.52 + ((ix + 0.5) / nx) * (w - 1.04);
        const mv = v0 + 0.52 + ((iy + 0.5) / ny) * (d - 1.04);
        if (pattern === 'medallion' && Math.hypot(mu - cu, mv - cv) < 0.55) continue;
        const useDeep = (ix + iy) % 2 === 0;
        const p = f.pt(mu, mv, zFloor + 0.018);
        emitThemed('fabric', useDeep ? 'deep' : 'accent', villaIdx, () => {
          addRotBox(B.fabric, p[0], p[1], p[2], 0.18, 0.18, 0.006, (f.yaw || 0) + Math.PI * 0.25, useDeep ? cDp : cAc);
        });
        emitThemed('fabric', 'soft', villaIdx, () => {
          addRotBox(B.fabric, p[0], p[1], p[2] + 0.003, 0.08, 0.08, 0.005, (f.yaw || 0) + Math.PI * 0.25, cSf);
        });
      }
    }
    if (pattern === 'medallion') {
      const cp = f.pt(cu, cv, zFloor + 0.019);
      emitThemed('fabric', 'deep', villaIdx, () => addRotBox(B.fabric, cp[0], cp[1], cp[2], 0.64, 0.64, 0.006, (f.yaw || 0) + Math.PI * 0.25, cDp));
      emitThemed('fabric', 'soft', villaIdx, () => addRotBox(B.fabric, cp[0], cp[1], cp[2] + 0.003, 0.44, 0.44, 0.005, (f.yaw || 0) + Math.PI * 0.25, cSf));
      emitThemed('fabric', 'accent', villaIdx, () => addRotBox(B.fabric, cp[0], cp[1], cp[2] + 0.006, 0.24, 0.24, 0.005, (f.yaw || 0) + Math.PI * 0.25, cAc));
    }
  };

  // Helper: Royal & Modern Arched Lotus-Fanlight Window (Tirumala-12 / BP2 craftsmanship — polished outside AND inside!)
  const addBP2Window = (f, u, v, wSill, winW, winH, faceSign = -1, {
    lit = false, flowerBox = false, shutterCobalt = false, quoinStone = false, axis = 'v',
    interiorFinish = false, wallThick = 0.28, villaIdx = 0,
  } = {}) => {
    const out = faceSign; // -1 = south front (-v), +1 = north rear (+v)
    const boxAt = (du0, du1, dv0, dv1, z0, z1, bk, col, tile = 1.6) => {
      if (axis === 'v') f.box(bk, u + du0, v + dv0, z0, u + du1, v + dv1, z1, col, tile);
      else f.box(bk, v + dv0, u + du0, z0, v + dv1, u + du1, z1, col, tile);
    };
    const hw = winW * 0.5;
    const archRise = Math.min(0.46, hw * 0.58);
    const springZ = wSill + winH - archRise;
    const d0 = out < 0 ? -0.15 : 0.0;
    const d1 = out < 0 ? 0.02 : 0.15;
    const dd0 = out < 0 ? -0.095 : 0.008;
    const dd1 = out < 0 ? -0.008 : 0.095;

    // 1. Stepped limestone architrave jambs, spring capitals & projecting honed stone sill
    const trimCol = quoinStone ? cDry : cLime;
    const jodhCol = rgb('#d7c3a8');
    boxAt(-hw - 0.13, -hw, d0, d1, wSill, wSill + winH + 0.04, B.limestone, trimCol);
    boxAt(hw, hw + 0.13, d0, d1, wSill, wSill + winH + 0.04, B.limestone, trimCol);
    if (interiorFinish) {
      for (const sx of [-1, 1]) {
        const ju = sx * (hw + 0.068);
        boxAt(ju - 0.092, ju + 0.092, out < 0 ? -0.19 : -0.01, out < 0 ? 0.01 : 0.19, springZ - 0.04, springZ + 0.05, B.limestone, jodhCol);
      }
    }
    // Projecting Jodhpur stone sill
    boxAt(-hw - 0.20, hw + 0.20, out < 0 ? -0.23 : -0.02, out < 0 ? 0.02 : 0.23, wSill - 0.11, wSill + 0.02, B.limestone, jodhCol);

    // 2. Sculpted Limestone Archivolt + Crowned Trapezoidal Keystone above the Arched Fanlight!
    const nArch = interiorFinish ? 3 : 2;
    for (let ai = 0; ai < nArch; ai++) {
      const a0 = (ai / nArch) * Math.PI;
      const a1 = ((ai + 1) / nArch) * Math.PI;
      const am = (a0 + a1) * 0.5;
      const rMid = hw + 0.055;
      const au = Math.cos(am) * rMid;
      const az = springZ + Math.sin(am) * (archRise + 0.055);
      const segW = (Math.PI * rMid) / nArch + 0.08;
      boxAt(au - segW * 0.44, au + segW * 0.44, out < 0 ? -0.165 : 0.01, out < 0 ? -0.01 : 0.165, az - 0.058, az + 0.058, B.limestone, cLime);
      const bu = Math.cos(am) * (hw - 0.04);
      const bz = springZ + Math.sin(am) * (archRise - 0.03);
      boxAt(bu - 0.16, bu + 0.16, out < 0 ? -0.115 : 0.055, out < 0 ? -0.055 : 0.115, bz - 0.020, bz + 0.020, B.brass, cBrass);
    }
    // Crown keystone at arch apex
    boxAt(-0.10, 0.10, out < 0 ? -0.20 : 0.0, out < 0 ? 0.0 : 0.20, wSill + winH - 0.02, wSill + winH + 0.13, B.limestone, jodhCol);

    // 3. Crisp dark charcoal-bronze outer casement frame, transom bar, center mullion & brass sash bead!
    if (interiorFinish) {
      boxAt(-hw, hw, dd0, dd1, wSill, wSill + 0.058, B.bronze, cBronze);
      boxAt(-hw, -hw + 0.055, dd0, dd1, wSill, springZ + 0.04, B.bronze, cBronze);
      boxAt(hw - 0.055, hw, dd0, dd1, wSill, springZ + 0.04, B.bronze, cBronze);
      boxAt(-hw + 0.055, hw - 0.055, out < 0 ? -0.110 : 0.055, out < 0 ? -0.055 : 0.110, wSill + 0.055, wSill + 0.075, B.brass, cBrass);
      boxAt(-hw + 0.055, hw - 0.055, out < 0 ? -0.110 : 0.055, out < 0 ? -0.055 : 0.110, springZ - 0.048, springZ - 0.030, B.brass, cBrass);
      boxAt(-hw, hw, out < 0 ? -0.115 : 0.055, out < 0 ? -0.055 : 0.115, springZ - 0.009, springZ + 0.009, B.brass, cBrass);
      boxAt(-0.010, 0.010, out < 0 ? -0.112 : 0.055, out < 0 ? -0.055 : 0.112, wSill + 0.05, springZ - 0.03, B.brass, cBrass);
    } else {
      boxAt(-hw, hw, out < 0 ? -0.032 : 0.004, out < 0 ? -0.004 : 0.032, wSill, springZ + 0.03, B.bronze, cBronze);
    }
    boxAt(-hw, hw, dd0, dd1, springZ - 0.030, springZ + 0.032, B.bronze, cBronze);
    boxAt(-0.030, 0.030, dd0, dd1, wSill, springZ, B.bronze, cBronze);

    // 4. Antique-Gold Radial Lotus Fanlight Tracery + Brass Sun Hub (proud in front of glass, yaw-invariant!)
    const fanOff = out * 0.088;
    const pHub = axis === 'v' ? f.pt(u, v + fanOff, springZ + 0.03) : f.pt(v + fanOff, u, springZ + 0.03);
    if (interiorFinish) boxAt(-0.068, 0.068, out < 0 ? -0.105 : 0.048, out < 0 ? -0.048 : 0.105, springZ - 0.01, springZ + 0.082, B.bronze, cBronze);
    boxAt(-0.048, 0.048, out < 0 ? -0.118 : 0.055, out < 0 ? -0.055 : 0.118, springZ + 0.004, springZ + 0.072, B.brass, cBrass);
    const nSpokes = (interiorFinish || winW >= 1.55) ? 5 : 3;
    for (let pi = 0; pi < nSpokes; pi++) {
      const pa = (0.14 + (pi / (nSpokes - 1)) * 0.72) * Math.PI;
      const tipU = Math.cos(pa) * (hw - 0.06);
      const tipZ = springZ + Math.sin(pa) * (archRise - 0.04);
      const pTip = axis === 'v' ? f.pt(u + tipU, v + fanOff, tipZ) : f.pt(v + fanOff, u + tipU, tipZ);
      addBeam(B.brass, pHub, pTip, 0.016, cAntiqueGold, 3);
    }

    // 5. Recessed reflective architectural glass pane (cleanly behind the bronze/gold tracery!)
    const g0 = out < 0 ? -0.046 : 0.016;
    const g1 = out < 0 ? -0.016 : 0.046;
    boxAt(-hw + 0.05, hw - 0.05, g0, g1, wSill + 0.05, wSill + winH - 0.04,
      lit ? B.winWarm : B.glassDay, lit ? cWinGlow : cGlass);

    // 6. Layered Projecting Cornice Hood with Brass Fascia Fillet & Warm Teak Soffit!
    const hd0 = out < 0 ? -0.48 : -0.02;
    const hd1 = out < 0 ? 0.02 : 0.48;
    boxAt(-hw - 0.25, hw + 0.25, hd0, hd1, wSill + winH + 0.12, wSill + winH + 0.20, B.limestone, cLime);
    boxAt(-hw - 0.23, hw + 0.23, out < 0 ? -0.45 : 0.0, out < 0 ? 0.0 : 0.45, wSill + winH + 0.098, wSill + winH + 0.122, B.brass, cBrass);
    boxAt(-hw - 0.18, hw + 0.18, out < 0 ? -0.38 : 0.0, out < 0 ? 0.0 : 0.38, wSill + winH + 0.060, wSill + winH + 0.100, B.teak, cTeakSoffit);
    if (interiorFinish) {
      for (const sx of [-1, 1]) {
        const cu = sx * (hw + 0.14);
        boxAt(cu - 0.055, cu + 0.055, out < 0 ? -0.32 : 0.0, out < 0 ? 0.0 : 0.32, wSill + winH - 0.12, wSill + winH + 0.10, B.limestone, jodhCol);
      }
    }

    // 7. Optional Room-Side Royal Finish (recessed glass + bronze casements + gold lotus fanlight + dark-teak casing + pleated linen drapes!)
    if (interiorFinish) {
      const inSign = -out;
      const inFace = inSign * wallThick;
      const i0 = Math.min(inFace, inFace + inSign * 0.055);
      const i1 = Math.max(inFace, inFace + inSign * 0.055);
      const ib0 = Math.min(inFace + inSign * 0.040, inFace + inSign * 0.062);
      const ib1 = Math.max(inFace + inSign * 0.040, inFace + inSign * 0.062);
      // Room-side luminous architectural glass + bronze casements & brass beads inside the window reveal!
      const ig0 = Math.min(inFace + inSign * 0.006, inFace + inSign * 0.022);
      const ig1 = Math.max(inFace + inSign * 0.006, inFace + inSign * 0.022);
      boxAt(-hw + 0.02, hw - 0.02, ig0, ig1, wSill + 0.02, wSill + winH - 0.02, B.glassDay, rgb('#8da9ba'));
      const im0 = Math.min(inFace + inSign * 0.020, inFace + inSign * 0.046);
      const im1 = Math.max(inFace + inSign * 0.020, inFace + inSign * 0.046);
      boxAt(-hw, hw, im0, im1, wSill, wSill + 0.050, B.bronze, cBronze);
      boxAt(-hw, hw, im0, im1, springZ - 0.025, springZ + 0.028, B.bronze, cBronze);
      boxAt(-hw, hw, ib0, ib1, springZ - 0.008, springZ + 0.008, B.brass, cBrass);
      boxAt(-0.026, 0.026, im0, im1, wSill, springZ, B.bronze, cBronze);
      boxAt(-0.009, 0.009, ib0, ib1, wSill + 0.04, springZ - 0.025, B.brass, cBrass);
      // Room-side antique-gold 5-petal lotus fanlight tracery + sun hub!
      const inFan = inFace + inSign * 0.042;
      const pHubIn = axis === 'v' ? f.pt(u, v + inFan, springZ + 0.03) : f.pt(v + inFan, u, springZ + 0.03);
      boxAt(-0.060, 0.060, im0, im1, springZ - 0.008, springZ + 0.072, B.bronze, cBronze);
      boxAt(-0.038, 0.038, ib0, ib1, springZ + 0.008, springZ + 0.058, B.brass, cBrass);
      for (let pi = 0; pi < 5; pi++) {
        const pa = (0.14 + (pi / 4) * 0.72) * Math.PI;
        const pTipIn = axis === 'v'
          ? f.pt(u + Math.cos(pa) * (hw - 0.06), v + inFan, springZ + Math.sin(pa) * (archRise - 0.04))
          : f.pt(v + inFan, u + Math.cos(pa) * (hw - 0.06), springZ + Math.sin(pa) * (archRise - 0.04));
        addBeam(B.brass, pHubIn, pTipIn, 0.014, cAntiqueGold, 3);
      }
      for (let ai = 0; ai < 5; ai++) {
        const am = ((ai + 0.5) / 5) * Math.PI;
        const bu = Math.cos(am) * (hw - 0.035);
        const bz = springZ + Math.sin(am) * (archRise - 0.025);
        boxAt(bu - 0.095, bu + 0.095, ib0, ib1, bz - 0.018, bz + 0.018, B.brass, cBrass);
      }
      // Dark-teak inner architrave casing + hairline brass fillet + honed travertine room sill
      boxAt(-hw - 0.085, -hw + 0.01, i0, i1, wSill - 0.04, wSill + winH + 0.08, B.teak, cTeakDark);
      boxAt(hw - 0.01, hw + 0.085, i0, i1, wSill - 0.04, wSill + winH + 0.08, B.teak, cTeakDark);
      boxAt(-hw - 0.085, hw + 0.085, i0, i1, wSill + winH, wSill + winH + 0.085, B.teak, cTeakDark);
      boxAt(-hw - 0.065, hw + 0.065, ib0, ib1, wSill + winH + 0.055, wSill + winH + 0.072, B.brass, cBrass);
      boxAt(-hw - 0.10, hw + 0.10, Math.min(0, inFace + inSign * 0.065), Math.max(0, inFace + inSign * 0.065), wSill - 0.032, wSill + 0.012, B.limestone, cLime);
      // Brass curtain rail + full-length pleated tied-back linen drapes (live-themeable!)
      const railV = inFace + inSign * 0.11;
      const railZ = wSill + winH + 0.14;
      boxAt(-hw - 0.28, hw + 0.28, railV - 0.015, railV + 0.015, railZ - 0.015, railZ + 0.015, B.brass, cBrass);
      const cCurt = themeCol(villaIdx, 'curtain');
      const cTie = themeCol(villaIdx, 'accent');
      for (const sx of [-1, 1]) {
        const du = sx * (hw + 0.12);
        emitThemed('fabric', 'curtain', villaIdx, () => {
          boxAt(du - 0.15, du + 0.15, railV - 0.045, railV + 0.045, wSill - 0.56, railZ - 0.02, B.fabric, cCurt, 1.4);
        });
        emitThemed('fabric', 'accent', villaIdx, () => {
          boxAt(du - 0.16, du + 0.16, railV - 0.055, railV + 0.055, wSill + 0.42, wSill + 0.48, B.fabric, cTie);
          boxAt(du - 0.155, du + 0.155, railV - 0.05, railV + 0.05, wSill - 0.56, wSill - 0.48, B.fabric, cTie);
        });
      }
    }

    // Optional Santorini cobalt shutters
    if (shutterCobalt) {
      boxAt(-hw - 0.44, -hw - 0.13, dd0, dd1, wSill, wSill + winH, B.cobalt, cCobalt);
      boxAt(hw + 0.13, hw + 0.44, dd0, dd1, wSill, wSill + winH, B.cobalt, cCobalt);
    }

    // Optional overflowing botanical flower box (crisp alpha-tested flower sprays, zero plastic spheres!)
    if (flowerBox) {
      const fb0 = out < 0 ? -0.38 : 0.02;
      const fb1 = out < 0 ? -0.04 : 0.38;
      boxAt(-hw - 0.05, hw + 0.05, fb0, fb1, wSill - 0.28, wSill - 0.07, B.teak, cTeak);
      boxAt(-hw - 0.07, hw + 0.07, fb0, fb1, wSill - 0.08, wSill - 0.05, B.bronze, cBronze);
      const pal = [rgb('#d85068'), rgb('#e47ea4'), rgb('#ece4d4'), rgb('#cf425a')];
      for (let k = -2; k <= 2; k++) {
        const pu = u + k * (winW * 0.20);
        const pv = v + out * 0.21;
        const p = axis === 'v' ? f.pt(pu, pv, wSill - 0.06) : f.pt(pv, pu, wSill - 0.06);
        addCrossedCard(B.bloom, p[0], p[1], p[2], 0.34, 0.32, (k + 3) * 0.72 + (rnd() - 0.5) * 0.4, pal[Math.abs(k) % pal.length], 0.22, false);
      }
    }
  };

  // Helper: contemporary architectural wrap-around corner glass bay (slim matte-bronze steel mullion + deep eyebrow slab!)
  const addModernCornerWindow = (f, uCorner, vCorner, zFloor, wU, wV, winH, signU = 1, signV = -1, lit = true) => {
    const u0 = signU > 0 ? uCorner - wU : uCorner;
    const u1 = signU > 0 ? uCorner : uCorner + wU;
    const v0 = signV < 0 ? vCorner : vCorner - wV;
    const v1 = signV < 0 ? vCorner + wV : vCorner;
    const gBk = lit ? B.winWarm : B.glassDay;
    const gCol = lit ? cWinGlow : cGlass;
    // Recessed floor-to-ceiling low-iron glass faces meeting cleanly at slender matte-bronze corner post
    f.box(gBk, u0 + 0.05, vCorner + (signV < 0 ? -0.07 : 0.01), zFloor + 0.08, u1 - 0.05, vCorner + (signV < 0 ? -0.01 : 0.07), zFloor + winH - 0.06, gCol);
    f.box(gBk, uCorner + (signU > 0 ? 0.01 : -0.07), v0 + 0.05, zFloor + 0.08, uCorner + (signU > 0 ? 0.07 : -0.01), v1 - 0.05, zFloor + winH - 0.06, gCol);
    // Slim dark-bronze structural steel corner mullion & perimeter shadow channels
    f.box(B.bronze, uCorner - 0.045, vCorner - 0.045, zFloor, uCorner + 0.045, vCorner + 0.045, zFloor + winH, cBronze);
    for (const zBar of [zFloor, zFloor + winH - 0.06, zFloor + winH * 0.76]) {
      f.box(B.bronze, u0, vCorner - 0.06, zBar, u1, vCorner + 0.06, zBar + 0.06, cBronze);
      f.box(B.bronze, uCorner - 0.06, v0, zBar, uCorner + 0.06, v1, zBar + 0.06, cBronze);
    }
    const uMid = (u0 + u1) * 0.5;
    const vMid = (v0 + v1) * 0.5;
    f.box(B.bronze, uMid - 0.025, vCorner - 0.06, zFloor, uMid + 0.025, vCorner + 0.06, zFloor + winH, cBronze);
    f.box(B.bronze, uCorner - 0.06, vMid - 0.025, zFloor, uCorner + 0.06, vMid + 0.025, zFloor + winH, cBronze);
    // Projecting architectural limestone & warm-teak soffit eyebrow wrapping the glass corner
    const eu0 = u0 - 0.22, eu1 = u1 + 0.22;
    const ev0 = signV < 0 ? vCorner - 0.56 : v0 - 0.22;
    const ev1 = signV < 0 ? v1 + 0.22 : vCorner + 0.56;
    f.box(B.teak, eu0 + 0.04, ev0 + 0.04, zFloor + winH, eu1 - 0.04, ev1 - 0.04, zFloor + winH + 0.05, cTeakSoffit);
    f.box(B.limestone, eu0, ev0, zFloor + winH + 0.05, eu1, ev1, zFloor + winH + 0.16, cLime);
  };

  // Helper: architectural chamfered cedar/teak board-and-batten timber cladding (eliminates flat brown box facades!)
  const addTimberCladdingRibs = (f, u0, u1, vFace, z0, z1, faceSign = -1, {
    vertical = true, step = 0.42, ribCol = null, axis = 'v',
  } = {}) => {
    const col = ribCol || rgb('#6b482c');
    const d0 = faceSign < 0 ? -0.055 : 0.0;
    const d1 = faceSign < 0 ? 0.005 : 0.055;
    if (vertical) {
      for (let u = u0 + step * 0.5; u < u1 - 0.12; u += step) {
        if (axis === 'v') f.box(B.teak, u - 0.028, vFace + d0, z0, u + 0.028, vFace + d1, z1, col, 1.4);
        else f.box(B.teak, vFace + d0, u - 0.028, z0, vFace + d1, u + 0.028, z1, col, 1.4);
      }
    } else {
      for (let z = z0 + step; z < z1 - 0.10; z += step) {
        if (axis === 'v') f.box(B.teak, u0, vFace + d0, z - 0.024, u1, vFace + d1, z + 0.024, col, 1.4);
        else f.box(B.teak, vFace + d0, u0, z - 0.024, vFace + d1, u1, z + 0.024, col, 1.4);
      }
    }
  };

  // Helper: contemporary glass-and-bronze terrace balustrade segment (slim stanchions + tempered glass + teak top rail)
  const addGlassTerraceRail = (f, u0, u1, vPos, zBase, h = 0.96, axis = 'v') => {
    const boxAt = (du0, du1, dv0, dv1, z0, z1, bk, col) => {
      if (axis === 'v') f.box(bk, du0, dv0, z0, du1, dv1, z1, col);
      else f.box(bk, dv0, du0, z0, dv1, du1, z1, col);
    };
    boxAt(u0, u1, vPos - 0.025, vPos + 0.025, zBase + 0.08, zBase + h - 0.08, B.glassDay, cGlass);
    boxAt(u0, u1, vPos - 0.042, vPos + 0.042, zBase + h - 0.07, zBase + h, B.teak, cTeak);
    boxAt(u0, u1, vPos - 0.036, vPos + 0.036, zBase + 0.04, zBase + 0.09, B.bronze, cBronze);
    const nPosts = Math.max(2, Math.round((u1 - u0) / 1.85));
    for (let i = 0; i <= nPosts; i++) {
      const pu = u0 + (i / nPosts) * (u1 - u0);
      boxAt(pu - 0.026, pu + 0.026, vPos - 0.038, vPos + 0.038, zBase, zBase + h - 0.04, B.bronze, cBronze);
    }
  };

  // Helper: curated seasonal open-garden colorful flowerbed border (crossed alpha-tested botanical sprays!)
  const addGardenFlowerBorder = (f, u0, u1, vPos, theme = 'sakura_dahlia') => {
    const palettes = {
      autumn_maple:         [rgb('#c94d2e'), rgb('#df8834'), rgb('#ece2ce'), rgb('#b83c2c')],
      hydrangea_lavender:   [rgb('#8a9ad4'), rgb('#b29ad8'), rgb('#ebe8f2'), rgb('#6f85c4')],
      bougainvillea_jasmine:[rgb('#cf3478'), rgb('#e46aa4'), rgb('#f0ece0'), rgb('#b82a68')],
      sakura_dahlia:        [rgb('#e47aa6'), rgb('#df5a6c'), rgb('#f0e6d8'), rgb('#d68448')],
      marigold_rose:        [rgb('#df902c'), rgb('#d64e5a'), rgb('#ece4d0'), rgb('#e4a842')],
      winter_camellia:      [rgb('#d44c60'), rgb('#ece8e0'), rgb('#e28aa0'), rgb('#9eb08c')],
      winter_rose:          [rgb('#dc6278'), rgb('#eae4d8'), rgb('#b87cb8'), rgb('#e2929e')],
    };
    const pal = palettes[theme] || palettes.sakura_dahlia;
    const n = Math.max(4, Math.round((u1 - u0) / 0.65));
    for (let i = 0; i <= n; i++) {
      const pu = u0 + (i / n) * (u1 - u0);
      const pv = vPos + Math.sin(i * 1.9) * 0.24;
      const wp = f.pt(pu, pv, 0.0);
      addCrossedCard(B.bloom, wp[0], wp[1], wp[2], 0.56 + (i % 3) * 0.10, 0.50 + (i % 2) * 0.14,
        i * 1.13 + (rnd() - 0.5) * 0.4, pal[i % pal.length], 0.24, false);
    }
  };

  // Helper: wide Villa Aurelia double French glass balcony/terrace door (replaces blank upper terrace walls!)
  const addBP2PatioDoor = (f, u, v, zFloor, doorW, doorH, faceSign = -1, lit = true) => {
    const out = faceSign;
    const hw = doorW * 0.5;
    const dd0 = out < 0 ? -0.10 : 0.0;
    const dd1 = out < 0 ? 0.02 : 0.10;
    const g0 = out < 0 ? -0.06 : 0.015;
    const g1 = out < 0 ? -0.015 : 0.06;
    f.box(B.limestone, u - hw - 0.11, v + (out < 0 ? -0.14 : 0.0), zFloor, u - hw, v + (out < 0 ? 0.02 : 0.14), zFloor + doorH + 0.08, cLime);
    f.box(B.limestone, u + hw, v + (out < 0 ? -0.14 : 0.0), zFloor, u + hw + 0.11, v + (out < 0 ? 0.02 : 0.14), zFloor + doorH + 0.08, cLime);
    f.box(B.bronze, u - hw, v + dd0, zFloor, u + hw, v + dd1, zFloor + 0.06, cBronze);
    f.box(B.bronze, u - hw, v + dd0, zFloor + doorH - 0.06, u + hw, v + dd1, zFloor + doorH, cBronze);
    for (const mu of [-hw + 0.03, -hw * 0.34, 0, hw * 0.34, hw - 0.03]) {
      f.box(B.bronze, u + mu - 0.024, v + dd0, zFloor, u + mu + 0.024, v + dd1, zFloor + doorH, cBronze);
    }
    for (const mh of [0.35, 0.72]) {
      f.box(B.bronze, u - hw, v + dd0, zFloor + doorH * mh, u + hw, v + dd1, zFloor + doorH * mh + 0.04, cBronze);
    }
    f.box(lit ? B.winWarm : B.glassDay, u - hw + 0.04, v + g0, zFloor + 0.05, u + hw - 0.04, v + g1, zFloor + doorH - 0.05, lit ? cWinGlow : cGlass);
    // Crisp projecting cornice eyebrow
    f.box(B.limestone, u - hw - 0.22, v + (out < 0 ? -0.48 : -0.02), zFloor + doorH + 0.04, u + hw + 0.22, v + (out < 0 ? 0.02 : 0.48), zFloor + doorH + 0.13, cLime);
    f.box(B.teak, u - hw - 0.16, v + (out < 0 ? -0.40 : 0.0), zFloor + doorH + 0.005, u + hw + 0.16, v + (out < 0 ? 0.0 : 0.40), zFloor + doorH + 0.045, cTeakSoffit);
  };

  // Helper: sleek BP2 cantilevered charcoal-bronze & warm-teak louvered terrace pavilion + twin brass lanterns!
  const addLouveredPavilion = (f, u0, u1, v0, v1, zBase, h = 2.65, whiteBeams = false) => {
    const colFrame = whiteBeams ? rgb('#f5f3ee') : cBronze;
    const bkFrame = whiteBeams ? B.stucco : B.bronze;
    for (const u of [u0 + 0.14, u1 - 0.14]) for (const v of [v0 + 0.14, v1 - 0.14]) {
      f.box(B.limestone, u - 0.17, v - 0.17, zBase, u + 0.17, v + 0.17, zBase + 0.36, cLime);
      f.box(whiteBeams ? B.stucco : B.bronze, u - 0.085, v - 0.085, zBase + 0.36, u + 0.085, v + 0.085, zBase + h, whiteBeams ? rgb('#f5f3ee') : cBronze);
    }
    f.box(bkFrame, u0 - 0.28, v0 - 0.28, zBase + h, u1 + 0.28, v0 + 0.16, zBase + h + 0.18, colFrame);
    f.box(bkFrame, u0 - 0.28, v1 - 0.16, zBase + h, u1 + 0.28, v1 + 0.28, zBase + h + 0.18, colFrame);
    f.box(bkFrame, u0 - 0.28, v0 - 0.28, zBase + h, u0 + 0.16, v1 + 0.28, zBase + h + 0.18, colFrame);
    f.box(bkFrame, u1 - 0.16, v0 - 0.28, zBase + h, u1 + 0.28, v1 + 0.28, zBase + h + 0.18, colFrame);
    const step = 0.42;
    for (let u = u0 + 0.22; u < u1 - 0.18; u += step) {
      f.box(whiteBeams ? B.stucco : B.teak, u - 0.045, v0 - 0.22, zBase + h + 0.03, u + 0.045, v1 + 0.22, zBase + h + 0.15,
        whiteBeams ? rgb('#f6f4ef') : cTeakSoffit);
    }
    // Twin glowing warm brass pendant lanterns!
    for (const frac of [0.34, 0.66]) {
      const lu = u0 + (u1 - u0) * frac, lv = (v0 + v1) * 0.5;
      f.cyl(B.brass, lu, lv, zBase + h - 0.56, zBase + h, 0.015, 0.015, 5, cBrass);
      f.cyl(B.lampGlow, lu, lv, zBase + h - 0.78, zBase + h - 0.54, 0.11, 0.10, 7, cLamp);
    }
  };

  // Helper: Flagship Villa Aurelia Garden Pergola (matches monsoon_home_garden.png: white square stucco columns,
  // bold charcoal-bronze header girders, projecting honey-teak rafters, hanging brass lanterns & cobalt garden urns!)
  const addGardenPergola = (f, u0, u1, v0, v1, zGround, wallCol) => {
    const h = 2.82;
    const colsU = [u0 + 0.20, u1 - 0.20];
    const colsV = [v0 + 0.20, v1 - 0.20];
    for (const cu of colsU) for (const cv of colsV) {
      f.box(B.plinth, cu - 0.20, cv - 0.20, -0.05, cu + 0.20, cv + 0.20, 0.36, cPlinth);
      f.box(B.stucco, cu - 0.15, cv - 0.15, 0.36, cu + 0.15, cv + 0.15, h, wallCol, 2.0);
    }
    // Twin charcoal-bronze main girders running along u
    for (const cv of colsV) {
      f.box(B.bronze, u0 - 0.38, cv - 0.11, h, u1 + 0.38, cv + 0.11, h + 0.20, cBronze);
    }
    // Warm overhanging honey-teak cross rafters
    const step = 0.52;
    for (let ru = u0 - 0.12; ru <= u1 + 0.12; ru += step) {
      f.box(B.teak, ru - 0.05, v0 - 0.36, h + 0.12, ru + 0.05, v1 + 0.36, h + 0.24, cTeakSoffit);
    }
    // Twin glowing brass-stemmed Villa Aurelia square-cylinder lanterns!
    for (const frac of [0.32, 0.68]) {
      const lu = u0 + (u1 - u0) * frac, lv = (v0 + v1) * 0.5;
      f.cyl(B.brass, lu, lv, h - 0.44, h + 0.12, 0.016, 0.016, 5, cBrass);
      f.cyl(B.lampGlow, lu, lv, h - 0.72, h - 0.42, 0.12, 0.12, 8, cLamp);
      f.cyl(B.bronze, lu, lv, h - 0.44, h - 0.40, 0.14, 0.14, 8, cBronze);
    }
    // Royal cobalt-blue glazed ceramic garden urns flanking the pergola entry (feathered botanical sprays, zero plastic spheres!)
    for (const [uu, uv] of [[u0 - 0.32, v1 + 0.12], [u1 + 0.32, v1 + 0.12]]) {
      f.cyl(B.cobalt, uu, uv, 0.0, 0.44, 0.16, 0.23, 10, cCobalt);
      f.cyl(B.cobalt, uu, uv, 0.44, 0.56, 0.23, 0.18, 10, cCobalt);
      const up = f.pt(uu, uv, 0.52);
      addCrossedCard(B.bloom, up[0], up[1], up[2], 0.46, 0.44, 0.4, rgb('#df4f8c'), 0.22, false);
      addCrossedCard(B.bloom, up[0], up[1], up[2] + 0.04, 0.36, 0.36, 1.25, rgb('#ede6d8'), 0.26, false);
    }
    // Lush climbing bougainvillea requested right onto the pergola piers!
    const pB1 = f.pt(u0 + 0.15, v1 - 0.10, 0);
    const pB2 = f.pt(u1 - 0.15, v0 + 0.10, 0);
    villaPlants.push({ species: 'bougainvillea_cascade', x: pB1[0], y: pB1[1], z: zGround, scale: 1.02 });
    villaPlants.push({ species: 'bougainvillea_cascade', x: pB2[0], y: pB2[1], z: zGround, scale: 0.94 });
  };

  // Helper: architectural vertical teak louver privacy screen (modern luxury Villa Aurelia detail!)
  const addTeakLouvers = (f, u0, u1, vPos, z0, z1, step = 0.22) => {
    f.box(B.bronze, u0 - 0.04, vPos - 0.05, z0, u1 + 0.04, vPos + 0.05, z0 + 0.06, cBronze);
    f.box(B.bronze, u0 - 0.04, vPos - 0.05, z1 - 0.06, u1 + 0.04, vPos + 0.05, z1, cBronze);
    for (let lu = u0 + 0.08; lu < u1 - 0.04; lu += step) {
      f.box(B.teak, lu - 0.032, vPos - 0.045, z0 + 0.05, lu + 0.032, vPos + 0.045, z1 - 0.05, cTeak);
    }
  };

  // Helper: outdoor white patio table + 4 chairs vignette on estate lawn (mirrors hero_bungalow.png right lawn!)
  const addLawnPatioSet = (f, tu, tv) => {
    f.cyl(B.limestone, tu, tv, 0, 0.72, 0.045, 0.045, 6, cLime);
    f.cyl(B.limestone, tu, tv, 0.72, 0.77, 0.58, 0.58, 10, rgb('#ede8de'));
    for (const a of [0.3, 1.87, 3.44, 5.01]) {
      const cu = tu + Math.cos(a) * 0.88, cv = tv + Math.sin(a) * 0.88;
      f.box(B.limestone, cu - 0.22, cv - 0.22, 0.42, cu + 0.22, cv + 0.22, 0.47, rgb('#ebe6dc'));
      f.box(B.limestone, cu - 0.20, cv - 0.20, 0.0, cu - 0.14, cv - 0.14, 0.42, cLime);
      f.box(B.limestone, cu + 0.14, cv + 0.14, 0.0, cu + 0.20, cv + 0.20, 0.42, cLime);
    }
  };

  // Helper: outdoor dark-bronze up/down sconce beside verandas & grouped windows
  const addSconce = (f, u, v, z, out = -1) => {
    const dv0 = out < 0 ? -0.10 : 0.0;
    const dv1 = out < 0 ? 0.0 : 0.10;
    f.box(B.bronze, u - 0.055, v + dv0, z - 0.14, u + 0.055, v + dv1, z + 0.14, cBronze);
    f.box(B.lampGlow, u - 0.048, v + dv0 - out * -0.005, z - 0.16, u + 0.048, v + dv1, z - 0.13, cLamp);
    f.box(B.lampGlow, u - 0.048, v + dv0, z + 0.13, u + 0.048, v + dv1, z + 0.16, cLamp);
  };

  // ---- 1. Build All Curated Neighbor Bungalows (360-degree Flagship Villa Aurelia Quality!) ----
  spec.villas.forEach((v, idx) => {
    const [cx, cy] = v.center;
    const [w, d] = v.size;
    const hw = w * 0.5, hd = d * 0.5;
    const zGround = sampler.landHeight(cx, cy);
    const f = new Frame2D(cx, cy, zGround, v.yaw || 0);
    const wallCol = rgb(TONE_HEX[v.tone] || TONE_HEX.ivory);
    const accentCol = rgb(TONE_HEX[v.tone === 'ivory' ? 'cream' : 'ivory']);
    const arch = v.archetype;
    const isSingle = arch === 'garden_pavilion';
    const isComo = arch === 'como_loggia';
    const isSant = arch === 'santorini_step';
    const isLWing = arch === 'canal_lwing';
    const isAlpineChalet = arch === 'alpine_chalet';
    const isLondonGeorgian = arch === 'london_georgian';
    const isPebbleBungalow = arch === 'pebble_cove_bp2';
    const showcaseEntry = v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    const isShowcase = Boolean(showcaseEntry);
    const isBackEstate = Boolean(v.backEstate);

    // Ground plinth (0.58 m honed warm stone-grey + crisp limestone drip cap matching Villa Aurelia!)
    const hPl = isPebbleBungalow ? 0.42 : 0.58;
    const hG = 3.55;
    const hU = isSingle ? 0 : 3.35;
    // Solid building collision box ONLY around non-enterable procedural house masses (keeps entire surrounding lawn OPEN
    // and leaves ALL walk-in showcase houses & Pebble-Cove Bungalow freely enterable through real open doorways!)
    const isWalkableShowcase = Boolean(isShowcase && showcaseEntry.collider?.binZlibB64);
    const collTop = isShowcase ? Math.max(8.5, showcaseEntry.height || 10.0) : (hPl + hG + (isSingle ? 1.6 : hU + 1.4));
    if (!isPebbleBungalow && !isWalkableShowcase) {
      addRotBox(obstacleB, cx, cy, zGround + collTop * 0.5, w + 0.25, d + 0.25, collTop, v.yaw || 0);
    }

    // ---- Special Archetype D: Authentic Real Showcase Architecture (Baked from MyVerandah / FloorForge Projects!) ----
    if (isShowcase) {
      const bndPack = (v.ownBoundary && showcaseEntry.boundary?.binZlibB64) ? showcaseEntry.boundary : null;
      const hasOwnBnd = Boolean(bndPack);
      const cb = Array.isArray(showcaseEntry.coreBounds) && showcaseEntry.coreBounds.length === 4
        ? showcaseEntry.coreBounds
        : [-Math.max(1.0, hw - 1.1), -Math.max(1.0, hd - 2.6), Math.max(1.0, hw - 1.1), Math.max(1.0, hd - 2.6)];
      if (isWalkableShowcase) {
        showcasePlacements.push({
          id: v.id,
          title: v.title || showcaseEntry.title || v.showcaseId,
          slug: v.showcaseId,
          ownBoundary: hasOwnBnd,
          cx,
          cy,
          zGround,
          yaw: v.yaw || 0,
          cosY: f.c,
          sinY: f.s,
          hw,
          hd,
          coreBounds: cb,
          height: showcaseEntry.height || 10.0,
          entryU: Number.isFinite(showcaseEntry.entryU) ? showcaseEntry.entryU : 0,
          walkFloors: showcaseEntry.walkFloors || [],
          interiorAsset: showcaseEntry.interiorAsset || null,
          entry: showcaseEntry,
          bvh: null,
          bvhGeo: null,
          interiorGroup: null,
          interiorGeos: [],
          loading: false,
          failed: false,
          lastTouch: 0,
        });
      }

      const emitPackedMesh = (pack, buf, routeWindowsToGlass) => {
        if (!pack || !buf || !Array.isArray(pack.buckets)) return;
        const [m0, m1, m2] = pack.min;
        const [sz0, sz1, sz2] = pack.size;
        const inv65535 = 1 / 65535;
        const inv255 = 1 / 255;
        const cosY = f.c, sinY = f.s;

        for (const rec of pack.buckets) {
          const targetKey = (routeWindowsToGlass && (rec.bucket === 'glassDay' || rec.bucket === 'winWarm'))
            ? 'showcaseGlass'
            : rec.bucket;
          const bk = B[targetKey] || B.stucco;
          const vcount = rec.vcount;
          const icount = rec.icount;
          if (!vcount || !icount) continue;

          const posQ = new Uint16Array(buf, rec.pos, vcount * 3);
          const norQ = new Int8Array(buf, rec.nor, vcount * 3);
          const colU8 = new Uint8Array(buf, rec.col, vcount * 3);
          const idxArr = rec.idxType === 'u16'
            ? new Uint16Array(buf, rec.idx, icount)
            : new Uint32Array(buf, rec.idx, icount);

          const invTile = 1 / (SHOWCASE_TILE_BY_BUCKET[rec.bucket] || 2.2);
          const tPos = new Float32Array(vcount * 3);
          const tNor = new Float32Array(vcount * 3);
          const tUv = new Float32Array(vcount * 2);
          const tCol = new Float32Array(vcount * 3);

          for (let vi = 0; vi < vcount; vi++) {
            const j3 = vi * 3;
            const j2 = vi * 2;
            const lu = m0 + posQ[j3] * inv65535 * sz0;
            const lv = m1 + posQ[j3 + 1] * inv65535 * sz1;
            const lw = m2 + posQ[j3 + 2] * inv65535 * sz2;

            const lnx = norQ[j3], lny = norQ[j3 + 1], lnz = norQ[j3 + 2];
            const nl = Math.hypot(lnx, lny, lnz) || 1;
            const nu = lnx / nl, nv = lny / nl, nw = lnz / nl;

            const wx = cx + lu * cosY - lv * sinY;
            const wy = cy + lu * sinY + lv * cosY;
            const wz = zGround + lw;
            tPos[j3] = wx;
            tPos[j3 + 1] = wz;
            tPos[j3 + 2] = -wy;

            const wnx = nu * cosY - nv * sinY;
            const wny = nu * sinY + nv * cosY;
            tNor[j3] = wnx;
            tNor[j3 + 1] = nw;
            tNor[j3 + 2] = -wny;

            if (Math.abs(nw) > 0.65) {
              tUv[j2] = lu * invTile;
              tUv[j2 + 1] = lv * invTile;
            } else if (Math.abs(nu) > Math.abs(nv)) {
              tUv[j2] = lv * invTile;
              tUv[j2 + 1] = lw * invTile;
            } else {
              tUv[j2] = lu * invTile;
              tUv[j2 + 1] = lw * invTile;
            }

            tCol[j3] = colU8[j3] * inv255;
            tCol[j3 + 1] = colU8[j3 + 1] * inv255;
            tCol[j3 + 2] = colU8[j3 + 2] * inv255;
          }

          const outPos = bk.pos, outNor = bk.nor, outUv = bk.uv, outCol = bk.col;
          for (let k = 0; k < icount; k++) {
            const vi = idxArr[k];
            const j3 = vi * 3;
            const j2 = vi * 2;
            outPos.push(tPos[j3], tPos[j3 + 1], tPos[j3 + 2]);
            outNor.push(tNor[j3], tNor[j3 + 1], tNor[j3 + 2]);
            outUv.push(tUv[j2], tUv[j2 + 1]);
            outCol.push(tCol[j3], tCol[j3 + 1], tCol[j3 + 2]);
          }
        }
      };

      const buf = decodeShowcasePayload(showcaseEntry);
      if (buf) {
        // Recessed stone foundation skirt strictly beneath structural wall core (never buries rear pools, porches, or yards!)
        const skirtTop = Number.isFinite(showcaseEntry.skirtTopZ) ? Math.min(0.0, showcaseEntry.skirtTopZ) : -0.02;
        if (cb[2] > cb[0] + 0.5 && cb[3] > cb[1] + 0.5) {
          f.box(B.plinth, cb[0], cb[1], -1.15, cb[2], cb[3], skirtTop, cPlinth, 2.0, 0.78);
        }
        // Also skirt beneath front arrival steps on sloped hills (center-row AND bounded hillside estates like v-back-west)
        // so zero step edge floats above the sloped hillside mesh!
        const eSpan = Array.isArray(showcaseEntry.entrySpan) && showcaseEntry.entrySpan.length === 2 ? showcaseEntry.entrySpan : null;
        if (eSpan && eSpan[1] > eSpan[0] + 0.8) {
          const skV0 = Math.max((showcaseEntry.min?.[1] ?? (cb[1] - 2.65)) + 0.04, cb[1] - 2.65);
          const uMidE = (eSpan[0] + eSpan[1]) * 0.5;
          const pFront = f.pt(uMidE, cb[1] - 1.6, 0);
          const pToe = f.pt(uMidE, skV0, 0);
          const mFnSkirt = sampler.terrainMeshHeight || sampler.landHeight;
          const minFrontZ = Math.min(
            sampler.landHeight(pFront[0], pFront[1]),
            mFnSkirt(pFront[0], pFront[1]),
            sampler.landHeight(pToe[0], pToe[1]),
            mFnSkirt(pToe[0], pToe[1]),
          );
          if (minFrontZ < zGround - 0.01 && skV0 < cb[1] - 0.1) {
            f.box(B.plinth, eSpan[0] + 0.35, skV0, -0.65, eSpan[1] - 0.35, cb[1], skirtTop, cPlinth, 2.0, 0.78);
          }
        }
        emitPackedMesh(showcaseEntry, buf, isWalkableShowcase);
      }

      if (hasOwnBnd) {
        // Mount this outside/new house's OWN authentic compound boundary wall, piers, cap lamps, slats & wall planters!
        const bndBuf = decodeZlibB64(bndPack.binZlibB64, `bnd:${v.showcaseId}:${bndPack.gzBytes || bndPack.tris}`);
        if (bndBuf) emitPackedMesh(bndPack, bndBuf, false);

        // Cascading pink, blush-rose & jasmine floral vines draping gracefully DOWN over each wall planter trough
        // (matching MyVerandah Villa Azure Coastal & Villa Aurelia hanging wall planters!)
        const cLeafPl = calibratedRgb('#386630', 1.0, 0.055, 0.16);
        const cLeafLime = calibratedRgb('#55843c', 1.0, 0.09, 0.22);
        const cPlPal = [
          calibratedRgb('#e26c9a', 1.0, 0.18, 0.46),
          calibratedRgb('#f19cb8', 1.0, 0.28, 0.58),
          calibratedRgb('#f3d0dc', 1.0, 0.44, 0.68),
          calibratedRgb('#df7466', 1.0, 0.16, 0.40),
        ];
        for (let pi = 0; pi < (bndPack.wallPlanters || []).length; pi++) {
          const wp = bndPack.wallPlanters[pi];
          const [pu, pv, pz, pSpan, pAxis = 'u'] = wp;
          const nClumps = Math.max(5, Math.round((pSpan || 1.0) * 6));
          for (let ci = 0; ci < nClumps; ci++) {
            const frac = nClumps === 1 ? 0 : (ci / (nClumps - 1) - 0.5);
            const spanOff = frac * (pSpan * 0.88);
            const outU = pAxis === 'v' ? 0.11 : 0;
            const outV = pAxis === 'u' ? -0.11 : 0;
            const du = pAxis === 'u' ? spanOff : outU;
            const dv = pAxis === 'v' ? spanOff : outV;
            // Upper lush foliage pillow hugging trough lip
            const ptLeaf = f.pt(pu + du * (pAxis === 'u' ? 1 : 0.6), pv + dv * (pAxis === 'v' ? 1 : 0.6), pz - 0.03);
            addCrossedCard(B.bloom, ptLeaf[0], ptLeaf[1], ptLeaf[2], 0.26, 0.20, (pi * 3 + ci) * 0.9, ci % 2 === 0 ? cLeafPl : cLeafLime, 0.12, false);
            // Trailing cascade draping DOWN the front wall face (matching media_1797565323251_8d6a2481.jpg!)
            const drapeZ = -0.08 - ((ci * 37 + pi * 13) % 4) * 0.055;
            const ptFl = f.pt(pu + du + (pAxis === 'v' ? 0.04 : 0), pv + dv + (pAxis === 'u' ? -0.04 : 0), pz + drapeZ);
            const flCol = cPlPal[(pi + ci) % cPlPal.length];
            addCrossedCard(B.bloom, ptFl[0], ptFl[1], ptFl[2], 0.24, 0.24, (pi * 5 + ci) * 1.15, flCol, 0.16, false);
            if (ci % 2 === 1) {
              const ptTip = f.pt(pu + du + (pAxis === 'v' ? 0.06 : 0), pv + dv + (pAxis === 'u' ? -0.06 : 0), pz + drapeZ - 0.12);
              addCrossedCard(B.bloom, ptTip[0], ptTip[1], ptTip[2], 0.18, 0.20, (pi * 7 + ci) * 1.4, cPlPal[(pi + ci + 1) % cPlPal.length], 0.14, false);
            }
          }
        }

        // Seamless stone-bordered terracotta connector walkways, terraced garden steps & terrain-hugging sloped ramps
        // reaching cleanly from EVERY open gate straight to the promenade/avenue curb (zero floating/blocky drop-offs!).
        const cApronTerra = calibratedRgb('#a2594a', 1.0, 0.12, 0.26);
        const cLimeBot = rgb(cLime, 0.86);
        const tierPaths = (spec.paths || []).filter((p) => p.tier <= 2 && p.points?.length >= 2);
        const distToPathCurb = (wx, wy) => {
          let best = 1e9;
          let zOffset = 0.044;
          for (const p of tierPaths) {
            const hwP = (p.width || 3.0) * 0.5;
            const pts = p.points;
            for (let i = 0; i < pts.length - 1; i++) {
              const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
              const dx = bx - ax, dy = by - ay;
              const l2 = dx * dx + dy * dy;
              const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((wx - ax) * dx + (wy - ay) * dy) / l2)) : 0;
              const d = Math.hypot(wx - (ax + dx * t), wy - (ay + dy * t)) - hwP;
              if (d < best) {
                best = d;
                zOffset = p.surface === 'promenade' ? 0.048 : p.surface === 'gravel' ? 0.036 : 0.044;
              }
            }
          }
          return { dist: best, zOffset };
        };
        const sampleBandTerrain = (uA, uB, vv) => {
          const uM = (uA + uB) * 0.5;
          const pL = f.pt(uA, vv, 0);
          const pM = f.pt(uM, vv, 0);
          const pR = f.pt(uB, vv, 0);
          const zL = sampler.landHeight(pL[0], pL[1]) - zGround;
          const zM = sampler.landHeight(pM[0], pM[1]) - zGround;
          const zR = sampler.landHeight(pR[0], pR[1]) - zGround;
          const mFn = sampler.terrainMeshHeight || sampler.landHeight;
          const mL = mFn(pL[0], pL[1]) - zGround;
          const mM = mFn(pM[0], pM[1]) - zGround;
          const mR = mFn(pR[0], pR[1]) - zGround;
          return {
            min: Math.min(zL, zM, zR, mL, mM, mR),
            mid: Math.max(zM, mM),
            max: Math.max(zL, zM, zR, mL, mM, mR),
          };
        };
        const isAurelia = v.showcaseId === 'villa-aurelia';
        for (const g of (bndPack.gateOpenings || [])) {
          const [gu0, gu1, gv] = g;
          const gateW = gu1 - gu0;
          if (!(gateW > 0.5)) continue;
          const gMid = (gu0 + gu1) * 0.5;
          // March straight outward along -v until kissing the nearest promenade/avenue curb (max 6.2 m, never entering water!)
          let reach = 1.65;
          let pathZOffset = 0.044;
          let hitCurb = false;
          for (let d = 0.6; d <= 6.2; d += 0.2) {
            const pTest = f.pt(gMid, gv - d, 0);
            if (sampler.isWater(pTest[0], pTest[1], 0.6)) break;
            const hit = distToPathCurb(pTest[0], pTest[1]);
            if (hit.dist <= 0.12) {
              reach = Math.min(6.2, d + 0.22);
              pathZOffset = hit.zOffset;
              hitCurb = true;
              break;
            }
          }
          // On sloped hillside approaches, extend the toe 0.42 m further onto the paved avenue edge so it lands
          // squarely on the flat avenue ribbon clear of any concave hillside grass chord!
          if (hitCurb) {
            const pProbe = f.pt(gMid, gv - reach, 0);
            if (Math.abs(sampler.landHeight(pProbe[0], pProbe[1]) - zGround) > 0.14) {
              const extReach = Math.min(6.4, reach + 0.42);
              const pExt = f.pt(gMid, gv - extReach, 0);
              if (!sampler.isWater(pExt[0], pExt[1], 0.6)) reach = extReach;
            }
          }
          const apV0 = gv - reach;
          // For Villa Aurelia, stop cleanly at the base of the 2 Jaisalmer gate steps (gv - 0.52) so steps stay crisp!
          const apV1 = isAurelia ? (gv - 0.46) : (gv + 0.22);
          const span = apV1 - apV0;
          if (span <= 0.25) continue;
          const endPt = f.pt(gMid, apV0, 0);
          if (sampler.isWater(endPt[0], endPt[1], 0.4)) continue;

          const startBand = sampleBandTerrain(gu0 - 0.10, gu1 + 0.10, apV0);
          const midBand = sampleBandTerrain(gu0 - 0.10, gu1 + 0.10, (apV0 + apV1) * 0.5);
          const gateBand = sampleBandTerrain(gu0 - 0.10, gu1 + 0.10, apV1);
          const zEnd = startBand.max + pathZOffset;
          const zGate = Math.max(0.038, gateBand.max + 0.038);
          const totalRise = zGate - zEnd;
          const maxRelief = Math.max(Math.abs(totalRise), Math.abs(midBand.max + pathZOffset - zGate));
          const pedStepPlan = (maxRelief > 0.12 && gateW < 2.10)
            ? computeSlopedPedestrianSteps(apV0, apV1, zEnd, zGate)
            : null;
          const behindBand = (pedStepPlan && !isAurelia)
            ? sampleBandTerrain(gu0, gu1, apV1 + 0.14)
            : null;
          const needInnerBridge = Boolean(behindBand && behindBand.min < -0.05);
          const exclV1 = needInnerBridge ? (apV1 + 0.16) : apV1;
          const apMid = f.pt(gMid, (apV0 + exclV1) * 0.5, 0);
          apronExclusions.push({
            kind: 'obb',
            cx: apMid[0],
            cy: apMid[1],
            hx: gateW * 0.5 + 0.14,
            hy: (exclV1 - apV0) * 0.5 + 0.08,
            yaw: v.yaw || 0,
            pad: 0.12,
            label: 'villa-gate-apron',
          });

          if (maxRelief <= 0.12) {
            // Flat lakeside / terrace plot: crisp flush limestone-bordered terracotta connector walkway.
            const zBot = Math.min(startBand.min, midBand.min, gateBand.min, 0.0) - 0.10;
            f.box(B.limestone, gu0 - 0.08, apV0, zBot, gu1 + 0.08, apV1, 0.028, cLime, 1.8);
            f.box(B.paver, gu0 + 0.06, apV0 + 0.06, 0.022, gu1 - 0.06, apV1 - 0.04, 0.038, cApronTerra, 1.0);
            pushQuad(
              walkB,
              f.pt(gu0 - 0.06, apV0, 0.040), f.pt(gu1 + 0.06, apV0, 0.040),
              f.pt(gu1 + 0.06, apV1, 0.040), f.pt(gu0 - 0.06, apV1, 0.040),
              [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1],
            );
          } else if (pedStepPlan) {
            // Sloped pedestrian gate: crisp terraced limestone & terracotta garden steps rising cleanly from the avenue curb,
            // with a compact gateway threshold sill tucked inside the piers so upper treads hug the hillside cleanly!
            const { nSteps, steps } = pedStepPlan;
            let prevZ = zEnd;
            for (const { s, vs0, vs1, zLin } of steps) {
              const bFront = sampleBandTerrain(gu0 - 0.14, gu1 + 0.14, vs0);
              const bMid = sampleBandTerrain(gu0 - 0.14, gu1 + 0.14, (vs0 + vs1) * 0.5);
              const bBack = sampleBandTerrain(gu0 - 0.14, gu1 + 0.14, vs1);
              const zTop = s === nSteps - 1
                ? zGate
                : Math.min(zGate, Math.max(prevZ + 0.02, zLin, Math.max(bFront.max, bMid.max, bBack.max) + 0.042));
              const zBot = Math.min(bFront.min, bMid.min, bBack.min, prevZ) - 0.22;
              const sameAsPrev = s > 0 && Math.abs(zTop - prevZ) < 1e-4;
              const vNose0 = sameAsPrev ? vs0 : (vs0 - 0.016);
              const vOverlap = (s < nSteps - 1 && zTop < zGate - 1e-4) ? Math.min(apV1, vs1 + 0.035) : vs1;
              // Honed limestone waist + crisp projecting bullnose tread + terracotta paver inlay
              f.box(B.limestone, gu0 - 0.09, vs0 + 0.012, zBot, gu1 + 0.09, vOverlap, zTop - 0.032, cLime, 1.8, 0.86);
              f.box(B.limestone, gu0 - 0.11, vNose0, zTop - 0.032, gu1 + 0.11, vOverlap, zTop, cLime, 1.8);
              f.box(B.paver, gu0 + 0.04, vs0 + 0.055, zTop - 0.004, gu1 - 0.04, vs1 - 0.015, zTop + 0.008, cApronTerra, 1.0);
              // Low stepped limestone cheek curbs meeting flush step-to-step (zero coplanar side-face z-fighting!)
              const cV0 = s === 0 ? vs0 - 0.01 : vs0;
              const cV1 = s === nSteps - 1 ? apV1 : vs1;
              f.box(B.limestone, gu0 - 0.14, cV0, zBot, gu0 - 0.05, cV1, zTop + 0.045, cLime, 1.8, 0.86);
              f.box(B.limestone, gu1 + 0.05, cV0, zBot, gu1 + 0.14, cV1, zTop + 0.045, cLime, 1.8, 0.86);
              pushQuad(
                walkB,
                f.pt(gu0 - 0.08, vs0 - 0.015, zTop + 0.008), f.pt(gu1 + 0.08, vs0 - 0.015, zTop + 0.008),
                f.pt(gu1 + 0.08, Math.min(apV1 + 0.02, vs1 + 0.025), zTop + 0.008), f.pt(gu0 - 0.08, Math.min(apV1 + 0.02, vs1 + 0.025), zTop + 0.008),
                [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1],
              );
              prevZ = zTop;
            }
            if (needInnerBridge) {
              // Flush honed limestone gateway threshold landing bridging cleanly from gate sill to front arrival step
              // so zero dark terrain trench or vertical dip exists behind the piers on sloped plots!
              const brBot = behindBand.min - 0.22;
              f.box(B.limestone, gu0 + 0.01, apV1, brBot, gu1 - 0.01, apV1 + 0.16, zGate - 0.002, cLime, 1.8);
              pushQuad(
                walkB,
                f.pt(gu0 - 0.04, apV1, zGate + 0.008), f.pt(gu1 + 0.04, apV1, zGate + 0.008),
                f.pt(gu1 + 0.04, apV1 + 0.16, zGate + 0.008), f.pt(gu0 - 0.04, apV1 + 0.16, zGate + 0.008),
                [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1],
              );
            }
          } else {
            // Sloped wide driveway / main gate (or uphill connector): sleek terrain-hugging sloped terracotta ramp
            // with low beveled limestone side curbs and buried hillside skirts — smoothly walkable & Activa-rideable!
            const nSeg = Math.max(4, Math.ceil(span / 0.36));
            const uOL = gu0 - 0.12;
            const uIL = gu0 + 0.06;
            const uIR = gu1 - 0.06;
            const uOR = gu1 + 0.12;
            const curbLift = 0.016;
            const curbLiftAt = (idx) => (idx === 0 ? 0.004 : curbLift);
            const vs = new Float64Array(nSeg + 1);
            const zTop = new Float64Array(nSeg + 1);
            const zBot = new Float64Array(nSeg + 1);
            const arcS = new Float64Array(nSeg + 1);
            for (let k = 0; k <= nSeg; k++) {
              const t = k / nSeg;
              const vk = apV0 + span * t;
              const band = sampleBandTerrain(uOL, uOR, vk);
              const zLin = zEnd + totalRise * t;
              const zk = k === 0 ? zEnd : k === nSeg ? zGate : Math.max(zLin, band.max + 0.042);
              vs[k] = vk;
              zTop[k] = zk;
              zBot[k] = Math.min(band.min, zk) - 0.24;
              if (k > 0) arcS[k] = arcS[k - 1] + Math.hypot(vk - vs[k - 1], zk - zTop[k - 1]);
            }
            const invL = 1 / 1.8;
            for (let k = 0; k < nSeg; k++) {
              const v0 = vs[k], v1 = vs[k + 1];
              const z0 = zTop[k], z1 = zTop[k + 1];
              const b0 = zBot[k], b1 = zBot[k + 1];
              const s0 = arcS[k], s1 = arcS[k + 1];
              // Center sloped terracotta hex-paver surface
              const p00 = f.pt(uIL, v0, z0), p10 = f.pt(uIR, v0, z0);
              const p11 = f.pt(uIR, v1, z1), p01 = f.pt(uIL, v1, z1);
              const nTop = faceNormal(p00, p10, p11);
              pushQuad(B.paver, p00, p10, p11, p01, nTop, [uIL, s0], [uIR, s0], [uIR, s1], [uIL, s1], cApronTerra);
              // Walkable sloped BVH quad spanning full curb-to-curb width
              const w00 = f.pt(uOL + 0.02, v0, z0 + 0.002), w10 = f.pt(uOR - 0.02, v0, z0 + 0.002);
              const w11 = f.pt(uOR - 0.02, v1, z1 + 0.002), w01 = f.pt(uOL + 0.02, v1, z1 + 0.002);
              pushQuad(walkB, w00, w10, w11, w01, faceNormal(w00, w10, w11), [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
              // Left & right slim beveled limestone border curbs + hillside-buried outer skirts
              const c0 = z0 + curbLiftAt(k), c1 = z1 + curbLiftAt(k + 1);
              const lOL0 = f.pt(uOL, v0, c0), lIL0 = f.pt(uIL, v0, c0), lIL1 = f.pt(uIL, v1, c1), lOL1 = f.pt(uOL, v1, c1);
              const lBO0 = f.pt(uOL, v0, b0), lBO1 = f.pt(uOL, v1, b1);
              pushQuad(B.limestone, lOL0, lIL0, lIL1, lOL1, faceNormal(lOL0, lIL0, lIL1), [uOL * invL, s0 * invL], [uIL * invL, s0 * invL], [uIL * invL, s1 * invL], [uOL * invL, s1 * invL], cLime);
              pushQuad(B.limestone, lBO1, lBO0, lOL0, lOL1, faceNormal(lBO1, lBO0, lOL0), [s1 * invL, b1 * invL], [s0 * invL, b0 * invL], [s0 * invL, c0 * invL], [s1 * invL, c1 * invL], cLimeBot, cLimeBot, cLime, cLime);
              pushQuad(B.limestone, p00, p01, lIL1, lIL0, faceNormal(p00, p01, lIL1), [s0 * invL, 0], [s1 * invL, 0], [s1 * invL, 0.02], [s0 * invL, 0.02], cLime);

              const rIR0 = f.pt(uIR, v0, c0), rOR0 = f.pt(uOR, v0, c0), rOR1 = f.pt(uOR, v1, c1), rIR1 = f.pt(uIR, v1, c1);
              const rBO0 = f.pt(uOR, v0, b0), rBO1 = f.pt(uOR, v1, b1);
              pushQuad(B.limestone, rIR0, rOR0, rOR1, rIR1, faceNormal(rIR0, rOR0, rOR1), [uIR * invL, s0 * invL], [uOR * invL, s0 * invL], [uOR * invL, s1 * invL], [uIR * invL, s1 * invL], cLime);
              pushQuad(B.limestone, rBO0, rBO1, rOR1, rOR0, faceNormal(rBO0, rBO1, rOR1), [s0 * invL, b0 * invL], [s1 * invL, b1 * invL], [s1 * invL, c1 * invL], [s0 * invL, c0 * invL], cLimeBot, cLimeBot, cLime, cLime);
              pushQuad(B.limestone, p11, p10, rIR0, rIR1, faceNormal(p11, p10, rIR0), [s1 * invL, 0], [s0 * invL, 0], [s0 * invL, 0.02], [s1 * invL, 0.02], cLime);
            }
            // Flush watertight front toe caps (tucked smoothly into avenue pavers with zero raised bar across terracotta!)
            // and flush back gate-sill caps
            const emitRampEndCap = (vCap, zCap, bCap, cLift, faceBack) => {
              const spans = [
                [uOL, uIL, zCap + cLift, B.limestone, cLime, cLimeBot],
                [uIL, uIR, zCap, B.paver, cApronTerra, rgb(cApronTerra, 0.86)],
                [uIR, uOR, zCap + cLift, B.limestone, cLime, cLimeBot],
              ];
              for (const [ua, ub, zt, bkt, cT, cB] of spans) {
                const bl = f.pt(ua, vCap, bCap), br = f.pt(ub, vCap, bCap);
                const tr = f.pt(ub, vCap, zt), tl = f.pt(ua, vCap, zt);
                if (faceBack) {
                  pushQuad(bkt, br, bl, tl, tr, faceNormal(br, bl, tl), [0, 0], [1, 0], [1, 0.2], [0, 0.2], cB, cB, cT, cT);
                } else {
                  pushQuad(bkt, bl, br, tr, tl, faceNormal(bl, br, tr), [0, 0], [1, 0], [1, 0.2], [0, 0.2], cB, cB, cT, cT);
                }
              }
            };
            emitRampEndCap(vs[0], zTop[0], zBot[0], curbLiftAt(0), false);
            emitRampEndCap(vs[nSeg], zTop[nSeg], zBot[nSeg], curbLiftAt(nSeg), true);
          }
        }

        // Tailored ornamental trees placed cleanly OUTSIDE the compound boundary wall (never clipping walls or gates!)
        const bb = Array.isArray(bndPack.bounds) && bndPack.bounds.length === 4 ? bndPack.bounds : [-hw, -hd, hw, hd];
        const pushSafePlant = (species, pu, pv, scale) => {
          const pt = f.pt(pu, pv, 0);
          if (!sampler.isWater(pt[0], pt[1], 1.2)) {
            villaPlants.push({ species, x: pt[0], y: pt[1], z: zGround, scale });
          }
        };
        if (v.showcaseId === 'coastal-mediterranean-villa') {
          pushSafePlant('italian_cypress', bb[0] - 1.9, bb[1] + 2.6, 0.90);
          pushSafePlant('italian_cypress', bb[2] + 1.9, bb[1] + 2.6, 0.86);
          pushSafePlant('italian_cypress', bb[0] - 1.8, bb[3] - 2.2, 0.88);
          pushSafePlant('bougainvillea_cascade', bb[2] + 1.6, bb[3] - 1.6, 0.92);
        } else if (v.showcaseId === 'grand-40x60-duplex') {
          pushSafePlant('bougainvillea_cascade', bb[0] - 1.5, bb[1] + 1.8, 0.86);
          pushSafePlant('silver_birch', bb[2] + 1.7, bb[3] - 2.2, 0.78);
        } else if (v.showcaseId === 'bungalow-part-2') {
          pushSafePlant('italian_cypress', bb[0] - 1.8, bb[1] + 2.8, 0.92);
          pushSafePlant('sakura_blossom', bb[2] + 2.2, bb[1] + 4.5, 0.88);
          pushSafePlant('japanese_maple', bb[2] + 2.0, bb[3] - 2.0, 0.86);
        } else {
          pushSafePlant('sakura_blossom', bb[0] - 2.2, bb[3] + 1.4, 0.86 + rnd() * 0.12);
          pushSafePlant('japanese_maple', bb[2] + 2.0, bb[3] + 1.2, 0.82);
          pushSafePlant('variegated_bush', bb[0] - 1.6, 0.4, 0.82);
        }
        return;
      }

      // Center-row boundary-free framing: ZERO solid walls or hedges — warm corner bollards & cozy open garden!
      const entU = Number.isFinite(showcaseEntry.entryU) ? showcaseEntry.entryU : 0;
      const rawSpan = Array.isArray(showcaseEntry.entrySpan) && showcaseEntry.entrySpan.length === 2
        ? showcaseEntry.entrySpan
        : [entU - 1.9, entU + 1.9];
      const entU0 = Math.max(-hw - 0.5, Math.min(hw - 1.0, rawSpan[0]));
      const entU1 = Math.min(hw + 0.5, Math.max(entU0 + 2.8, rawSpan[1]));
      for (const [bu, bv] of [[-hw - 1.3, -hd - 1.8], [hw + 1.3, -hd - 1.8]]) {
        f.box(B.limestone, bu - 0.13, bv - 0.13, 0, bu + 0.13, bv + 0.13, 0.68, cLime);
        f.cyl(B.lampGlow, bu, bv, 0.68, 0.86, 0.09, 0.09, 7, cLamp);
        f.box(B.bronze, bu - 0.15, bv - 0.15, 0.86, bu + 0.15, bv + 0.15, 0.91, cBronze);
      }
      for (const side of [-1, 1]) {
        const bp = f.pt(side * (hw + 1.35), -hd - 1.1, 0);
        villaPlants.push({
          species: side < 0 ? 'variegated_bush' : 'shrub_flowering',
          x: bp[0], y: bp[1], z: zGround, scale: 0.72 + rnd() * 0.16,
        });
      }
      if (entU0 - (-hw - 0.8) > 1.0) {
        addGardenFlowerBorder(f, -hw - 0.8, entU0 - 0.15, -hd - 1.15, v.bloomTheme || 'sakura_dahlia');
      }
      if ((hw + 0.8) - entU1 > 1.0) {
        addGardenFlowerBorder(f, entU1 + 0.15, hw + 0.8, -hd - 1.15, v.bloomTheme || 'sakura_dahlia');
      }

      if (v.showcaseId === 'grand-40x60-duplex') {
        const pB = f.pt(-hw - 1.6, -hd + 1.2, 0);
        const pS = f.pt(hw + 1.5, hd - 2.4, 0);
        villaPlants.push({ species: 'bougainvillea_cascade', x: pB[0], y: pB[1], z: zGround, scale: 0.88 });
        villaPlants.push({ species: 'silver_birch', x: pS[0], y: pS[1], z: zGround, scale: 0.78 });
      } else {
        const pSakL = f.pt(-hw - 2.6, hd + 1.0, 0);
        const pSakR = f.pt(hw + 3.0, 1.8, 0);
        const pMap = f.pt(hw + 2.2, hd + 0.8, 0);
        const pSh1 = f.pt(-hw - 1.8, 0.4, 0);
        villaPlants.push({ species: 'sakura_blossom', x: pSakL[0], y: pSakL[1], z: zGround, scale: 0.88 + rnd() * 0.14 });
        villaPlants.push({ species: 'sakura_blossom', x: pSakR[0], y: pSakR[1], z: zGround, scale: 0.84 + rnd() * 0.12 });
        villaPlants.push({ species: 'japanese_maple', x: pMap[0], y: pMap[1], z: zGround, scale: 0.82 });
        villaPlants.push({ species: 'variegated_bush', x: pSh1[0], y: pSh1[1], z: zGround, scale: 0.84 });
      }
      return;
    }

    // ---- Special Archetype C: Grand Flagship Pebble-Cove Lakeside Resort Bungalow ("Villa Cristallo") ----
    // Twin in scale, luxury & craftsmanship to central Villa Aurelia (21.0 x 15.4 m G+1 estate):
    //   • Grand L-shaped wrap-around colonnaded outer verandah (4.2 m front + 3.4 m west promenade wing) with coffered
    //     teak ceiling, warm recessed downlights, teak jhoola swing, outdoor lounge sofa suite & ceramic rose urns
    //   • Massive hollow walk-through luxury interior (Living Salon, Fireplace Wall, 8-Seat Dining, Waterfall Marble Kitchen,
    //     Master Suite + walkable floating teak staircase ascending to the 2nd-floor Glass-Railed Sunset Sky-Terrace!)
    //   • Photorealistic open private lawn garden with curving honed-travertine stepping stones, bougainvillea-draped
    //     garden pergola pavilion, tiered limestone lotus fountain, stacked-stone floral borders & direct pebble-beach step-out!
    if (isPebbleBungalow) {
      const cRug = calibratedRgb('#ae6e54', 1.0, 0.14, 0.30);
      const cCushion = calibratedRgb('#cc823a', 1.0, 0.22, 0.44);
      const cDuvet = calibratedRgb('#ebe5da', 1.0, 0.56, 0.78);
      const cFloorMarble = calibratedRgb('#e3dcd0', 1.0, 0.48, 0.68);
      const cVerandahBorder = calibratedRgb('#b46b56', 1.0, 0.14, 0.32);
      const cHexTerra = calibratedRgb('#a65c4c', 1.0, 0.12, 0.26);
      const cAquaBowl = calibratedRgb('#389ea6', 1.0, 0.12, 0.28);
      const cRoseA = calibratedRgb('#cf526c', 1.0, 0.14, 0.38);
      const cRoseB = calibratedRgb('#e08ba6', 1.0, 0.26, 0.54);
      const cLav = calibratedRgb('#8c70c4', 1.0, 0.16, 0.38);
      const cCreamBl = calibratedRgb('#ebe5d8', 1.0, 0.54, 0.74);
      const cLeafFl = calibratedRgb('#3a6230', 1.0, 0.055, 0.15);
      const pushWalkFQ = (u0, v0, u1, v1, wZ) => {
        pushQuad(walkB, f.pt(u0, v0, wZ), f.pt(u1, v0, wZ), f.pt(u1, v1, wZ), f.pt(u0, v1, wZ),
          [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
      };
      const pushObsFBox = (u0, v0, u1, v1, z0, z1) => {
        f.box(obstacleB, u0, v0, z0, u1, v1, z1, [1, 1, 1]);
      };
      const addFloralDrift = (u0, v0, u1, v1, zBase, pal, count = 18) => {
        for (let k = 0; k < count; k++) {
          const fu = u0 + rnd() * (u1 - u0);
          const fv = v0 + rnd() * (v1 - v0);
          const p = f.pt(fu, fv, zBase);
          addCrossedCard(B.bloom, p[0], p[1], p[2], 0.38 + rnd() * 0.16, 0.30 + rnd() * 0.14, rnd() * Math.PI, cLeafFl, 0.14, false);
          if (k % 2 === 0 || count <= 10) {
            const pc = pal[k % pal.length];
            addCrossedCard(B.bloom, p[0] + (rnd() - 0.5) * 0.12, p[1] + (rnd() - 0.5) * 0.12, p[2] + 0.12 + rnd() * 0.08,
              0.30 + rnd() * 0.14, 0.26 + rnd() * 0.12, rnd() * Math.PI, pc, 0.16, false);
          }
        }
      };
      const addEstateBollard = (bu, bv, zB = 0) => {
        f.box(B.dryStone, bu - 0.14, bv - 0.14, zB - 0.04, bu + 0.14, bv + 0.14, zB + 0.14, cDry, 1.2);
        f.box(B.limestone, bu - 0.11, bv - 0.11, zB + 0.14, bu + 0.11, bv + 0.11, zB + 0.68, cLime, 1.2);
        f.cyl(B.lampGlow, bu, bv, zB + 0.68, zB + 0.86, 0.085, 0.085, 8, cLamp);
        f.box(B.bronze, bu - 0.15, bv - 0.15, zB + 0.86, bu + 0.15, bv + 0.15, zB + 0.92, cBronze);
        f.box(B.brass, bu - 0.07, bv - 0.07, zB + 0.92, bu + 0.07, bv + 0.07, zB + 0.96, cBrass);
      };
      const addCeramicUrn = (uu, uv, zB, pal) => {
        f.cyl(B.limestone, uu, uv, zB, zB + 0.10, 0.30, 0.26, 10, cLime);
        f.cyl(B.cobalt, uu, uv, zB + 0.10, zB + 0.56, 0.22, 0.34, 12, calibratedRgb('#9c5644', 1.0, 0.12, 0.26));
        f.cyl(B.limestone, uu, uv, zB + 0.54, zB + 0.60, 0.36, 0.35, 12, cLime);
        addFloralDrift(uu - 0.24, uv - 0.24, uu + 0.24, uv + 0.24, zB + 0.62, pal, 8);
      };

      const hPlB = 0.56;
      const hGB = 3.55;
      const hUB = 3.15;
      const bodyU0 = -hw + 3.40; // 3.4 m deep grand West Promenade Colonnaded Portico Wing!
      const bodyV0 = -hd + 4.20; // 4.2 m deep grand Front Lakeside Verandah facing Spiaggia Pebbles & Lago Sereno!
      const zF1 = hPlB + hGB;

      // 1. Sculpted Stacked-Stone & Honed-Marble Resort Plinth + Wrap-Around Verandah Deck + Sweeping Grand Entry Stairs!
      f.box(B.dryStone, -hw - 0.06, -hd - 0.06, -0.52, hw + 0.06, hd + 0.06, hPlB - 0.08, cDry, 1.8, 0.78);
      f.box(B.limestone, -hw - 0.14, -hd - 0.14, hPlB - 0.08, hw + 0.14, hd + 0.14, hPlB + 0.02, cFloorMarble, 2.2);
      // Warm inlaid terracotta-stone decorative framing band running around the entire L-shaped verandah perimeter!
      f.box(B.paver, -hw + 0.28, -hd + 0.28, hPlB + 0.015, hw - 0.28, -hd + 0.58, hPlB + 0.026, cVerandahBorder, 1.2);
      f.box(B.paver, -hw + 0.28, -hd + 0.28, hPlB + 0.015, -hw + 0.58, 2.40, hPlB + 0.026, cVerandahBorder, 1.2);
      pushWalkFQ(-hw - 0.08, -hd - 0.08, hw + 0.08, hd + 0.08, hPlB + 0.02);

      // Wide sweeping 4-step Ceremonial Front Lakeside Grand Stair (4.6 m wide, Tirumala-12 Jaisalmer Gold rectangular paving + teak/brass balustrade!)
      const stU = -1.2;
      addJaisalmerSteps(f, stU - 2.30, stU + 2.30, -hd + 0.02, 4, 0.0, hPlB + 0.02, {
        stepDepth: 0.37, outSign: -1, axis: 'v', walk: true, seed: 11,
      });
      for (const side of [-1, 1]) {
        const cu = stU + side * 2.46;
        f.box(B.dryStone, cu - 0.20, -hd - 1.54, -0.06, cu + 0.20, -hd + 0.06, hPlB + 0.12, cDry, 1.4);
        f.box(B.jaisalmer, cu - 0.24, -hd - 1.58, hPlB + 0.12, cu + 0.24, -hd + 0.10, hPlB + 0.20, cJaisHoney[1], 1.2);
        addEstateBollard(cu, -hd - 1.38, hPlB + 0.20);
        // Sculpted teak-bronze-brass entrance stair handrail flanking both sides of the grand steps!
        addRoyalBalustrade(f, stU + side * 2.18, -hd - 1.36, 0.14, stU + side * 2.18, -hd - 0.08, hPlB + 0.02, 3, { railH: 0.86 });
      }
      // Wide sweeping 4-step West Promenade Portico Grand Stair (3.8 m wide, Jaisalmer Gold rectangular paving + entrance handrails!)
      const stVW = -4.2;
      addJaisalmerSteps(f, stVW - 1.90, stVW + 1.90, -hw + 0.02, 4, 0.0, hPlB + 0.02, {
        stepDepth: 0.36, outSign: -1, axis: 'u', walk: true, seed: 23,
      });
      for (const side of [-1, 1]) {
        const cv = stVW + side * 2.06;
        f.box(B.dryStone, -hw - 1.50, cv - 0.18, -0.06, -hw + 0.06, cv + 0.18, hPlB + 0.10, cDry, 1.4);
        f.box(B.jaisalmer, -hw - 1.54, cv - 0.22, hPlB + 0.10, -hw + 0.10, cv + 0.22, hPlB + 0.18, cJaisHoney[0], 1.2);
        addEstateBollard(-hw - 1.34, cv, hPlB + 0.18);
        addRoyalBalustrade(f, -hw - 1.32, stVW + side * 1.78, 0.14, -hw - 0.08, stVW + side * 1.78, hPlB + 0.02, 3, { railH: 0.86 });
      }

      // 2. Hollow Walk-Through Grand Ground-Floor Residence (u: bodyU0..+hw, v: bodyV0..+hd -> 17.6 x 11.2 m!)
      const wt = 0.28;
      // Front wall at v = bodyV0 (-3.5): OPEN 3.0 m Grand Double-Door Portal (u: -2.7..+0.3) + twin floor-to-ceiling glass bays!
      f.box(B.dryStone, bodyU0, bodyV0, hPlB, bodyU0 + 1.15, bodyV0 + wt, zF1, cDry, 1.8, 0.88);
      pushObsFBox(bodyU0, bodyV0, bodyU0 + 1.15, bodyV0 + wt, hPlB, zF1);
      // Left front panoramic viewing bay (u: bodyU0+1.15..-2.7) — Royal teak/brass casing & pleated linen drapes inside + bronze/brass exterior!
      f.box(B.stucco, bodyU0 + 1.15, bodyV0, hPlB, -2.7, bodyV0 + wt, hPlB + 0.56, wallCol, 2.2);
      f.box(B.stucco, bodyU0 + 1.15, bodyV0, zF1 - 0.48, -2.7, bodyV0 + wt, zF1, wallCol, 2.2);
      f.box(B.limestone, bodyU0 + 1.05, bodyV0 - 0.12, hPlB + 0.50, -2.62, bodyV0 + wt + 0.06, hPlB + 0.58, cLime);
      f.box(B.bronze, bodyU0 + 1.15, bodyV0 + 0.08, hPlB + 0.56, -2.7, bodyV0 + 0.18, hPlB + 0.62, cBronze);
      f.box(B.bronze, bodyU0 + 1.15, bodyV0 + 0.08, zF1 - 0.54, -2.7, bodyV0 + 0.18, zF1 - 0.48, cBronze);
      f.box(B.brass, bodyU0 + 1.15, bodyV0 + 0.07, zF1 - 0.92, -2.7, bodyV0 + 0.19, zF1 - 0.88, cBrass);
      for (const mu of [-4.9, -3.8]) {
        f.box(B.bronze, mu - 0.03, bodyV0 + 0.08, hPlB + 0.56, mu + 0.03, bodyV0 + 0.18, zF1 - 0.48, cBronze);
        f.box(B.brass, mu - 0.01, bodyV0 + 0.065, hPlB + 0.62, mu + 0.01, bodyV0 + 0.195, zF1 - 0.54, cBrass);
      }
      // Interior dark-teak & brass casing + pleated full-length tied-back drapes framing left living window
      f.box(B.teak, bodyU0 + 1.10, bodyV0 + wt - 0.01, zF1 - 0.50, -2.65, bodyV0 + wt + 0.05, zF1 - 0.40, cTeakDark);
      f.box(B.brass, bodyU0 + 1.05, bodyV0 + wt + 0.09, zF1 - 0.36, -2.62, bodyV0 + wt + 0.12, zF1 - 0.33, cBrass);
      for (const du of [bodyU0 + 1.32, -2.86]) {
        emitThemed('fabric', 'curtain', idx, () => f.box(B.fabric, du - 0.16, bodyV0 + wt + 0.05, hPlB + 0.04, du + 0.16, bodyV0 + wt + 0.14, zF1 - 0.36, themeCol(idx, 'curtain'), 1.4));
        emitThemed('fabric', 'accent', idx, () => f.box(B.fabric, du - 0.17, bodyV0 + wt + 0.04, hPlB + 1.12, du + 0.17, bodyV0 + wt + 0.15, hPlB + 1.18, themeCol(idx, 'accent')));
      }
      pushObsFBox(bodyU0 + 1.15, bodyV0, -2.7, bodyV0 + wt, hPlB, zF1);
      // Open Grand Double-Door Portal (u: -2.7..+0.3, clear height 2.86 m -> freely walkable!) + carved teak doors swung open!
      f.box(B.stucco, -2.7, bodyV0, hPlB + 2.88, 0.3, bodyV0 + wt, zF1, wallCol, 2.2);
      f.box(B.bronze, -2.76, bodyV0 - 0.03, hPlB, -2.66, bodyV0 + wt + 0.03, hPlB + 2.88, cBronze);
      f.box(B.bronze, 0.26, bodyV0 - 0.03, hPlB, 0.36, bodyV0 + wt + 0.03, hPlB + 2.88, cBronze);
      f.box(B.teak, -2.66, bodyV0 + wt, hPlB + 0.02, -2.54, bodyV0 + wt + 1.25, hPlB + 2.80, cTeak, 1.2);
      f.box(B.teak, 0.14, bodyV0 + wt, hPlB + 0.02, 0.26, bodyV0 + wt + 1.25, hPlB + 2.80, cTeak, 1.2);
      f.cyl(B.brass, -2.52, bodyV0 + wt + 1.05, hPlB + 1.05, hPlB + 1.55, 0.018, 0.018, 6, cBrass);
      f.cyl(B.brass, 0.12, bodyV0 + wt + 1.05, hPlB + 1.05, hPlB + 1.55, 0.018, 0.018, 6, cBrass);
      // Right front wall & grand panoramic dining/lounge windows (u: +0.3..+hw) with royal brass transom bead & interior linen drapes!
      f.box(B.stucco, 0.3, bodyV0, hPlB, 1.4, bodyV0 + wt, zF1, wallCol, 2.2);
      f.box(B.stucco, 1.4, bodyV0, hPlB, hw - 1.35, bodyV0 + wt, hPlB + 0.56, wallCol, 2.2);
      f.box(B.stucco, 1.4, bodyV0, zF1 - 0.48, hw - 1.35, bodyV0 + wt, zF1, wallCol, 2.2);
      f.box(B.limestone, 1.34, bodyV0 - 0.12, hPlB + 0.50, hw - 1.29, bodyV0 + wt + 0.06, hPlB + 0.58, cLime);
      f.box(B.bronze, 1.4, bodyV0 + 0.08, hPlB + 0.56, hw - 1.35, bodyV0 + 0.18, hPlB + 0.62, cBronze);
      f.box(B.bronze, 1.4, bodyV0 + 0.08, zF1 - 0.54, hw - 1.35, bodyV0 + 0.18, zF1 - 0.48, cBronze);
      f.box(B.brass, 1.4, bodyV0 + 0.07, zF1 - 0.92, hw - 1.35, bodyV0 + 0.19, zF1 - 0.88, cBrass);
      for (const mu of [3.9, 6.5]) {
        f.box(B.bronze, mu - 0.03, bodyV0 + 0.08, hPlB + 0.56, mu + 0.03, bodyV0 + 0.18, zF1 - 0.48, cBronze);
        f.box(B.brass, mu - 0.01, bodyV0 + 0.065, hPlB + 0.62, mu + 0.01, bodyV0 + 0.195, zF1 - 0.54, cBrass);
      }
      f.box(B.teak, 1.36, bodyV0 + wt - 0.01, zF1 - 0.50, hw - 1.30, bodyV0 + wt + 0.05, zF1 - 0.40, cTeakDark);
      f.box(B.brass, 1.32, bodyV0 + wt + 0.09, zF1 - 0.36, hw - 1.28, bodyV0 + wt + 0.12, zF1 - 0.33, cBrass);
      for (const du of [1.58, hw - 1.54]) {
        emitThemed('fabric', 'curtain', idx, () => f.box(B.fabric, du - 0.16, bodyV0 + wt + 0.05, hPlB + 0.04, du + 0.16, bodyV0 + wt + 0.14, zF1 - 0.36, themeCol(idx, 'curtain'), 1.4));
        emitThemed('fabric', 'accent', idx, () => f.box(B.fabric, du - 0.17, bodyV0 + wt + 0.04, hPlB + 1.12, du + 0.17, bodyV0 + wt + 0.15, hPlB + 1.18, themeCol(idx, 'accent')));
      }
      f.box(B.dryStone, hw - 1.35, bodyV0, hPlB, hw, bodyV0 + wt, zF1, cDry, 1.8, 0.88);
      pushObsFBox(0.3, bodyV0, hw, bodyV0 + wt, hPlB, zF1);

      // West wall at u = bodyU0 (-7.1): WIDE OPEN 2.6 m West Portico Double Door (v: -1.8..+0.8) + scenic windows!
      f.box(B.stucco, bodyU0, bodyV0, hPlB, bodyU0 + wt, -1.8, zF1, wallCol, 2.2);
      pushObsFBox(bodyU0, bodyV0, bodyU0 + wt, -1.8, hPlB, zF1);
      f.box(B.stucco, bodyU0, -1.8, hPlB + 2.86, bodyU0 + wt, 0.8, zF1, wallCol, 2.2);
      f.box(B.bronze, bodyU0 - 0.03, -1.85, hPlB, bodyU0 + wt + 0.03, -1.75, hPlB + 2.86, cBronze);
      f.box(B.bronze, bodyU0 - 0.03, 0.75, hPlB, bodyU0 + wt + 0.03, 0.85, hPlB + 2.86, cBronze);
      f.box(B.teak, bodyU0 + wt, -1.75, hPlB + 0.02, bodyU0 + wt + 1.05, -1.65, hPlB + 2.78, cTeak, 1.2);
      f.box(B.teak, bodyU0 + wt, 0.65, hPlB + 0.02, bodyU0 + wt + 1.05, 0.75, hPlB + 2.78, cTeak, 1.2);
      // West-north wall extending out to full -hw behind the West Portico (creates rich L-shaped Villa Aurelia garden wing!)
      f.box(B.stucco, bodyU0, 0.8, hPlB, bodyU0 + wt, 2.6, zF1, wallCol, 2.2);
      pushObsFBox(bodyU0, 0.8, bodyU0 + wt, 2.6, hPlB, zF1);
      // Projecting NW Study/Office Wing wall (u: -hw..bodyU0, v: 2.6..hd) with royal arched windows finished inside & out!
      f.box(B.stucco, -hw, 2.40, hPlB, bodyU0 + wt, 2.68, zF1, wallCol, 2.4, 0.88);
      pushObsFBox(-hw, 2.40, bodyU0 + wt, 2.68, hPlB, zF1);
      addBP2Window(f, -hw + 1.70, 2.40, hPlB + 0.68, 1.65, 2.25, -1, { lit: true, flowerBox: true, interiorFinish: true, wallThick: wt, villaIdx: idx });
      f.box(B.stucco, -hw, 2.40, hPlB, -hw + wt, hd, zF1, wallCol, 2.4, 0.88);
      pushObsFBox(-hw, 2.40, -hw + wt, hd, hPlB, zF1);
      addBP2Window(f, 4.45, -hw, hPlB + 0.68, 1.65, 2.22, -1, { lit: true, flowerBox: true, axis: 'u', interiorFinish: true, wallThick: wt, villaIdx: idx });

      // Rear wall (+hd) with 3 royal arched lotus-fanlight windows (keeping Master Bed headboard wall solid & clean!)
      f.box(B.stucco, -hw, hd - wt, hPlB, hw, hd, zF1, wallCol, 2.4, 0.88);
      pushObsFBox(-hw, hd - wt, hw, hd, hPlB, zF1);
      for (const wu of [-6.6, -1.8, 3.0]) {
        addBP2Window(f, wu, hd, hPlB + 0.68, 1.72, 2.26, 1, { lit: true, flowerBox: true, interiorFinish: true, wallThick: wt, villaIdx: idx });
      }
      // East wall (+hw) with warm stone accent pier + twin royal arched bedroom/dining windows finished inside & out!
      f.box(B.stucco, hw - wt, bodyV0, hPlB, hw, hd, zF1, wallCol, 2.4, 0.88);
      pushObsFBox(hw - wt, bodyV0, hw, hd, hPlB, zF1);
      for (const wv of [-0.6, 4.85]) {
        addBP2Window(f, wv, hw, hPlB + 0.72, 1.68, 2.22, 1, { lit: true, flowerBox: true, axis: 'u', interiorFinish: true, wallThick: wt, villaIdx: idx });
      }
      addTimberCladdingRibs(f, 1.2, 2.6, hw, hPlB + 0.1, zF1 - 0.1, 1, { vertical: true, step: 0.24, ribCol: cTeak, axis: 'u' });

      // 3. GRAND L-SHAPED WRAP-AROUND OUTER VERANDAH (Front 21.0 x 4.2 m + West Promenade Portico 3.4 x 10.1 m!)
      // Rich coffered warm teak soffit ceiling + exposed architectural crossbeams + recessed warm glowing brass downlights!
      f.box(B.teak, -hw + 0.10, -hd + 0.10, zF1 - 0.26, hw - 0.10, bodyV0 + 0.05, zF1 - 0.14, cTeakSoffit, 1.5);
      f.box(B.teak, -hw + 0.10, bodyV0, zF1 - 0.26, bodyU0 + 0.05, 2.42, zF1 - 0.14, cTeakSoffit, 1.5);
      // Exposed teak verandah beams + warm recessed soffit downlights
      for (let bi = 0; bi <= 5; bi++) {
        const bu = -hw + 0.28 + (bi / 5) * (w - 0.56);
        f.box(B.teak, bu - 0.08, -hd + 0.12, zF1 - 0.34, bu + 0.08, bodyV0, zF1 - 0.24, cTeak);
        if (bi < 5) {
          const midU = bu + (w - 0.56) / 10;
          f.cyl(B.lampGlow, midU, -hd + 2.10, zF1 - 0.30, zF1 - 0.25, 0.10, 0.10, 8, cLamp);
        }
      }
      for (const bv of [-3.4, -0.5, 2.2]) {
        f.box(B.teak, -hw + 0.12, bv - 0.08, zF1 - 0.34, bodyU0, bv + 0.08, zF1 - 0.24, cTeak);
      }
      for (const lv of [-4.8, -1.9, 0.9]) {
        f.cyl(B.lampGlow, -hw + 1.70, lv, zF1 - 0.30, zF1 - 0.25, 0.10, 0.10, 8, cLamp);
      }
      // Deep cantilevered Villa Aurelia verandah fascia + overhanging limestone crown cornice
      f.box(B.stucco, -hw - 0.26, -hd - 0.28, zF1 - 0.14, hw + 0.26, bodyV0 + 0.18, zF1 + 0.18, wallCol, 2.4);
      f.box(B.limestone, -hw - 0.34, -hd - 0.36, zF1 + 0.18, hw + 0.34, bodyV0 + 0.18, zF1 + 0.30, cLime, 1.8);
      f.box(B.stucco, -hw - 0.26, bodyV0, zF1 - 0.14, bodyU0 + 0.18, 2.66, zF1 + 0.18, wallCol, 2.4);
      f.box(B.limestone, -hw - 0.34, bodyV0, zF1 + 0.18, bodyU0 + 0.18, 2.74, zF1 + 0.30, cLime, 1.8);

      // Helper: sculpted Resort Verandah Column (stacked dry-stone pedestal + limestone plinth cap + fluted stucco shaft + capital!)
      const addVerandahColumn = (cu, cv, sconceDir = 0, sconceAxis = 'v') => {
        f.box(B.dryStone, cu - 0.28, cv - 0.28, hPlB, cu + 0.28, cv + 0.28, hPlB + 0.68, cDry, 1.4);
        f.box(B.limestone, cu - 0.32, cv - 0.32, hPlB + 0.68, cu + 0.32, cv + 0.32, hPlB + 0.76, cLime, 1.2);
        f.box(B.stucco, cu - 0.20, cv - 0.20, hPlB + 0.76, cu + 0.20, cv + 0.20, zF1 - 0.28, wallCol, 1.8);
        f.box(B.limestone, cu - 0.26, cv - 0.26, zF1 - 0.28, cu + 0.26, cv + 0.26, zF1 - 0.14, cLime, 1.2);
        pushObsFBox(cu - 0.30, cv - 0.30, cu + 0.30, cv + 0.30, hPlB, zF1);
        if (sconceDir !== 0) {
          if (sconceAxis === 'v') addSconce(f, cu, cv + sconceDir * 0.21, hPlB + 2.05, sconceDir);
          else {
            f.box(B.bronze, cu + sconceDir * 0.22 - 0.04, cv - 0.08, hPlB + 1.92, cu + sconceDir * 0.22 + 0.04, cv + 0.08, hPlB + 2.22, cBronze);
            f.box(B.lampGlow, cu + sconceDir * 0.25 - 0.03, cv - 0.055, hPlB + 1.97, cu + sconceDir * 0.25 + 0.03, cv + 0.055, hPlB + 2.17, cLamp);
          }
        }
      };
      // 6 grand front verandah columns (evenly spaced across full 21.0 m lakefront!)
      for (let bi = 0; bi <= 5; bi++) {
        const cu = -hw + 0.36 + (bi / 5) * (w - 0.72);
        addVerandahColumn(cu, -hd + 0.36, -1, 'v');
      }
      // 2 additional grand west-wing columns along the West Promenade Portico (skipping corner already built at bi=0!)
      for (const cv of [-2.4, 2.05]) {
        addVerandahColumn(-hw + 0.36, cv, -1, 'u');
      }

      // Verandah Feature A: Carved Teak & Brass Hanging Jhoola Swing (themed cushions!)
      const jU = -5.6, jV = -hd + 2.15;
      f.box(B.teak, jU - 0.88, jV - 0.36, hPlB + 0.48, jU + 0.88, jV + 0.36, hPlB + 0.56, cTeak);
      emitThemed('fabric', 'soft', idx, () => f.box(B.fabric, jU - 0.82, jV - 0.30, hPlB + 0.56, jU + 0.82, jV + 0.30, hPlB + 0.70, themeCol(idx, 'soft')));
      emitThemed('fabric', 'accent', idx, () => f.box(B.fabric, jU - 0.80, jV + 0.20, hPlB + 0.70, jU + 0.80, jV + 0.34, hPlB + 1.18, themeCol(idx, 'accent')));
      f.cyl(B.brass, jU - 0.78, jV, hPlB + 0.56, zF1 - 0.24, 0.018, 0.018, 6, cBrass);
      f.cyl(B.brass, jU + 0.78, jV, hPlB + 0.56, zF1 - 0.24, 0.018, 0.018, 6, cBrass);
      {
        const sYaw = Math.atan2(Math.sin(v.yaw || 0), -Math.cos(v.yaw || 0)) + Math.PI;
        const pSwing = s2t(...f.pt(jU, jV, hPlB + 0.02));
        const pStand = s2t(...f.pt(jU, jV - 1.05, hPlB + 0.02));
        villaSeats.push({
          id: 'seat-pebble-bungalow-swing', label: 'Villa Cristallo Verandah Jhoola Swing',
          position: pSwing, pos: pSwing, standPos: pStand, floor: 0, seatH: 0.64, seatTop: 0.64,
          yaw: sYaw, style: 'swing', roomId: 'pebble-bungalow', outdoor: true,
        });
      }

      // Verandah Feature B: Grand Resort Outdoor Verandah Lounge Suite (patterned dhurrie + live-themed cushions!)
      const lU = 5.9, lV = -hd + 3.05;
      addPatternedDhurrie(f, lU - 2.35, -hd + 0.95, lU + 2.35, -hd + 3.65, hPlB + 0.020, idx, 'diamond');
      f.box(B.teak, lU - 1.65, lV - 0.45, hPlB + 0.04, lU + 1.65, lV + 0.45, hPlB + 0.24, cTeak);
      emitThemed('fabric', 'soft', idx, () => {
        f.box(B.fabric, lU - 1.56, lV - 0.40, hPlB + 0.24, lU + 1.56, lV + 0.36, hPlB + 0.48, themeCol(idx, 'soft'));
        f.box(B.fabric, lU - 1.60, lV + 0.16, hPlB + 0.48, lU + 1.60, lV + 0.45, hPlB + 0.96, themeCol(idx, 'soft'));
      });
      f.box(B.teak, lU - 1.65, lV - 0.42, hPlB + 0.24, lU - 1.48, lV + 0.42, hPlB + 0.66, cTeak);
      f.box(B.teak, lU + 1.48, lV - 0.42, hPlB + 0.24, lU + 1.65, lV + 0.42, hPlB + 0.66, cTeak);
      for (const pu of [lU - 1.0, lU, lU + 1.0]) {
        const role = pu === lU ? 'deep' : 'accent';
        emitThemed('fabric', role, idx, () => f.box(B.fabric, pu - 0.24, lV - 0.02, hPlB + 0.48, pu + 0.24, lV + 0.18, hPlB + 0.80, themeCol(idx, role)));
      }
      // Low honed-travertine outdoor coffee table + brass tea tray + hurricane lantern
      f.box(B.teak, lU - 0.85, -hd + 1.42, hPlB + 0.04, lU + 0.85, -hd + 2.18, hPlB + 0.36, cTeak);
      f.box(B.limestone, lU - 0.90, -hd + 1.38, hPlB + 0.36, lU + 0.90, -hd + 2.22, hPlB + 0.42, cLime);
      f.cyl(B.brass, lU - 0.25, -hd + 1.80, hPlB + 0.42, hPlB + 0.48, 0.22, 0.25, 10, cBrass);
      f.cyl(B.lampGlow, lU + 0.42, -hd + 1.80, hPlB + 0.44, hPlB + 0.68, 0.08, 0.08, 8, cLamp);
      // Pair of flanking teak resort lounge armchairs
      for (const side of [-1, 1]) {
        const au = lU + side * 2.12, av = -hd + 1.85;
        f.box(B.teak, au - 0.42, av - 0.42, hPlB + 0.04, au + 0.42, av + 0.42, hPlB + 0.24, cTeak);
        f.box(B.fabric, au - 0.36, av - 0.36, hPlB + 0.24, au + 0.36, av + 0.36, hPlB + 0.46, cCreamFab);
        f.box(B.fabric, au + side * 0.18, av - 0.36, hPlB + 0.46, au + side * 0.40, av + 0.36, hPlB + 0.90, cCreamFab);
      }
      {
        const sYaw = Math.atan2(Math.sin(v.yaw || 0), -Math.cos(v.yaw || 0)) + Math.PI;
        const pLounge = s2t(...f.pt(lU, lV - 0.06, hPlB + 0.02));
        const pStand = s2t(...f.pt(lU, lV - 1.15, hPlB + 0.02));
        villaSeats.push({
          id: 'seat-pebble-verandah-lounge', label: 'Villa Cristallo Verandah Lakefront Sofa',
          position: pLounge, pos: pLounge, standPos: pStand, floor: 0, seatH: 0.48, seatTop: 0.48,
          yaw: sYaw, style: 'sofa', roomId: 'pebble-bungalow', outdoor: true,
        });
      }

      // Verandah Feature C: West Portico Morning Coffee Nook + Glazed Ceramic Rose Urn Planters!
      f.cyl(B.bronze, -hw + 1.75, 0.85, hPlB + 0.02, hPlB + 0.72, 0.04, 0.04, 6, cBronze);
      f.cyl(B.limestone, -hw + 1.75, 0.85, hPlB + 0.72, hPlB + 0.77, 0.52, 0.52, 12, cLime);
      for (const dv of [-0.75, 0.75]) {
        f.box(B.teak, -hw + 1.48, 0.85 + dv - 0.24, hPlB + 0.02, -hw + 2.02, 0.85 + dv + 0.24, hPlB + 0.44, cTeak);
        f.box(B.fabric, -hw + 1.52, 0.85 + dv - 0.20, hPlB + 0.44, -hw + 1.98, 0.85 + dv + 0.20, hPlB + 0.50, cCreamFab);
      }
      const rosePal = [cRoseA, cRoseB, cCreamBl, cLav];
      for (const [uu, uv] of [[-hw + 0.95, -hd + 0.95], [hw - 0.95, -hd + 0.95], [stU - 2.95, -hd + 0.92], [stU + 2.95, -hd + 0.92], [-hw + 0.95, 1.85]]) {
        addCeramicUrn(uu, uv, hPlB + 0.02, rosePal);
      }

      // 4. GRAND WALK-THROUGH LUXURY INTERIOR — Tirumala-12 × Modern Sober Bungalow Craftsmanship!
      // Preserves exact floorplan layout, open portals, dining hall & kitchen island while elevating flooring,
      // living salon, NW office/study, master suite (wardrobe + bed + vanity) & Jaisalmer gold stair hall!
      f.box(B.teak, bodyU0 + 0.2, bodyV0 + 0.2, zF1 - 0.18, hw - 0.2, hd - 0.2, zF1 - 0.04, cTeakSoffit, 1.8);
      // Interior Flooring: Large-format Pearl Marble in Living/Dining w/ sage-stone & brass perimeter inlay + Ivory Quartzite in Master Suite & NW Office!
      const cPearlFloor = calibratedRgb('#f2efe8', 1.0, 0.56, 0.78);
      const cIvoryQuartz = calibratedRgb('#efe1cb', 1.0, 0.52, 0.74);
      f.box(B.limestone, bodyU0 + 0.24, bodyV0 + 0.24, hPlB + 0.014, 4.35, 3.60, hPlB + 0.024, cPearlFloor, 1.8);
      // Inlaid sage-marble & champagne-brass floor border framing the Living & Dining hall
      for (const [bx0, by0, bx1, by1, bm, bc] of [
        [-6.45, -2.95, 5.85, -2.84, B.limestone, cMarbleInlay],
        [-6.45,  3.15, 0.35,  3.26, B.limestone, cMarbleInlay],
        [-6.45, -2.95, -6.34, 3.26, B.limestone, cMarbleInlay],
        [-6.26, -2.76, 5.66, -2.72, B.brass, cBrass],
        [-6.26,  3.02, 0.20,  3.06, B.brass, cBrass],
      ]) {
        f.box(bm, bx0, by0, hPlB + 0.022, bx1, by1, hPlB + 0.027, bc);
      }
      // Large-format Ivory Quartzite flooring in Master Bedroom Suite & NW Office/Study!
      f.box(B.limestone, 4.35, 1.85, hPlB + 0.015, hw - 0.24, hd - 0.24, hPlB + 0.025, cIvoryQuartz, 1.6);
      f.box(B.limestone, -hw + 0.24, 2.65, hPlB + 0.015, -6.85, hd - 0.24, hPlB + 0.025, cIvoryQuartz, 1.6);

      // A. Redesigned Grand Drawing / Living Salon (u: -6.2..+0.4, v: -2.4..+3.2) — Live-Themeable!
      addPatternedDhurrie(f, -5.8, -2.2, -0.4, 2.45, hPlB + 0.024, idx, 'medallion');
      // Panelled Feature Wall behind Living Sofa (v = 2.52): themed plaster field + fluted teak ribs + arched ivory/brass mouldings + framed lakeside art!
      emitThemed('stucco', 'plaster', idx, () => {
        f.box(B.stucco, -5.65, 2.52, hPlB + 0.92, -0.45, 2.64, zF1 - 0.26, themeCol(idx, 'plaster'), 2.0);
      });
      f.box(B.teak, -5.68, 2.50, hPlB + 0.88, -0.42, 2.66, hPlB + 0.95, cTeakDark);
      f.box(B.brass, -5.68, 2.49, hPlB + 0.91, -0.42, 2.51, hPlB + 0.93, cBrass);
      f.box(B.teak, -5.68, 2.50, zF1 - 0.30, -0.42, 2.66, zF1 - 0.22, cTeakDark);
      for (let fu = -5.62; fu <= -4.98; fu += 0.075) f.box(B.teak, fu, 2.48, hPlB + 0.95, fu + 0.036, 2.52, zF1 - 0.30, cTeak);
      for (let fu = -1.12; fu <= -0.48; fu += 0.075) f.box(B.teak, fu, 2.48, hPlB + 0.95, fu + 0.036, 2.52, zF1 - 0.30, cTeak);
      // Twin brass-outlined ivory gallery frames + curated lakeside pavilion art over sofa
      for (const au of [-4.05, -2.05]) {
        f.box(B.limestone, au - 0.72, 2.49, hPlB + 1.24, au + 0.72, 2.52, hPlB + 2.58, cWardrobeIvory);
        f.box(B.brass, au - 0.66, 2.47, hPlB + 1.30, au + 0.66, 2.50, hPlB + 2.52, cBrass);
        emitThemed('fabric', 'ground', idx, () => f.box(B.fabric, au - 0.62, 2.46, hPlB + 1.34, au + 0.62, 2.49, hPlB + 2.48, themeCol(idx, 'ground')));
        emitThemed('fabric', 'deep', idx, () => f.box(B.fabric, au - 0.60, 2.45, hPlB + 1.36, au + 0.60, 2.47, hPlB + 1.82, themeCol(idx, 'deep')));
        emitThemed('fabric', 'accent', idx, () => {
          f.box(B.fabric, au + 0.14, 2.442, hPlB + 2.13, au + 0.34, 2.456, hPlB + 2.33, themeCol(idx, 'accent'));
          f.box(B.fabric, au + 0.11, 2.442, hPlB + 2.17, au + 0.37, 2.456, hPlB + 2.29, themeCol(idx, 'accent'));
          f.box(B.fabric, au + 0.18, 2.442, hPlB + 2.10, au + 0.30, 2.456, hPlB + 2.36, themeCol(idx, 'accent'));
        });
      }
      // Tailored Grand Living Sofa (live-themed deep/soft upholstery + accent bolsters + dark-teak plinth!)
      f.box(B.teak, -5.2, 1.25, hPlB + 0.04, -0.8, 2.30, hPlB + 0.24, cTeakDark);
      emitThemed('fabric', 'deep', idx, () => {
        f.box(B.fabric, -5.12, 1.28, hPlB + 0.24, -0.88, 2.22, hPlB + 0.50, themeCol(idx, 'deep'));
        f.box(B.fabric, -5.16, 1.94, hPlB + 0.50, -0.84, 2.30, hPlB + 1.00, themeCol(idx, 'deep'));
        f.box(B.fabric, -5.20, 1.28, hPlB + 0.50, -4.92, 2.26, hPlB + 0.76, themeCol(idx, 'deep'));
        f.box(B.fabric, -1.08, 1.28, hPlB + 0.50, -0.80, 2.26, hPlB + 0.76, themeCol(idx, 'deep'));
      });
      for (const [cu, role] of [[-4.45, 'soft'], [-3.0, 'accent'], [-1.55, 'soft']]) {
        emitThemed('fabric', role, idx, () => f.box(B.fabric, cu - 0.28, 1.72, hPlB + 0.50, cu + 0.28, 1.94, hPlB + 0.86, themeCol(idx, role)));
      }
      {
        const sYaw = Math.atan2(Math.sin(v.yaw || 0), -Math.cos(v.yaw || 0)) + Math.PI;
        const pSofa = s2t(...f.pt(-3.0, 1.70, hPlB + 0.02));
        const pStand = s2t(...f.pt(-3.0, 0.55, hPlB + 0.02));
        villaSeats.push({
          id: 'seat-pebble-bungalow-sofa', label: 'Villa Cristallo Grand Living Sofa',
          position: pSofa, pos: pSofa, standPos: pStand, floor: 0, seatH: 0.48, seatTop: 0.48,
          yaw: sYaw, style: 'sofa', roomId: 'pebble-bungalow', outdoor: false, indoorView: true,
        });
      }
      // Honed Ivory Quartzite & Brass Coffee Table + stacked curated art books + brass lotus bowl
      f.box(B.limestone, -4.18, -0.48, hPlB + 0.36, -1.82, 0.50, hPlB + 0.43, cIvoryQuartz);
      f.box(B.brass, -4.16, -0.46, hPlB + 0.33, -1.84, 0.48, hPlB + 0.36, cBrass);
      for (const [lu, lv] of [[-3.98, -0.32], [-2.02, -0.32], [-3.98, 0.35], [-2.02, 0.35]]) {
        f.box(B.teak, lu - 0.032, lv - 0.032, hPlB + 0.08, lu + 0.032, lv + 0.032, hPlB + 0.34, cTeakDark);
        f.cyl(B.brass, lu, lv, hPlB + 0.03, hPlB + 0.09, 0.036, 0.036, 8, cBrass);
      }
      f.cyl(B.brass, -3.28, 0.02, hPlB + 0.43, hPlB + 0.49, 0.24, 0.28, 10, cBrass);
      emitThemed('fabric', 'deep', idx, () => f.box(B.fabric, -2.55, -0.14, hPlB + 0.43, -2.18, 0.12, hPlB + 0.47, themeCol(idx, 'deep')));
      emitThemed('fabric', 'accent', idx, () => f.box(B.fabric, -2.52, -0.11, hPlB + 0.47, -2.21, 0.09, hPlB + 0.50, themeCol(idx, 'accent')));
      f.cyl(B.brass, -5.65, 1.75, hPlB + 0.02, hPlB + 1.76, 0.03, 0.025, 6, cBrass);
      f.cyl(B.lampGlow, -5.65, 1.75, hPlB + 1.62, hPlB + 1.96, 0.25, 0.19, 10, cLamp);

      // A2. Dedicated Sober Modern Office / Study Suite inside Existing NW Garden Wing (100% clear of Kitchen Island & Stools!)
      addPatternedDhurrie(f, -9.95, 2.86, -7.85, 4.38, hPlB + 0.026, idx, 'diamond');
      // Reeded Teak & Brass Executive Writing Desk right by the sunlit South NW-wing royal window (u: -9.75..-8.05, v: 2.95..3.72)
      f.box(B.teak, -9.75, 2.95, hPlB + 0.72, -8.05, 3.72, hPlB + 0.77, cTeakDark);
      f.box(B.brass, -9.76, 3.70, hPlB + 0.73, -8.04, 3.73, hPlB + 0.76, cBrass);
      for (const pu of [-9.50, -8.30]) {
        f.box(B.teak, pu - 0.22, 3.00, hPlB + 0.04, pu + 0.22, 3.68, hPlB + 0.72, cTeakDark);
        for (let ru = pu - 0.18; ru <= pu + 0.18; ru += 0.06) f.cyl(B.teak, ru, 3.69, hPlB + 0.06, hPlB + 0.70, 0.011, 0.011, 5, cTeak);
        f.box(B.brass, pu - 0.22, 3.68, hPlB + 0.04, pu + 0.22, 3.71, hPlB + 0.07, cBrass);
      }
      emitThemed('fabric', 'deep', idx, () => f.box(B.fabric, -9.26, 3.64, hPlB + 0.28, -8.54, 3.68, hPlB + 0.70, themeCol(idx, 'deep')));
      // Executive Cane-and-Fabric Desk Chair (sleek tapered teak legs, brass ferrules, framed cane back & arms!) + warm brass desk lamp
      for (const [cu, cv] of [[-9.14, 3.82], [-8.66, 3.82], [-9.14, 4.26], [-8.66, 4.26]]) {
        f.box(B.teak, cu - 0.024, cv - 0.024, hPlB + 0.08, cu + 0.024, cv + 0.024, hPlB + 0.42, cTeakDark);
        f.cyl(B.brass, cu, cv, hPlB + 0.03, hPlB + 0.09, 0.026, 0.026, 6, cBrass);
      }
      f.box(B.teak, -9.16, 3.80, hPlB + 0.38, -8.64, 4.28, hPlB + 0.44, cTeakDark);
      emitThemed('fabric', 'soft', idx, () => f.box(B.fabric, -9.12, 3.83, hPlB + 0.44, -8.68, 4.24, hPlB + 0.52, themeCol(idx, 'soft')));
      f.box(B.teak, -9.16, 4.22, hPlB + 0.44, -9.11, 4.28, hPlB + 1.04, cTeakDark);
      f.box(B.teak, -8.69, 4.22, hPlB + 0.44, -8.64, 4.28, hPlB + 1.04, cTeakDark);
      f.box(B.teak, -9.16, 4.22, hPlB + 0.99, -8.64, 4.28, hPlB + 1.05, cTeakDark);
      f.box(B.teak, -9.11, 4.23, hPlB + 0.52, -8.69, 4.27, hPlB + 0.99, cCane);
      f.box(B.teak, -9.17, 3.84, hPlB + 0.64, -9.11, 4.26, hPlB + 0.69, cTeakDark);
      f.box(B.teak, -8.69, 3.84, hPlB + 0.64, -8.63, 4.26, hPlB + 0.69, cTeakDark);
      f.box(B.teak, -9.16, 3.84, hPlB + 0.44, -9.12, 3.89, hPlB + 0.64, cTeakDark);
      f.box(B.teak, -8.68, 3.84, hPlB + 0.44, -8.64, 3.89, hPlB + 0.64, cTeakDark);
      f.cyl(B.brass, -9.52, 3.24, hPlB + 0.77, hPlB + 1.12, 0.022, 0.018, 6, cBrass);
      f.cyl(B.lampGlow, -9.52, 3.24, hPlB + 1.06, hPlB + 1.26, 0.14, 0.10, 8, cLamp);
      // Tall Arched Cane-and-Brass Office Almirah Bookcase on West wall (u: -10.20..-9.65, v: 5.85..7.25 — facing East, clear of window & island!)
      f.box(B.teak, -10.20, 5.85, hPlB + 0.04, -9.65, 7.25, hPlB + 2.48, cTeakDark);
      for (const av of [6.22, 6.88]) {
        f.box(B.teak, -9.67, av - 0.26, hPlB + 0.34, -9.62, av + 0.26, hPlB + 1.88, cCane);
        f.box(B.brass, -9.64, av - 0.28, hPlB + 0.32, -9.61, av + 0.28, hPlB + 0.35, cBrass);
        f.box(B.brass, -9.64, av - 0.28, hPlB + 1.86, -9.61, av + 0.28, hPlB + 1.89, cBrass);
        f.box(B.limestone, -9.66, av - 0.30, hPlB + 1.96, -9.62, av + 0.30, hPlB + 2.42, cWardrobeIvory);
      }

      // B. 8-Seater Lakeside Dining Suite + 5-Globe Sculptural Brass Chandelier (u: +1.6..+5.4, v: -2.2..+0.4 — layout preserved!)
      f.box(B.teak, 1.65, -2.05, hPlB + 0.72, 5.15, -0.15, hPlB + 0.80, cTeak);
      for (const [lu, lv] of [[1.85, -1.88], [4.95, -1.88], [1.85, -0.32], [4.95, -0.32]]) {
        f.box(B.teak, lu - 0.045, lv - 0.045, hPlB + 0.02, lu + 0.045, lv + 0.045, hPlB + 0.72, cTeak);
      }
      for (const cu of [2.15, 2.98, 3.82, 4.65]) {
        for (const side of [-1, 1]) {
          const cv = -1.10 + side * 1.12;
          f.box(B.fabric, cu - 0.22, cv - 0.22, hPlB + 0.42, cu + 0.22, cv + 0.22, hPlB + 0.49, cCreamFab);
          f.box(B.teak, cu - 0.20, cv + side * 0.16, hPlB + 0.02, cu + 0.20, cv + side * 0.23, hPlB + 0.92, cTeak);
        }
      }
      f.cyl(B.brass, 3.40, -1.10, zF1 - 1.20, zF1 - 0.16, 0.022, 0.022, 6, cBrass);
      f.box(B.brass, 2.15, -1.14, zF1 - 1.23, 4.65, -1.06, zF1 - 1.17, cBrass);
      for (const gu of [2.30, 2.85, 3.40, 3.95, 4.50]) {
        addSphere(B.lampGlow, ...f.pt(gu, -1.10, zF1 - 1.30), 0.11, 0.11, 0.11, 8, 5, cLamp);
      }
      // C. Designer Waterfall-Marble Kitchen Island & Breakfast Bar (u: -8.8..-2.2, v: 4.8..6.8 — layout preserved!)
      f.box(B.teak, -8.6, 5.15, hPlB + 0.02, -2.4, 6.45, hPlB + 0.90, cTeak);
      f.box(B.limestone, -8.70, 5.05, hPlB + 0.90, -2.30, 6.54, hPlB + 0.98, cLime);
      for (const su of [-7.7, -6.2, -4.7, -3.2]) {
        f.cyl(B.bronze, su, 4.56, hPlB + 0.02, hPlB + 0.64, 0.032, 0.032, 6, cBronze);
        f.cyl(B.fabric, su, 4.56, hPlB + 0.64, hPlB + 0.72, 0.21, 0.21, 8, cCushion);
        f.cyl(B.brass, su, 5.75, zF1 - 1.32, zF1 - 0.16, 0.012, 0.012, 5, cBrass);
        addSphere(B.lampGlow, ...f.pt(su, 5.75, zF1 - 1.38), 0.095, 0.095, 0.115, 7, 5, cLamp);
      }

      // D. Redesigned Tirumala-12 Master Bedroom Suite (u: +4.4..+10.2, v: +2.0..+7.3 — Sunlit East Window, Arched Cane Wardrobe, Sculpted Bed, Triptych & Vanity!)
      addTeakLouvers(f, 4.4, 8.2, 1.85, hPlB + 0.02, zF1 - 0.18, 0.26);
      // Woven patterned bedroom dhurrie rug beneath the master bed
      addPatternedDhurrie(f, 5.20, 3.65, 9.10, 6.45, hPlB + 0.026, idx, 'diamond');
      // Panelled headboard accent wall + fluted teak side pilasters + 3-panel lakeside landscape triptych!
      emitThemed('stucco', 'plaster', idx, () => {
        f.box(B.stucco, 5.15, 7.22, hPlB + 0.04, 9.35, 7.36, zF1 - 0.22, themeCol(idx, 'plaster'), 2.0);
      });
      for (let fu = 5.22; fu <= 5.78; fu += 0.08) f.box(B.teak, fu, 7.18, hPlB + 0.04, fu + 0.038, 7.23, zF1 - 0.24, cTeak);
      for (let fu = 8.72; fu <= 9.28; fu += 0.08) f.box(B.teak, fu, 7.18, hPlB + 0.04, fu + 0.038, 7.23, zF1 - 0.24, cTeak);
      for (const tu of [6.40, 7.25, 8.10]) {
        f.box(B.teak, tu - 0.36, 7.18, hPlB + 1.62, tu + 0.36, 7.22, hPlB + 2.48, cTeakDark);
        f.box(B.limestone, tu - 0.32, 7.16, hPlB + 1.66, tu + 0.32, 7.19, hPlB + 2.44, cWardrobeIvory);
        emitThemed('fabric', 'ground', idx, () => f.box(B.fabric, tu - 0.28, 7.15, hPlB + 1.70, tu + 0.28, 7.17, hPlB + 2.40, themeCol(idx, 'ground')));
        emitThemed('fabric', 'deep', idx, () => f.box(B.fabric, tu - 0.27, 7.14, hPlB + 1.72, tu + 0.27, 7.16, hPlB + 2.04, themeCol(idx, 'deep')));
      }
      // Redesigned Master Bed: recessed dark-teak plinth, curved teak + upholstered headboard, crisp duvet, draped accent throw & layered pillows!
      f.box(B.teak, 5.90, 4.15, hPlB + 0.04, 8.60, 6.65, hPlB + 0.36, cTeakDark);
      f.box(B.fabric, 6.00, 4.25, hPlB + 0.36, 8.50, 6.58, hPlB + 0.66, cDuvet);
      // Draped woven accent throw blanket folded across the foot of the bed (live-themed!)
      emitThemed('fabric', 'accent', idx, () => {
        f.box(B.fabric, 5.95, 4.22, hPlB + 0.64, 8.55, 4.98, hPlB + 0.70, themeCol(idx, 'accent'), 1.5);
        f.box(B.fabric, 5.91, 4.22, hPlB + 0.34, 5.99, 4.98, hPlB + 0.68, themeCol(idx, 'accent'));
        f.box(B.fabric, 8.51, 4.22, hPlB + 0.34, 8.59, 4.98, hPlB + 0.68, themeCol(idx, 'accent'));
      });
      f.box(B.teak, 5.80, 6.56, hPlB + 0.36, 8.70, 6.76, hPlB + 1.48, cTeakDark);
      f.box(B.brass, 5.85, 6.54, hPlB + 1.44, 8.65, 6.58, hPlB + 1.47, cBrass);
      emitThemed('fabric', 'deep', idx, () => f.box(B.fabric, 5.93, 6.46, hPlB + 0.62, 8.57, 6.58, hPlB + 1.38, themeCol(idx, 'deep')));
      for (const pu of [6.68, 7.82]) {
        emitThemed('fabric', 'soft', idx, () => f.box(B.fabric, pu - 0.45, 5.95, hPlB + 0.66, pu + 0.45, 6.44, hPlB + 0.88, themeCol(idx, 'soft')));
        emitThemed('fabric', 'accent', idx, () => f.box(B.fabric, pu - 0.30, 5.72, hPlB + 0.66, pu + 0.30, 6.02, hPlB + 0.84, themeCol(idx, 'accent')));
      }
      // Turned teak bedside tables + warm celadon-ceramic & linen bedside lamps
      for (const bu of [5.40, 9.10]) {
        f.box(B.teak, bu - 0.30, 6.02, hPlB + 0.04, bu + 0.30, 6.62, hPlB + 0.56, cTeakDark);
        f.box(B.limestone, bu - 0.32, 6.00, hPlB + 0.56, bu + 0.32, 6.64, hPlB + 0.60, cIvoryQuartz);
        f.box(B.brass, bu - 0.10, 5.99, hPlB + 0.38, bu + 0.10, 6.02, hPlB + 0.41, cBrass);
        f.cyl(B.cobalt, bu, 6.32, hPlB + 0.60, hPlB + 0.84, 0.11, 0.08, 10, rgb('#2b625c'));
        f.cyl(B.lampGlow, bu, 6.32, hPlB + 0.82, hPlB + 1.08, 0.17, 0.13, 10, cLamp);
      }
      // Redesigned Tirumala-12 Arched Cane & Brass Master Wardrobe along West Master Partition (u: 4.42..5.04, v: 2.35..5.55 — facing East, leaving East window 100% unobstructed!)
      f.box(B.teak, 4.42, 2.35, hPlB + 0.02, 5.02, 5.55, hPlB + 0.10, cTeakDark);
      f.box(B.teak, 4.42, 2.35, hPlB + 0.10, 5.04, 5.55, hPlB + 2.74, cTeak);
      f.box(B.teak, 4.42, 2.33, hPlB + 2.72, 5.08, 5.57, hPlB + 2.78, cTeakDark);
      f.box(B.brass, 5.04, 2.34, hPlB + 2.28, 5.08, 5.56, hPlB + 2.31, cBrass);
      const nWDoors = 5;
      const wPitch = (5.50 - 2.40) / nWDoors;
      for (let di = 0; di < nWDoors; di++) {
        const dv0 = 2.40 + di * wPitch + 0.012;
        const dv1 = 2.40 + (di + 1) * wPitch - 0.012;
        const dMid = (dv0 + dv1) * 0.5;
        // Lacquered door face (live-themed cabinet color!)
        emitThemed('stucco', 'cabinet', idx, () => {
          f.box(B.stucco, 5.03, dv0, hPlB + 0.11, 5.08, dv1, hPlB + 2.27, themeCol(idx, 'cabinet'));
        });
        // Blond cane upper inset panel framed in champagne brass
        f.box(B.teak, 5.07, dv0 + 0.06, hPlB + 0.82, 5.10, dv1 - 0.06, hPlB + 2.18, cCane);
        f.box(B.brass, 5.09, dv0 + 0.05, hPlB + 0.81, 5.11, dv1 - 0.05, hPlB + 0.83, cBrass);
        f.box(B.brass, 5.09, dv0 + 0.05, hPlB + 2.17, 5.11, dv1 - 0.05, hPlB + 2.19, cBrass);
        // Cast brass ring pull + backplate
        f.cyl(B.brass, 5.12, dMid, hPlB + 1.07, hPlB + 1.13, 0.026, 0.026, 8, cBrass);
        // Flush ivory overhead loft cupboard + brass lip handle
        f.box(B.limestone, 5.03, dv0, hPlB + 2.32, 5.08, dv1, hPlB + 2.71, cWardrobeIvory);
        f.box(B.brass, 5.07, dMid - 0.06, hPlB + 2.35, 5.10, dMid + 0.06, hPlB + 2.37, cBrass);
      }
      // Stone Dressing Vanity + Brass-Framed Rounded Mirror + Upholstered Stool by the sunlit East window (u: 9.52..10.16, v: 2.15..3.35)
      f.box(B.teak, 9.56, 2.15, hPlB + 0.04, 10.16, 3.35, hPlB + 0.74, cTeakDark);
      f.box(B.limestone, 9.52, 2.12, hPlB + 0.74, 10.18, 3.38, hPlB + 0.79, cIvoryQuartz);
      f.box(B.brass, 10.12, 2.40, hPlB + 0.94, 10.18, 3.10, hPlB + 1.88, cBrass);
      f.box(B.glassDay, 10.10, 2.44, hPlB + 0.98, 10.14, 3.06, hPlB + 1.84, rgb('#d0d8d7'));
      f.cyl(B.teak, 9.18, 2.75, hPlB + 0.04, hPlB + 0.36, 0.18, 0.16, 10, cTeakDark);
      emitThemed('fabric', 'accent', idx, () => f.cyl(B.fabric, 9.18, 2.75, hPlB + 0.36, hPlB + 0.48, 0.22, 0.21, 10, themeCol(idx, 'accent')));

      // E. Solid Tirumala-12 Jaisalmer Gold Honey-Coloured Rectangular-Paved Interior Grand Staircase + Turned Teak & Brass Balustrade!
      const nStair = 14;
      const stairRise = (zF1 + 0.08 - hPlB) / nStair;
      const stairRun = 4.4 / nStair;
      for (let st = 0; st < nStair; st++) {
        const v0s = 2.4 + st * stairRun;
        const v1s = v0s + stairRun;
        const zt = hPlB + (st + 1) * stairRise;
        const zPrev = hPlB + st * stairRise;
        // Solid Jaisalmer stone waist soffit closing the underside cleanly (no open floating planks!)
        f.box(B.jaisalmer, 0.54, v0s, Math.max(hPlB, zPrev - 0.16), 1.96, v1s + 0.02, zt - 0.032, cJaisHoney[(st + 2) % 4], 1.5);
        // Staggered honey-gold rectangular paver treads with 1.2 cm bullnose overhang & recessed dark-honey drip risers
        const stag = (st % 2) * 0.5;
        const nColSt = 3;
        const cw = (1.96 - 0.54) / nColSt;
        for (let ci = 0; ci < nColSt + (st % 2); ci++) {
          const u0p = Math.max(0.54, 0.54 + (ci - stag) * cw) + 0.002;
          const u1p = Math.min(1.96, 0.54 + (ci + 1 - stag) * cw) - 0.002;
          if (u1p - u0p < 0.05) continue;
          const col = cJaisHoney[(st * 3 + ci) % 4];
          f.box(B.jaisalmer, u0p, v0s - 0.012, zt - 0.032, u1p, v1s, zt, col, 1.3);
          f.box(B.jaisalmer, u0p, v0s, zPrev, u1p, v0s + 0.012, zt - 0.032, cJaisHoney[(st + ci + 1) % 4], 1.3);
        }
        // Subtle recessed warm brass step-light on every 3rd tread along the stair edge!
        if (st % 3 === 1) {
          f.box(B.brass, 0.51, v0s + 0.09, zt + 0.12, 0.55, v0s + 0.21, zt + 0.19, cBrass);
          f.box(B.lampGlow, 0.50, v0s + 0.11, zt + 0.135, 0.53, v0s + 0.19, zt + 0.175, cLamp);
        }
        pushWalkFQ(0.55, v0s, 1.95, v1s + 0.06, zt);
      }
      // Full Tirumala-12 Turned Dark-Teak Newels, Acorn Finials, Profiled Teak Handrails, Bronze Balusters & Brass Leaves on BOTH sides!
      addRoyalBalustrade(f, 0.58, 2.40, hPlB + 0.02, 0.58, 6.80, zF1 + 0.08, 8, { railH: 0.96 });
      addRoyalBalustrade(f, 1.92, 2.40, hPlB + 0.02, 1.92, 6.80, zF1 + 0.08, 8, { railH: 0.96 });

      // 5. MAGNIFICENT G+1 UPPER MASTER PAVILION, WRAP-AROUND GLASS SKY-TERRACE & LOUVERED SUNSET PERGOLA!
      const pH = 1.02;
      f.box(B.limestone, -hw - 0.18, -hd - 0.18, zF1 - 0.06, hw + 0.18, hd + 0.18, zF1 + 0.08, cLime, 1.6);
      // Walkable 2nd-floor front & west wrap-around sunset sky-terrace!
      pushWalkFQ(-hw + 0.25, -hd + 0.25, hw - 0.25, bodyV0 + 0.3, zF1 + 0.08);
      pushWalkFQ(-hw + 0.25, bodyV0, bodyU0 + 0.3, 2.35, zF1 + 0.08);
      // Continuous frameless tempered glass & brushed bronze viewing balustrade along full 21 m front AND west balcony!
      f.box(B.stucco, -hw, -hd, zF1 + 0.04, hw, -hd + 0.22, zF1 + 0.26, wallCol, 2.4);
      addGlassTerraceRail(f, -hw + 0.26, hw - 0.26, -hd + 0.11, zF1 + 0.26, 0.84, 'v');
      f.box(B.stucco, -hw, -hd, zF1 + 0.04, -hw + 0.22, 2.55, zF1 + 0.26, wallCol, 2.4);
      addGlassTerraceRail(f, -hd + 0.26, 2.40, -hw + 0.11, zF1 + 0.26, 0.84, 'u');
      f.box(B.stucco, -hw, 2.55, zF1 + 0.04, -hw + 0.22, hd, zF1 + pH, wallCol, 2.4);
      f.box(B.stucco, -hw, hd - 0.22, zF1 + 0.04, hw, hd, zF1 + pH, wallCol, 2.4);
      f.box(B.stucco, hw - 0.22, -hd, zF1 + 0.04, hw, hd, zF1 + pH, wallCol, 2.4);

      // Dual-Volume Stepped Upper Master Pavilion (recessed behind expansive sky-terrace with deep teak cantilevered eaves!)
      const uV0 = -hd + 4.85;
      const zRMain = zF1 + hUB + 0.35;
      const zRWing = zF1 + hUB - 0.15;
      // Main Upper Master Suite (u: -6.8..+2.8)
      f.box(B.stucco, -6.8, uV0, zF1, 2.8, hd - 0.45, zRMain, wallCol, 2.4, 0.90);
      // Warm sandstone-accented East Upper Guest Wing (u: +2.4..+9.8) with vertical teak timber cladding ribs!
      f.box(B.stucco, 2.4, uV0 + 0.75, zF1, 9.8, hd - 1.65, zRWing, accentCol, 2.4, 0.90);
      addTimberCladdingRibs(f, 2.6, 5.2, uV0 + 0.75, zF1 + 0.12, zRWing - 0.12, -1, { vertical: true, step: 0.24, ribCol: cTeak });
      // Deep architectural cantilevered teak soffit eaves, crisp parapet rim walls & warm inlaid roof deck + skylight on BOTH upper volumes!
      f.box(B.teak, -7.45, uV0 - 0.65, zRMain - 0.12, 3.35, hd + 0.15, zRMain - 0.02, cTeakSoffit, 1.4);
      f.box(B.limestone, -7.55, uV0 - 0.72, zRMain - 0.02, 3.45, hd + 0.22, zRMain + 0.16, cLime, 1.8);
      // Recessed warm gravel/terracotta-slate roof plane + low honed parapet coping & architectural skylight lantern (finished aerial view!)
      f.box(B.plinth, -6.95, uV0 - 0.15, zRMain + 0.15, 2.85, hd - 0.25, zRMain + 0.20, calibratedRgb('#c8bfb0', 1.0, 0.34, 0.54), 2.2);
      f.box(B.limestone, -7.35, uV0 - 0.55, zRMain + 0.16, 3.25, uV0 - 0.22, zRMain + 0.44, cLime, 1.6);
      f.box(B.limestone, -7.35, hd - 0.22, zRMain + 0.16, 3.25, hd + 0.10, zRMain + 0.44, cLime, 1.6);
      f.box(B.limestone, -7.35, uV0 - 0.55, zRMain + 0.16, -7.02, hd + 0.10, zRMain + 0.44, cLime, 1.6);
      f.box(B.limestone, 2.92, uV0 - 0.55, zRMain + 0.16, 3.25, hd + 0.10, zRMain + 0.44, cLime, 1.6);
      // Subtle bronze-framed roof clerestory skylight above living salon
      f.box(B.bronze, -3.6, uV0 + 2.2, zRMain + 0.18, -0.4, uV0 + 4.4, zRMain + 0.42, cBronze);
      f.box(B.glassDay, -3.45, uV0 + 2.35, zRMain + 0.40, -0.55, uV0 + 4.25, zRMain + 0.45, cGlass);
      f.box(B.teak, 2.2, uV0 + 0.15, zRWing - 0.10, 10.35, hd - 1.15, zRWing - 0.02, cTeakSoffit, 1.4);
      f.box(B.limestone, 2.1, uV0 + 0.08, zRWing - 0.02, 10.45, hd - 1.08, zRWing + 0.14, cLime, 1.8);
      f.box(B.plinth, 2.65, uV0 + 0.65, zRWing + 0.13, 9.85, hd - 1.55, zRWing + 0.18, calibratedRgb('#c8bfb0', 1.0, 0.34, 0.54), 2.2);
      f.box(B.limestone, 2.30, uV0 + 0.22, zRWing + 0.14, 10.25, uV0 + 0.52, zRWing + 0.38, cLime, 1.6);
      f.box(B.limestone, 2.30, hd - 1.52, zRWing + 0.14, 10.25, hd - 1.22, zRWing + 0.38, cLime, 1.6);
      f.box(B.limestone, 9.95, uV0 + 0.22, zRWing + 0.14, 10.25, hd - 1.22, zRWing + 0.38, cLime, 1.6);
      // Upper floor panoramic sliding glass patio doors, corner glass & tall luminous rear windows
      addBP2PatioDoor(f, -3.6, uV0, zF1 + 0.08, 2.85, 2.65, -1, true);
      addBP2Window(f, 0.8, uV0, zF1 + 0.62, 1.80, 2.18, -1, { lit: true });
      addBP2Window(f, 7.2, uV0 + 0.75, zF1 + 0.62, 2.10, 2.15, -1, { lit: true, flowerBox: true });
      addBP2Window(f, -2.2, hd - 0.45, zF1 + 0.62, 1.85, 2.15, 1, { lit: true });
      addBP2Window(f, 6.2, hd - 1.65, zF1 + 0.62, 1.70, 2.08, 1, { lit: true });
      // Upper West-Side Window facing terracotta promenade & Japanese Maples!
      addBP2Window(f, uV0 + 2.8, -6.8, zF1 + 0.62, 1.95, 2.18, -1, { lit: true, flowerBox: true, axis: 'u' });

      // Grand Louvered Teak & Black-Bronze Sunset Sky-Pergola shading the West-Front Upper Balcony + Resort Loungers!
      for (const pu of [-hw + 0.55, -5.2, -0.4]) {
        f.box(B.bronze, pu - 0.085, -hd + 0.45, zF1 + 0.08, pu + 0.085, -hd + 0.62, zF1 + 2.85, cBronze);
      }
      f.box(B.bronze, -hw + 0.42, -hd + 0.42, zF1 + 2.78, -0.25, -hd + 0.66, zF1 + 2.94, cBronze);
      for (let lu = -hw + 0.75; lu <= -0.55; lu += 0.40) {
        f.box(B.teak, lu - 0.04, -hd + 0.44, zF1 + 2.86, lu + 0.04, uV0 + 0.12, zF1 + 2.96, cTeak);
      }
      // Twin upper sky-terrace teak resort sun loungers with cream cushions facing Lago Sereno
      for (const lu of [4.2, 6.4]) {
        f.box(B.teak, lu - 0.42, -hd + 1.25, zF1 + 0.08, lu + 0.42, -hd + 3.05, zF1 + 0.34, cTeak);
        f.box(B.fabric, lu - 0.36, -hd + 1.32, zF1 + 0.34, lu + 0.36, -hd + 2.98, zF1 + 0.46, cCreamFab);
        f.box(B.fabric, lu - 0.34, -hd + 2.48, zF1 + 0.46, lu + 0.34, -hd + 2.98, zF1 + 0.72, cCushion);
      }

      // 6. LUSH PHOTOREALISTIC PRIVATE LAWN GARDEN (Matching Central Villa Aurelia's Open Estate Sanctuary!)
      // A. Grand Warm-Terracotta & Honed-Limestone Front Garden Patio right at the foot of the Front Lakeside Stairs!
      f.box(B.limestone, stU - 3.35, -hd - 4.10, -0.04, stU + 3.35, -hd - 1.44, 0.032, cLime, 1.8);
      f.box(B.paver, stU - 3.00, -hd - 3.78, 0.025, stU + 3.00, -hd - 1.52, 0.042, cHexTerra, 1.0);
      pushWalkFQ(stU - 3.35, -hd - 4.10, stU + 3.35, -hd - 1.44, 0.042);

      // B. Curving Honed-Limestone Stepping-Stone Garden Paths:
      //    (i) Front Patio -> Spiaggia di Cristallo crystal pebble beach & Lago Sereno
      for (let si = 0; si < 5; si++) {
        const sv = -hd - 4.65 - si * 0.96;
        const su = stU + Math.sin(si * 0.75) * 0.42;
        f.cyl(B.limestone, su, sv, -0.03, 0.045, 0.48, 0.46, 12, cLime, 1.4);
      }
      //    (ii) Promenade Lawn Walk linking Red Promenade -> West Garden Pergola -> Front Patio -> West Portico Stairs!
      const gardenSteps = [
        [-12.2, -4.2], [-13.2, -5.1], [-12.6, -6.3], [-11.5, -7.5], [-10.2, -8.8],
        [-8.8, -9.8], [-7.4, -10.4], [-5.2, -10.5],
        [-11.8, -10.0], [-11.8, -11.0],
      ];
      for (const [su, sv] of gardenSteps) {
        f.cyl(B.limestone, su, sv, -0.03, 0.045, 0.44, 0.42, 12, cLime, 1.4);
      }

      // C. Freestanding Bougainvillea-Draped Teak Garden Pergola Pavilion on the Sunlit West-Front Lawn (`u=-11.8, v=-12.4` -> `[129.9, -24.7]`, verified CLEAR_GRASS!)
      {
        const pU = -11.8, pV = -12.4, pHW = 1.65, pHD = 1.45, pZ = 2.68;
        f.box(B.limestone, pU - pHW - 0.18, pV - pHD - 0.18, -0.04, pU + pHW + 0.18, pV + pHD + 0.18, 0.06, cLime, 1.6);
        f.box(B.paver, pU - pHW + 0.08, pV - pHD + 0.08, 0.055, pU + pHW - 0.08, pV + pHD - 0.08, 0.072, cHexTerra, 1.0);
        pushWalkFQ(pU - pHW - 0.18, pV - pHD - 0.18, pU + pHW + 0.18, pV + pHD + 0.18, 0.072);
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            const pu = pU + sx * (pHW - 0.12), pv = pV + sy * (pHD - 0.12);
            f.box(B.dryStone, pu - 0.16, pv - 0.16, 0.04, pu + 0.16, pv + 0.16, 0.56, cDry, 1.2);
            f.box(B.teak, pu - 0.09, pv - 0.09, 0.56, pu + 0.09, pv + 0.09, pZ, cTeak, 1.2);
            pushObsFBox(pu - 0.18, pv - 0.18, pu + 0.18, pv + 0.18, 0, pZ);
          }
        }
        // Main perimeter beams & louvered cedar overhead rafters + hanging warm brass garden lantern!
        f.box(B.teak, pU - pHW - 0.15, pV - pHD + 0.04, pZ - 0.14, pU + pHW + 0.15, pV - pHD + 0.22, pZ + 0.04, cTeak);
        f.box(B.teak, pU - pHW - 0.15, pV + pHD - 0.22, pZ - 0.14, pU + pHW + 0.15, pV + pHD - 0.04, pZ + 0.04, cTeak);
        for (let ru = pU - pHW - 0.06; ru <= pU + pHW + 0.08; ru += 0.36) {
          f.box(B.teak, ru - 0.04, pV - pHD - 0.18, pZ + 0.02, ru + 0.04, pV + pHD + 0.18, pZ + 0.13, cTeakSoffit);
        }
        f.cyl(B.brass, pU, pV, pZ - 0.42, pZ + 0.04, 0.015, 0.015, 5, cBrass);
        f.cyl(B.lampGlow, pU, pV, pZ - 0.62, pZ - 0.42, 0.12, 0.10, 8, cLamp);
        // Trailing pink/magenta bougainvillea vines woven gracefully into the pergola rafters & climbing its corner posts!
        addFloralDrift(pU - pHW + 0.12, pV - pHD + 0.12, pU + pHW - 0.12, pV + pHD - 0.12, pZ - 0.06, [cRoseA, cRoseB, cCreamBl], 16);
        for (const sx of [-1, 1]) {
          const cu = pU + sx * (pHW - 0.10), cv = pV + (pHD - 0.10);
          addFloralDrift(cu - 0.22, cv - 0.22, cu + 0.22, cv + 0.22, pZ - 0.62, [cRoseA, cRoseB], 5);
          addFloralDrift(cu - 0.20, cv - 0.20, cu + 0.20, cv + 0.20, pZ - 1.15, [cRoseB, cCreamBl], 4);
        }
        // Cushioned teak garden daybed bench inside pergola (sittable!)
        f.box(B.teak, pU - 1.05, pV + 0.32, 0.08, pU + 1.05, pV + 0.96, 0.42, cTeak);
        f.box(B.fabric, pU - 0.98, pV + 0.36, 0.42, pU + 0.98, pV + 0.90, 0.56, cCreamFab);
        f.box(B.fabric, pU - 0.96, pV + 0.72, 0.56, pU + 0.96, pV + 0.96, 0.96, cCushion);
        const sYaw = Math.atan2(Math.sin(v.yaw || 0), -Math.cos(v.yaw || 0)) + Math.PI;
        const pSeat = s2t(...f.pt(pU, pV + 0.58, 0.07));
        const pStand = s2t(...f.pt(pU, pV - 0.52, 0.07));
        villaSeats.push({
          id: 'seat-pebble-garden-pergola', label: 'Villa Cristallo Bougainvillea Garden Pergola',
          position: pSeat, pos: pSeat, standPos: pStand, floor: 0, seatH: 0.50, seatTop: 0.50,
          yaw: sYaw, style: 'sofa', roomId: 'outdoors', outdoor: true,
        });
      }

      // D. Ornamental Carved-Limestone Tiered Lotus Lawn Fountain (`u=-6.4, v=-11.0` -> `[134.7, -27.5]`, verified CLEAR_GRASS!)
      {
        const fU = -6.4, fV = -11.0;
        f.cyl(B.limestone, fU, fV, -0.04, 0.08, 1.72, 1.66, 16, cLime, 1.5);
        // Hollow 8-segment rotated octagonal limestone curb revealing shimmering aqua water basin inside!
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
          const ku = fU + Math.cos(a) * 1.18, kv = fV + Math.sin(a) * 1.18;
          const kp = f.pt(ku, kv, 0.29);
          addRotBox(B.limestone, kp[0], kp[1], kp[2], 1.02, 0.24, 0.46, (v.yaw || 0) + a + Math.PI * 0.5, cLime, 1.2);
          addRotBox(B.limestone, kp[0], kp[1], kp[2] + 0.26, 1.08, 0.30, 0.06, (v.yaw || 0) + a + Math.PI * 0.5, cFloorMarble, 1.2);
        }
        f.cyl(B.cobalt, fU, fV, 0.06, 0.42, 1.12, 1.12, 16, cAquaBowl, 1.2);
        f.cyl(B.limestone, fU, fV, 0.08, 0.96, 0.24, 0.16, 12, cLime);
        f.cyl(B.limestone, fU, fV, 0.92, 1.12, 0.18, 0.62, 16, cLime);
        f.cyl(B.limestone, fU, fV, 1.10, 1.48, 0.12, 0.08, 10, cLime);
        addSphere(B.brass, ...f.pt(fU, fV, 1.56), 0.11, 0.11, 0.15, 8, 6, cBrass);
        pushObsFBox(fU - 1.35, fV - 1.35, fU + 1.35, fV + 1.35, 0, 1.6);
        addFloralDrift(fU - 1.75, fV - 1.75, fU + 1.75, fV + 1.75, 0.08, [cRoseB, cLav, cCreamBl], 16);
      }

      // E. Curved Low Stacked-Stone Botanical Flowerbeds + Lakeside Pebble-Cove Viewing Bench + Warm Estate Path Bollards!
      for (const [bU0, bV0, bU1, bV1, pal] of [
        [-14.8, -14.8, -13.6, -13.6, [cRoseA, cRoseB, cCreamBl]],
        [-12.2, 2.2, -10.8, 6.2, [cLav, cRoseB, cCreamBl]],
        [9.0, -10.6, 10.6, -9.2, [cRoseA, cLav, cCreamBl]],
        [1.8, -9.2, 4.4, -8.3, [cRoseB, cCreamBl, cLav]],
        [-8.8, -9.2, -5.8, -8.3, [cRoseA, cRoseB, cCreamBl]],
      ]) {
        f.box(B.dryStone, bU0, bV0, -0.04, bU1, bV1, 0.28, cDry, 1.4);
        f.box(B.limestone, bU0 - 0.04, bV0 - 0.04, 0.28, bU1 + 0.04, bV1 + 0.04, 0.34, cLime, 1.2);
        addFloralDrift(bU0 + 0.06, bV0 + 0.06, bU1 - 0.06, bV1 - 0.06, 0.34, pal, 18);
      }
      // Upgraded Private Lakeside Pebble-Cove Viewing Bench overlooking Spiaggia di Cristallo & East Stone Bridge!
      {
        const bu = 5.0, bv = -10.4;
        f.box(B.limestone, bu - 1.25, bv - 0.55, -0.03, bu + 1.25, bv + 0.55, 0.05, cLime, 1.4);
        f.box(B.teak, bu - 1.02, bv - 0.30, 0.42, bu + 1.02, bv + 0.30, 0.50, cTeak);
        f.box(B.fabric, bu - 0.94, bv - 0.24, 0.50, bu + 0.94, bv + 0.24, 0.58, cCreamFab);
        f.box(B.teak, bu - 1.02, bv + 0.22, 0.50, bu + 1.02, bv + 0.30, 0.94, cTeak);
        for (const lu of [-0.86, 0.86]) f.box(B.bronze, bu + lu - 0.04, bv - 0.26, 0.05, bu + lu + 0.04, bv + 0.26, 0.42, cBronze);
        const sYaw = Math.atan2(Math.sin(v.yaw || 0), -Math.cos(v.yaw || 0)) + Math.PI;
        const pBench = s2t(...f.pt(bu, bv, 0.04));
        const pStand = s2t(...f.pt(bu, bv - 1.0, 0.04));
        villaSeats.push({
          id: 'seat-pebble-garden-bench', label: 'Villa Cristallo Pebble-Cove Viewing Bench',
          position: pBench, pos: pBench, standPos: pStand, floor: 0, seatH: 0.50, seatTop: 0.50,
          yaw: sYaw, style: 'chair', roomId: 'outdoors', outdoor: true,
        });
      }
      // Warm brass-and-stone garden path bollards illuminating the velvet lawn, pergola & pebble approach!
      for (const [lu, lv] of [
        [stU - 3.45, -hd - 4.05], [stU + 3.45, -hd - 4.05],
        [-13.8, -11.0], [-9.2, -13.6], [3.5, -10.4], [6.5, -10.4],
      ]) {
        addEstateBollard(lu, lv, 0);
      }

      // Open-garden botanical accents framing flanks & promenade lawn corners (zero obstruction to pebble beach vista!)
      for (const [sp, pu, pv, sc] of [
        ['japanese_maple', -hw - 2.4, 5.2, 0.96],
        ['variegated_bush', -13.6, -15.2, 0.88],
        ['italian_cypress', hw + 1.8, 3.8, 0.86],
        ['variegated_bush', hw + 1.6, -4.8, 0.92],
        ['bougainvillea', -hw - 1.8, 2.2, 0.86],
      ]) {
        const pt = f.pt(pu, pv, 0);
        if (!sampler.isWater(pt[0], pt[1], 1.0)) {
          villaPlants.push({ species: sp, x: pt[0], y: pt[1], z: zGround, scale: sc });
        }
      }
      return;
    }

    // ---- Special Archetype A: Architectural Swiss-Modern Timber & Stone Alpine Bungalow Villa ----
    // High-craftsmanship mountain residence: hand-laid river-stone hearth plinth, chamfered vertical & horizontal
    // cedar board-and-batten timber joinery, cast-bronze column moisture shoes, modern floor-to-ceiling wraparound
    // corner glazing, cantilevered glass-and-timber alpine viewing deck, deeply overhanging Welsh-slate gable roof
    // with exposed sculpted rafters, recessed soffit wash-lights & curated alpine evergreen/camellia garden!
    if (isAlpineChalet) {
      const cCedar = calibratedRgb('#9a6e46', 1.0, 0.14, 0.28);
      const cCedarLt = calibratedRgb('#b0845a', 1.0, 0.18, 0.34);
      const cTimberDk = calibratedRgb('#543a26', 1.0, 0.055, 0.12);
      const cChaletSlate = calibratedRgb('#424c56', 1.0, 0.05, 0.11);
      // Hand-laid river-stone alpine plinth & ground masonry core + deep honed-limestone water table
      f.box(B.dryStone, -hw - 0.18, -hd - 0.18, -0.58, hw + 0.18, hd + 0.18, 0.84, cDry, 1.8, 0.80);
      f.box(B.limestone, -hw - 0.24, -hd - 0.24, 0.78, hw + 0.24, hd + 0.24, 0.94, cLime, 1.8);
      // Warm honed limestone & stone-clad ground floor (recessed deep front veranda facing valley!)
      f.box(B.stucco, -hw, -hd + 2.35, 0.92, hw * 0.22, hd, 3.82, wallCol, 2.4, 0.88);
      f.box(B.dryStone, hw * 0.18, -hd + 0.55, 0.92, hw, hd, 3.82, cDry, 2.0, 0.86);
      // Deep habitable front veranda deck + fluted timber soffit battens + columns seated on stone & bronze moisture shoes!
      f.box(B.limestone, -hw - 0.06, -hd - 0.06, 0.84, hw * 0.25, -hd + 2.42, 0.96, cLime, 1.5);
      f.box(B.teak, -hw + 0.1, -hd + 0.1, 3.58, hw * 0.20, -hd + 2.35, 3.72, cCedarLt, 1.4);
      for (let ru = -hw + 0.45; ru < hw * 0.16; ru += 0.44) {
        f.box(B.teak, ru - 0.03, -hd + 0.1, 3.52, ru + 0.03, -hd + 2.34, 3.59, cTimberDk);
      }
      for (let bi = 0; bi <= 2; bi++) {
        const cu = -hw + 0.34 + (bi / 2) * (hw * 1.18 - 0.68);
        f.box(B.dryStone, cu - 0.24, -hd + 0.04, 0.92, cu + 0.24, -hd + 0.48, 1.48, cDry);
        f.box(B.bronze, cu - 0.17, -hd + 0.09, 1.48, cu + 0.17, -hd + 0.43, 1.58, cBronze);
        f.box(B.teak, cu - 0.14, -hd + 0.12, 1.58, cu + 0.14, -hd + 0.40, 3.68, cTimberDk);
        f.box(B.bronze, cu - 0.16, -hd + 0.10, 3.56, cu + 0.16, -hd + 0.42, 3.68, cBronze);
      }
      // Grand modern teak-and-bronze entrance door + warm sconce lanterns + wide honed stone steps
      const entU = -hw * 0.42;
      f.box(B.bronze, entU - 0.96, -hd + 2.26, 0.94, entU + 0.96, -hd + 2.42, 3.36, cBronze);
      f.box(B.teak, entU - 0.86, -hd + 2.29, 0.96, entU + 0.86, -hd + 2.39, 3.28, cTimberDk);
      f.cyl(B.brass, entU + 0.38, -hd + 2.24, 1.88, 2.32, 0.022, 0.022, 6, cBrass);
      addSconce(f, entU - 1.18, -hd + 2.34, 2.44, -1);
      addSconce(f, entU + 1.18, -hd + 2.34, 2.44, -1);
      addJaisalmerSteps(f, entU - 1.55, entU + 1.55, -hd + 0.04, 4, 0.0, 0.92, { stepDepth: 0.36, outSign: -1, axis: 'v', seed: idx * 7 + 3 });
      for (const side of [-1, 1]) {
        addRoyalBalustrade(f, entU + side * 1.46, -hd - 1.32, 0.16, entU + side * 1.46, -hd - 0.06, 0.92, 3, { railH: 0.84 });
      }
      // Modern floor-to-ceiling wraparound corner glass bay on projecting right stone hearth wing!
      addModernCornerWindow(f, hw, -hd + 0.55, 1.02, hw * 0.62, 2.65, 2.52, 1, -1, true);

      // Rich chamfered cedar board-and-batten upper chalet storey + sculpted structural glulam corner piers + loft gable!
      f.box(B.teak, -hw - 0.14, -hd + 1.15, 3.80, hw + 0.14, hd + 0.14, 6.88, cCedar, 1.9, 0.88);
      addTimberCladdingRibs(f, -hw - 0.10, hw + 0.10, -hd + 1.15, 3.84, 6.84, -1, { vertical: true, step: 0.42, ribCol: cTimberDk });
      addTimberCladdingRibs(f, -hw - 0.10, hw + 0.10, hd + 0.14, 3.84, 6.84, 1, { vertical: true, step: 0.42, ribCol: cTimberDk });
      addTimberCladdingRibs(f, -hd + 1.25, hd + 0.05, -hw - 0.14, 3.84, 6.84, -1, { vertical: false, step: 0.38, ribCol: cTimberDk, axis: 'u' });
      addTimberCladdingRibs(f, -hd + 1.25, hd + 0.05, hw + 0.14, 3.84, 6.84, 1, { vertical: false, step: 0.38, ribCol: cTimberDk, axis: 'u' });
      f.gableWall(B.teak, -hw - 0.14, -hd + 1.15, hd + 0.14, 6.84, 9.95, false, cCedarLt);
      f.gableWall(B.teak, hw + 0.14, -hd + 1.15, hd + 0.14, 6.84, 9.95, true, cCedarLt);
      for (const sx of [-1, 1]) {
        for (const sy of [-hd + 1.15, hd + 0.14]) {
          f.box(B.teak, sx * (hw + 0.16) - 0.16, sy - 0.16, 3.76, sx * (hw + 0.16) + 0.16, sy + 0.16, 6.94, cTimberDk);
          f.box(B.bronze, sx * (hw + 0.16) - 0.18, sy - 0.18, 3.76, sx * (hw + 0.16) + 0.18, sy + 0.18, 3.90, cBronze);
        }
      }
      // Cantilevered architectural timber & tempered-glass panoramic alpine viewing balconies (zero chunky flat rail boxes!)
      for (const vs of [-1, 1]) {
        const bv0 = vs < 0 ? -hd - 0.62 : hd + 0.12;
        const bv1 = vs < 0 ? -hd + 1.20 : hd + 1.65;
        const rv = vs < 0 ? -hd - 0.54 : hd + 1.56;
        f.box(B.teak, -hw - 0.34, bv0, 3.66, hw + 0.34, bv1, 3.86, cTimberDk);
        f.box(B.bronze, -hw - 0.36, bv0, 3.84, hw + 0.36, bv1, 3.88, cBronze);
        addGlassTerraceRail(f, -hw - 0.28, hw + 0.28, rv, 3.86, 0.96, 'v');
        // Sculpted diagonal glulam knee-braces tying roof purlins back to timber piers
        for (let bu = -hw + 0.9; bu <= hw - 0.9; bu += 2.8) {
          addBeam(B.teak, f.pt(bu, vs < 0 ? -hd + 1.15 : hd + 0.14, 5.78), f.pt(bu, rv + vs * 0.18, 6.72), 0.068, cTimberDk, 6);
        }
      }
      // Deeply overhanging Welsh-slate alpine gable roof + exposed carved purlin beams + steel fascia gutter + stone chimney!
      f.gableRoof(B.roofSlate, -hw - 1.72, hw + 1.72, -hd - 0.92, hd + 1.94, 6.18, 10.12, cChaletSlate, 1.7);
      f.box(B.bronze, -hw - 1.76, -hd - 0.98, 6.08, hw + 1.76, -hd - 0.86, 6.22, cBronze);
      f.box(B.bronze, -hw - 1.76, hd + 1.88, 6.08, hw + 1.76, hd + 2.00, 6.22, cBronze);
      for (const [pv, pz] of [[-hd - 0.05, 6.86], [-hd * 0.18, 8.28], [0.52, 9.75], [hd * 0.54, 8.28], [hd + 1.10, 6.86]]) {
        f.box(B.teak, -hw - 1.86, pv - 0.11, pz - 0.12, hw + 1.86, pv + 0.11, pz + 0.12, cTimberDk);
      }
      // Modern bronze-framed alpine gable dormer + stone fireplace chimney with copper flue cap
      f.box(B.teak, -1.48, -hd * 0.56, 6.86, 1.48, 0.35, 8.76, cCedarLt);
      f.gableRoof(B.roofSlate, -1.78, 1.78, -hd * 0.84, 0.45, 8.62, 9.52, cChaletSlate, 1.4);
      addBP2Window(f, 0, -hd * 0.56, 7.12, 1.56, 1.42, -1, { lit: true });
      f.box(B.dryStone, hw * 0.44, -0.45, 6.6, hw * 0.44 + 1.04, 0.62, 10.95, cDry, 1.8);
      f.box(B.limestone, hw * 0.38, -0.52, 10.90, hw * 0.44 + 1.10, 0.68, 11.08, cLime);
      f.cyl(B.brass, hw * 0.44 + 0.52, 0.08, 11.08, 11.46, 0.24, 0.18, 8, cBrass);
      // Warm modern multi-pane architectural windows & wide sliding glass balcony doors on all 4 facades
      addBP2Window(f, -hw * 0.70, -hd + 2.35, 1.48, 1.60, 2.02, -1, { lit: true, flowerBox: true });
      for (const wu of [-hw * 0.56, hw * 0.56]) {
        addBP2Window(f, wu, hd, 1.52, 1.54, 1.96, 1, { lit: true });
        addBP2Window(f, wu, -hd + 1.15, 4.44, 1.56, 1.92, -1, { lit: true });
        addBP2Window(f, wu, hd + 0.14, 4.44, 1.52, 1.92, 1, { lit: true });
      }
      addBP2PatioDoor(f, 0, -hd + 1.15, 3.84, 2.35, 2.44, -1, true);
      addBP2PatioDoor(f, 0, hd + 0.14, 3.84, 2.25, 2.44, 1, true);
      for (const side of [-1, 1]) {
        addBP2Window(f, 0.6, side * hw, 1.52, 1.48, 1.96, side, { lit: true, axis: 'u' });
        addBP2Window(f, 0.6, side * (hw + 0.14), 4.44, 1.44, 1.88, side, { lit: true, axis: 'u' });
      }
      // Curated snow-foothill winter camellia flower borders + alpine spruce & silver birch garden framing
      addGardenFlowerBorder(f, -hw + 0.5, hw - 0.5, -hd - 1.75, v.bloomTheme || 'winter_camellia');
      const pFir = f.pt(-hw - 3.2, hd + 0.8, 0);
      const pBirch = f.pt(hw + 3.2, -hd + 1.6, 0);
      const pBush = f.pt(-hw - 2.2, -hd - 1.4, 0);
      villaPlants.push({ species: 'snowy_alpine_fir', x: pFir[0], y: pFir[1], z: zGround, scale: 0.84 + rnd() * 0.12 });
      villaPlants.push({ species: 'silver_birch', x: pBirch[0], y: pBirch[1], z: zGround, scale: 0.82 + rnd() * 0.12 });
      villaPlants.push({ species: 'variegated_bush', x: pBush[0], y: pBush[1], z: zGround, scale: 0.82 + rnd() * 0.12 });
      return;
    }

    // ---- Special Archetype B: Winter-Special London Georgian Heritage Townhouse Villa ----
    if (isLondonGeorgian) {
      const cBrick = idx % 2 === 0 ? rgb('#a4765e') : rgb('#e5ddd0');
      const cAshlar = rgb('#ddd4c4');
      const cRoofSl = rgb('#46505a');
      // Rusticated Bath-stone plinth + lower ashlar ground floor + warm heritage brick/stucco piano nobile!
      f.box(B.plinth, -hw - 0.14, -hd - 0.14, -0.45, hw + 0.14, hd + 0.14, hPl, cPlinth, 2.0, 0.78);
      f.box(B.limestone, -hw - 0.04, -hd - 0.04, hPl, hw + 0.04, hd + 0.04, hPl + hG, cAshlar, 2.2, 0.88);
      for (const gz of [hPl + 0.78, hPl + 1.56, hPl + 2.34]) {
        f.box(B.limestone, -hw - 0.07, -hd - 0.07, gz, hw + 0.07, hd + 0.07, gz + 0.05, cLime);
      }
      f.box(B.stucco, -hw, -hd, hPl + hG, hw, hd, hPl + hG + hU, cBrick, 2.6, 0.90);
      // Classical belt string-course, stepped dentil roof cornice & stone parapet wall!
      const zF1 = hPl + hG;
      const zRoof = zF1 + hU;
      f.box(B.limestone, -hw - 0.18, -hd - 0.18, zF1 - 0.08, hw + 0.18, hd + 0.18, zF1 + 0.14, cLime, 1.8);
      f.box(B.limestone, -hw - 0.28, -hd - 0.28, zRoof - 0.18, hw + 0.28, hd + 0.28, zRoof + 0.10, cLime, 1.8);
      f.box(B.limestone, -hw - 0.06, -hd - 0.06, zRoof + 0.10, hw + 0.06, hd + 0.06, zRoof + 0.68, cAshlar, 2.0);
      f.box(B.limestone, -hw - 0.12, -hd - 0.12, zRoof + 0.68, hw + 0.12, hd + 0.12, zRoof + 0.78, cLime);
      // Corner Bath-stone quoins
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          f.box(B.limestone, sx * hw - 0.26, sy * hd - 0.26, hPl, sx * hw + 0.26, sy * hd + 0.26, zRoof, cLime, 1.6);
        }
      }
      // Steep London Welsh-slate Mansard roof + 3 front & 2 rear pediment dormers + twin brick chimney stacks!
      f.gableRoof(B.roofSlate, -hw + 0.06, hw - 0.06, -hd + 0.06, hd - 0.06, zRoof + 0.45, zRoof + 3.05, cRoofSl, 1.8);
      f.gableWall(B.roofSlate, -hw + 0.08, -hd + 0.08, hd - 0.08, zRoof + 0.48, zRoof + 2.98, false, cRoofSl);
      f.gableWall(B.roofSlate, hw - 0.08, -hd + 0.08, hd - 0.08, zRoof + 0.48, zRoof + 2.98, true, cRoofSl);
      for (const vs of [-1, 1]) {
        for (const du of [-hw * 0.46, hw * 0.46]) {
          const dv0 = vs < 0 ? -hd * 0.80 : hd * 0.18;
          const dv1 = vs < 0 ? -hd * 0.18 : hd * 0.80;
          f.box(B.limestone, du - 0.76, dv0, zRoof + 0.62, du + 0.76, dv1, zRoof + 2.28, cLime);
          f.gableRoof(B.roofSlate, du - 0.92, du + 0.92, dv0 - 0.16, dv1 + 0.16, zRoof + 2.18, zRoof + 2.86, cRoofSl, 1.2);
          addBP2Window(f, du, vs < 0 ? dv0 : dv1, zRoof + 0.86, 0.94, 1.18, vs, { lit: true });
        }
      }
      for (const csx of [-1, 1]) {
        const chU = csx * (hw - 0.72);
        f.box(B.stucco, chU - 0.44, -0.58, zRoof + 0.8, chU + 0.44, 0.58, zRoof + 3.95, cBrick);
        f.box(B.limestone, chU - 0.52, -0.66, zRoof + 3.88, chU + 0.52, 0.66, zRoof + 4.06, cLime);
        for (const py of [-0.26, 0.26]) {
          f.cyl(B.roofClay, chU, py, zRoof + 4.04, zRoof + 4.52, 0.12, 0.095, 7, cClay);
        }
      }
      // Classical Georgian pedimented front entrance portico (Jaisalmer gold steps + paired fluted columns + coach lamps!)
      f.box(B.limestone, -1.55, -hd - 1.35, 0, 1.55, -hd + 0.04, hPl, cAshlar);
      addJaisalmerSteps(f, -1.42, 1.42, -hd - 1.32, 3, 0.0, hPl, { stepDepth: 0.34, outSign: -1, axis: 'v', seed: idx * 5 + 1 });
      for (const side of [-1, 1]) {
        addRoyalBalustrade(f, side * 1.34, -hd - 2.24, 0.12, side * 1.34, -hd - 1.38, hPl, 2, { railH: 0.84 });
      }
      for (const cu of [-1.18, 1.18]) {
        f.cyl(B.limestone, cu, -hd - 1.05, hPl, hPl + 2.85, 0.15, 0.13, 10, cLime);
      }
      f.box(B.limestone, -1.58, -hd - 1.38, hPl + 2.85, 1.58, -hd + 0.05, hPl + 3.22, cLime);
      f.box(B.bronze, -0.64, -hd - 0.08, hPl, 0.64, -hd + 0.02, hPl + 2.38, cBronze);
      f.box(B.brass, 0.36, -hd - 0.12, hPl + 1.12, 0.44, -hd - 0.06, hPl + 1.32, cBrass);
      f.box(B.winWarm, -0.60, -hd - 0.06, hPl + 2.42, 0.60, -hd + 0.02, hPl + 2.84, cWinGlow);
      addSconce(f, -0.92, -hd, hPl + 2.05, -1);
      addSconce(f, 0.92, -hd, hPl + 2.05, -1);
      // Flanking projecting 2-storey London Georgian Bay Windows on BOTH left & right front wings!
      for (const s of [-1, 1]) {
        const bu = s * (hw * 0.56);
        f.box(B.limestone, bu - 1.48, -hd - 0.82, hPl, bu + 1.48, -hd + 0.04, zF1, cAshlar, 1.8);
        f.box(B.stucco, bu - 1.40, -hd - 0.74, zF1, bu + 1.40, -hd + 0.04, zRoof - 0.18, cBrick, 2.0);
        f.box(B.limestone, bu - 1.56, -hd - 0.90, zF1 - 0.06, bu + 1.56, -hd + 0.04, zF1 + 0.12, cLime);
        f.box(B.limestone, bu - 1.56, -hd - 0.90, zRoof - 0.22, bu + 1.56, -hd + 0.04, zRoof + 0.04, cLime);
        addBP2Window(f, bu, -hd - 0.82, hPl + 0.68, 1.72, 2.15, -1, { lit: true });
        addBP2Window(f, bu, -hd - 0.74, zF1 + 0.62, 1.66, 2.05, -1, { lit: true });
      }
      // Center upper Juliet balcony window + full rear & side elevations!
      addBP2PatioDoor(f, 0, -hd, zF1 + 0.18, 1.68, 2.38, -1, true);
      f.box(B.bronze, -1.25, -hd - 0.34, zF1 + 1.02, 1.25, -hd - 0.28, zF1 + 1.08, cBronze);
      for (let b = -4; b <= 4; b++) {
        f.box(B.bronze, b * 0.28 - 0.02, -hd - 0.33, zF1 + 0.18, b * 0.28 + 0.02, -hd - 0.29, zF1 + 1.04, cBronze);
      }
      for (const wu of [-hw * 0.56, 0, hw * 0.56]) {
        addBP2Window(f, wu, hd, hPl + 0.68, 1.48, 2.12, 1, { lit: (idx + Math.round(wu)) % 2 === 0 });
        addBP2Window(f, wu, hd, zF1 + 0.62, 1.44, 2.04, 1, { lit: true });
      }
      for (const side of [-1, 1]) {
        for (const wv of [-hd * 0.36, hd * 0.36]) {
          addBP2Window(f, wv, side * hw, hPl + 0.68, 1.38, 2.08, side, { lit: idx % 2 === 0, axis: 'u' });
          addBP2Window(f, wv, side * hw, zF1 + 0.62, 1.36, 2.00, side, { lit: true, axis: 'u' });
        }
      }
      // Curated refined London garden framing (silver birch + compact sakura + lush flowering shrub!)
      const pL = f.pt(-hw - 2.6, -hd + 1.4, 0);
      const pR = f.pt(hw + 2.8, hd - 1.2, 0);
      const pF = f.pt(hw + 1.8, -hd - 1.6, 0);
      villaPlants.push({ species: 'silver_birch', x: pL[0], y: pL[1], z: zGround, scale: 0.78 + rnd() * 0.14 });
      villaPlants.push({ species: 'sakura_blossom', x: pR[0], y: pR[1], z: zGround, scale: 0.76 + rnd() * 0.16 });
      villaPlants.push({ species: 'variegated_bush', x: pF[0], y: pF[1], z: zGround, scale: 0.80 + rnd() * 0.14 });
      return;
    }

    f.box(B.plinth, -hw, -hd, -0.45, hw, hd, hPl, cPlinth, 2.0, 0.78);
    f.box(B.limestone, -hw - 0.05, -hd - 0.05, hPl - 0.05, hw + 0.05, hd + 0.05, hPl + 0.03, cLime, 1.8);

    // Front (-v) & Rear (+v) Veranda depths: EVERY two-story villa is now double-fronted with rear architectural relief!
    const verD = isComo ? 2.9 : 2.7;
    const bodyV0 = -hd + verD;
    const rearVerD = isSingle ? 0 : (isBackEstate ? 2.55 : 1.95);
    const rearWingSide = idx % 2 === 0 ? -1 : 1; // asymmetric stepped rear garden bay vs rear open veranda!
    const bodyV1 = hd - rearVerD;

    // Ground floor main body (stepped on BOTH front and rear so no elevation is a blank flat box!)
    if (isLWing) {
      f.box(B.stucco, -hw, bodyV0, hPl, hw * 0.18, hd, hPl + hG, wallCol, 2.4, 0.88);
      f.box(B.stucco, -hw * 0.05, -hd * 0.08, hPl, hw, hd, hPl + hG, accentCol, 2.4, 0.88);
      f.box(B.limestone, hw * 0.18, -hd, hPl - 0.04, hw, -hd * 0.08, hPl + 0.02, cLime, 1.4);
      f.box(B.cobalt, hw * 0.30, -hd + 0.9, hPl + 0.01, hw - 0.8, -hd * 0.22, hPl + 0.07, rgb('#36a8b2'));
    } else if (!isSingle) {
      // Main core spans bodyV0..bodyV1; one rear wing steps proudly out to +hd while the other opens into a colonnaded rear garden verandah!
      f.box(B.stucco, -hw, bodyV0, hPl, hw, bodyV1, hPl + hG, wallCol, 2.4, 0.88);
      const rwU0 = rearWingSide < 0 ? -hw : -hw * 0.04;
      const rwU1 = rearWingSide < 0 ? hw * 0.04 : hw;
      f.box(B.stucco, rwU0, bodyV1 - 0.1, hPl, rwU1, hd, hPl + hG, accentCol, 2.4, 0.88);
    } else {
      f.box(B.stucco, -hw, bodyV0, hPl, hw, hd, hPl + hG, wallCol, 2.4, 0.88);
    }

    // ---- Front (-v) Welcoming Villa Aurelia Colonnaded Verandah ----
    const verU0 = -hw;
    const verU1 = (arch === 'classic_bp2' || isBackEstate) ? -hw * 0.04 : isLWing ? hw * 0.18 : hw;
    f.box(B.limestone, verU0, -hd, hPl - 0.02, verU1, bodyV0 + 0.1, hPl + 0.04, cLime, 1.4);
    f.box(B.teak, verU0 + 0.1, -hd + 0.1, hPl + hG - 0.24, verU1 - 0.1, bodyV0, hPl + hG - 0.16, cTeakSoffit, 1.2);
    f.box(B.stucco, verU0 - 0.18, -hd - 0.22, hPl + hG - 0.16, verU1 + 0.18, bodyV0 + 0.15, hPl + hG + 0.14, wallCol, 2.4);
    f.box(B.limestone, verU0 - 0.24, -hd - 0.28, hPl + hG + 0.14, verU1 + 0.24, bodyV0 + 0.15, hPl + hG + 0.24, cLime, 1.8);

    const verSpan = verU1 - verU0;
    const nBays = verSpan > 11 ? 4 : verSpan > 7 ? 3 : 2;
    for (let bi = 0; bi <= nBays; bi++) {
      const cu = verU0 + 0.22 + (bi / nBays) * (verSpan - 0.44);
      f.box(B.plinth, cu - 0.21, -hd, hPl, cu + 0.21, -hd + 0.42, hPl + 0.46, cPlinth);
      f.box(B.stucco, cu - 0.15, -hd + 0.04, hPl + 0.46, cu + 0.15, -hd + 0.38, hPl + hG - 0.16, wallCol);
      if (isComo && bi < nBays) {
        const cuNext = verU0 + 0.22 + ((bi + 1) / nBays) * (verSpan - 0.44);
        f.arch(B.limestone, cu + 0.14, cuNext - 0.14, -hd + 0.04, -hd + 0.38, hPl + hG - 1.15, hPl + hG - 0.28, hPl + hG - 0.14, 8, cLime);
      }
      if (bi === 0 || bi === nBays) addSconce(f, cu, -hd + 0.04, hPl + 1.85, -1);
    }
    // Signature hanging teak-and-brass jhoola swing centered cleanly inside the first open verandah bay (live-themed!)
    const jU = verU0 + 0.22 + 0.5 * ((verSpan - 0.44) / nBays);
    const jV = -hd + verD * 0.54;
    f.box(B.teak, jU - 0.62, jV - 0.26, hPl + 0.46, jU + 0.62, jV + 0.26, hPl + 0.54, cTeak);
    emitThemed('fabric', 'soft', idx, () => f.box(B.fabric, jU - 0.56, jV - 0.22, hPl + 0.54, jU + 0.56, jV + 0.22, hPl + 0.66, themeCol(idx, 'soft')));
    emitThemed('fabric', 'accent', idx, () => f.box(B.fabric, jU - 0.54, jV + 0.12, hPl + 0.66, jU + 0.54, jV + 0.24, hPl + 0.96, themeCol(idx, 'accent')));
    f.cyl(B.brass, jU - 0.54, jV, hPl + 0.54, hPl + hG - 0.24, 0.015, 0.015, 5, cBrass);
    f.cyl(B.brass, jU + 0.54, jV, hPl + 0.54, hPl + hG - 0.24, 0.015, 0.015, 5, cBrass);

    // Wide Jaisalmer Gold honey-coloured rectangular entrance steps + teak/brass handrails + terracotta hex spur + grand teak door
    const cHexTerracotta = rgb('#b46555');
    const stU = verU0 + 0.22 + (nBays > 1 ? 1.5 : 0.5) * ((verSpan - 0.44) / nBays);
    addJaisalmerSteps(f, stU - 1.20, stU + 1.20, -hd + 0.02, 3, 0.0, hPl + 0.02, { stepDepth: 0.34, outSign: -1, axis: 'v', seed: idx * 7 + 2 });
    for (const side of [-1, 1]) {
      addRoyalBalustrade(f, stU + side * 1.14, -hd - 0.94, 0.12, stU + side * 1.14, -hd - 0.06, hPl + 0.02, 2, { railH: 0.84 });
    }
    f.box(B.paver, stU - 1.20, -hd - 4.0, -0.02, stU + 1.20, -hd - 0.98, 0.04, cHexTerracotta, 1.0);
    f.box(B.bronze, stU - 0.96, bodyV0 - 0.12, hPl, stU + 0.96, bodyV0 + 0.04, hPl + 2.58, cBronze);
    f.box(B.teak, stU - 0.86, bodyV0 - 0.09, hPl + 0.02, stU + 0.86, bodyV0 + 0.02, hPl + 2.48, cTeak, 1.2);
    f.cyl(B.brass, stU - 0.12, bodyV0 - 0.12, hPl + 0.95, hPl + 1.48, 0.02, 0.02, 5, cBrass);
    f.cyl(B.brass, stU + 0.12, bodyV0 - 0.12, hPl + 0.95, hPl + 1.48, 0.02, 0.02, 5, cBrass);

    // Projecting right front living-room wing (Villa Aurelia signature triple French-casement OR modern wraparound corner glass bay!)
    if (arch === 'classic_bp2' || isBackEstate) {
      f.box(B.stucco, -hw * 0.04, -hd, hPl, hw, bodyV0 + 0.2, hPl + hG, wallCol, 2.4, 0.88);
      // Warm architectural teak batten accent panel + slim bronze rainwater downspout on corner
      addTimberCladdingRibs(f, -hw * 0.02, hw * 0.16, -hd, hPl + 0.12, hPl + hG - 0.18, -1, { vertical: true, step: 0.24, ribCol: cTeak });
      f.cyl(B.bronze, hw + 0.08, -hd + 0.12, 0.02, hPl + hG + 0.12, 0.036, 0.036, 6, cBronze);
      // Modern floor-to-ceiling wraparound corner glass bay on outer right living corner + tall casement window!
      addModernCornerWindow(f, hw, -hd, hPl + 0.10, Math.min(3.2, hw * 0.44), Math.min(2.4, verD * 0.88), 2.72, 1, -1, true);
      addBP2Window(f, hw * 0.34, -hd, hPl + 0.64, 1.54, 2.24, -1, { lit: true });
      addSconce(f, hw * 0.08, -hd, hPl + 1.92, -1);
      addSconce(f, hw * 0.58, -hd, hPl + 1.92, -1);
    } else {
      const winCount = w > 15 ? 3 : 2;
      for (let wi = 0; wi < winCount; wi++) {
        const wu = -hw * 0.64 + (wi / Math.max(1, winCount - 1)) * (w * 0.64);
        if (Math.abs(wu - stU) < 1.75) continue;
        addBP2Window(f, wu, bodyV0, hPl + 0.70, 1.48, 2.18, -1, {
          lit: (idx + wi) % 2 === 0,
          shutterCobalt: Boolean(v.cobalt && wi === 0),
          flowerBox: Boolean(isSant),
        });
      }
    }

    // ---- Rear (+v) Double-Fronted Garden Verandah, Stepped Living Bay & Villa Aurelia Pergola! ----
    if (!isSingle && !isLWing) {
      const rvU0 = rearWingSide < 0 ? hw * 0.04 : -hw;
      const rvU1 = rearWingSide < 0 ? hw : -hw * 0.04;
      const rwU0 = rearWingSide < 0 ? -hw : -hw * 0.04;
      const rwU1 = rearWingSide < 0 ? hw * 0.04 : hw;
      const rvSpan = rvU1 - rvU0;
      // Rear verandah limestone floor, warm teak soffit & overhanging crisp cornice slab
      f.box(B.limestone, rvU0, bodyV1 - 0.1, hPl - 0.02, rvU1, hd, hPl + 0.04, cLime, 1.4);
      f.box(B.teak, rvU0 + 0.1, bodyV1, hPl + hG - 0.24, rvU1 - 0.1, hd - 0.1, hPl + hG - 0.16, cTeakSoffit, 1.2);
      f.box(B.stucco, rvU0 - 0.16, bodyV1 - 0.12, hPl + hG - 0.16, rvU1 + 0.16, hd + 0.22, hPl + hG + 0.14, wallCol, 2.4);
      f.box(B.limestone, rvU0 - 0.22, bodyV1 - 0.12, hPl + hG + 0.14, rvU1 + 0.22, hd + 0.28, hPl + hG + 0.24, cLime, 1.8);
      // Slender white square veranda columns + Como arches if applicable + warm sconces
      const rBays = rvSpan > 7.5 ? 3 : 2;
      for (let bi = 0; bi <= rBays; bi++) {
        const cu = rvU0 + 0.22 + (bi / rBays) * (rvSpan - 0.44);
        f.box(B.plinth, cu - 0.20, hd - 0.40, hPl, cu + 0.20, hd, hPl + 0.46, cPlinth);
        f.box(B.stucco, cu - 0.15, hd - 0.36, hPl + 0.46, cu + 0.15, hd - 0.04, hPl + hG - 0.16, wallCol);
        if (isComo && bi < rBays) {
          const cuNext = rvU0 + 0.22 + ((bi + 1) / rBays) * (rvSpan - 0.44);
          f.arch(B.limestone, cu + 0.14, cuNext - 0.14, hd - 0.36, hd - 0.04, hPl + hG - 1.12, hPl + hG - 0.28, hPl + hG - 0.14, 8, cLime);
        }
        if (bi === 0 || bi === rBays) addSconce(f, cu, hd - 0.04, hPl + 1.85, 1);
      }
      // Wide glass French patio door opening onto rear garden veranda + Jaisalmer Gold steps + handrails!
      const rDoorU = (rvU0 + rvU1) * 0.5;
      addBP2PatioDoor(f, rDoorU, bodyV1, hPl + 0.02, Math.min(2.6, rvSpan * 0.48), 2.48, 1, true);
      addJaisalmerSteps(f, rDoorU - 1.20, rDoorU + 1.20, hd - 0.02, 3, 0.0, hPl + 0.02, { stepDepth: 0.34, outSign: 1, axis: 'v', seed: idx * 9 + 4 });
      for (const side of [-1, 1]) {
        addRoyalBalustrade(f, rDoorU + side * 1.14, hd + 0.06, hPl + 0.02, rDoorU + side * 1.14, hd + 0.94, 0.12, 2, { railH: 0.84 });
      }
      if (isBackEstate) {
        // Signature Villa Aurelia dark-bronze & teak-rafter Garden Pergola on the rear garden elevation facing Hokkaido Flower Hill!
        f.box(B.paver, rDoorU - 2.35, hd + 0.94, -0.02, rDoorU + 2.35, hd + 4.35, 0.04, cHexTerracotta, 1.0);
        addGardenPergola(f, rDoorU - 2.15, rDoorU + 2.15, hd + 0.90, hd + 3.85, zGround, wallCol);
        // White stone bollard lanterns cleanly inside estate lawn + outdoor lawn tea-patio vignette
        for (const bu of [rDoorU - 2.45, rDoorU + 2.45]) {
          f.box(B.limestone, bu - 0.13, hd + 4.10, 0, bu + 0.13, hd + 4.36, 0.68, cLime);
          f.cyl(B.lampGlow, bu, hd + 4.23, 0.68, 0.85, 0.085, 0.085, 7, cLamp);
          f.box(B.bronze, bu - 0.15, hd + 4.08, 0.85, bu + 0.15, hd + 4.38, 0.90, cBronze);
        }
        const patioU = (rwU0 + rwU1) * 0.5;
        addLawnPatioSet(f, patioU, hd + 2.9);
      }
      // Paired/triple tall Villa Aurelia French-casement windows on the projecting rear wing!
      const rwSpan = rwU1 - rwU0;
      const nRearWin = rwSpan > 8.0 ? 3 : 2;
      for (let wi = 0; wi < nRearWin; wi++) {
        const wu = rwU0 + 1.0 + (wi + 0.5) * ((rwSpan - 2.0) / nRearWin);
        addBP2Window(f, wu, hd, hPl + 0.66, 1.46, 2.20, 1, { lit: (idx + wi) % 2 === 0 });
      }
      addSconce(f, rwU0 + 0.55, hd, hPl + 1.92, 1);
      addSconce(f, rwU1 - 0.55, hd, hPl + 1.92, 1);
    } else {
      for (const wu of [-hw * 0.54, 0, hw * 0.54]) {
        addBP2Window(f, wu, hd, hPl + 0.72, 1.48, 2.12, 1, { lit: (idx + Math.round(wu + 5)) % 2 === 0 });
      }
    }

    // Side windows & crisp horizontal limestone belt trim on east/west facades
    for (const side of [-1, 1]) {
      for (const wv of [-hd * 0.16, hd * 0.42]) {
        if (isLWing && side > 0 && wv < 0) continue;
        if (!isSingle && !isLWing && wv > bodyV1 - 0.8 && (side * rearWingSide) < 0) continue;
        addBP2Window(f, wv, side * hw, hPl + 0.72, 1.40, 2.08, side, {
          lit: (idx + (side > 0 ? 1 : 0)) % 2 === 0, axis: 'u',
        });
      }
    }

    // ---- Ground Roof / First-Floor Wrap-Around Terrace & Stepped Upper Architecture ----
    const zF1 = hPl + hG;
    if (isSingle) {
      // Sculpted Villa Aurelia × Alpine Pavilion roof: deep warm-teak eaves, pitched Welsh-slate gable/hip crown,
      // glowing clerestory transom & cozy side fireplace chimney (never a flat plain cube!)
      f.box(B.teak, -hw - 0.95, -hd - 0.95, zF1 - 0.08, hw + 0.95, hd + 0.95, zF1 + 0.08, cTeakSoffit, 1.4);
      f.box(B.limestone, -hw - 1.02, -hd - 1.02, zF1 + 0.08, hw + 1.02, hd + 1.02, zF1 + 0.26, cLime, 1.8);
      // Graceful low-pitched slate pavilion roof + glowing attic clerestory dormer ridge
      f.gableRoof(B.roofSlate, -hw - 1.08, hw + 1.08, -hd - 1.02, hd + 1.02, zF1 + 0.22, zF1 + 2.55, cSlate, 1.6);
      f.gableWall(B.stucco, -hw, -hd, hd, zF1 + 0.24, zF1 + 2.48, false, wallCol);
      f.gableWall(B.stucco, hw, -hd, hd, zF1 + 0.24, zF1 + 2.48, true, wallCol);
      f.box(B.stucco, -hw * 0.34, -hd * 0.62, zF1 + 0.72, hw * 0.34, hd * 0.18, zF1 + 2.28, accentCol, 2.2);
      f.gableRoof(B.roofSlate, -hw * 0.42, hw * 0.42, -hd * 0.78, hd * 0.26, zF1 + 2.18, zF1 + 2.86, cSlate, 1.4);
      addBP2Window(f, 0, -hd * 0.62, zF1 + 0.96, 1.85, 1.06, -1, { lit: true });
      // Stone garden fireplace chimney
      f.box(B.dryStone, hw * 0.46, hd * 0.12, zF1 + 0.8, hw * 0.46 + 0.78, hd * 0.12 + 0.78, zF1 + 3.45, cDry);
      f.box(B.limestone, hw * 0.41, hd * 0.07, zF1 + 3.40, hw * 0.46 + 0.84, hd * 0.12 + 0.84, zF1 + 3.55, cLime);
    } else {
      // Crisp Villa Aurelia first-floor wrap-around terrace slab, overhanging stringcourse & ivory parapet on ALL 4 sides!
      const pH = 0.96;
      f.box(B.limestone, -hw - 0.14, -hd - 0.14, zF1 - 0.06, hw + 0.14, hd + 0.14, zF1 + 0.08, cLime, 1.6);
      f.box(B.stucco, -hw, -hd, zF1 + 0.04, hw, -hd + 0.22, zF1 + pH, wallCol, 2.4);
      f.box(B.stucco, -hw, hd - 0.22, zF1 + 0.04, hw, hd, zF1 + pH, wallCol, 2.4);
      f.box(B.stucco, -hw, -hd, zF1 + 0.04, -hw + 0.22, hd, zF1 + pH, wallCol, 2.4);
      f.box(B.stucco, hw - 0.22, -hd, zF1 + 0.04, hw, hd, zF1 + pH, wallCol, 2.4);
      f.box(B.limestone, -hw - 0.06, -hd - 0.06, zF1 + pH, hw + 0.06, -hd + 0.28, zF1 + pH + 0.10, cLime);
      f.box(B.limestone, -hw - 0.06, hd - 0.28, zF1 + pH, hw + 0.06, hd + 0.06, zF1 + pH + 0.10, cLime);
      f.box(B.limestone, -hw - 0.06, -hd - 0.06, zF1 + pH, -hw + 0.28, hd + 0.06, zF1 + pH + 0.10, cLime);
      f.box(B.limestone, hw - 0.28, -hd - 0.06, zF1 + pH, hw + 0.06, hd + 0.06, zF1 + pH + 0.10, cLime);

      // Stepped Villa Aurelia asymmetric G+1 upper massing (set back on BOTH front AND half of rear so EVERY side
      // reads like an architect-designed luxury bungalow with sunlit upper terraces, louvers & louvered pergolas!)
      const uV0 = -hd + (isSant ? 4.4 : 4.0);
      const uRearStep = hd - (isBackEstate ? 3.5 : 2.8);
      const uWingSide = rearWingSide; // wing extending back on one side, open mountain/blossom balcony on the other!
      const mainU0 = uWingSide < 0 ? -hw + 0.15 : -hw * 0.08;
      const mainU1 = uWingSide < 0 ? hw * 0.08 : hw - 0.15;
      const setU0 = uWingSide < 0 ? hw * 0.04 : -hw + 0.15;
      const setU1 = uWingSide < 0 ? hw - 0.15 : -hw * 0.04;

      // Deeper upper master suite wing + recessed upper garden-balcony wing
      f.box(B.stucco, mainU0, uV0, zF1, mainU1, hd - 0.65, zF1 + hU, wallCol, 2.4, 0.90);
      f.box(B.stucco, setU0, uV0 + 0.35, zF1, setU1, uRearStep, zF1 + hU, accentCol, 2.4, 0.90);

      // Crisp projecting horizontal BP2 limestone roof cornice, soffit & parapet around BOTH stepped upper blocks!
      const zR = zF1 + hU;
      for (const [bx0, bx1, by0, by1] of [
        [mainU0, mainU1, uV0, hd - 0.65],
        [setU0, setU1, uV0 + 0.35, uRearStep],
      ]) {
        f.box(B.teak, bx0 - 0.24, by0 - 0.24, zR - 0.10, bx1 + 0.24, by1 + 0.24, zR - 0.02, cTeakSoffit, 1.4);
        f.box(B.limestone, bx0 - 0.28, by0 - 0.28, zR - 0.02, bx1 + 0.28, by1 + 0.28, zR + 0.12, cLime, 1.8);
        f.box(B.stucco, bx0, by0, zR + 0.12, bx1, by1, zR + 0.78, wallCol, 2.4);
        f.box(B.limestone, bx0 - 0.08, by0 - 0.08, zR + 0.78, bx1 + 0.08, by1 + 0.08, zR + 0.90, cLime, 1.8);
      }

      // Sculpted low-profile Villa Aurelia stair-headhouse clerestory (replaces the old boxy grey cube!)
      if (arch === 'classic_bp2' || isBackEstate) {
        const hhU0 = mainU0 + (mainU1 - mainU0) * 0.22;
        const hhU1 = mainU1 - (mainU1 - mainU0) * 0.22;
        f.box(B.stucco, hhU0, 0.2, zR + 0.78, hhU1, 3.2, zR + 2.25, accentCol, 2.4);
        // Warm glowing clerestory transom windows on BOTH front & back of the roof pavilion
        f.box(B.winWarm, hhU0 + 0.45, 0.16, zR + 1.45, hhU1 - 0.45, 0.24, zR + 1.98, cWinGlow);
        f.box(B.winWarm, hhU0 + 0.45, 3.16, zR + 1.45, hhU1 - 0.45, 3.24, zR + 1.98, cWinGlow);
        f.box(B.teak, hhU0 - 0.32, -0.12, zR + 2.18, hhU1 + 0.32, 3.52, zR + 2.26, cTeakSoffit);
        f.box(B.limestone, hhU0 - 0.36, -0.16, zR + 2.26, hhU1 + 0.36, 3.56, zR + 2.40, cLime);
      }

      if (isSant && v.cobalt) {
        f.box(B.cobalt, hw * 0.15, -hd - 0.08, zF1 + pH + 0.02, hw - 0.4, -hd + 0.04, zF1 + pH + 0.22, cCobalt);
      }

      // Sleek cantilevered dark-bronze & warm-teak louvered terrace pavilion on the FRONT upper terrace
      const pavSide = idx % 2 === 0 ? -1 : 1;
      const pU0 = pavSide < 0 ? -hw + 0.5 : 0.45;
      const pU1 = pavSide < 0 ? -0.45 : hw - 0.5;
      addLouveredPavilion(f, pU0, pU1, -hd + 0.5, uV0 - 0.25, zF1, 2.62, isSant);
      // Warm vertical teak louver privacy screen flanking the front upper terrace!
      addTeakLouvers(f, pavSide < 0 ? pU1 + 0.2 : pU0 - 1.35, pavSide < 0 ? pU1 + 1.35 : pU0 - 0.2, uV0 - 0.12, zF1 + 0.08, zF1 + 2.62);

      // Sleek cantilevered louvered terrace pavilion on the REAR (+hd) mountain/blossom balcony too!!
      addLouveredPavilion(f, setU0 + 0.35, setU1 - 0.35, uRearStep + 0.2, hd - 0.45, zF1, 2.58, isSant);
      addTeakLouvers(f, uWingSide < 0 ? mainU1 + 0.15 : mainU0 - 1.25, uWingSide < 0 ? mainU1 + 1.25 : mainU0 - 0.15, uRearStep + 0.12, zF1 + 0.08, zF1 + 2.58);

      // Refined dark-bronze & teak balcony planter troughs with feathered botanical flower sprays (zero sphere balls!)
      const addTerracePlanter = (pu0, pu1, vEdge, zTop) => {
        const len = pu1 - pu0;
        if (len < 1.8) return;
        for (const frac of [0.28, 0.72]) {
          const cu = pu0 + len * frac;
          f.box(B.teak, cu - 0.58, vEdge - 0.14, zTop + 0.02, cu + 0.58, vEdge + 0.14, zTop + 0.24, cTeak);
          f.box(B.bronze, cu - 0.60, vEdge - 0.15, zTop + 0.22, cu + 0.60, vEdge + 0.15, zTop + 0.26, cBronze);
          for (let k = -2; k <= 2; k++) {
            const p = f.pt(cu + k * 0.22, vEdge, zTop + 0.24);
            const bCol = isSant ? rgb('#d92478') : (k % 2 === 0 ? rgb('#e35898') : rgb('#ece4d6'));
            addCrossedCard(B.bloom, p[0], p[1], p[2], 0.30, 0.28, (k + 4) * 0.85, bCol, 0.20, false);
          }
        }
      };
      addTerracePlanter(pU0 + 0.3, pU1 - 0.3, -hd + 0.16, zF1 + pH + 0.08);
      addTerracePlanter(setU0 + 0.4, setU1 - 0.4, hd - 0.16, zF1 + pH + 0.08);

      // Upper floor front windows + balcony French doors
      addBP2PatioDoor(f, (pU0 + pU1) * 0.5, uV0, zF1 + 0.04, 2.25, 2.38, -1, idx % 2 === 0);
      const oppFrontU = pavSide < 0 ? hw * 0.48 : -hw * 0.48;
      addBP2Window(f, oppFrontU - 1.15, uV0, zF1 + 0.68, 1.42, 2.08, -1, { lit: true, shutterCobalt: Boolean(isSant && v.cobalt) });
      addBP2Window(f, oppFrontU + 1.15, uV0, zF1 + 0.68, 1.42, 2.08, -1, { lit: idx % 3 === 0 });

      // Upper floor REAR (+hd) balcony French door + grouped mountain-view French-casement windows!
      addBP2PatioDoor(f, (setU0 + setU1) * 0.5, uRearStep, zF1 + 0.04, Math.min(2.4, (setU1 - setU0) * 0.46), 2.38, 1, true);
      const mSpan = mainU1 - mainU0;
      const nUpRear = mSpan > 7.5 ? 2 : 1;
      for (let wi = 0; wi < nUpRear; wi++) {
        const wu = mainU0 + 1.0 + (wi + 0.5) * ((mSpan - 2.0) / nUpRear);
        addBP2Window(f, wu, hd - 0.65, zF1 + 0.68, 1.46, 2.12, 1, { lit: (idx + wi) % 2 === 0 });
      }
      // Side upper windows for complete 360-degree architectural finish
      for (const side of [-1, 1]) {
        const isMainSide = (side < 0 && uWingSide < 0) || (side > 0 && uWingSide > 0);
        const wv = isMainSide ? (uV0 + hd - 0.65) * 0.5 : (uV0 + 0.35 + uRearStep) * 0.5;
        addBP2Window(f, wv, side * (hw - 0.15), zF1 + 0.70, 1.38, 2.04, side, { lit: (idx + (side > 0 ? 1 : 0)) % 2 === 0, axis: 'u' });
      }
    }

    // ---- 3-Tier Natural Boundary Spectrum Around Each Villa! ----
    if (v.edge === 'open') {
      // ZERO outside walls, ZERO fences, ZERO closed gates!
      // Welcoming Villa Aurelia limestone bollard lanterns + flowering garden corners merging into village lawns!
      for (const [bu, bv] of [[-hw - 1.8, -hd - 2.6], [hw + 1.8, -hd - 2.6]]) {
        f.box(B.limestone, bu - 0.13, bv - 0.13, 0, bu + 0.13, bv + 0.13, 0.68, cLime);
        f.cyl(B.lampGlow, bu, bv, 0.68, 0.86, 0.09, 0.09, 7, cLamp);
        f.box(B.bronze, bu - 0.15, bv - 0.15, 0.86, bu + 0.15, bv + 0.15, 0.91, cBronze);
      }
      // Replace plastic sphere dome bushes with real feathered botanical garden shrubs!
      for (const side of [-1, 1]) {
        const bp = f.pt(side * (hw + 1.55), -hd - 1.55, 0);
        villaPlants.push({
          species: side < 0 ? 'variegated_bush' : 'shrub_flowering',
          x: bp[0], y: bp[1], z: zGround, scale: 0.72 + rnd() * 0.16,
        });
      }
    } else if (v.edge === 'hedge') {
      // ZERO solid masonry walls! Low clipped flowering hedge (0.54 m) with wide gateless front & side openings!
      const hx = hw + 2.4, hy0 = -hd - 3.2;
      const hUvStart = B.hedge.pos.length / 3;
      f.box(B.hedge, -hx, hy0, 0, stU - 1.9, hy0 + 0.48, 0.54, cHedge, 1.2);
      f.box(B.hedge, stU + 1.9, hy0, 0, hx, hy0 + 0.48, 0.54, cHedge, 1.2);
      f.box(B.hedge, -hx, hy0, 0, -hx + 0.48, -1.0, 0.54, cHedge, 1.2);
      f.box(B.hedge, hx - 0.48, hy0, 0, hx, -1.0, 0.54, cHedge, 1.2);
      const hUvEnd = B.hedge.pos.length / 3;
      for (let vi = hUvStart; vi < hUvEnd; vi++) {
        const wy = B.hedge.pos[vi * 3 + 1];
        B.hedge.uv[vi * 2 + 1] = Math.max(0, Math.min(1, (wy - zGround) / 0.54));
      }
      for (const bu of [stU - 2.1, stU + 2.1]) {
        f.box(B.limestone, bu - 0.16, hy0 - 0.04, 0, bu + 0.16, hy0 + 0.42, 0.88, cLime);
        f.cyl(B.lampGlow, bu, hy0 + 0.19, 0.88, 1.06, 0.10, 0.10, 7, cLamp);
      }
      if (v.cobalt) {
        f.box(B.cobalt, stU - 1.85, hy0 + 0.12, 0.05, stU - 1.15, hy0 + 0.22, 0.88, cCobalt);
      }
    } else {
      // 'terrace' (back hillside estates): refined dry-stone retaining curb + Jaisalmer Gold honey-stone steps!
      const tx = hw + 2.8, ty0 = -hd - 3.4;
      f.box(B.dryStone, -tx, ty0, -0.95, stU - 1.8, ty0 + 0.45, 0.52, cDry, 1.6, 0.78);
      f.box(B.dryStone, stU + 1.8, ty0, -0.95, tx, ty0 + 0.45, 0.52, cDry, 1.6, 0.78);
      f.box(B.jaisalmer, -tx - 0.05, ty0 - 0.05, 0.52, stU - 1.75, ty0 + 0.50, 0.62, cJaisHoney[1]);
      f.box(B.jaisalmer, stU + 1.75, ty0 - 0.05, 0.52, tx + 0.05, ty0 + 0.50, 0.62, cJaisHoney[2]);
      addJaisalmerSteps(f, stU - 1.75, stU + 1.75, ty0 + 0.45, 4, -0.68, 0.12, { stepDepth: 0.36, outSign: -1, axis: 'v', seed: idx * 11 + 5 });
    }

    // ---- Lush Colorful Blossom & Villa Aurelia Garden Framing Around Each Curated Bungalow! ----
    // Vibrant seasonal flower borders wrapping front & side lawns of every estate!
    addGardenFlowerBorder(f, -hw - 1.4, stU - 1.8, -hd - 1.75, v.bloomTheme || 'sakura_dahlia');
    addGardenFlowerBorder(f, stU + 1.8, hw + 1.4, -hd - 1.75, v.bloomTheme || 'sakura_dahlia');
    if (isBackEstate) {
      // Every back-row estate gets a curated colorful sakura blossom + flowering garden ensemble (no tall wall clutter!)
      const pSakL = f.pt(-hw - 3.6, hd + 1.6, 0);
      const pSakR = f.pt(hw + 3.8, -hd + 1.8, 0);
      const pBirch = f.pt(hw + 3.0, hd + 1.2, 0);
      const pShr1 = f.pt(-hw - 2.2, 0.4, 0);
      const pShr2 = f.pt(hw + 2.2, 0.8, 0);
      villaPlants.push({ species: 'sakura_blossom', x: pSakL[0], y: pSakL[1], z: zGround, scale: 0.94 + rnd() * 0.16 });
      villaPlants.push({ species: 'sakura_blossom', x: pSakR[0], y: pSakR[1], z: zGround, scale: 0.86 + rnd() * 0.14 });
      villaPlants.push({ species: 'silver_birch', x: pBirch[0], y: pBirch[1], z: zGround, scale: 0.84 + rnd() * 0.14 });
      villaPlants.push({ species: 'variegated_bush', x: pShr1[0], y: pShr1[1], z: zGround, scale: 0.88 + rnd() * 0.14 });
      villaPlants.push({ species: 'shrub_flowering', x: pShr2[0], y: pShr2[1], z: zGround, scale: 0.86 + rnd() * 0.14 });
    } else {
      const pL = f.pt(-hw - 2.6, -hd + 1.4, 0);
      const pR = f.pt(hw + 2.8, hd - 1.2, 0);
      villaPlants.push({
        species: idx % 2 === 0 ? 'silver_birch' : 'japanese_maple',
        x: pL[0], y: pL[1], z: zGround, scale: 0.78 + rnd() * 0.14,
      });
      villaPlants.push({
        species: isSant ? 'bougainvillea_cascade' : 'sakura_blossom',
        x: pR[0], y: pR[1], z: zGround, scale: 0.76 + rnd() * 0.14,
      });
    }
  });

  // ---- 2. Six Iconic Civic & Romantic Landmarks ----
  for (const lm of spec.landmarks) {
    const [lx, ly] = lm.pos;
    const f = new Frame2D(lx, ly, lm.z ?? sampler.landHeight(lx, ly), lm.yaw || 0);

    if (lm.kind === 'conservatory') {
      // Punta Bellagio Grand Glass-and-Limestone Lakeside Conservatory (Lake Como × Kew Botanical Pavilion!)
      // Replaces the old plain white box + off-center cone with an architectural glass-colonnade conservatory & ribbed dome!
      const cIv = rgb('#f0ece3');
      const cCr = rgb('#e7e0d2');
      // Wide stepped honed-limestone lakeside promenade podium + corner lantern piers & open stone balustrade!
      f.box(B.plinth, -9.2, -11.6, -0.85, 9.2, 11.6, 0.56, cPlinth, 2.0, 0.80);
      f.box(B.limestone, -9.4, -11.8, 0.52, 9.4, 11.8, 0.74, cLime, 1.8);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          f.box(B.limestone, sx * 8.95 - 0.32, sy * 11.35 - 0.32, 0.74, sx * 8.95 + 0.32, sy * 11.35 + 0.32, 1.72, cLime);
          f.cyl(B.lampGlow, sx * 8.95, sy * 11.35, 1.74, 2.04, 0.14, 0.16, 8, cLamp);
          f.cyl(B.bronze, sx * 8.95, sy * 11.35, 2.04, 2.18, 0.20, 0.04, 8, cBronze);
        }
      }
      // Ground-floor arched classical colonnade & floor-to-ceiling bronze-mullioned conservatory glazing!
      f.box(B.stucco, -7.2, -9.2, 0.74, 7.2, 9.2, 5.25, cIv, 2.4, 0.90);
      // Warm teak soffit + bold projecting classical limestone entablature & upper balcony deck
      f.box(B.teak, -8.35, -10.35, 5.10, 8.35, 10.35, 5.24, cTeakSoffit, 1.4);
      f.box(B.limestone, -8.55, -10.55, 5.24, 8.55, 10.55, 5.64, cLime, 1.8);
      // Slender perimeter classical colonnade piers + graceful sculpted stone arches along ALL 4 lakeside sides!
      const fSide = new Frame2D(lx, ly, lm.z ?? sampler.landHeight(lx, ly), (lm.yaw || 0) + Math.PI * 0.5);
      for (const side of [-1, 1]) {
        const pyV = side * 8.05;
        for (let i = 0; i <= 4; i++) {
          const v = -9.6 + i * 4.8;
          f.box(B.limestone, pyV - 0.26, v - 0.26, 0.74, pyV + 0.26, v + 0.26, 5.24, cLime);
          if (i < 4) {
            // In fSide (+90 deg yaw): local U = original V, local V = -original U!
            fSide.arch(B.limestone, v + 0.24, v + 4.56, -pyV - 0.24, -pyV + 0.24, 3.65, 4.88, 5.24, 8, cLime);
          }
        }
      }
      for (const vs of [-1, 1]) {
        const pv = vs * 10.05;
        for (let i = 0; i <= 3; i++) {
          const u = -7.8 + i * 5.2;
          f.box(B.limestone, u - 0.26, pv - 0.26, 0.74, u + 0.26, pv + 0.26, 5.24, cLime);
          if (i < 3) {
            f.arch(B.limestone, u + 0.24, u + 4.96, pv - 0.24, pv + 0.24, 3.65, 4.88, 5.24, 8, cLime);
          }
        }
      }
      // Upper balcony bronze balustrade with warm brass top rail
      for (const vs of [-1, 1]) {
        f.box(B.bronze, -8.4, vs * 10.35 - 0.05, 6.46, 8.4, vs * 10.35 + 0.05, 6.54, cBronze);
        for (let u = -8.0; u <= 8.0; u += 0.62) {
          f.box(B.bronze, u - 0.025, vs * 10.35 - 0.025, 5.64, u + 0.025, vs * 10.35 + 0.025, 6.48, cBronze);
        }
      }
      for (const us of [-1, 1]) {
        f.box(B.bronze, us * 8.35 - 0.05, -10.4, 6.46, us * 8.35 + 0.05, 10.4, 6.54, cBronze);
        for (let v = -10.0; v <= 10.0; v += 0.65) {
          f.box(B.bronze, us * 8.35 - 0.025, v - 0.025, 5.64, us * 8.35 + 0.025, v + 0.025, 6.48, cBronze);
        }
      }
      // Upper glazed botanical atrium pavilion (stepped back gracefully with full wrap-around conservatory glass!)
      f.box(B.stucco, -5.6, -7.2, 5.64, 5.6, 7.2, 8.95, cCr, 2.2);
      f.box(B.teak, -6.15, -7.75, 8.85, 6.15, 7.75, 8.98, cTeakSoffit);
      f.box(B.limestone, -6.35, -7.95, 8.98, 6.35, 7.95, 9.36, cLime);
      // Sculpted stepped Welsh-slate hipped conservatory roof + centered octagonal ribbed glass-and-slate dome cupola!
      f.cyl(B.roofSlate, 0, 0, 9.36, 11.45, 7.45, 4.35, 4, cSlate, 2.0);
      // Centered octagonal glazed lantern drum + curved Welsh-slate cupola dome + champagne-brass finial!
      f.cyl(B.limestone, 0, 0, 11.20, 11.55, 3.65, 3.65, 8, cLime);
      f.cyl(B.winWarm, 0, 0, 11.55, 13.05, 3.18, 3.18, 8, cWinGlow);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        f.cyl(B.bronze, Math.cos(a) * 3.30, Math.sin(a) * 3.30, 11.50, 13.15, 0.11, 0.11, 6, cBronze);
      }
      f.cyl(B.limestone, 0, 0, 13.05, 13.32, 3.55, 3.55, 8, cLime);
      f.cyl(B.roofSlate, 0, 0, 13.32, 15.10, 3.45, 1.85, 12, cSlate, 1.8);
      f.cyl(B.roofSlate, 0, 0, 15.10, 16.05, 1.85, 0.25, 12, cSlate, 1.6);
      f.cyl(B.brass, 0, 0, 16.05, 17.35, 0.08, 0.018, 6, cBrass);
      // Tall multi-pane bronze conservatory windows on ALL 4 facades (ground + upper gallery!)
      for (const side of [-1, 1]) {
        for (const wv of [-5.8, -1.9, 1.9, 5.8]) {
          addBP2Window(f, wv, side * 7.2, 1.15, 2.45, 3.65, side, { lit: true, axis: 'u' });
        }
        for (const wv of [-4.2, 0, 4.2]) {
          addBP2Window(f, wv, side * 5.6, 6.08, 2.25, 2.48, side, { lit: true, axis: 'u' });
        }
      }
      for (const vs of [-1, 1]) {
        for (const wu of [-4.4, 0, 4.4]) {
          addBP2Window(f, wu, vs * 9.2, 1.15, 2.55, 3.65, vs, { lit: true });
        }
        for (const wu of [-2.8, 2.8]) {
          addBP2Window(f, wu, vs * 7.2, 6.08, 2.15, 2.48, vs, { lit: true });
        }
      }
      // Twin cantilevered bronze-and-teak lakeside conservatory terrace pergolas flanking north & south terraces
      addLouveredPavilion(f, -5.2, 5.2, -10.1, -7.5, 5.64, 2.62, false);
      addLouveredPavilion(f, -5.2, 5.2, 7.5, 10.1, 5.64, 2.62, false);
      addRotBox(obstacleB, lx, ly, lm.z + 5, 18.6, 23.4, 10, lm.yaw || 0);
    } else if (lm.kind === 'belvedere') {
      // Isola dei Fiori Octagonal Louvered Ivory & Teak Lake Belvedere Pavilion
      f.cyl(B.limestone, 0, 0, -0.35, 0.42, 5.6, 5.5, 8, cLime, 1.8, true, 0.85);
      f.cyl(B.limestone, 0, 0, 0.42, 0.62, 5.1, 5.05, 8, rgb('#f4efe4'), 1.8);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const r = 4.45;
        const cx0 = Math.cos(a) * r, cy0 = Math.sin(a) * r;
        f.cyl(B.plinth, cx0, cy0, 0.62, 1.15, 0.24, 0.22, 8, cPlinth);
        f.cyl(B.stucco, cx0, cy0, 1.15, 4.15, 0.18, 0.16, 10, rgb('#f6f3ec'));
        f.cyl(B.brass, cx0, cy0, 4.15, 4.28, 0.22, 0.24, 10, cBrass);
      }
      f.cyl(B.bronze, 0, 0, 4.25, 4.58, 4.95, 5.05, 8, cBronze);
      f.cyl(B.teak, 0, 0, 4.58, 6.45, 5.15, 0.65, 8, cTeak, 1.6);
      f.cyl(B.brass, 0, 0, 6.45, 7.65, 0.36, 0.04, 8, cBrass);
      // Central warm hanging brass chandelier lantern!
      f.cyl(B.brass, 0, 0, 3.25, 4.6, 0.03, 0.03, 6, cBrass);
      const cp = f.pt(0, 0, 3.05);
      addSphere(B.lampGlow, cp[0], cp[1], cp[2], 0.34, 0.34, 0.40, 10, 6, cLamp);
      // Walkable floor cylinder approx
      addRotBox(walkB, lx, ly, lm.z + 0.56, 9.6, 9.6, 0.14, 0);
    } else if (lm.kind === 'campanile') {
      // Slim 13.5 m European Warm-Ivory & Limestone Campanile Bell Tower on South Shore Vista!
      f.box(B.plinth, -2.55, -2.55, -0.5, 2.55, 2.55, 1.15, cPlinth, 1.8, 0.8);
      f.box(B.stucco, -2.15, -2.15, 1.15, 2.15, 2.15, 9.2, rgb('#f4f0e6'), 2.2, 0.88);
      for (const zb of [3.8, 6.6, 9.15]) {
        f.box(B.limestone, -2.35, -2.35, zb, 2.35, 2.35, zb + 0.26, cLime);
      }
      // Subtle glowing clock medallion facing North across Lago Sereno toward Hero Villa!
      const clP = f.pt(0, -2.20, 7.9);
      addSphere(B.lampGlow, clP[0], clP[1], clP[2], 0.72, 0.10, 0.72, 12, 8, rgb('#fff3d4'));
      // Open 4-sided arched belfry chamber glowing warm amber from within!
      for (const u of [-1.8, 1.8]) for (const v of [-1.8, 1.8]) {
        f.box(B.limestone, u - 0.34, v - 0.34, 9.4, u + 0.34, v + 0.34, 12.1, cLime);
      }
      f.box(B.limestone, -2.42, -2.42, 12.1, 2.42, 2.42, 12.48, cLime);
      f.cyl(B.brass, 0, 0, 10.35, 11.45, 0.48, 0.22, 10, cBrass);
      const bp = f.pt(0, 0, 10.9);
      addSphere(B.lampGlow, bp[0], bp[1], bp[2], 0.42, 0.42, 0.52, 8, 6, cLamp);
      // Graceful pyramidal terracotta-clay bell tower spire + brass finial
      f.cyl(B.roofClay, 0, 0, 12.48, 15.8, 3.25, 0.06, 4, cClay, 1.5);
      f.cyl(B.brass, 0, 0, 15.8, 17.0, 0.06, 0.015, 6, cBrass);
      addRotBox(obstacleB, lx, ly, lm.z + 6, 4.8, 4.8, 12, lm.yaw || 0);
    } else if (lm.kind === 'loggia_cafe') {
      // Bellagio Piazza Arched Loggia Cafe & Bookshop + outdoor linen parasols & bistro sets!
      f.box(B.plinth, -7.2, -4.4, -0.3, 7.2, 4.4, 0.36, cPlinth);
      f.box(B.stucco, -6.8, -1.2, 0.36, 6.8, 4.2, 4.45, rgb('#f2eadb'), 2.2, 0.88);
      // 4 sculpted front stone arches facing Bellagio Fountain Piazza
      for (let i = 0; i <= 4; i++) {
        const cu = -6.6 + i * 3.3;
        f.box(B.limestone, cu - 0.26, -4.2, 0.36, cu + 0.26, -3.72, 4.45, cLime);
        if (i < 4) {
          f.arch(B.limestone, cu + 0.24, cu + 3.06, -4.2, -3.72, 2.85, 4.05, 4.45, 8, cLime);
          // Warm glowing artisan cafe shopfront arch windows inside loggia
          f.box(B.winWarm, cu + 0.65, -1.28, 0.92, cu + 2.65, -1.16, 3.25, cWinGlow);
          f.box(B.bronze, cu + 0.58, -1.32, 0.86, cu + 2.72, -1.18, 0.95, cBronze);
          f.box(B.bronze, cu + 0.58, -1.32, 3.22, cu + 2.72, -1.18, 3.34, cBronze);
          const lp = f.pt(cu + 1.65, -2.6, 3.72);
          addSphere(B.lampGlow, lp[0], lp[1], lp[2], 0.14, 0.14, 0.16, 6, 4, cLamp);
        }
      }
      f.box(B.teak, -6.72, -3.74, 4.28, 6.72, -1.14, 4.38, cTeakSoffit);
      f.box(B.limestone, -7.2, -4.5, 4.45, 7.2, 4.5, 4.92, cLime);
      // 3 Outdoor bistro café tables with cream/sage linen sun parasols spilling toward the fountain!
      for (const [tu, tv, sage] of [[-4.4, -6.6, false], [0.0, -7.2, true], [4.4, -6.5, false]]) {
        f.cyl(B.iron || B.bronze, tu, tv, 0, 0.74, 0.04, 0.04, 6, cBronze);
        f.cyl(B.limestone, tu, tv, 0.74, 0.79, 0.62, 0.62, 12, rgb('#f5f1e8'));
        f.cyl(B.teak, tu, tv, 0.79, 2.55, 0.032, 0.028, 6, cTeak);
        f.cyl(B.fabric, tu, tv, 2.15, 2.68, 1.55, 0.06, 10, sage ? cSageFab : cCreamFab);
        for (const chA of [0.4, 2.4, 4.4]) {
          const chu = tu + Math.cos(chA) * 0.82, chv = tv + Math.sin(chA) * 0.82;
          // >>> dream-stools: Dream Lake City dresses these as turned-leg timber stools (dream-city/cast.js); the
          // placeholder shrinks to a seat board and four slim legs that hide inside that stool (and stand for it far off)
          if (spec.dream) {
            f.cyl(B.teak, chu, chv, 0.405, 0.44, 0.175, 0.175, 10, cTeak);
            for (let k = 0; k < 4; k++) {
              const la = chA + Math.PI * (0.25 + k * 0.5);
              f.cyl(B.teak, chu + Math.cos(la) * 0.13, chv + Math.sin(la) * 0.13, 0, 0.41, 0.012, 0.012, 5, cTeak);
            }
            continue;
          }
          // <<< dream-stools
          f.cyl(B.teak, chu, chv, 0, 0.46, 0.22, 0.20, 8, cTeak);
        }
      }
      // Low manicured ornamental Italian boxwood terrace borders flanking Bellagio Loggia Café (wind-swayed B.hedge)
      const chUvStart = B.hedge.pos.length / 3;
      f.box(B.hedge, -7.25, -4.35, 0.36, -6.75, 4.15, 0.86, cHedge, 1.2);
      f.box(B.hedge, 6.75, -4.35, 0.36, 7.25, 4.15, 0.86, cHedge, 1.2);
      const chUvEnd = B.hedge.pos.length / 3;
      for (let vi = chUvStart; vi < chUvEnd; vi++) {
        const wy = B.hedge.pos[vi * 3 + 1];
        B.hedge.uv[vi * 2 + 1] = Math.max(0, Math.min(1, (wy - (lm.z + 0.36)) / 0.50));
      }
      addRotBox(obstacleB, lx, ly, lm.z + 2.4, 13.8, 5.4, 4.8, lm.yaw || 0);
    } else if (lm.kind === 'tea_gazebo') {
      // Quiet wooden tea-gazebo overhanging East Lily & Lotus Pond
      f.box(B.teak, -2.5, -2.5, -0.05, 2.5, 2.5, 0.28, cTeak, 1.2);
      for (const u of [-2.15, 2.15]) for (const v of [-2.15, 2.15]) {
        f.cyl(B.teak, u, v, 0.28, 2.85, 0.12, 0.11, 8, cTeak);
      }
      f.cyl(B.roofSlate, 0, 0, 2.78, 4.15, 3.85, 0.18, 4, rgb('#444b4f'), 1.5);
      const lp = f.pt(0, 0, 2.48);
      addSphere(B.lampGlow, lp[0], lp[1], lp[2], 0.20, 0.20, 0.24, 8, 5, cLamp);
      addRotBox(walkB, lx, ly, lm.z + 0.24, 4.8, 4.8, 0.12, lm.yaw || 0);
    } else if (lm.kind === 'pagoda') {
      // Kyoto-inspired harmonized 3-Tier Timber-and-Ivory Garden Pagoda framed by sakura near waterfall!
      f.box(B.dryStone, -3.4, -3.4, -0.6, 3.4, 3.4, 0.65, cDry, 1.6);
      const tiers = [
        { w: 2.55, z0: 0.65, h: 2.45, eave: 4.15 },
        { w: 2.02, z0: 3.15, h: 2.15, eave: 3.42 },
        { w: 1.52, z0: 5.35, h: 1.90, eave: 2.75 },
      ];
      for (const t of tiers) {
        f.box(B.stucco, -t.w, -t.w, t.z0, t.w, t.w, t.z0 + t.h, rgb('#f4f0e6'), 2.0);
        // Dark teak corner columns & warm glowing paper-shoji screens!
        for (const u of [-t.w, t.w]) for (const v of [-t.w, t.w]) {
          f.box(B.teak, u - 0.14, v - 0.14, t.z0, u + 0.14, v + 0.14, t.z0 + t.h, rgb('#613b21'));
        }
        const sw = t.w * 0.56;
        f.box(B.winWarm, -sw, -t.w - 0.04, t.z0 + 0.45, sw, -t.w + 0.04, t.z0 + t.h - 0.45, cWinGlow);
        f.box(B.winWarm, -sw, t.w - 0.04, t.z0 + 0.45, sw, t.w + 0.04, t.z0 + t.h - 0.45, cWinGlow);
        f.box(B.winWarm, -t.w - 0.04, -sw, t.z0 + 0.45, -t.w + 0.04, sw, t.z0 + t.h - 0.45, cWinGlow);
        f.box(B.winWarm, t.w - 0.04, -sw, t.z0 + 0.45, t.w + 0.04, sw, t.z0 + t.h - 0.45, cWinGlow);
        // Sculpted sweeping double-layer pagoda eave
        f.cyl(B.teak, 0, 0, t.z0 + t.h - 0.18, t.z0 + t.h + 0.12, t.eave * 1.15, t.eave * 1.05, 4, rgb('#6e4528'));
        f.cyl(B.roofSlate, 0, 0, t.z0 + t.h + 0.06, t.z0 + t.h + 0.88, t.eave * 1.32, t.w * 1.12, 4, rgb('#394148'), 1.4);
      }
      // Graceful sorin brass finial spire
      f.cyl(B.brass, 0, 0, 8.1, 10.6, 0.12, 0.025, 8, cBrass);
      for (let r = 0; r < 5; r++) {
        f.cyl(B.brass, 0, 0, 8.5 + r * 0.34, 8.58 + r * 0.34, 0.24 - r * 0.02, 0.24 - r * 0.02, 8, cBrass);
      }
      addRotBox(obstacleB, lx, ly, lm.z + 4, 5.4, 5.4, 8.0, lm.yaw || 0);
    }
  }

  // ---- 3. Build Textured PBR Materials & Batched Meshes (neutral pooled maps -> zero albedo squaring!) ----
  const mk = (kind, _base, _alt, rough, opts = {}) => {
    const tex = kind ? getNeutralTex(viewer, kind) : null;
    const m = opts.phys
      ? new THREE.MeshPhysicalMaterial({
          vertexColors: true, roughness: rough, metalness: opts.metal ?? 0,
          clearcoat: opts.cc ?? 0, envMapIntensity: opts.env ?? 1.2,
        })
      : new THREE.MeshStandardMaterial({
          vertexColors: true,
          map: tex?.map || null, normalMap: tex?.normalMap || null, roughnessMap: tex?.roughnessMap || null,
          normalScale: new THREE.Vector2(opts.ns ?? 0.65, opts.ns ?? 0.65),
          roughness: rough, metalness: opts.metal ?? 0, envMapIntensity: opts.env ?? 0.9,
        });
    materials.push(m);
    return m;
  };

  const winWarmMat = new THREE.MeshPhysicalMaterial({
    color: '#2c4252',
    emissive: new THREE.Color('#ffcb7a'),
    emissiveIntensity: 0.08,
    roughness: 0.06,
    metalness: 0.14,
    clearcoat: 0.92,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.9,
  });
  if (sharedUniforms) {
    if (spec.dream?.enabled) stampWindowRooms(B.winWarm);
    patchStaggeredWindows(winWarmMat, sharedUniforms, { rooms: Boolean(spec.dream?.enabled) });
    patchArchitecturalGlass(winWarmMat, sharedUniforms, { roomScale: 2.35, curtainAmt: 0.56, warmBoost: 0.45, rooms: Boolean(spec.dream?.enabled) });
  }
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff6de', emissive: new THREE.Color('#ffc974'), emissiveIntensity: 0.45, roughness: 0.22,
  });
  materials.push(winWarmMat, lampGlowMat);

  const glassDayMat = mk(null, null, null, 0.05, { phys: true, metal: 0.14, cc: 0.94, env: 2.0 });
  glassDayMat.color.set('#283e4e');
  const showcaseGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#9ec4d4',
    vertexColors: true,
    roughness: 0.05,
    metalness: 0.14,
    clearcoat: 0.95,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 2.0,
  });
  const railGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#d8ecef',
    vertexColors: true,
    roughness: 0.06,
    metalness: 0.06,
    clearcoat: 0.92,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.30,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 1.8,
  });
  const poolWaterMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.08,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.25,
  });
  materials.push(showcaseGlassMat, railGlassMat, poolWaterMat);
  const hedgeMat = mk(null, null, null, 0.90);
  const flowerCardTex = makeFlowerSprayCardTex();
  if (flowerCardTex) materials.push(flowerCardTex);
  const bloomMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: flowerCardTex || null,
    alphaTest: flowerCardTex ? 0.34 : 0.0,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });
  materials.push(bloomMat);
  if (sharedUniforms) {
    patchArchitecturalGlass(glassDayMat, sharedUniforms, { roomScale: 2.40, curtainAmt: 0.52, warmBoost: 0.18 });
    patchBotanicalCard(hedgeMat, sharedUniforms, { translucency: 0.18, swayAmp: 0.012 });
    patchBotanicalCard(bloomMat, sharedUniforms, { translucency: 0.42, swayAmp: 0.024 });
  }

  const matMap = {
    stucco:    mk('render',    '#f5f2ec', '#e9e4da', 0.88, { seed: 23, ns: 0.45 }),
    limestone: mk('stone',     '#eee8dc', '#d5cdbf', 0.68, { seed: 31, ns: 0.55 }),
    plinth:    mk('stone',     '#9c978f', '#7e7971', 0.76, { seed: 37, ns: 0.65 }),
    dryStone:  mk('stoneclad', '#9a9d97', '#6c706a', 0.86, { seed: 47, ns: 1.05 }),
    teak:      mk('wood',      '#9b6940', '#70492b', 0.58, { seed: 75, ns: 0.85 }),
    roofSlate: mk('tile',      '#586673', '#3e4a56', 0.54, { seed: 59, ns: 0.75 }),
    roofClay:  mk('tile',      '#a86b4e', '#864e36', 0.68, { seed: 63, ns: 0.85 }),
    bronze:    mk(null,        null, null, 0.36, { metal: 0.52 }),
    brass:     mk(null,        null, null, 0.24, { metal: 0.86 }),
    glassDay:  glassDayMat,
    winWarm:   winWarmMat,
    showcaseGlass: showcaseGlassMat,
    railGlass: railGlassMat,
    poolWater: poolWaterMat,
    cobalt:    mk(null,        null, null, 0.30, { phys: true, cc: 0.45 }),
    fabric:    mk('fabric',    '#f6f2e8', '#dfd7c8', 0.94, { seed: 79, ns: 0.4 }),
    hedge:     hedgeMat,
    bloom:     bloomMat,
    lampGlow:  lampGlowMat,
    paver:     mk('hexpaver',  '#9e584a', '#82463c', 0.78, { seed: 3 }),
    jaisalmer: mk('stone',     '#dc9f5a', '#9c6536', 0.62, { seed: 412, ns: 0.42 }),
  };
  for (const k of ['stucco', 'limestone', 'dryStone', 'teak', 'roofSlate', 'roofClay', 'hedge', 'paver', 'jaisalmer']) {
    matMap[k].userData ||= {};
    matMap[k].userData.vlcSnowRoof = true;
  }

  for (const [k, bk] of Object.entries(B)) {
    if (!bk.pos.length) continue;
    const g = buildBucketGeo(bk);
    geometries.push(g);
    const mesh = new THREE.Mesh(g, matMap[k]);
    mesh.castShadow = !['glassDay', 'winWarm', 'showcaseGlass', 'lampGlow', 'paver', 'railGlass', 'poolWater'].includes(k);
    mesh.receiveShadow = !['winWarm', 'showcaseGlass', 'lampGlow', 'railGlass'].includes(k);
    if (k === 'railGlass' || k === 'showcaseGlass') mesh.renderOrder = 2;
    mesh.name = `vlc-villas-${k}`;
    if (bucketThemeSpans[k]?.length) mesh.userData.themeSpans = bucketThemeSpans[k];
    group.add(mesh);
  }

  // Dedicated dynamic container for proximity-streamed walk-in showcase interiors (LRU-capped for <500 MB VRAM!)
  const interiorRoot = new THREE.Group();
  interiorRoot.name = 'vlc-villas-showcase-interiors';
  group.add(interiorRoot);
  // >>> dream-prewarm: Dream Lake City only — some materials are used by streamed interiors alone, so the boot shader
  // prewarm never saw them and they compiled the first time an interior appeared. One hidden, never-drawn triangle
  // per material, in the interiors' own vertex layout, lets the prewarm compile them at boot.
  if (spec.dream) {
    const proxyGeo = new THREE.BufferGeometry();
    proxyGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    proxyGeo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array([0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0]), 4, true));
    proxyGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    proxyGeo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(12).fill(255), 4, true));
    proxyGeo.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1));
    proxyGeo.computeBoundingSphere();
    const proxies = new THREE.Group();
    proxies.name = 'vlc-showcase-interior-prewarm';
    proxies.visible = false;
    const seenMats = new Set();
    for (const key of Object.keys(matMap)) {
      const mat = matMap[key];
      if (!mat || seenMats.has(mat)) continue;
      seenMats.add(mat);
      const mesh = new THREE.Mesh(proxyGeo, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = key !== 'showcaseGlass' && key !== 'railGlass' && key !== 'lampGlow';
      mesh.userData.keepResident = true;
      proxies.add(mesh);
    }
    interiorRoot.add(proxies);
  }
  // <<< dream-prewarm

  let disposed = false;
  let touchCounter = 0;
  const STREAM_MOUNT_DIST = 58.0;
  const STREAM_EVICT_DIST = 88.0;
  const MAX_RESIDENT_INTERIORS = 3;

  const ensurePlacementBVH = (pl, walker) => {
    if (disposed || pl.bvh || !pl.entry?.collider?.binZlibB64) return;
    const col = pl.entry.collider;
    const buf = decodeZlibB64(col.binZlibB64, `coll:${pl.slug}:${col.gzBytes || col.vcount}`);
    if (!buf) return;
    const vcount = col.vcount;
    const icount = col.icount;
    if (!vcount || !icount) return;

    const bnd = (pl.ownBoundary && pl.entry?.boundary?.collider?.binZlibB64) ? pl.entry.boundary : null;
    const bndCol = bnd ? bnd.collider : null;
    const bndBuf = bndCol ? decodeZlibB64(bndCol.binZlibB64, `bcoll:${pl.slug}:${bndCol.gzBytes || bndCol.vcount}`) : null;
    const bndIcount = (bndBuf && bndCol?.vcount && bndCol?.icount) ? bndCol.icount : 0;

    // Emit non-indexed world-space triangles (house + authentic compound boundary wall when ownBoundary=true!)
    const out = new Float32Array((icount + bndIcount) * 3);
    const { cx, cy, zGround, cosY, sinY } = pl;
    const inv65535 = 1 / 65535;
    const writeColl = (cBuf, cMeta, cMin, cSize, dstOffset) => {
      const [m0, m1, m2] = cMin;
      const [sz0, sz1, sz2] = cSize;
      const posQ = new Uint16Array(cBuf, 0, cMeta.vcount * 3);
      const idxArr = cMeta.idxType === 'u16'
        ? new Uint16Array(cBuf, cMeta.idxOff, cMeta.icount)
        : new Uint32Array(cBuf, cMeta.idxOff, cMeta.icount);
      for (let k = 0; k < cMeta.icount; k++) {
        const vi = idxArr[k] * 3;
        const lu = m0 + posQ[vi] * inv65535 * sz0;
        const lv = m1 + posQ[vi + 1] * inv65535 * sz1;
        const lw = m2 + posQ[vi + 2] * inv65535 * sz2;
        const wx = cx + lu * cosY - lv * sinY;
        const wy = cy + lu * sinY + lv * cosY;
        const wz = zGround + lw;
        const o3 = (dstOffset + k) * 3;
        out[o3] = wx;
        out[o3 + 1] = wz;
        out[o3 + 2] = -wy;
      }
    };
    writeColl(buf, col, pl.entry.min, pl.entry.size, 0);
    if (bndIcount > 0) writeColl(bndBuf, bndCol, bnd.min, bnd.size, icount);
    // Dream Lake City only (spec.dream.showcaseColliderFixes, absent in Bungalow Lake City): the baked roof parapet is a
    // solid box proxy whose flat caps roof over the stairwell and the terrace. Drop those caps
    // (the parapet's side faces stay solid) so the last stair flight reaches the roof terrace.
    const capFix = spec.dream?.showcaseColliderFixes?.[pl.slug]?.dropFlatCaps;
    let collPos = out;
    if (capFix) {
      const m2 = pl.entry.min[2];
      const [sz0, sz1, sz2] = pl.entry.size;
      const posQ = new Uint16Array(buf, 0, vcount * 3);
      const idxArr = col.idxType === 'u16' ? new Uint16Array(buf, col.idxOff, icount) : new Uint32Array(buf, col.idxOff, icount);
      let wr = 0;
      for (let k = 0; k + 2 < icount; k += 3) {
        const a = idxArr[k] * 3, b = idxArr[k + 1] * 3, c = idxArr[k + 2] * 3;
        const flat = posQ[a + 2] === posQ[b + 2] && posQ[a + 2] === posQ[c + 2] && m2 + posQ[a + 2] * inv65535 * sz2 >= capFix.minZ;
        if (flat) {
          const du = (Math.max(posQ[a], posQ[b], posQ[c]) - Math.min(posQ[a], posQ[b], posQ[c])) * inv65535 * sz0;
          const dv = (Math.max(posQ[a + 1], posQ[b + 1], posQ[c + 1]) - Math.min(posQ[a + 1], posQ[b + 1], posQ[c + 1])) * inv65535 * sz1;
          if (du >= capFix.minU && dv >= capFix.minV) continue;
        }
        if (wr !== k) out.copyWithin(wr * 3, k * 3, k * 3 + 9);
        wr += 3;
      }
      if (wr !== icount) {
        out.copyWithin(wr * 3, icount * 3);
        collPos = out.subarray(0, (wr + bndIcount) * 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(collPos, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const bvh = new MeshBVH(geo, { maxLeafSize: 8 });
    pl.bvhGeo = geo;
    pl.bvh = bvh;
    if (walker) {
      walker.optionalBVHs ||= [];
      if (!walker.optionalBVHs.includes(bvh)) walker.optionalBVHs.push(bvh);
    }
  };

  const mountPlacementInterior = (pl, payload) => {
    if (disposed || pl.interiorGroup || !payload?.binZlibB64 || !Array.isArray(payload.buckets)) return;
    const buf = decodeZlibB64(payload.binZlibB64, `int:${pl.slug}:${payload.gzBytes || payload.tris}`);
    if (!buf) return;
    const [m0, m1, m2] = payload.min || pl.entry.min;
    const [sz0, sz1, sz2] = payload.size || pl.entry.size;
    const inv65535 = 1 / 65535;
    const inv255 = 1 / 255;
    const { cx, cy, zGround, cosY, sinY } = pl;

    const grp = new THREE.Group();
    grp.name = `vlc-showcase-interior-${pl.id}`;
    const geos = [];
    for (const rec of payload.buckets) {
      const vcount = rec.vcount;
      const icount = rec.icount;
      if (!vcount || !icount) continue;
      const targetKey = (rec.bucket === 'glassDay' || rec.bucket === 'winWarm')
        ? 'showcaseGlass'
        : (matMap[rec.bucket] ? rec.bucket : 'stucco');
      const mat = matMap[targetKey] || matMap.stucco;
      const posQ = new Uint16Array(buf, rec.pos, vcount * 3);
      const norQ = new Int8Array(buf, rec.nor, vcount * 3);
      const colU8 = new Uint8Array(buf, rec.col, vcount * 3);
      const idxArr = rec.idxType === 'u16'
        ? new Uint16Array(buf, rec.idx, icount)
        : new Uint32Array(buf, rec.idx, icount);

      const invTile = 1 / (SHOWCASE_TILE_BY_BUCKET[rec.bucket] || 2.0);
      const tPos = new Float32Array(vcount * 3);
      const tNor = new Float32Array(vcount * 3);
      const tUv = new Float32Array(vcount * 2);
      const tCol = new Float32Array(vcount * 3);

      for (let vi = 0; vi < vcount; vi++) {
        const j3 = vi * 3;
        const j2 = vi * 2;
        const lu = m0 + posQ[j3] * inv65535 * sz0;
        const lv = m1 + posQ[j3 + 1] * inv65535 * sz1;
        const lw = m2 + posQ[j3 + 2] * inv65535 * sz2;

        const lnx = norQ[j3], lny = norQ[j3 + 1], lnz = norQ[j3 + 2];
        const nl = Math.hypot(lnx, lny, lnz) || 1;
        const nu = lnx / nl, nv = lny / nl, nw = lnz / nl;

        tPos[j3] = cx + lu * cosY - lv * sinY;
        tPos[j3 + 1] = zGround + lw;
        tPos[j3 + 2] = -(cy + lu * sinY + lv * cosY);

        tNor[j3] = nu * cosY - nv * sinY;
        tNor[j3 + 1] = nw;
        tNor[j3 + 2] = -(nu * sinY + nv * cosY);

        if (Math.abs(nw) > 0.65) {
          tUv[j2] = lu * invTile;
          tUv[j2 + 1] = lv * invTile;
        } else if (Math.abs(nu) > Math.abs(nv)) {
          tUv[j2] = lv * invTile;
          tUv[j2 + 1] = lw * invTile;
        } else {
          tUv[j2] = lu * invTile;
          tUv[j2 + 1] = lw * invTile;
        }

        tCol[j3] = colU8[j3] * inv255;
        tCol[j3 + 1] = colU8[j3 + 1] * inv255;
        tCol[j3 + 2] = colU8[j3 + 2] * inv255;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
      // >>> dream-perf: Dream Lake City only — byte normals and colours (the villa shells' formats; the colours are the
      // payload's own bytes, so lossless): 28 instead of 44 bytes a vertex for every streamed interior
      if (spec.dream) {
        const qNor = new Int8Array(vcount * 4);
        for (let vi = 0; vi < vcount; vi++) for (let k = 0; k < 3; k++) qNor[vi * 4 + k] = Math.round(tNor[vi * 3 + k] * 127);
        geo.setAttribute('normal', new THREE.BufferAttribute(qNor, 4, true));
        geo.setAttribute('uv', new THREE.BufferAttribute(tUv, 2));
        // four-component like the villa shells, so both share one compiled program per material (a three-component
        // colour here made every shared material compile a second variant the first time an interior streamed in)
        const qCol = new Uint8Array(vcount * 4);
        for (let vi = 0; vi < vcount; vi++) { qCol[vi * 4] = colU8[vi * 3]; qCol[vi * 4 + 1] = colU8[vi * 3 + 1]; qCol[vi * 4 + 2] = colU8[vi * 3 + 2]; qCol[vi * 4 + 3] = 255; }
        geo.setAttribute('color', new THREE.BufferAttribute(qCol, 4, true));
      } else {
      // <<< dream-perf
      geo.setAttribute('normal', new THREE.BufferAttribute(tNor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(tUv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
      } // dream-perf
      geo.setIndex(new THREE.BufferAttribute(
        rec.idxType === 'u16' ? new Uint16Array(idxArr) : new Uint32Array(idxArr),
        1,
      ));
      geo.computeBoundingSphere();
      geos.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = targetKey !== 'showcaseGlass' && targetKey !== 'railGlass' && targetKey !== 'lampGlow';
      if (targetKey === 'railGlass' || targetKey === 'showcaseGlass') mesh.renderOrder = 2;
      mesh.name = `vlc-showcase-int-${pl.id}-${rec.bucket}`;
      grp.add(mesh);
    }

    pl.interiorGroup = grp;
    pl.interiorGeos = geos;
    interiorRoot.add(grp);
    if (viewer) viewer.dirty = true;
  };

  const evictPlacement = (pl, walker) => {
    if (pl.bvh && walker?.optionalBVHs) {
      const i = walker.optionalBVHs.indexOf(pl.bvh);
      if (i >= 0) walker.optionalBVHs.splice(i, 1);
    }
    if (pl.bvhGeo) {
      pl.bvhGeo.dispose();
      pl.bvhGeo = null;
    }
    pl.bvh = null;
    if (pl.interiorGroup) {
      interiorRoot.remove(pl.interiorGroup);
      pl.interiorGroup = null;
    }
    if (pl.interiorGeos?.length) {
      for (const g of pl.interiorGeos) g.dispose();
      pl.interiorGeos = [];
    }
  };

  const fetchInteriorPayload = (slug, relAsset) => {
    if (_showcaseInteriorPayloadCache.has(slug)) {
      return Promise.resolve(_showcaseInteriorPayloadCache.get(slug));
    }
    if (_showcaseInteriorFetchInFlight.has(slug)) {
      return _showcaseInteriorFetchInFlight.get(slug);
    }
    if (!isHttpRuntime() || typeof fetch !== 'function' || !relAsset) {
      return Promise.resolve(null);
    }
    const base = resolveAssetsBase(spec, viewer);
    const url = `${base}/${relAsset.replace(/^\/+/, '')}`;
    const p = fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json && json.binZlibB64) _showcaseInteriorPayloadCache.set(slug, json);
        return json;
      })
      .catch(() => null)
      .finally(() => { _showcaseInteriorFetchInFlight.delete(slug); });
    _showcaseInteriorFetchInFlight.set(slug, p);
    return p;
  };

  const ensurePlacementInteriorAsync = (pl) => {
    if (disposed || pl.interiorGroup || pl.loading || pl.failed || !pl.interiorAsset) return Promise.resolve(false);
    if (_showcaseInteriorPayloadCache.has(pl.slug)) {
      mountPlacementInterior(pl, _showcaseInteriorPayloadCache.get(pl.slug));
      return Promise.resolve(Boolean(pl.interiorGroup));
    }
    if (!isHttpRuntime() || typeof fetch !== 'function') return Promise.resolve(false);
    pl.loading = true;
    return fetchInteriorPayload(pl.slug, pl.interiorAsset).then((payload) => {
      pl.loading = false;
      if (disposed) return false;
      if (!payload) {
        pl.failed = true;
        return false;
      }
      // Only mount if placement is still near (BVH still active)
      if (pl.bvh) mountPlacementInterior(pl, payload);
      return Boolean(pl.interiorGroup);
    });
  };

  const findInsideShowcase = (planX, planY, worldZ) => {
    for (const pl of showcasePlacements) {
      const dx = planX - pl.cx;
      const dy = planY - pl.cy;
      // Rotate world delta back into villa local (u, v) frame
      const lu = dx * pl.cosY + dy * pl.sinY;
      const lv = -dx * pl.sinY + dy * pl.cosY;
      const lw = worldZ - pl.zGround;
      const cb = pl.coreBounds;
      const inHoriz = Array.isArray(cb) && cb.length === 4
        ? (lu >= cb[0] - 0.85 && lu <= cb[2] + 0.85 && lv >= cb[1] - 0.85 && lv <= cb[3] + 0.85)
        : (Math.abs(lu) <= pl.hw + 0.65 && Math.abs(lv) <= pl.hd + 0.65);
      if (inHoriz && lw >= -0.35 && lw <= pl.height + 2.4) {
        let floorIdx = 0;
        let floorLabel = 'Ground Floor';
        if (lw >= 5.6) { floorIdx = 2; floorLabel = 'Upper Terrace'; }
        else if (lw >= 2.6) { floorIdx = 1; floorLabel = 'First Floor'; }
        return { placement: pl, lu, lv, lw, floorIdx, floorLabel };
      }
    }
    return null;
  };

  const updateShowcaseStreaming = (focusPos, walker) => {
    if (disposed || !focusPos || !showcasePlacements.length) return null;
    const planX = focusPos.x;
    const planY = -focusPos.z;
    const worldZ = focusPos.y;
    touchCounter++;

    const resident = [];
    for (const pl of showcasePlacements) {
      const dist = Math.hypot(planX - pl.cx, planY - pl.cy);
      if (dist <= STREAM_MOUNT_DIST) {
        pl.lastTouch = touchCounter;
        ensurePlacementBVH(pl, walker);
        ensurePlacementInteriorAsync(pl);
      }
      if (pl.bvh || pl.interiorGroup) {
        resident.push({ pl, dist });
      }
    }

    // LRU memory cap: keep at most MAX_RESIDENT_INTERIORS mounted when moving across the valley
    if (resident.length > MAX_RESIDENT_INTERIORS) {
      resident.sort((a, b) => (b.dist - a.dist) || (a.pl.lastTouch - b.pl.lastTouch));
      let remaining = resident.length;
      for (const item of resident) {
        if (remaining <= MAX_RESIDENT_INTERIORS) break;
        if (item.dist > STREAM_EVICT_DIST) {
          evictPlacement(item.pl, walker);
          remaining--;
        }
      }
    }
    return findInsideShowcase(planX, planY, worldZ);
  };

  const preloadShowcaseAt = async (planX, planY, walker, maxDist = STREAM_MOUNT_DIST) => {
    if (disposed || !showcasePlacements.length) return null;
    let best = null;
    let bestD = Infinity;
    for (const pl of showcasePlacements) {
      const d = Math.hypot(planX - pl.cx, planY - pl.cy);
      if (d < bestD && d <= maxDist) { best = pl; bestD = d; }
    }
    if (!best) return null;
    best.lastTouch = ++touchCounter;
    ensurePlacementBVH(best, walker);
    await ensurePlacementInteriorAsync(best);
    return best;
  };

  const obsGeo = buildBucketGeo(obstacleB, { withColor: false });
  const wlkGeo = buildBucketGeo(walkB, { withColor: false });
  geometries.push(obsGeo, wlkGeo);

  const _tmpCol = new THREE.Color();
  let activeVillaTheme = 'curated';
  const applyInteriorTheme = (themeKey = 'curated', extraRoots = []) => {
    const key = (themeKey === 'curated' || VILLA_THEMES[themeKey]) ? themeKey : 'curated';
    activeVillaTheme = key;
    const roots = [group, ...extraRoots].filter(Boolean);
    let updatedSpans = 0;
    for (const root of roots) {
      root.traverse((o) => {
        if (!o.isMesh || !o.userData?.themeSpans?.length || !o.geometry?.attributes?.color) return;
        const colAttr = o.geometry.attributes.color;
        for (const sp of o.userData.themeSpans) {
          if (sp.villaIdx === undefined || !sp.role) continue;
          const palName = key === 'curated'
            ? CURATED_VILLA_THEME_BY_IDX[sp.villaIdx % CURATED_VILLA_THEME_BY_IDX.length]
            : key;
          const hex = VILLA_THEMES[palName]?.[sp.role];
          if (!hex) continue;
          const [r, g, b] = calibratedRgb(hex, 1.0, 0.04, 0.80);
          _tmpCol.setRGB(r, g, b);
          writeVertexSpanColor(colAttr, sp.start, sp.count, _tmpCol);
          updatedSpans++;
        }
      });
    }
    return updatedSpans;
  };

  return {
    group,
    obstacleGeometry: obsGeo,
    walkGeometry: wlkGeo,
    villaPlants,
    villaSeats,
    showcasePlacements,
    apronExclusions,
    updateShowcaseStreaming,
    preloadShowcaseAt,
    findInsideShowcase,
    get activeTheme() { return activeVillaTheme; },
    applyInteriorTheme,
    updateLighting(gradeName, rain = 0, wet = rain) {
      const wMap = { day: 0.04, overcast: 0.25, golden: 1.15, sunset: 2.35, dusk: 3.1, night: 3.8, aurora: 3.9 };
      const lMap = { day: 0.35, overcast: 1.4, golden: 2.4, sunset: 4.8, dusk: 5.6, night: 6.4, aurora: 6.6 };
      winWarmMat.emissiveIntensity = (wMap[gradeName] ?? 0.1) + rain * 0.45;
      lampGlowMat.emissiveIntensity = (lMap[gradeName] ?? 0.4) + rain * 0.7;
      matMap.roofSlate.roughness = 0.54 * (1 - wet * 0.62);
      matMap.roofClay.roughness = 0.68 * (1 - wet * 0.55);
      matMap.paver.roughness = 0.78 * (1 - wet * 0.75);
    },
    dispose() {
      disposed = true;
      const walker = viewer?.walker;
      for (const pl of showcasePlacements) evictPlacement(pl, walker);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
