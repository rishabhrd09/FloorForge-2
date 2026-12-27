// Classically dressed figures of Vrindavan and Gokul: the shared figure shop behind ./vrindavan-avatars.js (Dream Lake
// City) and ../krishna-world (Shri Krishna's World).
//
// Built on the residents' pipeline (./cast.js: photographed eyes, one skinned mesh and one
// draw call per person, one shared program). The heads are sculpted anew from MakeHuman's own targets, with painted
// photographed skin, groomed hair and a face that moves (./vrindavan-heads.js, ./vrindavan-life.js). What is new here is
// the wardrobe and the body under it:
//   - bare arms, torso, calves and feet of MakeHuman's own base mesh, re-posed onto the kit's rig
//     (./vrindavan-bodies.generated.js), so a figure in a dhoti and uttariya is a person and not a doll;
//   - draped cloth modelled as cloth: the dhoti's pleated fan and tucked back, the kamarbandh, uttariya, odhani, pagri;
//   - ornaments: garlands flower by flower, haar, kundala, bajuband, kada, payal, mukut and mor-pankh, the bansuri.
// Everything is geometry in one buffer; palettes, complexion and height are per-person uniforms, so people who share a
// build share its buffers. Nothing is created after make() returns.
import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { mulberry32 } from '../util.js';
import { B, getSharedPeopleTextures, loadPeopleAssets } from '../lake-city/people-kit.js';
import {
  BONE_REST, FigureMesh, LAYER, NECK_Y, XB, buildRig, createCastMaterial, hairSway,
  layerCode, rgb, shapeHair,
} from './cast.js';
import { browColour, eyeTile, headLook, headUniforms, loadEyeAtlas } from './cast-head.js';
import { acquireRealDetail, releaseRealDetail } from './real-detail.js';
import { VRINDAVAN_BODIES } from './vrindavan-bodies.generated.js';
import { LID_REST, lifeUniforms, lifeVertex } from './vrindavan-life.js';
import { refineLods } from './vrindavan-lod.js';
import { DROP, armShare, childBuild, isArmBone, plump, roundShoulders, softShoulders } from './vrindavan-child.js';
import { gauze, krishnaAttire, malaBloom, lehenga, radhaAttire, slim } from './vrindavan-divine.js';
import { asGauze, asSilk, silkFragment, silkUniforms, veilFragment } from './vrindavan-silk.js';
import { FB, WHISKERS, addEyes, acquireFaceTexture, faceUniforms, groom, loadHead, releaseFaceTexture, sculptFragment } from './vrindavan-heads.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const clamp01 = (v) => clamp(v, 0, 1);
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const G = (d, s) => Math.exp(-((d / s) ** 2));
const P1 = [1, 0, 0], AC = [0, 1, 0], ZR = [0, 0, 1], IV = [0, 0, 0];     // cloth zones: primary, accent, zari, ivory
const mixZ = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const GOLD = rgb('#f6c75c'), GOLD_D = rgb('#d89a34'), PEARL = rgb('#efe8da'), RUBY = rgb('#a3142c'), EMERALD = rgb('#0f7a4a'), SAPPHIRE = rgb('#1c3f9a');
const FLOWERS = { marigold: rgb('#f29a1e'), yellow: rgb('#f4c430'), jasmine: rgb('#f6f1e4'), rose: rgb('#c8284a'), lotus: rgb('#ee9ab4'), leaf: rgb('#3f7a34'), tulsi: rgb('#5a7c34') };

// ---------------------------------------------------------------------------------------------------------------------
// bodies
// ---------------------------------------------------------------------------------------------------------------------
const _bodies = new Map();
/** A body mesh in the kit's rest pose, shaped like a kit geometry so FigureMesh.addKit takes it. */
export function loadBody(name) {
  if (_bodies.has(name)) return _bodies.get(name);
  const d = VRINDAVAN_BODIES[name];
  const bin = typeof atob === 'function' ? atob(d.z) : Buffer.from(d.z, 'base64').toString('binary');
  const packed = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) packed[i] = bin.charCodeAt(i);
  const raw = unzlibSync(packed), n = d.nv, dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  let o = 0;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++, o += 2) pos[i] = d.lo[i % 3] + (dv.getUint16(o, true) / 65535) * (d.hi[i % 3] - d.lo[i % 3]);
  const nrm = new Int8Array(raw.slice(o, o + n * 3).buffer); o += n * 3;
  const uv = new Uint16Array(n * 2);
  for (let i = 0; i < n * 2; i++, o += 2) uv[i] = dv.getUint16(o, true);
  const si = raw.slice(o, o + n * 4); o += n * 4;
  const sw = raw.slice(o, o + n * 4); o += n * 4;
  const ix = new Uint16Array(d.nt * 3);
  for (let i = 0; i < d.nt * 3; i++, o += 2) ix[i] = dv.getUint16(o, true);
  const mask = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) mask[i * 3] = 255;           // (skin layer: red marks plain body skin)
  const A = (array) => ({ array, count: array.length });
  const geo = { attributes: { position: { array: pos, count: n }, normal: A(nrm), uv: A(uv), aPartMask: A(mask), skinIndex: A(si), skinWeight: A(sw) }, index: { array: ix, count: ix.length } };
  geo.pip = d.pip;
  _bodies.set(name, geo);
  return geo;
}

/** Which body a look wears. */
const bodyOf = (lk) => lk.frame || (lk.body === 'woman' || lk.body === 'girl' ? 'woman' : lk.body === 'boy' ? 'boy' : 'man');

// The dressed surface so far, for laying cloth and ornaments on it: horizontal rays from an axis (radial), nearest
// surface point (snap) and nearest skin weights (ride). Azimuth 0 is the front (-z), positive towards +x.
class Surf {
  constructor(m, ranges, keep = () => true) {
    this.m = m; this.v = []; this.t = [];
    const P = m.pos;
    for (const r of ranges) {
      const ok = new Uint8Array(r.v1 - r.v0);
      for (let i = r.v0; i < r.v1; i++) ok[i - r.v0] = keep(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], i) ? 1 : 0;
      const used = new Uint8Array(r.v1 - r.v0);
      for (let t = r.i0; t < r.i1; t += 3) {
        const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2];
        if (!(ok[a - r.v0] && ok[b - r.v0] && ok[c - r.v0])) continue;
        this.t.push(a, b, c); used[a - r.v0] = used[b - r.v0] = used[c - r.v0] = 1;
      }
      for (let i = 0; i < used.length; i++) if (used[i]) this.v.push(r.v0 + i);
    }
    this.bins = new Map();
    for (let k = 0; k < this.t.length; k += 3) {
      const y0 = Math.min(P[this.t[k] * 3 + 1], P[this.t[k + 1] * 3 + 1], P[this.t[k + 2] * 3 + 1]), y1 = Math.max(P[this.t[k] * 3 + 1], P[this.t[k + 1] * 3 + 1], P[this.t[k + 2] * 3 + 1]);
      for (let b = Math.floor(y0 * 50); b <= Math.floor(y1 * 50); b++) { let l = this.bins.get(b); if (!l) this.bins.set(b, (l = [])); l.push(k); }
    }
  }

  /** How far the surface is from the axis at a height and an azimuth: the outermost layer, or the innermost. */
  radial(y, th, cx = 0, cz = -0.01, miss = null, inner = 0) {
    const P = this.m.pos, dx = Math.sin(th), dz = -Math.cos(th);
    let best = -1;
    for (const k of this.bins.get(Math.floor(y * 50)) || []) {
      const p = [];
      for (let e = 0; e < 3; e++) {
        const a = this.t[k + e] * 3, b = this.t[k + ((e + 1) % 3)] * 3;
        const ya = P[a + 1] - y, yb = P[b + 1] - y;
        if ((ya >= 0) === (yb >= 0)) continue;
        const f = ya / (ya - yb);
        p.push([P[a] + (P[b] - P[a]) * f - cx, P[a + 2] + (P[b + 2] - P[a + 2]) * f - cz]);
      }
      if (p.length < 2) continue;
      const s0 = p[0][0] * dz - p[0][1] * dx, s1 = p[1][0] * dz - p[1][1] * dx;
      if ((s0 > 0) === (s1 > 0) && s0 !== s1) continue;
      const f = s0 === s1 ? 0 : s0 / (s0 - s1);
      const r = (p[0][0] + (p[1][0] - p[0][0]) * f) * dx + (p[0][1] + (p[1][1] - p[0][1]) * f) * dz;
      if (inner ? r > inner && (best < 0 || r < best) : r > best) best = r;
    }
    return best > 0 ? best : miss;
  }

  /** The outermost point over the shoulder's crest: in the plane x, out from (y0, z0) towards (y, z); and its normal there. */
  crestAt(x, y, z, y0 = 1.33, z0 = -0.012) {
    const P = this.m.pos, dy = y - y0, dz = z - z0, l = Math.hypot(dy, dz) || 1, uy = dy / l, uz = dz / l; let best = -1;
    for (let k = 0; k < this.t.length; k += 3) {
      const a = this.t[k] * 3, b = this.t[k + 1] * 3, c = this.t[k + 2] * 3; if (P[a + 1] < 1.28 || (P[a] > x && P[b] > x && P[c] > x) || (P[a] < x && P[b] < x && P[c] < x)) continue;
      const q = []; for (const [i, j] of [[a, b], [b, c], [c, a]]) { if ((P[i] >= x) === (P[j] >= x)) continue; const f = (x - P[i]) / (P[j] - P[i]); q.push([P[i + 1] + (P[j + 1] - P[i + 1]) * f - y0, P[i + 2] + (P[j + 2] - P[i + 2]) * f - z0]); }
      if (q.length < 2) continue; const s0 = q[0][0] * uz - q[0][1] * uy, s1 = q[1][0] * uz - q[1][1] * uy; if ((s0 > 0) === (s1 > 0)) continue; const f = s0 / (s0 - s1), r = (q[0][0] + (q[1][0] - q[0][0]) * f) * uy + (q[0][1] + (q[1][1] - q[0][1]) * f) * uz; if (r > best) best = r;
    }
    return best > 0 ? [x, y0 + uy * best, z0 + uz * best, uy, uz] : null;
  }

  near(x, y, z) {
    const P = this.m.pos;
    let b = -1, bd = Infinity;
    for (const i of this.v) { const d = (P[i * 3] - x) ** 2 + (P[i * 3 + 1] - y) ** 2 + (P[i * 3 + 2] - z) ** 2; if (d < bd) { bd = d; b = i; } }
    return b;
  }

  // The point laid `off` metres over the surface nearest to it (plane of the nearest vertices, averaged), with its normal.
  /** The nearest point of the surface, `off` above it: { p, n } (the normal is the smooth one). Inside or outside, it comes out on top. */
  snap(p, off) {
    const P = this.m.pos, N = this.m.nrm, T = this.t, b0 = Math.floor(p[1] * 50), seen = (this.mark ||= new Uint32Array(T.length)), tick = (this.tick = (this.tick || 0) + 1);
    let bd = Infinity, k0 = -1, bu = 0, bv = 0;
    for (let ring = 0; ring < 9 && (ring < 2 || ((ring - 1) / 50) ** 2 < bd); ring++) for (const b of ring ? [b0 - ring, b0 + ring] : [b0]) for (const k of this.bins.get(b) || []) {
      if (seen[k] === tick) continue; seen[k] = tick;
      const a = T[k] * 3, e = T[k + 1] * 3, f = T[k + 2] * 3, px = p[0] - P[a], py = p[1] - P[a + 1], pz = p[2] - P[a + 2];
      if (px * px + py * py + pz * pz > 0.02) continue;
      const ux = P[e] - P[a], uy = P[e + 1] - P[a + 1], uz = P[e + 2] - P[a + 2], vx = P[f] - P[a], vy = P[f + 1] - P[a + 1], vz = P[f + 2] - P[a + 2];
      const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, pu = px * ux + py * uy + pz * uz, pv = px * vx + py * vy + pz * vz, det = uu * vv - uv * uv;
      let s = det > 1e-16 ? (vv * pu - uv * pv) / det : -1, t = det > 1e-16 ? (uu * pv - uv * pu) / det : -1;
      if (s < 0 || t < 0 || s + t > 1) {      // outside the triangle: the nearest of its three edges
        let q = Infinity;
        for (const [ax, ay, w] of [[0, 0, 0], [0, 0, 1], [1, 0, 2]]) {
          const dx = w === 0 ? 1 : w === 1 ? 0 : -1, dy = w === 0 ? 0 : 1, L = dx * dx * uu + 2 * dx * dy * uv + dy * dy * vv, h = clamp(((pu * dx + pv * dy) - (ax * (dx * uu + dy * uv) + ay * (dx * uv + dy * vv))) / (L || 1), 0, 1), cs = ax + dx * h, ct = ay + dy * h;
          const d = (px - ux * cs - vx * ct) ** 2 + (py - uy * cs - vy * ct) ** 2 + (pz - uz * cs - vz * ct) ** 2; if (d < q) { q = d; s = cs; t = ct; }
        }
      }
      const d = (px - ux * s - vx * t) ** 2 + (py - uy * s - vy * t) ** 2 + (pz - uz * s - vz * t) ** 2;
      if (d < bd) { bd = d; k0 = k; bu = s; bv = t; }
    }
    if (k0 < 0) { const i = this.near(p[0], p[1], p[2]), n = [N[i * 3] / 127, N[i * 3 + 1] / 127, N[i * 3 + 2] / 127]; return { p: [0, 1, 2].map((e) => P[i * 3 + e] + n[e] * off), n }; }
    const w = 1 - bu - bv, a = T[k0] * 3, b = T[k0 + 1] * 3, c = T[k0 + 2] * 3, n = [0, 1, 2].map((e) => N[a + e] * w + N[b + e] * bu + N[c + e] * bv), l = Math.hypot(...n) || 1;
    for (let e = 0; e < 3; e++) n[e] /= l;
    return { p: [0, 1, 2].map((e) => P[a + e] * w + P[b + e] * bu + P[c + e] * bv + n[e] * off), n };
  }

  /** The same on the outermost layer: over the pallu, not under it. */
  over(p, off, reach = 0.034) {
    const q = this.snap(p, 0), P = this.m.pos, N = this.m.nrm, T = this.t, n = q.n, o = [q.p[0] + n[0] * reach, q.p[1] + n[1] * reach, q.p[2] + n[2] * reach];
    let bt = reach - 1e-4, hit = null; const lo = Math.floor(Math.min(o[1], q.p[1]) * 50), hi = Math.floor(Math.max(o[1], q.p[1]) * 50);
    for (let b = lo; b <= hi; b++) for (const k of this.bins.get(b) || []) {
      const a = T[k] * 3, e = T[k + 1] * 3, f = T[k + 2] * 3, dx = o[0] - P[a], dy = o[1] - P[a + 1], dz = o[2] - P[a + 2]; if (dx * dx + dy * dy + dz * dz > 0.02) continue;
      const ux = P[e] - P[a], uy = P[e + 1] - P[a + 1], uz = P[e + 2] - P[a + 2], vx = P[f] - P[a], vy = P[f + 1] - P[a + 1], vz = P[f + 2] - P[a + 2];
      const hx = -n[1] * vz + n[2] * vy, hy = -n[2] * vx + n[0] * vz, hz = -n[0] * vy + n[1] * vx, det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-12) continue;
      const u = (dx * hx + dy * hy + dz * hz) / det; if (u < 0 || u > 1) continue;
      const qx = dy * uz - dz * uy, qy = dz * ux - dx * uz, qz = dx * uy - dy * ux, v = -(n[0] * qx + n[1] * qy + n[2] * qz) / det; if (v < 0 || u + v > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det; if (t > 0 && t < bt) { bt = t; const m = [0, 1, 2].map((i) => N[a + i] * (1 - u - v) + N[e + i] * u + N[f + i] * v), l = Math.hypot(...m) || 1, g = (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0 ? -1 : 1) / l; hit = m.map((x) => x * g); }
    }
    const d = hit ? reach - bt : 0, nn = hit || n;
    return { p: [0, 1, 2].map((e) => q.p[e] + n[e] * d + nn[e] * off), n: nn };
  }

  /** A string laid on the figure along a path: relaxed over the surface until it follows it round every corner. */
  lay(path, n, off, { closed = false, on = () => true, passes = 14 } = {}) {
    let c = spline(path, n, closed).slice(0, closed ? n : n + 1).map((p) => (on(p) ? this.over(p, off).p : p)); const N = c.length;
    for (let k = 0; k < passes; k++) c = c.map((p, i) => { const a = c[closed ? (i + N - 1) % N : Math.max(0, i - 1)], b = c[closed ? (i + 1) % N : Math.min(N - 1, i + 1)]; return on(p) ? this.over([0, 1, 2].map((e) => 0.25 * a[e] + 0.5 * p[e] + 0.25 * b[e]), off).p : p; });
    // (where it climbs onto the edge of a stole it climbs in a soft ramp, not up a step)
    for (let k = 0; k < 5; k++) { c = c.map((p, i) => { const a = c[closed ? (i + N - 1) % N : Math.max(0, i - 1)], b = c[closed ? (i + 1) % N : Math.min(N - 1, i + 1)]; return on(p) ? [0, 1, 2].map((e) => 0.25 * a[e] + 0.5 * p[e] + 0.25 * b[e]) : p; }); }
    return c.map((p) => { if (!on(p)) return p; const q = this.over(p, off * 0.75), d = (p[0] - q.p[0]) * q.n[0] + (p[1] - q.p[1]) * q.n[1] + (p[2] - q.p[2]) * q.n[2]; return d < 0 && d > -0.012 ? q.p : p; });
  }

  ride(v0, v1) { const P = this.m.pos; for (let i = v0; i < v1; i++) { const b = this.near(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (b >= 0) this.m.copySkin(i, b); } }
}

// A parametric cloth surface p = f(u, v) with smooth normals taken from the grid itself. `out` (a point on the axis the
// surface wraps, or null) turns the normals and the winding outwards.
function sheet(m, nu, nv, f, { closed = false, col = P1, layer = LAYER.cloth, sway = 0, skin = B.HIPS, axis = [0, null, -0.01], flip = null } = {}) {
  const X = [];
  for (let j = 0; j <= nv; j++) { const r = []; for (let i = 0; i < (closed ? nu : nu + 1); i++) r.push(f(i / nu, j / nv)); X.push(r); }
  const cu = X[0].length, N = [];
  let s = 0;
  for (let j = 0; j <= nv; j++) {
    const r = [];
    for (let i = 0; i < cu; i++) {
      const a = X[j][closed ? (i + cu - 1) % cu : Math.max(0, i - 1)], b = X[j][closed ? (i + 1) % cu : Math.min(cu - 1, i + 1)], c = X[Math.max(0, j - 1)][i], d = X[Math.min(nv, j + 1)][i];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) || 1;
      n[0] /= l; n[1] /= l; n[2] /= l; r.push(n);
      if (axis) s += n[0] * (X[j][i][0] - axis[0]) + n[1] * (axis[1] === null ? 0 : X[j][i][1] - axis[1]) + n[2] * (X[j][i][2] - axis[2]);
    }
    N.push(r);
  }
  const g = (flip === null ? s < 0 : flip) ? -1 : 1, v0 = m.nv;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cu; i++) {
    const p = X[j][i], n = N[j][i], u = i / nu, v = j / nv;
    m.vert(p[0], p[1], p[2], n[0] * g, n[1] * g, n[2] * g, typeof col === 'function' ? col(u, v) : col, layerCode(layer, typeof sway === 'function' ? sway(u, v) : sway), typeof skin === 'function' ? skin(p, u, v) : skin);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = v0 + j * cu + i, b = v0 + j * cu + ((i + 1) % cu), c = a + cu, d = b + cu;
    if (g > 0) m.quad(a, b, d, c); else m.quad(a, c, d, b);
  }
  return { v0, v1: m.nv };
}

// Catmull-Rom through points, n + 1 samples.
export function spline(pts, n, closed = false) {
  const out = [], N = pts.length, at = (i) => (closed ? pts[(i + N * 2) % N] : pts[clamp(i, 0, N - 1)]);
  for (let k = 0; k <= n; k++) {
    const s = (k / n) * (closed ? N : N - 1), i = Math.min(Math.floor(s), closed ? N - 1 : N - 2), t = s - i;
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), q = [];
    for (let e = 0; e < b.length; e++) q.push(0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t));
    out.push(q);
  }
  return out;
}

