// Shared 30-Bone Realistic Fair North Indian Avatar Kit for Bungalow Lake City.
// Powers BOTH everyday Normal Mode residents (life.js) and Diwali festive family members (diwali-avatars.js),
// plus opt-in clean fair North Indian facial refinement on Lake City's playable personas (never touching BP2).
//
// Architecture:
//   - 3 draw calls per sculpted 30-bone character (skin+eyes+3D blinking lashes, tailored garment, natural hair).
//   - Only 3 compiled GLSL programs shared across ALL 26 characters (zero mid-ride shader compiles!).
//   - Two crisp 512x512 face-only portrait atlases (feminine/youth & masculine — ~2.66 MB total VRAM) mapped onto
//     MakeHuman's exact face UV island (u in [0.74, 1.00], v in [0.28, 0.72]) with zero male stubble, feathered
//     eyebrows, delicate lips, soft rosy cheek warmth, and luminous fair warm North Indian complexions.
//   - True distance-coupled biomechanics (zero foot skating), contrapposto idle life, blinking, saccadic eye
//     tracking, natural seated posture, and exact 2-bone analytical arm IK for the interactive Chai Tapri vendor.

import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { LiveFace, aimAhead } from './live-face.js';
import { PeopleGait } from './people-gait.js';
import { AVATAR_META } from '../bungalow-live/avatar-asset.generated.js';
import { DIWALI_AVATARS_BIN_ZLIB_B64, DIWALI_AVATARS_META } from './diwali-avatars.generated.js';
import { chainCompile } from './pbr.js';

// Exact MakeHuman 30-bone indices & rest joint coordinates (Three.js Y-up, forward = -Z)
const BONE_INDEX = Object.fromEntries(AVATAR_META.bones.map((b, i) => [b.name, i]));
export const B = {
  HIPS: BONE_INDEX.hips, SPINE: BONE_INDEX.spine, SPINE1: BONE_INDEX.spine1, SPINE2: BONE_INDEX.spine2,
  NECK: BONE_INDEX.neck, HEAD: BONE_INDEX.head,
  CLAV_L: BONE_INDEX.clavL, UARM_L: BONE_INDEX.uarmL, FARM_L: BONE_INDEX.farmL, HAND_L: BONE_INDEX.handL,
  CLAV_R: BONE_INDEX.clavR, UARM_R: BONE_INDEX.uarmR, FARM_R: BONE_INDEX.farmR, HAND_R: BONE_INDEX.handR,
  THIGH_L: BONE_INDEX.thighL, SHIN_L: BONE_INDEX.shinL, FOOT_L: BONE_INDEX.footL,
  THIGH_R: BONE_INDEX.thighR, SHIN_R: BONE_INDEX.shinR, FOOT_R: BONE_INDEX.footR,
  EYE_L: BONE_INDEX.eyeL, EYE_R: BONE_INDEX.eyeR, LID_L: BONE_INDEX.lidL, LID_R: BONE_INDEX.lidR,
  GRIP_L: BONE_INDEX.gripL, MID_L: BONE_INDEX.midL, THUMB_L: BONE_INDEX.thumbL,
  GRIP_R: BONE_INDEX.gripR, MID_R: BONE_INDEX.midR, THUMB_R: BONE_INDEX.thumbR,
};
const BONE_POS = AVATAR_META.bones.map((b) => new THREE.Vector3(...b.pos));
const REST_HIP_Y = BONE_POS[B.HIPS].y;                 // 0.980 m
const REST_THIGH_LEN = BONE_POS[B.THIGH_L].y - BONE_POS[B.SHIN_L].y; // 0.4352 m
const REST_SHIN_LEN = BONE_POS[B.SHIN_L].y - BONE_POS[B.FOOT_L].y;   // 0.4368 m
const REST_LEG_LEN = REST_THIGH_LEN + REST_SHIN_LEN;                 // 0.8720 m
const REST_UARM_LEN = BONE_POS[B.UARM_L].y - BONE_POS[B.FARM_L].y;   // 0.2537 m
const REST_FARM_LEN = BONE_POS[B.FARM_L].y - BONE_POS[B.HAND_L].y;   // 0.2607 m
const PALM_DROP = 0.056; // hand wrist -> palm grip center along local -Y

// Exact MakeHuman finger knuckle hinge axes (index -> pinky, closing cleanly onto the palm; matches avatar.js!)
const LM = AVATAR_META.landmarks;
function makeKnuckleAxis(side) {
  const key = side < 0 ? 'L' : 'R';
  const ax = new THREE.Vector3(...LM['index' + key]).sub(new THREE.Vector3(...LM['pinky' + key])).normalize();
  if (new THREE.Vector3().crossVectors(ax, new THREE.Vector3(0, -1, 0)).x * -side < 0) ax.negate();
  return ax;
}
const KNUCKLE_AXIS_L = makeKnuckleAxis(-1);
const KNUCKLE_AXIS_R = makeKnuckleAxis(1);
function applyPersonGrip(bones, sideIdx, amount) {
  const isRight = sideIdx === 1;
  const axis = isRight ? KNUCKLE_AXIS_R : KNUCKLE_AXIS_L;
  const side = isRight ? 1 : -1;
  const grip = bones[isRight ? B.GRIP_R : B.GRIP_L];
  const mid = bones[isRight ? B.MID_R : B.MID_L];
  const thumb = bones[isRight ? B.THUMB_R : B.THUMB_L];
  const g = clamp(amount, -0.25, 1.0);
  // The hand is modelled half closed with the thumb standing out from the palm. At rest the fingers fall open into a soft
  // curl and the thumb lies down beside the forefinger; closing on something it comes round in opposition.
  const hold = smoothstep(0.2, 0.55, g), rest = 1 - hold, gt = Math.max(0, g);
  if (grip) grip.quaternion.setFromAxisAngle(axis, g * 1.05);
  if (mid) mid.quaternion.setFromAxisAngle(axis, g * 1.25);
  if (thumb) thumb.rotation.set(0.18 + 0.14 * gt, side * (0.28 + gt * 0.34), side * (-0.22 - gt * 0.12));
  restHand(grip, mid, thumb, axis, isRight, rest);
}
/** Lets a hand go, by `rest`: the fingers fall open from the mesh's half-closed shape, the thumb lies beside the forefinger. */
export function restHand(grip, mid, thumb, axis, isRight, rest) {
  if (!(rest > 0)) return;
  grip?.quaternion.multiply(_rq.setFromAxisAngle(axis, -0.44 * rest)); mid?.quaternion.multiply(_rq.setFromAxisAngle(axis, -0.28 * rest));
  thumb?.quaternion.slerp(isRight ? THUMB_REST_R : THUMB_REST_L, rest);
}
const _rq = new THREE.Quaternion();
const thumbRest = (s) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-0.57 * s, -0.51, -0.65).normalize(), new THREE.Vector3(-0.2 * s, -0.88, -0.42).normalize());
const THUMB_REST_L = thumbRest(-1), THUMB_REST_R = thumbRest(1);

/**
 * The hand's mesh has its four fingers standing apart and all bent alike. Swung in from the knuckles until the tips touch, each
 * a little more curled than the one before it, in the rest shape itself: every pose and grip has them so. Once per geometry.
 */
