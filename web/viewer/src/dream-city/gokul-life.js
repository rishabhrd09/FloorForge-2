// Dream Lake City — Gokul: the lived-in layer of Nand Bhavan and the hamlet. Braj folk wall painting (peacocks, cows
// and calves, lotus kalash, kalpavriksha), wall niches (aala) with lamps, rice-paste alpana borders on the lipai floors,
// little feet at the thresholds, rangoli; rooms filled the way real rooms fill (firewood, spice box, stools, brass and
// clay ware, chillies and onions, butter pots in rope slings, milk cans, a sleeping cat, the palna's canopy and
// hangings, toys on a shelf, the dholak and manjira, sickles, yokes, winnowing baskets); and the village's life: grain
// drying on a mat, a dung-cake stack, sparrows and parrots, the tulsi itself, banana clumps, a gourd vine on a bamboo
// machan. Sun shafts for every window that can catch the sun (K.shafts), soot for every lamp (K.sootAt).
// Plain geometry into the shared buckets (no new draws, no new materials). No deity figures; vegetarian; family-friendly.
import { lin, mulc, mixc, TAU, Frame } from './gokul-kit.js';
import { cellAt, cellUV } from './gokul-atlas.js';
import { vessel, diya, hangingString, sikka, rug, charpai } from './gokul-props.js';
import { buildDreamClump } from './veg-species.js';
import { DL } from './veg-atlas.js';

const C = {
  clay: lin('#a5583a'), clayDark: lin('#7a3f2a'), clayLight: lin('#c27a55'), brass: lin('#c99a42'), copper: lin('#b06a43'),
  wood: lin('#7a5234'), woodDark: lin('#4e3220'), woodLight: lin('#a07850'), bamboo: lin('#b8a06c'), rope: lin('#b59a6a'),
  husk: lin('#cdb37e'), lime: lin('#f1ece0'), red: lin('#b3242a'), green: lin('#2f7a4a'), yellow: lin('#e4b23a'), blue: lin('#2d5c9a'),
  iron: lin('#3a3633'), silver: lin('#d6d4cf'), dung: lin('#5e4a36'), dungLight: lin('#7d6a52'), cloth: lin('#e8dfcc'),
};
const UV = (name) => { const r = cellUV(name); return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; };

