// Carved continuous valley terrain, stepped limestone lake embankments,
// Hokkaido terraced flower-hill vertex palette, multi-lake & Interlaken Aare River
// basin carving, dual-drama photorealistic procedural GLSL mountain amphitheatre
// (Monte Aurora + Monte Eiger + Monte Monch + Lugano Monte San Salvatore + striated
// Lake Garda limestone cliffs + Lungern green alpine meadows), and shoreline curbs.
import * as THREE from 'three';
import {
  buildBucketGeo, distToPolyline, fbm2, makeBucket, noise2,
  pointInPoly, polyBounds, pushQuad, rgb, signedDistPoly, smoothstep,
} from './geo.js';
import { calibratedRgb, chainCompile, getNeutralTex, patchShorelineWetBand } from './pbr.js';
import { patchDreamLawnGround } from '../dream-city/veg-lawn.js';   // >>> dream-veg <<<
import { dreamGrassZones } from '../dream-city/veg-grass.js';   // >>> dream-veg <<<

const SURFACE_DEFS = {
  hexpaver:  { id: 'hexpaver',  label: 'Terracotta hex paver', gripDry: 1.00, gripWet: 0.68, vibeAmp: 0.0042, vibeFreq: 16.0 },
  cobble:    { id: 'cobble',    label: 'Porphyry cobblestone', gripDry: 0.96, gripWet: 0.66, vibeAmp: 0.0068, vibeFreq: 21.0 },
  stone:     { id: 'stone',     label: 'Honed limestone',      gripDry: 0.98, gripWet: 0.68, vibeAmp: 0.0024, vibeFreq: 12.0 },
  wood_deck: { id: 'wood_deck', label: 'Teak timber deck',     gripDry: 0.92, gripWet: 0.64, vibeAmp: 0.0052, vibeFreq: 14.5 },
  gravel:    { id: 'gravel',    label: 'Woodland gravel',      gripDry: 0.84, gripWet: 0.68, vibeAmp: 0.0074, vibeFreq: 25.0 },
  grass:     { id: 'grass',     label: 'Garden lawn',          gripDry: 0.80, gripWet: 0.62, vibeAmp: 0.0038, vibeFreq: 10.5 },
  interior:  { id: 'interior',  label: 'Villa interior floor', gripDry: 1.00, gripWet: 1.00, vibeAmp: 0.0010, vibeFreq: 8.0 },
  ice:       { id: 'ice',       label: 'Glacier snow & ice',   gripDry: 0.44, gripWet: 0.36, vibeAmp: 0.0030, vibeFreq: 13.5 },
  water:     { id: 'water',     label: 'Open water',           gripDry: 0.50, gripWet: 0.50, vibeAmp: 0.0020, vibeFreq: 4.0 },
};