const TIP = 0.07;
export function settleFingers(geo) {
  if (!geo?.index || geo.userData.fingers) return Boolean(geo?.userData.fingers); geo.userData.fingers = true;
  const p = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, I = geo.index.array, G = ['getX', 'getY', 'getZ', 'getW'], n = p.count;
  for (const [side, grip, mid] of [[-1, B.GRIP_L, B.MID_L], [1, B.GRIP_R, B.MID_R]]) {
    const c = BONE_POS[grip], axis = side < 0 ? KNUCKLE_AXIS_L : KNUCKLE_AXIS_R, mw = new Float32Array(n), gw = new Float32Array(n), up = new Int32Array(n), key = new Map();
    for (let i = 0; i < n; i++) { up[i] = i; for (const g of G) { const b = si[g](i), w = sw[g](i); if (b === mid) mw[i] += w; else if (b === grip) gw[i] += w; } }
    const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, far = (i) => -side * (p.getX(i) - c.x) * 0.85 - (p.getY(i) - c.y) * 0.52;
    for (let i = 0; i < n; i++) if (mw[i] > 0.5) { const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`; if (key.has(k)) up[root(i)] = root(key.get(k)); else key.set(k, i); }
    for (let t = 0; t < I.length; t += 3) if (mw[I[t]] > 0.5 && mw[I[t + 1]] > 0.5 && mw[I[t + 2]] > 0.5) { up[root(I[t])] = root(I[t + 1]); up[root(I[t + 2])] = root(I[t + 1]); }
    // each finger's own line (z along the finger) and half its width; then how far each must swing to lie beside the middle one
    const sets = new Map(); for (let i = 0; i < n; i++) if (mw[i] > 0.5) { const r = root(i); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(i); }
    const F = [...sets.values()].sort((a, b) => b.length - a.length).slice(0, 4).map((L) => { let a = 0, b = 0, aa = 0, ab = 0; for (const i of L) { const s = far(i), z = p.getZ(i); a += s; b += z; aa += s * s; ab += s * z; } const k = (ab - a * b / L.length) / (aa - a * a / L.length || 1); const z0 = (b - k * a) / L.length; let h = 0; for (const i of L) h = Math.max(h, Math.abs(p.getZ(i) - z0 - k * far(i))); return { k, z: z0, n: L.length, h: h * 0.78, tip: z0 + k * TIP }; }).sort((a, b) => a.z - b.z);
    if (F.length < 4 || F[3].n < 12) continue;
    const want = [F[1].tip - F[1].h - F[0].h, F[1].tip, F[1].tip + F[1].h + F[2].h, F[1].tip + F[1].h + 2 * F[2].h + F[3].h]; F.forEach((f, j) => { f.swing = (want[j] - f.tip) / TIP; });
    const curl = [-0.1, 0, 0.07, 0.15], v = new THREE.Vector3(), of = new Map(); [...sets].forEach(([r, L]) => { let z = 0, s = 0; for (const i of L) { z += p.getZ(i); s += far(i); } z /= L.length; s /= L.length; of.set(r, F.reduce((q, f, j) => (Math.abs(f.z + f.k * s - z) < Math.abs(F[q].z + F[q].k * s - z) ? j : q), 0)); });
    for (let i = 0; i < n; i++) if (mw[i] + gw[i] > 0.02) {
      const s = far(i), z = p.getZ(i); if (s <= 0) continue;
      const j = mw[i] > 0.5 ? of.get(root(i)) : F.reduce((q, f, q2) => (Math.abs(f.z + f.k * s - z) < Math.abs(F[q].z + F[q].k * s - z) ? q2 : q), 0);
      v.set(p.getX(i), p.getY(i), z + F[j].swing * Math.min(s, TIP)).sub(c).applyAxisAngle(axis, curl[j] * smoothstep(0, 0.035, s)).add(c); p.setXYZ(i, v.x, v.y, v.z);
    }
  }
  p.needsUpdate = true; return true;
}

/** The kit's lips stand open by two millimetres onto an empty head: the inner edges are brought together. Once per geometry. */
export function closeLips(geo, boy) {
  const p = geo?.attributes.position, o = boy ? 0.001 : 0, L = 1.5964 - o; if (!p || geo.userData.lips) return; geo.userData.lips = true;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (Math.abs(x) < 0.0235 && Math.abs(y - L) < 0.0026 && p.getZ(i) < -0.13 && p.getZ(i) > -0.1606 + 22 * x * x - o * 4) p.setY(i, L - (y - L) * 0.15); }
  p.needsUpdate = true;
}

// Exact MakeHuman face UV bounding rectangle (verified on skin.skin vertices & AVATAR_ALBEDO_URI)
export const FACE_UV_BOX = { u0: 0.74, u1: 1.00, v0: 0.28, v1: 0.72, vMid: 0.4835 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && document.createElement) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  return null;
}

// ============================================================================
// 1. UNPACK QUANTIZED BLENDER 30-BONE MESHES (cached module-wide!)
// ============================================================================
let _cachedGeos = null;
export function loadPeopleAssets() {
  if (_cachedGeos) return _cachedGeos;
  const binStr = typeof atob === 'function'
    ? atob(DIWALI_AVATARS_BIN_ZLIB_B64)
    : Buffer.from(DIWALI_AVATARS_BIN_ZLIB_B64, 'base64').toString('binary');
  const packed = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) packed[i] = binStr.charCodeAt(i);
  const raw = unzlibSync(packed);
  const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);

  const geos = {};
  for (const m of DIWALI_AVATARS_META.meshes) {
    const g = new THREE.BufferGeometry();
    const n = m.vcount;
    const pq = new Uint16Array(ab, m.pos, n * 3);
    const pos = new Float32Array(n * 3);
    const [mx, my, mz] = m.min;
    const [sx, sy, sz] = m.size;
    for (let i = 0; i < n; i++) {
      pos[i * 3]     = mx + (pq[i * 3] / 65535) * sx;
      pos[i * 3 + 1] = my + (pq[i * 3 + 1] / 65535) * sy;
      pos[i * 3 + 2] = mz + (pq[i * 3 + 2] / 65535) * sz;
    }
    const n8 = new Int8Array(ab, m.nrm, n * 4);
    const nrm8 = new Int8Array(n * 3);
    for (let i = 0; i < n; i++) {
      nrm8[i * 3]     = n8[i * 4];
      nrm8[i * 3 + 1] = n8[i * 4 + 1];
      nrm8[i * 3 + 2] = n8[i * 4 + 2];
    }
    const uq = new Uint16Array(ab, m.uv, n * 2);
    const uv16 = new Uint16Array(uq);

    const c4 = new Uint8Array(ab, m.col, n * 4);
    const col8 = new Uint8Array(n * 3);
    const isHair = m.name.startsWith('hair_');
    for (let i = 0; i < n; i++) {
      let r = c4[i * 4] / 255;
      let g_c = c4[i * 4 + 1] / 255;
      let b_c = c4[i * 4 + 2] / 255;
      if (isHair) {
        // Keep hair & pearl/gold accents strictly within calibrated linear dielectric [0.04, 0.82]
        const lum = 0.2126 * r + 0.7152 * g_c + 0.0722 * b_c;
        if (lum < 0.052) { r = Math.max(r, 0.068); g_c = Math.max(g_c, 0.052); b_c = Math.max(b_c, 0.044); }
        if (lum > 0.82) { const sc = 0.82 / lum; r *= sc; g_c *= sc; b_c *= sc; }
      }
      col8[i * 3]     = Math.round(clamp(r, 0, 1) * 255);
      col8[i * 3 + 1] = Math.round(clamp(g_c, 0, 1) * 255);
      col8[i * 3 + 2] = Math.round(clamp(b_c, 0, 1) * 255);
    }
    const si = new Uint8Array(new Uint8Array(ab, m.skinIndex, n * 4));
    const sw8 = new Uint8Array(new Uint8Array(ab, m.skinWeight, n * 4));
    const idx = m.indexType === 'u16'
      ? new Uint16Array(ab, m.index, m.icount)
      : new Uint32Array(ab, m.index, m.icount);

    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Int8BufferAttribute(nrm8, 3, true));
    g.setAttribute('uv', new THREE.Uint16BufferAttribute(uv16, 2, true));
    // Hair keeps vertexColors RGB; skin & garment store zone masks in aPartMask so dielectric vertex-color audits stay 100% clean!
    g.setAttribute(isHair ? 'color' : 'aPartMask', new THREE.Uint8BufferAttribute(col8, 3, true));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(sw8, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (m.name.startsWith('skin_')) { settleFingers(g); closeLips(g, m.name === 'skin_boy'); }
    if (isHair) g.setAttribute('aRim', new THREE.BufferAttribute(rimDistance(pos, idx), 1, true));
    g.computeBoundingSphere();
    geos[m.name] = g;
  }
  _cachedGeos = geos;
  return geos;
}

/** How far each hair vertex is from the open rim of its cap: 0 on the hairline, 1 (255) from 28 mm inwards. */
function rimDistance(pos, idx) {
  const n = pos.length / 3, ids = new Map(), id = new Int32Array(n), sides = new Map(), rim = [], out = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos[i * 3] * 5000)},${Math.round(pos[i * 3 + 1] * 5000)},${Math.round(pos[i * 3 + 2] * 5000)}`; if (!ids.has(k)) ids.set(k, i); id[i] = ids.get(k); }
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = id[idx[t + k]], b = id[idx[t + (k + 1) % 3]]; if (a !== b) { const e = a < b ? a * 65536 + b : b * 65536 + a; sides.set(e, (sides.get(e) || 0) + 1); } }
  // (the pole of the cap, at the crown, is open by a few millimetres too: no hairline there)
  for (const [e, c] of sides) if (c === 1 && pos[Math.floor(e / 65536) * 3 + 1] < 1.77) rim.push(Math.floor(e / 65536));
  for (let i = 0; i < n; i++) { let d = 0.028 * 0.028; for (const r of rim) d = Math.min(d, (pos[i * 3] - pos[r * 3]) ** 2 + (pos[i * 3 + 1] - pos[r * 3 + 1]) ** 2 + (pos[i * 3 + 2] - pos[r * 3 + 2]) ** 2); out[i] = Math.round(255 * Math.sqrt(d) / 0.028); }
  return out;
}

// ============================================================================
// 2. HIGH-CRAFT 512x512 FAIR NORTH INDIAN PORTRAIT FACE & EYE TEXTURES
// ============================================================================
function uvToCanvas(u, v, S) {
  const fu = (u - FACE_UV_BOX.u0) / (FACE_UV_BOX.u1 - FACE_UV_BOX.u0);
  const fv = (v - FACE_UV_BOX.v0) / (FACE_UV_BOX.v1 - FACE_UV_BOX.v0);
  return [fu * S, (1.0 - fv) * S];
}

