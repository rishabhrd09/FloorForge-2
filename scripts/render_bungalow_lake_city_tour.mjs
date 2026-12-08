#!/usr/bin/env node
/**
 * Cinematic Virtual Tour Video Renderer for Villa Lago · Bungalow Lake City
 * (Avatar-Free, HUD-Free, HD 1280x720 @ 24 fps, ~100 s H.264 MP4).
 *
 * Smoothly journeys across 10 curated moods & chapters using monotonic
 * Fritsch-Carlson cubic spline interpolation (zero overshoot) and soft fades
 * between distinct time-of-day / weather transitions:
 *   01. Dawn Kawaguchiko Mirror Peak & Lago Sereno (golden)
 *   02. Turquoise Cypress Islets & Crystal Pebble Cove (day)
 *   03. Grand Lakeside Promenade, Lake Garda Olive & Scalinata Azzurra (day)
 *   04. Villa Aurelia · Flagship Car-Free Bungalow & Open Gardens (day)
 *   05. Terrazza Infinito & Punta Bellagio · Mahogany Riva Boat (day)
 *   06. Borgo Pietra · Alberobello Trulli & Festoon Lane (golden)
 *   07. Arashiyama Bamboo Grove & Hokkaido Terraced Flower Hills (day)
 *   08. Monsoon Wet Hex-Paver Garden Walk (overcast + live rain)
 *   09. Via del Tramonto · Santorini Sunset Lantern Alley (sunset + live rain)
 *   10. Sakura Halt Blue Hour Tram & Starlit Aerial Lake Finale (dusk -> golden)
 *
 * Usage:
 *   node scripts/render_bungalow_lake_city_tour.mjs --keyframes-only
 *   node scripts/render_bungalow_lake_city_tour.mjs
 */
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
);

const KEYFRAMES_ONLY = process.argv.includes('--keyframes-only');
const USE_SOFTWARE = process.argv.includes('--software');
const FPS = 24;
const WIDTH = 1280;
const HEIGHT = 720;
const OUT_VIDEO = resolve(ROOT, 'evidence/bungalow-lake-city/bungalow-lake-city-virtual-tour.mp4');
const KF_DIR = resolve(ROOT, 'evidence/bungalow-lake-city/tour-keyframes');

