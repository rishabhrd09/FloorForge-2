// Shri Radha and Kishor Krishna as they stand at Krishna Gyan: the wardrobe that is theirs alone.
//   Radha: a wide lehenga of peacock silk, blouse of coral with gold sprigs, a gauze odhani with a scalloped gold edge,
//     long wavy hair with a plait of roses over the shoulder, maang-tikka of flowers, nath with its fine chain, jhumkas.
//   Krishna: a saffron pagri wound in soft folds, strings of pearl across it, a cluster of flowers and the mor-pankh at its
//     side, long curls to the shoulder, flower earrings, pearl choker, pitambar.
// Geometry only, laid on the figure under construction with the tailor's kit `K` of ./vrindavan-figures.js (sheet, band,
// Surf ...); the weave of the cloth is ./vrindavan-silk.js.
const TAU = Math.PI * 2;
const G = (d, s) => Math.exp(-((d / s) ** 2));
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const frame = (n) => { const u = unit(Math.abs(n[1]) > 0.9 ? cross([1, 0, 0], n) : cross([0, 1, 0], n)); return [u, cross(n, u)]; };

/** A real little flower: petals in whorls about `n`, each cupped and lighter at its rim; a boss of stamens. */
export function petals(m, K, p, n, r, col, skin, { whorls = 3, count = 6, heart = null, open = 1, turn = 0 } = {}) {
  const { LAYER, layerCode } = K, nn = unit(n), [u, w] = frame(nn), code = layerCode(LAYER.matte), v0 = m.nv;
  for (let k = 0; k < whorls; k++) {
    const t = whorls > 1 ? k / (whorls - 1) : 0, c = Math.max(3, count - k), len = r * (1 - 0.42 * t), lift = (0.25 + 1.05 * t) * open, wide = (len * 2.35) / c * (1.2 + 0.3 * t);
    for (let i = 0; i < c; i++) {
      const a = (i / c) * TAU + k * 0.55 + turn, d = [0, 1, 2].map((e) => u[e] * Math.cos(a) + w[e] * Math.sin(a)), s = [0, 1, 2].map((e) => -u[e] * Math.sin(a) + w[e] * Math.cos(a)), ids = [];
      for (let j = 0; j <= 3; j++) for (let q = -1; q <= 1; q++) {
        const y = j / 3, out = len * Math.sin(Math.min(1.35, y * 1.35)) * Math.cos(lift * 0.62), up = r * (0.10 + 0.12 * k) + len * y * Math.sin(lift) * 0.75 - len * 0.22 * y * y * (1 - t), ww = wide * Math.sin(Math.PI * Math.min(0.93, 0.16 + 0.72 * y)) * 0.5, cup = q ? ww * 0.5 : 0;
        const x = [0, 1, 2].map((e) => p[e] + d[e] * out + s[e] * q * ww + nn[e] * (up + cup)), no = unit([0, 1, 2].map((e) => nn[e] * (1 - 0.45 * t) + d[e] * (0.15 - 0.5 * t) - s[e] * q * 0.45)), sh = 0.66 + 0.34 * y + (q ? 0.05 : -0.04);
        ids.push(m.vert(x[0], x[1], x[2], no[0], no[1], no[2], [Math.min(0.88, col[0] * sh), Math.min(0.88, col[1] * sh), Math.min(0.88, col[2] * sh)], code, skin));
      }
      for (let j = 0; j < 3; j++) for (let q = 0; q < 2; q++) { const b = j * 3 + q; m.quad(ids[b], ids[b + 1], ids[b + 4], ids[b + 3]); }
    }
  }
  if (heart) m.ellipsoid(add(p, nn, r * (0.24 + 0.12 * whorls)), [r * 0.2, r * 0.2, r * 0.2], 6, 4, heart, LAYER.matte, skin);
  (m.blooms ||= []).push([v0, m.nv]);
}
/** A leaf lying at `p`, pointing along `d`, facing `n`. */
export function leaf(m, K, p, d, n, len, col, skin) {
  const { LAYER, layerCode } = K, dd = unit(d), s = unit(cross(n, dd)), nn = unit(n), code = layerCode(LAYER.matte), ids = [];
  for (let j = 0; j <= 4; j++) for (let q = -1; q <= 1; q++) { const y = j / 4, w = len * 0.26 * Math.sin(Math.PI * Math.min(0.98, 0.06 + y * 0.94)) ** 0.8, x = [0, 1, 2].map((e) => p[e] + dd[e] * len * y + s[e] * q * w + nn[e] * (len * 0.12 * Math.sin(y * 2.6) + Math.abs(q) * w * 0.3)), no = unit([0, 1, 2].map((e) => nn[e] - s[e] * q * 0.3)), k = 0.8 + 0.2 * y - (q ? 0 : 0.12); ids.push(m.vert(x[0], x[1], x[2], no[0], no[1], no[2], col.map((c) => c * k), code, skin)); }
  for (let j = 0; j < 4; j++) for (let q = 0; q < 2; q++) { const b = j * 3 + q; m.quad(ids[b], ids[b + 1], ids[b + 4], ids[b + 3]); }
}
/** A string of pearls through the points of `c`. */
export function pearls(m, K, c, r, skin, { col = K.PEARL, every = 1, gold = 0, layer = K.LAYER.gloss } = {}) {
  let acc = 0, k = 0; const step = r * 2.02 * every;
  for (let i = 1; i < c.length; i++) {
    const a = c[i - 1], b = c[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let d = step - acc;
    while (d <= l) { const t = d / l, p = [0, 1, 2].map((e) => a[e] + (b[e] - a[e]) * t), au = gold && k % gold === 0; m.ellipsoid(p, [r, r, r], r < 0.002 ? 5 : 6, r < 0.002 ? 3 : 4, au ? K.GOLD : col, au ? K.LAYER.metal : layer, typeof skin === 'function' ? skin(p) : skin); k++; d += step; }
    acc = l - (d - step);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// hair
// ---------------------------------------------------------------------------------------------------------------------
/** One soft wavy lock: strands lying side by side, swinging together from side to side as they fall, drawn to a point. */
export function lock(m, K, path, { amp = 0.007, width = 0.016, waves = 2.2, strands = 5, n = 34, phase = 0, swing = 0.6, seed = 1, skin, centre = [0, -0.02] }) {
  const { LAYER, layerCode, smooth, clamp01, spline } = K, c = spline(path, n), d0 = m.nv; let len = 0; for (let i = 1; i <= n; i++) len += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1], c[i][2] - c[i - 1][2]);
  for (let s = 0; s < strands; s++) {
    const f = strands > 1 ? s / (strands - 1) - 0.5 : 0, h = (((s * 7 + seed * 3) % 11) / 11), end = 1 - 0.07 * h, u0 = Math.round((((s * 0.37 + seed * 0.13) % 1) + 1) % 1 * 56000); let prev = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, fi = t * end * n, i0 = Math.min(n - 1, Math.floor(fi)), e0 = fi - i0, o = [0, 1, 2].map((e) => c[i0][e] + (c[i0 + 1][e] - c[i0][e]) * e0), T = unit([0, 1, 2].map((e) => c[Math.min(n, i0 + 1)][e] - c[Math.max(0, i0 - 1)][e]));
      let out = [o[0] - centre[0], 0, o[2] - centre[1]]; const d = out[0] * T[0] + out[2] * T[2]; out = unit([out[0] - T[0] * d, -T[1] * d, out[2] - T[2] * d]); const side = cross(T, out);
      const a = phase + t * waves * TAU + (h - 0.5) * 0.7, A = amp * smooth(0.05, 0.4, t) * (1 - 0.25 * t), gather = 1 - 0.9 * smooth(0.35, 1, t), lat = f * width * gather * (0.8 + 0.2 * Math.cos(a)) + Math.sin(a) * A, up = 0.004 * (0.5 - Math.abs(f)) * gather * 2 + Math.cos(a) * A * 0.45 + 0.0012 * (s % 2);
      const w = (width / strands) * 2.7 * (0.8 + 0.4 * h) * (0.6 + 0.4 * gather) * smooth(-0.1, 0.1, t) * Math.sqrt(Math.max(0, 1 - t ** 4)) + 0.0003, ids = [];
      for (let e = -1; e <= 1; e++) {
        const X = [0, 1, 2].map((j) => o[j] + side[j] * (lat + e * w * 0.5) + out[j] * (up + (e ? -w * 0.12 : w * 0.08))), N = unit([0, 1, 2].map((j) => out[j] + side[j] * (e * 0.45 + f * 1.1) - T[j] * Math.sin(a) * 0.12)), id = m.vert(X[0], X[1], X[2], N[0], N[1], N[2], [0, 0, 0], layerCode(LAYER.hair, swing * smooth(0.15, 1, t)), skin(X, t));
        m.mask[id * 4] = 0; m.mask[id * 4 + 1] = Math.round(8 + t * 40); m.mask[id * 4 + 2] = 16; m.uv[id * 2] = Math.min(65535, u0 + Math.round((e + 1) * 0.5 * w * 380000)); m.uv[id * 2 + 1] = Math.round(clamp01(t * len * 2.2) * 65535); ids.push(id);
      }
      if (prev) for (let e = 0; e < 2; e++) { m.tri(prev[e], prev[e + 1], ids[e + 1]); m.tri(prev[e], ids[e + 1], ids[e]); }
      prev = ids;
    }
  }
  return { v0: d0, v1: m.nv };
}
const headThenShoulder = (K) => (p) => { const { B, smooth } = K, h = smooth(1.47, 1.585, p[1]); return h > 0.985 ? B.HEAD : h < 0.015 ? [B.NECK, 0.35, B.SPINE2, 0.65] : [B.HEAD, h, B.NECK, (1 - h) * 0.45, B.SPINE2, (1 - h) * 0.55]; };

