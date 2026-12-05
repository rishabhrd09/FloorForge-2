// Capture front, corner, veranda close-up, golden-hour, street, aerial renders and gallery thumbnail
// for Bungalow Part 2 directly from the real FloorForge WebGL viewer (web/viewer.js + scene.json).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
);

const OUT_DIR = resolve(ROOT, 'evidence/bungalow-part-2');
const THUMB_PATH = resolve(ROOT, 'examples/gallery/thumbnails/bungalow-part-2.png');
const SCENE_PATH = resolve(ROOT, 'examples/gallery/bungalow-part-2/scene.json');
const VIEWER_PATH = resolve(ROOT, 'web/viewer.js');

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(dirname(THUMB_PATH), { recursive: true });

const W = 1600;
const H = 1000;

const htmlFor = (viewerCode, sceneJson, width, height) => `<!doctype html><html><head><meta charset="utf-8"></head>
<body style="margin:0;background:#1e2220">
<div style="position:relative;width:${width}px;height:${height}px">
  <canvas id="c" tabindex="0" style="width:100%;height:100%;display:block;outline:none"></canvas>
</div>
<script>${viewerCode.replace(/<\/script/gi, '<\\/script')}</script>
<script id="scene" type="application/json">${sceneJson.replace(/</g, '\\u003c')}</script>
<script>
window.__errors = [];
addEventListener('error', (e) => window.__errors.push(String(e.message)));
const sceneData = JSON.parse(document.getElementById('scene').textContent);
const v = window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'high' });
v.frameInsets = { top: 0, bottom: 0, left: 0, right: 0 };
v.setScene(sceneData);
v.hud?.setLocked?.(true);
v.paused = true;

// Helper to set orbit camera from FloorForge Z-up plan metres (x, y, z) -> Three.js Y-up (x, z, -y).
window.setOrbit = (eye, target, fov = 46) => {
  v.setMode('solid');
  v.fitHeld = null;
  v.zoomAnim = null;
  v.controls.autoRotate = false;
  v.camera.fov = fov;
  v.camera.updateProjectionMatrix();
  v.camera.position.set(eye[0], eye[2], -eye[1]);
  v.controls.target.set(target[0], target[2], -target[1]);
  v.controls.update();
  v.dirty = true;
};

// Helper to set walk-mode interior eye-level camera from FloorForge Z-up plan metres.
window.setInterior = (eye, target, fov = 66) => {
  v.setMode('walk');
  v.paused = true;
  v.fitHeld = null;
  v.zoomAnim = null;
  v.walker.teleport(v.walker.position.clone().set(eye[0], eye[2] >= 3.2 ? 3.6 : 0.0, -eye[1]));
  v.walker.update(1 / 60, { forward: 0, strafe: 0 });
  v.hudUpdate?.();
  v.camera.fov = fov;
  v.camera.updateProjectionMatrix();
  v.camera.position.set(eye[0], eye[2], -eye[1]);
  v.camera.lookAt(target[0], target[2], -target[1]);
  v.dirty = true;
};

window.renderOnce = async () => {
  v.resize();
  v.adapt(30);
  v.updateProbe();
  if (v.env.probe && v.env.probe.statsReady) await v.env.probe.statsReady;
  v.adapt(30);
  v.vegetation?.update(v.time, v.camera);
  v.updateLights(true);
  v.composer.render(1 / 60);
};
</script></body></html>`;

