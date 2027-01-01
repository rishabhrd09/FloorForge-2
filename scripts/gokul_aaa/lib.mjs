/**
 * Shared by the picture and speed tools of the Gokul AAA work: opens a built sample in real Chrome on the Apple GPU
 * (ANGLE Metal), with seeded chance. For pictures (`hold: true`) the world stands at time zero while it loads, which takes
 * 17 to 30 s and never twice the same, and from freeze() on its clock only moves in step() and skip(). The same schedule
 * therefore gives the same people in the same poses every time.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.ktx2': 'image/ktx2', '.exr': 'image/x-exr', '.ogg': 'audio/ogg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };

export const arg = (name, dflt = null) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? (process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]) : dflt; };

async function playwright() {
  const cached = path.join(process.env.HOME || '', '.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs');
  for (const c of [process.env.PLAYWRIGHT_PATH, 'playwright', cached].filter(Boolean)) {
    try { const m = await import(c.startsWith('/') ? pathToFileURL(c).href : c); return m.chromium || m.default.chromium; } catch { /* next */ }
  }
  throw new Error('Playwright not found. Install it or set PLAYWRIGHT_PATH to its index.mjs.');
}

function serve(dir) {
  const server = http.createServer((req, res) => {
    if (req.url === '/favicon.ico') { res.writeHead(204); res.end(); return; }      // (Chrome asks for one by itself)
    const full = path.resolve(dir, decodeURIComponent((req.url || '/').split('?')[0].replace(/^\/+/, '') || 'preview.html'));
    if (!full.startsWith(dir + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(full).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

/** Seeded chance before any script of the page runs. */
const SEED = (seed) => `(() => { let a = ${seed} >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; window.__reseed = () => { a = ${seed} >>> 0; }; })();`;

/** Before any script of the page runs: no time passes in the world, and its people do not count frames, until freeze(). */
const HOLD = () => {
  const H = window.__hold = { on: true }, wrap = (o, k, held) => { const run = o[k]; o[k] = function (...a) { return H.on ? held?.(run, this) : run.apply(this, a); }; };
  const look = () => {
    const v = window.__ff?.viewer; if (!v) { requestAnimationFrame(look); return; }
    const tick = v.tick;
    v.tick = function () {
      const lc = this.lakeCity, cast = lc?.dream?.modules?.living?.cast;
      if (lc && H.lc !== lc) { H.lc = lc; wrap(lc, 'updateWorld', (run, self) => run.call(self, 0, 0)); }
      if (cast && H.cast !== cast) { H.cast = cast; wrap(cast, 'update'); }
      return tick.call(this);
    };
  };
  look();
};

/** In the page: a still world that moves one frame at a time, and pictures straight from the drawing buffer. */
const HELPERS = () => {
  const v = window.__ff.viewer, lc = v.lakeCity, city = lc.dream, real = performance.now.bind(performance);
  let clock = null;
  const C = window.__cap = {
    v, lc, city, n: 0,
    /** Stops the page's own loop. From here on time passes only in step() and skip(). A world that was held starts at zero, and so does chance. */
    freeze() {
      if (clock === null) { const H = window.__hold; clock = real(); if (H) { H.on = false; v.time = 0; clock = 1e6; window.__reseed?.(); } performance.now = () => clock; }
      v.paused = true; v.setQualityPreference?.(v.qualityName);
    },
    thaw() { performance.now = real; clock = null; v.lastTick = real(); v.paused = false; },
    size(w, h) { v.renderer.setPixelRatio(1); v.renderer.setSize(w, h, false); v.composer.setSize(w, h, false); v.camera.aspect = w / h; v.camera.updateProjectionMatrix(); v.resized = false; C.w = w; C.h = h; },
    step(n = 1, ms = 1000 / 60) { for (let i = 0; i < n; i++) { clock += ms; v.lastTick = clock - ms; v.resized = false; v.dirty = true; v.paused = false; C.n++; try { v.tick(); } finally { v.paused = true; } } },
    /** Time passes and nothing is drawn. */
    skip(n = 1) { const c = v.composer; c.render = () => {}; try { C.step(n); } finally { delete c.render; } },
    async grab(type = 'image/jpeg', q = 0.94) {
      C.step(1);      // (the buffer is only readable in the task that drew it)
      const blob = await new Promise((r) => v.canvas.toBlob(r, type, q)), buf = new Uint8Array(await blob.arrayBuffer());
      let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768));
      return btoa(s);
    },
    person: (id) => city.modules.living.cast.byId.get(id),
    /** The middle of both eyes, the way the face looks and its up, in scene metres. */
    face(id) {
      const e = C.person(id), b = e.fig.bones, L = b[39], R = b[40]; e.fig.root.updateMatrixWorld(true);
      const p = (o) => { const m = o.matrixWorld.elements; return [m[12], m[13], m[14]]; }, a = p(L), c = p(R), m = b[2] && e.fig.bones.find((x) => x === L.parent).matrixWorld.elements;
      const n = (q) => { const l = Math.hypot(...q); return q.map((x) => x / l); };
      return { eye: a.map((x, i) => (x + c[i]) / 2), fwd: n([-m[8], -m[9], -m[10]]), up: n([m[4], m[5], m[6]]), span: Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), child: e.fig.child };
    },
    /** Lets time pass until nobody is caught in a blink (at most `max` frames). */
    openEyes(id, max = 90) { const b = C.person(id).fig.bones; let best = -9; for (let i = 0; i < 12; i++) { C.step(1); best = Math.max(best, b[34].rotation.x); } for (let i = 0; i < max && b[34].rotation.x < best - 0.02; i++) C.step(1); return best; },
    /** A walking person stands still where the route begins. */
    hold(id, k = 0) { const a = C.person(id).actor; if (!a.path) return; a.s = k * a.path.len; a.hold = true; a.wait = 1e9; a.stopYaw = null; a.placeOnPath(); a.yaw = a.want ?? a.yaw; a.setAct('idle'); },
  };
  return true;
};

/**
 * @param {{ slug?: string, width?: number, height?: number, dsf?: number, seed?: number | null, args?: string[], headless?: boolean, init?: string[], dir?: string | null, hold?: boolean }} o
 */
export async function openWorld({ slug = 'gokul-vrindavan-dwarka', width = 1280, height = 800, dsf = 1, seed = 7, args = [], headless = true, init = [], dir = null, hold = false } = {}) {
  const server = await serve(dir || path.join(ROOT, 'examples', 'gallery', slug)), chromium = await playwright();
  const browser = await chromium.launch({ headless, channel: 'chrome', args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', ...args] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dsf }), errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  if (seed !== null) await page.addInitScript(SEED(seed)); if (hold) await page.addInitScript(HOLD); for (const s of init) await page.addInitScript(s);
  page.setDefaultTimeout(240000);
  await page.goto(`http://127.0.0.1:${server.address().port}/preview.html`, { waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__ff?.ready && window.__ff?.viewer?.lakeCity?.dream && window.__ff.viewer.renderer), null, { timeout: 240000 });
  await page.evaluate(async () => {
    const v = window.__ff.viewer, lc = v.lakeCity; v.setQualityPreference?.(v.qualityName);
    for (const k of ['assetPackReady', 'compressedTexturesReady', 'prewarmReady']) if (lc[k]) await lc[k];
    for (let i = 0; i < 300 && (lc.compressedTextures?.queue?.length || 0) > 0; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
  });
  await page.evaluate(HELPERS);
  const gpu = await page.evaluate(() => { const gl = window.__ff.viewer.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
  if (/swiftshader|llvmpipe|software/i.test(gpu)) console.warn(`WARNING: drawing in software (${gpu})`);
  return { page, browser, server, errors, gpu, close: async () => { await browser.close(); server.close(); } };
}
