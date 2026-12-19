// Writes the viewer's presentation GLB (synthesised textures, grown planting, lawn, context) for a scene.json,
// ready for scripts/render_cycles.py and scripts/render_cycles_4k_cinema.py.
//
//   node scripts/export_presentation.mjs examples/demo/scene.json build/demo-presentation.glb [--no-context] [--no-grass] [--cinema-pure] [--http-assets]
//
// Needs Node 18+ and Playwright with a Chromium build (set PLAYWRIGHT_MODULE to its index.mjs when the
// package is not resolvable from this folder). Runs the committed web/viewer.js in headless WebGL.
import { createReadStream, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [scenePath, outPath] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!scenePath || !outPath) {
  console.error('usage: node scripts/export_presentation.mjs SCENE.json OUT.glb [--no-context] [--no-grass] [--cinema-pure] [--http-assets]');
  process.exit(2);
}
const options = { context: !process.argv.includes('--no-context'), grass: !process.argv.includes('--no-grass') };
const cinemaPure = process.argv.includes('--cinema-pure');
const httpAssets = process.argv.includes('--http-assets');
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
).catch(() => import('playwright'));

const absScene = resolve(scenePath);
const sceneDir = dirname(absScene);
const viewerPath = join(ROOT, 'web/viewer.js');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.webp': 'image/webp',
  '.exr':  'application/octet-stream',
  '.ogg':  'audio/ogg',
};

let server = null;
let serverUrl = null;
if (httpAssets) {
  server = createServer((req, res) => {
    const raw = decodeURIComponent((req.url || '/').split('?')[0]);
    if (raw === '/export.html') {
      res.writeHead(200, { 'Content-Type': MIME['.html'] });
      res.end(`<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">
<div style="position:relative;width:640px;height:360px"><canvas id="c" style="width:100%;height:100%;display:block"></canvas></div>
<script src="/viewer.js"></script>
<script>
window.initExport = async (cinemaPure) => {
  const sceneData = await fetch('/scene.json').then((r) => r.json());
  window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'ultra' });
  window.v.paused = true;
  window.v.setScene(sceneData);
  const lc = window.v.lakeCity;
  let pack = null;
  if (lc?.assetPackReady) pack = await lc.assetPackReady;
  if (cinemaPure && lc?.setPhotorealCinemaMode) {
    lc.setPhotorealCinemaMode(true);
    lc.setClockHour?.(19.6);
    lc.syncForCapture?.(18.0);
  }
  return { dem: !!pack?.loaded?.dem, cinemaPure: !!cinemaPure };
};
</script></body></html>`);
      return;
    }
    if (raw === '/viewer.js') {
      res.writeHead(200, { 'Content-Type': MIME['.js'] });
      createReadStream(viewerPath).pipe(res);
      return;
    }
    if (raw === '/scene.json') {
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      createReadStream(absScene).pipe(res);
      return;
    }
    const rel = normalize(raw.replace(/^\/+/, ''));
    const full = resolve(sceneDir, rel);
    if (!full.startsWith(sceneDir) || !existsSync(full)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(full).toLowerCase()] || 'application/octet-stream' });
    createReadStream(full).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  serverUrl = `http://127.0.0.1:${server.address().port}/export.html`;
}

const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (httpAssets) {
    await page.goto(serverUrl, { waitUntil: 'load', timeout: 300000 });
    const info = await page.evaluate((cp) => window.initExport(cp), cinemaPure);
    console.log(`[EXPORT] http-assets DEM=${info.dem} cinemaPure=${info.cinemaPure}`);
  } else {
    const viewer = readFileSync(viewerPath, 'utf8');
    const scene = readFileSync(absScene, 'utf8');
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">
<div style="position:relative;width:640px;height:360px"><canvas id="c" style="width:100%;height:100%;display:block"></canvas></div>
<script>${viewer.replace(/<\/script/gi, '<\\/script')}</script><script id="scene" type="application/json">${scene.replace(/</g, '\\u003c')}</script>
<script>window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'ultra' }); v.paused = true; v.setScene(JSON.parse(document.getElementById('scene').textContent));${cinemaPure ? ' v.lakeCity?.setPhotorealCinemaMode?.(true);' : ''}</script></body></html>`;
    await page.setContent(html, { waitUntil: 'load', timeout: 300000 });
  }
  const size = await page.evaluate(async (opts) => { const buf = await window.v.exportPresentation(opts); window.__glb = new Uint8Array(buf); return window.__glb.length; }, options);
  const CHUNK = 4 << 20, parts = [];
  for (let offset = 0; offset < size; offset += CHUNK) {
    const b64 = await page.evaluate(([o, n]) => {
      const a = window.__glb.subarray(o, o + n); let s = '';
      for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768));
      return btoa(s);
    }, [offset, CHUNK]);
    parts.push(Buffer.from(b64, 'base64'));
  }
  if (errors.length) throw new Error(errors.join('\n'));
  mkdirSync(dirname(resolve(outPath)), { recursive: true });
  writeFileSync(resolve(outPath), Buffer.concat(parts));
  console.log(`${outPath}: ${(size / 1048576).toFixed(1)} MB`);
} finally {
  await browser.close();
  if (server) server.close();
}
