// The cattle of Braj: Gir, Sahiwal, Tharparkar and Kapila cows, their calves, and chital deer. A cow is grown from its own
// proportions: domed brow, long folded ears, hump and dewlap that swing a moment after the body, a cud that goes round.
// Local frame: x its right, y up, facing -z.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { angleDelta, yawTo } from './vrindavan-motion.js';
import { Beast, Sway, TAU, assemble, blobMesh, clamp, curve, lerp, lin, mix, shared, sm, surfaceAt } from './vrindavan-creature-mesh.js';
import { Blink, Feet, reach } from './vrindavan-creature-gait.js';
import { createHideMaterial } from './vrindavan-creature-hide.js';

// Proportions of a full-grown cow (metres); calves and deer are other proportions of the same rig.
const COW = { cell: 0.03, blend: 0.072, hump: 1, dewlap: 1, belly: 0.335, chest: 1, limb: 1, neckLen: 1, headK: 1, udder: 1, dome: 1 };
const KINDS = {
  cow: COW,
  calf: { ...COW, cell: 0.029, hump: 0.12, dewlap: 0.3, belly: 0.25, chest: 0.8, limb: 0.86, neckLen: 0.78, headK: 1.24, udder: 0, dome: 0.85, young: true, snout: 0.76 },
  deer: { ...COW, cell: 0.027, blend: 0.06, hump: 0, dewlap: 0, belly: 0.215, chest: 0.66, limb: 0.6, neckLen: 1.0, headK: 0.78, udder: 0, dome: 0, deer: true },
};
export const HOOF_F = [0, -0.425], HOOF_H = [0, 0.56];          // (where a hoof meets the ground, front and hind)
const PAST = 0.165;                                             // (height of the fetlock)
function joints(K) {
  const nl = K.neckLen, hz = -0.62 - 0.52 * nl, hy = K.deer ? 1.56 : 1.06 + 0.24 * nl, H = K.headK, y2 = lerp(1.06, hy, 0.5), z2 = lerp(-0.52, hz, 0.5);
  return {
    body: [0, 0.95, 0], hump: [0, 1.17, -0.33], neck: [0, 1.06, -0.52], dew: [0, 0.98, -0.62], neck2: [0, y2, z2], bell: [0, y2 - 0.15 * K.chest, z2 - 0.01], gar: [0, 1.16, -0.56], head: [0, hy, hz], jaw: [0, hy - 0.07 * H, hz - 0.05 * H],
    earR: [0.098 * H, hy + 0.05 * H, hz - 0.02], earL: [-0.098 * H, hy + 0.05 * H, hz - 0.02], lidR: [0.08 * H, hy + 0.018 * H, hz - 0.135 * H], lidL: [-0.08 * H, hy + 0.018 * H, hz - 0.135 * H], tail: [0, 1.12, 0.67], tail2: [0, 0.84, 0.75], tail3: [0, 0.6, 0.75], tail4: [0, 0.42, 0.75],
    FRu: [0.15, 0.88, -0.42], FRl: [0.15, 0.415, -0.405], FRf: [0.15, PAST, -0.402], FLu: [-0.15, 0.88, -0.42], FLl: [-0.15, 0.415, -0.405], FLf: [-0.15, PAST, -0.402],
    HRu: [0.155, 0.92, 0.45], HRl: [0.155, 0.47, 0.63], HRf: [0.155, PAST, 0.568], HLu: [-0.155, 0.92, 0.45], HLl: [-0.155, 0.47, 0.63], HLf: [-0.155, PAST, 0.568],
  };
}
export const PARENT = { body: null, hump: 'body', neck: 'body', dew: 'neck', gar: 'neck', neck2: 'neck', bell: 'neck2', head: 'neck2', jaw: 'head', earR: 'head', earL: 'head', lidR: 'head', lidL: 'head', tail: 'body', tail2: 'tail', tail3: 'tail2', tail4: 'tail3', FRu: 'body', FRl: 'FRu', FRf: 'FRl', FLu: 'body', FLl: 'FLu', FLf: 'FLl', HRu: 'body', HRl: 'HRu', HRf: 'HRl', HLu: 'body', HLl: 'HLu', HLf: 'HLl' };
export const NAMES = Object.keys(PARENT);

