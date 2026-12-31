// Dream Lake City — the leaf-cluster atlas every Dream tree, shrub, hedge and climber draws its foliage from.
// One 1024 x 1280 canvas, 4 x 5 cells of 256 px. Each cell is a botanical spray seen flat-on: a twig rising from the
// bottom-centre of the cell (the card's root, uv.y = 0) carrying MANY small leaves, needles or florets at their real
// size (a 0.7 m broadleaf card holds ~100 leaves of 6-9 cm), so from 10 m a crown reads as fine speckled foliage with
// clumps and sky holes, and only up close as individual leaves with midribs.
// Painters work in a 128-unit cell space (ctx scaled x2), so one unit is two texels.
// Painted in natural colours (vertex colours only tint and shade them per cluster). RGB is bled into the transparent
// texels, and the mip chain is built here, not by GL: each level keeps, cell by cell, the same share of texels above
// the material's alpha test as the full-size cell, so distant crowns neither thin out nor turn into blobs.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

// Cell ids. Row 0 is the bottom row of the canvas (CanvasTexture flipY), see cellOrigin().
export const DL = {
  broad: 0, broad2: 1, small: 2, needle: 3,
  bark: 4, scale: 5, willow: 6, olive: 7,
  maple: 8, bigleaf: 9, blossom: 10, ashoka: 11,
  bract: 12, floret: 13, box: 14, kadamba: 15,
  wisteria: 16, vine: 17, litter: 18, tuft: 19,
};
// 4 columns x 5 rows of 256 px cells (WebGL2 mipmaps non-power-of-two textures)
export const DL_GRID = 4;
export const DL_ROWS = 5;
export const DL_SIZE = 1024;
export const DL_H = DL_SIZE / DL_GRID * DL_ROWS;
/** The material's alpha test (the mip chain preserves coverage against it). */
export const DL_ALPHA_TEST = 0.42;
/**
 * Flower cards: the floret cell holds four bloom shapes, one per quadrant (DL_BLOOM ids address a quadrant); lavender
 * and other spike flowers use the `tuft` cell (DL_BLOOM.spike).
 */
export const DL_BLOOM = { rose: 100, marigold: 101, petal5: 102, tulip: 103, spike: DL.tuft };
/** uv rectangle [u0, v0, du, dv] of a cell (or of a DL_BLOOM quadrant of the floret cell). */
export const cellRect = (id) => {
  if (id >= 100) {
    const q = id - 100, f = DL.floret;
    return [(f % DL_GRID) / DL_GRID + (q % 2) * 0.5 / DL_GRID, Math.floor(f / DL_GRID) / DL_ROWS + Math.floor(q / 2) * 0.5 / DL_ROWS, 0.5 / DL_GRID, 0.5 / DL_ROWS];
  }
  return [(id % DL_GRID) / DL_GRID, Math.floor(id / DL_GRID) / DL_ROWS, 1 / DL_GRID, 1 / DL_ROWS];
};
// The bark cell is opaque: trunks, limbs and snow (its top rows are plain white) are drawn from the same atlas and
// material as the leaves, so a whole tree is one geometry and one draw. veg-material.js treats this cell as solid
// (no leaf flutter, no translucency).
export const DL_SOLID = { u0: cellRect(DL.bark)[0], v0: cellRect(DL.bark)[1], su: 1 / DL_GRID, sv: 1 / DL_ROWS, white: 0.9 };

const CELL = DL_SIZE / DL_GRID;   // texels
const U = 128;                    // painter units per cell
const TAU = Math.PI * 2;

// Canvas pixel origin of a cell (top-left), with uv row 0 at the bottom.
const cellOrigin = (id) => [(id % DL_GRID) * CELL, (DL_ROWS - 1 - Math.floor(id / DL_GRID)) * CELL];

