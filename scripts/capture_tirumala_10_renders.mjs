#!/usr/bin/env node
/**
 * Render all high-resolution architectural & interior views for Tirumala 10
 * directly from FloorForge's real WebGL PBR viewer (matches preview.html 1:1!)
 * plus `examples/gallery/thumbnails/tirumala-10.png`.
 *
 * Includes BOTH closed and open sliding-door shots to prove interactive operation visually.
 *
 * Usage:
 *   node scripts/capture_tirumala_10_renders.mjs [--only=exterior,east_arrival,...]
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const SAMPLE = resolve(ROOT, 'examples/gallery/tirumala-10');
const OUT = resolve(SAMPLE, 'renders');
const THUMB = resolve(ROOT, 'examples/gallery/thumbnails/tirumala-10.png');
const ONLY_ARG = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const ONLY_SET = ONLY_ARG ? new Set(ONLY_ARG.split(',').filter(Boolean)) : null;

const FT = 0.3048;
const H = 3.15;
const lm = (xFt, yFt, z) => [(40.0 - yFt) * FT, (50.0 - xFt) * FT, z];

const VIEWS = [
  // Exterior hero, elevations & NE boring court
  { id: 'exterior',              mode: 'solid',     pos: lm(82.5, -22.5, 10.8),        tgt: lm(25.5, 19.0, 3.6),        fov: 42 },
  { id: 'east_arrival',          mode: 'solid',     pos: lm(72.5, 18.2, 2.90),         tgt: lm(33.5, 18.0, 2.75),       fov: 48 },
  { id: 'north_frontage',        mode: 'solid',     pos: lm(23.0, -33.5, 4.70),        tgt: lm(23.0, 10.0, 4.30),       fov: 56 },
  { id: 'ne_boring_court',       mode: 'walk',      pos: lm(47.2, 14.2, 1.56),         tgt: lm(47.2, 1.6, 0.72),        fov: 62 },
  { id: 'roof_terraces',         mode: 'solid',     pos: lm(64.0, -9.0, 17.2),         tgt: lm(25.0, 18.5, 6.4),        fov: 42 },
  // Cutaway floor plans (closed + open sliders!)
  { id: 'ground',                mode: 'dollhouse', floor: 0, pos: lm(25.0, -14.0, 18.2), tgt: lm(25.0, 20.0, 0.4),      fov: 38 },
  { id: 'ground_open',           mode: 'dollhouse', floor: 0, pos: lm(25.0, -14.0, 18.2), tgt: lm(25.0, 20.0, 0.4),      fov: 38, openSliders: ['icu_west_slider', 'icu_verandah_slider'], openMain: true },
  { id: 'first',                 mode: 'dollhouse', floor: 1, pos: lm(25.0, -14.0, 21.4), tgt: lm(25.0, 20.0, H + 0.4),  fov: 38 },
  { id: 'second',                mode: 'dollhouse', floor: 2, pos: lm(25.0, -14.0, 24.6), tgt: lm(25.0, 20.0, 2*H + 0.4), fov: 38 },
  // Central East Verandah & 7'0" ICU-Verandah slider (closed + open!)
  { id: 'verandah_closeup',      mode: 'walk',      pos: lm(46.8, 14.3, 1.54),         tgt: lm(24.0, 17.6, 1.28),       fov: 58 },
  { id: 'verandah',              mode: 'walk',      pos: lm(32.8, 15.0, 1.52),         tgt: lm(24.0, 18.0, 1.26),       fov: 64 },
  { id: 'verandah_to_icu',       mode: 'walk',      pos: lm(28.1, 20.6, 1.52),         tgt: lm(29.8, 5.5, 1.24),        fov: 62 },
  { id: 'verandah_to_icu_open',  mode: 'walk',      pos: lm(28.1, 20.6, 1.52),         tgt: lm(29.8, 5.5, 1.24),        fov: 62, openSliders: ['icu_verandah_slider', 'icu_west_slider'] },
  // Open connected Drawing Room <-> Living Hall with backless dual-sided sofa
  { id: 'open_drawing_living',   mode: 'walk',      pos: lm(13.2, 2.2, 1.56),          tgt: lm(13.2, 24.5, 1.12),       fov: 64 },
  { id: 'living_to_drawing',     mode: 'walk',      pos: lm(13.5, 23.0, 1.54),         tgt: lm(13.2, 2.2, 1.18),        fov: 64 },
  // Home ICU west wall: 55% opaque TV wall + 45% (5'5") 3-panel clear glass slider (closed + open!)
  { id: 'living_to_icu',         mode: 'walk',      pos: lm(20.0, 10.6, 1.52),         tgt: lm(38.5, 5.5, 1.22),        fov: 62 },
  { id: 'living_to_icu_open',    mode: 'walk',      pos: lm(20.0, 10.6, 1.52),         tgt: lm(38.5, 5.5, 1.22),        fov: 62, openSliders: ['icu_west_slider', 'icu_verandah_slider'] },
  { id: 'icu_to_living',         mode: 'walk',      pos: lm(36.2, 8.8, 1.52),          tgt: lm(21.5, 5.2, 1.22),        fov: 66, openSliders: ['icu_west_slider'] },
  { id: 'icu',                   mode: 'walk',      pos: lm(37.5, 5.4, 1.48),          tgt: lm(26.0, 3.3, 1.20),        fov: 62 },
  // Signature 190 sq ft merged Living-Dining double-height Great Atrium & glass mezzanine sky-bridges
  { id: 'atrium_up',             mode: 'walk',      pos: lm(17.5, 22.8, 1.40),         tgt: lm(22.5, 25.5, H + 2.40),   fov: 68 },
  { id: 'skybridge_down',        mode: 'walk',      pos: lm(24.8, 14.0, H + 1.62),     tgt: lm(18.5, 24.5, 0.85),       fov: 66 },
  { id: 'gallery_void',          mode: 'walk',      pos: lm(10.0, 21.5, H + 1.58),     tgt: lm(26.5, 27.2, 1.00),       fov: 64 },
  { id: 'dining_double_height',  mode: 'walk',      pos: lm(21.6, 28.5, 1.42),         tgt: lm(29.0, 27.6, H + 1.75),   fov: 64 },
  // Preserved South Core + Upper Floors & Open-to-Sky Louvered Terrace Pergolas
  { id: 'kitchen_from_dining',   mode: 'walk',      pos: lm(23.8, 28.8, 1.50),         tgt: lm(44.8, 28.6, 1.14),       fov: 60 },
  { id: 'master_bedroom',        mode: 'walk',      pos: lm(14.6, 30.2, 1.46),         tgt: lm(8.8, 37.2, 0.98),        fov: 56 },
  { id: 'master_suite',          mode: 'walk',      pos: lm(4.8, 3.6, H + 1.48),       tgt: lm(12.8, 10.0, H + 1.02),   fov: 58 },
  { id: 'study_meditation',      mode: 'walk',      pos: lm(29.2, 9.8, H + 1.48),      tgt: lm(40.5, 2.8, H + 1.02),    fov: 58 },
  { id: 'east_terrace',          mode: 'walk',      pos: lm(44.6, 28.8, H + 1.85),     tgt: lm(35.8, 16.2, H + 1.25),   fov: 58 },
  { id: 'terrace_pergola',       mode: 'solid',     pos: lm(50.5, -6.5, 2*H + 2.65),   tgt: lm(35.0, 5.8, 2*H + 1.25),  fov: 48 },
  { id: 'skylight_roof',         mode: 'solid',     pos: lm(36.4, 18.2, 2*H + 2.25),   tgt: lm(21.5, 25.0, 2*H + 0.15), fov: 58 },
  { id: 'office_tv_hall',        mode: 'walk',      pos: lm(23.5, 11.2, 2*H + 1.50),   tgt: lm(5.0, 9.6, 2*H + 1.18),   fov: 60 },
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
    html,body{margin:0;overflow:hidden;background:#f4f1ea}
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
        v.walker.position.set(sx, Math.max(-0.22, sz - 1.50), -sy);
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
