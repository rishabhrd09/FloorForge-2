// The flowers of Braj: genda, mogra, gudhal, tulsi, parijat, champa, madhavi lata, kans on the river sand and lotus in
// every pond. The plan says what grows where (floorforge/krishna_world_layout.py, dream_krishna_gyan.py); this module
// models each plant once and draws it many times.
//
// One plant is one geometry in two details, drawn with the Dream foliage material (veg-material.js): the leaves are cards
// from the shared atlas, the petals are modelled and take their colour from the vertices, so a flower stays a flower at
// arm's length, no texture is added and the wind, the rain and the visitor's brushing past work as on every other plant.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { DL, DL_BLOOM, DL_SOLID, cellRect } from './veg-atlas.js';
import { compactDreamGeometry } from './veg-species.js';

const TAU = Math.PI * 2, UP = [0, 1, 0], WU = DL_SOLID.u0 + DL_SOLID.su * 0.5, WV = DL_SOLID.v0 + DL_SOLID.sv * 0.965, INS = 0.004;
// plain colour in two manners: WU, WV is the solid strip (wood, clay, stems); SU, SV one white opaque texel of a painted flower, which
// the foliage shader treats as leaf: petals and blades then glow against the light and never glint like glass
const [SU, SV] = (() => { const [u, v, du, dv] = cellRect(DL_BLOOM.tulip); return [u + du * 0.4453, v + dv * 0.367]; })();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

/** The colours of the flowers, as they are in a Braj garden: deep saffron, not neon. */
const P = {
  genda: lin('#ee7d0c'), gendaD: lin('#c9500a'), basanti: lin('#f6b81c'), basantiD: lin('#d98a0e'), white: lin('#f7f3e6'), ivory: lin('#f1e6c4'), shade: lin('#c9cdb0'), gudhal: lin('#cf1f2c'), gudhalD: lin('#7d0c1a'), pollen: lin('#f5c62e'),
  lotus: lin('#ee8fae'), lotusD: lin('#d4557f'), lotusP: lin('#fbe3e6'), nadi: lin('#ef7a1f'), champa: lin('#f3c65a'), champaD: lin('#e79a2c'), rani: lin('#c93b86'), neel: lin('#5f62c4'), sarson: lin('#f2cd1c'), madhavi: lin('#f4c9d2'), madhaviD: lin('#d8567e'),
  leaf: lin('#4f8f35'), leafD: lin('#27551f'), leafY: lin('#86ad45'), stem: lin('#54762f'), wood: lin('#6b5a44'), pad: lin('#4d8a45'), padD: lin('#2d6236'), padY: lin('#94a84c'), kans: lin('#efe9da'), straw: lin('#c3a868'), clay: lin('#a5583a'), clayD: lin('#7a3f28'), soil: lin('#4b3626'), husk: lin('#b07a2e'),
};

/** An orthonormal frame [e1, e2, axis] round an axis, turned by `spin`. */
function frame(x, spin = 0) { const a = unit(cross(Math.abs(x[1]) < 0.9 ? UP : [1, 0, 0], x)), b = cross(x, a), c = Math.cos(spin), s = Math.sin(spin); return [add(mul(a, c), b, s), add(mul(a, -s), b, c), x]; }

// ---- the modeller ---------------------------------------------------------------------------------------------------------
class Sprig {
  constructor(seed) { this.rnd = mulberry32(seed); this.p = []; this.n = []; this.u = []; this.s = []; this.c = []; this.i = []; }
  get count() { return this.s.length; }
  v(p, n, c, s = 0, u = WU, v = WV) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)); this.s.push(s); this.u.push(u, v); return this.s.length - 1; }
  f(p, n, c, s = 0) { return this.v(p, n, c, s, SU, SV); }
  t(a, b, c) { this.i.push(a, b, c); }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** A spray of leaves or flowers from the atlas, rooted at p and growing along `up`. */
  card(p, up, side, w, h, cell, n, c, s0, s1 = s0) {
    const [u0, v0, du, dv] = cellRect(cell), a = add(p, side, -w / 2), b = add(p, side, w / 2), u1 = u0 + du - INS, v1 = v0 + dv - INS;
    this.q(this.v(a, n, c, s0, u0 + INS, v0 + INS), this.v(b, n, c, s0, u1, v0 + INS), this.v(add(b, up, h), n, c, s1, u1, v1), this.v(add(a, up, h), n, c, s1, u0 + INS, v1));
  }
  /** A stem or a limb: a tapering tube. `bark` 0..3 takes the atlas bark, otherwise it is plain colour. */
  tube(pts, rad, sides, col, sway, bark = -1) {
    const S = DL_SOLID, qu = S.u0 + (bark % 2) * S.su * 0.5 + 0.008, us = S.su * 0.5 - 0.016, qv = bark >= 2 ? [S.v0 + S.sv * 0.53, S.sv * 0.36] : [S.v0 + S.sv * 0.03, S.sv * 0.44], wood = bark >= 0, m = wood ? sides + 1 : sides, N = pts.length - 1; let nrm = null, last = -1, len = 0;
    pts.forEach((p, i) => {
      const t = unit(i < N ? add(pts[i + 1], p, -1) : add(p, pts[i - 1], -1)); nrm = nrm ? unit(cross(cross(t, nrm), t)) : frame(t)[0]; const b = cross(t, nrm), r = typeof rad === 'function' ? rad(i / N) : rad, s = typeof sway === 'function' ? sway(i / N, p) : sway, c = typeof col === 'function' ? col(i / N) : col, base = this.count; if (i) len += Math.hypot(...add(p, pts[i - 1], -1));
      const tv = (len / 1.6) % 2, mv = tv > 1 ? 2 - tv : tv; for (let k = 0; k < m; k++) { const a = (k / sides) * TAU, d = add(mul(nrm, Math.cos(a)), b, Math.sin(a)); this.v(add(p, d, r), d, c, s, wood ? qu + (us * k) / sides : WU, wood ? qv[0] + qv[1] * mv : WV); }
      if (last >= 0) for (let k = 0; k < sides; k++) { const e = wood ? k + 1 : (k + 1) % sides; this.q(last + k, last + e, base + e, base + k); } last = base;
    });
  }
  /** One modelled petal in the frame F at o, turned by a: length L, width W, `lift` its slope, `cup` how the edges rise, `curl` how the tip falls. */
  petal(o, F, a, L, W, { lift = 0.3, cup = 0.2, curl = 0.1, in: ci, out: co, s = 0, wide = 0.55, tip = 0.35, r0 = 0.06, puff = 0.75 }) {
    const d = add(mul(F[0], Math.cos(a)), F[1], Math.sin(a)), e = add(mul(F[0], -Math.sin(a)), F[1], Math.cos(a)), x = F[2], at = (r, side, h) => add(add(add(o, d, r * L), e, side * W), x, h * L), nn = (k) => unit(add(add(mul(x, puff), d, 0.12 - lift * 0.5), e, k));
    const hm = lift * wide, ht = lift - curl, b = this.f(at(r0, 0, 0), nn(0), ci, s), l = this.f(at(wide, -0.5, hm + cup), nn(-0.3), co, s), c = this.f(at(wide, 0, hm), nn(0), mix(ci, co, 0.55), s), r = this.f(at(wide, 0.5, hm + cup), nn(0.3), co, s); this.t(b, c, l); this.t(b, r, c);
    if (tip > 0) { const tl = this.f(at(1, -tip / 2, ht), nn(-0.2), co, s), tr = this.f(at(1, tip / 2, ht), nn(0.2), co, s); this.q(l, c, tr, tl); this.t(c, r, tr); } else { const tt = this.f(at(1, 0, ht), nn(0), co, s); this.t(l, c, tt); this.t(c, r, tt); }
  }
  /** Two-triangle petal, for blooms made of dozens of them. */
  kite(o, F, a, L, W, lift, ci, co, s) { const d = add(mul(F[0], Math.cos(a)), F[1], Math.sin(a)), e = add(mul(F[0], -Math.sin(a)), F[1], Math.cos(a)), x = F[2], n = unit(add(mul(x, 0.75), d, 0.5 - lift * 0.4)), m = add(add(o, d, L * 0.68), x, L * lift * 0.68), b = this.f(o, n, ci, s), l = this.f(add(m, e, -W / 2), n, co, s), r = this.f(add(m, e, W / 2), n, co, s), t = this.f(add(add(o, d, L), x, L * lift), n, co, s); this.t(b, r, l); this.t(l, r, t); }
  /** A plain star of kites: every small flower seen from a few steps away. */
  star(o, x, R, ci, co, s, n = 5) { const F = frame(x, this.rnd() * TAU); for (let i = 0; i < n; i++) this.kite(o, F, (i / n) * TAU, R, R * 0.95, 0.18, ci, co, s); }
  /** A round-headed genda: rings of ruffled petals, deep in the heart and light at the rim. */
  pompom(o, x, R, col, deep, s, light = false) {
    const F = frame(x, this.rnd() * TAU); if (light) { for (let k = 0; k < 5; k++) this.kite(add(o, x, R * 0.1), F, (k / 5) * TAU, R * 1.12, R * 1.5, 0.12, mix(col, deep, 0.25), k % 2 ? col : mix(col, deep, 0.3), s); return; }
    for (const [n, k, lift, h, d] of [[9, 1, -0.1, 0, 0.35], [8, 0.82, 0.3, 0.12, 0.1], [6, 0.56, 0.85, 0.24, 0], [3, 0.34, 1.4, 0.34, 0.1]]) for (let i = 0; i < n; i++) this.kite(add(o, x, h * R), F, ((i + (n % 2) * 0.5) / n) * TAU + 0.14 * this.rnd(), R * k * (0.92 + 0.16 * this.rnd()), (R * k * 5.4) / n, lift, mul(deep, 0.62), mix(col, deep, d + 0.2 * this.rnd()), s);
  }
  /** An open flower: whorls of petals round the axis x. */
  bloom(o, x, whorls, s) { const F = frame(x, this.rnd() * TAU); for (const w of whorls) for (let i = 0; i < w.n; i++) this.petal(add(o, x, w.h || 0), F, ((i + (w.off || 0)) / w.n) * TAU, w.L * (0.94 + 0.12 * this.rnd()), w.W, { ...w, s }); }
  /** A blade of grass: a strip that arches over along dir. */
  blade(p, dir, L, W, lean, c0, c1, s, seg = 3) { const side = [-dir[2], 0, dir[0]], n = unit([dir[0] * 0.35, 0.9, dir[2] * 0.35]); let a = -1; for (let i = 0; i <= seg; i++) { const t = i / seg, r = lean * L * t * t, o = [p[0] + dir[0] * r, p[1] + L * (t - lean * 0.42 * t * t * t), p[2] + dir[2] * r], c = mix(c0, c1, t), w = (W / 2) * (1 - t * t), sw = s * t * t; if (i === seg) { const k = this.f(o, n, c, sw); this.t(a, a + 1, k); } else { const l = this.f(add(o, side, -w), n, c, sw); this.f(add(o, side, w), n, c, sw); if (a >= 0) this.q(a, a + 1, l + 1, l); a = l; } } }
  build() {
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('aSway', this.s, 1); f('color', this.c, 3);
    g.setIndex(new THREE.BufferAttribute(this.count < 65536 ? new Uint16Array(this.i) : new Uint32Array(this.i), 1)); compactDreamGeometry(g); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

/** A bush: leaf cards rooted through an ellipsoid (centre height cy, radii rx, ry), shaded as one soft volume, dark inside. */
function foliage(S, { n, cy, rx, ry, w, h, cells, tint, up = 0.45, sway = 0.35, low = -0.5 }) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + S.rnd() * 0.7, u = low + (1 - low) * ((i + S.rnd()) / n), k = Math.sqrt(Math.max(0, 1 - u * u)), f = 0.35 + 0.65 * Math.sqrt(S.rnd()), d = [Math.cos(a) * k, u, Math.sin(a) * k], p = [d[0] * rx * 0.62 * f, cy + d[1] * ry * 0.66 * f, d[2] * rx * 0.62 * f];
    const g = unit([d[0] + (S.rnd() - 0.5) * 0.5, d[1] * 0.7 + up + (S.rnd() - 0.5) * 0.4, d[2] + (S.rnd() - 0.5) * 0.5]), nn = unit(add(mul(d, 0.9), UP, 0.45)), lit = (0.42 + 0.58 * smooth(0.25, 1, f)) * (0.72 + 0.28 * smooth(-0.6, 0.7, u)) * (0.86 + 0.28 * S.rnd()), y = Math.max(0, p[1]) / (cy + ry);
    S.card(p, g, frame(g, S.rnd() * Math.PI)[0], w * (0.85 + 0.3 * S.rnd()), h * (0.85 + 0.3 * S.rnd()), cells[Math.floor(S.rnd() * cells.length)], nn, mul(tint[Math.floor(S.rnd() * tint.length)], lit), sway * 0.6 * y, sway * clamp(y + (h * 0.7) / (cy + ry), 0, 1));
  }
}
/** Points spread over the upper surface of that ellipsoid: [point, outward direction]. */
function over(S, n, cy, rx, ry, { low = 0.05, k = 0.95 } = {}) { return Array.from({ length: n }, (_, i) => { const a = i * 2.39996 + S.rnd() * 0.5, u = low + (1 - low) * (1 - (i + 0.5) / n), q = Math.sqrt(1 - u * u), d = [Math.cos(a) * q, u, Math.sin(a) * q], f = k * (0.92 + 0.14 * S.rnd()); return [[d[0] * rx * f, cy + d[1] * ry * f, d[2] * rx * f], d]; }); }
/** Runs `fn` with everything it adds scaled by k and lifted by y. */
function shifted(S, y, k, fn) { const n0 = S.p.length; fn(); for (let i = n0; i < S.p.length; i += 3) { S.p[i] *= k; S.p[i + 1] = S.p[i + 1] * k + y; S.p[i + 2] *= k; } }

