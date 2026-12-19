// HTTP-mode progressive texture upgrade for Bungalow Lake City.
//
// TextureSynth renders every procedural surface into RGBA8 render targets, and the vegetation paints its leaf
// atlases into canvases. Both stay exactly as they are offline (file://). Over HTTP, the asset pack can ship
// BC1/BC3 (S3TC) KTX2 copies of that same content, baked by scripts/bake_bungalow_lake_city_textures.mjs:
//   - albedo maps          -> BC1 sRGB   (8x smaller than RGBA8)
//   - ORM maps             -> BC1, roughness only (R=G=B), skipped for materials that read height (.a)
//   - foliage leaf atlases -> BC3 sRGB   (4x smaller, alpha kept for alpha testing)
//   - avatar skin albedo   -> BC7 sRGB   (4x smaller; mode 6 keeps the flat skin and cloth colours exact)
//   - avatar roughness     -> BC1, roughness only (R=G=B)
// Each copy is matched to the live texture by its exact recipe (TextureSynth cache key + shader source hash) or,
// for painted atlases, by a coarse colour fingerprint, so a stale bake is skipped rather than shown. The swap is
// done in place on the existing THREE.Texture objects: every material, uniform and cache entry that holds them
// keeps working, no material changes program, and the old GPU storage is released.
import * as THREE from 'three';
import { read as readKTX2 } from 'three/addons/libs/ktx-parse.module.js';
import { AVATAR_ALBEDO_URI, AVATAR_ROUGH_URI } from '../bungalow-live/avatar-asset.generated.js';

export const VK_FORMAT = Object.freeze({
  BC1_RGB_UNORM: 131,
  BC1_RGB_SRGB: 132,
  BC3_UNORM: 137,
  BC3_SRGB: 138,
  BC7_UNORM: 145,
  BC7_SRGB: 146,
});

const THREE_FORMAT = {
  131: THREE.RGB_S3TC_DXT1_Format,
  132: THREE.RGB_S3TC_DXT1_Format,
  137: THREE.RGBA_S3TC_DXT5_Format,
  138: THREE.RGBA_S3TC_DXT5_Format,
  145: THREE.RGBA_BPTC_Format,
  146: THREE.RGBA_BPTC_Format,
};
const SRGB_FORMATS = new Set([132, 138, 146]);
const BLOCK_BYTES = { 131: 8, 132: 8, 137: 16, 138: 16, 145: 16, 146: 16 };
const BPTC_FORMATS = new Set([145, 146]);

// The avatar's embedded image maps (web/viewer/src/bungalow-live/avatar-asset.generated.js), by bake name. Live
// textures are recognised by their image source; the bake records a hash of it so a changed avatar is skipped.
const AVATAR_SOURCES = { albedo: AVATAR_ALBEDO_URI, roughness: AVATAR_ROUGH_URI };
const AVATAR_SLOTS = { albedo: 'map', roughness: 'roughnessMap' };
const _avatarHashes = new Map();
function avatarSourceHash(name) {
  if (!_avatarHashes.has(name)) _avatarHashes.set(name, AVATAR_SOURCES[name] ? hashString(AVATAR_SOURCES[name]) : null);
  return _avatarHashes.get(name);
}

// Live avatar textures (every avatar instance creates its own) per bake name.
export function avatarSourceTextures(root) {
  const out = new Map();
  root?.traverse?.((o) => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      for (const [name, slot] of Object.entries(AVATAR_SLOTS)) {
        const tex = m?.[slot];
        const src = AVATAR_SOURCES[name];
        if (!tex || !src || tex.isCompressedTexture || tex.image?.src !== src) continue;
        if (!out.has(name)) out.set(name, new Set());
        out.get(name).add(tex);
      }
    }
  });
  return out;
}

// Level-0 RGBA rows of a decoded image texture, in upload order (row 0 = v 0), or null before the image loads.
function imageTexturePixels(texture, image = texture?.image) {
  const w = image?.naturalWidth || image?.width, h = image?.naturalHeight || image?.height;
  if (!w || !h || (image.complete === false)) return null;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : (typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : null);
  const ctx = c?.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  const px = ctx.getImageData(0, 0, w, h).data;
  if (texture.flipY === false) return { width: w, height: h, pixels: px };
  const rows = new Uint8ClampedArray(px.length), stride = w * 4;
  for (let y = 0; y < h; y++) rows.set(px.subarray((h - 1 - y) * stride, (h - y) * stride), y * stride);
  return { width: w, height: h, pixels: rows };
}