const pushOut = (over, pts, from, off) => { for (let i = from; i < pts.length; i++) { const q = over.snap(pts[i], off), h = (pts[i][0] - q.p[0]) * q.n[0] + (pts[i][1] - q.p[1]) * q.n[1] + (pts[i][2] - q.p[2]) * q.n[2]; if (h < 0) pts[i] = q.p; } return pts; };
/** Krishna's: over the groomed waves, longer locks that lie on the shoulders, and one before each ear to frame the face. */
function kishorCurls(m, K, H, over) {
  const { lerp, smooth, mulberry32 } = K, rnd = mulberry32(4242), sk = headThenShoulder(K), R = (y, az, s) => (H.radial(Math.max(1.6, y), s * az, 0, -0.035) ?? 0.085), at = (s, y, az, r) => [s * Math.sin(az) * r, y, -0.035 - Math.cos(az) * r * 1.02];
  for (const s of [-1, 1]) {
    for (const [n, a0, a1, y1, o] of [[8, 1.66, 3.12, 1.405, 0.004], [6, 1.62, 2.9, 1.435, 0.013]]) for (let k = 0; k < n; k++) {
      const a = lerp(a0, a1, (k + 0.5 + 0.3 * (rnd() - 0.5)) / n), side = smooth(2.3, 1.6, a), back = smooth(1.9, 2.9, a), ye = y1 + 0.025 * (rnd() - 0.5) - 0.05 * back, a2 = a - 0.34 * side;
      const pts = pushOut(over, [at(s, 1.742, a, R(1.735, a, s) - 0.002), at(s, 1.688, a, R(1.688, a, s) + 0.0095 + o * 0.5), at(s, 1.63, a - 0.02, Math.max(0.088, R(1.63, a, s) + 0.012) + o), at(s, 1.565, lerp(a, a2, 0.5), 0.098 + o), at(s, 1.50, a2, 0.112 + o + 0.012 * side), at(s, ye, a2 - 0.05, 0.130 + o + 0.018 * side)], 3, 0.012);
      lock(m, K, pts, { amp: 0.0075, width: 0.026 + 0.006 * rnd(), waves: 2.6 + 0.4 * rnd(), strands: 7, phase: a * 2.2 + o * 90 + (s > 0 ? 0 : Math.PI), seed: k + Math.round(o * 1000) + (s > 0 ? 50 : 0), skin: sk, swing: 0.5 });
    }
    for (const [a, ye, w, st] of [[1.09, 1.565, 0.0085, 4], [1.18, 1.515, 0.0125, 5]]) lock(m, K, pushOut(over, [at(s, 1.742, a, R(1.735, a, s) - 0.002), at(s, 1.69, a + 0.03, R(1.69, a, s) + 0.0085), at(s, 1.64, a + 0.08, R(1.64, a + 0.08, s) + 0.006), at(s, lerp(1.60, ye, 0.4), a + 0.09, 0.080), at(s, ye, a + 0.02, 0.087)], 4, 0.012), { amp: 0.0058, width: w, waves: 2.3, strands: st, n: 32, phase: a * 7 + (s > 0 ? 0.6 : 3.4), seed: Math.round(a * 30), skin: sk, swing: 0.35 });
  }
}

