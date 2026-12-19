#!/usr/bin/env node
/**
 * Bungalow Lake City (Villa Aurelia) — Viral 60-Second 4K UHD Complete House Tour Reel (9:16 Vertical)
 *
 * Designed specifically for YouTube Shorts / Instagram Reels (2160x3840 @ 30 fps, H.264 High 5.2 CRF 17):
 *   - 78% Ground Floor & Ground Gardens focus (46.8s of 60.0s) covering EVERY single room & garden zone
 *   - 22% Upper Floor, Terrace Pavilion Lake-City Reveal & Grand Waterfront Pull-Back Finale (13.2s)
 *   - Signature viral mid-shot LIVE 3-theme transformation inside the Drawing Hall
 *     (Royal Jaisalmer & Sage -> Monsoon Blue -> Desert Rose, zero jump cut, zero shader compile!)
 *   - Showcases ALL new Tirumala-12 upgrades: redesigned bedrooms & arched cane wardrobes,
 *     re-themed Drawing / Office / Family Lounge, Jaisalmer gold honey-coloured rectangular stairs
 *     & turned teak/brass balustrades, all 10 newly upgraded royal lotus-fanlight windows,
 *     plus preserved Dining Hall, Modular Kitchen & Sacred Puja Room
 *   - Studio-mastered original luxury ambient felt-piano & harp soundtrack mixed with real lakeside foley
 *
 * Usage:
 *   node scripts/render_viral_house_tour_4k.mjs --keyframes-only
 *   node scripts/render_viral_house_tour_4k.mjs --fps 30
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
const SCORE_PATH = '/Users/rishabh/.gemini/antigravity/brain/ec8a278d-85ac-45ad-bc48-c32d8fe99575/scratch/house_tour_60s_score.wav';

const WIDTH = 2160;
const HEIGHT = 3840;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.exr': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.ktx2': 'image/ktx2',
};

// =========================================================================
// 60.0s VIRAL COMPLETE HOUSE TOUR (17 Chapters · 78% Ground Floor Focus!)
// Scene Z-up coords [x, y, z] -> Three.js (x, z, -y)
// =========================================================================
const REEL = {
  id: '4k-60s-viral-complete-house-tour',
  title: '60s 4K Viral Complete House Tour — Villa Aurelia (Ground Floor Focus, All Rooms, Live Theme Reveal & Lake City Terrace)',
  openingTitle: 'Villa Aurelia',
  openingSub: 'COMPLETE 4K HOUSE TOUR',
  closingTitle: 'Villa Aurelia',
  closingSub: 'BUNGALOW LAKE CITY',
  shots: [
    {
      // 01 (3.6s · 0.0–3.6s): SCROLL-STOPPING GOLDEN HOUR HOOK — clear west-to-center approach (100% clear of cypress trees!), blooming bougainvillea pergola, red pavers & royal facade!
      id: '01-facade-arrival-hook',
      dur: 3.6,
      grade: 'golden',
      clock: 15.38,
      exterior: true,
      label: '',
      keyframeFracs: [0.15, 0.55, 0.92],
      wps: [
        { f: 0.00, pos: [-9.2, -20.5, 4.10], look: [ 7.8,  2.2, 2.70], fov: 62 },
        { f: 0.50, pos: [-4.4, -17.0, 3.05], look: [ 7.6,  1.8, 2.55], fov: 61 },
        { f: 1.00, pos: [ 0.2, -13.8, 2.20], look: [ 7.4,  1.4, 2.35], fov: 60 },
      ],
    },
    {
      // 02 (3.0s · 3.6–6.6s): GROUND EXT — Jaisalmer Gold Entry Steps, Front Veranda Teak Ceiling, Lounge & Hanging Brass-Chain Jhoola Swing!
      id: '02-front-veranda-jhoola',
      dur: 3.0,
      grade: 'golden',
      clock: 15.42,
      exterior: true,
      label: 'Front Veranda',
      sublabel: 'GROUND FLOOR',
      keyframeFracs: [0.18, 0.82],
      wps: [
        { f: 0.00, pos: [ 2.55, -5.80, 1.55], look: [ 2.75,  1.20, 1.42], fov: 68 },
        { f: 0.52, pos: [ 2.60, -3.10, 1.56], look: [ 3.05,  1.65, 1.48], fov: 72 },
        { f: 1.00, pos: [ 2.68, -0.35, 1.58], look: [ 3.45,  2.35, 1.50], fov: 74 },
      ],
    },
    {
      // 03 (6.0s · 6.6–12.6s): VIRAL SIGNATURE MOMENT! Ground Floor Drawing Hall — LIVE 3-THEME TRANSFORMATION keeping entire sofa, rug, art & chandelier dead-center!
      id: '03-drawing-hall-live-themes',
      dur: 6.0,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      label: 'Drawing Hall',
      sublabel: 'LIVE INTERIOR THEMES',
      keyframeFracs: [0.15, 0.50, 0.85],
      themeCues: [
        { at: 0.00, theme: 'curated', badge: 'Theme 1 · Royal Jaisalmer & Sage' },
        { at: 2.20, theme: 'indigo',  badge: 'Theme 2 · Monsoon Blue' },
        { at: 4.10, theme: 'rose',    badge: 'Theme 3 · Desert Rose' },
      ],
      wps: [
        { f: 0.00, pos: [ 6.10,  1.30, 1.64], look: [ 9.15,  5.55, 1.32], fov: 76 },
        { f: 0.50, pos: [ 6.75,  1.50, 1.64], look: [ 9.20,  5.55, 1.32], fov: 76 },
        { f: 1.00, pos: [ 7.45,  1.72, 1.64], look: [ 9.25,  5.60, 1.34], fov: 76 },
      ],
    },
    {
      // 04 (3.0s · 12.6–15.6s): GROUND FLOOR — Royal Arched Lotus-Fanlight Windows from Inside Drawing Hall looking out onto the Sunlit Garden!
      id: '04-royal-lotus-windows',
      dur: 3.0,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Royal Windows',
      sublabel: 'LOTUS FANLIGHT & TEAK',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [ 7.55,  3.65, 1.63], look: [ 9.15,  0.12, 1.72], fov: 74 },
        { f: 0.50, pos: [ 8.45,  3.25, 1.63], look: [ 9.15,  0.12, 1.74], fov: 72 },
        { f: 1.00, pos: [ 9.35,  2.95, 1.63], look: [ 8.95,  0.12, 1.76], fov: 70 },
      ],
    },
    {
      // 05 (3.8s · 15.6–19.4s): GROUND FLOOR — Executive Home Office (Alpine Walnut & Cashmere + Newly Upgraded Full-Height East Lotus Window!)
      id: '05-executive-office',
      dur: 3.8,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Home Office',
      sublabel: 'ALPINE WALNUT & CASHMERE',
      keyframeFracs: [0.22, 0.80],
      wps: [
        { f: 0.00, pos: [14.70,  0.80, 1.62], look: [17.85,  2.70, 1.30], fov: 76 },
        { f: 0.50, pos: [15.35,  1.25, 1.62], look: [18.10,  2.85, 1.32], fov: 76 },
        { f: 1.00, pos: [15.95,  1.85, 1.62], look: [18.60,  2.65, 1.38], fov: 76 },
      ],
    },
    {
      // 06 (2.6s · 19.4–22.0s): GROUND FLOOR — Sacred Puja Room & Carved Teak Mandir Alcove (g-puja: x:[2.86,5.03], y:[4.66,6.93], mandir at x:[2.88,3.33])
      id: '06-sacred-puja-room',
      dur: 2.6,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Puja Room',
      sublabel: 'SACRED SANCTUARY',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [ 5.85,  5.70, 1.60], look: [ 3.05,  6.15, 1.38], fov: 76 },
        { f: 0.50, pos: [ 5.05,  5.75, 1.58], look: [ 3.05,  6.18, 1.36], fov: 76 },
        { f: 1.00, pos: [ 4.45,  5.80, 1.58], look: [ 3.05,  6.20, 1.36], fov: 76 },
      ],
    },
    {
      // 07 (3.2s · 22.0–25.2s): GROUND FLOOR — Family Dining Hall (8-Seater Teak Suite, Carved Crockery Cabinet & Sunlit Rear Courtyard!)
      id: '07-family-dining-hall',
      dur: 3.2,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Dining Hall',
      sublabel: 'GROUND FLOOR',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [12.05, 10.15, 1.60], look: [ 8.00, 12.60, 1.18], fov: 78 },
        { f: 0.50, pos: [11.05, 10.45, 1.60], look: [ 7.60, 13.10, 1.22], fov: 78 },
        { f: 1.00, pos: [ 9.85, 10.75, 1.60], look: [ 7.00, 13.70, 1.26], fov: 78 },
      ],
    },
    {
      // 08 (3.0s · 25.2–28.2s): GROUND FLOOR — Sunlit Modular Kitchen (Warm Teak Cabinets, Stone Counter & Side-Garden Window!)
      id: '08-modular-kitchen',
      dur: 3.0,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Modular Kitchen',
      sublabel: 'GROUND FLOOR',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [ 4.85, 11.45, 1.58], look: [ 2.15,  8.50, 1.32], fov: 80 },
        { f: 0.50, pos: [ 4.05, 11.35, 1.58], look: [ 1.95,  8.40, 1.32], fov: 80 },
        { f: 1.00, pos: [ 3.35, 11.25, 1.58], look: [ 1.80,  8.75, 1.32], fov: 80 },
      ],
    },
    {
      // 09 (4.8s · 28.2–33.0s): GROUND FLOOR — Redesigned Master Bedroom Suite (Sage: Curved Cane Bed, Triptych, Twin Upgraded East Lotus Windows -> 5-Door Cane Wardrobe!)
      id: '09-master-bedroom-suite',
      dur: 4.8,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Master Suite',
      sublabel: 'SAGE · GROUND FLOOR',
      keyframeFracs: [0.18, 0.84],
      wps: [
        { f: 0.00, pos: [14.10,  8.60, 1.62], look: [17.85, 11.85, 1.28], fov: 76 },
        { f: 0.45, pos: [15.10,  9.20, 1.62], look: [17.70, 12.10, 1.26], fov: 76 },
        { f: 0.72, pos: [16.15,  9.85, 1.60], look: [14.40, 10.50, 1.35], fov: 76 },
        { f: 1.00, pos: [16.25, 10.35, 1.60], look: [12.95, 10.15, 1.36], fov: 76 },
      ],
    },
    {
      // 10 (2.6s · 33.0–35.6s): GROUND FLOOR — Master Walk-In Dressing Suite (g-mdress: x:[12.89,16.18], y:[4.66,7.46])
      id: '10-master-dressing',
      dur: 2.6,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Dressing Suite',
      sublabel: 'WALK-IN WARDROBES',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [15.75,  6.85, 1.62], look: [13.70,  5.35, 1.36], fov: 80 },
        { f: 0.50, pos: [15.40,  6.55, 1.62], look: [13.50,  5.25, 1.36], fov: 80 },
        { f: 1.00, pos: [15.05,  6.25, 1.62], look: [13.35,  5.18, 1.36], fov: 80 },
      ],
    },
    {
      // 11 (3.6s · 35.6–39.2s): GROUND FLOOR — Redesigned Guest Bedroom Suite (Clay: Sculpted Bed, Arched Cane Wardrobe & Upgraded East Royal Window!)
      id: '11-guest-bedroom-suite',
      dur: 3.6,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Guest Suite',
      sublabel: 'CLAY · GROUND FLOOR',
      keyframeFracs: [0.22, 0.80],
      wps: [
        { f: 0.00, pos: [13.95, 16.75, 1.62], look: [16.95, 14.35, 1.26], fov: 76 },
        { f: 0.52, pos: [15.40, 16.20, 1.62], look: [17.35, 14.55, 1.32], fov: 76 },
        { f: 1.00, pos: [17.35, 14.65, 1.62], look: [14.70, 17.10, 1.48], fov: 76 },
      ],
    },
    {
      // 12 (3.2s · 39.2–42.4s): GROUND EXT — Rear Veranda Jhoola, Sacred Tulsi Courtyard, Jaisalmer Garden Steps & Lush Back Lawn!
      id: '12-rear-veranda-garden',
      dur: 3.2,
      grade: 'golden',
      clock: 15.42,
      exterior: true,
      theme: 'curated',
      label: 'Back Garden',
      sublabel: 'REAR VERANDA & LAWN',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [ 3.2, 22.8, 1.66], look: [ 9.4, 17.8, 1.55], fov: 68 },
        { f: 0.50, pos: [ 7.0, 23.0, 1.66], look: [ 8.6, 17.6, 1.52], fov: 68 },
        { f: 1.00, pos: [10.6, 22.6, 1.66], look: [ 7.2, 17.4, 1.55], fov: 68 },
      ],
    },
    {
      // 13 (4.4s · 42.4–46.8s): GROUND -> FIRST FLOOR HERO — Jaisalmer Gold Honey-Coloured Rectangular Stone Stairs & Turned Teak/Brass Balustrade!
      id: '13-jaisalmer-gold-stairs',
      dur: 4.4,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Jaisalmer Stairs',
      sublabel: 'HONEY STONE & TEAK BALUSTRADE',
      keyframeFracs: [0.18, 0.65],
      wps: [
        { f: 0.00, pos: [11.55,  8.75, 1.62], look: [ 7.90,  7.95, 1.48], fov: 76 },
        { f: 0.36, pos: [ 9.85,  8.10, 1.98], look: [ 6.60,  7.85, 2.05], fov: 78 },
        { f: 0.70, pos: [ 6.35,  8.20, 3.45], look: [ 8.65,  8.95, 3.60], fov: 78 },
        { f: 1.00, pos: [ 8.90,  9.00, 4.95], look: [11.20, 10.10, 4.95], fov: 78 },
      ],
    },
    {
      // 14 (3.2s · 46.8–50.0s): FIRST FLOOR — Upper Family Lounge (Udaipur Emerald & Ivory + Newly Upgraded Full-Height Rear Royal Windows!)
      id: '14-upper-family-lounge',
      dur: 3.2,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Family Lounge',
      sublabel: 'UDAIPUR EMERALD · FIRST FLOOR',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [10.85, 11.45, 5.22], look: [ 6.50, 13.30, 4.88], fov: 76 },
        { f: 0.50, pos: [10.05, 11.65, 5.22], look: [ 6.20, 13.40, 4.88], fov: 76 },
        { f: 1.00, pos: [ 9.15, 11.85, 5.22], look: [ 5.85, 13.55, 4.92], fov: 76 },
      ],
    },
    {
      // 15 (2.8s · 50.0–52.8s): FIRST FLOOR — Upper Master Suite (Bedroom 3 Lagoon: Arched Cane Bed, Triptych & Twin Upgraded East Royal Windows!)
      id: '15-upper-bedroom-lagoon',
      dur: 2.8,
      grade: 'day',
      clock: 10.60,
      exterior: false,
      theme: 'curated',
      label: 'Upper Suite',
      sublabel: 'LAGOON · FIRST FLOOR',
      keyframeFracs: [0.50],
      wps: [
        { f: 0.00, pos: [14.75,  8.45, 5.22], look: [17.70, 11.95, 4.86], fov: 76 },
        { f: 0.50, pos: [15.45,  8.85, 5.22], look: [17.75, 12.15, 4.86], fov: 76 },
        { f: 1.00, pos: [16.10,  9.40, 5.22], look: [17.60, 12.30, 4.88], fov: 76 },
      ],
    },
    {
      // 16 (3.6s · 52.8–56.4s): FIRST FLOOR TERRACE PAVILION -> EPIC LAKE CITY & RAJ NIWAS PANORAMA!
      id: '16-terrace-lake-reveal',
      dur: 3.6,
      grade: 'golden',
      clock: 15.52,
      exterior: true,
      theme: 'curated',
      label: 'Terrace View',
      sublabel: 'LAGO SERENO & RAJ NIWAS',
      keyframeFracs: [0.20, 0.85],
      wps: [
        { f: 0.00, pos: [ 2.75,  4.80, 5.18], look: [ -6.00, -28.00, 4.35], fov: 68 },
        { f: 0.48, pos: [ 2.80,  2.15, 5.24], look: [-22.00, -68.00, 4.15], fov: 64 },
        { f: 1.00, pos: [ 2.95,  0.45, 5.36], look: [-42.00, -102.0, 4.55], fov: 60 },
      ],
    },
    {
      // 17 (3.6s · 56.4–60.0s): GRAND WATERFRONT FINALE — Rising Golden Hour Pull-Back framing Complete Villa Aurelia, Gardens & Lake City!
      id: '17-grand-waterfront-finale',
      dur: 3.6,
      grade: 'golden',
      clock: 15.60,
      exterior: true,
      theme: 'curated',
      label: '',
      keyframeFracs: [0.55],
      wps: [
        { f: 0.00, pos: [ -5.2, -23.5,  5.00], look: [ 7.5,  3.2, 2.80], fov: 62 },
        { f: 0.50, pos: [-10.8, -32.8,  7.20], look: [ 7.8,  2.5, 2.75], fov: 60 },
        { f: 1.00, pos: [-16.8, -42.5,  9.80], look: [ 8.0,  1.8, 2.70], fov: 58 },
      ],
    },
  ],
  audio: [
    // Lush original 60s felt-piano & acoustic-harp architectural score (primary bed!)
    { absFile: SCORE_PATH,       start: 0.0,  end: 60.0, gain: 0.88, fadeIn: 0.25, fadeOut: 1.2, loop: false },
    // Subtle real lakeside atmosphere & distant bell foley underneath!
    { file: 'breeze.ogg',        start: 0.0,  end: 60.0, gain: 0.14, fadeIn: 0.8,  fadeOut: 1.2, loop: true },
    { file: 'shore_lap.ogg',     start: 0.0,  end:  7.0, gain: 0.16, fadeIn: 0.4,  fadeOut: 0.8, loop: true },
    { file: 'shore_lap.ogg',     start: 52.4, end: 60.0, gain: 0.20, fadeIn: 0.6,  fadeOut: 1.2, loop: true },
    { file: 'valley_bell.ogg',   start: 52.8, end: 57.0, gain: 0.22, fadeIn: 0.05, fadeOut: 1.0, loop: false },
  ],
};

// =========================================================================
// CLI ARGUMENT PARSER
// =========================================================================
function parseArgs(argv) {
  const out = {
    fps: 30,
    keyframesOnly: false,
    noTitles: false,
    software: false,
    outDir: resolve(ROOT, 'evidence/bungalow-lake-city/cinema-4k'),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--keyframes-only') out.keyframesOnly = true;
    else if (a === '--no-titles') out.noTitles = true;
    else if (a === '--software') out.software = true;
    else if (a === '--fps' && argv[i + 1]) out.fps = Math.max(24, Math.min(60, Number(argv[++i]) || 30));
    else if (a === '--out-dir' && argv[i + 1]) out.outDir = resolve(argv[++i]);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const FPS = args.fps;

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
);

function buildStudioHtml() {
  return `<!doctype html><html><head><meta charset="utf-8">
<style>
  html,body{margin:0;padding:0;overflow:hidden;background:#0e0c0a}
  #c{width:${WIDTH}px;height:${HEIGHT}px;display:block}
  .ff-hud,.vlc-ui,.vlc-toolbar,#finishBtn,#finishPanel{display:none!important;visibility:hidden!important;opacity:0!important}
</style>
</head><body>
<canvas id="c"></canvas>
<script src="/viewer.js"></script>
<script>
const W = ${WIDTH}, H = ${HEIGHT}, FPS = ${FPS};
const SHOW_TITLES = ${!args.noTitles};

const comp = document.createElement('canvas');
comp.width = W; comp.height = H;
const ctx = comp.getContext('2d', { alpha: false });

function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function lerp(a, b, u) { return a + (b - a) * u; }
function lerp3(a, b, u) { return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

function cr1(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}
function cr3(a, b, c, d, t) {
  return [cr1(a[0], b[0], c[0], d[0], t), cr1(a[1], b[1], c[1], d[1], t), cr1(a[2], b[2], c[2], d[2], t)];
}

function evalWaypoints(wps, f) {
  if (f <= wps[0].f) return wps[0];
  if (f >= wps[wps.length - 1].f) return wps[wps.length - 1];
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i], b = wps[i + 1];
    if (f >= a.f && f <= b.f) {
      const span = Math.max(1e-4, b.f - a.f);
      const raw = clamp((f - a.f) / span, 0, 1);
      if (wps.length >= 3) {
        const p0 = wps[Math.max(0, i - 1)];
        const p3 = wps[Math.min(wps.length - 1, i + 2)];
        const u = (i === 0 || i === wps.length - 2) ? (raw * 0.55 + smooth(raw) * 0.45) : raw;
        return {
          pos: cr3(p0.pos, a.pos, b.pos, p3.pos, u),
          look: cr3(p0.look, a.look, b.look, p3.look, u),
          fov: cr1(p0.fov, a.fov, b.fov, p3.fov, u),
        };
      }
      const u = raw * 0.55 + smooth(raw) * 0.45;
      return { pos: lerp3(a.pos, b.pos, u), look: lerp3(a.look, b.look, u), fov: lerp(a.fov, b.fov, u) };
    }
  }
  return wps[wps.length - 1];
}

const vigGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.36, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.57);
vigGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
vigGrad.addColorStop(0.78, 'rgba(12,9,6,0.035)');
vigGrad.addColorStop(1.0, 'rgba(10,7,5,0.20)');

const MOTES = Array.from({ length: 20 }, (_, i) => ({
  x: ((i * 67.31 + 19) % 100) / 100,
  y: ((i * 39.73 + 23) % 100) / 100,
  r: 3.0 + (i % 4) * 2.5,
  vx: ((i % 2 === 0 ? 1 : -1) * (0.004 + (i % 4) * 0.0018)),
  vy: -(0.005 + (i % 3) * 0.0030),
  ph: i * 1.41,
}));

function drawLuxuryMotionGraphics(shot, shotIdx, totalShots, localT, globalT, totalDur, activeReel, activeBadge, morphFlash) {
  if (shot.exterior) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const halo = ctx.createRadialGradient(W * 0.72, H * 0.14, W * 0.03, W * 0.68, H * 0.16, W * 0.80);
    halo.addColorStop(0.0, 'rgba(255,214,142,0.11)');
    halo.addColorStop(0.5, 'rgba(255,196,120,0.04)');
    halo.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    const scaleR = W / 1080;
    for (let i = 0; i < MOTES.length; i++) {
      const m = MOTES[i];
      const bx = (((m.x + globalT * m.vx) % 1) + 1) % 1;
      const by = (((m.y + globalT * m.vy) % 1) + 1) % 1;
      const edgeBias = Math.min(1, Math.hypot((bx - 0.5) * 1.35, (by - 0.5) * 1.15));
      const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(globalT * 1.35 + m.ph), 2);
      const a = 0.12 * edgeBias * twinkle;
      if (a < 0.014) continue;
      const px = bx * W, py = by * H, rad = m.r * scaleR;
      const mg = ctx.createRadialGradient(px, py, 0, px, py, rad * 2.2);
      mg.addColorStop(0.0, \`rgba(255,228,168,\${a.toFixed(3)})\`);
      mg.addColorStop(0.45, \`rgba(255,214,142,\${(a * 0.35).toFixed(3)})\`);
      mg.addColorStop(1.0, 'rgba(255,214,142,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(px, py, rad * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle champagne-gold optical shimmer flash on live interior theme morph!
  if (morphFlash > 0.005) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = \`rgba(255,232,184,\${(morphFlash * 0.24).toFixed(3)})\`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Champagne-gold Architectural Digest corner brackets & timeline hairline
  ctx.save();
  const padX = Math.round(W * 0.052);
  const padY = Math.round(H * 0.042);
  const tick = Math.round(W * 0.028);
  const frameAlpha = 0.32 * clamp(globalT / 0.85, 0, 1) * clamp((totalDur - globalT) / 0.85, 0, 1);
  if (frameAlpha > 0.01) {
    ctx.strokeStyle = \`rgba(236,204,142,\${frameAlpha.toFixed(3)})\`;
    ctx.lineWidth = 3;
    const corners = [
      [padX, padY, 1, 1],
      [W - padX, padY, -1, 1],
      [padX, H - padY, 1, -1],
      [W - padX, H - padY, -1, -1],
    ];
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of corners) {
      ctx.moveTo(cx, cy + dy * tick);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * tick, cy);
    }
    ctx.stroke();

    const barW = W - padX * 2;
    const barY = H - Math.round(padY * 0.62);
    ctx.fillStyle = \`rgba(255,255,255,\${(frameAlpha * 0.28).toFixed(3)})\`;
    ctx.fillRect(padX, barY, barW, 3);
    ctx.fillStyle = \`rgba(236,204,142,\${(frameAlpha * 1.55).toFixed(3)})\`;
    ctx.fillRect(padX, barY, Math.round(barW * clamp(globalT / totalDur, 0, 1)), 3);
  }
  ctx.restore();

  if (!SHOW_TITLES) return;

  // Opening Luxury Serif Hook Title
  if (activeReel.openingTitle && globalT < 3.15) {
    const inA = clamp((globalT - 0.18) / 0.55, 0, 1);
    const outA = clamp((3.05 - globalT) / 0.60, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      const scrim = ctx.createLinearGradient(0, 0, 0, H * 0.26);
      scrim.addColorStop(0.0, \`rgba(16,12,8,\${(a * 0.38).toFixed(3)})\`);
      scrim.addColorStop(0.65, \`rgba(16,12,8,\${(a * 0.16).toFixed(3)})\`);
      scrim.addColorStop(1.0, 'rgba(16,12,8,0)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, W, Math.round(H * 0.26));

      ctx.globalAlpha = a * 0.97;
      const fs = Math.round(W * 0.056);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Cormorant Garamond", "Georgia", serif\`;
      ctx.fillStyle = '#fcf8ef';
      ctx.shadowColor = 'rgba(0,0,0,0.58)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 4;
      ctx.textAlign = 'center';
      const txt = activeReel.openingTitle.toUpperCase().split('').join('\u200A\u200A\u200A');
      const yMid = Math.round(H * 0.135) + (1 - ease) * 26;
      ctx.fillText(txt, W * 0.5, yMid);

      const rw = Math.round(fs * 3.6 * Math.min(ease, outA));
      const lg = ctx.createLinearGradient((W - rw) * 0.5, 0, (W + rw) * 0.5, 0);
      lg.addColorStop(0, 'rgba(238,204,136,0)');
      lg.addColorStop(0.2, 'rgba(238,204,136,0.92)');
      lg.addColorStop(0.8, 'rgba(238,204,136,0.92)');
      lg.addColorStop(1, 'rgba(238,204,136,0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = lg;
      ctx.fillRect((W - rw) * 0.5, yMid + Math.round(fs * 0.42), rw, 3);

      if (activeReel.openingSub) {
        const sfs = Math.round(W * 0.020);
        ctx.font = \`500 \${sfs}px -apple-system, "Helvetica Neue", system-ui, sans-serif\`;
        ctx.fillStyle = 'rgba(244,225,186,0.94)';
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 18;
        ctx.fillText(activeReel.openingSub.split('').join('\u200A\u200A'), W * 0.5, yMid + Math.round(fs * 0.94));
      }
      ctx.restore();
    }
  }

  // Minimalist Editorial Room Title + Subtitle
  if (shot.label && globalT >= 3.20 && globalT < totalDur - 2.60) {
    const showDur = Math.min(shot.dur - 0.35, shot.themeCues ? 5.6 : 2.30);
    const inA = clamp((localT - 0.20) / 0.38, 0, 1);
    const outA = clamp((showDur - localT) / 0.45, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      const scrim = ctx.createLinearGradient(0, 0, 0, H * 0.22);
      scrim.addColorStop(0.0, \`rgba(16,12,8,\${(a * 0.34).toFixed(3)})\`);
      scrim.addColorStop(0.65, \`rgba(16,12,8,\${(a * 0.14).toFixed(3)})\`);
      scrim.addColorStop(1.0, 'rgba(16,12,8,0)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, W, Math.round(H * 0.22));

      ctx.globalAlpha = a * 0.96;
      const fs = Math.round(W * 0.038);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Cormorant Garamond", "Georgia", serif\`;
      ctx.fillStyle = '#fbf6ec';
      ctx.shadowColor = 'rgba(0,0,0,0.62)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 3;
      ctx.textAlign = 'center';
      const txt = shot.label.toUpperCase().split('').join('\u200A\u200A');
      const yPos = Math.round(H * 0.112) + (1 - ease) * 18;
      ctx.fillText(txt, W * 0.5, yPos);

      const rw = Math.round(fs * 2.8 * Math.min(ease, outA));
      const lg = ctx.createLinearGradient((W - rw) * 0.5, 0, (W + rw) * 0.5, 0);
      lg.addColorStop(0, 'rgba(236,200,132,0)');
      lg.addColorStop(0.25, 'rgba(236,200,132,0.88)');
      lg.addColorStop(0.75, 'rgba(236,200,132,0.88)');
      lg.addColorStop(1, 'rgba(236,200,132,0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = lg;
      ctx.fillRect((W - rw) * 0.5, yPos + Math.round(fs * 0.40), rw, 2.5);

      const sub = activeBadge || shot.sublabel || '';
      if (sub) {
        const sfs = Math.round(W * 0.0175);
        ctx.font = \`500 \${sfs}px -apple-system, "Helvetica Neue", system-ui, sans-serif\`;
        ctx.fillStyle = 'rgba(244,225,186,0.94)';
        ctx.shadowColor = 'rgba(0,0,0,0.58)';
        ctx.shadowBlur = 16;
        ctx.fillText(sub.toUpperCase().split('').join('\u200A\u200A'), W * 0.5, yPos + Math.round(fs * 0.90));
      }
      ctx.restore();
    }
  }

  // Closing Signature Title
  if (activeReel.closingTitle && globalT > totalDur - 2.65) {
    const tRem = totalDur - globalT;
    const inA = clamp((2.55 - tRem) / 0.58, 0, 1);
    const outA = clamp((tRem - 0.16) / 0.52, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      const scrim = ctx.createLinearGradient(0, 0, 0, H * 0.25);
      scrim.addColorStop(0.0, \`rgba(16,12,8,\${(a * 0.34).toFixed(3)})\`);
      scrim.addColorStop(1.0, 'rgba(16,12,8,0)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, W, Math.round(H * 0.25));

      ctx.globalAlpha = a * 0.96;
      const fs = Math.round(W * 0.048);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Cormorant Garamond", "Georgia", serif\`;
      ctx.fillStyle = '#fcf7ee';
      ctx.shadowColor = 'rgba(0,0,0,0.56)';
      ctx.shadowBlur = 30;
      ctx.textAlign = 'center';
      const txt = activeReel.closingTitle.toUpperCase().split('').join('\u200A\u200A\u200A');
      const yPos = Math.round(H * 0.132) + (1 - ease) * 18;
      ctx.fillText(txt, W * 0.5, yPos);

      const rw = Math.round(fs * 3.1 * Math.min(ease, outA));
      const lg = ctx.createLinearGradient((W - rw) * 0.5, 0, (W + rw) * 0.5, 0);
      lg.addColorStop(0, 'rgba(238,204,136,0)');
      lg.addColorStop(0.25, 'rgba(238,204,136,0.88)');
      lg.addColorStop(0.75, 'rgba(238,204,136,0.88)');
      lg.addColorStop(1, 'rgba(238,204,136,0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = lg;
      ctx.fillRect((W - rw) * 0.5, yPos + Math.round(fs * 0.44), rw, 2.5);

      if (activeReel.closingSub) {
        const sfs = Math.round(W * 0.019);
        ctx.font = \`500 \${sfs}px -apple-system, "Helvetica Neue", system-ui, sans-serif\`;
        ctx.fillStyle = 'rgba(244,225,186,0.92)';
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 16;
        ctx.fillText(activeReel.closingSub.split('').join('\u200A\u200A'), W * 0.5, yPos + Math.round(fs * 0.94));
      }
      ctx.restore();
    }
  }
}

let v = null, lc = null, activeReel = null, curShotIdx = -1, curThemeKey = '';
const EXTRA_CINEMA_HIDE = new Set([
  'vlc-life-residents-forearms', 'vlc-life-residents-shins',
  'vlc-life-peacock-bowl', 'vlc-life-peacock-bowl-water',
  'vlc-chai-stream',
]);
function applyCinemaPure() {
  if (!lc) return;
  lc.setPhotorealCinemaMode?.(true);
  lc.group?.traverse?.((o) => {
    if (EXTRA_CINEMA_HIDE.has(o.name)) o.visible = false;
  });
}

function setAllThemes(key) {
  if (!v || curThemeKey === key) return;
  curThemeKey = key;
  v.setFinishes({
    'g-drawing': key, 'g-office': key, 'f-lounge': key, bedrooms: key, villas: key,
  });
}

function updateDoors(camThree, dt, instant = false) {
  let anyMoving = false;
  for (const item of v.openings?.items || []) {
    if (item.kind === 'window') continue;
    const dx = camThree.x - item.center.x;
    const dz = camThree.z - item.center.z;
    const horiz = Math.hypot(dx, dz);
    const dy = Math.abs(camThree.y - item.center.y);
    if (horiz < 6.4 && dy < 2.2) item.goal = 1;
    else if (horiz > 9.5) item.goal = item.initial;
    if (instant) {
      if (item.value !== item.goal) {
        item.value = item.goal;
        v.openings.pose(item);
        anyMoving = true;
      }
    } else if (Math.abs(item.goal - item.value) > 1e-4) {
      const step = Math.min(Math.abs(item.goal - item.value), dt * 2.2);
      item.value += Math.sign(item.goal - item.value) * step;
      v.openings.pose(item);
      anyMoving = true;
    }
  }
  return anyMoving;
}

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
  applyCinemaPure();
  lc?.setWinterSnowCityMode?.(false, { instant: true, withChristmas: false });
  lc?.setWinterSnowfall?.(false);
  lc?.setLakeFrozen?.('all', false, { instant: true });
  lc?.setDiwaliMode?.(false, { applyTwilight: false, instant: true });
  lc?.setSantoriniPaverMode?.('red');

  setAllThemes('curated');
  v.setGrade('golden');
  if (lc) {
    lc.timeOfDay = 15.40;
    lc.sharedUniforms.uClockHour.value = 15.40;
    lc.rainTarget = 0;
    lc.rainLevel = 0;
    lc.updateLighting('golden', { refreshShadow: true });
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
    assets: packRes,
  };
};

window.loadReel = (reelDef) => {
  activeReel = reelDef;
  curShotIdx = -1;
  curThemeKey = '';
  applyCinemaPure();
  lc?.setSantoriniPaverMode?.('red');
  setAllThemes('curated');
  return {
    totalDur: reelDef.shots.reduce((a, x) => a + x.dur, 0),
    shotCount: reelDef.shots.length,
  };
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

  // Handle live mid-shot theme cues + soft champagne-gold shimmer flash on switch!
  let targetTheme = shot.theme || 'curated';
  let activeBadge = '';
  let morphFlash = 0;
  if (Array.isArray(shot.themeCues) && shot.themeCues.length) {
    let chosen = shot.themeCues[0];
    for (const cue of shot.themeCues) {
      if (localT >= cue.at) chosen = cue;
      if (cue.at > 0) {
        const dist = Math.abs(localT - cue.at);
        if (dist < 0.22) morphFlash = Math.max(morphFlash, Math.cos((dist / 0.22) * Math.PI * 0.5));
      }
    }
    targetTheme = chosen.theme;
    activeBadge = chosen.badge;
  }
  if (curThemeKey !== targetTheme) setAllThemes(targetTheme);

  const desiredGrade = shot.grade || 'golden';
  const gradeChanged = v.gradeName !== desiredGrade;
  if (gradeChanged) {
    v.setGrade(desiredGrade);
    lc?.updateLighting?.(desiredGrade, { refreshShadow: true });
  }
  if (lc) {
    const hr = shot.clock ?? (desiredGrade === 'day' ? 10.60 : 15.42);
    lc.timeOfDay = hr;
    lc.sharedUniforms.uClockHour.value = hr;
    lc.rainTarget = 0;
    lc.rainLevel = 0;
  }

  const st = evalWaypoints(shot.wps, localF);
  const cx = st.pos[0], cy = st.pos[2], cz = -st.pos[1];
  const lx = st.look[0], ly = st.look[2], lz = -st.look[1];

  v.camera.fov = st.fov;
  v.camera.updateProjectionMatrix();
  v.camera.position.set(cx, cy, cz);
  v.camera.up.set(0, 1, 0);
  v.camera.lookAt(lx, ly, lz);

  if (v.walker) v.walker.position.set(cx, Math.max(-0.6, cy - 1.56), cz);
  v.floor = v.levelOf(Math.max(-0.6, cy - 1.56));
  if (lc?.avatar?.group) lc.avatar.group.visible = false;

  const instantDoors = forceSettle || (shotChanged && shotIdx > 0);
  const doorMoved = updateDoors(v.camera.position, dt, instantDoors);

  v.time = globalT;
  if (v.canvas.width !== W || v.canvas.height !== H) v.resize();
  lc?.syncForCapture?.(globalT);

  if (shotChanged || gradeChanged || forceSettle) {
    v.indoor = v.isIndoors(v.camera.position) ? 1 : 0;
    v.metered = null;
    v.updateProbe();
    if (v.env.probe?.statsReady) await v.env.probe.statsReady;
    v.adapt(3.0);
    v.updateLights(true);
    v.renderer.shadowMap.needsUpdate = true;
  } else {
    const prevProbe = v.env.probe;
    v.adapt(dt);
    v.updateProbe();
    if (v.env.probe && v.env.probe !== prevProbe && v.env.probe.statsReady) {
      await v.env.probe.statsReady;
      v.adapt(dt);
    }
    v.updateLights(false);
    if (doorMoved || Math.round(globalT * FPS) % 15 === 0) v.renderer.shadowMap.needsUpdate = true;
  }

  v.composer.render(dt);

  ctx.save();
  ctx.filter = shot.exterior
    ? 'contrast(1.05) saturate(1.10) brightness(1.02)'
    : 'contrast(1.04) saturate(1.06) brightness(1.03)';
  ctx.drawImage(v.canvas, 0, 0, W, H);
  ctx.restore();

  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, W, H);

  const totalDur = shots.reduce((a, x) => a + x.dur, 0);
  drawLuxuryMotionGraphics(shot, shotIdx, shots.length, localT, globalT, totalDur, activeReel, activeBadge, morphFlash);

  // Snappy viral editorial transitions (0.18s warm bloom dissolve between rooms!)
  const cutFade = 0.18;
  let fade = 0;
  if (shotIdx > 0 && localT < cutFade) fade = Math.max(fade, 1 - localT / cutFade);
  if (shotIdx < shots.length - 1 && shot.dur - localT < cutFade) fade = Math.max(fade, 1 - (shot.dur - localT) / cutFade);
  if (shotIdx === 0 && localT < 0.30) fade = Math.max(fade, 1 - localT / 0.30);
  if (shotIdx === shots.length - 1 && shot.dur - localT < 0.50) fade = Math.max(fade, 1 - (shot.dur - localT) / 0.50);

  if (fade > 0.005) {
    const fEase = fade * fade * (3 - 2 * fade);
    const isInternal = (shotIdx > 0 && localT < cutFade) || (shotIdx < shots.length - 1 && shot.dur - localT < cutFade);
    if (isInternal) {
      const bloom = Math.sin(fEase * Math.PI) * 0.24;
      if (bloom > 0.005) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = \`rgba(255,228,176,\${bloom.toFixed(3)})\`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      ctx.fillStyle = \`rgba(14,11,8,\${(fEase * 0.52).toFixed(3)})\`;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = \`rgba(12,10,8,\${Math.min(1, fEase).toFixed(3)})\`;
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
  const ffArgs = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(FPS),
    '-i', '-',
  ];

  const filterParts = [];
  const mixLabels = [];
  let inputIdx = 1;

  for (const st of reelDef.audio || []) {
    const fp = st.absFile ? st.absFile : resolve(AUDIO_DIR, st.file);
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
      `volume=${(st.gain ?? 0.3).toFixed(3)},` +
      `adelay=${delayMs}|${delayMs},` +
      `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[${lbl}]`,
    );
    mixLabels.push(`[${lbl}]`);
    inputIdx++;
  }

  if (mixLabels.length > 0) {
    filterParts.push(
      `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:dropout_transition=0:normalize=0,` +
      `atrim=0:${totalDur.toFixed(3)},alimiter=limit=0.92[aout]`,
    );
    ffArgs.push('-filter_complex', filterParts.join(';'));
    ffArgs.push('-map', '0:v:0', '-map', '[aout]');
    ffArgs.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000');
  }

  ffArgs.push(
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level:v', '5.2',
    '-preset', 'medium',
    '-crf', '17',
    '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-color_range', 'tv',
    '-movflags', '+faststart',
    '-shortest',
    '-r', String(FPS),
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
  page.on('pageerror', (e) => console.error('[PAGE ERROR]', e.message));
  await page.goto(`${baseUrl}/studio.html`, { waitUntil: 'load', timeout: 300000 });
  const init = await page.evaluate(() => window.initStudio());
  console.log(`[VIRAL 4K HOUSE TOUR] GPU: ${init.renderer} · ${init.canvasW}x${init.canvasH} @ ${FPS} fps · titles=${!args.noTitles}`);

  const ffmpegBin = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
  mkdirSync(args.outDir, { recursive: true });

  const meta = await page.evaluate((r) => window.loadReel(r), REEL);
  const totalDur = meta.totalDur;
  const totalFrames = Math.round(totalDur * FPS);

  if (args.keyframesOnly) {
    const kfDir = '/Users/rishabh/.gemini/antigravity/brain/ec8a278d-85ac-45ad-bc48-c32d8fe99575/scratch/house_tour_keyframes';
    mkdirSync(kfDir, { recursive: true });
    let acc = 0;
    for (const sh of REEL.shots) {
      const fracs = Array.isArray(sh.keyframeFracs) && sh.keyframeFracs.length ? sh.keyframeFracs : [0.50];
      for (const frac of fracs) {
        const t = acc + sh.dur * frac;
        const b64 = await page.evaluate((gt) => window.renderReelFrame(gt, { format: 'jpeg', quality: 0.90, forceSettle: true }), t);
        const suffix = fracs.length > 1 ? `-f${Math.round(frac * 100)}` : '';
        const fn = `${sh.id}${suffix}.jpg`;
        writeFileSync(resolve(kfDir, fn), Buffer.from(b64, 'base64'));
        console.log(`  [4K KF] ${fn} (t=${t.toFixed(2)}s)`);
      }
      acc += sh.dur;
    }
  } else {
    const outVideo = resolve(args.outDir, `${REEL.id}.mp4`);
    console.log(`\n[4K RENDER] ${REEL.id} · ${totalDur.toFixed(1)}s (${totalFrames} frames @ ${WIDTH}x${HEIGHT}) -> ${outVideo}`);
    const ff = spawn(ffmpegBin, buildFfmpegArgs(REEL, totalDur, outVideo), { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = '';
    ff.stderr.on('data', (d) => { ffErr += d.toString(); });

    const t0 = Date.now();
    for (let f = 0; f < totalFrames; f++) {
      const gt = f / FPS;
      const b64 = await page.evaluate(({ t, first }) => window.renderReelFrame(t, { format: 'jpeg', quality: 0.94, forceSettle: first }), { t: gt, first: f === 0 });
      const buf = Buffer.from(b64, 'base64');
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
      if ((f + 1) % 150 === 0 || f === totalFrames - 1) {
        const el = (Date.now() - t0) / 1000;
        const rate = (f + 1) / Math.max(0.01, el);
        const eta = (totalFrames - f - 1) / Math.max(0.01, rate);
        console.log(`  [${REEL.id}] ${f + 1}/${totalFrames} (${Math.round(((f + 1) / totalFrames) * 100)}%) · ${rate.toFixed(1)} fps · ETA ${Math.round(eta)}s`);
      }
    }

    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code !== 0) throw new Error(`ffmpeg failed (${code}): ${ffErr.slice(-900)}`);
    const mb = (statSync(outVideo).size / 1048576).toFixed(2);
    console.log(`  [DONE] ${outVideo} (${mb} MB)`);
  }
} finally {
  await browser.close();
  server.close();
}
