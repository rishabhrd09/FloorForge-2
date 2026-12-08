// Capture all 22 curated postcard presets + 5 live interactive verification shots (Avatar stroll,
// Activa 3/4 ride w/ IK & lean, Activa first-person handlebar [C], Activa dusk LED headlight on wet
// pavers, and clean Dollhouse mode auto-hide) + 1000x625 Sample Gallery thumbnail for
// Villa Lago · Bungalow Lake City using the real FloorForge WebGL viewer (web/viewer.js + scene.json).
//
// Optional CLI filter: node scripts/capture_bungalow_lake_city_renders.mjs sunset kawaguchiko activa
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
);

const OUT_DIR = resolve(ROOT, 'evidence/bungalow-lake-city');
const THUMB_PATH = resolve(ROOT, 'examples/gallery/thumbnails/bungalow-lake-city.png');
const SCENE_PATH = resolve(ROOT, 'examples/gallery/bungalow-lake-city/scene.json');
const VIEWER_PATH = resolve(ROOT, 'web/viewer.js');

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(dirname(THUMB_PATH), { recursive: true });

const W = 1600;
const H = 1000;
const USE_SOFTWARE = process.argv.includes('--software');
const FILTERS = process.argv.slice(2).filter((s) => !s.startsWith('--')).map((s) => s.toLowerCase());
const matchFilter = (name) => !FILTERS.length || FILTERS.some((f) => name.toLowerCase().includes(f));

const htmlFor = (viewerCode, sceneJson, width, height) => `<!doctype html><html><head><meta charset="utf-8"></head>
<body style="margin:0;background:#101715;overflow:hidden">
<div style="position:relative;width:${width}px;height:${height}px">
  <canvas id="c" tabindex="0" style="width:100%;height:100%;display:block;outline:none"></canvas>
</div>
<script>${viewerCode.replace(/<\/script/gi, '<\\/script')}</script>
<script id="scene" type="application/json">${sceneJson.replace(/</g, '\\u003c')}</script>
<script>
window.__errors = [];
addEventListener('error', (e) => window.__errors.push(String(e.message || e)));
addEventListener('unhandledrejection', (e) => window.__errors.push(String(e.reason || e)));
const sceneData = JSON.parse(document.getElementById('scene').textContent);
const v = window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'high' });
v.frameInsets = { top: 0, bottom: 0, left: 0, right: 0 };
v.setScene(sceneData);
v.hud?.setLocked?.(true);
v.paused = true;
// Hide floating overlay chrome during pure architectural/landscape renders unless opted-in.
window.setUiVisible = (vis) => {
  const lc = v.lakeCity;
  if (lc?.uiRoot) lc.uiRoot.style.display = vis ? '' : 'none';
  if (lc?.toolbar) lc.toolbar.style.display = vis ? '' : 'none';
};
window.setUiVisible(false);

window.renderOnce = async (simTime = 12.5) => {
  v.time = simTime;
  v.resize();
  v.adapt(30);
  v.lakeCity?.syncForCapture?.(simTime);
  v.updateProbe();
  if (v.env.probe && v.env.probe.statsReady) await v.env.probe.statsReady;
  v.adapt(30);
  v.lakeCity?.syncForCapture?.(simTime);
  v.vegetation?.update(simTime, v.camera);
  v.updateLights(true);
  v.composer.render(1 / 60);
  const info = v.renderer?.info?.render || {};
  return { calls: info.calls || 0, triangles: info.triangles || 0 };
};
</script></body></html>`;

const viewerCode = readFileSync(VIEWER_PATH, 'utf8');
const sceneJson = readFileSync(SCENE_PATH, 'utf8');
const sceneMeta = JSON.parse(sceneJson);
const presets = sceneMeta.lakeCityWorld.presets || [];

