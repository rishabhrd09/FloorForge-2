// Dream Lake City — the leaf-cluster atlas every Dream tree, shrub, hedge and climber draws its foliage from.
// One 512 px canvas, 4 x 4 cells of 128 px. Each cell is a botanical spray seen flat-on: a twig rising from the
// bottom-centre of the cell (the card's root, uv.y = 0) carrying many small leaves, needles or florets, so a crown
// built from a few hundred of these reads as thousands of leaves with sky between them instead of a few big polygons.
// Painted in natural colours (vertex colours only tint and shade them per cluster). RGB is bled into the transparent
// texels so mip levels never darken leaf edges; the shader (veg-material.js) rescales alpha by mip level so distant
// crowns keep their coverage instead of thinning out.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { bleedAlphaCanvas } from '../lake-city/pbr.js';

// Cell ids. Row 0 is the bottom row of the canvas (CanvasTexture flipY), see cellOrigin().
export const DL = {
  broad: 0, broad2: 1, small: 2, needle: 3,
  bark: 4, scale: 5, willow: 6, olive: 7,
  maple: 8, bigleaf: 9, blossom: 10, ashoka: 11,
  bract: 12, floret: 13, box: 14, kadamba: 15,
  wisteria: 16, vine: 17, litter: 18, tuft: 19,
};
// 4 columns x 5 rows of 128 px cells (512 x 640: WebGL2 mipmaps non-power-of-two textures)
export const DL_GRID = 4;
export const DL_ROWS = 5;
export const DL_SIZE = 512;
export const DL_H = DL_SIZE / DL_GRID * DL_ROWS;
/** uv rectangle [u0, v0, du, dv] of a cell. */
export const cellRect = (id) => [(id % DL_GRID) / DL_GRID, Math.floor(id / DL_GRID) / DL_ROWS, 1 / DL_GRID, 1 / DL_ROWS];
// The bark cell is opaque: trunks, limbs and snow (its top rows are plain white) are drawn from the same atlas and
// material as the leaves, so a whole tree is one geometry and one draw. veg-material.js treats this cell as solid
// (no leaf flutter, no translucency).
export const DL_SOLID = { u0: cellRect(DL.bark)[0], v0: cellRect(DL.bark)[1], su: 1 / DL_GRID, sv: 1 / DL_ROWS, white: 0.9 };

const CELL = DL_SIZE / DL_GRID;
const TAU = Math.PI * 2;

// Canvas pixel origin of a cell (top-left), with uv row 0 at the bottom.
const cellOrigin = (id) => [(id % DL_GRID) * CELL, (DL_ROWS - 1 - Math.floor(id / DL_GRID)) * CELL];

