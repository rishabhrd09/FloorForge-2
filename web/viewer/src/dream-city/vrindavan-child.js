// How a small child is built. The residents' children (cast.js) are eight-year-olds: an adult's frame with shorter legs. A
// little one of three or four is another shape altogether: the head nearly a quarter of the height, hardly any neck,
// sloping shoulders no wider than the head and a half, round arms, a round tummy, short legs. childBuild(k) goes from the
// one (0) to the other (1). One map moves the skin, the cloth, the jewels, the bones and every place a hand reaches for,
// so all of them always agree. Points are in the kit's rest frame: x to the figure's right, y up, -z the way it looks.
import { B } from '../lake-city/people-kit.js';
import { BONE_REST, CHILD, NECK_Y, childMap, childY } from './cast.js';

const lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HIP = BONE_REST[B.HIPS].y, SHOULDER = 1.42, NAPE = 1.44, cache = new Map();
/** Bones of the arms, down to the fingers: they shorten as one, whatever height they hang at. */
export const ARM_BONES = Object.freeze([B.UARM_L, B.FARM_L, B.HAND_L, B.UARM_R, B.FARM_R, B.HAND_R, 24, 25, 26, 27, 28, 29]);
const isArm = new Uint8Array(64); for (const b of ARM_BONES) isArm[b] = 1;
/** Share of a vertex carried by the arms (skin indices and byte weights of four bones at `o`). */
export const armShare = (si, sw, o) => { let w = 0; for (let k = 0; k < 4; k++) if (isArm[si[o + k]]) w += sw[o + k]; return Math.min(1, w / 255); };
export const isArmBone = (i) => Boolean(isArm[i]);

/** @returns {{ k: number, map: (x, y, z, out, arm?: number) => boolean, y: (y: number) => number, c: number, neck: number }} */
export function childBuild(k = 0, girl = false) {
  const key = `${k}|${girl}`; if (cache.has(key)) return cache.get(key);
  let out;
  if (!(k > 0)) out = { k: 0, map: childMap, y: childY, c: CHILD.c, neck: childY(NECK_Y) };
  else {
    const c = lerp(CHILD.c, 1.4, k), d = lerp(CHILD.d, 0.96, k), hip = HIP * lerp(CHILD.a, 0.665, k), foot = lerp(CHILD.a, 0.9, k), leg = (hip - 0.1 * foot) / (HIP - 0.1), b = lerp(CHILD.b, 0.8, k), n = lerp(CHILD.b, 0.6, k), arm = lerp(CHILD.b, 0.735, k);
    const pull = 0.052 * k, slope = 0.012 * k, belly = 0.05 * k * k, nape = hip + (NAPE - HIP) * b, neck = nape + (NECK_Y - NAPE) * n;
    const y = (v) => (v <= 0.1 ? v * foot : v <= HIP ? 0.1 * foot + (v - 0.1) * leg : v <= NAPE ? hip + (v - HIP) * b : v <= NECK_Y ? nape + (v - NAPE) * n : neck + (v - NECK_Y) * c), top = y(SHOULDER);
    const map = (x, v, z, o, w = 0) => {
      const ax = Math.abs(x), hw = smooth(1.525, 1.59, v), kx = lerp(d, c, hw), zc = lerp(0, -0.05, smooth(1.5, 1.585, v)); let zz = z;
      const chest = (girl ? smooth(0.98, 1.1, v) : smooth(1.16, 1.24, v)) * smooth(1.45, 1.37, v) * smooth(-0.085, -0.11, z) * (1 - w); if (chest > 0) zz = z + (-0.095 - z) * 0.75 * chest;      // (as childMap: no grown chest; a girl's scarf lies flat all the way down)
      const inward = pull * lerp(lerp(0.35, 1, smooth(0.9, 1.2, v)), 1, w) * smooth(0.03, 0.17, ax) * (1 - hw), side = smooth(0.075, 0.2, ax), tum = (1 - w) * smooth(0.03, -0.07, z) * smooth(0.19, 0.06, ax);
      o[0] = (x < 0 ? -1 : 1) * (ax * kx - inward + (1 - w) * 0.02 * k * k * smooth(0.04, 0.12, ax) * Math.exp(-(((v - 1.1) / 0.09) ** 2)));
      o[1] = lerp(y(v) - slope * side * smooth(1.28, 1.43, v) * smooth(1.53, 1.48, v), top + (v - SHOULDER) * arm - slope * side, w);
      o[2] = zc + (zz - zc) * kx - (tum > 0 ? belly * tum * Math.exp(-(((v - 1.115) / 0.1) ** 2)) : 0);
      return true;
    };
    out = { k, map, y, c, neck };
  }
  cache.set(key, out); return out;
}