// ---- the plants --------------------------------------------------------------------------------------------------------------
const genda = (col, deep) => (S, lo) => {
  foliage(S, { n: lo ? 8 : 46, cy: 0.17, rx: 0.4, ry: 0.27, w: lo ? 0.46 : 0.27, h: lo ? 0.38 : 0.25, cells: [DL.broad2, DL.broad2, DL.small], tint: [[0.85, 1, 0.62], [0.66, 0.9, 0.52]], up: 0.5, sway: 0.16, low: -0.35 });
  for (const [p, d] of over(S, lo ? 11 : 21, 0.2, 0.37, 0.3, { low: 0.02 })) { const x = unit(add(mul(d, 0.7), UP, 0.7)), q = [p[0], p[1] + 0.02 + 0.07 * S.rnd(), p[2]], R = 0.037 + 0.017 * S.rnd(); if (!lo) S.tube([[p[0] * 0.55, 0.08, p[2] * 0.55], add(q, x, -0.01)], 0.004, 3, P.stem, (t) => 0.05 + 0.13 * t); S.pompom(q, x, lo ? R * 1.25 : R, col, deep, 0.18, lo); }
  if (!lo) for (let i = 0; i < 5; i++) { const a = S.rnd() * TAU, q = [Math.cos(a) * 0.24, 0.36 + 0.1 * S.rnd(), Math.sin(a) * 0.24]; S.tube([[q[0] * 0.6, 0.12, q[2] * 0.6], q], 0.0035, 3, P.stem, 0.16); S.bloom(q, UP, [{ n: 4, L: 0.03, W: 0.018, lift: 1.6, cup: 0, in: P.stem, out: col, tip: 0 }], 0.18); }
};
const mograBloom = (S, o, x, k, s) => S.bloom(o, x, [{ n: 7, L: 0.027 * k, W: 0.018 * k, lift: 0.28, cup: 0.12, in: P.ivory, out: P.white, tip: 0.5 }, { n: 5, L: 0.017 * k, W: 0.014 * k, lift: 0.8, cup: 0.12, off: 0.5, h: 0.003 * k, in: P.ivory, out: P.white, tip: 0.5 }], s);
/** A parijat flower: six white arms round a saffron eye; one that fell face down shows its saffron tube. */
function parijatFlower(S, o, x, k, s, down = false) { const F = frame(x, S.rnd() * TAU); for (let i = 0; i < 6; i++) S.kite(o, F, (i / 6) * TAU, 0.021 * k, 0.015 * k, 0.16, mix(P.nadi, P.white, 0.4), P.white, s); if (down) S.tube([o, add(o, x, 0.016 * k)], 0.0022 * k, 3, P.nadi, s); else for (let i = 0; i < 3; i++) S.kite(add(o, x, 0.002), F, (i / 3) * TAU, 0.0062 * k, 0.0085 * k, 0.1, P.nadi, P.nadi, s); }
/** An earthen pot, filled to a finger below its lip. */
function gamla(S, lo, R, h) { const m = lo ? 7 : 14; let last = -1; [[0.62, 0], [0.8, 0.45], [0.94, 0.8], [1.1, 0.82], [1.12, 1], [0.92, 1], [0.9, 0.9], [0.001, 0.9]].forEach(([r, t], i) => { const b = S.count; for (let k = 0; k <= m; k++) { const a = (k / m) * TAU; S.v([Math.cos(a) * r * R, t * h, Math.sin(a) * r * R], i > 5 ? UP : unit([Math.cos(a), i === 5 ? 1 : 0.05, Math.sin(a)]), i > 5 ? P.soil : mix(P.clayD, P.clay, 0.35 + 0.65 * t)); } if (last >= 0) for (let k = 0; k < m; k++) S.q(last + k, b + k, b + k + 1, last + k + 1); last = b; }); }
/** Half a metre of garland along x: heads threaded back to back. */
const garland = (pal) => (S, lo) => { const n = lo ? 5 : 9; for (let i = 0; i < n; i++) { const o = [-0.25 + (0.5 * (i + 0.5)) / n, 0, 0], [c, d] = pal[i % pal.length], R = 0.034; if (lo) { for (const x of [[0, 0, 1], [0, 0.6, -0.8], [0, -0.9, 0.2]]) S.star(add(o, x, 0.018), x, 0.05, d, c, 0.02, 4); continue; } for (const x of [[1, 0, 0], [-1, 0, 0]]) { const F = frame(x, S.rnd() * TAU); for (let j = 0; j < 9; j++) S.kite(o, F, (j / 9) * TAU, R, R * 0.86, 0.16, mul(d, 0.7), mix(c, d, 0.3 * S.rnd()), 0.02); for (let j = 0; j < 6; j++) S.kite(add(o, x, 0.006), F, ((j + 0.5) / 6) * TAU, R * 0.8, R * 0.72, 0.7, d, c, 0.02); } } };
/** The silk of a kans plume: fine hairs combed up a nodding stem, so the light comes through its edge. */
function plume(S, p, d, F, H, lo) {
  const n = lo ? 9 : 46, at = (t) => add(add(p, d, H * t), F[0], 0.16 * t * t); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = i * 2.4, e = add(mul(F[0], Math.cos(a)), F[1], Math.sin(a)), k = Math.sin(Math.PI * Math.pow(0.08 + 0.88 * t, 0.7)), c = mix(P.kans, P.white, S.rnd()); S.kite(at(t), [e, cross(d, e), d], 0, (lo ? 0.075 : 0.045) * (0.45 + k), lo ? 0.06 : 0.017, 2.6, mix(P.straw, P.kans, 0.7), c, 0.7 + 0.3 * t); }
}
/** Lotus: pads flat on the water and two held above it, an open flower, one opening and a bud. The origin is the water line. */
const lotus = (heart, col, edge) => (S, lo) => {
  const pad = (x, z, R, y, tilt) => {
    const n = lo ? 7 : 18, a0 = S.rnd() * TAU, c = mix(P.padD, P.pad, 0.4 + 0.6 * S.rnd()), warm = mix(c, P.padY, 0.35 + 0.4 * S.rnd()), s = y > 0.05 ? 0.12 : 0.01, o = S.v([x, y - tilt * R * 0.3, z], UP, mix(c, P.padY, 0.45), s); let last = -1;
    for (const k of lo ? [1] : [0.55, 1]) { const b = S.count, rim = k === 1; for (let i = 0; i <= n; i++) { const a = a0 + 0.12 + (i / n) * (TAU - 0.24), q = R * k * (rim ? 1 + 0.03 * Math.sin(a * 5) : 1), g = -0.25 * (tilt + 0.1); S.v([x + Math.cos(a) * q, y + (rim ? tilt * R * 0.35 + 0.006 * Math.sin(a * 4) + 0.004 : 0.003), z + Math.sin(a) * q], unit([Math.cos(a) * g, 1, Math.sin(a) * g]), rim ? warm : mul(c, i % 2 ? 0.88 : 1.12), s); } for (let i = 0; i < n; i++) if (last < 0) S.t(o, b + i + 1, b + i); else S.q(last + i, last + i + 1, b + i + 1, b + i); last = b; }
  };
  [[0.1, 0.05, 0.3], [-0.42, 0.2, 0.25], [0.3, -0.45, 0.27], [-0.2, -0.38, 0.22], [0.62, 0.22, 0.2], [0.18, 0.56, 0.24]].forEach(([x, z, R], i) => pad(x, z, R, 0.016 + i * 0.0035, 0)); for (const [x, z, R, y] of [[-0.16, 0.42, 0.2, 0.2], [0.44, -0.08, 0.17, 0.14]]) { if (!lo) S.tube([[x * 0.9, -0.1, z * 0.9], [x, y - 0.02, z]], 0.007, 4, P.padD, 0.08); pad(x, z, R, y, 0.6); }
  const flower = (x, z, y, k, shut) => {
    const o = [x, y, z], ax = unit([x * 0.3, 1, z * 0.3]); if (lo) { S.bloom(o, ax, [{ n: 6, L: 0.15 * k, W: 0.09 * k, lift: 0.75 * shut, cup: 0.12, curl: 0, in: heart, out: col, tip: 0 }, { n: 4, L: 0.11 * k, W: 0.08 * k, lift: 1.5 * shut, cup: 0.1, curl: 0, in: heart, out: col, tip: 0, off: 0.5 }], 0.1); return; }
    S.tube([[x * 0.85, -0.12, z * 0.85], o], 0.0075, 4, P.stem, (t) => 0.1 * t); S.bloom(o, ax, [{ n: 8, L: 0.15 * k, W: 0.074 * k, lift: 0.42 * shut, cup: 0.12, curl: -0.03, in: heart, out: mix(col, edge, 0.25), tip: 0, wide: 0.6 }, { n: 8, L: 0.142 * k, W: 0.074 * k, lift: 0.95 * shut, cup: 0.14, curl: -0.06, in: heart, out: col, tip: 0, off: 0.5, h: 0.004, wide: 0.6 }, { n: 7, L: 0.118 * k, W: 0.068 * k, lift: 1.7 * shut, cup: 0.12, curl: -0.08, in: heart, out: mix(col, edge, 0.35), tip: 0, off: 0.2, h: 0.008, wide: 0.6 }], 0.1);
    const F = frame(ax), c = add(o, ax, 0.034 * k), ring = (i) => add(add(c, F[0], Math.cos((i / 7) * TAU) * 0.021 * k), F[1], Math.sin((i / 7) * TAU) * 0.021 * k); for (let i = 0; i < 12; i++) S.kite(add(o, ax, 0.012), frame(ax, i * 0.52), 0, 0.034 * k, 0.007, 1.3, P.pollen, P.pollen, 0.1); const b = S.v(add(c, ax, 0.005), ax, P.padY, 0.1); for (let i = 0; i < 7; i++) S.v(ring(i), ax, P.pollen, 0.1); for (let i = 0; i < 7; i++) S.t(b, b + 1 + i, b + 1 + ((i + 1) % 7));
  };
  flower(-0.1, 0.02, 0.24, 1.12, 1); flower(0.36, 0.3, 0.15, 0.86, 1.6); if (!lo) S.tube([[0.1, -0.1, -0.22], [0.12, 0.27, -0.28]], 0.006, 4, P.stem, (t) => 0.1 * t); S.bloom([0.12, 0.27, -0.28], unit([0.12, 1, -0.1]), [{ n: 4, L: 0.026, W: 0.06, lift: 4.2, cup: 0, curl: 0, in: P.leafY, out: edge, tip: 0, wide: 0.45, r0: 0.02 }], 0.1);
};

