// Dream Lake City — the resident cast (LIVE module).
//
// A calm, low-population cast of fourteen residents (Indian, East Asian, American, Swiss / European; young adults,
// middle-aged residents and couples in their 50s-60s) plus the mandir's pujari and the chai-corner host. They stroll
// the promenades side by side, pause at the parapet to look over the lake, sip coffee, tend a planter, walk the
// parikrama and return a greeting.
//
// Built on the city's sculpted 30-bone people kit (lake-city/people-kit.js): its skin, garment and hair meshes, its
// face maps and its pose / gait solver (stepPersonPose). What this file adds:
//   - ONE skinned mesh and ONE draw call per resident: skin + garment + hair + accessories + hand props are merged
//     into a single geometry drawn by a single shared program (the kit draws three per figure);
//   - a wardrobe layered over the kit garments (Nehru jacket, shawl, cardigan, waistcoat, apron, angavastram, scarf,
//     sun hat, spectacles, walking stick, umbrella, cup, camera, watering can ...) as skinned shells and rigid props;
//   - skin-tone, eye and hair palettes, greying hair and softly aged face maps for the 50s-60s couples;
//   - gentle cloth / hair sway in the vertex shader, pose layers (namaste, wave, bow, sip, pour, kneel, cane) with a
//     2-bone arm IK, and a small behaviour layer (routes with lanes, viewpoints, couples, yielding, greeting, rain).
// Motion is the kit's own gait (opposite arm swing, knee / elbow flex, heel-to-toe roll, breathing, weight shifts);
// this file only feeds it honestly: the gait phase advances by the stride the pose is actually taking, so slowing
// down means shorter, slower steps instead of feet sliding, and couples open out to stand side by side and talk at
// a viewpoint. Cost follows distance: three index-only detail levels, no shadows past ~60 m, hidden past ~120 m.
// No material, texture or program is created after buildCast() returns; everything hidden is revealed by
// setPrewarmVisible() so the one program compiles at boot.
import * as THREE from 'three';
import { FINITE_COLOR } from '../lake-city/pbr.js';
import { mulberry32 } from '../util.js';
import { s2t } from '../lake-city/geo.js';
import { AVATAR_META } from '../bungalow-live/avatar-asset.generated.js';
import { B, getSharedPeopleTextures, loadPeopleAssets, settleShoulders, standFeet, stepPersonPose } from '../lake-city/people-kit.js';
import { awarenessState, lookAtPlayer, yieldToPlayer } from '../lake-city/npc-awareness.js';
import { CastAir, airFragment, airUniforms, airVertex, dressJacket, mendSleeves, sinkSkin, smoothCaps, softWrists, tuckArms, tuckRims } from './cast-life.js';
import { LiveFace } from '../lake-city/live-face.js';
import { neelSeats, neelStaffSpot } from './restaurant.js';
import { REAL_DETAIL_GLSL, acquireRealDetail, releaseRealDetail } from './real-detail.js';
// >>> cast-head: faces (proportions, brows, lashes, eyes) from ./cast-head.js
// (facial hair painted strand by strand on the skin, no shell of geometry)
const CAST_PAINTED_BEARDS = true;
// a diagnostic switch for the head-shape pipeline (unset in the app; set by an offline harness before the cast builds):
// { stage: 0 none / 1 face warp / 2 + MakeHuman targets / 3 + head warp, targets: [names], zero: [headLook keys], grey }
const castDiag = () => (typeof globalThis !== 'undefined' && globalThis.__castDiag) || null;
import { HEAD_GLSL, addHeadCard, applyHeadMorph, browColour, createCardAtlas, createSkinAtlas, eyeTile, headCardSize, headCards, headLook, headMorph, headUniforms, headWarp, loadEyeAtlas, skinUniforms } from './cast-head.js';
// <<< cast-head

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v) => clamp(v, 0, 1);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrapAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

// ---------------------------------------------------------------------------------------------------------------------
// 1. Rig: the kit's 30 bones plus four free bones for props (hidden by scaling a bone to zero: no shader work, and
//    the shadow pass follows for free).
// ---------------------------------------------------------------------------------------------------------------------
const KIT_BONES = AVATAR_META.bones;
const BONE_REST = KIT_BONES.map((b) => new THREE.Vector3(...b.pos));
const XB = { UMB: 30, PROP_R: 31, PROP_L: 32, ANCHOR: 33 };
const REST_HIP_Y = BONE_REST[B.HIPS].y;
const UARM_LEN = BONE_REST[B.UARM_L].y - BONE_REST[B.FARM_L].y;
const FARM_LEN = BONE_REST[B.FARM_L].y - BONE_REST[B.HAND_L].y;
const PALM_DROP = 0.056;

// Children (about 6-10): the adult rest pose remapped in proportion (legs and trunk shorter, the head relatively
// larger, narrower frame), the mesh and the bones through the same map so every joint still pivots where the body
// bends. HIP and NECK are the adult rest heights of the hip joint and the base of the neck.
const CHILD = { a: 0.8, b: 0.95, c: 1.13, d: 0.93 };
const NECK_Y = 1.533;
const childY = (y) => (y <= REST_HIP_Y ? y * CHILD.a : y <= NECK_Y ? REST_HIP_Y * CHILD.a + (y - REST_HIP_Y) * CHILD.b
  : REST_HIP_Y * CHILD.a + (NECK_Y - REST_HIP_Y) * CHILD.b + (y - NECK_Y) * CHILD.c);
function childMap(x, y, z, out) {
  const hw = smooth(1.47, 1.55, y), k = lerp(CHILD.d, CHILD.c, hw), zc = lerp(0, -0.05, smooth(1.5, 1.585, y));
  let zz = z;
  // no adult chest: the bust and pectoral volume flattened back to a child's straight front
  const w = smooth(1.16, 1.24, y) * smooth(1.45, 1.37, y) * smooth(-0.085, -0.11, z);
  if (w > 0) zz = z + (-0.095 - z) * 0.75 * w;
  out[0] = x * k; out[1] = childY(y); out[2] = zc + (zz - zc) * k;
  return true;
}
function buildRig(child = false) {
  const bones = KIT_BONES.map((b) => { const bone = new THREE.Bone(); bone.name = b.name; return bone; });
  const byName = new Map(KIT_BONES.map((b, i) => [b.name, i]));
  const o = [0, 0, 0];
  const rest = child ? BONE_REST.map((p) => (childMap(p.x, p.y, p.z, o), new THREE.Vector3(o[0], o[1], o[2]))) : BONE_REST;
  KIT_BONES.forEach((b, i) => {
    if (b.parent === null) { bones[i].position.copy(rest[i]); return; }
    const pi = byName.get(b.parent);
    bones[i].position.copy(rest[i]).sub(rest[pi]);
    bones[pi].add(bones[i]);
  });
  for (const name of ['umb', 'propR', 'propL', 'anchor']) {
    const bone = new THREE.Bone();
    bone.name = name;
    bones.push(bone);
  }
  return bones;
}

// ---------------------------------------------------------------------------------------------------------------------
// 2. Merged figure geometry. Vertex format (compact, like the kit's): position f32x3, normal i8x3, uv u16x2,
//    aMask u8x4 (rgb = kit zone mask / albedo, a = layer * 48 + sway weight), skinIndex u8x4, skinWeight u8x4.
// ---------------------------------------------------------------------------------------------------------------------
const LAYER = { skin: 0, cloth: 1, hair: 2, matte: 3, gloss: 4, metal: 5 };
const layerCode = (layer, sway = 0) => layer * 48 + Math.round(clamp01(sway) * 47);
const _c = new THREE.Color();
const rgb = (hex, mul = 1) => { _c.set(hex); return [Math.min(0.84, _c.r * mul), Math.min(0.84, _c.g * mul), Math.min(0.84, _c.b * mul)]; };

const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _n = new THREE.Vector3();

class FigureMesh {
  constructor(vCap, tCap) {
    this.pos = new Float32Array(vCap * 3);
    this.nrm = new Int8Array(vCap * 3);
    this.uv = new Uint16Array(vCap * 2);
    this.mask = new Uint8Array(vCap * 4);
    this.si = new Uint8Array(vCap * 4);
    this.sw = new Uint8Array(vCap * 4);
    this.idx = new Uint32Array(tCap * 3);
    this.nv = 0;
    this.ni = 0;
  }