const AXIS = [B.UARM_L, B.FARM_L, B.HAND_L].map((i) => BONE_REST[i]), LEG = BONE_REST[B.SHIN_L];
/** The roundness of small arms and calves: a field for FigureMesh.warp over the bare body, before anything is worn. */
export function plump(k, si, sw) {
  return (x, y, z, i, o) => {
    const w = armShare(si, sw, i * 4), s = x < 0 ? -1 : 1; let r = 0, cx = 0, cz = 0;
    if (w > 0.02 && y > 0.88) { cx = -AXIS[0].x * s; cz = AXIS[0].z; r = w * (0.14 * smooth(1.46, 1.36, y) * smooth(1.17, 1.25, y) + 0.15 * smooth(1.2, 1.12, y) * smooth(0.925, 1.0, y)); }
    else if (y < 0.72 && y > 0.12) { cx = -LEG.x * s; cz = 0.012; r = 0.16 * smooth(0.12, 0.26, y); }
    r *= k; if (r <= 0) return false;
    o[0] = cx + (x - cx) * (1 + r); o[1] = y; o[2] = cz + (z - cz) * (1 + r); return true;
  };
}

/**
 * Children's shoulders slope: the kit's hanging arm leaves a square cap at the joint. Measures the outline of the bare
 * shoulder and lays it on a round one, the joint with it (see DROP). Returns a field for FigureMesh.warp.
 */
export const DROP = 0.03;
export function roundShoulders(pos, { v0, v1 }, k) {
  const N = 24, x0 = 0.05, dx = 0.01, cap = new Float32Array(N);
  for (let i = v0; i < v1; i++) { const ax = Math.abs(pos[i * 3]), y = pos[i * 3 + 1], b = Math.round((ax - x0) / dx); if (b >= 0 && b < N && y > cap[b] && y < 1.5) cap[b] = y; }
  for (let b = 1; b < N; b++) if (cap[b] < 1.2) cap[b] = Math.max(1.2, cap[b - 1] - 0.03);
  for (let n = 0; n < 3; n++) { const c = cap.slice(); for (let b = 1; b < N - 1; b++) cap[b] = (c[b - 1] + 2 * c[b] + c[b + 1]) / 4; }
  return (x, y, z, i, o) => {
    const ax = Math.abs(x); if (ax < 0.055 || y < 1.18) return false;
    const f = Math.min(N - 1.001, Math.max(0, (ax - x0) / dx)), b = Math.floor(f), top = cap[b] + (cap[b + 1] - cap[b]) * (f - b), q = Math.max(0, ax - 0.065) / 0.19, want = 1.47 - 0.095 * q * q;
    const d = Math.max(0, top - want) * smooth(0.055, 0.1, ax) * smooth(1.16, Math.max(1.36, top + 0.01), y) * Math.min(1, k * 1.4); if (d <= 0) return false;
    o[0] = x; o[1] = y - d; o[2] = z; return true;
  };
}

/**
 * Bare shoulders that fold softly: between the chest and the arm the bones' shares change over a hand's breadth, not from
 * one ring of vertices to the next, so an arm carried forward leaves no sharp crease before the armpit. Works on the kit's
 * mesh in its rest pose; vertices split along texture seams share one place and stay together.
 */
export function softShoulders({ pos, si, sw, idx }, { v0, v1, i0, i1 }, { centre = [0.168, 1.385, -0.012], R = 0.135, rounds = 9 } = {}) {
  const at = new Map(), of = new Int32Array(v1 - v0), P = [], K = [];
  for (let i = v0; i < v1; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], key = `${Math.round(x * 5e3)},${Math.round(y * 5e3)},${Math.round(z * 5e3)}`; let a = at.get(key);
    if (a === undefined) { a = K.length; at.set(key, a); P.push(i); K.push(smooth(R, R * 0.45, Math.hypot(Math.abs(x) - centre[0], (y - centre[1]) * 0.85, z - centre[2]))); }
    of[i - v0] = a;
  }
  const n = K.length, near = Array.from({ length: n }, () => new Set());
  for (let t = i0; t < i1; t += 3) { const a = of[idx[t] - v0], b = of[idx[t + 1] - v0], c = of[idx[t + 2] - v0]; near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b); }
  let W = P.map((i) => { const w = new Map(); for (let k = 0; k < 4; k++) if (sw[i * 4 + k]) w.set(si[i * 4 + k], (w.get(si[i * 4 + k]) || 0) + sw[i * 4 + k]); return w; });
  for (let r = 0; r < rounds; r++) W = W.map((w, a) => {
    if (K[a] <= 0 || !near[a].size) return w;
    const o = new Map(), add = (m, k) => { for (const [b, v] of m) o.set(b, (o.get(b) || 0) + v * k); }; add(w, 1 - 0.5 * K[a]); for (const b of near[a]) add(W[b], (0.5 * K[a]) / near[a].size); return o;
  });
  for (let i = v0; i < v1; i++) {
    const a = of[i - v0]; if (K[a] <= 0) continue;
    const top = [...W[a]].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, q) => s + q[1], 0); let left = 255;
    for (let k = 3; k > 0; k--) { const q = top[k], v = q ? Math.round((q[1] / sum) * 255) : 0; si[i * 4 + k] = v ? q[0] : top[0][0]; sw[i * 4 + k] = v; left -= v; }
    si[i * 4] = top[0][0]; sw[i * 4] = left;
  }
}
