// V5 Photoreal skinned human avatar for Bungalow Part 2 live mode.
//
// Geometry is no longer procedural: the character is a sculpted, rigged human built offline in
// Blender (scripts/build_bp2_avatar.py) from the CC0 MakeHuman base mesh, and shipped inside the
// viewer bundle as compact quantised buffers (avatar-asset.generated.js). It is parsed
// synchronously, so `new RealisticAvatar()` stays synchronous and works in Node without a DOM.
//
//   - 30-bone THREE.Skeleton. Indices 0..19 are the original rig (Hips -> Spine x3 -> Neck -> Head,
//     Clavicle -> UpperArm -> ForeArm -> Hand, Thigh -> Shin -> Foot); 20..23 add eyes and upper lids,
//     24..29 add knuckle, mid-finger and thumb bones per hand for gripping.
//     The asset is baked into an arms-down rest pose with axis-aligned joints, so every limb child
//     sits at (0, -length, 0) exactly as ik.js and the hand-written poses below expect.
//   - Skinned meshes: skin (head, neck, forearms, hands), crew-neck T-shirt, joggers, sneakers,
//     ankle socks, eyes, lashes, and a shell-layered short tapered haircut.
//   - Critically-damped spring inertialisation, analytical 2-bone foot & arm IK (stairs, steering
//     wheel, car door handle, cricket bat), walk/sprint, choreographed car enter/exit and
//     Sit-Anywhere postures that rest the thighs on top of the measured seat surface.
import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { clamp, damp } from '../util.js';
import { aimBoneQuaternion, raycastGroundBVH, solveTwoBoneIK, springDamper, springDamperAngle } from './ik.js';
import { AVATAR_ALBEDO_URI, AVATAR_BIN_ZLIB_B64, AVATAR_META, AVATAR_ROUGH_URI } from './avatar-asset.generated.js';

const HAS_DOM = typeof document !== 'undefined';

function makeCanvas(w, h) {
  if (!HAS_DOM) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Bone index map. 0..19 match the original rig; the face bones are appended.
const B = {
  HIPS: 0, SPINE: 1, SPINE1: 2, SPINE2: 3, NECK: 4, HEAD: 5,
  CLAV_L: 6, UARM_L: 7, FARM_L: 8, HAND_L: 9,
  CLAV_R: 10, UARM_R: 11, FARM_R: 12, HAND_R: 13,
  THIGH_L: 14, SHIN_L: 15, FOOT_L: 16,
  THIGH_R: 17, SHIN_R: 18, FOOT_R: 19,
  EYE_L: 20, EYE_R: 21, LID_L: 22, LID_R: 23,
  GRIP_L: 24, MID_L: 25, THUMB_L: 26, GRIP_R: 27, MID_R: 28, THUMB_R: 29,
};

const BONE_POS = AVATAR_META.bones.map((b) => new THREE.Vector3(...b.pos));
const LM = AVATAR_META.landmarks;

// Rest-pose measurements taken from the asset (metres, y = 0 at the shoe soles).
export const REST = {
  hipsY: BONE_POS[B.HIPS].y,
  hipY: BONE_POS[B.THIGH_L].y,
  hipX: Math.abs(BONE_POS[B.THIGH_L].x),
  uArmLen: BONE_POS[B.UARM_L].y - BONE_POS[B.FARM_L].y,
  fArmLen: BONE_POS[B.FARM_L].y - BONE_POS[B.HAND_L].y,
  thighLen: BONE_POS[B.THIGH_L].y - BONE_POS[B.SHIN_L].y,
  shinLen: BONE_POS[B.SHIN_L].y - BONE_POS[B.FOOT_L].y,
  ankleY: BONE_POS[B.FOOT_L].y,
  crownY: LM.crownY,
  thighRadius: LM.thighRadius,
};
// Height of the hips bone above the hip joints, and the pelvis height that rests the underside
// of the thighs on a horizontal surface `seatTop` above the avatar origin.
const HIP_RISE = REST.hipsY - REST.hipY;
export const SEAT_CLEARANCE = 0.015;
const DEFAULT_SEAT_TOP = { chair: 0.45, sofa: 0.44, bed: 0.52, swing: 0.62 };
const DRIVE_HIP_Y = 0.540;      // hip-joint height above the driver-seat anchor
const LID_REST = -0.05;          // relaxed lids rest slightly over the top of the iris
const LID_CLOSE = 0.55;
const PALM_REACH = 0.078;       // wrist to the middle of the palm         // radians of upper-lid travel for a full blink
export function seatedHipsHeight(seatTop) {
  return seatTop + REST.thighRadius + SEAT_CLEARANCE + HIP_RISE;
}

// ---------------------------------------------------------------------------- 1. Asset decode (cached)
let _asset = null;

function decodeBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function loadAsset() {
  if (_asset) return _asset;
  const bytes = unzlibSync(decodeBase64(AVATAR_BIN_ZLIB_B64));
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const meshes = {};
  for (const rec of AVATAR_META.meshes) {
    const n = rec.vcount;
    const q = new Uint16Array(buf, rec.pos, n * 3);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = rec.min[i % 3] + (q[i] / 65535) * rec.size[i % 3];
    const n8 = new Int8Array(buf, rec.nrm, n * 4);
    const nrm = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = n8[i * 4], y = n8[i * 4 + 1], z = n8[i * 4 + 2];
      const l = Math.hypot(x, y, z) || 1;
      nrm[i * 3] = x / l; nrm[i * 3 + 1] = y / l; nrm[i * 3 + 2] = z / l;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    if (rec.uv !== undefined) {
      const uq = new Uint16Array(buf, rec.uv, n * 2);
      const uv = new Float32Array(n * 2);
      for (let i = 0; i < n * 2; i++) uv[i] = uq[i] / 65535;
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    const si = new Uint8Array(buf, rec.skinIndex, n * 4);
    const sw8 = new Uint8Array(buf, rec.skinWeight, n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) sw[i] = sw8[i] / 255;
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    const idx = rec.indexType === 'u16' ? new Uint16Array(buf, rec.index, rec.icount) : new Uint32Array(buf, rec.index, rec.icount);
    geo.setIndex(new THREE.BufferAttribute(idx.slice(), 1));
    const extra = {};
    for (const [k, e] of Object.entries(rec.extra || {})) extra[k] = new Uint8Array(buf, e.offset, n * e.itemSize);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    meshes[rec.name] = { geo, material: rec.material, extra };
  }
  meshes.hairShells = { geo: buildHairShells(meshes.hair), material: 'hair', extra: {} };
  _asset = { meshes };
  return _asset;
}

// Short tapered haircut as layered shells grown from the scalp patch. Each shell keeps the root
// position of its strand so the fragment shader can thin the same strands layer by layer.
const HAIR_SHELLS = 30;
function buildHairShells(base) {
  const src = base.geo;
  const P = src.attributes.position, N = src.attributes.normal;
  const n = P.count;
  const field = base.extra.field;
  const hair = LM.hair;
  const napeY = hair.z_nape, earTopY = hair.z_eartop, crownY = hair.crown_z;
  const headPos = BONE_POS[B.HEAD];
  const crown = new THREE.Vector3(0, crownY - 0.012, headPos.z + 0.105);   // whorl at the back of the top
  const len = new Float32Array(n);
  const comb = new Float32Array(n * 3);
  const p = new THREE.Vector3(), nn = new THREE.Vector3(), c = new THREE.Vector3();
  const stand = new Float32Array(n);
  const hash3 = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
  const vnoise = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf), sz = zf * zf * (3 - 2 * zf);
    let r = 0;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let d = 0; d < 2; d++) {
      r += (a ? sx : 1 - sx) * (b ? sy : 1 - sy) * (d ? sz : 1 - sz) * hash3(xi + a, yi + b, zi + d);
    }
    return r;
  };
  // Modern textured cut: tight tapered sides and nape, a longer top brushed up and back off the
  // forehead into a soft side-swept quiff, with uneven lock lengths so the outline is not a dome.
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(P, i);
    nn.fromBufferAttribute(N, i);
    const f = smoothstep(0.10, 0.62, field[i] / 255);
    const up = smoothstep(earTopY - 0.004, earTopY + 0.046, p.y);          // 0 on the sides, 1 on top
    const napeFade = smoothstep(napeY - 0.004, earTopY + 0.004, p.y);
    const front = smoothstep(headPos.z + 0.035, headPos.z - 0.085, p.z);   // 0 at the crown, 1 at the fringe
    const locks = 0.88 + 0.24 * vnoise(p.x * 60, p.y * 60, p.z * 60);
    len[i] = f * (0.0022 + 0.0052 * napeFade + up * (0.013 + 0.015 * front) * locks);
    stand[i] = up * (0.10 + 0.55 * front * front);
    // lay direction: down the sides and back, but on top brushed back from the forehead and across
    c.copy(p).sub(crown);
    c.addScaledVector(nn, -c.dot(nn));
    if (c.lengthSq() < 1e-8) c.set(0, 0, -1);
    c.normalize();
    const sweep = up * (0.55 + 0.45 * front);
    c.multiplyScalar(1 - sweep);
    c.x += -0.45 * sweep;       // towards the character's left
    c.y += 0.22 * sweep * front;
    c.z += 0.90 * sweep;        // back off the forehead
    c.normalize();
    comb[i * 3] = c.x; comb[i * 3 + 1] = c.y; comb[i * 3 + 2] = c.z;
  }
  const total = n * HAIR_SHELLS;
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const root = new Float32Array(total * 3);
  const tAttr = new Float32Array(total);
  const fAttr = new Float32Array(total);
  const si = new Uint16Array(total * 4);
  const sw = new Float32Array(total * 4);
  const srcIdx = src.index.array;
  const idx = new Uint32Array(srcIdx.length * HAIR_SHELLS);
  for (let s = 0; s < HAIR_SHELLS; s++) {
    const t = (s + 1) / HAIR_SHELLS;
    for (let i = 0; i < n; i++) {
      const o = (s * n + i) * 3;
      const L = len[i];
      // standing locks rise off the scalp first and only then lean along the brush direction
      const lift = t * (1 - 0.42 * t * (1 - 0.6 * stand[i])), lay = (1.05 - 0.35 * stand[i]) * t * t;
      for (let k = 0; k < 3; k++) {
        const pk = P.array[i * 3 + k], nk = N.array[i * 3 + k], ck = comb[i * 3 + k];
        pos[o + k] = pk + L * (nk * lift + ck * lay);
        root[o + k] = pk;
        // strands lean along the comb direction: bend the shading normal the same way
        nrm[o + k] = nk * (1 - 0.35 * t) + ck * 0.35 * t;
      }
      tAttr[s * n + i] = L > 0.0004 ? t : 2.0;
      fAttr[s * n + i] = field[i] / 255;       // t > 1 culls shells where there is no hair
      si[(s * n + i) * 4] = B.HEAD;
      sw[(s * n + i) * 4] = 1;
    }
    for (let j = 0; j < srcIdx.length; j++) idx[s * srcIdx.length + j] = srcIdx[j] + s * n;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('hairRoot', new THREE.BufferAttribute(root, 3));
  geo.setAttribute('hairT', new THREE.BufferAttribute(tAttr, 1));
  geo.setAttribute('hairF', new THREE.BufferAttribute(fAttr, 1));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------- 2. Textures & materials
function imageTexture(uri, srgb) {
  if (!HAS_DOM || typeof Image === 'undefined') return null;
  const img = new Image();
  const tex = new THREE.Texture(img);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  img.onload = () => { tex.needsUpdate = true; };
  img.src = uri;
  return tex;
}

// Tiling skin micro-relief (pores and fine creases) as a tangent-space normal map.
function createPoreNormalTexture() {
  const S = 256;
  const c = makeCanvas(S, S);
  if (!c) return null;
  const h = new Float32Array(S * S);
  let seed = 1337;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let k = 0; k < 2600; k++) {
    const cx = rnd() * S, cy = rnd() * S, r = 1.1 + rnd() * 1.9, d = 0.5 + rnd() * 0.5;
    const r0 = Math.ceil(r * 2);
    for (let y = -r0; y <= r0; y++) for (let x = -r0; x <= r0; x++) {
      const g = Math.exp(-(x * x + y * y) / (r * r));
      const ix = ((Math.round(cx) + x) % S + S) % S, iy = ((Math.round(cy) + y) % S + S) % S;
      h[iy * S + ix] -= g * d;
    }
  }
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const hx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S];
    const hy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    const nx = -hx * 0.9, ny = hy * 0.9, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    const o = (y * S + x) * 4;
    img.data[o] = (nx / l * 0.5 + 0.5) * 255;
    img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255;
    img.data[o + 2] = (nz / l * 0.5 + 0.5) * 255;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 34);
  tex.anisotropy = 4;
  return tex;
}