export function createTerrainSampler(spec) {
  const g = spec.groundZ ?? -0.60;
  const lakePoly = spec.lake.polygon;
  const lakeBB = polyBounds(lakePoly);
  const penPoly = spec.lake.peninsula;
  const penBB = polyBounds(penPoly);
  const islands = spec.lake.islands.map((isl) => ({
    ...isl, bb: polyBounds(isl.polygon),
  }));
  const pebblePoly = spec.lake.pebbleCove;
  const pebbleBB = polyBounds(pebblePoly);
  const extendedLakes = (spec.extendedLakes || []).map((lk) => ({
    ...lk, bb: polyBounds(lk.polygon),
  }));
  const aareRivers = (spec.aareRivers || []).map((rv) => ({
    ...rv, bb: polyBounds(rv.points),
  }));
  const majorPonds = spec.majorPonds.map((p) => ({ ...p, bb: polyBounds(p.polygon) }));
  const pocketPonds = spec.pocketPonds.map((p) => ({ ...p, bb: polyBounds(p.polygon) }));
  const canals = spec.canals.map((c) => ({ ...c, bb: polyBounds(c.points) }));
  const rills = spec.rills.map((r) => ({ ...r, bb: polyBounds(r.points) }));
  const hk = spec.districts.hokkaidoHill;
  const hero = spec.heroPlot; // [x0, y0, x1, y1]
  const heroHouse = spec.heroHouse || [0, 0, 19.812, 19.812];
  const pathIndex = (spec.paths || []).map((p) => ({
    ...p,
    bb: polyBounds(p.points),
    hw: (p.width || 2.4) * 0.5 + 0.22,
  }));
  const quayConnectors = [
    // Ponte dei Fiori north approach landing + ramp + connector flush into grand-promenade (-139.2, -22.5)
    { pts: [[-145.0, -46.8], [-143.4, -44.6], [-139.0, -38.8], [-139.2, -22.5]], hw: 2.45, surface: 'cobble' },
    // Ponte dei Fiori south quay landing + ramp + connector flush into south-promenade (-121.8, -124.2)
    { pts: [[-126.0, -95.0], [-124.15, -99.8], [-121.2, -108.4], [-121.8, -124.2]], hw: 2.35, surface: 'cobble' },
    // South promenade (y=-131.2 at x=16) -> Hohematte fountain apron paved spur (strictly dry!)
    { pts: [[16.0, -131.2], [16.0, -140.2]], hw: 2.1, surface: 'stone' },
  ].map((c) => ({ ...c, bb: polyBounds(c.pts) }));
  const lakeWZ = spec.lake.waterZ;
  const lakeBZ = spec.lake.bedZ;
  const taj = spec.heritage?.tajLakePalace || null;

  // Signed distance to open Lago Sereno water (negative = submerged water, positive = land/island/peninsula).
  function lakeWaterSD(x, y) {
    let sd = signedDistPoly(x, y, lakePoly, lakeBB, 28);
    if (sd < 6) {
      const sdPen = signedDistPoly(x, y, penPoly, penBB, 14);
      sd = Math.max(sd, -sdPen);
      for (let i = 0; i < islands.length; i++) {
        const isl = islands[i];
        const sdi = signedDistPoly(x, y, isl.polygon, isl.bb, 14);
        sd = Math.max(sd, -sdi);
      }
    }
    return sd;
  }

  // Signed distance to any of the 3 grand outer alpine/heritage lakes.
  function extendedLakeSD(x, y, maxR = 24) {
    let best = maxR;
    for (let i = 0; i < extendedLakes.length; i++) {
      const lk = extendedLakes[i];
      const sd = signedDistPoly(x, y, lk.polygon, lk.bb, maxR);
      if (sd < best) best = sd;
    }
    return best;
  }

  // Signed distance to any flowing Interlaken Aare River channel (negative = inside channel).
  function aareRiverSD(x, y, maxR = 20) {
    let best = maxR;
    for (let i = 0; i < aareRivers.length; i++) {
      const rv = aareRivers[i];
      const hw = rv.width * 0.5;
      const d = distToPolyline(x, y, rv.points, rv.bb, hw + maxR) - hw;
      if (d < best) best = d;
    }
    return best;
  }

  // Signed distance across ALL connected navigable water (Lago Sereno + extended lakes + Aare rivers),
  // excluding the floating Taj Lake Palace island plinth so interactive boats steer gracefully around it.
  function navigableWaterSD(x, y) {
    let sd = lakeWaterSD(x, y);
    const sdExt = extendedLakeSD(x, y, 24);
    if (sdExt < sd) sd = sdExt;
    const sdAare = aareRiverSD(x, y, 20);
    if (sdAare < sd) sd = sdAare;
    if (taj && sd < 4) {
      const dx = x - taj.center[0];
      const dy = y - taj.center[1];
      const cy = Math.cos(-(taj.yaw || 0)), sy = Math.sin(-(taj.yaw || 0));
      const lu = dx * cy - dy * sy;
      const lv = dx * sy + dy * cy;
      let boxSD;
      if (Array.isArray(taj.islandBounds) && taj.islandBounds.length === 4) {
        const [u0, v0, u1, v1] = taj.islandBounds;
        const pad = 2.8;
        const dxB = Math.max(u0 - pad - lu, 0, lu - (u1 + pad));
        const dyB = Math.max(v0 - pad - lv, 0, lv - (v1 + pad));
        const inX = Math.max(u0 - pad - lu, lu - (u1 + pad));
        const inY = Math.max(v0 - pad - lv, lv - (v1 + pad));
        boxSD = (dxB > 0 || dyB > 0) ? Math.hypot(dxB, dyB) : Math.max(inX, inY);
      } else {
        const lx = Math.abs(lu) - (taj.size[0] * 0.5 + 3.2);
        const ly = Math.abs(lv) - (taj.size[1] * 0.5 + 3.2);
        boxSD = Math.hypot(Math.max(lx, 0), Math.max(ly, 0)) + Math.min(Math.max(lx, ly), 0);
      }
      sd = Math.max(sd, -boxSD);
    }
    return sd;
  }

  const terrainPads = Array.isArray(spec.terrainPads) && spec.terrainPads.length
    ? spec.terrainPads.map((p) => ({
      cx: p.cx, cy: p.cy, hx: p.hx, hy: p.hy, z: p.z, feather: Math.max(0.05, p.feather ?? 6),
      c: Math.cos(p.yaw || 0), s: Math.sin(p.yaw || 0),
    }))
    : null;

  const snowFreeZones = Array.isArray(spec.snowFreeZones) && spec.snowFreeZones.length
    ? spec.snowFreeZones.map((p) => ({
      cx: p.cx, cy: p.cy, hx: p.hx, hy: p.hy, feather: Math.max(0.05, p.feather ?? 12),
      c: Math.cos(p.yaw || 0), s: Math.sin(p.yaw || 0),
      // Organic thaw line: rounded corners (r), a path-following capsule (points + halfWidth) and a one-sided
      // noise-broken edge (noiseL / noiseS metres) so the snow never ends on a ruler-straight rectangle.
      r: Math.max(0, Math.min(p.r || 0, p.hx ?? 0, p.hy ?? 0)), points: Array.isArray(p.points) && p.points.length > 1 ? p.points : null,
      halfWidth: p.halfWidth || 0, noiseL: p.noiseL || 0, noiseS: p.noiseS || 0,
    }))
    : null;

  function isInHeroPlot(x, y, margin = 0) {
    return x >= hero[0] - margin && x <= hero[2] + margin && y >= hero[1] - margin && y <= hero[3] + margin;
  }

  // Land base elevation BEFORE carving water basins (used for paths, villas, bridges, Hokkaido hill).
  // Optional scratch cache avoids recomputing lakeWaterSD / extendedLakeSD / aareRiverSD when called from heightAt().
  function landHeight(x, y, sdOut = null) {
    if (isInHeroPlot(x, y, 2.5)) return g;
    let z = g;

    // Gentle terraced rise into the Upper Bungalow Quarter (y: 41..47 -> -0.60 .. +0.58 m)
    const upperT = smoothstep(41.5, 48.0, y) * (1 - smoothstep(126, 152, Math.abs(x)));
    z += upperT * 1.18;

    // Gentle forest floor shelf north of y = 80 up to Sakura Tram bench (y = 118..132 -> z ~ +1.45 m)
    const forestT = smoothstep(78.0, 114.0, y) * (1 - smoothstep(168, 210, Math.abs(x)));
    z += forestT * 0.88;

    // Soft organic micro-undulation & rolling glacial moraine swells in the outer alpine valley!
    // Strictly suppressed over flat promenades, villas, palaces, Hohematte & Scala Blu pads so zero architecture floats!
    const flatProm = 1 - smoothstep(14, 26, Math.abs(y + 19.0));
    const flatSouthProm = (1 - smoothstep(10, 22, Math.abs(y + 132.0))) * (1 - smoothstep(115, 138, Math.abs(x)));
    const flatHohe = 1 - smoothstep(14, 24, Math.hypot(x - 16.0, y + 148.0));
    const flatLeela = (1 - smoothstep(48, 64, Math.abs(x - 138))) * (1 - smoothstep(32, 48, Math.abs(y - 14)));
    const flatChaletW = (1 - smoothstep(22, 36, Math.abs(x + 160))) * (1 - smoothstep(34, 50, Math.abs(y + 78)));
    const flatSouthHam = (1 - smoothstep(104, 128, Math.abs(x))) * (1 - smoothstep(16, 28, Math.abs(y + 162)));
    const flatScala = 1 - smoothstep(18, 30, Math.hypot(x - 152.0, y + 134.0));
    const flatPad = Math.min(1, flatProm + flatSouthProm + flatHohe + flatLeela + flatChaletW + flatSouthHam + flatScala);
    const undul = (noise2(x * 0.032 + 5, y * 0.032 - 3) - 0.5) * 0.30;
    if (y > 48 || y < -138 || Math.abs(x) > 136) {
      z += undul * (1 - flatPad);
    }
    // Gentle rolling outer-valley alpine knolls (1.5..4.8 m) breaking up flat green expanses between the 3 outer lakes!
    const outerDist = Math.max(smoothstep(138, 178, Math.abs(x)), smoothstep(-142, -176, y), smoothstep(118, 152, y));
    if (outerDist > 0.01 && flatPad < 0.98) {
      const sdL = lakeWaterSD(x, y);
      const sdExt = extendedLakeSD(x, y, 22);
      const sdAare = aareRiverSD(x, y, 18);
      if (sdOut) { sdOut.has = true; sdOut.sdL = sdL; sdOut.sdExt = sdExt; sdOut.sdAare = sdAare; }
      const sdNearWater = Math.min(sdL, sdExt, sdAare);
      const dryKnollMask = smoothstep(7.5, 22.0, sdNearWater) * outerDist * (1 - flatPad);
      if (dryKnollMask > 0.01) {
        const knoll = Math.max(0, fbm2(x * 0.0085 + 2.4, y * 0.0085 - 1.9, 3) - 0.34) * 5.8;
        z += knoll * dryKnollMask;
      }
    }

    // Hokkaido Organic Curved Terraced Flower Meadow Hillside (Collina dei Fiori — elliptical lobe, NOT a sharp rectangle!)
    if (x > hk.x0 - 14 && x < hk.x1 + 14 && y > hk.y0 - 12 && y < hk.y1 + 16) {
      const hcx = (hk.x0 + hk.x1) * 0.5;
      const hcy = (hk.y0 + hk.y1) * 0.5;
      const hrx = (hk.x1 - hk.x0) * 0.56;
      const hry = (hk.y1 - hk.y0) * 0.56;
      const hWarp = (fbm2(x * 0.035 + 1.4, y * 0.035 - 2.1, 2) - 0.5) * 0.16;
      const hR = Math.hypot((x - hcx) / hrx, (y - hcy) / hry) + hWarp;
      const hMask = 1 - smoothstep(0.55, 1.15, hR);
      const fy = smoothstep(hk.y0 - 4, hk.y1 - 2, y) * (1 - smoothstep(hk.y1 + 2, hk.y1 + 14, y));
      const shelf = fy + Math.sin(fy * Math.PI * 8) * 0.012;
      const hillZ = hk.zBase + Math.max(0, shelf) * (hk.zTop - hk.zBase);
      z = Math.max(z, g + (hillZ - g) * hMask);
    }

    // Gentle rolling forested alpine valley foothills seamlessly feeding the outer mountain amphitheatre (ZERO steep wall!)
    const rimWarp = (fbm2(x * 0.009 + 1.3, y * 0.009 - 2.7, 3) - 0.5) * 28.0;
    const rimN = smoothstep(145, 255, y + rimWarp) * 14.0;
    const rimS = smoothstep(-292, -358, y + rimWarp) * 11.0;
    const rimW = smoothstep(-322, -388, x + rimWarp) * 15.0;
    const rimE = smoothstep(328, 390, x + rimWarp) * 14.0;
    const rimNoise = 0.72 + 0.56 * fbm2(x * 0.014, y * 0.014, 3);
    z += (rimN + rimS + rimW + rimE) * rimNoise;

    // Slightly crowned islands & peninsula for dry landscaped edges
    if (signedDistPoly(x, y, penPoly, penBB, 4) < 0) z = Math.max(z, -0.55);
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      const sdi = signedDistPoly(x, y, isl.polygon, isl.bb, 4);
      if (sdi < 0) z = Math.max(z, isl.z + Math.min(0.45, -sdi * 0.035));
    }
    // Opt-in levelled building pads & carved basins (spec.terrainPads; Dream Lake City only, absent in Bungalow Lake City).
    if (terrainPads) {
      for (let i = 0; i < terrainPads.length; i++) {
        const p = terrainPads[i];
        const dx = x - p.cx, dy = y - p.cy;
        const lu = Math.abs(dx * p.c + dy * p.s) - p.hx;
        const lv = Math.abs(dy * p.c - dx * p.s) - p.hy;
        if (lu >= p.feather || lv >= p.feather) continue;
        const d = Math.hypot(Math.max(lu, 0), Math.max(lv, 0));
        if (d >= p.feather) continue;
        z += (p.z - z) * (1 - smoothstep(0, p.feather, d));
      }
    }
    return z;
  }

  const _sdScratch = { has: false, sdL: 28, sdExt: 24, sdAare: 20 };

  // Full carved terrain height (including submerged Lago Sereno, extended twin lakes, Aare rivers, ponds, canals & rills).
  function heightAt(x, y) {
    _sdScratch.has = false;
    let z = landHeight(x, y, _sdScratch);

    // 1. Carve Lago Sereno (with luminous shallow turquoise shelf near shore/islets/pebble cove)
    const sdL = _sdScratch.has ? _sdScratch.sdL : lakeWaterSD(x, y);
    if (sdL < 1.8) {
      const inPebble = signedDistPoly(x, y, pebblePoly, pebbleBB, 4) < 1.5;
      if (inPebble) {
        const t = smoothstep(1.6, -12.0, sdL);
        z = Math.min(z, g * (1 - t) + (lakeWZ - 0.62) * t);
      } else {
        const edgeDrop = smoothstep(1.2, -1.6, sdL);
        const shelfZ = lakeWZ - 0.56;
        const deepT = smoothstep(-3.0, -15.5, sdL);
        const bed = shelfZ * (1 - deepT) + lakeBZ * deepT;
        z = z * (1 - edgeDrop) + bed * edgeDrop;
      }
    }

    // 1b. Carve Extended Grand Lakes (Lago Thun, Lago Brienz · Bhojtal, Surya Sarovar)
    if (!_sdScratch.has || _sdScratch.sdExt < 6.5) {
      for (let i = 0; i < extendedLakes.length; i++) {
        const lk = extendedLakes[i];
        const sd = signedDistPoly(x, y, lk.polygon, lk.bb, 8.0);
        if (sd < 6.5) {
          const edgeDrop = smoothstep(5.5, -2.8, sd);
          const shelfZ = lk.waterZ - 0.62;
          const deepT = smoothstep(-3.2, -18.0, sd);
          const bed = shelfZ * (1 - deepT) + lk.bedZ * deepT;
          z = Math.min(z, z * (1 - edgeDrop) + bed * edgeDrop);
        }
      }
    }

    // 1c. Carve Interlaken Glacial Turquoise Aare River Channels
    if (!_sdScratch.has || _sdScratch.sdAare < 5.0) {
      for (let i = 0; i < aareRivers.length; i++) {
        const rv = aareRivers[i];
        const hw = rv.width * 0.5;
        const d = distToPolyline(x, y, rv.points, rv.bb, hw + 6.0);
        if (d < hw + 5.0) {
          const bankT = smoothstep(hw + 4.4, hw - 2.6, d);
          const thalweg = smoothstep(hw - 1.5, 0.0, d);
          const bed = (rv.waterZ - 0.55) * (1 - thalweg) + rv.bedZ * thalweg;
          z = Math.min(z, z * (1 - bankT) + bed * bankT);
        }
      }
    }

    // 2. Carve 3 meandering canals (2-tier dressed-stone East Canal deeply carved so zero 3 m grid triangles poke above water!)
    for (let i = 0; i < canals.length; i++) {
      const c = canals[i];
      const hw = c.width * 0.5;
      const dc = distToPolyline(x, y, c.points, c.bb, hw + 4.5);
      if (dc < hw + 2.4) {
        const hasTwoTier = typeof c.upperWaterZ === 'number' && typeof c.weirY === 'number';
        const localWZ = hasTwoTier ? (y > c.weirY ? c.upperWaterZ : c.waterZ) : c.waterZ;
        const deepBed = localWZ - (c.id === 'east-canal' ? 1.42 : 1.05);
        // Steep bank drop outside stone quay walls so water fills wall-to-wall with zero muddy dry gully!
        const t = c.id === 'east-canal'
          ? smoothstep(hw + 1.55, hw - 0.15, dc)
          : smoothstep(hw + 1.4, hw - 0.8, dc);
        z = Math.min(z, z * (1 - t) + deepBed * t);
      }
    }

    // 3. Carve 4 major landscaped ponds
    for (let i = 0; i < majorPonds.length; i++) {
      const p = majorPonds[i];
      const sdp = signedDistPoly(x, y, p.polygon, p.bb, 4);
      if (sdp < 1.6) {
        const t = smoothstep(1.4, -2.6, sdp);
        z = Math.min(z, z * (1 - t) + p.bedZ * t);
      }
    }

    // 4. Carve 5 shared pocket garden ponds
    for (let i = 0; i < pocketPonds.length; i++) {
      const p = pocketPonds[i];
      const sdp = signedDistPoly(x, y, p.polygon, p.bb, 3);
      if (sdp < 1.2) {
        const t = smoothstep(1.1, -1.8, sdp);
        z = Math.min(z, z * (1 - t) + p.bedZ * t);
      }
    }

    // 5. Carve 3 trickling garden rills
    for (let i = 0; i < rills.length; i++) {
      const r = rills[i];
      const dr = distToPolyline(x, y, r.points, r.bb, r.width + 2);
      const hw = r.width * 0.5;
      if (dr < hw + 0.9) {
        const t = smoothstep(hw + 0.85, hw * 0.25, dr);
        z -= t * 0.42;
      }
    }

    return z;
  }

  // Single-pass terrain vertex sampler: computes carved height AND all water-body SDFs/weights in ONE pass
  // (avoids evaluating all 25 lake/river/pond/canal/rill polygons & polylines twice across 55,965 vertices!).
  function sampleTerrainVertex(x, y, out) {
    _sdScratch.has = false;
    const landZ = landHeight(x, y, _sdScratch);
    let z = landZ;

    const sdL = _sdScratch.has ? _sdScratch.sdL : lakeWaterSD(x, y);
    if (sdL < 1.8) {
      const inPebble = signedDistPoly(x, y, pebblePoly, pebbleBB, 4) < 1.5;
      if (inPebble) {
        const t = smoothstep(1.6, -12.0, sdL);
        z = Math.min(z, g * (1 - t) + (lakeWZ - 0.62) * t);
      } else {
        const edgeDrop = smoothstep(1.2, -1.6, sdL);
        const shelfZ = lakeWZ - 0.56;
        const deepT = smoothstep(-3.0, -15.5, sdL);
        const bed = shelfZ * (1 - deepT) + lakeBZ * deepT;
        z = z * (1 - edgeDrop) + bed * edgeDrop;
      }
    }

    let sdExt = 8.0;
    let extBodyIdx = -1;
    if (!_sdScratch.has || _sdScratch.sdExt < 8.0) {
      for (let i = 0; i < extendedLakes.length; i++) {
        const lk = extendedLakes[i];
        const sd = signedDistPoly(x, y, lk.polygon, lk.bb, 8.0);
        if (sd < sdExt) {
          sdExt = sd;
          extBodyIdx = lk.id === 'lago-thun' ? 1 : lk.id === 'lago-brienz-bhojtal' ? 2 : 3;
        }
        if (sd < 6.5) {
          const edgeDrop = smoothstep(5.5, -2.8, sd);
          const shelfZ = lk.waterZ - 0.62;
          const deepT = smoothstep(-3.2, -18.0, sd);
          const bed = shelfZ * (1 - deepT) + lk.bedZ * deepT;
          z = Math.min(z, z * (1 - edgeDrop) + bed * edgeDrop);
        }
      }
    }

    let sdAare = 8.0;
    if (!_sdScratch.has || _sdScratch.sdAare < 8.0) {
      for (let i = 0; i < aareRivers.length; i++) {
        const rv = aareRivers[i];
        const hw = rv.width * 0.5;
        const d = distToPolyline(x, y, rv.points, rv.bb, hw + 8.0);
        const dEdge = d - hw;
        if (dEdge < sdAare) sdAare = dEdge;
        if (d < hw + 5.0) {
          const bankT = smoothstep(hw + 4.4, hw - 2.6, d);
          const thalweg = smoothstep(hw - 1.5, 0.0, d);
          const bed = (rv.waterZ - 0.55) * (1 - thalweg) + rv.bedZ * thalweg;
          z = Math.min(z, z * (1 - bankT) + bed * bankT);
        }
      }
    }

    let bestWaterSD = 6.0;
    let localWZ = null;
    let bodyIdx = -1;
    if (sdL < bestWaterSD) { bestWaterSD = sdL; localWZ = lakeWZ; bodyIdx = 0; }
    if (sdExt < bestWaterSD) { bestWaterSD = sdExt; localWZ = lakeWZ; bodyIdx = extBodyIdx; }
    if (sdAare < bestWaterSD) { bestWaterSD = sdAare; localWZ = lakeWZ; bodyIdx = 4; }

    for (let i = 0; i < majorPonds.length; i++) {
      const p = majorPonds[i];
      const sdp = signedDistPoly(x, y, p.polygon, p.bb, 8.0);
      if (sdp < 1.6) {
        const t = smoothstep(1.4, -2.6, sdp);
        z = Math.min(z, z * (1 - t) + p.bedZ * t);
      }
      if (sdp < bestWaterSD) { bestWaterSD = sdp; localWZ = p.waterZ; bodyIdx = 5; }
    }

    for (let i = 0; i < pocketPonds.length; i++) {
      const p = pocketPonds[i];
      const sdp = signedDistPoly(x, y, p.polygon, p.bb, 8.0);
      if (sdp < 1.2) {
        const t = smoothstep(1.1, -1.8, sdp);
        z = Math.min(z, z * (1 - t) + p.bedZ * t);
      }
      if (sdp < bestWaterSD) { bestWaterSD = sdp; localWZ = p.waterZ; bodyIdx = 5; }
    }

    for (let i = 0; i < canals.length; i++) {
      const c = canals[i];
      const hw = c.width * 0.5;
      const dc = distToPolyline(x, y, c.points, c.bb, hw + 8.0);
      if (dc < hw + 2.4) {
        const hasTwoTier = typeof c.upperWaterZ === 'number' && typeof c.weirY === 'number';
        const cWZ = hasTwoTier ? (y > c.weirY ? c.upperWaterZ : c.waterZ) : c.waterZ;
        const deepBed = cWZ - (c.id === 'east-canal' ? 1.42 : 1.05);
        const t = c.id === 'east-canal'
          ? smoothstep(hw + 1.55, hw - 0.15, dc)
          : smoothstep(hw + 1.4, hw - 0.8, dc);
        z = Math.min(z, z * (1 - t) + deepBed * t);
      }
      const dEdge = dc - hw;
      if (dEdge < bestWaterSD) {
        bestWaterSD = dEdge;
        localWZ = (typeof c.upperWaterZ === 'number' && typeof c.weirY === 'number' && y > c.weirY)
          ? c.upperWaterZ
          : c.waterZ;
        bodyIdx = 5;
      }
    }

    for (let i = 0; i < rills.length; i++) {
      const rll = rills[i];
      const hw = rll.width * 0.5;
      const dr = distToPolyline(x, y, rll.points, rll.bb, hw + 8.0);
      if (dr < hw + 0.9) {
        const t = smoothstep(hw + 0.85, hw * 0.25, dr);
        z -= t * 0.42;
      }
      const dEdge = dr - hw;
      if (dEdge < Math.min(bestWaterSD, 2.2)) {
        bestWaterSD = dEdge;
        localWZ = landZ - 0.18;
        bodyIdx = 5;
      }
    }

    out.z = z;
    out.sdL = sdL;
    out.sdExt = sdExt;
    out.sdAare = sdAare;
    out.bestWaterSD = bestWaterSD;
    out.localWZ = localWZ;
    out.bodyIdx = bodyIdx;
    return out;
  }

  let frozenLookup = null;
  let santoriniRed = false;
  let citySnow = false;
  function setFrozenLookup(fn) {
    frozenLookup = typeof fn === 'function' ? fn : null;
  }
  function setSantoriniRed(flag) {
    santoriniRed = Boolean(flag);
  }
  function setCitySnow(flag) {
    citySnow = Boolean(flag);
  }

  // Classify water body ID (matching the 6 per-lake freeze IDs) & local waterZ at plan (x, y).
  function waterBodyAt(x, y, pad = 0.0) {
    const padPos = Math.max(0.0, pad);
    if (lakeWaterSD(x, y) < pad) return { id: 'lago-sereno', waterZ: lakeWZ };
    for (const lk of extendedLakes) {
      if (signedDistPoly(x, y, lk.polygon, lk.bb, padPos + 3) < pad) return { id: lk.id, waterZ: lk.waterZ };
    }
    for (const rv of aareRivers) {
      if (distToPolyline(x, y, rv.points, rv.bb, rv.width + padPos + 3) < rv.width * 0.5 + pad) {
        return { id: 'aare-rivers', waterZ: rv.waterZ };
      }
    }
    for (const p of majorPonds) {
      if (signedDistPoly(x, y, p.polygon, p.bb, padPos + 2) < pad) return { id: 'ponds', waterZ: p.waterZ };
    }
    for (const p of pocketPonds) {
      if (signedDistPoly(x, y, p.polygon, p.bb, padPos + 2) < pad) return { id: 'ponds', waterZ: p.waterZ };
    }
    for (const c of canals) {
      if (distToPolyline(x, y, c.points, c.bb, c.width + padPos + 2) < c.width * 0.5 + pad) {
        const localWZ = (typeof c.upperWaterZ === 'number' && typeof c.weirY === 'number' && y > c.weirY)
          ? c.upperWaterZ
          : c.waterZ;
        return { id: 'ponds', waterZ: localWZ };
      }
    }
    return null;
  }

  // Returns { id, waterZ } when plan (x, y) lies on a currently frozen glacier ice body, else null.
  // Never lets a neighboring frozen body's positive shoreline pad override an exact liquid body!
  function isFrozenIceAt(x, y, pad = 0.0) {
    if (!frozenLookup) return null;
    if (pad <= 0.0) {
      const body = waterBodyAt(x, y, pad);
      return body && frozenLookup(body.id) ? body : null;
    }
    const exact = waterBodyAt(x, y, 0.0);
    if (exact) return frozenLookup(exact.id) ? exact : null;
    const near = waterBodyAt(x, y, pad);
    return near && frozenLookup(near.id) ? near : null;
  }

  // Returns true if plan (x, y) (or within radius `pad`) hits any currently LIQUID water body.
  function isLiquidWaterAt(x, y, pad = 0.0) {
    const isLiqExact = (px, py) => {
      const b = waterBodyAt(px, py, 0.0);
      return Boolean(b && !(frozenLookup && frozenLookup(b.id)));
    };
    if (isLiqExact(x, y)) return true;
    if (pad > 0.0) {
      const d = pad * 0.7071;
      if (
        isLiqExact(x + pad, y) || isLiqExact(x - pad, y)
        || isLiqExact(x, y + pad) || isLiqExact(x, y - pad)
        || isLiqExact(x + d, y + d) || isLiqExact(x - d, y + d)
        || isLiqExact(x + d, y - d) || isLiqExact(x - d, y - d)
      ) return true;
    }
    return false;
  }

  // Returns true if point sits inside open water (used to keep trees/props dry & build shoreline curbs).
  function isWater(x, y, pad = 0.0) {
    return waterBodyAt(x, y, pad) !== null;
  }

  function _segDist(x, y, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
  }

  // Organic multi-octave fBM-warped Swiss alpine snow foothill zones (zero artificial half-moon cutoff!)
  function swissSnowWeight(x, y, ignoreSnowFreeZones = false) {
    const warpL = (fbm2(x * 0.011 + 3.7, y * 0.011 - 2.4, 3) - 0.5) * 44.0;
    const warpS = (noise2(x * 0.042 - 1.9, y * 0.042 + 4.3) - 0.5) * 14.0;
    const warp = warpL + warpS;
    // Zone A: NW Swiss Alpine Snow Foothills (around alpine villa v-alpine-nw at [-158, 92], organically feathered!)
    const nw = smoothstep(-116, -142, x + warp * 0.45) * smoothstep(56, 86, y + warp * 0.45);
    // Zone B: NE High Alpine Snow Pass towering behind Surya Mahal & Pebble Cove (east of pagoda x=76, north of bamboo)
    const ne = smoothstep(110, 140, x + warp * 0.45) * smoothstep(60, 88, y + warp * 0.45);
    // Zone C: High North Alpine Snow Skirt behind Sakura Tramway (drifts gently down forested northern gullies)
    const north = smoothstep(130, 174, y + warp * 0.72);
    // Zone D: Far outer NW/NE mountain flanks (cleanly clear of outer lake basins & south shore!)
    const rimOuter = Math.max(
      smoothstep(-314, -356, x + warp * 0.55) * smoothstep(-24, 56, y + warp * 0.35),
      smoothstep(314, 356, x + warp * 0.55) * smoothstep(12, 78, y + warp * 0.35),
    );
    let w = Math.max(nw, ne, north, rimOuter);
    // Soft feathered fade around Hokkaido hillside & keep warm village/water basins snow-free
    const hcx = (hk.x0 + hk.x1) * 0.5, hcy = (hk.y0 + hk.y1) * 0.5;
    const hkR = Math.hypot((x - hcx) / ((hk.x1 - hk.x0) * 0.50), (y - hcy) / ((hk.y1 - hk.y0) * 0.52));
    w *= smoothstep(0.92, 1.15, hkR);
    // Opt-in snow-free precincts (spec.snowFreeZones; Dream Lake City's Vrindavan gardens, absent in Bungalow Lake City).
    if (snowFreeZones && w > 0 && !ignoreSnowFreeZones) {
      let keep = 1, n1 = -1, n2 = -1;
      for (let i = 0; i < snowFreeZones.length; i++) {
        const p = snowFreeZones[i];
        let d;
        if (p.points) {
          d = 1e9;
          for (let k = 0; k < p.points.length - 1; k++) {
            const a = p.points[k], b = p.points[k + 1];
            d = Math.min(d, _segDist(x, y, a[0], a[1], b[0], b[1]));
          }
          d -= p.halfWidth;
        } else {
          const dx = x - p.cx, dy = y - p.cy;
          const lu = Math.abs(dx * p.c + dy * p.s) - (p.hx - p.r);
          const lv = Math.abs(dy * p.c - dx * p.s) - (p.hy - p.r);
          d = Math.hypot(Math.max(lu, 0), Math.max(lv, 0)) - p.r;
        }
        if (d >= p.feather + p.noiseL + p.noiseS) continue;
        if (p.noiseL || p.noiseS) {
          if (n1 < 0) { n1 = fbm2(x * 0.021 + 11.3, y * 0.021 - 5.7, 3); n2 = noise2(x * 0.083 - 3.1, y * 0.083 + 8.9); }
          d -= p.noiseL * n1 + p.noiseS * n2;
        }
        keep = Math.min(keep, smoothstep(0, p.feather, d));
      }
      w *= keep;
    }
    return Math.max(0, Math.min(1, w));
  }

  // Shared physical surface classifier driving footsteps, tire foley, wet/dry grip & spray particles.
  // Optional elevation `z` distinguishes actors walking/riding on frozen ice UNDERNEATH elevated bridges & piers!
  function surfaceAt(x, y, z = null) {
    // 1. Enterable Villa Aurelia & Pebble-Cove Furnished Bungalow interior floors
    if (x >= heroHouse[0] + 0.15 && x <= heroHouse[2] - 0.15 && y >= heroHouse[1] + 0.15 && y <= heroHouse[3] - 0.15) {
      return SURFACE_DEFS.interior;
    }
    for (const v of spec.villas || []) {
      if (v.archetype !== 'pebble_cove_bp2') continue;
      const dx = x - v.center[0], dy = y - v.center[1];
      const cy = Math.cos(-(v.yaw || 0)), sy = Math.sin(-(v.yaw || 0));
      const lu = dx * cy - dy * sy, lv = dx * sy + dy * cy;
      if (Math.abs(lu) <= v.size[0] * 0.5 + 0.2 && Math.abs(lv) <= v.size[1] * 0.5 + 0.2) {
        return SURFACE_DEFS.interior;
      }
    }
    // 1b. Actor physically at frozen glacier ice elevation (even directly underneath an arched bridge or pier!)
    if (z !== null && Number.isFinite(z)) {
      const fr = isFrozenIceAt(x, y, 0.0);
      if (fr && z <= fr.waterZ + 0.35) return SURFACE_DEFS.ice;
    }
    // 2. Hero Villa open front & west terracotta hex-paver aprons
    if (x >= -5.5 && x <= 3.8 && y >= -16.9 && y <= 0.15) {
      return SURFACE_DEFS.hexpaver;
    }
    // 3. Arched footbridges & flush promenade canal crossings (exact oriented bridge deck + 1.25 m threshold apron)
    for (const br of spec.bridges || []) {
      const dx = br.end[0] - br.start[0], dy = br.end[1] - br.start[1];
      const len = Math.hypot(dx, dy) || 1;
      const proj = ((x - br.start[0]) * dx + (y - br.start[1]) * dy) / len;
      const perp = Math.abs((x - br.start[0]) * (-dy / len) + (y - br.start[1]) * (dx / len));
      if (proj >= -1.25 && proj <= len + 1.25 && perp <= (br.width || 3.0) * 0.5 + 0.22) {
        if (br.style === 'canal_flush') return SURFACE_DEFS.hexpaver;
        if (br.style === 'dutch_italian_basalt' || br.style === 'venetian_basalt') return SURFACE_DEFS.cobble;
        if (br.style === 'raj_marble_slate' || br.style === 'stone_low') return SURFACE_DEFS.stone;
        return SURFACE_DEFS.wood_deck;
      }
    }
    // Ponte dei Fiori + north & south glistening wet cobblestone quays
    if (x >= -141.8 && x <= -136.2 && y >= -93.8 && y <= -57.5) return SURFACE_DEFS.cobble;
    if (x >= -145.0 && x <= -130.2 && y >= -62.6 && y <= -46.6) return SURFACE_DEFS.cobble;
    if (x >= -146.7 && x <= -126.0 && y >= -104.7 && y <= -88.4) return SURFACE_DEFS.cobble;
    // Heritage bridges (Surya Channel, Kapellbrucke covered bridge, East Stone bridge, Rajpath Setu & Isola Lotus Walk)
    if (_segDist(x, y, -30.5, -172.0, -5.5, -172.0) <= 2.3) return SURFACE_DEFS.stone;
    // Rajpath Setu curved Makrana-marble causeway & Isola dei Fiori Lotus Walk -> Raj Niwas marble floors
    const rajPts = [[10.0, -57.2], [6.2, -62.2], [2.4, -70.5], [0.8, -76.5], [-2.0, -81.2], [-9.2, -88.2], [-16.0, -92.5], [-23.8, -94.6], [-29.0, -95.0]];
    for (let i = 0; i < rajPts.length - 1; i++) {
      if (_segDist(x, y, rajPts[i][0], rajPts[i][1], rajPts[i + 1][0], rajPts[i + 1][1]) <= 2.0) {
        return SURFACE_DEFS.stone;
      }
    }
    if (taj) {
      const dx = x - taj.center[0], dy = y - taj.center[1];
      const cy = Math.cos(-(taj.yaw || 0)), sy = Math.sin(-(taj.yaw || 0));
      const lu = dx * cy - dy * sy, lv = dx * sy + dy * cy;
      if (Array.isArray(taj.islandBounds) && taj.islandBounds.length === 4) {
        const [u0, v0, u1, v1] = taj.islandBounds;
        if (lu >= u0 - 0.5 && lu <= u1 + 1.8 && lv >= v0 - 0.5 && lv <= v1 + 0.5) {
          // West Mughal Charbagh lawn parterres classify as lush garden grass; palace marble/verandah stays stone!
          const inCharbaghLawn = lu >= -33.6 && lu <= -18.8 && Math.abs(lv) >= 2.2 && Math.abs(lv) <= 11.4
            && Math.abs(lu + 26.2) >= 2.2;
          return inCharbaghLawn ? SURFACE_DEFS.grass : SURFACE_DEFS.stone;
        }
      } else if (lu >= -14.2 && lu <= 17.6 && Math.abs(lv) <= 9.8) {
        return SURFACE_DEFS.stone;
      }
    }
    const leela = spec.heritage?.leelaPalace;
    if (leela?.center) {
      // Hollow enterable Surya Mahal ground/upper interior chambers
      if (x >= 143.2 && x <= 157.4 && y >= 11.0 && y <= 41.0) {
        return SURFACE_DEFS.interior;
      }
      // Expanded Surya Mahal Jodhpuri West/East Courtyards + Open-Ended Mahal Arrival Terrace, Jharna & Fountain Court + Jal-Mandapa Causeway
      if (x >= 134.5 && x <= leela.center[0] + 36.8 && y >= 4.2 && y <= leela.center[1] + 19.8) {
        return SURFACE_DEFS.stone;
      }
      if (x >= 86.0 && x <= 135.5 && y >= -17.0 && y <= 16.5) {
        const onCauseway = (Math.abs(x - 104.5) <= 2.0 && y >= -12.0 && y <= -1.0)
          || (Math.abs(y + 1.5) <= 2.0 && x >= 104.0 && x <= 122.0)
          || Math.hypot(x - 104.5, y + 1.5) <= 4.8;
        if (onCauseway || !isWater(x, y, 0.0)) return SURFACE_DEFS.stone;
      }
    }
    const aSw = spec.heritage?.aareSwiss;
    if (aSw?.coveredBridge?.pos) {
      const cb = aSw.coveredBridge;
      const ang = (cb.yaw ?? 0) + Math.PI * 0.5, hs = (cb.span || 26) * 0.5 + 0.8;
      if (_segDist(x, y, cb.pos[0] - Math.cos(ang) * hs, cb.pos[1] - Math.sin(ang) * hs,
        cb.pos[0] + Math.cos(ang) * hs, cb.pos[1] + Math.sin(ang) * hs) <= (cb.width || 4.4) * 0.55) {
        return SURFACE_DEFS.wood_deck;
      }
    }
    if (aSw?.eastStoneBridge?.pos) {
      const eb = aSw.eastStoneBridge;
      const ang = (eb.yaw ?? -1.25) + Math.PI * 0.5, hs = (eb.span || 26) * 0.5 + 0.8;
      if (_segDist(x, y, eb.pos[0] - Math.cos(ang) * hs, eb.pos[1] - Math.sin(ang) * hs,
        eb.pos[0] + Math.cos(ang) * hs, eb.pos[1] + Math.sin(ang) * hs) <= (eb.width || 4.2) * 0.55) {
        return SURFACE_DEFS.stone;
      }
    }
    // 4. Cantilevered teak viewing & boat piers + pocket pond sitting decks
    for (const pr of spec.piers || []) {
      const dx = x - pr.pos[0], dy = y - pr.pos[1];
      const cy = Math.cos(-(pr.yaw || 0)), sy = Math.sin(-(pr.yaw || 0));
      const u = dx * cy - dy * sy, v = dx * sy + dy * cy;
      if (Math.abs(u) <= (pr.width || 3.4) * 0.5 + 0.2 && v >= -(pr.length || 10) - 0.3 && v <= 2.3) {
        return v > 0.5 ? SURFACE_DEFS.stone : SURFACE_DEFS.wood_deck;
      }
    }
    for (const pd of pocketPonds) {
      if (!pd.deck) continue;
      if (Math.hypot(x - pd.deck[0], y - pd.deck[1]) <= 1.85) return SURFACE_DEFS.wood_deck;
    }
    // 5. Golden Mile JS quay ramps & connector aprons
    for (const qc of quayConnectors) {
      if (distToPolyline(x, y, qc.pts, qc.bb, qc.hw + 0.5) <= qc.hw) {
        return SURFACE_DEFS[qc.surface];
      }
    }
    // 6. Hohematte fountain apron, Bellagio/European piazzas & Bhojtal stepped ghats
    if ((x - 16.0) ** 2 + (y + 148.0) ** 2 <= 8.6 ** 2) return SURFACE_DEFS.stone;
    for (const pz of spec.piazzas || []) {
      const d2 = (x - pz.center[0]) ** 2 + (y - pz.center[1]) ** 2;
      const r = pz.radius || 7;
      if (d2 <= (r + 0.55) ** 2) {
        return SURFACE_DEFS.hexpaver;
      }
    }
    for (const gh of spec.heritage?.bhojtalGhats || []) {
      if (Math.hypot(x - gh.pos[0], y - gh.pos[1]) <= (gh.width || 18) * 0.55) return SURFACE_DEFS.stone;
    }
    // 7. All 22 connected car-free walkways
    for (const p of pathIndex) {
      const d = distToPolyline(x, y, p.points, p.bb, p.hw + 0.6);
      if (d <= p.hw) {
        if (p.surface === 'promenade' || p.surface === 'hexpaver') return SURFACE_DEFS.hexpaver;
        if (p.surface === 'santorini_cobble') return santoriniRed ? SURFACE_DEFS.hexpaver : SURFACE_DEFS.cobble;
        if (p.surface === 'flagstone' || p.surface === 'stepping') return SURFACE_DEFS.stone;
        return SURFACE_DEFS.gravel;
      }
    }
    // 8. East hero stepping stones & major pond stepping stones
    if (y >= 10.9 && y <= 12.1 && x >= 19.9 && x <= 25.6) return SURFACE_DEFS.stone;
    for (const pd of majorPonds) {
      for (const [sx, sy] of pd.steppingStones || []) {
        if ((x - sx) ** 2 + (y - sy) ** 2 <= 0.68 ** 2) return SURFACE_DEFS.stone;
      }
    }
    // 9. Open water (or walkable/drivable glacier snow & ice), dense Swiss mountain-foot snowfields, full-city snow, or lawn/meadow
    if (isWater(x, y, 0.0)) return isFrozenIceAt(x, y, 0.0) ? SURFACE_DEFS.ice : SURFACE_DEFS.water;
    if (citySnow || swissSnowWeight(x, y) > 0.42) return SURFACE_DEFS.ice;
    return SURFACE_DEFS.grass;
  }

  // Exact triangulated height of the rendered terrain mesh grid (matches buildTerrain nx=262, ny=212 diagonal a->d)
  // so hillside ramps/steps never suffer grass poke-through across concave 3 m grid cells.
  function terrainMeshHeight(x, y) {
    const gx0 = -392, gx1 = 392, gy0 = -364, gy1 = 264;
    const nx = 262, ny = 212;
    const dx = (gx1 - gx0) / nx;
    const dy = (gy1 - gy0) / ny;
    const u = Math.max(0, Math.min(nx - 1e-6, (x - gx0) / dx));
    const v = Math.max(0, Math.min(ny - 1e-6, (y - gy0) / dy));
    const ix = Math.floor(u), iy = Math.floor(v);
    const fx = u - ix, fy = v - iy;
    const xa = gx0 + ix * dx, xb = xa + dx;
    const ya = gy0 + iy * dy, yb = ya + dy;
    const za = landHeight(xa, ya);
    const zd = landHeight(xb, yb);
    if (fx >= fy) {
      const zb = landHeight(xb, ya);
      return za + (zb - za) * fx + (zd - zb) * fy;
    }
    const zc = landHeight(xa, yb);
    return za + (zd - zc) * fx + (zc - za) * fy;
  }

  // Dream Lake City only (spec.dream; never defined for Bungalow Lake City): the same physical surfaces, named for where
  // the walker actually stands - temple marble, kund and ghat steps, palace halls - instead of 'Garden lawn' / 'Villa'.
  let surfaceAtDream = null;
  if (spec.dream?.enabled) {
    const named = (base, label) => ({ ...SURFACE_DEFS[base], label });
    const D = {
      temple: named('stone', 'Temple marble'), kund: named('stone', 'Kund sandstone steps'), ghat: named('stone', 'Ghat sandstone steps'),
      court: named('stone', 'Temple courtyard paving'), lawn: named('grass', 'Temple garden lawn'),
      roofTerrace: named('interior', 'Villa roof terrace'), palaceHall: named('interior', 'Palace hall'), palaceMarble: named('stone', 'Palace marble'), palaceCourt: named('stone', 'Palace courtyard stone'),
    };
    const vr = spec.dream.vrindavan || null;
    const md = vr?.mandir || null, kd = vr?.kund || null, gh = vr?.ghat || null;
    const ghC = gh ? Math.cos(gh.yaw || 0) : 1, ghS = gh ? Math.sin(gh.yaw || 0) : 0;
    // Café Neel Sarovar (local u along the promenade, v towards the lake): hall, loggia, verandah deck, jetty, court
    const cafe = spec.dream.restaurant?.center ? spec.dream.restaurant : null;
    const cfC = cafe ? Math.cos(cafe.yaw) : 1, cfS = cafe ? Math.sin(cafe.yaw) : 0;
    const CF = {
      hall: named('interior', 'Café hall terrazzo'), loggia: named('stone', 'Limestone loggia'), deck: named('wood_deck', 'Teak verandah deck'),
      jettySteps: named('stone', 'Jetty steps'), jetty: named('wood_deck', 'Café jetty'), entry: named('stone', 'Café entrance steps'), court: named('stone', 'Café garden court'),
    };
    const inR = (r, u, v, m = 0) => r && u >= r[0] - m && u <= r[2] + m && v >= r[1] - m && v <= r[3] + m;
    const cafeSurface = (x, y, z) => {
      const dx = x - cafe.center[0], dy = y - cafe.center[1], u = dx * cfC + dy * cfS, v = dy * cfC - dx * cfS;
      const hall = cafe.hall?.rect, ver = cafe.verandah?.rect, jet = cafe.jetty?.rect, ld = cafe.verandah?.loggiaDepth ?? 4.2;
      if (!inR([-30, -16, 30, 20], u, v)) return null;
      if (inR(jet, u, v, 0.1)) return v < ver[3] + 2.4 ? CF.jettySteps : CF.jetty;
      if (z !== null && z < (cafe.floorZ ?? 0) - 0.7 && !inR(cafe.court, u, v)) return null;   // under the deck (on the water)
      if (inR(ver, u, v)) return v < ld ? CF.loggia : CF.deck;
      if (inR(hall, u, v)) return CF.hall;
      if (hall && Math.abs(u) <= 2.9 && v >= hall[1] - 1.9 && v < hall[1]) return CF.entry;
      if (inR(cafe.court, u, v)) return CF.court;
      return null;
    };
    // Townscape places (promenade, Borgo, Thun garden, Kadamba grove, Birchwood park, cove): named paving polygons
    // >>> dream-gokul: Gokul's lane, aangan, ghat and interiors join the named surfaces
    const TS = [...(spec.dream.townscape?.surfaces || []), ...(spec.dream.vrindavan?.sanctuary?.surfaces || []), ...(spec.dream.stadium?.surfaces || []), ...(spec.dream.gokul?.surfaces || [])].filter((t) => SURFACE_DEFS[t.base] && Array.isArray(t.poly) && t.poly.length >= 3).map((t) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [px, py] of t.poly) { x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
      return { def: named(t.base, t.label), poly: t.poly, bb: [x0, y0, x1, y1] };
    });
    // <<< dream-gokul
    const townSurface = (x, y) => {
      for (let k = 0; k < TS.length; k++) {
        const t = TS[k], b = t.bb;
        if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
        const P = t.poly;
        let inside = false;
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
          if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside;
        }
        if (inside) return t.def;
      }
      return null;
    };
    surfaceAtDream = (x, y, z = null) => {
      if (cafe) {
        const cs = cafeSurface(x, y, z);
        if (cs) return cs;
      }
      if (TS.length) {
        const ts = townSurface(x, y);
        if (ts) return ts;
      }
      if (vr) {
        if (gh) {
          const dx = x - gh.center[0], dy = y - gh.center[1];
          const u = dx * ghC + dy * ghS, v = dy * ghC - dx * ghS;
          if (u >= -(gh.landLen || 8.5) - 0.3 && u <= (gh.waterLen || 3.2) + 0.3 && Math.abs(v) <= (gh.halfWidth || 9) + 0.3) return D.ghat;
        }
        const b = vr.bounds;
        if (b && x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) {
          if (md && Math.abs(x - md.center[0]) <= md.jagati[0] * 0.5 + 0.2 && Math.abs(y - md.center[1]) <= md.jagati[1] * 0.5 + 0.2) return D.temple;
          // the west stair up to the jagati
          if (md && x >= md.center[0] - md.jagati[0] * 0.5 - 3.4 && x <= md.center[0] && Math.abs(y - md.center[1]) <= (md.stairW || 6.4) * 0.5 + 0.2
            && z !== null && z > (vr.z ?? -0.18) + 0.12) return D.temple;
          if (kd && Math.abs(x - kd.center[0]) <= kd.half && Math.abs(y - kd.center[1]) <= kd.half) return D.kund;
          // slab paving sits a few centimetres proud of the levelled lawn pad
          return z !== null && z > (vr.z ?? -0.18) + 0.02 ? D.court : D.lawn;
        }
      }
      const s0 = surfaceAt(x, y, z);
      // the hero home's open roof (its storeys stand at 0, 3.6 and 7.2 m)
      if (s0 === SURFACE_DEFS.interior && z !== null && z > 6.8 && x >= heroHouse[0] && x <= heroHouse[2] && y >= heroHouse[1] && y <= heroHouse[3]) return D.roofTerrace;
      if (s0 === SURFACE_DEFS.interior && spec.heritage?.leelaPalace?.center && x >= 143.2 && x <= 157.4 && y >= 11.0 && y <= 41.0) return D.palaceHall;
      if (s0 === SURFACE_DEFS.stone) {
        if (taj && Math.hypot(x - taj.center[0], y - taj.center[1]) <= 46) {
          const dx = x - taj.center[0], dy = y - taj.center[1];
          const c = Math.cos(-(taj.yaw || 0)), sn = Math.sin(-(taj.yaw || 0));
          const lu = dx * c - dy * sn, lv = dx * sn + dy * c;
          const ib = Array.isArray(taj.islandBounds) && taj.islandBounds.length === 4 ? taj.islandBounds : [-14.2, -9.8, 17.6, 9.8];
          if (lu >= ib[0] - 0.5 && lu <= ib[2] + 1.8 && lv >= ib[1] - 0.5 && lv <= ib[3] + 0.5) return D.palaceMarble;
        }
        const lp = spec.heritage?.leelaPalace;
        if (lp?.center && x >= 134.5 && x <= lp.center[0] + 36.8 && y >= 4.2 && y <= lp.center[1] + 19.8) return D.palaceCourt;
      }
      return s0;
    };
  }

  return {
    groundZ: g, lakeWaterSD, extendedLakeSD, aareRiverSD, navigableWaterSD,
    landHeight, terrainMeshHeight, heightAt, sampleTerrainVertex, isWater, waterBodyAt, setFrozenLookup, setSantoriniRed, setCitySnow, isFrozenIceAt, isLiquidWaterAt,
    isInHeroPlot, swissSnowWeight, surfaceAt: surfaceAtDream || surfaceAt, SURFACE_DEFS,
    pebblePoly, pebbleBB, majorPonds, pocketPonds, extendedLakes, aareRivers,
    canals, rills, islands, penPoly, penBB, lakePoly, lakeBB,
  };
}

