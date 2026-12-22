/**
 * Dream Lake City acceptance gate: performance, VRAM, shader-compile, error and leak checks in a real WebGL2 browser.
 *
 *   node scripts/check_dream_lake_city.mjs [--out <dir>] [--frames <n>] [--captures] [--skip-file-check] [--software]
 *
 * Gates (section 7 of the Dream Lake City brief):
 *   cold first frame < 4 s · p95 frame <= 16.7 ms · draw calls < 300 · peak GL VRAM < 512 MB ·
 *   0 shader compiles after boot (districts, atmospheres, story mode, every walk-in home, every vehicle) · 0 console / page errors ·
 *   0 geometry / texture leaks across project switches · offline file:// preview and HTTP studio mode both boot.
 *
 * The frame-time and cold-start gates only mean something on a real GPU. On a software rasteriser (SwiftShader /
 * llvmpipe — CI containers) they are measured and reported but marked "n/a (software renderer)" instead of failing;
 * every other gate is binding everywhere. Exit code 1 when a binding gate fails.
 *
 * The WebGL instrumentation (draw counting incl. WEBGL_multi_draw, shader compiles, GL memory census of every
 * texture / buffer / renderbuffer) is the one the Golden Mile gate uses, taken from that script so both samples are
 * measured identically.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SLUG = 'dream-lake-city';
const SAMPLE_DIR = path.join(REPO_ROOT, 'examples', 'gallery', SLUG);
const BUDGET = { coldFirstFrameMs: 4000, p95FrameMs: 16.7, drawCalls: 300, vramMb: 512 };

// One stop per district / landmark; `mood` runs after the preset (atmospheres, story mode, festivals).
const TOUR = [
  { id: 'hero_bungalow', label: 'Lake Heart · hero bungalow' },
  { id: 'dream_thun_avenue', label: 'Thun Lakeview Avenue' },
  { id: 'dream_kamal_niwas', label: 'Kamal Niwas' },
  { id: 'dream_serenissima', label: 'Villa Serenissima' },
  { id: 'dream_akasha', label: 'Akasha Sky Pavilion' },
  { id: 'dream_alpenrose_west', label: 'Alpenrose Lakehouse' },
  { id: 'dream_vrindavan_axis', label: 'Vrindavan · processional axis' },
  { id: 'dream_mandir_kund_mirror', label: 'Krishna Mandir · kund mirror' },
  { id: 'dream_mandapa_interior', label: 'Mandapa interior' },
  { id: 'dream_yamuna_ghat_aarti', label: 'Yamuna ghat · aarti', mood: 'golden-hour' },
  { id: 'dream_kadamba_story', label: 'Kadamba grove · story mode', mood: 'vrindavan-story' },
  { id: 'dream_raj_niwas_lanterns', label: 'Raj Niwas · lanterns' },
  { id: 'dream_surya_mahal_court', label: 'Surya Mahal · court' },
  { id: 'dream_neel_verandah', label: 'Café Neel Sarovar · verandah' },
  { id: 'dream_city_panorama', label: 'City panorama' },
  { id: 'kawaguchiko_peak', label: 'Kawaguchiko peak' },
  { id: 'taj_lake_palace_udaipur', label: 'Lake palace', mood: 'diwali' },
  { id: 'monsoon_home_garden', label: 'Monsoon garden', mood: 'monsoon-rain' },
  { id: 'dream_thun_lake_gardens', label: 'Thun lake gardens · winter', mood: 'glacier-christmas' },
  { id: 'dream_mandir_aerial', label: 'Mandir aerial · aurora', mood: 'aurora' },
];

const RIDES = [
  { kind: 'walk', enter: "lc.dream.teleportAvatar(2.6, -15.2, { yaw: 0 })" },
  { kind: 'scooter', enter: 'if (!lc.ridingActiva) lc.toggleActiva()', exit: 'if (lc.ridingActiva) lc.toggleActiva()' },
  { kind: 'bicycle', enter: "lc.dream.modules.vehicles?.toggleRide?.('bicycle')", exit: "lc.dream.modules.vehicles?.toggleRide?.('bicycle')" },
  { kind: 'golfCart', enter: "lc.dream.modules.vehicles?.toggleRide?.('golfCart')", exit: "lc.dream.modules.vehicles?.toggleRide?.('golfCart')" },
  { kind: 'boat', enter: 'if (!lc.boating) lc.toggleBoat()', exit: 'if (lc.boating) lc.toggleBoat()' },
  { kind: 'tram', enter: 'if (!lc.ridingTram) lc.toggleTram()', exit: 'if (lc.ridingTram) lc.toggleTram()' },
];

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.exr': 'image/x-exr',
  '.ogg': 'audio/ogg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
};

function parseArgs() {
  const argv = process.argv.slice(2);
  const out = { outDir: path.join(os.tmpdir(), 'dream-lake-city-gate'), frames: 90, captures: false, skipFileCheck: false, software: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) out.outDir = path.resolve(argv[++i]);
    else if (argv[i] === '--frames' && argv[i + 1]) out.frames = Math.max(10, parseInt(argv[++i], 10) || 90);
    else if (argv[i] === '--captures') out.captures = true;
    else if (argv[i] === '--skip-file-check') out.skipFileCheck = true;
    else if (argv[i] === '--software') out.software = true;
  }
  return out;
}

async function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_PATH, 'playwright', '/opt/node-tools/node_modules/playwright/index.mjs'].filter(Boolean);
  for (const c of candidates) {
    try {
      return await import(c.startsWith('/') ? pathToFileURL(c).href : c);
    } catch { /* try the next location */ }
  }
  throw new Error('Playwright not found. Install it or set PLAYWRIGHT_PATH to its index.mjs.');
}

