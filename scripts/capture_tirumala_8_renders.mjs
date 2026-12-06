#!/usr/bin/env node
/**
 * Render all 25 high-resolution architectural & interior views for Tirumala 8
 * straight from FloorForge's real WebGL PBR viewer (matches preview.html 1:1!)
 * plus `examples/gallery/thumbnails/tirumala-8.png`.
 *
 * Usage:
 *   node scripts/capture_tirumala_8_renders.mjs [--only=water_court,drawing_room,...]
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const SAMPLE = resolve(ROOT, 'examples/gallery/tirumala-8');
const OUT = resolve(SAMPLE, 'renders');
const THUMB = resolve(ROOT, 'examples/gallery/thumbnails/tirumala-8.png');
const ONLY_ARG = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const ONLY_SET = ONLY_ARG ? new Set(ONLY_ARG.split(',').filter(Boolean)) : null;

const FT = 0.3048;
const H = 3.15;
const lm = (xFt, yFt, z) => [(40.0 - yFt) * FT, (50.0 - xFt) * FT, z];

// All 25 tour.html views in Scene Z-up metres (mode: 'walk' shows full roof/ceiling + indoor probes, 'dollhouse' cuts floor!)
const VIEWS = [
  { id: 'exterior',              mode: 'solid',     pos: lm(78.0, -26.0, 11.2),       tgt: lm(26.0, 19.0, 3.8),       fov: 42 },
  { id: 'east_arrival',          mode: 'solid',     pos: lm(68.5, 11.0, 2.8),         tgt: lm(36.0, 14.0, 2.9),       fov: 46 },
  { id: 'north_frontage',        mode: 'solid',     pos: lm(27.0, -21.0, 4.4),        tgt: lm(25.0, 14.0, 3.6),       fov: 45 },
  { id: 'roof_terraces',         mode: 'solid',     pos: lm(64.0, -10.0, 17.5),       tgt: lm(26.0, 20.0, 6.2),       fov: 40 },
  { id: 'ground',                mode: 'dollhouse', floor: 0, pos: lm(25.0, -14.0, 18.0), tgt: lm(25.0, 21.0, 0.4),   fov: 38 },
  { id: 'first',                 mode: 'dollhouse', floor: 1, pos: lm(25.0, -14.0, 21.2), tgt: lm(25.0, 21.0, H + 0.4), fov: 38 },
  { id: 'second',                mode: 'dollhouse', floor: 2, pos: lm(25.0, -14.0, 24.4), tgt: lm(25.0, 21.0, 2*H + 0.4), fov: 38 },
  // Signature South Indian heritage-contemporary interiors
  { id: 'axial_entry',           mode: 'walk',      pos: lm(20.85, 9.8, 1.54),        tgt: lm(21.8, 29.0, 0.88),      fov: 56 },
  { id: 'water_court',           mode: 'walk',      pos: lm(22.90, 20.6, 1.72),       tgt: lm(22.90, 29.5, 0.52),     fov: 58 },
  { id: 'living_hall',           mode: 'walk',      pos: lm(16.95, 22.8, 1.56),       tgt: lm(10.6, 20.2, 1.06),      fov: 60 },
  { id: 'drawing_room',          mode: 'walk',      pos: lm(16.75, 11.2, 1.44),       tgt: lm(8.2, 9.1, 1.12),        fov: 58 },
  { id: 'kitchen_from_dining',   mode: 'walk',      pos: lm(23.8, 29.0, 1.52),        tgt: lm(36.0, 27.6, 1.02),      fov: 58 },
  { id: 'dining_double_height',  mode: 'walk',      pos: lm(22.2, 24.4, 1.38),        tgt: lm(29.8, 29.2, H + 1.45),  fov: 62 },
  { id: 'peacock_arch_vignette', mode: 'walk',      pos: lm(23.85, 21.0, H + 1.24),   tgt: lm(18.0, 21.0, H + 1.08),  fov: 64 },
  { id: 'gallery_void',          mode: 'walk',      pos: lm(18.8, 29.0, H + 1.62),    tgt: lm(28.0, 28.8, 1.25),      fov: 58 },
  { id: 'east_terrace',          mode: 'walk',      pos: lm(44.2, 9.2, H + 1.52),     tgt: lm(41.5, 23.0, H + 1.12),  fov: 56 },
  { id: 'botanical_cafe',        mode: 'walk',      pos: lm(24.0, 4.3, 2*H + 1.46),   tgt: lm(33.2, 4.7, 2*H + 1.08), fov: 54 },
  { id: 'verandah',              mode: 'walk',      pos: lm(29.2, 3.6, 1.50),         tgt: lm(20.6, 8.6, 1.30),       fov: 56 },
  { id: 'kitchen_run',           mode: 'walk',      pos: lm(37.6, 33.4, 1.50),        tgt: lm(45.5, 26.8, 1.05),      fov: 56 },
  { id: 'master_bedroom',        mode: 'walk',      pos: lm(15.2, 30.8, 1.45),        tgt: lm(9.4, 37.0, 0.92),       fov: 56 },
  { id: 'master_suite',          mode: 'walk',      pos: lm(4.8, 14.2, H + 1.48),     tgt: lm(11.8, 5.2, H + 0.95),   fov: 56 },
  { id: 'study_meditation',      mode: 'walk',      pos: lm(25.8, 18.6, H + 1.48),    tgt: lm(35.0, 10.6, H + 0.95),  fov: 56 },
  { id: 'medium_bedroom',        mode: 'walk',      pos: lm(14.8, 32.2, H + 1.46),    tgt: lm(4.6, 34.4, H + 0.92),   fov: 56 },
  { id: 'icu',                   mode: 'walk',      pos: lm(26.0, 21.8, 1.48),        tgt: lm(35.0, 14.0, 0.95),      fov: 56 },
  { id: 'office_tv_hall',        mode: 'walk',      pos: lm(12.2, 22.8, 2*H + 1.52),  tgt: lm(29.0, 18.5, 2*H + 1.10), fov: 58 },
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
    html,body{margin:0;overflow:hidden;background:#f2ede2}
    #c{width:1200px;height:920px;display:block}
    .ff-hud{display:none !important}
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
      // Open main double door cleanly for the axial entry vista shot (sec_05)!
      for (const item of v.openings?.items || []) {
        if (item.id.includes('main_double_doors')) {
          item.value = shot.openMain ? 1 : item.initial;
          item.goal = item.value;
          v.openings.pose(item);
        }
      }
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