// Generates a razor-crisp 512x512 face-only portrait texture mapped onto MakeHuman's exact face UV box.
// Eliminates AVATAR_ALBEDO_URI's grey male beard stubble & solid black bar eyebrows completely!
export function createNorthIndianFaceTexture(kind = 'feminine_youth') {
  const S = 512;
  const c = makeCanvas(S, S);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const isFem = kind === 'feminine_youth';
  const px = (u, v) => uvToCanvas(u, v, S);

  // 1. Clean luminous fair warm North Indian base tone (matches body albedo edge seamlessly!)
  ctx.fillStyle = isFem ? '#f3d8c3' : '#eed0b9';
  ctx.fillRect(0, 0, S, S);

  // Subtle natural skin tonal warmth variation (forehead/nose/cheekbone luminosity + gentle jaw warmth)
  let seed = isFem ? 419 : 733;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // Soft natural facial sculptural shading (ambient micro-occlusion & cheekbone highlight)
  const addRad = (u, v, rxU, ryV, col0, col1) => {
    const [cx, cy] = px(u, v);
    const rx = (rxU / 0.26) * S;
    const ry = (ryV / 0.44) * S;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(1, rx));
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, col0);
    g.addColorStop(1, col1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const vm = FACE_UV_BOX.vMid; // 0.4835

  // Soft luminous T-zone (forehead center, nose bridge, cupid's bow, chin center)
  addRad(0.798, vm, 0.028, 0.048, 'rgba(255,246,236,0.34)', 'rgba(255,246,236,0)');
  addRad(0.855, vm, 0.026, 0.012, 'rgba(255,244,232,0.36)', 'rgba(255,244,232,0)');
  addRad(0.935, vm, 0.018, 0.022, 'rgba(255,242,230,0.22)', 'rgba(255,242,230,0)');

  // Soft healthy warm peachy-rose cheek glow (fresh fair North Indian complexion!)
  for (const sgn of [-1, 1]) {
    addRad(0.866, vm + sgn * 0.046, 0.028, 0.032,
      isFem ? 'rgba(234,150,136,0.22)' : 'rgba(220,148,130,0.12)',
      'rgba(234,150,136,0)');
    // Soft warm under-cheekbone sculptural shading (gentle handsome/graceful depth — never hollow or grey!)
    addRad(0.892, vm + sgn * 0.072, 0.028, 0.030,
      isFem ? 'rgba(186,136,114,0.09)' : 'rgba(172,126,104,0.14)',
      'rgba(172,126,104,0)');
    // Delicate upper-eye socket natural warm depth (NEVER dark raccoon rings!)
    addRad(0.834, vm + sgn * 0.034, 0.014, 0.022,
      isFem ? 'rgba(182,134,118,0.16)' : 'rgba(174,130,110,0.14)',
      'rgba(182,134,118,0)');
    // Gentle under-eye brighten (eliminates tired shadows!)
    addRad(0.851, vm + sgn * 0.035, 0.012, 0.022, 'rgba(255,242,230,0.26)', 'rgba(255,242,230,0)');
    // Subtle nose-bridge side contour for clean straight North Indian nose definition
    addRad(0.852, vm + sgn * 0.015, 0.020, 0.008, 'rgba(178,132,110,0.15)', 'rgba(178,132,110,0)');
  }

  // Soft natural warm-umber nostrils & philtrum shadow (replaces harsh black blobs!)
  addRad(0.883, vm, 0.006, 0.006, 'rgba(186,136,114,0.15)', 'rgba(186,136,114,0)');
  for (const sgn of [-1, 1]) {
    addRad(0.8785, vm + sgn * 0.0072, 0.0038, 0.0042, 'rgba(96,58,46,0.58)', 'rgba(124,82,66,0)');
  }
  // Soft subtle warm under-lower-lip chin crease shadow
  addRad(0.923, vm, 0.008, 0.018, 'rgba(176,126,106,0.18)', 'rgba(176,126,106,0)');

  // 2. Refined Friendly Feathered Natural Eyebrows (u increases DOWNWARD: uInner < uTail gives warm open calm brow!)
  for (const sgn of [-1, 1]) {
    const vInner = vm + sgn * 0.0155;
    const vArch  = vm + sgn * 0.043;
    const vTail  = vm + sgn * 0.059;
    const uInner = isFem ? 0.8152 : 0.8158;
    const uArch  = isFem ? 0.8110 : 0.8132;
    const uTail  = isFem ? 0.8178 : 0.8180;

    // Soft underlying brow tint bed so individual hairs sit naturally in skin
    ctx.save();
    ctx.strokeStyle = isFem ? 'rgba(64,42,32,0.24)' : 'rgba(56,38,28,0.32)';
    ctx.lineCap = 'round';
    ctx.lineWidth = isFem ? 4.2 : 6.2;
    ctx.beginPath();
    const p0 = px(uInner, vInner), p1 = px(uArch, vArch), p2 = px(uTail, vTail);
    ctx.moveTo(p0[0], p0[1]);
    ctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]);
    ctx.stroke();

    // 74 crisp individual feathered eyebrow hairs!
    const nHairs = isFem ? 68 : 80;
    for (let h = 0; h < nHairs; h++) {
      const t = h / (nHairs - 1);
      const omt = 1 - t;
      const hu = omt * omt * uInner + 2 * omt * t * uArch + t * t * uTail;
      const hv = omt * omt * vInner + 2 * omt * t * vArch + t * t * vTail;
      const taper = smoothstep(0.0, 0.18, t) * (1 - smoothstep(0.74, 1.0, t) * 0.74);
      const thicknessU = (isFem ? 0.0020 : 0.0032) * taper;
      const ju = (rnd() - 0.5) * thicknessU;
      const [x0, y0] = px(hu + ju + 0.0010, hv);
      const [x1, y1] = px(hu + ju - 0.0019 * taper, hv + sgn * 0.0044);
      const alpha = (isFem ? 0.34 : 0.44) * taper * (0.7 + rnd() * 0.3);
      ctx.strokeStyle = `rgba(${42 + Math.floor(rnd() * 18)},${28 + Math.floor(rnd() * 14)},${21 + Math.floor(rnd() * 11)},${alpha.toFixed(3)})`;
      ctx.lineWidth = isFem ? (0.75 + rnd() * 0.55) : (0.95 + rnd() * 0.75);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Soft Natural Eyelid Crease, Subtle Upper Lash-Line & Warm Pink Tear-Duct Corner
  for (const sgn of [-1, 1]) {
    // Delicate natural upper lash root (NEVER heavy thick raccoon eyeliner!)
    const [lx0, ly0] = px(0.838, vm + sgn * 0.017);
    const [lx1, ly1] = px(0.8315, vm + sgn * 0.034);
    const [lx2, ly2] = px(0.837, vm + sgn * 0.052);
    ctx.save();
    ctx.strokeStyle = isFem ? 'rgba(42,28,22,0.48)' : 'rgba(54,36,28,0.30)';
    ctx.lineCap = 'round';
    ctx.lineWidth = isFem ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(lx0, ly0);
    ctx.quadraticCurveTo(lx1, ly1, lx2, ly2);
    ctx.stroke();

    // Soft upper eyelid crease fold above lashes
    const [cx0, cy0] = px(0.831, vm + sgn * 0.018);
    const [cx1, cy1] = px(0.8248, vm + sgn * 0.034);
    const [cx2, cy2] = px(0.830, vm + sgn * 0.051);
    ctx.strokeStyle = isFem ? 'rgba(160,112,96,0.30)' : 'rgba(154,110,92,0.26)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx0, cy0);
    ctx.quadraticCurveTo(cx1, cy1, cx2, cy2);
    ctx.stroke();

    // Soft warm inner eye tear-duct tint
    addRad(0.839, vm + sgn * 0.016, 0.0038, 0.0042, 'rgba(222,148,142,0.36)', 'rgba(222,148,142,0)');
    ctx.restore();
  }

  // 4. Sculpted Natural Lips with Defined Cupid's Bow & Subtle Pleasant Relaxed Smile
  {
    const [lcx, lcy] = px(0.9040, vm);
    ctx.save();
    const lipGrad = ctx.createLinearGradient(px(0.890, vm)[0], lcy, px(0.920, vm)[0], lcy);
    if (isFem) {
      lipGrad.addColorStop(0.0, '#d2807e');
      lipGrad.addColorStop(0.45, '#c67072');
      lipGrad.addColorStop(0.55, '#cf7a7b');
      lipGrad.addColorStop(1.0, '#de9490');
    } else {
      lipGrad.addColorStop(0.0, '#cf9484');
      lipGrad.addColorStop(0.45, '#c48779');
      lipGrad.addColorStop(0.55, '#ce9284');
      lipGrad.addColorStop(1.0, '#daa697');
    }
    ctx.fillStyle = lipGrad;
    ctx.globalAlpha = isFem ? 0.78 : 0.64;
    ctx.beginPath();
    // Corners slightly raised (u=0.9006 vs center 0.9040) for a warm, friendly, serene natural expression!
    const [pLeftX, pLeftY] = px(0.9006, vm + 0.0235);
    const [pRightX, pRightY] = px(0.9006, vm - 0.0235);
    const [pCupidLX, pCupidLY] = px(0.8925, vm + 0.0075);
    const [pCupidCX, pCupidCY] = px(0.8955, vm);
    const [pCupidRX, pCupidRY] = px(0.8925, vm - 0.0075);
    const [pBotLX, pBotLY] = px(0.9162, vm + 0.0105);
    const [pBotRX, pBotRY] = px(0.9162, vm - 0.0105);
    ctx.moveTo(pLeftX, pLeftY);
    ctx.quadraticCurveTo(pCupidLX, pCupidLY, pCupidCX, pCupidCY);
    ctx.quadraticCurveTo(pCupidRX, pCupidRY, pRightX, pRightY);
    ctx.bezierCurveTo(pBotRX, pBotRY, pBotLX, pBotLY, pLeftX, pLeftY);
    ctx.closePath();
    ctx.fill();

    // Soft natural lip-part shadow curve (gentle serene smile!)
    ctx.globalAlpha = 1.0;
    ctx.strokeStyle = isFem ? 'rgba(116,56,56,0.44)' : 'rgba(118,68,58,0.38)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pLeftX, pLeftY);
    ctx.quadraticCurveTo(lcx, lcy, pRightX, pRightY);
    ctx.stroke();

    // Subtle soft lower-lip moisture highlight
    addRad(0.910, vm, 0.0045, 0.011, 'rgba(255,232,228,0.28)', 'rgba(255,232,228,0)');
    ctx.restore();
  }

  // 5. Ultra-fine organic skin micro-variation (ZERO coarse beard stubble!)
  const id = ctx.getImageData(0, 0, S, S);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 4.5;
    d[i]     = clamp(d[i] + n, 0, 255);
    d[i + 1] = clamp(d[i + 1] + n * 0.9, 0, 255);
    d[i + 2] = clamp(d[i + 2] + n * 0.85, 0, 255);
  }
  ctx.putImageData(id, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Expressive warm North Indian chestnut-brown / rich hazel eye texture (256x256, shared across all characters!)
export function createNorthIndianEyeTexture() {
  const S = 256;
  const c = makeCanvas(S, S);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const cx = S / 2, cy = S / 2;

  // Clean bright luminous sclera with delicate natural outer shading
  const sc = ctx.createRadialGradient(cx, cy, S * 0.14, cx, cy, S * 0.50);
  sc.addColorStop(0, '#faf8f5');
  sc.addColorStop(0.60, '#f0ece6');
  sc.addColorStop(1, '#d6c1b9');
  ctx.fillStyle = sc;
  ctx.fillRect(0, 0, S, S);

  const R = S * 0.278;
  // Deep lustrous North Indian dark chestnut-amber iris gradient
  const ig = ctx.createRadialGradient(cx, cy, R * 0.22, cx, cy, R);
  ig.addColorStop(0.00, '#784826');
  ig.addColorStop(0.45, '#4b2a14');
  ig.addColorStop(0.84, '#29150b');
  ig.addColorStop(1.00, '#140b07');
  ctx.fillStyle = ig;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

  let seed = 317;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 200; i++) {
    const a = rnd() * Math.PI * 2;
    const r0 = R * (0.34 + rnd() * 0.12), r1 = R * (0.72 + rnd() * 0.24);
    ctx.strokeStyle = rnd() > 0.35
      ? `rgba(182,124,66,${(0.12 + rnd() * 0.24).toFixed(3)})`
      : `rgba(16,8,4,${(0.16 + rnd() * 0.22).toFixed(3)})`;
    ctx.lineWidth = 0.8 + rnd() * 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a + (rnd() - 0.5) * 0.05) * r1, cy + Math.sin(a + (rnd() - 0.5) * 0.05) * r1);
    ctx.stroke();
  }
  // Subtle dark limbal ring + upper eyelid cast shadow across top of iris
  const lg = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.07);
  lg.addColorStop(0, 'rgba(0,0,0,0)');
  lg.addColorStop(0.55, 'rgba(18,12,10,0.62)');
  lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(cx, cy, R * 1.07, 0, Math.PI * 2); ctx.fill();

  const sh = ctx.createLinearGradient(0, cy - R * 1.15, 0, cy - R * 0.08);
  sh.addColorStop(0, 'rgba(22,14,12,0.44)');
  sh.addColorStop(1, 'rgba(22,14,12,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(cx - R * 1.5, cy - R * 1.5, R * 3.0, R * 1.5);

  // Crisp deep pupil
  ctx.fillStyle = '#050406';
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.35, 0, Math.PI * 2); ctx.fill();

  // Dual luminous wet corneal catchlights (gives eyes instant life & warmth!)
  ctx.fillStyle = 'rgba(255,252,246,0.96)';
  ctx.beginPath(); ctx.ellipse(cx + R * 0.33, cy - R * 0.34, R * 0.14, R * 0.10, -0.45, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,236,0.42)';
  ctx.beginPath(); ctx.ellipse(cx - R * 0.28, cy + R * 0.32, R * 0.075, R * 0.055, 0.35, 0, Math.PI * 2); ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

let _sharedTextures = null;
export function getSharedPeopleTextures(heroAvatar) {
  if (!_sharedTextures) {
    _sharedTextures = {
      faceFemYouth: createNorthIndianFaceTexture('feminine_youth'),
      faceMale: createNorthIndianFaceTexture('masculine'),
      eyeMap: createNorthIndianEyeTexture(),
    };
  }
  const hMat = heroAvatar?.skinMesh?.material || null;
  return {
    ..._sharedTextures,
    heroAlbedo: hMat?.map || null,
    heroRough: hMat?.roughnessMap || null,
    heroPore: hMat?.normalMap || null,
  };
}