const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(1)},${(s * 100).toFixed(1)}%,${(l * 100).toFixed(1)}%,${a})`;

// A single leaf blade along +y from (0,0): shape 'ovate' | 'lance' | 'round' | 'oblong'.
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

// One leaf with a light/dark split along the midrib (the fold catches the light on one side), a soft edge rim
// and a fine midrib, so it reads as a real leaf at close range and as textured foliage from afar.
function drawLeaf(ctx, x, y, ang, len, wid, shape, h, s, l, rnd, { rib = true, alpha = 1 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const tone = l * (0.86 + rnd() * 0.26);
  const hue = h + (rnd() - 0.5) * 10;
  leafPath(ctx, len, wid, shape);
  const g = ctx.createLinearGradient(-wid * 0.5, 0, wid * 0.5, len * 0.4);
  g.addColorStop(0, hsl(hue, s, tone * 0.82, alpha));
  g.addColorStop(0.5, hsl(hue + 3, s * 1.04, tone * 1.05, alpha));
  g.addColorStop(1, hsl(hue + 6, s * 0.92, tone * 1.18, alpha));
  ctx.fillStyle = g;
  ctx.fill();
  // darker half (the leaf blade folds along its midrib)
  ctx.save();
  ctx.clip();
  ctx.fillStyle = hsl(hue - 4, s, tone * 0.7, 0.32 * alpha);
  ctx.fillRect(-wid, -1, wid, len + 2);
  ctx.restore();
  if (rib && len > 7) {
    ctx.strokeStyle = hsl(hue + 8, s * 0.7, Math.min(0.85, tone * 1.45), 0.55 * alpha);
    ctx.lineWidth = Math.max(0.6, wid * 0.07);
    ctx.beginPath(); ctx.moveTo(0, 0.5); ctx.lineTo(0, len * 0.9); ctx.stroke();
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

// A twig from the cell's bottom centre, curving, as a polyline in cell pixels (y down).
function twig(rnd, x0, y0, len, ang, bend, n = 8) {
  const pts = [[x0, y0]];
  let a = ang;
  let x = x0, y = y0;
  for (let i = 1; i <= n; i++) {
    a += bend / n + (rnd() - 0.5) * 0.08;
    x += Math.sin(a) * len / n; y -= Math.cos(a) * len / n;
    pts.push([x, y]);
  }
  return pts;
}

const along = (pts, t) => {
  const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - i;
  const a = pts[i], b = pts[i + 1];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], -(b[1] - a[1]))];
};

// Broadleaf spray: a main twig with side shoots and alternate leaves, back leaves darker (self-shadowing).
function broadSpray(ctx, rnd, { h = 100, s = 0.42, l = 0.36, leafLen = 22, leafWid = 11, shape = 'ovate', count = 28, shoots = 4, spread = 1.0, twigCol = 'rgba(92,74,50,0.95)' } = {}) {
  const main = twig(rnd, 64, 126, 100, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.5);
  const branches = [main];
  for (let k = 0; k < shoots; k++) {
    const t = 0.25 + 0.6 * (k / Math.max(1, shoots - 1)) + (rnd() - 0.5) * 0.08;
    const [x, y, a] = along(main, t);
    const side = k % 2 ? 1 : -1;
    branches.push(twig(rnd, x, y, (55 - 25 * t) * spread, a + side * (0.65 + rnd() * 0.35), -side * 0.3, 5));
  }
  for (const b of branches) stroke(ctx, b, b === main ? 2.6 : 1.4, 0.7, twigCol);
  // two passes: shaded leaves underneath, lit leaves on top
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < count; i++) {
      const b = branches[i % branches.length];
      const t = 0.18 + 0.82 * ((i * 0.618 + rnd() * 0.25) % 1);
      const [x, y, a] = along(b, t);
      const side = (i + pass) % 2 ? 1 : -1;
      const ang = a + side * (0.55 + rnd() * 0.55);
      const sz = (0.75 + rnd() * 0.45) * (1 - 0.25 * t);
      drawLeaf(ctx, x, y, Math.PI + ang, -leafLen * sz, leafWid * sz, shape, h, s, pass ? l : l * 0.72, rnd);
    }
  }
  // the terminal leaves
  const [tx, ty, ta] = along(main, 1);
  drawLeaf(ctx, tx, ty, Math.PI + ta, -leafLen * 0.9, leafWid * 0.85, shape, h, s, l * 1.05, rnd);
}

// Needle bough (fir / deodar / spruce): a flat, slightly drooping shoot with dense short needles both sides.
function needleSpray(ctx, rnd, { h = 128, s = 0.36, l = 0.27, nLen = 11, dens = 1.0, shoots = 5 } = {}) {
  const main = twig(rnd, 64, 127, 112, (rnd() - 0.5) * 0.15, (rnd() - 0.5) * 0.2, 10);
  const branches = [main];
  for (let k = 0; k < shoots; k++) {
    const t = 0.12 + 0.7 * (k / Math.max(1, shoots - 1));
    const [x, y, a] = along(main, t);
    for (const side of [-1, 1]) branches.push(twig(rnd, x, y, (60 - 40 * t) * (0.8 + rnd() * 0.3), a + side * (0.8 + rnd() * 0.25), -side * 0.25, 6));
  }
  for (const b of branches) stroke(ctx, b, b === main ? 2.4 : 1.2, 0.6, 'rgba(84,62,40,0.95)');
  ctx.lineCap = 'round';
  for (const b of branches) {
    const n = Math.round((b === main ? 46 : 22) * dens);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const [x, y, a] = along(b, t);
      for (const side of [-1, 1]) {
        const ang = a + side * (0.9 + rnd() * 0.5) - 0.15;
        const L = nLen * (0.7 + rnd() * 0.5) * (1 - 0.35 * t);
        const lit = rnd() < 0.55;
        ctx.strokeStyle = hsl(h + (rnd() - 0.5) * 12, s, l * (lit ? 1.15 + rnd() * 0.3 : 0.7 + rnd() * 0.2));
        ctx.lineWidth = 1.5 + rnd() * 0.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(ang) * L, y - Math.cos(ang) * L); ctx.stroke();
      }
    }
  }
  // fresh light-green tips
  for (const b of branches.slice(1)) {
    const [x, y, a] = along(b, 0.92);
    ctx.fillStyle = hsl(h - 22, s * 1.2, l * 1.75, 0.8);
    ctx.beginPath(); ctx.ellipse(x, y, 3.2, 5, a, 0, TAU); ctx.fill();
  }
}

// Bark: neutral grey-brown with vertical furrows and ridges (tinted per species by vertex colour; stretched along
// trunks, which suits furrowed bark), its top rows plain white for snow pads.
function barkCell(ctx, rnd) {
  ctx.fillStyle = '#9c968c';
  ctx.fillRect(0, 0, CELL, CELL);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * CELL, w = 1 + rnd() * 3.5, dark = rnd() < 0.55;
    ctx.fillStyle = dark ? `rgba(52,46,40,${0.25 + rnd() * 0.4})` : `rgba(206,200,188,${0.2 + rnd() * 0.35})`;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= CELL; y += 8) ctx.lineTo(x + Math.sin(y * 0.11 + i) * 1.6 + (rnd() - 0.5) * 1.2, y);
    for (let y = CELL; y >= 0; y -= 8) ctx.lineTo(x + w + Math.sin(y * 0.11 + i) * 1.6 + (rnd() - 0.5) * 1.2, y);
    ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(60,52,44,${0.2 + rnd() * 0.25})`;
    ctx.fillRect(rnd() * CELL, rnd() * CELL, 3 + rnd() * 8, 1 + rnd() * 1.5);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CELL, Math.ceil(CELL * 0.08));
}