export function buildTerrain(viewer, spec, sampler, sharedUniforms = null) {
  const group = new THREE.Group();
  group.name = 'lake-city-terrain';
  const geometries = [];
  const materials = [];

  // ---- 1. Expanded Carved Inner Valley Mesh covering ALL twin lakes & Aare river channels ----
  const x0 = -392, x1 = 392, y0 = -364, y1 = 264;
  const nx = 262, ny = 212;
  const vCount = (nx + 1) * (ny + 1);
  const pos = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const col = new Float32Array(vCount * 3);
  const submerged = new Float32Array(vCount);
  const waterSD = new Float32Array(vCount);
  const waterW1 = new Float32Array(vCount * 4); // [lago-sereno, lago-thun, lago-brienz-bhojtal, surya-sarovar]
  const waterW2 = new Float32Array(vCount * 2); // [aare-rivers, ponds]
  const hk = spec.districts.hokkaidoHill;
  const koiPond = sampler.majorPonds.find((p) => p.id === 'forest-spring-pond');

  // Soft physically calibrated Provençal lavender, alpine rose, heather, sage & golden wildflower meadow palette (ZERO neon stripes!)
  const hkPalette = [
    calibratedRgb('#9b7aa6', 1.0, 0.14, 0.34), // soft Provençal lavender
    calibratedRgb('#b87892', 1.0, 0.16, 0.36), // muted alpine rose
    calibratedRgb('#c8a862', 1.0, 0.22, 0.42), // sunlit golden meadow clover
    calibratedRgb('#829064', 1.0, 0.14, 0.30), // sage herb foliage ribbon
    calibratedRgb('#a6728c', 1.0, 0.15, 0.34), // wild heather pink
    calibratedRgb('#8e84a8', 1.0, 0.14, 0.34), // alpine periwinkle
  ];

  const cGrassA = calibratedRgb('#557838', 1.0, 0.048, 0.24);
  const cGrassB = calibratedRgb('#6c8f43', 1.0, 0.065, 0.28);
  const cPastureGold = calibratedRgb('#7b9248', 1.0, 0.10, 0.28);
  const cMeadowDark = calibratedRgb('#3c6230', 1.0, 0.042, 0.15);
  const cKnollRock = calibratedRgb('#7c7d76', 1.0, 0.15, 0.28);
  const cMoss = calibratedRgb('#3f6231', 1.0, 0.042, 0.16);
  const cAlpineSlope = calibratedRgb('#365c36', 1.0, 0.038, 0.15);
  // Natural weathered river limestone, sand, gravel & mossy silt (linear Y in [0.04, 0.36] — Beer-Lambert water optics create the turquoise/emerald!)
  const cShallow = calibratedRgb('#9c9178', 1.0, 0.22, 0.35);
  const cDeep = calibratedRgb('#434742', 1.0, 0.055, 0.095);
  const cAareSilt = calibratedRgb('#929388', 1.0, 0.22, 0.34);
  const cKoiBed = calibratedRgb('#7b765c', 1.0, 0.14, 0.26);
  const cSlate = calibratedRgb('#474c41', 1.0, 0.055, 0.10);
  const cPebble = calibratedRgb('#a29b8e', 1.0, 0.26, 0.36);
  const cFallen = calibratedRgb('#8a8c44', 1.0, 0.08, 0.32);

  const vSample = { z: 0, sdL: 28, sdExt: 8, sdAare: 8, bestWaterSD: 6, localWZ: null, bodyIdx: -1 };
  // >>> dream-snow-range: Dream keeps its snow on the range; the flat valley floor beside the cricket ground stays green
  const dreamValleyGreen = Boolean(spec.dream?.enabled);
  // <<< dream-snow-range
  for (let iy = 0; iy <= ny; iy++) {
    const fy = iy / ny;
    const y = y0 + (y1 - y0) * fy;
    for (let ix = 0; ix <= nx; ix++) {
      const fx = ix / nx;
      const x = x0 + (x1 - x0) * fx;
      const sv = sampler.sampleTerrainVertex ? sampler.sampleTerrainVertex(x, y, vSample) : null;
      const z = sv ? sv.z : sampler.heightAt(x, y);
      const idx = iy * (nx + 1) + ix;
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = z;
      pos[idx * 3 + 2] = -y;
      uv[idx * 2] = x / 3.4;
      uv[idx * 2 + 1] = y / 3.4;

      const m = fbm2(x * 0.042 + 11, y * 0.042 - 7, 3);
      const fine = noise2(x * 0.28, y * 0.28);
      let r = cGrassA[0] * (1 - m) + cGrassB[0] * m;
      let g = cGrassA[1] * (1 - m) + cGrassB[1] * m;
      let b = cGrassA[2] * (1 - m) + cGrassB[2] * m;

      // Dappled monsoon moss in Bosco Smeraldo forest sanctuary & outer flanks
      const forestMix = smoothstep(72, 112, y) * 0.56 + smoothstep(145, 220, Math.abs(x)) * 0.28;
      if (forestMix > 0.01) {
        const k = Math.min(0.72, forestMix * (0.65 + 0.5 * fine));
        r = r * (1 - k) + cMoss[0] * k;
        g = g * (1 - k) + cMoss[1] * k;
        b = b * (1 - k) + cMoss[2] * k;
      }

      // Rich multi-biome outer alpine valley meadow variation (golden pastures, deep spruce shade & limestone knolls!)
      const outerV = Math.max(smoothstep(126, 178, Math.abs(x)), smoothstep(-132, -172, y), smoothstep(108, 152, y));
      if (outerV > 0.01) {
        const biomeN = fbm2(x * 0.011 - 3.4, y * 0.011 + 5.1, 3);
        const sunPasture = smoothstep(0.46, 0.78, biomeN) * outerV * 0.65;
        const deepGlade = (1 - smoothstep(0.24, 0.50, biomeN)) * outerV * 0.58;
        r = r * (1 - sunPasture) + cPastureGold[0] * sunPasture;
        g = g * (1 - sunPasture) + cPastureGold[1] * sunPasture;
        b = b * (1 - sunPasture) + cPastureGold[2] * sunPasture;
        r = r * (1 - deepGlade) + cMeadowDark[0] * deepGlade;
        g = g * (1 - deepGlade) + cMeadowDark[1] * deepGlade;
        b = b * (1 - deepGlade) + cMeadowDark[2] * deepGlade;
        // Subtle exposed grey limestone ledges on crests of rolling outer moraine knolls
        const rockCrest = smoothstep(2.2, 5.2, z) * smoothstep(0.55, 0.85, fine) * outerV * 0.45;
        if (rockCrest > 0.01) {
          r = r * (1 - rockCrest) + cKnollRock[0] * rockCrest;
          g = g * (1 - rockCrest) + cKnollRock[1] * rockCrest;
          b = b * (1 - rockCrest) + cKnollRock[2] * rockCrest;
        }
      }

      // Deeper emerald pine-meadow gradient climbing outer foothills
      if (z > 3.2) {
        const sk = smoothstep(3.2, 20.0, z) * (0.55 + 0.45 * fine);
        r = r * (1 - sk) + cAlpineSlope[0] * sk;
        g = g * (1 - sk) + cAlpineSlope[1] * sk;
        b = b * (1 - sk) + cAlpineSlope[2] * sk;
      }

      // Organic fallen-leaf flecks near lawns & Viale Verde + warm Kyoto Autumn Maple carpet along east-loop-connector!
      if (fine > 0.84 && y > -18 && y < 78 && Math.abs(x) < 160) {
        const k = (fine - 0.84) * 1.4;
        r = r * (1 - k) + cFallen[0] * k;
        g = g * (1 - k) + cFallen[1] * k;
        b = b * (1 - k) + cFallen[2] * k;
      }
      if (x > 122 && x < 148 && y > -24 && y < 44 && !(x > 134.8 && y > 4.5)) {
        const autMask = smoothstep(122, 130, x) * (1 - smoothstep(142, 148, x))
          * smoothstep(-24, -14, y) * (1 - smoothstep(34, 44, y));
        const lf = fbm2(x * 0.22 + 3.1, y * 0.22 - 4.7, 3);
        const kAut = autMask * smoothstep(0.26, 0.74, lf) * 0.62;
        if (kAut > 0.01) {
          // Calibrated fallen crimson & golden Japanese maple leaves on the grass verge
          const crA = fine > 0.5 ? 0.38 : 0.44;
          const cgA = fine > 0.5 ? 0.14 : 0.24;
          const cbA = fine > 0.5 ? 0.05 : 0.06;
          r = r * (1 - kAut) + crA * kAut;
          g = g * (1 - kAut) + cgA * kAut;
          b = b * (1 - kAut) + cbA * kAut;
        }
      }

      // Dense Swiss Alpine Snowfields closer to the mountains (calibrated non-clipping matte snow + cool shadow drift!)
      const swSnow = sampler.swissSnowWeight ? sampler.swissSnowWeight(x, y) : 0;
      if (swSnow > 0.01) {
        const drift = 0.5 + 0.5 * fbm2(x * 0.065 + 7.2, y * 0.065 - 4.1, 3);
        let snowK = smoothstep(0.06, 0.62, swSnow + (drift - 0.5) * 0.22);
        if (dreamValleyGreen) snowK *= smoothstep(48.0, 72.0, z + (drift - 0.5) * 6.0);   // >>> dream-snow-range <<<
        // Subtle natural snowdrift mound height (+0..0.28 m) strictly on outer mountain slopes above villa terraces
        if (snowK > 0.2 && z > 1.8) {
          pos[idx * 3 + 1] = z + snowK * (0.08 + 0.20 * drift);
        }
        const sR = 0.72 + 0.09 * drift;
        const sG = 0.76 + 0.08 * drift;
        const sB = 0.81 + 0.07 * drift;
        r = r * (1 - snowK) + sR * snowK;
        g = g * (1 - snowK) + sG * snowK;
        b = b * (1 - snowK) + sB * snowK;
      }

      // Hokkaido Organic Curved Botanical Wildflower Hillside (soft elliptical contour blending into grass — zero neon striped rectangle!)
      if (x > hk.x0 - 8 && x < hk.x1 + 8 && y > hk.y0 - 6 && y < hk.y1 + 6 && Math.abs(x - hk.stairX) > 2.2) {
        const hcx = (hk.x0 + hk.x1) * 0.5;
        const hcy = (hk.y0 + hk.y1) * 0.5;
        const hrx = (hk.x1 - hk.x0) * 0.52;
        const hry = (hk.y1 - hk.y0) * 0.52;
        const hWarp = (fbm2(x * 0.042 + 1.4, y * 0.042 - 2.1, 2) - 0.5) * 0.24;
        const hR = Math.hypot((x - hcx) / hrx, (y - hcy) / hry) + hWarp;
        const edge = 1 - smoothstep(0.45, 1.05, hR);
        if (edge > 0.01) {
          const wave = Math.sin((x - hk.x0) * 0.095) * 3.8 + (fbm2(x * 0.06, y * 0.06, 2) - 0.5) * 4.5;
          const bandPos = Math.max(0, ((y + wave - hk.y0) / Math.max(1, hk.y1 - hk.y0)) * hkPalette.length);
          const bi = Math.max(0, Math.min(hkPalette.length - 1, Math.floor(bandPos)));
          const bj = Math.min(hkPalette.length - 1, bi + 1);
          const bt = smoothstep(0.55, 1.0, bandPos - bi);
          const fc = hkPalette[bi], fc2 = hkPalette[bj];
          const meadowMix = 0.28 + 0.24 * fine; // natural green foliage dappled through wildflower beds!
          const k = edge * (1 - meadowMix);
          r = r * (1 - k) + (fc[0] * (1 - bt) + fc2[0] * bt) * k;
          g = g * (1 - k) + (fc[1] * (1 - bt) + fc2[1] * bt) * k;
          b = b * (1 - k) + (fc[2] * (1 - bt) + fc2[2] * bt) * k;
        }
      }

      // Submerged lake, Aare river & pond beds + exact local water-level delta & owning water-body weights (reused from single-pass sampler!)
      const W_THRESH = 6.0;
      let sdL, sdExt, sdAare, bestWaterSD, localWZ, bodyIdx;
      if (sv) {
        sdL = sv.sdL;
        sdExt = sv.sdExt;
        sdAare = sv.sdAare;
        bestWaterSD = sv.bestWaterSD;
        localWZ = sv.localWZ;
        bodyIdx = sv.bodyIdx;
      } else {
        sdL = sampler.lakeWaterSD(x, y);
        sdExt = 8.0;
        let extBodyIdx = -1;
        for (let ei = 0; ei < sampler.extendedLakes.length; ei++) {
          const lk = sampler.extendedLakes[ei];
          const sde = signedDistPoly(x, y, lk.polygon, lk.bb, 8.0);
          if (sde < sdExt) {
            sdExt = sde;
            extBodyIdx = lk.id === 'lago-thun' ? 1 : lk.id === 'lago-brienz-bhojtal' ? 2 : 3;
          }
        }
        sdAare = sampler.aareRiverSD(x, y, 8.0);
        bestWaterSD = W_THRESH;
        localWZ = null;
        bodyIdx = -1;
        if (sdL < bestWaterSD) { bestWaterSD = sdL; localWZ = spec.lake.waterZ; bodyIdx = 0; }
        if (sdExt < bestWaterSD) { bestWaterSD = sdExt; localWZ = spec.lake.waterZ; bodyIdx = extBodyIdx; }
        if (sdAare < bestWaterSD) { bestWaterSD = sdAare; localWZ = spec.lake.waterZ; bodyIdx = 4; }
        for (let pi = 0; pi < sampler.majorPonds.length; pi++) {
          const mp = sampler.majorPonds[pi];
          const sdp = signedDistPoly(x, y, mp.polygon, mp.bb, 8.0);
          if (sdp < bestWaterSD) { bestWaterSD = sdp; localWZ = mp.waterZ; bodyIdx = 5; }
        }
        for (let pi = 0; pi < sampler.pocketPonds.length; pi++) {
          const pp = sampler.pocketPonds[pi];
          const sdp = signedDistPoly(x, y, pp.polygon, pp.bb, 8.0);
          if (sdp < bestWaterSD) { bestWaterSD = sdp; localWZ = pp.waterZ; bodyIdx = 5; }
        }
        for (let ci = 0; ci < sampler.canals.length; ci++) {
          const c = sampler.canals[ci];
          const hw = c.width * 0.5;
          const dc = distToPolyline(x, y, c.points, c.bb, hw + 8.0) - hw;
          if (dc < bestWaterSD) {
            bestWaterSD = dc;
            localWZ = (typeof c.upperWaterZ === 'number' && typeof c.weirY === 'number' && y > c.weirY)
              ? c.upperWaterZ
              : c.waterZ;
            bodyIdx = 5;
          }
        }
        for (let ri = 0; ri < sampler.rills.length; ri++) {
          const rll = sampler.rills[ri];
          const hw = rll.width * 0.5;
          const dr = distToPolyline(x, y, rll.points, rll.bb, hw + 8.0) - hw;
          if (dr < Math.min(bestWaterSD, 2.2)) { bestWaterSD = dr; localWZ = sampler.landHeight(x, y) - 0.18; bodyIdx = 5; }
        }
      }
      // Positive = underwater depth (m); [-0.34..0] = wet shore transition rim; -3.0 = dry land far from water
      submerged[idx] = (localWZ !== null && bestWaterSD < W_THRESH) ? (localWZ - z) : -3.0;
      waterSD[idx] = Math.max(-6.0, Math.min(6.0, bestWaterSD));
      if (bodyIdx >= 0 && bodyIdx < 4) waterW1[idx * 4 + bodyIdx] = 1.0;
      else if (bodyIdx === 4) waterW2[idx * 2] = 1.0;
      else if (bodyIdx === 5) waterW2[idx * 2 + 1] = 1.0;

      if (sdAare < 2.2) {
        const sub = smoothstep(2.2, -1.6, sdAare);
        r = r * (1 - sub) + cAareSilt[0] * sub;
        g = g * (1 - sub) + cAareSilt[1] * sub;
        b = b * (1 - sub) + cAareSilt[2] * sub;
      } else if (sdL < 1.2) {
        const sub = smoothstep(1.2, -1.2, sdL);
        const inPeb = signedDistPoly(x, y, sampler.pebblePoly, sampler.pebbleBB, 3) < 1.5;
        const deep = smoothstep(-2.5, -14.0, sdL);
        const bedC = inPeb ? cPebble : [
          cShallow[0] * (1 - deep) + cDeep[0] * deep,
          cShallow[1] * (1 - deep) + cDeep[1] * deep,
          cShallow[2] * (1 - deep) + cDeep[2] * deep,
        ];
        r = r * (1 - sub) + bedC[0] * sub;
        g = g * (1 - sub) + bedC[1] * sub;
        b = b * (1 - sub) + bedC[2] * sub;
      } else if (sdExt < 2.5) {
        const sub = smoothstep(2.5, -1.8, sdExt);
        const deep = smoothstep(-2.5, -18.0, sdExt);
        r = r * (1 - sub) + (cShallow[0] * (1 - deep) + cDeep[0] * deep) * sub;
        g = g * (1 - sub) + (cShallow[1] * (1 - deep) + cDeep[1] * deep) * sub;
        b = b * (1 - sub) + (cShallow[2] * (1 - deep) + cDeep[2] * deep) * sub;
      } else if (koiPond && signedDistPoly(x, y, koiPond.polygon, koiPond.bb, 2.0) < 1.2) {
        const sub = smoothstep(1.2, -1.6, signedDistPoly(x, y, koiPond.polygon, koiPond.bb, 2.0));
        const grav = 0.88 + 0.24 * fine;
        r = r * (1 - sub) + cKoiBed[0] * grav * sub;
        g = g * (1 - sub) + cKoiBed[1] * grav * sub;
        b = b * (1 - sub) + cKoiBed[2] * grav * sub;
      } else if (z < sampler.landHeight(x, y) - 0.16) {
        const sub = smoothstep(0.14, 0.55, sampler.landHeight(x, y) - z);
        r = r * (1 - sub) + cSlate[0] * sub;
        g = g * (1 - sub) + cSlate[1] * sub;
        b = b * (1 - sub) + cSlate[2] * sub;
      }

      col[idx * 3] = r; col[idx * 3 + 1] = g; col[idx * 3 + 2] = b;
    }
  }

  const indices = new Uint32Array(nx * ny * 6);
  let p = 0;
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iy * (nx + 1) + ix;
      const b = a + 1;
      const c = a + (nx + 1);
      const d = c + 1;
      indices[p++] = a; indices[p++] = b; indices[p++] = d;
      indices[p++] = a; indices[p++] = d; indices[p++] = c;
    }
  }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  terrainGeo.setAttribute('aSubmerged', new THREE.BufferAttribute(submerged, 1));
  terrainGeo.setAttribute('aWaterSD', new THREE.BufferAttribute(waterSD, 1));
  terrainGeo.setAttribute('aWaterW1', new THREE.BufferAttribute(waterW1, 4));
  terrainGeo.setAttribute('aWaterW2', new THREE.BufferAttribute(waterW2, 2));
  terrainGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  terrainGeo.computeVertexNormals();
  geometries.push(terrainGeo);

  // Neutral pooled grass texture avoids albedo squaring (vertexColors carry exact linear reflectance!)
  const grassTex = getNeutralTex(viewer, 'grass');
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: grassTex?.map || null,
    normalMap: grassTex?.normalMap || null,
    roughnessMap: grassTex?.roughnessMap || null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.78,
  });
  // World-space natural wet shoreline rim (0..0.34 m) & procedural Voronoi river-pebble / rippled-sand / mossy submerged bed!
  // Uses exact per-vertex aSubmerged = localWaterZ - z so lakes (-1.35), lower ponds (-1.08), AND elevated Koi pond (+0.28) match identically.
  const terrRainUniform = sharedUniforms?.uWet || sharedUniforms?.uRain || { value: 0 };
  const terrCitySnowUniform = sharedUniforms?.uCitySnow || { value: 0 };
  const terrFreezeUniforms = {
    uLakeFreeze: { value: 0 },
    uOuterFreeze: { value: new THREE.Vector4(0, 0, 0, 0) }, // [lago-thun, lago-brienz-bhojtal, surya-sarovar, aare-rivers]
    uPondFreeze: { value: 0 },
    uLakeWaterZ: { value: spec.lake.waterZ },
    uFrostSnowCol: { value: new THREE.Vector3(0.82, 0.85, 0.89) },
  };
  chainCompile(terrainMat, 'vlc-terr-bed-v4', (shader) => {
    shader.uniforms.uTerrRain = terrRainUniform;
    shader.uniforms.uTerrCitySnow = terrCitySnowUniform;
    shader.uniforms.uLakeFreeze = terrFreezeUniforms.uLakeFreeze;
    shader.uniforms.uOuterFreeze = terrFreezeUniforms.uOuterFreeze;
    shader.uniforms.uPondFreeze = terrFreezeUniforms.uPondFreeze;
    shader.uniforms.uLakeWaterZ = terrFreezeUniforms.uLakeWaterZ;
    shader.uniforms.uFrostSnowCol = terrFreezeUniforms.uFrostSnowCol;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aSubmerged;
attribute float aWaterSD;
attribute vec4 aWaterW1;
attribute vec2 aWaterW2;
varying vec3 vTerrWP;
varying float vSubDepth;
varying float vWaterSD;
varying vec4 vWaterW1;
varying vec2 vWaterW2;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vTerrWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
vSubDepth = aSubmerged;
vWaterSD = aWaterSD;
vWaterW1 = aWaterW1;
vWaterW2 = aWaterW2;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTerrRain;
uniform float uTerrCitySnow;
uniform float uLakeFreeze;
uniform vec4 uOuterFreeze;
uniform float uPondFreeze;
uniform float uLakeWaterZ;
uniform vec3 uFrostSnowCol;
varying vec3 vTerrWP;
varying float vSubDepth;
varying float vWaterSD;
varying vec4 vWaterW1;
varying vec2 vWaterW2;
float _th2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 _th22(vec2 p) {
  return vec2(_th2(p), _th2(p + vec2(37.1, 17.3)));
}
float _tn2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(_th2(i), _th2(i + vec2(1.0, 0.0)), u.x),
             mix(_th2(i + vec2(0.0, 1.0)), _th2(i + vec2(1.0, 1.0)), u.x), u.y);
}
// Fast 2D Voronoi river-pebble & cobble field -> returns (centerDist, edgeBorder, cellRnd)
vec3 _tVor(vec2 p) {
  vec2 n = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0, cid = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = _th22(n + g) * 0.78 + 0.11;
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; cid = _th2(n + g + 13.7); }
      else if (d < d2) { d2 = d; }
    }
  }
  return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), cid);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float _tWetRim = 0.0;
