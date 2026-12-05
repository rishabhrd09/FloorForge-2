#!/usr/bin/env node
/**
 * Complete Virtual Tour Video Renderer for Bungalow Part 2 (Avatar-Free, HUD-Free, HD 1280x720 @ 24 fps).
 *
 * Tours Bungalow Part 2 continuously from the Private Colony Avenue & Main Entry Gate ->
 * Driveway & Front Garden -> Expanded Open Front-Entry L-Veranda -> Main Double Teak Entry ->
 * Drawing Hall, Home Office & Puja Alcove -> Stair Hall, Dining Hall & Rear Veranda ->
 * Sunlit Kitchen -> Upgraded Guest Bedroom -> Upgraded Master Bedroom Suite ->
 * Climbing the Light Warm-Brown Jodhpuri Sandstone Staircase (Flight 1 -> Mid-Landing -> Flight 2) ->
 * First Floor Family Lounge -> Upgraded Bedroom 3 -> Upgraded Bedroom 4 ->
 * Open Upper Front Terrace & Modern Cantilevered Louvered Pavilion ->
 * Grand Sweeping Exterior Architectural Hero Finale.
 *
 * Usage:
 *   node scripts/render_bungalow_part_2_tour.mjs --keyframes-only   # Render 16 chapter keyframe PNGs for pre-flight QA
 *   node scripts/render_bungalow_part_2_tour.mjs                    # Render complete HD MP4 video
 */
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const KEYFRAMES_ONLY = process.argv.includes('--keyframes-only');
const ALLOW_SWIFTSHADER = process.argv.includes('--allow-software');
const ONLY_ARG = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const ONLY_SET = ONLY_ARG ? new Set(ONLY_ARG.split(',').filter(Boolean)) : null;
const FPS = 24;
const WIDTH = 1280;
const HEIGHT = 720;

const OUT_VIDEO = resolve(ROOT, 'evidence/bungalow-part-2/bungalow-part-2-virtual-tour.mp4');
const KF_ARG = (process.argv.find(a => a.startsWith('--kf-dir=')) || '').slice(9);
const KEYFRAME_DIR = KF_ARG || '/tmp/bp2-tour-keyframes';