// Leaf atlases of web/viewer/src/foliage-textures.js, by FoliageTextures property name.
export const FOLIAGE_ATLASES = ['cluster', 'clusterLight', 'leaves', 'flowers', 'fronds', '_gardenLeaves', '_gardenFlowers'];

// 64-bit string hash (cyrb53-style, two 32-bit lanes) as 16 hex characters.
export function hashString(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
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

// Identifies the GLSL that produced a synthesised kind: a bake is only valid for the exact same shader source.
export function synthShaderHash(synth, kind) {
  const m = synth.material(kind);
  return hashString(`${m.vertexShader}\n${m.fragmentShader}`);
}

// Coarse 8x8 grid of mean RGBA values (256 bytes, hex). Robust to sub-pixel anti-aliasing differences between
// machines, but any real change to a painted atlas (palette, layout, density) moves it.
export function rgbaFingerprint(pixels, width, height, grid = 8) {
  const sums = new Float64Array(grid * grid * 4);
  const counts = new Float64Array(grid * grid);
  for (let y = 0; y < height; y++) {
    const gy = Math.min(grid - 1, Math.floor((y * grid) / height));
    for (let x = 0; x < width; x++) {
      const gx = Math.min(grid - 1, Math.floor((x * grid) / width));
      const cell = gy * grid + gx;
      const i = (y * width + x) * 4;
      sums[cell * 4] += pixels[i];
      sums[cell * 4 + 1] += pixels[i + 1];
      sums[cell * 4 + 2] += pixels[i + 2];
      sums[cell * 4 + 3] += pixels[i + 3];
      counts[cell]++;
    }
  }
  let hex = '';
  for (let c = 0; c < grid * grid; c++) {
    for (let k = 0; k < 4; k++) {
      const v = Math.round(sums[c * 4 + k] / Math.max(1, counts[c]));
      hex += v.toString(16).padStart(2, '0');
    }
  }
  return hex;
}

export function fingerprintDistance(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !a.length) return { max: Infinity, mean: Infinity };
  let max = 0, sum = 0;
  const n = a.length / 2;
  for (let i = 0; i < a.length; i += 2) {
    const d = Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16));
    if (d > max) max = d;
    sum += d;
  }
  return { max, mean: sum / n };
}

export function fingerprintMatches(a, b) {
  const d = fingerprintDistance(a, b);
  return d.max <= 8 && d.mean <= 1.5;
}

// Pixels of a canvas-backed texture (CanvasTexture / painted atlas), top row first.
export function canvasTexturePixels(texture) {
  const img = texture?.image;
  if (!img || !img.width || !img.height || typeof img.getContext !== 'function') return null;
  const ctx = img.getContext('2d');
  if (!ctx) return null;
  return { width: img.width, height: img.height, pixels: ctx.getImageData(0, 0, img.width, img.height).data };
}

// Parses one baked KTX2 file into three.js compressed mip levels, validating it against what the index promised.
export function parseBakedKTX2(buffer, { vkFormat, width, height }) {
  const c = readKTX2(new Uint8Array(buffer));
  if (c.vkFormat !== vkFormat || !THREE_FORMAT[vkFormat]) throw new Error(`unexpected vkFormat ${c.vkFormat}`);
  if (c.supercompressionScheme !== 0) throw new Error('supercompressed KTX2 is not expected here');
  if ((width && c.pixelWidth !== width) || (height && c.pixelHeight !== height)) throw new Error(`size ${c.pixelWidth}x${c.pixelHeight} != ${width}x${height}`);
  const blockBytes = BLOCK_BYTES[vkFormat];
  const mipmaps = [];
  let bytes = 0;
  for (let i = 0; i < c.levels.length; i++) {
    const w = Math.max(1, c.pixelWidth >> i), h = Math.max(1, c.pixelHeight >> i);
    const data = c.levels[i].levelData;
    if (data.byteLength !== Math.ceil(w / 4) * Math.ceil(h / 4) * blockBytes) throw new Error(`level ${i} has ${data.byteLength} bytes`);
    mipmaps.push({ data, width: w, height: h });
    bytes += data.byteLength;
  }
  if (!mipmaps.length) throw new Error('no mip levels');
  return { mipmaps, format: THREE_FORMAT[vkFormat], srgb: SRGB_FORMATS.has(vkFormat), width: c.pixelWidth, height: c.pixelHeight, bytes, vkFormat };
}

