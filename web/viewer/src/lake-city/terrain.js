// Carved continuous valley terrain, stepped limestone lake embankments,
// Hokkaido terraced flower-hill vertex palette, multi-lake & Interlaken Aare River
// basin carving, dual-drama photorealistic procedural GLSL mountain amphitheatre
// (Monte Aurora + Monte Eiger + Monte Monch + Lugano Monte San Salvatore + striated
// Lake Garda limestone cliffs + Lungern green alpine meadows), and shoreline curbs.
import * as THREE from 'three';
import {
  buildBucketGeo, distToPolyline, fbm2, makeBucket, noise2,
  polyBounds, pushQuad, rgb, signedDistPoly, smoothstep,
} from './geo.js';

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
      const lx = Math.abs(dx * cy - dy * sy) - (taj.size[0] * 0.5 + 3.2);
      const ly = Math.abs(dx * sy + dy * cy) - (taj.size[1] * 0.5 + 3.2);
      const boxSD = Math.hypot(Math.max(lx, 0), Math.max(ly, 0)) + Math.min(Math.max(lx, ly), 0);
      sd = Math.max(sd, -boxSD);
    }
    return sd;
  }

  function isInHeroPlot(x, y, margin = 0) {
    return x >= hero[0] - margin && x <= hero[2] + margin && y >= hero[1] - margin && y <= hero[3] + margin;
  }

  // Land base elevation BEFORE carving water basins (used for paths, villas, bridges, Hokkaido hill).
  function landHeight(x, y) {
    if (isInHeroPlot(x, y, 2.5)) return g;
    let z = g;

    // Gentle terraced rise into the Upper Bungalow Quarter (y: 41..47 -> -0.60 .. +0.58 m)
    const upperT = smoothstep(41.5, 48.0, y) * (1 - smoothstep(126, 152, Math.abs(x)));
    z += upperT * 1.18;

    // Gentle forest floor shelf north of y = 80 up to Sakura Tram bench (y = 118..132 -> z ~ +1.45 m)
    const forestT = smoothstep(78.0, 114.0, y) * (1 - smoothstep(168, 210, Math.abs(x)));
    z += forestT * 0.88;

    // Soft organic micro-undulation outside flat promenade, Surya Mahal & Swiss chalet pads
    const flatProm = 1 - smoothstep(14, 24, Math.abs(y + 19.0));
    const flatLeela = (1 - smoothstep(26, 40, Math.abs(x - 164))) * (1 - smoothstep(24, 38, Math.abs(y - 22)));
    const flatChaletW = (1 - smoothstep(22, 34, Math.abs(x + 160))) * (1 - smoothstep(34, 48, Math.abs(y + 78)));
    const flatPad = Math.min(1, flatProm + flatLeela + flatChaletW);
    const undul = (noise2(x * 0.032 + 5, y * 0.032 - 3) - 0.5) * 0.28;
    if (y > 48 || y < -138 || Math.abs(x) > 136) {
      z += undul * (1 - flatPad);
    }

    // Hokkaido Terraced Flower Meadow Hill (Collina dei Fiori)
    if (x > hk.x0 - 12 && x < hk.x1 + 12 && y > hk.y0 - 10 && y < hk.y1 + 14) {
      const fx = smoothstep(hk.x0 - 10, hk.x0 + 8, x) * (1 - smoothstep(hk.x1 - 8, hk.x1 + 10, x));
      const fy = smoothstep(hk.y0 - 4, hk.y1 - 2, y) * (1 - smoothstep(hk.y1 + 2, hk.y1 + 13, y));
      const terraceRaw = fy;
      const shelf = terraceRaw + Math.sin(terraceRaw * Math.PI * 10) * 0.014;
      const hillZ = hk.zBase + Math.max(0, shelf) * (hk.zTop - hk.zBase);
      z = Math.max(z, g + (hillZ - g) * fx * smoothstep(hk.y0 - 8, hk.y0 + 3, y));
    }

    // Rolling forested alpine valley foothills framing outer perimeter (pushed outside twin lakes!)
    const rimN = smoothstep(148, 255, y) * 26.0;
    const rimS = smoothstep(-296, -360, y) * 18.0;
    const rimW = smoothstep(-324, -388, x) * 28.0;
    const rimE = smoothstep(332, 390, x) * 24.0;
    const rimNoise = 0.65 + 0.7 * fbm2(x * 0.014, y * 0.014, 3);
    z += (rimN + rimS + rimW + rimE) * rimNoise;

    // Slightly crowned islands & peninsula for dry landscaped edges
    if (signedDistPoly(x, y, penPoly, penBB, 4) < 0) z = Math.max(z, -0.55);
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      const sdi = signedDistPoly(x, y, isl.polygon, isl.bb, 4);
      if (sdi < 0) z = Math.max(z, isl.z + Math.min(0.45, -sdi * 0.035));
    }
    return z;
  }

  // Full carved terrain height (including submerged Lago Sereno, extended twin lakes, Aare rivers, ponds, canals & rills).
  function heightAt(x, y) {
    let z = landHeight(x, y);

    // 1. Carve Lago Sereno (with luminous shallow turquoise shelf near shore/islets/pebble cove)
    const sdL = lakeWaterSD(x, y);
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

    // 1c. Carve Interlaken Glacial Turquoise Aare River Channels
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

    // 2. Carve 3 meandering canals
    for (let i = 0; i < canals.length; i++) {
      const c = canals[i];
      const dc = distToPolyline(x, y, c.points, c.bb, c.width + 4);
      const hw = c.width * 0.5;
      if (dc < hw + 1.6) {
        const t = smoothstep(hw + 1.4, hw - 0.8, dc);
        z = Math.min(z, z * (1 - t) + (c.waterZ - 0.95) * t);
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

  // Returns true if point sits inside open water (used to keep trees/props dry & build shoreline curbs).
  function isWater(x, y, pad = 0.0) {
    if (lakeWaterSD(x, y) < pad) return true;
    for (const lk of extendedLakes) if (signedDistPoly(x, y, lk.polygon, lk.bb, pad + 3) < pad) return true;
    for (const rv of aareRivers) if (distToPolyline(x, y, rv.points, rv.bb, rv.width + pad + 3) < rv.width * 0.5 + pad) return true;
    for (const p of majorPonds) if (signedDistPoly(x, y, p.polygon, p.bb, pad + 2) < pad) return true;
    for (const p of pocketPonds) if (signedDistPoly(x, y, p.polygon, p.bb, pad + 2) < pad) return true;
    for (const c of canals) if (distToPolyline(x, y, c.points, c.bb, c.width + pad + 2) < c.width * 0.5 + pad) return true;
    return false;
  }

  return {
    groundZ: g, lakeWaterSD, extendedLakeSD, aareRiverSD, navigableWaterSD,
    landHeight, heightAt, isWater, isInHeroPlot,
    pebblePoly, pebbleBB, majorPonds, pocketPonds, extendedLakes, aareRivers,
    canals, rills, islands, penPoly, penBB, lakePoly, lakeBB,
  };
}

export function buildTerrain(viewer, spec, sampler) {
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
  const hk = spec.districts.hokkaidoHill;
  const koiPond = sampler.majorPonds.find((p) => p.id === 'forest-spring-pond');

  // Hokkaido curved flower meadow palette (shibazakura pink, lavender, rose, cream, marigold)
  const hkPalette = [
    rgb('#e06da3'), rgb('#c284cf'), rgb('#f0a2c5'), rgb('#f0e7d6'),
    rgb('#e5a542'), rgb('#d85c94'), rgb('#a98ed6'), rgb('#f3bfd4'),
  ];

  const cGrassA = rgb('#557838');
  const cGrassB = rgb('#6c8f43');
  const cMoss = rgb('#3a5b2c');
  const cAlpineSlope = rgb('#2b4f2d');
  const cShallow = rgb('#cec5a4');
  const cDeep = rgb('#163b47');
  const cAareSilt = rgb('#c4e3e0');
  const cKoiBed = rgb('#b4ab82');
  const cSlate = rgb('#2b3c3c');
  const cPebble = rgb('#ded7cb');
  const cFallen = rgb('#8a8c44');

  for (let iy = 0; iy <= ny; iy++) {
    const fy = iy / ny;
    const y = y0 + (y1 - y0) * fy;
    for (let ix = 0; ix <= nx; ix++) {
      const fx = ix / nx;
      const x = x0 + (x1 - x0) * fx;
      const z = sampler.heightAt(x, y);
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

      // Deeper emerald pine-meadow gradient climbing outer foothills
      if (z > 3.2) {
        const sk = smoothstep(3.2, 20.0, z) * (0.55 + 0.45 * fine);
        r = r * (1 - sk) + cAlpineSlope[0] * sk;
        g = g * (1 - sk) + cAlpineSlope[1] * sk;
        b = b * (1 - sk) + cAlpineSlope[2] * sk;
      }

      // Organic fallen-leaf flecks near lawns & Viale Verde
      if (fine > 0.84 && y > -18 && y < 78 && Math.abs(x) < 160) {
        const k = (fine - 0.84) * 1.4;
        r = r * (1 - k) + cFallen[0] * k;
        g = g * (1 - k) + cFallen[1] * k;
        b = b * (1 - k) + cFallen[2] * k;
      }

      // Hokkaido curved terraced flower meadow ribbons (Collina dei Fiori)
      if (x > hk.x0 && x < hk.x1 && y > hk.y0 && y < hk.y1 && Math.abs(x - hk.stairX) > 2.2) {
        const edge = smoothstep(hk.x0, hk.x0 + 4.5, x) * (1 - smoothstep(hk.x1 - 4.5, hk.x1, x))
          * smoothstep(hk.y0, hk.y0 + 3.0, y) * (1 - smoothstep(hk.y1 - 3.0, hk.y1, y));
        const wave = Math.sin((x - hk.x0) * 0.085) * 2.8;
        const bandPos = ((y + wave - hk.y0) / (hk.y1 - hk.y0)) * hkPalette.length;
        const bi = Math.max(0, Math.min(hkPalette.length - 1, Math.floor(bandPos)));
        const bj = Math.min(hkPalette.length - 1, bi + 1);
        const bt = smoothstep(0.75, 1.0, bandPos - bi);
        const fc = hkPalette[bi], fc2 = hkPalette[bj];
        const sparkle = 0.88 + 0.24 * fine;
        const k = edge * 0.94;
        r = r * (1 - k) + (fc[0] * (1 - bt) + fc2[0] * bt) * sparkle * k;
        g = g * (1 - k) + (fc[1] * (1 - bt) + fc2[1] * bt) * sparkle * k;
        b = b * (1 - k) + (fc[2] * (1 - bt) + fc2[2] * bt) * sparkle * k;
      }

      // Submerged lake, Aare river & pond beds
      const sdL = sampler.lakeWaterSD(x, y);
      const sdExt = sampler.extendedLakeSD(x, y, 5.0);
      const sdAare = sampler.aareRiverSD(x, y, 5.0);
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
  terrainGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  terrainGeo.computeVertexNormals();
  geometries.push(terrainGeo);

  const grassTex = viewer.synth?.make('grass', { base: '#d9dfc8', alt: '#b8c19e' });
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: grassTex?.map || null,
    normalMap: grassTex?.normalMap || null,
    roughnessMap: grassTex?.roughnessMap || null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.72,
  });
  materials.push(terrainMat);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  terrainMesh.name = 'vlc-valley-terrain';
  group.add(terrainMesh);

  // ---- 2. Stepped Honed-Limestone Embankments (Lago Sereno, Peninsula, Islands & Canals) ----
  const embB = makeBucket();
  const cStone = rgb('#d8d0c2');
  const cStoneDark = rgb('#a39b8e');
  const cCap = rgb('#ece5d8');

  const addEmbankmentRing = (poly, zTop, zBot, skipFn = null, flip = false) => {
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
      const sTop = spec.lake.waterZ + 0.14;
      const s0 = [a[0] + nx0 * 0.36, a[1] + ny0 * 0.36, sTop];
      const s1 = [b[0] + nx0 * 0.36, b[1] + ny0 * 0.36, sTop];
      const q0 = [a[0], a[1], sTop], q1 = [b[0], b[1], sTop];
      pushQuad(embB, q0, q1, s1, s0, [0, 0, 1], [0, 0], [len * 0.5, 0], [len * 0.5, 0.2], [0, 0.2], cStone);
    }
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
  }, true);
  // Peninsula & islands outward-facing stone walls
  addEmbankmentRing(spec.lake.peninsula, -0.52, -1.68, (mx, my) => my > -23.5, false);
  for (const isl of spec.lake.islands) {
    addEmbankmentRing(isl.polygon, isl.z + 0.02, -1.68, null, false);
  }
  // Formal low stone pond rims on East Lily Pond & West Mirror Pond
  for (const p of spec.majorPonds) {
    if (p.id === 'west-mirror-pond' || p.id === 'east-lily-pond') {
      addEmbankmentRing(p.polygon, -0.56, p.waterZ - 0.35, (mx, my) => {
        if (p.id === 'east-lily-pond' && my < 18 && Math.abs(mx - 76) < 3.0) return true;
        if (p.id === 'west-mirror-pond' && my < 19 && Math.abs(mx + 96) < 3.0) return true;
        return false;
      }, true);
    }
  }

  const embGeo = buildBucketGeo(embB);
  geometries.push(embGeo);
  const stoneTex = viewer.synth?.make('stone', { base: '#e2dbd0', alt: '#b8b0a2', seed: 41 });
  const embMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: stoneTex?.map || null,
    normalMap: stoneTex?.normalMap || null,
    roughnessMap: stoneTex?.roughnessMap || null,
    roughness: 0.76,
    metalness: 0.02,
  });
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
  const flankPeaks = spec.mountain.flankPeaks || [];

  // Rich Swiss Lungern / Lake Como biome palette (photos 1, 5, 6, 7, 8, 12-14!)
  const cPasture = rgb('#4a862b');
  const cPine = rgb('#14321c');
  const cPineMid = rgb('#26522c');
  const cMeadowHi = rgb('#569134');
  const cCliff = rgb('#6d7882');
  const cCliffLight = rgb('#c2c9d0');
  const cCliffDark = rgb('#424c56');
  const cPeakBase = rgb('#324b66');
  const cSnow = rgb('#fafdff');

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
    const powF = Math.pow(fr, 1.28);
    const rx = rxInner + (rxOuter - rxInner) * powF;
    const ry = ryInner + (ryOuter - ryInner) * powF;
    for (let ia = 0; ia <= ringSegA; ia++) {
      const ang = (ia / ringSegA) * Math.PI * 2;
      const x = cxM + Math.cos(ang) * rx;
      const y = cyM + Math.sin(ang) * ry;
      const idx = ir * (ringSegA + 1) + ia;

      const rise = smoothstep(0.0, 0.34, fr) * (1 - smoothstep(0.87, 1.0, fr) * 0.34);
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
      let h = -0.6 + rise * (
        westW * (72 + rMulti * 124 + spur * 34 + (detail - 0.5) * 16) +
        eastNorthW * (52 + rMulti * 108 * Math.max(0.55, crestWave) + spur * 32 + (detail - 0.5) * 16) +
        southGap * (18 + rMulti * 28 + spur * 14)
      );
      // Add natural stepped velvet-green lower pasture bench shelf (like Lake Lungern photos 7 & 12-14!)
      if (fr > 0.04 && fr < 0.24) {
        const shelf = Math.sin(((fr - 0.04) / 0.20) * Math.PI);
        h = h * (1 - shelf * 0.14) + (24 + ridge2 * 18) * (shelf * 0.14);
      }

      if (ir === 0) {
        h = sampler.heightAt(
          Math.max(x0 + 2, Math.min(x1 - 2, x)),
          Math.max(y0 + 2, Math.min(y1 - 2, y)),
        ) - 1.6;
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
        const gully = Math.sin(pAng * 12) * 0.045 + Math.cos(pAng * 21 + 1.2) * 0.025 + (spur - 0.45) * 0.14;
        const shoulder = Math.exp(-(((dxP - 108) / 96) ** 2 + ((dyP - 28) / 88) ** 2)) * 0.56
          + Math.exp(-(((dxP + 115) / 102) ** 2 + ((dyP - 18) / 92) ** 2)) * 0.52;
        const mainCone = Math.min(0.97, Math.pow(u, 1.54) * (1.0 + gully * (1 - u * 0.35)));
        const peakH = -0.6 + Math.max(mainCone, shoulder * (0.85 + 0.3 * spur)) * (heroPeak.height + 10);
        if (peakH > h && ir > 0) {
          peakBlend = smoothstep(0.08, 0.48, Math.max(u, shoulder * 0.85));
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
          peakH = -0.6 + Math.max(dome, subRidge * (0.86 + 0.25 * spur)) * fp.height * smoothstep(0.0, 0.08, fr);
          if (peakH > h && ir > 0) {
            h = peakH;
            activeForestedDome = Math.max(activeForestedDome, smoothstep(0.10, 0.46, Math.max(u, subRidge)));
          }
        } else {
          // Jagged Eiger / Monch layered arête massif w/ sweeping rocky east-west ridge crest (Photo 8!)
          const arete = Math.abs(Math.cos(pAng * 2.5 + fpIdx * 1.15)) * 0.18
            + Math.sin(pAng * 11 + fpIdx) * 0.055
            + (spur - 0.42) * 0.20;
          const prof = Math.pow(u, 1.36) * (1.0 + arete * (1 - u * 0.25));
          const wing = Math.exp(-(((dxF + (fpIdx === 0 ? -95 : 90)) / 92) ** 2 + ((dyF + 24) / 86) ** 2)) * 0.68;
          peakH = -0.6 + Math.max(prof, wing * (0.88 + 0.25 * spur)) * (fp.height + 12);
          if (peakH > h && ir > 0) {
            const pb = smoothstep(0.08, 0.46, Math.max(u, wing * 0.8));
            h = peakH;
            if (pb > peakBlend) {
              peakBlend = pb;
              activePeak = fp;
              activeAng = pAng;
            }
          }
        }
      }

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

      // Rich jagged glacier snowfields & rock-ribbed hanging ridges on Monte Aurora, Eiger & Monch!
      if (peakBlend > 0.01 && activePeak) {
        const snowEdge = (activePeak.snowLine - 34) + Math.sin(activeAng * 10) * 24 + (spur - 0.45) * 52 + (detail - 0.5) * 28;
        const snowW = smoothstep(snowEdge - 7, snowEdge + 9, h);
        const rockRib = smoothstep(0.68, 0.90, spur) * 0.42;
        const ridgeShade = 0.82 + 0.22 * Math.sin(activeAng * 12 + ridge2 * 2.4);
        const sMix = snowW * (1 - rockRib * (1 - smoothstep(168, 222, h)));
        const pr = (cPeakBase[0] * (1 - sMix) + cSnow[0] * sMix) * (sMix > 0.5 ? 1.0 : ridgeShade);
        const pg = (cPeakBase[1] * (1 - sMix) + cSnow[1] * sMix) * (sMix > 0.5 ? 1.0 : ridgeShade);
        const pb = (cPeakBase[2] * (1 - sMix) + cSnow[2] * sMix) * (sMix > 0.5 ? 1.0 : ridgeShade);
        cr = cr * (1 - peakBlend) + pr * peakBlend;
        cg = cg * (1 - peakBlend) + pg * peakBlend;
        cb = cb * (1 - peakBlend) + pb * peakBlend;
      } else if (h > 134 && activeForestedDome < 0.35) {
        const dust = smoothstep(132, 174, h + (spur - 0.45) * 34) * 0.88;
        cr = cr * (1 - dust) + cSnow[0] * dust;
        cg = cg * (1 - dust) + cSnow[1] * dust;
        cb = cb * (1 - dust) + cSnow[2] * dust;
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

  // Shared dynamic aerial-perspective uniform updated cleanly in updateLighting()!
  const mtnUniforms = {
    uHazeCol: { value: new THREE.Color('#6f9ec9') },
    uHazeAmt: { value: 0.32 },
  };
  // World-space procedural GLSL alpine shader w/ screen-space dFdx/dFdy relief bump, dense vertical spruce
  // canopy texture, sunlit Lungern velvet-green pasture bands, Eiger fractured limestone cliffs & Como aerial haze!
  mMat.onBeforeCompile = (shader) => {
    shader.uniforms.uHazeCol = mtnUniforms.uHazeCol;
    shader.uniforms.uHazeAmt = mtnUniforms.uHazeAmt;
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
uniform float uHazeAmt;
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
float _mfbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += _mn2(p) * a;
    p = p * 2.07 + vec2(13.1, -7.7);
    a *= 0.5;
  }
  return v;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float _mRelief = 0.5;
{
  vec2 mp = vMtnW.xz;
  float alt = vMtnW.y;
  float slope = 1.0 - clamp(abs(vMtnN.y), 0.0, 1.0);
  float nMacro = _mfbm(mp * 0.0085);
  float nMid   = _mfbm(mp * 0.036 + vec2(4.2, -3.1));
  float nGully = _mfbm(vec2(mp.x * 0.048, mp.y * 0.048) + vec2(alt * 0.015));
  float nTree  = _mn2(mp * 0.24 + vec2(alt * 0.04, -alt * 0.03));
  float nFine  = _mn2(mp * 0.68 + vec2(alt * 0.14, alt * 0.10));
  float nMicro = _mn2(mp * 1.65);

  float isSnow = smoothstep(0.56, 0.78, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
  float isGreen = smoothstep(0.008, 0.075, diffuseColor.g - diffuseColor.r) * (1.0 - isSnow);
  float dSalv = length(mp - vec2(-420.0, 145.0));
  float salvMask = 1.0 - smoothstep(130.0, 245.0, dSalv);

  // Distinct Lungern / Como velvet-green lower pastures + crisp dark-emerald vertical spruce forest stands!
  float crown = nTree * 0.42 + nFine * 0.36 + nMicro * 0.22;
  vec3 deepSpruce = vec3(0.045, 0.14, 0.075);
  vec3 litPine    = vec3(0.16, 0.34, 0.14);
  vec3 pastureCol = vec3(0.32, 0.56, 0.17) * (0.86 + 0.28 * nFine);
  vec3 forestCol  = mix(deepSpruce, litPine, smoothstep(0.22, 0.76, crown));
  float lowBench  = 1.0 - smoothstep(26.0, 74.0, alt + (nMacro - 0.5) * 32.0);
  float meadowW   = clamp(smoothstep(0.46, 0.76, nMacro) * (0.55 + 0.65 * lowBench) * (1.0 - smoothstep(0.26, 0.48, slope)), 0.0, 1.0) * (1.0 - salvMask * 0.62);
  vec3 vegCol = mix(forestCol, pastureCol, meadowW * 0.72);
  // Darken natural alpine erosion gullies for crisp 3D Como ridge depth!
  vegCol *= mix(0.74, 1.12, smoothstep(0.28, 0.76, nGully));

  // Fractured Eiger / Garda layered grey limestone rock cliffs & scree chutes
  vec2 warpP = vec2(mp.x * 0.024 + mp.y * 0.018, alt * 0.056) + vec2(nMid * 2.4, nMacro * 2.1);
  float rockNoise = _mfbm(warpP * 2.2);
  float crack = abs(_mn2(warpP * 7.2) - 0.5) * 2.0;
  float crackDark = smoothstep(0.05, 0.30, crack);
  vec3 rockCol = mix(vec3(0.17, 0.20, 0.25), vec3(0.68, 0.72, 0.76), smoothstep(0.24, 0.78, rockNoise)) * (0.62 + 0.38 * crackDark);

  float rockExpose = smoothstep(0.32, 0.60, slope + (nMid - 0.5) * 0.28) * smoothstep(28.0, 84.0, alt) * (1.0 - isSnow * 0.80) * (1.0 - salvMask * 0.72);
  float salvRock = salvMask * smoothstep(0.64, 0.84, rockNoise) * smoothstep(42.0, 118.0, alt) * 0.52;
  float totalRock = clamp(rockExpose * 0.82 + salvRock, 0.0, 0.88);

  diffuseColor.rgb = mix(diffuseColor.rgb, vegCol, max(isGreen * 0.92, salvMask * 0.90 * (1.0 - isSnow)));
  diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, totalRock);

  if (isSnow > 0.01) {
    float wind = nMid * 0.55 + nFine * 0.45;
    float crev = smoothstep(0.18, 0.72, wind);
    vec3 snowCol = mix(vec3(0.70, 0.84, 0.98), vec3(1.06, 1.07, 1.10), crev);
    diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, isSnow * 0.88);
  }

  // Authentic Lake Como cool sunlit sky-blue atmospheric aerial perspective on distant mountain ridges!
  float camDist = length(cameraPosition - vMtnW);
  float hazeD = smoothstep(320.0, 1080.0, camDist) * (1.0 - smoothstep(140.0, 290.0, alt) * 0.32);
  diffuseColor.rgb = mix(diffuseColor.rgb, uHazeCol, hazeD * uHazeAmt);

  _mRelief = mix(crown * 0.75 + nGully * 0.55, rockNoise * 0.85 + crackDark * 0.55, totalRock);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 _dpx = dFdx(vViewPosition);
  vec3 _dpy = dFdy(vViewPosition);
  float _dhx = dFdx(_mRelief);
  float _dhy = dFdy(_mRelief);
  vec3 _surfGrad = normalize(normal + (_dpx * _dhx + _dpy * _dhy) * 0.042);
  if (all(equal(_surfGrad, _surfGrad))) normal = mix(normal, _surfGrad, 0.58);
}`);
  };
  mMat.customProgramCacheKey = () => 'vlc-mtn-alpine-v4';

  materials.push(mMat);
  const mMesh = new THREE.Mesh(mGeo, mMat);
  mMesh.name = 'vlc-mountain-amphitheatre';
  mMesh.receiveShadow = false;
  mMesh.castShadow = false;
  group.add(mMesh);

  // ---- 4. Walkable Shell & Invisible Shoreline Safety Curbs (for Walker & Activa BVH) ----
  const walkPos = [];
  const step = 2;
  for (let iy = 0; iy < ny; iy += step) {
    const wy = y0 + (iy / ny) * (y1 - y0);
    if (wy < -220 || wy > 175) continue;
    const iy2 = Math.min(ny, iy + step);
    for (let ix = 0; ix < nx; ix += step) {
      const wx = x0 + (ix / nx) * (x1 - x0);
      if (wx < -215 || wx > 220) continue;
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

  // Invisible vertical shoreline barrier ribbons keeping Walker & Activa from walking underwater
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
  const nearOpening = (x, y) => openings.some(([ox, oy, r]) => (x - ox) ** 2 + (y - oy) ** 2 < r * r);
  const curbB = makeBucket();
  const addSafetyRing = (poly, zBase, skipFn = null) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5;
      if (nearOpening(mx, my) || (skipFn && skipFn(mx, my))) continue;
      const p0 = [a[0], a[1], zBase], p1 = [b[0], b[1], zBase];
      const p2 = [b[0], b[1], zBase + 1.4], p3 = [a[0], a[1], zBase + 1.4];
      pushQuad(curbB, p0, p1, p2, p3, [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
      pushQuad(curbB, p1, p0, p3, p2, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
    }
  };
  addSafetyRing(spec.lake.polygon, -1.2, (mx, my) => my > -28 && mx > -87 && mx < -57);
  addSafetyRing(spec.lake.peninsula, -1.2, (mx, my) => my > -24);
  for (const isl of spec.lake.islands) addSafetyRing(isl.polygon, -1.2);
  for (const pd of spec.majorPonds) addSafetyRing(pd.polygon, pd.waterZ - 0.1);
  for (const pd of spec.pocketPonds) addSafetyRing(pd.polygon, pd.waterZ - 0.1);

  const walkTerrainGeo = new THREE.BufferGeometry();
  const mergedWalk = new Float32Array(walkPos.length + curbB.pos.length);
  mergedWalk.set(walkPos, 0);
  mergedWalk.set(curbB.pos, walkPos.length);
  walkTerrainGeo.setAttribute('position', new THREE.BufferAttribute(mergedWalk, 3));
  geometries.push(walkTerrainGeo);

  // Subtle deep floor plate far beneath lakes so reflection camera never sees void gaps
  const subFloor = new THREE.Mesh(
    new THREE.CircleGeometry(1420, 64),
    new THREE.MeshBasicMaterial({ color: '#142f38' }),
  );
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -5.2, 50);
  group.add(subFloor);
  geometries.push(subFloor.geometry);
  materials.push(subFloor.material);

  return {
    group,
    walkGeometry: walkTerrainGeo,
    mountainMat: mMat,
    terrainMat,
    updateLighting(gradeName, rain = 0) {
      embMat.roughness = 0.76 * (1 - rain * 0.62);
      embMat.envMapIntensity = 0.85 + rain * 0.75;
      if (gradeName === 'sunset') {
        mMat.color.set('#ffd2c4'); mtnUniforms.uHazeCol.value.set('#b86f88'); mtnUniforms.uHazeAmt.value = 0.28 + rain * 0.22;
      } else if (gradeName === 'golden') {
        mMat.color.set('#ffe7cc'); mtnUniforms.uHazeCol.value.set('#9ab4c8'); mtnUniforms.uHazeAmt.value = 0.26 + rain * 0.22;
      } else if (gradeName === 'dusk') {
        mMat.color.set('#a8bce0'); mtnUniforms.uHazeCol.value.set('#2c3f68'); mtnUniforms.uHazeAmt.value = 0.28 + rain * 0.22;
      } else if (gradeName === 'night') {
        mMat.color.set('#6c82a8'); mtnUniforms.uHazeCol.value.set('#0b1424'); mtnUniforms.uHazeAmt.value = 0.22;
      } else if (gradeName === 'aurora') {
        mMat.color.set('#8ad4cb'); mtnUniforms.uHazeCol.value.set('#071d28'); mtnUniforms.uHazeAmt.value = 0.16;
      } else if (gradeName === 'overcast') {
        mMat.color.set('#e8eef2'); mtnUniforms.uHazeCol.value.set('#b6c5cf'); mtnUniforms.uHazeAmt.value = 0.46 + rain * 0.26;
      } else {
        mMat.color.set('#ffffff'); mtnUniforms.uHazeCol.value.set('#5f94c9'); mtnUniforms.uHazeAmt.value = 0.34 + rain * 0.24;
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