const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(1)},${(Math.max(0, Math.min(1, s)) * 100).toFixed(1)}%,${(Math.max(0, Math.min(1, l)) * 100).toFixed(1)}%,${a})`;

// A single leaf blade along +y from (0,0): shape 'ovate' | 'lance' | 'round' | 'oblong' | 'elliptic'.
function leafPath(ctx, len, wid, shape) {
  const w = wid * 0.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  if (shape === 'lance') {
    ctx.bezierCurveTo(w * 1.1, len * 0.18, w * 0.9, len * 0.62, 0, len);
    ctx.bezierCurveTo(-w * 0.9, len * 0.62, -w * 1.1, len * 0.18, 0, 0);
  } else if (shape === 'round') {
    ctx.bezierCurveTo(w * 1.5, len * 0.05, w * 1.35, len * 0.9, 0, len);
    ctx.bezierCurveTo(-w * 1.35, len * 0.9, -w * 1.5, len * 0.05, 0, 0);
  } else if (shape === 'oblong') {
    ctx.bezierCurveTo(w * 1.2, len * 0.08, w * 1.15, len * 0.82, 0, len);
    ctx.bezierCurveTo(-w * 1.15, len * 0.82, -w * 1.2, len * 0.08, 0, 0);
  } else {
    ctx.bezierCurveTo(w * 1.45, len * 0.22, w * 0.95, len * 0.78, 0, len);
    ctx.bezierCurveTo(-w * 0.95, len * 0.78, -w * 1.45, len * 0.22, 0, 0);
  }
  ctx.closePath();
}

// One leaf: a base tone varied per leaf (hue, saturation and value, a few older yellower or bluer leaves), the lit half
// of the blade lighter than the folded half, a sheen on glossy leaves, and a midrib only on leaves big enough to show
// one up close (it fades away in the mips).
function drawLeaf(ctx, x, y, ang, len, wid, shape, h, s, l, rnd, { rib = true, alpha = 1, gloss = 0, vary = 1 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const r0 = rnd();
  const odd = r0 < 0.07 * vary ? 1 : r0 > 1 - 0.06 * vary ? -1 : 0;   // an older yellowing leaf / a dark bluish one
  const tone = l * (0.8 + rnd() * 0.4 * vary) * (odd < 0 ? 0.78 : 1);
  const hue = h + (rnd() - 0.5) * 14 * vary + (odd > 0 ? -16 : odd < 0 ? 8 : 0);
  const sat = s * (0.85 + rnd() * 0.3 * vary) * (odd > 0 ? 1.1 : 1);
  leafPath(ctx, len, wid, shape);
  ctx.fillStyle = hsl(hue, sat, tone * (odd > 0 ? 1.18 : 1), alpha);
  ctx.fill();
  if (len > 3.5) {
    ctx.save();
    ctx.clip();
    // the lit half of the blade, then a soft sheen near the tip on glossy leaves
    ctx.fillStyle = hsl(hue + 4, sat * 0.95, tone * 1.22, 0.55 * alpha);
    ctx.fillRect(0, -1, wid, len + 2);
    if (gloss > 0) {
      ctx.fillStyle = hsl(hue + 10, sat * 0.5, Math.min(0.9, tone * 1.9), gloss * alpha);
      ctx.beginPath(); ctx.ellipse(wid * 0.12, len * 0.55, wid * 0.18, len * 0.22, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (rib && len > 8) {
      ctx.strokeStyle = hsl(hue + 8, sat * 0.6, Math.min(0.82, tone * 1.5), 0.5 * alpha);
      ctx.lineWidth = 0.35;
      ctx.beginPath(); ctx.moveTo(0, 0.3); ctx.lineTo(0, len * 0.88); ctx.stroke();
    }
  }
  ctx.restore();
}

function stroke(ctx, pts, w0, w1, col) {
  ctx.strokeStyle = col;
  ctx.lineCap = 'round';
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.lineWidth = w0 + (w1 - w0) * (i / Math.max(1, pts.length - 2));
    ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[i + 1][0], pts[i + 1][1]); ctx.stroke();
  }
}

// A curving twig as a polyline in cell units (y down).
function twig(rnd, x0, y0, len, ang, bend, n = 8) {
  const pts = [[x0, y0]];
  let a = ang;
  let x = x0, y = y0;
  for (let i = 1; i <= n; i++) {
    a += bend / n + (rnd() - 0.5) * 0.1;
    x += Math.sin(a) * len / n; y -= Math.cos(a) * len / n;
    pts.push([x, y]);
  }
  return pts;
}

const along = (pts, t) => {
  const f = Math.max(0, Math.min(1, t)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - i;
  const a = pts[i], b = pts[i + 1];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], -(b[1] - a[1]))];
};

// A branching shoot system from the card root: a main twig, side shoots and (optionally) their own side twigs.
function shootSystem(rnd, { len = 108, shoots = 7, sub = 2, spread = 1, bend = 0.4, x0 = 64 } = {}) {
  const main = twig(rnd, x0, 127, len, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * bend, 10);
  const all = [{ pts: main, w: 1.3, order: 0 }];
  for (let k = 0; k < shoots; k++) {
    const t = 0.16 + 0.72 * (k / Math.max(1, shoots - 1)) + (rnd() - 0.5) * 0.06;
    const [x, y, a] = along(main, t);
    const side = k % 2 ? 1 : -1;
    const L = (58 - 34 * t) * spread * (0.8 + rnd() * 0.4);
    const sp = twig(rnd, x, y, L, a + side * (0.55 + rnd() * 0.4), -side * (0.2 + rnd() * 0.3), 6);
    all.push({ pts: sp, w: 0.75, order: 1 });
    for (let j = 0; j < sub; j++) {
      const [sx, sy, sa] = along(sp, 0.35 + 0.4 * j + rnd() * 0.1);
      const s2 = j % 2 ? -side : side;
      all.push({ pts: twig(rnd, sx, sy, L * (0.42 + rnd() * 0.2), sa + s2 * (0.6 + rnd() * 0.3), -s2 * 0.2, 4), w: 0.45, order: 2 });
    }
  }
  return all;
}

// Broadleaf spray: a twig system clothed in many small leaves along every shoot (alternate, on short petioles, angled
// forward), the back layer darker (self-shadow), twigs mostly hidden by the front layer.
function broadSpray(ctx, rnd, { h = 100, s = 0.42, l = 0.34, leafLen = 11, leafWid = 6, shape = 'ovate', count = 100, shoots = 7, sub = 2, spread = 1.0, gloss = 0, twigCol = 'rgba(88,72,52,0.95)', len = 108 } = {}) {
  const sys = shootSystem(rnd, { len, shoots, sub, spread });
  const place = (pass, n) => {
    for (let i = 0; i < n; i++) {
      // weight leaves toward the outer, younger shoots
      const sh = sys[1 + Math.floor(rnd() * (sys.length - 1))] || sys[0];
      const t = 0.12 + 0.88 * Math.pow(rnd(), 0.7);
      const [x, y, a] = along(sh.pts, t);
      const side = rnd() < 0.5 ? 1 : -1;
      const ang = a + side * (0.45 + rnd() * 0.75);
      const sz = (0.72 + rnd() * 0.5) * (1 - 0.22 * t) * (sh.order === 2 ? 0.85 : 1);
      // a short petiole, then the blade; some blades seen nearly edge-on (narrow)
      const px = x + Math.sin(ang) * 1.2, py = y - Math.cos(ang) * 1.2;
      const edge = rnd() < 0.15 ? 0.45 : 1;
      drawLeaf(ctx, px, py, Math.PI + ang, -leafLen * sz, leafWid * sz * edge, shape, h, s, pass ? l : l * 0.62, rnd, { gloss: pass ? gloss : 0 });
    }
  };
  place(0, Math.round(count * 0.42));
  for (const b of sys) stroke(ctx, b.pts, b.w, b.w * 0.45, twigCol);
  place(1, Math.round(count * 0.58));
  // terminal leaves on each shoot tip
  for (const b of sys) {
    if (b.order === 2) continue;
    const [tx, ty, ta] = along(b.pts, 1);
    drawLeaf(ctx, tx, ty, Math.PI + ta, -leafLen * 0.85, leafWid * 0.8, shape, h, s, l * 1.04, rnd, { gloss });
  }
}

// Pinnate foliage (neem / ash / climbers): rachises carrying opposite pairs of small leaflets.
function pinnateSpray(ctx, rnd, { h = 96, s = 0.44, l = 0.34, fronds = 9, pairs = 9, leafLen = 7, leafWid = 2.6, shape = 'lance', twigCol = 'rgba(96,84,56,0.95)' } = {}) {
  const sys = shootSystem(rnd, { len: 100, shoots: 7, sub: 0, spread: 1.1 });
  for (const b of sys) stroke(ctx, b.pts, b.w, b.w * 0.5, twigCol);
  for (let f = 0; f < fronds; f++) {
    const sh = sys[f % sys.length];
    const [x, y, a] = along(sh.pts, 0.2 + rnd() * 0.8);
    const side = rnd() < 0.5 ? 1 : -1;
    const ra = a + side * (0.3 + rnd() * 0.7);
    const L = 30 + rnd() * 18;
    const rach = twig(rnd, x, y, L, ra, -side * 0.35, 8);
    const lit = rnd() < 0.6;
    stroke(ctx, rach, 0.45, 0.25, hsl(h - 10, s * 0.6, 0.32));
    for (let p = 0; p < pairs; p++) {
      const t = 0.12 + 0.86 * p / pairs;
      const [px, py, pa] = along(rach, t);
      const sz = 0.75 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + (rnd() - 0.5) * 0.15;
      for (const sd of [-1, 1]) drawLeaf(ctx, px, py, Math.PI + pa + sd * (0.75 + rnd() * 0.35), -leafLen * sz, leafWid * sz, shape, h, s, lit ? l : l * 0.66, rnd, { rib: false });
    }
    const [tx, ty, ta] = along(rach, 1);
    drawLeaf(ctx, tx, ty, Math.PI + ta, -leafLen * 0.9, leafWid * 0.9, shape, h, s, lit ? l : l * 0.66, rnd, { rib: false });
  }
}

// A fir's branchlet is a flat feather: a straight axis with straight side shoots in pairs, each a slim brush with air to
// the next, shorter towards the tip. Curved shoots with lobes of twigs read as a maple leaf from a few metres away.
function firBranchlet(rnd) {
  const main = twig(rnd, 64, 127, 119, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.12, 10);
  const all = [{ pts: main, w: 1.3, order: 0 }];
  for (let k = 0; k < 8; k++) {
    const t = 0.06 + 0.85 * (k / 7);
    for (const side of [-1, 1]) {
      const [x, y, a] = along(main, t + side * 0.012 + (rnd() - 0.5) * 0.015);
      const L = (50 * (1 - t) + 8) * (0.86 + rnd() * 0.22);
      const sp = twig(rnd, x, y, L, a + side * (0.9 + rnd() * 0.1), -side * 0.14, 5);
      all.push({ pts: sp, w: 0.75, order: 1 });
      // the long lower shoots carry a few short twigs of their own, laid forward
      for (let j = 0; j < Math.floor(L / 21); j++) {
        const [u, v, c] = along(sp, 0.42 + 0.26 * j), sd = (j + k) % 2 ? 1 : -1;
        all.push({ pts: twig(rnd, u, v, 6 + rnd() * 4, c + sd * 0.7, 0, 3), w: 0.5, order: 2 });
      }
    }
  }
  return all;
}

// Needle shoot (fir / deodar / spruce): flat, layered, slightly drooping branchlets densely set with fine short needles
// on both sides, older inner needles darker, fresh light-green tips.
function needleSpray(ctx, rnd, { h = 132, s = 0.34, l = 0.25, nLen = 4.2, shoots = 9, dens = 1, tufts = false } = {}) {
  const sys = tufts ? shootSystem(rnd, { len: 114, shoots, sub: 2, spread: 1.05, bend: 0.25 }) : firBranchlet(rnd);
  ctx.lineCap = 'round';
  const needles = (b, lit) => {
    const n = Math.round((b.order === 0 ? 120 : b.order === 1 ? 70 : 36) * dens);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const [x, y, a] = along(b.pts, t);
      for (const side of [-1, 1]) {
        if (tufts && rnd() < 0.35) continue;
        const ang = a + side * (0.75 + rnd() * 0.65) - 0.12;
        const L = nLen * (0.75 + rnd() * 0.45) * (1 - 0.25 * t);
        const tone = l * (lit ? 1.05 + rnd() * 0.4 : 0.55 + rnd() * 0.25) * (t > 0.85 ? 1.35 : 1);
        ctx.strokeStyle = hsl(h + (rnd() - 0.5) * 12 - (t > 0.85 ? 18 : 0), s * (0.85 + rnd() * 0.3), tone);
        ctx.lineWidth = 0.5 + rnd() * 0.25;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(ang) * L, y - Math.cos(ang) * L); ctx.stroke();
      }
    }
  };
  for (const b of sys) stroke(ctx, b.pts, b.w * 0.9, b.w * 0.4, 'rgba(84,62,42,0.95)');
  for (const b of sys) needles(b, false);
  for (const b of sys) needles(b, true);
}

// Bark: four species barks in the four quadrants of one opaque cell (veg-species.js BARK_KIND picks one), each tinted
// per species by vertex colour and mapped about 1.6 m tall around the trunk; the cell's top rows are plain white for
// snow pads. Uv quadrants: 0 fissured (oak, kadamba, neem: deep vertical furrows between corky ridges), 1 smooth (birch,
// cherry, ashoka: pale smooth skin with dark horizontal lenticels and scars), 2 flaky (pine, fir, deodar: irregular
// plates parted by dark cracks), 3 fibrous (cypress, thuja, woody climbers: long stringy strips).
const Q = U / 2;
function barkFissured(ctx, rnd) {
  ctx.fillStyle = '#7d766b'; ctx.fillRect(0, 0, Q, Q);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = rnd() < 0.5 ? `rgba(58,52,44,${0.12 + rnd() * 0.16})` : `rgba(176,168,150,${0.1 + rnd() * 0.16})`;
    ctx.beginPath(); ctx.ellipse(rnd() * Q, rnd() * Q, 2 + rnd() * 5, 5 + rnd() * 12, 0, 0, TAU); ctx.fill();
  }
  // braided furrows: wander, split and rejoin; dark core with a lit ridge on one side and a shadow on the other
  const fur = [];
  for (let i = 0; i < 7; i++) {
    let x = (i + 0.2 + rnd() * 0.6) * Q / 7;
    const w = 2.4 + rnd() * 2.2, pts = [];
    for (let y = -3; y <= Q + 3; y += 2.5) { x += (rnd() - 0.5) * 2.0 + Math.sin(y * 0.17 + i * 2.1) * 0.45; pts.push([x, y]); }
    fur.push(pts);
    stroke(ctx, pts, w + 2.6, w + 2.6, 'rgba(62,54,46,0.6)');
    stroke(ctx, pts, w, w, 'rgba(26,22,18,0.9)');
    stroke(ctx, pts.map(([px, py]) => [px + w * 0.5 + 1.6, py]), 1.2, 1.2, 'rgba(226,216,198,0.5)');
  }
  // the ridges between furrows are broken into corky blocks by short dark cross-cracks
  for (let i = 0; i < 46; i++) {
    const f = fur[Math.floor(rnd() * fur.length)], p0 = f[Math.floor(rnd() * f.length)];
    ctx.strokeStyle = `rgba(24,20,16,${0.6 + rnd() * 0.3})`; ctx.lineWidth = 0.9 + rnd() * 0.8;
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p0[0] + 3 + rnd() * 6, p0[1] + (rnd() - 0.3) * 3); ctx.stroke();
  }
  for (let i = 0; i < 34; i++) { ctx.fillStyle = `rgba(36,30,26,${0.35 + rnd() * 0.3})`; ctx.fillRect(rnd() * Q, rnd() * Q, 1.6 + rnd() * 3, 0.5 + rnd() * 0.5); }
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(${140 + rnd() * 40},${160 + rnd() * 30},${110 + rnd() * 30},${0.16 + rnd() * 0.16})`;
    ctx.beginPath(); ctx.arc(rnd() * Q, rnd() * Q, 0.8 + rnd() * 2.2, 0, TAU); ctx.fill();
  }
}
function barkSmooth(ctx, rnd) {
  ctx.fillStyle = '#c9c4ba'; ctx.fillRect(0, 0, Q, Q);
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = `rgba(${rnd() < 0.5 ? '120,112,100' : '235,232,224'},${0.08 + rnd() * 0.12})`;
    ctx.fillRect(0, rnd() * Q, Q, 2 + rnd() * 6);
  }
  // lenticels: short dark horizontal dashes; a few black diamond scars and peeling curls
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(40,34,30,${0.45 + rnd() * 0.4})`;
    const w = 1.5 + rnd() * 5;
    ctx.fillRect(rnd() * Q, rnd() * Q, w, 0.6 + rnd() * 0.6);
  }
  for (let i = 0; i < 5; i++) {
    const x = rnd() * Q, y = rnd() * Q, w = 2 + rnd() * 4, h = 3 + rnd() * 5;
    ctx.fillStyle = 'rgba(30,26,24,0.85)';
    ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w, y); ctx.lineTo(x, y + h * 0.6); ctx.lineTo(x - w, y); ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 10; i++) {
    ctx.strokeStyle = `rgba(245,240,230,${0.3 + rnd() * 0.3})`; ctx.lineWidth = 0.7;
    const x = rnd() * Q, y = rnd() * Q; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 3, y - 1.5, x + 6 + rnd() * 4, y); ctx.stroke();
  }
}
function barkFlaky(ctx, rnd) {
  ctx.fillStyle = '#2a221d'; ctx.fillRect(0, 0, Q, Q);
  // plates: irregular, vertically elongated polygons with a lit upper edge, separated by dark cracks
  for (let row = -1; row < 8; row++) {
    let x = -rnd() * 6;
    while (x < Q + 4) {
      const w = 5 + rnd() * 7, h = 7 + rnd() * 9, y = row * 8 + (rnd() - 0.5) * 4;
      const l = 0.6 + rnd() * 0.3, rr = 150 + rnd() * 40;
      ctx.fillStyle = `rgb(${(rr * l * 1.5) | 0},${(rr * l * 1.18) | 0},${(rr * l) | 0})`;
      ctx.beginPath();
      ctx.moveTo(x + 0.8, y + rnd() * 1.5); ctx.lineTo(x + w - 0.8, y + rnd() * 1.5);
      ctx.lineTo(x + w - 0.4 - rnd(), y + h * (0.5 + rnd() * 0.2)); ctx.lineTo(x + w - 1.2, y + h - 0.8);
      ctx.lineTo(x + 1.2, y + h - 0.8 - rnd() * 1.5); ctx.lineTo(x + 0.4 + rnd(), y + h * 0.45);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(230,200,170,0.28)'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(x + 1, y + 1); ctx.lineTo(x + w - 1, y + 1); ctx.stroke();
      x += w + 0.6 + rnd() * 1.2;
    }
  }
  for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(20,16,12,${0.3 + rnd() * 0.3})`; ctx.fillRect(rnd() * Q, rnd() * Q, 0.6, 2 + rnd() * 4); }
}
function barkFibrous(ctx, rnd) {
  ctx.fillStyle = '#6f5848'; ctx.fillRect(0, 0, Q, Q);
  for (let i = 0; i < 60; i++) {
    let x = rnd() * Q;
    const pts = [];
    for (let y = -2; y <= Q + 2; y += 3) { x += (rnd() - 0.5) * 0.9 + 0.12; pts.push([x, y]); }
    const l = rnd();
    stroke(ctx, pts, 0.5 + rnd() * 1.3, 0.4, l < 0.35 ? 'rgba(38,28,22,0.8)' : l < 0.75 ? `rgba(150,120,96,${0.4 + rnd() * 0.3})` : `rgba(196,170,146,${0.3 + rnd() * 0.3})`);
  }
  for (let i = 0; i < 8; i++) {
    const x = rnd() * Q, y = rnd() * Q;
    stroke(ctx, [[x, y], [x + 1.5, y + 4], [x + 2.2, y + 9]], 1.2, 0.3, 'rgba(210,186,160,0.55)');
  }
}
function barkCell(ctx, rnd) {
  const quads = [[barkFissured, 0, Q], [barkSmooth, Q, Q], [barkFlaky, 0, 0], [barkFibrous, Q, 0]];
  for (const [paint, x, y] of quads) {
    ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, Q, Q); ctx.clip();
    paint(ctx, rnd);
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, U, Math.ceil(U * 0.08));
}