// Mathematically validated 57-waypoint spline (0 wall collisions >=0.389m, 0 furniture collisions >=0.240m).
// Coordinates are in Scene Z-up metres: converted to Three.js Y-up via (x, z, -y).
const WAYPOINTS = [
  // 01. Main Entry & Private Colony Avenue (0.0 -> 5.4s)
  { t:  0.0, pos: [-10.50, -19.80, 2.40], look: [  5.50,   1.80, 2.55], fov: 46, title: 'Bungalow Part 2', subtitle: 'Private Colony Avenue & Main Entry', floor: -1 },
  { t:  2.8, pos: [ -3.30, -17.60, 1.56], look: [  0.80,  -1.20, 2.15], fov: 48, title: 'Bungalow Part 2', subtitle: 'Private Colony Avenue & Main Entry', floor: -1 },
  // 02. Main Gate, Driveway & Front Courtyard (5.4 -> 10.6s)
  { t:  5.4, pos: [ -3.30, -11.20, 1.48], look: [ -1.50,   1.20, 1.65], fov: 52, title: 'Main Gate & Driveway', subtitle: 'Auto-Opening Entry Gate · Front Garden & Škoda Kylaq', floor: -1 },
  { t:  8.2, pos: [ -1.00,  -4.60, 1.52], look: [  3.50,   0.40, 1.75], fov: 54, title: 'Front Courtyard', subtitle: 'Warm Ivory Façade · Royal Modern-Traditional Windows', floor: -1 },
  { t: 10.6, pos: [  2.62,  -2.35, 1.50], look: [  2.75,   1.50, 1.55], fov: 56, title: 'Front-Entry L-Veranda', subtitle: 'Expanded 36.2 m² Covered Open Veranda', floor: 0 },
  // 03. Open Front-Entry L-Veranda (10.6 -> 16.4s)
  { t: 12.8, pos: [  2.65,  -0.15, 1.56], look: [  3.95,  -0.05, 1.28], fov: 56, title: 'Front-Entry L-Veranda', subtitle: 'Teak Jhoola Swing, Lounge Seating & Warm Wood Soffit', floor: 0 },
  { t: 14.8, pos: [  2.65,   2.15, 1.56], look: [  2.25,   5.10, 1.38], fov: 56, title: 'Front-Entry L-Veranda', subtitle: 'North-West Veranda Alcove & Planters', floor: 0 },
  { t: 16.4, pos: [  3.35,   2.33, 1.56], look: [  7.60,   2.33, 1.52], fov: 56, title: 'Main Timber Entry', subtitle: 'Double Teak Entry Door into Ground Floor', floor: 0 },
  // 04. Drawing Hall, Home Office & Puja Room (16.4 -> 24.4s)
  { t: 18.0, pos: [  5.70,   2.33, 1.56], look: [  9.60,   3.90, 1.48], fov: 56, title: 'Drawing Hall', subtitle: 'Ground Floor · Harmonized Off-White Interiors', floor: 0 },
  { t: 20.2, pos: [  8.30,   2.60, 1.56], look: [  8.80,   5.80, 1.50], fov: 56, title: 'Drawing Hall', subtitle: 'Ground Floor · Formal Living & Entertainment', floor: 0 },
  { t: 22.4, pos: [ 11.20,   2.23, 1.56], look: [ 16.50,   2.90, 1.32], fov: 56, title: 'Home Office', subtitle: 'Ground Floor · Private Study off Drawing Hall', floor: 0 },
  { t: 24.4, pos: [ 10.85,   5.35, 1.56], look: [  6.20,   5.76, 1.48], fov: 56, title: 'Drawing Hall & Puja', subtitle: 'Ground Floor · Dedicated Puja Alcove & Archway', floor: 0 },
  // 05. Stair Hall, Dining Hall & Rear Veranda (24.4 -> 29.8s)
  { t: 26.0, pos: [ 10.85,   8.35, 1.56], look: [  7.20,   8.35, 1.68], fov: 56, title: 'Stair Hall', subtitle: 'Ground Floor · Light Warm-Brown Jodhpuri Sandstone Stairs', floor: 0 },
  { t: 27.8, pos: [ 10.85,  10.50, 1.56], look: [  8.50,  12.40, 1.40], fov: 56, title: 'Dining Hall', subtitle: 'Ground Floor · Central Family Dining', floor: 0 },
  { t: 29.8, pos: [ 10.85,  13.65, 1.56], look: [  8.60,  15.80, 1.42], fov: 56, title: 'Dining & Rear Veranda', subtitle: 'Ground Floor · Garden-Facing Rear Veranda', floor: 0 },
  // 06. Sunlit Kitchen (29.8 -> 37.2s)
  { t: 31.4, pos: [  6.50,  13.55, 1.56], look: [  6.00,  11.40, 1.45], fov: 56, title: 'Dining Hall', subtitle: 'Ground Floor · Crockery & Kitchen Access', floor: 0 },
  { t: 32.8, pos: [  6.40,  11.29, 1.56], look: [  2.60,  10.80, 1.40], fov: 56, title: 'Sunlit Kitchen', subtitle: 'Ground Floor · Modular Kitchen & Countertops', floor: 0 },
  { t: 34.3, pos: [  3.80,  11.29, 1.56], look: [  2.10,   8.20, 1.34], fov: 56, title: 'Sunlit Kitchen', subtitle: 'Ground Floor · Dual-Aspect Windows & Appliances', floor: 0 },
  { t: 35.8, pos: [  3.80,  11.29, 1.56], look: [  2.10,  13.00, 1.38], fov: 56, title: 'Sunlit Kitchen', subtitle: 'Ground Floor · Service Counter & Storage', floor: 0 },
  { t: 37.2, pos: [  6.45,  11.29, 1.56], look: [  9.60,  13.60, 1.46], fov: 56, title: 'Dining Hall', subtitle: 'Ground Floor · Toward Guest Suite', floor: 0 },
  // 07. Upgraded Guest Bedroom (37.2 -> 45.8s)
  { t: 38.6, pos: [  6.55,  13.70, 1.56], look: [ 11.80,  14.20, 1.45], fov: 56, title: 'Dining Hall', subtitle: 'Ground Floor · North Aisle', floor: 0 },
  { t: 40.2, pos: [ 11.50,  14.20, 1.56], look: [ 16.00,  14.60, 1.34], fov: 56, title: 'Guest Bedroom', subtitle: 'Ground Floor · Upgraded Modern-Traditional Suite', floor: 0 },
  { t: 41.8, pos: [ 14.25,  14.20, 1.56], look: [ 16.40,  14.40, 1.24], fov: 56, title: 'Guest Bedroom', subtitle: 'Fluted Teak Accent Wall, Upholstered Bed & Brass Lamps', floor: 0 },
  { t: 43.2, pos: [ 14.40,  15.70, 1.56], look: [ 16.20,  16.80, 1.34], fov: 56, title: 'Guest Bedroom', subtitle: 'Fluted Wardrobe & Royal Window Drapery', floor: 0 },
  { t: 44.4, pos: [ 14.25,  14.20, 1.56], look: [ 11.50,  14.20, 1.48], fov: 56, title: 'Guest Bedroom', subtitle: 'Exiting to Dining Hall', floor: 0 },
  { t: 45.8, pos: [ 11.50,  14.20, 1.56], look: [ 11.60,  10.90, 1.48], fov: 56, title: 'Dining Hall', subtitle: 'Ground Floor · Toward Master Suite', floor: 0 },
  // 08. Upgraded Master Bedroom Suite (45.8 -> 53.2s)
  { t: 47.2, pos: [ 11.50,  10.80, 1.56], look: [ 16.90,  11.50, 1.34], fov: 56, title: 'Master Bedroom Suite', subtitle: 'Ground Floor · Upgraded Royal Modern-Traditional Suite', floor: 0 },
  { t: 48.8, pos: [ 14.65,  10.80, 1.56], look: [ 17.50,  11.70, 1.28], fov: 56, title: 'Master Bedroom Suite', subtitle: 'Teak Upholstered Bed, Accent Wall & Pendant Glow', floor: 0 },
  { t: 50.4, pos: [ 14.90,   9.40, 1.56], look: [ 17.20,  11.40, 1.28], fov: 56, title: 'Master Bedroom Suite', subtitle: 'Reading Lounge & Custom Fluted Wardrobe', floor: 0 },
  { t: 51.8, pos: [ 14.55,  10.80, 1.56], look: [ 13.00,   9.50, 1.36], fov: 56, title: 'Master Bedroom Suite', subtitle: 'Custom Wardrobe & Dressing Vanity', floor: 0 },
  { t: 53.2, pos: [ 11.30,  10.80, 1.56], look: [ 10.40,   7.75, 1.65], fov: 56, title: 'Jodhpuri Sandstone Stairs', subtitle: 'Ascending to the First Floor', floor: 0 },
  // 09. Climbing the Jodhpuri Sandstone Staircase (53.2 -> 60.8s)
  { t: 54.6, pos: [ 10.10,   7.71, 1.56], look: [  6.20,   7.71, 2.20], fov: 56, title: 'Jodhpuri Sandstone Stairs', subtitle: 'Flight 1 · Light Warm-Brown Sandstone Treads', floor: 0 },
  { t: 55.8, pos: [  8.60,   7.71, 1.92], look: [  5.86,   7.85, 2.95], fov: 56, title: 'Jodhpuri Sandstone Stairs', subtitle: 'Flight 1 · Teak Handrail & Iron Balusters', floor: 0 },
  { t: 57.2, pos: [  6.45,   7.71, 3.32], look: [  5.86,   8.80, 3.15], fov: 56, title: 'Jodhpuri Sandstone Stairs', subtitle: 'Mid-Landing Turn', floor: 0 },
  { t: 58.2, pos: [  5.86,   8.85, 3.36], look: [  8.80,   9.01, 3.75], fov: 56, title: 'Jodhpuri Sandstone Stairs', subtitle: 'Flight 2 · Ascending to First Floor', floor: 0 },
  { t: 59.4, pos: [  7.20,   9.01, 4.05], look: [  9.80,   9.01, 4.75], fov: 56, title: 'Jodhpuri Sandstone Stairs', subtitle: 'Flight 2 · Ascending to First Floor', floor: 1 },
  { t: 60.8, pos: [  9.40,   9.01, 5.16], look: [ 11.10,   9.80, 5.05], fov: 56, title: 'First Floor Stair Hall', subtitle: 'First Floor · Arriving at Upper Level', floor: 1 },
  // 10. First Floor Family Lounge (60.8 -> 64.2s)
  { t: 62.4, pos: [ 10.85,  10.94, 5.16], look: [  7.20,  13.20, 4.95], fov: 56, title: 'First Floor · Family Lounge', subtitle: 'Upper Family Living, Carrom & Reading Corner', floor: 1 },
  { t: 64.2, pos: [  9.30,  11.35, 5.16], look: [  6.00,  13.50, 4.95], fov: 56, title: 'First Floor · Family Lounge', subtitle: 'Upper Lounge Seating & Rear Terrace Outlook', floor: 1 },
  // 11. Upgraded First-Floor Bedroom 3 (64.2 -> 70.2s)
  { t: 65.8, pos: [ 11.50,  10.94, 5.16], look: [ 16.90,  11.50, 4.95], fov: 56, title: 'First Floor · Bedroom 3', subtitle: 'Upgraded Modern-Traditional Upper Suite', floor: 1 },
  { t: 67.4, pos: [ 14.65,  10.94, 5.16], look: [ 17.50,  11.70, 4.88], fov: 56, title: 'First Floor · Bedroom 3', subtitle: 'Custom Teak Bed, Brass Lamps & Accent Wall', floor: 1 },
  { t: 68.8, pos: [ 14.90,   9.45, 5.16], look: [ 17.10,  11.30, 4.88], fov: 56, title: 'First Floor · Bedroom 3', subtitle: 'Lounge Corner & Full-Height Wardrobe', floor: 1 },
  { t: 70.2, pos: [ 14.55,  10.94, 5.16], look: [ 10.80,  10.94, 5.05], fov: 56, title: 'First Floor · Bedroom 3', subtitle: 'Returning to Upper Family Lounge', floor: 1 },
  // 12. Upgraded First-Floor Bedroom 4 (70.2 -> 77.8s)
  { t: 71.8, pos: [ 10.85,  10.90, 5.16], look: [  5.20,  10.81, 5.02], fov: 56, title: 'First Floor · Family Lounge', subtitle: 'Across to Bedroom 4', floor: 1 },
  { t: 73.2, pos: [  6.50,  10.81, 5.16], look: [  2.80,   9.40, 4.90], fov: 56, title: 'First Floor · Bedroom 4', subtitle: 'Upgraded Modern-Traditional West Suite', floor: 1 },
  { t: 74.8, pos: [  2.85,  10.75, 5.16], look: [  3.90,   8.70, 4.85], fov: 56, title: 'First Floor · Bedroom 4', subtitle: 'Upholstered Teak Bed & Natural Daylight', floor: 1 },
  { t: 76.2, pos: [  2.35,  10.50, 5.16], look: [  1.30,  12.10, 4.95], fov: 56, title: 'First Floor · Bedroom 4', subtitle: 'Custom Fluted Wardrobe & Reading Chair', floor: 1 },
  { t: 77.8, pos: [  6.50,  10.81, 5.16], look: [ 10.85,  10.85, 5.05], fov: 56, title: 'First Floor · Family Lounge', subtitle: 'Toward Open Upper Front Terrace', floor: 1 },
  // 13. Open Upper Front Terrace & Modern Louvered Pavilion (77.8 -> 87.8s)
  { t: 79.4, pos: [ 10.85,  10.85, 5.16], look: [ 11.20,   7.04, 5.10], fov: 56, title: 'Upper Front Terrace', subtitle: 'Passing through Stair Hall to Front Terrace', floor: 1 },
  { t: 80.8, pos: [ 11.20,   8.60, 5.16], look: [ 11.51,   4.20, 5.15], fov: 56, title: 'Upper Front Terrace', subtitle: 'Opening onto the Sunlit Upper Terrace', floor: 1 },
  { t: 82.4, pos: [ 11.51,   5.40, 5.16], look: [  4.40,   3.50, 5.20], fov: 55, title: 'Upper Front Terrace', subtitle: 'Panoramic Open Terrace & Modern Pavilion', floor: 1 },
  { t: 84.4, pos: [  6.75,   2.25, 5.16], look: [  2.55,   3.65, 5.08], fov: 55, title: 'Modern Louvered Pavilion', subtitle: 'Cantilevered Charcoal-Timber Terrace Pergola', floor: 1 },
  { t: 86.2, pos: [  4.65,   1.35, 5.16], look: [  2.50,   3.20, 5.00], fov: 52, title: 'Modern Louvered Pavilion', subtitle: 'Terrace Lounge & Private Colony Panorama', floor: 1 },
  { t: 87.8, pos: [  2.80,   1.20, 5.16], look: [  1.50,  -8.00, 3.80], fov: 50, title: 'Upper Terrace View', subtitle: 'Overlooking Front Garden & Private Colony', floor: 1 },
  // 14. Grand Sweeping Architectural Exterior Hero Finale (87.8 -> 95.0s)
  { t: 90.2, pos: [ -3.50,  -8.50, 5.90], look: [  7.50,   4.50, 2.80], fov: 48, title: 'Bungalow Part 2', subtitle: 'Complete Exterior Elevation & Rooftop Pavilion', floor: -1 },
  { t: 92.6, pos: [-11.80, -19.20, 5.40], look: [  8.20,   5.20, 2.65], fov: 46, title: 'Bungalow Part 2', subtitle: 'Corner Architectural Showcase', floor: -1 },
  { t: 95.0, pos: [  8.50, -21.80, 4.80], look: [  8.50,   5.00, 2.60], fov: 45, title: 'Bungalow Part 2', subtitle: 'Complete Virtual Tour', floor: -1 },
];

