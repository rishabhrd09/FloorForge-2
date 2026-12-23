// The birds of Braj on the ground and on the water: peafowl built feather by feather, swans and ducks. A peacock's
// neck is some hundreds of small blue feathers laid like tiles, his back is scaled in green gold, the wing is barred, and
// the train is a hundred and fifty single plumes in rows, sprung one after another when it opens.
// Local frame: x its right, y up, facing -z.
import { mulberry32 } from '../util.js';
import { angleDelta, yawTo } from './vrindavan-motion.js';
import { Beast, Sway, TAU, assemble, blobMesh, clamp, curve, lerp, lin, mix, shared, sm, surfaceAt } from './vrindavan-creature-mesh.js';
import { Blink, Feet, reach } from './vrindavan-creature-gait.js';
import { createHideMaterial } from './vrindavan-creature-hide.js';
import { crowd } from './vrindavan-creature-cattle.js';

export const SPOKES = 29;
const FAN = [1.45, 1.31, 1.16, 1.0, 0.83, 0.65];        // (metres from the root to the eye, row by row)
const BIRD_J = {
  peacock: {
    body: [0, 0.48, 0], neck: [0, 0.55, -0.15], neck2: [0, 0.74, -0.215], head: [0, 0.925, -0.2], crest: [0, 0.964, -0.198], jaw: [0, 0.932, -0.225], lidR: [0.0178, 0.945, -0.2245], lidL: [-0.0178, 0.945, -0.2245], tail: [0, 0.5, 0.17], wingR: [0.085, 0.545, -0.06], wingL: [-0.085, 0.545, -0.06],
    legR: [0.055, 0.44, 0.03], shinR: [0.062, 0.235, 0.055], footR: [0.062, 0.028, 0.0], legL: [-0.055, 0.44, 0.03], shinL: [-0.062, 0.235, 0.055], footL: [-0.062, 0.028, 0.0],
  },
  swan: { body: [0, 0.16, 0], neck: [0, 0.22, -0.28], neck2: [0, 0.47, -0.37], head: [0, 0.72, -0.33], tail: [0, 0.2, 0.36], wingR: [0.13, 0.24, -0.08], wingL: [-0.13, 0.24, -0.08] },
};
BIRD_J.duck = { body: [0, 0.1, 0], neck: [0, 0.15, -0.15], neck2: [0, 0.23, -0.19], head: [0, 0.31, -0.185], tail: [0, 0.13, 0.2], wingR: [0.07, 0.16, -0.04], wingL: [-0.07, 0.16, -0.04] };
const BIRD_P = { body: null, neck: 'body', neck2: 'neck', head: 'neck2', crest: 'head', jaw: 'head', lidR: 'head', lidL: 'head', tail: 'body', wingR: 'body', wingL: 'body', legR: 'body', shinR: 'legR', footR: 'shinR', legL: 'body', shinL: 'legL', footL: 'shinL' };
const spokeNames = Array.from({ length: SPOKES }, (_, i) => `s${i}`);

/** One plume of the train lying back along +z: a slim shaft and a card the shader cuts into barbs round its eye. */
function plume(B, x0, y0, z0, len, w, bone, { fork = 0, seed = 0, tilt = 0, rise = 0, n = 7 } = {}) {
  const eye = z0 + len, bow = (t) => y0 + 0.022 * Math.sin((Math.PI * at(t)) / 1.8) + rise * (0.35 + 0.65 * sm(0, 0.35, t)), at = (t) => lerp(z0, eye + (fork ? 0.05 : 0.054), t);
  for (const f of [1, -1]) {
    const o = B.k.length, h = [f > 0 ? 1 : 0, seed, fork];
    for (let i = 0; i <= n; i++) { const t = i / n, z = at(0.12 + 0.88 * t), hw = w * (0.42 + 0.58 * sm(0.0, 0.55, t)), cx = lerp(x0 * 0.12, x0, t), y = bow(t); for (const e of [-1, 0, 1]) B.v([cx + e * hw, y + f * 0.0012 - Math.abs(e) * hw * 0.16 + e * tilt * hw * 0.25, z], [e * 0.2 * f, f, 0], [1, 1, 1], 6, bone, [e * hw, z - eye, hw], h, 0.55 + 0.45 * sm(0, 0.4, t)); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = o + i * 3 + j, b = a + 3; if (f > 0) B.ix.push(a, b, b + 1, a, b + 1, a + 1); else B.ix.push(a, b + 1, b, a, a + 1, b + 1); }
  }
}

/**
 * Lays contour feathers over a body: rings round an axis from the head backwards, each row half covering the last.
 * axis: points; ring(s, i): { n (feathers round), len, hw } at s metres along; style(p, n, s): what grows there, or null.
 */
function lay(B, field, axis, ring, style, rnd, near) {
  const seg = []; let total = 0; for (let i = 1; i < axis.length; i++) { const d = axis[i].map((v, e) => v - axis[i - 1][e]), l = Math.hypot(...d); seg.push({ a: axis[i - 1], d: d.map((v) => v / l), l, s: total }); total += l; }
  let s = 0.0, row = 0;
  while (s < total) {
    const g = seg.find((q) => s <= q.s + q.l) || seg[seg.length - 1], i = seg.indexOf(g), u = (s - g.s) / g.l, c = g.a.map((v, e) => v + g.d[e] * (s - g.s)); let T = g.d.slice(); const nx = seg[i + 1], pv = seg[i - 1]; if (u > 0.5 && nx) T = T.map((v, e) => lerp(v, nx.d[e], (u - 0.5))); else if (u < 0.5 && pv) T = T.map((v, e) => lerp(v, pv.d[e], (0.5 - u))); const tl = Math.hypot(...T); T = T.map((v) => v / tl);
    const X = [1, 0, 0], Y = [T[1] * 0 - T[2] * 0, T[2], -T[1]], yl = Math.hypot(...Y) || 1, r = ring(s, row); for (let e = 0; e < 3; e++) Y[e] /= yl;
    for (let k = 0; k < r.n; k++) {
      const a = ((k + (row % 2) * 0.5 + (rnd() - 0.5) * 0.24) / r.n) * TAU, d = [X[0] * Math.sin(a), Y[1] * Math.cos(a), Y[2] * Math.cos(a)], [p, n] = surfaceAt(field, c, d, 0.004, 0.3, 0.008), st = style(p, n, s, a); if (!st) continue;
      const dn = T[0] * n[0] + T[1] * n[1] + T[2] * n[2], t = [T[0] - n[0] * dn, T[1] - n[1] * dn, T[2] - n[2] * dn], l = Math.hypot(...t) || 1, j = (rnd() - 0.5) * 0.24, q = [t[0] / l, t[1] / l, t[2] / l], S = [n[1] * q[2] - n[2] * q[1], n[2] * q[0] - n[0] * q[2], n[0] * q[1] - n[1] * q[0]], cj = Math.cos(j), sj = Math.sin(j);
      B.feather(p, n, [q[0] * cj + S[0] * sj, q[1] * cj + S[1] * sj, q[2] * cj + S[2] * sj], (st.len || r.len) * (0.88 + 0.24 * rnd()), st.hw || r.hw, st.col || [1, 1, 1], 12, st.bone || near(p), { style: st.style, tint: st.tint, lift: st.lift ?? 0.10, nu: 2, nv: st.nv || 1, ao: st.ao ?? 1, root: st.root });
    }
    s += r.step || r.len * 0.52; row++;
  }
}