  // A kit mesh, verbatim. `sway(x, y, z, r, g, b)` -> 0..1 cloth looseness; `keep(r, g, b, x, y, z)` drops vertices.
  addKit(geo, layer, { sway = null, keep = null } = {}) {
    const P = geo.attributes.position.array, N = geo.attributes.normal.array, UV = geo.attributes.uv.array;
    const C = (geo.attributes.aPartMask || geo.attributes.color).array;
    const SI = geo.attributes.skinIndex.array, SW = geo.attributes.skinWeight.array, IX = geo.index.array;
    const n = P.length / 3, v0 = this.nv, i0 = this.ni;
    this.pos.set(P, v0 * 3); this.nrm.set(N, v0 * 3); this.uv.set(UV, v0 * 2); this.si.set(SI, v0 * 4); this.sw.set(SW, v0 * 4);
    let drop = null;
    for (let i = 0; i < n; i++) {
      const o = (v0 + i) * 4, r = C[i * 3], g = C[i * 3 + 1], b = C[i * 3 + 2];
      this.mask[o] = r; this.mask[o + 1] = g; this.mask[o + 2] = b;
      this.mask[o + 3] = layerCode(layer, sway ? sway(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], r, g, b) : 0);
      let lw = 0, aw = 0, fw = 0, hw = 0;      // weight on the leg bones (thigh / shin), upper arms, feet, fingers
      if (keep) for (let k = 0; k < 4; k++) { const bi = SI[i * 4 + k]; if (bi === B.THIGH_L || bi === B.SHIN_L || bi === B.THIGH_R || bi === B.SHIN_R) lw += SW[i * 4 + k]; if (bi === B.UARM_L || bi === B.UARM_R) aw += SW[i * 4 + k]; if (bi === B.FOOT_L || bi === B.FOOT_R) fw += SW[i * 4 + k] / 255; if (bi >= B.GRIP_L) hw += SW[i * 4 + k] / 255; }
      if (keep && !keep(r, g, b, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], lw, aw, fw, hw)) (drop ||= new Uint8Array(n))[i] = 1;
    }
    for (let t = 0; t < IX.length; t += 3) {
      const a = IX[t], b = IX[t + 1], c = IX[t + 2];
      if (drop && (drop[a] || drop[b] || drop[c])) continue;
      this.idx[this.ni++] = v0 + a; this.idx[this.ni++] = v0 + b; this.idx[this.ni++] = v0 + c;
    }
    this.nv += n;
    return { v0, v1: this.nv, i0, i1: this.ni };
  }

  // One vertex. `skin` is a bone index (rigid) or [bone, weight, bone, weight, ...] with weights summing to 1.
  vert(x, y, z, nx, ny, nz, col, code, skin) {
    const i = this.nv++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    const l = Math.hypot(nx, ny, nz) || 1;
    this.nrm[i * 3] = Math.round((nx / l) * 127); this.nrm[i * 3 + 1] = Math.round((ny / l) * 127); this.nrm[i * 3 + 2] = Math.round((nz / l) * 127);
    const o = i * 4;
    this.mask[o] = Math.round(col[0] * 255); this.mask[o + 1] = Math.round(col[1] * 255); this.mask[o + 2] = Math.round(col[2] * 255); this.mask[o + 3] = code;
    if (typeof skin === 'number') { this.si[o] = skin; this.sw[o] = 255; }
    else {
      let acc = 0;
      const k = Math.min(4, skin.length >> 1);
      for (let j = 0; j < k; j++) {
        this.si[o + j] = skin[j * 2];
        const w = j === k - 1 ? 255 - acc : Math.round(skin[j * 2 + 1] * 255);
        this.sw[o + j] = w; acc += w;
      }
    }
    return i;
  }

  /** Bound as the point `s` of the way from vertex a to b is: the four strongest of both. */
  mixSkin(to, a, b, s) {
    const w = new Map(); for (const [v, k] of [[a, 1 - s], [b, s]]) for (let j = v * 4; j < v * 4 + 4; j++) if (this.sw[j]) w.set(this.si[j], (w.get(this.si[j]) || 0) + this.sw[j] * k);
    const top = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((q, e) => q + e[1], 0) || 1; let left = 255;
    for (let j = 3; j >= 0; j--) { const e = top[j], n = j ? Math.round((e ? e[1] : 0) / sum * 255) : left; this.si[to * 4 + j] = e ? e[0] : 0; this.sw[to * 4 + j] = n; left -= n; }
  }

  copySkin(to, from) {
    for (let j = 0; j < 4; j++) { this.si[to * 4 + j] = this.si[from * 4 + j]; this.sw[to * 4 + j] = this.sw[from * 4 + j]; }
  }

  tri(a, b, c) { this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }

  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  // Swept tube along `pts` ([x, y, z]...). radius / skin / sway may be functions of t (0..1 along the path).
  tube(pts, radius, segs, col, layer, skin, { closed = false, sway = 0, caps = true, flat = 1, across = null } = {}) {
    const n = pts.length, rings = [];
    const tan = new THREE.Vector3(), nor = new THREE.Vector3(), bin = new THREE.Vector3(), prevTan = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      tan.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i === 0) {
        nor.set(0, 1, 0);
        if (across) nor.set(across[0], across[1], across[2]);       // the wide side of a flattened tube
        else if (Math.abs(tan.y) > 0.9) nor.set(1, 0, 0);
        nor.addScaledVector(tan, -nor.dot(tan)).normalize();
      } else {
        _q.setFromUnitVectors(prevTan, tan);
        nor.applyQuaternion(_q).addScaledVector(tan, -nor.dot(tan)).normalize();
      }
      prevTan.copy(tan);
      bin.crossVectors(tan, nor);
      const t = n > 1 ? i / (n - 1) : 0;
      const r = typeof radius === 'function' ? radius(t) : radius;
      const sk = typeof skin === 'function' ? skin(t, pts[i]) : skin;
      const code = layerCode(layer, typeof sway === 'function' ? sway(t) : sway);
      const ring = [];
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang) * flat;
        const nx = nor.x * ca + bin.x * sa, ny = nor.y * ca + bin.y * sa, nz = nor.z * ca + bin.z * sa;
        ring.push(this.vert(pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r, nx, ny, nz, col, code, sk));
      }
      rings.push(ring);
    }
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const r0 = rings[i], r1 = rings[(i + 1) % n];
      for (let s = 0; s < segs; s++) this.quad(r0[s], r0[(s + 1) % segs], r1[(s + 1) % segs], r1[s]);
    }
    if (caps && !closed) {
      for (const [ring, flip] of [[rings[0], true], [rings[n - 1], false]]) {
        for (let s = 1; s < segs - 1; s++) { if (flip) this.tri(ring[0], ring[s + 1], ring[s]); else this.tri(ring[0], ring[s], ring[s + 1]); }
      }
    }
  }

  // Surface of revolution about +Y through `c`; profile [[radius, height], ...]; optional orientation quaternion.
  lathe(c, profile, segs, col, layer, skin, { quat = null, sway = 0, sx = 1, sz = 1, colAt = null } = {}) {
    const rings = [];
    for (let i = 0; i < profile.length; i++) {
      const [r, h] = profile[i];
      const pa = profile[Math.max(0, i - 1)], pb = profile[Math.min(profile.length - 1, i + 1)];
      // profile normal (dr, dh) -> (dh, -dr)
      let nr = pb[1] - pa[1], nh = -(pb[0] - pa[0]);
      const nl = Math.hypot(nr, nh) || 1; nr /= nl; nh /= nl;
      const ring = [];
      const cc = colAt ? colAt(i) : col;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        _v.set(Math.cos(a) * r * sx, h, Math.sin(a) * r * sz);
        _n.set(Math.cos(a) * nr, nh, Math.sin(a) * nr);
        if (quat) { _v.applyQuaternion(quat); _n.applyQuaternion(quat); }
        ring.push(this.vert(c[0] + _v.x, c[1] + _v.y, c[2] + _v.z, _n.x, _n.y, _n.z, cc, layerCode(layer, sway), skin));
      }
      rings.push(ring);
    }
    for (let i = 0; i < rings.length - 1; i++) {
      for (let s = 0; s < segs; s++) this.quad(rings[i][s], rings[i + 1][s], rings[i + 1][(s + 1) % segs], rings[i][(s + 1) % segs]);
    }
  }

  ellipsoid(c, r, segU, segV, col, layer, skin, quat = null) {
    const profile = [];
    for (let j = 0; j <= segV; j++) { const a = (j / segV) * Math.PI; profile.push([Math.sin(a), -Math.cos(a)]); }
    const rings = [];
    for (let j = 0; j <= segV; j++) {
      const ring = [];
      for (let s = 0; s < segU; s++) {
        const a = (s / segU) * Math.PI * 2;
        _n.set(Math.cos(a) * profile[j][0], profile[j][1], Math.sin(a) * profile[j][0]);
        _v.set(_n.x * r[0], _n.y * r[1], _n.z * r[2]);
        _n.set(_n.x / r[0], _n.y / r[1], _n.z / r[2]).normalize();
        if (quat) { _v.applyQuaternion(quat); _n.applyQuaternion(quat); }
        ring.push(this.vert(c[0] + _v.x, c[1] + _v.y, c[2] + _v.z, _n.x, _n.y, _n.z, col, layerCode(layer), skin));
      }
      rings.push(ring);
    }
    for (let j = 0; j < segV; j++) for (let s = 0; s < segU; s++) this.quad(rings[j][s], rings[j + 1][s], rings[j + 1][(s + 1) % segU], rings[j][(s + 1) % segU]);
  }

  box(c, h, col, layer, skin, quat = null) {
    const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const f of F) {
      const u = [f[1], f[2], f[0]], w = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
      const ids = [];
      for (const [su, sw] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        _v.set((f[0] + u[0] * su + w[0] * sw) * h[0], (f[1] + u[1] * su + w[1] * sw) * h[1], (f[2] + u[2] * su + w[2] * sw) * h[2]);
        _n.set(f[0], f[1], f[2]);
        if (quat) { _v.applyQuaternion(quat); _n.applyQuaternion(quat); }
        ids.push(this.vert(c[0] + _v.x, c[1] + _v.y, c[2] + _v.z, _n.x, _n.y, _n.z, col, layerCode(layer), skin));
      }
      this.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }

  // A second garment layer lifted off a kit garment already in this mesh (range from addKit): the selected surface is
  // duplicated `thick` metres along its normals and keeps its skin weights, so it moves exactly like the cloth below.
  //   inside(x, y, z, vi)  vertex belongs to the shell
  //   cut(p, side)         optional: pulls an outside vertex of a straddling triangle onto the shell's edge (straight
  //                        hems and openings instead of a saw-tooth along the mesh's triangles); side = sign of the
  //                        triangle's centroid x
  // `edge(x, y, z, vi, vj, s)`: signed distance to the piece's edge (> 0 on it), at a vertex or at s of the way from vi to vj. With it, triangles are cut exactly on the edge
  // (a clean armhole or hem however coarse the garment is) and `inside` / `cut` are not used.
  // `taper`: it lies down on the garment over this last stretch before its edge (m)
  shell(range, { inside, cut = null, edge = null, thick = 0.006, taper = 0, col, layer = LAYER.matte, sway = null, rim = true }) {
    const made = new Map();
    const base = [];            // shell vertex -> [x, y, z] on the garment (for the rim)
    const edges = new Map();
    const P = this.pos, N = this.nrm;
    const emit = (vi, key, x, y, z, skinFrom, lift = thick) => {
      let id = made.get(key);
      if (id !== undefined) return id;
      const nx = N[vi * 3] / 127, ny = N[vi * 3 + 1] / 127, nz = N[vi * 3 + 2] / 127;
      id = this.vert(x + nx * lift, y + ny * lift, z + nz * lift, nx, ny, nz, col, layerCode(layer, sway ? sway(x, y, z) : 0), 0);
      this.copySkin(id, skinFrom);
      this.uv[id * 2] = this.uv[vi * 2]; this.uv[id * 2 + 1] = this.uv[vi * 2 + 1];
      made.set(key, id);
      base[id] = [x, y, z, nx, ny, nz];
      return id;
    };
    const p = [0, 0, 0];
    const i1 = range.i1;
    const add = (a, b, c) => {
      if (a === b || b === c || a === c) return;
      this.tri(a, b, c);
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        const key = u < v ? u * 131072 + v : v * 131072 + u, e = edges.get(key);
        if (e) e.n++; else edges.set(key, { a: u, b: v, n: 1 });
      }
    };
    // a new vertex where the edge crosses the side a-b of a triangle (the same one from both of its triangles)
    const crossing = (a, b, fa, fb) => {
      if (a > b) return crossing(b, a, fb, fa);
      const key = `${a}|${b}`, had = made.get(key);
      if (had !== undefined) return had;
      // (looked for, not taken from the two ends: the distance bends along a long side, which left a notch at the shoulder)
      let s = 0.5; for (let q = 0.25; q > 0.001; q /= 2) { const c = [0, 1, 2].map((k) => lerp(P[a * 3 + k], P[b * 3 + k], s)); s += (edge(c[0], c[1], c[2], a, b, s) > 0) === (fa > 0) ? q : -q; }
      const L = (A, k) => A[a * k[0] + k[1]] + (A[b * k[0] + k[1]] - A[a * k[0] + k[1]]) * s;
      const x = L(P, [3, 0]), y = L(P, [3, 1]), z = L(P, [3, 2]), nx = L(N, [3, 0]) / 127, ny = L(N, [3, 1]) / 127, nz = L(N, [3, 2]) / 127;
      const lift = taper ? 0.003 : thick, id = this.vert(x + nx * lift, y + ny * lift, z + nz * lift, nx, ny, nz, col, layerCode(layer, sway ? sway(x, y, z) : 0), 0);
      this.mixSkin(id, a, b, s);
      this.uv[id * 2] = L(this.uv, [2, 0]); this.uv[id * 2 + 1] = L(this.uv, [2, 1]);
      made.set(key, id); base[id] = [x, y, z, nx, ny, nz];
      return id;
    };
    if (edge) for (let t = range.i0; t < i1; t += 3) {
      const tv = [this.idx[t], this.idx[t + 1], this.idx[t + 2]], f = tv.map((vi) => edge(P[vi * 3], P[vi * 3 + 1], P[vi * 3 + 2], vi)), poly = [];
      if (!(f[0] > 0 || f[1] > 0 || f[2] > 0)) continue;
      for (let k = 0; k < 3; k++) {
        const a = tv[k], b = tv[(k + 1) % 3], fa = f[k], fb = f[(k + 1) % 3];
        if (fa > 0) poly.push(emit(a, a * 4, P[a * 3], P[a * 3 + 1], P[a * 3 + 2], a, taper ? 0.003 + (thick - 0.003) * smooth(0, taper, fa) : thick));
        if ((fa > 0) !== (fb > 0)) poly.push(crossing(a, b, fa, fb));
      }
      for (let k = 2; k < poly.length; k++) add(poly[0], poly[k - 1], poly[k]);
    }
    else for (let t = range.i0; t < i1; t += 3) {
      const tv = [this.idx[t], this.idx[t + 1], this.idx[t + 2]];
      const ins = tv.map((vi) => inside(P[vi * 3], P[vi * 3 + 1], P[vi * 3 + 2], vi));
      const nIn = ins[0] + ins[1] + ins[2];
      if (!nIn || (nIn < 3 && !cut)) continue;
      const side = (P[tv[0] * 3] + P[tv[1] * 3] + P[tv[2] * 3]) >= 0 ? 1 : -1;
      const anchor = tv[ins.indexOf(true)];
      const out = [];
      for (let k = 0; k < 3; k++) {
        const vi = tv[k];
        p[0] = P[vi * 3]; p[1] = P[vi * 3 + 1]; p[2] = P[vi * 3 + 2];
        if (ins[k]) out.push(emit(vi, vi * 4, p[0], p[1], p[2], vi));
        else {
          if (cut(p, side, vi) === false) { out.length = 0; break; }
          out.push(emit(vi, vi * 4 + (side > 0 ? 1 : 2), p[0], p[1], p[2], anchor));
        }
      }
      if (out.length < 3 || out[0] === out[1] || out[1] === out[2] || out[0] === out[2]) continue;
      add(out[0], out[1], out[2]);
    }
    if (!rim) return;
    // close the open edge down onto the garment so the layer reads as cloth with a thickness, not a floating skin
    const low = new Map();
    const lower = (id) => {
      let l = low.get(id);
      if (l !== undefined) return l;
      const bq = base[id];
      l = this.vert(bq[0] - bq[3] * 0.001, bq[1] - bq[4] * 0.001, bq[2] - bq[5] * 0.001, bq[3], bq[4], bq[5], col, this.mask[id * 4 + 3], 0);
      this.mask[l * 4] = this.mask[id * 4] * 0.8; this.mask[l * 4 + 1] = this.mask[id * 4 + 1] * 0.8; this.mask[l * 4 + 2] = this.mask[id * 4 + 2] * 0.8;
      this.copySkin(l, id);
      low.set(id, l);
      return l;
    };
    for (const e of edges.values()) {
      if (e.n !== 1) continue;
      this.quad(e.a, e.b, lower(e.b), lower(e.a));
    }
  }

  // Anatomy pass over a kit mesh just added (rest pose: arms hanging at x = ±0.207, front -z). The kit's figures are
  // built square: flat shoulder tops running out to puffed sleeve caps, a thick neck, a tube torso, heavy sleeves
  // and a straight cone of a skirt. One smooth rest-space displacement field, applied identically to skin, garment
  // and hair (so layers stay nested), reshapes them; normals follow through the field's Jacobian (finite
  // differences), so the shading stays true to the new shape. Arm weight comes from each vertex's own skin weights.
  //   body: { fem, senior, waist (0..1 extra taper), skirt (true for the dress's skirt) }
  sculpt({ v0, v1 }, body) {
    const P = this.pos, N = this.nrm, SI = this.si, SW = this.sw;
    const fem = body.fem ? 1 : 0;
    const field = (x, y, z, aw, out) => {
      const ax = Math.abs(x), sx = x < 0 ? -1 : 1;
      let nx = ax, ny = y, nz = z;
      // ---- body mass (build M: 0 slender-but-healthy .. 1 stout). Real limbs, not tubes: the upper arm full at the
      // biceps and deltoid, the forearm full below the elbow tapering to a slim (not twig) wrist; thighs clearly
      // thicker than calves, the calf muscle swelling behind the shin; the ribcage with depth front to back, a little
      // belly with age. Radial about each limb's own axis, so skin, sleeve and trouser stay nested.
      const M = body.mass ?? 0.5;
      if (aw > 0.02 && y > 0.9 && y < 1.47) {
        const up = smooth(1.17, 1.24, y) * smooth(1.47, 1.4, y), fore = smooth(0.95, 1.06, y) * smooth(1.2, 1.15, y);
        const ka = 1 + aw * ((0.1 + 0.1 * M) * up * (1 + 0.15 * Math.exp(-(((y - 1.32) / 0.06) ** 2))) + (0.08 + 0.1 * M) * fore * smooth(0.96, 1.12, y));
        const cx = 0.207 + aw * (0.01 + 0.01 * M) * smooth(1.44, 1.36, y);   // the fuller torso: the arm hangs a little clear
        nx = cx + (nx - 0.207) * ka; nz = -0.026 + (nz + 0.026) * ka;
        // biceps forward of the axis, triceps behind
        nz -= aw * up * (0.003 + 0.004 * M) * Math.exp(-(((y - 1.31) / 0.05) ** 2)) * smooth(-0.03, -0.05, z);
      }
      if (aw < 0.5 && y < 0.95) {
        const thigh = smooth(0.5, 0.66, y) * smooth(0.97, 0.86, y), calf = Math.exp(-(((y - 0.4) / 0.08) ** 2));
        const kl = 1 + (0.14 + 0.14 * M) * thigh + (0.12 + 0.08 * M) * calf * smooth(-0.015, 0.025, z) + (0.1 + 0.06 * M) * smooth(0.13, 0.24, y) * smooth(0.56, 0.46, y);
        // the inner thigh barely, and nothing at the crotch seam (the two legs' panels meet there: pushed together
        // they crossed and showed the trousers' dark lining)
        const seam = smooth(0.015, 0.06, nx) + (1 - smooth(0.015, 0.06, nx)) * smooth(0.82, 0.7, y);
        const lx = nx < 0.109 ? 0.109 + (nx - 0.109) * (1 + (kl - 1) * 0.3 * seam) : 0.109 + (nx - 0.109) * kl;
        nx = Math.max(0.004, lx); nz = 0.005 + (nz - 0.005) * (1 + (kl - 1) * seam);
      }
      if (aw < 0.5 && y > 0.86 && y < 1.52) {
        const tw = smooth(0.86, 0.98, y) * smooth(1.52, 1.42, y);
        const kz = 1 + (0.1 + 0.12 * M) * tw * (1 - aw * 2), kx = 1 + (0.04 + 0.06 * M) * tw * (1 - aw * 2) + (body.fem ? 0.03 + 0.03 * M : 0) * Math.exp(-(((y - 0.94) / 0.06) ** 2));
        nx *= kx; nz = -0.01 + (nz + 0.01) * kz;
        // the belly (middle age and later), soft and low; a sturdy back
        nz -= (body.belly || 0) * (0.01 + 0.018 * M) * Math.exp(-(((y - 1.03) / 0.08) ** 2)) * Math.exp(-((ax / 0.1) ** 2)) * smooth(-0.02, -0.08, z);
      }
      // the sleeve cap: what stands out past the shoulder joint comes in towards the deltoid's line (rounded, not pinched)
      if (nx > 0.205) nx = 0.205 + (nx - 0.205) * (1 - 0.35 * smooth(1.28, 1.38, y) * smooth(1.56, 1.47, y));
      // the torso's flank under the arm tucks in under the sleeve (the kit's side panel pokes through the sleeve cap
      // there, a ragged seam of interpenetrating cloth)
      if (aw < 0.5 && nx > 0.12) nx = 0.12 + (nx - 0.12) * (1 - 0.5 * (1 - 2 * aw) * smooth(1.18, 1.28, y) * smooth(1.52, 1.44, y));
      // a sloping shoulder line from the base of the neck to the point of the shoulder (the kit's runs out flat)
      ny -= (0.4 + 0.06 * fem) * Math.max(0, nx - 0.08) * smooth(1.37, 1.49, y);
      // the upper back rounds a little (a flat slab of a back reads as a box from behind)
      nz += (0.014 + 0.008 * (body.senior ? 1 : 0)) * (1 - aw) * smooth(0.0, 0.05, z) * Math.exp(-(((y - 1.35) / 0.08) ** 2));
      // cloth: sleeves fit closer towards their ends (no open tube round a thin forearm)
      if (body.cloth) { const kc = 1 - 0.08 * aw * smooth(1.34, 1.2, y) * smooth(0.93, 1.0, y); nx = 0.207 + (nx - 0.207) * kc; nz = -0.026 + (nz + 0.026) * kc; }
      // the neck slimmer (kit necks read thick under every collar); the jaw and skull untouched
      const kn = 1 - (0.035 + 0.02 * fem - 0.02 * M) * smooth(1.45, 1.5, y) * smooth(1.6, 1.545, y) * smooth(0.13, 0.085, nx);
      nx *= kn; nz = -0.02 + (nz + 0.02) * kn;
      // waist: chest -> waist -> hip taper (stronger for the women's builds); the arms beside it are left alone
      const kw = 1 - (0.035 + 0.045 * fem + (body.waist || 0) * 0.03) * (1 - aw) * Math.exp(-(((y - 1.1) / 0.075) ** 2));
      nx *= kw; nz = -0.01 + (nz + 0.01) * (1 - (1 - kw) * 0.5);
      // a shirt collar turned down onto the shoulders instead of a stand-up band round the neck
      if (body.collar && y > 1.485 && nx < 0.14) {
        const k = clamp01((y - 1.485) / 0.065);
        ny = 1.485 + (y - 1.485) * 0.42;
        const kr = 1 + 0.16 * k;
        nx *= kr; nz = -0.02 + (nz + 0.02) * kr;
      }
      // trousers: a little longer, breaking softly on the shoe
      if (body.trousers && y < 0.24 && nx > 0.03) {
        const k = smooth(0.24, 0.11, y);
        ny -= 0.022 * k;
        const kr = 1 + 0.1 * k;
        nx = 0.112 + (nx - 0.112) * kr; nz = -0.03 + (nz + 0.03) * kr;
      }
      // the skirt hangs: far less flare than the kit's cone, and soft vertical flutes towards the hem
      if (body.skirt && y < 0.96) {
        const o = 0.168 + (0.95 - y) * 0.258, t = 0.17 + (0.95 - Math.min(0.95, y)) * 0.12;
        const th = Math.atan2(z + 0.004, x);
        const k = (t / o) * (1 + 0.035 * Math.sin(th * 9 + 0.6) * smooth(0.86, 0.5, y));
        // (from the shape so far: the legs inside keep their fuller build)
        nx = nx * k; nz = -0.004 + (nz + 0.004) * k;
        // the hem: the kit rolls it into a thick tube; laid flat onto the skirt's line (not fully: keep J invertible)
        const hw = 0.85 * smooth(0.47, 0.425, y);
        if (hw > 0) {
          const c = Math.cos(th), sn = Math.sin(th);
          const R = (t * (1 + 0.035 * Math.sin(th * 9 + 0.6))) / Math.sqrt(c * c + (sn / 0.8) ** 2);
          nx = lerp(nx, Math.abs(R * c), hw); nz = lerp(nz, -0.004 + R * sn, hw);
        }
      }
      out[0] = nx * sx; out[1] = ny; out[2] = nz;
    };
    const o = [0, 0, 0], a = [0, 0, 0], bb = [0, 0, 0], J = new THREE.Matrix3(), nv = new THREE.Vector3();
    const e = 0.002;
    for (let i = v0; i < v1; i++) {
      let aw = 0;
      for (let k = 0; k < 4; k++) { const bi = SI[i * 4 + k]; if ((bi >= 7 && bi <= 9) || (bi >= 11 && bi <= 13) || bi >= 24) aw += SW[i * 4 + k] / 255; }
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      field(x, y, z, aw, o);
      // Jacobian columns by central differences; normal -> J^-T n
      const col = [];
      for (let c = 0; c < 3; c++) {
        const dx = c === 0 ? e : 0, dy = c === 1 ? e : 0, dz = c === 2 ? e : 0;
        field(x + dx, y + dy, z + dz, aw, a); field(x - dx, y - dy, z - dz, aw, bb);
        col.push((a[0] - bb[0]) / (2 * e), (a[1] - bb[1]) / (2 * e), (a[2] - bb[2]) / (2 * e));
      }
      J.set(col[0], col[3], col[6], col[1], col[4], col[7], col[2], col[5], col[8]);
      J.invert().transpose();
      nv.set(N[i * 3] / 127, N[i * 3 + 1] / 127, N[i * 3 + 2] / 127).applyMatrix3(J).normalize();
      // cloth round the shoulder: the sleeve rides a few millimetres over the body panel it overlaps (the two
      // z-fought in a ragged seam across the top of the arm)
      const lift = body.cloth ? 0.005 * smooth(0.35, 0.8, aw) * smooth(1.16, 1.26, y) * smooth(1.58, 1.48, y) : 0;
      P[i * 3] = o[0] + nv.x * lift; P[i * 3 + 1] = o[1] + nv.y * lift; P[i * 3 + 2] = o[2] + nv.z * lift;
      N[i * 3] = Math.round(nv.x * 127); N[i * 3 + 1] = Math.round(nv.y * 127); N[i * 3 + 2] = Math.round(nv.z * 127);
    }
  }

  // The kit's short / three-quarter sleeves are separate tubes whose tops run up inside the sleeve cap of the bodice
  // and break through it in a ragged patch over the top of the arm. Those tubes (small connected pieces hanging
  // beside the torso) are tucked in towards the arm's axis where they overlap the cap.
  // >>> cast-head: a sleeve follows the arm with an ease of ~1-1.5 cm. The build's arm scale (sculpt) inflated the kit's
  // already loose sleeves into balloons wider than the chest. Each ring of the sleeve (1 cm bands, by side) is drawn in
  // about its own centre to the arm's radius plus the ease (softly past it), a little more on the inner side under the
  // arm; a soft fold at the elbow.
  easeSleeves({ v0, v1 }, mass) {
    const P = this.pos, SI = this.si, SW = this.sw, NB = 50, Y0 = 0.98;
    const awOf = (i) => { let a = 0; for (let k = 0; k < 4; k++) { const bi = SI[i * 4 + k]; if ((bi >= 7 && bi <= 9) || (bi >= 11 && bi <= 13) || bi >= 24) a += SW[i * 4 + k] / 255; } return a; };
    const acc = new Float64Array(2 * NB * 3);
    const bin = (y) => Math.min(NB - 1, Math.max(0, Math.floor((y - Y0) / 0.01)));
    for (let i = v0; i < v1; i++) {
      const x = P[i * 3], y = P[i * 3 + 1];
      if (y < Y0 || y > 1.47 || Math.abs(x) < 0.12 || awOf(i) < 0.6) continue;
      const o = ((x < 0 ? 1 : 0) * NB + bin(y)) * 3;
      acc[o] += x; acc[o + 1] += P[i * 3 + 2]; acc[o + 2]++;
    }
    for (let i = v0; i < v1; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (y < Y0 || y > 1.47 || Math.abs(x) < 0.1) continue;
      const aw = awOf(i);
      if (aw < 0.3) continue;
      const o = ((x < 0 ? 1 : 0) * NB + bin(y)) * 3;
      if (acc[o + 2] < 6) continue;
      const cx = acc[o] / acc[o + 2], cz = acc[o + 1] / acc[o + 2];
      const dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz);
      if (r < 1e-5) continue;
      // (the arm's own radius - forearm ~3 cm, upper arm ~4.2, shoulder ~5 - plus a 1-1.5 cm ease)
      const base = y < 1.2 ? lerp(0.042, 0.052, (y - Y0) / 0.22) : y < 1.4 ? lerp(0.052, 0.064, (y - 1.2) / 0.2) : lerp(0.064, 0.074, (y - 1.4) / 0.07);
      const inner = Math.sign(dx) !== Math.sign(cx);   // (towards the body: under the arm)
      const rmax = base * (1 + 0.1 * mass) * (inner ? 0.88 : 1);
      if (r <= rmax) continue;
      const w = smooth(0.3, 0.6, aw) * smooth(1.47, 1.41, y);
      const fold = 1 + 0.03 * Math.sin(Math.atan2(dz, dx) * 3 + 1.1) * Math.exp(-(((y - 1.16) / 0.035) ** 2));
      const rn = lerp(r, (rmax + (r - rmax) * 0.15) * fold, w);
      P[i * 3] = cx + dx * (rn / r); P[i * 3 + 2] = cz + dz * (rn / r);
    }
  }
  // <<< cast-head
  tuckSleeves({ v0, v1, i0, i1 }) {
    const P = this.pos, n = v1 - v0;
    const key = (v) => `${Math.round(P[v * 3] * 4000)},${Math.round(P[v * 3 + 1] * 4000)},${Math.round(P[v * 3 + 2] * 4000)}`;
    const weld = new Map(), id = new Int32Array(n);
    for (let v = v0; v < v1; v++) { const k = key(v); if (!weld.has(k)) weld.set(k, weld.size); id[v - v0] = weld.get(k); }
    const par = Int32Array.from({ length: weld.size }, (_, i) => i);
    const f = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let t = i0; t < i1; t += 3) for (let k = 0; k < 2; k++) { const a = f(id[this.idx[t + k] - v0]), b = f(id[this.idx[t + k + 1] - v0]); if (a !== b) par[a] = b; }
    const st = new Map();
    for (let v = v0; v < v1; v++) {
      const c = f(id[v - v0]), e = st.get(c) || { n: 0, ymin: 9, ymax: -9, xmin: 9 };
      e.n++; e.ymin = Math.min(e.ymin, P[v * 3 + 1]); e.ymax = Math.max(e.ymax, P[v * 3 + 1]); e.xmin = Math.min(e.xmin, Math.abs(P[v * 3]));
      st.set(c, e);
    }
    // Where the two meet the shading must agree, or the seam reads as a torn edge however the surfaces sit: both
    // take the arm's own round normal there (radial about the hanging arm's axis)
    const N = this.nrm;
    let top = 0;
    for (const e of st.values()) if (e.n < 400 && e.ymax > 1.3 && e.ymax < 1.46 && e.ymin > 0.9 && e.xmin > 0.12) top = Math.max(top, e.ymax);
    if (top > 0) for (let v = v0; v < v1; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], ax = Math.sign(x) * 0.207;
      const rx = x - ax, rz = z + 0.026, rl = Math.hypot(rx, rz);
      if (Math.abs(x) < 0.15 || rl < 1e-4 || rl > 0.075) continue;
      const w = smooth(top - 0.16, top - 0.1, y) * smooth(top + 0.03, top - 0.03, y);
      if (w <= 0) continue;
      const ox = N[v * 3] / 127, oy = N[v * 3 + 1] / 127, oz = N[v * 3 + 2] / 127;
      if (ox * rx + oz * rz < 0) continue;                           // inner faces keep theirs
      const mx = lerp(ox, rx / rl, w), my = lerp(oy, oy * 0.6, w), mz = lerp(oz, rz / rl, w), ml = Math.hypot(mx, my, mz) || 1;
      N[v * 3] = Math.round((mx / ml) * 127); N[v * 3 + 1] = Math.round((my / ml) * 127); N[v * 3 + 2] = Math.round((mz / ml) * 127);
    }
    for (let v = v0; v < v1; v++) {
      const e = st.get(f(id[v - v0]));
      if (!(e.n < 400 && e.ymax > 1.3 && e.ymax < 1.46 && e.ymin > 0.9 && e.xmin > 0.12)) continue;
      // over the bodice's arm (a clean set-in seam), tucked under it only along its last few centimetres
      const y = P[v * 3 + 1], k = 1.07 - 0.62 * smooth(e.ymax - 0.075, e.ymax - 0.03, y), ax = Math.sign(P[v * 3]) * 0.207;
      P[v * 3] = ax + (P[v * 3] - ax) * k; P[v * 3 + 2] = -0.026 + (P[v * 3 + 2] + 0.026) * k;
    }
  }

  // A general rest-space displacement of vertices [v0, v1): field(x, y, z, i, out) writes the new position; normals
  // follow by the inverse-transpose Jacobian (central differences), so a sculpted surface shades as its new shape.
  warp({ v0, v1 }, field) {
    const P = this.pos, N = this.nrm, o = [0, 0, 0], a = [0, 0, 0], bb = [0, 0, 0], e = 0.0008;
    const J = new THREE.Matrix3(), nv = new THREE.Vector3(), col = new Array(9);
    for (let i = v0; i < v1; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (!field(x, y, z, i, o)) continue;
      for (let c = 0; c < 3; c++) {
        field(x + (c === 0 ? e : 0), y + (c === 1 ? e : 0), z + (c === 2 ? e : 0), i, a);
        field(x - (c === 0 ? e : 0), y - (c === 1 ? e : 0), z - (c === 2 ? e : 0), i, bb);
        col[c * 3] = (a[0] - bb[0]) / (2 * e); col[c * 3 + 1] = (a[1] - bb[1]) / (2 * e); col[c * 3 + 2] = (a[2] - bb[2]) / (2 * e);
      }
      J.set(col[0], col[3], col[6], col[1], col[4], col[7], col[2], col[5], col[8]).invert().transpose();
      nv.set(N[i * 3] / 127, N[i * 3 + 1] / 127, N[i * 3 + 2] / 127).applyMatrix3(J).normalize();
      P[i * 3] = o[0]; P[i * 3 + 1] = o[1]; P[i * 3 + 2] = o[2];
      N[i * 3] = Math.round(nv.x * 127); N[i * 3 + 1] = Math.round(nv.y * 127); N[i * 3 + 2] = Math.round(nv.z * 127);
    }
  }

  // Recompute vertex normals from the faces (area weighted, welded by position so UV seams stay smooth) where
  // `region(x, y, z)` holds. The kit's sleeve caps carry normals that do not match their surface: a ragged dark
  // patch across the top of every arm, whatever the light.
  // `around`: the vertices next to it have a say in which side a normal is on (not for the devotional figures: their
  // ornaments are laid along these normals and must stay where they are).
  renormal({ v0, v1, i0, i1 }, region, around = false) {
    const P = this.pos, N = this.nrm;
    const key = (v) => `${Math.round(P[v * 3] * 4000)},${Math.round(P[v * 3 + 1] * 4000)},${Math.round(P[v * 3 + 2] * 4000)}`;
    const weld = new Map(), id = new Int32Array(v1 - v0);
    for (let v = v0; v < v1; v++) { const k = key(v); if (!weld.has(k)) weld.set(k, weld.size); id[v - v0] = weld.get(k); }
    const acc = new Float32Array(weld.size * 3), side = new Float32Array((v1 - v0) * 3);
    for (let t = i0; t < i1; t += 3) {
      const a = this.idx[t], b = this.idx[t + 1], c = this.idx[t + 2];
      for (let k = 0; k < 3; k++) { side[(a - v0) * 3 + k] += N[b * 3 + k] + N[c * 3 + k]; side[(b - v0) * 3 + k] += N[a * 3 + k] + N[c * 3 + k]; side[(c - v0) * 3 + k] += N[a * 3 + k] + N[b * 3 + k]; }
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      for (const v of [a, b, c]) { const u = id[v - v0] * 3; acc[u] += fx; acc[u + 1] += fy; acc[u + 2] += fz; }
    }
    for (let v = v0; v < v1; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      const w = region(x, y, z);
      if (w <= 0) continue;
      const u = id[v - v0] * 3, l = Math.hypot(acc[u], acc[u + 1], acc[u + 2]);
      if (l < 1e-12) continue;
      // keep the side the kit's normals are on (a two-sided panel must not flip): its own and those around it, for one
      // that the reshaping had knocked askew came out inside out, a dark chip in the cloth
      const ox = N[v * 3] / 127, oy = N[v * 3 + 1] / 127, oz = N[v * 3 + 2] / 127;
      let nx = acc[u] / l, ny = acc[u + 1] / l, nz = acc[u + 2] / l;
      const s = (v - v0) * 3, sl = around ? 1 / (Math.hypot(side[s], side[s + 1], side[s + 2]) || 1) : 0;
      if (nx * (ox + side[s] * sl) + ny * (oy + side[s + 1] * sl) + nz * (oz + side[s + 2] * sl) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const mx = lerp(ox, nx, w), my = lerp(oy, ny, w), mz = lerp(oz, nz, w), ml = Math.hypot(mx, my, mz);
      if (ml < 1e-3) continue;   // (cast-head: never a zero normal)
      N[v * 3] = Math.round((mx / ml) * 127); N[v * 3 + 1] = Math.round((my / ml) * 127); N[v * 3 + 2] = Math.round((mz / ml) * 127);
    }
  }

  // Copy the skin weights of the nearest vertex in [v0, v1) to vertices [from, to): small trims riding on cloth.
  rideOn(range, from, to) {
    const P = this.pos;
    for (let i = from; i < to; i++) {
      let best = -1, bd = Infinity;
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      for (let j = range.v0; j < range.v1; j++) {
        const d = (P[j * 3] - x) ** 2 + (P[j * 3 + 1] - y) ** 2 + (P[j * 3 + 2] - z) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
      if (best >= 0) this.copySkin(i, best);
    }
  }

  // Index-only detail level: vertices are clustered on a grid (per layer and skin part, so layers never bleed into each
  // other) and every triangle is re-pointed at its cluster's first vertex. Shares all vertex buffers with the full mesh.
  // `keepFace` false is for figures a few pixels tall (the whole head is clustered too).
  lodIndex(cell, keepFace = true) {
    const rep = new Uint32Array(this.nv);
    // close-up detail (brows, beards, a plait) is a few pixels at LOD distances: left out, so mid/far LODs do not grow
    const drop = new Uint8Array(this.nv);
    for (const [a, b] of this.detail || []) drop.fill(1, a, b);
    const cells = new Map();
    for (let i = 0; i < this.nv; i++) {
      if (keepFace && !this.faceCell && this.pos[i * 3 + 1] > 1.46 && this.mask[i * 4 + 3] < 48) { rep[i] = i; continue; }   // faces stay faces
      const inv = 1 / (keepFace && this.faceCell && this.pos[i * 3 + 1] > 1.46 && this.mask[i * 4 + 3] < 48 ? this.faceCell : this.pos[i * 3 + 1] > 1.42 ? cell * (keepFace ? 0.45 : 0.6) : cell);       // the head keeps a finer grid: faces stay faces
      const o = i * 4, layer = Math.floor(this.mask[o + 3] / 48);
      const part = layer === 0 ? (this.mask[o + 1] > 127 ? 1 : this.mask[o + 2] > 127 ? 2 : 0) : 0;
      const kx = Math.floor(this.pos[i * 3] * inv) + 64, ky = Math.floor(this.pos[i * 3 + 1] * inv) + 8, kz = Math.floor(this.pos[i * 3 + 2] * inv) + 64;
      const key = ((kx * 256 + ky) * 256 + kz) * 32 + layer * 4 + part;
      const r = cells.get(key);
      if (r === undefined) { cells.set(key, i); rep[i] = i; } else rep[i] = r;
    }
    const out = [];
    for (let t = 0; t < this.ni; t += 3) {
      const a = rep[this.idx[t]], b = rep[this.idx[t + 1]], c = rep[this.idx[t + 2]];
      if (a === b || b === c || a === c) continue;
      if (drop[this.idx[t]] || drop[this.idx[t + 1]] || drop[this.idx[t + 2]]) continue;
      if (this.mask[a * 4 + 2] > 127 && this.mask[a * 4 + 3] < 48) continue;      // eyelashes: gone at a distance
      out.push(a, b, c);
    }
    return out;
  }

  // Soft hairline: hair vertices lying close over the scalp (where the hair shell meets the skin: hairline, temples,
  // nape) get a 0..1 weight in the mask's green channel (kept under the accent threshold); the shader thins the
  // hair towards the scalp there instead of ending it in a hard dark edge.
  markHairEdge({ v0, v1 }, skin) {
    const C = 0.02, grid = new Map(), P = this.pos;
    const cell = (x, y, z) => `${Math.floor(x / C)},${Math.floor(y / C)},${Math.floor(z / C)}`;
    for (let v = skin.v0; v < skin.v1; v++) {
      if (P[v * 3 + 1] < 1.38) continue;
      const k = cell(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(v);
    }
    for (let v = v0; v < v1; v++) {
      const o = v * 4;
      if (Math.max(this.mask[o], this.mask[o + 1], this.mask[o + 2]) >= 64) continue;   // accent parts (ties, pins)
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      let d2 = Infinity;
      const cx = Math.floor(x / C), cy = Math.floor(y / C), cz = Math.floor(z / C);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const list = grid.get(`${cx + i},${cy + j},${cz + k}`);
        if (list) for (const s of list) d2 = Math.min(d2, (P[s * 3] - x) ** 2 + (P[s * 3 + 1] - y) ** 2 + (P[s * 3 + 2] - z) ** 2);
      }
      // only along the hairline (forehead, temples, nape), not over the crown where the shell is thin too
      const w = clamp01(1 - (Math.sqrt(d2) - 0.003) / 0.009) * (z < -0.03 ? smooth(1.785, 1.745, y) : smooth(1.73, 1.67, y));
      this.mask[o + 1] = Math.round(w * 60);
    }
  }

  build() {
    const nv = this.nv;
    const mk = (arr, size, Type, norm) => new THREE.BufferAttribute(arr.slice(0, nv * size), size, norm);
    const attrs = {
      position: mk(this.pos, 3, Float32Array, false),
      normal: mk(this.nrm, 3, Int8Array, true),
      uv: mk(this.uv, 2, Uint16Array, true),
      aMask: mk(this.mask, 4, Uint8Array, true),
      skinIndex: mk(this.si, 4, Uint8Array, false),
      skinWeight: mk(this.sw, 4, Uint8Array, true),
    };
    const IndexType = nv < 65536 ? Uint16Array : Uint32Array;
    const make = (indices) => {
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a);
      g.setIndex(new THREE.BufferAttribute(IndexType.from(indices), 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0), 1.45);
      g.boundingBox = new THREE.Box3(new THREE.Vector3(-1.2, -0.1, -1.2), new THREE.Vector3(1.2, 2.4, 1.2));
      return g;
    };
    // >>> cast-head: ranges kept only in the mid / far LODs (the kit hair cap where a MakeHuman style replaces it)
    let fullIx = this.idx.subarray(0, this.ni);
    if (this.fullDrop) {
      const drop = new Uint8Array(nv);
      for (const [a, b] of this.fullDrop) drop.fill(1, a, b);
      const out = [];
      for (let t = 0; t < this.ni; t += 3) if (!drop[this.idx[t]]) out.push(this.idx[t], this.idx[t + 1], this.idx[t + 2]);
      fullIx = out;
    }
    // <<< cast-head
    return { full: make(fullIx), far: make(this.lodIndex(0.0356)), dist: make(this.lodIndex(0.074, false)), tris: fullIx.length / 3 };
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// 3. Textures made here: softly aged face maps for the 50s-60s couples (painted over the kit's portraits) and two
//    lighter iris colours. Everything else (the two base portraits, the brown eye) is the kit's shared set.
// ---------------------------------------------------------------------------------------------------------------------
const FACE = { u0: 0.74, du: 0.26, v0: 0.28, dv: 0.44, vMid: 0.4835 };

function makeAgedFace(baseTex, masculine) {
  const src = baseTex?.image;
  if (!src || typeof document === 'undefined') return null;
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.drawImage(src, 0, 0, S, S);
  // face UV: u runs DOWN the face (brow 0.815, eye 0.838, nose tip 0.878, mouth 0.904), v across it about vMid
  const px = (u, v) => [((u - FACE.u0) / FACE.du) * S, (1 - (v - FACE.v0) / FACE.dv) * S];
  const vm = FACE.vMid;
  const line = (pts, w, style) => {
    ctx.strokeStyle = style; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath();
    const p0 = px(pts[0][0], pts[0][1]), p1 = px(pts[1][0], pts[1][1]), p2 = px(pts[2][0], pts[2][1]);
    ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); ctx.stroke();
  };
  ctx.save();
  ctx.filter = 'blur(1.6px)';
  const warm = masculine ? 'rgba(120,78,60,0.26)' : 'rgba(128,84,68,0.20)';
  const fine = masculine ? 'rgba(120,80,62,0.20)' : 'rgba(128,86,70,0.15)';
  for (const s of [-1, 1]) {
    // smile lines from the wing of the nose past the corner of the mouth
    line([[0.874, vm + s * 0.024], [0.892, vm + s * 0.040], [0.912, vm + s * 0.040]], 3.2, warm);
    // two soft lines at the outer corner of the eye, a soft fold under it
    line([[0.8365, vm + s * 0.058], [0.8355, vm + s * 0.066], [0.8335, vm + s * 0.074]], 1.5, fine);
    line([[0.8395, vm + s * 0.058], [0.8415, vm + s * 0.066], [0.8440, vm + s * 0.072]], 1.5, fine);
    line([[0.8470, vm + s * 0.020], [0.8510, vm + s * 0.036], [0.8480, vm + s * 0.052]], 2.4, fine);
    // brows a little lighter and greyer
    line([[0.8155, vm + s * 0.016], [0.8118, vm + s * 0.043], [0.8178, vm + s * 0.059]], masculine ? 6.5 : 4.6, 'rgba(196,188,180,0.42)');
  }
  // two faint lines across the forehead, a softer lip colour
  line([[0.789, vm - 0.05], [0.7875, vm], [0.789, vm + 0.05]], 1.6, fine);
  line([[0.7985, vm - 0.044], [0.7972, vm], [0.7985, vm + 0.044]], 1.4, fine);
  ctx.filter = 'blur(3px)';
  const lp = px(0.905, vm);
  ctx.fillStyle = 'rgba(226,196,176,0.22)';
  ctx.beginPath(); ctx.ellipse(lp[0], lp[1], 16, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// Same layout as the kit's eye map (iris radius 0.278 of the tile, centred), other iris colours.
function makeEyeTexture(inner, mid, outer, fleck) {
  if (typeof document === 'undefined') return null;
  const S = 256, cx = S / 2, cy = S / 2, R = S * 0.278;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  const sc = ctx.createRadialGradient(cx, cy, S * 0.14, cx, cy, S * 0.5);
  sc.addColorStop(0, '#faf8f5'); sc.addColorStop(0.6, '#f0ece6'); sc.addColorStop(1, '#d6c1b9');
  ctx.fillStyle = sc; ctx.fillRect(0, 0, S, S);
  const ig = ctx.createRadialGradient(cx, cy, R * 0.22, cx, cy, R);
  ig.addColorStop(0, inner); ig.addColorStop(0.5, mid); ig.addColorStop(0.86, outer); ig.addColorStop(1, '#141414');
  ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  const rnd = mulberry32(0x51f3 + inner.length * 77 + inner.charCodeAt(2));
  for (let i = 0; i < 180; i++) {
    const a = rnd() * Math.PI * 2, r0 = R * (0.34 + rnd() * 0.12), r1 = R * (0.72 + rnd() * 0.24);
    ctx.strokeStyle = rnd() > 0.4 ? fleck.replace('A', (0.10 + rnd() * 0.22).toFixed(3)) : `rgba(14,16,20,${(0.12 + rnd() * 0.18).toFixed(3)})`;
    ctx.lineWidth = 0.8 + rnd() * 1.3;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
  }
  const lg = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.07);
  lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.55, 'rgba(18,14,14,0.6)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(cx, cy, R * 1.07, 0, Math.PI * 2); ctx.fill();
  const sh = ctx.createLinearGradient(0, cy - R * 1.15, 0, cy - R * 0.08);
  sh.addColorStop(0, 'rgba(22,14,12,0.42)'); sh.addColorStop(1, 'rgba(22,14,12,0)');
  ctx.fillStyle = sh; ctx.fillRect(cx - R * 1.5, cy - R * 1.5, R * 3, R * 1.5);
  ctx.fillStyle = '#050406'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.35, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,252,246,0.96)';
  ctx.beginPath(); ctx.ellipse(cx + R * 0.33, cy - R * 0.34, R * 0.14, R * 0.10, -0.45, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,236,0.42)';
  ctx.beginPath(); ctx.ellipse(cx - R * 0.28, cy + R * 0.32, R * 0.075, R * 0.055, 0.35, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------------------------------------------------
// 4. The one cast material: a physical material whose albedo / roughness / sheen are chosen per layer in the shader.
//    Every resident owns an instance (own uniforms); all instances share one program.
//    Surface response (all filtered: the micro detail is the shared mipmapped texture of ./real-detail.js, sampled
//    tri-planarly in rest space so it rides with the skin, and every analytic pattern is faded by its own footprint):
//      cloth  fine heathered weave (sub-pixel past ~1 m, so it reads as tone, never as a screen-door pattern), soft
//             folds where the skin weights blend two bones (elbows, knees, waist), creases a touch darker;
//      skin   wrapped diffuse with a warm terminator (light bleeding through skin), low fine-varied specular;
//      hair   strands flowing from the crown: streaked albedo + groove relief along the flow and a two-lobe
//             Kajiya-Kay highlight (white primary, hair-tinted secondary) instead of a smooth helmet sheen.
// ---------------------------------------------------------------------------------------------------------------------
const CAST_BONES = `#define CB_UARM_L ${B.UARM_L}.0
#define CB_FARM_L ${B.FARM_L}.0
#define CB_UARM_R ${B.UARM_R}.0
#define CB_FARM_R ${B.FARM_R}.0
#define CB_THIGH_L ${B.THIGH_L}.0
#define CB_SHIN_L ${B.SHIN_L}.0
#define CB_THIGH_R ${B.THIGH_R}.0
#define CB_SHIN_R ${B.SHIN_R}.0
#define CB_HIPS ${B.HIPS}.0
#define CB_SPINE ${B.SPINE}.0`;

// Direct light with two cast-only terms; both are zero for every other layer, so the stock BRDF runs unchanged there.
// (and a wider 12-tap kernel of at least ~3 texels: a figure is small against the cascade's texels, so leaf, awning and
// self shadows on clothes must come out as broad soft gradients, never texel-sized mottling)
const CAST_SHADOW_PARS = (() => {
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const a = src.indexOf('float radius = shadowRadius * texelSize.x;'), b = src.indexOf(') * 0.2;', a);
  if (a < 0 || b < 0) return src.replace('interleavedGradientNoise( gl_FragCoord.xy ) * PI2', '0.9');
  return src.slice(0, a) + `float radius = max( shadowRadius, 3.0 ) * texelSize.x;
				shadow = 0.0;
				for ( int i = 0; i < 12; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 12, 0.9 ) * radius, shadowCoord.z ) );
				shadow *= ( 1.0 / 12.0 );` + src.slice(b + 8);
})();
const CAST_LIGHTS = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace('vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', `vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	float cNL = dot( geometryNormal, directLight.direction );
	vec3 cIrrD = irradiance;
	if ( cWrap > 0.0 ) {
		// skin: light wraps past the terminator, red furthest (scattering under the skin)
		vec3 cW = cWrap * vec3( 1.0, 0.56, 0.42 );
		cIrrD = clamp( ( vec3( cNL ) + cW ) / ( 1.0 + cW ), 0.0, 1.0 ) * directLight.color;
	}
	if ( cHair > 0.0 ) {
		vec3 cH = normalize( directLight.direction + geometryViewDir );
		vec3 cT1 = normalize( cHairT + geometryNormal * 0.14 );
		vec3 cT2 = normalize( cHairT - geometryNormal * 0.10 );
		float cD1 = dot( cT1, cH ), cD2 = dot( cT2, cH );
		float cS1 = pow( max( 1.0 - cD1 * cD1, 0.0 ), 90.0 );
		float cS2 = pow( max( 1.0 - cD2 * cD2, 0.0 ), 18.0 );
		reflectedLight.directSpecular += directLight.color * smoothstep( -0.15, 0.35, cNL ) * cHair * ( cS1 * 0.055 * vec3( 1.0, 0.97, 0.92 ) + cS2 * 0.06 * cHairTint );
	}`)
  .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );',
    'reflectedLight.directDiffuse += cIrrD * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );');

function createCastMaterial(u, sculpt = null) {      // (sculpt: ./vrindavan-heads.js adds its faces to the shader)
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#c8a88e', roughness: 0.6, metalness: 0, sheen: 1, sheenRoughness: 0.56, sheenColor: new THREE.Color('#ffffff'),
    specularIntensity: 0.44, side: THREE.DoubleSide, shadowSide: THREE.BackSide,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
${CAST_BONES}
attribute vec4 aMask;
uniform vec4 uSway;
uniform vec4 uBend;
uniform float uBendH;
varying vec2 vCUv;
varying vec3 vCMask;
varying vec3 vCPos;
varying vec3 vCNrm;
varying vec3 vCAx;
varying vec3 vCAy;
varying float vCLayer;
varying float vCFold;`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
{
  // the rest frame's x / y axes as skinned and seen from the camera: rest-space detail normals map through them
  vec3 cAx = vec3( 1.0, 0.0, 0.0 ), cAy = vec3( 0.0, 1.0, 0.0 );
  #ifdef USE_SKINNING
    cAx = ( skinMatrix * vec4( cAx, 0.0 ) ).xyz; cAy = ( skinMatrix * vec4( cAy, 0.0 ) ).xyz;
  #endif
  vCAx = normalize( ( modelViewMatrix * vec4( cAx, 0.0 ) ).xyz );
  vCAy = normalize( ( modelViewMatrix * vec4( cAy, 0.0 ) ).xyz );
  // folds: where the skin weights blend two bones of a bending joint (elbow, knee, waist)
  float cFold = 0.0;
  #ifdef USE_SKINNING
    vec4 cSi = skinIndex, cSw = skinWeight;
    #define CB_W(b) dot( cSw, vec4( lessThan( abs( cSi - vec4( b ) ), vec4( 0.5 ) ) ) )
    // only as far as the joint is actually bent (uBend: elbows, knees; uBendH: hips when seated)
    cFold = max( max( CB_W( CB_UARM_L ) * CB_W( CB_FARM_L ) * uBend.x, CB_W( CB_UARM_R ) * CB_W( CB_FARM_R ) * uBend.y ),
                 max( max( CB_W( CB_THIGH_L ) * CB_W( CB_SHIN_L ) * uBend.z, CB_W( CB_THIGH_R ) * CB_W( CB_SHIN_R ) * uBend.w ),
                      CB_W( CB_HIPS ) * ( CB_W( CB_SPINE ) + CB_W( CB_THIGH_L ) + CB_W( CB_THIGH_R ) ) * uBendH ) ) * 4.0;
    #undef CB_W
  #endif
  vCFold = clamp( cFold, 0.0, 1.0 );
  vCNrm = normal;
}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  float cCode = aMask.a * 255.0;
  float cLayer = floor(cCode / 48.0 + 0.02);
  float cSw = (cCode - cLayer * 48.0) / 47.0;
  vCLayer = cLayer; vCMask = aMask.rgb; vCUv = uv; vCPos = position;
  vCFold *= 1.0 - smoothstep(0.05, 0.3, cSw);   // loose drapes (saree, skirts) fall in long folds, not rings
  // loose cloth and long hair: a slow two-axis sway plus a trailing lean when the body moves (rest space, before skinning)
  float cPh = uSway.x + position.y * 6.0 + uSway.w;
  transformed.x += sin(cPh * 1.31) * uSway.y * cSw;
  transformed.z += (cos(cPh) * uSway.y + uSway.z) * cSw;
}`)
      // self-shadow acne: at ~1 m the shadow texels of the figure's own silhouette read as a fine screen-door grid on
      // sunlit cloth. Push the shadow lookup a few centimetres along the normal (figure scale; walls keep the scene bias).
      .replace('#include <shadowmap_vertex>', `#ifdef USE_SHADOWMAP
  vec4 cWP0 = worldPosition;
  worldPosition.xyz += normalize( transformNormalByInverseViewMatrix( transformedNormal, viewMatrix ) ) * 0.05;
#endif
#include <shadowmap_vertex>
#ifdef USE_SHADOWMAP
  worldPosition = cWP0;
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${REAL_DETAIL_GLSL}
uniform vec3 uSkinTint;
uniform vec3 uBodyBase;
uniform sampler2D uFaceMap;
uniform sampler2D uEyeMap;
uniform vec2 uEyeTile;   // (cast-head: atlas tile, tile count)
uniform vec2 uFaceFx;
uniform vec3 uPrimary;
uniform vec3 uAccent;
uniform vec3 uZari;
uniform vec3 uIvory;
uniform vec3 uCloth;
uniform vec3 uHairCol;
uniform vec4 uHairGrey;
varying vec2 vCUv;
varying vec3 vCMask;
varying vec3 vCPos;
varying vec3 vCNrm;
varying vec3 vCAx;
varying vec3 vCAy;
varying float vCLayer;
varying float vCFold;
float cRough = 0.6;
float cMetal = 0.0;
vec3 cSheen = vec3(0.0);
vec3 cGlow = vec3(0.0);
float cWrap = 0.0;
float cHair = 0.0;
vec3 cHairT = vec3(0.0, 1.0, 0.0);
vec3 cHairTint = vec3(0.0);
vec3 cDN = vec3(0.0);     // rest-space normal offset from detail / folds / strands
float cFoot = 0.0;        // pixel footprint (metres) at this fragment: fades what would alias
float cSq(float x) { return x * x; }
// >>> cast-head
${HEAD_GLSL}
// <<< cast-head
// cloth: heathered weave tone + folds; returns the albedo multiplier, writes the relief to cDN
float cClothDetail(float foldAmt) {
  vec4 fine = drTri(vCPos, vCNrm, 9.0);
  // fine weave relief only (the broad tone variation read as camouflage blotches in soft light)
  cDN += (drTriNormal(vCPos, vCNrm, 21.0, 0.04) - vCNrm) * (1.0 - smoothstep(0.003, 0.008, cFoot));
  float fade = 1.0 - smoothstep(0.005, 0.011, cFoot);
  vec3 grad = vec3(0.0);
  float shade = 0.0;
  // compression folds across a bent joint (elbow, knee, seated waist/lap): rings, strongest on the inner (front) side
  float fold = vCFold * foldAmt * fade * (0.45 + 0.55 * smoothstep(0.03, -0.06, vCPos.z));
  float fph = vCPos.y * 150.0 + sin(vCPos.x * 31.0 + vCPos.z * 23.0) * 1.6;
  float ring = sin(fph);
  grad.y += cos(fph) * 150.0 * 0.0013 * fold;
  shade += fold * (0.5 - 0.5 * ring);
  // a few soft folds radiating from each armpit down across the chest / back (torso only, not on the sleeve)
  float ax = abs(vCPos.x);
  vec2 ap = vec2(ax - 0.165, vCPos.y - 1.375);
  float ar = length(ap);
  float aEnv = smoothstep(0.015, 0.05, ar) * (1.0 - smoothstep(0.07, 0.17, ar)) * step(ax, 0.17) * smoothstep(0.0, -0.04, ap.y) * fade * foldAmt;
  if (aEnv > 0.001) {
    float phi = atan(ap.y, ap.x);
    float aw = sin(phi * 9.0);
    vec2 gphi = vec2(-ap.y, ap.x) / max(ar * ar, 1e-4);
    vec2 g2 = cos(phi * 9.0) * 9.0 * gphi * 0.0011 * aEnv;
    grad.x += g2.x * sign(vCPos.x); grad.y += g2.y;
    shade += aEnv * 0.35 * (0.5 - 0.5 * aw);
  }
  // cloth hanging from the chest: two or three long vertical folds down the front below the bust
  float vEnv = smoothstep(1.28, 1.18, vCPos.y) * smoothstep(0.95, 1.05, vCPos.y) * smoothstep(-0.06, -0.12, vCPos.z) * step(ax, 0.15) * fade * foldAmt;
  float vph = vCPos.x * 38.0 + 0.7;
  grad.x += cos(vph) * 38.0 * 0.0007 * vEnv;
  shade += vEnv * 0.25 * (0.5 - 0.5 * sin(vph));
  cDN -= grad - vCNrm * dot(vCNrm, grad);
  cRough += (fine.b - 0.5) * 0.08;
  return (1.0 + (fine.b - 0.5) * 0.04) * (1.0 - clamp(shade, 0.0, 1.0) * 0.1);
}`)
      .replace('#include <color_fragment>', `{
  cFoot = length(vViewPosition) * 0.0013;
  float cL = floor(vCLayer + 0.5);
  vec3 cCol;
  if (cL < 0.5) {
    // >>> cast-head: eyes lit (no glow) with the upper lid's shadow; lash only along the upper lid, the lower edge
    // of the kit's lash ring is the lower lid's moist margin
    vec3 hp = headPos();
    if (vCMask.g > 0.5) {
      cCol = texture2D(uEyeMap, vec2((clamp(vCUv.x, 0.004, 0.996) + uEyeTile.x) / uEyeTile.y, vCUv.y)).rgb;
      cCol *= 1.0 - 0.5 * smoothstep(1.6685, 1.6765, hp.y);
      cRough = 0.05; cGlow = cCol * 0.045;
    } else if (vCMask.b > 0.5) {
      float up = smoothstep(1.6655, 1.6688, hp.y);
      vec3 margin = uBodyBase * uSkinTint * vec3(0.84, 0.6, 0.58);
      // (dark at the lash line, the fringe of lash tips above it thinner: skin shows between the lashes)
      vec3 lash = mix(vec3(0.03, 0.022, 0.018), uBrowCol * 0.35, 0.3);
      lash = mix(lash, uBodyBase * uSkinTint * 0.5, smoothstep(1.6685, 1.6725, hp.y) * 0.65);
      lash = mix(lash, uBodyBase * uSkinTint * 0.62, smoothstep(0.038, 0.047, abs(hp.x)) * 0.8);   // (no black wedge past the corner)
      lash = mix(lash, mix(uBodyBase * uSkinTint * 0.42, lash, 0.35), uHeadCards);   // (lash cards: only the lid line)
      cCol = mix(margin, lash, up);
      cRough = mix(0.3, 0.76, up);
    // <<< cast-head
    } else {
      vec3 body = uBodyBase;
      vec2 fuv = vec2((vCUv.x - 0.74) / 0.26, (vCUv.y - 0.28) / 0.44);
      float fMask = smoothstep(0.01, 0.12, fuv.x) * (1.0 - smoothstep(0.88, 0.99, fuv.x)) * smoothstep(0.04, 0.16, fuv.y) * (1.0 - smoothstep(0.84, 0.96, fuv.y));
      float lip = 0.0;
      float skinL = 1.0, photo = 0.0;   // (cast-head: the photographed skin's luminance ratio, and where it shows)
      if (fMask > 0.001) {
        vec3 face = texture2D(uFaceMap, clamp(fuv, 0.002, 0.998)).rgb;
        // >>> cast-head: the photographed skin (its detail and colour relative to this resident's own tone)
        if (uSkinOn > 0.5) {
          vec4 ps = headSkin(fuv);
          face = uBodyBase * ps.rgb;
          skinL = ps.a; photo = fMask;
        }
        // the portrait's painted brows give way to the shaped brows below
        float pb = smoothstep(0.086, 0.07, abs(hp.x)) * smoothstep(1.668, 1.678, hp.y) * smoothstep(1.718, 1.706, hp.y);
        // (and its painted lid crease and lash line, which no longer meet the lids the face warp moved)
        vec2 eo = vec2((abs(hp.x) - 0.029) / 0.026, (hp.y - 1.668) / 0.0135);
        float pe = smoothstep(1.0, 0.75, length(eo));
        // (only what the portrait painted darker than its base is lifted: its other tones stay, no patch)
        if (uSkinOn < 0.5) face = mix(face, max(face, uBodyBase * vec3(0.95, 0.93, 0.92)), max(pb, pe));
        // <<< cast-head
        // lips: redder than the surrounding skin in the portrait; a touch glossier
        lip = smoothstep(0.035, 0.09, face.r - face.g * 1.18) * fMask;
        if (uSkinOn > 0.5) lip = smoothstep(1.04, 1.16, (face.r / uBodyBase.r) / max(face.g / uBodyBase.g, 0.05)) * fMask;   // (cast-head)
        face.r = min(0.95, face.r * (1.0 + uFaceFx.y * 0.04));
        float jaw = smoothstep(0.62, 0.80, fuv.x) * (1.0 - smoothstep(0.87, 0.96, fuv.x)) * (1.0 - smoothstep(0.18, 0.38, abs(fuv.y - 0.4625)));
        face *= 1.0 - uFaceFx.x * 0.085 * jaw;
        body = mix(body, face, fMask);
        // lips: a little more colour and a darker parting line between them (the portrait's lips are near skin tone)
        body = mix(body, body * vec3(0.98, 0.74, 0.76), lip * (0.5 - 0.4 * photo));   // (cast-head: the photograph's own lips)
      }
      // living colour in rest space: warmth over the cheeks, the nose and the ears; the lip line and the shadow at the
      // mouth's corners; a soft sheen on the forehead and nose, the lower lip a little glossier (no plastic shine)
      vec3 fp = vec3(abs(vCPos.x), vCPos.y, vCPos.z);
      float fr = smoothstep(0.07, 0.115, -fp.z);
      float warm = (exp(-cSq((fp.x - 0.047) / 0.02) - cSq((fp.y - 1.632) / 0.016)) * 0.85
        + exp(-cSq(fp.x / 0.011) - cSq((fp.y - 1.628) / 0.01)) * 0.6) * fr
        + exp(-cSq((fp.x - 0.086) / 0.012) - cSq((fp.y - 1.64) / 0.025)) * 0.55;
      body = mix(body, body * vec3(1.03, 0.9, 0.88), clamp(warm, 0.0, 1.0) * (0.55 - 0.3 * photo));   // (cast-head)
      float mouth = exp(-cSq(fp.x / 0.019) - cSq((fp.y - 1.6085) / 0.0011)) * fr;
      float corners = exp(-cSq((fp.x - 0.022) / 0.003) - cSq((fp.y - 1.609) / 0.002)) * fr;
      body *= 1.0 - (0.34 * mouth + 0.16 * corners) * (1.0 - 0.6 * photo);   // (cast-head)
      float vermil = exp(-cSq(fp.x / 0.017)) * (exp(-cSq((fp.y - 1.6025) / 0.0045)) + 0.85 * exp(-cSq((fp.y - 1.6150) / 0.0035))) * fr;
      body = mix(body, body * vec3(0.93, 0.7, 0.71), clamp(vermil * 0.55, 0.0, 0.6) * (1.0 - 0.75 * photo));   // (cast-head)
      float tz = (exp(-cSq(fp.x / 0.03) - cSq((fp.y - 1.705) / 0.025)) + exp(-cSq(fp.x / 0.008) - cSq((fp.y - 1.64) / 0.016))) * fr;
      float lowLip = exp(-cSq(fp.x / 0.014) - cSq((fp.y - 1.6025) / 0.004)) * fr;
      vec4 sk = drTri(vCPos, vCNrm, 14.0);
      cCol = clamp(body * uSkinTint * (0.97 + sk.a * 0.06 * (1.0 - photo)), vec3(0.035), vec3(0.84));
      // >>> cast-head: shaped brows
      float brow = headBrow(hp);
      cCol = mix(cCol, uBrowCol, brow);
      // the scalp under the MakeHuman hair takes the hair's colour (no pale skin where the strands part)
      float scalp = smoothstep(1.728, 1.758, hp.y + 0.35 * max(hp.z + 0.03, 0.0)) * smoothstep(-0.11, -0.07, hp.z + (hp.y - 1.75)) * uHeadCards;
      cCol = mix(cCol, uHairCol * 0.7, scalp * 0.85);
      // facial hair: short strands following the jaw's flow, thinning into a stubble shadow at the edge; grey for elders
      float bPaint = 0.0;
      if (uHeadBeard.x > 0.5) {
        vec2 buv = vec2(vCPos.x * 140.0, vCPos.y * 22.0 + abs(vCPos.x) * 9.0);
        vec2 bgu = vec2(cFoot * 140.0, 0.0), bgv = vec2(0.0, cFoot * 22.0);
        vec4 b1 = textureGrad(uDrDetail, buv, bgu, bgv);
        vec4 b2 = textureGrad(uDrDetail, buv * vec2(2.3, 0.6) + 0.41, bgu * 2.3, bgv * 0.6);
        // (the region's edge broken up by the growth: no drawn outline)
        float reg = headBeard(vCPos + vec3(0.0, (b2.g - 0.5) * 0.005 + (b1.g - 0.5) * 0.003, 0.0));
        if (reg > 0.002) {
          float bcov = clamp((reg - 0.62) * 2.0 + 0.42 + (b1.b - 0.5) * 1.9 + (b2.b - 0.5) * 1.0, 0.0, 1.0) * smoothstep(0.0, 0.35, reg);
          float bgrey = clamp(uHairGrey.a * (0.85 + 0.4 * (b2.r - 0.5)), 0.0, 1.0);
          vec3 bcol = mix(uHairCol, uHairGrey.rgb * 1.04, bgrey) * (0.6 + 0.8 * b1.r);
          cCol *= 1.0 - 0.14 * reg;   // (the shadow of the growth under it)
          cCol = mix(cCol, bcol, bcov * 0.78);
          cDN += vec3((b1.r - 0.5) * 0.5, 0.0, (b2.r - 0.5) * 0.3) * bcov;
          bPaint = bcov;
        }
      }
      // <<< cast-head
      cRough = clamp(0.56 + (sk.b - 0.5) * 0.12 - lip * 0.12 - tz * 0.1 - lowLip * 0.18, 0.34, 0.66);
      cRough = mix(cRough, 0.74, max(brow, bPaint * 0.9));   // (cast-head: brows, facial hair)
      // >>> cast-head: the photograph's relief (pores, creases, lip lines) as a bump from its luminance, fading with
      // distance; darker detail a little rougher. The procedural pores give way where it shows.
      // (derivatives taken in uniform control flow; a degenerate quad keeps the plain normal: no NaN into the bloom)
      float pFade = photo * (1.0 - smoothstep(0.0016, 0.0045, cFoot));
      float hgt = log2(max(skinL, 0.05)) * 0.00042;
      vec3 dpx = dFdx(vCPos), dpy = dFdy(vCPos);
      float hx = dFdx(hgt), hy = dFdy(hgt);
      vec3 r1 = cross(dpy, vCNrm), r2 = cross(vCNrm, dpx);
      float det = dot(dpx, r1);
      vec3 bv = abs(det) * vCNrm - sign(det) * (hx * r1 + hy * r2);
      float bl = dot(bv, bv);
      if (pFade > 0.001 && bl > 1e-30 && abs(det) > 1e-20) {
        cDN += (bv * inversesqrt(bl) - vCNrm) * pFade;
        cRough = clamp(cRough + (1.0 - skinL) * 0.16 * pFade, 0.3, 0.78);
      }
      cDN += (drTriNormal(vCPos, vCNrm, 14.0, 0.05) - vCNrm) * (1.0 - 0.75 * photo);
      // <<< cast-head
      cSheen = vec3(0.24, 0.10, 0.07);
      cGlow = cCol * vec3(0.035, 0.020, 0.014);
      cWrap = 0.68 * (1.0 - 0.6 * bPaint);   // (cast-head: a softer terminator across the cheek; hair does not scatter)
    }
  } else if (cL < 1.5) {
    float wR = vCMask.r, wG = vCMask.g, wB = vCMask.b;
    float wW = clamp(1.0 - (wR + wG + wB), 0.0, 1.0);
    float shimmer = 0.94 + 0.12 * sin(vCUv.x * 110.0) * cos(vCUv.y * 86.0) * (1.0 - smoothstep(0.003, 0.008, cFoot));
    cRough = mix(uCloth.x, 0.34, clamp(wB * uCloth.z, 0.0, 0.85));
    float det = cClothDetail(1.0 - wB);
    cCol = (uPrimary * wR + uAccent * wG + uIvory * wW) * det + uZari * wB * shimmer;
    cCol *= 0.90 + 0.12 * smoothstep(0.02, 0.42, vCPos.y);
    // the inside of a sleeve, a hem or a collar is in the garment's own shade, like a lining (it was lit as the outside)
    if (!gl_FrontFacing) cCol *= 0.42;
    float zm = clamp(wB * uCloth.z, 0.0, 0.72);
    cMetal = zm;
    cSheen = mix(uPrimary, vec3(1.0, 0.90, 0.76), 0.35) * uCloth.y;
  } else if (cL < 2.5) {
    float accent = step(0.25, max(vCMask.r, max(vCMask.g, vCMask.b)));
    // strands: streaks across the flow from the crown (azimuth) and along it (distance); mip level from the footprint
    float partX = vCMask.r > 0.12 ? 0.026 : 0.0;
    vec3 cq = vCPos - vec3(partX, 1.80, 0.035);
    // the parting: a thin line of scalp from the front hairline back over the crown, the strands combed away from it
    float parting = (1.0 - accent) * step(0.04, vCMask.r) * exp(-cSq((vCPos.x - partX) / 0.0036)) * smoothstep(1.75, 1.78, vCPos.y) * smoothstep(-0.04, 0.02, -vCPos.z);
    float rxz = max(length(cq.xz), 0.03);
    float az = atan(cq.x, -cq.z) * (12.0 / 6.2831853);
    float rr = length(cq) * 1.6;
    vec2 suv = vec2(az, rr);
    vec2 gu = vec2(cFoot * 12.0 / (6.2831853 * rxz), 0.0), gv = vec2(0.0, cFoot * 1.6);
    vec4 s1 = textureGrad(uDrDetail, suv, gu, gv);
    vec4 s2 = textureGrad(uDrDetail, suv * vec2(3.0, 0.5) + 0.37, gu * 3.0, gv * 0.5);
    float strand = (s1.b - 0.5) * 0.5 + (s2.b - 0.5) * 0.35;
    float crown = exp(-cSq((vCUv.y - 0.38) / 0.18)) * 0.06;
    float streak = (0.72 + 0.28 * smoothstep(-0.4, 0.6, sin(vCUv.y * 9.0 + vCUv.x * 5.0))) * uHairGrey.a;
    vec3 hair = mix(uHairCol, uHairGrey.rgb, streak) * (0.92 + strand + crown);
    // soft hairline: thinning hair over the scalp at the mesh's open edge
    float hEdge = (1.0 - accent) * clamp(vCMask.g * 4.25 * (0.65 + 0.7 * s1.b), 0.0, 1.0);   // wispy, strand by strand
    hair = mix(hair, mix(hair, uBodyBase * uSkinTint * 0.7, 0.5 + 0.3 * s2.b), hEdge * 0.45);
    hair = mix(hair, uBodyBase * uSkinTint * 0.55, parting * 0.8);
    // >>> cast-head: facial hair thins out into the skin at its edge, strand by strand (no hard shell edge)
    float beardCov = 1.0;
    float beardF = (1.0 - accent) * step(vCMask.r, 0.006) * step(0.02, vCMask.b) * step(vCMask.b, 0.045);   // (kit hair: red > 0)
    if (beardF > 0.5) {
      float cov = clamp((headBeard(vCPos) - 0.5) * 1.9 + 0.4 + (s1.b - 0.5) * 1.6 + (s2.b - 0.5) * 0.7, 0.0, 1.0);
      hair = mix(uBodyBase * uSkinTint * 0.97, hair, cov);
      hEdge = 1.0 - cov; beardCov = cov;
    }
    // <<< cast-head
    // >>> cast-head: MakeHuman cards (hair strands, brows, lashes): hashed alpha test on the shared atlas
    float cardF = (1.0 - accent) * step(vCMask.r, 0.006) * step(0.08, vCMask.b) * step(vCMask.b, 0.13);
    float cardK = 0.0;
    // (screen derivatives taken before any discard; every division and normalisation guarded: no NaN into the bloom)
    vec3 cdp1 = dFdx(vCPos), cdp2 = dFdy(vCPos);
    vec2 cdu1 = dFdx(vCUv), cdu2 = dFdy(vCUv);
    vec3 cgn = cross(dFdx(vViewPosition), dFdy(vViewPosition));
    float cardSd = 1.0, cardTan = 0.0;
    vec3 strandT = vec3(0.0, -1.0, 0.0);
    if (cardF > 0.5) {
      vec2 cs = texture2D(uHeadAtlas, vCUv).rg;
      cardK = vCMask.g > 0.227 ? 2.0 : vCMask.g > 0.2 ? 1.0 : 0.0;
      float tip = cardK > 0.5 ? 0.0 : clamp(vCMask.g * 5.1, 0.0, 1.0);
      float vr = (vCMask.b * 255.0 - 27.0) / 5.0;
      // a card seen edge-on is a hard straight line: it fades out
      float gl2 = dot(cgn, cgn), vl2 = dot(vViewPosition, vViewPosition);
      float facing = gl2 > 1e-30 && vl2 > 1e-12 ? abs(dot(cgn, vViewPosition)) * inversesqrt(gl2 * vl2) : 1.0;
      // the hairline over the forehead and temples: fine baby hairs, sparse, not a straight edge
      vec3 hq = headPos();
      float hl = cardK > 0.5 ? 0.0 : smoothstep(-0.05, -0.085, hq.z) * smoothstep(1.79, 1.745, hq.y) + smoothstep(0.058, 0.07, abs(hq.x)) * smoothstep(1.74, 1.715, hq.y) * smoothstep(-0.02, -0.06, hq.z);
      float lo = cardK > 1.5 ? 0.42 : mix(0.18, 0.4, tip * tip) + 0.2 * clamp(hl, 0.0, 1.0);
      float cov = smoothstep(lo, lo + 0.32, cs.r) * mix(1.0, smoothstep(0.06, 0.32, facing), cardK > 0.5 ? 0.0 : 1.0);
      // dithered coverage (interleaved-gradient noise: fine and even, no coarse clumps); none inside a hat
      if (cov <= headIgn(gl_FragCoord.xy) || vCPos.y > uHatPlane - 0.141 * (vCPos.z + 0.035) + 0.004) discard;
      hEdge = 0.0;
      cardSd = cs.g;
      if (cardK > 0.5) hair = cardK > 1.5 ? mix(vec3(0.05, 0.04, 0.035), uBrowCol * 0.6, 0.4) : uBrowCol * (0.85 + strand * 0.6);
      else {
        // the strands' own light and dark; roots shaded, tips lighter; each card a step warmer or cooler
        vec3 hc = mix(uHairCol, uHairGrey.rgb, clamp(uHairGrey.a * (0.8 + 0.3 * cs.g), 0.0, 1.0));
        hair = hc * (0.5 + 0.62 * cs.g) * mix(0.78, 1.06, tip) * vec3(1.0 + 0.045 * vr, 1.0, 1.0 - 0.045 * vr) * (1.0 + 0.05 * vr);
        // the strand direction (along the texture's v) for the highlight
        float dd = cdu1.x * cdu2.y - cdu2.x * cdu1.y;
        vec3 tv = (cdp2 * cdu1.x - cdp1 * cdu2.x) * (dd < 0.0 ? -1.0 : 1.0);
        float tl = dot(tv, tv);
        if (tl > 1e-24) { strandT = tv * inversesqrt(tl); cardTan = 1.0; }
      }
    }
    // <<< cast-head
    cCol = mix(hair, vCMask, accent);
    cRough = mix(0.72 + (s2.b - 0.5) * 0.12, 0.30, accent);
    cMetal = 0.0;
    // grooves across the strands (the fine normal's across-flow slope), the flow direction for the highlight
    vec3 flow = normalize(cq - vCNrm * dot(vCNrm, cq) + vec3(0.0, -1e-4, 0.0));
    if (cardTan > 0.5) flow = strandT;   // (cast-head: a card's strands run along its texture)
    vec3 across = cross(vCNrm, flow);
    cDN += across * (s1.r * 2.0 - 1.0) * 0.35 * (1.0 - accent);
    cSheen = mix(uHairCol * 1.2 + vec3(0.01), vec3(0.0), accent) * 0.16;
    cHair = (1.0 - accent) * (cardF > 0.5 ? (cardK > 0.5 ? 0.12 : 0.35 + 1.1 * cardSd) : (0.45 + 1.1 * s1.b) * (1.0 - hEdge));   // the highlight breaks up along the strand clumps
    cHairT = flow;
    cHairTint = clamp(hair * 2.2 + 0.05, 0.0, 1.0);
    // >>> cast-head: past the facial hair's edge the shell is lit as the skin it lies on
    if (beardCov < 1.0) {
      float k = 1.0 - beardCov;
      cSheen = mix(cSheen, vec3(0.24, 0.10, 0.07), k); cWrap = 0.5 * k; cRough = mix(cRough, 0.56, k); cDN *= beardCov;
    }
    // <<< cast-head
  } else if (cL < 3.5) {
    float det = cClothDetail(0.6);
    cCol = vCMask * det;
    cRough = 0.80;
    cSheen = mix(vCMask, vec3(1.0, 0.90, 0.76), 0.3) * 0.22;
  } else if (cL < 4.5) {
    cCol = vCMask;
    cRough = 0.34;
  } else {
    cCol = vCMask;
    cRough = 0.30; cMetal = 0.85;
  }
  diffuseColor.rgb = clamp(cCol, vec3(0.03), vec3(0.84));
${castDiag()?.grey ? '  if (abs(vCLayer - 2.0) < 0.5) discard; diffuseColor.rgb = vec3(0.62); cDN = vec3(0.0); cWrap = 0.0; cHair = 0.0; cSheen = vec3(0.0); cRough = 0.7; cMetal = 0.0;' : ''}
}`)
      .replace('#include <lights_physical_pars_fragment>', CAST_LIGHTS)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(cRough, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = cMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // rest-space detail normal and hair flow, taken through the skinned rest frame to view space
  vec3 cAx = normalize(vCAx), cAy = normalize(vCAy), cAz = normalize(cross(cAx, cAy));
  vec3 dv = cDN.x * cAx + cDN.y * cAy + cDN.z * cAz;
  normal = normalize( normal + dv * faceDirection );
  vec3 ht = cHairT.x * cAx + cHairT.y * cAy + cHairT.z * cAz;
  cHairT = normalize( ht - normal * dot( normal, ht ) + vec3( 1e-5 ) );
}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cGlow;')
      // (a far-off prop's sub-pixel sliver can interpolate its varyings to NaN: it must not reach the bloom)
      .replace('#include <tonemapping_fragment>', FINITE_COLOR)
      // (where a raised arm folds a sleeve, its smoothed normals point away from the eye and would shine as pure sheen: they are
      // brought back to the visible side)
      .replace('#include <lights_physical_fragment>', `${sculpt ? '{ vec3 cE = normalize( vViewPosition ); float cQ = dot( normal, cE ); if ( cQ < 0.16 ) normal = normalize( normal + cE * ( 0.16 - cQ ) * 1.6 ); }\n' : ''}#include <lights_physical_fragment>\nmaterial.sheenColor = cSheen;`)
      // the engine's PCF rotates its five taps by per-pixel interleaved-gradient noise (meant for a TAA resolve); with no
      // temporal filter that noise shows on a figure's self-shadow penumbrae as a fine screen-door grid on the clothes.
      // The figures use one fixed rotation instead: a smooth 5-tap penumbra.
      .replace('#include <shadowmap_pars_fragment>', CAST_SHADOW_PARS);
    if (sculpt) { shader.fragmentShader = sculpt.fragment(shader.fragmentShader); shader.vertexShader = sculpt.vertex(shader.vertexShader); }
    else { shader.fragmentShader = airFragment(shader.fragmentShader); shader.vertexShader = airVertex(shader.vertexShader); }
  };
  mat.customProgramCacheKey = () => (sculpt ? 'dlc-cast-v3-sculpt' : 'dlc-cast-v2');
  return mat;
}

