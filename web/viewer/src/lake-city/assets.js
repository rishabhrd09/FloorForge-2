// Hybrid Option C progressive asset loader for Bungalow Lake City.
// - On file:// or Node headless environments: returns immediately with zero fetch() / CORS errors,
//   keeping preview.html 100% self-contained offline via procedural fallback shaders & Web Audio synthesis.
// - Over HTTP/HTTPS: loads assets/manifest.json (16-bit PNG DEM heightmap + RGBA erosion masks,
//   optional KTX2 / WebP Cycles-baked normal/AO/curvature atlases, linear EXR sky IBL PMREMs (one resident at a time),
//   and dry mono 48 kHz OGG-Opus foley audio clips).
import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

export function isHttpRuntime() {
  if (typeof window === 'undefined' || !window.location) return false;
  const proto = window.location.protocol;
  return proto === 'http:' || proto === 'https:';
}

export function resolveAssetsBase(spec, viewer = null) {
  const hint = spec?.assetsBase || 'assets';
  if (/^https?:\/\//i.test(hint)) return hint.replace(/\/+$/, '');
  const cleanHint = hint.replace(/^\/+/, '').replace(/\/+$/, '');
  const href = typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost/';
  const origin = typeof window !== 'undefined' && window.location ? window.location.origin : 'http://localhost';
  const path = typeof window !== 'undefined' && window.location ? (window.location.pathname || '') : '';
  const slug = spec?.slug || 'bungalow-lake-city';
  const sampleAssetsBase = `${origin}/samples/${slug}/${cleanHint}`.replace(/\/+$/, '');
  const sceneBase = viewer?.sceneBaseUrl;
  if (sceneBase) {
    const resolvedBase = new URL(sceneBase.endsWith('/') ? sceneBase : `${sceneBase}/`, href);
    // Editable /builds/<id>/ and /demo/ copies do not duplicate the static Lake City binary asset pack;
    // route directly to the published sample's assets so KTX2/EXR/DEM load cleanly with zero 404s.
    if (/^\/(builds|demo)\//.test(resolvedBase.pathname)) {
      return sampleAssetsBase;
    }
    return new URL(`${cleanHint}/`, resolvedBase).href.replace(/\/+$/, '');
  }
  if (path.includes(`/samples/${slug}/`)) {
    return sampleAssetsBase;
  }
  if (path === '/' || path === '/index.html' || /^\/(builds|demo)\//.test(path)) {
    return sampleAssetsBase;
  }
  const baseUrl = new URL(`${cleanHint}/`, href);
  return baseUrl.href.replace(/\/+$/, '');
}

// True 16-bit grayscale PNG decoder using native Web DecompressionStream (preserves full 0..65535 precision).
export async function decodePng16Gray(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  if (bytes.length < 33 || bytes[0] !== 137 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71) {
    throw new Error('Invalid PNG signature');
  }
  const dv = new DataView(arrayBuffer);
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idatChunks = [];
  let off = 8;
  while (off + 8 <= bytes.length) {
    const len = dv.getUint32(off, false);
    const type = String.fromCharCode(bytes[off + 4], bytes[off + 5], bytes[off + 6], bytes[off + 7]);
    const dataStart = off + 8;
    if (type === 'IHDR' && len >= 13) {
      width = dv.getUint32(dataStart, false);
      height = dv.getUint32(dataStart + 4, false);
      bitDepth = bytes[dataStart + 8];
      colorType = bytes[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(bytes.subarray(dataStart, dataStart + len));
    } else if (type === 'IEND') {
      break;
    }
    off = dataStart + len + 4;
  }
  if (!width || !height || colorType !== 0 || (bitDepth !== 16 && bitDepth !== 8)) {
    throw new Error(`Unsupported DEM PNG format (${width}x${height} d=${bitDepth} c=${colorType})`);
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream unavailable');
  }
  const totalLen = idatChunks.reduce((s, c) => s + c.length, 0);
  const compressed = new Uint8Array(totalLen);
  let p = 0;
  for (const c of idatChunks) { compressed.set(c, p); p += c.length; }

  const ds = new DecompressionStream('deflate');
  const writer = ds.writable.getWriter();
  writer.write(compressed).catch(() => {});
  writer.close().catch(() => {});
  const rawBuf = await new Response(ds.readable).arrayBuffer();
  const raw = new Uint8Array(rawBuf);

  const bpp = bitDepth === 16 ? 2 : 1;
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p0 = a + b - c;
    const pa = Math.abs(p0 - a), pb = Math.abs(p0 - b), pc = Math.abs(p0 - c);
    return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
  };
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const xVal = raw[srcOff + x];
      const a = x >= bpp ? recon[dstOff + x - bpp] : 0;
      const b = y > 0 ? recon[dstOff - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? recon[dstOff - stride + x - bpp] : 0;
      let v = xVal;
      if (f === 1) v = (xVal + a) & 0xff;
      else if (f === 2) v = (xVal + b) & 0xff;
      else if (f === 3) v = (xVal + ((a + b) >> 1)) & 0xff;
      else if (f === 4) v = (xVal + paeth(a, b, c)) & 0xff;
      recon[dstOff + x] = v;
    }
  }
  const out = new Float32Array(width * height);
  if (bitDepth === 16) {
    for (let i = 0; i < width * height; i++) {
      out[i] = ((recon[i * 2] << 8) | recon[i * 2 + 1]) / 65535.0;
    }
  } else {
    for (let i = 0; i < width * height; i++) {
      out[i] = recon[i] / 255.0;
    }
  }
  return { width, height, data: out, bitDepth };
}