// Cypress / thuja scale foliage: dense flattened fan-shaped sprays of tiny scales, nearly opaque in the middle.
function scaleSpray(ctx, rnd) {
  const fan = (x, y, a, len, depth) => {
    const pts = twig(rnd, x, y, len, a, (rnd() - 0.5) * 0.5, 5);
    for (let i = 0; i < pts.length - 1; i++) {
      const [px, py] = pts[i];
      const t = i / (pts.length - 1);
      const r = (len * 0.13) * (1 - 0.5 * t) + 2.2;
      const lit = (i + depth) % 2 === 0;
      ctx.fillStyle = hsl(118 + (rnd() - 0.5) * 10, 0.36, (lit ? 0.3 : 0.22) + rnd() * 0.07 + depth * 0.02);
      ctx.beginPath(); ctx.ellipse(px, py, r * 1.1, r * 1.5, a, 0, TAU); ctx.fill();
    }
    if (depth < 2) {
      const n = 4 - depth;
      for (let k = 0; k < n; k++) {
        const t = 0.2 + 0.7 * (k / n);
        const [px, py, pa] = along(pts, t);
        const side = k % 2 ? 1 : -1;
        fan(px, py, pa + side * (0.55 + rnd() * 0.3), len * (0.55 - 0.15 * t), depth + 1);
      }
    }
  };
  fan(64, 127, 0, 108, 0);
  fan(50, 120, -0.35, 80, 1);
  fan(80, 120, 0.35, 80, 1);
  // pale fresh scale tips
  for (let i = 0; i < 90; i++) {
    const a = rnd() * TAU, r = 18 + rnd() * 42;
    ctx.fillStyle = hsl(95 + rnd() * 10, 0.4, 0.42 + rnd() * 0.08, 0.7);
    ctx.beginPath(); ctx.arc(64 + Math.cos(a) * r * 0.7, 66 + Math.sin(a) * r, 1.2 + rnd() * 1.2, 0, TAU); ctx.fill();
  }
}