// ---------------------------------------------------------------------------------------------------------------------
// 5. Wardrobe. Kit garments carry zone masks (primary / accent / zari / ivory); what each zone is depends on the garment
//    (saree: drape, blouse, border, sandals; kurta: kurta, shoes, placket, pyjama; jacket: jacket, trousers, button, shirt).
// ---------------------------------------------------------------------------------------------------------------------
const SKIN_MESH = { female: 'skin_female', male_sober: 'skin_male_sober', male_young: 'skin_male_young', girl: 'skin_female', boy: 'skin_boy' };
const GARMENT = {
  saree_silk: 'garment_saree', saree_cotton: 'garment_saree', kurta_nehru: 'garment_kurta_pyjama', kurta_shawl: 'garment_kurta_pyjama',
  dhoti_kurta: 'garment_kurta_pyjama', linen_dress: 'garment_sober_dress', sober_dress: 'garment_sober_dress',
  smart_jacket: 'garment_sober_jacket', sober_jacket: 'garment_sober_jacket', cardigan_trousers: 'garment_kurti_jeans',
  kurti_jeans: 'garment_kurti_jeans', modern_shirt: 'garment_modern_shirt', alpine_knit: 'garment_modern_shirt',
  kid_kurti: 'garment_kurti_jeans', kid_frock: 'garment_sober_dress', kid_kurta: 'garment_kurta_pyjama', kid_casual: 'garment_boy_casual',
};
const HAIR_BLACK = '#3a3230', HAIR_SOFT_BLACK = '#423834', HAIR_BROWN = '#5e4434', HAIR_CHESTNUT = '#6f4a32', HAIR_DARK_BLOND = '#927252';
const SILVER = '#b8b6b2';

