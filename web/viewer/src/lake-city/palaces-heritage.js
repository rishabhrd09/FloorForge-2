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
  addBeam, addBox, addCyl, addGraniteBoulder, addRotBox, addSphere, buildBucketGeo, Frame2D,
  makeBucket, pushQuad, pushTri, rgb, s2t,
} from './geo.js';
import {
  addCrossedCard, calibratedRgb, chainCompile, getHeritageMarbleTex, getHeritageSandstoneTex, getNeutralTex,
  getPietraDuraTex, makeFlowerSprayCardTex, makeHeritageWindowTex, patchBotanicalCard, patchGraniteRock,
  patchShorelineWetBand, patchStaggeredWindows,
} from './pbr.js';
import { evalGerstnerWave, waveSlopeToLocalPitchRoll } from './physics.js';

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
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  // Crisp 512x512 pierced Rajasthani sandstone/marble lotus-star jali screen (recess above dielectric 0.032 floor)
  ctx.fillStyle = '#33261c';
  ctx.fillRect(0, 0, S, S);
  const s = 64;
  // Deep shadow rim + carved sunlit stone fretwork (8-point star & rosette)
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? '#9c7e56' : '#d8c29d';
    ctx.lineWidth = pass === 0 ? 15 : 9;
    const off = pass === 0 ? 2 : 0;
    for (let y = 0; y <= S; y += s) {
      for (let x = 0; x <= S; x += s) {
        const cx = x + s * 0.5 + off, cy = y + s * 0.5 + off;
        ctx.beginPath();
        ctx.moveTo(cx, y + off);
        ctx.lineTo(x + s + off, cy);
        ctx.lineTo(cx, y + s + off);
        ctx.lineTo(x + off, cy);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + off, y + off, s * 0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, s * 0.17, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  // Carved outer border frame molding
  ctx.strokeStyle = '#c5a678';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, S - 18, S - 18);
  ctx.strokeStyle = '#7c6240';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, S - 40, S - 40);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSheeshMahalTex() {
  if (typeof document === 'undefined') return null;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  // Antiqued burnished gold-leaf & convex tikri-mirror Sheesh Mahal royal relief wall
  const gr = ctx.createLinearGradient(0, 0, 0, S);
  gr.addColorStop(0, '#6e491c');
  gr.addColorStop(0.28, '#aa7a2e');
  gr.addColorStop(0.62, '#c8993e');
  gr.addColorStop(1, '#5d3a15');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, S, S);
  // 3 recessed scalloped golden arch alcoves with intricate mirror mosaic
  for (let b = 0; b < 3; b++) {
    const bx = b * 168 + 14;
    const bw = 148;
    const bh = 460;
    ctx.save();
    ctx.fillStyle = '#3b2410';
    ctx.fillRect(bx, 26, bw, bh);
    ctx.beginPath();
    ctx.moveTo(bx + 10, 476);
    ctx.lineTo(bx + 10, 128);
    ctx.quadraticCurveTo(bx + 10, 68, bx + bw * 0.5, 42);
    ctx.quadraticCurveTo(bx + bw - 10, 68, bx + bw - 10, 128);
    ctx.lineTo(bx + bw - 10, 476);
    ctx.closePath();
    const agr = ctx.createRadialGradient(bx + bw * 0.5, 290, 14, bx + bw * 0.5, 260, 200);
    agr.addColorStop(0, '#f3ce76');
    agr.addColorStop(0.55, '#b8832c');
    agr.addColorStop(1, '#5a3812');
    ctx.fillStyle = agr;
    ctx.fill();
    ctx.clip();
    // Delicate faceted convex tikri mirror rosettes & diamond lattice
    for (let y = 58; y < 470; y += 28) {
      for (let x = bx + 20; x < bx + bw - 12; x += 28) {
        const spark = ((x + y) % 56 === 0);
        ctx.fillStyle = spark ? '#fff5d6' : '#e6c57a';
        ctx.beginPath();
        ctx.moveTo(x, y - 7); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 6, y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(72,42,14,0.65)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
    // Carved antique-brass scalloped arch surround
    ctx.strokeStyle = '#dfba64';
    ctx.lineWidth = 5;
    ctx.strokeRect(bx + 4, 24, bw - 8, bh);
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

// Smooth sculpted 16-segment fluted Hindu / Rajputana bulbous onion-lotus dome + inverted-lotus padmakosha + tiered gilded kalash!
function addLotusDome(stoneB, goldB, cx, cy, zBase, radius, height, cDome, cGold, fluted = true) {
  const segU = 16;
  const prof = [
    [0.86, 0.00],
    [0.95, 0.11],
    [1.03, 0.24],
    [1.05, 0.37],
    [1.00, 0.50],
    [0.88, 0.63],
    [0.70, 0.75],
    [0.48, 0.85],
    [0.27, 0.93],
    [0.12, 0.99],
    [0.02, 1.03],
  ];
  const segV = prof.length - 1;
  // Chamfered carved ring molding at dome spring line
  addCyl(stoneB, cx, cy, zBase - 0.06, zBase + 0.06, radius * 0.94, radius * 0.88, 16, [cDome[0] * 0.92, cDome[1] * 0.92, cDome[2] * 0.92]);
  const ptAt = (iu, iv) => {
    const a = (iu / segU) * Math.PI * 2;
    const [rf, zf] = prof[iv];
    const fl = fluted ? (1 + 0.036 * Math.cos(a * segU * 0.5)) : 1;
    const r = radius * rf * fl;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, zBase + zf * height];
  };
  const normAt = (iu, iv) => {
    const a = (iu / segU) * Math.PI * 2;
    const prev = prof[Math.max(0, iv - 1)];
    const next = prof[Math.min(segV, iv + 1)];
    const dr = (next[0] - prev[0]) * radius;
    const dz = (next[1] - prev[1]) * height;
    const len = Math.hypot(dr, dz) || 1;
    const nr = dz / len;
    const nz = -dr / len;
    return [Math.cos(a) * nr, Math.sin(a) * nr, nz];
  };
  const pushSmoothQuad = (p0, p1, p2, p3, n0, n1, n2, n3, u0, u1, v0, v1, col) => {
    const pushV = (p, n, uv) => {
      stoneB.pos.push(p[0], p[2], -p[1]);
      stoneB.nor.push(n[0], n[2], -n[1]);
      stoneB.uv.push(uv[0], uv[1]);
      stoneB.col.push(col[0], col[1], col[2]);
    };
    pushV(p0, n0, [u0, v0]); pushV(p1, n1, [u1, v0]); pushV(p2, n2, [u1, v1]);
    pushV(p0, n0, [u0, v0]); pushV(p2, n2, [u1, v1]); pushV(p3, n3, [u0, v1]);
  };
  for (let iv = 0; iv < segV; iv++) {
    const z0f = prof[iv][1], z1f = prof[iv + 1][1];
    for (let iu = 0; iu < segU; iu++) {
      const p0 = ptAt(iu, iv), p1 = ptAt(iu + 1, iv), p2 = ptAt(iu + 1, iv + 1), p3 = ptAt(iu, iv + 1);
      const n0 = normAt(iu, iv), n1 = normAt(iu + 1, iv), n2 = normAt(iu + 1, iv + 1), n3 = normAt(iu, iv + 1);
      const am = ((iu + 0.5) / segU) * Math.PI * 2;
      const shade = 0.94 + 0.06 * (fluted ? Math.cos(am * segU * 0.5) : 1);
      const col = [cDome[0] * shade, cDome[1] * shade, cDome[2] * shade];
      pushSmoothQuad(p0, p1, p2, p3, n0, n1, n2, n3, iu / segU, (iu + 1) / segU, z0f, z1f, col);
    }
  }
  // Sculpted inverted-lotus padmakosha cap + tiered antique-brass kalash spire!
  const zTop = zBase + height * 0.97;
  addCyl(stoneB, cx, cy, zTop - height * 0.04, zTop + height * 0.05, radius * 0.30, radius * 0.14, 16, [cDome[0] * 0.90, cDome[1] * 0.90, cDome[2] * 0.90]);
  addCyl(goldB, cx, cy, zTop + height * 0.04, zTop + height * 0.11, radius * 0.22, radius * 0.09, 12, cGold);
  addSphere(goldB, cx, cy, zTop + height * 0.16, radius * 0.13, radius * 0.13, radius * 0.10, 12, 7, cGold);
  addCyl(goldB, cx, cy, zTop + height * 0.22, zTop + height * 0.26, radius * 0.055, radius * 0.09, 10, cGold);
  addSphere(goldB, cx, cy, zTop + height * 0.30, radius * 0.08, radius * 0.08, radius * 0.07, 10, 6, cGold);
  addCyl(goldB, cx, cy, zTop + height * 0.34, zTop + height * 0.52, radius * 0.032, 0.004, 8, cGold);
}

// Complete octagonal domed Rajput / Hindu Chhatri pavilion (8 fluted columns, cusped lintels, sloped chhajja eaves, 16-seg lotus dome, kalash)
function addChhatri(stoneB, goldB, glowB, cx, cy, zBase, radius, colH, cStone, cTrim, cGold, withLamp = true) {
  // Stepped octagonal chamfered plinth
  addCyl(stoneB, cx, cy, zBase, zBase + 0.18, radius * 1.12, radius * 1.07, 8, cTrim, 1.8, true, 0.86);
  addCyl(stoneB, cx, cy, zBase + 0.18, zBase + 0.34, radius * 1.04, radius * 1.00, 8, cStone, 1.8, true, 0.92);
  const pR = radius * 0.84;
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = cx + Math.cos(a) * pR, py = cy + Math.sin(a) * pR;
    pts.push([px, py]);
    // Carved lotus base, tapered octagonal shaft & corbel bracket capital
    addCyl(stoneB, px, py, zBase + 0.34, zBase + 0.56, radius * 0.125, radius * 0.088, 8, cTrim);
    addCyl(stoneB, px, py, zBase + 0.56, zBase + 0.34 + colH - 0.28, radius * 0.074, radius * 0.065, 8, cStone);
    addCyl(stoneB, px, py, zBase + 0.34 + colH - 0.28, zBase + 0.34 + colH, radius * 0.078, radius * 0.135, 8, cTrim);
  }
  // Scalloped horizontal lintel beams tying adjacent pillars together
  const zEave = zBase + 0.34 + colH;
  for (let i = 0; i < 8; i++) {
    const pA = pts[i], pB = pts[(i + 1) % 8];
    addBeam(stoneB, [pA[0], pA[1], zEave - 0.16], [pB[0], pB[1], zEave - 0.16], radius * 0.055, cTrim, 6);
  }
  // Chamfered stringcourse frieze & overhanging sloped chhajja eave skirt
  addCyl(stoneB, cx, cy, zEave - 0.18, zEave + 0.18, radius * 0.96, radius * 0.96, 8, cTrim);
  addCyl(stoneB, cx, cy, zEave - 0.18, zEave + 0.15, radius * 1.36, radius * 0.98, 8, cTrim, 1.6, false, 0.84);
  // Stepped octagonal drum collar beneath 16-seg lotus dome
  addCyl(stoneB, cx, cy, zEave + 0.18, zEave + 0.30, radius * 0.92, radius * 0.88, 16, cTrim);
  addCyl(stoneB, cx, cy, zEave + 0.30, zEave + 0.58, radius * 0.84, radius * 0.82, 16, cStone);
  addLotusDome(stoneB, goldB, cx, cy, zEave + 0.56, radius * 0.84, radius * 1.02, cStone, cGold, true);
  if (withLamp && glowB) {
    // Hanging antique-brass chandelier lantern inside dome (slender chain + brass crown + subtle warm candle heart!)
    addCyl(goldB, cx, cy, zEave - 0.42, zEave + 0.18, 0.015, 0.015, 6, cGold);
    addCyl(goldB, cx, cy, zEave - 0.44, zEave - 0.35, radius * 0.13, radius * 0.05, 8, cGold);
    addSphere(glowB, cx, cy, zEave - 0.54, radius * 0.085, radius * 0.085, radius * 0.12, 8, 5, rgb('#ffdc94'));
    addCyl(goldB, cx, cy, zEave - 0.70, zEave - 0.62, radius * 0.02, radius * 0.09, 8, cGold);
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

// High-detail craggy stratified alpine granite boulder (shared angular ridge/strata builder in geo.js)
function addCraggyRock(out, cx, cy, cz, rx, ry, rz, seed, col, waterZ = null) {
  addGraniteBoulder(out, cx, cy, cz, rx, ry, rz, seed, col, waterZ, 18, 12);
}

function makePoolTileTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  // Authentic hand-laid Udaipur emerald-jade & Makrana marble submerged pool mosaic (zero fake neon glow dots!)
  const gr = ctx.createLinearGradient(0, 0, 256, 256);
  gr.addColorStop(0, '#27595a');
  gr.addColorStop(0.5, '#2f6b6a');
  gr.addColorStop(1, '#224f54');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 256, 256);
  const rndT = mulberry32(41209);
  const step = 16;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const v = (rndT() - 0.5) * 18;
      const isAccent = ((x / step) + (y / step)) % 4 === 0;
      const r = Math.max(20, Math.min(95, (isAccent ? 56 : 42) + v));
      const g = Math.max(60, Math.min(138, (isAccent ? 114 : 98) + v));
      const b = Math.max(62, Math.min(136, (isAccent ? 112 : 96) + v));
      ctx.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  // Fine honed limestone mortar grout lines
  ctx.strokeStyle = 'rgba(205,218,210,0.22)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i <= 256; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 2.0);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHeritagePalaces(viewer, spec, sampler, sharedUniforms = null) {
  const h = spec.heritage || {};
  const rnd = mulberry32((spec.seed || 2026) ^ 0x77ab31);
  const group = new THREE.Group();
  group.name = 'lake-city-heritage';
  const geometries = [];
  const materials = [];
  const walkPos = [];
  const obsPos = [];
  const heritagePlants = [];
  const heritageObstacles = [];
  const heritageSeats = [];
  const pointLights = [];
  const animatedBoats = [];
  const fountainJets = [];
  let tajInfo = null;
  let rajpathSamples = [];
  let isolaWalkPts = [];

  const pushWalkBox = (x0, y0, x1, y1, z) => {
    walkPos.push(
      x0, z, -y0, x1, z, -y0, x1, z, -y1,
      x0, z, -y0, x1, z, -y1, x0, z, -y1,
    );
  };
  // Guarantees strict upward Three.js Y-up normal (+Y) so Walker.groundHeight() ALWAYS catches flat & ramped quads!
  const pushWalkQuadUp = (a, b, c, d) => {
    const ux = b[0] - a[0], uy = b[2] - a[2], uz = -(b[1] - a[1]);
    const vx = c[0] - a[0], vy = c[2] - a[2], vz = -(c[1] - a[1]);
    const ny = uz * vx - ux * vz;
    if (ny >= 0) {
      walkPos.push(
        a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1],
        a[0], a[2], -a[1], c[0], c[2], -c[1], d[0], d[2], -d[1],
      );
    } else {
      walkPos.push(
        a[0], a[2], -a[1], c[0], c[2], -c[1], b[0], b[2], -b[1],
        a[0], a[2], -a[1], d[0], d[2], -d[1], c[0], c[2], -c[1],
      );
    }
  };
  const pushWalkFrameQuad = (f, u0, v0, u1, v1, w) => {
    pushWalkQuadUp(f.pt(u0, v0, w), f.pt(u1, v0, w), f.pt(u1, v1, w), f.pt(u0, v1, w));
  };
  const pushObsQuadBoth = (a, b, c, d) => {
    obsPos.push(
      a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1],
      a[0], a[2], -a[1], c[0], c[2], -c[1], d[0], d[2], -d[1],
      a[0], a[2], -a[1], c[0], c[2], -c[1], b[0], b[2], -b[1],
      a[0], a[2], -a[1], d[0], d[2], -d[1], c[0], c[2], -c[1],
    );
  };
  const pushObsFrameBox = (f, u0, v0, u1, v1, w0, w1, withTop = false) => {
    const p = [
      f.pt(u0, v0, w0), f.pt(u1, v0, w0), f.pt(u1, v1, w0), f.pt(u0, v1, w0),
      f.pt(u0, v0, w1), f.pt(u1, v0, w1), f.pt(u1, v1, w1), f.pt(u0, v1, w1),
    ];
    const faces = withTop
      ? [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]
      : [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    for (const [i0, i1, i2, i3] of faces) {
      const a = p[i0], b = p[i1], c = p[i2], d = p[i3];
      obsPos.push(
        a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1],
        a[0], a[2], -a[1], c[0], c[2], -c[1], d[0], d[2], -d[1],
      );
    }
  };
  // Unit-UV recessed arched heritage window panel (zero cropped tiling — crisp arched mullions & graded interior!)
  const addWindowPanel = (f, u0, u1, v, w0, w1, facingPosV = true, col = [1, 1, 1]) => {
    const a = f.pt(u0, v, w0), b = f.pt(u1, v, w0), c = f.pt(u1, v, w1), d = f.pt(u0, v, w1);
    const n = facingPosV ? [-f.s, f.c, 0] : [f.s, -f.c, 0];
    if (facingPosV) {
      pushQuad(winGlowB, b, a, d, c, n, [0, 0], [1, 0], [1, 1], [0, 1], col);
    } else {
      pushQuad(winGlowB, a, b, c, d, n, [0, 0], [1, 0], [1, 1], [0, 1], col);
    }
  };

  // Shared batched geometry buckets for razor-fast draw calls & clean Cycles GLB export!
  const marbleB = makeBucket();    // Weathered Makrana marble (Raj Niwas, Rajpath Setu, chhatris, elephant fountain)
  const pietraDuraB = makeBucket();// Inlaid Pietra Dura palace marble floors (Raj Niwas courtyard, Darbar Hall, Rajpath Setu deck)
  const sandB = makeBucket();      // Weathered honey Jaisalmer sandstone (Surya Mahal, Bhojtal ghats, Isola Lotus Walk)
  const darkStoneB = makeBucket(); // Carved granite (deepstambh lamp pillars, Tōrō lantern, river piers)
  const koiRockB = makeBucket();   // High-detail wet mossy alpine granite boulders at Interlaken Koi waterfall (+0.28 waterZ!)
  const goldB = makeBucket();      // Antique burnished brass kalash finials, deepstambh, jhumar chandeliers & urlis
  const woodB = makeBucket();      // Aged rosewood, coffered palace ceilings, alpine chalet timber, Kapellbrücke & Lugano jetty
  const roofB = makeBucket();      // Dark Swiss wood shingles & warm slate roofs
  const ironB = makeBucket();      // Ornate charcoal wrought-iron Lugano promenade railing & arch ironwork
  const fabricB = makeBucket();    // Handloom ivory drapes, royal Mewar crimson carpets & saffron silk bolsters
  const winGlowB = makeBucket();   // Recessed arched palace & chalet windows (graded chamber glow!)
  const lampGlowB = makeBucket();  // Chandelier hearts, deepstambh embers, chhatri lamps, Tōrō candle box
  const jaliB = makeBucket();      // Crisp 512² pierced carved stone jali lattice panels
  const sheeshB = makeBucket();    // Antiqued gold-and-mirror Sheesh Mahal royal alcoves
  const tulipStemB = makeBucket(); // Lush emerald tulip stems & foliage
  const tulipCupB = makeBucket();  // Vivid Lugano spring tulip cups
  const chaletFlowerB = makeBucket(); // Crossed alpha-tested botanical flower sprays for Aare chalets & Raj Niwas Charbagh!
  const gardenGrassB = makeBucket();  // Manicured emerald Mughal Charbagh lawn parterres at Raj Niwas Lake Palace!
  const channelWaterB = makeBucket(); // Animated flowing optical water in palace aqueduct, Jharna basins, Nahr, Charbagh rills & Jal-Nali!
  const splashRingB = makeBucket();   // Concentric expanding basin splash ripples at every ballistic jet impact point!

  // Calibrated non-toyish architectural heritage palette (linear dielectric Y strictly in [0.032, 0.84])
  const cMarble = calibratedRgb('#dfd8cb', 1.0, 0.54, 0.76);
  const cMarbleWarm = calibratedRgb('#d1c6b3', 1.0, 0.44, 0.66);
  const cMarbleBase = calibratedRgb('#b8ac99', 1.0, 0.34, 0.54);
  const cSand = calibratedRgb('#d6bc96', 1.0, 0.40, 0.64);
  const cSandHoney = calibratedRgb('#c8a77b', 1.0, 0.32, 0.54);
  const cSandDeep = calibratedRgb('#a88356', 1.0, 0.20, 0.38);
  const cGranite = calibratedRgb('#5a5f63', 1.0, 0.08, 0.16);
  const cGraniteLt = calibratedRgb('#7f8488', 1.0, 0.16, 0.28);
  const cGraniteMoss = calibratedRgb('#4a5846', 1.0, 0.06, 0.14);
  const cGold = rgb('#c99c3e');
  const cRosewood = calibratedRgb('#4f3422', 1.0, 0.040, 0.12);
  const cTimber = calibratedRgb('#7c583a', 1.0, 0.080, 0.24);
  const cTimberDk = calibratedRgb('#63462e', 1.0, 0.060, 0.17);
  const cJetty = calibratedRgb('#857564', 1.0, 0.14, 0.26);
  const cShingle = calibratedRgb('#494440', 1.0, 0.056, 0.16);
  const cIron = calibratedRgb('#2c3238', 1.0, 0.036, 0.08);
  const cIvory = calibratedRgb('#e4ded2', 1.0, 0.56, 0.78);
  const cSaffron = calibratedRgb('#c87628', 1.0, 0.16, 0.38);
  const cCrimson = calibratedRgb('#6e2024', 1.0, 0.044, 0.14);
  const cTerracotta = calibratedRgb('#b55d24', 1.0, 0.11, 0.28);
  const cWinAmber = rgb('#f6d496');
  const cFlame = rgb('#ffca5e');
  const cRed = calibratedRgb('#b62d34', 1.0, 0.09, 0.24);
  const cWhite = [1, 1, 1];

  // Reusable sculpted antique-brass ceremonial Deepstambh lamp pillar helper
  const addBrassDeepstambh = (x, y, zBase, scale = 1.0) => {
    const s = scale;
    addCyl(marbleB, x, y, zBase, zBase + 0.34 * s, 0.42 * s, 0.34 * s, 8, cMarbleWarm);
    addCyl(goldB, x, y, zBase + 0.34 * s, zBase + 0.52 * s, 0.28 * s, 0.16 * s, 10, cGold);
    addCyl(goldB, x, y, zBase + 0.52 * s, zBase + 1.85 * s, 0.11 * s, 0.075 * s, 10, cGold);
    for (const [hz, hr] of [[0.92, 0.30], [1.32, 0.25], [1.72, 0.21]]) {
      addCyl(goldB, x, y, zBase + hz * s, zBase + (hz + 0.07) * s, hr * 0.55 * s, hr * s, 10, cGold);
      for (let k = 0; k < 4; k++) {
        const ka = (k / 4) * Math.PI * 2 + hz;
        addSphere(lampGlowB, x + Math.cos(ka) * hr * 0.82 * s, y + Math.sin(ka) * hr * 0.82 * s, zBase + (hz + 0.11) * s, 0.038 * s, 0.038 * s, 0.055 * s, 6, 4, cFlame);
      }
    }
    addCyl(goldB, x, y, zBase + 1.85 * s, zBase + 2.08 * s, 0.08 * s, 0.22 * s, 10, cGold);
    addSphere(lampGlowB, x, y, zBase + 2.18 * s, 0.09 * s, 0.09 * s, 0.13 * s, 8, 5, cFlame);
  };

  // ============================================================================
  // SHARED PHYSICALLY-BASED HERITAGE HYDRAULIC & FOUNTAIN ENGINE (Raj Niwas + Surya Mahal!)
  //   - 1-draw-call Rayleigh-Plateau ballistic fountain jets (vlc-surya-jharna-jets)
  //   - 1-draw-call concentric capillary impact ripples (vlc-surya-fountain-spray)
  //   - 1-draw-call GPU airborne splash droplets & fine aerated mist (vlc-heritage-fountain-droplets)
  //   - Dual daylight sun + warm evening/Diwali courtyard golden backlighting across ALL palace water!
  // ============================================================================
  const heritageWaterUniforms = {
    uTime: { value: 0 },
    uWindDir: sharedUniforms?.uWindDir || { value: new THREE.Vector2(0.84, 0.54) },
    uWindStrength: sharedUniforms?.uWindStrength || { value: 1.0 },
    uSunDir: sharedUniforms?.uSunDir || { value: new THREE.Vector3(0.4, 0.6, 0.5).normalize() },
    uSunCol: sharedUniforms?.uSunCol || { value: new THREE.Color('#fff1d6') },
    uSunIntensity: sharedUniforms?.uSunIntensity || { value: 1.05 },
    uCitySnow: sharedUniforms?.uCitySnow || { value: 0.0 },
    uDayLift: { value: 1.0 },
    uWarmGlow: { value: 0.25 },
    uSkyZenith: { value: new THREE.Color('#164d8e') },
    uSkyHorizon: { value: new THREE.Color('#96bee0') },
  };
  const poolUniforms = { uPoolTime: heritageWaterUniforms.uTime, uPoolGlow: heritageWaterUniforms.uWarmGlow };
  const suryaJetB = makeBucket();
  const sprayEmitters = [];

  const addChannelWaterQuad = (x0, y0, x1, y1, zW, flowAlongX = true) => {
    const lenX = Math.max(0.2, x1 - x0);
    const lenY = Math.max(0.2, y1 - y0);
    const uLen = flowAlongX ? lenX : lenY;
    const vLen = flowAlongX ? lenY : lenX;
    const uv0 = [0, 0], uv1 = [flowAlongX ? uLen * 0.45 : vLen * 0.45, 0];
    const uv2 = [flowAlongX ? uLen * 0.45 : vLen * 0.45, flowAlongX ? vLen * 0.45 : uLen * 0.45];
    const uv3 = [0, flowAlongX ? vLen * 0.45 : uLen * 0.45];
    pushQuad(channelWaterB, [x0, y0, zW], [x1, y0, zW], [x1, y1, zW], [x0, y1, zW], [0, 0, 1], uv0, uv1, uv2, uv3, cWhite);
  };
  const addChannelWaterDisc = (cx, cy, zW, rad, segs = 16) => {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p0 = [cx, cy, zW];
      const p1 = [cx + Math.cos(a0) * rad, cy + Math.sin(a0) * rad, zW];
      const p2 = [cx + Math.cos(a1) * rad, cy + Math.sin(a1) * rad, zW];
      pushTri(channelWaterB, p0, p1, p2, [0, 0, 1], [0.5, 0.5], [0.5 + Math.cos(a0) * 0.5, 0.5 + Math.sin(a0) * 0.5], [0.5 + Math.cos(a1) * 0.5, 0.5 + Math.sin(a1) * 0.5], cWhite);
    }
  };
  const addSplashRipple = (wx, wy, wz, rad = 0.52) => {
    pushQuad(splashRingB,
      [wx - rad, wy - rad, wz + 0.014], [wx + rad, wy - rad, wz + 0.014],
      [wx + rad, wy + rad, wz + 0.014], [wx - rad, wy + rad, wz + 0.014],
      [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cWhite);
  };
  const addSprayEmitter = (wx, wy, wz, radius = 0.24, power = 1.0, droplets = 12, mist = 3) => {
    sprayEmitters.push({ x: wx, y: wy, z: wz, radius, power, droplets, mist });
  };

  // Crossed double-ribbon ballistic gravity parabola + automatic basin splash ripple & airborne droplet registration!
  const addArchingJet = (p0, p1, apexLift = 0.65, rad = 0.045, splashRad = 0.48, emitDrops = true) => {
    const segs = 14;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const s = i / segs;
      pts.push([
        p0[0] + (p1[0] - p0[0]) * s,
        p0[1] + (p1[1] - p0[1]) * s,
        p0[2] + (p1[2] - p0[2]) * s + 4.0 * s * (1.0 - s) * apexLift,
      ]);
    }
    for (let i = 0; i < segs; i++) {
      const s0 = i / segs, s1 = (i + 1) / segs;
      const a = pts[i], b = pts[i + 1];
      const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      const ux = tx / tl, uy = ty / tl, uz = tz / tl;
      let r1x = -uy, r1y = ux, r1z = 0;
      let rl = Math.hypot(r1x, r1y);
      if (rl < 1e-3) { r1x = 1; r1y = 0; rl = 1; }
      r1x /= rl; r1y /= rl;
      const r2x = uy * r1z - uz * r1y;
      const r2y = uz * r1x - ux * r1z;
      const r2z = ux * r1y - uy * r1x;
      const w0 = rad * (0.72 + 1.55 * s0 * s0);
      const w1 = rad * (0.72 + 1.55 * s1 * s1);
      for (const [rx, ry, rz, nx, ny, nz] of [
        [r1x, r1y, r1z, r2x, r2y, r2z],
        [r2x, r2y, r2z, r1x, r1y, r1z],
      ]) {
        const p0L = [a[0] - rx * w0, a[1] - ry * w0, a[2] - rz * w0];
        const p0R = [a[0] + rx * w0, a[1] + ry * w0, a[2] + rz * w0];
        const p1R = [b[0] + rx * w1, b[1] + ry * w1, b[2] + rz * w1];
        const p1L = [b[0] - rx * w1, b[1] - ry * w1, b[2] - rz * w1];
        pushQuad(suryaJetB, p0L, p0R, p1R, p1L, [nx, ny, nz], [0, s0], [1, s0], [1, s1], [0, s1], cWhite);
      }
    }
    if (splashRad > 0.05) {
      addSplashRipple(p1[0], p1[1], p1[2], splashRad);
      if (emitDrops) addSprayEmitter(p1[0], p1[1], p1[2] + 0.02, splashRad * 0.36, Math.min(1.15, 0.58 + apexLift * 0.55), 14, 0);
    }
  };

  // Vertical crowning lotus fountain plume (crossed tapered aerated water column + apex sparkle mist!)
  const addVerticalPlume = (cx, cy, zBase, height = 0.85, baseRad = 0.042, spreadRad = 0.14) => {
    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const s0 = i / segs, s1 = (i + 1) / segs;
      const z0p = zBase + s0 * height, z1p = zBase + s1 * height;
      const w0 = baseRad + spreadRad * Math.pow(s0, 1.35);
      const w1 = baseRad + spreadRad * Math.pow(s1, 1.35);
      for (const [rx, ry, nx, ny] of [[1, 0, 0, 1], [0, 1, 1, 0], [0.707, 0.707, -0.707, 0.707]]) {
        pushQuad(suryaJetB,
          [cx - rx * w0, cy - ry * w0, z0p], [cx + rx * w0, cy + ry * w0, z0p],
          [cx + rx * w1, cy + ry * w1, z1p], [cx - rx * w1, cy - ry * w1, z1p],
          [nx, ny, 0], [0, s0], [1, s0], [1, s1], [0, s1], cWhite);
      }
    }
    addSprayEmitter(cx, cy, zBase + height * 0.88, spreadRad * 0.85, 0.72, 18, 0);
  };

  // ============================================================================
  // 1. RAJ NIWAS — Grand Expanded 3.5x Walkable Udaipur Taj Lake-Palace Resort ([-46, -96])
  //    Full 52.5 m x 33.0 m Makrana Island: 360° Outer Lake Verandah, West Mughal Charbagh
  //    Rose & Lotus Garden, Walk-Through West Sheesh Mahal Gallery, Widened Hollow Darbar Hall,
  //    North Suites & Tea Promenade, U-Shaped Rooftop Observatory, North Boat Arrival Ghat & South Bridge!
  // ============================================================================
  if (h.tajLakePalace) {
    const t = h.tajLakePalace;
    const wz = t.waterZ ?? spec.lake.waterZ;
    const yaw = t.yaw || 0;
    const f = new Frame2D(t.center[0], t.center[1], wz, yaw);
    // Keep inner historic courtyard core hw=14.0, hd=8.75 so Rajpath Setu & every existing fast-travel/seat aligns 100%,
    // while expanding the full island plinth, 360° Outer Lake Verandah, Sheesh Mahal Gallery & West Charbagh Garden to islandBounds!
    const hw = 14.0;
    const hd = 8.75;
    const [ibU0, ibV0, ibU1, ibV1] = t.islandBounds || [-36.5, -16.5, 16.0, 16.5];
    const deckW = 1.85;         // world z = wz + 1.85 = +0.58 m
    const roofW = deckW + 6.52; // world z = wz + 8.37 = +7.10 m
    tajInfo = { center: t.center, yaw, wz, hw, hd, islandBounds: [ibU0, ibV0, ibU1, ibV1], deckW, roofW, frame: f };

    const addPalaceSeat = (id, label, u, v, w, localYaw, style = 'sofa', seatH = 0.44, opts = {}) => {
      const p = s2t(...f.pt(u, v, w));
      const su = opts.standU ?? (u - Math.sin(localYaw) * 0.95);
      const sv = opts.standV ?? (v + Math.cos(localYaw) * 0.95);
      const standPos = s2t(...f.pt(su, sv, w));
      heritageSeats.push({
        id, label, position: p, pos: p, standPos,
        floor: w >= roofW - 0.5 ? 1 : 0,
        seatH, seatTop: seatH,
        yaw: yaw + localYaw, style, roomId: 'raj-niwas', outdoor: true,
        indoorView: Boolean(opts.indoorView),
        palaceSeat: true,
      });
    };

    // ---- A. Grand Expanded Stepped Makrana Marble Island Plinth (ibU0=-36.5..+16.0, ibV0=-16.5..+16.5) ----
    // Seated squarely onto LAKE_BED_Z (-3.70 m -> local -2.50 m)!
    f.box(marbleB, ibU0 - 1.4, ibV0 - 1.3, -2.50, ibU1 + 1.2, ibV1 + 1.3, -1.55, cMarbleBase, 3.4, 0.70);
    f.box(marbleB, ibU0 - 1.1, ibV0 - 1.0, -1.65, ibU1 + 0.9, ibV1 + 1.0, 0.25, cMarbleBase, 3.2, 0.72);
    // Dream Lake City only: the South Bridge ghat stair (section I.2) is cut as a real open notch through the upper plinth,
    // verandah floor and plinth collider so the whole bridge width walks straight up to the verandah. `ghatNotch` is
    // null in Bungalow Lake City, where every call below runs exactly as before.
    const ghatNotch = spec.dream?.enabled ? { u0: -11.15, u1: -6.75, v1: -12.35 } : null;
    const boxGhat = (buf, u0, v0, w0, u1, v1, w1, ...rest) => {
      if (!ghatNotch) { f.box(buf, u0, v0, w0, u1, v1, w1, ...rest); return; }
      f.box(buf, u0, v0, w0, ghatNotch.u0, v1, w1, ...rest);
      f.box(buf, ghatNotch.u1, v0, w0, u1, v1, w1, ...rest);
      f.box(buf, ghatNotch.u0, ghatNotch.v1, w0, ghatNotch.u1, v1, w1, ...rest);
    };
    boxGhat(marbleB, ibU0 - 0.65, ibV0 - 0.65, 0.25, ibU1 + 0.55, ibV1 + 0.65, 0.88, cMarbleWarm, 3.0, 0.88);
    // Water-level plinth collider strictly stops below deckW (-0.04 m) -> keeps ice walkers outside island wall without blocking gates!
    if (ghatNotch) {
      const oU0 = ibU0 - 1.15, oV0 = ibV0 - 1.05, oU1 = ibU1 + 0.95, oV1 = ibV1 + 1.05, oW1 = deckW - 0.04;
      pushObsFrameBox(f, oU0, oV0, oU0 + 0.12, oV1, -0.4, oW1);
      pushObsFrameBox(f, oU1 - 0.12, oV0, oU1, oV1, -0.4, oW1);
      pushObsFrameBox(f, oU0, oV1 - 0.12, oU1, oV1, -0.4, oW1);
      // South wall opens only for the 3.2 m bridge deck (u = -10.56..-7.36); short return walls line the notch up to the torana piers.
      pushObsFrameBox(f, oU0, oV0, -10.75, oV0 + 0.12, -0.4, oW1);
      pushObsFrameBox(f, -7.17, oV0, oU1, oV0 + 0.12, -0.4, oW1);
      pushObsFrameBox(f, ghatNotch.u0 - 0.14, oV0, ghatNotch.u0 - 0.02, -15.38, -0.4, oW1);
      pushObsFrameBox(f, ghatNotch.u1 + 0.02, oV0, ghatNotch.u1 + 0.14, -15.38, -0.4, oW1);
    } else {
      pushObsFrameBox(f, ibU0 - 1.15, ibV0 - 1.05, ibU1 + 0.95, ibV1 + 1.05, -0.4, deckW - 0.04);
    }
    // Chamfered dressed marble stringcourse cornice wrapping full expanded water plinth
    boxGhat(marbleB, ibU0 - 0.82, ibV0 - 0.82, 0.82, ibU1 + 0.72, ibV1 + 0.82, 0.98, cMarble, 3.0);
    boxGhat(marbleB, ibU0, ibV0, 0.98, ibU1, ibV1, deckW, cMarble, 2.8, 0.90);

    // Recessed warm amber water-plinth arched niches wrapping ALL 4 expanded island waterfront facades!
    for (let u = ibU0 + 2.0; u <= ibU1 - 2.0; u += 3.6) {
      // Skip South Bridge Ghat opening (u: -11.6..-6.4) and North Boat Ghat opening (u: +1.4..+6.6)
      if (!(u > -11.8 && u < -6.2)) addWindowPanel(f, u - 0.60, u + 0.60, ibV0 - 0.03, 1.06, 1.66, false, cWinAmber);
      if (!(u > 1.2 && u < 6.8)) addWindowPanel(f, u - 0.60, u + 0.60, ibV1 + 0.03, 1.06, 1.66, true, cWinAmber);
    }
    for (let v = ibV0 + 2.4; v <= ibV1 - 2.4; v += 3.8) {
      const wf = new Frame2D(...f.pt(ibU0 - 0.03, v, 0), yaw + Math.PI * 0.5);
      addWindowPanel(wf, -0.60, 0.60, 0, 1.06, 1.66, true, cWinAmber);
      if (Math.abs(v) > 3.6) {
        const ef = new Frame2D(...f.pt(ibU1 + 0.03, v, 0), yaw + Math.PI * 0.5);
        addWindowPanel(ef, -0.60, 0.60, 0, 1.06, 1.66, false, cWinAmber);
      }
    }

    // ---- B. Grand East Royal Arrival Forecourt & Scalloped Torana Entrance Gate (u: +13.2..+17.4, v: -3.0..+3.0) ----
    // Raised arched Makrana forecourt slab joining Rajpath Setu seamlessly into the palace courtyard & East Outer Verandah!
    f.box(marbleB, hw - 0.1, -3.05, 1.25, hw + 3.45, 3.05, deckW, cMarbleWarm, 2.4);
    f.box(pietraDuraB, hw - 0.05, -2.80, deckW - 0.02, hw + 3.35, 2.80, deckW + 0.015, cWhite, 2.6);
    for (const pv of [-2.65, 2.65]) {
      f.box(marbleB, hw + 2.55, pv - 0.42, -2.50, hw + 3.45, pv + 0.42, 1.32, cMarbleBase, 2.2);
    }
    addCuspedArch(marbleB, f, hw + 0.15, hw + 2.65, -3.02, -2.55, 0.35, 1.15, 1.32, cMarbleWarm, 3);
    addCuspedArch(marbleB, f, hw + 0.15, hw + 2.65, 2.55, 3.02, 0.35, 1.15, 1.32, cMarbleWarm, 3);
    pushWalkFrameQuad(f, hw - 0.5, -2.95, hw + 3.55, 2.95, deckW);
    for (const side of [-1, 1]) {
      const rv = side * 2.92;
      // Leave u: 13.8..15.7 OPEN to step directly from East Forecourt onto the South & North Outer Lake Verandahs!
      f.box(jaliB, hw + 1.85, rv - 0.09, deckW + 0.08, hw + 3.25, rv + 0.09, deckW + 0.80, cWhite, 1.1);
      f.box(marbleB, hw + 1.80, rv - 0.14, deckW + 0.80, hw + 3.35, rv + 0.14, deckW + 0.94, cMarble);
      pushObsFrameBox(f, hw + 1.80, rv - 0.18, hw + 3.35, rv + 0.18, deckW, deckW + 1.25);
      addBrassDeepstambh(...f.pt(hw + 2.85, side * 2.38, deckW), 0.95);
    }
    // Grand East Royal Torana Gate (u: +13.2..+14.0, wide 4.3 m OPEN portal at v: -2.15..+2.15!)
    const tf = new Frame2D(...f.pt(13.65, 0, deckW), yaw + Math.PI * 0.5);
    for (const tu of [-2.48, 2.48]) {
      tf.box(marbleB, tu - 0.38, -0.46, 0, tu + 0.38, 0.46, 4.35, cMarble, 1.8);
      tf.box(marbleB, tu - 0.46, -0.54, 0, tu + 0.46, 0.54, 0.42, cMarbleWarm, 1.8);
      tf.box(marbleB, tu - 0.48, -0.56, 4.18, tu + 0.48, 0.56, 4.46, cMarbleWarm, 1.8);
      const cp = tf.pt(tu, 0, 4.46);
      addLotusDome(marbleB, goldB, cp[0], cp[1], cp[2], 0.56, 0.72, cMarble, cGold, true);
    }
    addCuspedArch(marbleB, tf, -2.15, 2.15, -0.40, 0.40, 2.80, 3.88, 4.38, cMarble, 5);
    tf.box(marbleB, -2.92, -0.62, 4.34, 2.92, 0.62, 4.56, cMarbleWarm);
    const gateCrown = tf.pt(0, 0, 4.56);
    addLotusDome(marbleB, goldB, gateCrown[0], gateCrown[1], gateCrown[2], 0.78, 0.96, cMarble, cGold, true);
    pushObsFrameBox(f, 13.15, -2.85, 14.15, -2.18, deckW, deckW + 4.4);
    pushObsFrameBox(f, 13.15, 2.18, 14.15, 2.85, deckW, deckW + 4.4);
    {
      const bp = f.pt(13.65, 0, deckW);
      addCyl(goldB, bp[0], bp[1], bp[2] + 3.24, bp[2] + 3.84, 0.016, 0.016, 6, cGold);
      addCyl(goldB, bp[0], bp[1], bp[2] + 2.94, bp[2] + 3.24, 0.16, 0.075, 12, cGold);
      addSphere(goldB, bp[0], bp[1], bp[2] + 2.90, 0.055, 0.055, 0.065, 8, 5, cGold);
    }

    // ---- C. Central Makrana & Pietra Dura Courtyard + Animated Lotus Reflecting Pool (pU0=-5.4..+7.4, pV0=-2.8..+3.2) ----
    const pU0 = -5.4, pU1 = 7.4, pV0 = -2.8, pV1 = 3.2, cw = 0.46;
    f.box(pietraDuraB, 7.86, -4.95, deckW - 0.01, 13.85, 8.65, deckW + 0.015, cWhite, 2.8);
    f.box(pietraDuraB, -7.45, 3.66, deckW - 0.01, 7.90, 6.08, deckW + 0.015, cWhite, 2.8);
    f.box(pietraDuraB, -13.45, 3.26, deckW - 0.01, -7.40, 6.08, deckW + 0.015, cWhite, 2.8);
    f.box(pietraDuraB, -13.45, -5.05, deckW - 0.01, 7.90, -3.26, deckW + 0.015, cWhite, 2.8);
    f.box(pietraDuraB, -7.45, -3.30, deckW - 0.01, -5.86, 3.70, deckW + 0.015, cWhite, 2.8);
    pushWalkFrameQuad(f, 7.35, -5.15, 14.05, 8.80, deckW);
    pushWalkFrameQuad(f, -7.55, 3.15, 8.05, 6.25, deckW);
    pushWalkFrameQuad(f, -13.55, 3.15, -7.35, 6.25, deckW);
    pushWalkFrameQuad(f, -13.55, -5.20, 8.05, -2.75, deckW);
    pushWalkFrameQuad(f, -7.55, -3.45, -5.35, 3.85, deckW);
    // Flanking carved antique-brass lotus & diya urlis welcoming visitors into the Darbar Hall central portal
    for (const uu of [-5.55, -1.65]) {
      const up = f.pt(uu, -4.42, deckW + 0.02);
      addCyl(goldB, up[0], up[1], up[2], up[2] + 0.24, 0.20, 0.34, 10, cGold);
      addSphere(lampGlowB, up[0], up[1], up[2] + 0.30, 0.045, 0.045, 0.068, 6, 4, cFlame);
    }

    // HOLLOW 4-rail carved marble pool coping + invisible pool-edge safety collider so Avatar walks smoothly around pool!
    f.box(marbleB, pU0 - cw, pV0 - cw, deckW, pU1 + cw, pV0, deckW + 0.24, cMarble);
    f.box(marbleB, pU0 - cw, pV1, deckW, pU1 + cw, pV1 + cw, deckW + 0.24, cMarble);
    f.box(marbleB, pU0 - cw, pV0, deckW, pU0, pV1, deckW + 0.24, cMarble);
    f.box(marbleB, pU1, pV0, deckW, pU1 + cw, pV1, deckW + 0.24, cMarble);
    pushObsFrameBox(f, pU0 - 0.22, pV0 - 0.22, pU1 + 0.22, pV0 + 0.12, deckW, deckW + 1.15);
    pushObsFrameBox(f, pU0 - 0.22, pV1 - 0.12, pU1 + 0.22, pV1 + 0.22, deckW, deckW + 1.15);
    pushObsFrameBox(f, pU0 - 0.22, pV0, pU0 + 0.12, pV1, deckW, deckW + 1.15);
    pushObsFrameBox(f, pU1 - 0.12, pV0, pU1 + 0.22, pV1, deckW, deckW + 1.15);

    const poolTex = makePoolTileTex();
    if (poolTex) materials.push(poolTex);
    const poolGeo = new THREE.PlaneGeometry(pU1 - pU0, pV1 - pV0);
    poolGeo.rotateX(-Math.PI / 2);
    geometries.push(poolGeo);
    // Physically-based Optical Courtyard Reflecting Pool Shader:
    //   - Snell refracted submerged Makrana marble-emerald mosaic bed + 4-wall ambient occlusion
    //   - Two-way Beer-Lambert RGB absorption (never glowing neon cyan!)
    //   - Multi-octave capillary breeze normals + EXACT concentric wave interference from the 3 floating brass Urli bowls
    //   - Dual-layer animated underwater Voronoi-like Snell caustics + warm flickering Urli candlelight reflection columns
    //   - True Schlick Fresnel (F0 = 0.0204) reflecting twilight sky & glowing Makrana marble arches at grazing angles!
    const poolMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: heritageWaterUniforms.uTime,
        uSunDir: heritageWaterUniforms.uSunDir,
        uSunCol: heritageWaterUniforms.uSunCol,
        uSunIntensity: heritageWaterUniforms.uSunIntensity,
        uCitySnow: heritageWaterUniforms.uCitySnow,
        uDayLift: heritageWaterUniforms.uDayLift,
        uWarmGlow: heritageWaterUniforms.uWarmGlow,
        uSkyZenith: heritageWaterUniforms.uSkyZenith,
        uSkyHorizon: heritageWaterUniforms.uSkyHorizon,
        uWindDir: heritageWaterUniforms.uWindDir,
        uTileTex: { value: poolTex },
        uHasTex: { value: poolTex ? 1.0 : 0.0 },
      },
      vertexShader: /* glsl */`
varying vec2 vUv;
varying vec3 vWP;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
      fragmentShader: /* glsl */`