// A band of cloth laid along `path` over the surface S (or hanging free where `free(t)` says so), folded lengthwise.
function band(m, S, path, { width = 0.07, n = 40, nw = 8, off = 0.008, folds = 3, depth = 0.004, col = AC, layer = LAYER.cloth, sway = 0, free = null, out = null, closed = false, skin = null, border = null, join = false, crest = false } = {}) {
  const c = spline(path, n, closed), rows = [], fr = (i) => Boolean(free && free(i / n));
  for (let pass = 0; pass < 10; pass++) { const q = c.map((p) => p); for (let i = 1; i < n; i++) if (!fr(i)) c[i] = S.snap([0, 1, 2].map((e) => 0.25 * q[i - 1][e] + 0.5 * q[i][e] + 0.25 * q[i + 1][e]), off).p; }
  const nr = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, isFree = free ? free(t) : false;
    if (isFree) { const o = out ? out(c[i], t) : [0, 0, -1]; nr.push({ p: c[i], n: o }); } else nr.push(S.snap(c[i], off));
  }
  for (let pass = 0; pass < 2; pass++) for (let i = 1; i < n; i++) for (let e = 0; e < 3; e++) nr[i].n[e] = (nr[i - 1].n[e] + 2 * nr[i].n[e] + nr[i + 1].n[e]) / 4;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = nr[Math.max(0, i - 1)].p, b = nr[Math.min(n, i + 1)].p, q = nr[i];
    const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const l0 = Math.hypot(...q.n) || 1, nn = [q.n[0] / l0, q.n[1] / l0, q.n[2] / l0];
    let w = [ty * nn[2] - tz * nn[1], tz * nn[0] - tx * nn[2], tx * nn[1] - ty * nn[0]];
    const l = Math.hypot(...w) || 1; w = [w[0] / l, w[1] / l, w[2] / l];
    const W = typeof width === 'function' ? width(t) : width, isFree = free ? free(t) : false, row = [];
    for (let k = 0; k <= nw; k++) {
      const s = k / nw - 0.5, fold = depth * (0.5 + 0.5 * Math.cos(s * TAU * folds + t * 3)) * (1 - 0.6 * Math.abs(s) * 2);
      let p = [q.p[0] + w[0] * s * W, q.p[1] + w[1] * s * W, q.p[2] + w[2] * s * W];
      if (isFree) p = [p[0] + nn[0] * fold, p[1] + nn[1] * fold, p[2] + nn[2] * fold];
      else {
        // (over the shoulder it is let down from above, not pulled to whatever skin is nearest: no thread of it slips into the neck)
        const ax = Math.abs(p[0]), o = crest && p[1] > 1.36 ? S.crestAt(crest === 'round' ? p[0] : Math.sign(p[0]) * Math.max(ax, lerp(0.084, 0.09, k / nw)), p[1], p[2]) : null, k1 = o ? smooth(1.36, 1.41, p[1]) * (crest === 'round' ? smooth(0.07, 0.088, ax) : 1) : 0, d = off * 0.8 + fold, a = k1 < 1 ? S.snap(p, d).p : null, b = o ? [o[0], o[1] + o[3] * d, o[2] + o[4] * d] : null; p = !b ? a : !a ? b : [0, 1, 2].map((e) => lerp(a[e], b[e], k1));
      }
      row.push(p);
    }
    rows.push(row);
  }
  // a strip pulled tight lies in one sweep over the shoulder: relaxed along its length, then lifted clear of the skin
  const lies = (i) => !(free && free(i / n));
  for (let pass = 0; pass < 4; pass++) { const R = rows.map((r) => r.map((p) => p.slice())); for (let i = 1; i < n; i++) if (lies(i) && lies(i - 1) && lies(i + 1)) for (let k = 0; k <= nw; k++) for (let e = 0; e < 3; e++) rows[i][k][e] = (R[i - 1][k][e] + 2 * R[i][k][e] + R[i + 1][k][e]) / 4;
    for (let i = 0; i <= n; i++) if (lies(i)) { const r = rows[i].map((p) => p.slice()); for (let k = 1; k < nw; k++) for (let e = 0; e < 3; e++) rows[i][k][e] = (r[k - 1][e] + 6 * r[k][e] + r[k + 1][e]) / 8; } }
  for (let i = 0; i <= n; i++) if (lies(i)) for (let k = 0; k <= nw; k++) { const p = rows[i][k], q = S.snap(p, off * 0.8), h = (p[0] - q.p[0]) * q.n[0] + (p[1] - q.p[1]) * q.n[1] + (p[2] - q.p[2]) * q.n[2]; if (h < 0) rows[i][k] = q.p; }
  if (m.bare) {      // what lies under the cloth is not drawn: a moving shoulder can then never break through it
    m.under ||= new Uint8Array(m.pos.length / 3); const G = new Map(), C = 0.03, edge = Math.max(2, Math.ceil(nw * 0.17)), key = (x, y, z) => `${Math.floor(x / C)},${Math.floor(y / C)},${Math.floor(z / C)}`;
    for (let i = 1; i < n; i++) if (lies(i)) for (let k = 0; k <= nw; k++) { const p = [...rows[i][k], k >= edge && k <= nw - edge ? 1 : 0], q = key(p[0], p[1], p[2]); let l = G.get(q); if (!l) G.set(q, (l = [])); l.push(p); }
    const rim = []; for (let i = 1; i < n; i++) if (lies(i)) rim.push(rows[i][0], rows[i][nw]);      // (never up to its very edge: skin shows there)
    for (const v of S.v) { const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2]; let d = 1, inner = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const p of G.get(key(x + a * C, y + b * C, z + c * C)) || []) { const h = Math.hypot(p[0] - x, p[1] - y, p[2] - z); if (h < d) { d = h; inner = p[3]; } } if (d < 0.0125 && inner && !rim.some((p) => (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2 < 6.4e-5)) m.under[v] = 1; }
  }
  const r = sheet(m, nw, n, (u, v) => rows[Math.round(v * n)][Math.round(u * nw)], {
    col: border ? (u, v) => (Math.abs(u - 0.5) > 0.42 || (!closed && ((v < border && !join) || v > 1 - border)) ? ZR : col) : col, layer, axis: [0, null, -0.01],
    sway: typeof sway === 'function' ? (u, v) => sway(v) : sway, skin: skin ? (p, u, v) => skin(p, v) : B.SPINE2, flip: null });
  if (!skin) { if (S.m === m) S.ride(r.v0, r.v1); else for (let i = r.v0; i < r.v1; i++) { const b = S.near(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); if (b >= 0) for (let e = 0; e < 4; e++) { m.si[i * 4 + e] = S.m.si[b * 4 + e]; m.sw[i * 4 + e] = S.m.sw[b * 4 + e]; } } }
  return r;
}

// cloth that hangs free of the legs: part of its weight goes back to the hips, so it falls when the knees bend
const hung = (sk, k) => { const out = [[B.HIPS, k]]; for (let i = 0; i < sk.length; i += 2) { if (sk[i] === B.HIPS) out[0][1] += sk[i + 1] * (1 - k); else out.push([sk[i], sk[i + 1] * (1 - k)]); } out.sort((a, b) => b[1] - a[1]); const q = out.slice(0, 4), t = q.reduce((a, b) => a + b[1], 0); return q.flatMap(([b, w]) => [b, w / t]); };
const legSkin = (p, soft = 1) => {
  // hips above, the thigh of its own side below, the shin past the knee (loose cloth: wide blends)
  const y = p[1], R = smooth(-0.035 * soft, 0.035 * soft, p[0]);
  const h = smooth(0.80, 0.97, y), s = smooth(0.62, 0.46, y), th = 1 - h;
  const t = th * (1 - s), sh = th * s;
  const out = [];
  for (const [b, w] of [[B.HIPS, h], [B.THIGH_R, t * R], [B.THIGH_L, t * (1 - R)], [B.SHIN_R, sh * R], [B.SHIN_L, sh * (1 - R)]]) if (w > 0.004) out.push([b, w]);
  out.sort((a, b) => b[1] - a[1]);
  const k = out.slice(0, 4), sum = k.reduce((a, b) => a + b[1], 0);
  return k.flatMap(([b, w]) => [b, w / sum]);
};

// ---------------------------------------------------------------------------------------------------------------------
// The dhoti: two loose legs sharing one waist, the pleated fan falling between them in front, the end tucked behind.
//   hem: height of the cloth above the ground (rest pose, adult), waist: its top edge
// ---------------------------------------------------------------------------------------------------------------------
function dhoti(m, S, { waist = 1.03, hem = 0.2, full = 1, fan = 1, child = false, over = 0 } = {}) {
  const wR = (S.radial(waist - 0.01, Math.PI / 2) ?? 0.15) + 0.006 + over, wF = (S.radial(waist - 0.01, 0) ?? 0.11) + 0.006 + over, wB = (S.radial(waist - 0.01, Math.PI) ?? 0.09) + 0.006 + over;
  const hx = child ? 0.158 : 0.172, hf = child ? 0.122 : 0.120, hb = child ? 0.112 : 0.128;
  const rx = (y) => lerp(wR, hx + over, smooth(waist, 0.9, y)), rf = (y) => lerp(wF, hf + over, smooth(waist, 0.9, y)), rb = (y) => lerp(wB, hb + over, smooth(waist, 0.92, y));
  const nv = 30, nu = 34;
  for (const s of [-1, 1]) {
    const seed = s > 0 ? 0 : 2.3;
    sheet(m, nu, nv, (u, v) => {
      const y = waist - (waist - hem) * v, a = u * TAU;          // a = 0: outer side, 90 deg: front
      const ca = Math.cos(a), sa = Math.sin(a);
      // the leg's own tube
      const kn = smooth(0.8, 0.52, y), lo = smooth(0.5, hem, y);
      const cx = 0.104 + 0.006 * lo, rr = lerp(0.098, child ? 0.078 : 0.084, kn) + (0.012 + 0.012 * full) * lo;
      const amp = (0.002 + 0.0065 * smooth(0.98, 0.6, y)) * full;
      const fold = amp * (0.55 * Math.sin(a * 5 + seed + y * 9) + 0.45 * Math.sin(a * 9 - y * 15 + seed * 2) + 0.35 * Math.sin(a * 3 + y * 22 + seed));
      const lx = cx + ca * (rr + fold), lz = -0.004 - sa * (rr * 1.04 + fold) + 0.012 * smooth(0.6, 0.35, y);
      // the shared waist and hips: outer half on the body's ellipse, inner half on the middle line
      const px = ca >= 0 ? ca * (rx(y) + fold * 0.6) : 0, pz = -0.01 - (sa >= 0 ? sa * rf(y) : sa * rb(y)) * (ca >= 0 ? 1 : 1);
      const w = smooth(0.77, 0.9, y);
      return [s * Math.max(0.0005, lerp(lx, px, w)), y, lerp(lz, pz, w)];
    }, { closed: true, axis: [s * 0.1, null, -0.005], skin: (p) => legSkin(p, 0.6), sway: (u, v) => smooth(0.45, 1, v) * 0.35,
      col: (u, v) => (v > 0.962 ? ZR : v > 0.938 && v < 0.95 ? ZR : P1) });
  }
  // the fan of pleats: tucked at the navel, opening towards the hem
  if (fan > 0) {
    const np = 7, top = waist - 0.012, bot = hem - 0.015;
    sheet(m, np * 8, 18, (u, v) => {
      const y = lerp(top, bot, v), w = lerp(0.05, child ? 0.15 : 0.175, v ** 0.8) * fan, ph = u * np * TAU;
      const amp = lerp(0.003, 0.0078, v), k = Math.sin(ph), kk = Math.sign(k) * Math.abs(k) ** 0.85;      // (soft folds that never turn back on themselves: a lamp from one side would draw them as black bars)
      const zb = y > 0.86 ? -0.01 - rf(y) : lerp(-0.13 - over, child ? -0.108 : -0.118, smooth(0.86, 0.3, y));
      const x = (u - 0.5) * w + Math.cos(ph) * lerp(0.0008, 0.0022, v);
      const edge = smooth(0.32, 0.5, Math.abs(u - 0.5));
      return [x, y - 0.012 * edge * v, zb - 0.010 - amp * (1 + kk) * (1 - 0.5 * edge) + edge * lerp(0.0, 0.035, v)];
    }, { axis: [0, null, 0.2], skin: (p, u, v) => hung(legSkin([p[0] * 0.8, p[1], p[2]], 2.4), 0.5 * smooth(0.05, 0.4, v)), sway: (u, v) => v * 0.7,
      col: (u, v) => (v > 0.95 || (v > 0.918 && v < 0.934) ? ZR : P1) });
  }
  // the end drawn between the legs and tucked in behind
  sheet(m, 24, 12, (u, v) => {
    const y = lerp(waist - 0.012, child ? 0.945 : 0.7, v), w = lerp(child ? 0.07 : 0.085, 0.05, v), k = Math.sin(u * 5 * TAU);
    const z = -0.01 + rb(y) + 0.007 + 0.004 * k - smooth(0.6, 1, v) * (child ? 0.012 : 0.09);
    return [(u - 0.5) * w, y, z];
  }, { axis: [0, null, -0.3], skin: child ? () => B.HIPS : (p) => legSkin([p[0], p[1] + 0.05, p[2]], 2.4), col: (u) => (Math.abs(u - 0.5) > 0.45 ? ZR : P1) });   // (a child sits down on it: there it is only a short fold at the waist)
}

// The kamarbandh: a folded sash round the waist, knotted at one side with its two ends falling.
function kamarbandh(m, S, { y = 1.02, h = 0.055, col = AC, ends = 0.36, side = -1, over = 0, belt = false } = {}) {
  const R = (yy, th) => (S.radial(clamp(yy, 1.0, 1.4), th) ?? 0.14) + over;
  const N = 44;
  const up = [], lo = []; for (let i = 0; i < N; i++) { up.push(R(y + h * 0.5, (i / N) * TAU)); lo.push(Math.max(R(y - h * 0.3, (i / N) * TAU), R(y, (i / N) * TAU))); }
  const rad = up.map((r, i) => (r + lo[i]) / 2);
  sheet(m, N, 7, (u, v) => {
    const th = u * TAU, t = v - 0.5, r = lerp(up[Math.round(u * N) % N], lo[Math.round(u * N) % N], smooth(0, 0.8, v)) + 0.008 + 0.009 * Math.cos(t * Math.PI) + 0.003 * Math.sin(v * 9 + th * 2);
    return [Math.sin(th) * r, y - t * h + 0.004 * Math.sin(th * 2 + 1), -0.01 - Math.cos(th) * r];
  }, { closed: true, col: (u, v) => (v < 0.09 || v > 0.91 ? ZR : col), skin: () => [B.HIPS, 0.72, B.SPINE, 0.28] });
  if (belt) {
    sheet(m, N, 3, (u, v) => { const th = u * TAU, r = rad[Math.round(u * N) % N] + 0.021 + 0.004 * Math.sin(v * Math.PI); return [Math.sin(th) * r, y + 0.013 - v * 0.022, -0.01 - Math.cos(th) * r]; },
      { closed: true, col: GOLD, layer: LAYER.metal, skin: () => [B.HIPS, 0.72, B.SPINE, 0.28] });
    for (let i = -4; i <= 4; i++) { const th = i * 0.17, r = R(y, th) + 0.026; m.ellipsoid([Math.sin(th) * r, y - 0.014 - (i ? 0 : 0.006), -0.01 - Math.cos(th) * r], i ? [0.006, 0.009, 0.005] : [0.013, 0.015, 0.007], 6, 4, i ? (i % 2 ? RUBY : EMERALD) : GOLD, i ? LAYER.gloss : LAYER.metal, B.HIPS); }
  }
  if (ends > 0) {
    const th = side * 0.62, r = R(y, th) + 0.034, kx = Math.sin(th) * r, kz = -0.01 - Math.cos(th) * r;
    m.ellipsoid([kx, y, kz], [0.022, 0.024, 0.016], 9, 6, col, LAYER.cloth, B.HIPS);
    for (const e of [0, 1]) {
      const L = ends * (e ? 0.82 : 1), dx = side * (e ? 0.034 : 0.004);
      band(m, S, [[kx, y - 0.005, kz - 0.006], [kx + dx * 0.4, y - L * 0.25, kz - 0.016], [kx + dx, y - L * 0.6, kz - 0.012], [kx + dx * 1.3, y - L, kz - 0.002]],
        { width: (t) => 0.026 + 0.034 * smooth(0, 0.5, t), n: 14, nw: 8, folds: 3, depth: 0.006, col, border: 0.07, free: () => true, out: () => [side * 0.35, 0, -0.93], sway: (t) => t * 0.8,
          skin: (p) => legSkin(p, 1) });
    }
  }
}

// The kurta: cut over the wearer's own shape with ease (loose at the sleeve and waist), a placket and a collar band; its
// skirt hangs to mid-thigh over the dhoti. Returns the range ornaments and stoles lie on.
function kurta(m, body, { ease = 0.011, hem = 0.62, sleeve = 0.985, col = P1 } = {}) {
  const v0 = m.nv, i0 = m.ni, Sb = new Surf(m, [body], (x, y) => y > 1.3 && (Math.abs(x) < 0.17 || y > 1.4)), CUT = neckLine(Sb, 0.093), az = (x, z) => Math.atan2(x, -(z + 0.01));
  const low = (x, y) => (Math.abs(x) > 0.165 && y < 1.3 ? sleeve : 1.0), nape = (x, z) => lerp(lerp(1.496, 1.53, smooth(-0.045, -0.01, z)), 1.6, smooth(0.075, 0.1, Math.abs(x)));
  // (cut in one round about the neck, close behind: `edge` is how high the shoulders stand along that line)
  let edge = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU; let y = 1.525; while (y > 1.4 && (Sb.radial(y, a) || 0) < CUT(a) + 0.0015) y -= 0.001; return y; });
  for (let e = 0; e < 4; e++) edge = edge.map((y, i) => (edge[(i + 39) % 40] + 2 * y + edge[(i + 1) % 40]) / 4);
  const edgeY = (a) => { const f = ((((a / TAU) % 1) + 1) % 1) * 40, i = Math.floor(f); return lerp(edge[i % 40], edge[(i + 1) % 40], f - i); };
  m.shell(body, { thick: ease, col, layer: LAYER.cloth, inside: (x, y, z) => y > low(x, y) && y < nape(x, z) && (y < 1.4 || Math.hypot(x, z + 0.01) > CUT(az(x, z))),
    cut: (p) => { p[1] = clamp(p[1], low(p[0], p[1]), nape(p[0], p[2])); if (p[1] > 1.4) { const l = Math.hypot(p[0], p[2] + 0.01) || 1, r = CUT(az(p[0], p[2])); if (l < r + 0.004) { const h = Math.max(r, l); p[0] *= h / l; p[2] = -0.01 + ((p[2] + 0.01) * h) / l; p[1] = Math.min(p[1], edgeY(az(p[0], p[2])) + 0.002); } } return true; } });
  // loosen the sleeves towards the wrist and gather soft folds
  for (let i = v0; i < m.nv; i++) {
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], ax = Math.abs(x), sg = x < 0 ? -1 : 1;
    if (ax > 0.15 && y < 1.4) { const k = smooth(1.4, 1.0, y), cx = 0.207, cz = -0.012, dx = ax - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1, r = 0.012 * k + 0.003 * k * Math.sin(y * 74 + x * 40 + Math.atan2(dz, dx) * 2); m.pos[i * 3] = sg * (ax + (dx / l) * r); m.pos[i * 3 + 2] = z + (dz / l) * r; }
    else if (y < 1.3) { const k = smooth(1.3, 1.02, y) * 0.02, l = Math.hypot(x, z) || 1; m.pos[i * 3] += (x / l) * k; m.pos[i * 3 + 2] += (z / l) * k; }
  }
  const range = { v0, v1: m.nv, i0, i1: m.ni };
  m.renormal(range, () => 1);
  const S = new Surf(m, [range], (x, y) => Math.abs(x) < 0.17 || y > 1.4), N = 56, R0 = [];
  for (let i = 0; i < N; i++) R0.push(S.radial(1.03, (i / N) * TAU) ?? 0.15);
  sheet(m, N, 16, (u, v) => {
    const th = u * TAU, y = lerp(1.035, hem, v), sd = Math.abs(Math.sin(th)), r = R0[Math.round(u * N) % N] + 0.002 + 0.03 * smooth(0, 0.3, v) + 0.03 * v + 0.007 * v * Math.sin(th * 9 + 1) + 0.004 * v * Math.sin(th * 17 + y * 9);
    const slit = v > 0.45 ? smooth(0.965, 1, sd) * (v - 0.45) * 0.05 : 0;
    return [Math.sin(th) * (r - slit), y, -0.01 - Math.cos(th) * (r + 0.012 * v)];
  }, { closed: true, col: (u, v) => (v > 0.955 ? ZR : col), skin: (p) => { const l = legSkin(p, 1.6), q = 0.72 * smooth(-0.02, 0.1, -p[2]) * smooth(0.55, 0.75, p[1]); let h = -1; for (let i = 0; i < l.length; i += 2) { if (l[i] === B.HIPS) h = i; l[i + 1] *= 1 - q; } if (h >= 0) l[h + 1] += q; else if (l.length < 8) l.push(B.HIPS, q); else l[7] += q; return l; }, sway: (u, v) => v * 0.45 });
  // placket, buttons and collar band
  band(m, S, [[0, 1.468, -0.1], [0.002, 1.4, -0.12], [0.003, 1.33, -0.13], [0.003, 1.27, -0.13]], { width: 0.026, n: 16, nw: 4, folds: 1, depth: 0.001, off: 0.003, col: mixZ(col, ZR, 0.25) });
  for (const y of [1.43, 1.385, 1.34, 1.295]) { const p = S.snap([0.002, y, -0.13], 0.006).p; const q = m.nv; m.ellipsoid(p, [0.0046, 0.0046, 0.003], 7, 4, GOLD, LAYER.metal, B.SPINE2); S.ride(q, m.nv); }
  // (the band is sewn along the cut edge itself and hides it all the way round)
  const neck = edge.map((y, i) => { const a = (i / 40) * TAU; return Sb.snap([Math.sin(a) * (CUT(a) + 0.0015), y, -0.01 - Math.cos(a) * (CUT(a) + 0.0015)], ease * 0.9).p; });
  m.tube(neck, 0.0085, 6, ZR, LAYER.cloth, () => [B.SPINE2, 0.7, B.NECK, 0.3], { closed: true, flat: 0.8 });
  return range;
}

