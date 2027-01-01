// Signature curated districts & romantic postcard landmarks of Villa Lago:
//   1. ★ Via del Tramonto — Santorini Sunset Bougainvillea Cobblestone Lantern Alley (Bookmark #1!)
//   2. ★ Scalinata Azzurra — Grand Whitewashed Stepped Lake Descent (Bookmark #2!)
//   3. Terrazza Infinito — Cantilevered Glass-Edge Infinity Pool + Pierced Brass Lanterns
//   4. Borgo Pietra — Alberobello Artisan Lane (Woven Rattan Canopy, Ristorante Rose Arch,
//      Cascading Emerald Ivy Walls, Catenary Festoon Bulb Strings, Iron Gate & 3 Conical Trulli!)
//   5. Cloud-Pruned Olive Sculpture Lawn (Lake Garda circular pebble ring & post-and-wire border)
//   6. Swiss Cottage Rose & Herb Garden (woven willow arch + sculpted classical bust pedestal)
//   7. Lake Garda Glass Limonaia (arched bronze-and-glass glowing lemon orangery!)
//   8. Collina dei Fiori Hokkaido Climbing Blossom Staircase + Hilltop Panoramic Overlook Deck
//   9. Bosco Smeraldo Sunlit Reading Glade (flagstone ring & suspended teak swing!)
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  Frame2D, addBeam, addBox, addCyl, addRotBox, addSphere,
  buildBucketGeo, makeBucket, pushQuad, rgb, samplePolyline,
} from './geo.js';
import { getNeutralTex, patchBotanicalCard, patchStaggeredWindows } from './pbr.js';
import { stampWindowRooms } from './window-rooms.js';