// a calf's face is short: everything in front of the eyes is drawn in (y, z in head units, forward is -z)
const short = (K, y, z) => { const q = K.snout || 1; return z < -0.15 ? [y * lerp(1, q, 0.75 * sm(-0.15, -0.34, z)), -0.15 + (z + 0.15) * q] : [y, z]; };
function quadPrims(K, J) {
  const L = K.limb, C = K.chest, bl = K.belly, h = J.head, H = K.headK, P = [], add = (bone, a, b, ra, rb, o = {}) => P.push({ bone, a, b, ra, rb, ...o });
  const up = K.deer ? -0.02 : 0;
  // trunk: ribs, belly, loin, rump, hip bones, spine, the hollow of the flank
  add('body', [0, 0.95 + up, 0.36], [0, 0.93 + up, -0.32], bl * 0.94, bl, { sx: 0.86 }); add('body', [0, 0.86 + up, 0.1], [0, 0.85 + up, -0.12], bl * 0.98, bl * 0.98, { sx: 0.92 });
  add('body', [0, 1.0, 0.5], [0, 0.97, 0.56], 0.25 * C, 0.2 * C, { sx: 0.98 }); add('body', [0.13 * C, 1.13, 0.36], [0.1 * C, 1.1, 0.58], 0.072 * C, 0.056 * C, { mir: true });
  add('body', [0, 1.19 - (1 - C) * 0.14, 0.52], [0, 1.2 - (1 - C) * 0.12, -0.3], 0.055, 0.07); add('body', [0, 0.9, -0.44], [0, 0.95, -0.5], 0.27 * C, 0.2 * C, { sx: 0.82 });
  add('body', [0.13 * C, 1.05, -0.34], [0.158 * C, 0.80, -0.47], 0.098 * C, 0.1 * C, { mir: true, k: 0.06 }); add('body', [0.02, 1.13 - (1 - C) * 0.1, 0.63], [0.0, 1.1 - (1 - C) * 0.06, 0.69], 0.05 * C, 0.032, {});
  if (!K.deer) add('body', [0.29 * C, 1.02, 0.30], [0.29 * C, 0.9, 0.27], 0.03, 0.03, { mir: true, neg: true, k: 0.09 });
  if (K.hump > 0.05) { const u = K.hump; add('hump', [0, 1.17, -0.38], [0, 1.2 + 0.14 * u, -0.27], 0.155, 0.088, { sx: 0.68, k: 0.1 }); if (u > 0.5) add('hump', [0, 1.3, -0.27], [0, 1.33, -0.22], 0.085, 0.06, { sx: 0.62, k: 0.06 }); }
  if (K.udder) { add('body', [0, 0.67, 0.27], [0, 0.65, 0.4], 0.1, 0.11, { k: 0.05 }); for (const z of [0.27, 0.37]) add('body', [0.045, 0.58, z], [0.05, 0.52, z], 0.02, 0.014, { mir: true, k: 0.03 }); }
  // neck, throat, the dewlap: a thin fold from the chin to between the forelegs
  const nb = J.neck, n2 = J.neck2;
  add('neck', [0, nb[1] - 0.02, nb[2] + 0.05], n2, 0.19 * C, 0.142 * C, { sx: 0.7 }); add('neck2', n2, [0, h[1] + 0.0, h[2] + 0.1], 0.142 * C, 0.106 * Math.min(1, H), { sx: 0.74 });
  if (K.deer) add('neck', [0, 1.05, -0.32], [0, 1.12, -0.6], 0.115, 0.1, { sx: 0.8, k: 0.09 }), add('body', [0, 1.08, -0.1], [0, 1.115, -0.42], 0.055, 0.085, { k: 0.13 });
  if (K.dewlap > 0.1) { const d = K.dewlap, g = 0.55 + 0.45 * d; add('dew', [0, 0.80 + 0.06 * (1 - d), -0.57], [0, lerp(0.86, n2[1] - 0.2 * g, 0.55), n2[2] + 0.07], 0.105 * g, 0.082 * g, { sx: 0.24, k: 0.055 }); add('dew', [0, 0.70 + 0.1 * (1 - d), -0.46], [0, 0.8 + 0.06 * (1 - d), -0.57], 0.075 * g, 0.105 * g, { sx: 0.3, k: 0.05 }); add('neck2', [0, n2[1] - 0.17 * g, n2[2]], [0, h[1] - 0.15, h[2] + 0.03], 0.078 * g, 0.04 * g, { sx: 0.26, k: 0.045 }); }
  // head: the domed brow of the Gir, cheeks, a long straight face, the broad muzzle with its open nostrils, the jaw
  const at = (x, y, z) => { const [b, c] = short(K, y, z); return [x * H, h[1] + b * H, h[2] + c * H]; }, hd = (a, b, ra, rb, o) => add('head', at(...a), at(...b), ra * H, rb * H, o), D = K.deer;
  hd([0, 0.02, 0.0], [0, 0.03, -0.07], 0.106, 0.1, { sx: 0.92, k: 0.04 }); if (!D) hd([0, 0.072 + 0.012 * K.dome, -0.035], [0, 0.052, -0.105], 0.084, 0.078, { sx: 1.08, k: 0.05 });
  hd([0, 0.0, -0.1], [0, D ? -0.11 : -0.128, D ? -0.285 : -0.3], 0.082, D ? 0.036 : 0.056, { sx: 0.84, k: 0.035 }); hd([0.05, -0.05, -0.045], [0.045, -0.085, -0.13], 0.058, 0.045, { mir: true, k: 0.035 });
  hd([0.058, 0.052, -0.095], [0.055, 0.036, -0.15], 0.027, 0.021, { mir: true, k: 0.022 }); hd([0.054, -0.014, -0.14], [0.034, -0.075, -0.23], 0.022, 0.018, { mir: true, k: 0.03 });      // the bone over the eye and under it
  hd([0.072, 0.018, -0.135], [0.085, 0.018, -0.137], 0.017, 0.019, { mir: true, neg: true, k: 0.012 });       // the socket
  const mz = D ? 0.72 : 1; hd([0.018 * mz, -0.138, -0.322], [0.032 * mz, -0.15, -0.342], 0.052 * mz, 0.047 * mz, { mir: true, k: 0.03 }); hd([0.018 * mz, -0.19, -0.312], [0.034 * mz, -0.192, -0.314], 0.041 * mz, 0.037 * mz, { mir: true, k: 0.02 });
  hd([0.036 * mz, -0.138, -0.392], [0.058 * mz, -0.126, -0.366], 0.009, 0.015, { mir: true, neg: true, k: 0.012 }); hd([0, -0.150, -0.4], [0, -0.21, -0.38], 0.005, 0.006, { neg: true, k: 0.014 });   // nostrils, the groove of the lip
  add('jaw', at(0, -0.1, -0.055), at(0, -0.208, -0.265), 0.054 * H, 0.037 * H, { sx: 0.84, k: 0.03 }); add('jaw', at(0, -0.226, -0.27), at(0, -0.232, -0.3), 0.034 * H * mz, 0.031 * H * mz, { sx: 1.15, k: 0.02 });
  // legs: forearm, knee, cannon, fetlock, pastern; thigh, stifle, gaskin, hock with its point, cannon, fetlock
  const fk = J.FRl, hq = J.HRu, hk = J.HRl;
  add('FRu', [0.15, 0.86, -0.42], [0.152, 0.66, -0.4], 0.115 * L * C, 0.08 * L, { mir: true }); add('FRu', [0.152, 0.66, -0.4], fk, 0.078 * L, 0.046 * L, { mir: true, k: 0.05 }); add('FRl', [fk[0], fk[1] + 0.016, fk[2] - 0.01], [fk[0], fk[1] - 0.03, fk[2] - 0.006], 0.053 * L, 0.045 * L, { mir: true, k: 0.03 });
  add('FRl', fk, [0.15, 0.2, -0.4], 0.038 * L, 0.032 * L, { mir: true, k: 0.03 }); add('FRl', [0.15, 0.36, -0.385], [0.15, 0.2, -0.385], 0.02 * L, 0.02 * L, { mir: true, k: 0.02 }); add('FRf', [0.15, 0.165, -0.4], [0.15, 0.155, -0.4], 0.042 * L, 0.04 * L, { mir: true, k: 0.025 }); add('FRf', [0.15, 0.13, -0.405], [0.15, 0.075, -0.422], 0.035 * L, 0.04 * L, { mir: true, k: 0.02 });
  add('HRu', hq, [0.165, 0.7, 0.4], 0.19 * C * (0.4 + 0.6 * L), 0.118 * L, { mir: true, k: 0.08 }); add('HRu', [0.165, 0.7, 0.42], hk, 0.112 * L, 0.045 * L, { mir: true, k: 0.05 }); add('HRl', [hk[0], hk[1] + 0.045, hk[2] + 0.03], [hk[0], hk[1] - 0.02, hk[2] + 0.005], 0.031 * L, 0.044 * L, { mir: true, k: 0.03 }); add('HRl', [hk[0], hk[1] - 0.0, hk[2] - 0.012], [hk[0], hk[1] - 0.05, hk[2] - 0.012], 0.047 * L, 0.041 * L, { mir: true, k: 0.03 });
  add('HRl', hk, [0.155, 0.2, 0.572], 0.04 * L, 0.033 * L, { mir: true, k: 0.03 }); add('HRf', [0.155, 0.165, 0.568], [0.155, 0.155, 0.567], 0.043 * L, 0.041 * L, { mir: true, k: 0.025 }); add('HRf', [0.155, 0.13, 0.565], [0.155, 0.075, 0.562], 0.036 * L, 0.041 * L, { mir: true, k: 0.02 });
  return P;
}

