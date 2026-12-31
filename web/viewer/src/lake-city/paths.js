// Connected 4-tier car-free pathway network, radial European piazzas, Bellagio tiered fountain,
// Lake Garda raised floral island planters, low sleek waterfront parapets, BP2 potted flower rows,
// pocket-pond wooden sitting decks, and dynamic wet-glossy monsoon rain PBR roughness response!
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  Frame2D, addBox, addCyl, addPathRibbon, addRotBox, addSphere,
  buildBucketGeo, makeBucket, pushQuad, pushTri, rgb, s2t, samplePolyline,
} from './geo.js';
import {
  addCrossedCard, calibratedRgb, getNeutralTex,
  makeFlowerSprayCardTex, makeGrassTuftCardTex,
  patchBotanicalCard, patchShorelineWetBand, patchTactilePaving,
} from './pbr.js';

export function buildPaths(viewer, spec, sampler, sharedUniforms = null) {
  const rnd = mulberry32(spec.seed ^ 0x41b02e);
  const group = new THREE.Group();
  group.name = 'lake-city-paths';
  const geometries = [];
  const materials = [];
  const textures = [];
  const rainUniform = sharedUniforms?.uRain || { value: 0 };
  const localUniforms = sharedUniforms || {
    uTime: { value: 0 }, uRain: rainUniform, uWaterZ: { value: -1.35 },
    uWindDir: { value: new THREE.Vector2(0.84, 0.54) }, uWindStrength: { value: 1.0 },
    uGustPhase: { value: 0 }, uSunDir: { value: new THREE.Vector3(-0.76, 0.47, 0.45).normalize() },
    uSunCol: { value: new THREE.Color('#fff2dc') },
  };

  const B = {
    hex: makeBucket(),
    hexYellow: makeBucket(),
    promenade: makeBucket(),
    travertine: makeBucket(),
    pondStone: makeBucket(),
    flagstone: makeBucket(),
    santorini: makeBucket(),
    santoriniRed: makeBucket(),
    gravel: makeBucket(),
    charcoal: makeBucket(),
    teak: makeBucket(),
    potIvory: makeBucket(),
    potClay: makeBucket(),
    potCobalt: makeBucket(),
    soil: makeBucket(),
    bloomCard: makeBucket(),
    foliageCard: makeBucket(),
  };

  const zLand = (x, y) => sampler.landHeight(x, y);
  // Calibrated linear dielectric albedos (neutral texture maps avoid map*vertexColor squaring!)
  // Rich sun-baked kiln terracotta red hex-pavers (matching flagship Villa Aurelia DNA) + single-color
  // weathered stone cobble/flagstone for historic river & artisan lanes — zero white borders, zero double-color splits!
  const cHex = calibratedRgb('#9c5648', 1.0, 0.14, 0.25);
  const cTrav = calibratedRgb('#e0d8c8', 1.0, 0.44, 0.64);
  const cFlag = calibratedRgb('#c8bca6', 1.0, 0.30, 0.48);
  const cProm = calibratedRgb('#9d9588', 1.0, 0.20, 0.34);
  const cDarkRail = calibratedRgb('#464b50', 1.0, 0.045, 0.090);
  const cParapetCap = calibratedRgb('#62605b', 1.0, 0.078, 0.155);
  const cPlanterStone = calibratedRgb('#beb5a6', 1.0, 0.30, 0.48);
  const cTeak = calibratedRgb('#8c5e3a', 1.0, 0.11, 0.22);
  const cSoil = calibratedRgb('#524030', 1.0, 0.044, 0.078);

  // Record walk-ready stepping stone & deck boxes + fountain obstacle collider.
  const walkB = makeBucket();
  const obsB = makeBucket();
  // Extra botanical anchors to hand to forest.js (cycads, palms inside Lake Garda planters!).
  const planterPlants = [];
  // Raised stone planter collision footprints shared with Activa & ambient pedestrians.
  const planterObstacles = [];

  // ---- 1. Build All 22 Connected Car-Free Pathways ----
  for (const path of spec.paths) {
    const { surface, width, points, tier, id } = path;
    if (surface === 'stepping') {
      const samples = samplePolyline(points, 1.05);
      for (const s of samples) {
        const z = zLand(s.x, s.y);
        addCyl(B.travertine, s.x, s.y, z - 0.03, z + 0.048, 0.36, 0.35, 10, cTrav);
      }
      continue;
    }
    if (surface === 'promenade') {
      // Full-width, borderless, single-color sun-baked terracotta red hex-paver waterfront promenade!
      // Widened slightly (+0.44 m on grand-promenade -> 2.62 m half-width) so it tucks seamlessly under the lakeside parapet.
      const promW = width + (id === 'grand-promenade' ? 0.44 : 0.36);
      addPathRibbon(B.hex, points, promW, zLand, {
        walkOut: walkB, zOffset: 0.048, skirt: 0.14, col: cHex, tileU: 1.0, tileV: 0.866,
      });
      continue;
    }
    if (surface === 'hexpaver') {
      // Borderless single-color rich terracotta red hex-paver boulevards & garden links (zero white or yellow border lines!)
      addPathRibbon(B.hex, points, width + 0.24, zLand, {
        walkOut: walkB, zOffset: 0.044, skirt: 0.10, col: cHex, tileU: 1.0, tileV: 0.866,
      });
      continue;
    }
    if (surface === 'flagstone') {
      // Borderless single-color warm weathered sandstone flagstone artisan lane
      addPathRibbon(B.flagstone, points, width + 0.22, zLand, {
        walkOut: walkB, zOffset: 0.044, skirt: 0.10, col: cFlag, tileU: 1.8, tileV: 1.8,
      });
      continue;
    }
    if (surface === 'santorini_cobble') {
      // Toggleable Via del Tramonto (blue-and-white Santorini alley): builds BOTH borderless single-color
      // grey Cycladic stone cobble AND rich terracotta red hex-pavers (toggled via .visible with 0 shader compiles!)
      addPathRibbon(B.santorini, points, width + 0.22, zLand, {
        walkOut: walkB, zOffset: 0.045, skirt: 0.12, col: calibratedRgb('#d6cfc3', 1.0, 0.36, 0.60), tileU: 1.25, tileV: 1.25,
      });
      addPathRibbon(B.santoriniRed, points, width + 0.22, zLand, {
        zOffset: 0.045, skirt: 0.12, col: cHex, tileU: 1.0, tileV: 0.866,
      });
      continue;
    }
    // Borderless natural woodland & bamboo corridor gravel trails
    const colG = surface === 'raked_gravel' ? calibratedRgb('#cec6b6', 1.0, 0.30, 0.52) : calibratedRgb('#bfb49f', 1.0, 0.25, 0.45);
    addPathRibbon(B.gravel, points, width + 0.16, zLand, {
      walkOut: walkB, zOffset: 0.036, skirt: 0.08, col: colG, tileU: 1.4, tileV: 1.4,
    });
  }

  // ---- 1b. Golden Mile Continuous Circuit JS Connectors (zero new spec['paths'] entries -> keeps paths == 22!) ----
  // Links grand-promenade <-> Ponte dei Fiori north quay ramp, south quay ramp <-> south-promenade, and south-promenade <-> Hohematte apron!
  // Strictly single-color, borderless weathered stone with deep skirts & walkable BVH top quads!
  const gmConn = [
    { b: B.promenade, pts: [[-139.2, -22.5], [-139.2, -31.0], [-139.0, -39.0]], w: 3.9, col: cProm, tile: 1.5 },
    { b: B.promenade, pts: [[-121.2, -108.0], [-121.2, -108.4], [-121.5, -116.5], [-121.8, -124.2]], w: 3.9, col: cProm, tile: 1.5 },
    { b: B.flagstone, pts: [[16.0, -131.2], [16.0, -135.5], [16.0, -140.0]], w: 3.6, col: cFlag, tile: 1.8 },
  ];
  for (const gc of gmConn) {
    addPathRibbon(gc.b, gc.pts, gc.w, zLand, {
      zOffset: 0.046, skirt: 0.65, col: gc.col, tileU: gc.tile, tileV: gc.tile,
    });
    const wSmps = samplePolyline(gc.pts, 2.0);
    const hwW = gc.w * 0.5;
    for (let i = 0; i < wSmps.length - 1; i++) {
      const a = wSmps[i], b = wSmps[i + 1];
      const za = zLand(a.x, a.y) + 0.046, zb = zLand(b.x, b.y) + 0.046;
      pushQuad(walkB,
        [a.x - a.nx * hwW, a.y - a.ny * hwW, za],
        [a.x + a.nx * hwW, a.y + a.ny * hwW, za],
        [b.x + b.nx * hwW, b.y + b.ny * hwW, zb],
        [b.x - b.nx * hwW, b.y - b.ny * hwW, zb],
        [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
    }
  }

  // ---- 2. Unified Single-Color Terracotta Circular Piazzas + Bellagio Tiered Limestone Fountain ----
  // True 1:1 planar hexagon UVs (1.0 x 0.866) + grounded edge skirt + walkable top disc (zero white/grey bullseye rings!)
  const addHexPiazza = (cx, cy, rOuter, zBot, zTop) => {
    const segs = 36;
    const cEdge = [cHex[0] * 0.88, cHex[1] * 0.88, cHex[2] * 0.88];
    const invU = 1.0, invV = 1 / 0.866;
    const circ = 2 * Math.PI * rOuter;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const ca0 = Math.cos(a0), sa0 = Math.sin(a0);
      const ca1 = Math.cos(a1), sa1 = Math.sin(a1);
      const p0 = [cx + ca0 * rOuter, cy + sa0 * rOuter, zBot];
      const p1 = [cx + ca1 * rOuter, cy + sa1 * rOuter, zBot];
      const p2 = [cx + ca1 * rOuter, cy + sa1 * rOuter, zTop];
      const p3 = [cx + ca0 * rOuter, cy + sa0 * rOuter, zTop];
      const am = (a0 + a1) * 0.5;
      const nSide = [Math.cos(am), Math.sin(am), 0];
      const u0 = (i / segs) * circ, u1 = ((i + 1) / segs) * circ;
      pushQuad(B.hex, p0, p1, p2, p3, nSide, [u0, 0], [u1, 0], [u1, 0.20], [u0, 0.20], cEdge);
      const uv0 = [ca0 * rOuter * invU, sa0 * rOuter * invV];
      const uv1 = [ca1 * rOuter * invU, sa1 * rOuter * invV];
      pushTri(B.hex, [cx, cy, zTop], p3, p2, [0, 0, 1], [0, 0], uv0, uv1, cHex);
      pushTri(walkB, [cx, cy, zTop], p3, p2, [0, 0, 1], [0, 0], uv0, uv1, [1, 1, 1]);
    }
  };
  for (const pz of spec.piazzas) {
    const [cx, cy] = pz.center;
    const r = pz.radius;
    const z = zLand(cx, cy);
    addHexPiazza(cx, cy, r + 0.45, z - 0.10, z + 0.051);
    if (pz.fountain) {
      // Sculpted 3-tier European limestone fountain + solid basin collision
      addCyl(B.travertine, cx, cy, z + 0.04, z + 0.62, 2.65, 2.55, 24, cTrav, 1.6, true, 0.85);
      addCyl(B.travertine, cx, cy, z + 0.62, z + 0.72, 2.82, 2.75, 24, calibratedRgb('#e4ded2', 1.0, 0.44, 0.68), 1.6);
      addCyl(obsB, cx, cy, z, z + 1.8, 2.85, 2.85, 14);
      // Central dark aqua fountain basin disc rendered via cool tinted stone + pedestal bowls
      addCyl(B.potCobalt, cx, cy, z + 0.52, z + 0.64, 2.34, 2.34, 24, calibratedRgb('#399eae', 1.0, 0.14, 0.32), 1.6);
      addCyl(B.travertine, cx, cy, z + 0.60, z + 1.55, 0.44, 0.28, 16, cTrav);
      addCyl(B.travertine, cx, cy, z + 1.48, z + 1.72, 0.52, 1.32, 20, calibratedRgb('#e4ded2', 1.0, 0.44, 0.68));
      addCyl(B.travertine, cx, cy, z + 1.70, z + 2.42, 0.26, 0.16, 14, cTrav);
      addCyl(B.travertine, cx, cy, z + 2.35, z + 2.54, 0.28, 0.72, 16, calibratedRgb('#e4ded2', 1.0, 0.44, 0.68));
      addSphere(B.travertine, cx, cy, z + 2.74, 0.20, 0.20, 0.28, 10, 6, cTrav);
    }
  }

  // ---- 3. Lake Garda Sleek Low Charcoal Lakeside Parapet + Raised Floral Island Planters! ----
  // Leaves generous open gaps at Hero Villa front view, bridges, piers, amphitheatre & canal mouths.
  const promPts = spec.paths[0].points;
  const promSamples = samplePolyline(promPts, 2.4);
  for (let i = 0; i < promSamples.length - 1; i++) {
    const a = promSamples[i], b = promSamples[i + 1];
    const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
    if (
      (mx > -88 && mx < -56) ||   // Punta Bellagio entrance
      Math.abs(mx + 42) < 9.6 ||  // Bellagio Fountain Piazza open lakeside balcony (never slice across piazza!)
      Math.abs(mx - 53.5) < 8.4 || // Verona Terrace Piazza open lakeside balcony
      Math.abs(mx - 10) < 4.5 ||  // North grand bridge
      Math.abs(mx - 36) < 3.8 ||  // Sakura pier
      Math.abs(mx + 6) < 3.4 ||   // Hero pier
      Math.abs(mx - 64) < 3.5 ||  // Cypress islet bridge
      Math.abs(mx - 76) < 6.6 ||  // East canal bridge (widened 5.8 m dressed-stone canal!)
      Math.abs(mx + 95) < 5.5 ||  // West canal bridge
      (mx > 16 && mx < 32) ||     // Sunset amphitheatre open water steps
      mx > 110                    // Spiaggia di Cristallo natural crystal pebble cove!
    ) continue;
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    const yaw = Math.atan2(dy, dx);
    // Offset toward lake (-Y, right side of +X promenade; (nx, ny) = left normal)
    const lx = mx - a.nx * 2.58, ly = my - a.ny * 2.58;
    const z = zLand(lx, ly);
    addRotBox(B.charcoal, lx, ly, z + 0.30, len + 0.04, 0.24, 0.58, yaw, cDarkRail, 2.0, 0.82);
    addRotBox(B.charcoal, lx, ly, z + 0.61, len + 0.06, 0.30, 0.06, yaw, cParapetCap, 2.0);
  }

  // Sleek Lake Garda Honed-Stone Lakeside Edge Planters tucked flush along the parapet (wide open walking lane!)
  const gardaPlanters = [
    { x: -112, y: -21.95, w: 4.0, d: 1.18, yaw: 0.06, color: 'pink',    plant: 'variegated_bush' },
    { x: -84,  y: -21.85, w: 4.2, d: 1.22, yaw: 0.0,  color: 'coral',   plant: 'variegated_bush' },
    { x: -55,  y: -21.05, w: 3.8, d: 1.16, yaw: 0.04, color: 'pink',    plant: 'cycad_palm' },
    { x: -27,  y: -20.85, w: 4.0, d: 1.18, yaw: 0.0,  color: 'coral',   plant: 'cycad_palm' },
    { x: -12,  y: -20.85, w: 3.4, d: 1.14, yaw: 0.0,  color: 'pink',    plant: 'variegated_bush' },
    { x: 18,   y: -15.85, w: 3.6, d: 1.20, yaw: 0.0,  color: 'magenta', plant: 'variegated_bush' },
    { x: 46,   y: -21.15, w: 4.0, d: 1.20, yaw: -0.02, color: 'coral',  plant: 'variegated_bush' },
    { x: 86,   y: -22.05, w: 4.2, d: 1.22, yaw: -0.04, color: 'pink',   plant: 'cycad_palm' },
    { x: 102,  y: -22.65, w: 3.8, d: 1.18, yaw: -0.08, color: 'magenta',plant: 'variegated_bush' },
    // South promenade planters
    { x: -64,  y: -130.8, w: 4.0, d: 1.44, yaw: 0.0, color: 'pink',    plant: 'variegated_bush' },
    { x: 34,   y: -130.8, w: 4.2, d: 1.48, yaw: 0.0, color: 'coral',   plant: 'cycad_palm' },
    { x: 74,   y: -130.4, w: 4.0, d: 1.44, yaw: 0.0, color: 'magenta', plant: 'variegated_bush' },
  ];
  // Refined fine-scale botanical cushion blooms (compact lush foliage + delicate natural floral drifts, zero oversized cutouts!)
  const addCushionBlooms = (cx, cy, zTop, w, d, yaw, colorKey) => {
    const f = new Frame2D(cx, cy, zTop, yaw);
    const baseCol = colorKey === 'coral' ? calibratedRgb('#cf6d54', 1.0, 0.14, 0.42)
      : colorKey === 'magenta' ? calibratedRgb('#b44c7c', 1.0, 0.10, 0.36)
      : colorKey === 'gold' ? calibratedRgb('#d2a44c', 1.0, 0.22, 0.50)
      : calibratedRgb('#d898b0', 1.0, 0.26, 0.54);
    const creamCol = calibratedRgb('#e6ded2', 1.0, 0.46, 0.72);
    const cLeaf = calibratedRgb('#385e2f', 1.0, 0.052, 0.14);
    const cLeafLt = calibratedRgb('#4d783d', 1.0, 0.072, 0.18);
    const count = Math.round(w * d * 11.0);
    for (let i = 0; i < count; i++) {
      const u = (rnd() - 0.5) * (w - 0.22);
      const v = (rnd() - 0.5) * (d - 0.22);
      const dome = 1 - Math.min(1, ((u / (w * 0.54)) ** 2 + (v / (d * 0.54)) ** 2) * 0.55);
      const p = f.pt(u, v, -0.02);
      addCrossedCard(B.foliageCard, p[0], p[1], p[2], 0.28 + rnd() * 0.10, 0.20 + dome * 0.12, rnd() * Math.PI, i % 3 === 0 ? cLeafLt : cLeaf, 0.14);
      if (i % 2 === 0) {
        const vary = 0.88 + rnd() * 0.20;
        const pick = i % 6 === 0 ? creamCol : baseCol;
        const bc = [Math.min(0.82, pick[0] * vary), Math.min(0.82, pick[1] * vary), Math.min(0.82, pick[2] * vary)];
        addCrossedCard(B.bloomCard, p[0] + (rnd() - 0.5) * 0.08, p[1] + (rnd() - 0.5) * 0.08, p[2] + 0.05 + dome * 0.10,
          0.22 + rnd() * 0.09, 0.18 + rnd() * 0.08, rnd() * Math.PI, bc, 0.16);
      }
    }
  };
  for (const pl of gardaPlanters) {
    const z = zLand(pl.x, pl.y);
    // Warm honed limestone planter wall + crisp beveled cream travertine coping (replaces bulky dark-grey concrete box!)
    addRotBox(B.travertine, pl.x, pl.y, z + 0.22, pl.w, pl.d, 0.42, pl.yaw, cPlanterStone, 1.8, 0.84);
    addRotBox(B.travertine, pl.x, pl.y, z + 0.455, pl.w + 0.10, pl.d + 0.10, 0.055, pl.yaw, cTrav, 1.8);
    addRotBox(B.soil, pl.x, pl.y, z + 0.42, pl.w - 0.16, pl.d - 0.16, 0.06, pl.yaw, cSoil, 1.2);
    addCushionBlooms(pl.x, pl.y, z + 0.44, pl.w, pl.d, pl.yaw, pl.color);
    // Solid raised-planter collision box (top z + 0.50 > landZ + 0.34) + Activa/pedestrian obstacle footprint
    addRotBox(obsB, pl.x, pl.y, z + 0.25, pl.w + 0.12, pl.d + 0.12, 0.50, pl.yaw);
    planterObstacles.push({
      kind: 'obb',
      cx: pl.x,
      cy: pl.y,
      hx: pl.w * 0.5 + 0.06,
      hy: pl.d * 0.5 + 0.06,
      yaw: pl.yaw,
      label: 'garda-planter',
    });
    planterPlants.push({
      species: pl.plant,
      x: pl.x, y: pl.y, z: z + 0.44,
      scale: pl.plant === 'variegated_bush' ? 0.54 : 0.62,
    });
  }

  // ---- 4. Signature Bungalow Part 2 Potted Flower Rows Along Promenades & Viale Verde ----
  const addPottedBloom = (x, y, z, idx) => {
    const pick = idx % 5;
    const potBucket = pick === 0 ? B.potCobalt : pick % 2 === 0 ? B.potIvory : B.potClay;
    const potCol = pick === 0 ? calibratedRgb('#2d5a98', 1.0, 0.07, 0.20)
      : pick % 2 === 0 ? calibratedRgb('#ded8cd', 1.0, 0.42, 0.66)
      : calibratedRgb('#b0896d', 1.0, 0.18, 0.36);
    const r = 0.17 + (idx % 3) * 0.025;
    const h = 0.31 + (idx % 2) * 0.07;
    addCyl(potBucket, x, y, z, z + h, r * 0.72, r, 9, potCol, 1.0, true, 0.84);
    addCyl(B.potIvory, x, y, z + h - 0.035, z + h + 0.01, r * 1.06, r * 1.06, 9, calibratedRgb('#e4dfd4', 1.0, 0.45, 0.68), 1.0);
    addCrossedCard(B.foliageCard, x, y, z + h - 0.02, r * 2.5, 0.30, idx * 0.7, calibratedRgb('#4d7d3f', 1.0, 0.088, 0.22), 0.12);
    const cols = [
      calibratedRgb('#de82aa', 1.0, 0.20, 0.54),
      calibratedRgb('#d45a36', 1.0, 0.12, 0.42),
      calibratedRgb('#d6a038', 1.0, 0.22, 0.54),
      calibratedRgb('#be3474', 1.0, 0.09, 0.38),
      calibratedRgb('#e6e2da', 1.0, 0.48, 0.74),
    ];
    addCrossedCard(B.bloomCard, x, y, z + h + 0.08, r * 2.1, 0.28, idx * 1.1 + 0.4, cols[idx % cols.length], 0.16);
  };

  // Exclude verge pots & grass tufts from blocking or poking up through any bounded villa's open gate apron/ramp!
  const boundedGateCorridors = [];
  for (const v of spec.villas || []) {
    if (!v.ownBoundary || !v.showcaseId || !Array.isArray(v.center)) continue;
    const bnd = spec.showcaseVillas?.villas?.[v.showcaseId]?.boundary;
    if (!bnd?.gateOpenings?.length) continue;
    const y = -(v.yaw || 0);
    const c = Math.cos(y), s = Math.sin(y);
    for (const [gu0, gu1, gv] of bnd.gateOpenings) {
      if (!(gu1 - gu0 > 0.5)) continue;
      boundedGateCorridors.push({
        cx: v.center[0], cy: v.center[1], c, s,
        u0: gu0 - 0.30, u1: gu1 + 0.30,
        v0: gv - 6.45, v1: gv + 0.45,
      });
    }
  }
  const isInBoundedGateApron = (wx, wy) => {
    for (let i = 0; i < boundedGateCorridors.length; i++) {
      const g = boundedGateCorridors[i];
      const dx = wx - g.cx, dy = wy - g.cy;
      const lu = dx * g.c - dy * g.s;
      const lv = dx * g.s + dy * g.c;
      if (lu >= g.u0 && lu <= g.u1 && lv >= g.v0 && lv <= g.v1) return true;
    }
    return false;
  };

  let potIdx = 0;
  // North side of Grand Promenade
  for (const s of samplePolyline(spec.paths[0].points, 4.6)) {
    if (s.x > -8 && s.x < 23) continue; // Hero Villa has its own rich pot rows!
    if (Math.abs(s.x + 42) < 10 || Math.abs(s.x - 54) < 8) continue;
    if (Math.abs(s.x - 76) < 5.2 || Math.abs(s.x + 95) < 5.2) continue; // Keep flush canal crossing rails clean!
    const px = s.x + s.nx * 2.55, py = s.y + s.ny * 2.55;
    if (sampler.isWater(px, py, 0.6) || isInBoundedGateApron(px, py)) continue;
    addPottedBloom(px, py, zLand(px, py) + 0.03, potIdx++);
  }
  // Both edges of Viale Verde tree tunnel
  const viale = spec.paths.find((p) => p.id === 'viale-verde');
  if (viale) {
    for (const s of samplePolyline(viale.points, 5.4)) {
      for (const side of [-1, 1]) {
        const px = s.x + s.nx * side * 2.08, py = s.y + s.ny * side * 2.08;
        if (sampler.isWater(px, py, 0.6) || isInBoundedGateApron(px, py)) continue;
        addPottedBloom(px, py, zLand(px, py) + 0.03, potIdx++);
      }
    }
  }

  // ---- 5. Pond Travertine Stepping Stones & Pocket-Pond Private Teak Sitting Decks (wet capillary waterline!) ----
  const pondStoneWZ = [];
  const pushPondStoneWZ = (startVert, wz) => {
    const endVert = B.pondStone.pos.length / 3;
    for (let k = startVert; k < endVert; k++) pondStoneWZ.push(wz);
  };
  for (const pd of spec.majorPonds) {
    for (const [sx, sy] of pd.steppingStones || []) {
      const zTop = pd.waterZ + 0.12;
      const sv = B.pondStone.pos.length / 3;
      addCyl(B.pondStone, sx, sy, pd.bedZ, zTop - 0.025, 0.58, 0.61, 14, cTrav, 1.4, true, 0.72);
      addCyl(B.pondStone, sx, sy, zTop - 0.025, zTop, 0.61, 0.56, 14, cTrav, 1.4, true, 0.94);
      pushPondStoneWZ(sv, pd.waterZ);
      addBox(walkB, sx - 0.58, sy - 0.58, zTop - 0.14, sx + 0.58, sy + 0.58, zTop);
    }
  }
  for (const pd of spec.pocketPonds) {
    if (!pd.deck) continue;
    const [dx, dy, yaw] = pd.deck;
    const zTop = pd.waterZ + 0.36;
    const f = new Frame2D(dx, dy, zTop, yaw);
    // Miniature private open-lawn teak sitting deck cantilevered slightly over the pocket pond!
    f.box(B.teak, -1.1, -1.6, -0.10, 1.3, 1.6, 0.0, cTeak, 1.4);
    for (const u of [-0.9, 1.0]) for (const v of [-1.35, 1.35]) {
      f.cyl(B.charcoal, u, v, -1.1, -0.08, 0.08, 0.08, 8, cDarkRail);
    }
    // Simple low stone water steps beside the deck (wet-darkened near pocket pond waterZ!)
    const sv = B.pondStone.pos.length / 3;
    f.box(B.pondStone, -1.65, -0.85, -0.36, -1.1, 0.85, -0.06, cTrav, 1.4, 0.78);
    pushPondStoneWZ(sv, pd.waterZ);
    addBox(walkB, dx - 1.4, dy - 1.65, zTop - 0.12, dx + 1.4, dy + 1.65, zTop);
  }

  // ---- 5b. Eye-Level Wall-to-Lawn & Curb-Edge Grass/Clover Tufts (eliminates razor-hard ground seams!) ----
  const tuftTex = makeGrassTuftCardTex();
  const flowerCardTex = makeFlowerSprayCardTex();
  if (tuftTex) textures.push(tuftTex);
  if (flowerCardTex) textures.push(flowerCardTex);
  const tuftB = makeBucket();
  const cTuftA = calibratedRgb('#567e3b', 1.0, 0.082, 0.22);
  const cTuftB = calibratedRgb('#6b9446', 1.0, 0.095, 0.26);
  const addEdgeTuft = (x, y, z, s = 0.28) => {
    addCrossedCard(tuftB, x, y, z - 0.01, s, s * 0.72, rnd() * Math.PI, rnd() < 0.5 ? cTuftA : cTuftB, 0.14);
  };
  // Soft grass/clover seam along Villa Aurelia front plinth & west apron curb
  for (let x = 4.2; x <= 21.5; x += 0.95) addEdgeTuft(x + (rnd() - 0.5) * 0.2, -0.35, zLand(x, -0.35), 0.24 + rnd() * 0.10);
  for (let y = -13.2; y <= -0.5; y += 1.05) {
    addEdgeTuft(-5.45, y, zLand(-5.45, y), 0.22 + rnd() * 0.08);
    addEdgeTuft(3.75, y, zLand(3.75, y), 0.22 + rnd() * 0.08);
  }
  // Soft lawn-to-paver edge tufts along borderless Grand Promenade north verge, Viale Verde & South Promenade
  for (const s of samplePolyline(spec.paths[0].points, 2.8)) {
    const tx = s.x + s.nx * 2.66, ty = s.y + s.ny * 2.66;
    if (!sampler.isWater(tx, ty, 0.4) && !(tx > -6 && tx < 4.5 && ty > -17)
        && Math.hypot(tx + 42, ty + 16.5) > 10.3 && Math.hypot(tx - 53.5, ty + 14.5) > 8.7
        && !isInBoundedGateApron(tx, ty)) {
      addEdgeTuft(tx, ty, zLand(tx, ty), 0.25 + rnd() * 0.11);
    }
  }
  if (viale) {
    for (const s of samplePolyline(viale.points, 3.8)) {
      for (const side of [-1, 1]) {
        const tx = s.x + s.nx * side * 1.96, ty = s.y + s.ny * side * 1.96;
        if (!sampler.isWater(tx, ty, 0.4) && !isInBoundedGateApron(tx, ty)) {
          addEdgeTuft(tx, ty, zLand(tx, ty), 0.23 + rnd() * 0.10);
        }
      }
    }
  }
  const southProm = spec.paths.find((p) => p.id === 'south-promenade');
  if (southProm) {
    for (const s of samplePolyline(southProm.points, 4.2)) {
      const tx = s.x - s.nx * 2.13, ty = s.y - s.ny * 2.13;
      if (!sampler.isWater(tx, ty, 0.4) && Math.hypot(tx + 42, ty + 135) > 8.0 && !isInBoundedGateApron(tx, ty)) {
        addEdgeTuft(tx, ty, zLand(tx, ty), 0.24 + rnd() * 0.10);
      }
    }
  }

  // ---- 5c. Kyoto Japanese Autumn Fall Road Details (Stone Tōrō Lanterns + Crimson/Gold Fallen Maple Leaf Drifts — 0 extra draws!) ----
  const autumnPath = spec.paths.find((p) => p.autumnRoad || p.id === 'east-loop-connector');
  if (autumnPath) {
    const cAutumnPal = [
      calibratedRgb('#b52b1d', 1.0, 0.08, 0.24),
      calibratedRgb('#d04e20', 1.0, 0.14, 0.34),
      calibratedRgb('#de7b24', 1.0, 0.22, 0.44),
      calibratedRgb('#dca62c', 1.0, 0.30, 0.54),
    ];
    const cToroStone = calibratedRgb('#aba396', 1.0, 0.24, 0.40);
    const cToroCap = calibratedRgb('#8c857a', 1.0, 0.16, 0.30);
    const addStoneToro = (tx, ty) => {
      const tz = zLand(tx, ty);
      addCyl(B.travertine, tx, ty, tz - 0.04, tz + 0.16, 0.30, 0.24, 6, cToroStone);
      addCyl(B.travertine, tx, ty, tz + 0.16, tz + 1.02, 0.13, 0.11, 8, cToroStone);
      addCyl(B.travertine, tx, ty, tz + 1.02, tz + 1.14, 0.14, 0.28, 6, cToroStone);
      addCyl(B.potIvory,   tx, ty, tz + 1.14, tz + 1.48, 0.18, 0.18, 6, calibratedRgb('#f2d69a', 1.0, 0.56, 0.78));
      addCyl(B.charcoal,   tx, ty, tz + 1.48, tz + 1.72, 0.44, 0.06, 6, cToroCap);
      addSphere(B.travertine, tx, ty, tz + 1.78, 0.07, 0.07, 0.09, 6, 4, cToroCap);
    };
    let tIdx = 0;
    for (const s of samplePolyline(autumnPath.points, 2.4)) {
      if (s.y > 46.0) continue;
      tIdx++;
      for (const side of [-1, 1]) {
        // Dense organic crimson & gold fallen maple leaf drifts hugging BOTH sides of the Autumn Fall Road!
        const lx = s.x + s.nx * side * (1.78 + rnd() * 0.72);
        const ly = s.y + s.ny * side * (1.78 + rnd() * 0.72);
        if (sampler.isWater(lx, ly, 0.35)) continue;
        if (lx > 134.8 && lx < 191.0 && ly > 4.5 && ly < 45.6) continue;
        const lz = zLand(lx, ly);
        addCrossedCard(B.bloomCard, lx, ly, lz + 0.01, 0.48 + rnd() * 0.26, 0.14 + rnd() * 0.08, rnd() * Math.PI,
          cAutumnPal[(tIdx + (side > 0 ? 1 : 0)) % cAutumnPal.length], 0.08);
        if (rnd() < 0.65) {
          const lx2 = s.x + s.nx * side * (1.45 + rnd() * 0.35);
          const ly2 = s.y + s.ny * side * (1.45 + rnd() * 0.35);
          if (!(lx2 > 134.8 && lx2 < 191.0 && ly2 > 4.5 && ly2 < 45.6)) {
            addCrossedCard(B.bloomCard, lx2, ly2, zLand(lx2, ly2) + 0.045, 0.34 + rnd() * 0.18, 0.09, rnd() * Math.PI,
              cAutumnPal[(tIdx + 2) % cAutumnPal.length], 0.05);
          }
        }
      }
      // Carved stone Japanese Tōrō garden lanterns every ~9.6 m alternating cleanly along the autumn road
      if (tIdx % 4 === 1) {
        const side = (tIdx % 8 === 1) ? -1 : 1;
        const px = s.x + s.nx * side * 2.18;
        const py = s.y + s.ny * side * 2.18;
        if (!sampler.isWater(px, py, 0.6) && !(px > 134.5 && px < 191.0 && py > 4.3 && py < 45.8)) {
          addStoneToro(px, py);
        }
      }
    }
  }
  // Soft lawn-to-apron grass tufts along the outer rim of Hohematte circular granite apron (r = 8.48 m, never poking through stone!)
  for (let i = 0; i < 28; i++) {
    const a = Math.PI * 1.0 + (i / 27) * Math.PI * 1.1;
    const tx = 16.0 + Math.cos(a) * 8.48, ty = -148.0 + Math.sin(a) * 8.48;
    addEdgeTuft(tx, ty, zLand(tx, ty), 0.26 + rnd() * 0.12);
  }

  // ---- 6. Neutral Pooled PBR Materials (Height-Masked Tactile Rain Puddles + Concentric Ripples!) ----
  const mkTexMat = (kind, rough, opts = {}) => {
    const tex = getNeutralTex(viewer, kind, { params: opts.params || null });
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: tex?.map || null,
      normalMap: tex?.normalMap || null,
      roughnessMap: tex?.roughnessMap || null,
      normalScale: new THREE.Vector2(opts.ns ?? 0.9, opts.ns ?? 0.9),
      roughness: rough,
      metalness: opts.metal ?? 0.02,
      envMapIntensity: opts.env ?? 0.95,
    });
    if (opts.wet) patchTactilePaving(m, localUniforms, opts.wetOpts || {});
    materials.push(m);
    return m;
  };
  const mkFlatMat = (rough, opts = {}) => {
    const m = opts.clearcoat
      ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: rough, clearcoat: opts.clearcoat, clearcoatRoughness: 0.18 })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: opts.metal ?? 0 });
    materials.push(m);
    return m;
  };
  const mkBotanicalMat = (mapTex, rough, trans, sway) => {
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: mapTex || null,
      alphaTest: mapTex ? 0.36 : 0,
      roughness: rough,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    patchBotanicalCard(m, localUniforms, { translucency: trans, swayAmp: sway });
    materials.push(m);
    return m;
  };

  const matMap = {
    hex:          mkTexMat('hexpaver', 0.76, { wet: true, ns: 1.08, wetOpts: { porosity: 0.58, mossAmt: 0.24, crownPolish: 0.16 } }),
    hexYellow:    mkTexMat('hexpaver', 0.74, { wet: true, wetOpts: { porosity: 0.65, mossAmt: 0.18, crownPolish: 0.12 } }),
    promenade:    mkTexMat('cobble',   0.74, { wet: true, ns: 1.1, wetOpts: { porosity: 0.60, mossAmt: 0.28, crownPolish: 0.18 } }),
    travertine:   mkTexMat('stone',    0.62, { wet: true, ns: 0.55, wetOpts: { porosity: 0.68, mossAmt: 0.24, crownPolish: 0.12 } }),
    pondStone:    patchShorelineWetBand(mkTexMat('stone', 0.62, { ns: 0.60 }), localUniforms, { algaeStrength: 0.50, maxRise: 0.14, useVertexWaterZ: true }),
    flagstone:    mkTexMat('paver',    0.68, { wet: true, ns: 0.7, wetOpts: { porosity: 0.64, mossAmt: 0.26, crownPolish: 0.14 } }),
    santorini:    mkTexMat('cobble',   0.70, { wet: true, ns: 1.15, wetOpts: { porosity: 0.62, mossAmt: 0.20, crownPolish: 0.16 } }),
    santoriniRed: null, // Reuses already-compiled matMap.hex for zero extra shaders/compiles!
    gravel:       mkTexMat('gravel',   0.90, { wet: true, ns: 0.8, wetOpts: { porosity: 0.60, mossAmt: 0.16, puddleBias: -0.08, crownPolish: 0.04 } }),
    charcoal:     mkTexMat('stone',    0.60, { wet: true, metal: 0.10, wetOpts: { porosity: 0.72, mossAmt: 0.16, crownPolish: 0.08 } }),
    teak:         mkTexMat('deck',     0.62, { wet: true, wetOpts: { porosity: 0.58, mossAmt: 0.14, crownPolish: 0.10 } }),
    potIvory:     mkFlatMat(0.60),
    potClay:      mkFlatMat(0.66),
    potCobalt:    mkFlatMat(0.26, { clearcoat: 0.65 }),
    soil:         mkTexMat('soil',     0.94),
    bloomCard:    mkBotanicalMat(flowerCardTex, 0.58, 0.36, 0.032),
    foliageCard:  mkBotanicalMat(tuftTex, 0.62, 0.32, 0.028),
  };

  matMap.santoriniRed = matMap.hex;
  let santoriniMesh = null;
  let santoriniRedMesh = null;
  let santoriniPaverMode = 'grey';
  for (const [k, bk] of Object.entries(B)) {
    if (!bk.pos.length) continue;
    const g = buildBucketGeo(bk);
    if (k === 'pondStone' && pondStoneWZ.length === bk.pos.length / 3) {
      g.setAttribute('aWaterZ', new THREE.Float32BufferAttribute(pondStoneWZ, 1));
    }
    geometries.push(g);
    const mesh = new THREE.Mesh(g, matMap[k]);
    mesh.receiveShadow = true;
    mesh.castShadow = !['hex', 'hexYellow', 'promenade', 'flagstone', 'santorini', 'santoriniRed', 'gravel', 'soil', 'bloomCard', 'foliageCard'].includes(k);
    if (k === 'bloomCard' || k === 'foliageCard') mesh.userData.skipPlanarRefl = true;
    mesh.name = k === 'santoriniRed' ? 'vlc-paths-santorini-red' : `vlc-paths-${k}`;
    if (k === 'santorini') santoriniMesh = mesh;
    if (k === 'santoriniRed') {
      santoriniRedMesh = mesh;
      mesh.visible = false;
    }
    group.add(mesh);
  }
  if (tuftB.pos.length) {
    const tg = buildBucketGeo(tuftB);
    geometries.push(tg);
    const tm = new THREE.Mesh(tg, matMap.foliageCard);
    tm.receiveShadow = true;
    tm.castShadow = false;
    tm.userData.skipPlanarRefl = true;
    tm.name = 'vlc-paths-edge-tufts';
    group.add(tm);
  }

  const walkGeo = buildBucketGeo(walkB, { withColor: false });
  const obsGeo = buildBucketGeo(obsB, { withColor: false });
  geometries.push(walkGeo, obsGeo);

  return {
    group,
    walkGeometry: walkGeo,
    obstacleGeometry: obsGeo,
    planterPlants,
    planterObstacles,
    setSantoriniPaverMode(mode) {
      const m = mode === 'red' ? 'red' : 'grey';
      santoriniPaverMode = m;
      if (santoriniMesh) santoriniMesh.visible = m === 'grey';
      if (santoriniRedMesh) santoriniRedMesh.visible = m === 'red';
      return m;
    },
    getSantoriniPaverMode() {
      return santoriniPaverMode;
    },
    updateLighting(_gradeName, rain = 0, wet = rain) {
      rainUniform.value = rain;
      const envBoost = 0.95 + wet * 1.15;
      for (const k of ['hex', 'hexYellow', 'promenade', 'travertine', 'pondStone', 'flagstone', 'santorini', 'teak']) {
        matMap[k].envMapIntensity = envBoost;
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
