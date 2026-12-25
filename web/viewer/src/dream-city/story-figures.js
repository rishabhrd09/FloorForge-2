// Dream Lake City — story mode figures: Bal Krishna and Balram.
// Each child is ONE welded, vertex-coloured SkinnedMesh sculpted with ./story-sculpt.js: soft child proportions
// (about 4.8 heads tall), a fully rigged body (legs, arms, five fingers, jaw, lip corners, eyes, lids and brows) so
// the animation layer (./story-anim.js) can walk, skip, dance, sit and play the flute with planted feet and real
// fingering, and per-vertex surface ids (MAT) that the shared figure shader turns into skin, silk, gold, glossy eyes,
// hair sheen, iridescent feather and glowing catch-lights — all in a single draw call per character.
import * as THREE from 'three';
import { chainCompile } from '../lake-city/pbr.js';
import { mulberry32 } from '../util.js';
import { Sculpt, Rig, MAT, rgb, mix3, scale3, sstep, lerp, clamp01 } from './story-sculpt.js';

export const GOLD = { base: rgb('#e6b54a'), deep: rgb('#b4832a'), light: rgb('#f8dc86') };
// vaijayanti: five flower colours (jasmine, marigold, rose, aparajita blue, champa cream) with tulsi leaves between
export const VAIJAYANTI = [rgb('#fbf6ea'), rgb('#fbf3e2'), rgb('#e8566e'), rgb('#fbf6ea'), rgb('#f6b02e'), rgb('#5a9a48')];

/**
 * Shared figure material (one program for every story SkinnedMesh): vertex colours, per-vertex surface ids, dither
 * fade, a warm painterly rim, soft skin scatter, silk sheen, velvet fuzz, hair band highlight, feather iridescence
 * and emissive catch-lights / flames.
 */
export function createFigureMaterial() {
  const uniforms = {
    uStoryFade: { value: 1 },
    uStoryRim: { value: new THREE.Vector4(1, 0.86, 0.62, 0.0) },
    uStoryGlow: { value: 1 },
    uStoryNight: { value: 0 },
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.0 });
  mat.name = 'dlc-story-figure';
  chainCompile(mat, 'dlc-story-figure-v4', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMat;\nvarying float vMat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uStoryFade; uniform vec4 uStoryRim; uniform float uStoryGlow; uniform float uStoryNight;
varying float vMat;
bool sm(float id) { return abs(vMat - id) < 0.5; }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (uStoryFade < 0.995) {
    float storyDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (storyDither > uStoryFade) discard;
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = sm(${MAT.skin}.) ? 0.56 : sm(${MAT.silk}.) ? 0.40 : sm(${MAT.gold}.) ? 0.24 : sm(${MAT.hair}.) ? 0.34 : sm(${MAT.eye}.) ? 0.05
    : sm(${MAT.feather}.) ? 0.30 : sm(${MAT.velvet}.) ? 0.92 : sm(${MAT.gem}.) ? 0.08 : sm(${MAT.lip}.) ? 0.30 : roughnessFactor;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  metalnessFactor = sm(${MAT.gold}.) ? 0.82 : 0.0;`)
      .replace('#include <opaque_fragment>', `{
  vec3 storyV = normalize(vViewPosition);
  float ndv = saturate(dot(normal, storyV));
  float fres = pow(1.0 - ndv, 2.4);
  vec3 add = diffuseColor.rgb * uStoryRim.rgb * (fres * uStoryRim.a);
  if (sm(${MAT.skin}.) || sm(${MAT.lip}.)) {
    // soft skin: a wrapped, light-scattering lift (luminous, never grey in warm light), a warm pink edge where light
    // passes through thin skin, and a gentle halo rim that follows the story rim light
    float edge = pow(1.0 - ndv, 1.6);
    vec3 lum = diffuseColor.rgb * vec3(0.10, 0.12, 0.15);
    add += (lum + diffuseColor.rgb * vec3(0.10, 0.045, 0.035) + mix(diffuseColor.rgb, vec3(1.0, 0.62, 0.62), 0.45) * vec3(0.34, 0.14, 0.12) * edge) * (1.0 - 0.6 * uStoryNight);
    add += vec3(1.0, 0.82, 0.62) * uStoryRim.rgb * pow(1.0 - ndv, 3.0) * uStoryRim.a * 0.35;
  }
  else if (sm(${MAT.silk}.)) add += diffuseColor.rgb * (0.10 + 0.55 * pow(1.0 - ndv, 1.8));
  else if (sm(${MAT.velvet}.)) add += diffuseColor.rgb * 0.50 * pow(1.0 - ndv, 2.2) + diffuseColor.rgb * 0.06;
  else if (sm(${MAT.gold}.)) add += diffuseColor.rgb * (0.16 + 0.55 * fres) * (1.0 - 0.5 * uStoryNight);
  else if (sm(${MAT.hair}.)) {
    // glossy hair: a strand-direction (Kajiya-Kay style) sheen, with strands running down the head's meridians, plus
    // the soft storybook band that flows over the mass as the head turns
    vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vec3 strandT = upV - normal * dot(upV, normal);
    strandT *= inversesqrt(max(dot(strandT, strandT), 1e-4));
    float tH = dot(strandT, normalize(storyV + upV * 0.55));
    float aniso = pow(sqrt(max(0.0, 1.0 - tH * tH)), 48.0) * smoothstep(0.0, 0.35, ndv);
    float nb = (normal.y - 0.42) / 0.16;
    float band = exp(-(nb * nb)) * (0.35 + 0.65 * ndv);
    add += (vec3(0.30, 0.30, 0.42) * band * 0.12 + vec3(0.62, 0.56, 0.62) * aniso * 0.30) * (1.0 - 0.6 * uStoryNight);
  } else if (sm(${MAT.feather}.)) {
    // structural colour: the barbs swing from emerald to sapphire with the viewing angle
    vec3 ir = mix(vec3(0.02, 0.30, 0.22), vec3(0.10, 0.10, 0.52), smoothstep(0.15, 0.85, 1.0 - ndv));
    add += ir * (0.12 + 0.35 * fres) + diffuseColor.rgb * 0.25; // keep the painted eye readable
  } else if (sm(${MAT.gem}.)) add += diffuseColor.rgb * (0.35 + 0.9 * pow(ndv, 8.0));
  else if (sm(${MAT.eye}.)) add += diffuseColor.rgb * 0.05;
  outgoingLight += add;
  if (sm(${MAT.glow}.)) outgoingLight = diffuseColor.rgb * uStoryGlow;
}
#include <opaque_fragment>`);
  });
  return { material: mat, uniforms };
}

// ---- small helpers ---------------------------------------------------------------------------------------------------
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const bump = (dx, dy, dz, u, sig) => Math.exp(-(1 - (dx * u[0] + dy * u[1] + dz * u[2])) * 2 / (sig * sig));
export const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const gauss = (d2, s) => Math.exp(-d2 / (s * s));

export function basisMatrix(origin, forward, upHint) {
  const f = new THREE.Vector3(...forward).normalize();
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3(...upHint), f).normalize();
  const u = new THREE.Vector3().crossVectors(f, side).normalize();
  return new THREE.Matrix4().makeBasis(side, u, f).setPosition(origin[0], origin[1], origin[2]);
}

/** A spiral ringlet (helix swept round a gently curving centre line). */
export function ringlet(S, { start, dir, len, turns, hr, r0, r1, color, skin, bend = [0, 0, 0] }) {
  const d = unit(...dir);
  let u = cross3(d, [0, 0, 1]);
  if (Math.hypot(...u) < 0.2) u = cross3(d, [1, 0, 0]);
  u = unit(...u);
  const v = cross3(d, u);
  const n = Math.max(8, Math.round(turns * 9));
  const path = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, th = t * turns * Math.PI * 2, rr = hr * (1 - 0.35 * t) * sstep(0, 0.15, t);
    const b = t * t;
    path.push([
      start[0] + d[0] * len * t + bend[0] * b + (u[0] * Math.cos(th) + v[0] * Math.sin(th)) * rr,
      start[1] + d[1] * len * t + bend[1] * b + (u[1] * Math.cos(th) + v[1] * Math.sin(th)) * rr,
      start[2] + d[2] * len * t + bend[2] * b + (u[2] * Math.cos(th) + v[2] * Math.sin(th)) * rr,
    ]);
  }
  S.tube({ path, radius: (t) => { const r = lerp(r0, r1, t); return [r, r]; }, seg: 6, rings: n * 2, capA: 0.6, capB: 0.8, color, skin });
}

// ---- head -------------------------------------------------------------------------------------------------------------
// Unit child's head (scaled by headScale): full cranium, chubby cheeks, small chin, a little button nose and shallow
// sockets the eyeballs sit in. x is the character's left, z the face direction.
// a toddler's head: round, wide cheeks low on the face, big eyes set low and wide, a small chin
const HEAD = { a: 0.0815, b: 0.096, c: 0.090 };
const EYE = { x: 0.0362, y: -0.0140, r: 0.0203 };
const U_CHEEK_L = unit(0.58, -0.60, 0.58), U_CHEEK_R = unit(-0.58, -0.60, 0.58);
const U_CHIN = unit(0, -0.86, 0.50), U_NOSE = unit(0, -0.40, 0.92), U_BRIDGE = unit(0, -0.14, 0.99);
const U_EYE_L = unit(EYE.x, EYE.y, 0.082), U_EYE_R = unit(-EYE.x, EYE.y, 0.082);
const U_APPLE_L = unit(0.50, -0.40, 0.77), U_APPLE_R = unit(-0.50, -0.40, 0.77), U_CHIN2 = unit(0, -0.80, 0.60), U_LABIO = unit(0, -0.715, 0.70);
const U_BROW = unit(0, 0.40, 0.92), U_MOUTH = unit(0, -0.60, 0.80), U_OCC = unit(0, 0.15, -1), U_TEMPLE_L = unit(0.9, 0.25, 0.3), U_TEMPLE_R = unit(-0.9, 0.25, 0.3);
function headRadius(dx, dy, dz) {
  const jaw = sstep(0.05, 0.95, -dy);
  const ax = HEAD.a * (1 - 0.05 * jaw), cz = HEAD.c * (1 - 0.04 * jaw);
  let r = 1 / Math.sqrt((dx / ax) ** 2 + (dy / (HEAD.b * (1 - 0.10 * jaw))) ** 2 + (dz / cz) ** 2);
  r += 0.0135 * (bump(dx, dy, dz, U_CHEEK_L, 0.46) + bump(dx, dy, dz, U_CHEEK_R, 0.46));
  r += 0.0016 * bump(dx, dy, dz, U_CHIN, 0.22);
  r += 0.0030 * bump(dx, dy, dz, U_NOSE, 0.085) + 0.0010 * bump(dx, dy, dz, U_BRIDGE, 0.11);
  r -= 0.0046 * (bump(dx, dy, dz, U_EYE_L, 0.15) + bump(dx, dy, dz, U_EYE_R, 0.15));
  r += 0.0022 * bump(dx, dy, dz, U_BROW, 0.44);
  r += 0.0026 * bump(dx, dy, dz, U_MOUTH, 0.15);
  r += 0.0060 * bump(dx, dy, dz, U_OCC, 0.62);
  // soft modelling of the lower face: round cheek apples, a little chin with a groove under the lower lip, a nose bridge
  r += 0.0042 * (bump(dx, dy, dz, U_APPLE_L, 0.28) + bump(dx, dy, dz, U_APPLE_R, 0.28));
  r += 0.0034 * bump(dx, dy, dz, U_CHIN2, 0.15) - 0.0017 * bump(dx, dy, dz, U_LABIO, 0.055);
  r += 0.0017 * Math.exp(-((dx / 0.055) ** 2)) * sstep(-0.10, -0.20, dy) * sstep(-0.46, -0.36, dy) * sstep(0.85, 0.95, dz);
  r -= 0.0020 * (bump(dx, dy, dz, U_TEMPLE_L, 0.3) + bump(dx, dy, dz, U_TEMPLE_R, 0.3));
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
  return unit(...cross3(sub3(a, b), sub3(c, d)));
}
// Hairline: elevation (dy) of the hair edge by azimuth from the front (0) to the nape (PI).
const HAIRLINE = [[0, 0.62], [0.55, 0.57], [0.95, 0.42], [1.25, 0.18], [1.52, -0.04], [1.9, -0.30], [2.5, -0.48], [Math.PI, -0.54]];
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
  'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR',
  'uarmL', 'farmL', 'handL', 'thumbL', 'indexL', 'middleL', 'ringL', 'pinkyL',
  'uarmR', 'farmR', 'handR', 'thumbR', 'indexR', 'middleR', 'ringR', 'pinkyR',
  'jaw', 'mouthL', 'mouthR', 'eyeL', 'eyeR', 'lidUL', 'lidLL', 'lidUR', 'lidLR', 'glintL', 'glintR', 'browL', 'browR',
  'earringL', 'earringR', 'hairL', 'hairR', 'hairB', 'feather',
  'garland', 'garland2', 'pleat', 'sashTail', 'uttTail', 'flute', 'butterL', 'butterR', 'butterC', 'featherH',
];
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];

