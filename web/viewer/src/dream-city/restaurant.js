// Dream Lake City — Café Neel Sarovar, a calm modern-minimal lakeside pavilion on the Bhojtal south promenade (see
// ./index.js for the module contract). Warm-white lime-plaster volumes under thin floating flat roofs, a glazed
// clerestory band, tall slender openings in fine vintage-blue steel, and a roof garden under a timber-slat pergola.
// The lake front opens through five glazed bays onto a slim-columned loggia and a very large teak verandah on piles:
// dining under a slat pergola, a long communal table and lake-edge rounds under flat canvas shades, a lounge with
// tensile sails at each end, string lights, low lanterns and a stair down to the jetty. One deep peacock blue is the
// hero accent (front doors, the counter feature wall, cushions); dusty vintage blue for joinery and chairs, monsoon
// blue-grey for textiles, warmed by honey teak, cane, brass, terracotta, linen and plants. A light Indic touch at the
// door: a marigold toran, a brass urli with floating flowers, a rangoli inlay and a tulsi planter. Flat roofs and
// flat-lintel openings only (no domes or pointed arches). Chai, coffee, fresh juices and food; no bar.
//
// Draw plan. The shell (walls, roofs, glass, loggia, pergola, decks, rails, juice pavilion, basin) is direct children of
// the group, drawn with the districts' own whitewash / limestone / teak materials plus one paint material, so the city's
// static merge folds it into batches (always resident, casts shadows). Everything else lives in one detail sub-group
// shown only within ~100 m of the café (with hysteresis); hidden, the city's GPU residency hands its buffers back.
// Detail is ten draws: plain, teak, metal, tiles + painted boards (one atlas), wind cloth, swaying leaves, flower
// sprays, glow, and two instanced meshes (chairs, round table settings). The diners and staff are Dream cast residents
// (./cast.js) that sit on these chairs; neelSeats() below is the one source of their positions.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Frame2D, addBeam, addSphere, buildBucketGeo, faceNormal, makeBucket, pushTri, s2t } from '../lake-city/geo.js';
import { addCrossedCard, calibratedRgb, chainCompile, getNeutralTex, patchWindCloth } from '../lake-city/pbr.js';
import { mulberry32 } from '../util.js';
import { matchBatch, sprayMaterial, swayMaterial } from './botanical.js';
import { DL } from './veg-atlas.js';
import { buildDreamClump, buildDreamSpecies } from './veg-species.js';

const C = {
  white: calibratedRgb('#f6f1e7'), whiteShade: calibratedRgb('#e9e1d3'), plaster: calibratedRgb('#f1e9dc'),
  stone: calibratedRgb('#e6dccb'), stoneWarm: calibratedRgb('#d8c9b0'), stoneDark: calibratedRgb('#a39581'), terrazzo: calibratedRgb('#dccdb4'),
  roofPaver: calibratedRgb('#cfc5b4'),
  vintage: calibratedRgb('#5f7f9c'), vintageDeep: calibratedRgb('#46627c'), monsoon: calibratedRgb('#8597a6'), monsoonDeep: calibratedRgb('#56697a'),
  peacock: calibratedRgb('#0f5f6e'), peacockSoft: calibratedRgb('#1d7584'), peacockDeep: calibratedRgb('#0b4a56'), indigo: calibratedRgb('#2c3f63'),
  glass: calibratedRgb('#33454f'), glassIn: calibratedRgb('#c9d8de'), sky: calibratedRgb('#a9c6d6'),
  teak: calibratedRgb('#b07a45'), teakHoney: calibratedRgb('#c08a52'), deck: calibratedRgb('#b4844f'), teakDark: calibratedRgb('#6b4528'), deckGap: calibratedRgb('#3a2818'),
  oak: calibratedRgb('#c9a273'), cane: calibratedRgb('#d1b07c'), rattan: calibratedRgb('#c49a62'), linen: calibratedRgb('#f2ece0'), oatmeal: calibratedRgb('#e2d6c0'),
  terracotta: calibratedRgb('#b4643c'), clay: calibratedRgb('#9a5232'), brass: calibratedRgb('#c99c3e', 1, 0.02, 0.9), bronze: calibratedRgb('#8a6a3a'),
  iron: calibratedRgb('#2a2c2e'), charcoal: calibratedRgb('#3a3d40'), steel: calibratedRgb('#b4b8ba'), marble: calibratedRgb('#efebe3'),
  leaf: calibratedRgb('#4b7a33'), leafDark: calibratedRgb('#35582a'), leafLight: calibratedRgb('#6f9a44'), olive: calibratedRgb('#7d8f62'), oliveDark: calibratedRgb('#5d6e48'),
  grass: calibratedRgb('#9aa86a'), grassDry: calibratedRgb('#c2b37a'), tulsi: calibratedRgb('#4f7f3a'),
  boug: calibratedRgb('#d2307e'), bougPink: calibratedRgb('#e8679f'), bougDeep: calibratedRgb('#b0225f'), geranium: calibratedRgb('#d0352c'), jasmine: calibratedRgb('#f5f2e8'),
  marigold: calibratedRgb('#f0a020'), marigoldDeep: calibratedRgb('#e2741a'), mango: calibratedRgb('#3f7a2e'),
  orange: calibratedRgb('#e5892a'), lemon: calibratedRgb('#e6c23a'), lime2: calibratedRgb('#8fb23c'), lotus: calibratedRgb('#ec9fbc'),
  water: calibratedRgb('#2f5660'), rope: calibratedRgb('#b49a6a'), red: calibratedRgb('#b8342c'),
  bulb: [1.0, 0.8, 0.52], lantern: [1.0, 0.7, 0.36], pendant: [1.0, 0.84, 0.6], diya: [1.0, 0.62, 0.26],
  winGlow: [0.2, 0.15, 0.1], clerGlow: [0.24, 0.18, 0.12], sconce: [1.0, 0.78, 0.5],
};
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const ROUND_R = 0.46, CHAIR_R_ROUND = 0.68, CHAIR_R_SQUARE = 0.6, TABLE_H = 0.75, SEAT_H = 0.46;
const DETAIL_NEAR = 96, DETAIL_FAR = 110;   // detail shown inside NEAR, hidden beyond FAR (metres from the café)

/**
 * Chairs of the café in plan coordinates: { x, y, z (floor), yaw (cast convention: atan2(-fx, fy) towards the
 * table), seatH, tableZ, table, chair }. Shared by the café builder and the Dream cast (seated diners).
 * Round / square tables carry chair bearings; long tables carry [du, dv] chair offsets (each faces across the table);
 * lounge tables have no chairs.
 */
