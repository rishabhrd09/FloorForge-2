// Dream Lake City — story mode figures: Bal Krishna, Balram, a calf and the makhan pot.
// Each character is ONE welded, vertex-coloured SkinnedMesh sculpted with ./story-sculpt.js in an
// illustrated-storybook manner: child proportions, soft rounded masses, legs and drapery modelled directly in their
// pose (so cloth folds and knees stay clean), arms on ball joints driven by two-bone IK, faces drawn with a few
// calligraphic strokes (serene closed eyes, fine brows, a quiet smile) rather than modelled features.
import * as THREE from 'three';
import { chainCompile } from '../lake-city/pbr.js';
import { mulberry32 } from '../util.js';
import { Sculpt, Rig, rgb, mix3, scale3, sstep, lerp, clamp01 } from './story-sculpt.js';

const GOLD = { base: rgb('#e2b144'), deep: rgb('#b9872b'), light: rgb('#f4d57c') };
const GARLAND = [rgb('#f6f0e2'), rgb('#f09a24'), rgb('#e27a9c'), rgb('#f6efe0'), rgb('#f2cb46'), rgb('#f6f0e2'), rgb('#ef8f1e'), rgb('#6a9a4a')];

/** Shared figure material: vertex colours, per-vertex gold finish, dither fade and a soft painterly rim. */
export function createFigureMaterial() {
  const uniforms = {
    uStoryFade: { value: 1 },
    uStoryRim: { value: new THREE.Vector4(1, 0.86, 0.62, 0.0) },
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.0 });
  mat.name = 'dlc-story-figure';
  chainCompile(mat, 'dlc-story-figure-v1', (shader) => {
    shader.uniforms.uStoryFade = uniforms.uStoryFade;
    shader.uniforms.uStoryRim = uniforms.uStoryRim;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFinish;\nvarying float vStoryFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStoryFinish = aFinish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uStoryFade;\nuniform vec4 uStoryRim;\nvarying float vStoryFinish;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (uStoryFade < 0.995) {
    float storyDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (storyDither > uStoryFade) discard;
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.36, vStoryFinish);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.55, vStoryFinish);')
      .replace('#include <opaque_fragment>', `float storyRim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
  outgoingLight += diffuseColor.rgb * uStoryRim.rgb * (storyRim * uStoryRim.a);
#include <opaque_fragment>`);
  });
  return { material: mat, uniforms };
}

// ---- small helpers ---------------------------------------------------------------------------------------------------
function basisMatrix(origin, forward, upHint) {
  const f = new THREE.Vector3(...forward).normalize();
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3(...upHint), f).normalize();
  const u = new THREE.Vector3().crossVectors(f, side).normalize();
  return new THREE.Matrix4().makeBasis(side, u, f).setPosition(origin[0], origin[1], origin[2]);
}

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const bump = (dx, dy, dz, u, sig) => Math.exp(-(1 - (dx * u[0] + dy * u[1] + dz * u[2])) * 2 / (sig * sig));
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

// Head: a softly modelled child's skull (full cranium, round cheeks, small chin, the hint of a nose).
const HEAD = { a: 0.0785, b: 0.096, c: 0.089 };
const U_CHEEK_L = unit(0.60, -0.40, 0.70), U_CHEEK_R = unit(-0.60, -0.40, 0.70);
const U_CHIN = unit(0, -0.85, 0.52), U_NOSE = unit(0, -0.36, 0.93), U_BRIDGE = unit(0, -0.14, 0.99);
const U_EYE_L = unit(0.37, -0.09, 0.92), U_EYE_R = unit(-0.37, -0.09, 0.92);
const U_BROW = unit(0, 0.42, 0.91), U_MOUTH = unit(0, -0.58, 0.81), U_OCC = unit(0, 0.15, -1);
function headRadius(dx, dy, dz) {
  const jaw = sstep(0.05, 0.95, -dy);
  const ax = HEAD.a * (1 - 0.21 * jaw), cz = HEAD.c * (1 - 0.07 * jaw);
  let r = 1 / Math.sqrt((dx / ax) ** 2 + (dy / HEAD.b) ** 2 + (dz / cz) ** 2);
  r += 0.0062 * (bump(dx, dy, dz, U_CHEEK_L, 0.36) + bump(dx, dy, dz, U_CHEEK_R, 0.36));
  r += 0.0048 * bump(dx, dy, dz, U_CHIN, 0.25);
  r += 0.0060 * bump(dx, dy, dz, U_NOSE, 0.105) + 0.0026 * bump(dx, dy, dz, U_BRIDGE, 0.12);
  r -= 0.0030 * (bump(dx, dy, dz, U_EYE_L, 0.17) + bump(dx, dy, dz, U_EYE_R, 0.17));
  r += 0.0028 * bump(dx, dy, dz, U_BROW, 0.46);
  r += 0.0030 * bump(dx, dy, dz, U_MOUTH, 0.16);
  r += 0.0050 * bump(dx, dy, dz, U_OCC, 0.62);
  return r;
}
/** Point of the face surface in head space for frontal coordinates (x, y), z > 0. */
function facePoint(x, y) {
  let z = 0.08;
  for (let i = 0; i < 8; i++) {
    const l = Math.hypot(x, y, z) || 1;
    const r = headRadius(x / l, y / l, z / l);
    z = Math.sqrt(Math.max(1e-6, r * r - x * x - y * y));
  }
  return [x, y, z];
}
function faceNormal(x, y) {
  const e = 0.002;
  const a = facePoint(x + e, y), b = facePoint(x - e, y), c = facePoint(x, y + e), d = facePoint(x, y - e);
  const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2];
  const vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2];
  return unit(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
}
// Hairline: elevation (dy) of the hair edge by azimuth from the front (0) to the nape (PI).
const HAIRLINE = [[0, 0.60], [0.55, 0.56], [0.95, 0.40], [1.25, 0.16], [1.52, -0.06], [1.9, -0.30], [2.5, -0.46], [Math.PI, -0.52]];
function hairline(az) {
  const a = Math.abs(az);
  for (let i = 0; i < HAIRLINE.length - 1; i++) {
    if (a <= HAIRLINE[i + 1][0]) {
      const t = (a - HAIRLINE[i][0]) / (HAIRLINE[i + 1][0] - HAIRLINE[i][0]);
      return lerp(HAIRLINE[i][1], HAIRLINE[i + 1][1], t * t * (3 - 2 * t));
    }
  }
  return HAIRLINE[HAIRLINE.length - 1][1];
}

export const CHILD_BONES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'uarmL', 'farmL', 'handL', 'finAL', 'finBL',
  'uarmR', 'farmR', 'handR', 'finAR', 'finBR',
  'pleat', 'sashTail', 'uttTail', 'garland', 'garland2', 'feather', 'flute',
  'eyeAL', 'eyeBL', 'eyeAR', 'eyeBR', 'mouth', 'brows',
];

/**
 * Sculpt a child figure. All dimensions are authored for a 1.10 m child and scaled by P.k.
 * P: { k, girth, headScale, skin, dhoti, sash, hair, legs: { L, R }, seated, feather, flute, curly, tilak }
 */