// Turns an existing texture object into a compressed one holding `ktx`. The caller must already have released
// the texture's previous GPU storage (render target dispose / texture.dispose()).
export function convertTextureInPlace(texture, ktx) {
  texture.isRenderTargetTexture = false;
  texture.renderTarget = null;
  texture.isCompressedTexture = true;
  texture.source = new THREE.Source({ width: ktx.width, height: ktx.height });
  texture.mipmaps = ktx.mipmaps;
  texture.format = ktx.format;
  texture.type = THREE.UnsignedByteType;
  texture.internalFormat = null;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.premultiplyAlpha = false;
  texture.unpackAlignment = 4;
  texture.minFilter = ktx.mipmaps.length > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// --- CPU decoders (export only: GLB writers need plain RGBA pixels) -------------------------------------------
function rgb565(c) {
  const r = (c >> 11) & 31, g = (c >> 5) & 63, b = c & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
}

function decodeColorBlock(src, o, out, ow, bx, by, w, h, forceFourColor) {
  const c0 = src[o] | (src[o + 1] << 8), c1 = src[o + 2] | (src[o + 3] << 8);
  const p0 = rgb565(c0), p1 = rgb565(c1);
  const pal = [p0, p1];
  if (forceFourColor || c0 > c1) {
    pal.push(p0.map((v, k) => Math.round((2 * v + p1[k]) / 3)), p0.map((v, k) => Math.round((v + 2 * p1[k]) / 3)));
  } else {
    pal.push(p0.map((v, k) => Math.round((v + p1[k]) / 2)), [0, 0, 0]);
  }
  const bits = src[o + 4] | (src[o + 5] << 8) | (src[o + 6] << 16) | (src[o + 7] << 24);
  for (let py = 0; py < 4; py++) {
    for (let px = 0; px < 4; px++) {
      const x = bx * 4 + px, y = by * 4 + py;
      if (x >= w || y >= h) continue;
      const idx = (bits >>> (2 * (py * 4 + px))) & 3;
      const i = (y * ow + x) * 4;
      out[i] = pal[idx][0]; out[i + 1] = pal[idx][1]; out[i + 2] = pal[idx][2];
    }
  }
}

function decodeAlphaBlock(src, o, out, ow, bx, by, w, h) {
  const a0 = src[o], a1 = src[o + 1];
  const pal = [a0, a1];
  if (a0 > a1) for (let k = 1; k < 7; k++) pal.push(Math.round(((7 - k) * a0 + k * a1) / 7));
  else { for (let k = 1; k < 5; k++) pal.push(Math.round(((5 - k) * a0 + k * a1) / 5)); pal.push(0, 255); }
  let lo = 0, hi = 0;
  for (let k = 0; k < 3; k++) lo |= src[o + 2 + k] << (8 * k);
  for (let k = 0; k < 3; k++) hi |= src[o + 5 + k] << (8 * k);
  for (let p = 0; p < 16; p++) {
    const x = bx * 4 + (p & 3), y = by * 4 + (p >> 2);
    if (x >= w || y >= h) continue;
    const idx = p < 8 ? (lo >>> (3 * p)) & 7 : (hi >>> (3 * (p - 8))) & 7;
    out[(y * ow + x) * 4 + 3] = pal[idx];
  }
}

// Decodes BC1 (RGB) or BC3 level data into RGBA8 rows (same row order as the data).
export function decodeBC(data, width, height, format) {
  const out = new Uint8ClampedArray(width * height * 4);
  const bc3 = format === THREE.RGBA_S3TC_DXT5_Format;
  const blockBytes = bc3 ? 16 : 8;
  const bw = Math.ceil(width / 4), bh = Math.ceil(height / 4);
  if (!bc3) for (let i = 3; i < out.length; i += 4) out[i] = 255;
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const o = (by * bw + bx) * blockBytes;
      if (bc3) {
        decodeAlphaBlock(data, o, out, width, bx, by, width, height);
        decodeColorBlock(data, o + 8, out, width, bx, by, width, height, true);
      } else {
        decodeColorBlock(data, o, out, width, bx, by, width, height, false);
      }
    }
  }
  return out;
}

