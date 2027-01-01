/**
 * How fast the world really runs on this Mac: real Chrome, the built-in display's full size, on foot.
 *
 *   node scripts/gokul_aaa/speed.mjs [--out tmp/gokul-aaa/speed-before.json] [--only ft-nand-bhavan,...] [--frames 120]
 *
 * The frame limiter is off, so the numbers are what a frame costs (16.7 ms is 60 a second). At each stop the visitor
 * stands for a moment, then walks forward. Nothing else should be running while this does.
 */
import fs from 'node:fs';
import { arg, openWorld } from './lib.mjs';

const STOPS = ['ft-gokul-gate', 'ft-nand-bhavan', 'ft-village-talab', 'ft-krishna-gyan', 'ft-groves', 'ft-yamuna-ghat', 'ft-kansa-gate', 'ft-darbar', 'ft-karagar', 'ft-dwarka-ghat'];
const only = arg('only')?.split?.(','), N = Number(arg('frames', 110)), OUT = arg('out'), slug = arg('slug', 'gokul-vrindavan-dwarka');
const t0 = Date.now(), { page, gpu, errors, close } = await openWorld({ slug, width: 1728, height: 1040, dsf: 2, args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
await page.evaluate(() => { const v = window.__ff.viewer, c = v.canvas; let e = c; while (e && e !== document.body) { e.style.cssText += ';position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;border:0'; e = e.parentElement; } v.resize(); window.__cap.city.modules.ui?.setFullscreen; c.tabIndex = 0; c.focus(); });
const info = await page.evaluate(() => { const v = window.__ff.viewer, s = v.renderer.getDrawingBufferSize({ set(x, y) { this.x = x; this.y = y; return this; }, multiplyScalar() { return this; }, floor() { return this; } }); return { tier: v.qualityName, pixels: [v.canvas.width, v.canvas.height] }; });
console.log(`${gpu} · ${info.pixels.join(' × ')} pixels · quality ${info.tier} · world ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const run = (n) => page.evaluate((k) => new Promise((done) => { const t = []; let last = performance.now(); const f = () => { const now = performance.now(); t.push(now - last); last = now; if (t.length < k) requestAnimationFrame(f); else done(t); }; requestAnimationFrame(f); }), n);
const stat = (t) => { const s = [...t].sort((a, b) => a - b), q = (p) => +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1); return { median: q(0.5), p95: q(0.95), worst: q(1), over16: Math.round((100 * t.filter((x) => x > 16.7).length) / t.length) }; };
const rows = [];
for (const id of STOPS.filter((s) => !only || only.includes(s))) {
  await page.evaluate((i) => { const C = window.__cap; C.city.travel(i); }, id); await page.waitForTimeout(900);
  const stand = stat(await run(N)); await page.keyboard.down('w'); await run(20); const walk = stat(await run(N)); await page.keyboard.up('w');
  rows.push({ id, stand, walk }); console.log(`${id.padEnd(18)} stand ${String(stand.median).padStart(5)} ms (p95 ${stand.p95})   walk ${String(walk.median).padStart(5)} ms (p95 ${walk.p95}, worst ${walk.worst}, ${walk.over16}% over 16.7)`);
}
await close();
const worst = Math.max(...rows.flatMap((r) => [r.stand.median, r.walk.median])); console.log(`slowest median ${worst} ms = ${Math.round(1000 / worst)} a second · errors ${errors.length} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ gpu, ...info, rows, errors }, null, 1));