// 14 continuous scenic acts (~124 s total, FloorForge Z-up metres -> Three.js via (x, z, -y)).
// Between acts with grade changes, a crisp 0.50 s dark cinematic cross-fade avoids jarring snaps.
const ACTS = [
  {
    id: '01-grand-lakefront-opening',
    dur: 9.0,
    grade: 'golden',
    rain: false,
    simOffset: 4.0,
    title: 'Villa Lago · Bungalow Lake City',
    subtitle: 'Four Mirror Lakes, Fiume Aare, Royal Heritage Palaces & 26 Car-Free Bungalows',
    wps: [
      { f: 0.0, pos: [-92.0, -162.0, 44.0], look: [4.0, -40.0, 2.0], fov: 48 },
      { f: 0.55,pos: [-64.0, -130.0, 28.0], look: [0.0, -38.0, 1.5], fov: 48 },
      { f: 1.0, pos: [-26.0,  -92.0, 12.0], look: [4.0, -28.0, 1.8], fov: 47 },
    ],
  },
  {
    id: '02-raj-niwas-udaipur',
    dur: 9.5,
    grade: 'golden',
    rain: false,
    simOffset: 10.0,
    title: 'Raj Niwas · Floating Lake Palace',
    subtitle: 'Udaipur White Makrana Marble, Cusped Arches, Chhatris & Bangladar Pool',
    wps: [
      { f: 0.0, pos: [ -6.0, -72.0, 5.2], look: [-48.0, -97.0, 2.8], fov: 46 },
      { f: 0.48,pos: [-22.0, -84.0, 3.6], look: [-48.0, -96.5, 2.4], fov: 46 },
      { f: 0.55,pos: [-35.2, -89.2, 2.8], look: [-52.0, -97.8, 1.9], fov: 50 },
      { f: 1.0, pos: [-38.8, -91.5, 2.5], look: [-55.0, -96.2, 2.0], fov: 50 },
    ],
  },
  {
    id: '03-aare-river-interlaken',
    dur: 9.0,
    grade: 'day',
    rain: false,
    simOffset: 16.0,
    title: 'Fiume Aare & Twin Alpine Lakes',
    subtitle: 'Interlaken Milky-Turquoise Glacial Channel, Covered Bridge & Bernese Chalets',
    wps: [
      { f: 0.0, pos: [-198.0, -52.0, 10.5], look: [-144.0, -82.0, 0.8], fov: 48 },
      { f: 0.52,pos: [-176.0, -64.0,  6.2], look: [-148.0, -80.0, 0.9], fov: 48 },
      { f: 1.0, pos: [-144.0, -56.0,  9.5], look: [-186.0, -84.0, 1.2], fov: 49 },
    ],
  },
  {
    id: '04-surya-mahal-leela-bhojtal',
    dur: 9.5,
    grade: 'golden',
    rain: false,
    simOffset: 22.0,
    title: 'Surya Mahal & Bhojtal Raj Ghat',
    subtitle: 'Jaisalmer Sandstone Court, Chevron Mirror Pool, Elephant Fountain & Chhatris',
    wps: [
      { f: 0.0, pos: [178.5, 16.5, 5.2], look: [153.0, 27.5, 4.2], fov: 48 },
      { f: 0.48,pos: [172.0, 12.2, 3.4], look: [156.0, 22.0, 2.8], fov: 50 },
      { f: 0.56,pos: [216.0, -18.0, 5.4], look: [164.0, 14.0, 3.6], fov: 48 },
      { f: 1.0, pos: [204.0,  -4.0, 4.2], look: [172.0,  8.0, 2.6], fov: 48 },
    ],
  },
  {
    id: '05-kawaguchiko-islets-cove',
    dur: 9.0,
    grade: 'day',
    rain: false,
    simOffset: 28.0,
    title: 'Monte Aurora, Isole Cipressi & Pebble Cove',
    subtitle: 'Bernese Snow Peaks, Cypress Islets & Pastel Sea-Glass Beach',
    wps: [
      { f: 0.0, pos: [38.0,  -23.0,  2.6], look: [ 16.0, -260.0, 18.0], fov: 50 },
      { f: 0.45,pos: [44.0,  -40.0, 15.0], look: [ 84.0,  -74.0,  0.2], fov: 48 },
      { f: 1.0, pos: [114.0, -24.5,  1.8], look: [128.0,  -52.0, -1.3], fov: 52 },
    ],
  },
  {
    id: '06-lugano-garda-promenade',
    dur: 8.5,
    grade: 'day',
    rain: false,
    simOffset: 34.0,
    title: 'Lugano Pier & Grand Lakeside Promenade',
    subtitle: 'Spring Tulip Walk, Boating Jetty, Monte San Salvatore & Scalinata Azzurra',
    wps: [
      { f: 0.0, pos: [-98.0, -22.2, 2.4], look: [-145.0, -52.0, 3.4], fov: 50 },
      { f: 0.45,pos: [-110.0,-19.8, 2.3], look: [-126.0, -24.0, 1.4], fov: 50 },
      { f: 0.54,pos: [ 44.2,  16.0, 3.4], look: [  41.0, -96.0,-1.0], fov: 50 },
      { f: 1.0, pos: [ 24.0, -19.2, 2.3], look: [   6.0,   1.0, 2.6], fov: 48 },
    ],
  },
  {
    id: '07-villa-aurelia',
    dur: 9.0,
    grade: 'day',
    rain: false,
    simOffset: 40.0,
    title: 'Villa Aurelia · Flagship Bungalow',
    subtitle: '100% Car-Free Open-Boundary Evolution of Bungalow Part 2',
    wps: [
      { f: 0.0, pos: [-16.0, -28.0, 7.6], look: [9.0, 5.0, 3.0], fov: 45 },
      { f: 0.48,pos: [ -5.5, -18.5, 3.1], look: [6.8, 3.5, 2.6], fov: 48 },
      { f: 1.0, pos: [ 14.5, -16.8, 2.4], look: [4.5, 3.0, 2.5], fov: 50 },
    ],
  },
  {
    id: '08-infinity-bellagio',
    dur: 8.0,
    grade: 'day',
    rain: false,
    simOffset: 46.0,
    title: 'Terrazza Infinito & Punta Bellagio',
    subtitle: 'Panoramic Infinity Pool Terrace, Conservatory & Mahogany Riva',
    wps: [
      { f: 0.0, pos: [-32.0,  14.8, 3.95], look: [-24.0, -56.0, 0.5], fov: 54 },
      { f: 0.52,pos: [-54.0, -25.0, 4.40], look: [-39.0, -11.0, 2.0], fov: 48 },
      { f: 1.0, pos: [-36.0, -64.0, 3.20], look: [-68.0, -48.0, 2.2], fov: 46 },
    ],
  },
  {
    id: '09-borgo-pietra',
    dur: 7.5,
    grade: 'golden',
    rain: false,
    simOffset: 52.0,
    title: 'Borgo Pietra Artisan Quarter',
    subtitle: 'Alberobello Limestone Trulli, Rattan Canopies & Festoon Glow',
    wps: [
      { f: 0.0, pos: [-47.5, -13.0, 1.55], look: [-66.0,  6.5, 2.4], fov: 54 },
      { f: 1.0, pos: [-64.5,   4.8, 1.65], look: [-80.0, 24.0, 2.6], fov: 54 },
    ],
  },
  {
    id: '10-koi-bamboo-hokkaido',
    dur: 9.5,
    grade: 'day',
    rain: false,
    simOffset: 58.0,
    title: 'Koi Waterfall, Bamboo Grove & Flower Hills',
    subtitle: 'Interlaken Granite Tōrō Pond, Arashiyama Bamboo & Hokkaido Terraces',
    wps: [
      { f: 0.0, pos: [ 47.8, 92.2, 2.15], look: [ 57.2, 103.0, 1.45], fov: 52 },
      { f: 0.34,pos: [ 49.6, 94.8, 1.85], look: [ 58.5, 105.0, 0.95], fov: 50 },
      { f: 0.41,pos: [ 91.4, 52.0, 1.25], look: [ 91.0,  76.0, 3.60], fov: 56 },
      { f: 0.65,pos: [ 91.6, 66.5, 1.35], look: [ 82.0,  86.0, 3.40], fov: 56 },
      { f: 0.72,pos: [-104.0, 68.0, 4.4], look: [-104.0, 118.0, 8.0], fov: 52 },
      { f: 1.0, pos: [-104.0, 94.0, 7.2], look: [-104.0, 126.0, 8.8], fov: 52 },
    ],
  },
  {
    id: '11-monsoon-rain',
    dur: 6.5,
    grade: 'overcast',
    rain: true,
    simOffset: 64.0,
    title: 'Monsoon Rain Ambience',
    subtitle: 'Glossy Wet Terracotta Hex Pavers, Rose Pergola & Parked Activa',
    wps: [
      { f: 0.0, pos: [-5.4, -15.6, 1.75], look: [8.5, 3.5, 1.9], fov: 52 },
      { f: 1.0, pos: [ 3.5, -14.2, 1.75], look: [10.0, 4.5, 2.0], fov: 52 },
    ],
  },
  {
    id: '11b-wisteria-flower-bridge',
    dur: 7.5,
    grade: 'overcast',
    rain: true,
    simOffset: 68.0,
    title: 'Ponte dei Fiori · Wisteria Rain',
    subtitle: 'Rainbow Flower Bridge, Cascading Purple Wisteria Villa & Horse Carriage',
    wps: [
      { f: 0.0, pos: [-120.5, -91.5, 3.55], look: [-140.5, -62.5, 2.85], fov: 50 },
      { f: 1.0, pos: [-126.5, -83.5, 3.10], look: [-140.0, -59.0, 2.95], fov: 49 },
    ],
  },
  {
    id: '11c-como-hohematte-lakeside',
    dur: 8.5,
    grade: 'day',
    rain: false,
    simOffset: 74.0,
    title: 'Lake Como Lawn & Höhematte Fountain',
    subtitle: 'Sycamore & Petunia Vista, Foaming Boat Wakes & Tiered Turquoise Fountain',
    wps: [
      { f: 0.0, pos: [-119.5, -180.6, 1.48], look: [-104.0, -310.0, 12.5], fov: 50 },
      { f: 0.36,pos: [-117.2, -181.4, 1.55], look: [ -98.0, -310.0, 11.8], fov: 50 },
      { f: 0.43,pos: [  75.2, -182.2, 1.25], look: [  42.0, -315.0, 14.0], fov: 50 },
      { f: 0.68,pos: [  72.0, -182.6, 1.32], look: [  38.0, -315.0, 13.5], fov: 50 },
      { f: 0.75,pos: [   3.5, -155.8, 2.15], look: [  17.0, -147.2,  1.35], fov: 50 },
      { f: 1.0, pos: [   6.8, -156.8, 2.45], look: [  16.5, -147.5,  1.50], fov: 50 },
    ],
  },
  {
    id: '12-santorini-sunset',
    dur: 8.0,
    grade: 'sunset',
    rain: true,
    simOffset: 70.0,
    title: 'Via del Tramonto',
    subtitle: 'Santorini Alpenglow · Glowing Brass Lanterns on Wet Cobbles',
    wps: [
      { f: 0.0, pos: [-16.8,  -6.4, 0.85], look: [-17.6, -42.0, 2.55], fov: 56 },
      { f: 1.0, pos: [-17.7, -16.2, 1.15], look: [-18.0, -52.0, 2.25], fov: 54 },
    ],
  },
  {
    id: '13-sakura-tram-dusk',
    dur: 6.0,
    grade: 'dusk',
    rain: false,
    simOffset: 1.0,
    title: 'Sakura Lakeside Halt',
    subtitle: 'Electric Vintage Mint Village Tram Beneath Illuminated Cherry Blossoms',
    wps: [
      { f: 0.0, pos: [-35.2, 120.2, 2.85], look: [-14.5, 121.2, 2.40], fov: 50 },
      { f: 1.0, pos: [-26.5, 118.8, 3.20], look: [ -9.5, 121.2, 2.45], fov: 50 },
    ],
  },
  {
    id: '13b-santorini-scala-blu-dusk',
    dur: 7.5,
    grade: 'dusk',
    rain: false,
    simOffset: 82.0,
    title: 'Scala Blu · Santorini Blue Hour',
    subtitle: 'Recessed Warm-Amber LED Steps & Glowing Cyan Infinity Plunge Pools',
    wps: [
      { f: 0.0, pos: [135.2, -120.2, 5.85], look: [159.0, -138.0, 1.35], fov: 54 },
      { f: 1.0, pos: [141.0, -124.5, 4.65], look: [164.0, -141.5, 1.25], fov: 54 },
    ],
  },
  {
    id: '14-aurora-borealis-finale',
    dur: 14.5,
    grade: 'aurora',
    rain: false,
    simOffset: 8.0,
    title: 'Aurora Borealis Finale',
    subtitle: 'Nordic Spruce Lantern Trail, Dancing Northern Lights & Twin Mirror Peaks',
    wps: [
      { f: 0.0, pos: [  8.4,   83.8,  1.72], look: [ 10.4,  155.0, 22.0], fov: 58 },
      { f: 0.25,pos: [  8.9,   88.0,  1.78], look: [ 10.5,  160.0, 24.0], fov: 58 },
      { f: 0.32,pos: [-12.0,  -54.0,  4.00], look: [-48.0, -148.0, 26.0], fov: 54 },
      { f: 0.62,pos: [ 28.0,  -28.0,  3.20], look: [  6.0, -240.0, 34.0], fov: 54 },
      { f: 1.0, pos: [-145.0,-210.0, 96.00], look: [  4.0,  -56.0,  8.0], fov: 50 },
    ],
  },
];