// Willow: hanging strands (the card is hung root-up), fine stems with narrow leaves all down their length.
function willowSpray(ctx, rnd) {
  for (let k = 0; k < 5; k++) {
    const x0 = 24 + k * 20 + (rnd() - 0.5) * 8;
    const L = 90 + rnd() * 36;
    const pts = twig(rnd, x0, 127, L, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.16, 10);
    stroke(ctx, pts, 1.0, 0.5, 'rgba(140,130,70,0.85)');
    const n = 16 + Math.floor(rnd() * 6);
    for (let i = 0; i < n; i++) {
      const t = 0.04 + 0.94 * (i / n);
      const [x, y, a] = along(pts, t);
      const side = i % 2 ? 1 : -1;
      const lit = rnd() < 0.55;
      drawLeaf(ctx, x, y, Math.PI + a + side * (0.22 + rnd() * 0.2), -(11 + rnd() * 5) * (1 - 0.3 * t), 2.6 + rnd() * 0.8, 'lance', 78 + rnd() * 12, 0.46, lit ? 0.46 : 0.34, rnd, { rib: false });
    }
  }
}

// Kadamba flower head: a golden-orange ball of tiny florets with a pale fuzz of styles, on a short stalk among leaves.
function kadambaSpray(ctx, rnd) {
  broadSpray(ctx, rnd, { h: 98, s: 0.46, l: 0.3, leafLen: 34, leafWid: 18, shape: 'oblong', count: 12, shoots: 2, spread: 0.9 });
  for (const [cx, cy, r] of [[60, 40, 17], [94, 66, 13], [32, 72, 12]]) {
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#ffc24a'); g.addColorStop(0.55, '#ea8a1c'); g.addColorStop(1, '#a8520e');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    for (let i = 0; i < 70; i++) {
      const a = rnd() * TAU, d = r * (0.85 + rnd() * 0.3);
      ctx.fillStyle = `rgba(255,${214 + Math.floor(rnd() * 30)},${130 + Math.floor(rnd() * 70)},0.9)`;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.9 + rnd() * 0.7, 0, TAU); ctx.fill();
    }
  }
}

// Five-petalled blossoms in clusters along a dark twig (sakura) with a few young leaves.
function blossomSpray(ctx, rnd) {
  const main = twig(rnd, 64, 127, 104, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.6);
  const branches = [main];
  for (let k = 0; k < 4; k++) {
    const [x, y, a] = along(main, 0.25 + 0.18 * k);
    const side = k % 2 ? 1 : -1;
    branches.push(twig(rnd, x, y, 44 - 6 * k, a + side * (0.7 + rnd() * 0.3), -side * 0.2, 5));
  }
  for (const b of branches) stroke(ctx, b, b === main ? 2.8 : 1.6, 0.8, 'rgba(70,46,40,0.95)');
  for (let i = 0; i < 6; i++) {
    const [x, y, a] = along(branches[i % branches.length], 0.4 + rnd() * 0.5);
    drawLeaf(ctx, x, y, Math.PI + a + (rnd() - 0.5) * 2, -14, 7, 'ovate', 92, 0.42, 0.4, rnd);
  }
  for (let i = 0; i < 46; i++) {
    const b = branches[i % branches.length];
    const [x, y] = along(b, 0.15 + 0.85 * rnd());
    const cx = x + (rnd() - 0.5) * 14, cy = y + (rnd() - 0.5) * 14;
    const r = 4.2 + rnd() * 2.4;
    const pink = rnd();
    const rot = rnd() * TAU;
    for (let p = 0; p < 5; p++) {
      const a = rot + p * TAU / 5;
      ctx.fillStyle = hsl(340 + pink * 12, 0.55 + pink * 0.2, 0.86 - pink * 0.08 - (p % 2) * 0.03);
      ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.62, r * 0.46, a, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = hsl(345, 0.6, 0.55);
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.22, 0, TAU); ctx.fill();
  }
}

