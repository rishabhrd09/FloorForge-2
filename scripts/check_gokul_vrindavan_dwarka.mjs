/**
 * Performance gate for Shri Krishna's World and for the Vrindavan / Gokul corner of Dream Lake City.
 *
 *   node scripts/check_gokul_vrindavan_dwarka.mjs [--slug <sample>] [--only id,id] [--frames <n>] [--out <report.json>] [--shots <dir>]
 *
 * Gates: main-pass draw calls < 320 (Dream Lake City: < 300) · GL memory < 512 MB · 0 shader compiles after boot ·
 * 0 console / page errors · 0 failed requests · the Avatars layer draws while on and costs 0 draw calls while off.
 * Frame times are reported; they only mean something on a real GPU (a software rasteriser is named in the report).
 * The WebGL counters are the Golden Mile gate's, taken from that script, so every sample is measured the same way.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt; };
const SLUG = arg('slug', 'gokul-vrindavan-dwarka'), DREAM = SLUG === 'dream-lake-city';
const FRAMES = Math.max(2, Number(arg('frames', 60))), OUT = arg('out', null), SHOTS = arg('shots', null);
const BUDGET = { drawCalls: DREAM ? 300 : 320, vramMb: 512 };
const DREAM_STOPS = ['dream_krishna_gyan', 'dream_krishna_gyan_bansuri', 'dream_gokul_living_courtyard', 'dream_lotus_talab', 'dream_vrindavan_axis', 'hero_bungalow'];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
  '.ktx2': 'image/ktx2', '.exr': 'image/x-exr', '.ogg': 'audio/ogg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };

function instrumentation() {
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'verify_bungalow_lake_city_golden_mile.mjs'), 'utf8');
  const a = src.indexOf('function instrumentWebGL() {'), b = src.indexOf('\n}\n', a) + 2;
  if (a < 0 || b < 2) throw new Error('instrumentWebGL() not found in the Golden Mile gate script');
  return `(${src.slice(a, b).trim()})();`;
}

async function playwright() {
  for (const c of [process.env.PLAYWRIGHT_PATH, 'playwright', '/opt/node-tools/node_modules/playwright/index.mjs'].filter(Boolean)) {
    try { const m = await import(c.startsWith('/') ? pathToFileURL(c).href : c); return m.chromium || m.default.chromium; } catch { /* next */ }
  }
  throw new Error('Playwright not found. Install it or set PLAYWRIGHT_PATH to its index.mjs.');
}

