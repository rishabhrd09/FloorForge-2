#!/usr/bin/env node
// Fetch the MediaPipe Pose Landmarker files for Himshikhar Cricket's body tracking into web/vendor/mediapipe/
// (git-ignored; nothing here is committed). Without them the game falls back to a pinned CDN build when online, and to
// the built-in motion tracker when offline.
//
//   node scripts/fetch_mediapipe.mjs            # pinned @mediapipe/tasks-vision + the lite pose model
//   node scripts/fetch_mediapipe.mjs --full     # also the larger, more accurate "full" model (used if present)
//
// Sources: the npm registry tarball for the pinned version, and Google's official model bucket.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '0.10.35';
const TARBALL = `https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-${VERSION}.tgz`;
const MODELS = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
};
const KEEP = /^package\/(vision_bundle\.mjs|wasm\/vision_wasm_internal\.(js|wasm)|wasm\/vision_wasm_nosimd_internal\.(js|wasm)|LICENSE|package\.json)$/;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'web', 'vendor', 'mediapipe');

async function get(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'floorforge-fetch' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

/** Minimal ustar reader (regular files only). */
function* untar(buf) {
  let o = 0;
  while (o + 512 <= buf.length) {
    const h = buf.subarray(o, o + 512);
    if (h.every((b) => b === 0)) return;
    const str = (a, b) => h.subarray(a, b).toString('utf8').replace(/\0.*$/s, '');
    const name = (str(345, 500) ? `${str(345, 500)}/` : '') + str(0, 100);
    const size = parseInt(str(124, 136).trim() || '0', 8);
    const type = String.fromCharCode(h[156] || 48);
    o += 512;
    if (type === '0' || type === '\0') yield { name, data: buf.subarray(o, o + size) };
    o += Math.ceil(size / 512) * 512;
  }
}

const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);

mkdirSync(join(out, 'wasm'), { recursive: true });
console.log(`@mediapipe/tasks-vision@${VERSION} <- ${TARBALL}`);
const tgz = await get(TARBALL);
let n = 0;
for (const f of untar(gunzipSync(tgz))) {
  if (!KEEP.test(f.name)) continue;
  const rel = f.name.replace(/^package\//, '');
  mkdirSync(dirname(join(out, rel)), { recursive: true });
  writeFileSync(join(out, rel), f.data);
  console.log(`  ${rel}  ${(f.data.length / 1024).toFixed(0)} KB  sha256:${sha(f.data)}`);
  n++;
}
if (!existsSync(join(out, 'vision_bundle.mjs'))) throw new Error('vision_bundle.mjs missing from the package');
for (const [k, url] of Object.entries(MODELS)) {
  if (k === 'full' && !process.argv.includes('--full')) continue;
  const b = await get(url);
  writeFileSync(join(out, `pose_landmarker_${k}.task`), b);
  console.log(`  pose_landmarker_${k}.task  ${(b.length / 1024).toFixed(0)} KB  sha256:${sha(b)}`);
}
writeFileSync(join(out, 'VERSION.txt'), `@mediapipe/tasks-vision ${VERSION}\n${TARBALL}\n${MODELS.lite}\n`);
console.log(`done: ${n} package files + model in ${out}`);