// Equirectangular -> cube conversion exactly as WebGLCubeRenderTarget.fromEquirectangularTexture does it (same
// shaders, geometry and camera), but with a material that lives as long as the asset pack: three's own helper
// creates and disposes its material on every call, so re-converting a sky after a grade change would recompile.
// The cube target's GPU storage is released after each conversion (it is only an intermediate).
const EQUIRECT_TO_CUBE_VERTEX = /* glsl */`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`;
const EQUIRECT_TO_CUBE_FRAGMENT = /* glsl */`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`;

class EquirectToCube {
  constructor(size) {
    this.rt = new THREE.WebGLCubeRenderTarget(size, {
      type: THREE.HalfFloatType,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.material = new THREE.ShaderMaterial({
      name: 'CubemapFromEquirect',
      uniforms: { tEquirect: { value: null } },
      vertexShader: EQUIRECT_TO_CUBE_VERTEX,
      fragmentShader: EQUIRECT_TO_CUBE_FRAGMENT,
      side: THREE.BackSide,
      blending: THREE.NoBlending,
    });
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), this.material);
    this.camera = new THREE.CubeCamera(1, 10, this.rt);
  }

  convert(renderer, texture) {
    const t = this.rt.texture;
    t.type = texture.type;
    t.colorSpace = texture.colorSpace;
    t.generateMipmaps = texture.generateMipmaps;
    t.minFilter = texture.minFilter;
    t.magFilter = texture.magFilter;
    this.material.uniforms.tEquirect.value = texture;
    const minFilter = texture.minFilter;
    if (texture.minFilter === THREE.LinearMipmapLinearFilter) texture.minFilter = THREE.LinearFilter; // no blurred poles
    this.camera.update(renderer, this.mesh);
    texture.minFilter = minFilter;
    this.material.uniforms.tEquirect.value = null;
    return this.rt.texture;
  }

  release() { this.rt.dispose(); }

  dispose() {
    this.rt.dispose();
    this.material.dispose();
    this.mesh.geometry.dispose();
  }
}

// The PMREM generator keeps its 768x1024 half-float ping-pong target (6 MB of GPU memory) between generations.
// Lake City regenerates rarely (a sky rebuild per 0.45 h of clock time, a grade switch), so it releases that
// storage after each one; three re-creates it on the next use (an allocation, no shader compile). Returns the
// undo function (Lake City dispose restores the generator for whatever the viewer loads next).
export function releasePMREMScratchAfterUse(pmrem) {
  if (!pmrem || pmrem.__vlcScratchRelease) return () => {};
  const wrapped = {};
  for (const key of ['fromScene', 'fromEquirectangular', 'fromCubemap']) {
    const fn = pmrem[key];
    if (typeof fn !== 'function') continue;
    wrapped[key] = fn;
    pmrem[key] = function releaseScratchAfter(...args) {
      const out = fn.apply(this, args);
      this._pingPongRenderTarget?.dispose?.();
      return out;
    };
  }
  pmrem.__vlcScratchRelease = true;
  pmrem._pingPongRenderTarget?.dispose?.();
  return () => {
    for (const [key, fn] of Object.entries(wrapped)) pmrem[key] = fn;
    delete pmrem.__vlcScratchRelease;
  };
}