// Rebuilds a tangent-space normal map image as a two-channel RG8 texture (z is reconstructed in the shader), so it
// can replace a packed synthesised normal map without changing the material's program. Keeps the image's
// orientation: an image texture is uploaded with flipY, so its bottom row becomes row 0 here.
export function toPackedNormalTexture(texture) {
  const img = texture?.image;
  const width = img?.width, height = img?.height;
  if (!width || !height || typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const src = ctx.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(width * height * 2);
  for (let y = 0; y < height; y++) {
    const sy = texture.flipY === false ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const i = (sy * width + x) * 4, o = (y * width + x) * 2;
      data[o] = src[i];
      data[o + 1] = src[i + 1];
    }
  }
  const out = new THREE.DataTexture(data, width, height, THREE.RGFormat, THREE.UnsignedByteType);
  out.colorSpace = THREE.NoColorSpace;
  out.wrapS = texture.wrapS;
  out.wrapT = texture.wrapT;
  out.anisotropy = texture.anisotropy;
  out.generateMipmaps = true;
  out.minFilter = THREE.LinearMipmapLinearFilter;
  out.magFilter = THREE.LinearFilter;
  out.unpackAlignment = 2;
  out.name = texture.name ? `${texture.name}-rg` : 'packed-normal';
  out.userData.vlcPackedNormal = true;
  out.needsUpdate = true;
  return out;
}

// RGBA rows (GL order, like a render-target read) of a toPackedNormalTexture result, z rebuilt as the shader does.
export function unpackNormalRGBA(texture) {
  const img = texture?.image;
  if (!texture?.userData?.vlcPackedNormal || !img?.data || !img.width || !img.height) return null;
  const { width, height, data } = img;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, n = width * height; i < n; i++) {
    const r = data[i * 2], g = data[i * 2 + 1];
    const x = r / 127.5 - 1, y = g / 127.5 - 1;
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    pixels[i * 4] = r;
    pixels[i * 4 + 1] = g;
    pixels[i * 4 + 2] = Math.round((z * 0.5 + 0.5) * 255);
    pixels[i * 4 + 3] = 255;
  }
  return { width, height, pixels };
}

export function isPackedNormalTexture(texture) {
  return Boolean(texture) && (texture.format === THREE.RGFormat || texture.format === THREE.RG11_EAC_Format || texture.format === THREE.RED_GREEN_RGTC2_Format);
}

// GPU bytes of an uploaded RGBA8 image texture (with its mip chain when it has one).
function imageBytes(texture) {
  const img = texture?.image;
  const w = img?.naturalWidth || img?.width || 0, h = img?.naturalHeight || img?.height || 0;
  return Math.round(w * h * 4 * (texture?.generateMipmaps ? 4 / 3 : 1));
}

function rtBytes(texture) {
  const w = texture?.image?.width || 0, h = texture?.image?.height || 0;
  const bpp = texture?.format === THREE.RGFormat ? 2 : 4;
  return Math.round(w * h * bpp * (texture?.generateMipmaps === false ? 1 : 4 / 3));
}

// Materials whose shader reads the ORM map's height channel (rain puddles) need it uncompressed.
export function collectHeightReadingTextures(root) {
  const out = new Set();
  root?.traverse?.((o) => {
    for (const m of [].concat(o.material || [])) {
      if (m?.userData?.__vlcTactile && m.roughnessMap) out.add(m.roughnessMap);
    }
  });
  return out;
}