// Bougainvillea: papery magenta bracts in threes over a few heart-shaped leaves.
function bractSpray(ctx, rnd) {
  broadSpray(ctx, rnd, { h: 96, s: 0.42, l: 0.3, leafLen: 18, leafWid: 13, shape: 'round', count: 12, shoots: 3 });
  for (let i = 0; i < 26; i++) {
    const cx = 18 + rnd() * 92, cy = 12 + rnd() * 86;
    const rot = rnd() * TAU;
    const v = rnd();
    for (let p = 0; p < 3; p++) {
      const a = rot + p * TAU / 3;
      ctx.fillStyle = hsl(322 + v * 14, 0.72, 0.5 + v * 0.12 - (p === 1 ? 0.06 : 0));
      ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * 4.2, cy + Math.sin(a) * 4.2, 5.6, 3.9, a, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#f6eed8';
    ctx.beginPath(); ctx.arc(cx, cy, 1.2, 0, TAU); ctx.fill();
  }
}

// Mixed small florets (flower beds and flowering shrubs; tinted per plant by vertex colour, so painted near-white).
function floretSpray(ctx, rnd) {
  for (let k = 0; k < 7; k++) {
    const x0 = 64 + (rnd() - 0.5) * 30;
    const pts = twig(rnd, x0, 127, 60 + rnd() * 50, (rnd() - 0.5) * 1.1, (rnd() - 0.5) * 0.4, 6);
    stroke(ctx, pts, 1.6, 0.8, 'rgba(84,112,56,0.95)');
    for (let i = 0; i < 3; i++) {
      const [x, y, a] = along(pts, 0.2 + i * 0.2);
      drawLeaf(ctx, x, y, Math.PI + a + (i % 2 ? 0.9 : -0.9), -13, 5, 'lance', 96, 0.4, 0.36, rnd, { rib: false });
    }
    const [x, y] = along(pts, 1);
    for (let f = 0; f < 6; f++) {
      const cx = x + (rnd() - 0.5) * 12, cy = y + (rnd() - 0.5) * 12, r = 3.4 + rnd() * 2;
      for (let p = 0; p < 5; p++) {
        const a = p * TAU / 5 + rnd();
        ctx.fillStyle = `rgba(${242 + Math.floor(rnd() * 13)},${236 + Math.floor(rnd() * 16)},${228 + Math.floor(rnd() * 20)},1)`;
        ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6, r * 0.55, r * 0.4, a, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#e7c34a';
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.25, 0, TAU); ctx.fill();
    }
  }
}

// Clipped box / privet: a dense mat of tiny overlapping leaves filling the cell (edges ragged), for hedge shells.
function boxMat(ctx, rnd) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const r = 58 + Math.sin(a * 7 + 1.3) * 3 + (rnd() - 0.5) * 6;
    const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = hsl(104, 0.36, 0.16);
  ctx.fill();
  ctx.clip();
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 128, y = rnd() * 128;
      drawLeaf(ctx, x, y, rnd() * TAU, 7 + rnd() * 4, 4.4 + rnd() * 1.6, 'round', 100 + rnd() * 12, 0.4, 0.2 + pass * 0.07, rnd, { rib: false });
    }
  }
  ctx.restore();
  // leaves breaking the clipped outline
  for (let i = 0; i < 70; i++) {
    const a = rnd() * TAU, r = 55 + rnd() * 6;
    drawLeaf(ctx, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, a + Math.PI * 0.5 + (rnd() - 0.5), 7 + rnd() * 3, 4.5, 'round', 100 + rnd() * 10, 0.4, 0.3 + rnd() * 0.06, rnd, { rib: false });
  }
}

