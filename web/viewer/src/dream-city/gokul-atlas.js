// Dream Lake City — Gokul's one canvas atlas (1024 x 512): hand-painted mandana borders and the courtyard lotus
// mandana (white lime and geru), mango leaves for the torans, a patchwork godri quilt, a striped durrie, bolster and
// sheet cloth, a painted cradle panel, the charpai's rope weave, country-tile grain, straw for thatch and hay, a soft
// smoke puff, a peacock feather and a plain white cell for untextured faces. Drawn once at build time, deterministic.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

export const ATLAS_W = 1024, ATLAS_H = 512;
// cells in pixels [x, y, w, h] (y down from the top of the canvas)
export const CELLS = {
  border: [0, 0, 512, 64], dots: [0, 64, 512, 64], rosette: [512, 0, 256, 256], quilt: [768, 0, 256, 256],
  durrie: [0, 128, 256, 128], bolster: [256, 128, 128, 128], sheet: [384, 128, 128, 128],
  tile: [0, 256, 128, 128], thatch: [128, 256, 256, 256], cradle: [384, 256, 256, 128], rope: [384, 384, 128, 128],
  leaf: [512, 256, 64, 128], broad: [576, 256, 64, 64], feather: [576, 320, 64, 128], smoke: [640, 256, 128, 128],
  white: [640, 384, 64, 64], lotusPad: [704, 384, 64, 64], petal: [768, 256, 64, 64], straw: [128, 256, 256, 256],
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

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.name = 'gokul-atlas';
  return tex;
}
