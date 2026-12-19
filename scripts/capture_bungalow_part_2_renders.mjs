// Capture front, corner, veranda close-up, golden-hour, street, aerial renders and gallery thumbnail
// Pass --interiors to refresh only the named indoor views and retain all exterior shots.
// Optionally pass --before-windows path/to/previous/scene.json for matched comparison views.
// Images come directly from the real FloorForge WebGL viewer (web/viewer.js + scene.json).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ||
  resolve(process.env.HOME, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs')
);

const interiorsOnly = process.argv.includes('--interiors');
const beforeIndex = process.argv.indexOf('--before-windows');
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
v.autoQuality = false;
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
  const floor = Math.floor(eye[2] / sceneData.floor_height);
  v.floor = floor;
  v.walker.teleport(v.walker.position.clone().set(eye[0], floor * sceneData.floor_height, -eye[1]));
  v.walker.update(1 / 60, { forward: 0, strafe: 0 });
  v.hudUpdate?.();
  v.camera.fov = fov;
  v.camera.updateProjectionMatrix();
  v.camera.position.set(eye[0], eye[2], -eye[1]);
  v.camera.lookAt(target[0], target[2], -target[1]);
  v.indoor = v.isIndoors(v.camera.position) ? 1 : 0;
  v.metered = null;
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
  v.renderer.shadowMap.needsUpdate = true;
  v.composer.render(1 / 60);
};
</script></body></html>`;

const SHOTS = [
  {
    file: 'garden-elevation.png',
    label: 'Garden elevation · Drawing hall and office',
    grade: 'day', mode: 'orbit',
    eye: [10.55, -11.68, 1.06], target: [10.64, .115, 1.26], fov: 62,
  },
  {
    file: 'garden-evening.png',
    label: 'Garden windows · Evening',
    grade: 'dusk', mode: 'orbit',
    eye: [7.47, -8.83, 1.4], target: [11.81, .115, 2.11], fov: 54,
  },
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
];

const viewerCode = readFileSync(VIEWER_PATH, 'utf8');
const sceneJson = readFileSync(SCENE_PATH, 'utf8');
const sceneMeta = JSON.parse(sceneJson);
const roomShots = sceneMeta.presentation.cameraMenu.map(key => {
  const { label, position: eye, target, fov } = sceneMeta.cameras[key];
  return { file: 'interior-' + key + '.png', label, grade: 'day', mode: 'interior', eye, target, fov };
});
const windowShots = roomShots.filter(s => s.file.includes('window'));
const beforeScene = beforeIndex < 0 ? null : readFileSync(process.argv[beforeIndex + 1], 'utf8');
if (beforeScene && JSON.parse(beforeScene).planHash !== sceneMeta.planHash) throw new Error('Before and after plans differ');
const themeShots = sceneMeta.finishPresets.slice(1).flatMap(theme =>
  ['drawing-hall','family-lounge','office','master-bedroom'].map(key => {
    const { position: eye, target, fov, label } = sceneMeta.cameras[key];
    return { file: theme.id+'-'+key+'.png', label: label+' · '+theme.label, theme: theme.id,
      grade:'day', mode:'interior', eye, target, fov };
  }));
const reviewShots = [...roomShots, ...themeShots];
const previous = interiorsOnly ? JSON.parse(readFileSync(join(OUT_DIR, 'capture.json'), 'utf8')) : null;
if (previous && previous.planHash !== sceneMeta.planHash) throw new Error('Capture plan has changed');

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
});

const results = previous?.shots.filter(old => SHOTS.some(s => s.file === old.file)) || [];
try {
  const tab = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await tab.setContent(htmlFor(viewerCode, sceneJson, W, H), { waitUntil: 'load', timeout: 300000 });

  for (const shot of interiorsOnly ? reviewShots : [...SHOTS, ...reviewShots]) {
    const t0 = Date.now();
    const png = await tab.evaluate(async (s) => {
      if (s.theme && s.theme !== window.v.finishChoices['g-drawing']) {
        if (!window.v.setFinishes(Object.fromEntries(window.v.data.finishOptions.map(g => [g.id, s.theme]))))
          throw new Error('Unknown theme ' + s.theme);
      }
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
      return window.v.canvas.toDataURL('image/png').split(',')[1];
    }, shot);
    const dest = join(OUT_DIR, shot.file);
    writeFileSync(dest, Buffer.from(png, 'base64'));
    const secs = Number(((Date.now() - t0) / 1000).toFixed(2));
    console.log(`Captured ${shot.file} (${secs}s)`);
    results.push({ ...shot, path: `evidence/bungalow-part-2/${shot.file}`, seconds: secs });
  }

  if (!interiorsOnly) {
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
  }

  if (beforeScene) {
    const before = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    before.on('pageerror', e => errors.push(e.message));
    await before.setContent(htmlFor(viewerCode, beforeScene, W, H), { waitUntil: 'load', timeout: 300000 });
    for (const shot of windowShots) {
      const png = await before.evaluate(async s => {
        window.v.setGrade(s.grade);
        window.setInterior(s.eye, s.target, s.fov);
        await window.renderOnce();
        return window.v.canvas.toDataURL('image/png').split(',')[1];
      }, shot);
      const file = shot.file.replace('interior-', 'before-');
      writeFileSync(join(OUT_DIR, file), Buffer.from(png, 'base64'));
      console.log('Captured ' + file);
    }
    await before.close();
  }
  const pageErrors = await tab.evaluate(() => window.__errors || []);
  const allErrors = [...errors, ...pageErrors];
  writeFileSync(
    join(OUT_DIR, 'capture.json'),
    JSON.stringify({
      method: 'Headless Chromium through Playwright, high quality WebGL, using web/viewer.js and examples/gallery/bungalow-part-2/scene.json.',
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