export const COATS = {
  // base, patch, how much patch, how broken it is, points (legs and face darkening), muzzle
  gir: { base: '#7f3b22', patch: '#ead9c0', amt: 0.42, frec: 1, point: '#5e2614', muzzle: '#4a332c' },
  girLight: { base: '#d9bfa0', patch: '#96471f', amt: 0.46, frec: 1, point: '#b98a64', muzzle: '#7a5a50' },
  sahiwal: { base: '#9a5230', patch: '#b56a42', amt: 0.3, frec: 0, point: '#6a321c', muzzle: '#b98474' },
  tharparkar: { base: '#ded8cc', patch: '#b7b0a4', amt: 0.4, frec: 0, point: '#96907e', muzzle: '#3c3632' },
  kapila: { base: '#c78a4e', patch: '#e2b27a', amt: 0.35, frec: 0, point: '#8a5428', muzzle: '#c09082' },
  fawn: { base: '#b9743e', patch: '#f3e6d0', amt: 0.24, frec: 0, point: '#8e5128', muzzle: '#c49a8c' },
  cream: { base: '#efe3cf', patch: '#c08a58', amt: 0.35, frec: 0, point: '#cbb394', muzzle: '#cfa398' },
  chital: { base: '#a5672f', patch: '#f4e6cc', amt: 0, frec: 2, point: '#7a4a22', muzzle: '#2a211d' },
};
const _flesh = new Map(), _eye = new Map(), _v = new THREE.Vector3();
/** The body of a kind at one level of detail: the head on a finer net than the trunk. */
function flesh(kind, K, J, level) {
  const key = `${kind}|${level}`; let r = _flesh.get(key); if (r) return r;
  const P = quadPrims(K, J), c = K.cell * [1, 1.6, 2.3][level], split = J.head[2] + 0.1 * K.headK, far = [[-9, -9, -9], [9, 9, 9]];
  if (level > 1) r = [blobMesh(P, c, K.blend)];
  else { const f = [0.0142, 0.026][level] * K.headK ** 0.5, a = [far[0].slice(), far[1].slice()], b = [far[0].slice(), far[1].slice()]; a[0][2] = split - c * 1.2; b[1][2] = split + c * 0.6; b[0][1] = 0.7; r = [blobMesh(P, c, K.blend, a), blobMesh(P, f, K.blend, b)]; }
  _flesh.set(key, r); return r;
}

