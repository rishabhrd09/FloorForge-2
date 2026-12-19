#!/usr/bin/env node
/**
 * Render all high-resolution architectural & interior views for Tirumala 11
 * directly from FloorForge's real WebGL PBR viewer (matches preview.html 1:1!)
 * plus `examples/gallery/thumbnails/tirumala-11.png`.
 *
 * Usage:
 *   node scripts/capture_tirumala_11_renders.mjs [--only=exterior,verandah_closeup,...]
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const SAMPLE = resolve(ROOT, 'examples/gallery/tirumala-11');
const OUT = resolve(SAMPLE, 'renders');
const THUMB = resolve(ROOT, 'examples/gallery/thumbnails/tirumala-11.png');
const ONLY_ARG = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const ONLY_SET = ONLY_ARG ? new Set(ONLY_ARG.split(',').filter(Boolean)) : null;

const FT = 0.3048;
const H = 3.15;
const lm = (xFt, yFt, z) => [(40.0 - yFt) * FT, (50.0 - xFt) * FT, z];

const VIEWS = [
  // Exterior hero & elevations
  { id: 'exterior',             mode: 'solid',     pos: lm(77.0, -25.0, 10.6),       tgt: lm(26.0, 18.0, 4.0),       fov: 42 },
  { id: 'north_frontage',       mode: 'solid',     pos: lm(24.8, -36.5, 4.9),        tgt: lm(25.0, 12.0, 4.3),       fov: 48 },
  { id: 'east_arrival',         mode: 'solid',     pos: lm(68.5, 11.0, 3.0),         tgt: lm(36.0, 14.0, 3.1),       fov: 46 },
  { id: 'roof_terraces',        mode: 'solid',     pos: lm(63.0, -11.0, 17.2),       tgt: lm(26.0, 19.0, 6.4),       fov: 40 },
  // Cutaway floor plans (closed + open sliders!)
  { id: 'ground',               mode: 'dollhouse', floor: 0, pos: lm(25.0, -14.0, 18.2), tgt: lm(25.0, 20.0, 0.4),   fov: 38 },
  { id: 'ground_open',          mode: 'dollhouse', floor: 0, pos: lm(25.0, -14.0, 18.2), tgt: lm(25.0, 20.0, 0.4),   fov: 38, openSliders: ['icu_west_slider', 'icu_north_slider'], openMain: true },
  { id: 'first',                mode: 'dollhouse', floor: 1, pos: lm(25.0, -14.0, 21.4), tgt: lm(25.0, 20.0, H + 0.4), fov: 38 },
  { id: 'second',               mode: 'dollhouse', floor: 2, pos: lm(25.0, -14.0, 24.6), tgt: lm(25.0, 20.0, 2*H + 0.4), fov: 38 },
  // Widened 4' north Drawing Room gully (Blue-White Alley with terracotta red hex path!)
  { id: 'north_gully',          mode: 'walk',      pos: lm(22.2, 2.25, 1.48),        tgt: lm(4.0, 2.25, 1.24),       fov: 60 },
  // Verandah & 75% front sliding door (closed + open!)
  { id: 'verandah_closeup',     mode: 'solid',     pos: lm(30.6, -15.5, 2.05),       tgt: lm(29.8, 9.0, 1.38),       fov: 50 },
  { id: 'verandah',             mode: 'walk',      pos: lm(36.2, 2.8, 1.48),         tgt: lm(23.5, 7.6, 1.28),       fov: 60 },
  { id: 'verandah_open',        mode: 'walk',      pos: lm(36.2, 2.8, 1.48),         tgt: lm(23.5, 7.6, 1.28),       fov: 60, openSliders: ['icu_north_slider', 'icu_west_slider'] },
  // Open connected Drawing Room <-> Living Hall with backless dual-sided sofa!
  { id: 'open_drawing_living',  mode: 'walk',      pos: lm(12.2, 5.4, 1.56),         tgt: lm(14.0, 23.0, 1.08),      fov: 64 },
  { id: 'living_to_drawing',    mode: 'walk',      pos: lm(19.2, 22.8, 1.54),        tgt: lm(12.4, 6.2, 1.12),       fov: 62 },
  // Home ICU west wall: 60% opaque TV wall + 40% transparent sliding glass door (closed + open!)
  { id: 'living_to_icu',        mode: 'walk',      pos: lm(17.5, 22.0, 1.52),        tgt: lm(31.8, 16.5, 1.24),      fov: 60 },
  { id: 'living_to_icu_open',   mode: 'walk',      pos: lm(17.5, 22.0, 1.52),        tgt: lm(31.8, 16.5, 1.24),      fov: 60, openSliders: ['icu_west_slider', 'icu_north_slider'] },
  { id: 'icu_to_living',        mode: 'walk',      pos: lm(34.6, 19.6, 1.52),        tgt: lm(20.5, 13.8, 1.24),      fov: 66, openSliders: ['icu_west_slider'] },
  { id: 'icu',                  mode: 'walk',      pos: lm(35.8, 16.8, 1.48),        tgt: lm(24.0, 13.5, 1.20),      fov: 64 },
  // Villa Lago open terrace pavilions & surroundings vista
  { id: 'terrace_pergola',      mode: 'solid',     pos: lm(43.0, -7.8, 2*H + 2.55),  tgt: lm(28.5, 4.5, 2*H + 1.25), fov: 46 },
  { id: 'east_terrace',         mode: 'walk',      pos: lm(43.2, 20.6, H + 1.52),    tgt: lm(42.2, 11.2, H + 1.25),  fov: 58 },
  { id: 'north_terrace',        mode: 'walk',      pos: lm(39.2, 4.0, 2*H + 1.50),   tgt: lm(24.5, 4.2, 2*H + 1.22), fov: 56 },
  // Raj Niwas interior spaces
  { id: 'living_hall',          mode: 'walk',      pos: lm(21.4, 15.2, 1.54),        tgt: lm(12.2, 22.2, 1.10),      fov: 62 },
  { id: 'kitchen_from_dining',  mode: 'walk',      pos: lm(23.5, 28.8, 1.50),        tgt: lm(43.5, 28.2, 1.12),      fov: 60 },
  { id: 'dining_double_height', mode: 'walk',      pos: lm(21.2, 25.0, 1.42),        tgt: lm(29.8, 29.0, H + 1.45),  fov: 62 },
  { id: 'kitchen_run',          mode: 'walk',      pos: lm(37.4, 33.4, 1.50),        tgt: lm(45.5, 26.5, 1.08),      fov: 56 },
  { id: 'master_bedroom',       mode: 'walk',      pos: lm(14.8, 30.2, 1.46),        tgt: lm(9.0, 37.2, 0.96),       fov: 56 },
  { id: 'master_suite',         mode: 'walk',      pos: lm(4.8, 14.2, H + 1.48),     tgt: lm(11.8, 5.2, H + 0.98),   fov: 56 },
  { id: 'study_meditation',     mode: 'walk',      pos: lm(25.8, 18.6, H + 1.48),    tgt: lm(35.0, 10.6, H + 1.02),  fov: 56 },
  { id: 'office_tv_hall',       mode: 'walk',      pos: lm(12.2, 22.8, 2*H + 1.52),  tgt: lm(29.0, 18.5, 2*H + 1.12), fov: 58 },
];

async function findPlaywright() {
  for (const c of [
    '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs',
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

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;overflow:hidden;background:#f5efe4}
    #c{width:1200px;height:920px;display:block}
    .ff-hud,.ffhud{display:none !important}
  </style></head><body>
  <canvas id="c"></canvas>
  <script>${viewerCode.replace(/<\/script/gi, '<\\/script')}</script>
  <script id="s" type="application/json">${sceneJson.replace(/</g, '\\u003c')}</script>
  <script>
    const v = window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'high' });
    v.autoQuality = false;
    v.setScene(JSON.parse(document.getElementById('s').textContent));
    v.paused = true;
    v.resize();
    window.renderShot = async function(shot) {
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
      const openSet = new Set(shot.openSliders || []);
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
    const page = await browser.newPage({ viewport: { width: 1200, height: 920 }, deviceScaleFactor: 1 });
    page.on('pageerror', err => console.error('[PAGEERROR]', err.message));
    await page.setContent(html, { waitUntil: 'load', timeout: 120000 });
    console.log('[GPU]', await page.evaluate(() => window.gpuName()));
    const list = ONLY_SET ? VIEWS.filter(s => ONLY_SET.has(s.id)) : VIEWS;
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
