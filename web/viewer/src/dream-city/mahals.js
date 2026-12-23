// Dream Lake City — living Royal Mahals (see ./index.js for the module contract).
//
// Dresses the two heritage palaces (lake-city/palaces-heritage.js, untouched) for evening life:
//   Raj Niwas    twin lotus fountains in the courtyard pool, arch lanterns, courtyard lantern strings, parapet diyas,
//                marigold torans, a musicians' shamiana on the west rooftop promenade, floating diyas on pool and lake.
//   Surya Mahal  a tiered lotus fountain on the lakeside plaza, a rangoli medallion at the east entrance, arcade
//                lanterns and torans, brass deepa-stambhas, floating diyas on the chevron pool.
// Every level and arch below is taken from the heritage builder's own numbers, so things stand on real floors and
// hang from real soffits. Static parts are vertex-colour meshes that fold into the city's shared draws: the stone
// is drawn with the heritage palaces' own Makrana marble / Jaisalmer sandstone materials, and whatever hangs or
// grows (lanterns, marigold torans, tassels, urn flowers) carries the engine's wind patch (./botanical.js), so it
// sways with the same gusts as the city's trees. Beyond that the module draws four meshes: the fountain water, the
// lantern glass, the shamiana's silk canopy (pbr.js patchWindCloth) and the night-only flame / floating-diya layer.
import * as THREE from 'three';
import { Frame2D, addBeam, addCyl, addRotBox, addSphere, buildBucketGeo, faceNormal, makeBucket, pushQuad, pushTri, s2t } from '../lake-city/geo.js';
import { addCrossedCard, calibratedRgb, chainCompile, getHeritageMarbleTex, getHeritageSandstoneTex, patchWindCloth } from '../lake-city/pbr.js';
import { GERSTNER_WAVES, stepPendulum } from '../lake-city/physics.js';
import { mulberry32 } from '../util.js';
import { matchBatch, sprayMaterial, swayMaterial } from './botanical.js';

const C = {
  marble: calibratedRgb('#dfd8cb'), marbleWarm: calibratedRgb('#d1c6b3'), sand: calibratedRgb('#b87d52'), sandDeep: calibratedRgb('#8c5634'),
  brass: calibratedRgb('#c99c3e', 1, 0.02, 0.9), copper: calibratedRgb('#b06a3c', 1, 0.02, 0.9),
  marigold: calibratedRgb('#e08a1c'), marigoldLight: calibratedRgb('#ecb630'), jasmine: calibratedRgb('#e9e4d4'), leaf: calibratedRgb('#3f6b2c'),
  leafDark: calibratedRgb('#2c4f24'), magenta: calibratedRgb('#b8306e'), crimson: calibratedRgb('#7c2428'), saffron: calibratedRgb('#c87628'),
  ivory: calibratedRgb('#e4ded2'), indigo: calibratedRgb('#2f4a6a'), teal: calibratedRgb('#2f7a72'), clay: calibratedRgb('#9a5a38'),
  rose: calibratedRgb('#c8647a'), rosewood: calibratedRgb('#4f3422'), teak: calibratedRgb('#8a5a32'), cord: calibratedRgb('#3a2c20'),
  glassAmber: [1.0, 0.66, 0.30], glassRuby: [1.0, 0.36, 0.22], glassPearl: [1.0, 0.86, 0.62],
};

const pushV = (out, p, n, c, u = 0, v = 0) => {
  out.pos.push(p[0], p[2], -p[1]); out.nor.push(n[0], n[2], -n[1]); out.uv.push(u, v); out.col.push(c[0], c[1], c[2]);
};
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const STONE_TILE = 1.3;        // metres per repeat of the heritage stone maps on turned work
const LANTERN_CHAIN = 0.085;   // chain between hook and cap on the unit lantern (scaled with the lantern)
const LANTERN_ARM = 0.27;      // hook to the lantern's centre of mass on the unit lantern: the pendulum length
const smooth01 = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const GARLAND_SWAY = 0.045;

// Revolve a profile [[r, z], ...] (z relative to z0) around the vertical axis at (cx, cy) with smooth normals.
// A profile that climbs faces outwards, one that descends faces the axis (bowl interiors).
function lathe(out, cx, cy, z0, prof, segs, col, s = 1) {
  const n = prof.length;
  const nrm = [];
  for (let i = 0; i < n; i++) {
    const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)];
    const dr = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dr, dz) || 1;
    nrm.push([dz / l, -dr / l]);
  }
  const colOf = (i) => (typeof col === 'function' ? col(i) : col);
  // stone maps: whole repeats around the widest ring (no seam), arc length up the profile
  let rMax = 0;
  const vAt = [0];
  for (let i = 0; i < n; i++) {
    rMax = Math.max(rMax, prof[i][0] * s);
    if (i) vAt.push(vAt[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]) * s / STONE_TILE);
  }
  const uRep = Math.max(1, Math.round((Math.PI * 2 * rMax) / STONE_TILE));
  for (let j = 0; j < segs; j++) {
    const a0 = (j / segs) * Math.PI * 2, a1 = ((j + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const u0 = (j / segs) * uRep, u1 = ((j + 1) / segs) * uRep;
    for (let i = 0; i < n - 1; i++) {
      const ra = prof[i][0] * s, rb = prof[i + 1][0] * s, za = z0 + prof[i][1] * s, zb = z0 + prof[i + 1][1] * s;
      const na = nrm[i], nb = nrm[i + 1];
      const ca = colOf(i), cb = colOf(i + 1);
      const p00 = [cx + c0 * ra, cy + s0 * ra, za], p01 = [cx + c1 * ra, cy + s1 * ra, za];
      const p10 = [cx + c0 * rb, cy + s0 * rb, zb], p11 = [cx + c1 * rb, cy + s1 * rb, zb];
      const n00 = [c0 * na[0], s0 * na[0], na[1]], n01 = [c1 * na[0], s1 * na[0], na[1]];
      const n10 = [c0 * nb[0], s0 * nb[0], nb[1]], n11 = [c1 * nb[0], s1 * nb[0], nb[1]];
      if (ra > 1e-4) { pushV(out, p00, n00, ca, u0, vAt[i]); pushV(out, p01, n01, ca, u1, vAt[i]); pushV(out, p11, n11, cb, u1, vAt[i + 1]); }
      if (rb > 1e-4) { pushV(out, p00, n00, ca, u0, vAt[i]); pushV(out, p11, n11, cb, u1, vAt[i + 1]); pushV(out, p10, n10, cb, u0, vAt[i + 1]); }
    }
  }
}

// Round tube along a polyline (plan points) with per-segment colour / radius: garlands, cords, lantern chains.
function tube(out, pts, radius, sides, col) {
  const rOf = (i) => (typeof radius === 'function' ? radius(i) : radius);
  const cOf = (i) => (typeof col === 'function' ? col(i) : col);
  const rings = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const up = Math.abs(tz) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    let bx = ty * up[2] - tz * up[1], by = tz * up[0] - tx * up[2], bz = tx * up[1] - ty * up[0];
    const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
    const nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx;
    const ring = [];
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      const d = [bx * ca + nx * sa, by * ca + ny * sa, bz * ca + nz * sa];
      const r = rOf(i);
      ring.push([[pts[i][0] + d[0] * r, pts[i][1] + d[1] * r, pts[i][2] + d[2] * r], d]);
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    const c = cOf(i);
    for (let k = 0; k < sides; k++) {
      const k1 = (k + 1) % sides;
      const a = rings[i][k], b = rings[i][k1], d = rings[i + 1][k1], e = rings[i + 1][k];
      pushV(out, a[0], a[1], c); pushV(out, b[0], b[1], c); pushV(out, d[0], d[1], c);
      pushV(out, a[0], a[1], c); pushV(out, d[0], d[1], c); pushV(out, e[0], e[1], c);
    }
  }
}

const tri2 = (out, a, b, c, col) => {
  const n = faceNormal(a, b, c);
  pushTri(out, a, b, c, n, [0, 0], [1, 0], [0, 1], col);
  pushTri(out, a, c, b, [-n[0], -n[1], -n[2]], [0, 0], [0, 1], [1, 0], col);
};

// Soffit height of the heritage cusped arch (same curve as addCuspedArch) at local u.
function archSoffit(u, u0, u1, wSpring, wCrown, cusps = 5) {
  const t = Math.min(1, Math.max(0, (u - u0) / (u1 - u0)));
  const rz = Math.max(0.12, wCrown - wSpring);
  return wSpring + Math.pow(Math.sin(Math.PI * (1 - t)), 0.78) * rz - Math.abs(Math.sin(t * Math.PI * cusps)) * rz * 0.14;
}