/** Eyes with lids: ball and two shells; k scales them. dir out along x. */
function birdEye(B, J, s, r, iris, skin, fine) {
  const e = J[s > 0 ? 'lidR' : 'lidL'], o = B.k.length; B.ball(e, [r, r, r], iris, 3, 'head', fine ? 14 : 8, fine ? 10 : 5); for (let i = o; i < B.k.length; i++) { B.r[i * 3] = ((B.p[i * 3] - e[0]) / r) * s; B.r[i * 3 + 1] = (B.p[i * 3 + 1] - e[1]) / r; B.r[i * 3 + 2] = (B.p[i * 3 + 2] - e[2]) / r; B.h[i] = [1, 0, 0]; }
  if (!fine) return; for (const [open, span, bone, g] of [[0.92, 1.8, s > 0 ? 'lidR' : 'lidL', 1], [0.8, 1.5, 'head', -1]]) { const q = B.k.length, np = 10, nt = 3; for (let i = 0; i <= nt; i++) for (let j = 0; j <= np; j++) { const psi = lerp(-1.4, 1.4, j / np), el = g * lerp(open * Math.max(0, 1 - Math.abs(psi / 1.4) ** 2.4) ** 0.6, span, i / nt), c = Math.cos(el), d = [s * c * Math.cos(psi), Math.sin(el), -c * Math.sin(psi)], R = r * (1.08 + (g > 0 ? 0.02 : 0)); B.v([e[0] + d[0] * R, e[1] + d[1] * R, e[2] + d[2] * R], d, i ? skin : mix(skin, [0.01, 0.01, 0.01], 0.7), 1, bone, undefined, [0, 0, 0]); } for (let i = 0; i < nt; i++) for (let j = 0; j < np; j++) { const a = q + i * (np + 1) + j, b = a + np + 1; if (s * g > 0) B.ix.push(a, b, b + 1, a, b + 1, a + 1); else B.ix.push(a, b + 1, b, a, a + 1, b + 1); } }
}

