// The land of Shri Krishna's World: the Braj river valley, Govardhan's green ridge, wooded hills on three sides and the
// western sea. One height field, one mesh, one draw. No snow, no alps.
//
// createKrishnaSampler(spec) answers the same questions as the city's terrain sampler (heights, water, surfaces), so the
// forest, the grass, the boats, the avatar and the audio run on it unchanged. buildKrishnaTerrain() turns it into a mesh.
// The mesh is cut open under Kansa Mahal and at the river gate (land.holes): masonry closes both openings, and no soil
// can show through the underground halls.
import * as THREE from 'three';
import { chainCompile } from '../lake-city/pbr.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (i, j) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise2(x, y) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
const fbm = (x, y, n = 4) => { let s = 0, a = 0.5, k = 0; for (let i = 0; i < n; i++) { s += a * noise2(x, y); k += a; a *= 0.5; const t = x * 1.62 - y * 1.18 + 11.3; y = x * 1.18 + y * 1.62 + 4.7; x = t; } return s / k; };
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const SURFACE_DEFS = {
  stone: { gripDry: 0.95, gripWet: 0.72, vibeAmp: 0.2, vibeFreq: 9 }, cobble: { gripDry: 0.92, gripWet: 0.66, vibeAmp: 0.5, vibeFreq: 14 }, gravel: { gripDry: 0.86, gripWet: 0.74, vibeAmp: 0.4, vibeFreq: 18 },
  grass: { gripDry: 0.8, gripWet: 0.62, vibeAmp: 0.3, vibeFreq: 6 }, interior: { gripDry: 0.96, gripWet: 0.9, vibeAmp: 0.05, vibeFreq: 4 }, wood_deck: { gripDry: 0.92, gripWet: 0.6, vibeAmp: 0.3, vibeFreq: 8 },
  water: { gripDry: 0.4, gripWet: 0.4, vibeAmp: 0, vibeFreq: 0 }, ice: { gripDry: 0.2, gripWet: 0.2, vibeAmp: 0, vibeFreq: 0 }, hexpaver: { gripDry: 0.96, gripWet: 0.74, vibeAmp: 0.15, vibeFreq: 9 },
};
for (const [id, d] of Object.entries(SURFACE_DEFS)) { d.id = id; d.label = id; }

/** Signed distance to a closed polygon: negative inside. A coarse lattice answers far from the edge. */
function polygonDistance(poly) {
  const n = poly.length, P = new Float64Array(n * 2); poly.forEach(([x, y], i) => { P[i * 2] = x; P[i * 2 + 1] = y; });
  const exact = (x, y) => {
    let d = 1e18, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = P[j * 2], ay = P[j * 2 + 1], bx = P[i * 2], by = P[i * 2 + 1], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = wx - ex * t, dy = wy - ey * t, q = dx * dx + dy * dy;
      if (q < d) d = q; if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -Math.sqrt(d) : Math.sqrt(d);
  };
  const C = 6, memo = new Map();
  const node = (i, j) => { const k = i * 100003 + j; let v = memo.get(k); if (v === undefined) { v = exact(i * C, j * C); memo.set(k, v); } return v; };
  const fast = (x, y) => { const i = Math.floor(x / C), j = Math.floor(y / C), u = x / C - i, v = y / C - j, a = node(i, j); if (Math.abs(a) < 16) return exact(x, y); return lerp(lerp(a, node(i + 1, j), u), lerp(node(i, j + 1), node(i + 1, j + 1), u), v); };
  return { exact, fast };
}
const lineDistance = (pts, x, y) => { let d = 1e18, at = 0, L = 0; for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], ex = bx - ax, ey = by - ay, l = Math.hypot(ex, ey), t = clamp(((x - ax) * ex + (y - ay) * ey) / (l * l || 1), 0, 1), q = (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2; if (q < d) { d = q; at = L + t * l; } L += l; } return [Math.sqrt(d), at]; };

