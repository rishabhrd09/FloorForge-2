#!/usr/bin/env node
/**
 * Bungalow Lake City (Villa Lago) — 4K UHD Grand Diwali Festival Celebration Reel Studio
 *
 * Renders a breathtaking 9:16 vertical 4K UHD (2160x3840 @ 30 fps) pure Diwali vibes cinema reel
 * with Diwali Mode COMPLETELY ON and ZERO characters/avatars visible:
 *   - Pure serene festival architecture, clear terracotta pathways with outer-verge diyas & Rangolis
 *   - 11 safe-distance plazas of soaring golden Anar spark fountains & 3-arm multi-color spinning Chakris
 *   - Hammered antique brass Urlis, warm-amber antique-brass hanging lanterns, marigold torans & jhalaar curtains
 *   - Gerstner-bobbing floating lake lotus diyas, rising Akash Deep sky lanterns & 14 ballistic aerial fireworks
 *
 * Output:
 *   evidence/bungalow-lake-city/cinema-4k/4k-diwali-grand-festival-reel.mp4
 *
 * Usage:
 *   node scripts/render_diwali_reel_4k.mjs --keyframes-only
 *   node scripts/render_diwali_reel_4k.mjs --fps 30
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { dirname, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLE_DIR = resolve(ROOT, 'examples/gallery/bungalow-lake-city');
const SCENE_PATH = resolve(SAMPLE_DIR, 'scene.json');
const VIEWER_PATH = resolve(ROOT, 'web/viewer.js');
const AUDIO_DIR = resolve(SAMPLE_DIR, 'assets/audio');

const WIDTH = 2160;
const HEIGHT = 3840;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.exr': 'application/octet-stream',
  '.ktx2': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
};

const REEL_DEF = {
  id: '4k-diwali-grand-festival-reel',
  title: '32s 4K UHD Grand Diwali Festival Reel — Bungalow Lake City (Full Diwali Mode ON)',
  openingTitle: 'Shubh Deepavali',
  openingSubtitle: 'VILLA LAGO · BUNGALOW LAKE CITY',
  closingTitle: 'City of Lights',
  fastTransitions: true,
  audio: [
    { file: 'breeze.ogg', loop: true, start: 0, gain: 0.22, fadeIn: 0.8, fadeOut: 1.5 },
    { file: 'shore_lap.ogg', loop: true, start: 7.5, end: 25.0, gain: 0.26, fadeIn: 1.0, fadeOut: 1.2 },
    { file: 'fountain.ogg', loop: true, start: 12.0, end: 29.0, gain: 0.18, fadeIn: 0.9, fadeOut: 1.2 },
    { file: 'valley_bell.ogg', loop: false, start: 0.4, end: 7.0, gain: 0.28, fadeIn: 0.2, fadeOut: 1.5 },
    { file: 'valley_bell.ogg', loop: false, start: 26.8, end: 32.0, gain: 0.30, fadeIn: 0.3, fadeOut: 1.5 },
  ],
  shots: [
    {
      // 1 (4.2s): Villa Aurelia Pure Diwali Opening — Gliding down the spotless red-hex terracotta garden path
      // over glowing Rangolis, verge diyas, potted blooms, wooden jhoola swing, marigold toran & antique-brass lanterns!
      id: '01-villa-aurelia-diwali',
      dur: 4.2,
      grade: 'dusk',
      clock: 19.35,
      simOffset: 2.0,
      label: '',
      keyframeFracs: [0.35, 0.82],
      wps: [
        { f: 0.00, pos: [ 2.63, -15.6, 1.88], look: [ 2.63, -1.8, 1.82], fov: 56 },
        { f: 0.50, pos: [ 2.63, -11.4, 1.62], look: [ 2.63, -1.4, 1.65], fov: 55 },
        { f: 1.00, pos: [ 2.63,  -7.6, 1.48], look: [ 2.63, -0.8, 1.55], fov: 54 },
      ],
    },
    {
      // 2 (4.2s): Bellagio Promenade Anar & Chakri Spectacle — Pure festive sparks beside the ceremonial Rangoli,
      // looking across shimmering Lago Sereno, Rajpath Setu bridge, glowing Raj Niwas, sky lanterns & alpine fireworks!
      id: '02-bellagio-anars-chakris',
      dur: 4.2,
      grade: 'dusk',
      clock: 19.45,
      simOffset: 8.8, // Hits peak burn window for Bellagio plazaIdx=2!
      label: 'Anar & Chakri Promenade',
      keyframeFracs: [0.45],
      wps: [
        { f: 0.00, pos: [-36.4, -10.8, 1.82], look: [-36.8, -17.2, 1.25], fov: 58 },
        { f: 0.50, pos: [-35.6, -11.4, 1.68], look: [-36.8, -17.6, 1.20], fov: 56 },
        { f: 1.00, pos: [-34.8, -12.2, 1.58], look: [-37.0, -18.2, 1.18], fov: 55 },
      ],
    },
    {
      // 3 (4.0s): Venetian Travertine Bridge & River of Floating Lotus Diyas leading to glowing Raj Niwas Palace!
      id: '03-travertine-bridge-lake-diyas',
      dur: 4.0,
      grade: 'dusk',
      clock: 19.50,
      simOffset: 12.0,
      label: 'Lago Sereno · Floating Diyas',
      keyframeFracs: [0.45],
      wps: [
        { f: 0.00, pos: [ 21.0, -25.5, 4.10], look: [-18.0, -76.0, 3.40], fov: 60 },
        { f: 0.50, pos: [ 17.5, -39.5, 3.15], look: [-34.0, -88.0, 3.20], fov: 58 },
        { f: 1.00, pos: [ 12.5, -53.5, 2.55], look: [-45.0, -95.0, 3.60], fov: 56 },
      ],
    },
    {
      // 4 (4.2s): Inside Raj Niwas Marble Courtyard — Gliding symmetrically through the East Torana Arch
      // toward the luminous Lotus Reflecting Pool, Pietra Dura courtyard, brass Urlis, Deepstambhs & palace chhatris!
      id: '04-raj-niwas-royal-courtyard',
      dur: 4.2,
      grade: 'dusk',
      clock: 19.55,
      simOffset: 15.0,
      label: 'Raj Niwas Mahal',
      keyframeFracs: [0.40, 0.85],
      wps: [
        { f: 0.00, pos: [-31.2, -96.4, 2.35], look: [-44.5, -96.0, 2.05], fov: 60 },
        { f: 0.50, pos: [-34.6, -96.0, 2.08], look: [-46.0, -96.0, 1.88], fov: 58 },
        { f: 1.00, pos: [-38.0, -95.8, 1.92], look: [-47.8, -96.0, 1.78], fov: 56 },
      ],
    },
    {
      // 5 (4.0s): Expanded Raj Niwas West Mughal Charbagh — Octagonal Lotus Fountain, Hanging Brass Lanterns,
      // Diya (Mauve Designer Saree) & Vikram (Sand Kurta-Pyjama) + Charbagh Anar & Chakri sparks!
      id: '05-raj-niwas-charbagh',
      dur: 4.0,
      grade: 'dusk',
      clock: 19.55,
      simOffset: 15.5, // Hits full peak burn window for raj-charbagh plazaIdx=5!
      label: 'Mughal Charbagh',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [-78.8, -92.5, 2.85], look: [-67.5, -99.5, 2.05], fov: 60 },
        { f: 0.50, pos: [-74.6, -89.8, 2.45], look: [-67.2, -101.8, 1.85], fov: 58 },
        { f: 1.00, pos: [-70.2, -88.2, 2.25], look: [-66.5, -103.6, 1.80], fov: 58 },
      ],
    },
    {
      // 6 (3.8s): Flagship Villa Cristallo Pebble-Cove Resort — Marigold L-verandah, antique-brass hanging lanterns,
      // Brass Urlis, Tara (Sage Designer Lehenga) & Kabir (Crisp White Shirt + Trousers) on front garden patio!
      id: '06-villa-cristallo-cove',
      dur: 3.8,
      grade: 'dusk',
      clock: 19.45,
      simOffset: 24.0, // Hits peak burn for cristallo-cove plazaIdx=7!
      label: 'Villa Cristallo Cove',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [126.2, -33.2, 2.85], look: [141.5, -25.6, 1.85], fov: 60 },
        { f: 0.50, pos: [129.8, -31.0, 2.25], look: [140.5, -26.2, 1.55], fov: 58 },
        { f: 1.00, pos: [133.0, -29.8, 1.85], look: [139.8, -26.8, 1.42], fov: 56 },
      ],
    },
    {
      // 7 (3.6s): Surya Mahal Golden Water Court — Sandstone Jharna, Makara-Lotus Fountain, Brass Urlis,
      // hanging brass lanterns, Priya (Midnight Indigo Saree) & Arjun (Slate-Sage Kurta-Pyjama) + Surya Anar & Chakri!
      id: '07-surya-mahal-court',
      dur: 3.6,
      grade: 'dusk',
      clock: 19.55,
      simOffset: 22.8, // Hits full peak burn window for surya-court plazaIdx=8!
      label: 'Surya Mahal',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [129.6, 17.8, 2.35], look: [142.5, 25.4, 2.25], fov: 60 },
        { f: 0.50, pos: [131.8, 19.2, 2.08], look: [141.5, 25.0, 2.05], fov: 58 },
        { f: 1.00, pos: [133.6, 21.0, 1.92], look: [140.5, 24.8, 1.88], fov: 56 },
      ],
    },
    {
      // 8 (4.0s): Grand Lago Sereno Diwali Finale — Majestic rising crane framing the entire illuminated
      // 3.5x Raj Niwas, Pietra Dura bridges, floating diyas, rising Akash Deep sky lanterns & multi-shell fireworks!
      id: '08-grand-diwali-finale',
      dur: 4.0,
      grade: 'dusk',
      clock: 19.65,
      simOffset: 31.2, // Hits peak spherical blooming bursts right over Raj Niwas & Monte Aurora!
      label: '',
      keyframeFracs: [0.35, 0.80],
      wps: [
        { f: 0.00, pos: [ -2.0, -44.0,  9.5], look: [-48.0, -112.0, 14.5], fov: 62 },
        { f: 0.50, pos: [ -6.5, -36.0, 17.5], look: [-48.0, -120.0, 19.5], fov: 62 },
        { f: 1.00, pos: [-12.0, -28.0, 26.5], look: [-48.0, -128.0, 24.0], fov: 60 },
      ],
    },
  ],
};

// Extra 4K close-up QA inspection shots (used in --keyframes-only to verify firecracker streaks, jhalaar lights, pools & fountains!)
const QA_CLOSEUPS = [
  {
    id: 'qa-01-villa-jhalaar-anar',
    pos: [2.4, -17.6, 1.85], look: [3.2, -3.2, 2.25], fov: 56, t: 2.8,
  },
  {
    id: 'qa-02-bellagio-anar-chakri',
    pos: [-34.6, -11.6, 1.65], look: [-36.6, -17.0, 1.15], fov: 52, t: 10.6,
  },
  {
    id: 'qa-03-raj-niwas-optical-pool',
    pos: [-36.5, -96.0, 2.35], look: [-47.2, -96.0, 1.15], fov: 54, t: 16.5,
  },
  {
    id: 'qa-04-raj-charbagh-fountain',
    pos: [-65.2, -90.6, 2.55], look: [-72.5, -96.0, 1.85], fov: 54, t: 17.2,
  },
  {
    id: 'qa-05-surya-jharna-lake-fountain',
    pos: [108.5, 1.5, 2.45], look: [124.5, 4.8, 1.35], fov: 58, t: 24.5,
  },
  {
    id: 'qa-06-surya-chevron-makara',
    pos: [158.0, 10.2, 2.65], look: [168.5, 21.8, 1.25], fov: 58, t: 25.2,
  },
];

// CLI args
const argv = process.argv.slice(2);
const args = {
  fps: 30,
  keyframesOnly: false,
  noTitles: false,
  software: false,
  outDir: resolve(ROOT, 'evidence/bungalow-lake-city/cinema-4k'),
};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--fps' && argv[i + 1]) args.fps = Math.max(10, Math.min(60, Number(argv[++i]) || 30));
  else if (a === '--keyframes-only') args.keyframesOnly = true;
  else if (a === '--no-titles') args.noTitles = true;
  else if (a === '--software') args.software = true;
  else if (a === '--out-dir' && argv[i + 1]) args.outDir = resolve(argv[++i]);
}
const FPS = args.fps;

// Resolve Playwright cleanly
const PW_CANDIDATES = [
  '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs',
  resolve(ROOT, 'web/viewer/node_modules/playwright/index.mjs'),
  'playwright',
];
let chromium = null;
for (const c of PW_CANDIDATES) {
  try {
    const m = await import(c);
    chromium = m.chromium || m.default?.chromium;
    if (chromium) break;
  } catch { /* try next */ }
}
if (!chromium) throw new Error('Playwright chromium not found');