function sculptPea(kind, level) {
  const B = new Beast(), cock = kind === 'peacock', J = BIRD_J.peacock, fine = level === 0, P = [], add = (bone, a, b, ra, rb, o = {}) => P.push({ bone, a, b, ra, rb, ...o }), rnd = mulberry32(cock ? 51 : 52);
  add('body', [0, 0.505, -0.09], [0, 0.485, 0.13], 0.108, 0.07, { sx: 0.92 }); add('body', [0, 0.465, -0.1], [0, 0.45, 0.04], 0.1, 0.08); add('body', [0, 0.49, 0.12], [0, 0.5, 0.2], 0.062, 0.03);
  add('body', [0, 0.52, -0.105], [0, 0.565, -0.145], 0.092, 0.074, { sx: 0.95 }); { const N = curve([[0, 0.55, -0.135], [0, 0.61, -0.178], [0, 0.68, -0.206], [0, 0.76, -0.216], [0, 0.85, -0.211], J.head], 9), rr = (t) => 0.0235 + 0.0535 * Math.pow(1 - t, 2.3); for (let i = 0; i < 9; i++) add(i < 5 ? 'neck' : 'neck2', N[i], N[i + 1], rr(i / 9) * (cock ? 1 : 0.94), rr((i + 1) / 9) * (cock ? 1 : 0.94), { sx: 0.94, k: 0.005 }); }
  for (const q of [0]) add('wingR', [0.092, 0.535, -0.055 + q], [0.066, 0.505, 0.14], 0.043, 0.03, { mir: true, k: 0.03 });
  add('legR', [0.052, 0.455, 0.02], [0.058, 0.34, 0.035], 0.062, 0.034, { mir: true, k: 0.04 }); add('legR', [0.058, 0.34, 0.035], [0.062, 0.25, 0.053], 0.034, 0.0125, { mir: true, k: 0.02 });
  const hp = [{ bone: 'head', a: [0, 0.943, -0.206], b: [0, 0.941, -0.222], ra: 0.0258, rb: 0.0225, sx: 0.84, k: 0.012 }, { bone: 'head', a: [0, 0.94, -0.228], b: [0, 0.937, -0.243], ra: 0.0165, rb: 0.0098, sx: 0.84, k: 0.012 }, { bone: 'head', a: [0, 0.93, -0.2], b: [0, 0.927, -0.225], ra: 0.021, rb: 0.0145, sx: 0.86, k: 0.012 }, { bone: 'neck2', a: [0, 0.86, -0.21], b: J.head, ra: 0.0255, rb: 0.0235, sx: 0.94, k: 0.014 }];
  const c = [0.0165, 0.024, 0.036][level], body = blobMesh(P, c, 0.045, [[-9, -9, -9], [9, 0.918, 9]]), head = blobMesh(hp, [0.0042, 0.008, 0.013][level], 0.014, [[-9, 0.905, -9], [9, 9, 9]]), e0 = J.lidR;
  const brown = lin('#8f6e4a'), umber = lin('#4f3a27'), cream = lin('#e8dcc4'), green = lin('#2f6a48'), thigh = lin(cock ? '#4c3f33' : '#cdb894');
  const surf = (p) => { if (p[1] < 0.43 && p[2] > -0.05) return [thigh, 8, [0, 0, 0], 0]; if (!cock) return p[1] > 0.62 ? [green, 8, [0, 0, 0], 0.0] : p[1] < 0.47 ? [cream, 8, [0, 0, 0], 0] : [brown, 8, [0, 0.5, 0], 0]; if (Math.abs(p[0]) > 0.062 && p[2] > -0.075 && p[1] > 0.46) return [lin('#b89f78'), 8, [0, 0.8, 0], 0]; return p[1] > 0.5 && p[2] > -0.045 ? [[0.02, 0.12, 0.05], 8, [0, 0, 0], 1] : [[0.004, 0.03, 0.3], 8, [0, 0, 0], 0.4]; };
  const pea = lin('#3c3024'); B.blob(body, (p) => surf(p));
  B.blob(head, (p) => [cock ? [1, 1, 1] : mix(mix(cream, brown, 0.34 + 0.2 * sm(-0.215, -0.19, p[2])), lin('#6e4526'), sm(0.941, 0.952, p[1] + 0.25 * (p[2] + 0.2))), 11, [cock ? 0 : 2, 0, 0], 0, [Math.abs(p[0]) - e0[0], p[1] - e0[1], p[2] - e0[2]]]);
  // ---- feathers over all of it, near by
  if (fine) {
    const axis = [[0, 0.925, -0.2], [0, 0.85, -0.213], [0, 0.74, -0.212], [0, 0.65, -0.185], [0, 0.565, -0.12], [0, 0.51, -0.02], [0, 0.495, 0.09], [0, 0.5, 0.19]], hb = [0, 1, 2].map((q) => [J.neck[q], J.neck2[q]]), bodyW = (p) => { let r = [], sum = 0; for (const [nm, q] of [['neck2', sm(0.69, 0.79, p[1])], ['neck', sm(0.52, 0.61, p[1]) * (1 - sm(0.69, 0.79, p[1])) * sm(-0.03, -0.1, p[2])]]) if (q > 0.01) { r.push([nm, q]); sum += q; } if (sum < 0.99) r.push(['body', 1 - sum]); return r; }; void hb;
    lay(B, body.field, axis, (s) => { const k = sm(0.04, 0.42, s); return { n: Math.round(lerp(20, cock ? 26 : 22, k)), len: lerp(0.0135, 0.036, k), hw: lerp(0.0050, 0.0150, k), step: lerp(0.0062, 0.0162, k) }; }, (p, n) => {
      if (p[1] < 0.44 && p[2] > -0.035 && Math.abs(p[0]) > 0.02) return null; if (Math.abs(p[0]) > 0.05 && p[2] > -0.085 && p[1] > 0.462) return null;   // (the wing has its own)
      if (!cock) return p[1] > 0.835 ? { style: 0, tint: -0.15, col: mix(mix(cream, brown, 0.34 + 0.2 * rnd()), [0.03, 0.085, 0.035], sm(0.905, 0.84, p[1])) } : p[1] > 0.60 ? { style: 1, tint: 0.8, col: mix([0.5, 0.62, 0.4], [0.42, 0.3, 0.2], rnd() * 0.6) } : p[1] < 0.475 ? { style: 0, tint: -0.2, col: mix(cream, brown, 0.3 * rnd()) } : { style: 0, tint: p[1] > 0.55 ? -0.6 : 0.35, col: mix(brown, umber, rnd() * 0.5) };
      if (n[1] > 0.1 && p[2] > -0.07) return { style: 2, len: 0.03, hw: 0.0155, lift: 0.08 }; const lo = sm(0.53, 0.43, p[1] - 0.05 * sm(-0.12, 0.04, p[2]) + 0.03 * (rnd() - 0.5)), k = lerp(1, 0.13, lo); return { style: 1, tint: 0.05 * rnd(), lift: 0.09, root: 0.24, col: [k, k, k] };
    }, rnd, bodyW);
    // thighs: soft and dusky
    for (const s of [1, -1]) lay(B, body.field, [[s * 0.054, 0.44, 0.026], [s * 0.058, 0.34, 0.036], [s * 0.062, 0.262, 0.052]], (q) => ({ n: 11, len: 0.03, hw: 0.009, step: 0.016 }), (p) => (p[1] > 0.445 || p[2] < -0.04 || Math.abs(p[0] - s * 0.056) > 0.06 ? null : { style: 0, tint: -0.35, col: mix(thigh, [0.02, 0.016, 0.014], rnd() * 0.5), bone: s > 0 ? 'legR' : 'legL' }), rnd, bodyW);
  }
  // ---- wings folded over the flanks: rows of barred coverts, then the long cinnamon hand feathers
  for (const s of [1, -1]) {
    const w = s > 0 ? 'wingR' : 'wingL', spot = (u, v) => surfaceAt(body.field, [s * 0.02, lerp(0.545, 0.475, v), lerp(-0.075, 0.15, u)], [s, 0.12, 0], 0.01, 0.2, 0.008), f = (u, v, len, hw, o) => { const [p, n] = spot(u, v), dy = -0.16 + (o.dy || 0), l = Math.hypot(1, dy), T = [0, dy / l, 1 / l], dn = T[1] * n[1] + T[2] * n[2], t = [-n[0] * dn, T[1] - n[1] * dn, T[2] - n[2] * dn], tl = Math.hypot(...t); B.feather([p[0] + n[0] * (o.off || 0), p[1] + n[1] * (o.off || 0), p[2] + n[2] * (o.off || 0)], n, t.map((q) => q / tl), len, hw, o.col || [1, 1, 1], 12, w, { style: o.style, tint: o.tint, lift: o.lift ?? 0.05, nu: 2, nv: o.nv || 2, both: o.both }); };
    const cin = lin(cock ? '#a2532a' : '#5b4632'), rows = fine ? 6 : 3, cols = fine ? 11 : 6;
    for (let i = 0; i < (fine ? 7 : 4); i++) { const q = i / (fine ? 6 : 3); f(0.62 + 0.06 * q, 0.95 - q * 0.62, 0.17 - q * 0.03, 0.0125, { style: 4, tint: 0.35, col: mix(cin, [0.05, 0.03, 0.02], 0.25 * q), off: 0.002, dy: -0.05 + 0.16 * q, lift: 0.0, nv: 3, both: true }); }
    for (let r = rows - 1; r >= 0; r--) for (let i = 0; i < cols; i++) { const v = (i + (r % 2) * 0.5) / cols, u = lerp(0.0, 0.66, r / (rows - 1)); f(u + 0.03 * Math.sin(v * 3), v, lerp(0.034, 0.078, r / (rows - 1)), lerp(0.0105, 0.0165, r / (rows - 1)), cock ? { style: 3, tint: lerp(1.5, 0.9, r / (rows - 1)), off: 0.004 - r * 0.0003, lift: 0.07 } : { style: 0, tint: 0.45, col: mix(brown, umber, 0.2 + rnd() * 0.5), off: 0.004 - r * 0.0003, lift: 0.07 }); }
    // ---- eye, brow
    birdEye(B, J, s, 0.0058, lin('#4a2410'), cock ? lin('#cfcac0') : cream, fine);
  }
  // ---- bill: the upper hooks over the lower; nostril
  const horn = lin('#8a8272'), dk = lin('#4a443a'); { const o = B.k.length, n = fine ? 10 : 6; B.tube(curve([[0, 0.9395, -0.236], [0, 0.9402, -0.2525], [0, 0.9385, -0.2675], [0, 0.9342, -0.2785], [0, 0.9278, -0.2852]], 11), (t) => 0.0098 * (1 - 0.92 * t ** 1.25), n, (t) => mix(dk, horn, sm(0, 0.5, t)), 2, 'head', 0.82); B.tube(curve([[0, 0.9325, -0.234], [0, 0.9328, -0.254], [0, 0.9328, -0.2725]], 6), (t) => 0.0072 * (1 - 0.82 * t), n, dk, 2, 'jaw', 0.6); if (fine) for (const s of [1, -1]) B.ball([s * 0.0062, 0.9425, -0.2515], [0.0008, 0.0011, 0.0028], [0.01, 0.01, 0.01], 1, 'head', 6, 4); B.mark(o, [0, 0, -1]); }
  // ---- crest: two dozen bare shafts, each ending in a small fan
  const nc = fine ? 24 : level === 1 ? 13 : 9, tip = cock ? [0.01, 0.16, 0.34] : lin('#5a4a34');
  for (let i = 0; i < nc; i++) { const q = (i / (nc - 1)) * 2 - 1, a = q * 0.92 + (rnd() - 0.5) * 0.1, side = (i % 2 ? 1 : -1) * (0.0022 + 0.007 * rnd()), L = (cock ? 0.052 : 0.036) * (1 - 0.18 * q * q) * (0.93 + 0.12 * rnd()), d = [side * 3.2, Math.cos(a), Math.sin(a) * 0.95], b = [side * 0.25, 0.9665, -0.1985 + q * 0.006], m = [b[0] + d[0] * L * 0.45, b[1] + d[1] * L * 0.55, b[2] + d[2] * L * 0.42], t = [b[0] + d[0] * L, b[1] + d[1] * L, b[2] + d[2] * L]; B.blade([b, m, t], fine ? 0.00055 : 0.0011, [1, 0, 0.2], cock ? lin('#3a3f42') : umber, 9, 'crest', null, [0, 0.6, 0]); B.feather([t[0] - d[0] * 0.003, t[1] - d[1] * 0.003, t[2] - d[2] * 0.003], [1, 0, 0.01], [d[0], d[1], d[2]].map((v) => v / Math.hypot(...d)), 0.0125, 0.0062, tip, 12, 'crest', { style: cock ? 1 : 0, tint: 0.12, lift: 0, nv: 1, both: true }); }
  // ---- legs: scaled shanks, three toes before and one behind, claws
  const lg = lin('#9a8f7c');
  for (const s of [1, -1]) {
    const o = B.k.length, h = s > 0 ? 'shinR' : 'shinL', ft = s > 0 ? 'footR' : 'footL', x = s * 0.062, n = fine ? 9 : 5;
    B.ball([x, 0.238, 0.054], [0.0118, 0.015, 0.0125], lg, 2, h, n, 6); B.tube([[x, 0.262, 0.05], [x, 0.235, 0.055], [x, 0.2, 0.0475], [x, 0.11, 0.023], [x, 0.045, 0.006], [x, 0.022, 0.0]], (t) => 0.0085 - 0.0022 * Math.sin(Math.PI * t) + 0.001 * t, n, lg, 2, (t) => (t < 0.1 ? [[h, 1]] : t > 0.9 ? ft : h));
    if (cock && fine) B.tube([[x, 0.09, 0.024], [x, 0.092, 0.036], [x, 0.098, 0.044]], (t) => 0.0045 * (1 - 0.85 * t), 6, dk, 2, h);
    for (const [a, l] of [[-0.5, 0.055], [0.0, 0.07], [0.5, 0.055], [Math.PI, 0.03]]) { const d = [Math.sin(a), -Math.cos(a)], k = (q, y) => [x + d[0] * l * q, y, d[1] * l * q]; B.tube([k(0, 0.018), k(0.3, 0.0165), k(0.5, 0.009), k(0.72, 0.0105), k(0.95, 0.0055)], (t) => 0.0066 * (1 - 0.35 * t) * (1 + 0.16 * Math.cos(t * 12.5)), n - 1, lg, 2, ft); B.tube([k(0.93, 0.0062), k(1.06, 0.0066), k(1.2, 0.0008)], (t) => 0.0038 * (1 - 0.88 * t), 5, lin('#2c2620'), 2, ft); }
    for (let i = o; i < B.k.length; i++) B.h[i] = [0, 0.052, B.p[i * 3 + 1] > 0.012 ? 1 : 0];
  }
  // ---- train and tail
  if (cock) {
    const rows = [7, 7, 5][level], gap = 3.32 / (SPOKES - 1);
    for (let i = 0; i < SPOKES; i++) for (let j = 0; j < rows; j++) { const fork = j === 0 ? 1 : 0, len = (fork ? 1.52 : FAN[j - 1]) * (1 + (rnd() - 0.5) * (fork ? 0.05 : 0.085)), at = ((j % 2 ? 0 : 0.5) + (rnd() - 0.5) * 0.36) * gap; if (fork && i === SPOKES - 1) continue; plume(B, at * len, 0.497, 0.15, len, fork ? 0.05 : 0.058 - j * 0.002, `s${i}`, { fork, seed: (i * 7 + j * 3) % 29, tilt: (rnd() - 0.5) * 0.4, rise: j * 0.008, n: [8, 5, 3][level] }); }
    // the short scales that cover the roots, bronze and green
    if (level < 2) for (let i = 0; i < SPOKES; i++) for (let j = 0; j < (fine ? 5 : 3); j++) { const q = j / (fine ? 4 : 2), z = 0.165 + q * 0.17; B.feather([(rnd() - 0.5) * 0.02, 0.549 + q * 0.006, z], [0, 1, 0], [0, 0, 1], 0.062 + q * 0.03, 0.017 + q * 0.007, [1, 1, 1], 12, `s${i}`, { style: 2, lift: 0.05, nv: 2 }); }
    for (let i = 2; i < SPOKES - 2; i += 2) B.feather([0, 0.488, 0.17], [0, 1, 0], [0, 0, 1], 0.40, 0.034, lin('#5b4a38'), 12, `s${i}`, { style: 4, tint: 0.3, lift: 0.0, nv: 3, both: true });
  } else for (let i = 0; i < 11; i++) { const q = i / 5 - 1, a = q * 0.2, d = [Math.sin(a), -0.16, Math.cos(a)], l = Math.hypot(...d); B.feather([d[0] * 0.05, 0.505 - Math.abs(q) * 0.012, 0.16], [q * 0.4, 0.92, 0], d.map((v) => v / l), 0.3 - Math.abs(q) * 0.05, 0.025, mix(brown, umber, 0.55), 12, 'tail', { style: 4, tint: 0.35, lift: 0.0, nv: 3, both: true }); }
  void pea; const names = [...Object.keys(J), ...(cock ? spokeNames : [])], parents = { ...BIRD_P }, JJ = { ...J }; if (cock) for (const n of spokeNames) { parents[n] = 'tail'; JJ[n] = J.tail; }
  return { b: B, J: JJ, names, parents };
}

