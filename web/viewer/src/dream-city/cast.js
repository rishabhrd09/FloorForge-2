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
// No material, texture or program is created after buildCast() returns; everything hidden is revealed by
// setPrewarmVisible() so the one program compiles at boot.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { s2t } from '../lake-city/geo.js';
import { AVATAR_META } from '../bungalow-live/avatar-asset.generated.js';
import { B, getSharedPeopleTextures, loadPeopleAssets, stepPersonPose } from '../lake-city/people-kit.js';
import { awarenessState, lookAtPlayer, yieldToPlayer } from '../lake-city/npc-awareness.js';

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

function buildRig() {
  const bones = KIT_BONES.map((b) => { const bone = new THREE.Bone(); bone.name = b.name; return bone; });
  const byName = new Map(KIT_BONES.map((b, i) => [b.name, i]));
  KIT_BONES.forEach((b, i) => {
    if (b.parent === null) { bones[i].position.copy(BONE_REST[i]); return; }
    const pi = byName.get(b.parent);
    bones[i].position.copy(BONE_REST[i]).sub(BONE_REST[pi]);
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
      if (keep && !keep(r, g, b, P[i * 3], P[i * 3 + 1], P[i * 3 + 2])) (drop ||= new Uint8Array(n))[i] = 1;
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

  copySkin(to, from) {
    for (let j = 0; j < 4; j++) { this.si[to * 4 + j] = this.si[from * 4 + j]; this.sw[to * 4 + j] = this.sw[from * 4 + j]; }
  }

  tri(a, b, c) { this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }

  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  // Swept tube along `pts` ([x, y, z]...). radius / skin / sway may be functions of t (0..1 along the path).
  tube(pts, radius, segs, col, layer, skin, { closed = false, sway = 0, caps = true, flat = 1 } = {}) {
    const n = pts.length, rings = [];
    const tan = new THREE.Vector3(), nor = new THREE.Vector3(), bin = new THREE.Vector3(), prevTan = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      tan.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i === 0) {
        nor.set(0, 1, 0);
        if (Math.abs(tan.y) > 0.9) nor.set(1, 0, 0);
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
  shell(range, { inside, cut = null, thick = 0.006, col, layer = LAYER.matte, sway = null, rim = true }) {
    const made = new Map();
    const base = [];            // shell vertex -> [x, y, z] on the garment (for the rim)
    const edges = new Map();
    const P = this.pos, N = this.nrm;
    const emit = (vi, key, x, y, z, skinFrom) => {
      let id = made.get(key);
      if (id !== undefined) return id;
      const nx = N[vi * 3] / 127, ny = N[vi * 3 + 1] / 127, nz = N[vi * 3 + 2] / 127;
      id = this.vert(x + nx * thick, y + ny * thick, z + nz * thick, nx, ny, nz, col, layerCode(layer, sway ? sway(x, y, z) : 0), 0);
      this.copySkin(id, skinFrom);
      this.uv[id * 2] = this.uv[vi * 2]; this.uv[id * 2 + 1] = this.uv[vi * 2 + 1];
      made.set(key, id);
      base[id] = [x, y, z, nx, ny, nz];
      return id;
    };
    const p = [0, 0, 0];
    const i1 = range.i1;
    for (let t = range.i0; t < i1; t += 3) {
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
          if (cut(p, side) === false) { out.length = 0; break; }
          out.push(emit(vi, vi * 4 + (side > 0 ? 1 : 2), p[0], p[1], p[2], anchor));
        }
      }
      if (out.length < 3 || out[0] === out[1] || out[1] === out[2] || out[0] === out[2]) continue;
      this.tri(out[0], out[1], out[2]);
      for (let k = 0; k < 3; k++) {
        const a = out[k], b = out[(k + 1) % 3];
        const key = a < b ? a * 131072 + b : b * 131072 + a;
        const e = edges.get(key);
        if (e) e.n++; else edges.set(key, { a, b, n: 1 });
      }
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
  lodIndex(cell) {
    const rep = new Uint32Array(this.nv);
    const cells = new Map();
    const inv = 1 / cell;
    for (let i = 0; i < this.nv; i++) {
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
      if (this.mask[a * 4 + 2] > 127 && this.mask[a * 4 + 3] < 48) continue;      // eyelashes: gone at a distance
      out.push(a, b, c);
    }
    return out;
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
    return { full: make(this.idx.subarray(0, this.ni)), far: make(this.lodIndex(0.034)), tris: this.ni / 3 };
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
// ---------------------------------------------------------------------------------------------------------------------
function createCastMaterial(u) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#c8a88e', roughness: 0.6, metalness: 0, sheen: 1, sheenRoughness: 0.56, sheenColor: new THREE.Color('#ffffff'),
    specularIntensity: 0.44, side: THREE.DoubleSide, shadowSide: THREE.BackSide,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aMask;
uniform vec4 uSway;
varying vec2 vCUv;
varying vec3 vCMask;
varying vec3 vCPos;
varying float vCLayer;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  float cCode = aMask.a * 255.0;
  float cLayer = floor(cCode / 48.0 + 0.02);
  float cSw = (cCode - cLayer * 48.0) / 47.0;
  vCLayer = cLayer; vCMask = aMask.rgb; vCUv = uv; vCPos = position;
  // loose cloth and long hair: a slow two-axis sway plus a trailing lean when the body moves (rest space, before skinning)
  float cPh = uSway.x + position.y * 6.0 + uSway.w;
  transformed.x += sin(cPh * 1.31) * uSway.y * cSw;
  transformed.z += (cos(cPh) * uSway.y + uSway.z) * cSw;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSkinTint;
uniform vec3 uBodyBase;
uniform sampler2D uFaceMap;
uniform sampler2D uEyeMap;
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
varying float vCLayer;
float cRough = 0.6;
float cMetal = 0.0;
vec3 cSheen = vec3(0.0);
vec3 cGlow = vec3(0.0);`)
      .replace('#include <color_fragment>', `{
  float cL = floor(vCLayer + 0.5);
  vec3 cCol;
  if (cL < 0.5) {
    if (vCMask.g > 0.5) {
      cCol = texture2D(uEyeMap, vCUv).rgb;
      cRough = 0.06; cGlow = cCol * 0.24;
    } else if (vCMask.b > 0.5) {
      cCol = vec3(0.032, 0.022, 0.018);
      cRough = 0.76;
    } else {
      vec3 body = uBodyBase;
      vec2 fuv = vec2((vCUv.x - 0.74) / 0.26, (vCUv.y - 0.28) / 0.44);
      float fMask = smoothstep(0.01, 0.12, fuv.x) * (1.0 - smoothstep(0.88, 0.99, fuv.x)) * smoothstep(0.04, 0.16, fuv.y) * (1.0 - smoothstep(0.84, 0.96, fuv.y));
      if (fMask > 0.001) {
        vec3 face = texture2D(uFaceMap, clamp(fuv, 0.002, 0.998)).rgb;
        face.r = min(0.95, face.r * (1.0 + uFaceFx.y * 0.04));
        float jaw = smoothstep(0.62, 0.80, fuv.x) * (1.0 - smoothstep(0.87, 0.96, fuv.x)) * (1.0 - smoothstep(0.18, 0.38, abs(fuv.y - 0.4625)));
        face *= 1.0 - uFaceFx.x * 0.085 * jaw;
        body = mix(body, face, fMask);
      }
      cCol = clamp(body * uSkinTint, vec3(0.035), vec3(0.84));
      cRough = clamp(0.49 + sin(vCUv.x * 780.0) * sin(vCUv.y * 780.0) * 0.025, 0.44, 0.56);
      cSheen = vec3(0.326, 0.137, 0.094);
      cGlow = cCol * vec3(0.045, 0.028, 0.020);
    }
  } else if (cL < 1.5) {
    float wR = vCMask.r, wG = vCMask.g, wB = vCMask.b;
    float wW = clamp(1.0 - (wR + wG + wB), 0.0, 1.0);
    float weave = sin(vCPos.y * 230.0) * sin((vCPos.x + vCPos.z) * 195.0) * 0.024;
    float twill = sin(vCPos.y * 165.0 + vCPos.x * 165.0) * 0.018;
    float shimmer = 0.94 + 0.12 * sin(vCUv.x * 110.0) * cos(vCUv.y * 86.0);
    cCol = uPrimary * wR * (1.0 + weave) + uAccent * wG * (1.0 + twill) + uZari * wB * shimmer + uIvory * wW * (1.0 + weave * 0.65);
    cCol *= 0.90 + 0.12 * smoothstep(0.02, 0.42, vCPos.y);
    float zm = clamp(wB * uCloth.z, 0.0, 0.72);
    cMetal = zm;
    cRough = mix(uCloth.x, 0.34, clamp(wB * uCloth.z, 0.0, 0.85));
    cSheen = mix(uPrimary, vec3(1.0, 0.90, 0.76), 0.35) * uCloth.y;
  } else if (cL < 2.5) {
    float accent = step(0.25, max(vCMask.r, max(vCMask.g, vCMask.b)));
    float strand = sin(vCUv.x * 260.0 + sin(vCUv.y * 14.0) * 1.4) * 0.10 + sin(vCUv.x * 510.0 - vCUv.y * 18.0) * 0.06;
    float crown = exp(-pow((vCUv.y - 0.38) / 0.18, 2.0)) * 0.14;
    float streak = smoothstep(0.25, 0.85, sin(vCUv.x * 97.0 + 0.7) * 0.5 + 0.5 + sin(vCUv.x * 41.0 + vCUv.y * 9.0) * 0.25) * uHairGrey.a;
    vec3 hair = mix(uHairCol, uHairGrey.rgb, streak) * (0.94 + strand + crown);
    cCol = mix(hair, vCMask, accent);
    cRough = mix(0.60, 0.30, accent);
    cMetal = 0.02;
    cSheen = mix(uHairCol * 1.6 + vec3(0.01), vec3(0.0), accent) * 0.34;
  } else if (cL < 3.5) {
    float weave = sin(vCPos.y * 230.0) * sin((vCPos.x + vCPos.z) * 195.0) * 0.022;
    cCol = vCMask * (1.0 + weave);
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
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = cRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = cMetal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cGlow;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor = cSheen;');
  };
  mat.customProgramCacheKey = () => 'dlc-cast-v1';
  return mat;
}

export function buildCast(ctx) {
  void ctx; void s2t; void stepPersonPose; void awarenessState; void lookAtPlayer; void yieldToPlayer; void loadPeopleAssets; void getSharedPeopleTextures;
  void buildRig; void makeAgedFace; void makeEyeTexture; void createCastMaterial; void FigureMesh; void XB; void REST_HIP_Y; void UARM_LEN; void FARM_LEN; void PALM_DROP;
  void smooth; void wrapAng; void lerp; void damp; void rgb; void _v2; void _v3;
  const group = new THREE.Group();
  group.name = 'dream-cast';
  return { group, dispose() {} };
}
