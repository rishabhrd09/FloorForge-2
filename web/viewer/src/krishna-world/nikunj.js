// The nikunj at Krishna Gyan: the bower where Kishor Krishna plays the bansuri with Shri Radha beside him, between the
// lotus fountains and the falls. An arch of flowering creepers on slender marble pillars frames the two; clay lamps stand
// round their lotus stone and float among the lotuses in leaf cups; kachnar trees let their petals down; and when the sun
// is low, jugnu (fireflies) come up out of the grass. Garden frame of dream-city/vrindavan-sanctuary.js, plan axes.
import * as THREE from 'three';
import { C, PAL, TAU, hash3, kalash, lerp, mix, mul } from '../dream-city/vrindavan-kit.js';

const ROSE = C('#e0567f'), BLUSH = C('#f6b9cd'), IVORY = C('#fff6e6'), GOLD = C('#f3b63c'), SAFFRON = C('#ef8a2c'), LEAF = C('#3f7a34'), LEAF2 = C('#76a94a'), HEART = C('#f2c84a'), VINE = C('#6b5238'), CLAY = C('#b5633a'), CLAY2 = C('#d58350'), OIL = C('#e0a040');
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (p, u, a, v, b, n = [0, 0, 0], c = 0) => [p[0] + u[0] * a + v[0] * b + n[0] * c, p[1] + u[1] * a + v[1] * b + n[1] * c, p[2] + u[2] * a + v[2] * b + n[2] * c];

/** An open flower facing `n`: `whorls` rings of five soft petals, each cupped a little more than the last, and a heart. */
export function blossom(K, p, n, r, col, { whorls = 2, heart = HEART, turn = 0 } = {}) {
  const V = K.V; n = unit(n); const u = unit(cross(Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], n)), v = cross(n, u); V.swayFn = null; V.sway = 0.05; const n0 = V.nor.length;
  for (let w = 0; w < whorls; w++) for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5 + w / (whorls * 5) * 1.4) * TAU, k = r * (1 - 0.24 * w), up = r * (0.16 + 0.3 * w), at = (q, e, h) => along(p, u, Math.cos(a + e) * q * k, v, Math.sin(a + e) * q * k, n, h * up), c = mul(col, 0.94 + 0.12 * ((i + w) % 2)), dk = mul(c, 0.62), md = mul(c, 0.9), o = at(0.1, 0, 0), m = at(0.62, 0, 0.62);
    // a petal: narrow at the claw, round at the shoulder, a small notch at the tip, a hollow down its middle
    V.quad(o, at(0.5, -0.46, 0.62), m, at(0.5, 0.46, 0.62), dk, md); V.quad(at(0.5, -0.46, 0.62), at(0.84, -0.5, 0.96), at(1.03, -0.22, 1.02), m, md, c); V.quad(m, at(1.03, -0.22, 1.02), at(0.98, 0, 0.86), at(1.03, 0.22, 1.02), md, c); V.quad(m, at(1.03, 0.22, 1.02), at(0.84, 0.5, 0.96), at(0.5, 0.46, 0.62), md, c);
  }
  // petals pass the light on: their shading runs softly from one to the next, never in facets
  for (let i = n0; i < V.nor.length; i += 3) { const f = K.f, w = [n[0] * f.c - n[1] * f.s, n[2], -(n[0] * f.s + n[1] * f.c)], a = V.nor[i] * 0.4 + w[0] * 0.75, b = V.nor[i + 1] * 0.4 + w[1] * 0.75, c = V.nor[i + 2] * 0.4 + w[2] * 0.75, l = Math.hypot(a, b, c) || 1; V.nor[i] = a / l; V.nor[i + 1] = b / l; V.nor[i + 2] = c / l; }
  if (heart) V.lathe(p[0] + n[0] * r * 0.12, p[1] + n[1] * r * 0.12, [[r * 0.2, p[2] + n[2] * r * 0.12 - r * 0.05], [r * 0.13, p[2] + n[2] * r * 0.12 + r * 0.13]], 5, heart, { smooth: true });
}
const leafAt = (K, p, d, n, l, c) => { const s = unit(cross(d, n)), q = l * 0.27; K.V.quad(p, along(p, d, l * 0.5, s, q, n, l * 0.05), along(p, d, l, s, 0, n, -l * 0.04), along(p, d, l * 0.5, s, -q, n, l * 0.05), mul(c, 0.8), mul(c, 1.12)); };