function sculptWater(kind, level) {
  const B = new Beast(), J = BIRD_J[kind], P = [], add = (bone, a, b, ra, rb, o = {}) => P.push({ bone, a, b, ra, rb, ...o }), sw = kind === 'swan', k = sw ? 1 : 0.62, fine = level === 0, rnd = mulberry32(sw ? 61 : 62), white = lin(sw ? '#f0eee8' : '#c4702c');
  if (sw) { add('body', [0, 0.135, -0.15], [0, 0.15, 0.16], 0.148, 0.13, { sx: 1.08 }); add('body', [0, 0.19, 0.14], [0, 0.265, 0.4], 0.1, 0.018, { k: 0.09 }); add('body', [0, 0.165, -0.2], [0, 0.215, -0.262], 0.112, 0.08, { k: 0.08 }); { const N = curve([[0, 0.2, -0.25], [0, 0.29, -0.34], [0, 0.40, -0.378], [0, 0.52, -0.37], [0, 0.63, -0.342], [0, 0.7, -0.324], [0, 0.722, -0.336]], 11), rr = (t) => 0.0275 + 0.055 * Math.pow(1 - t, 2.6); for (let i = 0; i < 11; i++) add(i < 5 ? 'neck' : i < 10 ? 'neck2' : 'head', N[i], N[i + 1], rr(i / 11), rr((i + 1) / 11), { sx: 0.96, k: 0.006 }); } add('head', [0, 0.73, -0.338], [0, 0.722, -0.372], 0.0335, 0.026, { sx: 0.86, k: 0.02 }); add('head', [0, 0.72, -0.37], [0, 0.71, -0.4], 0.024, 0.0165, { sx: 0.92, k: 0.02 }); add('wingR', [0.12, 0.2, -0.08], [0.07, 0.24, 0.3], 0.07, 0.028, { mir: true, k: 0.05 }); }
  else { add('body', [0, 0.095, -0.1], [0, 0.105, 0.12], 0.085, 0.066, { sx: 1.05 }); add('body', [0, 0.115, 0.1], [0, 0.14, 0.22], 0.05, 0.012); add('neck', [0, 0.14, -0.15], J.neck2, 0.05, 0.034); add('neck2', J.neck2, J.head, 0.033, 0.031); add('head', [0, 0.322, -0.19], [0, 0.315, -0.225], 0.034, 0.022, { sx: 0.88, k: 0.02 }); add('wingR', [0.066, 0.13, -0.05], [0.036, 0.145, 0.17], 0.042, 0.015, { mir: true, k: 0.03 }); }
  const m = blobMesh(P, [sw ? 0.016 : 0.0105, sw ? 0.03 : 0.02, sw ? 0.045 : 0.03][level], 0.05 * k + 0.01), rust = lin('#c4702c'), buff = lin('#e2b884'), ink = lin('#1c1a1a');
  B.blob(m, (p) => { if (sw) { const lore = p[1] > 0.66 ? sm(0.012, 0.0, Math.abs(p[1] - lerp(0.7285, 0.712, sm(-0.352, -0.4, p[2]))) - 0.022 * sm(-0.36, -0.402, p[2])) * sm(-0.356, -0.364, p[2]) : 0; return [mix(mix(white, lin('#e6d9bd'), sm(0.5, 0.72, p[1]) * 0.35), lin('#15110f'), lore), p[1] > 0.42 ? 11 : 8, p[1] > 0.42 ? [2, 0, 0] : [0, 0, 0], 0]; } if (p[2] > 0.14) return [ink, 8, [0, 0, 0], 0]; return [p[1] > 0.25 ? mix(rust, buff, sm(0.26, 0.32, p[1])) : rust, p[1] > 0.2 ? 11 : 8, p[1] > 0.2 ? [2, 0, 0] : [0, 0, 0], 0]; });
  // contour feathers on breast, back and wing: tight on the breast, long and loose where the wings arch
  const f = (c, d, T, len, hw, o) => { const [p, n] = surfaceAt(m.field, c, d, 0.01, 0.4, 0.01), dn = T[0] * n[0] + T[1] * n[1] + T[2] * n[2], t = T.map((v, e) => v - n[e] * dn), l = Math.hypot(...t) || 1; B.feather(p.map((v, e) => v + n[e] * (o.off || 0)), n, t.map((v) => v / l), len, hw, o.col, 12, o.bone || 'body', { style: o.style || 0, tint: o.tint ?? -0.14, lift: o.lift ?? 0.08, nu: 2, nv: o.nv || 1, both: o.both }); };
  if (level < 2) for (const s of [1, -1]) {
    const w = s > 0 ? 'wingR' : 'wingL', R = fine ? 8 : 5, C = fine ? 9 : 6, z0 = sw ? -0.2 : -0.1, z1 = sw ? 0.24 : 0.12, y0 = sw ? 0.13 : 0.075, y1 = sw ? 0.3 : 0.185;
    for (let r = R - 1; r >= 0; r--) for (let i = 0; i < C; i++) { const u = r / (R - 1), v = (i + (r % 2) * 0.5) / C, dirY = lerp(-0.2, 1.4, v), len = lerp(0.05, 0.13, u) * k, col = sw ? mix(white, [0.72, 0.74, 0.78], 0.18 * rnd()) : r > R * 0.55 && v < 0.55 ? (r % 2 ? lin('#f1e7d2') : lin('#1c5a48')) : mix(rust, buff, 0.25 * rnd()); f([0, lerp(y0, y1, 0.3), lerp(z0, z1, u)], [s, dirY, 0], [0, 0.12, 1], len, lerp(0.019, 0.032, u) * k, { col, bone: w, off: (R - r) * 0.0007, lift: 0.10, nv: 2 }); }
    for (let i = 0; i < (fine ? 6 : 3); i++) { const q = i / 5; f([0, lerp(y0, y1, 0.45), z1 * 0.72], [s, 0.25 + q * 0.7, 0], [0, 0.2, 1], (0.23 - q * 0.05) * k, 0.02 * k, { col: sw ? white : ink, style: 4, bone: w, tint: sw ? 0 : 0.2, nv: 3, both: true, off: 0.004 }); }
  }
  if (sw) { const n = fine ? 12 : 7, o = B.k.length; B.tube(curve([[0, 0.714, -0.385], [0, 0.708, -0.412], [0, 0.697, -0.44], [0, 0.686, -0.466], [0, 0.679, -0.48]], 11), (t) => 0.0195 * (1 - 0.32 * t) * Math.sqrt(Math.max(0.06, 1 - Math.max(0, t - 0.82) ** 2 * 28)), n, (t) => (t > 0.92 ? lin('#1a1614') : mix(lin('#c9541c'), lin('#ea7a30'), t)), 2, 'head', 0.68); B.ball([0, 0.7295, -0.392], [0.0105, 0.0115, 0.016], lin('#15110f'), 2, 'head', 10, 7); B.mark(o, [0, 0, -1]); if (fine) for (const s of [1, -1]) B.ball([s * 0.0095, 0.7155, -0.43], [0.0016, 0.0014, 0.005], [0.01, 0.008, 0.006], 1, 'head', 6, 4); }
  else { const o = B.k.length; B.tube(curve([[0, 0.314, -0.238], [0, 0.307, -0.262], [0, 0.302, -0.29]], 7), (t) => 0.0138 * (1 - 0.12 * t), fine ? 9 : 6, ink, 2, 'head', 0.42); B.mark(o, [0, 0, -1]); }
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 0.7, d = [Math.sin(a), 0.14, Math.cos(a)], l = Math.hypot(...d); B.feather([d[0] * 0.03 * k, J.tail[1] + (sw ? 0.03 : 0.0), J.tail[2] * 0.86], [0, 0.98, -0.14], d.map((v) => v / l), 0.14 * k, 0.02 * k, sw ? white : ink, 12, 'tail', { style: 4, tint: 0, lift: 0.05, nv: 2, both: true }); }
  for (const s of [1, -1]) { const e = sw ? [s * 0.0262, 0.7335, -0.352] : [s * 0.0265, 0.3275, -0.212], r = sw ? 0.0062 : 0.0048, o = B.k.length; B.ball(e, [r, r, r], lin('#2a1408'), 3, 'head', 10, 7); for (let i = o; i < B.k.length; i++) { B.r[i * 3] = ((B.p[i * 3] - e[0]) / r) * s; B.r[i * 3 + 1] = (B.p[i * 3 + 1] - e[1]) / r; B.r[i * 3 + 2] = (B.p[i * 3 + 2] - e[2]) / r; B.h[i] = [1, 0, 0]; } }
  return { b: B, J, names: Object.keys(J), parents: BIRD_P };
}

