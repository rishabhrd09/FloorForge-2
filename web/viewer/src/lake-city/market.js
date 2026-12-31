// Open Lakeside Market & Evening Chai Bazaar ("Mercato del Lago · Lakeside Haat")
// Anchors 3 connected waterfront market courts along the car-free Grand Promenade:
//   1. Main Lakeside Bazaar Square (x: 25.5..40.8, y: -15.4..-4.4) — Chai & Kulhad Tapri
//      with rising steam, Marigold & Lotus Flower Stall, Artisan Pottery & Lantern Shop,
//      Orchard Fruit Stall, Spice Apothecary, Lakeside Bakery, Handloom Textiles, Flower Pushcart,
//      4 candlelit outdoor café tables, striped umbrellas & criss-cross fairy-light/pennant canopy!
//   2. Verona Waterfront Market Wing (x: 47.2..62.2, y: -15.2..-11.6) — Gelato/Kulfi Cart,
//      Postcard Bookshop, Fresh Berry Booth & Brass Bell Stall flanking the clear Activa avenue
//      underneath a glowing overhead festoon arch!
//   3. Bellagio Sunset Chai Pocket (x: -31.8..-23.8, y: -15.0..-10.6) — Evening Chai Counter
//      with second steam plume, Flower/Candle Cart & café seating entering Via del Tramonto!
//   4. Bhojtal Ghat Diya & Marigold Stand (south shore beside Bhojtal Dakshin Ghat)
//
// Batched into 9 draw calls (wood, fabric, wares, brass, glow, chai, embers, steam, the tapri's kettle) + virtual
// lights routed through LakeCityController's pooled GPU PointLight manager (zero extra PointLights). The chai
// stalls carry the turned kit from chai-kit.js; the steam is steam.js (curl-noise puffs, one draw).
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  Frame2D, addBeam, addBox, addCyl, addRotBox, addSphere,
  buildBucketGeo, makeBucket, pushQuad, pushTri, s2t,
} from './geo.js';
import { calibratedRgb, chainCompile, getNeutralTex } from './pbr.js';
import { addChaiKit, addKettle, addKulhad, addWindChime, makeHeroKettle, makeHeroKulhad } from './chai-kit.js';
import { buildSteam } from './steam.js';