const PAINTERS = {
  [DL.broad]: (c, r) => broadSpray(c, r, { h: 96, s: 0.44, l: 0.34, leafLen: 22, leafWid: 12, count: 30, shoots: 4 }),
  [DL.broad2]: (c, r) => broadSpray(c, r, { h: 104, s: 0.4, l: 0.3, leafLen: 17, leafWid: 9, count: 40, shoots: 5, shape: 'oblong' }),
  [DL.small]: (c, r) => broadSpray(c, r, { h: 84, s: 0.46, l: 0.4, leafLen: 12, leafWid: 9, count: 44, shoots: 6, shape: 'round', twigCol: 'rgba(70,52,40,0.95)', spread: 1.15 }),
  [DL.needle]: (c, r) => needleSpray(c, r),
  [DL.bark]: (c, r) => barkCell(c, r),
  [DL.scale]: (c, r) => scaleSpray(c, r),
  [DL.willow]: (c, r) => willowSpray(c, r),
  [DL.olive]: (c, r) => broadSpray(c, r, { h: 88, s: 0.16, l: 0.42, leafLen: 22, leafWid: 5, count: 44, shoots: 5, shape: 'lance', twigCol: 'rgba(110,100,84,0.95)' }),
  [DL.maple]: (c, r) => mapleSpray(c, r),
  [DL.bigleaf]: (c, r) => broadSpray(c, r, { h: 100, s: 0.46, l: 0.3, leafLen: 38, leafWid: 20, count: 14, shoots: 2, shape: 'oblong' }),
  [DL.blossom]: (c, r) => blossomSpray(c, r),
  [DL.ashoka]: (c, r) => ashokaSpray(c, r),
  [DL.bract]: (c, r) => bractSpray(c, r),
  [DL.floret]: (c, r) => floretSpray(c, r),
  [DL.box]: (c, r) => boxMat(c, r),
  [DL.kadamba]: (c, r) => kadambaSpray(c, r),
  [DL.wisteria]: (c, r) => wisteriaRaceme(c, r),
  [DL.vine]: (c, r) => vineSpray(c, r),
  [DL.litter]: (c, r) => litterPatch(c, r),
  [DL.tuft]: (c, r) => tuftSpray(c, r),
};