precision highp float;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uSunIntensity;
uniform float uCitySnow;
uniform float uDayLift;
uniform float uWarmGlow;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec2 uWindDir;
uniform sampler2D uTileTex;
uniform float uHasTex;
varying vec2 vUv;
varying vec3 vWP;

float _ph(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float _pn(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(_ph(i), _ph(i + vec2(1.0, 0.0)), f.x), mix(_ph(i + vec2(0.0, 1.0)), _ph(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Dual-layer interference caustic net (Voronoi-like sharp bright filaments)
float _caust(vec2 p, float t){
  vec2 q = p * 2.1 + vec2(sin(p.y * 1.6 + t * 0.9), cos(p.x * 1.5 - t * 0.8)) * 0.45;
  float a = abs(sin(q.x + t * 0.75) + cos(q.y - t * 0.65));
  float b = abs(sin((q.x * 0.7 - q.y * 0.7) * 1.45 - t * 0.9) + cos((q.x * 0.7 + q.y * 0.7) * 1.35 + t * 0.7));
  float c = 1.0 - clamp(min(a, b) * 0.56, 0.0, 1.0);
  return pow(c, 3.2);
}

void main() {
  float frz = smoothstep(0.42, 0.86, uCitySnow);
  float spd = 1.0 - frz * 0.97;
  // Local pool metric coordinates (11.2 m x 5.6 m): 3 floating antique-brass Urlis sit cleanly along v=0.5!
  vec2 pM = (vUv - 0.5) * vec2(11.2, 5.6);
  vec2 u1 = vec2(-3.4, 0.0), u2 = vec2(0.0, 0.0), u3 = vec2(3.4, 0.0);
  float d1 = length(pM - u1);
  float d2 = length(pM - u2);
  float d3 = length(pM - u3);

  // Analytic capillary wave gradient: gentle wind micro-waves + concentric circular ripples around the 3 floating brass Urlis!
  vec2 wd = normalize(uWindDir + vec2(1e-4));
  float t = uTime * spd;
  float wB1 = sin(dot(pM, wd) * 4.4 - t * 2.1 + _pn(pM * 0.8) * 1.4);
  float wB2 = cos(dot(pM, vec2(-wd.y, wd.x)) * 6.8 + t * 1.7 + _pn(pM * 1.4 + 2.1) * 1.2);
  vec2 grad = vec2(wB1 * 0.024 + wB2 * 0.016, wB2 * 0.022 - wB1 * 0.014);
  // Concentric Urli wave rings radiating smoothly outward with physical 1/sqrt(r) cylindrical decay
  vec2 r1g = (pM - u1) / max(0.28, d1);
  vec2 r2g = (pM - u2) / max(0.28, d2);
  vec2 r3g = (pM - u3) / max(0.28, d3);
  grad += r1g * cos(d1 * 15.0 - t * 3.8) * exp(-d1 * 0.95) * 0.036;
  grad += r2g * cos(d2 * 15.0 - t * 3.6 + 1.4) * exp(-d2 * 0.95) * 0.036;
  grad += r3g * cos(d3 * 15.0 - t * 3.9 + 2.8) * exp(-d3 * 0.95) * 0.036;
  grad *= (1.0 - frz * 0.92);
  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));

  vec3 V = normalize(cameraPosition - vWP);
  vec3 L = normalize(uSunDir);
  float ndv = max(dot(N, V), 0.035);

  // Pool depth profile (0.68 m center, subtle coping wall contact shadow along perimeter!)
  float edgeDist = min(min(vUv.x * 11.2, (1.0 - vUv.x) * 11.2), min(vUv.y * 5.6, (1.0 - vUv.y) * 5.6));
  float wallAO = 0.56 + 0.44 * smoothstep(0.0, 0.65, edgeDist);
  float poolDepth = mix(0.32, 0.72, smoothstep(0.0, 0.55, edgeDist));

  // Snell refracted submerged Makrana marble-emerald mosaic bed + Beer-Lambert RGB transmittance
  vec2 refrUv = vUv * vec2(3.2, 2.0) + N.xz * 0.065;
  vec3 tileCol = uHasTex > 0.5 ? texture2D(uTileTex, refrUv).rgb : vec3(0.14, 0.34, 0.36);
  tileCol = pow(max(tileCol, vec3(0.002)), vec3(2.2)); // convert canvas sRGB -> linear
  float cosT = sqrt(max(0.18, 1.0 - (1.0 - ndv * ndv) / 1.777));
  float pathLen = poolDepth / cosT;
  vec3 sigmaAbs = vec3(0.88, 0.25, 0.18);
  vec3 trans = exp(-sigmaAbs * pathLen);

  // Physically calibrated pool irradiance: clear sunlit jewel-aqua in day -> deep dark sapphire-emerald mirror at dusk/Diwali!
  vec3 dayIrrad = uSunCol * uSunIntensity * max(0.12, L.y) * 0.92 + mix(uSkyHorizon, uSkyZenith, 0.45) * 0.38;
  vec3 nightIrrad = vec3(0.014, 0.036, 0.056) + vec3(0.024, 0.020, 0.012) * uWarmGlow;
  vec3 irrad = mix(nightIrrad, dayIrrad, uDayLift);

  // Dual-layer animated underwater Snell caustics (sunlit aqua in day, delicate localized golden glow right around the 3 Urlis at dusk!)
  float cNet = _caust(pM * 0.95 + N.xz * 0.55, t);
  float urliProx = exp(-d1 * d1 * 1.45) + exp(-d2 * d2 * 1.45) + exp(-d3 * d3 * 1.45);
  vec3 bedLit = tileCol * wallAO * irrad * trans;
  bedLit += uSunCol * uSunIntensity * cNet * trans * wallAO * uDayLift * 0.36;
  bedLit += vec3(0.95, 0.52, 0.12) * (0.20 + 0.80 * cNet) * urliProx * uWarmGlow * 0.18;
  vec3 scatter = vec3(0.008, 0.044, 0.056) * irrad * (1.0 - trans);
  vec3 waterBody = bedLit + scatter;

  // True Schlick Fresnel (F0 = 0.0204) mirroring deep midnight-indigo twilight sky + crisp localized golden arch/Urli reflections!
  float fres = 0.0204 + (1.0 - 0.0204) * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N);
  vec3 skyRefl = mix(uSkyHorizon * 0.68, uSkyZenith * 0.92, pow(clamp(R.y, 0.0, 1.0), 0.48));
  // Architectural golden reflection ONLY along perimeter walls & far Bangladar colonnade edge (never muddy beige across pool center!)
  float rimBand = (1.0 - smoothstep(0.0, 0.95, edgeDist)) * (0.45 + 0.55 * pow(0.5 + 0.5 * sin(pM.x * 3.8 + N.z * 28.0), 2.0));
  vec3 edgeArchGlow = vec3(0.92, 0.52, 0.16) * rimBand * uWarmGlow * 0.34 * (1.0 - uDayLift * 0.85);
  vec3 reflCol = skyRefl + edgeArchGlow;

  // Crisp rippled golden reflection columns directly beneath the 3 floating antique-brass Urli flames + subtle concentric wave glints!
  float flick = 0.88 + 0.12 * sin(uTime * 8.4 + pM.x * 2.1) * cos(uTime * 13.1 + pM.y * 1.9);
  float flameCol1 = exp(-pow((pM.x - u1.x) * 3.2 + N.x * 6.0, 2.0)) * exp(-abs(pM.y - u1.y) * 0.85);
  float flameCol2 = exp(-pow((pM.x - u2.x) * 3.2 + N.x * 6.0, 2.0)) * exp(-abs(pM.y - u2.y) * 0.85);
  float flameCol3 = exp(-pow((pM.x - u3.x) * 3.2 + N.x * 6.0, 2.0)) * exp(-abs(pM.y - u3.y) * 0.85);
  float rippleSpark = 0.30 + 0.70 * pow(0.5 + 0.5 * sin(pM.y * 22.0 + N.z * 34.0 - t * 3.8), 3.0);
  float urliRingSpec = (pow(max(0.0, sin(d1 * 15.0 - t * 3.8)), 4.0) * exp(-d1 * 1.25)
                      + pow(max(0.0, sin(d2 * 15.0 - t * 3.6 + 1.4)), 4.0) * exp(-d2 * 1.25)
                      + pow(max(0.0, sin(d3 * 15.0 - t * 3.9 + 2.8)), 4.0) * exp(-d3 * 1.25));
  reflCol += vec3(1.58, 0.90, 0.24) * (flameCol1 + flameCol2 + flameCol3) * rippleSpark * flick * uWarmGlow * 0.85;
  reflCol += vec3(1.18, 0.78, 0.34) * urliRingSpec * uWarmGlow * 0.32;

  // Anti-aliased GGX solar specular highlight
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 120.0) * 0.48 * uSunIntensity * uDayLift;
  vec3 col = mix(waterBody, reflCol, clamp(fres * mix(0.86, 0.65, uDayLift), 0.02, 0.82)) + uSunCol * spec;

  // Subtle crystalline frost & translucent ice freeze in Winter Snow City Mode
  if (frz > 0.01) {
    float frostN = _pn(pM * 1.8) * 0.6 + _pn(pM * 5.2) * 0.4;
    vec3 iceCol = mix(vec3(0.52, 0.68, 0.76), vec3(0.76, 0.82, 0.86), frostN) * max(vec3(0.14), irrad * 1.25);
    col = mix(col, iceCol, frz * 0.92);
  }
  gl_FragColor = vec4(col, 1.0);
}`,
      forceSinglePass: true,
    });
    materials.push(poolMat);
    const tajPool = new THREE.Mesh(poolGeo, poolMat);
    const pC = f.pt((pU0 + pU1) * 0.5, (pV0 + pV1) * 0.5, deckW + 0.16);
    tajPool.position.copy(s2t(pC[0], pC[1], pC[2]));
    tajPool.rotation.y = yaw;
    tajPool.name = 'vlc-water-taj-courtyard-pool';
    group.add(tajPool);

    // 3 Carved Floating Antique-Brass Urli Lotus-and-Diya Bowls resting serenely on the courtyard reflecting pool!
    const cUrliDeepWater = calibratedRgb('#14353c', 1.0, 0.032, 0.075);
    for (const [uu, uv] of [[-2.4, 0.2], [1.0, 0.2], [4.4, 0.2]]) {
      const up = f.pt(uu, uv, deckW + 0.16);
      addCyl(goldB, up[0], up[1], up[2] - 0.02, up[2] + 0.16, 0.30, 0.46, 16, cGold);
      addCyl(goldB, up[0], up[1], up[2] + 0.14, up[2] + 0.19, 0.46, 0.50, 16, cGold);
      // Deep dark flower-water surface recessed inside each brass Urli rim + terracotta floating diya!
      addCyl(darkStoneB, up[0], up[1], up[2] + 0.16, up[2] + 0.194, 0.41, 0.41, 14, cUrliDeepWater);
      addCyl(fabricB, up[0], up[1], up[2] + 0.19, up[2] + 0.225, 0.07, 0.11, 10, cTerracotta);
      addSphere(lampGlowB, up[0], up[1], up[2] + 0.26, 0.045, 0.045, 0.075, 6, 4, cFlame);
    }

    // Sittable Poolside Rosewood & Silk Divans + Handloom Ivory Parasols (with tight furniture colliders & clean stand-up spots!)
    const divanDefs = [
      ['seat-raj-pool-n1', 'Raj Niwas Poolside Divan West', -2.4, 4.95, Math.PI, -2.4, 3.92],
      ['seat-raj-pool-n2', 'Raj Niwas Poolside Divan Center', 1.2, 4.95, Math.PI, 1.2, 3.92],
      ['seat-raj-pool-n3', 'Raj Niwas Poolside Divan East', 4.8, 4.95, Math.PI, 4.8, 3.92],
      ['seat-raj-pool-e1', 'Raj Niwas Forecourt Silk Divan South', 10.6, -3.35, Math.PI * 0.5, 9.25, -3.35],
      ['seat-raj-pool-e2', 'Raj Niwas Forecourt Silk Divan North', 10.6, 3.65, Math.PI * 0.5, 9.25, 3.65],
    ];
    for (const [sid, slbl, du, dv, syaw, stu, stv] of divanDefs) {
      f.box(woodB, du - 0.92, dv - 0.40, deckW, du + 0.92, dv + 0.40, deckW + 0.28, cRosewood);
      f.box(fabricB, du - 0.88, dv - 0.36, deckW + 0.28, du + 0.88, dv + 0.36, deckW + 0.44, cIvory);
      f.box(fabricB, du - 0.84, dv - 0.30, deckW + 0.44, du - 0.48, dv + 0.30, deckW + 0.60, cCrimson);
      f.box(fabricB, du + 0.48, dv - 0.30, deckW + 0.44, du + 0.84, dv + 0.30, deckW + 0.60, cSaffron);
      pushObsFrameBox(f, du - 0.86, dv - 0.36, du + 0.86, dv + 0.36, deckW, deckW + 0.65);
      addPalaceSeat(sid, slbl, du, dv, deckW, syaw, 'sofa', 0.45, { standU: stu, standV: stv });
    }
    for (const [pu, pv] of [[3.0, 5.25], [9.48, -3.35]]) {
      const pp = f.pt(pu, pv, deckW);
      addCyl(woodB, pp[0], pp[1], pp[2], pp[2] + 2.55, 0.045, 0.04, 8, cRosewood);
      addCyl(fabricB, pp[0], pp[1], pp[2] + 2.22, pp[2] + 2.66, 1.44, 0.06, 10, cIvory);
    }

    // ---- D. OPEN WALKABLE West Bangladar Royal Pavilion (u: -12.6..-7.4, v: -5.0..+5.0) ----
    const pf = new Frame2D(...f.pt(-10.0, 0, deckW), yaw + Math.PI * 0.5);
    // Local pf: U runs along palace V (-5.0..+5.0), V runs along palace -U (-2.4..+2.4)!
    pf.box(marbleB, -5.1, -2.4, 0, 5.1, 2.4, 0.36, cMarbleWarm);
    pf.box(pietraDuraB, -4.85, -2.15, 0.35, 4.85, 2.15, 0.37, cWhite, 2.4);
    // Gentle 2-step eastern approach from courtyard onto Bangladar plinth
    pf.box(marbleB, -4.6, -2.72, 0, 4.6, -2.35, 0.18, cMarble);
    pushWalkFrameQuad(pf, -4.6, -2.75, 4.6, -2.32, 0.18);
    pushWalkFrameQuad(pf, -4.9, -2.38, 4.9, 2.20, 0.36);
    // 4 pairs of slender carved Makrana marble pillars + 3 wide OPEN scalloped cusped arches on BOTH East (pool) & West (lake) faces!
    const archCols = [-4.6, -1.55, 1.55, 4.6];
    for (const au of archCols) {
      for (const av of [-2.0, 1.95]) {
        pf.box(marbleB, au - 0.22, av - 0.20, 0.36, au + 0.22, av + 0.20, 3.65, cMarble);
        pf.box(marbleB, au - 0.30, av - 0.26, 0.36, au + 0.30, av + 0.26, 0.60, cMarbleWarm);
        pf.box(marbleB, au - 0.28, av - 0.24, 3.38, au + 0.28, av + 0.24, 3.65, cMarbleWarm);
      }
    }
    for (let k = 0; k < 3; k++) {
      addCuspedArch(marbleB, pf, archCols[k] + 0.18, archCols[k + 1] - 0.18, -2.16, -1.80, 2.35, 3.42, 3.82, cMarble, 5);
      addCuspedArch(marbleB, pf, archCols[k] + 0.18, archCols[k + 1] - 0.18, 1.74, 2.12, 2.35, 3.42, 3.82, cMarble, 5);
    }
    // Pierced carved marble jali low dado balustrade along West lakeside edge (authentic seated lake-gazing sill height 0.80 m, full 1.85 m safety collider!)
    pf.box(jaliB, -4.55, 1.92, 0.42, 4.55, 2.08, 1.04, cWhite, 1.15);
    pf.box(marbleB, -4.65, 1.88, 1.04, 4.65, 2.12, 1.16, cMarble);
    pushObsFrameBox(pf, -4.8, 1.85, 4.8, 2.20, 0.36, 1.85);
    // Low north/south end rails on Bangladar Pavilion
    for (const su of [-4.85, 4.85]) {
      pf.box(jaliB, su - 0.08, -1.85, 0.42, su + 0.08, 1.85, 1.24, cWhite, 1.15);
      pf.box(marbleB, su - 0.12, -1.92, 1.24, su + 0.12, 1.92, 1.38, cMarble);
      pushObsFrameBox(pf, su - 0.15, -1.95, su + 0.15, 1.95, 0.36, 1.85);
    }
    // Sittable Royal Maharaja Cushioned Diwans inside Bangladar Pavilion:
    //   - Center diwan faces EAST across the shimmering Lotus Reflecting Pool & Courtyard!
    //   - North & South diwans face WEST straight out through the scalloped marble arches over open Lago Sereno!
    for (const wu of [-2.85, 0, 2.85]) {
      const facesLake = wu !== 0;
      pf.box(woodB, wu - 0.88, 0.65, 0.36, wu + 0.88, 1.55, 0.68, cRosewood);
      pf.box(fabricB, wu - 0.84, 0.68, 0.68, wu + 0.84, 1.52, 0.84, cCrimson);
      if (facesLake) {
        // Bolster on East side (v=0.68..0.96) so Nathan leans back gazing straight WEST out across Lago Sereno!
        pf.box(fabricB, wu - 0.78, 0.70, 0.84, wu + 0.78, 0.98, 1.08, cSaffron);
      } else {
        pf.box(fabricB, wu - 0.78, 1.22, 0.84, wu + 0.78, 1.50, 1.10, cSaffron);
      }
      pushObsFrameBox(pf, wu - 0.84, 0.68, wu + 0.84, 1.52, 0.36, 0.98);
    }
    addPalaceSeat('seat-raj-bangladar', 'Bangladar Royal Pavilion Diwan (Pool View)', -11.05, 0.0, deckW + 0.36, -Math.PI * 0.5, 'sofa', 0.48, { standU: -9.65, standV: 0.0, indoorView: true });
    addPalaceSeat('seat-raj-bangladar-lake-s', 'Bangladar Sunset Lake-View Diwan South', -11.12, -2.85, deckW + 0.36, Math.PI * 0.5, 'sofa', 0.48, { standU: -9.65, standV: -2.85, indoorView: true });
    addPalaceSeat('seat-raj-bangladar-lake-n', 'Bangladar Sunset Lake-View Diwan North', -11.12, 2.85, deckW + 0.36, Math.PI * 0.5, 'sofa', 0.48, { standU: -9.65, standV: 2.85, indoorView: true });
    // Stepped molded marble cornice frieze, carved eave brackets, sloped chhajja skirt & curved Bangladar vault roof w/ 3 antique-brass finials!
    pf.box(marbleB, -5.05, -2.35, 3.68, 5.05, 2.35, 3.84, cMarble);
    pf.box(marbleB, -5.35, -2.62, 3.84, 5.35, 2.62, 3.96, cMarbleWarm);
    pf.box(marbleB, -5.62, -2.92, 3.94, 5.62, 2.92, 4.04, cMarble);
    // Coffered rosewood interior vault soffit ceiling + carved diagonal stone eave corbel brackets at every pillar!
    pf.box(woodB, -4.75, -2.05, 3.62, 4.75, 2.05, 3.74, cRosewood, 2.0);
    for (const au of archCols) {
      for (const sideV of [-1, 1]) {
        addBeam(marbleB, pf.pt(au, sideV * 2.02, 3.32), pf.pt(au, sideV * 2.74, 3.92), 0.085, cMarbleWarm, 6);
      }
    }
    addBangladarRoof(marbleB, goldB, pf, -5.25, 5.25, -2.55, 2.55, 4.02, 2.15, cMarble, cGold);

    // ---- E. HOLLOW, FULLY ENTERABLE South Grand Darbar Hall, Sheesh Mahal & Marble Staircase (u: -13.5..+13.5, v: -8.55..-5.0) ----
    // 1. Inlaid Pietra Dura marble floor across Darbar Hall & Stair Gallery (walkable at deckW + 0.02!)
    f.box(pietraDuraB, -13.3, -8.35, deckW - 0.02, 13.3, -4.95, deckW + 0.02, cWhite, 2.6);
    pushWalkFrameQuad(f, -13.2, -8.30, 13.2, -4.92, deckW + 0.02);
    // Woven Royal Mewar Crimson-and-Gold Darbar Carpet down central nave
    f.box(fabricB, -10.4, -7.60, deckW + 0.02, 3.8, -5.70, deckW + 0.048, cCrimson, 2.0);
    f.box(goldB, -10.55, -7.72, deckW + 0.02, 3.95, -7.60, deckW + 0.046, cGold, 2.0);
    f.box(goldB, -10.55, -5.70, deckW + 0.02, 3.95, -5.58, deckW + 0.046, cGold, 2.0);

    // 2. North (Courtyard-facing) Ground Arcade Wall (v: -5.22..-4.94): 4 WIDE OPEN scalloped Rajput portals!
    //    Portal 1 [-10.8..-8.0], Portal 2 [-5.2..-2.0], Portal 3 [+0.8..+4.0] -> Darbar Hall
    //    Portal 4 [+5.8..+7.6] -> Flat Stair Lobby & Grand Carved Marble Staircase up to Rooftop Chhatri Terrace!
    const northPiers = [[-13.5, -10.8], [-8.0, -5.2], [-2.0, 0.8], [4.0, 5.8], [7.6, 13.5]];
    const northOpenings = [[-10.8, -8.0], [-5.2, -2.0], [0.8, 4.0], [5.8, 7.6]];
    for (const [u0, u1] of northPiers) {
      f.box(marbleB, u0, -5.24, deckW, u1, -4.94, deckW + 3.55, cMarble, 2.4, 0.90);
      pushObsFrameBox(f, u0, -5.28, u1, -4.90, deckW, deckW + 3.55);
      // Carved Jali accent panel on wider solid piers
      if (u1 - u0 >= 2.4) {
        const um = (u0 + u1) * 0.5;
        f.box(jaliB, um - 0.68, -4.96, deckW + 0.85, um + 0.68, -4.89, deckW + 2.55, cWhite, 1.3);
      }
    }
    for (const [o0, o1] of northOpenings) {
      addCuspedArch(marbleB, f, o0, o1, -5.24, -4.92, deckW + 2.48, deckW + 3.28, deckW + 3.58, cMarbleWarm, 5);
    }

    // 3. South (Lake-facing) Ground Wall (v: -8.55..-8.22) with 2 Jharokha Alcoves (u=-8.5, 0.0) PLUS 2 WIDE OPEN
    //    Walk-Through Portals (u: -12.6..-10.4 & u: +2.6..+5.0) connecting Darbar Hall straight onto the South Outer Lake Verandah!
    const southPiers = [[-13.5, -12.6], [-10.4, -9.5], [-7.5, -1.0], [1.0, 2.6], [5.0, 13.5]];
    for (const [u0, u1] of southPiers) {
      f.box(marbleB, u0, -8.55, deckW, u1, -8.22, deckW + 3.55, cMarble, 2.4, 0.90);
      pushObsFrameBox(f, u0, -8.58, u1, -8.18, deckW, deckW + 3.55);
    }
    for (const [po0, po1] of [[-12.6, -10.4], [2.6, 5.0]]) {
      addCuspedArch(marbleB, f, po0, po1, -8.56, -8.20, deckW + 2.42, deckW + 3.22, deckW + 3.56, cMarbleWarm, 5);
    }
    // 2 Open Walkable Lake-Facing Jharokha Balconies (u = -8.5 & u = 0.0) + 1 Upper Stair Jharokha (u = +8.5)
    for (const ju of [-8.5, 0.0]) {
      // Open archway from Darbar Hall onto projecting marble balcony above Lago Sereno!
      addCuspedArch(marbleB, f, ju - 1.0, ju + 1.0, -8.56, -8.20, deckW + 2.28, deckW + 3.05, deckW + 3.55, cMarbleWarm, 5);
      // Projecting walkable balcony floor slab + carved paired marble scroll corbel brackets (madalas) supporting cantilever!
      f.box(marbleB, ju - 1.32, -9.68, deckW - 0.25, ju + 1.32, -8.20, deckW + 0.02, cMarbleWarm, 1.8);
      for (const ku of [ju - 1.02, ju, ju + 1.02]) {
        f.box(marbleB, ku - 0.14, -9.45, deckW - 0.56, ku + 0.14, -8.48, deckW - 0.25, cMarbleWarm);
        addBeam(marbleB, f.pt(ku, -8.52, deckW - 0.92), f.pt(ku, -9.55, deckW - 0.26), 0.11, cMarble, 6);
      }
      pushWalkFrameQuad(f, ju - 1.15, -9.55, ju + 1.15, -8.15, deckW + 0.02);
      f.box(jaliB, ju - 1.24, -9.64, deckW + 0.04, ju + 1.24, -9.50, deckW + 0.74, cWhite, 1.1);
      f.box(marbleB, ju - 1.32, -9.68, deckW + 0.74, ju + 1.32, -9.46, deckW + 0.84, cMarble);
      for (const side of [-1, 1]) {
        f.box(marbleB, ju + side * 1.18 - 0.14, -9.66, deckW + 0.02, ju + side * 1.18 + 0.14, -9.38, deckW + 2.85, cMarble);
        f.box(jaliB, ju + side * 1.22 - 0.08, -9.52, deckW + 0.04, ju + side * 1.22 + 0.08, -8.52, deckW + 0.74, cWhite, 1.1);
      }
      addCuspedArch(marbleB, f, ju - 1.06, ju + 1.06, -9.66, -9.38, deckW + 2.15, deckW + 2.75, deckW + 2.98, cMarble, 3);
      f.box(marbleB, ju - 1.50, -9.90, deckW + 2.92, ju + 1.50, -8.45, deckW + 3.16, cMarbleWarm);
      // Balcony safety rail colliders (keeps Avatar safely on the Jharokha balcony!)
      pushObsFrameBox(f, ju - 1.34, -9.74, ju + 1.34, -9.44, deckW, deckW + 1.65);
      pushObsFrameBox(f, ju - 1.36, -9.70, ju - 1.12, -8.48, deckW, deckW + 2.85);
      pushObsFrameBox(f, ju + 1.12, -9.70, ju + 1.36, -8.48, deckW, deckW + 2.85);
      // Cushioned Makrana marble lakeside window seat inside Jharokha overlooking Lago Sereno & Diwali floating diyas!
      f.box(marbleB, ju - 0.68, -9.04, deckW + 0.02, ju + 0.68, -8.62, deckW + 0.36, cMarbleWarm);
      f.box(fabricB, ju - 0.64, -9.02, deckW + 0.36, ju + 0.64, -8.64, deckW + 0.49, cCrimson);
      f.box(fabricB, ju - 0.58, -8.74, deckW + 0.49, ju + 0.58, -8.64, deckW + 0.66, cSaffron);
      addPalaceSeat(
        ju < -1 ? 'seat-raj-jharokha-west' : 'seat-raj-jharokha-east',
        ju < -1 ? 'West Jharokha Lake-View Seat' : 'East Jharokha Lake-View Seat',
        ju, -8.88, deckW + 0.02, Math.PI, 'sofa', 0.49,
        { standU: ju, standV: -7.75, indoorView: true },
      );
    }
    // Matching upper overhanging Jharokha balconies projecting from 2nd floor above Lago Sereno — supported by carved stone madala corbels!
    for (const ju of [-8.5, 0.0, 8.5]) {
      for (const ku of [ju - 1.05, ju, ju + 1.05]) {
        f.box(marbleB, ku - 0.14, -9.45, deckW + 2.94, ku + 0.14, -8.52, deckW + 3.24, cMarbleWarm);
        addBeam(marbleB, f.pt(ku, -8.54, deckW + 2.58), f.pt(ku, -9.58, deckW + 3.22), 0.105, cMarble, 6);
      }
      f.box(marbleB, ju - 1.35, -9.75, deckW + 3.22, ju + 1.35, -8.5, deckW + 3.50, cMarbleWarm);
      f.box(marbleB, ju - 1.22, -9.68, deckW + 3.50, ju + 1.22, -8.5, deckW + 5.05, cMarble);
      addWindowPanel(f, ju - 0.78, ju + 0.78, -9.71, deckW + 3.72, deckW + 4.82, false, cWinAmber);
      f.box(marbleB, ju - 1.52, -9.98, deckW + 5.05, ju + 1.52, -8.5, deckW + 5.32, cMarbleWarm);
      const jp = f.pt(ju, -9.12, deckW + 5.32);
      addLotusDome(marbleB, goldB, jp[0], jp[1], jp[2], 0.80, 0.88, cMarble, cGold, true);
    }

    // 4. East & West End Walls + Interior Dividing Arch Wall between Darbar Hall & Stair Gallery
    f.box(marbleB, -13.5, -8.55, deckW, -13.15, -4.95, roofW, cMarble, 2.4, 0.90);
    f.box(marbleB, 13.15, -8.55, deckW, 13.5, -4.95, roofW, cMarble, 2.4, 0.90);
    pushObsFrameBox(f, -13.55, -8.58, -13.12, -4.90, deckW, roofW);
    pushObsFrameBox(f, 13.12, -8.58, 13.55, -4.90, deckW, roofW);
    // Dividing arch wall at u = +5.75..+6.02 (south segment solid, north opening v: -6.48..-5.22 lets Avatar walk straight from Darbar Hall to Marble Staircase!)
    f.box(marbleB, 5.75, -8.25, deckW, 6.02, -6.52, roofW - 0.22, cMarbleWarm, 2.2);
    // Seal upper plenum above staircase pass-through arch (prevents seeing structural void above Darbar wood ceiling!)
    f.box(marbleB, 5.75, -6.54, deckW + 3.35, 6.02, -5.20, roofW - 0.22, cMarbleWarm, 2.2);
    pushObsFrameBox(f, 5.72, -8.28, 6.05, -6.50, deckW, deckW + 4.35);

    // 5. Recessed SHEESH MAHAL Mirror-Gold Alcoves inside Darbar Hall (West Wall & South Wall bays!)
    f.box(sheeshB, -13.16, -7.75, deckW + 0.55, -13.06, -5.65, deckW + 3.45, cWhite, 2.2);
    for (const [su0, su1] of [[-6.5, -2.0], [1.2, 2.4]]) {
      f.box(sheeshB, su0, -8.24, deckW + 0.65, su1, -8.14, deckW + 3.35, cWhite, 2.2);
      f.box(goldB, su0 - 0.08, -8.20, deckW + 0.55, su1 + 0.08, -8.02, deckW + 0.68, cGold); // carved brass diya ledge!
    }

    // 6. 8 Fluted Lotus-Base Interior Marble Columns + Coffered Rosewood-and-Gold Ceiling + 3 Hanging Brass Jhumar Chandeliers!
    for (const cu of [-10.8, -5.8, -1.4, 3.6]) {
      for (const cv of [-5.52, -7.88]) {
        const cp = f.pt(cu, cv, deckW + 0.02);
        addCyl(marbleB, cp[0], cp[1], cp[2], cp[2] + 0.34, 0.28, 0.21, 12, cMarbleWarm);
        addCyl(marbleB, cp[0], cp[1], cp[2] + 0.34, cp[2] + 3.92, 0.17, 0.15, 12, cMarble);
        addCyl(goldB, cp[0], cp[1], cp[2] + 3.88, cp[2] + 4.02, 0.16, 0.24, 12, cGold);
        addCyl(marbleB, cp[0], cp[1], cp[2] + 4.02, cp[2] + 4.35, 0.24, 0.32, 8, cMarbleWarm);
        pushObsFrameBox(f, cu - 0.20, cv - 0.20, cu + 0.20, cv + 0.20, deckW, deckW + 3.5);
      }
      // Transverse coffered teak ceiling beam
      f.box(woodB, cu - 0.18, -8.22, deckW + 4.25, cu + 0.18, -5.20, deckW + 4.55, cRosewood, 1.8);
    }
    // Coffered Rosewood-and-Gold Ceiling deck above Darbar Hall (w = deckW + 4.45 .. 4.78)
    f.box(woodB, -13.2, -8.25, deckW + 4.52, 5.8, -5.20, deckW + 4.82, cRosewood, 2.4);
    for (const lv of [-6.05, -7.35]) {
      f.box(woodB, -13.15, lv - 0.14, deckW + 4.30, 5.75, lv + 0.14, deckW + 4.54, cTimberDk, 1.8);
    }
    // 3 Hanging Antique-Brass Jhumar Chandeliers along central nave (u = -8.8, -3.6, +1.8)!
    for (const ju of [-8.8, -3.6, 1.8]) {
      const jp = f.pt(ju, -6.68, deckW);
      addCyl(goldB, jp[0], jp[1], jp[2] + 3.22, jp[2] + 4.52, 0.02, 0.02, 6, cGold);
      addCyl(goldB, jp[0], jp[1], jp[2] + 3.16, jp[2] + 3.24, 0.62, 0.62, 12, cGold);
      addCyl(goldB, jp[0], jp[1], jp[2] + 3.48, jp[2] + 3.55, 0.38, 0.38, 10, cGold);
      addSphere(goldB, jp[0], jp[1], jp[2] + 3.04, 0.12, 0.12, 0.14, 8, 6, cGold);
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * Math.PI * 2;
        addSphere(lampGlowB, jp[0] + Math.cos(ka) * 0.56, jp[1] + Math.sin(ka) * 0.56, jp[2] + 3.28, 0.045, 0.045, 0.068, 6, 4, cFlame);
      }
      addSphere(lampGlowB, jp[0], jp[1], jp[2] + 3.58, 0.06, 0.06, 0.09, 6, 4, cFlame);
    }

    // 7. Sittable Sculpted Royal PEACOCK TAKHT / Maharaja Diwan inside Darbar Hall (u = -3.6, v = -7.55, facing North!)
    // Stepped rosewood & antique-brass royal dais + lotus corner posts + scalloped gilded arch backrest + silk cylindrical bolsters!
    f.box(woodB, -5.32, -8.12, deckW + 0.02, -1.88, -6.92, deckW + 0.22, cRosewood);
    f.box(goldB, -5.36, -8.14, deckW + 0.20, -1.84, -6.88, deckW + 0.28, cGold);
    f.box(fabricB, -5.02, -7.96, deckW + 0.28, -2.18, -7.06, deckW + 0.50, cCrimson);
    f.box(goldB, -5.04, -7.12, deckW + 0.28, -2.16, -7.04, deckW + 0.36, cGold); // gilded seat valance trim
    // Plush saffron-gold back cushions & sculpted cylindrical royal bolsters at both armrests
    f.box(fabricB, -4.68, -7.92, deckW + 0.50, -2.52, -7.64, deckW + 0.78, cSaffron);
    for (const bu of [-4.86, -2.34]) {
      const bA = f.pt(bu, -7.82, deckW + 0.62), bB = f.pt(bu, -7.18, deckW + 0.62);
      addBeam(fabricB, bA, bB, 0.14, cSaffron, 10);
      addSphere(goldB, bA[0], bA[1], bA[2], 0.12, 0.12, 0.12, 8, 5, cGold);
      addSphere(goldB, bB[0], bB[1], bB[2], 0.12, 0.12, 0.12, 8, 5, cGold);
    }
    // Carved gilded corner throne posts + scalloped cusped royal Peacock Arch backrest!
    for (const pu of [-5.08, -2.12]) {
      const tp = f.pt(pu, -7.98, deckW + 0.28);
      addCyl(goldB, tp[0], tp[1], tp[2], tp[2] + 1.38, 0.085, 0.068, 10, cGold);
      addSphere(goldB, tp[0], tp[1], tp[2] + 1.46, 0.11, 0.11, 0.13, 10, 6, cGold);
      addCyl(goldB, tp[0], tp[1], tp[2] + 1.56, tp[2] + 1.72, 0.03, 0.006, 6, cGold);
    }
    f.box(woodB, -4.98, -8.04, deckW + 0.50, -2.22, -7.94, deckW + 1.18, cCrimson);
    addCuspedArch(goldB, f, -5.02, -2.18, -8.08, -7.90, deckW + 1.05, deckW + 1.58, deckW + 1.72, cGold, 5);
    const crestP = f.pt(-3.6, -7.98, deckW + 1.82);
    addSphere(goldB, crestP[0], crestP[1], crestP[2], 0.24, 0.10, 0.24, 12, 8, cGold);
    pushObsFrameBox(f, -5.32, -8.12, -1.88, -6.95, deckW, deckW + 1.45);
    addPalaceSeat('seat-raj-niwas-takht', 'Raj Niwas Darbar Peacock Takht', -3.6, -7.45, deckW + 0.04, 0, 'sofa', 0.48, { standU: -3.6, standV: -6.38, indoorView: true });

    // 8. Upper 2nd-Storey Facade Enclosing Wall (w = deckW + 3.55 .. roofW) + Recessed Arched Heritage Windows + Chhajja + Kangura Merlons!
    f.box(marbleB, -13.5, -5.24, deckW + 3.55, 13.5, -4.94, roofW, cMarble, 2.6, 0.92);
    f.box(marbleB, -13.5, -8.55, deckW + 3.55, 13.5, -8.22, roofW, cMarble, 2.6, 0.92);
    for (let u = -11.4; u <= 11.4; u += 2.85) {
      const z0 = deckW + 3.85;
      addWindowPanel(f, u - 0.68, u + 0.68, -8.58, z0, z0 + 1.85, false, cWinAmber);
      addCuspedArch(marbleB, f, u - 0.85, u + 0.85, -8.64, -8.50, z0 + 1.15, z0 + 1.98, z0 + 2.25, cMarbleWarm, 3);
      addWindowPanel(f, u - 0.68, u + 0.68, -4.91, z0, z0 + 1.85, true, cWinAmber);
      addCuspedArch(marbleB, f, u - 0.85, u + 0.85, -4.98, -4.84, z0 + 1.15, z0 + 1.98, z0 + 2.25, cMarbleWarm, 3);
    }
    // Chamfered sloping chhajja cornice & continuous carved marble dado + stepped Rajput kangura merlon parapet!
    f.box(marbleB, -14.0, -9.0, roofW - 0.30, 14.0, -4.55, roofW - 0.02, cMarbleWarm, 2.6);
    f.box(marbleB, -13.55, -8.68, roofW, 13.55, -8.42, roofW + 0.36, cMarbleWarm, 2.4);
    f.box(marbleB, -13.55, -5.12, roofW, 13.55, -4.86, roofW + 0.36, cMarbleWarm, 2.4);
    f.box(marbleB, -13.55, -8.42, roofW, -13.28, -5.12, roofW + 0.36, cMarbleWarm, 2.4);
    f.box(marbleB, 13.28, -8.42, roofW, 13.55, -5.12, roofW + 0.36, cMarbleWarm, 2.4);
    for (let u = -13.1; u <= 13.1; u += 0.92) {
      f.box(marbleB, u - 0.28, -8.67, roofW + 0.36, u + 0.28, -8.43, roofW + 0.56, cMarble);
      f.box(marbleB, u - 0.17, -8.65, roofW + 0.56, u + 0.17, -8.45, roofW + 0.68, cMarble);
      f.box(marbleB, u - 0.28, -5.11, roofW + 0.36, u + 0.28, -4.87, roofW + 0.56, cMarble);
      f.box(marbleB, u - 0.17, -5.09, roofW + 0.56, u + 0.17, -4.89, roofW + 0.68, cMarble);
    }
    for (let v = -8.3; v <= -5.2; v += 0.92) {
      f.box(marbleB, -13.54, v - 0.26, roofW + 0.36, -13.29, v + 0.26, roofW + 0.56, cMarble);
      f.box(marbleB, -13.52, v - 0.16, roofW + 0.56, -13.31, v + 0.16, roofW + 0.68, cMarble);
      f.box(marbleB, 13.29, v - 0.26, roofW + 0.36, 13.54, v + 0.26, roofW + 0.56, cMarble);
      f.box(marbleB, 13.31, v - 0.16, roofW + 0.56, 13.52, v + 0.16, roofW + 0.68, cMarble);
    }

    // ---- F. WALKABLE GRAND CARVED MARBLE SWITCHBACK STAIRCASE (u: +5.8..+13.1, v: -8.25..-5.20, deckW -> roofW!) ----
    // Flat stair lobby at u: +5.8..+7.35 (directly inside Portal 4 & open from Darbar Hall!) so Avatar enters effortlessly!
    const midW = deckW + 3.26; // intermediate landing half-way up (z = +3.76 m)
    const nSteps = 16;
    // Flight 1 (North half v: -6.55..-5.22, ascending East u: +7.35 -> +11.45, w: deckW -> midW)
    for (let s = 0; s < nSteps; s++) {
      const su0 = 7.35 + (s / nSteps) * 4.10;
      const su1 = 7.35 + ((s + 1) / nSteps) * 4.10 + 0.04;
      const sw = deckW + ((s + 1) / nSteps) * 3.26;
      f.box(marbleB, su0, -6.55, deckW + (s / nSteps) * 3.26 - 0.25, su1, -5.22, sw, s % 2 ? cMarble : cMarbleWarm, 1.8);
    }
    // Smooth continuous walkable ramp quad matching Flight 1 steps (zero bounce, silky climb!) + carved marble handrail!
    pushWalkQuadUp(
      f.pt(7.24, -6.58, deckW + 0.02), f.pt(11.54, -6.58, midW),
      f.pt(11.54, -5.18, midW), f.pt(7.24, -5.18, deckW + 0.02),
    );
    addBeam(marbleB, f.pt(7.35, -6.54, deckW + 0.92), f.pt(11.42, -6.54, midW + 0.92), 0.065, cMarble, 6);
    // East Mid-Landing (u: +11.40..+13.12, v: -8.24..-5.20, w: midW)
    f.box(marbleB, 11.40, -8.24, midW - 0.28, 13.15, -5.20, midW, cMarbleWarm, 2.0);
    pushWalkFrameQuad(f, 11.30, -8.26, 13.15, -5.18, midW);
    // Center carved marble divider wall between Flight 1 & Flight 2
    f.box(marbleB, 7.35, -6.82, deckW, 11.42, -6.55, roofW, cMarbleWarm, 2.0);
    pushObsFrameBox(f, 7.35, -6.84, 11.42, -6.54, deckW, roofW);
    // Flight 2 (South half v: -8.22..-6.84, ascending West u: +11.42 -> +6.42, w: midW -> roofW)
    for (let s = 0; s < nSteps; s++) {
      const su1 = 11.42 - (s / nSteps) * 5.0;
      const su0 = 11.42 - ((s + 1) / nSteps) * 5.0 - 0.04;
      const sw = midW + ((s + 1) / nSteps) * 3.26;
      f.box(marbleB, su0, -8.22, midW + (s / nSteps) * 3.26 - 0.25, su1, -6.84, sw, s % 2 ? cMarble : cMarbleWarm, 1.8);
    }
    // Smooth continuous walkable ramp quad matching Flight 2 steps right up onto Rooftop Terrace! + carved handrail!
    pushWalkQuadUp(
      f.pt(11.50, -8.26, midW), f.pt(6.30, -8.26, roofW),
      f.pt(6.30, -6.80, roofW), f.pt(11.50, -6.80, midW),
    );
    addBeam(marbleB, f.pt(11.42, -6.86, midW + 0.92), f.pt(6.42, -6.86, roofW + 0.92), 0.065, cMarble, 6);

    // ---- G. OPEN UPPER ROOFTOP CHHATRI TERRACE (w = roofW = deckW + 6.52 -> z = +7.02 m!) & OPEN 3RD-STOREY MAHARAJA PAVILION ----
    // Rooftop Pietra Dura marble floor leaving clean stairwell cutout at u: +6.42..+11.55, v: -8.30..-6.75!
    f.box(pietraDuraB, -13.35, -8.45, roofW - 0.24, 6.42, -5.02, roofW, cWhite, 2.8);
    f.box(pietraDuraB, 6.38, -6.74, roofW - 0.24, 13.35, -5.02, roofW, cWhite, 2.8);
    f.box(pietraDuraB, 11.55, -8.45, roofW - 0.24, 13.35, -6.72, roofW, cWhite, 2.8);
    pushWalkFrameQuad(f, -13.40, -8.48, 6.48, -4.98, roofW);
    pushWalkFrameQuad(f, 6.32, -6.78, 13.40, -4.98, roofW);
    pushWalkFrameQuad(f, 11.48, -8.48, 13.40, -6.68, roofW);
    // Stairwell rooftop safety balustrades on North & East cutout edges (leaves West emergence u = +6.42 open!)
    f.box(jaliB, 6.45, -6.82, roofW, 11.60, -6.68, roofW + 0.88, cWhite, 1.1);
    f.box(marbleB, 6.42, -6.86, roofW + 0.88, 11.62, -6.64, roofW + 1.00, cMarble);
    pushObsFrameBox(f, 6.45, -6.88, 11.64, -6.64, roofW, roofW + 1.25);
    f.box(jaliB, 11.50, -8.35, roofW, 11.64, -6.70, roofW + 0.88, cWhite, 1.1);
    f.box(marbleB, 11.46, -8.38, roofW + 0.88, 11.68, -6.66, roofW + 1.00, cMarble);
    pushObsFrameBox(f, 11.46, -8.38, 11.68, -6.66, roofW, roofW + 1.25);
    // Rooftop perimeter parapet safety colliders (leave West u=-13.5 OPEN into the new West Rooftop Sunset Promenade!)
    pushObsFrameBox(f, -13.6, -8.72, 13.6, -8.38, roofW, roofW + 1.35);
    pushObsFrameBox(f, -13.6, -5.12, 13.6, -4.82, roofW, roofW + 1.35);
    pushObsFrameBox(f, 13.30, -8.65, 13.65, -4.90, roofW, roofW + 1.35);

    // Open-Sided 3rd-Storey Maharaja Baradari Pavilion (u: -5.4..+5.4, v: -8.35..-5.1, roofW .. roofW + 2.95) — WALK RIGHT THROUGH!
    const barColsU = [-5.1, -1.7, 1.7, 5.1];
    for (const bu of barColsU) {
      for (const bv of [-8.18, -5.26]) {
        f.box(marbleB, bu - 0.22, bv - 0.20, roofW, bu + 0.22, bv + 0.20, roofW + 2.95, cMarble);
        f.box(marbleB, bu - 0.30, bv - 0.26, roofW, bu + 0.30, bv + 0.26, roofW + 0.26, cMarbleWarm);
        f.box(marbleB, bu - 0.28, bv - 0.24, roofW + 2.68, bu + 0.28, bv + 0.24, roofW + 2.95, cMarbleWarm);
        pushObsFrameBox(f, bu - 0.24, bv - 0.22, bu + 0.24, bv + 0.22, roofW, roofW + 2.95);
      }
    }
    // 2 Panoramic Cushioned Marble Divans tucked beside South & North Baradari arches (leaves central rooftop promenade 100% clear!)
    for (const [ru, rv, rId, rLbl, rYaw, rBackOff, rStandV] of [
      [-3.35, -7.42, 'seat-raj-rooftop-south', 'Rooftop Baradari Lake-View Divan (South)', Math.PI, 0.22, -6.42],
      [3.35,  -5.94, 'seat-raj-rooftop-north', 'Rooftop Baradari Palace-City Divan (North)', 0, -0.22, -6.92],
    ]) {
      f.box(marbleB, ru - 0.84, rv - 0.30, roofW, ru + 0.84, rv + 0.30, roofW + 0.34, cMarbleWarm);
      f.box(fabricB, ru - 0.80, rv - 0.27, roofW + 0.34, ru + 0.80, rv + 0.27, roofW + 0.46, cCrimson);
      f.box(fabricB, ru - 0.74, rv + rBackOff - 0.08, roofW + 0.46, ru + 0.74, rv + rBackOff + 0.08, roofW + 0.66, cSaffron);
      pushObsFrameBox(f, ru - 0.82, rv - 0.28, ru + 0.82, rv + 0.28, roofW, roofW + 0.72);
      addPalaceSeat(rId, rLbl, ru, rv, roofW, rYaw, 'sofa', 0.46, { standU: ru, standV: rStandV, indoorView: true });
    }
    for (let k = 0; k < 3; k++) {
      addCuspedArch(marbleB, f, barColsU[k] + 0.18, barColsU[k + 1] - 0.18, -8.34, -8.02, roofW + 1.95, roofW + 2.68, roofW + 2.98, cMarble, 5);
      addCuspedArch(marbleB, f, barColsU[k] + 0.18, barColsU[k + 1] - 0.18, -5.42, -5.10, roofW + 1.95, roofW + 2.68, roofW + 2.98, cMarble, 5);
    }
    // Overhanging 3rd-storey cornice slab + grand sculpted 16-seg fluted central Lotus Dome!
    f.box(marbleB, -5.85, -8.75, roofW + 2.86, 5.85, -4.75, roofW + 3.16, cMarbleWarm);
    const cDomeP = f.pt(0, -6.7, roofW + 3.14);
    addLotusDome(marbleB, goldB, cDomeP[0], cDomeP[1], cDomeP[2], 2.55, 3.05, cMarble, cGold, true);

    // ---- H. HOLLOW, FULLY ENTERABLE North-West Royal Lake Suite & Sacred Mandir Alcove (u: -13.4..+2.0, v: +6.0..+8.55) ----
    f.box(pietraDuraB, -13.25, 6.02, deckW - 0.01, 1.85, 8.35, deckW + 0.02, cWhite, 2.4);
    pushWalkFrameQuad(f, -13.2, 5.95, 1.85, 8.30, deckW + 0.02);
    // South (Courtyard-facing) Open Arched Verandah Wall (v: +6.0..+6.28): 2 wide OPEN portals [-9.8..-6.6] & [-2.4..+0.8]!
    const nwSouthPiers = [[-13.5, -9.8], [-6.6, -2.4], [0.8, 2.05]];
    for (const [u0, u1] of nwSouthPiers) {
      f.box(marbleB, u0, 6.02, deckW, u1, 6.28, deckW + 3.45, cMarble, 2.4, 0.90);
      pushObsFrameBox(f, u0, 5.98, u1, 6.32, deckW, deckW + 3.45);
    }
    addCuspedArch(marbleB, f, -9.8, -6.6, 6.00, 6.30, deckW + 2.38, deckW + 3.18, deckW + 3.48, cMarbleWarm, 5);
    addCuspedArch(marbleB, f, -2.4, 0.8, 6.00, 6.30, deckW + 2.38, deckW + 3.18, deckW + 3.48, cMarbleWarm, 5);
    // North (Lake-facing) Wall with wide open lakeside viewing arches + OPEN Walk-Through Portal (u: -8.6..-6.4) onto North Outer Lake Verandah!
    f.box(marbleB, -13.5, 8.26, deckW, -8.6, 8.55, deckW + 0.84, cMarble, 2.4, 0.90);
    f.box(marbleB, -6.4, 8.26, deckW, 2.05, 8.55, deckW + 0.84, cMarble, 2.4, 0.90);
    pushObsFrameBox(f, -13.55, 8.22, -8.6, 8.58, deckW, deckW + 3.45);
    pushObsFrameBox(f, -6.4, 8.22, 2.08, 8.58, deckW, deckW + 3.45);
    for (const [u0, u1] of [[-13.5, -11.4], [-8.8, -8.55], [-6.45, -6.2], [-3.8, -1.8], [0.8, 2.05]]) {
      f.box(marbleB, u0, 8.26, deckW + 0.84, u1, 8.55, deckW + 3.45, cMarble, 2.4);
    }
    for (const [w0, w1] of [[-11.4, -8.8], [-8.6, -6.4], [-6.2, -3.8], [-1.8, 0.8]]) {
      addCuspedArch(marbleB, f, w0, w1, 8.24, 8.56, deckW + 2.22, deckW + 2.98, deckW + 3.45, cMarbleWarm, 5);
    }
    // East, West & Suite/Mandir divider walls
    f.box(marbleB, -13.5, 6.02, deckW, -13.18, 8.55, deckW + 5.65, cMarble, 2.4);
    f.box(marbleB, 1.78, 6.02, deckW, 2.05, 8.55, deckW + 5.65, cMarble, 2.4);
    f.box(marbleB, -4.45, 7.55, deckW, -4.20, 8.26, deckW + 3.45, cMarbleWarm, 2.2); // partial suite/mandir screen (generous 1.27 m pass-through!)
    pushObsFrameBox(f, -13.55, 5.98, -13.14, 8.58, deckW, deckW + 5.65);
    pushObsFrameBox(f, 1.75, 5.98, 2.08, 8.58, deckW, deckW + 5.65);
    pushObsFrameBox(f, -4.48, 7.52, -4.18, 8.28, deckW, deckW + 3.45);
    // Coffered rosewood ceiling of NW Suite + Upper 2nd Storey (w = deckW + 3.45 .. 5.75) + recessed heritage windows!
    f.box(woodB, -13.2, 6.26, deckW + 3.25, 1.80, 8.28, deckW + 3.50, cRosewood, 2.2);
    f.box(marbleB, -13.5, 6.02, deckW + 3.45, 2.05, 8.55, deckW + 5.60, cMarble, 2.6, 0.90);
    f.box(marbleB, -13.9, 5.85, deckW + 5.45, 2.4, 8.95, deckW + 5.75, cMarbleWarm);
    for (let u = -11.4; u <= 0.2; u += 2.9) {
      addWindowPanel(f, u - 0.65, u + 0.65, 8.58, deckW + 3.65, deckW + 5.05, true, cWinAmber);
      addWindowPanel(f, u - 0.65, u + 0.65, 5.99, deckW + 3.65, deckW + 5.05, false, cWinAmber);
      addCuspedArch(marbleB, f, u - 0.82, u + 0.82, 8.48, 8.68, deckW + 4.25, deckW + 5.02, deckW + 5.30, cMarbleWarm, 3);
    }
    for (let u = -13.0; u <= 1.6; u += 1.05) {
      f.box(marbleB, u - 0.28, 8.32, deckW + 5.75, u + 0.28, 8.60, deckW + 6.25, cMarble);
    }
    // Carved Rosewood Four-Poster Royal Canopy Bed inside NW Lake Suite (u: -11.6..-9.2, v: +6.75..+8.05)
    f.box(woodB, -11.6, 6.78, deckW + 0.02, -9.2, 8.02, deckW + 0.36, cRosewood);
    f.box(fabricB, -11.52, 6.84, deckW + 0.36, -9.28, 7.96, deckW + 0.56, cIvory);
    f.box(fabricB, -11.46, 6.92, deckW + 0.56, -10.85, 7.88, deckW + 0.72, cCrimson);
    for (const bx of [-11.55, -9.25]) {
      for (const by of [6.82, 7.98]) {
        const bp = f.pt(bx, by, deckW + 0.02);
        addCyl(woodB, bp[0], bp[1], bp[2], bp[2] + 2.35, 0.055, 0.048, 8, cRosewood);
      }
    }
    f.box(woodB, -11.62, 6.76, deckW + 2.32, -9.18, 8.04, deckW + 2.44, cRosewood);
    f.box(fabricB, -11.52, 6.84, deckW + 2.40, -9.28, 7.96, deckW + 2.46, cIvory);
    pushObsFrameBox(f, -11.62, 6.76, -9.18, 8.04, deckW, deckW + 1.15);
    addPalaceSeat('seat-raj-suite-bed', 'Raj Niwas Royal Lake Suite Canopy Bed', -10.35, 7.40, deckW + 0.02, Math.PI, 'sofa', 0.52, { standU: -10.35, standV: 6.42, indoorView: true });
    // Carved Cushioned Marble Lakeside Window Seat inside NW Royal Suite looking NORTH across Lago Sereno & Villa Aurelia!
    f.box(marbleB, -5.85, 7.42, deckW + 0.02, -4.35, 8.08, deckW + 0.37, cMarbleWarm);
    f.box(fabricB, -5.80, 7.46, deckW + 0.37, -4.40, 8.04, deckW + 0.50, cCrimson);
    f.box(fabricB, -5.72, 7.48, deckW + 0.50, -4.48, 7.62, deckW + 0.68, cSaffron);
    pushObsFrameBox(f, -5.82, 7.44, -4.38, 8.06, deckW, deckW + 0.68);
    addPalaceSeat('seat-raj-nw-window', 'NW Royal Suite Lake-View Arch Seat', -5.10, 7.78, deckW + 0.02, 0, 'sofa', 0.50, { standU: -5.10, standV: 6.78, indoorView: true });

    // Sacred Carved Marble MANDIR Shrine Alcove (u = -0.8, v = +7.45..+8.20)!
    f.box(marbleB, -1.75, 7.45, deckW + 0.02, 0.15, 8.20, deckW + 0.62, cMarbleWarm);
    pushObsFrameBox(f, -1.80, 7.42, 0.20, 8.24, deckW, deckW + 1.85);
    f.box(goldB, -1.55, 7.52, deckW + 0.62, -0.05, 8.15, deckW + 0.70, cGold);
    for (const mu of [-1.45, -0.15]) {
      const mp = f.pt(mu, 7.58, deckW + 0.70);
      addCyl(marbleB, mp[0], mp[1], mp[2], mp[2] + 1.52, 0.065, 0.055, 8, cMarble);
    }
    addCuspedArch(marbleB, f, -1.45, -0.15, 7.52, 7.66, deckW + 1.85, deckW + 2.22, deckW + 2.40, cMarble, 3);
    const mandirTop = f.pt(-0.80, 7.82, deckW + 2.40);
    addLotusDome(marbleB, goldB, mandirTop[0], mandirTop[1], mandirTop[2], 0.44, 0.56, cMarble, cGold, true);
    // Hanging sacred brass temple ghanta bell in Mandir archway!
    {
      const mb = f.pt(-0.80, 7.60, deckW + 0.70);
      addCyl(goldB, mb[0], mb[1], mb[2] + 1.14, mb[2] + 1.48, 0.010, 0.010, 6, cGold);
      addCyl(goldB, mb[0], mb[1], mb[2] + 0.96, mb[2] + 1.14, 0.085, 0.036, 10, cGold);
    }
    // Sacred golden murti niche & brass aarti stand
    f.box(sheeshB, -1.25, 8.08, deckW + 0.72, -0.35, 8.18, deckW + 2.08, cWhite, 1.4);
    addBrassDeepstambh(...f.pt(-1.92, 7.52, deckW + 0.02), 0.56);
    addBrassDeepstambh(...f.pt(0.32, 7.52, deckW + 0.02), 0.56);

    // Open NE Courtyard Archway Colonade into the Grand North Outer Lake Verandah (v = +8.55..+15.8) & East Verandah (u = +13.5..+15.8)!
    for (const [cu, cv] of [[5.2, 8.42], [9.2, 8.42], [13.52, -4.8], [13.52, 4.8], [13.52, 8.42]]) {
      const cp = f.pt(cu, cv, deckW);
      addCyl(marbleB, cp[0], cp[1], cp[2], cp[2] + 3.35, 0.20, 0.17, 10, cMarble);
      addCyl(goldB, cp[0], cp[1], cp[2] + 3.20, cp[2] + 3.35, 0.18, 0.25, 10, cGold);
      pushObsFrameBox(f, cu - 0.22, cv - 0.22, cu + 0.22, cv + 0.22, deckW, deckW + 3.35);
    }
    // NE Water-Watch Chhatri Lakeside Marble Seat overlooking Lago Sereno & North Outer Verandah!
    f.box(marbleB, 11.45, 6.72, deckW + 0.02, 12.65, 7.52, deckW + 0.34, cMarbleWarm);
    f.box(fabricB, 11.50, 6.76, deckW + 0.34, 12.60, 7.48, deckW + 0.45, cCrimson);
    pushObsFrameBox(f, 11.46, 6.72, 12.64, 7.50, deckW, deckW + 0.65);
    addPalaceSeat('seat-raj-ne-chhatri', 'NE Water-Watch Chhatri Lake Bench', 12.05, 7.12, deckW + 0.02, -0.65, 'sofa', 0.45, { standU: 10.65, standV: 6.35, indoorView: true });

    // =========================================================================
    // ---- I. 360° OUTER MARBLE & PIETRA DURA LAKE VERANDAH + SOUTH BRIDGE GHAT + NORTH BOAT GATE! ----
    // =========================================================================
    // 1. Continuous Pietra Dura Verandah Floors wrapping South (v: -15.8..-8.55), North (v: +8.55..+15.8) & East (u: +13.5..+15.8)!
    boxGhat(pietraDuraB, -18.0, -15.9, deckW - 0.02, 15.9, -8.52, deckW + 0.015, cWhite, 3.2);
    f.box(pietraDuraB, -18.0, 8.52, deckW - 0.02, 15.9, 15.9, deckW + 0.015, cWhite, 3.2);
    f.box(pietraDuraB, 13.5, -15.9, deckW - 0.02, 15.9, 15.9, deckW + 0.015, cWhite, 3.2);
    if (ghatNotch) {
      pushWalkFrameQuad(f, -18.2, -16.0, ghatNotch.u0, -8.45, deckW);
      pushWalkFrameQuad(f, ghatNotch.u1, -16.0, 16.0, -8.45, deckW);
      pushWalkFrameQuad(f, ghatNotch.u0, ghatNotch.v1, ghatNotch.u1, -8.45, deckW);
    } else {
      pushWalkFrameQuad(f, -18.2, -16.0, 16.0, -8.45, deckW);
    }
    pushWalkFrameQuad(f, -18.2, 8.45, 16.0, 16.0, deckW);
    pushWalkFrameQuad(f, 13.4, -16.0, 16.0, 16.0, deckW);

    // 2. South Bridge Grand Marble Torana Gateway & 6-Step Ghat Stair (u = -11.4..-6.5, v = -16.4..-12.6 -> meets bridge-raj-south at [-54,-112.2]!)
    {
      const gU0 = -11.15, gU1 = -6.75;
      const wBridge = -0.56 - wz; // local w = +0.71 m matching bridge-raj-south north bridgehead!
      // Lower South Bridge Arrival Terrace flush with bridge-raj-south north end (v: -16.8..-14.9, w = wBridge)
      f.box(marbleB, gU0 - 0.35, -17.0, -2.4, gU1 + 0.35, -14.8, wBridge, cMarbleWarm, 2.2);
      f.box(pietraDuraB, gU0 - 0.20, -16.8, wBridge - 0.02, gU1 + 0.20, -14.8, wBridge + 0.015, cWhite, 2.2);
      pushWalkFrameQuad(f, gU0 - 0.25, -17.0, gU1 + 0.25, -14.75, wBridge + 0.01);
      // 6 Wide Carved Makrana Marble Ghat Steps climbing smoothly from South Bridge Terrace (wBridge=0.71) up to Verandah (deckW=1.85)!
      const nSt = 6;
      const vRunStart = -14.85, vRunEnd = -12.35;
      for (let s = 0; s < nSt; s++) {
        const sv0 = vRunStart + (s / nSt) * (vRunEnd - vRunStart);
        const sv1 = vRunStart + ((s + 1) / nSt) * (vRunEnd - vRunStart) + 0.06;
        const sw = wBridge + ((s + 1) / nSt) * (deckW - wBridge);
        f.box(marbleB, gU0, sv0, wBridge - 0.2, gU1, sv1, sw, s % 2 ? cMarble : cMarbleWarm, 1.8);
      }
      pushWalkQuadUp(
        f.pt(gU0, vRunStart - 0.08, wBridge + 0.01), f.pt(gU1, vRunStart - 0.08, wBridge + 0.01),
        f.pt(gU1, vRunEnd + 0.08, deckW + 0.01), f.pt(gU0, vRunEnd + 0.08, deckW + 0.01),
      );
      // Flanking carved marble Torana Archway Pillars + Scalloped Gate Arch & Lotus Crown at South Garden Bridge Entrance!
      for (const tu of [gU0 - 0.26, gU1 + 0.26]) {
        f.box(marbleB, tu - 0.36, -15.35, wBridge, tu + 0.36, -14.55, deckW + 3.85, cMarble, 1.8);
        const cp = f.pt(tu, -14.95, deckW + 3.85);
        addLotusDome(marbleB, goldB, cp[0], cp[1], cp[2], 0.52, 0.68, cMarble, cGold, true);
        pushObsFrameBox(f, tu - 0.38, -15.40, tu + 0.38, -14.50, wBridge, deckW + 3.85);
        // Side cheek balustrade keeping walkers safely inside the ghat stairs
        f.box(marbleB, tu - 0.16, -15.10, wBridge, tu + 0.16, -12.35, deckW + 0.88, cMarbleWarm, 1.6);
        pushObsFrameBox(f, tu - 0.20, -15.10, tu + 0.20, -12.35, wBridge, deckW + 1.25);
        addBrassDeepstambh(...f.pt(tu, -12.15, deckW), 0.88);
      }
      addCuspedArch(marbleB, f, gU0 + 0.10, gU1 - 0.10, -15.25, -14.65, deckW + 2.55, deckW + 3.45, deckW + 3.92, cMarble, 5);
      f.box(marbleB, gU0 - 0.62, -15.45, deckW + 3.88, gU1 + 0.62, -14.45, deckW + 4.10, cMarbleWarm);
      const sgTop = f.pt((gU0 + gU1) * 0.5, -14.95, deckW + 4.10);
      addLotusDome(marbleB, goldB, sgTop[0], sgTop[1], sgTop[2], 0.72, 0.90, cMarble, cGold, true);
    }

    // 3. North Royal Boat Arrival Gate (u = +1.6..+6.4, v = +15.85 -> welcomes walkers straight up from pier-raj-niwas!)
    for (const tu of [1.55, 6.45]) {
      f.box(marbleB, tu - 0.36, 15.20, deckW, tu + 0.36, 16.00, deckW + 3.65, cMarble, 1.8);
      const cp = f.pt(tu, 15.60, deckW + 3.65);
      addLotusDome(marbleB, goldB, cp[0], cp[1], cp[2], 0.50, 0.64, cMarble, cGold, true);
      pushObsFrameBox(f, tu - 0.38, 15.18, tu + 0.38, 16.02, deckW, deckW + 3.65);
      addBrassDeepstambh(...f.pt(tu, 14.55, deckW), 0.90);
    }
    addCuspedArch(marbleB, f, 1.90, 6.10, 15.32, 15.88, deckW + 2.45, deckW + 3.28, deckW + 3.72, cMarble, 5);
    f.box(marbleB, 1.20, 15.12, deckW + 3.68, 6.80, 16.08, deckW + 3.90, cMarbleWarm);
    const ngTop = f.pt(4.0, 15.60, deckW + 3.90);
    addLotusDome(marbleB, goldB, ngTop[0], ngTop[1], ngTop[2], 0.68, 0.84, cMarble, cGold, true);

    // 4. South & North Outer Lakefront Tourist Tea Terraces, Handloom Parasols & Sittable Sunset Divans!
    const outerVerandahDivans = [
      ['seat-raj-south-verandah-1', 'South Lake Verandah Sunset Lounge West', -2.6, -13.9, Math.PI, -2.6, -12.6],
      ['seat-raj-south-verandah-2', 'South Lake Verandah Sunset Lounge Center', 4.2, -13.9, Math.PI, 4.2, -12.6],
      ['seat-raj-south-verandah-3', 'South Lake Verandah Sunset Lounge East', 10.6, -13.9, Math.PI, 10.6, -12.6],
      ['seat-raj-north-tea-1', 'North Lake Tea Verandah Lounge West', -9.2, 13.6, 0, -9.2, 12.2],
      ['seat-raj-north-tea-2', 'North Lake Tea Verandah Lounge Center', -2.8, 13.6, 0, -2.8, 12.2],
      ['seat-raj-north-tea-3', 'North Lake Tea Verandah Lounge East', 10.8, 13.6, 0, 10.8, 12.2],
    ];
    for (const [sid, slbl, du, dv, syaw, stu, stv] of outerVerandahDivans) {
      f.box(woodB, du - 0.96, dv - 0.42, deckW, du + 0.96, dv + 0.42, deckW + 0.28, cRosewood);
      f.box(fabricB, du - 0.92, dv - 0.38, deckW + 0.28, du + 0.92, dv + 0.38, deckW + 0.45, cIvory);
      f.box(fabricB, du - 0.86, dv - 0.32, deckW + 0.45, du - 0.50, dv + 0.32, deckW + 0.62, cCrimson);
      f.box(fabricB, du + 0.50, dv - 0.32, deckW + 0.45, du + 0.86, dv + 0.32, deckW + 0.62, cSaffron);
      pushObsFrameBox(f, du - 0.90, dv - 0.38, du + 0.90, dv + 0.38, deckW, deckW + 0.68);
      addPalaceSeat(sid, slbl, du, dv, deckW, syaw, 'sofa', 0.46, { standU: stu, standV: stv });
      // Handloom ivory tourist parasol & marble tea table beside alternating lounges
      const tp = f.pt(du + 1.55, dv, deckW);
      addCyl(marbleB, tp[0], tp[1], tp[2], tp[2] + 0.56, 0.36, 0.38, 10, cMarbleWarm);
      addCyl(woodB, tp[0], tp[1], tp[2] + 0.56, tp[2] + 2.68, 0.045, 0.04, 8, cRosewood);
      addCyl(fabricB, tp[0], tp[1], tp[2] + 2.34, tp[2] + 2.78, 1.52, 0.06, 10, cIvory);
    }

    // 5. Continuous Carved Pierced-Jali Lakefront Balustrade & Safety Colliders wrapping South, North & East Verandah Edges!
    const addPerimeterJaliU = (u0, u1, vLine) => {
      if (u1 - u0 < 0.4) return;
      f.box(jaliB, u0, vLine - 0.08, deckW + 0.06, u1, vLine + 0.08, deckW + 0.80, cWhite, 1.25);
      f.box(marbleB, u0 - 0.04, vLine - 0.13, deckW + 0.80, u1 + 0.04, vLine + 0.13, deckW + 0.94, cMarble);
      pushObsFrameBox(f, u0, vLine - 0.18, u1, vLine + 0.18, deckW, deckW + 1.38);
      for (let pu = u0 + 3.2; pu < u1 - 1.5; pu += 4.2) {
        f.box(marbleB, pu - 0.18, vLine - 0.18, deckW, pu + 0.18, vLine + 0.18, deckW + 1.06, cMarbleWarm);
        const lp = f.pt(pu, vLine, deckW + 1.06);
        addSphere(goldB, lp[0], lp[1], lp[2] + 0.08, 0.10, 0.10, 0.12, 8, 5, cGold);
      }
    };
    const addPerimeterJaliV = (v0, v1, uLine) => {
      if (v1 - v0 < 0.4) return;
      f.box(jaliB, uLine - 0.08, v0, deckW + 0.06, uLine + 0.08, v1, deckW + 0.80, cWhite, 1.25);
      f.box(marbleB, uLine - 0.13, v0 - 0.04, deckW + 0.80, uLine + 0.13, v1 + 0.04, deckW + 0.94, cMarble);
      pushObsFrameBox(f, uLine - 0.18, v0, uLine + 0.18, v1, deckW, deckW + 1.38);
      for (let pv = v0 + 3.2; pv < v1 - 1.5; pv += 4.2) {
        f.box(marbleB, uLine - 0.18, pv - 0.18, deckW, uLine + 0.18, pv + 0.18, deckW + 1.06, cMarbleWarm);
        const lp = f.pt(uLine, pv, deckW + 1.06);
        addSphere(goldB, lp[0], lp[1], lp[2] + 0.08, 0.10, 0.10, 0.12, 8, 5, cGold);
      }
    };
    // South Outer Verandah + Charbagh South Rail (open ONLY at South Bridge Torana Gate u: -11.4..-6.5!)
    addPerimeterJaliU(ibU0 + 0.25, -11.45, ibV0 + 0.25);
    addPerimeterJaliU(-6.45, ibU1 - 0.25, ibV0 + 0.25);
    // North Outer Verandah + Charbagh North Rail (open ONLY at North Boat Arrival Gate u: +1.6..+6.4!)
    addPerimeterJaliU(ibU0 + 0.25, 1.55, ibV1 - 0.25);
    addPerimeterJaliU(6.45, ibU1 - 0.25, ibV1 - 0.25);
    // East Outer Verandah Rail (open ONLY at East Royal Forecourt v: -2.95..+2.95!)
    addPerimeterJaliV(ibV0 + 0.25, -2.95, ibU1 - 0.25);
    addPerimeterJaliV(2.95, ibV1 - 0.25, ibU1 - 0.25);
    // West Charbagh Outer Lakefront Rail (continuous panoramic lake viewing railing!)
    addPerimeterJaliV(ibV0 + 0.25, ibV1 - 0.25, ibU0 + 0.25);

    // =========================================================================
    // ---- J. NEW WALK-THROUGH WEST SHEESH MAHAL & HERITAGE MIRROR GALLERY (u: -18.0..-13.2, v: -12.2..+12.2) ----
    //         Unites Inner Courtyard & Verandahs straight into the West Mughal Charbagh Lake Garden!
    // =========================================================================
    {
      // Inlaid Pietra Dura marble gallery floor + royal crimson-gold runner carpet
      f.box(pietraDuraB, -18.05, -12.3, deckW - 0.02, -13.15, 12.3, deckW + 0.02, cWhite, 2.8);
      pushWalkFrameQuad(f, -18.15, -12.4, -13.10, 12.4, deckW + 0.02);
      f.box(fabricB, -16.5, -11.0, deckW + 0.02, -14.7, 11.0, deckW + 0.044, cCrimson, 2.0);

      // East Wall of Gallery (u = -13.45..-13.15): OPEN portals at South Verandah (-11.8..-8.8), Courtyard S (-5.2..-3.6), Courtyard N (+3.6..+5.8), North Verandah (+8.8..+11.8)!
      for (const [v0, v1] of [[-12.2, -11.6], [-3.6, 3.6], [11.6, 12.2]]) {
        f.box(marbleB, -13.48, v0, deckW, -13.15, v1, deckW + 3.65, cMarble, 2.2, 0.90);
        pushObsFrameBox(f, -13.52, v0, -13.12, v1, deckW, deckW + 3.65);
      }
      // Glittering Sheesh Mahal floor-to-ceiling mirror mosaic panel backing the Bangladar west wall (v: -3.4..+3.4)
      f.box(sheeshB, -13.56, -3.2, deckW + 0.45, -13.46, 3.2, deckW + 3.35, cWhite, 2.2);
      f.box(goldB, -13.68, -3.3, deckW + 0.40, -13.48, 3.3, deckW + 0.54, cGold);

      // West Garden-Facing Arcade Wall (u = -18.0..-17.65): 3 WIDE OPEN scalloped Charbagh portals!
      //   South Garden Portal [-11.0..-7.6], Grand Axial Fountain Portal [-2.2..+2.2], North Garden Portal [+7.6..+11.0]!
      const wgPiers = [[-12.2, -11.0], [-7.6, -2.2], [2.2, 7.6], [11.0, 12.2]];
      const wgOpens = [[-11.0, -7.6], [-2.2, 2.2], [7.6, 11.0]];
      for (const [v0, v1] of wgPiers) {
        f.box(marbleB, -18.0, v0, deckW, -17.65, v1, deckW + 3.65, cMarble, 2.2, 0.90);
        pushObsFrameBox(f, -18.05, v0, -17.60, v1, deckW, deckW + 3.65);
        if (v1 - v0 > 4.0) {
          // Recessed glittering Sheesh Mahal mirror-gold alcove on inner gallery wall + brass diya shelf!
          f.box(sheeshB, -17.66, v0 + 0.65, deckW + 0.55, -17.56, v1 - 0.65, deckW + 3.32, cWhite, 2.2);
          f.box(goldB, -17.64, v0 + 0.55, deckW + 0.48, -17.44, v1 - 0.55, deckW + 0.60, cGold);
        }
      }
      const wgf = new Frame2D(...f.pt(-17.82, 0, deckW), yaw + Math.PI * 0.5);
      for (const [o0, o1] of wgOpens) {
        addCuspedArch(marbleB, wgf, o0, o1, -0.20, 0.20, 2.45, 3.30, 3.68, cMarbleWarm, 5);
      }

      // Open South & North Gallery end archways onto Outer Verandahs + Coffered Rosewood Ceiling + 4 Hanging Brass Jhumars!
      addCuspedArch(marbleB, f, -17.65, -13.45, -12.25, -11.95, deckW + 2.45, deckW + 3.30, deckW + 3.68, cMarbleWarm, 5);
      addCuspedArch(marbleB, f, -17.65, -13.45, 11.95, 12.25, deckW + 2.45, deckW + 3.30, deckW + 3.68, cMarbleWarm, 5);
      f.box(woodB, -17.8, -12.1, deckW + 4.35, -13.25, 12.1, deckW + 4.65, cRosewood, 2.4);
      for (const jv of [-9.2, -3.6, 3.6, 9.2]) {
        const jp = f.pt(-15.55, jv, deckW);
        addCyl(goldB, jp[0], jp[1], jp[2] + 3.15, jp[2] + 4.35, 0.02, 0.02, 6, cGold);
        addCyl(goldB, jp[0], jp[1], jp[2] + 3.08, jp[2] + 3.16, 0.54, 0.54, 10, cGold);
        for (let k = 0; k < 6; k++) {
          const ka = (k / 6) * Math.PI * 2;
          addSphere(lampGlowB, jp[0] + Math.cos(ka) * 0.48, jp[1] + Math.sin(ka) * 0.48, jp[2] + 3.20, 0.042, 0.042, 0.062, 6, 4, cFlame);
        }
      }

      // 2 Sittable Sheesh Mahal Heritage Gallery Divans facing the glittering West Mirror Alcoves & Charbagh Garden!
      for (const [sid, slbl, dv] of [
        ['seat-raj-sheesh-south', 'Sheesh Mahal Mirror Gallery Divan South', -4.9],
        ['seat-raj-sheesh-north', 'Sheesh Mahal Mirror Gallery Divan North', 4.9],
      ]) {
        f.box(woodB, -17.30, dv - 0.92, deckW + 0.02, -16.50, dv + 0.92, deckW + 0.30, cRosewood);
        f.box(fabricB, -17.26, dv - 0.88, deckW + 0.30, -16.54, dv + 0.88, deckW + 0.46, cCrimson);
        f.box(fabricB, -17.24, dv - 0.82, deckW + 0.46, -16.96, dv + 0.82, deckW + 0.68, cSaffron);
        pushObsFrameBox(f, -17.30, dv - 0.90, -16.50, dv + 0.90, deckW, deckW + 0.72);
        addPalaceSeat(sid, slbl, -16.85, dv, deckW + 0.02, -Math.PI * 0.5, 'sofa', 0.46, { standU: -15.55, standV: dv, indoorView: true });
      }

      // Upper 2nd Storey Facade of West Sheesh Mahal Gallery + Expanded Walkable West Rooftop Sunset Promenade (w = roofW)!
      f.box(marbleB, -18.0, -12.2, deckW + 3.65, -17.65, 12.2, roofW, cMarble, 2.4, 0.92);
      f.box(marbleB, -13.48, -12.2, deckW + 3.65, -13.15, 12.2, roofW, cMarble, 2.4, 0.92);
      f.box(marbleB, -18.0, -12.2, deckW + 3.65, -13.15, -11.90, roofW, cMarble, 2.4, 0.92);
      f.box(marbleB, -18.0, 11.90, deckW + 3.65, -13.15, 12.2, roofW, cMarble, 2.4, 0.92);
      for (let wv = -9.6; wv <= 9.6; wv += 3.2) {
        const wf2 = new Frame2D(...f.pt(-18.03, wv, 0), yaw + Math.PI * 0.5);
        addWindowPanel(wf2, -0.66, 0.66, 0, deckW + 3.92, deckW + 5.72, true, cWinAmber);
      }
      // Walkable Pietra Dura West Rooftop Sunset Observatory Floor connecting seamlessly with South Rooftop Baradari at u=-13.35!
      f.box(marbleB, -18.4, -12.5, roofW - 0.28, -13.0, 12.5, roofW - 0.02, cMarbleWarm, 2.6);
      f.box(pietraDuraB, -17.85, -12.05, roofW - 0.04, -13.15, 12.05, roofW, cWhite, 2.8);
      pushWalkFrameQuad(f, -17.90, -12.10, -13.10, 12.10, roofW);
      // Carved rooftop jali parapets + safety colliders on West, North, South & East-inner edges (keeping u=-13.35, v=-8.4..-5.0 OPEN!)
      f.box(jaliB, -17.92, -12.05, roofW + 0.04, -17.76, 12.05, roofW + 0.86, cWhite, 1.2);
      f.box(marbleB, -17.98, -12.10, roofW + 0.86, -17.70, 12.10, roofW + 0.98, cMarble);
      pushObsFrameBox(f, -18.02, -12.15, -17.68, 12.15, roofW, roofW + 1.35);
      for (const [rv0, rv1] of [[-12.05, -8.45], [-5.0, 12.05]]) {
        f.box(jaliB, -13.42, rv0, roofW + 0.04, -13.26, rv1, roofW + 0.86, cWhite, 1.2);
        f.box(marbleB, -13.48, rv0, roofW + 0.86, -13.20, rv1, roofW + 0.98, cMarble);
        pushObsFrameBox(f, -13.50, rv0, -13.18, rv1, roofW, roofW + 1.35);
      }
      for (const rvEnd of [-12.0, 12.0]) {
        f.box(jaliB, -17.90, rvEnd - 0.08, roofW + 0.04, -13.25, rvEnd + 0.08, roofW + 0.86, cWhite, 1.2);
        f.box(marbleB, -17.95, rvEnd - 0.12, roofW + 0.86, -13.20, rvEnd + 0.12, roofW + 0.98, cMarble);
        pushObsFrameBox(f, -17.98, rvEnd - 0.16, -13.18, rvEnd + 0.16, roofW, roofW + 1.35);
      }
      // Rooftop Sunset Observatory Divan facing West across the Charbagh Rose & Lotus Garden & Lago Sereno!
      f.box(marbleB, -16.85, -0.95, roofW, -16.15, 0.95, roofW + 0.36, cMarbleWarm);
      f.box(fabricB, -16.80, -0.90, roofW + 0.36, -16.20, 0.90, roofW + 0.48, cCrimson);
      pushObsFrameBox(f, -16.85, -0.95, -16.15, 0.95, roofW, roofW + 0.65);
      addPalaceSeat('seat-raj-rooftop-west', 'West Rooftop Sunset Observatory Divan', -16.50, 0.0, roofW, Math.PI * 0.5, 'sofa', 0.48, { standU: -15.20, standV: 0.0, indoorView: true });
    }

    // =========================================================================
    // ---- K. GRAND WEST MUGHAL CHARBAGH ROSE & LOTUS LAKE GARDEN (u: -35.8..-18.0, v: -15.8..+15.8) ----
    //         4 Manicured Emerald Lawn Parterres, Crossed Pietra Dura Walks, Animated Optical Water Rills,
    //         Central Octagonal Marble Lotus Fountain, Rose/Jasmine Borders, Cypress Spires, Pergolas & Corner Chhatris!
    // =========================================================================
    {
      // Full island-garden Pietra Dura base paving + 100% walkable floor coverage across entire Charbagh island!
      f.box(pietraDuraB, ibU0 + 0.25, ibV0 + 0.25, deckW - 0.02, -17.95, ibV1 - 0.25, deckW + 0.015, cWhite, 3.2);
      pushWalkFrameQuad(f, ibU0 + 0.35, ibV0 + 0.35, -17.90, ibV1 - 0.35, deckW + 0.015);

      const cCharbaghGrass = calibratedRgb('#4d7236', 1.0, 0.075, 0.155);
      const cRillAqua = calibratedRgb('#26b4b2', 1.0, 0.12, 0.34);
      const rosePal = [
        calibratedRgb('#cc5478', 1.0, 0.14, 0.42),
        calibratedRgb('#e28aa4', 1.0, 0.28, 0.58),
        calibratedRgb('#e6dcc8', 1.0, 0.46, 0.72),
        calibratedRgb('#d49a42', 1.0, 0.24, 0.50),
      ];

      // 4 Symmetrical Emerald Mughal Charbagh Lawn Parterres with beveled Makrana marble curbing & floral borders!
      const parterres = [
        [-32.8, -28.4, 2.2, 12.6],
        [-24.6, -19.8, 2.2, 12.6],
        [-32.8, -28.4, -12.6, -2.2],
        [-24.6, -19.8, -12.6, -2.2],
      ];
      for (const [pu0, pu1, pv0, pv1] of parterres) {
        // Beveled marble garden parterre curb + plush emerald grass turf slab (0.09 m low decorative step, freely walkable!)
        f.box(marbleB, pu0 - 0.22, pv0 - 0.22, deckW, pu1 + 0.22, pv1 + 0.22, deckW + 0.11, cMarbleWarm, 1.8);
        f.box(gardenGrassB, pu0, pv0, deckW + 0.02, pu1, pv1, deckW + 0.125, cCharbaghGrass, 2.6);
        // Potted royal cypress spire & rose shrubs framing parterre corners (strictly grounded on deckW!)
        const cU = (pu0 + pu1) * 0.5, cV = (pv0 + pv1) * 0.5;
        const cp = f.pt(cU, cV, deckW + 0.12);
        heritagePlants.push({ species: 'italian_cypress', x: cp[0], y: cp[1], z: cp[2], scale: 0.62 });
        const mp = f.pt(pu0 < -27 ? pu0 + 1.15 : pu1 - 1.15, pv0 > 0 ? pv1 - 1.35 : pv0 + 1.35, deckW + 0.12);
        heritagePlants.push({ species: 'variegated_bush', x: mp[0], y: mp[1], z: mp[2], scale: 0.55 });
        // Delicate rose, jasmine & marigold floral border tufts inside each parterre edge (zero oversized spheres!)
        for (let fi = 0; fi < 10; fi++) {
          const ft = (fi + 0.5) / 10;
          const bU = pu0 + 0.55 + ft * (pu1 - pu0 - 1.10);
          const bV = pv0 > 0 ? pv0 + 0.55 : pv1 - 0.55;
          const fp = f.pt(bU, bV, deckW + 0.12);
          addCrossedCard(chaletFlowerB, fp[0], fp[1], fp[2], 0.52, 0.42, (fi * 0.9) % Math.PI, rosePal[fi % rosePal.length], 0.18);
        }
      }

      // Crossed Mughal Axial Water Rills (animated optical channelWaterB!) feeding the Central Octagonal Lotus Fountain at [-26.5, 0.0]!
      const fcU = -26.5, fcV = 0.0;
      const rillRuns = [
        [fcU - 0.34, -12.4, fcU + 0.34, -2.55],
        [fcU - 0.34, 2.55, fcU + 0.34, 12.4],
        [-33.0, -0.34, fcU - 2.55, 0.34],
        [fcU + 2.55, -0.34, -18.8, 0.34],
      ];
      for (const [ru0, rv0, ru1, rv1] of rillRuns) {
        f.box(marbleB, ru0 - 0.14, rv0 - 0.14, deckW, ru1 + 0.14, rv1 + 0.14, deckW + 0.09, cMarble, 1.4);
        const wA = f.pt(ru0, rv0, deckW + 0.095), wB = f.pt(ru1, rv0, deckW + 0.095);
        const wC = f.pt(ru1, rv1, deckW + 0.095), wD = f.pt(ru0, rv1, deckW + 0.095);
        pushQuad(channelWaterB, wA, wB, wC, wD, [0, 0, 1], [0, 0], [1, 0], [1, 4], [0, 4], cRillAqua);
      }

      // Central Sculpted HOLLOW Octagonal Makrana Marble Lotus Fountain ([-26.5, 0.0]) revealing shimmering turquoise water!
      const fpC = f.pt(fcU, fcV, deckW);
      const fSegs = 8;
      // Low submerged basin floor slab + HOLLOW 8-sided carved marble curb ring (rIn = 2.26, rOut = 2.68 -> open turquoise water basin!)
      addCyl(marbleB, fpC[0], fpC[1], fpC[2], fpC[2] + 0.14, 2.32, 2.32, fSegs, calibratedRgb('#6db8b4', 1.0, 0.18, 0.48));
      for (let i = 0; i < fSegs; i++) {
        const a0 = (i / fSegs) * Math.PI * 2 + Math.PI / fSegs;
        const a1 = ((i + 1) / fSegs) * Math.PI * 2 + Math.PI / fSegs;
        const am = (a0 + a1) * 0.5;
        const rMid = 2.48;
        const segLen = 2 * 2.68 * Math.sin(Math.PI / fSegs) + 0.08;
        const wx = fcU + Math.cos(am) * rMid;
        const wy = fcV + Math.sin(am) * rMid;
        const pW = f.pt(wx, wy, deckW);
        addRotBox(marbleB, pW[0], pW[1], pW[2] + 0.27, segLen, 0.40, 0.54, yaw + am + Math.PI * 0.5, cMarbleWarm, 1.4, 0.88);
        addRotBox(marbleB, pW[0], pW[1], pW[2] + 0.58, segLen + 0.04, 0.52, 0.09, yaw + am + Math.PI * 0.5, cMarble, 1.4);
      }
      pushObsFrameBox(f, fcU - 2.65, fcV - 2.65, fcU + 2.65, fcV + 2.65, deckW, deckW + 1.85);
      // Shimmering animated optical turquoise fountain basin water (deckW + 0.46 m, cleanly visible inside hollow ring!)
      for (let i = 0; i < fSegs; i++) {
        const a0 = (i / fSegs) * Math.PI * 2 + Math.PI / fSegs;
        const a1 = ((i + 1) / fSegs) * Math.PI * 2 + Math.PI / fSegs;
        const p1 = f.pt(fcU + Math.cos(a0) * 2.34, fcV + Math.sin(a0) * 2.34, deckW + 0.46);
        const p2 = f.pt(fcU + Math.cos(a1) * 2.34, fcV + Math.sin(a1) * 2.34, deckW + 0.46);
        pushTri(channelWaterB, [fpC[0], fpC[1], fpC[2] + 0.46], p1, p2, [0, 0, 1], [0.5, 0.5], [0, 1], [1, 1], cRillAqua);
      }
      addCyl(marbleB, fpC[0], fpC[1], fpC[2] + 0.14, fpC[2] + 1.48, 0.46, 0.30, 12, cMarble);
      addCyl(marbleB, fpC[0], fpC[1], fpC[2] + 1.42, fpC[2] + 1.66, 0.44, 1.24, 16, cMarbleWarm);
      addChannelWaterDisc(fpC[0], fpC[1], fpC[2] + 1.665, 1.06, 14);
      addCyl(marbleB, fpC[0], fpC[1], fpC[2] + 1.64, fpC[2] + 2.32, 0.24, 0.14, 12, cMarble);
      addCyl(marbleB, fpC[0], fpC[1], fpC[2] + 2.26, fpC[2] + 2.44, 0.24, 0.64, 14, cMarbleWarm);
      addChannelWaterDisc(fpC[0], fpC[1], fpC[2] + 2.445, 0.52, 12);
      addSphere(goldB, fpC[0], fpC[1], fpC[2] + 2.62, 0.18, 0.18, 0.24, 10, 6, cGold);

      // Multi-Tier Ballistic Waterworks on Raj Niwas West Mughal Charbagh Octagonal Lotus Fountain!
      // Central crown plume + 6 upper-tier graceful arcs + 8 lower scalloped basin arcs + 4 rill inflow jets!
      addVerticalPlume(fpC[0], fpC[1], fpC[2] + 2.74, 0.88, 0.036, 0.13);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + yaw;
        addArchingJet(
          [fpC[0] + Math.cos(a) * 0.14, fpC[1] + Math.sin(a) * 0.14, fpC[2] + 2.66],
          [fpC[0] + Math.cos(a) * 0.88, fpC[1] + Math.sin(a) * 0.88, fpC[2] + 1.67],
          0.42, 0.022, 0.26, false,
        );
      }
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + yaw + Math.PI / 8;
        addArchingJet(
          [fpC[0] + Math.cos(a) * 1.12, fpC[1] + Math.sin(a) * 1.12, fpC[2] + 1.62],
          [fpC[0] + Math.cos(a) * 1.88, fpC[1] + Math.sin(a) * 1.88, fpC[2] + 0.47],
          0.38, 0.028, 0.42, true,
        );
      }
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + yaw;
        addArchingJet(
          [fpC[0] + Math.cos(a) * 2.28, fpC[1] + Math.sin(a) * 2.28, fpC[2] + 0.56],
          [fpC[0] + Math.cos(a) * 1.56, fpC[1] + Math.sin(a) * 1.56, fpC[2] + 0.47],
          0.22, 0.020, 0.28, false,
        );
      }

      // 4 Sittable Carved Marble Charbagh Garden Benches facing the Central Lotus Fountain + West Sunset Ghat Bench!
      const charbaghSeats = [
        ['seat-raj-charbagh-n', 'Charbagh Rose Garden Bench North', fcU, 4.35, Math.PI, fcU, 3.15],
        ['seat-raj-charbagh-s', 'Charbagh Rose Garden Bench South', fcU, -4.35, 0, fcU, -3.15],
        ['seat-raj-charbagh-w', 'West Sunset Lake Ghat Chhatri Seat', -34.25, 0.0, Math.PI * 0.5, -32.85, 0.0],
      ];
      for (const [sid, slbl, su, sv, syaw, stu, stv] of charbaghSeats) {
        const horiz = Math.abs(Math.sin(syaw)) < 0.5;
        const bx = horiz ? 0.92 : 0.38, by = horiz ? 0.38 : 0.92;
        f.box(marbleB, su - bx, sv - by, deckW + 0.02, su + bx, sv + by, deckW + 0.38, cMarbleWarm);
        f.box(fabricB, su - bx + 0.05, sv - by + 0.05, deckW + 0.38, su + bx - 0.05, sv + by - 0.05, deckW + 0.48, cIvory);
        pushObsFrameBox(f, su - bx, sv - by, su + bx, sv + by, deckW, deckW + 0.62);
        addPalaceSeat(sid, slbl, su, sv, deckW + 0.02, syaw, 'sofa', 0.48, { standU: stu, standV: stv });
      }

      // 2 Shaded Carved Makrana Marble Garden Pergolas flanking North & South Charbagh promenades
      for (const pv of [-14.2, 14.2]) {
        for (const pu of [-30.4, -22.6]) {
          for (const dv of [-1.05, 1.05]) {
            const cp = f.pt(pu, pv + dv, deckW);
            addCyl(marbleB, cp[0], cp[1], cp[2], cp[2] + 2.95, 0.14, 0.12, 8, cMarble);
            pushObsFrameBox(f, pu - 0.16, pv + dv - 0.16, pu + 0.16, pv + dv + 0.16, deckW, deckW + 2.95);
          }
        }
        f.box(woodB, -30.8, pv - 1.25, deckW + 2.95, -22.2, pv - 1.00, deckW + 3.12, cRosewood);
        f.box(woodB, -30.8, pv + 1.00, deckW + 2.95, -22.2, pv + 1.25, deckW + 3.12, cRosewood);
        for (let ru = -30.4; ru <= -22.6; ru += 0.98) {
          f.box(woodB, ru - 0.06, pv - 1.32, deckW + 3.08, ru + 0.06, pv + 1.32, deckW + 3.18, cTimber);
        }
      }
    }

    // 11 Sculpted 16-Seg Domed Chhatris (6 core Taj Lake Palace silhouette + 5 expanded Lakefront Corner & Sunset Chhatris!)
    const chCorners = [
      [-12.2, -7.2, roofW, 1.85, 2.2],
      [12.2, -7.2, roofW, 1.85, 2.2],
      [-12.2, 7.35, deckW + 5.75, 1.72, 2.1],
      [12.4, 7.35, deckW, 1.78, 2.6],
      [-4.1, -6.7, roofW + 3.14, 1.18, 1.55],
      [4.1, -6.7, roofW + 3.14, 1.18, 1.55],
      // Expanded West Charbagh Lakefront Chhatris & East Outer Corner Pavilions!
      [-34.2, -14.2, deckW, 1.95, 2.85], // SW Lakefront Corner Chhatri Pavilion
      [-34.2,  14.2, deckW, 1.95, 2.85], // NW Lakefront Corner Chhatri Pavilion
      [-34.4,   0.0, deckW, 2.05, 3.05], // West Sunset Ghat Viewing Chhatri Pavilion
      [ 14.3, -14.3, deckW, 1.65, 2.55], // SE Verandah Corner Chhatri
      [ 14.3,  14.3, deckW, 1.65, 2.55], // NE Verandah Corner Chhatri
    ];
    for (const [cu, cv, cz, cr, ch] of chCorners) {
      const p = f.pt(cu, cv, cz);
      addChhatri(marbleB, goldB, lampGlowB, p[0], p[1], p[2], cr, ch, cMarble, cMarbleWarm, cGold, true);
    }

    // Courtyard & Verandah potted areca palms framing Bangladar, Verandahs & East Forecourt
    for (const [pu, pv] of [[-7.2, -4.5], [-7.2, 4.6], [11.6, 6.2], [14.2, -9.8], [14.2, 9.8], [-19.2, -14.0], [-19.2, 14.0]]) {
      const p = f.pt(pu, pv, deckW);
      addCyl(marbleB, p[0], p[1], p[2], p[2] + 0.62, 0.38, 0.48, 10, cMarbleWarm);
      heritagePlants.push({ species: 'areca', x: p[0], y: p[1], z: p[2] + 0.48, scale: 0.56 });
    }

    // Warm golden heritage facade, interior & Charbagh garden lights (managed via Lake City's central PointLight pool!)
    for (const [lu, lv, lz, dist] of [
      [0, -14.5, 4.2, 44],
      [2, 14.5, 3.8, 42],
      [16.5, 0, 3.2, 34],
      [-2, 0, 4.2, 28],
      [-3.6, -6.65, deckW + 2.9, 22],  // Inside Darbar Hall!
      [-6.0, 7.2, deckW + 2.5, 18],    // Inside NW Suite & Mandir!
      [-15.6, 0.0, deckW + 3.0, 24],   // Inside West Sheesh Mahal Gallery!
      [-26.5, 0.0, deckW + 4.0, 34],   // West Charbagh Central Lotus Fountain!
    ]) {
      pointLights.push({
        light: { pos: s2t(...f.pt(lu, lv, lz)), color: 0xffc672, distance: dist, decay: 1.45, intensity: 0 },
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
    addBox(rbH, -1.18, -3.42, 0.42, 1.18, 2.82, 0.56, cGold);
    addBox(rbF, -0.92, -2.5, 0.55, -0.45, 1.9, 0.92, cSaffron);
    addBox(rbF, 0.45, -2.5, 0.55, 0.92, 1.9, 0.92, cSaffron);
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
    const bp = f.pt(21.4, 11.4, wz);
    rbGrp.position.copy(s2t(bp[0], bp[1], bp[2]));
    rbGrp.rotation.y = 0.68;
    rbGrp.name = 'vlc-royal-udaipur-boat-moored';
    group.add(rbGrp);
    animatedBoats.push({ mesh: rbGrp, baseY: wz, ph: 0.4, amp: 0.028 });

    // ============================================================================
    // 1B. ISOLA DEI FIORI LOTUS GARDEN WALK + RAJPATH SETU ROYAL ARCHED CAUSEWAY
    //     Connects bridge-north-island ([10, -57.5]) -> Isola Lotus Walk -> Rajpath Setu
    //     ([-2.0, -81.2] -> [-15.8, -92.2] -> [-30.6, -95.4]) -> Raj Niwas East Forecourt!
    // ============================================================================
    // A. Carved Sandstone & Makrana Marble Isola Lotus Garden Walk (curves gracefully 7.6 m west of Belvedere!)
    const walkCtrl = [
      new THREE.Vector3(10.0, -57.2, 0),
      new THREE.Vector3(6.2, -62.2, 0),
      new THREE.Vector3(2.4, -70.5, 0),
      new THREE.Vector3(0.8, -76.5, 0),
      new THREE.Vector3(-2.0, -81.2, 0),
    ];
    const walkCurve = new THREE.CatmullRomCurve3(walkCtrl);
    const walkSegs = 22;
    const walkHW = 1.45; // 2.9 m generous garden promenade
    isolaWalkPts = [];
    for (let i = 0; i <= walkSegs; i++) {
      const tW = i / walkSegs;
      const pt = walkCurve.getPoint(tW);
      const tan = walkCurve.getTangent(tW);
      const tl = Math.hypot(tan.x, tan.y) || 1;
      const tx = tan.x / tl, ty = tan.y / tl;
      const nx = -ty, ny = tx;
      const z = sampler.landHeight(pt.x, pt.y) + 0.055;
      isolaWalkPts.push({ x: pt.x, y: pt.y, z, tx, ty, nx, ny });
    }
    for (let i = 0; i < walkSegs; i++) {
      const a = isolaWalkPts[i], b = isolaWalkPts[i + 1];
      const aL = [a.x + a.nx * walkHW, a.y + a.ny * walkHW, a.z];
      const aR = [a.x - a.nx * walkHW, a.y - a.ny * walkHW, a.z];
      const bL = [b.x + b.nx * walkHW, b.y + b.ny * walkHW, b.z];
      const bR = [b.x - b.nx * walkHW, b.y - b.ny * walkHW, b.z];
      // Inlaid Pietra Dura stone runner & carved Jaisalmer sandstone curb borders
      pushQuad(pietraDuraB, aR, bR, bL, aL, [0, 0, 1], [0, i * 0.55], [0, (i + 1) * 0.55], [1, (i + 1) * 0.55], [1, i * 0.55], cWhite);
      pushWalkQuadUp(aR, bR, bL, aL);
      for (const side of [-1, 1]) {
        const c0 = [a.x + a.nx * side * (walkHW + 0.14), a.y + a.ny * side * (walkHW + 0.14), a.z + 0.03];
        const c1 = [b.x + b.nx * side * (walkHW + 0.14), b.y + b.ny * side * (walkHW + 0.14), b.z + 0.03];
        addBeam(sandB, c0, c1, 0.12, cSandHoney, 6);
      }
    }

    // B. RAJPATH SETU — Curved 3.4 m Makrana-Marble & Jaisalmer-Sandstone Royal Arched Causeway
    //    Curves cleanly SE of taj_lake_palace_udaipur & northern_lights_lake_palace sightlines and 6.5 m clear of Shikara!
    const forecourtJoin = f.pt(hw + 3.25, 0.0, deckW); // [-28.78, -94.96, +0.50]
    const forecourtEnd = f.pt(hw + 1.4, 0.0, deckW);   // [-30.62, -95.07, +0.50]
    const zBridgeStart = Math.max(-0.52, sampler.landHeight(-2.0, -81.2) + 0.055);
    const zBridgeEnd = wz + deckW; // +0.50 m
    // Seamless overlapping Makrana-marble SE Landing Plinth uniting Isola Lotus Walk & Rajpath Setu (zero wedge seam for Walker & Activa!)
    const lndF = new Frame2D(-1.7, -80.8, zBridgeStart, -Math.PI * 0.75);
    lndF.box(marbleB, -2.15, -2.15, -0.65, 2.15, 2.15, -0.02, cMarbleWarm, 2.0);
    lndF.box(pietraDuraB, -1.95, -1.95, -0.02, 1.95, 1.95, 0.01, cWhite, 2.2);
    pushWalkFrameQuad(lndF, -2.10, -2.10, 2.10, 2.10, 0.01);
    const bridgeCtrl = [
      new THREE.Vector3(-2.0, -81.2, 0),
      new THREE.Vector3(-9.2, -88.2, 0),
      new THREE.Vector3(-16.2, -93.0, 0),
      new THREE.Vector3(-23.6, -95.2, 0),
      new THREE.Vector3(forecourtJoin[0], forecourtJoin[1], 0),
    ];
    const bridgeCurve = new THREE.CatmullRomCurve3(bridgeCtrl);
    const bSegs = 28;
    const bHW = 1.70; // 3.4 m wide carriageway
    rajpathSamples = [];
    for (let i = 0; i <= bSegs; i++) {
      const tb = i / bSegs;
      const pt = bridgeCurve.getPoint(tb);
      const tan = bridgeCurve.getTangent(tb);
      const tl = Math.hypot(tan.x, tan.y) || 1;
      const tx = tan.x / tl, ty = tan.y / tl;
      const nx = -ty, ny = tx; // +n points SE/South (outer lake side), -n points NW/North (towards camera!)
      // Sleek royal arch: zStart (-0.46) -> crown +1.54 m at t=0.50 (soffit +1.26 m -> 2.53 m boat clearance!) -> +0.58 m at forecourt!
      const z = zBridgeStart * (1 - tb) + zBridgeEnd * tb + Math.sin(tb * Math.PI) * 1.48;
      rajpathSamples.push({ t: tb, x: pt.x, y: pt.y, z, tx, ty, nx, ny });
    }
    // 3 graceful scalloped under-arches (piers at t = 0.0, 0.33, 0.67, 1.0) capped cleanly above waterline
    const archThickAt = (tb) => {
      const spanIdx = tb < 0.33 ? tb / 0.33 : tb < 0.67 ? (tb - 0.33) / 0.34 : (tb - 0.67) / 0.33;
      const archCurve = Math.sin(spanIdx * Math.PI);
      const cuspRipple = Math.abs(Math.sin(spanIdx * Math.PI * 5)) * 0.05;
      return 0.28 + Math.pow(1 - archCurve, 1.35) * 1.05 + cuspRipple;
    };
    const cSoffit = [cMarbleBase[0] * 0.72, cMarbleBase[1] * 0.72, cMarbleBase[2] * 0.72];

    for (let i = 0; i < bSegs; i++) {
      const a = rajpathSamples[i], b = rajpathSamples[i + 1];
      const thA = archThickAt(a.t), thB = archThickAt(b.t);
      const aL = [a.x + a.nx * bHW, a.y + a.ny * bHW, a.z];
      const aR = [a.x - a.nx * bHW, a.y - a.ny * bHW, a.z];
      const bL = [b.x + b.nx * bHW, b.y + b.ny * bHW, b.z];
      const bR = [b.x - b.nx * bHW, b.y - b.ny * bHW, b.z];
      const aLb = [aL[0], aL[1], Math.max(wz - 0.15, a.z - thA)], aRb = [aR[0], aR[1], Math.max(wz - 0.15, a.z - thA)];
      const bLb = [bL[0], bL[1], Math.max(wz - 0.15, b.z - thB)], bRb = [bR[0], bR[1], Math.max(wz - 0.15, b.z - thB)];

      // Full edge-to-edge royal Makrana marble Pietra Dura lotus-medallion bridge deck (matches causeway & palace verandah!)
      pushQuad(pietraDuraB, aR, bR, bL, aL, [0, 0, 1], [0, i * 0.48], [0, (i + 1) * 0.48], [1.0, (i + 1) * 0.48], [1.0, i * 0.48], cWhite);
      pushWalkQuadUp(aR, bR, bL, aL);

      // Sculpted Makrana marble arch spandrel cheeks & true-normal shaded stone soffit underside
      pushQuad(marbleB, aL, bL, bLb, aLb, [a.nx, a.ny, 0], [i * 0.45, 1], [(i + 1) * 0.45, 1], [(i + 1) * 0.45, 0], [i * 0.45, 0], cMarble, cMarble, cMarbleWarm, cMarbleWarm);
      pushQuad(marbleB, bR, aR, aRb, bRb, [-a.nx, -a.ny, 0], [(i + 1) * 0.45, 1], [i * 0.45, 1], [i * 0.45, 0], [(i + 1) * 0.45, 0], cMarble, cMarble, cMarbleWarm, cMarbleWarm);
      const dsx = bLb[0] - aLb[0], dsy = bLb[1] - aLb[1], dsz = bLb[2] - aLb[2];
      const slen = Math.hypot(dsx, dsy, dsz) || 1;
      const sn = [-(dsz / slen) * a.tx, -(dsz / slen) * a.ty, -Math.hypot(dsx, dsy) / slen];
      pushQuad(marbleB, aLb, bLb, bRb, aRb, sn, [0, 0], [1, 0], [1, 1], [0, 1], cSoffit);

      // Overhanging chamfered Jaisalmer sandstone cornice molding + pierced marble jali balustrades + guardrail colliders!
      for (const side of [-1, 1]) {
        // Leave mid-span Chhatri alcove opening on outer SE side (side === +1, i in 12..15)!
        const isChhatriOpening = side === 1 && i >= 12 && i <= 15;
        const off = side * (bHW - 0.08);
        const sA = [a.x + a.nx * off, a.y + a.ny * off, a.z];
        const sB = [b.x + b.nx * off, b.y + b.ny * off, b.z];
        // Sandstone deck stringcourse cornice lip
        addBeam(sandB, [a.x + a.nx * side * (bHW + 0.06), a.y + a.ny * side * (bHW + 0.06), a.z - 0.05],
          [b.x + b.nx * side * (bHW + 0.06), b.y + b.ny * side * (bHW + 0.06), b.z - 0.05], 0.09, cSandHoney, 6);
        if (!isChhatriOpening) {
          // Carved marble parapet coping rail + jali infill panel
          const rA = [sA[0], sA[1], sA[2] + 0.90];
          const rB = [sB[0], sB[1], sB[2] + 0.90];
          const jA0 = [sA[0], sA[1], sA[2] + 0.08], jB0 = [sB[0], sB[1], sB[2] + 0.08];
          const jA1 = [sA[0], sA[1], sA[2] + 0.84], jB1 = [sB[0], sB[1], sB[2] + 0.84];
          pushQuad(jaliB, jA0, jB0, jB1, jA1, [side * a.nx, side * a.ny, 0], [0, 0], [1, 0], [1, 1], [0, 1], cWhite);
          pushQuad(jaliB, jB0, jA0, jA1, jB1, [-side * a.nx, -side * a.ny, 0], [0, 0], [1, 0], [1, 1], [0, 1], cWhite);
          addBeam(marbleB, rA, rB, 0.095, cMarble, 6);
          // Guardrail obstacle collider
          pushObsQuadBoth(sA, sB, [sB[0], sB[1], sB[2] + 1.15], [sA[0], sA[1], sA[2] + 1.15]);
        }
        // Sculpted marble balustrade newel piers every 4 segments
        if (i % 4 === 0 && !isChhatriOpening) {
          addCyl(marbleB, sA[0], sA[1], sA[2], sA[2] + 1.06, 0.14, 0.12, 8, cMarbleWarm);
          addSphere(marbleB, sA[0], sA[1], sA[2] + 1.12, 0.10, 0.10, 0.11, 8, 5, cMarble);
        }
      }
    }
    // Smooth bridge-to-forecourt threshold stitch & continuous carved balustrade flare connecting seamlessly into East Forecourt!
    const endS = rajpathSamples[bSegs];
    pushWalkQuadUp(
      [endS.x - endS.nx * bHW, endS.y - endS.ny * bHW, endS.z],
      f.pt(hw + 1.2, 2.2, deckW),
      f.pt(hw + 1.2, -2.2, deckW),
      [endS.x + endS.nx * bHW, endS.y + endS.ny * bHW, endS.z],
    );
    // Bridge-to-forecourt angled balustrade wing walls (eliminates visual rail gap where Rajpath Setu joins East Forecourt!)
    for (const [side, fv] of [[1, -2.92], [-1, 2.92]]) {
      const bPt = [endS.x + endS.nx * side * (bHW - 0.08), endS.y + endS.ny * side * (bHW - 0.08), endS.z];
      const fPt = f.pt(hw + 3.25, fv, deckW);
      addBeam(marbleB, [bPt[0], bPt[1], bPt[2] + 0.90], [fPt[0], fPt[1], fPt[2] + 0.87], 0.095, cMarble, 6);
      pushQuad(jaliB, [bPt[0], bPt[1], bPt[2] + 0.08], [fPt[0], fPt[1], fPt[2] + 0.08], [fPt[0], fPt[1], fPt[2] + 0.80], [bPt[0], bPt[1], bPt[2] + 0.84], [side * endS.nx, side * endS.ny, 0], [0, 0], [1, 0], [1, 1], [0, 1], cWhite);
      pushQuad(jaliB, [fPt[0], fPt[1], fPt[2] + 0.08], [bPt[0], bPt[1], bPt[2] + 0.08], [bPt[0], bPt[1], bPt[2] + 0.84], [fPt[0], fPt[1], fPt[2] + 0.80], [-side * endS.nx, -side * endS.ny, 0], [0, 0], [1, 0], [1, 1], [0, 1], cWhite);
      addCyl(marbleB, bPt[0], bPt[1], bPt[2], bPt[2] + 1.06, 0.14, 0.12, 8, cMarbleWarm);
      addSphere(marbleB, bPt[0], bPt[1], bPt[2] + 1.12, 0.10, 0.10, 0.11, 8, 5, cMarble);
      pushObsQuadBoth(bPt, fPt, [fPt[0], fPt[1], fPt[2] + 1.15], [bPt[0], bPt[1], bPt[2] + 1.15]);
    }
    void forecourtEnd;

    // 2 Submerged Dressed Makrana Marble Cutwater Piers supporting the 3 arches (at t = 0.33 & t = 0.67)
    for (const pierIdx of [Math.round(bSegs * 0.33), Math.round(bSegs * 0.67)]) {
      const ps = rajpathSamples[pierIdx];
      for (const side of [-1, 1]) {
        const px = ps.x + ps.nx * side * (bHW - 0.12);
        const py = ps.y + ps.ny * side * (bHW - 0.12);
        addCyl(marbleB, px, py, wz - 2.4, ps.z - 0.25, 0.72, 0.56, 8, cMarbleBase);
        addCyl(sandB, px, py, ps.z - 0.42, ps.z - 0.18, 0.66, 0.68, 8, cSandHoney);
      }
    }
    // Twin Carved Brass Deepstambh Pillars flanking Isola dei Fiori bridgehead ([-2.0, -81.2])!
    const headS = rajpathSamples[0];
    for (const side of [-1, 1]) {
      const hx = headS.x + headS.nx * side * (bHW + 0.52);
      const hy = headS.y + headS.ny * side * (bHW + 0.52);
      addBrassDeepstambh(hx, hy, headS.z - 0.04, 1.0);
    }

    // Mid-Span Domed Marble CHHATRI Viewing Pavilion cantilevered off the South/SE rail at t = 0.50 (keeps 3.4 m carriageway 100% open!)
    const midS = rajpathSamples[Math.round(bSegs * 0.5)];
    const chYaw = Math.atan2(midS.ty, midS.tx);
    const chCx = midS.x + midS.nx * (bHW + 1.45);
    const chCy = midS.y + midS.ny * (bHW + 1.45);
    // Support stone column descending into Lago Sereno + cantilevered octagonal marble platform
    addCyl(marbleB, chCx, chCy, wz - 2.4, midS.z - 0.22, 0.85, 0.65, 8, cMarbleBase);
    addCyl(marbleB, chCx, chCy, midS.z - 0.32, midS.z, 2.05, 2.05, 8, cMarbleWarm);
    const chF = new Frame2D(chCx, chCy, midS.z, chYaw);
    pushWalkFrameQuad(chF, -1.75, -1.75, 1.75, 1.75, 0.0);
    // Stitch carriageway into Chhatri balcony floor
    pushWalkQuadUp(
      [midS.x + midS.nx * (bHW - 0.2) - midS.tx * 1.5, midS.y + midS.ny * (bHW - 0.2) - midS.ty * 1.5, midS.z],
      [midS.x + midS.nx * (bHW - 0.2) + midS.tx * 1.5, midS.y + midS.ny * (bHW - 0.2) + midS.ty * 1.5, midS.z],
      chF.pt(1.5, -0.4, 0), chF.pt(-1.5, -0.4, 0),
    );
    // Outer guardrail around the cantilevered Chhatri viewing alcove + carved Makrana marble lakeside viewing bench!
    pushObsFrameBox(chF, -1.85, 1.55, 1.85, 1.90, 0, 1.30);
    pushObsFrameBox(chF, -1.90, -1.55, -1.55, 1.85, 0, 1.30);
    pushObsFrameBox(chF, 1.55, -1.55, 1.90, 1.85, 0, 1.30);
    chF.box(marbleB, -0.82, 0.34, 0.0, 0.82, 0.92, 0.36, cMarbleWarm);
    chF.box(fabricB, -0.78, 0.38, 0.36, 0.78, 0.88, 0.46, cCrimson);
    chF.box(fabricB, -0.72, 0.38, 0.46, 0.72, 0.52, 0.62, cSaffron);
    const chSeatP = s2t(...chF.pt(0, 0.66, 0.0));
    const chStandP = s2t(...chF.pt(0, -0.58, 0.0));
    heritageSeats.push({
      id: 'seat-rajpath-chhatri',
      label: 'Rajpath Setu Mid-Lake Chhatri Bench',
      position: chSeatP,
      pos: chSeatP,
      standPos: chStandP,
      floor: 0,
      seatH: 0.46,
      seatTop: 0.46,
      yaw: chYaw,
      style: 'sofa',
      roomId: 'raj-niwas',
      outdoor: true,
      indoorView: true,
      palaceSeat: true,
    });
    addChhatri(marbleB, goldB, lampGlowB, chCx, chCy, midS.z, 1.75, 2.55, cMarble, cMarbleWarm, cGold, true);
    pointLights.push({
      light: { pos: s2t(chCx, chCy, midS.z + 2.2), color: 0xffc46c, distance: 26, decay: 1.5, intensity: 0 },
      role: 'bridge',
    });
  }

  // ============================================================================
  // 2. SURYA MAHAL — Open-Ended Enterable Ancient Indian Royal Water Palace &
  //    Jal-Yantra Territory (Private Lake, Baori Ghats, 3-Tier Jharna, Aqueduct,
  //    Fountain Court, Hollow 3-Level Enterable Mahal & East Chevron Pool!)
  // ============================================================================
  if (h.leelaPalace) {
    const lp = h.leelaPalace;
    const z0 = lp.z ?? -0.58;
    // Rotate frame by -pi/2 so local +V faces EAST (+X) toward Lago Brienz · Bhojtal,
    // local -V faces WEST (-X) toward the Internal Jharna & Private Mahal Lake,
    // local -U faces NORTH (+Y) toward Dense Swiss Snow Mountains, local +U faces SOUTH (-Y)!
    const f = new Frame2D(lp.center[0], lp.center[1], z0, (lp.yaw || 0) - Math.PI * 0.5);
    const worldF = new Frame2D(0, 0, 0, 0);
    const pushObsBox = (x0, y0, zA, x1, y1, zB) => pushObsFrameBox(worldF, x0, y0, x1, y1, zA, zB);

    const cJodhpurWarm = calibratedRgb('#b87d52', 1.0, 0.16, 0.30);
    const cJodhpurDeep = calibratedRgb('#8c5634', 1.0, 0.088, 0.19);
    const cJodhpurGold = calibratedRgb('#c99464', 1.0, 0.24, 0.40);
    const cCopper = rgb('#b86b3a');

    // Helper for registering sittable Surya Mahal seats cleanly in world or palace-frame coordinates
    const addSuryaSeat = (id, label, posPlan, standPlan, yawWorld, style = 'sofa', seatH = 0.48, floorIdx = 0) => {
      const bp = s2t(posPlan[0], posPlan[1], posPlan[2]);
      const bStand = s2t(standPlan[0], standPlan[1], standPlan[2]);
      heritageSeats.push({
        id, label, position: bp, pos: bp, standPos: bStand,
        floor: floorIdx, seatH, seatTop: seatH, yaw: yawWorld, style,
        roomId: 'surya-mahal', outdoor: floorIdx === 0 && posPlan[0] < 143.0, palaceSeat: true,
      });
    };

    // =========================================================================
    // 2A. OPEN-ENDED ROYAL MAHAL TERRITORY STARTING RIGHT FROM EAST CANAL
    //     (x = 85..135, y = -16.8..+17.5 — ZERO enclosing front boundary wall!)
    //     Private Mahal Lake (Surya Jal-Sarovar), Ancient Baori Stepped Ghats,
    //     Central Marble Jal-Mandapa Causeway, 3-Tier Internal Jharna Waterfall,
    //     Carved Marble Chadar Chute, Elevated Gravity Aqueduct & Fountain Court!
    // =========================================================================
    const wc = lp.waterCourt || {
      lakeCenter: [104.5, -1.5], lakeWaterZ: -1.06,
      jharnaCenter: [124.0, 6.2], fountainCenter: [127.4, -5.2], aqueductY: 14.5,
    };
    const [lkX, lkY] = wc.lakeCenter;
    const lkWZ = wc.lakeWaterZ ?? -1.06;
    const [jhX, jhY] = wc.jharnaCenter;
    const [fnX, fnY] = wc.fountainCenter;
    const zTerr = z0 + 0.14; // -0.44 m flush walkable Jodhpuri royal stone terrace

    // 1. Open South Royal Arrival Terrace right off Grand Promenade (x: 86..135, y: -16.8..-10.6 — wide-open vista!)
    addBox(sandB, 86.2, -16.8, z0 - 0.55, 135.2, -10.8, zTerr, cJodhpurWarm, 3.0, 0.90);
    addBox(sandB, 87.2, -15.8, zTerr, 134.2, -11.6, zTerr + 0.015, cJodhpurGold, 2.8);
    pushWalkBox(86.2, -16.8, 135.2, -10.8, zTerr + 0.015);
    // Smooth stone threshold apron meeting Grand Promenade red hex-pavers seamlessly
    addBox(sandB, 92.0, -17.4, z0 - 0.25, 118.0, -16.6, z0 + 0.08, cJodhpurGold, 2.2);
    pushWalkBox(92.0, -17.4, 118.0, -16.6, z0 + 0.08);
    // Two Sculpted Ceremonial Jodhpuri Torana Arrival Pillars (wide 11 m open view — zero solid wall blocking!)
    for (const tx of [93.5, 104.5, 115.5]) {
      if (tx === 104.5) continue; // Keep central Jal-Mandapa causeway axis 100% open!
      addBox(sandB, tx - 0.52, -16.4 - 0.52, zTerr, tx + 0.52, -16.4 + 0.52, zTerr + 0.55, cJodhpurDeep, 1.4);
      addBox(sandB, tx - 0.38, -16.4 - 0.38, zTerr + 0.55, tx + 0.38, -16.4 + 0.38, zTerr + 2.85, cJodhpurWarm, 1.4);
      addBox(sandB, tx - 0.52, -16.4 - 0.52, zTerr + 2.85, tx + 0.52, -16.4 + 0.52, zTerr + 3.08, cJodhpurDeep, 1.4);
      addLotusDome(sandB, goldB, tx, -16.4, zTerr + 3.08, 0.48, 0.78, cJodhpurGold, cGold, false);
      addSphere(lampGlowB, tx, -16.4, zTerr + 2.65, 0.12, 0.12, 0.16, 7, 5, cFlame);
      pushObsBox(tx - 0.52, -16.92, zTerr, tx + 0.52, -15.88, zTerr + 3.2);
    }
    addBrassDeepstambh(95.5, -13.2, zTerr, 1.0);
    addBrassDeepstambh(113.5, -13.2, zTerr, 1.0);

    // 2. Ancient Indian Symmetrical Stepped BAORI / KUND Royal Ghats descending into Surya Jal-Sarovar!
    // South Ghat Flights (x = 92.5..102.0 and x = 107.0..116.5 stepping gracefully into the private lake)
    for (const [gx0, gx1] of [[92.5, 101.8], [107.2, 116.5]]) {
      for (let st = 0; st < 5; st++) {
        const y0 = -11.4 + st * 0.46;
        const y1 = y0 + 0.52;
        const zs = zTerr - st * 0.16;
        addBox(sandB, gx0 + st * 0.18, y0, zs - 0.45, gx1 - st * 0.18, y1, zs, st % 2 === 0 ? cJodhpurWarm : cJodhpurDeep, 2.0);
        if (st < 3) pushWalkBox(gx0 + st * 0.18, y0, gx1 - st * 0.18, y1, zs);
      }
      // Subtle geometric Baori flanking triangular step-cheek piers!
      for (const px of [gx0, gx1]) {
        addBox(sandB, px - 0.34, -11.5, lkWZ - 0.4, px + 0.34, -9.2, zTerr + 0.28, cJodhpurDeep, 1.5);
        addSphere(goldB, px, -10.8, zTerr + 0.42, 0.16, 0.16, 0.22, 8, 6, cGold);
      }
    }
    // West Viewing Ghat Pavilion Shelf along West Shore of Private Mahal Lake (x: 86.2..91.2, y: -11.0..+6.5)
    addBox(sandB, 86.2, -11.0, z0 - 0.55, 90.4, 6.2, zTerr, cJodhpurWarm, 2.8, 0.90);
    pushWalkBox(86.2, -11.0, 90.4, 6.2, zTerr);
    for (let st = 0; st < 4; st++) {
      const x0 = 90.2 + st * 0.42;
      const zs = zTerr - st * 0.16;
      addBox(sandB, x0, -7.2 + st * 0.25, zs - 0.45, x0 + 0.48, 3.8 - st * 0.25, zs, st % 2 === 0 ? cJodhpurGold : cJodhpurDeep, 2.0);
    }
    // Sculpted Sandstone Viewing Chhatri crowning the NW Lake Corner ([89.2, +11.4]) — keeps the SW arrival panorama from East Canal 100% wide open!
    addChhatri(sandB, goldB, lampGlowB, 89.2, 11.4, zTerr, 1.85, 2.80, cJodhpurGold, cJodhpurDeep, cGold, true);

    // 3. Walkable Carved White-Marble & Sandstone Central Island JAL-MANDAPA (Water Pavilion) & Arched Lotus Causeways!
    const zMandapa = lkWZ + 0.74; // -0.32 m (0.74 m dry above private lake waterZ = -1.06 m!)
    // South Multi-Arch Carved Stone & Marble Causeway ([104.5, -11.4] -> [104.5, -5.1]) — real open arches over lake water!
    {
      const scF = new Frame2D(lkX, -8.25, 0, Math.PI * 0.5);
      // Submerged masonry piers seated squarely onto Sarovar bed (-2.68 m)
      for (const pu of [-2.85, 0.0, 2.85]) {
        scF.box(sandB, pu - 0.42, -1.36, -2.68, pu + 0.42, 1.36, zMandapa - 0.14, cJodhpurDeep, 1.8, 0.78);
      }
      addCuspedArch(marbleB, scF, -2.45, -0.40, -1.35, 1.35, lkWZ + 0.04, zMandapa - 0.16, zMandapa - 0.04, cMarbleWarm, 3);
      addCuspedArch(marbleB, scF, 0.40, 2.45, -1.35, 1.35, lkWZ + 0.04, zMandapa - 0.16, zMandapa - 0.04, cMarbleWarm, 3);
      addBox(marbleB, lkX - 1.38, -11.4, zMandapa - 0.14, lkX + 1.38, -5.1, zMandapa, cMarble, 2.2);
      addBox(sandB, lkX - 1.15, -11.2, zMandapa, lkX + 1.15, -5.2, zMandapa + 0.015, cJodhpurGold, 2.0);
      pushWalkBox(lkX - 1.38, -11.4, lkX + 1.38, -5.1, zMandapa + 0.015);
    }
    // Flush chamfered transition step from South Arrival Terrace (zTerr = -0.44) up onto Causeway (zMandapa = -0.32)
    addBox(sandB, lkX - 1.38, -12.0, zTerr - 0.1, lkX + 1.38, -11.2, (zTerr + zMandapa) * 0.5, cJodhpurGold, 1.8);
    pushWalkBox(lkX - 1.38, -12.0, lkX + 1.38, -11.2, (zTerr + zMandapa) * 0.5);
    for (const sx of [-1, 1]) {
      const cx = lkX + sx * 1.28;
      addBox(marbleB, cx - 0.12, -11.2, zMandapa, cx + 0.12, -5.4, zMandapa + 0.44, cMarble, 1.6);
      pushObsBox(cx - 0.14, -11.2, zMandapa, cx + 0.14, -5.4, zMandapa + 1.15);
      for (const py of [-10.4, -7.8]) {
        addCyl(marbleB, cx, py, zMandapa + 0.44, zMandapa + 0.70, 0.12, 0.10, 8, cMarble);
        addSphere(lampGlowB, cx, py, zMandapa + 0.80, 0.08, 0.08, 0.11, 6, 4, cFlame);
      }
    }
    // East 3-Arch Carved Marble Causeway connecting Jal-Mandapa ([108.3, -1.5]) straight into Internal Fountain Court ([121.2, -1.5])!
    {
      const ecF = new Frame2D(114.75, lkY, 0, 0);
      for (const pu of [-6.05, -2.05, 2.05, 6.05]) {
        ecF.box(sandB, pu - 0.44, -1.36, -2.68, pu + 0.44, 1.36, zMandapa - 0.14, cJodhpurDeep, 1.8, 0.78);
      }
      for (const [a0, a1] of [[-5.62, -2.48], [-1.62, 1.62], [2.48, 5.62]]) {
        addCuspedArch(marbleB, ecF, a0, a1, -1.35, 1.35, lkWZ + 0.04, zMandapa - 0.16, zMandapa - 0.04, cMarbleWarm, 3);
      }
      addBox(marbleB, lkX + 3.8, lkY - 1.38, zMandapa - 0.14, 121.2, lkY + 1.38, zMandapa, cMarble, 2.2);
      addBox(sandB, lkX + 3.9, lkY - 1.15, zMandapa, 121.0, lkY + 1.15, zMandapa + 0.015, cJodhpurGold, 2.0);
      pushWalkBox(lkX + 3.8, lkY - 1.38, 121.2, lkY + 1.38, zMandapa + 0.015);
      // Chamfered 1-step transition apron meeting Internal Fountain Court (zTerr = -0.44) smoothly!
      addBox(sandB, 120.8, lkY - 1.38, zTerr - 0.08, 121.8, lkY + 1.38, (zTerr + zMandapa) * 0.5, cJodhpurGold, 1.6);
      pushWalkBox(120.8, lkY - 1.38, 121.8, lkY + 1.38, (zTerr + zMandapa) * 0.5);
    }
    for (const sy of [-1, 1]) {
      const cy = lkY + sy * 1.28;
      addBox(marbleB, lkX + 4.0, cy - 0.12, zMandapa, 120.6, cy + 0.12, zMandapa + 0.44, cMarble, 1.6);
      pushObsBox(lkX + 4.0, cy - 0.14, zMandapa, 120.6, cy + 0.14, zMandapa + 1.15);
      for (const px of [111.5, 115.2, 118.8]) {
        addCyl(marbleB, px, cy, zMandapa + 0.44, zMandapa + 0.70, 0.12, 0.10, 8, cMarble);
        addSphere(lampGlowB, px, cy, zMandapa + 0.80, 0.08, 0.08, 0.11, 6, 4, cFlame);
      }
    }
    // Central Octagonal White-Marble JAL-MANDAPA Island Pavilion ([104.5, -1.5], r = 4.35 m) seated solidly to bedZ (-2.68 m)!
    addCyl(sandB, lkX, lkY, -2.68, lkWZ + 0.28, 4.78, 4.55, 8, cJodhpurDeep, 2.4, true, 0.76);
    addCyl(marbleB, lkX, lkY, lkWZ + 0.28, zMandapa, 4.45, 4.35, 8, cMarble, 2.2);
    addCyl(pietraDuraB, lkX, lkY, zMandapa, zMandapa + 0.02, 3.85, 3.85, 8, cWhite, 2.2);
    pushWalkBox(lkX - 4.1, lkY - 4.1, lkX + 4.1, lkY + 4.1, zMandapa + 0.02);
    // 8 Slender Fluted Marble Columns + 8 Scalloped Cusped Rajput Arches + Sloped Chhajja Eaves + Fluted Lotus Dome!
    const jmR = 3.55;
    const jmCols = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const cx = lkX + Math.cos(a) * jmR, cy = lkY + Math.sin(a) * jmR;
      jmCols.push([cx, cy, a]);
      addCyl(marbleB, cx, cy, zMandapa + 0.02, zMandapa + 0.34, 0.26, 0.19, 10, cMarbleWarm);
      addCyl(marbleB, cx, cy, zMandapa + 0.34, zMandapa + 3.12, 0.16, 0.14, 10, cMarble);
      addCyl(goldB, cx, cy, zMandapa + 3.06, zMandapa + 3.18, 0.16, 0.24, 10, cGold);
      addCyl(marbleB, cx, cy, zMandapa + 3.18, zMandapa + 3.34, 0.22, 0.30, 8, cMarbleWarm);
      // Carved stone eave corbel bracket radiating outward under chhajja
      addBeam(marbleB, [cx, cy, zMandapa + 2.86], [cx + Math.cos(a) * 0.82, cy + Math.sin(a) * 0.82, zMandapa + 3.24], 0.068, cMarbleWarm, 6);
      pushObsBox(cx - 0.18, cy - 0.18, zMandapa, cx + 0.18, cy + 0.18, zMandapa + 3.2);
      // Pierced carved marble Jali lakeside dado balustrade on the 6 non-causeway sides (leaves South & East entries 100% open!)
      const midA = a + Math.PI / 8;
      const mx = lkX + Math.cos(midA) * (jmR + 0.36), my = lkY + Math.sin(midA) * (jmR + 0.36);
      const isSouthEntry = Math.abs(Math.cos(midA)) < 0.35 && Math.sin(midA) < -0.7;
      const isEastEntry = Math.cos(midA) > 0.7 && Math.abs(Math.sin(midA)) < 0.35;
      if (!isSouthEntry && !isEastEntry) {
        addRotBox(jaliB, mx, my, zMandapa + 0.36, 0.16, 2.55, 0.64, midA, cWhite);
        addRotBox(marbleB, mx, my, zMandapa + 0.70, 0.24, 2.68, 0.10, midA, cMarble);
        pushObsFrameBox(new Frame2D(mx, my, zMandapa, midA), -0.16, -1.45, 0.16, 1.45, 0, 1.15);
      }
    }
    // 8 authentic scalloped cusped Rajput arches spanning cleanly between every pair of Jal-Mandapa columns!
    for (let k = 0; k < 8; k++) {
      const pA = jmCols[k], pB = jmCols[(k + 1) % 8];
      const mx = (pA[0] + pB[0]) * 0.5, my = (pA[1] + pB[1]) * 0.5;
      const spanEdge = Math.hypot(pB[0] - pA[0], pB[1] - pA[1]);
      const eYaw = Math.atan2(pB[1] - pA[1], pB[0] - pA[0]);
      const eF = new Frame2D(mx, my, zMandapa, eYaw);
      addCuspedArch(marbleB, eF, -spanEdge * 0.5 + 0.12, spanEdge * 0.5 - 0.12, -0.18, 0.18, 2.28, 3.06, 3.34, cMarble, 5);
    }
    // Molded octagonal frieze, sloped overhanging marble chhajja eave skirt & chamfered dome tambour drum!
    addCyl(marbleB, lkX, lkY, zMandapa + 3.24, zMandapa + 3.56, 3.92, 3.92, 8, cMarbleWarm, 2.2);
    addCyl(marbleB, lkX, lkY, zMandapa + 3.08, zMandapa + 3.44, 4.92, 3.96, 8, cMarble, 2.0, false, 0.88);
    addCyl(marbleB, lkX, lkY, zMandapa + 3.56, zMandapa + 3.88, 3.25, 3.05, 16, cMarbleWarm, 2.0);
    addLotusDome(marbleB, goldB, lkX, lkY, zMandapa + 3.86, 2.72, 3.12, cMarble, cGold, true);
    // Hanging brass chandelier inside Jal-Mandapa
    addCyl(goldB, lkX, lkY, zMandapa + 2.65, zMandapa + 3.55, 0.025, 0.025, 6, cGold);
    addCyl(goldB, lkX, lkY, zMandapa + 2.58, zMandapa + 2.68, 0.48, 0.48, 10, cGold);
    addSphere(lampGlowB, lkX, lkY, zMandapa + 2.52, 0.14, 0.14, 0.18, 8, 5, cFlame);
    // Sittable Carved Marble & Saffron-Cushioned Royal Bench inside Jal-Mandapa facing East toward the Jharna & Surya Mahal!
    {
      const jbf = new Frame2D(lkX - 1.55, lkY, zMandapa + 0.02, -Math.PI * 0.5);
      jbf.box(marbleB, -1.15, -0.34, 0, 1.15, 0.34, 0.36, cMarbleWarm);
      jbf.box(fabricB, -1.08, -0.28, 0.36, 1.08, 0.28, 0.48, cSaffron);
      jbf.box(fabricB, -1.00, -0.28, 0.48, 1.00, -0.14, 0.68, cCrimson);
      pushObsFrameBox(jbf, -1.15, -0.36, 1.15, 0.36, 0, 0.72);
      addSuryaSeat('seat-surya-jal-mandapa', 'Surya Jal-Mandapa Lake Pavilion Seat',
        jbf.pt(0, 0.04, 0), jbf.pt(0, 1.08, 0), -Math.PI * 0.5, 'sofa', 0.48, 0);
    }

    // 4. ANCIENT INDIAN HYDRAULIC ENGINEERING SHOWCASE:
    //    3-Tier Cascading Internal Palace JHARNA (Waterfall), Ribbed Marble CHADAR Chute,
    //    Glowing CHINI-KHANA Lamp Niches, Elevated Gravity Aqueduct (JAL-SETU) & Internal Charbagh Fountain Court!
    // Continuous warm Jodhpuri sandstone Internal Fountain & Jharna Viewing Court (x: 120.4..135.2, y: -12.5..+2.0)
    addBox(sandB, 120.4, -12.4, z0 - 0.55, 135.2, 2.4, zTerr, cJodhpurWarm, 2.8, 0.90);
    addBox(sandB, 121.2, -11.4, zTerr, 134.4, 1.6, zTerr + 0.015, cJodhpurGold, 2.6);
    pushWalkBox(120.4, -12.4, 135.2, 2.4, zTerr + 0.015);
    // Smooth walkway linking Fountain Court straight north into Surya Mahal West Courtyard (x: 134.8..136.4, y: 2.0..18.5)
    addBox(sandB, 131.5, 1.8, z0 - 0.50, 135.4, 19.8, zTerr, cJodhpurWarm, 2.8, 0.90);
    pushWalkBox(131.5, 1.8, 135.4, 19.8, zTerr);

    // Internal Marble Charbagh Crossed Evaporative Cooling Water Channels (Nahr) + Tiered Lotus Fountain ([127.4, -5.2])!
    // N-S and E-W carved white-marble curb borders with real animated flowing optical channel water!
    addBox(marbleB, fnX - 0.62, -11.2, zTerr, fnX + 0.62, 1.4, zTerr + 0.10, cMarble, 1.6);
    addBox(marbleB, 121.4, fnY - 0.62, zTerr, 134.2, fnY + 0.62, zTerr + 0.10, cMarble, 1.6);
    addChannelWaterQuad(fnX - 0.42, -11.0, fnX + 0.42, 1.2, zTerr + 0.112, false);
    addChannelWaterQuad(121.6, fnY - 0.42, 134.0, fnY + 0.42, zTerr + 0.112, true);
    // Carved flat Jodhpuri sandstone bridge slabs over the cooling channels so visitors walk dry right over flowing water!
    for (const [bx, by, bw, bd] of [[fnX, -9.2, 1.8, 1.6], [fnX, -1.2, 1.8, 1.6], [123.0, fnY, 1.6, 1.8], [132.2, fnY, 1.6, 1.8]]) {
      addBox(sandB, bx - bw * 0.5, by - bd * 0.5, zTerr + 0.08, bx + bw * 0.5, by + bd * 0.5, zTerr + 0.16, cJodhpurGold, 1.5);
      pushWalkBox(bx - bw * 0.5, by - bd * 0.5, bx + bw * 0.5, by + bd * 0.5, zTerr + 0.16);
    }
    // Central Tiered Octagonal White-Marble Lotus Fountain ([127.4, -5.2]) + 4 Ballistic Gravity Water Jets & Basin Splash Rings!
    addCyl(marbleB, fnX, fnY, zTerr, zTerr + 0.46, 2.45, 2.55, 8, cMarble, 1.8);
    addChannelWaterDisc(fnX, fnY, zTerr + 0.465, 2.15, 16);
    addCyl(marbleB, fnX, fnY, zTerr + 0.46, zTerr + 1.18, 0.44, 0.30, 12, cMarbleWarm, 1.4);
    addCyl(marbleB, fnX, fnY, zTerr + 1.12, zTerr + 1.36, 0.38, 1.12, 12, cMarble, 1.4);
    addChannelWaterDisc(fnX, fnY, zTerr + 1.365, 0.96, 12);
    addCyl(marbleB, fnX, fnY, zTerr + 1.34, zTerr + 1.98, 0.24, 0.16, 10, cMarbleWarm, 1.2);
    addCyl(marbleB, fnX, fnY, zTerr + 1.92, zTerr + 2.10, 0.20, 0.62, 10, cMarble, 1.2);
    addSphere(goldB, fnX, fnY, zTerr + 2.26, 0.16, 0.16, 0.24, 8, 6, cGold);
    pushObsBox(fnX - 2.45, fnY - 2.45, zTerr, fnX + 2.45, fnY + 2.45, zTerr + 1.8);
    // Multi-tier ballistic waterworks on Surya Mahal Internal Charbagh Lotus Fountain!
    addVerticalPlume(fnX, fnY, zTerr + 2.38, 0.86, 0.036, 0.13);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      addArchingJet(
        [fnX + Math.cos(a) * 0.16, fnY + Math.sin(a) * 0.16, zTerr + 2.28],
        [fnX + Math.cos(a) * 0.80, fnY + Math.sin(a) * 0.80, zTerr + 1.37],
        0.40, 0.024, 0.26, false,
      );
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      addArchingJet(
        [fnX + Math.cos(a) * 0.96, fnY + Math.sin(a) * 0.96, zTerr + 1.34],
        [fnX + Math.cos(a) * 1.76, fnY + Math.sin(a) * 1.76, zTerr + 0.47],
        0.52, 0.032, 0.44, true,
      );
    }
    addBrassDeepstambh(fnX - 3.6, fnY - 3.6, zTerr, 1.0);
    addBrassDeepstambh(fnX + 3.6, fnY - 3.6, zTerr, 1.0);
    addBrassDeepstambh(fnX + 3.6, fnY + 3.6, zTerr, 1.0);
    // Sittable Carved Sandstone Royal Bench inside Fountain Court facing North-West toward the roaring Internal Jharna!
    {
      const fbf = new Frame2D(fnX + 4.4, fnY - 1.2, zTerr, Math.PI * 0.72);
      fbf.box(sandB, -1.10, -0.32, 0, 1.10, 0.32, 0.38, cJodhpurDeep);
      fbf.box(fabricB, -1.02, -0.26, 0.38, 1.02, 0.26, 0.48, cSaffron);
      pushObsFrameBox(fbf, -1.10, -0.34, 1.10, 0.34, 0, 0.65);
      addSuryaSeat('seat-surya-jharna-court', 'Surya Mahal Internal Jharna & Fountain Bench',
        fbf.pt(0, 0.04, 0), fbf.pt(0, 1.05, 0), Math.PI * 0.72, 'sofa', 0.48, 0);
    }

    // 5. 3-Tier Carved Sandstone & Marble Internal Palace JHARNA (Waterfall Grotto at x = 121..130, y = 1.4..11.2)!
    // Tier 3 (Upper Gravity-Fed Jal-Kund Reservoir Tank: x = 126.4..129.6, y = 2.0..10.4, top z = +3.30 m)
    addBox(sandB, 126.2, 1.8, z0 - 0.6, 129.8, 10.6, 3.28, cJodhpurWarm, 2.4, 0.88);
    addBox(sandB, 126.0, 1.6, 3.28, 130.0, 10.8, 3.52, cJodhpurDeep, 2.0);
    addChannelWaterQuad(126.4, 2.3, 129.3, 10.1, 3.35, true); // animated optical upper reservoir water!
    // Crowning Twin Carved Sandstone Jharna Pavilion Chhatris flanking the Upper Waterfall Reservoir!
    addChhatri(sandB, goldB, lampGlowB, 128.0, 2.4, 3.52, 1.45, 2.25, cJodhpurGold, cJodhpurDeep, cGold, true);
    addChhatri(sandB, goldB, lampGlowB, 128.0, 10.0, 3.52, 1.45, 2.25, cJodhpurGold, cJodhpurDeep, cGold, true);
    // Carved Ribbed White-Marble CHADAR (Ancient Indian Sloped Chevron Ripple Water Chute: x = 126.4 -> 124.2, z = 3.22 -> 1.12 m)!
    const chadarSteps = 9;
    for (let cs = 0; cs < chadarSteps; cs++) {
      const f0 = cs / chadarSteps;
      const cx = 126.3 - f0 * 2.15;
      const cz = 3.16 - f0 * 2.05;
      addBox(marbleB, cx - 0.28, jhY - 2.35, cz - 0.14, cx + 0.16, jhY + 2.35, cz + 0.04, cs % 2 === 0 ? cMarble : cMarbleWarm, 1.2);
    }
    // Flanking carved sandstone cheek walls framing the Marble Chadar
    addBox(sandB, 124.0, jhY - 2.85, 1.05, 126.5, jhY - 2.35, 3.45, cJodhpurDeep, 1.8);
    addBox(sandB, 124.0, jhY + 2.35, 1.05, 126.5, jhY + 2.85, 3.45, cJodhpurDeep, 1.8);

    // Tier 2 (Middle Lotus Fountain Plunge Basin: x = 121.2..126.2, y = 1.4..11.0, water at z = 1.10 m)
    addBox(sandB, 121.2, 1.4, lkWZ - 0.6, 126.2, 11.0, 1.06, cJodhpurWarm, 2.4, 0.88);
    addChannelWaterQuad(121.5, 2.0, 125.6, 10.4, 1.135, true); // animated optical middle plunge basin water!
    // Carved white-marble lip weir + flanking side niche cascade piers
    addBox(marbleB, 121.0, 1.4, 1.06, 121.5, 2.6, 1.48, cMarbleWarm, 1.4);
    addBox(marbleB, 121.0, 9.8, 1.06, 121.5, 11.0, 1.48, cMarbleWarm, 1.4);
    // 7 Glowing Ancient Indian CHINI-KHANA Recessed Arched Lamp Niches tucked directly behind the Lower Jharna Curtain!
    for (let ni = 0; ni < 7; ni++) {
      const ny = jhY - 3.3 + ni * 1.10;
      addBox(sandB, 121.02, ny - 0.34, -0.35, 121.26, ny + 0.34, 0.45, cJodhpurDeep, 1.2);
      addSphere(lampGlowB, 121.08, ny, 0.05, 0.09, 0.09, 0.13, 6, 4, cFlame);
    }
    // 4 Gilded Bronze Makara/Lotus Water Spouts arcing ballistic gravity streams into Middle Basin & Private Mahal Lake!
    for (const [sy, sz] of [[jhY - 3.9, 1.26], [jhY + 3.9, 1.26], [jhY - 1.6, 3.18], [jhY + 1.6, 3.18]]) {
      const sx = sz > 2.0 ? 126.1 : 121.2;
      addCyl(goldB, sx, sy, sz - 0.12, sz + 0.12, 0.16, 0.12, 8, cGold);
      addArchingJet([sx - 0.18, sy, sz], [sx - 2.35, sy, sz > 2.0 ? 1.14 : lkWZ + 0.03], 0.44, 0.038, 0.56, true);
    }
    // Aerated waterfall plunge sparkling splash droplets at Chadar foot & Lower Jharna plunge into Private Mahal Lake!
    for (const my of [jhY - 1.6, jhY, jhY + 1.6]) {
      addSprayEmitter(123.9, my, 1.15, 0.55, 0.92, 16, 0);
      addSplashRipple(123.8, my, 1.14, 0.68);
    }
    for (const my of [jhY - 2.4, jhY - 0.8, jhY + 0.8, jhY + 2.4]) {
      addSprayEmitter(119.4, my, lkWZ + 0.05, 0.72, 1.10, 20, 0);
    }
    pushObsBox(121.0, 1.3, lkWZ, 130.0, 11.1, 3.6);

    // 6. ELEVATED GRAVITY-FED PALACE AQUEDUCT ARCADE (JAL-SETU: x = 128.0..143.5, y = 14.5,
    //    arching gracefully 4.0 m HIGH over the Kyoto Japanese Maple Autumn Road at x = 133.2 so Activa & pedestrians pass right underneath!)
    const aqY = wc.aqueductY ?? 14.5;
    // Aqueduct stone piers flanking the Autumn Road + load-bearing South-turn pier & Surya Mahal Hydraulic Intake Bastion!
    for (const ax of [128.4, 137.4, 142.8]) {
      addBox(sandB, ax - 0.85, aqY - 0.95, z0 - 0.4, ax + 0.85, aqY + 0.95, 3.65, cJodhpurWarm, 2.0, 0.88);
      addBox(sandB, ax - 0.96, aqY - 1.06, 3.55, ax + 0.96, aqY + 1.06, 3.82, cJodhpurDeep, 1.6);
      pushObsBox(ax - 0.88, aqY - 0.98, z0, ax + 0.88, aqY + 0.98, 3.8);
    }
    // Load-bearing stone water-intake bastion anchoring the aqueduct solidly into Surya Mahal's West facade (x=143.5)!
    addBox(sandB, 142.4, aqY - 1.25, z0 - 0.4, 144.2, aqY + 1.25, 4.95, cJodhpurDeep, 2.0, 0.88);
    addBox(sandB, 142.2, aqY - 1.38, 4.88, 144.4, aqY + 1.38, 5.12, cJodhpurGold, 1.6);
    // Grand Elevated Cusped Royal Aqueduct Arches + Continuous Overhead Gravity Water Channel Trough (z = 3.80..4.54 m)!
    const aqF = new Frame2D(0, aqY, 0, 0);
    addCuspedArch(sandB, aqF, 129.2, 136.6, -0.82, 0.82, 2.95, 3.92, 4.18, cJodhpurGold, 5);
    addCuspedArch(sandB, aqF, 138.2, 142.0, -0.82, 0.82, 2.95, 3.88, 4.18, cJodhpurGold, 5);
    addBox(sandB, 127.6, aqY - 0.96, 4.12, 143.8, aqY + 0.96, 4.54, cJodhpurWarm, 2.2);
    addChannelWaterQuad(128.0, aqY - 0.54, 143.6, aqY + 0.54, 4.56, true); // animated optical flowing aqueduct water!
    // Structurally supported South feeder branch turning from Aqueduct (128.4, 14.5) into Upper Jharna Reservoir (128.4, 10.4) — ZERO hovering cantilever!
    const aqTurnF = new Frame2D(128.4, 12.15, 0, Math.PI * 0.5);
    addCuspedArch(sandB, aqTurnF, -1.65, 1.65, -0.82, 0.82, 2.65, 3.72, 4.05, cJodhpurGold, 3);
    addBox(sandB, 127.4, 10.2, 3.96, 129.4, 14.6, 4.44, cJodhpurWarm, 2.0);
    addChannelWaterQuad(127.85, 10.1, 128.95, 14.4, 4.46, false);
    addArchingJet([128.4, 10.1, 4.44], [128.0, 8.5, 3.36], 0.28, 0.068, 0.62);

    // =========================================================================
    // 2B. EXPANDED WARM JODHPURI-STONE COURTYARDS (seamlessly open on SW side!)
    // =========================================================================
    // Main East pool court slab (trimmed cleanly at y=11.0 for Raja Bhoj Ghat steps)
    const cSlab = new Frame2D(lp.center[0] + 14.5, lp.center[1] + 2.0, z0, 0);
    cSlab.box(sandB, -23.5, -17.0, -0.85, 22.0, 17.5, 0.16, cJodhpurWarm, 3.2, 0.90);
    pushWalkBox(lp.center[0] - 9, lp.center[1] - 15, lp.center[0] + 36.5, lp.center[1] + 19.5, z0 + 0.16);
    // Grand West & South-West Warm Jodhpuri Sandstone Courtyard Extension (x: 134.8..166.0, y: 4.5..45.5)
    addBox(sandB, 134.8, 4.5, z0 - 0.85, 146.0, 45.5, z0 + 0.16, cJodhpurWarm, 3.0, 0.90);
    addBox(sandB, 145.6, 4.5, z0 - 0.85, 166.5, 11.4, z0 + 0.16, cJodhpurWarm, 3.0, 0.90);
    pushWalkBox(134.8, 4.5, 146.2, 45.5, z0 + 0.16);
    pushWalkBox(145.6, 4.5, 166.5, 11.4, z0 + 0.16);
    // Geometric dark-brown Jodhpuri stone inlaid courtyard runners & smooth entry aprons
    addBox(sandB, 135.4, 5.2, z0 + 0.16, 143.6, 44.8, z0 + 0.175, cJodhpurDeep, 2.4);
    addBox(sandB, 136.4, 6.2, z0 + 0.165, 142.8, 43.8, z0 + 0.185, cJodhpurWarm, 2.8);
    addBox(sandB, 144.8, 5.4, z0 + 0.16, 165.4, 10.6, z0 + 0.175, cJodhpurDeep, 2.4);
    addBox(sandB, 145.6, 6.2, z0 + 0.165, 164.6, 9.8, z0 + 0.185, cJodhpurWarm, 2.8);
    for (const [gx0, gy0, gx1, gy1] of [
      [135.2, 2.2, 142.2, 4.6], [133.5, 19.6, 135.0, 24.4], [133.5, 29.6, 135.0, 34.4],
    ]) {
      addBox(sandB, gx0, gy0, z0 - 0.30, gx1, gy1, z0 + 0.13, cJodhpurGold, 2.0);
      pushWalkBox(gx0, gy0, gx1, gy1, z0 + 0.13);
    }
    const addJodhpurWallSeg = (x0, y0, x1, y1) => {
      addBox(sandB, x0, y0, z0 + 0.16, x1, y1, z0 + 0.92, cJodhpurDeep, 2.0, 0.88);
      addBox(sandB, x0 - 0.06, y0 - 0.06, z0 + 0.92, x1 + 0.06, y1 + 0.06, z0 + 1.04, cJodhpurGold, 1.8);
      pushObsBox(x0 - 0.05, y0 - 0.05, z0, x1 + 0.05, y1 + 0.05, z0 + 1.45);
    };
    // Keep southern West Courtyard edge OPEN (y = 5.4..19.5 open to the Internal Jharna, Aqueduct & Fountain Court!)
    addJodhpurWallSeg(134.8, 24.5, 135.35, 29.5);
    addJodhpurWallSeg(134.8, 34.5, 135.35, 44.6);
    addJodhpurWallSeg(135.3, 44.95, 145.6, 45.5);
    addJodhpurWallSeg(143.2, 4.5, 165.5, 5.05);
    // Ceremonial Gate Pillars framing the open West & SW courtyard portals
    for (const [px, py] of [
      [135.05, 19.5], [135.05, 24.5], [135.05, 29.5], [135.05, 34.5],
      [135.4, 4.8], [142.8, 4.8],
    ]) {
      addBox(sandB, px - 0.42, py - 0.42, z0 + 0.16, px + 0.42, py + 0.42, z0 + 2.45, cJodhpurWarm, 1.6);
      addBox(sandB, px - 0.52, py - 0.52, z0 + 2.45, px + 0.52, py + 0.52, z0 + 2.66, cJodhpurDeep, 1.6);
      addLotusDome(sandB, goldB, px, py, z0 + 2.66, 0.46, 0.72, cJodhpurGold, cGold, false);
      addSphere(lampGlowB, px, py, z0 + 2.30, 0.11, 0.11, 0.14, 7, 5, cFlame);
      pushObsBox(px - 0.45, py - 0.45, z0, px + 0.45, py + 0.45, z0 + 2.8);
    }
    // 2 Regal Warm Jodhpuri Sandstone Corner Chhatris crowning the NW & SW courtyard corners!
    addChhatri(sandB, goldB, lampGlowB, 136.2, 43.8, z0 + 0.18, 1.95, 2.85, cJodhpurGold, cJodhpurDeep, cGold, true);
    addChhatri(sandB, goldB, lampGlowB, 136.2, 6.2, z0 + 0.18, 1.95, 2.85, cJodhpurGold, cJodhpurDeep, cGold, true);
    // West Royal Courtyard Carved Sandstone Lotus Basin Fountain ([139.2, 26.0]) + 2 Brass Deepstambhs!
    {
      const fx = 139.2, fy = 26.0;
      addCyl(sandB, fx, fy, z0 + 0.18, z0 + 0.62, 2.15, 2.25, 16, cJodhpurDeep, 1.8);
      for (let s = 0; s < 16; s++) {
        const a0 = (s / 16) * Math.PI * 2, a1 = ((s + 1) / 16) * Math.PI * 2;
        pushTri(channelWaterB,
          [fx, fy, z0 + 0.64],
          [fx + Math.cos(a0) * 1.90, fy + Math.sin(a0) * 1.90, z0 + 0.64],
          [fx + Math.cos(a1) * 1.90, fy + Math.sin(a1) * 1.90, z0 + 0.64],
          [0, 0, 1], [0.5, 0.5], [0.5 + Math.cos(a0) * 0.5, 0.5 + Math.sin(a0) * 0.5], [0.5 + Math.cos(a1) * 0.5, 0.5 + Math.sin(a1) * 0.5], cWhite);
      }
      addCyl(sandB, fx, fy, z0 + 0.62, z0 + 1.48, 0.42, 0.28, 12, cJodhpurGold, 1.4);
      addCyl(sandB, fx, fy, z0 + 1.42, z0 + 1.64, 0.36, 0.92, 14, cJodhpurWarm, 1.4);
      addChannelWaterDisc(fx, fy, z0 + 1.645, 0.78, 12);
      addSphere(goldB, fx, fy, z0 + 1.86, 0.16, 0.16, 0.24, 8, 6, cGold);
      addVerticalPlume(fx, fy, z0 + 1.98, 0.72, 0.030, 0.11);
      for (let k = 0; k < 8; k++) {
        const ka = (k / 8) * Math.PI * 2 + Math.PI * 0.125;
        addArchingJet([fx + Math.cos(ka) * 0.24, fy + Math.sin(ka) * 0.24, z0 + 1.78],
          [fx + Math.cos(ka) * 1.44, fy + Math.sin(ka) * 1.44, z0 + 0.64], 0.56, 0.026, 0.36, true);
      }
      pushObsBox(fx - 2.25, fy - 2.25, z0, fx + 2.25, fy + 2.25, z0 + 1.8);
      addBrassDeepstambh(139.2, 18.2, z0 + 0.18, 1.05);
      addBrassDeepstambh(139.2, 33.8, z0 + 0.18, 1.05);
    }
    // 2 Sittable Carved Jodhpuri Sandstone Courtyard Benches inside West Arrival Court!
    for (const [sid, slabel, bx, by, byaw] of [
      ['seat-surya-west-south', 'Surya Mahal Jodhpuri West Court Bench', 137.4, 13.5, Math.PI * 0.5],
      ['seat-surya-west-north', 'Surya Mahal Jodhpuri Fountain Bench', 137.4, 38.5, Math.PI * 0.5],
    ]) {
      const bz = z0 + 0.18;
      const bf = new Frame2D(bx, by, bz, byaw);
      bf.box(sandB, -1.05, -0.32, 0, 1.05, 0.32, 0.38, cJodhpurDeep);
      bf.box(fabricB, -0.96, -0.26, 0.38, 0.96, 0.26, 0.48, cSaffron);
      pushObsFrameBox(bf, -1.05, -0.34, 1.05, 0.34, 0, 0.65);
      addSuryaSeat(sid, slabel, bf.pt(0, 0.04, 0), bf.pt(0, 0.98, 0), byaw, 'sofa', 0.48, 0);
    }
    // Sittable carved Jaisalmer sandstone courtyard bench overlooking Surya Mahal's chevron pool & Lago Brienz!
    {
      const bx = lp.center[0] + 16.5, by = lp.center[1] - 11.2, bz = z0 + 0.16;
      const bf = new Frame2D(bx, by, bz, 0);
      bf.box(sandB, -0.95, -0.30, 0, 0.95, 0.30, 0.38, cSandHoney);
      bf.box(fabricB, -0.88, -0.26, 0.38, 0.88, 0.26, 0.48, cSaffron);
      pushObsFrameBox(bf, -0.95, -0.32, 0.95, 0.32, 0, 0.65);
      addSuryaSeat('seat-surya-courtyard', 'Surya Mahal Courtyard Pool Bench',
        bf.pt(0, 0.04, 0), bf.pt(0, 0.95, 0), 0, 'sofa', 0.48, 0);
    }

    // =========================================================================
    // 2C. HOLLOW, COMPLETELY ENTERABLE, OPEN-ENDED 3-LEVEL SURYA MAHAL PALACE!
    //     (u: -15..+15 [North..South], v: -10.5..+1.5 [West..East],
    //      Ground Floor w=0.16 -> 2nd Floor Hawa-Jharokha Gallery w=3.65 ->
    //      3rd Floor Panoramic Surya-Chhatri Observatory Rooftop w=9.95!)
    // =========================================================================
    const wG = 0.16;
    const w2 = 3.65;
    const wMid = 6.80;
    const wRoof = 9.95;

    // 1. Ground Floor Continuous Pietra-Dura & Warm Jodhpuri Sandstone Palace Floor + Walkable Deck!
    f.box(sandB, -15.2, -12.0, -0.35, 15.2, 3.4, wG, cJodhpurWarm, 3.0);
    f.box(pietraDuraB, -14.6, -10.3, wG, 14.6, 1.3, wG + 0.02, cWhite, 2.8);
    pushWalkFrameQuad(f, -15.2, -12.1, 15.2, 3.5, wG + 0.02);

    // Central SUKH NIWAS Passive Evaporative Water-Cooling Spine (Jal-Nali along u=0, v=-11.6..+3.2)
    // + Sunken Octagonal Marble Central Floor Fountain (u=0, v=-4.5) with ballistic gravity jets & animated flowing water!
    f.box(marbleB, -0.58, -11.6, wG + 0.01, 0.58, 3.2, wG + 0.07, cMarble, 1.8);
    {
      const pA = f.pt(-0.36, -11.5, wG + 0.082), pB = f.pt(0.36, -11.5, wG + 0.082);
      const pC = f.pt(0.36, 3.1, wG + 0.082), pD = f.pt(-0.36, 3.1, wG + 0.082);
      pushQuad(channelWaterB, pA, pB, pC, pD, [0, 0, 1], [0, 0], [0.4, 0], [0.4, 6.2], [0, 6.2], cWhite);
    }
    const cfP = f.pt(0, -4.5, wG + 0.02);
    addCyl(marbleB, cfP[0], cfP[1], cfP[2], cfP[2] + 0.34, 1.65, 1.72, 8, cMarble, 1.6);
    addChannelWaterDisc(cfP[0], cfP[1], cfP[2] + 0.355, 1.38, 14);
    addCyl(marbleB, cfP[0], cfP[1], cfP[2] + 0.34, cfP[2] + 0.92, 0.26, 0.18, 10, cMarbleWarm, 1.2);
    addSphere(goldB, cfP[0], cfP[1], cfP[2] + 1.04, 0.14, 0.14, 0.18, 8, 6, cGold);
    pushObsFrameBox(f, -1.65, -6.15, 1.65, -2.85, wG, wG + 1.25);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      addArchingJet([cfP[0], cfP[1], cfP[2] + 1.05], [cfP[0] + Math.cos(a) * 1.08, cfP[1] + Math.sin(a) * 1.08, cfP[2] + 0.36], 0.44, 0.026, 0.32, true);
    }

    // 2. Ground Floor OPEN-ENDED 4-Way Carved Sandstone Colonnades (ZERO sealed ground-floor walls!)
    // Structural exterior piers along West (v = -10.5 / -11.9) and East (v = +1.5 / +3.2) leaving WIDE open walk-through portals!
    const groundColU = [-14.7, -12.6, -7.8, -5.0, -2.5, 2.5, 5.0, 7.8, 12.6, 14.7];
    for (const u of groundColU) {
      const isCentral = Math.abs(u) <= 5.1;
      const isCorner = Math.abs(u) >= 9.6;
      const vW = isCentral ? -11.7 : -10.35;
      const vE = (isCentral || isCorner) ? 3.0 : 1.35;
      const pw = Math.abs(u) > 14.0 ? 0.55 : 0.42;
      // West colonnade pier
      f.box(sandB, u - pw, vW - 0.38, wG, u + pw, vW + 0.38, w2, cJodhpurWarm, 1.8);
      pushObsFrameBox(f, u - pw, vW - 0.40, u + pw, vW + 0.40, wG, w2);
      // East colonnade pier
      f.box(sandB, u - pw, vE - 0.38, wG, u + pw, vE + 0.38, w2, cSandHoney, 1.8);
      pushObsFrameBox(f, u - pw, vE - 0.40, u + pw, vE + 0.40, wG, w2);
    }
    // Connecting side returns of projecting central & corner pavilions (strictly outside walk portals)
    for (const su of [-5.0, 5.0]) {
      f.box(sandB, su - 0.35, -11.7, wG, su + 0.35, -10.3, w2, cJodhpurWarm, 1.8);
      f.box(sandB, su - 0.35, 1.3, wG, su + 0.35, 3.0, w2, cSandHoney, 1.8);
      pushObsFrameBox(f, su - 0.38, -11.7, su + 0.38, -10.3, wG, w2);
      pushObsFrameBox(f, su - 0.38, 1.3, su + 0.38, 3.0, wG, w2);
    }
    // Venturi Passive-Cooling Pierced Stone JALI Wind-Catcher Screens on non-portal bays (u = -7.8..-5.0 & +5.0..+7.8)!
    for (const [ju0, ju1] of [[-7.4, -5.4], [5.4, 7.4]]) {
      f.box(jaliB, ju0, -10.42, wG + 0.45, ju1, -10.28, w2 - 0.30, cWhite, 1.6);
      f.box(sandB, ju0, -10.50, wG, ju1, -10.22, wG + 0.48, cJodhpurDeep, 1.4);
      pushObsFrameBox(f, ju0, -10.52, ju1, -10.20, wG, w2);
      f.box(jaliB, ju0, 1.28, wG + 0.45, ju1, 1.42, w2 - 0.30, cWhite, 1.6);
      f.box(sandB, ju0, 1.22, wG, ju1, 1.50, wG + 0.48, cSandDeep, 1.4);
      pushObsFrameBox(f, ju0, 1.20, ju1, 1.52, wG, w2);
    }
    // North (u = -15.0) & South (u = +15.0) Open-Ended Arched End Colonnades (wide central 4.8 m open portals v = -6.9..-2.1!)
    for (const eu of [-14.85, 14.85]) {
      for (const [v0, v1] of [[-10.5, -6.9], [-2.1, 3.0]]) {
        f.box(sandB, eu - 0.36, v0, wG, eu + 0.36, v1, w2, cSand, 2.0);
        pushObsFrameBox(f, eu - 0.38, v0, eu + 0.38, v1, wG, w2);
      }
      // Grand cusped end portal arch spanning v = -6.9..-2.1
      const endF = new Frame2D(...f.pt(eu, -4.5, z0), (lp.yaw || 0));
      addCuspedArch(sandB, endF, -2.4, 2.4, -0.38, 0.38, 2.25, 3.25, w2, cSandDeep, 5);
    }
    // Ground-floor cusped Rajput arches spanning ALL open West & East bays + taut angled ivory East colonnade awnings!
    for (let bi = 0; bi < groundColU.length - 1; bi++) {
      const uA = groundColU[bi] + 0.36, uB = groundColU[bi + 1] - 0.36;
      const uMid = (uA + uB) * 0.5;
      const vW = Math.abs(uMid) < 5.0 ? -11.7 : -10.35;
      const vE = (Math.abs(uMid) < 5.0 || Math.abs(uMid) > 9.6) ? 3.0 : 1.35;
      addCuspedArch(sandB, f, uA, uB, vW - 0.32, vW + 0.22, 2.20, 3.22, w2, cJodhpurDeep, 5);
      addCuspedArch(sandB, f, uA, uB, vE - 0.22, vE + 0.32, 2.20, 3.22, w2, cSandDeep, 5);
      // Taut angled ivory canvas awning along East lakeside colonnade (iconic Leela look!)
      const ap = f.pt(uMid, vE + 1.05, 2.92);
      addRotBox(fabricB, ap[0], ap[1], ap[2], Math.min(3.4, uB - uA), 1.90, 0.08, (lp.yaw || 0) - Math.PI * 0.5, cIvory, 1.6, 1.0, -0.34, 0);
      addRotBox(goldB, ap[0], ap[1], ap[2] - 0.32, Math.min(3.42, uB - uA), 0.08, 0.12, (lp.yaw || 0) - Math.PI * 0.5, cGold);
    }
    // Flanking Sheesh Mahal Mirror-Gold Accent Panels on East pavilion side walls (keeps central portal 100% open!)
    for (const nu of [-3.75, 3.75]) {
      f.box(sheeshB, nu - 1.0, 3.12, 0.45, nu + 1.0, 3.26, 3.35, cWhite, 2.0);
      f.box(goldB, nu - 1.06, 3.20, 0.45, nu - 0.94, 3.34, 3.05, cGold);
      f.box(goldB, nu + 0.94, 3.20, 0.45, nu + 1.06, 3.34, 3.05, cGold);
      addSphere(lampGlowB, ...f.pt(nu, 3.38, 2.45), 0.13, 0.13, 0.17, 8, 5, cFlame);
    }

    // 3. Interior Fluted Sandstone Palace Pillars, Coffered Rosewood Ceiling & 5 Hanging Antique-Brass Jhoomar Chandeliers!
    for (const cu of [-11.2, -5.4, 5.4, 11.2]) {
      for (const cv of [-7.0, -2.0]) {
        const cp = f.pt(cu, cv, wG + 0.02);
        addCyl(sandB, cp[0], cp[1], cp[2], cp[2] + 0.34, 0.28, 0.21, 12, cJodhpurDeep);
        addCyl(sandB, cp[0], cp[1], cp[2] + 0.34, cp[2] + 2.95, 0.18, 0.16, 12, cJodhpurGold);
        addCyl(goldB, cp[0], cp[1], cp[2] + 2.90, cp[2] + 3.04, 0.17, 0.26, 12, cGold);
        addCyl(sandB, cp[0], cp[1], cp[2] + 3.04, cp[2] + 3.34, 0.26, 0.34, 8, cJodhpurDeep);
        pushObsFrameBox(f, cu - 0.22, cv - 0.22, cu + 0.22, cv + 0.22, wG, w2);
      }
      f.box(woodB, cu - 0.18, -10.3, w2 - 0.34, cu + 0.18, 1.3, w2 - 0.08, cRosewood, 1.8);
    }
    // 5 Hanging Antique-Brass Jhoomar Chandeliers along the vaulted ground nave
    for (const ju of [-10.2, -4.5, 0, 4.5, 10.2]) {
      const jp = f.pt(ju, -4.5, wG);
      addCyl(goldB, jp[0], jp[1], jp[2] + 2.55, jp[2] + 3.40, 0.022, 0.022, 6, cGold);
      addCyl(goldB, jp[0], jp[1], jp[2] + 2.48, jp[2] + 2.56, 0.56, 0.56, 12, cGold);
      addSphere(goldB, jp[0], jp[1], jp[2] + 2.38, 0.11, 0.11, 0.14, 8, 5, cGold);
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * Math.PI * 2;
        addSphere(lampGlowB, jp[0] + Math.cos(ka) * 0.50, jp[1] + Math.sin(ka) * 0.50, jp[2] + 2.60, 0.045, 0.045, 0.068, 6, 4, cFlame);
      }
    }

    // 4. LIVING ANCIENT INDIAN ROYAL CHAMBERS & ENGINEERING EXHIBITS ON GROUND FLOOR:
    // Chamber A: Central SUKH NIWAS Water-Cooled Durbar Hall (u = -5.4..+5.4) — Twin Royal Takht/Gaddi Daiss!
    for (const [tu, sid, slbl] of [[-3.4, 'seat-surya-durbar-takht', 'Surya Mahal Sukh Niwas Royal Takht'], [3.4, null, null]]) {
      f.box(woodB, tu - 1.35, -7.2, wG + 0.02, tu + 1.35, -5.85, wG + 0.24, cRosewood);
      f.box(goldB, tu - 1.38, -7.22, wG + 0.22, tu + 1.38, -5.82, wG + 0.29, cGold);
      f.box(fabricB, tu - 1.24, -7.10, wG + 0.29, tu + 1.24, -5.94, wG + 0.48, cCrimson);
      f.box(fabricB, tu - 1.05, -7.08, wG + 0.48, tu + 1.05, -6.82, wG + 0.74, cSaffron);
      // Cylindrical royal bolsters (Masnad) at both ends
      for (const bu of [tu - 1.08, tu + 1.08]) {
        addBeam(fabricB, f.pt(bu, -6.96, wG + 0.58), f.pt(bu, -6.08, wG + 0.58), 0.13, cSaffron, 8);
      }
      // Woven Rajasthani royal carpet runner in front of Takht
      f.box(fabricB, tu - 1.45, -5.65, wG + 0.02, tu + 1.45, -3.35, wG + 0.035, cCrimson);
      f.box(goldB, tu - 1.28, -5.48, wG + 0.025, tu + 1.28, -3.52, wG + 0.04, cSaffron);
      pushObsFrameBox(f, tu - 1.36, -7.22, tu + 1.36, -5.84, wG, wG + 1.0);
      if (sid) {
        addSuryaSeat(sid, slbl, f.pt(tu, -6.45, wG + 0.02), f.pt(tu, -5.05, wG + 0.02), Math.PI * 0.5, 'sofa', 0.48, 0);
      }
    }

    // Chamber B (South Wing, u = +6.0..+14.0): VASTU & JYOTISHA SABHA — Ancient Indian Astronomy & Engineering Hall!
    {
      // Carved Octagonal White-Marble Observatory Plinth + SAMRAT YANTRA (Equinoctial Sundial) & GOLA YANTRA (Brass Armillary Sphere)!
      const ap = f.pt(10.0, -4.5, wG + 0.02);
      addCyl(marbleB, ap[0], ap[1], ap[2], ap[2] + 0.52, 1.55, 1.45, 8, cMarbleWarm, 1.6);
      addCyl(goldB, ap[0], ap[1], ap[2] + 0.50, ap[2] + 0.56, 1.42, 1.42, 8, cGold);
      // Angled White-Marble Samrat Yantra Gnomon Triangle (pointing polar north!) + crisp brass apex pointer
      const gPts = [f.pt(9.2, -4.5, wG + 0.56), f.pt(10.8, -4.5, wG + 0.56), f.pt(9.35, -4.5, wG + 1.72)];
      addBeam(marbleB, gPts[0], gPts[2], 0.11, cMarble, 6);
      addBeam(marbleB, gPts[1], gPts[2], 0.10, cMarble, 6);
      addBeam(marbleB, gPts[0], gPts[1], 0.10, cMarbleWarm, 6);
      addSphere(goldB, gPts[2][0], gPts[2][1], gPts[2][2] + 0.05, 0.10, 0.10, 0.12, 8, 6, cGold);
      // Twin Curved Brass Equinoctial Quadrant Scales flanking the Gnomon!
      for (const qSide of [-1, 1]) {
        for (let qs = 0; qs < 6; qs++) {
          const a0 = (qs / 6) * 1.15, a1 = ((qs + 1) / 6) * 1.15;
          const p0 = f.pt(10.0, -4.5 + qSide * (0.22 + Math.sin(a0) * 0.92), wG + 1.25 - Math.cos(a0) * 0.58);
          const p1 = f.pt(10.0, -4.5 + qSide * (0.22 + Math.sin(a1) * 0.92), wG + 1.25 - Math.cos(a1) * 0.58);
          addBeam(goldB, p0, p1, 0.052, cGold, 6);
        }
      }
      // 3D Brass GOLA YANTRA (Armillary Astrolabe Sphere) on South-East side of plinth!
      const glP = f.pt(10.0, -3.45, wG + 1.38);
      addCyl(goldB, glP[0], glP[1], ap[2] + 0.54, glP[2] - 0.36, 0.055, 0.042, 8, cGold);
      for (let ri = 0; ri < 3; ri++) {
        const ringR = 0.34;
        for (let s = 0; s < 10; s++) {
          const t0 = (s / 10) * Math.PI * 2, t1 = ((s + 1) / 10) * Math.PI * 2;
          const pt = (ang) => ri === 0
            ? [glP[0] + Math.cos(ang) * ringR, glP[1] + Math.sin(ang) * ringR, glP[2]]
            : ri === 1
              ? [glP[0] + Math.cos(ang) * ringR, glP[1], glP[2] + Math.sin(ang) * ringR]
              : [glP[0], glP[1] + Math.cos(ang) * ringR, glP[2] + Math.sin(ang) * ringR];
          addBeam(goldB, pt(t0), pt(t1), 0.018, cGold, 4);
        }
      }
      addSphere(goldB, glP[0], glP[1], glP[2], 0.07, 0.07, 0.07, 8, 5, cGold);
      pushObsFrameBox(f, 8.45, -6.05, 11.55, -2.95, wG, wG + 1.85);

      // Ancient Palm-Leaf Manuscript (Tadpatra) & Architectural Scroll Archive Rack (u = 13.6..14.3, v = -8.6..-5.6)
      f.box(woodB, 13.65, -8.6, wG + 0.02, 14.35, -5.6, wG + 2.25, cRosewood, 1.6);
      for (const sz of [0.55, 1.05, 1.55, 2.02]) {
        f.box(woodB, 13.55, -8.5, wG + sz, 14.35, -5.7, wG + sz + 0.07, cTimber, 1.4);
        // Rolled parchment & saffron-bound Tadpatra manuscript bundles!
        for (let bi = 0; bi < 4; bi++) {
          const bv = -8.1 + bi * 0.65;
          f.box(fabricB, 13.58, bv - 0.22, wG + sz + 0.07, 14.12, bv + 0.22, wG + sz + 0.26, bi % 2 === 0 ? cIvory : cSaffron);
        }
      }
      pushObsFrameBox(f, 13.55, -8.65, 14.40, -5.55, wG, wG + 2.3);
      // Low Carved Teak Scholar's CHOWKI Study Desk + Sittable Cushion Seat (u = 11.6, v = -8.4)
      f.box(woodB, 11.2, -9.2, wG + 0.02, 12.4, -7.8, wG + 0.36, cRosewood);
      f.box(fabricB, 11.35, -9.05, wG + 0.36, 12.25, -7.95, wG + 0.44, cIvory); // open Vastu scroll!
      const kp = f.pt(12.05, -8.15, wG + 0.36);
      addCyl(goldB, kp[0], kp[1], kp[2], kp[2] + 0.24, 0.07, 0.05, 8, cGold); // copper kalash
      f.box(fabricB, 9.8, -9.0, wG + 0.02, 10.9, -7.9, wG + 0.26, cSaffron);
      pushObsFrameBox(f, 11.15, -9.25, 12.45, -7.75, wG, wG + 0.65);
      addSuryaSeat('seat-surya-jyotisha', 'Surya Mahal Vastu & Jyotisha Scholar Seat',
        f.pt(10.35, -8.45, wG + 0.02), f.pt(10.35, -7.05, wG + 0.02), Math.PI, 'sofa', 0.32, 0);
    }

    // Chamber C (North Wing, u = -14.0..-6.0): JAL-BHANDAR Ancient Water Cistern, Copper Vessels & Royal JHOOLA Swing!
    {
      // Carved Stone Gravity-Fed Indoor Cistern Basin (u = -13.9..-11.6, v = -2.2..+0.4) + Optical Water + Copper Vessels!
      f.box(sandB, -13.9, -2.2, wG + 0.02, -11.6, 0.4, wG + 0.78, cJodhpurDeep, 1.6);
      {
        const pA = f.pt(-13.65, -1.95, wG + 0.79), pB = f.pt(-11.85, -1.95, wG + 0.79);
        const pC = f.pt(-11.85, 0.15, wG + 0.79), pD = f.pt(-13.65, 0.15, wG + 0.79);
        pushQuad(channelWaterB, pA, pB, pC, pD, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cWhite);
      }
      // Wall spout feeding indoor cistern
      const spP = f.pt(-13.8, -0.9, wG + 1.35);
      addCyl(goldB, spP[0], spP[1], spP[2] - 0.10, spP[2] + 0.10, 0.14, 0.10, 8, cGold);
      addArchingJet([spP[0], spP[1] - 0.12, spP[2]], f.pt(-12.7, -0.9, wG + 0.79), 0.20, 0.024, 0.30);
      pushObsFrameBox(f, -13.95, -2.25, -11.55, 0.45, wG, wG + 1.35);
      // Rows of traditional hand-beaten copper & brass Matka / Kalash water pitchers on stone shelf!
      for (const [mu, mv, mr] of [[-12.6, 0.85, 0.22], [-12.0, 0.85, 0.18], [-11.3, 0.85, 0.24], [-13.4, -2.8, 0.23], [-12.7, -2.8, 0.19]]) {
        const mp = f.pt(mu, mv, wG + 0.02);
        addSphere(goldB, mp[0], mp[1], mp[2] + mr * 0.95, mr, mr, mr * 0.88, 10, 6, cCopper);
        addCyl(goldB, mp[0], mp[1], mp[2] + mr * 1.65, mp[2] + mr * 2.05, mr * 0.36, mr * 0.52, 8, cGold);
      }
      // Traditional Suspended Carved Teak & Brass-Chain Royal Swing (HINDOLA / JHOOLA, u = -9.6, v = -4.5)!
      const jhu = -9.6, jhv = -4.5;
      for (const du of [-0.92, 0.92]) {
        const pT = f.pt(jhu + du, jhv, w2 - 0.15);
        const pB = f.pt(jhu + du, jhv, wG + 0.46);
        addBeam(goldB, pT, pB, 0.024, cGold, 6);
      }
      f.box(woodB, jhu - 1.02, jhv - 0.42, wG + 0.36, jhu + 1.02, jhv + 0.42, wG + 0.46, cRosewood);
      f.box(fabricB, jhu - 0.94, jhv - 0.36, wG + 0.46, jhu + 0.94, jhv + 0.36, wG + 0.58, cSaffron);
      f.box(fabricB, jhu - 0.88, jhv - 0.36, wG + 0.58, jhu + 0.88, jhv - 0.20, wG + 0.78, cCrimson);
      pushObsFrameBox(f, jhu - 1.04, jhv - 0.44, jhu + 1.04, jhv + 0.44, wG, wG + 0.95);
      addSuryaSeat('seat-surya-jhoola', 'Surya Mahal Royal Colonnade Hindola Swing',
        f.pt(jhu, jhv + 0.04, wG + 0.02), f.pt(jhu, jhv + 1.15, wG + 0.02), Math.PI * 0.5, 'swing', 0.56, 0);
      // Low carved wooden Patla dining alcove with gleaming brass Thalis & Lota vessels (u = -9.5, v = -0.6)
      f.box(woodB, -10.5, -1.2, wG + 0.02, -8.5, 0.1, wG + 0.16, cRosewood);
      for (const pu of [-10.0, -9.0]) {
        const tp = f.pt(pu, -0.55, wG + 0.16);
        addCyl(goldB, tp[0], tp[1], tp[2], tp[2] + 0.04, 0.24, 0.26, 12, cGold);
        addCyl(goldB, tp[0] + 0.30, tp[1], tp[2], tp[2] + 0.14, 0.06, 0.05, 8, cGold);
      }
    }

    // 5. WALKABLE GRAND CARVED SANDSTONE STAIRCASES (Solid Stepped Stringers + Carved Balustrade + Zero Overlap!):
    //    Flight 1: Ground (wG = 0.16) -> 2nd Floor Open Hawa-Jharokha Gallery (w2 = 3.65)
    //    Located cleanly in West-North Gallery (u = -12.6 -> -6.2, v = -9.9..-8.0)!
    const addPalaceStairFlight = (u0, u1, v0, v1, zA, zB, nSteps, guardSidePosV = true) => {
      for (let s = 0; s < nSteps; s++) {
        const f0 = s / nSteps, f1 = (s + 1) / nSteps;
        const sa = u0 + (u1 - u0) * f0;
        const sb = u0 + (u1 - u0) * f1;
        const uLo = Math.min(sa, sb), uHi = Math.max(sa, sb);
        const zTop = zA + (zB - zA) * f1;
        const zBot = Math.max(zA - 0.05, zTop - 0.42);
        f.box(sandB, uLo, v0, zBot, uHi, v1, zTop, s % 2 === 0 ? cJodhpurWarm : cJodhpurGold, 1.4);
      }
      // Solid sloped stone stringer carriage beam underneath the flight for true civil-engineering load transfer!
      addBeam(sandB, f.pt(u0, (v0 + v1) * 0.5, zA - 0.16), f.pt(u1, (v0 + v1) * 0.5, zB - 0.16), 0.24, cJodhpurDeep, 6);
      // Continuous smooth ramp collider so Avatar walks effortlessly up & down with zero stair snagging!
      pushWalkQuadUp(f.pt(u0, v0, zA), f.pt(u1, v0, zB), f.pt(u1, v1, zB), f.pt(u0, v1, zA));
      // Carved stone inner stair balustrade handrail + vertical balusters + safety collider!
      const vg = guardSidePosV ? v1 : v0;
      addBeam(sandB, f.pt(u0, vg, zA + 0.92), f.pt(u1, vg, zB + 0.92), 0.085, cJodhpurDeep, 6);
      addBeam(sandB, f.pt(u0, vg, zA + 0.26), f.pt(u1, vg, zB + 0.26), 0.055, cJodhpurWarm, 6);
      for (let b = 0; b <= 6; b++) {
        const bf = b / 6;
        const bp = f.pt(u0 + (u1 - u0) * bf, vg, zA + (zB - zA) * bf);
        addCyl(sandB, bp[0], bp[1], bp[2], bp[2] + 0.92, 0.052, 0.044, 6, cJodhpurGold);
      }
      pushObsQuadBoth(f.pt(u0, vg, zA), f.pt(u1, vg, zB), f.pt(u1, vg, zB + 1.15), f.pt(u0, vg, zA + 1.15));
    };
    addPalaceStairFlight(-12.6, -6.2, -9.9, -8.0, wG + 0.02, w2 + 0.02, 18, true);

    // 6. HOLLOW, WALKABLE 2ND FLOOR "HAWA-JHAROKHA" BREEZE & MIRROR GALLERY (w2 = 3.65 .. wMid = 6.80)!
    // Structural floor slab split cleanly around Flight 1 stair opening (u: -12.8..-6.2, v: -10.0..-7.9)!
    f.box(sandB, -15.0, -10.5, w2 - 0.24, -12.8, 1.5, w2, cJodhpurWarm, 2.8);
    f.box(sandB, -12.8, -7.9, w2 - 0.24, -6.2, 1.5, w2, cJodhpurWarm, 2.8);
    f.box(sandB, -6.2, -10.5, w2 - 0.24, 15.0, 1.5, w2, cJodhpurWarm, 2.8);
    // Walkable 2nd-floor deck quads matching exact slab cutouts AND carving out Flight 2a footprint (-12.6..-7.2, v:-4.2..-2.2) -> ZERO raycast overlap!
    pushWalkFrameQuad(f, -14.7, -10.2, -12.8, 1.2, w2 + 0.01);
    pushWalkFrameQuad(f, -12.8, -7.85, -6.2, -4.22, w2 + 0.01);
    pushWalkFrameQuad(f, -12.8, -2.18, -6.2, 1.2, w2 + 0.01);
    pushWalkFrameQuad(f, -7.22, -4.24, -6.2, -2.16, w2 + 0.01);
    pushWalkFrameQuad(f, -6.2, -10.2, 14.7, 1.2, w2 + 0.01);
    // Carved Jali safety guardrails framing the Flight-1 stairwell opening on 2nd Floor
    f.box(jaliB, -12.8, -7.92, w2, -6.2, -7.78, w2 + 0.92, cWhite, 1.2);
    f.box(sandB, -12.85, -7.96, w2 + 0.92, -6.15, -7.74, w2 + 1.02, cJodhpurDeep);
    pushObsFrameBox(f, -12.85, -7.98, -6.15, -7.72, w2, w2 + 1.25);
    f.box(jaliB, -12.88, -10.2, w2, -12.74, -7.85, w2 + 0.92, cWhite, 1.2);
    pushObsFrameBox(f, -12.90, -10.2, -12.72, -7.82, w2, w2 + 1.25);

    // 2nd Floor Perimeter Walls with Wide Open Arch Viewing Balconies + Jali Screens + Interior Sheesh Mahal Alcoves!
    // Low solid safety dado (0.86 m) + open viewing arches + perimeter safety colliders so you can gaze out at Jharna & Lakes safely!
    f.box(sandB, -15.0, -10.55, w2, 15.0, -10.18, w2 + 0.88, cJodhpurWarm, 2.4);
    f.box(sandB, -15.0, 1.18, w2, 15.0, 1.55, w2 + 0.88, cSand, 2.4);
    f.box(sandB, -15.0, -10.55, w2, -14.62, 1.55, wRoof, cSand, 2.4);
    f.box(sandB, 14.62, -10.55, w2, 15.0, 1.55, wRoof, cSand, 2.4);
    pushObsFrameBox(f, -15.05, -10.60, 15.05, -10.15, w2, wRoof);
    pushObsFrameBox(f, -15.05, 1.15, 15.05, 1.60, w2, wRoof);
    pushObsFrameBox(f, -15.05, -10.55, -14.60, 1.55, w2, wRoof);
    pushObsFrameBox(f, 14.60, -10.55, 15.05, 1.55, w2, wRoof);
    // 2nd Floor Structural Interior Fluted Pillars + Complete Coffered Rosewood Ceiling Slab at wMid = 6.80 m (seals 3rd floor shell cleanly!)
    for (const cu of [-5.4, 5.4, 11.2]) {
      for (const cv of [-7.0, -2.0]) {
        const cp = f.pt(cu, cv, w2 + 0.01);
        addCyl(sandB, cp[0], cp[1], cp[2], cp[2] + 0.28, 0.24, 0.18, 10, cJodhpurDeep);
        addCyl(sandB, cp[0], cp[1], cp[2] + 0.28, cp[2] + 2.75, 0.16, 0.14, 10, cJodhpurGold);
        addCyl(sandB, cp[0], cp[1], cp[2] + 2.75, cp[2] + 3.05, 0.22, 0.30, 8, cJodhpurDeep);
        pushObsFrameBox(f, cu - 0.20, cv - 0.20, cu + 0.20, cv + 0.20, w2, wMid);
      }
      f.box(woodB, cu - 0.16, -10.3, wMid - 0.32, cu + 0.16, 1.3, wMid - 0.08, cRosewood, 1.8);
    }
    // Complete 2nd-floor ceiling slab at wMid (leaves exact Flight 2a/2b stairwell opening u: -14.5..-7.1, v: -4.35..+0.55!)
    f.box(woodB, -14.65, -10.22, wMid - 0.18, -7.1, -4.35, wMid + 0.02, cRosewood, 2.6);
    f.box(woodB, -14.65, 0.55, wMid - 0.18, -7.1, 1.22, wMid + 0.02, cRosewood, 2.6);
    f.box(woodB, -7.1, -10.22, wMid - 0.18, 14.65, 1.22, wMid + 0.02, cRosewood, 2.6);
    // 2nd Floor Glowing Interior Sheesh Mahal Mirror-Gold Gallery Panels along South Wall (u = +14.5)
    f.box(sheeshB, 14.48, -8.4, w2 + 0.55, 14.60, -0.8, w2 + 2.85, cWhite, 2.2);
    // 2nd Floor Interior Glowing Brass Hanging Lamps
    for (const lu of [-2.5, 4.5, 10.5]) {
      const lp2 = f.pt(lu, -4.5, w2);
      addCyl(goldB, lp2[0], lp2[1], lp2[2] + 2.45, lp2[2] + 3.05, 0.02, 0.02, 6, cGold);
      addSphere(lampGlowB, lp2[0], lp2[1], lp2[2] + 2.38, 0.14, 0.14, 0.18, 8, 5, cFlame);
    }

    // 7. STRUCTURALLY SUPPORTED SWITCHBACK GRAND STAIR FLIGHT 2a & 2b (w2 = 3.65 -> Mid-Landing wMid = 6.80 -> Rooftop wRoof = 9.95)!
    addPalaceStairFlight(-7.2, -12.6, -4.2, -2.2, w2 + 0.02, wMid + 0.02, 16, false);
    // Mid-Landing Deck (u = -14.5..-12.5, v = -4.3..+0.5, z = wMid) supported by TWO load-bearing fluted stone piers & cusped under-arch!
    f.box(sandB, -14.5, -4.3, wMid - 0.24, -12.5, 0.5, wMid, cJodhpurWarm, 2.0);
    for (const pv of [-4.15, 0.35]) {
      const mp = f.pt(-12.75, pv, w2);
      addCyl(sandB, mp[0], mp[1], mp[2], mp[2] + (wMid - w2 - 0.20), 0.26, 0.22, 10, cJodhpurDeep);
      pushObsFrameBox(f, -13.02, pv - 0.28, -12.48, pv + 0.28, w2, wMid);
    }
    const mlArchF = new Frame2D(...f.pt(-12.75, -1.9, z0), (lp.yaw || 0));
    addCuspedArch(sandB, mlArchF, -2.05, 2.05, -0.22, 0.22, w2 + 1.85, wMid - 0.35, wMid - 0.12, cJodhpurGold, 5);
    // Mid-Landing Jali perimeter safety guardrails along South (-4.3), North (+0.5) & West (-14.5) drop edges!
    f.box(jaliB, -14.5, -4.36, wMid, -12.5, -4.24, wMid + 0.92, cWhite, 1.2);
    f.box(jaliB, -14.5, 0.44, wMid, -12.5, 0.56, wMid + 0.92, cWhite, 1.2);
    pushObsFrameBox(f, -14.55, -4.40, -12.45, -4.20, wMid, wMid + 1.30);
    pushObsFrameBox(f, -14.55, 0.40, -12.45, 0.60, wMid, wMid + 1.30);
    pushWalkFrameQuad(f, -14.5, -4.3, -12.5, 0.5, wMid + 0.01);
    addPalaceStairFlight(-12.6, -7.2, -1.6, 0.4, wMid + 0.02, wRoof + 0.02, 16, false);

    // 8. Upper 2nd & 3rd Storey Exterior Palace Facade Shell (West & East Walls w = w2..wRoof, plus Iconic Projecting Pavilions,
    //    Carved Stone Corbel Brackets, Chhajja Eaves, Jali Balconies, Arched Windows, North Wing & Structurally Seated Chhatri Skyline!)
    // Exterior projecting central & corner pavilion upper masses — supported cleanly on paired carved sandstone scroll corbels!
    f.box(sandB, -5.2, 1.5, w2, 5.2, 3.2, 11.4, cSandHoney, 2.6, 0.90);
    f.box(sandB, -15.2, 1.5, w2, -9.8, 3.0, 10.6, cSandHoney, 2.6, 0.90);
    f.box(sandB, 9.8, 1.5, w2, 15.2, 3.0, 10.6, cSandHoney, 2.6, 0.90);
    f.box(sandB, -5.0, -11.9, w2, 5.0, -10.5, 10.6, cJodhpurWarm, 2.6, 0.90);
    for (const cu of [-4.6, -2.5, 2.5, 4.6]) {
      addBeam(sandB, f.pt(cu, -10.5, w2 - 0.65), f.pt(cu, -11.85, w2 + 0.04), 0.14, cJodhpurDeep, 6);
      addBeam(sandB, f.pt(cu, 1.5, w2 - 0.65), f.pt(cu, 3.15, w2 + 0.04), 0.14, cSandDeep, 6);
    }
    // Upper 3rd-floor perimeter exterior shell walls (w = wMid..wRoof) + 2nd-floor window piers
    f.box(sandB, -15.0, -10.55, wMid, 15.0, -10.18, wRoof, cJodhpurWarm, 2.8, 0.88);
    f.box(sandB, -15.0, 1.18, wMid, 15.0, 1.55, wRoof, cSand, 2.8, 0.88);
    for (let u = -14.2; u <= 14.2; u += 3.15) {
      f.box(sandB, u - 0.55, -10.55, w2 + 0.85, u + 0.55, -10.18, wMid, cJodhpurWarm, 1.8);
      f.box(sandB, u - 0.55, 1.18, w2 + 0.85, u + 0.55, 1.55, wMid, cSand, 1.8);
    }
    // Projecting north side gallery wing (local u: -15..-10.5, v: 3..11.5 -> keeps SE camera sightline open!)
    f.box(sandB, -15.2, 2.8, wG, -10.2, 11.8, 7.2, cSand, 2.6, 0.88);
    f.box(sandB, -15.6, 2.4, 7.05, -9.8, 12.2, 7.40, cSandDeep);
    pushObsFrameBox(f, -15.2, 2.8, -10.2, 11.8, wG, 7.2);

    // Carved honey-sandstone horizontal stringcourses & overhanging chhajja eaves across all 3 storeys
    for (const wz of [3.55, 6.75, 9.75]) {
      f.box(sandB, -15.6, -10.9, wz, 15.6, -10.1, wz + 0.30, cJodhpurDeep);
      f.box(sandB, -15.6, 1.1, wz, 15.6, 3.45, wz + 0.30, cSandDeep);
    }
    f.box(sandB, -5.7, 1.2, 11.25, 5.7, 3.75, 11.62, cSandDeep);
    f.box(sandB, -5.4, -12.3, 10.45, 5.4, -10.2, 10.82, cJodhpurDeep);

    // 2nd & 3rd floor arched glowing windows + CARVED GOLDEN STONE JALI LATTICE SCREENS on BOTH East & West Facades!
    for (const [fl, wz] of [[1, 4.15], [2, 7.35]]) {
      for (let u = -12.6; u <= 12.6; u += 3.15) {
        const vFront = (Math.abs(u) < 4.5 || Math.abs(u) > 9.5) ? 3.24 : 1.56;
        const vBack = Math.abs(u) < 4.5 ? -11.94 : -10.58;
        if (fl === 1 && Math.abs(u) > 4.5 && Math.abs(u) < 9.5) {
          // Carved Jali lattice balcony bays on BOTH East & West!
          f.box(jaliB, u - 1.15, vFront - 0.05, wz, u + 1.15, vFront + 0.12, wz + 2.15, cWhite, 1.8);
          f.box(sandB, u - 1.32, vFront, wz - 0.20, u + 1.32, vFront + 0.65, wz + 0.04, cSandDeep);
          f.box(jaliB, u - 1.12, vBack - 0.14, wz, u + 1.12, vBack + 0.04, wz + 2.10, cWhite, 1.8);
          f.box(sandB, u - 1.30, vBack - 0.62, wz - 0.20, u + 1.30, vBack + 0.04, wz + 0.04, cJodhpurDeep);
        } else {
          if (fl === 2) {
            addWindowPanel(f, u - 0.72, u + 0.72, vFront + 0.05, wz, wz + 1.85, true, cWinAmber);
            addWindowPanel(f, u - 0.70, u + 0.70, vBack - 0.08, wz, wz + 1.82, false, cWinAmber);
          }
          addCuspedArch(sandB, f, u - 0.92, u + 0.92, vFront - 0.02, vFront + 0.16, wz + 1.12, wz + 1.95, wz + 2.24, cSandDeep, 3);
          addCuspedArch(sandB, f, u - 0.90, u + 0.90, vBack - 0.16, vBack + 0.04, wz + 1.10, wz + 1.92, wz + 2.22, cJodhpurDeep, 3);
        }
      }
    }

    // 9. OPEN 360-DEGREE PANORAMIC ROOFTOP "SURYA-CHHATRI" OBSERVATORY TERRACE (wRoof = 9.95)!
    // Cut cleanly around Flight-2 stairwell hatch (u: -14.5..-7.2, v: -4.3..+0.5)!
    f.box(sandB, -15.0, -10.5, wRoof - 0.24, -7.2, -4.3, wRoof, cJodhpurWarm, 2.8);
    f.box(sandB, -15.0, 0.5, wRoof - 0.24, -7.2, 1.5, wRoof, cJodhpurWarm, 2.8);
    f.box(sandB, -7.2, -10.5, wRoof - 0.24, 15.0, 1.5, wRoof, cJodhpurWarm, 2.8);
    pushWalkFrameQuad(f, -14.6, -10.1, -7.2, -4.3, wRoof + 0.01);
    pushWalkFrameQuad(f, -14.6, 0.5, -7.2, 1.1, wRoof + 0.01);
    pushWalkFrameQuad(f, -7.2, -10.1, 14.6, 1.1, wRoof + 0.01);
    // Carved Jali guardrails framing the rooftop stairwell hatch (3 closed sides, leaving +u exit open!)
    f.box(jaliB, -14.5, -4.36, wRoof, -7.2, -4.22, wRoof + 0.92, cWhite, 1.2);
    f.box(jaliB, -14.5, 0.44, wRoof, -7.2, 0.58, wRoof + 0.92, cWhite, 1.2);
    f.box(jaliB, -14.56, -4.35, wRoof, -14.42, 0.55, wRoof + 0.92, cWhite, 1.2);
    pushObsFrameBox(f, -14.55, -4.38, -7.2, -4.20, wRoof, wRoof + 1.25);
    pushObsFrameBox(f, -14.55, 0.42, -7.2, 0.60, wRoof, wRoof + 1.25);
    pushObsFrameBox(f, -14.60, -4.35, -14.38, 0.55, wRoof, wRoof + 1.25);
    // Safe perimeter merlon parapet colliders all around the rooftop (zero falls!)
    pushObsFrameBox(f, -15.05, -10.62, 15.05, -10.15, wRoof, wRoof + 1.35);
    pushObsFrameBox(f, -15.05, 1.15, 15.05, 1.62, wRoof, wRoof + 1.35);
    pushObsFrameBox(f, -15.05, -10.55, -14.55, 1.55, wRoof, wRoof + 1.35);
    pushObsFrameBox(f, 14.55, -10.55, 15.05, 1.55, wRoof, wRoof + 1.35);
    // Inlaid Marble & Brass SURYA-CHAKRA Solar Compass Rose on the Rooftop Observatory Terrace (u = 0, v = -4.5)!
    {
      const rp = f.pt(0, -4.5, wRoof + 0.02);
      addCyl(marbleB, rp[0], rp[1], rp[2], rp[2] + 0.05, 3.15, 3.15, 20, cMarbleWarm);
      addCyl(goldB, rp[0], rp[1], rp[2] + 0.04, rp[2] + 0.07, 2.75, 2.75, 20, cGold);
      addCyl(marbleB, rp[0], rp[1], rp[2] + 0.05, rp[2] + 0.08, 2.45, 2.45, 16, cMarble);
      addCyl(goldB, rp[0], rp[1], rp[2] + 0.06, rp[2] + 0.14, 0.55, 0.35, 12, cGold);
      // Sittable Rooftop Panorama Divan gazing West over Jharna/Private Lake & North toward Snowy Swiss Mountains!
      f.box(marbleB, 5.2, -6.2, wRoof + 0.02, 7.4, -5.4, wRoof + 0.38, cMarbleWarm);
      f.box(fabricB, 5.3, -6.12, wRoof + 0.38, 7.3, -5.48, wRoof + 0.50, cSaffron);
      pushObsFrameBox(f, 5.18, -6.22, 7.42, -5.38, wRoof, wRoof + 0.72);
      addSuryaSeat('seat-surya-rooftop', 'Surya Mahal Rooftop Observatory Panorama Seat',
        f.pt(6.3, -5.8, wRoof + 0.02), f.pt(6.3, -7.1, wRoof + 0.02), -Math.PI * 0.5, 'sofa', 0.48, 2);
    }

    // Crenellated rooftop merlons + STRUCTURALLY SEATED FLUTED WHITE-MARBLE LOTUS DOMES & CHHATRIS (every base centered on masonry drums!)
    for (let u = -14.6; u <= 14.6; u += 1.15) {
      f.box(sandB, u - 0.30, 1.35, 10.05, u + 0.30, 1.68, 10.58, cSandHoney);
      f.box(sandB, u - 0.30, -10.75, 10.05, u + 0.30, -10.42, 10.58, cJodhpurGold);
    }
    // Chamfered octagonal masonry tambour drum supporting Central Crown Dome squarely over East Pavilion (u=0, v=2.15)!
    {
      const dmP = f.pt(0, 2.15, 11.45);
      addCyl(sandB, dmP[0], dmP[1], dmP[2], dmP[2] + 0.42, 3.25, 3.05, 16, cSandDeep);
      addLotusDome(marbleB, goldB, dmP[0], dmP[1], dmP[2] + 0.40, 2.90, 3.45, cMarble, cGold, true);
    }
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(-12.5, 2.15, 10.60), 1.85, 2.35, cMarble, cSand, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(12.5, 2.15, 10.60), 1.85, 2.35, cMarble, cSand, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(-3.9, 2.20, 11.60), 1.08, 1.55, cMarble, cSand, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(3.9, 2.20, 11.60), 1.08, 1.55, cMarble, cSand, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(-12.7, 9.8, 7.40), 1.55, 1.95, cMarble, cSand, cGold, true);
    addChhatri(marbleB, goldB, lampGlowB, ...f.pt(0, -11.15, 10.78), 1.65, 2.25, cMarble, cJodhpurWarm, cGold, true);

    // Warm Jodhpuri courtyard, Jharna & palace interior point lights
    pointLights.push(
      { light: { pos: s2t(139.2, 26.0, z0 + 4.4), color: 0xffc66e, distance: 38, decay: 1.45, intensity: 0 }, role: 'palace' },
      { light: { pos: s2t(124.0, 2.0, z0 + 3.8), color: 0xffc468, distance: 36, decay: 1.45, intensity: 0 }, role: 'palace' },
      { light: { pos: s2t(150.0, 26.0, z0 + 3.0), color: 0xffcb78, distance: 34, decay: 1.45, intensity: 0 }, role: 'palace' },
    );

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
    // Physically-based Thin-Film Optical Reflecting Water over the Black-and-White Chevron Marble Floor!
    //   - Lets the crisp monochrome Leela marble chevron shine vividly through
    //   - Multi-directional breeze capillary micro-ripples + concentric wave rings around the 4 Deepstambh pillars
    //   - True Schlick Fresnel grazing reflections of twilight sky & 4 flickering golden oil-lamp reflection columns!
    const filmGeo = new THREE.PlaneGeometry(pw - 0.06, pd - 0.06);
    filmGeo.rotateX(-Math.PI / 2);
    geometries.push(filmGeo);
    const filmMat = new THREE.ShaderMaterial({
      uniforms: {
        ...heritageWaterUniforms,
        uPoolCenterXZ: { value: new THREE.Vector2(pc[0], -pc[1]) },
      },
      vertexShader: /* glsl */`