/** A garland of round flower heads threaded close, hanging `sag` in the middle (or straight down). */
function mala(K, a, b, sag, r, cols) {
  const F = K.F, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + sag * 0.9, n = Math.max(2, Math.round(L / (r * 1.5))), j = F.jit; F.jit = 0.03; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, q = r * (0.92 + 0.16 * hash3(i, 1, 31)), x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t) - 4 * sag * t * (1 - t), c = cols[i % cols.length]; F.lathe(x, y, [[q * 0.3, z - q * 0.78], [q * 0.84, z - q * 0.42], [q, z], [q * 0.8, z + q * 0.46], [q * 0.26, z + q * 0.8]], r > 0.025 ? 12 : 7, (k) => mul(c, 0.66 + 0.1 * k), { smooth: true, rib: r > 0.025 ? { n: 6, amp: 0.16 } : null, phase: i }); } F.jit = j;
}

/** The arch: two ribs of twisted creeper on four marble pillars, thick with roses, jasmine and marigold, jasmine strings let down behind. */
export function lataMandap(K, cx, cy, { half = 1.62, spring = 1.72, rise = 1.02, deep = 0.3 } = {}) {
  const rib = (t, e) => { const a = Math.PI * (1 - t), c = Math.cos(a), s = Math.max(0, Math.sin(a)); return [cx + c * half * (1 + 0.06 * s), cy + e * deep * (1 - 0.25 * s), spring + rise * (0.84 * s ** 0.86 + 0.16 * (1 - Math.abs(c)) ** 2.4)]; };
  const KINDS = [[ROSE, 3], [IVORY, 2], [BLUSH, 3], [GOLD, 2], [IVORY, 2], [ROSE, 3], [SAFFRON, 2], [BLUSH, 3]], M = K.M, V = K.V, j = V.jit; V.jit = 0.05;
  for (const e of [-1, 1]) {
    for (const sx of [-1, 1]) { const x = cx + sx * half, y = cy + e * deep, r = 0.07; M.lathe(x, y, [[r * 2.3, -0.5], [r * 2.3, 0.07], [r * 2.0, 0.1], [r * 1.55, 0.12], [r * 1.9, 0.17], [r * 1.5, 0.22], [r * 1.12, 0.26], [r * 1.0, 0.8], [r * 1.18, 0.84], [r * 1.0, 0.88], [r * 0.86, spring - 0.26], [r * 1.3, spring - 0.2], [r * 1.0, spring - 0.16], [r * 1.75, spring - 0.04], [r * 1.75, spring + 0.02]], 20, (i) => (i < 4 ? PAL.marbleWarm : PAL.marble), { smooth: true });
      // a creeper winding up it
      const turns = 3.2, H = spring, at = (t) => { const a = t * turns * TAU + sx + e; return [x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25, 0.1 + t * H]; }; V.swayFn = null; V.sway = 0; V.tube(Array.from({ length: 40 }, (_, i) => at(i / 39)), 0.012, 5, VINE, { caps: false });
      for (let i = 0; i < 46; i++) { const t = (i + 0.5) / 46, a = t * turns * TAU + sx + e, o = [Math.cos(a), Math.sin(a), 0.2 * (hash3(i, sx, e) - 0.3)], p = at(t); leafAt(K, p, unit([o[0] + 0.8 * (hash3(i, 3, sx) - 0.5), o[1] + 0.8 * (hash3(i, 5, e) - 0.5), 0.5 - hash3(i, 7, 1)]), unit([o[0], o[1], 0.9]), 0.085 + 0.05 * hash3(i, 9, sx), mix(LEAF, LEAF2, hash3(i, 2, e))); if (i % 4 === 1) blossom(K, along(p, o, 0.03, [0, 0, 1], 0), o, 0.045, i % 8 === 1 ? IVORY : BLUSH, { turn: i }); }
      K.col.post(x, y, 0.12, 0, 2.4); }
    for (const q of [0, 1, 2]) { V.sway = 0; V.tube(Array.from({ length: 44 }, (_, i) => { const t = i / 43, p = rib(t, e), a = t * 26 + q * 2.1; return [p[0], p[1] + Math.cos(a) * 0.028, p[2] + Math.sin(a) * 0.028]; }), 0.017, 5, mul(VINE, 0.85 + 0.12 * q), { caps: false }); }
    // leaves first, then the flowers over them, fullest at the crown
    const n = 210; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = rib(t, e), q = rib(Math.min(1, t + 0.01), e), d = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), a = i * 2.39996, b = unit(cross(d, [0, 1, 0])), o = unit([b[0] * Math.cos(a), Math.sin(a), b[2] * Math.cos(a)]), s = 0.10 + 0.07 * hash3(i, 1, e); leafAt(K, along(p, o, 0.03, d, 0), unit([o[0] + d[0] * 0.5, o[1], o[2] + d[2] * 0.5 - 0.15]), unit([o[0] * 0.3, o[1] - 0.2, 1]), s, mix(LEAF, LEAF2, hash3(i, 4, e))); }
    const m = 118; for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, p = rib(t, e), q = rib(Math.min(1, t + 0.01), e), d = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), a = i * 2.39996 + 0.7, b = unit(cross(d, [0, 1, 0])), o = unit([b[0] * Math.cos(a), Math.sin(a) - (e < 0 ? 0.55 : -0.2), b[2] * Math.cos(a)]), [c, w] = KINDS[Math.floor(hash3(i, 6, e) * 7.99)], big = 1 + 0.5 * Math.sin(Math.PI * t) ** 3; blossom(K, along(p, o, 0.075 + 0.03 * hash3(i, 8, e), d, 0.03 * (hash3(i, 2, 2) - 0.5)), o, (w > 2 ? 0.066 : 0.052) * big * (0.85 + 0.35 * hash3(i, 3, e)), mul(c, 0.92 + 0.14 * hash3(i, 5, 5)), { whorls: w, turn: i, heart: w > 2 ? null : HEART }); }
  }
  // a lotus of gold at the crown, garlands from rib to rib, jasmine strings behind (short in the middle, so the two stand clear)
  const top = rib(0.5, 0); kalash(K.B, top[0], top[1], top[2] + 0.06, 0.2);
  for (const t of [0.16, 0.3, 0.7, 0.84]) mala(K, rib(t, -1), rib(t, 1), 0.1, 0.03, [PAL.marigold, PAL.marigoldY]);
  for (let i = 0; i < 15; i++) { const t = 0.05 + (0.9 * i) / 14, p = rib(t, 1), side = Math.abs(t - 0.5) * 2, L = 0.22 + 0.72 * side ** 2.2 + 0.1 * (i % 2); mala(K, [p[0], p[1] + 0.02, p[2] - 0.05], [p[0], p[1] + 0.02, p[2] - 0.05 - L], 0, 0.02, i % 3 ? [PAL.jasmine, IVORY] : [PAL.jasmine, PAL.jasmine, ROSE]); blossom(K, [p[0], p[1] + 0.01, p[2] - 0.08 - L], [0, -0.6, -0.8], 0.036, i % 2 ? ROSE : GOLD, { turn: i }); }
  for (const s of [-1, 1]) { const a = [cx + s * half, cy - deep, spring + 0.02], b = rib(0.5 + s * 0.16, -1); mala(K, a, b, 0.18, 0.034, [PAL.marigold, PAL.marigold, PAL.marigoldY, PAL.marigoldY, PAL.jasmine]); }
  // a brass lamp on a chain from the crown
  const lz = top[2] - 0.5; K.B.tube([[cx, cy, top[2] - 0.05], [cx, cy, lz + 0.14]], 0.007, 5, PAL.brass, { caps: false }); K.B.lathe(cx, cy, [[0.012, lz + 0.16], [0.035, lz + 0.12], [0.02, lz + 0.09], [0.07, lz + 0.05], [0.085, lz + 0.015], [0.05, lz - 0.02], [0.012, lz - 0.055]], 14, PAL.brass, { smooth: true }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; K.flame(cx + Math.cos(a) * 0.075, cy + Math.sin(a) * 0.075, lz + 0.05, 0.8); }
  V.jit = j; V.sway = 0; return { top: top[2] };
}