// Japanese maple: five-lobed palmate leaves on long petioles; painted warm (vertex colour pushes it red or gold).
function mapleSpray(ctx, rnd) {
  const main = twig(rnd, 64, 127, 96, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.4);
  stroke(ctx, main, 2, 0.7, 'rgba(96,40,34,0.95)');
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 14; i++) {
      const [x, y, a] = along(main, 0.15 + 0.85 * ((i * 0.618) % 1));
      const ang = a + ((i + pass) % 2 ? 1 : -1) * (0.7 + rnd() * 0.6);
      const px = x + Math.sin(ang) * 12, py = y - Math.cos(ang) * 12;
      ctx.strokeStyle = 'rgba(120,40,30,0.9)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(px, py); ctx.stroke();
      const r = 11 + rnd() * 5;
      const hue = 8 + rnd() * 26, lig = (pass ? 0.48 : 0.36) + rnd() * 0.08;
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

// Ashoka (Polyalthia pendula): long narrow wavy leaves hanging close along a drooping shoot.
function ashokaSpray(ctx, rnd) {
  const main = twig(rnd, 64, 127, 118, 0, (rnd() - 0.5) * 0.2, 10);
  stroke(ctx, main, 1.6, 0.6, 'rgba(80,72,44,0.95)');
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 18; i++) {
      const [x, y, a] = along(main, 0.06 + 0.92 * (i / 18));
      const side = (i + pass) % 2 ? 1 : -1;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI + a + side * (0.22 + rnd() * 0.12));
      const L = 34 + rnd() * 12, W = 6 + rnd() * 1.5;
      ctx.beginPath(); ctx.moveTo(0, 0);
      for (let k = 0; k <= 12; k++) { const t = k / 12; ctx.lineTo(W * 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + Math.sin(t * 14) * 1.2, -L * t); }
      for (let k = 12; k >= 0; k--) { const t = k / 12; ctx.lineTo(-W * 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + Math.sin(t * 14) * 1.2, -L * t); }
      ctx.closePath();
      ctx.fillStyle = hsl(100 + rnd() * 10, 0.5, (pass ? 0.3 : 0.21) + rnd() * 0.06);
      ctx.fill();
      ctx.restore();
    }
  }
}

// Wisteria raceme (hangs from its card root at the cell bottom): a thin green stalk, then whorls of pea florets,
// broad, open and pale near the stalk, narrowing to tight darker buds at the tip. Painted near-neutral lilac-grey so
// vertex colour makes lilac or white bays.
function wisteriaRaceme(ctx, rnd) {
  for (const [x0, L, wMax] of [[64, 120, 58]]) {
    const pts = twig(rnd, x0, 127, L, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.18, 10);
    stroke(ctx, pts.slice(0, 3), 1.6, 1.1, 'rgba(96,112,64,0.95)');
    const n = Math.round(L * 2.6);
    for (let i = 0; i < n; i++) {
      const t = 0.06 + 0.92 * Math.pow(i / n, 0.85);
      const [x, y] = along(pts, t);
      const w = wMax * (0.5 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.85)) + 0.5 * (1 - t)) * (0.55 + 0.45 * rnd());
      const fx = x + (rnd() - 0.5) * w, fy = y + (rnd() - 0.5) * 3;
      const r = (6.2 - 3.6 * t) * (0.8 + 0.4 * rnd());
      const l = 0.84 - 0.34 * t + (rnd() - 0.5) * 0.1, sat = 0.18 + 0.16 * t;
      // standard petal (upright, paler with a yellow-green eye), then wings / keel (deeper, below)
      ctx.fillStyle = hsl(268, sat, l * 0.78);
      ctx.beginPath(); ctx.ellipse(fx, fy + r * 0.45, r * 0.75, r * 0.55, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = hsl(270, sat * 0.8, Math.min(0.96, l));
      ctx.beginPath(); ctx.ellipse(fx, fy - r * 0.2, r, r * 0.8, 0, 0, TAU); ctx.fill();
      if (t < 0.6 && rnd() < 0.5) { ctx.fillStyle = 'rgba(214,214,120,0.9)'; ctx.beginPath(); ctx.arc(fx, fy - r * 0.1, r * 0.22, 0, TAU); ctx.fill(); }
    }
  }
}