export function sculptQuad(kind, coat, level, { horns = 'gir', garland = false, bell = false } = {}) {
  const K = KINDS[kind], J = joints(K), B = new Beast(), H = K.headK, h = J.head, base = lin(coat.base), point = lin(coat.point), muz = lin(coat.muzzle), pale = mix(base, [0.85, 0.78, 0.66], 0.55), rose = lin('#c79a88'), fine = level === 0;
  const parts = flesh(kind, K, J, level), field = parts[0].field, up = (x, y, z) => { const [b, c] = short(K, y, z); return [x * H, h[1] + b * H, h[2] + c * H]; }, hornC = (t) => mix(lin('#8c7c66'), lin('#1f1a17'), sm(0.1, 0.8, t));
  const colour = (p, n) => {
    const q = K.snout || 1, d0 = (h[2] - p[2]) / H, dz = d0 > 0.15 ? 0.15 + (d0 - 0.15) / q : d0, dy = (p[1] - h[1]) / H / lerp(1, q, 0.75 * sm(0.15, 0.34, dz)), face = p[2] < h[2] - 0.02 && dy < 0.2;
    // wet black muzzle: nose pad and lips; bare udder
    const wet = face ? sm(0.338, 0.358, dz - Math.max(0, dy + 0.115) * 0.75) * (1 - 0.75 * sm(-0.19, -0.206, dy)) : 0, bare = K.udder && p[1] < 0.64 && p[2] > 0.12 && p[2] < 0.55 && Math.abs(p[0]) < 0.13 ? 1 : 0;
    if (bare) return [rose, 0, null, 0.3];
    // countershaded belly and inner legs, darker points, a pale ring round eye and muzzle
    let c = mix(base, pale, clamp(-n[1] - 0.2, 0, 1) * (p[1] > 0.5 ? 0.62 : 0.2)); c = mix(c, point, sm(0.5, 0.1, p[1]) * 0.5 + (face ? sm(0.12, 0.27, dz) * 0.34 : 0) + (K.hump > 0.5 ? sm(1.24, 1.42, p[1]) * sm(-0.6, -0.4, p[2]) * 0.3 : 0) + (K.dewlap > 0.5 ? sm(0.12, 0.02, Math.abs(p[0])) * sm(0.95, 0.75, p[1]) * sm(-0.45, -0.6, p[2]) * 0.3 : 0));
    if (face) { c = mix(c, pale, sm(0.285, 0.325, dz) * (1 - wet) * 0.6); const ex = Math.hypot((dz - 0.137) / 0.045, (dy - 0.012) / 0.04); c = mix(c, mix(base, [0.03, 0.02, 0.015], 0.5), sm(1.0, 0.6, ex) * sm(0.05, 0.068, Math.abs(p[0]) / H) * 0.45); }
    return [wet > 0 ? mix(c, muz, wet) : c, 0, null, wet];
  };
  for (const m of parts) B.blob(m, colour);
  // hooves: two toes each, dewclaws behind
  for (const [leg, x, z] of [['FR', 0.15, HOOF_F[1]], ['FL', -0.15, HOOF_F[1]], ['HR', 0.155, HOOF_H[1]], ['HL', -0.155, HOOF_H[1]]]) for (const s of [-1, 1]) {
    const w = K.limb ** 0.5, hc = (t) => mix(lin('#4a3d34'), lin('#1e1815'), t);
    B.tube([[x + s * 0.019 * w, 0.082, z + 0.006], [x + s * 0.021 * w, 0.06, z - 0.004], [x + s * 0.023 * w, 0.02, z - 0.022], [x + s * 0.0235 * w, 0.0, z - 0.028]], (t) => (0.0255 + 0.0085 * t) * w, fine ? 10 : 6, hc, 2, `${leg}f`);
    if (fine) B.ball([x + s * 0.02, 0.135, z + 0.045], [0.011, 0.016, 0.011], hc(0.3), 2, `${leg}f`, 7, 5);
  }
  for (const s of [-1, 1]) {
    // ---- the eye: set to the surface of its own socket; lids that close, lashes that shade it
    const R = s > 0 ? 'R' : 'L', ek = `${kind}|${level}`; let ex = _eye.get(ek); const ey = h[1] + 0.018 * H, ez = h[2] - 0.135 * H, r = (K.deer ? 0.0275 : 0.0262) * H * (K.young ? 1.1 : 1);
    if (ex === undefined) _eye.set(ek, (ex = K.deer ? 0.069 * H : 0.0765 * H)); const e = [s * (ex - r * 0.62), ey, ez], tilt = 0.2, lash = mix(base, [0.01, 0.008, 0.006], 0.9), rim = mix(mix(base, point, 0.4), [0.012, 0.008, 0.006], 0.72), iris = lin(K.deer ? '#5a3216' : '#54301a');
    const dir = (psi, el) => { const c = Math.cos(el), a = psi + tilt; return [s * c * Math.cos(a), Math.sin(el), -c * Math.sin(a)]; };     // (psi: from straight out, + forward)
    { const o = B.k.length, seg = fine ? 18 : 9, rings = fine ? 12 : 6; B.ball(e, [r, r, r], iris, 3, 'head', seg, rings); const ct = Math.cos(tilt), st = Math.sin(tilt); for (let i = o; i < B.k.length; i++) { const d = [(B.p[i * 3] - e[0]) / r, (B.p[i * 3 + 1] - e[1]) / r, (B.p[i * 3 + 2] - e[2]) / r]; B.r[i * 3] = d[0] * s * ct - d[2] * st; B.r[i * 3 + 1] = d[1]; B.r[i * 3 + 2] = d[2] * ct + d[0] * s * st; B.h[i] = [0, 0, 0]; } }
    if (level < 2) {
      const np = fine ? 13 : 7, nt = fine ? 5 : 3, W = 1.42, sheet = (rad, open, span, bone, sign) => {
        const o = B.k.length; for (let i = 0; i <= nt; i++) for (let j = 0; j <= np; j++) { const psi = lerp(-W, W, j / np), arc = Math.max(0, 1 - Math.abs(psi / W) ** 2.6), t = i / nt, el = sign * lerp(open * arc ** 0.7, span, t * t * 0.4 + t * 0.6), d = dir(psi, el), q = r * (rad + 0.05 * sm(0, 0.25, t) + 0.035 * sm(0.18, 0, t)); B.v([e[0] + d[0] * q, e[1] + d[1] * q, e[2] + d[2] * q], [d[0], d[1] + sign * 0.35 * (0.3 - t), d[2]], mix(rim, mix(base, point, 0.3), sm(0.22, 0.6, t)), 0, bone, undefined, null, 0.95, t < 0.2 ? 0.22 : 0); }
        for (let i = 0; i < nt; i++) for (let j = 0; j < np; j++) { const a = o + i * (np + 1) + j, b = a + np + 1; if (s * sign > 0) B.ix.push(a, b, b + 1, a, b + 1, a + 1); else B.ix.push(a, b + 1, b, a, a + 1, b + 1); }
      };
      sheet(1.09, 0.80, 1.85, `lid${R}`, 1); sheet(1.06, 0.62, 1.4, 'head', -1);
      if (fine) for (let i = 0; i < 17; i++) { const psi = lerp(-1.15, 0.72, i / 16), arc = Math.max(0, 1 - Math.abs(psi / W) ** 2.6), d = dir(psi, 0.80 * arc ** 0.7), q = r * 1.12, L = r * (0.45 + 0.42 * Math.sin((i / 16) * Math.PI)) * (K.young || K.deer ? 1.2 : 1), a = [e[0] + d[0] * q, e[1] + d[1] * q, e[2] + d[2] * q], out = [d[0], 0.02, d[2] + 0.3]; B.blade([a, [a[0] + out[0] * L * 0.6, a[1] + L * 0.02, a[2] + out[2] * L * 0.4], [a[0] + out[0] * L * 0.95, a[1] + L * 0.3, a[2] + out[2] * L * 0.75]], r * 0.026, [0, 0.3, 1], lash, 9, `lid${R}`, null, [0, 0, 0]); }
    }
    if (level < 2) { const m = K.deer ? 0.72 : 1; B.tube(curve([up(s * 0.034 * m, -0.142, -0.3745), up(s * 0.046 * m, -0.137, -0.3715), up(s * 0.058 * m, -0.13, -0.3585), up(s * 0.064 * m, -0.134, -0.347)], 7), (t) => (0.0045 + 0.0085 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95))) * H * m, 8, lin('#070404'), 1, 'head', 0.75); }
    // ---- ears: the Gir's long leaves, folded and curled at the tip; short cups on a deer
    const E = J[`ear${R}`], inner = mix(lin('#dba592'), base, 0.22), eb = `ear${R}`, nu = fine ? 8 : 4;
    if (K.deer) B.leaf(curve([[E[0] * 0.9, E[1], E[2]], [E[0] + s * 0.05, E[1] + 0.045, E[2] + 0.005], [E[0] + s * 0.1, E[1] + 0.075, E[2] + 0.01], [E[0] + s * 0.145, E[1] + 0.095, E[2] + 0.012]], fine ? 8 : 4), Array.from({ length: fine ? 9 : 5 }, (_, i, n = fine ? 8 : 4) => 0.004 + 0.036 * Math.sin(Math.PI * Math.pow(i / n, 0.75) * 0.96 + 0.1)), [0, 0.5, s * 0.1 - 0.6], s * 0.55, base, inner, eb, 0, 1, nu);
    else {
      const L = K.young ? 0.86 : 1, n = fine ? 12 : 6, mid = curve([[E[0] * 0.86, E[1] - 0.004, E[2]], [E[0] + s * 0.05 * L, E[1] - 0.012, E[2] - 0.004], [E[0] + s * 0.1 * L, E[1] - 0.07 * L, E[2] - 0.012], [E[0] + s * 0.128 * L, E[1] - 0.15 * L, E[2] - 0.022], [E[0] + s * 0.128 * L, E[1] - 0.225 * L, E[2] - 0.042], [E[0] + s * 0.112 * L, E[1] - 0.27 * L, E[2] - 0.062]], n);
      B.leaf(mid, mid.map((_, i) => { const t = i / n; return 0.006 + 0.052 * L * Math.pow(Math.sin(Math.PI * Math.min(1, 0.09 + 0.91 * Math.pow(t, 0.8))), 0.75) * (1 - 0.1 * t); }), [0, 0.35, -1], s * -0.62, inner, mix(base, point, 0.3), eb, 1, 0, nu);
    }
    // ---- horns: the Gir's sweep back and down before they turn up; a lyre on the Tharparkar; a stag's antlers
    const Hh = (x, y, z) => [s * x * H, h[1] + y * H, h[2] + z * H], seg = fine ? 12 : 6, ng = fine ? 22 : 10;
    const horn = (pts, r0, k) => { const c = curve(pts.map((q) => Hh(...q)), ng); B.tube(c, (t) => r0 * (1 - k * t) * (1 + 0.035 * Math.sin(t * 60) * (1 - t)), seg, hornC, 2, 'head'); B.ball(c[ng], [r0 * (1 - k), r0 * (1 - k), r0 * (1 - k)], hornC(1), 2, 'head', 6, 4); };
    if (horns === 'gir') horn([[0.055, 0.095, 0.0], [0.125, 0.125, 0.045], [0.185, 0.09, 0.125], [0.205, 0.045, 0.215], [0.18, 0.065, 0.3], [0.13, 0.135, 0.34]], 0.031, 0.76);
    else if (horns === 'lyre') horn([[0.05, 0.105, -0.01], [0.125, 0.18, 0.0], [0.17, 0.3, 0.01], [0.152, 0.4, 0.0], [0.115, 0.47, -0.03]], 0.027, 0.74);
    else if (horns === 'antler') { const main = curve([Hh(0.045, 0.09, 0.02), Hh(0.13, 0.24, 0.1), Hh(0.25, 0.42, 0.18), Hh(0.3, 0.63, 0.13), Hh(0.26, 0.82, 0.02)], 16); B.tube(main, (t) => 0.021 * (1 - 0.6 * t), 8, lin('#7a5c3a'), 2, 'head'); B.tube(curve([Hh(0.07, 0.15, 0.04), Hh(0.09, 0.22, -0.05), Hh(0.1, 0.34, -0.11)], 7), (t) => 0.014 * (1 - 0.8 * t), 6, lin('#8a6a44'), 2, 'head'); B.tube(curve([main[10], [main[10][0] + s * 0.05, main[10][1] + 0.08, main[10][2] + 0.09], [main[10][0] + s * 0.06, main[10][1] + 0.2, main[10][2] + 0.1]], 7), (t) => 0.013 * (1 - 0.8 * t), 6, lin('#8a6a44'), 2, 'head'); }
  }
  // ---- hair at the poll between the horns, whiskers on the chin
  if (fine && !K.deer) { const rnd = mulberry32(31); for (let i = 0; i < 54; i++) { const x = (rnd() - 0.5) * 0.10, [p, nn] = surfaceAt(field, up(0, 0.03, -0.03), [x * 7, 1, 0.45 - rnd() * 0.95], 0.02, 0.3), l = 0.02 + rnd() * 0.02, t = [x * 2, -nn[2] * 0 - 0.25, -1], q = (k, h) => [p[0] + t[0] * l * k + nn[0] * h, p[1] + (nn[2] * 1.0) * l * k + nn[1] * h, p[2] - nn[1] * l * k + nn[2] * h]; B.blade([q(0, 0), q(0.5, l * 0.2), q(1, l * 0.12)], 0.0013, [1, 0, 0], mix(base, point, rnd() * 0.45), 9, 'head', null, [0, 0.3, 0]); } for (let i = 0; i < 14; i++) { const x = (rnd() - 0.5) * 0.06, p = up(x, -0.236 - rnd() * 0.006, -0.27 - rnd() * 0.04); B.blade([[p[0], p[1] + 0.012, p[2]], [p[0] + x * 0.1, p[1] - 0.012, p[2]], [p[0] + x * 0.25, p[1] - 0.026, p[2] + 0.004]], 0.0006, [0, 0, 1], mix(pale, muz, 0.3), 9, 'jaw', null, [0, 0, 0]); } }
  // ---- the tail: a cord with a full, loose switch
  const tw = (t) => (t < 0.2 ? [['tail', 0.3 + t * 3.5], ['body', 0.7 - t * 3.5]] : t < 0.45 ? 'tail' : t < 0.6 ? [['tail', (0.6 - t) / 0.15], ['tail2', (t - 0.45) / 0.15]] : t < 0.85 ? 'tail2' : [['tail2', (1 - t) / 0.15], ['tail3', 1 - (1 - t) / 0.15]]);
  if (K.deer) B.tube(curve([[0, 1.1, 0.66], [0, 1.04, 0.74], [0, 0.93, 0.77], [0, 0.86, 0.77]], 9), (t) => 0.03 * (1 - 0.7 * t), 7, (t, g) => (Math.sin(g) > 0 ? base : [0.8, 0.74, 0.64]), 0, 'tail');
  else {
    B.tube(curve([[0, 1.115, 0.655], [0, 1.05, 0.738], [0, 0.84, 0.757], [0, 0.62, 0.752], [0, 0.5, 0.747]], fine ? 18 : 8), (t) => lerp(0.034, 0.0125, sm(0, 0.35, t)), fine ? 8 : 5, base, 0, tw);
    const sw = mix(point, [0.02, 0.015, 0.012], 0.62), rnd = mulberry32(77), tb = (q) => (q < 0.35 ? 'tail3' : q < 0.6 ? [['tail3', 0.5], ['tail4', 0.5]] : 'tail4'), n = fine ? 46 : level ? 0 : 0;
    B.tube(curve([[0, 0.53, 0.747], [0, 0.44, 0.75], [0, 0.34, 0.748], [0, 0.24, 0.744]], 8), (t) => 0.011 + (fine ? 0.016 : 0.028) * Math.sin(Math.PI * clamp(t * 0.8 + 0.1, 0, 1)) * (1 - 0.6 * t), 7, sw, 9, tb);
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, r1 = 0.012 + rnd() * 0.03, y0 = 0.56 - rnd() * 0.12, L = 0.24 + rnd() * 0.16, c = Math.cos(a), z = Math.sin(a); B.blade([[c * 0.009, y0, 0.748 + z * 0.009], [c * r1, y0 - L * 0.4, 0.748 + z * r1], [c * r1 * 1.1, y0 - L * 0.75, 0.748 + z * r1 * 1.1], [c * r1 * 0.5, y0 - L, 0.748 + z * r1 * 0.5]], 0.0042, [-z, 0, c], mix(sw, base, rnd() * 0.4), 9, tb, null, [0, 1.6, 0]); }
  }
  // ---- marigolds round the neck, a bell on a red cord
  const ring = (c, d3, from, gap, n) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, d = d3(Math.sin(a), Math.cos(a)), l = Math.hypot(...d); return surfaceAt(field, c, [d[0] / l, d[1] / l, d[2] / l], from, 0.5)[0].map((x, e) => x + (d[e] / l) * gap); });
  if (garland) { const cols = ['#f29a1e', '#f4c430', '#c8284a', '#f6f1e4'].map(lin), n = level ? 22 : 34, R = ring([0, J.neck[1] - 0.03, J.neck[2] - 0.12], (x, y) => [x * 0.8, y * 0.92, y * 0.42], 0.05, 0.012, n); R.forEach((p, i) => { const rr = i % 2 ? 0.026 : 0.029, low = clamp((J.neck[1] - p[1]) * 3.2, 0, 0.85), c = cols[(i * 3) % 4]; B.ball(p, [rr, rr, rr * 0.92], (d) => mix(c, [c[0] * 0.55, c[1] * 0.42, c[2] * 0.4], 0.5 + 0.5 * Math.sin(Math.atan2(d[0], d[2]) * 7 + d[1] * 9)), 4, [['gar', low], ['neck', 0.6 * (1 - low)], ['body', 0.4 * (1 - low)]], fine ? 9 : 5, fine ? 6 : 3); }); }
  if (bell) { const n = fine ? 26 : 12, L = ring(J.neck2, (x, y) => [x, y * 0.9, y * 0.42], 0.03, 0.006, n), low = L.reduce((a, b) => (b[1] < a[1] ? b : a)); L.push(L[0]); B.tube(L, 0.0085, fine ? 7 : 4, lin('#a8322c'), 4, 'neck2'); const y = low[1] - 0.012; B.tube([[0, y, low[2]], [0, y - 0.016, low[2]], [0, y - 0.04, low[2]], [0, y - 0.066, low[2]], [0, y - 0.072, low[2]]], (t) => [0.006, 0.02, 0.03, 0.036, 0.039][Math.round(t * 4)], fine ? 14 : 7, lin('#c79a3a'), 5, 'bell'); B.ball([0, y - 0.074, low[2]], [0.009, 0.012, 0.009], lin('#8a6a2a'), 5, 'bell', 7, 5); J.bell = [0, y, low[2]]; }
  return { b: B, J, names: NAMES, parents: PARENT };
}