/** Radha's: a fine tendril and a soft lock beside each cheek, fuller ones falling behind the ear to the shoulder. */
function radhaWaves(m, K, H, over) {
  const { lerp } = K, sk = headThenShoulder(K), R = (y, a) => (H.radial(y, a, 0, -0.035) ?? 0.082);
  for (const s of [-1, 1]) {
    const at = (y, a, r) => [s * Math.sin(a) * r, y, -0.035 - Math.cos(a) * r];
    for (const [a, y, ye, amp, w, wv, out, st] of [[1.05, 1.716, 1.572, 0.0048, 0.0046, 2.1, 0.001, 3], [1.15, 1.708, 1.505, 0.0062, 0.0092, 2.5, 0.006, 4], [1.70, 1.655, 1.445, 0.0078, 0.0190, 2.5, 0.014, 6], [1.95, 1.650, 1.435, 0.0078, 0.0200, 2.4, 0.012, 6], [2.25, 1.645, 1.43, 0.0078, 0.0210, 2.4, 0.010, 6]]) {
      if (s < 0 && a > 2) continue;      // (on her left the hair is gathered into the plait)
      const back = a > 1.5, pts = pushOut(over, [at(y, a - 0.06, R(y, s * a) - 0.002), at(1.676, a, R(1.676, s * a) + (back ? 0.004 : 0.0075)), at(1.622, a + 0.04, R(1.622, s * (a + 0.04)) + (back ? 0.010 : 0.004)), at(lerp(1.60, ye, 0.42), a + (back ? -0.05 : 0.03), 0.078 + out), at(ye, a - (back ? 0.42 : 0.05), 0.086 + out * 1.9)], 3, 0.012);
      lock(m, K, pts, { amp, width: w, waves: wv, strands: st, n: 36, phase: 1.2 + a * 4 + (s > 0 ? 1.7 : 4.8), seed: Math.round(a * 40) + (s > 0 ? 9 : 0), skin: sk, swing: 0.4 });
    }
  }
}

/** The long plait over the left shoulder, roses and jasmine wound into it. */
function sidePlait(m, K, S) {
  const { B, LAYER, FLOWERS, GOLD, PEARL, RUBY, lerp, smooth, spline } = K, n = 132, x = -1;
  const raw = [[x * 0.026, 1.606, 0.058], [x * 0.064, 1.560, 0.050], [x * 0.092, 1.515, 0.010], [x * 0.098, 1.45, -0.075], [x * 0.094, 1.34, -0.14], [x * 0.09, 1.22, -0.15], [x * 0.092, 1.10, -0.15], [x * 0.094, 0.985, -0.155]];
  let c = spline(raw, n); const lies = (p) => p[1] < 1.53 && p[1] > 0.9, off = 0.0165;
  for (let k = 0; k < 40; k++) c = c.map((p, i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(n, i + 1)], q = [0, 1, 2].map((e) => 0.25 * a[e] + 0.5 * p[e] + 0.25 * b[e]); if (!lies(q)) return i === 0 || i === n ? p : q; const s = S.snap(q, off), h = (q[0] - s.p[0]) * s.n[0] + (q[1] - s.p[1]) * s.n[1] + (q[2] - s.p[2]) * s.n[2]; return h < 0 || k > 36 ? s.p : q; });
  for (let k = 0; k < 14; k++) c = c.map((p, i) => (i === 0 || i === n ? p : [0, 1, 2].map((e) => 0.25 * c[i - 1][e] + 0.5 * p[e] + 0.25 * c[i + 1][e])));
  const sk = (t, p) => { const h = smooth(1.5, 1.6, p[1]), lo = smooth(1.24, 1.0, p[1]); return h > 0.98 ? B.HEAD : h > 0.02 ? [B.HEAD, h, B.SPINE2, 1 - h] : [B.SPINE2, 1 - lo, B.SPINE, lo]; };
  const strands = [[], [], []], T = c.map((p, i) => unit([0, 1, 2].map((e) => c[Math.min(n, i + 1)][e] - c[Math.max(0, i - 1)][e]))), Nn = c.map((p, i) => { const s = lies(p) ? S.snap(p, 0).n : unit([p[0], 0, p[2] + 0.02]), t = T[i], d = s[0] * t[0] + s[1] * t[1] + s[2] * t[2]; return unit([0, 1, 2].map((e) => s[e] - t[e] * d)); });
  for (let e = 0; e < 16; e++) for (let i = 1; i < n; i++) Nn[i] = unit([0, 1, 2].map((j) => Nn[i - 1][j] + 2 * Nn[i][j] + Nn[i + 1][j]));
  // a true plait: three strands that pass over and under each other
  const W = (t) => 0.0112 * (1 - 0.42 * t) * (0.75 + 0.25 * smooth(0, 0.12, t));
  for (let i = 0; i <= n; i++) { const t = i / n, s = cross(T[i], Nn[i]); for (let k = 0; k < 3; k++) { const a = t * 9.5 * TAU + (k * TAU) / 3, u = Math.sin(a) * W(t), v = Math.sin(a * 2) * W(t) * 0.42; strands[k].push([0, 1, 2].map((e) => c[i][e] + s[e] * u + Nn[i][e] * v)); } }
  const d0 = m.nv, NS = 9; for (let k = 0; k < 3; k++) { const v0 = m.nv; m.tube(strands[k], (t) => W(t) * 0.80, NS, [0, 0, 0], LAYER.hair, sk, { flat: 0.82, sway: (t) => smooth(0.25, 1, t) * 0.22 }); for (let i = v0; i < m.nv; i++) { const j = i - v0, r = Math.floor(j / NS) / n, a = j % NS; m.mask[i * 4 + 1] = 24 + Math.round(34 * (0.5 + 0.5 * Math.cos((a / NS) * TAU * 2))); m.mask[i * 4 + 2] = 16; m.uv[i * 2] = 3000 + k * 16000 + Math.round(Math.abs(a - NS / 2) * 2600); m.uv[i * 2 + 1] = Math.round(r * 65535); } }
  // bands of gold, a rose at each, jasmine between
  const flowers = [0.16, 0.30, 0.44, 0.58, 0.72, 0.86];
  flowers.forEach((t, k) => { const i = Math.round(t * n), p = c[i], N = Nn[i], w = W(t), s = cross(T[i], N), skn = sk(t, p); petals(m, K, add(add(p, N, w * 1.25), s, (k % 2 ? 1 : -1) * w * 0.35), add(N, s, (k % 2 ? 0.3 : -0.3)), 0.0165 - 0.0035 * t, FLOWERS.rose, skn, { whorls: 4, count: 7, turn: k }); leaf(m, K, add(p, N, w * 0.9), add(s, T[i], 0.5), N, 0.019, FLOWERS.leaf, skn); leaf(m, K, add(p, N, w * 0.9), add([-s[0], -s[1], -s[2]], T[i], 0.4), N, 0.017, FLOWERS.leaf, skn); });
  for (let k = 0; k < 11; k++) { const t = 0.10 + k * 0.078, i = Math.round(t * n), p = c[i], N = Nn[i], w = W(t), s = cross(T[i], N), q = k % 2 ? 1 : -1; petals(m, K, add(add(p, N, w * 0.85), s, q * w * 0.95), add(N, s, q * 0.6), 0.0072, FLOWERS.jasmine, sk(t, p), { whorls: 1, count: 5, heart: FLOWERS.yellow, turn: k }); }
  const e = c[n]; m.ellipsoid([e[0], e[1] - 0.006, e[2]], [0.011, 0.014, 0.011], 10, 7, GOLD, LAYER.metal, B.SPINE);
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU, r = 0.0065; m.tube([[e[0] + Math.cos(a) * r, e[1] - 0.014, e[2] + Math.sin(a) * r], [e[0] + Math.cos(a) * r * 1.6, e[1] - 0.045, e[2] + Math.sin(a) * r * 1.6], [e[0] + Math.cos(a) * r * 1.7, e[1] - 0.078, e[2] + Math.sin(a) * r * 1.7]], 0.0024, 5, k % 2 ? RUBY : K.rgb('#d8506a'), LAYER.matte, B.SPINE, { sway: (t) => 0.25 + 0.3 * t }); m.ellipsoid([e[0] + Math.cos(a) * r * 1.7, e[1] - 0.081, e[2] + Math.sin(a) * r * 1.7], [0.0032, 0.004, 0.0032], 6, 4, PEARL, LAYER.gloss, B.SPINE); }
  return [d0, m.nv];
}

