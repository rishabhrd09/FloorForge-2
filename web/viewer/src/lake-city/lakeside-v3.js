// Strictly-additive v3 Photorealistic Lakeside & Atmospheric Landmarks for Villa Lago:
//   A. Ponte dei Fiori (Interlaken rainy rainbow-flower stone bridge + vintage horse-drawn carriage!)
//   B. Cascading Purple Wisteria Belle Époque Swiss Villa & South Wet-Cobble Café Quay (3 cream umbrellas!)
//   C. Interlaken Aare River Dry-Stone Embankments, East Belle Époque Townhouses, Pollarded Plane Trees
//      & overflowing wild purple/magenta/pink flower cascades along the East Stone Bridge rail
//   D. Interlaken Höhematte Curved Tiered Pale-Aqua Turquoise Park Fountain, 2 Dark-Bronze Classical
//      Park Statues & Low Stacked-Slate Dry-Stone Wall overflowing w/ tangerine & magenta wildflowers
//   E. Santorini Scala Blu Blue-Hour Curved Dark-Slate Staircase w/ 12 Warm-Amber Recessed Wall LEDs,
//      2 Backlit Glowing Cyan-Turquoise Infinity Plunge Pools, Chrome Ladders, Loungers, Closed Parasols
//      & White Terraced Pergola overlooking Lago Brienz & Surya Sarovar
//   F. Lake Como Mottled-Bark Sycamore (Platanus) Framing Tree + Backlit Lobed Leaf Canopy,
//      Narrow Pale-Pebble Shoreline Strip & White + Royal-Violet Petunia Hedge Border
//   G. High-Alpine Angular Silver-Grey Granite Shoreline Boulder Clusters (Eiger-style coves)
//   H. Menaggio Pastel Terracotta Bay Villages, 2 Floating Wooden Sailboat Marinas (14 crisp white
//      moored sailboats!) & ~78 Batched Distant Hillside Swiss/Italian Chalet Hamlets anchored on exact
//      mountain amphitheatre pasture vertices
//   I. Nordic Aurora Forest Path Rustic Brass Hurricane Lanterns & Tall Dark Spruce Cathedral Silhouettes
import { patchBasinWater, patchFountainStream } from '../dream-city/fountain-water.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../util.js';
import {
  addBeam, addBox, addCyl, addRotBox, addSphere, buildBucketGeo,
  Frame2D, makeBucket, pushQuad, pushTri, rgb, s2t, samplePolyline,
} from './geo.js';
import {
  addCrossedCard, bleedAlphaCanvas, calibratedRgb, getNeutralTex,
  makeFlowerSprayCardTex, makeWisteriaRacemeCardTex,
  patchArchitecturalGlass, patchBotanicalCard, patchShorelineWetBand,
  patchStaggeredWindows, patchTactilePaving, patchWindCloth,
} from './pbr.js';
import { evalGerstnerWave, waveSlopeToLocalPitchRoll } from './physics.js';