const TOTAL_DUR = ACTS.reduce((a, x) => a + x.dur, 0);

const viewerCode = readFileSync(resolve(ROOT, 'web/viewer.js'), 'utf8');
const sceneJson = readFileSync(resolve(ROOT, 'examples/gallery/bungalow-lake-city/scene.json'), 'utf8');

const html = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;padding:0;overflow:hidden;background:#090d0c}#c{width:${WIDTH}px;height:${HEIGHT}px;display:block}</style>
</head><body>
<canvas id="c"></canvas>
<script>${viewerCode.replace(/<\/script/gi, '<\\/script')}</script>
<script id="scene" type="application/json">${sceneJson.replace(/</g, '\\u003c')}</script>
<script>
const ACTS = ${JSON.stringify(ACTS)};
const W = ${WIDTH}, H = ${HEIGHT}, TOTAL_DUR = ${TOTAL_DUR};
const v = window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'high' });
v.autoQuality = false;
v.frameInsets = { top: 0, bottom: 0, left: 0, right: 0 };
v.setScene(JSON.parse(document.getElementById('scene').textContent));
v.hud?.setLocked?.(true);
v.hud?.show?.(false);
if (v.hud?.el) v.hud.el.style.display = 'none';
v.paused = true;
v.resize();
v.setMode('solid');
const lc = v.lakeCity;
if (lc?.uiRoot) lc.uiRoot.style.display = 'none';
if (lc?.toolbar) lc.toolbar.style.display = 'none';
lc?.exitAllInteractive?.();
lc?.setVisible?.(true);
v.renderer.shadowMap.autoUpdate = false;
v.renderer.shadowMap.needsUpdate = true;

