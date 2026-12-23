// Dream Lake City — Gokul's one canvas atlas (1024 x 1024): hand-painted mandana borders and the courtyard lotus
// mandana (white lime and geru), mango leaves for the torans, a patchwork godri quilt, a striped durrie, bolster and
// sheet cloth, a painted cradle panel, the charpai's rope weave, country-tile grain, straw for thatch and hay, a soft
// smoke puff, a peacock feather and a plain white cell for untextured faces. Drawn once at build time, deterministic.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

export const ATLAS_W = 1024, ATLAS_H = 1024;
// cells in pixels [x, y, w, h] (y down from the top of the canvas)
export const CELLS = {
  border: [0, 0, 512, 64], dots: [0, 64, 512, 64], rosette: [512, 0, 256, 256], quilt: [768, 0, 256, 256],
  durrie: [0, 128, 256, 128], bolster: [256, 128, 128, 128], sheet: [384, 128, 128, 128],
  tile: [0, 256, 128, 128], thatch: [128, 256, 256, 256], cradle: [384, 256, 256, 128], rope: [384, 384, 128, 128],
  leaf: [512, 256, 64, 128], broad: [576, 256, 64, 64], feather: [576, 320, 64, 128], smoke: [640, 256, 128, 128],
  white: [640, 384, 64, 64], lotusPad: [704, 384, 64, 64], petal: [768, 256, 64, 64], straw: [128, 256, 256, 256],
  // Braj folk wall painting (geru, lime, indigo, leaf green, turmeric on transparent): peacock, cow and calf, lotus
  // kalash, kalpavriksha; little feet for thresholds, a rice-paste alpana border for floors, a threshold rangoli,
  // grain drying on a jute mat, a banana leaf, a niche back (soot-darkened lime)
  artPeacock: [0, 512, 256, 256], artCow: [256, 512, 256, 256], artLotus: [512, 512, 256, 256], artTree: [768, 512, 256, 256],
  feet: [0, 768, 128, 128], alpana: [128, 768, 512, 64], rangoli: [640, 768, 256, 256], grain: [128, 832, 128, 128],
  banana: [256, 832, 96, 192], niche: [352, 832, 64, 96], gourd: [416, 832, 64, 64], chilli: [480, 832, 64, 64],
  lash: [896, 768, 64, 64],
};

/** uv rectangle of a cell: [u0, v0, u1, v1] (three.js flipY: v up). Inset half a texel so mips do not bleed much. */
export function cellUV(name, inset = 1.5) {
  const [x, y, w, h] = CELLS[name];
  return [(x + inset) / ATLAS_W, 1 - (y + h - inset) / ATLAS_H, (x + w - inset) / ATLAS_W, 1 - (y + inset) / ATLAS_H];
}
/** Map local (s, t) in 0..1 of a cell to atlas uv. */
export function cellAt(name, s, t) {
  const r = cellUV(name);
  return [r[0] + (r[2] - r[0]) * s, r[1] + (r[3] - r[1]) * t];
}

