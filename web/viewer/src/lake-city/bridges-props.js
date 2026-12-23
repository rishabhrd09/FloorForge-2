// Climbable arched limestone-and-teak footbridges, cantilevered teak viewing piers,
// Sunset Amphitheatre stone steps, ornate twin/triple-head Lake Garda charcoal streetlamps
// (with soft additive twilight ground halos!), carved lakeside benches, mossy waterfall boulders,
// and Spiaggia di Cristallo (1,400+ smooth pastel & translucent sea-glass pebbles!).
import { BENCH_META } from './seat-sequence.js';
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  Frame2D, addBeam, addBox, addCyl, addGraniteBoulder, addRotBox, addSphere,
  buildBucketGeo, makeBucket, pointInPoly, polyBounds, pushQuad, pushTri, rgb, s2t, samplePolyline,
} from './geo.js';
import {
  calibratedRgb, getDutchHerringboneBrickTex, getNeutralTex, getPietraDuraTex, getVenetianTravertineTex,
  patchGraniteRock, patchShorelineWetBand, patchTactilePaving,
} from './pbr.js';

// Pure deterministic RGBA DataTexture halo (100% immune to browser canvas anti-fingerprinting noise!)
function makeHaloTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.min(1, Math.hypot(dx, dy) * 2.0);
      const falloff = Math.pow(1.0 - r, 2.35);
      const a = Math.max(0, Math.min(255, Math.round(falloff * 112)));
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = Math.round(212 - r * 44);
      data[idx + 2] = Math.round(138 - r * 62);
      data[idx + 3] = a;
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function buildBridgesAndProps(viewer, spec, sampler, sharedUniforms = null) {
  const rnd = mulberry32(spec.seed ^ 0x9c2d17);
  const group = new THREE.Group();
  group.name = 'lake-city-bridges-props';
  const geometries = [];
  const materials = [];

  const B = {
    limestone: makeBucket(),
    stoneDark: makeBucket(),
    travertine: makeBucket(),
    pietraDura: makeBucket(),
    dutchBrick: makeBucket(),
    teak: makeBucket(),
    iron: makeBucket(),
    brass: makeBucket(),
    lampGlow: makeBucket(),
    rock: makeBucket(),
  };
  const walkB = makeBucket();
  const obstacleB = makeBucket();
  const haloCoords = []; // [x, y, z, radius]

  const cLime = calibratedRgb('#e0d8ca', 1.0, 0.42, 0.64);
  const cLimeWarm = calibratedRgb('#d6cbb7', 1.0, 0.36, 0.56);
  const cLimeShade = calibratedRgb('#b8ae9c', 1.0, 0.24, 0.44);
  const cMarble = calibratedRgb('#e5dfd3', 1.0, 0.46, 0.66);
  const cGranite = calibratedRgb('#8e8980', 1.0, 0.16, 0.30);
  const cGraniteCurb = calibratedRgb('#aea89d', 1.0, 0.24, 0.38);
  const cGraniteDark = calibratedRgb('#68645e', 1.0, 0.095, 0.20);
  const cDeckWhite = [1, 1, 1];
  const cDutchBrick = calibratedRgb('#9b5a46', 1.0, 0.11, 0.22);
  const cTeak = calibratedRgb('#825635', 1.0, 0.10, 0.20);
  const cSugi = calibratedRgb('#4f3827', 1.0, 0.056, 0.115);
  const cSugiLight = calibratedRgb('#6a4b33', 1.0, 0.075, 0.155);
  const cIron = calibratedRgb('#2d3238', 1.0, 0.036, 0.078);
  const cBrass = rgb('#c2a162');
  const cLamp = rgb('#ffe6b0');

  // Auto-oriented outward-normal triangle/quad emitters in plan Z-up coords (zero inverted masonry faces!)
  const norm3 = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const pushOutTri = (bk, a, b, c, outRef, col, uvA = [0, 0], uvB = [1, 0], uvC = [0.5, 1]) => {
    const nRaw = cross3(sub3(b, a), sub3(c, a));
    const nLen = Math.hypot(nRaw[0], nRaw[1], nRaw[2]);
    if (nLen < 1e-7) return;
    if (dot3(nRaw, outRef) >= 0) {
      pushTri(bk, a, b, c, [nRaw[0] / nLen, nRaw[1] / nLen, nRaw[2] / nLen], uvA, uvB, uvC, col);
    } else {
      pushTri(bk, a, c, b, [-nRaw[0] / nLen, -nRaw[1] / nLen, -nRaw[2] / nLen], uvA, uvC, uvB, col);
    }
  };
  const pushOutQuad = (bk, a, b, c, d, outRef, col, uvA = [0, 0], uvB = [1, 0], uvC = [1, 1], uvD = [0, 1], colTop = null) => {
    const nRaw = cross3(sub3(b, a), sub3(c, a));
    const nLen = Math.hypot(nRaw[0], nRaw[1], nRaw[2]);
    if (nLen < 1e-7) return;
    const ct = colTop || col;
    if (dot3(nRaw, outRef) >= 0) {
      pushQuad(bk, a, b, c, d, [nRaw[0] / nLen, nRaw[1] / nLen, nRaw[2] / nLen], uvA, uvB, uvC, uvD, col, col, ct, ct);
    } else {
      pushQuad(bk, b, a, d, c, [-nRaw[0] / nLen, -nRaw[1] / nLen, -nRaw[2] / nLen], uvB, uvA, uvD, uvC, col, col, ct, ct);
    }
  };

  // Architectural European / Lake Como hexagonal glazed bronze-iron bridge lantern (zero lollipop globe!)
  const addHeritageBridgeLantern = (wx, wy, zPedTop, lampCenterZ) => {
    const shaftTop = Math.max(zPedTop + 0.08, lampCenterZ - 0.16);
    const shaftH = shaftTop - zPedTop;
    // Molded cast-iron plinth foot & tapered fluted column
    addCyl(B.iron, wx, wy, zPedTop, zPedTop + 0.08, 0.105, 0.072, 8, cIron);
    if (shaftH > 0.24) {
      addCyl(B.iron, wx, wy, zPedTop + 0.08, shaftTop - 0.08, 0.052, 0.036, 8, cIron);
      // Decorative antique brass mid-collar ring
      const midZ = zPedTop + shaftH * 0.48;
      addCyl(B.brass, wx, wy, midZ - 0.025, midZ + 0.025, 0.058, 0.058, 8, cBrass);
    } else {
      addCyl(B.iron, wx, wy, zPedTop + 0.08, shaftTop, 0.056, 0.042, 8, cIron);
    }
    // Lower hexagonal lantern cradle collar
    const gBot = lampCenterZ - 0.14;
    const gTop = lampCenterZ + 0.15;
    addCyl(B.iron, wx, wy, shaftTop - 0.06, gBot + 0.01, 0.042, 0.108, 6, cIron);
    addCyl(B.brass, wx, wy, gBot - 0.015, gBot + 0.015, 0.114, 0.114, 6, cBrass);
    // Warm amber tapered hexagonal glazed lantern glass core
    addCyl(B.lampGlow, wx, wy, gBot + 0.01, gTop - 0.01, 0.092, 0.128, 6, cLamp);
    // 6 slender dark wrought-iron vertical cage ribs framing the glazed panels
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      const ca = Math.cos(a), sa = Math.sin(a);
      addBeam(B.iron, [wx + ca * 0.100, wy + sa * 0.100, gBot], [wx + ca * 0.136, wy + sa * 0.136, gTop], 0.012, cIron, 4);
    }
    // Upper hexagonal cornice ring + stepped bell-curved dark-iron hood + brass spire finial
    addCyl(B.iron, wx, wy, gTop - 0.015, gTop + 0.022, 0.144, 0.172, 6, cIron);
    addCyl(B.iron, wx, wy, gTop + 0.022, gTop + 0.135, 0.178, 0.048, 6, cIron);
    addCyl(B.brass, wx, wy, gTop + 0.135, gTop + 0.175, 0.046, 0.022, 6, cBrass);
    addCyl(B.brass, wx, wy, gTop + 0.175, gTop + 0.255, 0.016, 0.004, 6, cBrass);
  };

  // Smooth tangent-extruded sloped prism helper along a curved bridge Frame2D (ZERO staircase stepping!)
  const addSlopedBeam = (f, bk, u0, u1, v0, v1, z0Bot, z0Top, z1Bot, z1Top, colTop, colSide = null, uvScale = 0.55) => {
    const cs = colSide || colTop;
    const va = Math.min(v0, v1), vb = Math.max(v0, v1);
    const outPosV = [-f.s, f.c, 0];
    const outNegV = [f.s, -f.c, 0];
    const p00b = f.pt(u0, va, z0Bot), p10b = f.pt(u1, va, z1Bot);
    const p01b = f.pt(u0, vb, z0Bot), p11b = f.pt(u1, vb, z1Bot);
    const p00t = f.pt(u0, va, z0Top), p10t = f.pt(u1, va, z1Top);
    const p01t = f.pt(u0, vb, z0Top), p11t = f.pt(u1, vb, z1Top);
    // Top sloped face
    pushOutQuad(bk, p00t, p10t, p11t, p01t, [0, 0, 1], colTop,
      [u0 * uvScale, 0], [u1 * uvScale, 0], [u1 * uvScale, (vb - va) * uvScale], [u0 * uvScale, (vb - va) * uvScale]);
    // Bottom sloped soffit
    pushOutQuad(bk, p01b, p11b, p10b, p00b, [0, 0, -1], cs,
      [u0 * uvScale, 0], [u1 * uvScale, 0], [u1 * uvScale, (vb - va) * uvScale], [u0 * uvScale, (vb - va) * uvScale]);
    // +V and -V sloped side faces
    pushOutQuad(bk, p01b, p11b, p11t, p01t, outPosV, cs,
      [u0 * uvScale, 0], [u1 * uvScale, 0], [u1 * uvScale, 0.3], [u0 * uvScale, 0.3], colTop);
    pushOutQuad(bk, p10b, p00b, p00t, p10t, outNegV, cs,
      [u1 * uvScale, 0], [u0 * uvScale, 0], [u0 * uvScale, 0.3], [u1 * uvScale, 0.3], colTop);
  };

  // Sculpted Japanese antique-brass Giboshi bridge finial (classical Kyoto kōran jewel post cap!)
  const addGiboshiFinial = (wx, wy, zPostTop) => {
    addCyl(B.brass, wx, wy, zPostTop, zPostTop + 0.045, 0.088, 0.082, 8, cBrass);
    addCyl(B.brass, wx, wy, zPostTop + 0.045, zPostTop + 0.085, 0.072, 0.056, 8, cBrass);
    addSphere(B.brass, wx, wy, zPostTop + 0.145, 0.078, 0.078, 0.072, 8, 6, cBrass);
    addCyl(B.brass, wx, wy, zPostTop + 0.195, zPostTop + 0.275, 0.042, 0.008, 8, cBrass);
  };

  // ---- 1. World-Class European, Dutch, Venetian & Japanese Kyoto Bridges ----
  for (const br of spec.bridges) {
    const [x0, y0] = br.start;
    const [x1, y1] = br.end;
    const dx = x1 - x0, dy = y1 - y0;
    const span = Math.hypot(dx, dy);
    const yaw = Math.atan2(dy, dx);
    const style = br.style || 'dutch_italian_basalt';
    const isGrandBasalt = style === 'dutch_italian_basalt' || style === 'raj_marble_slate' || (style === 'limestone_teak' && span > 26);
    const isKyoto = style === 'kyoto_garden';
    const isVenetian = style === 'venetian_basalt';
    const segs = isGrandBasalt ? Math.max(24, Math.round(span / 1.15)) : Math.max(12, Math.round(span / 1.45));
    const hw = br.width * 0.5;
    const f = new Frame2D(x0, y0, br.baseZ, yaw);

    const archZ = (t) => Math.sin(t * Math.PI) * br.archRise;
    const outPosV = [-f.s, f.c, 0];
    const outNegV = [f.s, -f.c, 0];
    const fDirU = [f.c, f.s, 0];

    // ---- A. Flush Level Dutch Canal Crossing (`canal_flush`: Amsterdam clinker-brick herringbone deck + brick under-arch & honed limestone curbs!) ----
    if (style === 'canal_flush') {
      const zDeck = -0.552 - br.baseZ; // dead-level flush with Grand Promenade (-0.552 m)
      const hwFlush = Math.max(hw, 2.62);
      const brickHW = hwFlush - 0.24;
      pushQuad(walkB,
        f.pt(-0.6, -hwFlush, zDeck), f.pt(span + 0.6, -hwFlush, zDeck),
        f.pt(span + 0.6, hwFlush, zDeck), f.pt(-0.6, hwFlush, zDeck),
        [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);

      // Warm hand-laid Dutch herringbone terracotta-rose clinker-brick bridge surface (clean +1.1 cm above promenade, zero z-fighting!)
      const zSurf = zDeck + 0.011;
      pushQuad(B.dutchBrick,
        f.pt(0, -brickHW, zSurf), f.pt(span, -brickHW, zSurf),
        f.pt(span, brickHW, zSurf), f.pt(0, brickHW, zSurf),
        [0, 0, 1],
        [0, 0], [span * 0.44, 0], [span * 0.44, brickHW * 0.88], [0, brickHW * 0.88], cDeckWhite);
      // Tapered honed limestone threshold transition bands at both bridgeheads (flush 1.1 cm -> 0 cm ramp into promenade)
      for (const [uA, uB, zA, zB] of [[-0.42, 0.02, zDeck + 0.001, zSurf], [span - 0.02, span + 0.42, zSurf, zDeck + 0.001]]) {
        pushQuad(B.limestone,
          f.pt(uA, -hwFlush + 0.14, zA), f.pt(uB, -hwFlush + 0.14, zB),
          f.pt(uB, hwFlush - 0.14, zB), f.pt(uA, hwFlush - 0.14, zA),
          [0, 0, 1], [0, 0], [0.4, 0], [0.4, 2.2], [0, 2.2], cLimeWarm);
      }

      // Authentic Amsterdam clinker-brick recessed water arch + limestone voussoir ring & keystone underneath!
      const cSegs = 16;
      const uArch0 = 1.9, uArch1 = span - 1.9;
      const midU = span * 0.5, rxA = (uArch1 - uArch0) * 0.5;
      for (let i = 0; i < cSegs; i++) {
        const t0 = i / cSegs, t1 = (i + 1) / cSegs;
        const u0 = t0 * span, u1 = t1 * span;
        const tm = (t0 + t1) * 0.5;
        const um = tm * span;
        const inArch = um >= uArch0 && um <= uArch1;
        const th = inArch ? Math.acos(Math.max(-1, Math.min(1, (um - midU) / Math.max(0.1, rxA)))) : 0;
        const soffitZ = inArch ? (-0.72 + Math.pow(Math.sin(th), 0.78) * 0.52) : -1.42;
        const isKey = inArch && Math.abs(um - midU) < 0.42;
        for (const side of [-1, 1]) {
          const vIn = side * (hwFlush - 0.16), vOut = side * (hwFlush + 0.08);
          f.box(B.stoneDark, u0, Math.min(vIn, vOut), soffitZ, u1 + 0.02, Math.max(vIn, vOut), zDeck - 0.05, cDutchBrick, 1.6, 0.85);
          if (inArch) {
            // Crisp limestone arch ring & central keystone contrasting warm Amsterdam brick
            const vRing = side * (hwFlush + (isKey ? 0.14 : 0.11));
            f.box(B.limestone, u0, Math.min(vOut, vRing), soffitZ - 0.02, u1 + 0.02, Math.max(vOut, vRing), Math.min(zDeck - 0.04, soffitZ + (isKey ? 0.24 : 0.14)), isKey ? cLime : cGraniteCurb, 1.2);
          }
          // Warm honed limestone curb & coping framing the Dutch herringbone brick bridge deck!
          f.box(B.limestone, u0, side * (hwFlush - 0.08) - 0.17, zDeck - 0.02, u1 + 0.02, side * (hwFlush - 0.08) + 0.17, zDeck + 0.14, cLimeWarm, 1.4);
        }
      }
      // Solid masonry canal abutment walls seated into canal bed (-1.95 m)
      for (const [au0, au1] of [[0, uArch0 + 0.15], [uArch1 - 0.15, span]]) {
        f.box(B.stoneDark, au0, -hwFlush - 0.08, -1.95, au1, hwFlush + 0.08, zDeck - 0.14, cGraniteDark, 1.6, 0.78);
      }
      // Sleek Amsterdam charcoal wrought-iron bridge rails with decorative top ring band & heritage bronze corner lanterns
      const railH = 0.84;
      for (const side of [-1, 1]) {
        const yOff = side * (hwFlush - 0.02);
        addBeam(B.iron, f.pt(0, yOff, zDeck + railH), f.pt(span, yOff, zDeck + railH), 0.036, cIron, 6);
        addBeam(B.brass, f.pt(0, yOff, zDeck + railH + 0.024), f.pt(span, yOff, zDeck + railH + 0.024), 0.012, cBrass, 4);
        addBeam(B.iron, f.pt(0, yOff, zDeck + railH - 0.14), f.pt(span, yOff, zDeck + railH - 0.14), 0.020, cIron, 5);
        addBeam(B.iron, f.pt(0, yOff, zDeck + 0.22), f.pt(span, yOff, zDeck + 0.22), 0.022, cIron, 5);
        // Side guard collider keeping Avatar & Activa safely on deck
        const g0 = f.pt(-0.4, yOff, zDeck), g1 = f.pt(span + 0.4, yOff, zDeck);
        const gt0 = f.pt(-0.4, yOff, zDeck + 1.15), gt1 = f.pt(span + 0.4, yOff, zDeck + 1.15);
        pushQuad(obstacleB, g0, g1, gt1, gt0, [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        pushQuad(obstacleB, g1, g0, gt0, gt1, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        const pCount = Math.max(12, Math.round(span / 0.55));
        for (let pi = 0; pi <= pCount; pi++) {
          const pu = (pi / pCount) * span;
          const bp = f.pt(pu, yOff, zDeck + 0.12);
          const isPost = pi === 0 || pi === pCount || pi === Math.floor(pCount / 2);
          addCyl(B.iron, bp[0], bp[1], bp[2], bp[2] + railH - 0.10, isPost ? 0.036 : 0.016, isPost ? 0.030 : 0.015, 6, cIron);
        }
        // Restrained granite corner plinth + slender glazed bronze canal lantern (zero bulky white piers!)
        for (const pu of [0.18, span - 0.18]) {
          f.box(B.stoneDark, pu - 0.19, yOff - 0.16, zDeck - 0.02, pu + 0.19, yOff + 0.16, zDeck + 0.92, cGraniteDark, 1.2);
          f.box(B.limestone, pu - 0.22, yOff - 0.19, zDeck + 0.92, pu + 0.22, yOff + 0.19, zDeck + 0.98, cGraniteCurb, 1.2);
          const lp = f.pt(pu, yOff, zDeck);
          addHeritageBridgeLantern(lp[0], lp[1], lp[2] + 0.98, lp[2] + 1.40);
          haloCoords.push([lp[0], lp[1], lp[2] + 0.06, 3.2]);
        }
      }
      continue;
    }

    // ---- B. Grand European / Dutch-Italian Basalt & Iron Bridges (`dutch_italian_basalt` & `raj_marble_slate`) ----
    // Smooth tangent-extruded low-camber arches (ZERO stair-stepping!), aesthetic charcoal-black basalt roadway
    // framed by pale granite/marble curbs, flush curb-aligned bridgeheads (ZERO protruding white wing-wall bumpers!),
    // slender Amsterdam/Venetian wrought-iron balustrades & boat-friendly crown clearance (>= 1.69 m)!
    if (isGrandBasalt) {
      const isRaj = style === 'raj_marble_slate';
      const isThreeSpan = span >= 26;
      const zWater = (spec.lake?.waterZ ?? -1.27) - br.baseZ; // ~ -0.71 m in bridge-local Z
      const railH = 0.90;
      const pHU = Math.min(1.06, span * 0.028);
      const uP1 = 0.29 * span;
      const uP2 = 0.71 * span;
      const uStart = 0.95;
      const uEnd = span - 0.95;
      const curbW = Math.min(0.30, hw * 0.20);
      const roadHW = hw - curbW;
      const cTrimMain = isRaj ? cMarble : cGraniteCurb;
      const cTrimWarm = isRaj ? cLimeWarm : cGranite;
      const cSpandrel = isRaj ? cMarble : cLimeWarm;
      const cSpandrelShade = isRaj ? cLimeWarm : cLimeShade;

      // 1. Silky-smooth tangent-extruded charcoal-black basalt deck, pale granite/marble curbs,
      //    sweeping continuous cornice, recessed drip molding & sleek wrought-iron balustrade!
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs;
        const u0 = t0 * span, u1 = t1 * span;
        const z0 = archZ(t0), z1 = archZ(t1);

        // Exact smooth walkable deck collider across full bridge width
        const fl0 = f.pt(u0, hw, z0), fl1 = f.pt(u1, hw, z1);
        const fr0 = f.pt(u0, -hw, z0), fr1 = f.pt(u1, -hw, z1);
        pushQuad(walkB, fr0, fr1, fl1, fl0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);

        // District-harmonized artisanal bridge surface:
        //   - Raj Niwas South Bridge (`isRaj`): full royal Makrana marble Pietra Dura lotus mosaic (matches Rajpath Setu!)
        //   - North & South Grand Lake Bridges: warm honey-cream Venetian travertine + geometric Verona stone inlay!
        const rl0 = f.pt(u0, roadHW, z0 + 0.002), rl1 = f.pt(u1, roadHW, z1 + 0.002);
        const rr0 = f.pt(u0, -roadHW, z0 + 0.002), rr1 = f.pt(u1, -roadHW, z1 + 0.002);
        if (isRaj) {
          const vStep = 1 / 2.65;
          pushQuad(B.pietraDura, rr0, rr1, rl1, rl0, [0, 0, 1],
            [0, u0 * vStep], [0, u1 * vStep], [1, u1 * vStep], [1, u0 * vStep], cDeckWhite);
        } else {
          const vStep = 1 / 3.40;
          pushQuad(B.travertine, rr0, rr1, rl1, rl0, [0, 0, 1],
            [0, u0 * vStep], [0, u1 * vStep], [1, u1 * vStep], [1, u0 * vStep], cDeckWhite);
        }

        for (const side of [-1, 1]) {
          // Crisp flush pale dressed-granite / Makrana marble roadway curb
          const vIn = side * roadHW;
          const vOut = side * hw;
          pushOutQuad(B.limestone,
            f.pt(u0, Math.min(vIn, vOut), z0 + 0.008), f.pt(u1, Math.min(vIn, vOut), z1 + 0.008),
            f.pt(u1, Math.max(vIn, vOut), z1 + 0.008), f.pt(u0, Math.max(vIn, vOut), z0 + 0.008),
            [0, 0, 1], cTrimMain, [u0 * 0.45, 0], [u1 * 0.45, 0], [u1 * 0.45, 0.3], [u0 * 0.45, 0.3]);

          // 100% SMOOTH TANGENT-EXTRUDED overhanging stone cornice & dark shadow drip molding (ZERO stair steps!)
          addSlopedBeam(f, B.limestone, u0, u1, side * (hw - 0.03), side * (hw + 0.14),
            z0 - 0.095, z0 + 0.015, z1 - 0.095, z1 + 0.015, cTrimMain, cTrimWarm, 0.5);
          addSlopedBeam(f, B.stoneDark, u0, u1, side * (hw - 0.03), side * (hw + 0.075),
            z0 - 0.18, z0 - 0.095, z1 - 0.18, z1 - 0.095, cGraniteDark, cGraniteDark, 0.5);

          // 100% SMOOTH TANGENT-EXTRUDED slim stone curb plinth supporting wrought-iron balustrade
          addSlopedBeam(f, B.limestone, u0, u1, side * (hw - 0.14), side * (hw + 0.04),
            z0, z0 + 0.145, z1, z1 + 0.145, cTrimMain, cTrimWarm, 0.5);

          // Sleek European / Amsterdam dark charcoal wrought-iron top handrail + antique brass cap strip
          const yOff = side * (hw - 0.05);
          addSlopedBeam(f, B.iron, u0, u1, yOff - 0.045, yOff + 0.045,
            z0 + railH - 0.038, z0 + railH + 0.025, z1 + railH - 0.038, z1 + railH + 0.025, cIron, cIron, 0.6);
          addBeam(B.brass, f.pt(u0, yOff, z0 + railH + 0.028), f.pt(u1, yOff, z1 + railH + 0.028), 0.012, cBrass, 4);
          // Upper scroll frieze rail (+0.76 m) & lower rail (+0.21 m)
          addBeam(B.iron, f.pt(u0, yOff, z0 + railH - 0.14), f.pt(u1, yOff, z1 + railH - 0.14), 0.020, cIron, 5);
          addBeam(B.iron, f.pt(u0, yOff, z0 + 0.21), f.pt(u1, yOff, z1 + 0.21), 0.022, cIron, 5);

          // Continuous invisible side guardrail collider keeping Avatar & Activa safely on deck
          const yCol = side * (hw - 0.08);
          const g0 = f.pt(u0, yCol, z0), g1 = f.pt(u1, yCol, z1);
          const gt0 = f.pt(u0, yCol, z0 + 1.15), gt1 = f.pt(u1, yCol, z1 + 1.15);
          pushQuad(obstacleB, g0, g1, gt1, gt0, [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
          pushQuad(obstacleB, g1, g0, gt0, gt1, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        }
      }

      // 2. Refined Wrought-Iron Balustrade Bays + Restrained Structural Stone Pier Pilasters ONLY at True Piers!
      const pilFracs = isThreeSpan ? [0.02, 0.29, 0.71, 0.98] : [0.03, 0.50, 0.97];
      for (const side of [-1, 1]) {
        const yOff = side * (hw - 0.05);
        for (let pi = 1; pi < pilFracs.length - 1; pi++) {
          const pf = pilFracs[pi];
          const pu = pf * span;
          const zp = archZ(pf);
          const pw = 0.17, pd = 0.15;
          f.box(B.limestone, pu - pw, yOff - pd, zp + 0.14, pu + pw, yOff + pd, zp + railH + 0.03, cTrimMain, 1.3);
          f.box(isRaj ? B.limestone : B.stoneDark, pu - pw - 0.03, yOff - pd - 0.03, zp + railH + 0.03, pu + pw + 0.03, yOff + pd + 0.03, zp + railH + 0.09, isRaj ? cLimeWarm : cGraniteDark, 1.2);
        }
        // Forged iron vertical balusters + refined top geometric X-scroll / brass-rosette frieze!
        for (let bi = 0; bi < pilFracs.length - 1; bi++) {
          const uA = pilFracs[bi] * span + 0.24;
          const uB = pilFracs[bi + 1] * span - 0.24;
          const bayLen = uB - uA;
          if (bayLen < 0.7) continue;
          const nPickets = Math.max(5, Math.round(bayLen / 0.40));
          for (let k = 0; k <= nPickets; k++) {
            const pu = uA + (k / nPickets) * bayLen;
            const zp = archZ(pu / span);
            const wp = f.pt(pu, yOff, zp);
            const isSubPost = k > 0 && k < nPickets && k % 6 === 0;
            addCyl(B.iron, wp[0], wp[1], wp[2] + 0.15, wp[2] + railH - 0.02, isSubPost ? 0.028 : 0.014, isSubPost ? 0.025 : 0.013, 5, cIron);
            if (isSubPost) {
              addSphere(B.brass, wp[0], wp[1], wp[2] + railH - 0.07, 0.026, 0.026, 0.026, 6, 4, cBrass);
            }
          }
          // Classical European centered wrought-iron ring-and-lozenge accent in each span bay
          const uMid = (uA + uB) * 0.5;
          const dHalf = Math.min(0.46, bayLen * 0.12);
          const zMid = archZ(uMid / span) + 0.48;
          const pTop = f.pt(uMid, yOff, zMid + 0.22);
          const pBot = f.pt(uMid, yOff, zMid - 0.22);
          const pL = f.pt(uMid - dHalf, yOff, archZ((uMid - dHalf) / span) + 0.48);
          const pR = f.pt(uMid + dHalf, yOff, archZ((uMid + dHalf) / span) + 0.48);
          addBeam(B.iron, pL, pTop, 0.017, cIron, 5);
          addBeam(B.iron, pTop, pR, 0.017, cIron, 5);
          addBeam(B.iron, pR, pBot, 0.017, cIron, 5);
          addBeam(B.iron, pBot, pL, 0.017, cIron, 5);
          const boss = f.pt(uMid, yOff, zMid);
          addSphere(B.brass, boss[0], boss[1], boss[2], 0.042, 0.042, 0.042, 6, 5, cBrass);
        }
      }

      // 3. Sleek Elliptical Stone Masonry Arches + Recessed Barrel Vaults + Radial Voussoirs & Keystones!
      const archSpans = isThreeSpan ? [
        { u0: uStart, u1: uP1 - pHU, zSp: zWater + 0.18, zCr: archZ(((uStart + uP1 - pHU) * 0.5) / span) - 0.24, aSegs: 14 },
        { u0: uP1 + pHU, u1: uP2 - pHU, zSp: zWater + 0.24, zCr: archZ(0.5) - 0.24, aSegs: 20 },
        { u0: uP2 + pHU, u1: uEnd, zSp: zWater + 0.18, zCr: archZ(((uP2 + pHU + uEnd) * 0.5) / span) - 0.24, aSegs: 14 },
      ] : [
        { u0: uStart, u1: uEnd, zSp: zWater + 0.22, zCr: archZ(0.5) - 0.24, aSegs: 20 },
      ];
      const vSpan = hw + 0.02;

      for (const ar of archSpans) {
        const midU = (ar.u0 + ar.u1) * 0.5;
        const rx = (ar.u1 - ar.u0) * 0.5;
        const rz = Math.max(0.28, ar.zCr - ar.zSp);
        const ptsU = [], ptsZInt = [], ptsZExt = [];
        for (let k = 0; k <= ar.aSegs; k++) {
          const theta = Math.PI * (1 - k / ar.aSegs);
          const uk = midU + Math.cos(theta) * rx;
          const zExt = archZ(uk / span) - 0.095;
          const zIntRaw = ar.zSp + Math.pow(Math.max(0, Math.sin(theta)), 0.78) * rz;
          const zInt = Math.min(zIntRaw, zExt - 0.18);
          ptsU.push(uk);
          ptsZInt.push(zInt);
          ptsZExt.push(zExt);
        }
        for (let k = 0; k < ar.aSegs; k++) {
          const ua = ptsU[k], ub = ptsU[k + 1];
          const ia = ptsZInt[k], ib = ptsZInt[k + 1];
          const ea = ptsZExt[k], eb = ptsZExt[k + 1];
          // Watertight spandrel masonry faces (warm weathered granite/limestone or Makrana marble on Raj Niwas bridge)
          pushOutQuad(B.limestone,
            f.pt(ua, vSpan, ia), f.pt(ub, vSpan, ib), f.pt(ub, vSpan, eb), f.pt(ua, vSpan, ea),
            outPosV, cSpandrelShade, [ua * 0.4, ia * 0.4], [ub * 0.4, ib * 0.4], [ub * 0.4, eb * 0.4], [ua * 0.4, ea * 0.4], cSpandrel);
          pushOutQuad(B.limestone,
            f.pt(ub, -vSpan, ib), f.pt(ua, -vSpan, ia), f.pt(ua, -vSpan, ea), f.pt(ub, -vSpan, eb),
            outNegV, cSpandrelShade, [ub * 0.4, ib * 0.4], [ua * 0.4, ia * 0.4], [ua * 0.4, ea * 0.4], [ub * 0.4, eb * 0.4], cSpandrel);

          // Recessed shaded stone barrel-vault soffit underside
          const dU = ub - ua, dZ = ib - ia;
          const inRef = [fDirU[0] * dZ, fDirU[1] * dZ, -dU];
          pushOutQuad(B.stoneDark,
            f.pt(ua, -vSpan, ia), f.pt(ub, -vSpan, ib), f.pt(ub, vSpan, ib), f.pt(ua, vSpan, ia),
            inRef, cGraniteDark, [ua * 0.4, 0], [ub * 0.4, 0], [ub * 0.4, vSpan * 0.8], [ua * 0.4, vSpan * 0.8]);

          // Crisp radial dressed-granite voussoirs & central carved keystone!
          const lenSeg = Math.hypot(dU, dZ) || 1;
          const rNu = -dZ / lenSeg, rNz = dU / lenSeg;
          const isKey = k === Math.floor(ar.aSegs / 2) || k === Math.floor(ar.aSegs / 2) - 1;
          const vRadThick = isKey ? 0.24 : (k % 2 === 0 ? 0.19 : 0.16);
          const vProud = isKey ? 0.075 : 0.048;
          const vCol = isKey ? cTrimMain : (k % 2 === 0 ? cTrimMain : cTrimWarm);
          const oaU = ua + rNu * vRadThick, oaZ = Math.min(ea - 0.015, ia + rNz * vRadThick);
          const obU = ub + rNu * vRadThick, obZ = Math.min(eb - 0.015, ib + rNz * vRadThick);
          for (const side of [-1, 1]) {
            const vFace = side * (vSpan + vProud);
            const vBack = side * vSpan;
            const faceRef = side > 0 ? outPosV : outNegV;
            pushOutQuad(B.limestone,
              f.pt(ua, vFace, ia), f.pt(ub, vFace, ib), f.pt(obU, vFace, obZ), f.pt(oaU, vFace, oaZ),
              faceRef, vCol);
            pushOutQuad(B.stoneDark,
              f.pt(ua, vBack, ia), f.pt(ub, vBack, ib), f.pt(ub, vFace, ib), f.pt(ua, vFace, ia),
              inRef, cGraniteDark);
            pushOutQuad(B.limestone,
              f.pt(oaU, vBack, oaZ), f.pt(obU, vBack, obZ), f.pt(obU, vFace, obZ), f.pt(oaU, vFace, oaZ),
              [fDirU[0] * rNu, fDirU[1] * rNu, rNz], cTrimMain);
          }
        }
      }

      // 4. Battered Weathered-Granite Cutwater Starling Piers + Mid-Span Heritage Bronze Lanterns
      const pierList = isThreeSpan ? [0.29, 0.71] : [];
      for (const pf of pierList) {
        const uP = pf * span;
        const zp = archZ(pf);
        const zBaseTop = zWater + 0.34;
        const vPierBase = hw + 0.22;
        f.box(B.stoneDark, uP - pHU - 0.28, -(vPierBase + 0.14), -3.85, uP + pHU + 0.28, vPierBase + 0.14, -2.55, cGraniteDark, 1.6, 0.72);
        f.box(B.stoneDark, uP - pHU - 0.12, -vPierBase, -3.85, uP + pHU + 0.12, vPierBase, zBaseTop, cGranite, 1.5, 0.75);
        f.box(B.limestone, uP - pHU - 0.18, -(vPierBase + 0.05), zBaseTop, uP + pHU + 0.18, vPierBase + 0.05, zBaseTop + 0.09, cTrimWarm, 1.3);
        f.box(B.limestone, uP - pHU, -(hw + 0.05), zBaseTop + 0.09, uP + pHU, hw + 0.05, zp - 0.09, cSpandrel, 1.4, 0.86);

        const vTip = hw + 1.18;
        const zCutTop = zBaseTop + 0.09;
        const zGlacisPeak = Math.min(zp - 0.28, zCutTop + 0.48);
        for (const side of [-1, 1]) {
          const vB = side * vPierBase;
          const vNose = side * vTip;
          const uA = uP - pHU - 0.06, uB = uP + pHU + 0.06;
          const refA = [-fDirU[0] + (side > 0 ? outPosV[0] : outNegV[0]), -fDirU[1] + (side > 0 ? outPosV[1] : outNegV[1]), 0];
          const refB = [fDirU[0] + (side > 0 ? outPosV[0] : outNegV[0]), fDirU[1] + (side > 0 ? outPosV[1] : outNegV[1]), 0];
          pushOutQuad(B.stoneDark,
            f.pt(uA, vB, -3.85), f.pt(uP, vNose, -3.85), f.pt(uP, vNose, zCutTop), f.pt(uA, vB, zCutTop),
            refA, cGranite, [0, 0], [1, 0], [1, 2.5], [0, 2.5]);
          pushOutQuad(B.stoneDark,
            f.pt(uP, vNose, -3.85), f.pt(uB, vB, -3.85), f.pt(uB, vB, zCutTop), f.pt(uP, vNose, zCutTop),
            refB, cGranite, [0, 0], [1, 0], [1, 2.5], [0, 2.5]);
          const pPeak = f.pt(uP, side * (hw + 0.05), zGlacisPeak);
          const pNose = f.pt(uP, vNose, zCutTop);
          pushOutTri(B.stoneDark, f.pt(uA, vB, zCutTop), pNose, pPeak, [refA[0] * 0.5, refA[1] * 0.5, 1.0], cGranite);
          pushOutTri(B.stoneDark, pNose, f.pt(uB, vB, zCutTop), pPeak, [refB[0] * 0.5, refB[1] * 0.5, 1.0], cGranite);

          // Heritage hexagonal glazed bronze lantern atop sculpted pier pilaster (lp[2] + 2.36 synced with diwali.js!)
          const lp = f.pt(uP, side * (hw - 0.05), zp);
          addHeritageBridgeLantern(lp[0], lp[1], lp[2] + railH + 0.09, lp[2] + 2.36);
          haloCoords.push([lp[0], lp[1], lp[2] + 0.08, 4.4]);
        }
      }
      if (!isThreeSpan) {
        // Mid-span twin heritage lanterns on single-arch Raj Niwas South Bridge
        const uMid = span * 0.5, zMid = archZ(0.5);
        for (const side of [-1, 1]) {
          const lp = f.pt(uMid, side * (hw - 0.05), zMid);
          addHeritageBridgeLantern(lp[0], lp[1], lp[2] + railH + 0.09, lp[2] + 2.18);
          haloCoords.push([lp[0], lp[1], lp[2] + 0.08, 4.0]);
        }
      }

      // 5. Flush Curb-Aligned Bridgehead Aprons & Sleek Restrained Granite-and-Bronze Entrance Piers
      //    (ZERO protruding triangular white wing-wall bumpers! ZERO grass gaps!)
      for (const endIdx of [0, 1]) {
        const uA = endIdx === 0 ? -1.45 : span;
        const uB = endIdx === 0 ? 0.12 : span + 1.45;
        const zA = endIdx === 0 ? -0.02 : 0.008;
        const zB = endIdx === 0 ? 0.008 : -0.02;
        const pL0 = f.pt(uA, hw, zA), pL1 = f.pt(uB, hw, zB);
        const pR0 = f.pt(uA, -hw, zA), pR1 = f.pt(uB, -hw, zB);
        // Artisanal flush threshold bridgehead apron matching each bridge's signature surface (zero asphalt road color!)
        if (isRaj) {
          const vStep = 1 / 2.65;
          pushQuad(B.pietraDura, f.pt(uA, -roadHW, zA + 0.002), f.pt(uB, -roadHW, zB + 0.002),
            f.pt(uB, roadHW, zB + 0.002), f.pt(uA, roadHW, zA + 0.002),
            [0, 0, 1], [0, uA * vStep], [0, uB * vStep], [1, uB * vStep], [1, uA * vStep], cDeckWhite);
        } else {
          const vStep = 1 / 3.40;
          pushQuad(B.travertine, f.pt(uA, -roadHW, zA + 0.002), f.pt(uB, -roadHW, zB + 0.002),
            f.pt(uB, roadHW, zB + 0.002), f.pt(uA, roadHW, zA + 0.002),
            [0, 0, 1], [0, uA * vStep], [0, uB * vStep], [1, uB * vStep], [1, uA * vStep], cDeckWhite);
        }
        for (const side of [-1, 1]) {
          const vIn = side * roadHW, vOut = side * hw;
          pushOutQuad(B.limestone,
            f.pt(uA, Math.min(vIn, vOut), zA + 0.006), f.pt(uB, Math.min(vIn, vOut), zB + 0.006),
            f.pt(uB, Math.max(vIn, vOut), zB + 0.006), f.pt(uA, Math.max(vIn, vOut), zA + 0.006),
            [0, 0, 1], cTrimMain);
        }
        pushQuad(walkB, pR0, pR1, pL1, pL0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);

        // Deep grounded masonry shore abutment descending below waterline (-3.20 m)
        const abU0 = endIdx === 0 ? -0.75 : uEnd - 0.06;
        const abU1 = endIdx === 0 ? uStart + 0.06 : span + 0.75;
        f.box(B.stoneDark, abU0, -(hw + 0.16), -3.20, abU1, hw + 0.16, zWater + 0.34, cGranite, 1.5, 0.78);
        f.box(B.limestone, abU0, -(hw + 0.08), zWater + 0.34, abU1, hw + 0.08, -0.01, cSpandrel, 1.4, 0.86);

        const uEndP = endIdx === 0 ? 0.04 : span - 0.04;
        const zp = archZ(endIdx);
        for (const side of [-1, 1]) {
          // NOTE: Do NOT extend obstacleB fins out onto u < 0 or u > span — those sit on the flat Grand/South Promenade
          // sidewalk where pedestrians walk horizontally past the bridgehead! Keep guardrails strictly on the bridge [0..span].

          // Sleek restrained bridgehead end pier aligned strictly to bridge curb (NO wing bumpers!)
          const vc = side * (hw - 0.04);
          f.box(isRaj ? B.limestone : B.stoneDark, uEndP - 0.25, vc - 0.22, -0.52, uEndP + 0.25, vc + 0.22, zp + 0.22, isRaj ? cLimeWarm : cGraniteDark, 1.3);
          f.box(B.limestone, uEndP - 0.22, vc - 0.19, zp + 0.22, uEndP + 0.22, vc + 0.19, zp + 0.98, cTrimMain, 1.3, 0.88);
          f.box(isRaj ? B.limestone : B.stoneDark, uEndP - 0.26, vc - 0.23, zp + 0.98, uEndP + 0.26, vc + 0.23, zp + 1.07, isRaj ? cLimeWarm : cGraniteDark, 1.2);

          // Heritage glazed bronze lantern (lamp center at zp + 1.54 synced cleanly with diwali.js!)
          const ep = f.pt(uEndP, vc, zp);
          addHeritageBridgeLantern(ep[0], ep[1], ep[2] + 1.07, ep[2] + 1.54);
          haloCoords.push([ep[0], ep[1], ep[2] + 0.06, 3.8]);
        }
      }
      continue;
    }

    // ---- C. Japanese Kyoto Timber-and-Granite Garden Bridges (`kyoto_garden`) ----
    // Oiled dark sugi cedar plank deck, smooth cantilevered timber side stringers (keta), slender granite trestle piers,
    // classic open kōran cedar railings topped with sculpted antique-brass `giboshi` jewel finials!
    if (isKyoto) {
      const railH = 0.84;
      const curbW = 0.16;
      const deckHW = hw - curbW;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs;
        const u0 = t0 * span, u1 = t1 * span;
        const z0 = archZ(t0), z1 = archZ(t1);
        const fl0 = f.pt(u0, hw, z0), fl1 = f.pt(u1, hw, z1);
        const fr0 = f.pt(u0, -hw, z0), fr1 = f.pt(u1, -hw, z1);
        pushQuad(walkB, fr0, fr1, fl1, fl0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        // Oiled dark cedar plank deck
        pushQuad(B.teak, f.pt(u0, -deckHW, z0), f.pt(u1, -deckHW, z1), f.pt(u1, deckHW, z1), f.pt(u0, deckHW, z0),
          [0, 0, 1], [0, u0 * 0.65], [0, u1 * 0.65], [deckHW * 1.2, u1 * 0.65], [deckHW * 1.2, u0 * 0.65], cSugi);
        // Underside timber deck soffit
        pushOutQuad(B.teak, f.pt(u0, -hw, z0 - 0.18), f.pt(u1, -hw, z1 - 0.18), f.pt(u1, hw, z1 - 0.18), f.pt(u0, hw, z0 - 0.18),
          [0, 0, -1], cSugi);
        for (const side of [-1, 1]) {
          // Smooth sloped side cedar keta stringer beam & flush dark-granite curb runner (ZERO stair steps!)
          addSlopedBeam(f, B.teak, u0, u1, side * (hw - 0.18), side * (hw + 0.06),
            z0 - 0.22, z0 + 0.03, z1 - 0.22, z1 + 0.03, cSugiLight, cSugi, 0.6);
          const yOff = side * (hw - 0.06);
          // Classic Kyoto open kōran triple-rail cedar balustrade (top kasagi rail + mid nuki + lower curb bar)
          addSlopedBeam(f, B.teak, u0, u1, yOff - 0.055, yOff + 0.055,
            z0 + railH - 0.04, z0 + railH + 0.03, z1 + railH - 0.04, z1 + railH + 0.03, cSugiLight, cSugi, 0.7);
          addBeam(B.teak, f.pt(u0, yOff, z0 + railH * 0.56), f.pt(u1, yOff, z1 + railH * 0.56), 0.030, cSugi, 5);
          addBeam(B.iron, f.pt(u0, yOff, z0 + railH * 0.24), f.pt(u1, yOff, z1 + railH * 0.24), 0.018, cIron, 4);
          // Guard collider
          const g0 = f.pt(u0, yOff, z0), g1 = f.pt(u1, yOff, z1);
          const gt0 = f.pt(u0, yOff, z0 + 1.15), gt1 = f.pt(u1, yOff, z1 + 1.15);
          pushQuad(obstacleB, g0, g1, gt1, gt0, [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
          pushQuad(obstacleB, g1, g0, gt0, gt1, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        }
      }
      // Slender granite trestle piers + cantilevered cross-bearers (hijiki) + square cedar rail posts with brass giboshi finials!
      const nBays = Math.max(3, Math.round(span / 3.2));
      for (let bi = 0; bi <= nBays; bi++) {
        const tf = bi / nBays;
        const pu = tf * span;
        const zp = archZ(tf);
        const isEnd = bi === 0 || bi === nBays;
        const isPier = !isEnd && span > 14 && (bi === Math.round(nBays * 0.28) || bi === Math.round(nBays * 0.72));
        if (isPier || (!isEnd && span <= 14 && bi === Math.round(nBays * 0.5))) {
          // Cross-bearer timber beam (hijiki) + twin slender dark-granite trestle piers rooted to lakebed
          f.box(B.teak, pu - 0.14, -(hw + 0.28), zp - 0.36, pu + 0.14, hw + 0.28, zp - 0.18, cSugi, 1.2);
          for (const side of [-1, 1]) {
            const pp = f.pt(pu, side * (hw - 0.22), zp);
            addCyl(B.stoneDark, pp[0], pp[1], -3.6, pp[2] - 0.34, 0.24, 0.20, 8, cGraniteDark);
          }
        }
        for (const side of [-1, 1]) {
          const yOff = side * (hw - 0.06);
          const postH = isEnd || isPier ? railH + 0.14 : railH;
          f.box(B.teak, pu - 0.055, yOff - 0.055, zp, pu + 0.055, yOff + 0.055, zp + postH, cSugi, 1.2);
          if (isEnd || isPier) {
            const gp = f.pt(pu, yOff, zp + postH);
            addGiboshiFinial(gp[0], gp[1], gp[2]);
            if (isEnd) {
              // Subtle warm low wood-and-paper garden bridge lantern beside entrance post
              const lp = f.pt(pu + (bi === 0 ? -0.28 : 0.28), side * (hw + 0.10), zp);
              addCyl(B.stoneDark, lp[0], lp[1], lp[2] - 0.4, lp[2] + 0.74, 0.08, 0.07, 6, cGraniteDark);
              addSphere(B.lampGlow, lp[0], lp[1], lp[2] + 0.88, 0.09, 0.09, 0.11, 7, 5, cLamp);
              haloCoords.push([lp[0], lp[1], lp[2] + 0.06, 2.8]);
            }
          }
        }
      }
      // Flush timber-and-granite shore approach ramps
      for (const endIdx of [0, 1]) {
        const uA = endIdx === 0 ? -1.15 : span;
        const uB = endIdx === 0 ? 0.12 : span + 1.15;
        const zA = endIdx === 0 ? -0.04 : 0.01;
        const zB = endIdx === 0 ? 0.01 : -0.04;
        const pL0 = f.pt(uA, hw, zA), pL1 = f.pt(uB, hw, zB);
        const pR0 = f.pt(uA, -hw, zA), pR1 = f.pt(uB, -hw, zB);
        pushQuad(B.stoneDark, pR0, pR1, pL1, pL0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cGranite);
        pushQuad(walkB, pR0, pR1, pL1, pL0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
      }
      continue;
    }

    // ---- D. Venetian Low-Arch Basalt Bridge (`venetian_basalt` & fallback compact stone arch bridges) ----
    // Smooth tangent-extruded elliptical masonry arch (ZERO stair-step boxes!), charcoal-black basalt roadway,
    // pale granite curbs, wrought-iron balustrades & slender hexagonal bronze entrance lanterns!
    {
      const railH = 0.84;
      const curbW = 0.24;
      const roadHW = hw - curbW;
      const zWater = (spec.lake?.waterZ ?? -1.27) - br.baseZ;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs;
        const u0 = t0 * span, u1 = t1 * span;
        const z0 = archZ(t0), z1 = archZ(t1);
        const s0 = zWater + 0.12 + Math.pow(Math.sin(t0 * Math.PI), 0.72) * Math.max(0.24, br.archRise - zWater - 0.36);
        const s1 = zWater + 0.12 + Math.pow(Math.sin(t1 * Math.PI), 0.72) * Math.max(0.24, br.archRise - zWater - 0.36);
        const b0 = Math.min(s0, z0 - 0.22), b1 = Math.min(s1, z1 - 0.22);

        const fl0 = f.pt(u0, hw, z0), fl1 = f.pt(u1, hw, z1);
        const fr0 = f.pt(u0, -hw, z0), fr1 = f.pt(u1, -hw, z1);
        pushQuad(walkB, fr0, fr1, fl1, fl0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        // Warm honey-cream Venetian travertine & geometric stone inlay deck + pale limestone curbs
        const vStepV = 1 / 3.20;
        pushQuad(B.travertine, f.pt(u0, -roadHW, z0 + 0.002), f.pt(u1, -roadHW, z1 + 0.002),
          f.pt(u1, roadHW, z1 + 0.002), f.pt(u0, roadHW, z0 + 0.002),
          [0, 0, 1], [0, u0 * vStepV], [0, u1 * vStepV], [1, u1 * vStepV], [1, u0 * vStepV], cDeckWhite);
        // Smooth curved masonry spandrels & underside barrel soffit
        pushOutQuad(B.limestone, f.pt(u0, hw, b0), f.pt(u1, hw, b1), fl1, fl0, outPosV, cLimeShade, [u0 * 0.4, 0], [u1 * 0.4, 0], [u1 * 0.4, 1], [u0 * 0.4, 1], cLimeWarm);
        pushOutQuad(B.limestone, f.pt(u1, -hw, b1), f.pt(u0, -hw, b0), fr0, fr1, outNegV, cLimeShade, [u1 * 0.4, 0], [u0 * 0.4, 0], [u0 * 0.4, 1], [u1 * 0.4, 1], cLimeWarm);
        pushOutQuad(B.stoneDark, f.pt(u0, -hw, b0), f.pt(u1, -hw, b1), f.pt(u1, hw, b1), f.pt(u0, hw, b0), [0, 0, -1], cGraniteDark);

        for (const side of [-1, 1]) {
          const vIn = side * roadHW, vOut = side * hw;
          pushOutQuad(B.limestone,
            f.pt(u0, Math.min(vIn, vOut), z0 + 0.006), f.pt(u1, Math.min(vIn, vOut), z1 + 0.006),
            f.pt(u1, Math.max(vIn, vOut), z1 + 0.006), f.pt(u0, Math.max(vIn, vOut), z0 + 0.006),
            [0, 0, 1], cGraniteCurb);
          // Smooth tangent-extruded stone cornice & parapet plinth (ZERO stair steps!)
          addSlopedBeam(f, B.limestone, u0, u1, side * (hw - 0.04), side * (hw + 0.11),
            z0 - 0.08, z0 + 0.02, z1 - 0.08, z1 + 0.02, cGraniteCurb, cLimeWarm, 0.5);
          const yOff = side * (hw - 0.05);
          addSlopedBeam(f, B.iron, u0, u1, yOff - 0.04, yOff + 0.04,
            z0 + railH - 0.03, z0 + railH + 0.025, z1 + railH - 0.03, z1 + railH + 0.025, cIron, cIron, 0.6);
          addBeam(B.brass, f.pt(u0, yOff, z0 + railH + 0.028), f.pt(u1, yOff, z1 + railH + 0.028), 0.011, cBrass, 4);
          addBeam(B.iron, f.pt(u0, yOff, z0 + 0.18), f.pt(u1, yOff, z1 + 0.18), 0.020, cIron, 4);
          const bp = f.pt(u0, yOff, z0);
          addCyl(B.iron, bp[0], bp[1], bp[2] + 0.04, bp[2] + railH - 0.02, 0.015, 0.014, 5, cIron);
          // Guard collider
          const g0 = f.pt(u0, yOff, z0), g1 = f.pt(u1, yOff, z1);
          const gt0 = f.pt(u0, yOff, z0 + 1.15), gt1 = f.pt(u1, yOff, z1 + 1.15);
          pushQuad(obstacleB, g0, g1, gt1, gt0, [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
          pushQuad(obstacleB, g1, g0, gt0, gt1, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        }
      }
      // Flush basalt approach ramps & restrained corner granite piers with hexagonal bronze lanterns
      for (const endIdx of [0, 1]) {
        const uA = endIdx === 0 ? -1.35 : span;
        const uB = endIdx === 0 ? 0.12 : span + 1.35;
        const zA = endIdx === 0 ? -0.04 : 0.01;
        const zB = endIdx === 0 ? 0.01 : -0.04;
        const pL0 = f.pt(uA, hw, zA), pL1 = f.pt(uB, hw, zB);
        const pR0 = f.pt(uA, -hw, zA), pR1 = f.pt(uB, -hw, zB);
        const vStepV = 1 / 3.20;
        pushQuad(B.travertine, pR0, pR1, pL1, pL0, [0, 0, 1], [0, uA * vStepV], [0, uB * vStepV], [1, uB * vStepV], [1, uA * vStepV], cDeckWhite);
        pushQuad(walkB, pR0, pR1, pL1, pL0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        const uEndP = endIdx === 0 ? 0.05 : span - 0.05;
        for (const side of [-1, 1]) {
          const vc = side * (hw - 0.05);
          f.box(B.limestone, uEndP - 0.22, vc - 0.18, -1.2, uEndP + 0.22, vc + 0.18, 0.94, cGraniteCurb, 1.3, 0.84);
          f.box(B.stoneDark, uEndP - 0.25, vc - 0.21, 0.94, uEndP + 0.25, vc + 0.21, 1.01, cGraniteDark, 1.2);
          const lp = f.pt(uEndP, vc, 0);
          addHeritageBridgeLantern(lp[0], lp[1], lp[2] + 1.01, lp[2] + 1.44);
          haloCoords.push([lp[0], lp[1], lp[2] + 0.06, 3.4]);
        }
      }
    }
  }

  // ---- 2. Cantilevered Warm-Teak Viewing & Boat Piers (including Royal Raj Niwas Boat Arrival Ghat!) ----
  for (const pr of spec.piers) {
    const [px, py] = pr.pos;
    const f = new Frame2D(px, py, pr.z, pr.yaw);
    const hw = pr.width * 0.5;
    const L = pr.length;
    const isRoyalGhat = pr.id === 'pier-raj-niwas';
    // Deck extends toward local -V (when yaw=0, faces South -Y into lake; when yaw=PI, faces North +Y into Lago Sereno!)
    f.box(B.teak, -hw, -L, -0.14, hw, 0.8, 0.02, isRoyalGhat ? cSugiLight : cTeak, 1.4, 0.85);
    if (isRoyalGhat) {
      // Makrana marble curb runners + regal 7-step stone staircase climbing seamlessly from pier (-0.82 m) up to Raj Niwas Outer Lake Verandah (+0.58 m)!
      for (const side of [-1, 1]) {
        f.box(B.limestone, side * (hw - 0.14) - 0.14, -L, -0.12, side * (hw - 0.14) + 0.14, 0.8, 0.05, cMarble, 1.4);
      }
      const nSteps = 7;
      const deckRise = ((spec.lake?.waterZ ?? -1.27) + 1.85) - pr.z; // exact +1.40 m to Raj Niwas deckW!
      const stepRise = deckRise / nSteps;
      for (let st = 0; st < nSteps; st++) {
        const v0 = 0.45 + st * 0.40;
        const v1 = v0 + 0.44;
        const zt = (st + 1) * stepRise;
        f.box(B.limestone, -hw - 0.16, v0, -0.45, hw + 0.16, v1, zt, cMarble, 1.5, 0.90);
      }
      const p00 = f.pt(-hw, -L, 0.02), p10 = f.pt(hw, -L, 0.02), p11 = f.pt(hw, 0.45, 0.02), p01 = f.pt(-hw, 0.45, 0.02);
      const s11 = f.pt(hw, 0.45 + nSteps * 0.40 + 0.40, deckRise), s01 = f.pt(-hw, 0.45 + nSteps * 0.40 + 0.40, deckRise);
      pushQuad(walkB, p00, p10, p11, p01, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
      pushQuad(walkB, p01, p11, s11, s01, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
    } else {
      // Gentle 2-step timber transition down from embankment (z=-0.56 -> pr.z=-0.82)
      f.box(B.limestone, -hw, 0.4, 0.0, hw, 1.35, 0.14, cLime, 1.4);
      f.box(B.limestone, -hw, 1.2, 0.12, hw, 2.2, 0.26, cLime, 1.4);
      const p00 = f.pt(-hw, -L, 0.02), p10 = f.pt(hw, -L, 0.02), p11 = f.pt(hw, 2.2, 0.26), p01 = f.pt(-hw, 2.2, 0.26);
      pushQuad(walkB, p00, p10, p11, p01, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
    }
    // Submerged pilings + mooring bollards + pier end lanterns
    for (let v = -L + 0.6; v <= 0.0; v += 2.6) {
      for (const u of [-hw + 0.22, hw - 0.22]) {
        const w = f.pt(u, v, 0);
        addCyl(B.stoneDark, w[0], w[1], -3.6, pr.z - 0.12, 0.14, 0.13, 8, rgb('#59493b'));
        if (v < -L + 1.5 || Math.abs(v + L * 0.5) < 1.3) {
          addCyl(isRoyalGhat ? B.limestone : B.teak, w[0], w[1], pr.z + 0.02, pr.z + 0.72, 0.11, 0.10, 8, isRoyalGhat ? cMarble : cTeak);
          addCyl(B.brass, w[0], w[1], pr.z + 0.72, pr.z + 0.79, 0.12, 0.11, 8, cBrass);
        }
      }
    }
    for (const u of [-hw + 0.22, hw - 0.22]) {
      const w = f.pt(u, -L + 0.35, 0);
      if (isRoyalGhat) {
        addHeritageBridgeLantern(w[0], w[1], pr.z + 0.78, pr.z + 1.24);
      } else {
        addSphere(B.lampGlow, w[0], w[1], pr.z + 0.88, 0.12, 0.12, 0.14, 8, 5, cLamp);
      }
      haloCoords.push([w[0], w[1], pr.z + 0.06, 3.8]);
    }
  }

  // ---- 3. Lakeside Stone Sunset Amphitheatre Steps ----
  const amp = spec.districts.amphitheatre;
  if (amp) {
    const [ax, ay] = amp.center;
    const hw = amp.width * 0.5;
    for (let t = 0; t < amp.tiers; t++) {
      const zt = -0.58 + (amp.tiers - 1 - t) * 0.30;
      const y0 = ay - t * 0.82;
      const y1 = y0 + 0.86;
      const wShrink = t * 0.4;
      addBox(B.limestone, ax - hw + wShrink, y0, -1.5, ax + hw - wShrink, y1, zt, cLime, 1.8, 0.85);
      // Warm recessed LED step-tread glow strip!
      addBox(B.lampGlow, ax - hw + wShrink + 0.3, y0 - 0.02, zt - 0.06, ax + hw - wShrink - 0.3, y0 + 0.02, zt - 0.02, cLamp);
      addBox(walkB, ax - hw + wShrink, y0, zt - 0.08, ax + hw - wShrink, y1, zt);
    }
  }

  // ---- 4. Ornate Lake Garda Twin-Head & Triple-Head Charcoal Wrought-Iron Streetlamps ----
  const addOrnateLamp = (x, y, z, yaw = 0, heads = 2) => {
    const f = new Frame2D(x, y, z, yaw);
    f.cyl(B.iron, 0, 0, 0, 0.55, 0.18, 0.12, 8, cIron);
    f.cyl(B.iron, 0, 0, 0.55, 4.15, 0.075, 0.048, 8, cIron);
    f.cyl(B.iron, 0, 0, 4.15, 4.48, 0.06, 0.015, 6, cIron);
    const armAngles = heads === 3 ? [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3] : [0, Math.PI];
    for (const a of armAngles) {
      const r = 0.62;
      const p0 = f.pt(0, 0, 3.82);
      const pm = f.pt(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 4.18);
      const p1 = f.pt(Math.cos(a) * r, Math.sin(a) * r, 3.96);
      addBeam(B.iron, p0, pm, 0.028, cIron, 5);
      addBeam(B.iron, pm, p1, 0.026, cIron, 5);
      // Classic fluted shade cap + warm glowing frosted lantern diffuser
      addCyl(B.iron, p1[0], p1[1], p1[2] - 0.04, p1[2] + 0.12, 0.24, 0.06, 8, cIron);
      addSphere(B.lampGlow, p1[0], p1[1], p1[2] - 0.16, 0.14, 0.14, 0.16, 8, 5, cLamp);
    }
    haloCoords.push([x, y, z + 0.08, 6.4]);
  };

  // Helper: keep promenade twin-head streetlamps cleanly back from every bridge entrance (zero approach clutter!)
  const nearAnyBridgeEnd = (x, y, rad = 6.5) => {
    const r2 = rad * rad;
    for (const br of spec.bridges || []) {
      const d0 = (x - br.start[0]) ** 2 + (y - br.start[1]) ** 2;
      const d1 = (x - br.end[0]) ** 2 + (y - br.end[1]) ** 2;
      if (d0 < r2 || d1 < r2) return true;
    }
    return false;
  };
  // Grand Promenade ornate twin lamps every ~16.5 m (keeping Hero front view & all bridgeheads wide open!)
  for (const s of samplePolyline(spec.paths[0].points, 16.5)) {
    if (s.x > -4 && s.x < 18) continue;
    const lx = s.x - s.nx * 2.15, ly = s.y - s.ny * 2.15;
    if (sampler.isWater(lx, ly, 0.4) || nearAnyBridgeEnd(lx, ly, 6.8)) continue;
    // Keep Villa Cristallo West Portico Grand Stair arrival mouth pole-free (already lit by estate stone bollards!)
    if (lx > 130 && ly < -15) continue;
    addOrnateLamp(lx, ly, sampler.landHeight(lx, ly) + 0.04, Math.atan2(s.ty, s.tx), 2);
  }
  // South Shore Promenade twin lamps
  for (const s of samplePolyline(spec.paths[1].points, 20.0)) {
    const lx = s.x + s.nx * 1.75, ly = s.y + s.ny * 1.75;
    if (sampler.isWater(lx, ly, 0.4) || nearAnyBridgeEnd(lx, ly, 6.8)) continue;
    addOrnateLamp(lx, ly, sampler.landHeight(lx, ly) + 0.04, Math.atan2(s.ty, s.tx), 2);
  }
  // Piazza triple-head feature lamps
  for (const pz of spec.piazzas) {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      const lx = pz.center[0] + Math.cos(a) * (pz.radius - 0.8);
      const ly = pz.center[1] + Math.sin(a) * (pz.radius - 0.8);
      addOrnateLamp(lx, ly, sampler.landHeight(lx, ly) + 0.05, a, 3);
    }
  }
  // Low warm bollard lanterns lining Viale Verde, Upper Boulevard, Forest Loop & Bamboo Grove!
  const addBollard = (x, y, z) => {
    addCyl(B.iron, x, y, z, z + 0.72, 0.085, 0.078, 7, cIron);
    addCyl(B.lampGlow, x, y, z + 0.72, z + 0.90, 0.072, 0.072, 7, cLamp);
    addCyl(B.iron, x, y, z + 0.90, z + 0.96, 0.11, 0.07, 7, cIron);
    haloCoords.push([x, y, z + 0.05, 3.2]);
  };
  for (const pid of ['viale-verde', 'upper-boulevard', 'forest-loop-trail', 'bamboo-grove-walk', 'peninsula-walk']) {
    const p = spec.paths.find((item) => item.id === pid);
    if (!p) continue;
    let bi = 0;
    for (const s of samplePolyline(p.points, pid === 'viale-verde' ? 13.5 : 15.5)) {
      const side = bi++ % 2 === 0 ? 1 : -1;
      const bx = s.x + s.nx * side * (p.width * 0.5 + 0.35);
      const by = s.y + s.ny * side * (p.width * 0.5 + 0.35);
      if (sampler.isWater(bx, by, 0.5)) continue;
      addBollard(bx, by, sampler.landHeight(bx, by) + 0.02);
    }
  }

  // ---- 5. Sculpted Teak & Iron Lakeside Benches at ALL Outdoor Sit-Anywhere Anchors ----
  // Frame2D local +V matches Three.js avatar forward (-sin(yaw), -cos(yaw)), so the backrest sits at -V
  // behind the seated avatar while the open seat front faces +V toward the lake/garden vista!
  const benchObstacles = [];
  const benchSeats = [];
  const addBench = (x, y, z, yaw, seatMeta = null) => {
    const f = new Frame2D(x, y, z, yaw);
    for (const u of [-0.72, 0.72]) {
      f.box(B.iron, u - 0.05, -0.26, 0, u + 0.05, 0.26, 0.44, cIron);
      // Slightly reclined backrest stanchions along rear (-V) edge + subtle armrests!
      f.box(B.iron, u - 0.04, -0.28, 0.44, u + 0.04, -0.20, 0.86, cIron);
      f.box(B.iron, u - 0.035, -0.24, 0.59, u + 0.035, 0.20, 0.64, cIron);
    }
    for (const v of [-0.14, 0.02, 0.18]) {
      f.box(B.teak, -0.88, v - 0.055, 0.42, 0.88, v + 0.055, 0.47, cTeak, 1.2);
    }
    for (const h of [0.60, 0.76]) {
      f.box(B.teak, -0.88, -0.24, h - 0.055, 0.88, -0.18, h + 0.055, cTeak, 1.2);
    }
    f.box(obstacleB, -0.89, -0.28, 0, 0.89, 0.28, 0.86);
    benchObstacles.push({ kind: 'obb', cx: x, cy: y, hx: 0.90, hy: 0.30, yaw, label: 'lakeside-bench' });
    if (seatMeta) {
      const p = s2t(...f.pt(0, 0.04, 0));
      const stand = s2t(...f.pt(0, 0.88, 0));
      benchSeats.push({
        id: seatMeta.id,
        label: seatMeta.label,
        position: p,
        pos: p,
        standPos: stand,
        floor: 0,
        seatH: 0.47,
        seatTop: 0.47,
        yaw,
        style: 'chair',
        roomId: 'outdoors',
        outdoor: true,
        // armrests and depth, for sitting beside an armrest with a hand on it (seat-sequence.js)
        bench: { ...BENCH_META, seatV: 0.04 },
      });
    }
  };
  for (const seat of spec.outdoorSeats || []) {
    if (seat.style === 'swing' || seat.id === 'seat-amphitheatre' || seat.id === 'seat-bellagio-cafe' || seat.id === 'seat-infinity-pool') continue;
    addBench(seat.pos[0], seat.pos[1], seat.pos[2], seat.yaw);
  }
  // Extra scenic benches along Grand Promenade & Punta Bellagio — ALL 100% sittable with [E]!
  const extraBenchDefs = [
    ['seat-prom-west',     'West Promenade Lakeside Bench',    -78, -21.2, Math.PI],
    ['seat-prom-villa',    'Villa Aurelia Promenade Bench',    -22, -21.0, Math.PI],
    ['seat-prom-east',     'East Promenade Lakeside Bench',     48, -21.2, Math.PI],
    ['seat-punta-bellagio','Punta Bellagio Lake Bench',        -72, -62.5, Math.PI],
    ['seat-prom-cove',     'Crystal Cove Promenade Bench',      92, -21.8, Math.PI],
  ];
  for (const [id, label, bx, by, yaw] of extraBenchDefs) {
    addBench(bx, by, sampler.landHeight(bx, by) + 0.04, yaw, { id, label });
  }

  // ---- 6. Rugged Stratified Granite Boulders Framing NE Forest Spring Pond Rock Cascade & Pocket Ponds ----
  const cRockA = rgb('#6c716a'), cRockB = rgb('#5b6454'), cRockC = rgb('#7f8179');
  const rockWZ = [];
  const pushRockWZ = (startVert, wz) => {
    const endVert = B.rock.pos.length / 3;
    for (let k = startVert; k < endVert; k++) rockWZ.push(wz);
  };
  const koiWZ = spec.heritage?.koiGarden?.waterZ ?? 0.28;
  // Dramatic stepped alpine granite backdrop cliff behind the NE Forest Spring Pond waterfall (58, 111.5)
  const wfRocks = [
    [54.2, 111.5, 1.6, 2.7, 2.1, 2.3, 1.9], [61.8, 111.4, 1.7, 2.8, 2.2, 2.4, 3.1],
    [58.0, 113.2, 2.4, 4.3, 2.5, 2.8, 4.7], [51.8, 109.9, 0.95, 1.9, 1.7, 1.35, 6.2],
    [64.4, 109.7, 1.0, 2.1, 1.8, 1.45, 7.8], [56.2, 109.7, 0.55, 1.05, 0.85, 0.68, 9.3],
    [60.0, 109.6, 0.50, 1.15, 0.85, 0.72, 10.6],
  ];
  for (const [rx, ry, rz, sx, sy, sz, seed] of wfRocks) {
    const sv = B.rock.pos.length / 3;
    addGraniteBoulder(B.rock, rx, ry, rz, sx, sy, sz, seed, rnd() < 0.5 ? cRockA : cRockB, koiWZ, 16, 11);
    pushRockWZ(sv, koiWZ);
  }
  // Natural angular river boulders around NE spring pond, south cove & all 5 pocket garden ponds!
  let rockSeed = 21.4;
  for (const pd of [...spec.pocketPonds, ...spec.majorPonds.filter((p) => p.style === 'emerald_spring' || p.style === 'botanical')]) {
    const poly = pd.polygon;
    for (let i = 0; i < poly.length; i += 2) {
      const [px, py] = poly[i];
      const rad = 0.36 + rnd() * 0.44;
      const sv = B.rock.pos.length / 3;
      addGraniteBoulder(B.rock, px + (rnd() - 0.5) * 0.35, py + (rnd() - 0.5) * 0.35, pd.waterZ + 0.04 + rnd() * 0.14,
        rad * 1.25, rad * 0.95, rad * 0.62, rockSeed += 1.73, i % 3 === 0 ? cRockB : i % 2 === 0 ? cRockA : cRockC, pd.waterZ, 12, 8);
      pushRockWZ(sv, pd.waterZ);
    }
  }

  // ---- 7. Spiaggia di Cristallo — Smooth Water-Worn Alpine River Cobbles (indexed smooth normals + wet waterline!) ----
  const stoneTex = getNeutralTex(viewer, 'stone');
  const deckTex = getNeutralTex(viewer, 'deck');
  const pebPoly = spec.lake.pebbleCove;
  const pebBB = polyBounds(pebPoly);
  // Indexed SphereGeometry (14x9) with subtle organic river-cobble asymmetry -> silky smooth water-worn stones!
  const pebGeo = new THREE.SphereGeometry(1, 14, 9);
  const pebPos = pebGeo.attributes.position;
  for (let i = 0; i < pebPos.count; i++) {
    let x = pebPos.getX(i), y = pebPos.getY(i), z = pebPos.getZ(i);
    // Flatten underside slightly and add gentle water-worn natural oval contour
    const yFlat = y < 0 ? y * 0.42 : y * 0.54;
    const asym = 1.0 + 0.08 * Math.sin(x * 2.4 + z * 1.9) + 0.05 * Math.cos(z * 3.1 - y * 2.0);
    pebPos.setXYZ(i, x * 1.24 * asym, yFlat * asym, z * 0.90 * asym);
  }
  pebGeo.computeVertexNormals();
  // SphereGeometry pole seam vertices can receive [0,0,0] after computeVertexNormals() -> NaN in normalMap + Bloom!
  const pebNor = pebGeo.attributes.normal;
  for (let i = 0; i < pebNor.count; i++) {
    const nx = pebNor.getX(i), ny = pebNor.getY(i), nz = pebNor.getZ(i);
    if (!Number.isFinite(nx + ny + nz) || (nx * nx + ny * ny + nz * nz) < 1e-6) {
      pebNor.setXYZ(i, 0, pebPos.getY(i) >= 0 ? 1 : -1, 0);
    }
  }
  pebNor.needsUpdate = true;
  geometries.push(pebGeo);
  const pebMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: stoneTex?.map || null,
    normalMap: stoneTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.66,
    metalness: 0.02,
    envMapIntensity: 0.92,
  });
  if (sharedUniforms) patchShorelineWetBand(pebMat, sharedUniforms, { algaeStrength: 0.28, maxRise: 0.36 });
  materials.push(pebMat);
  const pebPalette = [
    new THREE.Color('#b8b1a3'), new THREE.Color('#686f74'), new THREE.Color('#8e8980'),
    new THREE.Color('#a8977c'), new THREE.Color('#cbc6ba'), new THREE.Color('#4f555b'),
    new THREE.Color('#7c8b83'), new THREE.Color('#9b9589'),
  ];
  let pebCount = Math.round(900 * Math.min(1.1, Math.max(0.35, viewer.q?.veg ?? 1)));
  // >>> dream-pebbles: the Dream cove reads as a sand beach with a scatter of small, flat, water-worn stones graded
  // finer up the beach, not a crowd of fist-sized boulders (base sample unchanged)
  const dreamPeb = !!spec.dream?.enabled;
  if (dreamPeb) pebCount = Math.round(pebCount * 0.55);
  // <<< dream-pebbles
  const pebTransforms = [];
  let tries = 0;
  while (pebTransforms.length < pebCount && tries < pebCount * 5) {
    tries++;
    const x = pebBB[0] + rnd() * (pebBB[2] - pebBB[0]);
    const y = pebBB[1] + rnd() * (pebBB[3] - pebBB[1]);
    if (!pointInPoly(x, y, pebPoly, pebBB)) continue;
    const z = sampler.heightAt(x, y) + 0.02;
    let sc = 0.16 + Math.pow(rnd(), 1.8) * 0.34;
    // >>> dream-pebbles
    if (dreamPeb) { const lift = Math.max(0, Math.min(1, (z - (spec.lake?.waterZ ?? -1.27)) / 0.9)); sc = (0.065 + Math.pow(sc - 0.16, 1.4) * 0.75) * (1.3 - lift * 0.6); }
    // <<< dream-pebbles
    pebTransforms.push([x, y, z, sc, rnd() * Math.PI * 2, pebPalette[Math.floor(rnd() * pebPalette.length)]]);
  }
  if (pebTransforms.length) {
    const inst = new THREE.InstancedMesh(pebGeo, pebMat, pebTransforms.length);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    pebTransforms.forEach(([x, y, z, sc, rot, col], i) => {
      q4.setFromAxisAngle(up, rot);
      const sy = sc * (0.75 + rnd() * 0.5);
      // >>> dream-pebbles: flatter, half-bedded in the sand
      if (dreamPeb) { m4.compose(s2t(x, y, z - 0.02 - sc * 0.12), q4, new THREE.Vector3(sc, sy * 0.55, sc * (0.8 + (i % 5) * 0.06))); inst.setMatrixAt(i, m4); inst.setColorAt(i, col); return; }
      // <<< dream-pebbles
      m4.compose(s2t(x, y, z), q4, new THREE.Vector3(sc, sy, sc));
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, col);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true;
    inst.userData.skipPlanarRefl = true;
    inst.userData.keepInUnderPass = true;
    inst.name = 'vlc-crystal-pebbles';
    group.add(inst);
  }

  // ---- 8. Batched Meshes & Emissive Lamp Halos (District-harmonized artisanal bridge PBR maps + shoreline capillary wet band!) ----
  const travPBR = getVenetianTravertineTex();
  const pietraPBR = getPietraDuraTex();
  const dutchBrickPBR = getDutchHerringboneBrickTex();
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#fff6de', emissive: new THREE.Color('#ffc978'), emissiveIntensity: 0.4, roughness: 0.22,
  });
  const matMap = {
    limestone:  new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null, roughnessMap: stoneTex?.roughnessMap || null, roughness: 0.68 }),
    stoneDark:  new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null, roughness: 0.78 }),
    travertine: new THREE.MeshStandardMaterial({ vertexColors: true, map: travPBR?.map || stoneTex?.map || null, normalMap: travPBR?.normalMap || stoneTex?.normalMap || null, roughnessMap: travPBR?.roughnessMap || stoneTex?.roughnessMap || null, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 1.0, metalness: 0.0, envMapIntensity: 0.92 }),
    pietraDura: new THREE.MeshStandardMaterial({ vertexColors: true, map: pietraPBR?.map || null, normalMap: pietraPBR?.normalMap || null, roughnessMap: pietraPBR?.roughnessMap || null, normalScale: new THREE.Vector2(0.22, 0.22), roughness: 1.0, metalness: 0.0, envMapIntensity: 0.94 }),
    dutchBrick: new THREE.MeshStandardMaterial({ vertexColors: true, map: dutchBrickPBR?.map || stoneTex?.map || null, normalMap: dutchBrickPBR?.normalMap || stoneTex?.normalMap || null, roughnessMap: dutchBrickPBR?.roughnessMap || stoneTex?.roughnessMap || null, normalScale: new THREE.Vector2(0.52, 0.52), roughness: 1.0, metalness: 0.0, envMapIntensity: 0.86 }),
    teak:       new THREE.MeshStandardMaterial({ vertexColors: true, map: deckTex?.map || null, normalMap: deckTex?.normalMap || null, roughnessMap: deckTex?.roughnessMap || null, roughness: 0.56 }),
    iron:       new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.80 }),
    brass:      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.88 }),
    lampGlow:   lampMat,
    rock:       new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null, roughness: 0.84 }),
  };
  patchGraniteRock(matMap.rock, { mossStrength: 0.58, relief: 0.34 });
  if (sharedUniforms) {
    patchShorelineWetBand(matMap.limestone, sharedUniforms, { algaeStrength: 0.44, maxRise: 0.45 });
    patchShorelineWetBand(matMap.stoneDark, sharedUniforms, { algaeStrength: 0.54, maxRise: 0.48 });
    patchTactilePaving(matMap.travertine, sharedUniforms, { porosity: 0.34, mossAmt: 0.08, crownPolish: 0.22, puddleAmt: 0.36 });
    patchTactilePaving(matMap.dutchBrick, sharedUniforms, { porosity: 0.44, mossAmt: 0.10, crownPolish: 0.18, puddleAmt: 0.38 });
    patchShorelineWetBand(matMap.teak, sharedUniforms, { algaeStrength: 0.36, maxRise: 0.42 });
    patchShorelineWetBand(matMap.rock, sharedUniforms, { algaeStrength: 0.54, maxRise: 0.52, useVertexWaterZ: true });
  }
  // Tag exterior bridge surfaces for Winter Snow accumulation when Snow City Mode is ON
  for (const k of ['limestone', 'stoneDark', 'travertine', 'pietraDura', 'dutchBrick', 'teak']) {
    matMap[k].userData ||= {};
    matMap[k].userData.vlcSnowRoof = true;
  }
  materials.push(...Object.values(matMap));

  for (const [k, bk] of Object.entries(B)) {
    if (!bk.pos.length) continue;
    const g = buildBucketGeo(bk);
    if (k === 'rock' && rockWZ.length === bk.pos.length / 3) {
      g.setAttribute('aWaterZ', new THREE.Float32BufferAttribute(rockWZ, 1));
    }
    geometries.push(g);
    const mesh = new THREE.Mesh(g, matMap[k]);
    mesh.castShadow = k !== 'lampGlow';
    mesh.receiveShadow = k !== 'lampGlow';
    mesh.name = `vlc-props-${k}`;
    group.add(mesh);
  }

  // Soft additive warm amber twilight ground glow pools under every streetlamp & bollard!
  const haloTex = makeHaloTexture();
  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex, color: '#ffcb7a', transparent: true, opacity: 0.0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  materials.push(haloMat);
  if (haloTex) materials.push(haloTex);
  let haloInst = null;
  if (haloCoords.length) {
    const hGeo = new THREE.PlaneGeometry(1, 1);
    hGeo.rotateX(-Math.PI / 2);
    geometries.push(hGeo);
    haloInst = new THREE.InstancedMesh(hGeo, haloMat, haloCoords.length);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    haloCoords.forEach(([x, y, z, rad], i) => {
      m4.compose(s2t(x, y, z), q4, new THREE.Vector3(rad, 1, rad));
      haloInst.setMatrixAt(i, m4);
    });
    haloInst.instanceMatrix.needsUpdate = true;
    haloInst.renderOrder = 2;
    group.add(haloInst);
  }

  // Combined bridge/pier deck + guard railing collision geometry
  const walkGeo = buildBucketGeo(walkB, { withColor: false });
  const obsGeo = buildBucketGeo(obstacleB, { withColor: false });
  geometries.push(walkGeo, obsGeo);

  return {
    group,
    walkGeometry: walkGeo,
    obstacleGeometry: obsGeo,
    benchObstacles,
    benchSeats,
    updateLighting(gradeName, rain = 0) {
      const dark = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora';
      const warm = gradeName === 'golden';
      lampMat.emissiveIntensity = gradeName === 'night' ? 6.4 : dark ? 5.2 : warm ? 2.4 : (0.55 + rain * 1.6);
      haloMat.opacity = gradeName === 'night' ? 0.56 + rain * 0.22
        : dark ? 0.44 + rain * 0.24
        : warm ? 0.16 + rain * 0.15
        : rain * 0.18;
      if (haloInst) haloInst.visible = haloMat.opacity > 0.02;
      matMap.limestone.roughness = 0.68 * (1 - rain * 0.52);
      matMap.travertine.roughness = 1.0 * (1 - rain * 0.46);
      matMap.pietraDura.roughness = 1.0 * (1 - rain * 0.48);
      matMap.dutchBrick.roughness = 1.0 * (1 - rain * 0.50);
      matMap.teak.roughness = 0.56 * (1 - rain * 0.58);
      matMap.rock.roughness = 0.88 * (1 - rain * 0.55);
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