export function buildChild(P, material) {
  const S = new Sculpt();
  const B = Object.fromEntries(CHILD_BONES.map((n, i) => [n, i]));
  const k = P.k || 1;
  const g = P.girth || 1;
  const hs = P.headScale || 1;
  const skin = P.skin, cloth = P.dhoti, sash = P.sash, hair = P.hair;

  // ---- bind joints (character space: +X = the character's left, +Y up, +Z front) -------------------------------------
  const seatDrop = P.seatDrop || 0; // seated figures are authored with the pelvis lowered
  const yb = (y) => y - seatDrop;
  const J = {
    hips: [0, yb(0.585), 0], spine: [0, yb(0.668), 0.002], chest: [0, yb(0.768), -0.004], neck: [0, yb(0.886), -0.008], head: [0, yb(0.928), -0.002],
    uarmL: [0.118 * g, yb(0.862), -0.008], farmL: [0.118 * g, yb(0.682), -0.008], handL: [0.118 * g, yb(0.517), -0.008],
    pleat: [0, yb(0.640), 0.082], sashTail: [0.088, yb(0.640), 0.040], uttTail: [0.082 * g, yb(0.868), -0.040],
    garland: [0, yb(0.800), 0.070], garland2: [0, yb(0.600), 0.096],
  };
  const Hc = [0, yb(1.004), 0.010]; // head centre
  const HP = (x, y, z) => [Hc[0] + x * hs, Hc[1] + y * hs, Hc[2] + z * hs];
  J.feather = HP(0.008, 0.100, 0.060);
  const eyeY = -0.011, eyeX = 0.0318, browY = 0.0165, mouthY = -0.0615, noseY = -0.0385;
  const fpEye = facePoint(eyeX, eyeY), fpMouth = facePoint(0, mouthY), fpBrow = facePoint(0, browY);
  J.eyeL = HP(fpEye[0], fpEye[1], fpEye[2]);
  J.mouth = HP(fpMouth[0], fpMouth[1], fpMouth[2]);
  J.brows = HP(fpBrow[0], fpBrow[1], fpBrow[2]);
  const mx = (p) => [-p[0], p[1], p[2]];
  const WL = J.handL, WR = mx(J.handL);
  const fluteGrip = add3(WR, [0.019, -0.060, 0]);

  // ---- colours ---------------------------------------------------------------------------------------------------------
  const skinCol = (shade = 0, warm = 0) => {
    let c = shade >= 0 ? mix3(skin.base, skin.light, clamp01(shade)) : mix3(skin.base, skin.shade, clamp01(-shade));
    if (warm > 0) c = mix3(c, skin.blush, clamp01(warm));
    return c;
  };
  const clothCol = (c, fold) => (fold >= 0 ? mix3(c.base, c.light, clamp01(fold)) : mix3(c.base, c.shade, clamp01(-fold)));
  const gold = (t = 0) => (t >= 0 ? mix3(GOLD.base, GOLD.light, clamp01(t)) : mix3(GOLD.base, GOLD.deep, clamp01(-t)));
  const goldBand = (a, b) => gold(Math.sin(b) * 0.55 + Math.sin(a * 9) * 0.12);

  // ---- torso -----------------------------------------------------------------------------------------------------------
  const tiltX = P.pelvisShift || 0; // baked hip sway (tribhanga): the pelvis sits off the spine axis
  const torsoPath = [
    [tiltX, yb(0.522), 0], [tiltX * 0.9, yb(0.562), 0.002], [tiltX * 0.7, yb(0.612), 0.005], [tiltX * 0.3, yb(0.668), 0.007],
    [0, yb(0.722), 0.004], [0, yb(0.782), 0.0], [0, yb(0.836), -0.005], [0, yb(0.872), -0.008], [0, yb(0.899), -0.008],
  ];
  const torsoRad = [
    [0.060, 0.050], [0.090, 0.070], [0.093, 0.077], [0.083, 0.075],
    [0.087, 0.072], [0.096, 0.073], [0.104, 0.066], [0.084, 0.052], [0.036, 0.034],
  ].map(([a, b]) => [a * g, b * (0.6 + 0.4 * g)]);
  const torsoCurve = new THREE.CatmullRomCurve3(torsoPath.map((p) => new THREE.Vector3(...p)));
  const torsoRadCurve = new THREE.CatmullRomCurve3(torsoRad.map((r) => new THREE.Vector3(r[0], r[1], 0)));
  const _tp = new THREE.Vector3(), _tr = new THREE.Vector3();
  /** Torso surface point at height y and azimuth phi (0 = +X / left side, PI/2 = front), pushed out by `off`. */
  const torsoSurf = (y, phi, off = 0) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (torsoCurve.getPoint(m, _tp).y < y) lo = m; else hi = m; }
    const t = (lo + hi) / 2;
    torsoCurve.getPoint(t, _tp); torsoRadCurve.getPoint(t, _tr);
    // chest shaping mirrors the tube's shape() below
    return [_tp.x + Math.cos(phi) * (_tr.x + off), _tp.y, _tp.z + Math.sin(phi) * (_tr.y + off)];
  };
  const spineSkin = (y) => {
    const yy = y + seatDrop;
    if (yy < 0.625) return B.hips;
    if (yy < 0.705) { const t = sstep(0.625, 0.705, yy); return [B.hips, 1 - t, B.spine, t]; }
    if (yy < 0.800) { const t = sstep(0.705, 0.800, yy); return [B.spine, 1 - t, B.chest, t]; }
    return B.chest;
  };
  S.tube({
    path: torsoPath, radius: torsoRad, seg: 16, rings: 18, capA: 0.8, capB: 0,
    color: (t, phi, p) => {
      const front = Math.sin(phi);
      const yy = p[1] + seatDrop;
      // soft belly / chest modelling painted in: light on the chest, a touch of warmth at the navel and collar
      const shade = 0.22 * front * sstep(0.66, 0.80, yy) - 0.20 * sstep(0.80, 0.70, yy) * (1 - Math.abs(front)) - 0.12 * (front < 0 ? 1 : 0);
      return skinCol(shade, 0.10 * sstep(0.84, 0.90, yy));
    },
    skin: (t, p) => spineSkin(p[1]),
  });

  // ---- neck ------------------------------------------------------------------------------------------------------------
  S.tube({
    path: [[0, yb(0.872), -0.010], [0, yb(0.905), -0.008], [0, yb(0.945), -0.003]], radius: [0.034, 0.0300, 0.0305], seg: 12, rings: 5, capA: 0, capB: 0,
    color: (t, phi) => skinCol(-0.28 + 0.10 * Math.sin(phi)),
    skin: (t) => (t < 0.45 ? [B.chest, 1 - t / 0.45, B.neck, t / 0.45] : [B.neck, 1 - (t - 0.45) / 0.55, B.head, (t - 0.45) / 0.55]),
  });

  // ---- head ------------------------------------------------------------------------------------------------------------
  {
    const seg = 44, rings = 30;
    const base = S.vcount;
    const put = (dx, dy, dz) => {
      const r = headRadius(dx, dy, dz) * hs;
      // painted modelling: blush on the cheeks, warm nose tip, soft shade under the brow line and chin
      const cheek = bump(dx, dy, dz, unit(0.55, -0.36, 0.76), 0.24) + bump(dx, dy, dz, unit(-0.55, -0.36, 0.76), 0.24);
      const warm = 0.55 * cheek + 0.35 * bump(dx, dy, dz, U_NOSE, 0.10) + 0.25 * bump(dx, dy, dz, U_MOUTH, 0.13) + 0.2 * bump(dx, dy, dz, U_CHIN, 0.2);
      const shade = 0.20 * bump(dx, dy, dz, U_BROW, 0.5) + 0.10 * dz - 0.16 * (bump(dx, dy, dz, U_EYE_L, 0.2) + bump(dx, dy, dz, U_EYE_R, 0.2))
        - 0.30 * sstep(-0.55, -1.0, dy) - 0.10 * sstep(0.2, -0.6, dz);
      return S.vert(Hc[0] + dx * r, Hc[1] + dy * r, Hc[2] + dz * r, skinCol(shade, warm), B.head);
    };
    const top = put(0, 1, 0);
    for (let i = 1; i < rings; i++) {
      const th = (i / rings) * Math.PI;
      for (let j = 0; j < seg; j++) {
        const u = (j / seg) * Math.PI * 2;
        const az = u - 0.38 * Math.sin(u); // denser vertices on the face (az = 0 is the front)
        put(Math.sin(th) * Math.sin(az), Math.cos(th), Math.sin(th) * Math.cos(az));
      }
    }
    const bot = put(0, -1, 0);
    const ring = (i) => base + 1 + (i - 1) * seg;
    for (let j = 0; j < seg; j++) {
      const j1 = (j + 1) % seg;
      S.ix.push(top, ring(1) + j, ring(1) + j1);
      for (let i = 1; i < rings - 1; i++) {
        const a = ring(i) + j, b = ring(i) + j1, c = ring(i + 1) + j, d = ring(i + 1) + j1;
        S.ix.push(a, d, b, a, c, d);
      }
      S.ix.push(bot, ring(rings - 1) + j1, ring(rings - 1) + j);
    }
  }
  // nose tip and ears
  {
    const np = facePoint(0, noseY);
    S.ball({ c: HP(0, np[1] - 0.0005, np[2] - 0.0045), r: [0.0088 * hs, 0.0078 * hs, 0.0086 * hs], seg: 10, rings: 7, color: (dx, dy, dz) => skinCol(0.12 * dy + 0.1 * dz, 0.42), skin: B.head });
    const m = S.mark();
    S.ball({ c: HP(0.0765, -0.014, -0.004), r: [0.0075 * hs, 0.0215 * hs, 0.0135 * hs], rot: [0, -0.35, -0.12], seg: 10, rings: 8, color: (dx) => skinCol(-0.1, 0.35 + 0.2 * dx), skin: B.head });
    // kundala earrings
    S.finish = 1;
    S.torus({ c: HP(0.0805, -0.046, 0.002), axis: [0.25, 0, 1], ref: [0, 1, 0], R: 0.0092 * hs, r: 0.0026 * hs, seg: 12, tube: 5, color: goldBand, skin: B.head });
    S.ball({ c: HP(0.0805, -0.059, 0.002), r: 0.0042 * hs, seg: 7, rings: 5, color: gold(0.3), skin: B.head });
    S.finish = 0;
    S.mirrorFrom(m);
  }

  // ---- face strokes ----------------------------------------------------------------------------------------------------
  const ink = P.ink || rgb('#1d1a2c');
  const stroke = (pts, widths, color, bone, lift = 0.0009, rings = 10) => {
    // pts: [[x, y]] frontal face coordinates; drawn as a thin lens hugging the face surface
    const path = pts.map(([x, y]) => { const q = facePoint(x, y); const n = faceNormal(x, y); return HP(q[0] + n[0] * lift, q[1] + n[1] * lift, q[2] + n[2] * lift); });
    const ups = pts.map(([x, y]) => faceNormal(x, y));
    S.tube({
      path, rings, seg: 6, capA: 0.6, capB: 0.6,
      radius: widths.map((w) => [w * 0.5 * hs, 0.0011 * hs]),
      up: (t) => { const f = t * (ups.length - 1), i = Math.min(ups.length - 2, Math.floor(f)); return lerp3(ups[i], ups[i + 1], f - i); },
      color, skin: bone,
    });
  };
  {
    // left eye (mirrored below). A: serene closed lid (a gentle downward arc); B: smiling eye (upward arc).
    const m = S.mark();
    const w = 0.0152;
    const us = [-1, -0.62, -0.2, 0.25, 0.66, 1];
    stroke(us.map((u) => [eyeX + u * w, eyeY + 0.0012 * u + 0.0012 * Math.max(0, u) ** 2 - 0.0046 * (1 - u * u)]), [0.0012, 0.0026, 0.0034, 0.0034, 0.0026, 0.0010], ink, B.eyeAL, 0.0009, 12);
    stroke(us.map((u) => [eyeX + u * w * 0.94, eyeY - 0.0016 + 0.0050 * (1 - u * u)]), [0.0011, 0.0025, 0.0032, 0.0032, 0.0025, 0.0011], ink, B.eyeBL, 0.0009, 12);
    // brow: one fine tapering arch
    const bs = [0, 0.25, 0.5, 0.75, 1];
    stroke(bs.map((s) => [0.0125 + s * 0.036, browY + 0.0022 + 0.0052 * Math.sin(Math.PI * (0.12 + 0.70 * s)) - 0.0012 * s]), [0.0022, 0.0031, 0.0029, 0.0021, 0.0008], mix3(ink, skin.shade, 0.12), B.brows, 0.0008, 9);
    S.mirrorFrom(m, { [B.eyeAL]: B.eyeAR, [B.eyeBL]: B.eyeBR });
    // mouth: a quiet smile, with the faintest lower-lip tint beneath it
    const ms = [-1, -0.55, 0, 0.55, 1];
    stroke(ms.map((u) => [u * 0.0128, mouthY + 0.0008 - 0.0030 * (1 - u * u)]), [0.0008, 0.0019, 0.0024, 0.0019, 0.0008], P.lip || rgb('#7c3f58'), B.mouth, 0.0008, 10);
    stroke([-1, 0, 1].map((u) => [u * 0.0062, mouthY - 0.0062 + 0.0006 * u * u]), [0.0012, 0.0036, 0.0012], mix3(skin.base, skin.blush, 0.8), B.mouth, 0.0004, 6);
    // tilak
    if (P.tilak) {
      const tc = P.tilak;
      stroke([[-0.0036, browY + 0.0185], [-0.0034, browY + 0.006], [0, browY - 0.0015], [0.0034, browY + 0.006], [0.0036, browY + 0.0185]], [0.0010, 0.0017, 0.0019, 0.0017, 0.0010], tc.main, B.head, 0.0007, 12);
      const q = facePoint(0, browY + 0.0075);
      S.ball({ c: HP(q[0], q[1], q[2] + 0.0002), r: [0.0015 * hs, 0.0026 * hs, 0.0009 * hs], seg: 6, rings: 4, color: tc.dot, skin: B.head });
    }
  }

  // ---- hair ------------------------------------------------------------------------------------------------------------
  const rnd = mulberry32(P.seed || 7);
  const hairCol = (dy, n = 0) => mix3(hair.base, hair.light, clamp01(0.25 + 0.55 * dy + n));
  {
    S.ball({
      c: Hc, r: 1, seg: 36, rings: 24,
      shape: (dx, dy, dz) => {
        const az = Math.atan2(dx, dz);
        const m = sstep(-0.08, 0.06, dy - hairline(az));
        const vol = 0.0085 + 0.004 * Math.max(0, dy) + 0.005 * Math.max(0, -dz) + (hair.volume || 0);
        return (headRadius(dx, dy, dz) + lerp(-0.014, vol, m)) * hs;
      },
      color: (dx, dy, dz) => hairCol(dy, 0.12 * Math.sin(Math.atan2(dx, dz) * 9 + dy * 7)),
      skin: B.head,
    });
    const curl = (dir, out, r, tone = 0) => {
      const R = (headRadius(dir[0], dir[1], dir[2]) + out) * hs;
      S.ball({ c: [Hc[0] + dir[0] * R, Hc[1] + dir[1] * R, Hc[2] + dir[2] * R], r: [r * hs, r * hs * 0.94, r * hs], seg: 7, rings: 5, color: (dx, dy) => hairCol(dir[1] * 0.6 + dy * 0.5, tone), skin: B.head });
    };
    const dirOf = (az, dy) => { const s = Math.sqrt(Math.max(0, 1 - dy * dy)); return [Math.sin(az) * s, dy, Math.cos(az) * s]; };
    if (P.curly) {
      // rows of soft curls: around the face, over the crown, and falling to the nape
      const rows = [[0.035, 30, 0.0150, 0.0065], [0.20, 26, 0.0180, 0.0080], [0.40, 20, 0.0195, 0.0080]];
      for (const [above, n, r, out] of rows) {
        for (let i = 0; i < n; i++) {
          const az = -Math.PI + ((i + (above > 0.1 ? 0.5 : 0) + (rnd() - 0.5) * 0.3) / n) * Math.PI * 2;
          const dy = Math.min(0.93, hairline(az) + above + (rnd() - 0.5) * 0.05);
          curl(dirOf(az, dy), out + rnd() * 0.002, r * (0.86 + rnd() * 0.3), (rnd() - 0.5) * 0.2);
        }
      }
      for (let i = 0; i < 9; i++) { const az = (i / 9) * Math.PI * 2 + rnd(); curl(dirOf(az, 0.72 + rnd() * 0.1), 0.008, 0.021, (rnd() - 0.5) * 0.2); }
      // locks falling behind the ears to the neck
      for (let i = 0; i < 11; i++) {
        const az = lerp(1.45, Math.PI * 2 - 1.45, (i + 0.5) / 11) + (rnd() - 0.5) * 0.1;
        const d0 = dirOf(az, hairline(az) - 0.02);
        const R0 = (headRadius(d0[0], d0[1], d0[2]) + 0.006) * hs;
        let px = Hc[0] + d0[0] * R0, py = Hc[1] + d0[1] * R0, pz = Hc[2] + d0[2] * R0;
        const n = 3 + (i % 2);
        for (let j = 0; j < n; j++) {
          const r = (0.0165 - j * 0.0022) * hs;
          py -= r * 1.25; px += Math.sin(az) * 0.0035 * (j - 0.5) + (rnd() - 0.5) * 0.004; pz += Math.cos(az) * 0.0035 * (j - 0.5) + (rnd() - 0.5) * 0.004;
          S.ball({ c: [px, py, pz], r, seg: 7, rings: 5, color: (dx, dy) => hairCol(-0.2 + dy * 0.5, (rnd() - 0.5) * 0.1), skin: B.head });
        }
      }
    } else {
      // smoother combed hair: a soft roll framing the brow and a few locks at the nape
      for (let i = 0; i < 22; i++) {
        const az = -Math.PI + ((i + 0.5) / 22) * Math.PI * 2;
        curl(dirOf(az, Math.min(0.9, hairline(az) + 0.05)), 0.0045, 0.0165 + rnd() * 0.003, (rnd() - 0.5) * 0.15);
      }
      for (let i = 0; i < 8; i++) {
        const az = lerp(1.7, Math.PI * 2 - 1.7, (i + 0.5) / 8);
        const d0 = dirOf(az, hairline(az) - 0.05);
        const R0 = (headRadius(d0[0], d0[1], d0[2]) + 0.004) * hs;
        S.ball({ c: [Hc[0] + d0[0] * R0, Hc[1] + d0[1] * R0 - 0.012 * hs, Hc[2] + d0[2] * R0], r: [0.017 * hs, 0.024 * hs, 0.016 * hs], seg: 7, rings: 5, color: (dx, dy) => hairCol(-0.2 + dy * 0.4), skin: B.head });
      }
    }
    // top-knot with a gold band
    const kn = HP(0, 0.108, -0.020);
    S.ball({ c: kn, r: [0.035 * hs, 0.031 * hs, 0.035 * hs], seg: 12, rings: 8, shape: (dx, dy, dz) => 1 + 0.05 * Math.sin(Math.atan2(dx, dz) * 6 + dy * 4), color: (dx, dy) => hairCol(0.3 + dy * 0.5), skin: B.head });
    S.ball({ c: HP(0, 0.137, -0.022), r: [0.017 * hs, 0.014 * hs, 0.017 * hs], seg: 8, rings: 6, color: (dx, dy) => hairCol(0.5 + dy * 0.4), skin: B.head });
    S.finish = 1;
    S.torus({ c: HP(0, 0.090, -0.018), axis: [0, 1, -0.1], R: 0.0275 * hs, r: 0.0048 * hs, seg: 16, tube: 6, color: goldBand, skin: B.head });
    S.finish = 0;
  }

  // ---- diadem, crest and peacock feather -----------------------------------------------------------------------------
  if (P.diadem) {
    S.finish = 1;
    S.torus({ c: HP(0, 0.058, -0.002), axis: [0, 1, -0.16], ref: [1, 0, 0], R: [0.0745 * hs, 0.0850 * hs], r: 0.0040 * hs, flat: 1.7, seg: 28, tube: 6, color: goldBand, skin: B.head });
    const m = S.mark();
    S.ball({ c: [0, 0.018, 0], r: [0.0135 * hs, 0.026 * hs, 0.0045 * hs], seg: 10, rings: 8, shape: (dx, dy) => 1 - 0.35 * Math.max(0, dy) ** 2, color: (dx, dy, dz) => gold(0.5 * dy + 0.3 * dz), skin: B.head });
    S.finish = 0;
    S.ball({ c: [0, 0.014, 0.004], r: [0.0048 * hs, 0.0062 * hs, 0.003 * hs], seg: 7, rings: 5, color: P.jewel || rgb('#b3263a'), skin: B.head });
    S.transformFrom(m, new THREE.Matrix4().makeRotationX(-0.30).setPosition(...HP(0, 0.066, 0.079)));
  }
  if (P.feather) {
    const m = S.mark();
    const quill = rgb('#e9dfc4');
    S.tube({ path: [[0, 0, 0], [0.001, 0.05, 0], [0, 0.11, 0]], radius: [0.0024, 0.0019, 0.0012], seg: 5, rings: 5, color: quill, skin: B.feather });
    const eyeC = [rgb('#1b1e6b'), rgb('#1fa79f'), rgb('#c79b3c'), rgb('#3f8a4b'), rgb('#7d9a40'), rgb('#b2a24e')];
    S.ball({
      c: [0, 0.118, 0], r: [0.040, 0.066, 0.0032], seg: 22, rings: 16,
      shape: (dx, dy) => (1 - 0.30 * Math.max(0, -dy) ** 1.5) * (1 + 0.035 * Math.sin(Math.atan2(dy, dx) * 26)),
      color: (dx, dy) => {
        const e = Math.hypot(dx * 1.22, (dy - 0.16) * 0.95);
        const stops = [0.20, 0.36, 0.52, 0.68, 0.86];
        let i = 0;
        while (i < stops.length && e > stops[i]) i++;
        if (i === 0) return eyeC[0];
        if (i >= stops.length) return eyeC[5];
        return mix3(eyeC[i - 1], eyeC[i], sstep(stops[i - 1], stops[i], e) * 0.9 + 0.1);
      },
      skin: B.feather,
    });
    S.transformFrom(m, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.30, 0.25, -0.22)).setPosition(...J.feather));
  }

  // ---- arms (left built, right mirrored) ---------------------------------------------------------------------------------
  {
    const m = S.mark();
    const sh = J.uarmL, el = J.farmL, wr = J.handL;
    S.tube({
      path: [sh, [sh[0] + 0.002, sh[1] - 0.09, sh[2]], el], radius: [0.0350, 0.0305, 0.0270], seg: 12, rings: 7,
      color: (t, phi) => skinCol(0.14 * Math.cos(phi) - 0.10 * t, 0.22 * sstep(0.8, 1, t)), skin: B.uarmL,
    });
    S.tube({
      path: [el, [el[0], el[1] - 0.065, el[2] + 0.003], wr], radius: [0.0272, 0.0280, 0.0205], seg: 12, rings: 7,
      color: (t, phi) => skinCol(0.12 * Math.cos(phi), 0.22 * sstep(0.25, 0, t)), skin: B.farmL,
    });
    // hand: palm, four softly curled fingers, thumb (palm faces the body in the bind pose)
    S.ball({ c: add3(wr, [0, -0.036, 0.002]), r: [0.0118, 0.0325, 0.0245], seg: 10, rings: 8, color: (dx) => skinCol(0.1, dx < 0 ? 0.55 : 0.12), skin: B.handL });
    const fz = [0.0185, 0.0064, -0.0056, -0.0166], fl = [0.041, 0.045, 0.041, 0.033], fr = [0.0068, 0.0070, 0.0066, 0.0058];
    for (let f = 0; f < 4; f++) {
      const kn = add3(wr, [-0.002, -0.064, fz[f]]);
      S.tube({
        path: [kn, add3(kn, [-0.007, -fl[f] * 0.52, 0]), add3(kn, [-0.021, -fl[f] * 0.90, 0])], radius: [fr[f], fr[f] * 0.94, fr[f] * 0.78], seg: 6, rings: 4, up: [1, 0, 0],
        color: (t) => skinCol(0.05, 0.25 + 0.3 * t), skin: f < 2 ? B.finAL : B.finBL,
      });
    }
    S.tube({
      path: [add3(wr, [-0.004, -0.024, 0.021]), add3(wr, [-0.011, -0.044, 0.034]), add3(wr, [-0.020, -0.060, 0.036])], radius: [0.0082, 0.0074, 0.0058], seg: 6, rings: 4, up: [1, 0, 0],
      color: (t) => skinCol(0.05, 0.25 + 0.3 * t), skin: B.handL,
    });
    // bangle and armlet
    S.finish = 1;
    S.torus({ c: add3(wr, [0, 0.008, 0]), axis: [0, 1, 0], R: 0.0240, r: 0.0046, seg: 14, tube: 6, color: goldBand, skin: B.farmL });
    S.torus({ c: add3(sh, [0.001, -0.082, 0]), axis: [0, 1, 0], R: 0.0335, r: 0.0050, flat: 1.5, seg: 16, tube: 6, color: goldBand, skin: B.uarmL });
    S.ball({ c: add3(sh, [0.036, -0.072, 0]), r: [0.0045, 0.017, 0.012], seg: 8, rings: 6, shape: (dx, dy) => 1 - 0.3 * Math.max(0, dy) ** 2, color: (dx, dy) => gold(dy * 0.5), skin: B.uarmL });
    S.finish = 0;
    S.mirrorFrom(m, { [B.uarmL]: B.uarmR, [B.farmL]: B.farmR, [B.handL]: B.handR, [B.finAL]: B.finAR, [B.finBL]: B.finBR });
  }

  // ---- necklace ---------------------------------------------------------------------------------------------------------
  S.finish = 1;
  S.torus({ c: [0, yb(0.892), 0.002], axis: [0, 1, 0.42], ref: [1, 0, 0], R: [0.043, 0.047], r: 0.0042, seg: 22, tube: 6, color: goldBand, skin: B.chest });
  S.finish = 0;
  S.ball({ c: [0, yb(0.866), 0.0635], r: [0.0085, 0.0105, 0.0045], seg: 8, rings: 6, color: P.jewel || rgb('#b3263a'), skin: B.chest });

  // ---- lower body: dhoti modelled in its pose --------------------------------------------------------------------------
  const border = cloth.border, zari = gold(0.1);
  const hemCol = (t, base) => (t > 0.965 ? zari : t > 0.90 ? border : t > 0.885 ? zari : base);
  {
    // pelvis wrap
    S.tube({
      path: [[tiltX, yb(0.512), 0], [tiltX, yb(0.556), 0.002], [tiltX * 0.8, yb(0.606), 0.006], [tiltX * 0.4, yb(0.652), 0.008], [tiltX * 0.2, yb(0.676), 0.007]],
      radius: [[0.068, 0.060], [0.100, 0.081], [0.1025, 0.087], [0.094, 0.0845], [0.0875, 0.0800]].map(([a, b]) => [a * g, b * (0.6 + 0.4 * g)]),
      seg: 20, rings: 9, capA: 0.9, capB: 0.25,
      shape: (t, phi) => 1 + 0.010 * Math.sin(phi * 9 + 1.0) * (1 - t),
      color: (t, phi) => clothCol(cloth, 0.30 * Math.sin(phi * 9 + 1.0) * (1 - t) + 0.15 * Math.sin(phi) - 0.25 * sstep(0.35, 0, t)),
      skin: B.hips,
    });
    for (const side of ['L', 'R']) {
      const leg = P.legs[side];
      const sx = side === 'L' ? 1 : -1;
      const hip = leg.hip, knee = leg.knee, ank = leg.ankle;
      const hemT = leg.hem ?? 0.80; // where along the shin the cloth ends
      const hem = lerp3(knee, ank, hemT);
      const up0 = add3(hip, [-sx * 0.006, 0.030, 0]);
      const kneeOut = leg.kneeBulge || [0, 0, 0.004];
      const ph = side === 'L' ? 0.6 : 2.1;
      S.tube({
        path: [up0, lerp3(hip, knee, 0.45), add3(knee, kneeOut), lerp3(knee, hem, 0.55), hem],
        radius: [0.066, 0.060, 0.0525, 0.0475, 0.0485].map((r) => r * (0.5 + 0.5 * g)), seg: 16, rings: 16, capA: 0.9, capB: 0.12,
        shape: (t, phi) => 1 + 0.040 * Math.sin(phi * 5 + ph + t * 5.0) * (0.35 + 0.65 * t) + 0.02 * Math.sin(phi * 11 + t * 9),
        color: (t, phi) => hemCol(t, clothCol(cloth, 0.38 * Math.sin(phi * 5 + ph + t * 5.0) * (0.4 + 0.6 * t) + 0.12 * Math.sin(phi - 0.4) - 0.12)),
        skin: B.hips, up: leg.up || [0, 0, 1],
      });
      // shin, ankle and foot (skin)
      S.tube({
        path: [lerp3(knee, ank, 0.45), lerp3(knee, ank, 0.75), ank], radius: [0.036, 0.0300, 0.0238], seg: 10, rings: 5, capB: 0.9,
        color: (t, phi) => skinCol(0.10 * Math.sin(phi) - 0.1, 0.15 * t), skin: B.hips, up: leg.up || [0, 0, 1],
      });
      const m = S.mark();
      const sole = skinCol(0.1, 0.6);
      S.tube({
        path: [[0, -0.034, -0.046], [0, -0.030, -0.012], [0, -0.033, 0.040], [0, -0.041, 0.086], [0, -0.0455, 0.112]],
        radius: [[0.0235, 0.0240], [0.0270, 0.0300], [0.0300, 0.0250], [0.0345, 0.0168], [0.0300, 0.0120]], seg: 12, rings: 10, capA: 0.9, capB: 0.7, up: [0, 1, 0],
        color: (t, phi, p) => (Math.sin(phi) < -0.55 ? sole : skinCol(0.12 * Math.sin(phi), 0.15 + 0.25 * t)), skin: B.hips,
      });
      // toes: a soft row, big toe on the inner side
      const tx = [0.021, 0.0075, -0.004, -0.0145, -0.0235], tr = [0.0105, 0.0082, 0.0078, 0.0072, 0.0064], tz = [0.124, 0.127, 0.123, 0.116, 0.107];
      for (let i = 0; i < 5; i++) S.ball({ c: [-sx * tx[i], -0.0475 + tr[i] * 0.25, tz[i]], r: [tr[i], tr[i] * 0.86, tr[i] * 1.25], seg: 7, rings: 5, color: (dx, dy) => skinCol(0.1, 0.35 + 0.2 * dy), skin: B.hips });
      S.transformFrom(m, basisMatrix(ank, leg.footDir || [0, 0, 1], leg.footUp || [0, 1, 0]));
      // anklet
      const shinDir = unit(...sub3(knee, ank));
      S.finish = 1;
      S.torus({ c: add3(ank, scale3(shinDir, 0.024)), axis: shinDir, ref: [1, 0, 0], R: 0.0290, r: 0.0046, seg: 14, tube: 6, color: goldBand, skin: B.hips });
      S.finish = 0;
    }
  }

  // ---- waist sash (kamarbandh) with a knot and two tails --------------------------------------------------------------
  {
    const n = 20, pts = [];
    const wy = yb(0.650);
    for (let i = 0; i < n; i++) { const phi = (i / n) * Math.PI * 2; const q = torsoSurf(wy, phi, 0.0155 + 0.004 * Math.max(0, Math.sin(phi))); pts.push([q[0] + tiltX * 0.25, wy + 0.004 * Math.cos(phi), q[2] + 0.002]); }
    S.tube({
      path: pts, closed: true, rings: 40, seg: 8, radius: pts.map(() => [0.0085, 0.0215]), up: [0, 1, 0],
      color: (t, phi) => (Math.abs(Math.sin(phi)) > 0.80 ? zari : clothCol(sash, 0.3 * Math.cos(phi) + 0.2 * Math.sin(t * 60))),
      skin: B.hips,
    });
    const kc = [tiltX * 0.25 + 0.082 * g, wy - 0.002, 0.046];
    S.ball({ c: kc, r: [0.019, 0.017, 0.016], seg: 9, rings: 6, color: (dx, dy) => clothCol(sash, 0.4 * dy), skin: B.hips });
    const tails = P.seated ? [[0.030, -0.085, 0.052, 0.10], [0.058, -0.070, 0.020, 0.085]] : [[0.016, -0.19, 0.028, 0.20], [0.040, -0.165, 0.004, 0.17]];
    for (const [dx, dy, dz, L] of tails) {
      S.tube({
        path: [kc, add3(kc, [dx * 0.4, -L * 0.35, dz * 0.5 + 0.008]), add3(kc, [dx * 0.8, -L * 0.7, dz * 0.9]), add3(kc, [dx, dy, dz])],
        radius: [[0.012, 0.006], [0.017, 0.004], [0.021, 0.0035], [0.024, 0.003]], seg: 8, rings: 8, up: [0.35, 0, 1], capA: 0, capB: 0.3,
        color: (t, phi) => (t > 0.93 ? zari : t > 0.84 ? border : clothCol(sash, 0.35 * Math.sin(phi * 2 + t * 4))),
        skin: (t) => [B.hips, 1 - sstep(0.05, 0.5, t), B.sashTail, sstep(0.05, 0.5, t)],
      });
    }
  }

  // ---- front pleats (the fan of the dhoti) --------------------------------------------------------------------------------
  if (!P.seated) {
    const top = [tiltX * 0.5, yb(0.640), 0.0855 * (0.6 + 0.4 * g)];
    const folds = 5;
    for (let f = 0; f < folds; f++) {
      const u = (f - (folds - 1) / 2) / ((folds - 1) / 2); // -1..1
      const bot = [top[0] + u * 0.060 + (P.pleatLean || 0), 0.150 + 0.012 * u * u, top[2] + 0.030 - 0.010 * Math.abs(u) + (f % 2) * 0.007];
      const mid = [lerp(top[0] + u * 0.014, bot[0], 0.5), lerp(top[1], bot[1], 0.5), top[2] + 0.024 + (f % 2) * 0.004];
      S.tube({
        path: [add3(top, [u * 0.014, 0.012, -0.010]), add3(top, [u * 0.018, -0.03, 0.004]), mid, bot],
        radius: [[0.010, 0.006], [0.0125, 0.0075], [0.0165, 0.0085], [0.0205, 0.0085]], seg: 8, rings: 10, capA: 0.5, capB: 0.25, up: [u * 0.5, 0, 1],
        color: (t, phi) => hemCol(t * 0.985, clothCol(cloth, 0.42 * Math.sin(phi) + (f % 2 ? -0.18 : 0.10))),
        skin: (t) => [B.hips, 1 - sstep(0.08, 0.6, t), B.pleat, sstep(0.08, 0.6, t)],
      });
    }
  }

  // ---- uttariya: a short sash worn across the chest, its end falling behind the shoulder ----------------------------------
  if (P.uttariya) {
    const n = 22, pts = [];
    const dir = P.uttariya === 'R' ? -1 : 1; // shoulder it rests on
    for (let i = 0; i < n; i++) {
      const phi = (i / n) * Math.PI * 2;
      const y = yb(0.775) + 0.103 * Math.cos(phi) * dir;
      const q = torsoSurf(y, phi, 0.0075);
      pts.push(q);
    }
    S.tube({
      path: pts, closed: true, rings: 44, seg: 8, radius: pts.map(() => [0.0050, 0.0260]),
      up: (t) => { const phi = t * Math.PI * 2; return [0.25 * dir * Math.sin(phi) * 0, 1, 0]; },
      color: (t, phi) => (Math.abs(Math.sin(phi)) > 0.86 ? zari : clothCol(sash, 0.28 * Math.cos(phi) + 0.16 * Math.sin(t * 50))),
      skin: (t, p) => spineSkin(p[1]),
    });
    const s0 = [0.080 * g * dir, yb(0.878), -0.026];
    S.tube({
      path: [s0, add3(s0, [0.010 * dir, -0.04, -0.045]), add3(s0, [0.016 * dir, -0.14, -0.062]), add3(s0, [0.022 * dir, -0.25, -0.058]), add3(s0, [0.026 * dir, -0.34, -0.050])],
      radius: [[0.024, 0.0045], [0.028, 0.004], [0.032, 0.0035], [0.036, 0.003], [0.039, 0.003]], seg: 8, rings: 12, up: [0, 0.2, -1], capA: 0, capB: 0.3,
      shape: (t, phi) => 1 + 0.10 * Math.sin(phi * 2 + t * 5),
      color: (t, phi) => (t > 0.955 ? zari : t > 0.89 ? border : clothCol(sash, 0.32 * Math.sin(phi * 2 + t * 5) - 0.1)),
      skin: (t) => [B.chest, 1 - sstep(0.05, 0.45, t), B.uttTail, sstep(0.05, 0.45, t)],
    });
  }

  // ---- vaijayanti garland ------------------------------------------------------------------------------------------------
  if (P.garland) {
    const gz = (0.6 + 0.4 * g);
    const half = [
      [0, yb(0.906), -0.041], [0.046 * g, yb(0.909), -0.022], [0.073 * g, yb(0.893), 0.014], [0.079 * g, yb(0.842), 0.062 * gz], [0.075 * g, yb(0.762), 0.083 * gz],
      [0.069 * g, yb(0.672), 0.096 * gz], [0.057, yb(0.572), 0.108], [0.038, yb(P.garlandLow ? P.garlandLow + 0.045 : 0.470), 0.112], [0, yb(P.garlandLow || 0.425), 0.113],
    ];
    const curve = new THREE.CatmullRomCurve3(half.map((p) => new THREE.Vector3(...p)));
    const total = curve.getLength();
    const step = 0.0235;
    const count = Math.floor(total / step);
    const q = new THREE.Vector3();
    const place = (sgn, i) => {
      const u = (i + (sgn < 0 ? 0.5 : 0)) / count;
      curve.getPointAt(Math.min(1, u), q);
      const y = q.y + seatDrop;
      const w2 = sstep(0.66, 0.50, y), w1 = sstep(0.865, 0.74, y);
      const skinW = w2 > 0 ? [B.garland, 1 - w2, B.garland2, w2] : [B.chest, 1 - w1, B.garland, w1];
      const kind = (i * 3 + (sgn < 0 ? 4 : 0)) % GARLAND.length;
      const col = GARLAND[kind];
      const r = (kind === 7 ? 0.0105 : 0.0128 + (i % 3) * 0.0012);
      S.ball({
        c: [q.x * sgn + (rnd() - 0.5) * 0.004, q.y + (rnd() - 0.5) * 0.003, q.z + (rnd() - 0.5) * 0.004], r: [r, r * 0.86, r], seg: 6, rings: 4, rot: [rnd() * 3, rnd() * 3, 0],
        color: (dx, dy, dz) => scale3(col, 0.80 + 0.20 * dy + 0.10 * dz), skin: skinW,
      });
    };
    for (let i = 1; i <= count; i++) place(1, i);
    for (let i = 1; i < count; i++) place(-1, i);
  }

  // ---- bansuri ------------------------------------------------------------------------------------------------------------
  if (P.flute) {
    const G = fluteGrip;
    const bamboo = rgb('#d2ab66'), node = rgb('#a67c3e'), thread = rgb('#b63a34');
    S.tube({
      path: [add3(G, [0, 0, -0.095]), add3(G, [0, 0, 0.08]), add3(G, [0, 0, 0.250])], radius: 0.0086, seg: 10, rings: 22, straight: true, capA: 0.35, capB: 0.35,
      color: (t, phi) => {
        if (t < 0.045 || t > 0.955) return zari;
        if ((t > 0.07 && t < 0.10) || (t > 0.80 && t < 0.83)) return thread;
        const nd = Math.abs(((t * 4.2) % 1) - 0.5) < 0.035 ? 0.5 : 0;
        return mix3(mix3(bamboo, node, nd), rgb('#f0d49a'), 0.25 * Math.max(0, Math.cos(phi + 2.4)));
      },
      skin: B.flute,
    });
    for (let i = 0; i < 6; i++) S.ball({ c: add3(G, [-0.0078, 0, -0.060 + i * 0.030 + (i > 2 ? 0.012 : 0)]), r: [0.0022, 0.0034, 0.0034], seg: 6, rings: 4, color: rgb('#3a2a18'), skin: B.flute });
    S.ball({ c: add3(G, [-0.0078, 0, 0.212]), r: [0.0022, 0.0040, 0.0044], seg: 6, rings: 4, color: rgb('#3a2a18'), skin: B.flute });
    // small silk tassel at the far end
    S.tube({ path: [add3(G, [0, -0.006, -0.088]), add3(G, [0.002, -0.030, -0.094]), add3(G, [0.001, -0.058, -0.092])], radius: [0.0028, 0.0052, 0.0072], seg: 6, rings: 5, color: (t) => mix3(thread, zari, sstep(0.0, 0.25, 0.25 - t) * 0.8), skin: B.flute });
  }

  // ---- scale to the character's height, build the rig -----------------------------------------------------------------
  S.transformFrom([0, 0], new THREE.Matrix4().makeScale(k, k, k));
  const sc = (p) => [p[0] * k, p[1] * k, p[2] * k];
  const finA = add3(WL, [-0.002, -0.064, 0.0125]), finB = add3(WL, [-0.002, -0.064, -0.0110]);
  const defs = [
    { name: 'hips', parent: null, pos: J.hips }, { name: 'spine', parent: 'hips', pos: J.spine }, { name: 'chest', parent: 'spine', pos: J.chest },
    { name: 'neck', parent: 'chest', pos: J.neck }, { name: 'head', parent: 'neck', pos: J.head },
    { name: 'uarmL', parent: 'chest', pos: J.uarmL }, { name: 'farmL', parent: 'uarmL', pos: J.farmL }, { name: 'handL', parent: 'farmL', pos: J.handL },
    { name: 'finAL', parent: 'handL', pos: finA }, { name: 'finBL', parent: 'handL', pos: finB },
    { name: 'uarmR', parent: 'chest', pos: mx(J.uarmL) }, { name: 'farmR', parent: 'uarmR', pos: mx(J.farmL) }, { name: 'handR', parent: 'farmR', pos: mx(J.handL) },
    { name: 'finAR', parent: 'handR', pos: mx(finA) }, { name: 'finBR', parent: 'handR', pos: mx(finB) },
    { name: 'pleat', parent: 'hips', pos: J.pleat }, { name: 'sashTail', parent: 'hips', pos: J.sashTail }, { name: 'uttTail', parent: 'chest', pos: P.uttariya === 'R' ? mx(J.uttTail) : J.uttTail },
    { name: 'garland', parent: 'chest', pos: J.garland }, { name: 'garland2', parent: 'garland', pos: J.garland2 },
    { name: 'feather', parent: 'head', pos: J.feather }, { name: 'flute', parent: 'handR', pos: fluteGrip },
    { name: 'eyeAL', parent: 'head', pos: J.eyeL }, { name: 'eyeBL', parent: 'head', pos: J.eyeL }, { name: 'eyeAR', parent: 'head', pos: mx(J.eyeL) }, { name: 'eyeBR', parent: 'head', pos: mx(J.eyeL) },
    { name: 'mouth', parent: 'head', pos: J.mouth }, { name: 'brows', parent: 'head', pos: J.brows },
  ].map((d) => ({ ...d, pos: sc(d.pos) }));
  const rig = new Rig(defs);
  const geometry = S.toGeometry();
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.add(rig.root.bone);
  rig.root.bone.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(rig.bones));
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.skipDielectricSanitize = true;
  return {
    mesh, rig, geometry, tris: S.tris, k,
    // authoring landmarks (scaled, character space) used by the animation
    lm: { headCentre: sc(Hc), lips: sc(HP(fpMouth[0], fpMouth[1], fpMouth[2])), fluteGrip: sc(fluteGrip), wristL: sc(WL), wristR: sc(WR) },
  };
}