// ---------------------------------------------------------------------------------------------------------------------
// The uttariya (the silk stole)
// ---------------------------------------------------------------------------------------------------------------------
function uttariya(m, S, { style = 'cross', col = AC, side = -1, len = 1, wide = 1, off = 0.007, clear = 0 } = {}) {
  const s = side;
  if (style === 'cross') {
    // over one shoulder, across the chest to the other hip and up the back; the end falls behind the shoulder
    band(m, S, [[s * 0.105, 1.468, -0.02], [s * 0.095, 1.42, -0.1], [s * 0.03, 1.29, -0.125], [-s * 0.06, 1.16, -0.115], [-s * 0.135, 1.075, -0.03], [-s * 0.11, 1.1, 0.06], [-s * 0.01, 1.22, 0.085], [s * 0.07, 1.36, 0.085], [s * 0.108, 1.45, 0.04]],
      { width: 0.092, n: 64, nw: 10, folds: 4, depth: 0.0055, off, col, closed: true, border: 0, crest: true });
    const bk = (y) => -0.01 + (S.radial(clamp(y, 1.02, 1.46), Math.PI) ?? 0.1) + 0.02 + 0.03 * smooth(1.05, 0.9, y);     // (close along the back)
    band(m, S, [[s * 0.112, 1.46, 0.03], [s * 0.112, 1.4, bk(1.4)], [s * 0.108, lerp(1.4, 1.22 - 0.5 * len, 0.4), bk(lerp(1.4, 1.22 - 0.5 * len, 0.4))], [s * 0.104, lerp(1.4, 1.22 - 0.5 * len, 0.7), bk(lerp(1.4, 1.22 - 0.5 * len, 0.7))], [s * 0.098, 1.22 - 0.5 * len, bk(1.22 - 0.5 * len) + 0.004]],
      { width: (t) => 0.075 + 0.05 * t, n: 22, nw: 10, folds: 4, depth: 0.008, col, border: 0.05, free: (t) => t > 0.02, out: () => [0, 0, 1], sway: (t) => smooth(0.1, 1, t) * 0.9,
        skin: (p) => { const w = smooth(1.0, 1.3, p[1]); return [B.SPINE2, w, B.SPINE, 1 - w]; } });
  } else {
    // round the back of the neck, an end over each shoulder hanging in front
    const F = (y, x) => -0.01 - Math.max(0.09, (S.radial(clamp(y, 1.0, 1.46), Math.atan2(x, 0.1)) ?? 0.12)) * 0.98 - 0.014;
    for (const q of [-1, 1]) {
      const L = (q === s ? 0.62 : 0.5) * len, x = q * 0.098;
      band(m, S, [[-q * 0.016, 1.488, 0.068], [q * 0.05, 1.492, 0.05], [q * 0.098, 1.482, -0.01], [x, 1.42, F(1.42, x)], [x * 0.98, 1.27, F(1.27, x)], [x * 0.98, 1.36 - L * 0.7, F(1.36 - L * 0.7, x) - 0.006 - clear * 0.7], [x * 1.0, 1.36 - L, F(1.36 - L, x) - 0.004 - clear]],
        { width: (t) => (0.06 + 0.035 * smooth(0.3, 1, t)) * wide, n: 34, nw: 11, folds: 3, depth: 0.007, off: off + (q === s ? 0.0016 : 0), col, border: 0.045, join: true, crest: 'round', free: (t) => t > 0.42, out: () => [q * 0.12, 0, -1], sway: (t) => smooth(0.5, 1, t) * 0.7,
          skin: (p) => { const w = smooth(0.98, 1.24, p[1]), k = p[1] > 1.46 ? 0.35 : 0; return [B.SPINE2, w * (1 - k), B.SPINE, 1 - w, B.NECK, w * k]; } });
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// garlands and ornaments
// ---------------------------------------------------------------------------------------------------------------------
function blossom(m, p, r, c, skin, layer = LAYER.matte, k = 7) {
  // a small full flower: a domed disc with a lobed edge, darker at the heart
  const v0 = m.nv;
  const rings = 3;
  const n0 = m.vert(p[0], p[1], p[2] - r * 0.55, 0, 0, -1, [c[0] * 0.72, c[1] * 0.62, c[2] * 0.6], layerCode(layer), skin);
  let prev = null;
  for (let j = 1; j <= rings; j++) {
    const t = j / rings, ring = [];
    for (let i = 0; i < k; i++) {
      const a = (i / k) * TAU, rr = r * Math.sin(t * 1.9) * (1 + 0.16 * Math.cos(a * 3));
      const nx = Math.cos(a) * Math.sin(t * 1.9), ny = Math.sin(a) * Math.sin(t * 1.9), nz = -Math.cos(t * 1.9), g = 0.8 + 0.2 * t;
      ring.push(m.vert(p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr, p[2] - r * 0.55 * Math.cos(t * 1.9), nx, ny, nz, [Math.min(0.84, c[0] * g), Math.min(0.84, c[1] * g), Math.min(0.84, c[2] * g)], layerCode(layer), skin));
    }
    for (let i = 0; i < k; i++) { const a = ring[i], b = ring[(i + 1) % k]; if (prev) m.quad(prev[i], a, b, prev[(i + 1) % k]); else m.tri(n0, a, b); }
    prev = ring;
  }
  return v0;
}

function garland(m, S, { drop = 1.0, seq = ['marigold', 'jasmine', 'rose', 'jasmine'], r = 0.0145, off = 0.016, front = null, wide = 0.088, bloom = null } = {}) {
  const zf = (y) => (front ? front(y) : -0.15), low = Math.max(drop, 1.02);
  const half = [[0, 1.478, 0.06], [wide * 0.7, 1.482, 0.035], [wide, 1.468, -0.02], [wide * 1.02, 1.4, -0.1], [wide * 0.95, 1.28, -0.14], [wide * 0.8, lerp(1.2, low, 0.5), -0.14]];
  const down = drop < 1.0 ? [[wide * 0.74, 1.0, zf(1.0)], [wide * 0.6, lerp(1.0, drop, 0.6), zf(lerp(1.0, drop, 0.6))], [wide * 0.28, drop + 0.02, zf(drop)]] : [[wide * 0.42, low + 0.025, -0.14]];
  const mid = [0, drop, drop < 1.0 ? zf(drop) : -0.14];
  const pts = [...half, ...down, mid, ...[...half, ...down].reverse().map((p) => [-p[0], p[1], p[2]])].slice(0, -1);
  const lies = (p) => p[1] >= 1.04, c = spline(S.lay(pts, 72, off, { closed: true, on: lies }), 260, true);
  let acc = 0, last = c[0], k = 0;
  const step = r * 1.18, v0 = m.nv;
  for (let i = 1; i <= 260; i++) {
    acc += Math.hypot(c[i][0] - last[0], c[i][1] - last[1], c[i][2] - last[2]); last = c[i];
    if (acc < step) continue;
    acc = 0;
    let p = c[i];
    const hang = p[1] < 1.04;
    if (!hang) p = S.over(p, off).p;
    const col = FLOWERS[seq[k % seq.length]], j = ((k * 7919) % 11) / 11 - 0.5;
    const from = m.nv;
    if (bloom) { bloom(m, p, k, col, seq[k % seq.length]); if (hang) for (let q = from; q < m.nv; q++) { const w = smooth(0.8, 1.04, p[1]); m.si.set([B.SPINE, B.HIPS, 0, 0], q * 4); m.sw.set([Math.round(w * 255), 255 - Math.round(w * 255), 0, 0], q * 4); m.mask[q * 4 + 3] = layerCode(LAYER.matte, 0.35 * (1 - w)); } else { S.ride(from, from + 1); for (let q = from + 1; q < m.nv; q++) m.copySkin(q, from); } k++; continue; }
    m.ellipsoid([p[0] + j * 0.004, p[1], p[2] - j * 0.004], [r * (1.02 + j * 0.3), r * 0.98, r * 0.94], 14, 7, [col[0] * (0.92 + j * 0.16), col[1] * (0.92 + j * 0.16), col[2] * (0.92 + j * 0.16)], LAYER.matte, B.SPINE1);
    // petal relief: the ball pinched into lobes
    for (let q = from; q < m.nv; q++) { const dx = m.pos[q * 3] - p[0], dy = m.pos[q * 3 + 1] - p[1], dz = m.pos[q * 3 + 2] - p[2], a = Math.atan2(dy, dx), rd = Math.hypot(dx, dy) / r, w = 1 + (0.10 * Math.cos(a * 7 + k + rd * 5) + 0.07 * Math.cos(a * 4 - k)) * (0.35 + rd), sh = 0.72 + 0.34 * clamp01(0.5 + 0.5 * Math.cos(a * 7 + k + rd * 5)) + 0.12 * (1 - rd); m.pos[q * 3] = p[0] + dx * w; m.pos[q * 3 + 1] = p[1] + dy * w; m.pos[q * 3 + 2] = p[2] + dz * (1 + 0.12 * Math.cos(rd * 9 + a * 3)); for (let e = 0; e < 3; e++) m.mask[q * 4 + e] = Math.max(0, Math.min(255, Math.round(m.mask[q * 4 + e] * sh))); }
    if (hang) for (let q = from; q < m.nv; q++) { const w = smooth(0.8, 1.04, p[1]); m.si.set([B.SPINE, B.HIPS, 0, 0], q * 4); m.sw.set([Math.round(w * 255), 255 - Math.round(w * 255), 0, 0], q * 4); m.mask[q * 4 + 3] = layerCode(LAYER.matte, 0.35 * (1 - w)); }
    else { S.ride(from, from + 1); for (let q = from + 1; q < m.nv; q++) m.copySkin(q, from); }      // (a flower does not stretch)
    (m.whole ||= []).push([from, m.nv, p.slice()]);
    k++;
  }
  if (drop < 1.05) blossom(m, [0, drop - 0.012, mid[2] - 0.012], r * 2, FLOWERS.lotus, [B.HIPS, 1], LAYER.matte, 9);
  return { v0, v1: m.nv };
  swing(m, v0, (x, y) => (y < 1.2 ? (1.2 - y) * 1.1 : 0));
}

// A necklace: a loop laid on the chest down to `drop`, strung with beads, with an optional pendant.
function haar(m, S, { drop = 1.36, wide = 0.075, col = GOLD, bead = 0.0045, layer = LAYER.metal, pendant = null, off = 0.006, tube = 0.0028 } = {}) {
  const half = [[0, 1.485, 0.056], [wide * 0.72, 1.488, 0.03], [wide, 1.47, -0.03], [wide * 0.92, lerp(1.46, drop, 0.35), -0.1], [wide * 0.6, lerp(1.46, drop, 0.78), -0.13]];
  const c = S.lay([...half, [0, drop, -0.13], ...half.slice(1).reverse().map((p) => [-p[0], p[1], p[2]])], 56, off, { closed: true });
  const v0 = m.nv;
  m.tube(c, tube, 5, col, layer, B.SPINE2, { closed: true });
  if (bead) for (let i = 0; i < 56; i += 2) { const p = c[i]; if (p[2] < -0.02) m.ellipsoid(p, [bead, bead, bead], 5, 4, i % 4 ? PEARL : col, i % 4 ? LAYER.gloss : layer, B.SPINE2); }
  if (pendant) { const low = c.reduce((a, q) => (q[1] < a[1] ? q : a)), p = S.over([0, low[1] - 0.012, low[2] - 0.01], off + 0.004).p; m.ellipsoid(p, [0.016, 0.019, 0.006], 10, 6, GOLD, LAYER.metal, B.SPINE2); m.ellipsoid([p[0], p[1], p[2] - 0.005], [0.009, 0.011, 0.005], 8, 5, pendant, LAYER.gloss, B.SPINE2); }
  S.ride(v0, m.nv);
  // (it hangs from the neck: a raised arm slides under it and does not drag it along)
  for (let q = v0 * 4; q < m.nv * 4; q++) { const b = m.si[q]; if (m.sw[q] && ((b >= B.CLAV_L && b <= B.HAND_L) || (b >= B.CLAV_R && b <= B.HAND_R))) m.si[q] = B.SPINE2; }
}

// Centre and radius of a limb at a height, from the mesh itself.
function limbAt(m, ranges, y, right, leg = false) {
  let n = 0, cx = 0, cz = 0; const pts = [];
  for (const r of ranges) for (let i = r.v0; i < r.v1; i++) {
    const x = m.pos[i * 3], yy = m.pos[i * 3 + 1];
    if (Math.abs(yy - y) > 0.016 || (x > 0) !== right || (leg ? yy > 0.7 : Math.abs(x) < 0.15)) continue;
    pts.push([x, m.pos[i * 3 + 2]]); cx += x; cz += m.pos[i * 3 + 2]; n++;
  }
  const s = right ? 1 : -1;
  if (n < 4) return leg ? { x: s * 0.109, z: 0.01, r: 0.042 } : { x: s * 0.207, z: -0.026, r: 0.036 };
  cx /= n; cz /= n;
  let r = 0; for (const p of pts) r += Math.hypot(p[0] - cx, p[1] - cz);
  // (and its outline, for a band that lies close all the way round)
  const N = 24, out = new Float32Array(N); for (const p of pts) { const k = Math.round((Math.atan2(p[1] - cz, p[0] - cx) / TAU) * N + N) % N, d = Math.hypot(p[0] - cx, p[1] - cz); if (d > out[k]) out[k] = d; }
  for (let e = 0; e < 3; e++) for (let k = 0; k < N; k++) if (!out[k]) out[k] = Math.max(out[(k + 1) % N], out[(k + N - 1) % N]);
  return { x: cx, z: cz, r: r / n, at: (a) => { const f = (((a / TAU) * N) % N + N) % N, k = Math.floor(f), v = (i) => (out[(i + N - 1) % N] + 2 * out[i % N] + out[(i + 1) % N]) / 4; return lerp(v(k), v(k + 1), f - k); } };
}
function ring(m, c, y, { r = 0.0035, ease = 0.002, col = GOLD, layer = LAYER.metal, bone, tilt = 0, n = 18, squash = 1, close = false }) {
  const rad = close && c.at ? (a) => Math.max(c.at(a), c.r * 0.8) : () => c.r;
  const pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const q = rad(a) + r * 0.6 + ease; pts.push([c.x + Math.cos(a) * q, y + Math.sin(a) * tilt, c.z + Math.sin(a) * q]); }
  m.tube(pts, r, 6, col, layer, bone, { closed: true, flat: squash });
}

function ornaments(m, S, arms, legs, o) {
  for (const right of [true, false]) {
    const ua = right ? B.UARM_R : B.UARM_L, fa = right ? B.FARM_R : B.FARM_L, sh = right ? B.SHIN_R : B.SHIN_L;
    if (o.bajuband) {
      const y = o.small ? 1.262 : 1.335, c = limbAt(m, arms, y, right);
      ring(m, c, y - 0.007, { r: 0.003, bone: ua, close: true, n: 24 }); ring(m, c, y + 0.007, { r: 0.003, bone: ua, close: true, n: 24 });
      const s = right ? 1 : -1, px = c.x + s * ((c.at ? c.at(right ? 0 : Math.PI) : c.r) + 0.004);
      m.ellipsoid([px, y + 0.004, c.z - 0.006], [0.006, 0.02, 0.016], 9, 6, GOLD, LAYER.metal, ua); m.ellipsoid([px + s * 0.004, y + 0.004, c.z - 0.006], [0.004, 0.009, 0.007], 7, 5, o.gem || RUBY, LAYER.gloss, ua);
      m.tube([[px, y - 0.012, c.z - 0.004], [px + s * 0.003, y - 0.035, c.z - 0.002]], 0.0016, 4, GOLD, LAYER.metal, ua); m.ellipsoid([px + s * 0.003, y - 0.04, c.z - 0.002], [0.004, 0.006, 0.004], 6, 4, PEARL, LAYER.gloss, ua);
    }
    if (o.kada) for (let k = 0; k < o.kada; k++) { const y = 0.952 + k * 0.0085, c = limbAt(m, arms, y, right); ring(m, c, y, { r: k === 0 || k === o.kada - 1 ? 0.0042 : 0.0026, ease: 0.003, col: o.kada > 3 && k % 2 ? (o.glass || GOLD) : GOLD, layer: o.kada > 3 && k % 2 ? LAYER.gloss : LAYER.metal, bone: fa, tilt: 0.0015 }); }
    if (o.payal) {
      const y = 0.112, c = limbAt(m, legs, y, right, true);
      ring(m, c, y, { r: 0.0032, col: o.silver ? rgb('#c9ccd0') : GOLD, bone: sh, ease: 0.004 });
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, rr = c.r + 0.0085; m.ellipsoid([c.x + Math.cos(a) * rr, y - 0.006, c.z + Math.sin(a) * rr], [0.0036, 0.0042, 0.0036], 5, 4, o.silver ? rgb('#c9ccd0') : GOLD, LAYER.metal, sh); }
    }
  }
}

function kundala(m, H, { at = null, r = 0.013, drop = true, col = GOLD, gem = RUBY } = {}) {
  for (const s of [-1, 1]) {
    const v0 = m.nv, x = s * (at ? at[0] - 0.0035 : (H.radial(1.632, s * 1.5, 0, -0.035) ?? 0.082) + 0.001), y = at ? at[1] + 0.005 : 1.623, z = at ? at[2] - 0.004 : -0.036, pts = [];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; pts.push([x + s * Math.abs(Math.sin(a)) * 0.002, y - r + Math.cos(a) * r, z + Math.sin(a) * r]); }
    m.tube(pts, 0.0026, 5, col, LAYER.metal, B.HEAD, { closed: true });
    if (drop) { m.ellipsoid([x, y - r * 2 - 0.005, z], [0.005, 0.008, 0.005], 7, 5, gem, LAYER.gloss, B.HEAD); m.ellipsoid([x, y - r * 2 - 0.016, z], [0.0034, 0.0044, 0.0034], 6, 4, PEARL, LAYER.gloss, B.HEAD); }
    swing(m, v0, (px, py) => (y - py) * 9);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// headwear
// ---------------------------------------------------------------------------------------------------------------------
/** The mor-pankh: quill, a fringe of barbs and the eye in its rings; stands at `at`, leaning by `lean` (radians). */
/** Marks a finished range as free to swing: k(x, y, z) 0 fixed .. 1 free. */
function swing(m, v0, k) { for (let i = v0; i < m.nv; i++) { const a = m.mask[i * 4 + 3], s = clamp01(k(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2])); m.mask[i * 4 + 3] = Math.floor(a / 48 + 0.02) * 48 + Math.round(47 * s); } }
function morPankh(m, at, { len = 0.17, lean = 0.22, back = 0.16, wide = 1, bone = B.HEAD } = {}) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(back, 0, -lean)), v = new THREE.Vector3();
  const T = (x, y, z) => { v.set(x, y, z).applyQuaternion(q); return [at[0] + v.x, at[1] + v.y, at[2] + v.z]; };
  const v00 = m.nv, bronze = rgb('#8a6a26'), green = rgb('#2f7a3a'), lime = rgb('#8aa83a'), teal = rgb('#1aa39a'), blue = rgb('#1c46c0'), heart = rgb('#0c1452');
  m.tube([T(0, -0.004, 0), T(0.001, len * 0.45, 0), T(0, len * 0.8, 0)], (t) => 0.0021 - t * 0.0009, 5, rgb('#d9c9a0'), LAYER.gloss, bone);
  const cy = len * 0.80, ax = 0.033 * wide, ay = 0.043;
  // barbs: fine blades fanning from the quill, longest beside the eye
  for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 30; i++) {
    const t = i / 29, y0 = len * lerp(0.14, 0.98, t), a = lerp(1.0, 0.1, t ** 1.5), L = (0.03 + 0.04 * Math.sin(Math.PI * clamp01(t * 0.8 + 0.08))) * wide;
    const ex = s * Math.sin(a) * L * 1.15, ey = y0 + Math.cos(a) * L, w = 0.0046, c = mixCol(green, bronze, (i % 3) / 2.2), z = -0.0012 + (i % 2) * 0.0008;
    const p = [T(s * 0.0006, y0 - w * 0.5, z), T(s * 0.0006, y0 + w, z), T(ex, ey, z + 0.004)], n = v.set(0, 0, -1).applyQuaternion(q);
    const id = p.map((e, k) => m.vert(e[0], e[1], e[2], n.x, n.y, n.z, k === 2 ? mixCol(c, lime, 0.4) : c, layerCode(LAYER.gloss, 0), bone));
    m.tri(id[0], id[1], id[2]);
  }
  // the eye: nested rings, the notch of the heart below its middle
  const rings = [[1.06, green], [0.94, lime], [0.8, bronze], [0.66, rgb('#c9932c')], [0.56, teal], [0.42, blue], [0.3, heart], [0, heart]];
  const n = v.set(0, 0, -1).applyQuaternion(q).clone(), nr = 22;
  let prev = null;
  rings.forEach(([k, c], j) => {
    const row = [];
    for (let i = 0; i < nr; i++) {
      const a = (i / nr) * TAU, sx = Math.cos(a), sy = Math.sin(a), notch = j >= 5 && sy < 0 ? 1 - 0.25 * G(sx, 0.35) : 1;
      const e = T(sx * ax * k, cy + sy * ay * k * notch - (j >= 4 ? 0.006 : 0), -0.003 - 0.0022 * (1 - k * k) + 0.004 * k * k);
      row.push(m.vert(e[0], e[1], e[2], n.x + sx * 0.25 * q.w, n.y, n.z, c, layerCode(LAYER.gloss, 0), bone));
    }
    if (prev) for (let i = 0; i < nr; i++) m.quad(prev[i], row[i], row[(i + 1) % nr], prev[(i + 1) % nr]);
    prev = row;
  });
  swing(m, v00, (x, y) => ((y - at[1]) / len) ** 1.6 * 0.55); (m.feathers ||= []).push([v00, m.nv]);
}
const mixCol = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// The mukut: a jewelled band following the head, its front rising in leaf-shaped plaques.
function mukut(m, H, { kind = 'kishor', y0 = 1.733, feather = true, gem = RUBY, scale = 1 } = {}) {
  const NU = 60, cz = -0.035;
  const R = []; for (let i = 0; i < NU; i++) R.push(Math.max(0.07, H.radial(y0 + 0.006, (i / NU) * TAU, 0, cz) ?? 0.09));
  for (let p = 0; p < 2; p++) { const c = R.slice(); for (let i = 0; i < NU; i++) R[i] = (c[(i + NU - 1) % NU] + 2 * c[i] + c[(i + 1) % NU]) / 4; }
  const at = (u) => R[Math.round(u * NU) % NU] + 0.011;
  const hgt = { kishor: (a) => 0.026 + 0.088 * G(a, 0.3) + 0.054 * G(Math.abs(a) - 0.72, 0.2) + 0.03 * G(Math.abs(a) - 1.28, 0.2),
    bal: (a) => 0.0125 + 0.027 * G(a, 0.2) + 0.009 * G(Math.abs(a) - 0.5, 0.13),      // (a little one's: a slim band of gold)
    royal: (a) => 0.05 + 0.095 * G(a, 0.26) + 0.066 * G(Math.abs(a) - 0.62, 0.17) + 0.05 * G(Math.abs(a) - 1.15, 0.17) + 0.036 * G(Math.abs(a) - 1.75, 0.22) + 0.03 * G(Math.abs(a) - 2.45, 0.3),
    queen: (a) => 0.016 + 0.045 * G(a, 0.22) + 0.022 * G(Math.abs(a) - 0.5, 0.16) }[kind];
  const wrap = (u) => { const a = u * TAU; return a > Math.PI ? a - TAU : a; };
  const lean = kind === 'royal' ? 0.24 : 0.16;
  const pt = (u, v, lift = 0) => { const a = wrap(u), h = hgt(a) * scale, y = y0 + 0.008 * Math.cos(a) + v * h, r = at(u) + lift + lean * v * h - 0.12 * (v * h) ** 2 * 8 * (kind === 'royal' ? 0.4 : 1); return [Math.sin(a) * r, y, cz - Math.cos(a) * r]; };
  sheet(m, NU, 7, (u, v) => pt(u, v), { closed: true, layer: LAYER.metal, axis: [0, null, cz], skin: B.HEAD, col: (u, v) => mixCol(GOLD_D, GOLD, 0.35 + 0.65 * Math.abs(Math.sin(u * NU * 0.5 + v * 5))) });
  for (const [v, r] of [[0, 0.0042], [0.012 / hgt(3) * 0.8, 0.003]]) { const p = []; for (let i = 0; i < 40; i++) p.push(pt(i / 40, Math.min(1, v), 0.001)); m.tube(p, r, 5, GOLD, LAYER.metal, B.HEAD, { closed: true }); }
  // relief: ribs rising from the band, a beaded crest
  for (let i = 0; i < 30; i++) { const u = (i + 0.5) / 30, h = hgt(wrap(u)) * scale; if (h < 0.024) continue; m.tube([pt(u, 0.3, 0.0008), pt(u, 0.62, 0.0014), pt(u, 0.93, 0.0008)], (t) => 0.0021 * (1 - 0.5 * t), 4, GOLD, LAYER.metal, B.HEAD); }
  for (let i = 0; i < 76; i++) { const p = pt(i / 76, 1, 0.0006); m.ellipsoid(p, [0.0025, 0.0025, 0.0025], 5, 3, GOLD, LAYER.metal, B.HEAD); }
  // jewels: a row on the band, a stone in each plaque, pearls along the crest
  const small = kind === 'bal', NB = small ? 34 : 26, rb = small ? 0.0026 : 0.0042;
  for (let i = 0; i < NB; i++) { const u = i / NB, p = pt(u, 0.0068 / (hgt(wrap(u)) * scale), small ? 0.0024 : 0.004); m.ellipsoid(p, [rb, rb, rb], 6, 4, small ? PEARL : [gem, PEARL, EMERALD, PEARL][i % 4], LAYER.gloss, B.HEAD); }
  const plaques = { kishor: [0, 0.72, -0.72, 1.28, -1.28], bal: [0, 0.55, -0.55], royal: [0, 0.62, -0.62, 1.15, -1.15, 1.75, -1.75], queen: [0, 0.5, -0.5] }[kind];
  for (const a of plaques) {
    const u = ((a / TAU) % 1 + 1) % 1, k = (a === 0 ? 1 : 0.68) * (small ? 0.66 : 1), p = pt(u, small ? 0.6 : 0.52, 0.004);
    m.ellipsoid(p, [0.0105 * k, 0.014 * k, 0.0065 * k], 9, 6, a === 0 ? gem : small ? PEARL : [EMERALD, SAPPHIRE][Math.abs(Math.round(a * 2)) % 2], LAYER.gloss, B.HEAD);
    const tip = pt(u, 1, 0.001); m.ellipsoid([tip[0], tip[1] + 0.004, tip[2]], [0.0048 * k + 0.001, 0.006 * k + 0.001, 0.0048 * k + 0.001], 6, 5, PEARL, LAYER.gloss, B.HEAD);
  }
  if (feather) { const u = 0.055, p = pt(u, 0.6, -0.006); morPankh(m, [p[0], p[1], p[2] + 0.006], { len: kind === 'bal' ? 0.15 : 0.19, lean: 0.24, back: 0.1 }); }
}