export function buildLivingMahals(ctx) {
  const { lc, spec, sampler, shared } = ctx;
  const h = spec.heritage || {};
  const group = new THREE.Group();
  group.name = 'dream-mahals';

  const B = {
    stone: makeBucket(), sand: makeBucket(), brass: makeBucket(), cloth: makeBucket(), wood: makeBucket(), obs: makeBucket(),
    garland: makeBucket(),    // torans, tassels: sway between their pins
    silk: makeBucket(),       // the shamiana canopy (wind cloth; uv.x = how free the cloth is)
    card: makeBucket(),       // flower sprays
  };
  // Night layer (flames + floating diyas) and fountain water are hand-packed: scene-space arrays.
  const night = { pos: [], anchor: [], col: [] };
  const waterAll = { pos: [], uv: [], kp: [] };          // both palaces' fountains: one mesh, one draw
  const water = { raj: waterAll, surya: waterAll };
  const lightDefs = [];
  const lightBase = [];
  const lightDay = [];            // sparse: daylight-bounce fills, by light index
  const interactables = [];
  const anchors = { rajNiwas: {}, suryaMahal: {} };
  const counts = { lanterns: 0, diyas: 0, floatingDiyas: 0, torans: 0, lampTowers: 0, fountains: 0 };
  const rnd = mulberry32(0x6d41a15);

  // ---- shared small builders ------------------------------------------------------------------------------------
  const nightV = (p, a, mode, c, e) => {
    night.pos.push(p[0], p[2], -p[1]); night.anchor.push(a[0], a[2], -a[1], mode); night.col.push(c[0], c[1], c[2], e);
  };
  // Teardrop flame whose base sits at p (plan). mode 0 fixed, 1 pool float, 2 lake float (bobbing in the shader).
  const flame = (p, s = 1, mode = 0, anchor = p) => {
    const r = 0.021 * s, hgt = 0.085 * s, zm = p[2] + hgt * 0.34;
    const cLow = [1.0, 0.42, 0.10], cTop = [1.0, 0.80, 0.36];
    for (let k = 0; k < 5; k++) {
      const a0 = (k / 5) * Math.PI * 2, a1 = ((k + 1) / 5) * Math.PI * 2;
      const q0 = [p[0] + Math.cos(a0) * r, p[1] + Math.sin(a0) * r, zm], q1 = [p[0] + Math.cos(a1) * r, p[1] + Math.sin(a1) * r, zm];
      nightV(p, anchor, mode, cLow, 1); nightV(q1, anchor, mode, cLow, 1); nightV(q0, anchor, mode, cLow, 1);
      nightV(q0, anchor, mode, cLow, 1); nightV(q1, anchor, mode, cLow, 1); nightV([p[0], p[1], p[2] + hgt], anchor, mode, cTop, 1);
    }
  };
  const DIYA = [[0.022, 0], [0.05, 0.02], [0.056, 0.03], [0.034, 0.021]];
  const diya = (p) => { lathe(B.cloth, p[0], p[1], p[2], DIYA, 6, C.clay); flame([p[0], p[1], p[2] + 0.022]); counts.diyas++; };
  const floatingDiya = (p, mode) => {
    // leaf plate + clay bowl + flame; all in the night layer so the whole thing bobs together and hides by day
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
      const r0 = 0.10, r1 = 0.055;
      const q0 = [p[0] + Math.cos(a0) * r0, p[1] + Math.sin(a0) * r0, p[2] + 0.006], q1 = [p[0] + Math.cos(a1) * r0, p[1] + Math.sin(a1) * r0, p[2] + 0.006];
      const cc = k % 2 ? C.leaf : C.marigold;
      nightV([p[0], p[1], p[2] + 0.006], p, mode, cc, 0); nightV(q0, p, mode, cc, 0); nightV(q1, p, mode, cc, 0);
      const b0 = [p[0] + Math.cos(a0) * 0.03, p[1] + Math.sin(a0) * 0.03, p[2] + 0.006], b1 = [p[0] + Math.cos(a1) * 0.03, p[1] + Math.sin(a1) * 0.03, p[2] + 0.006];
      const t0 = [p[0] + Math.cos(a0) * r1, p[1] + Math.sin(a0) * r1, p[2] + 0.04], t1 = [p[0] + Math.cos(a1) * r1, p[1] + Math.sin(a1) * r1, p[2] + 0.04];
      nightV(b0, p, mode, C.clay, 0); nightV(b1, p, mode, C.clay, 0); nightV(t1, p, mode, C.clay, 0);
      nightV(b0, p, mode, C.clay, 0); nightV(t1, p, mode, C.clay, 0); nightV(t0, p, mode, C.clay, 0);
    }
    flame([p[0], p[1], p[2] + 0.028], 1.15, mode, p);
    counts.floatingDiyas++;
  };

  // Hanging brass-and-glass kandeel: `top` is the point on the soffit / cord it hangs from. Every lantern is one
  // instance of a unit lantern (hook at the origin, LANTERN_CHAIN of chain, then the body) and swings about its hook
  // as a damped pendulum (see the lantern section below), so only its hook, size and glass tint are recorded here.
  const lanternList = [];
  const lantern = (top, chain = 0.16, s = 1, tint = C.glassAmber) => {
    lanternList.push(top[0], top[1], top[2], s, tint[0], tint[1], tint[2]);
    counts.lanterns++;
  };
  const unitLantern = () => {
    const out = makeBucket(), z = -LANTERN_CHAIN, flag = (v0, g) => { for (let i = v0; i < out.pos.length / 3; i++) { out.uv[i * 2] = g; out.uv[i * 2 + 1] = 0; } };
    addBeam(out, [0, 0, 0], [0, 0, z + 0.005], 0.008, C.brass, 3);
    lathe(out, 0, 0, z, [[0.094, -0.072], [0.086, -0.05], [0.03, -0.012], [0.012, 0.005]], 6, C.brass);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r = 0.083, w = 0.009;
      const tx = -sa * w, ty = ca * w;
      pushQuad(out, [ca * r - tx, sa * r - ty, z - 0.27], [ca * r + tx, sa * r + ty, z - 0.27],
        [ca * r + tx, sa * r + ty, z - 0.072], [ca * r - tx, sa * r - ty, z - 0.072], [ca, sa, 0], [0, 0], [1, 0], [1, 1], [0, 1], C.brass);
    }
    lathe(out, 0, 0, z, [[0, -0.36], [0.016, -0.335], [0.05, -0.30], [0.09, -0.275], [0.082, -0.265]], 6, C.brass);
    flag(0, 0);
    const g0 = out.pos.length / 3;
    lathe(out, 0, 0, z, [[0.074, -0.27], [0.08, -0.17], [0.074, -0.072]], 6, [1, 1, 1]);
    flag(g0, 1);
    return out;
  };

  const sagPts = (a, b, sag, n) => {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t)]);
    }
    return pts;
  };
  // Marigold toran: beaded swag between two pins, mango leaves under it and a tassel at each end.
  const toran = (a, b, sag, { leaves = true, tassel = 0.42 } = {}) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(6, Math.round(len / 0.13));
    const pts = sagPts(a, b, sag, n);
    const g0 = B.garland.pos.length / 3;
    tube(B.garland, pts, (i) => (i % 2 ? 0.045 : 0.036), 4, (i) => (i % 3 === 2 ? C.marigoldLight : C.marigold));
    if (leaves) {
      const dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len;
      for (let i = 1; i < n; i += 2) {
        const p = pts[i];
        tri2(B.garland, [p[0] - dx * 0.035, p[1] - dy * 0.035, p[2] - 0.03], [p[0] + dx * 0.035, p[1] + dy * 0.035, p[2] - 0.03], [p[0], p[1], p[2] - 0.2], i % 4 === 1 ? C.leaf : C.leafDark);
      }
    }
    for (const e of [a, b]) {
      addSphere(B.brass, e[0], e[1], e[2], 0.04, 0.04, 0.04, 6, 4, C.brass);
      if (tassel > 0) {
        const tp = [];
        for (let i = 0; i <= 5; i++) tp.push([e[0], e[1], e[2] - 0.03 - (tassel * i) / 5]);
        tube(B.garland, tp, (i) => (i === 5 ? 0.05 : 0.03), 4, (i) => (i % 2 ? C.jasmine : C.marigold));
      }
    }
    // Sway weights: the swag is pinned at both ends and freest at the bottom of its sag; mango leaves and tassels
    // hang below the string and swing a little further.
    const G = B.garland, l2 = len * len || 1;
    for (let i = g0; i < G.pos.length / 3; i++) {
      const px = G.pos[i * 3], pz = G.pos[i * 3 + 1], py = -G.pos[i * 3 + 2];
      const t = clamp01(((px - a[0]) * (b[0] - a[0]) + (py - a[1]) * (b[1] - a[1]) + (pz - a[2]) * (b[2] - a[2])) / l2);
      const zLine = a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t);
      const w = clamp01(0.6 * 4 * t * (1 - t) + clamp01((zLine - pz) / 0.45) * 0.4);
      G.uv[i * 2] = 0; G.uv[i * 2 + 1] = 1 - w;
    }
    counts.torans++;
  };
  // Toran across the head of a heritage cusped arch, pinned on the masonry just above the soffit, `off` proud of the face.
  const archToran = (fr, u0, u1, vFace, wSpring, wCrown, cusps = 5) => {
    const span = u1 - u0, e = span * 0.15;
    const w = archSoffit(u0 + e, u0, u1, wSpring, wCrown, cusps) + 0.1;
    toran(fr.pt(u0 + e, vFace, w), fr.pt(u1 - e, vFace, w), Math.min(0.34, Math.max(0.16, span * 0.11)));
  };

  // Tiered brass deepa-stambha lamp tower standing on the floor at p.
  const lampTower = (p, hgt = 2.15) => {
    const [x, y, z] = p;
    lathe(B.brass, x, y, z, [[0.30, 0], [0.30, 0.05], [0.22, 0.09], [0.15, 0.2], [0.06, 0.3], [0.045, 0.34]], 10, C.brass);
    addCyl(B.brass, x, y, z + 0.3, z + hgt - 0.16, 0.042, 0.032, 6, C.brass, 1.6, false);
    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const zt = z + 0.62 + (t / (tiers - 1)) * (hgt - 0.95);
      const r = 0.30 - t * 0.04;
      lathe(B.brass, x, y, zt, [[0.045, -0.05], [r * 0.6, -0.02], [r, 0.012], [r + 0.02, 0.03], [r - 0.01, 0.034], [0.04, 0.02]], 10, C.brass);
      const nf = 7 - t;
      for (let k = 0; k < nf; k++) {
        const a = (k / nf) * Math.PI * 2 + t * 0.4;
        flame([x + Math.cos(a) * (r - 0.03), y + Math.sin(a) * (r - 0.03), zt + 0.03], 0.9);
      }
    }
    lathe(B.brass, x, y, z + hgt - 0.17, [[0.03, 0], [0.075, 0.04], [0.085, 0.09], [0.04, 0.13], [0.05, 0.16], [0.0, 0.17]], 8, C.brass);
    flame([x, y, z + hgt], 1.5);
    addRotBox(B.obs, x, y, z + 0.9, 0.5, 0.5, 1.8, 0);
    counts.lampTowers++;
  };

  // Urn with a bougainvillea mound.
  const flowerUrn = (p, s = 1, stone = C.marbleWarm) => {
    const [x, y, z] = p;
    lathe(B.stone, x, y, z, [[0.2, 0], [0.2, 0.05], [0.12, 0.1], [0.16, 0.2], [0.3, 0.42], [0.33, 0.58], [0.27, 0.66], [0.3, 0.7], [0.26, 0.7], [0, 0.66]], 10, stone, s);
    // a dark leafy heart, then the engine's flower-spray cards: leaf sprigs, magenta bracts, a few trailing stems
    addSphere(B.cloth, x, y, z + 0.76 * s, 0.25 * s, 0.25 * s, 0.16 * s, 8, 5, C.leaf);
    const lf = (k) => (k % 2 ? C.leaf : [C.leaf[0] * 1.35, C.leaf[1] * 1.3, C.leaf[2] * 1.1]);
    for (let k = 0; k < 20; k++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.3 * s, hh = (0.26 + rnd() * 0.14) * s;
      const col = k % 5 < 2 ? lf(k) : k % 5 === 2 ? C.rose : C.magenta;
      addCrossedCard(B.card, x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + (0.7 + rnd() * 0.14 - rr * 0.3) * s, 0.36 * s, hh, rnd() * Math.PI, col, 0.24, false);
    }
    for (let k = 0; k < 5; k++) {
      const a = (k + rnd() * 0.6) * 1.2566, rr = 0.3 * s, u0 = B.card.uv.length;
      addCrossedCard(B.card, x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + 0.74 * s, 0.26 * s, (0.26 + rnd() * 0.12) * s, rnd() * Math.PI, k % 2 ? C.magenta : lf(k), 0.16, true);
      for (let i = u0 + 1; i < B.card.uv.length; i += 2) B.card.uv[i] = 1 - B.card.uv[i];     // hangs: the free end is the bottom
    }
    addRotBox(B.obs, x, y, z + 0.5, 0.6 * s, 0.6 * s, 1.0, 0);
  };

  // ---- fountain water (kind 0 falling stream, 1 still disc, 2 splash ring) ----------------------------------------
  const wV = (W, p, u, v, kind, ph) => { W.pos.push(p[0], p[2], -p[1]); W.uv.push(u, v); W.kp.push(kind, ph); };
  const wStream = (W, a, b, lift, r0, r1, ph) => {
    const n = 7, pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + lift * 4 * t * (1 - t) + (b[2] - a[2]) * t * t]);
    }
    const dx = b[0] - a[0], dy = b[1] - a[1], dl = Math.hypot(dx, dy) || 1;
    const sx = -dy / dl, sy = dx / dl;
    // two crossed ribbons read from every side without a tube's triangle count
    for (const [ox, oy, oz] of [[sx, sy, 0], [0, 0, 1]]) {
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n;
        const ra = r0 + (r1 - r0) * t0, rb = r0 + (r1 - r0) * t1;
        const p = pts[i], q = pts[i + 1];
        const A = [p[0] - ox * ra, p[1] - oy * ra, p[2] - oz * ra], Bq = [p[0] + ox * ra, p[1] + oy * ra, p[2] + oz * ra];
        const D = [q[0] - ox * rb, q[1] - oy * rb, q[2] - oz * rb], E = [q[0] + ox * rb, q[1] + oy * rb, q[2] + oz * rb];
        wV(W, A, 0, t0, 0, ph); wV(W, Bq, 1, t0, 0, ph); wV(W, E, 1, t1, 0, ph);
        wV(W, A, 0, t0, 0, ph); wV(W, E, 1, t1, 0, ph); wV(W, D, 0, t1, 0, ph);
      }
    }
  };
  const wDisc = (W, c, r, kind, ph, segs = 20) => {
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * Math.PI * 2, a1 = ((k + 1) / segs) * Math.PI * 2;
      wV(W, c, 0.5, 0.5, kind, ph);
      wV(W, [c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r, c[2]], 0.5 + Math.cos(a0) * 0.5, 0.5 + Math.sin(a0) * 0.5, kind, ph);
      wV(W, [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r, c[2]], 0.5 + Math.cos(a1) * 0.5, 0.5 + Math.sin(a1) * 0.5, kind, ph);
    }
  };

  // Two-tier lotus fountain rising from a water surface at zW (scale s). Streams land at zW.
  const lotusFountain = (W, x, y, zW, s, stone) => {
    const petals = (r, z, n, col) => {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, da = (Math.PI / n) * 0.72;
        const p0 = [x + Math.cos(a - da) * r * s, y + Math.sin(a - da) * r * s, zW + z * s];
        const p1 = [x + Math.cos(a + da) * r * s, y + Math.sin(a + da) * r * s, zW + z * s];
        const tip = [x + Math.cos(a) * (r + 0.13) * s, y + Math.sin(a) * (r + 0.13) * s, zW + (z - 0.035) * s];
        const low = [x + Math.cos(a) * (r - 0.05) * s, y + Math.sin(a) * (r - 0.05) * s, zW + (z - 0.12) * s];
        tri2(B.stone, p0, p1, tip, col);
        tri2(B.stone, p1, p0, low, col);
      }
    };
    lathe(B.stone, x, y, zW, [[0.36, -0.14], [0.34, 0.02], [0.2, 0.08], [0.13, 0.16], [0.11, 0.4], [0.15, 0.46], [0.12, 0.52]], 12, stone, s);
    lathe(B.stone, x, y, zW, [[0.12, 0.5], [0.34, 0.56], [0.56, 0.66], [0.63, 0.76], [0.625, 0.785], [0.59, 0.775], [0.5, 0.7], [0.2, 0.64], [0, 0.63]], 20, stone, s);
    petals(0.62, 0.775, 12, C.marble);
    lathe(B.stone, x, y, zW, [[0.1, 0.63], [0.08, 0.8], [0.07, 1.0], [0.1, 1.04]], 10, stone, s);
    lathe(B.stone, x, y, zW, [[0.09, 1.02], [0.2, 1.06], [0.31, 1.13], [0.35, 1.2], [0.345, 1.222], [0.32, 1.21], [0.26, 1.15], [0.1, 1.11], [0, 1.1]], 16, stone, s);
    petals(0.345, 1.212, 8, C.marble);
    lathe(B.brass, x, y, zW, [[0.05, 1.1], [0.07, 1.2], [0.085, 1.3], [0.06, 1.4], [0.022, 1.47], [0, 1.5]], 8, C.brass, s);
    // water: crown jet, bowl films, overflow streams and splash rings
    wDisc(W, [x, y, zW + 1.2 * s], 0.325 * s, 1, 0.3, 14);
    wDisc(W, [x, y, zW + 0.762 * s], 0.59 * s, 1, 0.7, 18);
    const top = [x, y, zW + 1.49 * s];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.2;
      wStream(W, top, [x + Math.cos(a) * 0.2 * s, y + Math.sin(a) * 0.2 * s, zW + 1.2 * s], 0.26 * s, 0.012 * s, 0.02 * s, k * 0.17);
    }
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      wStream(W, [x + ca * 0.345 * s, y + sa * 0.345 * s, zW + 1.212 * s], [x + ca * 0.46 * s, y + sa * 0.46 * s, zW + 0.765 * s], 0.012 * s, 0.022 * s, 0.03 * s, k * 0.13 + 0.4);
    }
    for (let k = 0; k < 12; k++) {
      const a = ((k + 0.5) / 12) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const land = [x + ca * 0.8 * s, y + sa * 0.8 * s, zW + 0.004];
      wStream(W, [x + ca * 0.625 * s, y + sa * 0.625 * s, zW + 0.776 * s], land, 0.014 * s, 0.024 * s, 0.036 * s, k * 0.11 + 0.1);
      wDisc(W, land, 0.24 * s, 2, k * 0.31, 8);
    }
    counts.fountains++;
  };

  // =================================================================================================================
  // RAJ NIWAS
  // =================================================================================================================
  if (h.tajLakePalace) {
    const t = h.tajLakePalace;
    const info = lc?.heritage?.tajInfo;
    const wz = info?.wz ?? t.waterZ ?? spec.lake?.waterZ ?? -1.35;
    const yaw = info?.yaw ?? t.yaw ?? 0;
    const f = new Frame2D(t.center[0], t.center[1], wz, yaw);
    const D = info?.deckW ?? 1.85, R = info?.roofW ?? 8.37;
    const W = water.raj;

    // 1. Twin lotus fountains in the courtyard lotus pool (between the three brass urlis; pool film at D + 0.16).
    for (const u of [-0.7, 2.7]) {
      const p = f.pt(u, 0.2, D + 0.16);
      lotusFountain(W, p[0], p[1], p[2], 1, C.marble);
    }
    anchors.rajNiwas.fountain = f.pt(1.0, 0.2, D + 0.16);

    // 2. Arch lanterns: one under the crown of every portal, centred in the wall thickness.
    const hang = (u, v, w, chain, s, tint) => lantern(f.pt(u, v, w), chain, s, tint);
    for (const [u0, u1] of [[-10.8, -8.0], [-5.2, -2.0], [0.8, 4.0], [5.8, 7.6]]) hang((u0 + u1) / 2, -5.08, D + 3.165, 0.14, 1.45);
    for (const [u0, u1] of [[-9.8, -6.6], [-2.4, 0.8]]) hang((u0 + u1) / 2, 6.15, D + 3.065, 0.12, 1.4);
    for (const v of [-3.075, 0, 3.075]) hang(-8.02, v, D + 3.268, 0.1, 1.45, v === 0 ? C.glassRuby : C.glassAmber);
    for (const v of [-9.3, 0, 9.3]) hang(-17.82, v, D + 3.178, 0.14, 1.45);
    for (const v of [-12.1, 12.1]) hang(-15.55, v, D + 3.178, 0.14, 1.45, C.glassRuby);
    for (const u of [-11.5, 3.8]) hang(u, -8.38, D + 3.105, 0.12, 1.4);
    for (const u of [-8.5, 0]) hang(u, -9.52, D + 2.664, 0.04, 0.95, C.glassPearl);
    for (const u of [-3.4, 0, 3.4]) for (const v of [-8.18, -5.26]) hang(u, v, R + 2.575, 0.1, 1.25, u === 0 ? C.glassRuby : C.glassAmber);

    // Lantern strings across the courtyard, tied to the Darbar chhajja (v -4.55) and the suite cornice (v 5.85).
    for (const u of [-4.6, 0.6]) {
      const a = f.pt(u, -4.55, R - 0.16), b = f.pt(u, 5.85, D + 5.6);
      const pts = sagPts(a, b, 1.25, 22);
      tube(B.wood, pts, 0.011, 3, C.cord);
      for (const e of [a, b]) addSphere(B.brass, e[0], e[1], e[2], 0.045, 0.045, 0.045, 6, 4, C.brass);
      for (let i = 2; i <= 20; i += 2) lantern([pts[i][0], pts[i][1], pts[i][2] - 0.008], 0.07, 0.9, i % 6 === 0 ? C.glassRuby : (i % 4 === 0 ? C.glassPearl : C.glassAmber));
    }

    // 3. Clay diyas on the roof parapet dado, in the crenels between the kangura merlons.
    for (let k = 0; k < 28; k++) {
      const u = -12.64 + 0.92 * k;
      diya(f.pt(u, -8.55, R + 0.36));
      if (k % 2 === 0) diya(f.pt(u, -4.99, R + 0.36));
    }
    // West promenade rail coping (between Diwali's own lamp positions).
    for (let v = -10.0; v <= 10.1; v += 2.4) diya(f.pt(-17.84, v, R + 0.98));

    // 4. Deepa-stambhas: stair portal in the courtyard, lake portal on the south verandah.
    for (const [u, v] of [[5.25, -4.42], [8.15, -4.42], [2.05, -8.98], [5.55, -8.98]]) lampTower(f.pt(u, v, D));

    // 5. Marigold torans where the festival layer hangs none.
    const wgf = new Frame2D(...f.pt(-17.82, 0, 0), yaw + Math.PI * 0.5); // U = palace v, V = -(u + 17.82)
    for (const [v0, v1] of [[-11.0, -7.6], [-2.2, 2.2], [7.6, 11.0]]) archToran(wgf, v0, v1, 0.245, D + 2.45, D + 3.30);
    archToran(f, -9.8, -6.6, 5.955, D + 2.38, D + 3.18);
    for (const [u0, u1] of [[-12.6, -10.4], [2.6, 5.0]]) archToran(f, u0, u1, -8.605, D + 2.42, D + 3.22);
    for (const [u0, u1] of [[-4.92, -1.88], [-1.52, 1.52], [1.88, 4.92]]) {
      archToran(f, u0, u1, -8.385, R + 1.95, R + 2.68);
      archToran(f, u0, u1, -5.055, R + 1.95, R + 2.68);
    }

    // 6. Musicians' shamiana in the south alcove of the west rooftop promenade (floor = R, inside the jali rails).
    {
      const u0 = -17.35, u1 = -14.05, v0 = -11.55, v1 = -9.35, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
      const wB = R + 2.08, wE = R + 2.2;
      // dhurrie with a border, gaddi and bolsters
      f.box(B.cloth, u0 + 0.1, v0 + 0.08, R, u1 - 0.1, v1 + 0.05, R + 0.014, C.crimson, 1.2);
      f.box(B.cloth, u0 + 0.3, v0 + 0.28, R + 0.014, u1 - 0.3, v1 - 0.15, R + 0.018, C.indigo, 1.2);
      f.box(B.cloth, u0 + 0.42, v0 + 0.4, R + 0.018, u1 - 0.42, v1 - 0.27, R + 0.021, C.saffron, 1.2);
      f.box(B.cloth, -16.85, -11.4, R + 0.014, -14.55, -10.55, R + 0.13, C.crimson, 1.2);
      f.box(B.cloth, -16.8, -11.36, R + 0.13, -14.6, -10.59, R + 0.16, C.ivory, 1.2);
      addBeam(B.cloth, f.pt(-16.55, -11.22, R + 0.29), f.pt(-14.85, -11.22, R + 0.29), 0.13, C.saffron, 8);
      for (const bu of [-16.72, -14.68]) addBeam(B.cloth, f.pt(bu, -11.3, R + 0.25), f.pt(bu, -10.72, R + 0.25), 0.09, C.crimson, 8);
      // four slender marble columns, marble tie beams
      for (const cu of [u0, u1]) for (const cv of [v0, v1]) {
        const p = f.pt(cu, cv, R);
        lathe(B.stone, p[0], p[1], p[2], [[0.13, 0], [0.13, 0.08], [0.085, 0.14], [0.07, 0.3], [0.062, 1.86], [0.085, 1.92], [0.12, 2.0], [0.12, 2.08]], 8, C.marble);
        addRotBox(B.obs, p[0], p[1], p[2] + 1.0, 0.26, 0.26, 2.0, yaw);
      }
      for (const cv of [v0, v1]) f.box(B.stone, u0 - 0.08, cv - 0.06, wB, u1 + 0.08, cv + 0.06, wE, C.marbleWarm, 1.2);
      for (const cu of [u0, u1]) f.box(B.stone, cu - 0.06, v0 - 0.08, wB, cu + 0.06, v1 + 0.08, wE, C.marbleWarm, 1.2);
      // silk canopy: eight gores sagging to a brass kalash, scalloped valance
      const o = 0.18, peak = f.pt(um, vm, R + 2.95);
      const rim = [];
      const ring = [[u0 - o, v0 - o], [um, v0 - o], [u1 + o, v0 - o], [u1 + o, vm], [u1 + o, v1 + o], [um, v1 + o], [u0 - o, v1 + o], [u0 - o, vm]];
      for (const [cu, cv] of ring) rim.push([cu, cv]);
      // Silk on B.silk: uv.x says how free the cloth is (0 at the tie beams and the kalash, 1 mid-gore and at the
      // valance points), which is what the engine's wind-cloth shader billows and ripples.
      const silk = (a, b, c, wa, wb, wc, col) => {
        const n = faceNormal(a, b, c);
        pushTri(B.silk, a, b, c, n, [wa, a[2]], [wb, b[2]], [wc, c[2]], col);
        pushTri(B.silk, a, c, b, [-n[0], -n[1], -n[2]], [wa, a[2]], [wc, c[2]], [wb, b[2]], col);
      };
      const zRim = wE + 0.005, zPk = R + 2.95, NT = 5;
      // a gore's surface: s along the tie beam, t from the beam (0) up to the kalash (1), hanging in a soft catenary
      const gore = (a, b, sv, t) => {
        const ru = a[0] + (b[0] - a[0]) * sv, rv = a[1] + (b[1] - a[1]) * sv;
        return f.pt(ru + (um - ru) * t, rv + (vm - rv) * t, zRim + (zPk - zRim) * (0.5 * t + 0.5 * t * t));
      };
      const free = (t) => Math.sin(Math.PI * Math.min(1, t * 1.06)) * 0.85;
      for (let k = 0; k < 8; k++) {
        const a = rim[k], b = rim[(k + 1) % 8];
        const col = k % 2 ? C.saffron : C.crimson;
        for (let i = 0; i < NT; i++) {
          const t0 = i / NT, t1 = (i + 1) / NT, w0 = free(t0), w1 = i === NT - 1 ? 0 : free(t1);
          const p00 = gore(a, b, 0, t0), p01 = gore(a, b, 0.5, t0), p02 = gore(a, b, 1, t0);
          const p10 = gore(a, b, 0, t1), p11 = gore(a, b, 0.5, t1), p12 = gore(a, b, 1, t1);
          if (i === NT - 1) { silk(p00, p01, p10, w0, w0, 0, col); silk(p01, p02, p10, w0, w0, 0, col); continue; }
          silk(p00, p01, p11, w0, w0, w1, col); silk(p00, p11, p10, w0, w1, w1, col);
          silk(p01, p02, p12, w0, w0, w1, col); silk(p01, p12, p11, w0, w1, w1, col);
        }
        const n = 4;
        for (let i = 0; i < n; i++) {
          const q0 = f.pt(a[0] + (b[0] - a[0]) * (i / n), a[1] + (b[1] - a[1]) * (i / n), zRim);
          const q1 = f.pt(a[0] + (b[0] - a[0]) * ((i + 1) / n), a[1] + (b[1] - a[1]) * ((i + 1) / n), zRim);
          silk(q0, q1, [(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2, q0[2] - 0.24], 0, 0, 1, (i + k) % 2 ? C.ivory : C.marigoldLight);
        }
      }
      lathe(B.brass, peak[0], peak[1], peak[2] - 0.03, [[0.02, 0], [0.09, 0.03], [0.11, 0.1], [0.05, 0.17], [0.06, 0.21], [0, 0.3]], 8, C.brass);
      // instruments at rest: sitar on the gaddi, tanpura against the corner column, tabla pair, bansuri on a cloth
      const sg = f.pt(-16.45, -10.9, R + 0.27), sn = f.pt(-15.78, -11.2, R + 0.47);
      addSphere(B.wood, sg[0], sg[1], sg[2], 0.16, 0.16, 0.125, 10, 6, C.teak);
      addBeam(B.wood, sg, sn, 0.03, C.rosewood, 6);
      addSphere(B.wood, sg[0] + (sn[0] - sg[0]) * 0.86, sg[1] + (sn[1] - sg[1]) * 0.86, sg[2] + (sn[2] - sg[2]) * 0.86 - 0.02, 0.07, 0.07, 0.06, 8, 5, C.teak);
      for (let k = 0; k < 4; k++) {
        const tt = 0.2 + k * 0.17;
        const pp = [sg[0] + (sn[0] - sg[0]) * tt, sg[1] + (sn[1] - sg[1]) * tt, sg[2] + (sn[2] - sg[2]) * tt + 0.03];
        addSphere(B.brass, pp[0], pp[1], pp[2], 0.012, 0.035, 0.012, 5, 3, C.brass);
      }
      const tg = f.pt(-16.98, -11.12, R + 0.19), tn = f.pt(-17.3, -11.5, R + 1.32);
      addSphere(B.wood, tg[0], tg[1], tg[2], 0.18, 0.18, 0.175, 10, 6, C.rosewood);
      addBeam(B.wood, tg, tn, 0.034, C.teak, 6);
      for (const [tu, tv, prof, col] of [
        [-14.78, -10.05, [[0.07, 0.04], [0.098, 0.13], [0.086, 0.29], [0, 0.29]], C.teak],
        [-14.42, -10.1, [[0.06, 0.04], [0.135, 0.14], [0.122, 0.28], [0, 0.28]], C.copper],
      ]) {
        const p = f.pt(tu, tv, R + 0.021);
        addCyl(B.cloth, p[0], p[1], p[2], p[2] + 0.045, 0.13, 0.12, 10, C.crimson);
        lathe(col === C.copper ? B.brass : B.wood, p[0], p[1], p[2], prof, 10, col);
        addCyl(B.cloth, p[0], p[1], p[2] + prof[2][1], p[2] + prof[2][1] + 0.006, prof[2][0] + 0.004, prof[2][0] + 0.004, 10, C.ivory);
        addCyl(B.wood, p[0], p[1], p[2] + prof[2][1] + 0.006, p[2] + prof[2][1] + 0.009, prof[2][0] * 0.4, prof[2][0] * 0.4, 8, C.cord);
      }
      f.box(B.cloth, -16.6, -10.12, R + 0.021, -16.05, -9.82, R + 0.028, C.teal, 1.2);
      addBeam(B.wood, f.pt(-16.55, -10.02, R + 0.041), f.pt(-16.1, -9.92, R + 0.041), 0.012, C.teak, 6);
      // standing brass samai lamp and two small lanterns on the front beam, toran along the entrance
      const sl = f.pt(-14.36, -11.3, R + 0.014);
      lathe(B.brass, sl[0], sl[1], sl[2], [[0.11, 0], [0.11, 0.02], [0.04, 0.06], [0.022, 0.12], [0.02, 0.62], [0.05, 0.66], [0.1, 0.7], [0.105, 0.72], [0.03, 0.71], [0.02, 0.8], [0, 0.84]], 8, C.brass);
      for (let k = 0; k < 5; k++) flame([sl[0] + Math.cos(k * 1.2566) * 0.085, sl[1] + Math.sin(k * 1.2566) * 0.085, sl[2] + 0.722], 0.9);
      for (const lu of [u0 + 0.42, u1 - 0.42]) lantern(f.pt(lu, v1, wB), 0.05, 0.95, C.glassPearl);
      toran(f.pt(u0 + 0.05, v1 + 0.075, wB + 0.06), f.pt(um, v1 + 0.075, wB + 0.06), 0.13, { leaves: false, tassel: 0.3 });
      toran(f.pt(um, v1 + 0.075, wB + 0.06), f.pt(u1 - 0.05, v1 + 0.075, wB + 0.06), 0.13, { leaves: false, tassel: 0.3 });
      // colliders for the gaddi / instruments; the [E] seat puts the avatar cross-legged on the gaddi, facing the terrace
      const gb = f.pt(-15.75, -11.0, R + 0.3), tb = f.pt(-14.6, -10.08, R + 0.2);
      addRotBox(B.obs, gb[0], gb[1], gb[2], 2.9, 1.0, 0.6, yaw);
      addRotBox(B.obs, tb[0], tb[1], tb[2], 0.8, 0.4, 0.4, yaw);
      const sp = s2t(...f.pt(-15.3, -10.92, R + 0.014)), st = s2t(...f.pt(-15.3, -8.9, R));
      const seat = {
        id: 'seat-raj-naubat-gaddi', label: 'Musicians\u2019 Pavilion Gaddi', position: sp, pos: sp, standPos: st, floor: 1, seatH: 0.15, seatTop: 0.15,
        yaw, style: 'lawn', roomId: 'raj-niwas', outdoor: true, indoorView: false, palaceSeat: true,
      };
      interactables.push({
        id: 'mahal-naubat-seat', pos: f.pt(-15.4, -10.1, R), radius: 1.9, label: 'Sit with the instruments',
        enabled: () => !lc?.seated && typeof lc?.sitOnSeat === 'function', onUse: () => lc?.sitOnSeat?.(seat),
      });
      // runner along the promenade and two flower urns at the pavilion mouth
      f.box(B.cloth, -15.95, -8.3, R, -14.85, 11.2, R + 0.012, C.crimson, 1.4);
      f.box(B.cloth, -15.8, -8.15, R + 0.012, -15.0, 11.05, R + 0.015, C.saffron, 1.4);
      for (const uu of [-17.25, -13.95]) flowerUrn(f.pt(uu, 11.35, R), 0.8);
      anchors.rajNiwas.pavilion = f.pt(um, vm, R);
      anchors.rajNiwas.terrace = f.pt(-15.5, 0, R);
      lightDefs.push({ pos: s2t(...f.pt(um, vm + 0.6, R + 1.7)), color: 0xffc070, distance: 13, decay: 1.5, intensity: 0, priority: 0.9 });
      lightBase.push(16);
    }

    // 7. Floating diyas: a few on the courtyard pool, a drift of them on the lake off the south verandah.
    for (let k = 0; k < 11; k++) {
      const u = -4.6 + rnd() * 11.2, v = -2.1 + rnd() * 4.6;
      if (Math.abs(v - 0.2) < 1.15 && u > -3.2 && u < 5.3) continue; // keep clear of urlis and fountains
      floatingDiya(f.pt(u, v, D + 0.164), 1);
    }
    const path = lc?.heritage?.rajpathSamples || [];
    for (let k = 0; k < 64 && counts.floatingDiyas < 52; k++) {
      const u = -31 + rnd() * 45, v = -25.5 + rnd() * 7;
      const p = f.pt(u, v, 0.012);
      if (sampler?.isWater && !sampler.isWater(p[0], p[1], 1.5)) continue;
      if (!path.length && u > -13.5 && u < -4.5) continue;
      if (path.some((sm) => Math.hypot(sm.x - p[0], sm.y - p[1]) < 3.4)) continue;
      floatingDiya(p, 2);
    }

    lightDefs.push(
      { pos: s2t(...f.pt(1.0, 0.2, D + 3.3)), color: 0xffc672, distance: 20, decay: 1.5, intensity: 0, priority: 0.9 },
      { pos: s2t(...f.pt(3.8, -10.6, D + 2.5)), color: 0xffbe68, distance: 16, decay: 1.5, intensity: 0, priority: 0.8 },
      { pos: s2t(...f.pt(-15.5, 3.0, R + 2.0)), color: 0xffc070, distance: 15, decay: 1.5, intensity: 0, priority: 0.7 },
    );
    lightBase.push(22, 16, 12);
  }

  // =================================================================================================================
  // SURYA MAHAL
  // =================================================================================================================
  if (h.leelaPalace) {
    const lp = h.leelaPalace;
    const z0 = lp.z ?? -0.58;
    const [cx, cy] = lp.center;
    const sf = new Frame2D(cx, cy, z0, (lp.yaw || 0) - Math.PI * 0.5);
    const zF = z0 + 0.185; // top of the court's brick inlay (slab 0.16 + 0.025)
    const W = water.surya;

    // 1. Tiered lotus fountain on the open lakeside plaza east of the chevron pool.
    {
      const fx = cx + 30.5, fy = cy;
      lathe(B.sand, fx, fy, zF, [[2.44, 0], [2.44, 0.1], [2.33, 0.15], [2.3, 0.4], [2.41, 0.46], [2.41, 0.54], [2.09, 0.54], [2.05, 0.3], [0, 0.28]], 32,
        (i) => (i >= 4 && i <= 6 ? C.marbleWarm : i >= 7 ? C.teal : C.sand));
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
        lathe(B.stone, fx + Math.cos(a) * 2.25, fy + Math.sin(a) * 2.25, zF + 0.54, [[0.1, 0], [0.12, 0.05], [0.06, 0.1], [0.1, 0.18], [0.05, 0.27], [0, 0.3]], 8, C.marble);
      }
      const zW = zF + 0.44;
      wDisc(W, [fx, fy, zW], 2.07, 1, 0.0, 32);
      lotusFountain(W, fx, fy, zW, 1.7, C.marble);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        lathe(B.brass, fx + ca * 1.82, fy + sa * 1.82, zW - 0.1, [[0.05, 0], [0.035, 0.12], [0.02, 0.17]], 6, C.brass);
        wStream(W, [fx + ca * 1.82, fy + sa * 1.82, zW + 0.07], [fx + ca * 0.72, fy + sa * 0.72, zW + 0.765 * 1.7], 0.62, 0.02, 0.034, k * 0.21);
        diya([fx + Math.cos(a + 0.2) * 2.25, fy + Math.sin(a + 0.2) * 2.25, zF + 0.54]);
      }
      for (let k = 0; k < 12; k++) { const a = k * 0.5236; addRotBox(B.obs, fx + Math.cos(a) * 2.25, fy + Math.sin(a) * 2.25, zF + 0.5, 0.4, 1.25, 1.0, a); }
      for (const [dx, dy] of [[-3.5, -3.5], [3.5, -3.5], [3.5, 3.5], [-3.5, 3.5]]) flowerUrn([fx + dx, fy + dy, zF], 1.0, C.sand);
      for (const dy of [-2.1, 2.1]) lampTower([fx - 3.9, fy + dy, zF], 2.3);
      anchors.suryaMahal.fountain = [fx, fy, zF];
      lightDefs.push({ pos: s2t(fx, fy, zF + 3.4), color: 0xffc672, distance: 22, decay: 1.5, intensity: 0, priority: 0.9 });
      lightBase.push(22);
    }

    // 2. Rangoli medallion inlaid before the east entrance (flat petal bands, concentric with the festival rangoli).
    {
      const rx = cx + 6.4, ry = cy, zr = zF + 0.012, N = 192;
      const pal = [C.saffron, C.crimson, C.ivory, C.marigoldLight, C.marigold, C.teal, C.ivory, C.rose, C.marbleWarm, C.sandDeep];
      const radii = (th) => [0, 0.2, 0.24 + 0.44 * Math.pow(Math.abs(Math.cos(4 * th)), 0.8), 0.74, 0.83, 0.86 + 0.44 * Math.pow(Math.abs(Math.cos(8 * th)), 0.85),
        1.36, 1.45, 1.47 + 0.22 * Math.abs(Math.cos(12 * th)), 1.76, 1.85];
      for (let j = 0; j < N; j++) {
        const t0 = (j / N) * Math.PI * 2, t1 = ((j + 1) / N) * Math.PI * 2;
        const r0 = radii(t0), r1 = radii(t1);
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        for (let i = 0; i < 10; i++) {
          const a = [rx + c0 * r0[i], ry + s0 * r0[i], zr], b = [rx + c1 * r1[i], ry + s1 * r1[i], zr];
          const c = [rx + c1 * r1[i + 1], ry + s1 * r1[i + 1], zr], d = [rx + c0 * r0[i + 1], ry + s0 * r0[i + 1], zr];
          if (i === 0) pushTri(B.cloth, a, d, c, [0, 0, 1], [0, 0], [0, 0], [0, 0], pal[0]);
          else pushQuad(B.cloth, a, d, c, b, [0, 0, 1], [0, 0], [0, 0], [0, 0], [0, 0], pal[i]);
        }
        pushQuad(B.cloth, [rx + c0 * 1.85, ry + s0 * 1.85, zF], [rx + c1 * 1.85, ry + s1 * 1.85, zF], [rx + c1 * 1.85, ry + s1 * 1.85, zr], [rx + c0 * 1.85, ry + s0 * 1.85, zr],
          [c0, s0, 0], [0, 0], [0, 0], [0, 0], [0, 0], C.sandDeep);
      }
      for (let k = 0; k < 16; k++) { const a = (k + 0.5) * 0.3927; diya([rx + Math.cos(a) * 1.62, ry + Math.sin(a) * 1.62, zr]); }
      for (const dy of [-3.1, 3.1]) lampTower([cx + 5.45, cy + dy, zF], 2.2);
      anchors.suryaMahal.rangoli = [rx, ry, zr];
      anchors.suryaMahal.court = [cx + 16.5, cy, zF];
    }

    // 3. Arcade lanterns and torans on the ground-floor arches (same bay arithmetic as the heritage colonnade).
    const cols = [-14.7, -12.6, -7.8, -5.0, -2.5, 2.5, 5.0, 7.8, 12.6, 14.7];
    for (const bi of [1, 3, 4, 5, 7]) {
      const uA = cols[bi] + 0.36, uB = cols[bi + 1] - 0.36, uM = (uA + uB) / 2;
      const vW = Math.abs(uM) < 5.0 ? -11.7 : -10.35;
      if (bi === 4) for (const du of [-1.05, 0, 1.05]) lantern(sf.pt(du, vW - 0.05, archSoffit(du, uA, uB, 2.2, 3.22) - 0.004), du ? 0.1 : 0.22, du ? 1.15 : 1.6, du ? C.glassAmber : C.glassRuby);
      else lantern(sf.pt(uM, vW - 0.05, 3.073), 0.12, 1.45);
      archToran(sf, uA, uB, vW - 0.365, 2.2, 3.22);
      if (bi === 1 || bi === 7) lantern(sf.pt(uM, 3.05, 3.073), 0.12, 1.45);
    }
    lightDefs.push({ pos: s2t(cx - 13.2, cy, z0 + 2.7), color: 0xffbe68, distance: 18, decay: 1.5, intensity: 0, priority: 0.8 });
    lightBase.push(18);

    // 3b. The Hawa-Jharokha gallery (second floor): a painted coffered ceiling under the dark rosewood slab, which by
    // day drank what little light reached it and read as a black lid. Ivory fields in saffron / teal borders between
    // teak ribs, laid bay by bay between the slab's beams and round the stairwell, plus two soft fills standing in
    // for the daylight the arcades bounce off the sandstone floor (they dim at night, when the brass lamps take over).
    {
      const W_SLAB = 6.62, mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const borders = [mixc(C.ivory, C.saffron, 0.6), mixc(C.ivory, C.teal, 0.55)], gold = mixc(C.marigoldLight, C.ivory, 0.25);
      const down = (bucket, u0, v0, u1, v1, w, col) => {
        const a = sf.pt(u0, v0, w), b = sf.pt(u0, v1, w), c = sf.pt(u1, v1, w), d = sf.pt(u1, v0, w);
        if (faceNormal(a, b, c)[2] > 0) pushQuad(bucket, a, d, c, b, [0, 0, -1], [0, 0], [1, 0], [1, 1], [0, 1], col);
        else pushQuad(bucket, a, b, c, d, [0, 0, -1], [0, 0], [0, 1], [1, 1], [1, 0], col);
      };
      const side = (u0, v0, u1, v1, w0, w1, col) => {
        const a = sf.pt(u0, v0, w0), b = sf.pt(u1, v1, w0), c = sf.pt(u1, v1, w1), d = sf.pt(u0, v0, w1);
        const n = faceNormal(a, b, c);
        pushQuad(B.wood, a, b, c, d, n, [0, 0], [1, 0], [1, 1], [0, 1], col);
        pushQuad(B.wood, b, a, d, c, [-n[0], -n[1], -n[2]], [0, 0], [1, 0], [1, 1], [0, 1], col);
      };
      const RIB = 0.045, RIB_W = W_SLAB - 0.075;
      const coffer = (u0, v0, u1, v1) => {
        const nu = Math.max(1, Math.round((u1 - u0) / 1.5)), nv = Math.max(1, Math.round((v1 - v0) / 1.45));
        const du = (u1 - u0) / nu, dv = (v1 - v0) / nv, inset = Math.min(0.17, du * 0.16, dv * 0.16);
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
          const a = u0 + i * du, b = v0 + j * dv;
          down(B.cloth, a, b, a + du, b + dv, W_SLAB - 0.012, borders[(i + j) & 1]);
          down(B.cloth, a + inset, b + inset, a + du - inset, b + dv - inset, W_SLAB - 0.02, C.ivory);
          if (du > 0.9 && dv > 0.9) down(B.cloth, a + du / 2 - 0.11, b + dv / 2 - 0.11, a + du / 2 + 0.11, b + dv / 2 + 0.11, W_SLAB - 0.026, gold);
        }
        for (let i = 0; i <= nu; i++) {
          const u = u0 + i * du;
          down(B.wood, u - RIB, v0, u + RIB, v1, RIB_W, C.teak);
          side(u - RIB, v0, u - RIB, v1, RIB_W, W_SLAB, C.teak); side(u + RIB, v0, u + RIB, v1, RIB_W, W_SLAB, C.teak);
        }
        for (let j = 0; j <= nv; j++) {
          const v = v0 + j * dv;
          down(B.wood, u0, v - RIB, u1, v + RIB, RIB_W + 0.004, C.teak);
          side(u0, v - RIB, u1, v - RIB, RIB_W + 0.004, W_SLAB, C.teak); side(u0, v + RIB, u1, v + RIB, RIB_W + 0.004, W_SLAB, C.teak);
        }
      };
      coffer(-14.55, -10.12, -7.15, -4.4);
      coffer(-14.55, 0.6, -7.15, 1.12);
      coffer(-7.05, -10.12, -5.6, 1.12);
      coffer(-5.2, -10.12, 5.2, 1.12);
      coffer(5.6, -10.12, 11.0, 1.12);
      coffer(11.4, -10.12, 14.55, 1.12);
      for (const lu of [-1.5, 8.2]) {
        lightDefs.push({ pos: s2t(...sf.pt(lu, -4.5, 3.65 + 0.9)), color: 0xffe6c4, distance: 13, decay: 1.4, intensity: 0, priority: 0.55 });
        lightBase.push(3.2); lightDay[lightDefs.length - 1] = 7.5;
      }
    }

    // 4. Floating diyas on the chevron pool (clear of its four granite lamp plinths).
    const pcx = cx + 16.5, pcy = cy;
    for (let k = 0, n = 0; k < 60 && n < 18; k++) {
      const dx = (rnd() - 0.5) * 13.4, dy = (rnd() - 0.5) * 12.4;
      if (Math.abs(Math.abs(dx) - 4.8) < 1.1 && Math.abs(Math.abs(dy) - 4.4) < 1.1) continue;
      floatingDiya([pcx + dx, pcy + dy, z0 + 0.434], 1);
      n++;
    }
  }

  // ---- meshes -----------------------------------------------------------------------------------------------------
  const geometries = [], materials = [], staticMeshes = [];
  let staticTris = 0;
  const addStatic = (bucket, name, mat, like = null) => {
    if (!bucket.pos.length) return null;
    const geo = buildBucketGeo(bucket);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true;
    matchBatch(mesh, like);
    // the module viewer has no cascaded shadows: its single map would paint alpha-tested sprays with acne
    if (lc?._stub && mat.alphaTest > 0) mesh.receiveShadow = false;
    staticTris += geo.attributes.position.count / 3;
    staticMeshes.push(mesh); group.add(mesh);
    return mesh;
  };
  const own = (m) => { materials.push(m); return m; };
  const plain = (params) => own(new THREE.MeshStandardMaterial({ vertexColors: true, ...params }));
  // Stone: the heritage palaces' own marble / sandstone materials (same maps, rain-wet sheen and winter snow), so the
  // fountains, urns and shamiana columns are one surface with the architecture they stand on and share its draws.
  const heritageMesh = (name) => (lc?.heritage?.group?.children || []).find((o) => o.name === name && o.isMesh && o.material?.isMeshStandardMaterial) || null;
  const stoneLike = (like, tex, ns) => {
    if (like) return like.material;
    const t = tex();
    return plain({ color: '#ffffff', map: t?.map || null, normalMap: t?.normalMap || null, roughnessMap: t?.roughnessMap || null, normalScale: new THREE.Vector2(ns, ns), roughness: t ? 1.0 : 0.62, envMapIntensity: 0.85 });
  };
  const marbleLike = heritageMesh('vlc-heritage-marble'), sandLike = heritageMesh('vlc-heritage-sandstone');
  addStatic(B.stone, 'dream-mahals-stone', stoneLike(marbleLike, getHeritageMarbleTex, 0.22), marbleLike);
  addStatic(B.sand, 'dream-mahals-sandstone', stoneLike(sandLike, getHeritageSandstoneTex, 0.42), sandLike);
  addStatic(B.brass, 'dream-mahals-brass', plain({ roughness: 0.3, metalness: 0.88 }));
  addStatic(B.cloth, 'dream-mahals-cloth', plain({ roughness: 0.9 }));
  addStatic(B.wood, 'dream-mahals-wood', plain({ roughness: 0.5 }));
  // Wind-swayed parts (merged with the city's own wind-swayed foliage; tuning travels per vertex).
  addStatic(B.garland, 'dream-mahals-garlands', own(swayMaterial(lc, shared, 'dream-mahals-garlands', { roughness: 0.9, translucency: 0.22, swayAmp: GARLAND_SWAY, droopWeight: 1 })));
  const spray = sprayMaterial(lc, shared);
  materials.push(...spray.owned);
  addStatic(B.card, 'dream-mahals-sprays', spray.material, spray.like);
  // The shamiana's silk canopy: the engine's wind cloth (billow with the gust fronts, travelling ripples). One draw.
  let silkMesh = null;
  if (B.silk.pos.length) {
    const mat = plain({ roughness: 0.78 });
    mat.name = 'dream-mahals-silk';
    if (shared) patchWindCloth(mat, shared, { amp: 0.05, freq: 4.2, pinMode: 'uvx' });
    silkMesh = addStatic(B.silk, 'dream-mahals-silk', mat);
  }
  for (const m of staticMeshes) geometries.push(m.geometry);

  // Lanterns: ONE instanced draw (brass frame + glass panes; uv.x flags the glass). The instance colour tints only the
  // glass and its glow; the frame keeps its brass. Each instance is a damped pendulum about its hook, driven on the
  // CPU by the engine's own gust field (the same travelling fronts that move the trees), so a string of lanterns
  // answers a gust one after another and rings down afterwards.
  let glassMat = null, glassTris = 0, lanternMesh = null;
  const nL = lanternList.length / 7;
  const pend = { ax: 0, az: 0, vx: 0, vz: 0 }, pendOpt = { windX: 0, windZ: 0, lengthM: 0.3, damping: 0.9, maxAngle: 0.38 };
  const lAx = new Float32Array(nL), lAz = new Float32Array(nL), lVx = new Float32Array(nL), lVz = new Float32Array(nL);
  const lPh = new Float32Array(nL), lLen = new Float32Array(nL), lX = new Float32Array(nL), lZ = new Float32Array(nL), lS = new Float32Array(nL);
  if (nL) {
    const geo = buildBucketGeo(unitLantern());
    glassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.88, emissive: 0xffffff, emissiveIntensity: 0 });
    chainCompile(glassMat, 'dream-mahal-lantern', (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vGlass;')
        .replace('#include <color_vertex>', '#include <color_vertex>\n  vGlass = uv.x;\n  if (uv.x < 0.5) vColor.rgb = color.rgb;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlass;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.28, vGlass);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - vGlass;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb * vGlass;');
    });
    lanternMesh = new THREE.InstancedMesh(geo, glassMat, nL);
    lanternMesh.name = 'dream-mahals-lanterns'; lanternMesh.receiveShadow = true;
    lanternMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < nL; i++) {
      const o = i * 7, sc = lanternList[o + 3];
      lX[i] = lanternList[o]; lZ[i] = -lanternList[o + 1]; lS[i] = sc;
      lLen[i] = LANTERN_ARM * sc * (0.94 + 0.12 * rnd());
      lPh[i] = rnd() * Math.PI * 2;
      m4.makeScale(sc, sc, sc).setPosition(lanternList[o], lanternList[o + 2], -lanternList[o + 1]);
      lanternMesh.setMatrixAt(i, m4);
      lanternMesh.setColorAt(i, col.setRGB(lanternList[o + 4], lanternList[o + 5], lanternList[o + 6]));
    }
    lanternMesh.computeBoundingSphere();
    lanternMesh.boundingSphere.radius += 0.3;
    glassTris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * nL;
    geometries.push(geo); materials.push(glassMat); group.add(lanternMesh);
  }
  // The engine's gust field (lake-city/physics.js sampleWindGust) without its result object: gust strength at a spot.
  const WIND_X = 0.84 / Math.hypot(0.84, 0.54), WIND_Z = 0.54 / Math.hypot(0.84, 0.54);
  const gustAt = (wx, wz, t, strength, rain) => {
    const along = wx * WIND_X + wz * WIND_Z, across = -wx * WIND_Z + wz * WIND_X;
    const front1 = Math.sin(along * 0.048 - t * 0.42 + Math.sin(across * 0.032 + t * 0.14) * 1.45) * 0.5 + 0.5;
    const front2 = Math.sin(along * 0.095 - t * 0.71 - across * 0.041 + 1.9) * 0.5 + 0.5;
    const lull = Math.sin(t * 0.29 + along * 0.015 + Math.cos(across * 0.021) * 1.1) * 0.5 + 0.5;
    const peak = smooth01(0.36, 0.92, (front1 * 0.58 + front2 * 0.42) * (0.48 + 0.62 * lull));
    return Math.min(1.85, (0.14 + clamp01(rain) * 0.34 + Math.pow(peak, 1.75) * 1.15) * strength);
  };
  const stepLanterns = (dt, time, rain) => {
    if (!lanternMesh || !(dt > 0)) return;
    const strength = shared?.uWindStrength?.value ?? 1, a = lanternMesh.instanceMatrix.array;
    const h = Math.min(dt, 0.04);
    for (let i = 0; i < nL; i++) {
      const g = gustAt(lX[i], lZ[i], time, strength, rain), ph = lPh[i];
      // steady push downwind + the eddies off the arches (each lantern its own), both scaled by the gust
      // (the fastest eddy sits near the lantern's own period, so it keeps a small natural swing going between gusts)
      const push = g * 1.5, ed = g * 1.7, own = 4.5 + 0.22 * ph;
      pendOpt.windX = WIND_X * push + Math.sin(time * 1.7 + ph) * ed * 0.6 + Math.sin(time * own + ph * 2.3) * ed * 0.26;
      pendOpt.windZ = WIND_Z * push + Math.sin(time * 1.3 + ph * 1.7) * ed * 0.6 + Math.cos(time * (own - 0.5) + ph * 0.6) * ed * 0.26;
      pendOpt.lengthM = lLen[i];
      pend.ax = lAx[i]; pend.az = lAz[i]; pend.vx = lVx[i]; pend.vz = lVz[i];
      stepPendulum(pend, pendOpt, h);
      lAx[i] = pend.ax; lAz[i] = pend.az; lVx[i] = pend.vx; lVz[i] = pend.vz;
      // instance matrix = T(hook) . Rx(-ax) . Rz(-az) . S
      const ca = Math.cos(pend.ax), sa = -Math.sin(pend.ax), cb = Math.cos(pend.az), sb = -Math.sin(pend.az), sc = lS[i], o = i * 16;
      a[o] = cb * sc; a[o + 1] = ca * sb * sc; a[o + 2] = sa * sb * sc;
      a[o + 4] = -sb * sc; a[o + 5] = ca * cb * sc; a[o + 6] = sa * cb * sc;
      a[o + 8] = 0; a[o + 9] = -sa * sc; a[o + 10] = ca * sc;
    }
    lanternMesh.instanceMatrix.needsUpdate = true;
  };

  // Night layer: flames and floating diyas (one draw, hidden by day).
  const uTime = { value: 0 }, uGlow = { value: 0 };
  let nightMesh = null;
  if (night.pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(night.pos, 3));
    geo.setAttribute('aAnchor', new THREE.Float32BufferAttribute(night.anchor, 4));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(night.col, 4));
    geo.computeBoundingSphere();
    const waves = GERSTNER_WAVES.map((w) => `  hgt += ${(w.amp * 0.5).toFixed(4)} * sin(${w.k.toFixed(4)} * (${w.dx.toFixed(3)} * a.x + ${w.dz.toFixed(3)} * a.z) - ${w.omega.toFixed(3)} * uTime);`).join('\n');
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime, uGlow, uCitySnow: shared?.uCitySnow || { value: 0 } },
      vertexShader: /* glsl */`
attribute vec4 aAnchor;
attribute vec4 aCol;
uniform float uTime;
uniform float uGlow;
uniform float uCitySnow;
varying vec4 vCol;
void main() {
  vec3 a = aAnchor.xyz;
  vec3 off = position - a;
  float ph = fract(sin(dot(a.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
  float fluid = 1.0 - smoothstep(0.45, 0.85, uCitySnow);
  if (aAnchor.w > 0.5) {
    float hgt = sin(uTime * 1.3 + ph) * 0.004;
    if (aAnchor.w > 1.5) {
${waves}
    }
    a.y += hgt * fluid;
    a.x += sin(uTime * 0.21 + ph) * 0.06 * fluid;
    a.z += cos(uTime * 0.17 + ph * 1.3) * 0.06 * fluid;
  }
  if (aCol.a > 0.5) {
    off.xz += off.y * vec2(sin(uTime * 7.0 + ph), cos(uTime * 5.3 + ph * 2.0)) * 0.16;
    off *= mix(0.25, 1.0, uGlow) * (0.93 + 0.07 * sin(uTime * 11.0 + ph * 3.0));
  }
  vCol = aCol;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(a + off, 1.0);
}`,
      fragmentShader: /* glsl */`
uniform float uGlow;
varying vec4 vCol;
void main() {
  vec3 col = vCol.a > 0.5 ? vCol.rgb * 6.0 * uGlow : vCol.rgb * (0.05 + 0.5 * uGlow);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      side: THREE.DoubleSide,
    });
    nightMesh = new THREE.Mesh(geo, mat);
    nightMesh.name = 'dream-mahals-flames'; nightMesh.visible = false;
    geometries.push(geo); materials.push(mat); group.add(nightMesh);
  }

  // Fountain water: one transparent mesh, animated by uTime and the city's wind (the falling streams drift downwind
  // as the heritage palaces' own jets do, further in rain).
  const waterU = {
    uTime, uDayLift: { value: 1 }, uWarmGlow: { value: 0.14 },
    uWindDir: shared?.uWindDir || { value: new THREE.Vector2(0.84, 0.54) },
    uWindStrength: shared?.uWindStrength || { value: 1 },
    uSunDir: shared?.uSunDir || { value: new THREE.Vector3(0.4, 0.6, 0.5).normalize() },
    uSunCol: shared?.uSunCol || { value: new THREE.Color('#fff1d6') },
    uCitySnow: shared?.uCitySnow || { value: 0 },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterU,
    vertexShader: /* glsl */`
