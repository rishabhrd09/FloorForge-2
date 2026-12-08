// Connected 4-tier car-free pathway network, radial European piazzas, Bellagio tiered fountain,
// Lake Garda raised floral island planters, low sleek waterfront parapets, BP2 potted flower rows,
// pocket-pond wooden sitting decks, and dynamic wet-glossy monsoon rain PBR roughness response!
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  Frame2D, addBox, addCyl, addPathRibbon, addRotBox, addSphere,
  buildBucketGeo, makeBucket, pushQuad, pushTri, rgb, samplePolyline,
} from './geo.js';

function patchWetPuddles(material, rainUniform) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRainWet = rainUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVlcWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvVlcWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vVlcWP;
uniform float uRainWet;
float vlcH(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vlcN(vec2 x){ vec2 i=floor(x),f=fract(x); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(vlcH(i),vlcH(i+vec2(1,0)),u.x),mix(vlcH(i+vec2(0,1)),vlcH(i+vec2(1,1)),u.x),u.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (uRainWet > 0.01) {
    float p = vlcN(vVlcWP.xz * 0.28) * 0.65 + vlcN(vVlcWP.xz * 0.85 + 4.3) * 0.35;
    float wetDark = mix(1.0, mix(0.76, 0.56, smoothstep(0.45, 0.72, p)), uRainWet);
    diffuseColor.rgb *= wetDark;
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  if (uRainWet > 0.01) {
    float p = vlcN(vVlcWP.xz * 0.28) * 0.65 + vlcN(vVlcWP.xz * 0.85 + 4.3) * 0.35;
    float puddle = smoothstep(0.42, 0.66, p);
    float targetR = mix(0.26, 0.05, puddle);
    roughnessFactor = mix(roughnessFactor, targetR, uRainWet);
  }`);
  };
  material.customProgramCacheKey = () => 'vlc-wet-paver-v1';
}

export function buildPaths(viewer, spec, sampler) {
  const rnd = mulberry32(spec.seed ^ 0x41b02e);
  const group = new THREE.Group();
  group.name = 'lake-city-paths';
  const geometries = [];
  const materials = [];
  const rainUniform = { value: 0 };

  const B = {
    hex: makeBucket(),
    hexYellow: makeBucket(),
    promenade: makeBucket(),
    travertine: makeBucket(),
    flagstone: makeBucket(),
    santorini: makeBucket(),
    gravel: makeBucket(),
    charcoal: makeBucket(),
    teak: makeBucket(),
    potIvory: makeBucket(),
    potClay: makeBucket(),
    potCobalt: makeBucket(),
    soil: makeBucket(),
    bloomPink: makeBucket(),
    bloomCoral: makeBucket(),
    bloomGold: makeBucket(),
    bloomMagenta: makeBucket(),
    bloomWhite: makeBucket(),
    foliageLow: makeBucket(),
  };

  const zLand = (x, y) => sampler.landHeight(x, y);
  const cWhite = [1, 1, 1];
  const cOchre = rgb('#d9c56e');
  const cTrav = rgb('#ebe4d6');
  const cFlag = rgb('#e5dac5');
  const cProm = rgb('#c2bcc0');
  const cDarkRail = rgb('#3a4046');
  const cTeak = rgb('#8f5f3a');

  // Record walk-ready stepping stone & deck boxes so Walker stays flush across water crossings.
  const walkB = makeBucket();
  // Extra botanical anchors to hand to forest.js (cycads, palms inside Lake Garda planters!).
  const planterPlants = [];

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
      // Wide Lake Garda porphyry fan-cobble deck + crisp travertine lakeside curbing
      addPathRibbon(B.promenade, points, width, zLand, {
        zOffset: 0.046, skirt: 0.14, col: cProm, tileU: 1.5, tileV: 1.5,
        curbOut: B.travertine, curbW: 0.36, curbH: 0.022, curbCol: cTrav,
      });
      // Center decorative BP2 terracotta hex-paver runner ribbon linking the village DNA!
      addPathRibbon(B.hex, points, width * 0.34, zLand, {
        zOffset: 0.056, skirt: 0.0, col: cWhite, tileU: 1.0, tileV: 0.866,
      });
      continue;
    }
    if (surface === 'hexpaver') {
      addPathRibbon(B.hex, points, width, zLand, {
        zOffset: 0.042, skirt: 0.10, col: cWhite, tileU: 1.0, tileV: 0.866,
        curbOut: id === 'viale-verde' || id === 'hero-west-promenade-link' ? B.hexYellow : B.travertine,
        curbW: 0.18, curbH: 0.008,
        curbCol: id === 'viale-verde' || id === 'hero-west-promenade-link' ? cOchre : cTrav,
      });
      continue;
    }
    if (surface === 'flagstone') {
      addPathRibbon(B.flagstone, points, width, zLand, {
        zOffset: 0.044, skirt: 0.10, col: cFlag, tileU: 1.8, tileV: 1.8,
        curbOut: B.travertine, curbW: 0.14, curbH: 0.015, curbCol: cTrav,
      });
      continue;
    }
    if (surface === 'santorini_cobble') {
      addPathRibbon(B.santorini, points, width, zLand, {
        zOffset: 0.05, skirt: 0.12, col: rgb('#e8e4dc'), tileU: 1.25, tileV: 1.25,
        curbOut: B.travertine, curbW: 0.16, curbH: 0.04, curbCol: rgb('#f7f5f0'),
      });
      continue;
    }
    // gravel / raked_gravel woodland & bamboo corridor trails
    const colG = surface === 'raked_gravel' ? rgb('#e0dace') : rgb('#cfc5b2');
    addPathRibbon(B.gravel, points, width, zLand, {
      zOffset: 0.036, skirt: 0.08, col: colG, tileU: 1.4, tileV: 1.4,
      curbOut: B.teak, curbW: 0.09, curbH: 0.03, curbCol: cTeak,
    });
  }

  // ---- 2. Open Circular Radial Piazzas + Bellagio Tiered Limestone Fountain ----
  for (const pz of spec.piazzas) {
    const [cx, cy] = pz.center;
    const r = pz.radius;
    const z = zLand(cx, cy);
    // Outer travertine ring + inner porphyry cobble medallion + central compass ring
    addCyl(B.travertine, cx, cy, z - 0.08, z + 0.056, r + 0.55, r + 0.55, 36, cTrav, 2.2);
    addCyl(B.promenade, cx, cy, z - 0.06, z + 0.064, r - 0.45, r - 0.45, 36, rgb('#ccc6c8'), 1.5);
    addCyl(B.hex, cx, cy, z - 0.04, z + 0.070, r * 0.52, r * 0.52, 28, cWhite, 1.0);
    addCyl(B.travertine, cx, cy, z - 0.03, z + 0.076, r * 0.44, r * 0.44, 28, cTrav, 1.8);
    if (pz.fountain) {
      // Sculpted 3-tier European limestone fountain
      addCyl(B.travertine, cx, cy, z + 0.06, z + 0.62, 2.65, 2.55, 24, cTrav, 1.6, true, 0.85);
      addCyl(B.travertine, cx, cy, z + 0.62, z + 0.72, 2.82, 2.75, 24, rgb('#f4efe5'), 1.6);
      // Central dark aqua fountain basin disc rendered via cool tinted stone + pedestal bowls
      addCyl(B.potCobalt, cx, cy, z + 0.52, z + 0.64, 2.34, 2.34, 24, rgb('#39a2b2'), 1.6);
      addCyl(B.travertine, cx, cy, z + 0.60, z + 1.55, 0.44, 0.28, 16, cTrav);
      addCyl(B.travertine, cx, cy, z + 1.48, z + 1.72, 0.52, 1.32, 20, rgb('#f3eee4'));
      addCyl(B.travertine, cx, cy, z + 1.70, z + 2.42, 0.26, 0.16, 14, cTrav);
      addCyl(B.travertine, cx, cy, z + 2.35, z + 2.54, 0.28, 0.72, 16, rgb('#f3eee4'));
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
      Math.abs(mx - 10) < 4.5 ||  // North grand bridge
      Math.abs(mx - 36) < 3.8 ||  // Sakura pier
      Math.abs(mx + 6) < 3.4 ||   // Hero pier
      Math.abs(mx - 64) < 3.5 ||  // Cypress islet bridge
      Math.abs(mx - 76) < 5.5 ||  // East canal bridge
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
    addRotBox(B.travertine, lx, ly, z + 0.61, len + 0.06, 0.30, 0.06, yaw, cTrav, 2.0);
  }

  // Iconic Lake Garda Raised Stone Planter Beds overflowing with dense pink/coral/magenta blooms + cycad/palm!
  const gardaPlanters = [
    { x: -112, y: -21.2, w: 4.4, d: 1.75, yaw: 0.06, color: 'pink',    plant: 'cycad_palm' },
    { x: -84,  y: -21.2, w: 4.6, d: 1.85, yaw: 0.0,  color: 'coral',   plant: 'palm' },
    { x: -55,  y: -20.5, w: 4.2, d: 1.70, yaw: 0.04, color: 'pink',    plant: 'cycad_palm' },
    { x: -27,  y: -20.6, w: 4.4, d: 1.75, yaw: 0.0,  color: 'coral',   plant: 'cycad_palm' },
    { x: -12,  y: -20.6, w: 3.6, d: 1.55, yaw: 0.0,  color: 'pink',    plant: 'cycad_palm' },
    { x: 18,   y: -16.2, w: 3.8, d: 1.50, yaw: 0.0,  color: 'magenta', plant: 'cycad_palm' },
    { x: 46,   y: -20.8, w: 4.4, d: 1.75, yaw: -0.02, color: 'coral',  plant: 'palm' },
    { x: 86,   y: -21.6, w: 4.6, d: 1.80, yaw: -0.04, color: 'pink',   plant: 'cycad_palm' },
    { x: 102,  y: -22.2, w: 4.2, d: 1.70, yaw: -0.08, color: 'magenta',plant: 'palm' },
    // South promenade planters
    { x: -64,  y: -130.8, w: 4.2, d: 1.65, yaw: 0.0, color: 'pink',    plant: 'cycad_palm' },
    { x: 34,   y: -130.8, w: 4.2, d: 1.65, yaw: 0.0, color: 'coral',   plant: 'cycad_palm' },
    { x: 74,   y: -130.4, w: 4.2, d: 1.65, yaw: 0.0, color: 'magenta', plant: 'palm' },
  ];
  const addCushionBlooms = (cx, cy, zTop, w, d, yaw, colorKey) => {
    const f = new Frame2D(cx, cy, zTop, yaw);
    const bk = colorKey === 'coral' ? B.bloomCoral
      : colorKey === 'magenta' ? B.bloomMagenta
      : colorKey === 'gold' ? B.bloomGold : B.bloomPink;
    const baseCol = colorKey === 'coral' ? rgb('#e8532a')
      : colorKey === 'magenta' ? rgb('#d42478')
      : colorKey === 'gold' ? rgb('#eba834') : rgb('#f095bb');
    const cLeaf = rgb('#355c2b');
    const count = Math.round(w * d * 11.5);
    for (let i = 0; i < count; i++) {
      const u = (rnd() - 0.5) * (w - 0.14);
      const v = (rnd() - 0.5) * (d - 0.14);
      const dome = 1 - Math.min(1, ((u / (w * 0.54)) ** 2 + (v / (d * 0.54)) ** 2) * 0.52);
      const p = f.pt(u, v, 0.08 + dome * 0.24);
      if (i % 2 === 0) {
        addSphere(B.foliageLow, p[0], p[1], p[2] - 0.03, 0.16 + rnd() * 0.07, 0.15 + rnd() * 0.06, 0.13 + dome * 0.06, 7, 5, cLeaf);
      }
      const vary = 0.84 + rnd() * 0.30;
      const bc = [Math.min(1, baseCol[0] * vary), Math.min(1, baseCol[1] * vary), Math.min(1, baseCol[2] * vary)];
      addSphere(bk, p[0] + (rnd() - 0.5) * 0.12, p[1] + (rnd() - 0.5) * 0.12, p[2] + 0.06 + rnd() * 0.07,
        0.095 + rnd() * 0.055, 0.095 + rnd() * 0.055, 0.075 + rnd() * 0.045, 7, 5, bc);
      if (colorKey === 'pink' && rnd() < 0.32) {
        addSphere(B.bloomWhite, p[0] + 0.06, p[1] - 0.05, p[2] + 0.09, 0.055, 0.055, 0.045, 6, 4, rgb('#fbf8f3'));
      }
    }
  };
  for (const pl of gardaPlanters) {
    const z = zLand(pl.x, pl.y);
    addRotBox(B.charcoal, pl.x, pl.y, z + 0.26, pl.w, pl.d, 0.48, pl.yaw, rgb('#595d5e'), 1.8, 0.82);
    addRotBox(B.travertine, pl.x, pl.y, z + 0.51, pl.w + 0.08, pl.d + 0.08, 0.05, pl.yaw, cTrav, 1.8);
    addRotBox(B.soil, pl.x, pl.y, z + 0.48, pl.w - 0.16, pl.d - 0.16, 0.06, pl.yaw, rgb('#403224'), 1.2);
    addCushionBlooms(pl.x, pl.y, z + 0.50, pl.w, pl.d, pl.yaw, pl.color);
    planterPlants.push({
      species: pl.plant,
      x: pl.x, y: pl.y, z: z + 0.50,
      scale: pl.plant === 'palm' ? 0.74 : 0.96,
    });
  }

  // ---- 4. Signature Bungalow Part 2 Potted Flower Rows Along Promenades & Viale Verde ----
  const addPottedBloom = (x, y, z, idx) => {
    const pick = idx % 5;
    const potBucket = pick === 0 ? B.potCobalt : pick % 2 === 0 ? B.potIvory : B.potClay;
    const potCol = pick === 0 ? rgb('#2b589c') : pick % 2 === 0 ? rgb('#ebe5da') : rgb('#ba9478');
    const r = 0.17 + (idx % 3) * 0.025;
    const h = 0.31 + (idx % 2) * 0.07;
    addCyl(potBucket, x, y, z, z + h, r * 0.72, r, 9, potCol, 1.0, true, 0.84);
    addCyl(B.potIvory, x, y, z + h - 0.035, z + h + 0.01, r * 1.06, r * 1.06, 9, rgb('#efeae0'), 1.0);
    addSphere(B.foliageLow, x, y, z + h + 0.14, r * 1.12, r * 1.12, 0.17, 6, 4, rgb('#39622f'));
    const bks = [B.bloomPink, B.bloomCoral, B.bloomGold, B.bloomMagenta, B.bloomWhite];
    const cols = [rgb('#ef8bb5'), rgb('#e85f36'), rgb('#ebb138'), rgb('#d62b7c'), rgb('#f9f6f0')];
    const bi = idx % bks.length;
    addSphere(bks[bi], x + 0.05, y + 0.03, z + h + 0.24, r * 0.65, r * 0.65, 0.11, 5, 3, cols[bi]);
    addSphere(bks[bi], x - 0.06, y - 0.04, z + h + 0.21, r * 0.55, r * 0.55, 0.10, 5, 3, cols[bi]);
  };

  let potIdx = 0;
  // North side of Grand Promenade
  for (const s of samplePolyline(spec.paths[0].points, 4.6)) {
    if (s.x > -8 && s.x < 23) continue; // Hero Villa has its own rich pot rows!
    if (Math.abs(s.x + 42) < 10 || Math.abs(s.x - 54) < 8) continue;
    const px = s.x + s.nx * 2.55, py = s.y + s.ny * 2.55;
    if (sampler.isWater(px, py, 0.6)) continue;
    addPottedBloom(px, py, zLand(px, py) + 0.03, potIdx++);
  }
  // Both edges of Viale Verde tree tunnel
  const viale = spec.paths.find((p) => p.id === 'viale-verde');
  if (viale) {
    for (const s of samplePolyline(viale.points, 5.4)) {
      for (const side of [-1, 1]) {
        const px = s.x + s.nx * side * 2.08, py = s.y + s.ny * side * 2.08;
        if (sampler.isWater(px, py, 0.6)) continue;
        addPottedBloom(px, py, zLand(px, py) + 0.03, potIdx++);
      }
    }
  }

  // ---- 5. Pond Travertine Stepping Stones & Pocket-Pond Private Teak Sitting Decks ----
  for (const pd of spec.majorPonds) {
    for (const [sx, sy] of pd.steppingStones || []) {
      const zTop = pd.waterZ + 0.12;
      addCyl(B.travertine, sx, sy, pd.bedZ, zTop, 0.56, 0.60, 12, cTrav, 1.4, true, 0.78);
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
    // Simple low teak water steps beside the deck
    f.box(B.travertine, -1.65, -0.85, -0.22, -1.1, 0.85, -0.06, cTrav, 1.4);
    addBox(walkB, dx - 1.4, dy - 1.65, zTop - 0.12, dx + 1.4, dy + 1.65, zTop);
  }

  // ---- 6. Build PBR Materials (With Live Monsoon Wet-Puddle Shader Patch on All Paving!) ----
  const mkTexMat = (kind, base, alt, rough, opts = {}) => {
    const tex = viewer.synth?.make(kind, { base, alt, seed: opts.seed || 11, params: opts.params || null });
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
    if (opts.wet) patchWetPuddles(m, rainUniform);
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

  const matMap = {
    hex:          mkTexMat('hexpaver', '#9e584a', '#82463c', 0.78, { wet: true, seed: 3 }),
    hexYellow:    mkTexMat('hexpaver', '#d8c36c', '#bea64e', 0.74, { wet: true, seed: 5 }),
    promenade:    mkTexMat('cobble',   '#b5afb4', '#86828a', 0.76, { wet: true, seed: 17, ns: 1.1 }),
    travertine:   mkTexMat('stone',    '#eee7da', '#d8d0c1', 0.62, { wet: true, seed: 29, ns: 0.55 }),
    flagstone:    mkTexMat('paver',    '#e6dbc6', '#cbbda4', 0.70, { wet: true, seed: 37, ns: 0.7 }),
    santorini:    mkTexMat('cobble',   '#7e7a78', '#f5f3ee', 0.72, { wet: true, seed: 53, ns: 1.15 }),
    gravel:       mkTexMat('gravel',   '#dcd4c4', '#b8af9e', 0.90, { wet: true, seed: 61, ns: 0.8 }),
    charcoal:     mkTexMat('stone',    '#4b5056', '#363b40', 0.58, { wet: true, seed: 71, metal: 0.12 }),
    teak:         mkTexMat('deck',     '#9b6940', '#70492b', 0.62, { wet: true, seed: 75 }),
    potIvory:     mkFlatMat(0.60),
    potClay:      mkFlatMat(0.66),
    potCobalt:    mkFlatMat(0.26, { clearcoat: 0.65 }),
    soil:         mkTexMat('soil',     '#423326', '#2c2117', 0.96, { seed: 9 }),
    bloomPink:    mkFlatMat(0.76),
    bloomCoral:   mkFlatMat(0.74),
    bloomGold:    mkFlatMat(0.74),
    bloomMagenta: mkFlatMat(0.72),
    bloomWhite:   mkFlatMat(0.78),
    foliageLow:   mkFlatMat(0.84),
  };

  for (const [k, bk] of Object.entries(B)) {
    if (!bk.pos.length) continue;
    const g = buildBucketGeo(bk);
    geometries.push(g);
    const mesh = new THREE.Mesh(g, matMap[k]);
    mesh.receiveShadow = true;
    mesh.castShadow = !['hex', 'hexYellow', 'promenade', 'flagstone', 'santorini', 'gravel', 'soil'].includes(k);
    mesh.name = `vlc-paths-${k}`;
    group.add(mesh);
  }

  const walkGeo = buildBucketGeo(walkB, { withColor: false });
  geometries.push(walkGeo);

  return {
    group,
    walkGeometry: walkGeo,
    planterPlants,
    updateLighting(_gradeName, rain = 0) {
      rainUniform.value = rain;
      const envBoost = 0.95 + rain * 1.15;
      for (const k of ['hex', 'hexYellow', 'promenade', 'travertine', 'flagstone', 'santorini', 'teak']) {
        matMap[k].envMapIntensity = envBoost;
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