function buildStudioHtml() {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:#08060a}
#c{position:fixed;inset:0;width:${WIDTH}px;height:${HEIGHT}px;display:block}
</style></head><body>
<canvas id="c"></canvas>
<script src="/viewer.js"></script>
<script>
const W = ${WIDTH}, H = ${HEIGHT}, FPS = ${FPS};
const SHOW_TITLES = ${!args.noTitles};
const comp = document.createElement('canvas');
comp.width = W; comp.height = H;
const ctx = comp.getContext('2d', { alpha: false });

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, u) { return a + (b - a) * u; }
function lerp3(a, b, u) { return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
function cr1(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function cr3(a, b, c, d, t) { return [cr1(a[0], b[0], c[0], d[0], t), cr1(a[1], b[1], c[1], d[1], t), cr1(a[2], b[2], c[2], d[2], t)]; }

function evalWaypoints(wps, f) {
  if (f <= wps[0].f) return wps[0];
  if (f >= wps[wps.length - 1].f) return wps[wps.length - 1];
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i], b = wps[i + 1];
    if (f >= a.f && f <= b.f) {
      const span = Math.max(1e-4, b.f - a.f);
      const raw = clamp((f - a.f) / span, 0, 1);
      if (wps.length >= 3) {
        const p0 = wps[Math.max(0, i - 1)], p3 = wps[Math.min(wps.length - 1, i + 2)];
        const u = (i === 0 || i === wps.length - 2) ? (raw * 0.55 + smooth(raw) * 0.45) : raw;
        return { pos: cr3(p0.pos, a.pos, b.pos, p3.pos, u), look: cr3(p0.look, a.look, b.look, p3.look, u), fov: cr1(p0.fov, a.fov, b.fov, p3.fov, u) };
      }
      const u = raw * 0.55 + smooth(raw) * 0.45;
      return { pos: lerp3(a.pos, b.pos, u), look: lerp3(a.look, b.look, u), fov: lerp(a.fov, b.fov, u) };
    }
  }
  return wps[wps.length - 1];
}

const vigGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.38, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.58);
vigGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
vigGrad.addColorStop(0.78, 'rgba(10,7,5,0.06)');
vigGrad.addColorStop(1.0, 'rgba(8,5,4,0.28)');

function drawTitles(shot, shotIdx, totalShots, localT, globalT, totalDur, reelDef) {
  // Subtle warm gold corner brackets & editorial timeline bar
  ctx.save();
  const padX = Math.round(W * 0.052), padY = Math.round(H * 0.042), tick = Math.round(W * 0.026);
  const frameAlpha = 0.34 * clamp(globalT / 0.85, 0, 1) * clamp((totalDur - globalT) / 0.85, 0, 1);
  if (frameAlpha > 0.01) {
    ctx.strokeStyle = \`rgba(244,202,126,\${frameAlpha.toFixed(3)})\`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [[padX, padY, 1, 1], [W - padX, padY, -1, 1], [padX, H - padY, 1, -1], [W - padX, H - padY, -1, -1]]) {
      ctx.moveTo(cx, cy + dy * tick); ctx.lineTo(cx, cy); ctx.lineTo(cx + dx * tick, cy);
    }
    ctx.stroke();
    const barW = W - padX * 2, barY = H - Math.round(padY * 0.62);
    ctx.fillStyle = \`rgba(255,255,255,\${(frameAlpha * 0.24).toFixed(3)})\`;
    ctx.fillRect(padX, barY, barW, 3);
    ctx.fillStyle = \`rgba(244,202,126,\${(frameAlpha * 1.65).toFixed(3)})\`;
    ctx.fillRect(padX, barY, Math.round(barW * clamp(globalT / totalDur, 0, 1)), 3);
  }
  ctx.restore();
  if (!SHOW_TITLES) return;

  if (reelDef.openingTitle && globalT < 3.4) {
    const inA = clamp((globalT - 0.18) / 0.65, 0, 1);
    const outA = clamp((3.3 - globalT) / 0.65, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      const scrim = ctx.createLinearGradient(0, 0, 0, H * 0.24);
      scrim.addColorStop(0.0, \`rgba(12,8,6,\${(a * 0.42).toFixed(3)})\`);
      scrim.addColorStop(1.0, 'rgba(12,8,6,0)');
      ctx.fillStyle = scrim; ctx.fillRect(0, 0, W, Math.round(H * 0.24));
      ctx.globalAlpha = a * 0.96;
      const fs = Math.round(W * 0.052);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Georgia", serif\`;
      ctx.fillStyle = '#fff6e4';
      ctx.shadowColor = 'rgba(0,0,0,0.68)'; ctx.shadowBlur = 32; ctx.shadowOffsetY = 4;
      ctx.textAlign = 'center';
      const yMid = Math.round(H * 0.142) + (1 - ease) * 24;
      ctx.fillText(reelDef.openingTitle.toUpperCase().split('').join('\u200A\u200A'), W * 0.5, yMid);
      if (reelDef.openingSubtitle) {
        ctx.font = \`400 \${Math.round(W * 0.018)}px "Helvetica Neue", "Arial", sans-serif\`;
        ctx.fillStyle = '#f2cc84';
        ctx.fillText(reelDef.openingSubtitle, W * 0.5, yMid + Math.round(fs * 0.78));
      }
      ctx.restore();
    }
  }
  if (shot.label && globalT >= 3.3 && globalT < totalDur - 2.6) {
    const showDur = Math.min(shot.dur - 0.5, 2.4);
    const inA = clamp((localT - 0.24) / 0.42, 0, 1);
    const outA = clamp((showDur - localT) / 0.48, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      ctx.globalAlpha = a * 0.95;
      const fs = Math.round(W * 0.035);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Georgia", serif\`;
      ctx.fillStyle = '#fdf4e2';
      ctx.shadowColor = 'rgba(0,0,0,0.72)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 3;
      ctx.textAlign = 'center';
      const yPos = Math.round(H * 0.115) + (1 - ease) * 16;
      ctx.fillText(shot.label.toUpperCase().split('').join('\u200A\u200A'), W * 0.5, yPos);
      ctx.restore();
    }
  }
  if (reelDef.closingTitle && globalT > totalDur - 2.6) {
    const tRem = totalDur - globalT;
    const inA = clamp((2.5 - tRem) / 0.65, 0, 1);
    const outA = clamp((tRem - 0.18) / 0.55, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      ctx.globalAlpha = a * 0.96;
      const fs = Math.round(W * 0.048);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Georgia", serif\`;
      ctx.fillStyle = '#fff5e0';
      ctx.shadowColor = 'rgba(0,0,0,0.68)'; ctx.shadowBlur = 32;
      ctx.textAlign = 'center';
      ctx.fillText(reelDef.closingTitle.toUpperCase().split('').join('\u200A\u200A'), W * 0.5, Math.round(H * 0.140) + (1 - ease) * 18);
      ctx.restore();
    }
  }
}

let v = null, lc = null, activeReel = null, curShotIdx = -1;

window.initStudio = async () => {
  const sceneData = await fetch('/scene.json').then((r) => r.json());
  v = window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'ultra' });
  v.autoQuality = false;
  v.frameInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  v.setScene(sceneData);
  v.paused = true;
  v.resize();

  v.setMode('walk');
  v.hud?.setLocked?.(true);
  v.hud?.show?.(false);
  if (v.hud?.el) v.hud.el.style.display = 'none';

  lc = v.lakeCity;
  if (lc?.uiRoot) lc.uiRoot.style.display = 'none';
  if (lc?.toolbar) lc.toolbar.style.display = 'none';
  lc?.exitAllInteractive?.();
  lc?.setVisible?.(true);

  const packRes = lc?.assetPackReady ? await lc.assetPackReady : { mode: 'offline-procedural', loaded: {} };
  // Turn Diwali Mode COMPLETELY ON with ALL modular festival decor & crackers active — ZERO characters/avatars!
  lc?.setPhotorealCinemaMode?.(false);
  lc?.setResidentsVisible?.(false);
  lc?.setWinterSnowCityMode?.(false, { instant: true, withChristmas: false });
  lc?.setWinterSnowfall?.(false);
  lc?.setLakeFrozen?.('all', false, { instant: true });
  lc?.setSantoriniPaverMode?.('red');

  lc?.setDiwaliMode?.(true, { applyTwilight: true, instant: true });
  lc?.setDiwaliScope?.('grand');
  lc?.setDiwaliOption?.('crowdDensity', 'solo'); // Pure Diwali vibes: ZERO Diwali avatars!
  lc?.setDiwaliOption?.('crackerIntensity', 'grand');
  for (const k of ['diyas', 'lakeDiyas', 'decor', 'anars', 'chakris', 'fireworks', 'lanterns']) {
    lc?.setDiwaliOption?.(k, true);
  }
  v.setGrade('dusk');
  if (lc) {
    lc.timeOfDay = 19.45;
    lc.sharedUniforms.uClockHour.value = 19.45;
    lc.rainTarget = 0; lc.rainLevel = 0;
    lc.updateLighting('dusk', { refreshShadow: true });
    for (const a of (lc.avatars || [lc.avatar])) {
      if (a?.group) a.group.visible = false;
    }
    if (lc.diwaliAvatars?.group) lc.diwaliAvatars.group.visible = false;
  }
  if (v.aoPass?.setQualityMode) v.aoPass.setQualityMode('High');
  v.renderer.shadowMap.autoUpdate = false;
  v.renderer.shadowMap.needsUpdate = true;

  const g = v.gl;
  const ext = g?.getExtension?.('WEBGL_debug_renderer_info');
  return {
    renderer: ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'webgl',
    canvasW: v.canvas.width,
    canvasH: v.canvas.height,
    diwaliState: lc?.getDiwaliState?.(),
    diwaliStats: lc?.diwali?.stats,
    sculptedAvatars: lc?.diwaliAvatars?.getActiveCount?.(),
    handLanternsVisible: {
      npc: Boolean(lc?.life?.group?.getObjectByName('vlc-life-hand-lanterns')?.visible),
      player: Boolean(lc?._handLantern?.visible),
    },
    assets: packRes,
  };
};

window.loadReel = (reelDef) => {
  activeReel = reelDef;
  curShotIdx = -1;
  return { totalDur: reelDef.shots.reduce((a, x) => a + x.dur, 0), shotCount: reelDef.shots.length };
};

window.renderCustomStill = async ({ pos, look, fov = 50, t = 3.0, clock = 19.45 }) => {
  v.setGrade('dusk');
  lc.timeOfDay = clock;
  lc.sharedUniforms.uClockHour.value = clock;
  v.camera.fov = fov;
  v.camera.updateProjectionMatrix();
  v.camera.position.set(pos[0], pos[2], -pos[1]);
  v.camera.up.set(0, 1, 0);
  v.camera.lookAt(look[0], look[2], -look[1]);
  if (lc.avatar?.group) lc.avatar.group.visible = false;
  v.time = t;
  lc.syncForCapture(t);
  v.indoor = 0;
  v.metered = null;
  v.updateProbe();
  if (v.env.probe?.statsReady) await v.env.probe.statsReady;
  v.adapt(3.0);
  v.updateLights(true);
  v.renderer.shadowMap.needsUpdate = true;
  v.composer.render(1 / FPS);
  ctx.drawImage(v.canvas, 0, 0, W, H);
  const url = comp.toDataURL('image/png');
  return url.slice(url.indexOf(',') + 1);
};

window.renderReelFrame = async (globalT, { format = 'jpeg', quality = 0.94, forceSettle = false } = {}) => {
  const shots = activeReel.shots;
  let acc = 0, shotIdx = shots.length - 1, localT = 0;
  for (let i = 0; i < shots.length; i++) {
    if (globalT < acc + shots[i].dur || i === shots.length - 1) {
      shotIdx = i; localT = clamp(globalT - acc, 0, shots[i].dur); break;
    }
    acc += shots[i].dur;
  }
  const shot = shots[shotIdx];
  const shotChanged = shotIdx !== curShotIdx;
  curShotIdx = shotIdx;
  const localF = shot.dur > 0 ? localT / shot.dur : 0;
  const dt = 1 / FPS;
  const simT = (shot.simOffset ?? 0) + localT;

  if (v.gradeName !== (shot.grade || 'dusk')) v.setGrade(shot.grade || 'dusk');
  const hr = shot.clock ?? 19.45;
  lc.timeOfDay = hr;
  lc.sharedUniforms.uClockHour.value = hr;
  lc.rainTarget = 0; lc.rainLevel = 0;

  const st = evalWaypoints(shot.wps, localF);
  v.camera.fov = st.fov;
  v.camera.updateProjectionMatrix();
  v.camera.position.set(st.pos[0], st.pos[2], -st.pos[1]);
  v.camera.up.set(0, 1, 0);
  v.camera.lookAt(st.look[0], st.look[2], -st.look[1]);
  if (v.walker) v.walker.position.set(st.pos[0], Math.max(-0.6, st.pos[2] - 1.56), -st.pos[1]);
  for (const a of (lc.avatars || [lc.avatar])) {
    if (a?.group) a.group.visible = false;
  }

  v.time = simT;
  if (v.canvas.width !== W || v.canvas.height !== H) v.resize();
  // Pure Diwali vibes: keep ALL characters, residents & avatars strictly hidden!
  lc.syncForCapture(simT);
  lc.diwaliAvatars?.update?.(dt, simT, {
    diwaliEnabled: true, diwaliScope: 'grand', crowdDensity: 'solo',
    cinematicPure: false, residentsVisible: false, playerPos: null, anarsEnabled: true,
  });
  if (lc.diwaliAvatars?.group) lc.diwaliAvatars.group.visible = false;

  if (shotChanged || forceSettle) {
    v.indoor = 0;
    v.metered = null;
    v.updateProbe();
    if (v.env.probe?.statsReady) await v.env.probe.statsReady;
    v.adapt(3.0);
    v.updateLights(true);
    v.renderer.shadowMap.needsUpdate = true;
  } else {
    v.adapt(dt);
    v.updateProbe();
    v.updateLights(false);
    if (Math.round(globalT * FPS) % 15 === 0) v.renderer.shadowMap.needsUpdate = true;
  }

  v.composer.render(dt);

  ctx.save();
  ctx.filter = 'contrast(1.06) saturate(1.12) brightness(1.04)';
  ctx.drawImage(v.canvas, 0, 0, W, H);
  ctx.restore();

  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, W, H);

  const totalDur = shots.reduce((a, x) => a + x.dur, 0);
  drawTitles(shot, shotIdx, shots.length, localT, globalT, totalDur, activeReel);

  // Warm gold-ember editorial cut fades
  const cutFade = 0.22;
  let fade = 0;
  if (shotIdx > 0 && localT < cutFade) fade = Math.max(fade, 1 - localT / cutFade);
  if (shotIdx < shots.length - 1 && shot.dur - localT < cutFade) fade = Math.max(fade, 1 - (shot.dur - localT) / cutFade);
  if (shotIdx === 0 && localT < 0.42) fade = Math.max(fade, 1 - localT / 0.42);
  if (shotIdx === shots.length - 1 && shot.dur - localT < 0.65) fade = Math.max(fade, 1 - (shot.dur - localT) / 0.65);

  if (fade > 0.005) {
    const fEase = fade * fade * (3 - 2 * fade);
    const isInternal = (shotIdx > 0 && localT < cutFade) || (shotIdx < shots.length - 1 && shot.dur - localT < cutFade);
    if (isInternal) {
      const bloom = Math.sin(fEase * Math.PI) * 0.24;
      if (bloom > 0.005) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = \`rgba(255,194,104,\${bloom.toFixed(3)})\`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      ctx.fillStyle = \`rgba(12,8,6,\${(fEase * 0.62).toFixed(3)})\`;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = \`rgba(8,6,5,\${Math.min(1, fEase).toFixed(3)})\`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const url = format === 'png' ? comp.toDataURL(mime) : comp.toDataURL(mime, quality);
  return url.slice(url.indexOf(',') + 1);
};
</script></body></html>`;
}

function buildFfmpegArgs(reelDef, totalDur, outVideo) {
  const ffArgs = ['-y', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(FPS), '-i', '-'];
  const filterParts = [];
  const mixLabels = [];
  let inputIdx = 1;

  for (const st of reelDef.audio || []) {
    const fp = resolve(AUDIO_DIR, st.file);
    if (!existsSync(fp)) continue;
    if (st.loop) ffArgs.push('-stream_loop', '-1');
    ffArgs.push('-i', fp);
    const dur = Math.max(0.2, (st.end ?? totalDur) - (st.start ?? 0));
    const delayMs = Math.round((st.start ?? 0) * 1000);
    const fadeIn = st.fadeIn ?? 0.35;
    const fadeOut = st.fadeOut ?? 0.8;
    const fadeOutStart = Math.max(0, dur - fadeOut);
    const lbl = `a${inputIdx}`;
    filterParts.push(
      `[${inputIdx}:a]atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS,` +
      `afade=t=in:st=0:d=${fadeIn.toFixed(2)},` +
      `afade=t=out:st=${fadeOutStart.toFixed(2)}:d=${fadeOut.toFixed(2)},` +
      `volume=${(st.gain ?? 0.25).toFixed(3)},` +
      `adelay=${delayMs}|${delayMs},` +
      `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[${lbl}]`,
    );
    mixLabels.push(`[${lbl}]`);
    inputIdx++;
  }

  // Synthesize gentle authentic Diwali sparkler/Anar crackle & distant soft festive firework resonance bed!
  filterParts.push(
    `anoisesrc=d=${totalDur.toFixed(2)}:c=pink:r=48000,highpass=f=2400,lowpass=f=7600,` +
    `tremolo=f=11.5:d=0.65,volume=0.055,afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(0, totalDur - 1.5).toFixed(2)}:d=1.5,` +
    `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[acrackle]`,
  );
  mixLabels.push('[acrackle]');

  filterParts.push(
    `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:dropout_transition=0:normalize=0,` +
    `atrim=0:${totalDur.toFixed(3)},alimiter=limit=0.92[aout]`,
  );
  ffArgs.push('-filter_complex', filterParts.join(';'));
  ffArgs.push('-map', '0:v:0', '-map', '[aout]');
  ffArgs.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000');
  ffArgs.push(
    '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '5.2',
    '-preset', 'medium', '-crf', '18',
    '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-movflags', '+faststart', '-shortest', '-r', String(FPS),
    outVideo,
  );
  return ffArgs;
}

const studioHtml = buildStudioHtml();
const server = createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/studio.html') {
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    res.end(studioHtml);
    return;
  }
  if (urlPath === '/viewer.js') {
    res.writeHead(200, { 'Content-Type': MIME['.js'] });
    createReadStream(VIEWER_PATH).pipe(res);
    return;
  }
  if (urlPath === '/scene.json') {
    res.writeHead(200, { 'Content-Type': MIME['.json'] });
    createReadStream(SCENE_PATH).pipe(res);
    return;
  }
  if (urlPath.startsWith('/assets/')) {
    const rel = normalize(urlPath.slice(1)).replace(/^(\.\.(\/|\\|$))+/, '');
    const fp = resolve(SAMPLE_DIR, rel);
    if (fp.startsWith(SAMPLE_DIR) && existsSync(fp)) {
      res.writeHead(200, { 'Content-Type': MIME[extname(fp)] || 'application/octet-stream' });
      createReadStream(fp).pipe(res);
      return;
    }
  }
  res.writeHead(404);
  res.end('Not Found');
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({
  headless: true,
  args: args.software
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});

