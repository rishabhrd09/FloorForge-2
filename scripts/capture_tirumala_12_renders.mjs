#!/usr/bin/env node
/**
 * Render all high-resolution architectural & interior views for Tirumala 12
 * directly from FloorForge's real WebGL PBR viewer (matches preview.html 1:1!)
 * plus `examples/gallery/thumbnails/tirumala-12.png`.
 *
 * Usage:
 *   node scripts/capture_tirumala_12_renders.mjs [--only=exterior,verandah_closeup,...]
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const SAMPLE = resolve(ROOT, 'examples/gallery/tirumala-12');
const OUT = resolve(SAMPLE, 'renders');
const THUMB = resolve(ROOT, 'examples/gallery/thumbnails/tirumala-12.png');
const ONLY_ARG = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const ONLY_SET = ONLY_ARG ? new Set(ONLY_ARG.split(',').filter(Boolean)) : null;

async function findPlaywright() {
  for (const c of [
    resolve(process.env.HOME, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'),
    'playwright',
  ]) {
    try {
      const m = await import(c);
      if (m?.chromium) return m.chromium;
    } catch (_) { /* next */ }
  }
  throw new Error('Playwright Chromium not found');
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const chromium = await findPlaywright();
  const viewerCode = readFileSync(resolve(ROOT, 'web/viewer.js'), 'utf8');
  const sceneJson = readFileSync(resolve(SAMPLE, 'scene.json'), 'utf8');

  const cameras = JSON.parse(sceneJson).cameras;
  const views = Object.entries(cameras).filter(([key, c]) => c.mode && key !== 'hero')
    .map(([id, c]) => ({ id, ...c, pos: c.position, tgt: c.target }));
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;overflow:hidden;background:#f5efe4}
    #c{width:1440px;height:1024px;display:block}
    .ff-hud,.ffhud{display:none !important}
  </style></head><body>
  <canvas id="c"></canvas>
  <script>${viewerCode.replace(/<\/script/gi, '<\\/script')}</script>
  <script id="s" type="application/json">${sceneJson.replace(/</g, '\\u003c')}</script>
  <script>
    const v = window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'high' });
    v.autoQuality = false;
    v.setScene(JSON.parse(document.getElementById('s').textContent));
    const defaultFinishes = { ...v.finishChoices };
    v.paused = true;
    v.resize();
    window.renderShot = async function(shot) {
      const choices = { ...defaultFinishes, ...shot.finishChoices };
      if (Object.keys(choices).some(key => choices[key] !== v.finishChoices[key])) v.setFinishes(choices);
      const showCar = !shot.hideCar;
      if (v.carVisible !== showCar) v.setCarVisible(showCar);
      const grade = shot.grade || 'day';
      if (v.gradeName !== grade) v.setGrade(grade);
      if (shot.mode === 'dollhouse') {
        v.floor = shot.floor ?? 0;
        v.setMode('dollhouse');
        v.showContext(false);
      } else if (shot.mode === 'solid') {
        v.setMode('solid');
        v.showContext(true);
      } else {
        v.setMode('walk');
        v.hud.show(false);
        v.showContext(true);
      }
      const openSet = new Set([...(shot.openSliders || []), ...(shot.openGates || [])]);
      for (const item of v.openings?.items || []) {
        if (item.id.includes('main_double_doors')) {
          item.value = shot.openMain ? 1 : item.initial;
        } else if (openSet.has(item.id)) {
          item.value = 1;
        } else {
          item.value = item.initial;
        }
        item.goal = item.value;
        v.openings.pose(item);
      }
      v.openings?.syncGeometry();
      const [sx, sy, sz] = shot.pos;
      const [tx, ty, tz] = shot.tgt;
      v.camera.fov = shot.fov || 52;
      v.camera.updateProjectionMatrix();
      v.camera.position.set(sx, sz, -sy);
      v.camera.up.set(0, 1, 0);
      v.camera.lookAt(tx, tz, -ty);
      if (v.controls) {
        v.controls.target.set(tx, tz, -ty);
        if (shot.mode !== 'walk') v.controls.update();
      }
      if (v.walker && shot.mode === 'walk') {
        v.walker.position.set(sx, Math.max(0, sz - 1.50), -sy);
        v.floor = v.levelOf(v.walker.position.y);
      }
      v.indoor = shot.mode === 'walk' && v.isIndoors(v.camera.position) ? 1 : 0;
      v.metered = null;
      v.updateProbe();
      if (v.env.probe?.statsReady) await v.env.probe.statsReady;
      v.adapt(3.0);
      v.updateLights(true);
      v.renderer.shadowMap.needsUpdate = true;
      v.composer.render(1/24);
      const url = v.canvas.toDataURL('image/png');
      return url.slice(url.indexOf(',') + 1);
    };
    window.gpuName = () => {
      const g = v.gl, e = g.getExtension('WEBGL_debug_renderer_info');
      return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER);
    };
  </script></body></html>`;

  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1024 }, deviceScaleFactor: 1 });
    page.on('pageerror', err => console.error('[PAGEERROR]', err.message));
    await page.setContent(html, { waitUntil: 'load', timeout: 120000 });
    console.log('[GPU]', await page.evaluate(() => window.gpuName()));
    const list = ONLY_SET ? views.filter(s => ONLY_SET.has(s.id)) : views;
    if (!list.length) throw new Error('No matching views');
    const t0 = Date.now();
    for (const shot of list) {
      const b64 = await page.evaluate(s => window.renderShot(s), shot);
      const buf = Buffer.from(b64, 'base64');
      writeFileSync(resolve(OUT, `${shot.id}.png`), buf);
      if (shot.id === 'exterior') {
        writeFileSync(THUMB, buf);
      }
      console.log(`  [OK] ${shot.id}.png (${(buf.length / 1024).toFixed(0)} KB)`);
    }
    console.log(`Rendered ${list.length} views in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${OUT}`);
  } finally {
    await browser.close();
  }
}

main().catch(err => { console.error(err); process.exit(1); });