// ---- Procedural High-Detail Canvas Textures (Node-safe fallback to null) ----
function makeSycamoreBarkTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  // Authentic London Plane / Sycamore (Platanus) peeling mottled camouflage bark!
  ctx.fillStyle = '#4e563f';
  ctx.fillRect(0, 0, 512, 512);
  const rnd = mulberry32(902107);
  const tones = ['#707a57', '#9c9e72', '#c8c492', '#3d4531', '#858860', '#b4b282', '#5b6349'];
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 512, y = rnd() * 512;
    const rx = 10 + rnd() * 28, ry = 18 + rnd() * 56;
    ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        if (x + ox < -60 || x + ox > 572 || y + oy < -60 || y + oy > 572) continue;
        ctx.beginPath();
        const pts = 7;
        for (let p = 0; p < pts; p++) {
          const a = (p / pts) * Math.PI * 2;
          const j = 0.62 + rnd() * 0.58;
          const px = x + ox + Math.cos(a) * rx * j;
          const py = y + oy + Math.sin(a) * ry * j;
          if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  // Subtle dark vertical bark fissures
  ctx.strokeStyle = 'rgba(28,32,22,0.34)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 512, y = rnd() * 512;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 14, y + 32 + rnd() * 48);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.2, 2.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSycamoreLeafSprayTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 512, 512);
  const rnd = mulberry32(441923);

  // Draw a graceful botanical sprig of 5-lobed Platanus/maple backlit leaves!
  const drawLobedLeaf = (cx, cy, r, rot, colA, colB) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const gr = ctx.createRadialGradient(0, r * 0.15, r * 0.08, 0, 0, r * 1.1);
    gr.addColorStop(0, colB);
    gr.addColorStop(0.62, colA);
    gr.addColorStop(1, '#f4fad8'); // sunlit backlit neutral-pale rim (vertexColors/instanceColor control hue!)
    ctx.fillStyle = gr;
    ctx.beginPath();
    const lobes = 5;
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = -Math.PI * 0.88 + t * Math.PI * 1.76;
      const lobeEnv = Math.pow(Math.abs(Math.cos(ang * (lobes * 0.52))), 0.65);
      const tooth = 0.90 + 0.14 * Math.sin(ang * 24.0);
      const sideScale = 1.0 - 0.24 * Math.abs(ang / Math.PI);
      const rad = r * (0.38 + 0.66 * lobeEnv) * tooth * sideScale;
      const px = Math.sin(ang) * rad;
      const py = -Math.cos(ang) * rad;
      if (i === 0) ctx.moveTo(0, r * 0.28);
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    // Delicate pale central veins
    ctx.strokeStyle = 'rgba(244,252,226,0.50)';
    ctx.lineWidth = Math.max(1.2, r * 0.025);
    for (const va of [-1.15, -0.58, 0, 0.58, 1.15]) {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.18);
      ctx.lineTo(Math.sin(va) * r * 0.78, -Math.cos(va) * r * 0.78);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Pale neutral-sage twigs so vertexColors/instanceColor never square green*dark below dielectric 0.03!
  ctx.strokeStyle = '#c8beaa';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(256, 488); ctx.quadraticCurveTo(250, 260, 258, 70); ctx.stroke();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rnd() * 0.35;
    const dist = 48 + rnd() * 145;
    const lx = 256 + Math.cos(a) * dist * 1.05;
    const ly = 256 + Math.sin(a) * dist * 0.92;
    const rad = 52 + rnd() * 38;
    const sunlit = rnd() > 0.45;
    drawLobedLeaf(
      lx, ly, rad, a + Math.PI * 0.5 + (rnd() - 0.5) * 0.7,
      sunlit ? '#e6f2da' : '#dcead0',
      sunlit ? '#f6faee' : '#eff6e4',
    );
  }
  bleedAlphaCanvas(c, [226, 238, 210], 0.42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWetCobbleTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  // Neutral luminance-centered cobblestone map so vertexColors control exact dielectric linear albedo
  ctx.fillStyle = '#9aa0a6';
  ctx.fillRect(0, 0, 512, 512);
  const rnd = mulberry32(773311);
  const rows = 14, cols = 10;
  const rh = 512 / rows, cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * cw + off + 2.5;
      const y = r * rh + 2.5;
      const shade = 186 + Math.floor(rnd() * 48);
      const warm = Math.floor((rnd() - 0.5) * 14);
      ctx.fillStyle = `rgb(${Math.min(250, shade + warm)},${shade},${Math.min(250, shade + 4)})`;
      ctx.beginPath();
      ctx.roundRect(x, y, cw - 5, rh - 5, 6);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDryStoneWallTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  // Neutral luminance-centered stacked dry-stone wall map (no albedo squaring with vertexColors)
  ctx.fillStyle = '#a0a4a8';
  ctx.fillRect(0, 0, 512, 512);
  const rnd = mulberry32(558821);
  let y = 0;
  while (y < 512) {
    const h = 22 + Math.floor(rnd() * 24);
    let x = -18 + Math.floor(rnd() * 14);
    while (x < 512) {
      const w = 44 + Math.floor(rnd() * 64);
      const v = 182 + Math.floor(rnd() * 54);
      const t = Math.floor((rnd() - 0.4) * 14);
      ctx.fillStyle = `rgb(${Math.min(250, v + t)},${v + 1},${Math.min(250, v + 3 - Math.floor(t * 0.3))})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, w - 4, h - 4, 4);
      ctx.fill();
      x += w;
    }
    y += h;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Crisp faceted angular alpine granite boulder helper (Photo 8 Eiger-style silver-grey boulders!)
function addAngularGranite(bucket, cx, cy, cz, rx, ry, rz, seed, colBase) {
  const rnd = mulberry32(seed);
  const nU = 8, nV = 5;
  const pts = [];
  const rotZ = rnd() * Math.PI * 2;
  const czR = Math.cos(rotZ), szR = Math.sin(rotZ);
  for (let iv = 0; iv <= nV; iv++) {
    const phi = (iv / nV) * Math.PI;
    const row = [];
    for (let iu = 0; iu <= nU; iu++) {
      const iuW = iu === nU ? 0 : iu;
      const th = (iuW / nU) * Math.PI * 2;
      const hash = Math.sin(iuW * 12.7 + iv * 31.3 + seed * 0.17) * 43758.5453;
      const f = hash - Math.floor(hash);
      const ridge = 0.72 + 0.44 * f + 0.14 * Math.cos(th * 3 + seed) * Math.sin(phi);
      const lx = Math.sin(phi) * Math.cos(th) * rx * ridge;
      const ly = Math.sin(phi) * Math.sin(th) * ry * ridge;
      let lz = Math.cos(phi) * rz * (iv === nV ? 0.65 : ridge);
      if (lz > rz * 0.48) lz = rz * 0.48 + (lz - rz * 0.48) * 0.52; // crisp angular slab top!
      const wx = cx + lx * czR - ly * szR;
      const wy = cy + lx * szR + ly * czR;
      row.push([wx, wy, cz + lz]);
    }
    pts.push(row);
  }
  for (let iv = 0; iv < nV; iv++) {
    for (let iu = 0; iu < nU; iu++) {
      const a = pts[iv][iu], b = pts[iv + 1][iu], c = pts[iv + 1][iu + 1], d = pts[iv][iu + 1];
      let nx, ny, nz;
      if (iv === 0) {
        // North pole cap: a === d, emit single crisp outward triangle (a, b, c)
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz);
        if (nl < 1e-6) { nx = 0; ny = 0; nz = 1; } else { nx /= nl; ny /= nl; nz /= nl; }
        const shade = 0.78 + Math.max(0, nz) * 0.30 + ((iv * 3 + iu) % 3 - 1) * 0.04;
        const col = [colBase[0] * shade, colBase[1] * shade, colBase[2] * shade];
        pushTri(bucket, a, b, c, [nx, ny, nz], [0.5, 0], [0, 1], [1, 1], col);
      } else if (iv === nV - 1) {
        // South pole cap: b === c, emit single crisp outward triangle (a, b, d) — prevents [0,0,0] normal NaN in Bloom!
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
        nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz);
        if (nl < 1e-6) { nx = 0; ny = 0; nz = -1; } else { nx /= nl; ny /= nl; nz /= nl; }
        const shade = 0.78 + Math.max(0, nz) * 0.30 + ((iv * 3 + iu) % 3 - 1) * 0.04;
        const col = [colBase[0] * shade, colBase[1] * shade, colBase[2] * shade];
        pushTri(bucket, a, b, d, [nx, ny, nz], [0, 0], [0.5, 1], [1, 0], col);
      } else {
        const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
        const vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
        // Diagonal cross (c - a) x (d - b) points outward for (a=NW, b=SW, c=SE, d=NE)
        nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz);
        if (nl < 1e-6) { nx = 0; ny = 0; nz = 1; } else { nx /= nl; ny /= nl; nz /= nl; }
        const shade = 0.78 + Math.max(0, nz) * 0.30 + ((iv * 3 + iu) % 3 - 1) * 0.04;
        const col = [colBase[0] * shade, colBase[1] * shade, colBase[2] * shade];
        pushQuad(bucket, a, b, c, d, [nx, ny, nz], [0, 0], [1, 0], [1, 1], [0, 1], col);
      }
    }
  }
}

// Find exact waterline crossing along a ray from an inside-water point (x0, y0) -> outside-land point (x1, y1)
function findShoreCrossing(sampler, x0, y0, x1, y1, iters = 12) {
  let lo = 0, hi = 1;
  if (!sampler.isWater(x0, y0, 0)) return null;
  if (sampler.isWater(x1, y1, 0)) return null;
  for (let i = 0; i < iters; i++) {
    const mid = (lo + hi) * 0.5;
    if (sampler.isWater(x0 + (x1 - x0) * mid, y0 + (y1 - y0) * mid, 0)) lo = mid;
    else hi = mid;
  }
  const t = (lo + hi) * 0.5;
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
}

function pushWalkQuad(walkB, a, b, c, d) {
  pushQuad(walkB, a, b, c, d, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
}

function pushWalkFrameQuad(walkB, f, u0, v0, u1, v1, w) {
  pushWalkQuad(walkB, f.pt(u0, v0, w), f.pt(u1, v0, w), f.pt(u1, v1, w), f.pt(u0, v1, w));
}

export function buildLakesideV3(viewer, spec, sampler, terrainGroup = null, sharedUniforms = null) {
  const rnd = mulberry32((spec.seed || 20261207) ^ 0x91e3a7);
  const group = new THREE.Group();
  group.name = 'lake-city-lakeside-v3';
  const geometries = [];
  const materials = [];
  const textures = [];
  const v3Plants = [];
  const pointLights = []; // { light, role }
  const bobbingBoats = []; // instanced sailboat entries: { x, y, z, yaw, scale, ph, amp }
  const animatedJets = []; // fountain spray meshes
  const extraObstacles = []; // { kind: 'circle'|'obb', ... } shared with Activa obstacle check
  const v3Seats = []; // sittable outdoor chairs/benches in Ponte dei Fiori & riverside terraces!

  // Neutral pooled PBR textures (eliminates linear albedo squaring & collapses VRAM)
  const stoneTex = getNeutralTex(viewer, 'stone');
  const stuccoTex = getNeutralTex(viewer, 'render');
  const woodTex = getNeutralTex(viewer, 'wood');
  const sycBarkTex = makeSycamoreBarkTex();
  const sycLeafTex = makeSycamoreLeafSprayTex();
  const wetCobbleTex = makeWetCobbleTex();
  const dryStoneTex = makeDryStoneWallTex();
  const flowerCardTex = makeFlowerSprayCardTex();
  const wisteriaCardTex = makeWisteriaRacemeCardTex();
  for (const t of [sycBarkTex, sycLeafTex, wetCobbleTex, dryStoneTex, flowerCardTex, wisteriaCardTex]) {
    if (t) textures.push(t);
  }

  const B = {
    stucco: makeBucket(),
    whitewash: makeBucket(),
    limestone: makeBucket(),
    dryStone: makeBucket(),
    cobble: makeBucket(),
    slate: makeBucket(),
    granite: makeBucket(),
    roofSlate: makeBucket(),
    roofTerra: makeBucket(),
    timber: makeBucket(),
    iron: makeBucket(),
    chrome: makeBucket(),
    brass: makeBucket(),
    bronze: makeBucket(),
    shutter: makeBucket(),
    fabric: makeBucket(),
    carriageBlk: makeBucket(),
    horse: makeBucket(),
    foliage: makeBucket(),
    spruce: makeBucket(),
    leafCard: makeBucket(),
    flower: makeBucket(),
    wisteria: makeBucket(),
    pebble: makeBucket(),
    bark: makeBucket(),
    winGlow: makeBucket(),
    lampGlow: makeBucket(),
    stepLed: makeBucket(),
    sailWhite: makeBucket(),
    boatHull: makeBucket(),
  };
  const walkB = makeBucket();
  const obsB = makeBucket();

  const wz = spec.lake?.waterZ ?? -1.32;
  // Physical calibrated dielectric linear palette (Y strictly inside [0.032, 0.84])
  const cIvory = calibratedRgb('#ebe5d8', 1.0, 0.04, 0.78);
  const cWW = calibratedRgb('#ece9e2', 1.0, 0.04, 0.82);
  const cLime = calibratedRgb('#dcd5c6', 1.0, 0.04, 0.72);
  const cLimeWarm = calibratedRgb('#d2c7b3', 1.0, 0.04, 0.65);
  const cDry = calibratedRgb('#8c9298', 1.0, 0.14, 0.42);
  const cDryDk = calibratedRgb('#6a7076', 1.0, 0.10, 0.30);
  const cCobble = calibratedRgb('#7e786e', 1.0, 0.16, 0.30);
  const cSlateStep = calibratedRgb('#485668', 1.0, 0.06, 0.22);
  const cRoofSl = calibratedRgb('#48525e', 1.0, 0.06, 0.20);
  const cRoofSlDk = calibratedRgb('#3d4652', 1.0, 0.045, 0.16);
  const cTimber = calibratedRgb('#805d3e', 1.0, 0.082, 0.26);
  const cTimberDk = calibratedRgb('#6c4e34', 1.0, 0.068, 0.19);
  const cTimberWeath = calibratedRgb('#8a745d', 1.0, 0.12, 0.36);
  const cIron = rgb('#2b3036');   // conductor (metalness 0.82)
  const cBrass = rgb('#cfa44c');  // conductor (metalness 0.90)
  const cChrome = rgb('#dce4ec'); // conductor (metalness 0.96)
  const cBronze = rgb('#3a4842'); // conductor (metalness 0.78)
  const cSage = calibratedRgb('#5f7d65', 1.0, 0.10, 0.36);
  const cCreamFab = calibratedRgb('#eae2d3', 1.0, 0.04, 0.76);
  const cTaupeFab = calibratedRgb('#a69b8d', 1.0, 0.16, 0.50);
  const cBlkGloss = calibratedRgb('#383d44', 1.0, 0.038, 0.12);
  const cFlame = rgb('#ffd484');
  const cStepAmber = rgb('#ffa63c');
  const cLeafDk = calibratedRgb('#548a40', 1.0, 0.12, 0.30);
  const cLeafMid = calibratedRgb('#6ba44c', 1.0, 0.18, 0.40);
  const cLeafLt = calibratedRgb('#84bc58', 1.0, 0.24, 0.50);
  const cSpruceA = calibratedRgb('#2c4d36', 1.0, 0.045, 0.14);
  const cSpruceB = calibratedRgb('#345a3e', 1.0, 0.055, 0.18);
  const cWinBase = rgb('#ffe1a6');

  // Shared alpha-tested botanical spray card helper (replaces faceted micro-spheres!)
  const addFloralCluster = (cx, cy, cz, rx, ry, rz, palette, count = 6, withLeaves = true) => {
    const n = Math.max(3, Math.min(10, Math.round(count * 0.90)));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rnd() * 0.75;
      const d = 0.06 + rnd() * 0.76;
      const fx = cx + Math.cos(a) * rx * d;
      const fy = cy + Math.sin(a) * ry * d;
      const fz = cz + (rnd() - 0.45) * rz * 0.65;
      const yaw = rnd() * Math.PI * 2;
      if (withLeaves && k % 2 === 0) {
        const lw = Math.max(0.28, (rx + ry) * 0.50) * (0.85 + rnd() * 0.34);
        addCrossedCard(B.leafCard, fx, fy, fz - lw * 0.28, lw, lw * 0.82, yaw + 0.4,
          k % 4 === 0 ? cLeafMid : cLeafLt, 0.28, false);
      }
      const cPick = palette[Math.floor(rnd() * palette.length)];
      const shade = 0.94 + rnd() * 0.12;
      // Keep floral sprays crisp & luminous inside dielectric linear Y in [0.18, 0.72]
      const scCol = calibratedRgb(cPick, shade, 0.18, 0.72);
      const fw = Math.max(0.24, Math.min(0.54, (rx + ry) * 0.50)) * (0.84 + rnd() * 0.36);
      addCrossedCard(B.flower, fx + (rnd() - 0.5) * 0.06, fy + (rnd() - 0.5) * 0.06, fz - fw * 0.18,
        fw, fw * 0.90, yaw, scCol, 0.24, false);
    }
  };

  // Shared cascading lilac-purple Wisteria raceme alpha-tested botanical card curtain!
  const cWistA = calibratedRgb('#8562d2', 1.0, 0.15, 0.56);
  const cWistB = calibratedRgb('#9c7ee2', 1.0, 0.20, 0.68);
  const cWistC = calibratedRgb('#bfb0ea', 1.0, 0.34, 0.78);
  const cWistD = calibratedRgb('#d6cef0', 1.0, 0.48, 0.82);
  const addWisteriaCurtain = (x0, y0, x1, y1, zTop, count, maxDrop, outNx, outNy) => {
    const cardCount = Math.max(6, Math.round(count * 1.05));
    for (let i = 0; i < cardCount; i++) {
      const t = (i + 0.2 + rnd() * 0.6) / cardCount;
      const bx = x0 + (x1 - x0) * t + outNx * (0.14 + rnd() * 0.18);
      const by = y0 + (y1 - y0) * t + outNy * (0.14 + rnd() * 0.18);
      const drop = maxDrop * (0.48 + rnd() * 0.58);
      // Leafy emerald vine crown cards at top of raceme
      if (i % 2 === 0) {
        addCrossedCard(B.leafCard, bx - outNx * 0.04, by - outNy * 0.04, zTop - 0.22 - rnd() * 0.20,
          0.62 + rnd() * 0.28, 0.52 + rnd() * 0.22, rnd() * Math.PI, i % 4 === 0 ? cLeafMid : cLeafDk, 0.22, false);
      }
      if (i % 3 === 0) {
        addBeam(B.timber, [bx - outNx * 0.08, by - outNy * 0.08, zTop + 0.18],
          [bx - outNx * 0.06, by - outNy * 0.06, zTop - drop * 0.58], 0.024, cTimberDk, 5);
      }
      // Graceful hanging crossed raceme cards (replaces stacked sphere columns!)
      const wCard = 0.46 + rnd() * 0.26;
      const col = i % 4 === 0 ? cWistA : i % 4 === 1 ? cWistB : i % 4 === 2 ? cWistC : cWistD;
      const yaw = Math.atan2(outNy, outNx) + (rnd() - 0.5) * 0.9;
      addCrossedCard(B.wisteria, bx, by, zTop + 0.04, wCard, drop, yaw, col, 0.10, true);
      if (drop > 1.8 && i % 2 === 0) {
        addCrossedCard(B.wisteria, bx + outNx * 0.10, by + outNy * 0.10, zTop - drop * 0.28,
          wCard * 0.84, drop * 0.76, yaw + 0.65, cWistC, 0.12, true);
      }
    }
  };

  // Helper: Architectural London Georgian / Lake Como Heritage Townhouse
  // (rusticated Bath-stone base, pedimented fanlight portico, projecting bow windows,
  //  multi-pane 6-over-6 sash mullions, wrought-iron Juliet balconies, Welsh slate Mansard roof, dormers & chimneys!)
  const addBelleEpoqueVilla = (cx, cy, zBase, w, d, eavesH, ridgeH, yaw, {
    wisteriaFront = false, wisteriaEast = false, shutters = cSage, cafeAwning = false,
    wallTone = 'chelsea_cream',
  } = {}) => {
    const f = new Frame2D(cx, cy, zBase, yaw);
    const hw = w * 0.5, hd = d * 0.5;
    const isTall = eavesH > 8.0;
    // Calibrated London Georgian upper facade palette (warm heritage brick or Bath-stone cream stucco)
    const cUpperWall = wallTone === 'london_brick'
      ? calibratedRgb('#9c6e58', 1.0, 0.16, 0.34)
      : wallTone === 'warm_ochre'
        ? calibratedRgb('#d6c6a8', 1.0, 0.44, 0.68)
        : calibratedRgb('#e4dcd0', 1.0, 0.52, 0.76);
    const cTrim = calibratedRgb('#ece6dc', 1.0, 0.58, 0.80);
    const cAshlar = calibratedRgb('#ddd5c6', 1.0, 0.46, 0.70);
    const cDoor = calibratedRgb('#2c3c36', 1.0, 0.042, 0.095);
    const cChimPot = calibratedRgb('#9b5e46', 1.0, 0.14, 0.30);

    // Dressed stone foundation skirt + rusticated Bath-stone ashlar ground floor (0.45..3.45 m)
    f.box(B.dryStone, -hw - 0.16, -hd - 0.16, -2.6, hw + 0.16, hd + 0.16, 0.48, cDry, 2.0, 0.76);
    f.box(B.limestone, -hw - 0.06, -hd - 0.06, 0.48, hw + 0.06, hd + 0.06, 3.45, cAshlar, 2.2, 0.88);
    // Horizontal ashlar rustication grooves along ground floor
    for (const gz of [1.18, 1.92, 2.68]) {
      f.box(B.limestone, -hw - 0.09, -hd - 0.09, gz, hw + 0.09, hd + 0.09, gz + 0.055, cLimeWarm, 1.8);
    }
    // Upper stories (warm Chelsea stucco / London heritage masonry)
    f.box(B.stucco, -hw, -hd, 3.45, hw, hd, eavesH, cUpperWall, 2.6, 0.90);
    // Moulded classical floor string-courses & stepped projecting dentil roof cornice + low parapet
    for (const sz of [3.42, 6.28]) {
      if (sz < eavesH - 0.5) {
        f.box(B.limestone, -hw - 0.18, -hd - 0.18, sz, hw + 0.18, hd + 0.18, sz + 0.22, cTrim, 2.0);
      }
    }
    f.box(B.limestone, -hw - 0.28, -hd - 0.28, eavesH - 0.22, hw + 0.28, hd + 0.28, eavesH + 0.04, cTrim, 2.0);
    // Crisp stone dentil blocks under main roof cornice
    for (let du = -hw + 0.35; du <= hw - 0.35; du += 0.62) {
      f.box(B.limestone, du - 0.12, -hd - 0.24, eavesH - 0.38, du + 0.12, -hd - 0.02, eavesH - 0.22, cTrim);
      f.box(B.limestone, du - 0.12, hd + 0.02, eavesH - 0.38, du + 0.12, hd + 0.24, eavesH - 0.22, cTrim);
    }
    // Corner quoined Bath-stone pilasters
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        f.box(B.limestone, sx * hw - 0.26, sy * hd - 0.26, 0.48, sx * hw + 0.26, sy * hd + 0.26, eavesH - 0.22, cTrim, 1.6);
      }
    }

    // Steep Welsh blue-slate pitched / Mansard roof + stepped stone gable parapets + twin dormers + London brick chimneys!
    f.gableRoof(B.roofSlate, -hw - 0.55, hw + 0.55, -hd - 0.62, hd + 0.62, eavesH - 0.02, ridgeH, cRoofSl, 1.8);
    f.gableWall(B.stucco, -hw, -hd, hd, eavesH - 0.02, ridgeH - 0.10, false, cUpperWall);
    f.gableWall(B.stucco, hw, -hd, hd, eavesH - 0.02, ridgeH - 0.10, true, cUpperWall);
    // Raised stone parapet coping capping both gable verges
    f.box(B.limestone, -hw - 0.14, -hd - 0.18, eavesH, -hw + 0.14, hd + 0.18, eavesH + 0.48, cTrim);
    f.box(B.limestone, hw - 0.14, -hd - 0.18, eavesH, hw + 0.14, hd + 0.18, eavesH + 0.48, cTrim);
    // Classical pedimented slate dormer windows on BOTH front (-V) & rear (+V) roof slopes!
    for (const vs of [-1, 1]) {
      for (const du of [-hw * 0.46, hw * 0.46]) {
        const dv0 = vs < 0 ? -hd * 0.84 : hd * 0.16;
        const dv1 = vs < 0 ? -hd * 0.16 : hd * 0.84;
        const winV = vs < 0 ? dv0 - 0.03 : dv1 + 0.03;
        f.box(B.limestone, du - 0.78, dv0, eavesH + 0.22, du + 0.78, dv1, eavesH + 1.92, cTrim);
        f.gableRoof(B.roofSlate, du - 0.96, du + 0.96, dv0 - 0.18, dv1 + 0.18, eavesH + 1.84, eavesH + 2.58, cRoofSlDk, 1.2);
        f.box(B.winGlow, du - 0.46, winV - 0.04, eavesH + 0.48, du + 0.46, winV + 0.04, eavesH + 1.62, cWinBase);
        // Dormer sash muntins
        f.box(B.limestone, du - 0.025, winV - 0.06, eavesH + 0.48, du + 0.025, winV + 0.06, eavesH + 1.62, cTrim);
        f.box(B.limestone, du - 0.46, winV - 0.06, eavesH + 1.02, du + 0.46, winV + 0.06, eavesH + 1.07, cTrim);
      }
    }
    // Tall London heritage chimney stacks at BOTH gable ends with paired terracotta chimney pots!
    for (const csx of [-1, 1]) {
      const chU = csx * (hw - 0.52);
      f.box(B.limestone, chU - 0.42, -0.58, eavesH + 0.6, chU + 0.42, 0.58, ridgeH + 1.15, cAshlar);
      f.box(B.limestone, chU - 0.50, -0.66, ridgeH + 1.08, chU + 0.50, 0.66, ridgeH + 1.26, cTrim);
      for (const py of [-0.26, 0.26]) {
        const pp = f.pt(chU, py, ridgeH + 1.24);
        addCyl(B.roofTerra, pp[0], pp[1], pp[2], pp[2] + 0.48, 0.12, 0.095, 7, cChimPot);
      }
    }

    // Helper: multi-pane recessed Georgian 6-over-6 sash window + keystone lintel + moulded sill + iron Juliet rail
    const addGeorgianSash = (u, vFace, z0, winW, winH, outSign, {
      juliet = false, withShutters = false, axis = 'v',
    } = {}) => {
      const hww = winW * 0.5;
      const put = (du0, du1, dv0, dv1, zz0, zz1, bk, col) => {
        if (axis === 'v') f.box(bk, u + du0, vFace + dv0, zz0, u + du1, vFace + dv1, zz1, col);
        else f.box(bk, vFace + dv0, u + du0, zz0, vFace + dv1, u + du1, zz1, col);
      };
      const d0 = outSign < 0 ? -0.14 : -0.02;
      const d1 = outSign < 0 ? 0.02 : 0.14;
      const g0 = outSign < 0 ? -0.07 : 0.01;
      const g1 = outSign < 0 ? -0.01 : 0.07;
      const m0 = outSign < 0 ? -0.10 : 0.0;
      const m1 = outSign < 0 ? 0.0 : 0.10;
      // Stone surround jambs, projecting sill & classical keystone lintel hood
      put(-hww - 0.12, -hww, d0, d1, z0, z0 + winH, B.limestone, cTrim);
      put(hww, hww + 0.12, d0, d1, z0, z0 + winH, B.limestone, cTrim);
      put(-hww - 0.18, hww + 0.18, outSign < 0 ? -0.22 : -0.02, outSign < 0 ? 0.02 : 0.22, z0 - 0.12, z0 + 0.02, B.limestone, cTrim);
      put(-hww - 0.18, hww + 0.18, outSign < 0 ? -0.22 : -0.02, outSign < 0 ? 0.02 : 0.22, z0 + winH, z0 + winH + 0.16, B.limestone, cTrim);
      put(-0.14, 0.14, outSign < 0 ? -0.26 : -0.02, outSign < 0 ? 0.02 : 0.26, z0 + winH - 0.02, z0 + winH + 0.22, B.limestone, cTrim);
      // Reflective recessed architectural glass pane
      put(-hww + 0.02, hww - 0.02, g0, g1, z0 + 0.03, z0 + winH - 0.03, B.winGlow, cWinBase);
      // Crisp Georgian 6-over-6 sash muntin grid (outer frame + central sash bar + fine glazing bars!)
      put(-hww, hww, m0, m1, z0, z0 + 0.055, B.limestone, cTrim);
      put(-hww, hww, m0, m1, z0 + winH - 0.055, z0 + winH, B.limestone, cTrim);
      put(-hww, -hww + 0.05, m0, m1, z0, z0 + winH, B.limestone, cTrim);
      put(hww - 0.05, hww, m0, m1, z0, z0 + winH, B.limestone, cTrim);
      put(-hww, hww, m0, m1, z0 + winH * 0.48, z0 + winH * 0.54, B.limestone, cTrim);
      put(-0.022, 0.022, m0, m1, z0, z0 + winH, B.limestone, cTrim);
      put(-hww, hww, m0, m1, z0 + winH * 0.25, z0 + winH * 0.28, B.limestone, cTrim);
      put(-hww, hww, m0, m1, z0 + winH * 0.74, z0 + winH * 0.77, B.limestone, cTrim);
      // Subtle recessed dark-sage louvered shutters ONLY where requested (framed cleanly, never loud green stickers!)
      if (withShutters) {
        const s0 = outSign < 0 ? -0.11 : 0.01;
        const s1 = outSign < 0 ? -0.02 : 0.11;
        put(-hww - 0.44, -hww - 0.12, s0, s1, z0 + 0.02, z0 + winH - 0.02, B.shutter, shutters);
        put(hww + 0.12, hww + 0.44, s0, s1, z0 + 0.02, z0 + winH - 0.02, B.shutter, shutters);
      }
      // Ornate black wrought-iron London Juliet balcony railing + brass finial rail
      if (juliet && axis === 'v') {
        const by = vFace + outSign * 0.28;
        f.box(B.iron, u - hww - 0.18, by - 0.025, z0 + 0.76, u + hww + 0.18, by + 0.025, z0 + 0.81, cIron);
        f.box(B.iron, u - hww - 0.18, by - 0.025, z0 + 0.04, u + hww + 0.18, by + 0.025, z0 + 0.09, cIron);
        for (const side of [-1, 1]) {
          f.box(B.iron, u + side * (hww + 0.16) - 0.02, Math.min(vFace, by), z0 + 0.76, u + side * (hww + 0.16) + 0.02, Math.max(vFace, by), z0 + 0.81, cIron);
          f.box(B.iron, u + side * (hww + 0.16) - 0.02, Math.min(vFace, by), z0 + 0.04, u + side * (hww + 0.16) + 0.02, Math.max(vFace, by), z0 + 0.09, cIron);
        }
        for (let b = -3; b <= 3; b++) {
          f.box(B.iron, u + b * 0.20 - 0.016, by - 0.018, z0 + 0.05, u + b * 0.20 + 0.016, by + 0.018, z0 + 0.78, cIron);
        }
      }
    };

    // Classical Georgian Entrance Portico on front (-V) left/center bay + projecting Ground/First-Floor Bow Bay Window!
    const floors = isTall ? [1.08, 4.02, 6.82] : [1.08, 4.02];
    const nCols = w > 10 ? 4 : 3;
    const bayCols = [];
    for (let ci = 0; ci < nCols; ci++) {
      bayCols.push(-hw + 1.65 + (ci / Math.max(1, nCols - 1)) * (w - 3.3));
    }
    const doorIdx = nCols === 4 ? 1 : 1;
    const bowIdx = nCols === 4 ? 3 : 0;

    for (const vs of [-1, 1]) {
      const wy = vs * hd;
      // Front classical portico doorway & projecting 2-storey London bay window on -V!
      if (vs < 0 && !cafeAwning) {
        const du = bayCols[doorIdx];
        // Stone entry steps + paired fluted columns + moulded portico cornice hood!
        f.box(B.limestone, du - 0.98, wy - 1.05, 0.0, du + 0.98, wy + 0.05, 0.50, cAshlar);
        f.box(B.limestone, du - 0.90, wy - 1.32, 0.0, du + 0.90, wy - 0.95, 0.26, cTrim);
        for (const s of [-0.74, 0.74]) {
          const cp = f.pt(du + s, wy - 0.82, 0.50);
          addCyl(B.limestone, cp[0], cp[1], cp[2], cp[2] + 2.62, 0.13, 0.11, 10, cTrim);
        }
        f.box(B.limestone, du - 1.02, wy - 1.08, 3.08, du + 1.02, wy + 0.04, 3.36, cTrim);
        // Dark racing-green panelled Georgian entry door + warm glowing semicircular fanlight transom + brass lanterns!
        f.box(B.shutter, du - 0.54, wy - 0.08, 0.50, du + 0.54, wy + 0.02, 2.52, cDoor);
        f.box(B.brass, du + 0.28, wy - 0.12, 1.45, du + 0.36, wy - 0.06, 1.62, cBrass);
        f.box(B.winGlow, du - 0.52, wy - 0.07, 2.56, du + 0.52, wy + 0.02, 2.98, cWinBase);
        for (const s of [-0.66, 0.66]) {
          const lp = f.pt(du + s, wy - 0.24, 2.25);
          addSphere(B.lampGlow, lp[0], lp[1], lp[2], 0.085, 0.085, 0.11, 6, 4, cFlame);
          f.box(B.iron, du + s - 0.04, wy - 0.26, 2.34, du + s + 0.04, wy - 0.18, 2.44, cIron);
        }
        // Projecting Georgian architectural bay window on bowIdx column (ground + first floor!)
        const bu = bayCols[bowIdx];
        const bTop = isTall ? 6.32 : 3.46;
        f.box(B.limestone, bu - 1.02, wy - 0.68, 0.45, bu + 1.02, wy + 0.04, 3.45, cAshlar, 1.8);
        if (isTall) f.box(B.stucco, bu - 0.96, wy - 0.62, 3.45, bu + 0.96, wy + 0.04, bTop, cUpperWall, 2.0);
        f.box(B.limestone, bu - 1.12, wy - 0.78, bTop - 0.04, bu + 1.12, wy + 0.06, bTop + 0.16, cTrim);
        // Lead hipped cap atop bay projection
        f.box(B.roofSlate, bu - 1.05, wy - 0.72, bTop + 0.16, bu + 1.05, wy + 0.04, bTop + 0.36, cRoofSlDk);
        addGeorgianSash(bu, wy - 0.68, 1.08, 1.24, 1.84, -1, { juliet: false });
        if (isTall) addGeorgianSash(bu, wy - 0.62, 4.02, 1.18, 1.72, -1, { juliet: true });
      }
      for (let fl = 0; fl < floors.length; fl++) {
        const z0 = floors[fl];
        const wh = fl === 0 ? 1.84 : (fl === 1 ? 1.74 : 1.50);
        for (let ci = 0; ci < nCols; ci++) {
          if (vs < 0 && !cafeAwning && fl === 0 && ci === doorIdx) continue;
          if (vs < 0 && !cafeAwning && ci === bowIdx && (fl === 0 || (fl === 1 && isTall))) continue;
          addGeorgianSash(bayCols[ci], wy, z0, 1.06, wh, vs, {
            juliet: fl === 1,
            withShutters: fl >= 1 && (ci === 0 || ci === nCols - 1),
          });
        }
      }
    }
    // Side elevation Georgian sash windows (+U and -U faces)
    for (const us of [-1, 1]) {
      const wx = us * hw;
      for (let fl = 0; fl < floors.length; fl++) {
        const z0 = floors[fl];
        const wh = fl === 0 ? 1.72 : (fl === 1 ? 1.64 : 1.42);
        for (const v of [-hd * 0.44, hd * 0.44]) {
          addGeorgianSash(v, wx, z0, 0.96, wh, us, { axis: 'u', withShutters: false });
        }
      }
    }
    if (cafeAwning) {
      const p0 = f.pt(-hw + 0.6, -hd - 0.05, 3.12);
      const p1 = f.pt(hw - 0.6, -hd - 0.05, 3.12);
      const p2 = f.pt(hw - 0.6, -hd - 1.95, 2.42);
      const p3 = f.pt(-hw + 0.6, -hd - 1.95, 2.42);
      pushQuad(B.fabric, p0, p1, p2, p3, [Math.sin(yaw) * 0.35, -Math.cos(yaw) * 0.35, 0.92],
        [0, 0], [4, 0], [4, 1], [0, 1], cCreamFab);
    }
    if (wisteriaFront) {
      const nOut = [Math.sin(yaw), -Math.cos(yaw)];
      const lTop = f.pt(-hw - 0.15, -hd - 0.10, eavesH - 0.05);
      const rTop = f.pt(hw + 0.15, -hd - 0.10, eavesH - 0.05);
      addWisteriaCurtain(lTop[0], lTop[1], rTop[0], rTop[1], lTop[2], 30, 3.05, nOut[0], nOut[1]);
      const lMid = f.pt(-hw - 0.12, -hd - 0.12, 6.28);
      const rMid = f.pt(hw + 0.12, -hd - 0.12, 6.28);
      addWisteriaCurtain(lMid[0], lMid[1], rMid[0], rMid[1], lMid[2], 24, 2.45, nOut[0], nOut[1]);
      const lLow = f.pt(-hw + 0.1, -hd - 0.14, 3.44);
      const rLow = f.pt(hw - 0.1, -hd - 0.14, 3.44);
      addWisteriaCurtain(lLow[0], lLow[1], rLow[0], rLow[1], lLow[2], 20, 2.05, nOut[0], nOut[1]);
    }
    if (wisteriaEast) {
      const nOut = [Math.cos(yaw), Math.sin(yaw)];
      const a = f.pt(hw + 0.10, -hd - 0.05, eavesH - 0.05);
      const b = f.pt(hw + 0.10, hd - 0.6, eavesH - 0.05);
      addWisteriaCurtain(a[0], a[1], b[0], b[1], a[2], 18, 2.85, nOut[0], nOut[1]);
      const a2 = f.pt(hw + 0.12, -hd - 0.05, 5.95);
      const b2 = f.pt(hw + 0.12, hd * 0.6, 5.95);
      addWisteriaCurtain(a2[0], a2[1], b2[0], b2[1], a2[2], 14, 2.35, nOut[0], nOut[1]);
    }
    addRotBox(obsB, cx, cy, zBase + 3.0, w + 0.6, d + 0.6, 6.0, yaw);
    extraObstacles.push({ kind: 'obb', cx, cy, hx: w * 0.5 + 0.45, hy: d * 0.5 + 0.45, yaw, label: 'belle-epoque-villa' });
  };

  // Helper: Vintage European black wrought-iron gas streetlamp
  const addVintageLamp = (x, y, zBase, h = 3.25, withLight = false, role = 'bridge') => {
    addCyl(B.iron, x, y, zBase, zBase + 0.55, 0.16, 0.10, 8, cIron);
    addCyl(B.iron, x, y, zBase + 0.55, zBase + h - 0.55, 0.068, 0.044, 8, cIron);
    addCyl(B.iron, x, y, zBase + h - 0.62, zBase + h - 0.44, 0.12, 0.08, 8, cIron);
    // Hexagonal lantern cage & warm glowing glass core
    addCyl(B.lampGlow, x, y, zBase + h - 0.44, zBase + h - 0.02, 0.12, 0.19, 6, cFlame);
    addCyl(B.iron, x, y, zBase + h - 0.02, zBase + h + 0.24, 0.26, 0.035, 6, cIron);
    addSphere(B.brass, x, y, zBase + h + 0.28, 0.05, 0.05, 0.06, 6, 4, cBrass);
    if (withLight) {
      pointLights.push({
        light: { pos: s2t(x, y, zBase + h - 0.18), color: 0xffbb66, distance: 28, decay: 1.45, intensity: 0 },
        role,
      });
    }
  };

  // Helper: Sculpted Pollarded London Plane Tree using branching limbs + alpha-tested botanical leaf cards!
  const addPollardedPlane = (x, y, zBase, h = 3.8, crownR = 2.05) => {
    const cBarkA = calibratedRgb('#c8c5b0', 1.0, 0.25, 0.62);
    const cBarkB = calibratedRgb('#b8b59c', 1.0, 0.22, 0.54);
    addCyl(B.bark, x, y, zBase - 0.2, zBase + h, 0.24, 0.19, 10, cBarkA, 1.2);
    // Gnarled pollard knuckle head + 6 radiating branching limbs + secondary twigs
    addSphere(B.bark, x, y, zBase + h + 0.06, 0.33, 0.33, 0.24, 8, 6, cBarkB);
    const nLimbs = 6;
    for (let i = 0; i < nLimbs; i++) {
      const a = (i / nLimbs) * Math.PI * 2 + (rnd() - 0.5) * 0.28;
      const bx = x + Math.cos(a) * crownR * 0.62;
      const by = y + Math.sin(a) * crownR * 0.62;
      const bz = zBase + h + 0.65 + rnd() * 0.45;
      addBeam(B.bark, [x, y, zBase + h + 0.05], [bx, by, bz], 0.082, cBarkB, 6);
      for (const sgn of [-1, 1]) {
        const ta = a + sgn * 0.48;
        const tx = bx + Math.cos(ta) * crownR * 0.36;
        const ty = by + Math.sin(ta) * crownR * 0.36;
        const tz = bz + 0.45 + rnd() * 0.36;
        addBeam(B.bark, [bx, by, bz], [tx, ty, tz], 0.036, cBarkB, 5);
        addCrossedCard(B.leafCard, tx, ty, tz - 0.42, 1.28 + rnd() * 0.42, 1.12 + rnd() * 0.36,
          ta + rnd() * 0.8, sgn > 0 ? cLeafLt : cLeafMid, 0.28, false);
      }
      for (let k = 0; k < 4; k++) {
        const ka = a + (k - 1.5) * 0.42 + rnd() * 0.2;
        const dist = 0.28 + rnd() * 0.55;
        const sz = 1.18 + rnd() * 0.55;
        addCrossedCard(B.leafCard,
          bx + Math.cos(ka) * dist, by + Math.sin(ka) * dist, bz - 0.22 + rnd() * 0.68,
          sz, sz * 0.92, ka + rnd(),
          k % 3 === 0 ? cLeafLt : k % 2 === 0 ? cLeafMid : cLeafDk, 0.30, false);
      }
    }
    // Airy crown apex sprays (no solid green balloon!)
    for (let c = 0; c < 4; c++) {
      const ca = c * 1.57 + rnd() * 0.4;
      addCrossedCard(B.leafCard, x + Math.cos(ca) * 0.42, y + Math.sin(ca) * 0.42, zBase + h + 1.15 + rnd() * 0.35,
        crownR * 0.78, crownR * 0.66, ca, c % 2 === 0 ? cLeafLt : cLeafMid, 0.24, false);
    }
  };

  // =========================================================================
  // A. ★ PONTE DEI FIORI — Rainy Rainbow-Flower Bridge & Horse-Drawn Carriage!
  //    Spans N–S across Fiume Aare West at [-139.0, -75.8] (y: -89.8..-61.8)
  // =========================================================================
  {
    const bf = new Frame2D(-139.0, -75.8, -0.45, Math.PI * 0.5);
    const hs = 14.0;
    const hw = 2.45;
    // Dressed stone piers plunging well below riverbed w/ triangular upstream/downstream cutwaters
    for (const pu of [-hs + 0.7, -4.7, 4.7, hs - 0.7]) {
      bf.box(B.dryStone, pu - 0.95, -hw - 0.35, -2.8, pu + 0.95, hw + 0.35, 1.52, cDry, 1.6, 0.72);
      bf.cyl(B.limestone, pu, -hw - 0.45, -2.6, 1.48, 0.72, 0.64, 6, cLimeWarm);
      bf.cyl(B.limestone, pu, hw + 0.45, -2.6, 1.48, 0.72, 0.64, 6, cLimeWarm);
      // Coping cornice cap on piers
      bf.box(B.limestone, pu - 1.12, -hw - 0.62, 1.46, pu + 1.12, hw + 0.62, 1.68, cLime);
    }
    // 3 graceful stone segmental arches spanning the milky-turquoise Aare + alternating stone voussoir ribs!
    const archDefs = [
      [-hs + 1.2, -5.2, -0.05, 1.28, 1.58, cLimeWarm],
      [-4.1, 4.1, 0.08, 1.44, 1.68, cLime],
      [5.2, hs - 1.2, -0.05, 1.28, 1.58, cLimeWarm],
    ];
    for (const [au0, au1, zSpring, zCrown, zTopA, aCol] of archDefs) {
      bf.arch(B.limestone, au0, au1, -hw - 0.14, hw + 0.14, zSpring, zCrown, zTopA, 12, aCol, 1.8);
      const vCount = 9;
      for (let vi = 0; vi < vCount; vi++) {
        const t = (vi + 0.5) / vCount;
        const au = au0 + (au1 - au0) * t;
        const az = zSpring + Math.sin(t * Math.PI) * (zCrown - zSpring);
        const isKey = vi === Math.floor(vCount / 2);
        const vCol = isKey ? cWW : (vi % 2 === 0 ? cLime : cLimeWarm);
        const vThick = isKey ? 0.24 : 0.17;
        for (const sv of [-1, 1]) {
          bf.box(B.limestone, au - vThick * 0.6, sv * (hw + 0.14) - 0.05, az - 0.04,
            au + vThick * 0.6, sv * (hw + 0.14) + 0.05, az + (isKey ? 0.28 : 0.21), vCol, 1.2);
        }
      }
    }

    // Smoothly crowned wet cobblestone deck + overhanging 4 cm limestone coping ledges + continuous sloped walk quads!
    const segs = 20;
    const deckZ = (u) => 1.54 + Math.cos((u / hs) * Math.PI * 0.5) * 0.32;
    for (let i = 0; i < segs; i++) {
      const u0 = -hs + (i / segs) * hs * 2;
      const u1 = -hs + ((i + 1) / segs) * hs * 2;
      const z0 = deckZ(u0), z1 = deckZ(u1);
      const zm = (z0 + z1) * 0.5;
      bf.box(B.cobble, u0, -hw, zm - 0.24, u1 + 0.04, hw, zm - 0.005, cCobble, 2.2);
      // Continuous sloped top cobble skin eliminates micro-step seams on arch crown
      pushQuad(B.cobble,
        bf.pt(u0, -hw, z0), bf.pt(u1, -hw, z1), bf.pt(u1, hw, z1), bf.pt(u0, hw, z0),
        [0, 0, 1], [u0 * 0.45, 0], [u1 * 0.45, 0], [u1 * 0.45, hw * 0.9], [u0 * 0.45, hw * 0.9], cCobble);
      bf.box(B.limestone, u0, -hw - 0.26, zm - 0.32, u1 + 0.04, -hw + 0.16, zm + 0.24, cLime, 1.6);
      bf.box(B.limestone, u0, hw - 0.16, zm - 0.32, u1 + 0.04, hw + 0.26, zm + 0.24, cLime, 1.6);
      // Chamfered overhanging 4 cm drip-edge coping caps
      bf.box(B.limestone, u0, -hw - 0.30, zm + 0.24, u1 + 0.04, -hw + 0.20, zm + 0.31, cWW, 1.4);
      bf.box(B.limestone, u0, hw - 0.20, zm + 0.24, u1 + 0.04, hw + 0.30, zm + 0.31, cWW, 1.4);
      pushWalkQuad(walkB,
        bf.pt(u0, -hw + 0.18, z0), bf.pt(u1, -hw + 0.18, z1),
        bf.pt(u1, hw - 0.18, z1), bf.pt(u0, hw - 0.18, z0));
    }
    // Continuous sloped wet cobble bridge-end ramps meeting North (z=0.36) & South (z=0.42) quays flush!
    // (North u=+14..+17.5 stops at y=-58.3, leaving clear turning room south of Wisteria Villa at y=-57.8!)
    for (const [endSign, rampLen, targetWorldZ] of [[-1, 4.2, 0.42], [1, 3.5, 0.36]]) {
      const zStart = deckZ(endSign * hs);
      const zEnd = targetWorldZ - bf.oz; // bf.oz = -0.45 -> local 0.87 (S) or 0.81 (N)
      const rSegs = 6;
      for (let s = 0; s < rSegs; s++) {
        const f0 = s / rSegs, f1 = (s + 1) / rSegs;
        const u0 = endSign * (hs + f0 * rampLen);
        const u1 = endSign * (hs + f1 * rampLen);
        const z0 = zStart + (zEnd - zStart) * f0;
        const z1 = zStart + (zEnd - zStart) * f1;
        const uMin = Math.min(u0, u1), uMax = Math.max(u0, u1);
        const zLo = Math.min(z0, z1);
        bf.box(B.dryStone, uMin, -hw - 0.12, -0.4, uMax + 0.03, hw + 0.12, zLo - 0.01, cDry, 1.8, 0.78);
        const pA = bf.pt(u0, -hw - 0.08, z0), pB = bf.pt(u1, -hw - 0.08, z1);
        const pC = bf.pt(u1, hw + 0.08, z1), pD = bf.pt(u0, hw + 0.08, z0);
        if (endSign > 0) {
          pushQuad(B.cobble, pA, pB, pC, pD, [0, 0, 1], [f0 * 2, 0], [f1 * 2, 0], [f1 * 2, 2.2], [f0 * 2, 2.2], cCobble);
          pushWalkQuad(walkB, pA, pB, pC, pD);
        } else {
          pushQuad(B.cobble, pB, pA, pD, pC, [0, 0, 1], [f1 * 2, 0], [f0 * 2, 0], [f0 * 2, 2.2], [f1 * 2, 2.2], cCobble);
          pushWalkQuad(walkB, pB, pA, pD, pC);
        }
      }
    }
    // Wrought-iron balustrades & OVERFLOWING END-TO-END RAINBOW FLOWER CASCADES (lush dielectric Y in [0.18, 0.72]!)
    const rainbowPal = [
      calibratedRgb('#ef5866', 1.0, 0.20, 0.68), calibratedRgb('#f272a0', 1.0, 0.24, 0.70), calibratedRgb('#f49ab8', 1.0, 0.36, 0.72), calibratedRgb('#f0ebe4', 1.0, 0.55, 0.74),
      calibratedRgb('#a678e8', 1.0, 0.22, 0.68), calibratedRgb('#c29ef0', 1.0, 0.34, 0.72), calibratedRgb('#f2c04c', 1.0, 0.42, 0.72), calibratedRgb('#f08a42', 1.0, 0.28, 0.70),
      calibratedRgb('#ee689c', 1.0, 0.24, 0.70), calibratedRgb('#ede8e0', 1.0, 0.52, 0.74),
    ];
    for (const side of [-1, 1]) {
      const rv = side * (hw + 0.06);
      for (let i = 0; i < segs; i++) {
        const u0 = -hs + (i / segs) * hs * 2;
        const u1 = -hs + ((i + 1) / segs) * hs * 2;
        const zt = deckZ((u0 + u1) * 0.5);
        bf.box(B.iron, u0, rv - 0.045, zt + 0.96, u1 + 0.03, rv + 0.045, zt + 1.03, cIron);
        bf.box(B.iron, u0, rv - 0.035, zt + 0.36, u1 + 0.03, rv + 0.035, zt + 0.41, cIron);
        bf.box(B.iron, u0 + 0.4, rv - 0.03, zt + 0.25, u0 + 0.46, rv + 0.03, zt + 0.98, cIron);
        bf.box(B.iron, u0 + 1.25, rv - 0.03, zt + 0.25, u0 + 1.31, rv + 0.03, zt + 0.98, cIron);
        // Warm timber flower troughs stuffed to bursting with trailing rainbow blooms!
        bf.box(B.timber, u0 + 0.04, rv + side * 0.22 - 0.18, zt + 0.56, u1 - 0.04, rv + side * 0.22 + 0.18, zt + 0.94, cTimberDk);
      }
      // Dense continuous multi-tier floral cascade along the entire 28 m length (top crown + draping apron!)
      for (let u = -hs + 0.30; u <= hs - 0.30; u += 0.50) {
        const zt = deckZ(u);
        // Pick a rich localized sub-palette of 3 colors sweeping harmoniously like planted flower boxes!
        const sec = Math.floor((u + hs) / 2.2) % rainbowPal.length;
        const subPal = [
          rainbowPal[sec],
          rainbowPal[(sec + 1) % rainbowPal.length],
          rainbowPal[(sec + 3) % rainbowPal.length],
          calibratedRgb('#f0eae2', 1.0, 0.55, 0.74),
        ];
        const topP = bf.pt(u, rv + side * 0.18, zt + 1.08);
        addFloralCluster(topP[0], topP[1], topP[2], 0.42, 0.38, 0.28, subPal, 6, true);
        // Cascading outer side waterfall of blooms draping slightly below curb edge!
        const drapeP = bf.pt(u + (rnd() - 0.5) * 0.18, rv + side * 0.44, zt + 0.74 - rnd() * 0.32);
        addFloralCluster(drapeP[0], drapeP[1], drapeP[2], 0.34, 0.30, 0.38, subPal, 5, true);
      }
      // Tall vintage black iron streetlamps mounted on the central piers!
      for (const lu of [-4.7, 4.7]) {
        const lp = bf.pt(lu, rv + side * 0.18, deckZ(lu) + 0.18);
        addVintageLamp(lp[0], lp[1], lp[2], 3.35, side < 0, 'wisteria');
      }
    }

    // ---- Vintage Black-and-Cream 4-Wheeled Horse-Drawn Carriage + Chestnut Bay Horse ----
    // Parked neatly along the east curb (x = -137.70, east wheel 15 cm off east curb -136.71),
    // leaving a generous 2.75 m clear west Activa/walk lane (including bridge centerline x = -139.0)!
    const czBase = deckZ(0.2);
    const cf = new Frame2D(-137.70, -75.6, -0.45 + czBase, Math.PI * 0.5);
    // Solid obstacle collider for carriage + bay horse (keeps walk/Activa/camera from clipping!)
    addRotBox(obsB, -137.70, -74.65, -0.45 + czBase + 1.2, 5.75, 1.68, 2.4, Math.PI * 0.5);
    extraObstacles.push({ kind: 'obb', cx: -137.70, cy: -74.65, hx: 0.82, hy: 2.86, yaw: 0, label: 'carriage' });
    const addSpokedWheel = (u, v, rad) => {
      const rimSegs = 12;
      for (let s = 0; s < rimSegs; s++) {
        const a0 = (s / rimSegs) * Math.PI * 2;
        const a1 = ((s + 1) / rimSegs) * Math.PI * 2;
        const p0 = cf.pt(u + Math.cos(a0) * rad, v, rad + Math.sin(a0) * rad);
        const p1 = cf.pt(u + Math.cos(a1) * rad, v, rad + Math.sin(a1) * rad);
        addBeam(B.carriageBlk, p0, p1, 0.032, cBlkGloss, 5);
        if (s % 2 === 0) {
          addBeam(B.brass, cf.pt(u, v, rad), p0, 0.015, cBrass, 4);
        }
      }
      const hub = cf.pt(u, v, rad);
      addSphere(B.brass, hub[0], hub[1], hub[2], 0.06, 0.08, 0.06, 6, 4, cBrass);
    };
    // Wheels (front u=+0.45, rear u=-1.35, track v=±0.86)
    addSpokedWheel(-1.35, -0.86, 0.56); addSpokedWheel(-1.35, 0.86, 0.56);
    addSpokedWheel(0.42, -0.82, 0.42);  addSpokedWheel(0.42, 0.82, 0.42);
    // Axles & leaf-spring undercarriage
    addBeam(B.iron, cf.pt(-1.35, -0.86, 0.56), cf.pt(-1.35, 0.86, 0.56), 0.035, cIron, 5);
    addBeam(B.iron, cf.pt(0.42, -0.82, 0.42), cf.pt(0.42, 0.82, 0.42), 0.032, cIron, 5);
    addBeam(B.iron, cf.pt(-1.35, -0.5, 0.62), cf.pt(0.42, -0.5, 0.50), 0.032, cIron, 5);
    addBeam(B.iron, cf.pt(-1.35, 0.5, 0.62), cf.pt(0.42, 0.5, 0.50), 0.032, cIron, 5);
    // Glossy black lower carriage body + warm cream painted panel stripe!
    cf.box(B.carriageBlk, -1.78, -0.74, 0.66, 0.12, 0.74, 1.32, cBlkGloss);
    cf.box(B.fabric, -1.74, -0.76, 1.10, 0.06, 0.76, 1.28, cCreamFab);
    cf.box(B.carriageBlk, 0.10, -0.68, 0.62, 0.76, 0.68, 0.84, cBlkGloss);
    // Raised coachman's box seat + cream leather seat cushions
    cf.box(B.carriageBlk, 0.22, -0.66, 0.84, 0.78, 0.66, 1.38, cBlkGloss);
    cf.box(B.fabric, 0.24, -0.62, 1.36, 0.72, 0.62, 1.50, cCreamFab);
    cf.box(B.fabric, -1.66, -0.64, 1.26, -0.86, 0.64, 1.44, cCreamFab);
    // Folded-up graceful arched black-and-cream Victorian calèche canopy hood over passenger seat!
    cf.box(B.carriageBlk, -1.86, -0.76, 1.30, -1.56, 0.76, 2.28, cBlkGloss);
    cf.box(B.carriageBlk, -1.86, -0.76, 2.20, -0.72, 0.76, 2.34, cBlkGloss);
    addBeam(B.brass, cf.pt(-0.76, -0.74, 2.24), cf.pt(-0.48, -0.74, 1.32), 0.022, cBrass, 5);
    addBeam(B.brass, cf.pt(-0.76, 0.74, 2.24), cf.pt(-0.48, 0.74, 1.32), 0.022, cBrass, 5);
    // Twin glowing brass carriage coach-lamps flanking coachman seat!
    for (const sv of [-0.74, 0.74]) {
      const cl = cf.pt(0.58, sv, 1.62);
      addCyl(B.brass, cl[0], cl[1], cl[2] - 0.14, cl[2] + 0.18, 0.04, 0.07, 6, cBrass);
      addSphere(B.lampGlow, cl[0], cl[1], cl[2] + 0.03, 0.075, 0.075, 0.095, 6, 4, cFlame);
    }
    // Pair of wooden harness shafts connecting carriage to bay horse
    for (const sv of [-0.40, 0.40]) {
      addBeam(B.timber, cf.pt(0.74, sv, 0.86), cf.pt(2.85, sv * 0.88, 1.28), 0.028, cTimberDk, 5);
    }
    // Sculpted glossy chestnut-bay European carriage horse (u = 1.6..3.45, calibrated dielectric!)
    const cBay = calibratedRgb('#764324', 1.0, 0.06, 0.24);
    const cBayDk = calibratedRgb('#4a3224', 1.0, 0.04, 0.14);
    const cHoof = calibratedRgb('#3e3834', 1.0, 0.038, 0.12);
    for (const [lu, lv] of [[1.78, -0.20], [1.96, 0.20], [2.94, -0.19], [2.78, 0.19]]) {
      addBeam(B.horse, cf.pt(lu, lv, 0.04), cf.pt(lu + 0.04, lv, 0.56), 0.055, cBay, 6);
      addBeam(B.horse, cf.pt(lu + 0.04, lv, 0.56), cf.pt(lu, lv, 1.12), 0.072, cBay, 6);
      addCyl(B.horse, ...cf.pt(lu, lv, 0).slice(0, 2), cf.oz, cf.oz + 0.09, 0.068, 0.056, 6, cHoof);
    }
    // Barrel torso, hindquarters, chest, neck, sculpted head, ears, dark mane & flowing tail!
    addSphere(B.horse, ...cf.pt(2.38, 0, 1.24), 0.72, 0.34, 0.34, 10, 7, cBay);
    addSphere(B.horse, ...cf.pt(1.82, 0, 1.26), 0.36, 0.32, 0.33, 8, 6, cBay);
    addSphere(B.horse, ...cf.pt(2.86, 0, 1.28), 0.34, 0.30, 0.33, 8, 6, cBay);
    // Leather harness collar & girth strap
    addBeam(B.carriageBlk, cf.pt(2.42, -0.35, 0.98), cf.pt(2.42, -0.35, 1.54), 0.032, cBlkGloss, 5);
    addBeam(B.carriageBlk, cf.pt(2.42, 0.35, 0.98), cf.pt(2.42, 0.35, 1.54), 0.032, cBlkGloss, 5);
    addBeam(B.horse, cf.pt(2.92, 0, 1.38), cf.pt(3.38, 0, 1.88), 0.17, cBay, 8);
    addBeam(B.horse, cf.pt(2.86, 0, 1.52), cf.pt(3.30, 0, 2.00), 0.075, cBayDk, 6); // dark mane
    addBeam(B.horse, cf.pt(3.36, 0, 1.92), cf.pt(3.72, 0, 1.66), 0.115, cBay, 7); // head/muzzle
    addCyl(B.horse, ...cf.pt(3.32, -0.09, 2.00).slice(0, 2), cf.oz + 2.00, cf.oz + 2.18, 0.035, 0.01, 5, cBay);
    addCyl(B.horse, ...cf.pt(3.32, 0.09, 2.00).slice(0, 2), cf.oz + 2.00, cf.oz + 2.18, 0.035, 0.01, 5, cBay);
    addBeam(B.horse, cf.pt(1.48, 0, 1.28), cf.pt(1.24, 0.04, 0.56), 0.068, cBayDk, 6); // flowing tail
  }

  // =========================================================================
  // B. ★ CASCADING PURPLE WISTERIA BELLE ÉPOQUE VILLA & SOUTH CAFÉ QUAY
  // =========================================================================
  {
    // Helper: smooth sloped stone-and-cobble quay approach ramp with flush bottom transition pad (zero new spec['paths'] entries!)
    const addQuayRamp = (x0, y0, z0, x1, y1, z1, width, footDrop = 0.046) => {
      const dx = x1 - x0, dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const yaw = Math.atan2(dy, dx);
      const rf = new Frame2D(x0, y0, 0, yaw);
      const hwR = width * 0.5;
      const rSegs = 8;
      for (let s = 0; s < rSegs; s++) {
        const f0 = s / rSegs, f1 = (s + 1) / rSegs;
        const u0 = f0 * len, u1 = f1 * len;
        const za = z0 + (z1 - z0) * f0, zb = z0 + (z1 - z0) * f1;
        const zLo = Math.min(za, zb);
        rf.box(B.dryStone, u0, -hwR - 0.18, Math.min(zLo - 1.2, -2.4), u1 + 0.04, hwR + 0.18, zLo - 0.01, cDry, 1.8, 0.78);
        rf.box(B.limestone, u0, -hwR - 0.22, zLo - 0.04, u1 + 0.04, -hwR + 0.04, Math.max(za, zb) + 0.07, cLime, 1.4);
        rf.box(B.limestone, u0, hwR - 0.04, zLo - 0.04, u1 + 0.04, hwR + 0.22, Math.max(za, zb) + 0.07, cLime, 1.4);
        const pA = rf.pt(u0, -hwR, za), pB = rf.pt(u1, -hwR, zb);
        const pC = rf.pt(u1, hwR, zb), pD = rf.pt(u0, hwR, za);
        pushQuad(B.cobble, pA, pB, pC, pD, [0, 0, 1], [f0 * 4, 0], [f1 * 4, 0], [f1 * 4, 1.8], [f0 * 4, 1.8], cCobble);
        pushWalkQuad(walkB, pA, pB, pC, pD);
      }
      // Flush feathered foot apron joining ramp toe smoothly into gmConn & adjacent lawn (eliminates 4.6 cm vertical lip!)
      const zToe = z1 - Math.max(0, footDrop);
      const tA = rf.pt(len, -hwR - 0.15, z1), tB = rf.pt(len + 1.35, -hwR - 0.15, zToe);
      const tC = rf.pt(len + 1.35, hwR + 0.15, zToe), tD = rf.pt(len, hwR + 0.15, z1);
      pushQuad(B.cobble, tA, tB, tC, tD, [0, 0, 1], [0, 0], [0.7, 0], [0.7, 1.8], [0, 1.8], cCobble);
      pushWalkQuad(walkB, tA, tB, tC, tD);
      return { pLeft: rf.pt(0, hwR, z0), pRight: rf.pt(0, -hwR, z0) };
    };

    // North riverside dressed stone quay supporting the iconic Wisteria Villa (with clear 3.6 m west Golden Mile bypass!)
    addBox(B.dryStone, -147.2, -62.4, -2.8, -130.4, -46.8, 0.28, cDry, 1.6, 0.72);
    addBox(B.cobble, -147.0, -62.2, 0.26, -130.6, -47.0, 0.36, cCobble, 2.0);
    addBox(B.limestone, -147.4, -62.6, 0.20, -130.2, -62.0, 0.42, cLime);
    addBox(B.limestone, -130.8, -62.6, 0.20, -130.2, -46.6, 0.42, cLime);
    addBox(B.limestone, -147.4, -62.6, 0.20, -146.9, -46.6, 0.42, cLime);
    // Full walkable north quay: south front plaza + clear west corridor around Wisteria Villa + north arrival strip
    pushWalkQuad(walkB, [-146.9, -62.0, 0.36], [-130.8, -62.0, 0.36], [-130.8, -57.6, 0.36], [-146.9, -57.6, 0.36]);
    pushWalkQuad(walkB, [-146.9, -57.8, 0.36], [-143.1, -57.8, 0.36], [-143.1, -46.8, 0.36], [-146.9, -46.8, 0.36]);
    pushWalkQuad(walkB, [-146.9, -48.9, 0.36], [-130.8, -48.9, 0.36], [-130.8, -46.8, 0.36], [-146.9, -46.8, 0.36]);
    // Riverside safety guards along North Quay rim outside bridge mouth (prevents rolling off into Fiume Aare!)
    for (const [gx0, gx1] of [[-147.2, -141.65], [-136.35, -130.4]]) {
      const gcx = (gx0 + gx1) * 0.5, gw = gx1 - gx0;
      addRotBox(obsB, gcx, -62.35, 1.05, gw, 0.50, 1.4, 0);
      extraObstacles.push({ kind: 'obb', cx: gcx, cy: -62.35, hx: gw * 0.5, hy: 0.26, yaw: 0, label: 'north-quay-rim' });
    }
    addRotBox(obsB, -147.25, -54.5, 1.05, 0.48, 15.8, 1.4, 0);
    extraObstacles.push({ kind: 'obb', cx: -147.25, cy: -54.5, hx: 0.25, hy: 7.9, yaw: 0, label: 'north-quay-west-rim' });
    // Flush full-width North Quay horizontal landing apron (z=0.36) + diagonal approach ramp (zero triangular trench or lip!)
    const northFootZ = sampler.landHeight(-139.0, -38.8) + 0.046;
    const nRamp = addQuayRamp(-143.40, -44.60, 0.36, -139.0, -38.8, northFootZ, 4.0);
    // Solid rectangular plinth under apron + exact trapezoidal cobble deck bridging y=-46.85 to perpendicular ramp start line
    addBox(B.dryStone, -147.2, -47.0, -2.4, nRamp.pRight[0] + 0.2, nRamp.pLeft[1] + 0.15, 0.28, cDry, 1.6, 0.72);
    const nApA = [-146.9, -46.85, 0.36], nApB = [nRamp.pRight[0], -46.85, 0.36];
    const nApC = [nRamp.pRight[0], nRamp.pRight[1], 0.36], nApD = [nRamp.pLeft[0], nRamp.pLeft[1], 0.36], nApE = [-146.9, nRamp.pLeft[1], 0.36];
    pushQuad(B.cobble, nApA, nApB, nApC, nApD, [0, 0, 1], [0, 0], [2.2, 0], [2.2, 1.6], [0.8, 1.6], cCobble);
    pushQuad(B.cobble, nApA, nApD, nApE, [-146.9, -45.2, 0.36], [0, 0, 1], [0, 0], [0.8, 1.6], [0, 1.6], [0, 0.8], cCobble);
    pushWalkQuad(walkB, nApA, nApB, nApC, nApD);
    pushWalkQuad(walkB, nApA, nApD, nApE, [-146.9, -45.2, 0.36]);
    addBox(B.limestone, -147.35, -46.85, 0.20, -146.9, nRamp.pLeft[1] + 0.2, 0.43, cLime);
    addBox(B.limestone, -147.35, nRamp.pLeft[1] - 0.04, 0.20, nRamp.pLeft[0] + 0.08, nRamp.pLeft[1] + 0.26, 0.43, cLime);
    addBox(B.limestone, nRamp.pRight[0] - 0.04, -46.85, 0.20, nRamp.pRight[0] + 0.26, nRamp.pRight[1] + 0.08, 0.43, cLime);
    // 3-storey London Georgian Heritage Villa draped in cascading lilac-purple Wisteria!
    addBelleEpoqueVilla(-137.4, -53.2, 0.36, 11.4, 8.6, 9.15, 12.65, -0.06, {
      wisteriaFront: true, wisteriaEast: true, shutters: cSage, wallTone: 'chelsea_cream',
    });
    // Low wrought-iron railing & flower planters along north riverside quay corner
    addFloralCluster(-132.2, -61.4, 0.68, 0.65, 0.55, 0.42, [cWistB, cWistC, calibratedRgb('#e26ea0'), calibratedRgb('#ebe5df')], 10, true);
    addVintageLamp(-131.6, -61.5, 0.36, 3.25, true, 'wisteria');

    // South bank glistening wet cobblestone riverside café quay + 3 cream patio café umbrellas!
    addBox(B.dryStone, -146.5, -104.5, -2.8, -126.2, -88.6, 0.32, cDry, 1.6, 0.72);
    addBox(B.cobble, -146.3, -104.3, 0.30, -126.4, -88.8, 0.42, cCobble, 2.0);
    addBox(B.limestone, -146.7, -89.1, 0.26, -126.0, -88.4, 0.48, cLime);
    addBox(B.limestone, -126.6, -104.7, 0.26, -126.0, -100.55, 0.48, cLime);
    addBox(B.limestone, -126.6, -93.2, 0.26, -126.0, -88.4, 0.48, cLime);
    pushWalkQuad(walkB, [-146.0, -104.0, 0.42], [-126.0, -104.0, 0.42], [-126.0, -89.0, 0.42], [-146.0, -89.0, 0.42]);
    // Riverside safety guards along South Quay north rim outside Ponte dei Fiori mouth
    for (const [gx0, gx1] of [[-146.5, -141.65], [-136.35, -126.2]]) {
      const gcx = (gx0 + gx1) * 0.5, gw = gx1 - gx0;
      addRotBox(obsB, gcx, -88.55, 1.12, gw, 0.50, 1.4, 0);
      extraObstacles.push({ kind: 'obb', cx: gcx, cy: -88.55, hx: gw * 0.5, hy: 0.26, yaw: 0, label: 'south-quay-rim' });
    }
    // Flush full-width South Quay horizontal belvedere landing apron (z=0.42) + diagonal ramp (zero 98 cm cliff drop!)
    const southFootZ = sampler.landHeight(-121.2, -108.4) + 0.046;
    const sRamp = addQuayRamp(-124.15, -99.80, 0.42, -121.2, -108.4, southFootZ, 3.8);
    // Solid dressed-stone landing foundation down below lakebed + exact flush cobble deck bridging x=-126.05 (y in [-100.45,-93.2]) to ramp start
    addBox(B.dryStone, -126.2, sRamp.pRight[1] - 0.15, -2.8, sRamp.pLeft[0] + 0.2, -93.0, 0.34, cDry, 1.6, 0.72);
    const sApA = [-126.05, sRamp.pRight[1], 0.42], sApB = [sRamp.pRight[0], sRamp.pRight[1], 0.42];
    const sApC = [sRamp.pLeft[0], sRamp.pLeft[1], 0.42], sApD = [sRamp.pLeft[0], -93.2, 0.42], sApE = [-126.05, -93.2, 0.42];
    pushQuad(B.cobble, sApA, sApB, sApC, sApE, [0, 0, 1], [0, 0], [0.2, 0], [1.8, 0.4], [0, 2.8], cCobble);
    pushQuad(B.cobble, sApE, sApC, sApD, [-124.1, -93.2, 0.42], [0, 0, 1], [0, 2.8], [1.8, 0.4], [1.8, 2.8], [0.9, 2.8], cCobble);
    pushWalkQuad(walkB, sApA, sApB, sApC, sApE);
    pushWalkQuad(walkB, sApE, sApC, sApD, [-124.1, -93.2, 0.42]);
    // Low perimeter limestone coping along north & east outer edges of the belvedere landing
    addBox(B.limestone, -126.05, -93.24, 0.28, sRamp.pLeft[0] + 0.26, -92.94, 0.49, cLime);
    addBox(B.limestone, sRamp.pLeft[0] - 0.04, sRamp.pLeft[1] - 0.06, 0.28, sRamp.pLeft[0] + 0.26, -92.94, 0.49, cLime);
    // Café London Georgian corner townhouse facing north (+Y) overlooking Ponte dei Fiori & turquoise Aare!
    addBelleEpoqueVilla(-133.4, -100.2, 0.42, 10.2, 7.2, 6.85, 9.85, Math.PI + 0.08, {
      wisteriaFront: true, shutters: cSage, cafeAwning: true, wallTone: 'london_brick',
    });
    // 3 cream outdoor patio café umbrellas + bistro tables & chairs + solid colliders
    // (positioned neatly along the riverside edge so the bridge-to-ramp cobblestone corridor stays wide open!)
    let pfCafeIdx = 0;
    for (const [ux, uy] of [[-128.9, -90.6], [-133.2, -90.6], [-143.4, -91.2]]) {
      const ci = pfCafeIdx++;
      addCyl(B.timber, ux, uy, 0.42, 2.75, 0.036, 0.03, 7, cTimberDk);
      addCyl(B.fabric, ux, uy, 2.34, 2.86, 1.52, 0.07, 10, cCreamFab);
      addCyl(obsB, ux, uy, 0.42, 2.2, 0.86, 0.86, 10);
      extraObstacles.push({ kind: 'circle', cx: ux, cy: uy, r: 0.88, label: 'cafe-table' });
      // Warm bistro table underneath
      addCyl(B.iron, ux, uy, 0.42, 1.14, 0.04, 0.04, 6, cIron);
      addCyl(B.limestone, ux, uy, 1.14, 1.19, 0.56, 0.56, 12, cWW);
      addSphere(B.lampGlow, ux, uy, 1.28, 0.06, 0.06, 0.08, 6, 4, cFlame); // tiny warm table candle!
      for (const a of [0.4, 2.4, 4.4]) {
        const cx = ux + Math.cos(a) * 0.78, cy = uy + Math.sin(a) * 0.78;
        addCyl(B.iron, cx, cy, 0.42, 0.86, 0.20, 0.19, 7, cIron);
      }
      // Register riverside-facing chair (a = 4.4 faces north-east over Ponte dei Fiori & Fiume Aare!)
      const sx = ux + Math.cos(4.4) * 0.84, sy = uy + Math.sin(4.4) * 0.84;
      const p = s2t(sx, sy, 0.42);
      const stand = s2t(ux + Math.cos(4.4) * 1.48, uy + Math.sin(4.4) * 1.48, 0.42);
      v3Seats.push({
        id: `seat-ponte-cafe-${ci}`,
        label: 'Ponte dei Fiori Riverside Café Chair',
        position: p,
        pos: p,
        standPos: stand,
        floor: 0,
        seatH: 0.45,
        seatTop: 0.45,
        yaw: 0.25,
        style: 'chair',
        roomId: 'outdoors',
        outdoor: true,
      });
    }
    addVintageLamp(-127.3, -89.5, 0.42, 3.25, true, 'wisteria');
    addPollardedPlane(-145.0, -93.6, 0.42, 3.4, 1.9);
    addPollardedPlane(-131.2, -48.6, 0.36, 3.6, 2.1);
  }

  // =========================================================================
  // C. INTERLAKEN AARE DRY-STONE EMBANKMENTS, EAST TOWNHOUSES & BRIDGE FLOWERS
  // =========================================================================
  {
    const aareRivers = spec.aareRivers || [];
    for (const rv of aareRivers) {
      if (rv.id !== 'aare-west-reach' && rv.id !== 'aare-east-reach') continue;
      const hw = (rv.width || 22) * 0.5 - 0.15;
      const smps = samplePolyline(rv.points, 3.8);
      for (let i = 1; i < smps.length - 2; i++) {
        const a = smps[i], b = smps[i + 1];
        const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
        // Skip right beneath bridge abutments & north/south quay walls we just built
        if (Math.hypot(mx + 161, my + 78) < 2.9) continue;
        if (Math.hypot(mx + 139, my + 75.8) < 6.8) continue;
        if (Math.hypot(mx - 165, my + 48) < 2.9) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.2) continue;
        const yaw = Math.atan2(dy, dx);
        for (const side of [-1, 1]) {
          const ex = mx + a.nx * side * (hw + 0.28);
          const ey = my + a.ny * side * (hw + 0.28);
          // Stop straight river dry-stone walls cleanly at lake shoreline so flared Aare mouths merge organically into Lago Thun & Lago Brienz!
          if (sampler.extendedLakeSD(ex, ey, 4) < 1.8 || sampler.lakeWaterSD(ex, ey) < 1.8) continue;
          const zTop = Math.min(-0.46, Math.max(-0.56, sampler.landHeight(ex, ey) + 0.04));
          addRotBox(B.dryStone, ex, ey, (zTop - 2.35) * 0.5, len + 0.45, 1.35, zTop + 2.35, yaw, cDryDk, 1.8, 0.72);
          addRotBox(B.limestone, ex, ey, zTop + 0.04, len + 0.46, 1.42, 0.09, yaw, cLimeWarm, 1.6);
        }
      }
    }
    // Overflowing wild purple / magenta / blush-pink flowers along East Stone Bridge rail (Photo 10!)
    const eb = spec.heritage?.aareSwiss?.eastStoneBridge;
    if (eb) {
      const hs = (eb.span || 26) * 0.5;
      const hw = (eb.width || 4.2) * 0.5;
      const ef = new Frame2D(eb.pos[0], eb.pos[1], -0.45, (eb.yaw || -1.25) + Math.PI * 0.5);
      const eastPal = [calibratedRgb('#7e44cc'), calibratedRgb('#c83e88'), calibratedRgb('#e47eb2'), calibratedRgb('#ad82e6'), calibratedRgb('#eae2e8')];
      for (const side of [-1, 1]) {
        const rv = side * (hw + 0.12);
        for (let u = -hs + 1.0; u <= hs - 1.0; u += 0.85) {
          const fp = ef.pt(u, rv, 2.74);
          addFloralCluster(fp[0], fp[1], fp[2], 0.36, 0.32, 0.28, eastPal, 4, true);
        }
      }
    }
    // ---- C2. Lush 2-Tier Dressed-Stone East Canal Quays, Carved Sandstone Waterfall Weir & Riparian Gardens (near Surya Mahal!) ----
    const eastCanal = (spec.canals || []).find((c) => c.id === 'east-canal');
    if (eastCanal && eastCanal.points?.length >= 2) {
      const hwC = (eastCanal.width || 5.8) * 0.5;
      const smpsC = samplePolyline(eastCanal.points, 2.2);
      const cQuayStone = calibratedRgb('#8c867c', 1.0, 0.16, 0.30);
      const cQuayWarm = calibratedRgb('#b49c7c', 1.0, 0.22, 0.42);
      const cQuayCap = calibratedRgb('#cfc6b6', 1.0, 0.34, 0.54);
      const cWeirStone = calibratedRgb('#c8a87e', 1.0, 0.24, 0.48);
      const irisPal = [calibratedRgb('#6e58b8', 1.0, 0.12, 0.36), calibratedRgb('#d49e52', 1.0, 0.26, 0.52), calibratedRgb('#dcd8ce', 1.0, 0.45, 0.68)];
      for (let i = 0; i < smpsC.length - 1; i++) {
        const a = smpsC[i], b = smpsC[i + 1];
        const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
        if (my > 14.5 || my < -23.6) continue;
        // Leave clean recessed culvert opening underneath the flat Dutch East Canal Bridge (y = -22.2..-16.6)
        if (my > -22.2 && my < -16.6) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.15) continue;
        const yaw = Math.atan2(dy, dx);
        for (const side of [-1, 1]) {
          const bx = mx + a.nx * side * (hwC + 0.36);
          const by = my + a.ny * side * (hwC + 0.36);
          const zTop = Math.max(-0.56, Math.min(-0.44, sampler.landHeight(bx, by) + 0.04));
          // Continuous dressed granite & warm honey-sandstone canal retaining quay seated deep to -2.65 m
          addRotBox(B.dryStone, bx, by, (zTop - 2.65) * 0.5, len + 0.36, 0.92, zTop + 2.65, yaw, side > 0 ? cQuayWarm : cQuayStone, 1.6, 0.78);
          // Flush honed sandstone/granite quay coping rim
          addRotBox(B.limestone, bx, by, zTop + 0.045, len + 0.38, 1.04, 0.095, yaw, cQuayCap, 1.5);
        }
        // Riparian mossy granite boulders & lush waterside irises/ferns softening both banks!
        if (i % 3 === 1 && Math.abs(my + 3.0) > 1.8) {
          for (const side of [-1, 1]) {
            const rx = mx + a.nx * side * (hwC + 0.98);
            const ry = my + a.ny * side * (hwC + 0.98);
            const rz = sampler.landHeight(rx, ry);
            addAngularGranite(B.granite, rx, ry, rz + 0.06, 0.58 + rnd() * 0.32, 0.48 + rnd() * 0.25, 0.36 + rnd() * 0.18, 9100 + i * 7 + (side > 0 ? 1 : 0), side > 0 ? cDry : cDryDk);
            addFloralCluster(rx + a.nx * side * 0.38, ry + a.ny * side * 0.38, rz + 0.22, 0.46, 0.46, 0.28, irisPal, 4, true);
          }
        }
      }
      // Sculpted 2-Tier Honey-Sandstone Waterfall Weir Sill & Flanking Carved Pilasters at y = -3.0 (seated behind animated water veil!)
      const wy = eastCanal.weirY ?? -3.0;
      const wx = 76.1;
      const upWZ = eastCanal.upperWaterZ ?? -1.08;
      const loWZ = eastCanal.waterZ ?? -1.27;
      addBox(B.limestone, wx - hwC - 0.15, wy - 0.18, -2.55, wx + hwC + 0.15, wy + 0.36, upWZ - 0.02, cWeirStone, 1.6, 0.84);
      addBox(B.limestone, wx - hwC - 0.10, wy - 0.48, -2.55, wx + hwC + 0.10, wy - 0.14, (upWZ + loWZ) * 0.5 - 0.01, cQuayWarm, 1.6, 0.80);
      // Flanking carved sandstone weir piers + warm antique-bronze waterside lanterns (west & east banks at y = -3.0 & y = +6.5)
      for (const side of [-1, 1]) {
        const px = wx + side * (hwC + 0.42);
        const pz = sampler.landHeight(px, wy);
        addBox(B.limestone, px - 0.42, wy - 0.46, -2.4, px + 0.42, wy + 0.46, pz + 0.72, cWeirStone, 1.5, 0.86);
        addBox(B.limestone, px - 0.48, wy - 0.52, pz + 0.72, px + 0.48, wy + 0.52, pz + 0.82, cQuayCap, 1.4);
        addVintageLamp(px, wy, pz + 0.82, 2.15, false, null);
        // Second pair of warm low bronze canal lanterns further north toward East Lily Pond
        const lx2 = 75.5 + side * (hwC + 0.72);
        const ly2 = 7.5;
        const lz2 = sampler.landHeight(lx2, ly2);
        addVintageLamp(lx2, ly2, lz2, 2.35, false, null);
      }
      // Subtle stepped waterside sandstone seating ghat along east bank facing Surya Mahal (y = -11.5..-7.0)
      for (let st = 0; st < 3; st++) {
        const sx0 = 76.5 + hwC - 0.35 + st * 0.34;
        const szTop = loWZ + 0.12 + st * 0.24;
        addBox(B.limestone, sx0, -11.4, -2.2, sx0 + 0.42, -7.2, szTop, cWeirStone, 1.5, 0.88);
      }
    }

    // ---- C3. Natural Meandering Alpine River Boulders Along All 3 Curved Aare Channels ----
    for (const rv of spec.aareRivers || []) {
      const hwR = (rv.width || 22) * 0.5;
      const smpsR = samplePolyline(rv.points || [], 12.5);
      for (let i = 1; i < smpsR.length - 1; i++) {
        const s = smpsR[i];
        // Skip Ponte dei Fiori & East Stone Bridge clearances
        if (Math.hypot(s.x + 139, s.y + 75.8) < 18 || Math.hypot(s.x - 165, s.y + 48) < 18) continue;
        for (const side of [-1, 1]) {
          const rx = s.x + s.nx * side * (hwR + 1.15);
          const ry = s.y + s.ny * side * (hwR + 1.15);
          if (sampler.lakeWaterSD(rx, ry) < 0.8 || sampler.extendedLakeSD(rx, ry, 2) < 0.8) continue;
          const sc = 0.95 + rnd() * 1.15;
          addAngularGranite(B.granite, rx, ry, wz + 0.16, sc * 1.15, sc * 0.92, sc * 0.58, 9600 + i * 11 + (side > 0 ? 1 : 0), i % 2 === 0 ? cDry : cDryDk);
        }
      }
    }

    // East Aare opposite-bank pollarded planes (the 2 cramped pebble-beach townhouses were replaced by the open
    // furnished Pebble-Cove Bungalow & Japanese Autumn Fall Road in villas.js / forest.js!)
    for (const [px, py] of [[178.0, -41.5], [180.5, -27.5]]) {
      if (!sampler.isWater(px, py, 0.8)) {
        addPollardedPlane(px, py, sampler.landHeight(px, py), 3.7, 2.05);
      }
    }
  }

  // =========================================================================
  // D. ★ INTERLAKEN HÖHEMATTE CURVED TIERED TURQUOISE PARK FOUNTAIN (Photo 11!)
  //    Wide-open sunlit lawn centered at [16.0, -148.0] (viewed from [3.5, -155.8])
  // =========================================================================
  {
    const fx = 16.0, fy = -148.0;
    const fz = sampler.landHeight(fx, fy);
    const ff = new Frame2D(fx, fy, fz, 0.56);
    // Broad pale granite circular park apron (walkable!)
    addCyl(B.limestone, fx, fy, fz - 0.18, fz + 0.06, 8.4, 8.4, 32, cLime, 2.2);
    // Walkable ring approximation
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 1) / 16) * Math.PI * 2;
      pushWalkQuad(walkB,
        [fx + Math.cos(a0) * 5.2, fy + Math.sin(a0) * 5.2, fz + 0.06],
        [fx + Math.cos(a0) * 8.4, fy + Math.sin(a0) * 8.4, fz + 0.06],
        [fx + Math.cos(a1) * 8.4, fy + Math.sin(a1) * 8.4, fz + 0.06],
        [fx + Math.cos(a1) * 5.2, fy + Math.sin(a1) * 5.2, fz + 0.06]);
    }
    // Helper: HOLLOW segmented stone fountain basin curb (NEVER a solid box burying water!)
    const addHollowCurbRing = (cx, cy, z0, z1, rIn, rOut, segs, colWall, colCap) => {
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const am = (a0 + a1) * 0.5;
        const rMid = (rIn + rOut) * 0.5;
        const len = 2 * rOut * Math.sin(Math.PI / segs) + 0.06;
        const thick = rOut - rIn;
        const wx = cx + Math.cos(am) * rMid;
        const wy = cy + Math.sin(am) * rMid;
        addRotBox(B.limestone, wx, wy, (z0 + z1) * 0.5, len, thick, z1 - z0, am + Math.PI * 0.5, colWall, 1.4, 0.85);
        addRotBox(B.limestone, wx, wy, z1 + 0.045, len + 0.02, thick + 0.14, 0.09, am + Math.PI * 0.5, colCap, 1.4);
      }
    };
    // Lower grand turquoise reflecting basin (rIn = 4.60, rOut = 5.20) + solid collider!
    addCyl(B.limestone, fx, fy, fz - 0.05, fz + 0.12, 4.65, 4.65, 28, calibratedRgb('#7ac4c0', 1.0, 0.22, 0.56), 1.8);
    addHollowCurbRing(fx, fy, fz + 0.02, fz + 0.56, 4.60, 5.20, 28, cLimeWarm, cWW);
    addCyl(obsB, fx, fy, fz, fz + 1.8, 5.28, 5.28, 22);
    extraObstacles.push({ kind: 'circle', cx: fx, cy: fy, r: 5.55, label: 'hohematte-basin' });
    const lowWatGeo = new THREE.CylinderGeometry(4.62, 4.62, 0.04, 32);
    geometries.push(lowWatGeo);
    const aquaFntMat = new THREE.MeshPhysicalMaterial({
      color: '#4de4da',
      emissive: new THREE.Color('#138c8a'),
      emissiveIntensity: 0.22,
      roughness: 0.04,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.1,
      transparent: true,
      opacity: 0.88,
    });
    materials.push(aquaFntMat);
    const lowWat = new THREE.Mesh(lowWatGeo, aquaFntMat);
    lowWat.name = 'vlc-water-hohematte-fountain';
    lowWat.position.copy(s2t(fx, fy, fz + 0.44));
    group.add(lowWat);

    // Raised upper tiered basin offset slightly back for sculptural Höhematte silhouette!
    const upPt = ff.pt(0.75, 0.25, 0);
    addCyl(B.limestone, upPt[0], upPt[1], fz + 0.08, fz + 0.80, 2.38, 2.38, 24, rgb('#82dad4'), 1.6);
    addHollowCurbRing(upPt[0], upPt[1], fz + 0.10, fz + 1.24, 1.98, 2.44, 22, cLime, cWW);
    const hiWatGeo = new THREE.CylinderGeometry(2.00, 2.00, 0.04, 26);
    geometries.push(hiWatGeo);
    const hiWat = new THREE.Mesh(hiWatGeo, aquaFntMat);
    hiWat.name = 'vlc-water-hohematte-fountain-upper';
    hiWat.position.copy(s2t(upPt[0], upPt[1], fz + 1.14));
    group.add(hiWat);

    // Carved central stone nozzle pedestal + delicate multi-stream translucent foaming water jet (NO opaque ball!)
    addCyl(B.limestone, upPt[0], upPt[1], fz + 0.78, fz + 1.50, 0.44, 0.26, 12, cWW);
    addCyl(B.bronze, upPt[0], upPt[1], fz + 1.50, fz + 1.78, 0.11, 0.05, 10, cBronze);
    const sprayMat = new THREE.MeshPhysicalMaterial({
      color: '#ecffff', emissive: new THREE.Color('#9be8e8'), emissiveIntensity: 0.22,
      transparent: true, opacity: 0.46, roughness: 0.08, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    });
    const veilMat = new THREE.MeshPhysicalMaterial({
      color: '#e2fcfc', emissive: new THREE.Color('#7edede'), emissiveIntensity: 0.16,
      transparent: true, opacity: 0.28, roughness: 0.06, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    });
    materials.push(sprayMat, veilMat);
    if (spec.dream?.enabled && sharedUniforms?.uTime) {
      const ax = s2t(upPt[0], upPt[1], fz + 0.8);
      patchBasinWater(aquaFntMat, sharedUniforms.uTime, { fall: [ax.x, ax.z], lip: 2.50, crown: 1.08, split: ax.y });
      aquaFntMat.emissiveIntensity = 0.05; aquaFntMat.envMapIntensity = 1.3; aquaFntMat.color.set('#ffffff');
      patchFountainStream(sprayMat, sharedUniforms.uTime); sprayMat.opacity = 0.62;
    }
    const mainJetGeo = new THREE.CylinderGeometry(0.028, 0.056, 1.85, 10, 1, true);
    geometries.push(mainJetGeo);
    const mainJet = new THREE.Mesh(mainJetGeo, sprayMat);
    mainJet.position.copy(s2t(upPt[0], upPt[1], fz + 2.55));
    mainJet.name = 'vlc-v3-fountain-jet';
    group.add(mainJet);
    animatedJets.push(mainJet);
    // Feathery arching crown of 7 upper + 6 perimeter translucent water streams MERGED into 1 draw call (-12 draw calls!)
    const tubeParts = [];
    // a stream of water flies in a parabola (Dream); the shared version keeps its original arcs
    const free = Boolean(spec.dream?.enabled), bow = (t) => free ? 4 * t * (1 - t) : Math.sin(t * Math.PI), fine = free ? 2 : 1;
    for (let k = 0; k < 7; k++) {
      const ka = (k / 7) * Math.PI * 2;
      const cPts = [];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const rad = t * (0.95 + (k % 2) * 0.28);
        const h = fz + 1.66 + bow(t) * (1.38 + (k % 2) * 0.24) - t * 0.56;
        cPts.push(s2t(upPt[0] + Math.cos(ka) * rad, upPt[1] + Math.sin(ka) * rad, h));
      }
      tubeParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cPts), 14 * fine, 0.018, 5, false));
    }
    // Delicate shimmering foam ring around jet splash landing
    const ringGeo = new THREE.RingGeometry(0.52, 0.98, 24);
    ringGeo.rotateX(-Math.PI / 2);
    geometries.push(ringGeo);
    const ringM = new THREE.Mesh(ringGeo, veilMat);
    ringM.position.copy(s2t(upPt[0], upPt[1], fz + 1.17));
    group.add(ringM);
    // Soft translucent overflow curtain veil shimmering down front face of upper basin into lower pool
    const veilGeo = new THREE.CylinderGeometry(2.47, 2.55, 0.72, 22, 1, true, 0, Math.PI * 1.1);
    geometries.push(veilGeo);
    const veil = new THREE.Mesh(veilGeo, veilMat);
    veil.position.copy(s2t(upPt[0], upPt[1], fz + 0.80));
    veil.rotation.y = 2.05;
    group.add(veil);
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * Math.PI * 2 + 0.3;
      const arcPts = [];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const r = 4.32 - t * 1.68;
        const z = fz + 0.48 + bow(t) * 1.12 + t * 0.45;
        arcPts.push(s2t(fx + Math.cos(a) * r, fy + Math.sin(a) * r, z));
      }
      tubeParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 12 * fine, 0.020, 5, false));
    }
    const mergedTubes = mergeGeometries(tubeParts, false);
    tubeParts.forEach((g) => g.dispose());
    if (mergedTubes) {
      geometries.push(mergedTubes);
      const sprayMesh = new THREE.Mesh(mergedTubes, sprayMat);
      sprayMesh.name = 'vlc-v3-fountain-arcs';
      group.add(sprayMesh);
    }

    // Low curved stacked-slate dry-stone garden wall with continuous lush wildflowers SEATED strictly ON coping!
    const wildPal = [
      calibratedRgb('#f28b3c', 1.0, 0.26, 0.70), calibratedRgb('#f5ac46', 1.0, 0.36, 0.72), calibratedRgb('#f2cc58', 1.0, 0.46, 0.72), calibratedRgb('#ee6e48', 1.0, 0.22, 0.68),
      calibratedRgb('#e466b4', 1.0, 0.24, 0.68), calibratedRgb('#ad7ee6', 1.0, 0.24, 0.68), calibratedRgb('#f288c4', 1.0, 0.32, 0.72), calibratedRgb('#f06896', 1.0, 0.24, 0.70),
    ];
    for (const arc of [
      { a0: Math.PI * 1.02, a1: Math.PI * 1.56, r: 6.45 },
      { a0: Math.PI * 1.68, a1: Math.PI * 2.08, r: 6.55 },
    ]) {
      const steps = 10;
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const a = arc.a0 + (arc.a1 - arc.a0) * t;
        const wx = fx + Math.cos(a) * arc.r;
        const wy = fy + Math.sin(a) * arc.r;
        const segL = ((arc.a1 - arc.a0) / steps) * arc.r + 0.14;
        addRotBox(B.dryStone, wx, wy, fz + 0.28, segL, 0.58, 0.56, a + Math.PI * 0.5, cDry, 0.9, 0.78);
        addRotBox(B.dryStone, wx, wy, fz + 0.58, segL + 0.02, 0.66, 0.08, a + Math.PI * 0.5, calibratedRgb('#9ba2a8', 1.0, 0.24, 0.48), 0.9);
        addRotBox(obsB, wx, wy, fz + 0.55, segL + 0.08, 0.76, 1.1, a + Math.PI * 0.5);
        extraObstacles.push({ kind: 'obb', cx: wx, cy: wy, hx: segL * 0.54, hy: 0.42, yaw: a + Math.PI * 0.5, label: 'hohematte-wall' });
      }
      // Dense overlapping blooming wildflower border rooted continuously along the curved wall coping!
      const flowerSteps = 18;
      for (let fi = 0; fi < flowerSteps; fi++) {
        const ft = (fi + 0.5) / flowerSteps;
        const fa = arc.a0 + (arc.a1 - arc.a0) * ft;
        const bx = fx + Math.cos(fa) * arc.r;
        const by = fy + Math.sin(fa) * arc.r;
        const pal = fi % 3 === 0 ? wildPal.slice(4) : fi % 3 === 1 ? wildPal.slice(0, 4) : wildPal;
        addFloralCluster(bx, by, fz + 0.66, 0.46, 0.42, 0.18, pal, 7, true);
      }
    }

    // 2 Sculpted Dark-Bronze Classical Park Statues on stepped granite pedestals (refined proportions, Photo 11!)
    const addBronzeStatue = (sx, sy, facingYaw) => {
      const sf = new Frame2D(sx, sy, fz, facingYaw);
      sf.box(B.granite, -0.76, -0.76, 0, 0.76, 0.76, 0.24, rgb('#8b9298'));
      sf.box(B.granite, -0.52, -0.52, 0.24, 0.52, 0.52, 1.18, rgb('#7a8288'));
      sf.box(B.limestone, -0.60, -0.60, 1.16, 0.60, 0.60, 1.30, cLime);
      sf.cyl(B.bronze, 0, 0, 1.30, 1.40, 0.34, 0.28, 12, cBronze);
      sf.cyl(B.bronze, -0.02, 0.02, 1.40, 1.88, 0.24, 0.16, 12, cBronze); // flowing lower drapery
      sf.cyl(B.bronze, 0.0, 0.0, 1.86, 2.28, 0.16, 0.125, 12, cBronze);  // waist
      sf.cyl(B.bronze, 0.01, 0.0, 2.26, 2.66, 0.125, 0.175, 12, cBronze); // slender chest
      addSphere(B.bronze, ...sf.pt(0.01, 0, 2.66), 0.13, 0.21, 0.10, 10, 6, cBronze); // rounded classical shoulders
      sf.cyl(B.bronze, 0.01, 0, 2.70, 2.82, 0.058, 0.052, 8, cBronze);   // sculpted neck
      addSphere(B.bronze, ...sf.pt(0.02, 0, 2.93), 0.095, 0.088, 0.118, 10, 8, cBronze); // proportionate head
      addSphere(B.bronze, ...sf.pt(-0.04, 0, 2.97), 0.068, 0.065, 0.068, 7, 5, cBronze); // classical chignon hair knot
      addBeam(B.bronze, sf.pt(0.01, -0.18, 2.64), sf.pt(0.14, -0.26, 2.86), 0.038, cBronze, 7);
      addBeam(B.bronze, sf.pt(0.14, -0.26, 2.86), sf.pt(0.20, -0.20, 3.08), 0.032, cBronze, 7);
      addCyl(B.bronze, ...sf.pt(0.21, -0.19, 3.06).slice(0, 2), fz + 3.06, fz + 3.24, 0.045, 0.065, 8, cBronze); // classical amphora
      addBeam(B.bronze, sf.pt(0.0, 0.18, 2.64), sf.pt(0.10, 0.22, 2.34), 0.038, cBronze, 7);
      addBeam(B.bronze, sf.pt(0.10, 0.22, 2.34), sf.pt(0.16, 0.10, 2.22), 0.030, cBronze, 7);
    };
    addBronzeStatue(11.6, -141.6, -1.85);
    addBronzeStatue(22.6, -150.2, 2.35);
    for (const [sx, sy] of [[11.6, -141.6], [22.6, -150.2]]) {
      addRotBox(obsB, sx, sy, fz + 1.0, 1.65, 1.65, 2.0, 0);
      extraObstacles.push({ kind: 'circle', cx: sx, cy: sy, r: 0.95, label: 'statue-pedestal' });
    }

    // Subtle upward turquoise pool light for dusk/aurora magic
    pointLights.push({
      light: { pos: s2t(fx, fy, fz + 1.4), color: 0x55f2e6, distance: 18, decay: 1.6, intensity: 0 },
      role: 'pool',
    });

    // Lush deciduous park shade trees framing behind the fountain (keeping camera [3.5,-155.8] clear!)
    for (const [tx, ty, sc] of [[24.8, -140.5, 1.05], [14.5, -138.2, 0.96], [5.8, -142.2, 0.88], [24.2, -156.5, 0.94]]) {
      v3Plants.push({ species: 'tree_shade', x: tx, y: ty, scale: sc });
    }
  }

  // =========================================================================
  // E. ★ SANTORINI SCALA BLU — Blue-Hour Curved Recessed-LED Staircase &
  //    2 Backlit Glowing Cyan-Turquoise Infinity Plunge Pools (Photo 3!)
  //    eye: [135.2, -120.2, 5.85] -> target: [159.0, -138.0, 1.35] (yaw = -0.642)
  // =========================================================================
  {
    const baseZ = -0.58;
    const yaw = Math.atan2(-138.0 - (-120.2), 159.0 - 135.2); // -0.6421 rad
    const sf = new Frame2D(136.5, -121.2, baseZ, yaw);

    // Upper chalk-white sculpted Cycladic arrival terrace & solid foundation plinth
    sf.box(B.whitewash, -3.5, -3.4, -2.0, 1.25, 3.4, 4.68, cWW, 2.2, 0.90);
    pushWalkFrameQuad(walkB, sf, -3.2, -2.8, 1.2, 2.8, 4.68);
    // Low rounded entry parapet cheeks flanking top stair mouth
    sf.box(B.whitewash, -3.2, -3.4, 4.68, 1.15, -2.2, 5.45, cWW);
    sf.box(B.whitewash, -3.2, 2.2, 4.68, 1.15, 3.4, 5.45, cWW);

    // 18 sweeping curved deep charcoal-blue slate treads + SMOOTH CONTINUOUS sculpted Cycladic side parapets!
    const nSteps = 18;
    const uStart = 1.05, uEnd = 12.85;
    const wTop = 4.65, wBot = 1.65;
    const du = (uEnd - uStart) / nSteps;
    const stairCurve = (t) => ({
      u: uStart + t * (uEnd - uStart),
      vc: Math.sin(t * Math.PI * 1.12) * 1.48,
      hw: 2.05 + Math.sin(t * Math.PI) * 0.26,
      wt: wTop + (wBot - wTop) * t,
    });
    for (let i = 0; i < nSteps; i++) {
      const t = i / (nSteps - 1);
      const t0 = i / nSteps, t1 = (i + 1) / nSteps;
      const c0 = stairCurve(t0), c1 = stairCurve(t1);
      const u0 = c0.u, u1 = c1.u + 0.08;
      const um = (c0.u + c1.u) * 0.5;
      const vc = Math.sin(t * Math.PI * 1.12) * 1.48;
      const hw = 2.05 + Math.sin(t * Math.PI) * 0.26;
      const wt = wTop + (wBot - wTop) * t;
      const curveYaw = yaw + Math.atan2(c1.vc - c0.vc, c1.u - c0.u);
      const pMid = sf.pt(um, vc, 0);
      // Solid sculpted chalk-white stair riser & cliff underbody
      addRotBox(B.whitewash, pMid[0], pMid[1], baseZ + (wt - 1.8) * 0.5, du + 0.14, hw * 2 + 0.14, wt + 1.8, curveYaw, cWW, 1.8, 0.88);
      // Crisp deep charcoal-blue matte-honed slate top tread (silky amber grazing light, zero harsh glare!)
      addRotBox(B.slate, pMid[0], pMid[1], baseZ + wt + 0.028, du + 0.10, hw * 2 - 0.04, 0.06, curveYaw, cSlateStep, 1.4);
      pushWalkFrameQuad(walkB, sf, u0, vc - hw + 0.1, u1, vc + hw - 0.1, wt + 0.05);

      // SMOOTH CONTINUOUS ribbon parapet walls sweeping cleanly from step i -> i+1 (zero jagged teeth!)
      for (const s of [-1, 1]) {
        const zA = c0.wt + 0.88, zB = c1.wt + 0.88;
        const in0 = c0.vc + s * c0.hw, out0 = c0.vc + s * (c0.hw + 0.56);
        const in1 = c1.vc + s * c1.hw, out1 = c1.vc + s * (c1.hw + 0.56);
        const pIB0 = sf.pt(c0.u, in0, -1.8),  pIB1 = sf.pt(c1.u, in1, -1.8);
        const pIT0 = sf.pt(c0.u, in0, zA),    pIT1 = sf.pt(c1.u, in1, zB);
        const pOB0 = sf.pt(c0.u, out0, -1.8), pOB1 = sf.pt(c1.u, out1, -1.8);
        const pOT0 = sf.pt(c0.u, out0, zA),   pOT1 = sf.pt(c1.u, out1, zB);
        const cBot = [cWW[0] * 0.90, cWW[1] * 0.90, cWW[2] * 0.90];
        const ni = [s * Math.sin(curveYaw), -s * Math.cos(curveYaw), 0];
        if (s > 0) {
          pushQuad(B.whitewash, pIB0, pIB1, pIT1, pIT0, ni, [0, 0], [1, 0], [1, 1], [0, 1], cBot, cBot, cWW, cWW);
          pushQuad(B.whitewash, pOB1, pOB0, pOT0, pOT1, [-ni[0], -ni[1], 0], [0, 0], [1, 0], [1, 1], [0, 1], cBot, cBot, cWW, cWW);
          pushQuad(B.whitewash, pIT0, pIT1, pOT1, pOT0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cWW);
        } else {
          pushQuad(B.whitewash, pIB1, pIB0, pIT0, pIT1, ni, [0, 0], [1, 0], [1, 1], [0, 1], cBot, cBot, cWW, cWW);
          pushQuad(B.whitewash, pOB0, pOB1, pOT1, pOT0, [-ni[0], -ni[1], 0], [0, 0], [1, 0], [1, 1], [0, 1], cBot, cBot, cWW, cWW);
          pushQuad(B.whitewash, pOT0, pOT1, pIT1, pIT0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cWW);
        }
        // Subtle rounded smooth Cycladic tube coping along top ribbon centerline
        addBeam(B.whitewash, sf.pt(c0.u, (in0 + out0) * 0.5, zA), sf.pt(c1.u, (in1 + out1) * 0.5, zB), 0.29, cWW, 8);

        // ★ 12 Warm-Amber Recessed Wall Step-Lights casting silky golden pools across curved dark treads!
        if ((s < 0 && (i === 2 || i === 5 || i === 8 || i === 11 || i === 14 || i === 16)) ||
            (s > 0 && (i === 3 || i === 6 || i === 9 || i === 12 || i === 15 || i === 17))) {
          const lp = sf.pt(um, vc + s * (hw - 0.02), wt + 0.24);
          addRotBox(B.stepLed, lp[0], lp[1], lp[2], 0.16, 0.06, 0.11, curveYaw, cStepAmber);
          if (i === 2 || i === 5 || i === 8 || i === 11 || i === 14 || i === 16) {
            const wp = sf.pt(um, vc + s * (hw - 0.34), wt + 0.24);
            pointLights.push({
              light: { pos: s2t(wp[0], wp[1], wp[2]), color: 0xff9824, distance: 5.4, decay: 1.9, intensity: 0, priority: 1.6 },
              role: 'stepLed',
            });
          }
        }
      }
    }

    // Backlit glowing cyan-turquoise infinity plunge pool material (strong luminous twilight glow!)
    const cyanPoolMat = new THREE.MeshPhysicalMaterial({
      color: '#2cf6e8',
      emissive: new THREE.Color('#0fe8d8'),
      emissiveIntensity: 0.38,
      roughness: 0.04,
      metalness: 0.04,
      clearcoat: 1.0,
      envMapIntensity: 2.0,
    });
    materials.push(cyanPoolMat);

    const addChromePoolLadder = (u, v, wDeck, faceSign = 1) => {
      for (const dv of [-0.26, 0.26]) {
        const pDeck = sf.pt(u - faceSign * 0.18, v + dv, wDeck);
        const pTopA = sf.pt(u - faceSign * 0.12, v + dv, wDeck + 0.68);
        const pTopB = sf.pt(u + faceSign * 0.22, v + dv, wDeck + 0.68);
        const pWat  = sf.pt(u + faceSign * 0.24, v + dv, wDeck - 0.35);
        addBeam(B.chrome, pDeck, pTopA, 0.024, cChrome, 6);
        addBeam(B.chrome, pTopA, pTopB, 0.024, cChrome, 6);
        addBeam(B.chrome, pTopB, pWat, 0.024, cChrome, 6);
      }
      addBeam(B.chrome, sf.pt(u + faceSign * 0.24, v - 0.26, wDeck + 0.08),
        sf.pt(u + faceSign * 0.24, v + 0.26, wDeck + 0.08), 0.02, cChrome, 5);
    };

    const addClosedParasol = (u, v, wDeck, h = 2.65) => {
      const p = sf.pt(u, v, wDeck);
      addCyl(B.limestone, p[0], p[1], p[2], p[2] + 0.10, 0.30, 0.28, 10, cLime);
      addCyl(B.timber, p[0], p[1], p[2] + 0.08, p[2] + h, 0.032, 0.028, 7, cTimberWeath);
      // Tapered folded canvas umbrella cone matching Photo 3's signature closed taupe parasols!
      addCyl(B.fabric, p[0], p[1], p[2] + 0.62, p[2] + h - 0.06, 0.42, 0.06, 9, cTaupeFab);
      addCyl(B.fabric, p[0], p[1], p[2] + 1.25, p[2] + 1.36, 0.26, 0.26, 9, rgb('#847a6c')); // cinch strap
    };

    const addLounger = (u, v, wDeck) => {
      sf.box(B.whitewash, u - 0.98, v - 0.36, wDeck, u + 0.98, v + 0.36, wDeck + 0.26, cWW);
      sf.box(B.fabric, u - 0.92, v - 0.33, wDeck + 0.26, u + 0.42, v + 0.33, wDeck + 0.34, cCreamFab);
      // Slightly reclined backrest facing the water (+U)
      const bp = sf.pt(u - 0.72, v, wDeck + 0.50);
      addRotBox(B.fabric, bp[0], bp[1], bp[2], 0.66, 0.66, 0.09, yaw, cCreamFab, 1.0, 1.0, 0, -0.58);
    };

    // Lower Terrace #1 (curved landing u = 12.6..20.4, v = -3.8..+7.2, w = 1.65) + Glowing Plunge Pool #1!
    sf.box(B.whitewash, 12.2, -3.6, -2.0, 20.4, 0.4, 1.65, cWW, 2.2, 0.88);
    pushWalkFrameQuad(walkB, sf, 12.4, -3.4, 20.2, 0.3, 1.65);
    // HOLLOW 4-rail whitewashed coping framing Pool #1 (u = 13.8..20.2, v = 0.4..6.6)!
    sf.box(B.whitewash, 13.2, 0.2, -2.0, 20.6, 7.0, 1.22, rgb('#0ec9be')); // submerged cyan tile bottom
    sf.box(B.whitewash, 13.2, 0.0, -2.0, 13.8, 7.0, 1.68, cWW);
    sf.box(B.whitewash, 20.1, 0.0, -2.0, 20.6, 7.0, 1.66, cWW);
    sf.box(B.whitewash, 13.2, 0.0, -2.0, 20.6, 0.55, 1.68, cWW);
    sf.box(B.whitewash, 13.2, 6.55, -2.0, 20.6, 7.0, 1.66, cWW);
    const p1Geo = new THREE.BoxGeometry(6.35, 0.08, 6.02);
    geometries.push(p1Geo);
    const p1Mesh = new THREE.Mesh(p1Geo, cyanPoolMat);
    p1Mesh.name = 'vlc-water-scala-blu-pool-1';
    p1Mesh.position.copy(s2t(...sf.pt(16.95, 3.55, 1.56)));
    p1Mesh.rotation.y = yaw;
    group.add(p1Mesh);
    addChromePoolLadder(13.85, 2.35, 1.68, 1);
    addChromePoolLadder(13.85, 4.45, 1.68, 1);
    addClosedParasol(14.5, -0.35, 1.65, 2.75);
    addLounger(16.6, -1.05, 1.65);
    addLounger(16.6, -2.15, 1.65);
    // Curved low white dividing balcony wall between stair & plunge terrace
    sf.box(B.whitewash, 12.4, 0.2, 1.65, 13.6, 5.2, 2.22, cWW);

    pointLights.push({
      light: { pos: s2t(...sf.pt(16.8, 3.5, 2.35)), color: 0x22f5e6, distance: 20, decay: 1.5, intensity: 0, priority: 1.8 },
      role: 'cyanPool',
    });

    // Lower Terrace #2 stepped further toward Lago Brienz (u = 20.4..27.6, v = -5.8..+1.8, w = 0.92) + Plunge Pool #2!
    sf.box(B.whitewash, 20.2, -6.2, -2.0, 27.8, 2.2, 0.52, rgb('#0ec9be'));
    sf.box(B.whitewash, 20.2, -6.2, -2.0, 20.8, 2.2, 0.96, cWW);
    sf.box(B.whitewash, 27.2, -6.2, -2.0, 27.8, 2.2, 0.94, cWW);
    sf.box(B.whitewash, 20.2, -6.2, -2.0, 27.8, -5.6, 0.96, cWW);
    sf.box(B.whitewash, 20.2, 1.6, -2.0, 27.8, 2.2, 0.94, cWW);
    const p2Geo = new THREE.BoxGeometry(6.45, 0.08, 7.22);
    geometries.push(p2Geo);
    const p2Mesh = new THREE.Mesh(p2Geo, cyanPoolMat);
    p2Mesh.name = 'vlc-water-scala-blu-pool-2';
    p2Mesh.position.copy(s2t(...sf.pt(24.0, -2.0, 0.86)));
    p2Mesh.rotation.y = yaw;
    group.add(p2Mesh);
    addChromePoolLadder(20.85, -1.6, 0.96, 1);
    addClosedParasol(21.4, -6.4, 0.96, 2.55);
    pointLights.push({
      light: { pos: s2t(...sf.pt(24.0, -2.0, 1.75)), color: 0x22f5e6, distance: 20, decay: 1.5, intensity: 0, priority: 1.6 },
      role: 'cyanPool',
    });

    // Crisp white stepped overhead timber pergola descending along the right cliff edge (Photo 3 right!)
    for (let bay = 0; bay < 3; bay++) {
      const bu0 = 3.5 + bay * 5.2;
      const bu1 = bu0 + 4.95;
      const bw = 3.95 - bay * 0.72;
      sf.box(B.whitewash, bu0, -6.4, -2.0, bu1, -2.55, bw - 2.35, cWW);
      for (const pu of [bu0 + 0.18, bu1 - 0.18]) {
        for (const pv of [-6.15, -2.75]) {
          sf.box(B.whitewash, pu - 0.12, pv - 0.12, bw - 2.4, pu + 0.12, pv + 0.12, bw, cWW);
        }
      }
      sf.box(B.whitewash, bu0, -6.32, bw, bu1, -6.08, bw + 0.18, cWW);
      sf.box(B.whitewash, bu0, -2.92, bw, bu1, -2.68, bw + 0.18, cWW);
      for (let lu = bu0 + 0.35; lu <= bu1 - 0.35; lu += 0.58) {
        sf.box(B.whitewash, lu - 0.055, -6.28, bw + 0.14, lu + 0.055, -2.72, bw + 0.24, cWW);
      }
    }
    // Charming cluster of warm-lit whitewashed Oia cliffside suite terraces peeking on the far right!
    for (const [cu, cv, cw, cd, ch] of [
      [20.5, -8.8, 4.6, 3.8, 3.2],
      [25.2, -9.5, 4.2, 3.6, 2.7],
      [28.8, -7.8, 3.8, 3.4, 2.2],
    ]) {
      sf.box(B.whitewash, cu - cw * 0.5, cv - cd * 0.5, -2.0, cu + cw * 0.5, cv + cd * 0.5, ch, cWW, 2.0, 0.88);
      sf.box(B.winGlow, cu - 0.55, cv + cd * 0.5 - 0.04, ch - 1.45, cu + 0.55, cv + cd * 0.5 + 0.06, ch - 0.45, cWinBase);
      const gl = sf.pt(cu, cv + cd * 0.5 + 0.35, ch - 0.9);
      addSphere(B.lampGlow, gl[0], gl[1], gl[2], 0.10, 0.10, 0.12, 6, 4, cFlame);
    }
    pointLights.push({
      light: { pos: s2t(...sf.pt(24.2, -6.6, 2.8)), color: 0xffaa46, distance: 18, decay: 1.5, intensity: 0 },
      role: 'oia',
    });
  }

  // =========================================================================
  // F. ★ LAKE COMO MOTTLED-BARK SYCAMORE (PLATANUS) FRAMING TREE, PEBBLE BEACH
  //    & WHITE + ROYAL-VIOLET PETUNIA HEDGE BORDER (Photos 1, 4 & 6!)
  // =========================================================================
  {
    // 1. Mottled-Bark London Plane / Sycamore framing `como_sycamore_lawn_frame`
    //    eye: [-119.5, -180.6, 1.48] -> target: [-104.0, -310.0, 12.5] (trunk right-of-center like Photo 1!)
    const sx = -118.6, sy = -185.4;
    const sz = sampler.landHeight(sx, sy);
    const trunkTop = sz + 4.18; // Raised gracefully so full Lake Como mountain peaks shine under canopy!
    const grown = Boolean(spec.dream?.enabled);   // Dream plants a grown plane tree here (forest.js) in place of this built one
    if (grown) v3Plants.push({ species: 'tree_shade', x: sx, y: sy, scale: 1.32, curated: true, dreamRot: 2.1 });
    const segs = grown ? 0 : 7;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const z0 = sz - 0.25 + t0 * (trunkTop - sz + 0.25);
      const z1 = sz - 0.25 + t1 * (trunkTop - sz + 0.25);
      const ox0 = Math.sin(t0 * 2.4) * 0.045, oy0 = Math.cos(t0 * 2.1) * 0.035;
      const ox1 = Math.sin(t1 * 2.4) * 0.045, oy1 = Math.cos(t1 * 2.1) * 0.035;
      addBeam(B.bark, [sx + ox0, sy + oy0, z0], [sx + ox1, sy + oy1, z1],
        0.24 - t0 * 0.048, rgb('#eceada'), 12);
    }
    // Wide spreading overhead boughs holding a backlit lobed maple/sycamore leaf canopy border!
    const sprayGeo = new THREE.PlaneGeometry(1.45, 1.45);
    geometries.push(sprayGeo);
    const sprayMat = new THREE.MeshStandardMaterial({
      map: sycLeafTex,
      color: '#c4e08a',
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0.0,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.58,
      metalness: 0.0,
    });
    if (sharedUniforms) patchBotanicalCard(sprayMat, sharedUniforms, { translucency: 0.44, swayAmp: 0.055 });
    materials.push(sprayMat);
    const frondMatrices = [];
    const frondColors = [];
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const leafTints = ['#9be038', '#78be32', '#64aa2e', '#b4ea4e', '#5a9c2c'];

    const boughs = grown ? [] : [
      [Math.PI * 0.05, 4.8, 1.35],
      [Math.PI * 0.38, 4.3, 1.55],
      [Math.PI * 0.72, 4.5, 1.45],
      [Math.PI * 1.02, 4.9, 1.28],
      [Math.PI * 1.38, 4.4, 1.55],
      [Math.PI * 1.72, 4.2, 1.42],
    ];
    for (const [ba, bLen, bRise] of boughs) {
      const bx = sx + Math.cos(ba) * bLen;
      const by = sy + Math.sin(ba) * bLen;
      const bz = trunkTop + bRise;
      addBeam(B.bark, [sx, sy, trunkTop - 0.05], [bx, by, bz], 0.11, rgb('#e0dec9'), 8);
      for (let k = 0; k < 28; k++) {
        const tf = 0.22 + (k / 28) * 0.92;
        const spread = 1.65;
        const fx = sx + Math.cos(ba) * bLen * tf + (rnd() - 0.5) * spread * 1.4;
        const fy = sy + Math.sin(ba) * bLen * tf + (rnd() - 0.5) * spread * 1.4;
        // Keep mid-vista & alpine peak silhouettes cleanly visible beneath the arched leafy fringe!
        const edgeDip = tf > 0.74 ? -0.35 * rnd() : 0;
        const fz = trunkTop + bRise * tf + (rnd() - 0.36) * 0.95 + edgeDip;
        dummy.position.copy(s2t(fx, fy, Math.max(sz + 3.74, fz)));
        dummy.rotation.set(
          (rnd() - 0.5) * 1.25,
          rnd() * Math.PI * 2,
          (rnd() - 0.5) * 1.15,
        );
        const sc = 0.78 + rnd() * 0.72;
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        frondMatrices.push(dummy.matrix.clone());
        tmpCol.set(leafTints[Math.floor(rnd() * leafTints.length)]);
        frondColors.push(tmpCol.clone());
      }
    }
    const sycInst = new THREE.InstancedMesh(sprayGeo, sprayMat, frondMatrices.length);
    sycInst.name = 'vlc-v3-sycamore-canopy';
    sycInst.castShadow = true;
    for (let i = 0; i < frondMatrices.length; i++) {
      sycInst.setMatrixAt(i, frondMatrices[i]);
      sycInst.setColorAt(i, frondColors[i]);
    }
    sycInst.instanceMatrix.needsUpdate = true;
    if (sycInst.instanceColor) sycInst.instanceColor.needsUpdate = true;
    if (!grown) group.add(sycInst);

    // Natural muted river-shingle pebble clusters hugging Surya Sarovar's organic north coves (replaces bright white straight boxes!)
    const cPebA = calibratedRgb('#989286', 1.0, 0.16, 0.30);
    const cPebB = calibratedRgb('#7d7971', 1.0, 0.12, 0.24);
    const cPebC = calibratedRgb('#aca699', 1.0, 0.20, 0.36);
    for (const [xStart, xEnd] of [[-155, -52], [30, 120]]) {
      for (let x = xStart; x <= xEnd; x += 4.2) {
        const hit = findShoreCrossing(sampler, x, -242, x, -172);
        if (!hit) continue;
        const [hx, hy] = hit;
        for (let p = 0; p < 5; p++) {
          const px = hx + (rnd() - 0.5) * 3.2;
          const py = hy + 0.18 + (rnd() - 0.35) * 1.65;
          const sz = 0.22 + rnd() * 0.28;
          addSphere(B.pebble, px, py, wz + 0.04 + rnd() * 0.05, sz * 1.35, sz * 0.95, sz * 0.42, 6, 4,
            p % 3 === 0 ? cPebA : p % 3 === 1 ? cPebB : cPebC);
        }
      }
    }

    // 2. ★ Lake Como White & Royal-Violet Petunia Hedge Border (`como_petunia_hedge_vista`, Photo 6!)
    //    eye: [76.0, -181.8, 1.48] -> target: [26.0, -330.0, 22.0]
    const hx = 74.6, hy = -185.6;
    const hz = sampler.landHeight(hx, hy);
    const hf = new Frame2D(hx, hy, hz, -0.22);
    const hLen = 20.0, hHalf = hLen * 0.5;
    // Clean dark stone lawn curb edge
    hf.box(B.granite, -hHalf - 0.2, -0.68, -0.1, hHalf + 0.2, 0.68, 0.12, rgb('#6e757c'));
    // Dense trimmed vibrant emerald boxwood hedge core + organic leafy outer shell (top at hz + 1.06 ≈ 0.48 m)
    hf.box(B.foliage, -hHalf, -0.56, 0.08, hHalf, 0.56, 1.02, cLeafDk, 1.2, 0.78);
    const petuniaWhite = [calibratedRgb('#eae6e0'), calibratedRgb('#e4e7ee'), calibratedRgb('#dfe4ec')];
    const petuniaViolet = [calibratedRgb('#683ec4'), calibratedRgb('#7c4ed8'), calibratedRgb('#9668e6'), calibratedRgb('#5834a8'), calibratedRgb('#8856d6')];
    for (let u = -hHalf + 0.25; u <= hHalf - 0.25; u += 0.38) {
      // Textured emerald leaf lobes wrapping front, top & back of hedge
      for (const dv of [-0.42, 0.0, 0.42]) {
        const lp = hf.pt(u + (rnd() - 0.5) * 0.16, dv + (rnd() - 0.5) * 0.12, 0.96 + (rnd() - 0.5) * 0.14);
        addSphere(B.foliage, lp[0], lp[1], lp[2], 0.26 + rnd() * 0.09, 0.26 + rnd() * 0.09, 0.20 + rnd() * 0.08, 6, 4,
          rnd() > 0.45 ? cLeafLt : cLeafMid);
      }
      const fp = hf.pt(u, 0.54, 0.52 + (rnd() - 0.5) * 0.28);
      addSphere(B.foliage, fp[0], fp[1], fp[2], 0.24, 0.18, 0.24, 5, 4, rnd() > 0.5 ? cLeafMid : cLeafDk);

      // Alternating sweeping drifts of SNOW-WHITE & ROYAL-VIOLET/PURPLE petunia blooms nestled into foliage!
      const drift = Math.sin(u * 0.72 + 0.4) > -0.08;
      const pal = drift ? petuniaViolet : petuniaWhite;
      const accent = drift ? petuniaWhite : petuniaViolet;
      const tp = hf.pt(u, (rnd() - 0.5) * 0.62, 0.96 + rnd() * 0.14);
      addFloralCluster(tp[0], tp[1], tp[2], 0.30, 0.28, 0.12, pal, 7, true);
      if (rnd() > 0.35) {
        const ap = hf.pt(u + 0.10, 0.44 + rnd() * 0.12, 0.78 + rnd() * 0.22);
        addFloralCluster(ap[0], ap[1], ap[2], 0.24, 0.16, 0.14, rnd() > 0.25 ? pal : accent, 5, true);
      }
    }
    addRotBox(obsB, hx, hy, hz + 0.6, hLen, 1.3, 1.2, -0.22);
  }

  // =========================================================================
  // G. HIGH-ALPINE ANGULAR SILVER-GREY GRANITE SHORELINE BOULDERS (Photo 8!)
  // =========================================================================
  {
    const granTones = [rgb('#7c848c'), rgb('#98a0a8'), rgb('#606870'), rgb('#aeb6be')];
    const rockSpecs = [
      // Surya Sarovar rocky headlands (SW, south, SE)
      ...[-195, -172, -148, -42, 18, 128, 162, 192].map((x, i) => [x, -246, x, -298, 4100 + i]),
      ...[-185, -162, -32, 134, 174].map((x, i) => [x, -246, x, -190, 4200 + i]),
      // Lago Thun west & south alpine coves
      ...[-205, -162, -118, -58, -12, 34].map((y, i) => [-254, y, -335, y, 4300 + i]),
      // Lago Brienz · Bhojtal north, east & south headlands
      ...[-195, -148, -108, 46, 82].map((y, i) => [256, y, 338, y, 4400 + i]),
    ];
    for (const [x0, y0, x1, y1, seed] of rockSpecs) {
      const hit = findShoreCrossing(sampler, x0, y0, x1, y1);
      if (!hit) continue;
      const [hx, hy] = hit;
      const rLocal = mulberry32(seed);
      const count = 3 + Math.floor(rLocal() * 3);
      for (let k = 0; k < count; k++) {
        const bx = hx + (rLocal() - 0.5) * 7.5;
        const by = hy + (rLocal() - 0.5) * 7.5;
        const s = 1.15 + rLocal() * 2.45;
        addAngularGranite(B.granite, bx, by, wz + s * 0.14 - 0.18,
          s * (0.9 + rLocal() * 0.5), s * (0.8 + rLocal() * 0.45), s * (0.55 + rLocal() * 0.48),
          seed * 17 + k, granTones[(seed + k) % granTones.length]);
      }
    }
  }

  // =========================================================================
  // H. NATURAL ALPINE OUTER LAKESHORES & 3 FLOATING SAILBOAT MARINAS
  //    (All boxy shoreline filler houses purged — pure alpine boulders, birch/fir
  //     groves & 14 crisp white moored sailboats reflecting in twin lakes!)
  // =========================================================================
  {
    // Natural alpine granite outcrops & curated lakeside evergreen accents along outer shores (0 boxy cottages!)
    const shoreAnchors = [
      [260, -118, 362, -118, 1], [260, -52, 362, -52, 1], [260, 14, 362, 14, 1],
      [-254, -124, -362, -124, -1], [-254, -64, -362, -64, -1], [-254, 4, -362, 4, -1],
    ];
    for (let si = 0; si < shoreAnchors.length; si++) {
      const [x0, y0, x1, y1, dir] = shoreAnchors[si];
      const hit = findShoreCrossing(sampler, x0, y0, x1, y1);
      if (!hit) continue;
      const gx = hit[0] + dir * 2.2, gy = hit[1];
      const gz = Math.max(-0.95, sampler.landHeight(gx, gy));
      addAngularGranite(B.granite, gx, gy, gz - 0.15, 2.2, 1.8, 1.25, 7100 + si * 19, si % 2 === 0 ? cDry : cDryDk);
      v3Plants.push({ species: si % 2 === 0 ? 'alpine_fir' : 'silver_birch', x: gx + dir * 4.5, y: gy + 3.2, scale: 0.88 });
    }

    // 4. ★ 2 Floating Wooden Sailboat Marinas (14 crisp moored sailboats batched into 3 InstancedMeshes -> -39 draw calls!)
    const sbHullMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.24, metalness: 0.04 });
    const sbSailMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide });
    if (sharedUniforms) patchWindCloth(sbSailMat, sharedUniforms, { amp: 0.11, freq: 5.0, pinMode: 'uvx' });
    const sbMastMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#dce4ec', roughness: 0.28, metalness: 0.72 });
    materials.push(sbHullMat, sbSailMat, sbMastMat);
    const hullBProto = makeBucket();
    const sailBProto = makeBucket();
    const mastBProto = makeBucket();
    {
      const bfP = new Frame2D(0, 0, 0, 0);
      const L = 3.2, W = 1.05;
      const cHull = calibratedRgb('#e6e8ec', 1.0, 0.55, 0.80);
      const cBoot = calibratedRgb('#2d4d7c', 1.0, 0.05, 0.16);
      const cCab = calibratedRgb('#e2e5ea', 1.0, 0.55, 0.78);
      const cSailA = calibratedRgb('#eaecef', 1.0, 0.62, 0.82);
      const cSailB = calibratedRgb('#dfe4ea', 1.0, 0.56, 0.78);
      bfP.box(hullBProto, -L * 0.5, -W * 0.5, 0.0, L * 0.25, W * 0.5, 0.44, cHull);
      addBeam(hullBProto, [L * 0.25, 0, 0.22], [L * 0.65, 0, 0.34], W * 0.38, cHull, 6);
      bfP.box(hullBProto, -L * 0.48, -W * 0.52, 0.08, L * 0.32, W * 0.52, 0.16, cBoot);
      bfP.box(hullBProto, -L * 0.28, -W * 0.36, 0.44, L * 0.16, W * 0.36, 0.72, cCab);
      addCyl(mastBProto, 0.12, 0, 0.55, 5.4, 0.042, 0.022, 6, cChrome);
      addBeam(mastBProto, [0.12, 0, 1.38], [-L * 0.46, 0, 1.44], 0.045, cChrome, 6);
      // Subdivided curved marina sailboat mainsail (u=0 pinned on mast, single apex UV [1, 0.5] at free clew!)
      const pA = [0.06, 0, 1.46], pB = [0.06, 0, 5.1], pC = [-L * 0.42, 0.14, 1.50];
      const sPt = (u, v) => {
        const a = v * (1 - u), b = (1 - v) * (1 - u), c = u;
        const bel = 0.14 * Math.sin(u * Math.PI) * Math.sin((0.15 + 0.78 * v) * Math.PI);
        return [pB[0] * a + pA[0] * b + pC[0] * c, pB[1] * a + pA[1] * b + pC[1] * c + bel, pB[2] * a + pA[2] * b + pC[2] * c];
      };
      const sUv = (u, v) => [u, v * (1 - u) + 0.5 * u];
      for (let iu = 0; iu < 3; iu++) {
        const u0 = iu / 3, u1 = (iu + 1) / 3;
        for (let iv = 0; iv < 3; iv++) {
          const v0 = iv / 3, v1 = (iv + 1) / 3;
          if (iu === 2) {
            pushTri(sailBProto, sPt(u0, v0), pC, sPt(u0, v1), [0, 1, 0], sUv(u0, v0), [1, 0.5], sUv(u0, v1), cSailA);
          } else {
            pushQuad(sailBProto, sPt(u0, v0), sPt(u1, v0), sPt(u1, v1), sPt(u0, v1), [0, 1, 0], sUv(u0, v0), sUv(u1, v0), sUv(u1, v1), sUv(u0, v1), cSailA);
          }
        }
      }
    }
    const sbHullGeo = buildBucketGeo(hullBProto);
    const sbSailGeo = buildBucketGeo(sailBProto);
    const sbMastGeo = buildBucketGeo(mastBProto);
    geometries.push(sbHullGeo, sbSailGeo, sbMastGeo);
    const addMooredSailboat = (bx, by, yaw, scale = 1.0, phase = 0) => {
      const p = s2t(bx, by, wz - 0.04);
      const lakeId = sampler.waterBodyAt?.(bx, by, 0)?.id || (bx > 0 ? 'lago-brienz-bhojtal' : 'lago-thun');
      bobbingBoats.push({ x: p.x, baseY: p.y, z: p.z, yaw, scale, ph: phase, amp: 0.042, lakeId });
    };

    const addMarinaPier = (inX, inY, outX, outY, nBoats, seed) => {
      const hit = findShoreCrossing(sampler, outX, outY, inX, inY);
      if (!hit) return;
      const [sx, sy] = hit;
      const dx = outX - sx, dy = outY - sy;
      const dLen = Math.hypot(dx, dy) || 1;
      const ux = dx / dLen, uy = dy / dLen;
      const nx = -uy, ny = ux;
      const pierLen = 22.0;
      const yaw = Math.atan2(uy, ux);
      const midX = sx + ux * (pierLen * 0.5 - 1.5);
      const midY = sy + uy * (pierLen * 0.5 - 1.5);
      // Main floating weathered timber pontoon + cross T-head + tall mooring pilings
      addRotBox(B.timber, midX, midY, wz + 0.16, pierLen, 2.2, 0.26, yaw, cTimberWeath, 1.8);
      addRotBox(B.timber, sx + ux * (pierLen - 1.5), sy + uy * (pierLen - 1.5), wz + 0.16, 2.0, 12.5, 0.26, yaw, cTimberWeath, 1.8);
      for (let t = 2; t <= pierLen - 1; t += 5.5) {
        for (const s of [-1.25, 1.25]) {
          addCyl(B.timber, sx + ux * t + nx * s, sy + uy * t + ny * s, wz - 2.2, wz + 1.45, 0.11, 0.10, 6, cTimberDk);
        }
      }
      for (let i = 0; i < nBoats; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const along = 4.5 + Math.floor(i / 2) * 5.4;
        const bx = sx + ux * along + nx * side * 3.8;
        const by = sy + uy * along + ny * side * 3.8;
        // Finger dock slip
        addRotBox(B.timber, sx + ux * along + nx * side * 2.0, sy + uy * along + ny * side * 2.0, wz + 0.15, 0.75, 2.4, 0.18, yaw, cTimberWeath);
        addMooredSailboat(bx, by, yaw + side * Math.PI * 0.5 + (i % 3 - 1) * 0.08, 0.92 + (i % 3) * 0.14, seed + i * 1.1);
      }
    };
    addMarinaPier(355, -88, 256, -88, 6, 1.2); // Lago Brienz SE bay marina!
    addMarinaPier(355, -18, 256, -18, 4, 3.7); // Lago Brienz NE bay marina!
    addMarinaPier(-355, -96, -254, -96, 4, 5.4); // Lago Thun W bay marina!
    if (bobbingBoats.length) {
      const nSB = bobbingBoats.length;
      const hullInst = new THREE.InstancedMesh(sbHullGeo, sbHullMat, nSB);
      const sailInst = new THREE.InstancedMesh(sbSailGeo, sbSailMat, nSB);
      const mastInst = new THREE.InstancedMesh(sbMastGeo, sbMastMat, nSB);
      hullInst.name = 'vlc-v3-marina-sailboats-hull';
      sailInst.name = 'vlc-v3-marina-sailboats-sail';
      mastInst.name = 'vlc-v3-marina-sailboats-mast';
      const sbBox = new THREE.Box3();
      for (const b of bobbingBoats) {
        sbBox.expandByPoint(new THREE.Vector3(b.x - 5, b.baseY - 1, b.z - 5));
        sbBox.expandByPoint(new THREE.Vector3(b.x + 5, b.baseY + 7, b.z + 5));
      }
      const sbSphere = sbBox.getBoundingSphere(new THREE.Sphere());
      for (const im of [hullInst, sailInst, mastInst]) {
        im.castShadow = true;
        im.boundingSphere = sbSphere.clone();
        im.frustumCulled = true;
        group.add(im);
      }
      const d = new THREE.Object3D();
      for (let i = 0; i < nSB; i++) {
        const b = bobbingBoats[i];
        d.position.set(b.x, b.baseY, b.z);
        d.rotation.set(0, b.yaw, 0);
        d.scale.setScalar(b.scale);
        d.updateMatrix();
        hullInst.setMatrixAt(i, d.matrix);
        sailInst.setMatrixAt(i, d.matrix);
        mastInst.setMatrixAt(i, d.matrix);
      }
      hullInst.instanceMatrix.needsUpdate = true;
      sailInst.instanceMatrix.needsUpdate = true;
      mastInst.instanceMatrix.needsUpdate = true;
      group.userData.sbInsts = [hullInst, sailInst, mastInst];
    }
    void terrainGroup; // Keep signature backward-compatible while avoiding un-hazed floating slope boxes
  }

  // =========================================================================
  // I. ★ NORDIC AURORA FOREST PATH GOLDEN LANTERNS & DARK SPRUCE SILHOUETTES
  //    (Photo 15: eye [5.5, 82.0, 1.85] -> target [14.0, 195.0, 52.0])
  // =========================================================================
  {
    const addRusticLanternPost = (lx, ly, h = 2.05, armDx = 0.45, withLight = true) => {
      const lz = sampler.landHeight(lx, ly);
      addCyl(B.timber, lx, ly, lz - 0.2, lz + h, 0.085, 0.068, 7, cTimberDk);
      addBeam(B.iron, [lx, ly, lz + h - 0.08], [lx + armDx, ly, lz + h + 0.06], 0.022, cIron, 5);
      // Hanging brass-and-glass hurricane lantern
      const hx = lx + armDx, hy = ly, hz = lz + h - 0.28;
      addCyl(B.brass, hx, hy, hz - 0.04, hz + 0.05, 0.11, 0.13, 8, cBrass);
      addCyl(B.lampGlow, hx, hy, hz + 0.05, hz + 0.30, 0.095, 0.095, 8, cFlame);
      addCyl(B.brass, hx, hy, hz + 0.30, hz + 0.40, 0.14, 0.05, 8, cBrass);
      if (withLight) {
        pointLights.push({
          light: { pos: s2t(hx, hy, hz + 0.16), color: 0xff9d32, distance: 19, decay: 1.48, intensity: 0, priority: 1.5 },
          role: 'auroraPath',
        });
      }
    };
    addRusticLanternPost(7.4, 88.8, 1.95, 0.42, true);
    addRusticLanternPost(11.6, 97.6, 1.90, -0.40, true);
    addRusticLanternPost(8.2, 107.2, 1.95, 0.42, true);

    // Tall slender Lapland/Nordic tiered dark spruce silhouettes framing left & right of the northern sky slot!
    const addNordicSpruce = (tx, ty, h = 14.5, rBase = 2.45) => {
      if (sampler.isWater(tx, ty, 1.0)) return;
      const tz = sampler.landHeight(tx, ty);
      addCyl(B.timber, tx, ty, tz - 0.3, tz + h * 0.92, 0.22, 0.05, 7, cTimberDk);
      const spStart = B.spruce.pos.length / 3;
      const tiers = 11;
      for (let t = 0; t < tiers; t++) {
        const f = t / (tiers - 1);
        const z0 = tz + 1.5 + f * (h - 2.0);
        const z1 = z0 + (h / tiers) * 1.65;
        const r = rBase * (1 - f * 0.84) * (0.86 + rnd() * 0.28);
        addCyl(B.spruce, tx + (rnd() - 0.5) * 0.18, ty + (rnd() - 0.5) * 0.18,
          z0, z1, r, 0.04, 7, t % 2 === 0 ? cSpruceA : cSpruceB);
        // Organic feathery offset bough silhouettes around each tier!
        if (t < tiers - 2) {
          for (let b = 0; b < 3; b++) {
            const ba = t * 2.1 + b * 2.09 + rnd() * 0.4;
            addCyl(B.spruce, tx + Math.cos(ba) * r * 0.42, ty + Math.sin(ba) * r * 0.42,
              z0 - 0.18, z0 + (z1 - z0) * 0.72, r * 0.52, 0.03, 6, b % 2 === 0 ? cSpruceB : cSpruceA);
          }
        }
      }
      // Stamp continuous height-above-base [0..1] into uv.y across all cone sides & caps so spruce trees sway cleanly without tearing!
      const spEnd = B.spruce.pos.length / 3;
      for (let vi = spStart; vi < spEnd; vi++) {
        const wy = B.spruce.pos[vi * 3 + 1];
        const nh = Math.max(0, Math.min(1, (wy - tz) / Math.max(2.0, h)));
        B.spruce.uv[vi * 2 + 1] = nh * nh;
      }
    };
    const spruceCoords = [
      // Left cathedral wall (west of path x = -6..+2.8)
      [1.8, 88.5, 14.5, 2.3], [-2.2, 92.0, 17.0, 2.6], [1.6, 97.5, 16.0, 2.4],
      [-3.5, 102.5, 18.5, 2.8], [-5.2, 108.5, 16.5, 2.8], [2.2, 108.0, 15.5, 2.4], [-1.8, 114.5, 17.5, 2.7],
      [2.8, 121.0, 18.0, 2.6], [-4.2, 126.0, 19.5, 2.9],
      // Right cathedral wall (east of path x = +14.8..+22)
      [14.6, 89.5, 15.0, 2.4], [18.4, 93.5, 17.5, 2.7], [15.4, 99.0, 16.2, 2.5],
      [19.8, 105.0, 18.8, 2.8], [15.2, 110.5, 16.8, 2.4], [18.6, 116.5, 18.2, 2.7],
      [15.8, 123.0, 19.0, 2.8], [21.2, 128.0, 19.8, 2.9],
    ];
    for (const [tx, ty, th, tr] of spruceCoords) {
      // >>> dream-veg: Dream Lake City plants its own leaf-card firs here (forest.js); the cone spruce still runs, into
      // discarded buckets, so every later random draw stays put
      if (spec.dream?.enabled) {
        const keep = [B.spruce, B.timber];
        B.spruce = makeBucket(); B.timber = makeBucket();
        addNordicSpruce(tx, ty, th, tr);
        [B.spruce, B.timber] = keep;
        if (!sampler.isWater(tx, ty, 1.0)) v3Plants.push({ species: 'alpine_fir', x: tx, y: ty, scale: th / 7.8, curated: true, dreamRot: (tx * 1.7 + ty * 0.9) % 6.283 });
        continue;
      }
      // <<<
      addNordicSpruce(tx, ty, th, tr);
    }
  }

  // ---- Build & Attach PBR Materials & Batched Meshes ----
  const cobbleMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    map: wetCobbleTex || stoneTex?.map || null,
    normalMap: stoneTex?.normalMap || null,
    roughnessMap: stoneTex?.roughnessMap || null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.64,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.0,
  });
  const slateStepMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: stoneTex?.map || null,
    normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.62,
    metalness: 0.0,
    envMapIntensity: 0.90,
  });
  const winMat = new THREE.MeshPhysicalMaterial({
    color: '#243a4c',
    emissive: new THREE.Color('#ffbe66'),
    emissiveIntensity: 0.04,
    roughness: 0.07,
    metalness: 0.14,
    clearcoat: 0.92,
    envMapIntensity: 1.85,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#fff5dd',
    emissive: new THREE.Color('#ffbc52'),
    emissiveIntensity: 1.2,
    roughness: 0.18,
  });
  const stepLedMat = new THREE.MeshStandardMaterial({
    color: '#ffdf9e',
    emissive: new THREE.Color('#ff9a22'),
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });
  // Alpha-tested botanical cards with ZERO constant emissive — lit via real view-dependent SSS translucency!
  const leafCardMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: sycLeafTex || null,
    alphaTest: sycLeafTex ? 0.34 : 0.0,
    side: THREE.DoubleSide,
    roughness: 0.64,
    metalness: 0.0,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0.0,
  });
  const wisteriaMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: wisteriaCardTex || null,
    alphaTest: wisteriaCardTex ? 0.30 : 0.0,
    side: THREE.DoubleSide,
    roughness: 0.58,
    metalness: 0.0,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0.0,
  });
  const flowerMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: flowerCardTex || null,
    alphaTest: flowerCardTex ? 0.28 : 0.0,
    side: THREE.DoubleSide,
    roughness: 0.54,
    metalness: 0.0,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0.0,
  });
  const limeMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.42, 0.42), roughness: 0.72,
  });
  const dryStoneMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: dryStoneTex || stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.82, 0.82), roughness: 0.88,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.72, 0.72), roughness: 0.84, metalness: 0.0,
  });
  const foliageSolidMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.74, emissive: new THREE.Color('#000000'), emissiveIntensity: 0.0,
  });
  const spruceMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.86, emissive: new THREE.Color('#000000'), emissiveIntensity: 0.0,
  });
  if (sharedUniforms) {
    patchTactilePaving(cobbleMat, sharedUniforms, { porosity: 0.54, mossAmt: 0.30, puddleBias: 0.08, crownPolish: 0.16 });
    patchShorelineWetBand(limeMat, sharedUniforms, { algaeStrength: 0.38 });
    patchShorelineWetBand(dryStoneMat, sharedUniforms, { algaeStrength: 0.52 });
    patchShorelineWetBand(graniteMat, sharedUniforms, { algaeStrength: 0.44 });
    patchStaggeredWindows(winMat, sharedUniforms);
    patchArchitecturalGlass(winMat, sharedUniforms, { roomScale: 2.25, curtainAmt: 0.58, warmBoost: 0.44 });
    patchBotanicalCard(leafCardMat, sharedUniforms, { translucency: 0.38, swayAmp: 0.048 });
    patchBotanicalCard(flowerMat, sharedUniforms, { translucency: 0.42, swayAmp: 0.036 });
    patchBotanicalCard(wisteriaMat, sharedUniforms, { translucency: 0.46, swayAmp: 0.068, droopWeight: 1.0 });
    patchBotanicalCard(spruceMat, sharedUniforms, { translucency: 0.12, swayAmp: 0.038 });
  }

  const defs = [
    ['vlc-v3-stucco', B.stucco, new THREE.MeshStandardMaterial({
      vertexColors: true, map: stuccoTex?.map || null, normalMap: stuccoTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.32, 0.32), roughness: 0.82,
    }), true],
    ['vlc-v3-whitewash', B.whitewash, new THREE.MeshStandardMaterial({
      vertexColors: true, map: stuccoTex?.map || null, normalMap: stuccoTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.22, 0.22), roughness: 0.80,
    }), true],
    ['vlc-v3-limestone', B.limestone, limeMat, true],
    ['vlc-v3-drystone', B.dryStone, dryStoneMat, true],
    ['vlc-v3-cobble', B.cobble, cobbleMat, true],
    ['vlc-v3-slate-steps', B.slate, slateStepMat, true],
    ['vlc-v3-granite', B.granite, graniteMat, true],
    ['vlc-v3-roof-slate', B.roofSlate, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.64, metalness: 0.04,
    }), true],
    ['vlc-v3-roof-terra', B.roofTerra, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.78, metalness: 0.0,
    }), true],
    ['vlc-v3-timber', B.timber, new THREE.MeshStandardMaterial({
      vertexColors: true, map: woodTex?.map || null, normalMap: woodTex?.normalMap || null,
      roughness: 0.74,
    }), true],
    ['vlc-v3-bark', B.bark, new THREE.MeshStandardMaterial({
      vertexColors: true, map: sycBarkTex || woodTex?.map || null, normalMap: woodTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.84,
    }), true],
    ['vlc-v3-iron', B.iron, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.36, metalness: 0.82, envMapIntensity: 1.3,
    }), true],
    ['vlc-v3-chrome', B.chrome, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.12, metalness: 0.96, envMapIntensity: 2.2,
    }), true],
    ['vlc-v3-brass', B.brass, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.22, metalness: 0.90, envMapIntensity: 1.9,
    }), true],
    ['vlc-v3-bronze', B.bronze, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.34, metalness: 0.78, envMapIntensity: 1.5,
    }), true],
    ['vlc-v3-shutter', B.shutter, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.66,
    }), true],
    ['vlc-v3-fabric', B.fabric, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.88, side: THREE.DoubleSide,
    }), true],
    ['vlc-v3-carriage', B.carriageBlk, new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.20, metalness: 0.18, clearcoat: 0.90, envMapIntensity: 1.5,
    }), true],
    ['vlc-v3-horse', B.horse, new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.44, clearcoat: 0.32, clearcoatRoughness: 0.45,
    }), true],
    ['vlc-v3-foliage', B.foliage, foliageSolidMat, true],
    ['vlc-v3-leaf-cards', B.leafCard, leafCardMat, false],
    ['vlc-v3-spruce', B.spruce, spruceMat, true],
    ['vlc-v3-flowers', B.flower, flowerMat, false],
    ['vlc-v3-wisteria', B.wisteria, wisteriaMat, false],
    ['vlc-v3-pebble', B.pebble, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.78,
    }), false],
    ['vlc-v3-windows', B.winGlow, winMat, false],
    ['vlc-v3-lamp-glow', B.lampGlow, lampMat, false],
    ['vlc-v3-step-led', B.stepLed, stepLedMat, false],
  ];

  for (const [name, b, mat, shadow] of defs) {
    materials.push(mat);
    if (!b.pos.length) continue;
    const g = buildBucketGeo(b);
    geometries.push(g);
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = name;
    mesh.castShadow = shadow && name !== 'vlc-v3-flowers' && name !== 'vlc-v3-foliage';
    mesh.receiveShadow = !['vlc-v3-lamp-glow', 'vlc-v3-step-led', 'vlc-v3-windows'].includes(name);
    if (name === 'vlc-v3-flowers') mesh.userData.skipPlanarRefl = true;
    group.add(mesh);
  }

  const walkGeo = buildBucketGeo(walkB, { withColor: false });
  const obsGeo = buildBucketGeo(obsB, { withColor: false });
  geometries.push(walkGeo, obsGeo);

  // Locate cyan plunge pool material so updateLighting boosts its neon-turquoise blue-hour glow!
  const cyanMat = group.getObjectByName('vlc-water-scala-blu-pool-1')?.material;

  const _sbDummy = new THREE.Object3D();
  return {
    group,
    walkGeometry: walkGeo,
    obstacleGeometry: obsGeo,
    extraObstacles,
    v3Seats,
    v3Plants,
    lightDefs: pointLights.map((p) => p.light),
    update(time, water = null) {
      const sbInsts = group.userData.sbInsts;
      if (sbInsts && bobbingBoats.length) {
        const rain = sharedUniforms?.uRain?.value ?? 0;
        const wStr = sharedUniforms?.uWindStrength?.value ?? 1.0;
        _sbDummy.rotation.order = 'YXZ';
        for (let i = 0; i < bobbingBoats.length; i++) {
          const b = bobbingBoats[i];
          const frz = water?.getLakeFreezeValue?.(b.lakeId) || 0;
          const wv = evalGerstnerWave(b.x, -b.z, time, { calm: 0.54, rain, freeze: frz, shoreDist: 8.5, waveScale: 0.65, windStrength: wStr });
          const pr = waveSlopeToLocalPitchRoll(wv.nx, wv.nz, b.yaw);
          _sbDummy.position.set(b.x, b.baseY + wv.height, b.z);
          _sbDummy.rotation.set(pr.pitch * 0.58, b.yaw, pr.roll * 0.68);
          _sbDummy.scale.setScalar(b.scale);
          _sbDummy.updateMatrix();
          sbInsts[0].setMatrixAt(i, _sbDummy.matrix);
          sbInsts[1].setMatrixAt(i, _sbDummy.matrix);
          sbInsts[2].setMatrixAt(i, _sbDummy.matrix);
        }
        sbInsts[0].instanceMatrix.needsUpdate = true;
        sbInsts[1].instanceMatrix.needsUpdate = true;
        sbInsts[2].instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < animatedJets.length; i++) {
        const j = animatedJets[i];
        const pulse = 0.96 + 0.055 * Math.sin(time * 8.2 + i * 1.3);
        j.scale.set(1, pulse, 1);
      }
    },
    updateLighting(gradeName = 'day', rain = 0) {
      const dark = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora';
      const rainOver = gradeName === 'overcast' && rain > 0.3;
      // Wet glistening cobblestones in rainy Ponte dei Fiori & monsoon mode (height-masked puddles via patchTactilePaving!)
      cobbleMat.roughness = Math.max(0.14, 0.64 * (1 - rain * 0.72));
      cobbleMat.clearcoat = 0.14 + rain * 0.78;
      cobbleMat.clearcoatRoughness = Math.max(0.04, 0.28 * (1 - rain * 0.80));
      cobbleMat.envMapIntensity = 1.0 + rain * 1.35;
      slateStepMat.roughness = dark ? 0.58 : Math.max(0.18, 0.62 * (1 - rain * 0.65));

      winMat.color.set(dark ? '#ffe0a6' : rainOver ? '#ffd48e' : gradeName === 'golden' ? '#9e7c58' : '#243a4c');
      winMat.emissiveIntensity = dark ? 3.8 : rainOver ? 1.85 : gradeName === 'golden' ? 1.15 : 0.04 + rain * 0.6;
      lampMat.emissiveIntensity = dark ? 7.6 : rainOver ? 4.8 : gradeName === 'golden' ? 2.8 : 0.55 + rain * 1.8;
      stepLedMat.emissiveIntensity = dark ? 9.5 : gradeName === 'golden' ? 3.4 : 0.6 + rain * 1.4;
      if (cyanMat) {
        cyanMat.emissiveIntensity = gradeName === 'dusk' ? 2.15 : gradeName === 'night' || gradeName === 'aurora' ? 2.45 : gradeName === 'sunset' ? 1.65 : 0.34;
      }
      // Strictly ZERO constant emissive on botanical cards (lit by physical sun/sky + SSS shader)
      wisteriaMat.emissiveIntensity = 0.0;
      flowerMat.emissiveIntensity = 0.0;

      for (const { light, role } of pointLights) {
        if (role === 'wisteria') {
          light.intensity = dark ? 22 : rainOver ? 14 : gradeName === 'golden' ? 8 : rain * 6;
        } else if (role === 'stepLed') {
          // Silky warm amber grazing glow across matte dark-slate Scala Blu treads (Photo 3!)
          light.intensity = gradeName === 'dusk' ? 11.5 : dark ? 13.5 : gradeName === 'golden' ? 3.5 : 0;
        } else if (role === 'cyanPool') {
          light.intensity = gradeName === 'dusk' ? 22 : dark ? 26 : 0;
        } else if (role === 'oia') {
          light.intensity = dark ? 18 : gradeName === 'golden' ? 6 : 0;
        } else if (role === 'auroraPath') {
          light.intensity = gradeName === 'aurora' || gradeName === 'night' ? 24 : dark ? 16 : 0;
        } else if (role === 'pool') {
          light.intensity = dark ? 12 : 0;
        }
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