// ============================================================================
// 3. OPT-IN LAKE CITY PLAYABLE AVATAR FACE POLISH (zero impact on BP2!)
// ============================================================================
// Skin lets light through: past the terminator it fades over some centimetres, red last. (Same term as the dream residents'.)
export const SKIN_LIGHTS = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );', `{
		vec3 lcW = vec3( 0.42, 0.27, 0.21 );
		vec3 lcIrr = clamp( ( vec3( dot( geometryNormal, directLight.direction ) ) + lcW ) / ( 1.0 + lcW ), 0.0, 1.0 ) * directLight.color;
		reflectedLight.directDiffuse += lcIrr * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );
	}`);
// Living colour on the kit's head (rest space, front -z): warmth over cheeks, nose and ears, a little oil on brow and nose.
export const SKIN_TONE_GLSL = /* glsl */`
vec2 lcSkinTone(vec3 p) {
  float ax = abs(p.x), fr = smoothstep(0.07, 0.115, -p.z);
  float warm = (exp(-pow((ax - 0.046) / 0.021, 2.0) - pow((p.y - 1.632) / 0.017, 2.0)) * 0.8 + exp(-pow(ax / 0.012, 2.0) - pow((p.y - 1.629) / 0.011, 2.0)) * 0.65) * fr
    + exp(-pow((ax - 0.086) / 0.012, 2.0) - pow((p.y - 1.64) / 0.026, 2.0)) * 0.6 + smoothstep(0.93, 0.85, p.y) * smoothstep(0.15, 0.17, ax) * 0.45;
  float oil = (exp(-pow(ax / 0.032, 2.0) - pow((p.y - 1.705) / 0.024, 2.0)) + exp(-pow(ax / 0.009, 2.0) - pow((p.y - 1.642) / 0.017, 2.0)) + 0.8 * exp(-pow(ax / 0.015, 2.0) - pow((p.y - 1.6025) / 0.004, 2.0))) * fr;
  return clamp(vec2(warm, oil), 0.0, 1.0);
}`;

const NOISE_GLSL = /* glsl */`float lcHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lcNoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lcHash(i), lcHash(i + vec3(1,0,0)), f.x), mix(lcHash(i + vec3(0,1,0)), lcHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(lcHash(i + vec3(0,0,1)), lcHash(i + vec3(1,0,1)), f.x), mix(lcHash(i + vec3(0,1,1)), lcHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

/** Cloth at rest, as a height field in the garment's rest space, and the bump that shades it (hero avatars and kit garments). */
export const DRAPE_GLSL = /* glsl */`${NOISE_GLSL}// how the cloth hangs when nothing bends it (0..1 height): x is the torso and sleeves, legs below
float lcDrape(vec3 p) {
  float n1 = lcNoise(p * 6.0) - 0.5, n2 = lcNoise(p * 10.0 + 7.3);
  float hang = 0.5 + 0.5 * sin(p.x * 78.0 + p.z * 34.0 + n1 * 11.0 + p.y * 5.0);
  float slant = 0.5 + 0.5 * sin((sqrt(p.x * p.x + 0.0009) * 0.8 + p.y * 0.62) * 92.0 + n1 * 8.0);
  float ring = 0.5 + 0.5 * sin(p.y * 142.0 + p.x * 16.0 + n1 * 12.0);
  float torso = smoothstep(0.90, 0.94, p.y);
  float t = hang * (0.35 + 0.65 * smoothstep(1.34, 1.1, p.y)) * smoothstep(1.47, 1.36, p.y) * 0.75
    + slant * smoothstep(0.04, 0.12, abs(p.x)) * smoothstep(1.12, 1.24, p.y) * smoothstep(1.45, 1.36, p.y) * 0.6 + ring * exp(-pow((p.y - 1.0) / 0.05, 2.0)) * 0.55;
  float leg = hang * 0.35 + ring * (smoothstep(0.3, 0.13, p.y) + 0.5 * exp(-pow((p.y - 0.52) / 0.07, 2.0))) * 0.6;
  return mix(leg, t, torso) * (0.25 + 0.85 * n2);
}
vec3 lcPerturb(vec3 n, vec3 sx, vec3 sy, vec2 slope, float faceDir) {
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * faceDir;
  return normalize(abs(det) * n - sign(det) * (slope.x * r1 + slope.y * r2));
}`;

export function patchHeroAvatarNorthIndianFace(heroAvatar, { skinTint = '#fae2cd', groomShadow = 0.0 } = {}) {
  const mat = heroAvatar?.skinMesh?.material;
  if (!mat || mat.userData?.__lcNorthIndianFace) return false;
  const tex = getSharedPeopleTextures(heroAvatar);
  mat.userData = { ...(mat.userData || {}), __lcNorthIndianFace: true };
  // Keep mat.map = AVATAR_ALBEDO_URI untouched so compressed-textures.js BC7 adoption works identically!
  mat.color.set(skinTint);
  mat.sheen = 0.16;
  mat.sheenRoughness = 0.50;
  mat.sheenColor = new THREE.Color('#e8b8a0');
  mat.specularIntensity = 0.44;
  mat.normalScale?.set(0.32, 0.32);
  const uFaceMap = { value: tex.faceMale };
  const uGroom = { value: groomShadow };
  chainCompile(mat, 'vlc-hero-ni-face-v3', (shader) => {
    shader.uniforms.uLcFaceMap = uFaceMap;
    shader.uniforms.uLcGroom = uGroom;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lcRoots;\nvarying vec2 vLcSkinUv;\nvarying vec4 vLcP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vLcSkinUv = uv; vLcP = vec4(position, lcRoots);
{
  // under the shirt's collar the skin draws in: leaning over handlebars it came through the cloth round the neck
  float lcLine = 1.549 - 0.04 * clamp((-0.016 - position.z) / 0.081, 0.0, 1.3) - 0.018 * clamp((position.z + 0.016) / 0.046, 0.0, 1.5);
  transformed -= normal * 0.016 * smoothstep(0.004, 0.024, lcLine - position.y) * smoothstep(1.2, 1.3, position.y) * smoothstep(0.2, 0.15, abs(position.x));
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uLcFaceMap;\nuniform float uLcGroom;\nvarying vec2 vLcSkinUv;\nvarying vec4 vLcP;\nvec2 lcTone = vec2(0.0);\n' + NOISE_GLSL + SKIN_TONE_GLSL)
      .replace('#include <lights_physical_pars_fragment>', SKIN_LIGHTS)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - 0.14 * lcTone.y, 0.3, 1.0);')
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  // Smoothly replace raw male stubble face region on MakeHuman UV box with crisp clean fair North Indian portrait!
  vec2 fuv = vec2((vLcSkinUv.x - 0.74) / 0.26, (vLcSkinUv.y - 0.28) / 0.44);
  float mU = smoothstep(0.02, 0.13, fuv.x) * (1.0 - smoothstep(0.89, 0.99, fuv.x));
  float mV = smoothstep(0.05, 0.17, fuv.y) * (1.0 - smoothstep(0.83, 0.95, fuv.y));
  // (it ends along the jaw's shadow line: across the neck the map's square border showed as a panel)
  float fMask = mU * mV * smoothstep(-0.012, 0.014, vLcP.y - 1.546 - 0.3 * (vLcP.z + 0.13));
  if (fMask > 0.001) {
    vec3 faceCol = texture2D(uLcFaceMap, clamp(fuv, 0.002, 0.998)).rgb;
    // Match hero mat.color tint seamlessly with body skin
    vec3 bodyNorm = diffuseColor.rgb;
    vec3 faceTinted = faceCol * diffuse;
    // Ultra-subtle clean groomed jawline warmth if requested (zero noisy speckle!)
    float jawM = smoothstep(0.62, 0.80, fuv.x) * (1.0 - smoothstep(0.86, 0.95, fuv.x)) * (1.0 - smoothstep(0.18, 0.38, abs(fuv.y - 0.4625)));
    faceTinted *= (1.0 - uLcGroom * 0.09 * jawM);
    // the photograph's own fine detail (creases, pores, the lids' folds) over the clean portrait, never its broad stubble tone
    vec3 lcFine = clamp(texture2D(map, vMapUv).rgb / max(texture2D(map, vMapUv, 4.0).rgb, vec3(0.04)), vec3(0.76), vec3(1.16));
    faceTinted *= mix(vec3(1.0), lcFine, 0.6 * (1.0 - 0.75 * jawM));
    diffuseColor.rgb = mix(bodyNorm * vec3(1.03, 1.02, 1.01), faceTinted, fMask);
  } else {
    diffuseColor.rgb *= vec3(1.03, 1.02, 1.01);
  }
  // the neck takes the jaw's own tone: the body map meets the portrait there in patches of another skin
  float lcNeck = smoothstep(1.46, 1.5, vLcP.y) * (1.0 - fMask);
  if (lcNeck > 0.001) diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uLcFaceMap, vec2(0.84, 0.46), 4.0).rgb * diffuse * vec3(0.985, 0.95, 0.93) * (0.97 + 0.06 * lcNoise(vLcP.xyz * 60.0)), lcNeck * 0.86);
  lcTone = lcSkinTone(vLcP.xyz);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.85, 0.82), lcTone.x * 0.6);
  if (vLcP.w > 0.004) {
    float lcR = lcNoise(vLcP.xyz * 900.0), lcL = lcNoise(vLcP.xyz * vec3(160.0, 60.0, 160.0));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.33, 0.28), smoothstep(0.03, 0.6, vLcP.w + (lcR - 0.5) * 0.24 + (lcL - 0.5) * 0.2) * (0.6 + 0.4 * lcR));
  }
}
#endif`);
  });
  mat.needsUpdate = true;
  return true;
}