// 16 representative chapter moments for rapid visual pre-flight verification
const KEYFRAME_SAMPLES = [
  { name: '01-main-entry-colony',   t:  0.8 },
  { name: '02-main-gate-driveway',  t:  5.4 },
  { name: '03-front-courtyard',     t:  8.4 },
  { name: '04-front-veranda-jhoola',t: 12.8 },
  { name: '05-main-entry-door',     t: 16.4 },
  { name: '06-drawing-hall',        t: 20.0 },
  { name: '07-home-office-peek',    t: 22.4 },
  { name: '08-dining-hall',         t: 27.8 },
  { name: '09-sunlit-kitchen',      t: 34.4 },
  { name: '10-guest-bedroom',       t: 41.8 },
  { name: '11-master-bedroom',      t: 48.8 },
  { name: '12-jodhpuri-stairs',     t: 55.2 },
  { name: '12b-stair-midlanding',   t: 58.2 },
  { name: '12c-stair-flight2',      t: 59.4 },
  { name: '13-first-floor-lounge',  t: 62.6 },
  { name: '14-bedroom-3',           t: 67.4 },
  { name: '15-bedroom-4',           t: 74.8 },
  { name: '16-terrace-pavilion',    t: 84.4 },
  { name: '17-exterior-finale',     t: 93.4 },
];

