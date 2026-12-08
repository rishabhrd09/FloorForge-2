// Best-of-All-Worlds Cultural & Alpine Heritage Layer for Villa Lago:
//   1. Raj Niwas (Floating Udaipur Taj Lake Palace · white Makrana marble island palace):
//      stepped water plinth, multi-foil scalloped cusped Rajput arches (mehrab), glowing
//      amber windows, overhanging carved jharokha balconies, crenellated kangura parapet,
//      4 octagonal domed corner chhatris + central dome w/ gilded brass kalash finials,
//      curved Bangladar (Bengali-vaulted) poolside pavilion w/ 3 gilded finials overlooking
//      a luminous turquoise marble reflecting pool, daybeds, parasols & moored royal boat!
//   2. Surya Mahal (The Leela Palace Udaipur lakeside court · cream/honey Jaisalmer sandstone):
//      3-storey heritage facade w/ carved golden stone jali lattice screens, fluted white
//      lotus domes & chhatris, taut angled ivory colonnade awnings, iconic black-and-white
//      marble chevron/checkerboard stepped reflecting pool studded w/ 4 dark-granite tiered
//      deepstambh oil-lamp pillars, carved white-marble Hathi (Elephant) fountain spouting
//      an arching water jet over a concentric chevron basin, & golden Sheesh Mahal niche wall!
//   3. Bhojtal Raj Ghats (Bhopal Upper Lake): 2 grand stepped sandstone/marble waterfront
//      ghats descending directly into Lago Sereno & Lago Brienz · Bhojtal, flanked by twin
//      octagonal white-marble Hindu chhatris & glowing brass diya bollards.
//   4. Interlaken Fiume Aare Swiss Architecture: traditional covered wooden footbridge
//      (Kapellbrücke style w/ shingle gable roof & geranium boxes), east arched stone-and-iron
//      bridge, and 4 Bernese Oberland dark-timber riverside chalets w/ crimson geranium balconies.
//   5. Lugano Lakeside Promenade & Spring Tulips: weathered timber boating jetty w/ tall dark
//      mooring pilings, cheerful red-and-white Swiss boats, ornate charcoal wrought-iron
//      scrollwork railing, boulder-plinth stone monument, 6 vibrant spring tulip beds & topiaries.
//   6. Interlaken Friendship Japanese Waterfall Boulders, Carved Granite Tōrō Stone Lantern
//      (warm glowing dusk firebox!) & rustic wooden-post sagging hemp rope railing.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  addBeam, addBox, addCyl, addRotBox, addSphere, buildBucketGeo, Frame2D,
  makeBucket, pushQuad, pushTri, rgb, s2t,
} from './geo.js';

// ---- Procedural High-Detail Canvas Textures (Node-safe fallback to null) ----
function makeChevronMarbleTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ece6db';
  ctx.fillRect(0, 0, 512, 512);
  // Crisp Udaipur Leela Palace black-and-white marble geometric chevron / diamond inlay!
  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const dark = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = dark ? '#202428' : '#f1ece2';
      ctx.beginPath();
      ctx.moveTo(x + step * 0.5, y);
      ctx.lineTo(x + step, y + step * 0.5);
      ctx.lineTo(x + step * 0.5, y + step);
      ctx.lineTo(x, y + step * 0.5);
      ctx.closePath();
      ctx.fill();
      // Subtle herringbone chevron stripe inside border triangles
      ctx.fillStyle = dark ? '#f1ece2' : '#262b30';
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + step * 0.5, y); ctx.lineTo(x, y + step * 0.5);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + step, y + step); ctx.lineTo(x + step * 0.5, y + step); ctx.lineTo(x + step, y + step * 0.5);
      ctx.closePath(); ctx.fill();
    }
  }
  // Fine gold-grey grout & subtle Makrana marble veining
  ctx.strokeStyle = 'rgba(180,168,148,0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 3.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeJaliLatticeTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  // Honey Jaisalmer sandstone pierced geometric lotus-star jali screen
  ctx.fillStyle = '#342416';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#dfbe88';
  ctx.lineWidth = 7;
  const s = 32;
  for (let y = 0; y <= 256; y += s) {
    for (let x = 0; x <= 256; x += s) {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.5, y);
      ctx.lineTo(x + s, y + s * 0.5);
      ctx.lineTo(x + s * 0.5, y + s);
      ctx.lineTo(x, y + s * 0.5);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, s * 0.24, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#c8a062';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSheeshMahalTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  // Warm gilded Rajasthani Sheesh Mahal convex-mirror & gold leaf mosaic wall (ref video f_07!)
  const gr = ctx.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#c89134');
  gr.addColorStop(0.5, '#e8bc5c');
  gr.addColorStop(1, '#9c6822');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle sparkling tikri mirror diamonds inside scalloped arch border
  for (let y = 12; y < 256; y += 22) {
    for (let x = 12; x < 256; x += 22) {
      ctx.fillStyle = ((x + y) % 44 === 0) ? '#fff6dc' : '#f2d99a';
      ctx.beginPath();
      ctx.moveTo(x, y - 6); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 5, y);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.strokeStyle = '#6c4212';
  ctx.lineWidth = 5;
  for (let b = 0; b < 3; b++) {
    const bx = b * 85 + 8;
    ctx.strokeRect(bx, 18, 70, 220);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- Reusable Rajputana / Hindu Empire Architectural Primitives ----
// Multi-foil scalloped cusped Rajput arch (mehrab) along frame U axis
function addCuspedArch(out, f, u0, u1, v0, v1, wSpring, wCrown, wTop, col, cusps = 5) {
  const segs = cusps * 4;
  const mid = (u0 + u1) * 0.5;
  const rx = (u1 - u0) * 0.5;
  const rz = Math.max(0.12, wCrown - wSpring);
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const a0 = Math.PI * (1 - t0), a1 = Math.PI * (1 - t1);
    const l0 = Math.abs(Math.sin(t0 * Math.PI * cusps)) * rz * 0.14;
    const l1 = Math.abs(Math.sin(t1 * Math.PI * cusps)) * rz * 0.14;
    const x0 = mid + Math.cos(a0) * rx;
    const x1 = mid + Math.cos(a1) * rx;
    // Slight pointed ogee apex at crown + graceful scalloped cusp lobes!
    const ogee0 = Math.pow(Math.sin(a0), 0.78);
    const ogee1 = Math.pow(Math.sin(a1), 0.78);
    const z0 = wSpring + ogee0 * rz - l0;
    const z1 = wSpring + ogee1 * rz - l1;
    const fb0 = f.pt(x0, v0, z0), fb1 = f.pt(x1, v0, z1);
    const ft0 = f.pt(x0, v0, wTop), ft1 = f.pt(x1, v0, wTop);
    const bb0 = f.pt(x0, v1, z0), bb1 = f.pt(x1, v1, z1);
    const bt0 = f.pt(x0, v1, wTop), bt1 = f.pt(x1, v1, wTop);
    const nf = [f.s, -f.c, 0], nb = [-f.s, f.c, 0];
    pushQuad(out, fb0, fb1, ft1, ft0, nf, [t0, 0], [t1, 0], [t1, 1], [t0, 1], col);
    pushQuad(out, bb1, bb0, bt0, bt1, nb, [t1, 0], [t0, 0], [t0, 1], [t1, 1], col);
    pushQuad(out, ft0, ft1, bt1, bt0, [0, 0, 1], [t0, 0], [t1, 0], [t1, 1], [t0, 1], col);
    const cSof = [col[0] * 0.84, col[1] * 0.84, col[2] * 0.84];
    pushQuad(out, bb0, bb1, fb1, fb0, [0, 0, -1], [t0, 0], [t1, 0], [t1, 1], [t0, 1], cSof);
  }
}

// Sculpted fluted Hindu / Rajputana onion-lotus dome + inverted lotus neck + gilded brass kalash finial!
function addLotusDome(stoneB, goldB, cx, cy, zBase, radius, height, cDome, cGold, fluted = true) {
  const segU = fluted ? 16 : 12;
  const segV = 8;
  // Profile (radial factor, vertical factor) matching Udaipur bulbous lotus dome
  const prof = [
    [0.86, 0.00],
    [0.98, 0.16],
    [1.04, 0.34],
    [0.98, 0.52],
    [0.82, 0.69],
    [0.56, 0.83],
    [0.28, 0.94],
    [0.12, 1.00],
    [0.02, 1.04],
  ];
  for (let iv = 0; iv < segV; iv++) {
    const [r0f, z0f] = prof[iv];
    const [r1f, z1f] = prof[iv + 1];
    const z0 = zBase + z0f * height;
    const z1 = zBase + z1f * height;
    for (let iu = 0; iu < segU; iu++) {
      const a0 = (iu / segU) * Math.PI * 2;
      const a1 = ((iu + 1) / segU) * Math.PI * 2;
      const fl0 = fluted ? (1 + 0.045 * Math.cos(a0 * segU * 0.5)) : 1;
      const fl1 = fluted ? (1 + 0.045 * Math.cos(a1 * segU * 0.5)) : 1;
      const r00 = radius * r0f * fl0, r01 = radius * r0f * fl1;
      const r10 = radius * r1f * fl0, r11 = radius * r1f * fl1;
      const p0 = [cx + Math.cos(a0) * r00, cy + Math.sin(a0) * r00, z0];
      const p1 = [cx + Math.cos(a1) * r01, cy + Math.sin(a1) * r01, z0];
      const p2 = [cx + Math.cos(a1) * r11, cy + Math.sin(a1) * r11, z1];
      const p3 = [cx + Math.cos(a0) * r10, cy + Math.sin(a0) * r10, z1];
      const am = (a0 + a1) * 0.5;
      const shade = 0.92 + 0.08 * (fluted ? Math.cos(am * segU * 0.5) : 1);
      const col = [cDome[0] * shade, cDome[1] * shade, cDome[2] * shade];
      const nz = Math.max(0.15, z0f * 0.9);
      const nr = Math.sqrt(Math.max(0.05, 1 - nz * nz));
      pushQuad(stoneB, p0, p1, p2, p3, [Math.cos(am) * nr, Math.sin(am) * nr, nz],
        [iu / segU, z0f], [(iu + 1) / segU, z0f], [(iu + 1) / segU, z1f], [iu / segU, z1f], col);
    }
  }
  // Inverted lotus padmakosha cap + tiered gilded brass kalash pinnacle finial!
  const zTop = zBase + height * 1.01;
  addCyl(goldB, cx, cy, zTop, zTop + height * 0.09, radius * 0.24, radius * 0.08, 10, cGold);
  addSphere(goldB, cx, cy, zTop + height * 0.14, radius * 0.12, radius * 0.12, radius * 0.10, 8, 5, cGold);
  addSphere(goldB, cx, cy, zTop + height * 0.24, radius * 0.075, radius * 0.075, radius * 0.065, 8, 5, cGold);
  addCyl(goldB, cx, cy, zTop + height * 0.27, zTop + height * 0.44, radius * 0.032, 0.004, 6, cGold);
}

// Complete octagonal domed Rajput / Hindu Chhatri pavilion (8 pillars, sloped chhajja eaves, lotus dome, kalash)
function addChhatri(stoneB, goldB, glowB, cx, cy, zBase, radius, colH, cStone, cTrim, cGold, withLamp = true) {
  // Raised octagonal plinth
  addCyl(stoneB, cx, cy, zBase, zBase + 0.34, radius * 1.08, radius * 1.02, 8, cTrim, 1.8, true, 0.88);
  const pR = radius * 0.84;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = cx + Math.cos(a) * pR, py = cy + Math.sin(a) * pR;
    // Pillar base, slender shaft & carved bracket capital
    addCyl(stoneB, px, py, zBase + 0.34, zBase + 0.56, radius * 0.12, radius * 0.09, 8, cTrim);
    addCyl(stoneB, px, py, zBase + 0.56, zBase + 0.34 + colH - 0.24, radius * 0.075, radius * 0.068, 8, cStone);
    addCyl(stoneB, px, py, zBase + 0.34 + colH - 0.24, zBase + 0.34 + colH, radius * 0.08, radius * 0.13, 8, cTrim);
  }
  // Ring beam & dramatic sloped overhanging chhajja eave skirt
  const zEave = zBase + 0.34 + colH;
  addCyl(stoneB, cx, cy, zEave - 0.18, zEave + 0.20, radius * 0.96, radius * 0.96, 8, cTrim);
  addCyl(stoneB, cx, cy, zEave - 0.16, zEave + 0.16, radius * 1.34, radius * 0.98, 8, cTrim, 1.6, false, 0.84);
  // Octagonal drum collar beneath dome
  addCyl(stoneB, cx, cy, zEave + 0.20, zEave + 0.56, radius * 0.84, radius * 0.82, 8, cStone);
  addLotusDome(stoneB, goldB, cx, cy, zEave + 0.54, radius * 0.84, radius * 0.98, cStone, cGold, true);
  if (withLamp && glowB) {
    addSphere(glowB, cx, cy, zEave - 0.52, radius * 0.14, radius * 0.14, radius * 0.18, 8, 5, rgb('#ffdc94'));
  }
}

// Curved Bangladar (Bengali drooping-vault) marble pavilion roof w/ 3 gilded finials (Taj Lake Palace pool photo!)
function addBangladarRoof(stoneB, goldB, f, u0, u1, v0, v1, wEave, rise, cDome, cGold) {
  const segU = 12, segV = 10;
  const um = (u0 + u1) * 0.5, vm = (v0 + v1) * 0.5;
  const hu = (u1 - u0) * 0.5, hv = (v1 - v0) * 0.5;
  const zAt = (nu, nv) => {
    // Classic drooping curved Bengali vault along V with graceful crowned bow along U!
    const archV = Math.cos(nv * Math.PI * 0.5);
    const bowU = 1.0 - 0.26 * nu * nu;
    return wEave + Math.pow(Math.max(0, archV), 0.72) * rise * bowU - 0.22 * nu * nu;
  };
  for (let iu = 0; iu < segU; iu++) {
    const nu0 = -1 + (2 * iu) / segU, nu1 = -1 + (2 * (iu + 1)) / segU;
    for (let iv = 0; iv < segV; iv++) {
      const nv0 = -1 + (2 * iv) / segV, nv1 = -1 + (2 * (iv + 1)) / segV;
      const p0 = f.pt(um + nu0 * hu, vm + nv0 * hv, zAt(nu0, nv0));
      const p1 = f.pt(um + nu1 * hu, vm + nv0 * hv, zAt(nu1, nv0));
      const p2 = f.pt(um + nu1 * hu, vm + nv1 * hv, zAt(nu1, nv1));
      const p3 = f.pt(um + nu0 * hu, vm + nv1 * hv, zAt(nu0, nv1));
      const nvm = (nv0 + nv1) * 0.5;
      pushQuad(stoneB, p0, p1, p2, p3, [0, nvm * 0.55, 0.85],
        [iu / segU, iv / segV], [(iu + 1) / segU, iv / segV], [(iu + 1) / segU, (iv + 1) / segV], [iu / segU, (iv + 1) / segV], cDome);
    }
  }
  // 3 crowning gilded brass kalash finials aligned down the curved ridge!
  for (const fu of [-0.55, 0, 0.55]) {
    const p = f.pt(um + fu * hu, vm, zAt(fu, 0));
    addCyl(goldB, p[0], p[1], p[2] - 0.05, p[2] + 0.16, 0.18, 0.08, 8, cGold);
    addSphere(goldB, p[0], p[1], p[2] + 0.26, 0.13, 0.13, 0.12, 8, 5, cGold);
    addCyl(goldB, p[0], p[1], p[2] + 0.34, p[2] + 0.62, 0.04, 0.006, 6, cGold);
  }
}

// Multi-faceted craggy alpine granite boulder (deterministic displaced normals -> zero smooth egg blobs!)
function addCraggyRock(out, cx, cy, cz, rx, ry, rz, seed, col) {
  const segU = 10, segV = 7;
  const disp = (th, ph) => {
    const n1 = Math.sin(th * 3.0 + seed * 1.7) * Math.cos(ph * 2.0 - seed);
    const n2 = Math.cos(th * 5.0 - seed * 2.3) * Math.sin(ph * 4.0 + seed * 0.9);
    const n3 = Math.sin(th * 7.0 + ph * 5.0 + seed * 3.1);
    return 1.0 + n1 * 0.18 + n2 * 0.11 + n3 * 0.06;
  };
  const vAt = (iu, iv) => {
    const th = (iu / segU) * Math.PI * 2;
    const ph = -Math.PI * 0.5 + (iv / segV) * Math.PI;
    const r = disp(th, ph);
    // Slightly flatter stepped granite top shelf
    const sp = Math.sin(ph);
    const zScale = sp > 0.35 ? 0.82 : 1.0;
    return [
      cx + Math.cos(th) * Math.cos(ph) * rx * r,
      cy + Math.sin(th) * Math.cos(ph) * ry * r,
      cz + sp * rz * r * zScale,
    ];
  };
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const p00 = vAt(iu, iv), p10 = vAt(iu + 1, iv), p11 = vAt(iu + 1, iv + 1), p01 = vAt(iu, iv + 1);
      const ux = p10[0] - p00[0], uy = p10[1] - p00[1], uz = p10[2] - p00[2];
      const vx = p01[0] - p00[0], vy = p01[1] - p00[1], vz = p01[2] - p00[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      // Subtle mossy top tint & wet darker base AO on flat-faceted granite planes
      const shade = 0.78 + 0.28 * Math.max(0, nz) + (((iu * 19 + iv * 31) % 7) - 3) * 0.025;
      const moss = Math.max(0, nz - 0.55) * 0.45;
      const c = [
        col[0] * shade * (1 - moss * 0.35),
        col[1] * shade * (1 + moss * 0.18),
        col[2] * shade * (1 - moss * 0.42),
      ];
      if (iv === 0) pushTri(out, p00, p11, p01, [nx, ny, nz], [0, 0], [1, 1], [0, 1], c);
      else if (iv === segV - 1) pushTri(out, p00, p10, p01, [nx, ny, nz], [0, 0], [1, 0], [0, 1], c);
      else pushQuad(out, p00, p10, p11, p01, [nx, ny, nz], [0, 0], [1, 0], [1, 1], [0, 1], c);
    }
  }
}

function makePoolTileTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const gr = ctx.createLinearGradient(0, 0, 256, 256);
  gr.addColorStop(0, '#10b9b0');
  gr.addColorStop(0.5, '#19d6c8');
  gr.addColorStop(1, '#0c98a4');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle caustic shimmer & crisp turquoise mosaic tile grid
  ctx.strokeStyle = 'rgba(210,255,252,0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 256; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  for (let i = 0; i < 42; i++) {
    const x = ((i * 67) % 240) + 8, y = ((i * 97) % 240) + 8;
    const rg = ctx.createRadialGradient(x, y, 1, x, y, 22);
    rg.addColorStop(0, 'rgba(180,255,250,0.26)');
    rg.addColorStop(1, 'rgba(180,255,250,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 2.0);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHeritagePalaces(viewer, spec, sampler) {
  const h = spec.heritage || {};
  const rnd = mulberry32((spec.seed || 2026) ^ 0x77ab31);
  const group = new THREE.Group();
  group.name = 'lake-city-heritage';
  const geometries = [];
  const materials = [];
  const walkPos = [];
  const obsPos = [];
  const heritagePlants = [];
  const pointLights = [];
  const animatedBoats = [];
  const fountainJets = [];

  const pushWalkBox = (x0, y0, x1, y1, z) => {
    walkPos.push(
      x0, z, -y0, x1, z, -y0, x1, z, -y1,
      x0, z, -y0, x1, z, -y1, x0, z, -y1,
    );
  };
  const pushWalkFrameQuad = (f, u0, v0, u1, v1, w) => {
    const a = f.pt(u0, v0, w), b = f.pt(u1, v0, w), c = f.pt(u1, v1, w), d = f.pt(u0, v1, w);
    walkPos.push(
      a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1],
      a[0], a[2], -a[1], c[0], c[2], -c[1], d[0], d[2], -d[1],
    );
  };
  const pushObsFrameBox = (f, u0, v0, u1, v1, w0, w1) => {
    const p = [
      f.pt(u0, v0, w0), f.pt(u1, v0, w0), f.pt(u1, v1, w0), f.pt(u0, v1, w0),
      f.pt(u0, v0, w1), f.pt(u1, v0, w1), f.pt(u1, v1, w1), f.pt(u0, v1, w1),
    ];
    for (const [i0, i1, i2, i3] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
      const a = p[i0], b = p[i1], c = p[i2], d = p[i3];
      obsPos.push(
        a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1],
        a[0], a[2], -a[1], c[0], c[2], -c[1], d[0], d[2], -d[1],
      );
    }
  };

  // Shared batched geometry buckets for razor-fast draw calls & clean Cycles GLB export!
  const marbleB = makeBucket();    // White Makrana marble (Taj Lake Palace, chhatris, elephant fountain)
  const sandB = makeBucket();      // Warm cream & honey Jaisalmer sandstone (Leela Palace & Bhojtal ghats)
  const darkStoneB = makeBucket(); // Carved granite (deepstambh lamp pillars, Tōrō lantern, waterfall boulders)
  const goldB = makeBucket();      // Gilded brass kalash finials & ornaments
  const woodB = makeBucket();      // Oiled alpine chalet timber, Kapellbrücke, Lugano jetty & pilings
  const roofB = makeBucket();      // Dark Swiss wood shingles & warm slate roofs
  const ironB = makeBucket();      // Ornate charcoal wrought-iron Lugano promenade railing & arch ironwork
  const fabricB = makeBucket();    // Taut ivory canvas awnings, pool parasols, saffron/cream royal cushions
  const winGlowB = makeBucket();   // Warm recessed palace & chalet arched windows
  const lampGlowB = makeBucket();  // Diya flames, deepstambh fire globes, chhatri lamps, Tōrō candle box
  const jaliB = makeBucket();      // Textured carved stone jali lattice panels
  const sheeshB = makeBucket();    // Textured golden Sheesh Mahal mirror-inlaid niche wall
  const tulipStemB = makeBucket(); // Lush emerald tulip stems & foliage
  const tulipCupB = makeBucket();  // Vivid Lugano spring tulip cups & crimson chalet geraniums

  // Palette constants
  const cMarble = rgb('#f7f4ed');
  const cMarbleWarm = rgb('#ebe4d6');
  const cMarbleBase = rgb('#d6cec0');
  const cSand = rgb('#eedbc0');
  const cSandHoney = rgb('#dec096');
  const cSandDeep = rgb('#c59f72');
  const cGranite = rgb('#5a5f63');
  const cGraniteLt = rgb('#7f8488');
  const cGraniteMoss = rgb('#4a5846');
  const cGold = rgb('#e2b64b');
  const cTimber = rgb('#5d3c25');
  const cTimberDk = rgb('#3f291a');
  const cJetty = rgb('#8a7a68');
  const cShingle = rgb('#3f3b38');
  const cIron = rgb('#2c3238');
  const cIvory = rgb('#fbf8f1');
  const cSaffron = rgb('#e58c2a');
  const cWinAmber = rgb('#ffd284');
  const cFlame = rgb('#ffca5e');
  const cRed = rgb('#c92d34');

  // ============================================================================
  // 1. RAJ NIWAS — Floating Udaipur Taj Lake Palace ([-46, -96] in Lago Sereno!)
  // ============================================================================
  if (h.tajLakePalace) {
    const t = h.tajLakePalace;
    const wz = t.waterZ ?? spec.lake.waterZ;
    const f = new Frame2D(t.center[0], t.center[1], wz, t.yaw || 0);
    const hw = t.size[0] * 0.5; // 14.0 m
    const hd = t.size[1] * 0.5; // 8.75 m

    // Submerged stepped Makrana marble island foundation & water-line plinth (extends deep below lake surface!)
    f.box(marbleB, -hw - 1.6, -hd - 1.4, -1.65, hw + 1.6, hd + 1.4, 0.25, cMarbleBase, 3.0, 0.72);
    f.box(marbleB, -hw - 0.9, -hd - 0.8, 0.25, hw + 0.9, hd + 0.8, 0.88, cMarbleWarm, 2.8, 0.88);
    // Decorative dressed marble cornice lip wrapping water platform
    f.box(marbleB, -hw - 1.05, -hd - 0.95, 0.82, hw + 1.05, hd + 0.95, 0.98, cMarble, 2.8);
    // Main white-marble courtyard terrace deck (z = wz + 1.85 -> +0.50 m above sea floor!)
    const deckW = 1.85;
    f.box(marbleB, -hw, -hd, 0.98, hw, hd, deckW, cMarble, 2.6, 0.90);

    // East marble water-gate boat landing ghat steps (u = +14..+17.2, v = -3.8..+3.8)
    for (let s = 0; s < 5; s++) {
      f.box(marbleB, hw + 0.2, -3.8, 0.05 + s * 0.34, hw + 3.0 - s * 0.52, 3.8, 0.39 + s * 0.34, s % 2 ? cMarble : cMarbleWarm);
    }
    // North boat landing ghat steps (facing NE hero camera!)
    for (let s = 0; s < 4; s++) {
      f.box(marbleB, 6.2, hd + 0.1, 0.10 + s * 0.42, 11.4, hd + 2.4 - s * 0.52, 0.52 + s * 0.42, cMarbleWarm);
    }

    // Perimeter low carved marble plinth arcade facing water on all 4 sides (below main deck)
    for (let u = -hw + 1.6; u <= hw - 1.6; u += 3.2) {
      for (const vs of [-1, 1]) {
        const vy = vs * (hd + 0.02);
        f.box(winGlowB, u - 0.55, vy - (vs > 0 ? 0.14 : 0.0), 1.05, u + 0.55, vy + (vs > 0 ? 0.0 : 0.14), 1.62, cWinAmber);
      }
    }

    // Glowing Turquoise Marble Courtyard Reflecting Pool (HOLLOW 4-rail marble coping so vivid turquoise water shines!)
    const pU0 = -6.2, pU1 = 8.4, pV0 = -4.2, pV1 = 4.2, cw = 0.52;
    f.box(marbleB, pU0 - cw, pV0 - cw, deckW, pU1 + cw, pV0, deckW + 0.24, cMarble);
    f.box(marbleB, pU0 - cw, pV1, deckW, pU1 + cw, pV1 + cw, deckW + 0.24, cMarble);
    f.box(marbleB, pU0 - cw, pV0, deckW, pU0, pV1, deckW + 0.24, cMarble);
    f.box(marbleB, pU1, pV0, deckW, pU1 + cw, pV1, deckW + 0.24, cMarble);
    const poolTex = makePoolTileTex();
    if (poolTex) materials.push(poolTex);
    const poolGeo = new THREE.PlaneGeometry(pU1 - pU0, pV1 - pV0);
    poolGeo.rotateX(-Math.PI / 2);
    geometries.push(poolGeo);
    const poolMat = new THREE.MeshPhysicalMaterial({
      color: '#19d8cc', map: poolTex, emissive: '#0c7c82', emissiveIntensity: 0.34,
      roughness: 0.06, metalness: 0.05, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.65,
    });
    materials.push(poolMat);
    const tajPool = new THREE.Mesh(poolGeo, poolMat);
    const pC = f.pt((pU0 + pU1) * 0.5, (pV0 + pV1) * 0.5, deckW + 0.16);
    tajPool.position.copy(s2t(pC[0], pC[1], pC[2]));
    tajPool.rotation.y = (t.yaw || 0);
    tajPool.name = 'vlc-water-taj-courtyard-pool';
    group.add(tajPool);
    // White marble resort daybeds & ivory parasols along pool edge (just like Taj Lake Palace photo!)
    for (const [du, dv] of [[1.2, 5.4], [4.6, 5.4], [-2.2, 5.4], [10.4, -2.0], [10.4, 2.0]]) {
      f.box(woodB, du - 0.95, dv - 0.42, deckW, du + 0.95, dv + 0.42, deckW + 0.30, cTimber);
      f.box(fabricB, du - 0.90, dv - 0.38, deckW + 0.30, du + 0.90, dv + 0.38, deckW + 0.45, cIvory);
      f.box(fabricB, du - 0.85, dv - 0.34, deckW + 0.45, du - 0.48, dv + 0.34, deckW + 0.62, cSaffron);
    }
    for (const [pu, pv] of [[3.0, 5.8], [10.6, 0.0]]) {
      const pp = f.pt(pu, pv, deckW);
      addCyl(woodB, pp[0], pp[1], pp[2], pp[2] + 2.55, 0.045, 0.04, 8, cTimber);
      addCyl(fabricB, pp[0], pp[1], pp[2] + 2.22, pp[2] + 2.66, 1.48, 0.06, 8, cIvory);
    }

    // ---- Iconic Curved BANGLADAR (Bengali-Vaulted) Marble Poolside Pavilion (WEST side, u: -12.6..-7.4) ----
    // Faces EAST (+u) with 3 multi-foil scalloped cusped arches straight over the turquoise pool!
    const pf = new Frame2D(...f.pt(-10.0, 0, deckW), (t.yaw || 0) + Math.PI * 0.5);
    // Local pf: U runs along palace V (-5.0..+5.0), V runs along palace -U (-2.2..+2.2)!
    pf.box(marbleB, -5.1, -2.4, 0, 5.1, 2.4, 0.38, cMarbleWarm);
    // 4 carved slender twin pillars + 3 cusped arches opening directly onto pool!
    const archCols = [-4.6, -1.55, 1.55, 4.6];
    for (const au of archCols) {
      for (const av of [-2.0, 1.95]) {
        pf.box(marbleB, au - 0.24, av - 0.22, 0.38, au + 0.24, av + 0.22, 3.65, cMarble);
        pf.box(marbleB, au - 0.32, av - 0.28, 0.38, au + 0.32, av + 0.28, 0.62, cMarbleWarm);
        pf.box(marbleB, au - 0.30, av - 0.26, 3.38, au + 0.30, av + 0.26, 3.65, cMarbleWarm);
      }
    }
    for (let k = 0; k < 3; k++) {
      addCuspedArch(marbleB, pf, archCols[k] + 0.20, archCols[k + 1] - 0.20, -2.18, -1.78, 2.25, 3.38, 3.82, cMarble, 5);
      addCuspedArch(marbleB, pf, archCols[k] + 0.20, archCols[k + 1] - 0.20, 1.72, 2.15, 2.25, 3.38, 3.82, cMarble, 5);
    }
    // Back warm glowing royal niche screen + saffron silk bolster seating inside pavilion!
    pf.box(marbleB, -4.4, 0.95, 0.38, 4.4, 1.45, 3.45, cMarbleWarm);
    for (const wu of [-3.05, 0, 3.05]) {
      pf.box(winGlowB, wu - 0.85, 0.85, 1.0, wu + 0.85, 1.0, 2.75, cWinAmber);
      pf.box(fabricB, wu - 0.95, -0.5, 0.38, wu + 0.95, 0.65, 0.82, cIvory);
      pf.box(fabricB, wu - 0.85, 0.35, 0.82, wu + 0.85, 0.62, 1.08, cSaffron);
    }
    // Sloped overhanging marble chhajja eave + dramatic curved Bangladar vault roof w/ 3 gold finials!
    pf.box(marbleB, -5.55, -2.85, 3.72, 5.55, 2.85, 4.02, cMarbleWarm);
    addBangladarRoof(marbleB, goldB, pf, -5.25, 5.25, -2.55, 2.55, 4.02, 2.15, cMarble, cGold);

    // ---- Majestic 2- & 3-Storey White Makrana Marble Palace Wings (SOUTH facade + NW royal suite!) ----
    // South Royal Wing (u: -13.6..+13.6, v: -8.6..-4.8) — rises prominently in hero & aurora views!
    f.box(marbleB, -13.5, -8.55, deckW, 13.5, -5.0, deckW + 6.4, cMarble, 2.6, 0.90);
    // Central 3rd-storey Maharaja Pavilion crown (u: -5.4..+5.4, v: -8.4..-5.1)
    f.box(marbleB, -5.4, -8.35, deckW + 6.4, 5.4, -5.1, deckW + 9.4, cMarble, 2.6, 0.94);
    f.box(marbleB, -5.85, -8.75, deckW + 9.25, 5.85, -4.75, deckW + 9.60, cMarbleWarm);
    const cDomeP = f.pt(0, -6.7, deckW + 9.58);
    addLotusDome(marbleB, goldB, cDomeP[0], cDomeP[1], cDomeP[2], 2.55, 2.95, cMarble, cGold, true);
    // Rhythmic recessed cusped-arch glowing windows on BOTH north (courtyard) & south (lake) faces!
    for (let fl = 0; fl < 2; fl++) {
      const z0 = deckW + 0.55 + fl * 3.1;
      for (let u = -11.4; u <= 11.4; u += 2.85) {
        for (const [vf, vn] of [[-8.62, -8.42], [-5.12, -4.92]]) {
          f.box(winGlowB, u - 0.68, vf, z0, u + 0.68, vn, z0 + 1.85, cWinAmber);
          addCuspedArch(marbleB, f, u - 0.85, u + 0.85, vf - 0.06, vn + 0.06, z0 + 1.15, z0 + 1.98, z0 + 2.25, cMarbleWarm, 3);
        }
      }
    }
    // 3rd-storey central glowing arched windows
    for (const u of [-3.4, -1.15, 1.15, 3.4]) {
      f.box(winGlowB, u - 0.52, -8.44, deckW + 6.85, u + 0.52, -4.98, deckW + 8.55, cWinAmber);
    }
    // Sloped marble chhajja cornice & crenellated kangura merlon parapet along South Wing!
    f.box(marbleB, -14.0, -9.0, deckW + 6.22, 14.0, -4.55, deckW + 6.52, cMarbleWarm);
    for (let u = -13.2; u <= 13.2; u += 1.05) {
      f.box(marbleB, u - 0.30, -8.68, deckW + 6.52, u + 0.30, -8.42, deckW + 7.05, cMarble);
      f.box(marbleB, u - 0.30, -5.12, deckW + 6.52, u + 0.30, -4.86, deckW + 7.05, cMarble);
    }
    // Overhanging carved Jharokha balconies projecting gracefully above Lago Sereno!
    for (const ju of [-8.5, 0.0, 8.5]) {
      f.box(marbleB, ju - 1.35, -9.75, deckW + 2.9, ju + 1.35, -8.5, deckW + 3.25, cMarbleWarm);
      f.box(marbleB, ju - 1.25, -9.68, deckW + 3.25, ju + 1.25, -8.5, deckW + 4.95, cMarble);
      f.box(winGlowB, ju - 0.78, -9.74, deckW + 3.62, ju + 0.78, -9.55, deckW + 4.65, cWinAmber);
      f.box(marbleB, ju - 1.55, -9.98, deckW + 4.95, ju + 1.55, -8.5, deckW + 5.25, cMarbleWarm);
      const jp = f.pt(ju, -9.1, deckW + 5.25);
      addLotusDome(marbleB, goldB, jp[0], jp[1], jp[2], 0.82, 0.85, cMarble, cGold, false);
    }

    // North-West Lakefront Wing (u: -13.5..+2.0, v: +6.0..+8.55) — leaving NE corner open for courtyard pool views!
    f.box(marbleB, -13.5, 6.2, deckW, 2.0, 8.55, deckW + 5.6, cMarble, 2.6, 0.90);
    f.box(marbleB, -13.9, 5.85, deckW + 5.45, 2.4, 8.95, deckW + 5.75, cMarbleWarm);
    for (let u = -11.4; u <= 0.2; u += 2.9) {
      f.box(winGlowB, u - 0.65, 6.12, deckW + 0.65, u + 0.65, 8.64, deckW + 2.35, cWinAmber);
      f.box(winGlowB, u - 0.65, 6.12, deckW + 3.35, u + 0.65, 8.64, deckW + 4.88, cWinAmber);
      addCuspedArch(marbleB, f, u - 0.82, u + 0.82, 8.50, 8.70, deckW + 4.15, deckW + 4.95, deckW + 5.22, cMarbleWarm, 3);
    }
    for (let u = -13.0; u <= 1.6; u += 1.05) {
      f.box(marbleB, u - 0.28, 8.32, deckW + 5.75, u + 0.28, 8.60, deckW + 6.22, cMarble);
    }
    // Delicate low pierced marble balustrade wrapping the open NE terrace & East water-gate
    for (let u = 2.4; u <= 13.5; u += 1.35) {
      f.box(marbleB, u - 0.14, 8.28, deckW, u + 0.14, 8.56, deckW + 0.78, cMarbleWarm);
    }
    f.box(marbleB, 2.2, 8.24, deckW + 0.76, 13.7, 8.60, deckW + 0.90, cMarble);
    for (let v = -4.6; v <= 8.2; v += 1.35) {
      if (Math.abs(v) < 2.2) continue; // Boat gate opening
      f.box(marbleB, 13.42, v - 0.14, deckW, 13.70, v + 0.14, deckW + 0.78, cMarbleWarm);
    }
    f.box(marbleB, 13.38, -4.8, deckW + 0.76, 13.74, -2.2, deckW + 0.90, cMarble);
    f.box(marbleB, 13.38, 2.2, deckW + 0.76, 13.74, 8.6, deckW + 0.90, cMarble);

    // 4 Octagonal Domed Corner Chhatris (+ 2 upper flanking crown chhatris = classic Taj Lake Palace silhouette!)
    const chCorners = [
      [-12.2, -7.2, deckW + 6.52, 1.85, 2.2],
      [12.2, -7.2, deckW + 6.52, 1.85, 2.2],
      [-12.2, 7.35, deckW + 5.75, 1.72, 2.1],
      [12.4, 7.35, deckW, 1.78, 2.6], // Open NE corner water-watch chhatri tower!
      [-4.1, -6.7, deckW + 9.58, 1.18, 1.55],
      [4.1, -6.7, deckW + 9.58, 1.18, 1.55],
    ];
    for (const [cu, cv, cz, cr, ch] of chCorners) {
      const p = f.pt(cu, cv, cz);
      addChhatri(marbleB, goldB, lampGlowB, p[0], p[1], p[2], cr, ch, cMarble, cMarbleWarm, cGold, true);
    }

    // Courtyard potted palm / lush topiaries flanking Bangladar pavilion
    for (const [pu, pv] of [[-7.2, -5.0], [-7.2, 5.0], [10.8, 6.2]]) {
      const p = f.pt(pu, pv, deckW);
      addCyl(marbleB, p[0], p[1], p[2], p[2] + 0.62, 0.42, 0.52, 10, cMarbleWarm);
      heritagePlants.push({ species: 'areca', x: p[0], y: p[1], z: p[2] + 0.48, scale: 0.56 });
    }

    // Warm golden heritage facade floodlights (managed via Lake City's central PointLight pool!)
    for (const [lu, lv, lz, dist] of [[0, -10.5, 4.2, 42], [2, 10.5, 3.8, 38], [16.5, 0, 3.2, 34], [-2, 0, 4.2, 28]]) {
      pointLights.push({
        light: { pos: s2t(...f.pt(lu, lv, lz)), color: 0xffca78, distance: dist, decay: 1.45, intensity: 0 },
        role: 'palace',
      });
    }

    // Moored White-Canopied Royal Udaipur Lake Boat (Shikara / Launch) bobbing off NE water-gate!
    const rbGrp = new THREE.Group();
    const rbH = makeBucket(), rbF = makeBucket(), rbG = makeBucket();
    addBox(rbH, -1.15, -3.4, -0.12, 1.15, 2.8, 0.62, cIvory);
    pushTri(rbH, [-1.15, 2.8, 0.62], [1.15, 2.8, 0.62], [0, 4.4, 0.76], [0, 0, 1], [0, 0], [1, 0], [0.5, 1], cIvory);
    pushQuad(rbH, [-1.15, 2.8, -0.12], [0, 4.4, 0.18], [0, 4.4, 0.76], [-1.15, 2.8, 0.62], [-1, 0.3, 0], [0, 0], [1, 0], [1, 1], [0, 1], cGold);
    pushQuad(rbH, [1.15, 2.8, 0.62], [0, 4.4, 0.76], [0, 4.4, 0.18], [1.15, 2.8, -0.12], [1, 0.3, 0], [0, 0], [1, 0], [1, 1], [0, 1], cGold);
    addBox(rbH, -1.18, -3.42, 0.42, 1.18, 2.82, 0.56, cGold); // Royal gold boot stripe
    // Plush saffron silk benches inside (matching Leela video f_01.jpg!)
    addBox(rbF, -0.92, -2.5, 0.55, -0.45, 1.9, 0.92, cSaffron);
    addBox(rbF, 0.45, -2.5, 0.55, 0.92, 1.9, 0.92, cSaffron);
    // 6 slender white canopy columns + arched scalloped white canopy roof w/ tied cream curtains!
    for (const cy of [-2.4, -0.2, 2.0]) {
      for (const cx of [-0.98, 0.98]) {
        addCyl(rbH, cx, cy, 0.62, 2.28, 0.045, 0.04, 8, cIvory);
        addCyl(rbF, cx * 0.96, cy, 1.05, 2.15, 0.10, 0.06, 6, cMarbleWarm);
      }
    }
    const rf = new Frame2D(0, -0.2, 2.22, 0);
    rf.box(rbF, -1.16, -2.65, 0, 1.16, 2.65, 0.22, cIvory);
    rf.box(rbF, -0.92, -2.55, 0.22, 0.92, 2.55, 0.40, cIvory);
    addCyl(rbG, 0, -0.2, 2.60, 2.98, 0.08, 0.01, 6, cGold);
    const mkRb = (b, rough, metal = 0) => {
      const g = buildBucketGeo(b); geometries.push(g);
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
      materials.push(m);
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true;
      rbGrp.add(mesh);
    };
    mkRb(rbH, 0.30, 0.04); mkRb(rbF, 0.78, 0.0); mkRb(rbG, 0.22, 0.85);
    const bp = f.pt(19.8, 6.2, wz);
    rbGrp.position.copy(s2t(bp[0], bp[1], bp[2]));
    rbGrp.rotation.y = 0.68;
    rbGrp.name = 'vlc-royal-udaipur-boat-moored';
    group.add(rbGrp);
    animatedBoats.push({ mesh: rbGrp, baseY: wz, ph: 0.4, amp: 0.028 });
  }

  // ============================================================================
  // 2. SURYA MAHAL — The Leela Palace Udaipur Court ([154, 26], east shoreline!)
  // ============================================================================
  if (h.leelaPalace) {
    const lp = h.leelaPalace;
    const z0 = lp.z ?? -0.58;
    // Rotate frame by -pi/2 so local +V faces EAST (+X) toward Lago Brienz · Bhojtal!
    const f = new Frame2D(lp.center[0], lp.center[1], z0, (lp.yaw || 0) - Math.PI * 0.5);

    // Grand sandstone courtyard terrace slab trimmed cleanly at south edge (y=11.0) so Raja Bhoj Ghat steps descend flush!
    const cSlab = new Frame2D(lp.center[0] + 14.5, lp.center[1] + 2.0, z0, 0);
    cSlab.box(sandB, -23.5, -17.0, -0.85, 22.0, 17.5, 0.16, cSand, 3.2, 0.90);
    pushWalkBox(lp.center[0] - 9, lp.center[1] - 15, lp.center[0] + 36.5, lp.center[1] + 19.5, z0 + 0.16);

    // ---- Main 3-Storey Cream & Honey Jaisalmer Sandstone Heritage Palace (local u: -15..+15, v: -11..+1.5) ----
    f.box(sandB, -15.0, -10.5, 0.16, 15.0, 1.5, 9.8, cSand, 2.8, 0.88);
    // Projecting central 3-bay grand pavilion + north/south corner pavilions
    f.box(sandB, -5.2, -1.0, 0.16, 5.2, 3.2, 11.4, cSandHoney, 2.6, 0.90);
    f.box(sandB, -15.2, -2.5, 0.16, -9.8, 3.0, 10.6, cSandHoney, 2.6, 0.90);
    f.box(sandB, 9.8, -2.5, 0.16, 15.2, 3.0, 10.6, cSandHoney, 2.6, 0.90);
    // Projecting north side gallery wing (local u: -15..-10.5, v: 3..11.5 -> leaves south SE camera sightline 100% open!)
    f.box(sandB, -15.2, 2.8, 0.16, -10.2, 11.8, 7.2, cSand, 2.6, 0.88);
    f.box(sandB, -15.6, 2.4, 7.05, -9.8, 12.2, 7.40, cSandDeep);
    pushObsFrameBox(f, -15.2, -10.5, 15.2, 3.2, 0.16, 9.8);
    pushObsFrameBox(f, -15.2, 2.8, -10.2, 11.8, 0.16, 7.2);

    // Carved honey-sandstone horizontal stringcourses & overhanging chhajja eaves across all 3 storeys
    for (const wz of [3.55, 6.75, 9.75]) {
      f.box(sandB, -15.6, -10.9, wz, 15.6, 3.45, wz + 0.30, cSandDeep);
    }
    f.box(sandB, -5.7, -1.4, 11.25, 5.7, 3.75, 11.62, cSandDeep);

    // Ground colonnade cusped arches + TAUT ANGLED IVORY CANVAS AWNINGS (push windows proud of wall to avoid z-fighting!)
    for (let u = -12.6; u <= 12.6; u += 3.15) {
      const vFront = (Math.abs(u) < 4.5 || Math.abs(u) > 9.5) ? 3.22 : 1.54;
      addCuspedArch(sandB, f, u - 1.25, u + 1.25, vFront - 0.10, vFront + 0.24, 2.05, 3.18, 3.55, cSandDeep, 5);
      if (Math.abs(u) >= 4.2) {
        f.box(winGlowB, u - 0.95, vFront + 0.02, 0.35, u + 0.95, vFront + 0.12, 2.95, cWinAmber);
      }
      // Angled taut ivory colonnade awning with brass valance rod!
      const ap = f.pt(u, vFront + 1.05, 2.88);
      addRotBox(fabricB, ap[0], ap[1], ap[2], 2.55, 1.95, 0.08, (lp.yaw || 0) - Math.PI * 0.5, cIvory, 1.6, 1.0, -0.34, 0);
      addRotBox(goldB, ap[0], ap[1], ap[2] - 0.32, 2.58, 0.08, 0.12, (lp.yaw || 0) - Math.PI * 0.5, cGold);
    }
    // 2nd & 3rd floor arched glowing windows + CARVED GOLDEN STONE JALI LATTICE SCREENS!
    for (const [fl, wz] of [[1, 4.15], [2, 7.35]]) {
      for (let u = -12.6; u <= 12.6; u += 3.15) {
        const vFront = (Math.abs(u) < 4.5 || Math.abs(u) > 9.5) ? 3.24 : 1.56;
        if (fl === 1 && Math.abs(u) > 4.5 && Math.abs(u) < 9.5) {
          // Carved Jali lattice balcony bay!
          f.box(jaliB, u - 1.15, vFront - 0.05, wz, u + 1.15, vFront + 0.12, wz + 2.15, rgb('#ffffff'), 1.8);
          f.box(sandB, u - 1.32, vFront, wz - 0.20, u + 1.32, vFront + 0.65, wz + 0.04, cSandDeep);
        } else {
          f.box(winGlowB, u - 0.72, vFront - 0.08, wz, u + 0.72, vFront + 0.06, wz + 1.85, cWinAmber);
          addCuspedArch(sandB, f, u - 0.92, u + 0.92, vFront - 0.02, vFront + 0.16, wz + 1.12, wz + 1.95, wz + 2.24, cSandDeep, 3);
        }
      }
    }
    // Crenellated rooftop merlons + FLUTED WHITE-MARBLE LOTUS DOMES & CHHATRIS (iconic Leela skyline!)
    for (let u = -14.6; u <= 14.6; u += 1.15) {
      f.box(sandB, u - 0.30, 1.35, 10.05, u + 0.30, 1.68, 10.58, cSandHoney);
    }
    addLotusDome(marbleB, goldB, ...f.pt(0, 1.0, 11.62), 2.95, 3.45, cMarble, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(-12.5, 0.5, 10.65), 1.95, 2.35, cMarble, cSand, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(12.5, 0.5, 10.65), 1.95, 2.35, cMarble, cSand, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(-3.9, 1.5, 11.62), 1.15, 1.55, cMarble, cSand, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(3.9, 1.5, 11.62), 1.15, 1.55, cMarble, cSand, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(-12.7, 9.8, 7.40), 1.55, 1.95, cMarble, cSand, cGold, true);

    // ---- Glowing Golden SHEESH MAHAL Mirror-Inlaid Jharokha Niche Accent Wall (ref video f_07.jpg!) ----
    f.box(sheeshB, -4.1, 3.22, 0.45, 4.1, 3.36, 3.42, rgb('#ffffff'), 2.4);
    for (const nu of [-2.55, 0, 2.55]) {
      f.box(goldB, nu - 0.92, 3.34, 0.52, nu - 0.78, 3.46, 2.95, cGold);
      f.box(goldB, nu + 0.78, 3.34, 0.52, nu + 0.92, 3.46, 2.95, cGold);
      addSphere(lampGlowB, ...f.pt(nu, 3.50, 2.45), 0.14, 0.14, 0.18, 8, 5, cFlame);
    }

    // ---- Iconic BLACK-AND-WHITE MARBLE CHEVRON / CHECKERBOARD STEPPED REFLECTING POOL (f_02.jpg!) ----
    const pc = lp.poolCenter || [170.5, 26.0];
    const pw = 15.2, pd = 14.2;
    const chevTex = makeChevronMarbleTex();
    if (chevTex) materials.push(chevTex);
    const chevMat = new THREE.MeshStandardMaterial({
      color: '#ffffff', map: chevTex, roughness: 0.24, metalness: 0.04, envMapIntensity: 1.35,
    });
    materials.push(chevMat);
    // HOLLOW 4-bar raised white-marble coping surround (leaves black-and-white chevron floor 100% visible!)
    const px0 = pc[0] - pw * 0.5, px1 = pc[0] + pw * 0.5, py0 = pc[1] - pd * 0.5, py1 = pc[1] + pd * 0.5, cw = 0.58;
    addBox(marbleB, px0 - cw, py0 - cw, z0 + 0.16, px1 + cw, py0, z0 + 0.48, cMarble);
    addBox(marbleB, px0 - cw, py1, z0 + 0.16, px1 + cw, py1 + cw, z0 + 0.48, cMarble);
    addBox(marbleB, px0 - cw, py0, z0 + 0.16, px0, py1, z0 + 0.48, cMarble);
    addBox(marbleB, px1, py0, z0 + 0.16, px1 + cw, py1, z0 + 0.48, cMarble);
    // Crisp black-and-white geometric marble chevron pool floor!
    const chevFloor = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), chevMat);
    chevFloor.rotation.x = -Math.PI / 2;
    chevFloor.position.copy(s2t(pc[0], pc[1], z0 + 0.32));
    chevFloor.receiveShadow = true;
    chevFloor.name = 'vlc-leela-chevron-floor';
    geometries.push(chevFloor.geometry);
    group.add(chevFloor);
    // Raised central chevron stepping island slab (subtle two-tier Leela reflection depth!)
    const chevMid = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.54, 0.07, pd * 0.54), chevMat);
    chevMid.position.copy(s2t(pc[0], pc[1], z0 + 0.365));
    chevMid.receiveShadow = true;
    geometries.push(chevMid.geometry);
    group.add(chevMid);
    // Thin translucent mirror water film letting the bold black-and-white chevron shine vividly through!
    const filmGeo = new THREE.PlaneGeometry(pw - 0.06, pd - 0.06);
    filmGeo.rotateX(-Math.PI / 2);
    geometries.push(filmGeo);
    const filmMat = new THREE.MeshPhysicalMaterial({
      color: '#a8e4e0', transparent: true, opacity: 0.24, roughness: 0.03,
      metalness: 0.08, clearcoat: 1.0, envMapIntensity: 1.9, depthWrite: false,
    });
    materials.push(filmMat);
    const film = new THREE.Mesh(filmGeo, filmMat);
    film.position.copy(s2t(pc[0], pc[1], z0 + 0.43));
    film.renderOrder = 2;
    film.name = 'vlc-water-leela-chevron-pool';
    group.add(film);

    // 4 Carved Dark-Granite Tiered DEEPSTAMBH Ceremonial Oil-Lamp Pillars rising straight from the pool!
    for (const [dx, dy] of [[-4.8, -4.4], [-4.8, 4.4], [4.8, -4.4], [4.8, 4.4]]) {
      const lx = pc[0] + dx, ly = pc[1] + dy;
      addBox(darkStoneB, lx - 0.55, ly - 0.55, z0 + 0.32, lx + 0.55, ly + 0.55, z0 + 0.85, cGranite);
      addCyl(darkStoneB, lx, ly, z0 + 0.85, z0 + 1.15, 0.44, 0.28, 8, cGraniteLt);
      addCyl(darkStoneB, lx, ly, z0 + 1.15, z0 + 2.65, 0.24, 0.16, 8, cGranite);
      // 3 protruding oil-lamp bracket tiers!
      for (const [tz, tr] of [[1.55, 0.44], [2.05, 0.38], [2.55, 0.34]]) {
        addCyl(darkStoneB, lx, ly, z0 + tz, z0 + tz + 0.12, tr, tr * 0.72, 8, cGraniteLt);
        for (let b = 0; b < 4; b++) {
          const ba = (b / 4) * Math.PI * 2;
          addSphere(lampGlowB, lx + Math.cos(ba) * tr * 0.88, ly + Math.sin(ba) * tr * 0.88, z0 + tz + 0.18, 0.08, 0.08, 0.11, 6, 4, cFlame);
        }
      }
      // Crown ceremonial copper-brass fire bowl w/ warm flickering flame globe!
      addCyl(goldB, lx, ly, z0 + 2.65, z0 + 2.92, 0.22, 0.36, 10, cGold);
      addSphere(lampGlowB, lx, ly, z0 + 3.08, 0.20, 0.20, 0.28, 8, 6, cFlame);
    }

    // ---- Carved White-Marble HATHI (Elephant) Fountain in Concentric Chevron Basin (ref video f_05.jpg!) ----
    const ef = lp.elephantFountain || [162.5, 11.5];
    const ex = ef[0] + 1.2, ey = ef[1] + 2.4;
    addCyl(marbleB, ex, ey, z0 + 0.16, z0 + 0.50, 2.88, 2.95, 20, cMarble);
    // Raised outer octagonal/circular marble curb rim around the visible chevron water basin!
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      addRotBox(marbleB, ex + Math.cos(a) * 2.74, ey + Math.sin(a) * 2.74, z0 + 0.58, 0.36, 1.18, 0.18, a, cMarble);
    }
    const eBasin = new THREE.Mesh(new THREE.CircleGeometry(2.60, 24), chevMat);
    eBasin.rotation.x = -Math.PI / 2;
    eBasin.position.copy(s2t(ex, ey, z0 + 0.53));
    geometries.push(eBasin.geometry);
    group.add(eBasin);
    const eWat = new THREE.Mesh(new THREE.CircleGeometry(2.58, 24), filmMat);
    eWat.rotation.x = -Math.PI / 2;
    eWat.position.copy(s2t(ex, ey, z0 + 0.60));
    eWat.renderOrder = 2;
    geometries.push(eWat.geometry);
    group.add(eWat);
    // Stepped lotus marble pedestal
    addCyl(marbleB, ex, ey, z0 + 0.48, z0 + 1.05, 1.08, 0.92, 12, cMarbleWarm);
    // Sculpted white-marble Royal Ceremonial Elephant (facing NE toward chevron courtyard!)
    const hf = new Frame2D(ex, ey, z0 + 1.05, 0.65);
    // 4 sturdy carved column legs
    for (const [lu, lv] of [[-0.42, -0.28], [0.42, -0.28], [-0.42, 0.28], [0.42, 0.28]]) {
      hf.cyl(marbleB, lu, lv, 0.0, 0.72, 0.16, 0.14, 8, cMarble);
    }
    // Rounded barrel torso + gilded royal saddle cloth (jhul)!
    addSphere(marbleB, ...hf.pt(0, 0, 0.95), 0.78, 0.48, 0.52, 10, 7, cMarble);
    hf.box(goldB, -0.35, -0.49, 0.76, 0.35, 0.49, 1.44, cGold);
    // Broad sculpted head, flapping ears, twin ivory tusks & gracefully raised trumpeting trunk!
    addSphere(marbleB, ...hf.pt(0.76, 0, 1.24), 0.38, 0.35, 0.38, 10, 6, cMarble);
    addSphere(marbleB, ...hf.pt(0.62, -0.38, 1.25), 0.20, 0.08, 0.32, 7, 5, cMarbleWarm);
    addSphere(marbleB, ...hf.pt(0.62, 0.38, 1.25), 0.20, 0.08, 0.32, 7, 5, cMarbleWarm);
    addBeam(marbleB, hf.pt(0.95, -0.17, 1.05), hf.pt(1.32, -0.22, 1.18), 0.045, cIvory, 6);
    addBeam(marbleB, hf.pt(0.95, 0.17, 1.05), hf.pt(1.32, 0.22, 1.18), 0.045, cIvory, 6);
    const trunkPts = [[1.04, 0, 1.12], [1.28, 0, 1.04], [1.46, 0, 1.28], [1.44, 0, 1.62], [1.56, 0, 1.78]];
    for (let i = 0; i < trunkPts.length - 1; i++) {
      addBeam(marbleB, hf.pt(...trunkPts[i]), hf.pt(...trunkPts[i + 1]), 0.11 - i * 0.015, cMarble, 8);
    }
    // Arching shimmering water jet spouting from trunk tip into the chevron basin!
    const jetMat = new THREE.MeshPhysicalMaterial({
      color: '#e8fbfc', emissive: '#9fe2e8', emissiveIntensity: 0.25,
      transparent: true, opacity: 0.80, roughness: 0.12, depthWrite: false,
    });
    materials.push(jetMat);
    const arcPts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const p = hf.pt(1.56 + t * 0.92, 0, 1.78 + Math.sin(t * Math.PI) * 0.72 - t * 2.25);
      arcPts.push(s2t(p[0], p[1], p[2]));
    }
    const arcGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 16, 0.055, 6, false);
    geometries.push(arcGeo);
    const arcMesh = new THREE.Mesh(arcGeo, jetMat);
    group.add(arcMesh);
    fountainJets.push(arcMesh);

    // Royal Canary palms & cypresses framing Surya Mahal lakeside terrace
    for (const [px, py] of [[159, 41], [176, 41], [150, 9], [182, 36], [182, 15]]) {
      heritagePlants.push({ species: 'palm_canary', x: px, y: py, z: z0 + 0.12, scale: 0.86 });
    }
    for (const [lx, ly, lz, dist] of [[160, 26, 4.5, 42], [170.5, 26, 3.8, 36], [164, 14, 3.0, 26]]) {
      pointLights.push({
        light: { pos: s2t(lx, ly, z0 + lz), color: 0xffc975, distance: dist, decay: 1.45, intensity: 0 },
        role: 'palace',
      });
    }
  }

  // ============================================================================
  // 3. BHOJTAL RAJ GHATS — Bhopal Upper Lake Royal Stepped Ghats & Chhatris
  // ============================================================================
  for (const ghat of h.bhojtalGhats || []) {
    const zLand = -0.58;
    const wz = spec.lake.waterZ;
    const w = ghat.width || 18.0;
    const hw = w * 0.5;
    const f = new Frame2D(ghat.pos[0], ghat.pos[1], zLand, ghat.yaw || 0);
    // Wide upper royal arrival terrace + solid submerged masonry foundation skirt (zero grass poking through!)
    f.box(sandB, -hw - 1.8, -5.2, -1.65, hw + 1.8, 0.85, 0.18, cSand, 2.6, 0.90);
    pushWalkFrameQuad(f, -hw - 1.4, -5.0, hw + 1.4, 0.85, 0.18);
    // 8 generous stepped sandstone & marble ghat stairs descending right into the lake water!
    const steps = 8;
    const runTotal = ghat.id === 'ghat-east-bhojtal' ? 12.2 : 6.4;
    const dropTotal = (zLand + 0.22) - (wz - 0.36);
    for (let s = 0; s < steps; s++) {
      const v0 = 0.7 + (s / steps) * runTotal;
      const v1 = 0.7 + ((s + 1) / steps) * runTotal + 0.16;
      const topZ = 0.22 - ((s + 1) / steps) * dropTotal;
      f.box(s % 2 === 0 ? sandB : marbleB, -hw, v0, -1.85, hw, v1, topZ, s % 2 === 0 ? cSandHoney : cMarbleWarm, 2.4);
      if (zLand + topZ > wz + 0.08) {
        pushWalkFrameQuad(f, -hw + 0.2, v0, hw - 0.2, v1, topZ);
      }
    }
    // Flanking stepped sandstone buttress piers & TWIN OCTAGONAL WHITE-MARBLE HINDU CHHATRIS!
    for (const side of [-1, 1]) {
      const cu = side * (hw + 1.8);
      f.box(sandB, cu - 2.1, -3.6, -1.6, cu + 2.1, 2.2, 0.55, cSandDeep, 2.4, 0.85);
      addChhatri(marbleB, goldB, lampGlowB, ...f.pt(cu, -0.6, 0.55), 1.85, 2.55, cMarble, cSand, cGold, true);
      // Warm brass diya lamp bollards lining ghat stairs
      for (let b = 0; b < 3; b++) {
        const bv = 1.8 + b * (runTotal * 0.28);
        const bz = 0.10 - b * 0.24;
        const bp = f.pt(side * (hw - 0.45), bv, bz);
        addCyl(sandB, bp[0], bp[1], bp[2] - 0.5, bp[2] + 0.85, 0.18, 0.14, 8, cSandDeep);
        addCyl(goldB, bp[0], bp[1], bp[2] + 0.85, bp[2] + 1.02, 0.14, 0.22, 8, cGold);
        addSphere(lampGlowB, bp[0], bp[1], bp[2] + 1.14, 0.13, 0.13, 0.18, 7, 5, cFlame);
      }
    }
    pointLights.push({
      light: { pos: s2t(...f.pt(0, 1.5, 3.6)), color: 0xffca76, distance: 34, decay: 1.5, intensity: 0 },
      role: 'ghat',
    });
  }

  // ============================================================================
  // 4. INTERLAKEN FIUME AARE SWISS BRIDGES & BERNESE OBERLAND CHALETS
  // ============================================================================
  const aare = h.aareSwiss;
  if (aare) {
    const wz = spec.lake.waterZ;
    // A. Traditional Swiss Covered Wooden Footbridge (Kapellbrücke style over West Aare Reach!)
    if (aare.coveredBridge) {
      const cb = aare.coveredBridge;
      const halfSpan = (cb.span || 26) * 0.5;
      const hw = (cb.width || 4.4) * 0.5;
      // Rotate so local U spans NORTH-SOUTH across the East-West Aare West channel!
      const f = new Frame2D(cb.pos[0], cb.pos[1], -0.45, (cb.yaw || 0) + Math.PI * 0.5);
      // Heavy dressed limestone river piers & abutments
      for (const pu of [-halfSpan + 0.5, -5.2, 5.2, halfSpan - 0.5]) {
        f.box(darkStoneB, pu - 0.85, -hw - 0.25, -2.6, pu + 0.85, hw + 0.25, 0.65, cGraniteLt, 2.2, 0.82);
      }
      // Subtle arched heavy timber bridge deck (walkable!)
      const segs = 12;
      for (let i = 0; i < segs; i++) {
        const u0 = -halfSpan + (i / segs) * (halfSpan * 2);
        const u1 = -halfSpan + ((i + 1) / segs) * (halfSpan * 2);
        const um = (u0 + u1) * 0.5;
        const archZ = 0.62 + Math.cos((um / halfSpan) * Math.PI * 0.5) * 0.72;
        f.box(woodB, u0, -hw, archZ - 0.36, u1 + 0.04, hw, archZ, cTimber, 2.0);
        // Side timber parapet boards
        f.box(woodB, u0, -hw - 0.14, archZ, u1 + 0.04, -hw + 0.08, archZ + 0.98, cTimberDk, 1.8);
        f.box(woodB, u0, hw - 0.08, archZ, u1 + 0.04, hw + 0.14, archZ + 0.98, cTimberDk, 1.8);
        pushWalkFrameQuad(f, u0, -hw + 0.1, u1, hw - 0.1, archZ);
        // Overflowing crimson Swiss geranium flower boxes hanging along BOTH outside rails!
        if (i >= 1 && i <= segs - 2 && i % 2 === 1) {
          for (const side of [-1, 1]) {
            const fv = side * (hw + 0.30);
            f.box(woodB, um - 0.72, fv - 0.18, archZ + 0.72, um + 0.72, fv + 0.18, archZ + 0.98, cTimber);
            for (let g = -2; g <= 2; g++) {
              const gp = f.pt(um + g * 0.26, fv, archZ + 1.08);
              addSphere(tulipStemB, gp[0], gp[1], gp[2] - 0.04, 0.16, 0.16, 0.14, 6, 4, rgb('#2e6632'));
              addSphere(tulipCupB, gp[0], gp[1], gp[2] + 0.08, 0.12, 0.12, 0.10, 6, 4, g % 2 === 0 ? cRed : rgb('#ef4f7c'));
            }
          }
        }
      }
      // Timber roof support posts, cross trusses & warm interior hanging lanterns
      for (let u = -halfSpan + 1.8; u <= halfSpan - 1.8; u += 3.6) {
        const az = 0.62 + Math.cos((u / halfSpan) * Math.PI * 0.5) * 0.72;
        for (const side of [-1, 1]) {
          f.box(woodB, u - 0.12, side * (hw - 0.02) - 0.12, az + 0.95, u + 0.12, side * (hw - 0.02) + 0.12, az + 2.55, cTimberDk);
        }
        f.box(woodB, u - 0.10, -hw, az + 2.45, u + 0.10, hw, az + 2.66, cTimber);
        if (Math.abs(u) < 9) {
          addSphere(lampGlowB, ...f.pt(u, 0, az + 2.28), 0.13, 0.13, 0.16, 6, 4, cFlame);
        }
      }
      // Steep pitched dark-shingle Swiss gable roof overhanging both flower-box parapets!
      f.gableRoof(roofB, -halfSpan - 0.8, halfSpan + 0.8, -hw - 0.88, hw + 0.88, 3.65, 5.85, cShingle, 1.6);
      f.gableWall(woodB, -halfSpan - 0.5, -hw - 0.6, hw + 0.6, 3.65, 5.75, false, cTimberDk);
      f.gableWall(woodB, halfSpan + 0.5, -hw - 0.6, hw + 0.6, 3.65, 5.75, true, cTimberDk);
      pointLights.push({
        light: { pos: s2t(cb.pos[0], cb.pos[1], 2.4), color: 0xffca78, distance: 26, decay: 1.5, intensity: 0 },
        role: 'bridge',
      });
    }

    // B. Ornate Arched Stone-and-Iron Bridge spanning East Aare Reach ([165, -48])
    if (aare.eastStoneBridge) {
      const eb = aare.eastStoneBridge;
      const hs = (eb.span || 26) * 0.5;
      const hw = (eb.width || 4.2) * 0.5;
      const f = new Frame2D(eb.pos[0], eb.pos[1], -0.45, (eb.yaw || -1.25) + Math.PI * 0.5);
      for (const pu of [-hs + 0.6, 0, hs - 0.6]) {
        f.box(sandB, pu - 0.9, -hw - 0.2, -2.5, pu + 0.9, hw + 0.2, 0.55, cMarbleBase);
      }
      f.arch(sandB, -hs + 1.0, -0.6, -hw, hw, 0.15, 1.48, 1.72, 10, cMarbleWarm);
      f.arch(sandB, 0.6, hs - 1.0, -hw, hw, 0.15, 1.48, 1.72, 10, cMarbleWarm);
      f.box(sandB, -hs, -hw, 1.45, hs, hw, 1.78, cMarble);
      pushWalkFrameQuad(f, -hs, -hw + 0.1, hs, hw - 0.1, 1.78);
      for (const side of [-1, 1]) {
        const rv = side * (hw - 0.12);
        f.box(ironB, -hs, rv - 0.05, 2.74, hs, rv + 0.05, 2.84, cIron);
        f.box(ironB, -hs, rv - 0.04, 1.98, hs, rv + 0.04, 2.04, cIron);
        for (let u = -hs + 0.8; u <= hs - 0.8; u += 1.4) {
          f.box(ironB, u - 0.04, rv - 0.04, 1.78, u + 0.04, rv + 0.04, 2.78, cIron);
        }
        for (const lu of [-hs + 0.8, 0, hs - 0.8]) {
          const lp = f.pt(lu, rv, 1.78);
          addCyl(ironB, lp[0], lp[1], lp[2], lp[2] + 2.35, 0.07, 0.045, 8, cIron);
          addSphere(lampGlowB, lp[0], lp[1], lp[2] + 2.48, 0.16, 0.16, 0.20, 7, 5, cFlame);
        }
      }
    }

    // B2. Graceful arched white-stone footbridge spanning Surya Channel ([-18, -172]) where south path crosses!
    {
      const sf = new Frame2D(-18.0, -172.0, -0.48, 0.0);
      const hs = 12.2, hw = 1.95;
      for (const pu of [-hs + 0.5, hs - 0.5]) sf.box(marbleB, pu - 0.7, -hw - 0.2, -2.5, pu + 0.7, hw + 0.2, 0.55, cMarbleBase);
      sf.arch(marbleB, -hs + 0.8, hs - 0.8, -hw, hw, 0.12, 1.42, 1.68, 12, cMarbleWarm);
      sf.box(marbleB, -hs, -hw, 1.42, hs, hw, 1.72, cMarble);
      pushWalkFrameQuad(sf, -hs, -hw, hs, hw, 1.72);
      for (const side of [-1, 1]) {
        const rv = side * (hw - 0.10);
        sf.box(ironB, -hs, rv - 0.04, 2.62, hs, rv + 0.04, 2.70, cIron);
        for (let u = -hs + 1.0; u <= hs - 1.0; u += 1.6) sf.box(ironB, u - 0.03, rv - 0.03, 1.72, u + 0.03, rv + 0.03, 2.64, cIron);
      }
    }

    // C. 4 Bernese Oberland Timber Riverside Chalets with Deep Eaves, Mint-Green Shutters & Geranium Balconies!
    const cSwissTerra = rgb('#8f4830');
    const cMintShut = rgb('#86b599');
    const cWhiteTrim = rgb('#f4f1ea');
    for (let chIdx = 0; chIdx < (aare.chalets || []).length; chIdx++) {
      const ch = aare.chalets[chIdx];
      const useLungernStyle = chIdx % 2 === 1; // Lake Lungern terracotta-brown roof + mint-green/white shutters (Photo 7!)
      const gz = sampler.landHeight(ch.pos[0], ch.pos[1]);
      const f = new Frame2D(ch.pos[0], ch.pos[1], gz, ch.yaw || 0);
      const hw = ch.size[0] * 0.5, hd = ch.size[1] * 0.5;
      // Dressed pale-cream stucco & alpine stone ground floor plinth
      f.box(marbleB, -hw, -hd, -0.35, hw, hd, 2.85, cMarbleWarm, 2.4, 0.86);
      // Warm dark oiled Bernese timber upper storey + loft gable
      f.box(woodB, -hw - 0.16, -hd - 0.16, 2.85, hw + 0.16, hd + 0.16, 5.75, useLungernStyle ? cTimberDk : cTimber, 2.0, 0.88);
      f.gableWall(woodB, -hw - 0.16, -hd - 0.16, hd + 0.16, 5.75, 8.65, false, useLungernStyle ? cTimberDk : cTimber);
      f.gableWall(woodB, hw + 0.16, -hd - 0.16, hd + 0.16, 5.75, 8.65, true, useLungernStyle ? cTimberDk : cTimber);
      // Generous deeply overhanging Alpine gable roof (terracotta-brown Swiss tile on Lungern chalets!)
      f.gableRoof(roofB, -hw - 1.55, hw + 1.55, -hd - 1.45, hd + 1.45, 5.25, 8.85, useLungernStyle ? cSwissTerra : cShingle, 1.6);
      // Carved stone chimney
      f.box(darkStoneB, hw * 0.35, -hd * 0.25, 6.2, hw * 0.35 + 0.78, -hd * 0.25 + 0.78, 9.55, cGraniteLt);
      // Wrap-around carved wooden balcony on river-facing front (-v & +v) overflowing w/ organic geraniums!
      for (const vs of [-1, 1]) {
        const bv0 = vs > 0 ? hd : -hd - 1.25;
        const bv1 = vs > 0 ? hd + 1.25 : -hd;
        const railV = vs > 0 ? hd + 1.18 : -hd - 1.18;
        f.box(woodB, -hw - 0.3, bv0, 2.75, hw + 0.3, bv1, 2.98, cTimberDk);
        f.box(woodB, -hw - 0.3, railV - 0.08, 2.98, hw + 0.3, railV + 0.08, 3.88, cTimber);
        // Flower troughs + delicate multi-floret crimson/rose/white geranium spills!
        for (let u = -hw + 1.1; u <= hw - 1.1; u += 2.2) {
          for (let fl = -2; fl <= 2; fl++) {
            const fu = u + fl * 0.22;
            const gp = f.pt(fu, railV + vs * (0.20 + Math.abs(fl) * 0.03), 3.92 - Math.abs(fl) * 0.04);
            addSphere(tulipStemB, gp[0], gp[1], gp[2] - 0.05, 0.14, 0.13, 0.13, 5, 4, rgb('#2c632e'));
            addSphere(tulipCupB, gp[0], gp[1] + vs * 0.04, gp[2] + 0.07, 0.11, 0.10, 0.09, 5, 4,
              (Math.abs(Math.round(u)) + fl) % 3 === 0 ? rgb('#f05288') : (Math.abs(fl) === 2 ? cWhiteTrim : cRed));
          }
          // Crisp white-trimmed shuttered windows (with Lake Lungern mint-green shutters!)
          f.box(marbleB, u - 0.64, vs * (hd + 0.03) - 0.05, 0.98, u + 0.64, vs * (hd + 0.03) + 0.05, 2.28, cWhiteTrim);
          f.box(winGlowB, u - 0.54, vs * (hd + 0.05) - 0.06, 1.05, u + 0.54, vs * (hd + 0.05) + 0.06, 2.22, cWinAmber);
          f.box(marbleB, u - 0.64, vs * (hd + 0.19) - 0.05, 3.88, u + 0.64, vs * (hd + 0.19) + 0.05, 5.12, cWhiteTrim);
          f.box(winGlowB, u - 0.54, vs * (hd + 0.21) - 0.06, 3.95, u + 0.54, vs * (hd + 0.21) + 0.06, 5.05, cWinAmber);
          if (useLungernStyle) {
            for (const ss of [-0.82, 0.82]) {
              f.box(tulipStemB, u + ss - 0.20, vs * (hd + 0.06) - 0.05, 1.04, u + ss + 0.20, vs * (hd + 0.06) + 0.05, 2.22, cMintShut);
              f.box(tulipStemB, u + ss - 0.20, vs * (hd + 0.22) - 0.05, 3.94, u + ss + 0.20, vs * (hd + 0.22) + 0.05, 5.06, cMintShut);
            }
          }
        }
      }
      pushObsFrameBox(f, -hw - 0.4, -hd - 0.4, hw + 0.4, hd + 0.4, 0, 6.0);
    }
    // Suppress unused variable warning cleanly
    void wz;
  }

  // ============================================================================
  // 5. LUGANO LAKESIDE PROMENADE, WOODEN JETTY, IRON RAILING & SPRING TULIP BEDS
  // ============================================================================
  const lug = h.luganoPromenade;
  if (lug) {
    const wz = spec.lake.waterZ;
    // A. Weathered Swiss Timber Boating Jetty & Tall Dark Mooring Pilings (matching Lugano photo!)
    if (lug.jetty) {
      const jt = lug.jetty;
      const sx = jt.start[0], sy = jt.start[1], ex = jt.end[0], ey = jt.end[1];
      const len = Math.hypot(ex - sx, ey - sy);
      const yaw = Math.atan2(ey - sy, ex - sx);
      const hw = (jt.width || 3.2) * 0.5;
      const zDeck = wz + 0.62;
      const f = new Frame2D(sx, sy, zDeck, yaw);
      // Slatted weathered timber deck + subtle cross T-head at tip
      f.box(woodB, 0, -hw, -0.16, len, hw, 0.04, cJetty, 1.8);
      f.box(woodB, len - 2.6, -hw - 2.4, -0.16, len + 0.4, hw + 2.4, 0.04, cJetty, 1.8);
      // Gentle transition ramp down from promenade (-0.56) to jetty deck (-0.73)
      pushWalkFrameQuad(f, -0.4, -hw, len + 0.4, hw, 0.04);
      pushWalkFrameQuad(f, len - 2.6, -hw - 2.4, len + 0.4, hw + 2.4, 0.04);
      // Tall weathered dark wooden mooring pilings rising above deck + under-deck support piles!
      for (let u = 1.5; u <= len; u += 3.6) {
        for (const side of [-1, 1]) {
          const pv = side * (hw + 0.14);
          const p = f.pt(u, pv, 0);
          addCyl(woodB, p[0], p[1], wz - 2.2, zDeck + 0.12, 0.13, 0.12, 8, cTimberDk);
          if (u > 6.5) {
            // Iconic Lugano tall slender mooring post rising 1.65 m above lake deck!
            addCyl(woodB, p[0], p[1], zDeck + 0.12, zDeck + 1.68, 0.12, 0.095, 8, cTimberDk);
            addCyl(goldB, p[0], p[1], zDeck + 1.68, zDeck + 1.76, 0.10, 0.04, 8, cMarbleBase);
          }
        }
      }
      // 2 Cheerful Red-and-White Swiss Lake Boats bobbing right beside the Lugano jetty!
      for (const [bu, bv, byaw, ph] of [[len - 1.0, hw + 4.1, 0.25, 1.1], [len - 5.2, -hw - 2.1, -0.32, 2.7]]) {
        const bg = new THREE.Group();
        const b1 = makeBucket();
        addBox(b1, -0.82, -1.9, -0.08, 0.82, 1.4, 0.44, cIvory);
        addBox(b1, -0.85, -1.92, 0.24, 0.85, 1.42, 0.48, cRed);
        pushTri(b1, [-0.82, 1.4, 0.44], [0.82, 1.4, 0.44], [0, 2.45, 0.54], [0, 0, 1], [0, 0], [1, 0], [0.5, 1], cRed);
        addBox(b1, -0.68, -1.1, 0.34, 0.68, -0.5, 0.56, cIvory);
        addBox(b1, -0.68, 0.2, 0.34, 0.68, 0.75, 0.56, cIvory);
        const geo = buildBucketGeo(b1); geometries.push(geo);
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.04 });
        materials.push(mat);
        const m = new THREE.Mesh(geo, mat); m.castShadow = true;
        bg.add(m);
        const wp = f.pt(bu, bv, 0);
        bg.position.copy(s2t(wp[0], wp[1], wz));
        bg.rotation.y = byaw;
        group.add(bg);
        animatedBoats.push({ mesh: bg, baseY: wz, ph, amp: 0.026 });
      }
    }

    // B. Ornate Charcoal Wrought-Iron Scrollwork Lugano Promenade Railing (west & east shore segments!)
    const railRuns = [
      [[-132, -23.6], [-116.2, -23.2]],
      [[-111.8, -23.2], [-97.8, -23.4]],
      [[104.0, -24.2], [126.0, -25.0]],
    ];
    for (const [pA, pB] of railRuns) {
      const dx = pB[0] - pA[0], dy = pB[1] - pA[1];
      const len = Math.hypot(dx, dy);
      const yaw = Math.atan2(dy, dx);
      const rf = new Frame2D(pA[0], pA[1], -0.52, yaw);
      rf.box(ironB, 0, -0.05, 0.96, len, 0.05, 1.04, cIron);
      rf.box(ironB, 0, -0.04, 0.14, len, 0.04, 0.20, cIron);
      rf.box(ironB, 0, -0.035, 0.76, len, 0.035, 0.81, cIron);
      for (let u = 0; u <= len + 0.01; u += 1.65) {
        rf.box(ironB, u - 0.055, -0.055, 0, u + 0.055, 0.055, 1.12, cIron);
        addSphere(ironB, ...rf.pt(u, 0, 1.16), 0.075, 0.075, 0.075, 6, 4, cIron);
      }
      // Subtle filigree diamond scrollwork balusters
      for (let u = 0.42; u < len - 0.2; u += 0.55) {
        rf.box(ironB, u - 0.018, -0.018, 0.18, u + 0.018, 0.018, 0.96, cIron);
        if (Math.round(u * 2) % 2 === 0) {
          addBeam(ironB, rf.pt(u - 0.22, 0, 0.48), rf.pt(u, 0, 0.76), 0.018, cIron, 5);
          addBeam(ironB, rf.pt(u, 0, 0.76), rf.pt(u + 0.22, 0, 0.48), 0.018, cIron, 5);
          addBeam(ironB, rf.pt(u - 0.22, 0, 0.48), rf.pt(u, 0, 0.20), 0.018, cIron, 5);
          addBeam(ironB, rf.pt(u, 0, 0.20), rf.pt(u + 0.22, 0, 0.48), 0.018, cIron, 5);
        }
      }
    }

    // C. Lugano Sculpted Stone Monument on Natural Rugged Boulder Plinth amidst Tulips ([-122, -16.2])
    if (lug.monument) {
      const [mx, my] = lug.monument.pos;
      const mz = sampler.landHeight(mx, my);
      // Circular stone curb planter filled w/ rose & white tulips
      addCyl(marbleB, mx, my, mz, mz + 0.28, 2.35, 2.28, 16, cMarbleBase);
      // Multi-faceted natural alpine granite boulder plinth
      addSphere(darkStoneB, mx, my, mz + 0.85, 1.25, 1.05, 0.95, 8, 5, cGranite);
      addSphere(darkStoneB, mx - 0.45, my + 0.22, mz + 0.52, 0.78, 0.65, 0.58, 7, 4, cGraniteLt);
      addSphere(darkStoneB, mx + 0.48, my - 0.18, mz + 0.58, 0.72, 0.68, 0.62, 7, 4, cGraniteMoss);
      // Abstract bronze-tinted marble neoclassical memorial figure atop boulder
      addCyl(marbleB, mx, my, mz + 1.62, mz + 1.88, 0.48, 0.42, 10, cMarbleWarm);
      addCyl(marbleB, mx, my, mz + 1.88, mz + 3.05, 0.28, 0.20, 10, cMarble);
      addSphere(marbleB, mx, my, mz + 3.30, 0.22, 0.20, 0.26, 8, 6, cMarble);
      // Tiered spiral pom-pom Lugano cypress topiaries flanking the monument!
      for (const [tx, ty] of [[mx - 4.2, my + 0.8], [mx + 4.4, my + 0.8], [-108.5, -16.0]]) {
        const tz = sampler.landHeight(tx, ty);
        addCyl(woodB, tx, ty, tz, tz + 3.1, 0.14, 0.08, 7, cTimberDk);
        for (const [pz, pr] of [[1.15, 0.78], [1.98, 0.62], [2.72, 0.46], [3.32, 0.28]]) {
          addSphere(tulipStemB, tx, ty, tz + pz, pr, pr, pr * 0.62, 9, 6, rgb('#25532c'));
        }
      }
    }

    // D. 6 Lush Spring Lugano Tulip Promenade Beds (crimson, rose-pink, magenta, butter-cream & white cups!)
    const tulipPalette = [
      rgb('#d92638'), rgb('#f25c84'), rgb('#c92a8e'), rgb('#f8e6a0'), rgb('#faf7f0'), rgb('#ee6b3b'),
    ];
    for (const bed of lug.tulipBeds || []) {
      const bz = sampler.landHeight(bed.pos[0], bed.pos[1]);
      const bf = new Frame2D(bed.pos[0], bed.pos[1], bz, bed.yaw || 0);
      const hw = bed.w * 0.5, hd = bed.d * 0.5;
      bf.box(marbleB, -hw - 0.14, -hd - 0.14, -0.05, hw + 0.14, hd + 0.14, 0.26, cMarbleBase);
      bf.box(darkStoneB, -hw, -hd, 0.05, hw, hd, 0.24, rgb('#3c3024')); // Rich dark garden soil
      const rows = Math.max(3, Math.round(bed.d * 2.1));
      const cols = Math.max(9, Math.round(bed.w * 2.2));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const u = -hw + 0.28 + ((c + (rnd() - 0.5) * 0.55) / Math.max(1, cols - 1)) * (bed.w - 0.56);
          const v = -hd + 0.26 + ((r + (rnd() - 0.5) * 0.55) / Math.max(1, rows - 1)) * (bed.d - 0.52);
          const sh = 0.30 + rnd() * 0.22;
          const p = bf.pt(u, v, 0.22);
          // Lush strap-like emerald tulip stem + base leaves
          addCyl(tulipStemB, p[0], p[1], p[2], p[2] + sh, 0.026, 0.018, 4, rgb('#2e6c34'));
          if ((r + c) % 2 === 0) {
            addSphere(tulipStemB, p[0], p[1], p[2] + 0.12, 0.12, 0.09, 0.16, 5, 3, rgb('#397c3c'));
          }
          // Vivid sculpted spring tulip cup blossom!
          const bandCol = tulipPalette[(r + Math.floor((c / cols) * 3)) % tulipPalette.length];
          addCyl(tulipCupB, p[0], p[1], p[2] + sh - 0.02, p[2] + sh + 0.15, 0.048, 0.092, 6, bandCol);
        }
      }
    }
  }

  // ============================================================================
  // 6. INTERLAKEN FRIENDSHIP JAPANESE WATERFALL BOULDERS, TŌRŌ LANTERN & ROPE RAIL
  // ============================================================================
  const koi = h.koiGarden;
  if (koi) {
    const wf = koi.waterfallPos || [59.0, 108.4];
    const wz = koi.waterZ ?? 0.28;
    // Multi-tier rugged CRAGGY mossy granite waterfall boulder ledges (cleanly parted so BOTH foamy cascades shine!)
    const rocks = [
      // Left framing crag buttress (west of main cascade x=58.4)
      [wf[0] - 5.2, wf[1] - 0.3, wz + 0.95, 2.1, 1.7, 1.55, 1.1, cGranite],
      [wf[0] - 2.3, wf[1] - 0.2, wz + 1.05, 1.45, 1.35, 1.65, 2.3, cGraniteLt],
      // Right framing crag buttress (east of main cascade)
      [wf[0] + 2.1, wf[1] - 0.3, wz + 1.25, 2.2, 1.7, 1.95, 3.7, cGranite],
      [wf[0] + 4.4, wf[1] - 0.9, wz + 0.88, 1.9, 1.6, 1.45, 4.9, cGraniteMoss],
      // Recessed upper stepped cliff flanking the high cascade chute (y = wf[1] + 1.4..2.8)
      [wf[0] - 2.2, wf[1] + 1.9, wz + 2.85, 2.4, 1.9, 2.35, 5.6, cGraniteMoss],
      [wf[0] + 2.5, wf[1] + 2.0, wz + 3.05, 2.5, 1.9, 2.55, 6.8, cGranite],
      [wf[0] - 4.8, wf[1] + 1.6, wz + 2.30, 2.2, 1.8, 1.95, 7.4, cGraniteLt],
      // Natural angular shoreline boulders framing the emerald Koi pond (never blocking waterfall sightline!)
      [48.8, 102.2, wz + 0.32, 1.35, 1.05, 0.72, 8.2, cGraniteLt],
      [51.4, 107.0, wz + 0.52, 1.48, 1.18, 0.92, 9.1, cGranite],
      [65.2, 103.5, wz + 0.45, 1.45, 1.22, 0.86, 10.5, cGraniteMoss],
      [57.2, 92.2, wz + 0.24, 1.15, 0.88, 0.56, 11.3, cGraniteLt],
    ];
    for (const [rx, ry, rz, sx, sy, sz, seed, rc] of rocks) {
      addCraggyRock(darkStoneB, rx, ry, rz, sx, sy, sz, seed, rc);
    }
    // Lush bright-green ferns / maple foliage cascading behind the waterfall cliff!
    heritagePlants.push(
      { species: 'tree_shade', x: wf[0] - 2.6, y: wf[1] + 3.8, z: wz + 2.1, scale: 0.96 },
      { species: 'shrub_flowering', x: wf[0] - 5.2, y: wf[1] + 1.2, z: wz + 1.0, scale: 0.95 },
      { species: 'grass_ornamental', x: wf[0] - 2.4, y: wf[1] + 1.4, z: wz + 1.8, scale: 1.15 },
      { species: 'grass_ornamental', x: wf[0] + 2.7, y: wf[1] + 0.9, z: wz + 1.5, scale: 1.10 },
    );

    // Authentic Carved Granite TŌRŌ Pedestal Stone Lantern firmly grounded on a dry mossy stone peninsula (NEVER floating!)
    const lx = 53.2, ly = 92.6;
    const lz = Math.max(wz + 0.42, sampler.landHeight(lx, ly) + 0.05);
    // Solid wide granite rock-terrace footing reaching deep into pond bed (zero gap from any angle!)
    addCraggyRock(darkStoneB, lx, ly, lz - 0.45, 1.48, 1.32, 0.75, 14.2, cGraniteMoss);
    addBox(darkStoneB, lx - 0.64, ly - 0.64, wz - 0.85, lx + 0.64, ly + 0.64, lz + 0.34, cGranite);
    // Carved lotus-petal circular base cushion
    addSphere(darkStoneB, lx, ly, lz + 0.48, 0.54, 0.54, 0.22, 10, 5, cGraniteLt);
    // Tall smooth tapered cylindrical granite pillar (sao) w/ decorative central band ring!
    addCyl(darkStoneB, lx, ly, lz + 0.62, lz + 1.88, 0.22, 0.20, 12, rgb('#b6b9bc'));
    addCyl(darkStoneB, lx, ly, lz + 1.22, lz + 1.32, 0.26, 0.26, 12, cGraniteLt);
    // Carved flared hexagonal middle platform (chūdai)
    addCyl(darkStoneB, lx, ly, lz + 1.88, lz + 2.18, 0.24, 0.52, 6, cGranite);
    addCyl(darkStoneB, lx, ly, lz + 2.18, lz + 2.30, 0.54, 0.50, 6, cGraniteLt);
    // Hollowed stone firebox (hibukuro) w/ 4 corner mullions & warm glowing candle heart!
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      addCyl(darkStoneB, lx + Math.cos(a) * 0.28, ly + Math.sin(a) * 0.28, lz + 2.30, lz + 2.86, 0.068, 0.064, 6, cGranite);
    }
    addSphere(lampGlowB, lx, ly, lz + 2.58, 0.16, 0.16, 0.20, 8, 6, cFlame);
    // Sweeping flared square/hexagonal upturned pagoda umbrella roof (kasa)!
    addCyl(darkStoneB, lx, ly, lz + 2.84, lz + 3.04, 0.78, 0.62, 6, cGranite);
    addCyl(darkStoneB, lx, ly, lz + 3.04, lz + 3.34, 0.62, 0.26, 6, cGraniteLt);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addSphere(darkStoneB, lx + Math.cos(a) * 0.74, ly + Math.sin(a) * 0.74, lz + 2.94, 0.12, 0.12, 0.10, 6, 4, cGranite);
    }
    // Pointed sacred lotus-bud jewel finial (hōju)!
    addSphere(darkStoneB, lx, ly, lz + 3.52, 0.20, 0.20, 0.22, 8, 6, cGraniteLt);
    addCyl(darkStoneB, lx, ly, lz + 3.68, lz + 3.96, 0.08, 0.01, 6, cGranite);

    // Rustic wooden viewing-path posts connected by sagging hemp rope rail (ref photo 6 bottom-right!)
    const ropePts = [[47.0, 91.5], [49.4, 92.2], [51.8, 92.8], [54.2, 93.4], [56.6, 93.8]];
    const cRope = rgb('#c2b294');
    for (let i = 0; i < ropePts.length; i++) {
      const [px, py] = ropePts[i];
      const pz = sampler.landHeight(px, py);
      addCyl(woodB, px, py, pz - 0.12, pz + 0.78, 0.065, 0.058, 7, cTimber);
      if (i < ropePts.length - 1) {
        const [nx, ny] = ropePts[i + 1];
        const nz = sampler.landHeight(nx, ny);
        for (let s = 0; s < 5; s++) {
          const t0 = s / 5, t1 = (s + 1) / 5;
          const sag0 = Math.sin(t0 * Math.PI) * 0.14;
          const sag1 = Math.sin(t1 * Math.PI) * 0.14;
          addBeam(fabricB,
            [px + (nx - px) * t0, py + (ny - py) * t0, pz + (nz - pz) * t0 + 0.66 - sag0],
            [px + (nx - px) * t1, py + (ny - py) * t1, pz + (nz - pz) * t1 + 0.66 - sag1],
            0.022, cRope, 5);
        }
      }
    }
    pointLights.push({
      light: { pos: s2t(lx, ly, lz + 2.58), color: 0xffca72, distance: 14, decay: 1.6, intensity: 0 },
      role: 'lantern',
    });
  }

  // ---- Build & Attach All Batched Heritage Meshes ----
  const stoneTex = viewer.synth?.make('stone', { base: '#f0ece4', alt: '#d5cdc0', seed: 71 });
  const jaliTex = makeJaliLatticeTex();
  const sheeshTex = makeSheeshMahalTex();
  if (jaliTex) materials.push(jaliTex);
  if (sheeshTex) materials.push(sheeshTex);

  const woodTex = viewer.synth?.make('wood', { base: '#7d5638', alt: '#4e331f', seed: 53 });
  // Deep architectural slate-glass base in daylight -> shifts seamlessly to glowing warm golden amber at golden/dusk/aurora!
  const winMat = new THREE.MeshStandardMaterial({
    color: '#253948', emissive: new THREE.Color('#ffbe5e'),
    emissiveIntensity: 0.08, roughness: 0.09, metalness: 0.36, envMapIntensity: 1.75,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    vertexColors: true, color: '#fff8e4', emissive: new THREE.Color('#ffbe4a'),
    emissiveIntensity: 1.2, roughness: 0.15,
  });
  const sheeshMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: sheeshTex, color: '#f6d88c', emissive: new THREE.Color('#d99b36'),
    emissiveIntensity: 0.28, roughness: 0.22, metalness: 0.65, envMapIntensity: 1.8,
  });
  const marbleMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.18, 0.18), roughness: 0.28, metalness: 0.02,
    clearcoat: 0.28, clearcoatRoughness: 0.32, envMapIntensity: 1.15,
  });
  const sandMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.66, metalness: 0.02, envMapIntensity: 0.92,
  });

  const defs = [
    ['vlc-heritage-marble', marbleB, marbleMat, true],
    ['vlc-heritage-sandstone', sandB, sandMat, true],
    ['vlc-heritage-granite', darkStoneB, new THREE.MeshStandardMaterial({
      vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
      normalScale: new THREE.Vector2(0.65, 0.65), roughness: 0.84, metalness: 0.04,
    }), true],
    ['vlc-heritage-gold', goldB, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.20, metalness: 0.90, envMapIntensity: 1.9,
    }), true],
    ['vlc-heritage-timber', woodB, new THREE.MeshStandardMaterial({
      vertexColors: true, map: woodTex?.map || null, normalMap: woodTex?.normalMap || null,
      roughness: 0.72, metalness: 0.02,
    }), true],
    ['vlc-heritage-roof', roofB, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.76, metalness: 0.04,
    }), true],
    ['vlc-heritage-iron', ironB, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.36, metalness: 0.82, envMapIntensity: 1.3,
    }), true],
    ['vlc-heritage-fabric', fabricB, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.84, metalness: 0.0, side: THREE.DoubleSide,
    }), true],
    ['vlc-heritage-jali', jaliB, new THREE.MeshStandardMaterial({
      vertexColors: true, map: jaliTex, roughness: 0.56, metalness: 0.08,
    }), true],
    ['vlc-heritage-sheesh', sheeshB, sheeshMat, false],
    ['vlc-heritage-windows', winGlowB, winMat, false],
    ['vlc-heritage-lamps', lampGlowB, lampMat, false],
    ['vlc-heritage-tulip-stems', tulipStemB, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.68,
    }), false],
    ['vlc-heritage-tulip-cups', tulipCupB, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.42, envMapIntensity: 1.05,
    }), false],
  ];

  for (const [name, b, mat, shadow] of defs) {
    materials.push(mat);
    if (!b.pos.length) continue;
    const geo = buildBucketGeo(b);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    if (name === 'vlc-heritage-tulip-stems' || name === 'vlc-heritage-tulip-cups') mesh.userData.skipPlanarRefl = true;
    group.add(mesh);
  }

  const walkGeo = new THREE.BufferGeometry();
  walkGeo.setAttribute('position', new THREE.Float32BufferAttribute(walkPos, 3));
  const obsGeo = new THREE.BufferGeometry();
  obsGeo.setAttribute('position', new THREE.Float32BufferAttribute(obsPos, 3));
  geometries.push(walkGeo, obsGeo);

  return {
    group,
    walkGeometry: walkGeo,
    obstacleGeometry: obsGeo,
    heritagePlants,
    lightDefs: pointLights.map((p) => p.light),
    update(time) {
      for (const b of animatedBoats) {
        b.mesh.position.y = b.baseY + Math.sin(time * 1.55 + b.ph) * b.amp;
        b.mesh.rotation.z = Math.sin(time * 1.1 + b.ph) * 0.025;
        b.mesh.rotation.x = Math.cos(time * 1.3 + b.ph) * 0.016;
      }
      for (const j of fountainJets) {
        const s = 0.96 + 0.06 * Math.sin(time * 7.5);
        j.scale.set(1, s, 1);
      }
    },
    updateLighting(gradeName, rain = 0) {
      const dark = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora';
      const wMap = { day: 0.02, overcast: 0.14, golden: 1.15, sunset: 2.6, dusk: 3.5, night: 4.4, aurora: 3.9 };
      const lMap = { day: 0.45, overcast: 1.4, golden: 3.2, sunset: 6.2, dusk: 7.0, night: 8.2, aurora: 7.6 };
      winMat.color.set(dark ? '#ffe0a6' : gradeName === 'golden' ? '#9e7c58' : '#243a4c');
      winMat.emissiveIntensity = (wMap[gradeName] ?? 0.05) + rain * 0.35;
      lampMat.emissiveIntensity = (lMap[gradeName] ?? 0.6) + rain * 0.8;
      sheeshMat.emissiveIntensity = dark ? 1.55 : gradeName === 'golden' ? 0.78 : 0.24;
      marbleMat.roughness = 0.28 * (1 - rain * 0.62);
      sandMat.roughness = 0.66 * (1 - rain * 0.58);
      for (const { light, role } of pointLights) {
        if (role === 'palace') {
          light.intensity = gradeName === 'aurora' ? 28 : gradeName === 'night' ? 30 : gradeName === 'dusk' ? 24 : gradeName === 'sunset' ? 22 : gradeName === 'golden' ? 12 : 0;
        } else if (role === 'ghat') {
          light.intensity = dark ? 18 : gradeName === 'golden' ? 8 : 0;
        } else if (role === 'bridge') {
          light.intensity = dark ? 14 : gradeName === 'golden' ? 6 : 0;
        } else {
          light.intensity = dark ? 9 : gradeName === 'golden' ? 4 : 0;
        }
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
