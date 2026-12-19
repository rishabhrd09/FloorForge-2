#!/usr/bin/env node
/**
 * Bake GPU-compressed (S3TC, KTX2) copies of Bungalow Lake City's procedural textures for HTTP delivery.
 *
 * The viewer synthesises every surface texture on the GPU (TextureSynth) and paints its leaf atlases into
 * canvases. Offline (file://) that stays as it is. Over HTTP the Lake City asset pack can swap them for baked
 * BC1/BC3 copies of the very same content (web/viewer/src/lake-city/compressed-textures.js), which cuts their
 * GPU memory 4-8x. This script produces those copies:
 *   1. serves examples/gallery/bungalow-lake-city over HTTP and opens preview.html in headless Chromium with the
 *      runtime upgrade switched off (window.__vlcBakeTextures), so the live textures are the uncompressed originals;
 *   2. reads every bakeable texture back (TextureSynth.readRGBA / the atlas canvases) together with what the
 *      runtime will match it by (recipe key + shader hash, or a colour fingerprint);
 *   3. encodes mip chains with scripts/bake_bungalow_lake_city_textures.py (Pillow BC1/BC3; its own BC7 mode 6
 *      encoder for the avatar skin albedo);
 *   4. writes standard KTX2 files (ktx-parse) plus textures/bc/index.json, and registers the index in the asset
 *      pack's manifest.json (files + totalBytes);
 *   5. with --verify, reloads the page normally and reports what the runtime adopted.
 *
 * Usage: node scripts/bake_bungalow_lake_city_textures.mjs [--python <exe>] [--keep-work] [--verify] [--report <json>]
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SAMPLE_DIR = path.join(REPO_ROOT, 'examples', 'gallery', 'bungalow-lake-city');
const ASSETS_DIR = path.join(SAMPLE_DIR, 'assets');
const BC_REL = 'textures/bc';
const OUT_DIR = path.join(ASSETS_DIR, BC_REL);
const KTX_PARSE = path.join(REPO_ROOT, 'web', 'viewer', 'node_modules', 'three', 'examples', 'jsm', 'libs', 'ktx-parse.module.js');
const ENCODER = path.join(REPO_ROOT, 'scripts', 'bake_bungalow_lake_city_textures.py');
const DEFAULT_PLAYWRIGHT_PATH = '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';

// vkFormat per encoding (KTX2 / Vulkan numbering) and the matching Khronos data format descriptor pieces.
const ENCODINGS = {
  'bc1-srgb': { vkFormat: 132, colorModel: 128, transfer: 2, blockBytes: 8, samples: [{ bitOffset: 0, bitLength: 63, channelType: 0 }] },
  'bc1-gray': { vkFormat: 131, colorModel: 128, transfer: 1, blockBytes: 8, samples: [{ bitOffset: 0, bitLength: 63, channelType: 0 }] },
  'bc3-srgb': { vkFormat: 138, colorModel: 130, transfer: 2, blockBytes: 16, samples: [{ bitOffset: 0, bitLength: 63, channelType: 15 }, { bitOffset: 64, bitLength: 63, channelType: 0 }] },
  'bc7-srgb': { vkFormat: 146, colorModel: 134, transfer: 2, blockBytes: 16, samples: [{ bitOffset: 0, bitLength: 127, channelType: 0 }] },
};
const DIR_OF = { synth: 'synth', foliage: 'foliage', avatar: 'avatar' };

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.exr': 'image/x-exr', '.ogg': 'audio/ogg',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
};

function parseArgs(argv) {
  const out = { python: null, keepWork: false, verify: false, report: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--python' && argv[i + 1]) out.python = argv[++i];
    else if (argv[i] === '--keep-work') out.keepWork = true;
    else if (argv[i] === '--verify') out.verify = true;
    else if (argv[i] === '--report' && argv[i + 1]) out.report = path.resolve(argv[++i]);
  }
  return out;
}

async function loadPlaywright() {
  const envPath = process.env.PLAYWRIGHT_PATH;
  if (envPath && fs.existsSync(envPath)) return import(pathToFileURL(envPath).href);
  try {
    return await import('playwright');
  } catch {
    if (fs.existsSync(DEFAULT_PLAYWRIGHT_PATH)) return import(pathToFileURL(DEFAULT_PLAYWRIGHT_PATH).href);
    throw new Error('Playwright not found; set PLAYWRIGHT_PATH.');
  }
}

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0].replace(/^\/+/, '') || 'preview.html');
      const full = path.resolve(rootDir, rel);
      if ((full !== rootDir && !full.startsWith(rootDir + path.sep)) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, url: `http://127.0.0.1:${srv.address().port}/preview.html` }));
  });
}

// Same 64-bit hash as compressed-textures.js hashString (file names only).
function hashString(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

async function launch(chromium) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  return { browser, page, errors };
}

async function bootLakeCity(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__ff?.ready && window.__ff?.viewer?.lakeCity && window.__ff?.viewer?.renderer), null, { timeout: 180000 });
  await page.evaluate(async () => { const lc = window.__ff.viewer.lakeCity; if (lc.assetPackReady) await lc.assetPackReady; });
  await page.waitForTimeout(1500);
}

function pythonExe(explicit) {
  if (explicit) return explicit;
  const venv = path.join(REPO_ROOT, '.venv', 'bin', 'python');
  return fs.existsSync(venv) ? venv : 'python3';
}

function ktx2Bytes(ktx, enc, width, height, levels) {
  const spec = ENCODINGS[enc];
  const c = ktx.createDefaultContainer();
  c.vkFormat = spec.vkFormat;
  c.typeSize = 1;
  c.pixelWidth = width;
  c.pixelHeight = height;
  c.pixelDepth = 0;
  c.layerCount = 0;
  c.faceCount = 1;
  c.supercompressionScheme = 0;
  c.levelCount = levels.length;
  c.levels = levels.map((data) => ({ levelData: data, uncompressedByteLength: data.byteLength }));
  const dfd = c.dataFormatDescriptor[0];
  dfd.colorModel = spec.colorModel;
  dfd.colorPrimaries = 1; // BT.709
  dfd.transferFunction = spec.transfer;
  dfd.flags = 0;
  dfd.texelBlockDimension = [3, 3, 0, 0];
  dfd.bytesPlane = [spec.blockBytes, 0, 0, 0, 0, 0, 0, 0];
  dfd.samples = spec.samples.map((s) => ({ ...s, samplePosition: [0, 0, 0, 0], sampleLower: 0, sampleUpper: 0xffffffff }));
  c.keyValue.KTXwriter = 'FloorForge bake_bungalow_lake_city_textures (Pillow BCn + ktx-parse)';
  return ktx.write(c);
}

async function verifyRuntime(chromium, url) {
  const { browser, page, errors } = await launch(chromium);
  try {
    await bootLakeCity(page, url);
    const stats = await page.evaluate(async () => {
      const lc = window.__ff.viewer.lakeCity;
      await lc.compressedTexturesReady;
      for (let i = 0; i < 240 && (lc.compressedTextures?.queue?.length || 0) > 0; i++) {
        window.__ff.viewer.dirty = true;
        await new Promise((r) => requestAnimationFrame(r));
      }
      for (let i = 0; i < 10; i++) { window.__ff.viewer.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
      return lc.compressedTextures?.getStats?.() || null;
    });
    return { stats, errors };
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = parseArgs(process.argv);
  const { chromium } = await loadPlaywright();
  const ktx = await import(pathToFileURL(KTX_PARSE).href);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-texture-bake-'));
  const { server, url } = await startStaticServer(SAMPLE_DIR);
  const t0 = Date.now();
  try {
    const { browser, page, errors } = await launch(chromium);
    await page.addInitScript(() => { window.__vlcBakeTextures = true; });
    let targets;
    let quality;
    try {
      await bootLakeCity(page, url);
      ({ targets, quality } = await page.evaluate(() => {
        const v = window.__ff.viewer;
        return { targets: v.lakeCity.compressedTextures.describeBakeTargets(), quality: v.qualityName };
      }));
      const jobs = [];
      const readBack = async (type, key, slot) => {
        const b64 = await page.evaluate(({ type, key, slot }) => {
          const src = window.__ff.viewer.lakeCity.compressedTextures.bakeSource(type, key, slot);
          if (!src) return null;
          const px = src.pixels;
          let s = '';
          for (let i = 0; i < px.length; i += 32768) s += String.fromCharCode.apply(null, px.subarray(i, i + 32768));
          return { width: src.width, height: src.height, data: btoa(s) };
        }, { type, key, slot });
        if (!b64) throw new Error(`no pixels for ${type} ${key} ${slot}`);
        return b64;
      };
      for (const t of targets.synth) {
        const id = hashString(t.key);
        for (const slot of ['map', 'roughnessMap']) {
          if (slot === 'roughnessMap' && t.ormHeightRead) continue;
          const px = await readBack('synth', t.key, slot);
          const name = `${id}-${slot === 'map' ? 'albedo' : 'rough'}`;
          fs.writeFileSync(path.join(work, `${name}.rgba`), Buffer.from(px.data, 'base64'));
          jobs.push({ id: name, type: 'synth', key: t.key, slot, width: px.width, height: px.height, src: `${name}.rgba`, encoding: slot === 'map' ? 'bc1-srgb' : 'bc1-gray' });
        }
      }
      for (const f of targets.foliage) {
        const px = await readBack('foliage', f.name, 'map');
        const name = `foliage-${f.name}`;
        fs.writeFileSync(path.join(work, `${name}.rgba`), Buffer.from(px.data, 'base64'));
        jobs.push({ id: name, type: 'foliage', key: f.name, slot: 'map', width: px.width, height: px.height, src: `${name}.rgba`, encoding: 'bc3-srgb' });
      }
      for (const a of targets.avatar || []) {
        const px = await readBack('avatar', a.name, a.slot);
        const name = `avatar-${a.name}`;
        fs.writeFileSync(path.join(work, `${name}.rgba`), Buffer.from(px.data, 'base64'));
        jobs.push({ id: name, type: 'avatar', key: a.name, slot: a.slot, width: px.width, height: px.height, src: `${name}.rgba`, encoding: a.srgb ? 'bc7-srgb' : 'bc1-gray' });
      }
      fs.writeFileSync(path.join(work, 'jobs.json'), JSON.stringify(jobs, null, 1));
      if (errors.length) console.warn('page errors during bake:', errors.slice(0, 5));
      console.log(`read back ${jobs.length} textures (${targets.synth.length} synth recipes, ${targets.foliage.length} leaf atlases, ${(targets.avatar || []).length} avatar maps) at quality ${quality}`);
    } finally {
      await browser.close();
    }

    const encOut = path.join(work, 'encoded');
    execFileSync(pythonExe(args.python), [ENCODER, path.join(work, 'jobs.json'), encOut], { stdio: 'inherit' });
    const results = JSON.parse(fs.readFileSync(path.join(encOut, 'result.json'), 'utf8'));
    const jobs = JSON.parse(fs.readFileSync(path.join(work, 'jobs.json'), 'utf8'));

    fs.rmSync(OUT_DIR, { recursive: true, force: true });
    fs.mkdirSync(path.join(OUT_DIR, 'synth'), { recursive: true });
    fs.mkdirSync(path.join(OUT_DIR, 'foliage'), { recursive: true });
    fs.mkdirSync(path.join(OUT_DIR, 'avatar'), { recursive: true });
    const index = {
      version: 1,
      generator: 'scripts/bake_bungalow_lake_city_textures.mjs',
      encoder: 'Pillow BC1/BC3 (S3TC); BC7 mode 6 (bake_bungalow_lake_city_textures.py) for avatar albedo; mips box-filtered in linear light',
      quality,
      notes: 'Runtime match: synth entries by exact TextureSynth cache key + shader source hash; foliage by colour fingerprint; avatar maps by a hash of the embedded image source (BC7 entries need EXT_texture_compression_bptc). ORM entries store roughness only (R=G=B) and are never used for materials that read height.',
      synth: {},
      foliage: {},
      avatar: {},
    };
    const quality2 = { synth: {}, foliage: {}, avatar: {} };
    let rawBytes = 0, bakedBytes = 0;
    for (const job of jobs) {
      const res = results[job.id];
      const blob = fs.readFileSync(path.join(encOut, `${job.id}.bin`));
      const levels = [];
      let off = 0;
      for (const n of res.levels) { levels.push(new Uint8Array(blob.buffer, blob.byteOffset + off, n)); off += n; }
      const bytes = ktx2Bytes(ktx, job.encoding, job.width, job.height, levels);
      const parsed = ktx.read(bytes);
      if (parsed.vkFormat !== ENCODINGS[job.encoding].vkFormat || parsed.levels.length !== levels.length) throw new Error(`KTX2 round-trip failed for ${job.id}`);
      const rel = `${DIR_OF[job.type]}/${job.id}.ktx2`;
      fs.writeFileSync(path.join(OUT_DIR, rel), bytes);
      rawBytes += Math.round(job.width * job.height * 4 * 4 / 3);
      bakedBytes += res.bytes;
      const entry = { file: rel, vkFormat: ENCODINGS[job.encoding].vkFormat, bytes: bytes.byteLength };
      if (job.type === 'synth') {
        const t = targets.synth.find((x) => x.key === job.key);
        index.synth[job.key] ||= { kind: t.kind, size: t.size, shaderHash: t.shaderHash };
        index.synth[job.key][job.slot] = entry;
        quality2.synth[`${t.kind}:${job.slot}:${job.id}`] = res.quality;
      } else if (job.type === 'avatar') {
        const a = targets.avatar.find((x) => x.name === job.key);
        index.avatar[job.key] = { ...entry, width: job.width, height: job.height, srcHash: a.srcHash };
        quality2.avatar[job.key] = res.quality;
      } else {
        const f = targets.foliage.find((x) => x.name === job.key);
        index.foliage[job.key] = { ...entry, width: job.width, height: job.height, fingerprint: f.fingerprint };
        quality2.foliage[job.key] = res.quality;
      }
    }
    index.stats = {
      files: jobs.length,
      synthRecipes: Object.keys(index.synth).length,
      foliageAtlases: Object.keys(index.foliage).length,
      avatarMaps: Object.keys(index.avatar).length,
      uncompressedMB: +(rawBytes / 1048576).toFixed(1),
      compressedMB: +(bakedBytes / 1048576).toFixed(1),
    };
    fs.writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify(index, null, 1) + '\n');

    // Register the bake in the asset pack manifest, in the format scripts/generate_lake_city_assets.py writes
    // (files: { rel: { bytes, sha256 } } sorted by path parts, totalBytes = their sum).
    const manifestPath = path.join(ASSETS_DIR, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.compressedTextures = `${BC_REL}/index.json`;
    const files = Object.fromEntries(Object.entries(manifest.files || {}).filter(([rel]) => !rel.startsWith(`${BC_REL}/`)));
    const bcFiles = [`${BC_REL}/index.json`, ...jobs.map((j) => `${BC_REL}/${DIR_OF[j.type]}/${j.id}.ktx2`)];
    for (const rel of bcFiles) {
      const buf = fs.readFileSync(path.join(ASSETS_DIR, rel));
      files[rel] = { bytes: buf.byteLength, sha256: createHash('sha256').update(buf).digest('hex') };
    }
    const byParts = (a, b) => {
      const pa = a.split('/'), pb = b.split('/');
      for (let i = 0; i < Math.min(pa.length, pb.length); i++) if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
      return pa.length - pb.length;
    };
    manifest.files = Object.fromEntries(Object.keys(files).sort(byParts).map((rel) => [rel, files[rel]]));
    manifest.totalBytes = Object.values(manifest.files).reduce((sum, f) => sum + Number(f.bytes || 0), 0);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

    const report = { seconds: +((Date.now() - t0) / 1000).toFixed(1), quality, stats: index.stats, metrics: quality2 };
    if (args.verify) report.verify = await verifyRuntime(chromium, url);
    if (args.report) fs.writeFileSync(args.report, JSON.stringify(report, null, 1) + '\n');
    console.log(JSON.stringify({ seconds: report.seconds, quality, stats: index.stats, verify: report.verify?.stats || undefined, verifyErrors: report.verify?.errors?.slice(0, 5) }, null, 1));
  } finally {
    server.close();
    if (!args.keepWork) fs.rmSync(work, { recursive: true, force: true });
    else console.log(`work dir kept: ${work}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