// The pagri: cloth wound round and round, each turn a fold lying over the last, the end hanging behind.
function pagri(m, H, { col = AC, turns = 6, y0 = 1.725, tail = 0.3, big = 1, jewel = null } = {}) {
  const cz = -0.032, rnd = mulberry32(77);
  const R0 = (a) => (H.radial(1.742, a, 0, cz) ?? 0.092) + 0.004;
  sheet(m, 28, 6, (u, v) => { const a = u * TAU, t = v * 1.5707, r = (R0(a) + 0.008) * Math.max(0, Math.cos(t)) ** 0.6 + 0.0002, f = 0.0025 * Math.sin(u * 22 * Math.PI + v * 6); return [Math.sin(a) * (r + f), y0 + 0.03 + Math.sin(t) * 0.075 * big, cz - Math.cos(a) * (r + f)]; }, { closed: true, col: mixZ(col, IV, 0.05), axis: [0, 1.7, cz], skin: B.HEAD });
  for (let k = 0; k < turns; k++) {
    const pts = [], tl = (k % 2 ? 1 : -1) * (0.012 + 0.006 * rnd()), ph = rnd() * TAU, rise = k / (turns - 1), N = 36;
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, r = R0(a) + 0.011 + 0.012 * Math.sin(rise * Math.PI) * big + 0.002 * Math.sin(a * 5 + ph); pts.push([Math.sin(a) * r, y0 + rise * 0.058 * big + Math.sin(a + ph) * tl + 0.012 * Math.cos(a), cz - Math.cos(a) * r]); }
    m.tube(pts, 0.0155 * big, 8, k % 3 === 2 ? mixZ(col, ZR, 0.35) : col, LAYER.cloth, B.HEAD, { closed: true, flat: 0.72 });
  }
  if (tail) band(m, H, [[0.02, y0 + 0.02, cz + 0.112], [0.028, y0 - 0.05, cz + 0.128], [0.03, y0 - tail * 0.6, cz + 0.142], [0.026, y0 - tail, cz + 0.15]], { width: (t) => 0.034 + 0.04 * t, n: 14, nw: 8, folds: 3, depth: 0.007, col, border: 0.06, free: () => true, out: () => [0, 0, 1], sway: (t) => t * 0.7,
    skin: (p) => { const w = smooth(1.5, 1.66, p[1]); return [B.HEAD, w, B.SPINE2, 1 - w]; } });
  if (jewel) { const z = cz - R0(0) - 0.026; m.ellipsoid([0, y0 + 0.036, z], [0.013, 0.017, 0.006], 9, 6, GOLD, LAYER.metal, B.HEAD); m.ellipsoid([0, y0 + 0.036, z - 0.005], [0.007, 0.0095, 0.004], 8, 5, jewel, LAYER.gloss, B.HEAD); }
}

// The last bone of a vertex takes what rounding leaves over: it must be the one that can spare it.
const largestLast = (w) => { let q = 0; for (let i = 2; i < w.length; i += 2) if (w[i + 1] > w[q + 1]) q = i; const e = w.length - 2; [w[q], w[q + 1], w[e], w[e + 1]] = [w[e], w[e + 1], w[q], w[q + 1]]; return w; };
// How much of a vertex hangs on the arms (0 .. 255).
const armWeight = (m, i) => { let w = 0; for (let k = 0; k < 4; k++) { const b = m.si[i * 4 + k]; if ((b >= B.CLAV_L && b <= B.HAND_L) || (b >= B.CLAV_R && b <= B.HAND_R)) w += m.sw[i * 4 + k]; } return w; };

// ---------------------------------------------------------------------------------------------------------------------
// The sari of Braj: a blouse to the elbow that closes over the waist, the cloth wound full length to the ground with its
// pleats in front, its end drawn broad across the breast to the left shoulder, a veil resting on the head and falling
// behind the arms. Loose everywhere: cloth bridges the hollows of a body, it does not follow them.
// ---------------------------------------------------------------------------------------------------------------------
/** The outline cloth takes over the trunk: r(y, azimuth) about the axis (0, -0.01). */
function outline(m, form, { y0 = 0.84, y1 = 1.44 } = {}) {
  const T = new Surf(m, [form], (x, y, z, i) => armWeight(m, i) < 90 && y > y0 - 0.03 && y < y1 + 0.03), NT = 48, NY = 49, raw = [], R = [];
  for (let e = 0; e < NT; e++) {
    const fr = Math.cos((e / NT) * TAU), k = fr > 0 ? lerp(0.35, 0.92, smooth(0.1, 0.7, fr)) : lerp(0.35, 0.7, smooth(0.1, 0.8, -fr)), c = new Float32Array(NY); for (let j = 0; j < NY; j++) c[j] = T.radial(lerp(y0, y1, j / (NY - 1)), (e / NT) * TAU) ?? 0;
    for (let j = 1; j < NY; j++) if (!c[j]) c[j] = c[j - 1];
    for (let j = NY - 2; j >= 0; j--) if (!c[j]) c[j] = c[j + 1];
    // from the fullest point to the next in one straight fall
    const h = []; for (let j = 0; j < NY; j++) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((c[b] - c[a]) * (j - a) <= (c[j] - c[a]) * (b - a)) h.pop(); else break; } h.push(j); }
    const o = new Float32Array(NY); for (let q = 0; q + 1 < h.length; q++) for (let j = h[q]; j <= h[q + 1]; j++) o[j] = lerp(c[j], lerp(c[h[q]], c[h[q + 1]], (j - h[q]) / (h[q + 1] - h[q])), k);
    raw.push(c); R.push(o);
  }
  for (let pass = 0; pass < 5; pass++) { const Q = R.map((r) => r.slice()); for (let e = 0; e < NT; e++) for (let j = 0; j < NY; j++) R[e][j] = Math.max(raw[e][j], (Q[(e + NT - 1) % NT][j] + 2 * Q[e][j] + Q[(e + 1) % NT][j] + Q[e][Math.max(0, j - 1)] + Q[e][Math.min(NY - 1, j + 1)]) / 6); }
  return (y, th) => { const f = (((th / TAU) % 1) + 1) % 1 * NT, e = Math.floor(f), g = clamp01((y - y0) / (y1 - y0)) * (NY - 1), j = Math.min(NY - 2, Math.floor(g)), at = (i) => lerp(R[i % NT][j], R[i % NT][j + 1], g - j); return lerp(at(e), at(e + 1), f - e); };
}

/** The dress form the blouse is cut on (the women's own mesh is only what shows of them: hands, arms and feet). Not drawn. */
function dressForm(child, tot) {
  const geo = loadBody(child ? 'boy' : 'kishor'), n = geo.attributes.position.count, f = new FigureMesh(n * 3, geo.index.count), form = f.addKit(geo, LAYER.skin, { keep: (r, g, b, x, y) => y > 0.8 });
  if (tot) f.warp(form, plump(tot, f.si, f.sw));
  // a woman's: narrower at the shoulder and the waist, softly fuller above
  if (!child) f.warp(form, (x, y, z, i, o) => { const t = 1 - smooth(60, 170, armWeight(f, i)), fr = smooth(0.0, -0.09, z) * Math.exp(-(((y - 1.285) / 0.075) ** 2)) * smooth(0.17, 0.09, Math.abs(x)); o[0] = x * (1 - t * (0.05 + 0.07 * Math.exp(-(((y - 1.1) / 0.09) ** 2)))); o[1] = y; o[2] = z - 0.016 * fr * t; return true; });
  f.warp(form, (x, y, z, i, o) => {      // a sloping shoulder and a slender upper arm
    const ax = Math.abs(x), a = smooth(40, 170, armWeight(f, i)), up = smooth(1.2, 1.4, y), cx = 0.203 - 0.012 * up, q = lerp(1, 0.86 - 0.08 * up, a), cap = smooth(0.1, 0.2, ax) * smooth(1.34, 1.44, y);
    o[0] = Math.sign(x) * lerp(ax, cx + (ax - 0.207) * q, a); o[1] = y - 0.016 * cap; o[2] = lerp(z, -0.012 + (z + 0.012) * q, a); return a > 0 || cap > 0;
  });
  f.renormal(form, () => 1);
  return { f, form };
}

/** Bring part of one mesh over into another: every triangle whose corners `keep` lets through. */
function graft(m, f, r, keep = () => true) {
  const v0 = m.nv, i0 = m.ni, to = new Int32Array(r.v1 - r.v0).fill(-1), P = f.pos;
  for (let t = r.i0; t < r.i1; t += 3) {
    const v = [f.idx[t], f.idx[t + 1], f.idx[t + 2]]; if (!v.every((i) => keep(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], i))) continue;
    for (const i of v) { if (to[i - r.v0] < 0) { to[i - r.v0] = m.nv; for (const [k, size] of [['pos', 3], ['nrm', 3], ['uv', 2], ['mask', 4], ['si', 4], ['sw', 4]]) for (let e = 0; e < size; e++) m[k][m.nv * size + e] = f[k][i * size + e]; m.nv++; } m.idx[m.ni++] = to[i - r.v0]; }
  }
  return { v0, v1: m.nv, i0, i1: m.ni };
}

/** Where a blouse is cut round the neck: so far from its axis, and closer behind so that it stands no lower than the nape. */
function neckLine(form, r) {
  const N = 48; let R = Array.from({ length: N }, (_, i) => { const th = (i / N) * TAU, b = smooth(0.35, -0.5, Math.cos(th)); return b > 0 ? Math.min(r, lerp(r, form.radial(1.468, th) || r, b)) : r; });
  for (let e = 0; e < 5; e++) R = R.map((v, i) => (R[(i + N - 1) % N] + 2 * v + R[(i + 1) % N]) / 4);
  return (th) => { const f = (((th / TAU) % 1) + 1) % 1 * N, i = Math.floor(f); return lerp(R[i % N], R[(i + 1) % N], f - i); };
}

/** The throat, one smooth skin from the neck out under the blouse, and the bound edge of the blouse that lies round it. */
function neckline(m, form, neck, blouse, NECK) {
  const NT = 56, RS = [], Y = [], ring = Array.from({ length: NT }, (_, i) => NECK((i / NT) * TAU)), cut = (i) => { const f = Math.floor(i); return lerp(ring[((f % NT) + NT) % NT], ring[(((f + 1) % NT) + NT) % NT], i - f); }; for (let k = 0; k < 7; k++) RS.push(-0.022 + k * 0.007);      // (radii are counted from the cut)
  // how high the shoulders stand at each distance from the axis of the neck
  for (let i = 0; i < NT; i++) { const th = (i / NT) * TAU, row = []; let y = 1.54 - 0.055 * smooth(0.1, 0.75, Math.cos(th)); for (const r of RS) { while (y > 1.34 && !((form.radial(y, th) || 0) >= ring[i] + r)) y -= 0.0015; row.push(y); } Y.push(row); }
  for (let e = 0; e < 6; e++) { const q = Y.map((r) => r.slice()); for (let i = 0; i < NT; i++) for (let k = 0; k < RS.length; k++) Y[i][k] = (q[(i + NT - 1) % NT][k] + 2 * q[i][k] + q[(i + 1) % NT][k]) / 4; }
  const at = (i, r, off) => {
    const f = clamp((r - RS[0]) / 0.007, 0, RS.length - 1.001), k = Math.floor(f), i0 = Math.floor(i), e = i - i0, A = Y[((i0 % NT) + NT) % NT], C = Y[(((i0 + 1) % NT) + NT) % NT], h0 = lerp(A[k], C[k], e), h1 = lerp(A[k + 1], C[k + 1], e);
    const g = clamp((h1 - h0) / 0.007, -3, 0.2), l = Math.hypot(g, 1), th = (i / NT) * TAU, q = cut(i) + r - (g / l) * off; return [Math.sin(th) * q, lerp(h0, h1, f - k) + off / l, -0.01 - Math.cos(th) * q];
  };
  // the blouse lies flat to its edge
  const P = m.pos; m.under ||= new Uint8Array(P.length / 3);
  for (const v of blouse.v) { const i = (Math.atan2(P[v * 3], -(P[v * 3 + 2] + 0.01)) / TAU) * NT, r = Math.hypot(P[v * 3], P[v * 3 + 2] + 0.01) - cut(i); if (Math.cos((i / NT) * TAU) < -0.4 && P[v * 3 + 1] > at(i, 0.005, 0.0068)[1]) m.under[v] = 1;      // (behind, what stands above the collar is cut away)
    const t = (1 - smooth(0.012, 0.022, r)) * smooth(-0.75, -0.2, Math.cos((i / NT) * TAU)); if (t <= 0 || P[v * 3 + 1] < 1.36) continue; const q = at(i, Math.max(r, 0), 0.0068); for (let e = 0; e < 3; e++) P[v * 3 + e] = lerp(P[v * 3 + e], q[e], t); }
  const top = (th) => lerp(1.546, 1.517, smooth(-0.2, 0.75, Math.cos(th))), stem = Array.from({ length: NT }, (_, i) => { const th = (i / NT) * TAU; return [top(th) + 0.013, top(th)].map((y) => Math.min(0.074, neck.radial(y, th, 0, -0.01, null, 0.006) || 0.058)); });
  for (let e = 0; e < 2; e++) { const q = stem.map((r) => r.slice()); stem.forEach((r, i) => { for (const k of [0, 1]) r[k] = (q[(i + NT - 1) % NT][k] + 2 * q[i][k] + q[(i + 1) % NT][k]) / 4; }); }
  const rows = 14, skin = sheet(m, NT, rows, (u, v) => {
    const i = Math.round(u * NT) % NT, th = u * TAU, [r0, r1] = stem[i], e = at(i, 0.011, 0.0012), re = Math.hypot(e[0], e[2] + 0.01), k = v * rows;
    if (k < 0.5) return [Math.sin(th) * (r0 - 0.0022), top(th) + 0.013, -0.01 - Math.cos(th) * (r0 - 0.0022)];
    // (from the neck down and out in one sweep, tangent to the neck above and to the shoulder below)
    const t = (k - 1) / (rows - 1), a = [r1 + 0.0006, top(th)], c = [re, e[1]], b0 = at(i, -0.012, 0.0012), rb = Math.hypot(b0[0], b0[2] + 0.01), b = [Math.min(r1 + 0.004, rb), Math.min(a[1] - 0.004, Math.max(e[1] + 0.004, lerp(b0[1], a[1], 0.12)))], g = 1 - t, r = g * g * a[0] + 2 * g * t * b[0] + t * t * c[0], y = g * g * a[1] + 2 * g * t * b[1] + t * t * c[1];
    return [Math.sin(th) * r, y, -0.01 - Math.cos(th) * r];
  }, { closed: true, col: [1, 0, 0], layer: LAYER.skin, skin: (p) => { const w = smooth(1.52, 1.44, p[1]); return [B.NECK, 1 - w, B.SPINE2, w]; } });
  neck.ride(skin.v0, skin.v0 + NT * 2); blouse.ride(skin.v0 + NT * (rows - 3), skin.v1);
  const E = [[-0.0075, 0.0022], [-0.007, 0.0088], [-0.002, 0.0112], [0.0075, 0.0112], [0.0115, 0.0098], [0.0125, 0.004]], edge = sheet(m, NT, E.length - 1, (u, v) => { const [r, off] = E[Math.round(v * (E.length - 1))], i = Math.round(u * NT) % NT, p = at(i, -0.004, 0), q = at(i, 0.004, 0); return at(i, (r * 0.0085) / Math.hypot(0.008, p[1] - q[1]), off); }, { closed: true, col: ZR });
  blouse.ride(edge.v0, edge.v1); return { skin, edge };
}