// Cypress / thuja scale foliage: dense flattened fractal sprays of tiny scale-leaves, dark inside, fresh at the tips.
function scaleSpray(ctx, rnd) {
  const fan = (x, y, a, len, depth) => {
    const pts = twig(rnd, x, y, len, a, (rnd() - 0.5) * 0.5, 6);
    // the branchlet: a chain of tiny overlapping scales
    for (let i = 0; i < pts.length - 1; i++) {
      const [px, py] = pts[i];
      const t = i / (pts.length - 1);
      const n = 4;
      for (let k = 0; k < n; k++) {
        const q = (k + rnd()) / n;
        const qx = px + (pts[i + 1][0] - px) * q, qy = py + (pts[i + 1][1] - py) * q;
        const r = (0.75 + len * 0.024) * (1 - 0.3 * t);
        ctx.fillStyle = hsl(122 + (rnd() - 0.5) * 12, 0.36, (0.16 + depth * 0.05 + t * 0.07) * (0.85 + rnd() * 0.35));
        ctx.beginPath(); ctx.ellipse(qx, qy, r * 0.9, r * 1.35, a, 0, TAU); ctx.fill();
      }
    }
    if (depth < 4 && len > 5) {
      const n = 7 - depth;
      for (let k = 0; k < n; k++) {
        const t = 0.12 + 0.8 * (k / n);
        const [px, py, pa] = along(pts, t);
        const side = k % 2 ? 1 : -1;
        fan(px, py, pa + side * (0.6 + rnd() * 0.3), len * (0.42 - 0.12 * t), depth + 1);
      }
    } else {
      // fresh tips
      const [px, py] = pts[pts.length - 1];
      ctx.fillStyle = hsl(96 + rnd() * 10, 0.42, 0.36 + rnd() * 0.1, 0.9);
      ctx.beginPath(); ctx.arc(px, py, 0.9 + rnd() * 0.5, 0, TAU); ctx.fill();
    }
  };
  fan(64, 127, 0, 104, 0);
  fan(50, 124, -0.45, 78, 1);
  fan(78, 124, 0.45, 78, 1);
  fan(40, 126, -0.9, 56, 1);
  fan(88, 126, 0.9, 56, 1);
}