/** One axis of the land grid: even cells across the valley (snapped to the given lines), widening towards the horizon. */
export function gridAxis(a, b, cell, lines, far, grow) {
  const stops = [a, ...lines.filter((v) => v > a + cell && v < b - cell).sort((p, q) => p - q), b], out = [];
  for (let i = 0; i < stops.length - 1; i++) { const n = Math.max(1, Math.round((stops[i + 1] - stops[i]) / cell)); for (let k = 0; k < n; k++) out.push(lerp(stops[i], stops[i + 1], k / n)); }
  out.push(b); for (let s = cell * grow, v = b; v < far; s *= grow) out.push((v += s)); for (let s = cell * grow, v = a; v > -far; s *= grow) out.unshift((v -= s));
  return Float64Array.from(out);
}

export function createKrishnaSampler(spec) {
  const w = spec.krishnaWorld, L = w.land, WZ = spec.lake.waterZ, sea = polygonDistance(L.water || spec.lake.polygon), nav = polygonDistance(spec.lake.polygon), pads = spec.terrainPads || [], cliff = L.cliff, H = L.hills, holes = L.holes || [];
  const padAt = (p, x, y) => {
    let u = x - p.cx, v = y - p.cy; if (p.yaw) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), t = u * c + v * s; v = -u * s + v * c; u = t; }
    if (p.shape === 'ellipse') { const k = Math.hypot(u / p.hx, v / p.hy); return k <= 1 ? 0 : (k - 1) * Math.min(Math.hypot(u, v) / k, 1e9); }
    return Math.hypot(Math.max(0, Math.abs(u) - p.hx), Math.max(0, Math.abs(v) - p.hy));
  };
  const natural = (x, y, d) => {
    if (d < 0) { const deep = x < -330 ? 9 : 3.3; return WZ - 0.1 - deep * (1 - Math.exp(d / (x < -330 ? 26 : 7))); }
    // the bank: a wet margin, a short rise, then meadow that rolls gently away from the river
    let h = lerp(WZ - 0.1, -0.22, smooth(0, 6.5 + 3 * noise2(x * 0.07, y * 0.07), d)); const open = smooth(14, 70, d);
    h += open * (1.5 * (fbm(x * 0.017, y * 0.017, 3) - 0.42) + 0.35 * (noise2(x * 0.09, y * 0.09) - 0.5));
    let green = 0;
    for (const r of L.ridges) { const [q, at] = lineDistance(r.points, x, y); if (q > r.width * 1.5) continue; const k = 1 - smooth(0, r.width * (0.86 + 0.34 * noise2(at * 0.018, 3)), q); if (k <= 0) continue; const rough = fbm(x * 0.045, y * 0.045, 4), e = r.height * k * (0.72 + 0.46 * noise2(at * 0.021 + 9, 1)) + k * (rough - 0.5) * 9 * Math.min(1, k * 2); if (e > green) green = e; }
    // wooded hills on every landward horizon
    const R = Math.hypot((x - H.center[0]) * 0.86, (y - H.center[1]) * 1.06), t = smooth(H.inner, H.outer, R);
    if (t > 0) { const n = fbm(x * 0.0062, y * 0.0062, 5), rid = 1 - Math.abs(2 * noise2(x * 0.0046 + 7, y * 0.0046) - 1); green = Math.max(green, t * H.height * (0.22 + 0.72 * n + 0.42 * rid * rid) * smooth(0, 120, d)); }
    return h + green;
  };
  const analytic = (x, y) => {
    const d = sea.fast(x, y); let h = natural(x, y, d);
    for (const p of pads) { const q = padAt(p, x, y); if (q >= p.feather) continue; const k = 1 - smooth(0, p.feather, q); if (p.carve) h = Math.min(h, lerp(h, p.z, k)); else h = d < 0 && !p.overWater ? h : lerp(h, p.z, k * smooth(-0.4, 2.2, d)); }
    if (cliff) { const u = Math.abs(x - cliff.center[0]) / cliff.k, v = (y - cliff.center[1]) / cliff.k; if (v > cliff.v && u < cliff.halfWidth) { const k = smooth(cliff.v, cliff.v + 2.6, v) * (1 - smooth(cliff.halfWidth * 0.42, cliff.halfWidth, u)) * (1 - smooth(26, 40, v)); h = Math.max(h, lerp(h, cliff.z + cliff.top - Math.max(0, u - 5) * 0.35, k)); } }
    return h;
  };
  // the grid everything stands on
  const G = L.grid, [fx0, fy0, fx1, fy1] = G.fine, lx = [], ly = []; for (const h of holes) { lx.push(h.rect[0], h.rect[2]); ly.push(h.rect[1], h.rect[3]); }
  const X = gridAxis(fx0, fx1, G.cell, lx, G.far, G.grow), Y = gridAxis(fy0, fy1, G.cell, ly, G.far, G.grow), nx = X.length, ny = Y.length, Z = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) Z[j * nx + i] = analytic(X[i], Y[j]);
  const find = (A, v) => { let a = 0, b = A.length - 2; if (v <= A[0]) return 0; if (v >= A[A.length - 1]) return b; while (a < b) { const m = (a + b + 1) >> 1; if (A[m] <= v) a = m; else b = m - 1; } return a; };
  const meshHeight = (x, y) => {   // the very triangles that are drawn (split along the short diagonal, as in the index below)
    const i = find(X, x), j = find(Y, y), u = clamp((x - X[i]) / (X[i + 1] - X[i]), 0, 1), v = clamp((y - Y[j]) / (Y[j + 1] - Y[j]), 0, 1), o = j * nx + i, a = Z[o], b = Z[o + 1], c = Z[o + nx], d = Z[o + nx + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  const inHole = (x, y) => holes.some((h) => x > h.rect[0] && x < h.rect[2] && y > h.rect[1] && y < h.rect[3]);
  const isWater = (x, y, m = 0) => { if (nav.fast(x, y) < m) return true; for (const t of w.talabs || []) { const a = (x - t.center[0]) / (t.rx + m), b = (y - t.center[1]) / (t.ry + m); if (a * a + b * b < 1) return true; } return false; };
  // named ground, first match wins
  const TS = [...(w.gokul?.surfaces || []), ...(w.mathura?.surfaces || []), ...(w.dwarka?.surfaces || []), ...(w.surfaces || [])].map((s) => ({ ...SURFACE_DEFS[s.base], id: s.base, base: s.base, label: s.label, poly: s.poly, bb: s.poly.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]) }));
  const inPoly = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[i], [bx, by] = poly[j]; if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; } return c; };
  const roads = (w.roads || []).map((r) => ({ ...r, def: { ...SURFACE_DEFS[r.kind === 'stone' ? 'stone' : 'gravel'], id: r.kind === 'stone' ? 'stone' : 'gravel', label: r.label }, bb: r.points.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]) }));
  const onRoad = (x, y, m = 0) => { for (const r of roads) { const q = r.width / 2 + m; if (x < r.bb[0] - q || x > r.bb[2] + q || y < r.bb[1] - q || y > r.bb[3] + q) continue; if (lineDistance(r.points, x, y)[0] < q) return r; } return null; };
  const GRASS = { ...SURFACE_DEFS.grass, id: 'grass', label: 'Braj meadow' }, SAND = { ...SURFACE_DEFS.gravel, id: 'gravel', label: 'Yamuna bank, river sand' }, WATER = { ...SURFACE_DEFS.water, id: 'water', label: 'Yamuna' };
  const surfaceAt = (x, y) => {
    let grass = null; for (const s of TS) if (x >= s.bb[0] && x <= s.bb[2] && y >= s.bb[1] && y <= s.bb[3] && inPoly(s.poly, x, y)) { if (s.id === 'grass') { grass = s; continue; } return s; }
    const r = onRoad(x, y); if (r) return r.def; const d = nav.fast(x, y); if (d < 0) return WATER; if (d < 4.2) return SAND; return grass || GRASS;
  };
  const bodies = { id: 'lago-sereno', waterZ: WZ };
  return {
    spec, X, Y, Z, nx, ny, analytic, meshHeight, inHole, onRoad, seaDistance: sea.fast, SURFACE_DEFS,
    groundZ: spec.groundZ, lakePoly: spec.lake.polygon, lakeBB: spec.lake.polygon.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]),
    penPoly: [], penBB: [1e9, 1e9, -1e9, -1e9], pebblePoly: [], pebbleBB: [1e9, 1e9, -1e9, -1e9], majorPonds: [], pocketPonds: [], extendedLakes: [], aareRivers: [], canals: [], rills: [], islands: [],
    landHeight: meshHeight, terrainMeshHeight: meshHeight, heightAt: meshHeight, sampleTerrainVertex: (x, y) => ({ z: meshHeight(x, y) }),
    lakeWaterSD: nav.fast, extendedLakeSD: () => 1e6, aareRiverSD: () => 1e6, navigableWaterSD: nav.fast, isWater,
    waterBodyAt: (x, y, m = 0) => (nav.fast(x, y) < m ? bodies : null), isLiquidWaterAt: (x, y, m = 0) => nav.fast(x, y) < m, isFrozenIceAt: () => false,
    setFrozenLookup() {}, setSantoriniRed() {}, setCitySnow() {}, swissSnowWeight: () => 0,
    isInHeroPlot: (x, y, m = 0) => { const [a, b, c, d] = spec.heroPlot; return x > a - m && x < c + m && y > b - m && y < d + m; }, surfaceAt,
  };
}