// Per resident: build, complexion, hair, palette and extras. Skin tints multiply the kit's fair base portrait.
const LOOKS = {
  'res-01': { hair: 'hair_woman_sleek_bun', hs: 0.925, bw: 0.98, tint: '#edcdb4', hairCol: HAIR_BLACK,
    pal: ['#1f5f66', '#1a4f58', '#c9a85a', '#7a5a40', 0.62, 0.46, 0.6], line: 'on her way to the evening aarti' },
  'res-02': { hair: 'hair_man_sober', hs: 1.0, bw: 1.02, tint: '#e6c4aa', hairCol: HAIR_BLACK, grey: 0.25, beard: 'moustache',
    pal: ['#e4dccb', '#4a3324', '#cbb98e', '#ded8cc', 0.78, 0.22, 0.12], extras: ['nehru:#27324e', 'specs:#2a2623'], line: 'out for a walk along the promenade' },
  'res-03': { hair: 'hair_woman_sleek_bun', hs: 0.905, bw: 1.03, tint: '#e9c9b0', hairCol: '#57504c', grey: 0.7, senior: true,
    pal: ['#b98a3e', '#7c2f34', '#c7a55c', '#7a5a40', 0.8, 0.2, 0.3], extras: ['specs:#6a5a3c'], line: 'walking round the kund with Raghav' },
  'res-04': { hair: 'hair_man_sober', hs: 0.975, bw: 1.03, tint: '#e2c0a6', hairCol: '#6a6664', grey: 0.85, senior: true,
    pal: ['#ebe5d8', '#4a3324', '#cbb98e', '#e8e3d9', 0.8, 0.18, 0.1], extras: ['shawl:#8c7c6a', 'stick'], line: 'taking the evening air with Savitri' },
  'res-05': { hair: 'hair_woman_half_up', hs: 0.92, bw: 0.96, tint: '#fbe6d2', hairCol: HAIR_BLACK,
    pal: ['#a9c2b4', '#e6dfcf', '#c9b98a', '#8a7560', 0.7, 0.34, 0.1], extras: ['hat:#d9c9a2:#7d8f86'], line: 'looking for the best light over the market' },
  'res-06': { hair: 'hair_man_sober', hs: 0.985, bw: 1.0, tint: '#f6dcc2', hairCol: HAIR_BLACK, grey: 0.15,
    pal: ['#2d3748', '#5c6068', '#8c7e64', '#e6e4de', 0.78, 0.2, 0.14], extras: ['specs:#30343a'], line: 'enjoying the south shore' },
  'res-07': { hair: 'hair_woman_sleek_bun', hs: 0.895, bw: 1.0, tint: '#f8e2cc', hairCol: '#6c6866', grey: 0.9, senior: true,
    pal: ['#e9e2d4', '#8a7c6c', '#c9b98a', '#6a5646', 0.8, 0.2, 0.08], extras: ['cardigan:#8f8aa6:0.8', 'scarf:#c9b6a0'], line: 'strolling Viale Verde with Kenji' },
  'res-08': { hair: 'hair_man_sober', hs: 0.965, bw: 1.02, tint: '#f2d6ba', hairCol: '#75716e', grey: 0.9, senior: true,
    pal: ['#6c6a58', '#3c3d40', '#7c6c54', '#e6e2d8', 0.82, 0.18, 0.12], extras: ['specs:#4a4640'], line: 'strolling Viale Verde with Hana' },
  'res-09': { hair: 'hair_woman_waves', hs: 0.94, bw: 0.97, tint: '#fde8da', hairCol: HAIR_CHESTNUT, eye: 'hazel',
    pal: ['#c98274', '#33415c', '#d8c08a', '#b89a80', 0.76, 0.28, 0.2], extras: ['cup'], line: 'lingering over a coffee at the loggia' },
  'res-10': { hair: 'hair_man_modern', hs: 1.02, bw: 1.03, tint: '#f8dfcc', hairCol: HAIR_BROWN, grey: 0.3, eye: 'blue', beard: 'beard',
    pal: ['#a9bfd4', '#b3a182', '#d8d2c4', '#4a3426', 0.8, 0.18, 0.1], extras: ['cardigan:#2f3b52:0.955'], line: 'walking Thun avenue before supper' },
  'res-11': { hair: 'hair_woman_half_up', hs: 0.945, bw: 1.0, tint: '#fbe3d2', hairCol: HAIR_DARK_BLOND, grey: 0.15, eye: 'blue',
    pal: ['#8fa690', '#e2d9c6', '#c9b98a', '#7c6450', 0.78, 0.24, 0.1], extras: ['apron:#d8ccb4', 'hat:#cdb98c:#8a5a4a', 'can', 'planter'], line: 'watering the geraniums' },
  'res-12': { hair: 'hair_man_modern', hs: 1.03, bw: 0.98, tint: '#fbe2d0', hairCol: HAIR_DARK_BLOND, eye: 'blue',
    pal: ['#d9d2c0', '#4c5a48', '#8a7a60', '#5a4232', 0.9, 0.3, 0.1], extras: ['scarf:#7c3a36'], line: 'heading along the upper boulevard' },
  'res-13': { hair: 'hair_woman_waves', hs: 0.915, bw: 1.0, tint: '#fae0d0', hairCol: '#a8a29a', grey: 0.6, senior: true, eye: 'blue',
    pal: ['#2f3d5a', '#d9cdb6', '#c9b98a', '#3a3030', 0.74, 0.3, 0.1], extras: ['scarf:#b98a6a'], line: 'on the evening passeggiata with Marco' },
  'res-14': { hair: 'hair_man_sober', hs: 0.99, bw: 1.03, tint: '#f4d8c4', hairCol: '#8c8884', grey: 0.9, senior: true, eye: 'hazel', beard: 'beard',
    pal: ['#4a5642', '#4a4640', '#8a6c44', '#e6e2d8', 0.86, 0.2, 0.2], extras: ['specs:#3a3632'], line: 'on the evening passeggiata with Giulia' },
  pujari: { hair: 'hair_man_sober', hs: 0.985, bw: 1.0, tint: '#e3c0a5', hairCol: HAIR_BLACK, grey: 0.35,
    pal: ['#efe8d6', '#6a4a30', '#d2a24a', '#f0ebdf', 0.8, 0.2, 0.3], extras: ['angavastram:#d98a2c'], line: 'receiving flowers for the evening aarti' },
  host: { hair: 'hair_man_modern', hs: 1.0, bw: 0.99, tint: '#e8c8ae', hairCol: HAIR_SOFT_BLACK, beard: 'moustache',
    pal: ['#ece7dc', '#3a3d44', '#b8a888', '#3a2a20', 0.8, 0.18, 0.1], extras: ['waistcoat:#5a3e34'], line: 'masala chai, freshly brewed' },
};
// Café Neel Sarovar (./restaurant.js): diners and staff share two figure builds (dress / shirt, same hair mesh and
// extras), so palette, complexion, hair colour, height and build are what tell them apart (all per-resident uniforms).
const NEEL_DRESS = { hair: 'hair_woman_sleek_bun', extras: ['cup'] }, NEEL_SHIRT = { hair: 'hair_man_modern', extras: ['cup'] };
Object.assign(LOOKS, {
  'neel-g1': { ...NEEL_DRESS, hs: 0.905, bw: 1.03, tint: '#e9c9b0', hairCol: '#57504c', grey: 0.6, senior: true,
    pal: ['#3e5f78', '#ebe4d3', '#c7a55c', '#e8e2d6', 0.8, 0.2, 0.3], line: 'over kulhad chai with Prakash' },
  'neel-g2': { ...NEEL_SHIRT, hs: 0.975, bw: 1.03, tint: '#e2c0a6', hairCol: '#6a6664', grey: 0.8, senior: true,
    pal: ['#e6e0d2', '#4a4640', '#8a7a60', '#e6e2d8', 0.8, 0.2, 0.12], line: 'watching the boats with Kavita' },
  'neel-g3': { ...NEEL_DRESS, hs: 0.92, bw: 0.97, tint: '#f6dcc4', hairCol: HAIR_BLACK,
    pal: ['#9cb8d4', '#2f3d5a', '#d8c08a', '#e8e2d6', 0.76, 0.28, 0.2], line: 'sharing a fresh lime soda by the water' },
  'neel-g4': { ...NEEL_DRESS, hs: 0.95, bw: 0.98, tint: '#fbe3d2', hairCol: HAIR_CHESTNUT, eye: 'blue',
    pal: ['#ead9bf', '#5b7c99', '#c9b98a', '#7c6450', 0.78, 0.24, 0.1], line: 'between sips of cold coffee and photos of the lake' },
  'neel-g5': { ...NEEL_DRESS, hs: 0.935, bw: 1.0, tint: '#f4d8c4', hairCol: HAIR_BROWN, grey: 0.3, eye: 'hazel',
    pal: ['#2f6b74', '#e2d9c6', '#c9b98a', '#3a3030', 0.74, 0.3, 0.1], line: 'trying the Bhopali thali' },
  'neel-g6': { ...NEEL_SHIRT, hs: 1.02, bw: 1.0, tint: '#f6dcc8', hairCol: HAIR_DARK_BLOND, eye: 'blue',
    pal: ['#a9bfd4', '#3a3d44', '#8a7a60', '#5a4232', 0.84, 0.2, 0.1], line: 'on his second masala chai' },
  'neel-g7': { ...NEEL_SHIRT, hs: 1.0, bw: 0.99, tint: '#e3c1a4', hairCol: HAIR_BLACK,
    pal: ['#f0ece2', '#2d3748', '#8c7e64', '#e6e4de', 0.78, 0.2, 0.14], line: 'enjoying the breeze off the Bhojtal' },
  'neel-s1': { ...NEEL_SHIRT, hs: 0.99, bw: 0.98, tint: '#e6c4aa', hairCol: HAIR_SOFT_BLACK,
    pal: ['#1f6f78', '#2b2d33', '#b8a888', '#3a2a20', 0.8, 0.18, 0.1], line: 'bringing kulhad chai to the lakeside tables' },
  'neel-s2': { ...NEEL_SHIRT, hs: 0.98, bw: 1.04, tint: '#dfbca0', hairCol: HAIR_BLACK, grey: 0.3,
    pal: ['#1f6f78', '#2b2d33', '#b8a888', '#3a2a20', 0.8, 0.18, 0.1], line: 'brewing masala chai at the counter' },
});
// Children: four families out together. Each child walks with a parent (hand in hand when close), wanders a little
// ahead or behind and now and then skips. Cheerful, modest clothes; proportions from CHILD (about 1.25-1.3 m).
const KIDS = [
  { id: 'kid-01', name: 'Anaya Sharma', body: 'girl', heritage: 'indian', outfit: 'kid_kurti', guardian: 'res-01', activity: 'stroll', ageBand: 'child' },
  { id: 'kid-02', name: 'Rohan Mehta', body: 'boy', heritage: 'indian', outfit: 'kid_kurta', guardian: 'res-02', activity: 'stroll', ageBand: 'child', off: true },
  { id: 'kid-03', name: 'Hao Chen', body: 'boy', heritage: 'east_asian', outfit: 'kid_casual', guardian: 'res-06', activity: 'stroll', ageBand: 'child' },
  { id: 'kid-04', name: 'Lily Carter', body: 'girl', heritage: 'american', outfit: 'kid_frock', guardian: 'res-10', activity: 'stroll', ageBand: 'child', off: true },
];
Object.assign(LOOKS, {
  'kid-01': { hair: 'hair_woman_sleek_bun', plait: true, child: true, hs: 0.79, bw: 1.0, tint: '#ecc9ad', hairCol: HAIR_BLACK,
    pal: ['#e8a040', '#3f5f8e', '#d8b060', '#f2e4c8', 0.76, 0.28, 0.25], line: 'out with her mother to the temple' },
  'kid-02': { hair: 'hair_boy_neat', child: true, hs: 0.8, bw: 1.0, tint: '#e6c2a4', hairCol: HAIR_BLACK,
    pal: ['#a9cbe4', '#5a7a9c', '#d8c08a', '#f4f0e6', 0.8, 0.2, 0.1], line: 'walking the promenade with his father' },
  'kid-03': { hair: 'hair_boy_neat', child: true, hs: 0.78, bw: 1.0, tint: '#f6dcc2', hairCol: HAIR_BLACK,
    pal: ['#e0b440', '#3e6e9a', '#d8d2c4', '#f0ece4', 0.82, 0.2, 0.1], line: 'racing his father to the next bench' },
  'kid-04': { hair: 'hair_woman_waves', child: true, hs: 0.8, bw: 1.0, tint: '#fbe3d2', hairCol: '#8a6444', eye: 'blue',
    pal: ['#e59aa0', '#f6efe2', '#c9b98a', '#8a7560', 0.72, 0.32, 0.1], line: 'holding her father\'s hand by the lake' },
});

const STAFF = [
  { id: 'pujari', name: 'Pandit Keshav Shastri', first: 'Pandit ji', heritage: 'indian', ageBand: 'middle_aged', body: 'male_sober', outfit: 'dhoti_kurta', activity: 'temple_service' },
  { id: 'host', name: 'Rohan Verma', first: 'Rohan', heritage: 'indian', ageBand: 'young_adult', body: 'male_young', outfit: 'modern_shirt', activity: 'cafe_host' },
];
const SWAY = {
  garment_saree: (x, y, z) => Math.max(smooth(0.55, 0.1, y) * 0.7, y < 1.35 ? smooth(0.08, 0.17, z) * 0.8 : 0),
  garment_sober_dress: (x, y, z, r) => (r > 127 ? smooth(0.95, 0.45, y) * 0.8 : 0),
  garment_kurta_pyjama: (x, y, z, r) => (r > 127 ? smooth(0.95, 0.68, y) * 0.45 : 0),
  garment_kurti_jeans: (x, y, z, r) => (r > 127 ? smooth(0.98, 0.75, y) * 0.4 : 0),
};
const hairSway = (x, y) => smooth(1.56, 1.34, y) * 0.6;

// A scarf laid on whatever is worn: a band of cloth along a path over the chest, round the back of the neck and over the
// other shoulder. Each point is found by a ray from inside the body, so the cloth rests on the surface (it used to be a
// straight tube that sank into the chest and came out in patches). Path keys: ray origin, ray direction.
const SCARF = [[-0.07, 1.15, -0.02, 0, 0, -1], [-0.07, 1.24, -0.02, 0, 0, -1], [-0.068, 1.33, -0.02, 0, 0, -1], [-0.066, 1.41, -0.02, 0, 0, -1], [-0.05, 1.462, -0.03, -0.25, 0.3, -1],
  [-0.03, 1.482, -0.025, -1, 0.5, -0.4], [-0.02, 1.495, -0.01, -0.8, 0.4, 0.6], [0, 1.5, -0.01, 0, 0.35, 1], [0.02, 1.492, -0.01, 0.8, 0.45, 0.55], [0.055, 1.46, -0.02, 0.35, 0.8, 0.65],
  [0.086, 1.4, -0.02, 0, 0.1, 1], [0.09, 1.33, -0.02, 0, 0, 1], [0.09, 1.25, -0.02, 0, 0, 1]];
function layScarf(m, layers, col, dark) {
  const P = m.pos, tris = [];
  for (const [a, b] of layers) for (let t = a; t < b; t += 3) {
    const i = m.idx[t] * 3, j = m.idx[t + 1] * 3, k = m.idx[t + 2] * 3;
    if (Math.max(P[i + 1], P[j + 1], P[k + 1]) < 1.1 || Math.min(P[i + 1], P[j + 1], P[k + 1]) > 1.555 || Math.min(Math.abs(P[i]), Math.abs(P[j]), Math.abs(P[k])) > 0.17) continue;
    tris.push(i, j, k);
  }
  // furthest surface along a ray from inside (Moller-Trumbore), or -1
  const far = (o, d) => {
    let best = -1;
    for (let q = 0; q < tris.length; q += 3) {
      const a = tris[q], b = tris[q + 1], c = tris[q + 2];
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const sx = o.x - P[a], sy = o.y - P[a + 1], sz = o.z - P[a + 2], u = (sx * px + sy * py + sz * pz) / det;
      if (u < -0.01 || u > 1.01) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (d.x * qx + d.y * qy + d.z * qz) / det;
      if (w < -0.01 || u + w > 1.01) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (t > best && t < 0.24) best = t;
    }
    return best;
  };
  const ROWS = 44, COLS = 9, V = () => new THREE.Vector3(), o = V(), d = V(), at = (r, ro, rd) => {
    const f = clamp(r / (ROWS - 1), 0, 1) * (SCARF.length - 1), i = Math.min(SCARF.length - 2, Math.floor(f)), w = f - i, A = SCARF[i], B1 = SCARF[i + 1];
    ro.set(lerp(A[0], B1[0], w), lerp(A[1], B1[1], w), lerp(A[2], B1[2], w)); rd.set(lerp(A[3], B1[3], w), lerp(A[4], B1[4], w), lerp(A[5], B1[5], w)).normalize();
  };
  const mid = Array.from({ length: ROWS }, (_, r) => { at(r, o, d); return o.clone().addScaledVector(d, Math.max(0.05, far(o, d))); });
  const hit = [], org = [], dir = [], half = (r) => { const t = r / (ROWS - 1); return 0.026 + 0.028 * smooth(0.38, 0.1, t) + 0.024 * smooth(0.66, 0.9, t); };
  for (let r = 0; r < ROWS; r++) {
    at(r, o, d);
    const side = mid[Math.min(ROWS - 1, r + 1)].clone().sub(mid[Math.max(0, r - 1)]).cross(d).normalize();
    for (let c = 0; c < COLS; c++) {
      const u = (c / (COLS - 1)) * 2 - 1, q = o.clone().addScaledVector(side, u * half(r));
      org.push(q); dir.push(d.clone()); hit.push(far(q, d));
    }
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {      // where a ray slips past the body: as its neighbour
    const i = r * COLS + c; if (hit[i] > 0) continue;
    let b = -1; for (let k = 1; k < COLS && b < 0; k++) { if (c - k >= 0 && hit[i - k] > 0) b = hit[i - k]; else if (c + k < COLS && hit[i + k] > 0) b = hit[i + k]; }
    hit[i] = b > 0 ? b : 0.07;
  }
  // cloth bridges hollows and never sinks: two smoothing passes that only ever lift
  for (let pass = 0; pass < 2; pass++) {
    const h0 = hit.slice();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      let s = 0, n = 0;
      for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) if (r + a >= 0 && r + a < ROWS && c + b >= 0 && c + b < COLS) { s += h0[(r + a) * COLS + c + b]; n++; }
      hit[r * COLS + c] = Math.max(h0[r * COLS + c], s / n);
    }
  }
  const ids = [], p = V();
  for (const under of [0, 1]) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const i = r * COLS + c, u = (c / (COLS - 1)) * 2 - 1, t = r / (ROWS - 1), fold = Math.sin(u * 5.2 + Math.sin(t * 9) * 0.9) * (1 - Math.abs(u) * 0.4);
    const lift = under ? 0.0015 : 0.0075 + 0.0045 * fold + 0.0035 * (1 - u * u);
    p.copy(org[i]).addScaledVector(dir[i], hit[i] + lift);
    const band = r === 3 || r === 4 || r === 6 || r === ROWS - 4 || r === ROWS - 5 || r === ROWS - 7, k = 0.86 + 0.14 * fold, base = band ? dark : col;
    ids.push(m.vert(p.x, p.y, p.z, dir[i].x, dir[i].y, dir[i].z, [base[0] * k, base[1] * k, base[2] * k], layerCode(LAYER.matte, 0.3 * smooth(0.16, 0, t)), B.SPINE2));
  }
  const N = ROWS * COLS, tri0 = m.ni, id = (r, c, un = 0) => ids[un * N + r * COLS + c];
  for (let r = 0; r < ROWS - 1; r++) {
    for (let c = 0; c < COLS - 1; c++) m.quad(id(r, c), id(r, c + 1), id(r + 1, c + 1), id(r + 1, c));
    m.quad(id(r, 0, 1), id(r, 0), id(r + 1, 0), id(r + 1, 0, 1)); m.quad(id(r, COLS - 1), id(r, COLS - 1, 1), id(r + 1, COLS - 1, 1), id(r + 1, COLS - 1));
  }
  for (let c = 0; c < COLS - 1; c++) { m.quad(id(0, c, 1), id(0, c + 1, 1), id(0, c + 1), id(0, c)); m.quad(id(ROWS - 1, c), id(ROWS - 1, c + 1), id(ROWS - 1, c + 1, 1), id(ROWS - 1, c, 1)); }
  // normals from the cloth itself, turned outward
  const acc = new Map(), e1 = V(), e2 = V(), n = V();
  for (let t = tri0; t < m.ni; t += 3) {
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]];
    e1.set(P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]); e2.set(P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]); n.crossVectors(e1, e2);
    const out = n.x * m.nrm[a * 3] + n.y * m.nrm[a * 3 + 1] + n.z * m.nrm[a * 3 + 2] < 0;
    if (out) { m.idx[t + 1] = c; m.idx[t + 2] = b; n.negate(); }
    for (const v of [a, b, c]) { const q = acc.get(v) || acc.set(v, V()).get(v); q.add(n); }
  }
  for (const [v, q] of acc) { if (q.lengthSq() < 1e-20) continue; q.normalize(); m.nrm[v * 3] = Math.round(q.x * 127); m.nrm[v * 3 + 1] = Math.round(q.y * 127); m.nrm[v * 3 + 2] = Math.round(q.z * 127); }
}

function dressFigure(m, g, extras, resMats) {
  const armW = (vi) => { let w = 0; for (let j = 0; j < 4; j++) { const b = m.si[vi * 4 + j]; if ((b >= 7 && b <= 9) || (b >= 11 && b <= 13)) w += m.sw[vi * 4 + j]; } return w / 255; };
  const isR = (vi) => m.mask[vi * 4] > 127;
  const frontZ = (y) => { let bz = 0, bd = 1; for (let i = g.v0; i < g.v1; i++) { if (Math.abs(m.pos[i * 3]) > 0.02 || m.pos[i * 3 + 2] > 0) continue; const d = Math.abs(m.pos[i * 3 + 1] - y); if (d < bd) { bd = d; bz = m.pos[i * 3 + 2]; } } return bz; };
  const out = { stick: false, cup: false, can: false, planter: false };
  const layers = [[0, g.i1]];      // what a scarf lies on: the body, the garment and any jacket over it
  for (const ex of extras || []) {
    const [kind, a, b] = ex.split(':'), v00 = m.nv, i00 = m.ni;
    if (kind === 'nehru' || kind === 'waistcoat') {
      const open = kind === 'waistcoat' ? 0.052 : 0, hem = kind === 'waistcoat' ? 0.97 : 0.9;
      m.shell(g, { thick: 0.007, taper: 0.03, col: rgb(a),
        // (the armhole is one line round the shoulder; under the arm, where the sleeve hangs beside the body, the binding tells them apart)
        edge: (x, y, z, vi, vj = vi, s = 0) => Math.min(y - hem, lerp((0.42 - lerp(armW(vi), armW(vj), s)) * 0.12, 0.166 + 0.45 * Math.max(0, 1.34 - y) - Math.abs(x), smooth(1.27, 1.33, y)), open ? (z < 0 ? Math.abs(x) - open : 1) : (lerp(m.mask[vi * 4], m.mask[vj * 4], s) / 255 - 0.5) * 0.1) });
      const v0 = m.nv;
      for (let k = 0; k < 5; k++) { const y = 1.0 + k * 0.095; m.ellipsoid([open ? 0.07 : 0, y, frontZ(y) - 0.011], [0.008, 0.008, 0.005], 6, 3, rgb(kind === 'nehru' ? '#b89a5a' : '#2a2422'), LAYER.gloss, 0); }
      m.rideOn(g, v0, m.nv);
    } else if (kind === 'shawl') {
      m.shell(g, { thick: 0.013, col: rgb(a), sway: (x, y) => smooth(1.34, 1.15, y) * 0.5,
        inside: (x, y) => y > 1.15,
        cut: (p) => { p[1] = 1.15; return true; } });
    } else if (kind === 'cardigan') {
      const hem = Number(b);
      m.shell(g, { thick: 0.009, col: rgb(a),
        inside: (x, y, z) => y > hem && !(z < 0 && Math.abs(x) < 0.056),
        cut: (p, side) => { if (p[1] < hem) p[1] = hem; if (p[2] < 0 && Math.abs(p[0]) < 0.056) p[0] = side * 0.056; return true; } });
    } else if (kind === 'apron') {
      m.shell(g, { thick: 0.008, col: rgb(a), sway: (x, y) => smooth(0.9, 0.56, y) * 0.5,
        inside: (x, y, z, vi) => isR(vi) && z < -0.03 && Math.abs(x) < 0.17 && y < 1.05 && y > 0.56,
        cut: (p, side, vi) => { if (!isR(vi) || p[2] > 0.02) return false; p[0] = clamp(p[0], -0.17, 0.17); p[1] = clamp(p[1], 0.56, 1.05); if (p[2] > -0.03) p[2] = -0.03; return true; } });
    } else if (kind === 'angavastram') {
      m.shell(g, { thick: 0.008, col: rgb(a),
        edge: (x, y) => Math.min(y - 1.0, 0.05 - Math.abs(x + 0.11)) });
    } else if (kind === 'scarf') {
      layScarf(m, layers, rgb(a), rgb(a, 0.78));
      m.rideOn(g, v00, m.nv);
    } else if (kind === 'hat') {
      _q.setFromEuler(new THREE.Euler(0.14, 0, 0));
      m.lathe([0, 1.738 - (m.hatDrop || 0), -0.035], [[0.215, -0.006], [0.17, 0.004], [0.104, 0.008], [0.1, 0.05], [0.092, 0.088], [0.05, 0.1], [0.0, 0.102]], 18, rgb(a), LAYER.matte, B.HEAD, { quat: _q.clone(), colAt: (i) => (i === 3 ? rgb(b) : rgb(a)) });   // (cast-head: hatDrop)
    } else if (kind === 'specs') {
      const c = rgb(a), zf = -0.158, ey = 1.668;
      for (const s of [-1, 1]) {
        const ring = [];
        for (let k = 0; k < 12; k++) { const an = (k / 12) * Math.PI * 2; ring.push([s * 0.0315 + Math.cos(an) * 0.0215, ey + Math.sin(an) * 0.0165, zf + Math.abs(Math.cos(an)) * 0.002]); }
        m.tube(ring, 0.0016, 4, c, LAYER.gloss, B.HEAD, { closed: true });
        m.tube([[s * 0.053, ey + 0.004, zf + 0.002], [s * 0.074, ey + 0.006, -0.12], [s * 0.079, ey + 0.004, -0.04], [s * 0.077, ey - 0.012, -0.012]], 0.0015, 4, c, LAYER.gloss, B.HEAD);
      }
      m.tube([[-0.0105, ey + 0.006, zf], [0, ey + 0.009, zf - 0.003], [0.0105, ey + 0.006, zf]], 0.0015, 4, c, LAYER.gloss, B.HEAD);
    } else if (kind === 'stick') {
      m.tube([[0, 0.012, 0.03], [0, 0.02, -0.02], [0, 0.012, -0.075]], 0.012, 6, rgb('#3c2a1e'), LAYER.gloss, XB.PROP_R);
      m.tube([[0, 0.012, 0.0], [0, -0.4, 0], [0, -0.985, 0]], 0.0095, 6, rgb('#4a3424'), LAYER.gloss, XB.PROP_R);
      m.tube([[0, -0.985, 0], [0, -1.0, 0]], 0.012, 6, rgb('#2a2624'), LAYER.matte, XB.PROP_R);
      out.stick = true;
    } else if (kind === 'cup') {
      m.lathe([0.045, -0.045, 0], [[0.0, 0.0], [0.026, 0.0], [0.034, 0.03], [0.037, 0.078], [0.033, 0.076], [0.03, 0.05], [0, 0.05]], 12, rgb('#e9e4da'), LAYER.gloss, XB.PROP_R, { colAt: (i) => (i >= 5 ? rgb('#3a2418') : rgb('#e9e4da')) });
      out.cup = true;
    } else if (kind === 'can') {
      const c = rgb('#5f7c74');
      m.lathe([0, -0.3, -0.03], [[0, 0], [0.075, 0], [0.085, 0.02], [0.08, 0.17], [0.06, 0.185], [0.05, 0.18]], 12, c, LAYER.gloss, XB.PROP_R);
      m.tube([[0, -0.16, 0.04], [0, -0.03, 0.03], [0, 0, -0.03], [0, -0.03, -0.085], [0, -0.13, -0.1]], 0.008, 5, c, LAYER.gloss, XB.PROP_R);
      m.tube([[0, -0.27, -0.1], [0, -0.17, -0.26], [0, -0.12, -0.33]], (t) => 0.016 - t * 0.005, 6, c, LAYER.gloss, XB.PROP_R);
      m.lathe([0, -0.12, -0.33], [[0.012, -0.01], [0.03, 0.02], [0, 0.022]], 8, rgb('#b89a5a'), LAYER.metal, XB.PROP_R, { quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.05, 0, 0)) });
      out.can = true;
    } else if (kind === 'planter') {
      const terra = rgb('#a8623e'), rnd = mulberry32(0x9a11);
      m.box([0, 0.2, 0], [0.62, 0.2, 0.2], terra, LAYER.matte, XB.ANCHOR);
      m.box([0, 0.405, 0], [0.65, 0.022, 0.23], rgb('#b87048'), LAYER.matte, XB.ANCHOR);
      m.box([0, 0.415, 0], [0.57, 0.02, 0.15], rgb('#3a2c22'), LAYER.matte, XB.ANCHOR);
      const blooms = ['#c8323c', '#d8566a', '#e8a0aa', '#f2ece2'];
      for (let k = 0; k < 26; k++) {
        const x = (rnd() - 0.5) * 1.1, z = (rnd() - 0.5) * 0.3, h = 0.5 + rnd() * 0.13;
        m.ellipsoid([x, h - 0.05, z], [0.07 + rnd() * 0.03, 0.05, 0.07 + rnd() * 0.03], 6, 3, rgb(k % 2 ? '#3d6a3a' : '#4d7c44'), LAYER.matte, XB.ANCHOR);
        if (k % 3 !== 2) m.ellipsoid([x + (rnd() - 0.5) * 0.05, h + 0.02, z + (rnd() - 0.5) * 0.05], [0.036, 0.026, 0.036], 6, 3, rgb(blooms[k % 4]), LAYER.matte, XB.ANCHOR);
      }
      out.planter = true;
    }
    if (kind === 'cardigan' || kind === 'nehru' || kind === 'waistcoat') layers.push([i00, m.ni]);
  }
  void resMats;
  return out;
}