// ---- the trees -------------------------------------------------------------------------------------------------------------
/** Trunk, limbs and shoots; returns the ends that carry leaves: [point, direction]. */
function limbs(S, { trunk, r, n, len, rise, tint, split, lo, H }) {
  const sway = (t, p) => 0.55 * smooth(0.6, H, p[1]), top = [0.12, trunk, -0.06], ends = []; S.tube([[0, -0.35, 0], [0, 0.02, 0], [0.06, trunk * 0.5, 0], top], (t) => r * (t < 0.2 ? 1.32 : 1.05 - 0.3 * t), lo ? 5 : 10, tint, sway, 1);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + S.rnd() * 0.4, up = rise * (0.7 + 0.6 * (i / n)), d = unit([Math.cos(a), up, Math.sin(a)]), L = len * (0.8 + 0.4 * S.rnd()), k0 = 0.72 + 0.28 * (i / n), p0 = mul(top, k0), p1 = add(p0, d, L * 0.5), p2 = add(p1, unit(add(d, UP, 0.35)), L * 0.5); S.tube([p0, p1, p2], (t) => r * (0.5 - 0.26 * t), lo ? 4 : 6, tint, sway, 1);
    for (let k = 0; k < split; k++) { const b = a + (k - (split - 1) / 2) + (S.rnd() - 0.5) * 0.4, e = unit([Math.cos(b), up * 0.8 + 0.35 * S.rnd(), Math.sin(b)]), q0 = k === 0 ? p1 : p2, q1 = add(q0, e, L * (0.5 + 0.25 * S.rnd())); if (!lo) S.tube([q0, add(mix(q0, q1, 0.5), UP, 0.05), q1], (t) => r * (0.24 - 0.15 * t), 4, tint, sway, 1); ends.push([q1, e], [mix(q0, q1, 0.45), e]); } ends.push([p2, d]);
  }
  return ends;
}
/** Leaves on those ends, lit as one crown (centre c, radii rx, ry). */
function crown(S, ends, { c, rx, ry, per, w, h, cells, tint, H }) {
  for (const [p, d] of ends) for (let k = 0; k < per; k++) {
    const g = unit([d[0] + (S.rnd() - 0.5) * 1.7, d[1] * 0.6 + 0.2 + (S.rnd() - 0.5) * 1.1, d[2] + (S.rnd() - 0.5) * 1.7]), q = add(p, g, 0.12 * S.rnd()), m = add(q, g, h * 0.6), o = [(m[0] - c[0]) / rx, (m[1] - c[1]) / ry, (m[2] - c[2]) / rx], nn = unit([o[0] / rx, o[1] / ry + 0.12, o[2] / rx]), lit = (0.5 + 0.5 * smooth(0.2, 0.95, Math.hypot(...o))) * (0.7 + 0.3 * smooth(-0.9, 0.6, o[1])) * (0.86 + 0.28 * S.rnd()), s = 0.55 * smooth(0.6, H, q[1]);
    S.card(q, g, frame(g, S.rnd() * Math.PI)[0], w * (0.8 + 0.4 * S.rnd()), h * (0.8 + 0.4 * S.rnd()), cells[Math.floor(S.rnd() * cells.length)], nn, mul(tint[Math.floor(S.rnd() * tint.length)], lit), s, s + 0.15);
  }
}
/** Flowers over the skin of every tuft of that crown: fn(point, outward, sway). */
function blossom(S, ends, n, { c, H, reach }, fn) { for (let i = 0; i < n; i++) { const [p, d] = ends[Math.floor(S.rnd() * ends.length)], o = unit(add(p, c, -1)), g = unit([d[0] * 0.5 + o[0] * 0.8 + (S.rnd() - 0.5) * 1.5, d[1] * 0.4 + o[1] * 0.6 + (S.rnd() - 0.5) * 1.6, d[2] * 0.5 + o[2] * 0.8 + (S.rnd() - 0.5) * 1.5]), q = add(p, g, reach * (0.78 + 0.34 * S.rnd())); fn(q, unit(add(g, UP, 0.15)), 0.55 * smooth(0.6, H, q[1]) + 0.12); } }
function parijat(S, lo) {
  const T = { c: [0.05, 2.75, 0], rx: 2.0, ry: 1.5, H: 4.6, reach: 0.62 }, ends = limbs(S, { trunk: 1.35, r: 0.11, n: 6, len: 1.5, rise: 0.95, tint: lin('#a79a86'), split: lo ? 2 : 3, lo, H: T.H }); crown(S, ends, { ...T, per: lo ? 3 : 11, w: lo ? 1.25 : 0.66, h: lo ? 1.2 : 0.7, cells: [DL.broad, DL.broad, DL.small], tint: [[0.74, 0.86, 0.6], [0.66, 0.84, 0.56], [0.86, 0.95, 0.66]] });
  blossom(S, ends, lo ? 170 : 236, T, (q, o, s) => { if (lo) return S.star(q, o, 0.085, mix(P.nadi, P.white, 0.55), P.white, s, 4); const F = frame(o, S.rnd() * TAU); for (let k = 0; k < 3; k++) parijatFlower(S, add(add(q, F[0], (k - 1) * 0.066), F[1], k === 1 ? 0.058 : 0), unit(add(o, F[0], (k - 1) * 0.5)), 2.0, s); });
}
/** Swarna champa: an upright evergreen, golden flowers of slender petals at the ends of the shoots. */
function champa(S, lo) {
  const T = { c: [0.1, 4.3, 0], rx: 1.9, ry: 2.5, H: 7, reach: 0.72 }, ends = limbs(S, { trunk: 2.3, r: 0.17, n: lo ? 7 : 9, len: 1.55, rise: 1.5, tint: lin('#b3aa98'), split: lo ? 2 : 3, lo, H: T.H }); for (let k = 0; k < 12; k++) { const a = k * 2.4, r = 0.95 * (1 - k / 12) + 0.1; ends.push([[0.12 + Math.cos(a) * r, 4.4 + k * 0.17, Math.sin(a) * r], unit([Math.cos(a), 0.8, Math.sin(a)])]); } crown(S, ends, { ...T, per: lo ? 3 : 12, w: lo ? 1.35 : 0.78, h: lo ? 1.3 : 0.8, cells: [DL.bigleaf], tint: [[0.8, 0.98, 0.66], [0.66, 0.9, 0.56], [0.92, 1, 0.7]] });
  blossom(S, ends, lo ? 110 : 190, T, (q, o, s) => { if (lo) return S.star(q, o, 0.115, P.champaD, P.champa, s); S.bloom(q, o, [{ n: 7, L: 0.1, W: 0.032, lift: 0.4, cup: 0.05, curl: 0.12, in: P.champaD, out: P.champa, tip: 0 }, { n: 5, L: 0.075, W: 0.028, lift: 1.3, cup: 0.05, in: P.champaD, out: mix(P.champa, P.ivory, 0.35), tip: 0, off: 0.5 }], s); S.tube([q, add(q, o, 0.034)], (t) => 0.008 - 0.004 * t, 4, P.leafY, s); });
}
/** The shaded inside of a far crown: a small faceted body under the leaves, so that no sky shows through a tree half a mile off. */
function heart(S, rx, ry, tint) { const m = 7, rows = [-1, -0.45, 0.3, 1]; let last = -1; rows.forEach((u, i) => { const k = Math.sqrt(Math.max(0, 1 - u * u)), b = S.count; for (let j = 0; j < m; j++) { const a = ((j + (i % 2) * 0.5) / m) * TAU, d = [Math.cos(a) * k, u, Math.sin(a) * k], f = 0.86 + 0.28 * S.rnd(); S.f([d[0] * rx * f, d[1] * ry * f, d[2] * rx * f], unit([d[0], d[1] + 0.35, d[2]]), mul([0.075 * tint[0], 0.17 * tint[1], 0.045 * tint[2]], 0.75 + 0.6 * smooth(-1, 1, u))); } if (last >= 0) for (let j = 0; j < m; j++) S.q(last + j, b + j, b + ((j + 1) % m), last + ((j + 1) % m)); last = b; }); }
/** A tree of the Braj woods, seen across the valley: a rounded crown on a short trunk; far away a hundred triangles, so a whole hillside can stand in leaf. */
const wood = ({ trunk, r, cy, rx, ry, cells, tint, bark, bloom = null, flush = [24, 150] }) => (S, lo) => {
  const H = cy + ry, sway = (t, p) => 0.5 * smooth(1, H, p[1]); S.tube([[0, -0.42, 0], [0.05, trunk * 0.5, 0.02], [0.02, trunk, -0.04], [0.1, cy, 0.05]], (t) => r * (1.25 - 0.85 * t), lo ? 4 : 9, bark, sway, lo ? -1 : 1);
  if (!lo) for (let i = 0; i < 8; i++) { const a = i * 2.39996 + S.rnd() * 0.5, u = -0.35 + 0.16 * i, q = [Math.cos(a) * rx * 0.62, cy + u * ry * 0.75, Math.sin(a) * rx * 0.62], b = [0.03, trunk * (0.78 + 0.04 * i), 0]; S.tube([b, add(mix(b, q, 0.55), UP, -0.12), q], (t) => r * (0.42 - 0.3 * t), 5, bark, sway, 1); }
  // three storeys of leaf, each a little apart from the last, so the crown has shoulders and hollows and is no ball
  for (const [k, dx, dy, dz, f] of [[0.5, 0, 0, 0, 1], [0.28, 0.34, 0.24, 0.12, 0.72], [0.22, -0.3, -0.08, -0.3, 0.76]]) { const n0 = S.p.length; if (lo) heart(S, rx * f * 0.6, ry * f * 0.62, tint[0]); foliage(S, { n: Math.round((lo ? 46 : 330) * k), cy: 0, rx: rx * f * (lo ? 0.95 : 1.32), ry: ry * f * (lo ? 0.86 : 1.28), w: (lo ? 0.92 : 0.34) * rx, h: (lo ? 0.62 : 0.33) * rx, cells, tint, up: 0.3, sway: 0, low: -0.75 }); for (let i = n0; i < S.p.length; i += 3) { S.p[i] += dx * rx; S.p[i + 1] += cy + dy * ry; S.p[i + 2] += dz * rx; S.s[i / 3] = 0.5 * smooth(1, H, S.p[i + 1]); } }
  if (bloom) for (const [p, d] of over(S, lo ? flush[0] : flush[1], cy, rx * 1.02, ry * 1.06, { low: lo ? 0 : -0.35 })) { if (lo) { S.star(p, d, 0.6, bloom[1], bloom[0], 0.4, 4); continue; } for (let k = 0; k < 4; k++) S.star(add(p, [S.rnd() - 0.5, S.rnd() - 0.5, S.rnd() - 0.5], 0.3), unit(add(d, UP, S.rnd())), 0.1, bloom[1], bloom[0], 0.4, 5); }
};
function nut(S, o, r, h, c, s, lo) { const m = lo ? 5 : 8, k = lo ? 3 : 5; let last = -1; for (let i = 0; i <= k; i++) { const t = -Math.PI / 2 + (i / k) * Math.PI, b = S.count; for (let j = 0; j <= m; j++) { const a = (j / m) * TAU, d = [Math.cos(t) * Math.cos(a), Math.sin(t), Math.cos(t) * Math.sin(a)]; S.v([o[0] + d[0] * r, o[1] + d[1] * h, o[2] + d[2] * r], d, mul(c, 0.7 + 0.3 * smooth(-1, 1, d[1])), s); } if (last >= 0) for (let j = 0; j < m; j++) S.q(last + j, b + j, b + j + 1, last + j + 1); last = b; } }
/** The coconut palm of the western coast: a ringed leaning stem, feathered fronds, nuts and cream flower sprays under the crown. */
function nariyal(S, lo) {
  const n = lo ? 5 : 14, pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [0.95 * t * t + 0.1 * Math.sin(t * 3), -0.3 + 7.2 * t, 0.2 * Math.sin(t * 2.4)]; }), top = pts[n]; S.tube(pts, (t) => (t < 0.03 ? 0.23 : 0.15 - 0.05 * t), lo ? 5 : 9, (t) => mul(lin('#a8997f'), 0.86 + 0.24 * (Math.round(t * n) % 2)), (t) => 0.75 * t * t, 1);
  const N = lo ? 15 : 24; for (let i = 0; i < N; i++) {
    const a = i * 2.39996, e = 1.15 - 1.75 * (i / N), L = 3.0 + 0.5 * S.rnd(), d = [Math.cos(a), 0, Math.sin(a)], side = [-d[2], 0, d[0]], sag = 0.42 + 0.22 * (e < 0 ? 1 : e < 0.5 ? 0.7 : 0.4), pt = (t) => add(add(top, d, L * t * (1 - 0.18 * t) * Math.cos(e * 0.8)), UP, L * (Math.sin(e) * t * 0.8 - sag * t * t)), base = mix(lin('#6f9a3c'), i / N > 0.86 ? lin('#a88a45') : lin('#3f7230'), 0.3 + (0.6 * i) / N), seg = 8, m = lo ? 9 : 30;
    if (!lo) S.tube(Array.from({ length: seg + 1 }, (_, k) => pt(k / seg)), (t) => 0.026 - 0.021 * t, 4, lin('#9aa04e'), (t) => 0.75 + 0.45 * t);
    for (let k = 0; k < m; k++) { const t = 0.1 + 0.9 * ((k + 0.5) / m), p = pt(t), f = unit(add(pt(t + 0.04), p, -1)), l = (lo ? 0.92 : 0.85) * Math.sin(Math.PI * Math.pow(t * 0.9 + 0.08, 0.8)) + 0.12, w = lo ? 0.2 : 0.052, x = 0.75 + 0.45 * t; for (const s of [-1, 1]) { const o = unit(add(add(mul(side, s), f, 0.55), UP, -0.38 - 0.3 * S.rnd())), nn = unit(add(mul(UP, 0.85), side, s * 0.35)), c = mul(base, 0.85 + 0.3 * S.rnd()), mm = add(add(p, o, l * 0.55), UP, 0.02), b0 = S.f(add(p, f, -w / 2), nn, mul(c, 0.8), x), b1 = S.f(add(p, f, w / 2), nn, mul(c, 0.8), x), c0 = S.f(add(mm, f, -w * 0.42), nn, c, x + 0.1), c1 = S.f(add(mm, f, w * 0.42), nn, c, x + 0.1), e1 = S.f(add(add(p, o, l), UP, -l * 0.18), nn, mix(c, P.leafY, 0.35), x + 0.2); S.q(b0, b1, c1, c0); S.t(c0, c1, e1); } }
  }
  for (let i = 0; i < (lo ? 4 : 9); i++) { const a = i * 2.39996; nut(S, [top[0] + Math.cos(a) * 0.24, top[1] - 0.22 - 0.16 * (i % 3), top[2] + Math.sin(a) * 0.24], 0.13, 0.155, i % 4 === 3 ? P.husk : lin('#8fa03c'), 0.75, lo); }
  for (let i = 0; i < (lo ? 2 : 5); i++) { const a = i * 1.257 + 0.5, d = unit([Math.cos(a), 0.15, Math.sin(a)]); for (let k = 0; k < 3; k++) S.card(add(top, d, 0.12), unit(add(d, UP, -0.35 * k)), [-d[2], 0, d[0]], 0.34, 0.75, DL_BLOOM.spike, UP, lin('#f0d98a'), 0.75, 0.9); }
}