// ---- calf --------------------------------------------------------------------------------------------------------------
export const CALF_BONES = ['body', 'neck', 'head', 'earL', 'earR', 'tail1', 'tail2'];
/** A standing calf (faces +Z, withers about 0.72 m): white with soft fawn patches, bell collar, marigold garland. */
export function buildCalf(material) {
  const S = new Sculpt();
  const B = Object.fromEntries(CALF_BONES.map((n, i) => [n, i]));
  const white = rgb('#f3ece0'), cream = rgb('#e2d5c0'), fawn = rgb('#c99f72'), pink = rgb('#e0a79c'), hoof = rgb('#4a3a30'), dark = rgb('#1f1a1c');
  const coat = (p, shade = 0) => {
    const n = Math.sin(p[0] * 9 + 1.2) * Math.sin(p[1] * 7 + p[2] * 5.2) + 0.7 * Math.sin(p[2] * 6.3 + 2 + p[0] * 3);
    const c = mix3(white, fawn, sstep(0.55, 0.95, n) * 0.85);
    return mix3(c, cream, clamp01(-shade));
  };
  S.tube({
    path: [[0, 0.585, -0.37], [0, 0.615, -0.22], [0, 0.605, 0.0], [0, 0.625, 0.19], [0, 0.66, 0.30]],
    radius: [[0.085, 0.10], [0.130, 0.150], [0.138, 0.158], [0.128, 0.150], [0.095, 0.115]], seg: 16, rings: 14, up: [0, 1, 0], capA: 0.9, capB: 0.5,
    color: (t, phi, p) => coat(p, -Math.sin(phi) * 0.9 - 0.2), skin: B.body,
  });
  S.tube({
    path: [[0, 0.655, 0.26], [0, 0.765, 0.385], [0, 0.865, 0.455]], radius: [[0.090, 0.110], [0.068, 0.082], [0.060, 0.066]], seg: 12, rings: 8, up: [0, 0.6, -0.8], capA: 0, capB: 0,
    color: (t, phi, p) => coat(p, 0.2), skin: (t) => (t < 0.5 ? [B.body, 1 - t * 2, B.neck, t * 2] : [B.neck, 2 - t * 2, B.head, t * 2 - 1]),
  });
  S.ball({ c: [0, 0.895, 0.515], r: [0.074, 0.078, 0.092], seg: 14, rings: 10, color: (dx, dy, dz, p) => coat(p, dy * 0.3), skin: B.head });
  S.tube({
    path: [[0, 0.885, 0.555], [0, 0.855, 0.635], [0, 0.832, 0.700]], radius: [[0.064, 0.062], [0.052, 0.048], [0.045, 0.040]], seg: 12, rings: 6, up: [0, 1, 0.3], capA: 0, capB: 0.8,
    color: (t, phi, p) => mix3(coat(p), pink, sstep(0.55, 0.95, t)), skin: B.head,
  });
  {
    const m = S.mark();
    S.ball({ c: [0.0615, 0.915, 0.572], r: [0.007, 0.0150, 0.0165], rot: [0, 0.45, 0], seg: 8, rings: 6, color: dark, skin: B.head });
    S.tube({ path: [[0.058, 0.929, 0.592], [0.066, 0.934, 0.572], [0.068, 0.927, 0.552]], radius: [[0.002, 0.0012], [0.0036, 0.0014], [0.002, 0.0012]], seg: 5, rings: 5, up: [1, 0.3, 0], color: dark, skin: B.head });
    S.ball({ c: [0.040, 0.972, 0.490], r: [0.013, 0.017, 0.013], seg: 7, rings: 5, color: rgb('#d8c9ae'), skin: B.head });
    S.ball({ c: [0.022, 0.838, 0.722], r: [0.0055, 0.004, 0.004], seg: 6, rings: 4, color: rgb('#8a5a58'), skin: B.head });
    S.mirrorFrom(m);
    // ears: big, soft, leaf-shaped
    const e = S.mark();
    S.ball({ c: [0.150, 0.925, 0.492], r: [0.078, 0.034, 0.011], rot: [0.5, 0.25, -0.18], seg: 12, rings: 8, shape: (dx) => 1 - 0.35 * Math.max(0, dx) ** 2, color: (dx, dy, dz) => mix3(dz > 0.1 ? pink : fawn, white, 0.35 + 0.2 * dy), skin: B.earL });
    S.mirrorFrom(e, { [B.earL]: B.earR });
  }
  // legs (modelled standing; a slight hock bend behind)
  const leg = (x, z, hind) => {
    S.tube({
      path: hind ? [[x, 0.56, z], [x * 1.05, 0.36, z - 0.035], [x * 1.05, 0.20, z + 0.01], [x * 1.05, 0.045, z]] : [[x, 0.56, z], [x * 1.04, 0.33, z + 0.012], [x * 1.04, 0.18, z], [x * 1.04, 0.045, z + 0.004]],
      radius: [0.062, 0.036, 0.027, 0.031], seg: 10, rings: 10, capA: 0.5, capB: 0.3,
      color: (t, phi, p) => (t > 0.86 ? hoof : mix3(coat(p, 0.2), cream, 0.3 * t)), skin: B.body,
    });
  };
  leg(0.078, 0.20, 0); leg(-0.078, 0.20, 0); leg(0.082, -0.27, 1); leg(-0.082, -0.27, 1);
  S.tube({
    path: [[0, 0.675, -0.385], [0, 0.56, -0.44], [0, 0.40, -0.45], [0, 0.30, -0.44]], radius: [0.020, 0.013, 0.010, 0.009], seg: 7, rings: 10, capB: 0.5,
    color: (t, phi, p) => coat(p, 0.3), skin: (t) => (t < 0.35 ? [B.body, 1 - t / 0.35, B.tail1, t / 0.35] : [B.tail1, 1 - sstep(0.35, 0.8, t), B.tail2, sstep(0.35, 0.8, t)]),
  });
  S.ball({ c: [0, 0.265, -0.44], r: [0.022, 0.050, 0.022], seg: 8, rings: 6, color: (dx, dy) => mix3(fawn, cream, 0.4 + 0.4 * dy), skin: B.tail2 });
  // bell collar and marigold garland
  S.torus({ c: [0, 0.80, 0.405], axis: [0, 0.62, 0.78], ref: [1, 0, 0], R: [0.070, 0.082], r: 0.010, flat: 1.6, seg: 18, tube: 6, color: rgb('#b8403a'), skin: B.neck });
  S.finish = 1;
  S.ball({ c: [0, 0.715, 0.470], r: [0.020, 0.024, 0.020], seg: 9, rings: 7, color: (dx, dy) => mix3(GOLD.base, GOLD.light, 0.4 + 0.4 * dy), skin: B.neck });
  S.finish = 0;
  const mar = [rgb('#f09a24'), rgb('#f2c23c'), rgb('#ea7f1c')];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const c = [Math.cos(a) * 0.098, 0.715 + Math.sin(a) * 0.075 * 0.62 - 0.02, 0.325 + Math.sin(a) * 0.075 * 0.78 * -1 + 0.02];
    S.ball({ c, r: 0.019, seg: 6, rings: 4, color: (dx, dy) => scale3(mar[i % 3], 0.8 + 0.2 * dy), skin: [B.body, 0.5, B.neck, 0.5] });
  }
  const rig = new Rig([
    { name: 'body', parent: null, pos: [0, 0.62, 0] }, { name: 'neck', parent: 'body', pos: [0, 0.68, 0.28] }, { name: 'head', parent: 'neck', pos: [0, 0.86, 0.45] },
    { name: 'earL', parent: 'head', pos: [0.075, 0.925, 0.495] }, { name: 'earR', parent: 'head', pos: [-0.075, 0.925, 0.495] },
    { name: 'tail1', parent: 'body', pos: [0, 0.675, -0.385] }, { name: 'tail2', parent: 'tail1', pos: [0, 0.48, -0.445] },
  ]);
  const geometry = S.toGeometry();
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.add(rig.root.bone);
  rig.root.bone.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(rig.bones));
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.userData.skipDielectricSanitize = true;
  return { mesh, rig, geometry, tris: S.tris };
}