// Willow: hanging strands (the card is hung root-up), fine stems with narrow leaves all down their length.
function willowSpray(ctx, rnd) {
  for (let k = 0; k < 8; k++) {
    const x0 = 18 + k * 11.5 + (rnd() - 0.5) * 6;
    const L = 88 + rnd() * 36;
    const pts = twig(rnd, x0, 127, L, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.16, 10);
    stroke(ctx, pts, 0.5, 0.3, 'rgba(140,130,70,0.85)');
    const n = 26 + Math.floor(rnd() * 8);
    for (let i = 0; i < n; i++) {
      const t = 0.04 + 0.94 * (i / n);
      const [x, y, a] = along(pts, t);
      const side = i % 2 ? 1 : -1;
      const lit = rnd() < 0.55;
      drawLeaf(ctx, x, y, Math.PI + a + side * (0.2 + rnd() * 0.25), -(8 + rnd() * 3) * (1 - 0.3 * t), 1.5 + rnd() * 0.5, 'lance', 78 + rnd() * 12, 0.46, lit ? 0.46 : 0.32, rnd, { rib: false });
    }
  }
}

// Kadamba: big glossy oblong leaves (12-18 cm) with golden-orange flower balls of tiny florets and a pale fuzz.
function kadambaSpray(ctx, rnd) {
  broadSpray(ctx, rnd, { h: 98, s: 0.46, l: 0.3, leafLen: 20, leafWid: 9, shape: 'oblong', count: 90, shoots: 7, sub: 2, spread: 1.15, gloss: 0.22 });
  for (const [cx, cy, r] of [[58, 38, 5.6], [90, 62, 5.2], [36, 70, 5], [74, 30, 4.6], [60, 84, 4.8], [44, 48, 4.4], [100, 40, 4.6], [80, 92, 4.2], [24, 52, 4]]) {
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#ffc24a'); g.addColorStop(0.55, '#ea8a1c'); g.addColorStop(1, '#a8520e');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    for (let i = 0; i < 50; i++) {
      const a = rnd() * TAU, d = r * (0.8 + rnd() * 0.35);
      ctx.fillStyle = `rgba(255,${214 + Math.floor(rnd() * 30)},${130 + Math.floor(rnd() * 70)},0.9)`;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.35 + rnd() * 0.3, 0, TAU); ctx.fill();
    }
  }
}