// ---- the picture on the ground: worn paths, dressed stone, leaf shade ------------------------------------------------------
const MASK = { x0: -346, y0: -236, x1: 118, y1: 164, px: 0.34 };
export function paintGroundMask(spec, sampler) {
  const w = spec.krishnaWorld, W = Math.ceil((MASK.x1 - MASK.x0) / MASK.px / 4) * 4, Hh = Math.ceil((MASK.y1 - MASK.y0) / MASK.px / 4) * 4, sx = (MASK.x1 - MASK.x0) / W, sy = (MASK.y1 - MASK.y0) / Hh, D = new Uint8Array(W * Hh * 4);
  const stamp = (x0, y0, x1, y1, ch, f, add = false) => {
    const i0 = clamp(Math.floor((x0 - MASK.x0) / sx), 0, W), i1 = clamp(Math.ceil((x1 - MASK.x0) / sx), 0, W), j0 = clamp(Math.floor((y0 - MASK.y0) / sy), 0, Hh), j1 = clamp(Math.ceil((y1 - MASK.y0) / sy), 0, Hh);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const v = f(MASK.x0 + (i + 0.5) * sx, MASK.y0 + (j + 0.5) * sy); if (v <= 0) continue; const o = (j * W + i) * 4 + ch; D[o] = add ? Math.min(255, 255 - (255 - D[o]) * (1 - v)) : Math.max(D[o], v * 255); }
  };
  for (const r of w.roads || []) for (let s = 0; s < r.points.length - 1; s++) {
    const a = r.points[s], b = r.points[s + 1], q = r.width / 2 + 1.2, seg = [a, b], ch = r.kind === 'stone' ? 1 : 0;
    stamp(Math.min(a[0], b[0]) - q, Math.min(a[1], b[1]) - q, Math.max(a[0], b[0]) + q, Math.max(a[1], b[1]) + q, ch, (x, y) => { const d = lineDistance(seg, x, y)[0] + (noise2(x * 0.9, y * 0.9) - 0.5) * 0.9 + (noise2(x * 3.1, y * 3.1) - 0.5) * 0.35; return smooth(r.width / 2 + 0.45, r.width / 2 - 0.55, d) * (0.86 + 0.14 * noise2(x * 0.5, y * 0.5)); });
  }
  // the paved terrace of the Yamuna ghat and the court of kund and mandir (dream-city/vrindavan.js): no meadow grass comes up through them
  const V = w.vrindavan; if (V?.ghat && V.parikrama) { const G = V.ghat, p = V.parikrama, oy = p.half[1] + p.width / 2, paved = (a, b, c, d) => stamp(a, b, c, d, 1, (x, y) => (x > a && x < c && y > b && y < d ? 1 : 0)); paved(G.center[0] - G.halfWidth, G.center[1] - 2, G.center[0] + G.halfWidth, G.center[1] + G.landLen + 2.5); paved(V.kund.center[0] - oy - 0.35, V.axisY - oy - 0.3, p.center[0] + p.half[0] + p.width / 2 + 0.3, V.axisY + oy + 0.3); }
  // trodden earth round every home, the well, the chaupal, the gaushala and the ponds
  const worn = (x, y, r, k = 0.9) => stamp(x - r * 1.5, y - r * 1.5, x + r * 1.5, y + r * 1.5, 0, (px, py) => k * smooth(r * 1.25, r * 0.55, Math.hypot(px - x, py - y) + (noise2(px * 0.6, py * 0.6) - 0.5) * r * 0.55));
  const g = w.gokul; if (g) {
    for (const h of g.huts) { const vd = h.verandah || 0; worn(h.center[0] + Math.sin(h.yaw) * (vd + 1.6), h.center[1] - Math.cos(h.yaw) * (vd + 1.6), 4.6); worn(h.center[0], h.center[1], 4.8, 0.75); }
    worn(...g.well.pos, 3.6); worn(...g.banyan.pos, 7.4); worn(...g.potter.wheel, 4.4); for (const h of g.haystacks) worn(...h, 3); worn(43, 15, 12); worn(17, -44, 8, 0.8); worn(g.ghat.center[0], g.ghat.center[1] + 4, 7, 0.8);
  }
  for (const t of w.talabs || []) stamp(t.center[0] - t.rx - 4, t.center[1] - t.ry - 4, t.center[0] + t.rx + 4, t.center[1] + t.ry + 4, 0, (x, y) => { const k = Math.hypot((x - t.center[0]) / (t.rx + 1.8), (y - t.center[1]) / (t.ry + 1.8)); return 0.75 * smooth(1.2, 1.02, k + (noise2(x * 0.7, y * 0.7) - 0.5) * 0.12); });
  for (const p of w.planting?.plants || []) { const [sp, x, y, s] = p, big = !/shrub|flower|grass/.test(sp), r = (big ? 3.3 : 0.9) * s; stamp(x - r * 1.4, y - r * 1.4, x + r * 1.4, y + r * 1.4, 2, (px, py) => (big ? 0.62 : 0.45) * smooth(r * 1.3, r * 0.2, Math.hypot(px - x, py - y) + (noise2(px * 1.4, py * 1.4) - 0.5) * r * 0.5), true); }
  // and soft shade at the feet of the flowers, so they stand in the ground and not on it
  const F = w.planting?.flora, under = (x, y, r, k) => stamp(x - r, y - r, x + r, y + r, 2, (px, py) => k * smooth(r, r * 0.3, Math.hypot(px - x, py - y))); for (const kind of ['genda', 'basanti', 'mogra', 'gudhal', 'tulsi', 'sarson']) { const a = F?.beds?.[kind] || []; for (let i = 0; i < a.length; i += 3) under(a[i], a[i + 1], 0.75 * a[i + 2], 0.5); }
  for (const [kind, x, y, s] of F?.trees || []) under(x, y, (kind === 'nariyal' ? 2.2 : 3.4) * s, kind === 'nariyal' ? 0.3 : 0.5);
  for (const f of w.land.fields || []) { const [x0, y0, x1, y1] = f.rect; stamp(x0 - 1, y0 - 1, x1 + 1, y1 + 1, 3, (x, y) => { const e = Math.min(x - x0, x1 - x, y - y0, y1 - y) + (noise2(x * 0.8, y * 0.8) - 0.5) * 0.7; return (f.crop === 'mustard' ? 1 : 0.5) * (e > 0 ? 1 : 0); }); }
  void sampler; return { data: D, w: W, h: Hh, at: (x, y, ch) => { const i = Math.floor((x - MASK.x0) / sx), j = Math.floor((y - MASK.y0) / sy); return i < 0 || j < 0 || i >= W || j >= Hh ? 0 : D[(j * W + i) * 4 + ch] / 255; } };
}