// every kind: h its height, `make(S, light)` its model; tree: casts a shadow and is seen from afar; wall: stands against a wall with +z outward
const KINDS = {
  genda: { h: 0.55, make: genda(P.genda, P.gendaD) }, basanti: { h: 0.55, make: genda(P.basanti, P.basantiD) },
  // jasmine: a dark round bush starred with double white flowers and long buds
  mogra: { h: 0.85, make(S, lo) {
    foliage(S, { n: lo ? 20 : 84, cy: 0.34, rx: 0.52, ry: 0.42, w: lo ? 0.46 : 0.3, h: lo ? 0.36 : 0.3, cells: [DL.small, DL.broad], tint: [[0.6, 0.82, 0.5], [0.74, 0.92, 0.54], [0.5, 0.74, 0.46]], up: 0.3, sway: 0.2, low: -0.7 });
    for (const [p, d] of over(S, lo ? 20 : 32, 0.38, 0.52, 0.43, { low: -0.25, k: 1.06 })) { const x = unit(add(d, UP, 0.35)); if (lo) { S.star(p, x, 0.042, P.ivory, P.white, 0.2, 4); continue; } mograBloom(S, p, x, 1.12, 0.2); for (let i = 0; i < 1; i++) { const F = frame(x, S.rnd() * TAU); S.bloom(add(add(p, F[0], 0.035), x, -0.008), unit(add(x, F[0], 0.6)), [{ n: 3, L: 0.012, W: 0.012, lift: 2.6, cup: 0, in: P.leafY, out: P.white, tip: 0 }], 0.2); } }
  } },
  // hibiscus: an open upright shrub, the flowers as wide as a hand with a long staminal column
  gudhal: { h: 1.6, make(S, lo) {
    if (!lo) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + S.rnd(), r = 0.22 + 0.14 * S.rnd(), c = Math.cos(a), s = Math.sin(a); S.tube([[0.04 * c, -0.05, 0.04 * s], [r * 0.5 * c, 0.45, r * 0.5 * s], [r * c, 1.05, r * s]], (t) => 0.018 - 0.011 * t, 5, P.wood, (t) => 0.2 * t, 1); }
    foliage(S, { n: lo ? 24 : 112, cy: 0.74, rx: 0.68, ry: 0.72, w: lo ? 0.62 : 0.4, h: lo ? 0.54 : 0.42, cells: [DL.broad, DL.broad, DL.small], tint: [[0.8, 0.97, 0.64], [0.62, 0.88, 0.54], [0.88, 1, 0.68]], up: 0.25, sway: 0.3, low: -0.95 });
    for (const [p, d] of over(S, lo ? 13 : 17, 0.8, 0.7, 0.72, { low: -0.6, k: 1.04 })) { const x = unit([d[0], d[1] * 0.6 + 0.25, d[2]]); if (lo) { S.star(p, x, 0.1, P.gudhalD, P.gudhal, 0.28); continue; } S.bloom(p, x, [{ n: 5, L: 0.088, W: 0.092, lift: 0.42, cup: 0.1, curl: 0.2, in: P.gudhalD, out: P.gudhal, wide: 0.62, tip: 0.62, puff: 0.6 }], 0.28); const e = add(p, x, 0.088); S.tube([p, e], (t) => 0.004 - 0.0015 * t, 3, (t) => mix(P.gudhalD, P.lotusP, t), 0.28); S.star(e, x, 0.013, P.pollen, P.pollen, 0.28, 4); }
  } },
  // tulsi: a woody little bush, green washed with purple, manjari spikes above the leaves
  tulsi: { h: 0.75, make(S, lo) {
    if (!lo) for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, c = 0.14 * Math.cos(a), s = 0.14 * Math.sin(a); S.tube([[0, -0.03, 0], [c * 0.6, 0.22, s * 0.6], [c, 0.5, s]], (t) => 0.009 - 0.005 * t, 4, lin('#5d4247'), (t) => 0.16 * t); }
    foliage(S, { n: lo ? 15 : 62, cy: 0.3, rx: 0.28, ry: 0.29, w: lo ? 0.28 : 0.2, h: lo ? 0.23 : 0.2, cells: [DL.small, DL.vine], tint: [[0.62, 0.72, 0.5], [0.72, 0.66, 0.6], [0.55, 0.74, 0.46]], up: 0.3, sway: 0.18, low: -0.8 });
    const n = lo ? 5 : 16; for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 0.05 + 0.17 * Math.sqrt((i + 0.5) / n), c = Math.cos(a), s = Math.sin(a); S.card([c * r, 0.42 + 0.05 * S.rnd(), s * r], unit([c * 0.25, 1, s * 0.25]), frame(UP, a)[0], lo ? 0.2 : 0.13, 0.24, DL_BLOOM.spike, unit([c * 0.4, 0.8, s * 0.4]), mix(lin('#8f5f8c'), lin('#a9a25f'), S.rnd() * 0.6), 0.12, 0.24); }
  } },
  // a carpet of small meadow flowers over fresh grass
  jangli: { h: 0.5, make(S, lo) {
    const n = lo ? 18 : 48, m = lo ? 12 : 90, pal = [P.basanti, P.white, P.rani, P.sarson, P.neel, P.white, P.lotus]; for (let i = 0; i < m; i++) { const a = i * 2.39996, r = 0.72 * Math.sqrt((i + 0.5) / m), b = S.rnd() * TAU; S.blade([Math.cos(a) * r, -0.02, Math.sin(a) * r], [Math.cos(b), 0, Math.sin(b)], 0.16 + 0.2 * S.rnd(), lo ? 0.03 : 0.013, 0.4 + 0.5 * S.rnd(), lo ? P.leaf : P.leafD, mix(P.leaf, P.leafY, S.rnd()), 0.35, 2); }
    let c = pal[0]; for (let i = 0; i < n; i++) { const a = i * 2.39996 + S.rnd(), r = 0.74 * Math.sqrt((i + 0.5) / n), p = [Math.cos(a) * r, 0.25 + 0.23 * S.rnd(), Math.sin(a) * r], x = unit([S.rnd() - 0.5, 1.5, S.rnd() - 0.5]); if (i % 3 === 0 || S.rnd() < 0.3) c = pal[Math.floor(S.rnd() * pal.length)]; if (lo) { S.star(p, x, 0.05, c, c, 0.3, 3); continue; } S.tube([[p[0] * 0.98, -0.02, p[2] * 0.98], p], 0.0022, 3, P.leaf, (t) => 0.32 * t); const q = 0.027 + 0.014 * S.rnd(); S.bloom(p, x, [{ n: 5, L: q, W: q * 0.8, lift: 0.22, cup: 0.08, in: mul(c, 0.7), out: c, tip: 0.5 }], 0.32); S.star(add(p, x, 0.004), x, 0.0065, P.pollen, P.pollen, 0.32, 3); }
  } },
  // doob and soft tall grass, for the places the meadow carpet does not reach
  doob: { h: 0.45, make(S, lo) { const n = lo ? 15 : 76; for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 0.34 * Math.sqrt((i + 0.5) / n), b = a + (S.rnd() - 0.5) * 2; S.blade([Math.cos(a) * r, -0.03, Math.sin(a) * r], [Math.cos(b), 0, Math.sin(b)], (0.24 + 0.26 * S.rnd()) * (1.1 - r), lo ? 0.03 : 0.011, 0.3 + 0.5 * S.rnd(), lo ? P.leaf : mul(P.leafD, 0.8), mix(P.leaf, P.leafY, 0.7 * S.rnd()), 0.5, lo ? 2 : 3); } } },
  // kans: the white plumes that cover the Yamuna's sand after the rains
  kans: { h: 2.1, make(S, lo) {
    const n = lo ? 14 : 52, m = lo ? 7 : 13; for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 0.3 * Math.sqrt((i + 0.5) / n), b = a + S.rnd() - 0.5; S.blade([Math.cos(a) * r, -0.05, Math.sin(a) * r], [Math.cos(b), 0, Math.sin(b)], 0.8 + 0.6 * S.rnd(), lo ? 0.045 : 0.014, 0.4 + 0.5 * S.rnd(), P.leafD, mix(P.leafY, P.straw, 0.5 * S.rnd()), 0.6, lo ? 2 : 4); }
    for (let i = 0; i < m; i++) { const a = i * 2.39996 + 0.4, c = Math.cos(a), s = Math.sin(a), r = 0.06 + 0.2 * Math.sqrt(i / m), H = 1.35 + 0.45 * S.rnd(), l = 0.12 + 0.2 * S.rnd(), top = [c * (r + l), H, s * (r + l)], d = unit([c * 0.35, 1, s * 0.35]); if (!lo) S.tube([[c * r, 0, s * r], [c * (r + l * 0.4), H * 0.6, s * (r + l * 0.4)], top], 0.005, 3, P.straw, (t) => 0.7 * t * t); plume(S, top, d, frame(d, a), 0.44 + 0.14 * S.rnd(), lo); }
  } },
  // a stand of mustard in flower
  sarson: { h: 1.0, make(S, lo) {
    const n = lo ? 9 : 26; for (let i = 0; i < n; i++) {
      const a = i * 2.39996, r = 0.62 * Math.sqrt((i + 0.5) / n), H = 0.62 + 0.26 * S.rnd(), x = Math.cos(a) * r, z = Math.sin(a) * r, t = [x + 0.06 * (S.rnd() - 0.5), H, z + 0.06 * (S.rnd() - 0.5)], F = frame(UP, S.rnd() * TAU); if (!lo) S.tube([[x, -0.03, z], t], 0.005, 3, P.stem, (k) => 0.4 * k * k); if (!lo || i % 2) S.card([x, 0.02, z], UP, F[0], lo ? 0.5 : 0.26, 0.5, DL.small, unit([x, 0.7, z]), [0.6, 0.8, 0.5], 0, 0.25);
      if (lo) { for (const e of [0, 1]) S.card(add(t, UP, -0.12), UP, F[e], 0.24, 0.26, DL_BLOOM.marigold, UP, P.sarson, 0.38); continue; } for (let k = 0; k < 7; k++) { const b = k * 2.4, q = 0.034 * (1 - k * 0.09); S.star([t[0] + Math.cos(b) * q, H - 0.1 + 0.028 * k, t[2] + Math.sin(b) * q], unit([Math.cos(b), 0.9, Math.sin(b)]), 0.017, P.basantiD, P.sarson, 0.4, 4); }
    }
  } },
  kamal: { h: 0.5, water: true, make: lotus(P.lotusP, P.lotus, P.lotusD) }, kumud: { h: 0.5, water: true, make: lotus(P.ivory, P.white, P.lotusP) },
  // madhavi lata climbing a wall: a twisted old stem, a curtain of leaves, sprays of blossom that pale from rose to white
  lata: { h: 2.6, wall: true, make(S, lo) {
    const wide = (y) => 0.2 + 0.5 * smooth(0.1, 1.2, y); for (let i = 0; i < (lo ? 2 : 4); i++) S.tube(Array.from({ length: 8 }, (_, k) => [-0.12 + 0.08 * i + 0.13 * Math.sin(k * 0.9 + i * 1.7) + (i - 1.5) * 0.045 * k, k * 0.31, 0.03 + 0.02 * Math.cos(k + i)]), (t) => 0.024 - 0.017 * t, lo ? 3 : 5, P.wood, 0, 1);
    const n = lo ? 52 : 116; for (let i = 0; i < n; i++) { const y = 0.12 + 2.25 * Math.pow((i + 0.5) / n, 0.72), x = (S.rnd() * 2 - 1) * wide(y) * (0.75 + 0.25 * Math.sin(y * 5)), g = unit([(S.rnd() - 0.5) * 1.5, S.rnd() < 0.4 ? 0.8 : -0.8, 0.2]), s = lo ? 0.5 : 0.36, z = 0.02 + 0.13 * S.rnd(); S.card([x, y, z], g, unit(cross([(S.rnd() - 0.5) * 0.9, 0.3, 1], g)), s, s, [DL.vine, DL.broad, DL.small][i % 3], unit([x * 0.5, 0.45, 1]), mul([0.72, 0.92, 0.6], (0.55 + 3 * z) * (0.85 + 0.3 * S.rnd())), 0.02, 0.12); }
    const m = lo ? 34 : 40; for (let i = 0; i < m; i++) { const y = 0.75 + 1.6 * Math.sqrt((i + 0.5) / m), p = [Math.sin(i * 2.4) * wide(y) * 0.7, y - 0.12, 0.17 + 0.07 * S.rnd()], c = mix(P.madhaviD, P.white, S.rnd()); if (lo) { S.star(p, [0, 0.25, 0.97], 0.07, mul(c, 0.8), c, 0.12); continue; } for (let q = 0; q < 4; q++) { const a = q * 1.257 + i, cc = mix(c, q % 2 ? P.white : P.madhavi, 0.35); S.bloom([p[0] + Math.cos(a) * 0.05, p[1] + Math.sin(a) * 0.045 - 0.03 * (q % 2), p[2] + 0.012 * (q % 3)], unit([Math.cos(a) * 0.35, Math.sin(a) * 0.3, 0.9]), [{ n: 5, L: 0.03, W: 0.021, lift: 0.22, cup: 0.06, in: mix(cc, P.pollen, 0.35), out: cc, tip: 0.4 }], 0.13); } }
  } },
  // jasmine trained along a beam, hanging in a soft fringe (1.2 m wide, rooted on the beam's top edge)
  bel: { h: 0.9, wall: true, make(S, lo) {
    const n = lo ? 28 : 78, fall = (x) => 0.62 * Math.pow(0.5 + 0.5 * Math.sin(x * 7 + 1.2), 1.4) * S.rnd(); for (let i = 0; i < n; i++) { const x = -0.62 + 1.24 * ((i + 0.5) / n), g = unit([(S.rnd() - 0.5) * 0.9, i % 4 === 0 ? 0.5 : -0.9, 0.35 * (S.rnd() - 0.25)]), s = lo ? 0.34 : 0.28; S.card([x, 0.06 - fall(x) * 0.8, (S.rnd() - 0.4) * 0.16], g, unit(cross([(S.rnd() - 0.5) * 1.1, 0.2, 1], g)), s, s * 1.1, [DL.vine, DL.small, DL.broad2][i % 3], unit([0, 0.5, 0.9]), mul([0.74, 0.95, 0.62], 0.68 + 0.4 * S.rnd()), 0.04, 0.3); }
    for (let i = 0; i < (lo ? 10 : 30); i++) { const x = -0.6 + 1.2 * S.rnd(), p = [x, 0.02 - fall(x), 0.13 + 0.05 * S.rnd()], w = unit([S.rnd() - 0.5, 0.2, 0.9]); if (lo) S.star(p, w, 0.045, P.ivory, P.white, 0.2, 4); else mograBloom(S, p, w, 1.05, 0.22); }
  } },
  mala: { h: 0.1, make: garland([[P.genda, P.gendaD], [P.genda, P.gendaD], [P.basanti, P.basantiD]]) }, gajra: { h: 0.1, make: garland([[P.white, P.shade], [P.white, P.shade], [P.white, P.shade], [P.gudhal, P.gudhalD]]) },
  // what the parijat lets fall before dawn
  jharan: { h: 0.03, make(S, lo) { const n = lo ? 22 : 64; for (let i = 0; i < n; i++) { const a = i * 2.39996 + S.rnd(), r = 0.95 * Math.pow((i + 0.5) / n, 0.62), p = [Math.cos(a) * r, 0.014 + 0.006 * S.rnd(), Math.sin(a) * r]; if (lo) S.star(p, UP, 0.034, P.nadi, P.white, 0, 4); else parijatFlower(S, p, unit([(S.rnd() - 0.5) * 0.5, 1, (S.rnd() - 0.5) * 0.5]), 1.15, 0, S.rnd() < 0.3); } } },
  gamlaGenda: { h: 0.85, make(S, lo) { gamla(S, lo, 0.2, 0.32); shifted(S, 0.3, 0.78, () => genda(P.genda, P.gendaD)(S, lo)); } }, gamlaTulsi: { h: 0.95, make(S, lo) { gamla(S, lo, 0.18, 0.3); shifted(S, 0.28, 0.95, () => KINDS.tulsi.make(S, lo)); } },
  // the woods on the slopes: dark tamal, tall pale arjun, and palash, the flame of the forest
  tamal: { h: 7.6, tree: true, wood: true, make: wood({ trunk: 2.2, r: 0.2, cy: 4.5, rx: 2.9, ry: 2.6, cells: [DL.broad, DL.broad, DL.bigleaf], bark: lin('#5d5044'), tint: [[0.56, 0.78, 0.5], [0.46, 0.7, 0.44], [0.66, 0.86, 0.54]] }) },
  arjun: { h: 9.4, tree: true, wood: true, make: wood({ trunk: 3.0, r: 0.22, cy: 5.8, rx: 2.5, ry: 3.4, cells: [DL.broad, DL.small, DL.broad2], bark: lin('#a39a88'), tint: [[0.86, 1, 0.58], [0.74, 0.94, 0.52], [0.96, 1, 0.64]] }) },
  palash: { h: 6.6, tree: true, wood: true, make: wood({ trunk: 1.9, r: 0.17, cy: 4.0, rx: 2.5, ry: 2.2, cells: [DL.broad, DL.broad2], bark: lin('#7d6b58'), tint: [[0.74, 0.86, 0.5], [0.62, 0.78, 0.46]], bloom: [lin('#ee5a1c'), lin('#b8320f')] }) },
  parijat: { h: 4.6, tree: true, make: parijat }, champa: { h: 7, tree: true, make: champa }, nariyal: { h: 9.5, tree: true, make: nariyal },
  // ferns on a cushion of moss, for the ledges of the falls
  fern: { h: 0.55, make(S, lo) {
    const N = lo ? 8 : 14, R = lo ? 2 : 4; let last = S.v([0, 0.13, 0], UP, lin('#6d9a35'), 0); for (let r = 1; r <= R; r++) { const t = r / R, base = S.count; for (let i = 0; i < N; i++) { const a = (i / N) * TAU, q = 0.44 * t * (0.82 + 0.3 * S.rnd()), h = 0.13 * (1 - t * t) - 0.05 * t + 0.03 * (S.rnd() - 0.4) * (1 - t); S.v([Math.cos(a) * q, h, Math.sin(a) * q], unit([Math.cos(a) * t, 1.1, Math.sin(a) * t]), mix(lin('#34601f'), lin('#7fae3e'), S.rnd() * (1 - 0.4 * t)), 0); } for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (r === 1) S.t(last, base + j, base + i); else S.q(last + i, last + j, base + j, base + i); } last = base; }
    const n = lo ? 9 : 13; for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + 0.4 * S.rnd(), L = 0.42 + 0.26 * S.rnd(), up = 0.75 + 0.5 * S.rnd(), d = [Math.cos(a), 0, Math.sin(a)], e = [-d[2], 0, d[0]], pt = (t) => [d[0] * L * t, 0.06 + L * (up * t - 1.05 * t * t), d[2] * L * t], c = mix(lin('#3f7a2b'), lin('#8fbf48'), S.rnd()), m = lo ? 4 : 13;
      for (let k = 0; k < m; k++) { const t = 0.12 + (0.88 * (k + 0.5)) / m, p = pt(t), f = unit(add(pt(t + 0.04), p, -1)), nn = unit(cross(e, f)), w = L * 0.3 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * t)), 0.8) + 0.012, g = L * (lo ? 0.2 : 0.05), cc = mix(mul(c, 0.7), mix(c, P.leafY, 0.3), t); for (const s of [-1, 1]) { const o = add(add(add(p, e, s * w), f, w * 0.45), UP, -w * 0.25), b0 = S.f(add(p, f, -g), nn, mul(cc, 0.85), 0.35 * t), b1 = S.f(add(p, f, g), nn, mul(cc, 0.85), 0.35 * t), b2 = S.f(o, nn, cc, 0.35 * t + 0.08); S.t(b0, b1, b2); } }
    }
  } },
  // madhavi lata let down over a rock: rooted behind the lip, a loose curtain of leaves and pale rose sprays (+z looks out)
  jhalar: { h: 0.15, wall: true, make(S, lo) {
    const m = 7, str = Array.from({ length: m }, (_, i) => { const x = -0.6 + (1.2 * (i + 0.5)) / m + 0.1 * (S.rnd() - 0.5), L = 0.8 + 1.35 * (0.35 + 0.65 * S.rnd()) * (1 - 0.35 * Math.abs(x)), w = S.rnd() * 6; return { L, at: (t) => (t < 0.14 ? [x, 0.07 * Math.sin((t / 0.14) * 1.57), -0.34 + (0.42 * t) / 0.14] : [x + 0.07 * Math.sin(w + t * 5), 0.07 - (L * (t - 0.14)) / 0.86, 0.08 + 0.05 * Math.sin(w + t * 4)]) }; });
    for (const q of str) { if (!lo) S.tube(Array.from({ length: 9 }, (_, k) => q.at(k / 8)), (t) => 0.011 - 0.007 * t, 4, lin('#5f6a35'), (t) => 0.16 * t); const n = Math.round((lo ? 5 : 15) * (0.5 + 0.5 * q.L)); for (let i = 0; i < n; i++) { const t = 0.02 + 0.97 * ((i + S.rnd() * 0.6) / n), p = q.at(t), g = unit([(S.rnd() - 0.5) * 1.3, t < 0.14 ? 0.3 : -0.85, 0.3 + 0.2 * S.rnd()]), s = (lo ? 0.4 : 0.27) * (1.1 - 0.35 * t); S.card([p[0], p[1] + (lo ? -0.08 : 0.06), p[2] + 0.05 * S.rnd()], g, unit(cross([(S.rnd() - 0.5) * 0.9, 0.35, 1], g)), s, s * 1.1, [DL.vine, DL.small, DL.broad2][i % 3], unit([p[0] * 0.3, 0.55, 0.85]), mul([0.72, 0.95, 0.56], 0.66 + 0.4 * S.rnd()), 0.14 * t, 0.14 * t + 0.08); } }
    const n = lo ? 16 : 24; for (let i = 0; i < n; i++) { const q = str[i % m], t = 0.16 + 0.8 * S.rnd(), p = add(q.at(t), [(S.rnd() - 0.5) * 0.16, 0, 0.13 + 0.04 * S.rnd()]), c = mix(P.madhaviD, P.white, 0.25 + 0.75 * S.rnd()); if (lo) { S.star(p, [0, 0.3, 0.95], 0.075, mul(c, 0.85), c, 0.14 * t); continue; } for (let k = 0; k < 4; k++) { const a = k * 1.6 + i; S.star([p[0] + Math.cos(a) * 0.045, p[1] + Math.sin(a) * 0.045, p[2] + 0.012 * (k % 3)], unit([Math.cos(a) * 0.5, 0.25 + 0.3 * Math.sin(a), 1]), 0.036, mix(c, P.madhaviD, 0.5), mix(c, P.white, k % 2 ? 0.4 : 0), 0.14 * t); } }
  } },
  // kachnar, the orchid tree of the gardens of Braj: a light crown, more blossom than leaf in spring
  kachnar: { h: 4.9, tree: true, make: wood({ trunk: 1.5, r: 0.12, cy: 3.2, rx: 2.0, ry: 1.6, cells: [DL.broad, DL.broad2, DL.small], bark: lin('#7f7064'), tint: [[0.72, 0.9, 0.5], [0.6, 0.8, 0.44], [0.84, 0.98, 0.6]], bloom: [lin('#f6b3cd'), lin('#d8668f')], flush: [70, 420] }) },
};
export const FLORA = Object.freeze(Object.keys(KINDS));