// ---------------------------------------------------------------------------------------------------------------------
// jewels
// ---------------------------------------------------------------------------------------------------------------------
function jhumka(m, K, mark, { flower = null, r = 0.0092 } = {}) {
  const { B, LAYER, GOLD, PEARL, RUBY, swing } = K;
  for (const s of [-1, 1]) {
    const x = s * (mark.ear[0] + 0.001), y = mark.ear[1] + 0.004, z = mark.ear[2] - 0.006;
    if (flower) petals(m, K, [x + s * 0.002, y - 0.001, z - 0.004], [s, 0.05, -0.55], 0.0125, flower, B.HEAD, { whorls: 2, count: 6, open: 0.55 });
    m.ellipsoid([x + s * (flower ? 0.0085 : 0.002), y - 0.001, z - (flower ? 0.007 : 0.003)], [0.0042, 0.0042, 0.0042], 9, 6, flower ? PEARL : GOLD, flower ? LAYER.gloss : LAYER.metal, B.HEAD);
    if (!flower) for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; m.ellipsoid([x + s * 0.002, y - 0.001 + Math.sin(a) * 0.0068, z - 0.003 + Math.cos(a) * 0.0068], [0.0019, 0.0019, 0.0019], 6, 4, k % 3 ? PEARL : RUBY, LAYER.gloss, B.HEAD); }
    const v0 = m.nv, c = [x + s * 0.0025, y - (flower ? 0.016 : 0.0115), z - 0.003];
    m.tube([[c[0], y - 0.007, c[2]], [c[0], c[1] - 0.001, c[2]]], 0.0013, 5, GOLD, LAYER.metal, B.HEAD);
    m.lathe([c[0], c[1], c[2]], [[0.0008, 0.0015], [r * 0.42, 0], [r * 0.5, -r * 0.22], [r * 0.8, -r * 0.5], [r * 0.98, -r * 0.9], [r * 1.04, -r * 1.12], [r * 0.9, -r * 1.08], [r * 0.6, -r * 0.5]], 18, GOLD, LAYER.metal, B.HEAD);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; m.ellipsoid([c[0] + Math.cos(a) * r * 1.0, c[1] - r * 1.32, c[2] + Math.sin(a) * r * 1.0], [0.0017, 0.0021, 0.0017], 6, 4, PEARL, LAYER.gloss, B.HEAD); }
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; m.ellipsoid([c[0] + Math.cos(a) * r * 0.86, c[1] - r * 0.62, c[2] + Math.sin(a) * r * 0.86], [0.0014, 0.0014, 0.0014], 5, 4, RUBY, LAYER.gloss, B.HEAD); }
    swing(m, v0, (px, py) => (y - py) * 11);
  }
}

/** The nath: a fine ring through the left wing of the nose, a pearl and a ruby on it, its chain lifted to the hair. */
function nath(m, K, head, mark) {
  const { B, LAYER, GOLD, PEARL, RUBY } = K, N = mark.nose, s = -1, R = 0.0066, F = new K.Surf(m, [head], (x, y, z) => y > 1.57 && y < 1.74 && z < -0.02 && x * s > 0.004);
  const w = F.snap([s * 0.0135, N[1] - 0.003, N[2] + 0.017], 0.0004), c = [w.p[0] + s * 0.0024, w.p[1] - R * 0.62, w.p[2] - 0.0042], q = unit([s * 0.62, 0, -0.78]), u = [0, 1, 0], v = unit(cross(q, u)), pt = (a) => [0, 1, 2].map((e) => c[e] + (u[e] * Math.cos(a) + v[e] * Math.sin(a)) * R);
  m.tube(Array.from({ length: 26 }, (_, i) => pt((i / 26) * TAU)), 0.00062, 6, GOLD, LAYER.metal, B.HEAD, { closed: true });
  for (const [a, r, col] of [[2.55, 0.0014, PEARL], [Math.PI, 0.0018, RUBY], [3.72, 0.0014, PEARL]]) m.ellipsoid(pt(a), [r, r, r], 8, 6, col, LAYER.gloss, B.HEAD);
  // the chain over the cheek to the hair above the ear, sagging a little
  const head2 = new K.Surf(m, [head], (x, y, z) => y > 1.55 && y < 1.76 && z < 0.0);
  const from = pt(-1.2 * s), to = [s * 0.074, 1.678, -0.088], ch = []; for (let i = 0; i <= 30; i++) { const t = i / 30, p = [0, 1, 2].map((e) => from[e] + (to[e] - from[e]) * t); p[1] -= 0.012 * Math.sin(Math.PI * t); const th = Math.atan2(p[0], -(p[2] + 0.035)), r = head2.radial(p[1], th, 0, -0.035); ch.push(t < 0.05 || r == null ? p : [Math.sin(th) * (r + 0.0016), p[1], -0.035 - Math.cos(th) * (r + 0.0016)]); }
  for (let k = 0; k < 2; k++) for (let i = 1; i < 30; i++) ch[i] = [0, 1, 2].map((e) => 0.25 * ch[i - 1][e] + 0.5 * ch[i][e] + 0.25 * ch[i + 1][e]);
  const v0 = m.nv; m.tube(ch, 0.00048, 5, GOLD, LAYER.metal, B.HEAD); for (let i = 3; i < 30; i += 3) m.ellipsoid(ch[i], [0.0011, 0.0011, 0.0011], 6, 4, i % 2 ? PEARL : GOLD, i % 2 ? LAYER.gloss : LAYER.metal, B.HEAD);
  F.ride(v0, m.nv);      // (it lies on the cheek and moves with it)
}