varying vec2 vUv;
varying vec3 vWP;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
      fragmentShader: /* glsl */`
precision highp float;
uniform float uTime;
uniform vec2 uWindDir;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uSunIntensity;
uniform float uCitySnow;
uniform float uDayLift;
uniform float uWarmGlow;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec2 uPoolCenterXZ;
varying vec2 vUv;
varying vec3 vWP;

void main() {
  float frz = smoothstep(0.42, 0.86, uCitySnow);
  float spd = 1.0 - frz * 0.97;
  float t = uTime * spd;
  vec2 pW = vWP.xz;
  vec2 pRel = pW - uPoolCenterXZ;
  vec2 wd = normalize(uWindDir + vec2(1e-4));
  float w1 = sin(dot(pW, wd) * 3.8 - t * 2.0 + sin(pW.y * 1.4) * 0.6);
  float w2 = cos(dot(pW, vec2(-wd.y, wd.x)) * 5.6 + t * 1.5);
  vec2 grad = vec2(w1 * 0.024 + w2 * 0.015, w2 * 0.022 - w1 * 0.014);

  // World-space concentric capillary rings & golden flickering flame reflections around the 4 corner Deepstambh pillars!
  float lampRefl = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 lp = vec2(i < 2 ? -4.8 : 4.8, (i == 0 || i == 2) ? 4.4 : -4.4);
    vec2 dp = pRel - lp;
    float d = length(dp);
    grad += (dp / max(0.45, d)) * cos(d * 13.0 - t * 3.2 + float(i) * 1.7) * exp(-d * 0.65) * 0.025;
    float streak = exp(-dp.x * dp.x * 0.55) * exp(-dp.y * dp.y * 0.14) + exp(-d * d * 0.35) * 0.55;
    float ripSp = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(d * 18.0 - t * 4.0 + grad.y * 30.0), 2.0);
    lampRefl += streak * ripSp;
  }
  grad *= (1.0 - frz * 0.92);
  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
  vec3 V = normalize(cameraPosition - vWP);
  vec3 L = normalize(uSunDir);
  float ndv = max(dot(N, V), 0.035);
  float fres = 0.0204 + (1.0 - 0.0204) * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N);
  vec3 skyRefl = mix(uSkyHorizon * 0.80, uSkyZenith, pow(clamp(R.y, 0.0, 1.0), 0.48));
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 120.0) * 0.58 * uSunIntensity * uDayLift;
  float caust = pow(clamp(0.5 + 0.30 * w1 + 0.20 * w2, 0.0, 1.0), 3.0);

  vec3 waterTint = mix(vec3(0.014, 0.042, 0.068), vec3(0.08, 0.26, 0.28), uDayLift);
  vec3 reflCol = skyRefl * mix(0.85, 1.0, uDayLift) + vec3(1.56, 0.88, 0.22) * lampRefl * uWarmGlow * 0.58;
  vec3 col = mix(waterTint, reflCol, clamp(fres * 1.35, 0.14, 0.92)) + uSunCol * (spec + caust * 0.08 * uDayLift);
  float alpha = clamp(mix(0.28, 0.82, fres) + clamp(lampRefl * uWarmGlow * 0.26, 0.0, 0.42), 0.24, 0.86);

  if (frz > 0.01) {
    vec3 iceCol = vec3(0.70, 0.79, 0.85) * mix(0.26, 0.95, uDayLift);
    col = mix(col, iceCol, frz);
    alpha = mix(alpha, 0.84, frz);
  }
  gl_FragColor = vec4(col, alpha);
}`,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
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
      for (const [tz, tr] of [[1.55, 0.44], [2.05, 0.38], [2.55, 0.34]]) {
        addCyl(darkStoneB, lx, ly, z0 + tz, z0 + tz + 0.12, tr, tr * 0.72, 8, cGraniteLt);
        for (let b = 0; b < 4; b++) {
          const ba = (b / 4) * Math.PI * 2;
          addSphere(lampGlowB, lx + Math.cos(ba) * tr * 0.88, ly + Math.sin(ba) * tr * 0.88, z0 + tz + 0.18, 0.08, 0.08, 0.11, 6, 4, cFlame);
        }
      }
      addCyl(goldB, lx, ly, z0 + 2.65, z0 + 2.92, 0.22, 0.36, 10, cGold);
      addSphere(lampGlowB, lx, ly, z0 + 3.08, 0.20, 0.20, 0.28, 8, 6, cFlame);
    }

    // ---- Sculpted 3-Tier Carved Makrana Marble Lotus & Cast-Bronze Makara Courtyard Fountain (zero raw spheres!) ----
    const ef = lp.elephantFountain || [162.5, 11.5];
    const ex = ef[0] + 1.2, ey = ef[1] + 2.4;
    addCyl(marbleB, ex, ey, z0 + 0.16, z0 + 0.52, 2.88, 2.98, 20, cMarble);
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
    // Tiered octagonal carved Makrana marble Lotus Pedestal, 2 scalloped fountain bowls, gilded Kalash finial & 4 Makara spouts!
    addCyl(marbleB, ex, ey, z0 + 0.48, z0 + 1.05, 1.08, 0.86, 12, cMarbleWarm);
    addCyl(marbleB, ex, ey, z0 + 1.05, z0 + 1.68, 0.56, 0.38, 12, cMarble);
    addCyl(marbleB, ex, ey, z0 + 1.62, z0 + 1.92, 0.46, 1.24, 16, cMarble);
    addChannelWaterDisc(ex, ey, z0 + 1.925, 1.06, 14);
    addCyl(marbleB, ex, ey, z0 + 1.90, z0 + 2.52, 0.30, 0.20, 12, cMarbleWarm);
    addCyl(marbleB, ex, ey, z0 + 2.46, z0 + 2.68, 0.24, 0.72, 12, cMarble);
    addCyl(goldB, ex, ey, z0 + 2.68, z0 + 3.05, 0.20, 0.08, 10, cGold);
    addSphere(goldB, ex, ey, z0 + 3.12, 0.14, 0.14, 0.18, 10, 6, cGold);
    addVerticalPlume(ex, ey, z0 + 3.22, 0.84, 0.036, 0.13);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.65;
      const sx = ex + Math.cos(a) * 0.64, sy = ey + Math.sin(a) * 0.64;
      addCyl(goldB, sx, sy, z0 + 2.48, z0 + 2.66, 0.11, 0.07, 8, cGold);
      addArchingJet(
        [ex + Math.cos(a) * 0.72, ey + Math.sin(a) * 0.72, z0 + 2.60],
        [ex + Math.cos(a) * 1.98, ey + Math.sin(a) * 1.98, z0 + 0.61],
        0.54, 0.036, 0.48, true,
      );
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.25;
      addArchingJet(
        [ex + Math.cos(a) * 1.12, ey + Math.sin(a) * 1.12, z0 + 1.90],
        [ex + Math.cos(a) * 1.72, ey + Math.sin(a) * 1.72, z0 + 0.61],
        0.26, 0.024, 0.34, true,
      );
    }

    // Royal Canary palms framing Surya Mahal lakeside terrace & outer Jharna flanks
    for (const [px, py] of [[159, 41], [176, 41], [150, 9], [182, 36], [182, 15], [88.5, 7.5], [119.5, -13.8]]) {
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

    // C. 4 Winter-Special Alpine Wooden Luxury Cottages (hand-laid stone plinth, honey-larch timber gallery,
    //    diagonal knee-braces, turned-baluster wrap-around balconies, multi-pane alpine sash windows & purlin eaves!)
    const cCedarRich = rgb('#9c6e44');
    const cCedarWarm = rgb('#b4865a');
    const cTimberDeep = rgb('#5d412d');
    const cAlpineSlate = rgb('#4a525c');
    const cShingleWarm = rgb('#6c5646');
    const cWhiteTrim = rgb('#ede7dc');
    const cPineShut = rgb('#476252');
    for (let chIdx = 0; chIdx < (aare.chalets || []).length; chIdx++) {
      const ch = aare.chalets[chIdx];
      const useSlateRoof = chIdx % 2 === 0;
      const gz = sampler.landHeight(ch.pos[0], ch.pos[1]);
      const f = new Frame2D(ch.pos[0], ch.pos[1], gz, ch.yaw || 0);
      const hw = ch.size[0] * 0.5, hd = ch.size[1] * 0.5;
      // Hand-laid river-stone alpine plinth base + warm pale-plaster ground storey
      f.box(darkStoneB, -hw - 0.16, -hd - 0.16, -0.55, hw + 0.16, hd + 0.16, 0.72, cGraniteLt, 1.8, 0.80);
      f.box(marbleB, -hw - 0.20, -hd - 0.20, 0.68, hw + 0.20, hd + 0.20, 0.80, cMarbleBase);
      f.box(marbleB, -hw, -hd, 0.78, hw, hd, 2.95, cMarbleWarm, 2.4, 0.88);
      // Warm honey-larch timber upper storey + loft gable wall + projecting log corner quoins!
      f.box(woodB, -hw - 0.14, -hd - 0.14, 2.95, hw + 0.14, hd + 0.14, 5.88, useSlateRoof ? cCedarRich : cCedarWarm, 1.9, 0.88);
      f.gableWall(woodB, -hw - 0.14, -hd - 0.14, hd + 0.14, 5.85, 8.85, false, useSlateRoof ? cCedarRich : cCedarWarm);
      f.gableWall(woodB, hw + 0.14, -hd - 0.14, hd + 0.14, 5.85, 8.85, true, useSlateRoof ? cCedarRich : cCedarWarm);
      // Architectural timber corner posts, horizontal belt beam & vertical board-and-batten ribs
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          f.box(woodB, sx * (hw + 0.14) - 0.16, sy * (hd + 0.14) - 0.16, 2.92, sx * (hw + 0.14) + 0.16, sy * (hd + 0.14) + 0.16, 5.95, cTimberDeep);
        }
      }
      f.box(woodB, -hw - 0.24, -hd - 0.24, 5.76, hw + 0.24, hd + 0.24, 5.98, cTimberDeep);
      // Dramatic 1.75 m deeply overhanging Alpine gable roof + exposed timber purlin tails & diagonal knee-braces!
      f.gableRoof(roofB, -hw - 1.78, hw + 1.78, -hd - 1.65, hd + 1.65, 5.20, 9.05, useSlateRoof ? cAlpineSlate : cShingleWarm, 1.6);
      // Exposed timber purlins & carved ridge beam peeking cleanly beyond both gable ends
      for (const [pv, pz] of [[-hd - 0.6, 5.82], [-hd * 0.45, 7.12], [0, 8.68], [hd * 0.45, 7.12], [hd + 0.6, 5.82]]) {
        f.box(woodB, -hw - 1.88, pv - 0.11, pz - 0.12, hw + 1.88, pv + 0.11, pz + 0.12, cTimberDeep);
      }
      // Sculpted alpine attic dormer gable window on the river-facing front (-V) slope
      f.box(woodB, -1.25, -hd * 0.92, 5.95, 1.25, -hd * 0.12, 7.72, cCedarWarm);
      f.gableRoof(roofB, -1.55, 1.55, -hd * 1.16, -hd * 0.05, 7.58, 8.48, useSlateRoof ? cAlpineSlate : cShingleWarm, 1.4);
      f.box(marbleB, -0.76, -hd * 0.94, 6.24, 0.76, -hd * 0.88, 7.42, cWhiteTrim);
      addWindowPanel(f, -0.64, 0.64, -hd * 0.96, 6.32, 7.34, false, cWinAmber);
      f.box(woodB, -0.028, -hd * 0.99, 6.30, 0.028, -hd * 0.93, 7.36, cWhiteTrim);
      f.box(woodB, -0.64, -hd * 0.99, 6.80, 0.64, -hd * 0.93, 6.85, cWhiteTrim);
      // Tapered hand-laid river-stone fireplace chimney with slab stone cap
      f.box(darkStoneB, hw * 0.34, -hd * 0.24, 6.2, hw * 0.34 + 0.88, -hd * 0.24 + 0.88, 9.85, cGraniteLt);
      f.box(marbleB, hw * 0.28, -hd * 0.30, 9.82, hw * 0.34 + 0.94, -hd * 0.24 + 0.94, 9.98, cMarbleBase);

      // Ground-floor recessed oak cottage entry porch on river-facing front (-V)
      f.box(darkStoneB, -1.22, -hd - 1.15, 0.0, 1.22, -hd + 0.04, 0.74, cGraniteLt);
      f.box(woodB, -0.58, -hd - 0.06, 0.74, 0.58, -hd + 0.04, 2.52, cTimberDeep);
      f.box(goldB, 0.32, -hd - 0.10, 1.52, 0.40, -hd - 0.04, 1.68, cGold);
      for (const pu of [-1.05, 1.05]) {
        f.box(woodB, pu - 0.09, -hd - 1.04, 0.74, pu + 0.09, -hd - 0.86, 2.86, cTimberDeep);
      }
      const lpPorch = f.pt(0, -hd - 0.62, 2.66);
      addSphere(lampGlowB, lpPorch[0], lpPorch[1], lpPorch[2], 0.10, 0.10, 0.12, 6, 4, cFlame);

      // Wrap-around carved wooden chalet balconies supported by diagonal knee braces + turned vertical balusters!
      for (const vs of [-1, 1]) {
        const bv0 = vs > 0 ? hd : -hd - 1.55;
        const bv1 = vs > 0 ? hd + 1.55 : -hd;
        const railV = vs > 0 ? hd + 1.46 : -hd - 1.46;
        // Balcony floor deck + fascia beam + diagonal timber knee-braces supporting balcony & roof eaves
        f.box(woodB, -hw - 0.38, bv0, 2.76, hw + 0.38, bv1, 2.98, cTimberDeep);
        for (let bu = -hw + 0.6; bu <= hw - 0.6; bu += 2.6) {
          addBeam(woodB, f.pt(bu, vs * hd, 2.02), f.pt(bu, railV, 2.82), 0.068, cTimberDeep, 5);
          addBeam(woodB, f.pt(bu, vs * (hd + 0.12), 4.92), f.pt(bu, railV + vs * 0.14, 5.78), 0.065, cTimberDeep, 5);
        }
        // Open carved chalet balustrade: top handrail, bottom rail, corner newels & vertical turned slats (zero solid brown box!)
        f.box(woodB, -hw - 0.38, railV - 0.06, 3.84, hw + 0.38, railV + 0.06, 3.94, cTimberDeep);
        f.box(woodB, -hw - 0.38, railV - 0.05, 3.04, hw + 0.38, railV + 0.05, 3.12, cTimberDeep);
        for (let su = -hw - 0.30; su <= hw + 0.30; su += 0.24) {
          const isPost = Math.abs(su) > hw + 0.10 || Math.abs(su % 2.4) < 0.14;
          const halfT = isPost ? 0.055 : 0.026;
          f.box(woodB, su - halfT, railV - 0.035, 3.08, su + halfT, railV + 0.035, 3.86, isPost ? cTimberDeep : cCedarWarm);
        }
        // Recessed multi-pane alpine casement windows w/ crisp white muntins, shutters & compact alpine flower boxes
        for (let u = -hw + 1.35; u <= hw - 1.35; u += 2.55) {
          const skipGroundDoor = vs < 0 && Math.abs(u) < 1.25;
          if (!skipGroundDoor) {
            f.box(marbleB, u - 0.68, vs * (hd + 0.02) - 0.06, 1.05, u + 0.68, vs * (hd + 0.02) + 0.06, 2.34, cWhiteTrim);
            addWindowPanel(f, u - 0.56, u + 0.56, vs * (hd + 0.085), 1.12, 2.26, vs > 0, cWinAmber);
            // Crisp white 4-pane alpine muntin crossbars break up flat orange glow!
            f.box(marbleB, u - 0.025, vs * (hd + 0.105) - 0.02, 1.12, u + 0.025, vs * (hd + 0.105) + 0.02, 2.26, cWhiteTrim);
            f.box(marbleB, u - 0.56, vs * (hd + 0.105) - 0.02, 1.66, u + 0.56, vs * (hd + 0.105) + 0.02, 1.71, cWhiteTrim);
            for (const ss of [-0.88, 0.88]) {
              f.box(woodB, u + ss - 0.18, vs * (hd + 0.05) - 0.04, 1.10, u + ss + 0.18, vs * (hd + 0.05) + 0.04, 2.28, cPineShut);
            }
          }
          // Upper-floor chalet multi-pane timber window
          f.box(marbleB, u - 0.66, vs * (hd + 0.16) - 0.05, 3.88, u + 0.66, vs * (hd + 0.16) + 0.05, 5.14, cWhiteTrim);
          addWindowPanel(f, u - 0.54, u + 0.54, vs * (hd + 0.225), 3.96, 5.06, vs > 0, cWinAmber);
          f.box(marbleB, u - 0.025, vs * (hd + 0.245) - 0.02, 3.96, u + 0.025, vs * (hd + 0.245) + 0.02, 5.06, cWhiteTrim);
          f.box(marbleB, u - 0.54, vs * (hd + 0.245) - 0.02, 4.48, u + 0.54, vs * (hd + 0.245) + 0.02, 4.53, cWhiteTrim);
          // Slim wooden planter trough with feathered alpha-tested alpine flower sprays (zero sphere balls!)
          f.box(woodB, u - 0.56, railV + vs * 0.14 - 0.12, 3.68, u + 0.56, railV + vs * 0.14 + 0.12, 3.88, cTimberDeep);
          for (let fl = -1; fl <= 1; fl++) {
            const fu = u + fl * 0.32;
            const gp = f.pt(fu, railV + vs * 0.16, 3.86);
            const flCol = (Math.abs(Math.round(u)) + fl) % 3 === 0 ? rgb('#d85a7a') : (fl === 0 ? cWhiteTrim : rgb('#b83442'));
            addCrossedCard(chaletFlowerB, gp[0], gp[1], gp[2], 0.34, 0.32, (fl + 2) * 0.9, flCol, 0.22, false);
          }
        }
      }
      // Side gable windows (+U / -U)
      for (const us of [-1, 1]) {
        const wx = us * (hw + 0.14);
        for (const v of [-hd * 0.36, hd * 0.36]) {
          f.box(marbleB, wx - 0.04, v - 0.52, 3.96, wx + 0.04, v + 0.52, 5.04, cWhiteTrim);
          f.box(winGlowB, wx - 0.06, v - 0.44, 4.02, wx + 0.06, v + 0.44, 4.98, cWinAmber);
          f.box(marbleB, wx - 0.08, v - 0.02, 4.02, wx + 0.08, v + 0.02, 4.98, cWhiteTrim);
          f.box(marbleB, wx - 0.08, v - 0.44, 4.48, wx + 0.08, v + 0.44, 4.52, cWhiteTrim);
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
      [[104.0, -24.2], [116.5, -24.5]],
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

    // C. Lugano Sculpted Stone Monument nestled cleanly in the lakeside lawn (completely clear of walking lane!)
    if (lug.monument) {
      const [mx, my] = lug.monument.pos;
      const mz = sampler.landHeight(mx, my);
      // Sleek carved octagonal limestone curb & boulder sculpture plinth (replaces bulky sidewalk-intruding slab!)
      addCyl(marbleB, mx, my, mz - 0.05, mz + 0.22, 1.55, 1.48, 12, cMarbleBase);
      addCraggyRock(koiRockB, mx, my, mz + 0.72, 0.96, 0.84, 0.72, 22.4, cGraniteLt);
      addCraggyRock(koiRockB, mx - 0.36, my + 0.16, mz + 0.44, 0.58, 0.52, 0.46, 25.1, cGraniteMoss);
      // Graceful neoclassical marble sculpture atop alpine granite plinth
      addCyl(marbleB, mx, my, mz + 1.32, mz + 1.54, 0.38, 0.34, 10, cMarbleWarm);
      addCyl(marbleB, mx, my, mz + 1.54, mz + 2.58, 0.22, 0.17, 10, cMarble);
      addSphere(marbleB, mx, my, mz + 2.78, 0.18, 0.17, 0.22, 8, 6, cMarble);
      // Solid collision for Lugano monument plinth + circular curb
      const mf = new Frame2D(mx, my, mz, 0);
      pushObsFrameBox(mf, -1.58, -1.58, 1.58, 1.58, -0.05, 1.65, true);
      heritageObstacles.push({ kind: 'circle', cx: mx, cy: my, r: 1.62, label: 'lugano-monument' });
      // Replace cartoon 3-ball snowman topiaries with curated realistic botanical flowering shrubs & compact sakura!
      heritagePlants.push(
        { species: 'variegated_bush', x: mx - 3.6, y: my + 0.6, z: sampler.landHeight(mx - 3.6, my + 0.6), scale: 0.76 },
        { species: 'shrub_flowering', x: mx + 3.4, y: my + 0.4, z: sampler.landHeight(mx + 3.4, my + 0.4), scale: 0.74 },
        { species: 'sakura_blossom', x: -115.2, y: -12.8, z: sampler.landHeight(-115.2, -12.8), scale: 0.64 },
      );
    }

    // D. 6 Delicate Spring Dutch Tulip & Botanical Lawn Border Beds (tucked beside the promenade — NEVER blocking it!)
    // Natural fine-scale stems, slender arching strap leaves & delicate cupped goblets (zero plastic wine-bottles!)
    const tulipPalette = [
      rgb('#b82d42'), // deep Dutch burgundy-crimson
      rgb('#dc6b88'), // soft blush rose
      rgb('#ece4d4'), // warm cream ivory
      rgb('#e29a62'), // soft apricot tulip
      rgb('#e4c878'), // pale buttercup tulip
      rgb('#c44d76'), // antique damask pink
    ];
    const cStemA = rgb('#2c5c30');
    const cStemB = rgb('#3b723b');
    for (const bed of lug.tulipBeds || []) {
      const bz = sampler.landHeight(bed.pos[0], bed.pos[1]);
      const bf = new Frame2D(bed.pos[0], bed.pos[1], bz, bed.yaw || 0);
      const hw = bed.w * 0.5, hd = bed.d * 0.5;
      // Low refined beveled honed-limestone garden border edging with recessed rich dark humus soil cleanly exposed!
      bf.box(marbleB, -hw - 0.14, -hd - 0.14, -0.06, hw + 0.14, hd + 0.14, 0.15, cMarbleBase, 1.8);
      // 4 perimeter honed-limestone coping border curbs framing the exposed dark garden earth
      bf.box(marbleB, -hw - 0.16, -hd - 0.16, 0.14, hw + 0.16, -hd + 0.02, 0.185, cMarbleWarm, 1.8);
      bf.box(marbleB, -hw - 0.16, hd - 0.02, 0.14, hw + 0.16, hd + 0.16, 0.185, cMarbleWarm, 1.8);
      bf.box(marbleB, -hw - 0.16, -hd + 0.02, 0.14, -hw + 0.02, hd - 0.02, 0.185, cMarbleWarm, 1.8);
      bf.box(marbleB, hw - 0.02, -hd + 0.02, 0.14, hw + 0.16, hd - 0.02, 0.185, cMarbleWarm, 1.8);
      bf.box(darkStoneB, -hw + 0.01, -hd + 0.01, 0.12, hw - 0.01, hd - 0.01, 0.172, rgb('#403326')); // Rich dark garden humus cleanly visible!
      // Solid flowerbed collision box (top +0.48 > landZ + 0.34) keeps Activa & boat landings off the flowers
      pushObsFrameBox(bf, -hw - 0.14, -hd - 0.14, hw + 0.14, hd + 0.14, -0.05, 0.48, true);
      heritageObstacles.push({
        kind: 'obb',
        cx: bed.pos[0],
        cy: bed.pos[1],
        hx: hw + 0.16,
        hy: hd + 0.16,
        yaw: bed.yaw || 0,
        label: 'lugano-tulip-bed',
      });
      // Organic clustered spring tulip drifts (irregular natural density, slender arching blades & delicate goblet cups!)
      const nClumps = Math.max(22, Math.round(bed.w * bed.d * 4.4));
      for (let cl = 0; cl < nClumps; cl++) {
        const cu = (rnd() - 0.5) * (bed.w - 0.42);
        const cv = (rnd() - 0.5) * (bed.d - 0.36);
        const bandIdx = Math.floor(((cu + hw) / Math.max(1, bed.w)) * 4 + rnd() * 0.7) % tulipPalette.length;
        const bandCol = tulipPalette[bandIdx];
        const stemsInClump = 2 + (cl % 2);
        for (let k = 0; k < stemsInClump; k++) {
          const u = cu + (rnd() - 0.5) * 0.22;
          const v = cv + (rnd() - 0.5) * 0.20;
          if (Math.abs(u) > hw - 0.12 || Math.abs(v) > hd - 0.12) continue;
          const sh = 0.20 + rnd() * 0.15;
          const cupH = 0.072 + rnd() * 0.018;
          const leanU = (rnd() - 0.5) * 0.045;
          const leanV = (rnd() - 0.5) * 0.045;
          const p0 = bf.pt(u, v, 0.14);
          const pTop = bf.pt(u + leanU, v + leanV, 0.14 + sh);
          const totalH = sh + cupH;
          const s0 = tulipStemB.pos.length / 3;
          // Slender curving botanical stem (r = 0.0075 m)
          addBeam(tulipStemB, p0, pTop, 0.0075, cStemA, 4);
          // 2 delicate pointed arching tulip strap leaves sprouting cleanly from stem base!
          for (let lf = 0; lf < 2; lf++) {
            const la = rnd() * Math.PI * 2;
            const lx = Math.cos(la), ly = Math.sin(la);
            const sx = -ly * 0.022, sy = lx * 0.022;
            const lh = sh * (0.62 + rnd() * 0.25);
            const lReach = 0.055 + rnd() * 0.038;
            const bA = [p0[0] - sx, p0[1] - sy, p0[2] + 0.01];
            const bB = [p0[0] + sx, p0[1] + sy, p0[2] + 0.01];
            const tip = [p0[0] + lx * lReach, p0[1] + ly * lReach, p0[2] + lh];
            const mid = [p0[0] + lx * lReach * 0.52, p0[1] + ly * lReach * 0.52, p0[2] + lh * 0.62];
            const mA = [mid[0] - sx * 1.15, mid[1] - sy * 1.15, mid[2]];
            const mB = [mid[0] + sx * 1.15, mid[1] + sy * 1.15, mid[2]];
            pushQuad(tulipStemB, bA, bB, mB, mA, [lx, ly, 0.45], [0, 0], [1, 0], [1, 0.5], [0, 0.5], cStemB);
            pushQuad(tulipStemB, bB, bA, mA, mB, [-lx, -ly, 0.45], [0, 0], [1, 0], [1, 0.5], [0, 0.5], cStemA);
            pushTri(tulipStemB, mA, mB, tip, [lx, ly, 0.55], [0, 0.5], [1, 0.5], [0.5, 1], cStemB);
            pushTri(tulipStemB, mB, mA, tip, [-lx, -ly, 0.55], [0, 0.5], [1, 0.5], [0.5, 1], cStemA);
          }
          const s1 = tulipStemB.pos.length / 3;
          for (let vi = s0; vi < s1; vi++) {
            tulipStemB.uv[vi * 2 + 1] = Math.max(0, Math.min(1, (tulipStemB.pos[vi * 3 + 1] - p0[2]) / totalH));
          }
          // Delicate two-stage closed-goblet Dutch tulip cup (slim base -> rounded belly -> gently tapered petal rim!)
          const c0 = tulipCupB.pos.length / 3;
          const zMid = pTop[2] + cupH * 0.54;
          addCyl(tulipCupB, pTop[0], pTop[1], pTop[2] - 0.008, zMid, 0.011, 0.032, 6, bandCol);
          addCyl(tulipCupB, pTop[0], pTop[1], zMid, pTop[2] + cupH, 0.032, 0.025, 6, bandCol);
          const c1 = tulipCupB.pos.length / 3;
          for (let vi = c0; vi < c1; vi++) {
            tulipCupB.uv[vi * 2 + 1] = Math.max(0, Math.min(1, (tulipCupB.pos[vi * 3 + 1] - p0[2]) / totalH));
          }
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
      addCraggyRock(koiRockB, rx, ry, rz, sx, sy, sz, seed, rc, wz);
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
    addCraggyRock(koiRockB, lx, ly, lz - 0.45, 1.48, 1.32, 0.75, 14.2, cGraniteMoss, wz);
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

  // ---- Build & Attach All Batched Heritage Meshes (procedural Makrana marble, Jaisalmer sandstone, Pietra Dura & recessed windows!) ----
  const stoneTex = getNeutralTex(viewer, 'stone');
  const marblePBR = getHeritageMarbleTex() || stoneTex;
  const sandPBR = getHeritageSandstoneTex() || stoneTex;
  const pietraPBR = getPietraDuraTex() || marblePBR;
  const winTex = makeHeritageWindowTex();
  const jaliTex = makeJaliLatticeTex();
  const sheeshTex = makeSheeshMahalTex();
  if (jaliTex) materials.push(jaliTex);
  if (sheeshTex) materials.push(sheeshTex);

  const woodTex = getNeutralTex(viewer, 'wood');
  // Recessed scalloped arched windows: deep muted chamber glass in daylight -> warm glowing golden interior at golden/dusk/Diwali!
  const winMat = new THREE.MeshStandardMaterial({
    color: '#465058', map: winTex || null,
    emissive: new THREE.Color('#ffbe5e'), emissiveMap: winTex || null,
    emissiveIntensity: 0.10, roughness: 0.14, metalness: 0.26, envMapIntensity: 1.55,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    vertexColors: true, color: '#fff8e4', emissive: new THREE.Color('#ffbe4a'),
    emissiveIntensity: 1.2, roughness: 0.15,
  });
  const sheeshMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: sheeshTex, color: '#e6c57a', emissive: new THREE.Color('#c88628'),
    emissiveMap: sheeshTex || null,
    emissiveIntensity: 0.24, roughness: 0.24, metalness: 0.70, envMapIntensity: 1.85,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    vertexColors: true, color: '#ffffff',
    map: marblePBR?.map || null, normalMap: marblePBR?.normalMap || null, roughnessMap: marblePBR?.roughnessMap || null,
    normalScale: new THREE.Vector2(0.22, 0.22), roughness: 1.0, metalness: 0.0,
    envMapIntensity: 0.88,
  });
  const pietraDuraMat = new THREE.MeshStandardMaterial({
    vertexColors: true, color: '#ffffff',
    map: pietraPBR?.map || null, normalMap: pietraPBR?.normalMap || null, roughnessMap: pietraPBR?.roughnessMap || null,
    normalScale: new THREE.Vector2(0.20, 0.20), roughness: 1.0, metalness: 0.0,
    envMapIntensity: 0.94,
  });
  const sandMat = new THREE.MeshStandardMaterial({
    vertexColors: true, color: '#ffffff',
    map: sandPBR?.map || null, normalMap: sandPBR?.normalMap || null, roughnessMap: sandPBR?.roughnessMap || null,
    normalScale: new THREE.Vector2(0.42, 0.42), roughness: 1.0, metalness: 0.0, envMapIntensity: 0.82,
  });
  const granMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.65, 0.65), roughness: 0.84, metalness: 0.0,
  });
  const koiRockMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
    roughnessMap: stoneTex?.roughnessMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85), roughness: 0.78, metalness: 0.0,
  });
  patchGraniteRock(koiRockMat, { mossStrength: 0.64, relief: 0.36 });
  if (sharedUniforms) {
    patchShorelineWetBand(marbleMat, sharedUniforms, { algaeStrength: 0.32 });
    patchShorelineWetBand(sandMat, sharedUniforms, { algaeStrength: 0.46 });
    patchShorelineWetBand(granMat, sharedUniforms, { algaeStrength: 0.50 });
    patchShorelineWetBand(koiRockMat, sharedUniforms, { algaeStrength: 0.58, maxRise: 0.68, waterZ: koi?.waterZ ?? 0.28 });
    patchStaggeredWindows(winMat, sharedUniforms);
  }

  const tulipStemMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.68, emissive: new THREE.Color('#000000'), emissiveIntensity: 0.0,
  });
  const tulipCupMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.42, envMapIntensity: 1.05, emissive: new THREE.Color('#000000'), emissiveIntensity: 0.0,
  });
  if (sharedUniforms) {
    patchBotanicalCard(tulipStemMat, sharedUniforms, { translucency: 0.24, swayAmp: 0.025 });
    patchBotanicalCard(tulipCupMat, sharedUniforms, { translucency: 0.38, swayAmp: 0.025 });
  }
  const chaletFlTex = makeFlowerSprayCardTex();
  if (chaletFlTex) materials.push(chaletFlTex);
  const chaletFlowerMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: chaletFlTex || null,
    alphaTest: chaletFlTex ? 0.34 : 0.0,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.0,
  });
  if (sharedUniforms) patchBotanicalCard(chaletFlowerMat, sharedUniforms, { translucency: 0.42, swayAmp: 0.024 });

  // 1-Draw-Call Physically-Based Rayleigh-Plateau Ballistic Fountain Jet Shader (Raj Niwas + Surya Mahal!)
  const jetMat = new THREE.ShaderMaterial({
    uniforms: heritageWaterUniforms,
    vertexShader: /* glsl */`
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform float uCitySnow;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNor;
void main() {
  vUv = uv;
  vec3 pos = position;
  float s = clamp(uv.y, 0.0, 1.0);
  float fluid = 1.0 - smoothstep(0.45, 0.85, uCitySnow);
  // Real quadratic wind drift + subtle Rayleigh-Plateau capillary oscillation along stream!
  float flutter = sin(uTime * 13.5 - s * 16.0 + pos.x * 2.3 + pos.z * 2.1) * 0.012 * s * fluid;
  vec2 wd = normalize(uWindDir + vec2(1e-4));
  float drift = 0.095 * uWindStrength * s * s * fluid;
  pos.x += wd.x * drift + flutter;
  pos.z += wd.y * drift - flutter * 0.7;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNor = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */`
precision highp float;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uSunIntensity;
uniform float uCitySnow;
uniform float uDayLift;
uniform float uWarmGlow;
uniform vec3 uSkyHorizon;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNor;
float _jh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float _jn(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(_jh(i), _jh(i + vec2(1.0, 0.0)), f.x), mix(_jh(i + vec2(0.0, 1.0)), _jh(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float s = clamp(vUv.y, 0.0, 1.0);
  float across = abs(vUv.x - 0.5) * 2.0;
  float freeze = smoothstep(0.42, 0.86, uCitySnow);
  float spd = 1.0 - freeze * 0.97;
  // Gravity-accelerated downward velocity stretches water filaments & triggers Rayleigh-Plateau droplet breakup!
  float flowV = vUv.y * (4.4 + 3.2 * s) - uTime * (5.2 + 2.8 * s) * spd;
  float n1 = _jn(vec2(vUv.x * 5.2, flowV * 2.6));
  float n2 = _jn(vec2(vUv.x * 13.0 + 3.1, flowV * 6.4));
  float n3 = _jn(vec2(vUv.x * 26.0 - 1.7, flowV * 12.0));
  // Laminar crystal core near nozzle (s < 0.25) -> helical ligaments -> glistening micro-droplet beads (s > 0.65)!
  float laminar = 1.0 - smoothstep(0.12, 0.45, s);
  float droplets = smoothstep(0.36, 0.88, n2 * 0.52 + n3 * 0.48);
  float coreMask = smoothstep(1.0, mix(0.14, 0.48, s), across + (n1 - 0.5) * (0.20 + 0.48 * s));
  float breakup = mix(0.95, 0.32 + 0.68 * droplets, smoothstep(0.22, 0.92, s));
  float endFade = smoothstep(0.0, 0.035, s) * (1.0 - smoothstep(0.93, 1.0, s));
  float alpha = coreMask * breakup * endFade * mix(mix(0.56, 0.84, droplets * 0.65 + laminar * 0.35), 0.72, freeze);
  if (alpha < 0.025) discard;

  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(vWorldNor);
  vec3 L = normalize(uSunDir);
  float fres = 0.04 + 0.90 * pow(1.0 - abs(dot(N, V)), 2.8);
  float backLit = pow(max(dot(-V, L), 0.0), 3.4) * 0.62;
  float sparkle = pow(max(0.0, n3 * droplets), 2.4) * (0.35 + 0.65 * s);
  float aerate = clamp(0.24 + 0.56 * s + 0.30 * droplets + freeze * 0.35, 0.0, 1.0);

  // Physically dual-lit crystal water: crisp sunlit sky & silver-aqua in day -> warm 2400K glowing palace-lit crystal at twilight/Diwali!
  vec3 waterTint = mix(vec3(0.46, 0.68, 0.74), vec3(0.90, 0.94, 0.96), aerate);
  vec3 baseCol = mix(waterTint, vec3(0.78, 0.88, 0.95), freeze);
  vec3 dayLit = baseCol * (0.34 + 0.68 * uSunIntensity * max(0.12, L.y + 0.25)) + uSunCol * (backLit + fres * 0.48 + sparkle * 0.55) * uSunIntensity;
  vec3 nightCool = baseCol * mix(vec3(0.08, 0.12, 0.18), uSkyHorizon * 0.42, 0.5);
  vec3 warmBacklight = vec3(1.22, 0.78, 0.30) * (0.28 + 0.64 * fres + 0.88 * sparkle) * uWarmGlow;
  vec3 lit = mix(nightCool + warmBacklight, dayLit + warmBacklight * 0.18, uDayLift);
  gl_FragColor = vec4(min(lit, vec3(1.18)), clamp(alpha, 0.0, 0.90));
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  materials.push(jetMat);
  if (suryaJetB.pos.length) {
    const sjGeo = buildBucketGeo(suryaJetB, { withColor: false });
    geometries.push(sjGeo);
    const sjMesh = new THREE.Mesh(sjGeo, jetMat);
    sjMesh.name = 'vlc-surya-jharna-jets';
    sjMesh.renderOrder = 3;
    group.add(sjMesh);
    fountainJets.push(sjMesh);
  }

  // Animated flowing physically-based optical water for Raj Niwas Charbagh rills/basin, Surya Mahal aqueduct,
  // Upper/Middle Jharna basins, Charbagh Nahr & Sukh Niwas Jal-Nali (1 draw call!)
  const channelWaterMat = new THREE.ShaderMaterial({
    uniforms: heritageWaterUniforms,
    vertexShader: /* glsl */`
varying vec2 vUv;
varying vec3 vWP;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */`
precision highp float;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uSunIntensity;
uniform float uCitySnow;
uniform float uDayLift;
uniform float uWarmGlow;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
varying vec2 vUv;
varying vec3 vWP;
void main() {
  float frz = smoothstep(0.42, 0.86, uCitySnow);
  float spd = (1.0 - frz * 0.96);
  float t = uTime * spd;
  // Flow-aligned capillary wave interference & crisp Voronoi-like Snell caustics
  float w1 = sin(vUv.x * 16.0 - t * 3.8 + sin(vUv.y * 11.0 + t * 1.4) * 0.9);
  float w2 = cos(vUv.y * 21.0 + vUv.x * 8.0 - t * 2.9);
  float w3 = sin((vUv.x - vUv.y) * 24.0 - t * 4.4);
  float caust = pow(clamp(0.45 + 0.25 * w1 + 0.18 * w2 + 0.14 * w3, 0.0, 1.0), 3.0);

  vec3 V = normalize(cameraPosition - vWP);
  vec3 N = normalize(vec3((w1 * 0.055 + w3 * 0.025) * spd, 1.0, (w2 * 0.055 - w3 * 0.025) * spd));
  vec3 L = normalize(uSunDir);
  float ndv = max(dot(N, V), 0.035);
  // True Schlick Fresnel (F0 = 0.0204)
  float fres = 0.0204 + (1.0 - 0.0204) * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), mix(112.0, 26.0, frz)) * 0.58 * uSunIntensity * uDayLift;

  // Physically calibrated daylight emerald-aqua -> deep reflective twilight sapphire-emerald mirror catching warm palace gold!
  vec3 dayDeep = vec3(0.040, 0.19, 0.22);
  vec3 dayShallow = vec3(0.10, 0.38, 0.40);
  vec3 nightDeep = vec3(0.010, 0.028, 0.044);
  vec3 nightWarm = vec3(0.14, 0.085, 0.032) * uWarmGlow;
  vec3 bodyDay = mix(dayDeep, dayShallow, caust) * (0.45 + 0.55 * uSunIntensity);
  vec3 bodyNight = nightDeep + nightWarm * (0.20 + 0.80 * caust);
  vec3 bodyCol = mix(bodyNight, bodyDay, uDayLift);

  vec3 skyRefl = mix(uSkyHorizon * 0.70, uSkyZenith * 0.94, pow(clamp(R.y, 0.0, 1.0), 0.5));
  vec3 warmArchRefl = vec3(1.08, 0.62, 0.18) * (0.18 + 0.82 * caust) * uWarmGlow;
  vec3 reflCol = mix(skyRefl + warmArchRefl * 0.24, skyRefl + warmArchRefl * 0.08, uDayLift);
  vec3 waterCol = mix(bodyCol, reflCol, clamp(fres * mix(0.88, 0.70, uDayLift), 0.04, 0.82)) + uSunCol * spec;

  vec3 iceCol = vec3(0.68, 0.78, 0.85) * mix(0.28, 0.94, uDayLift) + uSunCol * spec * 0.22;
  vec3 col = mix(waterCol, iceCol, frz);
  gl_FragColor = vec4(min(col, vec3(1.08)), mix(0.88, 0.96, frz));
}`,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  });
  materials.push(channelWaterMat);
  if (channelWaterB.pos.length) {
    const cwGeo = buildBucketGeo(channelWaterB, { withColor: false });
    geometries.push(cwGeo);
    const cwMesh = new THREE.Mesh(cwGeo, channelWaterMat);
    cwMesh.name = 'vlc-palace-channels';
    cwMesh.renderOrder = 2;
    group.add(cwMesh);
  }

  // Concentric expanding basin splash capillary ripples & aerated impact foam at every jet landing point (1 draw call!)
  const splashMat = new THREE.ShaderMaterial({
    uniforms: heritageWaterUniforms,
    vertexShader: /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */`
precision highp float;
uniform float uTime;
uniform float uSunIntensity;
uniform float uCitySnow;
uniform float uDayLift;
uniform float uWarmGlow;
varying vec2 vUv;
void main() {
  float frz = smoothstep(0.45, 0.85, uCitySnow);
  if (frz > 0.92) discard;
  vec2 d = (vUv - 0.5) * 2.0;
  float r = length(d);
  if (r > 1.0) discard;
  float ang = atan(d.y, d.x);
  float chop = 0.75 + 0.25 * sin(ang * 7.0 + uTime * 6.5);
  // 3 crisp outward-propagating concentric capillary splash rings + frothy aerated impact crown!
  float rings = pow(0.5 + 0.5 * sin(r * 25.0 - uTime * 10.2), 3.4) * smoothstep(0.10, 0.24, r) * (1.0 - r) * chop;
  float core = exp(-r * r * 14.5) * (0.76 + 0.24 * sin(uTime * 15.0 + ang * 3.0));
  float a = clamp((core * 0.72 + rings * 0.52) * (1.0 - frz), 0.0, 0.78);
  if (a < 0.02) discard;
  vec3 dayCol = vec3(0.86, 0.92, 0.95) * (0.48 + 0.48 * uSunIntensity);
  vec3 nightCol = vec3(0.16, 0.22, 0.28) + vec3(1.12, 0.72, 0.28) * (0.42 + 0.58 * core) * uWarmGlow;
  vec3 col = mix(nightCol, dayCol + vec3(0.24, 0.16, 0.06) * uWarmGlow, uDayLift);
  gl_FragColor = vec4(min(col, vec3(1.06)), a);
}`,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  });
  materials.push(splashMat);
  if (splashRingB.pos.length) {
    const spGeo = buildBucketGeo(splashRingB, { withColor: false });
    geometries.push(spGeo);
    const spMesh = new THREE.Mesh(spGeo, splashMat);
    spMesh.name = 'vlc-surya-fountain-spray';
    spMesh.renderOrder = 3;
    spMesh.userData.skipPlanarRefl = true;
    group.add(spMesh);
  }

  // NEW 1-Draw-Call 100%-GPU Airborne Splash Droplets & Rising Fountain/Jharna Mist Veil (vlc-heritage-fountain-droplets)!
  if (sprayEmitters.length) {
    let totalDrops = 0;
    for (const em of sprayEmitters) totalDrops += (em.droplets || 0) + (em.mist || 0);
    if (totalDrops > 0) {
      const dGeo = new THREE.PlaneGeometry(1, 1);
      const origins = new Float32Array(totalDrops * 3);
      const vels = new Float32Array(totalDrops * 3);
      const params = new Float32Array(totalDrops * 4); // x: phase, y: life, z: sizeM, w: kind (0=droplet, 1=mist)
      let idx = 0;
      for (const em of sprayEmitters) {
        const w0 = s2t(em.x, em.y, em.z);
        for (let i = 0; i < (em.droplets || 0); i++) {
          const ang = rnd() * Math.PI * 2;
          const rr = rnd() * em.radius;
          const vr = (0.30 + rnd() * 0.92) * em.power;
          const vy = (0.85 + rnd() * 1.45) * em.power;
          origins[idx * 3] = w0.x + Math.cos(ang) * rr;
          origins[idx * 3 + 1] = w0.y;
          origins[idx * 3 + 2] = w0.z - Math.sin(ang) * rr;
          vels[idx * 3] = Math.cos(ang) * vr;
          vels[idx * 3 + 1] = vy;
          vels[idx * 3 + 2] = -Math.sin(ang) * vr;
          params[idx * 4] = rnd();
          params[idx * 4 + 1] = 0.34 + rnd() * 0.32;
          params[idx * 4 + 2] = 0.012 + rnd() * 0.012;
          params[idx * 4 + 3] = 0.0;
          idx++;
        }
        for (let i = 0; i < (em.mist || 0); i++) {
          const ang = rnd() * Math.PI * 2;
          const rr = rnd() * em.radius * 1.1;
          origins[idx * 3] = w0.x + Math.cos(ang) * rr;
          origins[idx * 3 + 1] = w0.y + 0.06;
          origins[idx * 3 + 2] = w0.z - Math.sin(ang) * rr;
          vels[idx * 3] = Math.cos(ang) * 0.24 * em.power;
          vels[idx * 3 + 1] = (0.38 + rnd() * 0.42) * em.power;
          vels[idx * 3 + 2] = -Math.sin(ang) * 0.24 * em.power;
          params[idx * 4] = rnd();
          params[idx * 4 + 1] = 1.15 + rnd() * 0.75;
          params[idx * 4 + 2] = (0.32 + rnd() * 0.34) * Math.max(0.75, em.power);
          params[idx * 4 + 3] = 1.0;
          idx++;
        }
      }
      dGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origins, 3));
      dGeo.setAttribute('aVel', new THREE.InstancedBufferAttribute(vels, 3));
      dGeo.setAttribute('aParam', new THREE.InstancedBufferAttribute(params, 4));
      geometries.push(dGeo);
      const dropletMat = new THREE.ShaderMaterial({
        uniforms: heritageWaterUniforms,
        vertexShader: /* glsl */`
attribute vec3 aOrigin;
attribute vec3 aVel;
attribute vec4 aParam; // phase, life, sizeM, kind (0=droplet, 1=mist)
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform float uCitySnow;
varying vec2 vUv;
varying float vAlpha;
varying float vKind;
void main() {
  vUv = uv;
  vKind = aParam.w;
  float fluid = 1.0 - smoothstep(0.45, 0.85, uCitySnow);
  if (fluid < 0.02) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vAlpha = 0.0;
    return;
  }
  float life = aParam.y;
  float age = mod(uTime + aParam.x * life, life);
  float t = age / life;
  vec2 wd = normalize(uWindDir + vec2(1e-4));
  vec3 windA = vec3(wd.x, 0.0, wd.y) * (0.55 * uWindStrength);
  vec3 centerW;
  float sz = aParam.z;
  if (aParam.w < 0.5) {
    // True parabolic gravity splash droplet: y(t) = y0 + vy*t - 4.905*t^2
    centerW = aOrigin + aVel * age + vec3(windA.x * age * age * 0.5, -4.905 * age * age, windA.z * age * age * 0.5);
    centerW.y = max(aOrigin.y - 0.01, centerW.y);
    vAlpha = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.65, 1.0, t)) * fluid * 0.86;
  } else {
    // Rising aerated spray mist puff drifting downwind & expanding gently
    centerW = aOrigin + aVel * age + windA * (age * 0.65);
    sz *= (0.55 + 0.95 * t);
    vAlpha = smoothstep(0.0, 0.22, t) * (1.0 - smoothstep(0.48, 1.0, t)) * fluid * 0.22;
  }
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = centerW + (camRight * position.x + camUp * position.y) * sz;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,
        fragmentShader: /* glsl */`
precision highp float;
uniform vec3 uSunCol;
uniform float uSunIntensity;
uniform float uDayLift;
uniform float uWarmGlow;
varying vec2 vUv;
varying float vAlpha;
varying float vKind;
void main() {
  if (vAlpha < 0.008) discard;
  vec2 d = (vUv - 0.5) * 2.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float shape = vKind < 0.5 ? exp(-r2 * 4.2) * (1.0 - r2) : exp(-r2 * 2.2) * (1.0 - smoothstep(0.35, 1.0, r2));
  float a = shape * vAlpha;
  if (a < 0.008) discard;
  vec3 dayCol = mix(vec3(0.82, 0.90, 0.94), uSunCol, 0.25) * (0.52 + 0.52 * uSunIntensity);
  vec3 nightCol = vec3(0.14, 0.20, 0.26) + vec3(1.22, 0.80, 0.34) * uWarmGlow * (vKind < 0.5 ? 0.92 : 0.42);
  vec3 col = mix(nightCol, dayCol + vec3(0.18, 0.12, 0.05) * uWarmGlow, uDayLift);
  gl_FragColor = vec4(min(col, vec3(1.18)), clamp(a, 0.0, 0.92));
}`,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      });
      materials.push(dropletMat);
      const dropMesh = new THREE.InstancedMesh(dGeo, dropletMat, totalDrops);
      dropMesh.name = 'vlc-heritage-fountain-droplets';
      dropMesh.frustumCulled = false;
      dropMesh.renderOrder = 4;
      dropMesh.userData.skipPlanarRefl = true;
      const idM = new THREE.Matrix4();
      for (let i = 0; i < totalDrops; i++) dropMesh.setMatrixAt(i, idM);
      dropMesh.instanceMatrix.needsUpdate = true;
      group.add(dropMesh);
    }
  }

  const defs = [
    ['vlc-heritage-marble', marbleB, marbleMat, true],
    ['vlc-heritage-pietra-dura', pietraDuraB, pietraDuraMat, true],
    ['vlc-heritage-sandstone', sandB, sandMat, true],
    ['vlc-heritage-granite', darkStoneB, granMat, true],
    ['vlc-heritage-koi-rocks', koiRockB, koiRockMat, true],
    ['vlc-heritage-gold', goldB, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.24, metalness: 0.88, envMapIntensity: 1.85,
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
      vertexColors: true, map: jaliTex, roughness: 0.58, metalness: 0.06, side: THREE.DoubleSide,
    }), true],
    ['vlc-heritage-sheesh', sheeshB, sheeshMat, false],
    ['vlc-heritage-windows', winGlowB, winMat, false],
    ['vlc-heritage-lamps', lampGlowB, lampMat, false],
    ['vlc-heritage-tulip-stems', tulipStemB, tulipStemMat, false],
    ['vlc-heritage-tulip-cups', tulipCupB, tulipCupMat, false],
    ['vlc-heritage-chalet-flowers', chaletFlowerB, chaletFlowerMat, false],
    ['vlc-heritage-charbagh-grass', gardenGrassB, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.88, metalness: 0.0,
    }), false],
  ];
  // Tag exterior stone, marble, sandstone, granite, timber, Charbagh lawn & roof meshes for full-city Winter Snow accumulation!
  for (const [name, , mat] of defs) {
    if (['vlc-heritage-marble', 'vlc-heritage-pietra-dura', 'vlc-heritage-sandstone', 'vlc-heritage-granite', 'vlc-heritage-koi-rocks', 'vlc-heritage-timber', 'vlc-heritage-roof', 'vlc-heritage-charbagh-grass'].includes(name)) {
      mat.userData ||= {};
      mat.userData.vlcSnowRoof = true;
    }
  }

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
    heritageObstacles,
    heritageSeats,
    tajInfo,
    rajpathSamples,
    isolaWalkPts,
    lightDefs: pointLights.map((p) => p.light),
    update(time, serenoFreeze = 0) {
      heritageWaterUniforms.uTime.value = time;
      const rain = sharedUniforms?.uRain?.value ?? 0;
      const wStr = sharedUniforms?.uWindStrength?.value ?? 1.0;
      for (const b of animatedBoats) {
        const px = b.mesh.position.x, py = -b.mesh.position.z;
        const wv = evalGerstnerWave(px, py, time, { calm: 0.54, rain, freeze: serenoFreeze, shoreDist: 6.5, waveScale: 0.85, windStrength: wStr });
        b.mesh.rotation.order = 'YXZ';
        const pr = waveSlopeToLocalPitchRoll(wv.nx, wv.nz, b.mesh.rotation.y);
        b.mesh.position.y = b.baseY + wv.height;
        b.mesh.rotation.x = pr.pitch * 0.52;
        b.mesh.rotation.z = pr.roll * 0.62;
      }
    },
    updateLighting(gradeName, rain = 0, diwaliOn = false) {
      const dark = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora';
      const wMap = { day: 0.05, overcast: 0.18, golden: 1.05, sunset: 2.3, dusk: 3.1, night: 3.8, aurora: 3.4 };
      const lMap = { day: 0.45, overcast: 1.4, golden: 3.0, sunset: 5.8, dusk: 6.6, night: 7.8, aurora: 7.2 };
      const skyThemes = {
        day:      { zen: '#164d8e', hor: '#96bee0', lift: 1.00 },
        overcast: { zen: '#506472', hor: '#98a7b0', lift: 0.88 },
        golden:   { zen: '#1d457c', hor: '#d6a476', lift: 0.58 },
        sunset:   { zen: '#23245a', hor: '#c86f58', lift: 0.34 },
        dusk:     { zen: '#09173d', hor: '#3c507c', lift: 0.08 },
        night:    { zen: '#02060f', hor: '#0c1526', lift: 0.03 },
        aurora:   { zen: '#030e1c', hor: '#09343a', lift: 0.05 },
      };
      const st = skyThemes[gradeName] || skyThemes.day;
      const diwBoost = diwaliOn ? 1.24 : 1.0;
      winMat.color.set(dark || diwaliOn ? '#ffe0a6' : gradeName === 'golden' ? '#b89468' : '#3a4a58');
      winMat.emissiveIntensity = ((wMap[gradeName] ?? 0.08) + rain * 0.35) * diwBoost;
      lampMat.emissiveIntensity = ((lMap[gradeName] ?? 0.6) + rain * 0.8) * (diwaliOn ? 1.18 : 1.0);
      sheeshMat.emissiveIntensity = diwaliOn ? (dark ? 1.08 : 0.68) : dark ? 0.88 : gradeName === 'golden' ? 0.56 : 0.22;
      heritageWaterUniforms.uDayLift.value = st.lift;
      heritageWaterUniforms.uWarmGlow.value = diwaliOn ? (dark ? 1.42 : 0.86) : dark ? 0.92 : gradeName === 'golden' ? 0.52 : 0.14;
      heritageWaterUniforms.uSkyZenith.value.set(st.zen);
      heritageWaterUniforms.uSkyHorizon.value.set(st.hor);
      marbleMat.roughness = 1.0 * (1 - rain * 0.48);
      pietraDuraMat.roughness = 1.0 * (1 - rain * 0.46);
      sandMat.roughness = 1.0 * (1 - rain * 0.46);
      koiRockMat.roughness = 0.78 * (1 - rain * 0.52);
      for (const { light, role } of pointLights) {
        if (role === 'palace') {
          light.intensity = (gradeName === 'aurora' ? 28 : gradeName === 'night' ? 30 : gradeName === 'dusk' ? 24 : gradeName === 'sunset' ? 22 : gradeName === 'golden' ? 12 : 0) * (diwaliOn ? 1.16 : 1.0);
        } else if (role === 'ghat') {
          light.intensity = dark ? 18 : gradeName === 'golden' ? 8 : 0;
        } else if (role === 'bridge') {
          light.intensity = (dark ? 14 : gradeName === 'golden' ? 6 : 0) * (diwaliOn ? 1.25 : 1.0);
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