export class LakeCityCompressedTextures {
  constructor(viewer, { enabled = true, perFrame = 4, perFrameBytes = 3 * 1024 * 1024 } = {}) {
    this.viewer = viewer;
    // Bakes read the uncompressed originals, so they switch the upgrade off (window.__vlcBakeTextures).
    this.enabled = enabled && !globalThis.__vlcBakeTextures;
    this.perFrame = perFrame;
    this.perFrameBytes = perFrameBytes;
    this.state = this.enabled ? 'idle' : 'off';
    this.queue = [];
    this.adopted = new Map(); // texture -> { type, key, slot, ktx }
    this.stats = { synthMaps: 0, synthOrm: 0, foliage: 0, avatar: 0, skipped: {}, compressedBytes: 0, releasedBytes: 0, errors: [] };
    this._disposed = false;
  }

  supported() {
    const ext = this.viewer?.renderer?.extensions;
    return Boolean(ext?.has?.('WEBGL_compressed_texture_s3tc') && ext?.has?.('WEBGL_compressed_texture_s3tc_srgb'));
  }

  _skip(reason) {
    this.stats.skipped[reason] = (this.stats.skipped[reason] || 0) + 1;
  }

  // Collects the textures that have a valid baked copy and fetches those copies. Adoption itself happens a few
  // textures per frame in update().
  async load({ baseUrl, manifest, fetchImpl = globalThis.fetch?.bind(globalThis) } = {}) {
    if (!this.enabled || this._disposed) return this.getStats();
    const rel = manifest?.compressedTextures;
    if (!rel || !baseUrl || !fetchImpl) { this.state = 'off'; return this.getStats(); }
    if (!this.supported()) { this.state = 'unsupported'; return this.getStats(); }
    this.state = 'loading';
    let index = null;
    try {
      const res = await fetchImpl(`${baseUrl}/${rel}`);
      index = res.ok ? await res.json() : null;
    } catch { index = null; }
    if (!index || this._disposed) { this.state = this._disposed ? 'disposed' : 'missing'; return this.getStats(); }
    const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/') + 1) : '';
    const jobs = this._collectJobs(index, dir);
    await Promise.all(jobs.map(async (job) => {
      try {
        const res = await fetchImpl(`${baseUrl}/${job.file}`);
        if (!res.ok) { this._skip('fileMissing'); return; }
        job.ktx = parseBakedKTX2(await res.arrayBuffer(), job);
        this.queue.push(job);
      } catch (err) {
        this._skip('fileInvalid');
        if (this.stats.errors.length < 4) this.stats.errors.push(`${job.file}: ${err?.message || err}`);
      }
    }));
    if (this._disposed) { this.queue.length = 0; this.state = 'disposed'; return this.getStats(); }
    this.state = this.queue.length ? 'adopting' : 'ready';
    return this.getStats();
  }

  _collectJobs(index, dir) {
    const jobs = [];
    const v = this.viewer;
    const synth = v.synth;
    const heightReaders = collectHeightReadingTextures(v.scene);
    const shaderHashes = new Map();
    if (synth?.cache && index.synth) {
      for (const [key, out] of synth.cache) {
        const entry = index.synth[key];
        if (!entry) { this._skip('notBaked'); continue; }
        const kind = synth.recipes?.get(out.map)?.kind;
        if (!kind) { this._skip('noRecipe'); continue; }
        if (!shaderHashes.has(kind)) shaderHashes.set(kind, synthShaderHash(synth, kind));
        if (shaderHashes.get(kind) !== entry.shaderHash) { this._skip('shaderChanged'); continue; }
        for (const slot of ['map', 'roughnessMap']) {
          const e = entry[slot];
          const tex = out[slot];
          if (!e || !tex || !synth.owner(tex)) continue;
          if (slot === 'roughnessMap' && heightReaders.has(tex)) { this._skip('heightRead'); continue; }
          const size = synth.recipes.get(tex)?.size;
          jobs.push({ type: 'synth', key, slot, texture: tex, file: dir + e.file, vkFormat: e.vkFormat, width: size, height: size });
        }
      }
    }
    const atlases = v.vegetation?.tex;
    if (atlases && index.foliage) {
      for (const name of FOLIAGE_ATLASES) {
        const tex = atlases[name];
        const entry = index.foliage[name.replace(/^_/, '')];
        if (!tex || !entry || this.adopted.has(tex)) continue;
        const px = canvasTexturePixels(tex);
        if (!px || px.width !== entry.width || px.height !== entry.height) { this._skip('foliageSize'); continue; }
        if (!fingerprintMatches(rgbaFingerprint(px.pixels, px.width, px.height), entry.fingerprint)) { this._skip('foliageChanged'); continue; }
        jobs.push({ type: 'foliage', key: name, slot: 'map', texture: tex, file: dir + entry.file, vkFormat: entry.vkFormat, width: entry.width, height: entry.height });
      }
    }
    if (index.avatar) {
      const bptc = Boolean(v.renderer?.extensions?.has?.('EXT_texture_compression_bptc'));
      const live = avatarSourceTextures(v.scene);
      for (const [name, entry] of Object.entries(index.avatar)) {
        const textures = live.get(name);
        if (!textures?.size) { this._skip('avatarAbsent'); continue; }
        if (entry.srcHash !== avatarSourceHash(name)) { this._skip('avatarChanged'); continue; }
        if (BPTC_FORMATS.has(entry.vkFormat) && !bptc) { this._skip('noBptc'); continue; }
        for (const tex of textures) {
          if (this.adopted.has(tex)) continue;
          jobs.push({ type: 'avatar', key: name, slot: AVATAR_SLOTS[name], texture: tex, file: dir + entry.file, vkFormat: entry.vkFormat, width: entry.width, height: entry.height });
        }
      }
    }
    return jobs;
  }