// Faces. The kit's head is one smooth MakeHuman head for everybody (a flat 2 cm nose, no brow ridge, thin lips, the
// same jaw): the features were only painted on. Each resident gets a face-shape parameter set (from their look and a
// seeded hash) and the head is sculpted in rest space: brow ridge over a recessed nasion, a nose with a bridge, tip
// and alae, philtrum, lips with volume and a resting smile at the corners, cheekbones and cheeks, chin and jaw,
// eye size. Landmarks (kit rest pose, front -z): eyes (+-0.029, 1.667, -0.135), nose tip y 1.627, mouth line y 1.608,
// lower lip 1.602, upper lip 1.617, chin 1.565, face plane z ~ -0.16.
const G = (d, sg) => Math.exp(-((d / sg) ** 2));
function faceParams(lk, female, child, rnd) {
  const r = () => rnd() * 2 - 1;
  const sr = lk.senior ? 1 : 0;
  return {
    noseL: (child ? 0.45 : 1) * (1 + r() * 0.25), noseW: 1 + r() * 0.07 + (child ? 0.04 : 0), bridge: (child ? 0.3 : female ? 0.85 : 1.1) * (1 + r() * 0.3),
    brow: (child ? 0.25 : female ? 0.55 : 1.05) * (1 + r() * 0.25), cheekbone: (female ? 1.1 : 0.9) * (1 + r() * 0.3) * (child ? 0.5 : 1),
    cheek: (child ? 1.9 : 1.05 + r() * 0.3) * (sr ? 0.85 : 1), lips: (female ? 1.25 : 0.9) * (1 + r() * 0.25) * (sr ? 0.7 : 1) * (child ? 0.9 : 1),
    smile: 0.8 + rnd() * 0.5, chin: (female ? 0.6 : 1.1) * (1 + r() * 0.35) * (child ? 0.4 : 1), jaw: 1 + (female ? -0.05 : 0.04) + r() * 0.05 - (child ? 0.05 : 0) - sr * 0.02,
    eye: child ? 1.13 : 1 + r() * 0.03 + (female ? 0.02 : 0), tilt: r() * 0.6, sag: sr,
  };
}
function faceField(F, mask) {
  return (x, y, z, i, out) => {
    const front = smooth(-0.07, -0.115, z);
    if (y < 1.52 || y > 1.74 || front <= 0) { out[0] = x; out[1] = y; out[2] = z; return false; }
    const ax = Math.abs(x), sx = x < 0 ? -1 : 1;
    let nx = ax, ny = y, nz = z;
    // eyes: the eyeball, lids and socket scaled about the eye's centre (larger in children), a slight tilt
    const de = Math.hypot(ax - 0.029, (y - 1.667) * 1.25, (z + 0.135) * 0.8), we = smooth(0.026, 0.012, de);
    if (we > 0) {
      const k = 1 + (F.eye - 1) * we;
      nx = 0.029 + (nx - 0.029) * k; ny = 1.667 + (ny - 1.667) * k + (nx - 0.029) * F.tilt * 0.05 * we; nz = -0.135 + (nz + 0.135) * k;
    }
    const isEye = mask && (mask[i * 4 + 1] > 128);
    let dz = 0, dx = 0, dy = 0;
    if (!isEye) {
      // brow ridge (strong in men, soft in women and children) and the nasion beneath it
      dz -= 0.0036 * F.brow * G(ax - 0.026, 0.02) * G(y - 1.6855, 0.0075);
      dz += 0.0012 * F.bridge * G(ax, 0.009) * G(y - 1.668, 0.006) * (1 - F.bridge * 0.4);
      // nose: bridge, tip, alae (nostril wings) and the columella tucked under the tip
      dz -= 0.0036 * F.bridge * G(ax, 0.0075) * G(y - 1.648, 0.011);
      dz -= 0.0078 * F.noseL * G(ax, 0.0105) * G(y - 1.6275, 0.0075);
      dy -= 0.0016 * F.noseL * G(ax, 0.01) * G(y - 1.627, 0.008);
      dx += 0.0022 * (F.noseW - 0.9) * G(ax - 0.014, 0.006) * G(y - 1.623, 0.006);
      dz -= 0.0014 * G(ax - 0.0145, 0.0055) * G(y - 1.6225, 0.005);
      dz += 0.0016 * G(ax, 0.007) * G(y - 1.6205, 0.0028);
      // philtrum: a shallow groove between two soft ridges
      dz += 0.0006 * G(ax, 0.0028) * G(y - 1.6195, 0.003) - 0.0005 * G(ax - 0.0055, 0.002) * G(y - 1.619, 0.003);
      // lips: volume (the lower a little fuller), a defined upper border, corners drawn up and in to a resting smile
      dz -= 0.0026 * F.lips * G(ax, 0.017) * G(y - 1.6158, 0.0035);
      dz -= 0.0034 * F.lips * G(ax, 0.0155) * G(y - 1.6015, 0.0042);
      dz += 0.0012 * G(ax, 0.02) * G(y - 1.5955, 0.003);
      const corner = G(ax - 0.0215, 0.0055) * G(y - 1.6085, 0.005);
      dy += 0.0019 * F.smile * corner; dz += 0.0012 * corner;
      // cheekbones; cheeks (round in children); a little softness under the cheekbone in elders
      dz -= 0.0034 * F.cheekbone * G(ax - 0.052, 0.014) * G(y - 1.646, 0.011); dx += 0.0012 * F.cheekbone * G(ax - 0.056, 0.014) * G(y - 1.646, 0.011);
      dz -= 0.003 * F.cheek * G(ax - 0.043, 0.018) * G(y - 1.617, 0.014); dx += 0.0015 * F.cheek * G(ax - 0.05, 0.02) * G(y - 1.617, 0.016);
      dy -= 0.0018 * F.sag * G(ax - 0.04, 0.02) * G(y - 1.6, 0.015);
      // chin forward; jaw wider or narrower
      dz -= 0.0042 * F.chin * G(ax, 0.018) * G(y - 1.571, 0.011);
      dx += (F.jaw - 1) * nx * smooth(0.03, 0.06, ax) * G(y - 1.583, 0.026);
    }
    dz *= front; dx *= front; dy *= front;
    out[0] = sx * (nx + dx); out[1] = ny + dy; out[2] = nz + dz;
    return true;
  };
}

// >>> cast-head: brows are drawn by the cast shader (./cast-head.js headBrow), no longer a tube of geometry
// <<< cast-head

// Shaped facial hair: the skin of a region (moustache, beard) copied as a shell standing a few millimetres off the
// face, drawn as hair (strands and highlight), its edge thinning out. region(x, y, z) -> 0..1 coverage.
function buildFacialHair(m, skin, region, lift) {
  const d0 = m.nv;
  const P = m.pos, N = m.nrm, map = new Map();
  const tris = [];
  for (let t = skin.i0; t < skin.i1; t += 3) {
    const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2];
    // >>> cast-head: every triangle the region touches (the shader cuts the edge per pixel; was: all three corners in)
    const w = Math.max(region(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]), region(P[b * 3], P[b * 3 + 1], P[b * 3 + 2]), region(P[c * 3], P[c * 3 + 1], P[c * 3 + 2]));
    // <<< cast-head
    if (w > 0.02) tris.push(a, b, c);
  }
  const vOf = (i) => {
    let v = map.get(i);
    if (v !== undefined) return v;
    const w = region(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), nx = N[i * 3] / 127, ny = N[i * 3 + 1] / 127, nz = N[i * 3 + 2] / 127, l = lift * (0.35 + 0.65 * w);
    // >>> cast-head: facial hair flagged (mask blue 8: the shader fades its edge into the skin strand by strand)
    v = m.vert(P[i * 3] + nx * l, P[i * 3 + 1] + ny * l, P[i * 3 + 2] + nz * l, nx, ny, nz, [0, Math.round((1 - w) * 40) / 255, 8 / 255], layerCode(LAYER.hair), B.HEAD);
    // <<< cast-head
    map.set(i, v);
    return v;
  };
  for (let k = 0; k < tris.length; k += 3) m.tri(vOf(tris[k]), vOf(tris[k + 1]), vOf(tris[k + 2]));
  (m.detail ||= []).push([d0, m.nv]);
}

// Hair. The kit's hair is a smooth shell (a helmet at any distance): lift it at the crown, let its edge break into
// strand clumps, mark a parting the shader opens up (mask red: 20 centre, 40 side), coil the bun, add sideburns.
function shapeHair(m, range, skinRange, lk, female, rnd) {
  const { v0, v1 } = range, P = m.pos, M = m.mask;
  const side = lk.hair === 'hair_woman_sleek_bun' ? false : rnd() < 0.75;
  const ph = rnd() * 6.28, hat = (lk.extras || []).some((e) => e.startsWith('hat')), short = !lk.hair || lk.hair.startsWith('hair_man') || lk.hair.startsWith('hair_boy');
  const accent = (o) => Math.max(M[o], M[o + 2]) >= 64 || M[o + 1] >= 64;
  const peakOn = rnd() < 0.5 ? 0 : 0.003;
  for (let v = v0; v < v1; v++) {
    if (accent(v * 4)) continue;          // accent parts (pins, ties)
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    const dx = x, dy = y - 1.7, dz = z + 0.04, l = Math.hypot(dx, dy, dz) || 1;
    // volume at the crown (not under a hat), a little fullness over the temples
    const lift = (hat ? 0 : 0.007 * smooth(1.71, 1.79, y)) + 0.003 * smooth(1.64, 1.7, y) * smooth(1.78, 1.72, y);
    P[v * 3] += (dx / l) * lift; P[v * 3 + 1] += (dy / l) * lift; P[v * 3 + 2] += (dz / l) * lift;
    // short hair: tapered close at the nape and over the ears, not a bowl with a hard cut
    if (short) {
      const t = 0.013 * smooth(1.74, 1.62, y) * smooth(-0.075, -0.025, z);
      const hx = x, hz = z + 0.035, hl = Math.hypot(hx, hz) || 1;
      P[v * 3] -= (hx / hl) * t; P[v * 3 + 2] -= (hz / hl) * t;
    }
  }
  m.markHairEdge(range, skinRange);
  for (let v = v0; v < v1; v++) {
    const o = v * 4;
    if (accent(o)) continue;
    const x = P[v * 3], z = P[v * 3 + 2], ax = Math.abs(x);
    // the edge: clumps of strands, some longer than their neighbours
    const e = M[o + 1] / 60;
    if (e > 0.05) {
      const az = Math.atan2(x, -z);
      const cl = 0.5 + 0.5 * Math.sin(az * 31 + ph) * Math.sin(az * 13 - ph);
      P[v * 3 + 1] -= e * 0.006 * cl;
      if (z < -0.05) {
        // the front hairline is not a drawn arc: it wanders by a few millimetres, recedes at the temples with age (men),
        // dips a little at the centre for some, and a side-swept fringe falls lower on one side
        const fr = smooth(-0.05, -0.09, z) * e;
        const wander = 0.0028 * Math.sin(ax * 260 + ph * 2) + 0.0018 * Math.sin(ax * 610 - ph);
        const recede = (!female ? (lk.senior ? 0.009 : 0.003) : 0) * G(ax - 0.045, 0.014) * (lk.child ? 0 : 1);
        const peak = peakOn * G(ax, 0.008);
        const sweep = !short && !lk.child && lk.hair !== 'hair_woman_sleek_bun' ? 0.009 * smooth(-0.01, 0.04, x * (side ? 1 : -1)) * smooth(0.075, 0.05, ax) : 0;
        const up = (wander + recede - peak - sweep) * fr;
        P[v * 3 + 1] += up; P[v * 3 + 2] += up * 0.55;
      }
    }
    M[o] = side ? 40 : 20;
  }
  if (lk.plait) {
    const d0 = m.nv;
    // a single plait from the nape down the back: three strands crossing over one another, tied off with a tuft
    const N = 5.5, pts = [[], [], []];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, y = 1.615 - t * 0.33, zc = 0.078 + 0.035 * smooth(1.6, 1.42, y) + 0.018 * smooth(1.42, 1.3, y);
      for (let k = 0; k < 3; k++) { const a = t * N * Math.PI * 2 + (k * Math.PI * 2) / 3; pts[k].push([Math.sin(a) * 0.0085 * (1 - t * 0.35), y, zc + Math.cos(a) * 0.005]); }
    }
    for (let k = 0; k < 3; k++) m.tube(pts[k], (t) => 0.0078 * (1 - t * 0.4), 7, [0, 0, 0], LAYER.hair, (t) => (t < 0.3 ? B.HEAD : [B.NECK, 0.4, B.SPINE2, 0.6]), { flat: 0.85, sway: (t) => t * 0.6 });
    m.ellipsoid([0, 1.282, 0.13], [0.0085, 0.02, 0.007], 7, 5, [0, 0.25, 0], LAYER.hair, B.SPINE2);
    (m.detail ||= []).push([d0, m.nv]);
  }
  if (lk.hair === 'hair_woman_sleek_bun') {
    // the bun as a coil of hair wound round itself, domed out from the back of the head
    const pts = [], c = [0, 1.632, 0.072];
    for (let i = 0; i <= 44; i++) {
      const t = i / 44, a = t * Math.PI * 2 * 2.4, r = 0.04 * (1 - t * 0.82);
      pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * 0.9, c[2] + 0.012 + 0.03 * (1 - (r / 0.04) ** 2)]);
    }
    m.tube(pts, (t) => 0.0125 * (1 - t * 0.45), 8, [0, 0, 0], LAYER.hair, B.HEAD, { flat: 0.8 });
  }
}

// Hands. The kit's fingers are modelled half closed round the palm (a claw at any distance). They are replaced by
// four tapered three-segment fingers and an opposed two-segment thumb in a relaxed rest curl, each finger rigid on
// the knuckle bone (the kit's grip bone pivots at the knuckle line, so curling the hand still closes the fingers
// about the right joint) and the thumb on the thumb bone. Rest pose: palm facing the thigh, fingers down.
const FINGERS = [
  // knuckle blend (index 0 .. pinky 1), segment lengths, base radius, spread (towards -z), knuckle drop
  [0.0, [0.033, 0.021, 0.017], 0.0086, -0.05, 0.0],
  [0.34, [0.037, 0.024, 0.018], 0.009, -0.01, -0.004],
  [0.67, [0.035, 0.022, 0.017], 0.0084, 0.03, -0.002],
  [1.0, [0.027, 0.017, 0.015], 0.0072, 0.07, 0.002],
];
const LM_I = AVATAR_META.landmarks.indexR, LM_P = AVATAR_META.landmarks.pinkyR;
function buildHands(m, skinCol, female) {
  const k = female ? 0.93 : 1;
  // >>> cast-head: jointed fingers. Each finger is ringed so it reads in three phalanges (a slim waist mid-segment,
  // a knuckle swell at each joint), the tip rounds off in its own rings (no separate ball), and a nail sits on the
  // back of the last segment: a thin flattened shell standing ~1 mm proud, which catches the light as a nail does.
  // (Fewer vertices than the tube + tip ball it replaces.) The kit's own finger vertices are the claw described
  // above and are dropped by the skin's keep filter (hw > 0.5); the hm08 base hands are not in the shipped data.
  const finger = (pts, rad, segs, bone, nailN) => {
    m.tube(pts, (t) => rad[Math.round(t * (pts.length - 1))], segs, skinCol, LAYER.skin, bone, { flat: 0.86 });
    const n = pts.length, tp = pts[n - 1], j = pts[n - 5];      // (the last joint: four rings before the tip)
    const d = [tp[0] - j[0], tp[1] - j[1], tp[2] - j[2]], L = Math.hypot(...d);
    if (L < 1e-5) return;
    d[0] /= L; d[1] /= L; d[2] /= L;
    const nd = nailN[0] * d[0] + nailN[1] * d[1] + nailN[2] * d[2];
    const nn = [nailN[0] - d[0] * nd, nailN[1] - d[1] * nd, nailN[2] - d[2] * nd], nl = Math.hypot(...nn);
    if (nl < 1e-5) return;
    nn[0] /= nl; nn[1] /= nl; nn[2] /= nl;
    const ac = [d[1] * nn[2] - d[2] * nn[1], d[2] * nn[0] - d[0] * nn[2], d[0] * nn[1] - d[1] * nn[0]];
    const rt = rad[n - 4], off = rt * 0.76;
    const at = (f) => [tp[0] - d[0] * L * f + nn[0] * off, tp[1] - d[1] * L * f + nn[1] * off, tp[2] - d[2] * L * f + nn[2] * off];
    m.tube([at(0.62), at(0.36), at(0.16)], (t) => rt * (t > 0.9 ? 0.5 : 0.62), 4, skinCol, LAYER.skin, bone, { flat: 0.28, across: ac });
  };
  // rings along a jointed digit: [segment, fraction, radius factor] (the radius also tapers base -> tip)
  // (the tip a rounded cap: rings on a quarter circle of the finger's radius)
  const RINGS = [[0, 0.5, 0.92], [0, 1, 1.07], [1, 0.5, 0.91], [1, 1, 1.05], [2, 0.62, 0.96], [2, 0.84, 0.8], [2, 0.95, 0.5], [2, 1, 0.2]];
  for (const side of [-1, 1]) {
    const grip = side < 0 ? B.GRIP_L : B.GRIP_R, thumb = side < 0 ? B.THUMB_L : B.THUMB_R;
    const inward = -side;      // the palm faces the body
    for (const [t, len, r0, spread, drop] of FINGERS) {
      const kx = side * lerp(LM_I[0], LM_P[0], t) + inward * 0.004, ky = lerp(LM_I[1], LM_P[1], t) + drop, kz = lerp(LM_I[2], LM_P[2], t);
      // relaxed cascade: a little flex at the knuckle, more at the middle joint, less at the tip
      const ang = [0.3 + t * 0.08, 0.85 + t * 0.12, 1.3 + t * 0.12];
      const J = [[kx, ky, kz]], D = [];
      for (let j = 0; j < 3; j++) {
        const a = ang[j], L = len[j] * k, dx = Math.sin(a) * inward, dy = -Math.cos(a), dz = spread * Math.cos(a) * 0.6;
        const nl = Math.hypot(dx, dy, dz), p = J[j];
        D.push([(dx / nl) * L, (dy / nl) * L, (dz / nl) * L]);
        J.push([p[0] + D[j][0], p[1] + D[j][1], p[2] + D[j][2]]);
      }
      const total = len[0] + len[1] + len[2];
      const pts = [[kx - inward * 0.002, ky + 0.012, kz]], rad = [r0 * k];
      for (const [sg, f, rk] of RINGS) {
        pts.push([J[sg][0] + D[sg][0] * f, J[sg][1] + D[sg][1] * f, J[sg][2] + D[sg][2] * f]);
        const u = (len.slice(0, sg).reduce((a, b) => a + b, 0) + len[sg] * f) / total;
        rad.push(r0 * k * (1 - u * 0.3) * rk);
      }
      // (the back of the finger: away from the palm, square to the last segment)
      const a = ang[2];
      finger(pts, rad, 7, grip, [-Math.cos(a) * inward, -Math.sin(a), 0]);
    }
    // the ball of the thumb: the kit's palm ends in a torn edge where its thumb was
    m.ellipsoid([side * 0.191, 0.874, -0.057], [0.0135 * k, 0.034 * k, 0.018 * k], 8, 6, skinCol, LAYER.skin, side < 0 ? B.HAND_L : B.HAND_R);
    // thumb: from the base of the palm, opposed at about 45 degrees, forward and in towards the index finger
    const b0 = [side * 0.198, 0.888, -0.05];
    const dirs = [[inward * 0.3, -0.62, -0.72], [inward * 0.42, -0.78, -0.46], [inward * 0.5, -0.84, -0.22]];
    const lens = [0.036, 0.03, 0.025];
    const J = [b0], D = [];
    for (let j = 0; j < 3; j++) {
      const d = dirs[j], dl = Math.hypot(...d), L = lens[j] * k, p = J[j];
      D.push([(d[0] / dl) * L, (d[1] / dl) * L, (d[2] / dl) * L]);
      J.push([p[0] + D[j][0], p[1] + D[j][1], p[2] + D[j][2]]);
    }
    const pts = [b0], rad = [0.0125 * k];
    for (const [sg, f, rk] of RINGS) {
      pts.push([J[sg][0] + D[sg][0] * f, J[sg][1] + D[sg][1] * f, J[sg][2] + D[sg][2] * f]);
      const u = (lens.slice(0, sg).reduce((a, b) => a + b, 0) + lens[sg] * f) / 0.091;
      rad.push((0.0125 - u * 0.0035) * k * (sg === 0 ? Math.max(rk, 1) : rk));
    }
    finger(pts, rad, 6, thumb, [-inward, 0.35, 0.25]);
  }
  // <<< cast-head
}

// Footwear, modelled per foot on the foot bone (rest pose: ankle at y 0.098, x ±0.109; toe towards -z). A shoe is a
// loft of rounded sections from heel to toe: a darker sole and stacked heel, the toe box rising from a slim toe to
// the instep, and a dark opening round the ankle. Sandals are a sole with a toe strap and an instep strap over the
// bare foot.
const SHOE_Z = [0.07, 0.06, 0.04, 0.0, -0.04, -0.08, -0.12, -0.15, -0.175, -0.192, -0.202];
const SHOE_W = [0.026, 0.033, 0.036, 0.038, 0.041, 0.045, 0.047, 0.045, 0.039, 0.028, 0.012];
const SHOE_T = [0.072, 0.08, 0.083, 0.086, 0.08, 0.066, 0.054, 0.048, 0.043, 0.036, 0.028];
function footwear(m, sandals, lk, female) {
  const h = lk.hairCol.charCodeAt(3) + (lk.pal?.[0]?.charCodeAt(2) || 0);
  // (the shoe's quads were wound inside out, so the double-sided material lit them from within: black whatever the colour)
  const upper = rgb(sandals ? '#6e4a30' : female ? ['#7a5a46', '#4e423c', '#8c6a4e'][h % 3] : ['#5c3a26', '#3e3430', '#6c4630'][h % 3]);
  const sole = rgb(sandals ? '#4e3a2a' : '#6a5a4a'), inside = rgb('#120f0d'), strap = rgb(female ? '#8a5a3a' : '#5a3a26');
  const b = 0.004, segs = 12, n = SHOE_Z.length;
  for (const side of [-1, 1]) {
    const cx = side * 0.113, bone = side < 0 ? B.FOOT_L : B.FOOT_R;
    const rings = [];
    for (let i = 0; i < n; i++) {
      const z = SHOE_Z[i], w = SHOE_W[i] * (sandals ? 1.08 : 1) * (female ? 0.93 : 1), t = sandals ? b + 0.014 : SHOE_T[i] * (female ? 0.94 : 1);
      const hh = (t - b) / 2, yc = b + hh;
      const nzE = z < -0.15 ? -(-0.15 - z) / 0.04 : z > 0.04 ? (z - 0.04) / 0.02 : 0;
      const ring = [];
      for (let k = 0; k < segs; k++) {
        const a = (k / segs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const px = cx + w * Math.sign(ca) * Math.abs(ca) ** 0.75, py = yc + hh * Math.sign(sa) * Math.abs(sa) ** 0.75;
        const heel = !sandals && z > 0.0 ? 0.02 : 0.011;
        const col = py < b + heel ? sole : (!sandals && z > -0.035 && sa > 0.6) ? inside : upper;
        ring.push(m.vert(px, py, z, ca / w, sa / hh, nzE * 6, col, layerCode(py < b + heel ? LAYER.matte : LAYER.gloss), bone));
      }
      rings.push(ring);
    }
    // (wound so the outside is the front face: the other way round the double-sided material lit the inside)
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < segs; k++) m.quad(rings[i][k], rings[i + 1][k], rings[i + 1][(k + 1) % segs], rings[i][(k + 1) % segs]);
    for (const [ring, flip, zc] of [[rings[0], false, SHOE_Z[0]], [rings[n - 1], true, SHOE_Z[n - 1]]]) {
      const yc = sandals ? b + 0.007 : (flip ? SHOE_T[n - 1] : SHOE_T[0]) * 0.5, c = m.vert(cx, yc, zc, 0, 0, flip ? -1 : 1, flip ? upper : sole, layerCode(LAYER.matte), bone);
      for (let k = 0; k < segs; k++) { if (flip) m.tri(c, ring[(k + 1) % segs], ring[k]); else m.tri(c, ring[k], ring[(k + 1) % segs]); }
    }
    if (sandals) {
      // toe strap across the forefoot and a strap over the instep
      const top = b + 0.014;
      for (const [zz, hgt, wd] of [[-0.13, 0.03, 0.044], [-0.03, 0.06, 0.04]]) {
        const pts = [];
        for (let k = 0; k <= 8; k++) { const a = Math.PI * (k / 8); pts.push([cx - Math.cos(a) * wd, top + Math.sin(a) * hgt, zz]); }
        m.tube(pts, 0.0055, 5, strap, LAYER.matte, bone, { flat: 0.5 });
      }
    }
  }
}

// The loggia café's bistro sets, dressed over the engine's placeholder solids (a drum per stool, a disc on a pole per
// table: lake-city/villas.js, shared with Bungalow Lake City and left alone). Each piece here encloses its placeholder:
// a marble top with a bull-nosed edge on a turned cast-iron pedestal, and turned-leg teak stools with a brass foot
// ring and a woven cane seat (Dream drops the engine's drum to a seat board and slim legs these enclose). They ride the seated guest's anchor bone, so they are part of her one draw call. `set` lists the pieces in
// her local frame (metres): { tables: [[x, y, z]], stools: [[x, y, z]] }.
const TABLE_TOP_H = 0.802;
function cafeFurniture(m, set) {
  const iron = rgb('#2b2a28'), ironHi = rgb('#3a3835'), marble = rgb('#e6e0d4'), marbleEdge = rgb('#d6cfc0');
  const teak = rgb('#6b4a32'), teakDark = rgb('#4f3523'), linen = rgb('#c9bfa8'), piping = rgb('#8f826b');
  const FOOT = [[0, 0.0], [0.235, 0.0], [0.25, 0.008], [0.25, 0.02], [0.225, 0.034], [0.13, 0.05], [0.082, 0.082], [0.062, 0.12], [0.052, 0.16],
    [0.064, 0.2], [0.073, 0.255], [0.06, 0.33], [0.05, 0.42], [0.049, 0.52], [0.056, 0.585], [0.072, 0.63], [0.06, 0.655], [0.078, 0.685], [0.17, 0.712], [0.21, 0.722], [0.21, 0.73]];
  const TOP = [[0.2, 0.726], [0.6, 0.726], [0.636, 0.731], [0.654, 0.744], [0.66, 0.764], [0.654, 0.784], [0.636, 0.797], [0.6, 0.802], [0.3, 0.802], [0.037, 0.802]];
  // turned teak stool: four turned legs (bead, swell, ankle), a brass foot ring, an apron under a bull-nosed seat
  // rim and a woven cane seat, slightly dished (the guest sits at 0.46 m)
  const LEG = [[0.02, 0], [0.024, 0.012], [0.026, 0.05], [0.021, 0.1], [0.021, 0.14], [0.029, 0.16], [0.029, 0.172], [0.022, 0.19],
    [0.025, 0.26], [0.027, 0.33], [0.024, 0.37], [0.03, 0.38], [0.03, 0.408]];
  const RING = [];
  for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI * 2; RING.push([0.13 + Math.cos(a) * 0.009, 0.2 + Math.sin(a) * 0.009]); }
  const APRON = [[0.148, 0.355], [0.156, 0.362], [0.156, 0.398], [0.164, 0.404]];
  const SEAT = [[0, 0.398], [0.15, 0.398], [0.186, 0.401], [0.196, 0.41], [0.199, 0.424], [0.196, 0.438], [0.186, 0.447], [0.172, 0.449], [0.165, 0.446]];
  const CANE = [[0.166, 0.446], [0.15, 0.452], [0.12, 0.454], [0.09, 0.455], [0.06, 0.456], [0.03, 0.456], [0, 0.456]];
  const brass = rgb('#a8874a'), cane = rgb('#c2a46c'), caneDark = rgb('#b39460');
  for (const c of set.tables) {
    m.lathe(c, FOOT, 14, iron, LAYER.gloss, XB.ANCHOR, { colAt: (i) => (i === 2 || i === 3 || i === 15 || i === 17 ? ironHi : iron) });
    m.lathe(c, TOP, 28, marble, LAYER.gloss, XB.ANCHOR, { colAt: (i) => (i >= 2 && i <= 6 ? marbleEdge : marble) });
  }
  set.stools.forEach((c, si) => {
    for (const l of set.legs[si] || []) m.lathe(l, LEG, 8, teak, LAYER.gloss, XB.ANCHOR, { colAt: (i) => (i === 5 || i === 6 || i >= 11 ? teakDark : teak) });
    m.lathe(c, RING, 16, brass, LAYER.metal, XB.ANCHOR);
    m.lathe(c, APRON, 16, teakDark, LAYER.gloss, XB.ANCHOR);
    m.lathe(c, SEAT, 20, teak, LAYER.gloss, XB.ANCHOR, { colAt: (i) => (i <= 1 || i >= 7 ? teakDark : teak) });
    m.lathe(c, CANE, 20, cane, LAYER.matte, XB.ANCHOR, { colAt: (i) => (i % 2 ? caneDark : cane) });
  });
  void linen; void piping;
}

// ---------------------------------------------------------------------------------------------------------------------
// 6. Pose layers on top of the kit's solver: 2-bone arm IK to a wrist target (world space), hand orientation, props.
// ---------------------------------------------------------------------------------------------------------------------
const _sh = new THREE.Vector3(), _to = new THREE.Vector3(), _dir = new THREE.Vector3(), _pole = new THREE.Vector3(), _bend = new THREE.Vector3();
const _elb = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _in = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _mb = new THREE.Matrix4();
const _qp = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _ql = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _qh = new THREE.Quaternion();
const AXIS_X = new THREE.Vector3(1, 0, 0);
const _tgt = new THREE.Vector3();

// Relaxed finger curl (the kit keeps its own grip helper private; same knuckle axis, built from the rig landmarks).
const _LM = AVATAR_META.landmarks;
const knuckleAxis = (key, side) => {
  const ax = new THREE.Vector3(..._LM['index' + key]).sub(new THREE.Vector3(..._LM['pinky' + key])).normalize();
  if (new THREE.Vector3().crossVectors(ax, new THREE.Vector3(0, -1, 0)).x * -side < 0) ax.negate();
  return ax;
};
const KNUCKLE_L = knuckleAxis('L', -1), KNUCKLE_R = knuckleAxis('R', 1);
function curlHand(b, right, g) {
  const ax = right ? KNUCKLE_R : KNUCKLE_L, side = right ? 1 : -1;
  const grip = b[right ? B.GRIP_R : B.GRIP_L], mid = b[right ? B.MID_R : B.MID_L], th = b[right ? B.THUMB_R : B.THUMB_L];
  if (grip) grip.quaternion.setFromAxisAngle(ax, g * 1.05);
  if (mid) mid.quaternion.setFromAxisAngle(ax, g * 1.25);
  if (th) th.rotation.set(0.18 + 0.14 * g, side * (0.28 + g * 0.34), side * (-0.22 - g * 0.12));
}

