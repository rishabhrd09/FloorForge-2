// Dream Lake City — townscape: the Bhojtal Lakeview Promenade and Borgo Sereno (spec: dream.townscape).
//
//   * Bhojtal Lakeview Promenade (Bhopal's Upper Lake / Boat Club waterfront) on the verge between the south promenade
//     and Lago Sereno: a stone quay with a balustrade, heritage lamp standards, benches that face the water, planted
//     beds and avenue trees, three semicircular belvederes, water steps and a little boat club with a timber pontoon,
//     pedal boats and rowing boats that ride the swell.
//   * Borgo Sereno: a small Mediterranean village square beside the south shore campanile: whitewashed and warm-ochre
//     houses with painted shutters, balconies and flower boxes, a five-bay round-arch loggia, a raised lane reached by
//     broad steps, pebble and flagstone paving, a Roman basin fountain, bougainvillea, a bakery-gelateria with tables
//     under a plane tree and a bookshop. Round arches, flat lintels, flat roofs and low clay-tile roofs only.
//
// Budget: the massing (quay, paving, walls, roofs, rails) is folded into the districts' / villas' / paths' own static
// draws (lime-wash, limestone, clay tile, teak, flagstone, pebble), so it costs no draw call. Everything finer lives in
// one detail group per area (< 12 draws each) that is shown only near the area (hysteresis) and gives its GPU buffers
// back when hidden. Materials reuse the city's programs (plain vertex-colour PBR, the villas' spray cards, the palaces'
// fountain water); only the glow, leaf and awning patches are this module's own (compiled at boot via prewarm).
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Frame2D, addBeam, addRotBox, addSphere, buildBucketGeo, faceNormal, makeBucket, pushQuad, pushTri, s2t } from '../lake-city/geo.js';
import { addCrossedCard, calibratedRgb, chainCompile, getHeritageSandstoneTex, getNeutralTex, patchWindCloth } from '../lake-city/pbr.js';
import { mulberry32 } from '../util.js';
import { matchBatch, sprayMaterial, swayMaterial } from './botanical.js';
import { DL } from './veg-atlas.js';
import { buildContactShade } from './contact-shade.js';
import { buildDreamClump, buildDreamSpecies, buildPergolaVine } from './veg-species.js';

const cr = (h, k = 1) => calibratedRgb(h, k);
const C = {
  white: cr('#f3efe6'), whiteWarm: cr('#efe6d6'), ochre: cr('#dcae76'), rose: cr('#deb3a0'), yellow: cr('#e8cd8c'), palazzo: cr('#d6a079'),
  stone: cr('#e4d9c5'), stoneWarm: cr('#d8c8ac'), stoneDark: cr('#a59783'), travertine: cr('#ddd1bb'), quay: cr('#bfb39d'), quayWet: cr('#6d6a5d'),
  soil: cr('#55473a'), flag: cr('#c8bca6'), pebble: cr('#e2dacb'), rustic: cr('#b9ab93'),
  vintage: cr('#5b7c99'), monsoon: cr('#3e5f78'), peacock: cr('#1f6f78'), sage: cr('#8a9a78'), terracotta: cr('#b4643c'), clay: cr('#9a5232'),
  iron: cr('#25292b'), ironGreen: cr('#2f3d36'), bronze: cr('#8a6a3a'), brass: cr('#c4993f'), teak: cr('#9b6940'), teakDark: cr('#5e3d24'), oak: cr('#c39a6b'),
  frame: cr('#f1ede4'), linen: cr('#f2ece0'), cream: cr('#ece3cf'), marble: cr('#eeeae2'), terrazzo: cr('#e2d8c6'), plaster: cr('#efe6d6'),
  leaf: cr('#4b7a33'), leafDark: cr('#35582a'), leafLight: cr('#6f9a44'), olive: cr('#7d8f62'), oliveDark: cr('#5d6e48'), hedge: cr('#3f6a2e'),
  boug: cr('#d2307e'), bougPink: cr('#e8679f'), bougDeep: cr('#b0225f'), geranium: cr('#d0352c'), geraniumPink: cr('#e0628a'), jasmine: cr('#f5f2e8'),
  marigold: cr('#f0a020'), lavender: cr('#8f80c2'), lemon: cr('#e6c23a'), bread: cr('#c98d4a'), breadDark: cr('#9a6232'),
  red: cr('#b8342c'), boatWhite: cr('#f2f1ec'), boatBlue: cr('#2e6f96'), hull: cr('#7a4a2c'), rope: cr('#b49a6a'),
  bulb: [1.0, 0.8, 0.52], lantern: [1.0, 0.72, 0.4], winGlow: [0.22, 0.16, 0.1], shopGlow: [0.34, 0.25, 0.15], dial: [0.5, 0.46, 0.38],
};
const SHUTTER = { sage: C.sage, vintage: C.vintage, peacock: C.peacock, monsoon: C.monsoon };
const TONE = { white: C.white, ochre: C.ochre, rose: C.rose, yellow: C.yellow, palazzo: C.palazzo };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const DETAIL_NEAR = 84, DETAIL_FAR = 98;   // an area's detail is shown inside NEAR, hidden beyond FAR (metres)

// ---- small geometry helpers (plan coordinates in, scene coordinates into the bucket) --------------------------------
const pushV = (out, p, n, c, u = 0, v = 0) => {
  out.pos.push(p[0], p[2], -p[1]); out.nor.push(n[0], n[2], -n[1]); out.uv.push(u, v); out.col.push(c[0], c[1], c[2]);
};
function lathe(out, cx, cy, z0, prof, segs, col, rot = 0) {
  const n = prof.length, nrm = [], vAt = [0];
  for (let i = 0; i < n; i++) {
    const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)];
    const dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz) || 1;
    nrm.push([dz / l, -dr / l]);
    if (i) vAt.push(vAt[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  }
  for (let j = 0; j < segs; j++) {
    const a0 = rot + (j / segs) * Math.PI * 2, a1 = rot + ((j + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    for (let i = 0; i < n - 1; i++) {
      const ra = prof[i][0], rb = prof[i + 1][0], za = z0 + prof[i][1], zb = z0 + prof[i + 1][1];
      const na = nrm[i], nb = nrm[i + 1];
      const p00 = [cx + c0 * ra, cy + s0 * ra, za], p01 = [cx + c1 * ra, cy + s1 * ra, za];
      const p10 = [cx + c0 * rb, cy + s0 * rb, zb], p11 = [cx + c1 * rb, cy + s1 * rb, zb];
      const n00 = [c0 * na[0], s0 * na[0], na[1]], n01 = [c1 * na[0], s1 * na[0], na[1]];
      const n10 = [c0 * nb[0], s0 * nb[0], nb[1]], n11 = [c1 * nb[0], s1 * nb[0], nb[1]];
      const u0 = j / segs, u1 = (j + 1) / segs;
      if (ra > 1e-4) { pushV(out, p00, n00, col, u0, vAt[i]); pushV(out, p01, n01, col, u1, vAt[i]); pushV(out, p11, n11, col, u1, vAt[i + 1]); }
      if (rb > 1e-4) { pushV(out, p00, n00, col, u0, vAt[i]); pushV(out, p11, n11, col, u1, vAt[i + 1]); pushV(out, p10, n10, col, u0, vAt[i + 1]); }
    }
  }
}
function tube(out, pts, radius, sides, col) {
  const rings = [], r0 = Array.isArray(radius) ? radius[0] : radius, r1 = Array.isArray(radius) ? radius[1] : radius;
  for (let i = 0; i < pts.length; i++) {
    radius = r0 + ((r1 - r0) * i) / Math.max(1, pts.length - 1);   // [r0, r1]: tapers along the run (vine stems)
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const up = Math.abs(tz) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    let bx = ty * up[2] - tz * up[1], by = tz * up[0] - tx * up[2], bz = tx * up[1] - ty * up[0];
    const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
    const nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx;
    const ring = [];
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      const d = [bx * ca + nx * sa, by * ca + ny * sa, bz * ca + nz * sa];
      ring.push([[pts[i][0] + d[0] * radius, pts[i][1] + d[1] * radius, pts[i][2] + d[2] * radius], d]);
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][(k + 1) % sides], d = rings[i + 1][(k + 1) % sides], e = rings[i + 1][k];
      pushV(out, a[0], a[1], col); pushV(out, b[0], b[1], col); pushV(out, d[0], d[1], col);
      pushV(out, a[0], a[1], col); pushV(out, d[0], d[1], col); pushV(out, e[0], e[1], col);
    }
  }
}
// Quad a-b-c-d with its normal turned towards `hint` (plan vector); uvs optional.
function quad(out, a, b, c, d, col, hint, uvs = null) {
  let n = faceNormal(a, b, c);
  const U = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
  if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) {
    n = [-n[0], -n[1], -n[2]];
    pushTri(out, a, c, b, n, U[0], U[2], U[1], col); pushTri(out, a, d, c, n, U[0], U[3], U[2], col);
  } else {
    pushTri(out, a, b, c, n, U[0], U[1], U[2], col); pushTri(out, a, c, d, n, U[0], U[2], U[3], col);
  }
}
function tri(out, a, b, c, n, col) {
  const g = faceNormal(a, b, c);
  if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0) pushTri(out, a, c, b, n, [0.5, 0], [0.5, 1], [0, 0.5], col);
  else pushTri(out, a, b, c, n, [0.5, 0], [0, 0.5], [0.5, 1], col);
}
const norm2 = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

// ---- sign atlas: painted boards in a 2 x 8 grid of 256 x 64 slots (4:1) on one 512 px canvas ------------------------
const SIGNS = [
  { text: 'SERENO BOAT CLUB', sub: 'pedal boats · rowing · lake tours', bg: '#1f6f78', fg: '#f4efe2' },
  { text: 'FORNO & GELATERIA', sub: 'Sereno · since the old days', bg: '#f1e8d6', fg: '#46627c' },
  { text: 'LIBRERIA DEL LAGO', sub: 'books & flowers', bg: '#2c4a5e', fg: '#f1e6cf' },
  { text: 'BORGO SERENO', sub: 'Piazza della Fontana', bg: '#f3eee4', fg: '#7a4a2c' },
  { text: 'TICKETS · BOAT HIRE', sub: 'half hour · hour · sunset row', bg: '#f4efe2', fg: '#1f6f78' },
  { text: 'TEATRINO DEL LAGO', sub: 'readings · music · sunset', bg: '#e8dfcd', fg: '#5a4a38', stone: true },
  { text: 'BIRCHWOOD MEADOW', sub: 'boardwalk · spring rill · picnic lawn', bg: '#4a3a28', fg: '#efe4cc' },
  { text: 'SPIAGGIA DI CRISTALLO', sub: 'cove beach · sun deck', bg: '#f2ece0', fg: '#2e6f96' },
  { text: 'KADAMBA GROVE', sub: 'the path to the torana', bg: '#e6d6b8', fg: '#6a4a2a', stone: true },
];
const SLOT_W = 256, SLOT_H = 64;
function makeSignAtlas() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d');
  if (!g) return null;
  SIGNS.forEach((s, i) => {
    const x = (i % 2) * SLOT_W, y = Math.floor(i / 2) * SLOT_H;
    g.fillStyle = s.bg; g.fillRect(x, y, SLOT_W, SLOT_H);
    g.strokeStyle = s.fg; g.globalAlpha = s.stone ? 0.5 : 0.85; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, SLOT_W - 10, SLOT_H - 10); g.globalAlpha = 1;
    g.fillStyle = s.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 25px Georgia, "Times New Roman", serif';
    g.fillText(s.text, x + SLOT_W / 2, y + 27, SLOT_W - 22);
    g.font = 'italic 12px Georgia, "Times New Roman", serif';
    g.fillText(s.sub, x + SLOT_W / 2, y + 49, SLOT_W - 30);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildTownscape(ctx) {
  const { lc, viewer, dream, shared } = ctx;
  const town = dream?.townscape;
  if (!town?.promenade || !town?.borgo) return null;
  const group = new THREE.Group();
  group.name = 'dream-townscape';
  const rnd = mulberry32(73021);
  // Dream leaf system: cushions, posies, pots, lavender and bougainvillea become leaf-card clumps (veg-species
  // buildDreamClump) baked into the city's static foliage batch; their old triangles still run into townJunk so every
  // later random draw stays put
  const dreamTown = [], townJunk = makeBucket();
  let quietPosy = false;
  const tintOf = (pal) => { const a = [0, 1, 2].map((c) => pal.reduce((t, q) => t + q[c], 0) / pal.length); return a.map((c) => Math.min(1, (c / Math.max(1e-3, a[1])) * 0.6)); };
  const bloomTint = (c) => { const m = Math.max(1e-3, ...c); return c.map((q) => q / m); };
  let quietClump = false;
  const dClump = (P) => { if (!quietClump) dreamTown.push({ dreamGeo: buildDreamClump({ seed: 8300 + dreamTown.length * 17, ...P }) }); };

  // shell buckets (folded into the city's static draws)
  const S = { ww: makeBucket(), stone: makeBucket(), rustic: makeBucket(), roof: makeBucket(), flag: makeBucket(), pebble: makeBucket(), teak: makeBucket(), sand: makeBucket(), kad: makeBucket() };
  const walk = [], obst = [];
  const W3 = (arr, p) => arr.push(p[0], p[2], -p[1]);
  const walkTri = (a, b, c) => { W3(walk, a); W3(walk, b); W3(walk, c); };
  const walkQuad = (a, b, c, d) => { walkTri(a, b, c); walkTri(a, c, d); };
  const obstWall = (a, b, z0, z1) => {
    const p = [a[0], a[1], z0], q = [b[0], b[1], z0], r = [b[0], b[1], z1], s = [a[0], a[1], z1];
    for (const x of [p, q, r, p, r, s]) W3(obst, x);
  };
  const obstLoop = (pts, z0, z1, closed = true) => { for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) obstWall(pts[i], pts[(i + 1) % pts.length], z0, z1); };
  // every free-standing thing that stops a walker also darkens the ground it stands on (callers start 0.2 m below it)
  const feet = [];
  const standsAt = (x, y, z0, hx, hy, yaw, round) => { if (Math.max(hx, hy) < 1.4) feet.push({ x, y, z: z0 + 0.2, hx, hy, yaw, round, k: 0.5 }); };
  const obstRot = (cx, cy, hx, hy, yaw, z0, z1) => {
    standsAt(cx, cy, z0, hx, hy, yaw, false);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    obstLoop([[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([u, v]) => [cx + u * c - v * s, cy + u * s + v * c]), z0, z1);
  };
  const obstCircle = (cx, cy, r, z0, z1, n = 12) => {
    standsAt(cx, cy, z0, r, r, 0, true);
    obstLoop(Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * 6.2832) * r, cy + Math.sin((i / n) * 6.2832) * r]), z0, z1);
  };

  // shell quad with world-tiled uvs: floors by plan xy, walls by (along a->b, z)
  const sq = (bk, a, b, c, d, col, hint, tile = 2) => {
    const flat = Math.abs(hint[2]) > 0.7;
    let uvs;
    if (flat) uvs = [a, b, c, d].map((p) => [p[0] / tile, p[1] / tile]);
    else {
      let tx = b[0] - a[0], ty = b[1] - a[1];
      if (Math.hypot(tx, ty) < 1e-6) { tx = c[0] - d[0]; ty = c[1] - d[1]; }
      [tx, ty] = norm2(tx, ty);
      uvs = [a, b, c, d].map((p) => [(p[0] * tx + p[1] * ty) / tile, p[2] / tile]);
    }
    quad(bk, a, b, c, d, col, hint, uvs);
  };
  const UP = [0, 0, 1], DOWN = [0, 0, -1];
  const ftri = (bk, a, b, c, col, tile) => {   // upward-facing floor triangle with plan-tiled uvs
    const n = faceNormal(a, b, c), uv = (p) => [p[0] / tile, p[1] / tile];
    if (n[2] >= 0) pushTri(bk, a, b, c, n, uv(a), uv(b), uv(c), col); else pushTri(bk, a, c, b, [-n[0], -n[1], -n[2]], uv(a), uv(c), uv(b), col);
  };
  // A dressed stone block in frame f with chamfered top edges (bevel b), world-tiled uvs (the heritage ashlar maps run
  // their courses along v = height); `ao` darkens the foot of the four faces (damp, soil splash).
  const bevelBox = (bk, f, u0, v0, w0, u1, v1, w1, b, col, tile = 3, ao = 1) => {
    const inv = 1 / tile, cB = mul(col, ao), wb = w1 - b;
    const cs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], ins = [[u0 + b, v0 + b], [u1 - b, v0 + b], [u1 - b, v1 - b], [u0 + b, v1 - b]];
    const p = (q, w) => f.pt(q[0], q[1], w);
    for (let i = 0; i < 4; i++) {
      const a = cs[i], c = cs[(i + 1) % 4], ia = ins[i], ic = ins[(i + 1) % 4], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const nu = (c[1] - a[1]) / L, nv = -(c[0] - a[0]) / L, n = [nu * f.c - nv * f.s, nu * f.s + nv * f.c, 0];
      const r0 = (i % 2 ? v0 : u0) * inv, r1 = r0 + L * inv;
      pushQuad(bk, p(a, w0), p(c, w0), p(c, wb), p(a, wb), n, [r0, w0 * inv], [r1, w0 * inv], [r1, wb * inv], [r0, wb * inv], cB, cB, col, col);
      const nb = [n[0] * 0.7, n[1] * 0.7, 0.7];
      pushQuad(bk, p(a, wb), p(c, wb), p(ic, w1), p(ia, w1), nb, [r0, wb * inv], [r1, wb * inv], [r1, w1 * inv], [r0, w1 * inv], mul(col, 1.03));
    }
    const t = ins.map((q) => p(q, w1));
    pushQuad(bk, t[0], t[1], t[2], t[3], UP, ...t.map((q) => [q[0] * inv, q[1] * inv]), col);
  };
  // rescale the uvs a builder just added (lathe uvs run 0..1 around and in metres up; the ashlar maps want metres / 3)
  const uvScale = (bk, from, su, sv) => { for (let i = from; i < bk.uv.length; i += 2) { bk.uv[i] *= su; bk.uv[i + 1] *= sv; } };

  // ---- areas: one detail group each, culled by distance with hysteresis ----------------------------------------------
  const areas = [];
  const mkArea = (name, nearR = DETAIL_NEAR, farR = DETAIL_FAR) => {
    const detail = new THREE.Group();
    detail.name = `dream-town-${name}-detail`;
    group.add(detail);
    const a = {
      name, detail, near: true, pts: [], nearR, farR, plants: [],
      B: { plain: makeBucket(), stone: makeBucket(), glow: makeBucket(), skin: makeBucket(), leaf: makeBucket(), card: makeBucket(), cloth: makeBucket(), sign: makeBucket() },
      W: { pos: [], uv: [], kp: [] },
      inst: { baluster: [], chair: [], table: [], pedal: [], row: [] },
      boats: [],
    };
    areas.push(a);
    return a;
  };
  const PA = mkArea('promenade');
  // virtual lights (the engine's pooled point lights pick the nearest)
  const lightDefs = [], lightNight = [], lightDay = [];
  function lightAt(p, color, distance, night, day = 0, priority = 0.5) {
    lightDefs.push({ pos: s2t(p[0], p[1], p[2]), color, distance, decay: 1.4, intensity: 0, priority });
    lightNight.push(night); lightDay.push(day);
  }
  const BA = mkArea('borgo');

  // ---- shared detail pieces (bucket first) ---------------------------------------------------------------------------
  // Leaf fan and bougainvillea masses on the wind-sway leaf material (uv.y carries the sway weight)
  function leaf(bk, base, dir, len, wid, col, droop = 0.25) {
    const dl = Math.hypot(...dir); dir = dir.map((q) => q / dl);
    const sl = Math.hypot(dir[0], dir[1]) || 1;
    const sx = (-dir[1] / sl) * wid, sy = (dir[0] / sl) * wid;
    const tip = [base[0] + dir[0] * len, base[1] + dir[1] * len, base[2] + dir[2] * len - len * droop];
    const mid = [base[0] + dir[0] * len * 0.45, base[1] + dir[1] * len * 0.45, base[2] + dir[2] * len * 0.45 + 0.01];
    const l1 = [mid[0] + sx, mid[1] + sy, mid[2]], l2 = [mid[0] - sx, mid[1] - sy, mid[2]];
    const n1 = faceNormal(base, l1, tip), nn = n1[2] < 0 ? [-n1[0], -n1[1], -n1[2]] : n1;
    const nb = [nn[0] * 0.5 + dir[0] * 0.3, nn[1] * 0.5 + dir[1] * 0.3, nn[2] * 0.5 + 0.5];
    tri(bk, base, l1, tip, nb, col); tri(bk, base, tip, l2, nb, col);
  }
  // a rounded leafy mass (shrub, ground cover, hedge cushion); `pal` = colours
  function cushion(bk, cx, cy, cz, rx, ry, h, n, pal, flowers = null, cardBk = null) {
    const fl = flowers && cardBk ? flowers : null;
    dClump({ x: cx, y: cy, z: cz - h * 0.25, rx: rx * 1.05, ry: ry * 1.05, h: h * 1.15, tint: tintOf(pal), cells: [DL.small], density: 1.1, flowerCell: fl ? DL.floret : undefined, flowerTint: fl ? bloomTint(fl[0]) : undefined, flowerShare: 0.3 });
    bk = townJunk;
    for (let k = 0; k < n; k++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
      const ex = Math.cos(a) * rr, ey = Math.sin(a) * rr, top = Math.sqrt(Math.max(0, 1 - rr * rr));
      const base = [cx + ex * rx, cy + ey * ry, cz + top * h * (0.55 + rnd() * 0.45)];
      const d = rnd() * Math.PI * 2, len = 0.12 + rnd() * 0.09;
      const tip = [base[0] + Math.cos(d) * len, base[1] + Math.sin(d) * len, base[2] + (rnd() - 0.3) * 0.08];
      const w = 0.05 + rnd() * 0.03, sx = -Math.sin(d) * w, sy = Math.cos(d) * w;
      const mid = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2, (base[2] + tip[2]) / 2 + 0.015];
      const col = pal[Math.floor(rnd() * pal.length)];
      const nrm = [ex * 0.45, ey * 0.45, 0.9];
      tri(bk, base, [mid[0] + sx, mid[1] + sy, mid[2]], tip, nrm, col);
      tri(bk, base, tip, [mid[0] - sx, mid[1] - sy, mid[2]], nrm, col);
    }
    if (flowers && cardBk) {
      // clustered blooms: a few tight posies per cushion, each a bunch of small sprays over its own leaves
      const nf = Math.max(1, Math.round(n / 16));
      quietPosy = true;
      for (let k = 0; k < nf; k++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.7;
        posy(bk, cardBk, cx + Math.cos(a) * rr * rx, cy + Math.sin(a) * rr * ry, cz + h * (0.45 + rnd() * 0.25), flowers[Math.floor(rnd() * flowers.length)], 0.8 + rnd() * 0.4);
      }
      quietPosy = false;
    }
  }
  // a lumpy leafy blob (radial noise on a low sphere): dark beneath, lighter on top, held still (uv.y = sway 0.05) —
  // the solid core of a vine mass or a tree crown that loose leaves then fringe
  function lumpy(bk, x, y, z, rx, ry, rz, su, sv, cDark, cLight) {
    const u0 = bk.uv.length;
    addSphere(bk, x, y, z, rx, ry, rz, su, sv, cDark);
    for (let i = u0 / 2; i < bk.uv.length / 2; i++) {
      const px = bk.pos[i * 3], py = bk.pos[i * 3 + 1], pz = bk.pos[i * 3 + 2], cx = x, cy = z, cz = -y;   // scene space
      const nz = Math.sin(px * 7.1 + pz * 3.3) * Math.sin(pz * 6.3 - px * 2.1) + Math.sin(py * 11.0 + px * 4.0) * 0.5;
      const k = 1 + nz * 0.16;
      bk.pos[i * 3] = cx + (px - cx) * k; bk.pos[i * 3 + 1] = cy + (py - cy) * k; bk.pos[i * 3 + 2] = cz + (pz - cz) * k;
      const up = Math.max(0, Math.min(1, ((py - cy) / rz) * 0.5 + 0.5)), t = 0.62 + 0.3 * up + nz * 0.07;
      for (let c = 0; c < 3; c++) bk.col[i * 3 + c] = (cDark[c] * (1 - up) + cLight[c] * up) * t;
      bk.uv[i * 2 + 1] = 0.05;
    }
  }
  // a posy: 3-4 small crossed sprays bunched round one point, rising out of a ring of leaves (reads as one plant in bloom)
  function posy(leafBk, cardBk, x, y, z, col, s = 1) {
    if (!quietPosy) dClump({ x, y, z: z - 0.07 * s, rx: 0.12 * s, ry: 0.12 * s, h: 0.17 * s, core: false, tint: [0.4, 0.58, 0.3], cells: [DL.small], card: 0.16 * s, density: 1.6, flowerCell: DL.floret, flowerTint: bloomTint(col), flowerShare: 0.7 });
    leafBk = townJunk;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + rnd() * 0.6;
      leaf(leafBk, [x, y, z - 0.02], [Math.cos(a), Math.sin(a), 0.45], 0.13 * s, 0.04 * s, k % 2 ? C.leaf : C.leafDark, 0.35);
    }
    // flower heads as real petals (solid, lit like the leaves; no alpha card that turns dark against the light)
    const m = 4 + (rnd() < 0.5 ? 1 : 0);
    for (let k = 0; k < m; k++) {
      const a = rnd() * Math.PI * 2, d = (0.02 + rnd() * 0.07) * s, tone = 0.9 + rnd() * 0.2;
      const hx = x + Math.cos(a) * d, hy = y + Math.sin(a) * d, hz = z + (0.03 + rnd() * 0.08) * s;
      bloom(leafBk, hx, hy, hz, (0.035 + rnd() * 0.02) * s, mul(col, tone), rnd() * 6.28, (rnd() - 0.5) * 0.5);
      if (k < 2) tri(leafBk, [x + Math.cos(a + 1.6) * 0.01, y + Math.sin(a + 1.6) * 0.01, z - 0.04], [x - Math.cos(a + 1.6) * 0.01, y - Math.sin(a + 1.6) * 0.01, z - 0.04], [hx, hy, hz - 0.01], [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.9], C.leafDark);
    }
    void cardBk;
  }
  // one open flower: a fan of 6 petals round a darker eye, tipped by `tilt`
  function bloom(bk, x, y, z, r, col, rot = 0, tilt = 0) {
    const eye = [x, y, z + r * 0.25], tx = Math.cos(rot) * tilt, ty = Math.sin(rot) * tilt, nrm = [tx, ty, 1];
    for (let q = 0; q < 6; q++) {
      const b0 = rot + (q / 6) * Math.PI * 2, b1 = b0 + Math.PI / 3, bm = b0 + Math.PI / 6;
      const P = (b, rr, lift) => [x + Math.cos(b) * rr, y + Math.sin(b) * rr, z + lift + (Math.cos(b) * tx + Math.sin(b) * ty) * rr];
      tri(bk, eye, P(b0 + 0.18, r * 0.55, 0.01), P(bm, r, 0.02 * (q % 2)), nrm, col);
      tri(bk, eye, P(bm, r, 0.02 * (q % 2)), P(b1 - 0.18, r * 0.55, 0.01), nrm, mul(col, 0.94));
    }
    tri(bk, [x - r * 0.18, y - r * 0.12, z + r * 0.3], [x + r * 0.18, y - r * 0.12, z + r * 0.3], [x, y + r * 0.2, z + r * 0.3], UP, mul(col, 0.55));
  }
  function bougClump(bk, cx, cy, cz, spread, nLeaves, nSprays, droop = false) {
    const bh = droop ? 0.4 + spread * 0.8 : 0.3 + spread * 0.4;
    dClump({ x: cx, y: cy, z: cz - (droop ? bh * 0.8 : bh * 0.45), rx: spread, ry: spread, h: bh, core: false, tint: [0.36, 0.5, 0.24], cells: [DL.small], density: 0.85, flowerCell: DL.bract, flowerTint: [[1, 0.85, 0.95], [1, 0.72, 0.9], [0.92, 0.6, 0.86]][dreamTown.length % 3], flowerShare: 0.6, droop: droop ? 0.6 : 0 });
    bk = townJunk;
    for (let k = 0; k < nLeaves; k++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * spread;
      const base = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, cz + (rnd() - 0.3) * 0.3 - (droop ? rnd() * 1.0 : 0)];
      const d = rnd() * Math.PI * 2, len = 0.14 + rnd() * 0.1;
      const tip = [base[0] + Math.cos(d) * len, base[1] + Math.sin(d) * len, base[2] + (rnd() - 0.5) * 0.14];
      const w = 0.07 + rnd() * 0.03, sx = -Math.sin(d) * w, sy = Math.cos(d) * w;
      const mid = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2, (base[2] + tip[2]) / 2 + 0.02];
      const q = rnd(), col = q < 0.32 ? C.leaf : q < 0.42 ? C.leafLight : q < 0.5 ? C.leafDark : q < 0.75 ? C.boug : q < 0.92 ? C.bougPink : C.bougDeep;
      const ox = base[0] - cx, oy = base[1] - cy, ol = Math.hypot(ox, oy) || 1, nrm = [(ox / ol) * 0.45, (oy / ol) * 0.45, 0.9];
      tri(bk, base, [mid[0] + sx, mid[1] + sy, mid[2]], tip, nrm, col);
      tri(bk, base, tip, [mid[0] - sx, mid[1] - sy, mid[2]], nrm, col);
    }
    for (let k = 0; k < nSprays * 6; k++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * spread * 1.05;
      const o = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, cz + (rnd() - 0.2) * 0.25 - (droop ? rnd() * 0.9 : 0)];
      const col = rnd() < 0.55 ? C.boug : rnd() < 0.7 ? C.bougPink : C.bougDeep, sp = rnd() * 6.28;
      for (let b = 0; b < 3; b++) {
        const d = sp + (b * Math.PI * 2) / 3, L = 0.075 + rnd() * 0.02, w = 0.045;
        const tip = [o[0] + Math.cos(d) * L, o[1] + Math.sin(d) * L, o[2] + 0.025];
        const m = [o[0] + Math.cos(d) * L * 0.5, o[1] + Math.sin(d) * L * 0.5, o[2] + 0.02];
        const sx = -Math.sin(d) * w, sy = Math.cos(d) * w, nrm = [Math.cos(d) * 0.3, Math.sin(d) * 0.3, 0.95];
        tri(bk, o, [m[0] + sx, m[1] + sy, m[2]], tip, nrm, col);
        tri(bk, o, tip, [m[0] - sx, m[1] - sy, m[2]], nrm, col);
      }
    }
  }
  // terracotta pot with a plant: 'geranium' | 'boxball' | 'lemon' | 'lavender'
  function pot(A, x, y, z, r, h, plant, potCol = C.terracotta) {
    lathe(A.B.plain, x, y, z, [[r * 0.72, 0], [r * 0.9, h * 0.8], [r, h * 0.86], [r, h], [r * 0.9, h * 0.97], [r * 0.86, h * 0.9]], 10, potCol);
    lathe(A.B.plain, x, y, z + h * 0.9, [[r * 0.86, 0], [0, 0.01]], 8, mul(C.soil, 0.8));
    const top = z + h * 0.9;
    // Dream leaf clumps; the old leaves (and the lemon's stem and fruit) run into townJunk so later draws stay put
    if (plant === 'geranium') dClump({ x, y, z: top - 0.03, rx: r * 1.05, ry: r * 1.05, h: r * 1.2, tint: [0.4, 0.56, 0.3], cells: [DL.small], card: Math.min(0.24, r * 0.75), density: 1.3, flowerCell: DL.floret, flowerTint: [1, 0.16, 0.14], flowerShare: 0.7 });
    else if (plant === 'boxball') dClump({ x, y, z: top - 0.02, rx: r * 1.1, ry: r * 1.1, h: r * 2.0, ball: true, tint: [0.36, 0.56, 0.28] });
    else if (plant === 'lemon') {
      const sp = buildDreamSpecies('potted_lemon', 9400 + dreamTown.length * 7);
      for (const g of sp.lods || []) g?.dispose();
      const geo = sp.parts.leaves;
      geo.applyMatrix4(new THREE.Matrix4().compose(s2t(x, y, top - 0.02), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((x * 12.9898 + y * 78.233) % 1) * 6.283), new THREE.Vector3(1, 1, 1)));
      dreamTown.push({ dreamGeo: geo });
    }
    const keepA = A;
    if (plant !== 'lavender') { A = { ...A, B: { ...A.B, plain: townJunk, leaf: townJunk } }; quietClump = true; }
    if (plant === 'geranium') {
      cushion(A.B.leaf, x, y, top, r * 0.95, r * 0.95, r * 0.7, 26, [C.leaf, C.leafDark, C.leafLight]);
      const pc = rnd() < 0.5 ? C.geranium : C.geraniumPink;
      quietPosy = true;
      for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.28 + rnd(); posy(A.B.leaf, A.B.card, x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, top + r * 0.45, pc, r * 4.2); }
      quietPosy = false;
    } else if (plant === 'lavender') {
      lavender(A, x, y, top, r * 0.95, 18);
    } else if (plant === 'boxball') {
      cushion(A.B.leaf, x, y, top + r * 0.2, r * 1.05, r * 1.05, r * 1.6, 70, [C.hedge, C.leafDark, C.leaf]);
    } else if (plant === 'lemon') {
      addBeam(A.B.plain, [x, y, top], [x, y, top + 0.75], 0.025, C.teakDark, 5);
      cushion(A.B.leaf, x, y, top + 0.6, 0.42, 0.42, 0.75, 110, [C.leaf, C.leafDark, C.leafLight]);
      for (let k = 0; k < 7; k++) { const a = rnd() * 6.28; lathe(keepA.B.plain, x + Math.cos(a) * 0.36, y + Math.sin(a) * 0.36, top + 0.82 + rnd() * 0.36, [[0.001, -0.035], [0.035, 0], [0.001, 0.035]], 6, C.lemon); }
    }
    A = keepA; quietClump = false;
  }
  // heritage cast-iron lamp standard: fluted base, slim shaft, a crossarm with two lanterns (or one / three lanterns)
  function lampStandard(A, x, y, z, yaw, arms = 2, h = 3.6) {
    const P = A.B.plain;
    lathe(P, x, y, z, [[0.17, 0], [0.17, 0.08], [0.13, 0.12], [0.12, 0.55], [0.085, 0.62], [0.075, 0.72]], 8, C.iron);
    lathe(P, x, y, z + 0.72, [[0.06, 0], [0.045, h - 1.2], [0.06, h - 1.12], [0.05, h - 0.98]], 8, C.iron);
    const top = z + h - 0.26;
    const lantern = (lx, ly, lz) => {
      lathe(P, lx, ly, lz - 0.04, [[0.04, 0], [0.11, 0.05], [0.12, 0.07]], 8, C.iron);
      lathe(A.B.glow, lx, ly, lz + 0.07, [[0.1, 0], [0.13, 0.26], [0.115, 0.34]], 8, C.lantern);
      lathe(P, lx, ly, lz + 0.41, [[0.15, 0], [0.16, 0.02], [0.07, 0.14], [0.02, 0.2], [0.03, 0.24], [0, 0.27]], 8, C.iron);
    };
    if (arms === 1) { lantern(x, y, top + 0.1); return; }
    const n = arms;
    for (let k = 0; k < n; k++) {
      const a = yaw + (k / n) * Math.PI * 2, ex = x + Math.cos(a) * 0.48, ey = y + Math.sin(a) * 0.48;
      const pts = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([x + (ex - x) * t, y + (ey - y) * t, top + 0.05 + Math.sin(t * Math.PI * 0.5) * 0.22 + t * t * 0.06]); }
      tube(P, pts, 0.022, 4, C.iron);
      // a little scroll under the arm
      tube(P, [[x, y, top - 0.25], [x + (ex - x) * 0.35, y + (ey - y) * 0.35, top - 0.12], [x + (ex - x) * 0.55, y + (ey - y) * 0.55, top + 0.12]], 0.014, 4, C.iron);
      lantern(ex, ey, top + 0.37);
    }
    lathe(P, x, y, top + 0.2, [[0.05, 0], [0.07, 0.1], [0.02, 0.32], [0, 0.36]], 8, C.iron);
  }
  // teak-and-iron park bench facing `face` (plan yaw of the sitter's forward direction)
  function bench(A, x, y, z, face, len = 1.7) {
    const f = new Frame2D(x, y, z, face - Math.PI / 2);   // local v = forward (towards the view)
    const P = A.B.plain;
    for (const u of [-len / 2 + 0.12, len / 2 - 0.12]) {
      f.box(P, u - 0.03, -0.24, 0, u + 0.03, 0.24, 0.05, C.ironGreen, 2);
      f.box(P, u - 0.025, 0.14, 0.05, u + 0.025, 0.2, 0.43, C.ironGreen, 2);
      f.box(P, u - 0.025, -0.24, 0.05, u + 0.025, -0.18, 0.86, C.ironGreen, 2);
      f.box(P, u - 0.03, -0.2, 0.62, u + 0.03, 0.18, 0.66, C.ironGreen, 2);   // armrest
    }
    for (let k = 0; k < 4; k++) f.box(P, -len / 2, -0.2 + k * 0.1, 0.41, len / 2, -0.12 + k * 0.1, 0.44, k % 2 ? C.teak : mul(C.teak, 0.93), 2);
    for (let k = 0; k < 3; k++) f.box(P, -len / 2, -0.235, 0.52 + k * 0.11, len / 2, -0.205, 0.6 + k * 0.11, mul(C.teak, 0.96 - k * 0.02), 2);
    const c = Math.cos(face), s = Math.sin(face);
    obstRot(x - c * 0.0, y - s * 0.0, 0.26, len / 2, face, z - 0.2, z + 0.8);
    return { x, y, z, yaw: Math.atan2(-Math.cos(face), Math.sin(face)) };
  }

  // =====================================================================================================================
  // 1. BHOJTAL LAKEVIEW PROMENADE
  // =====================================================================================================================
  const prom = town.promenade;
  const PZ = prom.walkZ ?? -0.5, QB = (prom.waterZ ?? -1.35) - 0.5, PLT = PZ + 0.14, LIP = 0.07;
  const RAILB = PZ + 0.78, RAILT = PZ + 0.9, PLW = 0.46;
  const D_KERB = 0.2, D_BED = prom.bedWidth ?? 1.2, D_EDGE = D_BED + 0.12;
  const keepClear = prom.keepClear || [];
  const clearOf = (x, r = 0) => keepClear.every(([cx, hw]) => Math.abs(x - cx) > hw + r);
  const seats = [];
  const lampSpots = [];   // [x, y, z, priority]
  const pedestal = (bk, x, y, yaw, z0 = PLT, h = 0.9) => {
    addRotBox(bk, x, y, z0 + h / 2, 0.46, 0.46, h, yaw, C.stone, 1.6);
    addRotBox(bk, x, y, z0 + h + 0.04, 0.56, 0.56, 0.08, yaw, C.stoneWarm, 1.6);
  };
  const balusterRun = (A, a, b, zBase, skipEnds = 0.32) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.floor((L - skipEnds * 2) / 0.27);
    if (n < 1) return;
    const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const off = (L - (n - 1) * 0.27) / 2;
    for (let k = 0; k < n; k++) {
      const t = (off + k * 0.27) / L;
      A.inst.baluster.push([[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, zBase], yaw]);
    }
  };
  // straight stone rail between two plan points (shell): top + both sides + underside
  // the top and the side towards `outSide` (+1: left of a->b) go to the shell (seen from afar); the rest to `fine`
  const sideOf = (a, b, dir) => ((-(b[1] - a[1]) * dir[0] + (b[0] - a[0]) * dir[1]) >= 0 ? 1 : -1);
  const railShell = (a, b, zb = RAILB, zt = RAILT, w = 0.3, fine = PA.B.stone, outSide = 1, shell = S.stone) => {
    const [tx, ty] = norm2(b[0] - a[0], b[1] - a[1]), nx = -ty * w / 2, ny = tx * w / 2;
    const p = (q, s, z) => [q[0] + nx * s, q[1] + ny * s, z];
    sq(shell, p(a, -1, zt), p(b, -1, zt), p(b, 1, zt), p(a, 1, zt), C.stoneWarm, UP, 1.6);
    sq(outSide > 0 ? shell : fine, p(a, 1, zb), p(b, 1, zb), p(b, 1, zt), p(a, 1, zt), C.stone, [-ty, tx, 0], 1.6);
    sq(outSide < 0 ? shell : fine, p(a, -1, zb), p(b, -1, zb), p(b, -1, zt), p(a, -1, zt), C.stone, [ty, -tx, 0], 1.6);
    sq(fine, p(a, -1, zb), p(b, -1, zb), p(b, 1, zb), p(a, 1, zb), mul(C.stone, 0.8), DOWN, 1.6);
  };

  const featuresFor = (seg) => (prom.features || []).map((f) => ({ ...f })).filter((f) => {
    const xs = seg.stations.map((s) => s[2]);
    return f.quay[0] >= Math.min(...xs) - 1 && f.quay[0] <= Math.max(...xs) + 1;
  });
  const FEATURE_HW = { bastion: 3.1, boatClub: 4.6, waterSteps: 2.3 };

  for (const seg of prom.segments || []) {
    const raw = seg.stations || [];
    if (raw.length < 2) continue;
    const st = raw.map(([kx, ky, qx, qy]) => { const dx = qx - kx, dy = qy - ky, D = Math.hypot(dx, dy); return { k: [kx, ky], a: [dx / D, dy / D], D }; });
    const n = st.length;
    const s = [0];
    for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(st[i].k[0] - st[i - 1].k[0], st[i].k[1] - st[i - 1].k[1]));
    const tan = st.map((_, i) => norm2(st[Math.min(n - 1, i + 1)].k[0] - st[Math.max(0, i - 1)].k[0], st[Math.min(n - 1, i + 1)].k[1] - st[Math.max(0, i - 1)].k[1]));
    const at = (i, d, z) => [st[i].k[0] + st[i].a[0] * d, st[i].k[1] + st[i].a[1] * d, z];
    for (let i = 0; i < n; i += 2) PA.pts.push(at(i, st[i].D * 0.6, PZ + 1.5));

    // gaps in the balustrade where a feature meets the quay
    const gaps = [];
    for (const f of featuresFor(seg)) {
      let best = 0, bd = Infinity;
      for (let i = 0; i < n; i++) { const q = at(i, st[i].D, 0), d = Math.hypot(q[0] - f.quay[0], q[1] - f.quay[1]); if (d < bd) { bd = d; best = i; } }
      const hw = FEATURE_HW[f.kind] || 3;
      let ia = best, ib = best;
      while (ia > 0 && s[best] - s[ia - 1] <= hw) ia--;
      while (ib < n - 1 && s[ib + 1] - s[best] <= hw) ib++;
      if (ib - ia < 2) continue;
      gaps.push({ ...f, ia, ib });
    }
    const gapOf = (i) => gaps.find((g) => i >= g.ia && i < g.ib) || null;      // interval i -> i+1
    const inGapStrict = (i) => gaps.some((g) => i > g.ia && i < g.ib);

    // shell nodes: every other station, every gap edge and both ends (the curve is gentle; the detail follows every
    // station). Fine mouldings go to the area's detail stone, shown near the promenade only.
    const nodes = [];
    for (let i = 0; i < n; i++) {
      if (inGapStrict(i)) continue;
      if (i === 0 || i === n - 1 || i % 2 === 0 || gaps.some((g) => g.ia === i || g.ib === i)) nodes.push(i);
    }
    const DSt = PA.B.stone, wl = (prom.waterZ ?? -1.35) + 0.22;
    for (let k = 0; k < nodes.length - 1; k++) {
      const i = nodes[k], j = nodes[k + 1], gap = gaps.find((g) => g.ia === i && g.ib === j) || null;
      const A0 = (d, z) => at(i, d, z), A1 = (d, z) => at(j, d, z);
      const out = [(st[i].a[0] + st[j].a[0]) / 2, (st[i].a[1] + st[j].a[1]) / 2, 0];
      const inn = [-out[0], -out[1], 0];
      // kerb (towards the path), planted bed (soil) and a slim stone edging
      sq(S.stone, A0(0, PZ + 0.05), A1(0, PZ + 0.05), A1(D_KERB, PZ + 0.05), A0(D_KERB, PZ + 0.05), C.stoneWarm, UP, 1.6);
      sq(DSt, A0(0, PZ - 0.16), A1(0, PZ - 0.16), A1(0, PZ + 0.05), A0(0, PZ + 0.05), C.stone, inn, 1.6);
      sq(S.stone, A0(D_KERB, PZ - 0.03), A1(D_KERB, PZ - 0.03), A1(D_BED, PZ - 0.03), A0(D_BED, PZ - 0.03), C.soil, UP, 1.6);
      sq(DSt, A0(D_KERB, PZ - 0.03), A1(D_KERB, PZ - 0.03), A1(D_KERB, PZ + 0.05), A0(D_KERB, PZ + 0.05), mul(C.stone, 0.85), out, 1.6);
      sq(DSt, A0(D_BED, PZ - 0.03), A1(D_BED, PZ - 0.03), A1(D_BED, PZ + 0.03), A0(D_BED, PZ + 0.03), mul(C.stone, 0.85), inn, 1.6);
      sq(DSt, A0(D_BED, PZ + 0.03), A1(D_BED, PZ + 0.03), A1(D_EDGE, PZ + 0.03), A0(D_EDGE, PZ + 0.03), C.stoneWarm, UP, 1.6);
      sq(DSt, A0(D_EDGE, PZ), A1(D_EDGE, PZ), A1(D_EDGE, PZ + 0.03), A0(D_EDGE, PZ + 0.03), mul(C.stone, 0.9), out, 1.6);
      // the walk (flagstone): to the plinth, or out to the quay line where a feature meets it
      const dw0 = gap ? st[i].D : st[i].D - PLW, dw1 = gap ? st[j].D : st[j].D - PLW;
      sq(S.flag, A0(D_BED, PZ), A1(D_BED, PZ), A1(dw1, PZ), A0(dw0, PZ), C.flag, UP, 1.8);
      walkQuad(A0(0, PZ + 0.02), A1(0, PZ + 0.02), A1(dw1, PZ), A0(dw0, PZ));
      if (gap) continue;
      // balustrade plinth, quay face with a moulded lip, stone rail
      const Di = st[i].D, Dj = st[j].D;
      sq(S.stone, A0(Di - PLW, PLT), A1(Dj - PLW, PLT), A1(Dj + LIP, PLT), A0(Di + LIP, PLT), C.stoneWarm, UP, 1.6);
      sq(DSt, A0(Di - PLW, PZ), A1(Dj - PLW, PZ), A1(Dj - PLW, PLT), A0(Di - PLW, PLT), C.stone, inn, 1.6);
      sq(S.stone, A0(Di + LIP, PLT - 0.1), A1(Dj + LIP, PLT - 0.1), A1(Dj + LIP, PLT), A0(Di + LIP, PLT), C.stone, out, 1.6);
      sq(DSt, A0(Di, PLT - 0.1), A1(Dj, PLT - 0.1), A1(Dj + LIP, PLT - 0.1), A0(Di + LIP, PLT - 0.1), mul(C.stone, 0.7), DOWN, 1.6);
      // quay face: dry stone above, darker wet courses at the waterline
      sq(S.stone, A0(Di, wl), A1(Dj, wl), A1(Dj, PLT - 0.1), A0(Di, PLT - 0.1), C.quay, out, 1.6);
      sq(S.stone, A0(Di, QB), A1(Dj, QB), A1(Dj, wl), A0(Di, wl), C.quayWet, out, 1.6);
      const ra = A0(Di - PLW / 2, 0), rb = A1(Dj - PLW / 2, 0);
      railShell(ra, rb, RAILB, RAILT, 0.3, DSt, (-(rb[1] - ra[1]) * out[0] + (rb[0] - ra[0]) * out[1]) > 0 ? 1 : -1);
      obstWall(A0(Di - PLW, 0), A1(Dj - PLW, 0), PZ - 0.2, PZ + 1.2);
    }
    // pedestals every other station (and at every gap edge / segment end); balusters between them
    const pedIdx = [];
    for (let i = 0; i < n; i++) {
      const edge = i === 0 || i === n - 1 || gaps.some((g) => g.ia === i || g.ib === i);
      if (inGapStrict(i)) continue;
      if (edge || i % 2 === 0) pedIdx.push(i);
    }
    const railPt = (i, z) => at(i, st[i].D - PLW / 2, z);
    for (const i of pedIdx) { const p = railPt(i, 0); pedestal(PA.B.stone, p[0], p[1], Math.atan2(tan[i][1], tan[i][0])); }
    for (let k = 0; k < pedIdx.length - 1; k++) {
      const i0 = pedIdx[k], i1 = pedIdx[k + 1];
      if (gaps.some((g) => i0 >= g.ia && i1 <= g.ib)) continue;
      for (let i = i0; i < i1; i++) balusterRun(PA, railPt(i, 0), railPt(i + 1, 0), PLT, i === i0 ? 0.3 : 0.02);
    }
    // segment end caps (the walk meets the lawn) — the bank below is closed by a stone return wall
    for (const [i, sgn] of [[0, -1], [n - 1, 1]]) {
      const tdir = [tan[i][0] * sgn, tan[i][1] * sgn, 0];
      sq(S.stone, at(i, 0, QB), at(i, st[i].D + LIP, QB), at(i, st[i].D + LIP, PZ), at(i, 0, PZ), C.quay, tdir, 1.6);
      sq(S.stone, at(i, st[i].D - PLW, PZ), at(i, st[i].D + LIP, PZ), at(i, st[i].D + LIP, PLT), at(i, st[i].D - PLW, PLT), C.stone, tdir, 1.6);
    }
    if (seg.id === 'cafe-walk') cafeWalkEnd(at, st, tan);
    // lamps on pedestals (every ~lampEvery m), benches facing the lake between them
    let lastLamp = -1e9, lastBench = -prom.benchEvery / 2;
    for (const i of pedIdx) {
      if (s[i] - lastLamp < (prom.lampEvery ?? 13) && !(i === 0 || i === n - 1)) continue;
      const p = railPt(i, 0);
      if (gaps.some((g) => Math.abs(s[i] - s[g.ia]) < 0.1 || Math.abs(s[i] - s[g.ib]) < 0.1)) continue;   // features light their own edges
      lampStandard(PA, p[0], p[1], PLT + 0.98, Math.atan2(tan[i][1], tan[i][0]), 2, 2.6);
      lampSpots.push([p[0], p[1], PLT + 3.6, lampSpots.length % 2 ? 0.45 : 0.55]);
      lastLamp = s[i];
    }
    for (let i = 1; i < n - 1; i++) {
      if (s[i] - lastBench < (prom.benchEvery ?? 16)) continue;
      if (gaps.some((g) => s[i] > s[g.ia] - 3.5 && s[i] < s[g.ib] + 3.5)) continue;
      if (st[i].D - PLW - D_EDGE < 2.6) continue;
      const p = at(i, st[i].D - PLW - 0.62, PZ);
      const face = Math.atan2(st[i].a[1], st[i].a[0]);
      const b = bench(PA, p[0], p[1], PZ, face);
      seats.push({ ...b, id: `town-bench-${seg.id}-${i}`, label: 'Lakeview bench', area: PA });
      lastBench = s[i];
    }
    // planted bed: low cushions of box and lantana, drifts of flowers, avenue trees
    let lastTree = -((prom.treeEvery ?? 9) / 2);
    const flowerSets = [[C.marigold, C.geranium], [C.jasmine, C.lavender], [C.geraniumPink, C.jasmine], [C.marigold, C.marigold, C.jasmine]];
    for (let i = 0; i < n - 1; i++) {
      const mid = at(i, (D_KERB + D_BED) / 2, PZ - 0.03), j = i + 1;
      if (!clearOf(mid[0], 0.2)) continue;
      const set = flowerSets[Math.floor(s[i] / 7.5) % flowerSets.length];
      // two staggered rows: clipped box towards the walk, looser lantana / flowering drifts behind
      for (let k = 0; k < 3; k++) {
        const t = (k + 0.5) / 3, back = k % 2 ? 0.28 : -0.22;
        const p0 = at(i, (D_KERB + D_BED) / 2 + back, 0), p1 = at(j, (D_KERB + D_BED) / 2 + back, 0);
        const x = p0[0] + (p1[0] - p0[0]) * t, y = p0[1] + (p1[1] - p0[1]) * t;
        const box = (Math.floor(s[i] / 1.5) + k) % 4 === 0;
        cushion(PA.B.leaf, x, y, PZ - 0.03, 0.46, 0.46, box ? 0.36 : 0.24, box ? 64 : 48, box ? [C.hedge, C.leafDark, C.hedge] : [C.leaf, C.leafLight, C.leafDark], box ? null : set, PA.B.card);
      }
      if (s[i] - lastTree >= (prom.treeEvery ?? 9) && i > 0) {
        const p = at(i, (D_KERB + D_BED) / 2, 0);
        const sp = seg.id === 'cafe-walk' ? (Math.round(s[i] / 9) % 2 ? 'tree_shade' : 'neem') : (Math.round(s[i] / 9) % 2 ? 'neem' : 'tree_shade');
        PA.plants = PA.plants || [];
        PA.plants.push({ species: sp, x: +p[0].toFixed(2), y: +p[1].toFixed(2), scale: 0.82 + rnd() * 0.12, curated: true });
        lastTree = s[i];
      }
    }

    // ---- features ----------------------------------------------------------------------------------------------------
    for (const g of gaps) {
      const P0 = at(g.ia, st[g.ia].D, 0), P1 = at(g.ib, st[g.ib].D, 0);
      const o = norm2(g.out[0], g.out[1]);
      if (g.kind === 'bastion') bastion(P0, P1, o, g.label);
      else if (g.kind === 'boatClub') boatClub(P0, P1, o, g.label);
      else if (g.kind === 'waterSteps') waterSteps(P0, P1, o);
    }
  }

  // The café walk's west end, where it meets Café Neel Sarovar's lawn: a limestone threshold step, an urn of flowers on
  // the last pedestal, clipped bays at the corners and a pair of cypresses that frame the café beyond.
  function cafeWalkEnd(at, st, tan) {
    const D0 = st[0].D, back = [-tan[0][0], -tan[0][1]];
    const off = (p, d) => [p[0] + back[0] * d, p[1] + back[1] * d, p[2]];
    sq(S.stone, off(at(0, D_KERB, PZ - 0.08), 0.0), off(at(0, D0 - PLW, PZ - 0.08), 0.0), off(at(0, D0 - PLW, PZ - 0.08), 0.55), off(at(0, D_KERB, PZ - 0.08), 0.55), C.stoneWarm, UP, 1.6);
    sq(PA.B.stone, off(at(0, D_KERB, PZ - 0.3), 0.55), off(at(0, D0 - PLW, PZ - 0.3), 0.55), off(at(0, D0 - PLW, PZ - 0.08), 0.55), off(at(0, D_KERB, PZ - 0.08), 0.55), C.stone, [back[0], back[1], 0], 1.6);
    walkQuad(at(0, D_KERB, PZ), at(0, D0 - PLW, PZ), off(at(0, D0 - PLW, PZ - 0.08), 0.55), off(at(0, D_KERB, PZ - 0.08), 0.55));
    const u = at(0, D0 - PLW / 2, 0);
    urn(PA, u[0], u[1], PLT + 0.98);
    for (const d of [D_EDGE + 0.35, D0 - PLW - 0.35]) { const p = off(at(0, d, 0), 0.25); pot(PA, p[0], p[1], PZ - 0.08, 0.3, 0.5, 'boxball', C.cream); }
    for (const d of [D_KERB + 0.4]) { const p = off(at(0, d, 0), 0.9); PA.plants.push({ species: 'italian_cypress', x: +p[0].toFixed(2), y: +p[1].toFixed(2), scale: 0.78, curated: true }); }
  }
  // a stone urn on a pedestal top: gadrooned bowl, trailing ivy and a posy of geraniums and white jasmine
  function urn(A, x, y, z) {
    lathe(A.B.stone, x, y, z, [[0.14, 0], [0.12, 0.06], [0.07, 0.1], [0.08, 0.2], [0.2, 0.26], [0.27, 0.4], [0.28, 0.5], [0.31, 0.53], [0.29, 0.56], [0.24, 0.54]], 12, C.stoneWarm);
    lathe(A.B.plain, x, y, z + 0.52, [[0.25, 0], [0.0, 0.02]], 10, mul(C.soil, 0.8));
    cushion(A.B.leaf, x, y, z + 0.54, 0.26, 0.26, 0.2, 30, [C.leaf, C.leafDark, C.leafLight]);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.28 + 0.4; posy(A.B.leaf, A.B.card, x + Math.cos(a) * 0.13, y + Math.sin(a) * 0.13, z + 0.68, k % 2 ? C.geranium : C.jasmine, 1.15); }
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.28; addCrossedCard(A.B.card, x + Math.cos(a) * 0.28, y + Math.sin(a) * 0.28, z + 0.56, 0.14, 0.4, a, C.leafDark, 0.2, true); }
  }

  function bastion(P0, P1, o, label) {
    const Cn = [(P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2], R = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]) / 2;
    const e = norm2(P0[0] - Cn[0], P0[1] - Cn[1]);
    let op = [-e[1], e[0]];
    if (op[0] * o[0] + op[1] * o[1] < 0) op = [e[1], -e[0]];
    const N = 14;
    const ap = (th, r, z) => [Cn[0] + r * (e[0] * Math.cos(th) + op[0] * Math.sin(th)), Cn[1] + r * (e[1] * Math.cos(th) + op[1] * Math.sin(th)), z];
    const rdir = (th) => [e[0] * Math.cos(th) + op[0] * Math.sin(th), e[1] * Math.cos(th) + op[1] * Math.sin(th), 0];
    const wl = (prom.waterZ ?? -1.35) + 0.22;
    for (let k = 0; k < N; k++) {
      const t0 = (k / N) * Math.PI, t1 = ((k + 1) / N) * Math.PI, tm = (t0 + t1) / 2;
      const c = [Cn[0], Cn[1], PZ];
      // paving fan, plinth ring, lip, quay drum
      ftri(S.flag, c, ap(t0, R - PLW, PZ), ap(t1, R - PLW, PZ), C.flag, 1.8);
      walkTri(c, ap(t0, R - PLW, PZ), ap(t1, R - PLW, PZ));
      sq(S.stone, ap(t0, R - PLW, PLT), ap(t1, R - PLW, PLT), ap(t1, R + LIP, PLT), ap(t0, R + LIP, PLT), C.stoneWarm, UP, 1.6);
      sq(PA.B.stone, ap(t0, R - PLW, PZ), ap(t1, R - PLW, PZ), ap(t1, R - PLW, PLT), ap(t0, R - PLW, PLT), C.stone, mul(rdir(tm), -1), 1.6);
      sq(S.stone, ap(t0, R + LIP, PLT - 0.1), ap(t1, R + LIP, PLT - 0.1), ap(t1, R + LIP, PLT), ap(t0, R + LIP, PLT), C.stone, rdir(tm), 1.6);
      sq(S.stone, ap(t0, R, wl), ap(t1, R, wl), ap(t1, R, PLT - 0.1), ap(t0, R, PLT - 0.1), C.quay, rdir(tm), 1.6);
      sq(S.stone, ap(t0, R, QB), ap(t1, R, QB), ap(t1, R, wl), ap(t0, R, wl), C.quayWet, rdir(tm), 1.6);
      { const ra = ap(t0, R - PLW / 2, 0), rb = ap(t1, R - PLW / 2, 0); railShell(ra, rb, RAILB, RAILT, 0.3, PA.B.stone, sideOf(ra, rb, rdir(tm))); }
      obstWall(ap(t0, R - PLW, 0), ap(t1, R - PLW, 0), PZ - 0.2, PZ + 1.2);
    }
    // pedestals at the third points, balusters between
    const peds = [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI];
    for (const th of peds.slice(1, 3)) { const p = ap(th, R - PLW / 2, 0); pedestal(PA.B.stone, p[0], p[1], th); }
    for (let k = 0; k < 3; k++) {
      const m = 4;
      for (let q = 0; q < m; q++) {
        const ta = peds[k] + ((peds[k + 1] - peds[k]) * q) / m, tb = peds[k] + ((peds[k + 1] - peds[k]) * (q + 1)) / m;
        balusterRun(PA, ap(ta, R - PLW / 2, 0), ap(tb, R - PLW / 2, 0), PLT, q === 0 || q === m - 1 ? 0.3 : 0.02);
      }
    }
    // lamps flank the mouth; a three-lantern standard on a stone drum in the centre, ringed by box and lavender
    for (const th of [0, Math.PI]) { const p = ap(th, R - PLW / 2, 0); lampStandard(PA, p[0], p[1], PLT + 0.98, th + Math.PI / 2, 2, 2.6); lampSpots.push([p[0], p[1], PLT + 3.6, 0.5]); }
    lathe(PA.B.plain, Cn[0], Cn[1], PZ, [[0.8, 0], [0.8, 0.36], [0.86, 0.4], [0.86, 0.46], [0.7, 0.46]], 16, C.stoneWarm);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      cushion(PA.B.leaf, Cn[0] + Math.cos(a) * 0.5, Cn[1] + Math.sin(a) * 0.5, PZ + 0.42, 0.3, 0.3, 0.3, 44, k % 2 ? [C.olive, C.oliveDark] : [C.hedge, C.leafDark], k % 2 ? [C.lavender] : null, PA.B.card);
    }
    lampStandard(PA, Cn[0], Cn[1], PZ + 0.46, Math.atan2(op[1], op[0]), 3, 3.3);
    lampSpots.push([Cn[0], Cn[1], PZ + 4.0, 0.7]);
    obstCircle(Cn[0], Cn[1], 0.88, PZ - 0.2, PZ + 1.2, 10);
    // two benches on the arc, looking out over the water
    for (const th of [Math.PI * 0.27, Math.PI * 0.73]) {
      const p = ap(th, R - PLW - 0.62, PZ);
      const b = bench(PA, p[0], p[1], PZ, Math.atan2(rdir(th)[1], rdir(th)[0]), 1.5);
      seats.push({ ...b, id: `town-belvedere-${seats.length}`, label: `${label} bench`, area: PA });
    }
  }

  // local frame on the quay: origin P0, u along P0->P1, v out over the water
  function quayFrame(P0, P1, o) {
    let A = P0, Bq = P1;
    const e = norm2(Bq[0] - A[0], Bq[1] - A[1]);
    if (-e[1] * o[0] + e[0] * o[1] < 0) { A = P1; Bq = P0; }
    const L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
    return { f: new Frame2D(A[0], A[1], 0, Math.atan2(Bq[1] - A[1], Bq[0] - A[0])), L };
  }

  function boatClub(P0, P1, o, label) {
    const { f, L } = quayFrame(P0, P1, o);
    const P = (u, v, z) => f.pt(u, v, z);
    const dirL = (du, dv) => [du * f.c - dv * f.s, du * f.s + dv * f.c, 0];
    const LD = 3.6, wl = (prom.waterZ ?? -1.35) + 0.22;
    const us0 = L / 2 + 0.6, us1 = us0 + 2.2;   // steps / pontoon
    // landing: paving, plinth on three sides (open at the steps), quay faces
    sq(S.flag, P(0, -0.02, PZ), P(L, -0.02, PZ), P(L - PLW, LD - PLW, PZ), P(PLW, LD - PLW, PZ), C.flag, UP, 1.8);
    walkQuad(P(0, -0.02, PZ), P(L, -0.02, PZ), P(L - PLW, LD - PLW, PZ), P(PLW, LD - PLW, PZ));
    const edge = (a, b, nrm, hasRail) => {
      // a, b: [u, v] inner corners of a plinth run; nrm: local outward
      const ox = nrm[0] * PLW, oy = nrm[1] * PLW, lx = nrm[0] * (PLW + LIP), ly = nrm[1] * (PLW + LIP), qx = nrm[0] * PLW, qy = nrm[1] * PLW;
      const dn = dirL(nrm[0], nrm[1]), di = mul(dn, -1);
      sq(S.stone, P(a[0], a[1], PLT), P(b[0], b[1], PLT), P(b[0] + lx, b[1] + ly, PLT), P(a[0] + lx, a[1] + ly, PLT), C.stoneWarm, UP, 1.6);
      sq(PA.B.stone, P(a[0], a[1], PZ), P(b[0], b[1], PZ), P(b[0], b[1], PLT), P(a[0], a[1], PLT), C.stone, di, 1.6);
      sq(S.stone, P(a[0] + lx, a[1] + ly, PLT - 0.1), P(b[0] + lx, b[1] + ly, PLT - 0.1), P(b[0] + lx, b[1] + ly, PLT), P(a[0] + lx, a[1] + ly, PLT), C.stone, dn, 1.6);
      sq(S.stone, P(a[0] + qx, a[1] + qy, wl), P(b[0] + qx, b[1] + qy, wl), P(b[0] + qx, b[1] + qy, PLT - 0.1), P(a[0] + qx, a[1] + qy, PLT - 0.1), C.quay, dn, 1.6);
      sq(S.stone, P(a[0] + qx, a[1] + qy, QB), P(b[0] + qx, b[1] + qy, QB), P(b[0] + qx, b[1] + qy, wl), P(a[0] + qx, a[1] + qy, wl), C.quayWet, dn, 1.6);
      if (hasRail) {
        const ra = P(a[0] + ox / 2, a[1] + oy / 2, 0), rb = P(b[0] + ox / 2, b[1] + oy / 2, 0);
        railShell(ra, rb, RAILB, RAILT, 0.3, PA.B.stone, sideOf(ra, rb, dn));
        balusterRun(PA, ra, rb, PLT);
        pedestal(PA.B.stone, ra[0], ra[1], f.yaw); pedestal(PA.B.stone, rb[0], rb[1], f.yaw);
      }
      obstWall(P(a[0], a[1], 0), P(b[0], b[1], 0), PZ - 0.2, PZ + 1.2);
    };
    edge([PLW, -0.02], [PLW, LD - PLW], [-1, 0], true);
    edge([L - PLW, LD - PLW], [L - PLW, -0.02], [1, 0], true);
    edge([PLW, LD - PLW], [us0, LD - PLW], [0, 1], true);
    edge([us1, LD - PLW], [L - PLW, LD - PLW], [0, 1], true);
    // corner piers (the plinth runs meet)
    for (const [u, v] of [[PLW / 2, LD - PLW / 2], [L - PLW / 2, LD - PLW / 2]]) { const p = P(u, v, 0); addRotBox(S.stone, p[0], p[1], (QB + PLT) / 2, PLW + LIP * 2, PLW + LIP * 2, PLT - QB, f.yaw, C.quay, 1.6); }
    // steps down to the pontoon (deck top at -1.12)
    const DZ = (prom.waterZ ?? -1.35) + 0.23, nStep = 4, rise = (PZ - DZ) / nStep;
    for (let k = 0; k < nStep; k++) {
      const v0 = LD - PLW + k * 0.32, v1 = v0 + 0.32, zt = PZ - rise * (k + 1);
      f.box(S.stone, us0, v0, QB, us1, v1 + (k === nStep - 1 ? 0.6 : 0), zt, C.stoneWarm, 1.6);
    }
    for (const u of [us0 - 0.24, us1]) f.box(S.stone, u, LD - PLW, QB, u + 0.24, LD - PLW + nStep * 0.32 + 0.6, PLT, C.stone, 1.6);
    walkQuad(P(us0, LD - PLW, PZ), P(us1, LD - PLW, PZ), P(us1, LD - PLW + nStep * 0.32, DZ), P(us0, LD - PLW + nStep * 0.32, DZ));
    obstWall(P(us0, LD - PLW, 0), P(us0, LD - PLW + nStep * 0.32 + 0.6, 0), DZ - 0.3, PZ + 1.0);
    obstWall(P(us1, LD - PLW, 0), P(us1, LD - PLW + nStep * 0.32 + 0.6, 0), DZ - 0.3, PZ + 1.0);
    // timber pontoon with a T-head, on floats; bollards and a lifebuoy
    const pv0 = LD - PLW + nStep * 0.32, pv1 = pv0 + 9.5, th0 = pv1 - 2.0;
    const tu0 = us0 - 2.6, tu1 = us1 + 2.6;
    f.box(S.teak, us0, pv0, DZ - 0.18, us1, pv1, DZ, C.teak, 1.2);
    f.box(S.teak, tu0, th0, DZ - 0.18, tu1, pv1, DZ, C.teak, 1.2);
    f.box(PA.B.plain, us0 + 0.1, pv0, DZ - 0.36, us1 - 0.1, pv1 - 0.1, DZ - 0.18, cr('#d8d6d0'), 2);
    f.box(PA.B.plain, tu0 + 0.1, th0 + 0.1, DZ - 0.36, tu1 - 0.1, pv1 - 0.1, DZ - 0.18, cr('#d8d6d0'), 2);
    for (let v = pv0 + 0.3; v < pv1; v += 0.155) f.box(PA.B.plain, us0 + 0.01, v, DZ + 0.001, us1 - 0.01, v + 0.012, DZ + 0.004, mul(C.teakDark, 0.6), 2);
    walkQuad(P(us0, pv0, DZ), P(us1, pv0, DZ), P(us1, th0, DZ), P(us0, th0, DZ));
    walkQuad(P(tu0, th0, DZ), P(tu1, th0, DZ), P(tu1, pv1, DZ), P(tu0, pv1, DZ));
    obstLoop([P(us0, pv0), P(us0, th0), P(tu0, th0), P(tu0, pv1), P(tu1, pv1), P(tu1, th0), P(us1, th0), P(us1, pv0)].map((p) => [p[0], p[1]]), DZ - 0.3, DZ + 0.9, false);
    for (const [u, v] of [[us0 + 0.12, pv0 + 2.4], [us1 - 0.12, pv0 + 2.4], [us0 + 0.12, pv0 + 5.2], [us1 - 0.12, pv0 + 5.2], [tu0 + 0.15, pv1 - 0.15], [tu1 - 0.15, pv1 - 0.15]]) {
      const p = P(u, v, DZ);
      lathe(PA.B.plain, p[0], p[1], DZ, [[0.09, 0], [0.08, 0.32], [0.11, 0.36], [0.06, 0.42], [0, 0.43]], 8, C.iron);
    }
    for (const [u, v] of [[us0 - 0.05, pv0 + 1.0], [tu1 + 0.02, th0 + 1.0]]) {
      // lifebuoy on a post: red-and-white ring
      const p = P(u, v, DZ);
      addBeam(PA.B.plain, p, [p[0], p[1], DZ + 1.25], 0.04, C.teakDark, 5);
      const ring = [];
      for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2; const q = P(u - 0.06, v + Math.cos(a) * 0.3, DZ + 0.85 + Math.sin(a) * 0.3); ring.push(q); }
      for (let k = 0; k < 16; k++) tube(PA.B.plain, [ring[k], ring[k + 1]], 0.065, 6, k % 4 < 2 ? C.red : C.boatWhite);
    }
    // the boathouse (west half of the landing): a lime-washed dado under a band of vintage-blue glazed joinery, a teak
    // roof slab that runs on into a timber slat canopy over the ticket window, life rings, an oar rack and planters
    const ku0 = 0.55, ku1 = 4.35, kv0 = 0.6, kv1 = 2.65, DADO = PZ + 0.95, KH = PZ + 2.5;
    f.box(PA.B.stone, ku0 - 0.05, kv0 - 0.05, PZ, ku1 + 0.05, kv1 + 0.05, PZ + 0.24, C.stoneWarm, 1.6);
    f.box(S.ww, ku0, kv0, PZ, ku1, kv1, DADO, C.white, 2.2);
    f.box(S.ww, ku0 + 0.04, kv0 + 0.04, DADO, ku1 - 0.04, kv1 - 0.04, KH, mul(C.vintage, 0.78), 2.2);   // boarding (seen from afar)
    f.box(S.teak, ku0 - 0.3, kv0 - 1.25, KH, ku1 + 0.3, kv1 + 0.3, KH + 0.16, C.teak, 1.2);              // roof slab + canopy
    f.box(S.ww, ku0 - 0.32, kv0 - 1.27, KH + 0.16, ku1 + 0.32, kv1 + 0.32, KH + 0.24, C.white, 2.2);     // white fascia
    f.box(PA.B.plain, ku0 - 0.04, kv0 - 0.04, DADO - 0.04, ku1 + 0.04, kv1 + 0.04, DADO + 0.04, C.stoneWarm, 2);  // sill course
    obstRot(...P((ku0 + ku1) / 2, (kv0 + kv1) / 2, 0).slice(0, 2), (ku1 - ku0) / 2 + 0.05, (kv1 - kv0) / 2 + 0.05, f.yaw, PZ - 0.2, KH);
    // glazed band: vintage-blue posts and rails, dark glass lit from within at dusk, on all four faces
    const faces = [
      [ku0, kv0, ku1, kv0, [0, -1]], [ku1, kv0, ku1, kv1, [1, 0]], [ku1, kv1, ku0, kv1, [0, 1]], [ku0, kv1, ku0, kv0, [-1, 0]],
    ];
    faces.forEach(([ua, va, ub, vb, nn], fi) => {
      const len = Math.hypot(ub - ua, vb - va), nP = Math.max(2, Math.round(len / 0.95)), o = 0.05;
      const at = (t, w, d = o) => P(ua + (ub - ua) * t + nn[0] * d, va + (vb - va) * t + nn[1] * d, w);
      if (fi % 2 === 0) {
        // the walk and lake faces: glazed between vintage-blue mullions, glass under a painted transom
        quad(PA.B.skin, at(0, DADO + 0.08, 0.045), at(1, DADO + 0.08, 0.045), at(1, KH - 0.42, 0.045), at(0, KH - 0.42, 0.045), C.shopGlow, dirL(nn[0], nn[1]));
        quad(PA.B.plain, at(0, KH - 0.42, 0.046), at(1, KH - 0.42, 0.046), at(1, KH - 0.06, 0.046), at(0, KH - 0.06, 0.046), mul(C.vintage, 0.92), dirL(nn[0], nn[1]));
        for (let k = 0; k <= nP; k++) { const p0 = at(k / nP, DADO), p1 = at(k / nP, KH); addBeam(PA.B.plain, p0, p1, 0.035, C.frame, 4); }
        for (const w of [DADO + 0.06, KH - 0.42]) addBeam(PA.B.plain, at(0, w), at(1, w), 0.03, C.frame, 4);
      } else {
        // the two ends: vintage-blue board-and-batten with a small four-pane window
        // (the east end carries the pontoon door instead of a window: no battens or glass behind the door leaf)
        const doorEnd = fi === 1, inDoor = (t) => { const v = va + (vb - va) * t; return doorEnd && v > 1.1 && v < 2.15; };
        for (let t = 0.04; t < 1; t += 0.11) if (!inDoor(t)) addBeam(PA.B.plain, at(t, DADO + 0.02, 0.06), at(t, KH - 0.04, 0.06), 0.014, mul(C.vintage, 0.68), 4);
        if (doorEnd) return;
        quad(PA.B.skin, at(0.32, DADO + 0.35, 0.07), at(0.68, DADO + 0.35, 0.07), at(0.68, DADO + 1.05, 0.07), at(0.32, DADO + 1.05, 0.07), C.shopGlow, dirL(nn[0], nn[1]));
        for (const t of [0.32, 0.5, 0.68]) addBeam(PA.B.plain, at(t, DADO + 0.33, 0.08), at(t, DADO + 1.07, 0.08), 0.022, C.frame, 4);
        for (const w of [DADO + 0.34, DADO + 0.7, DADO + 1.06]) addBeam(PA.B.plain, at(0.31, w, 0.08), at(0.69, w, 0.08), 0.022, C.frame, 4);
      }
    });
    // ticket window to the walk: a hatch, a teak counter on brackets, and the board above it
    const kp = (u, v, w) => P(u, v, w);
    f.box(PA.B.plain, 1.25, kv0 - 0.36, DADO + 0.02, 2.9, kv0 + 0.02, DADO + 0.08, C.teak, 2);
    for (const u of [1.45, 2.7]) addBeam(PA.B.plain, kp(u, kv0, DADO - 0.28), kp(u, kv0 - 0.3, DADO + 0.02), 0.018, C.iron, 4);
    f.box(PA.B.plain, 1.25, kv0 - 0.06, DADO + 0.08, 2.9, kv0 + 0.0, DADO + 0.14, C.vintage, 2);
    board(PA, kp(1.32, kv0 - 0.07, 0), kp(2.83, kv0 - 0.07, 0), KH - 0.55, KH - 0.17, 4, dirL(0, -1));
    lathe(PA.B.plain, ...kp(2.55, kv0 - 0.2, DADO + 0.08), [[0.05, 0], [0.055, 0.012], [0.035, 0.05], [0.0, 0.07]], 8, C.brass);   // counter bell
    // a side door to the pontoon (u = ku1): half-glazed, vintage blue
    f.box(PA.B.plain, ku1 + 0.0, 1.15, PZ + 0.24, ku1 + 0.07, 2.1, KH - 0.32, C.vintage, 2);
    f.box(PA.B.plain, ku1 + 0.05, 1.27, PZ + 0.95, ku1 + 0.09, 1.98, KH - 0.45, mul(C.vintage, 0.6), 2);
    lathe(PA.B.plain, ...kp(ku1 + 0.11, 1.95, PZ + 1.05), [[0.001, -0.03], [0.03, 0], [0.001, 0.03]], 6, C.brass);
    // the slat canopy: teak slats across, two iron hangers to the slab, the club's name standing on its front edge
    for (let u = ku0 - 0.22; u <= ku1 + 0.22; u += 0.13) f.box(PA.B.plain, u, kv0 - 1.22, KH - 0.07, u + 0.07, kv0, KH, C.teakDark, 2);
    for (const u of [ku0 + 0.25, ku1 - 0.25]) addBeam(PA.B.plain, kp(u, kv0, KH - 0.62), kp(u, kv0 - 1.1, KH - 0.04), 0.016, C.iron, 4);
    {
      const sv = kv0 - 1.2, a = P((ku0 + ku1) / 2 - 1.65, sv, 0), b = P((ku0 + ku1) / 2 + 1.65, sv, 0);
      board(PA, a, b, KH + 0.24, KH + 1.06, 0, dirL(0, -1));
      for (const u of [(ku0 + ku1) / 2 - 1.3, (ku0 + ku1) / 2 + 1.3]) addBeam(PA.B.plain, P(u, sv + 0.04, KH + 0.24), P(u, sv + 0.04, KH + 1.0), 0.018, C.iron, 4);
    }
    // life rings on the walls (red and white), an oar rack and a coil of rope on the west end
    const ring = (u, v, w, nn) => {
      const pts = [];
      for (let k = 0; k <= 16; k++) { const t = (k / 16) * Math.PI * 2; const d = [-nn[1], nn[0]]; pts.push(P(u + nn[0] * 0.09 + d[0] * Math.cos(t) * 0.27, v + nn[1] * 0.09 + d[1] * Math.cos(t) * 0.27, w + Math.sin(t) * 0.27)); }
      for (let k = 0; k < 16; k++) tube(PA.B.plain, [pts[k], pts[k + 1]], 0.06, 6, k % 4 < 2 ? C.red : C.boatWhite);
    };
    ring(1.5, kv1, DADO + 0.55, [0, 1]);   // both rings hang on the lake mullions, clear of the end windows and oar rack
    ring(3.4, kv1, DADO + 0.55, [0, 1]);
    // oar rack (u < ku0): two teak rails on posts, oars leaning against them
    {
      const ur = ku0 - 0.45;
      for (const v of [kv0 + 0.25, kv1 - 0.25]) addBeam(PA.B.plain, kp(ur, v, PZ), kp(ur, v, PZ + 1.05), 0.03, C.teakDark, 5);
      addBeam(PA.B.plain, kp(ur, kv0 + 0.2, PZ + 0.98), kp(ur, kv1 - 0.2, PZ + 0.98), 0.025, C.teak, 5);
      for (let k = 0; k < 5; k++) {
        const v = kv0 + 0.42 + k * 0.28, foot = kp(ur - 0.38, v, PZ + 0.02), top = kp(ur + 0.06, v + 0.04, PZ + 1.95);
        addBeam(PA.B.plain, foot, top, 0.022, k % 2 ? C.oak : mul(C.oak, 0.9), 5);
        const bl = kp(ur - 0.3, v, PZ + 0.22);
        addRotBox(PA.B.plain, bl[0], bl[1], bl[2] + 0.18, 0.04, 0.15, 0.5, f.yaw + Math.PI / 2, k % 2 ? C.vintage : C.boatWhite, 2, 1, 0, -0.2);
      }
      obstRot(...kp(ur - 0.15, (kv0 + kv1) / 2, 0).slice(0, 2), 0.3, (kv1 - kv0) / 2, f.yaw, PZ - 0.2, PZ + 1.2);
    }
    // planters: long teak boxes of geraniums and lavender along the dado, a potted olive at the corner
    for (const [u0, u1, plant] of [[ku0 + 0.1, 1.15, C.geranium], [3.0, ku1 - 0.1, C.lavender]]) {
      f.box(PA.B.plain, u0, kv0 - 0.42, PZ, u1, kv0 - 0.04, PZ + 0.42, C.teak, 2);
      f.box(PA.B.plain, u0 + 0.03, kv0 - 0.39, PZ + 0.38, u1 - 0.03, kv0 - 0.07, PZ + 0.4, mul(C.soil, 0.8), 2);
      for (let k = 0; k < 3; k++) { const p = P(u0 + ((u1 - u0) * (k + 0.5)) / 3, kv0 - 0.23, 0); cushion(PA.B.leaf, p[0], p[1], PZ + 0.38, 0.2, 0.14, 0.2, 18, [C.leaf, C.leafDark, C.leafLight]); posy(PA.B.leaf, PA.B.card, p[0], p[1], PZ + 0.52, plant, 1.1); }
    }
    { const p = P(ku0 - 0.5, kv0 - 0.75, 0); pot(PA, p[0], p[1], PZ, 0.32, 0.52, 'lemon'); obstCircle(p[0], p[1], 0.35, PZ - 0.2, PZ + 1.0, 6); }
    lightAt(P((ku0 + ku1) / 2, kv0 - 0.8, PZ + 2.2), 0xffd29a, 9, 3.2, 0.5, 0.55);
    // timetable board and a pair of potted palms at the pontoon steps
    for (const u of [us0 - 0.6, us1 + 0.6]) { const p = P(u, LD - PLW - 0.45, PZ); pot(PA, p[0], p[1], PZ, 0.3, 0.5, 'boxball', C.cream); }
    // lamp pair at the steps
    for (const u of [us0 - 0.12, us1 + 0.12]) { const p = P(u, LD - PLW / 2, 0); lampStandard(PA, p[0], p[1], PLT + 0.98, f.yaw, 1, 1.9); }
    lampSpots.push([...P(L / 2 + 1.7, LD, PLT + 2.4).slice(0, 2), PLT + 2.4, 0.6]);
    // moored boats: pedal boats along the pontoon, rowing boats at the T-head (they ride the swell in update())
    const pyaw = f.yaw + Math.PI / 2;
    for (const [u, v] of [[us0 - 1.0, pv0 + 1.7], [us0 - 1.0, pv0 + 3.95], [us0 - 1.0, pv0 + 6.2], [us1 + 1.0, pv0 + 2.6], [us1 + 1.0, pv0 + 4.9]].slice(0, prom.boats?.pedal ?? 5)) {
      const p = P(u, v, (prom.waterZ ?? -1.35) + 0.25);
      PA.boats.push({ kind: 'pedal', x: p[0], y: p[1], z: p[2], yaw: pyaw + (rnd() - 0.5) * 0.08, ph: rnd() * 6.28 });
    }
    for (const [u, v] of [[tu0 + 1.9, pv1 + 0.85], [tu1 - 1.9, pv1 + 0.85]].slice(0, prom.boats?.row ?? 2)) {
      const p = P(u, v, (prom.waterZ ?? -1.35) + 0.22);
      PA.boats.push({ kind: 'row', x: p[0], y: p[1], z: p[2], yaw: f.yaw + (rnd() - 0.5) * 0.1, ph: rnd() * 6.28 });
    }
    PA.pts.push(P(L / 2, pv1, PZ + 1));
    PA.clubAnchor = P(L / 2, LD / 2, PZ);
    PA.clubLabel = label;
  }

  function waterSteps(P0, P1, o) {
    const { f, L } = quayFrame(P0, P1, o);
    const P = (u, v, z) => f.pt(u, v, z);
    const nStep = 5, rise = 0.16, run = 0.4;
    for (let k = 0; k < nStep; k++) {
      const zt = PZ - rise * (k + 1);
      f.box(S.stone, PLW, k * run, QB, L - PLW, (k + 1) * run + (k === nStep - 1 ? 0.5 : 0), zt, k >= 3 ? mul(C.stoneWarm, 0.82) : C.stoneWarm, 1.6);
    }
    const len = nStep * run + 0.5;
    for (const [u0, u1] of [[0, PLW], [L - PLW, L]]) {
      f.box(S.stone, u0, -0.02, QB, u1, len, PLT, C.stone, 1.6);
      f.box(PA.B.stone, u0 - LIP, -0.02, PLT, u1 + LIP, len + LIP, PLT + 0.06, C.stoneWarm, 1.6);
      const p = P((u0 + u1) / 2, len - 0.3, 0);
      pedestal(PA.B.stone, p[0], p[1], f.yaw, PLT + 0.06, 0.8);
      lampStandard(PA, p[0], p[1], PLT + 0.94, f.yaw, 1, 1.9);
      lampSpots.push([p[0], p[1], PLT + 3.2, 0.45]);
      obstWall(P(u1 === PLW ? u1 : u0, -0.02, 0), P(u1 === PLW ? u1 : u0, len, 0), QB, PZ + 1.0);
    }
    walkQuad(P(PLW, -0.02, PZ), P(L - PLW, -0.02, PZ), P(L - PLW, (nStep - 0.5) * run, PZ - rise * nStep), P(PLW, (nStep - 0.5) * run, PZ - rise * nStep));
    // a mooring ring and a coil of rope on the lowest step
    const rp = P(L / 2, (nStep - 0.6) * run, PZ - rise * nStep);
    lathe(PA.B.plain, rp[0], rp[1], rp[2], [[0.22, 0], [0.24, 0.04], [0.2, 0.07], [0.12, 0.06], [0, 0.05]], 10, C.rope);
  }

  // ---- shared furniture of both areas ---------------------------------------------------------------------------------
  // striped canvas awning from a wall: frame f (u along the wall, v out of the house... v negative = outside),
  // from u0..u1 at height z on the wall face v0, projecting `out` metres and dropping `drop`
  function awning(A, f, u0, u1, v0, z, out, drop, stripes) {
    const n = Math.max(2, Math.round((u1 - u0) / 0.3));
    for (let k = 0; k < n; k++) {
      const a = u0 + ((u1 - u0) * k) / n, b = u0 + ((u1 - u0) * (k + 1)) / n, col = stripes[k % stripes.length];
      const p00 = f.pt(a, v0 - 0.02, z), p10 = f.pt(b, v0 - 0.02, z), p11 = f.pt(b, v0 - out, z - drop), p01 = f.pt(a, v0 - out, z - drop);
      quad(A.B.cloth, p00, p10, p11, p01, col, UP, [[0, 0], [0, 0], [1, 1], [1, 1]]);
      // scalloped valance
      const q0 = f.pt(a, v0 - out, z - drop), q1 = f.pt(b, v0 - out, z - drop), qm = f.pt((a + b) / 2, v0 - out, z - drop - 0.2);
      const q0b = f.pt(a, v0 - out, z - drop - 0.14), q1b = f.pt(b, v0 - out, z - drop - 0.14);
      quad(A.B.cloth, q0, q1, q1b, q0b, col, [f.s, -f.c, 0], [[1, 0], [1, 0], [1, 1], [1, 1]]);
      tri(A.B.cloth, q0b, q1b, qm, [f.s, -f.c, 0], col);
    }
    // iron arms
    for (const u of [u0 + 0.05, u1 - 0.05]) addBeam(A.B.plain, f.pt(u, v0, z - drop - 0.55), f.pt(u, v0 - out, z - drop), 0.012, C.iron, 4);
  }
  // a painted board between plan points a (left, seen from the front) and b, from z0 to z1, facing `nrm`
  function board(A, a, b, z0, z1, idx, nrm) {
    const u0 = (idx % 2) * 0.5, u1 = u0 + 0.5, rows = 512 / SLOT_H, y1 = 1 - Math.floor(idx / 2) / rows, y0 = y1 - 1 / rows;
    quad(A.B.sign, [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], [1, 1, 1], nrm, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]);
  }
  // projecting (blade) sign on an iron bracket from a facade frame f at u, height z: readable from both sides
  function blade(A, f, u, z, idx, len = 1.05, h = 0.27) {
    const v0 = -0.22, v1 = v0 - len;
    const nU = [f.c, f.s, 0];
    board(A, f.pt(u + 0.012, v1, 0), f.pt(u + 0.012, v0, 0), z - h / 2, z + h / 2, idx, nU);
    board(A, f.pt(u - 0.012, v0, 0), f.pt(u - 0.012, v1, 0), z - h / 2, z + h / 2, idx, mul(nU, -1));
    f.box(A.B.plain, u - 0.01, v1 - 0.03, z - h / 2 - 0.03, u + 0.01, v0 + 0.03, z + h / 2 + 0.03, C.iron, 2);
    addBeam(A.B.plain, f.pt(u, 0, z + h / 2 + 0.12), f.pt(u, v1 - 0.08, z + h / 2 + 0.12), 0.014, C.iron, 4);
    tube(A.B.plain, [f.pt(u, 0, z - 0.1), f.pt(u, -0.12, z + 0.1), f.pt(u, -0.2, z + h / 2 + 0.12)], 0.01, 4, C.iron);
    for (const v of [v0 - 0.08, v1 + 0.08]) addBeam(A.B.plain, f.pt(u, v, z + h / 2 + 0.12), f.pt(u, v, z + h / 2 + 0.02), 0.006, C.iron, 3);
  }

  // =====================================================================================================================
  // 2. BORGO SERENO
  // =====================================================================================================================
  const bo = town.borgo;
  const [BX, BY] = bo.center;
  const FZ = bo.floorZ ?? -0.42, UZ = bo.upperZ ?? 0.98, GZ = bo.groundZ ?? -0.6;
  const Q = (u, v, z = 0) => [BX + u, BY + v, z];
  const [pu0, pv0, pu1, pv1] = bo.piazza || [-7.5, -6.2, 7.5, 6.2];
  const [lu0, lv0, lu1, lv1] = bo.upper || [-12.5, -9.2, 13.0, -6.2];
  const stairU = bo.stairs?.[0]?.u || [-1.7, 1.7];
  const nRise = 9, rise = (UZ - FZ) / nRise, tread = 0.32, stairV0 = lv1 + nRise * tread;   // bottom riser line
  BA.pts.push(Q(0, 0, FZ + 2), Q(-10, -11, UZ + 2), Q(10, -11, UZ + 2), Q(10, -2, FZ + 3), Q(0, 12, FZ + 1));
  const fb = new Frame2D(BX, BY, 0, 0);
  const hq = (bk, u0, v0, u1, v1, z, col, tile) => sq(bk, Q(u0, v0, z), Q(u1, v0, z), Q(u1, v1, z), Q(u0, v1, z), col, UP, tile);
  const vqU = (bk, u, v0, v1, z0, z1, col, facePos, tile = 1.6) => sq(bk, Q(u, v0, z0), Q(u, v1, z0), Q(u, v1, z1), Q(u, v0, z1), col, [facePos ? 1 : -1, 0, 0], tile);
  const vqV = (bk, v, u0, u1, z0, z1, col, facePos, tile = 1.6) => sq(bk, Q(u0, v, z0), Q(u1, v, z0), Q(u1, v, z1), Q(u0, v, z1), col, [0, facePos ? 1 : -1, 0], tile);
  const walkR = (u0, v0, u1, v1, z0, z1 = z0) => walkQuad(Q(u0, v0, z0), Q(u1, v0, z0), Q(u1, v1, z1), Q(u0, v1, z1));

  // ---- podium, piazza paving, pebble mosaic ring round the fountain ---------------------------------------------------
  const [fu, fv] = bo.fountain?.pos || [0, 0.2];
  const FR = bo.fountain?.basinR ?? 2.1;
  hq(S.flag, pu0 - 0.1, stairV0, pu1 + 0.1, pv1, FZ, C.flag, 1.8);
  hq(S.flag, pu0 - 0.1, lv1, stairU[0] - 0.3, stairV0, FZ, C.flag, 1.8);
  hq(S.flag, stairU[1] + 0.3, lv1, pu1 + 0.1, stairV0, FZ, C.flag, 1.8);
  walkR(pu0 - 0.1, lv1, pu1 + 0.1, pv1, FZ);
  {
    const N = 28, r0 = FR + 0.18, r1 = FR + 1.3, r2 = FR + 1.46;
    for (let k = 0; k < N; k++) {
      const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2;
      const pp = (r, a, z) => Q(fu + Math.cos(a) * r, fv + Math.sin(a) * r, z);
      sq(S.pebble, pp(r0, a0, FZ + 0.006), pp(r0, a1, FZ + 0.006), pp(r1, a1, FZ + 0.006), pp(r1, a0, FZ + 0.006), k % 2 ? C.pebble : mul(C.pebble, 0.9), UP, 1.1);
      sq(BA.B.stone, pp(r1, a0, FZ + 0.008), pp(r1, a1, FZ + 0.008), pp(r2, a1, FZ + 0.008), pp(r2, a0, FZ + 0.008), C.stoneWarm, UP, 1.6);
    }
    // limestone bands across the square (the flagstones are laid in fields between them)
    for (const v of [pv0 + 3.4, pv1 - 0.5]) hq(BA.B.stone, pu0, v - 0.11, pu1, v + 0.11, FZ + 0.007, C.stoneWarm, 1.6);
    for (const u of [-5.1, 5.1]) hq(BA.B.stone, u - 0.11, stairV0, u + 0.11, pv1, FZ + 0.007, C.stoneWarm, 1.6);
  }
  // podium edge to the lawn (north) and a seat-height wall with a gap for the lane
  const [eu0, ev0, eu1, ev1] = bo.entry?.rect || [-2.2, 6.2, 2.2, 15.6];
  for (const [a, b] of [[pu0, eu0], [eu1, pu1]]) {
    vqV(S.stone, pv1, a, b, GZ - 0.1, FZ, C.stone, true);
    fb.box(BA.B.stone, a, pv1 - 0.42, FZ, b, pv1, FZ + 0.42, C.stone, 1.6);
    fb.box(BA.B.stone, a - 0.03, pv1 - 0.47, FZ + 0.42, b + 0.03, pv1 + 0.04, FZ + 0.5, C.stoneWarm, 1.6);
    obstWall(Q(a, pv1 - 0.42), Q(b, pv1 - 0.42), FZ - 0.2, FZ + 0.9);
  }
  vqU(S.stone, pu1 + 0.1, (bo.arcade?.rect || [0, 0, 0, 2.6])[3], pv1, GZ - 0.1, FZ, C.stone, true);
  // Via al Lago: a pebble lane with limestone kerbs down to the promenade
  {
    const vEnd = ev1 - 1.3, zEnd = GZ + 0.1;
    sq(S.pebble, Q(eu0, pv1, FZ), Q(eu1, pv1, FZ), Q(eu1, vEnd, zEnd), Q(eu0, vEnd, zEnd), C.pebble, UP, 1.1);
    walkQuad(Q(eu0, pv1, FZ), Q(eu1, pv1, FZ), Q(eu1, vEnd, zEnd), Q(eu0, vEnd, zEnd));
    for (const [u0, u1, sgn] of [[eu0 - 0.22, eu0, -1], [eu1, eu1 + 0.22, 1]]) {
      sq(BA.B.stone, Q(u0, pv1, FZ + 0.03), Q(u1, pv1, FZ + 0.03), Q(u1, vEnd, zEnd + 0.03), Q(u0, vEnd, zEnd + 0.03), C.stoneWarm, UP, 1.6);
      const uo = sgn < 0 ? u0 : u1;
      sq(BA.B.stone, Q(uo, pv1, GZ - 0.1), Q(uo, vEnd, GZ - 0.1), Q(uo, vEnd, zEnd + 0.03), Q(uo, pv1, FZ + 0.03), C.stone, [sgn, 0, 0], 1.6);
    }
    vqV(BA.B.stone, vEnd, eu0 - 0.22, eu1 + 0.22, GZ - 0.1, zEnd + 0.03, C.stone, true);
    // two lamp standards where the lane opens into the square, pots of lavender on the wall ends
    for (const sgn of [-1, 1]) {
      const p = Q(sgn * (eu1 + 0.55), pv1 - 0.21, 0);
      lampStandard(BA, p[0], p[1], FZ + 0.5, 0, 1, 2.7);
      const q = Q(sgn * (eu1 + 0.25), pv1 - 0.6, FZ);
      pot(BA, q[0] + sgn * 0.0, q[1] - 0.15, FZ, 0.26, 0.42, 'lavender');
    }
    lightAt(Q(0, pv1 - 0.5, FZ + 3.2), 0xffcf8a, 12, 4.5, 0, 0.55);
  }

  // ---- the upper lane, its retaining wall, balustrade and the broad stair ---------------------------------------------
  hq(S.pebble, lu0, lv0, lu1, lv1, UZ, C.pebble, 1.1);
  walkR(lu0, lv0, lu1, lv1, UZ);
  for (const v of [lv0 + 0.1, lv1 - 0.1]) hq(BA.B.stone, lu0, v - 0.1, lu1, v + 0.1, UZ + 0.004, C.stoneWarm, 1.6);
  vqV(S.rustic, lv1, pu0, pu1, GZ - 0.1, UZ, C.rustic, true, 1.4);
  fb.box(BA.B.stone, pu0, lv1 - 0.05, UZ - 0.16, pu1, lv1 + 0.08, UZ, C.stoneWarm, 1.6);   // coping string
  for (const [u, faceU] of [[lu0, false], [lu1, true]]) vqU(S.rustic, u, lv0, lv1, GZ - 0.1, UZ, C.rustic, faceU, 1.4);
  obstWall(Q(pu0, lv1), Q(stairU[0] - 0.3, lv1), GZ, UZ + 1.0);
  obstWall(Q(stairU[1] + 0.3, lv1), Q(pu1, lv1), GZ, UZ + 1.0);
  obstWall(Q(lu0, lv0), Q(lu0, lv1), GZ, UZ + 1.0);
  obstWall(Q(lu1, lv0), Q(lu1, lv1), GZ, UZ + 1.0);
  // balustrade on the lane edge (both sides of the stair)
  for (const [a, b] of [[pu0 + 0.1, stairU[0] - 0.3], [stairU[1] + 0.3, pu1 - 0.1]]) {
    const pa = Q(a, lv1 + 0.0, 0), pb = Q(b, lv1, 0);
    fb.box(BA.B.stone, a, lv1 - 0.36, UZ, b, lv1 - 0.04, UZ + 0.12, C.stoneWarm, 1.6);
    railShell(Q(a, lv1 - 0.2), Q(b, lv1 - 0.2), UZ + 0.86, UZ + 0.98, 0.26, BA.B.stone, 1);
    for (const u of [a, (a + b) / 2, b]) { const p = Q(u, lv1 - 0.2); pedestal(BA.B.stone, p[0], p[1], 0, UZ + 0.12, 0.86); }
    balusterRun(BA, Q(a, lv1 - 0.2), Q((a + b) / 2, lv1 - 0.2), UZ + 0.12);
    balusterRun(BA, Q((a + b) / 2, lv1 - 0.2), Q(b, lv1 - 0.2), UZ + 0.12);
    void pa; void pb;
  }
  // broad stair (nine risers) with sloping cheek walls; pots of geraniums climb the cheeks
  for (let k = 0; k < nRise; k++) {
    const vTop = stairV0 - k * tread, zt = FZ + rise * (k + 1);
    fb.box(S.stone, stairU[0], vTop - tread, FZ - 0.05, stairU[1], vTop, zt, k % 2 ? C.stoneWarm : mul(C.stoneWarm, 0.97), 1.6);
  }
  for (const [u0, u1, sgn] of [[stairU[0] - 0.3, stairU[0], -1], [stairU[1], stairU[1] + 0.3, 1]]) {
    const zb0 = FZ + 0.5, zb1 = UZ + 0.5, uo = sgn < 0 ? u0 : u1, ui = sgn < 0 ? u1 : u0;
    sq(BA.B.stone, Q(u0, stairV0, zb0), Q(u1, stairV0, zb0), Q(u1, lv1, zb1), Q(u0, lv1, zb1), C.stoneWarm, UP, 1.6);
    sq(BA.B.stone, Q(uo, stairV0, FZ), Q(uo, lv1, FZ), Q(uo, lv1, zb1), Q(uo, stairV0, zb0), C.stone, [sgn, 0, 0], 1.6);
    sq(BA.B.stone, Q(ui, stairV0, FZ), Q(ui, lv1, FZ), Q(ui, lv1, zb1), Q(ui, stairV0, zb0), C.stone, [-sgn, 0, 0], 1.6);
    vqV(BA.B.stone, stairV0, u0, u1, FZ, zb0, C.stone, true);
    obstWall(Q(uo, stairV0), Q(uo, lv1), FZ - 0.2, UZ + 1.0);
    for (let k = 0; k < 3; k++) {
      const t = (k + 0.5) / 3, vv = stairV0 + (lv1 - stairV0) * t, zz = zb0 + (zb1 - zb0) * t;
      const p = Q((u0 + u1) / 2, vv, zz);
      pot(BA, p[0], p[1], zz, 0.14, 0.24, 'geranium');
    }
  }
  walkQuad(Q(stairU[0], stairV0 + 0.02, FZ), Q(stairU[1], stairV0 + 0.02, FZ), Q(stairU[1], lv1, UZ), Q(stairU[0], lv1, UZ));

  // ---- houses ---------------------------------------------------------------------------------------------------------
  // Facade frame: u along the front (0..W), v into the house, w absolute. Front face at v = 0 (normal -v).
  const facadeFrame = (h) => {
    const [u0, v0, u1, v1] = h.rect;
    if (h.faces === 'E') return { f: new Frame2D(BX + u1, BY + v0, 0, Math.PI / 2), W: v1 - v0, Dd: u1 - u0 };
    if (h.faces === 'W') return { f: new Frame2D(BX + u0, BY + v1, 0, -Math.PI / 2), W: v1 - v0, Dd: u1 - u0 };
    if (h.faces === 'S') return { f: new Frame2D(BX + u0, BY + v0, 0, 0), W: u1 - u0, Dd: v1 - v0 };
    return { f: new Frame2D(BX + u1, BY + v1, 0, Math.PI), W: u1 - u0, Dd: v1 - v0 };
  };
  // wall face with openings: holes [{ a, b, lo, hi, arch }] (arch: semicircle above hi); outward normal -v
  function wallHoles(bk, f, u0, u1, z0, z1, holes, col, tile = 2.2, v = 0, inward = false) {
    const nOut = inward ? [-f.s, f.c, 0] : [f.s, -f.c, 0];
    const Pt = (u, z) => f.pt(u, v, z);
    const face = (a, b, za, zb) => { if (b - a > 1e-4 && zb - za > 1e-4) sq(bk, Pt(a, za), Pt(b, za), Pt(b, zb), Pt(a, zb), col, nOut, tile); };
    let cur = u0;
    for (const h of [...holes].sort((p, q) => p.a - q.a)) {
      face(cur, h.a, z0, z1);
      face(h.a, h.b, z0, h.lo);
      if (!h.arch) face(h.a, h.b, h.hi, z1);
      else {
        const r = (h.b - h.a) / 2, cm = (h.a + h.b) / 2, segs = 8;
        for (let i = 0; i < segs; i++) {
          const a0 = Math.PI * (1 - i / segs), a1 = Math.PI * (1 - (i + 1) / segs);
          const x0 = cm + Math.cos(a0) * r, x1 = cm + Math.cos(a1) * r, y0 = h.hi + Math.sin(a0) * r, y1 = h.hi + Math.sin(a1) * r;
          sq(bk, Pt(x0, y0), Pt(x1, y1), Pt(x1, z1), Pt(x0, z1), col, nOut, tile);
        }
      }
      cur = h.b;
    }
    face(cur, u1, z0, z1);
  }
  // reveals of an opening (depth d) in plain detail; the glass / door sits at v = d
  function reveals(A, f, h, d, col) {
    const P = (u, v, z) => f.pt(u, v, z);
    const nU = [f.c, f.s, 0], nUm = [-f.c, -f.s, 0];
    quad(A.B.plain, P(h.a, 0, h.lo), P(h.a, d, h.lo), P(h.a, d, h.hi), P(h.a, 0, h.hi), col, nU);
    quad(A.B.plain, P(h.b, 0, h.lo), P(h.b, d, h.lo), P(h.b, d, h.hi), P(h.b, 0, h.hi), col, nUm);
    quad(A.B.plain, P(h.a, 0, h.lo), P(h.b, 0, h.lo), P(h.b, d, h.lo), P(h.a, d, h.lo), mul(col, 1.05), UP);
    if (!h.arch) quad(A.B.plain, P(h.a, 0, h.hi), P(h.b, 0, h.hi), P(h.b, d, h.hi), P(h.a, d, h.hi), mul(col, 0.8), DOWN);
    else {
      const r = (h.b - h.a) / 2, cm = (h.a + h.b) / 2, segs = 8;
      for (let i = 0; i < segs; i++) {
        const a0 = Math.PI * (1 - i / segs), a1 = Math.PI * (1 - (i + 1) / segs);
        const x0 = cm + Math.cos(a0) * r, x1 = cm + Math.cos(a1) * r, y0 = h.hi + Math.sin(a0) * r, y1 = h.hi + Math.sin(a1) * r;
        const am = (a0 + a1) / 2, nn = [-Math.cos(am) * f.c, -Math.cos(am) * f.s, -Math.sin(am)];
        quad(A.B.plain, P(x0, 0, y0), P(x1, 0, y1), P(x1, d, y1), P(x0, d, y0), mul(col, 0.85), nn);
      }
    }
  }
  // stone arch ring (archivolt) proud of the wall around a round-headed opening
  function archRing(A, f, h, col, w = 0.13, proud = 0.05) {
    const r0 = (h.b - h.a) / 2, r1 = r0 + w, cm = (h.a + h.b) / 2, segs = 9, P = (u, v, z) => f.pt(u, v, z);
    const nO = [f.s, -f.c, 0];
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI * (1 - i / segs), a1 = Math.PI * (1 - (i + 1) / segs);
      const p = (a, r, v) => P(cm + Math.cos(a) * r, v, h.hi + Math.sin(a) * r);
      quad(A.B.plain, p(a0, r0, -proud), p(a1, r0, -proud), p(a1, r1, -proud), p(a0, r1, -proud), col, nO);
      const am = (a0 + a1) / 2;
      quad(A.B.plain, p(a0, r1, 0), p(a1, r1, 0), p(a1, r1, -proud), p(a0, r1, -proud), mul(col, 0.92), [Math.cos(am) * f.c, Math.cos(am) * f.s, Math.sin(am)]);
    }
    // keystone
    f.box(A.B.plain, cm - 0.09, -proud - 0.02, h.hi + r0 - 0.02, cm + 0.09, 0.0, h.hi + r1 + 0.06, mul(col, 1.03), 2);
    // jambs
    for (const [a, b] of [[h.a - w, h.a], [h.b, h.b + w]]) f.box(A.B.plain, a, -proud, h.lo, b, 0, h.hi, col, 2);
  }
  function shutterLeaf(A, f, u0, u1, z0, z1, col, v = -0.03) {
    f.box(A.B.plain, u0, v - 0.025, z0, u1, v + 0.005, z1, mul(col, 0.92), 2);
    const n = Math.max(4, Math.round((z1 - z0 - 0.16) / 0.11));
    for (let k = 0; k < n; k++) {
      const z = z0 + 0.08 + ((z1 - z0 - 0.16) * (k + 0.5)) / n;
      const a = f.pt(u0 + 0.05, v - 0.03, z - 0.035), b = f.pt(u1 - 0.05, v - 0.03, z - 0.035), c = f.pt(u1 - 0.05, v - 0.05, z + 0.03), d = f.pt(u0 + 0.05, v - 0.05, z + 0.03);
      quad(A.B.plain, a, b, c, d, col, [f.s * 0.6, -f.c * 0.6, 0.8]);
    }
  }
  // a window: reveals, sill, white frame with a glazing bar, dark glass lit at night, open or closed shutters,
  // optional flower box or iron grille
  function windowUnit(A, f, h, o) {
    const D = o.applied ? -0.016 : (o.depth ?? 0.2), wall = o.wallCol;
    if (!o.applied) reveals(A, f, h, D, mul(wall, 0.94));
    const P = (u, v, z) => f.pt(u, v, z);
    const lit = o.lit ?? (rnd() < 0.6);
    const g = lit ? mul(C.winGlow, 0.7 + rnd() * 0.6) : [0, 0, 0];
    if (!h.arch) quad(A.B.skin, P(h.a, D, h.lo), P(h.b, D, h.lo), P(h.b, D, h.hi), P(h.a, D, h.hi), g, [f.s, -f.c, 0]);
    else {
      quad(A.B.skin, P(h.a, D, h.lo), P(h.b, D, h.lo), P(h.b, D, h.hi), P(h.a, D, h.hi), g, [f.s, -f.c, 0]);
      const r = (h.b - h.a) / 2, cm = (h.a + h.b) / 2;
      for (let i = 0; i < 8; i++) { const a0 = Math.PI * (i / 8), a1 = Math.PI * ((i + 1) / 8); tri(A.B.skin, P(cm, D, h.hi), P(cm + Math.cos(a0) * r, D, h.hi + Math.sin(a0) * r), P(cm + Math.cos(a1) * r, D, h.hi + Math.sin(a1) * r), [f.s, -f.c, 0], g); }
    }
    const fc = o.frameCol || C.frame, fw = 0.06;
    f.box(A.B.plain, h.a, D - 0.06, h.lo, h.a + fw, D, h.hi, fc, 2);
    f.box(A.B.plain, h.b - fw, D - 0.06, h.lo, h.b, D, h.hi, fc, 2);
    f.box(A.B.plain, h.a, D - 0.06, h.hi - fw, h.b, D, h.hi, fc, 2);
    f.box(A.B.plain, h.a, D - 0.06, h.lo, h.b, D, h.lo + fw, fc, 2);
    f.box(A.B.plain, (h.a + h.b) / 2 - 0.025, D - 0.05, h.lo, (h.a + h.b) / 2 + 0.025, D - 0.01, h.hi, fc, 2);
    if (h.hi - h.lo > 1.2) f.box(A.B.plain, h.a, D - 0.05, h.lo + (h.hi - h.lo) * 0.62, h.b, D - 0.01, h.lo + (h.hi - h.lo) * 0.62 + 0.04, fc, 2);
    if (o.sill !== false) f.box(A.B.plain, h.a - 0.07, -0.07, h.lo - 0.07, h.b + 0.07, 0.05, h.lo, C.stoneWarm, 2);
    if (!h.arch && o.lintel !== false) f.box(A.B.plain, h.a - 0.06, -0.025, h.hi, h.b + 0.06, 0.0, h.hi + 0.1, mul(C.stoneWarm, 0.98), 2);
    const w = h.b - h.a;
    if (o.shutters) {
      if (o.closed) { shutterLeaf(A, f, h.a + 0.02, (h.a + h.b) / 2, h.lo + 0.02, h.hi - 0.02, o.shutters, 0.03); shutterLeaf(A, f, (h.a + h.b) / 2, h.b - 0.02, h.lo + 0.02, h.hi - 0.02, o.shutters, 0.03); }
      else { shutterLeaf(A, f, h.a - w / 2 - 0.02, h.a - 0.02, h.lo, h.hi, o.shutters); shutterLeaf(A, f, h.b + 0.02, h.b + w / 2 + 0.02, h.lo, h.hi, o.shutters); }
    }
    if (o.flowerBox) {
      f.box(A.B.plain, h.a - 0.02, -0.28, h.lo - 0.26, h.b + 0.02, -0.07, h.lo - 0.08, o.boxCol || C.terracotta, 2);
      for (let k = 0; k < 2; k++) addBeam(A.B.plain, f.pt(h.a + 0.1 + k * (w - 0.2), -0.02, h.lo - 0.36), f.pt(h.a + 0.1 + k * (w - 0.2), -0.24, h.lo - 0.26), 0.012, C.iron, 4);
      const c0 = f.pt(h.a, -0.17, h.lo - 0.08);
      for (let k = 0; k < 5; k++) {
        const t = (k + 0.5) / 5, p = f.pt(h.a + w * t, -0.17 + (rnd() - 0.5) * 0.06, h.lo - 0.1);
        cushion(A.B.leaf, p[0], p[1], p[2], 0.13, 0.1, 0.14, 9, [C.leaf, C.leafDark, C.leafLight]);
        // solid geranium heads (lit petals, no alpha card) and a trailing leaf spilling over the box front
        const fc = o.flowers || (k % 2 ? C.geranium : C.geraniumPink);
        for (let q = 0; q < 2; q++) { const a = rnd() * 6.28; bloom(A.B.leaf, p[0] + Math.cos(a) * 0.05, p[1] + Math.sin(a) * 0.04, p[2] + 0.1 + q * 0.04, 0.05 + rnd() * 0.015, mul(fc, 0.92 + rnd() * 0.16), rnd() * 6.28, (rnd() - 0.5) * 0.6); }
        if (k % 2 === 0) { const d = f.pt(0, -1, 0), o0 = f.pt(0, 0, 0); leaf(A.B.leaf, [p[0], p[1], p[2] - 0.02], [d[0] - o0[0], d[1] - o0[1], -1.1], 0.2, 0.06, C.leaf, 0.3); }
      }
      void c0;
    }
    if (o.grille) for (let k = 1; k < 5; k++) { const u = h.a + (w * k) / 5; addBeam(A.B.plain, f.pt(u, 0.06, h.lo), f.pt(u, 0.06, h.hi), 0.009, C.iron, 4); }
  }
  // a door: arched opening with a stone ring, a panelled leaf (or open for shops), fan-light, number plaque, lantern
  function doorUnit(A, f, h, o) {
    const D = 0.24, P = (u, v, z) => f.pt(u, v, z);
    reveals(A, f, h, D, mul(o.wallCol, 0.93));
    archRing(A, f, h, C.stoneWarm);
    f.box(A.B.plain, h.a - 0.2, -0.3, h.lo - 0.0, h.b + 0.2, 0.0, h.lo + 0.12, C.stoneWarm, 2);   // doorstep
    if (!o.open) {
      const dc = o.doorCol || C.teak;
      f.box(A.B.plain, h.a, D - 0.06, h.lo, h.b, D, h.hi, dc, 2);
      for (const [a, b] of [[h.a + 0.08, (h.a + h.b) / 2 - 0.04], [(h.a + h.b) / 2 + 0.04, h.b - 0.08]]) {
        f.box(A.B.plain, a, D - 0.09, h.lo + 0.2, b, D - 0.06, h.lo + 0.95, mul(dc, 0.88), 2);
        f.box(A.B.plain, a, D - 0.09, h.lo + 1.1, b, D - 0.06, h.hi - 0.15, mul(dc, 0.88), 2);
      }
      lathe(A.B.plain, ...P((h.a + h.b) / 2 + 0.14, D - 0.1, h.lo + 1.05), [[0.001, -0.03], [0.03, 0], [0.001, 0.03]], 6, C.brass);
      const r = (h.b - h.a) / 2, cm = (h.a + h.b) / 2, g = o.lit ? C.winGlow : mul(C.winGlow, 0.3);
      for (let i = 0; i < 8; i++) { const a0 = Math.PI * (i / 8), a1 = Math.PI * ((i + 1) / 8); tri(A.B.skin, P(cm, D - 0.02, h.hi), P(cm + Math.cos(a0) * r, D - 0.02, h.hi + Math.sin(a0) * r), P(cm + Math.cos(a1) * r, D - 0.02, h.hi + Math.sin(a1) * r), [f.s, -f.c, 0], g); }
      for (let i = 1; i < 4; i++) { const a = Math.PI * (i / 4); addBeam(A.B.plain, P(cm, D - 0.04, h.hi), P(cm + Math.cos(a) * r, D - 0.04, h.hi + Math.sin(a) * r), 0.012, C.frame, 4); }
    }
    if (o.number) {
      const u = h.b + 0.32;
      f.box(A.B.plain, u - 0.11, -0.02, h.lo + 1.65, u + 0.11, 0.0, h.lo + 1.87, C.boatWhite, 2);
      f.box(A.B.plain, u - 0.09, -0.025, h.lo + 1.67, u + 0.09, -0.015, h.lo + 1.85, C.vintage, 2);
      f.box(A.B.plain, u - 0.06, -0.03, h.lo + 1.7, u + 0.06, -0.02, h.lo + 1.82, C.boatWhite, 2);
    }
    if (o.lantern) {
      const u = h.a - 0.36, z = h.lo + 2.45;
      addBeam(A.B.plain, P(u, 0, z + 0.12), P(u, -0.36, z + 0.12), 0.014, C.iron, 4);
      tube(A.B.plain, [P(u, -0.02, z - 0.2), P(u, -0.2, z - 0.05), P(u, -0.3, z + 0.1)], 0.01, 4, C.iron);
      const lp = P(u, -0.36, z - 0.22);
      lathe(A.B.plain, lp[0], lp[1], lp[2] - 0.03, [[0.03, 0], [0.08, 0.04]], 6, C.iron);
      lathe(A.B.glow, lp[0], lp[1], lp[2] + 0.01, [[0.07, 0], [0.09, 0.2], [0.075, 0.26]], 6, C.lantern);
      lathe(A.B.plain, lp[0], lp[1], lp[2] + 0.27, [[0.11, 0], [0.04, 0.08], [0, 0.12]], 6, C.iron);
      lightAt([lp[0], lp[1], lp[2] + 0.2], 0xffc27a, 7, 2.2, 0, 0.35);
    }
  }
  function balcony(A, f, c, z, o) {
    const w = o.w ?? 1.9, dpt = 0.75, P = (u, v, w2) => f.pt(u, v, w2);
    f.box(A.B.plain, c - w / 2, -dpt, z - 0.14, c + w / 2, 0.0, z, C.stoneWarm, 2);
    for (const u of [c - w / 2 + 0.2, c + w / 2 - 0.2]) {
      f.box(A.B.plain, u - 0.07, -0.55, z - 0.32, u + 0.07, 0, z - 0.14, C.stoneWarm, 2);
    }
    const rh = z + 0.95, path = [[c - w / 2 + 0.04, -0.02], [c - w / 2 + 0.04, -dpt + 0.05], [c + w / 2 - 0.04, -dpt + 0.05], [c + w / 2 - 0.04, -0.02]];
    for (let i = 0; i < path.length - 1; i++) {
      const [a, b] = [path[i], path[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.12));
      addBeam(A.B.plain, P(a[0], a[1], rh), P(b[0], b[1], rh), 0.022, C.iron, 4);
      addBeam(A.B.plain, P(a[0], a[1], z + 0.08), P(b[0], b[1], z + 0.08), 0.012, C.iron, 4);
      for (let k = 0; k <= n; k++) { const t = k / n, u = a[0] + (b[0] - a[0]) * t, v = a[1] + (b[1] - a[1]) * t; addBeam(A.B.plain, P(u, v, z), P(u, v, rh), 0.008, C.iron, 3); }
    }
    for (const du of [-w / 2 + 0.25, w / 2 - 0.25]) { const p = P(c + du, -dpt + 0.25, z); pot(A, p[0], p[1], z, 0.16, 0.28, o.potPlant || 'geranium'); }
    if (o.boug) {
      // bougainvillea spilling over the rail
      for (let k = 0; k < 5; k++) { const p = P(c - w / 2 + 0.15 + k * (w - 0.3) / 4, -dpt + 0.02, rh + 0.05); bougClump(A.B.leaf, p[0], p[1], p[2], 0.32, 40, 4, true); }
    }
  }

  // A lived-in roof terrace on a flat roof: terracotta pavers, a lime-washed stair head with a painted door, a timber
  // pergola with a climber, pots, and on some a line of washing that moves in the wind.
  let roofN = 0;
  function roofTerrace(h, f, W, Dd, z, tint, shut) {
    const A = BA, P = (u, v, w) => f.pt(u, v, w), k = roofN++;
    sq(S.flag, P(0.2, 0.2, z + 0.01), P(W - 0.2, 0.2, z + 0.01), P(W - 0.2, Dd - 0.2, z + 0.01), P(0.2, Dd - 0.2, z + 0.01), cr('#c98a62'), UP, 0.9);
    // stair head at the back corner (the side away from the square)
    const sw = 1.35, sd = 1.15, su0 = k % 2 ? 0.2 : W - 0.2 - sw;
    f.box(S.ww, su0, Dd - 0.2 - sd, z, su0 + sw, Dd - 0.2, z + 2.15, tint, 2.2);
    f.box(BA.B.stone, su0 - 0.05, Dd - 0.25 - sd, z + 2.15, su0 + sw + 0.05, Dd - 0.15, z + 2.23, C.stoneWarm, 1.6);
    f.box(A.B.plain, su0 + 0.3, Dd - 0.2 - sd - 0.03, z + 0.02, su0 + 1.05, Dd - 0.2 - sd + 0.01, z + 1.95, shut, 2);
    // pergola over the front half: four posts, two beams, slats, a vine and a bougainvillea at one post
    const pu0 = 0.55, pu1 = W - 0.55, pv0 = 0.55, pv1 = Math.min(Dd - 0.4 - sd, 2.9), ph = z + 2.25;
    if (pv1 - pv0 > 1.1) {
      for (const [u, v] of [[pu0, pv0], [pu1, pv0], [pu0, pv1], [pu1, pv1]]) f.box(A.B.plain, u - 0.06, v - 0.06, z, u + 0.06, v + 0.06, ph, C.teak, 2);
      for (const v of [pv0, pv1]) f.box(A.B.plain, pu0 - 0.25, v - 0.05, ph, pu1 + 0.25, v + 0.05, ph + 0.16, C.teakDark, 2);
      for (let u = pu0; u <= pu1 + 1e-3; u += 0.42) f.box(A.B.plain, u - 0.03, pv0 - 0.3, ph + 0.16, u + 0.03, pv1 + 0.3, ph + 0.24, C.teak, 2);
      for (let i = 0; i < 26; i++) {
        const u = pu0 + rnd() * (pu1 - pu0), v = pv0 + rnd() * (pv1 - pv0), p = P(u, v, ph + 0.26);
        cushion(A.B.leaf, p[0], p[1], p[2] - 0.05, 0.32, 0.32, 0.12, 10, [C.leaf, C.leafDark, C.leafLight]);
      }
      const bp = P(pu0, pv0, 0);
      for (let i = 0; i < 4; i++) bougClump(A.B.leaf, bp[0], bp[1], z + 0.5 + i * 0.5, 0.26 + i * 0.04, 20, 3);
      // a little table with two chairs under it
      const tp = P((pu0 + pu1) / 2, (pv0 + pv1) / 2, z);
      A.inst.table.push([[tp[0], tp[1], z], k]);
      for (const sgn of [-1, 1]) { const cp = P((pu0 + pu1) / 2 + sgn * 0.62, (pv0 + pv1) / 2, z); A.inst.chair.push([cp, Math.atan2(-(tp[0] - cp[0]), tp[1] - cp[1])]); }
    }
    // pots along the parapet
    for (const [u, v, plant] of [[0.55, Dd - 0.55 - (k % 2 ? 0 : sd), 'lemon'], [W - 0.55, 0.5, 'geranium'], [W / 2, 0.42, 'geranium'], [W - 0.55, Dd / 2, 'boxball']]) {
      if (u > su0 - 0.3 && u < su0 + sw + 0.3 && v > Dd - 0.5 - sd) continue;
      const p = P(u, v, z);
      pot(A, p[0], p[1], z, plant === 'lemon' ? 0.26 : 0.2, plant === 'lemon' ? 0.45 : 0.32, plant);
    }
    // washing on every other terrace: a line between two iron posts, linen and blue cloths pinned along it
    if (k % 2 === 0 && Dd > 3.6) {
      const lv = Dd - 0.2 - sd - 0.45, la = P(0.45, lv, 0), lb = P(W - 0.45 - (k % 2 ? 0 : sw), lv, 0);
      for (const q of [la, lb]) addBeam(A.B.plain, [q[0], q[1], z], [q[0], q[1], z + 1.75], 0.018, C.iron, 4);
      addBeam(A.B.plain, [la[0], la[1], z + 1.7], [lb[0], lb[1], z + 1.7], 0.005, C.linen, 3);
      const L = Math.hypot(lb[0] - la[0], lb[1] - la[1]), n = Math.max(2, Math.floor(L / 0.75));
      for (let i = 0; i < n; i++) {
        const t0 = (i + 0.15) / n, t1 = (i + 0.85) / n, hh = 0.5 + rnd() * 0.35, col = [C.linen, C.vintage, C.boatWhite, cr('#e8d7b8')][(i + k) % 4];
        const q0 = [la[0] + (lb[0] - la[0]) * t0, la[1] + (lb[1] - la[1]) * t0], q1 = [la[0] + (lb[0] - la[0]) * t1, la[1] + (lb[1] - la[1]) * t1];
        quad(A.B.cloth, [q0[0], q0[1], z + 1.69], [q1[0], q1[1], z + 1.69], [q1[0], q1[1], z + 1.69 - hh], [q0[0], q0[1], z + 1.69 - hh], col, [f.s, -f.c, 0], [[0, 0], [0, 0], [1, 1], [1, 1]]);
      }
    }
  }

  const houses = bo.houses || [];
  const shopFronts = [];
  for (const h of houses) {
    const { f, W, Dd } = facadeFrame(h);
    const g = h.upper ? UZ : FZ;
    const floors = h.floors || 2, GF = 3.3, UF = 3.0;
    const top = g + GF + UF * (floors - 1);
    const flat = h.roof === 'flat';
    const wallTop = flat ? top + 0.6 : top;
    const tone = TONE[h.tone] || C.white;
    const tint = mul(tone, 0.97 + rnd() * 0.05);
    const shut = SHUTTER[h.shutters] || C.vintage;
    const P = (u, v, z) => f.pt(u, v, z);
    // bays
    const nb = Math.max(1, Math.round((W - 0.6) / 1.75));
    const bayC = Array.from({ length: nb }, (_, i) => (W * (i + 0.5)) / nb);
    const doorBay = h.shop ? -1 : Math.min(nb - 1, Math.floor(nb / 2));
    // ground-floor openings
    const holesG = [];
    if (h.shop) {
      if (nb >= 3) {
        holesG.push({ a: bayC[0] - 0.62, b: bayC[0] + 0.62, lo: g + 0.0, hi: g + 2.2, arch: true, kind: 'shopdoor' });
        holesG.push({ a: bayC[1] - 0.82, b: bayC[nb - 1] + 0.82 > W - 0.4 ? W - 0.45 : bayC[nb - 1] + 0.82, lo: g + 0.55, hi: g + 2.2, arch: false, kind: 'shopwin' });
      } else {
        holesG.push({ a: bayC[0] - 0.62, b: bayC[0] + 0.62, lo: g, hi: g + 2.2, arch: true, kind: 'shopdoor' });
        if (nb > 1) holesG.push({ a: bayC[1] - 0.72, b: bayC[1] + 0.72, lo: g + 0.55, hi: g + 2.05, arch: true, kind: 'shopwin' });
      }
    } else {
      bayC.forEach((c, i) => {
        if (i === doorBay) holesG.push({ a: c - 0.55, b: c + 0.55, lo: g, hi: g + 2.2, arch: true, kind: 'door' });
        else holesG.push({ a: c - 0.42, b: c + 0.42, lo: g + 1.0, hi: g + 2.3, arch: false, kind: 'win' });
      });
    }
    // upper floors
    const holesU = [];
    for (let fl = 1; fl < floors; fl++) {
      const zf = g + GF + UF * (fl - 1);
      bayC.forEach((c, i) => {
        const french = h.balcony && fl === 1 && i === Math.floor(nb / 2);
        holesU.push({ a: c - (french ? 0.5 : 0.42), b: c + (french ? 0.5 : 0.42), lo: zf + (french ? 0.0 : 0.85), hi: zf + (french ? 2.25 : 2.3), arch: false, kind: french ? 'french' : 'win', fl, i });
      });
    }
    // front wall (shell, with real openings), other walls plain, string courses, plinth
    const bands = [[GZ - 0.1, g + GF, holesG]];
    for (let fl = 1; fl < floors; fl++) bands.push([g + GF + UF * (fl - 1), g + GF + UF * fl, holesU.filter((x) => x.fl === fl)]);
    bands.push([top, wallTop, []]);
    for (const [z0, z1, hs] of bands) if (z1 > z0 + 1e-3) wallHoles(S.ww, f, 0, W, z0, z1, hs, tint, 2.2);
    const back = (u0, v0, u1, v1, nrm) => sq(S.ww, P(u0, v0, GZ - 0.1), P(u1, v1, GZ - 0.1), P(u1, v1, wallTop), P(u0, v0, wallTop), tint, nrm, 2.2);
    const nIn = [-f.s, f.c, 0], nU = [f.c, f.s, 0];
    back(0, Dd, W, Dd, nIn);
    back(0, 0, 0, Dd, mul(nU, -1));
    back(W, 0, W, Dd, nU);
    // plinth course and string courses
    f.box(BA.B.stone, -0.04, -0.05, g - 0.05, W + 0.04, 0.0, g + 0.42, C.stoneDark, 1.6);
    if (h.upper) {
      // the plinth storey below the lane level shows on the back and the ends: rusticated stone
      for (const [a, b, nrm] of [[[0, Dd], [W, Dd], nIn], [[0, 0], [0, Dd], mul(nU, -1)], [[W, 0], [W, Dd], nU]]) {
        const va = P(a[0], a[1], 0), vb = P(b[0], b[1], 0), off = [nrm[0] * 0.04, nrm[1] * 0.04];
        sq(S.rustic, [va[0] + off[0], va[1] + off[1], GZ - 0.1], [vb[0] + off[0], vb[1] + off[1], GZ - 0.1], [vb[0] + off[0], vb[1] + off[1], g + 0.3], [va[0] + off[0], va[1] + off[1], g + 0.3], C.rustic, nrm, 1.4);
      }
    }
    for (let fl = 1; fl < floors; fl++) f.box(BA.B.stone, -0.06, -0.08, g + GF + UF * (fl - 1) - 0.12, W + 0.06, 0.0, g + GF + UF * (fl - 1) + 0.02, C.stoneWarm, 1.6);
    // roof
    if (flat) {
      sq(S.ww, P(0.2, 0.2, top + 0.12), P(W - 0.2, 0.2, top + 0.12), P(W - 0.2, Dd - 0.2, top + 0.12), P(0.2, Dd - 0.2, top + 0.12), mul(tint, 0.9), UP, 2.2);
      for (const [a, b, c2, d] of [[-0.06, -0.1, W + 0.06, 0.22], [-0.06, Dd - 0.22, W + 0.06, Dd + 0.06], [-0.06, -0.1, 0.22, Dd + 0.06], [W - 0.22, -0.1, W + 0.06, Dd + 0.06]]) f.box(BA.B.stone, a, b, wallTop, c2, d, wallTop + 0.09, C.stoneWarm, 1.6);
      // parapet inner faces
      for (const [a, b, nrm] of [[[0.2, 0.2], [W - 0.2, 0.2], nIn], [[0.2, Dd - 0.2], [W - 0.2, Dd - 0.2], mul(nIn, -1)], [[0.2, 0.2], [0.2, Dd - 0.2], nU], [[W - 0.2, 0.2], [W - 0.2, Dd - 0.2], mul(nU, -1)]]) sq(S.ww, P(a[0], a[1], top + 0.12), P(b[0], b[1], top + 0.12), P(b[0], b[1], wallTop), P(a[0], a[1], wallTop), mul(tint, 0.92), nrm, 2.2);
      roofTerrace(h, f, W, Dd, top + 0.12, tint, shut);
    } else {
      const ov = 0.42, rise2 = Math.tan(0.36) * (Dd / 2 + ov);
      f.box(BA.B.stone, -0.08, -0.14, top - 0.16, W + 0.08, Dd + 0.14, top, C.stoneWarm, 1.6);   // eaves cornice
      f.gableRoof(S.roof, -0.14, W + 0.14, -ov, Dd + ov, top - 0.1, top - 0.1 + rise2, mul([1, 1, 1], 0.94 + rnd() * 0.1), 1.6);
      f.gableWall(S.ww, 0, 0, Dd, top, top + Math.tan(0.36) * (Dd / 2), false, tint, 2.2);
      f.gableWall(S.ww, W, 0, Dd, top, top + Math.tan(0.36) * (Dd / 2), true, tint, 2.2);
      // ridge tiles and a little chimney
      const r0 = P(-0.14, Dd / 2, top - 0.1 + rise2), r1 = P(W + 0.14, Dd / 2, top - 0.1 + rise2);
      tube(S.roof, [r0, r1], 0.09, 5, mul([1, 1, 1], 0.86));
      const cu = W * (0.25 + rnd() * 0.5);
      f.box(S.ww, cu - 0.25, Dd / 2 + 0.1, top, cu + 0.25, Dd / 2 + 0.55, top + rise2 + 0.7, tint, 2.2);
      f.box(BA.B.stone, cu - 0.3, Dd / 2 + 0.05, top + rise2 + 0.7, cu + 0.3, Dd / 2 + 0.6, top + rise2 + 0.78, C.stoneWarm, 1.6);
    }
    // obstacles: the house box, with the shop door open
    const corners = [P(0, 0), P(W, 0), P(W, Dd), P(0, Dd)].map((p) => [p[0], p[1]]);
    if (h.shop) {
      const dh = holesG.find((x) => x.kind === 'shopdoor');
      obstWall(corners[0], P(dh.a, 0), GZ, wallTop); obstWall(P(dh.b, 0), corners[1], GZ, wallTop);
      obstWall(corners[1], corners[2], GZ, wallTop); obstWall(corners[2], corners[3], GZ, wallTop); obstWall(corners[3], corners[0], GZ, wallTop);
    } else obstLoop(corners, GZ, wallTop);

    // ---- facade detail ----
    const A = BA;
    const lit = rnd() < 0.7;
    for (const hh of holesG) {
      if (hh.kind === 'door') doorUnit(A, f, hh, { wallCol: tint, doorCol: rnd() < 0.5 ? shut : C.teak, number: h.number, lantern: (h.number || 0) % 4 === 1, lit });
      else if (hh.kind === 'win') windowUnit(A, f, hh, { wallCol: tint, shutters: shut, closed: rnd() < 0.25, grille: true, lit: lit && rnd() < 0.7 });
    }
    for (const hh of holesU) {
      if (hh.kind === 'french') {
        windowUnit(A, f, hh, { wallCol: tint, shutters: shut, sill: false, lit });
        balcony(A, f, (hh.a + hh.b) / 2, hh.lo, { boug: h.tone === 'white' || h.tone === 'yellow', w: Math.min(2.2, W - 0.6) });
      } else windowUnit(A, f, hh, { wallCol: tint, shutters: shut, closed: rnd() < 0.2, flowerBox: rnd() < 0.55, boxCol: rnd() < 0.5 ? C.terracotta : shut, lit: lit && rnd() < 0.6 });
    }
    // windows applied on the back and the open end (they face the lawn / the pond)
    for (const [ou, ov, along, nrmYaw, len] of [[W, Dd, -1, Math.PI, W]]) {
      const fb2 = new Frame2D(...P(ou, ov + 0.001, 0).slice(0, 2), 0, f.yaw + nrmYaw);
      const nbb = Math.max(1, Math.round((len - 0.6) / 2.2));
      for (let fl = 0; fl < floors; fl++) {
        const zf = fl === 0 ? g : g + GF + UF * (fl - 1);
        for (let i = 0; i < nbb; i++) {
          const c = (len * (i + 0.5)) / nbb;
          const hh = { a: c - 0.38, b: c + 0.38, lo: zf + 0.95, hi: zf + 2.2, arch: false };
          windowUnit(A, fb2, hh, { wallCol: tint, shutters: shut, closed: rnd() < 0.5, applied: true, lit: lit && rnd() < 0.4 });
        }
      }
      void along;
    }
    // shop fronts: awning, sign, open interior
    if (h.shop) shopFronts.push({ h, f, W, Dd, g, holesG, tint, shut });
    // bougainvillea climbing beside the door of the white and yellow houses
    if ((h.tone === 'white' || h.tone === 'rose') && !h.shop && h.balcony !== true && rnd() < 0.8) {
      const c = holesG[0].a - 0.5;
      for (let k = 0; k < 6; k++) { const p = P(c + (rnd() - 0.5) * 0.3, -0.22, g + 0.4 + k * 0.5); bougClump(A.B.leaf, p[0], p[1], p[2], 0.28 + k * 0.03, 26, 3); }
      const p = P(c, -0.25, g); pot(A, p[0], p[1], g, 0.24, 0.4, null);
    }
    // pots at the doorsteps
    const dh = holesG.find((x) => x.kind === 'door');
    if (dh) for (const du of [-0.4, 0.4]) { if (rnd() < 0.6) { const p = P(du < 0 ? dh.a + du : dh.b + du, -0.32, g); pot(A, p[0], p[1], g + 0.0, 0.2, 0.34, rnd() < 0.5 ? 'geranium' : 'boxball'); } }
  }

  // ---- shops: the bakery-gelateria (piazza) and the bookshop (upper lane) ---------------------------------------------
  for (const sf of shopFronts) {
    const { h, f, W, Dd, g, holesG, tint, shut } = sf;
    const A = BA, P = (u, v, z) => f.pt(u, v, z);
    const T = 0.32, H = 3.3 - 0.25;
    const door = holesG.find((x) => x.kind === 'shopdoor'), win = holesG.find((x) => x.kind === 'shopwin');
    reveals(A, f, door, T, mul(tint, 0.93)); archRing(A, f, door, C.stoneWarm);
    f.box(A.B.plain, door.a - 0.2, -0.3, door.lo, door.b + 0.2, 0, door.lo + 0.05, C.stoneWarm, 2);
    if (win) {
      reveals(A, f, win, T, mul(tint, 0.93));
      if (win.arch) archRing(A, f, win, C.stoneWarm);
      // shop window: glazing bars, a display ledge
      f.box(A.B.plain, win.a, T - 0.08, win.lo, win.b, T, win.lo + 0.06, C.teak, 2);
      for (let k = 1; k < 3; k++) { const u = win.a + ((win.b - win.a) * k) / 3; f.box(A.B.plain, u - 0.025, T - 0.06, win.lo, u + 0.025, T - 0.02, win.hi, shut, 2); }
      f.box(A.B.plain, win.a, T - 0.06, win.hi - 0.06, win.b, T - 0.02, win.hi, shut, 2);
      f.box(A.B.plain, win.a - 0.07, -0.08, win.lo - 0.07, win.b + 0.07, 0.04, win.lo, C.stoneWarm, 2);
      // the glass itself: transparent here (the interior is built), so only a faint lit band at the top
    }
    // interior: liners, floor, ceiling
    const iu0 = T, iu1 = W - T, iv0 = T, iv1 = Dd - T, ceil = g + H;
    const inner = h.shop.kind === 'bakery' ? cr('#f0e4cc') : cr('#e9e2d4');
    quad(A.B.plain, P(iu0, iv1, g), P(iu1, iv1, g), P(iu1, iv1, ceil), P(iu0, iv1, ceil), inner, [f.s, -f.c, 0]);
    quad(A.B.plain, P(iu0, iv0, g), P(iu0, iv1, g), P(iu0, iv1, ceil), P(iu0, iv0, ceil), inner, [f.c, f.s, 0]);
    quad(A.B.plain, P(iu1, iv0, g), P(iu1, iv1, g), P(iu1, iv1, ceil), P(iu1, iv0, ceil), inner, [-f.c, -f.s, 0]);
    // front wall inner face (with the same openings), floor tiles, ceiling with beams
    wallHoles(A.B.plain, f, iu0, iu1, g, ceil, holesG.map((x) => ({ ...x, a: Math.max(iu0, x.a), b: Math.min(iu1, x.b) })), inner, 2, T, true);
    for (let i = 0; i < Math.ceil((iu1 - iu0) / 0.4); i++) for (let j = 0; j < Math.ceil((iv1 - iv0) / 0.4); j++) {
      const u0 = iu0 + i * 0.4, v0 = iv0 + j * 0.4, u1 = Math.min(iu1, u0 + 0.4), v1 = Math.min(iv1, v0 + 0.4);
      quad(A.B.plain, P(u0, v0, g + 0.012), P(u1, v0, g + 0.012), P(u1, v1, g + 0.012), P(u0, v1, g + 0.012), (i + j) % 2 ? C.terrazzo : (h.shop.kind === 'bakery' ? cr('#c9a77e') : cr('#b8b2a4')), UP);
    }
    quad(A.B.plain, P(iu0, iv0, ceil), P(iu1, iv0, ceil), P(iu1, iv1, ceil), P(iu0, iv1, ceil), mul(inner, 0.95), DOWN);
    for (let u = iu0 + 0.5; u < iu1; u += 0.9) f.box(A.B.plain, u - 0.07, iv0, ceil - 0.16, u + 0.07, iv1, ceil, C.teakDark, 2);
    walkQuad(P(iu0, iv0, g + 0.012), P(iu1, iv0, g + 0.012), P(iu1, iv1, g + 0.012), P(iu0, iv1, g + 0.012));
    walkQuad(P(door.a, -0.3, g + 0.012), P(door.b, -0.3, g + 0.012), P(door.b, T, g + 0.012), P(door.a, T, g + 0.012));
    // pendant lamps
    for (const u of [W * 0.33, W * 0.7]) {
      const p = P(u, Dd * 0.55, ceil - 0.8);
      addBeam(A.B.plain, [p[0], p[1], ceil], [p[0], p[1], p[2] + 0.2], 0.006, C.iron, 3);
      lathe(A.B.glow, p[0], p[1], p[2], [[0.001, 0], [0.12, 0.02], [0.18, 0.12], [0.05, 0.2], [0.02, 0.22]], 10, C.bulb);
    }
    lightAt(P(W / 2, Dd / 2, ceil - 0.5), 0xffd6a0, 9, 4.0, 1.4, 0.75);
    const cnt = (u0, v0, u1, v1) => { obstRot(...P((u0 + u1) / 2, (v0 + v1) / 2, 0).slice(0, 2), (u1 - u0) / 2, (v1 - v0) / 2, f.yaw, g - 0.2, g + 1.1); };
    if (h.shop.kind === 'bakery') {
      // counter with a lit gelato cabinet, bread on teak shelves, a chalk board, a little round table
      const cv0 = Dd * 0.55, cv1 = cv0 + 0.6;
      f.box(A.B.plain, iu0 + 0.3, cv0, g, iu1 - 0.9, cv1, g + 0.95, C.teak, 2);
      f.box(A.B.plain, iu0 + 0.25, cv0 - 0.04, g + 0.95, iu1 - 0.85, cv1 + 0.04, g + 1.0, C.marble, 2);
      f.box(A.B.glow, iu0 + 0.4, cv0 - 0.06, g + 0.5, iu0 + 1.6, cv0 - 0.02, g + 0.9, [0.38, 0.4, 0.42], 2);
      const gel = [cr('#f3e3b4'), cr('#e8a0a8'), cr('#a6c97a'), cr('#7a4a32'), cr('#f2f0e6'), cr('#e9c25a')];
      for (let k = 0; k < 6; k++) f.box(A.B.plain, iu0 + 0.45 + k * 0.19, cv0 + 0.05, g + 1.0, iu0 + 0.6 + k * 0.19, cv0 + 0.3, g + 1.08, gel[k], 2);
      cnt(iu0 + 0.3, cv0, iu1 - 0.9, cv1);
      for (let s = 0; s < 3; s++) {
        const z = g + 1.0 + s * 0.42;
        f.box(A.B.plain, iu0 + 0.2, iv1 - 0.35, z, iu1 - 0.2, iv1, z + 0.04, C.teak, 2);
        for (let k = 0; k < 7; k++) { const p = P(iu0 + 0.45 + k * ((iu1 - iu0 - 0.9) / 6), iv1 - 0.18, z + 0.04); lathe(A.B.plain, p[0], p[1], p[2], [[0.001, 0], [0.11, 0.02], [0.1, 0.07], [0.06, 0.1], [0.001, 0.11]], 7, k % 3 ? C.bread : C.breadDark); }
      }
      f.box(A.B.plain, iu1 - 0.06, iv0 + 0.6, g + 1.1, iu1 - 0.02, iv0 + 1.5, g + 1.8, cr('#2e3532'), 2);
      // out front: a striped awning and the hanging sign
      awning(A, f, door.a - 0.2, (win ? win.b : door.b) + 0.2, 0, g + 2.95, 1.25, 0.5, [C.sage, C.linen]);
      blade(A, f, W - 0.3, g + 2.62, 1);
      // bread basket and a lemon tree by the door
      { const p = P(door.b + 0.45, -0.45, g); pot(A, p[0], p[1], g, 0.3, 0.55, 'lemon'); }
    } else {
      // bookshop: shelves of books on three walls, a table of new titles, buckets of flowers at the door
      const bookCols = [cr('#7a2e2a'), cr('#2c4a5e'), cr('#d9c9a3'), cr('#3e5f3a'), cr('#b88a3a'), cr('#5b3a5a'), cr('#e8e0cc'), cr('#1f6f78'), cr('#a0522d')];
      const shelfWall = (ua, ub, v, nrmIn) => {
        for (let s = 0; s < 5; s++) {
          const z = g + 0.35 + s * 0.45;
          f.box(A.B.plain, ua, v - 0.3 * nrmIn, z - 0.03, ub, v, z, C.teak, 2);
          let u = ua + 0.05;
          while (u < ub - 0.1) {
            const bw = 0.03 + rnd() * 0.045, bh = 0.24 + rnd() * 0.14;
            const lo = Math.min(v, v - 0.24 * nrmIn), hi = Math.max(v, v - 0.24 * nrmIn);
            f.box(A.B.plain, u, lo, z, u + bw, hi, z + bh, bookCols[Math.floor(rnd() * bookCols.length)], 2);
            u += bw + 0.004;
            if (rnd() < 0.05) u += 0.12;
          }
        }
      };
      shelfWall(iu0 + 0.1, iu1 - 0.1, iv1 - 0.02, 1);
      const tp = P(W / 2, Dd * 0.45, g);
      f.box(A.B.plain, W / 2 - 0.6, Dd * 0.45 - 0.4, g, W / 2 + 0.6, Dd * 0.45 + 0.4, g + 0.78, C.oak, 2);
      for (let k = 0; k < 10; k++) f.box(A.B.plain, W / 2 - 0.5 + (k % 5) * 0.2, Dd * 0.45 - 0.3 + Math.floor(k / 5) * 0.3, g + 0.78, W / 2 - 0.36 + (k % 5) * 0.2, Dd * 0.45 - 0.1 + Math.floor(k / 5) * 0.3, g + 0.82 + (k % 3) * 0.02, bookCols[k % bookCols.length], 2);
      cnt(W / 2 - 0.6, Dd * 0.45 - 0.4, W / 2 + 0.6, Dd * 0.45 + 0.4);
      void tp;
      awning(A, f, door.a - 0.2, (win ? win.b : door.b) + 0.2, 0, g + 2.95, 1.1, 0.45, [C.peacock, C.linen]);
      blade(A, f, W - 0.25, g + 2.62, 2);
      for (let k = 0; k < 4; k++) {
        const p = P((win ? win.a : door.b) + 0.3 + k * 0.42, -0.5, g);
        lathe(A.B.plain, p[0], p[1], g, [[0.12, 0], [0.15, 0.32], [0.16, 0.34]], 8, k % 2 ? cr('#c9ced0') : C.terracotta);
        // cut flowers: white and pink tulips, marigolds, lavender (shaped flower cards over a few leaves)
        const [bl, ft] = [['tulip', [1, 0.97, 0.9]], ['marigold', [1, 0.58, 0.1]], ['tulip', [1, 0.42, 0.6]], ['spike', [0.62, 0.52, 0.98]]][k];
        dClump({ x: p[0], y: p[1], z: g + 0.3, rx: 0.13, ry: 0.13, h: 0.3, core: false, cells: [DL.small], tint: [0.36, 0.54, 0.3], card: 0.17, density: 1.2, flowerCell: DL.floret, bloom: bl, flowerTint: ft, flowerShare: 1 });
      }
      obstRot(...P((win ? win.a : door.b) + 0.9, -0.5, 0).slice(0, 2), 0.85, 0.2, f.yaw, g - 0.2, g + 0.6);
    }
  }

  // ---- the loggia (five round arches) and its palazzo ------------------------------------------------------------------
  {
    const [au0, av0, au1, av1] = bo.arcade?.rect || [7.6, -6.2, 13.0, 2.6];
    const f = new Frame2D(BX + au0, BY + av1, 0, -Math.PI / 2);   // u: south along the front, v: east into the building
    const P = (u, v, z) => f.pt(u, v, z);
    const W = av1 - av0, Dd = au1 - au0, nb = bo.arcade?.bays ?? 5, bw = W / nb;
    const PD = 2.6, GF = 3.6, UF = 3.2, top = FZ + GF + UF, tint = C.palazzo, A = BA, shut = C.monsoon;
    const arches = Array.from({ length: nb }, (_, i) => ({ a: bw * i + 0.21, b: bw * (i + 1) - 0.21, lo: FZ, hi: FZ + 2.3, arch: true }));
    wallHoles(S.ww, f, 0, W, GZ - 0.1, FZ + GF, arches, tint, 2.2);
    wallHoles(S.ww, f, 0, W, FZ, FZ + GF - 0.35, arches, mul(tint, 0.92), 2.2, 0.45, true);
    for (const h of arches) {
      reveals(A, f, { ...h }, 0.45, mul(tint, 0.9));
      archRing(A, f, h, C.stoneWarm, 0.14, 0.04);
    }
    // pier faces between the two wall planes are the reveals; impost blocks and pier bases
    for (let i = 0; i <= nb; i++) {
      const u = bw * i;
      f.box(A.B.plain, u - 0.27, -0.05, FZ, u + 0.27, 0.5, FZ + 0.34, C.stoneWarm, 2);
      f.box(A.B.plain, u - 0.26, -0.05, FZ + 2.22, u + 0.26, 0.5, FZ + 2.32, C.stoneWarm, 2);
      obstRot(...P(Math.min(W - 0.21, Math.max(0.21, u)), 0.225, 0).slice(0, 2), u === 0 || u === W ? 0.21 : 0.42, 0.25, f.yaw, FZ - 0.2, FZ + 3);
    }
    // portico: limestone floor, back wall with shop doors, ceiling with beams, lanterns
    f.box(S.stone, 0, 0, FZ - 0.1, W, PD, FZ + 0.01, C.stone, 1.6);
    walkQuad(P(0.2, 0.45, FZ + 0.012), P(W - 0.2, 0.45, FZ + 0.012), P(W - 0.2, PD, FZ + 0.012), P(0.2, PD, FZ + 0.012));
    for (let i = 0; i < nb; i++) walkQuad(P(arches[i].a, -0.1, FZ + 0.012), P(arches[i].b, -0.1, FZ + 0.012), P(arches[i].b, 0.45, FZ + 0.012), P(arches[i].a, 0.45, FZ + 0.012));
    const backH = [];
    for (let i = 0; i < nb; i++) if (i % 2 === 0) backH.push({ a: bw * (i + 0.5) - 0.55, b: bw * (i + 0.5) + 0.55, lo: FZ, hi: FZ + 2.15, arch: true });
    wallHoles(S.ww, f, 0, W, FZ, FZ + GF - 0.35, backH, mul(tint, 0.95), 2.2, PD);
    for (const h of backH) {
      const fP = new Frame2D(...P(0, PD, 0).slice(0, 2), 0, f.yaw);
      windowUnit(A, fP, h, { wallCol: tint, frameCol: C.ironGreen, sill: false, lintel: false, depth: 0.22, lit: true });
    }
    obstWall(P(0, PD), P(W, PD), FZ - 0.2, FZ + 3);
    quad(S.ww, P(0, 0.45, FZ + GF - 0.35), P(W, 0.45, FZ + GF - 0.35), P(W, PD, FZ + GF - 0.35), P(0, PD, FZ + GF - 0.35), mul(tint, 0.85), DOWN, [[0, 0], [W / 2.2, 0], [W / 2.2, 1], [0, 1]]);
    for (let i = 0; i <= nb; i++) f.box(A.B.plain, bw * i - 0.08, 0.45, FZ + GF - 0.55, bw * i + 0.08, PD, FZ + GF - 0.35, C.teakDark, 2);
    for (let i = 0; i < nb; i++) {
      const p = P(bw * (i + 0.5), PD / 2 + 0.2, FZ + GF - 0.35);
      addBeam(A.B.plain, p, [p[0], p[1], p[2] - 0.6], 0.008, C.iron, 3);
      lathe(A.B.plain, p[0], p[1], p[2] - 0.66, [[0.05, 0], [0.13, 0.04]], 6, C.iron);
      lathe(A.B.glow, p[0], p[1], p[2] - 0.98, [[0.09, 0], [0.12, 0.22], [0.1, 0.3]], 6, C.lantern);
      lathe(A.B.plain, p[0], p[1], p[2] - 1.0, [[0.03, 0], [0.11, 0.03]], 6, C.iron);
    }
    lightAt(P(W / 2, PD / 2, FZ + 2.4), 0xffc98a, 11, 4.2, 0, 0.6);
    // north end of the portico: open round arch to the campanile; south end closed
    {
      const fn = new Frame2D(BX + au1, BY + av1, 0, Math.PI);   // u: west from the NE corner, v: south
      const na = { a: Dd - PD + 0.3, b: Dd - 0.3, lo: FZ, hi: FZ + 2.3, arch: true };
      wallHoles(S.ww, fn, 0, Dd, GZ - 0.1, FZ + GF, [na], tint, 2.2);
      reveals(A, fn, na, 0.45, mul(tint, 0.9)); archRing(A, fn, na, C.stoneWarm, 0.14, 0.04);
      obstWall(fn.pt(0, 0.2), fn.pt(na.a, 0.2), GZ, top);
      walkQuad(fn.pt(na.a, -0.3, FZ + 0.012), fn.pt(na.b, -0.3, FZ + 0.012), fn.pt(na.b, 0.5, FZ + 0.012), fn.pt(na.a, 0.5, FZ + 0.012));
      // a step down to the campanile lawn
      fn.box(BA.B.stone, na.a - 0.1, -0.5, GZ - 0.05, na.b + 0.1, 0, FZ, C.stoneWarm, 1.6);
      walkQuad(fn.pt(na.a, -0.5, FZ - 0.09), fn.pt(na.b, -0.5, FZ - 0.09), fn.pt(na.b, 0, FZ), fn.pt(na.a, 0, FZ));
      // upper floor of the north end
      const nH = [{ a: Dd * 0.3 - 0.4, b: Dd * 0.3 + 0.4, lo: FZ + GF + 0.85, hi: FZ + GF + 2.3 }, { a: Dd * 0.72 - 0.4, b: Dd * 0.72 + 0.4, lo: FZ + GF + 0.85, hi: FZ + GF + 2.3 }];
      wallHoles(S.ww, fn, 0, Dd, FZ + GF, top, nH, tint, 2.2);
      for (const h of nH) windowUnit(A, fn, h, { wallCol: tint, shutters: shut, closed: false, flowerBox: true });
    }
    // the rest of the shell: upper W facade, south and east walls, floor band, roof
    const upH = arches.map((h, i) => ({ a: (h.a + h.b) / 2 - (i === 2 ? 0.5 : 0.42), b: (h.a + h.b) / 2 + (i === 2 ? 0.5 : 0.42), lo: FZ + GF + (i === 2 ? 0 : 0.85), hi: FZ + GF + 2.35, arch: false, i }));
    wallHoles(S.ww, f, 0, W, FZ + GF, top, upH, tint, 2.2);
    for (const h of upH) {
      windowUnit(A, f, h, { wallCol: tint, shutters: shut, sill: h.i !== 2, flowerBox: h.i !== 2 && h.i % 2 === 0 });
      if (h.i === 2) balcony(A, f, (h.a + h.b) / 2, h.lo, { w: 1.6, potPlant: 'lavender' });
    }
    f.box(BA.B.stone, -0.08, -0.1, FZ + GF - 0.14, W + 0.08, 0, FZ + GF + 0.02, C.stoneWarm, 1.6);
    sq(S.ww, P(W, 0, GZ - 0.1), P(W, Dd, GZ - 0.1), P(W, Dd, top), P(W, 0, top), tint, [f.c, f.s, 0], 2.2);
    sq(S.ww, P(0, Dd, GZ - 0.1), P(W, Dd, GZ - 0.1), P(W, Dd, top), P(0, Dd, top), tint, [-f.s, f.c, 0], 2.2);
    obstWall(P(W, 0), P(W, Dd), GZ, top); obstWall(P(W, Dd), P(0, Dd), GZ, top);
    const ov = 0.5, rise2 = Math.tan(0.34) * (Dd / 2 + ov);
    f.box(BA.B.stone, -0.1, -0.16, top - 0.18, W + 0.1, Dd + 0.16, top, C.stoneWarm, 1.6);
    f.gableRoof(S.roof, -0.2, W + 0.2, -ov, Dd + ov, top - 0.1, top - 0.1 + rise2, [0.97, 0.95, 0.93], 1.6);
    f.gableWall(S.ww, 0, 0, Dd, top, top + Math.tan(0.34) * (Dd / 2), false, tint, 2.2);
    f.gableWall(S.ww, W, 0, Dd, top, top + Math.tan(0.34) * (Dd / 2), true, tint, 2.2);
    tube(S.roof, [P(-0.2, Dd / 2, top - 0.1 + rise2), P(W + 0.2, Dd / 2, top - 0.1 + rise2)], 0.1, 5, [0.86, 0.86, 0.86]);
    // a wall fountain spout? no: a ceramic name plaque of the loggia, and benches in the portico
    for (const i of [1, 3]) {
      const p = P(bw * (i + 0.5), PD - 0.45, FZ);
      const b = bench(A, p[0], p[1], FZ + 0.01, Math.PI, 1.4);
      seats.push({ ...b, id: `town-loggia-bench-${i}`, label: 'Loggia bench', area: A });
    }
  }

  // ---- the fountain: a Roman basin, a baluster column, two bowls, a crown jet ------------------------------------------
  const wV = (W, p, u, v, kind, ph) => { W.pos.push(p[0], p[2], -p[1]); W.uv.push(u, v); W.kp.push(kind, ph); };
  const wStream = (W, a, b, lift, r0, r1, ph) => {
    const n = 7, pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + lift * 4 * t * (1 - t) + (b[2] - a[2]) * t * t]); }
    const dx = b[0] - a[0], dy = b[1] - a[1], dl = Math.hypot(dx, dy) || 1, sx = -dy / dl, sy = dx / dl;
    for (const [ox, oy, oz] of [[sx, sy, 0], [0, 0, 1]]) {
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, ra = r0 + (r1 - r0) * t0, rb = r0 + (r1 - r0) * t1, p = pts[i], q = pts[i + 1];
        const Aq = [p[0] - ox * ra, p[1] - oy * ra, p[2] - oz * ra], Bq = [p[0] + ox * ra, p[1] + oy * ra, p[2] + oz * ra];
        const Dq = [q[0] - ox * rb, q[1] - oy * rb, q[2] - oz * rb], Eq = [q[0] + ox * rb, q[1] + oy * rb, q[2] + oz * rb];
        wV(W, Aq, 0, t0, 0, ph); wV(W, Bq, 1, t0, 0, ph); wV(W, Eq, 1, t1, 0, ph);
        wV(W, Aq, 0, t0, 0, ph); wV(W, Eq, 1, t1, 0, ph); wV(W, Dq, 0, t1, 0, ph);
      }
    }
  };
  const wDisc = (W, c, r, kind, ph, segs = 20) => {
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * Math.PI * 2, a1 = ((k + 1) / segs) * Math.PI * 2;
      wV(W, c, 0.5, 0.5, kind, ph);
      wV(W, [c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r, c[2]], 0.5 + Math.cos(a0) * 0.5, 0.5 + Math.sin(a0) * 0.5, kind, ph);
      wV(W, [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r, c[2]], 0.5 + Math.cos(a1) * 0.5, 0.5 + Math.sin(a1) * 0.5, kind, ph);
    }
  };
  {
    const [x, y] = Q(fu, fv), z = FZ, A = BA, st = C.travertine, W = A.W;
    lathe(A.B.plain, x, y, z, [[FR, -0.02], [FR, 0.36], [FR + 0.1, 0.4], [FR + 0.12, 0.5], [FR + 0.04, 0.56], [FR - 0.2, 0.56], [FR - 0.24, 0.5], [FR - 0.24, 0.12], [0, 0.1]], 32, st);
    lathe(A.B.plain, x, y, z, [[0.62, 0.1], [0.6, 0.3], [0.5, 0.36], [0.42, 0.36], [0.3, 0.42], [0.26, 0.6], [0.34, 0.72], [0.22, 0.86], [0.16, 1.0]], 16, st);
    lathe(A.B.plain, x, y, z, [[0.14, 0.98], [0.3, 1.02], [0.7, 1.12], [1.02, 1.22], [1.08, 1.3], [1.04, 1.34], [0.96, 1.3], [0.6, 1.24], [0, 1.22]], 24, st);
    lathe(A.B.plain, x, y, z, [[0.1, 1.24], [0.13, 1.4], [0.09, 1.6], [0.12, 1.72], [0.08, 1.82]], 12, st);
    lathe(A.B.plain, x, y, z, [[0.06, 1.8], [0.22, 1.86], [0.42, 1.95], [0.47, 2.02], [0.44, 2.05], [0.38, 2.02], [0.2, 1.98], [0, 1.97]], 18, st);
    lathe(A.B.plain, x, y, z, [[0.05, 1.98], [0.07, 2.1], [0.04, 2.2], [0.06, 2.24], [0.0, 2.3]], 8, C.bronze);
    // four masks' spouts at the column base (plain bronze pipes) arcing into the basin
    wDisc(W, [x, y, z + 0.44], FR - 0.24, 1, 0.1, 40);
    wDisc(W, [x, y, z + 1.27], 0.98, 1, 0.5, 24);
    wDisc(W, [x, y, z + 2.0], 0.4, 1, 0.8, 14);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.3; wStream(W, [x, y, z + 2.28], [x + Math.cos(a) * 0.24, y + Math.sin(a) * 0.24, z + 2.0], 0.22, 0.012, 0.02, k * 0.17); }
    for (let k = 0; k < 10; k++) { const a = ((k + 0.5) / 10) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); wStream(W, [x + ca * 0.47, y + sa * 0.47, z + 2.03], [x + ca * 0.62, y + sa * 0.62, z + 1.28], 0.01, 0.02, 0.03, k * 0.13 + 0.4); }
    for (let k = 0; k < 16; k++) {
      const a = ((k + 0.5) / 16) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), land = [x + ca * 1.3, y + sa * 1.3, z + 0.445];
      wStream(W, [x + ca * 1.08, y + sa * 1.08, z + 1.31], land, 0.012, 0.024, 0.036, k * 0.11 + 0.1);
      wDisc(W, land, 0.22, 2, k * 0.31, 8);
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
      const s0 = [x + ca * 0.36, y + sa * 0.36, z + 0.62], land = [x + ca * 1.25, y + sa * 1.25, z + 0.445];
      addBeam(A.B.plain, [x + ca * 0.27, y + sa * 0.27, z + 0.62], s0, 0.03, C.bronze, 6);
      wStream(W, s0, land, 0.3, 0.018, 0.03, k * 0.27);
      wDisc(W, land, 0.2, 2, k * 0.41 + 0.2, 8);
    }
    obstCircle(x, y, FR + 0.12, FZ - 0.2, FZ + 0.9, 16);
    lightAt([x, y, z + 3.0], 0xffd49a, 10, 2.5, 0, 0.45);
  }

  // ---- café tables under the plane tree, benches on the upper lane, pots, wall lanterns ---------------------------------
  const cafeSeats = [];
  (bo.cafe?.tables || []).forEach(([u, v], ti) => {
    const p = Q(u, v, FZ);
    BA.inst.table.push([[p[0], p[1], FZ], ti * 1.1]);
    const nCh = ti % 2 ? 2 : 3;
    for (let c = 0; c < nCh; c++) {
      const a = (c / nCh) * Math.PI * 2 + ti * 0.7, cx = p[0] + Math.cos(a) * 0.62, cy = p[1] + Math.sin(a) * 0.62;
      const yaw = Math.atan2(-(p[0] - cx), p[1] - cy);   // facing the table (cast convention)
      BA.inst.chair.push([[cx, cy, FZ], yaw]);
      cafeSeats.push({ x: cx, y: cy, z: FZ, yaw, id: `town-cafe-${ti}-${c}`, label: 'Café table', area: BA });
    }
    obstCircle(p[0], p[1], 0.38, FZ - 0.2, FZ + 0.9, 8);
  });
  seats.push(...cafeSeats);
  for (const u of [-4.6, 5.4]) {
    const p = Q(u, lv0 + 0.75, UZ);
    const b = bench(BA, p[0], p[1], UZ, Math.PI / 2, 1.6);
    seats.push({ ...b, id: `town-lane-bench-${u}`, label: 'Bench on the upper lane', area: BA });
  }
  for (const [u, v, plant] of [[-6.8, 5.6, 'lemon'], [6.9, 5.6, 'boxball'], [-7.0, -5.6, 'boxball'], [7.0, -5.6, 'lemon'], [-11.9, lv0 + 2.2, 'geranium'], [12.4, lv0 + 2.4, 'lavender']]) {
    const z = v < pv0 + 0.1 && v > lv0 - 0.1 && v < lv1 ? UZ : FZ;
    const p = Q(u, v, z);
    pot(BA, p[0], p[1], z, plant === 'lemon' ? 0.32 : 0.28, plant === 'lemon' ? 0.55 : 0.46, plant);
    obstCircle(p[0], p[1], 0.36, z - 0.2, z + 0.9, 6);
  }
  lightAt(Q(-2, lv0 + 1.5, UZ + 2.6), 0xffc98a, 11, 3.2, 0, 0.45);

  // ---- the campanile's clock: four dials (enamel face, bronze ring, hour marks, hands) ---------------------------------
  {
    const lm = (lc?.spec?.landmarks || ctx.spec?.landmarks || []).find((q) => q.kind === 'campanile');
    if (lm && bo.campanile) {
      const cf = new Frame2D(lm.pos[0], lm.pos[1], lm.z ?? -0.58, lm.yaw || 0);
      const zc = 7.9;
      for (let k = 0; k < (bo.campanile.clockFaces ?? 4); k++) {
        const a = (k * Math.PI) / 2, off = k === 0 ? 2.32 : 2.18;   // k=0: the face with the old medallion (local -v)
        const dir = [Math.sin(a), -Math.cos(a)];
        const ctr = cf.pt(dir[0] * off, dir[1] * off, zc);
        const out = [cf.c * dir[0] - cf.s * dir[1], cf.s * dir[0] + cf.c * dir[1], 0];
        const side = [-out[1], out[0], 0];
        const at3 = (x, z, d = 0) => [ctr[0] + side[0] * x + out[0] * d, ctr[1] + side[1] * x + out[1] * d, ctr[2] + z];
        const N = 24;
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
          tri(BA.B.glow, at3(0, 0, 0.012), at3(Math.cos(a0) * 0.74, Math.sin(a0) * 0.74, 0.012), at3(Math.cos(a1) * 0.74, Math.sin(a1) * 0.74, 0.012), out, C.dial);
          quad(BA.B.plain, at3(Math.cos(a0) * 0.74, Math.sin(a0) * 0.74, 0.03), at3(Math.cos(a1) * 0.74, Math.sin(a1) * 0.74, 0.03), at3(Math.cos(a1) * 0.86, Math.sin(a1) * 0.86, 0.03), at3(Math.cos(a0) * 0.86, Math.sin(a0) * 0.86, 0.03), C.bronze, out);
          quad(BA.B.plain, at3(Math.cos(a0) * 0.86, Math.sin(a0) * 0.86, -0.02), at3(Math.cos(a1) * 0.86, Math.sin(a1) * 0.86, -0.02), at3(Math.cos(a1) * 0.86, Math.sin(a1) * 0.86, 0.03), at3(Math.cos(a0) * 0.86, Math.sin(a0) * 0.86, 0.03), mul(C.bronze, 0.8), [Math.cos((a0 + a1) / 2) * side[0], Math.cos((a0 + a1) / 2) * side[1], Math.sin((a0 + a1) / 2)]);
        }
        for (let hr = 0; hr < 12; hr++) {
          const t = (hr / 12) * Math.PI * 2, L = hr % 3 === 0 ? 0.14 : 0.08, w = hr % 3 === 0 ? 0.035 : 0.02;
          const r0 = 0.68 - L, r1 = 0.68, cx0 = Math.sin(t), cz0 = Math.cos(t);
          quad(BA.B.plain, at3(cx0 * r0 - cz0 * w, cz0 * r0 + cx0 * w, 0.02), at3(cx0 * r1 - cz0 * w, cz0 * r1 + cx0 * w, 0.02), at3(cx0 * r1 + cz0 * w, cz0 * r1 - cx0 * w, 0.02), at3(cx0 * r0 + cz0 * w, cz0 * r0 - cx0 * w, 0.02), C.iron, out);
        }
        // hands at ten past ten
        for (const [t, L, w] of [[(-60 / 360) * Math.PI * 2 + (10 / 60) * (Math.PI / 6), 0.4, 0.03], [(10 / 60) * Math.PI * 2, 0.6, 0.02]]) {
          const sx = Math.sin(t), cz = Math.cos(t);
          quad(BA.B.plain, at3(-cz * w, sx * w, 0.03), at3(sx * L - cz * w * 0.4, cz * L + sx * w * 0.4, 0.03), at3(sx * L + cz * w * 0.4, cz * L - sx * w * 0.4, 0.03), at3(cz * w, -sx * w, 0.03), C.iron, out);
        }
      }
      BA.pts.push(cf.pt(0, 0, 8));
    }
  }

  // =====================================================================================================================
  // 2b. FIVE MORE PLACES (second pass): Thun garden terrace, Kadamba grove approach, Birchwood meadow park, the cove
  //     beach and the market square. Same rules: flat masonry and paving in the shell, everything finer in each place's
  //     own culled detail group. Flat roofs, flat slab canopies, round / segmental arches only.
  // =====================================================================================================================
  const SMP = ctx.sampler || lc?.sampler;
  const LH = (x, y) => (SMP?.landHeight ? SMP.landHeight(x, y) : -0.6);
  const HA = (x, y) => (SMP?.heightAt ? SMP.heightAt(x, y) : LH(x, y));
  const sand = cr('#d8c3a0'), sandWet = cr('#a6957a'), sandstone = cr('#e3cba3'), sandstoneDark = cr('#c7a77c'), birchBark = cr('#e7e3da');
  // polyline helpers: resample every `step` metres with unit tangents
  const resample = (pts, step) => {
    const out = [];
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-6) continue;
      const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      for (let d = i === 0 ? 0 : step - acc; d < L - 1e-6; d += step) out.push({ p: [a[0] + t[0] * d, a[1] + t[1] * d], t });
      acc = (acc + L) % step;
    }
    const a = pts[pts.length - 2], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    out.push({ p: [b[0], b[1]], t: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] });
    for (let i = 0; i < out.length; i++) {   // smooth the tangents at the joints
      const p = out[Math.max(0, i - 1)].p, q = out[Math.min(out.length - 1, i + 1)].p;
      out[i].t = norm2(q[0] - p[0], q[1] - p[1]);
    }
    return out;
  };
  // a ribbon between signed offsets w0..w1 off a resampled line, top at zf(x, y); optional outer side faces down to `drop`
  const ribbon = (bk, rs, w0, w1, zf, col, tile, { sides = 0, drop = 0.12, walkIt = false, colFn = null } = {}) => {
    for (let i = 0; i < rs.length - 1; i++) {
      const A0 = rs[i], A1 = rs[i + 1], n0 = [-A0.t[1], A0.t[0]], n1 = [-A1.t[1], A1.t[0]];
      const P = (S0, n, w) => { const x = S0.p[0] + n[0] * w, y = S0.p[1] + n[1] * w; return [x, y, zf(x, y)]; };
      const a = P(A0, n0, w0), b = P(A1, n1, w0), c = P(A1, n1, w1), d = P(A0, n0, w1);
      sq(bk, a, b, c, d, colFn ? colFn(i) : col, UP, tile);
      if (walkIt) walkQuad(a, b, c, d);
      if (sides) {
        for (const [p, q, nn] of [[a, b, mul([n0[0], n0[1], 0], -1)], [d, c, [n0[0], n0[1], 0]]]) {
          sq(bk, [p[0], p[1], p[2] - drop], [q[0], q[1], q[2] - drop], q, p, mul(col, 0.86), nn, tile);
        }
      }
    }
  };
  // fern clump: arching fronds of paired pinnae on the wind-sway leaves
  function fern(A, x, y, z, s = 1) {
    const nF = 7 + Math.floor(rnd() * 4);
    for (let k = 0; k < nF; k++) {
      const a = (k / nF) * Math.PI * 2 + rnd() * 0.5, L = (0.55 + rnd() * 0.3) * s, rise = (0.35 + rnd() * 0.2) * s;
      let prev = [x, y, z];
      for (let j = 1; j <= 5; j++) {
        const t = j / 5, r = L * t, zz = z + rise * Math.sin(t * Math.PI * 0.85);
        const p = [x + Math.cos(a) * r, y + Math.sin(a) * r, zz];
        const w = 0.09 * s * (1 - t * 0.6), sx = -Math.sin(a) * w, sy = Math.cos(a) * w;
        const col = j < 3 ? C.leafDark : j < 5 ? C.leaf : C.leafLight;
        tri(A.B.leaf, prev, [p[0] + sx, p[1] + sy, p[2] - 0.02], p, [0, 0, 1], col);
        tri(A.B.leaf, prev, p, [p[0] - sx, p[1] - sy, p[2] - 0.02], [0, 0, 1], col);
        prev = p;
      }
    }
  }
  // reed clump: tall thin blades and a few brown seed heads
  function reeds(A, x, y, z, n = 22, h = 1.25) {
    for (let k = 0; k < n; k++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 0.45, bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d;
      const lean = rnd() * Math.PI * 2, hh = h * (0.6 + rnd() * 0.5), tip = [bx + Math.cos(lean) * hh * 0.18, by + Math.sin(lean) * hh * 0.18, z + hh];
      const w = 0.018, sx = -Math.sin(lean) * w, sy = Math.cos(lean) * w;
      tri(A.B.leaf, [bx + sx, by + sy, z], [bx - sx, by - sy, z], tip, [Math.cos(lean), Math.sin(lean), 0.4], k % 3 ? cr('#7b8c4e') : cr('#a3a465'));
      if (k % 5 === 0) addBeam(A.B.leaf, [tip[0], tip[1], tip[2] - 0.22], [tip[0], tip[1], tip[2] - 0.02], 0.022, cr('#6a4a2c'), 4);
    }
  }
  // a brass lamp post on a sandstone base: slim column, a square glazed lantern under a flat brass cap
  function brassLamp(A, x, y, z, h = 2.6) {
    addRotBox(A.B.stone, x, y, z + 0.14, 0.44, 0.44, 0.28, 0, sandstone, 1.6);
    addRotBox(A.B.stone, x, y, z + 0.31, 0.32, 0.32, 0.06, 0, sandstoneDark, 1.6);
    lathe(A.B.plain, x, y, z + 0.34, [[0.075, 0], [0.06, 0.08], [0.045, 0.16], [0.04, h - 0.92], [0.058, h - 0.86], [0.04, h - 0.8]], 8, C.brass);
    const lz = z + h - 0.8;
    addRotBox(A.B.plain, x, y, lz + 0.03, 0.24, 0.24, 0.05, 0, C.brass, 2);
    addRotBox(A.B.glow, x, y, lz + 0.22, 0.17, 0.17, 0.34, 0, C.lantern, 1);
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) addBeam(A.B.plain, [x + dx * 0.095, y + dy * 0.095, lz + 0.05], [x + dx * 0.095, y + dy * 0.095, lz + 0.4], 0.012, C.brass, 4);
    addRotBox(A.B.plain, x, y, lz + 0.42, 0.3, 0.3, 0.04, 0, C.brass, 2);
    addRotBox(A.B.plain, x, y, lz + 0.46, 0.2, 0.2, 0.04, 0, C.brass, 2);
    obstCircle(x, y, 0.24, z - 0.2, z + 1.4, 6);
    return [x, y, lz + 0.22];
  }
  // a standing board on two posts (park and beach name boards)
  function postSign(A, x, y, z, yaw, idx, w = 1.5, h0 = 0.75, timber = C.teakDark) {
    const f = new Frame2D(x, y, 0, yaw), hh = w / 4;
    for (const u of [-w / 2 - 0.05, w / 2 + 0.05]) f.box(A.B.plain, u - 0.05, -0.05, z, u + 0.05, 0.05, z + h0 + hh + 0.12, timber, 2);
    f.box(A.B.plain, -w / 2 - 0.02, 0.0, z + h0 - 0.03, w / 2 + 0.02, 0.05, z + h0 + hh + 0.03, timber, 2);
    board(A, f.pt(-w / 2, -0.012, 0), f.pt(w / 2, -0.012, 0), z + h0, z + h0 + hh, idx, [f.s, -f.c, 0]);
    board(A, f.pt(w / 2, 0.062, 0), f.pt(-w / 2, 0.062, 0), z + h0, z + h0 + hh, idx, [-f.s, f.c, 0]);
    obstRot(x, y, w / 2 + 0.1, 0.1, yaw, z - 0.2, z + 1.2);
  }
  const plantAt = (A, species, x, y, scale = 1) => A.plants.push({ species, x: +x.toFixed(2), y: +y.toFixed(2), scale, curated: true });

  // a clipped hedge run from a to b: a solid dark body (no see-through gaps) clothed in outward-facing leaves
  function hedgeRun(A, a, b, z, w = 0.5, h = 0.6, col = C.hedge) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return;
    const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(yaw), s = Math.sin(yaw), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    // the hedge itself is a Dream leaf-skinned clipped hedge (veg-species.js, baked into the forest's static foliage
    // batch); the old box and leaves below still run, into discarded buckets, so every later random draw stays put
    const hg = buildDreamSpecies('hedge', 6100 + A.plants.length * 29, { size: [L + 0.1, w, h] });
    for (const g of hg.lods || []) g?.dispose();
    hg.parts.leaves.applyMatrix4(new THREE.Matrix4().compose(s2t(cx, cy, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)));
    A.plants.push({ dreamGeo: hg.parts.leaves });
    const keepB = A.B;
    A.B = { ...keepB, plain: makeBucket(), leaf: makeBucket() };
    addRotBox(A.B.plain, cx, cy, z + (h - 0.05) / 2, L + 0.05, w - 0.08, h - 0.05, yaw, mul(col, 0.9), 2);
    const n = Math.round(L * (w + h) * 30);
    for (let k = 0; k < n; k++) {
      const face = rnd(), u = (rnd() - 0.5) * L;
      let v, zz, d;
      if (face < 0.42) { v = (rnd() - 0.5) * (w - 0.06); zz = z + h; d = [(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, 1]; }
      else { const sg = face < 0.71 ? 1 : -1; v = sg * (w / 2 - 0.02); zz = z + 0.06 + rnd() * (h - 0.1); d = [0, sg, 0.35 + rnd() * 0.3]; }
      const x = cx + u * c - v * s, y = cy + u * s + v * c, dd = [d[0] * c - d[1] * s, d[0] * s + d[1] * c, d[2]];
      const q = rnd();
      leaf(A.B.leaf, [x, y, zz - 0.03], dd, 0.1 + rnd() * 0.05, 0.035, q < 0.5 ? col : q < 0.8 ? C.leafDark : C.leaf, 0.1);
    }
    A.B = keepB;
  }
  // a clipped ball / dome: solid core plus leaves
  function hedgeBall(A, x, y, z, r, h, col = C.hedge) {
    dClump({ x, y, z, rx: r, ry: r, h, ball: true, tint: tintOf([col, col, C.leafDark]) });
    const keepB = A.B; A = { ...A, B: { ...keepB, plain: townJunk, leaf: townJunk } };
    addSphere(A.B.plain, x, y, z + h * 0.48, r * 0.9, r * 0.9, h * 0.5, 10, 6, mul(col, 0.62));
    cushion(A.B.leaf, x, y, z + h * 0.1, r, r, h * 0.9, Math.round(r * r * 260), [col, C.leafDark, C.leaf]);
  }
  // lavender: a grey-green mound with slim stems, each carrying a purple flower spike (no alpha cards: reads at any light)
  function lavender(A, x, y, z, r = 0.32, n = 26) {
    dClump({ x, y, z: z - r * 0.1, rx: r * 1.05, ry: r * 1.05, h: r * 1.5, tint: [0.5, 0.58, 0.44], cells: [DL.small], card: Math.min(0.3, r * 0.8), density: 1.3, flowerCell: DL.floret, bloom: 'spike', flowerTint: [0.62, 0.52, 0.98], flowerShare: 0.9 });
    A = { ...A, B: { ...A.B, leaf: townJunk } };
    quietClump = true;
    cushion(A.B.leaf, x, y, z, r, r, r * 0.75, Math.round(n * 0.9), [C.olive, C.oliveDark, cr('#8e9c78')]);
    quietClump = false;
    for (let k = 0; k < n; k++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r * 0.85, bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d;
      const lean = 0.08 + (d / r) * 0.35, hh = r * (1.0 + rnd() * 0.45), tx = bx + Math.cos(a) * hh * lean, ty = by + Math.sin(a) * hh * lean;
      const top = [tx, ty, z + hh], mid = [bx + (tx - bx) * 0.62, by + (ty - by) * 0.62, z + hh * 0.66];
      const sx = -Math.sin(a) * 0.008, sy = Math.cos(a) * 0.008;
      tri(A.B.leaf, [bx + sx, by + sy, z + r * 0.3], [bx - sx, by - sy, z + r * 0.3], mid, [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.9], C.oliveDark);
      const col = mul(C.lavender, 0.85 + rnd() * 0.3), w = 0.016, px = -Math.sin(a + 1.2) * w, py = Math.cos(a + 1.2) * w;
      tri(A.B.leaf, [mid[0] + sx * 3, mid[1] + sy * 3, mid[2]], [mid[0] - sx * 3, mid[1] - sy * 3, mid[2]], top, [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.9], col);
      tri(A.B.leaf, [mid[0] + px, mid[1] + py, mid[2]], [mid[0] - px, mid[1] - py, mid[2]], top, [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.9], mul(col, 0.9));
    }
  }
  // a meadow tuft: a few grass blades and 2-4 wildflowers on wiry stems at different heights
  function meadowTuft(A, x, y, z, col) {
    for (let k = 0; k < 7; k++) {
      const a = rnd() * 6.28, h = 0.22 + rnd() * 0.25, lx = x + Math.cos(a) * 0.08, ly = y + Math.sin(a) * 0.08;
      const tip = [lx + Math.cos(a) * h * 0.35, ly + Math.sin(a) * h * 0.35, z + h], sx = -Math.sin(a) * 0.014, sy = Math.cos(a) * 0.014;
      tri(A.B.leaf, [lx + sx, ly + sy, z - 0.02], [lx - sx, ly - sy, z - 0.02], tip, [Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.8], k % 2 ? cr('#7f9450') : cr('#9aa863'));
    }
    const nf = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < nf; k++) {
      const a = rnd() * 6.28, d = rnd() * 0.14, h = 0.26 + rnd() * 0.3, fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d;
      tri(A.B.leaf, [x + 0.006, y, z - 0.02], [x - 0.006, y, z - 0.02], [fx, fy, z + h], [0, 0, 1], C.leafDark);
      bloom(A.B.leaf, fx, fy, z + h, 0.03 + rnd() * 0.02, mul(col, 0.9 + rnd() * 0.2), rnd() * 6.28, (rnd() - 0.5) * 0.6);
    }
  }
  // the ashoka (mast tree, Polyalthia longifolia): a tall narrow cone of drooping, wavy leaves on a slim trunk, planted
  // through the shared forest (Dream leaf-cluster build, veg-species.js: wind, shadows, distance levels)
  function ashoka(A, x, y, z, h) {
    A.plants.push({ species: 'dream_ashoka', x: +x.toFixed(2), y: +y.toFixed(2), scale: +(h / 6.8).toFixed(3), curated: true });
    obstCircle(x, y, 0.2, z - 0.2, z + 2, 6);
  }
  // ---- 2b.1 THUN LAKESIDE GARDEN TERRACE ---------------------------------------------------------------------------
  const TG = town.thunGarden;
  if (TG) {
    const TA = mkArea('thun'); TA.roomId = TG.id;
    const G0 = TG.groundZ ?? -0.6, TZ = TG.terraceZ ?? -0.14, RISE = TZ - G0;
    const [ty0, ty1] = TG.y, xL = TG.lawnX, xI = TG.innerX, xE = TG.edgeX, [wx0, wx1] = TG.walk;
    const th = TG.theatre, [tcx, tcy] = th.center, Rout = th.tiers[th.tiers.length - 1][1];
    const cut = Math.sqrt(Math.max(0, Rout * Rout - (xL - tcx) * (xL - tcx)));
    const arcX = (y) => (Math.abs(y - tcy) < cut ? tcx + Math.sqrt(Math.max(0, Rout * Rout - (y - tcy) * (y - tcy))) : xL);
    const stairs = TG.stairs || [];
    const inStair = (y, m = 0) => stairs.some((sy) => Math.abs(y - sy) < 1.25 + m);
    for (let y = ty0; y <= ty1; y += 6) TA.pts.push([xL, y, TZ + 1.5], [xE + 1, y, G0 + 1.5]);
    TA.pts.push([TG.reading.center[0], TG.reading.center[1], G0 + 1.5]);
    // the terrace: stations every 0.75 m; the west edge follows the theatre's top tier where it cuts in
    const ys = [];
    for (let y = ty0; y < ty1 - 1e-6; y += 0.75) ys.push(y);
    ys.push(ty1);
    for (const sy of [...stairs, tcy - cut, tcy + cut]) for (const e of [-1.25, 1.25, 0]) if (sy + e > ty0 && sy + e < ty1) ys.push(sy + e);
    ys.sort((a, b) => a - b);
    const COP = 0.28, KB = 0.1;
    for (let i = 0; i < ys.length - 1; i++) {
      const y0 = ys[i], y1 = ys[i + 1];
      if (y1 - y0 < 1e-3) continue;
      const ym = (y0 + y1) / 2, w0 = arcX(y0), w1 = arcX(y1), inCut = Math.abs(ym - tcy) < cut, st = inStair(ym);
      const xw = (y) => arcX(y);
      // west coping + retaining face (not in the theatre cut, not at a stair)
      if (!inCut && !st) {
        sq(S.stone, [xL, y0, TZ + 0.07], [xL, y1, TZ + 0.07], [xL + COP, y1, TZ + 0.07], [xL + COP, y0, TZ + 0.07], C.stoneWarm, UP, 1.6);
        sq(S.stone, [xL - 0.03, y0, G0 - 0.08], [xL - 0.03, y1, G0 - 0.08], [xL - 0.03, y1, TZ + 0.07], [xL - 0.03, y0, TZ + 0.07], C.rustic, [-1, 0, 0], 1.4);
        sq(TA.B.stone, [xL + COP, y0, TZ - 0.02], [xL + COP, y1, TZ - 0.02], [xL + COP, y1, TZ + 0.07], [xL + COP, y0, TZ + 0.07], mul(C.stone, 0.9), [1, 0, 0], 1.6);
        obstWall([xL - 0.03, y0], [xL - 0.03, y1], G0 - 0.2, TZ + 0.5);
      }
      // the bed (soil) between the coping / theatre and the walk kerb; at a stair it is a landing of flagstone
      const bx0 = (y) => (st ? xL - 0.0 : inCut ? xw(y) : xL + COP);
      if (st) sq(S.flag, [xL, y0, TZ], [xL, y1, TZ], [wx0, y1, TZ], [wx0, y0, TZ], C.flag, UP, 1.8);
      else sq(S.stone, [bx0(y0), y0, TZ - 0.02], [bx0(y1), y1, TZ - 0.02], [wx0 - KB, y1, TZ - 0.02], [wx0 - KB, y0, TZ - 0.02], C.soil, UP, 1.6);
      // kerbs and the walk
      if (!st) sq(TA.B.stone, [wx0 - KB, y0, TZ + 0.04], [wx0 - KB, y1, TZ + 0.04], [wx0, y1, TZ + 0.04], [wx0, y0, TZ + 0.04], C.stoneWarm, UP, 1.6);
      sq(TA.B.stone, [wx1, y0, TZ + 0.04], [wx1, y1, TZ + 0.04], [wx1 + KB, y1, TZ + 0.04], [wx1 + KB, y0, TZ + 0.04], C.stoneWarm, UP, 1.6);
      sq(S.flag, [wx0, y0, TZ], [wx0, y1, TZ], [wx1, y1, TZ], [wx1, y0, TZ], C.flag, UP, 1.8);
      walkQuad([st ? xL : wx0, y0, TZ], [st ? xL : wx0, y1, TZ], [wx1, y1, TZ], [wx1, y0, TZ]);
      // east bed, coping and its low face to the villas' lawn
      sq(S.stone, [wx1 + KB, y0, TZ - 0.02], [wx1 + KB, y1, TZ - 0.02], [xI - COP * 0.7, y1, TZ - 0.02], [xI - COP * 0.7, y0, TZ - 0.02], C.soil, UP, 1.6);
      sq(S.stone, [xI - COP * 0.7, y0, TZ + 0.07], [xI - COP * 0.7, y1, TZ + 0.07], [xI, y1, TZ + 0.07], [xI, y0, TZ + 0.07], C.stoneWarm, UP, 1.6);
      sq(S.stone, [xI, y0, G0 - 0.08], [xI, y1, G0 - 0.08], [xI, y1, TZ + 0.07], [xI, y0, TZ + 0.07], C.rustic, [1, 0, 0], 1.4);
      obstWall([xI, y0], [xI, y1], G0 - 0.2, TZ + 0.5);
      // planting: lavender and rosemary drifts in the west bed, a low clipped hedge in the east bed
      if (!st) {
        const bw = (wx0 - KB) - bx0(ym);
        if (bw > 0.35) for (let k = 0; k < 1; k++) {
          const yy = y0 + (y1 - y0) * (0.3 + rnd() * 0.4), xx = bx0(yy) + bw * (0.3 + rnd() * 0.4);
          const lav = Math.floor(yy / 3.1) % 3 !== 2;
          if (lav) lavender(TA, xx, yy, TZ - 0.02, Math.min(0.42, bw * 0.48), 17);
          else { cushion(TA.B.leaf, xx, yy, TZ - 0.02, Math.min(0.42, bw * 0.5), 0.4, 0.42, 44, [cr('#5e6f55'), cr('#46563f'), cr('#6f7f63')]); posy(TA.B.leaf, TA.B.card, xx, yy, TZ + 0.36, cr('#b8c6e6'), 0.8); }
        }
      }
      { const hx = (wx1 + KB + xI - COP * 0.7) / 2; hedgeRun(TA, [hx, y0], [hx, y1], TZ - 0.02, 0.55, 0.55); }
      void w0; void w1;
    }
    // end steps (both ends of the walk, down to the lawn) and end faces
    for (const [yE, sgn] of [[ty0, -1], [ty1, 1]]) {
      sq(S.stone, [xL, yE, G0 - 0.08], [xI, yE, G0 - 0.08], [xI, yE, TZ + 0.07], [xL, yE, TZ + 0.07], C.rustic, [0, sgn, 0], 1.4);
      for (let k = 0; k < 2; k++) {
        const ya = yE + sgn * k * 0.34, yb = ya + sgn * 0.34, zt = TZ - (k + 1) * (RISE / 3);
        const lo = Math.min(ya, yb), hi = Math.max(ya, yb);
        new Frame2D(0, 0, 0, 0).box(S.stone, wx0 - 0.3, lo, G0 - 0.08, wx1 + 0.3, hi, zt, C.stoneWarm, 1.6);
        walkQuad([wx0 - 0.3, ya, zt + (k ? 0 : RISE / 3)], [wx1 + 0.3, ya, zt + (k ? 0 : RISE / 3)], [wx1 + 0.3, yb, zt], [wx0 - 0.3, yb, zt]);
      }
      walkQuad([wx0 - 0.3, yE + sgn * 0.68, TZ - RISE * 2 / 3], [wx1 + 0.3, yE + sgn * 0.68, TZ - RISE * 2 / 3], [wx1 + 0.3, yE + sgn * 1.0, G0], [wx0 - 0.3, yE + sgn * 1.0, G0]);
      for (const x of [xL, wx0 - 0.3]) obstWall([x, yE], [x, yE + sgn * 0.01], G0, TZ);
      obstWall([xL, yE], [wx0 - 0.3, yE], G0 - 0.2, TZ + 0.5);
      obstWall([wx1 + 0.3, yE], [xI, yE], G0 - 0.2, TZ + 0.5);
    }
    // broad side stairs from the walk down to the lawn (three risers), with cheek blocks and pots
    for (const sy of stairs) {
      for (let k = 0; k < 2; k++) {
        const xa = xL - k * 0.34, xb = xa - 0.34, zt = TZ - (k + 1) * (RISE / 3);
        new Frame2D(0, 0, 0, 0).box(S.stone, xb, sy - 1.25, G0 - 0.08, xa, sy + 1.25, zt, C.stoneWarm, 1.6);
        walkQuad([xa, sy - 1.25, zt + RISE / 3], [xa, sy + 1.25, zt + RISE / 3], [xb, sy + 1.25, zt], [xb, sy - 1.25, zt]);
      }
      walkQuad([xL - 0.68, sy - 1.25, TZ - RISE * 2 / 3], [xL - 0.68, sy + 1.25, TZ - RISE * 2 / 3], [xL - 1.0, sy + 1.25, G0], [xL - 1.0, sy - 1.25, G0]);
      for (const sgn of [-1, 1]) {
        new Frame2D(0, 0, 0, 0).box(S.stone, xL - 0.72, sgn < 0 ? sy - 1.55 : sy + 1.25, G0 - 0.08, xL + COP, sgn < 0 ? sy - 1.25 : sy + 1.55, TZ + 0.12, C.stone, 1.6);
        obstWall([xL - 0.72, sy + sgn * 1.25], [xL + COP, sy + sgn * 1.25], G0 - 0.2, TZ + 0.5);
        obstWall([xL - 0.72, sy + sgn * 1.25], [xL - 0.72, sy + sgn * 1.55], G0 - 0.2, TZ + 0.5);
        pot(TA, xL - 0.4, sy + sgn * 1.4, TZ + 0.12, 0.2, 0.34, 'geranium');
      }
    }
    // the pergola: limestone piers both sides of the walk, teak beams and rafters, wisteria and jasmine climbing over
    const bark = cr('#6f6253'), barkDark = cr('#51483e');
    const vineLeaf = [C.leaf, C.leafDark, C.leafLight, cr('#5c8a3c'), C.leafDark, cr('#44702f')];
    // a triangle whose three corners share one sway weight (uv.y), so a hanging raceme swings as one piece
    const triW = (bk, a, b, c, n, col, w) => {
      const g = faceNormal(a, b, c), U = [0, w];
      if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0) pushTri(bk, a, c, b, n, U, U, U, col); else pushTri(bk, a, b, c, n, U, U, U, col);
    };
    // two old stems twine up the pier, rise over its cap and run off along the stringer, a shoot across the rafters
    function vineUp(x, y, side, k) {
      const xm = (wx0 + wx1) / 2;
      for (let s = 0; s < 2; s++) {
        const ph = s * Math.PI + k * 0.7, turns = 1.05 + s * 0.4, n = 18, pts = [];
        for (let i = 0; i <= n; i++) {
          const t = i / n, a = ph + t * turns * Math.PI * 2, r = 0.235 + Math.sin(t * 9 + s * 2) * 0.012 + Math.max(0, t - 0.85) * 0.4;
          pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r, TZ + 0.03 + t * (PH - TZ + 0.12)]);
        }
        tube(TA.B.plain, pts, [0.052 - s * 0.012, 0.03], 5, s ? barkDark : bark);
        const dir = (s ? 1 : -1) * (k % 4 === 0 ? 1 : -1), top = pts[n], run = [top, [top[0] * 0.5 + x * 0.5, y + dir * 0.12, PH + 0.43]];
        for (let i = 1; i <= 7; i++) run.push([x + side * 0.04 + Math.sin(i * 1.3 + k + s) * 0.07, y + dir * (0.12 + i * 0.34), PH + 0.43 + Math.sin(i * 0.9 + s) * 0.035]);
        tube(TA.B.plain, run, [0.03, 0.012], 4, bark);
        if (s === 0) tube(TA.B.plain, [run[2], [x + (xm - x) * 0.45, run[2][1] + 0.18, PH + 0.48], [xm + (xm - x) * 0.3, run[2][1] + 0.08, PH + 0.46]], [0.02, 0.009], 4, bark);
        // a few leafy shoots break from the old wood on the way up
        for (let q = 0; q < 3; q++) {
          const p = pts[4 + q * 4];
          for (let m = 0; m < 6; m++) { const a = m * 1.05 + q * 0.8 + s; leaf(TA.B.leaf, p, [Math.cos(a), Math.sin(a), 0.25 - rnd() * 0.5], 0.13 + rnd() * 0.06, 0.05, vineLeaf[(m + q) % vineLeaf.length], 0.3); }
        }
      }
    }
    // one leaf mass of the canopy: a dark, still core clothed in overlapping leaves; an edge mass (edge = -1 / 1) also
    // trails a few leafy shoots down over the stringer on that side
    function leafMass(x, y, z, rx, ry, rz, n, edge) {
      const bk = TA.B.leaf;
      lumpy(bk, x, y, z, rx * 0.86, ry * 0.86, rz * 0.82, 7, 4, C.leafDark, C.leaf);
      for (let q = 0; q < n; q++) {
        // leaves on the blob's skin, lying out flat-ish towards the light: they make the silhouette leafy
        const a = rnd() * Math.PI * 2, ez = q % 3 === 0 ? 0.5 + rnd() * 0.5 : rnd() * 1.5 - 0.7, h = Math.sqrt(Math.max(0, 1 - ez * ez)), rr = 0.82 + rnd() * 0.2;
        const ex = Math.cos(a) * h, ey = Math.sin(a) * h;
        const base = [x + ex * rx * rr, y + ey * ry * rr, z + ez * rz * rr];
        leaf(bk, base, [ex + (rnd() - 0.5) * 0.8, ey + (rnd() - 0.5) * 0.8, 0.2 * ez + (rnd() - 0.4) * 0.3], 0.11 + rnd() * 0.06, 0.045 + rnd() * 0.02, vineLeaf[Math.floor(rnd() * vineLeaf.length)], 0.22);
      }
      if (!edge) return;
      for (let q = 0, m = 1 + Math.floor(rnd() * 3); q < m; q++) {
        let p = [x + edge * rx * 0.6, y + (rnd() - 0.5) * ry * 1.4, z - rz * 0.4];
        const L = 0.35 + rnd() * 0.55, seg = 4;
        for (let i = 0; i < seg; i++) {
          const np = [p[0] + edge * 0.05, p[1] + (rnd() - 0.5) * 0.06, p[2] - L / seg];
          for (const sg of [-1, 1]) leaf(bk, np, [edge * 0.6, sg * (0.6 + rnd() * 0.4), -0.15], 0.13 + rnd() * 0.04, 0.05, vineLeaf[(i + q) % vineLeaf.length], 0.35);
          p = np;
        }
      }
    }
    // a wisteria raceme: whorls of small pea florets on a drooping axis, open and pale at the top, budded and deeper
    // towards the tip (white = the white-flowered bays); the sway weight grows down the raceme
    function wisteria(bk, x, y, z, len, white) {
      const pal = white ? [cr('#f6f2f6'), cr('#ebe4f0'), cr('#d8e0c4')] : [cr('#cdbdea'), cr('#b39ddc'), cr('#8a72c0')];
      const m = 9, lean = rnd() * Math.PI * 2, lx = Math.cos(lean) * 0.04, ly = Math.sin(lean) * 0.04;
      triW(bk, [x - 0.007, y, z], [x + 0.007, y, z], [x, y, z - 0.06], [0, 1, 0], C.leafDark, 0);
      for (let k = 0; k < m; k++) {
        const t = k / (m - 1), cx = x + lx * t * t, cy = y + ly * t * t, zz = z - 0.05 - len * t, w = 0.06 * (1 - t * 0.72) + 0.008;
        const col = t < 0.4 ? pal[0] : t < 0.78 ? pal[1] : pal[2];
        for (let q = 0; q < 4; q++) {
          const b = k * 1.15 + (q * Math.PI) / 2, cb = Math.cos(b), sb = Math.sin(b), sv = [-sb * w * 0.5, cb * w * 0.5];
          const o = [cx + cb * w * 0.25, cy + sb * w * 0.25, zz + 0.012], tip = [cx + cb * w, cy + sb * w, zz - 0.03 * (1 - t * 0.5)];
          const c = mul(col, 0.9 + rnd() * 0.18), wt = 0.15 + t * 0.85;
          triW(bk, o, [tip[0] + sv[0], tip[1] + sv[1], tip[2] + 0.014], [tip[0] - sv[0], tip[1] - sv[1], tip[2] + 0.014], [cb * 0.45, sb * 0.45, 0.85], c, wt);
          triW(bk, o, [tip[0] + sv[0] * 0.5, tip[1] + sv[1] * 0.5, tip[2]], [cx + cb * w * 0.7, cy + sb * w * 0.7, tip[2] - 0.022], [cb * 0.6, sb * 0.6, 0.5], mul(c, 0.9), wt);
        }
      }
    }
    const pierY = [];
    for (let y = ty0 + 1.4; y <= ty1 - 1.2; y += 3.0) pierY.push(y);
    const PH = TZ + 2.55;
    // The roof's foliage and racemes are the Dream leaf-card wisteria (veg-species.js buildPergolaVine, baked into the
    // forest's static foliage batch). The old faceted leaf masses still run into a discarded bucket so every later
    // random draw in the town stays exactly where it was.
    const leafKeep = TA.B.leaf, vinePosts = [];
    TA.B.leaf = makeBucket();
    pierY.forEach((y, k) => {
      for (const [x, side] of [[wx0 - 0.2, -1], [wx1 + 0.22, 1]]) {
        if (side < 0 && inStair(y, 0.15)) continue;
        addRotBox(TA.B.stone, x, y, TZ + 0.06, 0.4, 0.4, 0.12, 0, C.stoneWarm, 1.6);
        addRotBox(TA.B.stone, x, y, (TZ + PH) / 2, 0.3, 0.3, PH - TZ, 0, C.stone, 1.6);
        addRotBox(TA.B.stone, x, y, PH - 0.04, 0.38, 0.38, 0.08, 0, C.stoneWarm, 1.6);
        obstRot(x, y, 0.18, 0.18, 0, TZ - 0.2, PH);
        // an old wisteria twines up every other pier pair (the vine is what carries the canopy above)
        if (k % 2 === 0) { vineUp(x, y, side, k); vinePosts.push([x, y]); }
      }
      // cross beam on the pier pair (the walk runs under it)
      addRotBox(TA.B.plain, (wx0 + wx1) / 2, y, PH + 0.08, wx1 - wx0 + 1.1, 0.12, 0.16, 0, C.teak, 2);
    });
    for (const x of [wx0 - 0.2, wx1 + 0.22]) addRotBox(TA.B.plain, x, (ty0 + ty1) / 2, PH + 0.24, 0.12, ty1 - ty0 - 1.6, 0.14, 0, C.teakDark, 2);
    for (let y = ty0 + 1.0; y <= ty1 - 0.9; y += 0.55) addRotBox(TA.B.plain, (wx0 + wx1) / 2, y, PH + 0.35, wx1 - wx0 + 0.9, 0.06, 0.07, 0, C.teak, 2);
    // the canopy: a continuous, uneven roof of overlapping leaf masses over the rafters (a dark core under each, so it
    // reads solid from below), thinning in places so the sun falls through in pools; the outer edges spill over the
    // stringers, and wisteria racemes hang through between the rafters (lilac bays and white bays)
    const vineX0 = wx0 - 0.42, vineX1 = wx1 + 0.44, NB = 4;
    for (let y = ty0 + 0.9; y <= ty1 - 0.8; y += 0.62) {
      const bay = Math.floor((y - ty0) / 6) % 2;
      for (let j = 0; j < NB; j++) {
        const cover = 0.5 + 0.5 * Math.sin(y * 0.43 + j * 1.9) * Math.cos(y * 0.11 + j * 0.7);   // the vine is thicker in some bays than others
        if (rnd() > 0.45 + cover * 0.7) continue;
        const x = vineX0 + ((j + 0.5) / NB) * (vineX1 - vineX0) + (rnd() - 0.5) * 0.25, yy = y + (rnd() - 0.5) * 0.3;
        leafMass(x, yy, PH + 0.48 + rnd() * 0.1, 0.5 + rnd() * 0.14, 0.44 + rnd() * 0.1, 0.2 + rnd() * 0.06, 24, j === 0 ? -1 : j === NB - 1 ? 1 : 0);
      }
      // racemes through the rafter gaps (the rafters are 0.55 m apart from ty0 + 1.0)
      const gapY = ty0 + 1.0 + Math.round((y - ty0 - 1.0) / 0.55) * 0.55 + 0.275;
      const nR = 1 + Math.floor(rnd() * 3);
      for (let q = 0; q < nR; q++) {
        const x = wx0 - 0.1 + rnd() * (wx1 - wx0 + 0.2);
        wisteria(TA.B.leaf, x, gapY + (rnd() - 0.5) * 0.3, PH + 0.32, 0.26 + rnd() * 0.24, bay ? 0 : 1);
      }
    }
    TA.B.leaf = leafKeep;
    {
      const gaps = [];
      for (let y = ty0 + 1.0 + 0.275; y <= ty1 - 0.9; y += 0.55) gaps.push(y);
      TA.plants.push({ dreamGeo: buildPergolaVine({ x0: vineX0, x1: vineX1, y0: ty0 + 0.7, y1: ty1 - 0.6, z: PH + 0.42, zBase: TZ, posts: vinePosts, gaps, seed: 1904 }) });
    }
    // the little lawn theatre: orchestra disc, three curved limestone tiers stepping up to the terrace, two lamps
    {
      const N = 18, hs = th.halfSpan, O = th.orchestraR, z = (k) => G0 + ((k + 1) * RISE) / th.tiers.length;
      for (let k = 0; k < 24; k++) {
        const a0 = (k / 24) * Math.PI * 2, a1 = ((k + 1) / 24) * Math.PI * 2;
        const c = [tcx, tcy, G0 + 0.025], p0 = [tcx + Math.cos(a0) * O, tcy + Math.sin(a0) * O, G0 + 0.025], p1 = [tcx + Math.cos(a1) * O, tcy + Math.sin(a1) * O, G0 + 0.025];
        ftri(S.flag, c, p0, p1, k % 2 ? C.flag : mul(C.flag, 0.94), 1.2);
        sq(TA.B.stone, p0, p1, [tcx + Math.cos(a1) * (O + 0.18), tcy + Math.sin(a1) * (O + 0.18), G0 + 0.04], [tcx + Math.cos(a0) * (O + 0.18), tcy + Math.sin(a0) * (O + 0.18), G0 + 0.04], C.stoneWarm, UP, 1.6);
      }
      const ap = (a, r, zz) => [tcx + Math.cos(a) * r, tcy + Math.sin(a) * r, zz];
      th.tiers.forEach(([r0, r1], k) => {
        const zt = z(k), zb = k ? z(k - 1) : G0 - 0.05;
        for (let j = 0; j < N; j++) {
          const a0 = -hs + (2 * hs * j) / N, a1 = -hs + (2 * hs * (j + 1)) / N, am = (a0 + a1) / 2;
          sq(S.stone, ap(a0, r0, zt), ap(a1, r0, zt), ap(a1, r1, zt), ap(a0, r1, zt), k % 2 ? C.stoneWarm : C.travertine, UP, 1.6);
          sq(S.stone, ap(a0, r0, zb), ap(a1, r0, zb), ap(a1, r0, zt), ap(a0, r0, zt), mul(C.stone, 0.92), [-Math.cos(am), -Math.sin(am), 0], 1.6);
          if (k === th.tiers.length - 1) sq(S.stone, ap(a0, r1, G0 - 0.08), ap(a1, r1, G0 - 0.08), ap(a1, r1, zt), ap(a0, r1, zt), C.rustic, [Math.cos(am), Math.sin(am), 0], 1.4);
          walkQuad(ap(a0, r0, zt), ap(a1, r0, zt), ap(a1, r1, zt), ap(a0, r1, zt));
        }
        for (const a of [-hs, hs]) {
          const sgn = a < 0 ? -1 : 1, nn = [Math.cos(a + sgn * Math.PI / 2), Math.sin(a + sgn * Math.PI / 2), 0];
          sq(S.stone, ap(a, r0, G0 - 0.08), ap(a, r1, G0 - 0.08), ap(a, r1, zt), ap(a, r0, zt), C.stone, nn, 1.6);
          obstWall(ap(a, r0, 0), ap(a, r1, 0), G0 - 0.2, zt - 0.3);
        }
      });
      // a stone stele with the theatre's name, at the orchestra's lake side; two lamps at the tier ends
      const sp = ap(Math.PI, O + 0.45, 0);
      addRotBox(TA.B.stone, sp[0], sp[1], G0 + 0.5, 0.22, 1.5, 1.0, 0, C.travertine, 1.6);
      board(TA, [sp[0] + 0.112, sp[1] - 0.68, 0], [sp[0] + 0.112, sp[1] + 0.68, 0], G0 + 0.62, G0 + 0.96, 5, [1, 0, 0]);
      obstRot(sp[0], sp[1], 0.14, 0.78, 0, G0 - 0.2, G0 + 1.0);
      for (const a of [-hs - 0.1, hs + 0.1]) { const p = ap(a, Rout - 0.25, 0); lampStandard(TA, p[0], p[1], TZ, a, 1, 2.9); lightAt([p[0], p[1], TZ + 2.7], 0xffcf8a, 11, 4.2, 0, 0.5); obstCircle(p[0], p[1], 0.2, TZ - 0.2, TZ + 2, 6); }
      // lavender drifts round the theatre's flanks
      for (const a of [-hs - 0.32, hs + 0.32]) for (let q = 0; q < 3; q++) { const p = ap(a + (rnd() - 0.5) * 0.12, Rout - 0.6 + q * 0.5, 0); lavender(TA, p[0], p[1], G0, 0.4, 30); }
    }
    // the balustrade along the garden's lake edge (x = edgeX), belvedere landings with benches, lamps on pedestals
    {
      const ya = TG.reading.center[1] - TG.reading.r - 1.2, yb = ty1 + 2.5, x = xE, zb = G0 + 0.16;
      sq(S.stone, [x - 0.2, ya, zb], [x - 0.2, yb, zb], [x + 0.2, yb, zb], [x + 0.2, ya, zb], C.stoneWarm, UP, 1.6);
      sq(S.stone, [x - 0.2, ya, G0 - 0.1], [x - 0.2, yb, G0 - 0.1], [x - 0.2, yb, zb], [x - 0.2, ya, zb], C.stone, [-1, 0, 0], 1.6);
      sq(TA.B.stone, [x + 0.2, ya, G0 - 0.1], [x + 0.2, yb, G0 - 0.1], [x + 0.2, yb, zb], [x + 0.2, ya, zb], C.stone, [1, 0, 0], 1.6);
      railShell([x, ya], [x, yb], zb + 0.66, zb + 0.78, 0.26, TA.B.stone, 1);
      obstWall([x + 0.15, ya], [x + 0.15, yb], G0 - 0.2, G0 + 1.4);
      let last = ya, n = 0;
      for (let y = ya; y <= yb + 1e-3; y += 3.0, n++) {
        pedestal(TA.B.stone, x, y, Math.PI / 2, zb, 0.72);
        if (y > ya) balusterRun(TA, [x, last], [x, y], zb, 0.3);
        if (n % 4 === 1) { lampStandard(TA, x, y, zb + 0.8, Math.PI / 2, 1, 2.0); lightAt([x, y, zb + 2.7], 0xffcf8a, 11, 4.0, 0, 0.45); }
        else if (n % 4 === 3) urn(TA, x, y, zb + 0.8);
        last = y;
      }
      // belvederes: a raised limestone landing at the balustrade, two benches and a pair of clipped bays
      for (const bv of TG.belvederes || []) {
        const y = bv.y;
        new Frame2D(0, 0, 0, 0).box(S.stone, x + 0.2, y - 1.8, G0 - 0.08, x + 3.0, y + 1.8, G0 + 0.12, C.travertine, 1.6);
        walkQuad([x + 0.2, y - 1.8, G0 + 0.12], [x + 0.2, y + 1.8, G0 + 0.12], [x + 3.0, y + 1.8, G0 + 0.12], [x + 3.0, y - 1.8, G0 + 0.12]);
        for (const sgn of [-1, 1]) {
          const b = bench(TA, x + 0.95, y + sgn * 0.85, G0 + 0.12, Math.PI, 1.5);
          seats.push({ ...b, id: `town-thun-belvedere-${y}-${sgn}`, label: `${bv.name} bench`, area: TA });
          pot(TA, x + 2.6, y + sgn * 1.45, G0 + 0.12, 0.26, 0.42, 'boxball', C.cream);
        }
      }
      // lawn benches facing the lake, clear of the stairs, theatre and belvederes
      for (const y of TG.benches || []) {
        const b = bench(TA, x + 0.95, y, G0, Math.PI, 1.7);
        seats.push({ ...b, id: `town-thun-bench-${y}`, label: 'Lakeview bench', area: TA });
      }
    }
    // the reading garden: a gravel round inside a clipped box ring, four benches facing an olive in a stone bed
    {
      const [rx, ry] = TG.reading.center, R = TG.reading.r, NS = 28;
      for (let k = 0; k < NS; k++) {
        const a0 = (k / NS) * Math.PI * 2, a1 = ((k + 1) / NS) * Math.PI * 2;
        ftri(S.pebble, [rx, ry, G0 + 0.03], [rx + Math.cos(a0) * (R - 0.35), ry + Math.sin(a0) * (R - 0.35), G0 + 0.03], [rx + Math.cos(a1) * (R - 0.35), ry + Math.sin(a1) * (R - 0.35), G0 + 0.03], mul(sand, 0.96), 1.0);
        const am = (a0 + a1) / 2, gap = [0, Math.PI / 2, Math.PI, Math.PI * 1.5].some((g) => Math.abs(Math.atan2(Math.sin(am - g), Math.cos(am - g))) < 0.2);
        if (!gap) {
          hedgeRun(TA, [rx + Math.cos(a0) * (R - 0.05), ry + Math.sin(a0) * (R - 0.05)], [rx + Math.cos(a1) * (R - 0.05), ry + Math.sin(a1) * (R - 0.05)], G0, 0.6, 0.7);
          obstWall([rx + Math.cos(a0) * R, ry + Math.sin(a0) * R], [rx + Math.cos(a1) * R, ry + Math.sin(a1) * R], G0 - 0.2, G0 + 0.8);
        }
      }
      lathe(TA.B.stone, rx, ry, G0, [[0.95, 0], [0.95, 0.32], [1.02, 0.36], [0.88, 0.38], [0.85, 0.34], [0, 0.3]], 20, C.stoneWarm);
      obstCircle(rx, ry, 1.0, G0 - 0.2, G0 + 0.8, 12);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; if (k % 2) lavender(TA, rx + Math.cos(a) * 0.6, ry + Math.sin(a) * 0.6, G0 + 0.32, 0.26, 18); else cushion(TA.B.leaf, rx + Math.cos(a) * 0.6, ry + Math.sin(a) * 0.6, G0 + 0.32, 0.26, 0.26, 0.28, 34, [C.leaf, C.leafDark], [C.jasmine, C.geraniumPink], TA.B.card); }
      for (const a of [Math.PI / 4, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
        const bx = rx + Math.cos(a) * 2.55, by = ry + Math.sin(a) * 2.55, face = a + Math.PI;
        const b = bench(TA, bx, by, G0 + 0.03, face, 1.6);
        seats.push({ ...b, id: `town-thun-reading-${k4(a)}`, label: 'Reading garden bench', area: TA });
      }
      lampStandard(TA, rx + R - 0.9, ry + 0.9, G0, 0, 1, 2.6);
      lightAt([rx, ry, G0 + 3], 0xffd29a, 10, 3.6, 0, 0.45);
      // gravel link from the garden's north opening to the terrace steps
      sq(S.pebble, [wx0 - 0.3, ry + R - 0.4, G0 + 0.03], [wx1 + 0.3, ry + R - 0.4, G0 + 0.03], [wx1 + 0.3, ty0 - 1.0, G0 + 0.03], [wx0 - 0.3, ty0 - 1.0, G0 + 0.03], mul(sand, 0.96), UP, 1.0);
    }
    // the shore meadow beyond the balustrade: reeds at the water, water steps and a moored rowing boat below the belvedere
    {
      const shore = TG.shore || [];
      shore.forEach(([y, x], k) => { if (k % 2 === 0 && x < xE - 2.2) reeds(TA, x + 0.9 + rnd() * 0.6, y + rnd() * 0.8, LH(x + 1.2, y) - 0.05, 18, 1.1); });
      const ws = TG.waterSteps;
      const sx = shore.reduce((best, [y, x]) => (Math.abs(y - ws.y) < Math.abs(best[0] - ws.y) ? [y, x] : best), [1e9, xE - 4])[1];
      if (ws && sx < xE - 1.5) {
        const x0 = xE - 0.25, n = 5, run = (x0 - sx + 0.6) / n, wz = -1.35;
        for (let k = 0; k < n; k++) {
          const xa = x0 - k * run, xb = xa - run, zt = G0 - ((k + 1) * (G0 - wz + 0.15)) / n;
          new Frame2D(0, 0, 0, 0).box(S.stone, xb, ws.y - 1.3, wz - 0.6, xa, ws.y + 1.3, zt, k > 2 ? mul(C.stoneWarm, 0.8) : C.stoneWarm, 1.6);
        }
        for (const sgn of [-1, 1]) new Frame2D(0, 0, 0, 0).box(S.stone, sx - 0.6, ws.y + sgn * 1.3 - (sgn < 0 ? 0.3 : 0), wz - 0.6, x0, ws.y + sgn * 1.3 + (sgn > 0 ? 0.3 : 0), G0 + 0.05, C.stone, 1.6);
        TA.boats.push({ kind: 'row', x: sx - 1.6, y: ws.y + 0.4, z: wz + 0.22, yaw: Math.PI / 2 + 0.12, ph: rnd() * 6.28 });
      }
    }
    for (const t of TG.trees || []) plantAt(TA, t.species, t.at[0], t.at[1], t.scale ?? (t.species === 'italian_cypress' ? 0.86 : t.species === 'weeping_willow' ? 0.95 : 1.0));
    for (const t of TG.trees || []) if (t.species !== 'weeping_willow' && t.at[0] > xE) obstCircle(t.at[0], t.at[1], 0.3, G0 - 0.2, G0 + 2, 6);
  }
  function k4(a) { return Math.round((a * 180) / Math.PI); }

  // ---- 2b.2 KADAMBA GROVE APPROACH (Vrindavan Marg) ------------------------------------------------------------------
  const GR = town.grove;
  if (GR?.marg?.length > 1) {
    const GA = mkArea('grove'); GA.roomId = GR.id;
    const rs = resample(GR.marg, 1.5), hw = (GR.margWidth ?? 3.4) / 2;
    for (let i = 0; i < rs.length; i += 4) GA.pts.push([rs[i].p[0], rs[i].p[1], LH(rs[i].p[0], rs[i].p[1]) + 1.5]);
    // sandstone kerbs along both edges of the marg
    // (no kerbs of our own: the city's marg ribbon is smoothed and carries its own edging)
    // the avenue: ashoka pairs with stone tree rings and marigolds; brass lamps between them; tulsi near the torana
    const L = rs.length * 1.5, every = GR.avenueEvery ?? 7.2;
    let lampSide = 1;
    for (let s = 3.0; s < L - 4.0; s += every / 2) {
      const i = Math.min(rs.length - 1, Math.round(s / 1.5)), { p, t } = rs[i], n = [-t[1], t[0]];
      const isTree = Math.round((s - 3.0) / (every / 2)) % 2 === 0;
      if (isTree) {
        for (const sgn of [-1, 1]) {
          const x = p[0] + n[0] * sgn * (GR.treeOffset ?? 3.5), y = p[1] + n[1] * sgn * (GR.treeOffset ?? 3.5), z = LH(x, y);
          ashoka(GA, x, y, LH(x, y), 6.2 + rnd() * 1.4);   // ashoka (mast tree): tall and columnar, as on Indian temple approaches
          lathe(GA.B.stone, x, y, z - 0.05, [[0.84, 0], [0.84, 0.2], [0.88, 0.23], [0.68, 0.23], [0.66, 0.15], [0, 0.15]], 16, sandstone);
          lathe(GA.B.plain, x, y, z + 0.105, [[0.66, 0], [0, 0.02]], 14, mul(C.soil, 0.9));
          for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.28 + rnd(); posy(GA.B.leaf, GA.B.card, x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, z + 0.3, k % 2 ? C.marigold : cr('#e36a14'), 1.0); }
          obstCircle(x, y, 0.9, z - 0.2, z + 0.6, 10);
        }
      } else {
        const x = p[0] + n[0] * lampSide * (GR.lampOffset ?? 2.45), y = p[1] + n[1] * lampSide * (GR.lampOffset ?? 2.45);
        const lp = brassLamp(GA, x, y, LH(x, y));
        lightAt(lp, 0xffc988, 11, 4.2, 0, 0.5);
        lampSide = -lampSide;
      }
    }
    for (const [x, y] of GR.tulsi || []) {
      const z = LH(x, y);
      addRotBox(GA.B.stone, x, y, z + 0.08, 0.86, 0.86, 0.16, 0, sandstoneDark, 1.6);
      addRotBox(GA.B.stone, x, y, z + 0.5, 0.62, 0.62, 0.72, 0, sandstone, 1.6);
      addRotBox(GA.B.stone, x, y, z + 0.9, 0.72, 0.72, 0.08, 0, sandstoneDark, 1.6);
      cushion(GA.B.leaf, x, y, z + 0.92, 0.3, 0.3, 0.42, 40, [C.leafDark, cr('#4f7d48'), cr('#3a6236')]);
      for (let k = 0; k < 14; k++) { const a = rnd() * 6.28, d = rnd() * 0.24, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, pz = z + 1.08 + rnd() * 0.1, sx = -Math.sin(a) * 0.018, sy = Math.cos(a) * 0.018; tri(GA.B.leaf, [px + sx, py + sy, pz], [px - sx, py - sy, pz], [px + Math.cos(a) * 0.03, py + Math.sin(a) * 0.03, pz + 0.16], [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.9], cr('#7d5a86')); }
      obstRot(x, y, 0.45, 0.45, 0, z - 0.2, z + 1.0);
    }
    // the lotus pond: a raised sandstone tank (the meadow is not dug), its water under pads and pink and white lotus
    {
      const pd = GR.pond, [pcx, pcy] = pd.center, [prx, pry] = pd.r, c = Math.cos(pd.yaw || 0), s = Math.sin(pd.yaw || 0), N = 36;
      const z0 = LH(pcx, pcy), RIM = z0 + 0.5, WZ = z0 + 0.38, rimW = 0.42;
      const E = (a, d, zz) => { const lx = Math.cos(a) * (prx + d), ly = Math.sin(a) * (pry + d); return [pcx + lx * c - ly * s, pcy + lx * s + ly * c, zz]; };
      for (let k = 0; k < N; k++) {
        const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2, out = norm2(E(am, 0, 0)[0] - pcx, E(am, 0, 0)[1] - pcy);
        sq(S.sand, E(a0, 0, RIM), E(a1, 0, RIM), E(a1, rimW, RIM), E(a0, rimW, RIM), sandstone, UP, 3);
        const o0 = E(a0, rimW, 0), o1 = E(a1, rimW, 0);
        sq(S.sand, [o0[0], o0[1], LH(o0[0], o0[1]) - 0.1], [o1[0], o1[1], LH(o1[0], o1[1]) - 0.1], [o1[0], o1[1], RIM], [o0[0], o0[1], RIM], sandstoneDark, [out[0], out[1], 0], 3);
        sq(S.sand, E(a0, 0, WZ - 0.25), E(a1, 0, WZ - 0.25), E(a1, 0, RIM), E(a0, 0, RIM), mul(sandstoneDark, 0.85), [-out[0], -out[1], 0], 3);
        ftri(S.stone, [pcx, pcy, WZ - 0.06], E(a0, 0.01, WZ - 0.06), E(a1, 0.01, WZ - 0.06), cr('#2c3f3d'), 2.0);   // dark tank floor (seen from afar)
        obstWall(E(a0, rimW, 0), E(a1, rimW, 0), z0 - 0.3, RIM + 0.5);
        walkQuad(E(a0, 0, RIM), E(a1, 0, RIM), E(a1, rimW, RIM), E(a0, rimW, RIM));
      }
      // water: the townscape's pool shading, uv spread over the ellipse
      for (let k = 0; k < N; k++) {
        const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2;
        wV(GA.W, [pcx, pcy, WZ], 0.5, 0.5, 1, 0.3);
        wV(GA.W, E(a0, 0.02, WZ), 0.5 + Math.cos(a0) * 0.46, 0.5 + Math.sin(a0) * 0.46, 1, 0.3);
        wV(GA.W, E(a1, 0.02, WZ), 0.5 + Math.cos(a1) * 0.46, 0.5 + Math.sin(a1) * 0.46, 1, 0.3);
      }
      // lotus pads (notched discs) and blooms on short stems
      for (let k = 0; k < 34; k++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.82, p = E(a, 0, 0), x = pcx + (p[0] - pcx) * rr, y = pcy + (p[1] - pcy) * rr;
        const R = 0.16 + rnd() * 0.2, rot = rnd() * 6.28, col = rnd() < 0.5 ? cr('#3f7a4a') : cr('#4d8a50');
        for (let q = 0; q < 9; q++) {
          const b0 = rot + 0.35 + (q / 9) * (Math.PI * 2 - 0.35), b1 = rot + 0.35 + ((q + 1) / 9) * (Math.PI * 2 - 0.35);
          tri(GA.B.plain, [x, y, WZ + 0.012], [x + Math.cos(b0) * R, y + Math.sin(b0) * R, WZ + 0.01], [x + Math.cos(b1) * R, y + Math.sin(b1) * R, WZ + 0.01], UP, q % 2 ? col : mul(col, 0.92));
        }
      }
      for (let k = 0; k < 9; k++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.7, p = E(a, 0, 0), x = pcx + (p[0] - pcx) * rr, y = pcy + (p[1] - pcy) * rr;
        const zz = WZ + 0.12 + rnd() * 0.14, pink = k % 3 !== 0, pc = pink ? cr('#e9a0b8') : cr('#f4efe6'), tipc = pink ? cr('#d96a92') : cr('#f0dce0');
        addBeam(GA.B.plain, [x, y, WZ], [x, y, zz], 0.012, C.leafDark, 4);
        for (const [ring, nP, len, lift] of [[0, 8, 0.15, 0.55], [1, 6, 0.12, 0.85]]) {
          for (let q = 0; q < nP; q++) {
            const b = (q / nP) * Math.PI * 2 + ring * 0.4, cb = Math.cos(b), sb = Math.sin(b), sideV = [-sb * 0.045, cb * 0.045];
            const base = [x + cb * 0.02, y + sb * 0.02, zz], tip = [x + cb * len * (1 - lift * 0.5), y + sb * len * (1 - lift * 0.5), zz + len * lift];
            const mid = [x + cb * len * 0.55, y + sb * len * 0.55, zz + len * lift * 0.45];
            tri(GA.B.plain, base, [mid[0] + sideV[0], mid[1] + sideV[1], mid[2]], tip, [cb * 0.4, sb * 0.4, 0.9], pc);
            tri(GA.B.plain, base, tip, [mid[0] - sideV[0], mid[1] - sideV[1], mid[2]], [cb * 0.4, sb * 0.4, 0.9], tipc);
          }
        }
        lathe(GA.B.plain, x, y, zz, [[0.035, 0], [0.04, 0.03], [0, 0.04]], 8, cr('#e8c34a'));
      }
      // clumps of papyrus-like sedge and marigold at the rim
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.3, p = E(a, rimW + 0.6, 0); cushion(GA.B.leaf, p[0], p[1], LH(p[0], p[1]), 0.4, 0.4, 0.4, 26, [C.leaf, C.leafDark], [C.marigold, C.jasmine], GA.B.card); }
      GA.pts.push([pcx, pcy, RIM + 1.5]);
    }
    // the kadamba (Neolamarckia cadamba) of Vrindavan: a straight grey bole on a flared foot, five limbs into a broad,
    // round, dense head of large glossy leaves studded with orange ball flowers. The wood and the crown's masses are
    // static shell (one merged draw with the city's hedges, so it reads from afar); the leaves and flowers are detail.
    function kadamba(x, y, z, s) {
      // the tree itself grows through the shared forest (Dream leaf-cluster kadamba, veg-species.js): grey bole on a
      // flared foot, near-level limbs, a broad round head of big leaves and golden flower balls
      GA.plants.push({ species: 'dream_kadamba', x: +x.toFixed(2), y: +y.toFixed(2), z: +(z - 0.3).toFixed(2), scale: s, curated: true });
      obstCircle(x, y, 0.34 * s, z - 0.5, z + 2, 8);
      GA.pts.push([x, y, z + 5.3 * s]);
    }
    // the chabutras: raised platforms of dressed heritage sandstone (the palaces' own maps): a bevelled step whose foot
    // is darkened by damp, a moulded base course, a die ribbed by little pilasters under a drip course and a bevelled
    // coping; one round a kadamba, one under a flat slab canopy with a sloping chajja on four carved pillars
    for (const cb of GR.chabutras || []) {
      const [x, y] = cb.pos, z = LH(x, y), hh = cb.half, yaw = cb.yaw || 0, f = new Frame2D(x, y, 0, yaw);
      const zs = z + 0.2, zp = z + 0.48;
      const Pq = (u, v, w) => f.pt(u, v, w);
      bevelBox(S.sand, f, -hh - 0.45, -hh - 0.45, z - 0.15, hh + 0.45, hh + 0.45, zs, 0.035, sandstoneDark, 3, 0.7);
      bevelBox(S.sand, f, -hh - 0.09, -hh - 0.09, zs - 0.02, hh + 0.09, hh + 0.09, zs + 0.08, 0.035, mul(sandstoneDark, 1.04), 3, 0.82);
      f.box(S.sand, -hh, -hh, zs + 0.08, hh, hh, zp - 0.08, sandstone, 3, 0.9);
      bevelBox(S.sand, f, -hh - 0.07, -hh - 0.07, zp - 0.08, hh + 0.07, hh + 0.07, zp, 0.03, mul(sandstone, 1.05), 3, 0.93);
      // detail: pilaster ribs on the die and a thin fillet under the coping (all four faces)
      for (let side = 0; side < 4; side++) {
        const fr = new Frame2D(x, y, 0, yaw + (side * Math.PI) / 2), nP = Math.max(2, Math.round((2 * hh) / 0.75));
        for (let k = 0; k <= nP; k++) { const u = -hh + 0.08 + ((2 * hh - 0.16) * k) / nP; fr.box(GA.B.stone, u - 0.05, -hh - 0.025, zs + 0.08, u + 0.05, -hh + 0.01, zp - 0.08, mul(sandstone, 0.97), 3, 0.88); }
        fr.box(GA.B.stone, -hh, -hh - 0.03, zp - 0.12, hh, -hh + 0.01, zp - 0.09, mul(sandstoneDark, 1.02), 3);
      }
      walkQuad(Pq(-hh - 0.45, -hh - 0.45, zs), Pq(hh + 0.45, -hh - 0.45, zs), Pq(hh + 0.45, hh + 0.45, zs), Pq(-hh - 0.45, hh + 0.45, zs));
      walkQuad(Pq(-hh, -hh, zp), Pq(hh, -hh, zp), Pq(hh, hh, zp), Pq(-hh, hh, zp));
      GA.pts.push([x, y, zp + 1.5]);
      if (cb.kind === 'tree') {
        kadamba(x, y, zp + 0.3, 1.0);
        // the tree's round kerb: a moulded drum with a torus and a fillet, soil and leaf litter inside
        const u0 = GA.B.stone.uv.length;
        lathe(GA.B.stone, x, y, zp, [[0.72, 0], [0.72, 0.05], [0.77, 0.08], [0.77, 0.12], [0.7, 0.15], [0.68, 0.26], [0.73, 0.29], [0.73, 0.33], [0.6, 0.35], [0.56, 0.31], [0, 0.3]], 24, sandstoneDark);
        uvScale(GA.B.stone, u0, 1.4, 0.33);
        cushion(GA.B.leaf, x, y, zp + 0.3, 0.5, 0.5, 0.1, 22, [C.leafDark, C.leaf, cr('#6b5a3a')]);
        obstCircle(x, y, 0.8, zp - 0.2, zp + 1.2, 10);
        // diya posts at the corners: a moulded base, an octagonal shaft, a cushion capital carrying a brass bowl
        for (const [u, v] of [[-hh + 0.25, -hh + 0.25], [hh - 0.25, -hh + 0.25], [hh - 0.25, hh - 0.25], [-hh + 0.25, hh - 0.25]]) {
          const p = Pq(u, v, 0), q0 = GA.B.stone.uv.length;
          lathe(GA.B.stone, p[0], p[1], zp, [[0.15, 0], [0.15, 0.08], [0.12, 0.11], [0.085, 0.14], [0.08, 0.46], [0.1, 0.5], [0.13, 0.55], [0.13, 0.6], [0.0, 0.6]], 8, sandstoneDark, yaw + Math.PI / 8);
          uvScale(GA.B.stone, q0, 1, 0.33);
          lathe(GA.B.plain, p[0], p[1], zp + 0.6, [[0.04, 0], [0.11, 0.05], [0.12, 0.07], [0.0, 0.06]], 8, C.brass);
          lathe(GA.B.glow, p[0], p[1], zp + 0.66, [[0.012, 0], [0.02, 0.04], [0.0, 0.08]], 6, C.lantern);
          lightAt([p[0], p[1], zp + 0.9], 0xffb860, 5, 1.6, 0, 0.3);
        }
      } else {
        const PHc = zp + 2.55, pin = hh - 0.3, sh = PHc - 0.12 - (zp + 0.3);
        for (const [u, v] of [[-pin, -pin], [pin, -pin], [pin, pin], [-pin, pin]]) {
          const p = Pq(u, v, 0);
          // square base block, then an octagonal shaft with a band at the waist and a flared, banded neck
          bevelBox(S.sand, new Frame2D(p[0], p[1], 0, yaw), -0.23, -0.23, zp, 0.23, 0.23, zp + 0.3, 0.03, sandstoneDark, 3, 0.85);
          // far: a plain square shaft (always resident) inside the carved octagonal one (detail)
          new Frame2D(p[0], p[1], 0, yaw).box(S.sand, -0.115, -0.115, zp + 0.3, 0.115, 0.115, zp + 0.3 + sh, sandstone, 3, 0.95);
          const q0 = GA.B.stone.uv.length;
          lathe(GA.B.stone, p[0], p[1], zp + 0.3, [[0.2, 0], [0.17, 0.05], [0.165, 0.08], [0.165, sh - 0.32], [0.22, sh - 0.08], [0.24, sh - 0.05], [0.24, sh]], 8, sandstone, yaw + Math.PI / 8);
          uvScale(GA.B.stone, q0, 1.1, 0.33);
          // (detail) the carved bands: one at the waist, one under the flared neck
          const q1 = GA.B.stone.uv.length;
          lathe(GA.B.stone, p[0], p[1], zp + 0.3 + sh * 0.45, [[0.164, 0], [0.185, 0.02], [0.185, 0.09], [0.164, 0.11]], 8, sandstone, yaw + Math.PI / 8);
          lathe(GA.B.stone, p[0], p[1], zp + 0.3 + sh - 0.42, [[0.164, 0], [0.18, 0.02], [0.18, 0.08], [0.17, 0.1]], 8, sandstone, yaw + Math.PI / 8);
          uvScale(GA.B.stone, q1, 1.1, 0.33);
          bevelBox(GA.B.stone, new Frame2D(p[0], p[1], 0, yaw), -0.22, -0.22, PHc - 0.12, 0.22, 0.22, PHc, 0.025, sandstoneDark, 3);
          obstRot(p[0], p[1], 0.19, 0.19, yaw, zp - 0.2, PHc);
          // carved stone brackets from the pillar to the slab's edge (two outward sides): a stepped corbel, a strut
          for (const [du, dv] of [[Math.sign(u), 0], [0, Math.sign(v)]]) {
            const a = Pq(u + du * 0.15, v + dv * 0.15, PHc - 0.62), b = Pq(u + du * 0.62, v + dv * 0.62, PHc - 0.04);
            addBeam(GA.B.stone, a, b, 0.07, sandstoneDark, 4);
            for (let st = 0; st < 3; st++) addRotBox(GA.B.stone, ...Pq(u + du * (0.2 + st * 0.1), v + dv * (0.2 + st * 0.1), PHc - 0.21 + st * 0.06), 0.24 + Math.abs(du) * (0.12 + st * 0.12), 0.24 + Math.abs(dv) * (0.12 + st * 0.12), 0.06, yaw, st % 2 ? sandstoneDark : sandstone, 3);
          }
        }
        // the flat canopy: a slab over a sloping chajja (eave), a dentil course under a stepped cornice, a low parapet
        const E0 = hh + 0.35, E1 = hh + 0.68;
        bevelBox(S.sand, f, -E0, -E0, PHc, E0, E0, PHc + 0.2, 0.02, sandstone, 3);
        for (let side = 0; side < 4; side++) {
          const fr = new Frame2D(x, y, 0, yaw + (side * Math.PI) / 2);
          const n = [-fr.s * -1, fr.c * -1];   // outward = local -v
          const a = fr.pt(-E0, -E0, PHc + 0.05), b = fr.pt(E0, -E0, PHc + 0.05), c = fr.pt(E1, -E1, PHc - 0.13), d = fr.pt(-E1, -E1, PHc - 0.13);
          quad(S.sand, a, b, c, d, mul(sandstone, 1.02), [n[0] * 0.5, n[1] * 0.5, 0.86], [[0, 0.1], [(2 * E0) / 3, 0.1], [(2 * E1) / 3, 0], [0, 0]]);
          quad(S.sand, d, c, fr.pt(E1, -E1, PHc - 0.18), fr.pt(-E1, -E1, PHc - 0.18), mul(sandstoneDark, 0.95), [n[0], n[1], 0]);
          quad(S.sand, fr.pt(-E1, -E1, PHc - 0.18), fr.pt(E1, -E1, PHc - 0.18), fr.pt(E0, -E0, PHc - 0.02), fr.pt(-E0, -E0, PHc - 0.02), mul(sandstoneDark, 0.7), [0, 0, -1]);
          for (let u = -E0 + 0.1; u <= E0 - 0.08; u += 0.17) fr.box(GA.B.stone, u, -hh - 0.45, PHc + 0.12, u + 0.08, -hh - 0.35, PHc + 0.2, sandstoneDark, 3);
        }
        bevelBox(S.sand, f, -hh - 0.5, -hh - 0.5, PHc + 0.2, hh + 0.5, hh + 0.5, PHc + 0.32, 0.03, sandstoneDark, 3);
        bevelBox(S.sand, f, -hh - 0.42, -hh - 0.42, PHc + 0.32, hh + 0.42, hh + 0.42, PHc + 0.5, 0.03, sandstone, 3);
        // two stone benches inside, facing the pond / the meadow: a bevelled seat slab on two carved legs
        for (const sgn of [-1, 1]) {
          const vc = sgn * (hh - 0.55);
          bevelBox(GA.B.stone, f, -hh + 0.35, vc - 0.24, zp + 0.34, hh - 0.35, vc + 0.24, zp + 0.44, 0.02, sandstone, 3);
          for (const uu of [-hh + 0.6, hh - 0.6]) f.box(GA.B.stone, uu - 0.12, vc - 0.18, zp, uu + 0.12, vc + 0.18, zp + 0.34, sandstoneDark, 3, 0.85);
          const p = Pq(0, vc, 0), face = yaw + (sgn < 0 ? Math.PI / 2 : -Math.PI / 2);
          seats.push({ x: p[0], y: p[1], z: zp - 0.02, yaw: Math.atan2(-Math.cos(face), Math.sin(face)), id: `town-${cb.id}-${sgn}`, label: `${cb.name} seat`, area: GA });
          obstRot(p[0], p[1], hh - 0.35, 0.22, yaw, zp - 0.2, zp + 0.42);
        }
        lightAt([x, y, PHc - 0.3], 0xffc988, 8, 2.4, 0, 0.4);
      }
      // flowering shrubs at the corners
      for (const [u, v] of [[-hh - 1.0, -hh - 0.6], [hh + 1.0, hh + 0.4]]) { const p = Pq(u, v, 0); plantAt(GA, 'shrub_flowering', p[0], p[1], 0.9); }
    }
    // sandstone slab paths from the marg to the pond and the chabutras (stepping slabs on the grass)
    for (const path of GR.slabPaths || []) {
      const rp = resample(path, 0.78);
      rp.forEach(({ p, t }, k) => {
        const yaw = Math.atan2(t[1], t[0]) + (rnd() - 0.5) * 0.12, z = LH(p[0], p[1]) + 0.035;
        const f = new Frame2D(p[0], p[1], 0, yaw);
        const hu = 0.3 + rnd() * 0.04, hv = 0.6 + rnd() * 0.08;
        sq(S.stone, f.pt(-hu, -hv, z), f.pt(hu, -hv, z), f.pt(hu, hv, z), f.pt(-hu, hv, z), mul(sandstone, 0.92 + rnd() * 0.12), UP, 1.4);
        void k;
      });
    }
    // flowering shrubs and flower clumps about the meadow, a name stone at the avenue's foot
    for (const [x, y] of GR.shrubs || []) plantAt(GA, rnd() < 0.55 ? 'shrub_flowering' : 'flower_clump', x, y, 0.85 + rnd() * 0.3);
    {
      const { p, t } = rs[2], n = [-t[1], t[0]], x = p[0] + n[0] * (hw + 1.6), y = p[1] + n[1] * (hw + 1.6), z = LH(x, y), yaw = Math.atan2(t[1], t[0]) + Math.PI / 2;
      const f = new Frame2D(x, y, 0, yaw - Math.PI / 2);
      f.box(GA.B.stone, -0.85, -0.16, z - 0.1, 0.85, 0.16, z + 0.62, sandstone, 1.6);
      board(GA, f.pt(-0.76, -0.165, 0), f.pt(0.76, -0.165, 0), z + 0.12, z + 0.5, 8, [f.s, -f.c, 0]);
      obstRot(x, y, 0.85, 0.16, yaw - Math.PI / 2, z - 0.2, z + 0.7);
    }
  }

  // ---- 2b.3 BIRCHWOOD MEADOW PARK -------------------------------------------------------------------------------------
  const WD = town.woodland;
  if (WD?.rill) {
    const WA = mkArea('woodland'); WA.roomId = WD.id;
    WA.pts.push(...[...WD.rill, ...WD.boardwalk, ...WD.path].map(([x, y]) => [x, y, LH(x, y) + 1.5]));
    // the spring rill: a stone-edged channel just above the grass, water flowing in slow ripples, a spring head and a pool
    const rr = resample(WD.rill, 0.8), RW = 0.36, ZR = (x, y) => LH(x, y) + 0.06;
    for (const sgn of [-1, 1]) ribbon(S.stone, rr, sgn * RW, sgn * (RW + 0.24), (x, y) => LH(x, y) + 0.11, C.stoneDark, 1.4, { sides: 1, drop: 0.14 });
    ribbon(S.stone, rr, -RW, RW, (x, y) => LH(x, y) + 0.02, cr('#3a4a44'), 1.6);
    let along = 0;
    for (let i = 0; i < rr.length - 1; i++) {
      const A0 = rr[i], A1 = rr[i + 1], n0 = [-A0.t[1], A0.t[0]], n1 = [-A1.t[1], A1.t[0]], seg = Math.hypot(A1.p[0] - A0.p[0], A1.p[1] - A0.p[1]);
      const v0 = 0.5 + 0.4 * Math.sin(along * 0.9), v1 = 0.5 + 0.4 * Math.sin((along + seg) * 0.9);
      const a = [A0.p[0] - n0[0] * RW, A0.p[1] - n0[1] * RW], b = [A0.p[0] + n0[0] * RW, A0.p[1] + n0[1] * RW];
      const c = [A1.p[0] + n1[0] * RW, A1.p[1] + n1[1] * RW], d = [A1.p[0] - n1[0] * RW, A1.p[1] - n1[1] * RW];
      const za = ZR(...a), zb = ZR(...b), zc = ZR(...c), zd = ZR(...d);
      wV(WA.W, [...a, za], 0.46, v0, 1, along * 0.1); wV(WA.W, [...b, zb], 0.54, v0, 1, along * 0.1); wV(WA.W, [...c, zc], 0.54, v1, 1, along * 0.1);
      wV(WA.W, [...a, za], 0.46, v0, 1, along * 0.1); wV(WA.W, [...c, zc], 0.54, v1, 1, along * 0.1); wV(WA.W, [...d, zd], 0.46, v1, 1, along * 0.1);
      along += seg;
    }
    // ferns and marsh marigolds along the banks
    for (let i = 1; i < rr.length - 1; i += 2) {
      const { p, t } = rr[i], n = [-t[1], t[0]], sgn = i % 4 === 1 ? 1 : -1, x = p[0] + n[0] * sgn * (RW + 0.75), y = p[1] + n[1] * sgn * (RW + 0.75);
      if (rnd() < 0.7) fern(WA, x, y, LH(x, y), 0.9 + rnd() * 0.3);
      else posy(WA.B.leaf, WA.B.card, x, y, LH(x, y) + 0.18, cr('#f0c419'), 1.2);
    }
    {
      const [sx, sy] = WD.spring, z = LH(sx, sy), t = rr[0].t;
      // spring head: a rough stone block, a bronze spout into a little basin that feeds the rill
      const f = new Frame2D(sx, sy, 0, Math.atan2(t[1], t[0]) - Math.PI / 2);
      f.box(S.rustic, -0.7, -0.15, z - 0.1, 0.7, 0.45, z + 1.05, C.rustic, 1.4);
      f.box(S.stone, -0.75, -0.2, z + 1.05, 0.75, 0.5, z + 1.15, C.stoneWarm, 1.6);
      f.box(WA.B.stone, -0.5, -0.17, z + 0.38, 0.5, -0.14, z + 0.92, mul(C.stoneWarm, 0.92), 1.6);   // flat-topped inset panel
      f.box(WA.B.stone, -0.58, -0.19, z + 0.92, 0.58, -0.13, z + 0.98, C.stone, 1.6);
      for (let q = 0; q < 10; q++) { const p = f.pt(-0.7 + rnd() * 1.4, 0.0 + rnd() * 0.45, z + 1.15); leaf(WA.B.leaf, p, [rnd() - 0.5, -0.6, -0.6], 0.16, 0.05, C.leafDark, 0.4); }   // ivy spilling over the cap
      lathe(WA.B.stone, ...f.pt(0, -0.55, z - 0.05), [[0.55, 0], [0.55, 0.3], [0.6, 0.34], [0.46, 0.34], [0.46, 0.1], [0, 0.08]], 16, C.stoneDark);
      const sp0 = f.pt(0, -0.15, z + 0.66), sp1 = f.pt(0, -0.32, z + 0.64);
      addBeam(WA.B.plain, sp0, sp1, 0.03, C.bronze, 6);
      wStream(WA.W, sp1, f.pt(0, -0.55, z + 0.23), 0.04, 0.016, 0.026, 0.2);
      wDisc(WA.W, f.pt(0, -0.55, z + 0.22), 0.45, 1, 0.6, 16);
      obstRot(sx, sy, 0.75, 0.5, Math.atan2(t[1], t[0]) - Math.PI / 2, z - 0.2, z + 1.2);
      for (let k = 0; k < 3; k++) fern(WA, sx + (k - 1) * 0.9, sy + 0.6 + rnd() * 0.3, z, 1.1);
    }
    {
      const [px, py] = WD.pool.center, R = WD.pool.r, z = LH(px, py);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2 + rnd() * 0.2, r = R + 0.15 + rnd() * 0.1;
        addSphere(WA.B.stone, px + Math.cos(a) * r, py + Math.sin(a) * r, z + 0.05, 0.28 + rnd() * 0.12, 0.22 + rnd() * 0.08, 0.14 + rnd() * 0.06, 7, 4, mul(C.stoneDark, 0.9 + rnd() * 0.2));
      }
      for (let k = 0; k < 20; k++) {
        const a0 = (k / 20) * Math.PI * 2, a1 = ((k + 1) / 20) * Math.PI * 2;
        ftri(S.stone, [px, py, z + 0.015], [px + Math.cos(a0) * (R + 0.15), py + Math.sin(a0) * (R + 0.15), z + 0.015], [px + Math.cos(a1) * (R + 0.15), py + Math.sin(a1) * (R + 0.15), z + 0.015], cr('#33443f'), 1.6);
      }
      wDisc(WA.W, [px, py, z + 0.06], R + 0.05, 1, 0.9, 24);
      obstCircle(px, py, R + 0.2, z - 0.2, z + 0.6, 12);
      reeds(WA, px - R * 0.6, py + R * 0.7, z, 20, 1.0);
      reeds(WA, px + R * 0.8, py - R * 0.4, z, 14, 0.9);
    }
    // gravel path from the boulevard with timber edging boards; the footbridge where it crosses the rill
    const pr = resample(WD.path, 1.0);
    const br = WD.bridge, BL = 1.7;
    const nearBridge = (p) => Math.hypot(p[0] - br.at[0], p[1] - br.at[1]) < BL + 0.2;
    {
      const pieces = [];
      let cur = [];
      for (const q of pr) { if (nearBridge(q.p)) { if (cur.length > 1) pieces.push(cur); cur = []; } else cur.push(q); }
      if (cur.length > 1) pieces.push(cur);
      for (const piece of pieces) {
        ribbon(S.pebble, piece, -0.72, 0.72, (x, y) => LH(x, y) + 0.035, cr('#c9b691'), 1.0);
        for (const sgn of [-1, 1]) ribbon(WA.B.plain, piece, sgn * 0.72, sgn * 0.8, (x, y) => LH(x, y) + 0.07, C.teakDark, 2, { sides: 1, drop: 0.08 });
      }
    }
    {
      // a low segmental stone arch bridge of dressed heritage sandstone (greyed): deck rising 0.34 m to the crown, parapets with an
      // overhanging coping, a string course at deck level, proud voussoirs with a keystone, square end piers, and the
      // faces weathered (damp and moss low down towards the rill)
      const i = pr.reduce((bi, q, k) => (Math.hypot(q.p[0] - br.at[0], q.p[1] - br.at[1]) < Math.hypot(pr[bi].p[0] - br.at[0], pr[bi].p[1] - br.at[1]) ? k : bi), 0);
      const t = pr[i].t, yaw = Math.atan2(t[1], t[0]), f = new Frame2D(br.at[0], br.at[1], 0, yaw), z0 = LH(br.at[0], br.at[1]), W2 = 0.85, NB = 10;
      const deckZ = (u) => z0 + 0.12 + 0.34 * Math.cos((u / BL) * Math.PI * 0.5);
      const AR = 0.74, archZ = (u) => (Math.abs(u) < AR ? z0 - 0.05 + Math.sqrt(AR * AR - u * u) * 0.62 : null);
      const bstone = cr('#cbbfa8'), moss = cr('#7d8264'), damp = cr('#8f8572');
      const wet = (zz) => Math.max(0, Math.min(1, (zz - z0 + 0.05) / 0.55));   // 0 at the water, 1 dry
      const wc = (zz, base) => { const k = wet(zz); return [0, 1, 2].map((c) => (k < 0.5 ? moss[c] + (damp[c] - moss[c]) * k * 2 : damp[c] + (base[c] - damp[c]) * (k - 0.5) * 2)); };
      // a wall quad a-b (bottom) c-d (top) with world-tiled uvs and a per-vertex weathering tint
      const wq = (bk, a, b, c, d, base, hint, tile = 3) => {
        let tx = b[0] - a[0], ty = b[1] - a[1]; [tx, ty] = norm2(tx, ty);
        const U = (p) => [(p[0] * tx + p[1] * ty) / tile, p[2] / tile];
        let n = faceNormal(a, b, c);
        if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { n = mul(n, -1); pushQuad(bk, a, d, c, b, n, U(a), U(d), U(c), U(b), wc(a[2], base), wc(d[2], base), wc(c[2], base), wc(b[2], base)); }
        else pushQuad(bk, a, b, c, d, n, U(a), U(b), U(c), U(d), wc(a[2], base), wc(b[2], base), wc(c[2], base), wc(d[2], base));
      };
      for (let k = 0; k < NB; k++) {
        const u0 = -BL + (2 * BL * k) / NB, u1 = u0 + (2 * BL) / NB, tone = 0.95 + ((k * 7) % 5) * 0.025;
        sq(S.sand, f.pt(u0, -W2, deckZ(u0)), f.pt(u1, -W2, deckZ(u1)), f.pt(u1, W2, deckZ(u1)), f.pt(u0, W2, deckZ(u0)), mul(C.flag, tone), UP, 3);
        walkQuad(f.pt(u0, -W2, deckZ(u0)), f.pt(u1, -W2, deckZ(u1)), f.pt(u1, W2, deckZ(u1)), f.pt(u0, W2, deckZ(u0)));
        for (const sgn of [-1, 1]) {
          const v = sgn * (W2 + 0.11), pz0 = deckZ(u0) + 0.48, pz1 = deckZ(u1) + 0.48, nO = [-f.s * sgn, f.c * sgn, 0], nI = mul(nO, -1);
          const ground0 = LH(...f.pt(u0, v).slice(0, 2)) - 0.08, ground1 = LH(...f.pt(u1, v).slice(0, 2)) - 0.08;
          const b0 = archZ(u0) ?? ground0, b1 = archZ(u1) ?? ground1, vo = sgn * (W2 + 0.22);
          // outer face (the spandrel), inner face of the parapet
          wq(S.sand, f.pt(u0, vo, b0), f.pt(u1, vo, b1), f.pt(u1, vo, pz1), f.pt(u0, vo, pz0), mul(bstone, tone), nO);
          wq(WA.B.stone, f.pt(u0, sgn * W2, deckZ(u0)), f.pt(u1, sgn * W2, deckZ(u1)), f.pt(u1, sgn * W2, pz1), f.pt(u0, sgn * W2, pz0), mul(C.stone, tone), nI);
          if (sgn > 0 && (archZ(u0) !== null || archZ(u1) !== null)) sq(WA.B.stone, f.pt(u0, -(W2 + 0.22), b0), f.pt(u1, -(W2 + 0.22), b1), f.pt(u1, W2 + 0.22, b1), f.pt(u0, W2 + 0.22, b0), mul(moss, 0.75), DOWN, 3);
          // coping: one stone per bay (joints show as a change of tone), overhanging both faces with a drip edge
          const ci = sgn * (W2 - 0.04), co = sgn * (W2 + 0.27), cz0 = pz0 + 0.07, cz1 = pz1 + 0.07, cc = mul(C.stoneWarm, tone);
          sq(S.sand, f.pt(u0, ci, cz0), f.pt(u1, ci, cz1), f.pt(u1, co, cz1), f.pt(u0, co, cz0), cc, UP, 3);
          sq(S.sand, f.pt(u0, co, pz0 - 0.01), f.pt(u1, co, pz1 - 0.01), f.pt(u1, co, cz1), f.pt(u0, co, cz0), mul(cc, 0.95), nO, 3);
          sq(WA.B.stone, f.pt(u0, ci, pz0 - 0.01), f.pt(u1, ci, pz1 - 0.01), f.pt(u1, ci, cz1), f.pt(u0, ci, cz0), mul(cc, 0.95), nI, 3);
          sq(WA.B.stone, f.pt(u0, vo, pz0 - 0.01), f.pt(u1, vo, pz1 - 0.01), f.pt(u1, co, pz1 - 0.01), f.pt(u0, co, pz0 - 0.01), mul(cc, 0.6), DOWN, 3);
          sq(WA.B.stone, f.pt(u0, ci, pz0 - 0.01), f.pt(u1, ci, pz1 - 0.01), f.pt(u1, sgn * W2, pz1 - 0.01), f.pt(u0, sgn * W2, pz0 - 0.01), mul(cc, 0.6), DOWN, 3);
          // string course at deck level along the outer face
          const so = sgn * (W2 + 0.27), sz0 = deckZ(u0) - 0.1, sz1 = deckZ(u1) - 0.1;
          sq(WA.B.stone, f.pt(u0, so, sz0), f.pt(u1, so, sz1), f.pt(u1, so, sz1 + 0.07), f.pt(u0, so, sz0 + 0.07), mul(C.stoneWarm, 0.97), nO, 3);
          sq(WA.B.stone, f.pt(u0, vo, sz0 + 0.07), f.pt(u1, vo, sz1 + 0.07), f.pt(u1, so, sz1 + 0.07), f.pt(u0, so, sz0 + 0.07), C.stoneWarm, UP, 3);
          sq(WA.B.stone, f.pt(u0, vo, sz0), f.pt(u1, vo, sz1), f.pt(u1, so, sz1), f.pt(u0, so, sz0), mul(C.stoneWarm, 0.6), DOWN, 3);
          obstWall(f.pt(u0, sgn * (W2 + 0.05)), f.pt(u1, sgn * (W2 + 0.05)), z0 - 0.3, pz0 + 0.5);
        }
      }
      // voussoirs: nine wedge stones proud of each face, the keystone a little longer; each its own tone
      for (const sgn of [-1, 1]) {
        const v0 = sgn * (W2 + 0.22), v1 = sgn * (W2 + 0.255), nO = [-f.s * sgn, f.c * sgn, 0];
        const P = (a, r, v) => f.pt(Math.cos(a) * r, v, z0 - 0.05 + Math.sin(a) * r * 0.62);
        for (let k = 0; k < 9; k++) {
          const a0 = Math.PI * (k / 9) + 0.006, a1 = Math.PI * ((k + 1) / 9) - 0.006, ro = AR + (k === 4 ? 0.26 : 0.19);
          const col = mul(cr('#b9ad97'), 0.9 + ((k * 5) % 4) * 0.05);
          quad(WA.B.stone, P(a0, AR, v1), P(a1, AR, v1), P(a1, ro, v1), P(a0, ro, v1), col, nO);
          const am = (a0 + a1) / 2;
          quad(WA.B.stone, P(a0, ro, v0), P(a1, ro, v0), P(a1, ro, v1), P(a0, ro, v1), mul(col, 1.04), [Math.cos(am) * f.c, Math.cos(am) * f.s, Math.sin(am)]);
          for (const [a, s2] of [[a0, -1], [a1, 1]]) quad(WA.B.stone, P(a, AR, v0), P(a, ro, v0), P(a, ro, v1), P(a, AR, v1), mul(col, 0.8), [-Math.sin(a) * s2 * f.c, -Math.sin(a) * s2 * f.s, Math.cos(a) * s2]);
        }
      }
      // square end piers with bevelled caps where the parapets meet the path
      for (const su of [-1, 1]) for (const sgn of [-1, 1]) {
        const u = su * (BL + 0.05), v = sgn * (W2 + 0.11), p = f.pt(u, v, 0), g = LH(p[0], p[1]) - 0.08, top = deckZ(u) + 0.62;
        const fp = new Frame2D(p[0], p[1], 0, yaw);
        bevelBox(S.sand, fp, -0.21, -0.2, g, 0.21, 0.2, top, 0.02, mul(bstone, 0.98), 3, 0.78);
        bevelBox(WA.B.stone, fp, -0.25, -0.24, top, 0.25, 0.24, top + 0.09, 0.03, C.stoneWarm, 3);   // cap (detail)
        obstRot(p[0], p[1], 0.22, 0.22, yaw, g - 0.2, top + 0.2);
      }
      for (const sgn of [-1, 1]) { const p = f.pt(sgn * (BL + 0.25), W2 + 0.5, 0); fern(WA, p[0], p[1], LH(p[0], p[1]), 1.0); }
      WA.pts.push([br.at[0], br.at[1], z0 + 1.5]);
    }
    // the timber boardwalk across the meadow on short posts, edge boards, a deck at its end with a bench
    {
      const bw = resample(WD.boardwalk, 0.75), BH = 0.38, BW2 = 0.8;
      const deckZ = (x, y) => LH(x, y) + BH;
      const wood = cr('#9a7d5e'), woodDark = cr('#5f4a36');
      ribbon(S.teak, bw, -BW2, BW2, deckZ, wood, 1.2, { sides: 1, drop: 0.16, walkIt: true });
      // plank joints across the walk every 0.15 m, with the odd board a shade lighter or darker
      {
        let carry = 0;
        for (let i = 0; i < bw.length - 1; i++) {
          const A0 = bw[i], A1 = bw[i + 1], L = Math.hypot(A1.p[0] - A0.p[0], A1.p[1] - A0.p[1]), n = [-A0.t[1], A0.t[0]];
          for (let d = carry; d < L; d += 0.15) {
            const x = A0.p[0] + A0.t[0] * d, y = A0.p[1] + A0.t[1] * d, z = deckZ(x, y) + 0.004;
            sq(WA.B.plain, [x - n[0] * BW2, y - n[1] * BW2, z], [x + n[0] * BW2, y + n[1] * BW2, z], [x + n[0] * BW2 + A0.t[0] * 0.012, y + n[1] * BW2 + A0.t[1] * 0.012, z], [x - n[0] * BW2 + A0.t[0] * 0.012, y - n[1] * BW2 + A0.t[1] * 0.012, z], woodDark, UP, 2);
            if (rnd() < 0.18) sq(WA.B.plain, [x - n[0] * BW2, y - n[1] * BW2, z - 0.001], [x + n[0] * BW2, y + n[1] * BW2, z - 0.001], [x + n[0] * BW2 + A0.t[0] * 0.14, y + n[1] * BW2 + A0.t[1] * 0.14, z - 0.001], [x - n[0] * BW2 + A0.t[0] * 0.14, y - n[1] * BW2 + A0.t[1] * 0.14, z - 0.001], mul(wood, rnd() < 0.5 ? 0.88 : 1.1), UP, 2);
            carry = d + 0.15 - L;
          }
        }
      }
      for (const sgn of [-1, 1]) ribbon(WA.B.plain, bw, sgn * (BW2 - 0.06), sgn * (BW2 + 0.02), (x, y) => deckZ(x, y) + 0.1, woodDark, 2, { sides: 1, drop: 0.12 });
      bw.forEach(({ p, t }, k) => {
        if (k % 2) return;
        const n = [-t[1], t[0]];
        for (const sgn of [-1, 1]) { const x = p[0] + n[0] * sgn * (BW2 - 0.12), y = p[1] + n[1] * sgn * (BW2 - 0.12); addBeam(WA.B.plain, [x, y, LH(x, y) - 0.1], [x, y, deckZ(x, y) - 0.06], 0.05, C.teakDark, 4); }
      });
      // ramp down at the trail end
      { const { p, t } = bw[0], n = [-t[1], t[0]], z = deckZ(p[0], p[1]); const a = [p[0] - n[0] * BW2, p[1] - n[1] * BW2], b = [p[0] + n[0] * BW2, p[1] + n[1] * BW2];
        const a2 = [a[0] - t[0] * 1.4, a[1] - t[1] * 1.4], b2 = [b[0] - t[0] * 1.4, b[1] - t[1] * 1.4];
        sq(S.teak, [...a2, LH(...a2) + 0.02], [...b2, LH(...b2) + 0.02], [...b, z], [...a, z], C.teak, UP, 1.2);
        walkQuad([...a2, LH(...a2) + 0.02], [...b2, LH(...b2) + 0.02], [...b, z], [...a, z]); }
      const [dx, dy] = WD.deck.center, [hu, hv] = WD.deck.half, dz = LH(dx, dy) + BH;
      const f = new Frame2D(dx, dy, 0, 0);
      f.box(S.teak, -hu, -hv, dz - 0.16, hu, hv, dz, wood, 1.2);
      for (let u = -hu + 0.15; u < hu; u += 0.15) f.box(WA.B.plain, u, -hv, dz, u + 0.012, hv, dz + 0.004, woodDark, 2);
      walkQuad(f.pt(-hu, -hv, dz), f.pt(hu, -hv, dz), f.pt(hu, hv, dz), f.pt(-hu, hv, dz));
      for (const [u, v] of [[-hu + 0.15, -hv + 0.15], [hu - 0.15, -hv + 0.15], [hu - 0.15, hv - 0.15], [-hu + 0.15, hv - 0.15]]) addBeam(WA.B.plain, f.pt(u, v, LH(...f.pt(u, v).slice(0, 2)) - 0.1), f.pt(u, v, dz - 0.1), 0.06, C.teakDark, 4);
      // a timber rail on the two far sides of the deck
      for (const [a, b] of [[[hu, -hv], [hu, hv]], [[-hu, hv], [hu, hv]]]) {
        addBeam(WA.B.plain, f.pt(a[0], a[1], dz + 0.9), f.pt(b[0], b[1], dz + 0.9), 0.035, C.teak, 5);
        for (let q = 0; q <= 3; q++) { const u = a[0] + (b[0] - a[0]) * (q / 3), v = a[1] + (b[1] - a[1]) * (q / 3); addBeam(WA.B.plain, f.pt(u, v, dz), f.pt(u, v, dz + 0.9), 0.04, C.teakDark, 4); }
        obstWall(f.pt(a[0], a[1]), f.pt(b[0], b[1]), dz - 0.3, dz + 1.0);
      }
      const b = bench(WA, dx + 0.2, dy - 0.6, dz, -Math.PI * 0.8, 1.6);
      seats.push({ ...b, id: 'town-woodland-deck-bench', label: 'Boardwalk bench', area: WA });
      WA.pts.push([dx, dy, dz + 1.5]);
    }
    // picnic tables on the lawn under a shade tree
    for (const [x, y, yaw] of WD.picnic || []) {
      const z = LH(x, y), f = new Frame2D(x, y, 0, yaw), P = WA.B.plain;
      f.box(P, -0.9, -0.38, z + 0.72, 0.9, 0.38, z + 0.77, C.oak, 2);
      for (let k = 0; k < 4; k++) f.box(P, -0.9, -0.38 + k * 0.19 + 0.005, z + 0.765, 0.9, -0.38 + k * 0.19 + 0.012, z + 0.772, mul(C.teakDark, 0.7), 2);
      for (const sgn of [-1, 1]) {
        f.box(P, -0.9, sgn * 0.62 - 0.14, z + 0.42, 0.9, sgn * 0.62 + 0.14, z + 0.46, C.oak, 2);
        for (const u of [-0.62, 0.62]) {
          addBeam(P, f.pt(u, sgn * 0.78, z), f.pt(u, sgn * 0.08, z + 0.74), 0.035, C.teakDark, 4);
        }
      }
      for (const u of [-0.62, 0.62]) f.box(P, u - 0.03, -0.8, z + 0.36, u + 0.03, 0.8, z + 0.42, C.teakDark, 2);
      obstRot(x, y, 0.95, 0.8, yaw, z - 0.2, z + 0.8);
      // a basket and a flask on one end of the table
      lathe(P, ...f.pt(0.55, 0.1, z + 0.775), [[0.12, 0], [0.14, 0.14], [0.13, 0.16], [0.0, 0.15]], 8, C.rattan || cr('#c49a62'));
      lathe(P, ...f.pt(-0.5, -0.12, z + 0.775), [[0.045, 0], [0.045, 0.2], [0.03, 0.23], [0.0, 0.24]], 8, C.vintage);
      for (const sgn of [-1, 1]) { const p = f.pt(0, sgn * 0.62, 0); seats.push({ x: p[0], y: p[1], z: z + 0.02, yaw: Math.atan2(-Math.cos(yaw + (sgn < 0 ? Math.PI / 2 : -Math.PI / 2)), Math.sin(yaw + (sgn < 0 ? Math.PI / 2 : -Math.PI / 2))), id: `town-picnic-${x}-${sgn}`, label: 'Picnic table', area: WA }); }
    }
    // birches in groups with ferns at their feet; meadow wildflowers in drifts
    for (const [x, y] of WD.birches || []) { plantAt(WA, 'silver_birch', x, y, 0.78 + rnd() * 0.24); for (let k = 0; k < 2; k++) fern(WA, x + (rnd() - 0.5) * 1.6, y + (rnd() - 0.5) * 1.6, LH(x, y), 0.8 + rnd() * 0.4); }
    for (const t of WD.trees || []) plantAt(WA, t.species, t.at[0], t.at[1], t.scale ?? 1.0);
    const wild = [cr('#d8342c'), cr('#f3efe4'), cr('#5f78c8'), cr('#f0c419'), cr('#c58ad8'), cr('#f3efe4')];
    for (const poly of WD.meadow || []) {
      let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
      for (const [x, y] of poly) { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
      const inside = (x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
      const area = (xmax - xmin) * (ymax - ymin), nDrift = Math.round(area / 5);
      for (let d = 0; d < nDrift; d++) {
        const cx = xmin + rnd() * (xmax - xmin), cy = ymin + rnd() * (ymax - ymin);
        if (!inside(cx, cy) || Math.hypot(cx - br.at[0], cy - br.at[1]) < 2.2) continue;
        const col = wild[d % wild.length];
        for (let k = 0; k < 7; k++) {
          const x = cx + (rnd() - 0.5) * 1.8, y = cy + (rnd() - 0.5) * 1.8;
          if (!inside(x, y)) continue;
          const z = LH(x, y);
          meadowTuft(WA, x, y, z, col);
        }
      }
    }
    // lamps, benches by the pool and the bridge, the park's name board at the boulevard
    for (const k of [1, 3]) {
      const { p, t } = pr[Math.min(pr.length - 1, k * 5)], n = [-t[1], t[0]], x = p[0] + n[0] * 1.15, y = p[1] + n[1] * 1.15, z = LH(x, y);
      lampStandard(WA, x, y, z, 0, 1, 2.8); obstCircle(x, y, 0.2, z - 0.2, z + 2, 6); lightAt([x, y, z + 2.7], 0xffcf8a, 11, 4.0, 0, 0.45);
    }
    {
      const [px, py] = WD.pool.center, R = WD.pool.r;
      const b = bench(WA, px + R + 1.4, py + 0.6, LH(px + R + 1.4, py + 0.6), Math.PI, 1.6);
      seats.push({ ...b, id: 'town-woodland-pool-bench', label: 'Bench by the pool', area: WA });
      const { p, t } = pr[0], n = [-t[1], t[0]], x = p[0] - n[0] * 1.9 + t[0] * 0.8, y = p[1] - n[1] * 1.9 + t[1] * 0.8;
      postSign(WA, x, y, LH(x, y), Math.atan2(t[1], t[0]) + Math.PI / 2 + Math.PI, 6, 1.5);
    }
  }

  // ---- 2b.4 SPIAGGIA DI CRISTALLO (cove beach) ---------------------------------------------------------------------
  const CV = town.cove;
  if (CV?.beach?.length > 1) {
    const CA = mkArea('cove'); CA.roomId = CV.id;
    const B = CV.beach, NR = 7, wet = CV.wetBand ?? 1.4;
    // sand to fine shingle: rows from the promenade's edge down past the waterline, coloured dry -> wet
    for (let i = 0; i < B.length - 1; i++) {
      const rowPt = (s, r) => { const [x, yt, ys] = s, yb = ys - 1.6, y = yt + ((yb - yt) * r) / NR; return [x, y, Math.max(HA(x, y), -1.62) + 0.03]; };
      for (let r = 0; r < NR; r++) {
        const a = rowPt(B[i], r), b = rowPt(B[i + 1], r), c = rowPt(B[i + 1], r + 1), d = rowPt(B[i], r + 1);
        const ym = (a[1] + c[1]) / 2, ys = (B[i][2] + B[i + 1][2]) / 2, dw = ym - ys;   // > 0 on land
        const k = Math.max(0, Math.min(1, (dw + 0.4) / wet));
        sq(S.pebble, a, b, c, d, [sandWet[0] + (sand[0] - sandWet[0]) * k, sandWet[1] + (sand[1] - sandWet[1]) * k, sandWet[2] + (sand[2] - sandWet[2]) * k], UP, 0.75);
        if (dw > 0.2) walkQuad(a, b, c, d);
      }
    }
    // fine shingle gathered along the waterline and in drifts: small flattened stones, wet-dark near the water
    for (let i = 0; i < B.length; i++) {
      const [x0, , ys] = B[i];
      for (let k = 0; k < 9; k++) {
        const x = x0 + (rnd() - 0.5) * 1.25, y = ys + 0.9 - rnd() * 1.6, z = Math.max(HA(x, y), -1.6) + 0.02, r = 0.035 + rnd() * 0.05;
        const wetK = y < ys + 0.2 ? 0.62 : 0.85;
        addSphere(CA.B.stone, x, y, z, r * (1 + rnd() * 0.5), r, r * 0.45, 5, 3, mul(rnd() < 0.5 ? C.stoneWarm : C.stoneDark, wetK + rnd() * 0.2));
      }
    }
    CA.pts.push(...B.filter((_, k) => k % 4 === 0).map(([x, yt, ys]) => [x, (yt + ys) / 2, 1.0]));
    // the sun deck on the point below the chalet: teak on piles, three loungers, two square canvas parasols, a ladder
    {
      const dk = CV.deck, [dcx, dcy] = dk.center, [hu, hv] = dk.half, f = new Frame2D(dcx, dcy, 0, dk.yaw), DZ = -0.4, v1 = hv + (dk.out ?? 1.2);
      f.box(S.teak, -hu, -hv, DZ - 0.14, hu, v1, DZ, C.teak, 1.2);
      f.box(S.teak, -hu + 0.4, -hv - 0.55, DZ - 0.28, hu - 0.4, -hv, DZ - 0.16, C.teak, 1.2);   // step up from the sand
      walkQuad(f.pt(-hu, -hv, DZ), f.pt(hu, -hv, DZ), f.pt(hu, v1, DZ), f.pt(-hu, v1, DZ));
      walkQuad(f.pt(-hu + 0.4, -hv - 0.55, DZ - 0.16), f.pt(hu - 0.4, -hv - 0.55, DZ - 0.16), f.pt(hu - 0.4, -hv, DZ - 0.16), f.pt(-hu + 0.4, -hv, DZ - 0.16));
      for (let u = -hu + 0.2; u <= hu - 0.1; u += 0.9) for (const v of [-hv + 0.2, 0.3, v1 - 0.2]) addBeam(CA.B.plain, f.pt(u, v, -1.95), f.pt(u, v, DZ - 0.14), 0.07, C.teakDark, 5);
      for (let v = -hv + 0.15; v < v1; v += 0.155) f.box(CA.B.plain, -hu + 0.01, v, DZ + 0.001, hu - 0.01, v + 0.012, DZ + 0.004, mul(C.teakDark, 0.6), 2);
      obstLoop([f.pt(-hu, -hv), f.pt(-hu, v1), f.pt(hu, v1), f.pt(hu, -hv)].map((p) => [p[0], p[1]]), DZ - 0.6, DZ + 0.6, false);
      // loungers: a teak frame with a raised back and a linen cushion, facing the water (+v)
      const nL = dk.loungers ?? 3;
      for (let k = 0; k < nL; k++) {
        const u = -hu + 0.75 + (k * (2 * hu - 1.5)) / Math.max(1, nL - 1), lf = new Frame2D(...f.pt(u, 0.2).slice(0, 2), 0, dk.yaw + Math.PI), P = CA.B.plain;   // backrest landward, feet to the water
        lf.box(P, -0.33, -0.95, DZ + 0.25, 0.33, 0.6, DZ + 0.32, C.teak, 2);
        for (const [uu, vv] of [[-0.28, -0.9], [0.28, -0.9], [-0.28, 0.55], [0.28, 0.55]]) lf.box(P, uu - 0.03, vv - 0.03, DZ, uu + 0.03, vv + 0.03, DZ + 0.25, C.teakDark, 2);
        lf.box(P, -0.3, -0.92, DZ + 0.32, 0.3, 0.3, DZ + 0.4, k === 1 ? C.peacock : C.linen, 2);
        const back = (vv, zz) => lf.pt(0, vv, zz);
        sq(P, lf.pt(-0.3, 0.3, DZ + 0.36), lf.pt(0.3, 0.3, DZ + 0.36), lf.pt(0.3, 0.86, DZ + 0.86), lf.pt(-0.3, 0.86, DZ + 0.86), k === 1 ? C.peacock : C.linen, [-lf.s * -0.7, lf.c * -0.7, 0.7], 2);
        void back;
        lf.box(P, -0.36, -0.2, DZ + 0.32, -0.3, 0.6, DZ + 0.45, C.teakDark, 2);
        obstRot(...lf.pt(0, -0.15).slice(0, 2), 0.36, 0.95, dk.yaw + Math.PI, DZ - 0.2, DZ + 0.6);
        // a folded towel and a book on some
        if (k !== 1) lf.box(P, -0.18, -0.7, DZ + 0.4, 0.18, -0.45, DZ + 0.46, k ? C.vintage : cr('#e8d7b8'), 2);
      }
      // square canvas parasols (flat-topped, four-sided) on teak poles in weighted stone bases
      const nP = dk.parasols ?? 2;
      for (let k = 0; k < nP; k++) {
        const u = -hu + 1.2 + (k * (2 * hu - 2.4)) / Math.max(1, nP - 1), base = f.pt(u, 0.95, DZ);
        lathe(CA.B.stone, base[0], base[1], DZ, [[0.24, 0], [0.24, 0.12], [0.16, 0.16], [0.05, 0.18]], 10, C.stoneWarm);
        addBeam(CA.B.plain, [base[0], base[1], DZ + 0.1], [base[0], base[1], DZ + 2.35], 0.03, C.teak, 6);
        const top = DZ + 2.4, hs2 = 1.15, lip = 0.32;
        const corner = (cu, cv, zz) => f.pt(u + cu, 0.95 + cv, zz);
        const cols = [C.linen, cr('#e9dfcc')];
        for (let q = 0; q < 4; q++) {
          const s0 = [[-1, -1], [1, -1], [1, 1], [-1, 1]][q], s1 = [[-1, -1], [1, -1], [1, 1], [-1, 1]][(q + 1) % 4];
          const apex = [base[0], base[1], top + 0.06];
          const p0 = corner(s0[0] * hs2, s0[1] * hs2, top - lip), p1 = corner(s1[0] * hs2, s1[1] * hs2, top - lip);
          const nn = faceNormal(apex, p0, p1);
          tri(CA.B.cloth, apex, p0, p1, nn[2] < 0 ? mul(nn, -1) : nn, cols[q % 2]);
          // valance
          quad(CA.B.cloth, p0, p1, [p1[0], p1[1], p1[2] - 0.18], [p0[0], p0[1], p0[2] - 0.18], mul(cols[q % 2], 0.95), [(p0[0] + p1[0]) / 2 - base[0], (p0[1] + p1[1]) / 2 - base[1], 0], [[1, 0], [1, 0], [1, 1], [1, 1]]);
          addBeam(CA.B.plain, [base[0], base[1], top - 0.45], [p0[0], p0[1], p0[2] - 0.02], 0.012, C.teak, 4);
        }
        obstCircle(base[0], base[1], 0.15, DZ - 0.2, DZ + 2, 6);
      }
      // a ladder into the water at the deck's front, a potted olive and a lantern post
      { const p0 = f.pt(hu - 0.6, v1, 0); for (const du of [-0.22, 0.22]) { const q = f.pt(hu - 0.6 + du, v1 + 0.05, 0); tube(CA.B.plain, [[q[0], q[1], -1.7], [q[0], q[1], DZ + 0.02], [...f.pt(hu - 0.6 + du, v1 - 0.15, DZ + 0.7).slice(0, 2), DZ + 0.7], [...f.pt(hu - 0.6 + du, v1 - 0.35, DZ + 0.62).slice(0, 2), DZ + 0.02]], 0.022, 6, C.steel || cr('#b4b8ba')); }
        for (let r = 0; r < 4; r++) addBeam(CA.B.plain, f.pt(hu - 0.82, v1 + 0.06, -1.55 + r * 0.32), f.pt(hu - 0.38, v1 + 0.06, -1.55 + r * 0.32), 0.016, cr('#b4b8ba'), 4); void p0; }
      { const p = f.pt(-hu + 0.45, -hv + 0.45, 0); pot(CA, p[0], p[1], DZ, 0.32, 0.55, 'lemon'); }
      { const p = f.pt(hu - 0.3, -hv + 0.3, 0); lampStandard(CA, p[0], p[1], DZ, dk.yaw, 1, 2.4); lightAt([p[0], p[1], DZ + 2.3], 0xffcf8a, 10, 3.6, 0, 0.45); obstCircle(p[0], p[1], 0.2, DZ - 0.2, DZ + 2, 6); }
      CA.pts.push([dcx, dcy, 1.0]);
    }
    // beached rowing boats, bleached driftwood, reeds at the cove's ends, the beach's name board
    for (const [x, y, yaw] of CV.boats || []) CA.boats.push({ kind: 'row', x, y, z: HA(x, y) + 0.36, yaw, ph: 0, beached: true });
    for (const [x, y, yaw, len] of CV.driftwood || []) {
      const c = Math.cos(yaw), s = Math.sin(yaw), z = HA(x, y) + 0.1, pts = [];
      for (let k = 0; k <= 6; k++) { const t = k / 6 - 0.5; pts.push([x + c * len * t, y + s * len * t, z + Math.sin(k * 1.3) * 0.03]); }
      tube(CA.B.plain, pts, 0.11, 6, cr('#b9b0a2'));
      tube(CA.B.plain, [pts[4], [pts[4][0] - s * 0.5 + c * 0.2, pts[4][1] + c * 0.5 + s * 0.2, z + 0.12]], 0.05, 5, cr('#a89f90'));
      tube(CA.B.plain, [pts[1], [pts[1][0] + s * 0.35, pts[1][1] - c * 0.35, z + 0.05]], 0.04, 5, cr('#a89f90'));
      obstRot(x, y, len / 2, 0.15, yaw, z - 0.3, z + 0.3);
    }
    for (const [x, y] of CV.reeds || []) reeds(CA, x, y, HA(x, y) - 0.05, 26, 1.35);
    for (const t of CV.trees || []) plantAt(CA, t.species, t.at[0], t.at[1], t.scale ?? 1.0);
    { const [x, yt] = B[2]; postSign(CA, x, yt - 0.9, HA(x, yt - 0.9), Math.PI, 7, 1.6, 0.8, C.teak); }
  }

  // ---- 2b.5 LAKESIDE MARKET SQUARE (around lake-city market.js) ------------------------------------------------------
  const MK = town.market;
  if (MK?.rect) {
    // close to the hero view: a short reach, so the detail stays hidden from the hero bungalow's terrace
    const MA = mkArea('market', 26, 31); MA.roomId = MK.id;
    const [mx0, my0, mx1, my1] = MK.rect, b = MK.band ?? 0.55, z = (x, y) => LH(x, y) + 0.035;
    MA.pts.push([(mx0 + mx1) / 2, (my0 + my1) / 2, 1.5], [mx0, my1, 1.5], [mx1, my1, 1.5], [mx0, my0, 1.5], [mx1, my0, 1.5]);
    // a limestone frame round the court (north, west and east; the promenade closes the south)
    for (const [a, c] of [[[mx0 - b, my1], [mx1 + b, my1 + b]], [[mx0 - b, my0], [mx0, my1]], [[mx1, my0], [mx1 + b, my1]]]) {
      sq(S.stone, [a[0], a[1], z(a[0], a[1])], [c[0], a[1], z(c[0], a[1])], [c[0], c[1], z(c[0], c[1])], [a[0], c[1], z(a[0], c[1])], C.stoneWarm, UP, 1.6);
    }
    // long stone troughs of lavender, marigold and trailing ivy along the north side
    for (const [x0, y, x1] of MK.troughs || []) {
      const zz = LH((x0 + x1) / 2, y);
      new Frame2D(0, 0, 0, 0).box(MA.B.stone, x0, y - 0.32, zz - 0.05, x1, y + 0.32, zz + 0.5, C.stone, 1.6);
      new Frame2D(0, 0, 0, 0).box(MA.B.stone, x0 - 0.04, y - 0.36, zz + 0.5, x1 + 0.04, y + 0.36, zz + 0.56, C.stoneWarm, 1.6);
      new Frame2D(0, 0, 0, 0).box(MA.B.plain, x0 + 0.06, y - 0.26, zz + 0.5, x1 - 0.06, y + 0.26, zz + 0.53, mul(C.soil, 0.8), 2);
      for (let x = x0 + 0.35; x < x1 - 0.2; x += 0.55) {
        const lav = Math.floor((x - x0) / 1.1) % 2 === 0;
        if (lav) lavender(MA, x, y, zz + 0.52, 0.28, 20);
        else { cushion(MA.B.leaf, x, y, zz + 0.52, 0.3, 0.26, 0.3, 40, [C.leaf, C.leafDark, C.leafLight]); posy(MA.B.leaf, MA.B.card, x, y, zz + 0.76, C.marigold, 1.2); posy(MA.B.leaf, MA.B.card, x + 0.12, y - 0.1, zz + 0.72, cr('#e36a14'), 1.0); }
        addCrossedCard(MA.B.card, x, y - 0.33, zz + 0.52, 0.2, 0.36, rnd() * 0.4, C.leafDark, 0.2, true);
      }
      obstRot((x0 + x1) / 2, y, (x1 - x0) / 2, 0.36, 0, zz - 0.2, zz + 0.6);
    }
    for (const [x, y] of MK.lemons || []) { pot(MA, x, y, LH(x, y), 0.32, 0.55, 'lemon'); obstCircle(x, y, 0.36, LH(x, y) - 0.2, LH(x, y) + 1.0, 6); }
    for (const [x, y] of MK.lamps || []) { const zz = LH(x, y); lampStandard(MA, x, y, zz, 0, 2, 3.3); obstCircle(x, y, 0.2, zz - 0.2, zz + 2, 6); lightAt([x, y, zz + 3.2], 0xffcf8a, 12, 4.6, 0, 0.45); }
    for (const [x, y, side] of MK.benches || []) {
      const b2 = bench(MA, x, y, LH(x, y), side === 'E' ? 0 : Math.PI, 1.6);
      seats.push({ ...b2, id: `town-market-bench-${side}`, label: 'Market bench', area: MA });
    }
  }

  // ---- plants planted by the shared forest ----------------------------------------------------------------------------
  const plants = areas.flatMap((A) => A.plants || []);
  plants.push(...dreamTown);
  for (const t of bo.trees || []) {
    const p = Q(t.at[0], t.at[1]);
    plants.push({ species: t.species, x: +p[0].toFixed(2), y: +p[1].toFixed(2), scale: t.species === 'tree_shade' ? 0.95 : t.species === 'italian_cypress' ? 0.9 : 1.1, curated: true });
  }
  // the plane tree's trunk and the cypresses are solid
  for (const t of bo.trees || []) { const p = Q(t.at[0], t.at[1]); obstCircle(p[0], p[1], t.species === 'tree_shade' ? 0.35 : 0.3, GZ - 0.2, FZ + 2, 6); }
  for (const pl of PA.plants || []) obstCircle(pl.x, pl.y, 0.28, PZ - 0.3, PZ + 2, 6);

  // =====================================================================================================================
  // 3. INSTANCED PIECES (baluster, bistro chair and table, pedal and rowing boats)
  // =====================================================================================================================
  const balB = makeBucket();
  lathe(balB, 0, 0, 0, [[0.07, 0], [0.07, 0.05], [0.05, 0.08], [0.075, 0.2], [0.085, 0.3], [0.06, 0.4], [0.035, 0.48], [0.05, 0.53], [0.05, 0.57], [0.065, 0.6], [0.065, 0.64]], 6, C.stone);
  const chairB = makeBucket();
  {
    const f = new Frame2D(0, 0, 0, 0);   // local v forward (cast convention yaw 0 faces +y)
    const g = C.sage;
    for (const [u, v] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) addBeam(chairB, [u, v, 0], [u * 0.95, v * 0.95, 0.45], 0.012, C.ironGreen, 4);
    lathe(chairB, 0, 0, 0.44, [[0.22, 0], [0.23, 0.025], [0.0, 0.03]], 12, C.teak);
    for (const u of [-0.17, 0.17]) addBeam(chairB, [u, -0.19, 0.45], [u * 1.05, -0.24, 0.85], 0.012, C.ironGreen, 4);
    for (let k = 0; k < 3; k++) f.box(chairB, -0.18, -0.245 + 0.002 * k, 0.6 + k * 0.08, 0.18, -0.225 + 0.002 * k, 0.65 + k * 0.08, g, 2);
  }
  const tableB = makeBucket();
  lathe(tableB, 0, 0, 0, [[0.26, 0], [0.22, 0.04], [0.04, 0.08], [0.03, 0.7], [0.12, 0.72], [0.33, 0.728], [0.3, 0.73]], 14, C.ironGreen);
  lathe(tableB, 0, 0, 0.728, [[0.0, 0], [0.34, 0], [0.37, 0.006], [0.375, 0.03], [0.36, 0.036], [0.0, 0.037]], 18, C.marble);
  // pedal boat: a broad white hull with a blue sheer stripe, two seats, a sun canopy on four posts
  const hull = (bk, L, Wd, Hd, col, inner, stripe, sheer = 0.12) => {
    const NS = 12, NM = 8, secs = [];
    for (let i = 0; i <= NS; i++) {
      const x = -L / 2 + (L * i) / NS, t = (2 * x) / L;
      const hw = (Wd / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.4)), 0.55) + 0.02;
      const dep = Hd * (0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - t * t)));
      const zt = sheer * t * t + (t > 0 ? sheer * 0.6 * t * t : 0);
      const ring = [];
      for (let j = 0; j <= NM; j++) {
        const q = -1 + (2 * j) / NM, a = (q * Math.PI) / 2;
        ring.push([x, hw * Math.sin(a), zt - dep * Math.cos(a) * Math.cos(a) * 0.95 - dep * 0.05 * Math.cos(a)]);
      }
      secs.push({ ring, zt, hw });
    }
    for (let i = 0; i < NS; i++) {
      for (let j = 0; j < NM; j++) {
        const a = secs[i].ring[j], b = secs[i + 1].ring[j], c = secs[i + 1].ring[j + 1], d = secs[i].ring[j + 1];
        const zmid = (a[2] + d[2]) / 2 - secs[i].zt;
        const colO = zmid > -0.08 && stripe ? stripe : col;
        const n = faceNormal(a, b, c), nOut = [0, a[1] + d[1], -0.3];
        quad(bk, a, b, c, d, colO, n[1] * nOut[1] + n[2] * nOut[2] >= 0 ? n : mul(n, -1));
        const off = (p) => [p[0], p[1] * 0.9, p[2] + 0.03];
        quad(bk, off(a), off(b), off(c), off(d), inner, [0, -(a[1] + d[1]), 0.5]);
      }
    }
    // gunwale
    for (const side of [0, NM]) tube(bk, secs.map((s2) => [s2.ring[side][0], s2.ring[side][1], s2.ring[side][2] + 0.015]), 0.025, 4, mul(col, 0.95));
    return secs;
  };
  const pedalB = makeBucket();
  {
    hull(pedalB, 3.0, 1.55, 0.42, C.boatWhite, cr('#e8e6df'), C.boatBlue, 0.08);
    const fbx = (x0, y0, z0, x1, y1, z1, col) => addRotBox(pedalB, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, 0, col, 2);
    fbx(-1.1, -0.66, -0.08, 1.15, 0.66, -0.04, cr('#dcdad3'));
    // moulded bench (white base, blue cushion with a rolled front edge) and a back cushion under a round top roll
    fbx(-0.55, -0.6, -0.04, -0.17, 0.6, 0.14, C.boatWhite);
    fbx(-0.53, -0.57, 0.14, -0.19, 0.57, 0.23, C.boatBlue);
    tube(pedalB, [[-0.19, -0.57, 0.185], [-0.19, 0.57, 0.185]], 0.045, 6, mul(C.boatBlue, 0.92));
    fbx(-0.63, -0.6, 0.14, -0.55, 0.6, 0.56, C.boatWhite);
    fbx(-0.55, -0.55, 0.25, -0.48, 0.55, 0.55, C.boatBlue);
    tube(pedalB, [[-0.59, -0.6, 0.58], [-0.59, 0.6, 0.58]], 0.05, 6, C.boatWhite);
    // the pedal console: a rounded moulded housing with a small wheel
    lathe(pedalB, 0.36, 0, -0.04, [[0.3, 0], [0.3, 0.1], [0.25, 0.2], [0.12, 0.26], [0, 0.27]], 10, cr('#9aa3a8'));
    tube(pedalB, Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * Math.PI * 2; return [0.16 - Math.sin(a) * 0.02, Math.cos(a) * 0.11, 0.44 + Math.sin(a) * 0.1]; }), 0.012, 4, cr('#2b3135'));
    addBeam(pedalB, [0.3, 0, 0.2], [0.16, 0, 0.44], 0.014, cr('#2b3135'), 4);
    for (const [x, y] of [[-0.7, -0.62], [-0.7, 0.62], [0.55, -0.62], [0.55, 0.62]]) addBeam(pedalB, [x, y, 0.0], [x, y * 0.96, 1.25], 0.018, cr('#c9ccce'), 4);
    for (let k = 0; k < 6; k++) {
      const y0 = -0.72 + (k * 1.44) / 6, y1 = y0 + 1.44 / 6, c = k % 2 ? C.boatWhite : C.peacock;
      quad(pedalB, [-0.85, y0, 1.25 + Math.cos((y0 / 0.72) * 1.3) * 0.1], [0.7, y0, 1.25 + Math.cos((y0 / 0.72) * 1.3) * 0.1], [0.7, y1, 1.25 + Math.cos((y1 / 0.72) * 1.3) * 0.1], [-0.85, y1, 1.25 + Math.cos((y1 / 0.72) * 1.3) * 0.1], c, UP);
      quad(pedalB, [-0.85, y0, 1.245 + Math.cos((y0 / 0.72) * 1.3) * 0.1], [0.7, y0, 1.245 + Math.cos((y0 / 0.72) * 1.3) * 0.1], [0.7, y1, 1.245 + Math.cos((y1 / 0.72) * 1.3) * 0.1], [-0.85, y1, 1.245 + Math.cos((y1 / 0.72) * 1.3) * 0.1], mul(c, 0.8), DOWN);
    }
    lathe(pedalB, -1.35, 0, -0.05, [[0.3, 0], [0.3, 0.2], [0.0, 0.2]], 10, cr('#b9c0c4'));
  }
  const rowB = makeBucket();
  {
    hull(rowB, 3.6, 1.15, 0.38, C.hull, cr('#c8a77c'), cr('#1f4f6a'), 0.16);
    for (const x of [-0.9, 0.1, 1.0]) addRotBox(rowB, x, 0, -0.02, 0.24, 1.0 - Math.abs(x) * 0.25, 0.04, 0, C.oak, 2);
    for (const s of [-1, 1]) addBeam(rowB, [0.15, s * 0.5, 0.05], [-1.2, s * 0.62, 0.02], 0.022, C.oak, 5);
  }

  // =====================================================================================================================
  // 4. MESHES
  // =====================================================================================================================
  const geometries = [], materials = [], textures = [], staticMeshes = [];
  const own = (m) => { materials.push(m); return m; };
  const plain = (params) => own(new THREE.MeshStandardMaterial({ vertexColors: true, ...params }));
  const findMesh = (grp, name) => (grp?.children || []).find((o) => o.name === name && o.isMesh && o.material?.isMeshStandardMaterial && o.visible) || null;
  const neutral = (kind, rough, ns, name) => {
    const t = getNeutralTex(viewer, kind);
    const m = plain({ map: t?.map || null, normalMap: t?.normalMap || null, roughnessMap: t?.roughnessMap || null, normalScale: new THREE.Vector2(ns, ns), roughness: rough, envMapIntensity: 0.9 });
    m.name = name;
    return m;
  };
  const stoneMemo = new Map();
  const heritageStone = (getter, ns, name) => {
    if (stoneMemo.has(name)) return stoneMemo.get(name);
    const t = getter();   // cached and shared by the engine: never disposed here
    const m = plain({ map: t?.map || null, normalMap: t?.normalMap || null, roughnessMap: t?.roughnessMap || null, normalScale: new THREE.Vector2(ns, ns), roughness: t ? 1 : 0.62, envMapIntensity: 0.85 });
    m.name = name; stoneMemo.set(name, m);
    return m;
  };
  const shellSrc = {
    ww: [findMesh(lc?.districts?.group, 'vlc-dist-whitewash'), () => neutral('render', 0.84, 0.45, 'dream-town-whitewash')],
    stone: [findMesh(lc?.districts?.group, 'vlc-dist-limestone'), () => neutral('stone', 0.68, 0.65, 'dream-town-limestone')],
    rustic: [findMesh(lc?.districts?.group, 'vlc-dist-dryStone'), () => neutral('stoneclad', 0.86, 1.0, 'dream-town-drystone')],
    roof: [findMesh(lc?.villas?.group, 'vlc-villas-roofClay'), () => neutral('tile', 0.68, 0.85, 'dream-town-clay')],
    flag: [findMesh(lc?.paths?.group, 'vlc-paths-flagstone'), () => neutral('paver', 0.68, 0.7, 'dream-town-flagstone')],
    pebble: [findMesh(lc?.districts?.group, 'vlc-dist-pebble'), () => neutral('pebbles', 0.74, 0.8, 'dream-town-pebble')],
    teak: [findMesh(lc?.districts?.group, 'vlc-dist-teak'), () => neutral('wood', 0.56, 0.65, 'dream-town-teak')],
    // the heritage palaces' sandstone (same maps, rain sheen and snow: its draw)
    sand: [findMesh(lc?.heritage?.group, 'vlc-heritage-sandstone'), () => heritageStone(getHeritageSandstoneTex, 0.42, 'dream-town-sandstone')],
    // the kadamba's wood and crown masses: the botanical card shader alone, so the merge batches them with the hedges
    // (the villas' clipped-hedge material itself when present: same program and the same merged draw)
    kad: [findMesh(lc?.villas?.group, 'vlc-villas-hedge'), () => own(swayMaterial(lc, shared, 'dream-town-kadamba', { roughness: 0.8, translucency: 0.3, swayAmp: 0.02 }))],
  };
  const shared0 = {};
  for (const [k, bk] of Object.entries(S)) {
    if (!bk.pos.length) continue;
    const [like, mk] = shellSrc[k];
    const mat = like?.material || mk();
    const geo = buildBucketGeo(bk);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `dream-town-${k}`; mesh.castShadow = true; mesh.receiveShadow = true;
    matchBatch(mesh, like);
    geometries.push(geo); group.add(mesh); staticMeshes.push(mesh);
    shared0[k] = Boolean(like);
  }

  const lean = (geo, keepUV = false) => { if (!keepUV) geo.deleteAttribute('uv'); const m = mergeVertices(geo, 1e-5); geo.dispose(); m.computeBoundingSphere(); return m; };
  const addMesh = (bk, name, mat, parent, { shadow = true, slim = false } = {}) => {
    if (!bk.pos.length) return null;
    const geo = slim ? lean(buildBucketGeo(bk), slim === 'uv') : buildBucketGeo(bk);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = true;
    geometries.push(geo); parent.add(mesh);
    return mesh;
  };
  const stoneDetailMat = shellSrc.stone[0]?.material || neutral('stone', 0.68, 0.65, 'dream-town-limestone-detail');
  const dPlainMat = plain({ roughness: 0.55 });
  dPlainMat.name = 'dream-town-detail';
  const glowMat = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0 }));
  glowMat.name = 'dream-town-glow';
  chainCompile(glowMat, 'dream-town-glow', (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTownSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTownSkin = uv.x;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTownSkin;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.045, 0.05), vTownSkin);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;');
  });
  const clothMat = plain({ roughness: 0.82, side: THREE.DoubleSide });
  clothMat.name = 'dream-town-canvas';
  if (shared) patchWindCloth(clothMat, shared, { amp: 0.04, freq: 3.6, pinMode: 'uvx' });
  const leafMat = own(swayMaterial(lc, shared, 'dream-town-leaves', { roughness: 0.78, translucency: 0.36, swayAmp: 0.045, droopWeight: 0 }));
  leafMat.side = THREE.DoubleSide;
  chainCompile(leafMat, 'dream-town-leaf-n', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\n  vec3 normal = normalize( vNormal );\n  vec3 nonPerturbedNormal = normal;');
  });
  const spray = sprayMaterial(lc, shared);
  materials.push(...spray.owned.filter((m) => m.isMaterial));
  for (const t of spray.owned) if (t.isTexture) textures.push(t);
  const signTex = makeSignAtlas();
  if (signTex) textures.push(signTex);
  const signMat = plain({ map: signTex, roughness: 0.55 });
  signMat.name = 'dream-town-signs';
  const furnMat = plain({ roughness: 0.55 });
  furnMat.name = 'dream-town-furniture';

  // fountain water: the palaces' shader (same source, so the same program)
  const uTime = { value: 0 };
  const waterU = {
    uTime, uDayLift: { value: 1 }, uWarmGlow: { value: 0.14 },
    uWindDir: shared?.uWindDir || { value: new THREE.Vector2(0.84, 0.54) },
    uWindStrength: shared?.uWindStrength || { value: 1 },
    uSunDir: shared?.uSunDir || { value: new THREE.Vector3(0.4, 0.6, 0.5).normalize() },
    uSunCol: shared?.uSunCol || { value: new THREE.Color('#fff1d6') },
    uCitySnow: shared?.uCitySnow || { value: 0 },
  };
  const waterMat = own(new THREE.ShaderMaterial({
    uniforms: waterU,
    vertexShader: /* glsl */`
attribute vec2 aKP;
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform float uCitySnow;
varying vec2 vUv;
varying vec2 vKP;
void main() {
  vUv = uv; vKP = aKP;
  vec3 p = position;
  if (aKP.x < 0.5) {
    float s = uv.y;
    float fluid = 1.0 - smoothstep(0.45, 0.85, uCitySnow);
    p.x += sin(uTime * 12.0 - s * 15.0 + aKP.y * 40.0) * 0.006 * s * fluid;
    p.z += cos(uTime * 10.0 - s * 13.0 + aKP.y * 31.0) * 0.006 * s * fluid;
    // a falling stream is carried downwind in proportion to the square of its fall, in slow breaths
    vec2 wd = normalize(uWindDir + vec2(1e-4));
    float breath = 0.6 + 0.4 * sin(uTime * 0.7 + position.x * 0.9 + position.z * 0.7);
    p.xz += wd * (0.04 * uWindStrength * breath * s * s * fluid);
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */`
uniform float uTime;
uniform float uDayLift;
uniform float uWarmGlow;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uCitySnow;
varying vec2 vUv;
varying vec2 vKP;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float spd = 1.0 - smoothstep(0.42, 0.86, uCitySnow) * 0.97;
  float t = uTime * spd;
  float alpha;
  float white;
  if (vKP.x < 0.5) {
    float s = vUv.y;
    float across = abs(vUv.x - 0.5) * 2.0;
    float flow = s * (4.0 + 3.0 * s) - t * (4.6 + 2.4 * s) + vKP.y * 17.0;
    float n = n2(vec2(vUv.x * 4.0 + vKP.y * 9.0, flow * 2.4)) * 0.6 + n2(vec2(vUv.x * 9.0, flow * 6.0)) * 0.4;
    float core = 1.0 - smoothstep(0.35, 1.0, across + (n - 0.5) * 0.5 * s);
    alpha = core * mix(0.86, 0.36 + 0.6 * n, smoothstep(0.15, 0.9, s)) * smoothstep(0.0, 0.05, s);
    white = 0.45 + 0.55 * n;
  } else if (vKP.x < 1.5) {
    float r = length(vUv - 0.5) * 2.0;
    float rip = 0.5 + 0.5 * sin(r * 26.0 - t * 3.2 + vKP.y * 6.0);
    float sh = n2(vUv * 14.0 + vec2(t * 0.35, -t * 0.27));
    white = 0.12 + 0.3 * rip * sh + 0.5 * smoothstep(0.86, 1.0, r);
    alpha = 0.5 + 0.2 * rip;
  } else {
    float r = length(vUv - 0.5) * 2.0;
    float ph = fract(t * 0.85 + vKP.y);
    float ring = smoothstep(0.16, 0.0, abs(r - ph * 0.95)) + 0.6 * smoothstep(0.12, 0.0, abs(r - fract(ph + 0.5) * 0.95));
    alpha = ring * (1.0 - ph * 0.7) * 0.6 * (1.0 - smoothstep(0.85, 1.0, r)) + 0.5 * (1.0 - smoothstep(0.0, 0.3, r));
    white = 0.9;
  }
  if (alpha < 0.02) discard;
  vec3 tint = mix(vec3(0.34, 0.60, 0.66), vec3(0.90, 0.95, 0.97), white);
  vec3 dayLit = tint * (0.42 + 0.62 * max(0.12, uSunDir.y + 0.25)) + uSunCol * white * 0.22;
  vec3 nightLit = tint * vec3(0.05, 0.075, 0.11) + vec3(1.15, 0.74, 0.30) * (0.10 + 0.5 * white) * uWarmGlow;
  vec3 col = mix(nightLit, dayLit + vec3(1.15, 0.74, 0.30) * 0.05 * uWarmGlow, uDayLift);
  gl_FragColor = vec4(min(col, vec3(1.2)), clamp(alpha, 0.0, 0.9));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  }));

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3(1, 1, 1), Yax = new THREE.Vector3(0, 1, 0);
  const instanced = (bk, list, mat, name, parent, shadow, dynamic = false) => {
    if (!list.length || !bk.pos.length) return null;
    const geo = lean(buildBucketGeo(bk));
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    if (dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    list.forEach(([p, a], i) => { m4.compose(v4.copy(s2t(p[0], p[1], p[2])), q4.setFromAxisAngle(Yax, a), s4); mesh.setMatrixAt(i, m4); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = true;
    geometries.push(geo); parent.add(mesh);
    return mesh;
  };

  for (const A of areas) {
    const B = A.B, tag = `dream-town-${A.name}`;
    addMesh(B.plain, `${tag}-detail`, dPlainMat, A.detail, { shadow: true, slim: true });
    // the grove's and the meadow park's carved stone is sandstone (mouldings, kerbs, voussoirs): the heritage maps
    addMesh(B.stone, `${tag}-stone`, A.name === 'grove' || A.name === 'woodland' ? (shellSrc.sand[0]?.material || heritageStone(getHeritageSandstoneTex, 0.42, 'dream-town-sandstone')) : stoneDetailMat, A.detail, { shadow: true, slim: 'uv' });
    for (let i = 0; i < B.glow.uv.length; i += 2) { B.glow.uv[i] = 0; B.glow.uv[i + 1] = 0; }
    for (let i = 0; i < B.skin.uv.length; i += 2) { B.skin.uv[i] = 1; B.skin.uv[i + 1] = 0; }
    for (const k of ['pos', 'nor', 'uv', 'col']) for (const x of B.skin[k]) B.glow[k].push(x);
    addMesh(B.glow, `${tag}-glow`, glowMat, A.detail, { shadow: false, slim: 'uv' });
    // the Thun pergola's wisteria roof casts the walk's dappled shade (shadow pass only; no extra main-pass draw)
    addMesh(B.leaf, `${tag}-leaves`, leafMat, A.detail, { shadow: A.name === 'thun', slim: 'uv' });
    const cards = addMesh(B.card, `${tag}-sprays`, spray.material, A.detail, { shadow: false, slim: 'uv' });
    if (cards && spray.like) { cards.layers.mask = spray.like.layers.mask; cards.renderOrder = spray.like.renderOrder; }
    addMesh(B.cloth, `${tag}-canvas`, clothMat, A.detail, { shadow: true, slim: 'uv' });
    addMesh(B.sign, `${tag}-signs`, signMat, A.detail, { shadow: false, slim: 'uv' });
    if (A.W.pos.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(A.W.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(A.W.uv, 2));
      geo.setAttribute('aKP', new THREE.Float32BufferAttribute(A.W.kp, 2));
      geo.computeBoundingSphere();
      const wm = new THREE.Mesh(geo, waterMat);
      wm.name = `${tag}-fountain-water`; wm.renderOrder = 3;
      geometries.push(geo); A.detail.add(wm);
    }
    A.balusters = instanced(balB, A.inst.baluster, furnMat, `${tag}-balusters`, A.detail, true);
    instanced(chairB, A.inst.chair, furnMat, `${tag}-chairs`, A.detail, true);
    instanced(tableB, A.inst.table, furnMat, `${tag}-tables`, A.detail, true);
    const pedals = A.boats.filter((b) => b.kind === 'pedal'), rows = A.boats.filter((b) => b.kind === 'row');
    A.pedalMesh = instanced(pedalB, pedals.map((b) => [[b.x, b.y, b.z], b.yaw]), furnMat, `${tag}-pedal-boats`, A.detail, true, true);
    A.rowMesh = instanced(rowB, rows.map((b) => [[b.x, b.y, b.z], b.yaw]), furnMat, `${tag}-row-boats`, A.detail, true, true);
    A.pedals = pedals; A.rows = rows;
    A.afloat = A.boats.some((b) => !b.beached);
  }

  // ---- seats for the player -------------------------------------------------------------------------------------------
  const interactables = [];
  for (const s of seats) {
    const fx = -Math.sin(s.yaw), fy = Math.cos(s.yaw);
    const sp = s2t(s.x, s.y, s.z + 0.005), stand = s2t(s.x + fx * 0.6, s.y + fy * 0.6, s.z);
    const isChair = s.id.startsWith('town-cafe');
    const seat = { id: s.id, label: s.label, position: sp, pos: sp, standPos: stand, floor: 0, seatH: isChair ? 0.46 : 0.44, seatTop: isChair ? 0.46 : 0.44, yaw: s.yaw, style: isChair ? 'chair' : 'bench', roomId: s.area.roomId || (s.area === PA ? prom.id : bo.id), outdoor: true, indoorView: false };
    interactables.push({ id: `${s.id}-sit`, pos: [s.x, s.y, s.z], radius: 1.5, label: isChair ? 'Sit at the café table' : `Sit on the ${s.label.toLowerCase()}`, enabled: () => !lc?.seated && typeof lc?.sitOnSeat === 'function' && Boolean(s.area.detail.visible), onUse: () => lc?.sitOnSeat?.(seat) });
  }
  for (const [x, y, z, pr] of lampSpots) lightAt([x, y, z], 0xffcf8a, 13, 5.2, 0, pr);

  // ---- collision geometry ---------------------------------------------------------------------------------------------
  const geoOf = (arr) => { if (!arr.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); return g; };
  const walkGeometry = geoOf(walk), obstacleGeometry = geoOf(obst);

  // ---- per frame: distance cull per area (hysteresis), glow easing, boats on the swell, fountain time -----------------
  const LIGHT = { golden: 0.2, sunset: 0.6, dusk: 0.92, night: 1.0, aurora: 0.95 };
  const DAY = { day: 1.0, overcast: 1.0, golden: 0.8, sunset: 0.55, dusk: 0.2, night: 0.1, aurora: 0.1 };
  const GLOW = { day: 0.25, overcast: 0.55, golden: 1.0, sunset: 2.4, dusk: 4.2, night: 4.6, aurora: 4.4 };
  const LIFT = { day: 1.0, overcast: 0.88, golden: 0.58, sunset: 0.34, dusk: 0.08, night: 0.03, aurora: 0.05 };
  for (const A of areas) A.ptsV = A.pts.map((p) => s2t(p[0], p[1], p[2]));
  let prewarm = false, glow = 0, glowTarget = GLOW.day;
  const cullArea = (A, cam) => {
    let d = Infinity;
    if (cam) for (const p of A.ptsV) { const q = cam.position.distanceToSquared(p); if (q < d) d = q; }
    d = cam ? Math.sqrt(d) : 0;
    const want = d < (A.near ? A.farR : A.nearR);
    if (want !== A.near) A.near = want;
    const vis = prewarm || A.near;
    if (A.detail.visible === vis) return;
    A.detail.visible = vis;
    // leaving the area: give the GPU buffers back at once (three.js re-uploads them from the CPU arrays on return)
    if (!vis) A.detail.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  };
  const shade = buildContactShade(feet, { snow: shared?.uCitySnow });
  if (shade) { group.add(shade); geometries.push(shade.geometry); materials.push(shade.material); }
  const showShade = () => { if (shade) shade.visible = prewarm || areas.some((A) => A.near); };
  for (const A of areas) cullArea(A, viewer?.camera);
  showShade();
  const bob = new THREE.Euler(), bq = new THREE.Quaternion();
  const rideSwell = (mesh, list, time, amp) => {
    if (!mesh) return;
    for (let i = 0; i < list.length; i++) {
      const b = list[i], t = time + b.ph;
      if (b.beached) continue;
      bob.set(Math.sin(t * 0.83) * 0.025 * amp, b.yaw + Math.sin(t * 0.21) * 0.03, Math.sin(t * 1.07 + 1.3) * 0.035 * amp, 'YXZ');
      bq.setFromEuler(bob);
      m4.compose(v4.set(b.x, b.z + Math.sin(t * 1.3) * 0.025 * amp + 0.005, -b.y), bq, s4);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  const trisOf = (o) => (o.geometry?.attributes?.position ? (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 : 0);

  return {
    group,
    walkGeometry,
    obstacleGeometry,
    plants,
    lightDefs,
    interactables,
    anchors: { promenade: PA.clubAnchor || null, borgo: Q(0, 0, FZ) },
    detailVisible: () => Object.fromEntries(areas.map((A) => [A.name, A.detail.visible])),
    update(dt, time, state) {
      const cam = state?.camera || viewer?.camera;
      for (const A of areas) cullArea(A, cam);
      showShade();
      uTime.value = time || 0;
      if (glow !== glowTarget) {
        glow += (glowTarget - glow) * Math.min(1, (dt || 0.016) * 3);
        if (Math.abs(glow - glowTarget) < 0.01) glow = glowTarget;
        glowMat.emissiveIntensity = glow;
      }
      const amp = 1 + (state?.rain || 0) * 0.8;
      for (let i = 0; i < areas.length; i++) {
        const A = areas[i];
        if (!A.detail.visible || !A.afloat) continue;
        rideSwell(A.pedalMesh, A.pedals, time || 0, amp);
        rideSwell(A.rowMesh, A.rows, (time || 0) + 3.1, amp * 1.2);
      }
    },
    updateLighting(grade, rain, state) {
      const k = LIGHT[grade] ?? (state?.dark ? 1 : 0), kd = DAY[grade] ?? 1;
      for (let i = 0; i < lightDefs.length; i++) lightDefs[i].intensity = lightNight[i] * k + lightDay[i] * kd;
      glowTarget = (GLOW[grade] ?? (state?.dark ? 4.4 : 0.25)) + (rain || 0) * 0.6;
      waterU.uDayLift.value = LIFT[grade] ?? 1.0;
      waterU.uWarmGlow.value = state?.dark ? 0.92 : grade === 'sunset' ? 0.7 : grade === 'golden' ? 0.4 : 0.14;
    },
    setPrewarmVisible(on) {
      prewarm = Boolean(on);
      for (const A of areas) cullArea(A, viewer?.camera);
      showShade();
    },
    telemetry() {
      const out = { shellTris: staticMeshes.reduce((n, m) => n + trisOf(m), 0), sharedShell: shared0, walkTris: walk.length / 9, obstacleTris: obst.length / 9, plants: plants.length, lights: lightDefs.length, seats: seats.length, glow: Number(glow.toFixed(2)) };
      for (const A of areas) {
        let tris = 0, inst = 0, draws = 0;
        A.detail.traverse((o) => { if (!o.isMesh) return; draws++; if (o.isInstancedMesh) inst += trisOf(o) * o.count; else tris += trisOf(o); });
        out[A.name] = { visible: A.detail.visible, draws, tris, instTris: inst, balusters: A.inst.baluster.length, boats: A.boats.length };
      }
      return out;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      walkGeometry?.dispose(); obstacleGeometry?.dispose();
      group.clear();
      group.removeFromParent();
      interactables.length = 0;
      lightDefs.length = 0;
    },
  };
}