/** birds: [{ kind: 'peacock'|'peahen'|'swan'|'duck', seed, scale }] in one draw call. */
export function buildFlock(birds, material = createHideMaterial(), name = 'vrindavan-flock') {
  const coat = { patch: '#33281d', amt: 0, frec: 0 }, lods = [0, 1, 2].map((c) => birds.map((a) => ({ seed: a.seed ?? 1, part: shared(material, `${a.kind}|${c}`, () => ({ ...(a.kind === 'swan' || a.kind === 'duck' ? sculptWater(a.kind, c) : sculptPea(a.kind, c)), coat })) })));
  const h = assemble(lods, material, name); let first = 0;
  const actors = birds.map((a, i) => { const it = lods[0][i].part, b = new Bird(h, first, a, it); first += it.names.length; return b; });
  return Object.defineProperties({ ...h, actors, material }, Object.getOwnPropertyDescriptors(crowd(h, actors, material, { low: 0.6, wide: 2.1 })));
}

export class Bird {
  constructor(h, first, spec, it) {
    this.n = {}; it.names.forEach((nm, k) => (this.n[nm] = h.bones[first + k])); this.J = it.J; this.spec = spec; this.kind = spec.kind; this.water = spec.kind === 'swan' || spec.kind === 'duck'; this.scale = spec.scale ?? (spec.kind === 'peahen' ? 0.82 : 1); this.rnd = mulberry32((spec.seed ?? 1) * 641 + 9);
    this.x = this.y = this.z = this.yaw = this.v = 0; this.fan = 0; this.fanV = 0; this.display = false; this.state = 'stand'; this.timer = 1 + this.rnd() * 6; this.peck = 0; this.call = 0; this.look = 0; this.lookT = 0; this.ground = () => 0; this.home = [0, 0]; this.R = 0; this.count = Math.floor(this.rnd() * 3); this.pr = 0; this.side = 1; this.oldYaw = 0; this.fresh = true; this.wave = 0; this.shake = 0;
    this.blink = new Blink(this.rnd, 2.6); this.sp = { crest: new Sway(3.2, 0.14), yaw: new Sway(0.75, 0.5), bob: new Sway(1.1, 0.22) };
    if (!this.water) { const J = this.J; this.feet = new Feet([['R', 0], ['L', 0.5]].map(([k, off]) => ({ key: k, off, x: J[`foot${k}`][0], z: 0, lift: 0.075 })), { duty: 0.6, stride: 0.44, far: 0.16 }); this.dim = { L1: Math.hypot(J.legR[1] - J.shinR[1], J.legR[2] - J.shinR[2]), L2: Math.hypot(J.shinR[1] - J.footR[1], J.shinR[2] - J.footR[2]), ru: Math.atan2(-(J.shinR[2] - J.legR[2]), J.legR[1] - J.shinR[1]), rl: Math.atan2(-(J.footR[2] - J.shinR[2]), J.shinR[1] - J.footR[1]) }; }
    if (this.n.s0) this.lag = Array.from({ length: SPOKES }, () => 0);
  }

