// 25 Cohesive Neighbor Bungalows (6 Modern-Traditional BP2 x European archetypes +
// 3-tier Boundary Spectrum: 14 ZERO-BOUNDARY open-meadow plots, 7 soft low living-hedge
// plots, 4 hillside dry-stone terrace curbs) + 6 Civic & Romantic Landmarks!
// Uses procedural PBR TextureSynth maps + vertex colors + warm glowing dusk windows.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  Frame2D, addBeam, addCyl, addRotBox, addSphere,
  buildBucketGeo, makeBucket, rgb,
} from './geo.js';

const TONE_HEX = {
  ivory:     '#f4f1ea',
  cream:     '#efe8db',
  sand:      '#e9decb',
  parchment: '#ead8be',
  blush:     '#efe2d7',
  sage:      '#e7ece4',
};

export function buildVillasAndLandmarks(viewer, spec, sampler) {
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
    cobalt: makeBucket(),
    fabric: makeBucket(),
    hedge: makeBucket(),
    bloom: makeBucket(),
    lampGlow: makeBucket(),
    paver: makeBucket(),
  };
  const obstacleB = makeBucket();
  const walkB = makeBucket();
  // Botanical requests (bougainvillea/cypress/rose) returned to forest.js
  const villaPlants = [];

  const cLime = rgb('#ece6db');
  const cPlinth = rgb('#8c877f');
  const cDry = rgb('#868983');
  const cTeak = rgb('#8d5c37');
  const cTeakSoffit = rgb('#a87d54');
  const cBronze = rgb('#2b2e33');
  const cBrass = rgb('#c2a162');
  const cGlass = rgb('#7894a6');
  const cCobalt = rgb('#2b589c');
  const cHedge = rgb('#2f5527');
  const cSlate = rgb('#4a5866');
  const cClay = rgb('#9c6348');
  const cLamp = rgb('#ffe6ae');
  const cWinGlow = rgb('#ffd28c');
  const cCreamFab = rgb('#f3eee3');
  const cSageFab = rgb('#7f947c');

  // Helper: signature Bungalow Part 2 Royal French-casement window + brass diamond transom + corbeled limestone cornice hood!
  const addBP2Window = (f, u, v, wSill, winW, winH, faceSign = -1, {
    lit = false, flowerBox = false, shutterCobalt = false, quoinStone = false, axis = 'v',
  } = {}) => {
    const out = faceSign; // -1 = south front (-v), +1 = north rear (+v)
    const boxAt = (du0, du1, dv0, dv1, z0, z1, bk, col, tile = 1.6) => {
      if (axis === 'v') f.box(bk, u + du0, v + dv0, z0, u + du1, v + dv1, z1, col, tile);
      else f.box(bk, v + dv0, u + du0, z0, v + dv1, u + du1, z1, col, tile);
    };
    const hw = winW * 0.5;
    const d0 = out < 0 ? -0.14 : 0.0;
    const d1 = out < 0 ? 0.02 : 0.14;
    const dd0 = out < 0 ? -0.07 : 0.01;
    const dd1 = out < 0 ? -0.01 : 0.07;

    // Sculpted limestone architrave surround & sill
    const trimCol = quoinStone ? cDry : cLime;
    boxAt(-hw - 0.12, -hw, d0, d1, wSill, wSill + winH, B.limestone, trimCol);
    boxAt(hw, hw + 0.12, d0, d1, wSill, wSill + winH, B.limestone, trimCol);
    boxAt(-hw - 0.18, hw + 0.18, out < 0 ? -0.22 : -0.02, out < 0 ? 0.02 : 0.22, wSill - 0.11, wSill + 0.02, B.limestone, cLime);

    // Bronze-charcoal frame, center mullion & transom bar
    boxAt(-hw, hw, dd0, dd1, wSill, wSill + 0.06, B.bronze, cBronze);
    boxAt(-hw, hw, dd0, dd1, wSill + winH - 0.06, wSill + winH, B.bronze, cBronze);
    boxAt(-0.03, 0.03, dd0, dd1, wSill, wSill + winH, B.bronze, cBronze);
    boxAt(-hw, hw, dd0, dd1, wSill + winH * 0.68, wSill + winH * 0.72, B.bronze, cBronze);
    // Champagne-brass diamond transom accent bars (BP2 trademark!)
    boxAt(-hw * 0.45, hw * 0.45, out < 0 ? -0.09 : 0.02, out < 0 ? -0.02 : 0.09, wSill + winH * 0.82, wSill + winH * 0.86, B.brass, cBrass);
    boxAt(-0.025, 0.025, out < 0 ? -0.09 : 0.02, out < 0 ? -0.02 : 0.09, wSill + winH * 0.72, wSill + winH * 0.95, B.brass, cBrass);

    // Glass pane (either reflective day glass OR warm evening-lit interior window!)
    const g0 = out < 0 ? -0.05 : 0.015;
    const g1 = out < 0 ? -0.015 : 0.05;
    boxAt(-hw + 0.03, hw - 0.03, g0, g1, wSill + 0.04, wSill + winH - 0.04,
      lit ? B.winWarm : B.glassDay, lit ? cWinGlow : cGlass);

    // Projecting corbeled cornice hood with warm teak soffit!
    const hd0 = out < 0 ? -0.54 : -0.02;
    const hd1 = out < 0 ? 0.02 : 0.54;
    boxAt(-hw - 0.24, hw + 0.24, hd0, hd1, wSill + winH + 0.05, wSill + winH + 0.16, B.limestone, cLime);
    boxAt(-hw - 0.18, hw + 0.18, out < 0 ? -0.46 : 0.0, out < 0 ? 0.0 : 0.46, wSill + winH + 0.01, wSill + winH + 0.055, B.teak, cTeakSoffit);
    // Stepped stone corbels
    boxAt(-hw - 0.16, -hw - 0.04, out < 0 ? -0.34 : 0.0, out < 0 ? 0.0 : 0.34, wSill + winH - 0.16, wSill + winH + 0.05, B.limestone, cLime);
    boxAt(hw + 0.04, hw + 0.16, out < 0 ? -0.34 : 0.0, out < 0 ? 0.0 : 0.34, wSill + winH - 0.16, wSill + winH + 0.05, B.limestone, cLime);

    // Optional Santorini cobalt shutters
    if (shutterCobalt) {
      boxAt(-hw - 0.46, -hw - 0.12, dd0, dd1, wSill, wSill + winH, B.cobalt, cCobalt);
      boxAt(hw + 0.12, hw + 0.46, dd0, dd1, wSill, wSill + winH, B.cobalt, cCobalt);
    }

    // Optional overflowing Swiss/Varenna coral-red geranium window flower box!
    if (flowerBox) {
      const fb0 = out < 0 ? -0.40 : 0.02;
      const fb1 = out < 0 ? -0.04 : 0.40;
      boxAt(-hw - 0.06, hw + 0.06, fb0, fb1, wSill - 0.28, wSill - 0.05, B.teak, cTeak);
      const fc = rnd() < 0.5 ? rgb('#e24a38') : rgb('#d92e78');
      for (let k = -2; k <= 2; k++) {
        const pu = u + k * (winW * 0.21);
        const pv = v + out * 0.24;
        const p = axis === 'v' ? f.pt(pu, pv, wSill + 0.02) : f.pt(pv, pu, wSill + 0.02);
        addSphere(B.hedge, p[0], p[1], p[2] - 0.04, 0.18, 0.16, 0.14, 5, 3, cHedge);
        addSphere(B.bloom, p[0], p[1], p[2] + 0.08, 0.15, 0.14, 0.12, 5, 3, fc);
      }
    }
  };

  // Helper: sleek BP2 cantilevered charcoal-bronze & warm-teak louvered terrace pavilion + twin brass lanterns!
  const addLouveredPavilion = (f, u0, u1, v0, v1, zBase, h = 2.65, whiteBeams = false) => {
    const colFrame = whiteBeams ? rgb('#f5f3ee') : cBronze;
    const bkFrame = whiteBeams ? B.stucco : B.bronze;
    for (const u of [u0 + 0.14, u1 - 0.14]) for (const v of [v0 + 0.14, v1 - 0.14]) {
      f.box(B.limestone, u - 0.18, v - 0.18, zBase, u + 0.18, v + 0.18, zBase + 0.42, cLime);
      f.box(whiteBeams ? B.stucco : B.teak, u - 0.11, v - 0.11, zBase + 0.42, u + 0.11, v + 0.11, zBase + h, whiteBeams ? rgb('#f5f3ee') : cTeak);
    }
    f.box(bkFrame, u0 - 0.26, v0 - 0.26, zBase + h, u1 + 0.26, v0 + 0.16, zBase + h + 0.20, colFrame);
    f.box(bkFrame, u0 - 0.26, v1 - 0.16, zBase + h, u1 + 0.26, v1 + 0.26, zBase + h + 0.20, colFrame);
    f.box(bkFrame, u0 - 0.26, v0 - 0.26, zBase + h, u0 + 0.16, v1 + 0.26, zBase + h + 0.20, colFrame);
    f.box(bkFrame, u1 - 0.16, v0 - 0.26, zBase + h, u1 + 0.26, v1 + 0.26, zBase + h + 0.20, colFrame);
    const step = 0.42;
    for (let u = u0 + 0.22; u < u1 - 0.18; u += step) {
      f.box(whiteBeams ? B.stucco : B.teak, u - 0.045, v0 - 0.12, zBase + h + 0.03, u + 0.045, v1 + 0.12, zBase + h + 0.15,
        whiteBeams ? rgb('#f6f4ef') : cTeakSoffit);
    }
    // Twin glowing warm brass pendant lanterns!
    for (const frac of [0.34, 0.66]) {
      const lu = u0 + (u1 - u0) * frac, lv = (v0 + v1) * 0.5;
      f.cyl(B.brass, lu, lv, zBase + h - 0.56, zBase + h, 0.015, 0.015, 5, cBrass);
      f.cyl(B.lampGlow, lu, lv, zBase + h - 0.78, zBase + h - 0.54, 0.12, 0.10, 7, cLamp);
    }
  };

  // Helper: outdoor sconce beside veranda/windows
  const addSconce = (f, u, v, z, out = -1) => {
    const dv0 = out < 0 ? -0.10 : 0.0;
    const dv1 = out < 0 ? 0.0 : 0.10;
    f.box(B.bronze, u - 0.055, v + dv0, z - 0.14, u + 0.055, v + dv1, z + 0.14, cBronze);
    f.box(B.lampGlow, u - 0.048, v + dv0 - out * -0.005, z - 0.16, u + 0.048, v + dv1, z - 0.13, cLamp);
    f.box(B.lampGlow, u - 0.048, v + dv0, z + 0.13, u + 0.048, v + dv1, z + 0.16, cLamp);
  };

  // ---- 1. Build All 25 Neighbor Bungalows Across 6 Archetypes & 3 Boundary Tiers ----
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
    const isAlpine = arch === 'alpine_chalet';
    const isComo = arch === 'como_loggia';
    const isSant = arch === 'santorini_step';
    const isLWing = arch === 'canal_lwing';

    // Ground plinth (0.58 m high honed warm stone-grey matching BP2!)
    const hPl = 0.58;
    const hG = 3.55;
    const hU = isSingle ? 0 : 3.35;
    f.box(B.plinth, -hw, -hd, -0.35, hw, hd, hPl, cPlinth, 2.0, 0.78);

    // Solid building collision box ONLY around the main house mass (keeps entire surrounding lawn OPEN!)
    const collTop = hPl + hG + (isSingle ? 1.0 : hU + 1.0);
    addRotBox(obstacleB, cx, cy, zGround + collTop * 0.5, w + 0.25, d + 0.25, collTop, v.yaw || 0);

    // Veranda depth (south front -v)
    const verD = isComo ? 2.9 : 2.7;
    const bodyV0 = -hd + verD;

    // Ground floor main body
    if (isLWing) {
      f.box(B.stucco, -hw, bodyV0, hPl, hw * 0.18, hd, hPl + hG, wallCol, 2.4, 0.88);
      f.box(B.stucco, -hw * 0.05, -hd * 0.08, hPl, hw, hd, hPl + hG, accentCol, 2.4, 0.88);
      // Courtyard terrace floor + blue plunge reflection basin in the L pocket!
      f.box(B.limestone, hw * 0.18, -hd, hPl - 0.04, hw, -hd * 0.08, hPl + 0.02, cLime, 1.4);
      f.box(B.cobalt, hw * 0.30, -hd + 0.9, hPl + 0.01, hw - 0.8, -hd * 0.22, hPl + 0.07, rgb('#36a8b2'));
    } else {
      f.box(B.stucco, -hw, bodyV0, hPl, hw, hd, hPl + hG, wallCol, 2.4, 0.88);
    }

    // Open welcoming ground-floor front verandah (left half on classic_bp2, full width on como/pavilion/alpine!)
    const verU0 = -hw;
    const verU1 = arch === 'classic_bp2' ? -hw * 0.05 : isLWing ? hw * 0.18 : hw;
    f.box(B.limestone, verU0, -hd, hPl - 0.02, verU1, bodyV0 + 0.1, hPl + 0.04, cLime, 1.4);
    // Warm slatted teak veranda soffit & fascia slab
    f.box(B.teak, verU0 + 0.1, -hd + 0.1, hPl + hG - 0.24, verU1 - 0.1, bodyV0, hPl + hG - 0.16, cTeakSoffit, 1.2);
    f.box(B.stucco, verU0 - 0.18, -hd - 0.22, hPl + hG - 0.16, verU1 + 0.18, bodyV0 + 0.15, hPl + hG + 0.14, wallCol, 2.4);
    f.box(B.limestone, verU0 - 0.24, -hd - 0.28, hPl + hG + 0.14, verU1 + 0.24, bodyV0 + 0.15, hPl + hG + 0.24, cLime, 1.8);

    // Veranda columns (OR real sculpted Lake Como round limestone arches!)
    const verSpan = verU1 - verU0;
    const nBays = verSpan > 11 ? 4 : verSpan > 7 ? 3 : 2;
    for (let bi = 0; bi <= nBays; bi++) {
      const cu = verU0 + 0.22 + (bi / nBays) * (verSpan - 0.44);
      f.box(B.plinth, cu - 0.22, -hd, hPl, cu + 0.22, -hd + 0.44, hPl + 0.48, cPlinth);
      f.box(B.stucco, cu - 0.17, -hd + 0.04, hPl + 0.48, cu + 0.17, -hd + 0.40, hPl + hG - 0.16, wallCol);
      if (isComo && bi < nBays) {
        const cuNext = verU0 + 0.22 + ((bi + 1) / nBays) * (verSpan - 0.44);
        f.arch(B.limestone, cu + 0.14, cuNext - 0.14, -hd + 0.04, -hd + 0.40, hPl + hG - 1.15, hPl + hG - 0.28, hPl + hG - 0.14, 8, cLime);
      }
      if (bi === 0 || bi === nBays) addSconce(f, cu, -hd + 0.04, hPl + 1.85, -1);
    }
    // Signature hanging teak-and-brass jhoola swing silhouette inside the front veranda!
    const jU = verU0 + verSpan * 0.28;
    const jV = -hd + verD * 0.52;
    f.box(B.teak, jU - 0.68, jV - 0.28, hPl + 0.46, jU + 0.68, jV + 0.28, hPl + 0.54, cTeak);
    f.box(B.fabric, jU - 0.62, jV - 0.24, hPl + 0.54, jU + 0.62, jV + 0.24, hPl + 0.66, cCreamFab);
    f.cyl(B.brass, jU - 0.60, jV, hPl + 0.54, hPl + hG - 0.24, 0.016, 0.016, 5, cBrass);
    f.cyl(B.brass, jU + 0.60, jV, hPl + 0.54, hPl + hG - 0.24, 0.016, 0.016, 5, cBrass);

    // Welcoming wide front entrance steps descending onto the open garden hex path!
    const stU = verU0 + verSpan * 0.56;
    for (let s = 0; s < 3; s++) {
      f.box(B.limestone, stU - 1.15, -hd - 0.96 + s * 0.32, 0.0, stU + 1.15, -hd, (s + 1) * (hPl / 3), cLime, 1.4);
    }
    // Short BP2 terracotta hex-paver entrance spur
    f.box(B.paver, stU - 1.15, -hd - 4.2, -0.02, stU + 1.15, -hd - 0.94, 0.04, [1, 1, 1], 1.0);
    // Warm fluted teak grand main double door inside veranda
    f.box(B.bronze, stU - 0.96, bodyV0 - 0.12, hPl, stU + 0.96, bodyV0 + 0.04, hPl + 2.58, cBronze);
    f.box(B.teak, stU - 0.86, bodyV0 - 0.09, hPl + 0.02, stU + 0.86, bodyV0 + 0.02, hPl + 2.48, cTeak, 1.2);
    f.cyl(B.brass, stU - 0.12, bodyV0 - 0.12, hPl + 0.95, hPl + 1.48, 0.02, 0.02, 5, cBrass);
    f.cyl(B.brass, stU + 0.12, bodyV0 - 0.12, hPl + 0.95, hPl + 1.48, 0.02, 0.02, 5, cBrass);

    // Classic BP2 right front wing protruding flush with veranda
    if (arch === 'classic_bp2') {
      f.box(B.stucco, -hw * 0.05, -hd, hPl, hw, bodyV0 + 0.2, hPl + hG, wallCol, 2.4, 0.88);
      for (const wu of [hw * 0.26, hw * 0.68]) {
        addBP2Window(f, wu, -hd, hPl + 0.72, 1.55, 2.15, -1, { lit: (idx + Math.round(wu)) % 2 === 0 });
      }
      addSconce(f, hw * 0.47, -hd, hPl + 1.9, -1);
    } else {
      // Ground-floor front windows inside veranda
      const winCount = w > 15 ? 3 : 2;
      for (let wi = 0; wi < winCount; wi++) {
        const wu = -hw * 0.64 + (wi / Math.max(1, winCount - 1)) * (w * 0.64);
        if (Math.abs(wu - stU) < 1.75) continue;
        addBP2Window(f, wu, bodyV0, hPl + 0.75, 1.45, 2.08, -1, {
          lit: (idx + wi) % 2 === 0,
          flowerBox: isAlpine,
          shutterCobalt: Boolean(v.cobalt && wi === 0),
          quoinStone: isAlpine,
        });
      }
    }

    // Rear & side windows so bungalows look finished from ALL 360 degrees (lake, Viale Verde & aerial!)
    for (const wu of [-hw * 0.56, 0, hw * 0.56]) {
      addBP2Window(f, wu, hd, hPl + 0.78, 1.45, 2.05, 1, {
        lit: (idx + Math.round(wu + 5)) % 3 === 0, flowerBox: isAlpine, quoinStone: isAlpine,
      });
    }
    for (const side of [-1, 1]) {
      for (const wv of [-hd * 0.15, hd * 0.48]) {
        if (isLWing && side > 0 && wv < 0) continue;
        addBP2Window(f, wv, side * hw, hPl + 0.80, 1.38, 1.98, side, {
          lit: (idx + (side > 0 ? 1 : 0)) % 3 === 0, axis: 'u', flowerBox: isAlpine,
        });
      }
    }

    // Ground roof parapet coping
    const zF1 = hPl + hG;
    if (isSingle) {
      // Deep cantilevered warm teak roof overhang + clerestory lantern pop-up!
      f.box(B.teak, -hw - 0.85, -hd - 0.85, zF1 - 0.08, hw + 0.85, hd + 0.85, zF1 + 0.06, cTeakSoffit, 1.4);
      f.box(B.stucco, -hw - 0.90, -hd - 0.90, zF1 + 0.06, hw + 0.90, hd + 0.90, zF1 + 0.42, wallCol, 2.4);
      f.box(B.limestone, -hw - 0.96, -hd - 0.96, zF1 + 0.42, hw + 0.96, hd + 0.96, zF1 + 0.54, cLime, 1.8);
      // Raised clerestory daylight volume
      f.box(B.stucco, -hw * 0.48, -hd * 0.25, zF1 + 0.42, hw * 0.48, hd * 0.55, zF1 + 1.55, accentCol, 2.4);
      f.box(B.winWarm, -hw * 0.42, -hd * 0.27, zF1 + 0.68, hw * 0.42, -hd * 0.23, zF1 + 1.24, cWinGlow);
      f.box(B.bronze, -hw * 0.55, -hd * 0.34, zF1 + 1.55, hw * 0.55, hd * 0.64, zF1 + 1.72, cBronze);
    } else {
      // First-floor parapet balcony wrapping around front terrace
      const pH = 0.96;
      f.box(B.stucco, -hw, -hd, zF1, hw, -hd + 0.22, zF1 + pH, wallCol, 2.4);
      f.box(B.stucco, -hw, -hd, zF1, -hw + 0.22, hd, zF1 + pH, wallCol, 2.4);
      f.box(B.stucco, hw - 0.22, -hd, zF1, hw, hd, zF1 + pH, wallCol, 2.4);
      f.box(B.limestone, -hw - 0.06, -hd - 0.06, zF1 + pH, hw + 0.06, -hd + 0.28, zF1 + pH + 0.11, cLime);
      f.box(B.limestone, -hw, -hd, zF1 - 0.02, hw, hd, zF1 + 0.08, rgb('#ded6c8'), 1.4);

      if (isAlpine) {
        // Varenna / Swiss Chalet upper storey: rich oiled-teak timber cladding + deep gable pitched roof!
        const uV0 = -hd + 2.4;
        f.box(B.teak, -hw + 0.1, uV0, zF1, hw - 0.1, hd, zF1 + hU, cTeak, 1.6, 0.88);
        // Continuous wooden balcony railing dripping with coral/magenta flowers!
        f.box(B.teak, -hw - 0.2, -hd - 0.15, zF1 + 0.85, hw + 0.2, -hd + 0.05, zF1 + 0.98, cTeak);
        for (let fu = -hw + 1.2; fu <= hw - 1.2; fu += 2.2) {
          const fp = f.pt(fu, -hd - 0.18, zF1 + 0.98);
          addSphere(B.bloom, fp[0], fp[1], fp[2], 0.52, 0.34, 0.28, 6, 4, (Math.round(fu) % 2 === 0) ? rgb('#e04458') : rgb('#d92c7a'));
        }
        for (const wu of [-hw * 0.56, 0, hw * 0.56]) {
          addBP2Window(f, wu, uV0, zF1 + 0.72, 1.48, 1.88, -1, { lit: true, flowerBox: true });
          addBP2Window(f, wu, hd, zF1 + 0.72, 1.42, 1.82, 1, { lit: idx % 2 === 0, flowerBox: true });
        }
        // Deep overhanging Alpine gable roof + gable wall triangles!
        const rEave = zF1 + hU - 0.12;
        const rRidge = zF1 + hU + 2.45;
        f.gableRoof(B.roofClay, -hw - 1.15, hw + 1.15, uV0 - 1.65, hd + 1.10, rEave, rRidge, cClay, 1.5);
        f.gableWall(B.teak, -hw + 0.1, uV0, hd, rEave, rRidge, false, cTeak, 1.6);
        f.gableWall(B.teak, hw - 0.1, uV0, hd, rEave, rRidge, true, cTeak, 1.6);
        // Warm attic triangle window glow
        f.box(B.winWarm, -1.6, uV0 - 0.06, rEave + 0.45, 1.6, uV0 + 0.08, rEave + 1.35, cWinGlow);
      } else {
        // Modern-Traditional BP2 / Como / Santorini G+1 upper massing + spacious sunlit front terrace + louvered pavilion!
        const uV0 = -hd + (isSant ? 4.8 : 4.4);
        f.box(B.stucco, -hw, uV0, zF1, hw, hd, zF1 + hU, wallCol, 2.4, 0.90);
        // Subtle horizontal BP2 limestone roof band & parapet
        const zR = zF1 + hU;
        f.box(B.stucco, -hw, uV0, zR, hw, hd, zR + 0.85, wallCol, 2.4);
        f.box(B.limestone, -hw - 0.08, uV0 - 0.08, zR + 0.85, hw + 0.08, hd + 0.08, zR + 0.98, cLime, 1.8);
        f.box(B.limestone, -hw - 0.06, uV0 - 0.06, zR - 0.08, hw + 0.06, hd + 0.06, zR + 0.06, cLime, 1.8);
        // Modest architectural stair headhouse on classic_bp2
        if (arch === 'classic_bp2') {
          f.box(B.stucco, -2.4, 1.2, zR + 0.85, 2.4, 4.6, zR + 2.65, accentCol, 2.4);
          f.box(B.limestone, -2.5, 1.1, zR + 2.65, 2.5, 4.7, zR + 2.78, cLime);
        }
        // Subtle Santorini cobalt-blue small decorative terrace railing or stepped dome cap
        if (isSant && v.cobalt) {
          f.box(B.cobalt, hw * 0.15, -hd - 0.08, zF1 + pH + 0.02, hw - 0.4, -hd + 0.04, zF1 + pH + 0.24, cCobalt);
        }
        // Sleek cantilevered louvered terrace pavilion (dark bronze/teak for BP2/Como, crisp white beams for Santorini!)
        const pavSide = idx % 2 === 0 ? -1 : 1;
        const pU0 = pavSide < 0 ? -hw + 0.45 : 0.4;
        const pU1 = pavSide < 0 ? -0.35 : hw - 0.45;
        addLouveredPavilion(f, pU0, pU1, -hd + 0.45, uV0 - 0.2, zF1, 2.62, isSant);
        // Cascading bougainvillea tufts along the terrace parapet!
        for (let k = 0; k < 4; k++) {
          const bp = f.pt(pU0 + (k + 0.5) * (pU1 - pU0) / 4, -hd + 0.1, zF1 + pH + 0.18);
          addSphere(B.bloom, bp[0], bp[1], bp[2], 0.46, 0.34, 0.30, 6, 4, isSant ? rgb('#d91c78') : rgb('#e25c9b'));
        }
        // Upper floor front & rear windows
        for (const wu of [-hw * 0.54, 0, hw * 0.54]) {
          addBP2Window(f, wu, uV0, zF1 + 0.72, 1.48, 2.02, -1, {
            lit: (idx + Math.round(wu + 3)) % 2 === 0,
            shutterCobalt: Boolean(isSant && v.cobalt && wu === 0),
          });
          addBP2Window(f, wu, hd, zF1 + 0.72, 1.44, 1.98, 1, { lit: (idx + 1) % 3 === 0 });
        }
      }
    }

    // ---- 3-Tier Natural Boundary Spectrum Around Each Villa! ----
    if (v.edge === 'open') {
      // ZERO outside walls, ZERO fences, ZERO closed gates!
      // Only welcoming corner lantern bollards + curved flower bed borders merging seamlessly into village lawns!
      for (const [bu, bv] of [[-hw - 1.8, -hd - 2.6], [hw + 1.8, -hd - 2.6]]) {
        f.cyl(B.bronze, bu, bv, 0, 0.65, 0.08, 0.075, 7, cBronze);
        f.cyl(B.lampGlow, bu, bv, 0.65, 0.82, 0.07, 0.07, 7, cLamp);
      }
      for (const side of [-1, 1]) {
        const bp = f.pt(side * (hw + 1.4), -hd - 1.4, 0.22);
        addSphere(B.hedge, bp[0], bp[1], bp[2], 0.95, 0.62, 0.34, 6, 4, cHedge);
        addSphere(B.bloom, bp[0], bp[1], bp[2] + 0.22, 0.62, 0.44, 0.22, 5, 3, idx % 2 === 0 ? rgb('#eb88b5') : rgb('#ea6d46'));
      }
    } else if (v.edge === 'hedge') {
      // ZERO solid masonry walls! Low clipped flowering hedge (0.52 m) with wide gateless front & side openings!
      const hx = hw + 2.4, hy0 = -hd - 3.2, hy1 = hd + 2.0;
      f.box(B.hedge, -hx, hy0, 0, stU - 1.9, hy0 + 0.48, 0.54, cHedge, 1.2);
      f.box(B.hedge, stU + 1.9, hy0, 0, hx, hy0 + 0.48, 0.54, cHedge, 1.2);
      f.box(B.hedge, -hx, hy0, 0, -hx + 0.48, -1.0, 0.54, cHedge, 1.2);
      f.box(B.hedge, hx - 0.48, hy0, 0, hx, -1.0, 0.54, cHedge, 1.2);
      // Warm stone entry bollards framing the permanently open gateless path
      for (const bu of [stU - 2.1, stU + 2.1]) {
        f.box(B.limestone, bu - 0.16, hy0 - 0.04, 0, bu + 0.16, hy0 + 0.42, 0.88, cLime);
        f.cyl(B.lampGlow, bu, hy0 + 0.19, 0.88, 1.06, 0.10, 0.10, 7, cLamp);
      }
      // Subtle Santorini decorative open cobalt wicket post on cobalt villas
      if (v.cobalt) {
        f.box(B.cobalt, stU - 1.85, hy0 + 0.12, 0.05, stU - 1.15, hy0 + 0.22, 0.88, cCobalt);
      }
    } else {
      // 'terrace' (4 hillside villas): low dry-stacked Alpine grey-stone retaining curb supporting sloped grade!
      const tx = hw + 2.6, ty0 = -hd - 3.4;
      f.box(B.dryStone, -tx, ty0, -0.95, stU - 1.8, ty0 + 0.45, 0.55, cDry, 1.6, 0.78);
      f.box(B.dryStone, stU + 1.8, ty0, -0.95, tx, ty0 + 0.45, 0.55, cDry, 1.6, 0.78);
      f.box(B.limestone, -tx - 0.05, ty0 - 0.05, 0.55, stU - 1.75, ty0 + 0.50, 0.65, cLime);
      f.box(B.limestone, stU + 1.75, ty0 - 0.05, 0.55, tx + 0.05, ty0 + 0.50, 0.65, cLime);
      for (let s = 0; s < 4; s++) {
        f.box(B.limestone, stU - 1.75, ty0 - 1.2 + s * 0.34, -0.85, stU + 1.75, ty0 + 0.45, -0.58 + s * 0.20, cLime);
      }
    }

    // Request lush flanking cypresses / bougainvillea / variegated shrubs for each villa garden!
    const pL = f.pt(-hw - 2.3, -hd + 1.2, 0);
    const pR = f.pt(hw + 2.3, hd - 1.5, 0);
    villaPlants.push({ species: idx % 3 === 0 ? 'italian_cypress' : 'variegated_bush', x: pL[0], y: pL[1], z: zGround, scale: 0.78 + rnd() * 0.26 });
    villaPlants.push({ species: isSant ? 'bougainvillea_cascade' : idx % 2 === 0 ? 'sakura_blossom' : 'neem', x: pR[0], y: pR[1], z: zGround, scale: 0.70 + rnd() * 0.24 });
  });

  // ---- 2. Six Iconic Civic & Romantic Landmarks ----
  for (const lm of spec.landmarks) {
    const [lx, ly] = lm.pos;
    const f = new Frame2D(lx, ly, lm.z ?? sampler.landHeight(lx, ly), lm.yaw || 0);

    if (lm.kind === 'conservatory') {
      // Punta Bellagio Grand White Lakehouse Conservatory (Zell am See peninsula icon!)
      f.box(B.plinth, -8.5, -11.0, -0.5, 8.5, 11.0, 0.68, cPlinth, 2.0, 0.8);
      f.box(B.stucco, -7.6, -9.6, 0.68, 7.6, 9.6, 5.2, rgb('#f6f4ef'), 2.4, 0.9);
      f.box(B.limestone, -8.0, -10.0, 5.2, 8.0, 10.0, 5.55, cLime);
      // Upper recessed piano nobile + graceful slate mansard cupola crown!
      f.box(B.stucco, -6.2, -7.8, 5.55, 6.2, 7.8, 9.1, rgb('#f4f1ea'), 2.4);
      f.box(B.limestone, -6.6, -8.2, 9.1, 6.6, 8.2, 9.45, cLime);
      // Curved slate mansard pyramid + central ornate octagonal turret dome facing lake!
      f.cyl(B.roofSlate, 0, 0, 9.45, 11.9, 7.8, 4.4, 4, cSlate, 2.0);
      f.cyl(B.stucco, 0, -7.4, 0.68, 9.4, 3.8, 3.8, 16, rgb('#f7f5f0'), 2.2);
      f.cyl(B.roofSlate, 0, -7.4, 9.4, 13.8, 4.15, 0.25, 16, cSlate, 1.8);
      f.cyl(B.brass, 0, -7.4, 13.8, 15.1, 0.08, 0.02, 6, cBrass);
      // Glowing arched conservatory windows on all sides
      for (const side of [-1, 1]) {
        for (const wv of [-5.2, 0, 5.2]) {
          addBP2Window(f, wv, side * 7.6, 1.35, 2.1, 3.1, side, { lit: true, axis: 'u' });
          addBP2Window(f, wv, side * 6.2, 6.15, 1.75, 2.35, side, { lit: true, axis: 'u' });
        }
      }
      for (const wu of [-3.6, 0, 3.6]) {
        addBP2Window(f, wu, 9.6, 1.35, 1.9, 3.0, 1, { lit: true });
      }
      // Curved south bay glowing windows
      for (let a = -2; a <= 2; a++) {
        const ang = -Math.PI * 0.5 + a * 0.42;
        const p = f.pt(Math.cos(ang) * 3.82, -7.4 + Math.sin(ang) * 3.82, 2.8);
        addRotBox(B.winWarm, p[0], p[1], p[2], 1.05, 0.14, 2.7, ang + Math.PI * 0.5, cWinGlow);
        const p2 = f.pt(Math.cos(ang) * 3.82, -7.4 + Math.sin(ang) * 3.82, 7.3);
        addRotBox(B.winWarm, p2[0], p2[1], p2[2], 0.95, 0.14, 2.1, ang + Math.PI * 0.5, cWinGlow);
      }
      addRotBox(obstacleB, lx, ly, lm.z + 5, 16.2, 21.0, 10, lm.yaw || 0);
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
      f.box(B.teak, -6.8, -4.2, 4.28, 6.8, -1.1, 4.38, cTeakSoffit);
      f.box(B.limestone, -7.2, -4.5, 4.45, 7.2, 4.5, 4.92, cLime);
      // 3 Outdoor bistro café tables with cream/sage linen sun parasols spilling toward the fountain!
      for (const [tu, tv, sage] of [[-4.4, -6.6, false], [0.0, -7.2, true], [4.4, -6.5, false]]) {
        f.cyl(B.iron || B.bronze, tu, tv, 0, 0.74, 0.04, 0.04, 6, cBronze);
        f.cyl(B.limestone, tu, tv, 0.74, 0.79, 0.62, 0.62, 12, rgb('#f5f1e8'));
        f.cyl(B.teak, tu, tv, 0.79, 2.55, 0.032, 0.028, 6, cTeak);
        f.cyl(B.fabric, tu, tv, 2.15, 2.68, 1.55, 0.06, 10, sage ? cSageFab : cCreamFab);
        for (const chA of [0.4, 2.4, 4.4]) {
          const chu = tu + Math.cos(chA) * 0.82, chv = tv + Math.sin(chA) * 0.82;
          f.cyl(B.teak, chu, chv, 0, 0.46, 0.22, 0.20, 8, cTeak);
        }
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

  // ---- 3. Build Textured PBR Materials & Batched Meshes ----
  const mk = (kind, base, alt, rough, opts = {}) => {
    const tex = kind ? viewer.synth?.make(kind, { base, alt, seed: opts.seed || 21 }) : null;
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
    color: '#6b8597',
    emissive: new THREE.Color('#ffcb7a'),
    emissiveIntensity: 0.08,
    roughness: 0.06,
    metalness: 0.72,
    envMapIntensity: 1.9,
  });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff6de', emissive: new THREE.Color('#ffc974'), emissiveIntensity: 0.45, roughness: 0.22,
  });
  materials.push(winWarmMat, lampGlowMat);

  const matMap = {
    stucco:    mk('render',    '#f5f2ec', '#e9e4da', 0.88, { seed: 23, ns: 0.45 }),
    limestone: mk('stone',     '#eee8dc', '#d5cdbf', 0.68, { seed: 31, ns: 0.55 }),
    plinth:    mk('stone',     '#9c978f', '#7e7971', 0.76, { seed: 37, ns: 0.65 }),
    dryStone:  mk('stoneclad', '#9a9d97', '#6c706a', 0.86, { seed: 47, ns: 1.05 }),
    teak:      mk('wood',      '#9b6940', '#70492b', 0.52, { seed: 75, ns: 0.70 }),
    roofSlate: mk('tile',      '#586673', '#3e4a56', 0.54, { seed: 59, ns: 0.75 }),
    roofClay:  mk('tile',      '#a86b4e', '#864e36', 0.68, { seed: 63, ns: 0.85 }),
    bronze:    mk(null,        null, null, 0.36, { metal: 0.52 }),
    brass:     mk(null,        null, null, 0.24, { metal: 0.86 }),
    glassDay:  mk(null,        null, null, 0.05, { phys: true, metal: 0.82, env: 2.1 }),
    winWarm:   winWarmMat,
    cobalt:    mk(null,        null, null, 0.30, { phys: true, cc: 0.45 }),
    fabric:    mk('fabric',    '#f6f2e8', '#dfd7c8', 0.94, { seed: 79, ns: 0.4 }),
    hedge:     mk(null,        null, null, 0.90),
    bloom:     mk(null,        null, null, 0.74),
    lampGlow:  lampGlowMat,
    paver:     mk('hexpaver',  '#9e584a', '#82463c', 0.78, { seed: 3 }),
  };

  for (const [k, bk] of Object.entries(B)) {
    if (!bk.pos.length) continue;
    const g = buildBucketGeo(bk);
    geometries.push(g);
    const mesh = new THREE.Mesh(g, matMap[k]);
    mesh.castShadow = !['glassDay', 'winWarm', 'lampGlow', 'paver'].includes(k);
    mesh.receiveShadow = !['winWarm', 'lampGlow'].includes(k);
    mesh.name = `vlc-villas-${k}`;
    group.add(mesh);
  }

  const obsGeo = buildBucketGeo(obstacleB, { withColor: false });
  const wlkGeo = buildBucketGeo(walkB, { withColor: false });
  geometries.push(obsGeo, wlkGeo);

  return {
    group,
    obstacleGeometry: obsGeo,
    walkGeometry: wlkGeo,
    villaPlants,
    updateLighting(gradeName, rain = 0) {
      const wMap = { day: 0.04, overcast: 0.25, golden: 1.15, sunset: 2.35, dusk: 3.1, night: 3.8, aurora: 3.9 };
      const lMap = { day: 0.35, overcast: 1.4, golden: 2.4, sunset: 4.8, dusk: 5.6, night: 6.4, aurora: 6.6 };
      winWarmMat.emissiveIntensity = (wMap[gradeName] ?? 0.1) + rain * 0.45;
      lampGlowMat.emissiveIntensity = (lMap[gradeName] ?? 0.4) + rain * 0.7;
      matMap.roofSlate.roughness = 0.54 * (1 - rain * 0.62);
      matMap.roofClay.roughness = 0.68 * (1 - rain * 0.55);
      matMap.paver.roughness = 0.78 * (1 - rain * 0.75);
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
