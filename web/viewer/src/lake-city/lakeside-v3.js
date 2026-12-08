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
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  addBeam, addBox, addCyl, addRotBox, addSphere, buildBucketGeo,
  Frame2D, makeBucket, pushQuad, pushTri, rgb, s2t, samplePolyline,
} from './geo.js';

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
    gr.addColorStop(1, '#98dd2c'); // sunlit backlit chlorophyll rim!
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
    // Delicate pale-lime central veins
    ctx.strokeStyle = 'rgba(204,242,110,0.45)';
    ctx.lineWidth = Math.max(1.2, r * 0.025);
    for (const va of [-1.15, -0.58, 0, 0.58, 1.15]) {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.18);
      ctx.lineTo(Math.sin(va) * r * 0.78, -Math.cos(va) * r * 0.78);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Thin brown twigs holding the leaves
  ctx.strokeStyle = '#483b28';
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
      sunlit ? '#4c941e' : '#255616',
      sunlit ? '#6ab824' : '#316a1b',
    );
  }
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
  ctx.fillStyle = '#252a30';
  ctx.fillRect(0, 0, 512, 512);
  const rnd = mulberry32(773311);
  const rows = 14, cols = 10;
  const rh = 512 / rows, cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * cw + off + 2.5;
      const y = r * rh + 2.5;
      const shade = 52 + Math.floor(rnd() * 44);
      const warm = Math.floor((rnd() - 0.5) * 14);
      ctx.fillStyle = `rgb(${shade + warm},${shade + 2},${shade + 9})`;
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
  ctx.fillStyle = '#2d3135';
  ctx.fillRect(0, 0, 512, 512);
  const rnd = mulberry32(558821);
  let y = 0;
  while (y < 512) {
    const h = 22 + Math.floor(rnd() * 24);
    let x = -18 + Math.floor(rnd() * 14);
    while (x < 512) {
      const w = 44 + Math.floor(rnd() * 64);
      const v = 76 + Math.floor(rnd() * 54);
      const t = Math.floor((rnd() - 0.4) * 16);
      ctx.fillStyle = `rgb(${v + t},${v + 2},${v + 4 - Math.floor(t * 0.3)})`;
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
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const shade = 0.78 + Math.max(0, nz) * 0.30 + ((iv * 3 + iu) % 3 - 1) * 0.04;
      const col = [colBase[0] * shade, colBase[1] * shade, colBase[2] * shade];
      pushQuad(bucket, a, b, c, d, [nx, ny, nz], [0, 0], [1, 0], [1, 1], [0, 1], col);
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

export function buildLakesideV3(viewer, spec, sampler, terrainGroup = null) {
  const rnd = mulberry32((spec.seed || 20261207) ^ 0x91e3a7);
  const group = new THREE.Group();
  group.name = 'lake-city-lakeside-v3';
  const geometries = [];
  const materials = [];
  const textures = [];
  const v3Plants = [];
  const pointLights = []; // { light, role }
  const bobbingBoats = []; // { mesh, baseY, ph, amp }
  const animatedJets = []; // fountain spray meshes

  const stoneTex = viewer.synth?.make('stone', { base: '#e8e2d6', alt: '#c4bcb0', seed: 112 });
  const stuccoTex = viewer.synth?.make('render', { base: '#faf8f3', alt: '#eae4d8', seed: 121 });
  const woodTex = viewer.synth?.make('wood', { base: '#7d5434', alt: '#54351e', seed: 133 });
  const sycBarkTex = makeSycamoreBarkTex();
  const sycLeafTex = makeSycamoreLeafSprayTex();
  const wetCobbleTex = makeWetCobbleTex();
  const dryStoneTex = makeDryStoneWallTex();
  for (const t of [sycBarkTex, sycLeafTex, wetCobbleTex, dryStoneTex]) if (t) textures.push(t);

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
  const cIvory = rgb('#f7f4ec');
  const cWW = rgb('#fbfaf7');
  const cLime = rgb('#e5dfd2');
  const cLimeWarm = rgb('#dcd2bf');
  const cDry = rgb('#8a9096');
  const cDryDk = rgb('#60666c');
  const cCobble = rgb('#9ea4ac');
  const cSlateStep = rgb('#324052');
  const cRoofSl = rgb('#38424d');
  const cRoofSlDk = rgb('#2b343e');
  const cTimber = rgb('#6b482c');
  const cTimberDk = rgb('#3e2918');
  const cTimberWeath = rgb('#8a725a');
  const cIron = rgb('#22262b');
  const cBrass = rgb('#cfa44c');
  const cChrome = rgb('#e2e9ef');
  const cBronze = rgb('#313e38');
  const cSage = rgb('#5d7b63');
  const cCreamFab = rgb('#f4ede0');
  const cTaupeFab = rgb('#a99f91');
  const cBlkGloss = rgb('#1d2024');
  const cFlame = rgb('#ffd484');
  const cStepAmber = rgb('#ffa63c');
  const cLeafDk = rgb('#235420');
  const cLeafMid = rgb('#347329');
  const cLeafLt = rgb('#4e9434');
  const cSpruceA = rgb('#0c2114');
  const cSpruceB = rgb('#12301d');
  const cWinBase = rgb('#ffe1a6');

  // Shared fine micro-floret botanical spray helper (dense lush petals, low-poly GPU-friendly spheres!)
  const addFloralCluster = (cx, cy, cz, rx, ry, rz, palette, count = 6, withLeaves = true) => {
    const n = Math.min(14, Math.round(count * 1.25));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rnd() * 0.9;
      const d = 0.14 + rnd() * 0.92;
      const fx = cx + Math.cos(a) * rx * d;
      const fy = cy + Math.sin(a) * ry * d;
      const fz = cz + (rnd() - 0.45) * rz;
      if (withLeaves && k % 2 === 0) {
        addSphere(B.foliage, fx, fy, fz - 0.04, 0.105 + rnd() * 0.046, 0.105 + rnd() * 0.046, 0.078, 4, 2,
          k % 4 === 0 ? cLeafDk : cLeafMid);
      }
      const cPick = palette[Math.floor(rnd() * palette.length)];
      const shade = 0.84 + rnd() * 0.24;
      const scCol = [Math.min(1, cPick[0] * shade), Math.min(1, cPick[1] * shade), Math.min(1, cPick[2] * shade)];
      const rF = 0.056 + rnd() * 0.036;
      addSphere(B.flower, fx + (rnd() - 0.5) * 0.06, fy + (rnd() - 0.5) * 0.06, fz + 0.025,
        rF, rF * (0.85 + rnd() * 0.3), rF * 0.78, 4, 2, scCol);
    }
  };

  // Shared cascading lilac-purple Wisteria raceme curtain helper (Photo 9!)
  const cWistA = rgb('#6e44d8');
  const cWistB = rgb('#9c74ff');
  const cWistC = rgb('#cbb6ff');
  const cWistD = rgb('#e2d6ff');
  const addWisteriaCurtain = (x0, y0, x1, y1, zTop, count, maxDrop, outNx, outNy) => {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.25 + rnd() * 0.5) / count;
      const bx = x0 + (x1 - x0) * t + outNx * (0.14 + rnd() * 0.16);
      const by = y0 + (y1 - y0) * t + outNy * (0.14 + rnd() * 0.16);
      const drop = maxDrop * (0.45 + rnd() * 0.62);
      // Leafy emerald canopy knot at top of vine
      addSphere(B.foliage, bx - outNx * 0.05, by - outNy * 0.05, zTop + 0.12 - rnd() * 0.25,
        0.26 + rnd() * 0.14, 0.24 + rnd() * 0.14, 0.19 + rnd() * 0.10, 4, 3, i % 2 === 0 ? cLeafMid : cLeafDk);
      if (i % 3 === 0) {
        addBeam(B.timber, [bx - outNx * 0.08, by - outNy * 0.08, zTop + 0.2],
          [bx - outNx * 0.06, by - outNy * 0.06, zTop - drop * 0.65], 0.025, cTimberDk, 5);
      }
      // Tapered vertical hanging panicle of overlapping lilac florets!
      const nodes = Math.max(4, Math.round(drop / 0.30));
      for (let n = 0; n < nodes; n++) {
        const f = n / Math.max(1, nodes - 1);
        const r = (0.175 - f * 0.09) * (0.85 + rnd() * 0.35);
        const swayX = Math.sin(i * 1.9 + n * 0.6) * 0.06;
        const swayY = Math.cos(i * 2.3 + n * 0.5) * 0.06;
        const col = f < 0.25 ? cWistA : f < 0.58 ? cWistB : f < 0.84 ? cWistC : cWistD;
        addSphere(B.wisteria, bx + swayX, by + swayY, zTop - n * (drop / nodes), r, r, r * 1.35, 4, 2, col);
      }
    }
  };

  // Helper: Belle Époque white Swiss lakeside townhouse / villa (Photos 9 & 10!)
  const addBelleEpoqueVilla = (cx, cy, zBase, w, d, eavesH, ridgeH, yaw, {
    wisteriaFront = false, wisteriaEast = false, shutters = cSage, cafeAwning = false,
  } = {}) => {
    const f = new Frame2D(cx, cy, zBase, yaw);
    const hw = w * 0.5, hd = d * 0.5;
    // Dressed limestone ground-floor rusticated base + submerged plinth skirt
    f.box(B.limestone, -hw - 0.12, -hd - 0.12, -2.6, hw + 0.12, hd + 0.12, 0.45, cLimeWarm, 2.2, 0.80);
    // Main crisp ivory-white Belle Époque facade
    f.box(B.stucco, -hw, -hd, 0.45, hw, hd, eavesH, cIvory, 2.6, 0.90);
    // Horizontal moulded limestone floor string courses & top cornice
    for (const sz of [3.25, 6.25, eavesH - 0.18]) {
      if (sz < eavesH) {
        f.box(B.limestone, -hw - 0.14, -hd - 0.14, sz, hw + 0.14, hd + 0.14, sz + 0.22, cLime, 2.0);
      }
    }
    // Corner quoined limestone pilasters
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        f.box(B.limestone, sx * hw - 0.28, sy * hd - 0.28, 0.45, sx * hw + 0.28, sy * hd + 0.28, eavesH, cLime, 1.6);
      }
    }
    // Steep dark blue-slate Swiss hipped-gable roof + eaves overhang + dormers + chimney
    f.gableRoof(B.roofSlate, -hw - 0.85, hw + 0.85, -hd - 0.85, hd + 0.85, eavesH - 0.15, ridgeH, cRoofSl, 1.8);
    f.gableWall(B.stucco, -hw, -hd, hd, eavesH - 0.05, ridgeH - 0.15, false, cIvory);
    f.gableWall(B.stucco, hw, -hd, hd, eavesH - 0.05, ridgeH - 0.15, true, cIvory);
    // 2 charming slate dormer windows on front slope (-V faces south when yaw=0!)
    for (const du of [-hw * 0.46, hw * 0.46]) {
      f.box(B.stucco, du - 0.85, -hd * 0.72, eavesH + 0.25, du + 0.85, -hd * 0.22, eavesH + 1.95, cIvory);
      f.gableRoof(B.roofSlate, du - 1.05, du + 1.05, -hd * 0.92, -hd * 0.14, eavesH + 1.85, eavesH + 2.75, cRoofSlDk, 1.2);
      f.box(B.winGlow, du - 0.48, -hd * 0.75, eavesH + 0.55, du + 0.48, -hd * 0.68, eavesH + 1.65, cWinBase);
    }
    // Stone chimney
    f.box(B.limestone, hw * 0.48, hd * 0.12, eavesH + 0.8, hw * 0.48 + 0.85, hd * 0.12 + 0.85, ridgeH + 1.15, cLimeWarm);
    f.box(B.roofSlate, hw * 0.42, hd * 0.06, ridgeH + 1.15, hw * 0.48 + 0.91, hd * 0.12 + 0.91, ridgeH + 1.32, cRoofSlDk);

    // Tall shuttered French windows + delicate black iron Juliet balconies on front (-V) & back (+V)
    const floors = eavesH > 8.0 ? [1.15, 4.05, 6.85] : [1.15, 4.05];
    const nCols = w > 10 ? 4 : 3;
    for (const vs of [-1, 1]) {
      const wy = vs * (hd + 0.03);
      for (let fl = 0; fl < floors.length; fl++) {
        const z0 = floors[fl];
        const wh = fl === 0 ? 1.78 : 1.72;
        for (let ci = 0; ci < nCols; ci++) {
          const u = -hw + 1.75 + (ci / Math.max(1, nCols - 1)) * (w - 3.5);
          // Limestone surround
          f.box(B.limestone, u - 0.64, wy - 0.06, z0 - 0.12, u + 0.64, wy + 0.06, z0 + wh + 0.14, cLime);
          // Window glass pane
          f.box(B.winGlow, u - 0.52, wy - 0.08, z0, u + 0.52, wy + 0.08, z0 + wh, cWinBase);
          // Crisp sage-green louvered shutters flanking left & right!
          f.box(B.shutter, u - 1.02, wy - 0.09, z0 + 0.02, u - 0.56, wy + 0.09, z0 + wh - 0.02, shutters, 0.8);
          f.box(B.shutter, u + 0.56, wy - 0.09, z0 + 0.02, u + 1.02, wy + 0.09, z0 + wh - 0.02, shutters, 0.8);
          // Upper-floor black wrought-iron Juliet balcony rail
          if (fl >= 1) {
            const by = vs * (hd + 0.26);
            f.box(B.iron, u - 0.68, by - 0.03, z0 + 0.72, u + 0.68, by + 0.03, z0 + 0.77, cIron);
            f.box(B.iron, u - 0.68, by - 0.03, z0 + 0.04, u + 0.68, by + 0.03, z0 + 0.09, cIron);
            for (let b = -3; b <= 3; b++) {
              f.box(B.iron, u + b * 0.20 - 0.018, by - 0.02, z0 + 0.05, u + b * 0.20 + 0.018, by + 0.02, z0 + 0.75, cIron);
            }
          }
        }
      }
    }
    // Side windows (+U and -U faces!)
    for (const us of [-1, 1]) {
      const wx = us * (hw + 0.03);
      for (let fl = 0; fl < floors.length; fl++) {
        const z0 = floors[fl];
        for (const v of [-hd * 0.42, hd * 0.42]) {
          f.box(B.winGlow, wx - 0.08, v - 0.48, z0, wx + 0.08, v + 0.48, z0 + 1.62, cWinBase);
          f.box(B.shutter, wx - 0.09, v - 0.90, z0 + 0.02, wx + 0.09, v - 0.52, z0 + 1.60, shutters);
          f.box(B.shutter, wx - 0.09, v + 0.52, z0 + 0.02, wx + 0.09, v + 0.90, z0 + 1.60, shutters);
        }
      }
    }
    if (cafeAwning) {
      // Charming angled cream canvas café awning across ground floor front (-V)!
      const p0 = f.pt(-hw + 0.6, -hd - 0.05, 3.05);
      const p1 = f.pt(hw - 0.6, -hd - 0.05, 3.05);
      const p2 = f.pt(hw - 0.6, -hd - 1.95, 2.38);
      const p3 = f.pt(-hw + 0.6, -hd - 1.95, 2.38);
      pushQuad(B.fabric, p0, p1, p2, p3, [Math.sin(yaw) * 0.35, -Math.cos(yaw) * 0.35, 0.92],
        [0, 0], [4, 0], [4, 1], [0, 1], cCreamFab);
    }
    if (wisteriaFront) {
      const nOut = [Math.sin(yaw), -Math.cos(yaw)];
      // Upper eaves cascade + lush mid-band cascade + ground trellis floral drapes!
      const lTop = f.pt(-hw - 0.15, -hd - 0.08, eavesH - 0.05);
      const rTop = f.pt(hw + 0.15, -hd - 0.08, eavesH - 0.05);
      addWisteriaCurtain(lTop[0], lTop[1], rTop[0], rTop[1], lTop[2], 32, 3.15, nOut[0], nOut[1]);
      const lMid = f.pt(-hw - 0.12, -hd - 0.10, 6.28);
      const rMid = f.pt(hw + 0.12, -hd - 0.10, 6.28);
      addWisteriaCurtain(lMid[0], lMid[1], rMid[0], rMid[1], lMid[2], 26, 2.55, nOut[0], nOut[1]);
      const lLow = f.pt(-hw + 0.1, -hd - 0.12, 3.40);
      const rLow = f.pt(hw - 0.1, -hd - 0.12, 3.40);
      addWisteriaCurtain(lLow[0], lLow[1], rLow[0], rLow[1], lLow[2], 22, 2.15, nOut[0], nOut[1]);
    }
    if (wisteriaEast) {
      const nOut = [Math.cos(yaw), Math.sin(yaw)];
      const a = f.pt(hw + 0.08, -hd - 0.05, eavesH - 0.05);
      const b = f.pt(hw + 0.08, hd - 0.6, eavesH - 0.05);
      addWisteriaCurtain(a[0], a[1], b[0], b[1], a[2], 20, 2.95, nOut[0], nOut[1]);
      const a2 = f.pt(hw + 0.10, -hd - 0.05, 5.95);
      const b2 = f.pt(hw + 0.10, hd * 0.6, 5.95);
      addWisteriaCurtain(a2[0], a2[1], b2[0], b2[1], a2[2], 16, 2.45, nOut[0], nOut[1]);
    }
    addRotBox(obsB, cx, cy, zBase + 3.0, w + 0.6, d + 0.6, 6.0, yaw);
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

  // Helper: Sculpted Pollarded London Plane Tree (Photo 10 Interlaken riverbank!)
  const addPollardedPlane = (x, y, zBase, h = 3.8, crownR = 2.05) => {
    addCyl(B.bark, x, y, zBase - 0.2, zBase + h, 0.24, 0.19, 10, rgb('#d6d4be'), 1.2);
    // Characteristic gnarled pollard knuckle head + 5 short stubby radiating limbs
    addSphere(B.bark, x, y, zBase + h + 0.06, 0.34, 0.34, 0.26, 8, 6, rgb('#c8c5ab'));
    const bDirs = [0, 1.26, 2.51, 3.77, 5.03];
    for (let i = 0; i < bDirs.length; i++) {
      const a = bDirs[i] + (rnd() - 0.5) * 0.25;
      const bx = x + Math.cos(a) * crownR * 0.58;
      const by = y + Math.sin(a) * crownR * 0.58;
      const bz = zBase + h + 0.68 + rnd() * 0.42;
      addBeam(B.bark, [x, y, zBase + h + 0.05], [bx, by, bz], 0.085, rgb('#c6c2a8'), 6);
      for (let k = 0; k < 5; k++) {
        const ka = a + (k - 2) * 0.45 + rnd() * 0.2;
        const kr = 0.52 + rnd() * 0.45;
        addSphere(B.foliage,
          bx + Math.cos(ka) * kr * 0.55, by + Math.sin(ka) * kr * 0.55, bz + 0.35 + rnd() * 0.55,
          kr, kr * 0.92, kr * 0.72, 7, 5,
          k % 3 === 0 ? cLeafLt : k % 2 === 0 ? cLeafMid : cLeafDk);
      }
    }
    addSphere(B.foliage, x, y, zBase + h + 1.55, crownR * 0.58, crownR * 0.58, crownR * 0.44, 8, 6, cLeafLt);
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
    // 3 graceful stone segmental arches spanning the milky-turquoise Aare!
    bf.arch(B.limestone, -hs + 1.2, -5.2, -hw - 0.14, hw + 0.14, -0.05, 1.28, 1.58, 12, cLimeWarm, 1.8);
    bf.arch(B.limestone, -4.1, 4.1, -hw - 0.14, hw + 0.14, 0.08, 1.44, 1.68, 12, cLime, 1.8);
    bf.arch(B.limestone, 5.2, hs - 1.2, -hw - 0.14, hw + 0.14, -0.05, 1.28, 1.58, 12, cLimeWarm, 1.8);

    // Subtle gracefully crowned wet glistening charcoal cobblestone bridge deck!
    const segs = 16;
    const deckZ = (u) => 1.54 + Math.cos((u / hs) * Math.PI * 0.5) * 0.32;
    for (let i = 0; i < segs; i++) {
      const u0 = -hs + (i / segs) * hs * 2;
      const u1 = -hs + ((i + 1) / segs) * hs * 2;
      const um = (u0 + u1) * 0.5;
      const zt = deckZ(um);
      bf.box(B.cobble, u0, -hw, zt - 0.24, u1 + 0.04, hw, zt, cCobble, 2.2);
      bf.box(B.limestone, u0, -hw - 0.26, zt - 0.32, u1 + 0.04, -hw + 0.16, zt + 0.28, cLime, 1.6);
      bf.box(B.limestone, u0, hw - 0.16, zt - 0.32, u1 + 0.04, hw + 0.26, zt + 0.28, cLime, 1.6);
      pushWalkFrameQuad(walkB, bf, u0, -hw + 0.18, u1, hw - 0.18, zt);
    }
    // Gently sloped wet cobble approach ramps onto both north & south riverside quays!
    for (const endSign of [-1, 1]) {
      for (let s = 0; s < 5; s++) {
        const u0 = endSign * (hs + s * 0.88);
        const u1 = endSign * (hs + (s + 1) * 0.88);
        const zt = 1.52 - (s + 0.5) * 0.15;
        bf.box(B.cobble, Math.min(u0, u1), -hw - 0.1, -0.4, Math.max(u0, u1) + 0.04, hw + 0.1, zt, cCobble, 2.2);
        pushWalkFrameQuad(walkB, bf, Math.min(u0, u1), -hw, Math.max(u0, u1), hw, zt);
      }
    }
    // Wrought-iron balustrades & OVERFLOWING END-TO-END RAINBOW FLOWER CASCADES (Photo 9!)
    const rainbowPal = [
      rgb('#e01a38'), rgb('#f0387c'), rgb('#ff74aa'), rgb('#fff9f6'),
      rgb('#7d32e0'), rgb('#b47cff'), rgb('#ffba1a'), rgb('#ff621c'),
      rgb('#ff4488'), rgb('#ffffff'),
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
        // Dark timber flower troughs stuffed to bursting with trailing rainbow blooms!
        bf.box(B.timber, u0 + 0.04, rv + side * 0.22 - 0.18, zt + 0.56, u1 - 0.04, rv + side * 0.22 + 0.18, zt + 0.94, cTimberDk);
      }
      // Dense continuous multi-tier floral cascade along the entire 28 m length (top crown + draping apron!)
      for (let u = -hs + 0.35; u <= hs - 0.35; u += 0.62) {
        const zt = deckZ(u);
        // Pick a rich localized sub-palette of 3 colors sweeping harmoniously like planted flower boxes!
        const sec = Math.floor((u + hs) / 2.2) % rainbowPal.length;
        const subPal = [
          rainbowPal[sec],
          rainbowPal[(sec + 1) % rainbowPal.length],
          rainbowPal[(sec + 3) % rainbowPal.length],
          rgb('#fff8f4'),
        ];
        const topP = bf.pt(u, rv + side * 0.18, zt + 1.08);
        addFloralCluster(topP[0], topP[1], topP[2], 0.36, 0.34, 0.26, subPal, 5, true);
        // Cascading outer side waterfall of blooms draping slightly below curb edge!
        const drapeP = bf.pt(u + (rnd() - 0.5) * 0.2, rv + side * 0.44, zt + 0.72 - rnd() * 0.34);
        addFloralCluster(drapeP[0], drapeP[1], drapeP[2], 0.30, 0.28, 0.38, subPal, 4, true);
      }
      // Tall vintage black iron streetlamps mounted on the central piers!
      for (const lu of [-4.7, 4.7]) {
        const lp = bf.pt(lu, rv + side * 0.18, deckZ(lu) + 0.18);
        addVintageLamp(lp[0], lp[1], lp[2], 3.35, side < 0, 'wisteria');
      }
    }

    // ---- Vintage Black-and-Cream 4-Wheeled Horse-Drawn Carriage + Chestnut Bay Horse (Photo 9!) ----
    const czBase = deckZ(0.2);
    const cf = new Frame2D(-139.0, -75.6, -0.45 + czBase, Math.PI * 0.5);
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
    // Sculpted glossy chestnut-bay European carriage horse (u = 1.6..3.45, planted solidly on deck!)
    const cBay = rgb('#6c381c');
    const cBayDk = rgb('#24150d');
    const cHoof = rgb('#1b1816');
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
    // North riverside dressed stone quay supporting the iconic Wisteria Villa (right beside bridge!)
    addBox(B.dryStone, -144.8, -62.4, -2.8, -130.4, -46.8, 0.28, cDry, 1.6, 0.72);
    addBox(B.cobble, -144.6, -62.2, 0.26, -130.6, -47.0, 0.36, cCobble, 2.0);
    addBox(B.limestone, -145.0, -62.6, 0.20, -130.2, -62.0, 0.42, cLime);
    addBox(B.limestone, -130.8, -62.6, 0.20, -130.2, -46.6, 0.42, cLime);
    pushWalkQuad(walkB, [-144.4, -62.0, 0.36], [-130.8, -62.0, 0.36], [-130.8, -57.8, 0.36], [-144.4, -57.8, 0.36]);
    // 3-storey white Belle Époque Villa completely drenched in cascading lilac-purple Wisteria!
    addBelleEpoqueVilla(-137.4, -53.2, 0.36, 11.4, 8.6, 9.15, 12.65, -0.06, {
      wisteriaFront: true, wisteriaEast: true, shutters: cSage,
    });
    // Low wrought-iron railing & flower planters along north riverside quay corner
    addFloralCluster(-132.2, -61.4, 0.68, 0.65, 0.55, 0.42, [cWistB, cWistC, rgb('#ff6aa4'), rgb('#fffaf6')], 10, true);
    addVintageLamp(-131.6, -61.5, 0.36, 3.25, true, 'wisteria');

    // South bank glistening wet cobblestone riverside café quay + 3 cream patio café umbrellas!
    addBox(B.dryStone, -146.5, -104.5, -2.8, -126.2, -88.6, 0.32, cDry, 1.6, 0.72);
    addBox(B.cobble, -146.3, -104.3, 0.30, -126.4, -88.8, 0.42, cCobble, 2.0);
    addBox(B.limestone, -146.7, -89.1, 0.26, -126.0, -88.4, 0.48, cLime);
    addBox(B.limestone, -126.6, -104.7, 0.26, -126.0, -88.4, 0.48, cLime);
    pushWalkQuad(walkB, [-146.0, -104.0, 0.42], [-126.6, -104.0, 0.42], [-126.6, -89.0, 0.42], [-146.0, -89.0, 0.42]);
    // Café townhouse facing north (+Y) overlooking Ponte dei Fiori & turquoise Aare!
    addBelleEpoqueVilla(-133.4, -100.2, 0.42, 10.2, 7.2, 6.85, 9.85, Math.PI + 0.08, {
      wisteriaFront: true, shutters: cSage, cafeAwning: true,
    });
    // 3 cream outdoor patio café umbrellas + bistro tables & chairs on glistening wet cobbles!
    for (const [ux, uy] of [[-129.4, -91.6], [-133.6, -92.1], [-143.2, -92.2]]) {
      addCyl(B.timber, ux, uy, 0.42, 2.75, 0.036, 0.03, 7, cTimberDk);
      addCyl(B.fabric, ux, uy, 2.34, 2.86, 1.52, 0.07, 10, cCreamFab);
      // Warm bistro table underneath
      addCyl(B.iron, ux, uy, 0.42, 1.14, 0.04, 0.04, 6, cIron);
      addCyl(B.limestone, ux, uy, 1.14, 1.19, 0.56, 0.56, 12, cWW);
      addSphere(B.lampGlow, ux, uy, 1.28, 0.06, 0.06, 0.08, 6, 4, cFlame); // tiny warm table candle!
      for (const a of [0.4, 2.4, 4.4]) {
        addCyl(B.iron, ux + Math.cos(a) * 0.78, uy + Math.sin(a) * 0.78, 0.42, 0.86, 0.20, 0.19, 7, cIron);
      }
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
      const eastPal = [rgb('#7c2ee0'), rgb('#d6248e'), rgb('#ff74ba'), rgb('#b878ff'), rgb('#fff5fa')];
      for (const side of [-1, 1]) {
        const rv = side * (hw + 0.12);
        for (let u = -hs + 1.0; u <= hs - 1.0; u += 0.85) {
          const fp = ef.pt(u, rv, 2.74);
          addFloralCluster(fp[0], fp[1], fp[2], 0.36, 0.32, 0.28, eastPal, 4, true);
        }
      }
    }
    // 2 Crisp white Belle Époque Swiss lakeside townhouses facing East Aare Reach + pollarded planes!
    for (const [tx, ty, yaw, wis] of [[146.5, -39.5, Math.PI * 0.5, false], [146.5, -23.5, Math.PI * 0.5, true]]) {
      const gz = sampler.landHeight(tx, ty);
      addBelleEpoqueVilla(tx, ty, gz, 10.6, 8.0, 8.6, 11.9, yaw, {
        wisteriaFront: wis, shutters: rgb('#4d6858'),
      });
    }
    for (const [px, py] of [[153.2, -45.5], [154.0, -32.0], [154.6, -18.5], [178.0, -41.5], [180.5, -27.5]]) {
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
    // Lower grand turquoise reflecting basin (rIn = 4.60, rOut = 5.20)
    addCyl(B.limestone, fx, fy, fz - 0.05, fz + 0.12, 4.65, 4.65, 28, rgb('#9adbd6'), 1.8);
    addHollowCurbRing(fx, fy, fz + 0.02, fz + 0.56, 4.60, 5.20, 28, cLimeWarm, cWW);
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
      transparent: true, opacity: 0.46, roughness: 0.08, depthWrite: false, side: THREE.DoubleSide,
    });
    const veilMat = new THREE.MeshPhysicalMaterial({
      color: '#e2fcfc', emissive: new THREE.Color('#7edede'), emissiveIntensity: 0.16,
      transparent: true, opacity: 0.28, roughness: 0.06, depthWrite: false, side: THREE.DoubleSide,
    });
    materials.push(sprayMat, veilMat);
    const mainJetGeo = new THREE.CylinderGeometry(0.028, 0.056, 1.85, 10, 1, true);
    geometries.push(mainJetGeo);
    const mainJet = new THREE.Mesh(mainJetGeo, sprayMat);
    mainJet.position.copy(s2t(upPt[0], upPt[1], fz + 2.55));
    mainJet.name = 'vlc-v3-fountain-jet';
    group.add(mainJet);
    animatedJets.push(mainJet);
    // Feathery arching crown of 7 fine translucent water streams anchored strictly nozzle -> upper basin water!
    for (let k = 0; k < 7; k++) {
      const ka = (k / 7) * Math.PI * 2;
      const cPts = [];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const rad = t * (0.95 + (k % 2) * 0.28);
        const h = fz + 1.66 + Math.sin(t * Math.PI) * (1.38 + (k % 2) * 0.24) - t * 0.56;
        cPts.push(s2t(upPt[0] + Math.cos(ka) * rad, upPt[1] + Math.sin(ka) * rad, h));
      }
      const cg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cPts), 14, 0.018, 5, false);
      geometries.push(cg);
      const cm = new THREE.Mesh(cg, sprayMat);
      group.add(cm);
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
    // 6 delicate arching perimeter spray jets inside lower basin
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * Math.PI * 2 + 0.3;
      const arcPts = [];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const r = 4.32 - t * 1.68;
        const z = fz + 0.48 + Math.sin(t * Math.PI) * 1.12 + t * 0.45;
        arcPts.push(s2t(fx + Math.cos(a) * r, fy + Math.sin(a) * r, z));
      }
      const ag = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 12, 0.020, 5, false);
      geometries.push(ag);
      const am = new THREE.Mesh(ag, sprayMat);
      group.add(am);
    }

    // Low curved stacked-slate dry-stone garden wall overflowing w/ blazing tangerine & magenta wildflowers!
    const wildPal = [
      rgb('#ff680c'), rgb('#ff8e1a'), rgb('#ffb82c'), rgb('#ff5408'),
      rgb('#d41aa8'), rgb('#8634dc'), rgb('#ff56c2'), rgb('#f0387c'),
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
        addRotBox(B.dryStone, wx, wy, fz + 0.58, segL + 0.02, 0.66, 0.08, a + Math.PI * 0.5, rgb('#9ba2a8'), 0.9);
        // Blazing tangerine-orange & vibrant magenta-violet wildflower pillow spilling over wall!
        const pal = i % 3 === 0 ? wildPal.slice(4) : i % 3 === 1 ? wildPal.slice(0, 4) : wildPal;
        addFloralCluster(wx + Math.cos(a) * 0.15, wy + Math.sin(a) * 0.15, fz + 0.78, 0.54, 0.50, 0.36, pal, 7, true);
        addFloralCluster(wx - Math.cos(a) * 0.28, wy - Math.sin(a) * 0.28, fz + 0.52, 0.38, 0.38, 0.28, pal, 4, true);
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
    const segs = 7;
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
      color: '#d8f49a',
      emissive: new THREE.Color('#356a12'),
      emissiveIntensity: 0.24,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.58,
      metalness: 0.0,
    });
    materials.push(sprayMat);
    const frondMatrices = [];
    const frondColors = [];
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const leafTints = ['#9be038', '#68b622', '#4c941c', '#b4ea4e', '#3c7c18'];

    const boughs = [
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
    group.add(sycInst);

    // Narrow pale Lake Como pebble waterline strip along Surya Sarovar's north shore (exact binary search!)
    const cPebA = rgb('#e4ded2'), cPebB = rgb('#cfc8ba'), cPebC = rgb('#b2aca0');
    for (const [xStart, xEnd] of [[-155, -50], [28, 118]]) {
      for (let x = xStart; x <= xEnd; x += 2.6) {
        const hit = findShoreCrossing(sampler, x, -238, x, -182);
        if (!hit) continue;
        const [hx, hy] = hit;
        addRotBox(B.pebble, hx, hy + 0.65, wz + 0.04, 2.9, 2.4, 0.24, (rnd() - 0.5) * 0.16, cPebA, 1.4);
        for (let p = 0; p < 3; p++) {
          const px = hx + (rnd() - 0.5) * 2.4;
          const py = hy + (rnd() - 0.25) * 1.8;
          addSphere(B.pebble, px, py, wz + 0.10, 0.14 + rnd() * 0.16, 0.12 + rnd() * 0.14, 0.08 + rnd() * 0.06, 6, 4,
            p === 0 ? cPebB : cPebC);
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
    const petuniaWhite = [rgb('#ffffff'), rgb('#f5f8ff'), rgb('#eef2ff')];
    const petuniaViolet = [rgb('#5418d4'), rgb('#742ef2'), rgb('#9252ff'), rgb('#4210aa'), rgb('#843ae8')];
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
  // H. MENAGGIO PASTEL TERRACOTTA BAY VILLAGES, 2 FLOATING SAILBOAT MARINAS
  //    (14 Crisp White Moored Sailboats!) & DISTANT HILLSIDE CHALET HAMLETS
  //    (Photos 1, 5, 6, 7, 12–14!)
  // =========================================================================
  {
    const pastelWalls = [
      rgb('#ecc47a'), rgb('#e8aa84'), rgb('#e09278'), rgb('#f2eadc'),
      rgb('#e4b2aa'), rgb('#f0e0a6'), rgb('#ead5b6'), rgb('#d8b896'),
    ];
    const terraRoofs = [rgb('#b85230'), rgb('#c9603a'), rgb('#a34728'), rgb('#9e5234')];

    const addPastelBayHouse = (x, y, zBase, w, d, h, yaw, seed, chaletMix = false) => {
      const rL = mulberry32(seed);
      const wallCol = pastelWalls[Math.floor(rL() * pastelWalls.length)];
      const roofCol = chaletMix ? cTimberDk : terraRoofs[Math.floor(rL() * terraRoofs.length)];
      const f = new Frame2D(x, y, zBase, yaw);
      const hw = w * 0.5, hd = d * 0.5;
      f.box(B.limestone, -hw - 0.14, -hd - 0.14, -2.8, hw + 0.14, hd + 0.14, 0.42, cLimeWarm);
      if (chaletMix) {
        f.box(B.stucco, -hw, -hd, 0.42, hw, hd, h * 0.46, cIvory, 2.4, 0.88);
        f.box(B.timber, -hw - 0.1, -hd - 0.1, h * 0.46, hw + 0.1, hd + 0.1, h, cTimber, 2.0, 0.86);
      } else {
        f.box(B.stucco, -hw, -hd, 0.42, hw, hd, h, wallCol, 2.8, 0.88);
        f.box(B.limestone, -hw - 0.1, -hd - 0.1, h - 0.16, hw + 0.1, hd + 0.1, h + 0.02, cLime);
      }
      const ov = chaletMix ? 0.95 : 0.62;
      f.gableRoof(B.roofTerra, -hw - ov, hw + ov, -hd - ov, hd + ov, h - 0.10, h + 1.85 + rL() * 0.8, roofCol, 1.8);
      f.gableWall(chaletMix ? B.timber : B.stucco, -hw, -hd, hd, h - 0.04, h + 1.80, false, chaletMix ? cTimber : wallCol);
      f.gableWall(chaletMix ? B.timber : B.stucco, hw, -hd, hd, h - 0.04, h + 1.80, true, chaletMix ? cTimber : wallCol);
      // Subtle chimney & lake-facing shuttered windows + occasional Juliet balcony
      f.box(B.limestone, hw * 0.42, 0, h + 0.6, hw * 0.42 + 0.52, 0.52, h + 2.6, cLimeWarm);
      for (const flZ of h > 6.2 ? [1.45, 3.85, 5.95] : [1.45, 3.75]) {
        if (flZ + 1.1 > h) continue;
        for (const u of [-hw * 0.54, 0, hw * 0.54]) {
          f.box(B.winGlow, u - 0.36, -hd - 0.06, flZ, u + 0.36, -hd + 0.06, flZ + 1.08, cWinBase);
          f.box(B.shutter, u - 0.62, -hd - 0.07, flZ + 0.02, u - 0.38, -hd + 0.05, flZ + 1.06, cSage);
          f.box(B.shutter, u + 0.38, -hd - 0.07, flZ + 0.02, u + 0.62, -hd + 0.05, flZ + 1.06, cSage);
        }
      }
    };

    // 1. East shore of Lago Brienz · Bhojtal (organic clustered Menaggio pastel bay village + cypresses!)
    let houseIdx = 0;
    const brienzYs = [-146, -137, -128, -110, -101, -92, -62, -52, -43, -34, -8, 2, 12, 24, 34];
    for (const y of brienzYs) {
      const hit = findShoreCrossing(sampler, 260, y, 362, y);
      if (!hit) continue;
      const hx = hit[0] + 6.2 + (houseIdx % 3) * 3.4;
      const hy = hit[1];
      const hz = Math.max(-0.55, sampler.landHeight(hx, hy));
      addPastelBayHouse(hx, hy, hz, 7.2 + (houseIdx % 3) * 1.4, 5.8, 4.6 + (houseIdx % 3) * 1.5, -Math.PI * 0.5 + (houseIdx % 3 - 1) * 0.08, 6100 + houseIdx, houseIdx % 4 === 0);
      if (houseIdx % 2 === 0) v3Plants.push({ species: houseIdx % 4 === 0 ? 'italian_cypress' : 'tree_shade', x: hx - 2.2, y: hy + 4.8, scale: 0.92 });
      houseIdx++;
    }
    // 2. West shore of Lago Thun organic clustered Swiss-Italian bay village!
    const thunYs = [-156, -146, -124, -114, -105, -72, -62, -52, -28, -18, 4, 15];
    for (const y of thunYs) {
      const hit = findShoreCrossing(sampler, -254, y, -362, y);
      if (!hit) continue;
      const hx = hit[0] - 6.6 - (houseIdx % 3) * 3.2;
      const hy = hit[1];
      const hz = Math.max(-0.55, sampler.landHeight(hx, hy));
      addPastelBayHouse(hx, hy, hz, 7.2 + (houseIdx % 2) * 1.5, 5.8, 4.5 + (houseIdx % 3) * 1.4, Math.PI * 0.5 + (houseIdx % 3 - 1) * 0.08, 6200 + houseIdx, houseIdx % 3 === 0);
      if (houseIdx % 2 === 0) v3Plants.push({ species: 'italian_cypress', x: hx + 2.4, y: hy + 4.6, scale: 0.95 });
      houseIdx++;
    }
    // 3. Far south shore of Surya Sarovar — charming clustered miniature Como hamlet villages nestled in trees!
    const suryaXs = [-166, -158, -150, -112, -104, -96, -54, -46, 56, 64, 72, 114, 122, 132];
    for (const x of suryaXs) {
      const hit = findShoreCrossing(sampler, x, -252, x, -335);
      if (!hit) continue;
      const hx = hit[0];
      const hy = hit[1] - 4.8 - (houseIdx % 3) * 2.8;
      const hz = Math.max(-0.45, sampler.landHeight(hx, hy));
      addPastelBayHouse(hx, hy, hz, 5.6 + (houseIdx % 3) * 1.1, 4.8, 3.6 + (houseIdx % 3) * 1.1, Math.PI + (houseIdx % 3 - 1) * 0.1, 6300 + houseIdx, houseIdx % 3 === 1);
      v3Plants.push({ species: houseIdx % 2 === 0 ? 'tree_shade' : 'italian_cypress', x: hx + 3.8, y: hy - 1.2, scale: 0.78 });
      houseIdx++;
    }

    // 4. ★ 2 Floating Wooden Sailboat Marinas (14 crisp white moored sailboats sharing 3 GPU materials!)
    const sbHullMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.22, metalness: 0.05 });
    const sbSailMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.72, metalness: 0.0 });
    const sbMastMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#dce4ec', roughness: 0.28, metalness: 0.72 });
    materials.push(sbHullMat, sbSailMat, sbMastMat);
    const addMooredSailboat = (bx, by, yaw, scale = 1.0, phase = 0) => {
      const bg = new THREE.Group();
      bg.name = 'vlc-v3-marina-sailboat';
      const hullB = makeBucket();
      const sailB = makeBucket();
      const mastB = makeBucket();
      const bf = new Frame2D(0, 0, 0, 0);
      const L = 3.2 * scale, W = 1.05 * scale;
      // Sleek tapered white hull + navy-blue boot stripe + teak cockpit
      bf.box(hullB, -L * 0.5, -W * 0.5, 0.0, L * 0.25, W * 0.5, 0.44 * scale, rgb('#fafbfd'));
      addBeam(hullB, [L * 0.25, 0, 0.22 * scale], [L * 0.65, 0, 0.34 * scale], W * 0.38, rgb('#fafbfd'), 6);
      bf.box(hullB, -L * 0.48, -W * 0.52, 0.08 * scale, L * 0.32, W * 0.52, 0.16 * scale, rgb('#1c3c6e'));
      bf.box(hullB, -L * 0.28, -W * 0.36, 0.44 * scale, L * 0.16, W * 0.36, 0.72 * scale, rgb('#f4f6fa')); // cabin roof
      // Slender white/aluminum mast + boom + furled sail bag!
      addCyl(mastB, 0.12 * scale, 0, 0.55 * scale, 5.4 * scale, 0.042 * scale, 0.022 * scale, 6, cChrome);
      addBeam(mastB, [0.12 * scale, 0, 1.38 * scale], [-L * 0.46, 0, 1.44 * scale], 0.045 * scale, rgb('#fafbfd'), 6);
      // Half-raised bright white triangular fluttering pennant / sail accent for aerial crispness!
      const pA = [0.06 * scale, 0, 1.46 * scale];
      const pB = [0.06 * scale, 0, 5.1 * scale];
      const pC = [-L * 0.42, 0.14 * scale, 1.50 * scale];
      pushTri(sailB, pA, pB, pC, [0, 1, 0], [0, 0], [0, 1], [1, 0], rgb('#ffffff'));
      pushTri(sailB, pA, pC, pB, [0, -1, 0], [0, 0], [1, 0], [0, 1], rgb('#f2f6fb'));
      for (const [b, m] of [
        [hullB, sbHullMat],
        [sailB, sbSailMat],
        [mastB, sbMastMat],
      ]) {
        const g = buildBucketGeo(b);
        geometries.push(g);
        const mesh = new THREE.Mesh(g, m);
        mesh.castShadow = true;
        bg.add(mesh);
      }
      const p = s2t(bx, by, wz - 0.04);
      bg.position.copy(p);
      bg.rotation.y = yaw;
      group.add(bg);
      bobbingBoats.push({ mesh: bg, baseY: p.y, ph: phase, amp: 0.042 });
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
    for (const [tx, ty, th, tr] of spruceCoords) addNordicSpruce(tx, ty, th, tr);
  }

  // ---- Build & Attach PBR Materials & Batched Meshes ----
  const cobbleMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    map: wetCobbleTex || stoneTex?.map || null,
    normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.48,
    metalness: 0.04,
    clearcoat: 0.25,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.15,
  });
  const slateStepMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: stoneTex?.map || null,
    normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.62,
    metalness: 0.04,
    envMapIntensity: 0.90,
  });
  const winMat = new THREE.MeshPhysicalMaterial({
    color: '#243a4c',
    emissive: new THREE.Color('#ffbe66'),
    emissiveIntensity: 0.04,
    roughness: 0.09,
    metalness: 0.36,
    clearcoat: 0.9,
    envMapIntensity: 1.8,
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
  const wisteriaMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.56,
    emissive: new THREE.Color('#3b1e78'),
    emissiveIntensity: 0.14,
  });
  const flowerMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.48,
    emissive: new THREE.Color('#28121c'),
    emissiveIntensity: 0.10,
  });

  const defs = [
    ['vlc-v3-stucco', B.stucco, new THREE.MeshStandardMaterial({
      vertexColors: true, map: stuccoTex?.map || null, normalMap: stuccoTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.32, 0.32), roughness: 0.80,
    }), true],
    ['vlc-v3-whitewash', B.whitewash, new THREE.MeshStandardMaterial({
      vertexColors: true, map: stuccoTex?.map || null, normalMap: stuccoTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.22, 0.22), roughness: 0.78,
    }), true],
    ['vlc-v3-limestone', B.limestone, new THREE.MeshStandardMaterial({
      vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.42, 0.42), roughness: 0.68,
    }), true],
    ['vlc-v3-drystone', B.dryStone, new THREE.MeshStandardMaterial({
      vertexColors: true, map: dryStoneTex || stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.85, 0.85), roughness: 0.88,
    }), true],
    ['vlc-v3-cobble', B.cobble, cobbleMat, true],
    ['vlc-v3-slate-steps', B.slate, slateStepMat, true],
    ['vlc-v3-granite', B.granite, new THREE.MeshStandardMaterial({
      vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.75, 0.75), roughness: 0.84, metalness: 0.04,
    }), true],
    ['vlc-v3-roof-slate', B.roofSlate, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.62, metalness: 0.08,
    }), true],
    ['vlc-v3-roof-terra', B.roofTerra, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.76, metalness: 0.02,
    }), true],
    ['vlc-v3-timber', B.timber, new THREE.MeshStandardMaterial({
      vertexColors: true, map: woodTex?.map || null, normalMap: woodTex?.normalMap || null,
      roughness: 0.72,
    }), true],
    ['vlc-v3-bark', B.bark, new THREE.MeshStandardMaterial({
      vertexColors: true, map: sycBarkTex || woodTex?.map || null, normalMap: woodTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.82,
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
      vertexColors: true, roughness: 0.64,
    }), true],
    ['vlc-v3-fabric', B.fabric, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.88, side: THREE.DoubleSide,
    }), true],
    ['vlc-v3-carriage', B.carriageBlk, new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.18, metalness: 0.22, clearcoat: 0.92, envMapIntensity: 1.6,
    }), true],
    ['vlc-v3-horse', B.horse, new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.45,
    }), true],
    ['vlc-v3-foliage', B.foliage, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.74, emissive: new THREE.Color('#142c12'), emissiveIntensity: 0.18,
    }), true],
    ['vlc-v3-spruce', B.spruce, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.86,
    }), true],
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

  return {
    group,
    walkGeometry: walkGeo,
    obstacleGeometry: obsGeo,
    v3Plants,
    lightDefs: pointLights.map((p) => p.light),
    update(time) {
      for (const b of bobbingBoats) {
        b.mesh.position.y = b.baseY + Math.sin(time * 1.45 + b.ph) * b.amp;
        b.mesh.rotation.z = Math.sin(time * 1.05 + b.ph) * 0.022;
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
      // Wet glistening mirror cobblestones in rainy Ponte dei Fiori & monsoon mode!
      cobbleMat.roughness = Math.max(0.06, 0.48 * (1 - rain * 0.86));
      cobbleMat.clearcoat = 0.25 + rain * 0.75;
      cobbleMat.clearcoatRoughness = Math.max(0.04, 0.22 * (1 - rain * 0.80));
      cobbleMat.envMapIntensity = 1.15 + rain * 1.55;
      slateStepMat.roughness = dark ? 0.58 : Math.max(0.18, 0.62 * (1 - rain * 0.65));

      winMat.color.set(dark ? '#ffe0a6' : rainOver ? '#ffd48e' : gradeName === 'golden' ? '#9e7c58' : '#243a4c');
      winMat.emissiveIntensity = dark ? 3.8 : rainOver ? 1.85 : gradeName === 'golden' ? 1.15 : 0.04 + rain * 0.6;
      lampMat.emissiveIntensity = dark ? 7.6 : rainOver ? 4.8 : gradeName === 'golden' ? 2.8 : 0.55 + rain * 1.8;
      stepLedMat.emissiveIntensity = dark ? 9.5 : gradeName === 'golden' ? 3.4 : 0.6 + rain * 1.4;
      if (cyanMat) {
        cyanMat.emissiveIntensity = gradeName === 'dusk' ? 2.15 : gradeName === 'night' || gradeName === 'aurora' ? 2.45 : gradeName === 'sunset' ? 1.65 : 0.34;
      }
      wisteriaMat.emissiveIntensity = rainOver ? 0.22 : dark ? 0.08 : 0.14;
      flowerMat.emissiveIntensity = rainOver ? 0.18 : dark ? 0.06 : 0.12;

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