// ============================================================================
// 4. SHARED 3-PROGRAM SKIN, GARMENT & HAIR MATERIALS (shadowSide: BackSide!)
// ============================================================================
export function createPeopleSkinMaterial(heroAvatar, {
  skinTint = '#f8e0ca',
  faceKind = 'feminine_youth',
  groomShadow = 0.0,
  rosyBoost = 0.12,
} = {}) {
  const tex = getSharedPeopleTextures(heroAvatar);
  const faceTex = faceKind === 'masculine' ? tex.faceMale : tex.faceFemYouth;
  // Exact linear match to uFaceMap outer edge -> 0% neck seam AND avoids uploading hero's 2K RGBA8 texture at boot!
  const bodyBase = new THREE.Color(faceKind === 'masculine' ? '#eed0b9' : '#f3d8c3');
  const tintCol = new THREE.Color(skinTint);

  const mat = new THREE.MeshPhysicalMaterial({
    color: '#c8a88e',
    roughness: 0.50,
    metalness: 0.0,
    sheen: 0.36,
    sheenRoughness: 0.50,
    sheenColor: new THREE.Color('#f4a68c'),
    specularIntensity: 0.46,
    shadowSide: THREE.BackSide,
  });

  const uniforms = {
    uSkinTint: { value: tintCol },
    uBodyBase: { value: bodyBase },
    uFaceMap: { value: faceTex },
    uEyeMap: { value: tex.eyeMap },
    uHasFaceMap: { value: faceTex ? 1.0 : 0.0 },
    uHasEyeMap: { value: tex.eyeMap ? 1.0 : 0.0 },
    uGroomShadow: { value: groomShadow },
    uRosyBoost: { value: rosyBoost },
  };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aPartMask;\nvarying vec2 vPkUv;\nvarying vec3 vPkPart;\nvarying vec3 vPkPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPkUv = uv;\nvPkPart = aPartMask;\nvPkPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSkinTint;
uniform vec3 uBodyBase;
uniform sampler2D uFaceMap;
uniform sampler2D uEyeMap;
uniform float uHasFaceMap;
uniform float uHasEyeMap;
uniform float uGroomShadow;
uniform float uRosyBoost;
varying vec2 vPkUv;
varying vec3 vPkPart;
varying vec3 vPkPos;
${NOISE_GLSL}${SKIN_TONE_GLSL}`)
      .replace('#include <lights_physical_pars_fragment>', SKIN_LIGHTS)
      .replace('#include <map_fragment>', `{
  float isEye  = step(0.5, vPkPart.g);
  float isLash = step(0.5, vPkPart.b);
  if (isEye > 0.5) {
    // (as the playable avatar's: the iris at its natural size, lit from below, the white in the lids' shade)
    vec2 e = vPkUv - 0.5; float r = length(e), iris = 1.0 - smoothstep(0.195, 0.215, r);
    vec3 eCol = uHasEyeMap > 0.5 ? texture2D(uEyeMap, 0.5 + e * mix(1.3, 1.0, smoothstep(0.21, 0.45, r))).rgb : vec3(0.86, 0.84, 0.80);
    diffuseColor.rgb = eCol * mix(mix(vec3(0.84, 0.82, 0.8), vec3(0.55, 0.42, 0.38), smoothstep(0.26, 0.46, r)), vec3(0.95 + 0.75 * smoothstep(0.06, -0.16, e.y)), iris);
  } else if (isLash > 0.5) {
    // lashes are hairs, not a band: thinning out to their tips (the lower ones too fine to see)
    if (vPkUv.y > 0.955 || lcNoise(vec3(vPkPos.x * 1700.0, vPkPos.y * 160.0, 5.0)) < smoothstep(0.933, 0.944, vPkUv.y) * (uRosyBoost < 0.1 ? 0.8 : 0.56)) discard;
    diffuseColor.rgb = vec3(0.045, 0.031, 0.025);
  } else {
    // Seamless fair warm base matching uFaceMap boundary bit-for-bit (zero neck seam & zero 2K boot texture upload!)
    vec3 bodyCol = uBodyBase;
    if (uHasFaceMap > 0.5) {
      vec2 fuv = vec2((vPkUv.x - 0.74) / 0.26, (vPkUv.y - 0.28) / 0.44);
      float mU = smoothstep(0.01, 0.12, fuv.x) * (1.0 - smoothstep(0.88, 0.99, fuv.x));
      float mV = smoothstep(0.04, 0.16, fuv.y) * (1.0 - smoothstep(0.84, 0.96, fuv.y));
      float fMask = mU * mV;
      if (fMask > 0.001) {
        vec3 faceCol = texture2D(uFaceMap, clamp(fuv, 0.002, 0.998)).rgb;
        faceCol.r = min(0.95, faceCol.r * (1.0 + uRosyBoost * 0.04));
        float jawM = smoothstep(0.62, 0.80, fuv.x) * (1.0 - smoothstep(0.87, 0.96, fuv.x)) * (1.0 - smoothstep(0.18, 0.38, abs(fuv.y - 0.4625)));
        faceCol *= (1.0 - uGroomShadow * 0.085 * jawM);
        bodyCol = mix(bodyCol, faceCol, fMask);
      }
    }
    // a face with blood in it: warmth and mottling, lips, lids and brows drawn at their own places (rest space, front -z)
    vec3 p = vPkPos; float ax = abs(p.x), front = smoothstep(-0.085, -0.11, p.z), foot = max(fwidth(p.x), fwidth(p.y));
    vec2 tone = lcSkinTone(p); float mott = lcNoise(p * 70.0) * 0.6 + lcNoise(p * 26.0) * 0.4;
    bodyCol *= mix(vec3(1.0), vec3(1.0, 0.8, 0.75), tone.x * 0.8) * mix(vec3(0.9, 0.79, 0.71), vec3(0.98, 0.9, 0.84), mott);
    float mq = ax / 0.0245, mouth = p.y - 1.5964, lh = mouth < 0.0 ? 0.0104 * (1.0 - mq * mq) : 0.0095 * (1.0 - 0.8 * mq) + 0.0012 * exp(-pow((ax - 0.0055) / 0.004, 2.0));
    float lip = front * smoothstep(1.0, 0.88, mq) * smoothstep(lh + 0.0012, lh - 0.0014, abs(mouth));
    bodyCol = mix(bodyCol, uBodyBase * mix(vec3(0.74, 0.5, 0.45), vec3(0.78, 0.43, 0.41), min(1.0, uRosyBoost * 3.0)) * (0.92 + 0.16 * lcNoise(vec3(ax * 900.0, p.y * 90.0, 2.0))), lip * 0.7) * (1.0 - 0.7 * front * smoothstep(1.02, 0.8, mq) * exp(-mouth * mouth / 1.3e-6));
    float ex = (ax - 0.0305) / 0.0165, crease = p.y - 1.6775 + 0.0035 * ex * ex;
    bodyCol *= 1.0 - front * smoothstep(1.05, 0.55, abs(ex)) * (0.3 * exp(-crease * crease / 5e-6) + 0.13 * smoothstep(0.011, 0.002, abs(p.y - 1.6695)));
    float bt = (ax - 0.0115) / 0.041, bc = clamp(bt, 0.0, 1.0), bh = 0.0034 * (1.0 - 0.6 * bc), by = p.y - 1.6885 - 0.0052 * sin(min(1.0, bc / 0.66) * 1.57) + 0.035 * max(bc - 0.66, 0.0) * bc;
    float hairs = mix(0.75, lcNoise(vec3(ax * 260.0 - p.y * 420.0, p.y * 900.0 + ax * 500.0, 1.0)), smoothstep(0.0011, 0.0004, foot));
    float brow = front * smoothstep(bh * 1.5, bh * 0.25, abs(by)) * smoothstep(-0.1, 0.12, bt) * smoothstep(1.1, 0.8, bt) * (0.5 + 0.7 * hairs);
    bodyCol = mix(bodyCol, vec3(0.055, 0.036, 0.028), clamp(brow, 0.0, 0.9) * 0.8);
    // roots under the hair, thinning out below its line
    float scalp = max(smoothstep(-0.006, 0.012, p.y - 1.747 + 12.0 * ax * ax + (lcNoise(p * vec3(420.0, 90.0, 420.0)) - 0.5) * 0.008), smoothstep(-0.03, 0.0, p.z) * smoothstep(1.62, 1.65, p.y) * step(ax, 0.074));
    bodyCol = mix(bodyCol, vec3(0.075, 0.055, 0.045), scalp * 0.8 * step(1.6, p.y));
    diffuseColor.rgb = clamp(bodyCol * uSkinTint, vec3(0.03), vec3(0.84));
  }
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{
  float isEye  = step(0.5, vPkPart.g);
  float isLash = step(0.5, vPkPart.b);
  float microPore = sin(vPkUv.x * 780.0) * sin(vPkUv.y * 780.0) * 0.025;
  roughnessFactor = isEye > 0.5 ? 0.06 : isLash > 0.5 ? 0.76 : clamp(0.54 + microPore - 0.13 * lcSkinTone(vPkPos).y, 0.38, 0.6);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // Gentle self-lit cornea lift on eyeballs so N8AO never darkens eye sockets + warm rosy SSS wrap on skin!
  float isEye = step(0.5, vPkPart.g);
  float isLash = step(0.5, vPkPart.b);
  if (isEye > 0.5) {
    totalEmissiveRadiance += diffuseColor.rgb * 0.07;
  } else if (isLash < 0.5) {
    totalEmissiveRadiance += diffuseColor.rgb * vec3(0.035, 0.022, 0.016);
  }
}`);
  };
  mat.customProgramCacheKey = () => 'vlc-people-skin-v4';
  return mat;
}

export function createPeopleGarmentMaterial({
  primary = '#5c7c96',
  accent = '#222b3a',
  zari = '#c2a052',
  ivory = '#e2dbd0',
  roughness = 0.76,
  sheen = 0.28,
  zariMetallic = 0.22,
} = {}) {
  const baseCol = new THREE.Color(primary);
  const baseLum = 0.2126 * baseCol.r + 0.7152 * baseCol.g + 0.0722 * baseCol.b;
  if (baseLum < 0.04) baseCol.set('#4c4a46');
  else if (baseLum > 0.80) baseCol.multiplyScalar(0.80 / baseLum);
  const mat = new THREE.MeshPhysicalMaterial({
    color: baseCol,
    roughness,
    metalness: 0.0,
    sheen,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(primary).lerp(new THREE.Color('#fff4e2'), 0.35),
    side: THREE.DoubleSide,
    shadowSide: THREE.BackSide,
  });

  const uniforms = {
    uPrimary: { value: new THREE.Color(primary) },
    uAccent: { value: new THREE.Color(accent) },
    uZari: { value: new THREE.Color(zari) },
    uIvory: { value: new THREE.Color(ivory) },
    uZariMet: { value: zariMetallic },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aPartMask;\nvarying vec2 vClothUv;\nvarying vec3 vClothMask;\nvarying vec3 vClothPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClothUv = uv;\nvClothMask = aPartMask;\nvClothPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uPrimary;
uniform vec3 uAccent;
uniform vec3 uZari;
uniform vec3 uIvory;
uniform float uZariMet;
varying vec2 vClothUv;
varying vec3 vClothMask;
varying vec3 vClothPos;
${DRAPE_GLSL}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float dH = lcDrape(vClothPos);
  vec3 dX = dFdx(-vViewPosition), dY = dFdy(-vViewPosition);
  float dLx = max(length(dX), 1e-6), dLy = max(length(dY), 1e-6);
  normal = lcPerturb(normal, dX / dLx, dY / dLy, vec2(dFdx(dH) / dLx, dFdy(dH) / dLy) * 0.005 * clamp(1.15 - fwidth(vClothPos.y) * 60.0, 0.0, 1.0), faceDirection);
}`)
      .replace('#include <color_fragment>', `{
  float wR = clamp(vClothMask.r, 0.0, 1.0);
  float wG = clamp(vClothMask.g, 0.0, 1.0);
  float wB = clamp(vClothMask.b, 0.0, 1.0);
  float wW = clamp(1.0 - (wR + wG + wB), 0.0, 1.0);
  // Crisp natural textile weave micro-grain (linen / cotton / silk / denim)
  float weave = sin(vClothPos.y * 230.0) * sin((vClothPos.x + vClothPos.z) * 195.0) * 0.024;
  float twill = sin((vClothPos.y * 165.0) + (vClothPos.x * 165.0)) * 0.018;
  float zariShimmer = (0.94 + 0.12 * sin(vClothUv.x * 110.0) * cos(vClothUv.y * 86.0));
  vec3 col = uPrimary * wR * (1.0 + weave)
           + uAccent  * wG * (1.0 + twill)
           + uZari    * wB * zariShimmer
           + uIvory   * wW * (1.0 + weave * 0.65);
  // Soft realistic fabric ambient fold gradient near ground hem
  col *= (0.90 + 0.12 * smoothstep(0.02, 0.42, vClothPos.y));
  diffuseColor.rgb = clamp(col, vec3(0.032), vec3(0.84));
}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = clamp(vClothMask.b * uZariMet, 0.0, 0.72);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.34, clamp(vClothMask.b * uZariMet, 0.0, 0.85));`);
  };
  mat.customProgramCacheKey = () => 'vlc-people-cloth-v2';
  return mat;
}