/** A clay lamp, round and smooth, its rim limed white, the oil gold under the flame. */
function lamp(K, x, y, z, s = 1) { K.F.lathe(x, y, [[0.026 * s, z], [0.052 * s, z + 0.013 * s], [0.069 * s, z + 0.037 * s], [0.066 * s, z + 0.041 * s], [0.058 * s, z + 0.037 * s], [0.03 * s, z + 0.028 * s], [0.0005, z + 0.028 * s]], 14, (i) => [CLAY, CLAY, CLAY2, IVORY, IVORY, OIL, OIL][i] || OIL, { smooth: true }); K.flame(x + 0.03 * s, y, z + 0.034 * s, 0.95 * s); }
/** A lamp let go on the water: a cup of leaves, a ring of petals, a flame. */
export function floatingLamp(K, x, y, z, s = 1, turn = 0) {
  const V = K.V; V.swayFn = null; V.sway = 0.03; for (let i = 0; i < 7; i++) { const a = turn + (i / 7) * TAU, d = [Math.cos(a), Math.sin(a), 0.35]; leafAt(K, [x + Math.cos(a) * 0.03 * s, y + Math.sin(a) * 0.03 * s, z + 0.012], unit(d), [0, 0, 1], 0.13 * s, mix(LEAF, LEAF2, i / 7)); }
  for (let i = 0; i < 9; i++) { const a = turn + ((i + 0.5) / 9) * TAU; blossom(K, [x + Math.cos(a) * 0.078 * s, y + Math.sin(a) * 0.078 * s, z + 0.036 * s], [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1], 0.03 * s, i % 3 ? GOLD : ROSE, { whorls: 1, heart: null, turn: i }); }
  lamp(K, x, y, z + 0.022 * s, 0.8 * s); V.sway = 0;
}