// Whole-eye texture for the planar iris-forward UVs written by the asset build:
// sclera with soft veins and shaded rim, limbal ring, fibrous iris, pupil and a wet catch-light.
function createEyeTexture(style) {
  const S = 512;
  const c = makeCanvas(S, S);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const cx = S / 2, cy = S / 2;
  const sc = ctx.createRadialGradient(cx, cy, S * 0.12, cx, cy, S * 0.52);
  sc.addColorStop(0, '#f4f1ec');
  sc.addColorStop(0.55, '#ebe5de');
  sc.addColorStop(1, '#c9a9a0');
  ctx.fillStyle = sc;
  ctx.fillRect(0, 0, S, S);
  let seed = style === 'warm-brown' ? 19 : 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    let r = S * (0.50 - rnd() * 0.04), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    ctx.strokeStyle = `rgba(176,70,62,${0.10 + rnd() * 0.14})`;
    ctx.lineWidth = 0.6 + rnd() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    let aa = a;
    for (let k = 0; k < 7; k++) {
      aa += (rnd() - 0.5) * 0.5;
      r -= S * 0.03;
      x = cx + Math.cos(aa) * r; y = cy + Math.sin(aa) * r;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const R = S * 0.275;
  const pal = style === 'sea-green'
    ? { outer: '#2f5a55', mid: '#5b8f80', inner: '#9dbf9f', ring: '#16272a', fleck: '214,232,208', collar: '#b08a4a' }
    : style === 'ice-blue'
    ? { outer: '#2a5278', mid: '#4f86b4', inner: '#8fbcd9', ring: '#162536', fleck: '200,224,240', collar: '#b9a878' }
    : { outer: '#3b2414', mid: '#6b4424', inner: '#99683a', ring: '#1c110a', fleck: '196,150,96', collar: '#a8772f' };
  const ig = ctx.createRadialGradient(cx, cy, R * 0.25, cx, cy, R);
  ig.addColorStop(0, pal.inner);
  ig.addColorStop(0.55, pal.mid);
  ig.addColorStop(0.92, pal.outer);
  ig.addColorStop(1, pal.ring);
  ctx.fillStyle = ig;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 220; i++) {
    const a = rnd() * Math.PI * 2, r0 = R * (0.36 + rnd() * 0.12), r1 = R * (0.70 + rnd() * 0.26);
    ctx.strokeStyle = rnd() > 0.45 ? `rgba(${pal.fleck},${0.10 + rnd() * 0.22})` : `rgba(10,20,30,${0.10 + rnd() * 0.18})`;
    ctx.lineWidth = 0.7 + rnd() * 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a + (rnd() - 0.5) * 0.06) * r1, cy + Math.sin(a + (rnd() - 0.5) * 0.06) * r1);
    ctx.stroke();
  }
  const cg = ctx.createRadialGradient(cx, cy, R * 0.34, cx, cy, R * 0.52);
  cg.addColorStop(0, pal.collar); cg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.55; ctx.fillStyle = cg;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.52, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  // soft limbal ring and the lid's shadow across the top of the iris
  const lg = ctx.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.07);
  lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.55, 'rgba(18,24,34,0.55)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(cx, cy, R * 1.07, 0, Math.PI * 2); ctx.fill();
  const sh = ctx.createLinearGradient(0, cy - R * 1.1, 0, cy - R * 0.1);
  sh.addColorStop(0, 'rgba(20,14,12,0.50)'); sh.addColorStop(1, 'rgba(20,14,12,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(cx - R * 1.6, cy - R * 1.6, R * 3.2, R * 1.6);
  ctx.fillStyle = '#050608';
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.36, 0, Math.PI * 2); ctx.fill();
  // wet corneal catch-lights
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath(); ctx.ellipse(cx + R * 0.34, cy - R * 0.36, R * 0.13, R * 0.09, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(cx - R * 0.30, cy + R * 0.34, R * 0.07, R * 0.05, 0.4, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Fabric: heathered colour and a fine knit grain evaluated in the garment's rest space, so the
// weave stays glued to the cloth while it deforms and needs no UVs or texture download.
function fabricMaterial({ color, roughness, sheenColor, grain, heather, scale }) {
  const mat = new THREE.MeshPhysicalMaterial({
    color, roughness, metalness: 0, sheen: 0.45, sheenRoughness: 0.82, sheenColor: new THREE.Color(sheenColor),
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRestPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRestPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRestPos;
float bp2Hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bp2Noise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bp2Hash(i), bp2Hash(i + vec3(1,0,0)), f.x), mix(bp2Hash(i + vec3(0,1,0)), bp2Hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(bp2Hash(i + vec3(0,0,1)), bp2Hash(i + vec3(1,0,1)), f.x), mix(bp2Hash(i + vec3(0,1,1)), bp2Hash(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  float fine = bp2Noise(vRestPos * ${scale.toFixed(1)});
  float thread = bp2Noise(vRestPos * vec3(${(scale * 0.35).toFixed(1)}, ${(scale * 2.2).toFixed(1)}, ${(scale * 0.35).toFixed(1)}));
  float broad = bp2Noise(vRestPos * 14.0);
  float fade = clamp(1.0 - fwidth(vRestPos.y) * ${(scale * 0.9).toFixed(1)}, 0.0, 1.0);
  diffuseColor.rgb *= 1.0 + fade * (${heather.toFixed(3)} * (fine - 0.5) + ${grain.toFixed(3)} * (thread - 0.5)) + 0.05 * (broad - 0.5);
}`);
  };
  mat.customProgramCacheKey = () => `bp2-fabric-${scale}-${grain}-${heather}`;
  return mat;
}

function hairMaterial(pal) {
  const mat = new THREE.MeshStandardMaterial({ color: pal.hair, roughness: 0.40, metalness: 0.02 });
  const hi = new THREE.Color(pal.hairHighlight);
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 hairRoot;\nattribute float hairT;\nattribute float hairF;\nvarying vec3 vHairRoot;\nvarying float vHairT;\nvarying float vHairF;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHairRoot = hairRoot;\nvHairT = hairT;\nvHairF = hairF;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vHairRoot;
varying float vHairT;
varying float vHairF;
float bp2HairHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bp2HairNoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bp2HairHash(i), bp2HairHash(i + vec3(1,0,0)), f.x), mix(bp2HairHash(i + vec3(0,1,0)), bp2HairHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(bp2HairHash(i + vec3(0,0,1)), bp2HairHash(i + vec3(1,0,1)), f.x), mix(bp2HairHash(i + vec3(0,1,1)), bp2HairHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  if (vHairT > 1.0) discard;
  vec3 q = vHairRoot * 820.0;
  vec3 cell = floor(q);
  float r = bp2HairHash(cell);
  // jitter every strand inside its cell so the roots never line up into rows
  vec3 jit = vec3(bp2HairHash(cell + 3.1), bp2HairHash(cell + 5.7), bp2HairHash(cell + 9.2)) - 0.5;
  float d = length(fract(q) - 0.5 - jit * 0.55);
  // strands thin towards the tip and a share of them stop short, so outer shells are sparse
  float keep = step(d, 0.92 * (1.0 - 0.66 * vHairT)) * step(vHairT * 0.80, r + 0.16);
  vec3 q2 = vHairRoot * 300.0;
  float clump = bp2HairHash(floor(q2));
  keep *= step(vHairT * 0.55, clump + 0.35);
  // ragged, thinning hairline instead of a hard cap edge
  // whole strands drop out towards the hairline, along a softly wandering edge
  float edge = vHairF + (bp2HairNoise(vHairRoot * 150.0) - 0.5) * 0.30 + (bp2HairNoise(vHairRoot * 520.0) - 0.5) * 0.16;
  keep *= step(bp2HairHash(cell + 7.0), smoothstep(0.16, 0.66, edge) * 1.1);
  if (keep < 0.5) discard;
  float shade = mix(0.34, 1.12, pow(vHairT, 0.8));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${hi.r.toFixed(3)}, ${hi.g.toFixed(3)}, ${hi.b.toFixed(3)}), (r - 0.4) * 0.55 * vHairT) * shade;
}`);
  };
  mat.customProgramCacheKey = () => `bp2-hair-${pal.hairHighlight}`;
  return mat;
}

// ---------------------------------------------------------------------------- 3. Casual everyday palettes
const PRESETS = {
  // Nathan: fair skin, dark brown hair, sky-blue eyes; heather slate crew-neck tee, charcoal joggers, off-white sneakers.
  nathan: {
    skinTint: '#ffffff',
    hair: '#3a281c',
    hairHighlight: '#8f6a48',
    eyeStyle: 'sea-green',
    tee: '#4b6578',
    teeSheen: '#8aa5b8',
    teeCollar: '#42596b',
    lower: '#2f343c',
    lowerSheen: '#5b6470',
    shoeUpper: '#f1efe9',
    shoeSole: '#e4e0d6',
    shoeAccent: '#36434f',
    sock: '#f3f1ec',
    scale: 1.0,
  },
  // Cricket companion: warmer skin, near-black hair, brown eyes; off-white sports tee with green collar, slate track lowers.
  companion: {
    skinTint: '#e3bfa2',
    hair: '#17110f',
    hairHighlight: '#3d2e26',
    eyeStyle: 'warm-brown',
    tee: '#ede9df',
    teeSheen: '#ffffff',
    teeCollar: '#28523d',
    lower: '#333b42',
    lowerSheen: '#5d6872',
    shoeUpper: '#eceae4',
    shoeSole: '#d9d5cb',
    shoeAccent: '#28523d',
    sock: '#e9e7e1',
    scale: 0.985,
  },
};

// ---------------------------------------------------------------------------- 4. Skinned avatar
export class RealisticAvatar {
  // Rest-pose measurements, exposed for seat fitting, tests and capture scripts.
  static REST_INFO = { ...REST, headY: BONE_POS[B.HEAD].y, boneCount: AVATAR_META.bones.length };

  constructor(presetName = 'nathan') {
    const pal = PRESETS[presetName] || PRESETS.nathan;
    this.preset = presetName;
    this.group = new THREE.Group();
    this.group.name = `bp2-avatar-${presetName}`;
    this.textures = [];
    this.materials = [];
    this.geometries = [];          // shared asset geometry is cached module-wide and never disposed here

    const trackMat = (m) => { this.materials.push(m); return m; };
    const trackTex = (t) => { if (t) this.textures.push(t); return t; };
    const asset = loadAsset();

    const albedo = trackTex(imageTexture(AVATAR_ALBEDO_URI, true));
    const rough = trackTex(imageTexture(AVATAR_ROUGH_URI, false));
    const pores = trackTex(createPoreNormalTexture());
    const eyeTex = trackTex(createEyeTexture(pal.eyeStyle));

    const mats = {
      skin: trackMat(new THREE.MeshPhysicalMaterial({
        map: albedo,
        color: albedo ? pal.skinTint : new THREE.Color('#e8c2aa').multiply(new THREE.Color(pal.skinTint)),
        roughnessMap: rough,
        roughness: rough ? 0.96 : 0.54,
        normalMap: pores,
        normalScale: new THREE.Vector2(0.18, 0.18),
        metalness: 0,
        sheen: 0.36,
        sheenRoughness: 0.48,
        sheenColor: new THREE.Color('#f49a80'),
        specularIntensity: 0.52,
      })),
      // Sclera and iris stay slightly self-lit so the N8AO pass never blackens the eye sockets.
      eye: trackMat(new THREE.MeshPhysicalMaterial({
        map: eyeTex,
        color: eyeTex ? '#ffffff' : '#eeeae4',
        emissiveMap: eyeTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.20,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
      })),
      lash: trackMat(new THREE.MeshStandardMaterial({ color: '#1a1310', roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false })),
      hair: trackMat(hairMaterial(pal)),
      shirt: trackMat(fabricMaterial({ color: pal.tee, roughness: 0.91, sheenColor: pal.teeSheen, grain: 0.13, heather: 0.19, scale: 2600 })),
      shirtTrim: trackMat(fabricMaterial({ color: pal.teeCollar, roughness: 0.89, sheenColor: pal.teeSheen, grain: 0.22, heather: 0.10, scale: 2200 })),
      joggers: trackMat(fabricMaterial({ color: pal.lower, roughness: 0.93, sheenColor: pal.lowerSheen, grain: 0.13, heather: 0.17, scale: 2400 })),
      sock: trackMat(fabricMaterial({ color: pal.sock, roughness: 0.95, sheenColor: '#ffffff', grain: 0.14, heather: 0.04, scale: 1800 })),
      shoeUpper: trackMat(new THREE.MeshPhysicalMaterial({ color: pal.shoeUpper, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.6 })),
      shoeSole: trackMat(new THREE.MeshStandardMaterial({ color: pal.shoeSole, roughness: 0.78 })),
      shoeAccent: trackMat(new THREE.MeshStandardMaterial({ color: pal.shoeAccent, roughness: 0.70 })),
      shoeLace: trackMat(new THREE.MeshStandardMaterial({ color: '#fbfaf6', roughness: 0.9 })),
    };

    // ---- 1. Skeleton from the asset's rest joints ----
    const bones = AVATAR_META.bones.map((b) => { const bone = new THREE.Bone(); bone.name = b.name; return bone; });
    const byName = new Map(AVATAR_META.bones.map((b, i) => [b.name, i]));
    AVATAR_META.bones.forEach((b, i) => {
      if (b.parent === null) { bones[i].position.copy(BONE_POS[i]); return; }
      const pi = byName.get(b.parent);
      bones[i].position.copy(BONE_POS[i]).sub(BONE_POS[pi]);
      bones[pi].add(bones[i]);
    });
    this.bones = bones;
    this.hips = bones[B.HIPS];
    this.spine = bones[B.SPINE];
    this.spine1 = bones[B.SPINE1];
    this.spine2 = bones[B.SPINE2];
    this.neck = bones[B.NECK];
    this.head = bones[B.HEAD];

    const makeArm = (side, iClav, iU, iF, iH) => {
      const hand = bones[iH];
      // Grip socket in the palm, between the index and little-finger knuckles, facing the thigh.
      const key = side < 0 ? 'L' : 'R';
      const mid = new THREE.Vector3(...LM['index' + key]).add(new THREE.Vector3(...LM['pinky' + key])).multiplyScalar(0.5);
      const socket = new THREE.Group();
      socket.position.copy(mid).sub(BONE_POS[iH]).multiplyScalar(0.82);
      socket.position.x += -side * 0.026;
      hand.add(socket);
      // Finger curl: knuckle and mid-finger bones hinge about the knuckle line, closing on the palm.
      const axis = new THREE.Vector3(...LM['index' + key]).sub(new THREE.Vector3(...LM['pinky' + key])).normalize();
      if (new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, -1, 0)).x * -side < 0) axis.negate();
      const fingers = { grip: bones[B['GRIP_' + key]], mid: bones[B['MID_' + key]], thumb: bones[B['THUMB_' + key]], axis, side };
      return { clavicle: bones[iClav], shoulder: bones[iU], elbow: bones[iF], wrist: hand, socket, fingers };
    };
    this.armL = makeArm(-1, B.CLAV_L, B.UARM_L, B.FARM_L, B.HAND_L);
    this.armR = makeArm(1, B.CLAV_R, B.UARM_R, B.FARM_R, B.HAND_R);
    this.legL = { hip: bones[B.THIGH_L], knee: bones[B.SHIN_L], ankle: bones[B.FOOT_L] };
    this.legR = { hip: bones[B.THIGH_R], knee: bones[B.SHIN_R], ankle: bones[B.FOOT_R] };
    this.eyes = [bones[B.EYE_L], bones[B.EYE_R]];
    this.eyelids = [bones[B.LID_L], bones[B.LID_R]];

    // Slight uniform scale differentiates the companion; the skeleton lives under a scaled root.
    this.rig = new THREE.Group();
    this.rig.scale.setScalar(pal.scale);
    this.group.add(this.rig);
    this.rig.add(this.hips);
    this.group.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(bones);

    // ---- 2. Bind the sculpted skinned meshes ----
    this.meshes = {};
    for (const [name, part] of Object.entries(asset.meshes)) {
      if (name === 'hair') continue;               // scalp patch only seeds the shells
      const mesh = new THREE.SkinnedMesh(part.geo, mats[part.material]);
      mesh.name = `bp2-${name}`;
      mesh.castShadow = name !== 'lashes';
      mesh.receiveShadow = name !== 'lashes' && name !== 'eyes';
      mesh.frustumCulled = false;                  // prevent bounding-box pop during sitting/car-attach
      mesh.bind(this.skeleton);
      this.rig.add(mesh);
      this.meshes[name] = mesh;
    }
    this.skinMesh = this.meshes['skin.skin'];
    this.hairMesh = this.meshes.hairShells;
    // Aliases kept for the earlier API and tests.
    this.teeMesh = this.meshes['shirt.shirt'];
    this.bareBodyMesh = this.skinMesh;
    this.lowerMesh = this.meshes.joggers;

    // ---- 3. Dynamic animation & spring inertialisation state ----
    this.walkPhase = 0;
    this.speedBlend = 0;
    this.runBlend = 0;
    this.crouchBlend = 0;
    this.airBlend = 0;
    this.turnSpring = { value: 0, velocity: 0 };
    this.yawSpring = { value: 0, velocity: 0 };
    this.pelvisDropSmooth = 0;
    this.pivotPhase = 0;
    this.pivotBlend = 0;
    this.accelLean = 0;
    this.footGroundL = null;
    this.footGroundR = null;
    this._footLockL = { active: false, x: 0, y: 0, z: 0, blend: 0, slope: 0 };
    this._footLockR = { active: false, x: 0, y: 0, z: 0, blend: 0, slope: 0 };
    this.blinkTimer = 2.6;
    this.blinkAmount = 0;
    this.idleTime = 0;
    this.visualYaw = 0;
    this.visible = false;
    this.group.visible = false;

    // Reusable scratch vectors for zero-GC per-frame IK
    this._vRoot = new THREE.Vector3();
    this._vTarget = new THREE.Vector3();
    this._vPole = new THREE.Vector3();
    this._vMid = new THREE.Vector3();
    this._vEnd = new THREE.Vector3();
    this._qParentInv = new THREE.Quaternion();
    this._qBoneWorld = new THREE.Quaternion();
  }

  setVisible(on) {
    this.visible = Boolean(on);
    this.group.visible = this.visible;
  }

  // First-person views (in-car driver camera) hide the parts that would sit in front of the lens.
  setFirstPerson(on) {
    this.firstPerson = Boolean(on);
    for (const name of ['hairShells', 'eyes', 'lashes']) {
      if (this.meshes[name]) this.meshes[name].visible = !this.firstPerson;
    }
    // Collapse the head onto the neck joint (the usual first-person trick) so the camera can sit
    // inside it without seeing the face from behind.
    this.head.scale.setScalar(this.firstPerson ? 0.001 : 1);
  }

  // Close the hands: 0 = relaxed open curl, 1 = full grip around a bat handle or wheel rim.
  setGrip(left = 0, right = left) {
    for (const [arm, amount] of [[this.armL, left], [this.armR, right]]) {
      const f = arm.fingers, g = clamp(amount, -0.3, 1);   // below zero flattens the relaxed curl
      f.grip.quaternion.setFromAxisAngle(f.axis, g * 1.05);
      f.mid.quaternion.setFromAxisAngle(f.axis, g * 1.25);
      const gt = Math.max(0, g);
      f.thumb.rotation.set(0, f.side * gt * 0.55, f.side * gt * -0.25);
    }
  }

  _updateBlink(dt, lookYaw = 0, lookPitch = 0) {
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkTimer = 2.6 + Math.random() * 3.4;
      this._blinking = 0.15;
    }
    if (this._blinking > 0) {
      this._blinking = Math.max(0, this._blinking - dt);
      this.blinkAmount = Math.sin((this._blinking / 0.15) * Math.PI);
    } else {
      this.blinkAmount = 0;
    }
    // Upper lids pivot about the eye centre; negative pitch sweeps them down over the cornea.
    const lidPitch = -LID_REST - this.blinkAmount * LID_CLOSE;
    for (const lid of this.eyelids) lid.rotation.x = lidPitch;
    for (const eye of this.eyes) {
      eye.rotation.x = clamp(lookPitch * 0.24, -0.18, 0.18);
      eye.rotation.y = clamp(lookYaw * 0.28, -0.22, 0.22);
    }
  }

  _zeroJoints() {
    for (const b of this.bones) b.rotation.set(0, 0, 0);
    this.hips.position.set(0, REST.hipsY, 0);
  }

  // Instantly snap visual yaw, locomotion springs, and terrain foot-IK targets on teleport / fast-travel
  // so feet NEVER stretch across floors or fold upward after an elevation jump!
  snapPose(position, yaw = this.visualYaw) {
    if (position) this.group.position.set(position.x, position.y, position.z);
    if (Number.isFinite(yaw)) {
      this.visualYaw = yaw;
      this.group.rotation.set(0, yaw, 0);
    }
    this.yawSpring.value = this.visualYaw;
    this.yawSpring.velocity = 0;
    this.turnSpring.value = 0;
    this.turnSpring.velocity = 0;
    this.speedBlend = 0;
    this.runBlend = 0;
    this.crouchBlend = 0;
    this.airBlend = 0;
    this.footGroundL = null;
    this.footGroundR = null;
    this._footLockL.active = false;
    this._footLockL.blend = 0;
    this._footLockL.slope = 0;
    this._footLockR.active = false;
    this._footLockR.blend = 0;
    this._footLockR.slope = 0;
    this.pelvisDropSmooth = 0;
    this.pivotPhase = 0;
    this.pivotBlend = 0;
    this.accelLean = 0;
    this._zeroJoints();
    this.group.updateMatrixWorld(true);
  }

  // Analytical 2-Bone IK solver directly driving an arm or leg bone chain in world space!
  // Used for steering wheel rim grip, door handle grab, cricket bat grip, and uneven-terrain foot placement!
  // Orient a hand so its fingers run along `fingersLocal` and its palm faces `palmLocal` (both in
  // avatar space). Half of the long-axis twist is handed to the forearm, as pronation really
  // works, so the wrist does not wring like a candy wrapper.
  aimHand(arm, fingersLocal, palmLocal, weight = 1.0) {
    if (weight <= 0.001) return;
    const side = arm.fingers.side;
    const f1 = fingersLocal.clone().normalize();
    const p1 = palmLocal.clone().addScaledVector(f1, -palmLocal.dot(f1)).normalize();
    const f0 = new THREE.Vector3(0, -1, 0), p0 = new THREE.Vector3(-side, 0, 0);
    const b0 = new THREE.Matrix4().makeBasis(f0, p0, new THREE.Vector3().crossVectors(f0, p0));
    const b1 = new THREE.Matrix4().makeBasis(f1, p1, new THREE.Vector3().crossVectors(f1, p1));
    const want = new THREE.Quaternion().setFromRotationMatrix(b1.multiply(b0.transpose()));
    this.group.updateMatrixWorld(true);
    const gq = this.group.getWorldQuaternion(new THREE.Quaternion());
    const toLocal = () => arm.elbow.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(gq).multiply(want);
    let q = toLocal();
    // swing-twist split about the forearm's long (Y) axis
    const twist = new THREE.Quaternion(0, q.y, 0, q.w);
    if (twist.lengthSq() > 1e-8) {
      twist.normalize();
      const half = new THREE.Quaternion().slerp(twist, 0.5 * weight);
      arm.elbow.quaternion.multiply(half);
      arm.elbow.updateMatrixWorld(true);
      q = toLocal();
    }
    if (weight >= 0.999) arm.wrist.quaternion.copy(q);
    else arm.wrist.quaternion.slerp(q, weight);
  }

  applyTwoBoneIKWorld(upperBone, lowerBone, lenA, lenB, worldTarget, worldPoleDir, weight = 1.0) {
    if (weight <= 0.001) return;
    // Knees fold towards the bone's front (-Z); elbows fold towards its back. For arms the
    // biceps must therefore face away from the elbow pole or the whole arm is wrung 180 degrees.
    const isArm = upperBone === this.armL.shoulder || upperBone === this.armR.shoulder;
    const facing = isArm ? this._vPole.copy(worldPoleDir).negate() : worldPoleDir;
    this.group.updateMatrixWorld(true);
    upperBone.getWorldPosition(this._vRoot);
    const ik = solveTwoBoneIK(this._vRoot, worldTarget, worldPoleDir, lenA, lenB, this._vMid, this._vEnd);

    // Upper bone world orientation -> local quaternion
    aimBoneQuaternion(ik.upperDir, facing, true, this._qBoneWorld);
    upperBone.parent.getWorldQuaternion(this._qParentInv).invert();
    const localUpper = this._qParentInv.clone().multiply(this._qBoneWorld);
    if (weight >= 0.999) upperBone.quaternion.copy(localUpper);
    else upperBone.quaternion.slerp(localUpper, weight);
    upperBone.updateMatrixWorld(true);

    // Lower bone world orientation -> local quaternion
    aimBoneQuaternion(ik.lowerDir, facing, true, this._qBoneWorld);
    upperBone.getWorldQuaternion(this._qParentInv).invert();
    const localLower = this._qParentInv.clone().multiply(this._qBoneWorld);
    if (weight >= 0.999) lowerBone.quaternion.copy(localLower);
    else lowerBone.quaternion.slerp(localLower, weight);
    lowerBone.updateMatrixWorld(true);
  }

  // ---- Mode 1: Biomechanical Walking, Athletic Sprinting, World-Space Foot-Locking IK, Crouch & Jump ----
  updateLocomotion(dt, {
    position,
    yaw,
    pitch = 0,
    velocity = { x: 0, y: 0, z: 0 },
    onGround = true,
    crouching = false,
    running = false,
    turnRate = 0,
    forwardAccel = 0,
    landDip = 0,
    rain = 0,
    walker = null,
    bodyLean = null,
    naturalGait = false,
  }) {
    this.idleTime += dt;
    const hSpeed = Math.hypot(velocity.x, velocity.z);
    const moveTarget = clamp(hSpeed / 1.75, 0, 1);
    const runTarget = running && hSpeed > 2.3 ? clamp((hSpeed - 2.1) / 2.2, 0, 1) : 0;
    this.speedBlend = damp(this.speedBlend, moveTarget, 9.0, dt);
    this.runBlend = damp(this.runBlend, runTarget, 8.2, dt);
    this.crouchBlend = damp(this.crouchBlend, crouching ? 1 : 0, 11, dt);
    this.airBlend = damp(this.airBlend, onGround ? 0 : 1, 13, dt);

    // Critically damped springs for smooth athletic yaw turn, head-lead anticipation & corner banking!
    const ts = springDamper(this.turnSpring.value, this.turnSpring.velocity, clamp(turnRate, -2.8, 2.8), 0.12, dt);
    this.turnSpring = ts;
    const ys = springDamperAngle(this.visualYaw, this.yawSpring.velocity, yaw, 0.08, dt);
    this.visualYaw = ys.value;
    this.yawSpring.velocity = ys.velocity;
    // Natural start/stop momentum transfer (subtle forward launch lean, upright braking catch!)
    this.accelLean = damp(this.accelLean, clamp(forwardAccel * 0.018, -0.082, 0.092), 8.2, dt);

    // Turn-in-place subtle foot-pivot step so turning while stationary never looks like a stiff turntable!
    const wantPivot = onGround && moveTarget < 0.18 && Math.abs(turnRate) > 0.25 ? clamp(Math.abs(turnRate) / 1.4, 0, 1) : 0;
    this.pivotBlend = damp(this.pivotBlend, wantPivot, 10, dt);
    if (this.pivotBlend > 0.01) {
      this.pivotPhase += dt * (4.4 + Math.min(3.5, Math.abs(turnRate) * 1.8));
    }

    // Distance-coupled gait phase so stride matches ground speed cleanly + natural stop-step settling!
    // One full cycle = two steps; matched to hip swing & world-space stance foot-locking below.
    const strideLen = naturalGait ? (1.36 + this.runBlend * 1.02) : (1.28 + this.runBlend * 0.86);
    if (onGround && hSpeed > 0.06) {
      this.walkPhase += (hSpeed * dt / strideLen) * Math.PI * 2;
    } else if (onGround && this.speedBlend > 0.015 && moveTarget < 0.14) {
      // Smoothly bring trailing foot beside planted foot when settling to a stop (no mid-stride freeze!)
      const nearestStand = Math.round(this.walkPhase / Math.PI) * Math.PI;
      this.walkPhase = damp(this.walkPhase, nearestStand, 6.5, dt);
    }

    this.group.position.set(position.x, position.y, position.z);
    if (bodyLean) {
      // Opt-in whole-body lean { pitch, roll } in radians (Lake City: into turns and along the walked grade; positive
      // roll leans left, negative pitch leans forward), set before the world-space foot IK below so planted feet stay
      // on the ground while the body pivots over them.
      this.group.rotation.set(bodyLean.pitch || 0, this.visualYaw, bodyLean.roll || 0, 'YXZ');
    } else {
      this.group.rotation.set(0, this.visualYaw, 0);
    }

    const p = this.walkPhase;
    const m = this.speedBlend;
    const r = this.runBlend;
    const c = this.crouchBlend;
    const air = this.airBlend;
    const pv = this.pivotBlend;
    const landComp = clamp((landDip || 0) * 3.6, 0, 0.42);
    const rainTuck = clamp(rain || 0, 0, 1) * 0.065;
    const climbing = onGround && velocity.y > 0.14 ? clamp(velocity.y / 1.1, 0, 1) : 0;
    const breath = Math.sin(this.idleTime * 1.55);
    // Natural relaxed asymmetric weight shift & slow scenic lakeside gaze while standing idle
    const idleShift = (Math.sin(this.idleTime * 0.54) * 0.72 + Math.sin(this.idleTime * 0.23 + 1.1) * 0.28) * (1 - m);
    const idleLookY = (Math.sin(this.idleTime * 0.36) * 0.095 + Math.sin(this.idleTime * 0.17 + 2.3) * 0.065) * (1 - m);
    const idleLookX = Math.sin(this.idleTime * 0.29 + 0.7) * 0.030 * (1 - m);

    const crouchDrop = c * 0.28 + landComp * 0.18;
    this._zeroJoints();

    if (naturalGait) {
      // Biomechanical walking (inverted pendulum) & athletic running (spring-mass with flight phase):
      //  - Walking: COM vaults HIGHEST at mid-stance (p = 0, pi) and dips smoothly at double-support (p = pi/2, 3pi/2),
      //    so the stance leg passes straight (~10 deg knee) without triggering pelvis-drop crouch.
      //  - Running: COM compresses at mid-stance (p = 0, pi) and springs UPWARD into airborne flight (p = pi/2, 3pi/2).
      const walkBob = -0.020 + 0.017 * Math.cos(2 * p - 0.16);   // -0.003 m mid-stance vault .. -0.037 m heel strike
      // Running spring-mass vertical arc: flight apex peaks shortly after toe-off launch (~1.45 rad),
      // descends smoothly into midfoot strike (~2.15 rad) so the foot touches down on time with 0 pelvis drop,
      // compresses elastically at mid-stance (~3.02 rad), and springs upward through toe-off (~4.13 rad).
      const runBob = -0.044 - 0.032 * Math.cos(2 * p + 0.25);    // -0.076 m mid-stance cushion .. -0.012 m flight apex
      const bob = (walkBob * (1 - r) + runBob * r) * m + Math.abs(Math.sin(this.pivotPhase)) * 0.009 * pv;

      this.hips.position.set(
        Math.cos(p) * (0.021 - r * 0.011) * m + idleShift * 0.018,
        REST.hipsY - crouchDrop + bob - (1 - m) * 0.0032 * breath,
        0,
      );
      // Anatomically signed pelvic rotation: -sin(p) advances the swing-side hip forward (-Z);
      // +cos(p) drops the swing-side hip slightly (Trendelenburg list).
      this.hips.rotation.set(
        -c * 0.16 - r * 0.065 * m - m * 0.015 * (1 - r) - climbing * 0.10 - landComp * 0.14 - this.accelLean * 0.28,
        -Math.sin(p) * (0.068 + r * 0.052) * m + Math.sin(this.pivotPhase) * 0.04 * pv,
        Math.cos(p) * (0.034 - r * 0.010) * m + idleShift * 0.022,
      );

      // Tall, proud upright walk (~1.5 deg lean) and poised athletic run (~9 deg total lean, open chest).
      // Thoracic counter-rotation (+sin(p)) opposes pelvic yaw so the ribcage drives the opposite arm forward.
      const forwardLean = -(c * 0.22 + r * 0.105 * m + m * 0.022 * (1 - r) + climbing * 0.13 + landComp * 0.16 + rainTuck + this.accelLean * 0.62);
      const counterTwist = Math.sin(p) * (0.095 + r * 0.110) * m;
      const turnBank = -clamp(ts.value, -1.8, 1.8) * (0.065 + r * 0.070) * m;
      const bankRoll = (bodyLean?.spineBank ?? 1) * turnBank - Math.cos(p) * (0.030 - r * 0.008) * m - idleShift * 0.016;
      this.spine.rotation.set(forwardLean * 0.36 + breath * 0.011 * (1 - m), counterTwist * 0.35 + clamp(ts.value * 0.06, -0.10, 0.10), bankRoll * 0.40);
      this.spine1.rotation.set(forwardLean * 0.36 + breath * 0.015 * (1 - m), counterTwist * 0.40 + clamp(ts.value * 0.08, -0.14, 0.14), bankRoll * 0.35);
      this.spine2.rotation.set(forwardLean * 0.28 + breath * 0.010 * (1 - m), counterTwist * 0.25, bankRoll * 0.25);

      // Horizon-stabilized head & neck: eyes stay calm and level while running, anticipating turns smoothly.
      const totalTorsoPitch = forwardLean + this.hips.rotation.x;
      this.neck.rotation.set(
        clamp(pitch * 0.34, -0.32, 0.32) - totalTorsoPitch * 0.56 - rainTuck * 0.65 + idleLookX * 0.45,
        clamp(ts.value * 0.22, -0.32, 0.32) + idleLookY * 0.42 - counterTwist * 0.25,
        -bankRoll * 0.40,
      );
      this.head.rotation.set(
        clamp(pitch * 0.44, -0.42, 0.42) - totalTorsoPitch * 0.28 + breath * 0.009 - rainTuck * 0.45 + idleLookX * 0.55,
        idleLookY * 0.58 + clamp(ts.value * 0.18, -0.26, 0.26),
        -bankRoll * 0.20,
      );
      this._updateBlink(dt, ts.value * 0.48 + idleLookY * 1.4, pitch + idleLookX);

      // Leg kinematics: clean relaxed walk swing blended seamlessly into athletic track-style run swing
      // (tight rear heel-kick recovery -> high forward knee drive -> active paw-back midfoot descent).
      for (const [leg, ph, pvPh, side] of [[this.legL, p, this.pivotPhase, -1], [this.legR, p + Math.PI, this.pivotPhase + Math.PI, 1]]) {
        const s = Math.sin(ph);
        const cosP = Math.cos(ph);
        const lift = Math.max(0, cosP);
        const heelStrike = Math.max(0, s) * Math.max(0, -cosP);
        const toeOff = Math.max(0, -s) * Math.max(0, cosP + 0.35);
        const loading = Math.max(0, s) * Math.max(0, -cosP);
        const pvLift = Math.max(0, Math.sin(pvPh)) * pv;
        const idleRelax = Math.max(0, side * idleShift) * 0.085;

        // Walk leg angles (natural brisk stroll: smooth 48-55 deg mid-swing knee, toes actively dorsiflexed to clear floor)
        const wHip = (s > 0 ? s * (0.34 - c * 0.08 + climbing * 0.24) : s * (0.28 - c * 0.08)) + lift * 0.06;
        const wKnee = lift * lift * (0.76 + climbing * 0.50) + toeOff * 0.24 + loading * 0.14;
        const wAnkle = heelStrike * 0.22 - toeOff * 0.16 + lift * 0.24;

        // Run leg angles (psi in [0, 2pi]: toe-off ~4.13 -> heel-kick ~5.25 -> flight knee-drive ~1.05 -> paw-back strike ~2.15)
        const psi = ((ph % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        // Smooth circular bump helper centered at angle c0 with half-width hw
        const bump = (c0, hw) => {
          const d = Math.atan2(Math.sin(psi - c0), Math.cos(psi - c0));
          const x = clamp(1 - Math.abs(d) / hw, 0, 1);
          return x * x * (3 - 2 * x);
        };
        const rHip = 0.18 + 0.62 * Math.sin(psi - 0.35) + 0.20 * bump(1.05, 1.10) - 0.14 * bump(4.25, 0.90);
        // Dynamic heel recovery behind hip (psi ~5.30, peaks ~1.58 rad = 91 deg for brisk 16 km/h run) flowing into
        // tucked knee-drive during flight (psi ~0.95, ~1.18 rad) and unfolding smoothly into midfoot strike (psi ~2.15)
        const rKnee = 0.22 + 1.36 * bump(5.35, 1.75) + 0.94 * bump(0.90, 1.35) + 0.34 * bump(3.14, 0.90);
        // Springy athletic ankle: plantarflexed on push-off (4.13), dorsiflexed through swing & midfoot strike
        const rAnkle = -0.34 * bump(4.15, 0.72) + 0.22 * bump(0.70, 1.55) + 0.06 * bump(2.15, 0.70);

        const hipFlex = (wHip * (1 - r) + rHip * r) * m
          + pvLift * 0.22 + idleRelax * 0.65 + c * 0.78 + landComp * 0.42 + air * (side < 0 ? 0.58 : -0.18);
        const kneeFlex = (wKnee * (1 - r) + rKnee * r) * m
          + pvLift * 0.42 + idleRelax + c * 1.18 + landComp * 0.68 + air * (side < 0 ? 0.90 : 0.48) + 0.04;
        const anklePitch = (wAnkle * (1 - r) + rAnkle * r) * m - pvLift * 0.14 - c * 0.36 - landComp * 0.22;

        // Clean natural track width (slight adduction running, never knock-kneed walking)
        const adduct = -side * (0.012 + 0.008 * m + 0.012 * r * m);
        leg.hip.rotation.set(hipFlex, side * (0.065 * (1 - m) + 0.025 * m * (1 - r)) + Math.sign(turnRate || 0) * pvLift * 0.14, adduct);
        leg.knee.rotation.set(-kneeFlex, 0, 0);
        leg.ankle.rotation.set(anklePitch, 0, -adduct);
        if (bodyLean) {
          leg.ankle.rotation.x -= bodyLean.pitch || 0;
          leg.ankle.rotation.z -= bodyLean.roll || 0;
        }
      }

      // Natural walking pendulum arms & crisp track-form running arm pump (90 deg elbows close to ribs, cheek-to-hip)
      const armFwd = 0.34 + r * 0.40, armBack = 0.28 + r * 0.48;
      for (const [arm, ph, side] of [[this.armL, p + Math.PI, -1], [this.armR, p, 1]]) {
        const s = Math.sin(ph);
        const sLag = Math.sin(ph - 0.38);
        const shPitch = (s > 0 ? s * armFwd : s * armBack) * m + air * 0.40 - c * 0.10 - 0.03 * (1 - r);
        const walkElbow = 0.16 + (0.06 + Math.max(0, sLag) * 0.24) * m;
        const runElbow = 1.44 + s * 0.18;   // ~72 deg back (hip pocket) -> ~93 deg forward (cheek drive)
        const elbowBend = walkElbow * (1 - r * m) + runElbow * (r * m) + air * 0.45 + landComp * 0.20 + rainTuck * 1.4;
        arm.clavicle.rotation.set(
          rainTuck * 0.4 + r * 0.04 * m,
          side * s * (0.045 + r * 0.045) * m,
          side * (0.018 + breath * 0.007 * (1 - m) + rainTuck * 0.5),
        );
        arm.shoulder.rotation.set(
          shPitch,
          side * (-0.05 - r * 0.08 * m - Math.max(0, s) * 0.05 * r * m),
          side * (0.048 + r * 0.022 * m + air * 0.20 + landComp * 0.16),
        );
        arm.elbow.rotation.set(elbowBend, 0, -side * (0.03 + r * 0.09 * m));
        arm.wrist.rotation.set((r * 0.06 + sLag * 0.045 * (1 - r)) * m, 0, 0);
      }
      this.setGrip(0.12 + 0.48 * r * m);
    } else {
      // Organic asymmetric double-frequency vertical COM bounce (sharper heel-strike load, smooth mid-stance rise!)
      const stanceRise = Math.pow(Math.abs(Math.sin(p - 0.14)), 1.28);
      const bob = (stanceRise * (0.023 + r * 0.044) - 0.005 * m) * m + Math.abs(Math.sin(this.pivotPhase)) * 0.009 * pv;
      const runDrop = r * 0.045 * m; // lower athletic COM when sprinting!

      this.hips.position.set(
        Math.cos(p) * (0.019 - r * 0.007) * m + idleShift * 0.018,
        REST.hipsY - crouchDrop - runDrop + bob - (1 - m) * 0.0032 * breath,
        0,
      );
      // Natural pelvic yaw twist + subtle Trendelenburg hip drop on swing side!
      this.hips.rotation.set(
        -c * 0.16 - r * 0.14 * m - climbing * 0.12 - landComp * 0.14 - this.accelLean * 0.35,
        Math.sin(p) * (0.082 + r * 0.064) * m + Math.sin(this.pivotPhase) * 0.04 * pv,
        Math.cos(p) * (0.038 - r * 0.008) * m + idleShift * 0.024,
      );

      // Distributed multi-segment thoracic spine counter-rotation, athletic forward lean & braking momentum!
      const forwardLean = -(c * 0.22 + r * 0.20 * m + m * 0.042 + climbing * 0.15 + landComp * 0.18 + rainTuck + this.accelLean * 0.78);
      const counterTwist = -Math.sin(p) * (0.120 + r * 0.105) * m;
      // bodyLean.spineBank (opt-in, default 1) scales the torso's own turn bank, e.g. to keep the head level over a body
      // that already leans into the turn from the feet.
      const turnBank = -clamp(ts.value, -1.8, 1.8) * (0.072 + r * 0.078) * m;
      const bankRoll = (bodyLean?.spineBank ?? 1) * turnBank - Math.cos(p) * 0.034 * m - idleShift * 0.016;
      this.spine.rotation.set(forwardLean * 0.38 + breath * 0.011 * (1 - m), counterTwist * 0.35 + clamp(ts.value * 0.06, -0.10, 0.10), bankRoll * 0.40);
      this.spine1.rotation.set(forwardLean * 0.36 + breath * 0.015 * (1 - m), counterTwist * 0.40 + clamp(ts.value * 0.08, -0.14, 0.14), bankRoll * 0.35);
      this.spine2.rotation.set(forwardLean * 0.26 + breath * 0.010 * (1 - m), counterTwist * 0.25, bankRoll * 0.25);

      // Head-first turn anticipation: neck, head & eyes lead every turn naturally before shoulders catch up!
      this.neck.rotation.set(
        clamp(pitch * 0.34, -0.32, 0.32) - forwardLean * 0.46 - rainTuck * 0.65 + idleLookX * 0.45,
        clamp(ts.value * 0.22, -0.32, 0.32) + idleLookY * 0.42,
        -bankRoll * 0.35,
      );
      this.head.rotation.set(
        clamp(pitch * 0.44, -0.42, 0.42) + breath * 0.009 - rainTuck * 0.45 + idleLookX * 0.55,
        idleLookY * 0.58 + clamp(ts.value * 0.18, -0.26, 0.26),
        0,
      );
      this._updateBlink(dt, ts.value * 0.48 + idleLookY * 1.4, pitch + idleLookX);

      // Leg gait. s > 0 while the thigh is ahead of the body, s < 0 while it trails; cos(ph) > 0 is
      // the swing half of the cycle. Includes subtle turn-in-place foot-pivot stepping, landing knee absorption & idle ease!
      const flexAmp = 0.37 + r * 0.36 - c * 0.10 + climbing * 0.26;     // forward of the hip
      const extAmp = 0.34 + r * 0.05 - c * 0.10;                        // behind the hip
      const kneeDrive = 0.80 + r * 0.95 + climbing * 0.58;
      for (const [leg, ph, pvPh, side] of [[this.legL, p, this.pivotPhase, -1], [this.legR, p + Math.PI, this.pivotPhase + Math.PI, 1]]) {
        const s = Math.sin(ph);
        const cosP = Math.cos(ph);
        const lift = Math.max(0, cosP);                 // swing: foot off the ground
        const heelStrike = Math.max(0, s) * Math.max(0, -cosP);
        const toeOff = Math.max(0, -s) * Math.max(0, cosP + 0.35);      // late stance into early swing
        const loading = Math.max(0, s) * Math.max(0, -cosP);            // weight acceptance just after contact
        const pvLift = Math.max(0, Math.sin(pvPh)) * pv;
        const idleRelax = Math.max(0, side * idleShift) * 0.085;

        const hipFlex = ((s > 0 ? s * flexAmp : s * extAmp) + lift * (0.10 + r * 0.20)) * m
          + pvLift * 0.22 + idleRelax * 0.65 + c * 0.78 + landComp * 0.42 + air * (side < 0 ? 0.58 : -0.18);
        // sprinting: the lead shin hangs under a high thigh until just before contact (no mid-air splits)
        const carry = Math.max(0, s) * Math.max(0, cosP + 0.6) * r;
        const kneeFlex = (lift * lift * kneeDrive + carry * 0.95 + toeOff * (0.22 + r * 0.65) + loading * (0.18 + r * 0.14)) * m
          + pvLift * 0.42 + idleRelax + c * 1.18 + landComp * 0.68 + air * (side < 0 ? 0.90 : 0.48) + 0.05;
        const anklePitch = (heelStrike * 0.29 - toeOff * (0.34 + r * 0.15) - lift * 0.06) * m - pvLift * 0.14 - c * 0.36 - landComp * 0.22;

        // Feet track close to the line of travel (narrow step width), a touch wider when standing still.
        const adduct = -side * (0.030 + 0.014 * m);
        leg.hip.rotation.set(hipFlex, side * (0.075 * (1 - m) + 0.03 * m) + Math.sign(turnRate || 0) * pvLift * 0.14, adduct);
        leg.knee.rotation.set(-kneeFlex, 0, 0);
        leg.ankle.rotation.set(anklePitch, 0, -adduct);
        // Under an opt-in body lean the ankles flex against it, so the soles stay parallel to the ground.
        if (bodyLean) {
          leg.ankle.rotation.x -= bodyLean.pitch || 0;
          leg.ankle.rotation.z -= bodyLean.roll || 0;
        }
      }

      // Arm swing opposes the legs with natural delayed forearm follow-through, landing counterbalance & rain posture!
      const armFwd = 0.32 + r * 0.42, armBack = 0.36 + r * 0.50;
      for (const [arm, ph, side] of [[this.armL, p + Math.PI, -1], [this.armR, p, 1]]) {
        const s = Math.sin(ph);
        const sLag = Math.sin(ph - 0.32);
        const shPitch = (s > 0 ? s * armFwd : s * armBack) * m + air * 0.40 - c * 0.10 - 0.04 * (1 - r);
        const elbowBend = 0.09 + (0.05 + Math.max(0, sLag) * 0.29) * m * (1 - r) + r * m * (1.30 + s * 0.22) + air * 0.50 + landComp * 0.22 + rainTuck * 1.4;
        arm.clavicle.rotation.set(rainTuck * 0.4, -s * 0.058 * m, side * (0.022 + breath * 0.008 * (1 - m) + rainTuck * 0.5));
        arm.shoulder.rotation.set(shPitch, side * (-0.05 - r * 0.10 * m), side * (0.052 + r * 0.02 * m + air * 0.22 + landComp * 0.18));
        arm.elbow.rotation.set(elbowBend, 0, -side * (0.04 + r * 0.14 * m));
        arm.wrist.rotation.set((r * 0.10 + sLag * 0.055 * (1 - r)) * m, 0, 0);
      }
      this.setGrip(0.06 + 0.54 * r * m);       // relaxed natural curl walking, loose fists sprinting
    }

    // ---- 5-Stage World-Space Foot-Locking, Ground-Slope Sneakers & Uneven Terrain Foot IK ----
    if (walker && onGround && air < 0.05 && c < 0.15) {
      this._applyTerrainFootIK(dt, walker, position.y, m, r);
    } else {
      this.pelvisDropSmooth = damp(this.pelvisDropSmooth, 0, 12, dt);
      this._footLockL.active = false;
      this._footLockL.blend = damp(this._footLockL.blend, 0, 16, dt);
      this._footLockR.active = false;
      this._footLockR.blend = damp(this._footLockR.blend, 0, 16, dt);
    }
  }

  _applyTerrainFootIK(dt, walker, rootY, moveBlend, runBlend = 0) {
    this.group.updateMatrixWorld(true);
    const fL = new THREE.Vector3(), fR = new THREE.Vector3();
    this.legL.ankle.getWorldPosition(fL);
    this.legR.ankle.getWorldPosition(fR);

    const hitL = raycastGroundBVH(walker, fL.x, rootY, fL.z, 0.45, 0.55);
    const hitR = raycastGroundBVH(walker, fR.x, rootY, fR.z, 0.45, 0.55);
    const targetYL = hitL ? hitL.y : rootY;
    const targetYR = hitR ? hitR.y : rootY;

    // Low-pass exponential smoothing (smoothing ~ 12) so feet transition smoothly across stair treads,
    // snapping immediately on teleport / elevation jumps (> 0.65 m) so legs NEVER invert or sink!
    const jumpedL = this.footGroundL === null || Math.abs(targetYL - this.footGroundL) > 0.65;
    const jumpedR = this.footGroundR === null || Math.abs(targetYR - this.footGroundR) > 0.65;
    this.footGroundL = jumpedL ? targetYL : damp(this.footGroundL, targetYL, 12, dt);
    this.footGroundR = jumpedR ? targetYR : damp(this.footGroundR, targetYR, 12, dt);
    if (jumpedL) { this._footLockL.active = false; this._footLockL.blend = 0; }
    if (jumpedR) { this._footLockR.active = false; this._footLockR.blend = 0; }

    const dropL = clamp(rootY - this.footGroundL, -0.32, 0.36);
    const dropR = clamp(rootY - this.footGroundR, -0.32, 0.36);

    // Stage 3: Downward-only pelvis drop so the lower foot reaches without hyperextension!
    const desiredDrop = Math.max(0, Math.max(dropL, dropR));
    this.pelvisDropSmooth = damp(this.pelvisDropSmooth, desiredDrop, 12, dt);
    if (this.pelvisDropSmooth > 0.005) {
      this.hips.position.y -= this.pelvisDropSmooth;
      this.group.updateMatrixWorld(true);
    }

    // Stage 4 & 5: World-Space Stance Foot-Locking (Anti-Skating!) + Ground-Slope Sneaker Alignment + 2-Bone IK!
    const fwd = new THREE.Vector3(-Math.sin(this.visualYaw), 0, -Math.cos(this.visualYaw));
    for (const [leg, gYRaw, ph, lock] of [
      [this.legL, this.footGroundL, this.walkPhase, this._footLockL],
      [this.legR, this.footGroundR, this.walkPhase + Math.PI, this._footLockR],
    ]) {
      const gY = clamp(gYRaw, rootY - 0.36, rootY + 0.36);
      const curAnkle = new THREE.Vector3();
      leg.ankle.getWorldPosition(curAnkle);
      const cosP = Math.cos(ph);
      const swingLift = Math.max(0, cosP) * moveBlend;
      const plantWeight = clamp(1 - swingLift * 1.15, 0.15, 1.0);

      // Pin planted sneaker in world space during mid-stance while strolling so shoes NEVER skate on cobbles/marble!
      const wantLock = moveBlend > 0.08 && runBlend < 0.55 && cosP < -0.10;
      if (wantLock) {
        if (!lock.active) {
          lock.x = curAnkle.x;
          lock.y = gY + REST.ankleY;
          lock.z = curAnkle.z;
          lock.active = true;
        } else {
          const stretch = Math.hypot(curAnkle.x - lock.x, curAnkle.z - lock.z);
          if (stretch > 0.34) lock.active = false;
        }
      } else if (cosP > -0.02 || moveBlend <= 0.05 || runBlend >= 0.55) {
        lock.active = false;
      }
      lock.blend = damp(lock.blend, lock.active ? 0.78 : 0, 18, dt);

      // Measure real heel-to-toe surface pitch so sneakers align flush on arched bridges, ramps & hills!
      const toeHit = raycastGroundBVH(walker, curAnkle.x + fwd.x * 0.12, gY + 0.12, curAnkle.z + fwd.z * 0.12, 0.32, 0.40);
      const heelHit = raycastGroundBVH(walker, curAnkle.x - fwd.x * 0.08, gY + 0.12, curAnkle.z - fwd.z * 0.08, 0.32, 0.40);
      const rawSlope = (toeHit && heelHit) ? clamp(Math.atan2(toeHit.y - heelHit.y, 0.20), -0.38, 0.38) : 0;
      lock.slope = damp(lock.slope, rawSlope, 14, dt);

      const delta = Math.abs(gY - rootY);
      if (delta < 0.008 && this.pelvisDropSmooth < 0.010 && lock.blend < 0.02) {
        if (Math.abs(lock.slope) > 0.02) {
          leg.ankle.rotation.x = clamp(leg.ankle.rotation.x + lock.slope * plantWeight * 0.85, -0.55, 0.55);
        }
        continue;
      }
      const tx = curAnkle.x + (lock.x - curAnkle.x) * lock.blend;
      const tz = curAnkle.z + (lock.z - curAnkle.z) * lock.blend;
      const ty = gY + REST.ankleY + swingLift * 0.14;
      const target = new THREE.Vector3(tx, ty, tz);
      const ikWeight = Math.max(plantWeight * (delta >= 0.008 || this.pelvisDropSmooth >= 0.010 ? 1 : 0), lock.blend);
      if (ikWeight > 0.02) {
        this.applyTwoBoneIKWorld(leg.hip, leg.knee, REST.thighLen, REST.shinLen, target, fwd, clamp(ikWeight, 0, 1));
      }
      if (Math.abs(lock.slope) > 0.02) {
        leg.ankle.rotation.x = clamp(leg.ankle.rotation.x + lock.slope * plantWeight * 0.85, -0.55, 0.55);
      }
    }
  }

  // ---- Mode 2: Seated Driving Pose with Real Two-Bone Arm IK on Rotating Steering Wheel! ----
  updateSeatedDrive(dt, steerAngle = 0, speed = 0, latAccel = 0, longAccel = 0, wheelTargetsWorld = null) {
    this.idleTime += dt;
    this._zeroJoints();
    this.hips.position.set(0, DRIVE_HIP_Y + HIP_RISE, 0.02);
    // Reclined into the seat back (positive pitch leans back) so the arms reach out to the wheel
    // instead of the chest crowding it; neck and head counter-rotate to keep the eyes on the road.
    this.hips.rotation.set(0.10, 0, 0);

    // Natural G-force body tilt reacting to braking, acceleration & cornering!
    const leanZ = clamp(-latAccel * 0.025, -0.16, 0.16);
    const leanX = clamp(longAccel * 0.018, -0.10, 0.10);
    this.spine.rotation.set(0.07 + leanX * 0.5, 0, leanZ * 0.45);
    this.spine1.rotation.set(0.04 + leanX * 0.5, 0, leanZ * 0.45);
    this.spine2.rotation.set(0.0, 0, leanZ * 0.30);

    this.neck.rotation.set(-0.12, steerAngle * 0.35 + Math.sin(this.idleTime * 0.5) * 0.03, 0);
    this.head.rotation.set(-0.08, steerAngle * 0.44, 0);
    this._updateBlink(dt, steerAngle, 0);

    // Seated legs with gas/brake pedal pose blending
    this.legL.hip.rotation.set(1.44, 0, -0.07);
    this.legL.knee.rotation.set(-1.34, 0, 0);
    this.legL.ankle.rotation.set(0.18, 0, 0);
    this.legR.hip.rotation.set(1.36, 0, 0.07);
    this.legR.knee.rotation.set(-1.16, 0, 0);
    this.legR.ankle.rotation.set(speed > 0.2 ? 0.30 : 0.10, 0, 0);

    this.setGrip(0.9);
    if (wheelTargetsWorld?.left && wheelTargetsWorld?.right) {
      // Pin BOTH hands cleanly onto the rotating 9 o'clock & 3 o'clock steering wheel rim via 2-bone IK!
      const worldQ = new THREE.Quaternion();
      this.group.getWorldQuaternion(worldQ);
      const poleL = new THREE.Vector3(-0.65, -0.55, 0.55).applyQuaternion(worldQ).normalize();
      const poleR = new THREE.Vector3(0.65, -0.55, 0.55).applyQuaternion(worldQ).normalize();
      // The rim target is where the palm closes, so the wrist is held a palm-length short of it
      // along the reach and the hand cocks back slightly to wrap the rim from outside.
      const { center, axis } = wheelTargetsWorld;
      const toLocal = worldQ.clone().invert();
      for (const [arm, rim, pole, side] of [[this.armL, wheelTargetsWorld.left, poleL, -1], [this.armR, wheelTargetsWorld.right, poleR, 1]]) {
        if (center && axis) {
          // Wrap the rim from the driver's side: wrist just behind the rim, palm turned in towards
          // the hub, fingers reaching forward over the rim so the closed fist encloses it.
          const radial = rim.clone().sub(center);
          radial.addScaledVector(axis, -radial.dot(axis)).normalize();
          const wristTarget = rim.clone().addScaledVector(axis, PALM_REACH * 0.55).addScaledVector(radial, 0.020);
          this.applyTwoBoneIKWorld(arm.shoulder, arm.elbow, REST.uArmLen, REST.fArmLen, wristTarget, pole, 1.0);
          arm.wrist.rotation.set(0, 0, 0);
          const fingers = axis.clone().negate().add(new THREE.Vector3(0, 0.10, 0)).applyQuaternion(toLocal);
          this.aimHand(arm, fingers, radial.clone().negate().applyQuaternion(toLocal), 1.0);
          continue;
        }
        const sh = arm.shoulder.getWorldPosition(new THREE.Vector3());
        const reachDir = rim.clone().sub(sh).normalize();
        const wristTarget = rim.clone().addScaledVector(reachDir, -PALM_REACH);
        this.applyTwoBoneIKWorld(arm.shoulder, arm.elbow, REST.uArmLen, REST.fArmLen, wristTarget, pole, 1.0);
        arm.wrist.rotation.set(-0.30, 0, side * 0.35);
      }
    } else {
      const wheelTurn = steerAngle * 1.45;
      this.armL.shoulder.rotation.set(1.02 + wheelTurn * 0.22, -0.18, -0.14);
      this.armL.elbow.rotation.set(0.58 - wheelTurn * 0.14, 0, 0.18);
      this.armR.shoulder.rotation.set(1.02 - wheelTurn * 0.22, 0.18, 0.14);
      this.armR.elbow.rotation.set(0.58 + wheelTurn * 0.14, 0, -0.18);
    }
  }

  // ---- Mode 2b: Choreographed GTA-Style Car Enter / Exit Motion-Warped Sequence ----
  updateCarTransition(dt, { phase = 'enter', t = 0, handleWorld = null }) {
    this.idleTime += dt;
    this._zeroJoints();
    const p = phase === 'exit' ? 1 - clamp(t, 0, 1) : clamp(t, 0, 1);

    // Beat 1 (0..0.35): reach hand for door handle & step smoothly beside door
    // Beat 2 (0.35..0.75): duck head & torso cleanly beneath roof frame while pivoting legs in
    // Beat 3 (0.75..1.0): settle hips onto driver seat cushion & raise hands toward steering wheel!
    const duck = Math.sin(clamp((p - 0.20) / 0.65, 0, 1) * Math.PI);
    const sit = smoothstep(0.45, 0.95, p);

    this.hips.position.set(0, REST.hipsY * (1 - sit) + (DRIVE_HIP_Y + HIP_RISE) * sit - duck * 0.10, 0);
    this.hips.rotation.set(0.10 * sit - duck * 0.16, 0, 0);
    this.spine.rotation.set(-duck * 0.28 + sit * 0.07, 0, 0);
    this.spine1.rotation.set(-duck * 0.22 + sit * 0.04, 0, 0);
    this.neck.rotation.set(duck * 0.20 - sit * 0.12, 0, 0);
    this.head.rotation.set(duck * 0.15, 0, 0);
    this._updateBlink(dt, 0, 0);

    // Smooth stepping -> seated legs
    const stepL = Math.sin(clamp(p * 2.5, 0, 1) * Math.PI) * 0.45 * (1 - sit);
    this.legL.hip.rotation.set(1.44 * sit + stepL, 0, -0.08);
    this.legL.knee.rotation.set(-1.34 * sit - stepL * 1.1, 0, 0);
    this.legR.hip.rotation.set(1.36 * sit, 0, 0.08);
    this.legR.knee.rotation.set(-1.16 * sit, 0, 0);

    // Reach arm to door handle via real 2-bone IK during handle-grab beat (0.05..0.55)!
    this.armL.shoulder.rotation.set(0.3 + sit * 0.7, -0.1, -0.15);
    this.armL.elbow.rotation.set(0.4 + sit * 0.2, 0, 0);
    this.armR.shoulder.rotation.set(0.3 + sit * 0.7, 0.1, 0.15);
    this.armR.elbow.rotation.set(0.4 + sit * 0.2, 0, 0);
    this.setGrip(0.25 + 0.6 * sit);
    if (handleWorld && p < 0.60) {
      const grabW = Math.sin(clamp(p / 0.60, 0, 1) * Math.PI);
      this.setGrip(0.25 + 0.6 * Math.max(sit, grabW), 0.25 + 0.6 * sit);
      const pole = new THREE.Vector3(-0.5, -0.4, 0.6).normalize();
      this.applyTwoBoneIKWorld(this.armL.shoulder, this.armL.elbow, REST.uArmLen, REST.fArmLen, handleWorld, pole, grabW);
    }
  }

  // ---- Mode 3: Sit Anywhere Postures (Chair, Sofa, Bed, Veranda Jhoola Swing & Lawn!) ----
  // `seatTop` is the measured height of the seat surface above the avatar origin (see seats.js);
  // the pelvis is placed so the underside of the thighs rests on it.
  updateSeatedRelax(dt, { style = 'chair', blend = 1, lookYaw = 0, lookPitch = 0, swingAngle = 0, seatTop = null } = {}) {
    this.idleTime += dt;
    this._zeroJoints();
    const b = smoothstep(0, 1, clamp(blend, 0, 1));
    const breath = Math.sin(this.idleTime * 1.65);

    if (style === 'lawn') {
      // Natural relaxed seated posture directly on the lush green lawn / floor!
      this.hips.position.set(0, REST.hipsY * (1 - b) + seatedHipsHeight(seatTop ?? 0) * b, 0);
      this.hips.rotation.set(-0.14 * b, 0, 0);
      this.spine.rotation.set(0.06 * b + breath * 0.012, 0, 0);
      this.spine1.rotation.set(0.05 * b + breath * 0.012, 0, 0);
      this.spine2.rotation.set(0.02 * b, 0, 0);
      this.neck.rotation.set(clamp(lookPitch * 0.30, -0.25, 0.25), clamp(lookYaw * 0.30, -0.35, 0.35), 0);
      this.head.rotation.set(clamp(lookPitch * 0.35, -0.30, 0.30), Math.sin(this.idleTime * 0.45) * 0.05, 0);

      // Comfortable cross-legged / relaxed knees-out lawn sitting pose!
      this.legL.hip.rotation.set(1.42 * b, 0.56 * b, -0.52 * b);
      this.legL.knee.rotation.set(-1.92 * b, 0, 0);
      this.legL.ankle.rotation.set(0.32 * b, 0, 0);
      this.legR.hip.rotation.set(1.36 * b, -0.56 * b, 0.52 * b);
      this.legR.knee.rotation.set(-1.84 * b, 0, 0);
      this.legR.ankle.rotation.set(0.30 * b, 0, 0);

      // Hands resting casually on knees / thighs
      this.armL.shoulder.rotation.set(0.46 * b, 0.12 * b, -0.22 * b);
      this.armL.elbow.rotation.set(0.62 * b, 0, 0.14 * b);
      this.armR.shoulder.rotation.set(0.46 * b, -0.12 * b, 0.22 * b);
      this.armR.elbow.rotation.set(0.62 * b, 0, -0.14 * b);
    } else {
      // Chair / Sofa / Bed / Swing seated comfort pose
      const recline = style === 'sofa' ? -0.15 : style === 'bed' ? -0.08 : style === 'swing' ? -0.06 + swingAngle * 0.35 : -0.05;
      const hipH = seatedHipsHeight(seatTop ?? DEFAULT_SEAT_TOP[style] ?? 0.45);
      this.hips.position.set(0, REST.hipsY * (1 - b) + hipH * b, 0);
      this.hips.rotation.set(recline * 0.45 * b, 0, 0);
      this.spine.rotation.set(recline * 0.55 * b + breath * 0.012, 0, 0);
      this.spine1.rotation.set(recline * 0.40 * b + breath * 0.012, 0, 0);
      this.spine2.rotation.set(-recline * 0.20 * b, 0, 0);
      this.neck.rotation.set(0.08 * b + clamp(lookPitch * 0.30, -0.25, 0.25), clamp(lookYaw * 0.32, -0.40, 0.40), 0);
      this.head.rotation.set(clamp(lookPitch * 0.35, -0.30, 0.30), Math.sin(this.idleTime * 0.42) * 0.055, 0);

      // Comfortable seated legs (gentle pendulum dangle on swing!)
      const dangle = style === 'swing' ? -swingAngle * 0.95 : 0;
      const kneeAngle = style === 'sofa' ? -1.30 : style === 'swing' ? -1.25 + dangle : -1.48;
      this.legL.hip.rotation.set(1.48 * b, 0.05 * b, -0.09 * b);
      this.legL.knee.rotation.set(kneeAngle * b, 0, 0);
      this.legL.ankle.rotation.set(0.08 * b, 0, 0);
      this.legR.hip.rotation.set(1.46 * b, -0.05 * b, 0.09 * b);
      this.legR.knee.rotation.set((kneeAngle + (style === 'sofa' ? 0.08 : 0)) * b, 0, 0);
      this.legR.ankle.rotation.set(0.08 * b, 0, 0);

      // Chairs, sofas and beds: plant both feet flat on the floor with real two-bone leg IK so the
      // knees settle wherever the measured seat height puts them (a swing keeps its free dangle).
      if (style !== 'swing' && b > 0.02) {
        this.group.updateMatrixWorld(true);
        const gq = this.group.getWorldQuaternion(new THREE.Quaternion());
        const pole = new THREE.Vector3(0, 0.55, -1).applyQuaternion(gq).normalize();
        for (const [leg, side] of [[this.legL, -1], [this.legR, 1]]) {
          const reach = REST.thighLen * 0.94 + 0.05 + (side > 0 && style === 'sofa' ? 0.05 : 0);
          // on a tall seat the feet hang rather than dragging the thighs down into the cushion edge
          const footY = Math.max(REST.ankleY, hipH - HIP_RISE - REST.shinLen * 0.97);
          const target = new THREE.Vector3(side * REST.hipX * 1.2, footY, -reach);
          this.group.localToWorld(target);
          this.applyTwoBoneIKWorld(leg.hip, leg.knee, REST.thighLen, REST.shinLen, target, pole, b);
          // keep the sole flat on the floor
          const shinQ = leg.knee.getWorldQuaternion(new THREE.Quaternion()).invert();
          leg.ankle.quaternion.slerp(shinQ.multiply(gq), b);
        }
      }

      // Arms resting comfortably on armrests / swing rails / thighs
      const spread = style === 'swing' || style === 'chair' ? 0.22 : 0.14;
      this.armL.shoulder.rotation.set(0.42 * b, -0.06 * b, -spread * b);
      this.armL.elbow.rotation.set(0.88 * b, 0, 0.12 * b);
      this.armR.shoulder.rotation.set(0.42 * b, 0.06 * b, spread * b);
      this.armR.elbow.rotation.set(0.88 * b, 0, -0.12 * b);
      // Hands rest flat on the thighs: the wrist sits on top of the thigh a little short of
      // mid-length, fingers lie along it towards the knee and the elbows hang back by the ribs.
      if (b > 0.02) {
        this.group.updateMatrixWorld(true);
        const gq = this.group.getWorldQuaternion(new THREE.Quaternion());
        const up = new THREE.Vector3(0, 1, 0);
        for (const [arm, leg, side] of [[this.armL, this.legL, -1], [this.armR, this.legR, 1]]) {
          const hipP = this.group.worldToLocal(leg.hip.getWorldPosition(new THREE.Vector3()));
          const kneeP = this.group.worldToLocal(leg.knee.getWorldPosition(new THREE.Vector3()));
          const along = kneeP.clone().sub(hipP).normalize();
          const top = up.clone().addScaledVector(along, -up.dot(along)).normalize();   // thigh's upper surface normal
          const target = hipP.clone()
            .addScaledVector(along, REST.thighLen * 0.42)
            .addScaledVector(top, REST.thighRadius + 0.034);
          target.x += side * 0.012;
          const fingers = along.clone().addScaledVector(new THREE.Vector3(-side, 0, 0), 0.20);   // toes-in a touch
          this.group.localToWorld(target);
          const pole = new THREE.Vector3(side * 0.30, -0.45, 0.85).applyQuaternion(gq).normalize();
          this.applyTwoBoneIKWorld(arm.shoulder, arm.elbow, REST.uArmLen, REST.fArmLen, target, pole, b);
          arm.wrist.rotation.set(0, 0, 0);
          this.aimHand(arm, fingers, top.clone().negate(), b);
        }
        this.setGrip(-0.22 * b);
      }
    }
    this._updateBlink(dt, lookYaw * 0.3, lookPitch * 0.3);
  }

  // ---- Mode 4: Classic Two-Handed Cricket Batting Stance & Drive Follow-Through ----
  updateCricketBat(dt, { swingProgress = 0, shotDir = 0, loft = 0, watchYaw = 0 } = {}) {
    this.idleTime += dt;
    this._zeroJoints();
    const tap = swingProgress === 0 ? Math.sin(this.idleTime * 4.2) * 0.032 : 0;

    this.hips.position.set(0, REST.hipsY - 0.07, 0);
    const torsoTwist = swingProgress <= 0
      ? -0.52
      : swingProgress < 0.26
        ? -0.52 - (swingProgress / 0.26) * 0.32
        : -0.84 + Math.min(1, (swingProgress - 0.26) / 0.40) * (1.56 + shotDir * 0.34);

    this.hips.rotation.set(-0.14, torsoTwist * 0.45, 0);
    this.spine.rotation.set(-0.10, torsoTwist * 0.22, 0.02);
    this.spine1.rotation.set(-0.08 + (swingProgress > 0.42 ? loft * 0.14 : 0), torsoTwist * 0.22, 0.02);
    this.spine2.rotation.set(-0.04 + (swingProgress > 0.42 ? loft * 0.10 : 0), torsoTwist * 0.14, 0.02);
    this.neck.rotation.set(0.16, -torsoTwist * 0.62 + watchYaw * 0.25, -0.04);
    this.head.rotation.set(0.06, -torsoTwist * 0.36 + watchYaw * 0.25, 0);
    this._updateBlink(dt, watchYaw, 0);

    const stride = swingProgress > 0.20 ? Math.sin(Math.min(1, (swingProgress - 0.20) / 0.55) * Math.PI * 0.75) : 0;
    this.legL.hip.rotation.set(0.28 + stride * 0.44, 0.16, -0.16);
    this.legL.knee.rotation.set(-0.52 - stride * 0.34, 0, 0);
    this.legL.ankle.rotation.set(0.18, 0, 0);
    this.legR.hip.rotation.set(0.16 - stride * 0.26, -0.18, 0.18);
    this.legR.knee.rotation.set(-0.40, 0, 0);
    this.legR.ankle.rotation.set(0.16, 0, 0);

    let swingAngle = 0;
    if (swingProgress > 0) {
      if (swingProgress < 0.24) swingAngle = -(swingProgress / 0.24) * 0.72;
      else if (swingProgress < 0.62) swingAngle = -0.72 + ((swingProgress - 0.24) / 0.38) * (2.25 + loft * 0.52);
      else swingAngle = (1.53 + loft * 0.52) * (1 - ((swingProgress - 0.62) / 0.38) * 0.30);
    }

    // Right arm drives the bat cleanly; left hand uses real 2-bone IK to lock onto the upper bat handle!
    this.armR.shoulder.rotation.set(0.48 + swingAngle * 0.80 + tap, -0.22 + shotDir * 0.30, -0.20);
    this.armR.elbow.rotation.set(0.76 - Math.max(0, swingAngle) * 0.24, 0, -0.16);
    this.armR.wrist.rotation.set(-0.40 + swingAngle * 0.25, 0, 0.16);

    this.setGrip(0.95);
    // Pin left hand cleanly onto the top of the bat handle right above the right hand!
    this.group.updateMatrixWorld(true);
    const gripTop = new THREE.Vector3(0, 0.08, 0.01);
    this.armR.socket.localToWorld(gripTop);
    const worldQ = new THREE.Quaternion();
    this.group.getWorldQuaternion(worldQ);
    const poleL = new THREE.Vector3(-0.75, -0.35, -0.35).applyQuaternion(worldQ).normalize();
    this.applyTwoBoneIKWorld(this.armL.shoulder, this.armL.elbow, REST.uArmLen, REST.fArmLen, gripTop, poleL, 0.92);
  }

  // ---- Mode 5: Cricket Overarm Bowling Run-Up & Windmill Delivery ----
  updateCricketBowl(dt, { phase = 0, runSpeed = 4.2 } = {}) {
    this.idleTime += dt;
    if (phase <= 0.001) {
      this.updateLocomotion(dt, { position: this.group.position, yaw: this.group.rotation.y, velocity: { x: 0, y: 0, z: 0 }, onGround: true });
      return;
    }
    this._zeroJoints();
    if (phase < 0.56) {
      const p = (phase / 0.56) * Math.PI * 5.0;
      this.walkPhase = p;
      this.speedBlend = 1;
      this.runBlend = clamp(runSpeed / 4.5, 0.4, 1);
      this.hips.position.set(0, REST.hipsY + Math.abs(Math.sin(p)) * 0.048, 0);
      this.hips.rotation.set(-0.14, Math.sin(p) * 0.12, 0);
      this.spine.rotation.set(-0.08, -Math.sin(p) * 0.06, 0);
      this.spine1.rotation.set(-0.08, -Math.sin(p) * 0.06, 0);
      this.neck.rotation.set(0.14, 0, 0);
      this.head.rotation.set(0.06, 0, 0);
      for (const [leg, ph] of [[this.legL, p], [this.legR, p + Math.PI]]) {
        leg.hip.rotation.set(Math.sin(ph) * 0.86, 0, 0);
        leg.knee.rotation.set(-(Math.max(0, Math.cos(ph)) * 1.18 + 0.10), 0, 0);
        leg.ankle.rotation.set(0, 0, 0);
      }
      this.armR.shoulder.rotation.set(0.42 + Math.sin(p) * 0.24, -0.2, 0.10);
      this.armR.elbow.rotation.set(1.30, 0, 0);
      this.armL.shoulder.rotation.set(0.35 + Math.sin(p + Math.PI) * 0.52, 0.12, -0.10);
      this.armL.elbow.rotation.set(1.00, 0, 0);
      this._updateBlink(dt, 0, 0);
      return;
    }

    const t = clamp((phase - 0.56) / 0.44, 0, 1);
    this.hips.position.set(0, REST.hipsY - 0.02 - Math.sin(t * Math.PI) * 0.06, 0);
    this.hips.rotation.set(-0.18 - t * 0.18, -0.45 + t * 0.95, 0);
    this.spine.rotation.set(-0.08 - t * 0.14, -0.25 + t * 0.55, -0.08 + t * 0.16);
    this.spine1.rotation.set(-0.08 - t * 0.16, -0.28 + t * 0.58, -0.08 + t * 0.16);
    this.neck.rotation.set(0.18, 0.35 - t * 0.45, 0);
    this.head.rotation.set(0.08, 0, 0);
    this._updateBlink(dt, 0, 0);

    this.legL.hip.rotation.set(0.68, 0, -0.06);
    this.legL.knee.rotation.set(-0.24 - t * 0.32, 0, 0);
    this.legR.hip.rotation.set(-0.52 + t * 0.95, 0, 0.06);
    this.legR.knee.rotation.set(-0.64, 0, 0);

    const windmill = -0.9 + t * (Math.PI * 1.65);
    this.armR.shoulder.rotation.set(windmill, 0, 0.14);
    this.armR.elbow.rotation.set(0.12, 0, 0);
    this.armL.shoulder.rotation.set(1.55 - t * 2.1, 0, -0.22);
    this.armL.elbow.rotation.set(0.35 + t * 0.72, 0, 0);
  }

  dispose() {
    const seenSkel = new Set();
    this.group?.traverse?.((o) => {
      if (o.isSkinnedMesh && o.skeleton && !seenSkel.has(o.skeleton)) {
        seenSkel.add(o.skeleton);
        o.skeleton.dispose();
      }
    });
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