export class LakeCityAssetPack {
  constructor(viewer, spec) {
    this.viewer = viewer;
    this.spec = spec;
    this.mode = isHttpRuntime() ? 'http-hybrid' : 'offline-procedural';
    this.manifest = null;
    this.baseUrl = null;
    this.loaded = {
      dem: false,
      erosionMask: false,
      skyPMREMs: [],
      textures: [],
      audio: [],
    };
    this._ownedTextures = [];
    this._ownedRTs = [];
    this._ktx2 = null;
    this._disposed = false;
    // EXR grade skies: the decoded 256x128 equirects stay on the CPU (256 KB each) and only one PMREM (6 MB of
    // GPU memory) is resident, re-rendered in place when another grade is asked for (see skyPMREM()).
    this._skySources = new Map();
    this._skyRT = null;
    this._skyKey = null;
    this._skyCube = null;
  }

  // The PMREM for one EXR grade sky, or null. Asking for a different grade re-renders that grade's EXR into the
  // same render target, so scene.environment keeps one texture object and nothing recompiles.
  skyPMREM(gradeKey) {
    if (this._skyRT && this._skyKey === gradeKey) return this._skyRT;
    const src = this._skySources.get(gradeKey);
    const pmrem = this.viewer?.env?.pmrem;
    const renderer = this.viewer?.renderer;
    if (!src || !pmrem || this._disposed) return null;
    let rt;
    if (renderer && typeof renderer.render === 'function' && typeof pmrem.fromCubemap === 'function') {
      // Match env.renderSky() cubeSize=256 (envMapCubeUVHeight=1024) so swapping procedural <-> EXR PMREM keeps
      // identical WebGLProgram cache keys.
      this._skyCube ||= new EquirectToCube(256);
      const cube = this._skyCube.convert(renderer, src);
      rt = this._skyRT ? pmrem.fromCubemap(cube, this._skyRT) : pmrem.fromCubemap(cube);
      this._skyCube.release();
    } else {
      rt = this._skyRT ? pmrem.fromEquirectangular(src, this._skyRT) : pmrem.fromEquirectangular(src);
    }
    src.dispose(); // GPU copy only: the half-float pixels stay in src.image.data for the next conversion
    if (rt !== this._skyRT) this._ownedRTs.push(rt);
    this._skyRT = rt;
    this._skyKey = gradeKey;
    return rt;
  }