/** One plant's geometry; `light` is the model for the distance. */
export function floraGeometry(kind, light = false) { const k = KINDS[kind]; if (!k) throw new Error(`no such flower: ${kind}`); const S = new Sprig(0x5a17 + 131 * FLORA.indexOf(kind) + (light ? 7 : 0)); k.make(S, light); return S.build(); }

// ---- the garden --------------------------------------------------------------------------------------------------------------
// Plants stand in square cells. Round the camera the cells within `near` get the full model and those within `far` the light
// one; the rest are not drawn, nor are cells well behind the view (trees excepted: their shadows reach into it). So a kind of
// plant costs two draws at most, and none where nobody can see it. The buffers are refilled only when the set of cells changes.
const CELL = 6, MOVE_SQ = 1.2 * 1.2, TURN = Math.cos(0.16), RANGE = { small: [14, 120], tree: [30, 700], wood: [58, 900], mala: [12, 62], jharan: [12, 50], doob: [11, 58], jangli: [12, 90], sarson: [6, 130], lata: [16, 130], fern: [15, 110], jhalar: [18, 150], bel: [14, 150] };
const rangeOf = (kind) => RANGE[kind] || (KINDS[kind].wood ? RANGE.wood : KINDS[kind].tree ? RANGE.tree : kind === 'gajra' ? RANGE.mala : RANGE.small);
export const isFlora = (kind) => Object.prototype.hasOwnProperty.call(KINDS, kind);