// One cow, calf or deer: grazes, looks up, chews its cud, walks to a new place in its patch, lies down to rest; a calf
// nuzzles whoever is near it and has its mad quarter-minute.
export class Beastling {
  constructor(h, i, spec, J) {
    const base = i * NAMES.length; this.n = {}; NAMES.forEach((nm, k) => (this.n[nm] = h.bones[base + k])); this.J = J; this.spec = spec; this.K = KINDS[spec.kind];
    this.rnd = mulberry32((spec.seed ?? i) * 977 + 13); this.scale = spec.scale ?? (spec.kind === 'calf' ? 0.58 : spec.kind === 'deer' ? 0.66 : 1.0);
    this.x = this.y = this.z = 0; this.yaw = 0; this.v = 0; this.g = 0; this.r = 0; this.look = 0; this.lookT = 0; this.earT = [1, 2.3]; this.state = 'stand'; this.timer = 2 + this.rnd() * 5; this.ground = () => 0; this.target = null; this.nz = 0; this.hop = 0; this.cud = 4 + this.rnd() * 20; this.chew = 1; this.oldYaw = 0; this.oldV = 0; this.lean = 0; this.pitchG = 0; this.fresh = true;
    this.sp = { hump: new Sway(2.1, 0.16), dewX: new Sway(1.45, 0.13), dewZ: new Sway(1.3, 0.13), bell: new Sway(1.9, 0.08), gar: new Sway(1.5, 0.12), earR: new Sway(2.6, 0.2), earL: new Sway(2.4, 0.2), t1: new Sway(0.9, 0.35), t2: new Sway(1.0, 0.24), t3: new Sway(1.15, 0.18), t4: new Sway(1.3, 0.16) };
    this.blink = new Blink(this.rnd, spec.kind === 'deer' ? 2.6 : 4.2); this.swat = 0; this.swatT = 1 + this.rnd() * 5; this.dim = {};
    for (const [k, f, hoof] of [['FR', 1, HOOF_F], ['FL', 1, HOOF_F], ['HR', -1, HOOF_H], ['HL', -1, HOOF_H]]) { const a = J[`${k}u`], b = J[`${k}l`], e = J[`${k}f`]; this.dim[k] = { f, a, b, e, hoof: [a[0], 0, hoof[1]], L1: Math.hypot(a[1] - b[1], a[2] - b[2]), L2: Math.hypot(b[1] - e[1], b[2] - e[2]), ru: Math.atan2(-(b[2] - a[2]), a[1] - b[1]), rl: Math.atan2(-(e[2] - b[2]), b[1] - e[1]), py: e[1], pz: e[2] - hoof[1] }; }
    this.feet = new Feet([['HL', 0], ['FL', 0.25], ['HR', 0.5], ['FR', 0.75]].map(([key, off]) => ({ key, off, x: this.dim[key].hoof[0], z: this.dim[key].hoof[2], lift: 0.1 })), { duty: 0.66, stride: this.K.deer ? 0.94 : 1.06 });
  }