// Climber foliage (wisteria / jasmine): pinnate shoots of paired small leaflets with a terminal leaflet, curling
// tendrils, the leaflets light and dark (some seen from below).
function vineSpray(ctx, rnd) {
  for (let k = 0; k < 4; k++) {
    const x0 = 64 + (rnd() - 0.5) * 50;
    const pts = twig(rnd, x0, 127, 70 + rnd() * 50, (rnd() - 0.5) * 1.3, (rnd() - 0.5) * 0.8, 8);
    stroke(ctx, pts, 1.5, 0.6, 'rgba(98,86,52,0.95)');
    const n = 5 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const [x, y, a] = along(pts, 0.18 + 0.8 * (i / n));
      const lit = rnd() < 0.6;
      for (const side of [-1, 1]) drawLeaf(ctx, x, y, Math.PI + a + side * (1.05 + rnd() * 0.25), -(13 + rnd() * 4), 6.5 + rnd() * 1.5, 'ovate', 92 + rnd() * 14, 0.46, lit ? 0.38 : 0.27, rnd, { rib: true });
    }
    const [x, y, a] = along(pts, 1);
    drawLeaf(ctx, x, y, Math.PI + a, -(15 + rnd() * 3), 7, 'ovate', 96, 0.46, 0.4, rnd);
    if (rnd() < 0.7) {
      // a tendril curl
      ctx.strokeStyle = 'rgba(120,130,70,0.9)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); let px = x, py = y, aa = a;
      ctx.moveTo(px, py);
      for (let j = 0; j < 14; j++) { aa += 0.45; px += Math.sin(aa) * 2.2; py -= Math.cos(aa) * 2.2; ctx.lineTo(px, py); }
      ctx.stroke();
    }
  }
}

// Leaf litter / mulch: a ragged patch of fallen leaves (browns, ochre, a few still green), bits of twig and shade
// between them; dense in the middle and breaking up toward the edge so it blends into the grass under it.
function litterPatch(ctx, rnd) {
  for (let i = 0; i < 520; i++) {
    const a = rnd() * TAU, rr = 60 * Math.sqrt(rnd());
    if (rr > 40 && rnd() < (rr - 40) / 22) continue;
    const x = 64 + Math.cos(a) * rr, y = 64 + Math.sin(a) * rr;
    const tone = rnd();
    const h = tone < 0.15 ? 80 + rnd() * 20 : 22 + rnd() * 22, s2 = tone < 0.15 ? 0.32 : 0.3 + rnd() * 0.25, l = 0.16 + rnd() * 0.2;
    drawLeaf(ctx, x, y, rnd() * TAU, 5 + rnd() * 6, 2.6 + rnd() * 2.4, rnd() < 0.5 ? 'ovate' : 'lance', h, s2, l, rnd, { rib: false });
  }
  ctx.strokeStyle = 'rgba(70,52,36,0.9)';
  for (let i = 0; i < 14; i++) {
    const x = 34 + rnd() * 60, y = 34 + rnd() * 60, a = rnd() * TAU, L = 8 + rnd() * 14;
    ctx.lineWidth = 0.8 + rnd() * 0.8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke();
  }
}

// Grass tuft: fine arching blades from a tight base (lawn edges, tree bases, planters).
function tuftSpray(ctx, rnd) {
  for (let i = 0; i < 70; i++) {
    const x0 = 64 + (rnd() - 0.5) * 30;
    const pts = twig(rnd, x0, 127, 60 + rnd() * 62, (rnd() - 0.5) * 1.0, (rnd() - 0.5) * 1.2, 7);
    const l = 0.24 + rnd() * 0.22, h = 78 + rnd() * 22;
    stroke(ctx, pts, 2.2 + rnd(), 0.4, hsl(h, 0.42, l));
  }
}

/** Paint the atlas. Returns a CanvasTexture (sRGB, mipmapped, anisotropic) or null outside a browser. */
export function makeDreamLeafAtlas(renderer = null) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = DL_SIZE; cv.height = DL_H;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, DL_SIZE, DL_H);
  for (const [id, paint] of Object.entries(PAINTERS)) {
    const [ox, oy] = cellOrigin(Number(id));
    ctx.save();
    ctx.translate(ox, oy);
    ctx.beginPath(); ctx.rect(1, 1, CELL - 2, CELL - 2); ctx.clip();
    paint(ctx, mulberry32(7717 + Number(id) * 131));
    ctx.restore();
  }
  bleedAlphaCanvas(cv, [70, 96, 52]);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() || 1);
  tex.name = 'dream-leaf-atlas';
  return tex;
}