/**
 * A bare throat: one smooth skin from under the jaw down the neck and out over the collar bones, laid in place of the two
 * meshes that met there in a hard crease. Its lower edge lies on the body's own skin with the body's own normals.
 */
function throat(m, head, body) {
  const NT = 56, NR = 18, P = m.pos, H = new Surf(m, [head]), T = new Surf(m, [body], (x, y) => y > 1.3 && y < 1.53 && Math.abs(x) < 0.21);
  const top = (th) => lerp(1.548, 1.524, smooth(-0.2, 0.75, Math.cos(th))), ringed = (n, f) => { let R = Array.from({ length: NT }, (_, i) => f((i / NT) * TAU)); for (let e = 0; e < n; e++) R = R.map((v, i) => (R[(i + NT - 1) % NT] + 2 * v + R[(i + 1) % NT]) / 4); return R; };
  const at = (y, th) => Math.min(0.076, H.radial(y, th, 0, -0.01, null, 0.006) || 0.056), r0 = ringed(2, (th) => at(top(th) + 0.012, th)), r1 = ringed(2, (th) => at(top(th), th)), rAt = (y, th) => T.radial(y, th) || 0;
  // where it ends on the body: one round line a little way down the chest and the back, further out on the shoulders
  const re = ringed(4, (th) => Math.min(0.058 + lerp(0.034, 0.05, Math.sin(th) ** 2), rAt(1.435, th) || 1)), down = (r, th) => { let y = 1.52; while (y > 1.36 && rAt(y, th) < r) y -= 0.001; return y; }, ye = ringed(2, (th) => down(re[Math.round((th / TAU) * NT) % NT], th));
  const idx = (x, z) => (Math.atan2(x, -(z + 0.01)) / TAU) * NT, of = (R, i) => { const f = Math.floor(i); return lerp(R[((f % NT) + NT) % NT], R[(((f + 1) % NT) + NT) % NT], i - f); };
  m.under ||= new Uint8Array(P.length / 3);
  for (let v = body.v0; v < body.v1; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], i = idx(x, z); if (y > 1.36 && y > of(ye, i) - 0.002 && Math.hypot(x, z + 0.01) < of(re, i) - 0.003) m.under[v] = 1; }
  for (let v = head.v0; v < head.v1; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; const d = top((idx(x, z) / NT) * TAU) - y; if (d > 0.004) m.under[v] = 1; if (d > 0) { const k = 1 - 0.09 * smooth(0, 0.012, d); P[v * 3] = x * k; P[v * 3 + 2] = -0.01 + (z + 0.01) * k; } }      // (its old edge sinks under the new skin)
  const i0 = m.ni, r = sheet(m, NT, NR, (u, v) => {
    const i = Math.round(u * NT) % NT, th = u * TAU, k = v * NR, on = (q, y) => [Math.sin(th) * q, y, -0.01 - Math.cos(th) * q]; if (k < 0.5) return on(r0[i] - 0.0016, top(th) + 0.012);
    const t = (k - 1) / (NR - 1), g = 1 - t, a = [r1[i] + 0.0004, top(th)], c = [re[i], ye[i]], slope = clamp((down(c[0] - 0.012, th) - c[1]) / 0.012, 0.12, 2.4), br = Math.min(a[0] + 0.004, c[0] - 0.006), b = [br, clamp(c[1] + slope * (c[0] - br), c[1] + 0.004, a[1] - 0.006)];
    return on(g * g * a[0] + 2 * g * t * b[0] + t * t * c[0], g * g * a[1] + 2 * g * t * b[1] + t * t * c[1]);
  }, { closed: true, col: [1, 0, 0], layer: LAYER.skin, skin: (p) => { const w = smooth(1.52, 1.45, p[1]); return [B.NECK, 1 - w, B.SPINE2, w]; } });
  H.ride(r.v0, r.v0 + NT * 2); T.ride(r.v0 + NT * (NR - 3), r.v1);
  for (let i = r.v0; i < r.v0 + NT * 2; i++) { const q = H.snap([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], 0); for (let e = 0; e < 3; e++) m.nrm[i * 3 + e] = Math.round(q.n[e] * 127); }
  for (let i = r.v0 + NT * Math.round(NR * 0.55); i < r.v0 + NT * (NR - 1); i++) { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], q = T.snap(p, 0.001); if ((p[0] - q.p[0]) * q.n[0] + (p[1] - q.p[1]) * q.n[1] + (p[2] - q.p[2]) * q.n[2] < 0) for (let e = 0; e < 3; e++) P[i * 3 + e] = q.p[e]; }
  for (let i = r.v0 + NT * (NR - 1); i < r.v1; i++) { const q = T.snap([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], i >= r.v0 + NT * NR ? 0.0002 : 0.0008); for (let e = 0; e < 3; e++) { P[i * 3 + e] = q.p[e]; m.nrm[i * 3 + e] = Math.round(q.n[e] * 127); } }
  return { ...r, i0, i1: m.ni };
}

function saree(m, body, { sleeve = 1.065, hem = 0.03, full = 1, wide = 1, gored = null } = {}, { child = false, tot = 0, head = null } = {}) {
  const P = m.pos, { f, form } = dressForm(child, tot), rad = outline(f, form), NECK = neckLine(new Surf(f, [form], (x, y) => y > 1.3), child ? 0.097 : 0.089);
  // ---- the blouse, cut on the form and brought over
  const v0 = m.nv, i0 = m.ni, low = (x, y) => (Math.abs(x) > 0.165 && y < 1.3 ? sleeve : 0.985);     // (cut in one round about the neck)
  f.shell(form, { thick: 0.0075, col: AC, layer: LAYER.cloth, inside: (x, y, z) => y > low(x, y) && y < 1.53 && (y < 1.4 || Math.hypot(x, z + 0.01) > NECK(Math.atan2(x, -(z + 0.01)))),
    cut: (p) => { p[1] = clamp(p[1], low(p[0], p[1]), 1.53); if (p[1] > 1.4) { const l = Math.hypot(p[0], p[2] + 0.01) || 1, r = NECK(Math.atan2(p[0], -(p[2] + 0.01))); if (l < r) { p[0] *= r / l; p[2] = -0.01 + ((p[2] + 0.01) * r) / l; } } return true; } });
  graft(m, f, { v0: form.v1, v1: f.nv, i0: form.i1, i1: f.ni });
  for (let i = v0; i < m.nv; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], w = armWeight(m, i), arm = smooth(60, 150, w);
    if (Math.abs(x) > 0.14 && y < 1.4 && arm > 0) { const k = smooth(1.4, 1.2, y) * arm, cx = Math.sign(x) * 0.207, dx = x - cx, dz = z + 0.012, l = Math.hypot(dx, dz) || 1, r = 0.0045 * k * smooth(1.05, 1.16, y) + 0.001 * k + 0.0014 * k * Math.sin(y * 90 + Math.atan2(dz, dx) * 2); P[i * 3] = x + (dx / l) * r; P[i * 3 + 2] = z + (dz / l) * r; }
    const t = smooth(1.45, 1.37, y) * (1 - arm); if (t > 0) { const th = Math.atan2(x, -(z + 0.01)), l = Math.hypot(x, z + 0.01) || 1, q = Math.max(l, lerp(l, rad(y, th) + 0.006, t)); P[i * 3] = (x / l) * q; P[i * 3 + 2] = -0.01 + ((z + 0.01) / l) * q; }
  }
  const blouse = { v0, v1: m.nv, i0, i1: m.ni };
  m.renormal(blouse, () => 1);
  // (its hem, a border of zari that goes wherever the sleeve goes)
  const cuff = new Surf(m, [blouse], (x, y) => Math.abs(x) > 0.15 && y < sleeve + 0.05), c0 = m.nv;
  for (const right of [true, false]) { const c = limbAt(m, [blouse], sleeve + 0.006, right); for (const [y, r] of [[sleeve + 0.002, 0.0032], [sleeve + 0.015, 0.0014]]) ring(m, c, y, { r, ease: -0.0018, col: ZR, layer: LAYER.cloth, bone: B.SPINE2, close: true, n: 28 }); }
  cuff.ride(c0, m.nv);
  const e0 = m.ni, nl = neckline(m, new Surf(f, [form], (x, y) => y > 1.3), new Surf(m, [head]), new Surf(m, [blouse], (x, y) => y > 1.38), NECK), collar = nl.edge, throatSkin = { ...nl.skin, i0: e0, i1: m.ni }; collar.i0 = e0; collar.i1 = m.ni; m.renormal(blouse, () => 1);
  const hideUnder = () => { m.under ||= new Uint8Array(P.length / 3); for (let i = body.v0; i < body.v1; i++) { const y = P[i * 3 + 1], w = armWeight(m, i); if ((w > 127 && y > sleeve + 0.03 && y < 1.45) || (w <= 127 && y > 1.0)) m.under[i] = 1; } };
  // (Shri Radha's: a gored lehenga under the same blouse; her odhani is laid later, ./vrindavan-divine.js)
  if (gored) { const skirt = lehenga(m, kit(), rad, gored); hideUnder(); return { blouse, skirt, collar, rad, top: gored.top, throat: throatSkin }; }
  // ---- the skirt: wound close at the waist, wide enough at the hem to walk in, seven pleats in front
  const top = 1.04, hip = 0.87, s0 = m.nv, si0 = m.ni;
  const fold = (th, t) => (0.0012 + 0.0125 * t ** 0.8 * full) * (0.5 * Math.sin(th * 11 + 0.8 + t * 0.7) + 0.34 * Math.sin(th * 17 - t * 1.6 + 2.1) + 0.3 * Math.sin(th * 6 + t * 1.1));
  sheet(m, 168, 34, (u, v) => {
    const th = (u - 0.5) * TAU, y0 = lerp(top, hem + 0.016 * smooth(0.9, 0.2, Math.abs(th)), v), y = y0, t = clamp01((hip - y) / (hip - hem)), at = rad(Math.max(hip, y), th);
    const fr = Math.exp(-((th / 0.5) ** 4)), s = Math.sin(((th + 0.5) / 1.0) * 7 * TAU), kn = Math.sign(s) * Math.abs(s) ** 0.62;
    const flare = t * (0.050 + 0.018 * Math.abs(Math.sin(th)) + 0.022 * smooth(1.6, 2.8, Math.abs(th))) * full, r = at + 0.012 + flare + fold(th, t) * (1 - fr) + fr * (0.004 + (0.0022 + 0.0062 * smooth(-0.1, 0.9, t)) * kn + 0.012 * t);
    return [Math.sin(th) * r + fr * Math.cos(((th + 0.5) / 1.0) * 7 * TAU) * 0.0022 * t, y, -0.01 - Math.cos(th) * r];
  }, { closed: true, col: (u, v) => (v > 0.955 || (v > 0.918 && v < 0.93) ? ZR : P1), sway: (u, v) => 0.5 * smooth(0.3, 1, v), skin: (p) => hung(legSkin(p, 3.2), 0.34) });
  // (a drawn cord of zari where it is tucked in)
  const cord = []; for (let i = 0; i < 48; i++) { const th = (i / 48) * TAU, t = th > Math.PI ? th - TAU : th, r = rad(top, th) + 0.0135 + 0.0062 * Math.exp(-((t / 0.5) ** 4)); cord.push([Math.sin(th) * r, top, -0.01 - Math.cos(th) * r]); } m.tube(cord, 0.0036, 5, ZR, LAYER.cloth, [B.HIPS, 0.6, B.SPINE, 0.4], { closed: true });
  const skirt = { v0: s0, v1: m.nv, i0: si0, i1: m.ni };
  // ---- its end: from the right hip broad across waist and breast, gathered on the left shoulder, falling behind
  const on = new Surf(m, [blouse, collar, skirt], (x, y, z, i) => (i >= collar.v0 && i < collar.v1 ? true : i < blouse.v1 ? armWeight(m, i) < 120 || (y > 1.35 && Math.abs(x) < 0.215) : y > 0.9)), p0 = m.nv, pi0 = m.ni;
  const W = [[0, 0.13], [0.15, 0.185], [0.3, 0.235], [0.42, 0.205], [0.55, 0.142], [0.66, 0.112], [1, 0.14]], width = (t) => { let k = 1; while (k < W.length - 1 && t > W[k][0]) k++; return wide * lerp(W[k - 1][1], W[k][1], clamp01((t - W[k - 1][0]) / (W[k][0] - W[k - 1][0]))); };
  m.bare = true;      // (nothing is drawn under it)
  band(m, on, [[0.13, 1.0, 0.1], [0.172, 1.032, 0.0], [0.118, 1.082, -0.12], [0.03, 1.2, -0.15], [-0.054, 1.32, -0.14], [-0.112, 1.418, -0.082], [-0.143, 1.462, 0.0], [-0.134, 1.42, 0.075], [-0.105, 1.28, 0.1], [-0.1, 1.1, 0.1]],
    { width, n: 84, nw: 26, folds: 6, depth: 0.0052, off: 0.0112, col: P1, border: 0.03 });
  m.bare = false;
  hideUnder();      // (what the cloth hides is not drawn: it can never break through)
  return { blouse, skirt, pallu: { v0: p0, v1: m.nv, i0: pi0, i1: m.ni } };
}

// The veil: it lies on the head from the parting back, rests on the shoulders and falls behind the arms.
function odhani(m, H, S, over, { col = AC, back = 0.72, edge = 0.34, off = 0.012, ease = 0.016 } = {}) {
  const nu = 48, nv = 40, C = [0, 1.7, -0.03];
  const headR = (dx, dy, dz) => {
    // distance from the head's centre to the hair along a direction: nearest vertices by angle
    let best = 0;
    for (const i of H.v) { const x = m.pos[i * 3] - C[0], y = m.pos[i * 3 + 1] - C[1], z = m.pos[i * 3 + 2] - C[2], l = Math.hypot(x, y, z); if (l > 0.03 && (x * dx + y * dy + z * dz) / l > 0.965 && l > best) best = l; }
    return best || 0.1;
  };
  const lines = [];
  for (let i = 0; i <= nu; i++) {
    const s = (i / nu) * 2 - 1, as = Math.abs(s), pts = [], beta = s * 1.62;
    // over the head: a sweep from the front edge over the crown and down behind; the outer lines run past the ears
    for (const al of [-edge - 0.2 * as * as, 0.05, 0.75, 1.35]) {
      const a = al * (1 - 0.55 * as ** 3) + 0.3 * as ** 3, d = [Math.sin(beta), Math.cos(beta) * Math.cos(a), Math.cos(beta) * Math.sin(a) + 0.12 * as], l = Math.hypot(...d);
      d[0] /= l; d[1] /= l; d[2] /= l; const r = headR(d[0], d[1], d[2]) + off; pts.push([C[0] + d[0] * r, C[1] + d[1] * r, C[2] + d[2] * r]);
    }
    // the neck, the shoulder, the back: its edge lies on the shoulder's crest and slips behind the arm
    const ways = (w) => [Math.sin(Math.PI - s * w), Math.cos(Math.PI - s * w)], yb = back + 0.07 * as ** 5; let [sn, cs] = ways(1.52);
    pts.push([sn * 0.108, lerp(1.565, 1.575, as), -0.03 - cs * 0.112 - 0.012 * as ** 4]);
    [sn, cs] = ways(1.2); pts.push([sn * 0.166, lerp(1.45, 1.478, smooth(0.45, 0.95, as)), -0.012 - cs * 0.142 - 0.022 * as ** 6]);
    for (const t of [0.1, 0.34, 0.66, 1]) { const w = lerp(1.08, 0.98, t), th = Math.PI - s * w, y = lerp(1.41, yb, t), arm = 0.3 * smooth(0.75, 1, as) * smooth(0.05, 0.3, t); [sn, cs] = ways(w); const r = Math.max(S.radial(clamp(y, 0.62, 1.4), th) ?? 0.15, S.radial(clamp(y + 0.05, 0.62, 1.4), th) ?? 0.15, 0.125) + ease + 0.02 * t; pts.push([sn * r, y, -0.01 - cs * r + 0.062 * arm]); }      // (behind the arm, not through it)
    lines.push(spline(pts, nv));
  }
  // it lies over whatever is worn on the shoulders, and is one soft sheet again after
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const l = lines[i], p = l[j], as = Math.abs((i / nu) * 2 - 1); if (p[1] > 1.51 || p[1] < 0.9) continue;
      if (as < 0.72) { const th = Math.atan2(p[0], -(p[2] + 0.01)), d = Math.hypot(p[0], p[2] + 0.01), R = over.radial(Math.min(p[1], 1.45), th), k = R ? lerp(1, Math.max(1, (R + 0.011) / d), smooth(1.51, 1.45, p[1])) : 1; l[j] = [p[0] * k, p[1], -0.01 + (p[2] + 0.01) * k]; continue; }
      const q = over.snap(p, 0.009), h = (p[0] - q.p[0]) * q.n[0] + (p[1] - q.p[1]) * q.n[1] + (p[2] - q.p[2]) * q.n[2], k = smooth(1.51, 1.48, p[1]); if (h < 0 && h > -0.05) l[j] = p.map((x, e) => lerp(x, q.p[e], k));
    }
    if (pass < 3) { const L = lines.map((l) => l.map((p) => p.slice())); for (let i = 1; i < nu; i++) for (let j = 1; j < nv; j++) if (L[i][j][1] < 1.6) for (let e = 0; e < 3; e++) lines[i][j][e] = (4 * L[i][j][e] + L[i - 1][j][e] + L[i + 1][j][e] + L[i][j - 1][e] + L[i][j + 1][e]) / 8; }
  }
  const i0 = m.ni, veil = sheet(m, nu, nv, (u, v) => {
    const l = lines[Math.round(u * nu)][Math.round(v * nv)], k = smooth(0.42, 0.95, v), f = k * (0.0085 * Math.sin(u * 13 * Math.PI + v * 1.4) + 0.004 * Math.sin(u * 23 * Math.PI + 1.2));
    const a = Math.atan2(l[0], -(l[2] + 0.01)); return [l[0] + Math.sin(a) * f, l[1], l[2] - Math.cos(a) * f];
  }, { col: (u, v) => (u < 0.03 || u > 0.97 || v > 0.965 || v < 0.03 ? ZR : col), axis: [0, 1.35, -0.02], sway: (u, v) => smooth(0.5, 1, v) * 0.7,
    skin: (p) => { const h = smooth(1.52, 1.62, p[1]), n = smooth(1.45, 1.52, p[1]) * (1 - h), b = 1 - h - n, lo = smooth(1.2, 0.95, p[1]); return largestLast([B.HEAD, h, B.NECK, n, B.SPINE2, b * (1 - lo), B.SPINE, b * lo]); } });
  // (where it rests on the shoulder it goes with the shoulder)
  for (let i = veil.v0; i < veil.v1; i++) { const x = Math.abs(m.pos[i * 3]), y = m.pos[i * 3 + 1]; if (y > 1.4 && y < 1.525 && x > 0.115) m.copySkin(i, over.near(m.pos[i * 3], y, m.pos[i * 3 + 2])); }
  return { ...veil, i0, i1: m.ni };
}