  /** patch: { at: [x, z], r, ground(x, z), rest?: lies down, still?: never walks, face? } */
  settle({ at, yaw = 0, r = 0, ground, rest = false, still = false, follow = null }) {
    this.home = at; this.R = r; this.ground = ground || this.ground; this.x = at[0]; this.z = at[1]; this.y = this.ground(this.x, this.z); this.yaw = this.oldYaw = yaw; this.still = still || r < 0.5; this.lie = rest; this.follow = follow; if (rest) { this.state = 'rest'; this.r = 1; } this.fresh = true;
  }

  think() {
    const q = this.rnd(), calf = this.K.young; if (this.lie) { this.state = 'rest'; this.timer = 9 + 9 * this.rnd(); this.lookT = (q - 0.5) * 1.1; return; }
    if (calf && !this.still && this.R > 1.1 && q < 0.13) { this.state = 'gambol'; this.timer = 2.6 + this.rnd() * 1.6; this.turn = (this.rnd() < 0.5 ? -1 : 1) * (0.9 + 0.5 * this.rnd()); return; }
    if (calf && q < 0.36) { this.state = 'nuzzle'; this.timer = 5 + this.rnd() * 5; this.lookT = (this.rnd() < 0.5 ? -1 : 1) * (0.25 + 0.5 * this.rnd()); return; }
    if (this.state !== 'walk' && !this.still && q < 0.46) { const a = this.rnd() * TAU, d = Math.sqrt(this.rnd()) * this.R, c = this.follow ? [this.follow.x, this.follow.z] : this.home; this.target = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]; if (this.follow && Math.hypot(this.target[0] - this.follow.x, this.target[1] - this.follow.z) < 1) this.target[0] += 1.2; this.state = 'walk'; this.timer = 26; }
    else if (q < 0.8) { this.state = 'graze'; this.timer = 8 + this.rnd() * 14; } else { this.state = 'stand'; this.timer = 4 + this.rnd() * 7; this.lookT = (this.rnd() - 0.5) * 1.5; }
  }

  update(dt, t) {
    dt = Math.min(dt, 0.06); this.timer -= dt; if (this.timer <= 0) this.think();
    const s = this.scale; let want = 0;
    if (this.path) { const p = this.path; this.s = (this.s || 0) + this.v * dt; const a = p.at(this.s), ax = a[0], az = a[2], b = p.at(this.s + 0.6); this.x = ax; this.z = az; this.yaw += angleDelta(this.yaw, yawTo(b[0] - ax, b[2] - az)) * (this.fresh ? 1 : Math.min(1, dt * 2.2)); want = (this.pace || 0.7) * this.feet.ease; this.state = 'walk'; this.v += (want - this.v) * Math.min(1, dt * 1.5); }
    else {
      if (this.state === 'walk') { const dx = this.target[0] - this.x, dz = this.target[1] - this.z, d = Math.hypot(dx, dz); if (d < 0.35) { this.state = 'graze'; this.timer = 7 + this.rnd() * 12; } else { const turn = angleDelta(this.yaw, yawTo(dx, dz)); const e = this.feet.ease; this.yaw += clamp(turn, -0.55 * dt, 0.55 * dt) * e; want = (this.K.deer ? 0.8 : 0.62) * (1 - 0.7 * sm(0.3, 1.3, Math.abs(turn))) * Math.sqrt(s) * e; } }
      else if (this.state === 'gambol') { const hx = this.home[0] - this.x, hz = this.home[1] - this.z, out = Math.hypot(hx, hz) / Math.max(1, this.R), pull = angleDelta(this.yaw, yawTo(hx, hz)); this.yaw += (out > 0.75 ? clamp(pull, -2.2, 2.2) : this.turn) * dt * this.feet.ease; want = 1.7 * Math.max(0.45, this.feet.ease); }
      this.v += (want - this.v) * Math.min(1, dt * (want < this.v * 0.6 ? 6 : this.state === 'gambol' ? 3 : 1.8)); if (this.v < 0.004) this.v = 0; this.x -= Math.sin(this.yaw) * this.v * dt; this.z -= Math.cos(this.yaw) * this.v * dt;
    }
    this.y = this.ground(this.x, this.z); this.pose(dt, t);
  }

  pose(dt, t) {
    const n = this.n, J = this.J, s = this.scale, K = this.K, seed = this.spec.seed ?? 1, k = (r) => 1 - Math.exp(-r * dt), sp = this.sp, hop = (this.hop += ((this.state === 'gambol' ? 1 : 0) - this.hop) * k(4));
    if (this.fresh) { this.feet.plant(this); this.fresh = false; this.oldYaw = this.yaw; }
    this.g += ((this.state === 'graze' ? 1 : 0) - this.g) * k(1.1); this.r += ((this.lie ? 1 : 0) - this.r) * k(0.8); this.nz += ((this.state === 'nuzzle' ? 1 : 0) - this.nz) * k(1.8); this.look += ((this.state === 'stand' || this.state === 'rest' || this.state === 'nuzzle' ? this.lookT : 0) - this.look) * k(1.3);
    const g = sm(0, 1, this.g), L = this.r, nz = this.nz, w = sm(0.03, 0.3, this.v / s) * (1 - hop), F = this.feet; F.duty = lerp(0.66, 0.42, hop); F.stride = lerp(K.deer ? 0.94 : 1.06, 1.6, hop); for (const f of F.f) f.lift = lerp(0.1, 0.17, hop);
    const landed = L < 0.5 ? F.step(this, dt) : 0, ph = F.phase * TAU, breath = Math.sin(t * (this.v > 1 ? 3.1 : 1.35) + seed * 2);
    // the ground under fore and hind feet pitches the body; the weight goes over whichever feet stand
    let fy = 0, hy = 0, lat = 0; for (const f of F.f) { const front = f.key[0] === 'F'; if (front) fy += f.wy - f.y; else hy += f.wy - f.y; lat += (f.sw ? -1 : 0.4) * Math.sign(f.x); } fy /= 2; hy /= 2;
    const slope = Math.atan2(fy - hy, 0.98 * s), base = (fy + hy) / 2; this.pitchG += (clamp(slope, -0.4, 0.4) - this.pitchG) * k(5); this.lean += (lat * 0.016 - this.lean) * k(5); this.gy = this.gy === undefined || Math.abs(this.gy - base) > 0.6 ? base : this.gy + (base - this.gy) * k(9);
    const drop = (K.young ? 0.542 : K.deer ? 0.538 : 0.53) * L, b = n.body, buck = hop * Math.sin(ph * 2 + 0.6), pitch = this.pitchG * (1 - L) - 0.045 * g + buck * 0.17, roll = this.lean * w + Math.sin(ph) * 0.012 * w + 0.03 * L, gy = L > 0.5 ? this.y : this.gy;
    const cx = Math.cos(this.yaw), sx = Math.sin(this.yaw), lx = this.lean * 0.9 * s * w; b.position.set(this.x + lx * cx, gy + (J.body[1] - drop + Math.abs(Math.sin(ph * 2)) * 0.01 * w - 0.014 + hop * 0.055 * (1 + Math.sin(ph * 2))) * s, this.z - lx * sx); b.scale.set(s * (1 + breath * 0.0065), s * (1 + breath * 0.002), s); b.rotation.set(pitch, this.yaw, roll, 'YXZ');
    // hooves: from the world into the body's own frame
    const cp = Math.cos(pitch), spz = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    for (const f of F.f) {
      const key = f.key, D = this.dim[key], wx = f.wx - b.position.x, wy = f.wy - b.position.y, wz = f.wz - b.position.z; let x = (wx * cx - wz * sx) / s, z = (wx * sx + wz * cx) / s, y = wy / s;
      // (the fetlock over the hoof, turned with the hoof's own roll)
      const c = Math.cos(f.roll), q = Math.sin(f.roll), toe = -0.03; y += D.py * c - (D.pz - toe) * q; z += toe + D.py * q + (D.pz - toe) * c;
      let yy = y * cp + z * spz, zz = z * cp - y * spz, xx = x * cr + yy * sr; yy = yy * cr - x * sr;
      const lp = reach(n[`${key}u`], n[`${key}l`], D.a[0], D.a[1] - J.body[1], D.a[2], xx, yy, zz, D.L1, D.L2, D.f, D.ru, D.rl); let hoof = f.roll - lp - pitch;
      // lying down: forelegs folded under the brisket, hind legs drawn up along the belly
      if (L > 0.001) { const front = D.f > 0, side = Math.sign(D.a[0]), u = front ? 0.96 : 0.84, l = front ? -1.46 : 1.47, up = n[`${key}u`], low = n[`${key}l`], q = sm(0, 1, L); up.position.lerp(_v.set(D.a[0] * (front ? 0.95 : 1.05), D.a[1] - J.body[1], D.a[2] + (front ? 0.02 : 0.04)), q); up.rotation.x = lerp(up.rotation.x, u - D.ru, q); up.rotation.z = lerp(up.rotation.z, side * (front ? 0.05 : 0.34), q); low.rotation.x = lerp(low.rotation.x, l - u - (D.rl - D.ru), q); hoof = lerp(hoof, front ? -0.55 : 0.16, q); }
      n[`${key}f`].rotation.x = hoof;
    }
    // neck and head: down to the grass, up to look, out to nuzzle; the cud goes round, and stops to be swallowed
    this.cud -= dt; if (this.cud < 0) { this.chew = this.chew ? 0 : 1; this.cud = this.chew ? 16 + this.rnd() * 26 : 2 + this.rnd() * 3; }
    const eat = g > 0.6, chew = (eat || (this.chew && this.state !== 'nuzzle' && hop < 0.2) ? 1 : 0) * (K.deer && !eat ? 0.5 : 1); this.ch = (this.ch || 0) + (chew - (this.ch || 0)) * k(4); const c = t * (eat ? 7.4 : 5.6) + seed, dn = K.deer ? 1.42 : 0.92, nod = Math.sin(ph * 2 + 0.6) * 0.045 * w + buck * -0.16;
    const tear = eat ? Math.max(0, Math.sin(t * 0.9 + seed)) ** 3 * 0.13 : 0, sway = Math.sin(t * 0.33 + seed) * 0.22 * g, push = nz * (0.5 + 0.5 * Math.sin(t * 2.6 + seed)) * 0.16, idle = 0.022 * Math.sin(t * 0.53 + seed) + 0.012 * Math.sin(t * 1.27 + seed * 3);
    const up = this.pitchG * -0.6; n.neck.rotation.set(up - dn * g - nod - 0.12 * L + breath * 0.004 + 0.16 * nz - push + idle, this.look * 0.4 + sway, 0, 'YXZ'); n.neck2.rotation.set(-(K.deer ? 0.95 : 0.42) * g - nod * 0.5 + 0.1 * nz, this.look * 0.35 + sway * 0.5, 0, 'YXZ');
    n.head.rotation.set((K.deer ? 0.95 : 0.3) * g + tear + nod * 0.8 + 0.05 * Math.sin(t * 0.41 + seed) + 0.12 * L + 0.34 * nz - push * 0.8, this.look * 0.3 + 0.1 * nz * Math.sin(t * 1.3 + seed), 0.05 * Math.sin(t * 0.29 + seed) + 0.2 * nz * Math.sin(t * 0.8 + seed) + 0.012 * this.ch * Math.cos(c), 'YXZ');
    n.jaw.rotation.set(this.ch * (0.035 + 0.045 * Math.sin(c)), this.ch * 0.085 * Math.cos(c), this.ch * 0.03 * Math.cos(c));
    // lids: a blink, drowsy over the cud
    const lid = Math.max(this.blink.step(dt), 0.3 * L + 0.12 * this.ch * (1 - g)) * 1.36; n.lidR.rotation.z = -lid; n.lidL.rotation.z = lid;
    // ---- what swings a moment later: turning, stopping and every hoof that lands push the loose flesh and the bell
    const inv = 1 / Math.max(dt, 1e-3), yr = clamp(angleDelta(this.oldYaw, this.yaw) * inv, -2, 2), acc = clamp((this.v - this.oldV) * inv, -2, 2); this.oldYaw = this.yaw; this.oldV = this.v; const side = this.rnd() < 0.5 ? -1 : 1;
    if (landed) { const e = Math.min(1, 0.35 + this.v / s) * landed; sp.hump.v += 0.35 * e * side; sp.dewZ.v += 0.75 * e * side; sp.dewX.v += 0.55 * e; sp.bell.v += 1.6 * e * side; sp.gar.v += 0.6 * e * side; sp.earR.v += 0.5 * e; sp.earL.v += 0.5 * e; } sp.bell.v += this.ch * Math.cos(c) * dt * 0.9; sp.dewZ.v += this.ch * Math.cos(c) * dt * 0.5;
    n.hump.rotation.z = sp.hump.step(-roll * 1.6 - yr * 0.05, dt); n.dew.rotation.set(sp.dewX.step(-pitch * 0.4 + acc * 0.05, dt), 0, sp.dewZ.step(-roll * 1.5 - yr * 0.14 - n.neck.rotation.y * 0.35, dt)); n.bell.rotation.set(-(n.neck.rotation.x + n.neck2.rotation.x + pitch), 0, sp.bell.step(-yr * 0.2, dt)); n.gar.rotation.set(-(n.neck.rotation.x + pitch) * 0.35, 0, sp.gar.step(-yr * 0.12 - roll, dt));
    // ears flick at flies and lag behind the head; the tail swats, its switch arriving last
    for (let e = 0; e < 2; e++) { const q = e ? sp.earL : sp.earR, sd = e ? -1 : 1; this.earT[e] -= dt; if (this.earT[e] < 0) { this.earT[e] = this.rnd() < 0.3 ? 0.22 : 1.6 + this.rnd() * 5; q.v += 7 * (0.6 + 0.6 * this.rnd()); } const y = q.step(0.06 * Math.sin(t * 0.7 + e * 2 + seed) + 0.25 * nz + 0.35 * hop - n.jaw.rotation.y * sd * 0.3, dt); n[e ? 'earL' : 'earR'].rotation.set(-0.35 * y - 0.25 * g * 0.5, sd * -0.45 * y, sd * (0.75 * y + 0.12 * g)); }
    this.swatT -= dt; if (this.swatT < 0) { this.swatT = 2.5 + this.rnd() * 6; this.swat = (this.rnd() < 0.5 ? -1 : 1) * (0.5 + 0.5 * this.rnd()); } this.swat *= Math.exp(-1.5 * dt); const beat = Math.sin(t * 1.7 + seed) * 0.12 + this.swat * 0.95, lift = 0.03 + 1.75 * hop + Math.abs(this.swat) * 0.25;
    const a1 = sp.t1.step(beat, dt), a2 = sp.t2.step(a1, dt), a3 = sp.t3.step(a2, dt), a4 = sp.t4.step(a3, dt); const hang = 1 - 0.8 * L; n.tail.rotation.set(-lift - pitch * 0.7 - 0.25 * L, 0, a1 * 0.8 * hang + 0.1 * L); n.tail2.rotation.set(-0.05 - 0.35 * hop - 0.45 * L, 0, ((a2 - a1) * 1.5 + a2 * 0.35) * hang + 0.3 * L); n.tail3.rotation.set(-0.04 - 0.3 * hop - 0.72 * L, 0, ((a3 - a2) * 1.7 + a3 * 0.3) * hang + 0.25 * L); n.tail4.rotation.set(-0.03 - 0.08 * L, 0, ((a4 - a3) * 2 + a4 * 0.25) * hang);
  }
}