const browser = await chromium.launch({
  headless: true,
  args: USE_SOFTWARE
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const results = [];
const errors = [];
try {
  const tab = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  tab.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  tab.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

  await tab.setContent(htmlFor(viewerCode, sceneJson, W, H), { waitUntil: 'load', timeout: 300000 });
  const initErrors = await tab.evaluate(() => window.__errors || []);
  if (errors.length || initErrors.length) {
    console.error('INIT ERRORS:\n' + [...errors, ...initErrors].join('\n'));
  }

  // 0. Exact untouched default landing view (proving opening preview.html immediately shows the lakes!)
  if (matchFilter('00-default_landing_open.png') || matchFilter('default_landing')) {
    const t0 = Date.now();
    const metrics = await tab.evaluate(async () => {
      window.setUiVisible(true);
      return await window.renderOnce(12.5);
    });
    const file = '00-default_landing_open.png';
    await tab.screenshot({ path: join(OUT_DIR, file), timeout: 180000 });
    await tab.evaluate(() => window.setUiVisible(false));
    const secs = Number(((Date.now() - t0) / 1000).toFixed(2));
    console.log(`Captured ${file} [default-open+UI] (${secs}s, ${metrics.calls} calls, ${Math.round(metrics.triangles / 1000)}k tris)`);
    results.push({ file, id: 'default_landing_open', label: 'Default Landing View (with Toolbar UI)', grade: 'golden', rain: false, seconds: secs, ...metrics });
  }

  // 1. All curated postcard presets (32 total)
  for (let i = 0; i < presets.length; i++) {
    const p = presets[i];
    const file = `${String(i + 1).padStart(2, '0')}-${p.id}.png`;
    if (!matchFilter(file) && !matchFilter(p.id)) continue;
    const t0 = Date.now();
    // Place tram parked RIGHT at Sakura Lakeside Halt platform during dwell window (t < 9.5s)!
    const simTime = p.id.includes('sakura_station') ? 1.5 : 14.0 + i * 0.7;
    const metrics = await tab.evaluate(async ({ id, simTime }) => {
      window.setUiVisible(false);
      window.v.lakeCity.applyPreset(id, { applyMood: true });
      return await window.renderOnce(simTime);
    }, { id: p.id, simTime });
    const dest = join(OUT_DIR, file);
    await tab.locator('#c').screenshot({ path: dest, timeout: 180000 });
    const secs = Number(((Date.now() - t0) / 1000).toFixed(2));
    console.log(`Captured ${file} [${p.grade}${p.rain ? '+rain' : ''}] (${secs}s, ${metrics.calls} calls, ${Math.round(metrics.triangles / 1000)}k tris)`);
    results.push({ file, id: p.id, label: p.label, grade: p.grade, rain: Boolean(p.rain), seconds: secs, ...metrics });
  }

  // 2. Five live interactive & architecture-mode verification shots
  const LIVE_SHOTS = [
    {
      file: 'live-avatar-stroll.png',
      label: 'Live V5 Skinned Avatar (Nathan) strolling Villa Aurelia open garden toward Lago Sereno',
      setup: async () => {
        const v = window.v;
        const lc = v.lakeCity;
        window.setUiVisible(false);
        lc.exitAllInteractive();
        v.setGrade('golden');
        lc.setRain(false);
        lc.rainLevel = 0;
        lc.toggleAvatar();
        const x = 4.6, y = -18.5;
        const gz = lc.sampler.heightAt(x, y) + 0.14;
        v.walker.teleport(v.walker.position.clone().set(x, gz, -y), -0.95, 0);
        lc.avatar.group.position.set(x, gz, -y);
        lc.avatar.group.rotation.set(0, -0.95, 0);
        for (let k = 0; k < 22; k++) {
          lc.avatar.updateLocomotion(1 / 60, {
            position: lc.avatar.group.position,
            yaw: -0.95,
            pitch: 0.04,
            velocity: { x: 1.4, y: 0, z: -0.9 },
            onGround: true,
            running: false,
            walker: null,
          });
        }
        v.camera.fov = 46;
        v.camera.updateProjectionMatrix();
        v.camera.position.set(x + 3.2, gz + 1.38, -y + 2.8);
        v.camera.lookAt(x - 0.5, gz + 0.96, -y - 0.8);
      },
    },
    {
      file: 'live-activa-riding-34.png',
      label: 'Live Pearl-Ivory Honda Activa 3/4 riding pose w/ Nathan 2-bone handlebar IK & corner banking',
      setup: async () => {
        const v = window.v;
        const lc = v.lakeCity;
        window.setUiVisible(false);
        lc.exitAllInteractive();
        v.setGrade('golden');
        lc.setRain(false);
        lc.rainLevel = 0;
        lc.toggleActiva();
        lc.fpActiva = false;
        lc.activa.setColor('ivory');
        const x = -2.0, y = -18.6;
        const gz = lc.sampler.heightAt(x, y);
        lc.activa.position.set(x, gz, -y);
        lc.activa.yaw = -Math.PI * 0.44;
        lc.activa.speed = 6.2;
        lc.activa.steer = -0.18;
        lc.activa.roll = -0.16;
        lc.activa.footDownBlend = 0.0;
        lc.activa.standAngle = 0;
        lc.activa.riderActive = true;
        lc.activa._syncTransform();
        lc.avatar.setVisible(true);
        lc.avatar.setFirstPerson(false);
        for (let k = 0; k < 10; k++) lc.activa.poseRider(lc.avatar, 1 / 60);
        v.camera.fov = 44;
        v.camera.updateProjectionMatrix();
        v.camera.position.set(x + 2.85, gz + 1.48, -y + 2.45);
        v.camera.lookAt(x, gz + 0.92, -y - 0.15);
      },
    },
    {
      file: 'live-activa-handlebar-fp.png',
      label: 'Live Activa first-person handlebar view [C] looking along Grand Lakeside Promenade',
      setup: async () => {
        const v = window.v;
        const lc = v.lakeCity;
        window.setUiVisible(false);
        lc.exitAllInteractive();
        v.setGrade('golden');
        lc.setRain(false);
        lc.rainLevel = 0;
        lc.toggleActiva();
        lc.fpActiva = true;
        lc.avatar.setVisible(false);
        lc.avatar.setFirstPerson(true);
        const x = -18.0, y = -18.5;
        const gz = lc.sampler.heightAt(x, y);
        lc.activa.position.set(x, gz, -y);
        lc.activa.yaw = -Math.PI * 0.50;
        lc.activa.speed = 5.4;
        lc.activa.steer = 0.04;
        lc.activa.roll = 0.03;
        lc.activa.footDownBlend = 0.0;
        lc.activa.standAngle = 0;
        lc.activa._syncTransform();
        const eye = lc.activa.getFirstPersonEye();
        const yaw = lc.activa.yaw;
        v.camera.fov = 68;
        v.camera.updateProjectionMatrix();
        v.camera.position.copy(eye);
        v.camera.lookAt(eye.x - Math.sin(yaw) * 6.0, eye.y - 1.35, eye.z - Math.cos(yaw) * 6.0);
      },
    },
    {
      file: 'live-activa-dusk-headlight.png',
      label: 'Live Activa dusk & monsoon rain mode: warm LED headlamp & brake glow on glossy wet hex pavers',
      setup: async () => {
        const v = window.v;
        const lc = v.lakeCity;
        window.setUiVisible(false);
        lc.exitAllInteractive();
        v.setGrade('dusk');
        lc.setRain(true);
        lc.rainLevel = 1.0;
        lc.activa.setColor('ivory');
        lc.activa.headlightOn = true;
        lc.activa.riderActive = false;
        const x = -3.3, y = -11.4;
        const gz = lc.sampler.heightAt(x, y);
        lc.activa.position.set(x, gz, -y);
        lc.activa.yaw = Math.PI * 0.92;
        lc.activa.speed = 0;
        lc.activa.steer = 0.28;
        lc.activa.roll = 0.165;
        lc.activa.standAngle = 1;
        lc.activa._syncTransform();
        v.setMode('solid');
        v.fitHeld = null;
        v.zoomAnim = null;
        lc.setVisible(true);
        v.camera.fov = 44;
        v.camera.updateProjectionMatrix();
        v.camera.position.set(x + 2.25, gz + 1.28, -y + 3.15);
        v.controls.target.set(x - 0.1, gz + 0.65, -y - 0.15);
        v.controls.update();
        v.camera.lookAt(x - 0.1, gz + 0.65, -y - 0.15);
      },
    },
    {
      file: 'live-aurora-lantern-walk.png',
      label: 'Live Avatar (Nathan) walking Bosco Smeraldo dark spruce trail carrying warm brass hurricane lantern under overhead emerald Aurora Borealis',
      setup: async () => {
        const v = window.v;
        const lc = v.lakeCity;
        window.setUiVisible(false);
        lc.exitAllInteractive();
        v.setGrade('aurora');
        lc.setRain(false);
        lc.rainLevel = 0;
        lc.toggleAvatar();
        const x = 9.0, y = 89.2;
        const gz = lc.sampler.heightAt(x, y) + 0.04;
        v.walker.teleport(v.walker.position.clone().set(x, gz, -y), 0.06, 0);
        lc.avatar.group.position.set(x, gz, -y);
        lc.avatar.group.rotation.set(0, 0.06, 0);
        for (let k = 0; k < 18; k++) {
          lc.avatar.updateLocomotion(1 / 60, {
            position: lc.avatar.group.position,
            yaw: 0.06,
            pitch: 0.14,
            velocity: { x: 0.08, y: 0, z: -1.1 },
            onGround: true,
            running: false,
            walker: null,
          });
        }
        lc._syncHandLantern('aurora');
        v.camera.fov = 58;
        v.camera.updateProjectionMatrix();
        v.camera.position.set(x - 1.15, gz + 1.48, -y + 4.8);
        v.camera.lookAt(x + 1.4, gz + 14.5, -y - 52.0);
      },
    },
    {
      file: 'live-dollhouse-clean.png',
      label: 'Dollhouse cutaway mode auto-hides outer lake city cleanly for hero Villa Aurelia floor inspection',
      setup: async () => {
        const v = window.v;
        const lc = v.lakeCity;
        window.setUiVisible(false);
        lc.exitAllInteractive();
        v.setGrade('day');
        lc.setRain(false);
        lc.rainLevel = 0;
        v.setMode('dollhouse');
        v.camera.fov = 45;
        v.camera.updateProjectionMatrix();
        v.camera.position.set(-14.0, 22.0, 22.0);
        v.controls.target.set(8.0, 2.0, -5.0);
        v.controls.update();
      },
    },
  ];

  for (const ls of LIVE_SHOTS) {
    if (!matchFilter(ls.file)) continue;
    const t0 = Date.now();
    await tab.evaluate(ls.setup);
    const metrics = await tab.evaluate(async () => await window.renderOnce(19.2));
    const dest = join(OUT_DIR, ls.file);
    await tab.locator('#c').screenshot({ path: dest, timeout: 180000 });
    const secs = Number(((Date.now() - t0) / 1000).toFixed(2));
    console.log(`Captured ${ls.file} (${secs}s, ${metrics.calls} calls, ${Math.round(metrics.triangles / 1000)}k tris)`);
    results.push({ file: ls.file, label: ls.label, seconds: secs, ...metrics });
  }

  // 3. 1000x625 Sample Gallery thumbnail (hero golden-hour aerial/lakefront postcard)
  if (!FILTERS.length || matchFilter('thumb')) {
    const thumbTab = await browser.newPage({ viewport: { width: 1000, height: 625 }, deviceScaleFactor: 1 });
    await thumbTab.setContent(htmlFor(viewerCode, sceneJson, 1000, 625), { waitUntil: 'load', timeout: 300000 });
    await thumbTab.evaluate(async () => {
      window.setUiVisible(false);
      window.v.lakeCity.applyDefaultHero({ applyGrade: true });
      window.v.lakeCity.setRain(false);
      window.v.lakeCity.rainLevel = 0;
      await window.renderOnce(15.0);
    });
    await thumbTab.locator('#c').screenshot({ path: THUMB_PATH, timeout: 180000 });
    await thumbTab.close();
    console.log(`Captured thumbnail -> examples/gallery/thumbnails/bungalow-lake-city.png`);
  }

  const pageErrors = await tab.evaluate(() => window.__errors);
  errors.push(...pageErrors);
} finally {
  await browser.close();
}

const reportPath = join(OUT_DIR, 'capture.json');
let mergedShots = results;
if (FILTERS.length) {
  try {
    const prev = JSON.parse(readFileSync(reportPath, 'utf8'));
    const byFile = new Map((prev.shots || []).map((s) => [s.file, s]));
    for (const s of results) byFile.set(s.file, s);
    mergedShots = [...byFile.values()];
  } catch { /* no prior report */ }
}
const report = {
  planHash: sceneMeta.planHash,
  viewport: [W, H],
  capturedAt: new Date().toISOString(),
  shotCount: mergedShots.length,
  errorCount: errors.length,
  errors,
  shots: mergedShots,
};
writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(`Done: ${results.length} renders, ${errors.length} errors.`);
if (errors.length) {
  console.error('ERRORS:\n' + errors.join('\n'));
  process.exitCode = 1;
}