export function makeGokulAtlas() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = ATLAS_W; cv.height = ATLAS_H;
  const g = cv.getContext('2d');
  const rnd = mulberry32(81223);
  g.clearRect(0, 0, ATLAS_W, ATLAS_H);
  const clip = (name, fn) => { const [x, y, w, h] = CELLS[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const LIME = '#fbf7ec', GERU = '#9b4527';

  // --- mandana border: lime on transparent (borders round doors / on the plinth): chevrons, dots and lotus buds
  clip('border', (w, h) => {
    g.strokeStyle = LIME; g.fillStyle = LIME; g.lineCap = 'round';
    g.lineWidth = 3; g.beginPath(); g.moveTo(0, 8); g.lineTo(w, 8); g.moveTo(0, h - 8); g.lineTo(w, h - 8); g.stroke();
    for (let x = 0; x < w; x += 32) {
      g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, h - 12); g.lineTo(x + 16, 16); g.lineTo(x + 32, h - 12); g.stroke();
      g.beginPath(); g.arc(x + 16, h - 20, 3.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(x + 16, 24); g.quadraticCurveTo(x + 22, 33, x + 16, 42); g.quadraticCurveTo(x + 10, 33, x + 16, 24); g.fill();
      g.beginPath(); g.arc(x, 22, 2.2, 0, Math.PI * 2); g.fill();
    }
  });
  // --- dotted rows (lime dots and short dashes, hand spaced)
  clip('dots', (w, h) => {
    g.fillStyle = LIME;
    for (let row = 0; row < 3; row++) for (let x = 6; x < w; x += 12) { g.beginPath(); g.arc(x + (row % 2) * 6 + (rnd() - 0.5) * 1.5, 14 + row * 18 + (rnd() - 0.5) * 1.2, 2.6 + rnd() * 0.6, 0, Math.PI * 2); g.fill(); }
  });
  // --- courtyard mandana: concentric lotus (8 + 16 petals), rings of dots, chevron border; white lime with geru infill
  clip('rosette', (w, h) => {
    const cx = w / 2, cy = h / 2;
    g.lineCap = 'round';
    const petal = (r0, r1, n, wd, fill, phase = 0) => {
      for (let i = 0; i < n; i++) {
        const a = phase + (i / n) * Math.PI * 2;
        g.save(); g.translate(cx, cy); g.rotate(a);
        g.beginPath(); g.moveTo(r0, 0); g.quadraticCurveTo((r0 + r1) / 2, wd, r1, 0); g.quadraticCurveTo((r0 + r1) / 2, -wd, r0, 0);
        if (fill) { g.fillStyle = fill; g.fill(); }
        g.strokeStyle = LIME; g.lineWidth = 3; g.stroke();
        g.restore();
      }
    };
    g.fillStyle = 'rgba(155,69,39,0.0)';
    g.strokeStyle = LIME; g.lineWidth = 3.5;
    g.beginPath(); g.arc(cx, cy, 124, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(cx, cy, 112, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; g.fillStyle = LIME; g.beginPath(); g.arc(cx + Math.cos(a) * 118, cy + Math.sin(a) * 118, 2.8, 0, Math.PI * 2); g.fill(); }
    petal(66, 108, 16, 14, null, Math.PI / 16);
    petal(36, 84, 8, 20, 'rgba(251,247,236,0.9)');
    petal(36, 74, 8, 10, GERU);
    g.fillStyle = LIME; g.beginPath(); g.arc(cx, cy, 30, 0, Math.PI * 2); g.fill();
    g.fillStyle = GERU; g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillStyle = LIME; g.beginPath(); g.arc(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, 3, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
  });
  // --- patchwork godri quilt: soft faded cotton squares with running stitches
  clip('quilt', (w, h) => {
    const pal = ['#c9503d', '#e8b04a', '#3f6fa6', '#e9e1cf', '#5d8a54', '#b45c8e', '#d9824a', '#2f5d7a'];
    const n = 6, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = pal[Math.floor(rnd() * pal.length)]; g.fillRect(i * s, j * s, s, s);
      if (rnd() < 0.4) { g.fillStyle = pal[Math.floor(rnd() * pal.length)]; g.fillRect(i * s + s * 0.25, j * s + s * 0.25, s * 0.5, s * 0.5); }
    }
    g.strokeStyle = 'rgba(255,250,235,0.75)'; g.lineWidth = 1.4; g.setLineDash([5, 4]);
    for (let k = 4; k < w; k += 9) { g.beginPath(); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); }
    g.setLineDash([]);
    g.fillStyle = 'rgba(0,0,0,0.06)'; for (let k = 0; k < 900; k++) g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
  });
  // --- durrie: indigo / madder stripes with a small lozenge band
  clip('durrie', (w, h) => {
    const bands = ['#2e4f7d', '#e9dfc8', '#a8402e', '#e9dfc8', '#2e4f7d', '#d8a43c', '#2e4f7d'];
    const bh = h / bands.length;
    bands.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * bh, w, bh + 1); });
    g.fillStyle = '#e9dfc8';
    for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + 8, h / 2 - 7); g.lineTo(x + 16, h / 2); g.lineTo(x + 8, h / 2 + 7); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,0.08)'; for (let y = 0; y < h; y += 2) g.fillRect(0, y, w, 1);
  });
  // --- bolster cloth: maroon with gold stripes
  clip('bolster', (w, h) => {
    g.fillStyle = '#7a2230'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d8aa4a'; for (let y = 6; y < h; y += 22) g.fillRect(0, y, w, 4);
    g.fillStyle = 'rgba(255,220,160,0.35)'; for (let y = 14; y < h; y += 22) g.fillRect(0, y, w, 1.5);
  });
  // --- sheet: off-white handloom with a red border line
  clip('sheet', (w, h) => {
    g.fillStyle = '#f1ead9'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,90,60,0.07)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    g.fillStyle = '#b4352b'; g.fillRect(0, 6, w, 5); g.fillRect(0, h - 11, w, 5);
  });
  // --- country tile grain (fired clay: mottled, slightly sooty)
  clip('tile', (w, h) => {
    g.fillStyle = '#b8643f'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 1400; k++) { const v = rnd(); g.fillStyle = v < 0.5 ? `rgba(120,50,30,${0.05 + rnd() * 0.12})` : `rgba(235,170,120,${0.05 + rnd() * 0.12})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 4); }
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(40,25,20,0.25)'); gr.addColorStop(0.3, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,40,30,0.18)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  // --- thatch / straw: dense strands, golden grey, darker in the gaps
  clip('thatch', (w, h) => {
    g.fillStyle = '#7d6a48'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2600; k++) {
      const x = rnd() * w, y = rnd() * h, l = 14 + rnd() * 30, t = rnd();
      g.strokeStyle = t < 0.5 ? `rgba(${200 + rnd() * 30},${170 + rnd() * 25},${110 + rnd() * 30},0.8)` : `rgba(${120 + rnd() * 40},${100 + rnd() * 30},${70 + rnd() * 20},0.7)`;
      g.lineWidth = 0.8 + rnd() * 1.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y + l); g.stroke();
    }
  });
  // --- painted cradle panel: madder red with a green vine, lime dots and a yellow border
  clip('cradle', (w, h) => {
    g.fillStyle = '#a3322a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e2b13c'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
    g.strokeStyle = '#2f6b3f'; g.lineWidth = 4; g.beginPath();
    for (let x = 0; x <= w; x += 4) { const y = h / 2 + Math.sin(x / 18) * 22; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
    for (let x = 9; x < w; x += 18) {
      const y = h / 2 + Math.sin(x / 18) * 22;
      g.fillStyle = '#3f8a4c'; g.beginPath(); g.ellipse(x, y - 12, 4, 9, 0.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f2e7c9'; g.beginPath(); g.arc(x + 9, y + 14, 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e2b13c'; g.beginPath(); g.arc(x + 9, y + 14, 1.8, 0, Math.PI * 2); g.fill();
    }
  });
  // --- charpai rope weave
  clip('rope', (w, h) => {
    g.fillStyle = '#5c4630'; g.fillRect(0, 0, w, h);
    for (let k = -h; k < w; k += 8) {
      g.strokeStyle = '#d9c08a'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke();
      g.strokeStyle = '#c4a56c'; g.beginPath(); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke();
    }
  });
  // --- mango leaf (for torans): long, pointed, waxy, with a midrib
  clip('leaf', (w, h) => {
    const lg = g.createLinearGradient(0, 0, w, 0); lg.addColorStop(0, '#24511f'); lg.addColorStop(0.5, '#3f7a2c'); lg.addColorStop(1, '#2a5a22');
    g.fillStyle = lg; g.beginPath(); g.moveTo(w / 2, 4); g.bezierCurveTo(w * 0.98, h * 0.3, w * 0.86, h * 0.75, w / 2, h - 3); g.bezierCurveTo(w * 0.14, h * 0.75, w * 0.02, h * 0.3, w / 2, 4); g.fill();
    g.strokeStyle = 'rgba(200,220,140,0.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(w / 2, 6); g.lineTo(w / 2, h - 6); g.stroke();
  });
  // --- broad leaf (gourd / pumpkin / spinach rows in kitchen gardens)
  clip('broad', (w, h) => {
    g.fillStyle = '#3d7a2e'; g.beginPath();
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2, r = w * 0.44 * (0.82 + 0.18 * Math.cos(a * 5)); g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
    g.fill(); g.strokeStyle = 'rgba(190,220,140,0.5)'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * w * 0.38, h / 2 + Math.sin(a) * h * 0.38); g.stroke(); }
  });
  // --- lotus pad
  clip('lotusPad', (w, h) => {
    g.fillStyle = '#3b7a3a'; g.beginPath(); g.moveTo(w / 2, h / 2); g.arc(w / 2, h / 2, w * 0.46, 0.12, Math.PI * 2 - 0.12); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(170,210,120,0.45)'; g.lineWidth = 1;
    for (let i = 0; i < 12; i++) { const a = 0.2 + (i / 12) * (Math.PI * 2 - 0.4); g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * w * 0.44, h / 2 + Math.sin(a) * h * 0.44); g.stroke(); }
  });
  // --- lotus petal (pink, paler at the base)
  clip('petal', (w, h) => {
    const lg = g.createLinearGradient(0, h, 0, 0); lg.addColorStop(0, '#fbe9ef'); lg.addColorStop(0.6, '#f19ab8'); lg.addColorStop(1, '#d9558a');
    g.fillStyle = lg; g.beginPath(); g.moveTo(w / 2, h - 2); g.bezierCurveTo(w * 0.05, h * 0.6, w * 0.25, h * 0.1, w / 2, 2); g.bezierCurveTo(w * 0.75, h * 0.1, w * 0.95, h * 0.6, w / 2, h - 2); g.fill();
  });
  // --- peacock feather: eye at the tip, fine barbs
  clip('feather', (w, h) => {
    g.strokeStyle = '#7f8c3a'; g.lineWidth = 0.8;
    for (let y = 10; y < h; y += 2) { g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 - 14 - (y / h) * 6, y - 6); g.moveTo(w / 2, y); g.lineTo(w / 2 + 14 + (y / h) * 6, y - 6); g.stroke(); }
    const ey = 26;
    for (const [r, c] of [[20, '#2c7a5c'], [15, '#b8862f'], [11, '#1f8f7a'], [7, '#1b3f8f'], [4, '#0b1636']]) { g.fillStyle = c; g.beginPath(); g.ellipse(w / 2, ey, r * 0.8, r, 0, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#d9cfa0'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(w / 2, 40); g.lineTo(w / 2, h); g.stroke();
  });
  // --- smoke puff: soft noisy disc (alpha only matters)
  clip('smoke', (w, h) => {
    for (let k = 0; k < 60; k++) {
      const x = w / 2 + (rnd() - 0.5) * w * 0.45, y = h / 2 + (rnd() - 0.5) * h * 0.45, r = 12 + rnd() * 26;
      const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(235,232,226,0.16)'); rg.addColorStop(1, 'rgba(235,232,226,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });
  clip('white', (w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); });


  // ---- Braj folk painting: hand-drawn line quality (slightly wobbly strokes, uneven dots) --------------------------------
  const IND = '#24406e', LEAFG = '#3e7a3a', HALDI = '#e0a62a', OUT = '#7a2e1c';
  const wob = (k = 1.2) => (rnd() - 0.5) * k;
  const dotsAlong = (pts, r, col) => { g.fillStyle = col; for (const [x, y] of pts) { g.beginPath(); g.arc(x + wob(), y + wob(), r * (0.8 + rnd() * 0.4), 0, Math.PI * 2); g.fill(); } };
  const stroke = (col, wdt) => { g.strokeStyle = col; g.lineWidth = wdt; g.lineCap = 'round'; g.lineJoin = 'round'; };
  const frame = (w, h) => {   // a painted double border with dots: the wall panel the motif sits in
    stroke(GERU, 5); g.strokeRect(10 + wob(), 10 + wob(), w - 20, h - 20);
    stroke(LIME, 2.5); g.strokeRect(18, 18, w - 36, h - 36);
    const pts = []; for (let x = 26; x < w - 20; x += 11) { pts.push([x, 14], [x, h - 14]); } for (let y = 26; y < h - 20; y += 11) { pts.push([14, y], [w - 14, y]); }
    dotsAlong(pts, 2.2, LIME);
  };
  clip('artPeacock', (w, h) => {
    frame(w, h);
    const cx = 120, cy = 150;
    // the train: a fan of feathers with eyes
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.62 + i * 0.075), L = 92 + (i % 2) * 8;
      const ex = cx + Math.cos(a) * L * -1 + 30, ey = cy - Math.sin(a) * L * 0.85 + 10;
      stroke(LEAFG, 3); g.beginPath(); g.moveTo(cx + 18, cy + 6); g.quadraticCurveTo((cx + ex) / 2 + 6, (cy + ey) / 2 + 6, ex, ey); g.stroke();
      g.fillStyle = LEAFG; g.beginPath(); g.ellipse(ex, ey, 11, 14, a, 0, Math.PI * 2); g.fill();
      g.fillStyle = HALDI; g.beginPath(); g.ellipse(ex, ey, 7, 9, a, 0, Math.PI * 2); g.fill();
      g.fillStyle = IND; g.beginPath(); g.arc(ex, ey, 4, 0, Math.PI * 2); g.fill();
    }
    // body: an indigo teardrop, outlined in geru, lime dots on the wing
    g.fillStyle = IND; g.beginPath(); g.moveTo(cx + 70, cy - 52); g.bezierCurveTo(cx + 86, cy - 20, cx + 78, cy + 26, cx + 40, cy + 34);
    g.bezierCurveTo(cx + 6, cy + 36, cx + 6, cy + 4, cx + 36, cy - 4); g.bezierCurveTo(cx + 56, cy - 12, cx + 60, cy - 34, cx + 70, cy - 52); g.fill();
    stroke(OUT, 2.5); g.stroke();
    g.fillStyle = LEAFG; g.beginPath(); g.ellipse(cx + 40, cy + 14, 26, 14, -0.3, 0, Math.PI * 2); g.fill(); stroke(LIME, 1.5); g.stroke();
    dotsAlong([...Array(9)].map((_, i) => [cx + 22 + i * 5, cy + 12 + Math.sin(i) * 5]), 1.8, LIME);
    // head, crest, beak, eye
    g.fillStyle = IND; g.beginPath(); g.arc(cx + 72, cy - 58, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = HALDI; g.beginPath(); g.moveTo(cx + 80, cy - 60); g.lineTo(cx + 92, cy - 56); g.lineTo(cx + 80, cy - 53); g.fill();
    g.fillStyle = LIME; g.beginPath(); g.arc(cx + 74, cy - 60, 2.6, 0, Math.PI * 2); g.fill();
    stroke(IND, 1.6); for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(cx + 70, cy - 66); g.lineTo(cx + 66 + i * 6, cy - 82); g.stroke(); dotsAlong([[cx + 66 + i * 6, cy - 84]], 2.6, IND); }
    // legs and the ground line of little flowers
    stroke(OUT, 2.5); g.beginPath(); g.moveTo(cx + 40, cy + 34); g.lineTo(cx + 36, cy + 62); g.moveTo(cx + 52, cy + 32); g.lineTo(cx + 54, cy + 62); g.stroke();
    stroke(GERU, 3); g.beginPath(); g.moveTo(34, cy + 66); g.lineTo(w - 34, cy + 66); g.stroke();
    for (let x = 44; x < w - 30; x += 24) { g.fillStyle = HALDI; g.beginPath(); g.arc(x, cy + 78, 4.5, 0, Math.PI * 2); g.fill(); stroke(LEAFG, 2); g.beginPath(); g.moveTo(x, cy + 82); g.lineTo(x, cy + 66); g.stroke(); }
  });
  clip('artCow', (w, h) => {
    frame(w, h);
    const cow = (x, y, s, flip, body) => {
      g.save(); g.translate(x, y); g.scale(flip ? -s : s, s);
      g.fillStyle = body; stroke(OUT, 3 / s);
      g.beginPath(); g.moveTo(-50, -10); g.bezierCurveTo(-48, -30, 30, -34, 40, -22); g.lineTo(48, -34); g.bezierCurveTo(56, -40, 70, -34, 74, -22);
      g.lineTo(70, -12); g.bezierCurveTo(60, -10, 52, 0, 46, 8); g.bezierCurveTo(30, 16, -30, 16, -46, 8); g.closePath(); g.fill(); g.stroke();
      // hump, horns, ear, eye
      g.beginPath(); g.ellipse(36, -30, 10, 7, -0.3, 0, Math.PI * 2); g.fill(); g.stroke();
      stroke(OUT, 3 / s); g.beginPath(); g.moveTo(58, -38); g.quadraticCurveTo(54, -56, 64, -58); g.moveTo(64, -37); g.quadraticCurveTo(66, -54, 76, -52); g.stroke();
      g.fillStyle = OUT; g.beginPath(); g.arc(66, -28, 2.6, 0, Math.PI * 2); g.fill();
      // legs, tail, hooves
      stroke(OUT, 4 / s); g.beginPath();
      for (const lx of [-38, -26, 26, 38]) { g.moveTo(lx, 10); g.lineTo(lx + (lx > 0 ? 2 : -2), 44); }
      g.moveTo(-50, -8); g.quadraticCurveTo(-62, 10, -58, 30); g.stroke();
      // painted body: lime dots and a geru saddle cloth with a bell at the neck
      g.fillStyle = GERU; g.beginPath(); g.moveTo(-18, -24); g.lineTo(18, -26); g.lineTo(14, 4); g.lineTo(-16, 6); g.closePath(); g.fill();
      dotsAlong([...Array(7)].map((_, i) => [-14 + i * 5, -20 + (i % 2) * 18]), 1.8, LIME);
      g.fillStyle = HALDI; g.beginPath(); g.arc(52, 4, 4, 0, Math.PI * 2); g.fill();
      g.restore();
    };
    cow(118, 128, 1.15, false, '#f3ecdb');
    cow(102, 186, 0.62, true, '#e7c9a0');      // the calf, turned to nuzzle
    stroke(GERU, 3); g.beginPath(); g.moveTo(30, 216); g.lineTo(w - 30, 216); g.stroke();
    for (let x = 36; x < w - 26; x += 14) { g.fillStyle = LEAFG; g.beginPath(); g.moveTo(x, 216); g.lineTo(x + 5, 204); g.lineTo(x + 10, 216); g.fill(); }
  });
  clip('artLotus', (w, h) => {
    frame(w, h);
    const cx = w / 2;
    // kalash with a lotus spray
    g.fillStyle = '#c98a3a'; stroke(OUT, 3);
    g.beginPath(); g.moveTo(cx - 26, 214); g.bezierCurveTo(cx - 62, 190, cx - 52, 150, cx - 20, 144); g.lineTo(cx + 20, 144); g.bezierCurveTo(cx + 52, 150, cx + 62, 190, cx + 26, 214); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = GERU; g.fillRect(cx - 24, 136, 48, 10); g.strokeRect(cx - 24, 136, 48, 10);
    dotsAlong([...Array(8)].map((_, i) => [cx - 28 + i * 8, 178 + Math.sin(i) * 3]), 2.2, LIME);
    stroke(LEAFG, 3.5);
    const stems = [[-70, 60], [-34, 40], [0, 30], [36, 42], [70, 64]];
    for (const [dx, ty] of stems) { g.beginPath(); g.moveTo(cx, 138); g.quadraticCurveTo(cx + dx * 0.4, 100, cx + dx, ty + 24); g.stroke(); }
    for (const [dx, ty] of stems) {
      const x = cx + dx, y = ty + 18;
      if (Math.abs(dx) > 50) { g.fillStyle = LEAFG; g.beginPath(); g.ellipse(x, y + 8, 22, 12, dx > 0 ? 0.4 : -0.4, 0, Math.PI * 2); g.fill(); stroke(LIME, 1.4); g.stroke(); continue; }
      for (let k = -2; k <= 2; k++) {
        g.save(); g.translate(x, y); g.rotate(k * 0.42);
        g.fillStyle = k === 0 ? '#e86a8a' : '#f4a3b8'; stroke(OUT, 1.8);
        g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(-10, -10, 0, -26); g.quadraticCurveTo(10, -10, 0, 6); g.fill(); g.stroke(); g.restore();
      }
    }
  });
  clip('artTree', (w, h) => {
    frame(w, h);
    const cx = w / 2;
    // kalpavriksha: a symmetric wish-tree of round leaves with two parrots
    g.fillStyle = '#7a4a2a'; g.beginPath(); g.moveTo(cx - 9, 222); g.lineTo(cx - 5, 92); g.lineTo(cx + 5, 92); g.lineTo(cx + 9, 222); g.fill();
    stroke('#7a4a2a', 5);
    for (const [y, L] of [[190, 70], [160, 80], [128, 74], [100, 56]]) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + s * L * 0.5, y - 10, cx + s * L, y - 26); g.stroke(); }
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI, r = 30 + rnd() * 72;
      const x = cx + Math.cos(a) * r * (rnd() < 0.5 ? 1 : -1), y = 128 - Math.sin(a) * r * 0.85 + 20;
      g.fillStyle = i % 5 === 0 ? HALDI : i % 3 ? LEAFG : '#5d9a48'; g.beginPath(); g.arc(x, y, 7 + rnd() * 3, 0, Math.PI * 2); g.fill();
      if (i % 4 === 0) dotsAlong([[x, y]], 1.6, LIME);
    }
    for (const s of [-1, 1]) {
      const x = cx + s * 40, y = 150;
      g.fillStyle = '#3f9a3a'; g.beginPath(); g.ellipse(x, y, 12, 8, s * 0.4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d23a2a'; g.beginPath(); g.moveTo(x + s * 11, y - 4); g.lineTo(x + s * 18, y); g.lineTo(x + s * 11, y + 2); g.fill();
      stroke('#3f9a3a', 3); g.beginPath(); g.moveTo(x - s * 10, y + 2); g.lineTo(x - s * 24, y + 16); g.stroke();
    }
    stroke(GERU, 3); g.beginPath(); g.moveTo(40, 224); g.lineTo(w - 40, 224); g.stroke();
  });
  clip('feet', (w, h) => {
    // two little feet in alta red outlined with rice-paste dots (Bal Gopal's footprints entering the house)
    const foot = (x, y, flip) => {
      g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
      g.fillStyle = '#c4302a'; g.beginPath(); g.ellipse(0, 10, 13, 26, 0.08, 0, Math.PI * 2); g.fill();
      for (const [tx, ty, r] of [[-7, -22, 5.2], [1, -25, 4.2], [8, -22, 3.6], [13, -17, 3.2], [16, -10, 2.8]]) { g.beginPath(); g.arc(tx, ty, r, 0, Math.PI * 2); g.fill(); }
      g.restore();
      dotsAlong([...Array(12)].map((_, i) => { const a = (i / 12) * Math.PI * 2; return [x + Math.cos(a) * 18, y + 6 + Math.sin(a) * 32]; }), 1.6, LIME);
    };
    foot(38, 66, true); foot(90, 62, false);
  });
  clip('alpana', (w, h) => {
    // rice-paste alpana: a running vine of loops, petals and dots between two lines
    stroke(LIME, 3); g.beginPath(); g.moveTo(0, 8); g.lineTo(w, 8 + wob()); g.moveTo(0, h - 8); g.lineTo(w, h - 8 + wob()); g.stroke();
    for (let x = 0; x < w; x += 32) {
      stroke(LIME, 2.6); g.beginPath(); g.arc(x + 16, h / 2, 10 + wob(), 0, Math.PI * 2); g.stroke();
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.fillStyle = LIME; g.beginPath(); g.ellipse(x + 16 + Math.cos(a) * 15, h / 2 + Math.sin(a) * 15, 2.4, 4.5, a, 0, Math.PI * 2); g.fill(); }
      dotsAlong([[x + 16, h / 2], [x, h / 2]], 2.4, LIME);
    }
  });
  clip('rangoli', (w, h) => {
    const cx = w / 2, cy = h / 2;
    const ring = (r, n, col, rr) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; g.fillStyle = col; g.beginPath(); g.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, rr, rr * 2.2, a + Math.PI / 2, 0, Math.PI * 2); g.fill(); } };
    g.fillStyle = 'rgba(251,247,236,0.95)'; g.beginPath(); g.arc(cx, cy, 118, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d9542a'; g.beginPath(); g.arc(cx, cy, 108, 0, Math.PI * 2); g.fill();
    ring(92, 16, HALDI, 9); ring(92, 16, LIME, 3);
    g.fillStyle = '#2f7a4a'; g.beginPath(); g.arc(cx, cy, 70, 0, Math.PI * 2); g.fill();
    ring(54, 8, '#f2e7c9', 12); ring(54, 8, '#c4302a', 5);
    g.fillStyle = HALDI; g.beginPath(); g.arc(cx, cy, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c4302a'; g.beginPath(); g.arc(cx, cy, 12, 0, Math.PI * 2); g.fill();
    dotsAlong([...Array(40)].map((_, i) => { const a = (i / 40) * Math.PI * 2; return [cx + Math.cos(a) * 113, cy + Math.sin(a) * 113]; }), 2.4, LIME);
  });
  clip('grain', (w, h) => {
    // wheat, grain by grain, close: tinted by the heap it lies on
    g.fillStyle = '#9a8a70'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2600; k++) {
      const x = rnd() * w, y = rnd() * h, a = rnd() * 3.14, t = k / 2600, b = 150 + t * 80 + rnd() * 25;
      g.fillStyle = `rgb(${b * 0.42},${b * 0.38},${b * 0.32})`; g.beginPath(); g.ellipse(x + 0.7, y + 0.8, 2.5, 1.2, a, 0, Math.PI * 2); g.fill();
      g.fillStyle = `rgb(${b},${b * 0.985},${b * 0.95})`; g.beginPath(); g.ellipse(x, y, 2.3, 1.1, a, 0, Math.PI * 2); g.fill();
    }
  });
  clip('banana', (w, h) => {
    // a long banana leaf, its edges torn by the wind into strips
    const lg = g.createLinearGradient(0, 0, w, 0); lg.addColorStop(0, '#3f7a2a'); lg.addColorStop(0.5, '#64a03a'); lg.addColorStop(1, '#4a8a30');
    g.fillStyle = lg; g.beginPath(); g.moveTo(w / 2, 2);
    g.bezierCurveTo(w * 0.98, h * 0.2, w * 0.98, h * 0.8, w / 2, h - 2); g.bezierCurveTo(w * 0.02, h * 0.8, w * 0.02, h * 0.2, w / 2, 2); g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let y = 20; y < h - 10; y += 9 + rnd() * 14) { const s = rnd() < 0.5 ? -1 : 1; g.fillRect(s < 0 ? 0 : w / 2 + 6 + rnd() * 10, y, w / 2 - 6, 1.4 + rnd()); }
    g.globalCompositeOperation = 'source-over';
    stroke('#cfe0a0', 2.2); g.beginPath(); g.moveTo(w / 2, 4); g.lineTo(w / 2, h - 4); g.stroke();
  });
  clip('niche', (w, h) => {
    const lg = g.createLinearGradient(0, h, 0, 0); lg.addColorStop(0, '#8a7a66'); lg.addColorStop(0.55, '#5a4a3c'); lg.addColorStop(1, '#2e241e');
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
  });
  clip('gourd', (w, h) => {
    g.fillStyle = '#6f9a3a'; g.beginPath(); g.ellipse(w / 2, h * 0.6, w * 0.3, h * 0.36, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(w / 2, h * 0.22, w * 0.14, h * 0.2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(220,240,170,0.5)'; for (let i = 0; i < 18; i++) g.fillRect(w * 0.3 + rnd() * w * 0.4, h * 0.3 + rnd() * h * 0.6, 2, 2);
  });
  clip('chilli', (w, h) => { g.fillStyle = '#b8231c'; g.beginPath(); g.moveTo(w / 2, 4); g.quadraticCurveTo(w * 0.8, h * 0.5, w / 2 + 2, h - 3); g.quadraticCurveTo(w * 0.3, h * 0.5, w / 2, 4); g.fill(); g.fillStyle = '#3f6a2a'; g.fillRect(w / 2 - 3, 0, 6, 8); });
  clip('lash', (w, h) => { stroke('#1a1410', 3); for (let i = 0; i < 7; i++) { const x = 8 + i * 8; g.beginPath(); g.moveTo(x, h * 0.7); g.quadraticCurveTo(x + 2, h * 0.4, x + 6 - i * 0.5, h * 0.2); g.stroke(); } });

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.name = 'gokul-atlas';
  return tex;
}