float _tSubBed = 0.0;
float _tBedRelief = 0.0;
float _tFrost = 0.0;
float _tCitySn = 0.0;
float _tFrostSd = -3.0;
float _tShoreGrain = 0.5;
{
  float _shoreN = _tn2(vTerrWP.xz * 1.35) * 0.65 + _tn2(vTerrWP.xz * 3.8 + 4.1) * 0.35;
  _tShoreGrain = _shoreN;
  float _bankN = _tn2(vTerrWP.xz * 0.42 - 3.7) * 0.60 + _shoreN * 0.40;
  float _sd = vSubDepth + (_shoreN - 0.5) * 0.085;
  _tFrostSd = _sd;
  float _rimSpan = 0.34 + uTerrRain * 0.12;
  _tWetRim = smoothstep(-_rimSpan, 0.03, _sd);
  _tSubBed = smoothstep(-0.04, 0.16, _sd);
  // Natural sloping lakeside bank verge (-0.82..-0.20 m near water; untouched on dry lawns where vSubDepth == -3.0!)
  float _bankVerge = smoothstep(-0.88, -0.22, vSubDepth + (_bankN - 0.5) * 0.16) * (1.0 - _tSubBed);
  if (_bankVerge > 0.004) {
    vec3 _sedgeEarth = mix(vec3(0.082, 0.105, 0.048), vec3(0.145, 0.128, 0.092), smoothstep(0.32, 0.78, _bankN));
    diffuseColor.rgb = mix(diffuseColor.rgb, _sedgeEarth, _bankVerge * 0.62);
  }
  if (_tWetRim > 0.002) {
    vec2 bp = vTerrWP.xz;
    vec3 cob = _tVor(bp * 2.75);
    vec3 grv = _tVor(bp * 6.8 + vec2(5.2, -3.1));
    float cobDome = smoothstep(0.03, 0.24, cob.y) * (1.0 - smoothstep(0.28, 0.66, cob.x));
    float grvDome = smoothstep(0.03, 0.22, grv.y) * (1.0 - smoothstep(0.30, 0.68, grv.x));
    float sandRip = sin(bp.x * 4.8 + bp.y * 2.9 + _tn2(bp * 1.15) * 3.6) * 0.5 + 0.5;
    float mossPatch = smoothstep(0.46, 0.80, _tn2(bp * 0.52 + 8.7)) * (1.0 - smoothstep(0.85, 2.4, max(0.0, _sd)));
    float pebMix = smoothstep(0.28, 0.72, _tn2(bp * 0.36 - 2.4));

    // Natural weathered alpine cobble, gravel, rippled sand & mossy river silt
    vec3 stoneTint = mix(vec3(0.14, 0.14, 0.13), vec3(0.30, 0.28, 0.24), cob.z);
    vec3 gravelTint = mix(vec3(0.12, 0.12, 0.11), vec3(0.26, 0.24, 0.20), grv.z);
    vec3 sandCol = mix(vec3(0.16, 0.15, 0.12), vec3(0.27, 0.25, 0.20), sandRip);
    vec3 pebCol = mix(sandCol * 0.68, stoneTint, cobDome * 0.78);
    pebCol = mix(pebCol, gravelTint, grvDome * 0.45 * (1.0 - cobDome * 0.6));
    vec3 bedBase = mix(sandCol, pebCol, mix(0.38, 0.84, pebMix));
    bedBase = mix(bedBase, vec3(0.075, 0.115, 0.055) * (0.78 + 0.44 * _shoreN), mossPatch * 0.55);

    // Modulate by calibrated vertex bed luminance so shallow shelves, Koi gravel & deep silt keep distinct character
    #ifdef USE_COLOR
      float vLum = clamp(dot(vColor.rgb, vec3(0.2126, 0.7152, 0.0722)) * 4.2, 0.42, 1.35);
      bedBase *= vLum;
    #endif

    // 0..34 cm shore band: seamless transition from bank verge into damp pebble & wet earth rim
    float rimBlend = _tWetRim * (1.0 - _tSubBed * 0.35);
    vec3 wetEarth = mix(vec3(0.095, 0.088, 0.072), pebCol * 0.80, 0.48 + 0.32 * _shoreN);
    diffuseColor.rgb = mix(diffuseColor.rgb, wetEarth, rimBlend * 0.80);
    // Wet capillary darkening along splash rim (0.55x)
    diffuseColor.rgb *= mix(1.0, 0.55, _tWetRim * (1.0 - _tSubBed * 0.72));
    // Full submerged pebbled/sandy/mossy lake & pond floor (replaces grass texture completely!)
    diffuseColor.rgb = mix(diffuseColor.rgb, bedBase, _tSubBed);

    float _tLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    if (_tLum < 0.032) diffuseColor.rgb *= (0.032 / max(_tLum, 1e-4));
    _tBedRelief = mix(sandRip * 0.35, cobDome * 0.75 + grvDome * 0.35, pebMix) * _tWetRim;
  }
  // Winter glacier frost apron over shallow submerged/wet-rim shelf beside frozen lakes, islands & embankments (0.0 in liquid mode!)
  float _anyFreeze = max(uLakeFreeze, max(uPondFreeze, max(max(uOuterFreeze.x, uOuterFreeze.y), max(uOuterFreeze.z, uOuterFreeze.w))));
  if (_anyFreeze > 0.01 && (_sd > -0.35 || vWaterSD < 0.32)) {
    // Exact per-vertex water-body routing (zero AABB leakage into liquid Aare river mouths or canals!)
    float _wSum = vWaterW1.x + vWaterW1.y + vWaterW1.z + vWaterW1.w + vWaterW2.x + vWaterW2.y;
    float _locF = _wSum > 1e-4
      ? (vWaterW1.x * uLakeFreeze + vWaterW1.y * uOuterFreeze.x + vWaterW1.z * uOuterFreeze.y + vWaterW1.w * uOuterFreeze.z + vWaterW2.x * uOuterFreeze.w + vWaterW2.y * uPondFreeze) / _wSum
      : 0.0;
    if (_locF > 0.01) {
      // Outside vertical stone embankments (vWaterSD <= 0.05), seal the full protruding 3 m grid shelf up to waterZ + 0.44 m;
      // on natural sloping beaches (vWaterSD > 0.32), keep a soft organic rim ending at waterZ + 0.35 m without touching dry lawns!
      float _embMask = 1.0 - smoothstep(-0.08, 0.32, vWaterSD);
      float _frostLow = mix(-0.35, -0.62, _embMask);
      float _frostHigh = mix(-0.14, -0.44, _embMask);
      float _frostEdge = smoothstep(_frostLow, _frostHigh, _sd);
      float _frostDeep = 1.0 - smoothstep(0.55, 1.15, _sd);
      _tFrost = clamp(_locF * _frostEdge * _frostDeep, 0.0, 1.0);
      if (_tFrost > 0.002) {
        vec3 _snowAlb = clamp(vec3(0.76, 0.80, 0.85) * (0.96 + 0.06 * _shoreN), vec3(0.0), vec3(0.84));
        diffuseColor.rgb = mix(diffuseColor.rgb, _snowAlb, _tFrost);
      }
    }
  }
  // Full-City Winter Snow Mode: blankets ALL dry valley meadows, gardens, hills & slopes in sculpted powder snow!
  if (uTerrCitySnow > 0.01) {
    float _dryLand = 1.0 - smoothstep(-0.08, 0.14, _sd);
    float _snDrift = _tn2(vTerrWP.xz * 0.055 + vec2(3.2, -1.9)) * 0.56 + _tn2(vTerrWP.xz * 0.24 - vec2(1.7, 5.1)) * 0.30 + _shoreN * 0.14;
    _tCitySn = clamp(uTerrCitySnow * _dryLand * (0.90 + 0.10 * _snDrift), 0.0, 0.97);
    if (_tCitySn > 0.004) {
      vec3 _citySnowAlb = clamp(vec3(0.76, 0.80, 0.84) * (0.94 + 0.08 * _snDrift), vec3(0.0), vec3(0.835));
      diffuseColor.rgb = mix(diffuseColor.rgb, _citySnowAlb, _tCitySn);
    }
  }
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (_tWetRim > 0.002) {
  // Above-water damp splash rim (~0.24) transitioning cleanly to matte submerged underwater cobble (~0.94):
  // underwater stones have no air-water interface (IOR 1.5/1.333 ~ 1.12), eliminating fake underwater sun glitter!
  float _tTargetR = mix(0.24, 0.94, _tSubBed);
  roughnessFactor = mix(roughnessFactor, _tTargetR, _tWetRim * (1.0 - max(_tFrost, _tCitySn)));
}
if (_tFrost > 0.002) {
  // Matte crisp winter snow (roughness 0.86, zero glossy wet sheen!)
  roughnessFactor = mix(roughnessFactor, 0.86, _tFrost);
}
if (_tCitySn > 0.004) {
  roughnessFactor = mix(roughnessFactor, 0.86, _tCitySn);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 _tdpx = dFdx(vViewPosition);
  vec3 _tdpy = dFdy(vViewPosition);
  float _tdhx = dFdx(_tBedRelief);
  float _tdhy = dFdy(_tBedRelief);
  float _anySn = max(_tFrost, _tCitySn);
  if (_tWetRim > 0.02 || _anySn > 0.02) {
    // Suppress grass blade normalMap underwater & under winter snow blanket, applying Mikkelsen cobble relief only when thawed!
    float _flatAmt = max(_tSubBed * 0.86, _anySn * 0.88);
    vec3 _tBaseN = normalize(mix(normal, nonPerturbedNormal, _flatAmt));
    if (_tFrost > 0.01) {
      vec3 _upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      _tBaseN = normalize(mix(_tBaseN, _upV, _tFrost * 0.92));
    }
    vec3 _tr1 = cross(_tdpy, _tBaseN);
    vec3 _tr2 = cross(_tBaseN, _tdpx);
    float _tdet = dot(_tdpx, _tr1);
    float _tdFade = (1.0 - smoothstep(16.0, 56.0, length(vViewPosition))) * (1.0 - _anySn);
    if (abs(_tdet) > 1e-6 && _tdFade > 0.01) {
      vec3 _tSurfGrad = sign(_tdet) * (_tdhx * _tr1 + _tdhy * _tr2);
      float _tRelScale = mix(0.28, 0.08, _tSubBed);
      vec3 _tPert = normalize(abs(_tdet) * _tBaseN - _tSurfGrad * (_tRelScale * _tdFade));
      if (all(equal(_tPert, _tPert))) normal = normalize(mix(_tBaseN, _tPert, _tWetRim * 0.72));
    } else {
      normal = _tBaseN;
    }
  }
}`)
      .replace('#include <opaque_fragment>', `{
  if (_tFrost > 0.002) {
    // Match LAKE_FRAG exact shore snow radiance across Day/Golden/Sunset/Dusk/Night/Aurora (zero seam!),
    // preserving soft wall-contact grounding AND warm Activa headlight / lantern pools!
    vec3 _targetSnow = uFrostSnowCol * (0.96 + 0.06 * _tShoreGrain);
    float _wallAO = mix(1.0, 0.89, smoothstep(-0.08, -0.42, _tFrostSd));
    vec3 _extraLight = max(vec3(0.0), outgoingLight - _targetSnow);
    outgoingLight = mix(outgoingLight, _targetSnow * _wallAO + _extraLight * 0.65, _tFrost);
  }
}
#include <opaque_fragment>`);
  });
  // >>> dream-cricket-far: Dream Lake City only. The cricket ground's turf mesh is drawn near by only; from the city
  // and the air the levelled terrain under it carries the same mown stripes, square, pitch, 30-yard circle and
  // boundary, so the oval still reads as a cricket ground (no draw, no texture, no vertex data).
  const dreamCk = spec.dream?.enabled && spec.dream.stadium?.center ? spec.dream.stadium : null;
  if (dreamCk) {
    const f = (v) => Number(v).toFixed(3);
    const B = dreamCk.boundary || {}, P = dreamCk.pitch || {};
    const rx = B.rx ?? 64, ry = B.ry ?? 48, fo = B.fenceOffset ?? 3.3;
    chainCompile(terrainMat, 'dream-cricket-far-v2', (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `{
  vec2 _ck = vec2(vTerrWP.x, -vTerrWP.z) - vec2(${f(dreamCk.center[0])}, ${f(dreamCk.center[1])});
  float _ckE = length(_ck / vec2(${f(rx + fo)}, ${f(ry + fo)}));
  if (_ckE < 1.0 && vTerrWP.y < ${f((dreamCk.fieldZ ?? 1.6) + 0.6)}) {
    vec2 _cfw = fwidth(_ck);
    float _cpx = max(max(_cfw.x, _cfw.y), 1e-3);
    vec3 _cc = vec3(0.064, 0.215, 0.028) * (0.94 + 0.1 * _tn2(_ck * 0.07 + 3.1));
    float _cs = clamp((abs(fract(_ck.y / ${f(2 * (dreamCk.mowing?.stripe ?? 6.4))}) - 0.5) - 0.25) / max(_cfw.y / ${f(dreamCk.mowing?.stripe ?? 6.4)}, 1e-3), -1.0, 1.0);
    _cc *= 1.0 + 0.1 * _cs;
    float _ax = abs(_ck.x), _ay = abs(_ck.y);
    float _sq = (1.0 - smoothstep(${f((P.squareLength ?? 30) / 2)}, ${f((P.squareLength ?? 30) / 2 + 0.4)}, _ax)) * (1.0 - smoothstep(${f((P.strips ?? 7) * (P.width ?? 3.05) / 2)}, ${f((P.strips ?? 7) * (P.width ?? 3.05) / 2 + 0.3)}, _ay));
    _cc = mix(_cc, _cc * vec3(1.1, 1.12, 0.86), _sq);
    float _pw = ${f((P.width ?? 3.05) / 2)};
    float _pi = (1.0 - smoothstep(_pw - _cpx, _pw + _cpx, _ay)) * (1.0 - smoothstep(${f((P.length ?? 20.12) / 2 + 2.6)}, ${f((P.length ?? 20.12) / 2 + 2.9)}, _ax));
    _cc = mix(_cc, vec3(0.5, 0.37, 0.19), _pi);
    // 30-yard circle and the rope: painted lines thinner than a pixel fade to their coverage instead of shimmering
    float _hl = ${f((P.length ?? 20.12) / 2)}, _cr = ${f(dreamCk.innerCircle?.radius ?? 27.43)};
    float _d30 = _ax <= _hl ? abs(_ay - _cr) : abs(length(vec2(_ax - _hl, _ay)) - _cr);
    float _l30 = clamp(0.09 / _cpx, 0.0, 1.0) * (1.0 - smoothstep(0.045, 0.045 + _cpx, _d30)) * 0.55;
    float _dR = abs(length(_ck / vec2(${f(rx)}, ${f(ry)})) - 1.0) * ${f((rx + ry) / 2)};
    float _lR = clamp(0.5 / _cpx, 0.0, 1.0) * (1.0 - smoothstep(0.25, 0.25 + _cpx, _dR));
    _cc = mix(_cc, vec3(0.8, 0.8, 0.76), max(_l30, _lR));
    // the playing oval is a snow-free zone: groundstaff keep the outfield green even in Glacier Winter
    float _ckIn = 1.0 - smoothstep(0.985, 1.0, _ckE);
    _tCitySn *= 1.0 - _ckIn;
    diffuseColor.rgb = mix(diffuseColor.rgb, _cc, _ckIn);
  }
}
#include <roughnessmap_fragment>`);
    });
  }
  // <<< dream-cricket-far
  // >>> dream-veg: Dream Lake City's lawn surface (tone patches, blade grain and bump, mowing stripes; dream-city/veg-lawn.js)
  if (spec.dream?.enabled) patchDreamLawnGround(terrainMat, dreamGrassZones(spec.dream), { stadium: spec.dream.stadium });
  // <<< dream-veg
  materials.push(terrainMat);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  terrainMesh.name = 'vlc-valley-terrain';
  group.add(terrainMesh);

  // ---- 2. Stepped Honed-Limestone Embankments (Lago Sereno, Peninsula, Islands & Formal Pond Rims) ----
  const embB = makeBucket();
  const embWZ = [];
  const cStone = rgb('#d8d0c2');
  const cStoneDark = rgb('#a39b8e');
  const cCap = rgb('#ece5d8');

  const addEmbankmentRing = (poly, zTop, zBot, skipFn = null, flip = false, localWaterZ = spec.lake.waterZ) => {
    const startVert = embB.pos.length / 3;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5;
      if (skipFn && skipFn(mx, my)) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      let nx0 = dy / len, ny0 = -dx / len;
      if (flip) { nx0 = -nx0; ny0 = -ny0; }
      const p0 = [a[0], a[1], zBot], p1 = [b[0], b[1], zBot];
      const p2 = [b[0], b[1], zTop], p3 = [a[0], a[1], zTop];
      if (!flip) {
        pushQuad(embB, p0, p1, p2, p3, [nx0, ny0, 0], [0, 0], [len * 0.5, 0], [len * 0.5, 0.8], [0, 0.8], cStoneDark, cStoneDark, cStone, cStone);
      } else {
        pushQuad(embB, p1, p0, p3, p2, [nx0, ny0, 0], [0, 0], [len * 0.5, 0], [len * 0.5, 0.8], [0, 0.8], cStoneDark, cStoneDark, cStone, cStone);
      }
      const cw = 0.55;
      const i0 = [a[0] - nx0 * cw, a[1] - ny0 * cw, zTop + 0.05];
      const i1 = [b[0] - nx0 * cw, b[1] - ny0 * cw, zTop + 0.05];
      const o0 = [a[0] + nx0 * 0.08, a[1] + ny0 * 0.08, zTop + 0.05];
      const o1 = [b[0] + nx0 * 0.08, b[1] + ny0 * 0.08, zTop + 0.05];
      pushQuad(embB, i0, i1, o1, o0, [0, 0, 1], [0, 0], [len * 0.5, 0], [len * 0.5, 0.3], [0, 0.3], cCap);
      const sTop = localWaterZ + 0.14;
      const s0 = [a[0] + nx0 * 0.36, a[1] + ny0 * 0.36, sTop];
      const s1 = [b[0] + nx0 * 0.36, b[1] + ny0 * 0.36, sTop];
      const q0 = [a[0], a[1], sTop], q1 = [b[0], b[1], sTop];
      pushQuad(embB, q0, q1, s1, s0, [0, 0, 1], [0, 0], [len * 0.5, 0], [len * 0.5, 0.2], [0, 0.2], cStone);
    }
    const endVert = embB.pos.length / 3;
    for (let k = startVert; k < endVert; k++) embWZ.push(localWaterZ);
  };

  // Main lake embankment (skip peninsula neck, pebble beach, canal mouths, Aare river mouths & Bhojtal Dakshin Ghat!)
  addEmbankmentRing(spec.lake.polygon, -0.56, -1.72, (mx, my) => {
    if (my > -28 && mx > -87 && mx < -57) return true; // Peninsula neck
    if (signedDistPoly(mx, my, sampler.pebblePoly, sampler.pebbleBB, 2) < 2.2) return true; // Natural pebble beach
    if (my > -28 && (Math.abs(mx - 76) < 3.0 || Math.abs(mx + 95) < 3.0)) return true; // Canal mouths
    if (my < -120 && Math.abs(mx + 18) < 3.5) return true; // South cove channel mouth
    if (mx < -124 && Math.abs(my + 75.5) < 14.5) return true; // Fiume Aare West mouth
    if (mx > 130 && Math.abs(my + 81.0) < 14.5) return true; // Fiume Aare East mouth
    if (my < -118 && Math.abs(mx - 2.0) < 11.0) return true; // Bhojtal Dakshin Ghat stepped stairs
    return false;
  }, true, spec.lake.waterZ);
  // Peninsula & islands outward-facing stone walls
  addEmbankmentRing(spec.lake.peninsula, -0.52, -1.68, (mx, my) => my > -23.5, false, spec.lake.waterZ);
  for (const isl of spec.lake.islands) {
    addEmbankmentRing(isl.polygon, isl.z + 0.02, -1.68, null, false, spec.lake.waterZ);
  }
  // Formal low stone pond rims on East Lily Pond & West Mirror Pond (using their exact p.waterZ = -1.08!)
  for (const p of spec.majorPonds) {
    if (p.id === 'west-mirror-pond' || p.id === 'east-lily-pond') {
      addEmbankmentRing(p.polygon, -0.56, p.waterZ - 0.35, (mx, my) => {
        if (p.id === 'east-lily-pond' && my < 18 && Math.abs(mx - 76) < 3.0) return true;
        if (p.id === 'west-mirror-pond' && my < 19 && Math.abs(mx + 96) < 3.0) return true;
        return false;
      }, true, p.waterZ);
    }
  }

  const embGeo = buildBucketGeo(embB);
  embGeo.setAttribute('aWaterZ', new THREE.Float32BufferAttribute(embWZ, 1));
  geometries.push(embGeo);
  const stoneTex = getNeutralTex(viewer, 'stone');
  const embMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: stoneTex?.map || null,
    normalMap: stoneTex?.normalMap || null,
    roughnessMap: stoneTex?.roughnessMap || null,
    roughness: 0.74,
    metalness: 0.02,
  });
  if (sharedUniforms) {
    patchShorelineWetBand(embMat, sharedUniforms, {
      algaeStrength: 0.48,
      maxRise: 0.45,
      useVertexWaterZ: true,
      freezeUniform: terrFreezeUniforms.uLakeFreeze,
      pondFreezeUniform: terrFreezeUniforms.uPondFreeze,
      frostSnowColUniform: terrFreezeUniforms.uFrostSnowCol,
    });
  }
  materials.push(embMat);
  const embMesh = new THREE.Mesh(embGeo, embMat);
  embMesh.castShadow = true;
  embMesh.receiveShadow = true;
  embMesh.name = 'vlc-embankments';
  group.add(embMesh);

  // ---- 3. Grand Photorealistic Compound Alpine Mountain Amphitheatre (Como / Lungern / Eiger!) ----
  const ringSegA = 276, ringSegR = 72;
  const cxM = 0, cyM = -50;
  const rxInner = 372, ryInner = 302;
  const rxOuter = 1360, ryOuter = 1260;
  const mPos = new Float32Array((ringSegA + 1) * (ringSegR + 1) * 3);
  const mCol = new Float32Array((ringSegA + 1) * (ringSegR + 1) * 3);
  const heroPeak = spec.mountain.heroPeak;
  // Combine existing flankPeaks with 3 prominent snow-draped Swiss Alpine north peaks (NW, North-Center & NE behind Surya Mahal!)
  const flankPeaks = [
    ...(spec.mountain.flankPeaks || []),
    { pos: [355.0, 425.0], radius: 340.0, height: 238.0, snowLine: 86.0, forestedDome: false },
    { pos: [-355.0, 410.0], radius: 350.0, height: 248.0, snowLine: 82.0, forestedDome: false },
    { pos: [10.0, 475.0], radius: 320.0, height: 222.0, snowLine: 92.0, forestedDome: false },
  ];

  // Physically calibrated Swiss Lungern / Lake Como linear dielectric palette (Y strictly in [0.036, 0.82]!)
  const cPasture = calibratedRgb('#4e8530', 1.0, 0.06, 0.24);
  const cPine = calibratedRgb('#2d4d32', 1.0, 0.038, 0.12);
  const cPineMid = calibratedRgb('#38613a', 1.0, 0.048, 0.16);
  const cMeadowHi = calibratedRgb('#588c38', 1.0, 0.075, 0.26);
  const cCliff = calibratedRgb('#6e7880', 1.0, 0.14, 0.34);
  const cCliffLight = calibratedRgb('#b4bcc2', 1.0, 0.38, 0.56);
  const cCliffDark = calibratedRgb('#47515a', 1.0, 0.055, 0.16);
  const cPeakBase = calibratedRgb('#425a70', 1.0, 0.06, 0.18);
  const cSnow = calibratedRgb('#e4e8ec', 1.0, 0.76, 0.82);
  // >>> dream-snow-range: Dream Lake City only (spec.dream): sharper crests and a Himalayan snow range (see the shader)
  const dreamMtn = Boolean(spec.dream?.enabled);
  // <<< dream-snow-range

  // Helper: ridged multifractal octave noise -> natural sharp Alpine spurs, gullies & hanging shoulders!
  const ridgedFbm = (px, py, oct = 4) => {
    let sum = 0, amp = 0.55, freq = 1.0, weight = 1.0;
    for (let o = 0; o < oct; o++) {
      let n = 1.0 - Math.abs(noise2(px * freq, py * freq) * 2.0 - 1.0);
      n = n * n * weight;
      weight = Math.max(0.25, Math.min(1.0, n * 1.8));
      sum += n * amp;
      freq *= 2.12;
      amp *= 0.48;
    }
    return sum;
  };

  for (let ir = 0; ir <= ringSegR; ir++) {
    const fr = ir / ringSegR;
    const powF = Math.pow(fr, 1.24);
    for (let ia = 0; ia <= ringSegA; ia++) {
      const ang = (ia / ringSegA) * Math.PI * 2;
      // Organic multi-harmonic inner foothill contour (eliminates rigid circular stadium-wall seam!)
      const contourWarp = 1.0
        + Math.sin(ang * 3.0 + 0.6) * 0.055
        + Math.cos(ang * 5.0 - 0.9) * 0.032
        + Math.sin(ang * 7.0 + 1.4) * 0.018;
      const rx0 = rxInner * (0.94 + 0.06 * contourWarp);
      const ry0 = ryInner * (0.94 + 0.06 * contourWarp);
      const rx = rx0 + (rxOuter - rx0) * powF;
      const ry = ry0 + (ryOuter - ry0) * powF;
      const x = cxM + Math.cos(ang) * rx;
      const y = cyM + Math.sin(ang) * ry;
      const idx = ir * (ringSegA + 1) + ia;

      // Exact C1 zero-slope foothill ramp (0 at ir=0, gliding smoothly up across ir=0..16 -> ZERO vertical crater cliff wall!)
      const foothillEase = Math.pow(smoothstep(0.0, 0.22, fr), 1.65);
      const baseValleyH = sampler.landHeight(
        Math.max(x0 + 2, Math.min(x1 - 2, x)),
        Math.max(y0 + 2, Math.min(y1 - 2, y)),
      );
      const rise = foothillEase * smoothstep(0.0, 0.36, fr) * (1 - smoothstep(0.87, 1.0, fr) * 0.34);
      const rMulti = ridgedFbm(x * 0.0024 + 2.7, y * 0.0024 - 1.9, 4);
      const spur = ridgedFbm(x * 0.0068 - 4.1, y * 0.0068 + 3.6, 3);
      const ridge2 = fbm2(x * 0.0052 - 5.2, y * 0.0052 + 4.4, 4);
      const detail = fbm2(x * 0.016 + 1.9, y * 0.016 - 2.3, 3);
      const valleyDip = Math.exp(-(((x - 16) / 380) ** 2));

      // Directional multi-layered mountain massifs:
      //   West (-X): Lake Garda / Eiger limestone cliff walls + Lugano Monte San Salvatore shoulder
      //   South (-Y): Open dramatic vista framing compound snow-capped Monte Aurora + Eiger + Monch
      //   North & East (+Y / +X): Broad Lake Como / Lungern jagged forested compound ridges w/ bright pastures!
      const westW = smoothstep(0.16, 0.85, -Math.cos(ang));
      const southGap = smoothstep(-0.22, 0.65, -Math.sin(ang)) * valleyDip;
      const eastNorthW = Math.max(0, 1 - westW * 0.80 - southGap * 0.86);

      // Secondary Lake Como compound crest silhouette peaks along north/NE/NW so skyline is NEVER a flat bump!
      const crestWave = 0.72 + 0.42 * Math.sin(ang * 5.0 + 0.8) + 0.28 * Math.cos(ang * 11.0 - 0.4);
      let h = baseValleyH - 0.25 * (1 - foothillEase) + rise * (
        westW * (72 + rMulti * 124 + spur * 34 + (detail - 0.5) * 16) +
        eastNorthW * (52 + rMulti * 108 * Math.max(0.55, crestWave) + spur * 32 + (detail - 0.5) * 16) +
        southGap * (18 + rMulti * 28 + spur * 14)
      );
      // Add natural stepped velvet-green lower pasture bench shelf (like Lake Lungern photos 7 & 12-14!)
      if (fr > 0.06 && fr < 0.28) {
        const shelf = Math.sin(((fr - 0.06) / 0.22) * Math.PI);
        h = h * (1 - shelf * 0.14) + (baseValleyH + 22 + ridge2 * 16) * (shelf * 0.14);
      }

      if (ir === 0) {
        h = baseValleyH - 0.35;
      }

      // Compound multi-ridged Monte Aurora massif (broad sweeping flanks + sub-ridges + radial glacier couloirs!)
      const dxP = x - heroPeak.pos[0], dyP = y - heroPeak.pos[1];
      const dP = Math.hypot(dxP * 0.86, dyP); // Broad natural alpine base instead of skinny cone!
      let peakBlend = 0;
      let activePeak = null;
      let activeAng = 0;
      let activeForestedDome = 0;

      if (dP < heroPeak.radius * 1.28) {
        const u = Math.max(0, 1 - dP / (heroPeak.radius * 1.28));
        const pAng = Math.atan2(dyP, dxP);
        // Eroded radial glacial couloirs, hanging cirque ribs & stepped sedimentary strata (no smooth cone!)
        const couloir = Math.pow(Math.abs(Math.sin(pAng * 7.0 + rMulti * 1.6)), 0.7) * 0.12
          + Math.sin(pAng * 15.0 - spur * 2.2) * 0.042
          + (spur - 0.45) * 0.19;
        const cirque = -Math.exp(-(((pAng - 1.35) / 0.42) ** 2 + ((u - 0.52) / 0.22) ** 2)) * 0.12
          - Math.exp(-(((pAng + 1.85) / 0.46) ** 2 + ((u - 0.44) / 0.20) ** 2)) * 0.10;
        const shoulder = Math.exp(-(((dxP - 112) / 98) ** 2 + ((dyP - 26) / 88) ** 2)) * 0.58
          + Math.exp(-(((dxP + 118) / 104) ** 2 + ((dyP - 18) / 92) ** 2)) * 0.54;
        const rawCone = Math.pow(u, 1.48) * (1.0 + (couloir + cirque) * (1 - u * 0.28));
        const strata = Math.sin(rawCone * 26.0 + ridge2 * 3.2) * 0.014 * (1 - u * 0.4);
        const mainCone = Math.min(0.98, Math.max(0, rawCone + strata));
        const peakH = baseValleyH + Math.max(mainCone, shoulder * (0.84 + 0.34 * spur)) * (heroPeak.height + 12) * foothillEase;
        if (peakH > h && ir > 0) {
          peakBlend = smoothstep(0.08, 0.48, Math.max(u, shoulder * 0.85)) * foothillEase;
          h = peakH;
          activePeak = heroPeak;
          activeAng = pAng;
        }
      }

      // Compound Bernese Oberland Eiger & Monch massifs (broad ridged walls + sub-spurs!) & Lugano San Salvatore!
      for (let fpIdx = 0; fpIdx < flankPeaks.length; fpIdx++) {
        const fp = flankPeaks[fpIdx];
        const dxF = x - fp.pos[0], dyF = y - fp.pos[1];
        const dF = Math.hypot(dxF * (fp.forestedDome ? 0.88 : 0.78), dyF);
        if (dF >= fp.radius * 1.32) continue;
        const u = Math.max(0, 1 - dF / (fp.radius * 1.32));
        const pAng = Math.atan2(dyF, dxF);
        let peakH;
        if (fp.forestedDome) {
          // Lugano's iconic forested promontory Monte San Salvatore + secondary forested shoulder ridge (Photo 5!)
          const rib = Math.sin(pAng * 7 + 0.6) * 0.065 + (spur - 0.4) * 0.16;
          const dome = Math.pow(Math.sin(u * Math.PI * 0.5), 1.42) * (1.0 + rib * (1 - u * 0.3));
          const subRidge = Math.exp(-(((dxF + 38) / 115) ** 2 + ((dyF - 105) / 110) ** 2)) * 0.74;
          peakH = baseValleyH + Math.max(dome, subRidge * (0.86 + 0.25 * spur)) * fp.height * foothillEase;
          if (peakH > h && ir > 0) {
            h = peakH;
            activeForestedDome = Math.max(activeForestedDome, smoothstep(0.10, 0.46, Math.max(u, subRidge)) * foothillEase);
          }
        } else {
          // Jagged Eiger / Monch layered arête massif w/ sweeping rocky east-west ridge crest (Photo 8!)
          const arete = Math.abs(Math.cos(pAng * 2.5 + fpIdx * 1.15)) * 0.18
            + Math.sin(pAng * 11 + fpIdx) * 0.055
            + (spur - 0.42) * 0.20;
          const prof = Math.pow(u, 1.36) * (1.0 + arete * (1 - u * 0.25));
          const wing = Math.exp(-(((dxF + (fpIdx === 0 ? -95 : 90)) / 92) ** 2 + ((dyF + 24) / 86) ** 2)) * 0.68;
          peakH = baseValleyH + Math.max(prof, wing * (0.88 + 0.25 * spur)) * (fp.height + 12) * foothillEase;
          if (peakH > h && ir > 0) {
            const pb = smoothstep(0.08, 0.46, Math.max(u, wing * 0.8)) * foothillEase;
            h = peakH;
            if (pb > peakBlend) {
              peakBlend = pb;
              activePeak = fp;
              activeAng = pAng;
            }
          }
        }
      }

      // >>> dream-snow-range: chisel the high ground into ribbed crests and sharper summits (foothills untouched)
      if (dreamMtn && ir > 0) {
        const hiT = smoothstep(62, 175, h - baseValleyH) * foothillEase;
        if (hiT > 0) {
          const crest = ridgedFbm(x * 0.0094 + 7.3, y * 0.0094 - 2.1, 3);
          h += hiT * ((crest - 0.42) * 52 + (spur - 0.45) * 22) + hiT * hiT * 34;
        }
      }
      // <<< dream-snow-range
      mPos[idx * 3] = x;
      mPos[idx * 3 + 1] = h;
      mPos[idx * 3 + 2] = -y;

      // Distinct Lungern / Como biome bands: bright sunlit velvet-green lower pasture -> dark spruce timberline -> cliffs!
      const lowPasture = (1 - smoothstep(18, 62, h + (ridge2 - 0.5) * 28)) * smoothstep(0.34, 0.72, ridge2);
      const pastureW = smoothstep(0.46, 0.80, ridge2) * (1 - smoothstep(68, 122, h));
      let cr = cPine[0] * (1 - detail) + cPineMid[0] * detail;
      let cg = cPine[1] * (1 - detail) + cPineMid[1] * detail;
      let cb = cPine[2] * (1 - detail) + cPineMid[2] * detail;
      cr = cr * (1 - lowPasture * 0.78) + cPasture[0] * (lowPasture * 0.78);
      cg = cg * (1 - lowPasture * 0.78) + cPasture[1] * (lowPasture * 0.78);
      cb = cb * (1 - lowPasture * 0.78) + cPasture[2] * (lowPasture * 0.78);
      cr = cr * (1 - pastureW * 0.55) + cMeadowHi[0] * (pastureW * 0.55);
      cg = cg * (1 - pastureW * 0.55) + cMeadowHi[1] * (pastureW * 0.55);
      cb = cb * (1 - pastureW * 0.55) + cMeadowHi[2] * (pastureW * 0.55);

      if (activeForestedDome > 0.05) {
        const crag = smoothstep(0.66, 0.88, spur) * smoothstep(52, 128, h) * 0.58;
        const dr = cPine[0] * (1 - crag) + cCliff[0] * crag;
        const dg = cPine[1] * (1 - crag) + cCliff[1] * crag;
        const db = cPine[2] * (1 - crag) + cCliff[2] * crag;
        cr = cr * (1 - activeForestedDome * 0.65) + dr * activeForestedDome * 0.65;
        cg = cg * (1 - activeForestedDome * 0.65) + dg * activeForestedDome * 0.65;
        cb = cb * (1 - activeForestedDome * 0.65) + db * activeForestedDome * 0.65;
      }

      // Natural fractured limestone cliff scars on steep high ridges (Photos 5, 7, 8, 12!)
      const rockyW = Math.max(
        westW * (1 - activeForestedDome * 0.88) * smoothstep(38, 102, h),
        eastNorthW * smoothstep(84, 138, h + (spur - 0.5) * 32) * 0.76,
      );
      if (rockyW > 0.05) {
        const cragF = fbm2(x * 0.012 + detail * 1.4, y * 0.012 + h * 0.018, 3);
        const rw = Math.min(0.88, rockyW * (0.55 + 0.45 * cragF));
        const rc = cragF > 0.62 ? cCliffLight : cragF < 0.34 ? cCliffDark : cCliff;
        cr = cr * (1 - rw) + rc[0] * rw;
        cg = cg * (1 - rw) + rc[1] * rw;
        cb = cb * (1 - rw) + rc[2] * rw;
      }

      // Rich jagged glacier snowfields & rock-ribbed hanging ridges on Monte Aurora, Eiger, Monch & NE/NW Swiss Alps!
      if (peakBlend > 0.01 && activePeak) {
        const snowEdge = (activePeak.snowLine - 48) + Math.sin(activeAng * 10) * 22 + (spur - 0.45) * 48 + (detail - 0.5) * 26;
        const snowW = smoothstep(snowEdge - 8, snowEdge + 8, h);
        const rockRib = smoothstep(0.70, 0.92, spur) * 0.36;
        const ridgeShade = 0.82 + 0.22 * Math.sin(activeAng * 12 + ridge2 * 2.4);
        const sMix = snowW * (1 - rockRib * (1 - smoothstep(148, 200, h)));
        const pr = (cPeakBase[0] * (1 - sMix) + cSnow[0] * sMix) * (sMix > 0.5 ? 1.0 : ridgeShade);
        const pg = (cPeakBase[1] * (1 - sMix) + cSnow[1] * sMix) * (sMix > 0.5 ? 1.0 : ridgeShade);
        const pb = (cPeakBase[2] * (1 - sMix) + cSnow[2] * sMix) * (sMix > 0.5 ? 1.0 : ridgeShade);
        cr = cr * (1 - peakBlend) + pr * peakBlend;
        cg = cg * (1 - peakBlend) + pg * peakBlend;
        cb = cb * (1 - peakBlend) + pb * peakBlend;
      } else if (h > 62 && activeForestedDome < 0.35) {
        // Dense Swiss mountain snowfields descending dramatically onto upper alpine ledges & north/NE/NW slopes!
        const northBias = smoothstep(-0.10, 0.50, Math.sin(ang)) * 34.0;
        const snowLine = 104.0 - northBias;
        const dust = smoothstep(snowLine - 18, snowLine + 22, h + (spur - 0.45) * 28) * 0.94;
        cr = cr * (1 - dust) + cSnow[0] * dust;
        cg = cg * (1 - dust) + cSnow[1] * dust;
        cb = cb * (1 - dust) + cSnow[2] * dust;
      }
      // Smooth continuous alpine snow skirt tying the NW/NE/High-North snowfields straight up into the snowy Swiss Alps!
      if (y > 90 && ir <= 24 && activeForestedDome < 0.35) {
        let footW = (sampler.swissSnowWeight ? sampler.swissSnowWeight(x * 0.62, y * 0.62, true) : 0) * (1 - smoothstep(0.0, 0.34, fr));
        // >>> dream-snow-range: the foot skirt honours the snow-free precincts (the cricket ground's north bank)
        if (dreamMtn && footW > 0.02 && sampler.swissSnowWeight) {
          const wAll = sampler.swissSnowWeight(x, y, true);
          if (wAll > 1e-3) footW *= Math.min(1, sampler.swissSnowWeight(x, y, false) / wAll);
        }
        // <<< dream-snow-range
        if (footW > 0.02) {
          const rockCrest = smoothstep(0.76, 0.94, spur) * smoothstep(28, 70, h) * 0.45;
          const sf = Math.min(0.94, footW * (0.78 + 0.22 * detail) * (1 - rockCrest));
          cr = cr * (1 - sf) + cSnow[0] * sf;
          cg = cg * (1 - sf) + cSnow[1] * sf;
          cb = cb * (1 - sf) + cSnow[2] * sf;
        }
      }

      mCol[idx * 3] = cr; mCol[idx * 3 + 1] = cg; mCol[idx * 3 + 2] = cb;
    }
  }

  const mIdx = new Uint32Array(ringSegA * ringSegR * 6);
  let mp = 0;
  for (let ir = 0; ir < ringSegR; ir++) {
    for (let ia = 0; ia < ringSegA; ia++) {
      const a = ir * (ringSegA + 1) + ia;
      const b = a + 1;
      const c = a + (ringSegA + 1);
      const d = c + 1;
      mIdx[mp++] = a; mIdx[mp++] = d; mIdx[mp++] = b;
      mIdx[mp++] = a; mIdx[mp++] = c; mIdx[mp++] = d;
    }
  }
  const mUv = new Float32Array((ringSegA + 1) * (ringSegR + 1) * 2);
  for (let i = 0; i <= ringSegR; i++) {
    for (let j = 0; j <= ringSegA; j++) {
      const k = i * (ringSegA + 1) + j;
      mUv[k * 2] = mPos[k * 3] / 52;
      mUv[k * 2 + 1] = mPos[k * 3 + 2] / 52;
    }
  }
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  mGeo.setAttribute('uv', new THREE.BufferAttribute(mUv, 2));
  mGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
  mGeo.setIndex(new THREE.BufferAttribute(mIdx, 1));
  mGeo.computeVertexNormals();
  geometries.push(mGeo);

  const mMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: stoneTex?.map || null,
    normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.58, 0.58),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.78,
  });

  // Shared dynamic aerial-perspective & hydraulic erosion mask uniforms updated in updateLighting()!
  const mtnUniforms = {
    uHazeCol: { value: new THREE.Color('#6f9ec9') },
    uMieCol: { value: new THREE.Color('#ffe2be') },
    uHazeAmt: { value: 0.34 },
    uMieAmt: { value: 0.22 },
    uSunDir: { value: new THREE.Vector3(-0.76, 0.47, 0.45).normalize() },
    uErosionMask: { value: null },
    uHasErosionMask: { value: 0.0 },
    uDemBounds: { value: new THREE.Vector4(-1400, -1350, 2800, 2600) }, // [minX, minPlanY, spanX, spanPlanY]
    uMtnDebug: { value: 0.0 }, // 0=lit, 1=albedo, 2=albedo_fc
  };
  // >>> dream-snow-range
  if (dreamMtn) Object.assign(mtnUniforms, { uDreamAlpen: { value: new THREE.Color(0, 0, 0) }, uDreamShadowBlue: { value: 1.0 }, uDreamMoon: { value: new THREE.Color(0, 0, 0) }, uDreamFogK: { value: 0.4 }, uDreamSnowFill: { value: new THREE.Color(0, 0, 0) } });
  // <<< dream-snow-range
  // World-space procedural GLSL alpine shader with:
  //   - Optional offline hydraulic/thermal erosion RGBA mask (R=slope, G=flow, B=snowHoldByAspect, A=macroAO)
  //   - World-space triplanar detail normals with rotated-octave anti-tiling (zero stretched cliffs!)
  //   - Slope / altitude / solar-aspect snow & meadow masks (calibrated linear snow albedo 0.76..0.83!)
  //   - Height-stratified Rayleigh + Henyey-Greenstein Mie aerial perspective!
  mMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mtnUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vMtnW;