/** Metres: where a herd or a flock changes to its second and its third level of detail, and stops casting shadows. */
export const CREATURE_DETAIL = Object.freeze({ mid: 9, far: 30, shadow: 44 });
/** animals: [{ kind: 'cow'|'calf'|'deer', coat, horns, scale, garland, bell, seed }] in one draw call. */
export function buildHerd(animals, material = createHideMaterial(), name = 'vrindavan-herd') {
  const lods = [0, 1, 2].map((c) => animals.map((a) => {
    const coat = typeof a.coat === 'string' ? COATS[a.coat] : a.coat, key = `${a.kind}|${typeof a.coat === 'string' ? a.coat : JSON.stringify(a.coat)}|${a.horns}|${Boolean(a.garland)}|${Boolean(a.bell)}|${c}`;
    return { seed: a.seed ?? 1, part: shared(material, key, () => ({ ...sculptQuad(a.kind, coat, c, a), coat })) };
  }));
  const h = assemble(lods, material, name), actors = animals.map((a, i) => new Beastling(h, i, a, lods[0][i].part.J));
  return Object.defineProperties({ ...h, actors, material }, Object.getOwnPropertyDescriptors(crowd(h, actors, material, { low: 0.8, wide: 1.9 })));
}

/** What herds and flocks share: moving everyone, the bounds round them, the level of detail by distance. */
export function crowd(h, actors, material, { low, wide }) {
  let lod = h.geos.length - 1, idle = 0;
  return {
    get tris() { return h.mesh.geometry.index.count / 3; }, get lod() { return lod; },
    update(dt, t, eye) {
      let near = 1e9; const c = h.mesh.boundingSphere.center.set(0, 0, 0); if (material.userData.time) material.userData.time.value = t;
      for (const a of actors) { a.update(dt, t); c.x += a.x / actors.length; c.y += a.y / actors.length; c.z += a.z / actors.length; }
      let r = 0; for (const a of actors) { r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z)); if (eye) near = Math.min(near, Math.hypot(a.x - eye.x, a.z - eye.z)); }
      c.y += low; h.mesh.boundingSphere.radius = r + wide;
      if (eye) {
        const D = CREATURE_DETAIL, was = lod; lod = near > D.far * (lod === 2 ? 0.92 : 1) ? 2 : near > D.mid * (lod === 0 ? 1.08 : 1) ? 1 : 0; h.mesh.castShadow = near < D.shadow;
        // (the level just left stays for a few seconds, in case the walker turns back)
        if (lod !== was) idle = 4; else if (idle > 0 && (idle -= dt) <= 0) h.free(lod); h.mesh.geometry = h.geos[lod];
      }
      return near;
    },
    /** After a jump nobody turns back: the level just left goes at once. */
    settle() { if (idle) { idle = 0; h.free(lod); } },
    /** Out of sight for a while: only the distant version is kept. */
    rest() { const last = h.geos.length - 1; if (lod === last && !idle) return; lod = last; idle = 0; h.mesh.geometry = h.geos[last]; h.free(last); },
    dispose() { h.freeAll(); h.mesh.skeleton.dispose(); },
  };
}