/**
 * Sculpt a child. Dimensions are authored for a 1.06 m child and scaled by P.k.
 * P: { k, girth, headScale, seed, skin, dhoti, sash, hair, iris, lip, curly, crown, feather, flute, garland,
 *      garlandLen, uttariya: 'L' | 'R', jewel, tilak }
 */
export function buildChild(P, material) {
  const S = new Sculpt();
  const B = Object.fromEntries(CHILD_BONES.map((n, i) => [n, i]));
  const k = P.k || 1;
  const g = P.girth || 1;
  const hs = P.headScale || 1.15;
  const skin = P.skin, cloth = P.dhoti, sash = P.sash, hair = P.hair;
  const rnd = mulberry32(P.seed || 7);

  // ---- bind joints (character space: +X = the character's left, +Y up, +Z front) ------------------------------------
  const J = {
    hips: [0, 0.535, 0], spine: [0, 0.605, 0.004], chest: [0, 0.690, 0], neck: [0, 0.795, -0.010], head: [0, 0.842, -0.004],
    thighL: [0.060 * g, 0.505, 0.004], shinL: [0.062 * g, 0.277, 0.010], footL: [0.062 * g, 0.060, -0.004], toeL: [0.062 * g, 0.014, 0.080],
    uarmL: [0.104 * g, 0.770, -0.012], farmL: [0.107 * g, 0.627, -0.016], handL: [0.108 * g, 0.502, -0.010],
    pleat: [0, 0.585, 0.090], sashTail: [0.076 * g, 0.585, 0.058], uttTail: [0.082 * g, 0.780, -0.044],
    garland: [0, 0.735, 0.080], garland2: [0, 0.590, 0.102],
  };
  const Hc = [0, 0.825 + 0.100 * hs, 0.012]; // head centre rides above the neck as the head grows
  const HP = (x, y, z) => [Hc[0] + x * hs, Hc[1] + y * hs, Hc[2] + z * hs];
  const mx = (p) => [-p[0], p[1], p[2]];
  for (const n of ['thigh', 'shin', 'foot', 'toe', 'uarm', 'farm', 'hand']) J[n + 'R'] = mx(J[n + 'L']);

  // ---- colours ---------------------------------------------------------------------------------------------------------
  const skinCol = (shade = 0, warm = 0) => {
    let c = shade >= 0 ? mix3(skin.base, skin.light, clamp01(shade)) : mix3(skin.base, skin.shade, clamp01(-shade));
    if (warm > 0) c = mix3(c, skin.blush, clamp01(warm));
    return c;
  };
  const clothCol = (c, fold) => (fold >= 0 ? mix3(c.base, c.light, clamp01(fold)) : mix3(c.base, c.shade, clamp01(-fold)));
  const gold = (t = 0) => (t >= 0 ? mix3(GOLD.base, GOLD.light, clamp01(t)) : mix3(GOLD.base, GOLD.deep, clamp01(-t)));
  const goldBand = (a, b) => gold(Math.sin(b) * 0.55 + Math.sin(a * 9) * 0.12);
  const zari = gold(0.15), border = cloth.border;
  const spineSkin = (y) => {
    if (y < 0.565) return B.hips;
    if (y < 0.640) { const t = sstep(0.565, 0.640, y); return [B.hips, 1 - t, B.spine, t]; }
    if (y < 0.725) { const t = sstep(0.640, 0.725, y); return [B.spine, 1 - t, B.chest, t]; }
    return B.chest;
  };

  // ---- torso -----------------------------------------------------------------------------------------------------------
  const torsoPath = [[0, 0.452, 0.004], [0, 0.50, 0.006], [0, 0.55, 0.008], [0, 0.60, 0.010], [0, 0.65, 0.008], [0, 0.70, 0.002], [0, 0.745, -0.004], [0, 0.775, -0.008], [0, 0.800, -0.010], [0, 0.818, -0.010]];
  const torsoRad = [[0.072, 0.060], [0.086, 0.070], [0.089, 0.076], [0.086, 0.081], [0.083, 0.077], [0.087, 0.070], [0.093, 0.066], [0.090, 0.058], [0.062, 0.046], [0.036, 0.034]]
    .map(([a, b]) => [a * g, b * (0.6 + 0.4 * g)]);
  const torsoCurve = new THREE.CatmullRomCurve3(torsoPath.map((p) => new THREE.Vector3(...p)));
  const torsoRadCurve = new THREE.CatmullRomCurve3(torsoRad.map((r) => new THREE.Vector3(r[0], r[1], 0)));
  const _tp = new THREE.Vector3(), _tr = new THREE.Vector3();
  const torsoSurf = (y, phi, off = 0) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (torsoCurve.getPoint(m, _tp).y < y) lo = m; else hi = m; }
    const t = (lo + hi) / 2;
    torsoCurve.getPoint(t, _tp); torsoRadCurve.getPoint(t, _tr);
    return [_tp.x + Math.cos(phi) * (_tr.x + off), _tp.y, _tp.z + Math.sin(phi) * (_tr.y + off)];
  };
  S.mat = MAT.skin;
  S.tube({
    path: torsoPath, radius: torsoRad, seg: 16, rings: 16, capA: 0.8, capB: 0,
    shape: (t, phi) => 1 + 0.035 * Math.max(0, Math.sin(phi)) * sstep(0.45, 0.62, t) * sstep(0.8, 0.62, t) - 0.03 * Math.max(0, -Math.sin(phi)) * sstep(0.55, 0.75, t),
    color: (t, phi, p) => {
      const front = Math.sin(phi), y = p[1];
      const shade = 0.20 * front * sstep(0.62, 0.74, y) - 0.16 * sstep(0.74, 0.66, y) * (1 - Math.abs(front)) - 0.10 * (front < 0 ? 1 : 0) + 0.08 * Math.cos(phi) * Math.cos(phi);
      return skinCol(shade, 0.10 * sstep(0.77, 0.80, y));
    },
    skin: (t, p) => spineSkin(p[1]),
  });
  // shoulders: soft round deltoids that bridge chest and arm
  for (const sd of [1, -1]) {
    const c = [sd * (J.uarmL[0] - 0.004), J.uarmL[1] - 0.004, J.uarmL[2]];
    S.ball({ c, r: [0.031, 0.032, 0.031], seg: 12, rings: 8, color: (dx, dy) => skinCol(0.12 * Math.max(0, dx * sd) - 0.02, 0.02), skin: (p, dx) => (dx * sd > 0.2 ? [B.chest, 0.35, sd > 0 ? B.uarmL : B.uarmR, 0.65] : B.chest) });
  }
  // neck
  S.tube({
    path: [[0, 0.786, -0.012], [0, 0.815, -0.008], [0, 0.858, -0.002]], radius: [0.041, 0.0360, 0.0350], seg: 12, rings: 5, capA: 0, capB: 0,
    color: (t, phi) => skinCol(-0.30 + 0.12 * Math.sin(phi)),
    skin: (t) => (t < 0.45 ? [B.chest, 1 - t / 0.45, B.neck, t / 0.45] : [B.neck, 1 - (t - 0.45) / 0.55, B.head, (t - 0.45) / 0.55]),
  });

  // ---- face landmarks --------------------------------------------------------------------------------------------------
  const mouthY = -0.0630, noseY = -0.0432, browY = 0.0205;
  const fpE = facePoint(EYE.x, EYE.y);
  const eyeC = [EYE.x, EYE.y, fpE[2] - EYE.r * 0.56]; // eyeball centre (left), head units: set well into the socket
  const fpMouth = facePoint(0, mouthY);
  const MW = 0.0130; // half-width of the mouth
  const cornerU = [MW, mouthY + 0.0010];
  const fpCorner = facePoint(cornerU[0], cornerU[1]);
  J.jaw = HP(0, -0.030, 0.020);
  J.mouthL = HP(fpCorner[0], fpCorner[1], fpCorner[2] - 0.002);
  J.mouthR = mx(J.mouthL);
  J.eyeL = HP(...eyeC); J.eyeR = mx(J.eyeL);
  J.browL = HP(...facePoint(0.033, browY)); J.browR = mx(J.browL);
  J.earringL = HP(0.0815, -0.044, -0.004); J.earringR = mx(J.earringL);
  J.hairL = HP(0.070, -0.035, -0.030); J.hairR = mx(J.hairL); J.hairB = HP(0, -0.040, -0.075);
  J.feather = HP(-0.020, 0.092, -0.030);
  { const q = facePoint(-0.047, -0.050); J.butterC = HP(q[0], q[1], q[2]); } // a dab of butter on the right cheek

  // ---- head ------------------------------------------------------------------------------------------------------------
  {
    const seg = 40, rings = 28;
    const base = S.vcount;
    const cL = HP(...facePoint(...cornerU)), jawP = HP(0, mouthY - 0.02, 0.07);
    const put = (dx, dy, dz) => {
      const r = headRadius(dx, dy, dz) * hs;
      const cheek = bump(dx, dy, dz, unit(0.56, -0.34, 0.76), 0.23) + bump(dx, dy, dz, unit(-0.56, -0.34, 0.76), 0.23);
      const apple = bump(dx, dy, dz, U_APPLE_L, 0.26) + bump(dx, dy, dz, U_APPLE_R, 0.26);
      const warm = 0.40 * cheek + 0.22 * apple + 0.36 * bump(dx, dy, dz, U_NOSE, 0.08) + 0.26 * bump(dx, dy, dz, U_CHIN2, 0.14) + 0.10 * bump(dx, dy, dz, U_BROW, 0.3)
        + 0.35 * sstep(0.80, 0.97, Math.abs(dx)) * sstep(-0.5, -0.1, dy) * sstep(0.45, -0.1, dy);
      const shade = 0.16 * bump(dx, dy, dz, U_BROW, 0.5) + 0.10 * dz - 0.22 * (bump(dx, dy, dz, U_EYE_L, 0.16) + bump(dx, dy, dz, U_EYE_R, 0.16))
        - 0.32 * sstep(-0.55, -1.0, dy) - 0.10 * sstep(0.2, -0.6, dz) - 0.16 * bump(dx, dy, dz, U_LABIO, 0.07)
        + 0.14 * apple - 0.10 * (bump(dx, dy, dz, unit(0.46, -0.66, 0.60), 0.16) + bump(dx, dy, dz, unit(-0.46, -0.66, 0.60), 0.16));
      const p = [Hc[0] + dx * r, Hc[1] + dy * r, Hc[2] + dz * r];
      // cheeks ride the lip corners when the child smiles; the chin follows the jaw
      const wl = 0.55 * gauss((p[0] - cL[0]) ** 2 + (p[1] - cL[1] - 0.006) ** 2 + (p[2] - cL[2]) ** 2, 0.016 * hs);
      const wr = 0.55 * gauss((p[0] + cL[0]) ** 2 + (p[1] - cL[1] - 0.006) ** 2 + (p[2] - cL[2]) ** 2, 0.016 * hs);
      const wj = dz > 0.2 ? 0.9 * sstep(mouthY * hs + Hc[1] - 0.002, mouthY * hs + Hc[1] - 0.016, p[1]) * gauss((p[0] - jawP[0]) ** 2, 0.05 * hs) : 0;
      let sk = B.head;
      if (wj > 0.02) sk = [B.jaw, wj, B.head, 1 - wj];
      else if (wl > 0.02) sk = [B.mouthL, wl, B.head, 1 - wl];
      else if (wr > 0.02) sk = [B.mouthR, wr, B.head, 1 - wr];
      return S.vert(p[0], p[1], p[2], skinCol(shade, warm), sk);
    };
    S.mat = MAT.skin;
    const top = put(0, 1, 0);
    for (let i = 1; i < rings; i++) {
      const th = (i / rings) * Math.PI;
      for (let j = 0; j < seg; j++) {
        const u = (j / seg) * Math.PI * 2;
        const az = u - 0.42 * Math.sin(u); // denser vertices on the face (az = 0 is the front)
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

  // ---- nose, ears -------------------------------------------------------------------------------------------------------
  {
    const np = facePoint(0, noseY);
    S.mat = MAT.skin;
    for (const sd of [1, -1]) S.ball({ c: HP(sd * 0.0060, np[1] - 0.0012, np[2] - 0.0068), r: [0.0042 * hs, 0.0036 * hs, 0.0040 * hs], seg: 8, rings: 6, color: skinCol(0.02, 0.22), skin: B.head });
    S.ball({ c: HP(0, np[1] + 0.0008, np[2] - 0.0046), r: [0.0064 * hs, 0.0056 * hs, 0.0066 * hs], seg: 12, rings: 8, color: (dx, dy, dz) => (dy < -0.35 && Math.abs(dx) > 0.25 && Math.abs(dx) < 0.75 && dz > 0.1 ? skinCol(-0.35, 0.2) : skinCol(0.10 + 0.12 * dy, 0.14)), skin: B.head });
    for (const sd of [1, -1]) {
      const m = S.mark();
      const c = [0, 0, 0];
      // ear: a soft shell with a rolled helix rim and a lobe, set at eye level and tilted back
      S.ball({ c, r: [0.0064, 0.0215, 0.0140], seg: 12, rings: 9, shape: (dx, dy, dz) => 1 - 0.18 * Math.max(0, -dx), color: (dx, dy, dz) => (dx > 0.2 ? skinCol(-0.25, 0.30) : skinCol(0.05 + 0.1 * dy, 0.12)), skin: B.head });
      const rim = [];
      for (let i = 0; i <= 10; i++) { const a = lerp(-0.3, Math.PI + 0.9, i / 10); rim.push([0.004, Math.sin(a) * 0.020 + 0.001, -Math.cos(a) * 0.0122 - 0.001]); }
      S.tube({ path: rim, radius: rim.map((_, i) => 0.0026 + 0.0012 * Math.sin((i / 10) * Math.PI)), seg: 6, rings: 16, color: skinCol(0.05, 0.16), skin: B.head });
      S.ball({ c: [0.002, -0.0205, 0.002], r: [0.0055, 0.0068, 0.0062], seg: 8, rings: 6, color: skinCol(0, 0.2), skin: B.head });
      const em = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, sd * -0.32, sd * -0.10)).setPosition(...HP(sd * 0.0778, -0.013, -0.007));
      em.scale(new THREE.Vector3(hs * sd, hs, hs));
      S.transformFrom(m, em);
    }
  }

  // ---- eyes: sclera, painted iris with pupil, catch-lights, lids with kajal and lashes ------------------------------------
  const iris = P.iris || { outer: rgb('#1a0f0b'), mid: rgb('#4a2a16'), inner: rgb('#8a5428'), glow: rgb('#c98d45'), pupil: rgb('#070506') };
  const inkK = P.kajal || rgb('#0c0a12');
  for (const sd of [1, -1]) {
    const eB = sd > 0 ? B.eyeL : B.eyeR, uB = sd > 0 ? B.lidUL : B.lidUR, lB = sd > 0 ? B.lidLL : B.lidLR, gB = sd > 0 ? B.glintL : B.glintR;
    const R = EYE.r;
    // eye-local frame: forward = face direction turned a little outward; built in local coords then placed
    const toWorld = new THREE.Matrix4().makeRotationY(sd * 0.10).setPosition(...HP(sd * eyeC[0], eyeC[1], eyeC[2]));
    toWorld.scale(new THREE.Vector3(hs, hs, hs));
    const dirLE = (a, e) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
    // sclera
    let m = S.mark();
    S.mat = MAT.eye;
    S.ball({ c: [0, 0, 0], r: R, seg: 22, rings: 14, color: (dx, dy, dz) => mix3(rgb('#d8cfcc'), rgb('#fbf7f2'), sstep(-0.1, 0.7, dz) - 0.30 * sstep(0.3, 0.9, dy)), skin: eB });
    // iris cap: concentric rings with radial streaks, a dark limbal ring and a lit lower crescent
    const IA = 0.62; // iris half angle (large, child-like)
    const base = S.vcount, nr = 11, ns = 28;
    const center = S.vert(0, 0, R * 1.004, iris.pupil, eB);
    for (let i = 1; i <= nr; i++) {
      const f = i / nr, ang = f * IA;
      for (let j = 0; j < ns; j++) {
        const ph = (j / ns) * Math.PI * 2;
        const x = Math.sin(ang) * Math.cos(ph), y = Math.sin(ang) * Math.sin(ph), z = Math.cos(ang);
        const streak = 0.5 + 0.5 * Math.sin(ph * 13 + i * 0.7) * Math.sin(ph * 5 + 1.3);
        let c;
        if (f < 0.25) c = iris.pupil;
        else if (f < 0.40) c = mix3(iris.pupil, iris.inner, sstep(0.25, 0.40, f));
        else if (f < 0.82) c = mix3(mix3(iris.inner, iris.mid, sstep(0.5, 0.82, f)), iris.glow, 0.35 * streak * sstep(0.48, 0.6, f));
        else c = mix3(iris.mid, iris.outer, sstep(0.82, 0.97, f));
        // lower crescent glow (light entering the cornea opposite the catch-light)
        if (f > 0.42 && f < 0.86) c = mix3(c, iris.glow, 0.55 * sstep(-0.1, -0.85, y / (Math.sin(ang) || 1)) * sstep(0.42, 0.55, f) * sstep(0.86, 0.72, f));
        const rr = R * (1.004 + 0.004 * (1 - f));
        S.vert(x * rr, y * rr, z * rr, c, eB);
      }
    }
    for (let j = 0; j < ns; j++) { const j1 = (j + 1) % ns; S.ix.push(center, base + 1 + j, base + 1 + j1); }
    for (let i = 1; i < nr; i++) for (let j = 0; j < ns; j++) {
      const j1 = (j + 1) % ns, a = base + 1 + (i - 1) * ns + j, b = base + 1 + (i - 1) * ns + j1, c2 = base + 1 + i * ns + j, d = base + 1 + i * ns + j1;
      S.ix.push(a, c2, d, a, d, b);
    }
    // catch-lights (same light for both eyes, so not mirrored): a soft key and a tiny fill
    S.mat = MAT.glow;
    const glint = (dir, r) => {
      const d = unit(...dir), c = scale3(d, R * 1.02);
      S.ball({ c, r: [r, r, r * 0.25], rot: [-Math.asin(d[1]), Math.atan2(d[0], d[2]), 0], seg: 8, rings: 5, color: rgb('#fffaf0'), skin: gB });
    };
    glint([-0.34, 0.38, 0.86], R * 0.25);
    glint([0.28, -0.30, 0.91], R * 0.11);
    // upper lid: a skin shell wrapping over the top of the eyeball; its edge is the almond line of the eye
    S.mat = MAT.skin;
    const AMAX = 1.30;
    // lotus eyes: an almond whose outer corner lifts a little (outer corner = +a for the left eye)
    // a round, open child's eye (wide upper arc, a soft visible lower lid), the outer corner only just lifted
    const eh = P.eyeOpen || 1;
    const upEdge = (a) => (0.80 - 0.42 * (a / AMAX) ** 2) * eh + 0.06 * (a * sd) / AMAX;
    const loEdge = (a) => -0.68 + 0.28 * (a / AMAX) ** 2 + 0.06 * (a * sd) / AMAX;
    const shell = (edge, span, sign, bone, rr, crease) => {
      const na = 22, ne = 9, b0 = S.vcount;
      for (let i = 0; i <= ne; i++) {
        for (let j = 0; j <= na; j++) {
          const a = lerp(-AMAX, AMAX, j / na), e0 = edge(a), e = e0 + sign * span * (i / ne) ** 1.3;
          const d = dirLE(a, e), rad = R * (rr + 0.04 * (i / ne)) ;
          const cr = crease ? Math.exp(-(((i / ne) - 0.28) ** 2) / 0.006) : 0;
          S.vert(d[0] * rad, d[1] * rad, d[2] * rad, skinCol(-0.06 - 0.22 * cr - (i === 0 ? 0.15 : 0), 0.06 + 0.06 * cr), bone);
        }
      }
      for (let i = 0; i < ne; i++) for (let j = 0; j < na; j++) {
        const a = b0 + i * (na + 1) + j, b = a + 1, c2 = a + na + 1, d = c2 + 1;
        if (sign > 0) S.ix.push(a, b, d, a, d, c2); else S.ix.push(a, d, b, a, c2, d);
      }
    };
    shell(upEdge, 2.3, 1, uB, 1.06, true);
    shell(loEdge, -1.6, -1, lB, 1.05, false);
    // kajal line along the upper lid, swept into a small wing at the outer corner; lashes
    S.mat = MAT.hair;
    const lidLine = [];
    for (let i = 0; i <= 12; i++) { const a = lerp(-AMAX * 0.92, AMAX * 0.96, i / 12) * -sd; const d = dirLE(a, upEdge(a) - 0.02); lidLine.push(scale3(d, R * 1.10)); }
    // lidLine runs inner -> outer corner; wing
    const outer = lidLine[lidLine.length - 1];
    lidLine.push(add3(outer, [sd * 0.0050, 0.0024, -0.0024]), add3(outer, [sd * 0.0078, 0.0046, -0.0040]));
    S.tube({ path: lidLine, radius: lidLine.map((_, i) => { const t = i / (lidLine.length - 1); return [0.0014 + 0.0020 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + 0.0004 * t - 0.0012 * sstep(0.86, 1, t), 0.0011 + 0.0006 * t]; }), seg: 5, rings: 30, capA: 0.5, capB: 0.5, color: inkK, skin: uB, up: (t, c) => unit(...c) });
    for (let l = 0; l < 11; l++) {
      const t = 0.22 + l * 0.075, a = lerp(-AMAX * 0.92, AMAX * 0.96, t) * -sd;
      const d = dirLE(a, upEdge(a) - 0.02), p0 = scale3(d, R * 1.10), out = unit(d[0] + sd * 0.25 * t, d[1] + 0.9, d[2] + 0.5);
      const L = R * (0.26 + 0.30 * t);
      S.tube({ path: [p0, add3(p0, scale3(out, L * 0.5)), add3(add3(p0, scale3(out, L)), [0, L * 0.25, -L * 0.15])], radius: [0.00080, 0.00055, 0.00022], seg: 4, rings: 4, capA: 0, capB: 0.5, color: inkK, skin: uB });
    }
    const loLine = [];
    for (let i = 0; i <= 8; i++) { const a = lerp(-AMAX * 0.2, AMAX * 0.95, i / 8) * -sd; loLine.push(scale3(dirLE(a, loEdge(a) + 0.03), R * 1.075)); }
    S.tube({ path: loLine, radius: loLine.map((_, i) => [0.0005 + 0.0006 * (i / 8), 0.0005]), seg: 4, rings: 14, capA: 0.5, capB: 0.5, color: mix3(inkK, skin.shade, 0.25), skin: lB, up: (t, c) => unit(...c) });
    S.transformFrom(m, toWorld);
    // brow: one fine tapering arch on its own bone
    S.mat = MAT.hair;
    m = S.mark();
    const bs = [0, 0.2, 0.42, 0.64, 0.84, 1];
    const browPts = bs.map((s) => { const x = sd * (0.0118 + s * 0.037), y = browY + 0.0022 + 0.0048 * Math.sin(Math.PI * (0.10 + 0.72 * s)) - 0.0020 * s; const q = facePoint(x, y), n = faceNormal(x, y); return HP(q[0] + n[0] * 0.0009, q[1] + n[1] * 0.0009, q[2] + n[2] * 0.0009); });
    const browUps = bs.map((s) => faceNormal(sd * (0.0118 + s * 0.037), browY));
    S.tube({ path: browPts, radius: bs.map((s) => [(0.0006 + 0.0010 * Math.sin(Math.PI * (0.12 + 0.76 * s)) * (1 - 0.40 * s)) * hs, 0.0005 * hs]), seg: 5, rings: 12, capA: 0.6, capB: 0.6, color: mix3(P.brow || inkK, skin.shade, 0.38), skin: sd > 0 ? B.browL : B.browR, up: (t) => browUps[Math.min(browUps.length - 1, Math.round(t * (browUps.length - 1)))] });
  }

  // ---- mouth: shaped lips with a cupid's bow, a dark lip line and a small mouth cavity --------------------------------
  {
    const lipC = P.lip || rgb('#c24a5e');
    const lipSkin = (x, lower) => {
      const wc = sstep(0.003, 0.0135, Math.abs(x));
      const corner = x > 0 ? B.mouthL : B.mouthR;
      if (lower) return wc > 0.5 ? [corner, wc, B.jaw, 1 - wc] : [B.jaw, 1 - wc, corner, wc];
      return wc > 0.02 ? [corner, wc, B.head, 1 - wc] : B.head;
    };
    const lip = (yOf, thick, prot, lower) => {
      const n = 14, path = [], rad = [], ups = [];
      for (let i = 0; i <= n; i++) {
        const u = lerp(-1, 1, i / n), x = u * MW;
        const y = yOf(u), q = facePoint(x, y), nn = faceNormal(x, y);
        path.push(HP(q[0] + nn[0] * prot(u) * 0.6, q[1] + nn[1] * prot(u) * 0.6, q[2] + nn[2] * prot(u) * 0.6));
        rad.push([thick(u) * hs, Math.max(0.0004, prot(u)) * hs]);
        ups.push(nn);
      }
      S.tube({
        path, radius: rad, seg: 8, rings: 28, capA: 0.6, capB: 0.6, up: (t) => ups[Math.min(n, Math.round(t * n))],
        color: (t, phi) => { const u = t * 2 - 1; const hi = lower ? 0.25 * Math.max(0, Math.cos(phi - 0.4)) * (1 - u * u) : 0.1 * Math.max(0, Math.cos(phi)); return mix3(mix3(lipC, skin.blush, 0.25 * u * u), rgb('#ffd8dc'), hi); },
        skin: (t, p) => lipSkin((p[0] - Hc[0]) / hs, lower),
      });
    };
    S.mat = MAT.lip;
    // upper lip: thin at the corners, two soft peaks either side of the philtrum
    lip((u) => mouthY + 0.0016 + 0.0007 * Math.exp(-((Math.abs(u) - 0.30) ** 2) / 0.03) - 0.0005 * u * u, (u) => 0.0005 + 0.0011 * (1 - u * u) ** 0.8, (u) => 0.0006 + 0.0009 * (1 - u * u), false);
    // lower lip: fuller and rounder
    lip((u) => mouthY - 0.0027 + 0.0011 * u * u, (u) => 0.0007 + 0.0020 * (1 - u * u) ** 0.9, (u) => 0.0008 + 0.0017 * (1 - u * u), true);
    // the line between the lips, gently upturned at the corners
    S.mat = MAT.skin;
    const n = 12, path = [], ups = [];
    for (let i = 0; i <= n; i++) { const u = lerp(-1.08, 1.08, i / n), x = u * MW, y = mouthY - 0.0003 + 0.0016 * u * u; const q = facePoint(x, y), nn = faceNormal(x, y); path.push(HP(q[0] + nn[0] * 0.0011, q[1] + nn[1] * 0.0011, q[2] + nn[2] * 0.0011)); ups.push(nn); }
    S.tube({ path, radius: path.map((_, i) => { const u = lerp(-1, 1, i / n); return [(0.00045 + 0.0003 * (1 - u * u)) * hs, 0.0006 * hs]; }), seg: 4, rings: 20, capA: 0.5, capB: 0.5, up: (t) => ups[Math.min(n, Math.round(t * n))], color: mix3(rgb('#4a1420'), lipC, 0.15), skin: (t, p) => lipSkin((p[0] - Hc[0]) / hs, false) });
    // the open mouth: a thin dark-red sheet lying in the lip line, its top row riding the head and the lip corners and
    // its bottom row the jaw, so it opens into a soft "D" (teeth hint above, tongue below) as the jaw drops to laugh
    {
      S.mat = MAT.lip;
      const nm = 12, rows = [[0.0004, 0], [0, 0.5], [-0.0006, 1]], b0 = S.vcount;
      for (const [dy, w] of rows) {
        for (let i = 0; i <= nm; i++) {
          const u = lerp(-1, 1, i / nm), x = u * MW * 0.96, y = mouthY - 0.0003 + 0.0016 * u * u + dy * (1 - 0.8 * u * u); // rows never meet: no zero-area corner (a zero normal is NaN once skinned)
          const q = facePoint(x, y), nn = faceNormal(x, y), lift = 0.0009 * (1 - 0.5 * u * u);
          const col = w === 0 ? mix3(rgb('#5a1a24'), rgb('#f2e8e0'), 0.75 * (1 - sstep(0.25, 0.6, Math.abs(u)))) : w === 1 ? mix3(rgb('#b84858'), rgb('#6a2030'), sstep(0.3, 0.9, Math.abs(u))) : rgb('#3a0c16');
          const top = lipSkin(x, false), bot = lipSkin(x, true);
          const sk = w === 0 ? top : w === 1 ? bot : [B.head, 0.5, B.jaw, 0.5];
          S.vert(...HP(q[0] + nn[0] * lift, q[1] + nn[1] * lift, q[2] + nn[2] * lift), col, sk);
        }
      }
      for (let r = 0; r < 2; r++) for (let i = 0; i < nm; i++) { const a = b0 + r * (nm + 1) + i, b = a + 1, c2 = a + nm + 1, d = c2 + 1; S.ix.push(a, c2, d, a, d, b); }
    }
    S.mat = MAT.skin;
    // cavity behind the lips (seen only when the jaw opens to sing or laugh)
    S.ball({ c: HP(0, mouthY - 0.0025, fpMouth[2] - 0.012), r: [0.0105 * hs, 0.0075 * hs, 0.006 * hs], seg: 12, rings: 8, color: (dx, dy, dz) => (dy > 0.45 && dz > 0.2 ? rgb('#f6efe8') : mix3(rgb('#4a1420'), rgb('#86343e'), 0.3 + 0.3 * dy)), skin: (p, dx, dy) => (dy > 0 ? B.head : B.jaw) });
    S.mat = MAT.lip;
    S.ball({ c: HP(0, mouthY - 0.0062, fpMouth[2] - 0.0085), r: [0.0072 * hs, 0.0026 * hs, 0.0050 * hs], seg: 10, rings: 6, color: (dx, dy) => mix3(rgb('#c8505e'), rgb('#ec8a92'), 0.4 + 0.4 * dy), skin: B.jaw });
  }

  // ---- tilak -----------------------------------------------------------------------------------------------------------
  if (P.tilak) {
    const tc = P.tilak;
    const strokeOnFace = (pts, widths, color, lift = 0.0008) => {
      const path = pts.map(([x, y]) => { const q = facePoint(x, y), nn = faceNormal(x, y); return HP(q[0] + nn[0] * lift, q[1] + nn[1] * lift, q[2] + nn[2] * lift); });
      const ups = pts.map(([x, y]) => faceNormal(x, y));
      S.tube({ path, rings: 12, seg: 5, capA: 0.6, capB: 0.6, radius: widths.map((w) => [w * 0.5 * hs, 0.0008 * hs]), up: (t) => ups[Math.min(ups.length - 1, Math.round(t * (ups.length - 1)))], color, skin: B.head });
    };
    S.mat = MAT.skin;
    strokeOnFace([[-0.0040, browY + 0.027], [-0.0036, browY + 0.010], [0, browY - 0.001], [0.0036, browY + 0.010], [0.0040, browY + 0.027]], [0.0011, 0.0018, 0.0021, 0.0018, 0.0011], tc.main);
    const q = facePoint(0, browY + 0.0095);
    S.mat = MAT.gem;
    S.ball({ c: HP(q[0], q[1], q[2] + 0.0003), r: [0.0017 * hs, 0.0030 * hs, 0.0010 * hs], seg: 7, rings: 5, color: tc.dot, skin: B.head });
  }

  // ---- hair ------------------------------------------------------------------------------------------------------------
  const hairCol = (dy, n = 0) => mix3(hair.base, hair.light, clamp01(0.20 + 0.45 * dy + n));
  const dirOf = (az, dy) => { const s = Math.sqrt(Math.max(0, 1 - dy * dy)); return [Math.sin(az) * s, dy, Math.cos(az) * s]; };
  const onHead = (dir, out) => { const R = (headRadius(dir[0], dir[1], dir[2]) + out) * hs; return [Hc[0] + dir[0] * R, Hc[1] + dir[1] * R, Hc[2] + dir[2] * R]; };
  S.mat = MAT.hair;
  S.ball({
    // curly (Krishna): one soft glossy mass of hair in big loose clumps, its strands painted down the meridians;
    // separate curls only at the rim (forehead, temples, the ringlets behind)
    c: Hc, r: 1, seg: P.curly ? 96 : 34, rings: P.curly ? 30 : 20,
    shape: (dx, dy, dz) => {
      const az = Math.atan2(dx, dz);
      const m = sstep(-0.07, 0.05, dy - hairline(az));
      const tex = P.curly ? 0.0040 + 0.0020 * Math.sin(az * 5 + dy * 4) * Math.sin(dy * 7 + az * 2) + 0.0006 * Math.sin(az * 23 + dy * 9) : 0.0012 * Math.sin(az * 14 + dy * 6);
      const vol = 0.0080 + 0.004 * Math.max(0, dy) + 0.006 * Math.max(0, -dz) + (hair.volume || 0) + tex;
      return (headRadius(dx, dy, dz) + lerp(-0.013, vol, m)) * hs;
    },
    color: (dx, dy, dz) => {
      const az = Math.atan2(dx, dz);
      if (!P.curly) return hairCol(dy, 0.14 * Math.sin(az * 14 + dy * 5));
      const strand = 0.07 * Math.sin(az * 41 + 1.6 * Math.sin(dy * 6)) + 0.05 * Math.sin(az * 67 - dy * 3) + 0.10 * Math.sin(az * 5 + dy * 4) * Math.sin(dy * 7 + az * 2);
      return hairCol(dy * 0.8 - 0.05, strand);
    },
    skin: B.head,
  });
  const hairSkin = (side) => (t, p) => {
    const w = sstep(0.1, 0.8, t);
    const bone = side === 0 ? B.hairB : side > 0 ? B.hairL : B.hairR;
    return [B.head, 1 - w, bone, w];
  };
  if (P.curly) {
    const cs = P.curlScale || 1; // fuller, springier curls for the toddler look
    // forehead (alaka): soft scalloped locks that fall onto the brow, and a curl at each temple
    for (let i = 0; i < 9; i++) {
      const az = lerp(-0.95, 0.95, i / 8);
      const st = onHead(dirOf(az, hairline(az) + 0.10), 0.006);
      const end = onHead(dirOf(az + 0.06 * Math.sign(az || 1), hairline(az) - 0.035), 0.0035);
      const mid = onHead(dirOf(az + 0.03, hairline(az) + 0.04), 0.0068);
      S.tube({ path: [st, mid, end], radius: [[0.0085 * hs, 0.004 * hs], [0.0078 * hs, 0.0036 * hs], [0.0025 * hs, 0.0018 * hs]], seg: 8, rings: 8, capA: 0.5, capB: 0.8, up: (t, c) => unit(c.x - Hc[0], c.y - Hc[1], c.z - Hc[2]), color: (t, phi) => hairCol(0.45 - 0.4 * t, 0.15 * Math.cos(phi)), skin: B.head });
    }
    for (const sd of [1, -1]) {
      const az = sd * 1.25, st = onHead(dirOf(az, hairline(az) + 0.03), 0.004);
      ringlet(S, { start: st, dir: [sd * 0.2, -1, 0.45], len: 0.034 * hs * cs, turns: 1.6, hr: 0.0068 * hs * cs, r0: 0.0062 * hs * cs, r1: 0.0030 * hs, color: (t, phi) => hairCol(0.2 - 0.3 * t, 0.2 * Math.cos(phi)), skin: B.head });
    }
    // long ringlets falling behind the ears to the shoulders
    for (let i = 0; i < 13; i++) {
      const u = (i + 0.5) / 13, az = lerp(1.35, Math.PI * 2 - 1.35, u) + (rnd() - 0.5) * 0.08;
      const side = Math.sin(az) > 0.35 ? 1 : Math.sin(az) < -0.35 ? -1 : 0;
      const st = onHead(dirOf(az, hairline(az) + 0.02), 0.004);
      const len = (0.085 + 0.055 * Math.sin(u * Math.PI) + 0.012 * rnd()) * hs * (P.toddler ? 0.72 : 1);
      ringlet(S, { start: st, dir: [Math.sin(az) * 0.22, -1, Math.cos(az) * 0.30 - 0.12], len, turns: 2.6 + rnd() * 0.5, hr: 0.0098 * hs * cs, r0: 0.0068 * hs * cs, r1: 0.0034 * hs * cs, bend: [Math.sin(az) * 0.012, 0, -0.01], color: (t, phi) => hairCol(0.1 - 0.4 * t, 0.22 * Math.cos(phi + t * 9)), skin: hairSkin(side) });
    }
  } else {
    // combed waves framing the face and a high bun (Balram)
    // a soft swept roll along the hairline
    {
      const n = 20, path = [];
      for (let i = 0; i <= n; i++) { const az = lerp(-1.75, 1.75, i / n); path.push(onHead(dirOf(az, hairline(az) + 0.035), 0.0035)); }
      S.tube({ path, radius: path.map((_, i) => { const u = i / n; const r = (0.0058 + 0.0030 * Math.sin(u * Math.PI)) * hs; return [r, r * 0.8]; }), seg: 8, rings: 40, color: (t, phi) => hairCol(0.3 + 0.2 * Math.cos(phi), 0.1 * Math.sin(t * 40)), skin: B.head });
    }
    // soft locks swept from a centre parting toward the temples, so the hairline reads as hair, not a cap
    for (let i = 0; i < 14; i++) {
      const sd = i < 7 ? 1 : -1, u = (i % 7) / 6, az = sd * lerp(0.08, 1.30, u);
      const st = onHead(dirOf(az * 0.85, hairline(az) + 0.16), 0.006);
      const mid = onHead(dirOf(az + sd * 0.10, hairline(az) + 0.05), 0.0058);
      const end = onHead(dirOf(az + sd * 0.20, hairline(az) - 0.02), 0.0026);
      S.tube({ path: [st, mid, end], radius: [[0.0110 * hs, 0.0042 * hs], [0.0095 * hs, 0.0038 * hs], [0.0030 * hs, 0.0016 * hs]], seg: 8, rings: 8, capA: 0.5, capB: 0.8, up: (t, c) => unit(c.x - Hc[0], c.y - Hc[1], c.z - Hc[2]), color: (t, phi) => hairCol(0.5 - 0.4 * t, 0.15 * Math.cos(phi)), skin: B.head });
    }
    for (let i = 0; i < 9; i++) {
      const u = (i + 0.5) / 9, az = lerp(1.55, Math.PI * 2 - 1.55, u);
      const side = Math.sin(az) > 0.35 ? 1 : Math.sin(az) < -0.35 ? -1 : 0;
      const st = onHead(dirOf(az, hairline(az) + 0.02), 0.004);
      ringlet(S, { start: st, dir: [Math.sin(az) * 0.2, -1, Math.cos(az) * 0.3 - 0.1], len: (0.05 + 0.02 * Math.sin(u * Math.PI)) * hs, turns: 1.4, hr: 0.0070 * hs, r0: 0.0085 * hs, r1: 0.0040 * hs, color: (t, phi) => hairCol(0.05 - 0.3 * t, 0.2 * Math.cos(phi + t * 7)), skin: hairSkin(side) });
    }
    const kn = HP(0, 0.104, -0.018);
    S.ball({ c: kn, r: [0.036 * hs, 0.030 * hs, 0.034 * hs], seg: 16, rings: 10, shape: (dx, dy, dz) => 1 + 0.06 * Math.sin(Math.atan2(dx, dz) * 5 + dy * 6), color: (dx, dy, dz) => hairCol(0.35 + dy * 0.4, 0.15 * Math.sin(Math.atan2(dx, dz) * 5 + dy * 6)), skin: B.head });
    S.ball({ c: HP(0, 0.134, -0.020), r: [0.018 * hs, 0.015 * hs, 0.018 * hs], seg: 10, rings: 7, color: (dx, dy) => hairCol(0.5 + dy * 0.4), skin: B.head });
    S.mat = MAT.gold;
    S.torus({ c: HP(0, 0.090, -0.016), axis: [0, 1, -0.1], R: 0.031 * hs, r: 0.0042 * hs, seg: 18, tube: 5, color: goldBand, skin: B.head });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; S.mat = i % 2 ? MAT.gold : MAT.gem; S.ball({ c: HP(Math.cos(a) * 0.034, 0.091, -0.016 + Math.sin(a) * 0.034), r: 0.0036 * hs, seg: 6, rings: 4, color: i % 2 ? gold(0.4) : rgb('#f4f0e8'), skin: B.head }); }
  }

  // ---- crown, peacock feather ---------------------------------------------------------------------------------------------
  if (P.crown) {
    S.mat = MAT.gold;
    S.torus({ c: HP(0, 0.060, -0.006), axis: [0, 1, -0.20], ref: [1, 0, 0], R: [0.0800 * hs, 0.0890 * hs], r: 0.0021 * hs, flat: 1.7, seg: 40, tube: 5, color: goldBand, skin: B.head });
    // a fine beaded edge below the band
    for (let i = 0; i < 25; i++) { const a = lerp(-1.45, 1.45, i / 24); S.ball({ c: HP(Math.sin(a) * 0.0838, 0.054 + 0.004 * Math.cos(a), Math.cos(a) * 0.0918 - 0.007), r: 0.0014 * hs, seg: 5, rings: 3, color: gold(0.5), skin: B.head }); }
    // small gem studs along the band
    for (let i = 0; i < 9; i++) {
      const a = lerp(-1.2, 1.2, i / 8), c = HP(Math.sin(a) * 0.0828, 0.062 + 0.004 * Math.cos(a), Math.cos(a) * 0.0905 - 0.007);
      S.mat = MAT.gem; S.ball({ c, r: 0.0022 * hs, seg: 6, rings: 4, color: i % 2 ? rgb('#1f8a5a') : rgb('#c8243c'), skin: B.head });
    }
    // front mukut: a gilded lotus-petal crest with a ruby
    const m = S.mark();
    S.mat = MAT.gold;
    S.ball({ c: [0, 0.022, 0], r: [0.017 * hs, 0.028 * hs, 0.0040 * hs], seg: 14, rings: 10, shape: (dx, dy) => (1 - 0.45 * Math.max(0, dy) ** 2) * (1 + 0.05 * Math.cos(Math.atan2(dy, dx) * 9)), color: (dx, dy, dz) => gold(0.45 * dy + 0.35 * dz), skin: B.head });
    for (const sd of [1, -1]) S.ball({ c: [sd * 0.016 * hs, 0.011 * hs, -0.002], r: [0.008 * hs, 0.014 * hs, 0.003 * hs], rot: [0, 0, sd * 0.55], seg: 10, rings: 7, color: (dx, dy) => gold(0.3 * dy), skin: B.head });
    S.mat = MAT.gem;
    S.ball({ c: [0, 0.020 * hs, 0.0055 * hs], r: [0.0060 * hs, 0.0080 * hs, 0.0035 * hs], seg: 9, rings: 6, color: P.jewel || rgb('#c21e3a'), skin: B.head });
    S.ball({ c: [0, 0.045 * hs, 0.0040 * hs], r: 0.0032 * hs, seg: 6, rings: 4, color: rgb('#f4efe6'), skin: B.head });
    S.transformFrom(m, new THREE.Matrix4().makeRotationX(-0.26).setPosition(...HP(0, 0.070, 0.068)));
  }
  // a peacock feather (crown, and a second one Krishna can hold): authored along +Y from its quill, placed by mtx
  const sculptFeather = (bone, mtx) => {
    const m = S.mark();
    S.mat = MAT.feather;
    // quill and vane: a long tapering blade of barbs ending in the "eye"
    S.mat = MAT.cloth;
    S.tube({ path: [[0, -0.01, -0.0016], [0.001, 0.06, -0.0016], [0, 0.118, -0.0030]], radius: [0.0019, 0.0013, 0.0005], seg: 5, rings: 6, color: rgb('#efe6c8'), skin: bone });
    S.mat = MAT.feather;
    const eyeCol = (u, v) => {
      // u along the feather (0 base .. 1 tip), v across (-1..1); the ocellus sits near the tip
      const ex = v / 0.66, ey = (u - 0.76) / 0.19, e = Math.hypot(ex, ey * 1.05 + (ey < 0 ? 0.06 * ex * ex : 0));
      // a heart-shaped royal-blue centre, a turquoise ring, a gold-bronze ring, then loose bronze-green barbs
      const heart = Math.hypot(ex * 1.1, (ey + 0.10) * 1.2 - 0.30 * Math.abs(ex) + 0.08);
      if (heart < 0.36) return mix3(rgb('#0a1250'), rgb('#1a2c9a'), sstep(0.1, 0.36, heart));
      if (e < 0.56) return mix3(rgb('#1a68c8'), rgb('#22b8c0'), sstep(0.38, 0.56, e));
      if (e < 0.70) return mix3(rgb('#2ec4b0'), rgb('#e2b850'), sstep(0.60, 0.70, e));
      if (e < 0.84) return mix3(rgb('#d4a040'), rgb('#8a6a28'), sstep(0.72, 0.84, e));
      return mix3(mix3(rgb('#2e8a48'), rgb('#9a8a38'), 0.45 * sstep(0.9, 2.4, e)), rgb('#1e5a30'), 0.35 * Math.max(0, Math.sin((u - Math.abs(v) * 0.35) * 160))); // loose bronze-green barbs, combed outward
    };
    // rows packed densely through the eye (u 0.55..0.97) so its rings keep clean edges; columns are fine across it too
    const US = [];
    for (let i = 0; i < 18; i++) US.push(0.55 * i / 18);
    for (let i = 0; i < 44; i++) US.push(0.55 + 0.42 * i / 44);
    for (let i = 0; i <= 4; i++) US.push(0.97 + 0.03 * i / 4);
    const nu = US.length - 1, nv = 30;
    for (const face of [1, -1]) {
      const b0 = S.vcount;
      for (let i = 0; i <= nu; i++) {
        const u = US[i], w = (0.003 + 0.034 * sstep(0.10, 0.74, u)) * (1 - 0.60 * sstep(0.86, 1.0, u) ** 2) + 0.002; // thin barbs low, a wide round eye near the tip
        for (let j = 0; j <= nv; j++) {
          const v = lerp(-1, 1, j / nv);
          const fr = 1 + 0.12 * Math.sin(u * 70 + j * 0.7) * sstep(0.45, 1, Math.abs(v)) * sstep(0.56, 0.2, u) + 0.05 * Math.sin(j * 2.1 + u * 40) * sstep(0.85, 1, Math.abs(v)); // loose, wispy barbs
          S.vert(v * w * fr, 0.03 + u * 0.115, 0.002 * (1 - v * v) - 0.004 * u * u + face * 0.0005, face > 0 ? eyeCol(u, v) : scale3(eyeCol(u, v), 0.7), bone);
        }
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b0 + i * (nv + 1) + j, b = a + 1, c2 = a + nv + 1, d = c2 + 1; if (face > 0) S.ix.push(a, b, d, a, d, c2); else S.ix.push(a, d, b, a, c2, d); }
    }
    S.transformFrom(m, mtx);
  };
  if (P.feather) {
    sculptFeather(B.feather, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.18, 0.30, 0.26)).scale(new THREE.Vector3(1.55, 1.55, 1.55)).setPosition(...J.feather));
    // the hand-held feather: its quill in the right fist, standing up out of the thumb side (hidden until given)
    J.featherH = add3(J.handR, [0.004, -0.030, 0.006]);
    sculptFeather(B.featherH, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.15, Math.PI / 2, -Math.PI / 2 + 0.15, 'ZXY')).scale(new THREE.Vector3(1.45, 1.45, 1.45)).setPosition(...add3(J.featherH, [0, 0, -0.02])));
  }

  // ---- earrings (makara kundala: a gold ring with a hanging drop) --------------------------------------------------------
  for (const sd of [1, -1]) {
    const bone = sd > 0 ? B.earringL : B.earringR, c = sd > 0 ? J.earringL : J.earringR;
    S.mat = MAT.gold;
    S.torus({ c: add3(c, [0, -0.010 * hs, 0]), axis: [sd * 0.3, 0, 1], ref: [0, 1, 0], R: 0.0098 * hs, r: 0.0024 * hs, seg: 14, tube: 5, color: goldBand, skin: bone });
    S.ball({ c: add3(c, [0, -0.023 * hs, 0]), r: [0.0042 * hs, 0.0062 * hs, 0.0042 * hs], seg: 8, rings: 6, color: (dx, dy) => gold(0.4 * dy), skin: bone });
    S.mat = MAT.gem;
    S.ball({ c: add3(c, [0, -0.031 * hs, 0]), r: 0.0026 * hs, seg: 6, rings: 4, color: P.jewel2 || rgb('#22a06a'), skin: bone });
  }

  // ---- arms and hands ---------------------------------------------------------------------------------------------------
  const palm = mix3(mix3(skin.light, rgb('#ffffff'), 0.25), skin.blush, 0.45); // palms and soles: pale and pink
  for (const sd of [1, -1]) {
    const L = sd > 0 ? 'L' : 'R';
    const sh = J['uarm' + L], el = J['farm' + L], wr = J['hand' + L];
    S.mat = MAT.skin;
    // one continuous soft arm from shoulder to wrist (no ball joint): the elbow is just a blend of weights
    S.tube({
      path: [sh, lerp3(sh, el, 0.5), lerp3(sh, el, 0.86), el, lerp3(el, wr, 0.18), lerp3(el, wr, 0.55), add3(wr, [0, 0.004, 0])],
      radius: [0.0318, 0.0298, 0.0272, 0.0262, 0.0258, 0.0242, 0.0195], seg: 14, rings: 18, capA: 0.6, capB: 0.5,
      color: (t, phi) => skinCol(0.13 * Math.cos(phi) - 0.04 * t, 0.26 * Math.exp(-((t - 0.5) ** 2) / 0.006) * Math.max(0, -Math.sin(phi)) + 0.10 * sstep(0.9, 1, t)),
      skin: (t) => {
        const e = sstep(0.38, 0.62, t); // elbow blend
        if (t > 0.93) return [B['farm' + L], 1 - sstep(0.93, 1, t) * 0.4, B['hand' + L], sstep(0.93, 1, t) * 0.4];
        return e <= 0 ? B['uarm' + L] : e >= 1 ? B['farm' + L] : [B['uarm' + L], 1 - e, B['farm' + L], e];
      },
    });
    // hand: palm faces the body in the bind pose (-X for the left hand), fingers point down, thumb forward
    const palmIn = -sd;
    S.ball({ c: add3(wr, [palmIn * 0.002, -0.026, 0.002]), r: [0.0115, 0.0250, 0.0215], seg: 12, rings: 9, shape: (dx, dy, dz) => 1 - 0.12 * Math.max(0, dx * palmIn), color: (dx) => (dx * palmIn > 0.25 ? palm : skinCol(0.12, 0.10)), skin: B['hand' + L] });
    const fz = [0.0132, 0.0046, -0.0042, -0.0124], fl = [0.032, 0.036, 0.033, 0.026], fr = [0.0047, 0.0049, 0.0046, 0.0040];
    ['index', 'middle', 'ring', 'pinky'].forEach((f, i) => {
      const kn = add3(wr, [palmIn * 0.001, -0.049, fz[i]]);
      // modelled softly curled (a relaxed child's hand); bones curl them further or open them
      const p1 = add3(kn, [palmIn * 0.004, -fl[i] * 0.45, 0]), p2 = add3(kn, [palmIn * 0.013, -fl[i] * 0.85, 0]), p3 = add3(kn, [palmIn * 0.020, -fl[i] * 1.02, 0]);
      S.tube({ path: [kn, p1, p2, p3], radius: [fr[i] * 1.05, fr[i] * 0.92, fr[i] * 0.76, fr[i] * 0.60], seg: 6, rings: 6, up: [1, 0, 0], color: (t, phi) => mix3(skinCol(0.10, 0.08 + 0.34 * t), palm, 0.45 * Math.max(0, -Math.cos(phi) * palmIn)), skin: (t) => (t < 0.12 ? [B['hand' + L], 0.5, B[f + L], 0.5] : B[f + L]) });
      // nail
      S.ball({ c: add3(p3, [-palmIn * 0.0028, 0.0018, 0]), r: [0.0014, 0.0026, 0.0028], seg: 5, rings: 4, color: rgb('#f2c9c6'), skin: B[f + L] });
    });
    const tb = add3(wr, [palmIn * 0.006, -0.018, 0.017]);
    S.tube({ path: [tb, add3(tb, [palmIn * 0.004, -0.012, 0.010]), add3(tb, [palmIn * 0.006, -0.024, 0.014]), add3(tb, [palmIn * 0.006, -0.032, 0.013])], radius: [0.0068, 0.0060, 0.0052, 0.0040], seg: 6, rings: 6, up: [1, 0, 0], color: (t) => skinCol(0.10, 0.08 + 0.30 * t), skin: (t) => (t < 0.2 ? [B['hand' + L], 0.6, B['thumb' + L], 0.4] : B['thumb' + L]) });
    // armlet (bajuband) with a gem, bangles
    S.mat = MAT.gold;
    S.torus({ c: add3(sh, [sd * 0.001, -0.074, 0]), axis: [0, 1, 0], R: 0.0318, r: 0.0040, flat: 1.3, seg: 18, tube: 5, color: goldBand, skin: B['uarm' + L] });
    S.ball({ c: add3(sh, [sd * 0.031, -0.068, 0.006]), r: [0.004, 0.014, 0.011], rot: [0, sd * 0.3, 0], seg: 8, rings: 6, shape: (dx, dy) => 1 - 0.35 * Math.max(0, dy) ** 2, color: (dx, dy) => gold(dy * 0.5), skin: B['uarm' + L] });
    S.mat = MAT.gem;
    S.ball({ c: add3(sh, [sd * 0.0345, -0.068, 0.007]), r: [0.0022, 0.0048, 0.0040], seg: 6, rings: 4, color: P.jewel || rgb('#c21e3a'), skin: B['uarm' + L] });
    S.mat = MAT.gold;
    for (const dy of [0.010, 0.018]) S.torus({ c: add3(wr, [0, dy, 0]), axis: [0, 1, 0], R: 0.0215, r: 0.0030, seg: 16, tube: 5, color: goldBand, skin: B['farm' + L] });
  }

  // ---- necklaces, kaustubha -----------------------------------------------------------------------------------------------
  S.mat = MAT.gold;
  S.torus({ c: [0, 0.802, 0.004], axis: [0, 1, 0.45], ref: [1, 0, 0], R: [0.044, 0.048], r: 0.0040, seg: 24, tube: 5, color: goldBand, skin: B.chest });
  // two layered pearl strands, then a gold haar of small beads with the kaustubha pendant at its point
  S.mat = MAT.eye; // glossy nacre
  for (const [n, rr, drop, y0, rad] of [[30, 0.0029, 0.016, 0.790, 0.052], [38, 0.0030, 0.032, 0.782, 0.058]]) {
    for (let i = 0; i < n; i++) {
      const a = lerp(-2.4, 2.4, i / (n - 1));
      const c = [Math.sin(a) * rad * g, y0 - drop * Math.cos(a * 0.66) ** 2, Math.cos(a) * (rad - 0.002) + 0.006];
      S.ball({ c, r: rr, seg: 6, rings: 4, color: (dx, dy) => mix3(rgb('#efe4d4'), rgb('#fffaf2'), 0.5 + 0.5 * dy), skin: B.chest });
    }
  }
  S.mat = MAT.gold;
  for (let i = 0; i < 30; i++) {
    const a = lerp(-2.3, 2.3, i / 29);
    const c = [Math.sin(a) * 0.063 * g, 0.772 - 0.046 * Math.cos(a * 0.68) ** 2 * (Math.abs(a) < 1.6 ? 1 : 0.3), Math.cos(a) * 0.061 + 0.005];
    S.ball({ c, r: 0.0030, seg: 6, rings: 4, color: gold(0.3), skin: B.chest });
  }
  S.ball({ c: [0, 0.722, 0.072], r: [0.0120, 0.0145, 0.0050], seg: 10, rings: 7, color: (dx, dy) => gold(0.3 * dy), skin: B.chest });
  S.mat = MAT.gem;
  S.ball({ c: [0, 0.722, 0.0765], r: [0.0080, 0.0100, 0.0040], seg: 10, rings: 7, color: P.kaustubha || rgb('#d01845'), skin: B.chest });

  // ---- legs: dhoti over the thighs, bare shins and feet, anklets with tiny bells -----------------------------------------
  for (const sd of [1, -1]) {
    const L = sd > 0 ? 'L' : 'R';
    const hip = J['thigh' + L], knee = J['shin' + L], ank = J['foot' + L];
    const tB = B['thigh' + L], sB = B['shin' + L], fB = B['foot' + L], toB = B['toe' + L];
    // dhoti leg: a loose cloth tube from the waist to just below the knee, soft folds spiralling round it
    const top = [hip[0] * 0.55, 0.585, 0.008], hem = lerp3(knee, ank, 0.30);
    const ph = sd > 0 ? 0.6 : 2.1;
    S.mat = P.silkDhoti ? MAT.silk : MAT.cloth;
    S.tube({
      path: [top, lerp3(top, hip, 0.6), lerp3(hip, knee, 0.5), add3(knee, [0, 0, 0.010]), hem],
      radius: [[0.076 * g, 0.070], [0.074 * g, 0.069], [0.064, 0.062], [0.057, 0.058], [0.060, 0.058]], seg: 14, rings: 16, capA: 0, capB: 0.15,
      shape: (t, phi) => 1 + 0.05 * Math.sin(phi * 5 + ph + t * 6) * (0.3 + 0.7 * t) + 0.018 * Math.sin(phi * 11 + t * 9),
      color: (t, phi) => {
        const fold = 0.40 * Math.sin(phi * 5 + ph + t * 6) * (0.4 + 0.6 * t) + 0.16 * Math.sin(phi * 16 + ph) * (0.3 + 0.7 * t) + 0.12 * Math.sin(phi - 0.4) - 0.10 - 0.15 * sstep(0.3, 0, t);
        return t > 0.97 ? zari : t > 0.90 ? (Math.sin(phi * 18) > 0.6 ? zari : border) : t > 0.88 ? zari : clothCol(cloth, fold);
      },
      skin: (t, p) => {
        if (p[1] > 0.545) return B.hips;
        if (p[1] > 0.47) { const w = sstep(0.545, 0.47, p[1]); return [B.hips, 1 - w, tB, w]; }
        if (p[1] > knee[1] + 0.03) return tB;
        const w = sstep(knee[1] + 0.03, knee[1] - 0.03, p[1]);
        return [tB, 1 - w, sB, w];
      },
    });
    // shin, ankle and foot (skin)
    S.mat = MAT.skin;
    S.tube({
      path: [lerp3(knee, ank, 0.2), lerp3(knee, ank, 0.62), add3(ank, [0, 0.008, 0])], radius: [0.0315, 0.0285, 0.0215], seg: 12, rings: 6, capA: 0, capB: 0.6,
      shape: (t, phi) => 1 + 0.06 * Math.max(0, -Math.sin(phi)) * sstep(0, 0.4, t) * sstep(1, 0.5, t),
      color: (t, phi) => skinCol(0.10 * Math.sin(phi) - 0.06, 0.12 * t + 0.30 * sstep(0.25, 0, t) * Math.max(0, Math.sin(phi))), skin: (t) => (t > 0.9 ? [sB, 0.6, fB, 0.4] : sB),
    });
    const m = S.mark();
    const sole = mix3(palm, rgb('#e05a6a'), P.alta ? 0.22 : 0);
    S.tube({
      path: [[0, -0.028, -0.034], [0, -0.024, -0.006], [0, -0.030, 0.040], [0, -0.040, 0.078]],
      radius: [[0.0205, 0.0215], [0.0240, 0.0262], [0.0272, 0.0215], [0.0300, 0.0145]], seg: 12, rings: 8, capA: 0.9, capB: 0, up: [0, 1, 0],
      color: (t, phi) => (Math.sin(phi) < -0.6 ? sole : Math.sin(phi) < -0.35 && P.alta ? mix3(sole, skinCol(0.1), 0.4) : skinCol(0.12 * Math.sin(phi), 0.14 + 0.25 * t)),
      skin: (t) => (t > 0.85 ? [fB, 0.6, toB, 0.4] : fB),
    });
    const tx = [0.018, 0.0055, -0.0045, -0.0135, -0.0215], tr = [0.0090, 0.0072, 0.0068, 0.0063, 0.0056], tz = [0.104, 0.105, 0.101, 0.095, 0.087];
    for (let i = 0; i < 5; i++) S.ball({ c: [-sd * tx[i], -0.0430 + tr[i] * 0.25, tz[i]], r: [tr[i], tr[i] * 0.85, tr[i] * 1.25], seg: 6, rings: 4, color: (dx, dy) => (dy < -0.4 ? sole : skinCol(0.1, 0.32 + 0.2 * dy)), skin: toB });
    S.transformFrom(m, new THREE.Matrix4().makeTranslation(ank[0], ank[1], ank[2]));
    // anklet with tiny bells (ghungroo)
    S.mat = MAT.gold;
    const ac = add3(ank, [0, 0.020, -0.002]);
    S.torus({ c: ac, axis: [0, 1, 0], ref: [1, 0, 0], R: 0.0245, r: 0.0034, seg: 18, tube: 5, color: goldBand, skin: sB });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; S.ball({ c: add3(ac, [Math.cos(a) * 0.0262, -0.0055, Math.sin(a) * 0.0262]), r: 0.0042, seg: 6, rings: 4, color: (dx, dy) => gold(0.35 + 0.3 * dy), skin: sB }); }
  }

  // ---- waist: pelvis wrap, kamarbandh with a knot and tails, gold waist chain -------------------------------------------
  S.mat = P.silkDhoti ? MAT.silk : MAT.cloth;
  S.tube({
    path: [[0, 0.455, 0.004], [0, 0.50, 0.006], [0, 0.55, 0.009], [0, 0.592, 0.011], [0, 0.615, 0.010]],
    radius: [[0.080, 0.068], [0.095, 0.082], [0.097, 0.088], [0.093, 0.090], [0.089, 0.086]].map(([a, b]) => [a * g, b * (0.6 + 0.4 * g)]),
    seg: 20, rings: 8, capA: 0.9, capB: 0.2,
    shape: (t, phi) => 1 + 0.012 * Math.sin(phi * 9 + 1.0) * (1 - t),
    color: (t, phi) => clothCol(cloth, 0.32 * Math.sin(phi * 9 + 1.0) * (1 - t) + 0.15 * Math.sin(phi) - 0.22 * sstep(0.35, 0, t)),
    skin: B.hips,
  });
  {
    const n = 22, pts = [];
    const wy = 0.600;
    for (let i = 0; i < n; i++) { const phi = (i / n) * Math.PI * 2; const q = torsoSurf(wy, phi, 0.0135 + 0.004 * Math.max(0, Math.sin(phi))); pts.push([q[0], wy + 0.004 * Math.cos(phi), q[2] + 0.002]); }
    S.mat = MAT.silk;
    S.tube({
      path: pts, closed: true, rings: 36, seg: 6, radius: pts.map(() => [0.0080, 0.0205]), up: [0, 1, 0],
      color: (t, phi) => (Math.abs(Math.sin(phi)) > 0.93 ? zari : clothCol(sash, 0.3 * Math.cos(phi) + 0.2 * Math.sin(t * 60))),
      skin: B.hips,
    });
    const kc = [0.074 * g, wy - 0.004, 0.050];
    S.ball({ c: kc, r: [0.018, 0.016, 0.015], seg: 10, rings: 7, color: (dx, dy) => clothCol(sash, 0.4 * dy), skin: B.hips });
    for (const [dx, dy, dz, L] of [[0.012, -0.16, 0.030, 0.17], [0.034, -0.14, 0.008, 0.15]]) {
      S.tube({
        path: [kc, add3(kc, [dx * 0.4, -L * 0.35, dz * 0.5 + 0.008]), add3(kc, [dx * 0.8, -L * 0.7, dz * 0.9]), add3(kc, [dx, dy, dz])],
        radius: [[0.011, 0.005], [0.016, 0.004], [0.020, 0.0035], [0.023, 0.003]], seg: 8, rings: 9, up: [0.35, 0, 1], capA: 0, capB: 0.3,
        color: (t, phi) => (t > 0.93 ? zari : t > 0.85 ? border : clothCol(sash, 0.35 * Math.sin(phi * 2 + t * 4))),
        skin: (t) => [B.hips, 1 - sstep(0.05, 0.45, t), B.sashTail, sstep(0.05, 0.45, t)],
      });
    }
    // kamar-dhani: a fine gold chain just under the sash with little drops
    S.mat = MAT.gold;
    for (let i = 0; i < 30; i++) {
      const phi = (i / 30) * Math.PI * 2, q = torsoSurf(0.575, phi, 0.020 + 0.006 * Math.max(0, Math.sin(phi)));
      S.ball({ c: [q[0], 0.574 + 0.003 * Math.cos(phi * 2), q[2]], r: 0.0026, seg: 5, rings: 3, color: gold(0.3), skin: B.hips });
      if (i % 3 === 0 && Math.sin(phi) > 0.2) S.ball({ c: [q[0], 0.566, q[2] + 0.002], r: [0.0022, 0.004, 0.0022], seg: 5, rings: 3, color: gold(0.5), skin: B.hips });
    }
  }
  // front pleats (the fan of the dhoti), tucked at the navel and falling between the knees
  {
    S.mat = P.silkDhoti ? MAT.silk : MAT.cloth;
    const top = [0, 0.585, 0.086 * (0.6 + 0.4 * g)];
    const folds = 7;
    for (let f = 0; f < folds; f++) {
      const u = (f - (folds - 1) / 2) / ((folds - 1) / 2);
      const bot = [u * 0.040, 0.215 + 0.010 * u * u, top[2] + 0.018 - 0.008 * Math.abs(u) + (f % 2) * 0.006];
      const mid = [u * 0.026, lerp(top[1], bot[1], 0.5), top[2] + 0.020 + (f % 2) * 0.004];
      S.tube({
        path: [add3(top, [u * 0.012, 0.012, -0.010]), add3(top, [u * 0.016, -0.03, 0.004]), mid, bot],
        radius: [[0.0070, 0.0045], [0.0090, 0.0058], [0.0118, 0.0068], [0.0145, 0.0068]], seg: 6, rings: 8, capA: 0.5, capB: 0.25, up: [u * 0.5, 0, 1],
        color: (t, phi) => (t > 0.95 ? zari : t > 0.90 ? border : clothCol(cloth, 0.42 * Math.sin(phi) + (f % 2 ? -0.18 : 0.10))),
        skin: (t) => [B.hips, 1 - sstep(0.06, 0.45, t), B.pleat, sstep(0.06, 0.45, t)],
      });
    }
  }

  // ---- uttariya: a silk sash across the chest, its end falling behind the shoulder ----------------------------------
  if (P.uttariya) {
    const n = 24, pts = [];
    const dir = P.uttariya === 'R' ? -1 : 1;
    for (let i = 0; i < n; i++) { const phi = (i / n) * Math.PI * 2; const y = 0.690 + 0.092 * Math.cos(phi) * dir; pts.push(torsoSurf(y, phi, 0.0072)); }
    S.mat = MAT.silk;
    S.tube({
      path: pts, closed: true, rings: 40, seg: 6, radius: pts.map(() => [0.0048, 0.0235]), up: [0, 1, 0],
      color: (t, phi) => (Math.abs(Math.sin(phi)) > 0.93 ? zari : Math.sin(t * 130) > 0.86 && Math.abs(Math.cos(phi)) > 0.55 ? gold(0.4) : clothCol(P.uttCloth || sash, 0.28 * Math.cos(phi) + 0.16 * Math.sin(t * 50))),
      skin: (t, p) => spineSkin(p[1]),
    });
    const s0 = [0.078 * g * dir, 0.782, -0.030];
    S.tube({
      path: [s0, add3(s0, [0.010 * dir, -0.035, -0.040]), add3(s0, [0.016 * dir, -0.12, -0.056]), add3(s0, [0.022 * dir, -0.21, -0.052]), add3(s0, [0.026 * dir, -0.29, -0.046])],
      radius: [[0.022, 0.0042], [0.026, 0.0038], [0.029, 0.0034], [0.032, 0.003], [0.035, 0.003]], seg: 8, rings: 12, up: [0, 0.2, -1], capA: 0, capB: 0.3,
      shape: (t, phi) => 1 + 0.10 * Math.sin(phi * 2 + t * 5),
      color: (t, phi) => (t > 0.955 ? zari : t > 0.89 ? border : Math.sin(t * 60) * Math.sin(phi * 3) > 0.80 ? gold(0.4) : clothCol(P.uttCloth || sash, 0.32 * Math.sin(phi * 2 + t * 5) - 0.1)),
      skin: (t) => [B.chest, 1 - sstep(0.05, 0.45, t), B.uttTail, sstep(0.05, 0.45, t)],
    });
  }

  // ---- vaijayanti garland: five flower colours and tulsi leaves ---------------------------------------------------------
  if (P.garland) {
    const low = P.garlandLow || 0.470;
    const half = [[0, 0.818, -0.040], [0.044 * g, 0.818, -0.022], [0.072 * g, 0.802, 0.012], [0.080 * g, 0.758, 0.058], [0.077 * g, 0.690, 0.080], [0.070 * g, 0.615, 0.098], [0.054, 0.545, 0.110], [0.032, low + 0.03, 0.115], [0, low, 0.116]];
    const curve = new THREE.CatmullRomCurve3(half.map((p) => new THREE.Vector3(...p)));
    const count = Math.floor(curve.getLength() / 0.0138);
    const q = new THREE.Vector3();
    const place = (sgn, i) => {
      const u = (i + (sgn < 0 ? 0.5 : 0)) / count;
      curve.getPointAt(Math.min(1, u), q);
      const w2 = sstep(0.62, 0.50, q.y), w1 = sstep(0.78, 0.70, q.y);
      const skinW = w2 > 0 ? [B.garland, 1 - w2, B.garland2, w2] : [B.chest, 1 - w1, B.garland, w1];
      const kind = (i + (sgn < 0 ? 3 : 0)) % 6;
      const col = VAIJAYANTI[kind];
      const c = [q.x * sgn + (rnd() - 0.5) * 0.003, q.y + (rnd() - 0.5) * 0.002, q.z + (rnd() - 0.5) * 0.003];
      if (kind === 5) {
        S.mat = MAT.cloth;
        S.ball({ c, r: [0.0060, 0.0115, 0.0030], rot: [rnd() * 0.6, rnd() * 3, rnd() * 3], seg: 6, rings: 4, color: (dx, dy) => scale3(col, 0.85 + 0.2 * dy), skin: skinW });
        return;
      }
      S.mat = MAT.velvet;
      const r = 0.0078 + (i % 2) * 0.0010;
      // a small five-petal blossom (petal ripple in the silhouette) rather than a plain bead
      S.ball({ c, r: [r, r * 0.80, r], rot: [rnd() * 3, rnd() * 3, 0], seg: 10, rings: 5, shape: (dx, dy, dz) => 1 + 0.16 * Math.cos(Math.atan2(dx, dz) * 5) * (1 - Math.abs(dy)), color: (dx, dy, dz) => mix3(scale3(col, 0.78 + 0.22 * dy), rgb('#f6c64a'), 0.5 * sstep(0.85, 1, dy) * (kind === 0 ? 1 : 0.4)), skin: skinW });
    };
    for (let i = 1; i <= count; i++) place(1, i);
    for (let i = 1; i < count; i++) place(-1, i);
    // a lotus pendant where the two strands meet
    S.mat = MAT.velvet;
    S.ball({ c: [0, low - 0.012, 0.118], r: [0.014, 0.017, 0.010], seg: 10, rings: 7, shape: (dx, dy) => 1 + 0.18 * Math.cos(Math.atan2(dx, dy) * 6), color: (dx, dy) => mix3(rgb('#f08aa6'), rgb('#fde2ea'), 0.5 + 0.5 * dy), skin: B.garland2 });
  }

  // ---- bansuri (rides on its own bone: in the hands, or tucked into the sash) --------------------------------------------
  if (P.flute) {
    // authored along +Z (blow hole end at z = 0), centred at the origin of the flute bone
    const bamboo = rgb('#d9b36c'), node = rgb('#a77d3e'), thread = rgb('#b4302c');
    const m = S.mark();
    S.mat = MAT.silk;
    S.tube({
      path: [[0, 0, -0.045], [0, 0, 0.10], [0, 0, 0.300]], radius: 0.0082, seg: 10, rings: 18, straight: true, capA: 0.35, capB: 0.35, up: [0, 1, 0],
      color: (t, phi) => {
        if (t < 0.035 || t > 0.965) return zari;
        if ((t > 0.06 && t < 0.085) || (t > 0.84 && t < 0.865) || (t > 0.11 && t < 0.125)) return thread;
        const nd = Math.abs(((t * 3.6) % 1) - 0.5) < 0.03 ? 0.5 : 0;
        return mix3(mix3(bamboo, node, nd), rgb('#f5dca8'), 0.25 * Math.max(0, Math.cos(phi + 2.4)));
      },
      skin: B.flute,
    });
    S.mat = MAT.hair;
    // blow hole and six finger holes on top (+Y)
    S.ball({ c: [0, 0.0078, 0.0], r: [0.0036, 0.0016, 0.0042], seg: 6, rings: 4, color: rgb('#2a1c10'), skin: B.flute });
    for (let i = 0; i < 6; i++) S.ball({ c: [0, 0.0078, FLUTE_HOLES[i]], r: [0.0030, 0.0014, 0.0032], seg: 6, rings: 4, color: rgb('#2a1c10'), skin: B.flute });
    // silk tassel at the far end
    S.mat = MAT.silk;
    S.tube({ path: [[0, -0.006, 0.288], [0.002, -0.032, 0.292], [0.001, -0.062, 0.290]], radius: [0.0026, 0.0050, 0.0068], seg: 6, rings: 5, color: (t) => mix3(thread, zari, sstep(0.0, 0.25, 0.25 - t) * 0.8), skin: B.flute });
    S.mat = MAT.gold;
    S.ball({ c: [0.0005, -0.006, 0.288], r: 0.0036, seg: 6, rings: 4, color: gold(0.4), skin: B.flute });
  }
  // butter: a soft white lump in each palm (hidden by bone scale until offered)
  for (const sd of [1, -1]) {
    S.mat = MAT.skin;
    S.ball({ c: add3(J[sd > 0 ? 'handL' : 'handR'], [-sd * 0.016, -0.034, 0.004]), r: [0.016, 0.012, 0.015], seg: 10, rings: 7, shape: (dx, dy, dz) => 1 + 0.10 * Math.sin(dx * 7 + dz * 5) * Math.max(0, dy), color: (dx, dy) => mix3(rgb('#efe6c6'), rgb('#fffbea'), 0.5 + 0.5 * dy), skin: sd > 0 ? B.butterL : B.butterR });
  }

  // the butter dab on the cheek (scaled in by the animation when he has been eating)
  S.mat = MAT.skin;
  S.ball({ c: J.butterC, r: [0.0080 * hs, 0.0062 * hs, 0.0030 * hs], rot: [0, -0.5, 0.3], seg: 10, rings: 6, shape: (dx, dy) => 1 + 0.18 * Math.sin(dx * 9 + dy * 5), color: (dx, dy) => mix3(rgb('#f0e6c4'), rgb('#fffbea'), 0.5 + 0.5 * dy), skin: B.butterC });

  // ---- toddler proportions: re-bind the sculpt onto a shorter, plumper skeleton ------------------------------------
  // Every part above was modelled on a slim "reference child". Here each vertex is carried by its own skin weights
  // through per-bone transforms (translate joint -> new joint, scale along the bone, inflate around it), so the whole
  // figure becomes one continuous soft body: short plump legs and arms, a round tummy, a short neck, the big head on top.
  if (P.toddler) {
    const T = P.toddler;
    const fl = T.legs ?? 0.76, ft = T.torso ?? 0.88, fa = T.arms ?? 0.80, fn = T.neck ?? 0.6, wx = T.hipWide ?? 1.12, sx = T.shoulderWide ?? 1.06;
    const ch = { hips: 1.10, spine: 1.14, chest: 1.07, neck: 1.15, thigh: 1.28, shin: 1.30, foot: 1.16, uarm: 1.36, farm: 1.32, hand: 1.14, ...(T.chub || {}) };
    // vertical remap of the leg/torso chain
    const yA = J.footL[1], yK = J.shinL[1], yT = J.thighL[1], yH = J.hips[1], yN = J.neck[1];
    const nA = yA * 0.84, nK = nA + (yK - yA) * fl, nT = nK + (yT - yK) * fl, nH = nT + (yH - yT), nN = nH + (yN - yH) * ft;
    const R = (y) => (y <= yA ? y * nA / yA : y <= yK ? lerp(nA, nK, (y - yA) / (yK - yA)) : y <= yT ? lerp(nK, nT, (y - yK) / (yT - yK))
      : y <= yH ? lerp(nT, nH, (y - yT) / (yH - yT)) : y <= yN ? lerp(nH, nN, (y - yH) / (yN - yH)) : nN + (y - yN));
    const NJ = {};
    for (const n of ['hips', 'spine', 'chest', 'neck']) NJ[n] = [J[n][0], R(J[n][1]), J[n][2]];
    NJ.head = [J.head[0], NJ.neck[1] + (J.head[1] - J.neck[1]) * fn, J.head[2]];
    const Dh = sub3(NJ.head, J.head);
    for (const L of ['L', 'R']) {
      for (const n of ['thigh', 'shin', 'foot']) NJ[n + L] = [J[n + L][0] * wx, R(J[n + L][1]), J[n + L][2]];
      NJ['toe' + L] = add3(NJ['foot' + L], sub3(J['toe' + L], J['foot' + L]).map((v) => v * 0.92));
      NJ['uarm' + L] = [J['uarm' + L][0] * sx, R(J['uarm' + L][1]), J['uarm' + L][2]];
      NJ['farm' + L] = add3(NJ['uarm' + L], sub3(J['farm' + L], J['uarm' + L]).map((v) => v * fa));
      NJ['hand' + L] = add3(NJ['farm' + L], sub3(J['hand' + L], J['farm' + L]).map((v) => v * fa));
    }
    // per-bone affine maps: [j, a (unit axis), len ratio, j', a', chub, tummy]
    const mk = (n, child, kind, extraEnd) => {
      const j = J[n], c = child ? J[child] : add3(j, extraEnd), j2 = NJ[n], c2 = child ? NJ[child] : add3(j2, extraEnd.map((v) => v * (kind === 'hand' ? 0.92 : 1)));
      const d = sub3(c, j), d2 = sub3(c2, j2), l = Math.hypot(...d), l2 = Math.hypot(...d2);
      return { j, a: d.map((v) => v / l), r: l2 / l, j2, a2: d2.map((v) => v / l2), chub: ch[kind] ?? 1, tummy: kind === 'spine' ? (T.tummy ?? 1.10) : kind === 'hips' ? 1.04 : 1 };
    };
    const X = {};
    X.hips = mk('hips', 'spine', 'hips'); X.spine = mk('spine', 'chest', 'spine'); X.chest = mk('chest', 'neck', 'chest'); X.neck = mk('neck', 'head', 'neck');
    for (const L of ['L', 'R']) {
      X['thigh' + L] = mk('thigh' + L, 'shin' + L, 'thigh'); X['shin' + L] = mk('shin' + L, 'foot' + L, 'shin'); X['foot' + L] = mk('foot' + L, 'toe' + L, 'foot');
      X['uarm' + L] = mk('uarm' + L, 'farm' + L, 'uarm'); X['farm' + L] = mk('farm' + L, 'hand' + L, 'farm'); X['hand' + L] = mk('hand' + L, null, 'hand', [0, -0.06, 0]);
    }
    const follow = {};
    for (const L of ['L', 'R']) { follow['toe' + L] = 'foot' + L; for (const f of [...FINGERS, 'butter']) follow[f + L] = 'hand' + L; }
    follow.featherH = 'handR';
    follow.garland = 'chest'; follow.garland2 = 'chest'; follow.uttTail = 'chest'; follow.pleat = 'hips'; follow.sashTail = 'hips';
    const head = new Set(['head', 'jaw', 'mouthL', 'mouthR', 'eyeL', 'eyeR', 'lidUL', 'lidLL', 'lidUR', 'lidLR', 'glintL', 'glintR', 'browL', 'browR', 'earringL', 'earringR', 'hairL', 'hairR', 'hairB', 'feather', 'butterC']);
    const apply = (name, p, out) => {
      if (name === 'flute') { out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; return out; }
      if (head.has(name)) { out[0] = p[0] + Dh[0]; out[1] = p[1] + Dh[1]; out[2] = p[2] + Dh[2]; return out; }
      const x = X[name] || X[follow[name]] || X.chest;
      const r0 = p[0] - x.j[0], r1 = p[1] - x.j[1], r2 = p[2] - x.j[2];
      const al = r0 * x.a[0] + r1 * x.a[1] + r2 * x.a[2];
      let q0 = r0 - al * x.a[0], q1 = r1 - al * x.a[1], q2 = r2 - al * x.a[2];
      q0 *= x.chub; q1 *= x.chub; q2 *= x.chub * (q2 > 0 ? x.tummy : 1);
      out[0] = x.j2[0] + x.a2[0] * al * x.r + q0; out[1] = x.j2[1] + x.a2[1] * al * x.r + q1; out[2] = x.j2[2] + x.a2[2] * al * x.r + q2;
      return out;
    };
    const names = CHILD_BONES, pv = S.p, tmpA = [0, 0, 0], tmpB = [0, 0, 0], pp = [0, 0, 0];
    for (let v = 0; v < pv.length / 3; v++) {
      pp[0] = pv[v * 3]; pp[1] = pv[v * 3 + 1]; pp[2] = pv[v * 3 + 2];
      const w0 = S.sw[v * 4], w1 = S.sw[v * 4 + 1];
      apply(names[S.si[v * 4]], pp, tmpA);
      if (w1 > 0) { apply(names[S.si[v * 4 + 1]], pp, tmpB); for (let i = 0; i < 3; i++) tmpA[i] = tmpA[i] * w0 + tmpB[i] * w1; }
      pv[v * 3] = tmpA[0]; pv[v * 3 + 1] = tmpA[1]; pv[v * 3 + 2] = tmpA[2];
    }
    // joints: the chain takes its new places, everything else rides along with its bone
    const parentOf = { jaw: 'head', mouthL: 'head', mouthR: 'head', eyeL: 'head', eyeR: 'head', browL: 'head', browR: 'head', earringL: 'head', earringR: 'head', hairL: 'head', hairR: 'head', hairB: 'head', feather: 'head', butterC: 'head', featherH: 'featherH', pleat: 'pleat', sashTail: 'sashTail', uttTail: 'uttTail', garland: 'garland', garland2: 'garland2' };
    for (const key of Object.keys(J)) {
      if (NJ[key]) J[key] = NJ[key];
      else if (parentOf[key]) J[key] = apply(parentOf[key], J[key], [0, 0, 0]);
    }
    Hc[0] += Dh[0]; Hc[1] += Dh[1]; Hc[2] += Dh[2];
  }

  // ---- scale to the character's height, build the rig -----------------------------------------------------------------
  S.transformFrom([0, 0], new THREE.Matrix4().makeScale(k, k, k));
  const sc = (p) => [p[0] * k, p[1] * k, p[2] * k];
  const hk = P.toddler ? 0.92 : 1; // finger roots follow the shorter, plumper palm
  const fingerBase = (L, i) => { const sd = L === 'L' ? 1 : -1, wr = J['hand' + L]; return i === 0 ? add3(wr, [-sd * 0.006 * 1.14, -0.018 * hk, 0.017 * 1.14]) : add3(wr, [-sd * 0.001, -0.049 * hk, [0.0132, 0.0046, -0.0042, -0.0124][i - 1] * (P.toddler ? 1.14 : 1)]); };
  const defs = [
    { name: 'hips', parent: null, pos: J.hips }, { name: 'spine', parent: 'hips', pos: J.spine }, { name: 'chest', parent: 'spine', pos: J.chest },
    { name: 'neck', parent: 'chest', pos: J.neck }, { name: 'head', parent: 'neck', pos: J.head },
  ];
  for (const L of ['L', 'R']) defs.push({ name: 'thigh' + L, parent: 'hips', pos: J['thigh' + L] }, { name: 'shin' + L, parent: 'thigh' + L, pos: J['shin' + L] }, { name: 'foot' + L, parent: 'shin' + L, pos: J['foot' + L] }, { name: 'toe' + L, parent: 'foot' + L, pos: J['toe' + L] });
  for (const L of ['L', 'R']) {
    defs.push({ name: 'uarm' + L, parent: 'chest', pos: J['uarm' + L] }, { name: 'farm' + L, parent: 'uarm' + L, pos: J['farm' + L] }, { name: 'hand' + L, parent: 'farm' + L, pos: J['hand' + L] });
    FINGERS.forEach((f, i) => defs.push({ name: f + L, parent: 'hand' + L, pos: fingerBase(L, i) }));
  }
  defs.push(
    { name: 'jaw', parent: 'head', pos: J.jaw }, { name: 'mouthL', parent: 'head', pos: J.mouthL }, { name: 'mouthR', parent: 'head', pos: J.mouthR },
    { name: 'eyeL', parent: 'head', pos: J.eyeL }, { name: 'eyeR', parent: 'head', pos: J.eyeR },
    { name: 'lidUL', parent: 'head', pos: J.eyeL }, { name: 'lidLL', parent: 'head', pos: J.eyeL }, { name: 'lidUR', parent: 'head', pos: J.eyeR }, { name: 'lidLR', parent: 'head', pos: J.eyeR },
    { name: 'glintL', parent: 'head', pos: J.eyeL }, { name: 'glintR', parent: 'head', pos: J.eyeR },
    { name: 'browL', parent: 'head', pos: J.browL }, { name: 'browR', parent: 'head', pos: J.browR },
    { name: 'earringL', parent: 'head', pos: J.earringL }, { name: 'earringR', parent: 'head', pos: J.earringR },
    { name: 'hairL', parent: 'head', pos: J.hairL }, { name: 'hairR', parent: 'head', pos: J.hairR }, { name: 'hairB', parent: 'head', pos: J.hairB },
    { name: 'feather', parent: 'head', pos: J.feather },
    { name: 'garland', parent: 'chest', pos: J.garland }, { name: 'garland2', parent: 'garland', pos: J.garland2 },
    { name: 'pleat', parent: 'hips', pos: J.pleat }, { name: 'sashTail', parent: 'hips', pos: J.sashTail }, { name: 'uttTail', parent: 'chest', pos: P.uttariya === 'R' ? mx(J.uttTail) : J.uttTail },
    { name: 'flute', parent: 'hips', pos: [0, 0, 0] }, { name: 'butterL', parent: 'handL', pos: add3(J.handL, [-0.016, -0.034, 0.004]) }, { name: 'butterR', parent: 'handR', pos: add3(J.handR, [0.016, -0.034, 0.004]) }, { name: 'butterC', parent: 'head', pos: J.butterC }, { name: 'featherH', parent: 'handR', pos: J.featherH || J.handR },
  );
  const rig = new Rig(defs.map((d) => ({ ...d, pos: sc(d.pos) })));
  const geometry = S.toGeometry();
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.add(rig.root.bone);
  rig.root.bone.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(rig.bones));
  mesh.frustumCulled = false;
  mesh.userData.noSpeckCull = true; // skinned: the bind-pose bounds sit at the origin, not where the bones carry it
  mesh.castShadow = true;
  mesh.receiveShadow = false; // tiny curved forms: the valley-scale shadow maps only give them acne
  mesh.userData.skipDielectricSanitize = true;
  return {
    mesh, rig, geometry, tris: S.tris, k,
    // authoring landmarks (scaled, character space) used by the animation
    lm: {
      headCentre: sc(Hc), lips: sc(HP(fpMouth[0], fpMouth[1], fpMouth[2])), eyeL: sc(J.eyeL), hipW: J.thighL[0] * k,
      legLen: (J.thighL[1] - J.footL[1]) * k, ankleH: J.footL[1] * k, hipH: J.hips[1] * k, shoulderW: J.uarmL[0] * k,
      armLen: (J.uarmL[1] - J.handL[1]) * k, palm: 0.030 * k * (P.toddler ? 1.05 : 1),
      thighLen: Math.hypot(...sub3(J.shinL, J.thighL)) * k, shinLen: Math.hypot(...sub3(J.footL, J.shinL)) * k, seatH: (J.hips[1] - J.thighL[1] + 0.02) * k,
    },
  };
}
// finger-hole positions along the flute (bone space, metres before scaling) for the fingering animation
export const FLUTE_HOLES = [0.142, 0.163, 0.184, 0.214, 0.235, 0.256];