attribute vec2 aKP;
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform float uCitySnow;
varying vec2 vUv;
varying vec2 vKP;
void main() {
  vUv = uv; vKP = aKP;
  vec3 p = position;
  if (aKP.x < 0.5) {
    float s = uv.y;
    float fluid = 1.0 - smoothstep(0.45, 0.85, uCitySnow);
    p.x += sin(uTime * 12.0 - s * 15.0 + aKP.y * 40.0) * 0.006 * s * fluid;
    p.z += cos(uTime * 10.0 - s * 13.0 + aKP.y * 31.0) * 0.006 * s * fluid;
    // a falling stream is carried downwind in proportion to the square of its fall, in slow breaths
    vec2 wd = normalize(uWindDir + vec2(1e-4));
    float breath = 0.6 + 0.4 * sin(uTime * 0.7 + position.x * 0.9 + position.z * 0.7);
    p.xz += wd * (0.04 * uWindStrength * breath * s * s * fluid);
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */`
uniform float uTime;
uniform float uDayLift;
uniform float uWarmGlow;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uCitySnow;
varying vec2 vUv;
varying vec2 vKP;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float spd = 1.0 - smoothstep(0.42, 0.86, uCitySnow) * 0.97;
  float t = uTime * spd;
  float alpha;
  float white;
  if (vKP.x < 0.5) {
    float s = vUv.y;
    float across = abs(vUv.x - 0.5) * 2.0;
    float flow = s * (4.0 + 3.0 * s) - t * (4.6 + 2.4 * s) + vKP.y * 17.0;
    float n = n2(vec2(vUv.x * 4.0 + vKP.y * 9.0, flow * 2.4)) * 0.6 + n2(vec2(vUv.x * 9.0, flow * 6.0)) * 0.4;
    float core = 1.0 - smoothstep(0.35, 1.0, across + (n - 0.5) * 0.5 * s);
    alpha = core * mix(0.86, 0.36 + 0.6 * n, smoothstep(0.15, 0.9, s)) * smoothstep(0.0, 0.05, s);
    white = 0.45 + 0.55 * n;
  } else if (vKP.x < 1.5) {
    float r = length(vUv - 0.5) * 2.0;
    float rip = 0.5 + 0.5 * sin(r * 26.0 - t * 3.2 + vKP.y * 6.0);
    float sh = n2(vUv * 14.0 + vec2(t * 0.35, -t * 0.27));
    white = 0.12 + 0.3 * rip * sh + 0.5 * smoothstep(0.86, 1.0, r);
    alpha = 0.5 + 0.2 * rip;
  } else {
    float r = length(vUv - 0.5) * 2.0;
    float ph = fract(t * 0.85 + vKP.y);
    float ring = smoothstep(0.16, 0.0, abs(r - ph * 0.95)) + 0.6 * smoothstep(0.12, 0.0, abs(r - fract(ph + 0.5) * 0.95));
    alpha = ring * (1.0 - ph * 0.7) * 0.6 * (1.0 - smoothstep(0.85, 1.0, r)) + 0.5 * (1.0 - smoothstep(0.0, 0.3, r));
    white = 0.9;
  }
  if (alpha < 0.02) discard;
  vec3 tint = mix(vec3(0.34, 0.60, 0.66), vec3(0.90, 0.95, 0.97), white);
  vec3 dayLit = tint * (0.42 + 0.62 * max(0.12, uSunDir.y + 0.25)) + uSunCol * white * 0.22;
  vec3 nightLit = tint * vec3(0.05, 0.075, 0.11) + vec3(1.15, 0.74, 0.30) * (0.10 + 0.5 * white) * uWarmGlow;
  vec3 col = mix(nightLit, dayLit + vec3(1.15, 0.74, 0.30) * 0.05 * uWarmGlow, uDayLift);
  gl_FragColor = vec4(min(col, vec3(1.2)), clamp(alpha, 0.0, 0.9));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  materials.push(waterMat);
  let waterTris = 0, waterMesh = null;
  if (waterAll.pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(waterAll.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(waterAll.uv, 2));
    geo.setAttribute('aKP', new THREE.Float32BufferAttribute(waterAll.kp, 2));
    geo.computeBoundingSphere();
    waterMesh = new THREE.Mesh(geo, waterMat);
    waterMesh.name = 'dream-mahals-fountain-water'; waterMesh.renderOrder = 3;
    waterTris = waterAll.pos.length / 9;
    geometries.push(geo); group.add(waterMesh);
  }

  let obstacleGeometry = null;
  if (B.obs.pos.length) {
    obstacleGeometry = new THREE.BufferGeometry();
    obstacleGeometry.setAttribute('position', new THREE.Float32BufferAttribute(B.obs.pos, 3));
  }

  // ---- lighting ---------------------------------------------------------------------------------------------------
  const LIFT = { day: 1.0, overcast: 0.88, golden: 0.58, sunset: 0.34, dusk: 0.08, night: 0.03, aurora: 0.05 };
  const LIGHT = { sunset: 0.55, dusk: 0.9, night: 1.0, aurora: 0.95 };
  const DAY_FILL = { day: 1.0, overcast: 0.8, golden: 0.85, sunset: 0.5, dusk: 0.12 };
  let prewarm = false;
  let glow = 0;
  const applyGlow = (g) => {
    glow = g;
    uGlow.value = g;
    if (glassMat) glassMat.emissiveIntensity = 6.8 * g * g;
    if (nightMesh) nightMesh.visible = prewarm || g > 0.015;
  };

  return {
    group,
    obstacleGeometry,
    lightDefs,
    interactables,
    anchors,
    update(dt, time, state) {
      uTime.value = time;
      const g = state?.night ?? 0;
      if (Math.abs(g - glow) > 0.002) applyGlow(g);
      stepLanterns(dt, time, state?.rain ?? 0);
    },
    updateLighting(grade, rain, state) {
      waterU.uDayLift.value = LIFT[grade] ?? 1.0;
      waterU.uWarmGlow.value = state?.dark ? 0.92 : grade === 'sunset' ? 0.7 : grade === 'golden' ? 0.4 : 0.14;
      const k = LIGHT[grade] ?? 0;
      const kd = DAY_FILL[grade] ?? 0;
      for (let i = 0; i < lightDefs.length; i++) lightDefs[i].intensity = lightBase[i] * k + (lightDay[i] || 0) * kd;
    },
    setPrewarmVisible(on) {
      prewarm = Boolean(on);
      if (nightMesh) nightMesh.visible = prewarm || glow > 0.015;
    },
    telemetry() {
      return { ...counts, staticTris, glassTris, nightTris: night.pos.length / 9, waterTris, extraDraws: (glassMat ? 1 : 0) + (nightMesh ? 1 : 0) + (waterMesh ? 1 : 0) + (silkMesh ? 1 : 0), ownMeshes: group.children.length, sharedStone: Boolean(marbleLike), sharedSprays: Boolean(spray.like), lights: lightDefs.length, glow: Number(glow.toFixed(2)), anchors };
    },
    dispose() {
      for (const g of geometries) g.dispose();
      // the static merge may have replaced the static meshes' geometries: dispose what each holds now
      for (const m of staticMeshes) m.geometry?.dispose();
      for (const m of materials) m.dispose();
      obstacleGeometry?.dispose();
      group.clear();
      group.removeFromParent();
      interactables.length = 0;
      lightDefs.length = 0;
    },
  };
}