// A hand at rest. The kit's hand mesh is modelled half closed with the thumb standing out from the palm; opening the
// knuckles right out reads as a stiff, splayed hand. At rest the fingers keep a gentle cascade (a little flex at the
// knuckles, more at the middle joints) and the thumb folds in beside the index finger. `open` (0..1) opens the hand
// (an explaining hand); `curl` (0..1) closes it a little (a hand swinging at a walk, a hand lying on a lap).
function relaxHand(b, right, open = 0, curl = 0) {
  const ax = right ? KNUCKLE_R : KNUCKLE_L, side = right ? 1 : -1;
  const grip = b[right ? B.GRIP_R : B.GRIP_L], mid = b[right ? B.MID_R : B.MID_L], th = b[right ? B.THUMB_R : B.THUMB_L];
  // (never hyper-extended: a hanging hand's fingers fall into a soft curl, more at the middle joints)
  if (grip) grip.quaternion.setFromAxisAngle(ax, 0.13 - open * 0.4 + curl * 0.2);
  if (mid) mid.quaternion.setFromAxisAngle(ax, 0.42 - open * 0.42 + curl * 0.24);
  if (th) th.rotation.set(-0.2 + open * 0.12 + curl * 0.06, -side * (0.5 - open * 0.3), side * (0.2 - open * 0.15));
}

// A hand lying on a table top, in the figure's frame: palm down, the fingers pointing ahead and a little inward, the
// wrist rolled so the little-finger edge carries the weight (how a hand actually settles on a table).
function tableHandQ(right) {
  const side = right ? 1 : -1, inward = new THREE.Vector3(-side, 0, 0);
  const f0 = new THREE.Vector3(0, -1, 0), n0 = new THREE.Vector3(side * -1, 0, 0);            // rest: fingers down, palm in
  const f1 = new THREE.Vector3(0, 0, -1).addScaledVector(inward, 0.42).add(new THREE.Vector3(0, -0.06, 0)).normalize();
  const n1 = new THREE.Vector3(0, -1, 0).addScaledVector(inward, 0.32);
  n1.addScaledVector(f1, -n1.dot(f1)).normalize();
  const t0 = new THREE.Vector3().crossVectors(f0, n0).multiplyScalar(side), t1 = new THREE.Vector3().crossVectors(f1, n1).multiplyScalar(side);
  const m0 = new THREE.Matrix4().makeBasis(f0, n0, t0), m1 = new THREE.Matrix4().makeBasis(f1, n1, t1);
  return new THREE.Quaternion().setFromRotationMatrix(m1.multiply(m0.transpose()));
}
const TABLE_Q_L = tableHandQ(false);
// a fist round an upright shaft (umbrella), in the figure's frame
const shaftQ = (side) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * 0.3).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.25));
const SHAFT_Q_R = shaftQ(1), SHAFT_Q_L = shaftQ(-1);
// right hand round a cup on the table: fingers turned forward (and a little in), palm facing the cup
const CUP_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.35)
  .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.12));

// Wrist of arm `right` to world point `tgt` with weight w; handQ (world, optional) orients the hand.
function armIK(P, right, tgt, w, yaw, handQ = null, out = 0.3) {
  if (w <= 1e-3) return;
  const b = P.bones, uarm = b[right ? B.UARM_R : B.UARM_L], farm = b[right ? B.FARM_R : B.FARM_L], hand = b[right ? B.HAND_R : B.HAND_L];
  const L1 = (P.uarm || UARM_LEN) * P.heightScale, L2 = (P.farm || FARM_LEN) * P.heightScale;
  _sh.setFromMatrixPosition(uarm.matrixWorld);
  _to.subVectors(tgt, _sh);
  const raw = _to.length();
  if (raw < 1e-5) return;
  const D = clamp(raw, Math.abs(L1 - L2) + 0.015, (L1 + L2) * 0.996);
  _dir.copy(_to).multiplyScalar(1 / raw);
  const sgn = right ? 1 : -1, c = Math.cos(yaw), s = Math.sin(yaw);
  _pole.set(s * 0.42 + c * sgn * out, -0.86, c * 0.42 - s * sgn * out).normalize();
  _bend.copy(_pole).addScaledVector(_dir, -_pole.dot(_dir));
  if (_bend.lengthSq() < 1e-6) _bend.set(0, -1, 0);
  _bend.normalize();
  const cosA = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _elb.copy(_sh).addScaledVector(_dir, L1 * cosA).addScaledVector(_bend, L1 * sinA);
  _u.subVectors(_elb, _sh).normalize();
  _f.copy(_sh).addScaledVector(_dir, D).sub(_elb).normalize();
  _in.copy(_f).addScaledVector(_u, -_f.dot(_u));
  if (_in.lengthSq() < 1e-6) _in.copy(_bend).negate();
  _in.normalize();
  _y.copy(_u).negate(); _z.copy(_in).negate(); _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y).normalize();
  _qw.setFromRotationMatrix(_mb.makeBasis(_x, _y, _z));
  uarm.parent.getWorldQuaternion(_qp).invert();
  _ql.copy(_qp).multiply(_qw);
  uarm.quaternion.slerp(_ql, w);
  const cosB = clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1);
  _qe.setFromAxisAngle(AXIS_X, Math.PI - Math.acos(cosB));
  farm.quaternion.slerp(_qe, w);
  if (handQ) {
    _qh.copy(_qw).multiply(_qe).invert().multiply(handQ);
    hand.quaternion.slerp(_qh, w);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// 7. Routes: a closed lane loop (out along the right of the path, back along the other side), smoothed and resampled
//    every half metre with its ground height, so walking is table lookups only.
// ---------------------------------------------------------------------------------------------------------------------
const STEP = 0.5;
function buildLoop(pts, lane, closed, groundZ) {
  let poly = [];
  const offset = (list, off) => list.map((p, i) => {
    const a = list[Math.max(0, i - 1)], b = list[Math.min(list.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [p[0] + (dy / l) * off, p[1] - (dx / l) * off];
  });
  if (closed) poly = pts.slice(0, -1);
  else poly = [...offset(pts, lane), ...offset([...pts].reverse(), lane)];
  for (let it = 0; it < 3; it++) {            // Chaikin corner cutting: rounded corners and U-turns
    const nx = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1.2) { nx.push(a); continue; }
      nx.push([a[0] * 0.8 + b[0] * 0.2, a[1] * 0.8 + b[1] * 0.2], [a[0] * 0.2 + b[0] * 0.8, a[1] * 0.2 + b[1] * 0.8]);
    }
    poly = nx;
  }
  const xs = [], ys = [];
  let carry = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = carry;
    for (; t < len; t += STEP) { xs.push(a[0] + ((b[0] - a[0]) * t) / len); ys.push(a[1] + ((b[1] - a[1]) * t) / len); }
    carry = t - len;
  }
  const n = xs.length;
  const r = { n, total: n * STEP, x: Float32Array.from(xs), y: Float32Array.from(ys), z: new Float32Array(n), tx: new Float32Array(n), ty: new Float32Array(n), stops: [] };
  let zPrev = null;
  for (let i = 0; i < n; i++) {
    const a = (i - 2 + n) % n, b = (i + 2) % n, dx = xs[b] - xs[a], dy = ys[b] - ys[a], l = Math.hypot(dx, dy) || 1;
    r.tx[i] = dx / l; r.ty[i] = dy / l;
    zPrev = groundZ(xs[i], ys[i], zPrev);
    r.z[i] = zPrev;
  }
  for (let it = 0; it < 2; it++) for (let i = 0; i < n; i++) r.z[i] = (r.z[(i - 1 + n) % n] + r.z[i] * 2 + r.z[(i + 1) % n]) / 4;
  return r;
}
const _rs = { x: 0, y: 0, z: 0, tx: 1, ty: 0 };
function sampleLoop(r, d) {
  const u = (((d / STEP) % r.n) + r.n) % r.n, i = Math.floor(u), j = (i + 1) % r.n, t = u - i;
  _rs.x = lerp(r.x[i], r.x[j], t); _rs.y = lerp(r.y[i], r.y[j], t); _rs.z = lerp(r.z[i], r.z[j], t);
  const tx = lerp(r.tx[i], r.tx[j], t), ty = lerp(r.ty[i], r.ty[j], t), l = Math.hypot(tx, ty) || 1;
  _rs.tx = tx / l; _rs.ty = ty / l;
  return _rs;
}
// Couples at a viewpoint: half their spacing along the path, and the lane offset they share there (m).
const FAN_ALONG = 0.37, FAN_SIDE = 0.3;
// x-window of each open route a resident keeps to (clear of the canal bridges), and its lane offset from the centre line
const RANGE = { 'res-02': [-6, 66], 'res-13': [-84, -16], 'res-14': [-84, -16], 'res-06': [-64, 36], 'res-07': [-40, 60], 'res-08': [-40, 60], 'res-12': [-50, 50] };

