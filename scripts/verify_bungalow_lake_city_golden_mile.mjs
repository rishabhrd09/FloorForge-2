/**
 * Host-Metal WebGL2 Golden Mile Acceptance Gate & Telemetry Verification Script
 * for Villa Lago · Bungalow Lake City (`bungalow-lake-city`).
 *
 * Run OUTSIDE the sandbox on macOS host (so Playwright Chromium reaches ANGLE Metal GPU IPC
 * and can bind a local loopback HTTP server):
 *
 *   node scripts/verify_bungalow_lake_city_golden_mile.mjs
 *
 * Optional flags:
 *   --out <dir>         Output directory for captures, crops & JSON report
 *                       (default: evidence/bungalow-lake-city/golden-mile-run)
 *   --skip-file-check   Skip offline file:// preview.html CORS/error smoke check
 *   --frames <n>        Measured steady frames per preset (default: 45)
 *   --skip-proof        Skip the v2 six-spot proof loop (captures, moving benches, realism telemetry)
 *   --proof-frames <n>  Frames per moving bench in the proof loop (default: 150)
 *   --uncapped          Also run the proof-loop moving benches with vsync and the frame-rate limit off (reported)
 *
 * v2 (Step 0 plan section 7): the VRAM gate reads a GL-level census of every texture (mip chains included), buffer and
 * renderbuffer (decision D2; the old material-slot estimate is still reported), draw counting includes
 * WEBGL_multi_draw, and the proof loop reports moving benches, walking footsteps, foot skate, sole contact, camera
 * occlusion, falls, residents and peacock sips next to the 15 official gates.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const DEFAULT_PLAYWRIGHT_PATH = '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
async function loadPlaywright() {
  const envPath = process.env.PLAYWRIGHT_PATH;
  if (envPath && fs.existsSync(envPath)) return import(pathToFileURL(envPath).href);
  try {
    return await import('playwright');
  } catch {
    if (fs.existsSync(DEFAULT_PLAYWRIGHT_PATH)) return import(pathToFileURL(DEFAULT_PLAYWRIGHT_PATH).href);
    throw new Error(`Playwright not found via package resolution or ${DEFAULT_PLAYWRIGHT_PATH}. Set PLAYWRIGHT_PATH env var.`);
  }
}
const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SAMPLE_DIR = path.join(REPO_ROOT, 'examples', 'gallery', 'bungalow-lake-city');
const BASELINE_DIR = path.join(REPO_ROOT, 'evidence', 'bungalow-lake-city');
const PROOF_BASELINE_DIR = path.join(BASELINE_DIR, 'step0-audit', 'baseline-captures');

const GOLDEN_PRESETS = [
  { id: 'hero_bungalow',                grade: 'day',      rain: false, baseline: '03-hero_bungalow.png' },
  { id: 'monsoon_home_garden',          grade: 'overcast', rain: true,  baseline: '09-monsoon_home_garden.png' },
  { id: 'kawaguchiko_peak',             grade: 'golden',   rain: false, baseline: '02-kawaguchiko_peak.png' },
  { id: 'taj_lake_palace_udaipur',      grade: 'golden',   rain: false, baseline: '23-taj_lake_palace_udaipur.png' },
  { id: 'wisteria_flower_bridge_rain',  grade: 'overcast', rain: true,  baseline: '33-wisteria_flower_bridge_rain.png' },
  { id: 'hohematte_turquoise_fountain', grade: 'day',      rain: false, baseline: '37-hohematte_turquoise_fountain.png' },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ktx2': 'image/ktx2',
  '.exr': 'image/x-exr',
  '.ogg': 'audio/ogg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
};

function parseArgs() {
  const argv = process.argv.slice(2);
  const out = {
    outDir: path.join(BASELINE_DIR, 'golden-mile-run'),
    skipFileCheck: false,
    frames: 45,
    skipProof: false,
    proofFrames: 150,
    uncapped: false,
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) out.outDir = path.resolve(argv[++i]);
    else if (argv[i] === '--skip-file-check') out.skipFileCheck = true;
    else if (argv[i] === '--frames' && argv[i + 1]) out.frames = Math.max(10, parseInt(argv[++i], 10) || 45);
    else if (argv[i] === '--skip-proof') out.skipProof = true;
    else if (argv[i] === '--proof-frames' && argv[i + 1]) out.proofFrames = Math.max(30, parseInt(argv[++i], 10) || 150);
    else if (argv[i] === '--uncapped') out.uncapped = true;
  }
  return out;
}

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = decodeURIComponent(urlPath.replace(/^\/+/, '') || 'preview.html');
      const full = path.resolve(rootDir, rel);
      if ((full !== rootDir && !full.startsWith(rootDir + path.sep)) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ server: srv, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function percentile(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.floor((p / 100) * (s.length - 1))));
  return s[idx];
}

// Page-side WebGL2 instrumentation (runs before the viewer creates its context): draw calls (multi-draw counts each
// sub-draw), shader compiles, timer-query handles, and a GL-level memory census of every texture (each mip level or
// texStorage chain; compressed formats at their block size), buffer and renderbuffer, released on delete.
function instrumentWebGL() {
  const stats = { draws: 0, multiDrawCalls: 0, programsCompiled: 0, hasTimerQuery: false, renderer: '', vendor: '' };
  window.__gmStats = stats;
  const census = { tex: new Map(), buf: new Map(), rb: new Map(), ctxAttrs: null };
  window.__gmCensus = census;
  const CH = { 0x1908: 4, 0x1907: 4, 0x1903: 1, 0x8227: 2, 0x1909: 1, 0x190A: 2, 0x1906: 1, 0x1902: 1, 0x84F9: 1 };
  const TS = { 0x1401: 1, 0x1400: 1, 0x140B: 2, 0x8D61: 2, 0x1406: 4, 0x1403: 2, 0x1402: 2, 0x1405: 4, 0x1404: 4, 0x84FA: 4, 0x8C3B: 4, 0x8D9F: 4 };
  const SZ = { 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822F: 4, 0x822E: 4, 0x8230: 8, 0x8051: 4, 0x8C41: 4,
    0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x81A5: 2, 0x881B: 8, 0x8815: 16, 0x8C3A: 4, 0x8C3D: 4, 0x8D62: 2, 0x8059: 4, 0x8232: 1, 0x8231: 1,
    0x8234: 2, 0x8233: 2, 0x8236: 4, 0x8235: 4, 0x823C: 8, 0x823B: 8, 0x8D7C: 4, 0x8D76: 4, 0x8D70: 16, 0x8D7A: 8, 0x8D7E: 4, 0x8D88: 4, 0x906F: 4 };
  // Compressed internal formats: bytes per texel (block bytes / texels per block).
  const CMP = { 0x83F0: 0.5, 0x83F1: 0.5, 0x8C4C: 0.5, 0x8C4D: 0.5, 0x83F2: 1, 0x8C4E: 1, 0x83F3: 1, 0x8C4F: 1,
    0x9270: 0.5, 0x9271: 0.5, 0x9272: 1, 0x9273: 1, 0x9274: 0.5, 0x9275: 0.5, 0x9276: 0.5, 0x9277: 0.5, 0x9278: 1, 0x9279: 1,
    0x93B0: 1, 0x93D0: 1, 0x93B4: 16 / 36, 0x93D4: 16 / 36, 0x93B7: 0.25, 0x93D7: 0.25, 0x8DBB: 0.5, 0x8DBC: 0.5, 0x8DBD: 1, 0x8DBE: 1, 0x8E8C: 1, 0x8E8D: 1 };
  const bppOf = (f, t) => CMP[f] || SZ[f] || ((CH[f] || 4) * (f === 0x84F9 ? 4 : (TS[t] || 1)));
  const origGetCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGetCtx.call(this, type, attrs);
    if (!gl || type !== 'webgl2' || gl.__gmHooked) return gl;
    gl.__gmHooked = true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      stats.renderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
      stats.vendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL);
    }
    const tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    stats.hasTimerQuery = Boolean(tq);
    window.__gmGL = gl;
    window.__gmTQ = tq;
    census.ctxAttrs = gl.getContextAttributes();
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
      if (!gl[fn]) continue;
      const orig = gl[fn].bind(gl);
      gl[fn] = (...a) => { stats.draws++; return orig(...a); };
    }
    // WEBGL_multi_draw (BatchedMesh) issues many draws per call: count every sub-draw (drawcount is the last argument).
    const origGetExt = gl.getExtension.bind(gl);
    gl.getExtension = (name) => {
      const ext = origGetExt(name);
      if (ext && name === 'WEBGL_multi_draw' && !ext.__gmHooked) {
        ext.__gmHooked = true;
        for (const fn of ['multiDrawArraysWEBGL', 'multiDrawElementsWEBGL', 'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL']) {
          if (typeof ext[fn] !== 'function') continue;
          const orig = ext[fn].bind(ext);
          ext[fn] = (...a) => { stats.multiDrawCalls++; stats.draws += Math.max(0, Number(a[a.length - 1]) || 0); return orig(...a); };
        }
      }
      return ext;
    };
    const origCompile = gl.compileShader.bind(gl);
    gl.compileShader = (sh) => { stats.programsCompiled++; return origCompile(sh); };
    // ---- GL memory census ----
    let unit = 0x84C0;
    const bound = new Map();
    const oAT = gl.activeTexture.bind(gl);
    gl.activeTexture = (u) => { unit = u; return oAT(u); };
    const oBT = gl.bindTexture.bind(gl);
    gl.bindTexture = (t, tex) => { bound.set(unit + ':' + t, tex); return oBT(t, tex); };
    const texFor = (target) => bound.get(unit + ':' + ((target >= 0x8515 && target <= 0x851A) ? 0x8513 : target));
    const put = (target, key, bytes, w, h) => {
      const tex = texFor(target);
      if (!tex) return;
      let rec = census.tex.get(tex);
      if (!rec) { rec = { parts: new Map(), w: 0, h: 0 }; census.tex.set(tex, rec); }
      rec.parts.set(target + ':' + key, bytes);
      if (w * h >= rec.w * rec.h) { rec.w = w; rec.h = h; }
    };
    const oGM = gl.generateMipmap.bind(gl);
    gl.generateMipmap = (target) => {
      try {
        const tex = texFor(target);
        const rec = tex && census.tex.get(tex);
        if (rec && ![...rec.parts.keys()].some((k) => k.endsWith(':S') || k.endsWith(':L1') || k.endsWith(':GM'))) {
          let l0 = 0;
          for (const [k, v] of rec.parts) if (k.endsWith(':L0')) l0 += v;
          rec.parts.set(target + ':GM', Math.round(l0 / 3));
        }
      } catch {}
      return oGM(target);
    };
    const oTI2 = gl.texImage2D.bind(gl);
    gl.texImage2D = (...a) => {
      try {
        if (a.length >= 9) put(a[0], 'L' + a[1], a[3] * a[4] * bppOf(a[2], a[7]), a[3], a[4]);
        else { const src = a[5]; const w = src?.width || src?.videoWidth || 0, h = src?.height || src?.videoHeight || 0; put(a[0], 'L' + a[1], w * h * bppOf(a[2], a[4]), w, h); }
      } catch {}
      return oTI2(...a);
    };
    const oTI3 = gl.texImage3D.bind(gl);
    gl.texImage3D = (...a) => { try { put(a[0], 'L' + a[1], a[3] * a[4] * a[5] * bppOf(a[2], a[8]), a[3], a[4] * a[5]); } catch {} return oTI3(...a); };
    const oTS2 = gl.texStorage2D.bind(gl);
    gl.texStorage2D = (t, levels, f, w, h) => {
      try {
        let b = 0;
        for (let l = 0; l < levels; l++) b += Math.max(1, w >> l) * Math.max(1, h >> l) * bppOf(f);
        put(t, 'S', t === 0x8513 ? b * 6 : b, w, h);
      } catch {}
      return oTS2(t, levels, f, w, h);
    };
    const oTS3 = gl.texStorage3D.bind(gl);
    gl.texStorage3D = (t, levels, f, w, h, d) => {
      try {
        let b = 0;
        for (let l = 0; l < levels; l++) b += Math.max(1, w >> l) * Math.max(1, h >> l) * (t === 0x806F ? Math.max(1, d >> l) : d) * bppOf(f);
        put(t, 'S', b, w, h * d);
      } catch {}
      return oTS3(t, levels, f, w, h, d);
    };
    const oCT2 = gl.compressedTexImage2D.bind(gl);
    gl.compressedTexImage2D = (...a) => { try { const d = a[6]; put(a[0], 'L' + a[1], typeof d === 'number' ? d : (d?.byteLength || 0), a[3], a[4]); } catch {} return oCT2(...a); };
    const oCT3 = gl.compressedTexImage3D.bind(gl);
    gl.compressedTexImage3D = (...a) => { try { const d = a[7]; put(a[0], 'L' + a[1], typeof d === 'number' ? d : (d?.byteLength || 0), a[3], a[4] * a[5]); } catch {} return oCT3(...a); };
    const boundBuf = new Map();
    const oBB = gl.bindBuffer.bind(gl);
    gl.bindBuffer = (t, b) => { boundBuf.set(t, b); return oBB(t, b); };
    const oBD = gl.bufferData.bind(gl);
    gl.bufferData = (t, d, u, ...rest) => {
      const b = boundBuf.get(t);
      if (b) census.buf.set(b, { bytes: typeof d === 'number' ? d : (d ? d.byteLength : 0), index: t === 0x8893 });
      return oBD(t, d, u, ...rest);
    };
    let boundRb = null;
    const oBR = gl.bindRenderbuffer.bind(gl);
    gl.bindRenderbuffer = (t, r) => { boundRb = r; return oBR(t, r); };
    const oRS = gl.renderbufferStorage.bind(gl);
    gl.renderbufferStorage = (t, f, w, h) => { if (boundRb) census.rb.set(boundRb, w * h * bppOf(f)); return oRS(t, f, w, h); };
    const oRSM = gl.renderbufferStorageMultisample.bind(gl);
    gl.renderbufferStorageMultisample = (t, n, f, w, h) => { if (boundRb) census.rb.set(boundRb, Math.max(1, n) * w * h * bppOf(f)); return oRSM(t, n, f, w, h); };
    for (const [fn, key] of [['deleteTexture', 'tex'], ['deleteBuffer', 'buf'], ['deleteRenderbuffer', 'rb']]) {
      const orig = gl[fn].bind(gl);
      gl[fn] = (x) => { census[key].delete(x); return orig(x); };
    }
    return gl;
  };
  window.__gmMem = () => {
    const MB = 1 / (1024 * 1024);
    let tex = 0;
    const largest = [];
    for (const rec of census.tex.values()) {
      let b = 0;
      for (const v of rec.parts.values()) b += v;
      tex += b;
      largest.push([b, rec.w, rec.h]);
    }
    largest.sort((x, y) => y[0] - x[0]);
    let vbo = 0, ibo = 0;
    for (const r of census.buf.values()) { if (r.index) ibo += r.bytes; else vbo += r.bytes; }
    let rb = 0;
    for (const v of census.rb.values()) rb += v;
    const gl = window.__gmGL;
    // Default framebuffer: colour + depth/stencil, double-buffered (x4 samples when the context is antialiased).
    const fb = gl ? gl.drawingBufferWidth * gl.drawingBufferHeight * 8 * (census.ctxAttrs?.antialias ? 4 : 1) * 2 : 0;
    return {
      totalMB: +((tex + vbo + ibo + rb + fb) * MB).toFixed(1),
      texturesMB: +(tex * MB).toFixed(1),
      textureCount: census.tex.size,
      vertexBuffersMB: +(vbo * MB).toFixed(1),
      indexBuffersMB: +(ibo * MB).toFixed(1),
      renderbuffersMB: +(rb * MB).toFixed(1),
      defaultFramebufferMB: +(fb * MB).toFixed(1),
      largestTextures: largest.slice(0, 8).map(([b, w, h]) => `${w}x${h} ${(b * MB).toFixed(1)} MB`),
    };
  };
}

// ---- v2 six-spot proof loop (Step 0 plan section 6): plan coordinates [x, y]; heights from the terrain sampler ----
const PROOF_SPOTS = [
  { id: '1_promenade_nathan', grade: 'golden', hour: 17.4, walk: { at: [-8.0, -18.6], yaw: -Math.PI / 2 } },
  { id: '2_villa_aurelia_peacock_bowl', grade: 'day', hour: 10.5, eye: [11.0, -12.6], tgt: [13.8, -9.2], eyeH: 1.55, tgtH: 0.35, peacock: true },
  { id: '3_market_chai_corner', grade: 'golden', hour: 17.6, eye: [30.0, -12.2], tgt: [30.0, -5.4], eyeH: 1.6, tgtH: 1.1 },
  { id: '4_frozen_sereno_ice', grade: 'day', hour: 11.0, glacier: true, eye: [14.0, -27.5], tgt: [18.0, -60.0], eyeH: 1.6, tgtH: 0.0 },
  { id: '5_ponte_dei_fiori_masonry', grade: 'overcast', hour: 15.0, eye: [-131.0, -79.0], tgt: [-140.2, -75.6], eyeH: 1.4, tgtH: 0.0 },
  { id: '6_raj_niwas_diwali_twilight', grade: 'dusk', hour: 19.3, diwali: true, eye: [-14.0, -79.0], tgt: [-46.0, -96.0], eyeH: 1.7, tgtH: 3.0 },
];

function frameStats(ms) {
  return { p50: +percentile(ms, 50).toFixed(2), p95: +percentile(ms, 95).toFixed(2), p99: +percentile(ms, 99).toFixed(2), max: +Math.max(0, ...ms).toFixed(2) };
}

async function setupProofSpot(page, spot) {
  return page.evaluate(async (s) => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    lc.exitAllInteractive?.();
    v.setDebugView?.('none');
    lc.applyPreset('hero_bungalow', { applyMood: true });
    if (Boolean(lc.diwali?.isEnabled?.()) !== Boolean(s.diwali)) lc.setDiwaliMode(Boolean(s.diwali), { applyTwilight: false, instant: true });
    lc.setLakeFrozen('all', Boolean(s.glacier), { instant: true });
    if (v.gradeName !== s.grade) v.setGrade(s.grade);
    lc.setTimeOfDay?.(s.hour);
    lc.rainTarget = 0;
    lc.rainLevel = 0;
    const s2t = (x, y, z) => ({ x, y: z, z: -y });
    const H = (x, y) => Math.max(lc.sampler.landHeight(x, y), lc.sampler.waterBodyAt?.(x, y, 0.2)?.waterZ ?? -99);
    const V3 = v.camera.position.constructor;
    if (s.walk) {
      lc.toggleAvatar();
      const p = s2t(s.walk.at[0], s.walk.at[1], lc.sampler.landHeight(s.walk.at[0], s.walk.at[1]) + 0.06);
      v.walker.teleport(new V3(p.x, p.y, p.z), s.walk.yaw, 0);
      lc.avatar.snapPose?.(v.walker.position, v.walker.yaw);
      lc._snapChaseCam?.(v.walker.position, v.walker.yaw, 3.6, 1.55);
    } else {
      const e = s2t(s.eye[0], s.eye[1], H(s.eye[0], s.eye[1]) + s.eyeH);
      const t = s2t(s.tgt[0], s.tgt[1], H(s.tgt[0], s.tgt[1]) + s.tgtH);
      v.camera.position.set(e.x, e.y, e.z);
      v.camera.lookAt(t.x, t.y, t.z);
      if (v.controls) { v.controls.target.set(t.x, t.y, t.z); v.controls.update(); }
    }
    lc.syncForCapture(2.0);
    lc.water?.snapFreezeTargets?.();
    for (let i = 0; i < 20; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
    return { mode: lc.getTelemetry().activeMode, grade: v.gradeName, cam: v.camera.position.toArray().map((x) => +x.toFixed(2)) };
  }, spot);
}

// Renders `frames` frames back to back, counting every GL draw per frame and the main-pass draws. moving: the avatar
// walks a scripted stroll (forward, a curve, a stop) if it is out, else the camera dollies forward while turning.
async function proofBench(page, { frames, moving }) {
  const r = await page.evaluate(async ({ frames, moving }) => {
    const v = window.__ff.viewer;
    const S = window.__gmStats;
    const mainPass = v.composer.passes[0];
    const origMain = mainPass.render.bind(mainPass);
    let mainDraws = 0;
    mainPass.render = (...a) => { const d0 = S.draws; try { return origMain(...a); } finally { mainDraws += S.draws - d0; } };
    const walking = moving && v.lakeCity.avatarMode;
    const keysAt = (i) => (i < frames * 0.55 ? ['KeyW'] : i < frames * 0.8 ? ['KeyW', 'KeyD'] : []);
    const cam = v.camera;
    const fwd = new (cam.position.constructor)();
    const ft = [], totals = [], mains = [];
    const c0 = S.programsCompiled;
    let last = performance.now();
    try {
      for (let i = 0; i < frames; i++) {
        if (walking) {
          const want = keysAt(i);
          for (const k of ['KeyW', 'KeyD']) { if (want.includes(k)) v.keys.add(k); else v.keys.delete(k); }
        } else if (moving) {
          cam.getWorldDirection(fwd);
          fwd.y = 0;
          fwd.normalize();
          const step = 1.4 / 60;
          cam.position.addScaledVector(fwd, step);
          if (v.controls?.target) {
            v.controls.target.addScaledVector(fwd, step);
            const off = v.controls.target.clone().sub(cam.position);
            const c = Math.cos(0.0024), sn = Math.sin(0.0024);
            v.controls.target.set(cam.position.x + off.x * c - off.z * sn, v.controls.target.y, cam.position.z + off.x * sn + off.z * c);
            v.controls.update?.();
          }
        }
        const d0 = S.draws;
        mainDraws = 0;
        v.dirty = true;
        await new Promise((res) => requestAnimationFrame(res));
        const now = performance.now();
        ft.push(now - last);
        last = now;
        totals.push(S.draws - d0);
        mains.push(mainDraws);
      }
    } finally {
      mainPass.render = origMain;
      for (const k of ['KeyW', 'KeyD']) v.keys?.delete?.(k);
    }
    return { ft: ft.slice(3), totals, mains, compiles: S.programsCompiled - c0 };
  }, { frames, moving });
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] || 0;
  return {
    frameMs: frameStats(r.ft),
    drawsPerFrame: { p50: percentile(r.totals, 50), p95: percentile(r.totals, 95), max: Math.max(0, ...r.totals) },
    mainDraws: med(r.mains),
    shaderCompiles: r.compiles,
  };
}

// One frame's main-pass draws grouped by top-level scene module (and the shadow-map / water-grab draws issued from
// inside the main pass), so a draw-count change can be traced to the objects behind it.
async function mainPassCensus(page) {
  return page.evaluate(async () => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    const r = v.renderer;
    const mainPass = v.composer.passes[0];
    let inMain = false;
    const byRoot = {};
    const trisByRoot = {};
    const other = { shadowMap: 0, waterGrab: 0, otherTargets: 0 };
    // triangles a draw submits: its index (or vertex) range times its instances; a batched mesh sums its sub-draws
    const drawTris = (geometry, object, group) => {
      if (!object.isMesh || !geometry) return 0;
      if (object.isBatchedMesh && object._multiDrawCounts) {
        let n = 0;
        for (let i = 0; i < object._multiDrawCount; i++) n += object._multiDrawCounts[i];
        return n / 3;
      }
      const total = geometry.index ? geometry.index.count : geometry.attributes.position?.count || 0;
      const dr = geometry.drawRange;
      const start = Math.max(group ? group.start : 0, dr.start);
      const end = Math.min(total, group ? group.start + group.count : Infinity, dr.start + dr.count);
      const inst = object.isInstancedMesh ? object.count : geometry.isInstancedBufferGeometry && Number.isFinite(geometry.instanceCount) ? geometry.instanceCount : 1;
      return (Math.max(0, end - start) / 3) * inst;
    };
    const oRBD = r.renderBufferDirect.bind(r);
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (inMain) {
        const rt = r.getRenderTarget();
        if (scene === null) other.shadowMap++;
        else if (rt && rt === lc.water?.sceneDepthRT) other.waterGrab++;
        else if (camera !== v.camera) other.otherTargets++;
        else {
          // Module = the ancestor right below Lake City's group (or below the scene root for the viewer's own objects).
          let o = object;
          let below = object;
          while (o.parent && o.parent !== v.scene && o.parent !== lc.group) { below = o; o = o.parent; }
          const key = o.parent === lc.group ? (o.name || o.type) : `${o.name || o.type}/${below.name || below.type}`;
          byRoot[key] = (byRoot[key] || 0) + 1;
          trisByRoot[key] = (trisByRoot[key] || 0) + drawTris(geometry, object, group);
        }
      }
      return oRBD(camera, scene, geometry, material, object, group);
    };
    const oMain = mainPass.render.bind(mainPass);
    mainPass.render = (...a) => { inMain = true; try { return oMain(...a); } finally { inMain = false; } };
    try {
      v.dirty = true;
      await new Promise((res) => requestAnimationFrame(res));
    } finally {
      mainPass.render = oMain;
      r.renderBufferDirect = oRBD;
    }
    const mainCamera = Object.values(byRoot).reduce((a, b) => a + b, 0);
    return {
      mainCamera,
      ...other,
      mainCameraTris: Math.round(Object.values(trisByRoot).reduce((a, b) => a + b, 0)),
      byModule: Object.fromEntries(Object.entries(byRoot).sort((a, b) => b[1] - a[1])),
      trisByModule: Object.fromEntries(Object.entries(trisByRoot).map(([k, t]) => [k, Math.round(t)]).sort((a, b) => b[1] - a[1])),
    };
  });
}

// ---- Spot 1 extras (plan section 6): three avatar switches mid-walk compile nothing; the shirt darkens soaked ----
async function spot1Extras(page) {
  return page.evaluate(async () => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    const S = window.__gmStats;
    const frame = () => new Promise((r) => { v.dirty = true; requestAnimationFrame(r); });
    const out = { avatarSwitch: null, wetCloth: null };
    if (lc.avatarMode && (lc.avatars?.length || 0) > 1) {
      const c0 = S.programsCompiled;
      const from = lc.avatar.preset;
      let switched = 0;
      v.keys.add('KeyW');
      try {
        for (let k = 0; k < 3; k++) {
          for (let i = 0; i < 24; i++) await frame();
          if (lc.switchAvatar()) switched++;
        }
        for (let i = 0; i < 24; i++) await frame();
      } finally {
        v.keys.delete('KeyW');
      }
      for (let i = 0; i < 30; i++) await frame();
      out.avatarSwitch = { switched, compiles: S.programsCompiled - c0, from, to: lc.avatar.preset };
      const home = lc.avatars.findIndex((a) => a.preset === from);
      if (home >= 0 && lc.avatars[home] !== lc.avatar) lc.switchAvatar(home);
      for (let i = 0; i < 10; i++) await frame();
    }
    // the same frame rendered twice, the clothes dry then soaked: mean luminance over the middle of the back
    const V3 = v.camera.position.constructor;
    const p = lc.avatar.spine2.getWorldPosition(new V3()).project(v.camera);
    const cv = v.renderer.domElement;
    const b = Math.max(6, Math.round(cv.height * 0.012));
    const x0 = Math.round((p.x * 0.5 + 0.5) * cv.width) - b;
    const y0 = Math.round((p.y * 0.5 + 0.5) * cv.height) - b;
    if (p.z < 1 && x0 > 0 && y0 > 0 && x0 + 2 * b < cv.width && y0 + 2 * b < cv.height) {
      const gl = v.renderer.getContext();
      const buf = new Uint8Array(16 * b * b);
      const lum = () => {
        v.composer.render();
        v.renderer.setRenderTarget(null);
        gl.readPixels(x0, y0, 2 * b, 2 * b, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 4) sum += 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2];
        return sum / (buf.length / 4);
      };
      lc.setAvatarWetness(0, 0);
      const dry = lum();
      lc.setAvatarWetness(1, 0.6);
      const wet = lum();
      lc.setAvatarWetness(null);
      out.wetCloth = { dry: +dry.toFixed(1), wet: +wet.toFixed(1), ratio: +(wet / Math.max(dry, 1e-3)).toFixed(3), boxPx: 2 * b };
    }
    return out;
  });
}

// ---- Spot 3 (plan section 6): the chai ritual played in real time, the residents around it, the steam in both
// lights. Cameras: the customer's (30.0, -8.0) and the 45-degree side view (33.2, -7.4), both on the counter at
// 1.05 m, and the seated lake view from the ritual's café chair. ----
const SPOT3_CAMS = [
  { id: 'customer', eye: [30.0, -8.0], eyeH: 1.6, tgt: [30.0, -5.4], tgtH: 1.05 },
  { id: 'side45', eye: [33.2, -7.4], eyeH: 1.6, tgt: [30.0, -5.4], tgtH: 1.05 },
  { id: 'lakeView', eye: [31.2, -13.96], eyeH: 1.15, tgt: [31.2, -24.0], tgtH: 0.8 },
];
const SPOT3_PHASES = ['approach', 'turn', 'order', 'lift', 'pour', 'return', 'serve', 'take', 'raise', 'carry', 'seated', 'put', 'release'];
const SPOT3_MARKET_EMITTERS = ['chai_simmer', 'chai_steam_hiss', 'wind_chimes', 'bazaar_bed'];
const SPOT3_ONE_SHOTS = ['chai_clink_clay', 'chai_sizzle', 'chai_pour', 'chai_clink_metal', 'chai_sip'];

async function spot3Proof(page, captureDir) {
  const out = { visible: {}, steam: {}, ritual: null, emittersAtPour: null, yield: null };
  const placeCam = (c) => page.evaluate(async (c) => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    const H = (x, y) => lc.sampler.landHeight(x, y);
    const tgt = [c.tgt[0], H(c.tgt[0], c.tgt[1]) + c.tgtH, -c.tgt[1]];
    v.camera.position.set(c.eye[0], H(c.eye[0], c.eye[1]) + c.eyeH, -c.eye[1]);
    v.camera.lookAt(...tgt);
    if (v.controls) { v.controls.target.set(...tgt); v.controls.update(); }
    v.camera.updateMatrixWorld();
    for (let i = 0; i < 12; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
    return v.lakeCity.visibleResidents(v.camera);
  }, c);
  const setLight = (grade, hour) => page.evaluate(async ({ grade, hour }) => {
    const v = window.__ff.viewer;
    if (v.gradeName !== grade) v.setGrade(grade);
    v.lakeCity.setTimeOfDay?.(hour);
    v.lakeCity.syncForCapture(1.0);
    for (let i = 0; i < 12; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
  }, { grade, hour });
  // the steam's own contribution: the same frame rendered with the market's steam shown and hidden, over a box about
  // the patila's plume (no simulation runs between the two renders, so nothing else changes)
  const steamDiff = () => page.evaluate(() => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    const steam = lc.market?.chai?.steam;
    const a = lc.market?.audioAnchors?.simmer;
    if (!steam?.mesh || !a) return null;
    const V3 = v.camera.position.constructor;
    const p = new V3(a.x, a.y + 0.25, a.z).project(v.camera);
    const cv = v.renderer.domElement;
    const b = Math.round(cv.height * 0.09);
    const cx = Math.round((p.x * 0.5 + 0.5) * cv.width), cy = Math.round((p.y * 0.5 + 0.5) * cv.height);
    const x0 = Math.max(0, cx - b), y0 = Math.max(0, cy - b);
    const w = Math.min(cv.width - x0, 2 * b), h = Math.min(cv.height - y0, 2 * b);
    if (p.z >= 1 || w < 8 || h < 8) return { offscreen: true };
    const gl = v.renderer.getContext();
    const grab = () => {
      v.composer.render();
      v.renderer.setRenderTarget(null);
      const buf = new Uint8Array(w * h * 4);
      gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      return buf;
    };
    const on = grab();
    steam.mesh.visible = false;
    const off = grab();
    steam.mesh.visible = true;
    const on2 = grab();
    const cmp = (a, b2) => {
      let changed = 0, sum = 0;
      for (let i = 0; i < a.length; i += 4) {
        const d = (Math.abs(a[i] - b2[i]) + Math.abs(a[i + 1] - b2[i + 1]) + Math.abs(a[i + 2] - b2[i + 2])) / 3;
        sum += d;
        if (d > 6) changed++;
      }
      const n = a.length / 4;
      return { pct: +((100 * changed) / n).toFixed(2), mean: +(sum / n).toFixed(2) };
    };
    const steamOnOff = cmp(on, off), floor = cmp(on, on2);
    return { changedPct: steamOnOff.pct, meanDiff: steamOnOff.mean, noisePct: floor.pct, boxPx: [w, h] };
  });

  // 1. residents in view from each camera; the steam from the customer's side in golden light and at dusk
  for (const c of SPOT3_CAMS) {
    out.visible[c.id] = await placeCam(c);
    if (captureDir) await page.locator('#view').screenshot({ path: path.join(captureDir, `3_cam_${c.id}.png`) });
  }
  for (const [grade, hour] of [['golden', 17.6], ['dusk', 18.9]]) {
    await setLight(grade, hour);
    await placeCam(SPOT3_CAMS[1]);
    out.steam[grade] = await steamDiff();
    if (captureDir) await page.locator('#view').screenshot({ path: path.join(captureDir, `3_steam_${grade}.png`) });
  }
  await setLight('golden', 17.6);

  // 2. the ritual, from a few steps off the counter: [E], made and handed over, carried to a lakeside chair, a sip,
  // put down, stood up. The root is watched every frame.
  const audioWasOn = await page.evaluate(async () => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    const was = Boolean(lc.audio?.enabled);
    lc.exitAllInteractive?.();
    lc.audio?.setEnabled?.(true);
    if (!lc.avatarMode) lc.toggleAvatar();
    const V3 = v.camera.position.constructor;
    const [x, y] = [31.7, -7.9];
    v.walker.teleport(new V3(x, lc.sampler.landHeight(x, y) + 0.06, -y), Math.PI / 2, 0);
    lc.avatar.snapPose?.(v.walker.position, v.walker.yaw);
    lc._snapChaseCam?.(v.walker.position, v.walker.yaw, 3.6, 1.55);
    for (let i = 0; i < 20; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
    lc.life?.resetAwareness?.();
    const R = (window.__s3 = { rootMax: 0, prev: null, phases: [], frames: 0, stop: false, seen: new Set(lc.audio?.lastTriggers || []), chai: [] });
    const tick = () => {
      if (R.stop) return;
      for (const e of lc.audio?.lastTriggers || []) {
        if (R.seen.has(e)) continue;
        R.seen.add(e);
        if (String(e.kind).startsWith('chai_')) R.chai.push({ kind: e.kind, at: [e.x, e.y, e.z].map((n) => +(+n).toFixed(2)) });
      }
      const a = lc.avatar.group.position;
      if (R.prev) R.rootMax = Math.max(R.rootMax, a.distanceTo(R.prev));
      R.prev = a.clone();
      const ph = lc.chai.phase || (lc._seatSeq ? `seat-${lc._seatSeq.phase}` : lc.seated ? 'seated-only' : 'walk');
      if (R.phases[R.phases.length - 1] !== ph) R.phases.push(ph);
      R.frames++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    lc.chai.start();
    return was;
  });
  const waitFor = (fn, timeout) => page.waitForFunction(fn, null, { timeout, polling: 'raf' }).then(() => true, () => false);
  const ok = { pour: false, seated: false, sip: false, stood: false };
  ok.pour = await waitFor(() => window.__ff.viewer.lakeCity.chai.phase === 'pour' && window.__ff.viewer.lakeCity.chai.t > 1.3, 30000);
  if (ok.pour && captureDir) await page.locator('#view').screenshot({ path: path.join(captureDir, '3_ritual_pour.png') });
  out.emittersAtPour = await page.evaluate((ids) => {
    const em = window.__ff.viewer.lakeCity.audio?.emitters;
    return Object.fromEntries(ids.map((id) => {
      const e = em?.get(id);
      return [id, e ? { hrtf: e.panner?.panningModel === 'HRTF', gain: +(e.gain?.gain?.value ?? 0).toFixed(4) } : null];
    }));
  }, SPOT3_MARKET_EMITTERS);
  ok.seated = await waitFor(() => window.__ff.viewer.lakeCity.chai.phase === 'seated', 60000);
  if (ok.seated) ok.sip = await waitFor(() => window.__ff.viewer.lakeCity.chai._sipAmount() > 0.98, 30000);
  if (ok.sip && captureDir) await page.locator('#view').screenshot({ path: path.join(captureDir, '3_ritual_sip.png') });
  if (ok.sip) await waitFor(() => window.__ff.viewer.lakeCity.chai._sipAmount() === 0, 30000);
  if (ok.seated) {
    await page.evaluate(() => window.__ff.viewer.lakeCity.chai.putDownThenStand());
    ok.stood = await waitFor(() => {
      const lc = window.__ff.viewer.lakeCity;
      return lc.chai.phase === null && !lc.seated && !lc._seatSeq;
    }, 30000);
  }
  out.ritual = await page.evaluate((ok) => {
    const lc = window.__ff.viewer.lakeCity;
    window.__s3.stop = true;
    const a = lc.audio.getTelemetry();
    return {
      ok,
      phases: window.__s3.phases,
      frames: window.__s3.frames,
      rootMaxM: +window.__s3.rootMax.toFixed(4),
      chaiRootStepMaxM: lc.chai.telemetry().rootStepMaxM ?? null,
      cupOnTable: Boolean(lc.chai.cupOnTable),
      audio: { state: lc.audio.ctx?.state || null, hrtf: a.hrtfEmitters || [], market: a.market || null },
      chaiSounds: window.__s3.chai,
      awareness: lc.life.awareness(),
    };
  }, ok);

  // 3. personal space: Nathan stands on a Grand Promenade walker's line 4.4 m ahead of it (10 cm to its right); the
  // walker steps aside and passes. Its lake-gazing pauses are moved out of the way for the test and put back.
  out.yield = await page.evaluate(async () => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    const life = lc.life;
    const onPromenade = (s) => s.len >= 9 && Math.abs(s.a[1] + 18.5) < 1.5 && Math.abs(s.b[1] + 18.5) < 1.5;
    const wk = life.residents.find((r) => r.role === 'walk' && !r.zBridge && r.route.segs.some(onPromenade));
    if (!wk || !lc.avatarMode) return null;
    const seg = wk.route.segs.find(onPromenade);
    const tx = (seg.b[0] - seg.a[0]) / seg.len, ty = (seg.b[1] - seg.a[1]) / seg.len;
    const pp0 = wk.pausePhase;
    if (Number.isFinite(v.time)) wk.pausePhase = Math.PI + 0.3 - 0.14 * v.time;
    wk.d = seg.start + 0.4;
    wk.curSpeed = wk.spd;
    wk.curYaw = Math.atan2(-tx, ty);
    const px = seg.a[0] + tx * 4.4 + ty * 0.1, py = seg.a[1] + ty * 4.4 - tx * 0.1;
    const V3 = v.camera.position.constructor;
    v.walker.teleport(new V3(px, lc.sampler.landHeight(px, py) + 0.06, -py), Math.atan2(tx, -ty), 0);
    lc.avatar.snapPose?.(v.walker.position, v.walker.yaw);
    life.resetAwareness();
    let prev = null, maxStep = 0, minGap = Infinity, passed = false;
    // real time, not frames: the walker slows while it steps aside, and the frame rate is not fixed
    const tEnd = performance.now() + 20000;
    for (let i = 0; !passed && performance.now() < tEnd; i++) {
      v.dirty = true;
      await new Promise((r) => requestAnimationFrame(r));
      if (i < 2 || wk.px === undefined) continue;
      if (prev) maxStep = Math.max(maxStep, Math.hypot(wk.px - prev[0], wk.py - prev[1]));
      prev = [wk.px, wk.py];
      minGap = Math.min(minGap, Math.hypot(wk.px - px, wk.py - py));
      if ((wk.px - px) * tx + (wk.py - py) * ty > 1.5) passed = true;
    }
    wk.pausePhase = pp0;
    const st = life.awareness();
    return { passed, yieldMaxM: st.yieldMaxM, minGapM: +minGap.toFixed(2), maxStepM: +maxStep.toFixed(3), headTurnMaxDeg: st.headTurnMaxDeg };
  });
  await page.evaluate((was) => {
    const lc = window.__ff.viewer.lakeCity;
    lc.exitAllInteractive?.();
    if (!was) lc.audio?.setEnabled?.(false);
  }, audioWasOn);
  return out;
}

// Six-spot proof loop: eye-level capture, static and moving benches, GL memory, realism telemetry (walk at spot 1,
// peacock sips at spot 2), the resident count and solo mode, and a continuous Activa ride rendered every frame.
async function runProofLoop(page, { frames, captureDir = null, telemetry = true }) {
  const out = { spots: [], ride: null, residents: null };
  for (const spot of PROOF_SPOTS) {
    const setup = await setupProofSpot(page, spot);
    if (captureDir) await page.locator('#view').screenshot({ path: path.join(captureDir, `${spot.id}.png`) });
    const staticBench = await proofBench(page, { frames: 45, moving: false });
    staticBench.mainPassCensus = await mainPassCensus(page);
    if (telemetry && spot.walk) await page.evaluate(() => window.__ff.viewer.lakeCity.setRealismTelemetry(true));
    const movingBench = await proofBench(page, { frames, moving: true });
    const row = { id: spot.id, setup, static: staticBench, moving: movingBench, glVram: await page.evaluate(() => window.__gmMem().totalMB) };
    if (telemetry && spot.walk) {
      if (captureDir) await page.locator('#view').screenshot({ path: path.join(captureDir, `${spot.id}_walked.png`) });
      row.realism = await page.evaluate(() => {
        const lc = window.__ff.viewer.lakeCity;
        const t = lc.getRealismTelemetry();
        lc.setRealismTelemetry(false);
        return t;
      });
    }
    if (telemetry && spot.id.startsWith('1_')) row.spot1 = await spot1Extras(page);
    if (telemetry && spot.id.startsWith('3_')) row.spot3 = await spot3Proof(page, captureDir);
    if (telemetry && spot.peacock) {
      // Fast-forward the simulation (no rendering) until the hero peacock has sipped three times, at most 120 s.
      row.realism = await page.evaluate(() => {
        const v = window.__ff.viewer;
        const lc = v.lakeCity;
        lc.setRealismTelemetry(true);
        const t0 = v.time || 0;
        let k = 0;
        for (; k < 3600; k++) {
          lc.updateWorld(1 / 30, t0 + k / 30);
          if (lc.getRealismTelemetry().peacock.sips >= 3) break;
        }
        const t = lc.getRealismTelemetry();
        lc.setRealismTelemetry(false);
        return { ...t, simulatedSeconds: +(k / 30).toFixed(1) };
      });
    }
    out.spots.push(row);
  }
  out.residents = await page.evaluate(() => {
    const lc = window.__ff.viewer.lakeCity;
    const shown = lc.getRealismTelemetry().residents;
    lc.setResidentsVisible(false);
    const solo = lc.getRealismTelemetry().residents;
    lc.setResidentsVisible(true);
    return { shown: shown.shown, total: shown.total, soloShown: solo.shown };
  });
  // Continuous Activa ride over Ponte dei Fiori's west lane, every frame rendered (the old ride sampled 1 in 45 steps).
  out.ride = await page.evaluate(async (n) => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    const S = window.__gmStats;
    lc.exitAllInteractive?.();
    lc.applyPreset('hero_bungalow', { applyMood: true });
    lc.toggleActiva();
    const [x0, y0] = [-140.2, -58.2];
    lc.activa.position.set(x0, lc.activa._probeGroundY(x0, -y0, lc.sampler.landHeight(x0, y0) + 0.6), -y0);
    lc.activa.yaw = Math.PI;
    lc.activa.speed = 0;
    lc._snapChaseCam?.(lc.activa.position, lc.activa.yaw, 3.6, 1.48);
    for (let i = 0; i < 10; i++) { v.dirty = true; await new Promise((r) => requestAnimationFrame(r)); }
    const ft = [];
    const c0 = S.programsCompiled;
    v.keys.add('KeyW');
    let last = performance.now();
    try {
      for (let i = 0; i < n; i++) {
        v.dirty = true;
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now();
        ft.push(now - last);
        last = now;
      }
    } finally {
      v.keys.delete('KeyW');
    }
    const travelled = Math.hypot(lc.activa.position.x - x0, -lc.activa.position.z - y0);
    const res = { ft: ft.slice(3), compiles: S.programsCompiled - c0, travelledM: +travelled.toFixed(1), kmh: +(Math.abs(lc.activa.speed) * 3.6).toFixed(1) };
    lc.exitToOrbit();
    return res;
  }, Math.max(120, frames * 2));
  out.ride = { frameMs: frameStats(out.ride.ft), shaderCompiles: out.ride.compiles, travelledM: out.ride.travelledM, endKmh: out.ride.kmh };
  return out;
}

async function waitForLakeCity(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__ff?.ready && window.__ff?.viewer?.lakeCity && window.__ff?.viewer?.renderer), { timeout: 30000 });
  await page.evaluate(async () => {
    const lc = window.__ff.viewer.lakeCity;
    if (lc.assetPackReady) await lc.assetPackReady;
    if (lc.compressedTexturesReady) await lc.compressedTexturesReady;
    for (let i = 0; i < 300 && (lc.compressedTextures?.queue?.length || 0) > 0; i++) {
      window.__ff.viewer.dirty = true;
      await new Promise((r) => requestAnimationFrame(r));
    }
  });
}

async function main() {
  const args = parseArgs();
  fs.mkdirSync(args.outDir, { recursive: true });
  const beforeDir = path.join(args.outDir, 'before_512');
  const afterDir = path.join(args.outDir, 'after_512');
  const pairDir = path.join(args.outDir, 'pairs_512');
  const debugDir = path.join(args.outDir, 'lookdev');
  for (const d of [beforeDir, afterDir, pairDir, debugDir]) fs.mkdirSync(d, { recursive: true });

  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=metal',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-gpu-sandbox',
      // the Spot 3 check plays the chai ritual through the HRTF chain; audio stays off unless a check turns it on
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const report = {
    timestamp: new Date().toISOString(),
    viewport: { width: 1280, height: 800 },
    gates: {},
    fileOfflineSmoke: null,
    httpAssets: null,
    gpuInfo: null,
    presets: [],
    temporalShimmer: null,
    locomotion: null,
    controls: null,
    glVram: null,
    proofLoop: null,
    proofLoopUncapped: null,
    lakeCityTelemetry: null,
    extensionChecks: null,
    consoleErrors: [],
    pageErrors: [],
  };

  // ---- 1. Offline file:// preview.html smoke check (zero CORS / fetch errors) ----
  if (!args.skipFileCheck) {
    const fPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const fErrs = [];
    fPage.on('console', (m) => { if (m.type() === 'error') fErrs.push(m.text()); });
    fPage.on('pageerror', (e) => fErrs.push(String(e)));
    const t0 = Date.now();
    await fPage.goto(pathToFileURL(path.join(SAMPLE_DIR, 'preview.html')).href, { waitUntil: 'domcontentloaded' });
    await fPage.waitForFunction(() => Boolean(window.__ff?.ready && window.__ff?.viewer?.lakeCity), { timeout: 30000 }).catch(() => {});
    await fPage.waitForTimeout(1000);
    const mode = await fPage.evaluate(() => window.__ff?.viewer?.lakeCity?.assetPack?.mode || null);
    report.fileOfflineSmoke = {
      loadMs: Date.now() - t0,
      assetMode: mode,
      errorCount: fErrs.length,
      errors: fErrs.slice(0, 10),
      pass: fErrs.length === 0 && mode === 'offline-procedural',
    };
    await fPage.close();
  }

  // ---- 2. HTTP Hybrid Option C Metal WebGL2 Run ----
  const { server, url } = await startStaticServer(SAMPLE_DIR);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e)));

  await page.addInitScript(instrumentWebGL);

  const coldStart = performance.now();
  await page.goto(`${url}/preview.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__ff?.ready && window.__ff?.viewer?.lakeCity && window.__ff?.viewer?.renderer), { timeout: 30000 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const coldFirstFrameMs = performance.now() - coldStart;

  const assetResult = await page.evaluate(async () => {
    const lc = window.__ff.viewer.lakeCity;
    if (lc?.assetPackReady) return await lc.assetPackReady;
    return { mode: lc?.assetPack?.mode || 'unknown', loaded: lc?.assetPack?.loaded || {} };
  });
  report.httpAssets = assetResult;

  report.gpuInfo = await page.evaluate(() => {
    const r = window.__ff.viewer.renderer;
    return {
      renderer: window.__gmStats.renderer,
      vendor: window.__gmStats.vendor,
      hasTimerQuery: window.__gmStats.hasTimerQuery,
      coldFirstFrameMs: 0,
      textures: r.info.memory.textures,
      geometries: r.info.memory.geometries,
      programs: r.info.programs?.length || 0,
      initialShadersCompiled: window.__gmStats.programsCompiled,
    };
  });
  report.gpuInfo.coldFirstFrameMs = Math.round(coldFirstFrameMs);

  // GL-level memory once the HTTP asset pack and its GPU-compressed textures have landed (binding VRAM gate, D2).
  await page.evaluate(async () => {
    const lc = window.__ff.viewer.lakeCity;
    if (lc.compressedTexturesReady) await lc.compressedTexturesReady;
    for (let i = 0; i < 300 && (lc.compressedTextures?.queue?.length || 0) > 0; i++) {
      window.__ff.viewer.dirty = true;
      await new Promise((r) => requestAnimationFrame(r));
    }
  });
  report.glVram = { method: 'gl-census', boot: await page.evaluate(() => window.__gmMem()), presetsMaxMb: 0, end: null, maxMb: 0 };

  // ---- 3. Evaluate all 6 locked Golden Mile presets ----
  const shaderCountBeforePresets = await page.evaluate(() => window.__gmStats.programsCompiled);
  for (const p of GOLDEN_PRESETS) {
    await page.evaluate((pid) => {
      const v = window.__ff.viewer;
      v.setDebugView?.('none');
      v.lakeCity.applyPreset(pid, { applyMood: true });
      v.lakeCity.syncForCapture(1.5);
    }, p.id);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));

    const perf = await page.evaluate(async (nFrames) => {
      const v = window.__ff.viewer;
      const gl = window.__gmGL;
      const tq = window.__gmTQ;
      const frameTimes = [];
      const gpuTimes = [];
      const passDraws = { csm: [], depth: [], refl: [], main: [], ao: [], post: [], total: [] };
      const passGpuMs = { csm: [], depth: [], refl: [], main: [], ao: [], post: [] };
      const dirtyDraws = { csm: [], depth: [] };
      const pendingQ = [];
      let queryActive = false;
      let activeGpuPass = null; // 'frame' | 'csm' | 'depth' | 'refl' | 'main' | 'ao' | 'post' | null
      let forceCsmProbe = false;

      const origTick = v.tick.bind(v);
      const origRender = v.renderer.render.bind(v.renderer);
      const origCsmUpdate = v.lakeCity.csm ? v.lakeCity.csm.update.bind(v.lakeCity.csm) : null;
      const origPassRenders = v.composer.passes.map((pass) => pass.render.bind(pass));
      const curPass = { csm: 0, depth: 0, refl: 0, main: 0, ao: 0, post: 0 };
      let mainTris = 0;

      const beginQ = () => {
        if (!tq || !gl || queryActive) return null;
        try {
          const q = gl.createQuery();
          gl.beginQuery(tq.TIME_ELAPSED_EXT, q);
          queryActive = true;
          return q;
        } catch { queryActive = false; return null; }
      };
      const endQ = (q, bucket) => {
        if (!q || !tq || !gl || !queryActive) return;
        try {
          gl.endQuery(tq.TIME_ELAPSED_EXT);
          pendingQ.push({ q, bucket });
        } catch {
          gl.deleteQuery(q);
        }
        queryActive = false;
      };
      const drainQueries = () => {
        if (!tq || !gl || !pendingQ.length) return;
        if (!gl.getQueryParameter(pendingQ[0].q, gl.QUERY_RESULT_AVAILABLE)) return;
        const disjoint = Boolean(gl.getParameter(tq.GPU_DISJOINT_EXT));
        while (pendingQ.length) {
          const item = pendingQ[0];
          if (!gl.getQueryParameter(item.q, gl.QUERY_RESULT_AVAILABLE)) break;
          pendingQ.shift();
          if (!disjoint) {
            const ms = gl.getQueryParameter(item.q, gl.QUERY_RESULT) / 1e6;
            if (item.bucket === 'frame') gpuTimes.push(ms);
            else if (passGpuMs[item.bucket]) passGpuMs[item.bucket].push(ms);
          }
          gl.deleteQuery(item.q);
        }
      };

      // Wrap logical passes once each (never 29 overlapping micro-queries inside postprocessing!).
      if (v.lakeCity.csm && origCsmUpdate) {
        v.lakeCity.csm.update = function (force, fc, moving, hideList) {
          const d0 = window.__gmStats.draws;
          const q = activeGpuPass === 'csm' ? beginQ() : null;
          try {
            return origCsmUpdate(force || forceCsmProbe, fc, moving, hideList);
          } finally {
            endQ(q, 'csm');
            const delta = window.__gmStats.draws - d0;
            curPass.csm += delta;
            if (forceCsmProbe && delta > 0) dirtyDraws.csm.push(delta);
          }
        };
      }
      v.renderer.render = function (sc, cam) {
        const rt = v.renderer.getRenderTarget();
        const isDepth = Boolean(rt && rt === v.lakeCity.water?.sceneDepthRT);
        const isRefl = Boolean(rt && rt === v.lakeCity.water?.reflRT);
        if (!isDepth && !isRefl) return origRender(sc, cam);
        const d0 = window.__gmStats.draws;
        const passName = isDepth ? 'depth' : 'refl';
        const q = activeGpuPass === passName ? beginQ() : null;
        try {
          return origRender(sc, cam);
        } finally {
          endQ(q, passName);
          const delta = window.__gmStats.draws - d0;
          curPass[passName] += delta;
          if (isDepth && activeGpuPass === 'depth' && delta > 0) dirtyDraws.depth.push(delta);
        }
      };

      // Wrap EffectComposer passes cleanly: [0]=RenderPass (main), [aoPass]=N8AOPostPass (ao), remaining enabled=EffectPass (post)
      const aoIdx = v.aoPass ? v.composer.passes.indexOf(v.aoPass) : -1;
      const enabledPostIdxs = v.composer.passes
        .map((p, idx) => (idx > 0 && idx !== aoIdx && p.enabled !== false ? idx : -1))
        .filter((idx) => idx >= 0);
      const firstPostIdx = enabledPostIdxs.length ? enabledPostIdxs[0] : -1;
      const lastPostIdx = enabledPostIdxs.length ? enabledPostIdxs[enabledPostIdxs.length - 1] : -1;
      let postActiveQ = null;
      v.composer.passes.forEach((pass, idx) => {
        const origP = origPassRenders[idx];
        pass.render = function (...pArgs) {
          const d0 = window.__gmStats.draws;
          const isMainPass = idx === 0;
          const isAoPass = idx === aoIdx;
          const isPostPass = !isMainPass && !isAoPass;
          let q = null;
          if (isMainPass && activeGpuPass === 'main') q = beginQ();
          else if (isAoPass && activeGpuPass === 'ao') q = beginQ();
          else if (isPostPass && idx === firstPostIdx && activeGpuPass === 'post') postActiveQ = beginQ();
          try {
            return origP(...pArgs);
          } finally {
            if (q) endQ(q, isMainPass ? 'main' : 'ao');
            if (isPostPass && idx === lastPostIdx && postActiveQ) {
              endQ(postActiveQ, 'post');
              postActiveQ = null;
            }
            const delta = window.__gmStats.draws - d0;
            if (isMainPass) {
              curPass.main += delta;
              mainTris = v.renderer.info.render.triangles;
            } else if (isAoPass) {
              curPass.ao += delta;
            } else {
              curPass.post += delta;
            }
          }
        };
      });

      // Single whole-frame GPU timer query wrapping v.tick() during steady bench -> true single-frame GPU ms!
      v.tick = function () {
        const q = activeGpuPass === 'frame' ? beginQ() : null;
        try {
          return origTick();
        } finally {
          endQ(q, 'frame');
        }
      };

      const savedCamPos = v.camera.position.clone();
      const savedCamQuat = v.camera.quaternion.clone();
      const savedCtrlTgt = v.controls?.target?.clone?.() || null;
      const restoreCamera = () => {
        v.camera.position.copy(savedCamPos);
        v.camera.quaternion.copy(savedCamQuat);
        if (savedCtrlTgt && v.controls?.target) {
          v.controls.target.copy(savedCtrlTgt);
          v.controls.update?.();
        }
      };
      let lastT = performance.now();
      try {
        // Clear any stale GPU_DISJOINT_EXT flag from preset/scene setup before timing Phase A.
        if (tq && gl) gl.getParameter(tq.GPU_DISJOINT_EXT);
        // Phase A: 45-frame steady bench (1 single whole-frame GPU query/frame + exact per-pass draw counts)
        activeGpuPass = 'frame';
        for (let i = 0; i < nFrames; i++) {
          window.__gmStats.draws = 0;
          curPass.csm = curPass.depth = curPass.refl = curPass.main = curPass.ao = curPass.post = 0;
          v.dirty = true;
          await new Promise((r) => requestAnimationFrame(r));
          const now = performance.now();
          frameTimes.push(now - lastT);
          lastT = now;
          for (const k of ['csm', 'depth', 'refl', 'main', 'ao', 'post']) passDraws[k].push(curPass[k]);
          passDraws.total.push(window.__gmStats.draws);
          drainQueries();
        }

        // Phase B: Isolated single-query-per-frame GPU breakdown for every logical pass (incl. nudged dirty CSM & Depth!)
        for (const pName of ['csm', 'depth', 'refl', 'main', 'ao', 'post']) {
          activeGpuPass = pName;
          for (let k = 0; k < 3; k++) {
            forceCsmProbe = (pName === 'csm');
            if (pName === 'csm' || pName === 'depth') {
              restoreCamera();
              v.camera.position.x += (k % 2 === 0 ? 0.04 : -0.04);
              v.lakeCity.water?.invalidateReflection?.();
            } else if (pName === 'refl') {
              restoreCamera();
              v.lakeCity.water?.invalidateReflection?.();
            } else {
              restoreCamera();
            }
            v.dirty = true;
            await new Promise((r) => requestAnimationFrame(r));
            drainQueries();
          }
          forceCsmProbe = false;
        }
        activeGpuPass = null;
        restoreCamera();
        v.lakeCity.syncForCapture(1.5);
        // Allow up to 8 trailing frames for asynchronous Metal GPU timer queries to become available.
        for (let w = 0; w < 8 && pendingQ.length; w++) {
          v.dirty = true;
          await new Promise((r) => requestAnimationFrame(r));
          drainQueries();
        }
      } finally {
        activeGpuPass = null;
        forceCsmProbe = false;
        restoreCamera();
        v.tick = origTick;
        v.renderer.render = origRender;
        if (v.lakeCity.csm && origCsmUpdate) v.lakeCity.csm.update = origCsmUpdate;
        v.composer.passes.forEach((pass, idx) => { pass.render = origPassRenders[idx]; });
        if (postActiveQ && tq && gl) { try { gl.endQuery(tq.TIME_ELAPSED_EXT); } catch {} gl.deleteQuery(postActiveQ); }
        if (tq && gl) for (const item of pendingQ) gl.deleteQuery(item.q);
      }
      const seenTex = new Set();
      let estBytes = 0;
      const acct = (tex) => {
        if (!tex || seenTex.has(tex)) return;
        seenTex.add(tex);
        const w = tex.image?.width || tex.image?.videoWidth || 256;
        const h = tex.image?.height || tex.image?.videoHeight || 256;
        const bpp = tex.type === 1016 ? 8 : tex.type === 1015 ? 16 : 4;
        estBytes += w * h * bpp * (tex.generateMipmaps ? 1.33 : 1.0);
      };
      v.scene.traverse((o) => {
        const m = o.material;
        if (!m) return;
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) acct(m[k]);
      });
      if (v.lakeCity.csm?.cascades) for (const c of v.lakeCity.csm.cascades) estBytes += c.rt.width * c.rt.height * 8; // RGBA8 + depth32
      if (v.lakeCity.water?.reflRT) estBytes += v.lakeCity.water.reflRT.width * v.lakeCity.water.reflRT.height * 12; // HalfFloat + depth
      if (v.lakeCity.water?.sceneDepthRT) estBytes += v.lakeCity.water.sceneDepthRT.width * v.lakeCity.water.sceneDepthRT.height * 8;
      if (v.env?.sun?.shadow?.map) estBytes += v.env.sun.shadow.map.width * v.env.sun.shadow.map.height * 4;
      if (v.lakeCity.assetPack?._ownedTextures) for (const t of v.lakeCity.assetPack._ownedTextures) acct(t);
      if (v.lakeCity.assetPack?._ownedRTs) for (const rt of v.lakeCity.assetPack._ownedRTs) estBytes += (rt.width || 256) * (rt.height || 256) * 8;
      const drawSz = { x: gl?.drawingBufferWidth || 1280, y: gl?.drawingBufferHeight || 800 };
      estBytes += drawSz.x * drawSz.y * 8 * 4; // composer HalfFloat ping-pong + depth + N8AO buffers
      const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] || 0; };
      const passGpuMedianMs = Object.fromEntries(
        Object.entries(passGpuMs).map(([k, arr]) => [k, arr.length ? +med(arr).toFixed(3) : null]),
      );
      return {
        frameTimes,
        gpuTimes,
        passGpuMedianMs,
        mainDraws: med(passDraws.main),
        passDrawsMedian: {
          csm: Math.max(...passDraws.csm),
          csmDirty: dirtyDraws.csm.length ? Math.round(med(dirtyDraws.csm)) : 0,
          depth: Math.max(...passDraws.depth),
          depthDirty: dirtyDraws.depth.length ? Math.round(med(dirtyDraws.depth)) : 0,
          refl: Math.max(...passDraws.refl),
          main: med(passDraws.main),
          ao: med(passDraws.ao),
          post: med(passDraws.post),
          total: med(passDraws.total),
          totalPeak: Math.max(...passDraws.total),
        },
        rawGlDrawsLastFrame: passDraws.total[passDraws.total.length - 1] || 0,
        totalTris: mainTris,
        textures: v.renderer.info.memory.textures,
        estVramMb: +(estBytes / (1024 * 1024)).toFixed(1),
        glError: gl ? gl.getError() : 0,
      };
    }, args.frames);

    const presetMem = await page.evaluate(() => window.__gmMem());
    const outPng = path.join(args.outDir, `${p.id}.png`);
    await page.locator('#view').screenshot({ path: outPng });

    await page.evaluate(() => {
      window.__ff.viewer.setDebugView('albedo_fc');
      window.__ff.viewer.dirty = true;
    });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.locator('#view').screenshot({ path: path.join(debugDir, `${p.id}_albedo_fc.png`) });

    if (p.id === 'hero_bungalow' || p.id === 'wisteria_flower_bridge_rain') {
      for (const dv of ['clay', 'albedo', 'roughness', 'normals', 'cascades']) {
        await page.evaluate((m) => { window.__ff.viewer.setDebugView(m); window.__ff.viewer.dirty = true; }, dv);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await page.locator('#view').screenshot({ path: path.join(debugDir, `${p.id}_${dv}.png`) });
      }
    }
    await page.evaluate(() => { window.__ff.viewer.setDebugView('none'); });

    const p50 = +percentile(perf.frameTimes, 50).toFixed(2);
    const p95 = +percentile(perf.frameTimes, 95).toFixed(2);
    const p99 = +percentile(perf.frameTimes, 99).toFixed(2);
    const maxF = +Math.max(...perf.frameTimes).toFixed(2);
    const gpuP50 = perf.gpuTimes.length ? +percentile(perf.gpuTimes, 50).toFixed(2) : null;
    report.presets.push({
      id: p.id,
      baseline: p.baseline,
      fpsP50: +(1000 / Math.max(0.1, p50)).toFixed(1),
      frameMs: { p50, p95, p99, max: maxF },
      gpuMsP50: gpuP50,
      passGpuMedianMs: perf.passGpuMedianMs,
      mainDraws: perf.mainDraws,
      passDraws: perf.passDrawsMedian,
      rawGlDrawsLastFrame: perf.rawGlDrawsLastFrame,
      triangles: perf.totalTris,
      textures: perf.textures,
      glVramMb: presetMem.totalMB,
      estVramMb: perf.estVramMb,
      glError: perf.glError,
    });
  }

  // ---- 4. Slow 10-frame pan temporal specular stability check ----
  const panDir = path.join(args.outDir, 'pan_frames');
  fs.mkdirSync(panDir, { recursive: true });
  await page.evaluate(() => {
    const v = window.__ff.viewer;
    v.lakeCity.applyPreset('kawaguchiko_peak', { applyMood: true });
    v.lakeCity.syncForCapture(2.0);
  });
  for (let i = 0; i < 10; i++) {
    await page.evaluate((idx) => {
      const v = window.__ff.viewer;
      v.camera.rotation.y += 0.004;
      v.lakeCity.updateWorld(1 / 60, 2.0 + idx / 60);
      v.dirty = true;
    }, i);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
    await page.locator('#view').screenshot({ path: path.join(panDir, `pan_${String(i).padStart(2, '0')}.png`) });
  }

  // ---- 5. Full ~572 m Golden Mile Automated Walk + Activa + Boat Telemetry ----
  const shadersBeforeRide = await page.evaluate(() => window.__gmStats.programsCompiled);
  const loco = await page.evaluate(async () => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    const distinctSurfaces = new Set();
    let camCollisionEvents = 0;
    const stepMs = [];
    const rideFrameMs = [];

    lc.toggleAvatar();
    const walkPoints = [
      [2.63, -2.0], [2.63, -15.2], [10.0, -21.0], [-40.0, -18.5], [-6.0, -22.5], [36.0, -24.0],
    ];
    for (const [wx, wy] of walkPoints) {
      const z = lc.sampler.landHeight(wx, wy) + 0.06;
      v.walker.position.set(wx, z, -wy);
      const s = lc.sampler.surfaceAt(wx, wy);
      distinctSurfaces.add(s.id);
      lc.audio.triggerFootstep(s.id, { wet: false, running: false });
      lc.updateWalkFrame(1 / 60);
      if (lc._lastCamCollided) camCollisionEvents++;
    }
    const lanternBefore = lc.porchLanternsOn;
    lc.togglePorchLanterns();
    const lanternAfter = lc.porchLanternsOn;
    lc.togglePorchLanterns();

    lc.toggleActiva();
    const bridgeErrs = [];
    const continuousLegs = [];
    const driveLeg = async (label, from, to) => {
      const y0 = lc.activa._probeGroundY(from[0], -from[1], lc.sampler.landHeight(from[0], from[1]) + 0.6);
      lc.activa.position.set(from[0], y0, -from[1]);
      lc.activa.yaw = Math.atan2(-(to[0] - from[0]), to[1] - from[1]);
      lc.activa.speed = 0;
      lc._snapChaseCam?.(lc.activa.position, lc.activa.yaw, 3.6, 1.48);
      let maxErr = 0, ok = false, renderedFrames = 0;
      let batchT0 = performance.now();
      for (let s = 0; s < 16 * 60; s++) {
        const px = lc.activa.position.x, py = -lc.activa.position.z;
        const dist = Math.hypot(to[0] - px, to[1] - py);
        if (dist < 1.4) { ok = true; break; }
        const wantYaw = Math.atan2(-(to[0] - px), to[1] - py);
        const diff = ((wantYaw - lc.activa.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        lc.activa.step(1 / 60, { forward: dist < 3.5 ? 0.45 : 0.80, strafe: 0, turn: Math.max(-1, Math.min(1, diff * 2.5)), run: false });
        const gy = lc.activa._probeGroundY(lc.activa.position.x, lc.activa.position.z, lc.activa.position.y);
        maxErr = Math.max(maxErr, Math.abs(lc.activa.position.y - gy));
        distinctSurfaces.add(lc.sampler.surfaceAt(lc.activa.position.x, -lc.activa.position.z).id);
        lc.audio.update(lc.rainLevel, true, Math.abs(lc.activa.speed) * 3.6, { surfaceId: lc.activa.currentSurface?.id || 'stone', throttle: 0.7 });
        // Render live frames periodically mid-ride to exercise real frustum culling, CSM updates, camera collision & shader compilation!
        if (s % 45 === 0) {
          const a = lc.activa.yaw;
          const aimEye = lc.activa.position.clone().add({ x: Math.sin(a) * 3.6, y: 2.1, z: Math.cos(a) * 3.6 });
          const aimTgt = lc.activa.position.clone().add({ x: 0, y: 1.05, z: 0 });
          lc._stepSpringCam?.(aimEye, aimTgt, 1 / 60);
          if (lc._lastCamCollided) camCollisionEvents++;
          v.dirty = true;
          const f0 = performance.now();
          await new Promise((r) => requestAnimationFrame(r));
          const now = performance.now();
          rideFrameMs.push(now - f0);
          stepMs.push(now - batchT0);
          batchT0 = now;
          renderedFrames++;
        }
      }
      bridgeErrs.push(maxErr);
      continuousLegs.push({ label, ok, maxErrCm: +(maxErr * 100).toFixed(2), renderedFrames });
    };
    await driveLeg('N ramp up', [-139.0, -38.8], [-144.8, -47.0]);
    await driveLeg('N quay W bypass', [-144.8, -47.0], [-145.0, -59.0]);
    await driveLeg('Ponte dei Fiori W lane', [-140.2, -58.2], [-140.2, -93.8]);
    await driveLeg('S quay to ramp top', [-140.2, -93.8], [-126.4, -95.0]);
    await driveLeg('S ramp down', [-126.4, -95.0], [-121.2, -108.4]);
    await driveLeg('S ramp down (off-center)', [-126.4, -94.4], [-120.5, -108.4]);
    await driveLeg('SouthProm to Hohematte', [16.0, -131.2], [16.0, -140.0]);
    await driveLeg('North Grand Bridge', [10.0, -24.0], [10.0, -50.0]);

    const brakeTest = (rain) => {
      lc.activa.setRainLevel(rain);
      lc.activa.position.set(20, lc.sampler.landHeight(20, -18.5), 18.5);
      lc.activa.yaw = -Math.PI * 0.5;
      lc.activa.speed = 7.5;
      const x0 = lc.activa.position.x;
      let steps = 0;
      while (lc.activa.speed > 0.1 && steps < 300) {
        lc.activa.step(1 / 60, { forward: -1, strafe: 0, turn: 0, run: false });
        steps++;
      }
      return +(Math.abs(lc.activa.position.x - x0)).toFixed(3);
    };
    const dryBrakeM = brakeTest(0);
    const wetBrakeM = brakeTest(1);
    lc.activa.setRainLevel(0);

    lc.dismountActiva();
    const dismountYFinite = Number.isFinite(v.walker.position.y);

    const pier = lc.boats.nearestPier(-6.0, -24.0, 20);
    lc.boardBoatAtPier(pier);
    for (let k = 0; k < 20; k++) lc.updateWalkFrame(1 / 60);
    const boatActive = lc.boating;
    lc.dockBoatAtPier(pier);
    const dockedBack = !lc.boating && lc.avatarMode;
    lc.exitToOrbit();

    return {
      distinctSurfaces: [...distinctSurfaces],
      audioTriggers: (lc.audio.getTelemetry().recentTriggers || []).slice(-8),
      audioDistinctSurfaces: lc.audio.getTelemetry().distinctSurfaces || [],
      maxGroundErrCm: +(Math.max(0, ...bridgeErrs) * 100).toFixed(2),
      camCollisionPullbacks: camCollisionEvents,
      dryBrakeM,
      wetBrakeM,
      dismountYFinite,
      lanternToggled: lanternBefore !== lanternAfter,
      boatActive,
      dockedBack,
      carriageBlocked: !lc.activa._canOccupyPlan(-137.70, -75.6),
      westLaneClear: lc.activa._canOccupyPlan(-140.2, -75.6),
      basinBlocked: !lc.activa._canOccupyPlan(16.0, -148.0),
      continuousLegs,
      allContinuousLegsOk: continuousLegs.every((l) => l.ok),
      maxRideBatchMs: +Math.max(0, ...stepMs).toFixed(2),
      maxRideFrameMs: +Math.max(0, ...rideFrameMs).toFixed(2),
    };
  });
  const shadersAfterRide = await page.evaluate(() => window.__gmStats.programsCompiled);
  report.locomotion = { ...loco, midRideShaderCompiles: shadersAfterRide - shadersBeforeRide };

  // ---- 6. Keyboard + Click + Sun Scrubber + Cutaway Interactive Control Verification ----
  await page.keyboard.press('v');
  const kWalk = await page.evaluate(() => window.__ff.viewer.lakeCity.avatarMode);
  await page.keyboard.press('g');
  const kActiva = await page.evaluate(() => window.__ff.viewer.lakeCity.ridingActiva);
  await page.keyboard.press('b');
  const kBoat = await page.evaluate(() => window.__ff.viewer.lakeCity.boating);
  await page.keyboard.press('Escape');
  const kExit = await page.evaluate(() => !window.__ff.viewer.lakeCity.isInteractiveActive());
  // Click toolbar buttons + scrub continuous 24h clock slider (including small delta < 0.45 h!)
  const clickRes = await page.evaluate(() => {
    const v = window.__ff.viewer;
    const lc = v.lakeCity;
    lc.btnActiva?.click?.();
    const clickActiva = lc.ridingActiva;
    lc.btnRain?.click?.();
    const clickRain = lc.rainTarget > 0.5;
    lc.btnRain?.click?.();
    lc.exitToOrbit();
    // Rapid continuous sun scrub across 5.5..22.5 h (exercises rebuildSky=false/true & late-night clamp!)
    const scrubGrades = [];
    for (const hr of [16.0, 16.15, 17.6, 17.8, 18.9, 20.1, 21.7, 22.0, 22.5, 14.8]) {
      lc.setTimeOfDay(hr);
      scrubGrades.push(`${hr}:${v.gradeName}`);
    }
    // Mode toggle solid -> dollhouse -> plan -> solid
    v.setMode('dollhouse');
    const dhHidden = v._lcSolidGroup ? !v._lcSolidGroup.visible : true;
    v.setMode('plan');
    v.setMode('solid');
    const solidRestored = v._lcSolidGroup ? v._lcSolidGroup.visible : true;
    // Opening batch rebuild smoke check
    const firstDoor = v.openings?.items?.[0];
    let doorRebatched = true;
    if (firstDoor) {
      firstDoor.goal = firstDoor.initial === 0 ? 1 : 0;
      firstDoor.value = firstDoor.goal;
      v._rebuildLakeCityOpeningBatch();
      const unbatched = v._lcActiveOpenMeshes.size > 0;
      firstDoor.goal = firstDoor.initial;
      firstDoor.value = firstDoor.initial;
      v._rebuildLakeCityOpeningBatch();
      doorRebatched = unbatched && v._lcActiveOpenMeshes.size === 0;
    }
    return { clickActiva, clickRain, scrubGrades, dhHidden, solidRestored, doorRebatched };
  });
  await page.selectOption('select[aria-label="Diagnostic lookdev view"]', 'clay');
  const dClay = await page.evaluate(() => window.__ff.viewer.debugView);
  await page.selectOption('select[aria-label="Diagnostic lookdev view"]', 'none');
  report.controls = { kWalk, kActiva, kBoat, kExit, dClay, ...clickRes, presetShaderCompiles: shadersBeforeRide - shaderCountBeforePresets };

  // ---- 6b. v2 six-spot proof loop (vsync'd): captures, moving benches, realism telemetry, continuous ride ----
  const proofDir = path.join(args.outDir, 'proof');
  if (!args.skipProof) {
    fs.mkdirSync(proofDir, { recursive: true });
    report.proofLoop = await runProofLoop(page, { frames: args.proofFrames, captureDir: proofDir, telemetry: true });
  }
  report.glVram.end = await page.evaluate(() => window.__gmMem());
  report.gpuInfo.multiDrawCalls = await page.evaluate(() => window.__gmStats.multiDrawCalls);
  // Lake City's own render-path telemetry: grab-pass refraction, static/hero draw merges, GPU-compressed textures,
  // attribute quantisation, the heavy-pass scheduler, cascaded shadows, asset mode and audio.
  report.lakeCityTelemetry = await page.evaluate(() => {
    const t = window.__ff.viewer.lakeCity.getTelemetry();
    const keys = ['refraction', 'staticMerge', 'heroMerge', 'compressedTextures', 'geometryQuantize', 'passScheduler', 'csm', 'assetMode', 'assetsLoaded', 'audio'];
    return JSON.parse(JSON.stringify(Object.fromEntries(keys.map((k) => [k, t[k] ?? null]))));
  });
  report.glVram.presetsMaxMb = Math.max(0, ...report.presets.map((pr) => pr.glVramMb));
  report.glVram.maxMb = Math.max(report.glVram.boot.totalMB, report.glVram.presetsMaxMb, report.glVram.end.totalMB,
    ...(report.proofLoop?.spots || []).map((sp) => sp.glVram));

  await browser.close();

  // ---- 6c. Optional uncapped moving benches (vsync and frame-rate limit off; reported, not gated) ----
  if (args.uncapped && !args.skipProof) {
    const ub = await chromium.launch({
      headless: true,
      args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
    });
    const up = await ub.newPage({ viewport: { width: 1280, height: 800 } });
    const uErrs = [];
    up.on('console', (m) => { if (m.type() === 'error') uErrs.push(m.text()); });
    up.on('pageerror', (e) => uErrs.push(String(e)));
    await up.addInitScript(instrumentWebGL);
    await waitForLakeCity(up, `${url}/preview.html`);
    report.proofLoopUncapped = { ...(await runProofLoop(up, { frames: args.proofFrames, telemetry: false })), errors: uErrs.slice(0, 10) };
    await ub.close();
  }
  server.close();

  // ---- 7. Python photometry, false-color albedo audit, shimmer metric & 512x512 side-by-side crops ----
  const pyBin = path.join(REPO_ROOT, '.venv', 'bin', 'python');
  const pyHelper = `
import json, numpy as np
from pathlib import Path
from PIL import Image

out_dir = Path(${JSON.stringify(args.outDir)})
base_dir = Path(${JSON.stringify(BASELINE_DIR)})
presets = json.loads(${JSON.stringify(JSON.stringify(GOLDEN_PRESETS))})

def srgb_to_lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)

def crop512(im):
    w, h = im.size
    side = min(512, w, h)
    cx, cy = w // 2, int(h * 0.56)
    x0 = max(0, min(w - side, cx - side // 2))
    y0 = max(0, min(h - side, cy - side // 2))
    return im.crop((x0, y0, x0 + side, y0 + side)).resize((512, 512), Image.Resampling.LANCZOS)

metrics = {}
for p in presets:
    after_p = out_dir / f"{p['id']}.png"
    arr = np.asarray(Image.open(after_p).convert('RGB'), dtype=np.float32) / 255.0
    lin = srgb_to_lin(arr)
    Y = 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]
    p5, p50, p95 = [round(float(v), 4) for v in np.percentile(Y, [5, 50, 95])]
    crush_pct = round(float(np.mean(np.max(arr, axis=-1) < 0.03) * 100.0), 2)
    clip_pct = round(float(np.mean(np.max(arr, axis=-1) >= 0.992) * 100.0), 2)
    fc_p = out_dir / 'lookdev' / f"{p['id']}_albedo_fc.png"
    fc = np.asarray(Image.open(fc_p).convert('RGB'), dtype=np.uint8)
    # Match pure sRGB-encoded false-color markers: linear (0, 0.02, 1) -> sRGB (0, 40, 255) blue; linear (1, 0.01, 0) -> sRGB (255, 29, 0) red
    too_dark = round(float(np.mean((fc[..., 2] > 210) & (fc[..., 0] < 55) & (fc[..., 1] < 95)) * 100.0), 2)
    too_bright = round(float(np.mean((fc[..., 0] > 210) & (fc[..., 1] < 75) & (fc[..., 2] < 55)) * 100.0), 2)
    metrics[p['id']] = {'p5': p5, 'p50': p50, 'p95': p95, 'shadowCrushPct': crush_pct, 'highlightClipPct': clip_pct, 'fcTooDarkPct': too_dark, 'fcTooBrightPct': too_bright}

    ca = crop512(Image.open(after_p).convert('RGB'))
    ca.save(out_dir / 'after_512' / f"{p['id']}.png")
    bp = base_dir / p['baseline']
    bp_crop = base_dir / 'golden-mile-before-512' / f"{p['id']}_before.png"
    if bp.exists() or bp_crop.exists():
        cb = crop512(Image.open(bp).convert('RGB')) if bp.exists() else Image.open(bp_crop).convert('RGB').resize((512, 512), Image.Resampling.LANCZOS)
        cb.save(out_dir / 'before_512' / f"{p['id']}.png")
        pair = Image.new('RGB', (1024, 512))
        pair.paste(cb, (0, 0))
        pair.paste(ca, (512, 0))
        pair.save(out_dir / 'pairs_512' / f"{p['id']}_before_after.png")

pan_imgs = [np.asarray(Image.open(out_dir / 'pan_frames' / f'pan_{i:02d}.png').convert('L'), dtype=np.float32) / 255.0 for i in range(10)]
deltas = [float(np.sqrt(np.mean((pan_imgs[i+1] - pan_imgs[i]) ** 2))) for i in range(9)]
print(json.dumps({'photometry': metrics, 'shimmerRmsMean': round(float(np.mean(deltas)), 5), 'shimmerRmsMax': round(float(np.max(deltas)), 5)}))
`;
  const pyOut = JSON.parse(execFileSync(pyBin, ['-c', pyHelper], { encoding: 'utf-8' }).trim());
  for (const pr of report.presets) pr.photometry = pyOut.photometry[pr.id];
  report.temporalShimmer = { rmsMean: pyOut.shimmerRmsMean, rmsMax: pyOut.shimmerRmsMax };

  // Proof-loop captures: photometry like the presets, plus before/after pairs against the Step 0 baseline captures of
  // the same six spots (evidence/bungalow-lake-city/step0-audit/baseline-captures, *_dpr1.png) and one contact sheet.
  if (report.proofLoop) {
    const pyProof = `
import json, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw

proof = Path(${JSON.stringify(proofDir)})
base = Path(${JSON.stringify(PROOF_BASELINE_DIR)})
pairs = proof / 'pairs'
pairs.mkdir(exist_ok=True)
LZ = Image.Resampling.LANCZOS

def srgb_to_lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)

def stats(im):
    arr = np.asarray(im, dtype=np.float32) / 255.0
    lin = srgb_to_lin(arr)
    Y = 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]
    mx = np.max(arr, axis=-1)
    return arr, {'p50': round(float(np.percentile(Y, 50)), 4), 'p95': round(float(np.percentile(Y, 95)), 4),
                 'highlightClipPct': round(float(np.mean(mx >= 0.992) * 100.0), 2), 'shadowCrushPct': round(float(np.mean(mx < 0.03) * 100.0), 2)}

def crop512(im):
    w, h = im.size
    side = min(512, w, h)
    x0 = max(0, min(w - side, w // 2 - side // 2))
    y0 = max(0, min(h - side, int(h * 0.56) - side // 2))
    return im.crop((x0, y0, x0 + side, y0 + side))

def label(im, text):
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 8 + 7 * len(text), 18), fill=(0, 0, 0))
    d.text((4, 3), text, fill=(255, 255, 255))
    return im

res, rows = {}, []
for p in sorted(proof.glob('*.png')):
    after = Image.open(p).convert('RGB')
    arr_a, st = stats(after)
    res[p.stem] = st
    bp = base / (p.stem.replace('_walked', '_walking') + '_dpr1.png')
    if not bp.exists():
        continue
    before = Image.open(bp).convert('RGB')
    if before.size != after.size:
        before = before.resize(after.size, LZ)
    arr_b, st_b = stats(before)
    st['baseline'] = {'file': bp.name, 'p50': st_b['p50'], 'p95': st_b['p95'], 'highlightClipPct': st_b['highlightClipPct'],
                      'meanAbsDiff': round(float(np.mean(np.abs(arr_a - arr_b))), 4)}
    W, H = after.size[0] // 2, after.size[1] // 2
    pair = Image.new('RGB', (W * 2 + 6, H), (16, 16, 16))
    pair.paste(label(before.resize((W, H), LZ), 'before (Step 0 baseline)'), (0, 0))
    pair.paste(label(after.resize((W, H), LZ), 'after: ' + p.stem), (W + 6, 0))
    pair.save(pairs / f'{p.stem}_before_after.jpg', quality=90)
    c = Image.new('RGB', (1030, 512), (16, 16, 16))
    c.paste(label(crop512(before), 'before 1:1'), (0, 0))
    c.paste(label(crop512(after), 'after 1:1'), (518, 0))
    c.save(pairs / f'{p.stem}_crop512_before_after.jpg', quality=92)
    rows.append(pair)
if rows:
    sheet = Image.new('RGB', (rows[0].size[0], sum(r.size[1] + 6 for r in rows)), (16, 16, 16))
    y = 0
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.size[1] + 6
    sheet.save(proof / 'proof_before_after_sheet.jpg', quality=88)
print(json.dumps(res))
`;
    report.proofLoop.photometry = JSON.parse(execFileSync(pyBin, ['-c', pyProof], { encoding: 'utf-8' }).trim());
  }

  report.gates = {
    coldFirstFrameLt4s: report.gpuInfo.coldFirstFrameMs < 4000,
    allPresetsDrawsLt300: report.presets.every((p) => p.mainDraws < 300),
    // D2: the GL-level census (textures with mip chains, buffers, renderbuffers, default framebuffer) is binding;
    // the material-slot estimate it replaces stays in the report as presets[].estVramMb.
    allPresetsGlVramLt512Mb: report.glVram.maxMb < 512,
    allPresetsP95Le16_7ms: report.presets.every((p) => p.frameMs.p95 <= 16.7),
    allPresetsP99Le22ms: report.presets.every((p) => p.frameMs.p99 <= 22.0),
    allPresetsMaxFrameLt35ms: report.presets.every((p) => p.frameMs.max < 35.0),
    zeroGlErrors: report.presets.every((p) => p.glError === 0),
    zeroMidRideShaderCompiles: report.locomotion.midRideShaderCompiles === 0,
    zeroConsolePageErrors: report.consoleErrors.length === 0 && report.pageErrors.length === 0,
    highlightClipLt2Pct: report.presets.every((p) => p.photometry.highlightClipPct < 2.0),
    allContinuousLegsOk: report.locomotion.allContinuousLegsOk,
    groundErrLe3cm: report.locomotion.maxGroundErrCm <= 3.0,
    wetBrakesLongerThanDry: report.locomotion.wetBrakeM > report.locomotion.dryBrakeM * 1.15,
    lateNightScrubStaysNight: report.controls.scrubGrades.includes('22:night') && report.controls.scrubGrades.includes('22.5:night'),
    offlineFileSmokePass: report.fileOfflineSmoke ? report.fileOfflineSmoke.pass : null,
  };

  // v2 extensions (Step 0 plan section 7): reported alongside the 15 gates, not part of them.
  const proof = report.proofLoop;
  const walkRow = proof?.spots.find((sp) => sp.id.startsWith('1_') && sp.realism);
  const pkRow = proof?.spots.find((sp) => sp.id.startsWith('2_') && sp.realism);
  const s1 = proof?.spots.find((sp) => sp.id.startsWith('1_'))?.spot1 || null;
  const s3 = proof?.spots.find((sp) => sp.id.startsWith('3_'))?.spot3 || null;
  const ext = {
    glVramMaxMb: report.glVram.maxMb,
    glVramLe500MbTarget: report.glVram.maxMb <= 500,
    legacyEstVramMaxMb: Math.max(0, ...report.presets.map((pr) => pr.estVramMb)),
    multiDrawCalls: report.gpuInfo.multiDrawCalls,
  };
  if (proof) {
    Object.assign(ext, {
      movingP95Le16_7ms: proof.spots.every((sp) => sp.moving.frameMs.p95 <= 16.7),
      movingP99Le22ms: proof.spots.every((sp) => sp.moving.frameMs.p99 <= 22.0),
      movingMaxLt35ms: proof.spots.every((sp) => sp.moving.frameMs.max < 35.0),
      movingAllPassDrawsP95Le600: proof.spots.every((sp) => sp.moving.drawsPerFrame.p95 <= 600),
      proofMainDrawsLt300: proof.spots.every((sp) => sp.static.mainDraws < 300),
      zeroCompilesMovingAndRide: proof.spots.every((sp) => sp.moving.shaderCompiles === 0) && proof.ride.shaderCompiles === 0,
      rideEveryFrameP95Le16_7ms: proof.ride.frameMs.p95 <= 16.7,
      footSkateLe2cm: walkRow ? walkRow.realism.footSkate.maxCm <= 2.0 : null,
      soleGroundErrLe3cm: walkRow ? walkRow.realism.soleGroundErrMaxCm <= 3.0 : null,
      zeroCameraClips: walkRow ? walkRow.realism.camOccludedFrames === 0 : null,
      zeroFalls: walkRow ? walkRow.realism.falls === 0 : null,
      zeroRootJumps: walkRow ? walkRow.realism.rootJumps === 0 : null,
      walkingTriggersFootsteps: walkRow ? walkRow.realism.footsteps.count >= Math.max(2, walkRow.realism.footSkate.steps * 0.5) : null,
      residentsLe10: proof.residents.shown <= 10,
      soloModeShowsZero: proof.residents.soloShown === 0,
      peacockSips: pkRow ? pkRow.realism.peacock.sips >= 1 : null,
      peacockBeakDepthLe1cm: pkRow ? pkRow.realism.peacock.beakDepthMaxCm <= 1.0 : null,
      proofHighlightClipLt2Pct: Object.values(proof.photometry || {}).every((ph) => ph.highlightClipPct < 2.0),
      // Spot 1 (plan section 6)
      spot1AvatarSwitchZeroCompiles: s1?.avatarSwitch ? s1.avatarSwitch.switched === 3 && s1.avatarSwitch.compiles === 0 : null,
      spot1WetClothDarkens: s1?.wetCloth ? s1.wetCloth.ratio <= 0.92 : null,
      // Spot 3 (plan section 6)
      spot3RitualCompletes: s3?.ritual ? SPOT3_PHASES.every((ph) => s3.ritual.phases.includes(ph)) && s3.ritual.ok.stood && s3.ritual.cupOnTable : null,
      spot3RitualRootLe0_1m: s3?.ritual ? s3.ritual.rootMaxM <= 0.1 : null,
      spot3HrtfEmittersActive: s3?.ritual ? s3.ritual.audio.state === 'running' && Boolean(s3.ritual.audio.market?.built)
        && SPOT3_MARKET_EMITTERS.every((id) => s3.emittersAtPour?.[id]?.hrtf && s3.emittersAtPour[id].gain > 0) : null,
      spot3ChaiSoundsPlaced: s3?.ritual ? SPOT3_ONE_SHOTS.every((k) => s3.ritual.chaiSounds.some((e) => e.kind === k && e.at.every(Number.isFinite))) : null,
      spot3NpcsVisibleLe5: s3 ? Object.values(s3.visible).every((n) => n <= 5) : null,
      spot3HeadTurnGe10deg: s3?.ritual ? s3.ritual.awareness.headTurnMaxDeg >= 10 : null,
      spot3YieldGe0_4m: s3?.yield ? s3.yield.passed && s3.yield.yieldMaxM >= 0.4 : null,
      spot3SteamVisibleGolden: s3?.steam?.golden ? s3.steam.golden.changedPct - s3.steam.golden.noisePct >= 2 : null,
      spot3SteamVisibleDusk: s3?.steam?.dusk ? s3.steam.dusk.changedPct - s3.steam.dusk.noisePct >= 2 : null,
    });
  }
  if (report.proofLoopUncapped) {
    ext.uncappedMoving = Object.fromEntries(report.proofLoopUncapped.spots.map((sp) => [sp.id, sp.moving.frameMs]));
    ext.uncappedRide = report.proofLoopUncapped.ride.frameMs;
  }
  report.extensionChecks = ext;

  const rptPath = path.join(args.outDir, 'golden_mile_report.json');
  fs.writeFileSync(rptPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');
  const passed = Object.values(report.gates).filter((g) => g === true).length;
  console.log(JSON.stringify({
    report: rptPath,
    gatesPassed: `${passed}/${Object.keys(report.gates).length}`,
    gates: report.gates,
    gpu: report.gpuInfo,
    shimmer: report.temporalShimmer,
    glVram: { boot: report.glVram.boot.totalMB, presetsMax: report.glVram.presetsMaxMb, end: report.glVram.end.totalMB, max: report.glVram.maxMb },
    extensionChecks: report.extensionChecks,
  }, null, 2));
}

export { PROOF_SPOTS, frameStats, setupProofSpot, proofBench, mainPassCensus, spot1Extras, spot3Proof };

// Run as a script; imported (by a probe) the module only provides the proof helpers above.
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
