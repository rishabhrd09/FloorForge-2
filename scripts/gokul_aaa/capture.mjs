/**
 * The fixed before / after pictures of Shri Krishna's World.
 *
 *   node scripts/gokul_aaa/capture.mjs --out tmp/gokul-aaa/before-fixed [--light morning,golden,night] [--only id,id] [--cameras other.json] [--aim]
 *
 * cameras.json holds every camera in plan metres (x east, y north, z up). `--aim` works the portrait cameras out from the
 * people as they stand now and writes them into cameras.json; that is done once, on the untouched build, and never again.
 *
 * The whole list is always played through, every camera in every light for SLOT frames, and only the pictures asked for are
 * drawn. A picture therefore shows the same moment whether it is taken alone or with all the others.
 *
 * SETTLE: on 6c67226 hair and loose cloth thrash for up to 2.4 s after a jump to someone who was long out of sight (their
 * pendulums take the whole absence as one step). Everybody gets 3 s to come to rest, so the pictures do not show that.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, arg, openWorld } from './lib.mjs';

const FILE = arg('cameras') || path.join(ROOT, 'scripts/gokul_aaa/cameras.json'), spec = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const OUT = path.resolve(arg('out', 'tmp/gokul-aaa/shots')), only = arg('only')?.split?.(','), lights = (arg('light', 'morning,golden,night')).split(','), AIM = arg('aim') !== null, SETTLE = 180, DRAW = Number(arg('draw', 16)), SLOT = 230;
if (AIM && spec.cameras.every((c) => c.eye)) throw new Error(`The cameras in ${FILE} are frozen: every "before" was taken with them.`);
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now(), { page, errors, gpu, close } = await openWorld({ width: 1280, height: 800, hold: true });
console.log(`${gpu} · ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await page.evaluate(() => { const C = window.__cap; C.freeze(); C.city.setCleanCinema?.(true); C.size(1920, 1200); });

if (AIM) {
  for (const c of spec.cameras.filter((q) => q.who)) {
    const shot = await page.evaluate(({ who, turn = 20, rise = 2, dist, fov = 20, hold, drop = 0.03 }) => {
      const C = window.__cap; if (hold !== undefined) C.hold(who, hold); C.step(4);
      const r = C.person(who).fig.root.position; C.city.setCamera([r.x, -r.z - 3, r.y + 1.5], [r.x, -r.z, r.y + 1.2], 40); C.step(30);
      const f = C.face(who), h = Math.atan2(-f.fwd[2], f.fwd[0]) + (turn * Math.PI) / 180, d = dist ?? (f.child ? 0.9 : 1.05), e = (rise * Math.PI) / 180, at = [f.eye[0], -f.eye[2], f.eye[1] - drop];
      return { eye: [at[0] + Math.cos(h) * Math.cos(e) * d, at[1] + Math.sin(h) * Math.cos(e) * d, at[2] + Math.sin(e) * d].map((x) => +x.toFixed(4)), at: at.map((x) => +x.toFixed(4)), fov };
    }, c);
    Object.assign(c, { eye: shot.eye, at: shot.at, fov: shot.fov });
  }
  fs.writeFileSync(FILE, JSON.stringify(spec, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (m, a) => `[${a.replace(/\s+/g, ' ')}]`) + '\n');
}

const asked = (L, c) => lights.includes(L) && (!only || only.includes(c.id)); let n = 0, left = Object.keys(spec.lights).reduce((k, L) => k + spec.cameras.filter((c) => asked(L, c)).length, 0);
for (const L of Object.keys(spec.lights)) {
  if (!left) break;
  await page.evaluate((id) => { const C = window.__cap; C.city.setAtmosphere(id, { quiet: true }); C.skip(8); }, spec.lights[L]);
  for (const c of spec.cameras) {
    if (!left) break;
    const b64 = await page.evaluate(async ({ q, take, settle, draw, slot }) => {
      const C = window.__cap, n0 = C.n, [w, h] = q.who ? [1200, 1500] : q.size || [1920, 1200]; let pic = null;
      if (q.hold !== undefined) C.hold(q.who, q.hold); if (w !== C.w || h !== C.h) C.size(w, h); C.city.setCamera(q.eye, q.at, q.fov);
      if (take) { C.skip(settle - draw); C.step(draw); if (q.who) C.openEyes(q.who, slot - settle - 14); pic = await C.grab(); }
      C.skip(slot - (C.n - n0)); return pic;
    }, { q: c, take: asked(L, c), settle: SETTLE, draw: DRAW, slot: SLOT });
    if (b64) { fs.writeFileSync(path.join(OUT, `${c.id}--${L}.jpg`), Buffer.from(b64, 'base64')); n++; left--; }
  }
}
await close();
console.log(`${n} pictures in ${OUT} · ${((Date.now() - t0) / 1000).toFixed(1)} s · errors ${errors.length}`); if (errors.length) console.log(errors.slice(0, 5).join('\n'));