/** Flowers and pearls on the parting: strings along the hairline, a rose and jasmine at the brow, the drop on the forehead. */
function maangTikka(m, K, H) {
  const { B, LAYER, FLOWERS, GOLD, PEARL, RUBY, lerp, spline } = K, R = (y, a) => (H.radial(y, a, 0, -0.035) ?? 0.08), at = (y, a, o) => [Math.sin(a) * (R(y, a) + o), y, -0.035 - Math.cos(a) * (R(y, a) + o)];
  const brow = at(1.748, 0, 0.006);
  // along the parting, over the crown
  const line = [], T = H.radial.bind(H); for (let i = 0; i <= 20; i++) { const t = i / 20, z = lerp(brow[2] + 0.004, -0.004, t); let y = 1.83; while (y > 1.70 && !((T(y, z < -0.035 ? 0 : Math.PI, 0, -0.035) ?? -1) >= Math.abs(z + 0.035))) y -= 0.001; line.push([0, y + 0.0095, z]); }
  pearls(m, K, spline(line, 60), 0.0021, B.HEAD, { gold: 5 });
  // along the hairline to either side, two strings
  for (const s of [-1, 1]) for (const k of [0, 1]) { const p = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = s * lerp(0.03, 1.36, t), y = lerp(1.750 + 0.010 * k, 1.682 + 0.014 * k, t ** 1.35) + 0.0 - 0.006 * Math.sin(Math.PI * t) * (1 - k); p.push(at(y, a, lerp(0.0120, 0.0015, K.smooth(0.35, 1, t)) + 0.0015 * k)); } pearls(m, K, spline(p, 70), k ? 0.0015 : 0.0021, B.HEAD, { gold: k ? 4 : 6 }); }
  // the flowers
  const f = [[0, 0.004, 0.0175, FLOWERS.rose, 4], [-0.0185, 0.002, 0.0105, FLOWERS.jasmine, 2], [0.0185, 0.002, 0.0105, FLOWERS.jasmine, 2], [-0.0095, 0.0185, 0.0105, K.rgb('#f0a8b8'), 3], [0.0095, 0.0185, 0.0105, K.rgb('#f0a8b8'), 3]];
  for (const [x, y, r, col, w] of f) petals(m, K, [x, brow[1] + y, brow[2] - 0.006 + Math.abs(x) * 0.4 + Math.max(0, y) * 0.55], [x * 14, y * 16, -1], r, col, B.HEAD, { whorls: w, count: 7, heart: w < 3 ? FLOWERS.yellow : null });
  for (const s of [-1, 1]) leaf(m, K, [s * 0.02, brow[1] - 0.001, brow[2] + 0.004], [s, -0.35, 0.2], [0, 0.2, -1], 0.017, FLOWERS.leaf, B.HEAD);
  // the drop
  const v0 = m.nv, p = at(1.7265, 0, 0.0028); m.tube([[0, brow[1] - 0.012, brow[2] - 0.002], [0, 1.7355, p[2] + 0.0004]], 0.0009, 5, GOLD, LAYER.metal, B.HEAD);
  m.ellipsoid([0, 1.7285, p[2]], [0.0068, 0.0074, 0.0024], 14, 7, GOLD, LAYER.metal, B.HEAD); m.ellipsoid([0, 1.7288, p[2] - 0.0022], [0.0034, 0.0040, 0.0018], 10, 6, RUBY, LAYER.gloss, B.HEAD);
  for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU; m.ellipsoid([Math.sin(a) * 0.0072, 1.7285 + Math.cos(a) * 0.0078, p[2] - 0.0006], [0.0013, 0.0013, 0.0013], 5, 4, PEARL, LAYER.gloss, B.HEAD); }
  m.ellipsoid([0, 1.7170, p[2] - 0.0004], [0.0020, 0.0028, 0.0020], 7, 5, PEARL, LAYER.gloss, B.HEAD); return v0;
}

/** A collar of jewels close round the throat: `rows` strings and a run of drops in front. */
function choker(m, K, S, { y = 1.538, dip = 0.046, rows = 3, gem = K.RUBY, blue = false, off = 0.0045 } = {}) {
  const { B, LAYER, GOLD, PEARL, lerp } = K, N = 72, v0 = m.nv, at = (th, d, o) => { const yy = y - dip * (0.5 + 0.5 * Math.cos(th)) - d, r = Math.min(0.080, S.radial(yy, th, 0, -0.012) ?? 0.062); return [Math.sin(th) * (r + o), yy, -0.012 - Math.cos(th) * (r + o)]; };
  const smoothRing = (d, o) => { let c = Array.from({ length: N }, (_, i) => at((i / N) * TAU, d, o)); for (let e = 0; e < 3; e++) c = c.map((p, i) => [0, 1, 2].map((j) => 0.25 * c[(i + N - 1) % N][j] + 0.5 * p[j] + 0.25 * c[(i + 1) % N][j])); return [...c, c[0]]; };
  for (let k = 0; k < rows; k++) pearls(m, K, smoothRing(k * 0.0052, off), 0.0025, B.NECK, { gold: 7, col: blue && k === 1 ? K.rgb('#3f7fc4') : PEARL });
  const c = smoothRing(rows * 0.0052 + 0.0004, off - 0.0004); m.tube(c.slice(0, -1), 0.0014, 5, GOLD, LAYER.metal, B.NECK, { closed: true });
  for (let i = -7; i <= 7; i++) { const p = c[((i * 1.7 + N) % N + 0.5) | 0], d = 0.007 - 0.0022 * Math.abs(i) / 7; m.ellipsoid([p[0], p[1] - d * 0.75, p[2] - 0.0005], [d * 0.36, d * 0.62, d * 0.3], 8, 5, i % 2 ? PEARL : gem, LAYER.gloss, B.NECK); }
  const f = c[0]; m.ellipsoid([f[0], f[1] - 0.006, f[2] - 0.001], [0.0085, 0.0105, 0.0032], 14, 8, GOLD, LAYER.metal, B.NECK); m.ellipsoid([f[0], f[1] - 0.006, f[2] - 0.0038], [0.0046, 0.0060, 0.0024], 11, 7, gem, LAYER.gloss, B.NECK); m.ellipsoid([f[0], f[1] - 0.0205, f[2] - 0.001], [0.0028, 0.0042, 0.0028], 8, 6, PEARL, LAYER.gloss, B.NECK);
  // (it sits where neck and chest meet: it goes with both)
  for (let i = v0; i < m.nv; i++) { const b = i * 4; m.si[b] = B.NECK; m.si[b + 1] = B.SPINE2; m.si[b + 2] = m.si[b + 3] = 0; const w = K.smooth(1.47, 1.525, m.pos[i * 3 + 1]); m.sw[b] = Math.round(w * 255); m.sw[b + 1] = 255 - Math.round(w * 255); m.sw[b + 2] = m.sw[b + 3] = 0; }
}