const SHOTS = [
  {
    file: 'corner-exterior.png',
    label: 'SW Corner Hero Exterior (carport shade removed, royal windows/hoods, modern pergola, open veranda)',
    grade: 'day',
    mode: 'view',
    view: 'hero',
  },
  {
    file: 'front-exterior.png',
    label: 'Front Exterior Elevation (ground & first floor royal windows/hoods, open veranda, terrace pavilion)',
    grade: 'day',
    mode: 'orbit',
    eye: [9.2, -12.8, 2.45],
    target: [9.3, 1.5, 2.9],
    fov: 62,
  },
  {
    file: 'front-veranda-closeup.png',
    label: 'Front-Entry Veranda Close-up (jhoola, lounge chairs, coffee table, console, planters, open NW alcove)',
    grade: 'day',
    mode: 'orbit',
    eye: [2.45, -7.2, 1.72],
    target: [2.68, 1.2, 1.48],
    fov: 52,
  },
  {
    file: 'west-driveway-veranda.png',
    label: 'West Driveway & L-Veranda (carport shade removed, veranda toilet removed, royal west windows)',
    grade: 'day',
    mode: 'orbit',
    eye: [-8.6, -3.6, 2.9],
    target: [2.2, 4.4, 2.2],
    fov: 50,
  },
  {
    file: 'terrace-pergola-closeup.png',
    label: 'Upper Terrace Pavilion & Royal Upper Windows Close-up',
    grade: 'day',
    mode: 'orbit',
    eye: [-4.8, -5.8, 6.2],
    target: [3.2, 4.4, 5.2],
    fov: 46,
  },
  {
    file: 'corner-se-exterior.png',
    label: 'SE Front-Right Corner Exterior (royal front & east windows/hoods, veranda)',
    grade: 'day',
    mode: 'orbit',
    eye: [16.4, -12.4, 3.6],
    target: [6.8, 2.2, 2.5],
    fov: 52,
  },
  {
    file: 'corner-golden.png',
    label: 'SW Corner Exterior at Golden Hour',
    grade: 'golden',
    mode: 'view',
    view: 'hero',
  },
  {
    file: 'corner-dusk.png',
    label: 'SW Corner Exterior at Blue Hour (warm veranda, pavilion & facade lighting)',
    grade: 'dusk',
    mode: 'view',
    view: 'hero',
  },
  {
    file: 'aerial.png',
    label: 'Aerial View',
    grade: 'day',
    mode: 'view',
    view: 'aerial',
  },
  {
    file: 'interior-stairs-jodhpuri.png',
    label: 'Interior Staircase (light warm-brown Jodhpuri sandstone stairs & off-white gallery walls)',
    grade: 'day',
    mode: 'interior',
    eye: [11.10, 8.48, 1.55],
    target: [7.00, 8.20, 1.72],
    fov: 66,
  },
  {
    file: 'interior-master-bedroom.png',
    label: 'Interior Master Bedroom (modern-traditional fluted teak & brass bed, bench, soft walls & lighting)',
    grade: 'day',
    mode: 'interior',
    eye: [13.85, 8.65, 1.55],
    target: [17.45, 11.95, 1.22],
    fov: 68,
  },
  {
    file: 'interior-master-wardrobe.png',
    label: 'Interior Master Bedroom Wardrobe & Vanity (built-in shaker-ivory & teak wardrobe, arched brass mirror)',
    grade: 'day',
    mode: 'interior',
    eye: [17.15, 9.60, 1.55],
    target: [13.00, 10.65, 1.32],
    fov: 70,
  },
  {
    file: 'interior-guest-bedroom.png',
    label: 'Interior Guest Bedroom (upgraded bed, built-in wardrobe replacing metal almirah, modern mist-white walls)',
    grade: 'day',
    mode: 'interior',
    eye: [13.35, 14.35, 1.55],
    target: [16.85, 15.55, 1.28],
    fov: 72,
  },
  {
    file: 'interior-bedroom-4.png',
    label: 'Interior First-Floor Bedroom 4 (upgraded modern-traditional suite)',
    grade: 'day',
    mode: 'interior',
    eye: [1.45, 11.45, 5.15],
    target: [4.45, 8.80, 4.78],
    fov: 68,
  },
  {
    file: 'interior-drawing-hall.png',
    label: 'Interior Drawing Hall (original furniture & layout preserved, refreshed modern walls & royal windows)',
    grade: 'day',
    mode: 'interior',
    eye: [6.00, 2.20, 1.58],
    target: [10.50, 4.80, 1.20],
    fov: 66,
  },
];

const viewerCode = readFileSync(VIEWER_PATH, 'utf8');
const sceneJson = readFileSync(SCENE_PATH, 'utf8');
const sceneMeta = JSON.parse(sceneJson);

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const results = [];
try {
  const tab = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await tab.setContent(htmlFor(viewerCode, sceneJson, W, H), { waitUntil: 'load', timeout: 300000 });

  for (const shot of SHOTS) {
    const t0 = Date.now();
    await tab.evaluate(async (s) => {
      window.v.setGrade(s.grade);
      if (s.mode === 'view') {
        window.v.setMode('solid');
        window.v.setView(s.view);
      } else if (s.mode === 'interior') {
        window.setInterior(s.eye, s.target, s.fov);
      } else {
        window.setOrbit(s.eye, s.target, s.fov);
      }
      await window.renderOnce();
    }, shot);
    const dest = join(OUT_DIR, shot.file);
    await tab.locator('#c').screenshot({ path: dest, timeout: 180000 });
    const secs = Number(((Date.now() - t0) / 1000).toFixed(2));
    console.log(`Captured ${shot.file} (${secs}s)`);
    results.push({ ...shot, path: `evidence/bungalow-part-2/${shot.file}`, seconds: secs });
  }

  // Capture 1000x625 Sample Gallery thumbnail (matching capture_sample_gallery.mjs dimensions).
  const thumbTab = await browser.newPage({ viewport: { width: 1000, height: 625 }, deviceScaleFactor: 1 });
  await thumbTab.setContent(htmlFor(viewerCode, sceneJson, 1000, 625), { waitUntil: 'load', timeout: 300000 });
  await thumbTab.evaluate(async () => {
    window.v.setGrade('day');
    window.v.setMode('solid');
    window.v.setView('hero');
    await window.renderOnce();
  });
  await thumbTab.locator('#c').screenshot({ path: THUMB_PATH, timeout: 180000 });
  console.log(`Captured thumbnail -> ${THUMB_PATH}`);
  await thumbTab.close();

  const pageErrors = await tab.evaluate(() => window.__errors || []);
  const allErrors = [...errors, ...pageErrors];
  writeFileSync(
    join(OUT_DIR, 'capture.json'),
    JSON.stringify({
      method: 'Headless Chromium through Playwright, software WebGL (SwiftShader), 1600x1000, high quality, using committed web/viewer.js and examples/gallery/bungalow-part-2/scene.json.',
      page: 'examples/gallery/bungalow-part-2/preview.html',
      planHash: sceneMeta.planHash,
      resolution: [W, H],
      thumbnail: 'examples/gallery/thumbnails/bungalow-part-2.png',
      errors: allErrors,
      shots: results,
    }, null, 2) + '\n',
    'utf8',
  );
  if (allErrors.length) {
    console.error('Viewer errors:', allErrors);
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