  async load({ terrain = null, audio = null, onSkyReady = null, onTextureReady = null, textureSlots = null } = {}) {
    if (this.mode !== 'http-hybrid' || this._disposed) {
      return { mode: 'offline-procedural', loaded: this.loaded };
    }
    let base = resolveAssetsBase(this.spec, this.viewer);
    this.baseUrl = base;

    // 1. Fetch manifest.json silently — fall back to published sample assets if a variant/copy lacks its own,
    //    then to offline procedural if absent.
    let manifest = null;
    try {
      let res = await fetch(`${base}/manifest.json`, { cache: 'default' });
      if (!res.ok) {
        const hint = this.spec?.assetsBase || 'assets';
        const origin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
        if (origin && !/^https?:\/\//i.test(hint)) {
          const slug = this.spec?.slug || 'bungalow-lake-city';
          const cleanHint = hint.replace(/^\/+/, '').replace(/\/+$/, '');
          const fallbackBase = `${origin}/samples/${slug}/${cleanHint}`.replace(/\/+$/, '');
          if (fallbackBase !== base) {
            const fbRes = await fetch(`${fallbackBase}/manifest.json`, { cache: 'default' });
            if (fbRes.ok) {
              base = fallbackBase;
              this.baseUrl = base;
              res = fbRes;
            }
          }
        }
      }
      if (!res.ok) {
        this.mode = 'offline-procedural';
        return { mode: this.mode, loaded: this.loaded };
      }
      manifest = await res.json();
    } catch {
      this.mode = 'offline-procedural';
      return { mode: this.mode, loaded: this.loaded };
    }
    if (this._disposed) return { mode: 'disposed', loaded: this.loaded };
    this.manifest = manifest;

    const tasks = [];

    // 2. 16-bit PNG DEM heightmap + 4-channel RGBA hydraulic erosion mask
    if (manifest.terrain?.height16 && terrain?.applyExternalDEM) {
      tasks.push((async () => {
        try {
          const r = await fetch(`${base}/${manifest.terrain.height16}`);
          if (!r.ok || this._disposed) return;
          const dem = await decodePng16Gray(await r.arrayBuffer());
          if (this._disposed) return;
          terrain.applyExternalDEM(dem, manifest.terrain);
          this.loaded.dem = true;
          this.viewer.dirty = true;
        } catch { /* retain procedural erosion fallback */ }
      })());
    }
    if (manifest.terrain?.masksRGBA && terrain?.applyErosionMask) {
      tasks.push(new Promise((resolve) => {
        const loader = new THREE.TextureLoader();
        loader.load(
          `${base}/${manifest.terrain.masksRGBA}`,
          (tex) => {
            if (this._disposed) { tex.dispose(); resolve(); return; }
            tex.colorSpace = THREE.NoColorSpace;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.flipY = false;
            this._ownedTextures.push(tex);
            terrain.applyErosionMask(tex, manifest.terrain);
            this.loaded.erosionMask = true;
            this.viewer.dirty = true;
            resolve();
          },
          undefined,
          () => resolve(),
        );
      }));
    }

    // 3. Linear EXR sky IBL equirectangular maps -> PMREM textures for smooth time-of-day blending
    if (manifest.sky && this.viewer?.env?.pmrem && typeof onSkyReady === 'function') {
      const exrLoader = new EXRLoader();
      exrLoader.setDataType(THREE.HalfFloatType);
      for (const [gradeKey, relPath] of Object.entries(manifest.sky)) {
        if (!relPath || !relPath.endsWith('.exr')) continue;
        tasks.push(new Promise((resolve) => {
          exrLoader.load(
            `${base}/${relPath}`,
            (tex) => {
              if (this._disposed) { tex.dispose(); resolve(); return; }
              tex.mapping = THREE.EquirectangularReflectionMapping;
              this._skySources.set(gradeKey, tex);
              this._ownedTextures.push(tex);
              this.loaded.skyPMREMs.push(gradeKey);
              onSkyReady(gradeKey);
              this.viewer.dirty = true;
              resolve();
            },
            undefined,
            () => resolve(),
          );
        }));
      }
    }

    // 4. Optional KTX2 (preferred GPU-compressed ASTC/BC7 when transcoder present) or WebP/PNG Cycles-baked atlases
    if (manifest.textures && typeof onTextureReady === 'function') {
      const texLoader = new THREE.TextureLoader();
      const canKtx2 = Boolean(manifest.basisTranscoderPath && this.viewer?.renderer);
      if (canKtx2) {
        try {
          this._ktx2 = new KTX2Loader();
          this._ktx2.setTranscoderPath(`${base}/${manifest.basisTranscoderPath}`);
          this._ktx2.detectSupport(this.viewer.renderer);
        } catch {
          this._ktx2 = null;
        }
      }
      for (const [slot, entry] of Object.entries(manifest.textures)) {
        // Only fetch and upload slots the caller consumes (an unused map would still cost a download and VRAM).
        if (textureSlots && !textureSlots.has(slot)) continue;
        const useKtx = Boolean(this._ktx2 && entry?.ktx2);
        const rel = useKtx ? entry.ktx2 : (entry?.webp || entry?.png);
        if (!rel) continue;
        tasks.push(new Promise((resolve) => {
          const onOk = (tex) => {
            if (this._disposed) { tex.dispose(); resolve(); return; }
            tex.colorSpace = entry.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.anisotropy = Math.min(8, this.viewer.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
            this._ownedTextures.push(tex);
            this.loaded.textures.push(slot);
            onTextureReady(slot, tex, entry);
            this.viewer.dirty = true;
            resolve();
          };
          if (useKtx) this._ktx2.load(`${base}/${rel}`, onOk, undefined, () => resolve());
          else texLoader.load(`${base}/${rel}`, onOk, undefined, () => resolve());
        }));
      }
    }

    // 5. Register dry mono OGG-Opus foley URLs for lazy decode once AudioContext resumes
    if (manifest.audio && audio?.registerExternalClips) {
      const urls = {};
      for (const [clipId, rel] of Object.entries(manifest.audio)) {
        if (rel) {
          urls[clipId] = `${base}/${rel}`;
          this.loaded.audio.push(clipId);
        }
      }
      audio.registerExternalClips(urls);
    }

    await Promise.allSettled(tasks);
    // Compile the sky conversion now (loading time) rather than on the first switch to an EXR grade: render the
    // current grade's sky if it has one, else the first loaded one. That map stays resident (the one slot).
    if (!this._skyRT && this._skySources.size && !this._disposed) {
      const grade = this.viewer?.gradeName;
      this.skyPMREM(this._skySources.has(grade) ? grade : this._skySources.keys().next().value);
    }
    return { mode: this.mode, loaded: this.loaded };
  }

  dispose() {
    this._disposed = true;
    for (const t of this._ownedTextures) t.dispose();
    for (const rt of this._ownedRTs) rt.dispose();
    this._ktx2?.dispose?.();
    this._skyCube?.dispose();
    this._skyCube = null;
    this._skySources.clear();
    this._skyRT = null;
    this._skyKey = null;
    this._ownedTextures.length = 0;
    this._ownedRTs.length = 0;
  }
}