const dir = path.join(ROOT, 'examples', 'gallery', SLUG);
const server = http.createServer((req, res) => {
  const full = path.resolve(dir, decodeURIComponent((req.url || '/').split('?')[0].replace(/^\/+/, '') || 'preview.html'));
  if (!full.startsWith(dir + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const browser = await (await playwright()).launch({ headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [], failed = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
page.on('requestfailed', (r) => failed.push(r.url())); page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
await page.addInitScript(instrumentation());
page.setDefaultTimeout(1200000);
const t0 = performance.now();
await page.goto(`http://127.0.0.1:${server.address().port}/preview.html`, { waitUntil: 'commit', timeout: 600000 });
await page.waitForFunction(() => Boolean(window.__ff?.ready && window.__ff?.viewer?.lakeCity?.dream && window.__ff.viewer.renderer), null, { timeout: 1200000 });
await page.evaluate(async () => {
  const v = window.__ff.viewer, lc = v.lakeCity; v.setQualityPreference?.(v.qualityName);   // hold the tier the page booted with
  for (const k of ['assetPackReady', 'compressedTexturesReady', 'prewarmReady']) if (lc[k]) await lc[k];
  for (let i = 0; i < 300 && (lc.compressedTextures?.queue?.length || 0) > 0; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
});
const bootMs = Math.round(performance.now() - t0);

const measure = (js, frames) => page.evaluate(async ({ js: code, n }) => {
  const v = window.__ff.viewer, lc = v.lakeCity, S = window.__gmStats, c0 = S.programsCompiled, known = new Set((v.renderer.info.programs || []).map((p) => p.id));
  const tick = () => { v.dirty = true; return new Promise((r) => requestAnimationFrame(r)); };
  if (code) await new Function('v', 'lc', `return (async () => { ${code} })()`)(v, lc);
  for (let i = 0; i < 3; i++) await tick();
  // the budget counts main-pass draws, as the other gates do; every pass together is reported beside it
  const main = v.composer.passes[0], orig = main.render.bind(main); let m = 0; main.render = (...a) => { const d = S.draws; try { return orig(...a); } finally { m += S.draws - d; } };
  const mains = [], times = []; let all = 0, last = performance.now();
  for (let i = 0; i < n; i++) { const d = S.draws; m = 0; await tick(); const t = performance.now(); times.push(t - last); last = t; mains.push(m); all = Math.max(all, S.draws - d); }
  main.render = orig; mains.sort((a, b) => a - b); times.sort((a, b) => a - b); const mem = window.__gmMem?.();
  return { draws: mains[mains.length >> 1], allPasses: all, p95: +times[Math.floor((times.length - 1) * 0.95)].toFixed(1), vramMb: mem?.totalMB ?? null, triangles: v.renderer.info.render.triangles,
    compiles: S.programsCompiled - c0, programs: (v.renderer.info.programs || []).filter((p) => !known.has(p.id)).map((p) => `${p.name || '?'} ${String(p.cacheKey || '').split(',').find((k) => /[a-z]{3,}-/.test(k)) || ''}`.slice(0, 90)) };
}, { js, n: frames });

const info = await page.evaluate(() => ({ gpu: window.__gmStats.renderer, tier: window.__ff.viewer.qualityName, presets: window.__ff.viewer.lakeCity.spec.presets.map((p) => p.id) }));
const only = arg('only', null)?.split(','), stops = (DREAM ? DREAM_STOPS : info.presets).filter((id) => info.presets.includes(id) && (!only || only.includes(id)));
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const rows = [];
for (const id of stops) {
  const m = await measure(`lc.applyPreset(${JSON.stringify(id)}, { applyMood: true }); lc.syncForCapture?.(1.0);`, FRAMES); rows.push({ id, ...m });
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${id}.png`), timeout: 600000 });
  console.log(`${id.padEnd(32)} main draws ${String(m.draws).padStart(4)}  all passes ${String(m.allPasses).padStart(4)}  GL memory ${m.vramMb} MB  p95 ${m.p95} ms  compiles ${m.compiles}${m.programs.length ? '  ' + m.programs.join(' | ') : ''}`);
}
const focus = DREAM ? 'dream_gokul_living_courtyard' : 'kw_makhan_courtyard';
const on = await measure(`lc.applyPreset('${focus}', { applyMood: true }); lc.dream.setAvatarsVisible(true);`, 3), off = await measure('lc.dream.setAvatarsVisible(false);', 3);
const layer = await page.evaluate(() => { const L = window.__ff.viewer.lakeCity.dream.modules.living; let n = 0; if (L.group.visible) L.group.traverseVisible((o) => { if (o.isMesh || o.isPoints) n++; }); return { visibleMeshesOff: n, enabled: L.enabled }; });
await page.evaluate(() => window.__ff.viewer.lakeCity.dream.setAvatarsVisible(true));
await browser.close(); server.close();

const max = (k) => Math.max(...rows.map((r) => r[k] || 0)), software = /swiftshader|llvmpipe|software/i.test(info.gpu);
const summary = { sample: SLUG, gpu: info.gpu, software, tier: info.tier, bootMs, maxDraws: max('draws'), peakVramMb: max('vramMb'), lateCompiles: rows.reduce((s, r) => s + r.compiles, 0), errors: errors.length, failedRequests: failed.length,
  avatars: { drawsOn: on.draws, drawsOff: off.draws, ...layer } };
const gates = { drawCalls: summary.maxDraws > 0 && summary.maxDraws < BUDGET.drawCalls, vram: summary.peakVramMb > 0 && summary.peakVramMb < BUDGET.vramMb, noLateCompiles: summary.lateCompiles === 0, noErrors: !errors.length, noFailedRequests: !failed.length,
  avatarsOffIsFree: on.draws > off.draws && layer.visibleMeshesOff === 0 };
console.log(JSON.stringify(summary)); for (const [k, ok] of Object.entries(gates)) console.log(`${ok ? 'PASS' : 'FAIL'}  ${k}`);
if (errors.length || failed.length) console.log([...errors, ...failed].slice(0, 8).join('\n'));
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ summary, gates, rows, errors, failed }, null, 2));
process.exit(Object.values(gates).every(Boolean) ? 0 : 1);