/** Everything a veil covers behind lies a finger's breadth under it: hair, blouse and chains may not come through. */
function underVeil(m, veil, { gap = 0.012 } = {}) {
  const V = new Surf(m, [veil]), P = m.pos;
  for (let i = 0; i < m.nv; i++) {
    if (i >= veil.v0 && i < veil.v1) continue; const y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y < 0.7 || y > 1.72 || z < (y > 1.45 ? -0.045 : 0.0) || m.mask[i * 4 + 3] < 48) continue;
    const x = P[i * 3], r = Math.hypot(x, z + 0.01), th = Math.atan2(x, -(z + 0.01)), v = V.radial(y, th), g = gap + (m.mask[i * 4 + 3] >= 96 && m.mask[i * 4 + 3] < 144 ? 0.014 * smooth(1.68, 1.6, y) : 0); if (!v || r <= v - g) continue;   // (hair turns with the head more than the cloth at the neck does)
    if (armWeight(m, i) > 127 && r > v + 0.02) continue; const k = (v - g) / r; P[i * 3] = x * k; P[i * 3 + 2] = -0.01 + (z + 0.01) * k;
  }
}

// A long plait down the back, tied with jasmine; `len` metres from the nape.
function braid(m, S, { len = 0.5, flowers = true, x = 0, tassel = GOLD } = {}) {
  const d0 = m.nv, n = 54, turns = len * 15, pts = [[], [], []], mid = [], rest = (y) => { let r = 0; for (let k = -3; k <= 3; k++) r += Math.max(0.07, S.radial(clamp(y + k * 0.016, 0.9, 1.44), Math.PI) ?? 0.1) / 7; return r; };
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = 1.65 - t * len, zc = lerp(0.046, -0.01 + rest(y) + 0.024, smooth(1.64, 1.45, y)), xc = x * smooth(0, 0.4, t);
    mid.push([xc, y, zc]);
    for (let k = 0; k < 3; k++) { const a = t * turns * TAU + (k * TAU) / 3; pts[k].push([xc + Math.sin(a) * 0.0115 * (1 - t * 0.45), y, zc + Math.cos(a) * 0.0065]); }
  }
  const sk = (t, p) => { const h = smooth(1.5, 1.6, p[1]), lo = smooth(1.3, 1.1, p[1]); return h > 0.98 ? B.HEAD : [B.HEAD, h, B.SPINE2, (1 - h) * (1 - lo), B.SPINE, (1 - h) * lo]; };
  for (let k = 0; k < 3; k++) m.tube(pts[k], (t) => 0.0105 * (1 - t * 0.5), 7, [0, 0, 0], LAYER.hair, sk, { flat: 0.85, sway: (t) => t * 0.55 });
  if (flowers) for (let i = 3; i < n; i += 3) { const p = mid[i], a = i * 1.1; m.ellipsoid([p[0] + Math.sin(a) * 0.009, p[1], p[2] + 0.012], [0.0065, 0.006, 0.005], 6, 3, FLOWERS.jasmine, LAYER.matte, sk(i / n, p)); }
  const e = mid[n]; m.ellipsoid([e[0], e[1] - 0.012, e[2]], [0.009, 0.014, 0.009], 7, 5, tassel, LAYER.metal, B.SPINE); m.tube([[e[0], e[1] - 0.02, e[2]], [e[0], e[1] - 0.06, e[2] + 0.004]], (t) => 0.006 + t * 0.005, 6, RUBY, LAYER.matte, B.SPINE, { sway: 0.6 });
  (m.detail ||= []).push([d0, m.nv]);
}

// Long hair falling in waves from under the crown over the nape and shoulders: flattened locks laid in three layers.
//   from / to: azimuths (0 front, PI back), len: how far below the shoulder line the longest locks reach
function locks(m, H, { from = 1.15, layers = [[1.752, 24, 1.4], [1.735, 22, 1.46], [1.7, 16, 1.51]], thick = 0.0078, wave = 0.008, seed = 3 } = {}) {
  const rnd = mulberry32(seed);
  layers.forEach(([y0, n, yEnd], L) => {
    for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
      const a0 = lerp(from + 0.04 * L, Math.PI - 0.02, (k + 0.25 + 0.5 * rnd()) / n), y1 = yEnd + (rnd() - 0.5) * 0.05 - 0.02 * smooth(1.6, 2.6, a0), ph = rnd() * TAU, tw = 2.1 + rnd() * 1.1, pts = [];
      const N = 17, spread = 0.02 + 0.03 * smooth(2.6, 1.3, a0);
      for (let i = 0; i <= N; i++) {
        const t = i / N, y = lerp(y0, y1, t), scalp = (H.radial(Math.max(1.585, y), s * a0, 0, -0.035) ?? 0.085) + 0.0005 + 0.002 * (2 - L);
        // follows the head, then falls clear of the neck onto the shoulders and the back
        const fall = smooth(1.62, 1.5, y), sh = smooth(1.52, 1.44, y), a = a0 + Math.sin(t * TAU * tw * 0.5 + ph) * 0.05 * t;
        const back = Math.max(0, -Math.cos(a)), r = lerp(scalp, 0.088 + spread * 0.6, fall) + sh * (0.012 + 0.034 * back) + wave * smooth(0.25, 0.8, t) * Math.sin(t * TAU * tw + ph);
        const w = wave * 1.1 * smooth(0.2, 0.8, t) * Math.cos(t * TAU * tw + ph * 1.3);
        pts.push([s * (Math.sin(a) * r + Math.cos(a) * w), y, -0.035 - Math.cos(a) * r * 1.04 + Math.sin(a) * w]);
      }
      m.tube(pts, (t) => thick * (0.55 + 0.75 * Math.sin(Math.PI * clamp01(0.12 + t * 0.6))) * (1 - 0.82 * smooth(0.72, 1, t)), 6, [0, 0, 0], LAYER.hair, (t, p) => { const h = smooth(1.5, 1.6, p[1]); return h > 0.98 ? B.HEAD : [B.HEAD, h * 0.8 + 0.2 * (1 - h), B.NECK, (1 - h) * 0.45, B.SPINE2, (1 - h) * 0.35 + h * 0.2]; }, { flat: 0.6, sway: (t) => smooth(0.4, 1, t) * 0.5 });
    }
  });
}

// Ringlets beside the ears and at the brow (Bal Gopal's curls), and the top-knot his feather stands in.
function curls(m, H, head, { side = 3, len = 0.09, knot = true } = {}) {
  const d0 = m.nv;
  for (const s of [-1, 1]) for (let k = 0; k < side; k++) for (const e of [0, 1]) {
    // (two strands turning round each other make one soft curl)
    const a = s * (1.05 + k * 0.28), r = (H.radial(1.695, a, 0, -0.035) ?? 0.085) + 0.004, x = Math.sin(a) * r, z = -0.035 - Math.cos(a) * r, L = len * (1 - k * 0.12) * (e ? 0.86 : 1), pts = [];
    for (let i = 0; i <= 26; i++) { const t = i / 26, q = t * TAU * 1.7 + k * 1.3 + e * 0.85, w = 0.0062 * smooth(0, 0.35, t) * (1 - 0.35 * t); pts.push([x + Math.cos(q) * w + s * 0.004 * t, 1.705 - t * L, z + Math.sin(q) * w]); }
    m.tube(pts, (t) => 0.0038 * (1 - t * 0.62) * smooth(0, 0.08, t + 0.03), 6, [0, 0, 0], LAYER.hair, B.HEAD, { sway: (t) => t * 0.3 });
  }
  if (knot) {
    // tied on this very head: its height and slope are read off the skull, and the first coil lies in the hair
    const crown = (z) => { let top = 0; for (let i = head.v0; i < head.v1; i++) if (Math.hypot(m.pos[i * 3], m.pos[i * 3 + 2] - z) < 0.016) top = Math.max(top, m.pos[i * 3 + 1]); return top || 1.785; };
    const cz = 0.004, y0 = crown(cz) + 0.006, tilt = clamp((crown(cz - 0.03) - crown(cz + 0.03)) / 0.06, -0.2, 0.75) * 0.85, at = (x, y, z) => [x, y0 + y - tilt * z, cz + z + tilt * y * 0.6];
    // a small soft bun: the hair gathered up all round and turned in on itself at the top
    m.ellipsoid(at(0, 0.012, 0), [0.0335, 0.0235, 0.0335], 14, 9, [0, 0, 0], LAYER.hair, B.HEAD);
    for (let k = 0; k < 15; k++) { const a0 = (k / 15) * TAU, pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, f = lerp(-0.35, 1.5, t), a = a0 + 1.25 * t * t, r = Math.cos(f) * 0.0355; pts.push(at(Math.cos(a) * r, 0.012 + Math.sin(f) * 0.0262, Math.sin(a) * r)); } m.tube(pts, (t) => 0.0062 * (1 - 0.55 * t), 6, [0, 0, 0], LAYER.hair, B.HEAD, { flat: 0.7 }); }
    const b = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; b.push(at(Math.cos(a) * 0.0425, 0.004, Math.sin(a) * 0.0425)); }
    m.tube(b, 0.0042, 5, GOLD, LAYER.metal, B.HEAD, { closed: true });
    for (let i = 0; i < 11; i++) { const a = -1.4 + i * 0.28; m.ellipsoid(at(Math.sin(a) * 0.047, 0.01, -Math.cos(a) * 0.047), [0.0068, 0.0068, 0.0055], 6, 4, i % 2 ? FLOWERS.jasmine : FLOWERS.marigold, LAYER.matte, B.HEAD); }
  }
  return d0;
}