// ---------------------------------------------------------------------------------------------------------------------
// Krishna's pagri
// ---------------------------------------------------------------------------------------------------------------------
function saffronPagri(m, K, H, { col, border } = {}) {
  const { B, LAYER, FLOWERS, GOLD, PEARL, RUBY, SAPPHIRE, sheet, band, spline, clamp, clamp01, lerp, smooth, morPankh, rgb } = K, cz = -0.03, N = 128;
  let R0 = Array.from({ length: N }, (_, i) => Math.max(0.074, H.radial(1.742, (i / N) * TAU, 0, cz) ?? 0.092)); for (let e = 0; e < 4; e++) R0 = R0.map((v, i) => (R0[(i + N - 1) % N] + 2 * v + R0[(i + 1) % N]) / 4);
  const base = (a) => R0[((Math.round((a / TAU) * N) % N) + N) % N], wrap = (a) => (a > Math.PI ? a - TAU : a);
  // one soft body of cloth: the rim lower at the back, fuller on his left; its folds climb round it and cross at the brow
  const shape = (a, v, lift = 0) => {
    const w = wrap(a), rim = 1.7290 + 0.014 * Math.cos(w) - 0.007 * Math.sin(w), h = 0.104 - 0.014 * Math.sin(w - 0.35) - 0.004 * Math.cos(w), t = clamp01(v);
    const roll = t * 5.6 + 1.25 * Math.sin(w - 0.55) + 0.3 * Math.sin(w * 2 + 1.1) + 9, f = roll - Math.floor(roll), bump = Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)), fine = 0.5 + 0.5 * Math.sin(roll * TAU * 3 + w * 2);
    const out = 0.0065 + 0.027 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.08)) ** 0.8, close = t > 0.55 ? Math.cos(((t - 0.55) / 0.45) * 1.5707) ** 0.62 : 1, r = (base(a) + out) * close + (0.0062 * bump + 0.0011 * fine) * (0.35 + 0.65 * close) + lift;
    const y = rim + h * (t < 0.55 ? t / 0.55 * 0.66 : 0.66 + 0.34 * Math.sin(((t - 0.55) / 0.45) * 1.5707)) + 0.0016 * bump;
    return [Math.sin(a) * Math.max(0.0004, r), y, cz + 0.004 * t - Math.cos(a) * Math.max(0.0004, r)];
  };
  sheet(m, N, 58, (u, v) => shape(u * TAU, v), { closed: true, col, axis: [0, 1.74, cz], skin: B.HEAD });
  // under its rim, a rolled edge
  m.tube(Array.from({ length: 64 }, (_, i) => { const p = shape((i / 64) * TAU, 0.0); return [p[0] * 0.965, p[1] + 0.001, cz + (p[2] - cz) * 0.965]; }), 0.0046, 8, col, LAYER.cloth, B.HEAD, { closed: true });
  // the last turn: a broad fold from low on his left, across the brow, up over his right, edged in gold
  const sash = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = lerp(-2.4, 2.5, t); sash.push(shape((a + TAU) % TAU, 0.10 + 0.50 * smooth(0.12, 0.92, t) - 0.10 * smooth(0.2, 0, t), 0.0045)); }
  const S2 = { v: [], snap: (p) => { const a = (Math.atan2(p[0], -(p[2] - cz)) + TAU) % TAU; return { p, n: unit([Math.sin(a), clamp((p[1] - 1.775) * 9, -0.2, 1), -Math.cos(a)]) }; } };
  band(m, S2, sash, { width: (t) => 0.030 + 0.006 * Math.sin(Math.PI * t), n: 72, nw: 12, folds: 3, depth: 0.0042, off: 0, col: (u) => (Math.abs(u - 0.5) > 0.43 ? border : col), free: () => true, out: (p) => S2.snap(p).n, skin: () => B.HEAD });
  // strings of pearl swung across the front
  for (const [a0, v0, a1, v1, sag, r, au] of [[-1.35, 0.52, 1.15, 0.16, 0.10, 0.0030, 0], [-1.30, 0.40, 1.05, 0.08, 0.07, 0.0022, 5]]) { const p = []; for (let i = 0; i <= 24; i++) { const t = i / 24; p.push(shape((lerp(a0, a1, t) + TAU) % TAU, lerp(v0, v1, t) - sag * Math.sin(Math.PI * t) * 0.6, 0.0085)); } pearls(m, K, spline(p, 110), r, B.HEAD, { gold: au }); }
  // the end of the cloth falls behind the shoulder
  band(m, H, [[0.03, 1.752, cz + 0.112], [0.044, 1.68, cz + 0.142], [0.052, 1.60, cz + 0.16], [0.056, 1.50, cz + 0.172], [0.055, 1.38, cz + 0.182]], { width: (t) => 0.034 + 0.05 * t, n: 26, nw: 12, folds: 4, depth: 0.0075, col, border: 0.04, free: () => true, out: () => [0, 0, 1], sway: (t) => t * 0.8, skin: (p) => { const w = smooth(1.5, 1.68, p[1]); return [B.HEAD, w, B.SPINE2, 1 - w]; } });
  // the jewel (sarpech) over the brow, set a little to his left where the feather stands
  const jp = shape((-0.20 + TAU) % TAU, 0.34, 0.011), jn = unit([Math.sin(-0.2), 0.12, -Math.cos(0.2)]), [ju] = frame(jn), put = (x, y, z) => [0, 1, 2].map((e) => jp[e] + ju[e] * x + (e === 1 ? y : 0) + jn[e] * z);
  m.ellipsoid(put(0, 0, 0), [0.0125, 0.0165, 0.0045], 16, 9, GOLD, LAYER.metal, B.HEAD); m.ellipsoid(put(0, 0, 0.0042), [0.0066, 0.0092, 0.0036], 12, 8, RUBY, LAYER.gloss, B.HEAD);
  for (let k = 0; k < 15; k++) { const a = (k / 15) * TAU; m.ellipsoid(put(Math.sin(a) * 0.0132, Math.cos(a) * 0.0172, 0.001), [0.0021, 0.0021, 0.0021], 6, 4, k % 5 ? PEARL : SAPPHIRE, LAYER.gloss, B.HEAD); }
  m.ellipsoid(put(0, -0.0225, 0.0015), [0.0031, 0.0048, 0.0031], 8, 6, PEARL, LAYER.gloss, B.HEAD);
  // the flowers on his left side (rose, lilac, champa, jasmine), and out of them the mor-pankh
  const cl = [[-0.72, 0.36, 0.0215, rgb('#e8839c'), 4], [-0.98, 0.52, 0.018, rgb('#b79ad8'), 3], [-0.50, 0.60, 0.0165, rgb('#f6c948'), 3], [-1.16, 0.30, 0.017, rgb('#f3ecdc'), 3], [-0.93, 0.18, 0.0145, rgb('#f0b24a'), 3], [-0.50, 0.20, 0.0125, rgb('#f4eee0'), 2], [-0.76, 0.72, 0.0135, rgb('#f2c2cf'), 3], [-1.28, 0.55, 0.012, rgb('#e8839c'), 2]];
  for (const [a, v, r, c, w] of cl) { const p = shape((a + TAU) % TAU, v, 0.0085), n = unit([Math.sin(a), (v - 0.3) * 0.9, -Math.cos(a)]); petals(m, K, p, n, r, c, B.HEAD, { whorls: w, count: 8, heart: w < 4 ? FLOWERS.yellow : null, turn: a * 3 }); }
  for (const [a, v, d] of [[-1.40, 0.42, [-0.5, 0.2, 0.7]], [-0.36, 0.42, [0.8, 0.5, 0]], [-0.95, 0.82, [-0.3, 0.9, 0.3]]]) { const p = shape((a + TAU) % TAU, v, 0.007); leaf(m, K, p, d, unit([Math.sin(a), 0.2, -Math.cos(a)]), 0.026, FLOWERS.leaf, B.HEAD); }
  const fp = shape((-0.62 + TAU) % TAU, 0.62, 0.004); morPankh(m, [fp[0], fp[1], fp[2] + 0.004], { len: 0.215, lean: -0.34, back: 0.14, wide: 1.12 }); morPankh(m, [fp[0] - 0.012, fp[1] - 0.004, fp[2] + 0.012], { len: 0.175, lean: -0.72, back: 0.24, wide: 1.0 });
}