/** The Golden Mile gate's page-side WebGL instrumentation, reused verbatim so both gates count the same way. */
function goldenMileInstrumentation() {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'verify_bungalow_lake_city_golden_mile.mjs'), 'utf8');
  const start = src.indexOf('function instrumentWebGL() {');
  const end = src.indexOf('\n}\n', start) + 2; // the function's own closing brace
  if (start < 0 || end < 0) throw new Error('instrumentWebGL() not found in the Golden Mile gate script');
  return `(${src.slice(start, end).trim()})();`;
}

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0].replace(/^\/+/, '') || 'preview.html');
      const full = path.resolve(rootDir, rel);
      if ((full !== rootDir && !full.startsWith(rootDir + path.sep)) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}

const pct = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor((p / 100) * (s.length - 1))))];
};

async function waitReady(page, timeout) {
  await page.waitForFunction(() => Boolean(window.__ff?.ready && window.__ff?.viewer?.lakeCity?.dream && window.__ff?.viewer?.renderer), null, { timeout });
  await page.evaluate(async () => {
    const lc = window.__ff.viewer.lakeCity;
    if (lc.assetPackReady) await lc.assetPackReady;
    if (lc.compressedTexturesReady) await lc.compressedTexturesReady;
    if (lc.prewarmReady) await lc.prewarmReady;
    for (let i = 0; i < 300 && (lc.compressedTextures?.queue?.length || 0) > 0; i++) {
      window.__ff.viewer.dirty = true;
      await new Promise((r) => requestAnimationFrame(r));
    }
  });
}

/** Render `frames` frames; returns frame-time stats, the worst draw-call count and the compile delta. */
async function measure(page, frames, js = '') {
  return page.evaluate(async ({ frames: n, js: code }) => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    const S = window.__gmStats;
    // Compiles are also counted across the whole step (the jump to the stop included), with the names of the
    // programs first seen in it, so a failing compile gate says where the shader came from.
    const stepCompiles0 = S.programsCompiled;
    const programsBefore = new Set((v.renderer.info.programs || []).map((p) => p.id));
    if (code) await new Function('v', 'lc', `return (async () => { ${code} })()`)(v, lc);
    for (let i = 0; i < 8; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
    const compiles0 = S.programsCompiled;
    const times = [];
    // The Golden Mile budget counts main-pass draws (shadow maps and the water grab are reported, not gated): same here.
    const mainPass = v.composer?.passes?.[0];
    const origMain = mainPass ? mainPass.render.bind(mainPass) : null;
    let mainDraws = 0;
    if (mainPass) mainPass.render = (...a) => { const d0 = S.draws; try { return origMain(...a); } finally { mainDraws += S.draws - d0; } };
    const mains = [];
    let maxDraws = 0;
    let last = performance.now();
    for (let i = 0; i < n; i++) {
      v.dirty = true;
      const d0 = S.draws;
      mainDraws = 0;
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      times.push(now - last);
      last = now;
      maxDraws = Math.max(maxDraws, S.draws - d0);
      mains.push(mainDraws);
    }
    if (mainPass) mainPass.render = origMain;
    mains.sort((a, b) => a - b);
    const mainMedian = mainPass ? mains[Math.floor(mains.length / 2)] || 0 : maxDraws;
    const mem = window.__gmMem ? window.__gmMem() : null;
    const info = v.renderer.info;
    return {
      times, maxDraws, mainDraws: mainMedian, compiles: S.programsCompiled - compiles0, rendererCalls: info.render.calls, triangles: info.render.triangles,
      vramMb: mem ? (mem.totalMB ?? null) : null, mem, geometries: info.memory.geometries, textures: info.memory.textures,
      programs: info.programs?.length || 0, mode: lc.dream?.playerMode?.() || null,
      stepCompiles: S.programsCompiled - stepCompiles0,
      newPrograms: (info.programs || []).filter((p) => !programsBefore.has(p.id)).map((p) => `${p.name || '?'} #${String(p.cacheKey || '').length}`).slice(0, 24),
    };
  }, { frames, js });
}