varying vec3 vMtnN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 _mwp = modelMatrix * vec4(transformed, 1.0);
vMtnW = _mwp.xyz;
vMtnN = normalize(mat3(modelMatrix) * objectNormal);`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uHazeCol;
uniform vec3 uMieCol;
uniform float uHazeAmt;
uniform float uMieAmt;
uniform vec3 uSunDir;
uniform sampler2D uErosionMask;
uniform float uHasErosionMask;
uniform vec4 uDemBounds;
uniform float uMtnDebug;
varying vec3 vMtnW;
varying vec3 vMtnN;
float _mh2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float _mn2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(_mh2(i), _mh2(i + vec2(1.0, 0.0)), u.x),
             mix(_mh2(i + vec2(0.0, 1.0)), _mh2(i + vec2(1.0, 1.0)), u.x), u.y);
}
// Rotated-octave anti-tiling FBM eliminates repeating grid bands on broad limestone faces
float _mfbm(vec2 p) {
  const mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += _mn2(p) * a;
    p = rot * p * 2.09 + vec2(13.1, -7.7);
    a *= 0.5;
  }
  return v;
}
float _triRelief(vec3 wp, vec3 wn, float scale) {
  vec3 b = pow(abs(wn), vec3(4.0));
  b /= max(b.x + b.y + b.z, 1e-4);
  // Stochastic anti-tile offset per low-frequency macro patch
  vec2 jt = vec2(_mn2(wp.xz * 0.004), _mn2(wp.xz * 0.004 + 19.3)) * 2.4;
  float rx = _mfbm(vec2(wp.z * scale, wp.y * scale * 2.1) + jt);
  float ry = _mfbm(wp.xz * scale + jt * 0.7);
  float rz = _mfbm(vec2(wp.x * scale, wp.y * scale * 2.1) - jt);
  return rx * b.x + ry * b.y + rz * b.z;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float _mRelief = 0.5;
float _mSnowRough = 0.0;
{
  vec2 mp = vMtnW.xz;
  float alt = vMtnW.y;
  vec3 wn = normalize(vMtnN);
  float slope = 1.0 - clamp(abs(wn.y), 0.0, 1.0);

  // Sample offline hydraulic+thermal erosion masks when served over HTTP (fallback = procedural estimate)
  float flowMask = 0.0;
  float aspectSnow = clamp(0.5 - 0.5 * dot(normalize(wn.xz + vec2(1e-4)), normalize(uSunDir.xz + vec2(1e-4))), 0.0, 1.0);
  float macroAO = 1.0;
  if (uHasErosionMask > 0.5) {
    vec2 demUv = vec2((vMtnW.x - uDemBounds.x) / uDemBounds.z, ((-vMtnW.z) - uDemBounds.y) / uDemBounds.w);
    if (demUv.x > 0.0 && demUv.x < 1.0 && demUv.y > 0.0 && demUv.y < 1.0) {
      vec4 em = texture2D(uErosionMask, demUv);
      slope = max(slope, em.r * 0.92);
      flowMask = em.g;
      aspectSnow = mix(aspectSnow, em.b, 0.65);
      macroAO = mix(0.68, 1.00, em.a);
    }
  }

  float nMacro = _mfbm(mp * 0.0085);
  float nMid   = _mfbm(mp * 0.036 + vec2(4.2, -3.1));
  float nGully = _mfbm(mp * 0.052 + vec2(alt * 0.018, -alt * 0.014));
  float nTree  = _mn2(mp * 0.24 + vec2(alt * 0.04, -alt * 0.03));
  float nFine  = _mn2(mp * 0.68 + vec2(alt * 0.14, alt * 0.10));
  float nMicro = _mn2(mp * 1.65);

  float vMin = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  float isSnowVert = smoothstep(0.52, 0.72, vMin);
  // Combine vertex snow with slope/altitude/aspect/couloir physics (steep rock sheds snow; north faces & gullies hold it!)
  float snowAlt = smoothstep(106.0 - aspectSnow * 26.0 - flowMask * 22.0, 152.0 - aspectSnow * 18.0, alt + (nMid - 0.5) * 28.0);
  float snowSlopeHold = 1.0 - smoothstep(0.36, 0.66, slope - flowMask * 0.18);
  float isSnow = clamp(max(isSnowVert * (0.45 + 0.55 * snowSlopeHold), snowAlt * snowSlopeHold * 0.92), 0.0, 1.0);

  float isGreen = smoothstep(0.008, 0.065, diffuseColor.g - diffuseColor.r) * (1.0 - isSnow);
  float dSalv = length(mp - vec2(-420.0, 145.0));
  float salvMask = 1.0 - smoothstep(130.0, 245.0, dSalv);

  // Calibrated dielectric alpine biome reflectance (all Y in [0.038, 0.82] linear!)
  float crown = nTree * 0.42 + nFine * 0.36 + nMicro * 0.22;
  vec3 deepSpruce = vec3(0.042, 0.088, 0.048);
  vec3 litPine    = vec3(0.095, 0.185, 0.078);
  vec3 pastureCol = vec3(0.165, 0.305, 0.088) * (0.86 + 0.28 * nFine);
  vec3 forestCol  = mix(deepSpruce, litPine, smoothstep(0.22, 0.76, crown));
  float lowBench  = 1.0 - smoothstep(26.0, 78.0, alt + (nMacro - 0.5) * 32.0);
  float meadowW   = clamp(smoothstep(0.42, 0.76, nMacro) * (0.55 + 0.65 * lowBench) * (1.0 - smoothstep(0.24, 0.46, slope)), 0.0, 1.0) * (1.0 - salvMask * 0.62);
  vec3 vegCol = mix(forestCol, pastureCol, meadowW * 0.72);
  vegCol *= mix(0.76, 1.12, smoothstep(0.26, 0.76, nGully)) * mix(1.0, 0.78, flowMask * 0.55);

  // World-space triplanar stratified limestone cliff bedding & scree chutes
  float strataBand = sin(alt * 0.38 + nMacro * 6.5 + _mn2(mp * 0.018) * 3.2) * 0.5 + 0.5;
  float triRock = _triRelief(vMtnW, wn, 0.045);
  float crack = abs(_triRelief(vMtnW + vec3(11.0), wn, 0.16) - 0.5) * 2.0;
  float crackDark = smoothstep(0.06, 0.34, crack);
  vec3 screeCol = vec3(0.14, 0.16, 0.18);
  vec3 rockCol = mix(vec3(0.12, 0.14, 0.17), vec3(0.46, 0.49, 0.52), smoothstep(0.22, 0.78, triRock * 0.72 + strataBand * 0.28));
  rockCol *= (0.68 + 0.32 * crackDark);
  rockCol = mix(rockCol, screeCol, flowMask * 0.45);

  float rockExpose = smoothstep(0.26, 0.56, slope + (nMid - 0.5) * 0.24) * smoothstep(24.0, 78.0, alt) * (1.0 - isSnow * 0.85) * (1.0 - salvMask * 0.70);
  float salvRock = salvMask * smoothstep(0.62, 0.84, triRock) * smoothstep(42.0, 118.0, alt) * 0.52;
  float totalRock = clamp(max(rockExpose * 0.88 + salvRock, flowMask * smoothstep(48.0, 115.0, alt) * 0.55), 0.0, 0.92);

  diffuseColor.rgb = mix(diffuseColor.rgb, vegCol, max(isGreen * 0.92, salvMask * 0.90 * (1.0 - isSnow)));
  diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, totalRock);

  if (isSnow > 0.01) {
    float wind = nMid * 0.55 + nFine * 0.45;
    float crev = smoothstep(0.18, 0.76, wind);
    // Physically calibrated linear snow albedo [0.76, 0.83] (never blows out > 0.85!)
    vec3 snowCol = mix(vec3(0.62, 0.74, 0.83), vec3(0.80, 0.82, 0.84), crev);
    diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, isSnow * 0.92);
    _mSnowRough = isSnow;
  }

  diffuseColor.rgb *= macroAO;
  // Clamp linear dielectric luminance inside [0.032, 0.83] (prevents snow ridge overshoot > 0.85)
  float _mY = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  if (_mY < 0.032) diffuseColor.rgb *= (0.032 / max(_mY, 1e-4));
  else if (_mY > 0.83) diffuseColor.rgb *= (0.83 / _mY);

  _mRelief = mix(crown * 0.72 + nGully * 0.52, triRock * 0.88 + strataBand * 0.35 + crackDark * 0.48, totalRock);
}`)
      .replace('#include <opaque_fragment>', `{
  if (uMtnDebug > 1.5) {
    float _fy = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    outgoingLight = _fy < 0.03 ? vec3(0.0, 0.02, 1.0)
                  : _fy > 0.85 ? vec3(1.0, 0.01, 0.0)
                  : vec3(0.02, 0.14 + 0.55 * _fy, 0.03);
  } else if (uMtnDebug > 0.5) {
    outgoingLight = diffuseColor.rgb;
  } else {
    // Height-stratified Rayleigh + Mie (Henyey-Greenstein) aerial in-scattering applied AFTER lighting
    // so shaded mountain faces receive luminous cool atmospheric haze rather than dark shadowed haze!
    vec3 toFrag = vMtnW - cameraPosition;
    float camDist = length(toFrag);
    vec3 viewDir = toFrag / max(camDist, 1e-4);
    float hAvg = max(0.0, 0.5 * (cameraPosition.y + vMtnW.y));
    float rayleighScale = exp(-hAvg / 340.0);
    float mieScale = exp(-hAvg / 145.0);
    float rayleighT = (1.0 - exp(-max(0.0, camDist - 190.0) * 0.00088 * rayleighScale)) * uHazeAmt;
    float cosTheta = dot(viewDir, normalize(uSunDir));
    float g = 0.76;
    float hg = (1.0 - g * g) / max(0.08, pow(1.0 + g * g - 2.0 * g * cosTheta, 1.5) * 12.566);
    float mieT = (1.0 - exp(-max(0.0, camDist - 230.0) * 0.00065 * mieScale)) * uMieAmt * clamp(0.35 + hg * 1.45, 0.25, 1.75);
    vec3 scatterCol = mix(uHazeCol, uMieCol, clamp(mieT / max(rayleighT + mieT, 1e-4), 0.0, 0.72));
    float dayScale = clamp(uSunDir.y * 1.8 + 0.42, 0.14, 1.0);
    outgoingLight = mix(outgoingLight, scatterCol * dayScale, clamp(rayleighT + mieT * 0.38, 0.0, 0.62));
    // Clamp finite HDR luminance cleanly so far mountain snow never produces HalfFloat NaN/Inf RGB speckles
    outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(10.0));
  }
}
#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `if (uMtnDebug < 0.5) {
#include <fog_fragment>
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.48, _mSnowRough * 0.72);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float _mDistFade = 1.0 - smoothstep(240.0, 620.0, length(vViewPosition));
  if (_mDistFade > 0.01) {
    vec3 _dpx = dFdx(vViewPosition);
    vec3 _dpy = dFdy(vViewPosition);
    float _dhx = dFdx(_mRelief);
    float _dhy = dFdy(_mRelief);
    vec3 _pert = clamp((_dpx * _dhx + _dpy * _dhy) * 0.032, vec3(-0.28), vec3(0.28));
    vec3 _surfGrad = normalize(normal + _pert);
    if (all(equal(_surfGrad, _surfGrad))) normal = normalize(mix(normal, _surfGrad, 0.56 * _mDistFade));
  }
}`);
    // >>> dream-snow-range: a Himalayan range: clean bright snow on the upper slopes with an altitude-, aspect- and
    // slope-broken snow line (rock ribs and steep faces stay dark), dark forested foothills, cool shadowed snow, warm
    // alpenglow and thinner haze over the snow. Bungalow Lake City never takes this branch.
    if (dreamMtn) {
      shader.fragmentShader = shader.fragmentShader
        .replace('uniform float uMtnDebug;', 'uniform float uMtnDebug;\nuniform vec3 uDreamAlpen;\nuniform float uDreamShadowBlue;\nuniform vec3 uDreamMoon;\nuniform float uDreamFogK;\nuniform vec3 uDreamSnowFill;')
        .replace('float _mSnowRough = 0.0;', 'float _mSnowRough = 0.0;\nfloat _dSnow = 0.0;')
        .replace('  _mRelief = mix(crown * 0.72', `  {
    float northF = clamp(-wn.z * 1.3, 0.0, 1.0);
    // broad, coherent masks only (no fine noise: at range it turns into salt-and-pepper speckle)
    float dLine = 86.0 - 14.0 * northF + (nMacro - 0.5) * 42.0 + (nMid - 0.5) * 20.0 - flowMask * 10.0 - smoothstep(0.55, 0.8, nGully) * 14.0;
    float dAlt = smoothstep(dLine - 2.0, dLine + 4.0, alt);
    float dBig = _triRelief(vMtnW, wn, 0.0105);
    // geometric slope leads: the baked erosion mask's texel noise made a blocky grey/white quilt at the range foot
    float dSlope = mix(1.0 - clamp(abs(wn.y), 0.0, 1.0), slope, 0.3);
    float dSteep = smoothstep(0.40, 0.68, dSlope + (nMacro - 0.5) * 0.16 + (dBig - 0.5) * 0.22);
    float dRib = smoothstep(0.50, 0.60, dBig) * smoothstep(0.12, 0.34, dSlope);
    float dHigh = smoothstep(dLine + 25.0, dLine + 90.0, alt);   // high cirques: plastered, only the steepest walls show
    float dSnowA = dAlt * clamp(1.0 - dSteep * mix(0.92, 0.55, dHigh) - dRib * mix(0.9, 0.62, dHigh), 0.0, 1.0);
    float dS = clamp(dSnowA, 0.0, 1.0);
    vec3 dRock = mix(vec3(0.062, 0.060, 0.060), vec3(0.20, 0.19, 0.18), smoothstep(0.2, 0.85, triRock * 0.7 + strataBand * 0.3));
    dRock *= 0.72 + 0.28 * crackDark;
    float dTree = 1.0 - smoothstep(dLine - 36.0, dLine - 12.0, alt + (nMid - 0.5) * 14.0);
    // foothills from smooth procedural colour only (the per-vertex snow/rock tint read as a mottled quilt up close)
    vec3 dFoot = mix(deepSpruce, litPine, smoothstep(0.3, 0.75, nGully * 0.6 + nMid * 0.4)) * 0.86;
    dFoot = mix(dFoot, vec3(0.15, 0.27, 0.085), clamp(meadowW * lowBench * 0.5, 0.0, 0.5));
    dFoot *= mix(0.84, 1.08, nMid);
    vec3 dScrub = mix(vec3(0.105, 0.11, 0.06), vec3(0.13, 0.12, 0.085), nMid);   // alpine scrub between tree line and rock
    vec3 dLow = mix(mix(dScrub, dRock, max(dSteep, dRib) * 0.85 + 0.15), mix(dRock, vec3(0.11, 0.105, 0.095), flowMask * 0.5), flowMask * 0.4);
    dLow = mix(dLow, dFoot, dTree);
    // fresh-snow albedo (~0.9+); the grade tint on the material colour only whispers here, the light does the colouring
    vec3 dSnowCol = mix(vec3(0.86, 0.90, 0.95), vec3(0.95, 0.96, 0.97), smoothstep(0.25, 0.8, nMid * 0.7 + nMacro * 0.3));
    dSnowCol *= mix(vec3(1.0), diffuse, 0.12);
    diffuseColor.rgb = mix(dLow, dSnowCol, dS);
    _dSnow = dS;
    _mSnowRough = dS;
    totalRock = max(totalRock * (1.0 - dS), (1.0 - dS) * (1.0 - dTree));
  }
  _mRelief = mix(crown * 0.72`)
        .replace('outgoingLight = mix(outgoingLight, scatterCol * dayScale, clamp(rayleighT + mieT * 0.38, 0.0, 0.62));', `{
      vec3 dN = normalize(vMtnN);
      float dNdl = dot(dN, normalize(uSunDir));
      // cool blue in the snow's own shade; warm alpenglow on sun-facing snow (stronger as the sun drops)
      float dShade = 1.0 - smoothstep(-0.05, 0.35, dNdl);
      outgoingLight *= mix(vec3(1.0), vec3(0.86, 0.95, 1.12), _dSnow * uDreamShadowBlue * dShade);
      // skylight relief on snow in shade (flat ambient made the shaded faces read as a featureless cloud)
      float dRelief = 0.66 + 0.42 * clamp(dN.y, 0.0, 1.0) + 0.1 * dot(dN.xz, vec2(0.6, -0.8));
      outgoingLight *= mix(1.0, dRelief, _dSnow * dShade);
      // bright open-sky + snowfield bounce: backlit snow faces stay clearly whiter than the sky behind them
      outgoingLight += diffuseColor.rgb * uDreamSnowFill * (_dSnow * (1.0 - smoothstep(0.15, 0.85, dNdl)) * dRelief);
      outgoingLight += uDreamAlpen * _dSnow * smoothstep(-0.25, 0.5, dNdl) * smoothstep(40.0, 160.0, vMtnW.y);
      outgoingLight += uDreamMoon * _dSnow;   // pale moonlit / twilight snow stays lighter than the sky and the rock
    }
    outgoingLight = mix(outgoingLight, scatterCol * dayScale, clamp((rayleighT + mieT * 0.38) * (1.0 - 0.45 * _dSnow), 0.0, 0.5));`)
        // scene distance fog thinned on the range in clear air (uDreamFogK = 1 in rain / overcast keeps the veil)
        .replace('if (uMtnDebug < 0.5) {\n#include <fog_fragment>\n}', `if (uMtnDebug < 0.5) {
#ifdef USE_FOG
  float _dFogD = vFogDepth * uDreamFogK;
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp(- fogDensity * fogDensity * _dFogD * _dFogD);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, _dFogD);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif
}`);
    }
    // <<< dream-snow-range
  };
  mMat.customProgramCacheKey = () => (dreamMtn ? 'vlc-mtn-alpine-v5-dream4' : 'vlc-mtn-alpine-v5');

  materials.push(mMat);
  const mMesh = new THREE.Mesh(mGeo, mMat);
  mMesh.name = 'vlc-mountain-amphitheatre';
  mMesh.receiveShadow = false;
  mMesh.castShadow = false;
  group.add(mMesh);

  // ---- 4. Walkable Shell & Per-Body Shoreline Safety Curbs / Glacier Ice Floors (for Walker & Activa BVH) ----
  const walkPos = [];
  // Every cell of the visible terrain, split along the same diagonal, so the ground the walker stands on is the
  // ground that is drawn: a coarser shell cuts chords under convex banks (half a metre under the lakeside lawn by
  // the promenade benches, where a body stood knee-deep in the grass).
  const step = 1;
  for (let iy = 0; iy < ny; iy += step) {
    const wy = y0 + (iy / ny) * (y1 - y0);
    if (wy < -315 || wy > 175) continue;
    const iy2 = Math.min(ny, iy + step);
    for (let ix = 0; ix < nx; ix += step) {
      const wx = x0 + (ix / nx) * (x1 - x0);
      if (wx < -345 || wx > 345) continue;
      const ix2 = Math.min(nx, ix + step);
      const i00 = (iy * (nx + 1) + ix) * 3;
      const i10 = (iy * (nx + 1) + ix2) * 3;
      const i01 = (iy2 * (nx + 1) + ix) * 3;
      const i11 = (iy2 * (nx + 1) + ix2) * 3;
      walkPos.push(
        pos[i00], pos[i00 + 1], pos[i00 + 2],
        pos[i10], pos[i10 + 1], pos[i10 + 2],
        pos[i11], pos[i11 + 1], pos[i11 + 2],
        pos[i00], pos[i00 + 1], pos[i00 + 2],
        pos[i11], pos[i11 + 1], pos[i11 + 2],
        pos[i01], pos[i01 + 1], pos[i01 + 2],
      );
    }
  }

  // Invisible vertical shoreline barrier ribbons (when liquid) & flat glacier ice floor decks (when frozen)
  // separated by each of the 6 freeze body IDs so LakeCityController swaps colliders per body in < 0.05 ms!
  const openings = [];
  for (const br of spec.bridges) {
    openings.push([br.start[0], br.start[1], br.width * 0.72]);
    openings.push([br.end[0], br.end[1], br.width * 0.72]);
  }
  for (const pr of spec.piers) {
    openings.push([pr.pos[0], pr.pos[1], pr.width * 0.75]);
  }
  if (spec.heritage?.luganoPromenade?.jetty) {
    const j = spec.heritage.luganoPromenade.jetty;
    openings.push([j.start[0], j.start[1], (j.width || 3.2) * 0.85]);
  }
  for (const ghat of spec.heritage?.bhojtalGhats || []) {
    openings.push([ghat.pos[0], ghat.pos[1], (ghat.width || 18) * 0.55]);
  }
  for (const pd of spec.majorPonds) {
    if (pd.steppingStones?.length) {
      const s0 = pd.steppingStones[0], s1 = pd.steppingStones[pd.steppingStones.length - 1];
      openings.push([s0[0], s0[1], 2.2], [s1[0], s1[1], 2.2]);
    }
  }
  // Cut shoreline safety openings for v2/v3 bridges (Ponte dei Fiori, Surya Channel, Kapellbrucke, East Stone & Rajpath Setu!)
  openings.push([-139.0, -61.8, 5.2], [-139.0, -89.8, 5.2]);
  openings.push([-30.5, -172.0, 4.2], [-5.5, -172.0, 4.2]);
  openings.push([-2.0, -81.2, 4.2]);
  if (spec.heritage?.aareSwiss?.coveredBridge?.pos) {
    const cb = spec.heritage.aareSwiss.coveredBridge.pos;
    openings.push([cb[0], cb[1] - 12, 4.5], [cb[0], cb[1] + 12, 4.5]);
  }
  if (spec.heritage?.aareSwiss?.eastStoneBridge?.pos) {
    const eb = spec.heritage.aareSwiss.eastStoneBridge.pos;
    openings.push([eb[0] - 11, eb[1] - 4, 4.5], [eb[0] + 11, eb[1] + 4, 4.5]);
  }
  // Dream: the lakeside café's hall and verandah deck span the shoreline; its own walls and balustrades keep visitors dry.
  const cafe = spec.dream?.restaurant;
  const cafeRects = cafe ? [cafe.hall.rect, cafe.verandah.rect] : [];
  const inCafe = (x, y) => {
    const dx = x - cafe.center[0], dy = y - cafe.center[1], c = Math.cos(cafe.yaw), s = Math.sin(cafe.yaw);
    const u = dx * c + dy * s, v = -dx * s + dy * c;
    return cafeRects.some(([u0, v0, u1, v1]) => u > u0 && u < u1 && v > v0 && v < v1);
  };
  const nearOpening = (x, y) => {
    if (openings.some(([ox, oy, r]) => (x - ox) ** 2 + (y - oy) ** 2 < r * r)) return true;
    if (cafe && inCafe(x, y)) return true;
    for (const br of spec.bridges || []) {
      const dx = br.end[0] - br.start[0], dy = br.end[1] - br.start[1];
      const l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - br.start[0]) * dx + (y - br.start[1]) * dy) / l2));
      const d = Math.hypot(x - (br.start[0] + t * dx), y - (br.start[1] + t * dy));
      if (d < (br.width || 3.0) * 0.54) return true;
    }
    return false;
  };

  const WATER_BODY_IDS = ['lago-sereno', 'lago-thun', 'lago-brienz-bhojtal', 'surya-sarovar', 'aare-rivers', 'ponds'];
  const barrierBuckets = Object.fromEntries(WATER_BODY_IDS.map((id) => [id, makeBucket()]));
  const iceFloorPos = Object.fromEntries(WATER_BODY_IDS.map((id) => [id, []]));

  const addSafetyRing = (bucket, poly, zBase, skipFn = null) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const subs = len > 2.2 ? Math.ceil(len / 1.6) : 1;
      for (let s = 0; s < subs; s++) {
        const t0 = s / subs, t1 = (s + 1) / subs;
        const ax = a[0] + (b[0] - a[0]) * t0, ay = a[1] + (b[1] - a[1]) * t0;
        const bx = a[0] + (b[0] - a[0]) * t1, by = a[1] + (b[1] - a[1]) * t1;
        const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
        if (nearOpening(mx, my) || (skipFn && skipFn(mx, my))) continue;
        const p0 = [ax, ay, zBase], p1 = [bx, by, zBase];
        const p2 = [bx, by, zBase + 1.4], p3 = [ax, ay, zBase + 1.4];
        pushQuad(bucket, p0, p1, p2, p3, [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        pushQuad(bucket, p1, p0, p3, p2, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
      }
    }
  };
  const pushIceQuad = (arr, p00, p10, p11, p01, z) => {
    // Winding (p00, p10, p11) and (p00, p11, p01) in Three.js Y-up (x, z, -y) -> strict upward normal (0, +1, 0)
    arr.push(
      p00[0], z, -p00[1], p10[0], z, -p10[1], p11[0], z, -p11[1],
      p00[0], z, -p00[1], p11[0], z, -p11[1], p01[0], z, -p01[1],
    );
  };
  const addIcePolygon = (arr, poly, bb, waterZ, cellSize = 3.5, pad = 1.4) => {
    const zIce = waterZ + 0.015;
    const minX = bb[0] - pad, maxX = bb[2] + pad;
    const minY = bb[1] - pad, maxY = bb[3] + pad;
    const nxC = Math.max(2, Math.ceil((maxX - minX) / cellSize));
    const nyC = Math.max(2, Math.ceil((maxY - minY) / cellSize));
    const maxR = pad + cellSize * 1.2;
    for (let iy = 0; iy < nyC; iy++) {
      const cy0 = minY + (iy / nyC) * (maxY - minY);
      const cy1 = minY + ((iy + 1) / nyC) * (maxY - minY);
      const cym = (cy0 + cy1) * 0.5;
      for (let ix = 0; ix < nxC; ix++) {
        const cx0 = minX + (ix / nxC) * (maxX - minX);
        const cx1 = minX + ((ix + 1) / nxC) * (maxX - minX);
        const cxm = (cx0 + cx1) * 0.5;
        if (
          signedDistPoly(cxm, cym, poly, bb, maxR) >= pad
          && signedDistPoly(cx0, cy0, poly, bb, maxR) >= pad
          && signedDistPoly(cx1, cy0, poly, bb, maxR) >= pad
          && signedDistPoly(cx1, cy1, poly, bb, maxR) >= pad
          && signedDistPoly(cx0, cy1, poly, bb, maxR) >= pad
        ) continue;
        pushIceQuad(arr, [cx0, cy0], [cx1, cy0], [cx1, cy1], [cx0, cy1], zIce);
      }
    }
  };
  const addIceStrip = (arr, pts, width, waterZ, padW = 1.8, padEnd = 2.4) => {
    if (!pts || pts.length < 2) return;
    const zIce = waterZ + 0.015;
    const hw = width * 0.5 + padW;
    const ext = pts.map((pt) => [pt[0], pt[1]]);
    const dx0 = ext[1][0] - ext[0][0], dy0 = ext[1][1] - ext[0][1];
    const l0 = Math.hypot(dx0, dy0) || 1;
    ext[0] = [ext[0][0] - (dx0 / l0) * padEnd, ext[0][1] - (dy0 / l0) * padEnd];
    const nE = ext.length;
    const dx1 = ext[nE - 1][0] - ext[nE - 2][0], dy1 = ext[nE - 1][1] - ext[nE - 2][1];
    const l1 = Math.hypot(dx1, dy1) || 1;
    ext[nE - 1] = [ext[nE - 1][0] + (dx1 / l1) * padEnd, ext[nE - 1][1] + (dy1 / l1) * padEnd];
    const norms = [];
    for (let i = 0; i < ext.length; i++) {
      const prev = ext[Math.max(0, i - 1)];
      const next = ext[Math.min(ext.length - 1, i + 1)];
      const dx = next[0] - prev[0], dy = next[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      norms.push([-dy / len, dx / len]);
    }
    for (let i = 0; i < ext.length - 1; i++) {
      const a = ext[i], b = ext[i + 1];
      const na = norms[i], nb = norms[i + 1];
      const p00 = [a[0] - na[0] * hw, a[1] - na[1] * hw];
      const p10 = [b[0] - nb[0] * hw, b[1] - nb[1] * hw];
      const p11 = [b[0] + nb[0] * hw, b[1] + nb[1] * hw];
      const p01 = [a[0] + na[0] * hw, a[1] + na[1] * hw];
      const ux = p10[0] - p00[0], uz = -(p10[1] - p00[1]);
      const vx = p11[0] - p00[0], vz = -(p11[1] - p00[1]);
      if (uz * vx - ux * vz >= 0) pushIceQuad(arr, p00, p10, p11, p01, zIce);
      else pushIceQuad(arr, p00, p01, p11, p10, zIce);
    }
  };

  // Lago Sereno barriers & padded glacier ice deck (sits cleanly beneath elevated dry islands/peninsula & sloping banks)
  addSafetyRing(barrierBuckets['lago-sereno'], spec.lake.polygon, -1.2, (mx, my) => my > -28 && mx > -87 && mx < -57);
  addSafetyRing(barrierBuckets['lago-sereno'], spec.lake.peninsula, -1.2, (mx, my) => my > -24);
  for (const isl of spec.lake.islands) addSafetyRing(barrierBuckets['lago-sereno'], isl.polygon, -1.2);
  addIcePolygon(iceFloorPos['lago-sereno'], spec.lake.polygon, sampler.lakeBB, spec.lake.waterZ, 3.6, 1.4);

  // Extended grand lakes (Lago Thun, Lago Brienz · Bhojtal, Surya Sarovar)
  for (const lk of sampler.extendedLakes || []) {
    if (barrierBuckets[lk.id]) {
      addSafetyRing(barrierBuckets[lk.id], lk.polygon, lk.waterZ + 0.12);
      addIcePolygon(iceFloorPos[lk.id], lk.polygon, lk.bb, lk.waterZ, 6.2, 1.5);
    }
  }

  const pushBarrierWall = (bucket, ax, ay, bx, by, zBot, zTop) => {
    const p0 = [ax, ay, zBot], p1 = [bx, by, zBot];
    const p2 = [bx, by, zTop], p3 = [ax, ay, zTop];
    pushQuad(bucket, p0, p1, p2, p3, [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
    pushQuad(bucket, p1, p0, p3, p2, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
  };
  const southLagoon = sampler.majorPonds.find((p) => p.id === 'south-cove-lagoon') || null;
  const inMajorPond = (x, y, pad = -0.3) => sampler.majorPonds.some((p) => signedDistPoly(x, y, p.polygon, p.bb, 3) < pad);

  // Helper: seal exact adjacent-lake polygon contour segments that cross into a river/canal body
  // (follows the exact 0.00 m lake shoreline contour even at oblique river/canal mouths!).
  const addPolyMouthSeals = (bucket, poly, zBot, zTop, testFn) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const subs = Math.max(1, Math.ceil(len / 3.0));
      for (let s = 0; s < subs; s++) {
        const t0 = s / subs, t1 = (s + 1) / subs;
        const p0x = a[0] + (b[0] - a[0]) * t0, p0y = a[1] + (b[1] - a[1]) * t0;
        const p1x = a[0] + (b[0] - a[0]) * t1, p1y = a[1] + (b[1] - a[1]) * t1;
        const mx = (p0x + p1x) * 0.5, my = (p0y + p1y) * 0.5;
        if (testFn(mx, my)) pushBarrierWall(bucket, p0x, p0y, p1x, p1y, zBot, zTop);
      }
    }
  };

  // Aare River bank safety ribbons, exact lake-mouth contour seals & glacier ice floor strips
  for (const rv of spec.aareRivers || []) {
    const hw = (rv.width || 22) * 0.5;
    const pts = rv.points || [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 0.2) continue;
      const nx = -dy / len, ny = dx / len;
      for (const side of [-1, 1]) {
        const ax = a[0] + nx * side * hw, ay = a[1] + ny * side * hw;
        const bx = b[0] + nx * side * hw, by = b[1] + ny * side * hw;
        const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
        if (nearOpening(mx, my)) continue;
        // Skip segments inside Ponte dei Fiori bridge span or inside adjacent lake/lagoon polygons
        if (Math.abs(mx + 139.0) < 4.5 && my > -92 && my < -60) continue;
        if (Math.hypot(mx + 139, my + 75.8) < 16 && Math.abs(mx + 139) < 3.5) continue;
        if (sampler.lakeWaterSD(mx, my) < -0.5 || sampler.extendedLakeSD(mx, my, 4) < -0.5) continue;
        if (southLagoon && signedDistPoly(mx, my, southLagoon.polygon, southLagoon.bb, 3) < -0.5) continue;
        pushBarrierWall(barrierBuckets['aare-rivers'], ax, ay, bx, by, rv.waterZ + 0.1, rv.waterZ + 1.5);
      }
    }
    addIceStrip(iceFloorPos['aare-rivers'], rv.points, rv.width || 22, rv.waterZ, 1.8, 2.5);
  }
  // Exact mouth contour seals on every lake & lagoon where Fiume Aare exits (blocks frozen-lake -> liquid-Aare walk-off!)
  const aareMouthTest = (mx, my) => sampler.aareRiverSD(mx, my, 6) < 1.8;
  const aareWZ = spec.aareRivers?.[0]?.waterZ ?? spec.lake.waterZ;
  addPolyMouthSeals(barrierBuckets['aare-rivers'], spec.lake.polygon, aareWZ - 0.25, aareWZ + 1.4, aareMouthTest);
  for (const lk of sampler.extendedLakes || []) {
    addPolyMouthSeals(barrierBuckets['aare-rivers'], lk.polygon, aareWZ - 0.25, aareWZ + 1.4, aareMouthTest);
  }
  if (southLagoon) {
    addPolyMouthSeals(barrierBuckets['aare-rivers'], southLagoon.polygon, aareWZ - 0.25, aareWZ + 1.4, aareMouthTest);
  }

  // Garden, Koi & Pocket Ponds + Canals (including canal banks & exact Lago Sereno mouth seals when liquid!)
  for (const pd of sampler.majorPonds) {
    addSafetyRing(barrierBuckets.ponds, pd.polygon, pd.waterZ - 0.1);
    addIcePolygon(iceFloorPos.ponds, pd.polygon, pd.bb, pd.waterZ, 2.0, 1.3);
  }
  for (const pd of sampler.pocketPonds) {
    addSafetyRing(barrierBuckets.ponds, pd.polygon, pd.waterZ - 0.1);
    addIcePolygon(iceFloorPos.ponds, pd.polygon, pd.bb, pd.waterZ, 1.4, 1.1);
  }
  for (const c of sampler.canals) {
    const hw = (c.width || 3.6) * 0.5;
    const pts = c.points || [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 0.2) continue;
      const nx = -dy / len, ny = dx / len;
      for (const side of [-1, 1]) {
        const ax = a[0] + nx * side * hw, ay = a[1] + ny * side * hw;
        const bx = b[0] + nx * side * hw, by = b[1] + ny * side * hw;
        const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
        if (nearOpening(mx, my)) continue;
        if (sampler.lakeWaterSD(mx, my) < -0.3 || inMajorPond(mx, my, -0.3)) continue;
        pushBarrierWall(barrierBuckets.ponds, ax, ay, bx, by, c.waterZ - 0.2, c.waterZ + 1.35);
      }
    }
    addPolyMouthSeals(
      barrierBuckets.ponds,
      spec.lake.polygon,
      c.waterZ - 0.25,
      c.waterZ + 1.35,
      (mx, my) => distToPolyline(mx, my, c.points, c.bb, hw + 4.0) < hw + 1.4,
    );
    addIceStrip(iceFloorPos.ponds, c.points, c.width || 3.6, c.waterZ, 1.2, 1.6);
  }

  const waterColliderGeos = {};
  for (const bodyId of WATER_BODY_IDS) {
    const barrierGeo = new THREE.BufferGeometry();
    barrierGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(barrierBuckets[bodyId].pos), 3));
    const iceFloorGeo = new THREE.BufferGeometry();
    iceFloorGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(iceFloorPos[bodyId]), 3));
    geometries.push(barrierGeo, iceFloorGeo);
    waterColliderGeos[bodyId] = { barrierGeo, iceFloorGeo };
  }

  // Keep terrain.walkGeometry strictly walkPos (dry terrain + smooth carved banks) so per-body barriers/ice swap cleanly!
  const walkTerrainGeo = new THREE.BufferGeometry();
  walkTerrainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(walkPos), 3));
  geometries.push(walkTerrainGeo);

  // Subtle deep floor plate far beneath lakes so reflection camera never sees void gaps
  const subFloor = new THREE.Mesh(
    new THREE.CircleGeometry(1420, 64),
    new THREE.MeshBasicMaterial({ color: '#26434c' }),
  );
  subFloor.name = 'vlc-lake-subfloor';
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -5.2, 50);
  group.add(subFloor);
  geometries.push(subFloor.geometry);
  materials.push(subFloor.material);

  // Hybrid Option C hooks: blend offline hydraulic+thermal eroded 16-bit DEM & RGBA masks when served over HTTP.
  function applyExternalDEM(dem, meta) {
    if (!dem?.data || !dem.width || !dem.height) return false;
    const [bx0, by0, bx1, by1] = meta?.bounds || [-1400, -1350, 1400, 1250];
    const minH = meta?.minHeight ?? -4.0;
    const maxH = meta?.maxHeight ?? 340.0;
    const w = dem.width, h = dem.height, arr = dem.data;
    const posAttr = mGeo.attributes.position;
    for (let ir = 4; ir <= ringSegR; ir++) {
      const edgeFade = Math.pow(smoothstep(4, 18, ir), 1.4);
      for (let ia = 0; ia <= ringSegA; ia++) {
        const idx = ir * (ringSegA + 1) + ia;
        const wx = posAttr.getX(idx);
        const wy = -posAttr.getZ(idx);
        const u = ((wx - bx0) / Math.max(1e-3, bx1 - bx0)) * (w - 1);
        const v = ((wy - by0) / Math.max(1e-3, by1 - by0)) * (h - 1);
        if (u < 0 || u > w - 1 || v < 0 || v > h - 1) continue;
        const x0i = Math.floor(u), y0i = Math.floor(v);
        const x1i = Math.min(w - 1, x0i + 1), y1i = Math.min(h - 1, y0i + 1);
        const fx = u - x0i, fy = v - y0i;
        const s00 = arr[y0i * w + x0i], s10 = arr[y0i * w + x1i];
        const s01 = arr[y1i * w + x0i], s11 = arr[y1i * w + x1i];
        const norm = (s00 * (1 - fx) + s10 * fx) * (1 - fy) + (s01 * (1 - fx) + s11 * fx) * fy;
        const demH = minH + norm * (maxH - minH);
        const curH = posAttr.getY(idx);
        posAttr.setY(idx, curH * (1 - edgeFade * 0.85) + demH * (edgeFade * 0.85));
      }
    }
    posAttr.needsUpdate = true;
    mGeo.computeVertexNormals();
    mGeo.computeBoundingSphere();
    return true;
  }

  function applyErosionMask(tex, meta) {
    if (!tex) return false;
    const [bx0, by0, bx1, by1] = meta?.bounds || [-1400, -1350, 1400, 1250];
    mtnUniforms.uDemBounds.value.set(bx0, by0, Math.max(1, bx1 - bx0), Math.max(1, by1 - by0));
    mtnUniforms.uErosionMask.value = tex;
    mtnUniforms.uHasErosionMask.value = 1.0;
    return true;
  }

  return {
    group,
    walkGeometry: walkTerrainGeo,
    waterColliderGeos,
    mountainMat: mMat,
    terrainMat,
    terrainFreezeUniforms: terrFreezeUniforms,
    embMat,
    applyExternalDEM,
    applyErosionMask,
    updateFreeze(waterOrVal = 0) {
      const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
      // Mirror LAKE_FRAG shore snow radiance so frozen terrain apron & embankment step match seamlessly across all lighting presets!
      const u = waterOrVal?.lakeMesh?.material?.uniforms;
      if (u) {
        const sunDir = u.uSunDir?.value || { x: 0.4, y: 0.6, z: 0.5 };
        const sLen = Math.hypot(sunDir.x, sunDir.y, sunDir.z) || 1;
        const Ly = sunDir.y / sLen;
        const sunCol = u.uSunCol?.value || { r: 1, g: 0.95, b: 0.85 };
        const sunInt = Number(u.uSunIntensity?.value ?? 1.0);
        const rain = Number(u.uRain?.value ?? 0.0);
        const skyAmb = u.uSkyAmbient?.value || { x: 0.3, y: 0.4, z: 0.52 };
        const skyHor = u.uSkyHorizon?.value || { r: 0.66, g: 0.82, b: 0.93 };
        const skyZen = u.uSkyZenith?.value || { r: 0.10, g: 0.37, b: 0.66 };
        const sunElev = smoothstep(-0.02, 0.28, Ly);
        const directTerm = Math.pow(Math.max(1e-4, Ly), 0.55) * sunElev;
        const wiR = sunCol.r * sunInt * directTerm * 0.85 + skyAmb.x;
        const wiG = sunCol.g * sunInt * directTerm * 0.85 + skyAmb.y;
        const wiB = sunCol.b * sunInt * directTerm * 0.85 + skyAmb.z;
        const dayLift = smoothstep(0.05, 0.28, Math.max(wiR, wiG, wiB));
        const isAuroraNight = 1.0 - dayLift;
        const skyHemi = [
          (skyAmb.x * 0.64 + (skyHor.r * 0.58 + skyZen.r * 0.42) * 0.36) * 1.48,
          (skyAmb.y * 0.64 + (skyHor.g * 0.58 + skyZen.g * 0.42) * 0.36) * 1.48,
          (skyAmb.z * 0.64 + (skyHor.b * 0.58 + skyZen.b * 0.42) * 0.36) * 1.48,
        ];
        const arcticFill = [
          (skyHor.r * 1.65 + skyZen.r * 0.65 + sunCol.r * 0.075 + 0.055) * isAuroraNight,
          (skyHor.g * 1.65 + skyZen.g * 0.65 + sunCol.g * 0.075 + 0.088) * isAuroraNight,
          (skyHor.b * 1.65 + skyZen.b * 0.65 + sunCol.b * 0.075 + 0.128) * isAuroraNight,
        ];
        const ndlSnow = Math.max(Ly, 0);
        const wrapNdl = Math.max(0, Math.min(1, (Ly + 0.34) / 1.34));
        const snowSunVis = smoothstep(-0.02, 0.14, Ly) * sunInt * (1.0 - rain * 0.50);
        const snowSunCol = [
          sunCol.r * 0.64 + 0.98 * 0.36,
          sunCol.g * 0.64 + 0.96 * 0.36,
          sunCol.b * 0.64 + 0.94 * 0.36,
        ];
        const snowAlb = [0.76, 0.79, 0.82];
        const coolScale = [0.86, 0.95, 1.12];
        const auroraDriftShade = 0.86 + 0.24 * 0.62;
        const ridgeLit = smoothstep(0.04, 0.72, wrapNdl * 0.58 + ndlSnow * 0.42);
        const out = [0, 0, 0];
        for (let c = 0; c < 3; c++) {
          const cool = snowAlb[c] * (skyHemi[c] * coolScale[c] + arcticFill[c] * 1.45 * auroraDriftShade) * 0.92;
          const warm = cool + snowAlb[c] * snowSunCol[c] * snowSunVis * (0.95 + (1.68 - 0.95) * wrapNdl);
          const v = cool * (1 - ridgeLit) + warm * ridgeLit;
          out[c] = v / (1.0 + Math.max(0, v - 1.55) * 0.48);
        }
        terrFreezeUniforms.uFrostSnowCol.value.set(out[0], out[1], out[2]);
      }
      if (typeof waterOrVal === 'number') {
        const f = clamp01(waterOrVal);
        terrFreezeUniforms.uLakeFreeze.value = f;
        terrFreezeUniforms.uOuterFreeze.value.set(f, f, f, f);
        terrFreezeUniforms.uPondFreeze.value = f;
        return f;
      }
      const get = (id) => clamp01(waterOrVal?.getLakeFreezeValue?.(id) ?? waterOrVal?.[id] ?? 0);
      const sereno = get('lago-sereno');
      const thun = get('lago-thun');
      const brienz = get('lago-brienz-bhojtal');
      const surya = get('surya-sarovar');
      const aare = get('aare-rivers');
      const ponds = get('ponds');
      terrFreezeUniforms.uLakeFreeze.value = sereno;
      terrFreezeUniforms.uOuterFreeze.value.set(thun, brienz, surya, aare);
      terrFreezeUniforms.uPondFreeze.value = ponds;
      return Math.max(sereno, thun, brienz, surya, aare, ponds);
    },
    setMountainDebug(mode) {
      mtnUniforms.uMtnDebug.value = mode === 'albedo_fc' ? 2.0 : mode === 'albedo' ? 1.0 : 0.0;
    },
    updateLighting(gradeName, rain = 0) {
      embMat.roughness = 0.74 * (1 - rain * 0.62);
      embMat.envMapIntensity = 0.88 + rain * 0.75;
      if (viewer.env?.sunDir) mtnUniforms.uSunDir.value.copy(viewer.env.sunDir);
      if (gradeName === 'sunset') {
        mMat.color.set('#ffd2c4'); mtnUniforms.uHazeCol.value.set('#b86f88'); mtnUniforms.uMieCol.value.set('#ff9e64'); mtnUniforms.uHazeAmt.value = 0.30 + rain * 0.22; mtnUniforms.uMieAmt.value = 0.34;
      } else if (gradeName === 'golden') {
        mMat.color.set('#ffe7cc'); mtnUniforms.uHazeCol.value.set('#8eb0cc'); mtnUniforms.uMieCol.value.set('#ffd29c'); mtnUniforms.uHazeAmt.value = 0.28 + rain * 0.22; mtnUniforms.uMieAmt.value = 0.30;
      } else if (gradeName === 'dusk') {
        mMat.color.set('#a8bce0'); mtnUniforms.uHazeCol.value.set('#2c3f68'); mtnUniforms.uMieCol.value.set('#685c82'); mtnUniforms.uHazeAmt.value = 0.28 + rain * 0.22; mtnUniforms.uMieAmt.value = 0.14;
      } else if (gradeName === 'night') {
        mMat.color.set('#6c82a8'); mtnUniforms.uHazeCol.value.set('#0b1424'); mtnUniforms.uMieCol.value.set('#182438'); mtnUniforms.uHazeAmt.value = 0.22; mtnUniforms.uMieAmt.value = 0.05;
      } else if (gradeName === 'aurora') {
        mMat.color.set('#8ad4cb'); mtnUniforms.uHazeCol.value.set('#071d28'); mtnUniforms.uMieCol.value.set('#144a4c'); mtnUniforms.uHazeAmt.value = 0.16; mtnUniforms.uMieAmt.value = 0.08;
      } else if (gradeName === 'overcast') {
        mMat.color.set('#e8eef2'); mtnUniforms.uHazeCol.value.set('#b6c5cf'); mtnUniforms.uMieCol.value.set('#cfd6dc'); mtnUniforms.uHazeAmt.value = 0.46 + rain * 0.24; mtnUniforms.uMieAmt.value = 0.18;
      } else {
        mMat.color.set('#ffffff'); mtnUniforms.uHazeCol.value.set('#6c9ece'); mtnUniforms.uMieCol.value.set('#fff0d6'); mtnUniforms.uHazeAmt.value = 0.36 + rain * 0.24; mtnUniforms.uMieAmt.value = 0.20;
      }
      // >>> dream-snow-range: crisper air over the snow range, alpenglow from golden hour into dusk
      if (dreamMtn) {
        const DA = { golden: ['#ffb27a', 0.10], sunset: ['#ff8a6e', 0.16], dusk: ['#d6a0c0', 0.12], night: ['#6f86b8', 0.012], aurora: ['#5fd0b8', 0.02] }[gradeName];
        mtnUniforms.uDreamAlpen.value.set(DA ? DA[0] : '#000000').multiplyScalar(DA ? DA[1] : 0);
        const veiled = gradeName === 'overcast' || rain > 0.15;
        mtnUniforms.uDreamShadowBlue.value = gradeName === 'overcast' ? 0.4 : 1.0;
        mtnUniforms.uDreamFogK.value = veiled ? 1.0 : 0.3;
        mtnUniforms.uHazeAmt.value *= veiled ? 0.85 : 0.4;
        mtnUniforms.uMieAmt.value *= veiled ? 0.7 : 0.45;
        const DM = { dusk: [0.10, 0.12, 0.17], night: [0.035, 0.045, 0.07], aurora: [0.03, 0.05, 0.06] }[gradeName];
        mtnUniforms.uDreamMoon.value.setRGB(...(DM || [0, 0, 0]));
        const sun = viewer.env?.sun;
        if (sun && (gradeName === 'day' || gradeName === 'golden' || !gradeName)) {
          mtnUniforms.uDreamSnowFill.value.copy(sun.color).multiplyScalar(sun.intensity * (veiled ? 0.12 : 0.5) / Math.PI);
        } else mtnUniforms.uDreamSnowFill.value.setRGB(0, 0, 0);
        if (gradeName === 'day' || !gradeName) mtnUniforms.uHazeCol.value.set('#86b2dc');
      }
      // <<< dream-snow-range
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      for (const c of Object.values(waterColliderGeos)) {
        c.barrierGeo?.dispose?.();
        c.iceFloorGeo?.dispose?.();
      }
    },
  };
}