/** A painted panel on a wall: centre-bottom (u, v) on the wall face of frame F, inward normal (nu, nv). */
function art(K, F, u, v, w0, nu, nv, width, height, cell) {
  const n = F.d(nu, nv), r = F.d(-nv, nu);           // the viewer's right, facing the wall
  const c = F.p(u + nu * 0.014, v + nv * 0.014, w0);
  const P = (a, h) => [c[0] + r[0] * a, c[1] + r[1] * a, c[2] + h];
  K.decal.quad(P(-width / 2, 0), P(width / 2, 0), P(width / 2, height), P(-width / 2, height), [1, 1, 1], n, UV(cell));
}
/** A flat-headed wall niche (aala): a dark recess panel, lime jambs and lintel, a sill, a lamp and a small pot. */
function aala(K, F, u, v, w0, nu, nv, { lamp = true, pot = true, w = 0.34, h = 0.42 } = {}) {
  const n = F.d(nu, nv), r = F.d(-nv, nu);
  const c = F.p(u + nu * 0.012, v + nv * 0.012, w0);
  const P = (a, hh, out = 0) => [c[0] + r[0] * a + n[0] * out, c[1] + r[1] * a + n[1] * out, c[2] + hh];
  K.decal.quad(P(-w / 2, 0), P(w / 2, 0), P(w / 2, h), P(-w / 2, h), [1, 1, 1], n, UV('niche'));
  const lime = mixc(C.lime, lin('#d9ccb0'), 0.3);
  const G = { yaw: Math.atan2(n[1], n[0]) };
  K.plaster.box(P(0, -0.03, 0.05), [0.05, w / 2 + 0.07, 0.03], G.yaw, lime, { shade: 0.85 });           // sill
  K.plaster.box(P(0, h + 0.03, 0.03), [0.03, w / 2 + 0.07, 0.03], G.yaw, lime, { shade: 0.85 });        // lintel
  for (const s of [-1, 1]) K.plaster.box(P(s * (w / 2 + 0.035), h / 2, 0.02), [0.02, 0.035, h / 2 + 0.03], G.yaw, lime, { shade: 0.85 });
  if (lamp) { diya(K, P(-w * 0.18, 0.0, 0.06)); K.sootAt(P(-w * 0.18, 0.16, 0.0), 0.35); }
  if (pot) vessel(K, P(w * 0.2, 0.0, 0.06), 'lota', C.brass, 0.8);
}
/** Floor strip of a decal cell from p0 to p1 (plan), width wd, at height z. */
function floorStrip(K, p0, p1, wd, cell, rep = 0.9) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy * wd / 2, ny = ux * wd / 2;
  const segs = Math.max(1, Math.round(L / rep));
  for (let i = 0; i < segs; i++) {
    const a = [p0[0] + dx * i / segs, p0[1] + dy * i / segs, p0[2]], b = [p0[0] + dx * (i + 1) / segs, p0[1] + dy * (i + 1) / segs, p0[2]];
    K.decal.quad([a[0] - nx, a[1] - ny, a[2]], [b[0] - nx, b[1] - ny, b[2]], [b[0] + nx, b[1] + ny, b[2]], [a[0] + nx, a[1] + ny, a[2]], [1, 1, 1], [0, 0, 1], UV(cell));
  }
}
/** A square floor decal centred on p (plan), side s, yaw. */
function floorDecal(K, p, s, yaw, cell, col = [1, 1, 1]) {
  const c = Math.cos(yaw) * s / 2, sn = Math.sin(yaw) * s / 2;
  K.decal.quad([p[0] - c + sn, p[1] - sn - c, p[2]], [p[0] + c + sn, p[1] + sn - c, p[2]], [p[0] + c - sn, p[1] + sn + c, p[2]], [p[0] - c - sn, p[1] - sn + c, p[2]], col, [0, 0, 1], UV(cell));
}
/** A pile of split firewood (logs along local u), against a wall. */
function woodpile(K, G, L, W, layers) {
  for (let k = 0; k < layers; k++) {
    const n = Math.max(1, Math.round(W / 0.11) - k);
    for (let i = 0; i < n; i++) {
      const v = -W / 2 + (i + 0.5 + k * 0.5) * (W / (n + k * 0.5)), w = 0.055 + k * 0.095, j = Math.sin(i * 7.1 + k * 3.3);
      K.bark.beam(G.p(-L / 2 + j * 0.04, v, w), G.p(L / 2 + j * 0.05, v + j * 0.02, w + j * 0.01), 0.05, mixc(lin('#6b5a48'), lin('#9a8266'), 0.5 + 0.5 * j), 5, 0.05, true);
    }
  }
}
/** A wicker basket (open). */
function basket(K, p, r, h, fill = null) {
  K.timber.lathe(p[0], p[1], p[2], [[r * 0.7, 0], [r * 0.95, h * 0.3], [r, h]], 12, (t, a) => mulc(C.husk, 0.85 + 0.15 * Math.abs(Math.sin(a * 9 + t * 12))));
  if (fill) K.clay.cyl(p[0], p[1], p[2] + h * 0.8, p[2] + h * 0.82, r * 0.92, r * 0.92, 10, fill);
}
/** A soop: the winnowing tray of split bamboo, woven flat, its rim high at the back and running out at the open lip. */
function soop(K, G, u, v, w, tilt, grain = false) {
  const ct = Math.cos(tilt), st = Math.sin(tilt), P = (a, b, h) => G.p(u + a * ct - h * st, v + b, w + a * st + h * ct), D = (a, b, h) => G.d(a * ct - h * st, b, a * st + h * ct);
  const rim = [[0.25, -0.235, 0.012], [0.03, -0.205, 0.058], [-0.15, -0.17, 0.084], [-0.2, -0.115, 0.092], [-0.2, 0.115, 0.092], [-0.15, 0.17, 0.084], [0.03, 0.205, 0.058], [0.25, 0.235, 0.012]], cane = mulc(C.husk, 0.72), pale = mulc(C.husk, 1.02);
  for (let q = 0; q < 3; q++) for (let k = 0; k < 4; k++) {
    const e = (t) => { const a = rim[q], b = rim[q + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }, [x0, y0] = e(k / 4), [x1, y1] = e((k + 1) / 4); if (x0 - x1 < 1e-4) continue;
    for (let m = 0; m < 4; m++) { const a = -1 + m / 2, b = a + 0.5; K.timber.quad(P(x0, y0 * -a, 0.004), P(x0, y0 * -b, 0.004), P(x1, y1 * -b, 0.004), P(x1, y1 * -a, 0.004), (k + m) % 2 ? pale : mulc(pale, 0.84), D(0, 0, 1)); }
  }
  for (let q = 0; q < 7; q++) {
    const a = rim[q], b = rim[q + 1], out = D(-(a[0] + b[0]) / 2 + 0.05 > 0.2 ? -1 : 0, a[1] + b[1], 0), a0 = P(a[0], a[1], 0), b0 = P(b[0], b[1], 0), a1 = P(...a), b1 = P(...b), neg = [-out[0], -out[1], -out[2]];
    K.timber.quad(a0, b0, b1, a1, [cane, cane, pale, pale], out); K.timber.quad(a0, b0, b1, a1, [cane, cane, pale, pale], neg); K.timber.beam(a1, b1, 0.0075, cane, 5);
  }
  K.timber.beam(P(0.25, -0.235, 0.006), P(0.25, 0.235, 0.006), 0.006, cane, 5);
  if (grain) K.clay.blob(P(-0.05, 0.01, 0.006), [0.13, 0.11, 0.032], lin('#cf9a40'), { seg: 11, ring: 6, bump: (x, y, z) => 1 + 0.1 * Math.sin(x * 9 + y * 6) * Math.max(0, z) });
}
/** Wheat drying in the sun on a jute mat: spread a hand deep, raked into furrows, thin and scattered at its edges. */
function grainBed(K, F, hu, hv, rnd) {
  const jute = [lin('#a88d5c'), lin('#97794a')], n = Math.round(hu * 2 / 0.09), Q = (a0, b0, a1, b1, col) => K.cloth.quad(F.p(a0, b0, 0), F.p(a1, b0, 0), F.p(a1, b1, 0), F.p(a0, b1, 0), col, [0, 0, 1]);
  for (let i = 0; i < n; i++) { const a = -hu + (i / n) * hu * 2, b = a + hu * 2 / n; for (let k = 0; k < 6; k++) Q(a, -hv + k * hv / 3, b, -hv + (k + 1) * hv / 3, i < 1 || i > n - 2 ? lin('#8a3b28') : jute[(i + k) % 2]); }
  const nx = 44, ny = 14, X = (i) => (-1 + 2 * i / nx) * (hu - 0.07), Y = (k) => (-1 + 2 * k / ny) * (hv - 0.05), wob = (a, b) => Math.sin(a * 5.1 + b * 3.7) * 0.5 + Math.sin(a * 11.3 - b * 7.9 + 1.7) * 0.3;
  const H = (a, b) => { const e = Math.min(hu - 0.09 - Math.abs(a), hv - 0.07 - Math.abs(b)) + 0.045 * wob(a, b), t = Math.max(0, Math.min(1, e / 0.16)); return t <= 0 ? -0.004 : t * t * (3 - 2 * t) * (0.03 + 0.011 * Math.sin(a * 36 + Math.sin(b * 4) * 0.7) + 0.005 * wob(b * 2, a * 2)); };
  const N = (a, b) => { const d = 0.012, x = (H(a - d, b) - H(a + d, b)) / (2 * d), y = (H(a, b - d) - H(a, b + d)) / (2 * d), l = Math.hypot(x, y, 1), q = F.d(x / l, y / l, 1 / l); return q; };
  const g0 = lin('#e0b25a'), g1 = lin('#b98431'), col = (a, b) => mulc(mixc(g1, g0, Math.max(0, Math.min(1, H(a, b) / 0.042))), 0.9 + 0.2 * rnd());
  for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) {
    const a0 = X(i), a1 = X(i + 1), b0 = Y(k), b1 = Y(k + 1), hs = [H(a0, b0), H(a1, b0), H(a1, b1), H(a0, b1)]; if (Math.max(...hs) <= 0) continue;
    const s = 0.24, u0 = 0.14 + rnd() * (0.72 - s), v0 = 0.14 + rnd() * (0.72 - s), uvs = [cellAt('grain', u0, v0), cellAt('grain', u0 + s, v0), cellAt('grain', u0 + s, v0 + s), cellAt('grain', u0, v0 + s)];
    K.cloth.quadN(F.p(a0, b0, 0.003 + hs[0]), F.p(a1, b0, 0.003 + hs[1]), F.p(a1, b1, 0.003 + hs[2]), F.p(a0, b1, 0.003 + hs[3]), N(a0, b0), N(a1, b0), N(a1, b1), N(a0, b1), [col(a0, b0), col(a1, b0), col(a1, b1), col(a0, b1)], uvs);
  }
}
/** A low wooden stool (peedha / patla). */
function stool(K, G, u, v, yaw = 0, s = 1) {
  const S = G.sub(u, v, 0, yaw);
  K.timber.fbox(S, -0.2 * s, -0.14 * s, 0.07, 0.2 * s, 0.14 * s, 0.11, C.wood, { top: mixc(C.wood, C.woodLight, 0.4) });
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.timber.fbox(S, a * 0.16 * s - 0.025, b * 0.1 * s - 0.025, 0, a * 0.16 * s + 0.025, b * 0.1 * s + 0.025, 0.07, C.woodDark);
  K.decal.quad(S.p(-0.15 * s, -0.09 * s, 0.112), S.p(0.15 * s, -0.09 * s, 0.112), S.p(0.15 * s, 0.09 * s, 0.112), S.p(-0.15 * s, 0.09 * s, 0.112), [1, 1, 1], [0, 0, 1], UV('dots'));
}
/** A sack (bori) of grain, slumped. */
function sack(K, p, s, col) {
  K.cloth.blob([p[0], p[1], p[2] + 0.27 * s], [0.3 * s, 0.22 * s, 0.3 * s], col, { seg: 9, ring: 6, bump: (x, y, z) => (z < -0.6 ? 0.88 : 1 + 0.05 * Math.sin(x * 7 + y * 5)) });
  K.cloth.blob([p[0], p[1], p[2] + 0.56 * s], [0.12 * s, 0.1 * s, 0.07 * s], mulc(col, 0.9), { seg: 7, ring: 4 });
}
/** A sickle (hasiya) hung on a wall peg. */
function sickle(K, F, u, v, w, nu, nv) {
  const n = F.d(nu, nv), r = F.d(-nv, nu), c = F.p(u + nu * 0.04, v + nv * 0.04, w);
  K.timber.beam([c[0] - n[0] * 0.04, c[1] - n[1] * 0.04, c[2] + 0.02], [c[0] + n[0] * 0.03, c[1] + n[1] * 0.03, c[2] + 0.02], 0.01, C.woodDark, 4);
  K.timber.beam([c[0], c[1], c[2]], [c[0], c[1], c[2] - 0.22], 0.016, C.wood, 6);
  const pts = [];
  for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.55 + i * 0.12); pts.push([c[0] + r[0] * (0.13 + Math.cos(a) * 0.13), c[1] + r[1] * (0.13 + Math.cos(a) * 0.13), c[2] + 0.04 + Math.sin(a) * 0.15]); }
  K.brass.tube(pts, (t) => [0.018 * (1 - t * 0.7), 0.004], { seg: 4, rings: 8, col: C.iron, up: [n[0], n[1], 0] });
}
/** A yoke (juaa): a bowed beam with pegs, leaning on a wall. */
function yoke(K, a, b) {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + 0.06];
  K.timber.tube([a, m, b], 0.045, { seg: 6, rings: 6, col: C.wood });
  for (const t of [0.2, 0.38, 0.62, 0.8]) {
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + 0.05];
    K.timber.beam([p[0], p[1], p[2] - 0.2], [p[0], p[1], p[2] + 0.06], 0.014, C.woodDark, 5);
  }
}
/** A small sitting bird (sparrow / parrot) facing yaw. */
function bird(K, p, yaw, kind) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (u, w) => [p[0] + c * u, p[1] + s * u, p[2] + w];
  const body = kind === 'parrot' ? lin('#3f9a3a') : lin('#8a6a4a'), head = kind === 'parrot' ? lin('#4fb048') : lin('#6a4e36');
  const sc = kind === 'parrot' ? 1.5 : 1;
  K.clay.blob(P(0, 0.05 * sc), [0.05 * sc, 0.035 * sc, 0.035 * sc], body, { yaw, seg: 7, ring: 5 });
  K.clay.blob(P(0.045 * sc, 0.085 * sc), [0.025 * sc, 0.024 * sc, 0.025 * sc], head, { seg: 6, ring: 4 });
  K.clay.blob(P(0.07 * sc, 0.08 * sc), [0.012 * sc, 0.007 * sc, 0.007 * sc], kind === 'parrot' ? lin('#c0302a') : lin('#2a2420'), { yaw, seg: 5, ring: 3 });
  K.clay.beam(P(-0.04 * sc, 0.05 * sc), P(-0.11 * sc, 0.035 * sc), 0.012 * sc, body, 4, 0.004 * sc);
}
/** Banana clump: pseudo-stems and big torn leaves (wind-swayed). */
function banana(K, x, y, z, seed) {
  for (let k = 0; k < 3; k++) {
    const a = seed * 1.7 + k * 2.1, ox = x + Math.cos(a) * 0.35 * (k > 0), oy = y + Math.sin(a) * 0.35 * (k > 0);
    const H = 2.0 - k * 0.45;
    K.bark.lathe(ox, oy, z, [[0.12, 0], [0.1, H * 0.5], [0.075, H]], 8, (t) => mixc(lin('#6a7a3a'), lin('#8a8a4a'), t));
    for (let i = 0; i < 6 - k; i++) {
      const b = a + i * 2.4, L = 1.5 - k * 0.25, rise = 0.25 + 0.1 * Math.sin(i), lb = [ox, oy, z + H - 0.05];
      const dx = Math.cos(b), dy = Math.sin(b);
      const mid = [ox + dx * L * 0.45, oy + dy * L * 0.45, z + H + rise], tip = [ox + dx * L, oy + dy * L, z + H + rise - 0.55];
      const wv = 0.3;
      const px = -dy * wv, py = dx * wv;
      const r = cellUV('banana');
      const cl = K.cloth;
      // two panels (base -> mid -> tip) bending down; free end sways
      cl.sway = 0.2; cl.v([lb[0] - px * 0.2, lb[1] - py * 0.2, lb[2]], [0, 0, 1], [1, 1, 1], r[0], r[1]); cl.v([lb[0] + px * 0.2, lb[1] + py * 0.2, lb[2]], [0, 0, 1], [1, 1, 1], r[2], r[1]);
      cl.sway = 0.6; cl.v([mid[0] + px, mid[1] + py, mid[2]], [0, 0, 1], [1, 1, 1], r[2], (r[1] + r[3]) / 2);
      cl.sway = 0.2; cl.v([lb[0] - px * 0.2, lb[1] - py * 0.2, lb[2]], [0, 0, 1], [1, 1, 1], r[0], r[1]);
      cl.sway = 0.6; cl.v([mid[0] + px, mid[1] + py, mid[2]], [0, 0, 1], [1, 1, 1], r[2], (r[1] + r[3]) / 2); cl.v([mid[0] - px, mid[1] - py, mid[2]], [0, 0, 1], [1, 1, 1], r[0], (r[1] + r[3]) / 2);
      cl.v([mid[0] - px, mid[1] - py, mid[2]], [0, 0, 1], [1, 1, 1], r[0], (r[1] + r[3]) / 2); cl.v([mid[0] + px, mid[1] + py, mid[2]], [0, 0, 1], [1, 1, 1], r[2], (r[1] + r[3]) / 2);
      cl.sway = 1; cl.v([tip[0] + px * 0.3, tip[1] + py * 0.3, tip[2]], [0, 0, 1], [1, 1, 1], r[2], r[3]);
      cl.sway = 0.6; cl.v([mid[0] - px, mid[1] - py, mid[2]], [0, 0, 1], [1, 1, 1], r[0], (r[1] + r[3]) / 2);
      cl.sway = 1; cl.v([tip[0] + px * 0.3, tip[1] + py * 0.3, tip[2]], [0, 0, 1], [1, 1, 1], r[2], r[3]); cl.v([tip[0] - px * 0.3, tip[1] - py * 0.3, tip[2]], [0, 0, 1], [1, 1, 1], r[0], r[3]);
      cl.sway = 0;
    }
  }
  K.obst.cyl(x, y, z, z + 2, 0.3, 6);
  K.grassObstacles.push({ kind: 'circle', cx: x, cy: y, r: 0.6 });
}