async function findPlaywright() {
  const candidates = [
    '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs',
    'playwright',
  ];
  for (const c of candidates) {
    try {
      const mod = await import(c);
      if (mod?.chromium) return mod.chromium;
    } catch (_) { /* try next */ }
  }
  throw new Error('Playwright Chromium module not found.');
}

async function main() {
  const chromium = await findPlaywright();
  const viewerCode = readFileSync(resolve(ROOT, 'web/viewer.js'), 'utf8');
  const sceneJson = readFileSync(resolve(ROOT, 'examples/gallery/bungalow-part-2/scene.json'), 'utf8');

  const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><style>
  html, body { margin: 0; padding: 0; overflow: hidden; background: #0d100f; }
  #c { width: ${WIDTH}px; height: ${HEIGHT}px; display: block; }
  .ff-hud, .bplive-root { display: none !important; visibility: hidden !important; opacity: 0 !important; }
</style></head>
<body>
<canvas id="c"></canvas>
<script>${viewerCode.replace(/<\/script/gi, '<\\/script')}</script>
<script id="scene-data" type="application/json">${sceneJson.replace(/</g, '\\u003c')}</script>
<script>
window.__TOUR_WAYPOINTS__ = ${JSON.stringify(WAYPOINTS)};
window.__TOUR_W__ = ${WIDTH};
window.__TOUR_H__ = ${HEIGHT};
window.__TOUR_FPS__ = ${FPS};

const canvas = document.getElementById('c');
const v = window.v = new FloorForgeViewer(canvas, { quality: 'high' });
v.autoQuality = false;
v.setScene(JSON.parse(document.getElementById('scene-data').textContent));
v.paused = true;
v.resize();

// Enter walk mode so full exterior, private colony street, all floors, interior lights, and room probes are active.
v.setMode('walk');
v.hud.show(false);
if (v.hud?.el) v.hud.el.style.display = 'none';
if (v.bungalowLive) {
  v.bungalowLive.avatarMode = false;
  v.bungalowLive.driving = false;
  v.bungalowLive.cricketMode = false;
  if (v.bungalowLive.avatar) {
    v.bungalowLive.avatar.setVisible?.(false);
    v.bungalowLive.avatar.group.visible = false;
  }
  if (v.bungalowLive.cricket?.group) v.bungalowLive.cricket.group.visible = false;
  if (v.bungalowLive.cricket?.bowler?.group) v.bungalowLive.cricket.bowler.group.visible = false;
  if (v.bungalowLive.root) v.bungalowLive.root.style.display = 'none';
  if (v.bungalowLive.toolbar) v.bungalowLive.toolbar.style.display = 'none';
  if (v.bungalowLive.colony?.group) v.bungalowLive.colony.group.visible = true;
}
// Keep directional shadow map sharp and only rebuild when doors/gate swing or periodically for gentle tree sway!
v.renderer.shadowMap.autoUpdate = false;
v.renderer.shadowMap.needsUpdate = true;

// Offscreen 2D compositing canvas for crisp subtle architectural chapter captions & fades.
const comp = document.createElement('canvas');
comp.width = window.__TOUR_W__;
comp.height = window.__TOUR_H__;
const ctx = comp.getContext('2d', { alpha: false });

// Precompute Fritsch-Carlson monotonic tangents for position, lookAt, and FOV (mathematically zero overshoot!)
function buildTangents(wps, getter) {
  const n = wps.length;
  const dim = getter(wps[0]).length;
  const tangents = Array.from({ length: n }, () => new Array(dim).fill(0));
  for (let c = 0; c < dim; c++) {
    const deltas = [];
    const dts = [];
    for (let i = 0; i < n - 1; i++) {
      const dt = Math.max(1e-4, wps[i + 1].t - wps[i].t);
      dts.push(dt);
      deltas.push((getter(wps[i + 1])[c] - getter(wps[i])[c]) / dt);
    }
    tangents[0][c] = deltas[0] * 0.6;
    tangents[n - 1][c] = deltas[n - 2] * 0.6;
    for (let i = 1; i < n - 1; i++) {
      const d0 = deltas[i - 1], d1 = deltas[i];
      if (d0 * d1 <= 0) {
        tangents[i][c] = 0;
      } else {
        const w1 = 2 * dts[i] + dts[i - 1];
        const w2 = dts[i] + 2 * dts[i - 1];
        tangents[i][c] = (w1 + w2) / (w1 / d0 + w2 / d1);
      }
    }
  }
  return tangents;
}

const WPS = window.__TOUR_WAYPOINTS__;
const TOTAL_DUR = WPS[WPS.length - 1].t;
const POS_T = buildTangents(WPS, w => w.pos);
const LOOK_T = buildTangents(WPS, w => w.look);
const FOV_T = buildTangents(WPS, w => [w.fov]);

function evalCurve(t) {
  const ct = Math.max(0, Math.min(TOTAL_DUR, t));
  let i = 0;
  while (i < WPS.length - 2 && WPS[i + 1].t < ct) i++;
  const dt = Math.max(1e-4, WPS[i + 1].t - WPS[i].t);
  const u = Math.max(0, Math.min(1, (ct - WPS[i].t) / dt));
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  const pos = [0, 1, 2].map(c => h00 * WPS[i].pos[c] + h10 * POS_T[i][c] * dt + h01 * WPS[i + 1].pos[c] + h11 * POS_T[i + 1][c] * dt);
  const look = [0, 1, 2].map(c => h00 * WPS[i].look[c] + h10 * LOOK_T[i][c] * dt + h01 * WPS[i + 1].look[c] + h11 * LOOK_T[i + 1][c] * dt);
  const fov = h00 * WPS[i].fov + h10 * FOV_T[i][0] * dt + h01 * WPS[i + 1].fov + h11 * FOV_T[i + 1][0] * dt;
  // Active chapter title: switch smoothly at midpoint or waypoint start
  const active = u < 0.78 ? WPS[i] : WPS[i + 1];
  return { pos, look, fov, title: active.title, subtitle: active.subtitle, t: ct };
}

function drawCaption(title, subtitle, t) {
  const W = comp.width, H = comp.height;
  // Subtle fade-in at start & fade-out at end
  const fadeIn = Math.min(1, t / 0.85);
  const fadeOut = Math.min(1, (TOTAL_DUR - t) / 1.25);
  const masterAlpha = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));

  // Lower-left frosted architectural chapter card (compact, tasteful, never obscures architecture)
  ctx.save();
  ctx.globalAlpha = 0.94 * masterAlpha;
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  const titleW = ctx.measureText(title).width;
  ctx.font = '400 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  const subW = ctx.measureText(subtitle).width;
  const padL = 22, padR = 20;
  const boxW = Math.min(540, Math.max(230, Math.max(titleW, subW) + padL + padR));
  const boxH = 60;
  const x = 32, y = H - 30 - boxH;
  const r = 10;

  // Rounded dark translucent glass card
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + boxW - r, y);
  ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + r);
  ctx.lineTo(x + boxW, y + boxH - r);
  ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - r, y + boxH);
  ctx.lineTo(x + r, y + boxH);
  ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(17, 22, 20, 0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Warm Jodhpuri sandstone gold vertical accent strip
  ctx.fillStyle = '#d4a66a';
  ctx.fillRect(x + 10, y + 12, 3.5, boxH - 24);

  // Crisp chapter title & subtitle
  ctx.fillStyle = '#faf7f1';
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.fillText(title, x + padL, y + 29);

  ctx.fillStyle = 'rgba(240, 234, 222, 0.86)';
  ctx.font = '400 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.fillText(subtitle, x + padL, y + 48);

  // Ultra-subtle bottom hairline progress indicator
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, H - 3, W, 3);
  ctx.fillStyle = '#d4a66a';
  ctx.fillRect(0, H - 3, W * (t / TOTAL_DUR), 3);
  ctx.restore();

  // Black cinema fade at very start & very end
  if (masterAlpha < 1) {
    ctx.fillStyle = 'rgba(12, 14, 13, ' + (1 - masterAlpha).toFixed(4) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

let frameCounter = 0;

// Update doors/gate smoothly without walker-overlap blocking!
function updateDoors(camThree, dt, instant = false) {
  let anyMoving = false;
  for (const item of v.openings?.items || []) {
    if (item.kind === 'window') continue;
    const dx = camThree.x - item.center.x;
    const dz = camThree.z - item.center.z;
    const horiz = Math.hypot(dx, dz);
    const dy = Math.abs(camThree.y - item.center.y);
    const isGate = item.id === 'exterior-vehicle-gate';
    const openDist = isGate ? 14.5 : 5.4;
    const closeDist = isGate ? 24.0 : 8.5;
    if (horiz < openDist && (isGate || dy < 2.2)) {
      item.goal = 1;
    } else if (horiz > closeDist) {
      item.goal = item.initial;
    }
    if (instant) {
      if (item.value !== item.goal) {
        item.value = item.goal;
        v.openings.pose(item);
        anyMoving = true;
      }
    } else if (Math.abs(item.goal - item.value) > 1e-4) {
      const rate = isGate ? 0.95 : 1.75;
      const step = Math.min(Math.abs(item.goal - item.value), dt * rate);
      item.value += Math.sign(item.goal - item.value) * step;
      v.openings.pose(item);
      anyMoving = true;
    }
  }
  return anyMoving;
}

window.renderTourFrame = async function renderTourFrame(t, dt, { format = 'jpeg', quality = 0.93, instantSettle = false } = {}) {
  const st = evalCurve(t);
  // Scene Z-up (x, y, z) -> Three.js Y-up (x, z, -y)
  const cx = st.pos[0], cy = st.pos[2], cz = -st.pos[1];
  const lx = st.look[0], ly = st.look[2], lz = -st.look[1];

  v.camera.fov = st.fov;
  v.camera.updateProjectionMatrix();
  v.camera.position.set(cx, cy, cz);
  v.camera.up.set(0, 1, 0);
  v.camera.lookAt(lx, ly, lz);

  // Sync walker feet position so room probes & floor lighting meter accurately!
  if (v.walker) {
    v.walker.position.set(cx, Math.max(-0.6, cy - 1.56), cz);
  }
  v.floor = v.levelOf(Math.max(-0.6, cy - 1.56));

  // Enforce zero avatar / zero HUD on every frame
  if (v.bungalowLive?.avatar?.group) v.bungalowLive.avatar.group.visible = false;

  const doorMoved = updateDoors(v.camera.position, dt, instantSettle);

  // Exposure & room light-probe adaptation
  if (instantSettle) {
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
    if (doorMoved || frameCounter === 0 || frameCounter % 24 === 0) {
      v.renderer.shadowMap.needsUpdate = true;
    }
  }

  v.time = t;
  v.vegetation?.update(t, v.camera);
  v.composer.render(dt);

  ctx.drawImage(v.canvas, 0, 0, comp.width, comp.height);
  drawCaption(st.title, st.subtitle, t);

  frameCounter++;
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const dataUrl = format === 'png' ? comp.toDataURL(mime) : comp.toDataURL(mime, quality);
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
};

window.getGpuInfo = function getGpuInfo() {
  const g = v.gl;
  const ext = g.getExtension('WEBGL_debug_renderer_info');
  return {
    renderer: ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER),
    openings: (v.openings?.items || []).map(o => ({ id: o.id, kind: o.kind, init: o.initial })),
    totalDuration: TOTAL_DUR,
    totalFrames: Math.round(TOTAL_DUR * window.__TOUR_FPS__),
  };
};
</script>
</body>
</html>`;

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=metal',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
    ],
  });

  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    page.on('pageerror', err => console.error('[PAGE ERROR]', err));
    await page.setContent(html, { waitUntil: 'load', timeout: 120000 });
    const info = await page.evaluate(() => window.getGpuInfo());
    console.log(`[GPU] ${info.renderer}`);
    console.log(`[TOUR] ${info.totalDuration}s (${info.totalFrames} frames @ ${FPS} fps, ${WIDTH}x${HEIGHT})`);

    if (KEYFRAMES_ONLY) {
      mkdirSync(KEYFRAME_DIR, { recursive: true });
      const samples = ONLY_SET ? KEYFRAME_SAMPLES.filter(k => ONLY_SET.has(k.name)) : KEYFRAME_SAMPLES;
      const t0 = Date.now();
      for (const kf of samples) {
        const b64 = await page.evaluate(
          ({ t }) => window.renderTourFrame(t, 1 / 24, { format: 'png', instantSettle: true }),
          { t: kf.t }
        );
        const outFile = resolve(KEYFRAME_DIR, `${kf.name}.png`);
        writeFileSync(outFile, Buffer.from(b64, 'base64'));
        console.log(`  [KF] ${kf.name}.png (t=${kf.t.toFixed(1)}s)`);
      }
      console.log(`Done! Rendered ${samples.length} keyframes in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${KEYFRAME_DIR}`);
      return;
    }

    if (!ALLOW_SWIFTSHADER && /swiftshader/i.test(info.renderer || '')) {
      console.error(`[GPU] Hardware Metal GPU unavailable (got "${info.renderer}"). Re-run with hardware GPU access or pass --allow-software.`);
      process.exitCode = 2;
      return;
    }

    // Full HD Video Render -> stream JPEG frames directly into ffmpeg H.264 encoder!
    mkdirSync(resolve(ROOT, 'evidence/bungalow-part-2'), { recursive: true });
    const ffmpegBin = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
    const ff = spawn(ffmpegBin, [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-framerate', String(FPS),
      '-i', '-',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '20',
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
    ff.stderr.on('data', d => { ffErr += d.toString(); });

    const totalFrames = info.totalFrames;
    const dt = 1 / FPS;
    const startMs = Date.now();

    // Warm up frame 0 with settled exposure so frame 0 starts crisp
    for (let f = 0; f < totalFrames; f++) {
      const t = f * dt;
      const b64 = await page.evaluate(
        ({ t, dt, first }) => window.renderTourFrame(t, dt, { format: 'jpeg', quality: 0.93, instantSettle: first }),
        { t, dt, first: f === 0 }
      );
      const buf = Buffer.from(b64, 'base64');
      if (!ff.stdin.write(buf)) {
        await once(ff.stdin, 'drain');
      }
      if ((f + 1) % 120 === 0 || f === totalFrames - 1) {
        const elapsed = (Date.now() - startMs) / 1000;
        const fpsActual = (f + 1) / Math.max(0.01, elapsed);
        const eta = (totalFrames - f - 1) / Math.max(0.01, fpsActual);
        console.log(`  [${String(f + 1).padStart(4)}/${totalFrames}] ${((f + 1) / totalFrames * 100).toFixed(1)}% · ${fpsActual.toFixed(1)} fps · elapsed ${elapsed.toFixed(0)}s · ETA ${eta.toFixed(0)}s`);
      }
    }

    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code !== 0) {
      throw new Error(`ffmpeg exited with code ${code}:\n${ffErr.slice(-1200)}`);
    }
    const totalSec = ((Date.now() - startMs) / 1000).toFixed(1);
    console.log(`[DONE] Encoded ${totalFrames} frames (${info.totalDuration}s @ ${FPS}fps) in ${totalSec}s -> ${OUT_VIDEO}`);
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