export function buildDistricts(viewer, spec, sampler, sharedUniforms = null) {
  const rnd = mulberry32(spec.seed ^ 0x3b8e51);
  const group = new THREE.Group();
  group.name = 'lake-city-districts';
  const geometries = [];
  const materials = [];

  const B = {
    whitewash: makeBucket(),
    limestone: makeBucket(),
    dryStone: makeBucket(),
    slate: makeBucket(),
    teak: makeBucket(),
    rattan: makeBucket(),
    iron: makeBucket(),
    brass: makeBucket(),
    cobalt: makeBucket(),
    clay: makeBucket(),
    glass: makeBucket(),
    poolWater: makeBucket(),
    fabric: makeBucket(),
    ivy: makeBucket(),
    boug: makeBucket(),
    bloom: makeBucket(),
    pebble: makeBucket(),
    lampGlow: makeBucket(),
    festoonGlow: makeBucket(),
    winWarm: makeBucket(),
  };
  const walkB = makeBucket();
  const obstacleB = makeBucket();
  const districtPlants = [];
  const dreamOn = Boolean(spec.dream?.enabled);

  const cWW = rgb('#f7f5f0');
  const cWarmWW = rgb('#f1ebe0');
  const cLime = rgb('#e7dfd0');
  const cDry = rgb('#8a8880');
  const cDryCone = rgb('#79766f');
  const cSlate = rgb('#4f575f');
  const cTeak = rgb('#8c5b36');
  const cRattan = rgb('#c9a878');
  const cIron = rgb('#292d33');
  const cBrass = rgb('#c9a459');
  const cCobalt = rgb('#0d52d4');
  const cCobaltDeep = rgb('#0a3da6');
  const cClay = rgb('#b96f4b');
  const cIvy = rgb('#4a7f42');
  const cBougA = rgb('#e82476');
  const cBougB = rgb('#ff5c9e');
  const alleyLights = [];
  const cLav = rgb('#8b68c4');
  const cLamp = rgb('#ffdf9e');
  const cFest = rgb('#ffe6a8');
  const cWin = rgb('#ffcf82');

  const zLand = (x, y) => sampler.landHeight(x, y);

  // =========================================================================
  // 1. ★ VIA DEL TRAMONTO — Sunset Bougainvillea Cobblestone Lantern Alley!
  // =========================================================================
  const tramPath = spec.paths.find((p) => p.id === 'via-del-tramonto');
  if (tramPath) {
    const samples = samplePolyline(tramPath.points, 3.2);
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i], b = samples[i + 1];
      const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const yaw = Math.atan2(b.y - a.y, b.x - a.x);
      const z = zLand(mx, my);
      // Skip right at ends so alley opens smoothly onto Grand Promenade & Viale Verde
      if (i === 0 || i === samples.length - 2) continue;

      for (const side of [-1, 1]) {
        const off = side * 1.95;
        const wx = mx + a.nx * off, wy = my + a.ny * off;
        // Organic varying sculpted whitewashed Santorini village wall heights (2.1..4.2 m!)
        const h = (i % 3 === 0 ? 4.1 : i % 2 === 0 ? 3.2 : 2.15) + (side > 0 ? 0.35 : 0);
        // Leave a charming arched cobalt wicket gate pocket at i=4, side=1 and i=10, side=-1!
        const isGate = (i === 4 && side > 0) || (i === 10 && side < 0);
        if (isGate) {
          addRotBox(B.whitewash, wx, wy, z + 0.65, len * 0.28, 0.42, 1.3, yaw, cWW);
          addRotBox(B.cobalt, wx, wy, z + 0.62, 1.15, 0.12, 1.18, yaw, cCobalt);
          for (let p = -2; p <= 2; p++) {
            const gx = wx + a.tx * p * 0.21, gy = wy + a.ty * p * 0.21;
            addCyl(B.cobalt, gx, gy, z + 0.1, z + 1.25, 0.032, 0.032, 6, cCobalt);
          }
          continue;
        }
        addRotBox(B.whitewash, wx, wy, z + h * 0.5, len + 0.14, 0.46, h, yaw, cWW, 2.2, 0.88);
        // Rounded sculptural coping cap
        addRotBox(B.whitewash, wx, wy, z + h + 0.08, len + 0.18, 0.52, 0.18, yaw, rgb('#fbfaf7'), 2.2);
        // Subtle recessed glowing warm cottage window w/ electric cobalt Oia louvered shutters (Photo 2!)
        if (h > 3.4) {
          const ix = wx - a.nx * side * 0.24, iy = wy - a.ny * side * 0.24;
          addRotBox(B.winWarm, ix, iy, z + 2.25, 0.92, 0.08, 1.25, yaw, cWin);
          addRotBox(B.cobalt, ix, iy, z + 1.60, 1.06, 0.14, 0.08, yaw, cCobalt);
          for (const sh of [-0.66, 0.66]) {
            addRotBox(B.cobalt, ix + a.tx * sh, iy + a.ty * sh, z + 2.25, 0.36, 0.09, 1.24, yaw, cCobalt);
          }
        }
        // Iconic Oia Santorini electric cobalt-blue twin-paneled Greek door inset on mid-alley walls (Photo 2!)
        if ((i === 2 && side < 0) || (i === 7 && side > 0) || (i === 12 && side < 0)) {
          const dx = wx - a.nx * side * 0.23, dy = wy - a.ny * side * 0.23;
          addRotBox(B.cobalt, dx, dy, z + 1.08, 1.32, 0.09, 2.12, yaw, cCobalt);
          for (const ds of [-0.30, 0.30]) {
            addRotBox(B.cobalt, dx + a.tx * ds, dy + a.ty * ds, z + 0.62, 0.44, 0.12, 0.68, yaw, cCobaltDeep);
            addRotBox(B.cobalt, dx + a.tx * ds, dy + a.ty * ds, z + 1.52, 0.44, 0.12, 0.72, yaw, cCobaltDeep);
          }
          // Subtle glass transom light & dark iron handle latch
          addRotBox(B.whitewash, dx, dy, z + 0.05, 1.48, 0.22, 0.10, yaw, rgb('#fbfaf7'));
          addRotBox(B.iron, dx + a.tx * 0.05, dy + a.ty * 0.05, z + 1.02, 0.14, 0.16, 0.04, yaw, cIron);
        }
        // Ornate hanging 2400K brass wall-bracket lanterns along BOTH alley walls!
        if (i % 2 === (side > 0 ? 0 : 1)) {
          const bx = wx - a.nx * side * 0.22, by = wy - a.ny * side * 0.22;
          const lx = wx - a.nx * side * 0.58, ly = wy - a.ny * side * 0.58;
          addBeam(B.iron, [bx, by, z + 2.55], [lx, ly, z + 2.66], 0.025, cIron);
          addCyl(B.brass, lx, ly, z + 2.48, z + 2.64, 0.14, 0.045, 8, cBrass);
          addSphere(B.lampGlow, lx, ly, z + 2.34, 0.12, 0.12, 0.16, 10, 7, cLamp);
          if (i % 4 === 0 || i === 6 || i === 10) {
            alleyLights.push({
              pos: new THREE.Vector3(lx, z + 2.22, -ly),
              color: 0xff9f42,
              distance: 14,
              decay: 1.7,
              intensity: 0,
            });
          }
        }
        // Terracotta clay pots & cobalt amphorae lining low wall ledges w/ delicate fine floral clusters!
        if (i % 2 === 0) {
          const px = wx - a.nx * side * 0.42, py = wy - a.ny * side * 0.42;
          const pz = h < 2.4 ? z + h + 0.14 : z + 0.05;
          addCyl(i % 4 === 0 ? B.cobalt : B.clay, px, py, pz, pz + 0.44, 0.16, 0.24, 12, i % 4 === 0 ? cCobalt : cClay);
          for (let f = 0; f < 5; f++) {
            const fa = (f / 5) * Math.PI * 2 + i;
            addSphere(B.ivy, px + Math.cos(fa) * 0.11, py + Math.sin(fa) * 0.11, pz + 0.52 + (f % 2) * 0.05, 0.12, 0.11, 0.09, 7, 5, cIvy);
            addSphere(B.boug, px + Math.cos(fa + 0.5) * 0.12, py + Math.sin(fa + 0.5) * 0.12, pz + 0.62 + (f % 2) * 0.06, 0.10, 0.10, 0.08, 7, 5, f % 2 === 0 ? cBougA : cBougB);
          }
        }
        // Climb real feathery bougainvillea_cascade plants along alley corners!
        if (i % 3 === 1 && side < 0) {
          districtPlants.push({ species: 'bougainvillea_cascade', x: wx - a.nx * side * 0.45, y: wy - a.ny * side * 0.45, z, scale: 1.25, rot: yaw });
        }
        // Collision keeping Walker inside the atmospheric lane
        addRotBox(obstacleB, wx, wy, z + 1.2, len, 0.48, 2.4, yaw);
      }

      // Overhead crisp white timber pergolas (raised cleanly to 3.72 m; skip i===1 near lake mouth so sunset sky blazes wide!)
      if (i > 1 && i % 3 === 1 && i < samples.length - 2) {
        const zp = z + 3.72;
        const pL = [mx + a.nx * 2.05, my + a.ny * 2.05, zp];
        const pR = [mx - a.nx * 2.05, my - a.ny * 2.05, zp];
        addBeam(B.whitewash, pL, pR, 0.078, cWW, 6);
        for (let r = -2; r <= 2; r++) {
          const rx = mx + a.tx * r * 0.46, ry = my + a.ty * r * 0.46;
          addBeam(B.whitewash, [rx + a.nx * 1.9, ry + a.ny * 1.9, zp + 0.09],
            [rx - a.nx * 1.9, ry - a.ny * 1.9, zp + 0.09], 0.042, cWW, 5);
        }
        // Delicate cascading bougainvillea florets clustered toward the sides so sunset sky stays open!
        for (let k = 0; k < 22; k++) {
          const sideSign = k % 2 === 0 ? 1 : -1;
          const edgeDist = 0.55 + rnd() * 1.38;
          const bx = mx + a.nx * sideSign * edgeDist + (rnd() - 0.5) * 1.05;
          const by = my + a.ny * sideSign * edgeDist + (rnd() - 0.5) * 1.05;
          const droop = 0.08 + (edgeDist / 1.9) * 0.52 + rnd() * 0.34;
          if (k % 2 === 0) {
            addSphere(B.ivy, bx, by, zp + 0.14 - droop * 0.45, 0.16 + rnd() * 0.06, 0.15 + rnd() * 0.06, 0.11, 7, 5, cIvy);
          }
          addSphere(B.boug, bx + (rnd() - 0.5) * 0.18, by + (rnd() - 0.5) * 0.18, zp + 0.10 - droop * 0.65,
            0.13 + rnd() * 0.07, 0.12 + rnd() * 0.07, 0.10 + rnd() * 0.05, 7, 5, k % 3 === 0 ? cBougB : cBougA);
        }
      }
    }
    // Iconic small whitewashed sunlit blue-cupola focal bell-arch cresting the south vista of the alley!
    const domeZ = zLand(-14.2, -13.0);
    addCyl(B.whitewash, -14.2, -13.0, domeZ, domeZ + 3.4, 1.35, 1.35, 14, cWW);
    addSphere(B.cobalt, -14.2, -13.0, domeZ + 3.55, 1.28, 1.28, 0.92, 14, 8, cCobalt);
    addCyl(B.whitewash, -14.2, -13.0, domeZ + 4.4, domeZ + 4.82, 0.10, 0.08, 6, cWW);
  }

  // =========================================================================
  // 2. ★ SCALINATA AZZURRA — Grand Whitewashed Stepped Lake Descent!
  // =========================================================================
  const sc = spec.districts.scalinataAzzurra;
  if (sc) {
    const steps = 28;
    const hw = sc.width * 0.5;
    const dy = (sc.yTop - sc.yBottom) / steps;
    const dz = (sc.zTop - sc.zBottom) / steps;
    // Slightly elevate mid-section gracefully for classic Santorini sculpted cascade drama!
    for (let i = 0; i < steps; i++) {
      const y0 = sc.yBottom + i * dy;
      const y1 = y0 + dy + 0.04;
      const t = i / steps;
      const hump = Math.sin(t * Math.PI) * 1.15;
      const zt = sc.zBottom + t * (sc.zTop - sc.zBottom) + hump + 0.14;
      // Crisp whitewashed outer tread + dark-slate central runner inlay!
      addBox(B.whitewash, sc.x - hw, y0, -0.8, sc.x + hw, y1, zt, cWW, 1.8);
      addBox(B.slate, sc.x - hw + 0.42, y0 + 0.06, zt - 0.02, sc.x + hw - 0.42, y1 - 0.02, zt + 0.03, cSlate, 1.2);
      addBox(walkB, sc.x - hw, y0, zt - 0.10, sc.x + hw, y1, zt + 0.03);

      // Sculpted rounded stepped whitewashed side parapet walls
      for (const s of [-1, 1]) {
        const px0 = s < 0 ? sc.x - hw - 0.42 : sc.x + hw;
        addBox(B.whitewash, px0, y0, -0.8, px0 + 0.42, y1, zt + 0.72, cWW, 1.8, 0.92);
        addSphere(B.whitewash, px0 + 0.21, (y0 + y1) * 0.5, zt + 0.74, 0.23, dy * 0.58, 0.14, 6, 4, rgb('#fbfaf7'));
        if (i % 5 === 2) {
          addCyl(s > 0 ? B.clay : B.cobalt, px0 + 0.21, (y0 + y1) * 0.5, zt + 0.80, zt + 1.16, 0.14, 0.20, 8, s > 0 ? cClay : cCobalt);
          addSphere(B.ivy, px0 + 0.21, (y0 + y1) * 0.5, zt + 1.26, 0.26, 0.26, 0.20, 6, 4, cIvy);
          addSphere(B.boug, px0 + 0.21, (y0 + y1) * 0.5, zt + 1.38, 0.20, 0.20, 0.14, 5, 3, cBougB);
        }
        // Subtle warm-amber recessed Cycladic wall step-light inset on alternate inner parapet faces!
        if (i % 4 === (s > 0 ? 1 : 3)) {
          const lx = s < 0 ? sc.x - hw + 0.02 : sc.x + hw - 0.02;
          addBox(B.lampGlow, lx - 0.04, (y0 + y1) * 0.5 - 0.09, zt + 0.18, lx + 0.04, (y0 + y1) * 0.5 + 0.09, zt + 0.28, cLamp);
        }
      }
    }
    // Overhanging white pergola draped with magenta bougainvillea crowning the top stair crest!
    const topY = sc.yTop - 5.0;
    const topZ = sc.zTop + 0.72;
    for (const s of [-1, 1]) {
      addBox(B.whitewash, sc.x + s * (hw + 0.12) - 0.18, topY - 0.18, topZ - 0.5, sc.x + s * (hw + 0.12) + 0.18, topY + 0.18, topZ + 2.8, cWW);
      addBox(B.whitewash, sc.x + s * (hw + 0.12) - 0.18, topY + 3.2, topZ - 0.5, sc.x + s * (hw + 0.12) + 0.18, topY + 3.56, topZ + 2.8, cWW);
    }
    for (let u = -hw - 0.4; u <= hw + 0.4; u += 0.55) {
      addBox(B.whitewash, sc.x + u - 0.05, topY - 0.35, topZ + 2.75, sc.x + u + 0.05, topY + 3.75, topZ + 2.90, cWW);
    }
    for (let k = 0; k < 14; k++) {
      const bx = sc.x + (rnd() - 0.5) * (sc.width + 0.8);
      const by = topY + rnd() * 3.6;
      addSphere(B.boug, bx, by, topZ + 2.75 - rnd() * 0.45, 0.48, 0.44, 0.34, 6, 4, k % 2 === 0 ? cBougA : cBougB);
    }
    // Flanking sunlit cream lounge terrace & sun parasols midway down overlooking sapphire lake!
    const midY = (sc.yBottom + sc.yTop) * 0.5 - 3.0;
    const midZ = sc.zBottom + 1.55;
    addBox(B.whitewash, sc.x - hw - 4.8, midY - 3.0, -0.8, sc.x - hw, midY + 3.0, midZ, cWW);
    addCyl(B.teak, sc.x - hw - 2.4, midY, midZ, midZ + 2.45, 0.04, 0.035, 6, cTeak);
    addCyl(B.fabric, sc.x - hw - 2.4, midY, midZ + 2.05, midZ + 2.58, 1.75, 0.06, 10, rgb('#f6f1e4'));
    addBox(B.fabric, sc.x - hw - 3.6, midY - 1.6, midZ + 0.02, sc.x - hw - 1.4, midY - 0.7, midZ + 0.34, rgb('#f8f5ef'));
    addBox(B.fabric, sc.x - hw - 3.6, midY + 0.7, midZ + 0.02, sc.x - hw - 1.4, midY + 1.6, midZ + 0.34, rgb('#f8f5ef'));
    // Small glowing turquoise plunge court tucked beside the terrace (echoing Bookmark #2!)
    addBox(B.poolWater, sc.x + hw + 0.4, midY - 2.4, midZ - 0.25, sc.x + hw + 4.4, midY + 2.4, midZ - 0.04, rgb('#36e0d0'));
    addBox(B.whitewash, sc.x + hw + 0.1, midY - 2.7, -0.8, sc.x + hw + 4.7, midY + 2.7, midZ - 0.10, cWW);
  }

  // =========================================================================
  // 3. TERRAZZA INFINITO — Cantilevered Infinity Pool & Pierced Brass Lanterns!
  // =========================================================================
  const inf = spec.districts.terrazzaInfinito;
  if (inf) {
    const [ix, iy] = inf.center;
    const [iw, id] = inf.size;
    const hw = iw * 0.5, hd = id * 0.5;
    const zt = inf.z;
    // Sculpted whitewashed arched podium base rising gracefully above Bellagio Piazza!
    addBox(B.whitewash, ix - hw, iy - hd, -0.75, ix + hw, iy + hd, zt, cWW, 2.2, 0.86);
    addBox(B.limestone, ix - hw - 0.16, iy - hd - 0.16, zt - 0.08, ix + hw + 0.16, iy + hd + 0.16, zt + 0.06, cLime, 1.6);
    addBox(walkB, ix - hw, iy - 0.5, zt - 0.06, ix + hw, iy + hd, zt + 0.06);

    // Cantilevered luminous turquoise infinity pool on the south lake-facing half!
    addBox(B.cobalt, ix - hw + 0.35, iy - hd + 0.22, zt - 0.18, ix + hw - 0.35, iy - 0.65, zt + 0.02, rgb('#19a4b8'));
    addBox(B.poolWater, ix - hw + 0.32, iy - hd + 0.14, zt + 0.02, ix + hw - 0.32, iy - 0.62, zt + 0.14, rgb('#3de8dc'));
    // Clear glass infinity edge along south rim
    addBox(B.glass, ix - hw + 0.25, iy - hd - 0.02, zt, ix + hw - 0.25, iy - hd + 0.12, zt + 0.22, rgb('#a4e8ef'));

    // Lounge deck north half: pergola draped in crimson-magenta bougainvillea + 4 ORNATE PIERCED-BRASS LANTERNS!
    for (const u of [-hw + 0.55, 0, hw - 0.55]) {
      for (const v of [0.1, hd - 0.55]) {
        addBox(B.whitewash, ix + u - 0.20, iy + v - 0.20, zt + 0.06, ix + u + 0.20, iy + v + 0.20, zt + 3.15, cWW);
      }
    }
    addBox(B.whitewash, ix - hw + 0.2, iy - 0.1, zt + 3.12, ix + hw - 0.2, iy + hd - 0.2, zt + 3.28, cWW);
    for (let u = -hw + 0.8; u <= hw - 0.8; u += 0.65) {
      addBox(B.teak, ix + u - 0.05, iy - 0.3, zt + 3.04, ix + u + 0.05, iy + hd, zt + 3.14, cTeak);
    }
    // 4 Ornate Moroccan/Mediterranean pierced-brass pendant lanterns!
    for (const lu of [-4.6, -1.6, 1.6, 4.6]) {
      const lx = ix + lu, ly = iy + 1.6;
      addCyl(B.brass, lx, ly, zt + 2.38, zt + 3.10, 0.018, 0.018, 6, cBrass);
      addCyl(B.brass, lx, ly, zt + 2.22, zt + 2.40, 0.22, 0.05, 8, cBrass);
      addSphere(B.lampGlow, lx, ly, zt + 2.02, 0.20, 0.20, 0.24, 10, 6, cLamp);
      addCyl(B.brass, lx, ly, zt + 1.68, zt + 1.84, 0.03, 0.18, 8, cBrass);
    }
    // Rich bougainvillea curtain crowning the front pergola beam!
    for (let k = 0; k < 22; k++) {
      const bx = ix - hw + 0.6 + (k / 21) * (iw - 1.2);
      const by = iy - 0.15 + (rnd() - 0.5) * 0.7;
      addSphere(B.boug, bx, by, zt + 3.02 - rnd() * 0.62, 0.52, 0.42, 0.38, 6, 4, k % 2 === 0 ? cBougA : cBougB);
    }
    // 2 Blue-mosaic round brunch tables + purple lavender urn centerpieces!
    for (const tu of [-3.2, 3.2]) {
      const tx = ix + tu, ty = iy + 2.45;
      addCyl(B.iron, tx, ty, zt + 0.06, zt + 0.76, 0.05, 0.05, 6, cIron);
      addCyl(B.cobalt, tx, ty, zt + 0.76, zt + 0.83, 0.92, 0.92, 16, rgb('#2a68b8'));
      addCyl(B.whitewash, tx, ty, zt + 0.83, zt + 1.08, 0.12, 0.17, 10, cWW);
      addSphere(B.bloom, tx, ty, zt + 1.24, 0.30, 0.30, 0.22, 7, 5, cLav);
      for (const a of [0, 1.57, 3.14, 4.71]) {
        addCyl(B.fabric, tx + Math.cos(a) * 1.18, ty + Math.sin(a) * 1.18, zt + 0.06, zt + 0.50, 0.26, 0.24, 8, rgb('#f4efe5'));
      }
    }
    // Climbable east side access staircase up onto Terrazza Infinito
    const stN = 14;
    for (let s = 0; s < stN; s++) {
      const sz = -0.58 + ((s + 1) / stN) * (zt + 0.62);
      const sy = iy + hd + 4.2 - s * 0.34;
      addBox(B.limestone, ix + hw - 2.6, sy - 0.38, -0.7, ix + hw, sy, sz, cLime);
      addBox(walkB, ix + hw - 2.6, sy - 0.38, sz - 0.10, ix + hw, sy, sz);
    }
    addBox(obstacleB, ix - hw, iy - hd, -0.7, ix + hw, iy - 0.4, zt + 0.5);
  }

  // =========================================================================
  // 4. BORGO PIETRA — Alberobello Artisan Lane, Ivy, Festoons & 3 Trulli!
  // =========================================================================
  const borgo = spec.districts.borgoPietra;
  if (borgo) {
    // 3 Charming whitewashed conical dry-stone TRULLO artisan café follies with pinnacle finials!
    for (const tr of borgo.trulli) {
      const [tx, ty] = tr.pos;
      const z = zLand(tx, ty);
      const wallH = tr.h * 0.46;
      addCyl(B.whitewash, tx, ty, z - 0.2, z + wallH, tr.r, tr.r * 0.96, 16, cWarmWW, 1.8, true, 0.88);
      // Stacked rustic grey dry-stone conical roof + carved limestone pinnacle!
      addCyl(B.dryStone, tx, ty, z + wallH - 0.08, z + tr.h, tr.r * 1.08, 0.26, 18, cDryCone, 1.4);
      addCyl(B.whitewash, tx, ty, z + tr.h, z + tr.h + 0.34, 0.26, 0.18, 10, cWW);
      addSphere(B.whitewash, tx, ty, z + tr.h + 0.48, 0.18, 0.18, 0.22, 8, 5, cWW);
      // Sculpted stone-arch Ristorante / Gelateria doorway facing the artisan lane!
      const f = new Frame2D(tx, ty, z, -0.75);
      f.box(B.whitewash, -1.15, -tr.r - 0.32, 0, 1.15, -tr.r + 0.35, 2.38, cWarmWW);
      f.box(B.winWarm, -0.72, -tr.r - 0.36, 0.06, 0.72, -tr.r - 0.24, 1.98, cWin);
      f.arch(B.limestone, -0.82, 0.82, -tr.r - 0.40, -tr.r - 0.18, 1.62, 2.15, 2.40, 8, cLime);
      // Flanking white ceramic pots bursting with tall climbing crimson-pink roses!
      for (const s of [-1, 1]) {
        const pp = f.pt(s * 0.98, -tr.r - 0.45, 0);
        addCyl(B.whitewash, pp[0], pp[1], z, z + 0.48, 0.18, 0.26, 9, cWW);
        if (dreamOn) districtPlants.push({ species: 'rose_bush', x: pp[0], y: pp[1], raise: 0.62, scale: 1.3, dreamRot: s * 1.3 + tx });
        for (let k = 0; k < (dreamOn ? 0 : 5); k++) {
          addSphere(B.ivy, pp[0], pp[1], z + 0.68 + k * 0.36, 0.26, 0.24, 0.24, 5, 3, cIvy);
          addSphere(B.boug, pp[0] + (rnd() - 0.5) * 0.18, pp[1] + (rnd() - 0.5) * 0.18, z + 0.72 + k * 0.36, 0.20, 0.20, 0.18, 5, 3, cBougB);
        }
      }
      // Classic curved black wrought-iron lamp bracket above doorway
      const lb0 = f.pt(0.95, -tr.r - 0.32, 2.55), lb1 = f.pt(0.95, -tr.r - 0.98, 2.68);
      addBeam(B.iron, lb0, lb1, 0.028, cIron);
      addCyl(B.whitewash, lb1[0], lb1[1], lb1[2] - 0.12, lb1[2] + 0.04, 0.22, 0.06, 8, cWW);
      addSphere(B.lampGlow, lb1[0], lb1[1], lb1[2] - 0.18, 0.12, 0.12, 0.14, 7, 5, cLamp);
      addRotBox(obstacleB, tx, ty, z + 2, tr.r * 1.85, tr.r * 1.85, 4, 0);
    }

    // Cascading EMERALD IVY living walls + overhead CATENARY FESTOON BULB GARLANDS + Woven Rattan Canopy!
    const bPath = spec.paths.find((p) => p.id === 'borgo-pietra-lane');
    if (bPath) {
      const smps = samplePolyline(bPath.points, 3.8);
      for (let i = 1; i < smps.length - 1; i++) {
        const s = smps[i];
        const z = zLand(s.x, s.y);
        const pL = [s.x + s.nx * 2.55, s.y + s.ny * 2.55, z + 4.15];
        const pR = [s.x - s.nx * 2.55, s.y - s.ny * 2.55, z + 4.15];
        // Low slim whitewashed pole / pilaster supporting overhead string lights & feathery ivy drapes
        if (i % 2 === 1) {
          for (const side of [-1, 1]) {
            const wx = s.x + s.nx * side * 2.65, wy = s.y + s.ny * side * 2.65;
            addCyl(B.whitewash, wx, wy, z, z + 4.22, 0.16, 0.14, 10, cWarmWW);
            if (i >= 3) {
              districtPlants.push({ species: 'ivy_curtain', x: wx - s.nx * side * 0.24, y: wy - s.ny * side * 0.24, z: z + 0.1, scale: 1.15, rot: Math.atan2(s.ty, s.tx) });
              // Dream: the ivy itself climbs to the string lights (no leaf balls)
              if (dreamOn) districtPlants.push({ species: 'ivy_curtain', x: wx - s.nx * side * 0.20, y: wy - s.ny * side * 0.20, raise: 2.0, scale: 0.92, dreamRot: Math.atan2(s.ty, s.tx) });
              for (let k = 0; k < (dreamOn ? 0 : 12); k++) {
                const a0 = k * 2.2 + i;
                addSphere(B.ivy, wx - s.nx * side * 0.16 + Math.cos(a0) * 0.22, wy - s.ny * side * 0.16 + Math.sin(a0) * 0.22,
                  z + 0.85 + k * 0.27, 0.15, 0.14, 0.12, 7, 5, k % 2 === 0 ? cIvy : rgb('#3d7234'));
              }
            }
          }
        }
        // Catenary sagging warm tungsten festoon bulb string across the alley!
        const nSeg = 7;
        for (let k = 0; k < nSeg; k++) {
          const t0 = k / nSeg, t1 = (k + 1) / nSeg;
          const sag0 = Math.sin(t0 * Math.PI) * 0.48;
          const sag1 = Math.sin(t1 * Math.PI) * 0.48;
          const q0 = [pL[0] + (pR[0] - pL[0]) * t0, pL[1] + (pR[1] - pL[1]) * t0, pL[2] - sag0];
          const q1 = [pL[0] + (pR[0] - pL[0]) * t1, pL[1] + (pR[1] - pL[1]) * t1, pL[2] - sag1];
          addBeam(B.iron, q0, q1, 0.012, cIron, 4);
          if (k > 0) addSphere(B.festoonGlow, q0[0], q0[1], q0[2] - 0.08, 0.068, 0.068, 0.085, 5, 4, cFest);
        }
        // First 4 bays: Mediterranean hanging WOVEN-RATTAN CIRCULAR SHADE DISCS (Video 3 00:01!)
        if (i <= 4) {
          for (const fOff of [0.28, 0.52, 0.74]) {
            const dx = pL[0] + (pR[0] - pL[0]) * fOff + (rnd() - 0.5) * 0.3;
            const dy = pL[1] + (pR[1] - pL[1]) * fOff + (rnd() - 0.5) * 0.3;
            const dz = pL[2] - 0.38 - rnd() * 0.35;
            const rr = 0.42 + rnd() * 0.24;
            const cShade = rnd() < 0.5 ? cRattan : rgb('#b58d5e');
            if (dreamOn) { // a shallow woven cone with a turned rim, round to the eye from right below
              addCyl(B.rattan, dx, dy, dz + 0.022, dz + 0.16, rr, rr * 0.22, 30, cShade);
              addCyl(B.rattan, dx, dy, dz, dz + 0.026, rr * 1.015, rr * 1.015, 30, rgb('#8f6b42'));
              addCyl(B.clay, dx, dy, dz + 0.15, dz + 0.20, rr * 0.20, rr * 0.10, 12, cClay);
              continue;
            }
            addCyl(B.rattan, dx, dy, dz, dz + 0.045, rr, rr * 0.86, 12, cShade);
            addCyl(B.clay, dx, dy, dz + 0.045, dz + 0.08, rr * 0.34, rr * 0.34, 8, cClay);
          }
        }
      }
      // Wrought-iron arched garden vista gate welcoming into West Mirror Pond!
      const endS = smps[smps.length - 1];
      const gz = zLand(endS.x, endS.y);
      const gf = new Frame2D(endS.x, endS.y, gz, Math.atan2(endS.ty, endS.tx) + Math.PI * 0.5);
      for (const s of [-1, 1]) {
        gf.box(B.whitewash, s * 2.0 - 0.24, -0.24, 0, s * 2.0 + 0.24, 0.24, 2.55, cWarmWW);
        // Open ajar wrought-iron gate leaf tucked neatly against pier so Activa & avatar pass freely!
        gf.box(B.iron, s * 1.72 - 0.04, 0.0, 0.12, s * 1.72 + 0.04, 1.35, 2.15, cIron);
      }
    }
  }

  // =========================================================================
  // 5. CLOUD-PRUNED OLIVE SCULPTURE LAWN (Limone sul Garda, u05!)
  // =========================================================================
  const ol = spec.districts.oliveSculptureLawn;
  if (ol) {
    const [ox, oy] = ol.center;
    const z = zLand(ox, oy);
    // Circular pale-pebble gravel ring around the ancient cloud-pruned olive trunk!
    addCyl(B.pebble, ox, oy, z - 0.02, z + 0.055, 3.15, 3.15, 28, rgb('#e0d8c9'), 0.9);
    addCyl(B.limestone, ox, oy, z - 0.01, z + 0.075, 3.30, 3.28, 28, cLime, 1.4);
    // Slim dark post-and-wire low decorative garden border (with wide opening toward promenade)
    for (let i = 0; i < 14; i++) {
      const a0 = (i / 14) * Math.PI * 2;
      const a1 = ((i + 1) / 14) * Math.PI * 2;
      if (a0 > 4.2 && a0 < 5.2) continue;
      const p0 = [ox + Math.cos(a0) * ol.radius, oy + Math.sin(a0) * ol.radius, z];
      const p1 = [ox + Math.cos(a1) * ol.radius, oy + Math.sin(a1) * ol.radius, z];
      addCyl(B.iron, p0[0], p0[1], z, z + 0.56, 0.025, 0.025, 5, cIron);
      addBeam(B.iron, [p0[0], p0[1], z + 0.48], [p1[0], p1[1], z + 0.48], 0.012, cIron, 4);
      addBeam(B.iron, [p0[0], p0[1], z + 0.24], [p1[0], p1[1], z + 0.24], 0.010, cIron, 4);
    }
    // Delicate calibrated Provençal herb, sage & wildflower garden border tufts (replaces oversized dome blobs!)
    const bCols = [rgb('#9b6c88'), rgb('#b87a6a'), rgb('#c9a868'), rgb('#8674a6')];
    for (let i = 0; i < 34; i++) {
      const a = 0.18 + (i / 34) * 3.65;
      const r = ol.radius - 0.85 + (rnd() - 0.5) * 0.65;
      const fx = ox + Math.cos(a) * r, fy = oy + Math.sin(a) * r;
      const foliageS = 0.18 + rnd() * 0.12;
      addSphere(B.ivy, fx, fy, z + 0.09, foliageS, foliageS * 0.92, 0.11 + rnd() * 0.05, 6, 4, cIvy);
      for (let b = 0; b < 3; b++) {
        const ba = rnd() * Math.PI * 2, br = 0.04 + rnd() * 0.14;
        addSphere(B.bloom, fx + Math.cos(ba) * br, fy + Math.sin(ba) * br, z + 0.16 + rnd() * 0.07,
          0.07 + rnd() * 0.04, 0.07 + rnd() * 0.04, 0.06 + rnd() * 0.03, 5, 4, bCols[(Math.floor(i / 8) + b) % bCols.length]);
      }
    }
    districtPlants.push({ species: 'cloud_olive', x: ox, y: oy, z: z + 0.05, scale: 1.25 });
  }

  // =========================================================================
  // 6. SWISS COTTAGE ROSE & HERB GARDEN (u09 — Willow Arch + Classical Bust!)
  // =========================================================================
  const sw = spec.districts.swissGarden;
  if (sw) {
    const [sx, sy] = sw.center;
    const z = zLand(sx, sy);
    // Natural woven-branch willow garden arch straddling the stepping-stone path!
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI * (i / segs), a1 = Math.PI * ((i + 1) / segs);
      const q0 = [sx + Math.cos(a0) * 1.45, sy, z + 1.15 + Math.sin(a0) * 1.48];
      const q1 = [sx + Math.cos(a1) * 1.45, sy, z + 1.15 + Math.sin(a1) * 1.48];
      addBeam(B.teak, q0, q1, 0.11, rgb('#59412d'), 6);
      if (i % 2 === 0) addSphere(B.ivy, q0[0], q0[1], q0[2], 0.26, 0.28, 0.24, 5, 3, cIvy);
      if (i % 3 === 1) addSphere(B.bloom, q0[0], q0[1] - 0.14, q0[2], 0.18, 0.18, 0.16, 5, 3, rgb('#f4c4a8'));
    }
    addCyl(B.teak, sx - 1.45, sy, z, z + 1.18, 0.12, 0.11, 6, rgb('#59412d'));
    addCyl(B.teak, sx + 1.45, sy, z, z + 1.18, 0.12, 0.11, 6, rgb('#59412d'));

    // Sculpted classical limestone garden bust on fluted pedestal (u09!)
    const bx = sx - 2.6, by = sy - 1.8;
    addBox(B.limestone, bx - 0.34, by - 0.34, z, bx + 0.34, by + 0.34, z + 0.18, cLime);
    addCyl(B.limestone, bx, by, z + 0.18, z + 1.12, 0.20, 0.18, 10, cLime);
    addBox(B.limestone, bx - 0.28, by - 0.28, z + 1.12, bx + 0.28, by + 0.28, z + 1.24, cWW);
    addSphere(B.whitewash, bx, by, z + 1.42, 0.24, 0.14, 0.16, 8, 5, cWW);
    addSphere(B.whitewash, bx, by, z + 1.70, 0.14, 0.15, 0.19, 8, 6, cWW);
    addSphere(B.bloom, bx, by, z + 1.88, 0.17, 0.16, 0.08, 7, 4, rgb('#d87c9a')); // floral crown!

    // Circular raised herb & heirloom peach-rose / blue-cornflower garden rings
    const ringCols = [rgb('#f7c6aa'), rgb('#5c88d6'), rgb('#f5f1e6'), rgb('#a884d4')];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const rx = sx + Math.cos(a) * 4.4, ry = sy + Math.sin(a) * 3.8;
      if (Math.abs(rx - sx) < 1.4) continue;
      addSphere(B.ivy, rx, ry, z + 0.26, 0.56, 0.52, 0.34, 6, 4, rgb('#406b34'));
      addSphere(B.bloom, rx, ry, z + 0.48, 0.34, 0.32, 0.22, 5, 3, ringCols[i % ringCols.length]);
    }
  }

  // =========================================================================
  // 7. LAKE GARDA GLASS LIMONAIA (Botanical Lemon Orangery — Original Jewel!)
  // =========================================================================
  const lim = spec.districts.limonaia;
  if (lim) {
    const [lx, ly] = lim.center;
    const [lw, ld] = lim.size;
    const hw = lw * 0.5, hd = ld * 0.5;
    const z = zLand(lx, ly);
    const f = new Frame2D(lx, ly, z, lim.yaw || 0);
    // Low honed limestone dwarf wall
    f.box(B.limestone, -hw, -hd, -0.25, hw, hd, 0.85, cLime, 1.6);
    // Delicate bronze mullion grid + clear glowing conservatory glazing
    for (let u = -hw; u <= hw + 0.01; u += lw / 5) {
      f.box(B.iron, u - 0.06, -hd, 0.85, u + 0.06, -hd + 0.12, 3.65, cIron);
      f.box(B.iron, u - 0.06, hd - 0.12, 0.85, u + 0.06, hd, 3.65, cIron);
      addBeam(B.iron, f.pt(u, -hd, 3.65), f.pt(u, 0, 5.15), 0.055, cIron);
      addBeam(B.iron, f.pt(u, hd, 3.65), f.pt(u, 0, 5.15), 0.055, cIron);
    }
    f.box(B.iron, -hw, -hd, 3.60, hw, -hd + 0.14, 3.74, cIron);
    f.box(B.iron, -hw, hd - 0.14, 3.60, hw, hd, 3.74, cIron);
    f.box(B.iron, -hw, -0.08, 5.08, hw, 0.08, 5.24, cIron);
    // Translucent glass panels & warm interior pendant glow + potted lemon trees inside!
    f.box(B.glass, -hw + 0.05, -hd + 0.04, 0.85, hw - 0.05, -hd + 0.08, 3.62, rgb('#cde6ea'));
    f.box(B.glass, -hw + 0.05, hd - 0.08, 0.85, hw - 0.05, hd - 0.04, 3.62, rgb('#cde6ea'));
    f.gableRoof(B.glass, -hw, hw, -hd, hd, 3.68, 5.16, rgb('#d6edf0'), 2.0);
    for (const lu of [-3.4, 0, 3.4]) {
      const p = f.pt(lu, 0, 1.0);
      addCyl(B.clay, p[0], p[1], z + 0.85, z + 1.45, 0.24, 0.34, 9, cClay);
      addSphere(B.ivy, p[0], p[1], z + 2.35, 0.78, 0.76, 0.74, 7, 5, rgb('#366929'));
      // Bright yellow Mediterranean lemons dotting canopy!
      for (let k = 0; k < 5; k++) {
        const a = k * 1.25;
        addSphere(B.bloom, p[0] + Math.cos(a) * 0.65, p[1] + Math.sin(a) * 0.65, z + 2.3 + (k % 2) * 0.28, 0.10, 0.10, 0.12, 5, 3, rgb('#f4d438'));
      }
      addSphere(B.lampGlow, p[0], p[1], z + 4.15, 0.20, 0.20, 0.24, 8, 5, cLamp);
    }
    addRotBox(obstacleB, lx, ly, z + 2.2, lw, ld, 4.4, lim.yaw || 0);
  }

  // =========================================================================
  // 8. HOKKAIDO CLIMBING BLOSSOM STAIRCASE + HILLTOP OVERLOOK DECK
  // =========================================================================
  const hk = spec.districts.hokkaidoHill;
  if (hk) {
    const nSt = 38;
    const sx = hk.stairX;
    for (let i = 0; i < nSt; i++) {
      const t = i / nSt;
      const y0 = hk.y0 + t * (hk.y1 - hk.y0);
      const y1 = y0 + (hk.y1 - hk.y0) / nSt + 0.15;
      const zt = Math.max(zLand(sx, (y0 + y1) * 0.5), hk.zBase + t * (hk.zTop - hk.zBase)) + 0.08;
      addBox(B.teak, sx - 1.55, y0, zt - 0.35, sx + 1.55, y1, zt, cTeak, 1.2);
      addBox(walkB, sx - 1.55, y0, zt - 0.12, sx + 1.55, y1, zt);
      if (i % 4 === 0) {
        for (const s of [-1, 1]) {
          addCyl(B.teak, sx + s * 1.62, y0, zt, zt + 0.92, 0.06, 0.055, 6, cTeak);
        }
      }
    }
    // Minimal poetic blush-ivory sanctuary gateway arch halfway up the pink flower staircase!
    const gy = (hk.y0 + hk.y1) * 0.5 - 4.0;
    const gz = Math.max(zLand(sx, gy), (hk.zBase + hk.zTop) * 0.45);
    addCyl(B.whitewash, sx - 2.1, gy, gz, gz + 3.4, 0.18, 0.15, 8, rgb('#f4dae4'));
    addCyl(B.whitewash, sx + 2.1, gy, gz, gz + 3.4, 0.18, 0.15, 8, rgb('#f4dae4'));
    addBox(B.whitewash, sx - 2.85, gy - 0.18, gz + 3.25, sx + 2.85, gy + 0.18, gz + 3.56, rgb('#f0c8d8'));
    addBox(B.whitewash, sx - 2.35, gy - 0.12, gz + 2.68, sx + 2.35, gy + 0.12, gz + 2.90, rgb('#f4dae4'));
    // Panoramic hilltop teak belvedere deck
    const dz = Math.max(zLand(sx, hk.y1), hk.zTop) + 0.12;
    addBox(B.teak, sx - 5.2, hk.y1 - 1.2, dz - 0.5, sx + 5.2, hk.y1 + 4.4, dz, cTeak, 1.4);
    addBox(walkB, sx - 5.2, hk.y1 - 1.2, dz - 0.14, sx + 5.2, hk.y1 + 4.4, dz);
  }

  // =========================================================================
  // 9. BOSCO SMERALDO SUNLIT READING GLADE (Flagstone Ring & Hanging Swing!)
  // =========================================================================
  const rg = spec.districts.readingGlade;
  if (rg) {
    const [gx, gy] = rg.center;
    const z = zLand(gx, gy);
    addCyl(B.limestone, gx, gy, z - 0.05, z + 0.045, 5.2, 5.2, 24, cLime, 1.6);
    // Warm timber A-frame garden swing centered in the sunlit clearing
    for (const s of [-1, 1]) {
      addBeam(B.teak, [gx + s * 1.35, gy - 0.85, z], [gx + s * 1.25, gy, z + 2.55], 0.08, cTeak);
      addBeam(B.teak, [gx + s * 1.35, gy + 0.85, z], [gx + s * 1.25, gy, z + 2.55], 0.08, cTeak);
    }
    addBeam(B.teak, [gx - 1.5, gy, z + 2.55], [gx + 1.5, gy, z + 2.55], 0.095, cTeak);
    addBox(B.teak, gx - 0.82, gy - 0.30, z + 0.48, gx + 0.82, gy + 0.30, z + 0.56, cTeak);
    addBox(B.fabric, gx - 0.76, gy - 0.25, z + 0.56, gx + 0.76, gy + 0.25, z + 0.68, rgb('#f4efe5'));
    addCyl(B.brass, gx - 0.72, gy, z + 0.56, z + 2.55, 0.018, 0.018, 5, cBrass);
    addCyl(B.brass, gx + 0.72, gy, z + 0.56, z + 2.55, 0.018, 0.018, 5, cBrass);
    // Ring of 4 warm forest bollard lanterns around the clearing
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5 + 0.78;
      const bx = gx + Math.cos(a) * 4.8, by = gy + Math.sin(a) * 4.8;
      addCyl(B.iron, bx, by, z, z + 0.72, 0.08, 0.07, 7, cIron);
      addSphere(B.lampGlow, bx, by, z + 0.86, 0.11, 0.11, 0.13, 6, 4, cLamp);
    }
  }

  // ---- Materials & Batched Meshes (neutral pooled maps + ZERO foliage emissive cheats!) ----
  const mk = (kind, _base, _alt, rough, opts = {}) => {
    const tex = kind ? getNeutralTex(viewer, kind) : null;
    const m = opts.phys
      ? new THREE.MeshPhysicalMaterial({
          vertexColors: true, roughness: rough, metalness: opts.metal ?? 0,
          transparent: Boolean(opts.alpha), opacity: opts.alpha ?? 1,
          clearcoat: opts.cc ?? 0, envMapIntensity: opts.env ?? 1.4,
          side: opts.ds ? THREE.DoubleSide : THREE.FrontSide,
          depthWrite: opts.alpha ? false : true,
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

  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff5dc', emissive: new THREE.Color('#ffbe58'), emissiveIntensity: 0.6, roughness: 0.22 });
  const festMat = new THREE.MeshStandardMaterial({ color: '#fff8e4', emissive: new THREE.Color('#ffcf70'), emissiveIntensity: 0.5, roughness: 0.20 });
  const winMat = new THREE.MeshStandardMaterial({ color: '#7890a0', emissive: new THREE.Color('#ffc46e'), emissiveIntensity: 0.2, roughness: 0.12 });
  if (sharedUniforms && dreamOn) stampWindowRooms(B.winWarm);
  if (sharedUniforms) patchStaggeredWindows(winMat, sharedUniforms, { rooms: dreamOn });
  const poolMat = new THREE.MeshPhysicalMaterial({
    color: '#34e2d5', emissive: new THREE.Color('#14858a'), emissiveIntensity: 0.14,
    roughness: 0.06, metalness: 0.05, clearcoat: 0.95, envMapIntensity: 1.9, transparent: true, opacity: 0.86,
  });
  materials.push(lampMat, festMat, winMat, poolMat);

  const ivyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, emissive: new THREE.Color('#000000'), emissiveIntensity: 0.0 });
  const bougMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, emissive: new THREE.Color('#000000'), emissiveIntensity: 0.0 });
  const bloomMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, emissive: new THREE.Color('#000000'), emissiveIntensity: 0.0 });
  if (sharedUniforms) {
    patchBotanicalCard(ivyMat, sharedUniforms, { translucency: 0.28, swayAmp: 0.015 });
    patchBotanicalCard(bougMat, sharedUniforms, { translucency: 0.36, swayAmp: 0.022 });
    patchBotanicalCard(bloomMat, sharedUniforms, { translucency: 0.34, swayAmp: 0.020 });
  }

  const matMap = {
    whitewash:   mk('render',    '#f9f7f2', '#ece7dc', 0.84, { seed: 9, ns: 0.45 }),
    limestone:   mk('stone',     '#ece5d8', '#d2cab8', 0.68, { seed: 33 }),
    dryStone:    mk('stoneclad', '#8f8c84', '#636058', 0.88, { seed: 51, ns: 1.1 }),
    slate:       mk('stone',     '#545d66', '#3d454d', 0.56, { seed: 67 }),
    teak:        mk('wood',      '#96633c', '#6c4427', 0.56, { seed: 77 }),
    rattan:      mk('chick',     '#cfb082', '#9e7a4c', 0.86, { seed: 83 }),
    iron:        mk(null,        null, null, 0.38, { metal: 0.65 }),
    brass:       mk(null,        null, null, 0.22, { metal: 0.88 }),
    cobalt:      mk(null,        null, null, 0.26, { phys: true, cc: 0.55 }),
    clay:        mk(null,        null, null, 0.68),
    glass:       mk(null,        null, null, 0.06, { phys: true, alpha: 0.34, ds: true, env: 1.9 }),
    poolWater:   poolMat,
    fabric:      mk('fabric',    '#f6f2e8', '#dfd7c8', 0.94, { seed: 89 }),
    ivy:         ivyMat,
    boug:        bougMat,
    bloom:       bloomMat,
    pebble:      mk('pebbles',   '#e8e1d2', '#c8bfa9', 0.74, { seed: 97 }),
    lampGlow:    lampMat,
    festoonGlow: festMat,
    winWarm:     winMat,
  };

  for (const [k, bk] of Object.entries(B)) {
    if (!bk.pos.length) continue;
    const g = buildBucketGeo(bk);
    geometries.push(g);
    const mesh = new THREE.Mesh(g, matMap[k]);
    mesh.castShadow = !['glass', 'poolWater', 'lampGlow', 'festoonGlow', 'winWarm', 'pebble'].includes(k);
    mesh.receiveShadow = !['lampGlow', 'festoonGlow', 'winWarm'].includes(k);
    mesh.name = `vlc-dist-${k}`;
    group.add(mesh);
  }

  const walkGeo = buildBucketGeo(walkB, { withColor: false });
  const obsGeo = buildBucketGeo(obstacleB, { withColor: false });
  geometries.push(walkGeo, obsGeo);

  return {
    group,
    walkGeometry: walkGeo,
    obstacleGeometry: obsGeo,
    districtPlants,
    lightDefs: alleyLights,
    updateLighting(gradeName, rain = 0, wet = rain) {
      const dark = gradeName === 'sunset' || gradeName === 'dusk' || gradeName === 'night' || gradeName === 'aurora';
      lampMat.emissiveIntensity = gradeName === 'night' || gradeName === 'aurora' ? 7.2 : gradeName === 'sunset' ? 6.6 : dark ? 6.0 : gradeName === 'golden' ? 2.6 : 0.45 + rain * 1.6;
      festMat.emissiveIntensity = gradeName === 'night' || gradeName === 'aurora' ? 6.8 : dark ? 5.8 : gradeName === 'golden' ? 2.4 : 0.4 + rain * 1.4;
      winMat.emissiveIntensity = gradeName === 'night' || gradeName === 'aurora' ? 4.2 : dark ? 3.2 : gradeName === 'golden' ? 1.2 : 0.1 + rain * 0.5;
      poolMat.emissiveIntensity = dark ? 0.55 : 0.14;
      matMap.slate.roughness = 0.56 * (1 - wet * 0.72);
      matMap.limestone.roughness = 0.68 * (1 - wet * 0.58);
      const plInt = gradeName === 'sunset' ? 11.5 : gradeName === 'night' || gradeName === 'aurora' ? 12.0 : gradeName === 'dusk' ? 9.5 : gradeName === 'golden' ? 4.2 : rain * 2.5;
      for (const pl of alleyLights) pl.intensity = plInt;
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      matMap.ivy.dispose(); matMap.boug.dispose(); matMap.bloom.dispose();
    },
  };
}