  // Adopts a bounded number of fetched copies per frame (the upload and render-target release are cheap, but a
  // whole batch in one frame would still show up as a hitch).
  update() {
    if (!this.queue.length || this._disposed) return 0;
    let n = 0, bytes = 0;
    while (this.queue.length && n < this.perFrame && bytes < this.perFrameBytes) {
      const job = this.queue.shift();
      if (this._adopt(job)) { n++; bytes += job.ktx.bytes; }
    }
    if (!this.queue.length) this.state = 'ready';
    if (n) this.viewer.dirty = true;
    return n;
  }

  _adopt(job) {
    const { texture, ktx } = job;
    const wantSrgb = texture.colorSpace === THREE.SRGBColorSpace;
    if (wantSrgb !== ktx.srgb) { this._skip('colorSpace'); return false; }
    const released = job.type === 'avatar' ? imageBytes(texture) : rtBytes(texture);
    const originalImage = job.type === 'avatar' ? texture.image : null;
    const originalFlipY = texture.flipY;
    if (job.type === 'synth') {
      if (!this.viewer.synth.releaseTarget(texture)) { this._skip('targetGone'); return false; }
    } else {
      texture.dispose();
    }
    convertTextureInPlace(texture, ktx);
    // The avatar stays hidden until walk mode: its maps upload on first use, as the originals did.
    if (job.type !== 'avatar') {
      try { this.viewer.renderer?.initTexture?.(texture); } catch { /* uploaded on first use instead */ }
    }
    this.adopted.set(texture, { type: job.type, key: job.key, slot: job.slot, originalImage, originalFlipY });
    if (job.type === 'foliage') this.stats.foliage++;
    else if (job.type === 'avatar') this.stats.avatar++;
    else if (job.slot === 'map') this.stats.synthMaps++;
    else this.stats.synthOrm++;
    this.stats.compressedBytes += ktx.bytes;
    this.stats.releasedBytes += released;
    return true;
  }

  // Bake support (scripts/bake_bungalow_lake_city_textures.mjs): what can be baked from the live scene, with the
  // exact matching data the runtime will check.
  describeBakeTargets() {
    const v = this.viewer;
    const synth = v.synth;
    const heightReaders = collectHeightReadingTextures(v.scene);
    const synthOut = [];
    for (const [key, out] of synth?.cache || []) {
      const rec = synth.recipes?.get(out.map);
      if (!rec || !synth.owner(out.map)) continue;
      synthOut.push({
        key,
        kind: rec.kind,
        size: rec.size,
        shaderHash: synthShaderHash(synth, rec.kind),
        ormHeightRead: heightReaders.has(out.roughnessMap),
      });
    }
    const foliage = [];
    const atlases = v.vegetation?.tex;
    for (const name of FOLIAGE_ATLASES) {
      const tex = atlases?.[name];
      const px = tex ? canvasTexturePixels(tex) : null;
      if (!px) continue;
      foliage.push({ name: name.replace(/^_/, ''), width: px.width, height: px.height, flipY: tex.flipY, srgb: tex.colorSpace === THREE.SRGBColorSpace, fingerprint: rgbaFingerprint(px.pixels, px.width, px.height) });
    }
    const avatar = [];
    for (const [name, textures] of avatarSourceTextures(v.scene)) {
      const tex = [...textures][0];
      const px = imageTexturePixels(tex);
      if (!px) continue;
      avatar.push({ name, slot: AVATAR_SLOTS[name], width: px.width, height: px.height, flipY: tex.flipY, srgb: tex.colorSpace === THREE.SRGBColorSpace, srcHash: avatarSourceHash(name) });
    }
    return { synth: synthOut, foliage, avatar };
  }