// ---------------------------------------------------------------------------------------------------------------------
// Radha's lehenga and odhani
// ---------------------------------------------------------------------------------------------------------------------
/** The lehenga: gored silk that stands off the hip in one sweep and moves in long soft folds. uv: round it, and down it. */
export function lehenga(m, K, rad, { hem = 0.018, top = 1.045, flare = 0.2, gores = 14 } = {}) {
  const { P1, B, sheet, lerp, smooth, clamp01, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hung, legSkin, layerCode, LAYER } = K, nu = 224, nv = 46, s0 = m.nv, i0 = m.ni;
  // (the hip as one line: the mean of the body over a hand's breadth, below the waist never the hands beside it)
  const hip = (y, th) => { let a = 0; for (let k = -3; k <= 3; k++) a += Math.min(rad(clamp(y + k * 0.014, 0.88, top), th), 0.128 + 0.052 * smooth(top, 0.95, y)); return a / 7; };
  const r = sheet(m, nu, nv, (u, v) => {
    const th = (u - 0.5) * TAU, y = lerp(top, hem + 0.012 * smooth(0.9, 0.2, Math.abs(th)), v), t = clamp01((0.955 - y) / (0.955 - hem)), at = hip(y, th), gather = smooth(0, 0.12, v);
    const sweep = flare * (0.62 * t + 0.38 * t * t) + 0.016 * smooth(0.0, 0.25, t), g = th * gores;
    const amp = 0.0016 + 0.0195 * t ** 0.85, fold = amp * (0.62 * Math.cos(g + 0.5 * Math.sin(th * 3 + t)) + 0.24 * Math.cos(g * 2 + 1.1 - t * 1.4) + 0.3 * Math.sin(th * 5 + t * 1.6 + 0.6)) + 0.0016 * Math.cos(th * 42) * (1 - smooth(0.0, 0.3, t)) * gather;
    const q = at + 0.0125 + sweep + fold; return [Math.sin(th) * q, y - 0.004 * t * Math.cos(g), -0.01 - Math.cos(th) * q * (1 - 0.05 * t)];
  }, { col: P1, sway: (u, v) => 0.42 * smooth(0.3, 1, v), skin: (p) => { const s = hung(legSkin(p, 3.4), 0.42), w = smooth(1.02, 1.12, p[1]) * 0.55; return w > 0.01 ? [B.HIPS, 1 - w, B.SPINE, w] : s; } });
  for (let j = 0; j <= nv; j++) { const a = r.v0 + j * (nu + 1), b = a + nu; for (let i = 0; i <= nu; i++) { m.uv[(a + i) * 2] = Math.round((i / nu) * 65535); m.uv[(a + i) * 2 + 1] = Math.max(200, Math.round((j / nv) * 65535)); }
    for (let e = 0; e < 3; e++) { const n = (m.nrm[a * 3 + e] + m.nrm[b * 3 + e]) / 2; m.nrm[a * 3 + e] = m.nrm[b * 3 + e] = Math.round(n); } }      // (one skirt, not a cloth with an edge)
  return { v0: s0, v1: m.nv, i0, i1: m.ni };
}
/** A jewelled belt over it, with swags of pearl and a run of drops in front. */
function kati(m, K, rad, y = 1.036) {
  const { B, LAYER, GOLD, PEARL, RUBY, EMERALD, sheet, spline } = K, sk = y > 1.07 ? [B.HIPS, 0.45, B.SPINE, 0.55] : [B.HIPS, 0.72, B.SPINE, 0.28], R = (th) => rad(y, th) + 0.0165, on = (th, d, o) => { const r = rad(y - d, th) + o; return [Math.sin(th) * r, y - d, -0.01 - Math.cos(th) * r]; };
  sheet(m, 72, 4, (u, v) => { const th = u * TAU, r = R(th) + 0.0026 * Math.sin(v * Math.PI); return [Math.sin(th) * r, y + 0.010 - v * 0.020, -0.01 - Math.cos(th) * r]; }, { closed: true, col: GOLD, layer: LAYER.metal, skin: () => sk });
  for (const d of [-0.0105, 0.0105]) m.tube(Array.from({ length: 60 }, (_, i) => { const th = (i / 60) * TAU, r = R(th) + 0.0008; return [Math.sin(th) * r, y - d, -0.01 - Math.cos(th) * r]; }), 0.0016, 5, GOLD, LAYER.metal, sk, { closed: true });
  for (let i = 0; i < 34; i++) { const th = (i / 34) * TAU, p = on(th, 0, 0.0195); m.ellipsoid(p, [0.0034, 0.0034, 0.0026], 7, 5, i % 2 ? PEARL : i % 4 ? RUBY : EMERALD, LAYER.gloss, sk); }
  for (let k = -4; k <= 4; k++) { if (k < 4) { const a = k * 0.235, b = (k + 1) * 0.235, c = []; for (let i = 0; i <= 10; i++) { const t = i / 10; c.push(on(a + (b - a) * t, 0.013 + 0.024 * Math.sin(Math.PI * t), 0.0225)); } pearls(m, K, spline(c, 30), 0.0019, sk, {}); }
    const p = on(k * 0.235, 0.0155, 0.0225), big = k === 0 ? 1.5 : 1; m.ellipsoid([p[0], p[1] - 0.003 * big, p[2]], [0.0034 * big, 0.0056 * big, 0.0026 * big], 8, 6, k % 2 ? GOLD : RUBY, k % 2 ? LAYER.metal : LAYER.gloss, sk); m.ellipsoid([p[0], p[1] - 0.012 * big, p[2]], [0.0021, 0.0030, 0.0021], 7, 5, PEARL, LAYER.gloss, sk); }
}