const COL = { grass: lin('#668938'), lush: lin('#4a7830'), dry: lin('#8f9a4a'), earth: lin('#a98a62'), sand: lin('#cdb88c'), wood: lin('#35602a'), wood2: lin('#4f8034'), rock: lin('#8a7f6c'), bed: lin('#4c5138') };

/** Ground albedo (linear) before the mask: what the mesh vertices and the grass blades share. */
export function groundAlbedo(sampler, x, y, z, slope) {
  const d = sampler.seaDistance(x, y), n = fbm(x * 0.03, y * 0.03, 3), m = noise2(x * 0.11, y * 0.11); let c = mix3(COL.lush, COL.grass, clamp(n * 1.5 - 0.2, 0, 1)); c = mix3(c, COL.dry, 0.36 * smooth(0.52, 0.8, m * 0.5 + n * 0.62));
  const wood = smooth(9, 26, z); if (wood > 0) c = mix3(c, mix3(COL.wood, COL.wood2, noise2(x * 0.05, y * 0.05)), wood);
  const beach = x < -290 && d < 15 ? smooth(15, 8, d) : smooth(4.6, 1.6, d + (m - 0.5) * 2.2); if (d > 0) c = mix3(c, mix3(COL.sand, COL.earth, x < -290 ? 0.12 : 0.45), beach); else c = mix3(COL.sand, COL.bed, smooth(0, -7, d));
  return { c, wood, rock: smooth(0.78, 1.5, slope) * smooth(1.5, 5, z) };
}