async function main() {
  const args = parseArgs();
  fs.mkdirSync(args.outDir, { recursive: true });
  const { chromium } = await loadPlaywright();
  const glArgs = args.software
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl']
    : ['--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-webgl'];
  const browser = await chromium.launch({ headless: true, args: [...glArgs, '--autoplay-policy=no-user-gesture-required'] });
  const viewport = { width: 1280, height: 800 };
  const report = { sample: SLUG, timestamp: new Date().toISOString(), viewport, budget: BUDGET, gates: {}, tour: [], rides: [], consoleErrors: [], pageErrors: [] };
  const bootTimeout = 600000;
  // Software rendering can take over 30 s to present one frame of the full city, so captures get a longer limit there.
  const shotTimeout = args.software ? 300000 : 30000;

  // ---- 1. Offline file:// preview (no server, no network) ---------------------------------------------------------
  if (!args.skipFileCheck) {
    const fPage = await browser.newPage({ viewport });
    const errs = [];
    fPage.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    fPage.on('pageerror', (e) => errs.push(String(e)));
    const failed = [];
    fPage.on('requestfailed', (r) => failed.push(r.url()));
    await fPage.goto(pathToFileURL(path.join(SAMPLE_DIR, 'preview.html')).href, { waitUntil: 'commit', timeout: bootTimeout });
    let booted = true;
    await waitReady(fPage, bootTimeout).catch(() => { booted = false; });
    const mode = booted ? await fPage.evaluate(() => window.__ff.viewer.lakeCity.assetPack?.mode || 'offline-procedural') : null;
    report.fileOffline = { booted, assetMode: mode, errors: errs.slice(0, 10), failedRequests: failed.filter((u) => !u.startsWith('file:')).slice(0, 10) };
    report.gates.offlinePreviewBoots = booted && errs.length === 0;
    if (args.captures && booted) await fPage.screenshot({ path: path.join(args.outDir, 'offline-preview.png'), timeout: shotTimeout });
    await fPage.close();
  }

  // ---- 2. HTTP studio mode: cold start ----------------------------------------------------------------------------
  const { server, url } = await startStaticServer(SAMPLE_DIR);
  const page = await browser.newPage({ viewport });
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e)));
  await page.addInitScript(goldenMileInstrumentation());
  const t0 = performance.now();
  await page.goto(`${url}/preview.html`, { waitUntil: 'commit', timeout: bootTimeout });
  await page.waitForFunction(() => Boolean(window.__ff?.ready && window.__ff?.viewer?.lakeCity && window.__ff?.viewer?.renderer), null, { timeout: bootTimeout });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const coldFirstFrameMs = Math.round(performance.now() - t0);
  // Hold the quality tier the page booted with. Left on automatic, a slow renderer (always the case in software)
  // steps the tier down after 90 frames: that rebuilds the post chain mid-tour, which reads as late shader compiles,
  // and every later stop would be measured at a cheaper tier than the first.
  const qualityTier = await page.evaluate(() => { const v = window.__ff.viewer; v.setQualityPreference(v.qualityName); return v.qualityName; });
  await waitReady(page, bootTimeout);

  const gpu = await page.evaluate(() => ({ renderer: window.__gmStats.renderer, vendor: window.__gmStats.vendor }));
  const software = args.software || /swiftshader|llvmpipe|software|basic render/i.test(`${gpu.renderer} ${gpu.vendor}`);
  report.gpu = { ...gpu, software, coldFirstFrameMs, qualityTier };
  const boot = await measure(page, 20);
  report.boot = { geometries: boot.geometries, textures: boot.textures, programs: boot.programs, vramMb: boot.vramMb };
  const compilesAtBoot = await page.evaluate(() => window.__gmStats.programsCompiled);

  // ---- 3. District / atmosphere tour ------------------------------------------------------------------------------
  let worstP95 = 0, worstDraws = 0, peakVram = boot.vramMb || 0;
  for (const stop of TOUR) {
    const js = `
      const has = (lc.spec.presets || []).some((p) => p.id === ${JSON.stringify(stop.id)});
      if (!has) return;
      lc.dream.setAtmosphere('swiss-clear');
      lc.applyPreset(${JSON.stringify(stop.id)}, { applyMood: true });
      ${stop.mood ? `lc.dream.setAtmosphere(${JSON.stringify(stop.mood)});` : ''}
      lc.syncForCapture?.(1.5);`;
    const m = await measure(page, args.frames, js);
    const row = { id: stop.id, label: stop.label, mood: stop.mood || null, p50: +pct(m.times, 50).toFixed(2), p95: +pct(m.times, 95).toFixed(2),
      max: +Math.max(...m.times).toFixed(2), draws: m.mainDraws, totalDraws: m.maxDraws, triangles: m.triangles, vramMb: m.vramMb, compiles: m.compiles, stepCompiles: m.stepCompiles, newPrograms: m.newPrograms };
    report.tour.push(row);
    worstP95 = Math.max(worstP95, row.p95);
    worstDraws = Math.max(worstDraws, row.draws);
    peakVram = Math.max(peakVram, row.vramMb || 0);
    if (args.captures) await page.screenshot({ path: path.join(args.outDir, `tour-${stop.id}${stop.mood ? '-' + stop.mood : ''}.png`), timeout: shotTimeout });
    console.log(`tour ${stop.label.padEnd(38)} p95 ${String(row.p95).padStart(7)} ms  main draws ${String(row.draws).padStart(4)} (all passes ${String(row.totalDraws).padStart(4)})  vram ${row.vramMb ?? '?'} MB  compiles ${row.compiles}${row.stepCompiles ? `  (step ${row.stepCompiles}: ${row.newPrograms.join(', ')})` : ''}`);
  }
  await page.evaluate(() => window.__ff.viewer.lakeCity.dream.setAtmosphere('swiss-clear'));

  // ---- 3b. Walk-in homes: the ground floor of every home in spec.dream.homes (ids read from the spec, never a list
  // that can go stale), so streamed interiors count towards the draw, VRAM and compile gates ---------------------------
  report.homes = [];
  const homeIds = await page.evaluate(() => (window.__ff.viewer.lakeCity.spec.dream?.homes || []).map((h) => h.id));
  for (const id of homeIds) {
    const js = `
      lc.exitAllInteractive?.();
      lc.dream.setAtmosphere('swiss-clear');
      await lc.dream.visitHome(${JSON.stringify(id)}, 0);`;
    const m = await measure(page, Math.max(10, Math.round(args.frames / 3)), js);
    const row = { id, p95: +pct(m.times, 95).toFixed(2), draws: m.mainDraws, totalDraws: m.maxDraws, vramMb: m.vramMb, compiles: m.compiles, stepCompiles: m.stepCompiles, newPrograms: m.newPrograms, mode: m.mode };
    report.homes.push(row);
    worstP95 = Math.max(worstP95, row.p95);
    worstDraws = Math.max(worstDraws, row.draws);
    peakVram = Math.max(peakVram, row.vramMb || 0);
    if (args.captures) await page.screenshot({ path: path.join(args.outDir, `home-${id}.png`), timeout: shotTimeout });
    console.log(`home ${id.padEnd(38)} p95 ${String(row.p95).padStart(7)} ms  main draws ${String(row.draws).padStart(4)} (all passes ${String(row.totalDraws).padStart(4)})  vram ${row.vramMb ?? '?'} MB  compiles ${row.compiles}${row.stepCompiles ? `  (step ${row.stepCompiles}: ${row.newPrograms.join(', ')})` : ''}`);
  }
  await page.evaluate(() => { const lc = window.__ff.viewer.lakeCity; lc.exitAllInteractive?.(); lc.applyPreset('hero_bungalow'); });

  // ---- 4. Rides: every way of moving, with the forward key held ---------------------------------------------------
  for (const ride of RIDES) {
    const js = `
      lc.exitAllInteractive?.();
      lc.dream.teleportAvatar(2.6, -15.2, { yaw: 0 });
      ${ride.enter};
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true }));`;
    const m = await measure(page, args.frames, js);
    await page.evaluate(async (exit) => {
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', code: 'KeyW', bubbles: true }));
      const v = window.__ff.viewer; const lc = v.lakeCity;
      if (exit) await new Function('v', 'lc', exit)(v, lc);
      for (let i = 0; i < 30; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
      lc.exitAllInteractive?.();
    }, ride.exit || '');
    const row = { kind: ride.kind, mode: m.mode, p95: +pct(m.times, 95).toFixed(2), draws: m.mainDraws, totalDraws: m.maxDraws, compiles: m.compiles, stepCompiles: m.stepCompiles, newPrograms: m.newPrograms };
    report.rides.push(row);
    worstP95 = Math.max(worstP95, row.p95);
    worstDraws = Math.max(worstDraws, row.draws);
    console.log(`ride ${ride.kind.padEnd(10)} mode ${String(row.mode).padEnd(9)} p95 ${String(row.p95).padStart(7)} ms  main draws ${String(row.draws).padStart(4)} (all passes ${String(row.totalDraws).padStart(4)})  compiles ${row.compiles}${row.stepCompiles ? `  (step ${row.stepCompiles}: ${row.newPrograms.join(', ')})` : ''}`);
  }
  const compilesAfterBoot = (await page.evaluate(() => window.__gmStats.programsCompiled)) - compilesAtBoot;
  report.qualityTierAtEnd = await page.evaluate(() => window.__ff.viewer.qualityName);
  const end = await measure(page, 10);
  peakVram = Math.max(peakVram, end.vramMb || 0);

  // ---- 5. Project switches: reload the scene twice; GPU object counts must return to the first-load numbers --------
  const leak = await page.evaluate(async () => {
    const v = window.__ff.viewer;
    const scene = window.__ff.scene;
    const settle = async () => {
      const lc = v.lakeCity;
      if (lc?.assetPackReady) await lc.assetPackReady;
      if (lc?.compressedTexturesReady) await lc.compressedTexturesReady;
      if (lc?.prewarmReady) await lc.prewarmReady;
      lc?.exitAllInteractive?.();
      lc?.dream?.setAtmosphere?.('swiss-clear');
      lc?.applyPreset?.('hero_bungalow');
      for (let i = 0; i < 40; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
      const m = v.renderer.info.memory;
      return { geometries: m.geometries, textures: m.textures, domNodes: document.querySelectorAll('.dlc-root *').length, styles: document.querySelectorAll('style').length };
    };
    const runs = [await settle()];
    for (let i = 0; i < 2; i++) {
      await v.setSceneAsync(scene);
      runs.push(await settle());
    }
    v.clearScene?.();
    for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r));
    const m = v.renderer.info.memory;
    return { runs, afterClear: { geometries: m.geometries, textures: m.textures, dreamDom: document.querySelectorAll('.dlc-root').length } };
  });
  report.leak = leak;
  const [a, , c] = leak.runs;
  const leakFree = c.geometries <= a.geometries && c.textures <= a.textures && c.domNodes <= a.domNodes && c.styles <= a.styles && leak.afterClear.dreamDom === 0;

  await page.close();
  server.close();
  await browser.close();

  // ---- Gates ---------------------------------------------------------------------------------------------------------
  const gpuGate = (pass) => (software ? 'n/a (software renderer)' : pass);
  report.summary = { coldFirstFrameMs, worstP95Ms: worstP95, worstDrawCalls: worstDraws, peakVramMb: +peakVram.toFixed(1), compilesAfterBoot, software };
  Object.assign(report.gates, {
    coldFirstFrameUnder4s: gpuGate(coldFirstFrameMs < BUDGET.coldFirstFrameMs),
    p95FrameTime: gpuGate(worstP95 <= BUDGET.p95FrameMs),
    drawCallsUnder300: worstDraws < BUDGET.drawCalls,
    peakVramUnder512Mb: peakVram > 0 ? peakVram < BUDGET.vramMb : 'n/a (no census)',
    zeroShaderCompilesAfterBoot: compilesAfterBoot === 0,
    zeroConsoleAndPageErrors: report.consoleErrors.length === 0 && report.pageErrors.length === 0,
    zeroLeaksAcrossProjectSwitches: leakFree,
    everyRideEntered: report.rides.every((r) => r.kind === 'walk' ? r.mode === 'walk' : r.mode === r.kind),
  });
  fs.writeFileSync(path.join(args.outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log('\nDream Lake City gate', JSON.stringify(report.summary));
  let failed = 0;
  for (const [name, result] of Object.entries(report.gates)) {
    if (result === false) failed++;
    console.log(`  ${result === true ? 'PASS' : result === false ? 'FAIL' : 'n/a '}  ${name}${typeof result === 'string' ? ' — ' + result : ''}`);
  }
  if (report.consoleErrors.length || report.pageErrors.length) console.log('errors:', [...report.pageErrors, ...report.consoleErrors].slice(0, 8));
  console.log(`report: ${path.join(args.outDir, 'report.json')}`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