// Gentle wind-flutter vertex patch for market awnings & bunting pennants
function patchCanopyFlutter(mat, sharedUniforms) {
  if (!sharedUniforms) return mat;
  return chainCompile(mat, 'vlc-market-flutter-v1', (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uTime;
uniform float uWindStrength;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 mWp = modelMatrix * vec4(transformed, 1.0);
float highMask = smoothstep(1.35, 2.35, mWp.y);
float wave = sin(uTime * 2.4 + mWp.x * 0.9 + mWp.z * 0.7) * 0.022
           + cos(uTime * 4.1 - mWp.x * 1.6 + mWp.z * 1.2) * 0.011;
transformed.y += wave * highMask * (0.7 + 0.5 * uWindStrength);
transformed.x += wave * 0.45 * highMask * uWindStrength;`);
  });
}

const mul3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];   // >>> dream-market <<<
export function buildOpenMarket(viewer, spec, sampler, sharedUniforms = null) {
  const rnd = mulberry32((spec.seed || 20261207) ^ 0x5c3a8d);
  const group = new THREE.Group();
  group.name = 'lake-city-open-market';
  const geometries = [];
  const materials = [];

  const B = {
    wood: makeBucket(),
    fabric: makeBucket(),
    wares: makeBucket(),
    brass: makeBucket(),
    glow: makeBucket(),
    liquid: makeBucket(),
    ember: makeBucket(),
  };
  const walkB = makeBucket();
  const obstacleB = makeBucket();
  const marketObstacles = [];
  const marketSeats = [];
  const marketLightDefs = [];
  const steamSources = []; // { pos: [x, y, z] plan, kind, stall, ritual }
  const chaiStalls = [];    // { f, hw, hd, uSpan, label, kit }
  const stallAnchors = []; // exported for life.js: vendors stand at anchors 0, 2, 4 (chai, pottery, spice); customerPos/Yaw unused so far

  // Calibrated PBR palette (all opaque dielectrics strictly within Y in [0.04, 0.80])
  const cTeak = calibratedRgb('#7d5131', 1.0, 0.09, 0.22);
  const cTeakDark = calibratedRgb('#583721', 1.0, 0.055, 0.14);
  const cIron = calibratedRgb('#343940', 1.0, 0.045, 0.095);
  const cLime = calibratedRgb('#dcd3c2', 1.0, 0.42, 0.66);
  const cTerra = calibratedRgb('#b46542', 1.0, 0.14, 0.34);
  const cClay = calibratedRgb('#b86843', 1.0, 0.15, 0.36);
  const cCream = calibratedRgb('#e5dccb', 1.0, 0.48, 0.72);
  const cPlaster = calibratedRgb('#dfd7c7', 1.0, 0.46, 0.70);
  const cBrass = [0.85, 0.66, 0.28]; // metallic brass bucket
  const cGlow = [1.0, 0.88, 0.62];

  const AWNING_THEMES = {
    saffron:    [calibratedRgb('#d47f2a', 1.0, 0.22, 0.48), calibratedRgb('#e6dcc8', 1.0, 0.50, 0.72)],
    terracotta: [calibratedRgb('#b84d38', 1.0, 0.12, 0.34), calibratedRgb('#e4d9c6', 1.0, 0.48, 0.72)],
    indigo:     [calibratedRgb('#2f5388', 1.0, 0.08, 0.28), calibratedRgb('#e6dfd0', 1.0, 0.50, 0.74)],
    rose:       [calibratedRgb('#c2566e', 1.0, 0.14, 0.38), calibratedRgb('#e8ded2', 1.0, 0.52, 0.74)],
    sage:       [calibratedRgb('#4f7b58', 1.0, 0.12, 0.32), calibratedRgb('#e5decb', 1.0, 0.48, 0.72)],
    mint:       [calibratedRgb('#5c9684', 1.0, 0.16, 0.38), calibratedRgb('#e8e2d2', 1.0, 0.52, 0.74)],
    ochre:      [calibratedRgb('#c99536', 1.0, 0.26, 0.52), calibratedRgb('#3a547d', 1.0, 0.08, 0.24)],
  };

  const cMarigoldA = calibratedRgb('#e08a1e', 1.0, 0.25, 0.52);
  const cMarigoldB = calibratedRgb('#e4b026', 1.0, 0.38, 0.64);
  const cJasmine = calibratedRgb('#e8e4d8', 1.0, 0.56, 0.76);
  const cLotus = calibratedRgb('#d65e8c', 1.0, 0.18, 0.44);
  const cLeaf = calibratedRgb('#426e3a', 1.0, 0.08, 0.22);
  const cCobaltPot = calibratedRgb('#2b5ca6', 1.0, 0.09, 0.28);
  const cSpiceRed = calibratedRgb('#b8352a', 1.0, 0.10, 0.28);
  const cSpiceGold = calibratedRgb('#d69a24', 1.0, 0.28, 0.54);
  const cSpiceGreen = calibratedRgb('#558442', 1.0, 0.14, 0.34);
  const cBread = calibratedRgb('#c48948', 1.0, 0.22, 0.44);
  const cPastry = calibratedRgb('#d9b072', 1.0, 0.34, 0.58);

  const zLand = (x, y) => sampler.landHeight(x, y);
  const dreamMk = !!spec.dream?.enabled;   // >>> dream-market: cloth that sags between rafters, slatted produce crates <<<

  // ---- Helper: Build an authentic timber-and-cloth open bazaar stall ----
  // Frame2D local space: +U = stall width, -V = front customer side, +V = rear vendor side, +W = up.
  function addStall({ x, y, yaw = 0, w = 3.2, d = 2.0, theme = 'saffron', kind = 'chai', label = 'market-stall' }) {
    const z = zLand(x, y) + 0.025;
    const f = new Frame2D(x, y, z, yaw);
    const hw = w * 0.5, hd = d * 0.5;
    const [colA, colB] = AWNING_THEMES[theme] || AWNING_THEMES.saffron;

    // Low stone plinth + warm timber counter apron & top slab
    f.box(B.wares, -hw, -hd, -0.05, hw, hd, 0.08, cLime, 1.4);
    // Front display counter (leaving vendor standing pocket behind counter at +V!)
    f.box(B.wood, -hw + 0.06, -hd + 0.06, 0.08, hw - 0.06, -hd + 0.78, 0.86, cTeakDark, 1.2);
    f.box(B.wood, -hw - 0.04, -hd - 0.04, 0.86, hw + 0.04, -hd + 0.84, 0.94, cTeak, 1.2);
    // Decorative scalloped wooden fascia panels along counter front
    f.box(B.wares, -hw + 0.14, -hd + 0.02, 0.16, hw - 0.14, -hd + 0.07, 0.78, colA, 1.0);
    f.box(B.wares, -hw + 0.32, -hd + 0.00, 0.26, hw - 0.32, -hd + 0.05, 0.68, cCream, 1.0);

    // 4 Corner oiled-teak timber posts + cross rafters
    const hFront = 2.52, hBack = 2.26;
    for (const su of [-1, 1]) {
      const px = su * (hw - 0.08);
      f.cyl(B.wood, px, -hd + 0.08, 0.06, hFront, 0.055, 0.048, 7, cTeak);
      f.cyl(B.wood, px,  hd - 0.08, 0.06, hBack,  0.055, 0.048, 7, cTeak);
      addBeam(B.wood, f.pt(px, -hd - 0.36, hFront + 0.08), f.pt(px, hd + 0.24, hBack - 0.02), 0.042, cTeak, 5);
    }
    addBeam(B.wood, f.pt(-hw - 0.14, -hd + 0.08, hFront - 0.04), f.pt(hw + 0.14, -hd + 0.08, hFront - 0.04), 0.045, cTeak, 5);
    addBeam(B.wood, f.pt(-hw - 0.14,  hd - 0.08, hBack - 0.04),  f.pt(hw + 0.14,  hd - 0.08, hBack - 0.04),  0.045, cTeak, 5);
    // Back shelf ledge for wares/jars
    f.box(B.wood, -hw + 0.14, hd - 0.44, 1.08, hw - 0.14, hd - 0.06, 1.15, cTeak, 1.2);
    f.box(B.wood, -hw + 0.14, hd - 0.38, 1.62, hw - 0.14, hd - 0.06, 1.68, cTeak, 1.2);

    // Striped sloped cloth awning canopy + scalloped front valance flaps!
    const stripes = 6;
    const uSpan = w + 0.46;
    const du = uSpan / stripes;
    for (let s = 0; s < stripes; s++) {
      const u0 = -uSpan * 0.5 + s * du;
      const u1 = u0 + du;
      const sc = s % 2 === 0 ? colA : colB;
      // >>> dream-market: the canvas rests on the cross beams and sags between them and between the side rafters
      if (dreamMk) {
        // the cloth rests on the front and back cross beams and sags between them (deepest mid-span, mid-width)
        const T = 2 * hd + 0.78, tf = 0.54 / T, tb = (2 * hd + 0.22) / T, knots = [0, tf, (tf + tb) / 2, tb, 1];
        const sag = (uu, t) => {
          const q = (uu + uSpan * 0.5) / uSpan, across = Math.max(0, Math.min(1, Math.sin(Math.PI * q) * 1.25 - 0.2));   // none over the side rafters
          return t > tf && t < tb ? 0.075 * across * Math.sin((Math.PI * (t - tf)) / (tb - tf)) : 0;
        };
        const cp = (uu, t) => { const w0 = hFront + 0.12, w1 = hBack + 0.02; return f.pt(uu, -hd - 0.46 + t * T, w0 + (w1 - w0) * t - sag(uu, t)); };
        for (let b = 0; b < knots.length - 1; b++) {
          const ta = knots[b], tb2 = knots[b + 1];
          const q00 = cp(u0, ta), q10 = cp(u1, ta), q11 = cp(u1, tb2), q01 = cp(u0, tb2);
          pushQuad(B.fabric, q00, q10, q11, q01, [0, 0, 1], [0, ta], [1, ta], [1, tb2], [0, tb2], sc);   // (double-sided material: one face)
        }
        // the valance drop hangs straight from the front edge
        const e0 = cp(u0, 0), e1 = cp(u1, 0), d0 = f.pt(u0, -hd - 0.46, hFront - 0.18), d1 = f.pt(u1, -hd - 0.46, hFront - 0.18);
        pushQuad(B.fabric, d0, d1, e1, e0, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], sc);
        continue;
      }
      // <<< dream-market
      const p00 = f.pt(u0, -hd - 0.46, hFront + 0.12);
      const p10 = f.pt(u1, -hd - 0.46, hFront + 0.12);
      const p11 = f.pt(u1,  hd + 0.32, hBack + 0.02);
      const p01 = f.pt(u0,  hd + 0.32, hBack + 0.02);
      pushQuad(B.fabric, p00, p10, p11, p01, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], sc);
      pushQuad(B.fabric, p01, p11, p10, p00, [0, 0, -1], [0, 0], [1, 0], [1, 1], [0, 1], sc);
      // Hanging front valance drop
      const v0 = f.pt(u0, -hd - 0.46, hFront - 0.18);
      const v1 = f.pt(u1, -hd - 0.46, hFront - 0.18);
      pushQuad(B.fabric, v0, v1, p10, p00, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], sc);
      pushQuad(B.fabric, p00, p10, v1, v0, [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], sc);
    }

    // Warm glowing hanging stall lanterns under the front eaves (2 per stall)
    for (const lu of [-hw * 0.48, hw * 0.48]) {
      const lp = f.pt(lu, -hd - 0.12, hFront - 0.04);
      addCyl(B.wood, lp[0], lp[1], lp[2] - 0.26, lp[2], 0.012, 0.012, 5, cIron);
      addCyl(B.brass, lp[0], lp[1], lp[2] - 0.30, lp[2] - 0.24, 0.11, 0.04, 8, cBrass);
      addSphere(B.glow, lp[0], lp[1], lp[2] - 0.40, 0.095, 0.095, 0.125, 8, 5, cGlow);
    }

    // ---- Kind-Specific Handcrafted Goods & Props ----
    const cy = -hd + 0.40; // counter centerline
    let vendorStand = null;
    if (kind === 'chai') {
      // The turned kit: patila of chai on its mud chulha (embers in the fire-mouth), stacked and drying kulhads,
      // two poured and waiting, a bare bulb over the patila; the kettle at the main tapri is its own mesh so the
      // [E] ritual can lift and pour it.
      const kit = addChaiKit(B, f, { top: 0.94, cy, rnd, bulbZ: 1.98 });
      // the main tapri's brass wind chime, hung under the awning's front edge at the counter's right end
      if (label === 'chai-tapri') {
        const cp = f.pt(hw - 0.12, -hd - 0.26, 0);
        kit.chime = addWindChime(B.brass, cp[0], cp[1], cp[2] + 2.60);
      }
      const st = { f, hw, hd, uSpan: w + 0.46, label, kit };
      chaiStalls.push(st);
      if (label === 'chai-tapri') vendorStand = kit.vendorPos;
      if (label !== 'chai-tapri') addKettle(B.brass, kit.kettleRest.pos[0], kit.kettleRest.pos[1], kit.kettleRest.pos[2], kit.kettleRest.yaw);
      for (const src of kit.steam) steamSources.push({ ...src, stall: st });
      const tp = f.pt(1.25, cy, 0.94);
      addCyl(B.brass, tp[0], tp[1], tp[2], tp[2] + 0.04, 0.26, 0.24, 12, cBrass);
      for (let m = 0; m < 5; m++) {
        const a = (m / 5) * Math.PI * 2;
        addSphere(B.wares, tp[0] + Math.cos(a) * 0.11, tp[1] + Math.sin(a) * 0.11, tp[2] + 0.09, 0.065, 0.055, 0.055, 6, 4, cBread);
      }
      // Hanging marigold toran garland across the chai stall eaves!
      for (let g = 0; g < 9; g++) {
        const t = g / 8;
        const u = -hw + 0.22 + t * (w - 0.44);
        const sag = Math.sin(t * Math.PI) * 0.24;
        const gp = f.pt(u, -hd - 0.36, hFront - 0.24 - sag);
        addSphere(B.wares, gp[0], gp[1], gp[2], 0.075, 0.075, 0.075, 6, 4, g % 2 === 0 ? cMarigoldA : cMarigoldB);
      }
    } else if (kind === 'flowers') {
      // Tiered marigold, jasmine & lotus floral market overflowing in terracotta urns + hanging garlands!
      const cols = [cMarigoldA, cLotus, cMarigoldB, cJasmine, cLotus, cMarigoldA];
      for (let k = 0; k < 6; k++) {
        const u = -hw + 0.38 + k * ((w - 0.76) / 5);
        const p = f.pt(u, cy, 0.94);
        addCyl(B.wares, p[0], p[1], p[2], p[2] + 0.26, 0.11, 0.15, 8, k % 2 === 0 ? cClay : cCobaltPot);
        addSphere(B.wares, p[0], p[1], p[2] + 0.34, 0.20, 0.19, 0.16, 7, 5, cols[k]);
        addSphere(B.wares, p[0], p[1], p[2] + 0.28, 0.22, 0.20, 0.09, 6, 4, cLeaf);
      }
      // Vertical hanging marigold & jasmine flower garlands framing both front posts!
      for (const su of [-1, 1]) {
        for (let h = 0; h < 7; h++) {
          const gp = f.pt(su * (hw - 0.26), -hd - 0.12, hFront - 0.24 - h * 0.16);
          addSphere(B.wares, gp[0], gp[1], gp[2], 0.07, 0.07, 0.08, 6, 4, h % 3 === 0 ? cJasmine : h % 2 === 0 ? cMarigoldA : cMarigoldB);
        }
      }
      // Ground baskets in front of flower stall
      for (const u of [-0.85, 0.85]) {
        const bp = f.pt(u, -hd - 0.24, 0.06);
        addCyl(B.wares, bp[0], bp[1], bp[2], bp[2] + 0.32, 0.18, 0.24, 9, cClay);
        addSphere(B.wares, bp[0], bp[1], bp[2] + 0.38, 0.24, 0.24, 0.18, 7, 5, u < 0 ? cMarigoldA : cLotus);
      }
    } else if (kind === 'pottery') {
      // Terracotta amphorae, cobalt glazed bowls & shimmering brass lanterns!
      for (let k = 0; k < 5; k++) {
        const u = -hw + 0.42 + k * ((w - 0.84) / 4);
        const p = f.pt(u, cy, 0.94);
        const isCob = k % 2 === 1;
        addCyl(B.wares, p[0], p[1], p[2], p[2] + 0.18, 0.10, 0.16, 9, isCob ? cCobaltPot : cClay);
        addCyl(B.wares, p[0], p[1], p[2] + 0.18, p[2] + 0.34, 0.16, 0.08, 9, isCob ? cCobaltPot : cClay);
      }
      // Back-shelf glowing brass & ceramic craft vessels
      for (let k = 0; k < 4; k++) {
        const u = -hw + 0.55 + k * ((w - 1.1) / 3);
        const sp = f.pt(u, hd - 0.24, 1.15);
        addCyl(B.brass, sp[0], sp[1], sp[2], sp[2] + 0.28, 0.10, 0.13, 8, cBrass);
        const lp = f.pt(u, -hd + 0.22, hFront - 0.34);
        addSphere(B.glow, lp[0], lp[1], lp[2], 0.085, 0.085, 0.11, 7, 5, cGlow);
      }
    } else if (kind === 'fruit' || kind === 'spices') {
      // Tilted crate pyramids of mangoes/oranges/pomegranates OR conical Indian spice mounds!
      const pal = kind === 'spices'
        ? [cSpiceGold, cSpiceRed, cSpiceGreen, cMarigoldA, cBread]
        : [cMarigoldA, cSpiceRed, cSpiceGreen, cMarigoldB, cLotus];
      for (let k = 0; k < 5; k++) {
        const u = -hw + 0.40 + k * ((w - 0.80) / 4);
        // >>> dream-market: an open slatted crate (bottom, corner posts, two gapped slats a side) with fruit heaped in it
        if (dreamMk && kind === 'fruit') {
          const cw = 0.23, z0 = 0.94, tone = k % 2 ? cTeak : mul3(cTeak, 1.12);
          // gapped slats: two on the customer's side, one on the others (the fruit hides the floor; the slats meet at
          // the corners, no posts)
          for (const zz of [z0 + 0.02, z0 + 0.12]) f.box(B.wood, u - cw, cy - cw, zz, u + cw, cy - cw + 0.012, zz + 0.06, tone, 1.0);
          f.box(B.wood, u - cw, cy + cw - 0.012, z0 + 0.08, u + cw, cy + cw, z0 + 0.16, tone, 1.0);
          f.box(B.wood, u - cw, cy - cw, z0 + 0.08, u - cw + 0.012, cy + cw, z0 + 0.16, tone, 1.0);
          f.box(B.wood, u + cw - 0.012, cy - cw, z0 + 0.08, u + cw, cy + cw, z0 + 0.16, tone, 1.0);
          // heaped fruit: four round the rim and one crowning them, each a little different in size and ripeness
          for (let j = 0; j < 4; j++) {
            const a = (j / 4) * Math.PI * 2 + 0.6, p = f.pt(u + Math.cos(a) * 0.1, cy + Math.sin(a) * 0.1, z0 + 0.17), r = 0.085 * (0.92 + rnd() * 0.16);
            addSphere(B.wares, p[0], p[1], p[2], r, r, r * 0.9, 6, 4, mul3(pal[k], 0.88 + rnd() * 0.2));
          }
          const tp = f.pt(u, cy, z0 + 0.27);
          addSphere(B.wares, tp[0], tp[1], tp[2], 0.08, 0.08, 0.075, 6, 4, pal[k]);
          continue;
        }
        // <<< dream-market
        f.box(B.wood, u - 0.24, cy - 0.24, 0.94, u + 0.24, cy + 0.24, 1.08, cTeak, 1.0);
        const mp = f.pt(u, cy, 1.08);
        if (kind === 'spices') {
          // Iconic tall colorful spice cones in brass bowls!
          addCyl(B.brass, mp[0], mp[1], mp[2], mp[2] + 0.07, 0.18, 0.22, 10, cBrass);
          addCyl(B.wares, mp[0], mp[1], mp[2] + 0.06, mp[2] + 0.28, 0.19, 0.02, 10, pal[k]);
        } else {
          // Pyramid of plump fruit spheres
          for (let j = 0; j < 4; j++) {
            const a = (j / 4) * Math.PI * 2;
            addSphere(B.wares, mp[0] + Math.cos(a) * 0.09, mp[1] + Math.sin(a) * 0.09, mp[2] + 0.07, 0.075, 0.075, 0.075, 6, 4, pal[k]);
          }
          addSphere(B.wares, mp[0], mp[1], mp[2] + 0.16, 0.075, 0.075, 0.075, 6, 4, pal[k]);
        }
      }
    } else if (kind === 'bakery') {
      // Golden crusty loaves, pastry trays & brass tiered mithai stand
      for (let k = 0; k < 4; k++) {
        const u = -hw + 0.45 + k * ((w - 0.90) / 3);
        const bp = f.pt(u, cy, 0.95);
        addCyl(B.brass, bp[0], bp[1], bp[2], bp[2] + 0.03, 0.22, 0.22, 10, cBrass);
        addSphere(B.wares, bp[0], bp[1], bp[2] + 0.10, 0.16, 0.12, 0.09, 7, 5, k % 2 === 0 ? cBread : cPastry);
      }
      const sp = f.pt(0, hd - 0.24, 1.15);
      addCyl(B.brass, sp[0], sp[1], sp[2], sp[2] + 0.36, 0.14, 0.12, 10, cBrass);
    } else if (kind === 'textiles') {
      // Rolled colorful handloom silk bolts & hanging woven scarves
      const tCols = [cMarigoldA, cLotus, cCobaltPot, cSpiceRed, cSpiceGreen];
      for (let k = 0; k < 5; k++) {
        const u = -hw + 0.40 + k * ((w - 0.80) / 4);
        const p = f.pt(u, cy, 0.96);
        addCyl(B.fabric, p[0], p[1], p[2], p[2] + 0.42, 0.09, 0.09, 8, tCols[k]);
        // Hanging vertical textile drape along back bar
        f.box(B.fabric, u - 0.16, hd - 0.14, 1.10, u + 0.16, hd - 0.06, 2.08, tCols[(k + 2) % tCols.length], 1.0);
      }
    } else if (kind === 'gelato') {
      // Pastel kulfi / gelato counter with brass dome lids!
      f.box(B.wares, -hw + 0.24, cy - 0.26, 0.94, hw - 0.24, cy + 0.26, 1.14, cCream, 1.0);
      for (const u of [-0.65, 0, 0.65]) {
        const gp = f.pt(u, cy, 1.14);
        addSphere(B.brass, gp[0], gp[1], gp[2] + 0.03, 0.16, 0.16, 0.12, 9, 6, cBrass);
      }
    } else if (kind === 'books') {
      // Tiered vintage books & postcards
      const bCols = [cCobaltPot, cTerra, cLeaf, cMarigoldA, cLotus];
      for (let k = 0; k < 10; k++) {
        const u = -hw + 0.28 + k * ((w - 0.56) / 9);
        f.box(B.wares, u - 0.06, cy - 0.14, 0.94, u + 0.06, cy + 0.12, 1.24 + (k % 3) * 0.05, bCols[k % bCols.length], 1.0);
      }
    } else if (kind === 'diya_stand') {
      // Trays of terracotta diyas + glowing sample lamps + marigold garlands for Bhojtal Ghat!
      for (let k = 0; k < 6; k++) {
        const u = -hw + 0.36 + k * ((w - 0.72) / 5);
        const p = f.pt(u, cy, 0.94);
        addCyl(B.wares, p[0], p[1], p[2], p[2] + 0.06, 0.11, 0.15, 8, cClay);
        addSphere(B.glow, p[0], p[1], p[2] + 0.11, 0.045, 0.045, 0.065, 6, 4, cGlow);
      }
      for (const su of [-1, 1]) {
        const bp = f.pt(su * 0.85, -hd - 0.22, 0.06);
        addCyl(B.wares, bp[0], bp[1], bp[2], bp[2] + 0.28, 0.17, 0.22, 8, cClay);
        addSphere(B.wares, bp[0], bp[1], bp[2] + 0.34, 0.22, 0.22, 0.16, 7, 5, cMarigoldA);
      }
    } else {
      // Brass bells & wind-chimes craft booth
      for (let k = 0; k < 6; k++) {
        const u = -hw + 0.36 + k * ((w - 0.72) / 5);
        const bp = f.pt(u, -hd + 0.12, hFront - 0.38);
        addCyl(B.brass, bp[0], bp[1], bp[2] - 0.16, bp[2], 0.08, 0.025, 8, cBrass);
        addCyl(B.brass, bp[0], bp[1], 0.94, 1.18, 0.09, 0.05, 8, cBrass);
      }
    }

    // Solid obstacle box for Activa & Walker collision
    f.box(obstacleB, -hw - 0.05, -hd - 0.05, 0, hw + 0.05, hd + 0.05, 2.5);
    marketObstacles.push({ kind: 'obb', cx: x, cy: y, hx: hw + 0.18, hy: hd + 0.18, yaw, label });

    // Record vendor stand point (behind counter) and customer browse point (in front)
    const vPt = vendorStand || f.pt(0, hd * 0.35, 0);
    const cPt = f.pt(0, -hd - 1.05, 0);
    stallAnchors.push({
      label, kind,
      vendorPos: [vPt[0], vPt[1]],
      vendorYaw: yaw + Math.PI, // vendor faces customer (-V -> Three.js heading)
      customerPos: [cPt[0], cPt[1]],
      customerYaw: yaw,
    });
  }

  // ---- Helper: Vintage 2-Wheeled Wooden Flower Pushcart ----
  function addFlowerCart(x, y, yaw = 0) {
    const z = zLand(x, y) + 0.025;
    const f = new Frame2D(x, y, z, yaw);
    // Two vertical upright spoked wooden wheels on left/right sides (local ±V) + front support legs
    for (const sv of [-0.60, 0.60]) {
      const wSegs = 12, wr = 0.36;
      for (let k = 0; k < wSegs; k++) {
        const a0 = (k / wSegs) * Math.PI * 2;
        const a1 = ((k + 1) / wSegs) * Math.PI * 2;
        const p0 = f.pt(Math.cos(a0) * wr, sv, wr + Math.sin(a0) * wr);
        const p1 = f.pt(Math.cos(a1) * wr, sv, wr + Math.sin(a1) * wr);
        addBeam(B.wood, p0, p1, 0.036, cTeakDark, 5);
        if (k % 2 === 0) addBeam(B.wood, f.pt(0, sv, wr), p0, 0.018, cTeak, 4);
      }
    }
    for (const sv of [-0.46, 0.46]) {
      f.cyl(B.wood, 0.78, sv, 0.0, 0.46, 0.036, 0.032, 6, cTeakDark);
      f.cyl(B.wood, -0.78, sv, 0.0, 0.46, 0.036, 0.032, 6, cTeakDark);
    }
    f.box(B.wood, -0.95, -0.54, 0.44, 0.95, 0.54, 0.88, cTeak, 1.2);
    // Push handles
    addBeam(B.wood, f.pt(0.95, -0.44, 0.68), f.pt(1.48, -0.44, 0.80), 0.032, cTeakDark, 5);
    addBeam(B.wood, f.pt(0.95,  0.44, 0.68), f.pt(1.48,  0.44, 0.80), 0.032, cTeakDark, 5);
    // Overflowing marigold, rose & lavender bouquets on top
    const cols = [cMarigoldA, cLotus, cMarigoldB, cJasmine, cLotus, cMarigoldA];
    for (let k = 0; k < 6; k++) {
      const u = -0.68 + (k % 3) * 0.68;
      const v = k < 3 ? -0.24 : 0.24;
      const p = f.pt(u, v, 0.90);
      addSphere(B.wares, p[0], p[1], p[2] + 0.06, 0.26, 0.22, 0.16, 7, 5, cLeaf);
      addSphere(B.wares, p[0], p[1], p[2] + 0.18, 0.22, 0.20, 0.16, 7, 5, cols[k]);
    }
    // Small striped mini-umbrella shading the cart
    const up = f.pt(0, 0, 0.86);
    addCyl(B.wood, up[0], up[1], up[2], up[2] + 1.55, 0.028, 0.024, 6, cTeak);
    addCyl(B.fabric, up[0], up[1], up[2] + 1.22, up[2] + 1.62, 1.15, 0.05, 10, AWNING_THEMES.saffron[0]);
    f.box(obstacleB, -1.0, -0.66, 0, 1.4, 0.66, 1.6);
    marketObstacles.push({ kind: 'obb', cx: x, cy: y, hx: 1.25, hy: 0.78, yaw, label: 'flower-cart' });
  }

  // ---- Helper: Candlelit Outdoor Waterfront Café Bistro Table + Optional Umbrella ----
  // 'facing': two chairs across the table from each other (sat on in place). 'lakeside': both chairs side by side
  // facing the lake (south), the table between them at the elbow; these are walked up to and lowered onto like a
  // bench (sequence: true), gone round on the open side, and the chai ritual carries its cup to one of them.
  let cafeTableIdx = 0;
  function addCafeTable(x, y, withUmbrella = true, theme = 'terracotta', layout = 'facing') {
    const z = zLand(x, y) + 0.025;
    const tIdx = cafeTableIdx++;
    const lakeside = layout === 'lakeside';
    addCyl(B.wood, x, y, z, z + 0.74, 0.045, 0.045, 7, cIron);
    addCyl(B.wood, x, y, z, z + 0.05, 0.28, 0.24, 10, cIron);
    addCyl(B.wood, x, y, z + 0.74, z + 0.80, 0.54, 0.54, 14, cTeak);
    // Warm glass candle + kulhads of chai, half drunk (by the lake, one at the back of the table, leaving each
    // sitter's side clear for a cup)
    addSphere(B.glow, x, y, z + 0.87, 0.045, 0.045, 0.068, 6, 4, cGlow);
    if (lakeside) {
      addKulhad(B, x - 0.06, y + 0.26, z + 0.80, { fill: 0.45, segs: 12 });
    } else {
      addKulhad(B, x + 0.22, y + 0.12, z + 0.80, { fill: 0.55, segs: 12 });
      addKulhad(B, x - 0.22, y - 0.12, z + 0.80, { fill: 0.4, segs: 12 });
    }
    // 2 simple bistro chairs (registered sittable seat anchors): [cx, cy, facing x, facing y, side to go round on]
    const chairs = lakeside
      ? [[x + 0.80, y + 0.04, 0, -1, -1], [x - 0.80, y + 0.04, 0, -1, 1]]
      : [0.35, Math.PI + 0.35].map((a) => [x + Math.cos(a) * 0.78, y + Math.sin(a) * 0.78, -Math.cos(a), -Math.sin(a), 0]);
    const tableTop = s2t(x, y, z + 0.80);
    for (let ci = 0; ci < chairs.length; ci++) {
      const [cx, cy, fx, fy, aroundSide] = chairs[ci];
      addCyl(B.wood, cx, cy, z, z + 0.44, 0.03, 0.03, 6, cIron);
      addCyl(B.wood, cx, cy, z + 0.44, z + 0.49, 0.21, 0.21, 9, cTeak);
      const bx = cx - fx * 0.18, by = cy - fy * 0.18;
      addCyl(B.wood, bx, by, z + 0.46, z + 0.84, 0.025, 0.025, 5, cIron);
      // the chair (seat and back post) is solid for walking
      addRotBox(obstacleB, cx - fx * 0.07, cy - fy * 0.07, z + 0.45, 0.5, 0.46, 0.9, Math.atan2(fy, fx), [1, 1, 1]);
      // Avatar forward (-sin(yaw), +cos(yaw)) points along the chair's facing
      const faceYaw = Math.atan2(-fx, fy);
      const p = s2t(cx, cy, z);
      // where to stand up to: in front of a lakeside chair; behind one tucked in at the table
      const sv = lakeside ? 0.62 : -0.62;
      const stand = s2t(cx + fx * sv, cy + fy * sv, z);
      marketSeats.push({
        id: `seat-market-cafe-${tIdx}-${ci}`,
        label: lakeside ? 'Lakeside Café Chair' : 'Waterfront Café Bistro Chair',
        position: p,
        pos: p,
        standPos: stand,
        floor: 0,
        seatH: 0.48,
        seatTop: 0.48,
        yaw: faceYaw,
        style: 'chair',
        roomId: 'outdoors',
        outdoor: true,
        table: tableTop.clone(),
        ...(lakeside ? { sequence: true, aroundSide, halfWidth: 0.24 } : {}),
      });
    }
    if (withUmbrella) {
      const [colA] = AWNING_THEMES[theme] || AWNING_THEMES.terracotta;
      addCyl(B.wood, x, y, z + 0.80, z + 2.45, 0.026, 0.022, 6, cTeak);
      addCyl(B.fabric, x, y, z + 2.08, z + 2.52, 1.32, 0.05, 10, colA);
    }
    addCyl(obstacleB, x, y, z, z + 1.2, 0.58, 0.58, 10, [1, 1, 1]);
    if (lakeside) marketObstacles.push({ kind: 'obb', cx: x, cy: y + 0.06, hx: 1.12, hy: 0.42, yaw: 0, label: 'market-cafe-table' });
    else marketObstacles.push({ kind: 'circle', cx: x, cy: y, r: 0.98, label: 'market-cafe-table' });
  }

  // ---- Helper: Overhead Catenary Fairy-Light & Festive Pennant String ----
  function addFairyString(pA, pB, sag = 0.52, withPennants = true) {
    const segs = 10;
    const penCols = [
      AWNING_THEMES.saffron[0], AWNING_THEMES.rose[0], AWNING_THEMES.indigo[0],
      AWNING_THEMES.sage[0], AWNING_THEMES.terracotta[0],
    ];
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const s0 = Math.sin(t0 * Math.PI) * sag;
      const s1 = Math.sin(t1 * Math.PI) * sag;
      const q0 = [pA[0] + (pB[0] - pA[0]) * t0, pA[1] + (pB[1] - pA[1]) * t0, pA[2] + (pB[2] - pA[2]) * t0 - s0];
      const q1 = [pA[0] + (pB[0] - pA[0]) * t1, pA[1] + (pB[1] - pA[1]) * t1, pA[2] + (pB[2] - pA[2]) * t1 - s1];
      addBeam(B.wood, q0, q1, 0.011, cIron, 4);
      if (i > 0) {
        addSphere(B.glow, q0[0], q0[1], q0[2] - 0.075, 0.058, 0.058, 0.072, 6, 4, cGlow);
      }
      if (withPennants && i > 0 && i < segs - 1) {
        const mid = [(q0[0] + q1[0]) * 0.5, (q0[1] + q1[1]) * 0.5, (q0[2] + q1[2]) * 0.5 - 0.24];
        const pc = penCols[i % penCols.length];
        pushTri(B.fabric, q0, q1, mid, [0, -1, 0], [0, 1], [1, 1], [0.5, 0], pc);
        pushTri(B.fabric, q1, q0, mid, [0, 1, 0], [1, 1], [0, 1], [0.5, 0], pc);
      }
    }
  }

  // =========================================================================
  // 1. MAIN LAKESIDE BAZAAR SQUARE (Hero-East Waterfront Meadow, x: 25..41, y: -15.5..-4.2)
  // =========================================================================
  {
    const mz = zLand(33.2, -10.0);
    // Warm limestone & terracotta courtyard paving apron seamlessly joining the Grand Promenade!
    addBox(B.wares, 25.0, -16.1, mz - 0.06, 41.2, -4.0, mz + 0.028, cPlaster, 2.2);
    addBox(B.wares, 25.6, -15.6, mz - 0.04, 40.6, -4.5, mz + 0.032, cLime, 2.0);
    addBox(B.wares, 25.0, -16.1, mz - 0.03, 41.2, -15.55, mz + 0.035, cTerra, 1.4);
    addBox(walkB, 25.0, -16.1, mz - 0.04, 41.2, -4.0, mz + 0.036);

    // Back row (facing South toward Lago Sereno, yaw = 0). Stall anchors 0..2; life.js vendors staff 0 (chai) & 2 (pottery)
    addStall({ x: 30.0, y: -5.4, yaw: 0.0, w: 3.4, d: 2.0, theme: 'saffron',    kind: 'chai',     label: 'chai-tapri' });
    addStall({ x: 34.2, y: -5.4, yaw: 0.0, w: 3.3, d: 2.0, theme: 'rose',       kind: 'flowers',  label: 'marigold-flowers' });
    addStall({ x: 38.2, y: -5.4, yaw: 0.0, w: 3.2, d: 2.0, theme: 'indigo',     kind: 'pottery',  label: 'artisan-pottery' });

    // West wing (facing East into square, yaw = Math.PI * 0.5). Stall anchors 3..4; life.js vendor staffs 4 (spice)
    addStall({ x: 26.6, y: -9.4,  yaw: Math.PI * 0.5, w: 3.2, d: 1.9, theme: 'terracotta', kind: 'fruit',   label: 'orchard-fruit' });
    addStall({ x: 26.6, y: -13.2, yaw: Math.PI * 0.5, w: 3.2, d: 1.9, theme: 'sage',       kind: 'spices',  label: 'spice-apothecary' });

    // East wing (facing West into square, yaw = -Math.PI * 0.5). Stall anchors 5..6 (unstaffed)
    addStall({ x: 39.8, y: -9.4,  yaw: -Math.PI * 0.5, w: 3.2, d: 1.9, theme: 'rose',       kind: 'bakery',   label: 'lakeside-bakery' });
    addStall({ x: 39.8, y: -13.2, yaw: -Math.PI * 0.5, w: 3.2, d: 1.9, theme: 'ochre',      kind: 'textiles', label: 'handloom-shawls' });

    // Centerpiece Flower Pushcart + 4 Waterfront Café Bistro Tables
    addFlowerCart(33.2, -9.8, 0.28);
    addCafeTable(30.2, -10.8, true,  'saffron');
    addCafeTable(36.2, -10.8, true,  'indigo');
    addCafeTable(30.4, -14.0, false, 'terracotta', 'lakeside');
    addCafeTable(36.2, -14.0, false, 'rose', 'lakeside');

    // 6 Slim timber fairy-light mast poles framing the Bazaar Square + criss-cross catenary lights & bunting!
    const poles = [
      [25.6, -15.4], [33.2, -15.4], [40.6, -15.4],
      [25.6, -4.4],  [33.2, -4.4],  [40.6, -4.4],
    ];
    for (const [px, py] of poles) {
      const pz = zLand(px, py);
      addCyl(B.wood, px, py, pz, pz + 3.95, 0.085, 0.068, 8, cTeakDark);
      addSphere(B.brass, px, py, pz + 4.02, 0.085, 0.085, 0.09, 7, 5, cBrass);
    }
    const ph = mz + 3.85;
    addFairyString([25.6, -15.4, ph], [40.6, -15.4, ph], 0.56, true);
    addFairyString([25.6, -15.4, ph], [33.2, -4.4, ph],  0.54, true);
    addFairyString([40.6, -15.4, ph], [33.2, -4.4, ph],  0.54, true);
    addFairyString([25.6, -4.4,  ph], [33.2, -15.4, ph], 0.50, false);
    addFairyString([40.6, -4.4,  ph], [33.2, -15.4, ph], 0.50, false);
    addFairyString([25.6, -9.8,  ph - 0.15], [40.6, -9.8, ph - 0.15], 0.52, true);

    // 3 Virtual pooled warm lights bathing the Main Bazaar Square at golden hour / dusk / night!
    marketLightDefs.push(
      { pos: s2t(30.2, -6.8, mz + 2.6),  color: 0xffb858, distance: 18, decay: 1.55, intensity: 0, priority: 2.8 },
      { pos: s2t(36.8, -7.8, mz + 2.6),  color: 0xffc46b, distance: 18, decay: 1.55, intensity: 0, priority: 2.6 },
      { pos: s2t(33.2, -13.2, mz + 3.2), color: 0xffbd5c, distance: 20, decay: 1.55, intensity: 0, priority: 2.8 },
    );
  }

  // =========================================================================
  // 2. VERONA TERRACE WATERFRONT MARKET WING (x: 47..62, leaving x in [52..56] open for Activa!)
  // =========================================================================
  {
    const vz = zLand(53.5, -14.0);
    addStall({ x: 49.0, y: -13.8, yaw: -0.22, w: 3.1, d: 1.9, theme: 'mint',       kind: 'gelato', label: 'kulfi-gelato-cart' });
    addStall({ x: 50.6, y: -10.8, yaw: -0.45, w: 2.9, d: 1.8, theme: 'sage',       kind: 'books',  label: 'postcard-bookshop' });
    addStall({ x: 58.6, y: -13.8, yaw:  0.18, w: 3.1, d: 1.9, theme: 'terracotta', kind: 'fruit',  label: 'verona-produce' });
    addStall({ x: 61.6, y: -12.0, yaw:  0.42, w: 3.0, d: 1.8, theme: 'ochre',      kind: 'bells',  label: 'brass-bells-craft' });

    // Overhead glowing festoon arch spanning across the Activa connector avenue!
    for (const px of [47.2, 62.6]) {
      addCyl(B.wood, px, -15.2, vz, vz + 4.15, 0.085, 0.068, 8, cTeakDark);
      addSphere(B.brass, px, -15.2, vz + 4.22, 0.085, 0.085, 0.09, 7, 5, cBrass);
    }
    addFairyString([47.2, -15.2, vz + 4.05], [62.6, -15.2, vz + 4.05], 0.58, true);
    marketLightDefs.push(
      { pos: s2t(54.0, -14.2, vz + 3.4), color: 0xffc064, distance: 18, decay: 1.6, intensity: 0, priority: 2.4 },
    );
  }

  // =========================================================================
  // 3. BELLAGIO SUNSET CHAI & CANDLE POCKET (x: -31.5..-23.5, y: -15.0..-10.6)
  // =========================================================================
  {
    const bz = zLand(-27.8, -12.6);
    addBox(B.wares, -32.2, -15.6, bz - 0.05, -23.0, -9.8, bz + 0.026, cLime, 1.8);
    addBox(walkB, -32.2, -15.6, bz - 0.04, -23.0, -9.8, bz + 0.032);
    addStall({ x: -27.8, y: -11.2, yaw: 0.0,   w: 3.3, d: 1.9, theme: 'saffron', kind: 'chai',    label: 'sunset-chai-corner' });
    addStall({ x: -24.2, y: -13.4, yaw: -0.55, w: 2.8, d: 1.8, theme: 'rose',    kind: 'flowers', label: 'alley-flower-stall' });
    addCafeTable(-30.6, -13.6, true,  'terracotta');
    addCafeTable(-27.4, -14.4, false, 'saffron');

    for (const [px, py] of [[-31.8, -15.2], [-23.4, -15.2]]) {
      addCyl(B.wood, px, py, bz, bz + 3.75, 0.075, 0.06, 7, cTeakDark);
    }
    addFairyString([-31.8, -15.2, bz + 3.65], [-23.4, -15.2, bz + 3.65], 0.42, true);
    marketLightDefs.push(
      { pos: s2t(-27.8, -12.8, bz + 2.7), color: 0xffb24c, distance: 16, decay: 1.6, intensity: 0, priority: 2.6 },
    );
  }

  // =========================================================================
  // 4. BHOJTAL GHAT DIYA & MARIGOLD STAND (South Shore facing Lago Sereno!)
  // =========================================================================
  if (!sampler.isWater(20.2, -127.8, 0.5)) {
    addStall({ x: 20.2, y: -127.8, yaw: Math.PI, w: 3.0, d: 1.8, theme: 'saffron', kind: 'diya_stand', label: 'bhojtal-diya-stand' });
  }

  // ---- Build 5 Batched PBR Static Meshes ----
  const woodTex = getNeutralTex(viewer, 'wood');
  const fabricTex = getNeutralTex(viewer, 'fabric');
  const stoneTex = getNeutralTex(viewer, 'stone');

  const woodMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: woodTex?.map || null, normalMap: woodTex?.normalMap || null,
    roughnessMap: woodTex?.roughnessMap || null, normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.62, metalness: 0.06, envMapIntensity: 0.85,
  });
  const fabricMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: fabricTex?.map || null, normalMap: fabricTex?.normalMap || null,
    roughness: 0.90, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.65,
  });
  patchCanopyFlutter(fabricMat, sharedUniforms);

  const waresMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.72, metalness: 0.02, envMapIntensity: 0.80,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.24, metalness: 0.86, envMapIntensity: 1.35,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#fff6de', emissive: new THREE.Color('#ffbe52'), emissiveIntensity: 0.8, roughness: 0.18,
  });
  // milky chai: a smooth wet surface that takes the sky (same program as the brass: vertex colours, no maps)
  const liquidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.0, envMapIntensity: 1.0 });
  // the chulha's embers: deep orange, breathing (same program as the glow)
  const emberMat = new THREE.MeshStandardMaterial({
    color: '#2a1208', emissive: new THREE.Color('#ff6f22'), emissiveIntensity: 1.2, roughness: 0.9,
  });
  liquidMat.name = 'vlc-market-chai';
  emberMat.name = 'vlc-market-embers';
  materials.push(woodMat, fabricMat, waresMat, brassMat, glowMat, liquidMat, emberMat);

  const matMap = { wood: woodMat, fabric: fabricMat, wares: waresMat, brass: brassMat, glow: glowMat, liquid: liquidMat, ember: emberMat };
  for (const [k, bk] of Object.entries(B)) {
    if (!bk.pos.length) continue;
    const g = buildBucketGeo(bk);
    geometries.push(g);
    const mesh = new THREE.Mesh(g, matMap[k]);
    mesh.castShadow = k !== 'glow' && k !== 'ember' && k !== 'liquid';
    mesh.receiveShadow = k !== 'glow' && k !== 'ember';
    mesh.name = `vlc-market-${k}`;
    group.add(mesh);
  }

  // ---- The tapri's kettle and the ritual's kulhad (their own meshes on the brass, clay and chai materials) ----
  const tapri = chaiStalls.find((st) => st.label === 'chai-tapri') || null;
  let heroKettle = null, heroKulhad = null;
  if (tapri) {
    heroKettle = makeHeroKettle(brassMat);
    const kr = tapri.kit.kettleRest;
    heroKettle.mesh.position.copy(s2t(kr.pos[0], kr.pos[1], kr.pos[2]));
    heroKettle.mesh.rotation.y = kr.yaw;
    heroKettle.mesh.receiveShadow = true;
    group.add(heroKettle.mesh);
    heroKulhad = makeHeroKulhad(waresMat, liquidMat);
    heroKulhad.group.visible = false;
    group.add(heroKulhad.group);
  }

  // ---- Steam: curl-noise puffs off every patila and waiting cup, plus two slots the ritual drives (1 draw) ----
  const STEAM_KIND = {
    patila: { count: 32, radius: 0.08, rise: 0.9, size0: 0.15, size1: 0.54, life: 3.4, curl: 0.13, strength: 0.95 },
    kulhad: { count: 10, radius: 0.016, rise: 0.34, size0: 0.04, size1: 0.14, life: 2.4, curl: 0.05, strength: 0.6 },
    pour: { count: 8, radius: 0.012, rise: 0.28, size0: 0.03, size1: 0.12, life: 1.3, curl: 0.04, strength: 0 },
    // the cup in Nathan's hand, seen from a shoulder's length: thin wisps, not puffs
    held: { count: 10, radius: 0.014, rise: 0.30, size0: 0.028, size1: 0.10, life: 2.0, curl: 0.07, strength: 0 },
  };
  const steamDefs = steamSources.map((src) => ({ ...STEAM_KIND[src.kind], pos: s2t(...src.pos), src }));
  const RITUAL_POUR = steamDefs.length, RITUAL_CUP = steamDefs.length + 1;
  if (tapri) {
    const sp = tapri.kit.servePos;
    steamDefs.push({ ...STEAM_KIND.pour, pos: s2t(sp[0], sp[1], sp[2] + 0.08), src: { stall: tapri, ritual: 'pour' } });
    steamDefs.push({ ...STEAM_KIND.held, pos: s2t(sp[0], sp[1], sp[2] + 0.08), src: { stall: tapri, ritual: 'cup' } });
  }
  const steam = buildSteam(steamDefs, sharedUniforms, { seed: (spec.seed || 20261207) ^ 0x7ea });
  geometries.push(steam.mesh.geometry);
  materials.push(steam.mesh.material);
  steam.mesh.name = 'vlc-market-steam';
  group.add(steam.mesh);
  const bulbs = chaiStalls.map((st) => ({ pos: s2t(...st.kit.bulb), intensity: 0 }));
  steam.setLamps(bulbs, '#ffb36b');

  const walkGeo = buildBucketGeo(walkB, { withColor: false });
  const obsGeo = buildBucketGeo(obstacleB, { withColor: false });
  geometries.push(walkGeo, obsGeo);

  // Whether the sun reaches a point under a stall's sloped awning (plan coordinates; s = toward the sun, plan).
  function underAwning(st, px, py, pz, sx, sy, sz) {
    const f = st.f, dx = px - f.ox, dy = py - f.oy;
    const u = dx * f.c + dy * f.s, v = -dx * f.s + dy * f.c, w = pz - f.oz;
    const su = sx * f.c + sy * f.s, sv = -sx * f.s + sy * f.c;
    const vF = -st.hd - 0.46, wF = 2.64, vB = st.hd + 0.32, wB = 2.28;
    const k = (wB - wF) / (vB - vF);
    const den = sz - k * sv;
    if (Math.abs(den) < 1e-6) return false;
    const t = (wF + k * (v - vF) - w) / den;
    if (t <= 0) return false;
    const hu = u + t * su, hv = v + t * sv;
    return Math.abs(hu) <= st.uSpan * 0.5 && hv >= vF && hv <= vB;
  }
  const _sunPlan = [0, 0, 1];
  function plumeSunVis(def, sx, sy, sz) {
    if (sz <= 0.0) return 0;
    const st = def.src.stall;
    if (!st) return 1;
    const p = def.pos; // scene
    let lit = 0;
    for (const h of [0.15, 0.4, 0.7]) if (!underAwning(st, p.x, -p.z, p.y + h * def.rise, sx, sy, sz)) lit++;
    return lit / 3;
  }

  const _sunRad = new THREE.Color();
  const _amb = new THREE.Color();
  const _tmpC = new THREE.Color();
  let lampLevel = 0, emberLevel = 1.1, sunVisKey = '';
  // ambient seen by a puff: the sky hemisphere and the environment. STEAM_AMB_K matches it to what a white matte
  // sphere at the tapri plume actually receives with the sun off (measured: 0.41 day, 0.41 golden, 0.35 dusk).
  const STEAM_AMB_ENV = 0.55, STEAM_AMB_K = 0.4;
  function updateSteamLight(clockHour, rain) {
    const env = viewer.env;
    if (env?.sun) _sunRad.copy(env.sun.color).multiplyScalar(env.sun.intensity * (1 - 0.8 * rain));
    else _sunRad.setRGB(0, 0, 0);
    _amb.setRGB(0, 0, 0);
    if (env?.bounce) {
      _amb.copy(env.bounce.color).add(_tmpC.copy(env.bounce.groundColor)).multiplyScalar(0.5 * env.bounce.intensity);
    }
    const envInt = (env?.ownSkyLevel && env.grade?.env) || (viewer.scene?.environmentIntensity ?? 0.5);
    if (env?.fog?.color) {
      const c = env.fog.color, y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      _tmpC.setRGB(y + (c.r - y) * 0.45, y + (c.g - y) * 0.45, y + (c.b - y) * 0.45);
      _amb.add(_tmpC.multiplyScalar(envInt * STEAM_AMB_ENV));
    }
    // steam condenses more thickly in cool, damp air: mornings, evenings, rain
    const cool = Math.max(rain > 0.2 ? 1 : 0, 1 - THREE.MathUtils.smoothstep(clockHour, 7.5, 9.5), THREE.MathUtils.smoothstep(clockHour, 16.8, 18.4));
    _amb.multiplyScalar(STEAM_AMB_K);
    steam.setLight({ sun: _sunRad, ambient: _amb, lamp: lampLevel, opacity: 0.72 + 0.28 * cool });
    // sun visibility under the awnings changes slowly; recompute when the sun has moved
    const sd = sharedUniforms?.uSunDir?.value || env?.sunDir;
    if (sd) {
      const sx = sd.x, sy = -sd.z, sz = sd.y;
      const key = `${sx.toFixed(2)},${sy.toFixed(2)},${sz.toFixed(2)}`;
      if (key !== sunVisKey) {
        sunVisKey = key;
        steamDefs.forEach((def, i) => steam.setSunVis(i, plumeSunVis(def, sx, sy, sz)));
      }
    }
  }

  function update(time, { gradeName = 'day', rain = 0, clockHour = 16 } = {}) {
    updateSteamLight(clockHour, rain);
    // the embers breathe
    const br = 0.82 + 0.12 * Math.sin(time * 2.3) + 0.06 * Math.sin(time * 5.7 + 1.3);
    emberMat.emissiveIntensity = emberLevel * br;
  }

  function updateLighting(gradeName = 'day', rain = 0) {
    const dark = gradeName === 'sunset' || gradeName === 'dusk' || gradeName === 'night' || gradeName === 'aurora';
    glowMat.emissiveIntensity = gradeName === 'night' || gradeName === 'aurora'
      ? 7.8
      : gradeName === 'sunset'
        ? 7.2
        : dark
          ? 6.4
          : gradeName === 'golden'
            ? 3.2
            : 0.55 + rain * 2.2;
    waresMat.roughness = 0.72 * (1 - rain * 0.52);
    // the bulbs over the patilas scatter into the steam in step with the glow; the embers read stronger at dusk
    lampLevel = gradeName === 'night' || gradeName === 'aurora' ? 1.0 : gradeName === 'sunset' || gradeName === 'dusk' ? 0.85 : gradeName === 'golden' ? 0.35 : 0.06 + rain * 0.3;
    emberLevel = dark ? 1.8 : gradeName === 'golden' ? 1.4 : 1.1;
    const plInt = gradeName === 'sunset'
      ? 12.0
      : gradeName === 'night' || gradeName === 'aurora'
        ? 13.0
        : gradeName === 'dusk'
          ? 10.5
          : gradeName === 'golden'
            ? 4.8
            : rain * 3.2;
    for (const pl of marketLightDefs) pl.intensity = plInt;
  }

  update(0, {});

  return {
    group,
    walkGeometry: walkGeo,
    obstacleGeometry: obsGeo,
    marketObstacles,
    marketSeats,
    lightDefs: marketLightDefs,
    stallAnchors,
    nonShadowObjects: [steam.mesh],
    // where the market's sounds come from (scene coordinates): the tapri's simmering patila, its wind chime, and
    // the murmur of the bazaar square round the flower cart
    audioAnchors: tapri ? {
      simmer: s2t(...tapri.kit.steam[0].pos),
      chimes: tapri.kit.chime ? s2t(...tapri.kit.chime) : null,
      bazaar: s2t(33.2, -9.8, zLand(33.2, -9.8) + 1.6),
    } : null,
    // the main tapri's kit for the [E] chai ritual: its stall frame, kettle and cup meshes, and the steam slots
    chai: tapri ? {
      stall: tapri,
      kit: tapri.kit,
      kettle: heroKettle,
      kulhad: heroKulhad,
      steam,
      steamSlots: { pour: RITUAL_POUR, cup: RITUAL_CUP },
    } : null,
    steam,
    update,
    updateLighting,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      heroKettle?.dispose();
      heroKulhad?.dispose();
    },
  };
}