try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on('pageerror', (e) => { pageErrors.push(e.message); console.error('[PAGE ERROR]', e.message); });
  await page.goto(`${baseUrl}/studio.html`, { waitUntil: 'load', timeout: 300000 });
  const init = await page.evaluate(() => window.initStudio());
  console.log(`[DIWALI 4K STUDIO] GPU: ${init.renderer} · ${init.canvasW}x${init.canvasH} @ ${FPS} fps`);
  console.log(`[DIWALI LIVE CHECK] avatars=${init.sculptedAvatars} · plazas=${init.diwaliStats?.crackerPlazaCount} · pathCenterDiyas=${init.diwaliStats?.pathCenterDiyaCount} · handLanterns=${JSON.stringify(init.handLanternsVisible)}`);
  if (pageErrors.length) throw new Error(`Page errors during init: ${pageErrors.join('; ')}`);

  const meta = await page.evaluate((r) => window.loadReel(r), REEL_DEF);
  const totalDur = meta.totalDur;
  const totalFrames = Math.round(totalDur * FPS);

  const ffmpegBin = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
  mkdirSync(args.outDir, { recursive: true });

  if (args.keyframesOnly) {
    const kfDir = resolve(args.outDir, 'keyframes', REEL_DEF.id);
    mkdirSync(kfDir, { recursive: true });
    let acc = 0;
    for (const sh of REEL_DEF.shots) {
      const fracs = Array.isArray(sh.keyframeFracs) && sh.keyframeFracs.length ? sh.keyframeFracs : [0.5];
      for (const frac of fracs) {
        const t = acc + sh.dur * frac;
        const b64 = await page.evaluate((gt) => window.renderReelFrame(gt, { format: 'png', forceSettle: true }), t);
        const fn = `${sh.id}-f${Math.round(frac * 100)}.png`;
        writeFileSync(resolve(kfDir, fn), Buffer.from(b64, 'base64'));
        console.log(`  [4K KF] ${fn} (t=${t.toFixed(1)}s)`);
      }
      acc += sh.dur;
    }
    for (const qa of QA_CLOSEUPS) {
      const b64 = await page.evaluate((q) => window.renderCustomStill(q), qa);
      writeFileSync(resolve(kfDir, `${qa.id}.png`), Buffer.from(b64, 'base64'));
      console.log(`  [4K QA] ${qa.id}.png`);
    }
  } else {
    const outVideo = resolve(args.outDir, `${REEL_DEF.id}.mp4`);
    console.log(`\n[4K RENDER] ${REEL_DEF.id} · ${totalDur.toFixed(1)}s (${totalFrames} frames @ ${WIDTH}x${HEIGHT}) -> ${outVideo}`);
    const ff = spawn(ffmpegBin, buildFfmpegArgs(REEL_DEF, totalDur, outVideo), { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = '';
    ff.stderr.on('data', (d) => { ffErr += d.toString(); });

    const t0 = Date.now();
    for (let f = 0; f < totalFrames; f++) {
      const gt = f / FPS;
      const b64 = await page.evaluate(
        ({ t, first }) => window.renderReelFrame(t, { format: 'jpeg', quality: 0.94, forceSettle: first }),
        { t: gt, first: f === 0 },
      );
      const buf = Buffer.from(b64, 'base64');
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
      if ((f + 1) % 120 === 0 || f === totalFrames - 1) {
        const el = (Date.now() - t0) / 1000;
        const rate = (f + 1) / Math.max(0.01, el);
        const eta = (totalFrames - f - 1) / Math.max(0.01, rate);
        console.log(`  [${REEL_DEF.id}] ${f + 1}/${totalFrames} (${Math.round(((f + 1) / totalFrames) * 100)}%) · ${rate.toFixed(1)} fps · ETA ${Math.round(eta)}s`);
      }
    }

    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code !== 0) throw new Error(`ffmpeg failed (${code}): ${ffErr.slice(-900)}`);
    const mb = (statSync(outVideo).size / 1048576).toFixed(2);
    console.log(`\n[DONE] 4K Diwali Reel -> ${outVideo} (${mb} MB, ${pageErrors.length} page errors)`);
  }
} finally {
  await browser.close();
  server.close();
}