/** One kind of plant: `mats` holds an instance matrix each, 16 floats, in scene space. */
class Stand {
  constructor(kind, mats, material) {
    const K = KINDS[kind], n = mats.length / 16, order = [], size = K.wood ? CELL * 4 : K.tree ? CELL * 2 : CELL; this.kind = kind; this.n = n; this.tree = Boolean(K.tree); this.wood = Boolean(K.wood); [this.near, this.far] = rangeOf(kind); this.cells = []; this.sig = '';
    for (let i = 0; i < n; i++) order.push([Math.floor(mats[i * 16 + 12] / size) * 65536 + Math.floor(mats[i * 16 + 14] / size), i]); order.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    this.mats = new Float32Array(mats.length); this.geo = [floraGeometry(kind), floraGeometry(kind, true)]; const R = this.geo[0].boundingSphere, reach = R.radius + R.center.length(); let cell = null;
    order.forEach(([key, i], k) => { const m = mats.subarray(i * 16, i * 16 + 16); this.mats.set(m, k * 16); if (!cell || cell.key !== key) this.cells.push(cell = { key, a: k, b: k, box: new THREE.Box3(), c: new THREE.Vector3(), r: 0 }); cell.b = k + 1; const q = reach * Math.hypot(m[0], m[1], m[2]); cell.box.expandByPoint(_v.set(m[12] - q, m[13] - q, m[14] - q)).expandByPoint(_v.set(m[12] + q, m[13] + q, m[14] + q)); });
    for (const c of this.cells) { c.box.getCenter(c.c); c.r = c.box.getSize(_v).length() / 2; } let cap = 1; for (const c of this.cells) { let k = 0; for (const d of this.cells) if (Math.hypot(c.c.x - d.c.x, c.c.z - d.c.z) < this.near + size * 1.5) k += d.b - d.a; cap = Math.max(cap, k); }
    this.mesh = this.geo.map((g, L) => { const m = new THREE.InstancedMesh(g, material, L ? n : Math.min(n, cap)); m.name = `flora-${kind}${L ? '-far' : ''}`; m.count = 0; m.visible = false; m.castShadow = this.tree && !(K.wood && L); m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); Object.assign(m.userData, { noSpeckCull: true, skipPlanarRefl: !this.tree, lodManaged: true }); return m; });
  }
  /** Chooses the cells for an eye at `e` looking along `f` (cosine of the half angle of view `cos`); true when the drawing changed. */
  fill(e, f, cos) {
    const use = [[], []], cap = this.mesh[0].instanceMatrix.count; let sig = '', held = 0; for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i], x = c.c.x - e.x, y = c.c.y - e.y, z = c.c.z - e.z, d = Math.hypot(x, y, z) || 1; if (d - c.r > this.far) continue; if ((!this.tree || this.wood) && d > 60 * this.wood + 18 + c.r && x * f.x + y * f.y + z * f.z < cos * d) continue;
      const L = d < this.near + c.r * 0.5 && held + c.b - c.a <= cap ? 0 : 1; if (!L) held += c.b - c.a; use[L].push(c); sig += L ? `,${i}` : `;${i}`;
    }
    if (sig === this.sig) return false; this.sig = sig;
    for (const L of [0, 1]) { const m = this.mesh[L], A = m.instanceMatrix, s = m.boundingSphere; let k = 0; _b.makeEmpty(); for (const c of use[L]) { A.array.set(this.mats.subarray(c.a * 16, c.b * 16), k * 16); k += c.b - c.a; _b.union(c.box); } m.count = k; m.visible = k > 0; if (!k) continue; _b.getBoundingSphere(s); A.clearUpdateRanges(); A.addUpdateRange(0, k * 16); A.needsUpdate = true; }
    return true;
  }
  /** Shader warm-up: one of each stands in view, whatever the camera sees. */
  warm(on) { for (const m of this.mesh) { m.frustumCulled = !on; if (on) { if (!m.count) { m.instanceMatrix.array.set(this.mats.subarray(0, 16)); m.instanceMatrix.needsUpdate = true; m.count = 1; } m.visible = true; } } this.sig = '?'; }
  dispose() { for (const m of this.mesh) { m.removeFromParent(); m.dispose(); } for (const g of this.geo) g.dispose(); }
}
const _v = new THREE.Vector3(), _b = new THREE.Box3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