// ---------------------------------------------------------------------------------------------------------------------
// 8. The module
// ---------------------------------------------------------------------------------------------------------------------
export function buildCast(ctx) {
  const { lc, viewer, spec, dream, sampler, city } = ctx;
  const group = new THREE.Group();
  group.name = 'dream-cast';
  const geos = loadPeopleAssets();
  const shared = getSharedPeopleTextures(null);
  const ownTextures = [];
  const own = (t) => { if (t) ownTextures.push(t); return t; };
  // >>> cast-head: the shared photographed eye atlas and skins; the old per-colour eye maps and aged portraits only
  // where they cannot load
  const eyeAtlas = own(loadEyeAtlas());
  const skins = createSkinAtlas();
  const cardAtlas = createCardAtlas();   // (brows, lashes and hair strands: one alpha atlas)
  const photoSkins = typeof document !== 'undefined';
  const faces = {
    fem: shared.faceFemYouth, masc: shared.faceMale,
    femSr: (!photoSkins && own(makeAgedFace(shared.faceFemYouth, false))) || shared.faceFemYouth,
    mascSr: (!photoSkins && own(makeAgedFace(shared.faceMale, true))) || shared.faceMale,
  };
  // <<< cast-head
  const eyes = eyeAtlas ? null : {
    brown: shared.eyeMap,
    blue: own(makeEyeTexture('#8fa6b8', '#5c7890', '#2c3e52', 'rgba(190,210,224,A)')) || shared.eyeMap,
    hazel: own(makeEyeTexture('#a08448', '#6e6a3c', '#3a3a24', 'rgba(196,170,96,A)')) || shared.eyeMap,
  };
  const disposables = [skins, cardAtlas];   // (cast-head: the skin and card atlases)
  const detailTex = acquireRealDetail();
  const waterZ = spec.lake?.waterZ ?? -1.35;

  // Ground under a plan point: the walk mesh when the city has one (bridges, plinths), else the terrain.
  const bvh = lc.walkBVH && typeof lc.walkBVH.raycastFirst === 'function' ? lc.walkBVH : null;
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const land = (x, y) => sampler.landHeight(x, y) + 0.05;
  const probe = (x, y, top, bottom) => {
    if (!bvh) return null;
    ray.origin.set(x, top, -y);
    const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
    return hit && hit.distance <= top - bottom ? hit.point.y : null;
  };
  const groundZ = (x, y, zPrev) => {
    const lz = land(x, y), ref = zPrev ?? lz;
    const h = probe(x, y, ref + 1.0, ref - 0.9);
    return Math.max(h ?? lz, waterZ + 0.2);
  };

  // ---- the café terrace: the guest's seat and the bistro sets around her (same arithmetic as the loggia builder) ------
  const cafe = (() => {
    const lm = (spec.landmarks || []).find((l) => l.kind === 'loggia_cafe') || { pos: [-36.5, -4], z: -0.58, yaw: 0 };
    const yaw0 = lm.yaw || 0, cy = Math.cos(yaw0), sy = Math.sin(yaw0);
    const at = (u, v) => [lm.pos[0] + u * cy - v * sy, lm.pos[1] + u * sy + v * cy];
    const [tx, ty] = at(0, -7.2);
    const sx = tx + Math.cos(2.4 + yaw0) * 0.82, syy = ty + Math.sin(2.4 + yaw0) * 0.82;
    const seat = { x: sx, y: syy, z: lm.z + 0.02, yaw: Math.atan2(-(tx - sx), ty - syy), seatH: 0.46, tableZ: lm.z + TABLE_TOP_H };
    // plan -> the seated guest's local frame (x right, y up, z back)
    const c = Math.cos(seat.yaw), sn = Math.sin(seat.yaw);
    const loc = (x, y) => [(x - sx) * c + (y - syy) * sn, lm.z - seat.z, (x - sx) * sn - (y - syy) * c];
    const set = { tables: [], stools: [], legs: [] };
    for (const [tu, tv] of [[-4.4, -6.6], [0.0, -7.2], [4.4, -6.5]]) {
      const t = at(tu, tv);
      set.tables.push(loc(t[0], t[1]));
      for (const a of [0.4, 2.4, 4.4]) {
        const su = tu + Math.cos(a) * 0.82, sv = tv + Math.sin(a) * 0.82, q = at(su, sv);
        set.stools.push(loc(q[0], q[1]));
        // legs on the same diagonals as the engine's slim placeholder legs (lake-city/villas.js, dream-stools)
        set.legs.push([0, 1, 2, 3].map((k) => { const la = a + Math.PI * (0.25 + k * 0.5), w = at(su + Math.cos(la) * 0.13, sv + Math.sin(la) * 0.13); return loc(w[0], w[1]); }));
      }
    }
    return { seat, set };
  })();

  // ---- figures ----------------------------------------------------------------------------------------------------
  const R = [];
  const byId = new Map();
  const builds = new Map();     // shared figure builds (Café Neel Sarovar), keyed by body / garment / hair / extras
  function addResident(c) {
    let bodyMass = 0.5;
    let headL = null;   // (cast-head)
    const lk = LOOKS[c.id] || LOOKS['res-02'];
    const female = c.body === 'female' || c.body === 'girl';
    const skinGeo = geos[SKIN_MESH[c.body]] || geos.skin_male_young;
    const garKey = GARMENT[c.outfit] || 'garment_modern_shirt';
    const garGeo = geos[garKey], hairGeo = geos[lk.hair] || geos.hair_man_sober;
    const shareKey = c.neel ? `${c.body}|${garKey}|${lk.hair}|${(lk.extras || []).join(',')}` : null;
    let fig = shareKey ? builds.get(shareKey) : null;
    // >>> cast-head: MakeHuman hair, brows and lashes for this look (cards on the skin)
    const cards = headCards(lk, female, Boolean(lk.child), mulberry32([...c.id].reduce((h, ch) => (h * 43 + ch.charCodeAt(0)) >>> 0, 17)));
    const [cardV, cardT] = headCardSize([cards.hair, cards.brow, cards.lash]);
    // <<< cast-head
    if (!fig) {
      const nV = skinGeo.attributes.position.count + garGeo.attributes.position.count * 2 + hairGeo.attributes.position.count + 9000 + cardV;
      const nT = (skinGeo.index.count + garGeo.index.count * 2 + hairGeo.index.count) / 3 + 14000 + cardT;
      const m = new FigureMesh(nV, nT);
      // trousered outfits: the leg skin under the cloth is dropped (no poke-through at a bent knee, fewer triangles)
      const trousered = garKey !== 'garment_saree' && garKey !== 'garment_sober_dress' && garKey !== 'garment_lehenga';
      // sleeved outfits: the upper-arm skin under the sleeve goes too (it poked through the sleeve at the shoulder)
      const sleeved = garKey !== 'garment_saree';
      // footwear: sandals with the saree and the kurta (the bare foot shows), closed shoes with everything else
      const sandals = garKey === 'garment_saree' || garKey === 'garment_kurta_pyjama';
      const saree = garKey === 'garment_saree', dress = garKey === 'garment_sober_dress';
      // leg skin under long cloth goes too (it showed through the saree at the knee); feet inside closed shoes go
      const skinRange = m.addKit(skinGeo, LAYER.skin, { keep: (r, gg, b, x, y, z, lw, aw, fw, hw) => !(trousered && lw > 0.9 && y > 0.17) && !(sleeved && ((aw > 0.92 && y > 1.24 && y < 1.40) || (aw > 0.25 && y > 1.2 && y < 1.45 && Math.abs(x) > 0.13)))
        && !(hw > 0.5) && !(saree && lw > 0.6 && y > 0.2) && !(dress && lw > 0.9 && y > 0.56) && !(!sandals && y < 0.075 && (fw > 0.2 || lw > 0.2)) });
      // the kit's shoes (open at the heel: two prongs from behind) are replaced by modelled footwear
      const g = m.addKit(garGeo, LAYER.cloth, { sway: SWAY[garKey], keep: (r, gg, b, x, y, z, lw, aw, fw) => !(fw > 0.5 && y < 0.095) });
      // jacket: the shirt under it pokes through the lapels and shoulders in pale shards; outside the open V of the
      // front it sinks a little under the jacket
      if (garKey === 'garment_sober_jacket') {
        for (let i = g.v0; i < g.v1; i++) {
          const o = i * 4, x = m.pos[i * 3], y = m.pos[i * 3 + 1];
          // shirt-zone shards out at the lapel tips belong to the jacket; the trouser-coloured smear down the
          // placket is shirt
          if (y > 1.0 && y < 1.47 && !m.mask[o] && !m.mask[o + 2] && Math.abs(x) < 0.035 && m.pos[i * 3 + 2] < -0.08 && m.mask[o + 1]) { m.mask[o + 1] = 0; continue; }
          if (y > 1.2 && y < 1.47 && !m.mask[o] && !m.mask[o + 1] && !m.mask[o + 2] && Math.abs(x) > 0.05 + Math.max(0, 1.36 - y) * 0.3) { m.mask[o] = 255; continue; }
          // the kit's front-closure zone renders as a metallic smear: plain jacket cloth
          if (m.mask[o + 2] && y > 0.9 && y < 1.3) { m.mask[o] = 255; m.mask[o + 1] = 0; m.mask[o + 2] = 0; continue; }
          if (m.mask[o] || m.mask[o + 1] || m.mask[o + 2] || y < 1.0) continue;
          const k = 0.012 * smooth(0.05, 0.09, Math.abs(x));
          for (let c = 0; c < 3; c++) m.pos[i * 3 + c] -= (m.nrm[i * 3 + c] / 127) * k;
        }
      }
      m.tuckSleeves(g);
      const armOf = (i) => { let w = 0; for (let k = 0; k < 4; k++) { const q = m.si[i * 4 + k]; if ((q >= 7 && q <= 9) || (q >= 11 && q <= 13)) w += m.sw[i * 4 + k]; } return w / 255; };
      // build: from the look's own width (bw), age and a per-person draw; children soft and round, elders softer
      const bRnd = mulberry32([...c.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 77));
      const mass = lk.mass ?? clamp(0.45 + (lk.bw - 1) * 5 + (lk.senior ? 0.15 : 0) + (lk.child ? 0.2 : 0) + (bRnd() - 0.5) * 0.3, 0.3, 1);
      const belly = lk.child ? 0.5 : lk.senior ? 0.85 : (lk.grey || 0) > 0.1 ? 0.55 : 0.1;
      const body = { fem: female, senior: Boolean(lk.senior), waist: lk.senior ? -0.6 : 0.2, mass, belly };
      bodyMass = mass;
      m.sculpt(skinRange, body);
      const fRnd = mulberry32([...c.id].reduce((h, ch) => (h * 33 + ch.charCodeAt(0)) >>> 0, 101));
      const face = faceParams(lk, female, Boolean(lk.child), fRnd);
      // >>> cast-head: rounder child cheeks come from the head warp (the kit sculpt's bump left a crease beside the
      // mouth); eyes a touch larger for everyone
      if (lk.child) { face.cheek = 0; face.lips *= 0.6; face.smile *= 0.5; }   // (MakeHuman's child shape gives the cheeks)
      face.eye *= 1.05;
      // <<< cast-head
      const diag = castDiag();   // (cast-head: offline diagnosis only)
      if (!diag || diag.stage >= 1) m.warp(skinRange, faceField(face, m.mask));
      if (lk.beard && !CAST_PAINTED_BEARDS) {   // (cast-head: beards are painted strand by strand in the skin shader)
        const lipGap = (ax, y) => 1 - smooth(0.024, 0.019, ax) * smooth(1.5955, 1.598, y) * smooth(1.6118, 1.609, y);
        // (full width of the upper lip, drooping a little at the corners, thinner at the philtrum: a short patch under the
    // nose alone reads as a toothbrush moustache)
    const must = (ax, y) => { const lo = 1.6095 - 0.004 * smooth(0.016, 0.034, ax), hi = 1.6205 - 0.0025 * G(ax, 0.005) - 0.003 * smooth(0.02, 0.036, ax);
      return smooth(0.039, 0.033, ax) * smooth(lo, lo + 0.002, y) * smooth(hi, hi - 0.003, y); };
        const beard = (ax, y, z) => lk.beard === 'beard'
          ? Math.max(must(ax, y), (() => {
            // a short, neat beard: the chin and a band along the jawline (not the neck, not the cheeks)
            const jl = 1.553 + Math.max(0, ax - 0.02) * 0.75;
            return smooth(jl - 0.004, jl + 0.002, y) * smooth(jl + 0.03, jl + 0.022, y) * smooth(0.074, 0.064, ax) * lipGap(ax, y)
              * smooth(-0.07 + ax * 0.2, -0.09 + ax * 0.2, z);
          })())
          : must(ax, y) * smooth(-0.1, -0.13, z);
        buildFacialHair(m, skinRange, (x, y, z) => beard(Math.abs(x), y, z), lk.beard === 'beard' ? 0.0024 : 0.0022);
      }
      // >>> cast-head: face proportions by age / sex / build / person (the skin and any facial hair grown on it); the
      // brows are drawn by the shader (uHeadBrow)
      headL = headLook(lk, female, Boolean(lk.child), mulberry32([...c.id].reduce((h, ch) => (h * 37 + ch.charCodeAt(0)) >>> 0, 211)), mass);
      // MakeHuman's own head shapes first (age: child / old; fuller cheeks, relaxed mouths; per-person variety)
      const morph = headMorph(lk, female, Boolean(lk.child), mulberry32([...c.id].reduce((h, ch) => (h * 47 + ch.charCodeAt(0)) >>> 0, 23)), mass);
      if (diag?.targets) for (const k of Object.keys(morph)) if (!diag.targets.includes(k)) delete morph[k];
      if (diag?.zero) for (const k of diag.zero) if (typeof headL[k] === 'number') headL[k] = 0;
      if (!diag || diag.stage >= 2) applyHeadMorph(m, skinRange, { v0: skinRange.v0, v1: m.nv }, morph, (r, f) => m.renormal(r, f));
      if (!diag || diag.stage >= 3) m.warp({ v0: skinRange.v0, v1: m.nv }, headWarp(headL, m.mask));
      // <<< cast-head
      m.sculpt(g, { ...body, cloth: true, skirt: dress, trousers: trousered,
        collar: garKey === 'garment_modern_shirt' || garKey === 'garment_kurti_jeans' });
      m.easeSleeves(g, bodyMass);   // (cast-head)
      tuckArms(m, skinRange, g, B);
      softWrists(m, skinRange, B);
      if (sleeved) mendSleeves(m, g, armOf);
      if (sleeved) smoothCaps(m, g, lk.child ? 0.01 : female ? 0.024 : 0.02, armOf);
      // the kit's belt is a stiff ring wider than the shirt that hangs over it: drawn in under the cloth
      if (garKey === 'garment_modern_shirt') for (let i = g.v0; i < g.v1; i++) if (!m.mask[i * 4] && !m.mask[i * 4 + 1] && !m.mask[i * 4 + 2] && m.sw[i * 4] > 250 && m.si[i * 4] === B.HIPS && m.pos[i * 3 + 1] > 0.93 && m.pos[i * 3 + 1] < 1.02) { m.pos[i * 3] *= 0.86; m.pos[i * 3 + 2] *= 0.86; }
      m.renormal(g, (x, y) => smooth(1.12, 1.2, y) * smooth(1.6, 1.52, y) * smooth(0.08, 0.13, Math.abs(x)), true);
      // the flattened skirt hem kept normals tilted down and out: at a grazing view the cloth's sheen lit them as a pale
      // band along the bottom of the dress. A hanging hem faces outward, level.
      if (dress) for (let i = g.v0; i < g.v1; i++) {
        const y = m.pos[i * 3 + 1];
        if (y > 0.56) continue;
        const w = smooth(0.56, 0.44, y), nx = m.nrm[i * 3], ny = m.nrm[i * 3 + 1], nz = m.nrm[i * 3 + 2];
        const tx = nx, ty = ny * (1 - w * 0.9), tz = nz, l = Math.hypot(tx, ty, tz) || 1;
        m.nrm[i * 3] = Math.round((tx / l) * 127); m.nrm[i * 3 + 1] = Math.round((ty / l) * 127); m.nrm[i * 3 + 2] = Math.round((tz / l) * 127);
      }
      footwear(m, sandals, lk, female);
      buildHands(m, [1, 0, 0], female);     // (skin layer: the mask's red marks plain body skin)
      // the sober dress's waist-sash zone is only partly modelled (a pale band with triangles hanging below the bodice):
      // it is dyed with the dress so the bodice runs cleanly into the skirt
      if (garKey === 'garment_sober_dress') {
        for (let i = g.v0; i < g.v1; i++) if (m.mask[i * 4] === 0 && m.mask[i * 4 + 1] === 255 && m.mask[i * 4 + 2] === 0) { m.mask[i * 4] = 255; m.mask[i * 4 + 1] = 0; }
        // (and the hem's trim band, a blurred pale stripe at this mesh density, likewise)
        for (let i = g.v0; i < g.v1; i++) if (m.pos[i * 3 + 1] < 0.56 && m.mask[i * 4 + 1] > 128 && m.mask[i * 4] < 128) { m.mask[i * 4] = 255; m.mask[i * 4 + 1] = 0; m.mask[i * 4 + 2] = 0; }
      }
      // (a shared build keeps the hair's own hairline for everyone)
      const indian = c.heritage === 'indian' || Boolean(shareKey);
      // (short men's cuts: the shell's flap over the ear goes; the ear shows, the hair stops above and behind it)
      const shortCut = lk.hair.startsWith('hair_man') || lk.hair.startsWith('hair_boy');
      const hairRange = m.addKit(hairGeo, LAYER.hair, { sway: hairSway, keep: (r, gg, b, x, y, z) => !(!indian && r > 100 && gg < 40 && b < 60)
        && !(shortCut && Math.abs(x) > 0.074 && y > 1.612 && y < 1.668 && z > -0.078 && z < -0.012) });
      m.sculpt(hairRange, body);
      shapeHair(m, hairRange, skinRange, lk, female, mulberry32([...c.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)));
      // >>> cast-head: the MakeHuman hair style replaces the kit's cap close up (the cap, bun and plait stay for the
      // mid / far LODs); brows and lashes as cards. Cards are left out of the mid / far LODs.
      const cardCode = (len) => layerCode(LAYER.hair, smooth(0.04, 0.3, len) * 0.8);
      const skinIx = skinGeo.index.array;
      if (cards.hair) {
        m.hatDrop = 0.006;   // (a hat sits a touch lower on the pack hair, which the shader clips at its band)
        const r = addHeadCard(m, skinRange, skinIx, cards.hair, cardCode, { child: Boolean(lk.child) });
        (m.fullDrop ||= []).push([hairRange.v0, r.v0]);
        (m.detail ||= []).push([r.v0, r.v1]);
      }
      for (const nm of [cards.brow, cards.lash]) {
        if (!nm) continue;
        const r = addHeadCard(m, skinRange, skinIx, nm, () => layerCode(LAYER.hair, 0));
        (m.detail ||= []).push([r.v0, r.v1]);
      }
      // <<< cast-head
      sinkSkin(m, skinRange, Boolean(cards.hair), sleeved);
      tuckRims(m, skinRange, g);
      if (garKey === 'garment_sober_jacket') dressJacket(m, g, armOf, B);
      const has0 = dressFigure(m, g, lk.extras);
      if (c.activity === 'cafe') { cafeFurniture(m, cafe.set); has0.cafeSet = true; }
      if (lk.child) m.warp({ v0: 0, v1: m.nv }, (x, y, z, i, out) => childMap(x, y, z, out));
      fig = { built: m.build(), has: has0 };
      disposables.push(fig.built.full, fig.built.far, fig.built.dist);
      if (shareKey) builds.set(shareKey, fig);
    }
    const built = fig.built, has = { ...fig.has };
    const p = lk.pal;
    const hairC = new THREE.Color(lk.hairCol);
    const u = {
      uSkinTint: { value: new THREE.Color(lk.tint) }, uBodyBase: { value: new THREE.Color(female ? '#f3d8c3' : '#eed0b9') },
      uFaceMap: { value: faces[(female ? 'fem' : 'masc') + (lk.senior ? 'Sr' : '')] }, uEyeMap: { value: eyeAtlas || eyes[lk.eye || 'brown'] },   // (cast-head)
      uFaceFx: { value: new THREE.Vector2(female ? 0 : c.body === 'male_sober' ? 0.35 : 0.1, female ? 0.3 : 0.06) },
      uPrimary: { value: new THREE.Color(p[0]) }, uAccent: { value: new THREE.Color(p[1]) }, uZari: { value: new THREE.Color(p[2]) }, uIvory: { value: new THREE.Color(p[3]) },
      uCloth: { value: new THREE.Vector3(p[4], p[5], p[6]) },
      uHairCol: { value: hairC }, uHairGrey: { value: new THREE.Vector4(...rgb(SILVER), lk.grey || 0) },
      uSway: { value: new THREE.Vector4(0, 0.006, 0, R.length * 1.7) },
      uBend: { value: new THREE.Vector4() }, uBendH: { value: 0 },
      uDrDetail: { value: detailTex }, ...airUniforms(),
    };
    // >>> cast-head (a shared café build: the look's brows drawn from its own seed; children's heads scaled about the neck)
    headL ||= headLook(lk, female, Boolean(lk.child), mulberry32([...c.id].reduce((h, ch) => (h * 37 + ch.charCodeAt(0)) >>> 0, 211)), bodyMass);
    u.uEyeTile = { value: new THREE.Vector2(...(eyeAtlas ? eyeTile(lk.eye, mulberry32([...c.id].reduce((h, ch) => (h * 41 + ch.charCodeAt(0)) >>> 0, 5))) : [0, 1])) };
    Object.assign(u, headUniforms(headL, browColour(hairC, lk.grey || 0), lk.child ? [childY(NECK_Y), NECK_Y, 1 / CHILD.c, -0.05] : null));
    const skinU = skinUniforms(lk, female, c.ageBand, u.uSkinTint.value);
    Object.assign(u, skins.uniforms, { uSkinTile: skinU.uSkinTile, uSkinChan: skinU.uSkinChan });
    Object.assign(u, cardAtlas.uniforms, { uHeadCards: { value: 1 }, uHatPlane: { value: (lk.extras || []).some((e) => e.startsWith('hat')) && !lk.child ? 1.732 : 99 } });
    u.uHairLong.value = cards.hair === 'long01' ? 1 : 0;
    // <<< cast-head
    const mat = createCastMaterial(u);
    disposables.push(mat);
    const root = new THREE.Group();
    root.name = `dream-cast-${c.id}`;
    const rig = new THREE.Group();
    const hs = lk.hs, bw = lk.bw;
    rig.scale.set(hs * bw, hs, hs * bw);
    root.add(rig);
    const bones = buildRig(Boolean(lk.child));
    rig.add(bones[B.HIPS], bones[XB.UMB], bones[XB.PROP_R], bones[XB.PROP_L], bones[XB.ANCHOR]);
    for (const k of [XB.UMB, XB.PROP_L]) bones[k].scale.setScalar(0);
    if (c.neel && c.activity !== 'dining') bones[XB.PROP_R].scale.setScalar(0);   // café staff: no cup in hand
    const mesh = new THREE.SkinnedMesh(built.full, mat);
    mesh.name = `${root.name}-figure`;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.skipPlanarRefl = true; mesh.userData.skipDielectricSanitize = true;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0), has.cafeSet ? 7.5 : has.planter ? 2.2 : 1.45);
    mesh.boundingBox = built.full.boundingBox.clone();
    rig.add(mesh);
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    mesh.bind(skeleton);
    settleShoulders(bones, lk.child ? 0.01 : female ? 0.024 : 0.02);
    group.add(root);
    const res = {
      c, mass: bodyMass, id: c.id, name: c.name, first: c.first || c.name.split(' ')[0], look: lk, has, root, rig, mesh, mat, u, skeleton, full: built.full, far: built.far, dist: built.dist, lods: [built.full, built.far, built.dist], tris: built.tris,
      P: { bones, heightScale: hs, isFemale: female, isBoy: Boolean(lk.child) && !female, child: Boolean(lk.child),
        uarm: lk.child ? bones[B.UARM_L].getWorldPosition(new THREE.Vector3()).distanceTo(bones[B.FARM_L].getWorldPosition(new THREE.Vector3())) / hs : UARM_LEN,
        farm: lk.child ? bones[B.FARM_L].getWorldPosition(new THREE.Vector3()).distanceTo(bones[B.HAND_L].getWorldPosition(new THREE.Vector3())) / hs : FARM_LEN, isSkirted: garKey === 'garment_saree' || garKey === 'garment_sober_dress', root, rig, face: new LiveFace(17 + R.length * 13) },
      neel: Boolean(c.neel), hs, bw, kind: 'walk', x: 0, y: 0, z: 0, yaw: 0, v: 0, d: 0, side: 0, phase: R.length * 1.9, ph: R.length * 1.47, headYaw: 0, lean: 0,
      pauseT: 0, stopI: 0, greetT: -1, greetYaw: 0, aw: awarenessState(), visible: true, lod: 0, shadow: true, acc: 0, slowN: 1, mb: 0, fan: 0, chat: 0, skipD: 0,
      // small life: weight shifts, head tilts, conversational gestures, sips and glances (all eased by springs)
      rs: (0x9e3779b9 * (R.length + 1)) >>> 0, ws: 1, wsV: 0, wsT: R.length % 2 ? 1 : -1, wsTimer: 2 + R.length * 0.9, tilt: 0, tiltV: 0, tiltT: 0, tiltTimer: 3 + R.length * 0.7,
      gAge: 9, gDur: 1, gKind: 0, gAmp: 0, gTimer: 1 + R.length * 0.3, hold: 0, holdV: 0,
      sipAge: 99, sipDur: 4, sipKind: 0, sipTimer: -1, nodAge: 99, nodTimer: -1, glance: 0, glanceV: 0, glanceT: 0, glanceP: 0, glancePV: 0, glancePT: 0, glanceTimer: 1.5, post: 0, postV: 0, postT: 0, postTimer: 6,
      waitT: 0, dodge: 0, dodgeT: 0, dodgeHold: 0, ghostT: 0,
      pos: [0, 0, 0], info: { id: c.id, name: c.name, heritage: c.heritage, activity: c.activity, pos: null }, lead: null, mate: null, route: null,
    };
    res.info.pos = res.pos;
    R.push(res);
    byId.set(c.id, res);
    return res;
  }
  for (const c of dream.cast || []) addResident(c);
  for (const c of STAFF) addResident(c);
  // (two children live in the city: each figure is ~0.7 MB of GL memory; the other two are ready, off for budget)
  for (const c of KIDS) if (!c.off && byId.has(c.guardian)) addResident(c);
  // Café Neel Sarovar: diners at their chairs, a server on the verandah and the chai master behind the counter
  const neel = dream.restaurant;
  const neelChairs = neel ? neelSeats(neel) : [];
  for (const c of neel ? [...(neel.guests || []), ...(neel.staff || [])] : []) addResident({ ...c, neel: true });

  // ---- routes, spots -----------------------------------------------------------------------------------------------
  const routes = new Map();
  const routeFor = (res) => {
    const key = `${res.c.route}|${(RANGE[res.id] || []).join(',')}`;
    if (routes.has(key)) return routes.get(key);
    let pts = dream.routes?.[res.c.route];
    if (!pts || pts.length < 2) return null;
    const closed = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.01;
    let lane = 0;
    if (!closed) {
      const path = (spec.paths || []).find((pp) => pp.points.some((q) => Math.hypot(q[0] - pts[1][0], q[1] - pts[1][1]) < 0.03) && pp.points.some((q) => Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 0.03));
      if (path) pts = path.points;
      const rg = RANGE[res.id];
      if (rg) { const f = pts.filter((q) => q[0] >= rg[0] && q[0] <= rg[1]); if (f.length >= 2) pts = f; }
      lane = clamp((path?.width ?? 3) / 2 - 0.78, 0.55, 1.15);
    }
    const r = buildLoop(pts, lane, closed, groundZ);
    // viewpoints: where open water lies a few metres to the walker's right
    let last = -40;
    for (let i = 0; i < r.n; i++) {
      const d = i * STEP;
      if (d - last < 38 || d > r.total - 6) continue;
      const rx = r.ty[i], ry = -r.tx[i];
      if (sampler.isWater(r.x[i] + rx * 7, r.y[i] + ry * 7, 0) && !sampler.isWater(r.x[i] + rx * 1.2, r.y[i] + ry * 1.2, 0.3)) { r.stops.push({ d, fx: rx, fy: ry, dur: 9, kind: 'view' }); last = d; }
    }
    routes.set(key, r);
    return r;
  };
  const addStopAt = (r, x, y, tx, ty, dur, kind) => {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < r.n; i++) { const dd = (r.x[i] - x) ** 2 + (r.y[i] - y) ** 2; if (dd < bd) { bd = dd; bi = i; } }
    const fx = tx - r.x[bi], fy = ty - r.y[bi], l = Math.hypot(fx, fy) || 1;
    r.stops.push({ d: bi * STEP, fx: fx / l, fy: fy / l, dur, kind });
    r.stops.sort((a, b) => a.d - b.d);
  };
  const vr = dream.vrindavan || {};
  const spots = {};
  {
    spots.cafe = cafe.seat;
    spots.host = { x: -28.8, y: -10.98, yaw: Math.PI };
    spots.host.z = groundZ(spots.host.x, spots.host.y, null) + 0.03;
    const md = vr.mandir || {};
    const ps = md.aartiSpot || [182, 88];
    const pz = probe(ps[0], ps[1], land(ps[0], ps[1]) + 2.6, land(ps[0], ps[1]) - 0.5) ?? ((vr.z ?? land(ps[0], ps[1])) + (md.jagatiH ?? 0));
    spots.pujari = { x: ps[0], y: ps[1], z: pz + 0.01, yaw: md.faces === 'west' || !md.faces ? Math.PI / 2 : 0 };
    const tp = (spec.paths || []).find((pp) => pp.id === 'west-loop-connector');
    let gx = -144.4, gy = 14, gyaw = -Math.PI / 2;
    if (tp) {
      const i = Math.floor(tp.points.length * 0.45), a = tp.points[i], b = tp.points[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, sgn = dy / l > 0 ? 1 : -1, off = (tp.width || 3) / 2 + 2.7;
      gx = a[0] + (dy / l) * off * sgn; gy = a[1] - (dx / l) * off * sgn;
      gyaw = Math.atan2(-(dy / l) * sgn, -(dx / l) * sgn);
    }
    spots.garden = { x: gx, y: gy, z: land(gx, gy), yaw: gyaw };
  }
  for (const res of R) {
    const c = res.c;
    if (res.neel) {
      const st = c.activity === 'dining' ? neelChairs.find((q) => q.table === c.table && q.chair === c.chair) : neelStaffSpot(neel, c);
      if (!st) { res.kind = 'idle'; res.x = neel.center[0]; res.y = neel.center[1]; res.z = neel.floorZ; continue; }
      res.kind = c.activity === 'dining' ? 'cafe' : 'host';
      res.spot = c.activity === 'dining' ? { ...st, z: st.z + 0.005 } : st;
      res.x = st.x; res.y = st.y; res.z = res.spot.z; res.yaw = st.yaw;
      continue;
    }
    if (c.id === 'pujari' || c.id === 'host' || c.activity === 'cafe' || c.activity === 'gardening') {
      res.kind = c.id === 'pujari' ? 'pujari' : c.id === 'host' ? 'host' : c.activity === 'cafe' ? 'cafe' : 'garden';
      const s = spots[res.kind];
      res.x = s.x; res.y = s.y; res.z = s.z; res.yaw = s.yaw; res.spot = s;
      continue;
    }
    res.route = routeFor(res);
    if (!res.route) { res.kind = 'idle'; res.x = 0; res.y = -18; res.z = land(0, -18); continue; }
    res.speed = (c.pace || 1) * 0.86;
    res.d = (res.route.total * ((R.indexOf(res) * 0.37) % 1));
    if (c.companion && byId.get(c.companion) && byId.get(c.companion).lead === null && byId.get(c.companion).mate === null) {
      const mate = byId.get(c.companion);
      res.mate = mate; mate.mate = res; mate.lead = res; res.side = 0.34; mate.side = -0.34;
    }
  }
  for (const res of R) {
    const gd = res.c.guardian && byId.get(res.c.guardian);
    if (!gd || !gd.route) continue;
    res.kind = 'walk'; res.lead = gd; gd.kid = res; res.side = gd.side + (gd.side < 0 ? -0.37 : 0.37); res.along = 0; gd.hh = 0; res.alongV = 0; res.skipW = 0; res.hh = 0;
  }
  for (const res of R) if (res.lead) { res.route = res.lead.route; res.d = res.lead.d; res.speed = res.lead.speed; }
  {
    const meera = R.find((r) => r.c.activity === 'temple_visit');
    const sanct = vr.mandir?.garbhagriha?.center || [194.6, 88];
    if (meera?.route) { meera.route.stops.length = 0; addStopAt(meera.route, sanct[0] - 40, sanct[1], sanct[0], sanct[1], 8, 'pranam'); }
    const lin = R.find((r) => r.c.activity === 'photography');
    if (lin?.route) { const r = lin.route; r.stops.length = 0; for (let k = 0; k < 3; k++) { const i = Math.floor(((k + 0.3) / 3) * r.n); addStopAt(r, r.x[i], r.y[i], r.x[i] + r.ty[i] * 4 + (k === 1 ? -9 : 0), r.y[i] - 30, 7, 'view'); } }
    const kc = vr.kund?.center;
    for (const res of R) if (res.c.route === 'kund-circuit' && res.route && kc && !res.route.stops.length) { const r = res.route; for (const f of [0.12, 0.62]) { const i = Math.floor(f * r.n); addStopAt(r, r.x[i], r.y[i], kc[0], kc[1], 10, 'view'); } }
  }
  for (const res of R) if (res.route) { const s = res.route.stops; res.stopI = s.findIndex((q) => q.d > (res.d % res.route.total) + 1); if (res.stopI < 0) res.stopI = 0; }
  const anchors = { pujari: [spots.pujari.x, spots.pujari.y, spots.pujari.z], cafeHost: [spots.host.x, spots.host.y, spots.host.z] };

  // ---- greeting ----------------------------------------------------------------------------------------------------
  const GESTURE = { indian: 'namaste', east_asian: 'bow', american: 'wave', swiss_european: 'wave' };
  function greet(res) {
    if (res.greetT >= 0) return;
    res.greetT = 0;
    const p = city.playerPlanPos?.();
    res.greetYaw = p ? Math.atan2(-(p[0] - res.x), p[1] - res.y) : res.yaw;
    viewer.onStatus?.(`${res.name} · ${res.look.line}`);
    city.emit('greet', { id: res.id, name: res.name });
  }
  const interactables = R.map((res) => ({
    id: `greet-${res.id}`, pos: res.pos, radius: 2.6, priority: 0.2, label: `Say namaste to ${res.first}`,
    enabled: () => res.visible && res.greetT < 0, onUse: () => greet(res),
  }));

  // ---- per-frame ---------------------------------------------------------------------------------------------------
  const frustum = new THREE.Frustum();
  const _pm = new THREE.Matrix4();
  const _sph = new THREE.Sphere(new THREE.Vector3(), 2.2);
  const Q_ID = new THREE.Quaternion();
  const _yawQ = new THREE.Quaternion(), _hq = new THREE.Quaternion();
  const AX_Y = new THREE.Vector3(0, 1, 0), _um = new THREE.Matrix4(), _us = new THREE.Vector3(), _um0 = new THREE.Matrix4().makeScale(0, 0, 0);
  const air = new CastAir();
  let umbrellas = null;            // guest places in the city's one umbrella batch (lake-city/life.js)
  const NAMASTE_Q = new THREE.Quaternion().setFromAxisAngle(AXIS_X, Math.PI - 0.28);
  const player = { x: 0, y: 0, speed: 0 };
  let hasPlayer = false, lastPX = 0, lastPY = 0, hadPlayer = false, frame = 0, nVisible = 0, nAnimated = 0, prewarm = false;
  // the café's guests are shown with the café's own detail layer (see ./restaurant.js)
  const neelShown = () => city?.modules?.restaurant?.detailVisible?.() ?? true;
  const poseOpts = { mode: 'walk', phase: 0, walkPhase: 0, moveBlend: 0, curSpeed: 0, headYaw: 0, headPitch: 0, bodyYaw: 0, seatH: 0.46 };

  const local = (res, x, y, z) => _tgt.set(x * res.hs * res.bw, y * res.hs, z * res.hs * res.bw).applyMatrix4(res.root.matrixWorld);
  // `inset` moves the prop from the hand's axis towards the palm (a cup sits in the curled fingers, not beside them)
  const placeProp = (res, bone, right, inset = 0) => {
    const hand = res.P.bones[right ? B.HAND_R : B.HAND_L];
    hand.updateWorldMatrix(true, false);
    _v.set(right ? -inset : inset, -PALM_DROP, 0).applyMatrix4(hand.matrixWorld);
    res.rig.worldToLocal(_v);
    bone.position.copy(_v);
    return bone;
  };

  // Deterministic per-resident randomness and a critically damped spring (value, velocity -> _sp), allocation-free.
  const rand = (res) => { res.rs = (Math.imul(res.rs, 1664525) + 1013904223) >>> 0; return res.rs / 4294967296; };
  const _sp = [0, 0];
  const spring = (x, v, to, w, dt) => {
    const h = Math.min(dt, 0.1);
    v += (w * w * (to - x) - 2 * w * v) * h;
    _sp[0] = x + v * h; _sp[1] = v;
  };
  // How each resident stands when there is nothing to do with the hands: 1 = hands loosely folded in front,
  // 2 = hands behind the back, 0 = arms at the sides.
  const feetOpts = { size: 1, lift: 1, hop: 0, stand: undefined };
  const HABIT = { 'res-13': 1, 'res-07': 1, 'res-03': 1, 'res-01': 1, 'res-14': 2, 'res-08': 2, 'res-06': 2, pujari: 1 };

  function simWalk(res, dt, rain, time) {
    const r = res.route, L = res.lead;
    if (L) {
      res.d = L.d; res.v = L.v; res.pauseT = L.pauseT; res.face = L.face; res.aw.off = L.aw.off; res.slowN = L.slowN; res.fan = L.fan; res.dodge = L.dodge; res.dodgeT = L.dodgeT;
      if (L.greetT >= 0 && res.greetT < 0) { res.greetT = L.greetT; res.greetYaw = L.greetYaw; }
    } else {
      // target speed: ease to a halt at the next viewpoint, wait for whoever is in the way
      let vt = res.speed * (rain > 0.4 ? 1.08 : 1) * res.aw.slow * res.slowN;
      const stops = r.stops;
      let nearStop = res.pauseT > 0;
      // (a route with a single stop comes straight back to it: the walker must leave it before it counts again)
      if (res.pauseT > 0) { res.pauseT -= dt; vt = 0; if (res.pauseT <= 0) { res.stopI = (res.stopI + 1) % stops.length; res.face = null; res.skipD = res.d + 3; } }
      else if (stops.length && rain < 0.4 && res.d >= res.skipD) {
        const s = stops[res.stopI];
        const gap = (((s.d - res.d) % r.total) + r.total) % r.total;
        if (gap < 8) vt = Math.min(vt, Math.sqrt(2 * 0.45 * Math.max(0, gap - 0.05)));
        if (gap < 0.12 || gap > r.total - 0.5) { res.pauseT = s.dur; res.face = s; vt = 0; }
        nearStop = gap < 6.5 || res.pauseT > 0;
      }
      if (res.greetT >= 0 || (res.mate && res.mate.greetT >= 0)) vt = 0;
      res.v += clamp(vt - res.v, -1.3 * dt, 0.7 * dt);
      if (res.v < 0.004 && vt === 0) res.v = 0;
      res.d += res.v * dt;
      // A couple opens out along the path over the last few metres to a viewpoint, so they arrive side by side at
      // the parapet rather than in single file, and closes up again as they walk on. It only changes with distance
      // walked: nobody slides into place while standing.
      if (res.mate) { const k = res.v * dt * 0.2; res.fan += clamp((nearStop ? 1 : 0) - res.fan, -k, k); }
    }
    if (res.P.child) {
      // a child keeps near the parent but not in step: drifting ahead and back, a little run to catch up (eased by a
      // spring, so the child accelerates and slows like anyone else)
      // half the time hand in hand alongside the parent, half the time free to wander ahead and back
      const free = smooth(-0.2, 0.3, Math.sin(time * 0.083 + res.ph * 0.7));
      const want = free * (0.75 * Math.sin(time * 0.17 + res.ph) + 0.35 * Math.sin(time * 0.41 + res.ph * 2.3)) + (1 - free) * 0.04;
      spring(res.along, res.alongV, want, 0.9, dt); res.along = _sp[0]; res.alongV = _sp[1];
      const sk = free > 0.6 && res.alongV > 0.12 && Math.sin(time * 0.29 + res.ph) > 0.2 ? 1 : 0;
      res.skipW = damp(res.skipW, sk, 3, dt);
    }
    const s = sampleLoop(r, res.d + (L ? -FAN_ALONG : FAN_ALONG) * res.fan + (res.along || 0));
    const off = lerp(res.side, FAN_SIDE, res.fan) + res.aw.off + res.dodge;
    const px = s.x + s.ty * off, py = s.y - s.tx * off;
    let want = Math.atan2(-s.tx, s.ty);
    if (res.greetT >= 0) want = res.greetYaw;
    else if (res.face && res.v < 0.25) {
      want = Math.atan2(-res.face.fx, res.face.fy);
      // talking: each turns a little towards the other
      const m = res.mate;
      if (m && res.chat > 0.01) want += clamp(wrapAng(Math.atan2(-(m.x - px), m.y - py) - want), -0.38, 0.38) * res.chat;
    }
    // stepping round someone: the body turns into the side step rather than crabbing along the lane
    else if (Math.abs(res.dodgeT - res.dodge) > 0.03 && dt > 0) {
      const mx = px - res.x, my = py - res.y;
      if (mx * mx + my * my > 1e-8) want += clamp(wrapAng(Math.atan2(-mx, my) - want), -0.75, 0.75);
    }
    // a child wandering back towards the parent turns round and walks there (no moonwalking)
    if (res.P.child && dt > 0 && res.greetT < 0) {
      const mx = px - res.x, my = py - res.y;
      if (mx * mx + my * my > (0.25 * dt) ** 2) want = Math.atan2(-mx, my);
    }
    const dy = wrapAng(want - res.yaw);
    res.turnAhead = damp(res.turnAhead || 0, clamp(dy, -0.6, 0.6), 5, dt);   // the eyes lead a turn
    const turn = clamp(dy * 3.2, -1.7, 1.7) * (res.v > 0.2 ? 1.6 : 1);
    res.yaw += clamp(turn * dt, -Math.abs(dy), Math.abs(dy));
    const moved = dt > 0 ? Math.hypot(px - res.x, py - res.y) : 0;
    // (an easy stroll, near a hundred steps a minute at 0.9 m/s; the feet are held to the ground by ../lake-city/people-gait.js)
    const stride = (res.P.isSkirted ? 0.92 : res.P.isBoy ? 0.98 : 1.05) * res.hs * (res.P.child ? CHILD.a : 1);
    // The kit scales the leg swing by the move blend, so the step a figure really takes is stride * blend. The blend
    // follows sqrt(speed) (people slow by shortening AND slowing their steps) and the gait advances by the distance
    // covered over that real step length: the planted foot stays where it landed at any speed, not only at cruise.
    // A turn on the spot takes small steps.
    const shuffle = res.v < 0.2 ? Math.min(0.3, Math.abs(turn) * 0.22) : 0;
    const vAct = dt > 0 ? Math.min(1.6, moved / dt) : 0;
    // (the 50s-60s couples take a shorter step for their pace: a higher cadence of smaller strides)
    res.mb = damp(res.mb, Math.max(Math.sqrt(Math.min(1, Math.max(res.v, vAct * 0.999) / Math.max(0.35, res.speed))) * (res.look.senior ? 0.84 : 1), shuffle), 8, dt);
    if (moved < 0.5) res.phase += ((moved / Math.max(0.3, res.mb) + shuffle * dt * 0.5) / stride) * Math.PI * 2;
    res.lean = damp(res.lean, clamp(-turn * res.v * 0.05, -0.06, 0.06), 4, dt);
    res.x = px; res.y = py; res.z = s.z;
    res.tx = s.tx; res.ty = s.ty;
    void time;
  }

  const dryLand = (cx, cy) => !sampler.isWater(cx, cy, 0.4);
  function avoid(res, dt) {
    // the player: step aside and slow (the city's npc-awareness conventions); everyone else: wait politely for
    // whoever is walking ahead, and walk round whoever is simply standing there
    if (res.lead) return;
    const tx = res.tx || 1, ty = res.ty || 0;
    yieldToPlayer(res.aw, res.x - ty * (res.aw.off + res.dodge), res.y + tx * (res.aw.off + res.dodge), tx, ty, hasPlayer ? player : null, dt, dryLand);
    let slow = 1, bAcross = 0, bStill = false, nearStill = false;
    const fx = -Math.sin(res.yaw), fy = Math.cos(res.yaw);
    const ghost = res.ghostT > 0;
    for (let j = 0; j < R.length; j++) {
      const o = R[j];
      if (o === res || o === res.mate || !o.visible) continue;
      const dx = o.x - res.x, dy = o.y - res.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) continue;
      const along = dx * fx + dy * fy, across = dx * fy - dy * fx;
      const still = o.kind !== 'walk' || o.v < 0.12;
      if (still && along > -1.6 && along < 3 && Math.abs(across) < 1.9) nearStill = true;
      if (along > 0.25 && along < 2.4 && Math.abs(across) < 0.62 && (o.v < res.v + 0.05 || o.kind !== 'walk')) {
        const sl = smooth(0.9, 2.4, along);
        if (sl < slow) { slow = sl; bAcross = across; bStill = still; }
      }
    }
    const others = lc.life?.residents;
    if (others) for (let j = 0; j < others.length; j++) {
      const o = others[j], dx = o.px - res.x, dy = o.py - res.y;
      if (!(Math.abs(dx) < 3 && Math.abs(dy) < 3)) continue;
      const along = dx * fx + dy * fy, across = dx * fy - dy * fx;
      const still = !(o.curSpeed > 0.12);
      if (still && along > -1.6 && along < 3 && Math.abs(across) < 1.9) nearStill = true;
      if (along > 0.25 && along < 2.2 && Math.abs(across) < 0.6) {
        const sl = smooth(0.9, 2.2, along);
        if (sl < slow) { slow = sl; bAcross = across; bStill = still; }
      }
    }
    // Someone standing in the lane is not waited for: after a moment the walker steps round them (to the side that
    // is dry land), and comes back to the lane once past. With no room either side the walker squeezes by.
    if (slow < 0.4 && bStill && res.pauseT <= 0) res.waitT += dt; else res.waitT = Math.max(0, res.waitT - dt * 2);
    if (res.waitT > 1.1 && res.dodgeT === 0) {
      const want = bAcross > 0 ? -1 : 1;
      res.dodgeT = dryLand(res.x + ty * want * 1.15, res.y - tx * want * 1.15) ? want * 0.95 : dryLand(res.x - ty * want * 1.15, res.y + tx * want * 1.15) ? -want * 0.95 : 0;
      res.dodgeHold = 2.5;
    }
    if (res.waitT > 5) { res.ghostT = 5; res.waitT = 0; }
    if (res.ghostT > 0) res.ghostT -= dt;
    if (res.dodgeT !== 0) {
      if (nearStill) res.dodgeHold = 1.6; else res.dodgeHold -= dt;
      if (res.dodgeHold <= 0) res.dodgeT = 0;
    }
    // the side step is walked, not slid: it only advances with the distance covered
    const kd = Math.max(0.15, res.v) * dt * 1.2;
    res.dodge += clamp(res.dodgeT - res.dodge, -kd, kd);
    if (ghost) slow = Math.max(slow, 0.7);
    // while stepping round, keep moving
    if (res.dodgeT !== 0 && Math.abs(res.dodge) < Math.abs(res.dodgeT) - 0.05) slow = Math.max(slow, 0.3);
    // a vehicle coming quickly: keep to the edge and let it by
    if (hasPlayer && player.speed > 3) { const d = Math.hypot(player.x - res.x, player.y - res.y); if (d < 9) slow = Math.min(slow, 0.45 + 0.55 * smooth(3, 9, d)); }
    res.slowN = damp(res.slowN, slow, 4, dt);
  }

  function pose(res, dt, time, rain) {
    const P = res.P, b = P.bones, k = res.kind;
    const gT = res.greetT;
    const gW = gT >= 0 ? smooth(0, 0.7, gT) * (1 - smooth(3.0, 3.8, gT)) : 0;
    const seated = k === 'cafe';
    const sw = seated ? 0 : 1 - res.mb;           // how much of the figure is simply standing

    // ---- small life: every change below is a target eased by a spring, so nothing starts or stops abruptly --------
    res.wsTimer -= dt;
    if (res.wsTimer <= 0) { res.wsT = -res.wsT; res.wsTimer = 3.5 + rand(res) * 6; }
    spring(res.ws, res.wsV, res.wsT, 2.2, dt); res.ws = _sp[0]; res.wsV = _sp[1];
    res.tiltTimer -= dt;
    if (res.tiltTimer <= 0) { const q = rand(res); res.tiltT = q < 0.45 ? 0 : (q < 0.72 ? 1 : -1) * (0.04 + rand(res) * 0.05); res.tiltTimer = 3.5 + rand(res) * 6; }
    spring(res.tilt, res.tiltV, res.tiltT, 2.6, dt); res.tilt = _sp[0]; res.tiltV = _sp[1];
    let lift = 0, tip = 0;
    let nod = 0;
    if (seated) {
      // (first timers drawn per diner, so the café's guests never lift their cups or nod together)
      if (res.sipTimer < 0 && res.sipAge > 98) { res.sipTimer = 1 + rand(res) * 9; res.nodTimer = 3 + rand(res) * 8; res.glanceTimer = rand(res) * 3; res.sipAge = 98; }
      // a sip now and then (or the cup simply held a while), with pauses of several seconds between
      res.sipTimer -= dt;
      if (res.sipTimer <= 0 && res.sipAge >= res.sipDur) {
        res.sipKind = rand(res) < 0.28 ? 1 : 0;
        res.sipDur = res.sipKind ? 5.5 + rand(res) * 3 : 3.6 + rand(res) * 0.9;
        res.sipAge = 0; res.sipTimer = res.sipDur + 4 + rand(res) * 9;
      }
      if (res.sipAge < res.sipDur) {
        res.sipAge += dt;
        const u = Math.min(1, res.sipAge / res.sipDur);
        if (res.sipKind) lift = 0.52 * smooth(0, 0.2, u) * (1 - smooth(0.8, 1, u));
        else { lift = smooth(0, 0.3, u) * (1 - smooth(0.62, 0.94, u)); tip = smooth(0.3, 0.4, u) * (1 - smooth(0.5, 0.6, u)); }
      }
      // glances: at the table, across the piazza, back again; the eyes stay on the cup while it is at the lips
      res.glanceTimer -= dt;
      if (res.glanceTimer <= 0) {
        const q = rand(res);
        res.glanceT = q < 0.3 ? 0 : (rand(res) - 0.5) * 1.3;
        res.glancePT = q < 0.3 ? -0.16 : (rand(res) - 0.6) * 0.1;
        res.glanceTimer = 2.2 + rand(res) * 4.5;
      }
      const busy = res.sipKind ? 0 : smooth(0.5, 0.9, lift);
      spring(res.glance, res.glanceV, res.glanceT * (1 - busy), 3.2, dt); res.glance = _sp[0]; res.glanceV = _sp[1];
      spring(res.glanceP, res.glancePV, res.glancePT * (1 - busy), 3.2, dt); res.glanceP = _sp[0]; res.glancePV = _sp[1];
      // a small nod now and then (agreeing with someone, or with a thought), never with the cup at the lips
      res.nodTimer -= dt;
      if (res.nodTimer <= 0) { res.nodTimer = 5 + rand(res) * 11; if (busy < 0.05) res.nodAge = 0; }
      if (res.nodAge < 1.3) { res.nodAge += dt; const u = Math.min(1, res.nodAge / 1.3); nod = Math.sin(u * Math.PI * 4) * 0.06 * Math.sin(u * Math.PI); }
      res.postTimer -= dt;
      if (res.postTimer <= 0) { res.postT = (rand(res) - 0.4) * 0.11; res.postTimer = 7 + rand(res) * 9; }
      spring(res.post, res.postV, res.postT, 1.2, dt); res.post = _sp[0]; res.postV = _sp[1];
    }

    let idle = Math.sin(time * 0.45 + res.ph) * 0.16 * (1 - res.mb * 0.6);
    if (seated) idle = res.glance;
    if (res.mate && k === 'walk') idle += smooth(0.55, 0.9, Math.sin(time * 0.31 + res.ph * 0.5 + (res.lead ? 1.4 : 0))) * (res.side > 0 ? 0.55 : -0.55);
    // Standing together at a viewpoint: they talk. One speaks (a gesture now and then, begun and settled smoothly),
    // the other listens and nods; both look at each other, then back at the view.
    const chatOn = k === 'walk' && res.mate && res.face && res.pauseT > 0.8 && res.v < 0.05 && gT < 0 && res.mate.greetT < 0;
    res.chat = damp(res.chat, chatOn ? 1 : 0, 1.6, dt);
    const cw = res.chat, pairPh = (res.lead || res).ph;
    const turnWave = Math.sin(time * 0.23 + pairPh);
    const speak = cw > 0.001 ? cw * smooth(0.15, 0.6, res.lead ? -turnWave : turnWave) : 0;
    if (cw > 0.001) {
      const m = res.mate, toMate = clamp(wrapAng(Math.atan2(-(m.x - res.x), m.y - res.y) - res.yaw), -1.0, 1.0);
      idle = lerp(idle, toMate * (0.55 + 0.45 * smooth(-0.5, 0.3, Math.sin(time * 0.37 + pairPh + (res.lead ? 2.1 : 0)))), cw);
      res.gTimer -= dt;
      if (res.gTimer <= 0 && res.gAge >= res.gDur) {
        if (speak > 0.5) {
          const q = rand(res);
          if (q < 0.78) { res.gKind = res.has.stick || q < 0.3 ? 1 : q < 0.58 ? 2 : 3; res.gDur = 1.7 + rand(res) * 1.7; res.gAmp = 0.55 + rand(res) * 0.45; res.gAge = 0; }
          res.gTimer = 0.5 + rand(res) * 2.4 + (q < 0.78 ? res.gDur : 0);
        } else if (cw - speak > 0.5) {
          if (rand(res) < 0.6) { res.gKind = 4; res.gDur = 1.1 + rand(res) * 0.5; res.gAmp = 0.6 + rand(res) * 0.4; res.gAge = 0; }
          res.gTimer = 1.6 + rand(res) * 3.5;
        } else res.gTimer = 0.5;
      }
    }
    if (res.gAge < res.gDur) res.gAge += dt;
    const gu = Math.min(1, res.gAge / res.gDur);
    const ge = res.gAge < res.gDur ? smooth(0, 0.3, gu) * (1 - smooth(0.6, 1, gu)) * res.gAmp * cw : 0;
    const geL = res.gKind === 1 || res.gKind === 3 ? ge : 0, geR = res.gKind === 2 || res.gKind === 3 ? ge : 0;

    res.headYaw = lookAtPlayer(res.aw, res.x, res.y, res.yaw, idle, hasPlayer ? player : null, dt);
    if (gT >= 0) res.headYaw = lerp(res.headYaw, clamp(wrapAng(res.greetYaw - res.yaw), -1.0, 1.0), gW);
    else if (k === 'walk') res.headYaw += (res.turnAhead || 0) * 0.7 * (1 - Math.min(1, Math.abs(res.headYaw) * 2));
    const o = poseOpts;
    o.mode = seated ? 'seated' : k === 'host' ? 'vendor' : k === 'pujari' ? 'admire' : k === 'garden' ? 'idle' : 'walk';
    o.phase = res.ph; o.walkPhase = res.phase; o.moveBlend = k === 'walk' ? res.mb : 0; o.curSpeed = res.v; o.headYaw = res.headYaw; o.bodyYaw = res.yaw;
    o.feet = false; o.gazeYaw = gW > 0.05 ? clamp(wrapAng(res.greetYaw - res.yaw), -1.3, 1.3) : res.aw.aim; o.calm = 0;
    o.headPitch = seated ? res.glanceP + nod : 0; o.seatH = res.spot?.seatH ?? 0.46;
    res.root.position.set(res.x, res.z, -res.y);
    res.root.rotation.set(0, res.yaw, res.lean);
    stepPersonPose(P, dt, time, o);
    if (P.child) {
      // the kit poses an adult pelvis: carry its motion over to the child's shorter legs
      b[B.HIPS].position.y = childY(REST_HIP_Y) + (b[B.HIPS].position.y - REST_HIP_Y) * CHILD.a;
      b[B.HIPS].position.x *= CHILD.d;
      // a skip: a hop on each step (feetOpts, below), the arms swinging wider
      if (res.skipW > 0.01) {
        const sL = Math.sin(res.phase), w = res.skipW * res.mb;
        b[B.UARM_L].rotation.x -= w * 0.3 * sL; b[B.UARM_R].rotation.x += w * 0.3 * sL;
      }
    }
    res.u.uSway.value.set(time, 0.005 + 0.011 * res.mb + rain * 0.004, 0.022 * res.mb, res.ph);

    // breathing that reaches the shoulders (the kit moves the spine only); the arms hang, so they do not rise with them
    {
      const br = Math.sin(time * 1.55 + res.ph) * 0.013 * (seated ? 1 : 0.45 + 0.55 * sw);
      b[B.CLAV_L].rotation.z -= br; b[B.CLAV_R].rotation.z += br;
      b[B.UARM_L].rotation.z += br; b[B.UARM_R].rotation.z -= br;
      b[B.SPINE2].rotation.x += br * 0.5;
      b[B.HEAD].rotation.z += res.tilt * (seated ? 1 : sw);
      // the 50s-60s residents carry a slight stoop: upper back rounded forward, the head brought back up level
      if (res.look.senior) { b[B.SPINE2].rotation.x -= 0.075; b[B.NECK].rotation.x += 0.03; b[B.HEAD].rotation.x += 0.04; }
    }
    if (o.moveBlend > 0.01) {
      // a fuller pelvis in the walk: more turn with the striding leg and a clearer drop on the swing side, the
      // shoulders turning against it, the head kept level and looking ahead
      const sL = Math.sin(res.phase), cL = Math.cos(res.phase), mb = o.moveBlend;
      b[B.HIPS].rotation.y -= sL * 0.035 * mb; b[B.HIPS].rotation.z += cL * 0.014 * mb;
      b[B.SPINE1].rotation.y += sL * 0.035 * mb; b[B.SPINE2].rotation.y += sL * 0.04 * mb;
      b[B.SPINE2].rotation.z -= cL * 0.012 * mb; b[B.NECK].rotation.y -= sL * 0.05 * mb; b[B.HEAD].rotation.y -= sL * 0.04 * mb;
      // weight in the step: the body carried a little further over each standing leg, the chest settling as the foot
      // takes the load (twice a stride), the forearms trailing the upper arm's swing (mass, not a rigid pendulum)
      const wm = 0.5 + res.mass;
      b[B.HIPS].position.x += cL * 0.008 * wm * mb;
      b[B.SPINE2].rotation.x += Math.max(0, Math.cos(res.phase * 2)) * 0.012 * wm * mb;
      b[B.FARM_L].rotation.x -= Math.max(0, -Math.sin(res.phase - 0.5)) * 0.06 * mb;
      if (!res.has.stick) b[B.FARM_R].rotation.x -= Math.max(0, Math.sin(res.phase - 0.5)) * 0.06 * mb;
    }
    if (sw > 0.01) {
      // Weight on one leg, then the other (ws +1 the left, -1 the right): the pelvis moves over the standing leg and
      // drops on the free side, whose knee gives; the feet stay where they are (standFeet, below).
      const ws = res.ws, hx = -ws * 0.030 * sw, phi = ws * 0.040 * sw;
      b[B.HIPS].position.x += hx; b[B.HIPS].rotation.z -= phi;
      b[B.SPINE].rotation.z += phi * 0.7; b[B.SPINE2].rotation.z += phi * 0.45; b[B.HEAD].rotation.z -= phi * 0.2;
      // arms hang close to the body (the kit splays them for the walking swing)
      b[B.UARM_L].rotation.z += (0.06 - 0.04 * res.mass) * sw; b[B.UARM_R].rotation.z -= (0.06 - 0.04 * res.mass) * sw;
      b[B.FARM_L].rotation.z += 0.03 * sw; b[B.FARM_R].rotation.z -= 0.03 * sw;
    }
    if (k === 'walk' && res.mb > 0.01) {
      // a freer arm swing for the pace (smaller for the older couples), reaching a little further forward than back
      const sL = Math.sin(res.phase), ex = (res.look.senior ? -0.05 : 0.04) * res.mb, fw = 0.015 * res.mb;
      // the kit splays the arms for the swing; real arms pass close by the hips, the hand near the thigh
      b[B.UARM_L].rotation.z += (0.04 - 0.05 * res.mass) * res.mb; b[B.UARM_R].rotation.z -= (0.04 - 0.05 * res.mass) * res.mb;
      b[B.FARM_L].rotation.z += 0.03 * res.mb; b[B.FARM_R].rotation.z -= 0.03 * res.mb;
      b[B.UARM_L].rotation.x += -sL * ex + fw; b[B.FARM_L].rotation.x -= (0.05 + Math.max(0, -sL) * 0.1) * res.mb;
      if (!res.has.stick) { b[B.UARM_R].rotation.x += sL * ex + fw; b[B.FARM_R].rotation.x -= (0.05 + Math.max(0, sL) * 0.1) * res.mb; }
    }
    if (seated) {
      // posture: a slow lean in to the table and back, the shoulders following the head
      b[B.SPINE].rotation.x -= res.post; b[B.SPINE1].rotation.x -= res.post * 0.5;
      b[B.SPINE2].rotation.y += res.glance * 0.12; b[B.SPINE1].rotation.z += res.tilt * 0.3;
    }
    if (ge > 0) {
      const beat = Math.sin(res.gAge * 5.2);
      if (res.gKind === 4) b[B.HEAD].rotation.x -= ge * 0.075 * (0.55 + 0.45 * Math.sin(res.gAge * 8.5 - 1.2));
      else {
        b[B.HEAD].rotation.x -= ge * 0.02 * beat;
        // (the elbow stays by the side; the forearm comes up and the open hand turns a little to the listener)
        if (geL > 0) { b[B.UARM_L].rotation.x += geL * 0.12; b[B.UARM_L].rotation.z += geL * 0.03; b[B.FARM_L].rotation.x += geL * (0.85 + 0.08 * beat); }
        if (geR > 0) { b[B.UARM_R].rotation.x += geR * 0.12; b[B.UARM_R].rotation.z -= geR * 0.03; b[B.FARM_R].rotation.x += geR * (0.85 - 0.08 * beat); }
      }
    }

    const pranam = k === 'walk' && res.face?.kind === 'pranam' && res.v < 0.05 ? smooth(0, 1, res.face.dur - res.pauseT) * smooth(0, 1, res.pauseT) : 0;
    const gest = GESTURE[res.c.heritage] || 'wave';
    const namW = Math.max(pranam, gest === 'namaste' ? gW : 0), waveW = gest === 'wave' ? gW : 0, bowW = gest === 'bow' ? gW : 0;
    // hands: relaxed unless they hold something
    const holdsR = seated || res.has.stick || k === 'garden';
    // (walking hands close a little with the pace; folded hands close round each other)
    const hc = Math.max(res.mb * 0.45, res.hold * 0.9);
    relaxHand(b, false, Math.max(namW, geL * 0.45), seated ? 0.05 : hc);
    if (holdsR) curlHand(b, true, lerp(0.7, -0.2, Math.max(namW, waveW)));
    else relaxHand(b, true, Math.max(namW, waveW, geR * 0.45), hc);
    const bow = namW * 0.1 + bowW * 0.2 + waveW * 0.03;
    if (bow > 0) { b[B.SPINE].rotation.x -= bow * 0.5; b[B.SPINE1].rotation.x -= bow * 0.5; b[B.HEAD].rotation.x -= bow * 0.6 + bowW * 0.08; }
    if (bowW > 0) { b[B.UARM_R].rotation.x += bowW * 0.1; b[B.UARM_L].rotation.x += bowW * 0.1; }
    // standing with nothing to do: hands folded in front, or behind the back (eased in once the feet have settled)
    const habit = HABIT[res.id] || 0;
    const holdOn = habit && !res.kid && !seated && !res.has.stick && res.mb < 0.06 && gT < 0 && pranam === 0 && (res.pauseT > 0.6 || k === 'idle' || k === 'pujari');
    spring(res.hold, res.holdV, holdOn ? 1 : 0, 2.4, dt); res.hold = clamp(_sp[0], 0, 1); res.holdV = _sp[1];
    // hand in hand: parent and child, when walking close side by side
    const pal = res.kid || (P.child ? res.lead : null);
    if (pal) {
      const dxp = pal.x - res.x, dyp = pal.y - res.y, dd = Math.hypot(dxp, dyp);
      const on = k === 'walk' && pal.kind === 'walk' && dd < 0.5 && gT < 0 && pranam === 0 && !res.has.stick && (pal.skipW || 0) < 0.3 && (res.skipW || 0) < 0.3 ? 1 : 0;
      res.hh = damp(res.hh || 0, on, 3.5, dt);
    }
    if (!seated) {
      const w = P.child ? (res.skipW || 0) * res.mb : 0; feetOpts.size = P.child ? CHILD.a : 1; feetOpts.lift = 1 + 1.4 * w; feetOpts.hop = w * 0.045 * Math.abs(Math.sin(res.phase));
      standFeet(P, dt, res.phase, o.moveBlend, res.yaw, feetOpts);
    }
    const air = res.air, um = air ? air.umb : 0;
    const needIK = um > 0.01 || namW > 0 || waveW > 0 || seated || k === 'garden' || res.has.stick || res.hold > 0.002 || (pal && res.hh > 0.01);
    if (!needIK) return;
    res.root.updateMatrixWorld(true);
    _yawQ.setFromAxisAngle(AX_Y, res.yaw);
    const sh = seated ? (o.seatH + 0.098 * res.hs) / res.hs - REST_HIP_Y : 0;       // shoulder drop when seated (rig units)
    if (res.hh > 0.01 && pal) {
      const right = (pal.x - res.x) * Math.cos(res.yaw) + (pal.y - res.y) * Math.sin(res.yaw) > 0;
      const fx = -Math.sin(res.yaw) * 0.06, fy = Math.cos(res.yaw) * 0.06;
      _tgt.set((res.x + pal.x) * 0.5 + fx, (res.z + pal.z) * 0.5 + 0.75, -((res.y + pal.y) * 0.5 + fy));
      armIK(P, right, _tgt, res.hh * (1 - (right ? Math.max(namW, waveW) : namW)), res.yaw, null, 0.3);
      relaxHand(b, right, 0, 0.55 * res.hh);
    }
    if (res.hold > 0.002) {
      const hl = res.hold * (1 - geL) * (1 - namW), hr = res.hold * (1 - geR) * (1 - Math.max(namW, waveW));
      if (habit === 1) {
        // one hand loosely over the other in front (the left underneath, the right laid across its back)
        local(res, -0.035, 0.975, -0.15); armIK(P, false, _tgt, hl, res.yaw, null, 0.45);
        local(res, 0.0, 0.995, -0.19); armIK(P, true, _tgt, hr, res.yaw, null, 0.45);
      } else {
        // behind the back: the right hand holds the left wrist
        local(res, -0.03, 0.965, 0.13); armIK(P, false, _tgt, hl, res.yaw, null, 0.5);
        local(res, 0.005, 0.995, 0.165); armIK(P, true, _tgt, hr, res.yaw, null, 0.5);
      }
    }
    if (um > 0.01) {
      // rain: the shaft held upright in front of the shoulder, elbow bent, the canopy leaning over the head and a little into the wind
      const rt = air.right, side = rt ? 1 : -1, lift1 = P.child ? childY(1.17) / 1.17 : 1;
      local(res, side * 0.15, (1.17 + Math.sin(res.phase * 2) * 0.008 * res.mb) * lift1, -0.23);
      _hq.copy(_yawQ).multiply(rt ? SHAFT_Q_R : SHAFT_Q_L);
      armIK(P, rt, _tgt, um * (1 - (rt ? Math.max(namW, waveW) : namW) * 0.6), res.yaw, _hq, 0.35);
      curlHand(b, rt, 0.8 * um);
      const m = umbrellas.mesh, hand = b[rt ? B.HAND_R : B.HAND_L];
      hand.updateWorldMatrix(true, false);
      _v.set(rt ? -0.024 : 0.024, -PALM_DROP - 0.012, 0).applyMatrix4(hand.matrixWorld);
      local(res, (res.mate || res.kid || P.child ? 0.13 : 0.03) * side, 2.12 * lift1, -0.05);      // (side by side: the canopies lean apart)
      _tgt.x -= air.dx * 0.07 * air.g; _tgt.z -= air.dz * 0.07 * air.g;
      _tgt.sub(_v).normalize();
      _hq.setFromUnitVectors(AX_Y, _tgt).multiply(_yawQ);
      m.setMatrixAt(umbrellas.base + res.umbI, _um.compose(_v, _hq, _us.setScalar(res.hs * (P.child ? 0.8 : 1) * (0.25 + 0.75 * um))));
      res.umbShown = true; umbrellas.dirty = true;
    }
    if (seated) {
      // the cup rests on the table between sips
      const tableY = (res.spot.tableZ - res.z) / res.hs + 0.05;
      const hy = 1.585 + sh;
      local(res, lerp(0.19, -0.05, lift), lerp(tableY, hy - 0.1, lift), lerp(-0.3, -0.14, lift));
      armIK(P, true, _tgt, 1 - Math.max(namW, waveW), res.yaw, null, 0.5);
      // between sips the hand stands beside the cup, palm in and fingers round it; it lets go of that as the cup lifts
      const rest = (1 - smooth(0, 0.35, lift)) * (1 - Math.max(namW, waveW));
      if (rest > 0.001) {
        const hand = b[B.HAND_R];
        hand.parent.getWorldQuaternion(_qp).invert();
        _hq.copy(_yawQ).multiply(CUP_Q);
        hand.quaternion.slerp(_qp.multiply(_hq), rest);
        // and the thumb settles in along the index finger against the cup (the mesh's own thumb stands out from the
        // palm, so easing the grip's rotation to zero left it sticking up stiffly)
        const th = b[B.THUMB_R];
        th.rotation.set(lerp(th.rotation.x, -0.26, rest), lerp(th.rotation.y, -0.36, rest), lerp(th.rotation.z, 0.08, rest));
      }
      local(res, -0.13 + res.post * 0.4 + res.glance * 0.02, tableY - 0.026, -0.25 - res.post * 0.25);
      _hq.copy(_yawQ).multiply(TABLE_Q_L);
      armIK(P, false, _tgt, 1 - namW, res.yaw, _hq, 0.4);
      // the thumb lies along the index finger on the table top (its relaxed hanging angle would stand it up)
      if (namW < 0.5) b[B.THUMB_L].rotation.set(0, -0.5, 0);
      b[B.HEAD].rotation.x += tip * 0.13 - (lift - tip) * 0.05;
      const cup = placeProp(res, b[XB.PROP_R], true, 0.03);
      cup.rotation.set(-tip * 0.5, 0, 0);
      cup.scale.setScalar(1 - Math.max(namW, waveW) > 0.5 ? 1 : 0);
      if (res.has.cafeSet) { const a = b[XB.ANCHOR]; a.position.set(0, 0, 0); a.scale.set(1 / (res.hs * res.bw), 1 / res.hs, 1 / (res.hs * res.bw)); }
    } else if (k === 'garden') {
      const cyc = (time * 0.05 + 0.1) % 1;
      const pour = smooth(0.05, 0.14, cyc) * (1 - smooth(0.5, 0.6, cyc)) * (rain > 0.4 ? 0 : 1);
      const tend = smooth(0.66, 0.74, cyc) * (1 - smooth(0.9, 0.97, cyc));
      const leanF = pour * 0.1 + tend * 0.3;
      b[B.SPINE].rotation.x -= leanF * 0.5; b[B.SPINE1].rotation.x -= leanF * 0.4; b[B.HEAD].rotation.x -= 0.12 + leanF * 0.3;
      res.root.updateMatrixWorld(true);
      const sweep = Math.sin(time * 0.5) * 0.14;
      local(res, lerp(0.24, 0.2 + sweep, pour), lerp(0.9, 1.02, pour) - tend * 0.1, lerp(-0.1, -0.36, pour) - tend * 0.3);
      armIK(P, true, _tgt, Math.max(pour, tend, 0.6) * (1 - waveW), res.yaw);
      local(res, -0.16 + Math.sin(time * 0.9) * 0.05, 0.86, -0.5);
      armIK(P, false, _tgt, tend, res.yaw);
      const can = placeProp(res, b[XB.PROP_R], true);
      can.rotation.set(-pour * 0.62, 0, 0);
      can.scale.setScalar(waveW > 0.3 || tend > 0.5 ? 0 : 1);
      const a = b[XB.ANCHOR];
      a.position.set(0, 0, -0.74 / (res.hs * res.bw));
      a.scale.set(1 / (res.hs * res.bw), 1 / res.hs, 1 / (res.hs * res.bw));
    }
    if (namW > 0) {
      _hq.copy(_yawQ).multiply(NAMASTE_Q);
      local(res, -0.03, 1.235 + sh, -0.2); armIK(P, false, _tgt, namW, res.yaw, _hq, 0.55);
      local(res, 0.03, 1.235 + sh, -0.2); armIK(P, true, _tgt, namW, res.yaw, _hq, 0.55);
    }
    if (waveW > 0) {
      // a small raised-hand wave: forearm up, the hand simply continues the forearm and sways from the elbow
      local(res, 0.37 + Math.sin(gT * 6.5) * 0.05 * waveW, 1.63 + sh, -0.1); armIK(P, true, _tgt, waveW, res.yaw, null, 0.6);
      b[B.HAND_R].quaternion.slerp(Q_ID, waveW);
    }
    if (res.has.stick) {
      // the cane keeps its tip on the ground: aimed at a point that advances with the opposite foot
      const hold = 1 - namW;
      b[B.UARM_R].rotation.x += 0.12 * hold; b[B.FARM_R].rotation.x += 0.22 * hold;
      const st = placeProp(res, b[XB.PROP_R], true);
      const h = st.position.y;
      const swg = Math.sin(res.phase + Math.PI) * 0.2 * res.mb;
      st.rotation.set(-swg + 0.05, 0, 0.04);
      st.scale.set(1, Math.max(0.2, h / (Math.cos(swg) * 1.0)), 1).multiplyScalar(namW > 0.2 ? 0 : 1);
    }
  }

  function update(dt, time, state) {
    dt = Math.min(0.05, Math.max(0, dt));
    frame++;
    const pp = state.playerPos;
    hasPlayer = Boolean(pp);
    if (pp) {
      const x = pp.x, y = -pp.z;
      if (hadPlayer && dt > 0) player.speed = damp(player.speed, Math.min(14, Math.hypot(x - lastPX, y - lastPY) / dt), 8, dt);
      player.x = x; player.y = y; lastPX = x; lastPY = y;
    } else player.speed = 0;
    hadPlayer = hasPlayer;
    const cam = state.camera, f = state.focus, rain = state.rain || 0;
    frustum.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    nVisible = 0; nAnimated = 0;
    air.begin(R, dt, time, rain, lc.sharedUniforms?.uWindStrength?.value);
    if (!umbrellas && lc.life?.umbrellas) { umbrellas = lc.life.umbrellas; let n = 0; for (const r of R) if (r.kind === 'walk' && n < umbrellas.guests) r.umbI = n++; }
    const umbOpen = umbrellas ? smooth(0.08, 0.36, rain) : 0;
    for (let i = 0; i < R.length; i++) {
      const res = R[i];
      const ref = res.lead || res;
      const dist = Math.hypot(ref.x - f.x, ref.y + f.z);
      const vis = prewarm || (dist < (res.visible ? 122 : 114) * lodK && (!res.neel || neelShown()));
      if (vis !== res.visible) {
        res.visible = vis; res.root.visible = vis;
        if (!vis) for (const g of res.lods) g.dispose();   // out of sight: hand the buffers back; they are sent again on the way in
      }
      if (vis) nVisible++;
      // far residents tick at a quarter rate
      res.acc += dt;
      const near = dist < 70 * lodK;
      if (!near && ((frame + (res.lead ? R.indexOf(res.lead) : i)) & 3) !== 0) continue;
      const sdt = res.acc; res.acc = 0;
      if (res.greetT >= 0) { res.greetT += sdt; if (res.greetT > 4.2) res.greetT = -1; }
      if (res.kind === 'walk') { avoid(res, sdt); simWalk(res, sdt, rain, time); }
      else if (res.greetT >= 0 && (res.kind === 'pujari' || res.kind === 'garden')) res.yaw += clamp(wrapAng(res.greetYaw - res.yaw) * 3, -1.5, 1.5) * sdt * smooth(0, 0.5, res.greetT) * (1 - smooth(2.8, 3.6, res.greetT));
      else if (res.spot && res.kind !== 'cafe') res.yaw += clamp(wrapAng(res.spot.yaw - res.yaw) * 2.5, -1.2, 1.2) * sdt;
      res.pos[0] = res.x; res.pos[1] = res.y; res.pos[2] = res.z;
      const ai = air.step(res, sdt, res.kind === 'cafe' || res.kind === 'host' || res.kind === 'pujari');
      if (res.umbI >= 0) {
        // the free hand: not the one with the cane, not the one holding a child's (or a parent's), the outer one of a pair
        if (ai.umb < 0.01) { const pal = res.kid || (res.P.child ? res.lead : null) || res.mate; ai.right = res.has.stick ? false : pal ? (pal.x - res.x) * Math.cos(res.yaw) + (pal.y - res.y) * Math.sin(res.yaw) < 0 : true; }
        ai.umb = damp(ai.umb, umbOpen, 2.4, sdt); if (ai.umb < 0.01 && umbOpen === 0) ai.umb = 0;
        if (res.umbShown && (!vis || ai.umb < 0.01)) { umbrellas.mesh.setMatrixAt(umbrellas.base + res.umbI, _um0); umbrellas.dirty = true; res.umbShown = false; }
      }
      if (!vis) continue;
      const cd = Math.hypot(res.x - cam.position.x, res.y + cam.position.z, res.z - cam.position.y);
      // detail by distance (with hysteresis); past ~60 m a figure is a few pixels tall and casts no shadow
      const lod = cd > (res.lod > 1 ? 56 : 62) * lodK ? 2 : cd > (res.lod > 0 ? 24 : 28) * lodK ? 1 : 0;
      if (lod !== res.lod) { res.lod = lod; res.mesh.geometry = res.lods[lod]; }
      const shadow = prewarm || cd < (res.shadow ? 66 : 60) * lodK;
      if (shadow !== res.shadow) { res.shadow = shadow; res.mesh.castShadow = shadow; }
      _sph.center.set(res.x, res.z + 1, -res.y);
      // (out of the picture the body goes on without its pose: back in it, the feet start under it, not where they last stood)
      if (!prewarm && !frustum.intersectsSphere(_sph)) { res.root.position.set(res.x, res.z, -res.y); res.P.gait?.reset(); continue; }
      pose(res, sdt, time, rain);
      {
        // how far each joint is bent drives the cloth's compression folds (shader)
        const b = res.P.bones;
        res.u.uBend.value.set(clamp01(b[B.FARM_L].rotation.x / 1.3), clamp01(b[B.FARM_R].rotation.x / 1.3), clamp01(-b[B.SHIN_L].rotation.x / 1.2), clamp01(-b[B.SHIN_R].rotation.x / 1.2));
        res.u.uBendH.value = res.kind === 'cafe' ? 0.8 : 0;
      }
      nAnimated++;
    }
    if (umbrellas?.dirty) { umbrellas.mesh.instanceMatrix.needsUpdate = true; umbrellas.dirty = false; }
    feedContact(cam);
  }

  // Soft contact occlusion under the eight residents nearest the camera (drawn by the city's surface patch,
  // ./real-surfaces.js: no extra draw). Allocation-free: a fixed best-8 list.
  const nearI = new Int32Array(8), nearD = new Float32Array(8);
  function feedContact(cam) {
    const feet = city?.realSurfaces?.feet;
    if (!feet) return;
    let n = 0;
    for (let i = 0; i < R.length; i++) {
      const res = R[i];
      if (!res.visible || res.lod > 1) continue;
      const d = (res.x - cam.position.x) ** 2 + (res.y + cam.position.z) ** 2;
      if (d > 900) continue;
      let k = n < 8 ? n++ : 8;
      if (k === 8) { if (d >= nearD[7]) continue; k = 7; }
      while (k > 0 && nearD[k - 1] > d) { nearD[k] = nearD[k - 1]; nearI[k] = nearI[k - 1]; k--; }
      nearD[k] = d; nearI[k] = i;
    }
    for (let j = 0; j < 8; j++) {
      const o = j * 4;
      if (j >= n) { feet[o + 3] = 0; continue; }
      const res = R[nearI[j]];
      feet[o] = res.x; feet[o + 1] = -res.y; feet[o + 2] = res.z; feet[o + 3] = res.kind === 'cafe' ? 0.28 : 0.34;
    }
  }

  // first pose so nothing is ever seen in the bind pose
  const st0 = { playerPos: null, camera: viewer.camera, focus: new THREE.Vector3(1e6, 0, 0), rain: 0 };
  for (const res of R) {
    if (res.kind === 'walk') { const s = sampleLoop(res.route, res.d); res.x = s.x + s.ty * res.side; res.y = s.y - s.tx * res.side; res.z = s.z; res.yaw = Math.atan2(-s.tx, s.ty); res.tx = s.tx; res.ty = s.ty; }
    pose(res, 0.016, 1, 0);
    res.pos[0] = res.x; res.pos[1] = res.y; res.pos[2] = res.z;
  }
  void st0;
  const list = R.map((r) => r.info);
  let lodK = 1;

  return {
    group,
    interactables,
    anchors,
    residents: () => list,
    greet: (id) => { const r = byId.get(id); if (r) greet(r); return Boolean(r); },
    update,
    // graphics tier: 1 = standard; larger keeps full-detail, shadow-casting residents further out (Ultra)
    setDetailScale(k) { lodK = Math.max(0.5, Math.min(3, Number(k) || 1)); skins.setUltra(lodK > 1.2); },   // (cast-head: Ultra skins)
    setPrewarmVisible(on) {
      prewarm = Boolean(on);
      for (const res of R) {
        if (!on && res.neel && !neelShown()) res.visible = false;   // café figures leave with the café at once (residency)
        res.root.visible = on ? true : res.visible; res.mesh.frustumCulled = !on;
      }
    },
    /** Every figure of the cast that is being drawn, for the character telemetry. */
    people: () => R.filter((r) => r.visible).map((r) => r.P),
    telemetry: () => ({ count: R.length, visible: nVisible, animated: nAnimated, triangles: R.reduce((n, r) => n + (r.visible ? r.lods[r.lod].index.count / 3 : 0), 0), shadowCasters: R.reduce((n, r) => n + (r.visible && r.shadow ? 1 : 0), 0),
      lodTris: R.length ? R[0].lods.map((g) => g.index.count / 3) : [], detailScale: lodK }),
    // lookdev / tests: stand everyone in a row, or pin one resident somewhere
    debug: {
      residents: R,
      lineup(x0, y0, dx = 1.1, yaw = Math.PI) { R.forEach((r, i) => { r.kind = r.kind === 'walk' ? 'idle' : r.kind; r.x = x0 + i * dx; r.y = y0; r.z = land(r.x, r.y); r.yaw = yaw; if (r.spot) r.spot = { ...r.spot, yaw, tableZ: r.z + 0.77 }; }); },
    },
    dispose() {
      for (const res of R) res.skeleton.dispose();
      for (const d of disposables) d.dispose();
      for (const t of ownTextures) t.dispose();
      releaseRealDetail();
      group.removeFromParent();
      R.length = 0; interactables.length = 0;
    },
  };
}

// The figure pipeline (geometry, rig, shading, head shaping), shared with the classically dressed figures of
// Vrindavan and Gokul (./vrindavan-figures.js). Nothing in this file depends on them.
export {
  BONE_REST, CHILD, FigureMesh, FINGERS, LAYER, NECK_Y, SWAY, XB, armIK, buildHands, buildRig, childMap, childY, createCastMaterial,
  curlHand, faceField, faceParams, hairSway, layerCode, relaxHand, rgb, shapeHair,
};
