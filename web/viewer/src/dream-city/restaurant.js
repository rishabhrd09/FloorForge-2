// Dream Lake City — Café Neel Sarovar, a peacock-blue lakeside café on the Bhojtal south promenade (see ./index.js
// for the module contract). Lime-washed hall with a blue dome, a seven-bay arcade loggia and a very large verandah over
// the water: a bougainvillea pergola, striped parasols, string lights and a stair down to a little jetty. Bhopal's
// lake promenades, Cycladic whitewash and blue shutters, and a Roman arcade, all in one calm, sober café (chai, coffee,
// fresh juices and food; no bar).
//
// Draw plan. The shell (walls, roof, dome, arcade, decks, rails) is direct children of the group, drawn with the
// districts' own whitewash / limestone / teak materials, so the city's static merge folds it into existing batches
// (no draw of its own, always resident, ~8k triangles). Everything else lives in one detail sub-group that is shown
// only within ~100 m of the café (with hysteresis); hidden, the city's GPU residency hands its buffers back. Detail is
// ten draws: plain, teak, tiles + painted signs (one atlas), wind cloth, swaying leaves, flower sprays, glow, and three
// instanced meshes (balusters, chairs, table settings). The diners and staff are Dream cast residents (./cast.js) that
// sit on these chairs; neelSeats() below is the one source of their positions.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Frame2D, addBeam, buildBucketGeo, faceNormal, makeBucket, pushTri, s2t } from '../lake-city/geo.js';
import { addCrossedCard, calibratedRgb, chainCompile, getNeutralTex, patchWindCloth } from '../lake-city/pbr.js';
import { mulberry32 } from '../util.js';
import { matchBatch, sprayMaterial, swayMaterial } from './botanical.js';

const C = {
  white: calibratedRgb('#f3f0e9'), whiteShade: calibratedRgb('#e2ddd2'), lime: calibratedRgb('#ece6da'),
  stone: calibratedRgb('#e2d9c8'), stoneWarm: calibratedRgb('#cdbfa6'), stoneDark: calibratedRgb('#9c917e'),
  vintage: calibratedRgb('#5b7c99'), monsoon: calibratedRgb('#3e5f78'), peacock: calibratedRgb('#1f6f78'), peacockDeep: calibratedRgb('#175058'),
  sky: calibratedRgb('#9cc0d8'), glass: calibratedRgb('#2e4450'), glassLit: calibratedRgb('#8ea6b0'),
  teak: calibratedRgb('#8a5c38'), deck: calibratedRgb('#b08a64'), teakDark: calibratedRgb('#5a3b24'), cane: calibratedRgb('#c9a878'), linen: calibratedRgb('#f4f0e6'),
  terracotta: calibratedRgb('#b4643c'), clay: calibratedRgb('#9a5232'), brass: calibratedRgb('#c99c3e', 1, 0.02, 0.9), iron: calibratedRgb('#26292c'),
  steel: calibratedRgb('#a9adb0'), marble: calibratedRgb('#ece8e0'), leaf: calibratedRgb('#3f6b2c'), leafDark: calibratedRgb('#2b4d22'), leafLight: calibratedRgb('#5e8a3a'),
  boug: calibratedRgb('#c42d72'), bougPink: calibratedRgb('#de5a94'), geranium: calibratedRgb('#d0352c'), jasmine: calibratedRgb('#f2efe4'),
  orange: calibratedRgb('#e5892a'), lemon: calibratedRgb('#e6c23a'), lime2: calibratedRgb('#8fb23c'), lotus: calibratedRgb('#e59ab4'),
  water: calibratedRgb('#2f5a62'), rope: calibratedRgb('#b49a6a'), red: calibratedRgb('#b8342c'), chalk: calibratedRgb('#2d3633'),
  bulb: [1.0, 0.8, 0.52], lantern: [1.0, 0.7, 0.36], pendant: [1.0, 0.86, 0.64],
};
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const ROUND_R = 0.46, CHAIR_R_ROUND = 0.68, CHAIR_R_SQUARE = 0.6, TABLE_H = 0.75, SEAT_H = 0.46;
const DETAIL_NEAR = 96, DETAIL_FAR = 110;   // detail shown inside NEAR, hidden beyond FAR (metres from the café)

/**
 * Chairs of the café in plan coordinates: { x, y, z (floor), yaw (cast convention: atan2(-fx, fy) towards the
 * table), seatH, tableZ, table, chair }. Shared by the café builder and the Dream cast (seated diners).
 */
export function neelSeats(neel) {
  if (!neel) return [];
  const f = new Frame2D(neel.center[0], neel.center[1], neel.floorZ, neel.yaw);
  const out = [];
  (neel.tables || []).forEach(([u, v, shape, bearings], ti) => {
    const r = shape === 'square' ? CHAIR_R_SQUARE : CHAIR_R_ROUND;
    bearings.forEach((deg, ci) => {
      const a = (deg * Math.PI) / 180;
      const p = f.pt(u + Math.cos(a) * r, v + Math.sin(a) * r, 0), t = f.pt(u, v, 0);
      const fx = t[0] - p[0], fy = t[1] - p[1];
      out.push({ x: p[0], y: p[1], z: p[2], yaw: Math.atan2(-fx, fy), seatH: SEAT_H, tableZ: p[2] + TABLE_H + 0.012, table: ti, chair: ci, u: u + Math.cos(a) * r, v: v + Math.sin(a) * r });
    });
  });
  return out;
}
/** Plan position / yaw of a standing staff member (spec staff entry). */
export function neelStaffSpot(neel, s) {
  const f = new Frame2D(neel.center[0], neel.center[1], neel.floorZ, neel.yaw);
  const p = f.pt(s.pos[0], s.pos[1], 0);
  const a = (s.faceDeg * Math.PI) / 180, d = f.pt(s.pos[0] + Math.cos(a), s.pos[1] + Math.sin(a), 0);
  return { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(-(d[0] - p[0]), d[1] - p[1]) };
}