export function createPeopleHairMaterial({ hairTint = '#ffffff', sheenColor = '#4a382c', bun = false, short = false } = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: hairTint,
    vertexColors: true,
    roughness: 0.60,
    metalness: 0.02,
    sheen: 0.14,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(sheenColor),
    specularIntensity: 0.34,
    shadowSide: THREE.BackSide,
  });
  // where the hair is combed: away from the parting at the forehead (w 2: cut short, at one side), or (w < 0) in to the bun at the nape
  const uHrPole = { value: bun ? new THREE.Vector4(0, 1.632, 0.085, -1) : short ? new THREE.Vector4(0.046, 1.785, -0.1, 2) : new THREE.Vector4(0.01, 1.8, -0.11, 1) };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHrPole = uHrPole;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRim;\nuniform vec4 uHrPole;\nvarying vec2 vHrUv;\nvarying vec3 vHrCol;\nvarying vec4 vHrP;\nvarying vec3 vHrT;\n' + NOISE_GLSL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vHrUv = uv; vHrCol = color; vHrP = vec4(position, aRim);
{
  // hair has body: it stands off the head in locks, most above the forehead and over the crown, and lies down at its edge
  // (combed back into a bun, less)
  float ax = abs(position.x), front = smoothstep(-0.045, -0.075, position.z), over = position.y - (1.745 - 12.0 * ax * ax);
  float body = min(aRim, mix(1.0, smoothstep(0.0, 0.03, over), front)) * smoothstep(1.6, 1.66, position.y) * step(max(color.r, max(color.g, color.b)), 0.25);
  float lock = lcNoise(position * vec3(48.0, 30.0, 40.0) + 3.0);
  transformed += normal * body * (0.35 + 1.1 * lock) * (0.0055 * smoothstep(1.69, 1.74, position.y) + 0.0085 * smoothstep(1.735, 1.785, position.y)) * (uHrPole.w < 0.0 ? 0.5 : 1.0);
  // cut short or drawn back it lies close at the sides and the nape (the shell stood two centimetres off the skull, like a bowl)
  if (uHrPole.w != 1.0) transformed -= normal * step(max(color.r, max(color.g, color.b)), 0.25) * smoothstep(1.765, 1.7, position.y) * (uHrPole.w > 1.0 ? 0.0115 : 0.007 * smoothstep(0.05, 0.02, position.z));
  vec3 t = (position - uHrPole.xyz) * uHrPole.w; t -= normal * dot(t, normal);
#ifdef USE_SKINNING
  t = (bindMatrixInverse * skinMatrix * bindMatrix * vec4(t, 0.0)).xyz;
#endif
  vHrT = normalMatrix * t;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec4 uHrPole;
varying vec2 vHrUv;
varying vec3 vHrCol;
varying vec4 vHrP;
varying vec3 vHrT;
float hrStrand = 0.5, hrLock = 0.5, hrPlain = 1.0;
${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  hrPlain = step(0.25, max(vHrCol.r, max(vHrCol.g, vHrCol.b)));       // pins and ties keep their own colour
  // strands: noise drawn out along the way the hair is combed (round the pole's axis), locks of them, and single hairs
  vec3 q = vHrP.xyz - vec3(0.0, 1.68, -0.02), ax = normalize(uHrPole.xyz - vec3(0.0, 1.68, -0.02));
  float al = dot(q, ax); vec3 pr = q - ax * al; float pl = max(length(pr), 1e-4); pr /= pl;
  float tail = smoothstep(1.64, 1.6, vHrP.y) + smoothstep(0.075, 0.09, vHrP.z);           // bun, plait, hanging lengths: along the mesh itself
  vec3 s = mix(pr + ax * (al * 1.4), vec3(vHrUv * vec2(3.0, 0.9), 0.0), clamp(tail, 0.0, 1.0));
  float wob = lcNoise(vHrP.xyz * 34.0) - 0.5, fine = clamp(1.4 - fwidth(s.x) * 90.0 - fwidth(s.y) * 90.0 - fwidth(s.z) * 90.0, 0.0, 1.0);
  hrLock = lcNoise(s * vec3(15.0) + wob * 1.2);
  hrStrand = mix(0.5, lcNoise(s * 58.0 + wob) * 0.6 + lcNoise(s * 120.0 + wob * 2.0) * 0.4, fine);
  // the hairline: hairs begin one by one over a centimetre, none of it a drawn edge
  // over the forehead the line is a face's own (the cap came down to the brows like a bowl), rounded off to the temples
  float line = (vHrP.y - 1.745 + 12.0 * vHrP.x * vHrP.x) * 75.0;
  // (and round the ear, in front of it a sideburn)
  vec2 er = vec2(vHrP.y - 1.65, vHrP.z + 0.05) / vec2(0.043, 0.029); float ear = uHrPole.w == 1.0 || abs(vHrP.x) < 0.05 ? 9.0 : (length(er) - 1.0) * 2.6;
  float grow = min(min(vHrP.w * 2.3, ear), mix(9.0, line, smoothstep(-0.05, -0.075, vHrP.z))) + (lcNoise(s * 40.0) - 0.5) * 0.9 + (lcNoise(vHrP.xyz * 900.0) - 0.5) * 0.6 * fine;
  if (grow < 0.42 && hrPlain < 0.5) discard;
  vec3 hair = diffuseColor.rgb * (0.42 + 0.62 * hrStrand + 0.5 * hrLock) * mix(0.72, 1.0, smoothstep(0.3, 1.2, grow));
  diffuseColor.rgb = clamp(mix(hair, diffuseColor.rgb, hrPlain), vec3(0.018), vec3(0.84));
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.5 + 0.22 * hrStrand, 0.42, hrPlain);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float h = hrStrand * 0.55 + hrLock;
  vec3 dX = dFdx(-vViewPosition), dY = dFdy(-vViewPosition);
  float lx = max(length(dX), 1e-6), ly = max(length(dY), 1e-6);
  vec2 g = clamp(vec2(dFdx(h) / lx, dFdy(h) / ly) * 0.0032, -0.9, 0.9) * (1.0 - hrPlain);
  vec3 r1 = cross(dY / ly, normal), r2 = cross(normal, dX / lx); float det = dot(dX / lx, r1);
  // the outline is single locks and hairs, not the edge of a shell
  if (abs(dot(normalize(vNormal), normalize(vViewPosition))) < (0.36 * hrStrand * hrStrand + 0.34 * hrLock * hrLock) * (1.0 - hrPlain)) discard;
  normal = normalize(abs(det) * normal - sign(det) * (g.x * r1 + g.y * r2) * faceDirection + normal * 1e-5);
}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  // light runs across the strands in a band, broken up lock by lock: the sky's in the shade, the sun's on the crown
  vec3 V = normalize(vViewPosition), T = normalize(vHrT + normal * 1e-4), up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float tl = dot(T, normalize(up * 0.9 + V)); vec3 amb = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.02));
  float band = pow(max(1.0 - tl * tl, 0.0), 7.0) * (0.25 + 1.1 * hrStrand) * (0.5 + hrLock) * (1.0 - hrPlain);
  reflectedLight.indirectSpecular += amb * band * 0.085 * mix(vec3(1.0), clamp(diffuseColor.rgb * 5.0, 0.0, 1.0), 0.5);
}`);
  };
  mat.customProgramCacheKey = () => 'vlc-people-hair-v4';
  return mat;
}

// ============================================================================
// 5. 30-BONE SKELETON & 3-DRAW CHARACTER FACTORY
// ============================================================================
function buildSkeleton() {
  const bones = AVATAR_META.bones.map((b) => {
    const bone = new THREE.Bone();
    bone.name = b.name;
    return bone;
  });
  const byName = new Map(AVATAR_META.bones.map((b, i) => [b.name, i]));
  AVATAR_META.bones.forEach((b, i) => {
    if (b.parent === null) {
      bones[i].position.copy(BONE_POS[i]);
      return;
    }
    const pi = byName.get(b.parent);
    bones[i].position.copy(BONE_POS[i]).sub(BONE_POS[pi]);
    bones[pi].add(bones[i]);
  });
  return { bones, skeleton: new THREE.Skeleton(bones) };
}

/**
 * The rig hangs the arms 21 cm from the spine, a good hand wider than any frame of this height: shoulders read as padding.
 * Call once after the skeleton is bound: the arms move in towards the ribs and the skin's own weights round the deltoid.
 */
export function settleShoulders(bones, inward = 0.022, drop = 0.006) {
  for (const i of [B.UARM_L, B.UARM_R]) {
    const p = bones[i].position;
    p.x -= Math.sign(p.x) * inward; p.y -= drop;
  }
}

export function createSculptedPerson(spec, heroAvatar, resources) {
  const geos = loadPeopleAssets();
  const root = new THREE.Group();
  root.name = spec.id || 'vlc-person';
  const rig = new THREE.Group();
  const hs = spec.heightScale ?? 0.98;
  rig.scale.setScalar(hs);
  root.add(rig);

  const { bones, skeleton } = buildSkeleton();
  rig.add(bones[B.HIPS]);
  root.updateMatrixWorld(true);

  const skinMat = createPeopleSkinMaterial(heroAvatar, {
    skinTint: spec.skinTint || '#f8e0ca',
    faceKind: spec.faceKind || (spec.skinMesh === 'skin_female' || spec.skinMesh === 'skin_boy' ? 'feminine_youth' : 'masculine'),
    groomShadow: spec.groomShadow ?? (spec.skinMesh === 'skin_male_sober' ? 0.35 : 0.0),
    rosyBoost: spec.rosyBoost ?? (spec.skinMesh === 'skin_female' ? 0.35 : spec.skinMesh === 'skin_boy' ? 0.28 : 0.06),
  });
  const garmentMat = createPeopleGarmentMaterial({
    primary: spec.primary,
    accent: spec.accent,
    zari: spec.zari,
    ivory: spec.ivory,
    roughness: spec.roughness ?? 0.76,
    sheen: spec.sheen ?? 0.28,
    zariMetallic: spec.zariMetallic ?? 0.22,
  });
  const hairMat = createPeopleHairMaterial({
    hairTint: spec.hairTint || '#ffffff',
    sheenColor: spec.hairSheen || '#4a382c',
    bun: /bun|braid|pony/.test(spec.hair || ''),
    short: /_(man|boy)_/.test(spec.hair || ''),
  });
  if (resources?.materials) resources.materials.push(skinMat, garmentMat, hairMat);

  const skinKey = geos[spec.skinMesh] ? spec.skinMesh : 'skin_male_young';
  const garmentKey = geos[spec.garment] ? spec.garment : 'garment_modern_shirt';
  const hairKey = geos[spec.hair] ? spec.hair : 'hair_man_modern';

  const makeSkinned = (geo, mat, partName) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.name = `${root.name}-${partName}`;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.userData.skipPlanarRefl = true;
    m.userData.skipDielectricSanitize = true;
    // CRITICAL: add to scaled `rig` and update world matrices BEFORE `m.bind(skeleton)` so `bindMatrix` captures `rig.scale = hs`!
    rig.add(m);
    root.updateMatrixWorld(true);
    m.bind(skeleton);
    return m;
  };

  const skinMesh = makeSkinned(geos[skinKey], skinMat, 'skin');
  const garmentMesh = makeSkinned(geos[garmentKey], garmentMat, 'garment');
  const hairMesh = makeSkinned(geos[hairKey], hairMat, 'hair');
  settleShoulders(bones, skinKey === 'skin_boy' ? 0.014 : skinKey === 'skin_female' ? 0.024 : 0.02);

  return {
    root,
    rig,
    bones,
    skeleton,
    meshes: [skinMesh, garmentMesh, hairMesh],
    skinMesh,
    garmentMesh,
    hairMesh,
    heightScale: hs,
    isFemale: skinKey === 'skin_female',
    isBoy: skinKey === 'skin_boy',
    isSkirted: garmentKey === 'garment_saree' || garmentKey === 'garment_lehenga' || garmentKey === 'garment_sober_dress',
  };
}

// ============================================================================
// 6. EXACT 2-BONE ANALYTICAL ARM IK FOR 30-BONE SKELETON (Chai-Wallah!)
// ============================================================================
const _vSh = new THREE.Vector3();
const _vTgt = new THREE.Vector3();
const _vTo = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vBend = new THREE.Vector3();
const _vElb = new THREE.Vector3();
const _vU = new THREE.Vector3();
const _vF = new THREE.Vector3();
const _vIn = new THREE.Vector3();
const _vX = new THREE.Vector3();
const _vY = new THREE.Vector3();
const _vZ = new THREE.Vector3();
const _mBasis = new THREE.Matrix4();
const _vAxisX = new THREE.Vector3(1, 0, 0);
const _qParentInv = new THREE.Quaternion();
const _qW = new THREE.Quaternion();
const _qLocal = new THREE.Quaternion();
const _qElb = new THREE.Quaternion();
const _vHandTmp = new THREE.Vector3();

function solve30BoneArmIK(person, sideIdx, targetWorld, weight, bodyYaw) {
  if (weight <= 1e-4) return;
  const isRight = sideIdx === 1;
  const uarm = person.bones[isRight ? B.UARM_R : B.UARM_L];
  const farm = person.bones[isRight ? B.FARM_R : B.FARM_L];
  const hand = person.bones[isRight ? B.HAND_R : B.HAND_L];
  const hs = person.heightScale;

  person.root.updateMatrixWorld(true);
  uarm.getWorldPosition(_vSh);
  _vTgt.set(targetWorld[0], targetWorld[1], targetWorld[2]);

  const L1 = REST_UARM_LEN * hs;
  const L2 = (REST_FARM_LEN + PALM_DROP) * hs;
  _vTo.subVectors(_vTgt, _vSh);
  const rawD = _vTo.length();
  const D = clamp(rawD, Math.abs(L1 - L2) + 0.015, (L1 + L2) * 0.996);
  if (rawD < 1e-5) return;
  _vDir.copy(_vTo).multiplyScalar(1 / rawD);

  // Natural anatomical elbow pole: downward, slightly behind torso & slightly outward so elbow stays natural!
  const sgn = isRight ? 1 : -1;
  const rightX = Math.cos(bodyYaw), rightZ = -Math.sin(bodyYaw);
  const backX = Math.sin(bodyYaw), backZ = Math.cos(bodyYaw);
  _vPole.set(backX * 0.42 + rightX * sgn * 0.30, -0.86, backZ * 0.42 + rightZ * sgn * 0.30).normalize();
  _vBend.copy(_vPole).addScaledVector(_vDir, -_vPole.dot(_vDir));
  if (_vBend.lengthSq() < 1e-6) _vBend.set(0, -1, 0);
  _vBend.normalize();

  const cosA = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _vElb.copy(_vSh).addScaledVector(_vDir, L1 * cosA).addScaledVector(_vBend, L1 * sinA);

  // Exact twist-free orthonormal basis for uarm so local +X is the exact elbow hinge axis!
  _vU.subVectors(_vElb, _vSh).normalize();
  _vF.subVectors(_vTgt, _vElb).normalize();
  // Component of forearm perpendicular to upper arm (direction of elbow bend = -Z_local!)
  _vIn.copy(_vF).addScaledVector(_vU, -_vF.dot(_vU));
  if (_vIn.lengthSq() < 1e-6) _vIn.copy(_vBend).negate();
  _vIn.normalize();

  _vY.copy(_vU).negate();
  _vZ.copy(_vIn).negate();
  _vX.crossVectors(_vY, _vZ).normalize();
  _vZ.crossVectors(_vX, _vY).normalize();
  _mBasis.makeBasis(_vX, _vY, _vZ);
  _qW.setFromRotationMatrix(_mBasis);

  uarm.parent.getWorldQuaternion(_qParentInv).invert();
  _qLocal.copy(_qParentInv).multiply(_qW);
  if (weight >= 0.999) uarm.quaternion.copy(_qLocal);
  else uarm.quaternion.slerp(_qLocal, weight);

  // Pure scalar elbow hinge bend around local +X (ZERO twist ambiguity, ZERO 180° flips!)
  const cosB = clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1);
  const bendAngle = Math.PI - Math.acos(cosB);
  _qElb.setFromAxisAngle(_vAxisX, bendAngle);
  if (weight >= 0.999) farm.quaternion.copy(_qElb);
  else farm.quaternion.slerp(_qElb, weight);

  hand.rotation.set(0, 0, 0);
  applyPersonGrip(person.bones, sideIdx, 0.14 + 0.76 * weight);
}

export function getPersonHandWorld(person, sideIdx, out = new THREE.Vector3()) {
  const hand = person.bones[sideIdx === 1 ? B.HAND_R : B.HAND_L];
  out.set(0, -PALM_DROP, 0);
  return hand.localToWorld(out);
}

// ============================================================================
// 7. NATURAL GTA-6-GRADE BIOMECHANICAL POSE & GAIT SOLVER
// ============================================================================
// The lids turn about the eye's centre: down is negative. LID_SHUT brings the upper lid to the lower one.
const LID_SHUT = 0.50;
function setFace(b, face) {
  b[B.LID_L].rotation.x = b[B.LID_R].rotation.x = face.lid * (1 - face.shut) - LID_SHUT * face.shut;
  // (both eyes meet on something a few metres away rather than staring in parallel)
  b[B.EYE_L].rotation.set(face.eyePitch - 0.10 * face.shut, face.eyeYaw - 0.012, 0);
  b[B.EYE_R].rotation.set(face.eyePitch - 0.10 * face.shut, face.eyeYaw + 0.012, 0);
}
const _feetOpts = { phase: 0, moving: 0, yaw: 0, stand: undefined, lift: 1, hop: 0, rest: 0.012 };
/** Plants both feet and reaches the legs to them, after everything above the hips is posed. */
export function standFeet(person, dt, phase, moving, yaw, { size = 1, lift = 1, hop = 0, stand } = {}) {
  const g = person.gait || (person.gait = new PeopleGait({ bones: person.bones, B, root: person.root, rig: person.rig, size }));
  _feetOpts.phase = phase; _feetOpts.moving = moving; _feetOpts.yaw = yaw; _feetOpts.lift = lift; _feetOpts.hop = hop; _feetOpts.stand = stand ?? (person.isFemale ? 0.074 : 0.092) * size; return g.update(dt, _feetOpts);
}

/** Counts for getRealismTelemetry(), made only when asked for: nothing is kept per frame beyond what the poses need. */
export function characterTelemetry(lists, heroFace = null) {
  const out = { count: 0, activeFaces: 0, blinksPerMinute: 0, maxFootSlideCm: 0, planted: 0, steps: 0 };
  let blinks = 0, life = 0;
  const face = (f) => { if (!f || !(f.life > 0)) return; out.activeFaces++; blinks += f.blinks; life += f.life; };
  for (const list of lists) if (list) for (const p of list) {
    if (!p) continue;
    out.count++; face(p.face);
    if (p.gait) { out.planted++; out.steps += p.gait.steps; out.maxFootSlideCm = Math.max(out.maxFootSlideCm, p.gait.maxSlide * 100); }
  }
  if (heroFace) { out.count++; face(heroFace); }
  out.blinksPerMinute = life > 0 ? +(blinks * 60 / life).toFixed(1) : 0; out.maxFootSlideCm = +out.maxFootSlideCm.toFixed(2);
  return out;
}

export function stepPersonPose(person, dt, time, {
  mode = 'idle',        // 'walk' | 'idle' | 'seated' | 'vendor' | 'converse' | 'spectator' | 'admire'
  phase = 0,
  walkPhase = 0,
  moveBlend = 0,
  curSpeed = 0,
  headYaw = 0,
  headPitch = 0,
  bodyYaw = 0,
  seatH = 0.44,
  holdUmbrella = false,
  holdLantern = false,
  vendorPose = null,    // { w, lean, turn, headDown, handW: [wL, wR], handT: [[x,y,z], [x,y,z]] }
  outHands = null,      // optional [[x,y,z],[x,y,z]] filled with real world palm coordinates
  gazeYaw = null,       // where the interest lies (yaw off the body), when the caller knows: the eyes are there before the head
  gazePitch = null,
  calm = 0,             // 0..1: absorbed in something, the eyes wander less
  feet = true,          // false: the caller goes on posing and plants the feet itself (standFeet)
} = {}) {
  const b = person.bones;
  const hs = person.heightScale;
  const isFem = person.isFemale;
  const isBoy = person.isBoy;
  const isSkirted = person.isSkirted;
  const ph = phase;

  // Reset all 30 bone local rotations cleanly before composing this frame's pose
  for (let i = 0; i < b.length; i++) {
    b[i].rotation.set(0, 0, 0);
  }
  b[B.HIPS].position.copy(BONE_POS[B.HIPS]);

  // Natural relaxed resting finger curl around MakeHuman's true knuckle axis (closing gently toward palm!)
  const fBase = isFem ? 0.10 : 0.14;
  applyPersonGrip(b, 0, fBase);
  applyPersonGrip(b, 1, fBase);

  // Natural subtle chest breathing
  const breath = Math.sin(time * 1.55 + ph) * 0.015;
  const sway = Math.sin(time * 0.62 + ph);

  if (mode === 'seated') {
    // Grounded, comfortable seated posture: pelvis center ~9.8 cm above chair cushion so thighs/trousers sit
    // cleanly ON TOP of café chair slats, with closed-form shin angle so shoe soles rest flush on paving!
    const hipYWorld = seatH + 0.098 * hs;
    b[B.HIPS].position.y = hipYWorld / hs;
    b[B.HIPS].position.z = 0.05;
    b[B.SPINE].rotation.x = 0.05 + breath * 0.4;
    b[B.SPINE1].rotation.x = 0.03 + breath * 0.5;
    b[B.SPINE2].rotation.x = -0.04 + breath * 0.6;
    b[B.SPINE2].rotation.y = sway * 0.04;

    const cosShin = clamp((hipYWorld - 0.104 * hs) / Math.max(0.2, REST_SHIN_LEN * hs), 0.72, 0.996);
    const shinForwardTilt = Math.acos(cosShin);
    const legSpread = isFem ? 0.035 : 0.085;
    // Verified MakeHuman signs: +X thigh swings forward (-Z), -X knee bends backward, -X ankle flattens sole!
    b[B.THIGH_L].rotation.set(1.55, 0, -legSpread);
    b[B.SHIN_L].rotation.x = -(1.55 - shinForwardTilt);
    b[B.FOOT_L].rotation.x = -shinForwardTilt;
    b[B.THIGH_R].rotation.set(1.54, 0, legSpread);
    b[B.SHIN_R].rotation.x = -(1.54 - shinForwardTilt * 0.92);
    b[B.FOOT_R].rotation.x = -shinForwardTilt * 0.92;

    // Relaxed arms resting naturally FORWARD on lap / near café table (+X swings forward, +X bends elbow up!)
    const armIdle = Math.sin(time * 0.85 + ph) * 0.035;
    b[B.UARM_L].rotation.set(0.34 + armIdle, 0, -0.07);
    b[B.FARM_L].rotation.set(0.88 - armIdle * 0.5, 0, 0.09);
    b[B.UARM_R].rotation.set(0.38 - armIdle, 0, 0.07);
    b[B.FARM_R].rotation.set(0.92 + armIdle * 0.5, 0, -0.09);
    applyPersonGrip(b, 0, 0.08);
    applyPersonGrip(b, 1, 0.08);

    b[B.NECK].rotation.set(headPitch * 0.35, headYaw * 0.40, sway * 0.02);
    b[B.HEAD].rotation.set(headPitch * 0.65 + Math.sin(time * 0.72 + ph) * 0.025, headYaw * 0.60, 0);
  } else if (mode === 'walk' || moveBlend > 0.01) {
    // True distance-coupled biomechanical walk with heel-strike -> flat-stance -> toe-off!
    const mb = clamp(moveBlend, 0, 1);
    const maxAmp = isSkirted ? 0.25 : isBoy ? 0.34 : 0.31;
    const strideLen = (isSkirted ? 0.96 : isBoy ? 1.06 : 1.14) * hs;
    const naturalAmp = Math.asin(clamp((strideLen * 0.25) / Math.max(0.4, REST_LEG_LEN * hs), 0.14, maxAmp));
    const amp = naturalAmp * mb;

    const sL = Math.sin(walkPhase);
    const cL = Math.cos(walkPhase);
    const sR = -sL;
    const cR = -cL;

    const stanceRise = Math.abs(sL) * 0.020 * mb;
    b[B.HIPS].position.y = feet === 'keyed' ? REST_HIP_Y - (1 - Math.cos(amp * 0.85)) * REST_LEG_LEN * 0.42 + stanceRise : REST_HIP_Y;   // (planted feet carry the pelvis: people-gait.js)
    b[B.HIPS].position.x = cL * 0.018 * mb;
    b[B.HIPS].rotation.y = -sL * 0.085 * mb;                    // (the hip of the leading leg goes forward)
    b[B.HIPS].rotation.z = cL * 0.028 * mb * (isFem ? 1.35 : 0.95);

    // Subtle forward walk lean (-X tilts torso forward toward -Z) & counter-rotating ribcage
    b[B.SPINE].rotation.x = -0.032 * mb + breath * 0.4;
    b[B.SPINE1].rotation.y = sL * 0.075 * mb;
    b[B.SPINE2].rotation.y = sL * 0.075 * mb;
    b[B.SPINE2].rotation.x = -0.018 * mb + breath * 0.6;
    b[B.SPINE2].rotation.z = -cL * 0.022 * mb;

    // Left & Right Legs (verified MakeHuman signs: +X hip swings forward, -X knee bends rearward, +X ankle lifts toe!)
    const poseLeg = (thigh, shin, foot, s, c) => {
      const swingLift = Math.max(0, c);
      const heelStrike = Math.max(0, s) * Math.max(0, -c + 0.35);
      const toeOff = Math.max(0, -s) * Math.max(0, c + 0.35);
      const hipPitch = (s > 0 ? s * amp * 1.08 : s * amp * 0.94) + swingLift * 0.09 * mb;
      const kneeFlex = (swingLift * swingLift * 0.72 + toeOff * 0.26 + 0.05) * mb;
      const ankleRoll = (heelStrike * 0.16 - toeOff * 0.24 + swingLift * 0.06) * mb;
      thigh.rotation.x = hipPitch;
      shin.rotation.x = -kneeFlex;
      foot.rotation.x = ankleRoll;
    };
    poseLeg(b[B.THIGH_L], b[B.SHIN_L], b[B.FOOT_L], sL, cL);
    poseLeg(b[B.THIGH_R], b[B.SHIN_R], b[B.FOOT_R], sR, cR);

    // Relaxed natural opposite-phase arm pendulum (+X shoulder forward, +X elbow bends forward/up!)
    const armAmp = (isFem ? 0.24 : isBoy ? 0.34 : 0.29) * mb;
    const lagL = Math.sin(walkPhase + Math.PI - 0.28);
    const lagR = Math.sin(walkPhase - 0.28);
    const splay = isFem ? 0.055 : 0.072;
    b[B.CLAV_L].rotation.z = -0.02 + cL * 0.015 * mb;
    b[B.CLAV_R].rotation.z =  0.02 - cL * 0.015 * mb;
    b[B.UARM_L].rotation.set(-sL * armAmp - 0.02, 0, -splay);
    b[B.FARM_L].rotation.set(0.16 + Math.max(0, lagL) * 0.30 * mb, 0, 0.03);
    b[B.UARM_R].rotation.set(-sR * armAmp - 0.02, 0,  splay);
    b[B.FARM_R].rotation.set(0.16 + Math.max(0, lagR) * 0.30 * mb, 0, -0.03);

    // Idle contrapposto blend when pausing to admire lake/scenery (mb -> 0)
    const idleW = 1 - mb;
    if (idleW > 0.05) {
      const cShift = Math.sin(time * 0.42 + ph) * 0.016 * idleW;
      b[B.HIPS].position.x += cShift;
      b[B.HIPS].rotation.z += cShift * 1.4;
      b[B.THIGH_R].rotation.x += 0.07 * idleW;
      b[B.SHIN_R].rotation.x -= 0.14 * idleW;
      b[B.FOOT_R].rotation.x += 0.06 * idleW;
    }

    // Weather-reactive umbrella (right hand) or non-Diwali evening lantern (left hand)
    if (holdUmbrella) {
      b[B.UARM_R].rotation.set(0.56, -0.04, 0.10);
      b[B.FARM_R].rotation.set(0.92, 0, -0.08);
      applyPersonGrip(b, 1, 0.88);
    }
    if (holdLantern) {
      b[B.UARM_L].rotation.set(0.36, 0.04, -0.10);
      b[B.FARM_L].rotation.set(0.74, 0, 0.06);
      applyPersonGrip(b, 0, 0.88);
    }

    b[B.NECK].rotation.set(headPitch * 0.35 + 0.02 * mb, headYaw * 0.40, 0);
    b[B.HEAD].rotation.set(headPitch * 0.65, headYaw * 0.60, sway * 0.02 * (1 - mb * 0.5));
  } else {
    // Organic Contrapposto Standing Idle / Vendor / Converse / Spectator / Admire (ZERO frozen statues!)
    const wShift = Math.sin(time * 0.46 + ph);
    const hipSide = (0.014 + 0.008 * wShift) * (isFem ? 1.15 : 0.85);
    b[B.HIPS].position.x = hipSide;
    b[B.HIPS].position.y = REST_HIP_Y - 0.005 + Math.sin(time * 1.55 + ph) * 0.002;
    b[B.HIPS].rotation.z = hipSide * 1.5;
    b[B.HIPS].rotation.y = Math.sin(time * 0.38 + ph) * 0.04;

    // Slight natural knee relaxation on unloaded leg (+X hip forward, -X knee bends back!)
    b[B.THIGH_L].rotation.set(-0.02, 0, -0.02);
    b[B.SHIN_L].rotation.x = -0.04;
    b[B.THIGH_R].rotation.set(0.07, 0.04, 0.04);
    b[B.SHIN_R].rotation.x = -0.14;
    b[B.FOOT_R].rotation.x = 0.06;

    const pW = vendorPose?.w || 0;
    const lean = pW > 0 ? (vendorPose.lean || 0) * pW : 0;
    // Negative X rotation bends torso FORWARD over the chai counter toward -Z!
    b[B.SPINE].rotation.x = -lean * 0.36 + breath * 0.4;
    b[B.SPINE1].rotation.x = -lean * 0.36 + breath * 0.5;
    b[B.SPINE2].rotation.x = -lean * 0.32 + breath * 0.6;
    b[B.SPINE2].rotation.z = -hipSide * 1.2;
    b[B.SPINE2].rotation.y = sway * 0.05 * (1 - pW);
    if (pW > 0.001) b[B.HIPS].position.z = -0.095 * lean;

    if (mode === 'vendor') {
      const g1 = Math.sin(time * 1.85 + ph);
      const g2 = Math.cos(time * 1.45 + ph * 1.3);
      b[B.UARM_L].rotation.set(0.28 + g1 * 0.10, -0.06, -0.10);
      b[B.FARM_L].rotation.set(0.76 + g2 * 0.12, 0, 0.12);
      b[B.UARM_R].rotation.set(0.34 - g1 * 0.10,  0.06,  0.10);
      b[B.FARM_R].rotation.set(0.82 - g2 * 0.12, 0, -0.12);
    } else if (mode === 'converse') {
      const talk = Math.sin(time * 1.65 + ph);
      b[B.UARM_L].rotation.set(0.14 + talk * 0.07, -0.05, -0.08);
      b[B.FARM_L].rotation.set(0.46 + Math.max(0, talk) * 0.24, 0, 0.10);
      b[B.UARM_R].rotation.set(0.18 - talk * 0.08,  0.05,  0.08);
      b[B.FARM_R].rotation.set(0.56 + Math.max(0, -talk) * 0.26, 0, -0.10);
    } else if (mode === 'spectator') {
      const cheer = Math.max(0, Math.sin(time * 0.85 + ph));
      b[B.SPINE2].rotation.x += 0.06 + 0.05 * cheer; // gently leans back gazing UP at fireworks!
      b[B.UARM_L].rotation.set(0.10 + 0.08 * cheer, 0, -0.08);
      b[B.FARM_L].rotation.set(0.34 + 0.16 * cheer, 0, 0.06);
      b[B.UARM_R].rotation.set(0.12 + 0.12 * cheer, 0, 0.08);
      b[B.FARM_R].rotation.set(0.38 + 0.18 * cheer, 0, -0.06);
    } else if (mode === 'admire') {
      const swayA = Math.sin(time * 0.72 + ph);
      b[B.UARM_L].rotation.set(0.08, -0.04, -0.07);
      b[B.FARM_L].rotation.set(0.32 + swayA * 0.06, 0, 0.08);
      b[B.UARM_R].rotation.set(0.10,  0.04,  0.07);
      b[B.FARM_R].rotation.set(0.36 - swayA * 0.06, 0, -0.08);
    } else {
      b[B.UARM_L].rotation.set(0.04, 0, -0.065);
      b[B.FARM_L].rotation.set(0.20, 0, 0.04);
      b[B.UARM_R].rotation.set(0.05, 0, 0.065);
      b[B.FARM_R].rotation.set(0.22, 0, -0.04);
    }

    const pPitch = pW > 0 ? -(vendorPose.headDown ?? 0.30) * pW : headPitch;
    const gazePitch = mode === 'spectator' ? (0.28 + Math.sin(time * 0.8 + ph) * 0.08) : pPitch;
    b[B.NECK].rotation.set(gazePitch * 0.35, headYaw * 0.40, 0);
    b[B.HEAD].rotation.set(gazePitch * 0.65, headYaw * 0.60, sway * 0.028 * (1 - pW));

    // Exact 2-bone analytical arm IK for the interactive Chai Tapri vendor (kettle pour + kulhad serve!)
    if (vendorPose?.handW) {
      for (let l = 0; l < 2; l++) {
        if (vendorPose.handW[l] > 1e-4 && vendorPose.handT?.[l]) {
          solve30BoneArmIK(person, l, vendorPose.handT[l], vendorPose.handW[l], bodyYaw);
        }
      }
    }
  }

  // ---- Feet on the ground (people-gait.js): held in the world through each step, the pelvis riding over them ----
  if (feet && mode !== 'seated') standFeet(person, dt, walkPhase, mode === 'walk' ? clamp(moveBlend, 0, 1) : 0, bodyYaw);

  // ---- Living eyes (live-face.js): they rest, jump ahead of the head, and blink on their own time ----
  const face = person.face || (person.face = new LiveFace(1 + ph * 7.3 + hs * 31));
  const wantYaw = gazeYaw ?? aimAhead(headYaw, person.headWas ?? headYaw, dt); person.headWas = headYaw;
  face.update(dt, headYaw, headPitch, wantYaw, gazePitch ?? headPitch, calm);
  setFace(b, face);

  // Export real 30-bone world hand positions whenever requested (chai-ritual, umbrellas, lanterns)
  if (outHands) {
    person.root.updateMatrixWorld(true);
    for (let l = 0; l < 2; l++) {
      getPersonHandWorld(person, l, _vHandTmp);
      outHands[l][0] = _vHandTmp.x;
      outHands[l][1] = _vHandTmp.y;
      outHands[l][2] = _vHandTmp.z;
    }
  }
}