  settle({ at, yaw = 0, r = 0, ground, loop = null, displayFirst = false }) { this.home = at; this.R = r; this.ground = ground || this.ground; this.x = at[0]; this.z = at[1]; this.yaw = this.oldYaw = yaw; this.loop = loop; this.s = this.rnd() * 6; this.fresh = true; if (displayFirst) { this.display = true; this.fan = 1; this.state = 'display'; this.timer = 22; if (this.lag) this.lag.fill(1); } this.y = this.ground(this.x, this.z); }

  think() {
    const q = this.rnd(); this.display = false; this.count++;
    if (this.kind === 'peacock' && this.count % (this.eager ? 1 : 3) === 0) { this.state = 'display'; this.display = true; this.timer = 16 + this.rnd() * 10; return; }
    if (this.R > 0.6 && q < 0.46) { const a = this.rnd() * TAU, d = Math.sqrt(this.rnd()) * this.R; this.target = [this.home[0] + Math.cos(a) * d, this.home[1] + Math.sin(a) * d]; this.state = 'walk'; this.timer = 20; }
    else if (q < 0.68) { this.state = 'peck'; this.timer = 4 + this.rnd() * 5; } else if (q < 0.82) { this.state = 'preen'; this.side = this.rnd() < 0.5 ? -1 : 1; this.timer = 4.5 + this.rnd() * 4; }
    else { this.state = 'stand'; this.timer = 3 + this.rnd() * 5; this.lookT = (this.rnd() - 0.5) * 1.8; if (this.kind === 'peacock' && this.rnd() < 0.5) { this.call = 1; this.onCall?.(this); } }
  }