/** Everything about the two of them. `dais` [x, y] and its radius `r`, the fountain at [0, fy], the water of the lotus pool at zw. */
export function nikunj(K, { dais, r = 1.5, fy = -13.2, zw = 0.06, z = 0.045 }) {
  const [dx, dy] = dais, hi = z + 0.26; lataMandap(K, dx, dy + 0.62, { half: r + 0.14 });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.12; lamp(K, dx + Math.cos(a) * (r - 0.09), dy + Math.sin(a) * (r - 0.09), hi, 1.05); }
  // petals fallen on the stone and the grass about it
  const V = K.V, j = V.jit; V.jit = 0.1; V.swayFn = null; V.sway = 0; for (let i = 0; i < 260; i++) { const a = i * 2.39996, q = r * 1.75 * Math.sqrt((i + 0.5) / 260), x = dx + Math.cos(a) * q, y = dy + Math.sin(a) * q * 0.9, on = q < r - 0.02, b = hash3(i, 1, 7) * TAU, s = 0.017 + 0.012 * hash3(i, 2, 7), h = (on ? hi : 0.05) + 0.004 + 0.006 * hash3(i, 3, 7), c = [ROSE, BLUSH, IVORY, GOLD, BLUSH][i % 5]; if (!on && q < r + 0.2) continue; V.quad([x - Math.cos(b) * s, y - Math.sin(b) * s, h], [x + Math.sin(b) * s * 0.7, y - Math.cos(b) * s * 0.7, h + 0.004], [x + Math.cos(b) * s, y + Math.sin(b) * s, h + 0.007 * hash3(i, 4, 7)], [x - Math.sin(b) * s * 0.7, y + Math.cos(b) * s * 0.7, h + 0.004], c, mul(c, 1.05)); } V.jit = j;
  // lamps on the water, where it is still: along the near shore and out between the lotuses
  for (let i = 0, n = 0; n < 26 && i < 200; i++) { const x = lerp(-6.2, 6.2, hash3(i, 1, 21)), y = lerp(-4.0, -0.2, hash3(i, 2, 21)); if ((x / 6.7) ** 2 + (y / 4.35) ** 2 > 0.86 || (y > -1.6 && Math.abs(x) < 2.2)) continue; n++; floatingLamp(K, x, y, zw + 0.01, 1.05 + 0.35 * hash3(i, 3, 21), i); }
  // and round the great fountain's kerb
  for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * TAU; lamp(K, Math.cos(a) * 3.42, fy + Math.sin(a) * 3.42, z + 0.485, 1.05); }
  // lamplight on the two, on the water and up the falls (it comes up as the sun goes)
  K.light(dx - 0.5, dy - r - 0.5, 0.95, 0xffb068, 8.5, 1.9, 1.6); K.light(dx + 0.2, dy + r - 0.3, 2.0, 0xffc68a, 6, 0.7, 1.3); K.light(-2.4, -1.2, 0.9, 0xffb469, 11, 1.0, 1.2); K.light(0.4, 1.6, 2.6, 0xffd9b0, 15, 1.2, 1.1); K.light(0.2, 5.2, 7.4, 0xffe0c0, 15, 1.0, 0.9);
  for (const [x, y, s] of [[-9.6, 3.6, 0.92], [10.4, 2.2, 0.9], [7.6, -4.3, 0.62], [-7.8, -4.9, 0.6], [12.6, -6.4, 0.8]]) K.plant('kachnar', x, y, s);
}