export function enrichGokul(K, gk, house) {
  const H = gk.house, F = house.F, ceil = H.roomH + 0.05;
  const cz = H.courtZ - H.floorZ;
  const at = (u, v, w = 0) => F.p(u, v, w);
  const S = K.sampler;
  const gh = (x, y) => (S?.terrainMeshHeight ? S.terrainMeshHeight(x, y) : S?.landHeight ? S.landHeight(x, y) : gk.z);

  // ---- Braj folk painting -------------------------------------------------------------------------------------------------
  // the street face either side of the gate, and between the windows
  for (const s of [-1, 1]) art(K, F, s * 2.95, -15.0, 1.3, 0, -1, 1.15, 1.15, 'artPeacock');
  art(K, F, -9.4, -15.0, 1.25, 0, -1, 1.5, 1.5, 'artCow');
  art(K, F, 8.0, -15.0, 1.25, 0, -1, 1.5, 1.5, 'artCow');
  // verandah walls round the aangan
  art(K, F, -3.4, -9.6, 1.3, 0, 1, 1.05, 1.05, 'artLotus');
  art(K, F, 2.2, -9.6, 1.35, 0, 1, 0.9, 0.9, 'artLotus');
  art(K, F, -3.0, 9.6, 1.25, 0, -1, 1.3, 1.3, 'artPeacock');
  art(K, F, 3.0, 9.6, 1.25, 0, -1, 1.3, 1.3, 'artPeacock');
  art(K, F, -11.6, 2.0, 1.25, 1, 0, 1.3, 1.3, 'artCow');
  art(K, F, 11.6, 0.5, 1.25, -1, 0, 1.3, 1.3, 'artCow');
  art(K, F, 11.6, 7.0, 1.25, -1, 0, 1.15, 1.15, 'artTree');
  // the child's room: a peacock and a wish-tree over the toys, a lotus by the bed
  art(K, F, -10.8, 14.5, 1.2, 0, -1, 1.15, 1.15, 'artPeacock');
  art(K, F, -4.65, 12.3, 1.3, -1, 0, 1.4, 1.4, 'artTree');
  art(K, F, -16.5, 11.6, 1.3, 1, 0, 1.0, 1.0, 'artLotus');
  // the puja room's side wall, the baithak, the inner room
  art(K, F, 2.125, -12.5, 1.25, 1, 0, 1.0, 1.0, 'artLotus');
  art(K, F, -10.25, -11.4, 1.3, 1, 0, 1.0, 1.0, 'artTree');
  art(K, F, 0, 14.5, 1.95, 0, -1, 1.0, 1.0, 'artCow');

  // ---- aala: flat-headed wall niches with lamps --------------------------------------------------------------------------
  for (const [u, v, nu, nv, o] of [
    [-1.2, -9.6, 0, 1, {}], [1.1, -9.6, 0, 1, { pot: false }], [-1.4, 9.6, 0, -1, {}], [1.4, 9.6, 0, -1, { pot: false }],
    [-11.6, -2.6, 1, 0, {}], [11.6, -6.2, -1, 0, {}], [-1.95 + 0.175, -12.2, 1, 0, { pot: false }], [1.95 - 0.175, -12.2, -1, 0, {}],
    [-12.1, -1.0, -1, 0, { lamp: false }], [-4.65, 10.8, -1, 0, {}], [-16.5, 9.0, 1, 0, { lamp: false }],
  ]) aala(K, F, u, v, 1.05, nu, nv, o);

  // ---- floors: alpana borders, little feet, rangoli --------------------------------------------------------------------
  const ins = 0.32;
  for (const r of H.rooms) {
    if (r.kind === 'grain' || r.kind === 'fodder') continue;
    const [u0, v0, u1, v1] = r.rect, z = 0.011;
    floorStrip(K, at(u0 + ins, v0 + ins, z), at(u1 - ins, v0 + ins, z), 0.13, 'alpana');
    floorStrip(K, at(u0 + ins, v1 - ins, z), at(u1 - ins, v1 - ins, z), 0.13, 'alpana');
    if (v1 - v0 > 1.2) {
      floorStrip(K, at(u0 + ins, v0 + ins, z), at(u0 + ins, v1 - ins, z), 0.13, 'alpana');
      floorStrip(K, at(u1 - ins, v0 + ins, z), at(u1 - ins, v1 - ins, z), 0.13, 'alpana');
    }
  }
  {
    const [c0u, c0v, c1u, c1v] = H.court, z = cz + 0.012;
    for (const [a, b] of [[[c0u + 0.25, c0v + 0.25], [c1u - 0.25, c0v + 0.25]], [[c0u + 0.25, c1v - 0.25], [c1u - 0.25, c1v - 0.25]], [[c0u + 0.25, c0v + 0.25], [c0u + 0.25, c1v - 0.25]], [[c1u - 0.25, c0v + 0.25], [c1u - 0.25, c1v - 0.25]]]) floorStrip(K, at(a[0], a[1], z), at(b[0], b[1], z), 0.16, 'alpana');
  }
  // Bal Gopal's footprints walking in through the deodhi, and into the child's room
  for (let i = 0; i < 5; i++) floorDecal(K, at((i % 2 ? 0.12 : -0.12), -13.9 + i * 0.62, 0.012), 0.3, Math.PI / 2, 'feet');
  for (let i = 0; i < 3; i++) floorDecal(K, at(-8.0, 10.5 + i * 0.6, 0.012), 0.28, Math.PI / 2, 'feet');
  floorDecal(K, at(0, -11.0, 0.013), 1.15, 0, 'rangoli');
  floorDecal(K, at(4.2, -11.0, 0.013), 0.85, 0.3, 'rangoli');
  floorDecal(K, at(-8.0, 9.0, cz + 0.013), 0.8, 0, 'rangoli');

  // ---- kitchen: firewood, spice box, stools, brass, water, chillies, jars ------------------------------------------------
  {
    woodpile(K, F.sub(-15.75, -9.25, 0), 1.0, 0.55, 4);
    K.obst.box(F, -16.3, -9.6, 0, -15.2, -8.9, 0.5);
    // masala dabba on a low chowki by the hearth
    const ck = F.sub(-14.6, -7.6, 0);
    K.timber.fbox(ck, -0.24, -0.18, 0.1, 0.24, 0.18, 0.14, C.wood);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.timber.fbox(ck, a * 0.2 - 0.02, b * 0.14 - 0.02, 0, a * 0.2 + 0.02, b * 0.14 + 0.02, 0.1, C.woodDark);
    const md = ck.p(0, 0, 0.14);
    K.brass.cyl(md[0], md[1], md[2], md[2] + 0.07, 0.13, 0.13, 14, C.brass, { top: false });
    const spice = [lin('#e0a020'), lin('#b8261c'), lin('#6a4a2a'), lin('#3f6a2a'), lin('#d8c8a0'), lin('#8a3a1a'), lin('#c08a3a')];
    spice.forEach((col, i) => { const a = (i / 6) * TAU, r = i === 6 ? 0 : 0.075, q = [md[0] + Math.cos(a) * r, md[1] + Math.sin(a) * r, md[2] + 0.05]; K.brass.cyl(q[0], q[1], q[2], q[2] + 0.015, 0.03, 0.032, 8, C.brass, { top: false }); K.clay.cyl(q[0], q[1], q[2] + 0.012, q[2] + 0.016, 0.027, 0.027, 8, col); });
    K.obst.box(ck, -0.25, -0.2, 0, 0.25, 0.2, 0.25);
    stool(K, F, -14.75, -6.35, 0.2);
    stool(K, F, -13.3, -8.7, 1.4, 0.9);
    // a stack of brass and copper handis, a covered basket of rotis
    const st = at(-12.55, -8.95, 0);
    let z = st[2];
    for (const [k, col, s] of [['handi', C.copper, 1.2], ['handi', C.brass, 1.0], ['handi', C.brass, 0.82], ['lota', C.brass, 0.9]]) z = vessel(K, [st[0], st[1], z], k, col, s) - 0.02;
    K.obst.cyl(st[0], st[1], st[2], st[2] + 0.6, 0.25, 8);
    const bk = at(-13.9, -7.9, 0);
    basket(K, bk, 0.17, 0.12);
    K.cloth.blob([bk[0], bk[1], bk[2] + 0.12], [0.16, 0.16, 0.04], lin('#d8cfb4'), { seg: 9, ring: 4 });
    // the big water matka on its ring with a ladle, and storage jars along the north wall
    const wm = at(-12.65, -0.7, 0);
    K.clay.cyl(wm[0], wm[1], wm[2], wm[2] + 0.12, 0.2, 0.18, 10, C.clayDark);
    const mz = vessel(K, [wm[0], wm[1], wm[2] + 0.12], 'matki', C.clay, 1.5);
    K.cloth.blob([wm[0], wm[1], mz], [0.1, 0.1, 0.02], lin('#e6dcc4'), { seg: 8, ring: 3 });
    vessel(K, [wm[0] + 0.05, wm[1], mz + 0.01], 'lota', C.brass, 0.85);
    K.obst.cyl(wm[0], wm[1], wm[2], wm[2] + 0.8, 0.28, 8);
    for (let i = 0; i < 3; i++) { const p = at(-15.9 + i * 0.5, -0.35, 0); vessel(K, p, i === 1 ? 'gagri' : 'matki', i === 1 ? C.clayDark : C.clay, 1.4 - i * 0.15); }
    K.obst.box(F, -16.3, -0.7, 0, -14.6, 0.05, 0.6);
    // ladles and a sieve on pegs, chillies and garlic hung with the onions
    for (let i = 0; i < 4; i++) {
      const p = at(-16.46, -0.9 - i * 0.18, 1.75);
      K.timber.beam(p, [p[0] + 0.06, p[1], p[2]], 0.008, C.woodDark, 4);
      K.brass.beam([p[0] + 0.05, p[1], p[2] - 0.02], [p[0] + 0.05, p[1], p[2] - 0.35], 0.009, i % 2 ? C.iron : C.brass, 4);
      K.brass.lathe(p[0] + 0.05, p[1], p[2] - 0.42, [[0.0, 0], [0.04, 0.02], [0.045, 0.06]], 8, i % 2 ? C.iron : C.brass);
    }
    for (const [u, v] of [[-15.0, -2.9], [-15.8, -1.9]]) {
      const p = at(u, v, 0), top = F.z + ceil - 0.05;
      K.timber.beam([p[0], p[1], top], [p[0], p[1], top - 0.7], 0.004, C.rope, 4);
      for (let i = 0; i < 18; i++) {
        const zz = top - 0.05 - i * 0.036, a = i * 2.2;
        K.clay.beam([p[0] + Math.cos(a) * 0.02, p[1] + Math.sin(a) * 0.02, zz], [p[0] + Math.cos(a) * 0.075, p[1] + Math.sin(a) * 0.075, zz - 0.05], 0.009, lin('#b8231c'), 4, 0.003);
      }
    }
    // soot: over the hearth (walls and the rafters go dark), round the smoke hole
    const ch = at(H.props.chulha[0], H.props.chulha[1], 0);
    K.sootAt([ch[0], ch[1], ch[2] + 0.6], 1.6);
    K.sootAt([ch[0] + 0.6, ch[1], ch[2] + 2.4], 1.4);
  }

  // ---- churning room: more butter pots in slings, milk cans, a sleeping cat ---------------------------------------------
  {
    for (const [u, v, z, pot] of [[-13.0, 3.2, 2.0, 'handi'], [-12.7, 7.7, 2.15, 'matki'], [-13.7, 8.4, 1.9, 'handi'], [-14.0, 1.3, 2.2, 'gagri'], [-15.9, 8.4, 2.2, 'handi'], [-15.95, 4.9, 2.4, 'handi'], [-13.2, 5.3, 2.5, 'gagri']]) {
      const p = at(u, v, 0); sikka(K, p[0], p[1], F.z + ceil, F.z + z, pot, pot === 'gagri' ? C.clayDark : C.clay);
    }
    for (const [u, v, s] of [[-12.55, 6.25, 1], [-12.6, 6.75, 0.85]]) {
      const p = at(u, v, 0);
      K.brass.lathe(p[0], p[1], p[2], [[0.13 * s, 0], [0.15 * s, 0.05], [0.15 * s, 0.3 * s], [0.1 * s, 0.42 * s], [0.07 * s, 0.46 * s], [0.09 * s, 0.5 * s]], 12, (t) => mulc(C.brass, 0.85 + 0.25 * t));
      K.brass.lathe(p[0], p[1], p[2] + 0.5 * s, [[0.095 * s, 0], [0.06 * s, 0.03], [0.015, 0.06]], 10, C.brass);
    }
    K.obst.box(F, -12.85, 5.95, 0, -12.15, 7.0, 0.6);
    // the cat, curled asleep on a folded sack near the churn
    const cc = at(-13.35, 3.6, 0);
    K.cloth.blob([cc[0], cc[1], cc[2] + 0.04], [0.32, 0.24, 0.05], lin('#b49a70'), { seg: 9, ring: 4 });
    const fur = (nx, ny, nz) => mixc(lin('#d8873a'), lin('#f4ead8'), Math.max(0, -nz) * 0.9 + (Math.sin(nx * 14) > 0.6 ? 0.3 : 0));
    K.cattle.blob([cc[0], cc[1], cc[2] + 0.15], [0.2, 0.15, 0.1], fur, { seg: 12, ring: 7, yaw: 0.4 });
    K.cattle.blob([cc[0] + 0.15, cc[1] + 0.08, cc[2] + 0.15], [0.08, 0.075, 0.065], fur, { seg: 10, ring: 6 });
    for (const s of [-1, 1]) K.cattle.tri([cc[0] + 0.16 + s * 0.04, cc[1] + 0.1, cc[2] + 0.2], [cc[0] + 0.19 + s * 0.04, cc[1] + 0.1, cc[2] + 0.2], [cc[0] + 0.18 + s * 0.045, cc[1] + 0.11, cc[2] + 0.27], lin('#c8702a'), [0, 1, 0]);
    K.cattle.tube([[cc[0] - 0.16, cc[1] - 0.05, cc[2] + 0.1], [cc[0] - 0.05, cc[1] - 0.17, cc[2] + 0.08], [cc[0] + 0.12, cc[1] - 0.12, cc[2] + 0.08]], 0.025, { seg: 6, rings: 6, col: lin('#d8873a') });
    K.obst.cyl(cc[0], cc[1], cc[2], cc[2] + 0.3, 0.3, 6);
    rug(K, F, -15.4, 3.6, -13.8, 5.2, 'durrie');
    K.shafts.push({ origin: at(-16.48, 7.2, 0.95 + 0.02), across: F.d(0, 1), inward: F.d(1, 0), w: 1.0, h: 1.05, len: 5.0 });
  }

  // ---- child's room: canopy and hangings on the palna, a shelf of treasures, rattle, anklets ---------------------------
  {
    const [pu, pv] = H.props.cradle, G = F.sub(pu, pv, 0, 0);
    for (const s of [-1, 1]) K.timber.beam(G.p(s * 0.75, 0, 1.49), G.p(s * 0.75, 0, 1.86), 0.018, C.red, 6);
    K.timber.beam(G.p(-0.78, 0, 1.86), G.p(0.78, 0, 1.86), 0.016, C.yellow, 6);
    // a flat cotton canopy on the bar, its fringe and two long hangings moving in the breeze
    const cl = K.cloth, r = cellUV('quilt');
    const c0 = G.p(-0.8, -0.38, 1.86), c1 = G.p(0.8, -0.38, 1.86), c2 = G.p(0.8, 0.38, 1.86), c3 = G.p(-0.8, 0.38, 1.86);
    cl.quad(c0, c1, c2, c3, [1, 1, 1], [0, 0, -1], UV('quilt'));
    cl.quad(c0, c1, c2, c3, [1, 1, 1], [0, 0, 1], UV('quilt'));
    for (const sv of [-1, 1]) for (let i = 0; i < 8; i++) {
      const a = -0.8 + i * 0.2, b = a + 0.2;
      cl.sway = 0; const p0 = G.p(a, sv * 0.38, 1.86), p1 = G.p(b, sv * 0.38, 1.86);
      const rb = cellUV('border'), n = F.d(0, sv);
      cl.v(p0, n, [1, 0.6, 0.4], rb[0], rb[3]); cl.v(p1, n, [1, 0.6, 0.4], rb[2], rb[3]); cl.sway = 0.7; cl.v([p1[0], p1[1], p1[2] - 0.16], n, [1, 0.6, 0.4], rb[2], rb[1]);
      cl.sway = 0; cl.v(p0, n, [1, 0.6, 0.4], rb[0], rb[3]); cl.sway = 0.7; cl.v([p1[0], p1[1], p1[2] - 0.16], n, [1, 0.6, 0.4], rb[2], rb[1]); cl.v([p0[0], p0[1], p0[2] - 0.16], n, [1, 0.6, 0.4], rb[0], rb[1]);
      cl.sway = 0;
    }
    for (const s of [-1, 1]) {
      const top = G.p(s * 0.74, 0.04, 1.84), n = F.d(0, 1), rs = cellUV('sheet');
      cl.sway = 0; cl.v(top, n, C.cloth, rs[0], rs[3]); cl.v([top[0] + 0.12, top[1], top[2]], n, C.cloth, rs[2], rs[3]); cl.sway = 1; cl.v([top[0] + 0.14, top[1], top[2] - 1.1], n, C.cloth, rs[2], rs[1]);
      cl.sway = 0; cl.v(top, n, C.cloth, rs[0], rs[3]); cl.sway = 1; cl.v([top[0] + 0.14, top[1], top[2] - 1.1], n, C.cloth, rs[2], rs[1]); cl.v([top[0], top[1], top[2] - 1.1], n, C.cloth, rs[0], rs[1]);
      cl.sway = 0;
    }
    void r;
    // a shelf on the north wall: the little bansuri, peacock feathers in a pot, tiny silver anklets, a clay cow
    const sh = F.sub(-12.2, 14.32, 0);
    K.timber.fbox(sh, -0.5, -0.16, 1.28, 0.5, 0.16, 1.32, C.woodDark, { top: C.wood });
    for (const s of [-0.4, 0.4]) K.timber.beam(sh.p(s, 0.16, 1.1), sh.p(s, -0.12, 1.28), 0.018, C.woodDark, 4);
    K.timber.beam(sh.p(-0.42, 0.02, 1.34), sh.p(0.05, -0.03, 1.34), 0.011, mixc(C.bamboo, C.yellow, 0.3), 8);
    for (const t of [-0.32, -0.22, -0.12]) K.timber.lathe(...sh.p(t, 0.0, 1.335), [[0.0117, 0], [0.0117, 0.004]], 6, C.red);
    const fp = sh.p(0.28, 0, 1.32); vessel(K, fp, 'lota', C.clayLight, 0.9);
    for (let i = 0; i < 3; i++) {
      const a = -0.3 + i * 0.3, b = [fp[0], fp[1], fp[2] + 0.1], t = [fp[0] + Math.sin(a) * 0.1, fp[1], fp[2] + 0.48], n = F.d(0, -1);
      K.cloth.quad([b[0] - 0.01, b[1], b[2]], [b[0] + 0.01, b[1], b[2]], [t[0] + 0.045, t[1], t[2]], [t[0] - 0.045, t[1], t[2]], [1, 1, 1], n, [cellAt('feather', 0.3, 0), cellAt('feather', 0.7, 0), cellAt('feather', 1, 1), cellAt('feather', 0, 1)]);
    }
    for (const s of [0.08, 0.15]) {
      const q = sh.p(s, 0.02, 1.335);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; K.brass.blob([q[0] + Math.cos(a) * 0.03, q[1] + Math.sin(a) * 0.03, q[2] + 0.006], [0.006, 0.006, 0.006], C.silver, { seg: 4, ring: 3 }); }
    }
    // rattle (jhunjhuna) and a cloth ball by the cradle, a folded quilt on the bed's foot
    const rt = at(-10.35, 12.0, 0.02);
    K.timber.beam(rt, [rt[0] + 0.14, rt[1] + 0.05, rt[2]], 0.01, C.red, 6);
    for (const k of [0, 1]) K.brass.blob([rt[0] + 0.14 + k * 0.05, rt[1] + 0.05 + k * 0.02, rt[2] + 0.02], [0.03, 0.03, 0.03], k ? C.yellow : C.brass, { seg: 7, ring: 5 });
    K.cloth.fbox(F.sub(-15.5, 12.0, 0.45), -0.25, -0.35, 0, 0.25, 0.35, 0.12, lin('#c9503d'), { shade: 0.85, uvs: UV('quilt') });
    K.shafts.push({ origin: at(-13.0, 14.48, 1.05), across: F.d(1, 0), inward: F.d(0, -1), w: 0.9, h: 0.9, len: 4.5 });
    K.shafts.push({ origin: at(-8.6, 14.48, 1.05), across: F.d(1, 0), inward: F.d(0, -1), w: 0.9, h: 0.9, len: 4.5 });
  }

  // ---- baithak: dholak and manjira, a brass lantern, a shelf ---------------------------------------------------------------
  {
    const [gu] = H.props.gaddi;
    const d0 = at(gu - 2.0, -13.55, 0.32), d1 = at(gu - 1.45, -13.45, 0.32);
    K.timber.tube([d0, [(d0[0] + d1[0]) / 2, (d0[1] + d1[1]) / 2, d0[2]], d1], (t) => 0.11 + 0.03 * Math.sin(t * Math.PI), { seg: 12, rings: 6, col: (t) => (t < 0.06 || t > 0.94 ? lin('#e6d8b8') : mixc(C.wood, C.red, 0.35)) });
    for (let i = 0; i < 10; i++) { const t = i / 10; K.timber.beam([d0[0] + (d1[0] - d0[0]) * 0.05, d0[1] + (d1[1] - d0[1]) * 0.05 + Math.cos(t * TAU) * 0.11, d0[2] + Math.sin(t * TAU) * 0.11], [d0[0] + (d1[0] - d0[0]) * 0.95, d0[1] + (d1[1] - d0[1]) * 0.95 + Math.cos(t * TAU + 0.5) * 0.11, d0[2] + Math.sin(t * TAU + 0.5) * 0.11], 0.004, C.rope, 3); }
    const ck = at(gu + 0.25, -12.15, 0.24);
    for (const k of [0, 1]) { const q = [ck[0] + k * 0.09, ck[1] + 0.12, ck[2]]; K.brass.lathe(q[0], q[1], q[2], [[0.0, 0], [0.045, 0.004], [0.04, 0.012], [0.015, 0.02], [0.0, 0.024]], 10, C.brass); }
    K.timber.beam([ck[0], ck[1] + 0.12, ck[2] + 0.03], [ck[0] + 0.09, ck[1] + 0.12, ck[2] + 0.03], 0.003, C.red, 3);
    // a brass lantern from the beam by the door
    const ln = at(-3.0, -10.9, ceil);
    K.brass.beam(ln, [ln[0], ln[1], ln[2] - 0.55], 0.006, mulc(C.brass, 0.6), 4);
    const lz = ln[2] - 0.95;
    K.brass.fbox(F.sub(-3.0, -10.9, lz - F.z), -0.1, -0.1, 0, 0.1, 0.1, 0.03, C.brass);
    K.glow.fbox(F.sub(-3.0, -10.9, lz - F.z), -0.075, -0.075, 0.03, 0.075, 0.075, 0.3, lin('#ffb36a'));
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.brass.fbox(F.sub(-3.0, -10.9, lz - F.z), a * 0.09 - 0.012, b * 0.09 - 0.012, 0.03, a * 0.09 + 0.012, b * 0.09 + 0.012, 0.33, C.brass);
    K.brass.lathe(...at(-3.0, -10.9, lz - F.z + 0.33), [[0.12, 0], [0.06, 0.08], [0.02, 0.18]], 8, C.brass);
    K.flame(at(-3.0, -10.9, lz - F.z + 0.1), 1.2);
    K.light(at(-3.0, -10.9, lz - F.z + 0.15), 0xffb36a, 6, 5, { priority: 3 });
    K.sootAt(at(-3.0, -10.9, lz - F.z + 0.8), 0.6);
    K.shafts.push({ origin: at(-6.2, -14.48, 1.05), across: F.d(1, 0), inward: F.d(0, 1), w: 0.9, h: 0.9, len: 4.0 });
    K.shafts.push({ origin: at(4.2, -14.48, 1.3), across: F.d(1, 0), inward: F.d(0, 1), w: 0.6, h: 0.6, len: 3.5 });
    K.shafts.push({ origin: at(-16.48, -2.6, 1.05), across: F.d(0, 1), inward: F.d(1, 0), w: 0.9, h: 0.9, len: 4.5 });
    K.shafts.push({ origin: at(-16.48, -7.0, 2.05), across: F.d(0, 1), inward: F.d(1, 0), w: 0.55, h: 0.55, len: 4.0 });
  }

  // ---- grain store and fodder room: sickles, yokes, baskets, a winnowing soop, more sacks -----------------------------
  {
    for (const [u, v] of [[5.6, 12.2], [6.3, 11.0], [12.3, 10.8], [11.6, 11.4]]) sack(K, at(u, v, 0), 0.9, mixc(lin('#c9b48a'), lin('#a89064'), (u * 3) % 1));
    K.obst.box(F, 5.1, 10.5, 0, 6.8, 12.6, 0.7);
    K.obst.box(F, 11.1, 10.4, 0, 12.8, 11.9, 0.7);
    for (const [u, v, r] of [[6.9, 13.9, 0.24], [7.5, 14.0, 0.2]]) basket(K, at(u, v, 0), r, 0.3, lin('#d9a84a'));
    soop(K, F.sub(9.8, 14.25, 0), 0, 0, 0.55, 1.2);
    for (const u of [5.2, 5.6]) sickle(K, F, u, 10.1, 1.5, 0, 1);
    K.shafts.push({ origin: at(9.0, 14.48, 2.0), across: F.d(1, 0), inward: F.d(0, -1), w: 0.5, h: 0.45, len: 4.0 });
    K.shafts.push({ origin: at(13.0, 14.48, 2.0), across: F.d(1, 0), inward: F.d(0, -1), w: 0.5, h: 0.45, len: 4.0 });
    // fodder room: yokes and a plough against the wall, sickles, a basket of chaff
    yoke(K, at(16.3, -1.5, 0.05), at(16.3, 0.8, 0.9));
    yoke(K, at(16.25, 1.2, 0.05), at(16.25, 3.0, 0.75));
    K.obst.box(F, 15.9, -1.7, 0, 16.5, 3.2, 1.0);
    const pl0 = at(12.35, 7.5, 0.05), pl1 = at(12.35, 8.9, 1.5);
    K.timber.beam(pl0, pl1, 0.04, C.wood, 6);
    K.timber.beam(pl0, [pl0[0] + 0.05, pl0[1] - 0.5, pl0[2] + 0.02], 0.05, C.woodDark, 6, 0.03);
    K.brass.beam([pl0[0] + 0.05, pl0[1] - 0.45, pl0[2] + 0.02], [pl0[0] + 0.05, pl0[1] - 0.62, pl0[2] + 0.0], 0.025, C.iron, 4, 0.01);
    K.obst.box(F, 12.15, 6.9, 0, 12.6, 9.0, 1.4);
    for (const v of [-8.9, -8.5]) sickle(K, F, 12.1, v, 1.45, 1, 0);
    basket(K, at(14.3, -0.2, 0), 0.3, 0.35, lin('#c4a960'));
    K.shafts.push({ origin: at(16.48, -6.0, 1.05), across: F.d(0, 1), inward: F.d(-1, 0), w: 0.9, h: 0.9, len: 4.0 });
  }

  // ---- courtyard life: grain drying on a mat, quilts airing on the charpai, sparrows and parrots, the tulsi ----------------
  {
    let q = 7; const rnd = () => ((q = Math.imul(q ^ (q >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
    grainBed(K, F.sub(5.9, 2.7, cz + 0.014), 1.1, 0.75, rnd);   // (the south-west corner belongs to the makhan mat and the churn)
    soop(K, F.sub(7.5, 1.9, cz, 0.5), 0, 0, 0.004, 0.0, true);
    // a folded quilt pile on the courtyard charpai
    for (let i = 0; i < 3; i++) K.cloth.fbox(F.sub(4.4, -4.2, cz + 0.5 + i * 0.07, 0.1), -0.45, -0.3, 0, 0.45, 0.3, 0.065, [lin('#c9503d'), lin('#e8b04a'), lin('#3f6fa6')][i], { shade: 0.85, uvs: UV('quilt') });
    // sparrows on the parapet and the verandah ridge, parrots on the kadamba's swing limb
    const PZ = H.floorZ + H.parapet + 0.01 - F.z;
    for (const [u, v, yw] of [[-6.2, -14.5, 1.2], [-5.8, -14.55, 2.0], [7.3, 14.6, -1.4], [12.0, -14.6, 0.3], [-15.0, 14.6, 2.7], [16.7, 3.0, 3.1]]) bird(K, at(u, v, PZ), yw, 'sparrow');
    const sw = H.courtyard.swing;
    for (const [du, yw] of [[0.5, 0.6], [0.9, 2.4]]) bird(K, at(sw.pos[0] + du, sw.pos[1] + 0.05, cz + sw.branchZ + 0.42 + du * 0.25), yw, 'parrot');
    // the tulsi: small dark leaves with a purple cast and violet flower spikes (the shared Dream leaf clump)
    const [tu, tv] = H.courtyard.tulsi, tp = at(tu, tv, cz + 1.07);
    K.plants.push({ dreamGeo: buildDreamClump({ seed: 9101, x: tp[0], y: tp[1], z: tp[2], rx: 0.3, ry: 0.3, h: 0.62, cells: [DL.small], tint: [0.27, 0.33, 0.2], card: 0.16, density: 1.8, flowerCell: DL.floret, flowerTint: [0.55, 0.32, 0.62], flowerShare: 0.32, bloom: 'spike' }) });
  }

  // ---- the hamlet: banana clumps, a dung-cake stack, a gourd vine on a bamboo machan, bitora ----------------------------
  {
    let k = 0;
    for (const [x, y] of gk.bananas || [[233.0, 141.2], [233.4, 143.8], [223.4, 114.6], [273.6, 97.2], [266.4, 145.2]]) banana(K, x, y, gh(x, y), k++);
    // dung-cake stack (bitora): a stepped cone of cakes beside the gaushala yard wall
    const [bx, by] = gk.dungStack || [289.6, 117.2], bz = gh(bx, by);
    for (let i = 0; i < 9; i++) {
      const r = 0.95 - i * 0.1, z = bz + i * 0.11;
      for (let j = 0; j < Math.max(3, Math.round(r * 9)); j++) {
        const a = (j / Math.max(3, Math.round(r * 9))) * TAU + i * 0.4;
        K.earth.cyl(bx + Math.cos(a) * r * 0.8, by + Math.sin(a) * r * 0.8, z, z + 0.035, 0.13, 0.12, 7, mixc(C.dung, C.dungLight, (j + i) % 3 / 2), { top: true, smooth: false });
      }
    }
    K.earth.lathe(bx, by, bz, [[0.85, 0], [0.75, 0.6], [0.35, 0.95], [0.0, 1.05]], 9, mulc(C.dung, 0.9));
    K.obst.cyl(bx, by, bz, bz + 1.1, 0.95, 8);
    K.grassObstacles.push({ kind: 'circle', cx: bx, cy: by, r: 1.1 });
    // a bamboo machan with a bottle-gourd vine in the potter's garden
    const hut = (gk.huts || []).find((h) => h.id === 'hut-potter');
    if (hut?.garden) {
      const [[gx0, gy0], [gx1, gy1]] = hut.garden, mx0 = gx0 + 0.6, mx1 = gx1 - 0.6, my0 = gy0 + 0.8, my1 = gy1 - 0.6, z = gh((gx0 + gx1) / 2, (gy0 + gy1) / 2), top = z + 1.7;
      for (const [x, y] of [[mx0, my0], [mx1, my0], [mx1, my1], [mx0, my1]]) K.timber.beam([x, y, z], [x, y, top], 0.03, C.bamboo, 6);
      for (let i = 0; i <= 4; i++) { const y = my0 + (my1 - my0) * i / 4; K.timber.beam([mx0, y, top], [mx1, y, top], 0.012, C.bamboo, 4); }
      for (let i = 0; i <= 3; i++) { const x = mx0 + (mx1 - mx0) * i / 3; K.timber.beam([x, my0, top], [x, my1, top], 0.012, C.bamboo, 4); }
      const lv = cellUV('broad');
      for (let i = 0; i < 46; i++) {
        const x = mx0 + ((i * 0.618) % 1) * (mx1 - mx0), y = my0 + ((i * 0.381 + 0.13) % 1) * (my1 - my0), a = i * 2.3, s = 0.17;
        K.cloth.sway = 0.5;
        K.cloth.quad([x - Math.cos(a) * s, y - Math.sin(a) * s, top + 0.03], [x + Math.sin(a) * s, y - Math.cos(a) * s, top + 0.05], [x + Math.cos(a) * s, y + Math.sin(a) * s, top + 0.03], [x - Math.sin(a) * s, y + Math.cos(a) * s, top + 0.02], [1, 1, 1], [0, 0, 1],
          [[lv[0], lv[1]], [lv[2], lv[1]], [lv[2], lv[3]], [lv[0], lv[3]]]);
        K.cloth.sway = 0;
      }
      for (let i = 0; i < 5; i++) {
        const x = mx0 + 0.3 + ((i * 0.53) % 1) * (mx1 - mx0 - 0.6), y = my0 + 0.3 + ((i * 0.71) % 1) * (my1 - my0 - 0.6);
        K.timber.beam([x, y, top], [x, y, top - 0.2], 0.006, lin('#4a6a2a'), 3);
        K.clay.blob([x, y, top - 0.42], [0.08, 0.08, 0.22], lin('#9ab85a'), { seg: 8, ring: 6, bump: (nx, ny, nz) => (nz > 0.3 ? 0.6 : 1) });
      }
      K.obst.cyl(mx0, my0, z, top, 0.05, 4); K.obst.cyl(mx1, my0, z, top, 0.05, 4); K.obst.cyl(mx1, my1, z, top, 0.05, 4); K.obst.cyl(mx0, my1, z, top, 0.05, 4);
    }
    // charpais with folded quilts in front of two huts
    for (const h of gk.huts || []) {
      if (h.id !== 'hut-north-1' && h.id !== 'hut-cowherd-2') continue;
      const HF = new Frame(h.center[0], h.center[1], 0, h.yaw);
      const p = HF.p(1.6, -h.size[1] / 2 - 2.0), z = gh(p[0], p[1]);
      const G = new Frame(p[0], p[1], z, h.yaw);
      charpai(K, G, 0, 0, 0, { quilt: true, pillow: true });
      for (let i = 0; i < 2; i++) K.cloth.fbox(G.sub(0.55, 0, 0.47 + i * 0.07), -0.3, -0.28, 0, 0.3, 0.28, 0.065, [lin('#3f6fa6'), lin('#e8b04a')][i], { shade: 0.85, uvs: UV('quilt') });
    }
  }
}