// Sakura: dark twigs crowded with small five-petalled blossoms (2-3 cm) in clusters, a few young leaves.
function blossomSpray(ctx, rnd) {
  const sys = shootSystem(rnd, { len: 104, shoots: 6, sub: 2, spread: 1 });
  for (const b of sys) stroke(ctx, b.pts, b.w * 1.1, b.w * 0.5, 'rgba(70,46,40,0.95)');
  for (let i = 0; i < 26; i++) {
    const [x, y, a] = along(sys[i % sys.length].pts, 0.4 + rnd() * 0.5);
    drawLeaf(ctx, x, y, Math.PI + a + (rnd() - 0.5) * 2, -7, 3.6, 'ovate', 92, 0.42, 0.4, rnd, { rib: false });
  }
  for (let i = 0; i < 70; i++) {
    const b = sys[i % sys.length];
    const [x, y] = along(b.pts, 0.15 + 0.85 * rnd());
    for (let f = 0; f < 4; f++) {
      const cx = x + (rnd() - 0.5) * 7, cy = y + (rnd() - 0.5) * 7;
      const r = 1.5 + rnd() * 0.9;
      const pink = rnd();
      const rot = rnd() * TAU;
      for (let p = 0; p < 5; p++) {
        const a = rot + p * TAU / 5;
        ctx.fillStyle = hsl(340 + pink * 12, 0.5 + pink * 0.25, 0.88 - pink * 0.1 - (p % 2) * 0.03);
        ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.6, r * 0.45, a, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = hsl(345, 0.6, 0.55);
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.22, 0, TAU); ctx.fill();
    }
  }
}

// Bougainvillea: small papery magenta bracts in threes, densely clustered, over small heart-shaped leaves.
function bractSpray(ctx, rnd) {
  broadSpray(ctx, rnd, { h: 96, s: 0.42, l: 0.3, leafLen: 7, leafWid: 5.4, shape: 'round', count: 200, shoots: 8, sub: 2, spread: 1.15 });
  // bougainvillea: papery heart-shaped bracts (3-4 cm) in threes round a tiny cream flower, the triads bunched in
  // loose heads of 3-6 at the shoot tips
  for (let hI = 0; hI < 16; hI++) {
    const ha = rnd() * TAU, hr = 42 * Math.sqrt(rnd());
    const hx = 64 + Math.cos(ha) * hr, hy = 58 + Math.sin(ha) * hr * 1.05;
    const n = 3 + Math.floor(rnd() * 4);
    for (let t = 0; t < n; t++) {
      const cx = hx + (rnd() - 0.5) * 16, cy = hy + (rnd() - 0.5) * 14, rot = rnd() * TAU, v = rnd(), R = 3.6 + rnd() * 1.4;
      for (let p = 0; p < 3; p++) {
        const a = rot + p * TAU / 3, ca = Math.cos(a), sa = Math.sin(a);
        const tip = [cx + ca * R * 1.7, cy + sa * R * 1.7], l = 0.5 + v * 0.14 - (p === 1 ? 0.08 : 0);
        ctx.fillStyle = hsl(322 + v * 14, 0.72, l);
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.bezierCurveTo(cx + ca * R - sa * R * 0.9, cy + sa * R + ca * R * 0.9, tip[0] - sa * R * 0.6, tip[1] + ca * R * 0.6, tip[0], tip[1]);
        ctx.bezierCurveTo(tip[0] + sa * R * 0.6, tip[1] - ca * R * 0.6, cx + ca * R + sa * R * 0.9, cy + sa * R - ca * R * 0.9, cx, cy);
        ctx.fill();
        ctx.strokeStyle = hsl(322 + v * 14, 0.6, l - 0.14); ctx.lineWidth = 0.45;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tip[0] - ca * R * 0.3, tip[1] - sa * R * 0.3); ctx.stroke();
      }
      ctx.fillStyle = '#f6eed8';
      ctx.beginPath(); ctx.arc(cx, cy, 0.7, 0, TAU); ctx.fill();
    }
  }
}