// ---------------------------------------------------------------------------------------------------------------------
// things in the hand (each rides one of the rig's free bones; modelled about that bone's origin)
// ---------------------------------------------------------------------------------------------------------------------
export const PROP_SLOT = { flute: XB.PROP_R, lathi: XB.PROP_R, thali: XB.PROP_R, makhan: XB.PROP_R, strand: XB.PROP_R, danda: XB.PROP_R, sceptre: XB.PROP_R, pot: XB.PROP_L, headPot: XB.UMB, lotus: XB.PROP_L };
function potShape(m, bone, k, col, { cloth = null, butter = false } = {}) {
  const pr = [[0.02, 0], [0.07, 0.004], [0.118, 0.045], [0.132, 0.09], [0.118, 0.138], [0.078, 0.172], [0.062, 0.186], [0.066, 0.198], [0.079, 0.205], [0.074, 0.209], [0.058, 0.2]];
  m.lathe([0, 0, 0], pr.map(([r, h]) => [r * k, h * k]), 22, col, LAYER.matte, bone, { colAt: (i) => (i === 4 || i === 7 ? [col[0] * 1.25, col[1] * 1.2, col[2] * 1.15] : i > 9 ? [col[0] * 0.4, col[1] * 0.4, col[2] * 0.4] : col) });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; m.ellipsoid([Math.cos(a) * 0.131 * k, 0.098 * k, Math.sin(a) * 0.131 * k], [0.0055 * k, 0.0055 * k, 0.0055 * k], 5, 3, PEARL, LAYER.matte, bone); }
  if (butter) { m.ellipsoid([0, 0.2 * k, 0], [0.06 * k, 0.026 * k, 0.06 * k], 12, 6, rgb('#f6ecd2'), LAYER.gloss, bone); m.ellipsoid([0.018 * k, 0.218 * k, -0.01 * k], [0.026 * k, 0.018 * k, 0.024 * k], 8, 5, rgb('#f9f0da'), LAYER.gloss, bone); }
  if (cloth) m.lathe([0, 0.2 * k, 0], [[0.076 * k, 0.004], [0.05 * k, 0.012], [0, 0.015]], 16, cloth, LAYER.matte, bone);
}
function prop(m, kind) {
  const bone = PROP_SLOT[kind];
  if (kind === 'flute') {
    // along x, mouth hole at the origin; the long end to +x
    const bam = rgb('#b98a4a'), dark = rgb('#5e3f1e'), L0 = -0.1, L1 = 0.42;
    m.tube([[L0, 0, 0], [(L0 + L1) / 2, 0, 0], [L1, 0, 0]], 0.0095, 10, bam, LAYER.gloss, bone);
    for (const x of [L0 + 0.008, -0.035, 0.05, 0.2, 0.35, L1 - 0.01]) m.tube([[x - 0.006, 0, 0], [x + 0.006, 0, 0]], 0.0106, 10, x === 0.2 ? RUBY : dark, LAYER.matte, bone);
    for (const x of [0, 0.115, 0.14, 0.165, 0.225, 0.25, 0.275]) m.ellipsoid([x, 0.0089, -0.0015], [0.0042, 0.0015, 0.0038], 7, 3, rgb('#1c120a'), LAYER.matte, bone);
    for (const k of [0, 1]) { m.tube([[L1 - 0.012, -0.008, 0], [L1 - 0.01 + k * 0.012, -0.05, 0.004], [L1 - 0.006 + k * 0.016, -0.085, 0]], 0.0018, 4, RUBY, LAYER.matte, bone, { sway: 0.6 }); m.ellipsoid([L1 - 0.006 + k * 0.016, -0.093, 0], [0.006, 0.012, 0.006], 6, 4, k ? GOLD : RUBY, LAYER.matte, bone); }
  } else if (kind === 'lathi') {
    m.tube([[0, 0.42, 0], [0.004, 0, 0.002], [0, -0.52, 0], [0.003, -0.94, 0]], 0.0125, 8, rgb('#8a6236'), LAYER.gloss, bone);
    for (const y of [0.4, 0.1, -0.3, -0.7]) m.tube([[0, y - 0.006, 0], [0, y + 0.006, 0]], 0.0145, 8, rgb('#5e3f22'), LAYER.matte, bone);
  } else if (kind === 'danda') {
    m.tube([[0, 0.5, 0], [0, -0.3, 0], [0, -1.02, 0]], 0.0135, 9, rgb('#6e2420'), LAYER.gloss, bone);
    m.lathe([0, 0.5, 0], [[0.016, -0.01], [0.024, 0.0], [0.018, 0.016], [0.034, 0.04], [0.04, 0.066], [0.03, 0.094], [0.012, 0.112], [0.006, 0.13], [0, 0.146]], 14, GOLD, LAYER.metal, bone);
    m.lathe([0, -1.03, 0], [[0, -0.004], [0.018, 0], [0.018, 0.04], [0.014, 0.05]], 10, GOLD, LAYER.metal, bone);
  } else if (kind === 'sceptre') {
    m.tube([[0, 0.3, 0], [0, 0, 0], [0, -0.32, 0]], (t) => 0.012 - 0.002 * Math.abs(t - 0.5), 9, GOLD, LAYER.metal, bone);
    m.lathe([0, 0.3, 0], [[0.013, -0.01], [0.026, 0.008], [0.036, 0.036], [0.03, 0.062], [0.012, 0.08], [0, 0.092]], 14, GOLD, LAYER.metal, bone); m.ellipsoid([0, 0.337, -0.034], [0.011, 0.013, 0.006], 8, 5, RUBY, LAYER.gloss, bone);
  } else if (kind === 'thali') {
    m.lathe([0, 0, 0], [[0, 0], [0.12, 0.001], [0.142, 0.014], [0.146, 0.016], [0.142, 0.019], [0.12, 0.006], [0, 0.005]], 26, rgb('#d9a441'), LAYER.metal, bone);
    m.lathe([0, 0.005, 0], [[0.012, 0], [0.024, 0.008], [0.03, 0.02], [0.026, 0.021], [0.018, 0.013], [0, 0.012]], 12, rgb('#a9582c'), LAYER.matte, bone);
    m.ellipsoid([0, 0.04, -0.012], [0.005, 0.015, 0.005], 7, 6, rgb('#ffd98a'), LAYER.gloss, bone);
    for (let i = 0; i < 11; i++) { const a = i * 0.7 + 0.4, r = 0.062 + (i % 3) * 0.02; m.ellipsoid([Math.cos(a) * r, 0.014, Math.sin(a) * r], [0.013, 0.008, 0.013], 7, 3, [FLOWERS.marigold, FLOWERS.rose, FLOWERS.jasmine][i % 3], LAYER.matte, bone); }
  } else if (kind === 'makhan') {
    m.ellipsoid([0, 0.004, 0], [0.026, 0.02, 0.026], 12, 8, rgb('#f8efd8'), LAYER.gloss, bone); m.ellipsoid([0.008, 0.017, -0.004], [0.015, 0.012, 0.014], 8, 6, rgb('#fbf4e2'), LAYER.gloss, bone);
  } else if (kind === 'strand') {
    const pts = spline([[-0.15, 0, 0], [-0.08, -0.05, -0.01], [0, -0.08, -0.012], [0.08, -0.05, -0.01], [0.15, 0, 0]], 26);
    pts.forEach((p, i) => m.ellipsoid(p, [0.0105, 0.0105, 0.009], 7, 4, [FLOWERS.marigold, FLOWERS.marigold, FLOWERS.jasmine][i % 3], LAYER.matte, bone));
  } else if (kind === 'pot') potShape(m, bone, 0.72, rgb('#a85a34'), { butter: true });
  else if (kind === 'headPot') {
    m.lathe([0, 0, 0], [[0.03, -0.012], [0.062, -0.004], [0.066, 0.012], [0.045, 0.02]], 16, rgb('#c23a34'), LAYER.matte, bone);
    const v0 = m.nv; potShape(m, bone, 0.98, rgb('#b3683c'), { cloth: null }); for (let i = v0; i < m.nv; i++) m.pos[i * 3 + 1] += 0.008;
    const v1 = m.nv; potShape(m, bone, 0.66, rgb('#c07a48'), { cloth: rgb('#e6d8b6') }); for (let i = v1; i < m.nv; i++) m.pos[i * 3 + 1] += 0.206;
  } else if (kind === 'lotus') {
    m.tube([[0, -0.16, 0], [0, 0, 0], [0.004, 0.07, 0]], 0.0035, 6, FLOWERS.leaf, LAYER.gloss, bone);
    for (let ringI = 0; ringI < 3; ringI++) for (let i = 0; i < 8 - ringI; i++) { const a = (i / (8 - ringI)) * TAU + ringI * 0.4, o = 0.9 - ringI * 0.3, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -o))); const d = new THREE.Vector3(0, 0.03, 0).applyQuaternion(q); m.ellipsoid([d.x, 0.074 + d.y, d.z], [0.011, 0.031, 0.0035], 7, 6, mixCol(FLOWERS.lotus, PEARL, ringI * 0.25), LAYER.matte, bone, q); }
    m.ellipsoid([0, 0.085, 0], [0.009, 0.007, 0.009], 7, 4, FLOWERS.yellow, LAYER.matte, bone);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Looks. body: man | boy | woman | girl. dress: how it is clothed (DRESS below). pal: [primary, accent, zari, ivory,
// roughness, sheen, zari gloss] (dhoti or skirt, uttariya or blouse, borders, small linings). `tint` is the complexion.
// ---------------------------------------------------------------------------------------------------------------------
const SHYAMA = '#7aa0cd', SHYAM_GHAN = '#6394d6', BAL_GAURA = '#f7dcc4', GAURA = '#f3d3b4', WHEAT = '#dcb493', DUSK = '#cbab96', HAIR = '#2a2422', HAIR_B = '#3a2c24';
export const VRINDAVAN_LOOKS = {
  // ---- the divine family
  'kishor-krishna': { divine: 'krishna', silk: { meena: '#b3263a', pitch: 0.044, show: 0.9 }, head_: 'kishor', frame: 'kishor', style: 'kishor', lash: 1.15, body: 'man', name: 'Kishor Krishna', hs: 0.985, bw: 0.95, tint: SHYAM_GHAN, hair: 'hair_man_sober', hairCol: '#2a1f1e', mass: 0.4, seed: 5, face: { brow: 0.4, noseL: 0.62, noseW: 0.95, bridge: 0.8, smile: 0.6, lips: 1.25, chin: 0.7, jaw: 0.965, eye: 1.05 }, head: { browTh: 0.0046, browArch: 0.0042, browY: 1.688, browDen: 0.95, jaw: -0.02 },
    pal: ['#f0ae1e', '#c23a34', '#f3cf6e', '#f08c2c', 0.4, 0.62, 0.8], pagri: {}, tilak: 'urdhva', dhoti: { hem: 0.17 }, uttariya: { style: 'cross', len: 1.15 }, sash: { belt: true, side: 1 },
    haar: [{ drop: 1.375, wide: 0.074, pendant: SAPPHIRE }, { drop: 1.27, wide: 0.082, bead: 0.0052 }], garland: { drop: 0.86, r: 0.0118, seq: ['marigold', 'jasmine', 'tulsi', 'rose', 'jasmine', 'yellow', 'tulsi', 'jasmine'] }, orn: { bajuband: 1, kada: 3, payal: 1 }, props: ['flute'] },
  'bal-krishna': { head_: 'bal', frame: 'bal', style: 'ringlets', lash: 1.0, iris: 0.65, blush: 0.34, body: 'boy', name: 'Bal Krishna', hs: 0.74, bw: 1.0, tot: 1, tint: BAL_GAURA, hair: 'hair_boy_neat', hairCol: '#2c211e', mass: 0.75, seed: 11, face: { smile: 0.7 }, head: { browArch: 0.0036, browTh: 0.004, browY: 1.688 },
    pal: ['#f0b020', '#d9483c', '#f6d47a', '#fbe9b8', 0.42, 0.6, 0.8], crown: { kind: 'bal' }, curls: { side: 2, len: 0.062 }, tilak: 'urdhva', kundala: 1, dhoti: { hem: 0.36, full: 0.9 }, sash: { belt: true, ends: 0 },
    haar: [{ drop: 1.41, wide: 0.066, pendant: RUBY }], garland: { drop: 1.09, seq: ['jasmine', 'marigold', 'jasmine', 'rose'], r: 0.0135 }, orn: { bajuband: 1, kada: 2, payal: 1 }, props: ['makhan', 'pot'] },
  'balram': { head_: 'boy', frame: 'bal', style: 'ringlets', lash: 0.95, iris: 0.64, blush: 0.32, body: 'boy', name: 'Balram', hs: 0.78, bw: 1.0, tot: 0.82, tint: '#f6d5b8', hair: 'hair_boy_neat', hairCol: HAIR, mass: 0.8, seed: 23, face: { smile: 0.65 }, head: { browArch: 0.0032, browTh: 0.004, browY: 1.688 },
    pal: ['#23479e', '#3a6fc4', '#e2b85a', '#cfd9f0', 0.42, 0.6, 0.8], crown: { kind: 'bal', feather: false, gem: SAPPHIRE }, curls: { side: 2, len: 0.058 }, tilak: 'urdhva', kundala: 1, dhoti: { hem: 0.34 }, uttariya: { style: 'cross', len: 0.12, off: 0.0125 }, sash: { belt: true, ends: 0 },
    haar: [{ drop: 1.41, wide: 0.066, pendant: SAPPHIRE }], garland: { drop: 1.1, seq: ['jasmine', 'jasmine', 'lotus'], r: 0.0135 }, orn: { bajuband: 1, kada: 2, payal: 1, gem: SAPPHIRE }, props: ['makhan', 'pot'] },
  'yashoda': { head_: 'woman', style: 'parted', body: 'woman', name: 'Yashoda Maiya', hs: 0.93, bw: 1.02, tint: '#edcaac', saree: {}, hair: 'hair_woman_sleek_bun', hairCol: HAIR, mass: 0.6, seed: 31,
    pal: ['#80403a', '#c39c60', '#dcb868', '#f1e6d0', 0.56, 0.44, 0.66], odhani: { col: P1, back: 0.8 }, tilak: 'bindi', kundala: 1, tikka: 1, haar: [{ drop: 1.36, wide: 0.078, pendant: RUBY, off: 0.01 }], orn: { kada: 5, payal: 1, glass: rgb('#8e2a30') } },
  'nand-baba': { head_: 'elder', style: 'short', body: 'man', name: 'Nand Baba', hs: 1.0, bw: 1.06, tint: '#e3bea2', kurta: { hem: 0.76 }, hair: 'hair_man_sober', hairCol: '#8a8580', grey: 0.85, senior: true, beard: 'beard', whiskers: 0.062, mass: 0.8, seed: 41, face: { smile: 0.6, brow: 0.45, noseL: 0.8 }, head: { browY: 1.6885, browArch: 0.003 },
    pal: ['#f1e8d2', '#c8641e', '#d9ae58', '#f4eedd', 0.72, 0.26, 0.5], pagri: { big: 1.12, jewel: RUBY }, uttariya: { style: 'stole', len: 1.0, wide: 1.5, off: 0.018, clear: 0.075 }, moustache: 1.2, tilak: 'urdhva', kundala: 1, dhoti: { hem: 0.12, fan: 1, over: 0.01 }, haar: [{ drop: 1.24, wide: 0.08, off: 0.012, col: rgb('#6a3a1e'), layer: LAYER.matte, bead: 0.006, tube: 0.002 }], orn: { payal: 0 } },
  'radha': { divine: 'radha', silk: { meena: '#c92f56', gores: 28, length: 1.03, pitch: 0.034, show: 1 }, gauze: { col: '#e8707c', body: 0.36 }, head_: 'radha', style: 'radha', lash: 1.25, body: 'woman', name: 'Shri Radha', hs: 0.92, bw: 0.925, shoulder: 0.86, tint: '#fbdcc4', saree: { gored: { hem: 0.018, flare: 0.185, top: 1.118 } }, slim: { waist: 0.15, chest: 0.055, arm: 0.24 }, hair: 'hair_woman_sleek_bun', hairCol: '#1d1516', mass: 0.42, seed: 53,
    pal: ['#2f7fae', '#d6404f', '#eccb78', '#f4ead8', 0.46, 0.6, 0.74], odhani: { col: AC, back: 0.56, edge: 0.2, off: 0.02 }, tilak: 'bindu', haar: [{ drop: 1.405, wide: 0.072, off: 0.009, pendant: RUBY }, { drop: 1.28, wide: 0.08, off: 0.011, bead: 0.0042, tube: 0.0018 }], orn: { kada: 7, payal: 1, glass: rgb('#b3243c') }, props: ['lotus'] },
  // ---- the one gopi, Shri Radha's friend
  'gopi-lalita': { head_: 'woman', style: 'parted', body: 'woman', name: 'Lalita', hs: 0.92, bw: 0.98, tint: '#efcbab', saree: {}, hair: 'hair_woman_sleek_bun', hairCol: HAIR, mass: 0.48, seed: 61, share: 'gopi',
    pal: ['#cf9f58', '#8f4a3c', '#e4c57c', '#f4ead8', 0.6, 0.4, 0.6], odhani: { col: P1, back: 0.78 }, tilak: 'bindi', kundala: 1, tikka: 1, haar: [{ drop: 1.36, wide: 0.075, off: 0.009 }], orn: { kada: 4, payal: 1, glass: rgb('#7c3a34') }, props: ['headPot', 'strand'] },
  // ---- village children: gwal-bal and little gopis
  'gwal-sudama': { head_: 'boy', style: 'mop', body: 'boy', name: 'Sudama', hs: 0.785, bw: 0.98, tot: 0.5, tint: DUSK, hair: 'hair_boy_neat', hairCol: HAIR, mass: 0.5, seed: 79, share: 'gwal', pal: ['#c98a4a', '#6f9170', '#e2c27a', '#efe4cc', 0.66, 0.34, 0.4],
    dhoti: { hem: 0.38 }, sash: { ends: 0 }, uttariya: { style: 'cross', len: 0.12, off: 0.0125 }, haar: [{ drop: 1.38, wide: 0.066, col: rgb('#6a3a1e'), layer: LAYER.matte }], orn: { kada: 1 } },
  'gwal-shridama': { body: 'boy', like: 'gwal-sudama', name: 'Shridama', hs: 0.815, bw: 1.02, tint: '#d3ab8e', seed: 83, hairCol: HAIR_B, pal: ['#e6dcc4', '#ad5a44', '#e2c27a', '#efe4cc', 0.7, 0.3, 0.4] },
  'gwal-madhu': { body: 'boy', like: 'gwal-sudama', name: 'Madhumangal', hs: 0.76, bw: 1.06, tint: '#dcb699', seed: 89, pal: ['#d3ab58', '#7c8a5c', '#e2c27a', '#efe4cc', 0.62, 0.4, 0.4] },
  'gwal-subal': { body: 'boy', like: 'gwal-sudama', name: 'Subal', hs: 0.795, bw: 0.97, tint: '#bd977d', seed: 97, pal: ['#6388a0', '#d8b070', '#e2c27a', '#efe4cc', 0.66, 0.34, 0.4] },
  'braj-kanya-tulsi': { head_: 'girl', style: 'parted', body: 'girl', name: 'Tulsi', hs: 0.78, bw: 0.98, tot: 0.45, tint: '#dfb490', saree: { hem: 0.075, full: 1.15, wide: 0.8 }, hair: 'hair_woman_sleek_bun', hairCol: HAIR, mass: 0.55, seed: 101, share: 'gopika', pal: ['#d8ad62', '#a85a4c', '#e4c57c', '#f4ead8', 0.62, 0.38, 0.56],
    braid: { len: 0.36 }, tilak: 'bindi', kundala: 1, haar: [{ drop: 1.39, wide: 0.068, off: 0.008 }], orn: { kada: 3, payal: 1, silver: true } },
  'braj-kanya-malati': { body: 'girl', like: 'braj-kanya-tulsi', name: 'Malati', hs: 0.745, bw: 1.02, tint: '#ecc6a6', seed: 103, pal: ['#c98a8c', '#5f8f86', '#e4c57c', '#f4ead8', 0.62, 0.38, 0.56] },
  // ---- grown villagers
  'gopal-govind': { head_: 'man', style: 'short', body: 'man', name: 'Govind', hs: 1.0, bw: 1.0, tint: DUSK, hair: 'hair_man_sober', hairCol: HAIR, beard: 'moustache', moustache: 0.82, mass: 0.55, seed: 107, share: 'gopal', pal: ['#ece2cc', '#b9623a', '#d9ae58', '#f4eedd', 0.74, 0.24, 0.35],
    kurta: { hem: 0.8 }, dhoti: { hem: 0.24, over: 0.01 }, uttariya: { style: 'stole', len: 0.85, off: 0.018, clear: 0.05 }, pagri: { big: 0.96 }, tilak: 'line', kundala: 1, orn: { kada: 1 }, props: ['lathi'] },
  'gopal-hari': { body: 'man', like: 'gopal-govind', name: 'Hari', hs: 0.975, bw: 1.03, tint: '#ba957b', hairCol: '#6a625c', grey: 0.5, seed: 109, pal: ['#e4d6b8', '#94473c', '#d9ae58', '#f4eedd', 0.76, 0.22, 0.35] },
  'gopal-kumhar': { body: 'man', like: 'gopal-govind', name: 'Raghu Kumhar', hs: 0.985, bw: 1.0, tint: '#ab8870', seed: 113, pal: ['#d8c6a4', '#c4995a', '#c89a4c', '#f4eedd', 0.8, 0.18, 0.3] },
};
// Kansa's court and Dwarka (used by ../krishna-world only)
export const COURT_LOOKS = {
  'kansa': { head_: 'raja', style: 'curls', body: 'man', name: 'Raja Kansa', hs: 1.09, bw: 1.12, tint: '#c8a184', hair: 'hair_man_sober', locks: { thick: 0.0085 }, hairCol: '#1a1616', beard: 'beard', moustache: 1.4, mass: 0.95, seed: 127,
    pal: ['#7c1424', '#23202a', '#e8b64a', '#f0d9a0', 0.42, 0.6, 0.85], crown: { kind: 'royal', feather: false, scale: 1.0 }, tilak: 'line', kundala: 1, dhoti: { hem: 0.12, full: 1.3 }, uttariya: { style: 'cross', len: 1.3, side: 1 }, sash: { belt: true, side: 1, ends: 0 },
    haar: [{ drop: 1.43, wide: 0.075 }, { drop: 1.34, wide: 0.082, pendant: RUBY }, { drop: 1.22, wide: 0.088, pendant: EMERALD }], orn: { bajuband: 1, kada: 4, payal: 1 }, props: ['sceptre'] },
  'dwarpal-1': { head_: 'man', style: 'short', body: 'man', name: 'Dwarpal', hs: 1.04, bw: 1.05, tint: '#bd957a', hair: 'hair_man_sober', hairCol: HAIR, beard: 'moustache', moustache: 1.15, mass: 0.75, seed: 131, share: 'dwarpal', pal: ['#8e2a22', '#2a2c34', '#e0b04a', '#ecd9ac', 0.5, 0.5, 0.75],
    dhoti: { hem: 0.24, full: 1.1 }, uttariya: { style: 'cross', len: 0.9 }, sash: { belt: true }, pagri: { big: 1.05, jewel: EMERALD }, tilak: 'line', kundala: 1, haar: [{ drop: 1.38, wide: 0.075, pendant: RUBY }], orn: { bajuband: 1, kada: 2 }, props: ['danda'] },
  'dwarpal-2': { body: 'man', like: 'dwarpal-1', name: 'Dwarpal', hs: 1.02, bw: 1.07, tint: '#a9856d', seed: 137 },
  // (the king in Dwarka: the mukut, the long hair and the broad garland he has always worn there)
  'dwarkadhish': { head_: 'kishor', frame: 'kishor', style: 'curls', lash: 1.15, body: 'man', name: 'Dwarkadhish Shri Krishna', hs: 1.03, bw: 1.02, tint: SHYAMA, hair: 'hair_man_sober', locks: {}, hairCol: '#1c181a', mass: 0.4, seed: 7, face: { brow: 0.4, noseL: 0.62, noseW: 0.95, bridge: 0.8, smile: 0.6, lips: 1.25, chin: 0.7, jaw: 0.965, eye: 1.05 }, head: { browTh: 0.0046, browArch: 0.0042, browY: 1.688, browDen: 0.95, jaw: -0.02 },
    pal: ['#e2a428', '#a01c3c', '#f3cf6e', '#f7e6b0', 0.4, 0.62, 0.85], crown: { kind: 'kishor' }, tilak: 'urdhva', kundala: 1, dhoti: { hem: 0.2 }, uttariya: { style: 'cross', len: 1.15 }, sash: { belt: true, side: 1 },
    haar: [{ drop: 1.42, wide: 0.07 }, { drop: 1.33, wide: 0.078, pendant: SAPPHIRE }], garland: { drop: 0.8, r: 0.0155, seq: ['marigold', 'yellow', 'tulsi', 'marigold', 'rose', 'marigold', 'jasmine', 'tulsi'] }, orn: { bajuband: 1, kada: 3, payal: 1 }, props: ['flute'] },
  'pujari': { head_: 'elder', style: 'short', body: 'man', name: 'Pujari', hs: 0.99, bw: 1.0, tint: '#d2ab8f', hair: 'hair_man_sober', hairCol: '#5a524c', grey: 0.4, mass: 0.6, seed: 139, pal: ['#f0dcae', '#d9702c', '#d9ae58', '#f4eedd', 0.6, 0.4, 0.5], dhoti: { hem: 0.16 }, sash: { ends: 0.3 }, uttariya: { style: 'stole', len: 1 }, tilak: 'urdhva', haar: [{ drop: 1.3, wide: 0.075, col: rgb('#6a3a1e'), layer: LAYER.matte }], orn: { kada: 1 }, props: ['thali'] },
};

// The colour of health, not of paint: how far the cheeks are flushed, and the lips' own tone with how much of it shows.
export const BLUSH = Object.freeze({ shyam: 0.4, child: 0.34, woman: 0.3, man: 0.2 });
export const LIP = Object.freeze({ shyam: ['#a9677c', 0.36], child: ['#cf857b', 0.3], woman: ['#c06a62', 0.36], man: ['#9c6a5c', 0.28] });
const lipOf = ([c, k]) => [new THREE.Color(c), k];
const headOf = (lk) => lk.head_ || { man: 'man', boy: 'boy', woman: 'woman', girl: 'girl' }[lk.body];
const resolve = (id, looks) => { const l = looks[id]; if (!l) throw new Error(`unknown figure ${id}`); return l.like ? { ...resolve(l.like, looks), ...l, share: looks[l.like].share || l.like } : l; };

/** Mesh (three detail levels) of one look. */
function buildFigure(lk, geos) {
  const female = lk.body === 'woman' || lk.body === 'girl', child = lk.body === 'boy' || lk.body === 'girl';
  const rs = (k) => mulberry32((lk.seed * 7919 + k * 104729) >>> 0);
  const bodyGeo = loadBody(bodyOf(lk));
  const hairGeo = geos[lk.hair];
  const m = new FigureMesh(bodyGeo.attributes.position.count * (lk.saree ? 2 : 1) + hairGeo.attributes.position.count + (lk.divine ? 150000 : 96000),
    (bodyGeo.index.count * (lk.saree ? 2 : 1) + hairGeo.index.count) / 3 + (lk.divine ? 230000 : 160000));
  // (the kit's own skin is not used: head and neck are ./vrindavan-heads.js, the rest ./vrindavan-bodies.generated.js)
  const bare = !lk.saree;
  m.bare = bare && !lk.kurta;
  const mass = lk.mass ?? 0.5, shape = { fem: female, senior: Boolean(lk.senior), waist: 0.2, mass, belly: child ? 0.5 : lk.senior ? 0.7 : 0.1 };
  const headGeo = loadHead(headOf(lk), { high: lk.highBrow || 0 }), mark = headGeo.mark;
  const head = m.addKit(headGeo, LAYER.skin, { keep: lk.saree ? (r, g, b, x, y, z) => y > 1.56 || (y > lerp(1.5, 1.55, smooth(-0.015, 0.03, z)) && Math.abs(x) < 0.07) : (r, g, b, x, y, z) => y > 1.53 || (y > 1.482 && Math.hypot(x, z + 0.01) < lerp(0.092, 0.13, smooth(1.495, 1.52, y))) });
  m.sculpt(head, shape);
  // (the neck's cut edge sinks into the body's own neck: no ledge where they meet)
  m.warp(head, (x, y, z, i, out) => { const k = smooth(1.514, 1.484, y) * 0.11; out[0] = x * (1 - k); out[1] = y; out[2] = -0.012 + (z + 0.012) * (1 - k); return k > 0; });
  m.faceCell = 0.0065;
  const eyes = addEyes(m, mark, { iris: lk.iris ?? (child ? 0.62 : 0.57), lash: lk.lash ?? (female ? 1.05 : child ? 1.1 : lk.body === 'man' && !lk.lash ? 0.6 : 1), LAYER, layerCode });
  // the body under the clothes
  const hemY = lk.dhoti?.hem ?? 0.2, legTop = lk.dhoti ? hemY + 0.1 : lk.saree ? 0.16 : 0.6;   // (a long skirt hides all but the feet: no calf may show through it)
  const body = m.addKit(bodyGeo, LAYER.skin, { keep: (r, g, b, x, y) => (y < 0.7 && Math.abs(x) < 0.19 ? y < legTop : true) });
  if (bare) softShoulders(m, body);
  if (lk.tot) { m.warp(body, plump(lk.tot, m.si, m.sw)); if (bare) m.warp(body, roundShoulders(m.pos, body, lk.tot)); }
  // (the body's neck a hair inside the head's own)
  if (bare) m.warp(body, (x, y, z, i, out) => { const k = smooth(1.488, 1.522, y) * 0.16; out[0] = x * (1 - k); out[1] = y; out[2] = -0.012 + (z + 0.012) * (1 - k); return k > 0; });
  const skin = bare ? throat(m, head, body) : null;
  let gar = null, worn = [], suit = null;
  if (lk.saree) { const w = saree(m, body, lk.saree, { child, tot: lk.tot, head }); suit = w; gar = w.blouse; worn = [w.pallu, w.skirt].filter(Boolean); }
  // hair: the kit's cap (all distances) with MakeHuman's strands over it close up
  const hr = m.addKit(hairGeo, LAYER.hair, { sway: hairSway, keep: (r, g, b, x, y, z) => !(lk.hair.startsWith('hair_man') && Math.abs(x) > 0.074 && y > 1.612 && y < 1.668) && !(lk.hair === 'hair_woman_sleek_bun' && z > 0.071) });
  m.sculpt(hr, shape);
  // (under a veil or with a long plait the hair is combed back flat: no coiled bun)
  shapeHair(m, hr, head, { ...lk, hair: lk.hair === 'hair_woman_sleek_bun' ? 'hair_woman_veiled' : lk.hair, child }, female, lk.hair === 'hair_woman_sleek_bun' ? () => 0.9 : rs(5));
  const hairEnd = m.nv;
  (m.fullDrop ||= []).push([hr.v0, hairEnd]);      // (the kit's cap is for the distance: close up every clump of hair is there)
  const trunkOnly = (x, y, z, i) => { let w = 0; for (let k = 0; k < 4; k++) { const b = m.si[i * 4 + k]; if ((b >= B.UARM_L && b <= B.HAND_L) || (b >= B.UARM_R && b <= B.HAND_R)) w += m.sw[i * 4 + k]; } return w < 120 && y > 0.6 && y < 1.56; };
  if (lk.kurta) gar = kurta(m, body, lk.kurta);
  const seen = (x, y, z, i) => !m.under?.[i] && (!skin || i >= skin.v0 ? true : i < head.v1 ? y > 1.496 : y < 1.514), S = new Surf(m, gar ? [gar, body, ...worn] : [body, head, skin], (x, y, z, i) => trunkOnly(x, y, z, i) && (gar || seen(x, y, z, i))), SC = lk.saree ? S : new Surf(m, gar ? [gar] : [body, head, skin], (x, y, z, i) => (gar || seen(x, y, z, i)) && (trunkOnly(x, y, z, i) || (y > 1.375 && Math.abs(x) < 0.215))), H = new Surf(m, [head, { v0: hr.v0, v1: hairEnd, i0: hr.i0, i1: hr.i1 }], (x, y) => y > 1.55);
  const arms = gar && lk.kurta ? [gar] : [body], legs = [body];
  // ---- dress
  if (lk.dhoti) dhoti(m, S, { child, ...lk.dhoti, waist: lk.kurta ? 1.0 : 1.03 });
  if (lk.sash) kamarbandh(m, S, lk.sash);
  const st = { v0: m.nv, i0: m.ni }; if (lk.uttariya) uttariya(m, SC, lk.uttariya);      // (a stole lies over the whole shoulder, not only over the chest)
  st.v1 = m.nv; st.i1 = m.ni; const SW = lk.uttariya ? new Surf(m, gar ? [gar, body, st] : [body, head, skin, st], (x, y, z, i) => (i >= st.v0 && i < st.v1 ? y > 1.0 : trunkOnly(x, y, z, i) && (gar || seen(x, y, z, i)))) : S;      // (jewels and flowers lie over the stole)
  if (lk.garland) { const fz = (y) => (lk.dhoti ? (child ? -0.15 : -0.158) - 0.006 * smooth(1.0, 0.8, y) : -0.17); garland(m, SW, { ...lk.garland, front: fz, bloom: lk.divine ? malaBloom(kit()) : null }); }
  for (const h of lk.haar || []) haar(m, SW, h);
  ornaments(m, S, arms, legs, { ...lk.orn, small: lk.tot > 0.5 });
  if (lk.braid && !lk.odhani) braid(m, S, lk.braid);
  if (lk.kundala) kundala(m, H, { at: mark.ear, ...(child ? { r: 0.010 } : {}) });
  if (lk.moustache || lk.beard) groom(m, head, headGeo, WHISKERS.moustache((lk.moustache || 0.95) * 0.8, lk.moustache > 1.3 ? 1 : 0), { seed: lk.seed + 3, LAYER, layerCode });
  if (lk.whiskers) groom(m, head, headGeo, WHISKERS.beard(lk.whiskers), { seed: lk.seed + 5, LAYER, layerCode });
  if (lk.tikka) { const p = [0, 1.728, -0.035 - (H.radial(1.728, 0, 0, -0.035) ?? 0.1) - 0.003]; m.ellipsoid([p[0], p[1] - 0.008, p[2] - 0.002], [0.0075, 0.009, 0.003], 9, 5, GOLD, LAYER.metal, B.HEAD); m.ellipsoid([p[0], p[1] - 0.008, p[2] - 0.0045], [0.0035, 0.0045, 0.0025], 7, 4, RUBY, LAYER.gloss, B.HEAD); m.tube([[0, 1.735, p[2] + 0.002], [0, 1.755, -0.035 - (H.radial(1.755, 0, 0, -0.035) ?? 0.09) - 0.002], [0, 1.778, -0.035 - (H.radial(1.776, 0, 0, -0.035) ?? 0.06) - 0.001]], 0.0014, 4, GOLD, LAYER.metal, B.HEAD); }
  if (lk.pagri) { for (let i = hr.v0; i < hairEnd; i++) if (m.pos[i * 3 + 1] > 1.735) { const k = smooth(1.735, 1.76, m.pos[i * 3 + 1]) * 0.12; m.pos[i * 3] *= 1 - k; m.pos[i * 3 + 2] = -0.035 + (m.pos[i * 3 + 2] + 0.035) * (1 - k); m.pos[i * 3 + 1] -= k * 0.08; } if (!lk.divine) pagri(m, H, lk.pagri); }
  const over = lk.divine && new Surf(m, gar ? [gar, suit.collar, ...worn] : [body, head, skin, st], (x, y, z, i) => y > 0.8 && y < 1.56 && (gar || (i >= st.v0 && i < st.v1) || seen(x, y, z, i)));
  if (lk.divine === 'radha') radhaAttire(m, kit(), { S: new Surf(m, [gar, suit.collar, ...worn], (x, y, z, i) => y > 0.86 && armWeight(m, i) < 90), H, head, mark, rad: suit.rad, top: suit.top, over: new Surf(m, [gar, suit.collar, suit.throat, head].filter(Boolean), (x, y) => y > 1.38 && y < 1.57) });
  if (lk.divine === 'krishna') krishnaAttire(m, kit(), { H, mark, over, neck: new Surf(m, [body, head, skin], (x, y, z, i) => y > 1.38 && y < 1.57 && seen(x, y, z, i)) });
  const veil = lk.odhani ? odhani(m, H, S, new Surf(m, [gar, ...worn], (x, y) => y > 0.86 && y < 1.56), lk.odhani) : null, VN = [48, 40];
  if (lk.locks) { const v0 = m.nv; locks(m, H, { seed: lk.seed, ...lk.locks }); m.fullDrop.push([v0, m.nv]); }
  if (lk.curls) curls(m, H, head, lk.curls);
  if (lk.style) groom(m, head, headGeo, lk.style, { seed: lk.seed, LAYER, layerCode, S: (y, a) => S.radial(y, a, 0, -0.02), keep: lk.pagri ? (r) => r[1] < 1.742 : lk.odhani ? (r) => r[2] < 0.012 && r[1] > 1.62 : lk.style === 'parted' ? (r) => r[1] > 1.625 : null, scale: lk.odhani ? 0.72 : 1, under: lk.crown ? 1.733 : 0, ...lk.groom });
  if (veil) underVeil(m, veil);
  if (lk.crown) mukut(m, new Surf(m, [head], (x, y) => y > 1.6), lk.crown);
  // (what the waist cloth covers stays inside it, and is not drawn at all below the belt)
  if (bare && lk.dhoti) { m.under ||= new Uint8Array(m.pos.length / 3); for (let i = body.v0; i < body.v1; i++) { const b = m.si[i * 4], y = m.pos[i * 3 + 1]; if (y > 0.8 && y < 0.99 && (b < 6 || (b > 13 && b < 20))) m.under[i] = 1; } }
  if (bare) m.warp(body, (x, y, z, i, out) => { const k = y > 0.8 && y < 1.03 && (m.si[i * 4] < 6 || (m.si[i * 4] > 13 && m.si[i * 4] < 20)) && Math.abs(x) < 0.172 - 0.6 * Math.max(0, y - 0.99) ? 0.22 * smooth(1.03, 0.99, y) : 0; out[0] = x * (1 - k); out[1] = y; out[2] = -0.01 + (z + 0.01) * (1 - k); return k > 0; });
  // a child's proportions; a small child's a little further (`small`: a larger head and shorter limbs)
  if (child) { const { map, k } = childBuild(lk.tot, female), arm = k ? (i) => armShare(m.si, m.sw, i * 4) : () => 0; const whole = (m.whole || []).map(([a, b, c]) => { const o = [0, 0, 0]; map(c[0], c[1], c[2], o, arm(a)); return [a, b, c, o, m.pos.slice(a * 3, b * 3)]; });
    m.warp({ v0: 0, v1: m.nv }, (x, y, z, i, out) => map(x, y, z, out, arm(i)));
    // (each flower of a garland keeps its own shape: only its place follows the small body)
    for (const [a, b, c, o, P0] of whole) for (let i = a; i < b; i++) for (let e = 0; e < 3; e++) m.pos[i * 3 + e] = o[e] + (P0[(i - a) * 3 + e] - c[e]) * 0.76; }
  if (lk.divine === 'radha') slim(m, kit(), lk.slim);
  const sheer = lk.divine === 'radha' && veil ? gauze(m, kit(), veil, new Surf(m, [gar, suit.collar, suit.skirt], (x, y, z, i) => (i < gar.v1 ? armWeight(m, i) < 120 || (y > 1.35 && Math.abs(x) < 0.215) : i < suit.skirt.v0 ? true : y > 0.9)), { nu: VN[0], nv: VN[1] }) : null;
  for (const p of lk.props || []) prop(m, p);
  if (m.under) { let q = 0; for (let t = 0; t < m.ni; t += 3) { const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2]; if (m.under[a] && m.under[b] && m.under[c]) continue; m.idx[q++] = a; m.idx[q++] = b; m.idx[q++] = c; } m.ni = q; }
  // (where cloth is folded flat on itself its normals cancel: such a vertex looks outwards, it is not left black)
  for (let t = 0; t < m.ni; t++) { const i = m.idx[t] * 3; if (Math.hypot(m.nrm[i], m.nrm[i + 1], m.nrm[i + 2]) > 32) continue; const x = m.pos[i], z = m.pos[i + 2] + 0.01, l = Math.hypot(x, z) || 1; m.nrm[i] = Math.round((x / l) * 120); m.nrm[i + 1] = 40; m.nrm[i + 2] = Math.round((z / l) * 120); }
  if (m.nv > m.pos.length / 3 || m.ni > m.idx.length) throw new Error(`figure ${lk.name}: buffer too small (${m.nv} vertices, ${m.ni / 3} triangles)`);
  return refineLods({ ...m.build(), verts: m.nv, sheer }, { skip: eyes.lashes, keep: [...eyes.balls, ...(m.feathers || [])] });
}