/** Garlands between two points of the plan ([x, y, z] each, hanging `sag` metres in the middle) as half-metre lengths: fn(matrix). */
export function hang([ax, ay, az, bx, by, bz, sag = 0], fn, thick = 1) {
  const at = (t) => _v.set(ax + (bx - ax) * t, az + (bz - az) * t - 4 * sag * t * (1 - t), -(ay + (by - ay) * t)).clone(), N = 48, P = Array.from({ length: N + 1 }, (_, i) => at(i / N)), S = [0]; for (let i = 1; i <= N; i++) S.push(S[i - 1] + P[i].distanceTo(P[i - 1]));
  const L = S[N], n = Math.max(1, Math.round(L / 0.48)), to = (s) => { let i = 1; while (i < N && S[i] < s) i++; return P[i - 1].clone().lerp(P[i], (s - S[i - 1]) / (S[i] - S[i - 1] || 1)); }; let a = to(0);
  for (let i = 1; i <= n; i++) { const b = to((L * i) / n), d = b.clone().sub(a), l = d.length(); _q.setFromUnitVectors(_f.set(1, 0, 0), d.multiplyScalar(1 / l)); fn(_m.compose(a.clone().add(b).multiplyScalar(0.5), _q, _s.set(l / 0.5, thick, thick))); a = b; }
}