/** The blades' colour for a lawn point: the ground's own, a little livelier. */
export function groundColorAt(sampler, mask) {
  return (x, y, out) => { const z = sampler.meshHeight(x, y), { c } = groundAlbedo(sampler, x, y, z, 0), p = mask.at(x, y, 0), q = mix3(c, COL.earth, p * 0.6); if (out?.setRGB) return out.setRGB(...q); return q; };
}

function terrainMaterial(shared, mask) {
  const tex = new THREE.DataTexture(mask.data, mask.w, mask.h, THREE.RGBAFormat); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true; tex.name = 'krishna-ground-mask';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }); mat.name = 'krishna-land'; mat.envMapIntensity = 0.55;
  const box = new THREE.Vector4(MASK.x0, MASK.y0, 1 / (MASK.x1 - MASK.x0), 1 / (MASK.y1 - MASK.y0));
  mat.userData.maskTex = tex;
  return chainCompile(mat, 'krishna-land-v2', (sh) => {
    Object.assign(sh.uniforms, { uMask: { value: tex }, uMaskBox: { value: box }, uRainL: shared?.uRain || { value: 0 } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLand;\nvarying vec2 vLand;\nvarying vec3 vLP;\nvarying vec3 vLN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = aLand; vLP = position; vLN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vLand; varying vec3 vLP; varying vec3 vLN; uniform sampler2D uMask; uniform vec4 uMaskBox; uniform float uRainL; float lH, lR, lFar;
float lh(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float ln2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(lh(vec3(i, 1.0)), lh(vec3(i + vec2(1,0), 1.0)), f.x), mix(lh(vec3(i + vec2(0,1), 1.0)), lh(vec3(i + vec2(1,1), 1.0)), f.x), f.y); }
float lf(vec2 p){ return ln2(p) * 0.55 + ln2(p * 2.13 + 7.1) * 0.29 + ln2(p * 4.4 + 3.7) * 0.16; }
vec2 cell2(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); float h = lh(vec3(i + g, 5.0)); vec2 c = g + 0.5 + 0.42 * vec2(sin(h * 43.0), cos(h * 57.0)) - f; float d = dot(c, c); if (d < a) { a = d; id = h; } } return vec2(sqrt(a), id); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 p = vec2(vLP.x, -vLP.z); float d = length(vViewPosition), near = 1.0 - smoothstep(10.0, 42.0, d), mid = 1.0 - smoothstep(60.0, 260.0, d); lFar = smoothstep(40.0, 200.0, d);
  vec2 uv = (p - uMaskBox.xy) * uMaskBox.zw; vec4 m = all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) ? texture2D(uMask, uv) : vec4(0.0);
  float big = lf(p * 0.21), fine = lf(p * 1.7), grit = lf(p * 9.0), wood = vLand.x, rock = vLand.y;
  vec3 g = diffuseColor.rgb * (0.74 + 0.36 * fine + 0.16 * (big - 0.5)) * mix(1.0, 0.72 + 0.6 * grit, near);
  g = mix(g, g * vec3(1.22, 1.1, 0.72), smoothstep(0.62, 0.82, big) * 0.2);                      // sunlit patches
  lH = fine * 0.05 + grit * 0.03 * near; lR = 0.96;
  // meadow flowers in drifts: white and yellow specks that never outshine the grass
  float drift = smoothstep(0.58, 0.72, lf(p * 0.06 + 31.0)) * (1.0 - wood) * near * smoothstep(0.02, 0.3, vLP.y + 0.6); vec2 fl = cell2(p * 5.2); g = mix(g, fl.y > 0.62 ? vec3(0.78, 0.62, 0.08) : vec3(0.72, 0.7, 0.62), drift * smoothstep(0.13, 0.06, fl.x) * step(0.42, fl.y) * 0.8);
  // forest seen from afar: rounded crowns, light above and shade between. Each size fades out before its cells shrink to a
  // pixel or two (they would boil), and groves of light and shade carry the far slopes instead
  if (wood > 0.01) {
    float px = max(length(dFdx(p)), length(dFdy(p))), kb = 1.0 - smoothstep(0.7, 2.2, px), ks = 1.0 - smoothstep(0.28, 0.85, px); vec2 cr = cell2(p * 0.17 + big), cs = cell2(p * 0.42);
    float grove = lf(p * 0.026 + 3.0), knoll = lf(p * 0.085), crown = 0.46 + (smoothstep(0.78, 0.1, cr.x) - 0.46) * 0.7 * kb + (smoothstep(0.7, 0.1, cs.x) - 0.46) * 0.3 * ks + (smoothstep(0.34, 0.66, grove) - 0.5) * 0.62 + (smoothstep(0.32, 0.68, knoll) - 0.5) * 0.66 * (1.0 - smoothstep(3.0, 8.0, px));
    vec3 leaf = mix(vec3(0.018, 0.05, 0.014), mix(vec3(0.06, 0.135, 0.03), vec3(0.115, 0.175, 0.042), mix(0.5, cr.y, kb)), clamp(crown, 0.0, 1.0)) * (0.9 + 0.2 * mix(0.5, fine, ks)); g = mix(g, leaf, wood * 0.92 * smoothstep(4.0, 26.0, d)); lH += wood * crown * 1.3 * kb * smoothstep(20.0, 60.0, d);
  }
  // rock: tilted beds and moss, breaking through the turf only here and there
  if (rock > 0.01) { float bed = lf(vec2(vLP.y * 0.9 + big * 2.0, (p.x + p.y) * 0.12)), r2 = lf(p * 0.8 + vLP.y); vec3 rk = mix(vec3(0.19, 0.17, 0.135), vec3(0.36, 0.31, 0.235), bed) * (0.7 + 0.6 * r2); rk = mix(rk, vec3(0.1, 0.16, 0.045), smoothstep(0.42, 0.62, r2) * 0.85); float k = rock * smoothstep(0.4, 0.72, lf(p * 0.13 + 7.0) * 0.55 + r2 * 0.35 + rock * 0.25); g = mix(g, rk, k); lH += k * bed * 0.3; }
  // worn earth: ruts and footprints of cattle, straw flecks, grass creeping in from the edges
  float e = smoothstep(0.28, 0.72, m.r + (fine - 0.5) * 0.34 + (grit - 0.5) * 0.16 * near);
  if (e > 0.0) { vec3 er = mix(vec3(0.30, 0.205, 0.125), vec3(0.46, 0.345, 0.225), big * 0.55 + fine * 0.5) * mix(1.0, 0.8 + 0.42 * grit, near); er = mix(er, vec3(0.6, 0.48, 0.28), smoothstep(0.7, 0.8, lf(p * vec2(26.0, 7.0))) * 0.4 * near); g = mix(g, er, e); lH = mix(lH, fine * 0.03 + grit * 0.022 * near, e); lR = mix(lR, 0.98, e); }
  // dressed road stones
  if (m.g > 0.02) { vec2 q = p * vec2(1.25, 1.9); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 c = fract(q), id = floor(q); float j = min(min(c.x, 1.0 - c.x) / 1.25, min(c.y, 1.0 - c.y) / 1.9), s = smoothstep(0.012, 0.035, j + (grit - 0.5) * 0.01); vec3 st = mix(vec3(0.4, 0.27, 0.19), vec3(0.52, 0.4, 0.29), lh(vec3(id, 2.0))) * (0.72 + 0.5 * fine); float k = smoothstep(0.35, 0.6, m.g); g = mix(g, mix(g * 0.6, st, mix(1.0, s, mid)), k); lH = mix(lH, s * 0.05, k); lR = mix(lR, 0.82, k); }
  if (m.a > 0.1) { float row = 0.5 + 0.5 * sin(p.y * 7.4 + fine * 1.4), flo = cell2(p * 6.0).x; vec3 cr = m.a > 0.75 ? mix(vec3(0.12, 0.2, 0.03), vec3(0.72, 0.52, 0.03), smoothstep(0.5, 0.15, flo) * 0.8 + 0.2 * row) : mix(vec3(0.1, 0.17, 0.03), vec3(0.24, 0.32, 0.06), row); g = mix(g, cr * (0.75 + 0.4 * fine), 0.92); lH += row * 0.12; }
  g *= 1.0 - 0.5 * m.b;                                                                             // leaf litter and standing shade under the trees
  // the wet margin of the river and the sea
  float wet = smoothstep(-0.98, -1.3, vLP.y + (fine - 0.5) * 0.16) + 0.65 * clamp(uRainL, 0.0, 1.0) * smoothstep(0.5, 0.95, vLN.y); wet = clamp(wet, 0.0, 1.0); g *= 1.0 - 0.45 * wet; lR = mix(lR, 0.42, wet);
  diffuseColor.rgb = g;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = lR;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 vp = -vViewPosition, dx = dFdx(vp), dy = dFdy(vp), r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1), k = 1.0 - smoothstep(180.0, 700.0, length(vp)); vec3 q = abs(dt) * normal - sign(dt) * (dFdx(lH) * r1 + dFdy(lH) * r2) * k; if (dot(q, q) > 1e-16) normal = normalize(q); }`);
  });
}

export function buildKrishnaTerrain(viewer, spec, sampler, shared) {
  const { X, Y, Z, nx, ny } = sampler, n = nx * ny, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), land = new Float32Array(n * 2), idx = [], walk = [], [wx0, wy0, wx1, wy1] = spec.walkBounds;
  const mask = paintGroundMask(spec, sampler);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = j * nx + i, a = Math.max(0, i - 1), b = Math.min(nx - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(ny - 1, j + 1), sx = (Z[j * nx + b] - Z[j * nx + a]) / (X[b] - X[a]), sy = (Z[d * nx + i] - Z[c * nx + i]) / (Y[d] - Y[c]), l = Math.hypot(sx, sy, 1);
    pos[o * 3] = X[i]; pos[o * 3 + 1] = Z[o]; pos[o * 3 + 2] = -Y[j]; nor[o * 3] = -sx / l; nor[o * 3 + 1] = 1 / l; nor[o * 3 + 2] = sy / l;
    const g = groundAlbedo(sampler, X[i], Y[j], Z[o], Math.hypot(sx, sy)); col.set(g.c, o * 3); land[o * 2] = g.wood; land[o * 2 + 1] = g.rock;
  }
  let cut = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const mx = (X[i] + X[i + 1]) / 2, my = (Y[j] + Y[j + 1]) / 2; if (sampler.inHole(mx, my)) { cut++; continue; }
    const o = j * nx + i, a = o, b = o + 1, c = o + nx, d = o + nx + 1; idx.push(a, b, c, b, d, c);
    if (mx > wx0 - 4 && mx < wx1 + 4 && my > wy0 - 4 && my < wy1 + 4) for (const q of [a, b, c, b, d, c]) walk.push(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aLand', new THREE.BufferAttribute(land, 2)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); geo.computeBoundingSphere();
  const mat = terrainMaterial(shared, mask), mesh = new THREE.Mesh(geo, mat); mesh.name = 'vlc-valley-terrain'; mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false; mesh.userData.noSpeckCull = true;
  const walkGeometry = new THREE.BufferGeometry(); walkGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(walk), 3));
  // the river turns a wader back at knee depth: a low unseen wall, well under the bridge deck and the ghat steps
  const W = []; for (const ln of spec.krishnaWorld.land.wade || []) for (let i = 0; i < ln.length - 1; i++) { const [ax, ay] = ln[i], [bx, by] = ln[i + 1], lo = -3.4, hi = -0.62; W.push(ax, lo, -ay, bx, lo, -by, bx, hi, -by, ax, lo, -ay, bx, hi, -by, ax, hi, -ay); }
  const barrierGeo = new THREE.BufferGeometry(); barrierGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(W), 3));
  const group = new THREE.Group(); group.name = 'krishna-land'; group.add(mesh);
  return {
    group, mesh, mask, walkGeometry, waterColliderGeos: { 'lago-sereno': { barrierGeo, iceFloorGeo: null } }, terrainMat: mat, mountainMat: null, embMat: null, terrainFreezeUniforms: {}, telemetry: { tris: idx.length / 3, cut, grid: [nx, ny] },
    updateLighting() {}, updateFreeze() {}, setMountainDebug() {}, dispose() { geo.dispose(); walkGeometry.dispose(); mat.userData.maskTex.dispose(); mat.dispose(); group.removeFromParent(); },
  };
}