// ---- small geometry helpers (plan coordinates in, scene coordinates into the bucket) --------------------------------
const pushV = (out, p, n, c, u = 0, v = 0) => {
  out.pos.push(p[0], p[2], -p[1]); out.nor.push(n[0], n[2], -n[1]); out.uv.push(u, v); out.col.push(c[0], c[1], c[2]);
};
// Revolve [[r, z], ...] around the vertical through (cx, cy, z0); climbing profiles face out, descending ones face in.
function lathe(out, cx, cy, z0, prof, segs, col) {
  const n = prof.length, nrm = [], vAt = [0];
  for (let i = 0; i < n; i++) {
    const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)];
    const dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz) || 1;
    nrm.push([dz / l, -dr / l]);
    if (i) vAt.push(vAt[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  }
  const colOf = (i) => (typeof col === 'function' ? col(i) : col);
  for (let j = 0; j < segs; j++) {
    const a0 = (j / segs) * Math.PI * 2, a1 = ((j + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    for (let i = 0; i < n - 1; i++) {
      const ra = prof[i][0], rb = prof[i + 1][0], za = z0 + prof[i][1], zb = z0 + prof[i + 1][1];
      const na = nrm[i], nb = nrm[i + 1], ca = colOf(i), cb = colOf(i + 1);
      const p00 = [cx + c0 * ra, cy + s0 * ra, za], p01 = [cx + c1 * ra, cy + s1 * ra, za];
      const p10 = [cx + c0 * rb, cy + s0 * rb, zb], p11 = [cx + c1 * rb, cy + s1 * rb, zb];
      const n00 = [c0 * na[0], s0 * na[0], na[1]], n01 = [c1 * na[0], s1 * na[0], na[1]];
      const n10 = [c0 * nb[0], s0 * nb[0], nb[1]], n11 = [c1 * nb[0], s1 * nb[0], nb[1]];
      const u0 = j / segs, u1 = (j + 1) / segs;
      if (ra > 1e-4) { pushV(out, p00, n00, ca, u0, vAt[i]); pushV(out, p01, n01, ca, u1, vAt[i]); pushV(out, p11, n11, cb, u1, vAt[i + 1]); }
      if (rb > 1e-4) { pushV(out, p00, n00, ca, u0, vAt[i]); pushV(out, p11, n11, cb, u1, vAt[i + 1]); pushV(out, p10, n10, cb, u0, vAt[i + 1]); }
    }
  }
}
// Round tube along plan points (cords, wires).
function tube(out, pts, radius, sides, col) {
  const rings = [];
  for (let i = 0; i < pts.length; i++) {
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
const sag = (a, b, k, drop) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k - 4 * drop * k * (1 - k)];

// ---- tile + sign atlas: 512 x 192 canvas. Left 192 px: a 3 x 3 azulejo repeat (tiled uvs wrap into it); the rest is
// painted once (uv.x + DECAL addresses it directly): the café's name board, the menu, two small paintings. --------------
const ATLAS_W = 384, ATLAS_H = 192, TILE_PX = 64, TILE_REP = 3, PAINT_X = 128;   // painted boards drawn at x + PAINT_X
function makeAtlas(neel) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = ATLAS_W; cv.height = ATLAS_H;
  const g = cv.getContext('2d');
  if (!g) return null;
  const rnd = mulberry32(5150);
  // azulejo: white glaze, cobalt / peacock rosette, corner quarter-rings that join into circles across tiles
  // one column of three 64 px tiles (the corner quarter-rings meet their neighbours'); the shader repeats it across
  for (let j = 0; j < 3; j++) {
    const x = 0, y = j * 64, cx = x + 32, cy = y + 32, k = 0.96 + rnd() * 0.06;
    g.save(); g.beginPath(); g.rect(x, y, 64, 64); g.clip();
    g.fillStyle = `rgb(${Math.round(244 * k)},${Math.round(240 * k)},${Math.round(230 * k)})`;
    g.fillRect(x, y, 64, 64);
    g.fillStyle = '#3e6f99';
    for (const [qx, qy] of [[x, y], [x + 64, y], [x, y + 64], [x + 64, y + 64]]) { g.beginPath(); g.arc(qx, qy, 21, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#f1ede4';
    for (const [qx, qy] of [[x, y], [x + 64, y], [x, y + 64], [x + 64, y + 64]]) { g.beginPath(); g.arc(qx, qy, 14, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#1f6f78';
    for (const [qx, qy] of [[x, y], [x + 64, y], [x, y + 64], [x + 64, y + 64]]) { g.beginPath(); g.arc(qx, qy, 7, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#24507a';
    for (let p = 0; p < 8; p++) {
      g.save(); g.translate(cx, cy); g.rotate((p * Math.PI) / 4);
      g.beginPath(); g.ellipse(0, -11, 4.6, 10, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    g.fillStyle = '#9cc0d8'; g.beginPath(); g.arc(cx, cy, 6.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1f6f78'; g.beginPath(); g.arc(cx, cy, 3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(36,80,122,0.55)'; g.lineWidth = 1.2;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.beginPath(); g.moveTo(cx + dx * 17, cy + dy * 17); g.lineTo(cx + dx * 27, cy + dy * 27); g.stroke(); }
    g.strokeStyle = 'rgba(150,140,124,0.9)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, 63, 63);
    g.restore();
  }
  g.translate(-PAINT_X, 0);
  // name board (192..512 x 0..64)
  g.fillStyle = '#1f6f78'; g.fillRect(192, 0, 320, 64);
  g.strokeStyle = '#d0aa52'; g.lineWidth = 2; g.strokeRect(197, 5, 310, 54);
  g.fillStyle = '#f6f2e8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 600 29px Georgia, "Times New Roman", serif';
  g.fillText(neel?.name || 'Café Neel Sarovar', 352, 27);
  g.font = '600 9px Georgia, serif'; g.fillStyle = '#e8d6a0';
  g.fillText('CHAI  ·  COFFEE  ·  FRESH JUICES  ·  THALI', 352, 50);
  // menu chalkboard (192..352 x 64..192)
  g.fillStyle = '#26302d'; g.fillRect(192, 64, 160, 128);
  g.fillStyle = 'rgba(255,255,255,0.05)'; for (let k = 0; k < 40; k++) g.fillRect(192 + rnd() * 160, 64 + rnd() * 128, 6 + rnd() * 20, 1);
  g.fillStyle = '#f1ece0'; g.font = 'italic 600 15px Georgia, serif'; g.fillText('Menu', 272, 78);
  g.font = '9px Georgia, serif'; g.textAlign = 'left';
  const menu = (neel?.menu || []).slice(0, 14);
  menu.forEach((m, i) => { g.fillStyle = i % 2 ? '#e9e2d2' : '#f6f0e2'; g.fillText(m, i < 7 ? 199 : 276, 96 + (i % 7) * 13.5); });
  g.strokeStyle = 'rgba(241,236,224,0.6)'; g.beginPath(); g.moveTo(240, 87); g.lineTo(304, 87); g.stroke();
  // painting 1: monsoon evening over the lake, boats and a palace on the far shore (352..512 x 64..128)
  let gr = g.createLinearGradient(0, 64, 0, 104); gr.addColorStop(0, '#5d7ea0'); gr.addColorStop(0.6, '#e8a27a'); gr.addColorStop(1, '#f3cf94');
  g.fillStyle = gr; g.fillRect(352, 64, 160, 40);
  g.fillStyle = '#7a8a9a'; g.beginPath(); g.moveTo(352, 100); for (let k = 0; k <= 16; k++) g.lineTo(352 + k * 10, 96 - Math.sin(k * 0.9) * 4 - rnd() * 3); g.lineTo(512, 104); g.lineTo(352, 104); g.fill();
  g.fillStyle = '#efe6d6'; g.fillRect(450, 92, 36, 10); for (const dx of [454, 468, 482]) { g.beginPath(); g.arc(dx, 92, 4, Math.PI, 0); g.fill(); }
  gr = g.createLinearGradient(0, 104, 0, 128); gr.addColorStop(0, '#d69a74'); gr.addColorStop(1, '#3e5f78');
  g.fillStyle = gr; g.fillRect(352, 104, 160, 24);
  g.fillStyle = '#2a2f36'; for (const [bx, by] of [[380, 114], [404, 120], [430, 112]]) { g.beginPath(); g.moveTo(bx - 8, by); g.quadraticCurveTo(bx, by + 4, bx + 8, by); g.fill(); g.fillRect(bx - 0.5, by - 8, 1, 8); }
  // painting 2: a Cycladic village above a blue sea (352..512 x 128..192)
  gr = g.createLinearGradient(0, 128, 0, 160); gr.addColorStop(0, '#8fbbe0'); gr.addColorStop(1, '#d8ecf4');
  g.fillStyle = gr; g.fillRect(352, 128, 160, 32);
  g.fillStyle = '#1f5f9a'; g.fillRect(352, 160, 160, 32);
  g.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 12; k++) g.fillRect(352 + rnd() * 150, 166 + rnd() * 24, 6, 1);
  for (let k = 0; k < 14; k++) {
    const bx = 356 + k * 11 + rnd() * 3, bh = 8 + rnd() * 12, by = 162 - bh;
    g.fillStyle = k % 3 ? '#f7f4ee' : '#ebe6dc'; g.fillRect(bx, by, 10, bh);
    g.fillStyle = '#2f6d9e'; g.fillRect(bx + 3, by + bh * 0.45, 3, 4);
    if (k % 4 === 1) { g.fillStyle = '#2b62a6'; g.beginPath(); g.arc(bx + 5, by, 5, Math.PI, 0); g.fill(); }
    if (k % 3 === 2) { g.fillStyle = '#d04c8a'; g.beginPath(); g.arc(bx + 9, by + bh - 2, 3, 0, Math.PI * 2); g.fill(); }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.name = 'dream-neel-atlas';
  return tex;
}
// atlas uv of a painted region (canvas pixels) for a quad's corners a-b-c-d (bottom-left, bottom-right, top-right, top-left)
const DECAL = 100;   // painted-half uvs carry this offset (tiled uvs stay well inside +-50)
const region = (x0, y0, x1, y1) => { const a = DECAL + (x0 - PAINT_X) / ATLAS_W, b = DECAL + (x1 - PAINT_X) / ATLAS_W; return [[a, 1 - y1 / ATLAS_H], [b, 1 - y1 / ATLAS_H], [b, 1 - y0 / ATLAS_H], [a, 1 - y0 / ATLAS_H]]; };
const RG = { sign: region(192, 0, 512, 64), menu: region(192, 64, 352, 192), art1: region(352, 64, 512, 128), art2: region(352, 128, 512, 192) };

export function buildRestaurant(ctx) {
  const { lc, viewer, spec, dream, shared } = ctx;
  const neel = dream?.restaurant;
  if (!neel?.center) return null;
  const group = new THREE.Group();
  group.name = 'dream-neel-sarovar';
  const detail = new THREE.Group();
  detail.name = 'dream-neel-detail';
  group.add(detail);
  const rnd = mulberry32(90417);

  const F = neel.floorZ, yaw = neel.yaw;
  const f = new Frame2D(neel.center[0], neel.center[1], F, yaw);
  const G = (neel.groundZ ?? -0.6) - F;                 // ground, relative to the floor
  const WZ = (neel.waterZ ?? -1.35) - F;
  const H = neel.hall?.height ?? 5.6;
  const P = (u, v, w = 0) => f.pt(u, v, w);
  const UP = [0, 0, 1], DOWN = [0, 0, -1];
  const dirL = (du, dv) => [du * f.c - dv * f.s, du * f.s + dv * f.c, 0];   // local direction -> plan
  // side frames for walls running along v: s = v, t = U - u
  const sideF = (U) => { const p = P(U, 0); return new Frame2D(p[0], p[1], F, yaw + Math.PI / 2); };

  const B = {
    ww: makeBucket(), stone: makeBucket(), teak: makeBucket(), plain: makeBucket(),       // shell (static merge)
    dPlain: makeBucket(), dTeak: makeBucket(), atlas: makeBucket(), cloth: makeBucket(), leaf: makeBucket(), card: makeBucket(), glow: makeBucket(),
  };
  const walk = [], obst = [];
  const wp = (arr, u, v, w) => { const p = P(u, v, w); arr.push(p[0], p[2], -p[1]); };
  // walkable rectangle (counter-clockwise from above), w0 at v0 rising / falling to w1 at v1
  const walkRect = (u0, v0, u1, v1, w0, w1 = w0) => { for (const [u, v, w] of [[u0, v0, w0], [u1, v0, w0], [u1, v1, w1], [u0, v0, w0], [u1, v1, w1], [u0, v1, w1]]) wp(walk, u, v, w); };
  const wallO = (u0, v0, u1, v1, w0 = G - 0.3, w1 = 2.2) => { for (const [u, v, w] of [[u0, v0, w0], [u1, v1, w0], [u1, v1, w1], [u0, v0, w0], [u1, v1, w1], [u0, v0, w1]]) wp(obst, u, v, w); };
  const boxO = (u0, v0, u1, v1, w0, w1) => { wallO(u0, v0, u1, v0, w0, w1); wallO(u1, v0, u1, v1, w0, w1); wallO(u1, v1, u0, v1, w0, w1); wallO(u0, v1, u0, v0, w0, w1); };

  const box = (bk, u0, v0, w0, u1, v1, w1, col, tile = 2.2, ao = 1) => f.box(bk, Math.min(u0, u1), Math.min(v0, v1), Math.min(w0, w1), Math.max(u0, u1), Math.max(v0, v1), Math.max(w0, w1), col, tile, ao);
  const lat = (bk, u, v, w0, prof, segs, col) => { const p = P(u, v, w0); lathe(bk, p[0], p[1], p[2], prof, segs, col); };
  const beam = (bk, a, b, r, col, sides = 4) => addBeam(bk, P(...a), P(...b), r, col, sides);
  const hq = (bk, u0, v0, u1, v1, w, col, tile = 0, up = true) => {   // horizontal quad (tile > 0: atlas repeat in metres)
    const uv = tile ? [[u0 / tile, v0 / tile], [u1 / tile, v0 / tile], [u1 / tile, v1 / tile], [u0 / tile, v1 / tile]] : null;
    quad(bk, P(u0, v0, w), P(u1, v0, w), P(u1, v1, w), P(u0, v1, w), col, up ? UP : DOWN, uv);
  };

  // =====================================================================================================================
  // 1. SHELL — plinths, decks, hall, dome, arcade, pergola frame, stairs, jetty, court, rails (static merge)
  // =====================================================================================================================
  const [hu0, hv0, hu1, hv1] = neel.hall?.rect || [-11, -11, 11, 0];
  const [vu0, , vu1, vv1] = neel.verandah?.rect || [-14, 0, 14, 12];
  const LD = neel.verandah?.loggiaDepth ?? 4.2;
  const [pu0, pv0, pu1, pv1] = neel.verandah?.pergola || [-8, 4.2, 8, 8.4];
  const [ju0, jv0, ju1, jv1] = neel.jetty?.rect || [-1.3, 12, 1.3, 17];
  const JZ = (neel.jetty?.landingZ ?? (WZ + F + 0.28)) - F;
  const [cu0, cv0, cu1, cv1] = neel.court || [-19.5, -11, -11, 0];
  const T = 0.4;                         // wall thickness

  // plinths and floors
  box(B.stone, hu0 - 0.15, hv0 - 0.15, -2.1, hu1 + 0.15, hv1, -0.002, C.stoneWarm, 1.6);
  box(B.stone, vu0, 0, -2.3, vu1, LD, -0.002, C.stone, 1.2);                       // loggia: limestone pavers
  box(B.teak, vu0, LD, -0.09, vu1, vv1, 0, C.deck, 1.1);                            // verandah deck boards
  box(B.ww, vu0 - 0.12, LD, -0.42, vu1 + 0.12, vv1 + 0.12, -0.09, C.white, 2.2);   // deck slab, white fascia
  box(B.plain, vu0 - 0.13, vv1 + 0.06, -0.3, vu1 + 0.13, vv1 + 0.13, -0.24, C.peacock); // blue tile band on the fascia
  // the substructure seen from the lake: limestone piers with shallow white arches between them
  const pierU = [];
  for (let u = vu0; u <= vu1 + 0.01; u += 3.5) pierU.push(u);
  for (const u of pierU) box(B.stone, u - 0.32, vv1 - 0.5, -3.8, u + 0.32, vv1 + 0.14, -0.42, C.stoneWarm, 1.4, 0.8);
  for (let i = 0; i < pierU.length - 1; i++) f.arch(B.ww, pierU[i] + 0.32, pierU[i + 1] - 0.32, vv1 - 0.05, vv1 + 0.1, -1.15, -0.6, -0.42, 6, C.white, 2.2);
  for (const s of [-1, 1]) {
    const U = s < 0 ? vu0 : vu1;
    for (const v of [LD + 0.3, 8.1]) box(B.stone, U - 0.32, v - 0.32, -3.8, U + 0.32, v + 0.32, -0.42, C.stoneWarm, 1.4, 0.8);
  }
  for (const u of [-7, 0.0001, 7]) box(B.stone, u - 0.3, 7.7, -3.8, u + 0.3, 8.3, -0.42, C.stoneDark, 1.4);
  walkRect(hu0 + T, hv0 + T, hu1 - T, hv1 - T, 0);
  walkRect(vu0, 0, vu1, vv1, 0);

  // ---- hall walls with openings ----------------------------------------------------------------------------------
  // opening: { c, w, sill, spring, crown }
  const backOpen = [{ c: -8.5, w: 1.3, sill: 0.85, spring: 2.75, crown: 3.4 }, { c: -4.5, w: 1.3, sill: 0.85, spring: 2.75, crown: 3.4 },
    { c: 0, w: 2.0, sill: 0, spring: 2.45, crown: 3.45, door: true }, { c: 4.5, w: 1.3, sill: 0.85, spring: 2.75, crown: 3.4 }, { c: 8.5, w: 1.3, sill: 0.85, spring: 2.75, crown: 3.4 }];
  const lakeOpen = [-8, -4, 0, 4, 8].map((c) => ({ c, w: 2.2, sill: 0, spring: 2.9, crown: 4.0, door: true }));
  const westOpen = [{ c: -9.3, w: 1.2, sill: 0.85, spring: 2.75, crown: 3.35 }, { c: -1.5, w: 1.2, sill: 0.85, spring: 2.75, crown: 3.35 }];
  const eastOpen = [-8.6, -5.5, -2.4].map((c) => ({ c, w: 1.3, sill: 0.85, spring: 2.75, crown: 3.4 }));
  function wallRun(fr, a, b, t0, t1, opens) {
    let x = a;
    for (const o of opens) {
      const l = o.c - o.w / 2, r = o.c + o.w / 2;
      fr.box(B.ww, x, t0, 0, l, t1, H, C.white, 2.2);
      if (o.sill > 0) fr.box(B.ww, l, t0, 0, r, t1, o.sill, C.white, 2.2);
      fr.arch(B.ww, l, r, t0, t1, o.spring, o.crown, o.crown + 0.14, 7, C.white, 2.2);
      fr.box(B.ww, l, t0, o.crown + 0.14, r, t1, H, C.white, 2.2);
      x = r;
    }
    fr.box(B.ww, x, t0, 0, b, t1, H, C.white, 2.2);
  }
  const westF = sideF(hu0), eastF = sideF(hu1);
  wallRun(f, hu0, hu1, hv0, hv0 + T, backOpen);
  wallRun(f, hu0, hu1, hv1 - T, hv1, lakeOpen);
  wallRun(westF, hv0 + T, hv1 - T, -T, 0, westOpen);
  wallRun(eastF, hv0 + T, hv1 - T, 0, T, eastOpen);
  // walk through the doors; obstacles: every wall run between its doors
  for (const o of backOpen.filter((q) => q.door)) walkRect(o.c - o.w / 2, hv0 - 0.01, o.c + o.w / 2, hv0 + T + 0.01, 0);
  for (const o of lakeOpen) walkRect(o.c - o.w / 2, hv1 - T - 0.01, o.c + o.w / 2, hv1 + 0.01, 0);
  const obstRun = (opens, a, b, mk) => { let x = a; for (const o of opens.filter((q) => q.door)) { mk(x, o.c - o.w / 2); x = o.c + o.w / 2; } mk(x, b); };
  obstRun(backOpen, hu0, hu1, (a, b) => boxO(a, hv0, b, hv0 + T, G - 0.3, 2.4));
  obstRun(lakeOpen, hu0, hu1, (a, b) => boxO(a, hv1 - T, b, hv1, -0.3, 2.4));
  boxO(hu0, hv0, hu0 + T, hv1, G - 0.3, 2.4);
  boxO(hu1 - T, hv0, hu1, hv1, G - 0.3, 2.4);
  // stone skirting outside, cornice, blue tile band, roof slab, parapet with coping
  for (const [u0, v0, u1, v1] of [[hu0 - 0.04, hv0 - 0.04, -1.0, hv0], [1.0, hv0 - 0.04, hu1 + 0.04, hv0], [hu0 - 0.04, hv0, hu0, hv1], [hu1, hv0, hu1 + 0.04, hv1]]) box(B.stone, u0, v0, 0, u1, v1, 0.28, C.stone, 1.2, 0.82);
  for (const [u0, v0, u1, v1] of [[hu0 - 0.1, hv0 - 0.1, hu1 + 0.1, hv0], [hu0 - 0.1, hv0, hu0, hv1], [hu1, hv0, hu1 + 0.1, hv1], [hu0 - 0.1, hv1, hu1 + 0.1, hv1 + 0.1]]) {
    box(B.ww, u0, v0, H - 0.2, u1, v1, H, C.white, 2.2);
    box(B.plain, u0 + (u0 < hu0 ? 0.08 : 0), v0 + (v0 < hv0 ? 0.08 : 0), H - 0.42, u1 - (u1 > hu1 ? 0.08 : 0), v1 - (v1 > hv1 ? 0.08 : 0), H - 0.3, C.peacock);
  }
  box(B.ww, hu0 - 0.1, hv0 - 0.1, H, hu1 + 0.1, hv1 + 0.1, H + 0.25, C.white, 2.2);
  for (const [u0, v0, u1, v1] of [[hu0 - 0.1, hv0 - 0.1, hu1 + 0.1, hv0 + 0.18], [hu0 - 0.1, hv1 - 0.08, hu1 + 0.1, hv1 + 0.1], [hu0 - 0.1, hv0 + 0.18, hu0 + 0.18, hv1 - 0.08], [hu1 - 0.18, hv0 + 0.18, hu1 + 0.1, hv1 - 0.08]]) {
    box(B.ww, u0, v0, H + 0.25, u1, v1, H + 0.8, C.white, 2.2);
    box(B.stone, u0 - 0.03, v0 - 0.03, H + 0.8, u1 + 0.03, v1 + 0.03, H + 0.88, C.stone, 1.2);
  }
  // ---- the blue dome on its drum (Cycladic chapel dome), a little lantern cupola on top -----------------------------
  const DU = 0, DV = (hv0 + hv1) / 2;
  lat(B.ww, DU, DV, H + 0.25, [[2.45, 0], [2.45, 0.12], [2.3, 0.16], [2.3, 1.2], [2.48, 1.26], [2.48, 1.36], [2.38, 1.36]], 16, C.white);
  for (let k = 0; k < 8; k++) {      // blind arched windows round the drum
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8, ca = Math.cos(a), sa = Math.sin(a);
    const o = [DU + ca * 2.31, DV + sa * 2.31], t = [-sa, ca];
    const pt = (s, w) => P(o[0] + t[0] * s, o[1] + t[1] * s, w);
    quad(B.plain, pt(-0.22, H + 0.5), pt(0.22, H + 0.5), pt(0.22, H + 1.05), pt(-0.22, H + 1.05), C.monsoon, dirL(ca, sa));
    pushTri(B.plain, pt(-0.22, H + 1.05), pt(0.22, H + 1.05), pt(0, H + 1.27), dirL(ca, sa), [0, 0], [1, 0], [0.5, 1], C.monsoon);
  }
  const domeProf = [];
  for (let i = 0; i <= 9; i++) { const a = (i / 9) * Math.PI / 2; domeProf.push([2.42 * Math.cos(a) + (i === 9 ? 0 : 0), 2.0 * Math.sin(a)]); }
  domeProf[9][0] = 0.28;
  lat(B.plain, DU, DV, H + 1.36, domeProf, 20, C.peacock);
  lat(B.ww, DU, DV, H + 3.34, [[0.3, 0], [0.3, 0.42], [0.36, 0.46], [0.36, 0.52]], 12, C.white);
  lat(B.plain, DU, DV, H + 3.86, [[0.36, 0], [0.33, 0.1], [0.24, 0.2], [0.1, 0.27], [0.04, 0.29], [0.03, 0.42], [0.06, 0.46], [0, 0.52]], 12, (i) => (i < 5 ? C.peacock : C.brass));

  // ---- loggia arcade (Roman arcade in lime-wash), its roof terrace and parapet --------------------------------------
  const colU = [];
  for (let u = vu0; u <= vu1 + 0.01; u += 4) colU.push(u);
  const COLV = LD - 0.2;
  const column = (u, v) => {
    box(B.stone, u - 0.3, v - 0.3, 0, u + 0.3, v + 0.3, 0.24, C.stone, 1.2, 0.8);
    lat(B.ww, u, v, 0.24, [[0.24, 0], [0.24, 0.05], [0.2, 0.12], [0.19, 1.2], [0.172, 2.3], [0.2, 2.42], [0.26, 2.52], [0.27, 2.58]], 8, C.white);
    box(B.ww, u - 0.31, v - 0.31, 2.82, u + 0.31, v + 0.31, 2.94, C.white, 2.2);
    boxO(u - 0.3, v - 0.3, u + 0.3, v + 0.3, -0.2, 2.4);
  };
  for (const u of colU) column(u, COLV);
  for (const s of [-1, 1]) column(s < 0 ? vu0 : vu1, 0.3);
  for (let i = 0; i < colU.length - 1; i++) {
    f.arch(B.ww, colU[i] + 0.31, colU[i + 1] - 0.31, COLV - 0.25, COLV + 0.25, 2.94, 3.62, 3.98, 8, C.white, 2.2);
    box(B.ww, colU[i] - 0.31, COLV - 0.25, 2.94, colU[i] + 0.31, COLV + 0.25, 3.98, C.white, 2.2);
  }
  box(B.ww, colU[colU.length - 1] - 0.31, COLV - 0.25, 2.94, colU[colU.length - 1] + 0.31, COLV + 0.25, 3.98, C.white, 2.2);
  for (const s of [-1, 1]) {
    const U = s < 0 ? vu0 : vu1, fr = sideF(U);
    fr.arch(B.ww, 0.61, COLV - 0.31, -0.25, 0.25, 2.94, 3.55, 3.98, 7, C.white, 2.2);
    box(B.ww, U - 0.25, -0.05, 2.94, U + 0.25, 0.61, 3.98, C.white, 2.2);
  }
  box(B.ww, vu0 - 0.3, -0.05, 3.98, vu1 + 0.3, COLV + 0.3, 4.34, C.white, 2.2);                   // entablature + roof slab
  box(B.plain, vu0 - 0.31, COLV + 0.3, 4.02, vu1 + 0.31, COLV + 0.31, 4.12, C.peacock);
  for (const s of [-1, 1]) box(B.plain, (s < 0 ? vu0 - 0.31 : vu1 + 0.3), -0.05, 4.02, (s < 0 ? vu0 - 0.3 : vu1 + 0.31), COLV + 0.31, 4.12, C.peacock);
  box(B.ww, vu0 - 0.3, COLV + 0.06, 4.34, vu1 + 0.3, COLV + 0.3, 4.86, C.white, 2.2);
  for (const s of [-1, 1]) box(B.ww, s < 0 ? vu0 - 0.3 : vu1 + 0.06, -0.05, 4.34, s < 0 ? vu0 - 0.06 : vu1 + 0.3, COLV + 0.06, 4.86, C.white, 2.2);
  box(B.stone, vu0 - 0.33, COLV + 0.03, 4.86, vu1 + 0.33, COLV + 0.33, 4.93, C.stone, 1.2);

  // ---- pergola frame: lime-washed piers, teak girders (rafters and bougainvillea are detail) -----------------------
  const pillarU = [pu0, -4, 4, pu1];
  const PW = 3.0;                                    // girder underside at the outer piers
  for (const u of pillarU) {
    box(B.ww, u - 0.19, pv1 - 0.19, 0, u + 0.19, pv1 + 0.19, PW, C.white, 2.2);
    box(B.stone, u - 0.25, pv1 - 0.25, 0, u + 0.25, pv1 + 0.25, 0.3, C.stone, 1.2, 0.8);
    box(B.ww, u - 0.25, pv1 - 0.25, PW - 0.12, u + 0.25, pv1 + 0.25, PW, C.white, 2.2);
    boxO(u - 0.25, pv1 - 0.25, u + 0.25, pv1 + 0.25, -0.2, 2.4);
  }
  box(B.teak, pu0 - 0.4, pv1 - 0.11, PW, pu1 + 0.4, pv1 + 0.11, PW + 0.28, C.teakDark, 1.4);
  for (const u of [pu0, pu1]) beam(B.teak, [u, COLV + 0.3, 3.75], [u, pv1, PW + 0.14], 0.11, C.teakDark, 4);

  // ---- jetty stair, jetty, its piles ------------------------------------------------------------------------------
  const stepsN = 6, stairL = 2.4, rise = -JZ / stepsN, tread = stairL / stepsN;
  for (let i = 0; i < stepsN; i++) {
    const v0 = vv1 + i * tread, top = -(i + 1) * rise;
    box(B.stone, ju0, v0, -2.4, ju1, v0 + tread + 0.02, top, C.stone, 1.2);
    for (const s of [-1, 1]) box(B.ww, s < 0 ? ju0 - 0.26 : ju1, v0, -2.4, s < 0 ? ju0 : ju1 + 0.26, v0 + tread, top + 0.42, C.white, 2.2);
  }
  const jv = vv1 + stairL;
  walkRect(ju0, vv1, ju1, jv, 0, JZ);
  box(B.teak, ju0, jv, JZ - 0.06, ju1, jv1, JZ, C.deck, 1.1);
  for (const u of [ju0 + 0.1, ju1 - 0.1]) for (const v of [jv + 0.2, (jv + jv1) / 2, jv1 - 0.12]) f.cyl(B.teak, u, v, -3.4, JZ + 0.42, 0.1, 0.09, 8, C.teakDark, 1.2);
  walkRect(ju0, jv, ju1, jv1, JZ);
  boxO(ju0 - 0.2, jv1, ju1 + 0.2, jv1 + 0.2, JZ - 0.3, JZ + 1.2);
  for (const s of [-1, 1]) wallO(s < 0 ? ju0 - 0.1 : ju1 + 0.1, vv1, s < 0 ? ju0 - 0.1 : ju1 + 0.1, jv1, JZ - 0.3, 1.4);

  // ---- entrance apron and steps from the promenade ---------------------------------------------------------------
  const ev0 = hv0 - 1.85;
  for (const [v0, v1, top] of [[ev0, ev0 + 0.5, -0.3], [ev0 + 0.5, ev0 + 1.0, -0.15], [ev0 + 1.0, hv0, 0]]) box(B.stone, -2.4, v0, G - 0.1, 2.4, v1, top, C.stone, 1.2, 0.85);
  walkRect(-2.4, ev0, 2.4, hv0, G + 0.03, 0);
  for (const s of [-1, 1]) {
    box(B.ww, s * 2.4, ev0, G - 0.1, s * 2.85, hv0, 0.5, C.white, 2.2);
    box(B.stone, s * 2.38, ev0 - 0.02, 0.5, s * 2.87, hv0, 0.57, C.stone, 1.2);
    boxO(Math.min(s * 2.4, s * 2.85), ev0, Math.max(s * 2.4, s * 2.85), hv0, G - 0.3, 1.2);
  }

  // ---- west court: cobbles, low walls, the blue-domed juice kiosk, a lotus basin; steps up to the loggia ----------
  const CZ = G + 0.04;
  box(B.stone, cu0, cv0, G - 0.12, cu1, cv1 - 1.7, CZ, C.stoneWarm, 0.9);
  box(B.stone, cu0, cv1 - 1.7, G - 0.12, vu0, cv1, CZ, C.stoneWarm, 0.9);
  walkRect(cu0, cv0, cu1, cv1 - 1.7, CZ);
  walkRect(cu0, cv1 - 1.7, vu0, cv1, CZ);
  const sb = [vu0, hu0 - 0.15];
  for (let i = 0; i < 3; i++) box(B.stone, sb[0], cv1 - 1.7 + i * 0.567, G - 0.12, sb[1], cv1, CZ + (i + 1) * ((-CZ) / 3), C.stone, 1.2, 0.85);
  walkRect(sb[0], cv1 - 1.7, sb[1], cv1, CZ, 0);
  box(B.ww, cu0, cv0 + 1.2, CZ, cu0 + 0.35, cv1, CZ + 0.62, C.white, 2.2, 0.85);
  box(B.stone, cu0 - 0.03, cv0 + 1.17, CZ + 0.62, cu0 + 0.38, cv1 + 0.03, CZ + 0.69, C.stone, 1.2);
  box(B.ww, cu0, cv1 - 0.35, CZ, vu0 - 0.02, cv1, CZ + 0.62, C.white, 2.2, 0.85);
  box(B.stone, cu0 - 0.03, cv1 - 0.38, CZ + 0.62, vu0, cv1 + 0.03, CZ + 0.69, C.stone, 1.2);
  boxO(cu0, cv0 + 1.2, cu0 + 0.35, cv1, G - 0.3, 1.3);
  boxO(cu0, cv1 - 0.35, vu0, cv1, G - 0.3, 1.3);
  // kiosk: octagonal plinth, low counter ring, eight slim columns, blue dome (detail layer: small from afar)
  const KU = -15.9, KV = -6.6;
  lat(B.dPlain, KU, KV, CZ, [[1.62, 0], [1.62, 0.18], [1.5, 0.2], [0, 0.2]], 8, C.stone);
  lat(B.dPlain, KU, KV, CZ + 0.2, [[1.42, 0], [1.42, 0.86], [1.5, 0.9], [1.5, 0.96], [1.3, 0.96], [1.3, 0]], 12, C.white);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; lat(B.dPlain, KU + Math.cos(a) * 1.4, KV + Math.sin(a) * 1.4, CZ + 1.16, [[0.07, 0], [0.065, 1.3], [0.1, 1.36]], 6, C.white); }
  lat(B.dPlain, KU, KV, CZ + 2.52, [[0, 0], [1.62, 0], [1.62, 0.26], [1.5, 0.3]], 12, C.white);
  { const pr = []; for (let i = 0; i <= 7; i++) { const a = (i / 7) * Math.PI / 2; pr.push([1.52 * Math.cos(a), 1.25 * Math.sin(a)]); } pr[7][0] = 0.1; lat(B.dPlain, KU, KV, CZ + 2.82, pr, 16, C.peacock); }
  lat(B.dPlain, KU, KV, CZ + 4.05, [[0.1, 0], [0.05, 0.1], [0.07, 0.2], [0, 0.3]], 8, C.brass);
  boxO(KU - 1.55, KV - 1.55, KU + 1.55, KV + 1.55, G - 0.3, 1.6);
  // lotus basin with a still bowl fountain in the middle
  const LU = -15.6, LV = -2.4;
  lat(B.dPlain, LU, LV, CZ, [[1.35, 0], [1.35, 0.42], [1.42, 0.45], [1.42, 0.52], [1.2, 0.52], [1.2, 0.3]], 16, (i) => (i >= 2 && i <= 4 ? C.stone : C.white));
  boxO(LU - 1.4, LV - 1.4, LU + 1.4, LV + 1.4, G - 0.3, 1.0);

  // ---- balustrade copings and plinth rails (balusters are an instanced detail mesh) -------------------------------
  const railRuns = [   // [u0, v0, u1, v1] centre lines
    [vu0, vv1 - 0.12, ju0 - 0.26, vv1 - 0.12], [ju1 + 0.26, vv1 - 0.12, vu1, vv1 - 0.12],
    [vu1 - 0.12, 0.62, vu1 - 0.12, vv1 - 0.12], [vu0 + 0.12, 0.62, vu0 + 0.12, vv1 - 0.12],
    [hu1 + 0.3, 0.12, vu1 - 0.3, 0.12],
  ];
  const pedestals = [];
  for (const [u0, v0, u1, v1] of railRuns) {
    const alongU = Math.abs(u1 - u0) > Math.abs(v1 - v0), L = Math.hypot(u1 - u0, v1 - v0);
    const a0 = alongU ? Math.min(u0, u1) : Math.min(v0, v1), a1 = a0 + L, c = alongU ? v0 : u0;
    const bx = (s0, s1, w0, w1, hw, col, bk = B.ww, tile = 2.2) => (alongU ? box(bk, s0, c - hw, w0, s1, c + hw, w1, col, tile) : box(bk, c - hw, s0, w0, c + hw, s1, w1, col, tile));
    bx(a0, a1, 0, 0.13, 0.13, C.white);
    bx(a0, a1, 0.9, 0.98, 0.12, C.white);
    bx(a0 - 0.02, a1 + 0.02, 0.98, 1.04, 0.14, C.stone, B.stone, 1.2);
    const n = Math.max(1, Math.round(L / 3.4));
    for (let k = 0; k <= n; k++) { const s = a0 + (L * k) / n; pedestals.push(alongU ? [s, c] : [c, s]); }
    if (alongU) wallO(a0, c, a1, c, -0.3, 1.2); else wallO(c, a0, c, a1, -0.3, 1.2);
  }
  wallO(vu1 - 0.12, 0.1, vu1 - 0.12, 0.7, -0.3, 1.2);   // east corner over the water: no gap between the two rail runs
  for (const [u, v] of pedestals) {
    box(B.ww, u - 0.19, v - 0.19, 0, u + 0.19, v + 0.19, 1.06, C.white, 2.2, 0.85);
    box(B.stone, u - 0.23, v - 0.23, 1.06, u + 0.23, v + 0.23, 1.14, C.stone, 1.2);
  }
  // lounge benches along both verandah ends (masonry; cushions are detail)
  for (const s of [-1, 1]) {
    const U = s < 0 ? vu0 + 0.25 : vu1 - 0.25;
    box(B.ww, U, 5.0, 0, U - s * 0.62, 11.2, 0.42, C.white, 2.2, 0.82);
    boxO(Math.min(U, U - s * 0.62), 5.0, Math.max(U, U - s * 0.62), 11.2, -0.2, 0.9);
  }

  // =====================================================================================================================
  // 2. DETAIL — joinery, interiors, furniture, plants, cloth, lights
  // =====================================================================================================================
  // ---- windows: glazing, blue casings, arched heads, open louvred shutters, stone sills -------------------------------
  const tDir = (fr, out) => [-fr.s * out, fr.c * out, 0];
  function shutterLeaf(fr, s0, s1, w0, w1, tWall, out, col) {
    const tb = tWall + out * 0.012, tf = tWall + out * 0.045, hint = tDir(fr, out);
    const bx = (a, b, c, d) => fr.box(B.dPlain, a, Math.min(tWall, tf), c, b, Math.max(tWall, tf), d, col, 2);
    bx(s0, s0 + 0.055, w0, w1); bx(s1 - 0.055, s1, w0, w1); bx(s0, s1, w0, w0 + 0.07); bx(s0, s1, w1 - 0.07, w1); bx(s0, s1, (w0 + w1) / 2 - 0.03, (w0 + w1) / 2 + 0.03);
    const p = 0.085;
    for (let w = w0 + 0.07; w < w1 - 0.08; w += p) {
      const a = fr.pt(s0 + 0.05, tf, w), b = fr.pt(s1 - 0.05, tf, w), c2 = fr.pt(s1 - 0.05, tb, w + p * 0.85), d = fr.pt(s0 + 0.05, tb, w + p * 0.85);
      quad(B.dPlain, a, b, c2, d, col, [hint[0], hint[1], -0.6]);
    }
  }
  function archFan(bk, fr, c, rx, w0, rz, t, col, hint, segs = 10) {
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI * (i / segs), a1 = Math.PI * ((i + 1) / segs);
      const p0 = fr.pt(c, t, w0), p1 = fr.pt(c + Math.cos(a0) * rx, t, w0 + Math.sin(a0) * rz), p2 = fr.pt(c + Math.cos(a1) * rx, t, w0 + Math.sin(a1) * rz);
      const n = faceNormal(p0, p1, p2);
      if (n[0] * hint[0] + n[1] * hint[1] >= 0) pushTri(bk, p0, p1, p2, n, [0.5, 0], [0, 1], [1, 1], col);
      else pushTri(bk, p0, p2, p1, [-n[0], -n[1], -n[2]], [0.5, 0], [1, 1], [0, 1], col);
    }
  }
  function archTrim(fr, c, rx, w0, rz, t, r, col, segs = 7) {
    const pts = [];
    for (let i = 0; i <= segs; i++) { const a = Math.PI * (1 - i / segs); pts.push(fr.pt(c + Math.cos(a) * rx, t, w0 + Math.sin(a) * rz)); }
    tube(B.dPlain, pts, r, 3, col);
  }
  function windowSet(fr, o, tIn, tOut, out, col) {
    const l = o.c - o.w / 2, r = o.c + o.w / 2, tm = (tIn + tOut) / 2, rz = o.crown - o.spring;
    const hOut = tDir(fr, out), hIn = tDir(fr, -out);
    fr.box(B.dPlain, l, tm - 0.012, o.sill, r, tm + 0.012, o.spring, C.glass, 2);
    archFan(B.dPlain, fr, o.c, o.w / 2, o.spring, rz, tm + out * 0.013, C.glass, hOut);
    archFan(B.dPlain, fr, o.c, o.w / 2, o.spring, rz, tm - out * 0.013, C.glass, hIn);
    const fb = (a, b, c, d) => fr.box(B.dPlain, a, tm - 0.05, c, b, tm + 0.05, d, col, 2);
    fb(l, l + 0.07, o.sill, o.spring); fb(r - 0.07, r, o.sill, o.spring); fb(l, r, o.sill, o.sill + 0.07); fb(l, r, o.spring - 0.04, o.spring + 0.04);
    fb(o.c - 0.025, o.c + 0.025, o.sill, o.spring);
    for (const k of [1 / 3, 2 / 3]) fb(l, r, o.sill + (o.spring - o.sill) * k - 0.015, o.sill + (o.spring - o.sill) * k + 0.015);
    archTrim(fr, o.c, o.w / 2 - 0.035, o.spring, rz - 0.035, tm, 0.04, col);
    for (const a of [Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) addBeam(B.dPlain, fr.pt(o.c, tm, o.spring), fr.pt(o.c + Math.cos(a) * (o.w / 2 - 0.05), tm, o.spring + Math.sin(a) * (rz - 0.05)), 0.016, col, 4);
    // stone sill outside, shutters folded back against the outer face
    fr.box(B.dPlain, l - 0.1, Math.min(tOut, tOut + out * 0.09), o.sill - 0.08, r + 0.1, Math.max(tOut, tOut + out * 0.09), o.sill, C.stone, 2);
    shutterLeaf(fr, l - o.w / 2 - 0.02, l - 0.02, o.sill, o.spring, tOut, out, col);
    shutterLeaf(fr, r + 0.02, r + o.w / 2 + 0.02, o.sill, o.spring, tOut, out, col);
    // a blue-white tile window box with geraniums on the street side (back wall only)
    return { l, r };
  }
  const winCol = (i) => (i % 2 ? C.vintage : C.monsoon);
  backOpen.filter((o) => !o.door).forEach((o, i) => windowSet(f, o, hv0 + T, hv0, -1, winCol(i)));
  westOpen.forEach((o, i) => windowSet(westF, o, -T, 0, 1, winCol(i + 1)));
  eastOpen.forEach((o, i) => windowSet(eastF, o, T, 0, -1, winCol(i)));
  // front doors: peacock-blue double doors, open into the hall; arched fanlight above
  {
    const o = backOpen.find((q) => q.door), l = o.c - o.w / 2, r = o.c + o.w / 2, rz = o.crown - o.spring, tm = hv0 + T / 2;
    archFan(B.dPlain, f, o.c, o.w / 2, o.spring, rz, tm - 0.012, C.glass, [-f.s * -1, f.c * -1, 0]);
    archFan(B.dPlain, f, o.c, o.w / 2, o.spring, rz, tm + 0.012, C.glass, [-f.s, f.c, 0]);
    archTrim(f, o.c, o.w / 2 - 0.035, o.spring, rz - 0.035, tm, 0.045, C.peacock);
    box(B.dPlain, l, tm - 0.05, o.spring - 0.05, r, tm + 0.05, o.spring + 0.05, C.peacock, 2);
    for (let k = 1; k < 6; k++) { const a = Math.PI * (k / 6); addBeam(B.dPlain, f.pt(o.c, tm, o.spring), f.pt(o.c + Math.cos(a) * (o.w / 2 - 0.05), tm, o.spring + Math.sin(a) * (rz - 0.05)), 0.014, C.peacock, 3); }
    for (const s of [-1, 1]) {
      const hu = s < 0 ? l : r, vIn = hv0 + T, du = -s * 0.06, h = o.spring - 0.06;
      box(B.dPlain, hu, vIn, 0.02, hu + du, vIn + 0.98, h, C.peacock, 2);
      for (const [w0, w1] of [[0.2, 1.05], [1.25, h - 0.18]]) {
        box(B.dPlain, hu + du * 1.15, vIn + 0.15, w0, hu - du * 0.15, vIn + 0.83, w1, mul(C.peacock, 0.86), 2);
      }
      box(B.dPlain, hu + du * 1.3, vIn + 0.82, 1.0, hu - du * 0.3, vIn + 0.86, 1.12, C.brass, 2);
    }
    // name board above the door, between the arch and the cornice band
    const sw = 3.4, sh = sw * (64 / 320), w0 = o.crown + 0.35;
    quad(B.atlas, P(-sw / 2, hv0 - 0.03, w0), P(sw / 2, hv0 - 0.03, w0), P(sw / 2, hv0 - 0.03, w0 + sh), P(-sw / 2, hv0 - 0.03, w0 + sh), C.white, dirL(0, -1), RG.sign);
    box(B.dPlain, -sw / 2 - 0.05, hv0 - 0.025, w0 - 0.05, sw / 2 + 0.05, hv0, w0 + sh + 0.05, C.brass, 2);
  }
  // French doors at the five lake arches: glazed leaves folded back into the hall, fanlights above
  for (const o of lakeOpen) {
    const l = o.c - o.w / 2, r = o.c + o.w / 2, rz = o.crown - o.spring, tm = hv1 - T / 2;
    archFan(B.dPlain, f, o.c, o.w / 2, o.spring, rz, tm - 0.012, C.glass, [f.s, -f.c, 0]);
    archFan(B.dPlain, f, o.c, o.w / 2, o.spring, rz, tm + 0.012, C.glass, [-f.s, f.c, 0]);
    archTrim(f, o.c, o.w / 2 - 0.035, o.spring, rz - 0.035, tm, 0.04, C.vintage);
    box(B.dPlain, l, tm - 0.05, o.spring - 0.04, r, tm + 0.05, o.spring + 0.04, C.vintage, 2);
    for (let k = 1; k < 4; k++) { const a = Math.PI * (k / 4); addBeam(B.dPlain, f.pt(o.c, tm, o.spring), f.pt(o.c + Math.cos(a) * (o.w / 2 - 0.05), tm, o.spring + Math.sin(a) * (rz - 0.05)), 0.016, C.vintage, 3); }
    for (const s of [-1, 1]) {
      const hu = s < 0 ? l : r, vIn = hv1 - T, du = -s * 0.055, lw = o.w / 2 - 0.02, h = o.spring - 0.05;
      const bx = (a0, a1, w0, w1, col) => box(B.dPlain, hu, vIn - a0, w0, hu + du, vIn - a1, w1, col, 2);
      bx(0, 0.07, 0.02, h, C.vintage); bx(lw - 0.07, lw, 0.02, h, C.vintage); bx(0, lw, 0.02, 0.24, C.vintage); bx(0, lw, h - 0.07, h, C.vintage);
      bx(lw / 2 - 0.02, lw / 2 + 0.02, 0.24, h, C.vintage);
      for (const k of [1 / 3, 2 / 3]) bx(0, lw, 0.24 + (h - 0.24) * k - 0.02, 0.24 + (h - 0.24) * k + 0.02, C.vintage);
      box(B.dPlain, hu + du * 0.3, vIn - 0.07, 0.24, hu + du * 0.7, vIn - lw + 0.07, h - 0.07, C.glassLit, 2);
    }
  }

  // ---- hall interior: tiled floor and wainscot, beams, counter, shelves, menu, art, niches, pendants ----------------
  hq(B.atlas, hu0 + T + 0.2, hv0 + T + 0.2, hu1 - T - 0.2, hv1 - T - 0.2, 0.006, C.white, 0.6);
  for (const [u0, v0, u1, v1] of [[hu0 + T, hv0 + T, hu1 - T, hv0 + T + 0.2], [hu0 + T, hv1 - T - 0.2, hu1 - T, hv1 - T], [hu0 + T, hv0 + T + 0.2, hu0 + T + 0.2, hv1 - T - 0.2], [hu1 - T - 0.2, hv0 + T + 0.2, hu1 - T, hv1 - T - 0.2]]) hq(B.dPlain, u0, v0, u1, v1, 0.006, C.peacockDeep);
  // wainscot: blue-white tiles to 0.85 m with a peacock rail, on every inner wall face (and the loggia side of the lake wall)
  const WS = 0.85;
  const wainscotU = (a, b, v, inward) => {
    const hint = dirL(0, inward), d = inward * 0.012;
    quad(B.atlas, P(a, v + d, 0), P(b, v + d, 0), P(b, v + d, WS), P(a, v + d, WS), C.white, hint, [[a / 0.6, 0], [b / 0.6, 0], [b / 0.6, WS / 0.6], [a / 0.6, WS / 0.6]]);
    box(B.dPlain, a, v, WS, b, v + inward * 0.035, WS + 0.06, C.peacock, 2);
  };
  const wainscotV = (a, b, u, inward) => {
    const hint = dirL(inward, 0), d = inward * 0.012;
    quad(B.atlas, P(u + d, a, 0), P(u + d, b, 0), P(u + d, b, WS), P(u + d, a, WS), C.white, hint, [[a / 0.6, 0], [b / 0.6, 0], [b / 0.6, WS / 0.6], [a / 0.6, WS / 0.6]]);
    box(B.dPlain, u, a, WS, u + inward * 0.035, b, WS + 0.06, C.peacock, 2);
  };
  obstRun(backOpen, hu0 + T, hu1 - T, (a, b) => wainscotU(a, b, hv0 + T, 1));
  obstRun(lakeOpen, hu0 + T, hu1 - T, (a, b) => { wainscotU(a, b, hv1 - T, -1); wainscotU(a, b, hv1, 1); });
  wainscotV(hv0 + T, hv1 - T, hu1 - T, -1);
  wainscotV(hv0 + T, -8.9, hu0 + T, 1); wainscotV(-2.0, hv1 - T, hu0 + T, 1);
  // ceiling beams
  for (let u = hu0 + T + 1.0; u < hu1 - T; u += 2.4) box(B.dTeak, u - 0.11, hv0 + T, H - 0.3, u + 0.11, hv1 - T, H, C.teak, 1.4);
  box(B.dTeak, hu0 + T, hv0 + T, H - 0.42, hu1 - T, hv0 + T + 0.25, H, C.teakDark, 1.4);
  box(B.dTeak, hu0 + T, hv1 - T - 0.25, H - 0.42, hu1 - T, hv1 - T, H, C.teakDark, 1.4);
  // loggia ceiling beams
  for (let u = vu0 + 0.8; u < vu1; u += 1.6) box(B.dTeak, u - 0.08, 0.05, 3.78, u + 0.08, COLV - 0.25, 3.98, C.teak, 1.4);
  // counter: tiled front, marble top; back counter, three shelves of blue pottery and jars; chai, coffee, juices
  const KU0 = -8.8, KU1 = -8.0, KV0 = -8.4, KV1 = -2.4;
  box(B.dPlain, KU0, KV0, 0, KU1 - 0.02, KV1, 0.1, C.teakDark, 2);
  box(B.dPlain, KU0, KV0, 0.1, KU1, KV1, 1.0, C.white, 2);
  quad(B.atlas, P(KU1 + 0.012, KV0 + 0.05, 0.14), P(KU1 + 0.012, KV1 - 0.05, 0.14), P(KU1 + 0.012, KV1 - 0.05, 0.94), P(KU1 + 0.012, KV0 + 0.05, 0.94), C.white, dirL(1, 0),
    [[0, 0], [(KV1 - KV0) / 0.6, 0], [(KV1 - KV0) / 0.6, 0.8 / 0.6], [0, 0.8 / 0.6]]);
  box(B.dPlain, KU0 - 0.06, KV0 - 0.06, 1.0, KU1 + 0.08, KV1 + 0.06, 1.05, C.marble, 2);
  boxO(KU0, KV0, KU1, KV1, -0.2, 1.4);
  const BU0 = hu0 + T, BU1 = hu0 + T + 0.6;
  box(B.dPlain, BU0, KV0, 0, BU1, KV1, 0.9, C.teak, 2);
  box(B.dPlain, BU0, KV0 - 0.02, 0.9, BU1 + 0.03, KV1 + 0.02, 0.95, C.marble, 2);
  boxO(BU0, KV0, BU1, KV1, -0.2, 2.4);
  for (const w of [1.45, 1.85, 2.25]) box(B.dTeak, BU0, KV0, w, BU0 + 0.3, KV1, w + 0.04, C.teak, 1.2);
  const potProf = (h, r) => [[r * 0.55, 0], [r * 0.9, h * 0.2], [r, h * 0.5], [r * 0.7, h * 0.85], [r * 0.45, h * 0.92], [r * 0.5, h]];
  for (const w of [1.49, 1.89, 2.29]) {
    for (let v = KV0 + 0.3; v < KV1 - 0.1; v += 0.55 + rnd() * 0.2) {
      const h = 0.16 + rnd() * 0.14, r = 0.06 + rnd() * 0.05, k = rnd();
      lat(B.dPlain, BU0 + 0.15, v, w, potProf(h, r), 6, (i) => (k < 0.5 ? (i % 2 ? C.peacock : C.white) : k < 0.8 ? (i === 2 ? C.white : C.monsoon) : C.terracotta));
    }
  }
  // chai samovar (brass), espresso machine (steel), two juice jars, fruit, a cake dome, a stack of kulhads
  lat(B.dPlain, BU0 + 0.3, KV0 + 0.5, 0.95, [[0.15, 0], [0.17, 0.05], [0.2, 0.2], [0.19, 0.38], [0.12, 0.46], [0.06, 0.5], [0.07, 0.56], [0, 0.6]], 12, C.brass);
  box(B.dPlain, BU0 + 0.05, KV1 - 0.9, 0.95, BU0 + 0.5, KV1 - 0.35, 1.4, C.steel, 2);
  box(B.dPlain, BU0 + 0.42, KV1 - 0.85, 1.05, BU0 + 0.52, KV1 - 0.4, 1.22, C.iron, 2);
  for (const [v, col] of [[-6.6, C.orange], [-6.15, C.lime2]]) {
    lat(B.dPlain, -8.4, v, 1.05, [[0.1, 0], [0.11, 0.02], [0.11, 0.3], [0.08, 0.34], [0.08, 0.36], [0, 0.37]], 10, (i) => (i < 3 ? col : C.steel));
  }
  lat(B.dPlain, -8.4, -5.2, 1.05, [[0.04, 0], [0.18, 0.05], [0.2, 0.08], [0, 0.08]], 12, C.white);
  for (let k = 0; k < 6; k++) { const a = k * 1.1; lat(B.dPlain, -8.4 + Math.cos(a) * 0.09, -5.2 + Math.sin(a) * 0.09, 1.1 + (k > 3 ? 0.06 : 0), [[0.001, 0], [0.04, 0.012], [0.045, 0.04], [0.03, 0.07], [0, 0.08]], 6, k % 2 ? C.orange : C.lemon); }
  lat(B.dPlain, -8.4, -4.1, 1.05, [[0.16, 0], [0.16, 0.02], [0.04, 0.03], [0.03, 0.12], [0.17, 0.14], [0.17, 0.16], [0.15, 0.26], [0.08, 0.34], [0.02, 0.36], [0, 0.37]], 12, (i) => (i < 5 ? C.marble : C.glassLit));
  for (let k = 0; k < 4; k++) lat(B.dPlain, -8.35, -3.3 + (k % 2) * 0.12, 1.05 + Math.floor(k / 2) * 0.09, [[0.035, 0], [0.045, 0.09], [0.04, 0.09], [0.03, 0.01]], 7, C.terracotta);
  // menu chalkboard on the west wall above the shelves
  {
    const u = hu0 + T + 0.05, w0 = 2.55, w1 = 3.65, v0 = -7.25, v1 = v0 + (w1 - w0) * (160 / 128);
    quad(B.atlas, P(u, v0, w0), P(u, v1, w0), P(u, v1, w1), P(u, v0, w1), C.white, dirL(1, 0), RG.menu);
    box(B.dPlain, hu0 + T, v0 - 0.06, w0 - 0.06, u - 0.01, v1 + 0.06, w1 + 0.06, C.teakDark, 2);
  }
  // paintings: back wall (between windows) and east wall (above the niches)
  const painting = (pts, rg, hint) => {
    quad(B.atlas, pts[0], pts[1], pts[2], pts[3], C.white, hint, rg);
  };
  for (const [uc, rg] of [[-6.5, RG.art1], [-2.75, RG.art2], [2.75, RG.art1], [6.5, RG.art2]]) {
    const v = hv0 + T + 0.03, wd = 1.0, ht = wd * 0.4, w0 = 1.95;
    painting([P(uc + wd / 2, v, w0), P(uc - wd / 2, v, w0), P(uc - wd / 2, v, w0 + ht), P(uc + wd / 2, v, w0 + ht)], rg, dirL(0, 1));
    box(B.dPlain, uc - wd / 2 - 0.05, hv0 + T, w0 - 0.05, uc + wd / 2 + 0.05, v - 0.005, w0 + ht + 0.05, C.brass, 2);
  }
  // east wall niches: peacock-blue arched recess, a shelf, blue-white vases; a painting above each
  for (const vc of [-7.05, -3.95]) {
    const u = hu1 - T - 0.01, wd = 0.9, w0 = 1.0, w1 = 2.1;
    quad(B.dPlain, P(u, vc + wd / 2, w0), P(u, vc - wd / 2, w0), P(u, vc - wd / 2, w1), P(u, vc + wd / 2, w1), C.peacockDeep, dirL(-1, 0));
    archFan(B.dPlain, eastF, vc, wd / 2, w1, 0.45, T - 0.01, C.peacockDeep, dirL(-1, 0), 8);
    archTrim(eastF, vc, wd / 2 + 0.03, w1, 0.48, T - 0.02, 0.035, C.white);
    for (const s of [-1, 1]) box(B.dPlain, u - 0.04, vc + s * (wd / 2 + 0.015) - 0.035, w0, u, vc + s * (wd / 2 + 0.015) + 0.035, w1, C.white, 2);
    box(B.dTeak, u - 0.22, vc - wd / 2, w0 + 0.42, u, vc + wd / 2, w0 + 0.46, C.teak, 1.2);
    box(B.dTeak, u - 0.24, vc - wd / 2 - 0.05, w0 - 0.05, u, vc + wd / 2 + 0.05, w0, C.teak, 1.2);
    lat(B.dPlain, u - 0.12, vc - 0.18, w0, potProf(0.34, 0.11), 10, (i) => (i % 2 ? C.peacock : C.white));
    lat(B.dPlain, u - 0.12, vc + 0.2, w0, potProf(0.24, 0.09), 10, (i) => (i === 2 ? C.white : C.monsoon));
    lat(B.dPlain, u - 0.12, vc, w0 + 0.46, potProf(0.3, 0.1), 10, (i) => (i % 2 ? C.white : C.vintage));
    const ht = 0.44, wd2 = 1.1, w2 = 3.0, uu = hu1 - T - 0.03;
    painting([P(uu, vc + wd2 / 2, w2), P(uu, vc - wd2 / 2, w2), P(uu, vc - wd2 / 2, w2 + ht), P(uu, vc + wd2 / 2, w2 + ht)], vc < -5 ? RG.art2 : RG.art1, dirL(-1, 0));
    box(B.dPlain, uu + 0.005, vc - wd2 / 2 - 0.05, w2 - 0.05, hu1 - T, vc + wd2 / 2 + 0.05, w2 + ht + 0.05, C.brass, 2);
  }
  // pendant lamps: one over each hall table and two over the counter (enamel shade, warm bulb)
  const pendant = (u, v, w0, col) => {
    beam(B.dPlain, [u, v, H - 0.3], [u, v, w0 + 0.24], 0.006, C.iron, 3);
    lat(B.dPlain, u, v, w0, [[0.24, 0], [0.2, 0.1], [0.08, 0.2], [0.03, 0.26]], 10, col);
    lat(B.dPlain, u, v, w0, [[0.03, 0.24], [0.11, 0.17], [0.23, 0.004]], 10, C.linen);
    lat(B.glow, u, v, w0 + 0.03, [[0.001, 0], [0.055, 0.05], [0.03, 0.12], [0, 0.13]], 6, C.pendant);
  };

  // ---- furniture: instanced chairs, instanced round table settings, square loggia tables ----------------------------
  const seats = neelSeats(neel);
  const tables = neel.tables || [];
  tables.forEach(([u, v, shape], ti) => {
    if (v < hv1 - T) pendant(u, v, 2.3, ti % 2 ? C.peacock : C.vintage);
    if (shape === 'square') {
      box(B.dPlain, u - 0.04, v - 0.04, 0, u + 0.04, v + 0.04, TABLE_H - 0.03, C.iron, 2);
      box(B.dPlain, u - 0.24, v - 0.24, 0, u + 0.24, v + 0.24, 0.03, C.iron, 2);
      box(B.dPlain, u - 0.38, v - 0.38, TABLE_H - 0.03, u + 0.38, v + 0.38, TABLE_H, C.marble, 2);
      box(B.dPlain, u - 0.4, v - 0.12, TABLE_H, u + 0.4, v + 0.12, TABLE_H + 0.004, C.peacock, 2);
      lat(B.dPlain, u, v, TABLE_H + 0.004, potProf(0.14, 0.04), 8, C.vintage);
      addCrossedCard(B.card, ...P(u, v, TABLE_H + 0.1), 0.14, 0.12, yaw + ti, C.bougPink, 0.2);
      for (const s of [-1, 1]) {
        lat(B.dPlain, u + s * 0.2, v, TABLE_H + 0.004, [[0.07, 0], [0.075, 0.008], [0, 0.012]], 10, C.white);
        lat(B.dPlain, u + s * 0.2, v, TABLE_H + 0.016, [[0.026, 0], [0.04, 0.055], [0.036, 0.06]], 8, C.terracotta);
      }
    }
    const r = shape === 'square' ? 0.42 : ROUND_R + 0.04;
    boxO(u - r, v - r, u + r, v + r, -0.2, 0.95);
  });
  for (let k = 0; k < 2; k++) pendant(-8.4, -6.9 + k * 3.2, 2.4, C.peacock);
  for (const st of seats) boxO(st.u - 0.21, st.v - 0.21, st.u + 0.21, st.v + 0.21, -0.2, 0.9);

  // chair: Mediterranean ladder-back, painted vintage blue, rush seat (local plan coords: front = +y, seat centre at 0)
  const chairB = makeBucket();
  {
    const paint = C.vintage, legProf = [[0.022, 0], [0.018, 0.08], [0.024, 0.16], [0.018, 0.2], [0.02, 0.38], [0.024, 0.42], [0.02, 0.45]];
    for (const sx of [-1, 1]) lathe(chairB, sx * 0.19, 0.17, 0, legProf, 6, paint);
    for (const sx of [-1, 1]) addBeam(chairB, [sx * 0.19, -0.18, 0], [sx * 0.2, -0.22, 0.92], 0.018, paint, 4);
    const rb = (x0, y0, z0, x1, y1, z1, col) => { const g = new Frame2D(0, 0, 0, 0); g.box(chairB, x0, y0, z0, x1, y1, z1, col, 1); };
    rb(-0.21, -0.2, 0.41, 0.21, 0.2, 0.455, paint);
    rb(-0.19, -0.18, 0.455, 0.19, 0.18, 0.47, C.cane);
    for (const y of [0.17, -0.18]) rb(-0.19, y - 0.012, 0.14, 0.19, y + 0.012, 0.165, paint);
    for (const x of [-0.19, 0.19]) rb(x - 0.012, -0.18, 0.14, x + 0.012, 0.17, 0.165, paint);
    for (const z of [0.62, 0.74, 0.86]) {
      const yy = -0.2 - (z - 0.45) * 0.045;
      rb(-0.19, yy - 0.012, z - 0.03, 0.19, yy + 0.012, z + 0.03, paint);
    }
    for (const sx of [-1, 1]) lathe(chairB, sx * 0.2, -0.22, 0.92, [[0.024, 0], [0.026, 0.02], [0, 0.04]], 6, paint);
  }
  // round table setting: pedestal, white cloth to the knee, peacock runner, vase of flowers, two chai cups, a plate
  const tableB = makeBucket();
  {
    lathe(tableB, 0, 0, 0, [[0.26, 0], [0.26, 0.02], [0.1, 0.05], [0.045, 0.1], [0.04, 0.6], [0.07, 0.68], [0.12, 0.72]], 10, C.iron);
    lathe(tableB, 0, 0, 0, [[0.52, 0.47], [0.515, 0.52], [0.49, 0.7], [0.476, 0.742], [0.462, 0.751], [0.3, 0.752], [0, 0.753]], 18, (i) => (i === 0 ? mul(C.linen, 0.88) : C.linen));
    const g = new Frame2D(0, 0, 0, 0);
    g.box(tableB, -ROUND_R - 0.02, -0.11, TABLE_H, ROUND_R + 0.02, 0.11, TABLE_H + 0.004, C.peacock, 1);
    g.box(tableB, ROUND_R + 0.005, -0.11, TABLE_H - 0.16, ROUND_R + 0.02, 0.11, TABLE_H, C.peacock, 1);
    g.box(tableB, -ROUND_R - 0.02, -0.11, TABLE_H - 0.16, -ROUND_R - 0.005, 0.11, TABLE_H, C.peacock, 1);
    lathe(tableB, 0, 0, TABLE_H + 0.004, [[0.03, 0], [0.05, 0.04], [0.045, 0.1], [0.022, 0.14], [0.028, 0.16]], 8, (i) => (i === 2 ? C.white : C.peacock));
    for (let k = 0; k < 5; k++) { const a = k * 1.26; lathe(tableB, Math.cos(a) * 0.035, Math.sin(a) * 0.035, TABLE_H + 0.17 + (k % 2) * 0.03, [[0.001, -0.02], [0.03, 0], [0.025, 0.02], [0, 0.03]], 5, k % 3 ? C.boug : C.jasmine); }
    for (const [x, y] of [[0.24, 0.2], [-0.24, -0.2]]) {
      lathe(tableB, x, y, TABLE_H + 0.004, [[0.07, 0], [0.075, 0.008], [0, 0.012]], 12, C.white);
      lathe(tableB, x, y, TABLE_H + 0.016, [[0.028, 0], [0.042, 0.065], [0.038, 0.07]], 8, (i) => (i ? C.white : C.peacock));
    }
    lathe(tableB, -0.2, 0.22, TABLE_H + 0.004, [[0.12, 0], [0.125, 0.012], [0.11, 0.016], [0, 0.017]], 14, (i) => (i === 1 ? C.peacock : C.white));
    for (let k = 0; k < 3; k++) lathe(tableB, -0.2 + Math.cos(k * 2.1) * 0.04, 0.22 + Math.sin(k * 2.1) * 0.04, TABLE_H + 0.02, [[0.001, 0], [0.03, 0.008], [0.02, 0.022], [0, 0.025]], 5, k ? C.orange : C.lemon);
  }
  // baluster: lime-washed, turned (local origin at its foot)
  const balB = makeBucket();
  lathe(balB, 0, 0, 0.13, [[0.05, 0], [0.05, 0.04], [0.035, 0.08], [0.06, 0.26], [0.065, 0.33], [0.035, 0.5], [0.028, 0.6], [0.045, 0.66], [0.045, 0.71], [0.055, 0.73], [0.055, 0.77]], 7, C.white);
  const balPos = [];
  for (const [u0, v0, u1, v1] of railRuns) {
    const L = Math.hypot(u1 - u0, v1 - v0), n = Math.floor(L / 0.22);
    for (let k = 1; k < n; k++) {
      const u = u0 + ((u1 - u0) * k) / n, v = v0 + ((v1 - v0) * k) / n;
      if (pedestals.some(([pu, pv]) => Math.abs(pu - u) < 0.3 && Math.abs(pv - v) < 0.3)) continue;
      balPos.push(P(u, v, 0));
    }
  }

  // ---- cushions, lounge pillows, planters, lamp posts, jetty fittings -------------------------------------------------
  for (const s of [-1, 1]) {
    const U = s < 0 ? vu0 + 0.25 : vu1 - 0.25;
    for (let v = 5.05; v < 11.1; v += 1.55) {
      box(B.dPlain, U - s * 0.02, v, 0.42, U - s * 0.6, v + 1.5, 0.52, C.monsoon, 2);
      box(B.dPlain, U - s * 0.0, v + 0.1, 0.52, U - s * 0.16, v + 0.72, 0.92, (v * 7) % 2 > 1 ? C.peacock : C.white, 2);
      box(B.dPlain, U - s * 0.0, v + 0.78, 0.52, U - s * 0.16, v + 1.4, 0.9, (v * 7) % 2 > 1 ? C.white : C.vintage, 2);
    }
    for (const v of [6.6, 9.7]) { lat(B.dPlain, U - s * 1.05, v, 0, [[0.03, 0], [0.03, 0.42], [0.26, 0.42], [0.27, 0.45], [0.24, 0.46], [0, 0.46]], 12, (i) => (i < 2 ? C.iron : C.brass)); boxO(U - s * 1.05 - 0.27, v - 0.27, U - s * 1.05 + 0.27, v + 0.27, -0.2, 0.6); }
  }
  const pot = (u, v, w, h, r, col, plant) => {
    lat(B.dPlain, u, v, w, [[r * 0.62, 0], [r * 0.95, h * 0.85], [r * 1.05, h * 0.9], [r * 1.05, h], [r * 0.88, h * 0.94]], 8, col);
    if (plant === 'geranium') {
      for (let k = 0; k < 3; k++) addCrossedCard(B.card, ...P(u + (rnd() - 0.5) * r, v + (rnd() - 0.5) * r, w + h - 0.02), r * 2.4, r * 2.0, rnd() * 3, k ? C.geranium : C.leaf, 0.25);
    } else if (plant) leafFan(u, v, w + h * 0.9, plant);
  };
  // leaf fans (palms, monstera, lemon trees): solid diamond leaves on the wind sway material; uv.y = distance out
  function leafFan(u, v, w, kind) {
    const big = kind === 'palm' ? 1 : kind === 'lemon' ? 0.85 : 0.7;
    const n = kind === 'palm' ? 14 : kind === 'lemon' ? 46 : 11;
    const c0 = P(u, v, w);
    for (let k = 0; k < n; k++) {
      let base, dir, len, wid;
      if (kind === 'lemon') {
        const a = rnd() * Math.PI * 2, el = (rnd() - 0.3) * 1.2, rr = 0.25 + rnd() * 0.3;
        base = [c0[0] + Math.cos(a) * rr * Math.cos(el), c0[1] + Math.sin(a) * rr * Math.cos(el), c0[2] + 0.9 + Math.sin(el) * 0.35];
        dir = [Math.cos(a + 0.5), Math.sin(a + 0.5), (rnd() - 0.4) * 0.8]; len = 0.13; wid = 0.06;
      } else {
        const a = (k / n) * Math.PI * 2 + rnd() * 0.4, el = 0.35 + rnd() * 0.75;
        base = [c0[0], c0[1], c0[2]];
        dir = [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)]; len = (0.55 + rnd() * 0.3) * big; wid = kind === 'palm' ? 0.08 : 0.2;
      }
      const dl = Math.hypot(...dir); dir = dir.map((q) => q / dl);
      const side = [-dir[1], dir[0], 0], sl = Math.hypot(side[0], side[1]) || 1;
      const sx = side[0] / sl * wid, sy = side[1] / sl * wid;
      const tip = [base[0] + dir[0] * len, base[1] + dir[1] * len, base[2] + dir[2] * len - (kind === 'lemon' ? 0 : len * 0.25)];
      const mid = [base[0] + dir[0] * len * 0.45, base[1] + dir[1] * len * 0.45, base[2] + dir[2] * len * 0.45];
      const col = rnd() < 0.5 ? C.leaf : rnd() < 0.5 ? C.leafDark : C.leafLight;
      const l1 = [mid[0] + sx, mid[1] + sy, mid[2]], l2 = [mid[0] - sx, mid[1] - sy, mid[2]];
      const n1 = faceNormal(base, l1, tip), nn = n1[2] < 0 ? [-n1[0], -n1[1], -n1[2]] : n1;
      for (const [a, b] of [[l1, tip], [tip, l2]]) pushTri(B.leaf, base, a, b, nn, [0.5, 0], [0, 0.5], [1, 1], col);
    }
    if (kind === 'lemon') {
      for (let k = 0; k < 7; k++) { const a = rnd() * 6.28, rr = 0.2 + rnd() * 0.25; lathe(B.dPlain, c0[0] + Math.cos(a) * rr, c0[1] + Math.sin(a) * rr, c0[2] + 0.7 + rnd() * 0.45, [[0.001, 0], [0.035, 0.025], [0, 0.065]], 5, C.lemon); }
      addBeam(B.dPlain, c0, [c0[0], c0[1], c0[2] + 0.8], 0.03, C.teakDark, 5);
    }
  }
  // hall corners and the door: palms and monstera in big pots
  for (const [u, v, kind, col] of [[hu1 - T - 0.45, hv0 + T + 0.45, 'palm', C.terracotta], [hu1 - T - 0.45, hv1 - T - 0.6, 'monstera', C.peacock], [-6.0, hv0 + T + 0.45, 'monstera', C.monsoon], [hu0 + T + 0.45, hv1 - T - 0.5, 'palm', C.terracotta]]) {
    pot(u, v, 0, 0.55, 0.3, col, kind); boxO(u - 0.33, v - 0.33, u + 0.33, v + 0.33, -0.2, 1.0);
  }
  for (const s of [-1, 1]) { pot(s * 2.62, hv0 - 0.9, 0.57, 0.42, 0.2, C.terracotta, 'geranium'); }
  // geranium pots on the verandah pedestals, glazed urns at the jetty stair, lemon trees in the court
  pedestals.forEach(([u, v], i) => { if (i % 2 === 0) pot(u, v, 1.14, 0.26, 0.16, i % 4 ? C.terracotta : C.peacock, 'geranium'); });
  for (const s of [-1, 1]) pot(s * (ju1 + 0.6), vv1 - 0.6, 0, 0.7, 0.32, C.peacock, 'palm');
  for (const s of [-1, 1]) boxO(s * (ju1 + 0.6) - 0.35, vv1 - 0.95, s * (ju1 + 0.6) + 0.35, vv1 - 0.25, -0.2, 1.0);
  for (const [u, v] of [[cu0 + 1.0, -9.2], [cu0 + 1.0, -4.4], [-12.2, -9.6]]) { pot(u, v, CZ, 0.62, 0.34, C.terracotta, 'lemon'); boxO(u - 0.36, v - 0.36, u + 0.36, v + 0.36, G - 0.3, 1.0); }
  // lotus basin water, leaves and two flowers; the small bowl fountain on its pedestal
  {
    const p = P(LU, LV, CZ + 0.36);
    lathe(B.dPlain, p[0], p[1], p[2], [[1.21, 0], [0, 0.001]], 24, C.water);
    lathe(B.dPlain, p[0], p[1], CZ + F + 0.04, [[1.2, 0.3], [1.2, 0.0]], 24, C.peacock);
    for (let k = 0; k < 7; k++) { const a = rnd() * 6.28, rr = 0.45 + rnd() * 0.6; lathe(B.dPlain, p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr, p[2] + 0.005, [[0.16 + rnd() * 0.06, 0], [0, 0.004]], 9, C.leaf); }
    for (let k = 0; k < 2; k++) { const a = 1 + k * 2.7; lathe(B.dPlain, p[0] + Math.cos(a) * 0.7, p[1] + Math.sin(a) * 0.7, p[2] + 0.01, [[0.02, 0], [0.07, 0.05], [0.05, 0.09], [0, 0.07]], 8, C.lotus); }
    lat(B.dPlain, LU, LV, 0.21 + G, [[0.12, 0], [0.09, 0.3], [0.06, 0.55], [0.1, 0.6], [0.42, 0.68], [0.45, 0.74], [0.4, 0.74], [0.0, 0.72]], 16, (i) => (i === 7 ? C.water : C.white));
  }
  // lamp posts: Bhopal-style black iron posts with brass-capped lantern heads
  const lampPost = (u, v, w, h = 3.1) => {
    lat(B.dPlain, u, v, w, [[0.11, 0], [0.11, 0.22], [0.06, 0.3], [0.045, 0.7], [0.035, h - 0.5], [0.05, h - 0.45], [0.03, h - 0.42]], 6, C.iron);
    lat(B.glow, u, v, w + h - 0.42, [[0.11, 0], [0.13, 0.08], [0.13, 0.3], [0, 0.36]], 6, C.lantern);
    lat(B.dPlain, u, v, w + h - 0.08, [[0.15, 0], [0.12, 0.06], [0.03, 0.16], [0, 0.22]], 6, C.iron);
  };
  for (const s of [-1, 1]) lampPost(s * 2.62, hv0 - 0.22, 0.57, 2.7);
  for (const v of [-10.2, -0.9]) { lampPost(cu0 + 0.8, v, CZ); boxO(cu0 + 0.65, v - 0.15, cu0 + 0.95, v + 0.15, G - 0.3, 1.5); }
  // jetty: lantern post, bollards, a lifebuoy, mooring rope
  lampPost(ju1 - 0.15, jv1 - 0.18, JZ, 2.2);
  for (const v of [jv + 0.8, jv1 - 0.9]) lat(B.dPlain, ju1 - 0.15, v, JZ, [[0.07, 0], [0.06, 0.2], [0.09, 0.24], [0.08, 0.28], [0, 0.3]], 8, C.iron);
  {
    const ring = [];
    for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2; ring.push(P(ju0 + 0.08, jv + 1.6 + Math.cos(a) * 0.26, JZ + 0.62 + Math.sin(a) * 0.26)); }
    tube(B.dPlain, ring, 0.055, 6, C.white);
    for (const k of [0, 4, 8, 12]) tube(B.dPlain, [ring[k], ring[k + 1], ring[k + 2]], 0.058, 6, C.red);
    beam(B.dPlain, [ju0 + 0.05, jv + 1.6, JZ], [ju0 + 0.05, jv + 1.6, JZ + 0.95], 0.04, C.teakDark, 5);
  }
  // ---- kiosk fittings: counter top, juice jars, fruit crates, a striped awning --------------------------------------
  lat(B.dPlain, KU, KV, CZ + 1.06, [[1.5, 0], [1.55, 0.02], [1.55, 0.06], [1.2, 0.06]], 16, C.marble);
  for (let k = 0; k < 4; k++) { const a = -0.9 + k * 0.5; lat(B.dPlain, KU + Math.cos(a) * 1.3, KV + Math.sin(a) * 1.3, CZ + 1.12, [[0.08, 0], [0.09, 0.02], [0.09, 0.26], [0.06, 0.3], [0, 0.31]], 8, (i) => (i < 3 ? [C.orange, C.lime2, C.lemon, C.geranium][k] : C.steel)); }
  for (let k = 0; k < 10; k++) { const a = 1.7 + k * 0.12; lat(B.dPlain, KU + Math.cos(a) * 1.3, KV + Math.sin(a) * 1.3, CZ + 1.12, [[0.001, 0], [0.035, 0.012], [0.04, 0.04], [0.025, 0.07], [0, 0.075]], 6, k % 3 ? C.orange : C.lime2); }
  lat(B.glow, KU, KV, CZ + 2.4, [[0.001, 0], [0.08, 0.02], [0.08, 0.1], [0, 0.12]], 8, C.lantern);

  // ---- bougainvillea: rafters with leaf masses and magenta sprays over the pergola, cascading at the front ----------
  for (let u = pu0 + 0.3; u < pu1; u += 0.62) beam(B.dTeak, [u, COLV + 0.3, 3.86], [u, pv1 + 0.3, PW + 0.32], 0.05, C.teak, 4);
  const bougClump = (cx, cy, cz, spread, nLeaves, nSprays, droop = false) => {
    for (let k = 0; k < nLeaves; k++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * spread;
      const base = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, cz + (rnd() - 0.3) * 0.25 - (droop ? rnd() * 0.9 : 0)];
      const d = rnd() * Math.PI * 2, len = 0.18 + rnd() * 0.12;
      const tip = [base[0] + Math.cos(d) * len, base[1] + Math.sin(d) * len, base[2] + (rnd() - 0.5) * 0.16];
      const sx = -Math.sin(d) * 0.075, sy = Math.cos(d) * 0.075;
      const mid = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2, (base[2] + tip[2]) / 2 + 0.02];
      const q = rnd(), col = q < 0.3 ? C.leaf : q < 0.45 ? C.leafDark : q < 0.8 ? C.boug : C.bougPink;
      pushTri(B.leaf, base, [mid[0] + sx, mid[1] + sy, mid[2]], tip, UP, [0.5, 0], [0, 0.5], [0.5, 1], col);
      pushTri(B.leaf, base, tip, [mid[0] - sx, mid[1] - sy, mid[2]], UP, [0.5, 0], [0.5, 1], [1, 0.5], col);
    }
    for (let k = 0; k < (droop ? 0 : nSprays); k++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * spread;
      addCrossedCard(B.card, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, cz - 0.05, 0.5 + rnd() * 0.3, 0.35 + rnd() * 0.2, rnd() * 3, rnd() < 0.7 ? C.bougPink : C.boug, 0.2);
    }
  };
  for (let u = pu0 + 0.5; u < pu1; u += 1.1) {
    for (let v = pv0 + 0.6; v < pv1; v += 1.1) {
      if (rnd() < 0.32) continue;
      const t = (v - COLV) / (pv1 - COLV), w = 3.86 + (PW + 0.32 - 3.86) * Math.min(1, Math.max(0, t)) + 0.12;
      const p = P(u + (rnd() - 0.5) * 0.5, v + (rnd() - 0.5) * 0.5, w);
      bougClump(p[0], p[1], p[2], 0.6, 10, 2);
    }
  }
  for (let u = pu0; u <= pu1 + 0.01; u += 0.95) { const p = P(u + (rnd() - 0.5) * 0.3, pv1 + 0.12, PW + 0.25); bougClump(p[0], p[1], p[2], 0.35, 11, 0, true); }
  for (const u of pillarU) { for (let w = 0.4; w < PW; w += 0.45) { const a = w * 2.4 + u; const p = P(u + Math.cos(a) * 0.24, pv1 + Math.sin(a) * 0.24, w); bougClump(p[0], p[1], p[2], 0.18, 4, 1); } }
  // climbers on the street facade corners and round the kiosk
  for (const s of [-1, 1]) {
    for (let w = 0.3; w < 4.6; w += 0.5) { const p = P(s * (hu1 - 0.5) + (rnd() - 0.5) * 0.6, hv0 - 0.12, w); bougClump(p[0], p[1], p[2], 0.35, 5, 1); }
    for (let k = 0; k < 6; k++) { const p = P(s * (hu1 - 1.4) + k * s * 0.32, hv0 - 0.15, 4.7 - k * 0.08); bougClump(p[0], p[1], p[2], 0.3, 8, 0, true); }
  }
  for (let k = 0; k < 8; k++) { const a = 0.4 + k * 0.42; const p = P(KU + Math.cos(a) * 1.48, KV + Math.sin(a) * 1.48, 2.6 + G); bougClump(p[0], p[1], p[2], 0.25, 7, 0, true); }

  // ---- cloth: parasols, sheer pergola curtains, the back-street awnings, lake-arch curtains (uv.x = how free) -----
  const parasolAt = [];
  tables.forEach(([u, v], ti) => { if (v > pv1 + 0.5 || (v > LD && Math.abs(u) > pu1 + 0.5)) parasolAt.push([u, v, ti]); });
  for (const [u, v, ti] of parasolAt) {
    const top = 2.55, rim = 2.12, R = 1.35, n = 8;
    beam(B.dPlain, [u, v, 0], [u, v, top + 0.12], 0.024, C.teakDark, 5);
    lat(B.dPlain, u, v, top + 0.08, [[0.035, 0], [0.04, 0.05], [0, 0.11]], 6, C.brass);
    const ap = P(u, v, top);
    for (let k = 0; k < n; k++) {
      const a0 = ((k + 0.5 * (ti % 2)) / n) * Math.PI * 2, a1 = ((k + 1 + 0.5 * (ti % 2)) / n) * Math.PI * 2, am = (a0 + a1) / 2;
      const col = k % 2 ? C.linen : C.vintage;
      const r0 = P(u + Math.cos(a0) * R, v + Math.sin(a0) * R, rim), r1 = P(u + Math.cos(a1) * R, v + Math.sin(a1) * R, rim);
      const rm = P(u + Math.cos(am) * R * 0.98, v + Math.sin(am) * R * 0.98, rim + 0.04);
      const n1 = faceNormal(ap, r0, rm), nUp = n1[2] < 0 ? [-n1[0], -n1[1], -n1[2]] : n1;
      for (const [a, b] of [[r0, rm], [rm, r1]]) pushTri(B.cloth, ap, a, b, nUp, [0, 0], [1, 0], [1, 1], col);
      const d0 = P(u + Math.cos(a0) * R, v + Math.sin(a0) * R, rim - 0.16), d1 = P(u + Math.cos(a1) * R, v + Math.sin(a1) * R, rim - 0.16);
      quad(B.cloth, r0, r1, d1, d0, col, dirL(Math.cos(am), Math.sin(am)), [[1, 0], [1, 0], [1, 1], [1, 1]]);
      addBeam(B.dPlain, [ap[0], ap[1], ap[2] - 0.35], [(r0[0] * 0.55 + ap[0] * 0.45), (r0[1] * 0.55 + ap[1] * 0.45), rim + 0.12], 0.008, C.teakDark, 3);
    }
  }
  // sheer white curtains tied back inside each lake arch
  const curtain = (fr, s0, s1, tAt, wTop, hgt, tie, out, col) => {
    const cols = 6, rows = 7, hint = tDir(fr, out);
    const pt = (i, j) => {
      const fx = i / cols, fy = j / rows, w = wTop - fy * hgt;
      const pinch = Math.exp(-(((w - tie) / 0.35) ** 2));
      const sMid = s0 + (s1 - s0) * 0.2;
      const s = s0 + (s1 - s0) * fx + (sMid - (s0 + (s1 - s0) * fx)) * pinch * 0.8;
      return fr.pt(s, tAt + out * (0.03 + Math.sin(fx * Math.PI * 4) * 0.035 * (1 - pinch * 0.7)), w);
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      const uvs = [[j / rows, 0], [j / rows, 0], [(j + 1) / rows, 1], [(j + 1) / rows, 1]];
      quad(B.cloth, a, b, c, d, col, hint, uvs);
    }
  };
  for (const o of lakeOpen) for (const s of [-1, 1]) {
    const e = o.c + s * (o.w / 2);
    curtain(f, e + s * 0.02, e + s * 0.5, hv1 - T, 3.25, 3.2, 1.05, -1, C.linen);
    beam(B.dPlain, [e + s * 0.6, hv1 - T - 0.07, 3.27], [e - s * 0.1, hv1 - T - 0.07, 3.27], 0.015, C.brass, 4);
  }
  // striped awnings over the street windows
  for (const o of backOpen.filter((q) => !q.door)) {
    const l = o.c - o.w / 2 - 0.25, r = o.c + o.w / 2 + 0.25, w0 = o.crown + 0.2, depth = 0.9, drop = 0.55, n = 6;
    for (let k = 0; k < n; k++) {
      const a = l + ((r - l) * k) / n, b = l + ((r - l) * (k + 1)) / n, col = k % 2 ? C.linen : C.monsoon;
      quad(B.cloth, P(a, hv0, w0), P(b, hv0, w0), P(b, hv0 - depth, w0 - drop), P(a, hv0 - depth, w0 - drop), col, UP, [[0, 0], [0, 0], [1, 1], [1, 1]]);
      quad(B.cloth, P(a, hv0 - depth, w0 - drop), P(b, hv0 - depth, w0 - drop), P(b, hv0 - depth, w0 - drop - 0.18), P(a, hv0 - depth, w0 - drop - 0.18), col, dirL(0, -1), [[1, 0], [1, 0], [1, 1], [1, 1]]);
    }
    for (const u of [l, r]) beam(B.dPlain, [u, hv0, w0 - 0.65], [u, hv0 - depth, w0 - drop], 0.012, C.iron, 3);
  }
  // kiosk awning skirt (scalloped stripe round the dome base)
  for (let k = 0; k < 24; k++) {
    const a0 = (k / 24) * Math.PI * 2, a1 = ((k + 1) / 24) * Math.PI * 2, rr = 1.64, z0 = CZ + 2.52, col = k % 2 ? C.linen : C.peacock;
    const p0 = P(KU + Math.cos(a0) * rr, KV + Math.sin(a0) * rr, z0), p1 = P(KU + Math.cos(a1) * rr, KV + Math.sin(a1) * rr, z0);
    const q0 = P(KU + Math.cos(a0) * rr, KV + Math.sin(a0) * rr, z0 - 0.26), q1 = P(KU + Math.cos(a1) * rr, KV + Math.sin(a1) * rr, z0 - 0.26);
    quad(B.cloth, q0, q1, p1, p0, col, dirL(Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)), [[1, 1], [1, 1], [0, 0], [0, 0]]);
  }

  // ---- string lights over the open deck, lanterns in the arcade (glow) ------------------------------------------------
  const poles = [[vu0 + 0.12, vv1 - 0.12], [-7, vv1 - 0.12], [ju0 - 0.45, vv1 - 0.12], [ju1 + 0.45, vv1 - 0.12], [7, vv1 - 0.12], [vu1 - 0.12, vv1 - 0.12], [vu0 + 0.12, LD + 0.3], [vu1 - 0.12, LD + 0.3]];
  const poleTop = (i) => P(poles[i][0], poles[i][1], 3.25);
  for (let i = 0; i < poles.length; i++) {
    const [u, v] = poles[i];
    const ped = pedestals.find(([pu, pv]) => Math.abs(pu - u) < 0.6 && Math.abs(pv - v) < 0.6);
    const [uu, vv] = ped || [u, v], w0 = ped ? 1.14 : 1.04;
    lat(B.dPlain, uu, vv, w0, [[0.06, 0], [0.035, 0.1], [0.03, 2.0], [0.05, 2.05], [0.03, 2.12]], 5, C.iron);
    lat(B.glow, uu, vv, w0 + 2.12, [[0.09, 0], [0.11, 0.06], [0.11, 0.24], [0, 0.28]], 6, C.lantern);
    lat(B.dPlain, uu, vv, w0 + 2.38, [[0.12, 0], [0.04, 0.1], [0, 0.16]], 6, C.iron);
    poles[i] = [uu, vv];
  }
  const pierTop = (u) => P(u, pv1, PW + 0.28);
  const strings = [[poleTop(0), poleTop(1)], [poleTop(1), poleTop(2)], [poleTop(3), poleTop(4)], [poleTop(4), poleTop(5)], [poleTop(6), poleTop(0)], [poleTop(7), poleTop(5)],
    [poleTop(6), pierTop(pu0)], [poleTop(0), pierTop(pu0)], [poleTop(1), pierTop(-4)], [poleTop(2), pierTop(-4)], [poleTop(3), pierTop(4)], [poleTop(4), pierTop(4)], [poleTop(5), pierTop(pu1)], [poleTop(7), pierTop(pu1)]];
  let bulbs = 0;
  for (const [a, b] of strings) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), drop = 0.12 + L * 0.035, n = Math.max(3, Math.round(L / 0.55));
    const pts = [];
    for (let k = 0; k <= 8; k++) pts.push(sag(a, b, k / 8, drop));
    tube(B.dPlain, pts, 0.006, 3, C.iron);
    for (let k = 1; k < n; k++) {
      const q = sag(a, b, k / n, drop);
      lathe(B.glow, q[0], q[1], q[2] - 0.09, [[0.001, 0], [0.03, 0.035], [0.008, 0.09]], 4, C.bulb);
      bulbs++;
    }
  }
  // arcade lanterns: brass and amber glass, one in every arch
  for (let i = 0; i < colU.length - 1; i++) {
    const u = (colU[i] + colU[i + 1]) / 2, v = COLV, w0 = 2.55;
    beam(B.dPlain, [u, v, 3.62], [u, v, w0 + 0.44], 0.008, C.brass, 3);
    lat(B.dPlain, u, v, w0, [[0.1, 0], [0.12, 0.02], [0.03, 0.05]], 6, C.brass);
    lat(B.glow, u, v, w0 + 0.04, [[0.08, 0], [0.11, 0.1], [0.11, 0.24], [0, 0.33]], 6, C.lantern);
    lat(B.dPlain, u, v, w0 + 0.34, [[0.1, 0], [0.04, 0.08], [0.02, 0.1]], 6, C.brass);
  }

  // =====================================================================================================================
  // 3. MESHES
  // =====================================================================================================================
  const geometries = [], materials = [], textures = [], staticMeshes = [];
  const own = (m) => { materials.push(m); return m; };
  const plain = (params) => own(new THREE.MeshStandardMaterial({ vertexColors: true, ...params }));
  // the districts' own lime-wash / limestone / teak (same maps, same merged draws); a stand-in when they are absent
  const distMesh = (name) => (lc?.districts?.group?.children || []).find((o) => o.name === name && o.isMesh && o.material?.isMeshStandardMaterial) || null;
  const neutral = (kind, rough, ns, name) => {
    const t = getNeutralTex(viewer, kind);
    const m = plain({ map: t?.map || null, normalMap: t?.normalMap || null, roughnessMap: t?.roughnessMap || null, normalScale: new THREE.Vector2(ns, ns), roughness: rough, envMapIntensity: 0.9 });
    m.name = name;
    return m;
  };
  const wwLike = distMesh('vlc-dist-whitewash'), stoneLike = distMesh('vlc-dist-limestone'), teakLike = distMesh('vlc-dist-teak');
  const wwMat = wwLike?.material || neutral('render', 0.84, 0.45, 'dream-neel-whitewash');
  const stoneMat = stoneLike?.material || neutral('stone', 0.68, 0.65, 'dream-neel-limestone');
  const teakMat = teakLike?.material || neutral('wood', 0.56, 0.65, 'dream-neel-teak');
  const shellPlain = plain({ roughness: 0.42 });
  shellPlain.name = 'dream-neel-paint';
  // detail: share the vertices of each face (indexed), and drop uv where the material reads none (8 bytes a vertex)
  const lean = (geo, keepUV = false) => { if (!keepUV) geo.deleteAttribute('uv'); const m = mergeVertices(geo, 1e-5); geo.dispose(); m.computeBoundingSphere(); return m; };
  const addMesh = (bk, name, mat, parent, like = null, { shadow = true, receive = true, slim = false } = {}) => {
    if (!bk.pos.length) return null;
    const geo = slim ? lean(buildBucketGeo(bk), slim === 'uv') : buildBucketGeo(bk);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = receive;
    matchBatch(mesh, like);
    if (lc?._stub && mat.alphaTest > 0) mesh.receiveShadow = false;
    geometries.push(geo); parent.add(mesh);
    if (parent === group) staticMeshes.push(mesh);
    return mesh;
  };
  addMesh(B.ww, 'dream-neel-whitewash', wwMat, group, wwLike);
  addMesh(B.stone, 'dream-neel-limestone', stoneMat, group, stoneLike);
  addMesh(B.teak, 'dream-neel-teak', teakMat, group, teakLike);
  addMesh(B.plain, 'dream-neel-paint', shellPlain, group);

  // detail
  const dPlainMat = plain({ roughness: 0.5 });
  dPlainMat.name = 'dream-neel-detail';
  addMesh(B.dPlain, 'dream-neel-detail', dPlainMat, detail, null, { shadow: false, slim: true });
  addMesh(B.dTeak, 'dream-neel-joinery', teakMat, detail, null, { shadow: false, slim: 'uv' });
  // tiles + painted boards: one atlas; uv.x < DECAL / 2 repeats the azulejo block, beyond it addresses the painted half
  const atlasTex = makeAtlas(neel);
  if (atlasTex) textures.push(atlasTex);
  const atlasMat = plain({ map: atlasTex, roughness: 0.36, envMapIntensity: 0.8 });
  atlasMat.name = 'dream-neel-tiles';
  const TU = TILE_PX / ATLAS_W;
  chainCompile(atlasMat, 'dream-neel-atlas', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  bool _nDecal = vMapUv.x >= ${(DECAL / 2).toFixed(1)};
  vec2 _nUv = _nDecal ? vec2(vMapUv.x - ${DECAL.toFixed(1)}, vMapUv.y) : vec2(fract(vMapUv.x * ${TILE_REP.toFixed(1)}) * ${TU.toFixed(5)}, fract(vMapUv.y));
  vec2 _nDx = _nDecal ? dFdx(vMapUv) : dFdx(vMapUv) * vec2(${(TU * TILE_REP).toFixed(5)}, 1.0);
  vec2 _nDy = _nDecal ? dFdy(vMapUv) : dFdy(vMapUv) * vec2(${(TU * TILE_REP).toFixed(5)}, 1.0);
  diffuseColor *= textureGrad(map, _nUv, _nDx, _nDy);
#endif`);
  });
  addMesh(B.atlas, 'dream-neel-tiles', atlasMat, detail, null, { shadow: false });
  const clothMat = plain({ roughness: 0.8, side: THREE.DoubleSide });
  clothMat.name = 'dream-neel-cloth';
  if (shared) patchWindCloth(clothMat, shared, { amp: 0.05, freq: 4.2, pinMode: 'uvx' });
  addMesh(B.cloth, 'dream-neel-cloth', clothMat, detail, null, { shadow: true, slim: 'uv' });
  const leafMat = own(swayMaterial(lc, shared, 'dream-neel-leaves', { roughness: 0.82, translucency: 0.3, swayAmp: 0.05, droopWeight: 0 }));
  leafMat.side = THREE.DoubleSide;
  addMesh(B.leaf, 'dream-neel-leaves', leafMat, detail, null, { shadow: false, slim: 'uv' });
  const spray = sprayMaterial(lc, shared);
  materials.push(...spray.owned.filter((m) => m.isMaterial));
  for (const t of spray.owned) if (t.isTexture) textures.push(t);
  addMesh(B.card, 'dream-neel-sprays', spray.material, detail, null, { shadow: false, slim: 'uv' });
  const glowMat = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0 }));
  glowMat.name = 'dream-neel-glow';
  chainCompile(glowMat, 'dream-neel-glow', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;');
  });
  addMesh(B.glow, 'dream-neel-glow', glowMat, detail, null, { shadow: false, slim: true });
  // instanced: balusters, chairs, round table settings
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
  const instanced = (bk, list, mat, name, shadow) => {
    if (!list.length) return null;
    const geo = lean(buildBucketGeo(bk));
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([p, a], i) => { m4.compose(v4.copy(s2t(p[0], p[1], p[2])), q4.setFromAxisAngle(Y, a), s4); mesh.setMatrixAt(i, m4); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = true;
    geometries.push(geo); detail.add(mesh);
    return mesh;
  };
  const balMat = plain({ roughness: 0.8 });
  balMat.name = 'dream-neel-balusters';
  instanced(balB, balPos.map((p) => [p, 0]), balMat, 'dream-neel-balusters', false);
  const furnMat = plain({ roughness: 0.55 });
  furnMat.name = 'dream-neel-furniture';
  instanced(chairB, seats.map((st) => [[st.x, st.y, st.z], st.yaw]), furnMat, 'dream-neel-chairs', true);
  const roundIdx = tables.map((t, i) => i).filter((i) => tables[i][2] !== 'square');
  instanced(tableB, roundIdx.map((i) => [f.pt(tables[i][0], tables[i][1], 0), yaw + i * 1.37]), furnMat, 'dream-neel-tables', true);

  // ---- [E] seats for the player -------------------------------------------------------------------------------------
  const interactables = [];
  for (const s of neel.seats || []) {
    const st = seats.find((q) => q.table === s.table && q.chair === s.chair);
    if (!st) continue;
    const a = Math.atan2(st.v - tables[s.table][1], st.u - tables[s.table][0]);
    const sp = s2t(st.x, st.y, st.z + 0.005), stand = s2t(...P(st.u + Math.cos(a) * 0.55, st.v + Math.sin(a) * 0.55, 0));
    const seat = { id: s.id, label: s.label, position: sp, pos: sp, standPos: stand, floor: 0, seatH: SEAT_H, seatTop: SEAT_H, yaw: st.yaw, style: 'chair', roomId: neel.id, outdoor: true, indoorView: false };
    interactables.push({ id: `${s.id}-sit`, pos: [st.x, st.y, st.z], radius: 1.6, label: `Sit at the ${s.label.toLowerCase()}`, enabled: () => !lc?.seated && typeof lc?.sitOnSeat === 'function', onUse: () => lc?.sitOnSeat?.(seat) });
  }

  // ---- collision geometry ---------------------------------------------------------------------------------------
  const geoOf = (arr) => { if (!arr.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); return g; };
  const walkGeometry = geoOf(walk), obstacleGeometry = geoOf(obst);

  // ---- lights ---------------------------------------------------------------------------------------------------------
  const lightDefs = [], lightNight = [], lightDay = [];
  const light = (u, v, w, color, distance, night, day = 0, priority = 0.6) => {
    lightDefs.push({ pos: s2t(...P(u, v, w)), color, distance, decay: 1.4, intensity: 0, priority });
    lightNight.push(night); lightDay.push(day);
  };
  light(-5, (hv0 + hv1) / 2, 3.4, 0xffdcae, 15, 9, 4.5, 0.7);
  light(5, (hv0 + hv1) / 2, 3.4, 0xffdcae, 15, 9, 4.5, 0.7);
  light(0, LD / 2, 3.1, 0xffcf8a, 14, 7, 0);
  light(-7, 9.6, 2.8, 0xffc77a, 13, 8, 0);
  light(7, 9.6, 2.8, 0xffc77a, 13, 8, 0);
  light(KU, KV + 1.6, 2.4 + G, 0xffc77a, 10, 5, 0, 0.5);
  const LIGHT = { golden: 0.25, sunset: 0.6, dusk: 0.92, night: 1.0, aurora: 0.95 };
  const DAY = { day: 1.0, overcast: 1.0, golden: 0.8, sunset: 0.55, dusk: 0.2, night: 0.1, aurora: 0.1 };
  const GLOW = { day: 0.25, overcast: 0.5, golden: 1.0, sunset: 2.4, dusk: 4.2, night: 4.6, aurora: 4.4 };

  // ---- per frame: distance cull of the whole detail layer (hysteresis); glow eases to the grade ---------------------
  const centre = s2t(...P(0, 0, 2));
  let prewarm = false, near = true, glow = 0, glowTarget = GLOW.day;
  const cull = (cam) => {
    const d = cam ? cam.position.distanceTo(centre) : 0;
    const want = d < (near ? DETAIL_FAR : DETAIL_NEAR);
    if (want !== near) near = want;
    const vis = prewarm || near;
    if (detail.visible === vis) return;
    detail.visible = vis;
    // leaving the café: give the GPU buffers back at once (three.js re-uploads them from the CPU arrays on return)
    if (!vis) detail.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  };
  cull(viewer?.camera);

  const bucketTris = Object.fromEntries(Object.entries(B).map(([k, bk]) => [k, bk.pos.length / 9]));
  const counts = { bucketTris, walkTris: walk.length / 9, obstacleTris: obst.length / 9, balusters: balPos.length, chairs: seats.length, tables: tables.length, parasols: parasolAt.length, bulbs, lights: lightDefs.length };
  const trisOf = (o) => (o.geometry?.attributes?.position ? (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 : 0);

  return {
    group,
    walkGeometry,
    obstacleGeometry,
    lightDefs,
    interactables,
    anchors: { entrance: neel.entrance, verandah: P(0, 9, 0), hall: P(0, -5.5, 0) },
    detailVisible: () => detail.visible,
    update(dt, time, state) {
      cull(state?.camera || viewer?.camera);
      if (glow !== glowTarget) {
        glow += (glowTarget - glow) * Math.min(1, (dt || 0.016) * 3);
        if (Math.abs(glow - glowTarget) < 0.01) glow = glowTarget;
        glowMat.emissiveIntensity = glow;
      }
    },
    updateLighting(grade, rain, state) {
      const k = LIGHT[grade] ?? (state?.dark ? 1 : 0), kd = DAY[grade] ?? 1;
      for (let i = 0; i < lightDefs.length; i++) lightDefs[i].intensity = lightNight[i] * k + lightDay[i] * kd;
      glowTarget = (GLOW[grade] ?? (state?.dark ? 4.4 : 0.25)) + (rain || 0) * 0.6;
    },
    setPrewarmVisible(on) {
      prewarm = Boolean(on);
      cull(viewer?.camera);
    },
    telemetry() {
      let detailTris = 0, instTris = 0, draws = 0;
      detail.traverse((o) => { if (!o.isMesh) return; draws++; if (o.isInstancedMesh) instTris += trisOf(o) * o.count; else detailTris += trisOf(o); });
      return { ...counts, shellTris: staticMeshes.reduce((n, m) => n + trisOf(m), 0), detailTris, instTris, detailDraws: draws, detailVisible: detail.visible, sharedWhitewash: Boolean(wwLike), glow: Number(glow.toFixed(2)) };
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of staticMeshes) m.geometry?.dispose();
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