  update(dt, t) {
    dt = Math.min(dt, 0.06); let want = 0;
    if (this.water) {
      // drifting round the pond on a slow loop: an ellipse whose size breathes, so no two rounds are alike
      const [rx, rz] = this.loop || [2, 1.4], w = (this.kind === 'swan' ? 0.1 : 0.15) / Math.max(1, (rx + rz) / 3); this.s += dt * w * (0.75 + 0.5 * Math.sin(t * 0.13 + this.home[0]));
      const k = 0.82 + 0.18 * Math.sin(this.s * 0.7), nx = this.home[0] + Math.cos(this.s) * rx * k, nz = this.home[1] + Math.sin(this.s) * rz * k; const dx = nx - this.x, dz = nz - this.z, d = Math.hypot(dx, dz), v = Math.min(0.5, d * 2); this.v = v; if (d > 1e-3) { this.yaw += angleDelta(this.yaw, yawTo(dx, dz)) * Math.min(1, dt * 1.6); const m = Math.min(1, (v * dt) / d); this.x += dx * m; this.z += dz * m; } this.y = this.ground(this.x, this.z);
      this.pose(dt, t); return;
    }
    this.timer -= dt; if (this.timer <= 0) this.think();
    if (this.state === 'walk') { const dx = this.target[0] - this.x, dz = this.target[1] - this.z, d = Math.hypot(dx, dz); if (d < 0.15) { this.state = 'peck'; this.timer = 3 + this.rnd() * 5; } else { const turn = angleDelta(this.yaw, yawTo(dx, dz)); this.yaw += clamp(turn, -1.1 * dt, 1.1 * dt); want = 0.42 * (1 - 0.7 * sm(0.4, 1.3, Math.abs(turn))) * this.scale; } }
    if (this.display) this.yaw += dt * 0.16 * Math.sin(t * 0.21 + this.home[0]);
    this.v += (want - this.v) * Math.min(1, dt * 3); if (this.v < 0.003) this.v = 0; this.x -= Math.sin(this.yaw) * this.v * dt; this.z -= Math.cos(this.yaw) * this.v * dt; this.y = this.ground(this.x, this.z); this.pose(dt, t);
  }

