import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const DEFAULT_PLAYWRIGHT_PATH = '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
const OUT_DIR = path.join(REPO_ROOT, 'evidence', 'bungalow-lake-city', 'round2-showcase-check');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_PATH && fs.existsSync(process.env.PLAYWRIGHT_PATH)) {
    return import(pathToFileURL(process.env.PLAYWRIGHT_PATH).href);
  }
  if (fs.existsSync(DEFAULT_PLAYWRIGHT_PATH)) {
    return import(pathToFileURL(DEFAULT_PLAYWRIGHT_PATH).href);
  }
  return import('playwright');
}

function startStudioServer(tmpOut) {
  return new Promise((resolve, reject) => {
    const pyCode = `
import sys, json
from floorforge.server import make_server
srv = make_server(sys.argv[1], port=0)
print(json.dumps({"port": srv.server_port}), flush=True)
srv.serve_forever()
`;
    const child = spawn(path.join(REPO_ROOT, '.venv/bin/python'), ['-u', '-c', pyCode, tmpOut], {
      cwd: REPO_ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('Studio server startup timeout: ' + stderr));
    }, 15000);
    child.stdout.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      for (const line of text.split(/\r?\n/)) {
        if (line.trim().startsWith('{')) {
          try {
            const info = JSON.parse(line.trim());
            clearTimeout(timer);
            resolve({ child, port: info.port, url: `http://127.0.0.1:${info.port}` });
          } catch {}
        }
      }
    });
    child.stderr.on('data', (c) => { stderr += c.toString('utf8'); });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Studio server exited early (${code}): ${stderr}`));
    });
  });
}

async function main() {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-studio-prof-'));
  const { child, url } = await startStudioServer(tmpOut);
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=metal',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-gpu-sandbox',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const report = {
    url,
    http404s: [],
    consoleErrors: [],
    pageErrors: [],
    previewDialog: null,
    studioOpen: null,
    reloadCycles: [],
    overlapGuard: null,
    screenshots: [],
  };

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    page.on('response', (res) => {
      if (res.status() >= 400) {
        report.http404s.push({ status: res.status(), url: res.url() });
      }
    });
    page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => report.pageErrors.push(String(e)));

    await page.addInitScript(() => {
      window.__lt = [];
      try {
        const obs = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            window.__lt.push({ start: Math.round(e.startTime), duration: Math.round(e.duration) });
          }
        });
        obs.observe({ type: 'longtask', buffered: true });
      } catch {}
    });

    await page.goto(url + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__ffApp && window.__ff?.ready && !document.querySelector('[data-start="samples"]')?.disabled), null, { timeout: 30000 });

    // ---- 1. Sample Gallery preview dialog (preview.html with setSceneAsync) ----
    await page.evaluate(() => { window.__lt.length = 0; });
    const tPrev0 = Date.now();
    await page.click('[data-start="samples"]');
    await page.waitForSelector('[data-sample="bungalow-lake-city"]', { timeout: 15000 });
    await page.click('[data-sample="bungalow-lake-city"]');
    const frameHandle = await page.waitForSelector('#sample-preview-frame[src*="bungalow-lake-city"]', { timeout: 15000 });
    const frame = await frameHandle.contentFrame();
    await frame.waitForFunction(() => Boolean(window.__ff?.ready && window.__ff?.viewer?.lakeCity), null, { timeout: 60000 });
    const prevAssets = await frame.evaluate(async () => {
      const lc = window.__ff.viewer.lakeCity;
      const res = lc.assetPackReady ? await lc.assetPackReady : { mode: lc.assetPack?.mode, loaded: lc.assetPack?.loaded };
      return {
        mode: res.mode,
        baseUrl: lc.assetPack?.baseUrl,
        loadedTextures: res.loaded?.textures?.length || 0,
        viewerMode: window.__ff.viewer.mode,
        lt: window.__lt || [],
      };
    });
    const prevParentLt = await page.evaluate(() => window.__lt.slice());
    report.previewDialog = {
      elapsedMs: Date.now() - tPrev0,
      assetMode: prevAssets.mode,
      assetBaseUrl: prevAssets.baseUrl,
      loadedTextures: prevAssets.loadedTextures,
      viewerMode: prevAssets.viewerMode,
      iframeMaxLongTaskMs: Math.max(0, ...prevAssets.lt.map((x) => x.duration)),
      iframeTotalBlockingMs: prevAssets.lt.reduce((s, x) => s + Math.max(0, x.duration - 50), 0),
      parentMaxLongTaskMs: Math.max(0, ...prevParentLt.map((x) => x.duration)),
      parentTotalBlockingMs: prevParentLt.reduce((s, x) => s + Math.max(0, x.duration - 50), 0),
    };

    // ---- 2. Click "Open project & all views" in main Studio ----
    await page.evaluate(() => { window.__lt.length = 0; });
    const tOpen0 = Date.now();
    await page.click('#sample-preview-use');
    await page.waitForFunction(() => window.__ff?.buildId === 'sample:bungalow-lake-city' && window.__ff?.ready && Boolean(window.__ff?.viewer?.lakeCity), null, { timeout: 45000 });
    const openInfo = await page.evaluate(async () => {
      const v = window.__ff.viewer;
      const lc = v.lakeCity;
      const assets = lc.assetPackReady ? await lc.assetPackReady : { mode: lc.assetPack?.mode, loaded: lc.assetPack?.loaded };
      if (lc.prewarmReady) await lc.prewarmReady;
      if (lc.compressedTexturesReady) await lc.compressedTexturesReady;
      for (let i = 0; i < 60 && (lc.compressedTextures?.queue?.length || 0) > 0; i++) {
        v.dirty = true;
        await new Promise((r) => requestAnimationFrame(r));
      }
      for (let i = 0; i < 3; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
      const lt = window.__lt.slice();
      return {
        mode: v.mode,
        grade: v.gradeName,
        loadingHidden: document.getElementById('loading').hidden,
        assetMode: assets.mode,
        assetBaseUrl: lc.assetPack?.baseUrl,
        ktx2Loaded: assets.loaded?.textures?.length || 0,
        mem: { ...v.renderer.info.memory, programs: v.renderer.info.programs?.length || 0 },
        maxLongTaskMs: Math.max(0, ...lt.map((x) => x.duration)),
        totalBlockingMs: lt.reduce((s, x) => s + Math.max(0, x.duration - 50), 0),
        longTaskCount: lt.length,
      };
    });
    report.studioOpen = { elapsedMs: Date.now() - tOpen0, ...openInfo };

    // ---- 3. Capture Close-Up WebGL2 Screenshots of all 4 Showcase Villas ----
    const shots = [
      { file: '01-grand-40x60-front.png', eye: [-40.0, 7.6, -34.0], target: [-27.2, 4.4, -57.5], fov: 44 },
      { file: '02-villa-azure-front.png', eye: [-98.0, 6.8, 124.0], target: [-82.0, 3.6, 150.0], fov: 46 },
      { file: '03-villa-azure-rear-pool.png', eye: [-70.0, 8.8, 174.0], target: [-82.0, 1.0, 160.0], fov: 46 },
      { file: '04-villa-aurelia-front-east.png', eye: [61.0, 6.8, -37.0], target: [44.0, 4.4, -57.5], fov: 44 },
      { file: '05-my-desired-home-front.png', eye: [-70.0, 6.4, -31.0], target: [-85.0, 3.8, -55.0], fov: 46 },
    ];
    await page.evaluate(() => {
      const toast = document.getElementById('toast');
      if (toast) toast.hidden = true;
      const v = window.__ff.viewer;
      v.paused = false;
      v.setGrade('day');
      v.lakeCity.setTimeOfDay?.(10.5);
    });
    for (const s of shots) {
      await page.evaluate(async (cfg) => {
        const v = window.__ff.viewer;
        v.fitHeld = null;
        v.zoomAnim = null;
        v.controls.autoRotate = false;
        v.camera.fov = cfg.fov;
        v.camera.updateProjectionMatrix();
        v.camera.position.set(...cfg.eye);
        v.controls.target.set(...cfg.target);
        v.controls.update();
        v.lakeCity.syncForCapture?.(1.5);
        for (let i = 0; i < 6; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
      }, s);
      const outPath = path.join(OUT_DIR, s.file);
      await page.locator('#scene').screenshot({ path: outPath });
      report.screenshots.push(outPath);
    }

    // ---- 4. 3 Reload / Sample-Switch Cycles (verify 0 WebGL texture/geometry growth) ----
    const seq = [
      'sample:bungalow-part-2', 'sample:bungalow-lake-city',
      'sample:villa-aurelia', 'sample:bungalow-lake-city',
      'sample:bungalow-part-2', 'sample:bungalow-lake-city',
    ];
    for (let i = 0; i < seq.length; i++) {
      const targetId = seq[i];
      const cycleInfo = await page.evaluate(async (bid) => {
        window.__lt.length = 0;
        const t0 = performance.now();
        await window.__ffApp.loadBuild(bid);
        const v = window.__ff.viewer;
        if (v.lakeCity) {
          if (v.lakeCity.assetPackReady) await v.lakeCity.assetPackReady;
          if (v.lakeCity.prewarmReady) await v.lakeCity.prewarmReady;
          if (v.lakeCity.compressedTexturesReady) await v.lakeCity.compressedTexturesReady;
          for (let f = 0; f < 40 && (v.lakeCity.compressedTextures?.queue?.length || 0) > 0; f++) {
            v.dirty = true;
            await new Promise((r) => requestAnimationFrame(r));
          }
        }
        for (let f = 0; f < 3; f++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
        const lt = window.__lt.slice();
        return {
          buildId: bid,
          elapsedMs: Math.round(performance.now() - t0),
          loadingHidden: document.getElementById('loading').hidden,
          assetMode: v.lakeCity?.assetPack?.mode || null,
          mem: { ...v.renderer.info.memory, programs: v.renderer.info.programs?.length || 0 },
          maxLongTaskMs: Math.max(0, ...lt.map((x) => x.duration)),
          totalBlockingMs: lt.reduce((s, x) => s + Math.max(0, x.duration - 50), 0),
        };
      }, targetId);
      report.reloadCycles.push(cycleInfo);
    }

    // ---- 5. Live overlapping loadBuild() loading-overlay guard check ----
    report.overlapGuard = await page.evaluate(async () => {
      const p1 = window.__ffApp.loadBuild('sample:bungalow-lake-city');
      await new Promise((r) => setTimeout(r, 30));
      const p2 = window.__ffApp.loadBuild('sample:bungalow-part-2');
      const [r1, r2] = await Promise.all([p1, p2]);
      return {
        r1, r2,
        finalBuildId: window.__ff?.buildId,
        loadingHiddenAtEnd: document.getElementById('loading').hidden,
      };
    });

    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    child.kill('SIGTERM');
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