// ---- jugnu -----------------------------------------------------------------------------------------------------------------------
const GLOWING = { golden: 0.16, sunset: 0.75, dusk: 1, night: 1, aurora: 1 };
/** Fireflies over a round of ground (scene space): one draw; they wander, and each keeps its own slow time of glowing. */
export function createJugnu({ at, r = 12, n = 90, high = 2.6, seed = 7 }) {
  const pos = new Float32Array(n * 3), own = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = i * 2.39996, q = r * Math.sqrt((i + 0.5) / n); pos.set([at[0] + Math.cos(a) * q, at[1] + 0.35 + high * hash3(i, 1, seed) ** 1.6, at[2] + Math.sin(a) * q], i * 3); own.set([hash3(i, 2, seed), hash3(i, 3, seed), hash3(i, 4, seed), hash3(i, 5, seed)], i * 4); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aOwn', new THREE.BufferAttribute(own, 4)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(at[0], at[1] + 1.5, at[2]), r + 3);
  const u = { uT: { value: 0 }, uOn: { value: 0 }, uPx: { value: 900 } };
  const mat = new THREE.ShaderMaterial({ name: 'braj-jugnu', uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aOwn; uniform float uT, uPx; varying float vG;
void main() { float t = uT * (0.10 + 0.10 * aOwn.x), k = 6.2832 * aOwn.y; vec3 p = position + vec3(1.5 * sin(t * 2.1 + k) + 0.5 * sin(t * 5.3 + k * 3.0), 0.45 * sin(t * 3.1 + k * 2.0), 1.5 * cos(t * 1.7 + k * 1.7) + 0.5 * cos(t * 4.7 + k));
  float b = sin(uT * (0.7 + 0.7 * aOwn.z) + k * 5.0); vG = smoothstep(0.1, 0.95, b); vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = clamp(uPx * (0.10 + 0.05 * aOwn.w) / max(0.4, -q.z), 4.0, uPx * 0.07) * step(0.004, vG); }`,
    fragmentShader: `uniform float uOn; varying float vG; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; float core = exp(-d * 26.0), halo = exp(-d * 5.0) * (1.0 - d); gl_FragColor = vec4((vec3(1.6, 1.4, 0.55) * core * 5.0 + vec3(0.95, 0.86, 0.22) * halo * 0.55) * vG * uOn, 1.0); }` });
  const mesh = new THREE.Points(geo, mat); mesh.name = 'braj-jugnu'; mesh.renderOrder = 8; mesh.visible = false; Object.assign(mesh.userData, { noSpeckCull: true, skipPlanarRefl: true }); let lit = 0, warm = false;
  return {
    mesh, uniforms: u, update(dt, t, eye, viewer) { u.uT.value = t; const far = eye ? eye.distanceTo(geo.boundingSphere.center) > 70 : false; mesh.visible = warm || (lit > 0.02 && !far); if (mesh.visible && viewer?.camera) u.uPx.value = (viewer.renderer?.domElement?.height || 900) / (2 * Math.tan((viewer.camera.fov * Math.PI) / 360)); },
    updateLighting(grade, rain = 0) { lit = u.uOn.value = (GLOWING[grade] || 0) * (1 - Math.min(1, rain || 0)); }, setPrewarmVisible(on) { warm = on; mesh.visible = on || mesh.visible; }, dispose() { geo.dispose(); mat.dispose(); mesh.removeFromParent(); },
  };
}

// ---- pushpa ----------------------------------------------------------------------------------------------------------------------
/** Petals let go by the arch, falling slowly about the two (scene space): one draw; every petal rocks and turns on its own way down. */
export function createPushpa({ at, r = 3.2, n = 130, high = 4.4, seed = 11 }) {
  const P = [], I = [], W = 4, H = 5; // one petal: a small cupped leaf, narrow where it was held
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const v = j / H, u = (i / W) * 2 - 1, w = 0.5 * Math.sin(Math.PI * (0.10 + 0.78 * v)) ** 0.8 * (1 - 0.10 * (j === H ? 1 - Math.abs(u) : 0)); P.push(u * w, 0.34 * u * u * w + 0.30 * (v - 0.5) ** 2, v - 0.5); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + W + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
  const u = { uPT: { value: 0 }, uPH: { value: high } }, mat = new THREE.MeshStandardMaterial({ name: 'braj-pushpa', roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform float uPT, uPH; vec4 aOwn;
mat3 pTurn(vec3 a, float t) { float s = sin(t), c = cos(t), o = 1.0 - c; return mat3(o * a.x * a.x + c, o * a.x * a.y + a.z * s, o * a.z * a.x - a.y * s, o * a.x * a.y - a.z * s, o * a.y * a.y + c, o * a.y * a.z + a.x * s, o * a.z * a.x + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c); }
mat3 pMat() { float k = 6.2832 * aOwn.y, t = uPT; return pTurn(vec3(0.0, 1.0, 0.0), k + t * (0.5 + aOwn.z)) * pTurn(normalize(vec3(cos(k), 0.25, sin(k))), 0.9 * sin(t * (1.3 + aOwn.x) + k * 3.0) + t * 0.7 * step(0.6, aOwn.w)); }`)
      .replace('#include <beginnormal_vertex>', `aOwn = fract(sin(float(gl_InstanceID + 1) * vec4(12.9898, 78.233, 37.719, 4.581)) * 4375.85453);
#include <beginnormal_vertex>
objectNormal = pMat() * objectNormal;`)
      .replace('#include <begin_vertex>', `float pk = 6.2832 * aOwn.y, ph = fract(aOwn.x - uPT * (0.30 + 0.16 * aOwn.z) / uPH);
vec3 transformed = pMat() * position * (0.036 + 0.026 * aOwn.w) * smoothstep(0.0, 0.03, ph) * (1.0 - smoothstep(0.94, 1.0, ph));
transformed += vec3(0.30 * sin(uPT * 0.9 + pk) + 0.12 * sin(uPT * 2.3 + pk * 2.0), uPH * ph + 0.05 * sin(uPT * 2.6 + pk), 0.30 * cos(uPT * 0.8 + pk * 1.7) + 0.10 * cos(uPT * 2.1 + pk));`);
  }; mat.customProgramCacheKey = () => 'braj-pushpa2';
  const mesh = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), TINT = [ROSE, BLUSH, BLUSH, IVORY, SAFFRON, ROSE], tone = new THREE.Color(); mesh.name = 'braj-pushpa';
  for (let i = 0; i < n; i++) { const a = i * 2.39996, q = r * Math.sqrt((i + 0.5) / n), c = TINT[i % TINT.length], k = 0.9 + 0.2 * hash3(i, 6, seed); mesh.setMatrixAt(i, M.makeTranslation(at[0] + Math.cos(a) * q, at[1], at[2] + Math.sin(a) * q)); mesh.setColorAt(i, tone.setRGB(c[0] * k, c[1] * k, c[2] * k)); }
  const ball = mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(at[0], at[1] + high / 2, at[2]), Math.hypot(r + 0.7, high / 2)); mesh.castShadow = false; mesh.receiveShadow = true; Object.assign(mesh.userData, { noSpeckCull: true, skipPlanarRefl: true }); let warm = false, wet = false;
  return {
    mesh, uniforms: u, update(dt, t, eye) { u.uPT.value = t; mesh.visible = warm || (!wet && !(eye && eye.distanceTo(ball.center) > 45)); },
    updateLighting(grade, rain = 0) { wet = (rain || 0) > 0.4; }, setPrewarmVisible(on) { warm = on; mesh.visible = on || mesh.visible; }, dispose() { geo.dispose(); mat.dispose(); mesh.dispose(); mesh.removeFromParent(); },
  };
}