export function neelSeats(neel) {
  if (!neel) return [];
  const f = new Frame2D(neel.center[0], neel.center[1], neel.floorZ, neel.yaw);
  const out = [];
  (neel.tables || []).forEach(([u, v, shape, chairs], ti) => {
    if (shape === 'lounge') return;
    (chairs || []).forEach((ch, ci) => {
      let cu, cv, tu, tv;
      if (shape === 'long') { cu = u + ch[0]; cv = v + ch[1]; tu = cu; tv = v; } else {
        const r = shape === 'square' ? CHAIR_R_SQUARE : CHAIR_R_ROUND, a = (ch * Math.PI) / 180;
        cu = u + Math.cos(a) * r; cv = v + Math.sin(a) * r; tu = u; tv = v;
      }
      const p = f.pt(cu, cv, 0), t = f.pt(tu, tv, 0);
      const fx = t[0] - p[0], fy = t[1] - p[1];
      out.push({ x: p[0], y: p[1], z: p[2], yaw: Math.atan2(-fx, fy), seatH: SEAT_H, tableZ: p[2] + TABLE_H + 0.012, table: ti, chair: ci, u: cu, v: cv });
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
// Round tube along plan points (cords, wires, garlands); col may be a function of the point index.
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
    const ring = [], rad = Array.isArray(radius) ? radius[0] + (radius[1] - radius[0]) * (i / Math.max(1, pts.length - 1)) : radius;
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      const d = [bx * ca + nx * sa, by * ca + ny * sa, bz * ca + nz * sa];
      ring.push([[pts[i][0] + d[0] * rad, pts[i][1] + d[1] * rad, pts[i][2] + d[2] * rad], d]);
    }
    rings.push(ring);
  }
  const colOf = (i) => (typeof col === 'function' ? col(i) : col);
  for (let i = 0; i < rings.length - 1; i++) {
    const c = colOf(i);
    for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][(k + 1) % sides], d = rings[i + 1][(k + 1) % sides], e = rings[i + 1][k];
      pushV(out, a[0], a[1], c); pushV(out, b[0], b[1], c); pushV(out, d[0], d[1], c);
      pushV(out, a[0], a[1], c); pushV(out, d[0], d[1], c); pushV(out, e[0], e[1], c);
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
// Triangle whose winding agrees with its normal `n` (double-sided foliage shades the lit side, not a flipped one).
// uv.y is the sway weight (0 at the stem, 1 at the tip): the default suits (base, side, tip); TIP2 suits (base, tip, side)
// so the two halves of a leaf share their tip vertex and bend together
const TRI_UV = [[0.5, 0], [0, 0.5], [0.5, 1]], TIP2 = [[0.5, 0], [0.5, 1], [1, 0.5]];
function tri(out, a, b, c, n, col, uv = TRI_UV) {
  const g = faceNormal(a, b, c);
  if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0) pushTri(out, a, c, b, n, uv[0], uv[2], uv[1], col);
  else pushTri(out, a, b, c, n, uv[0], uv[1], uv[2], col);
}
const sag = (a, b, k, drop) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k - 4 * drop * k * (1 - k)];

// ---- tile + board atlas: 512 x 192 canvas. Left 64 px: a column of three cement tiles (tiled uvs wrap into it); the
// rest is painted once (uv.x + DECAL addresses it directly): the name board, the menu, two small paintings, a rangoli
// inlay and an indigo dabu block print for cushions. -------------------------------------------------------------------
const ATLAS_W = 512, ATLAS_H = 192, TILE_PX = 64, TILE_REP = 3, PAINT_X = 128;   // painted boards drawn at x + PAINT_X
function makeAtlas(neel) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = ATLAS_W; cv.height = ATLAS_H;
  const g = cv.getContext('2d');
  if (!g) return null;
  const rnd = mulberry32(5150);
  // encaustic cement tile: warm white ground, a vintage-blue lattice of corner quarter-diamonds that join across tiles,
  // and a small four-petal flower in peacock at the centre (calm, airy; most of the floor is plain terrazzo)
  for (let j = 0; j < 3; j++) {
    const x = 0, y = j * 64, cx = x + 32, cy = y + 32, k = 0.97 + rnd() * 0.05;
    g.save(); g.beginPath(); g.rect(x, y, 64, 64); g.clip();
    g.fillStyle = `rgb(${Math.round(242 * k)},${Math.round(237 * k)},${Math.round(226 * k)})`;
    g.fillRect(x, y, 64, 64);
    g.fillStyle = '#5f7f9c';
    for (const [qx, qy] of [[x, y], [x + 64, y], [x, y + 64], [x + 64, y + 64]]) { g.beginPath(); g.moveTo(qx - 18, qy); g.lineTo(qx, qy - 18); g.lineTo(qx + 18, qy); g.lineTo(qx, qy + 18); g.closePath(); g.fill(); }
    g.fillStyle = '#f2ede2';
    for (const [qx, qy] of [[x, y], [x + 64, y], [x, y + 64], [x + 64, y + 64]]) { g.beginPath(); g.arc(qx, qy, 6, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(95,127,156,0.75)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(cx, y + 18); g.lineTo(x + 46, cy); g.lineTo(cx, y + 46); g.lineTo(x + 18, cy); g.closePath(); g.stroke();
    g.fillStyle = '#0f5f6e';
    for (let p = 0; p < 4; p++) { g.save(); g.translate(cx, cy); g.rotate((p * Math.PI) / 2); g.beginPath(); g.ellipse(0, -6.5, 3.4, 6, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
    g.fillStyle = '#c99c3e'; g.beginPath(); g.arc(cx, cy, 2.4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(150,140,124,0.8)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, 63, 63);
    g.restore();
  }
  g.translate(-PAINT_X, 0);
  // name board (192..512 x 0..64): deep peacock, warm-white serif, a thin brass rule
  g.fillStyle = '#0f5f6e'; g.fillRect(192, 0, 320, 64);
  g.strokeStyle = '#d0aa52'; g.lineWidth = 1.5; g.strokeRect(198, 6, 308, 52);
  g.fillStyle = '#f6f1e7'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 600 28px Georgia, "Times New Roman", serif';
  g.fillText(neel?.name || 'Café Neel Sarovar', 352, 27);
  g.font = '600 9px Georgia, serif'; g.fillStyle = '#e8d6a0';
  g.fillText('CHAI  ·  COFFEE  ·  FRESH JUICES  ·  THALI', 352, 50);
  // menu board (192..352 x 64..192): slate with chalk lettering
  g.fillStyle = '#2b3436'; g.fillRect(192, 64, 160, 128);
  g.fillStyle = 'rgba(255,255,255,0.05)'; for (let k = 0; k < 40; k++) g.fillRect(192 + rnd() * 160, 64 + rnd() * 128, 6 + rnd() * 20, 1);
  g.fillStyle = '#f1ece0'; g.font = 'italic 600 15px Georgia, serif'; g.fillText('Menu', 272, 78);
  g.font = '9px Georgia, serif'; g.textAlign = 'left';
  const menu = (neel?.menu || []).slice(0, 14);
  menu.forEach((m, i) => { g.fillStyle = i % 2 ? '#e9e2d2' : '#f6f0e2'; g.fillText(m, i < 7 ? 199 : 276, 96 + (i % 7) * 13.5); });
  g.strokeStyle = 'rgba(241,236,224,0.6)'; g.beginPath(); g.moveTo(240, 87); g.lineTo(304, 87); g.stroke();
  // painting 1: monsoon evening over the lake, the hills, little boats (352..512 x 64..128)
  let gr = g.createLinearGradient(0, 64, 0, 104); gr.addColorStop(0, '#6f8aa6'); gr.addColorStop(0.6, '#e9b08a'); gr.addColorStop(1, '#f3d3a0');
  g.fillStyle = gr; g.fillRect(352, 64, 160, 40);
  g.fillStyle = '#8695a3'; g.beginPath(); g.moveTo(352, 100); for (let k = 0; k <= 16; k++) g.lineTo(352 + k * 10, 94 - Math.sin(k * 0.7) * 6 - rnd() * 3); g.lineTo(512, 104); g.lineTo(352, 104); g.fill();
  g.fillStyle = '#efe6d6'; for (const [bx, bw, bh] of [[446, 14, 7], [462, 10, 9], [474, 16, 6]]) g.fillRect(bx, 104 - bh, bw, bh);
  gr = g.createLinearGradient(0, 104, 0, 128); gr.addColorStop(0, '#d9a27c'); gr.addColorStop(1, '#4a6a82');
  g.fillStyle = gr; g.fillRect(352, 104, 160, 24);
  g.fillStyle = '#2a2f36'; for (const [bx, by] of [[380, 114], [404, 120], [430, 112]]) { g.beginPath(); g.moveTo(bx - 8, by); g.quadraticCurveTo(bx, by + 4, bx + 8, by); g.fill(); g.fillRect(bx - 0.5, by - 8, 1, 8); }
  // painting 2: a whitewashed hill village of flat-roofed cubes above a blue sea (352..512 x 128..192)
  gr = g.createLinearGradient(0, 128, 0, 160); gr.addColorStop(0, '#8fbbe0'); gr.addColorStop(1, '#d8ecf4');
  g.fillStyle = gr; g.fillRect(352, 128, 160, 32);
  g.fillStyle = '#2a6496'; g.fillRect(352, 160, 160, 32);
  g.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 12; k++) g.fillRect(352 + rnd() * 150, 166 + rnd() * 24, 6, 1);
  for (let k = 0; k < 14; k++) {
    const bx = 356 + k * 11 + rnd() * 3, bh = 8 + rnd() * 12, by = 162 - bh;
    g.fillStyle = k % 3 ? '#f7f4ee' : '#ebe6dc'; g.fillRect(bx, by, 10, bh);
    g.fillStyle = '#d9d2c4'; g.fillRect(bx, by, 10, 1.5);
    g.fillStyle = '#3f6f99'; g.fillRect(bx + 3, by + bh * 0.45, 3, 4);
    if (k % 3 === 2) { g.fillStyle = '#d04c8a'; g.beginPath(); g.arc(bx + 9, by + bh - 2, 3, 0, Math.PI * 2); g.fill(); }
  }
  // rangoli inlay (512..640 x 0..128): a round flower rangoli on pale stone — marigold, peacock and white petals
  g.fillStyle = '#e4dccb'; g.fillRect(512, 0, 128, 128);
  const RX = 576, RY = 64;
  const ring = (n, r, rx, ry, col, rot = 0) => { g.fillStyle = col; for (let p = 0; p < n; p++) { g.save(); g.translate(RX, RY); g.rotate(rot + (p * Math.PI * 2) / n); g.beginPath(); g.ellipse(0, -r, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.restore(); } };
  g.fillStyle = '#f2ede2'; g.beginPath(); g.arc(RX, RY, 60, 0, Math.PI * 2); g.fill();
  ring(24, 54, 4.5, 7, '#e8891c');
  ring(24, 54, 2.2, 4, '#f6c143', Math.PI / 24);
  g.strokeStyle = '#0f5f6e'; g.lineWidth = 3; g.beginPath(); g.arc(RX, RY, 44, 0, Math.PI * 2); g.stroke();
  ring(12, 32, 7, 11, '#0f5f6e');
  ring(12, 32, 3.4, 6, '#9cc0d8');
  ring(8, 16, 5, 9, '#f6f1e7', Math.PI / 8);
  g.fillStyle = '#d2307e'; g.beginPath(); g.arc(RX, RY, 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f6c143'; g.beginPath(); g.arc(RX, RY, 3, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f6f1e7'; for (let p = 0; p < 36; p++) { const a = (p / 36) * Math.PI * 2; g.beginPath(); g.arc(RX + Math.cos(a) * 62, RY + Math.sin(a) * 62, 1.4, 0, Math.PI * 2); g.fill(); }
  // dabu block print (512..640 x 128..192): indigo ground, off-white leaf sprigs and dots in a half-drop repeat
  g.fillStyle = '#2c3f63'; g.fillRect(512, 128, 128, 64);
  g.fillStyle = 'rgba(244,238,226,0.92)'; g.strokeStyle = 'rgba(244,238,226,0.9)'; g.lineWidth = 1.2;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) {
    const x = 512 + 8 + c * 16, y = 128 + 8 + r * 16 + (c % 2) * 8;
    if (y > 190) continue;
    g.beginPath(); g.moveTo(x, y + 5); g.lineTo(x, y - 4); g.stroke();
    g.beginPath(); g.ellipse(x - 2.6, y - 1, 2.6, 1.3, -0.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + 2.6, y - 1, 2.6, 1.3, 0.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x, y - 5, 1.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x + 8, y + 4, 0.9, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = 'rgba(244,238,226,0.9)'; g.fillRect(512, 128, 128, 2); g.fillRect(512, 190, 128, 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.name = 'dream-neel-atlas';
  return tex;
}
// atlas uv of a painted region (canvas pixels) for a quad's corners a-b-c-d (bottom-left, bottom-right, top-right, top-left)
const DECAL = 100;   // painted-half uvs carry this offset (tiled uvs stay well inside +-50)
const region = (x0, y0, x1, y1) => { const a = DECAL + (x0 - PAINT_X) / ATLAS_W, b = DECAL + (x1 - PAINT_X) / ATLAS_W; return [[a, 1 - y1 / ATLAS_H], [b, 1 - y1 / ATLAS_H], [b, 1 - y0 / ATLAS_H], [a, 1 - y0 / ATLAS_H]]; };
const RG = {
  sign: region(192, 0, 512, 64), menu: region(192, 64, 352, 192), art1: region(352, 64, 512, 128), art2: region(352, 128, 512, 192),
  rangoli: region(513, 1, 639, 127), dabu: region(514, 130, 638, 190),
};

export function buildRestaurant(ctx) {
  const { lc, viewer, dream, shared } = ctx;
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
  const H = neel.hall?.height ?? 5.2;                   // top of the hall's roof fascia
  const P = (u, v, w = 0) => f.pt(u, v, w);
  const UP = [0, 0, 1], DOWN = [0, 0, -1];
  const dirL = (du, dv) => [du * f.c - dv * f.s, du * f.s + dv * f.c, 0];   // local direction -> plan
  // side frames for walls running along v: s = v, t = U - u
  const sideF = (U) => { const p = P(U, 0); return new Frame2D(p[0], p[1], F, yaw + Math.PI / 2); };

  const B = {
    ww: makeBucket(), stone: makeBucket(), teak: makeBucket(), plain: makeBucket(),       // shell (static merge)
    dPlain: makeBucket(), dTeak: makeBucket(), metal: makeBucket(), atlas: makeBucket(), cloth: makeBucket(), leaf: makeBucket(), card: makeBucket(), glow: makeBucket(), skin: makeBucket(),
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
  // vertical quad facing `n` (local direction [du, dv]) spanning a..b along the wall at height w0..w1
  const vq = (bk, a, b, w0, w1, col, n, uvs = null) => quad(bk, P(a[0], a[1], w0), P(b[0], b[1], w0), P(b[0], b[1], w1), P(a[0], a[1], w1), col, dirL(n[0], n[1]), uvs);

  // =====================================================================================================================
  // 1. SHELL — plinths, decks, hall, floating roofs, clerestory, loggia, pergola, stairs, jetty, court, rails
  // =====================================================================================================================
  const [hu0, hv0, hu1, hv1] = neel.hall?.rect || [-11, -11, 11, 0];
  const [vu0, , vu1, vv1] = neel.verandah?.rect || [-14, 0, 14, 12];
  const LD = neel.verandah?.loggiaDepth ?? 4.2;
  const [pu0, pv0, pu1, pv1] = neel.verandah?.pergola || [-8, 4.2, 8, 8.4];
  const [ju0, jv0, ju1, jv1] = neel.jetty?.rect || [-1.3, 12, 1.3, 17];
  const WZ = (neel.waterZ ?? -1.35) - F;
  const JZ = (neel.jetty?.landingZ ?? (WZ + F + 0.28)) - F;
  const [cu0, cv0, cu1, cv1] = neel.court || [-19.5, -11, -11, 0];
  const T = 0.4;                         // wall thickness
  const HW = 4.1;                        // top of the solid walls; the clerestory band runs above it
  const RB = H - 0.5, RT = H - 0.22;     // roof slab underside / top (the fascia rises to H as a parapet)
  const OV = 0.85;                       // roof overhang (street and ends)
  const LR0 = 3.55, LR1 = 3.85;          // loggia roof slab
  const COLV = LD - 0.2;                 // loggia column line
  const PW = 3.2;                        // pergola girder underside (its slats meet the loggia roof)

  // plinths and floors
  box(B.stone, hu0 - 0.15, hv0 - 0.15, -2.1, hu1 + 0.15, hv1, -0.002, C.stoneWarm, 1.6);
  box(B.stone, hu0 + T, hv0 + T, -0.02, hu1 - T, hv1 - T, 0, mul(C.terrazzo, 0.8), 2.4, 1);   // hall slab (its top shows as the joints)
  // large-format terrazzo slabs laid on it: a darker border band round the room, then 1.2 m squares each a touch
  // different in tone, separated by fine joints (world-tiled uvs so the stone grain runs on across the slabs)
  {
    const r = mulberry32(3301), J = 0.005, Z = 0.002, BW = 0.36, S = 1.6;
    const fu0 = hu0 + T, fv0 = hv0 + T, fu1 = hu1 - T, fv1 = hv1 - T;
    const slab = (a0, b0, a1, b1, col) => quad(B.stone, P(a0 + J, b0 + J, Z), P(a1 - J, b0 + J, Z), P(a1 - J, b1 - J, Z), P(a0 + J, b1 - J, Z), col, UP,
      [[a0 / 2.4, b0 / 2.4], [a1 / 2.4, b0 / 2.4], [a1 / 2.4, b1 / 2.4], [a0 / 2.4, b1 / 2.4]]);
    const band = mul(C.terrazzo, 0.9);
    slab(fu0, fv0, fu1, fv0 + BW, band); slab(fu0, fv1 - BW, fu1, fv1, band);
    slab(fu0, fv0 + BW, fu0 + BW, fv1 - BW, band); slab(fu1 - BW, fv0 + BW, fu1, fv1 - BW, band);
    const iu0 = fu0 + BW, iv0 = fv0 + BW, iu1 = fu1 - BW, iv1 = fv1 - BW;
    const nu = Math.max(1, Math.round((iu1 - iu0) / S)), nv = Math.max(1, Math.round((iv1 - iv0) / S));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const k = 0.97 + r() * 0.06;
      slab(iu0 + ((iu1 - iu0) * i) / nu, iv0 + ((iv1 - iv0) * j) / nv, iu0 + ((iu1 - iu0) * (i + 1)) / nu, iv0 + ((iv1 - iv0) * (j + 1)) / nv, mul(C.terrazzo, k));
    }
  }
  box(B.stone, vu0, 0, -2.3, vu1, LD, -0.002, C.stone, 1.2);                        // loggia: limestone pavers
  box(B.ww, vu0 - 0.1, LD, -0.44, vu1 + 0.1, vv1 + 0.1, -0.03, C.white, 2.2);      // deck slab, white fascia
  box(B.teak, vu0, LD, -0.03, vu1, vv1, -0.012, C.deckGap, 1.1);                     // dark joists seen through the gaps
  // teak planks along v (towards the lake), staggered butt joints, each board a touch different in tone
  {
    const r = mulberry32(2207), PWID = 0.145, GAP = 0.011;
    for (let u = vu0 + 0.01, col = 0; u < vu1 - 0.03; u += PWID + GAP, col++) {
      const ub = Math.min(vu1 - 0.01, u + PWID);
      let v = LD - r() * 2.6;
      while (v < vv1) {
        const len = 2.0 + r() * 2.2, va = Math.max(LD + 0.01, v), vb = Math.min(vv1 - 0.01, v + len);
        if (vb - va > 0.08) {
          const k = 0.86 + r() * 0.26, warm = r() * 0.05;
          const c = [C.deck[0] * (k + warm), C.deck[1] * (k + warm * 0.6), C.deck[2] * (k - warm)];
          quad(B.teak, P(u, va, 0), P(ub, va, 0), P(ub, vb, 0), P(u, vb, 0), c, UP, [[va / 1.3, u / 0.36], [va / 1.3, ub / 0.36], [vb / 1.3, ub / 0.36], [vb / 1.3, u / 0.36]]);
        }
        v += len + GAP;
      }
    }
  }
  // the substructure seen from the lake: slim limestone piers under a deep white fascia
  for (let u = vu0; u <= vu1 + 0.01; u += 3.5) box(B.stone, u - 0.26, vv1 - 0.5, -3.8, u + 0.26, vv1 + 0.02, -0.44, C.stoneWarm, 1.4, 0.8);
  for (const s of [-1, 1]) for (const v of [LD + 0.3, 8.1]) { const U = s < 0 ? vu0 : vu1; box(B.stone, U - 0.26, v - 0.26, -3.8, U + 0.26, v + 0.26, -0.44, C.stoneWarm, 1.4, 0.8); }
  for (const u of [-7, 0.0001, 7]) box(B.stone, u - 0.26, 7.7, -3.8, u + 0.26, 8.3, -0.44, C.stoneDark, 1.4);
  walkRect(hu0 + T, hv0 + T, hu1 - T, hv1 - T, 0);
  walkRect(vu0, 0, vu1, vv1, 0);

  // ---- hall walls with flat-lintel openings ----------------------------------------------------------------------
  // opening: { c, w, sill, head, door? }
  const backOpen = [{ c: -8.5, w: 1.0, sill: 0.45, head: 3.3 }, { c: -4.5, w: 1.0, sill: 0.45, head: 3.3 },
    { c: 0, w: 1.9, sill: 0, head: 3.0, door: true }, { c: 4.5, w: 1.0, sill: 0.45, head: 3.3 }, { c: 8.5, w: 1.0, sill: 0.45, head: 3.3 }];
  const lakeOpen = [-8, -4, 0, 4, 8].map((c) => ({ c, w: 2.7, sill: 0, head: 3.3, door: true }));
  const westOpen = [{ c: -9.6, w: 1.0, sill: 0.45, head: 3.3 }, { c: -1.3, w: 1.0, sill: 0.45, head: 3.3 }];
  const eastOpen = [{ c: -8.9, w: 1.0, sill: 0.45, head: 3.3 }, { c: -5.0, w: 3.0, sill: 0.45, head: 3.3, wide: true }, { c: -1.6, w: 1.0, sill: 0.45, head: 3.3 }];
  function wallRun(fr, a, b, t0, t1, opens) {
    let x = a;
    for (const o of opens) {
      const l = o.c - o.w / 2, r = o.c + o.w / 2;
      fr.box(B.ww, x, t0, 0, l, t1, HW, C.white, 2.2);
      if (o.sill > 0) fr.box(B.ww, l, t0, 0, r, t1, o.sill, C.white, 2.2);
      fr.box(B.ww, l, t0, o.head, r, t1, HW, C.white, 2.2);
      x = r;
    }
    fr.box(B.ww, x, t0, 0, b, t1, HW, C.white, 2.2);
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
  // glass in every window opening (shell: dark outside, pale inside, so far views keep their windows)
  const pane = (fr, o, tIn, tOut, out) => {
    const tm = (tIn + tOut) / 2, l = o.c - o.w / 2, r = o.c + o.w / 2;
    const hOut = [-fr.s * out, fr.c * out, 0];
    quad(B.plain, fr.pt(l, tm + out * 0.01, o.sill), fr.pt(r, tm + out * 0.01, o.sill), fr.pt(r, tm + out * 0.01, o.head), fr.pt(l, tm + out * 0.01, o.head), C.glass, hOut);
    quad(B.plain, fr.pt(l, tm - out * 0.01, o.sill), fr.pt(r, tm - out * 0.01, o.sill), fr.pt(r, tm - out * 0.01, o.head), fr.pt(l, tm - out * 0.01, o.head), C.glassIn, [-hOut[0], -hOut[1], 0]);
  };
  backOpen.filter((o) => !o.door).forEach((o) => pane(f, o, hv0 + T, hv0, -1));
  westOpen.forEach((o) => pane(westF, o, -T, 0, 1));
  eastOpen.forEach((o) => pane(eastF, o, T, 0, -1));
  // stone plinth band outside (flush, warm limestone)
  for (const [u0, v0, u1, v1] of [[hu0 - 0.03, hv0 - 0.03, -1.0, hv0], [1.0, hv0 - 0.03, hu1 + 0.03, hv0], [hu0 - 0.03, hv0, hu0, hv1], [hu1, hv0, hu1 + 0.03, hv1]]) box(B.stone, u0, v0, G - 0.05, u1, v1, 0.32, C.stone, 1.2, 0.82);
  const tDirS = (fr, out) => [-fr.s * out, fr.c * out, 0];
  // clerestory band: slim vintage-blue mullions on dark glass between the wall tops and the floating roof slab
  {
    const runs = [[f, hu0, hu1, hv0 + T / 2, -1], [f, hu0, hu1, hv1 - T / 2, 1], [westF, hv0, hv1, -T / 2, 1], [eastF, hv0, hv1, T / 2, -1]];
    for (const [fr, a, b, t, out] of runs) {
      const hOut = tDirS(fr, out), hIn = [-hOut[0], -hOut[1], 0];
      quad(B.plain, fr.pt(a, t + out * 0.012, HW), fr.pt(b, t + out * 0.012, HW), fr.pt(b, t + out * 0.012, RB), fr.pt(a, t + out * 0.012, RB), C.glass, hOut);
      quad(B.plain, fr.pt(a, t - out * 0.012, HW), fr.pt(b, t - out * 0.012, HW), fr.pt(b, t - out * 0.012, RB), fr.pt(a, t - out * 0.012, RB), C.glassIn, hIn);
      for (let s = a; s <= b + 0.01; s += 1.2) fr.box(B.plain, s - 0.035, t - 0.07, HW, s + 0.035, t + 0.07, RB, C.vintage, 2);
      fr.box(B.plain, a, t - 0.09, HW - 0.04, b, t + 0.09, HW + 0.03, C.vintage, 2);
    }
  }
  // the floating roof: a thin white slab with a deep overhang, fascia upstand as the parapet, pale pavers on top
  {
    const r0 = hu0 - OV, r1 = hu1 + OV, s0 = hv0 - OV, s1 = hv1 + 0.25;
    box(B.ww, r0, s0, RB, r1, s1, RT, C.white, 2.2);
    for (const [u0, v0, u1, v1] of [[r0, s0, r1, s0 + 0.16], [r0, s1 - 0.16, r1, s1], [r0, s0 + 0.16, r0 + 0.16, s1 - 0.16], [r1 - 0.16, s0 + 0.16, r1, s1 - 0.16]]) box(B.ww, u0, v0, RT, u1, v1, H, C.white, 2.2);
    box(B.stone, r0 + 0.16, s0 + 0.16, RT, r1 - 0.16, s1 - 0.16, RT + 0.03, C.roofPaver, 0.9);
    // soffit: a slightly warmer underside so the slab reads thin against the sky
    hq(B.ww, r0 + 0.01, s0 + 0.01, r1 - 0.01, s1 - 0.01, RB - 0.004, C.whiteShade, 0, false);
  }
  // roof garden: teak deck, a timber-slat pergola on slender posts, long white planters at the lake edge
  const RZ = RT + 0.03;
  {
    box(B.teak, -5.6, -7.9, RZ, 5.6, -2.4, RZ + 0.07, C.teakHoney, 1.1);
    const posts = [];
    for (const u of [-5.2, 0, 5.2]) for (const v of [-7.6, -2.7]) posts.push([u, v]);
    for (const [u, v] of posts) box(B.teak, u - 0.07, v - 0.07, RZ, u + 0.07, v + 0.07, RZ + 2.4, C.teakDark, 1.4);
    for (const v of [-7.6, -2.7]) box(B.teak, -5.6, v - 0.06, RZ + 2.4, 5.6, v + 0.06, RZ + 2.6, C.teakDark, 1.4);
    for (let u = -5.5; u <= 5.51; u += 0.36) box(B.teak, u - 0.025, -8.0, RZ + 2.6, u + 0.025, -2.3, RZ + 2.7, C.teakHoney, 1.4);
    for (const [u0, u1] of [[-9.8, -0.9], [0.9, 9.8]]) {
      box(B.ww, u0, -1.3, RZ, u1, -0.55, RZ + 0.55, C.white, 2.2);
      box(B.stone, u0 + 0.06, -1.24, RZ + 0.5, u1 - 0.06, -0.61, RZ + 0.52, C.teakDark, 1);
    }
    for (const v of [-9.9, -3.2]) for (const s of [-1, 1]) box(B.ww, s * 9.2 - 0.5, v - 0.5, RZ, s * 9.2 + 0.5, v + 0.5, RZ + 0.5, C.white, 2.2);
  }

  // ---- street front: a deep white portal frame round the door, name board on the roof fascia ---------------------
  {
    const pl = -1.42, pr = 1.42, depth = 0.42, th = 0.2, top = 3.42;
    for (const s of [-1, 1]) box(B.ww, s * (pr - th / 2) - th / 2, hv0 - depth, 0, s * (pr - th / 2) + th / 2, hv0, top, C.white, 2.2);
    box(B.ww, pl, hv0 - depth, top - th, pr, hv0, top, C.white, 2.2);
    box(B.plain, pl + th, hv0 - depth + 0.01, top - th - 0.035, pr - th, hv0, top - th, C.vintage);    // thin blue reveal line
    boxO(pl, hv0 - depth, pl + th, hv0, G - 0.3, 2.4); boxO(pr - th, hv0 - depth, pr, hv0, G - 0.3, 2.4);
  }
  // ---- loggia: slender square white columns under a thin flat roof, a planter trough along its edge ------------
  const colU = [];
  for (let u = vu0; u <= vu1 + 0.01; u += 4) colU.push(u);
  for (const u of colU) {
    box(B.ww, u - 0.13, COLV - 0.13, 0, u + 0.13, COLV + 0.13, LR0, C.white, 2.2);
    boxO(u - 0.14, COLV - 0.14, u + 0.14, COLV + 0.14, -0.2, 2.4);
  }
  for (const s of [-1, 1]) { const u = s < 0 ? vu0 : vu1; box(B.ww, u - 0.13, 0.17, 0, u + 0.13, 0.43, LR0, C.white, 2.2); boxO(u - 0.14, 0.16, u + 0.14, 0.44, -0.2, 2.4); }
  box(B.ww, vu0 - 0.35, -0.05, LR0, vu1 + 0.35, COLV + 0.5, LR1, C.white, 2.2);
  hq(B.ww, vu0 - 0.34, -0.04, vu1 + 0.34, COLV + 0.49, LR0 - 0.004, C.whiteShade, 0, false);
  box(B.ww, vu0 - 0.35, COLV + 0.12, LR1, vu1 + 0.35, COLV + 0.5, LR1 + 0.42, C.white, 2.2);      // planter trough
  box(B.stone, vu0 - 0.3, COLV + 0.17, LR1 + 0.4, vu1 + 0.3, COLV + 0.45, LR1 + 0.42, C.teakDark, 1);
  // ---- pergola: two slim white piers each side of the aisle, a deep teak girder, close teak slats over the tables --
  const pillarU = [pu0, -4, 4, pu1];
  for (const u of pillarU) {
    box(B.ww, u - 0.12, pv1 - 0.12, 0, u + 0.12, pv1 + 0.12, PW, C.white, 2.2);
    boxO(u - 0.15, pv1 - 0.15, u + 0.15, pv1 + 0.15, -0.2, 2.4);
  }
  box(B.teak, pu0 - 0.5, pv1 - 0.1, PW, pu1 + 0.5, pv1 + 0.1, PW + 0.32, C.teakDark, 1.4);
  for (const u of pillarU) box(B.teak, u - 0.07, COLV + 0.5, PW + 0.08, u + 0.07, pv1 - 0.1, PW + 0.32, C.teakDark, 1.4);
  box(B.teak, pu0 - 0.5, COLV + 0.5, PW + 0.08, pu1 + 0.5, COLV + 0.62, PW + 0.32, C.teakDark, 1.4);
  for (let u = pu0 - 0.4; u <= pu1 + 0.41; u += 0.3) box(B.teak, u - 0.025, COLV + 0.5, PW + 0.32, u + 0.025, pv1 + 0.35, PW + 0.46, C.teak, 1.4);

  // ---- jetty stair, jetty, its piles ------------------------------------------------------------------------------
  const stepsN = 6, stairL = 2.4, rise = -JZ / stepsN, tread = stairL / stepsN;
  for (let i = 0; i < stepsN; i++) {
    const v0 = vv1 + i * tread, top = -(i + 1) * rise;
    box(B.stone, ju0, v0, -2.4, ju1, v0 + tread + 0.02, top, C.stone, 1.2);
    for (const s of [-1, 1]) box(B.ww, s < 0 ? ju0 - 0.22 : ju1, v0, -2.4, s < 0 ? ju0 : ju1 + 0.22, v0 + tread, top + 0.42, C.white, 2.2);
  }
  const jv = vv1 + stairL;
  walkRect(ju0, vv1, ju1, jv, 0, JZ);
  {
    const r = mulberry32(77);
    box(B.teak, ju0, jv, JZ - 0.1, ju1, jv1, JZ - 0.03, C.deckGap, 1.1);
    for (let u = ju0 + 0.01; u < ju1 - 0.03; u += 0.156) { const k = 0.86 + r() * 0.24; quad(B.teak, P(u, jv, JZ), P(u + 0.145, jv, JZ), P(u + 0.145, jv1, JZ), P(u, jv1, JZ), mul(C.deck, k), UP, [[jv / 1.3, u / 0.36], [jv / 1.3, (u + 0.145) / 0.36], [jv1 / 1.3, (u + 0.145) / 0.36], [jv1 / 1.3, u / 0.36]]); }
  }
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
    box(B.stone, s * 2.38, ev0 - 0.02, 0.5, s * 2.87, hv0, 0.56, C.stone, 1.2);
    boxO(Math.min(s * 2.4, s * 2.85), ev0, Math.max(s * 2.4, s * 2.85), hv0, G - 0.3, 1.2);
  }
  // teak planter boxes under the street windows
  for (const o of backOpen.filter((q) => !q.door)) {
    box(B.teak, o.c - o.w / 2 - 0.2, hv0 - 0.5, G - 0.02, o.c + o.w / 2 + 0.2, hv0 - 0.17, 0.34, C.teak, 1.2);
    boxO(o.c - o.w / 2 - 0.2, hv0 - 0.5, o.c + o.w / 2 + 0.2, hv0, G - 0.3, 1.0);
  }

  // ---- west court: pavers, low walls, the flat-roofed juice pavilion, a reflecting lotus basin; steps to the loggia --
  const CZ = G + 0.04;
  box(B.stone, cu0, cv0, G - 0.12, cu1, cv1 - 1.7, CZ, C.stoneWarm, 0.9);
  box(B.stone, cu0, cv1 - 1.7, G - 0.12, vu0, cv1, CZ, C.stoneWarm, 0.9);
  walkRect(cu0, cv0, cu1, cv1 - 1.7, CZ);
  walkRect(cu0, cv1 - 1.7, vu0, cv1, CZ);
  const sb = [vu0, hu0 - 0.15];
  for (let i = 0; i < 3; i++) box(B.stone, sb[0], cv1 - 1.7 + i * 0.567, G - 0.12, sb[1], cv1, CZ + (i + 1) * ((-CZ) / 3), C.stone, 1.2, 0.85);
  walkRect(sb[0], cv1 - 1.7, sb[1], cv1, CZ, 0);
  box(B.ww, cu0, cv0 + 1.2, CZ, cu0 + 0.35, cv1, CZ + 0.62, C.white, 2.2, 0.85);
  box(B.stone, cu0 - 0.03, cv0 + 1.17, CZ + 0.62, cu0 + 0.38, cv1 + 0.03, CZ + 0.68, C.stone, 1.2);
  box(B.ww, cu0, cv1 - 0.35, CZ, vu0 - 0.02, cv1, CZ + 0.62, C.white, 2.2, 0.85);
  box(B.stone, cu0 - 0.03, cv1 - 0.38, CZ + 0.62, vu0, cv1 + 0.03, CZ + 0.68, C.stone, 1.2);
  boxO(cu0, cv0 + 1.2, cu0 + 0.35, cv1, G - 0.3, 1.3);
  boxO(cu0, cv1 - 0.35, vu0, cv1, G - 0.3, 1.3);
  // juice pavilion: a white counter U and back wall under a thin flat roof, timber slat canopy over the serving side
  const KU0 = -17.6, KU1 = -14.4, KV0 = -8.1, KV1 = -5.1, KH = 2.62;
  {
    box(B.ww, KU0, KV0, CZ, KU0 + 0.22, KV1, KH, C.white, 2.2);                                    // back wall
    box(B.ww, KU1 - 0.5, KV0, CZ, KU1, KV1, CZ + 1.05, C.white, 2.2);                             // serving counter
    for (const v of [KV0, KV1 - 0.45]) box(B.ww, KU0 + 0.22, v, CZ, KU1 - 0.5, v + 0.45, CZ + 1.05, C.white, 2.2);
    box(B.stone, KU1 - 0.58, KV0 - 0.04, CZ + 1.05, KU1 + 0.06, KV1 + 0.04, CZ + 1.1, C.marble, 1.2);
    for (const [u, v] of [[KU1 - 0.08, KV0 + 0.08], [KU1 - 0.08, KV1 - 0.08]]) box(B.teak, u - 0.06, v - 0.06, CZ + 1.1, u + 0.06, v + 0.06, KH, C.teakDark, 1.4);
    box(B.ww, KU0 - 0.3, KV0 - 0.35, KH, KU1 + 0.3, KV1 + 0.35, KH + 0.2, C.white, 2.2);
    hq(B.ww, KU0 - 0.29, KV0 - 0.34, KU1 + 0.29, KV1 + 0.34, KH - 0.004, C.whiteShade, 0, false);
    // slat canopy on two slim posts, shading the counter front
    for (const v of [KV0 - 0.2, KV1 + 0.2]) { box(B.teak, KU1 + 1.35, v - 0.05, CZ, KU1 + 1.45, v + 0.05, KH - 0.1, C.teakDark, 1.4); boxO(KU1 + 1.3, v - 0.1, KU1 + 1.5, v + 0.1, G - 0.3, 2.0); }
    box(B.teak, KU1 + 1.3, KV0 - 0.3, KH - 0.1, KU1 + 1.5, KV1 + 0.3, KH + 0.02, C.teakDark, 1.4);
    for (let v = KV0 - 0.25; v <= KV1 + 0.26; v += 0.22) box(B.teak, KU1 + 0.3, v - 0.025, KH + 0.02, KU1 + 1.55, v + 0.025, KH + 0.1, C.teak, 1.4);
    boxO(KU0, KV0, KU1, KV1, G - 0.3, 1.6);
  }
  // lotus basin: a low rectangular reflecting pool with a stone rim and a slim stone spout
  const LU = -15.6, LV = -2.5, LHU = 1.5, LHV = 1.05;
  box(B.stone, LU - LHU, LV - LHV, CZ, LU + LHU, LV + LHV, CZ + 0.42, C.stone, 1.2);
  box(B.stone, LU - LHU - 0.06, LV - LHV - 0.06, CZ + 0.42, LU + LHU + 0.06, LV + LHV + 0.06, CZ + 0.48, C.stoneWarm, 1.2);
  box(B.stone, LU - LHU - 0.05, LV - 0.2, CZ + 0.48, LU - LHU + 0.25, LV + 0.2, CZ + 0.92, C.stone, 1.2);
  boxO(LU - LHU - 0.1, LV - LHV - 0.1, LU + LHU + 0.1, LV + LHV + 0.1, G - 0.3, 1.0);

  // ---- slim modern balustrade: white square posts, a teak handrail, three vintage-blue steel rods ----------------
  const railRuns = [   // [u0, v0, u1, v1] centre lines
    [vu0, vv1 - 0.08, ju0 - 0.22, vv1 - 0.08], [ju1 + 0.22, vv1 - 0.08, vu1, vv1 - 0.08],
    [vu1 - 0.08, 0.5, vu1 - 0.08, vv1 - 0.08], [vu0 + 0.08, 0.5, vu0 + 0.08, vv1 - 0.08],
    [hu1 + 0.3, 0.08, vu1 - 0.2, 0.08],
  ];
  for (const [u0, v0, u1, v1] of railRuns) {
    const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 1.4));
    for (let k = 0; k <= n; k++) {
      const u = u0 + ((u1 - u0) * k) / n, v = v0 + ((v1 - v0) * k) / n, hw = k === 0 || k === n ? 0.07 : 0.04;
      box(B.ww, u - hw, v - hw, 0, u + hw, v + hw, 0.98, C.white, 2.2);
    }
    const alongU = Math.abs(u1 - u0) > Math.abs(v1 - v0);
    if (alongU) box(B.teak, Math.min(u0, u1) - 0.08, v0 - 0.075, 0.98, Math.max(u0, u1) + 0.08, v0 + 0.075, 1.04, C.teakHoney, 1.2);
    else box(B.teak, u0 - 0.075, Math.min(v0, v1) - 0.08, 0.98, u0 + 0.075, Math.max(v0, v1) + 0.08, 1.04, C.teakHoney, 1.2);
    for (const w of [0.24, 0.5, 0.76]) beam(B.plain, [u0, v0, w], [u1, v1, w], 0.011, C.vintageDeep, 4);
    if (alongU) wallO(u0, v0, u1, v0, -0.3, 1.2); else wallO(u0, v0, u0, v1, -0.3, 1.2);
  }
  wallO(vu1 - 0.08, 0.06, vu1 - 0.08, 0.6, -0.3, 1.2);   // east corner over the water: no gap between the two rail runs

  // ---- lounges at both verandah ends: built-in L sofas (white plinth; cushions are detail) -----------------------
  const SOF = 0.7;   // sofa depth
  const lounges = (neel.tables || []).filter((t) => t[2] === 'lounge');
  const sofaRuns = [];
  for (const [lu] of lounges) {
    const s = Math.sign(lu) || 1, U = s * (vu1 - 0.16);
    // leg along the end rail (back to the rail) and along the lake rail
    sofaRuns.push({ u0: U - s * SOF, u1: U, v0: 5.4, v1: vv1 - 0.16, back: [s, 0] });
    sofaRuns.push({ u0: s * 9.7, u1: U - s * SOF, v0: vv1 - 0.16 - SOF, v1: vv1 - 0.16, back: [0, 1] });
  }
  for (const r of sofaRuns) {
    const u0 = Math.min(r.u0, r.u1), u1 = Math.max(r.u0, r.u1);
    box(B.ww, u0, r.v0, 0, u1, r.v1, 0.3, C.white, 2.2, 0.82);
    boxO(u0, r.v0, u1, r.v1, -0.2, 0.9);
  }
  // planter benches against the loggia ends: a white planter box and a teak slat seat
  for (const s of [-1, 1]) {
    const U0 = s * (vu1 - 0.16), U1 = s * (vu1 - 0.16 - 0.6);
    box(B.ww, Math.min(U0, U1), 0.62, 0, Math.max(U0, U1), 1.5, 0.55, C.white, 2.2, 0.85);
    box(B.ww, Math.min(U0, U1), 1.5, 0, Math.max(U0, U1), 3.8, 0.38, C.white, 2.2, 0.85);
    for (let v = 1.55; v < 3.76; v += 0.11) box(B.teak, Math.min(U0, U1) + 0.03, v, 0.38, Math.max(U0, U1) - 0.03, v + 0.08, 0.44, C.teakHoney, 1.2);
    boxO(Math.min(U0, U1), 0.62, Math.max(U0, U1), 3.8, -0.2, 0.9);
  }

  // ---- masts for the canvas shades and sails (charcoal steel; the canvas is detail) -----------------------------
  const masts = [];
  const mast = (u, v, h) => { box(B.plain, u - 0.04, v - 0.04, 0, u + 0.04, v + 0.04, h, C.vintageDeep); boxO(u - 0.08, v - 0.08, u + 0.08, v + 0.08, -0.2, 2.4); masts.push([u, v, h]); };
  // flat canvas shades over the long table (west) and the lake-edge rounds (east), lake side a touch lower
  const shadeRects = [[-8.5, 8.95, -2.15, vv1 - 0.3], [2.15, 8.95, 8.5, vv1 - 0.3]];
  for (const [u0, v0, u1, v1] of shadeRects) { mast(u0, v0, 3.0); mast(u1, v0, 3.0); mast(u0, v1, 2.8); mast(u1, v1, 2.8); }
  // hypar sails over the lounges: high and low corners alternate
  const sailQuads = [];
  for (const s of [-1, 1]) {
    const a = [s * 9.5, 5.2, 3.5], b = [s * 13.7, 5.2, 2.6], c = [s * 13.7, vv1 - 0.1, 3.4], d = [s * 9.5, vv1 - 0.1, 2.55];
    for (const q of [a, b, c, d]) mast(q[0], q[1], q[2] + 0.25);
    sailQuads.push(s < 0 ? [b, a, d, c] : [a, b, c, d]);
  }

  // =====================================================================================================================
  // 2. DETAIL — joinery, interiors, furniture, plants, cloth, lights
  // =====================================================================================================================
  // ---- windows: slim vintage-blue steel frames, a transom and a centre bar; warm glow skins for the night --------------
  const tDir = (fr, out) => [-fr.s * out, fr.c * out, 0];
  function windowSet(fr, o, tIn, tOut, out, col) {
    const l = o.c - o.w / 2, r = o.c + o.w / 2, tm = (tIn + tOut) / 2, hOut = tDir(fr, out);
    const fb = (a, b, c, d, cc = col) => fr.box(B.dPlain, a, tm - 0.035, c, b, tm + 0.035, d, cc, 2);
    fb(l, l + 0.05, o.sill, o.head); fb(r - 0.05, r, o.sill, o.head); fb(l, r, o.sill, o.sill + 0.05); fb(l, r, o.head - 0.05, o.head);
    const tr = o.head - 0.55;
    fb(l, r, tr - 0.02, tr + 0.02);
    const bars = o.wide ? [o.c - o.w / 6, o.c + o.w / 6] : [o.c];
    for (const c of bars) fb(c - 0.018, c + 0.018, o.sill, o.head);
    // a slim stone sill outside, a teak sill board inside
    fr.box(B.dPlain, l - 0.06, Math.min(tOut, tOut + out * 0.06), o.sill - 0.05, r + 0.06, Math.max(tOut, tOut + out * 0.06), o.sill, C.stone, 2);
    fr.box(B.dTeak, l - 0.04, Math.min(tIn, tIn - out * 0.05), o.sill - 0.04, r + 0.04, Math.max(tIn, tIn - out * 0.05), o.sill, C.teak, 1.2);
    // night glow skin just outside the glass (dark bronze by day, warm lamplight at dusk)
    const tg = tm + out * 0.02;
    quad(B.skin, fr.pt(l + 0.05, tg, o.sill + 0.05), fr.pt(r - 0.05, tg, o.sill + 0.05), fr.pt(r - 0.05, tg, o.head - 0.05), fr.pt(l + 0.05, tg, o.head - 0.05), C.winGlow, hOut);
  }
  backOpen.filter((o) => !o.door).forEach((o) => windowSet(f, o, hv0 + T, hv0, -1, C.vintage));
  westOpen.forEach((o) => windowSet(westF, o, -T, 0, 1, C.vintage));
  eastOpen.forEach((o) => windowSet(eastF, o, T, 0, -1, C.vintage));
  // clerestory glow skin (outer face) and the warm lit band inside at night
  for (const [a, b, v, n] of [[hu0, hu1, hv0 + T / 2 - 0.02, [0, -1]], [hu0, hu1, hv1 - T / 2 + 0.02, [0, 1]]]) vq(B.skin, [a, v], [b, v], HW + 0.04, RB - 0.02, C.clerGlow, n);
  for (const [a, b, u, n] of [[hv0, hv1, hu0 + T / 2 - 0.02, [-1, 0]], [hv0, hv1, hu1 - T / 2 + 0.02, [1, 0]]]) vq(B.skin, [u, a], [u, b], HW + 0.04, RB - 0.02, C.clerGlow, n);
  // front doors: tall peacock-blue double doors (open into the hall), a glazed transom, brass pulls
  {
    const o = backOpen.find((q) => q.door), l = o.c - o.w / 2, r = o.c + o.w / 2, tm = hv0 + T / 2;
    box(B.dPlain, l, tm - 0.04, o.head - 0.06, r, tm + 0.04, o.head, C.peacockDeep, 2);
    for (const s of [-1, 1]) {
      const hu = s < 0 ? l : r, vIn = hv0 + T, du = -s * 0.06, h = o.head - 0.08;
      box(B.dPlain, hu, vIn, 0.02, hu + du, vIn + 0.93, h, C.peacock, 2);
      box(B.dPlain, hu + du * 1.12, vIn + 0.12, 0.25, hu - du * 0.12, vIn + 0.81, h - 0.25, mul(C.peacock, 0.9), 2);
      beam(B.metal, [hu + du * 1.5, vIn + 0.78, 0.8], [hu + du * 1.5, vIn + 0.78, 1.5], 0.014, C.brass, 6);
    }
    // name board on the roof fascia over the door, thin brass frame
    const sw = 2.7, sh = sw * (64 / 320), w0 = RB + (H - RB - sh) / 2, vb = hv0 - OV - 0.012;
    quad(B.atlas, P(-sw / 2, vb, w0), P(sw / 2, vb, w0), P(sw / 2, vb, w0 + sh), P(-sw / 2, vb, w0 + sh), C.white, dirL(0, -1), RG.sign);
    box(B.metal, -sw / 2 - 0.03, vb + 0.004, w0 - 0.03, sw / 2 + 0.03, vb + 0.012, w0 + sh + 0.03, C.brass, 2);
  }
  // lake bays: tall glazed folding doors folded back against the piers, fine vintage-blue frames
  for (const o of lakeOpen) {
    const l = o.c - o.w / 2, r = o.c + o.w / 2, tm = hv1 - T / 2;
    box(B.dPlain, l, tm - 0.04, o.head - 0.05, r, tm + 0.04, o.head, C.vintage, 2);
    for (const s of [-1, 1]) {
      const hu = s < 0 ? l : r;
      for (let k = 0; k < 2; k++) {        // two leaves stacked against the reveal, slightly fanned
        const vIn = hv1 - T - 0.02 - k * 0.07, du = -s * (0.05 + k * 0.05), lw = 0.62, h = o.head - 0.06;
        const bx = (a0, a1, w0, w1, col) => box(B.dPlain, hu + du, vIn - a0, w0, hu + du - s * 0.04, vIn - a1, w1, col, 2);
        bx(0, 0.045, 0.02, h, C.vintage); bx(lw - 0.045, lw, 0.02, h, C.vintage); bx(0, lw, 0.02, 0.12, C.vintage); bx(0, lw, h - 0.045, h, C.vintage);
        bx(0, lw, 0.9 - 0.015, 0.9 + 0.015, C.vintage);
        box(B.dPlain, hu + du - s * 0.015, vIn - 0.045, 0.12, hu + du - s * 0.025, vIn - lw + 0.045, h - 0.045, C.glassIn, 2);
      }
    }
  }

  // ---- hall interior: tile rug on the axis, peacock feature wall, open teak shelves, counter, beams, pendants --------
  // the patterned tile kept as an accent: a runner "rug" on the axis from the door to the lake bays, framed in teak
  {
    const ru0 = -1.25, ru1 = 1.25, rv0 = hv0 + T + 0.5, rv1 = hv1 - T - 0.4;
    hq(B.atlas, ru0, rv0, ru1, rv1, 0.005, C.white, 0.6);
    for (const [a, b, c, d] of [[ru0 - 0.08, rv0 - 0.08, ru1 + 0.08, rv0], [ru0 - 0.08, rv1, ru1 + 0.08, rv1 + 0.08], [ru0 - 0.08, rv0, ru0, rv1], [ru1, rv0, ru1 + 0.08, rv1]]) hq(B.dPlain, a, b, c, d, 0.005, C.peacockDeep);
  }
  // slim teak skirting on the inner walls
  const skirtU = (a, b, v, inward) => box(B.dTeak, a, v, 0, b, v + inward * 0.02, 0.12, C.teak, 1.2);
  const skirtV = (a, b, u, inward) => box(B.dTeak, u, a, 0, u + inward * 0.02, b, 0.12, C.teak, 1.2);
  obstRun(backOpen, hu0 + T, hu1 - T, (a, b) => skirtU(a, b, hv0 + T, 1));
  obstRun(lakeOpen, hu0 + T, hu1 - T, (a, b) => skirtU(a, b, hv1 - T, -1));
  skirtV(hv0 + T, hv1 - T, hu1 - T, -1);
  // peacock feature wall behind the counter (west inner face, between the two windows) with open teak shelves
  const FW0 = -8.95, FW1 = -1.95, FU = hu0 + T + 0.006;
  vq(B.dPlain, [FU, FW0], [FU, FW1], 0, HW, C.peacock, [1, 0]);
  // ceiling: the slab's white underside, honey-teak beams across
  for (let u = hu0 + T + 1.0; u < hu1 - T; u += 2.4) box(B.dTeak, u - 0.1, hv0 + T, RB - 0.26, u + 0.1, hv1 - T, RB, C.teak, 1.4);
  hq(B.dPlain, hu0 + T, hv0 + T, hu1 - T, hv1 - T, RB - 0.002, C.white, 0, false);
  // loggia soffit: fine teak slats under the white slab
  for (let u = vu0 - 0.2; u <= vu1 + 0.2; u += 0.28) box(B.dTeak, u - 0.045, 0.02, LR0 - 0.07, u + 0.045, COLV + 0.42, LR0 - 0.002, C.teakHoney, 1.4);
  // counter: teak plinth, tiled front (accent), honed marble top; back counter and the shelves on the feature wall
  const KU0c = -8.8, KU1c = -8.0, KV0c = -8.4, KV1c = -2.4;
  box(B.dTeak, KU0c, KV0c, 0, KU1c - 0.02, KV1c, 0.1, C.teakDark, 1.2);
  box(B.dPlain, KU0c, KV0c, 0.1, KU1c, KV1c, 1.0, C.white, 2);
  quad(B.atlas, P(KU1c + 0.012, KV0c + 0.05, 0.14), P(KU1c + 0.012, KV1c - 0.05, 0.14), P(KU1c + 0.012, KV1c - 0.05, 0.94), P(KU1c + 0.012, KV0c + 0.05, 0.94), C.white, dirL(1, 0),
    [[0, 0], [(KV1c - KV0c) / 0.6, 0], [(KV1c - KV0c) / 0.6, 0.8 / 0.6], [0, 0.8 / 0.6]]);
  box(B.dPlain, KU0c - 0.06, KV0c - 0.06, 1.0, KU1c + 0.08, KV1c + 0.06, 1.05, C.marble, 2);
  boxO(KU0c, KV0c, KU1c, KV1c, -0.2, 1.4);
  const BU0 = hu0 + T, BU1 = hu0 + T + 0.6;
  box(B.dTeak, BU0, KV0c, 0, BU1, KV1c, 0.9, C.teak, 1.2);
  box(B.dPlain, BU0, KV0c - 0.02, 0.9, BU1 + 0.03, KV1c + 0.02, 0.95, C.marble, 2);
  boxO(BU0, KV0c, BU1, KV1c, -0.2, 2.4);
  for (const w of [1.5, 1.95, 2.4]) box(B.dTeak, BU0, KV0c, w, BU0 + 0.28, KV1c, w + 0.045, C.teakHoney, 1.2);
  const potProf = (h, r) => [[r * 0.55, 0], [r * 0.9, h * 0.2], [r, h * 0.5], [r * 0.7, h * 0.85], [r * 0.45, h * 0.92], [r * 0.5, h]];
  for (const w of [1.545, 1.995, 2.445]) {
    for (let v = KV0c + 0.3; v < KV1c - 0.1; v += 0.5 + rnd() * 0.22) {
      const h = 0.16 + rnd() * 0.14, r = 0.06 + rnd() * 0.05, k = rnd();
      if (k > 0.86) { lat(B.metal, BU0 + 0.14, v, w, [[r * 0.7, 0], [r, h * 0.3], [r * 0.8, h * 0.8], [r * 0.5, h]], 8, C.brass); continue; }
      lat(B.dPlain, BU0 + 0.14, v, w, potProf(h, r), 7, (i) => (k < 0.45 ? (i % 2 ? C.indigo : C.white) : k < 0.7 ? (i === 2 ? C.white : C.vintage) : C.terracotta));
    }
  }
  // chai kettle (brass), espresso machine (steel), juice jars, a fruit bowl, a cake stand, stacked kulhads
  lat(B.metal, BU0 + 0.3, KV0c + 0.5, 0.95, [[0.15, 0], [0.17, 0.05], [0.2, 0.2], [0.19, 0.38], [0.12, 0.46], [0.06, 0.5], [0.07, 0.56], [0, 0.6]], 12, C.brass);
  box(B.metal, BU0 + 0.05, KV1c - 0.9, 0.95, BU0 + 0.5, KV1c - 0.35, 1.4, C.steel, 2);
  box(B.dPlain, BU0 + 0.42, KV1c - 0.85, 1.05, BU0 + 0.52, KV1c - 0.4, 1.22, C.iron, 2);
  for (const [v, col] of [[-6.6, C.orange], [-6.15, C.lime2]]) lat(B.dPlain, -8.4, v, 1.05, [[0.1, 0], [0.11, 0.02], [0.11, 0.3], [0.08, 0.34], [0.08, 0.36], [0, 0.37]], 10, (i) => (i < 3 ? col : C.steel));
  lat(B.dPlain, -8.4, -5.2, 1.05, [[0.04, 0], [0.18, 0.05], [0.2, 0.08], [0, 0.08]], 12, C.white);
  for (let k = 0; k < 6; k++) { const a = k * 1.1; lat(B.dPlain, -8.4 + Math.cos(a) * 0.09, -5.2 + Math.sin(a) * 0.09, 1.1 + (k > 3 ? 0.06 : 0), [[0.001, 0], [0.04, 0.012], [0.045, 0.04], [0.03, 0.07], [0, 0.08]], 6, k % 2 ? C.orange : C.lemon); }
  lat(B.dPlain, -8.4, -4.1, 1.05, [[0.16, 0], [0.16, 0.02], [0.04, 0.03], [0.03, 0.12], [0.17, 0.14], [0.17, 0.16]], 12, C.marble);
  for (let k = 0; k < 4; k++) lat(B.dPlain, -8.35, -3.3 + (k % 2) * 0.12, 1.05 + Math.floor(k / 2) * 0.09, [[0.035, 0], [0.045, 0.09], [0.04, 0.09], [0.03, 0.01]], 7, C.terracotta);
  // menu board on the feature wall above the shelves
  {
    const u = FU + 0.03, w0 = 2.75, w1 = 3.75, v0 = -6.9, v1 = v0 + (w1 - w0) * (160 / 128);
    quad(B.atlas, P(u, v0, w0), P(u, v1, w0), P(u, v1, w1), P(u, v0, w1), C.white, dirL(1, 0), RG.menu);
    box(B.dTeak, FU, v0 - 0.05, w0 - 0.05, u - 0.01, v1 + 0.05, w1 + 0.05, C.teakDark, 1.2);
  }
  // paintings on the street wall between the windows, thin brass frames
  for (const [uc, rg] of [[-6.5, RG.art1], [-2.4, RG.art2], [2.4, RG.art1], [6.5, RG.art2]]) {
    const v = hv0 + T + 0.03, wd = 1.1, ht = wd * 0.4, w0 = 1.85;
    quad(B.atlas, P(uc + wd / 2, v, w0), P(uc - wd / 2, v, w0), P(uc - wd / 2, v, w0 + ht), P(uc + wd / 2, v, w0 + ht), C.white, dirL(0, 1), rg);
    box(B.metal, uc - wd / 2 - 0.03, hv0 + T, w0 - 0.03, uc + wd / 2 + 0.03, v - 0.005, w0 + ht + 0.03, C.brass, 2);
  }
  // east picture window: a built-in teak window seat with monsoon cushions and dabu-print pillows
  {
    const o = eastOpen.find((q) => q.wide), u1 = hu1 - T, u0 = u1 - 0.62, v0 = o.c - o.w / 2 - 0.3, v1 = o.c + o.w / 2 + 0.3;
    box(B.dTeak, u0, v0, 0, u1, v1, 0.4, C.teak, 1.2);
    box(B.dPlain, u0 + 0.02, v0 + 0.04, 0.4, u1, v1 - 0.04, 0.5, C.monsoon, 2);
    for (let k = 0; k < 4; k++) {
      const vc = v0 + 0.55 + k * ((v1 - v0 - 1.1) / 3), col = k % 2 ? C.peacock : C.oatmeal;
      box(B.dPlain, u1 - 0.2, vc - 0.24, 0.5, u1 - 0.04, vc + 0.24, 0.9, col, 2);
      if (k % 2 === 0) quad(B.atlas, P(u1 - 0.205, vc - 0.22, 0.52), P(u1 - 0.205, vc + 0.22, 0.52), P(u1 - 0.205, vc + 0.22, 0.88), P(u1 - 0.205, vc - 0.22, 0.88), C.white, dirL(-1, 0), RG.dabu);
    }
    boxO(u0, v0, u1, v1, -0.2, 0.9);
    // carved teak console on the back wall: blue pottery and a brass urli
    const cv = hv0 + T;
    box(B.dTeak, 1.5, cv, 0.78, 3.7, cv + 0.42, 0.84, C.teakHoney, 1.2);
    for (const u of [1.6, 3.6]) box(B.dTeak, u - 0.04, cv + 0.05, 0, u + 0.04, cv + 0.37, 0.78, C.teak, 1.2);
    for (let u = 1.7; u < 3.55; u += 0.2) box(B.dTeak, u, cv + 0.4, 0.62, u + 0.1, cv + 0.43, 0.76, C.teak, 1.2);
    lat(B.dPlain, 1.9, cv + 0.2, 0.84, potProf(0.42, 0.13), 10, (i) => (i % 2 ? C.indigo : C.white));
    lat(B.dPlain, 2.3, cv + 0.2, 0.84, potProf(0.28, 0.1), 10, (i) => (i === 2 ? C.white : C.vintage));
    lat(B.metal, 3.1, cv + 0.21, 0.84, [[0.1, 0], [0.22, 0.04], [0.26, 0.1], [0.25, 0.12], [0.0, 0.1]], 14, C.brass);
    boxO(1.5, cv, 3.7, cv + 0.42, -0.2, 0.9);
  }
  // pendants: woven cane drums with a brass cap and a warm bulb (one over each hall table, two over the counter)
  const pendant = (u, v, w0) => {
    beam(B.dPlain, [u, v, RB - 0.26], [u, v, w0 + 0.3], 0.006, C.iron, 3);
    lat(B.dPlain, u, v, w0, [[0.21, 0], [0.22, 0.03], [0.22, 0.27], [0.21, 0.3]], 12, C.rattan);
    lat(B.dPlain, u, v, w0 + 0.3, [[0.21, 0], [0.2, -0.27], [0.19, -0.29]], 12, C.cane);
    lat(B.metal, u, v, w0 + 0.3, [[0.21, 0], [0.1, 0.02], [0.03, 0.05], [0, 0.06]], 10, C.brass);
    lat(B.glow, u, v, w0 + 0.04, [[0.001, 0], [0.07, 0.06], [0.05, 0.16], [0, 0.18]], 6, C.pendant);
  };

  // ---- furniture: instanced chairs and round table settings; square, long and lounge tables ------------------------
  const seats = neelSeats(neel);
  const tables = neel.tables || [];
  tables.forEach(([u, v, shape, chairs], ti) => {
    if (v < hv1 - T) pendant(u, v, 2.25);
    if (shape === 'square') {
      box(B.dPlain, u - 0.035, v - 0.035, 0, u + 0.035, v + 0.035, TABLE_H - 0.03, C.iron, 2);
      box(B.dPlain, u - 0.24, v - 0.24, 0, u + 0.24, v + 0.24, 0.025, C.iron, 2);
      box(B.dPlain, u - 0.38, v - 0.38, TABLE_H - 0.03, u + 0.38, v + 0.38, TABLE_H, C.terrazzo, 2);
      box(B.dPlain, u - 0.39, v - 0.11, TABLE_H, u + 0.39, v + 0.11, TABLE_H + 0.004, C.monsoon, 2);
      lat(B.dPlain, u, v, TABLE_H + 0.004, potProf(0.14, 0.04), 8, (i) => (i % 2 ? C.indigo : C.white));
      addCrossedCard(B.card, ...P(u, v, TABLE_H + 0.1), 0.14, 0.12, yaw + ti, C.marigold, 0.2);
      for (const s of [-1, 1]) {
        lat(B.dPlain, u + s * 0.2, v, TABLE_H + 0.004, [[0.07, 0], [0.075, 0.008], [0, 0.012]], 10, C.white);
        lat(B.dPlain, u + s * 0.2, v, TABLE_H + 0.016, [[0.026, 0], [0.04, 0.055], [0.036, 0.06]], 8, C.terracotta);
      }
      boxO(u - 0.42, v - 0.42, u + 0.42, v + 0.42, -0.2, 0.95);
    } else if (shape === 'long') {
      const half = Math.max(...chairs.map((c) => Math.abs(c[0]))) + 0.55, hd = 0.46;
      box(B.dTeak, u - half, v - hd, TABLE_H - 0.045, u + half, v + hd, TABLE_H, C.teakHoney, 1.2);
      for (const s of [-1, 1]) {        // slim black steel trestles
        const tu = u + s * (half - 0.35);
        box(B.dPlain, tu - 0.03, v - hd + 0.06, 0, tu + 0.03, v - hd + 0.1, TABLE_H - 0.045, C.iron, 2);
        box(B.dPlain, tu - 0.03, v + hd - 0.1, 0, tu + 0.03, v + hd - 0.06, TABLE_H - 0.045, C.iron, 2);
        box(B.dPlain, tu - 0.03, v - hd + 0.06, TABLE_H - 0.09, tu + 0.03, v + hd - 0.06, TABLE_H - 0.045, C.iron, 2);
      }
      box(B.dPlain, u - half + 0.1, v - 0.16, TABLE_H, u + half - 0.1, v + 0.16, TABLE_H + 0.004, C.monsoon, 2);
      quad(B.atlas, P(u - half + 0.12, v - 0.14, TABLE_H + 0.0055), P(u + half - 0.12, v - 0.14, TABLE_H + 0.0055), P(u + half - 0.12, v + 0.14, TABLE_H + 0.0055), P(u - half + 0.12, v + 0.14, TABLE_H + 0.0055), C.white, UP,
        [[DECAL + (514 - PAINT_X) / ATLAS_W, 1 - 190 / ATLAS_H], [DECAL + (638 - PAINT_X) / ATLAS_W, 1 - 190 / ATLAS_H], [DECAL + (638 - PAINT_X) / ATLAS_W, 1 - 130 / ATLAS_H], [DECAL + (514 - PAINT_X) / ATLAS_W, 1 - 130 / ATLAS_H]]);
      for (const [du, dv] of chairs) {
        lat(B.dPlain, u + du, v + dv * 0.48, TABLE_H + 0.004, [[0.12, 0], [0.125, 0.012], [0.11, 0.016], [0, 0.017]], 12, C.white);
        lat(B.metal, u + du + 0.17, v + dv * 0.55, TABLE_H + 0.004, [[0.028, 0], [0.034, 0.09], [0.031, 0.095]], 8, C.brass);
      }
      for (const du of [-1.4, 0, 1.4]) {
        lat(B.dPlain, u + du, v, TABLE_H + 0.004, potProf(0.16, 0.05), 8, (i) => (i % 2 ? C.indigo : C.white));
        addCrossedCard(B.card, ...P(u + du, v, TABLE_H + 0.12), 0.18, 0.14, yaw + du, du ? C.marigold : C.jasmine, 0.2);
      }
      for (const du of [-0.7, 0.7]) {    // brass table lanterns
        lat(B.metal, u + du, v, TABLE_H + 0.004, [[0.06, 0], [0.06, 0.02], [0.05, 0.02]], 8, C.brass);
        lat(B.glow, u + du, v, TABLE_H + 0.024, [[0.045, 0], [0.045, 0.12], [0, 0.125]], 8, C.lantern);
        lat(B.metal, u + du, v, TABLE_H + 0.144, [[0.06, 0], [0.02, 0.05], [0.01, 0.09]], 8, C.brass);
      }
      boxO(u - half, v - hd, u + half, v + hd, -0.2, 0.95);
    } else if (shape === 'lounge') {
      // low round teak coffee table with a brass tray and a lantern
      lat(B.dTeak, u, v, 0, [[0.36, 0], [0.4, 0.04], [0.16, 0.06], [0.14, 0.3], [0.5, 0.32], [0.5, 0.38], [0, 0.38]], 16, C.teakHoney);
      lat(B.metal, u, v, 0.38, [[0.24, 0], [0.25, 0.02], [0.23, 0.02], [0, 0.005]], 14, C.brass);
      lat(B.glow, u + 0.1, v + 0.05, 0.4, [[0.05, 0], [0.05, 0.14], [0, 0.15]], 8, C.lantern);
      lat(B.dPlain, u - 0.14, v - 0.06, 0.4, [[0.045, 0], [0.05, 0.08], [0.045, 0.085]], 8, C.white);
      boxO(u - 0.52, v - 0.52, u + 0.52, v + 0.52, -0.2, 0.6);
    } else boxO(u - ROUND_R - 0.04, v - ROUND_R - 0.04, u + ROUND_R + 0.04, v + ROUND_R + 0.04, -0.2, 0.95);
  });
  for (let k = 0; k < 2; k++) pendant(-8.4, -6.9 + k * 3.2, 2.35);
  for (const st of seats) boxO(st.u - 0.21, st.v - 0.21, st.u + 0.21, st.v + 0.21, -0.2, 0.9);

  // chair: slim vintage-blue frame, woven cane seat and back panel (local plan coords: front = +y, seat centre at 0)
  const chairB = makeBucket();
  {
    const paint = C.vintage, g = new Frame2D(0, 0, 0, 0);
    const rb = (x0, y0, z0, x1, y1, z1, col) => g.box(chairB, x0, y0, z0, x1, y1, z1, col, 1);
    for (const sx of [-1, 1]) {
      addBeam(chairB, [sx * 0.2, 0.18, 0], [sx * 0.195, 0.17, 0.44], 0.017, paint, 5);           // front legs
      addBeam(chairB, [sx * 0.2, -0.2, 0], [sx * 0.2, -0.19, 0.44], 0.017, paint, 5);             // back legs
      addBeam(chairB, [sx * 0.2, -0.19, 0.44], [sx * 0.2, -0.25, 0.86], 0.016, paint, 5);         // raked back posts
    }
    rb(-0.215, -0.21, 0.42, 0.215, 0.2, 0.445, paint);                                              // seat frame
    rb(-0.19, -0.18, 0.445, 0.19, 0.18, 0.462, C.cane);                                             // woven cane seat
    rb(-0.205, -0.225, 0.56, 0.205, -0.205, 0.8, C.cane);                                           // cane back panel
    rb(-0.215, -0.235, 0.8, 0.215, -0.215, 0.84, paint);                                            // top rail
    rb(-0.215, -0.22, 0.54, 0.215, -0.2, 0.565, paint);
    for (const y of [0.17, -0.19]) rb(-0.2, y - 0.01, 0.15, 0.2, y + 0.01, 0.17, paint);
    rb(-0.19, -0.16, 0.462, 0.19, 0.15, 0.49, C.linen);                                             // thin linen seat pad
  }
  // round table setting: honey-teak top on a slim black pedestal, a monsoon runner, a blue-pottery bud vase with
  // marigold and jasmine, two chai glasses on white saucers, a plate of snacks
  const tableB = makeBucket();
  {
    lathe(tableB, 0, 0, 0, [[0.24, 0], [0.24, 0.02], [0.08, 0.04], [0.035, 0.08], [0.03, 0.68], [0.08, 0.71]], 10, C.iron);
    lathe(tableB, 0, 0, 0, [[0.47, 0.71], [0.48, 0.725], [0.48, 0.745], [0.47, 0.75], [0, 0.751]], 24, C.teakHoney);
    lathe(tableB, 0, 0, 0, [[0.0, 0.71], [0.47, 0.71]], 18, mul(C.teak, 0.8));
    const g = new Frame2D(0, 0, 0, 0);
    g.box(tableB, -0.44, -0.1, TABLE_H, 0.44, 0.1, TABLE_H + 0.004, C.monsoon, 1);
    lathe(tableB, 0, 0, TABLE_H + 0.004, [[0.03, 0], [0.05, 0.04], [0.045, 0.1], [0.022, 0.14], [0.028, 0.16]], 8, (i) => (i === 2 ? C.white : C.indigo));
    for (let k = 0; k < 5; k++) { const a = k * 1.26; lathe(tableB, Math.cos(a) * 0.035, Math.sin(a) * 0.035, TABLE_H + 0.17 + (k % 2) * 0.03, [[0.001, -0.02], [0.03, 0], [0.025, 0.02], [0, 0.03]], 5, k % 3 ? C.marigold : C.jasmine); }
    for (const [x, y] of [[0.24, 0.2], [-0.24, -0.2]]) {
      lathe(tableB, x, y, TABLE_H + 0.004, [[0.07, 0], [0.075, 0.008], [0, 0.012]], 12, C.white);
      lathe(tableB, x, y, TABLE_H + 0.016, [[0.026, 0], [0.034, 0.075], [0.032, 0.08]], 8, (i) => (i ? C.oatmeal : C.terracotta));
      // a teaspoon resting on the saucer rim and a folded cotton napkin at the place, its corner turned back
      const sx = Math.sign(x);
      g.box(tableB, x + sx * 0.035, y - 0.004, TABLE_H + 0.013, x + sx * 0.095, y + 0.004, TABLE_H + 0.016, mul(C.white, 0.78), 1);
      lathe(tableB, x + sx * 0.03, y, TABLE_H + 0.012, [[0.011, 0], [0.012, 0.004], [0, 0.005]], 6, mul(C.white, 0.8));
      g.box(tableB, x - sx * 0.02 - 0.07, y - sx * 0.13 - 0.05, TABLE_H + 0.004, x - sx * 0.02 + 0.07, y - sx * 0.13 + 0.05, TABLE_H + 0.012, C.linen, 1);
      g.box(tableB, x - sx * 0.02 - 0.065, y - sx * 0.13 - 0.045, TABLE_H + 0.012, x - sx * 0.02 + 0.02, y - sx * 0.13 + 0.045, TABLE_H + 0.017, mul(C.linen, 0.95), 1);
    }
    // a water carafe and an upturned tumbler on its cap
    lathe(tableB, 0.2, -0.24, TABLE_H + 0.004, [[0.045, 0], [0.058, 0.04], [0.056, 0.12], [0.024, 0.18], [0.022, 0.2], [0, 0.201]], 10, C.sky);
    lathe(tableB, 0.2, -0.24, TABLE_H + 0.205, [[0.028, 0], [0.034, 0.07], [0, 0.071]], 8, mul(C.sky, 1.08));
    lathe(tableB, -0.2, 0.22, TABLE_H + 0.004, [[0.12, 0], [0.125, 0.012], [0.11, 0.016], [0, 0.017]], 14, (i) => (i === 1 ? C.vintage : C.white));
    for (let k = 0; k < 3; k++) lathe(tableB, -0.2 + Math.cos(k * 2.1) * 0.04, 0.22 + Math.sin(k * 2.1) * 0.04, TABLE_H + 0.02, [[0.001, 0], [0.03, 0.008], [0.02, 0.022], [0, 0.025]], 5, k ? C.orange : C.lemon);
  }

  // ---- lounge cushions (monsoon seat pads, peacock / oatmeal / dabu back cushions), cane armchairs ----------------------
  for (const r of sofaRuns) {
    const u0 = Math.min(r.u0, r.u1), u1 = Math.max(r.u0, r.u1), alongV = r.back[0] !== 0;
    box(B.dPlain, u0 + 0.02, r.v0 + 0.02, 0.3, u1 - 0.02, r.v1 - 0.02, 0.44, C.monsoon, 2);
    const L = alongV ? r.v1 - r.v0 : u1 - u0, n = Math.max(1, Math.round(L / 0.72));
    for (let k = 0; k < n; k++) {
      const a = (alongV ? r.v0 : u0) + (L * k) / n + 0.04, b = (alongV ? r.v0 : u0) + (L * (k + 1)) / n - 0.04;
      const col = [C.oatmeal, C.peacockSoft, C.linen, C.vintage][(k + (alongV ? 0 : 2)) % 4];
      if (alongV) {
        const ub = r.back[0] > 0 ? u1 : u0, ui = ub - r.back[0] * 0.2;
        box(B.dPlain, Math.min(ub, ui), a, 0.44, Math.max(ub, ui), b, 0.86, col, 2);
        if (k % 2 === 0) quad(B.atlas, P(ui - r.back[0] * 0.005, a + 0.05, 0.47), P(ui - r.back[0] * 0.005, b - 0.05, 0.47), P(ui - r.back[0] * 0.005, b - 0.05, 0.83), P(ui - r.back[0] * 0.005, a + 0.05, 0.83), C.white, dirL(-r.back[0], 0), RG.dabu);
      } else {
        const vb = r.v1, vi = vb - 0.2;
        box(B.dPlain, a, vi, 0.44, b, vb, 0.86, col, 2);
        if (k % 2 === 0) quad(B.atlas, P(a + 0.05, vi - 0.005, 0.47), P(b - 0.05, vi - 0.005, 0.47), P(b - 0.05, vi - 0.005, 0.83), P(a + 0.05, vi - 0.005, 0.83), C.white, dirL(0, -1), RG.dabu);
      }
    }
  }
  // cane lounge armchairs facing each sofa: a woven tub on turned teak legs, rolled arms and a curved top rail, a deep
  // boxed seat cushion with a domed top and a soft back cushion under a bolster (no square slabs)
  const armchair = (u, v, a) => {
    const fr = new Frame2D(...P(u, v, 0).slice(0, 2), F, yaw + a);
    const bx = (x0, y0, z0, x1, y1, z1, col) => fr.box(B.dPlain, x0, y0, z0, x1, y1, z1, col, 2);
    const W = (x, y, z) => fr.pt(x, y, z);
    const caneD = mul(C.cane, 0.86);
    // the tub: seat frame, arm panels and back panel, set in from the rolled edges
    bx(-0.31, -0.3, 0.14, 0.31, 0.33, 0.3, C.cane);
    bx(-0.33, -0.31, 0.3, -0.27, 0.3, 0.52, caneD); bx(0.27, -0.31, 0.3, 0.33, 0.3, 0.52, caneD);
    // the back: a woven shell curving round under the top rail (both faces), down to the seat frame
    // rolled arms that sweep round into the curved top rail (one continuous cane roll)
    const roll = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, ang = Math.PI * t;                         // 0: right arm front, 1: left arm front
      if (t < 0.22) { const q = t / 0.22; roll.push(W(0.3, 0.33 - q * 0.6, 0.53 + q * 0.03)); }
      else if (t > 0.78) { const q = (t - 0.78) / 0.22; roll.push(W(-0.3, -0.27 + q * 0.6, 0.56 - q * 0.03)); }
      else { const q = (t - 0.22) / 0.56, b = Math.PI * q; roll.push(W(0.3 * Math.cos(b), -0.27 - 0.08 * Math.sin(b), 0.56 + 0.14 * Math.sin(b))); }
      void ang;
    }
    tube(B.dPlain, roll, 0.048, 6, C.cane);
    const bwd = W(0, -1, 0), o0 = W(0, 0, 0), hOut = [bwd[0] - o0[0], bwd[1] - o0[1], 0], hIn = [-hOut[0], -hOut[1], 0];
    for (let k = 0; k < 8; k++) {
      const b0 = (Math.PI * k) / 8, b1 = (Math.PI * (k + 1)) / 8;
      const x0 = 0.3 * Math.cos(b0), y0 = -0.27 - 0.08 * Math.sin(b0), z0 = 0.56 + 0.14 * Math.sin(b0);
      const x1 = 0.3 * Math.cos(b1), y1 = -0.27 - 0.08 * Math.sin(b1), z1 = 0.56 + 0.14 * Math.sin(b1);
      quad(B.dPlain, W(x0, y0, 0.3), W(x1, y1, 0.3), W(x1, y1, z1), W(x0, y0, z0), caneD, hOut);
      quad(B.dPlain, W(x0, y0 + 0.03, 0.3), W(x1, y1 + 0.03, 0.3), W(x1, y1 + 0.03, z1), W(x0, y0 + 0.03, z0), C.cane, hIn);
    }
    for (const sx of [-0.3, 0.3]) addSphere(B.dPlain, ...W(sx, 0.33, 0.53), 0.049, 0.049, 0.049, 6, 3, C.cane);
    // a cane apron band and turned teak legs
    tube(B.dPlain, [W(-0.31, 0.335, 0.2), W(0.31, 0.335, 0.2)], 0.022, 5, caneD);
    for (const sx of [-0.27, 0.27]) for (const sy of [-0.26, 0.29]) lathe(B.dPlain, ...W(sx, sy, 0), [[0.022, 0], [0.03, 0.06], [0.034, 0.1], [0.03, 0.14], [0, 0.145]], 6, C.teakDark);
    // boxed seat cushion with a domed top
    bx(-0.26, -0.26, 0.3, 0.26, 0.32, 0.4, C.linen);
    addSphere(B.dPlain, ...W(0, 0.03, 0.4), 0.26, 0.26, 0.035, 10, 3, mul(C.linen, 1.02));
    // back cushion (soft slab) and a peacock bolster along its top
    bx(-0.24, -0.29, 0.42, 0.24, -0.15, 0.62, C.peacockSoft);
    tube(B.dPlain, [W(-0.23, -0.2, 0.63), W(0.23, -0.2, 0.63)], 0.06, 8, mul(C.peacockSoft, 0.94));
    for (const sx of [-0.23, 0.23]) addSphere(B.dPlain, ...W(sx, -0.2, 0.63), 0.06, 0.06, 0.06, 6, 3, mul(C.peacockSoft, 0.9));
    boxO(u - 0.4, v - 0.4, u + 0.4, v + 0.4, -0.2, 0.8);
  };
  for (const [lu, lv] of lounges) {
    const s = Math.sign(lu) || 1;
    for (const [du, dv] of [[-s * 1.6, -0.55], [-s * 1.1, -1.95]]) armchair(lu + du, lv + dv, Math.atan2(du, -dv));   // facing the coffee table
  }

  // ---- plants: leaf fans (palms, monstera, lemon, olive, grasses) on the wind-sway material ------------------------------
  const pot = (u, v, w, h, r, col, plant, tall = 1) => {
    lat(B.dPlain, u, v, w, [[r * 0.7, 0], [r * 0.92, h * 0.85], [r * 1.0, h * 0.9], [r * 1.0, h], [r * 0.9, h * 0.97], [r * 0.85, h * 0.9]], 10, col);
    lat(B.dPlain, u, v, w + h * 0.9, [[r * 0.86, 0], [0, 0.01]], 10, mul(C.teakDark, 0.7));
    if (plant === 'geranium') {
      { const c = P(u, v, w + h - 0.04); dreamPots.push({ dreamGeo: buildDreamClump({ seed: 7900 + dreamPots.length * 11, x: c[0], y: c[1], z: c[2], rx: r * 1.05, ry: r * 1.05, h: r * 1.1, cells: [DL.small], tint: [0.4, 0.56, 0.3], card: 0.2, flowerCell: DL.floret, flowerTint: [1, 0.16, 0.12], flowerShare: 0.6 }) }); }
      for (let k = 0; k < 3; k++) addCrossedCard(potJunk, ...P(u + (rnd() - 0.5) * r, v + (rnd() - 0.5) * r, w + h - 0.02), r * 2.4, r * 2.0, rnd() * 3, k ? C.geranium : C.leaf, 0.25);
    } else if (plant) leafFan(u, v, w + h * 0.9, plant, tall);
  };
  function leaf(base, dir, len, wid, col, droop = 0.25) {
    const dl = Math.hypot(...dir); dir = dir.map((q) => q / dl);
    const side = [-dir[1], dir[0], 0], sl = Math.hypot(side[0], side[1]) || 1;
    const sx = side[0] / sl * wid, sy = side[1] / sl * wid;
    const tip = [base[0] + dir[0] * len, base[1] + dir[1] * len, base[2] + dir[2] * len - len * droop];
    const mid = [base[0] + dir[0] * len * 0.45, base[1] + dir[1] * len * 0.45, base[2] + dir[2] * len * 0.45 + 0.01];
    const l1 = [mid[0] + sx, mid[1] + sy, mid[2]], l2 = [mid[0] - sx, mid[1] - sy, mid[2]];
    const n1 = faceNormal(base, l1, tip), nn = n1[2] < 0 ? [-n1[0], -n1[1], -n1[2]] : n1;
    const nb = [nn[0] * 0.5 + dir[0] * 0.3, nn[1] * 0.5 + dir[1] * 0.3, nn[2] * 0.5 + 0.5];
    tri(B.leaf, base, l1, tip, nb, col); tri(B.leaf, base, tip, l2, nb, col, TIP2);
  }
  // potted lemon and olive trees are Dream leaf-card trees (veg-species.js) baked into the city's static foliage batch;
  // the old leaf triangles and stems still run into a discarded bucket so every later random draw stays put
  const potJunk = makeBucket(), dreamPots = [];
  const potTree = (species, c0, tall) => {
    const sp = buildDreamSpecies(species, 9000 + dreamPots.length * 7);
    for (const g of sp.lods || []) g?.dispose();
    const geo = sp.parts.leaves, yaw = ((c0[0] * 12.9898 + c0[1] * 78.233) % 1) * Math.PI * 2;
    geo.applyMatrix4(new THREE.Matrix4().compose(s2t(c0[0], c0[1], c0[2] - 0.02), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(tall, tall, tall)));
    dreamPots.push({ dreamGeo: geo });
  };
  function leafFan(u, v, w, kind, tall = 1) {
    const c0 = P(u, v, w);
    if (kind === 'lemon' || kind === 'olive') {
      const olive = kind === 'olive', crownZ = (olive ? 1.15 : 0.9) * tall, R = olive ? 0.62 : 0.5, n = olive ? 150 : 90;
      potTree(olive ? 'potted_olive' : 'potted_lemon', c0, tall);
      const keepLeaf = B.leaf, keepPlain = B.dPlain;
      B.leaf = potJunk; B.dPlain = potJunk;
      addBeam(B.dPlain, c0, [c0[0], c0[1], c0[2] + crownZ], olive ? 0.045 : 0.03, olive ? C.bronze : C.teakDark, 5);
      if (olive) for (const a of [0.6, 2.8, 4.6]) addBeam(B.dPlain, [c0[0], c0[1], c0[2] + crownZ * 0.8], [c0[0] + Math.cos(a) * R * 0.6, c0[1] + Math.sin(a) * R * 0.6, c0[2] + crownZ + 0.25], 0.022, C.bronze, 4);
      // olive: silvery sprays clustered round the three branch tips and the leader, so the crown reads as foliage masses
      const tips = [[0, 0, crownZ + 0.35], ...[0.6, 2.8, 4.6].map((t) => [Math.cos(t) * R * 0.6, Math.sin(t) * R * 0.6, crownZ + 0.25])];
      for (let k = 0, nn = olive ? 420 : n; k < nn; k++) {
        const a = rnd() * Math.PI * 2, el = (rnd() - 0.35) * 1.3, rr = R * (0.45 + 0.55 * Math.sqrt(rnd()));
        const t = tips[k % 4], cr = 0.18 + rnd() * 0.3;
        const base = olive
          ? [c0[0] + t[0] + Math.cos(a) * cr * Math.cos(el), c0[1] + t[1] + Math.sin(a) * cr * Math.cos(el), c0[2] + t[2] + Math.sin(el) * cr * 0.8]
          : [c0[0] + Math.cos(a) * rr * Math.cos(el), c0[1] + Math.sin(a) * rr * Math.cos(el), c0[2] + crownZ + 0.25 + Math.sin(el) * R * 0.65];
        const col = olive ? (rnd() < 0.55 ? C.olive : rnd() < 0.5 ? C.oliveDark : calibratedRgb('#9aa889')) : (rnd() < 0.5 ? C.leaf : rnd() < 0.5 ? C.leafDark : C.leafLight);
        leaf(base, [Math.cos(a + 0.5), Math.sin(a + 0.5), (rnd() - 0.4) * 0.8], olive ? 0.15 : 0.15, olive ? 0.042 : 0.06, col, 0);
      }
      B.leaf = keepLeaf; B.dPlain = keepPlain;
      if (!olive) for (let k = 0; k < 9; k++) { const a = rnd() * 6.28, rr = 0.25 + rnd() * 0.25; lathe(B.dPlain, c0[0] + Math.cos(a) * rr, c0[1] + Math.sin(a) * rr, c0[2] + crownZ + rnd() * 0.5, [[0.001, 0], [0.035, 0.025], [0, 0.065]], 5, C.lemon); }
      return;
    }
    if (kind === 'grass') {
      for (let k = 0; k < 34; k++) {
        const a = rnd() * Math.PI * 2, rr = rnd() * 0.18, el = 1.05 + rnd() * 0.4;
        const base = [c0[0] + Math.cos(a) * rr, c0[1] + Math.sin(a) * rr, c0[2]];
        leaf(base, [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)], (0.55 + rnd() * 0.35) * tall, 0.018, rnd() < 0.6 ? C.grass : C.grassDry, 0.12);
      }
      return;
    }
    if (kind === 'tulsi') {
      dreamPots.push({ dreamGeo: buildDreamClump({ seed: 7950 + dreamPots.length * 11, x: c0[0], y: c0[1], z: c0[2] + 0.04, rx: 0.22, ry: 0.22, h: 0.4, cells: [DL.small], tint: [0.3, 0.46, 0.24], card: 0.2, density: 1.3 }) });
      const keepLeaf = B.leaf; B.leaf = potJunk;
      for (let k = 0; k < 60; k++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.2, h = rnd() * 0.32;
        leaf([c0[0] + Math.cos(a) * rr, c0[1] + Math.sin(a) * rr, c0[2] + 0.05 + h], [Math.cos(a), Math.sin(a), 0.6], 0.07, 0.03, rnd() < 0.6 ? C.tulsi : C.leafDark, 0);
      }
      B.leaf = keepLeaf;
      return;
    }
    // the hall's palm and monstera are Dream modelled plants (a low palm crown, split monstera leaves); the old fan of leaf
    // triangles runs into the discarded bucket so later random draws stay put
    const conv = kind === 'palm' || kind === 'monstera', keepFan = B.leaf;
    if (conv) { potTree(kind === 'palm' ? 'potted_palm' : 'monstera', c0, kind === 'palm' ? 0.75 : 0.95); B.leaf = potJunk; }
    const big = kind === 'palm' ? 1 : 0.7, n = kind === 'palm' ? 16 : 12;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rnd() * 0.4, el = 0.35 + rnd() * 0.75;
      const col = rnd() < 0.5 ? C.leaf : rnd() < 0.5 ? C.leafDark : C.leafLight;
      leaf([c0[0], c0[1], c0[2]], [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)], (0.55 + rnd() * 0.3) * big, kind === 'palm' ? 0.08 : 0.2, col);
    }
    B.leaf = keepFan;
  }
  // hall corners: a palm and monstera in terracotta / white glazed pots
  for (const [u, v, kind, col] of [[hu1 - T - 0.45, hv0 + T + 0.45, 'palm', C.terracotta], [hu1 - T - 0.45, hv1 - T - 0.6, 'monstera', C.white], [-6.0, hv0 + T + 0.45, 'monstera', C.white], [hu0 + T + 0.45, hv1 - T - 0.5, 'palm', C.terracotta]]) {
    pot(u, v, 0, 0.55, 0.3, col, kind); boxO(u - 0.33, v - 0.33, u + 0.33, v + 0.33, -0.2, 1.0);
  }
  // olive trees in tall pots at the jetty stair head and the loggia corners; grasses in the planter benches
  for (const s of [-1, 1]) {
    pot(s * (ju1 + 0.75), vv1 - 0.6, 0, 0.75, 0.34, C.oatmeal, 'olive');
    boxO(s * (ju1 + 0.75) - 0.38, vv1 - 0.98, s * (ju1 + 0.75) + 0.38, vv1 - 0.22, -0.2, 1.0);
    leafFan(s * (vu1 - 0.46), 1.06, 0.55, 'grass', 1.1);
    pot(s * 11.3, COLV + 0.75, 0, 0.62, 0.3, C.terracotta, 'lemon');
    boxO(s * 11.3 - 0.33, COLV + 0.42, s * 11.3 + 0.33, COLV + 1.08, -0.2, 1.0);
  }
  // court: lemon trees in big terracotta pots, grasses by the pavilion
  for (const [u, v] of [[cu0 + 1.0, -9.6], [cu0 + 1.0, -4.0], [-12.2, -9.6]]) { pot(u, v, CZ, 0.62, 0.36, C.terracotta, 'lemon'); boxO(u - 0.38, v - 0.38, u + 0.38, v + 0.38, G - 0.3, 1.0); }
  for (const v of [-10.2, -4.5]) leafFan(-12.0, v + 0.0001, CZ, 'grass', 0.9);
  // roof garden: grasses and lavender-ish tufts in the long planters, two olive trees in the corner planters
  for (let u = -9.4; u <= 9.4; u += 0.95) if (Math.abs(u) > 1.1) leafFan(u, -0.92, RZ + 0.5, 'grass', 0.75);
  for (const v of [-9.9, -3.2]) for (const s of [-1, 1]) leafFan(s * 9.2, v, RZ + 0.5, 'olive', 0.9);
  // street windows' planters: geraniums and trailing green
  for (const o of backOpen.filter((q) => !q.door)) for (let k = 0; k < 3; k++) addCrossedCard(B.card, ...P(o.c - 0.4 + k * 0.4, hv0 - 0.33, 0.3), 0.42, 0.32, yaw + k, k === 1 ? C.leaf : C.geranium, 0.25);

  // ---- the entrance: marigold toran over the door, a brass urli with floating flowers, a tulsi planter, a rangoli
  //      inlay at the threshold and little brass diyas on the steps --------------------------------------------------------
  {
    const o = backOpen.find((q) => q.door), l = o.c - o.w / 2 - 0.05, r = o.c + o.w / 2 + 0.05, v = hv0 - 0.06, w = o.head - 0.06;
    const pts = [];
    for (let k = 0; k <= 16; k++) { const t = k / 16; pts.push(P(l + (r - l) * t, v, w - 0.16 * Math.sin(Math.PI * t) - 0.04 * Math.abs(Math.sin(Math.PI * t * 4)))); }
    tube(B.dPlain, pts, 0.034, 5, (i) => (i % 2 ? C.marigold : C.marigoldDeep));
    for (let k = 1; k < 8; k++) {        // short hanging strands with a mango leaf at the end
      const t = k / 8, p = P(l + (r - l) * t, v, w - 0.16 * Math.sin(Math.PI * t) - 0.04 * Math.abs(Math.sin(Math.PI * t * 4)));
      const len = 0.18 + (k % 2) * 0.1, q = [p[0], p[1], p[2] - len];
      tube(B.dPlain, [p, [p[0], p[1], p[2] - len * 0.5], q], 0.022, 4, (i) => (i ? C.marigoldDeep : C.marigold));
      const fwd = dirL(0, -1);
      pushTri(B.dPlain, q, [q[0] + 0.03 * fwd[1], q[1] - 0.03 * fwd[0], q[2] - 0.04], [q[0], q[1], q[2] - 0.12], fwd, [0, 0], [1, 0], [0.5, 1], C.mango);
      pushTri(B.dPlain, q, [q[0], q[1], q[2] - 0.12], [q[0] - 0.03 * fwd[1], q[1] + 0.03 * fwd[0], q[2] - 0.04], fwd, [0, 0], [0.5, 1], [1, 0], C.mango);
    }
    // urli on the west cheek wall: wide shallow brass bowl, water, floating marigold and rose heads
    const UU = -2.62, UV = hv0 - 0.75, UW = 0.56;
    lat(B.metal, UU, UV, UW, [[0.12, 0], [0.24, 0.05], [0.31, 0.12], [0.33, 0.15], [0.3, 0.15], [0.0, 0.08]], 16, C.brass);
    lat(B.dPlain, UU, UV, UW + 0.12, [[0.29, 0], [0, 0.002]], 16, C.water);
    for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.3, rr = k ? 0.16 + (k % 2) * 0.05 : 0; lat(B.dPlain, UU + Math.cos(a) * rr, UV + Math.sin(a) * rr, UW + 0.12, [[0.001, 0], [0.045, 0.01], [0.04, 0.03], [0, 0.04]], 7, k % 3 === 0 ? C.bougPink : k % 2 ? C.marigold : C.marigoldDeep); }
    // tulsi planter on the east cheek wall: a small square white planter, basil in it
    box(B.dPlain, 2.42, UV - 0.2, UW, 2.82, UV + 0.2, UW + 0.36, C.white, 2);
    box(B.dPlain, 2.38, UV - 0.24, UW + 0.36, 2.86, UV + 0.24, UW + 0.4, C.peacock, 2);
    leafFan(2.62, UV, UW + 0.38, 'tulsi');
    // rangoli inlaid in the landing just outside the doors
    const rv = hv0 - 0.42, rs = 0.38;
    quad(B.atlas, P(-rs, rv - rs, 0.004), P(rs, rv - rs, 0.004), P(rs, rv + rs, 0.004), P(-rs, rv + rs, 0.004), C.white, UP, RG.rangoli);
    // diyas: little clay lamps on the step ends
    for (const [u, vv, ww] of [[-2.15, ev0 + 0.25, -0.3], [2.15, ev0 + 0.25, -0.3], [-2.15, ev0 + 0.75, -0.15], [2.15, ev0 + 0.75, -0.15]]) {
      lat(B.dPlain, u, vv, ww + 0.003, [[0.04, 0], [0.06, 0.025], [0.055, 0.03], [0, 0.02]], 8, C.clay);
      lat(B.glow, u, vv, ww + 0.03, [[0.012, 0], [0.008, 0.04], [0, 0.06]], 5, C.diya);
    }
  }

  // ---- lamp posts (slim black posts, brass-capped lanterns) and wall sconces --------------------------------------
  const lampPost = (u, v, w, h = 3.1) => {
    lat(B.dPlain, u, v, w, [[0.09, 0], [0.09, 0.18], [0.045, 0.26], [0.035, h - 0.5], [0.045, h - 0.45]], 6, C.iron);
    lat(B.glow, u, v, w + h - 0.45, [[0.09, 0], [0.11, 0.06], [0.11, 0.3], [0, 0.34]], 8, C.lantern);
    lat(B.metal, u, v, w + h - 0.11, [[0.14, 0], [0.13, 0.04], [0.05, 0.07], [0, 0.075]], 8, C.brass);
  };
  for (const s of [-1, 1]) lampPost(s * 2.62, ev0 + 0.22, 0.56 - 0.0001, 2.4);
  for (const v of [-10.2, -0.9]) { lampPost(cu0 + 0.8, v, CZ); boxO(cu0 + 0.65, v - 0.15, cu0 + 0.95, v + 0.15, G - 0.3, 1.5); }
  // up/down wall washers: on the street facade either side of the portal, on the lake wall piers, on the loggia columns
  const sconce = (u, v, w, n) => {
    const d = dirL(n[0], n[1]);
    const p = P(u, v, w), q = [p[0] + d[0] * 0.09, p[1] + d[1] * 0.09, p[2]];
    lathe(B.metal, q[0], q[1], q[2] - 0.16, [[0.045, 0], [0.05, 0.02], [0.05, 0.3], [0.045, 0.32]], 8, C.bronze);
    lathe(B.glow, q[0], q[1], q[2] - 0.18, [[0.001, 0], [0.04, 0.02], [0, 0.021]], 8, C.sconce);
    lathe(B.glow, q[0], q[1], q[2] + 0.16, [[0.04, 0], [0.001, 0.02]], 8, C.sconce);
  };
  for (const s of [-1, 1]) sconce(s * 2.0, hv0, 2.6, [0, -1]);
  for (const u of [-10.1, -6, -2, 2, 6, 10.1]) sconce(u, hv1, 2.5, [0, 1]);
  for (const u of colU) sconce(u, COLV + 0.13, 2.3, [0, 1]);
  sconce(KU0 + 0.22, (KV0 + KV1) / 2, 2.0 + CZ, [1, 0]);
  // jetty: lantern post, bollards, a lifebuoy
  lampPost(ju1 - 0.15, jv1 - 0.18, JZ, 2.2);
  for (const v of [jv + 0.8, jv1 - 0.9]) lat(B.dPlain, ju1 - 0.15, v, JZ, [[0.07, 0], [0.06, 0.2], [0.09, 0.24], [0.08, 0.28], [0, 0.3]], 8, C.iron);
  {
    const ring = [];
    for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2; ring.push(P(ju0 + 0.08, jv + 1.6 + Math.cos(a) * 0.26, JZ + 0.62 + Math.sin(a) * 0.26)); }
    tube(B.dPlain, ring, 0.055, 6, (i) => (Math.floor(i / 2) % 2 ? C.red : C.white));
    beam(B.dPlain, [ju0 + 0.05, jv + 1.6, JZ], [ju0 + 0.05, jv + 1.6, JZ + 0.95], 0.04, C.teakDark, 5);
  }
  // floor lanterns (cane and brass) along the verandah's edges and at the lounges
  const floorLantern = (u, v, h = 0.55) => {
    lat(B.metal, u, v, 0, [[0.13, 0], [0.13, 0.03], [0.11, 0.04]], 8, C.brass);
    lat(B.glow, u, v, 0.04, [[0.1, 0], [0.11, h * 0.5], [0.09, h], [0, h + 0.01]], 8, C.lantern);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; lat(B.dPlain, u + Math.cos(a) * 0.115, v + Math.sin(a) * 0.115, 0.03, [[0.012, 0], [0.012, h]], 4, C.rattan); }
    lat(B.metal, u, v, h + 0.03, [[0.13, 0], [0.06, 0.06], [0.02, 0.12]], 8, C.brass);
    boxO(u - 0.15, v - 0.15, u + 0.15, v + 0.15, -0.2, 0.7);
  };
  for (const s of [-1, 1]) { floorLantern(s * (ju1 + 0.3), vv1 - 1.3); floorLantern(s * 9.0, vv1 - 0.45, 0.7); floorLantern(s * 12.9, 4.75, 0.7); }

  // ---- juice pavilion fittings: tiled counter front, juice jars, fruit, cane stools, menu board ------------------------
  {
    quad(B.atlas, P(KU1 + 0.012, KV0 + 0.05, CZ + 0.12), P(KU1 + 0.012, KV1 - 0.05, CZ + 0.12), P(KU1 + 0.012, KV1 - 0.05, CZ + 0.98), P(KU1 + 0.012, KV0 + 0.05, CZ + 0.98), C.white, dirL(1, 0),
      [[0, 0], [(KV1 - KV0) / 0.6, 0], [(KV1 - KV0) / 0.6, 0.86 / 0.6], [0, 0.86 / 0.6]]);
    for (let k = 0; k < 4; k++) lat(B.dPlain, KU1 - 0.28, KV0 + 0.5 + k * 0.42, CZ + 1.1, [[0.09, 0], [0.1, 0.02], [0.1, 0.28], [0.07, 0.31], [0, 0.32]], 10, (i) => (i < 3 ? [C.orange, C.lime2, C.lemon, C.geranium][k] : C.steel));
    for (let k = 0; k < 10; k++) lat(B.dPlain, KU1 - 0.2 + (k % 2) * 0.08, KV1 - 0.9 + k * 0.06, CZ + 1.1, [[0.001, 0], [0.035, 0.012], [0.04, 0.04], [0.025, 0.07], [0, 0.075]], 6, k % 3 ? C.orange : C.lime2);
    for (let k = 0; k < 3; k++) box(B.dTeak, KU0 + 0.3, KV0 + 0.35 + k * 0.9, CZ + 0.02, KU0 + 0.75, KV0 + 0.85 + k * 0.9, CZ + 0.3, C.oak, 1);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 5; j++) lat(B.dPlain, KU0 + 0.4 + (j % 3) * 0.13, KV0 + 0.45 + k * 0.9 + (j > 2 ? 0.22 : 0.08), CZ + 0.3, [[0.001, 0], [0.05, 0.02], [0.055, 0.05], [0.03, 0.09], [0, 0.095]], 6, [C.orange, C.lemon, C.lime2][k]);
    for (const v of [KV0 + 0.7, (KV0 + KV1) / 2, KV1 - 0.7]) {      // cane bar-height stools facing the counter
      const u = KU1 + 0.55;
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.78; beam(B.dTeak, [u + Math.cos(a) * 0.15, v + Math.sin(a) * 0.15, CZ], [u + Math.cos(a) * 0.11, v + Math.sin(a) * 0.11, CZ + 0.68], 0.016, C.teak, 4); }
      lat(B.dPlain, u, v, CZ + 0.68, [[0.17, 0], [0.18, 0.04], [0.17, 0.06], [0, 0.065]], 12, C.cane);
      lat(B.dPlain, u, v, CZ + 0.3, [[0.13, 0], [0.13, 0.02]], 10, C.teak);
      boxO(u - 0.2, v - 0.2, u + 0.2, v + 0.2, G - 0.3, 1.0);
    }
    const mu = KU0 + 0.23, mw0 = CZ + 1.45, mw1 = CZ + 2.2, mv0 = KV0 + 0.8, mv1 = mv0 + (mw1 - mw0) * (160 / 128);
    quad(B.atlas, P(mu, mv0, mw0), P(mu, mv1, mw0), P(mu, mv1, mw1), P(mu, mv0, mw1), C.white, dirL(1, 0), RG.menu);
    box(B.dTeak, KU0 + 0.22, mv0 - 0.04, mw0 - 0.04, mu - 0.005, mv1 + 0.04, mw1 + 0.04, C.teakDark, 1.2);
  }
  // lotus basin water, pads and flowers, a thin spout of water from the stone block
  {
    const wz = CZ + 0.36;
    hq(B.dPlain, LU - LHU + 0.02, LV - LHV + 0.02, LU + LHU - 0.02, LV + LHV - 0.02, wz, C.water);
    for (let k = 0; k < 9; k++) { const p = P(LU + (rnd() - 0.5) * 2.2, LV + (rnd() - 0.5) * 1.5, wz); lathe(B.dPlain, p[0], p[1], p[2] + 0.005, [[0.15 + rnd() * 0.07, 0], [0, 0.004]], 10, k % 3 ? C.leaf : C.leafLight); }
    for (let k = 0; k < 3; k++) { const p = P(LU - 0.6 + k * 0.6, LV + (k % 2 ? 0.3 : -0.25), wz); lathe(B.dPlain, p[0], p[1], p[2] + 0.01, [[0.02, 0], [0.07, 0.05], [0.05, 0.09], [0, 0.07]], 8, C.lotus); }
    beam(B.dPlain, [LU - LHU + 0.25, LV, CZ + 0.78], [LU - LHU + 0.5, LV, wz], 0.012, C.sky, 4);
  }

  // ---- bougainvillea: dense bract clusters over the pergola, cascading from the loggia trough and the roof planters --
  // a clump: a few woody, twisting stems carrying the foliage, and the bracts gathered in panicles at the shoot tips
  // (clusters of 3-5 papery triads, the way bougainvillea actually flowers), not scattered single bracts
  const bougStem = calibratedRgb('#8a7458');
  // Dream: the leaves and bracts are leaf-card sprays (veg-species buildDreamClump) baked into the static foliage batch;
  // the old triangles still run into a discarded bucket so every later random draw stays put
  const bougJunk = makeBucket(), BOUG_TINT = [[1, 0.85, 0.95], [1, 0.72, 0.9], [0.92, 0.6, 0.86]];
  const bougClump = (cx, cy, cz, spread, nLeaves, nSprays, droop = false) => {
    const n0 = dreamPots.length, h = spread * (droop ? 1.0 : 0.7);
    dreamPots.push({ dreamGeo: buildDreamClump({ seed: 7300 + n0 * 13, x: cx, y: cy, z: cz - h * (droop ? 0.75 : 0.5), rx: spread, ry: spread, h, core: false, cells: [DL.small], tint: [0.36, 0.5, 0.24], flowerCell: DL.bract, flowerTint: BOUG_TINT[n0 % 3], flowerShare: 0.45 + 0.08 * Math.min(4, nSprays / Math.max(1, spread * 6)), density: 0.85, droop: droop ? 0.6 : 0 }) });
    const keepLeaf = B.leaf; B.leaf = bougJunk;
    const nS = Math.max(1, Math.round(spread * 3.2)), tips = [];
    for (let k = 0; k < nS; k++) {
      const a = rnd() * Math.PI * 2, rr = (0.35 + rnd() * 0.65) * spread, a0 = a + Math.PI + (rnd() - 0.5);
      const root = [cx + Math.cos(a0) * spread * 0.35, cy + Math.sin(a0) * spread * 0.35, cz - 0.28];
      const tip = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, cz + (rnd() - 0.4) * 0.2 - (droop ? 0.35 + rnd() * 0.55 : 0)];
      const mid = [(root[0] + tip[0]) / 2 + (rnd() - 0.5) * 0.12, (root[1] + tip[1]) / 2 + (rnd() - 0.5) * 0.12, Math.max(root[2], tip[2]) + 0.08];
      tube(B.dPlain, [root, mid, tip], [0.016, 0.006], 4, bougStem);
      tips.push(tip, mid);
    }
    for (let k = 0, nL = Math.round(nLeaves * 1.35); k < nL; k++) {
      // leaves crowd along the stems' outer halves
      const t = tips[k % tips.length], a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * spread * 0.55;
      const base = [t[0] * 0.55 + cx * 0.45 + Math.cos(a) * rr, t[1] * 0.55 + cy * 0.45 + Math.sin(a) * rr, t[2] * 0.7 + cz * 0.3 + (rnd() - 0.4) * 0.22];
      const d = rnd() * Math.PI * 2, len = 0.09 + rnd() * 0.06;
      const tip = [base[0] + Math.cos(d) * len, base[1] + Math.sin(d) * len, base[2] + (rnd() - 0.5) * 0.14];
      const w = 0.045 + rnd() * 0.02, sx = -Math.sin(d) * w, sy = Math.cos(d) * w;
      const mid = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2, (base[2] + tip[2]) / 2 + 0.02];
      const q = rnd(), col = q < 0.4 ? C.leaf : q < 0.55 ? C.leafLight : q < 0.7 ? C.leafDark : q < 0.85 ? C.boug : C.bougPink;
      // normals lean out of the clump so the mass reads round and lit, not as dark fragments
      const ox = base[0] - cx, oy = base[1] - cy, ol = Math.hypot(ox, oy) || 1, nrm = [ox / ol * 0.45, oy / ol * 0.45, 0.9];
      tri(B.leaf, base, [mid[0] + sx, mid[1] + sy, mid[2]], tip, nrm, col);
      tri(B.leaf, base, tip, [mid[0] - sx, mid[1] - sy, mid[2]], nrm, col, TIP2);
    }
    // flower panicles: triads of papery bracts (geometry, not cards, so they light the same from every side)
    const nP = Math.max(1, Math.round(nSprays * 1.6));
    for (let pq = 0; pq < nP; pq++) {
      const t = tips[pq % tips.length], j = 0.05 + rnd() * 0.06, pa = rnd() * 6.28;
      const pc = [t[0] + Math.cos(pa) * j, t[1] + Math.sin(pa) * j, t[2] + (rnd() - 0.3) * 0.08];
      const pal = rnd(), col0 = pal < 0.55 ? C.boug : pal < 0.82 ? C.bougPink : C.bougDeep;
      const nT = 3 + (pq % 3 === 0 ? 1 : 0);
      for (let k = 0; k < nT; k++) {
        const a = rnd() * Math.PI * 2, rr = 0.03 + rnd() * 0.06;
        const o = [pc[0] + Math.cos(a) * rr, pc[1] + Math.sin(a) * rr, pc[2] + (rnd() - 0.5) * 0.08 - (droop ? rnd() * 0.08 : 0)];
        const col = mul(col0, 0.9 + rnd() * 0.18), sp = rnd() * 6.28;
        for (let b = 0; b < 3; b++) {
          const d = sp + (b * Math.PI * 2) / 3, L = 0.07 + rnd() * 0.02, w = 0.045;
          const tip = [o[0] + Math.cos(d) * L, o[1] + Math.sin(d) * L, o[2] + 0.03];
          const m = [o[0] + Math.cos(d) * L * 0.5, o[1] + Math.sin(d) * L * 0.5, o[2] + 0.024];
          const sx = -Math.sin(d) * w, sy = Math.cos(d) * w, nrm = [Math.cos(d) * 0.3, Math.sin(d) * 0.3, 0.95];
          tri(B.leaf, o, [m[0] + sx, m[1] + sy, m[2]], tip, nrm, col);
          tri(B.leaf, o, tip, [m[0] - sx, m[1] - sy, m[2]], nrm, col, TIP2);
        }
      }
    }
    B.leaf = keepLeaf;
  };
  // over the pergola: a few generous masses (not a carpet: the slats stay legible)
  for (const [u, v] of [[-7.6, 5.0], [-7.2, 7.6], [-4.2, 8.2], [-3.4, 5.4], [3.6, 7.9], [4.4, 5.1], [7.4, 6.6], [7.8, 8.3]]) {
    const p = P(u, v, PW + 0.5);
    bougClump(p[0], p[1], p[2], 0.75, 70, 9);
  }
  for (const u of [pu0, -4, 4, pu1]) {
    // the old woody trunk twisting up the post (two stems braided), then the clumps it carries
    for (const ph of [0, Math.PI]) {
      const pts = [];
      for (let w = 0.02; w <= PW + 0.1; w += 0.22) { const a = w * 2.4 + u + ph; pts.push(P(u + Math.cos(a) * 0.2, pv1 + Math.sin(a) * 0.2, w)); }
      tube(B.dPlain, pts, [0.034, 0.016], 5, bougStem);
    }
    for (let w = 0.3; w < PW; w += 0.4) { const a = w * 2.4 + u; const p = P(u + Math.cos(a) * 0.2, pv1 + Math.sin(a) * 0.2, w); bougClump(p[0], p[1], p[2], 0.24, 18, 3); }
  }
  for (const u of [-6.2, -2.8, 3.0, 6.6]) { const p = P(u, pv1 + 0.25, PW + 0.35); bougClump(p[0], p[1], p[2], 0.45, 24, 3, true); }
  // the loggia trough: bougainvillea spilling over the white fascia, bay by bay
  for (let u = vu0 + 0.6; u <= vu1 - 0.5; u += 1.3) { if (rnd() < 0.3) continue; const p = P(u + (rnd() - 0.5) * 0.5, COLV + 0.42, LR1 + 0.48); bougClump(p[0], p[1], p[2], 0.4, 34, 4, rnd() < 0.6); }
  // roof planters over the lake: tumbling bracts
  for (let u = -9.3; u <= 9.3; u += 1.6) { if (Math.abs(u) < 1.2) continue; const p = P(u, -0.62, RZ + 0.55); bougClump(p[0], p[1], p[2], 0.4, 18, 2, true); }
  // climbers on the street facade corners, up to the roof edge
  for (const s of [-1, 1]) {
    for (let w = 0.2; w < HW; w += 0.4) { const p = P(s * (hu1 - 0.55) + (rnd() - 0.5) * 0.5, hv0 - 0.12, w); bougClump(p[0], p[1], p[2], 0.3, 26, 3); }
    for (let k = 0; k < 5; k++) { const p = P(s * (hu1 - 1.5) + k * s * 0.4, hv0 - 0.14, HW - k * 0.12); bougClump(p[0], p[1], p[2], 0.3, 22, 3, true); }
  }
  // juice pavilion: a climber up the canopy post
  for (let w = 0.3; w < KH; w += 0.4) { const p = P(KU1 + 1.4 + Math.cos(w * 3) * 0.14, KV1 + 0.2 + Math.sin(w * 3) * 0.14, w + G); bougClump(p[0], p[1], p[2], 0.22, 10, 2); }
  { const p = P(KU1 + 1.1, KV1 + 0.1, KH + 0.15 + G); bougClump(p[0], p[1], p[2], 0.55, 30, 3); }

  // ---- cloth: flat canvas shades, hypar sails, sheer curtains in the lake bays (uv.x = how free) ------------------------
  // a stretched panel over 4 corners (a, b at v-start; d, c at v-end), sagging in the middle; a thin vintage-blue hem
  const canvas = (a, b, c, d, sagAmt, body, hem) => {
    const S = [0, 0.03, 0.2, 0.4, 0.6, 0.8, 0.97, 1];
    const at = (s, t) => {
      const x0 = a[0] + (b[0] - a[0]) * s, y0 = a[1] + (b[1] - a[1]) * s, z0 = a[2] + (b[2] - a[2]) * s;
      const x1 = d[0] + (c[0] - d[0]) * s, y1 = d[1] + (c[1] - d[1]) * s, z1 = d[2] + (c[2] - d[2]) * s;
      return P(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t - sagAmt * Math.sin(Math.PI * s) * Math.sin(Math.PI * t));
    };
    for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < S.length - 1; j++) {
      const s0 = S[i], s1 = S[i + 1], t0 = S[j], t1 = S[j + 1];
      const edge = i === 0 || j === 0 || i === S.length - 2 || j === S.length - 2;
      const fr = (s, t) => [Math.min(1, 2.2 * Math.sin(Math.PI * s) * Math.sin(Math.PI * t)), 0];
      quad(B.cloth, at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1), edge ? hem : body, UP, [fr(s0, t0), fr(s1, t0), fr(s1, t1), fr(s0, t1)]);
    }
  };
  for (const [u0, v0, u1, v1] of shadeRects) canvas([u0, v0, 3.0], [u1, v0, 3.0], [u1, v1, 2.8], [u0, v1, 2.8], 0.12, C.linen, C.vintage);
  for (const [a, b, c, d] of sailQuads) canvas(a, b, c, d, 0.18, C.linen, C.vintage);
  // tension cables from each mast head to the canvas corner and down-stays (thin steel)
  for (const [u, v, h] of masts) beam(B.dPlain, [u, v, h], [u, v, h - 0.3], 0.008, C.steel, 3);
  // mast caps (brass)
  for (const [u, v, h] of masts) lat(B.metal, u, v, h, [[0.05, 0], [0.05, 0.02], [0, 0.025]], 6, C.brass);
  // sheer white curtains tied back inside each lake bay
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
      const uvs = [[j / rows, 0], [j / rows, 0], [(j + 1) / rows, 1], [(j + 1) / rows, 1]];
      quad(B.cloth, pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), col, hint, uvs);
    }
  };
  for (const o of lakeOpen) for (const s of [-1, 1]) {
    const e = o.c + s * (o.w / 2);
    curtain(f, e + s * 0.02, e + s * 0.45, hv1 - T - 0.18, o.head - 0.1, o.head - 0.12, 1.05, -1, C.linen);
    beam(B.metal, [e + s * 0.55, hv1 - T - 0.2, o.head - 0.08], [e - s * 0.1, hv1 - T - 0.2, o.head - 0.08], 0.012, C.brass, 4);
  }

  // ---- string lights: festoons from the shade masts along the lake edge and across the jetty aisle (glow bulbs) ----------
  const mastTop = (i) => P(masts[i][0], masts[i][1], masts[i][2] - 0.05);
  const pergolaTop = (u) => P(u, pv1, PW + 0.3);
  // masts: 0..3 west shade (a0 b0 a1 b1 = [u0,v0] [u1,v0] [u0,v1] [u1,v1]), 4..7 east shade, 8..11 west sail, 12..15 east sail
  const strings = [[mastTop(1), mastTop(4)], [mastTop(3), mastTop(6)], [mastTop(1), mastTop(6)], [mastTop(3), mastTop(4)],
    [mastTop(0), pergolaTop(pu0)], [mastTop(5), pergolaTop(pu1)], [mastTop(1), pergolaTop(-4)], [mastTop(4), pergolaTop(4)],
    [pergolaTop(-4), pergolaTop(4)], [mastTop(2), mastTop(3)], [mastTop(6), mastTop(7)]];
  let bulbs = 0;
  for (const [a, b] of strings) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), drop = 0.12 + L * 0.03, n = Math.max(3, Math.round(L / 0.5));
    const pts = [];
    for (let k = 0; k <= 8; k++) pts.push(sag(a, b, k / 8, drop));
    tube(B.dPlain, pts, 0.005, 3, C.iron);
    for (let k = 1; k < n; k++) {
      const q = sag(a, b, k / n, drop);
      lathe(B.glow, q[0], q[1], q[2] - 0.08, [[0.001, 0], [0.028, 0.03], [0.008, 0.08]], 4, C.bulb);
      bulbs++;
    }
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
  const shellPlain = plain({ roughness: 0.3, envMapIntensity: 1.1 });
  shellPlain.name = 'dream-neel-paint';
  // detail: share the vertices of each face (indexed), and drop uv where the material reads none (8 bytes a vertex)
  // detail meshes are never batched with the district, so they can carry packed attributes: snorm8 normals, unorm16
  // colours and 16-bit indices take ~40% less GPU memory than float32 for the same picture
  const lean = (geo, keepUV = false) => {
    if (!keepUV) geo.deleteAttribute('uv');
    const m = mergeVertices(geo, 1e-5); geo.dispose(); m.computeBoundingSphere();
    const nor = m.getAttribute('normal'), col = m.getAttribute('color');
    if (nor) {
      const a = nor.array, q = new Int8Array(a.length);
      for (let i = 0; i < a.length; i += 3) {
        const l = Math.hypot(a[i], a[i + 1], a[i + 2]) || 1;
        for (let k = 0; k < 3; k++) q[i + k] = Math.round((a[i + k] / l) * 127);
      }
      m.setAttribute('normal', new THREE.BufferAttribute(q, 3, true));
    }
    if (col) {
      const a = col.array;
      let max = 0; for (let i = 0; i < a.length; i++) max = Math.max(max, a[i]);
      if (max <= 1) { const q = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) q[i] = Math.round(Math.max(0, a[i]) * 65535); m.setAttribute('color', new THREE.BufferAttribute(q, 3, true)); }
    }
    const uv = m.getAttribute('uv');
    if (uv) {
      const a = uv.array;
      let lo = 0, hi = 0; for (let i = 0; i < a.length; i++) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); }
      if (lo >= 0 && hi <= 1) { const q = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) q[i] = Math.round(a[i] * 65535); m.setAttribute('uv', new THREE.BufferAttribute(q, 2, true)); }
    }
    const idx = m.getIndex();
    if (idx && m.getAttribute('position').count < 65536 && !(idx.array instanceof Uint16Array)) m.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx.array), 1));
    return m;
  };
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
  const dPlainMat = plain({ roughness: 0.55 });
  dPlainMat.name = 'dream-neel-detail';
  addMesh(B.dPlain, 'dream-neel-detail', dPlainMat, detail, null, { shadow: false, slim: true });
  addMesh(B.dTeak, 'dream-neel-joinery', teakMat, detail, null, { shadow: true, slim: 'uv' });
  const metalMat = plain({ roughness: 0.32, metalness: 0.85, envMapIntensity: 1.2 });
  metalMat.name = 'dream-neel-brass';
  addMesh(B.metal, 'dream-neel-brass', metalMat, detail, null, { shadow: false, slim: true });
  // tiles + painted boards: one atlas; uv.x < DECAL / 2 repeats the tile block, beyond it addresses the painted part
  const atlasTex = makeAtlas(neel);
  if (atlasTex) textures.push(atlasTex);
  const atlasMat = plain({ map: atlasTex, roughness: 0.4, envMapIntensity: 0.8 });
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
  const clothMat = plain({ roughness: 0.82, side: THREE.DoubleSide });
  clothMat.name = 'dream-neel-cloth';
  if (shared) {
    patchWindCloth(clothMat, shared, { amp: 0.05, freq: 4.2, pinMode: 'uvx' });
    // canvas is thin: its shaded underside glows faintly with the daylight coming through (none after sunset)
    chainCompile(clothMat, 'dream-neel-canvas', (shader) => {
      shader.uniforms.uNeelSunCol = shared.uSunCol;
      shader.uniforms.uNeelSunDir = shared.uSunDir;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uNeelSunCol;\nuniform vec3 uNeelSunDir;')
        .replace('#include <opaque_fragment>', 'if (!gl_FrontFacing) outgoingLight += diffuseColor.rgb * uNeelSunCol * 0.32 * smoothstep(-0.04, 0.25, uNeelSunDir.y);\n#include <opaque_fragment>');
    });
  }
  addMesh(B.cloth, 'dream-neel-cloth', clothMat, detail, null, { shadow: true, slim: 'uv' });
  const leafMat = own(swayMaterial(lc, shared, 'dream-neel-leaves', { roughness: 0.78, translucency: 0.38, swayAmp: 0.05, droopWeight: 0 }));
  leafMat.side = THREE.DoubleSide;
  // foliage keeps one normal for both faces (a flipped back face reads as a dark fragment against the sky)
  chainCompile(leafMat, 'dream-neel-leaf-n', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\n  vec3 normal = normalize( vNormal );\n  vec3 nonPerturbedNormal = normal;');
  });
  addMesh(B.leaf, 'dream-neel-leaves', leafMat, detail, null, { shadow: false, slim: 'uv' });
  const spray = sprayMaterial(lc, shared);
  materials.push(...spray.owned.filter((m) => m.isMaterial));
  for (const t of spray.owned) if (t.isTexture) textures.push(t);
  addMesh(B.card, 'dream-neel-sprays', spray.material, detail, null, { shadow: false, slim: 'uv' });
  const glowMat = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0 }));
  glowMat.name = 'dream-neel-glow';
  chainCompile(glowMat, 'dream-neel-glow', (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNeelSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vNeelSkin = uv.x;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNeelSkin;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.045, 0.055), vNeelSkin);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;');
  });
  // window / clerestory skins share the glow draw: uv.x = 1 marks them, so by day they read as dark glass and only
  // their emission (the vertex colour) carries the lamplight
  for (let i = 0; i < B.glow.uv.length; i += 2) { B.glow.uv[i] = 0; B.glow.uv[i + 1] = 0; }
  for (let i = 0; i < B.skin.uv.length; i += 2) { B.skin.uv[i] = 1; B.skin.uv[i + 1] = 0; }
  for (const k of ['pos', 'nor', 'uv', 'col']) for (const x of B.skin[k]) B.glow[k].push(x);
  addMesh(B.glow, 'dream-neel-glow', glowMat, detail, null, { shadow: false, slim: 'uv' });
  // instanced: chairs, round table settings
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
  const furnMat = plain({ roughness: 0.55 });
  furnMat.name = 'dream-neel-furniture';
  instanced(chairB, seats.map((st) => [[st.x, st.y, st.z], st.yaw]), furnMat, 'dream-neel-chairs', true);
  const roundIdx = tables.map((t, i) => i).filter((i) => tables[i][2] === 'round');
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
  light(-5, (hv0 + hv1) / 2, 3.2, 0xffdcae, 15, 9, 4.5, 0.7);
  light(5, (hv0 + hv1) / 2, 3.2, 0xffdcae, 15, 9, 4.5, 0.7);
  light(0, LD / 2 + 0.6, 2.9, 0xffcf8a, 15, 8, 0);
  light(-6, 9.6, 2.6, 0xffc77a, 13, 8, 0);
  light(6, 9.6, 2.6, 0xffc77a, 13, 8, 0);
  light(-16.0, -6.6, 2.2 + G, 0xffc77a, 10, 5, 0, 0.5);
  light(0, hv0 - 2.2, 2.6, 0xffd09a, 11, 5, 0, 0.45);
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
  const counts = { bucketTris, walkTris: walk.length / 9, obstacleTris: obst.length / 9, chairs: seats.length, tables: tables.length, masts: masts.length, bulbs, lights: lightDefs.length };
  const trisOf = (o) => (o.geometry?.attributes?.position ? (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 : 0);

  return {
    group,
    walkGeometry,
    obstacleGeometry,
    lightDefs,
    interactables,
    anchors: { entrance: neel.entrance, verandah: P(0, 9, 0), hall: P(0, -5.5, 0) },
    plants: dreamPots,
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