  pose(dt, t) {
    const n = this.n, s = this.scale, k = (r) => 1 - Math.exp(-r * dt), sd = this.spec.seed ?? 1, J = this.J;
    this.look += ((this.state === 'stand' ? this.lookT : 0) - this.look) * k(2.2); this.peck += ((this.state === 'peck' && Math.sin(t * 0.8 + sd) > -0.3 ? 1 : 0) - this.peck) * k(2.6); this.pr += ((this.state === 'preen' ? 1 : 0) - this.pr) * k(2.4);
    if (this.water) {
      const b = n.body, up = 0.012 * Math.sin(t * 1.1 + sd * 2), stroke = Math.sin(t * 3.4 + sd) * 0.012 * sm(0.05, 0.3, this.v); b.position.set(this.x, this.y + (J.body[1] - 0.05) * s + up, this.z); b.scale.setScalar(s); b.rotation.set(0.02 * Math.sin(t * 0.9 + sd) + stroke, this.yaw, 0.03 * Math.sin(t * 0.7 + sd), 'YXZ');
      const dip = sm(0.93, 0.99, Math.sin(t * 0.17 + sd * 1.9)), nod = Math.sin(t * 0.6 + sd) * 0.05 + stroke * 2, pre = sm(0.9, 0.98, Math.sin(t * 0.11 + sd * 4.1)) * (1 - dip); n.neck.rotation.set(-0.9 * dip + nod + 0.3 * pre, 0.2 * Math.sin(t * 0.3 + sd) + 0.8 * pre, 0); n.neck2.rotation.set(-0.9 * dip - nod - 0.4 * pre, 0.25 * Math.sin(t * 0.23 + sd * 2) + 1.1 * pre, 0); n.head.rotation.set(0.5 * dip - 0.05 - 0.5 * pre + pre * 0.1 * Math.sin(t * 13), 0.3 * Math.sin(t * 0.41 + sd) + 0.6 * pre, 0); n.wingR.rotation.set(0, 0.05 + 0.03 * Math.sin(t * 0.5 + sd), -0.07 - 0.05 * pre); n.wingL.rotation.set(0, -0.05 - 0.03 * Math.sin(t * 0.5 + sd), 0.07 + 0.05 * pre); n.tail.rotation.y = 0.1 * Math.sin(t * 0.8 + sd) + sm(0.95, 1, Math.sin(t * 0.31 + sd * 3)) * 0.35 * Math.sin(t * 22);
      return;
    }
    if (this.fresh) { this.feet.plant(this); this.fresh = false; this.oldYaw = this.yaw; }
    const landed = this.feet.step(this, dt), w = sm(0.02, 0.2, this.v / s), ph = this.feet.phase * TAU, b = n.body, breath = Math.sin(t * 2.1 + sd), yr = clamp(angleDelta(this.oldYaw, this.yaw) / Math.max(dt, 1e-3), -2, 2); this.oldYaw = this.yaw;
    // the train springs up, overshoots and settles; folded it trails behind
    const F = this.display ? 1 : 0; this.fanV += ((F - this.fan) * 3.4 - this.fanV * 3.1) * dt; this.fan = clamp(this.fan + this.fanV * dt, 0, 1.06); const f = this.fan, sway = Math.sin(ph) * w;
    const px = b.position, pitch = 0.12 * f - 0.05 * this.peck + 0.02 * w, by = this.y + (J.body[1] - 0.012 + Math.abs(Math.cos(ph)) * 0.010 * w + 0.002 * breath) * s; px.set(this.x, by, this.z); b.scale.setScalar(s); b.rotation.set(pitch, this.yaw, sway * 0.05, 'YXZ');
    // feet: down where they were put; the toes close as they lift
    const cx = Math.cos(this.yaw), sx = Math.sin(this.yaw), cp = Math.cos(pitch), spz = Math.sin(pitch), D = this.dim;
    for (const g of this.feet.f) {
      const K = g.key, wx = g.wx - px.x, wz = g.wz - px.z, x = (wx * cx - wz * sx) / s, z0 = (wx * sx + wz * cx) / s, y0 = (g.wy - by) / s, c = Math.cos(g.roll), q = Math.sin(g.roll), toe = -0.045, yy = y0 + J.footR[1] * c + toe * q, zz = z0 + toe + J.footR[1] * q - toe * c;
      const y = yy * cp + zz * spz, z = zz * cp - yy * spz, leg = J[`leg${K}`]; const lp = reach(n[`leg${K}`], n[`shin${K}`], leg[0], leg[1] - J.body[1], leg[2], x, y, z, D.L1, D.L2, -1, D.ru, D.rl); n[`foot${K}`].rotation.x = g.roll * (g.sw ? 1.5 : 1) - lp - pitch;
    }
    // walking, the head is held still in the air while the body moves under it, then darts on
    const step = 0.5 * this.feet.stride, u = (((this.feet.phase * 2) % 1) + 1) % 1, A = step * 0.34, off = w * (u < 0.62 ? lerp(-A, A, u / 0.62) : lerp(A, -A, sm(0, 1, (u - 0.62) / 0.38))), na = Math.asin(clamp(off / 0.36, -0.5, 0.5));
    this.call = Math.max(0, this.call - dt * 0.5); const c = Math.sin(Math.PI * clamp(this.call, 0, 1)), pr = this.pr, nib = pr * Math.sin(t * 11) * (Math.sin(t * 1.3 + sd) > -0.2 ? 1 : 0), jab = this.peck * Math.max(0, Math.sin(t * 6.5 + sd)) ** 6 * 0.16, quick = 0.10 * Math.sign(Math.sin(t * 0.9 + sd * 2)) * sm(0.3, 0.6, Math.abs(Math.sin(t * 0.9 + sd * 2))) * (1 - w) * (1 - this.peck);
    this.hq = (this.hq || 0) + (quick - (this.hq || 0)) * k(14);
    n.neck.rotation.set(-1.15 * this.peck - na * -1 + 0.22 * f + 0.1 * c + 0.02 * breath + 0.25 * pr - jab - pitch * 0.8, this.look * 0.35 + this.side * 0.75 * pr, 0, 'YXZ'); n.neck2.rotation.set(-1.0 * this.peck - na * 0.35 - 0.12 * f - 0.1 * c - 0.95 * pr, this.look * 0.35 + this.side * 1.25 * pr, 0, 'YXZ');
    n.head.rotation.set(0.75 * this.peck - na * 0.65 + 0.25 * c - 0.1 * f - 0.6 * pr + nib * 0.07 + jab * 0.5, this.look * 0.4 + this.hq * 2.2 + this.side * 0.5 * pr, this.hq * 0.8, 'YXZ'); n.jaw.rotation.x = -0.34 * c - 0.12 * Math.abs(nib) - 0.1 * jab * 6;
    const lid = this.blink.step(dt) * 1.7; n.lidR.rotation.z = -lid; n.lidL.rotation.z = lid; if (landed) this.sp.crest.v += 1.1; n.crest.rotation.set(this.sp.crest.step(-this.hq * 0.8 + nib * 0.06 + 0.05 * Math.sin(t * 1.9), dt), 0, 0.04 * Math.sin(t * 2.7 + sd));
    // ---- display: the wings droop and quiver, a rustle runs from the middle of the fan to its rim and back
    const e = sm(0, 1, clamp(f, 0, 1)), sh = this.display && f > 0.85 ? sm(0.15, 0.6, Math.sin(t * 0.55 + sd)) : 0; this.shake += (sh - this.shake) * k(5); const S = this.shake, quiver = S * 0.05 * Math.sin(t * 58);
    n.wingR.rotation.set(0.30 * f + 0.05 * pr, 0.12 * f, -0.34 * f - quiver); n.wingL.rotation.set(0.30 * f + 0.05 * pr, -0.12 * f, 0.34 * f + quiver);
    const lagY = this.sp.yaw.step(clamp(-yr * 0.34, -0.5, 0.5), dt), bob = this.sp.bob.step(w * 0.03 * Math.cos(ph * 2) + f * 0.03 * Math.sin(t * 0.8), dt); n.tail.rotation.set(lerp(0.255, -1.66, e) + bob, lagY * (1 - 0.6 * e), sway * 0.05 * (1 - e), 'YXZ');
    if (n.s0) for (let i = 0; i < SPOKES; i++) {
      const q = (i / (SPOKES - 1)) * 2 - 1, a = Math.abs(q), want = clamp(f * 1.35 - a * 0.35, 0, 1.05); this.lag[i] += (want - this.lag[i]) * k(6 - 2.5 * a); const o = sm(0, 1, this.lag[i]), w1 = S * Math.sin(t * 44 - a * 9) * (0.4 + 0.6 * Math.max(0, Math.sin(t * 5.5 - a * 6)));
      n[spokeNames[i]].rotation.set(w1 * 0.021 + 0.018 * o * Math.sin(t * 0.9 - a * 2.4) + (1 - o) * (0.05 * a * a + 0.012 * Math.sin(i * 5.1)) + 0.10 * o * (1 - a * a) * -0.5, q * lerp(0.085, 1.66, o) + w1 * 0.008 * Math.sign(q) + lagY * (1 - o) * 0.25 * (1 - a), -q * lerp(0.6, 0.12, o), 'YXZ');
    }
  }
}