// (the residents' photographed skins are not used here: one blank texel stands in for their two atlases)
function blankSkin() {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; acquireFaceTexture();
  return { uniforms: { uSkinLuma: { value: t }, uSkinChroma: { value: t }, uSkinOn: { value: 0 }, uSkinTile: { value: new THREE.Vector4() }, uSkinChan: { value: new THREE.Vector4() } }, dispose: () => t.dispose() };
}
const SCULPT = { fragment: sculptFragment, vertex: lifeVertex }, SILK = { fragment: silkFragment(sculptFragment), vertex: lifeVertex }, GAUZE = { fragment: veilFragment(sculptFragment), vertex: lifeVertex };
/** The tailor's kit: what ./vrindavan-divine.js cuts and sews with. */
let _kit = null;
const kit = () => (_kit ||= Object.freeze({ B, LAYER, FigureMesh, Surf, layerCode, rgb, mulberry32, clamp, clamp01, smooth, lerp, sheet, spline, band, hung, legSkin, morPankh, swing, ring, limbAt, armWeight, P1, AC, ZR, IV, GOLD, PEARL, RUBY, EMERALD, SAPPHIRE, FLOWERS }));
/** The face's bones under the head: lids and eyes about each eyeball's centre, the mouth's corners, the jaw's hinge. */
function faceRig(bones, mark, childMap) {
  const [ex, ey, ez] = mark.eye, [mx, my, mz] = mark.mouth, o = [0, 0, 0], hb = BONE_REST[B.HEAD], h = [0, 0, 0];
  const put = (i, x, y, z) => { const b = new THREE.Bone(); b.name = `face${i}`; if (childMap) { childMap(hb.x, hb.y, hb.z, h); childMap(x, y, z, o); b.position.set(o[0] - h[0], o[1] - h[1], o[2] - h[2]); } else b.position.set(x - hb.x, y - hb.y, z - hb.z); b.userData.rest = b.position.clone(); if (i === FB.LID_L || i === FB.LID_R) b.rotation.x = LID_REST; bones[i] = b; bones[B.HEAD].add(b); };
  put(FB.LID_L, -ex, ey, ez); put(FB.LID_R, ex, ey, ez); put(FB.SMILE_L, -mx, my, mz); put(FB.SMILE_R, mx, my, mz); put(FB.JAW, 0, mark.ear[1] + 0.012, -0.035); put(FB.EYE_L, -ex, ey, ez); put(FB.EYE_R, ex, ey, ez);
}

/** Shared textures and figure builds. make(id) -> a figure with its rig, mesh and material; dispose() frees everything. */
export function createFigureShop({ looks = VRINDAVAN_LOOKS } = {}) {
  const geos = loadPeopleAssets(), shared = getSharedPeopleTextures(null), eyeAtlas = loadEyeAtlas(), blank = blankSkin(), detail = acquireRealDetail();
  const builds = new Map(), made = [];
  let n = 0;
  const make = (id, over = {}) => {
    const lk = { ...resolve(id, looks), ...over }, key = lk.share || id;
    let built = builds.get(key);
    if (!built) builds.set(key, (built = buildFigure(lk, geos)));
    const female = lk.body === 'woman' || lk.body === 'girl', child = lk.body === 'boy' || lk.body === 'girl', p = lk.pal, hairC = new THREE.Color(lk.hairCol), cb = childBuild(child ? lk.tot : 0, female), childMap = cb.map;
    const rs = (k) => mulberry32((lk.seed * 7919 + k * 104729) >>> 0);
    const headL = headLook({ ...lk, child }, female, child, rs(3), lk.mass ?? 0.5), tint = new THREE.Color(lk.tint);
    for (const k in lk.head || {}) headL[k] = lk.head[k];
    const shy = lk.tint === SHYAMA || lk.tint === SHYAM_GHAN;
    const headGeo = loadHead(headOf(lk), { high: lk.highBrow || 0 });
    const u = {
      uSkinTint: { value: tint }, uBodyBase: { value: new THREE.Color(shy ? '#ead9cc' : female ? '#f3d8c3' : '#eed0b9') },
      uFaceMap: { value: female ? shared.faceFemYouth : shared.faceMale }, uEyeMap: { value: eyeAtlas || shared.eyeMap },
      uFaceFx: { value: new THREE.Vector2(female || child ? 0 : 0.1, female ? 0.3 : 0.06) },
      uPrimary: { value: new THREE.Color(p[0]) }, uAccent: { value: new THREE.Color(p[1]) }, uZari: { value: new THREE.Color(p[2]) }, uIvory: { value: new THREE.Color(p[3]) },
      uCloth: { value: new THREE.Vector3(p[4], p[5], p[6]) }, uHairCol: { value: hairC }, uHairGrey: { value: new THREE.Vector4(...rgb('#b8b6b2'), lk.grey || 0) },
      uSway: { value: new THREE.Vector4(0, 0.006, 0, n * 1.7) }, uBend: { value: new THREE.Vector4() }, uBendH: { value: 0 }, uDrDetail: { value: detail },
      uEyeTile: { value: new THREE.Vector2(...(eyeAtlas ? eyeTile(lk.eye, rs(6)) : [0, 1])) },
      ...headUniforms(headL, browColour(hairC, lk.grey || 0), child ? [cb.neck, NECK_Y, 1 / cb.c, -0.05] : null),
      ...blank.uniforms,
      ...faceUniforms(headGeo, { shyam: shy ? 0.8 : 0, blush: lk.blush ?? BLUSH[shy ? 'shyam' : child ? 'child' : female ? 'woman' : 'man'], tilak: { urdhva: child ? 1.3 : 1, line: 2, bindi: 3, bindu: 4 }[lk.tilak] || 0, lip: lipOf(lk.lip || LIP[shy ? 'shyam' : child ? 'child' : female ? 'woman' : 'man']) }),
      ...lifeUniforms(child, cb.y),
      uHeadAtlas: blank.uniforms.uSkinLuma, uHeadCards: { value: 0 }, uHatPlane: { value: 99 },
    };
    if (lk.silk) Object.assign(u, silkUniforms(lk.silk));
    const mat = lk.silk ? asSilk(createCastMaterial(u, SILK)) : createCastMaterial(u, SCULPT);
    const root = new THREE.Group(), rig = new THREE.Group();
    root.name = `vrindavan-${id}`;
    const hs = lk.hs, bw = lk.bw;
    rig.scale.set(hs * bw, hs, hs * bw); root.add(rig);
    const bones = buildRig(child), at = BONE_REST.map((q, i) => { if (!child) return q; const o = [0, 0, 0]; childMap(q.x, q.y - (lk.tot && (i === B.UARM_L || i === B.UARM_R) ? DROP * Math.min(1, lk.tot * 1.4) : 0), q.z, o, isArmBone(i) ? 1 : 0); return new THREE.Vector3(...o); });
    if (cb.k) at.forEach((q, i) => { const pi = bones.indexOf(bones[i].parent); bones[i].position.copy(q); if (pi >= 0) bones[i].position.sub(at[pi]); });
    { const p = loadBody(bodyOf(lk)).pip, o = [0, 0, 0], g = child ? (childMap(...p, o, 1), new THREE.Vector3(...o)) : new THREE.Vector3(...p);      // (the fingers bend at their own middle joints)
      for (const [mid, grip, q] of [[B.MID_R, B.GRIP_R, 1], [B.MID_L, B.GRIP_L, -1]]) { const k = child ? BONE_REST[grip].clone() : BONE_REST[grip]; if (child) { childMap(k.x, k.y, k.z, o, 1); k.set(...o); } bones[mid].position.set(g.x * q - k.x, g.y - k.y, g.z - k.z); } }
    rig.add(bones[B.HIPS], bones[XB.UMB], bones[XB.PROP_R], bones[XB.PROP_L], bones[XB.ANCHOR]);
    faceRig(bones, headGeo.mark, child ? childMap : null);
    if (lk.small) bones[B.HEAD].scale.setScalar(1 + lk.small);
    const mesh = new THREE.SkinnedMesh(built.full, mat);
    mesh.name = `${root.name}-figure`; mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.skipPlanarRefl = true; mesh.userData.skipDielectricSanitize = true; mesh.userData.noSpeckCull = true;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0), 1.6); mesh.boundingBox = built.full.boundingBox.clone();
    rig.add(mesh); root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    mesh.bind(skeleton);
    // the gauze: seen through, so it is a second mesh on the same bones, drawn after what lies behind it
    let veil = null;
    if (built.sheer) {
      const gm = asGauze(createCastMaterial({ ...u, ...silkUniforms({ ...lk.silk, show: lk.gauze?.body ?? 0.4 }), uAccent: { value: new THREE.Color(lk.gauze?.col || p[1]) } }, GAUZE));
      veil = new THREE.SkinnedMesh(built.sheer.full, gm); veil.name = `${root.name}-odhani`; veil.receiveShadow = true; veil.castShadow = false; veil.renderOrder = 6; veil.frustumCulled = false;
      veil.userData.skipPlanarRefl = veil.userData.skipDielectricSanitize = veil.userData.noSpeckCull = true; veil.boundingSphere = mesh.boundingSphere; veil.boundingBox = mesh.boundingBox;
      mesh.add(veil); veil.updateMatrixWorld(true); veil.bind(skeleton, mesh.bindMatrix);
    }
    if (cb.k) { bones[B.NECK].position.y -= 0.014 * cb.k; bones[B.HEAD].position.y -= 0.03 * cb.k; }      // (a little one has next to no neck)
    else if (lk.frame === 'bal') { for (const k of [B.UARM_L, B.UARM_R]) { bones[k].position.x *= 0.82; bones[k].position.y -= 0.012; } bones[B.HEAD].position.y -= 0.034; }
    else if (lk.shoulder) for (const k of [B.UARM_L, B.UARM_R]) { bones[k].position.x *= lk.shoulder; bones[k].position.y -= 0.006; }
    else if (child && !female) for (const k of [B.UARM_L, B.UARM_R]) { bones[k].position.x *= 0.88; bones[k].position.y -= 0.008; }
    for (const k of [XB.UMB, XB.PROP_R, XB.PROP_L, XB.ANCHOR]) bones[k].scale.setScalar(0);   // (after binding: a bone of no size has no inverse)
    const rest = at;
    const fig = { id, look: lk, name: lk.name, child, female, skirted: Boolean(lk.saree), root, rig, mesh, veil, mat, u, bones, skeleton, built, lod: 0, hs, bw, rest, index: n++, map: child ? childMap : null, headC: child ? cb.c : 1,
      P: { bones, heightScale: hs, isFemale: female, isBoy: child && !female, isSkirted: Boolean(lk.saree), root, uarm: rest[B.UARM_L].distanceTo(rest[B.FARM_L]), farm: rest[B.FARM_L].distanceTo(rest[B.HAND_L]) } };
    made.push(fig);
    return fig;
  };
  return {
    make, builds,
    dispose() {
      for (const f of made) { f.skeleton.dispose(); f.mat.dispose(); f.veil?.material.dispose(); f.root.removeFromParent(); }
      for (const b of builds.values()) { b.full.dispose(); b.far.dispose(); b.dist.dispose(); b.sheer?.full.dispose(); }
      blank.dispose(); releaseFaceTexture(); eyeAtlas?.dispose(); releaseRealDetail(); made.length = 0; builds.clear();
    },
  };
}
export { B, FB, FLOWERS, GOLD, LAYER, XB, layerCode, rgb };