  // Bake support: level-0 RGBA rows, in texture upload order (row 0 = v 0), of one bakeable source.
  bakeSource(type, key, slot = 'map') {
    if (type === 'avatar') {
      const tex = [...(avatarSourceTextures(this.viewer.scene).get(key) || [])][0];
      return tex ? imageTexturePixels(tex) : null;
    }
    if (type === 'synth') {
      const tex = this.viewer.synth?.cache?.get(key)?.[slot];
      return tex ? this.viewer.synth.readRGBA(tex) : null;
    }
    const tex = this.viewer.vegetation?.tex?.[key] || this.viewer.vegetation?.tex?.[`_${key}`];
    const px = tex ? canvasTexturePixels(tex) : null;
    if (!px) return null;
    if (tex.flipY === false) return px;
    const rows = new Uint8ClampedArray(px.pixels.length), stride = px.width * 4;
    for (let y = 0; y < px.height; y++) rows.set(px.pixels.subarray((px.height - 1 - y) * stride, (px.height - y) * stride), y * stride);
    return { width: px.width, height: px.height, pixels: rows };
  }

  // Export support: plain RGBA rows for an adopted painted atlas or a packed asset normal map (synthesised maps
  // re-render from their recipe).
  readTextureRGBA(texture) {
    const unpacked = unpackNormalRGBA(texture);
    if (unpacked) return unpacked;
    const rec = this.adopted.get(texture);
    if (rec?.type === 'avatar' && rec.originalImage) return imageTexturePixels({ flipY: rec.originalFlipY }, rec.originalImage);
    const level = texture?.mipmaps?.[0];
    if (!rec || rec.type !== 'foliage' || !level?.data) return null;
    return { width: level.width, height: level.height, pixels: decodeBC(level.data, level.width, level.height, texture.format) };
  }

  getStats() {
    const MB = 1 / (1024 * 1024);
    return {
      state: this.state,
      pending: this.queue.length,
      adopted: this.adopted.size,
      synthMaps: this.stats.synthMaps,
      synthOrm: this.stats.synthOrm,
      foliage: this.stats.foliage,
      avatar: this.stats.avatar,
      compressedMB: +(this.stats.compressedBytes * MB).toFixed(1),
      releasedMB: +(this.stats.releasedBytes * MB).toFixed(1),
      savedMB: +((this.stats.releasedBytes - this.stats.compressedBytes) * MB).toFixed(1),
      skipped: { ...this.stats.skipped },
      errors: this.stats.errors.slice(),
    };
  }

  // Adopted synth maps live on in TextureSynth's cache (shared by later scene loads): drop those entries so a
  // following load re-synthesises fresh render targets, and free the compressed storage.
  dispose() {
    this._disposed = true;
    this.queue.length = 0;
    const synth = this.viewer?.synth;
    const keys = new Set();
    for (const [texture, rec] of this.adopted) {
      if (rec.type === 'synth') keys.add(rec.key);
      texture.dispose();
    }
    if (synth?.cache) {
      for (const key of keys) {
        const out = synth.cache.get(key);
        if (out) {
          for (const t of Object.values(out)) { if (!this.adopted.has(t)) synth.releaseTarget?.(t); synth.recipes?.delete(t); }
          synth.cache.delete(key);
        }
      }
    }
    this.adopted.clear();
    this.state = 'disposed';
  }
}