/** Writes what the gauze's shader reads over a grid of cloth: metres from its edge and along it; metres across and down it; how it is gathered. */
function weaveGrid(m, v0, nu, nv, { top = 1, gather = () => 0 } = {}) {
  const P = m.pos, id = (i, j) => v0 + j * (nu + 1) + i, dist = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
  const S = [], T = []; for (let j = 0; j <= nv; j++) { S.push([0]); for (let i = 1; i <= nu; i++) S[j].push(S[j][i - 1] + dist(id(i, j), id(i - 1, j))); } for (let i = 0; i <= nu; i++) { T.push([0]); for (let j = 1; j <= nv; j++) T[i].push(T[i][j - 1] + dist(id(i, j), id(i, j - 1))); }
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = id(i, j), w = S[j][nu], dl = S[j][i], dr = w - dl, dt = top ? T[i][j] : 9, db = T[i][nv] - T[i][j], d = Math.min(dl, dr, dt, db);
    const along = d === dt || d === db ? Math.abs(dl - w / 2) + (d === db ? 1.0 : 0) : 0.4 + T[i][j];
    m.uv[v * 2] = Math.round(Math.min(1, d / 0.42) * 65535); m.uv[v * 2 + 1] = Math.round(Math.min(1, along / 4) * 65535);
    const o = v * 4; m.mask[o] = Math.round(Math.min(1, (0.85 + dl - w / 2) / 1.7) * 255); m.mask[o + 1] = Math.round(Math.min(1, T[i][j] / 1.7) * 255); m.mask[o + 2] = Math.round(Math.min(1, gather(i / nu, j / nv)) * 255);
  }
}

/**
 * The odhani as gauze, on a mesh of its own (it is drawn after the figure and seen through): over the head and down behind
 * the arms; and its end, drawn from the right hip across to the left shoulder. `veil`: the draped grid already in m.
 */
export function gauze(m, K, veil, on, { nu, nv }) {
  const { FigureMesh, band, smooth, P1 } = K, g = new FigureMesh(14000, 26000);
  for (let i = veil.v0; i < veil.v1; i++) { const a = g.nv++; for (const [k, s] of [['pos', 3], ['nrm', 3], ['uv', 2], ['mask', 4], ['si', 4], ['sw', 4]]) for (let e = 0; e < s; e++) g[k][a * s + e] = m[k][i * s + e]; }
  for (let t = veil.i0; t < veil.i1; t++) g.idx[g.ni++] = m.idx[t] - veil.v0;
  // (taken out of the figure itself)
  m.idx.copyWithin(veil.i0, veil.i1, m.ni); m.ni -= veil.i1 - veil.i0;
  weaveGrid(g, 0, nu, nv, { gather: (u, v) => 0.3 * smooth(0.5, 0.75, v) + 0.35 * smooth(0.12, 0.0, Math.min(u, 1 - u)) });
  // the end across the breast, broad at the waist and gathered on the shoulder
  const v1 = g.nv, n = 84, nw = 24, W = [[0, 0.05], [0.12, 0.10], [0.32, 0.21], [0.45, 0.2], [0.58, 0.13], [0.7, 0.10], [1, 0.15]], width = (t) => { let k = 1; while (k < W.length - 1 && t > W[k][0]) k++; const a = W[k - 1], b = W[k]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))); };
  band(g, on, [[0.118, 1.085, 0.075], [0.146, 1.092, 0.0], [0.104, 1.122, -0.10], [0.03, 1.215, -0.15], [-0.054, 1.32, -0.14], [-0.112, 1.418, -0.082], [-0.143, 1.462, 0.0], [-0.134, 1.42, 0.075], [-0.105, 1.28, 0.1], [-0.1, 1.1, 0.1]], { width, n, nw, folds: 6, depth: 0.0055, off: 0.0125, col: P1, rideOn: on });
  weaveGrid(g, v1, nw, n, { gather: (u, v) => 0.25 + 0.4 * smooth(0.4, 0.62, v) });
  return { ...g.build(), verts: g.nv };
}

/** One flower of the vaijayanti mala, strung facing outwards: five kinds in turn, tulsi between them. */
export const malaBloom = (K) => (m, p, k, col, kind) => {
  const n = unit([p[0] * 1.2, 0.12, p[2] + 0.02 - (p[1] < 1.04 ? 0.2 : 0)]), t = k * 1.7;
  if (kind === 'tulsi') { for (const q of [0, 1, 2]) { const a = t + q * 2.1; leaf(m, K, p, [Math.cos(a), Math.sin(a), 0], n, 0.022, K.FLOWERS.tulsi, 0); } return; }
  const big = kind === 'marigold' || kind === 'yellow'; petals(m, K, add(p, n, -0.004), n, kind === 'jasmine' ? 0.0165 : 0.0195, col, 0, { whorls: big ? 4 : 3, count: big ? 9 : 7, heart: kind === 'jasmine' ? K.FLOWERS.yellow : null, turn: t, open: big ? 0.8 : 1 });
};

// ---------------------------------------------------------------------------------------------------------------------
/** Slims what has been built: the waist drawn in, the upper body finer; arms and hands keep their place on the rig. */
export function slim(m, K, { waist = 0.12, chest = 0.05, arm = 0, end = m.nv } = {}) {
  const { smooth, armWeight } = K, P = m.pos, thin = arm;
  for (let i = 0; i < end; i++) { const y = P[i * 3 + 1]; if (y < 0.84 || y > 1.5) continue; const aw = armWeight(m, i), k = (waist * G(y - 1.12, 0.075) + chest * G(y - 1.27, 0.1)) * (1 - smooth(20, 150, aw)); P[i * 3] *= 1 - k; P[i * 3 + 2] = -0.005 + (P[i * 3 + 2] + 0.005) * (1 - k * 0.8);
    if (thin && y > 0.93) { const w = smooth(60, 230, aw) * smooth(0.93, 1.02, y) * smooth(1.47, 1.36, y) * thin, c = Math.sign(P[i * 3]) * 0.203; P[i * 3] = c + (P[i * 3] - c) * (1 - w); P[i * 3 + 2] = -0.014 + (P[i * 3 + 2] + 0.014) * (1 - w); } }
}

/** Everything of Radha's that is not cloth already laid by the saree's blouse. */
export function radhaAttire(m, K, { S, H, head, mark, rad, top, over }) {
  kati(m, K, rad, top - 0.010); maangTikka(m, K, H); nath(m, K, head, mark); jhumka(m, K, mark); choker(m, K, over, { rows: 2, gem: K.RUBY }); radhaWaves(m, K, H, over);
  return { plait: sidePlait(m, K, S) };
}
export function krishnaAttire(m, K, { H, mark, over, neck }) {
  saffronPagri(m, K, H, { col: K.IV, border: K.ZR }); kishorCurls(m, K, H, over); jhumka(m, K, mark, { flower: K.rgb('#f3ecdf'), r: 0.0082 }); choker(m, K, neck, { rows: 3, blue: true, gem: K.SAPPHIRE });
}