/** Makhan pot on a low stand with a small flower ring (static; plan-local, origin on the ground). */
export function buildProps(material) {
  const S = new Sculpt();
  const clay = rgb('#b8683c'), clayD = rgb('#8c4a2a'), wood = rgb('#7a5636'), butter = rgb('#f7efd6'), white = rgb('#f4eee0');
  S.tube({ path: [[0, 0.0, 0], [0, 0.05, 0], [0, 0.10, 0]], radius: [0.13, 0.115, 0.125], seg: 14, rings: 4, straight: true, capA: 0.1, capB: 0.1, color: (t, phi) => mix3(wood, clayD, 0.3 * Math.sin(phi * 7)), skin: 0 });
  S.tube({
    path: [[0, 0.10, 0], [0, 0.17, 0], [0, 0.26, 0], [0, 0.31, 0], [0, 0.335, 0]], radius: [0.07, 0.135, 0.12, 0.075, 0.092], seg: 18, rings: 14, capA: 0.2, capB: 0.15,
    color: (t, phi) => (t > 0.55 && t < 0.62 ? white : mix3(clay, clayD, 0.35 * Math.cos(phi + 1) + 0.2 * (1 - t))), skin: 0,
  });
  S.ball({ c: [0, 0.335, 0], r: [0.078, 0.040, 0.078], seg: 12, rings: 7, shape: (dx, dy, dz) => 1 + 0.06 * Math.sin(dx * 9) * Math.cos(dz * 8), color: (dx, dy) => scale3(butter, 0.86 + 0.14 * dy), skin: 0 });
  const fl = [rgb('#f09a24'), rgb('#f6f0e2'), rgb('#e27a9c'), rgb('#f2cb46')];
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2, r = 0.30 + 0.02 * Math.sin(i * 2.4);
    S.ball({ c: [Math.cos(a) * r, 0.018, Math.sin(a) * r], r: [0.026, 0.014, 0.026], seg: 6, rings: 4, color: (dx, dy) => scale3(fl[i % 4], 0.8 + 0.2 * dy), skin: 0 });
  }
  const geometry = S.toGeometry({ skinned: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.userData.skipDielectricSanitize = true;
  return { mesh, geometry, tris: S.tris };
}