// Mixed small florets (flower beds and flowering shrubs; tinted per plant by vertex colour, so painted near-white):
// leafy stems topped with clusters of 1-3 cm five-petalled flowers and buds.
// Flower cards, four bloom shapes in the four quadrants (uv quadrant 0 bottom-left .. 3 top-right, see DL_BLOOM).
// Petals are painted pale with their own shading (the vertex colour gives the hue); 2-4 blooms per card at their real
// size (a 0.2 m card: 4-6 cm blooms), so a bed reads as roses or marigolds, not coloured flecks. No green: the card
// sits on the plant's leaf sprays.
const petalCol = (rnd, l) => { const v = Math.round(255 * Math.min(1, l * (0.94 + rnd() * 0.08))); return `rgb(${v},${v},${Math.round(v * 0.97)})`; };
function rose(ctx, rnd, x, y, r) {
  // outer guard petals, then a cupped spiral of tighter, darker petals to the centre
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + rnd() * 0.5;
    ctx.fillStyle = petalCol(rnd, 0.92);
    ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.42, r * 0.58, r * 0.44, a, 0, TAU); ctx.fill();
  }
  for (let k = 0; k < 4; k++) {
    const rr = r * (0.62 - k * 0.13), l = 0.82 - k * 0.12;
    ctx.fillStyle = petalCol(rnd, l);
    ctx.beginPath(); ctx.ellipse(x, y - r * 0.05 * k, rr, rr * 0.8, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(70,60,60,${0.35 + k * 0.1})`; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.arc(x + rr * 0.15, y - r * 0.05 * k, rr * 0.8, 0.3 + k, 0.3 + k + 3.4); ctx.stroke();
  }
}
function marigold(ctx, rnd, x, y, r) {
  // ruffled pompom: rings of small frilly florets, darker in the folds
  for (let ring = 0; ring < 4; ring++) {
    const rr = r * (1 - ring * 0.24), n = 16 - ring * 3;
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n + rnd() * 0.4 + ring;
      ctx.fillStyle = petalCol(rnd, 0.62 + ring * 0.1 + rnd() * 0.08);
      ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * rr * 0.6, y + Math.sin(a) * rr * 0.6, rr * 0.36, rr * 0.26, a, 0, TAU); ctx.fill();
    }
  }
  for (let i = 0; i < 14; i++) { ctx.fillStyle = 'rgba(60,40,30,0.35)'; const a = rnd() * TAU, d = rnd() * r * 0.8; ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.8, 0.8); }
}
function petal5(ctx, rnd, x, y, r) {
  // five broad overlapping petals with veins, a dark eye and a stamen tip (hibiscus, geranium, periwinkle, impatiens)
  const rot = rnd() * TAU;
  for (let i = 0; i < 5; i++) {
    const a = rot + i * TAU / 5;
    ctx.fillStyle = petalCol(rnd, 0.9);
    ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52, r * 0.56, r * 0.42, a, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(90,80,80,0.35)'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(70,40,40,0.9)'; ctx.beginPath(); ctx.arc(x, y, r * 0.22, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f2e6a0'; ctx.beginPath(); ctx.arc(x + r * 0.08, y - r * 0.12, r * 0.09, 0, TAU); ctx.fill();
}
function tulip(ctx, rnd, x, y, r) {
  // side view: a cup of three overlapping petals with pointed tips, darker inner petal, on a short stem
  ctx.strokeStyle = 'rgba(90,96,70,0.95)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x, y + r * 0.9); ctx.quadraticCurveTo(x + (rnd() - 0.5) * 3, y + r * 2.2, x + (rnd() - 0.5) * 4, Q); ctx.stroke();
  const cup = (dx, w, l) => {
    ctx.fillStyle = petalCol(rnd, l);
    ctx.beginPath(); ctx.moveTo(x + dx - w, y - r * 0.2);
    ctx.quadraticCurveTo(x + dx - w * 1.05, y + r * 0.95, x + dx, y + r);
    ctx.quadraticCurveTo(x + dx + w * 1.05, y + r * 0.95, x + dx + w, y - r * 0.2);
    ctx.lineTo(x + dx + w * 0.3, y - r * 0.85); ctx.lineTo(x + dx, y - r * 0.35); ctx.lineTo(x + dx - w * 0.3, y - r * 0.85);
    ctx.closePath(); ctx.fill();
  };
  cup(0, r * 0.62, 0.7);
  cup(-r * 0.28, r * 0.48, 0.92);
  cup(r * 0.28, r * 0.48, 0.86);
}
function bloomCell(ctx, rnd) {
  const quads = [[rose, 0, Q, 3, 10.5], [marigold, Q, Q, 3, 9.5], [petal5, 0, 0, 3, 10.5], [tulip, Q, 0, 3, 7.5]];
  for (const [paint, ox, oy, n, r0] of quads) {
    ctx.save(); ctx.translate(ox, oy); ctx.beginPath(); ctx.rect(1, 1, Q - 2, Q - 2); ctx.clip();
    for (let i = 0; i < n; i++) {
      const r = r0 * (0.8 + rnd() * 0.35);
      const x = Q * (0.22 + 0.28 * i) + (rnd() - 0.5) * 6, y = Q * (paint === tulip ? 0.34 : 0.3) + (i % 2) * Q * 0.26 + (rnd() - 0.5) * 6;
      paint(ctx, rnd, x, y, r);
    }
    ctx.restore();
  }
}
// Spike flowers (lavender, salvia, veronica): upright grey-green stems topped with whorls of tiny buds.
function spikeCell(ctx, rnd) {
  for (let i = 0; i < 26; i++) {
    const x0 = 64 + (rnd() - 0.5) * 40;
    const pts = twig(rnd, x0, 127, 70 + rnd() * 48, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.25, 8);
    stroke(ctx, pts, 1.0, 0.6, 'rgba(120,128,104,0.95)');
    for (let k = 0; k < 11; k++) {
      const t = 0.6 + k * 0.04, [x, y] = along(pts, t), w = 2.6 * (1 - (t - 0.6) * 1.2);
      for (const s of [-1, 1]) {
        ctx.fillStyle = petalCol(rnd, 0.62 + rnd() * 0.3);
        ctx.beginPath(); ctx.ellipse(x + s * w * 0.6, y, w * 0.7, 1.5, s * 0.4, 0, TAU); ctx.fill();
      }
    }
  }
}

// Clipped box / privet: a dense mat of tiny (1-2 cm) overlapping leaves, its edge ragged with leaf tips, a few dark
// holes into the shaded inside.
function boxMat(ctx, rnd) {
  ctx.save();
  ctx.beginPath();
  const p1 = rnd() * TAU, p2 = rnd() * TAU;
  for (let i = 0; i <= 90; i++) {
    const a = (i / 90) * TAU;
    // an irregular clump, not a disc: two slow lobes, a ragged leafy fringe
    const r = 50 + Math.sin(a * 2 + p1) * 6 + Math.sin(a * 3 + p2) * 4 + Math.sin(a * 11) * 2 + (rnd() - 0.5) * 5;
    const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = hsl(104, 0.34, 0.1);
  ctx.fill();
  ctx.clip();
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < 900; i++) {
      const x = rnd() * U, y = rnd() * U;
      drawLeaf(ctx, x, y, rnd() * TAU, 3.4 + rnd() * 2.2, 2.2 + rnd() * 1.0, 'round', 98 + rnd() * 14, 0.42, 0.13 + pass * 0.08, rnd, { rib: false, gloss: pass === 2 ? 0.2 : 0 });
    }
  }
  ctx.restore();
  // leaves breaking the clipped outline
  for (let i = 0; i < 220; i++) {
    const a = rnd() * TAU, r = 46 + Math.sin(a * 2 + p1) * 6 + Math.sin(a * 3 + p2) * 4 + rnd() * 9;
    drawLeaf(ctx, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, a + Math.PI * 0.5 + (rnd() - 0.5), 3.4 + rnd() * 1.8, 2.2, 'round', 100 + rnd() * 10, 0.42, 0.25 + rnd() * 0.08, rnd, { rib: false });
  }
}

// Japanese maple: small five-lobed palmate leaves (4-6 cm) on long petioles; painted warm (vertex colour pushes it
// red or gold).
function mapleSpray(ctx, rnd) {
  const sys = shootSystem(rnd, { len: 104, shoots: 9, sub: 2, spread: 1.2 });
  for (const b of sys) stroke(ctx, b.pts, b.w, b.w * 0.45, 'rgba(96,40,34,0.95)');
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 120; i++) {
      const sh = sys[1 + Math.floor(rnd() * (sys.length - 1))];
      const [x, y, a] = along(sh.pts, 0.2 + 0.8 * rnd());
      const ang = a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.7);
      const px = x + Math.sin(ang) * 5, py = y - Math.cos(ang) * 5;
      ctx.strokeStyle = 'rgba(120,40,30,0.9)'; ctx.lineWidth = 0.35;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(px, py); ctx.stroke();
      const r = 4.6 + rnd() * 2.2;
      const hue = 6 + rnd() * 28, lig = (pass ? 0.48 : 0.32) + rnd() * 0.1;
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.fillStyle = hsl(hue, 0.78, lig);
      ctx.beginPath();
      const lobes = [-1.35, -0.68, 0, 0.68, 1.35], lens = [0.62, 0.92, 1.05, 0.92, 0.62];
      ctx.moveTo(0, 0);
      for (let k = 0; k < 5; k++) {
        const la = lobes[k] - Math.PI * 0.5, lr = r * lens[k];
        ctx.lineTo(Math.cos(la - 0.26) * lr * 0.4, Math.sin(la - 0.26) * lr * 0.4);
        ctx.lineTo(Math.cos(la) * lr, Math.sin(la) * lr);
        ctx.lineTo(Math.cos(la + 0.26) * lr * 0.4, Math.sin(la + 0.26) * lr * 0.4);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

// Ashoka (Polyalthia pendula): long narrow wavy leaves hanging close along drooping shoots.
function ashokaSpray(ctx, rnd) {
  for (let s = 0; s < 6; s++) {
    const main = twig(rnd, 64 + (s - 2.5) * 10, 127, 118 - (s % 3) * 10, (s - 2.5) * 0.08, (rnd() - 0.5) * 0.2, 10);
    stroke(ctx, main, 0.7, 0.3, 'rgba(80,72,44,0.95)');
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < 22; i++) {
        const [x, y, a] = along(main, 0.05 + 0.93 * (i / 22));
        const side = (i + pass) % 2 ? 1 : -1;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI + a + side * (0.18 + rnd() * 0.14));
        const L = 15 + rnd() * 7, W = 2.0 + rnd() * 0.6;
        ctx.beginPath(); ctx.moveTo(0, 0);
        for (let k = 0; k <= 12; k++) { const t = k / 12; ctx.lineTo(W * 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + Math.sin(t * 14) * 0.6, -L * t); }
        for (let k = 12; k >= 0; k--) { const t = k / 12; ctx.lineTo(-W * 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + Math.sin(t * 14) * 0.6, -L * t); }
        ctx.closePath();
        ctx.fillStyle = hsl(100 + rnd() * 12, 0.5, (pass ? 0.3 : 0.19) + rnd() * 0.07);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

// Wisteria raceme (hangs from its card root at the cell bottom): a thin green stalk, then whorls of pea florets,
// broad, open and pale near the stalk, narrowing to tight darker buds at the tip. Painted near-neutral lilac-grey so
// vertex colour makes lilac or white bays.
function wisteriaRaceme(ctx, rnd) {
  const pts = twig(rnd, 64, 127, 120, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.18, 10);
  stroke(ctx, pts.slice(0, 3), 1.2, 0.8, 'rgba(96,112,64,0.95)');
  const n = 520;
  for (let i = 0; i < n; i++) {
    const t = 0.06 + 0.92 * Math.pow(i / n, 0.85);
    const [x, y] = along(pts, t);
    const w = 50 * (0.5 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.85)) + 0.5 * (1 - t)) * (0.55 + 0.45 * rnd());
    const fx = x + (rnd() - 0.5) * w, fy = y + (rnd() - 0.5) * 3;
    const r = (3.4 - 2.0 * t) * (0.8 + 0.4 * rnd());
    const l = 0.84 - 0.34 * t + (rnd() - 0.5) * 0.1, sat = 0.18 + 0.16 * t;
    ctx.fillStyle = hsl(268, sat, l * 0.76);
    ctx.beginPath(); ctx.ellipse(fx, fy + r * 0.45, r * 0.75, r * 0.55, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = hsl(270, sat * 0.8, Math.min(0.96, l));
    ctx.beginPath(); ctx.ellipse(fx, fy - r * 0.2, r, r * 0.8, 0, 0, TAU); ctx.fill();
    if (t < 0.6 && rnd() < 0.4) { ctx.fillStyle = 'rgba(214,214,120,0.9)'; ctx.beginPath(); ctx.arc(fx, fy - r * 0.1, r * 0.22, 0, TAU); ctx.fill(); }
  }
}

// Climber foliage (wisteria / jasmine / lemon on a post): pinnate shoots of small leaflets, curling tendrils.
function vineSpray(ctx, rnd) {
  for (let k = 0; k < 16; k++) {
    const x0 = 64 + (rnd() - 0.5) * 64;
    const pts = twig(rnd, x0, 127, 60 + rnd() * 58, (rnd() - 0.5) * 1.3, (rnd() - 0.5) * 0.8, 8);
    stroke(ctx, pts, 0.7, 0.3, 'rgba(98,86,52,0.95)');
    const n = 7 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const [x, y, a] = along(pts, 0.14 + 0.82 * (i / n));
      const lit = rnd() < 0.6;
      for (const side of [-1, 1]) drawLeaf(ctx, x, y, Math.PI + a + side * (1.0 + rnd() * 0.3), -(7 + rnd() * 2.5), 3.6 + rnd() * 1, 'ovate', 92 + rnd() * 14, 0.46, lit ? 0.38 : 0.25, rnd);
    }
    const [x, y, a] = along(pts, 1);
    drawLeaf(ctx, x, y, Math.PI + a, -(8 + rnd() * 2), 4, 'ovate', 96, 0.46, 0.4, rnd);
    if (rnd() < 0.7) {
      ctx.strokeStyle = 'rgba(120,130,70,0.9)'; ctx.lineWidth = 0.35;
      ctx.beginPath(); let px = x, py = y, aa = a;
      ctx.moveTo(px, py);
      for (let j = 0; j < 14; j++) { aa += 0.45; px += Math.sin(aa) * 1.1; py -= Math.cos(aa) * 1.1; ctx.lineTo(px, py); }
      ctx.stroke();
    }
  }
}

// Leaf litter / mulch: a ragged patch of small fallen leaves (browns, ochre, a few still green), twigs and dark soil
// between them; dense in the middle and breaking up toward the edge so it blends into the grass under it.
function litterPatch(ctx, rnd) {
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, 'rgba(46,36,26,0.95)'); g.addColorStop(0.62, 'rgba(56,46,32,0.75)'); g.addColorStop(1, 'rgba(60,52,36,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(64, 64, 60, 0, TAU); ctx.fill();
  for (let i = 0; i < 1500; i++) {
    const a = rnd() * TAU, rr = 60 * Math.sqrt(rnd());
    if (rr > 38 && rnd() < (rr - 38) / 24) continue;
    const x = 64 + Math.cos(a) * rr, y = 64 + Math.sin(a) * rr;
    const tone = rnd();
    const h = tone < 0.15 ? 80 + rnd() * 20 : 22 + rnd() * 22, s2 = tone < 0.15 ? 0.32 : 0.3 + rnd() * 0.25, l = 0.14 + rnd() * 0.22;
    drawLeaf(ctx, x, y, rnd() * TAU, 2.6 + rnd() * 3, 1.4 + rnd() * 1.4, rnd() < 0.5 ? 'ovate' : 'lance', h, s2, l, rnd, { rib: false });
  }
  ctx.strokeStyle = 'rgba(70,52,36,0.9)';
  for (let i = 0; i < 30; i++) {
    const x = 30 + rnd() * 68, y = 30 + rnd() * 68, a = rnd() * TAU, L = 4 + rnd() * 9;
    ctx.lineWidth = 0.4 + rnd() * 0.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke();
  }
}

// Grass tuft: fine arching blades from a tight base (lawn edges, tree bases, planters).
const PAINTERS = {
  // plane / oak / general shade tree: ovate leaves 6-9 cm
  [DL.broad]: (c, r) => broadSpray(c, r, { h: 96, s: 0.44, l: 0.34, leafLen: 10.5, leafWid: 6, count: 340, shoots: 9, sub: 3, spread: 1.2 }),
  // neem: pinnate, narrow toothed leaflets
  [DL.broad2]: (c, r) => pinnateSpray(c, r, { h: 100, s: 0.44, l: 0.32, fronds: 30, pairs: 9, leafLen: 6.5, leafWid: 2.3 }),
  // small leaves (birch, shrubs, young growth): 3-5 cm
  [DL.small]: (c, r) => broadSpray(c, r, { h: 84, s: 0.46, l: 0.38, leafLen: 6.6, leafWid: 4.5, count: 520, shoots: 9, sub: 3, shape: 'ovate', twigCol: 'rgba(70,52,40,0.95)', spread: 1.25 }),
  [DL.needle]: (c, r) => needleSpray(c, r),
  [DL.bark]: (c, r) => barkCell(c, r),
  [DL.scale]: (c, r) => scaleSpray(c, r),
  [DL.willow]: (c, r) => willowSpray(c, r),
  [DL.olive]: (c, r) => broadSpray(c, r, { h: 88, s: 0.16, l: 0.42, leafLen: 10, leafWid: 2.1, count: 420, shoots: 9, sub: 3, spread: 1.2, shape: 'lance', twigCol: 'rgba(110,100,84,0.95)' }),
  [DL.maple]: (c, r) => mapleSpray(c, r),
  // mango / citrus: oblong glossy leaves 10-16 cm
  [DL.bigleaf]: (c, r) => broadSpray(c, r, { h: 100, s: 0.46, l: 0.3, leafLen: 17, leafWid: 6.2, count: 130, shoots: 7, sub: 2, spread: 1.2, shape: 'oblong', gloss: 0.25 }),
  [DL.blossom]: (c, r) => blossomSpray(c, r),
  [DL.ashoka]: (c, r) => ashokaSpray(c, r),
  [DL.bract]: (c, r) => bractSpray(c, r),
  [DL.floret]: (c, r) => bloomCell(c, r),
  [DL.box]: (c, r) => boxMat(c, r),
  [DL.kadamba]: (c, r) => kadambaSpray(c, r),
  [DL.wisteria]: (c, r) => wisteriaRaceme(c, r),
  [DL.vine]: (c, r) => vineSpray(c, r),
  [DL.litter]: (c, r) => litterPatch(c, r),
  [DL.tuft]: (c, r) => spikeCell(c, r),
};

// Spread leaf colour into the transparent texels around it (3 dilation passes, then a foliage green), so filtering and
// the mips never pull dark or black fringes into leaf edges.
function bleed(img) {
  const d = img.data, w = img.width, h = img.height, n = w * h;
  let filled = new Uint8Array(n);
  for (let p = 0; p < n; p++) filled[p] = d[p * 4 + 3] >= 8 ? 1 : 0;
  for (let pass = 0; pass < 3; pass++) {
    const next = filled.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (filled[p]) continue;
        let r = 0, g = 0, b = 0, c = 0;
        for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
          for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
            const q = ny * w + nx;
            if (!filled[q]) continue;
            r += d[q * 4]; g += d[q * 4 + 1]; b += d[q * 4 + 2]; c++;
          }
        }
        if (c) { d[p * 4] = r / c; d[p * 4 + 1] = g / c; d[p * 4 + 2] = b / c; next[p] = 1; }
      }
    }
    filled = next;
  }
  for (let p = 0; p < n; p++) if (!filled[p]) { d[p * 4] = 62; d[p * 4 + 1] = 84; d[p * 4 + 2] = 44; }
}

// Coverage-preserving mip chain (after Castaño): each level is a 2x2 box filter of the one above, then, per atlas cell,
// alpha is scaled so the share of texels passing the alpha test matches the full-size cell. Returns ImageData levels.
function buildMips(img) {
  const ref = Math.round(DL_ALPHA_TEST * 255);
  const levels = [img];
  const cov0 = new Float32Array(DL_GRID * DL_ROWS);
  const coverage = (d, w, x0, y0, cw, ch, s) => {
    let n = 0;
    for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) if (d[(y * w + x) * 4 + 3] * s >= ref) n++;
    return n / (cw * ch);
  };
  for (let c = 0; c < cov0.length; c++) {
    const cx = (c % DL_GRID) * CELL, cy = Math.floor(c / DL_GRID) * CELL;
    cov0[c] = coverage(img.data, img.width, cx, cy, CELL, CELL, 1);
  }
  let prev = img;
  while (prev.width > 1 || prev.height > 1) {
    const w = Math.max(1, prev.width >> 1), h = Math.max(1, prev.height >> 1);
    const out = new ImageData(w, h);
    const s = prev.data, d = out.data, pw = prev.width, ph = prev.height;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const x0 = Math.min(pw - 1, x * 2), x1 = Math.min(pw - 1, x * 2 + 1), y0 = Math.min(ph - 1, y * 2), y1 = Math.min(ph - 1, y * 2 + 1);
        const a = (y0 * pw + x0) * 4, b = (y0 * pw + x1) * 4, e = (y1 * pw + x0) * 4, f = (y1 * pw + x1) * 4, o = (y * w + x) * 4;
        for (let k = 0; k < 4; k++) d[o + k] = (s[a + k] + s[b + k] + s[e + k] + s[f + k] + 2) >> 2;
      }
    }
    const cs = CELL * w / DL_SIZE;   // cell size at this level
    if (cs >= 2) {
      for (let c = 0; c < cov0.length; c++) {
        const cx = (c % DL_GRID) * cs, cy = Math.floor(c / DL_GRID) * cs;
        if (cov0[c] <= 0 || cov0[c] >= 0.995) continue;
        let lo = 0.5, hi = 4;
        for (let it = 0; it < 12; it++) { const mid = (lo + hi) / 2; if (coverage(d, w, cx, cy, cs, cs, mid) < cov0[c]) lo = mid; else hi = mid; }
        const k = (lo + hi) / 2;
        for (let y = cy; y < cy + cs; y++) for (let x = cx; x < cx + cs; x++) { const o = (y * w + x) * 4 + 3; d[o] = Math.min(255, Math.round(d[o] * k)); }
      }
    }
    levels.push(out);
    prev = out;
  }
  return levels;
}

/** Paint the atlas. Returns a CanvasTexture (sRGB, own coverage-preserving mips, anisotropic) or null outside a browser. */
export function makeDreamLeafAtlas(renderer = null) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = DL_SIZE; cv.height = DL_H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.clearRect(0, 0, DL_SIZE, DL_H);
  for (const [id, paint] of Object.entries(PAINTERS)) {
    const [ox, oy] = cellOrigin(Number(id));
    ctx.save();
    ctx.translate(ox, oy);
    ctx.beginPath(); ctx.rect(2, 2, CELL - 4, CELL - 4); ctx.clip();
    ctx.scale(CELL / U, CELL / U);
    paint(ctx, mulberry32(7717 + Number(id) * 131));
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  if (typeof ImageData !== 'undefined') {
    // the canvas stores premultiplied colour (RGB under alpha 0 is lost), so the bleed works on the read-back pixels
    const img = ctx.getImageData(0, 0, DL_SIZE, DL_H);
    bleed(img);
    // painted at 1024 wide for fine leaves; the GPU keeps the chain from 512 wide down (the memory budget of the
    // round-1 atlas), which still carries the fine sprays that the larger painting resolves
    const mips = buildMips(img).slice(1);
    tex.image = mips[0];
    tex.mipmaps = mips;
    tex.generateMipmaps = false;
  }
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() || 1);
  tex.name = 'dream-leaf-atlas';
  return tex;
}