/**
 * The plants of one world. `data` (see the planting in the Python layouts, plan metres):
 *   beds  { kind: [x, y, scale, x, y, scale, ...] }    plants rooted in the ground
 *   set   [[kind, x, y, z, scale, yaw]]                 plants at a given height: pots, creepers on walls, lotus on the water
 *   trees [[kind, x, y, scale]]                         parijat, champa, nariyal
 *   malas [[kind, x0, y0, z0, x1, y1, z1, sag]]         garlands
 */
export function createFlora({ data = {}, trees = [], ground = () => 0, material = null, name = 'braj-flora' } = {}) {
  const group = new THREE.Group(), lists = new Map(), stands = [], own = material ? null : new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }), rnd = mulberry32(0x71a5); group.name = name;
  const put = (kind, m) => { if (!isFlora(kind)) return; let l = lists.get(kind); if (!l) lists.set(kind, l = []); for (let i = 0; i < 16; i++) l.push(m.elements[i]); };
  const stand = (kind, x, y, z, s, yaw, k = 1) => put(kind, _m.compose(_v.set(x, z, -y), _q.setFromAxisAngle(_y, yaw), _s.set(s, s * k, s)));
  for (const [kind, a] of Object.entries(data.beds || {})) for (let i = 0; i < a.length; i += 3) { const x = a[i], y = a[i + 1], s = a[i + 2], yaw = rnd() * TAU, z = ground(x, y); if (kind !== 'jharan') { stand(kind, x, y, z - 0.02, s, yaw, 0.9 + 0.2 * rnd()); continue; } _q2.setFromUnitVectors(_y, _f.set(ground(x - 0.6, y) - ground(x + 0.6, y), 1.2, ground(x, y + 0.6) - ground(x, y - 0.6)).normalize()); put(kind, _m.compose(_v.set(x, z + 0.008, -y), _q2.multiply(_q.setFromAxisAngle(_y, yaw)), _s.setScalar(s))); }
  for (const [kind, x, y, z, s = 1, yaw = 0] of data.set || []) stand(kind, x, y, z, s, yaw);
  const all = [...(data.trees || []).map(([species, x, y, scale]) => ({ species, x, y, scale })), ...trees].filter((t) => isFlora(t.species)), T = all.filter((t) => t.z === undefined);
  // on a rock (rockGarden in vrindavan-sanctuary.js): at its own height, turned to face out and laid along the stone; none where the hill covers it
  for (const { species, x, y, z, scale, yaw, lean } of all) if (z !== undefined && ground(x, y) < z + 0.12) { _q.setFromAxisAngle(_y, yaw).multiply(_q2.setFromAxisAngle(_f.set(1, 0, 0), -lean)); put(species, _m.compose(_v.set(x, z, -y), _q, _s.setScalar(scale))); }
  for (const t of T) stand(t.species, t.x, t.y, ground(t.x, t.y) - 0.06, t.scale ?? 1, rnd() * TAU, 0.94 + 0.14 * rnd());
  for (const [kind, ...g] of data.malas || []) hang(g, (m) => put(kind, m), kind === 'gajra' ? 0.9 : 1.05);
  for (const [kind, l] of lists) { const S = new Stand(kind, new Float32Array(l), material || own); stands.push(S); group.add(...S.mesh); }
  const eye = new THREE.Vector3(1e9, 0, 0), dir = new THREE.Vector3(); let fov = 0, warm = false;
  return {
    group, stands, trees: T, count: Object.fromEntries(stands.map((s) => [s.kind, s.n])),
    update(cam) {
      if (!cam || warm || !stands.length) return false; cam.getWorldDirection ? cam.getWorldDirection(_f) : _f.set(0, 0, -1); if (eye.distanceToSquared(cam.position) < MOVE_SQ && dir.dot(_f) > TURN && fov === cam.fov) return false; eye.copy(cam.position); dir.copy(_f); fov = cam.fov || 50;
      const half = Math.atan(Math.tan((fov * Math.PI) / 360) * Math.hypot(1, cam.aspect || 1.6)), cos = Math.cos(Math.min(Math.PI, half + 0.55)); let n = false; for (const s of stands) n = s.fill(eye, dir, cos) || n; return n;
    },
    setPrewarmVisible(on) { warm = on; for (const s of stands) s.warm(on); if (!on) eye.set(1e9, 0, 0); },
    telemetry() { let draws = 0, tris = 0, bytes = 0; for (const s of stands) for (const m of s.mesh) { const g = m.geometry; if (m.visible) { draws++; tris += (m.count * g.index.count) / 3; } bytes += g.index.array.byteLength + m.instanceMatrix.array.byteLength; for (const a of Object.values(g.attributes)) bytes += a.array.byteLength; } return { plants: stands.reduce((n, s) => n + s.n, 0), kinds: stands.length, draws, tris: Math.round(tris), kB: Math.round(bytes / 1024) }; },
    dispose() { for (const s of stands) s.dispose(); own?.dispose(); group.removeFromParent(); },
  };
}

/** World module (dream-city/index.js, krishna-world/index.js): the layout's own planting and the flowering trees other modules ask for (`flora`). */
export function buildFlora(ctx) {
  const d = ctx.dream, data = d?.planting?.flora || d?.vrindavan?.greenery?.flora || null, trees = (ctx.city?._order || []).flatMap((m) => m.flora || []); if (!data && !trees.length) return null;
  const F = createFlora({ data: data || {}, trees, ground: (x, y) => ctx.sampler?.landHeight?.(x, y) ?? 0, material: ctx.viewer?.vegetation?.lazyMaterial?.('dreamLeaf') || null }); return { ...F, update: () => F.update(ctx.viewer?.camera) };
}