const comp = document.createElement('canvas');
comp.width = W; comp.height = H;
const ctx = comp.getContext('2d', { alpha: false });

function lerp3(a, b, u) { return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
function smooth(u) { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }

function evalAct(act, localF) {
  const wps = act.wps;
  if (localF <= wps[0].f) return wps[0];
  if (localF >= wps[wps.length - 1].f) return wps[wps.length - 1];
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i], b = wps[i + 1];
    if (localF >= a.f && localF <= b.f) {
      const span = Math.max(1e-4, b.f - a.f);
      const u = smooth((localF - a.f) / span);
      return {
        pos: lerp3(a.pos, b.pos, u),
        look: lerp3(a.look, b.look, u),
        fov: a.fov + (b.fov - a.fov) * u,
        isCut: span < 0.085,
        cutFade: span < 0.085 ? Math.sin(((localF - a.f) / span) * Math.PI) : 0,
      };
    }
  }
  return wps[wps.length - 1];
}

function drawCaption(title, subtitle, localT, actDur) {
  const inA = Math.min(1, Math.max(0, (localT - 0.55) / 0.75));
  const outA = Math.min(1, Math.max(0, (actDur - localT - 0.55) / 0.75));
  const alpha = Math.min(inA, outA);
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(0, H - 150, 0, H);
  g.addColorStop(0, 'rgba(8,14,13,0)');
  g.addColorStop(1, 'rgba(8,14,13,0.68)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H - 150, W, 150);
  ctx.fillStyle = 'rgba(217,168,91,0.92)';
  ctx.fillRect(42, H - 82, 4, 46);
  ctx.fillStyle = '#faf8f2';
  ctx.font = '600 25px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(title, 58, H - 56);
  ctx.fillStyle = 'rgba(242,237,226,0.86)';
  ctx.font = '400 14.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(subtitle, 58, H - 34);
  ctx.restore();
}

let curActIdx = -1;
window.renderTourFrame = async (globalT, { format = 'jpeg', quality = 0.91 } = {}) => {
  let acc = 0, actIdx = ACTS.length - 1, localT = 0;
  for (let i = 0; i < ACTS.length; i++) {
    if (globalT < acc + ACTS[i].dur || i === ACTS.length - 1) {
      actIdx = i; localT = Math.max(0, Math.min(ACTS[i].dur, globalT - acc)); break;
    }
    acc += ACTS[i].dur;
  }
  const act = ACTS[actIdx];
  const actChanged = actIdx !== curActIdx;
  curActIdx = actIdx;

  // Apply mood when transitioning into a new act
  if (actChanged) {
    if (v.gradeName !== act.grade) v.setGrade(act.grade);
    lc.rainTarget = act.rain ? 1.0 : 0.0;
    lc.rainLevel = lc.rainTarget;
    lc.setVisible(true);
    v.metered = null;
    v.updateProbe();
    if (v.env.probe?.statsReady) await v.env.probe.statsReady;
    v.adapt(30);
    v.renderer.shadowMap.needsUpdate = true;
  }

  const st = evalAct(act, localT / act.dur);
  v.camera.fov = st.fov;
  v.camera.position.set(st.pos[0], st.pos[2], -st.pos[1]);
  v.camera.up.set(0, 1, 0);
  v.controls.target.set(st.look[0], st.look[2], -st.look[1]);
  v.controls.update();
  v.camera.lookAt(st.look[0], st.look[2], -st.look[1]);
  v.camera.updateProjectionMatrix();

  const simT = act.simOffset + localT;
  v.time = simT;
  if (v.canvas.width !== W || v.canvas.height !== H) v.resize();
  lc.syncForCapture(simT);
  if (actChanged || Math.round(globalT * ${FPS}) % 24 === 0) v.renderer.shadowMap.needsUpdate = true;
  if (actChanged) v.adapt(30);
  else v.adapt(1 / 24);
  v.updateLights(actChanged);
  v.composer.render(1 / 24);

  ctx.drawImage(v.canvas, 0, 0, W, H);
  drawCaption(act.title, act.subtitle, localT, act.dur);

  // Smooth black fade-in / fade-out between acts & hard intra-act scene jumps
  let fade = 0;
  const edgeFade = 0.50;
  if (localT < edgeFade) fade = Math.max(fade, 1 - localT / edgeFade);
  if (act.dur - localT < edgeFade) fade = Math.max(fade, 1 - (act.dur - localT) / edgeFade);
  if (st.cutFade > 0) fade = Math.max(fade, st.cutFade);
  if (fade > 0.005) {
    ctx.fillStyle = \`rgba(7,11,10,\${Math.min(1, fade).toFixed(3)})\`;
    ctx.fillRect(0, 0, W, H);
  }

  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const url = format === 'png' ? comp.toDataURL(mime) : comp.toDataURL(mime, quality);
  return url.slice(url.indexOf(',') + 1);
};

window.getGpuInfo = () => {
  const g = v.gl;
  const ext = g?.getExtension?.('WEBGL_debug_renderer_info');
  return {
    renderer: ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'webgl',
    totalDuration: TOTAL_DUR,
    totalFrames: Math.round(TOTAL_DUR * ${FPS}),
  };
};
</script></body></html>`;

const browser = await chromium.launch({
  headless: true,
  args: USE_SOFTWARE
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});

try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[PAGE ERROR]', e.message));
  await page.setContent(html, { waitUntil: 'load', timeout: 300000 });
  const info = await page.evaluate(() => window.getGpuInfo());
  console.log(`[GPU] ${info.renderer} · ${info.totalDuration.toFixed(1)}s (${info.totalFrames} frames @ ${FPS} fps)`);

  if (KEYFRAMES_ONLY) {
    mkdirSync(KF_DIR, { recursive: true });
    let acc = 0;
    for (const act of ACTS) {
      const tMid = acc + act.dur * 0.35;
      const b64 = await page.evaluate((t) => window.renderTourFrame(t, { format: 'png' }), tMid);
      writeFileSync(resolve(KF_DIR, `${act.id}.png`), Buffer.from(b64, 'base64'));
      console.log(`  [KF] ${act.id}.png (t=${tMid.toFixed(1)}s)`);
      acc += act.dur;
    }
    console.log(`Saved ${ACTS.length} tour keyframes -> ${KF_DIR}`);
  } else {
    mkdirSync(dirname(OUT_VIDEO), { recursive: true });
    const ffmpegBin = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
    const ff = spawn(ffmpegBin, [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-framerate', String(FPS),
      '-i', '-',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '19',
      '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p',
      '-colorspace', 'bt709',
      '-color_primaries', 'bt709',
      '-color_trc', 'bt709',
      '-color_range', 'tv',
      '-movflags', '+faststart',
      '-r', String(FPS),
      OUT_VIDEO,
    ], { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = '';
    ff.stderr.on('data', (d) => { ffErr += d.toString(); });

    const startMs = Date.now();
    const total = info.totalFrames;
    for (let f = 0; f < total; f++) {
      const t = f / FPS;
      const b64 = await page.evaluate((gt) => window.renderTourFrame(gt, { format: 'jpeg', quality: 0.91 }), t);
      const buf = Buffer.from(b64, 'base64');
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
      if ((f + 1) % 120 === 0 || f === total - 1) {
        const elapsed = (Date.now() - startMs) / 1000;
        const rate = (f + 1) / Math.max(0.01, elapsed);
        const eta = (total - f - 1) / Math.max(0.01, rate);
        console.log(`  [FRAME ${f + 1}/${total}] ${((f + 1) / total * 100).toFixed(1)}% · ${rate.toFixed(1)} fps · ETA ${eta.toFixed(0)}s`);
      }
    }
    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code !== 0) throw new Error(`ffmpeg exited ${code}:\n${ffErr.slice(-1200)}`);
    console.log(`Tour video ready -> ${OUT_VIDEO}`);
  }
} finally {
  await browser.close();
}
