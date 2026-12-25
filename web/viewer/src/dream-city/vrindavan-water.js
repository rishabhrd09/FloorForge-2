// Living water for the ponds, pools and river banks of Braj (Dream Lake City's Vrindavan corner and krishna-world).
//
//   waves     a real height field: the damped 2-D wave equation on a 13 m window of 7 cm cells that rests on whichever
//             water the visitor is near. Rings spread, cross and run back from the banks. Hands, feet, hulls, oars, fish,
//             falling drops and rain push it; the pool, lake and lotus-leaf shaders read it from one small texture.
//   drops     droplets on real trajectories (gravity, drag, streaked by their own speed); each leaves a ring where it lands.
//   fish      a few rohu and golden carp gliding below the surface, drawn inside the pool shader itself (no draw call).
//   glitter   the sun's path as single sparkles: every wave facet that happens to mirror the sun flashes and goes out.
//
// API on lc.waterFx, all in PLAN coordinates (x east, y north, z up) and metres; every call is safe anywhere, any time:
//   ripple(x, y, strength = 1, radius = 0.12)                    a ring on the water at that point, if there is any
//   splash(x, y, z = null, strength = 1, dir = null, opts = {})  a crown of drops; dir = [dx, dy] throws them that way
//   depthAt(x, y) -> metres of water over the bed near that point (0 on land), levelAt(x, y) -> water surface z or null
// One draw while drops are in the air, none otherwise. Nothing is allocated per frame.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

export const WAVE_N = 192, WAVE_CELL = 0.07, WAVE_SPAN = WAVE_N * WAVE_CELL, FISH_MAX = 8;
const DROPS = 420, SOURCES = 112, STEP = 1 / 60, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), TAU = Math.PI * 2;

/** Uniforms shared by every material that shows the living water. */
export function createWaveUniforms(shared = null) {
  const tex = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); tex.needsUpdate = true;
  return {
    uWvTex: { value: tex }, uWvWin: { value: new THREE.Vector4(0, 0, 1 / WAVE_SPAN, -999) }, uWvOn: { value: 0 },
    uFish: { value: Array.from({ length: FISH_MAX }, () => new THREE.Vector4(0, 0, 0, 0)) }, uFishB: { value: Array.from({ length: FISH_MAX }, () => new THREE.Vector4(0.3, 0.3, 0, 0)) }, uFishN: { value: 0 },
    uSunDir: shared?.uSunDir || { value: new THREE.Vector3(-0.76, 0.47, 0.45).normalize() }, uSunCol: shared?.uSunCol || { value: new THREE.Color('#fff2dc') },
  };
}

/** wvAt(world point) -> (slope x, slope z, height * 8, foam): the live waves there, zero outside the window. */
export const WAVE_GLSL = /* glsl */`
uniform sampler2D uWvTex; uniform vec4 uWvWin; uniform float uWvOn;
vec4 wvAt(vec3 wp) {
  vec2 q = (wp.xz - uWvWin.xy) * uWvWin.z, e = min(q, 1.0 - q); float m = uWvOn * smoothstep(0.0, 0.05, min(e.x, e.y)) * step(abs(wp.y - uWvWin.w), 0.45);
  return texture2D(uWvTex, clamp(q, 0.0, 1.0)) * m;
}`;

/**
 * Sun sparkles: world cells whose tilt drifts with the ripples; a cell flashes when its facet mirrors the sun into the
 * eye. Cells grow with distance (two octaves crossfaded), so a sparkle is never thinner than a pixel and never crawls.
 */
export const GLITTER_GLSL = /* glsl */`
float gH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gLay(vec2 wp, float s, vec2 want, vec2 slope, float rough, float t, float px) {
  vec2 g = wp / s, id = floor(g), f = fract(g) - 0.5; float h1 = gH(id), h2 = gH(id + 17.3), h3 = gH(id + 41.7);
  vec2 tilt = rough * (vec2(h1, h2) * 2.0 - 1.0 + 0.75 * vec2(sin(t * (2.1 + 3.4 * h3) + h1 * 40.0), cos(t * (1.7 + 3.1 * h1) + h2 * 40.0)));
  vec2 d = (want - slope - tilt) / (0.075 + 0.35 * rough); float lit = exp(-dot(d, d) * 2.2); lit *= lit * (0.25 + 0.75 * h1);
  vec2 o = f - 0.5 * (vec2(h2, h3) - 0.5); float r = length(o) * s, w = max(s * (0.05 + 0.11 * h3 * h2), px * 0.7);
  return lit * smoothstep(w, w * 0.35, r) * step(0.18, h3);
}
// want: the surface slope that would mirror the sun; slope: the smooth wave slope there; px: metres per pixel
float wvGlint(vec2 wp, vec3 V, vec3 L, vec2 slope, float rough, float t, float dist, float px) {
  vec3 H = normalize(L + V); vec2 want = -H.xz / max(H.y, 0.12); float s = max(0.045, dist * 0.0085), o = log2(s / 0.045), k = floor(o), u = o - k, a = 0.045 * exp2(k);
  return mix(gLay(wp, a, want, slope, rough, t, px), gLay(wp + 3.7, a * 2.0, want, slope, rough, t, px), u);
}`;

/** Fish below the surface: q = the refracted point at a fish's depth is worked out from the ray (p, off per metre of depth). */
export const FISH_GLSL = /* glsl */`
uniform vec4 uFish[${FISH_MAX}]; uniform vec4 uFishB[${FISH_MAX}]; uniform int uFishN;
// rgb: colour, a: how much of the bed it hides; sh: its soft shadow on the bed
vec4 wFish(vec2 p, vec2 perM, float depth, vec2 sun, out float sh) {
  vec4 c = vec4(0.0); sh = 0.0;
  for (int i = 0; i < ${FISH_MAX}; i++) {
    if (i >= uFishN) break; vec4 f = uFish[i], g = uFishB[i]; float L = g.x, ca = cos(f.z), sa = sin(f.z);
    for (int k = 0; k < 2; k++) {
      vec2 o = p + perM * (k == 0 ? g.y : depth) - f.xy - (k == 0 ? vec2(0.0) : sun * (depth - g.y)); if (abs(o.x) + abs(o.y) > L * 1.1) continue;
      float x = (o.x * ca + o.y * sa) / L, y = (-o.x * sa + o.y * ca) / L, back = 0.5 - x; y -= 0.075 * back * back * sin(f.w + x * 5.0) + g.w * back * back;
      float u = clamp(x + 0.5, 0.0, 1.0), w = 0.118 * sin(3.14159 * pow(u, 0.8 + 0.5 * u)) + 0.012, soft = k == 0 ? 0.018 : 0.075;
      float body = smoothstep(w + soft, w - soft, abs(y)) * step(abs(x), 0.5);
      float fork = abs(y) * 0.55, tail = smoothstep(0.02 + soft, 0.0, abs(abs(y) - (-0.36 - x) * 0.62) - 0.045 * smoothstep(-0.3, -0.5, x)) * step(x, -0.34) * smoothstep(-0.62 + fork, -0.58 + fork, x);
      float fin = smoothstep(1.0 + soft * 12.0, 1.0 - soft * 12.0, length((vec2(x - 0.12 + abs(y) * 0.6, abs(y) - 0.125)) / vec2(0.05, 0.075)));
      if (k == 1) { sh = max(sh, 0.55 * max(body, tail * 0.6)); continue; }
      float patchy = smoothstep(0.44, 0.6, gH(floor(vec2(x * 6.0 + g.z * 31.0, y * 9.0 + g.z * 17.0))) * 0.35 + 0.35 + 0.3 * sin(x * 13.0 + g.z * 40.0));
      vec3 koi = mix(vec3(0.92, 0.3, 0.05), vec3(0.95, 0.9, 0.82), patchy), rohu = mix(vec3(0.17, 0.16, 0.1), vec3(0.34, 0.31, 0.2), smoothstep(0.25, 1.0, abs(y) / max(w, 0.01)));
      vec3 col = mix(rohu, koi, step(0.5, g.z)) * (1.08 - 0.5 * pow(clamp(abs(y) / max(w, 0.01), 0.0, 1.0), 2.0)); col *= 1.0 - 0.3 * smoothstep(0.02, 0.0, abs(y)) * step(-0.3, x) * step(x, 0.18);
      float a = max(body, 0.62 * max(tail, fin)); c = vec4(mix(c.rgb, col, a), max(c.a, a));
    }
  }
  return c;
}`;

/** The wave equation on a sliding grid: no three.js inside, so it runs (and is tested) anywhere. */
export class WaveField {
  constructor(n = WAVE_N, cell = WAVE_CELL) { this.n = n; this.cell = cell; const q = n * n; this.h = new Float32Array(q); this.p = new Float32Array(q); this.f = new Float32Array(q); this.m = new Uint8Array(q); this.d = new Float32Array(q); this.i0 = 0; this.j0 = 0; this.poly = null; this.peak = 0; this._edge = []; this._t = [new Float32Array(q), new Float32Array(q), new Float32Array(q)]; }
  get x0() { return this.i0 * this.cell; }
  get z0() { return this.j0 * this.cell; }
  /** Rest the window round (cx, cz) over water bounded by `poly` [[x, z], ...]; what still moves moves along. */
  place(cx, cz, poly, keep = true) {
    const { n, cell } = this, i0 = Math.round(cx / cell - n / 2), j0 = Math.round(cz / cell - n / 2), di = i0 - this.i0, dj = j0 - this.j0;
    const src = [this.h, this.p, this.f], live = keep && this.peak > 0 && Math.abs(di) < n && Math.abs(dj) < n;
    if (live && (di || dj)) { src.forEach((a, k) => { const b = this._t[k]; b.fill(0); for (let j = Math.max(0, -dj); j < Math.min(n, n - dj); j++) { const from = (j + dj) * n; for (let i = Math.max(0, -di); i < Math.min(n, n - di); i++) b[j * n + i] = a[from + i + di]; } a.set(b); }); } else if (!live) { for (const a of src) a.fill(0); this.peak = 0; }
    this.i0 = i0; this.j0 = j0; this.poly = poly; this._mask(poly); return this;
  }
  _mask(poly) {
    const { n, cell, m, d } = this, x0 = this.x0, z0 = this.z0, X = this._edge; m.fill(0);
    for (let j = 1; j < n - 1; j++) {
      const z = z0 + (j + 0.5) * cell; X.length = 0;
      for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const p = poly[a], q = poly[b]; if (p[1] > z !== q[1] > z) X.push(p[0] + ((z - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); }
      X.sort((a, b) => a - b); for (let k = 0; k + 1 < X.length; k += 2) { const a = Math.max(1, Math.ceil((X[k] - x0) / cell - 0.5)), b = Math.min(n - 2, Math.floor((X[k + 1] - x0) / cell - 0.5)); for (let i = a; i <= b; i++) m[j * n + i] = 1; }
    }
    // the open sides of the window swallow what reaches them; banks send it back
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const e = Math.min(i, j, n - 1 - i, n - 1 - j), q = j * n + i; d[q] = m[q] ? 0.9994 - 0.16 * clamp(1 - e / 14, 0, 1) ** 2 : 0; if (!m[q]) { this.h[q] = this.p[q] = this.f[q] = 0; } else if (e > 0 && m[q - 1] && m[q + 1] && m[q - n] && m[q + n]) m[q] = 2; }
  }
  wet(x, z) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell); return i > 0 && j > 0 && i < this.n - 1 && j < this.n - 1 && this.m[j * this.n + i] > 0; }
  /** Push the surface at (x, z): a zero-sum hat of radius r, `a` metres deep at its middle; foam 0..1 whitens it. */
  push(x, z, r, a, foam = 0) {
    const { n, cell, h, m, f } = this, u = (x - this.x0) / cell - 0.5, v = (z - this.z0) / cell - 0.5, R = Math.max(1.3, r / cell), k = Math.ceil(R * 1.9), i1 = Math.round(u), j1 = Math.round(v);
    for (let j = Math.max(1, j1 - k); j <= Math.min(n - 2, j1 + k); j++) for (let i = Math.max(1, i1 - k); i <= Math.min(n - 2, i1 + k); i++) { const q = j * n + i; if (!m[q]) continue; const s = ((i - u) ** 2 + (j - v) ** 2) / (R * R); if (s > 3.6) continue; const e = Math.exp(-1.6 * s); h[q] += a * (1 - 1.6 * s) * e; if (foam) f[q] = Math.min(1, f[q] + foam * e); }
    if (Math.abs(a) > this.peak) this.peak = Math.abs(a);
  }
  step(k = 0.075, g = 0.989) {
    const { n, m, d } = this, h = this.h, p = this.p; let peak = 0;
    for (let j = 1; j < n - 1; j++) for (let q = j * n + 1, e = q + n - 2; q < e; q++) {
      const s = m[q]; if (s === 0) continue; const c = h[q]; let w;
      if (s === 2) w = (c + (c - p[q]) * g + k * (h[q - 1] + h[q + 1] + h[q - n] + h[q + n] - 4 * c)) * d[q];
      else { const l = m[q - 1] ? h[q - 1] : c, r = m[q + 1] ? h[q + 1] : c, u = m[q - n] ? h[q - n] : c, b = m[q + n] ? h[q + n] : c;
      w = (c + (c - p[q]) * g + k * (l + r + u + b - 4 * c)) * d[q]; }
      p[q] = w; if (w > peak) peak = w; else if (-w > peak) peak = -w;
    }
    this.h = p; this.p = h; this.peak = peak; return peak;
  }
  heightAt(x, z) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell); return i > 0 && j > 0 && i < this.n - 1 && j < this.n - 1 ? this.h[j * this.n + i] : 0; }
}

// half floats for -2..2 in steps of 1/2048
const HALF = (() => { const t = new Uint16Array(8193); for (let i = 0; i <= 8192; i++) t[i] = THREE.DataUtils.toHalfFloat((i - 4096) / 2048); return t; })();
const half = (v) => HALF[v <= -2 ? 0 : v >= 2 ? 8192 : (v * 2048 + 4096.5) | 0];

const inPoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const edgeDist = (poly, x, z) => { let d = 1e9; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const ax = poly[j][0], az = poly[j][1], bx = poly[i][0] - ax, bz = poly[i][1] - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1), e = (x - ax - bx * t) ** 2 + (z - az - bz * t) ** 2; if (e < d) d = e; } return Math.sqrt(d); };

const DROP_VS = /* glsl */`attribute vec4 aP; attribute vec4 aV; varying vec2 vQ; varying float vA; varying float vE;
void main() {
  vec4 c = viewMatrix * vec4(aP.xyz, 1.0); vec3 v = (viewMatrix * vec4(aV.xyz, 0.0)).xyz; float sp = length(v.xy), s = max(aP.w, -c.z * 0.0011); vec2 d = sp > 0.02 ? v.xy / sp : vec2(0.0, 1.0); float len = s + min(sp * 0.011, s * 3.4);
  vQ = position.xy; vA = aV.w * clamp(aP.w / s, 0.25, 1.0); vE = s / len; c.xy += d * position.y * len + vec2(-d.y, d.x) * position.x * s; gl_Position = projectionMatrix * c;
}`;
const DROP_FS = /* glsl */`uniform vec3 uSky, uSunC; uniform float uK; varying vec2 vQ; varying float vA; varying float vE;
void main() { // a bead of clear water: the bright sky upside down in it, a dark rim, one hard glint
  float r = length(vQ); if (r > 1.0) discard; float rim = smoothstep(0.55, 1.0, r), sky = smoothstep(0.75, -0.6, vQ.y); vec3 c = uSky * mix(0.32, 1.12, sky) * (1.0 - 0.5 * rim) + uSunC * smoothstep(0.34, 0.08, length(vQ - vec2(-0.28, 0.36))) * 2.4; float a = vA * smoothstep(1.0, 0.78, r) * mix(0.6, 0.92, rim) * mix(0.7, 1.0, vE);
  c *= uK; if (!(c.r < 1e4)) c = vec3(0.5); gl_FragColor = vec4(c, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/**
 * @param {{ uniforms, bodies: () => { poly, y, depth, kind, impacts, name }[], sampler?, lake?: { polygon, waterZ }, engineRipple?, seed? }} o
 *   uniforms: createWaveUniforms(); bodies: the pools the kits made; lake: the open water; engineRipple(x, y, r, s): the engine's own coarse waves.
 */
export function createWaterFx({ uniforms: u, bodies = () => [], lake = null, engineRipple = null, light = null, seed = 0x77a1 } = {}) {
  const W = new WaveField(), rnd = mulberry32(seed), data = new Uint16Array(WAVE_N * WAVE_N * 4), tex = new THREE.DataTexture(data, WAVE_N, WAVE_N, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true; const blank = u.uWvTex.value; u.uWvTex.value = tex; blank?.dispose?.();
  const river = lake?.polygon?.length ? { kind: 'lake', name: 'river', poly: lake.polygon.map(([x, y]) => [x, -y]), y: lake.waterZ, depth: 1.6, impacts: [] } : null;
  const box = (b) => { if (!b.bb) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of b.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } b.bb = [x0, z0, x1, z1]; } return b.bb; };
  if (river) box(river);
  // running sources: a decaying swing for each ring, so it goes out as a train of crests, not one hump
  const S = Array.from({ length: SOURCES }, () => ({ x: 0, z: 0, r: 0, a: 0, w: 0, t: 1, foam: 0 })); let sHead = 0, still = 0, acc = 0, wait = 1, on = 0, clock = 0, dripAt = 0, rainAt = 0, stats = { steps: 0, uploads: 0, drops: 0, rings: 0 };
  const cur = { body: null, y: -999, want: null }, focus = new THREE.Vector3(), eye0 = new THREE.Vector3(), dirV = new THREE.Vector3();

  // ---- drops
  const D = { p: new Float32Array(DROPS * 4), v: new Float32Array(DROPS * 4), age: new Float32Array(DROPS), life: new Float32Array(DROPS), low: new Float32Array(DROPS), n: 0 };
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const aP = new THREE.InstancedBufferAttribute(D.p, 4).setUsage(THREE.DynamicDrawUsage), aV = new THREE.InstancedBufferAttribute(D.v, 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aP', aP); geo.setAttribute('aV', aV); geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ uniforms: { uSky: { value: new THREE.Color('#dfeaf2') }, uSunC: { value: new THREE.Color('#fff2dc') }, uK: { value: 1 } }, vertexShader: DROP_VS, fragmentShader: DROP_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mat.name = mesh.name = 'braj-water-drops'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6; mesh.castShadow = mesh.receiveShadow = false; mesh.userData.noSpeckCull = true; mesh.userData.skipPlanarRefl = true; mesh.matrixAutoUpdate = false;
  const drop = (x, y, z, vx, vy, vz, size, life, low) => { let k = D.n; if (k >= DROPS) k = Math.floor(rnd() * DROPS); else D.n++; D.p[k * 4] = x; D.p[k * 4 + 1] = y; D.p[k * 4 + 2] = z; D.p[k * 4 + 3] = size; D.v[k * 4] = vx; D.v[k * 4 + 1] = vy; D.v[k * 4 + 2] = vz; D.v[k * 4 + 3] = 1; D.age[k] = 0; D.life[k] = life; D.low[k] = low; };
  const kill = (k) => { const l = --D.n; if (k === l) return; for (let c = 0; c < 4; c++) { D.p[k * 4 + c] = D.p[l * 4 + c]; D.v[k * 4 + c] = D.v[l * 4 + c]; } D.age[k] = D.age[l]; D.life[k] = D.life[l]; D.low[k] = D.low[l]; };
  const later = []; // the thin jet that leaps up when a crown closes

  // ---- fish: slow wanderers that keep off the banks and dart from a splash
  const fish = Array.from({ length: FISH_MAX }, (_, i) => ({ x: 0, z: 0, a: rnd() * TAU, v: 0.12, ph: rnd() * TAU, turn: 0, goal: rnd() * TAU, L: 0.26 + 0.2 * rnd(), dep: 0.28 + 0.2 * rnd(), hue: i % 3 === 0 ? 0.2 : 0.55 + 0.4 * rnd(), t: rnd() * 4, dart: 0 })); let fishOn = null;
  const seat = (b) => { fishOn = b; const bb = box(b), n = b.kind === 'talab' ? FISH_MAX : b.kind === 'plunge' ? 5 : 0; u.uFishN.value = n; for (let i = 0; i < n; i++) for (let q = 0; q < 40; q++) { const x = bb[0] + rnd() * (bb[2] - bb[0]), z = bb[1] + rnd() * (bb[3] - bb[1]); if (inPoly(b.poly, x, z) && edgeDist(b.poly, x, z) > 0.9) { fish[i].x = x; fish[i].z = z; break; } } };
  const swim = (dt, t) => {
    const b = fishOn; if (!b) return; const n = u.uFishN.value, bb = box(b), cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2;
    for (let i = 0; i < n; i++) {
      const f = fish[i]; if ((f.t -= dt) < 0) { f.t = 1.6 + 4 * rnd(); f.goal = f.a + (rnd() - 0.5) * 2.2; if (rnd() < 0.05) api.ripple(f.x, -f.z, 0.5, 0.1); }
      const near = edgeDist(b.poly, f.x + Math.cos(f.a) * 0.5, f.z + Math.sin(f.a) * 0.5); if (near < 0.7 || !inPoly(b.poly, f.x + Math.cos(f.a) * 0.4, f.z + Math.sin(f.a) * 0.4)) f.goal = Math.atan2(cz - f.z, cx - f.x) + (i % 2 ? 0.6 : -0.6);
      let e = (f.goal - f.a) % TAU; if (e > Math.PI) e -= TAU; if (e < -Math.PI) e += TAU; const turn = clamp(e * 1.4, -1.3, 1.3) * (1 + 2 * f.dart); f.turn += (turn - f.turn) * Math.min(1, dt * 5); f.a += f.turn * dt; f.dart = Math.max(0, f.dart - dt * 0.9);
      const v = f.L * (0.42 + 0.3 * Math.sin(t * 0.37 + i * 2.1) ** 2 + 4.2 * f.dart ** 2); f.v += (v - f.v) * Math.min(1, dt * 3); f.x += Math.cos(f.a) * f.v * dt; f.z += Math.sin(f.a) * f.v * dt; f.ph += dt * (3.2 + 16 * (f.v / f.L));
      u.uFish.value[i].set(f.x, f.z, f.a, f.ph); u.uFishB.value[i].set(f.L, Math.min(f.dep, b.depth * 0.6), f.hue, clamp(f.turn * 0.16, -0.2, 0.2));
    }
  };
  const scare = (x, z, r) => { for (let i = 0; i < u.uFishN.value; i++) { const f = fish[i], d = Math.hypot(f.x - x, f.z - z); if (d < r) { f.dart = Math.max(f.dart, 1 - d / r); f.goal = Math.atan2(f.z - z, f.x - x); f.t = 1.5; } } };

  const all = () => { const l = bodies(); return river ? [...l, river] : l; }; let list = null, listN = -1;
  const bodyList = () => { const n = bodies().length; if (n !== listN) { list = all(); listN = n; for (const b of list) box(b); } return list; };
  const bodyAt = (x, z, y = null) => { for (const b of bodyList()) { const q = b.bb; if (x < q[0] || x > q[2] || z < q[1] || z > q[3] || (y !== null && Math.abs(b.y - y) > 0.9)) continue; if (inPoly(b.poly, x, z)) return b; } return null; };
  const source = (x, z, r, a, foam = 0, f = 3.1) => { const s = S[sHead++ % SOURCES]; s.x = x; s.z = z; s.r = r; s.a = a; s.w = TAU * f * (0.85 + 0.3 * rnd()); s.t = 0; s.foam = foam; still = 0; stats.rings++; };

  /** Rest the wave window on the water nearest to what the visitor looks at. */
  const choose = (eye, look, dt) => {
    let best = null, bs = 1e9; for (const b of bodyList()) {
      const h = eye.y - b.y; if (h < -0.6 || h > (b.kind === 'lake' ? 11 : 16) || b.depth < 0.25) continue; const t = look.y < -0.05 ? clamp(h / -look.y, 0.6, 7) : 5, hx = Math.hypot(look.x, look.z) || 1, reach = Math.min(7, t * hx), fx = eye.x + (look.x / hx) * reach, fz = eye.z + (look.z / hx) * reach, q = b.bb;
      const out = Math.hypot(Math.max(q[0] - fx, 0, fx - q[2]), Math.max(q[1] - fz, 0, fz - q[3])), far = Math.hypot(Math.max(q[0] - eye.x, 0, eye.x - q[2]), Math.max(q[1] - eye.z, 0, eye.z - q[3])); if (far > 26) continue; let s = out + far * 0.2 + h * 0.15; if (b === cur.body) s -= 2.5; if (b.kind === 'lake') { const e = inPoly(b.poly, fx, fz) ? 0 : edgeDist(b.poly, fx, fz); if (e > 11) continue; s += e + 0.5; } if (s < bs) { bs = s; best = b; focus.set(fx, b.y, fz); }
    }
    if (!best) { on = Math.max(0, on - dt * 2.5); if (on === 0) cur.body = null; return; }
    const span = WAVE_SPAN, q = best.bb, mid = (f, a, b) => (b - a <= span - 0.6 ? (a + b) / 2 : clamp(f, a + span / 2 - 0.7, b - span / 2 + 0.7)), cx = mid(focus.x, q[0], q[2]), cz = mid(focus.z, q[1], q[3]);
    if (best !== cur.body) { if (cur.body && on > 0.02) { on = Math.max(0, on - dt * 4); return; } cur.body = best; W.place(cx, cz, best.poly, false); for (const s of S) s.t = 9; if (best.kind !== 'lake' && best !== fishOn && best.depth > 0.6) seat(best); on = 0.001; }
    else { if (Math.hypot(W.x0 + span / 2 - cx, W.z0 + span / 2 - cz) > 2.2) W.place(cx, cz, best.poly, true); on = Math.min(1, on + dt * 2.5); }
    u.uWvWin.value.set(W.x0, W.z0, 1 / span, best.y); cur.y = best.y;
  };

  const upload = (dt) => {
    const { n, h, m, f, cell } = W, k = 0.5 / cell, fade = Math.exp(-dt * 1.5);
    for (let j = 1; j < n - 1; j++) for (let q = j * n + 1, e = q + n - 2, o = q * 4; q < e; q++, o += 4) {
      const s = m[q]; if (s === 0) { data[o] = data[o + 1] = data[o + 2] = data[o + 3] = 0; continue; } const c = h[q], w = f[q]; if (w > 0) f[q] = w < 0.004 ? 0 : w * fade;
      if (s === 2) { data[o] = half((h[q + 1] - h[q - 1]) * k); data[o + 1] = half((h[q + n] - h[q - n]) * k); data[o + 2] = half(c * 8); data[o + 3] = half(w); continue; }
      data[o] = half(((m[q + 1] ? h[q + 1] : c) - (m[q - 1] ? h[q - 1] : c)) * k); data[o + 1] = half(((m[q + n] ? h[q + n] : c) - (m[q - n] ? h[q - n] : c)) * k); data[o + 2] = half(c * 8); data[o + 3] = half(w);
    }
    tex.needsUpdate = true; stats.uploads++;
  };

  const inWin = (x, z) => cur.body && x > W.x0 && z > W.z0 && x < W.x0 + WAVE_SPAN && z < W.z0 + WAVE_SPAN;
  const api = {
    mesh, uniforms: u, field: W, stats, fish,
    get body() { return cur.body; }, get level() { return cur.y; }, get active() { return on > 0; },
    levelAt(x, y) { const b = bodyAt(x, -y); return b ? b.y : null; },
    depthAt(x, y) { const b = bodyAt(x, -y); return b ? b.depth * clamp(edgeDist(b.poly, x, -y) / 1.2, 0.1, 1) : 0; },
    /** A ring at a plan point. Rings outside the live window still reach the engine's own waves on the open river. */
    ripple(x, y, strength = 1, radius = 0.12) {
      const z = -y; if (inWin(x, z) && W.wet(x, z)) { source(x, z, radius, 0.016 * strength); return true; }
      if (river && engineRipple && bodyAt(x, z) === river) { engineRipple(x, y, Math.max(0.4, radius * 3), 0.05 * strength); return true; } return false;
    },
    /** Drops thrown up from a plan point; a crown when no direction is given. */
    splash(x, y, z = null, strength = 1, dir = null, { drops: nd = null, jet = dir === null } = {}) {
      const sx = x, sz = -y; if (eye0.lengthSq() > 0 && Math.hypot(eye0.x - sx, eye0.z - sz) > 60) return 0; const b = bodyAt(sx, sz, z), lv = b ? b.y : z ?? cur.y, y0 = Math.max(z ?? lv, lv) + 0.01, s = clamp(strength, 0.05, 3), n = Math.round(nd ?? 16 + 24 * s), vs = Math.sqrt(s); let k = 0;
      const dx = dir ? dir[0] : 0, dz = dir ? -dir[1] : 0, dl = Math.hypot(dx, dz) || 1, base = dir ? Math.atan2(dz / dl, dx / dl) : 0;
      for (; k < n; k++) { const a = dir ? base + (rnd() + rnd() - 1) * 0.95 : (k / n) * TAU + rnd() * 0.3, el = dir ? 0.5 + 0.8 * rnd() : 0.95 + 0.45 * rnd(), sp = vs * (dir ? 1.3 + 2.6 * rnd() * rnd() + 0.7 * rnd() : 1.35 + 1.25 * rnd() ** 1.5), r = dir ? 0.1 * rnd() : 0.05 + 0.06 * vs, big = rnd() ** 3; drop(sx + Math.cos(a) * r, y0, sz + Math.sin(a) * r, Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp * (dir ? 0.95 : 1.15), Math.sin(a) * Math.cos(el) * sp, 0.0032 + 0.0125 * big * Math.min(1.3, vs), 1.8, lv); }
      if (jet) later.push({ t: 0.17, x: sx, y: y0, z: sz, s });
      if (b) { if (inWin(sx, sz) && b === cur.body) { W.push(sx, sz, 0.1 + 0.07 * s, -0.024 * s, 0.75 * Math.min(1, s)); source(sx, sz, 0.12 + 0.05 * s, 0.03 * s, 0.3); } else if (b === river) engineRipple?.(x, y, 0.5 + 0.3 * s, 0.12 * s); scare(sx, sz, 1.6 + 1.2 * s); }
      return n;
    },
    /** Fountains, falls and rain on the water in the window, the sources, the drops and the fish. */
    update(dt, t, camera, { rain = 0 } = {}) {
      dt = Math.min(Math.max(dt, 0), 0.1); clock += dt; const eye = camera?.position; if (!eye) return; eye0.copy(eye); camera.getWorldDirection(dirV); choose(eye, dirV, dt); u.uWvOn.value = on;
      const b = cur.body;
      if (b && on > 0) {
        if (b.impacts?.length && (dripAt -= dt) < 0) { dripAt = Math.max(0.03, 0.16 / b.impacts.length); const [ix, iz, k] = b.impacts[Math.floor(rnd() * b.impacts.length)], a = rnd() * TAU, r = 0.22 * k * Math.sqrt(rnd()); if (inWin(ix, iz)) { source(ix + Math.cos(a) * r, iz + Math.sin(a) * r, 0.1 + 0.08 * k, 0.006 + 0.009 * k, 0.05, 2.6); if (rnd() < 0.35 * k && dirV.lengthSq() > 0 && Math.hypot(ix - eye.x, iz - eye.z) < 14) api.splash(ix, -iz, b.y, 0.12 + 0.12 * k, null, { drops: 5, jet: false }); } }
        if (rain > 0.05 && (rainAt -= dt) < 0) { rainAt = 0.022 / rain; const x = W.x0 + rnd() * WAVE_SPAN, z = W.z0 + rnd() * WAVE_SPAN; if (W.wet(x, z)) { source(x, z, 0.09, 0.0065, 0, 3.8); if (Math.hypot(x - eye.x, z - eye.z) < 6) for (let i = 0; i < 2; i++) drop(x, b.y + 0.01, z, (rnd() - 0.5) * 0.5, 0.7 + 0.6 * rnd(), (rnd() - 0.5) * 0.5, 0.004, 0.5, b.y); } }
        acc = Math.min(acc + dt, STEP * 3.01); let moved = false;
        while (acc >= STEP) {
          acc -= STEP; let busy = 0; for (const s of S) { if (s.t > 1.1) continue; busy++; const e = Math.exp(-s.t * 4.2) * (1 - Math.exp(-s.t * 40)); W.push(s.x, s.z, s.r, -s.a * 0.34 * Math.cos(s.w * s.t) * e, s.t < 0.05 ? s.foam : 0); s.t += STEP; }
          if (busy || W.peak > 2.5e-4) { W.step(); stats.steps++; moved = true; still = 0; } else still += STEP;
        }
        wait += dt; if ((moved || still < 0.6) && wait > 0.024) { upload(wait); wait = 0; } if (fishOn === b) swim(dt, t);
      }
      for (let i = later.length - 1; i >= 0; i--) { const j = later[i]; if ((j.t -= dt) > 0) continue; later.splice(i, 1); const n = 4 + Math.round(4 * j.s); for (let k = 0; k < n; k++) drop(j.x + (rnd() - 0.5) * 0.02, j.y, j.z + (rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.22, Math.sqrt(j.s) * (1.3 + 1.1 * (k / n)), (rnd() - 0.5) * 0.22, 0.013 - 0.007 * (k / n), 1.6, j.y - 0.01); }
      if (D.n) {
        const q = Math.exp(-dt * 0.7); for (let k = D.n - 1; k >= 0; k--) {
          const o = k * 4; D.v[o] *= q; D.v[o + 2] *= q; D.v[o + 1] = D.v[o + 1] * q - 9.81 * dt; D.p[o] += D.v[o] * dt; D.p[o + 1] += D.v[o + 1] * dt; D.p[o + 2] += D.v[o + 2] * dt; D.age[k] += dt; D.v[o + 3] = clamp((D.life[k] - D.age[k]) * 5, 0, 1);
          const low = D.low[k]; if (D.v[o + 1] < 0 && D.p[o + 1] < low) { if (D.p[o + 3] > 0.006 && inWin(D.p[o], D.p[o + 2]) && cur.y === low && W.wet(D.p[o], D.p[o + 2])) W.push(D.p[o], D.p[o + 2], 0.075, -0.32 * D.p[o + 3], 0.06); kill(k); } else if (D.age[k] > D.life[k]) kill(k);
        }
        aP.needsUpdate = aV.needsUpdate = true;
      }
      geo.instanceCount = D.n; mesh.visible = warm || D.n > 0; stats.drops = D.n; if (light) light(mat.uniforms);
    },
    setPrewarmVisible(v) { warm = Boolean(v); mesh.visible = warm || D.n > 0; if (warm && !D.n) geo.instanceCount = 1; },
    telemetry: () => ({ water: cur.body?.name || null, on: Number(on.toFixed(2)), peak: Number(W.peak.toFixed(4)), drops: D.n, fish: cur.body === fishOn ? u.uFishN.value : 0, ...stats, bytes: data.byteLength }),
    dispose() { geo.dispose(); mat.dispose(); tex.dispose(); mesh.removeFromParent(); },
  };
  let warm = false; return api;
}

const _h = new THREE.Vector3();
/**
 * People in and beside the water: whatever hand or foot dips below the surface pushes it as fast as it moves, and
 * comes out with drops. Works from the bones, so any act (washing, wading, playing) makes its own waves.
 */
export function createWaders({ fx, bones, cast = () => null, splashStrength = 0.8 }) {
  const mem = new Map();
  return {
    update(dt, eye) {
      const c = cast(); if (!c?.visible || !fx.active || dt <= 0) return; const lv = fx.level, F = fx.field;
      for (const e of c.people) {
        if (!e.shown || e.d > 22) continue; const r = e.fig.root.position; if (r.x < F.x0 - 1 || r.z < F.z0 - 1 || r.x > F.x0 + WAVE_SPAN + 1 || r.z > F.z0 + WAVE_SPAN + 1 || r.y > lv + 1.2 || r.y < lv - 1.6) continue;
        let m = mem.get(e); if (!m) mem.set(e, (m = { p: bones.map(() => [0, 0, 0]), n: 0, at: bones.map(() => 0), last: 0 }));
        const st = e.actor?.st?.splash || 0, B = e.fig.bones;
        bones.forEach((bi, k) => {
          const b = B[bi]; if (!b) return; _h.setFromMatrixPosition(b.matrixWorld); const p = m.p[k], vx = (_h.x - p[0]) / dt, vy = (_h.y - p[1]) / dt, vz = (_h.z - p[2]) / dt, sp = Math.hypot(vx, vy * 0.7, vz), deep = _h.y - 0.06 * e.fig.hs < lv, was = p[1] - 0.06 * e.fig.hs < lv; p[0] = _h.x; p[1] = _h.y; p[2] = _h.z; m.at[k] -= dt; if (!m.n || sp > 9) return;
          if (deep && sp > 0.12 && m.at[k] < 0) { m.at[k] = 0.1; fx.ripple(_h.x, -_h.z, clamp(sp * 0.7, 0.15, 1.5), 0.1); }
          if (deep !== was && Math.abs(vy) > 0.5) fx.splash(_h.x, -_h.z, lv, clamp(Math.abs(vy) * 0.2, 0.1, 0.8), deep ? null : [vx, -vz], { drops: 9, jet: false });
        });
        if (st && !m.last) { // the sweep of both hands: at the hands if they are over water, else at the nearest water before them
          const a = B[bones[0]], b = B[bones[1]], yaw = e.actor.yaw ?? 0, fx0 = -Math.sin(yaw), fz0 = -Math.cos(yaw); if (a && b) { _h.setFromMatrixPosition(a.matrixWorld); let X = _h.x, Z = _h.z; _h.setFromMatrixPosition(b.matrixWorld); X = (X + _h.x) / 2; Z = (Z + _h.z) / 2; let q = 0; while (q < 7 && !F.wet(X, Z)) { X += fx0 * 0.12; Z += fz0 * 0.12; q++; }
            if (F.wet(X, Z)) { fx.splash(X, -Z, lv, splashStrength, [fx0, -fz0], { drops: 72, jet: false }); fx.splash(X + fx0 * 0.16, -(Z + fz0 * 0.16), lv, splashStrength * 0.8, null, { drops: 34 }); } } }
        m.last = st; m.n++;
      }
    },
    dispose() { mem.clear(); },
  };
}

/** Shows the live waves and the sun's glitter on the engine's own lake surface (its material, before its first compile). */
export function patchLakeWaves(material, u, { glitter = 1, box = null } = {}) {
  if (!material?.isShaderMaterial || material.userData.brajWaves) return false; let f = material.fragmentShader; const a = '  // Damp surface wave motion smoothly', b = '  col += uSunCol * sunGlitter', c = 'void main() {';
  if (!f.includes(a) || !f.includes(b)) return false; const where = box ? `(step(${box[0].toFixed(1)}, vWorld.x) * step(vWorld.x, ${box[2].toFixed(1)}) * step(${box[1].toFixed(1)}, vWorld.z) * step(vWorld.z, ${box[3].toFixed(1)}))` : '1.0', at = f.lastIndexOf(c, f.indexOf(a));
  f = `${f.slice(0, at)}${WAVE_GLSL}\n${GLITTER_GLSL}\n${f.slice(at)}`;
  f = f.replace(a, `  { vec4 wv = wvAt(vWorld); grad += wv.xy * 0.9; rippleCrest = clamp(max(rippleCrest, wv.w * 0.9 + max(0.0, wv.z) * 0.35), 0.0, 0.92); }\n${a}`);
  f = f.replace(b, `  { float sGl = ${where}; if (sGl > 0.5 && L.y > 0.0 && dist < 420.0) { float gPx = dist * 0.0011 / max(V.y, 0.06);
    float gl = wvGlint(wp, V, L, grad * 0.8, mix(0.11, 0.07, uCalm) * (1.0 + 0.4 * windPatch), uTime, dist, min(gPx, dist * 0.004)) * smoothstep(420.0, 200.0, dist) * smoothstep(0.0, 0.05, L.y) * (1.0 - uRain) * uSunIntensity;
    col += uSunCol * gl * mix(7.0, 2.8, smoothstep(0.05, 0.4, L.y)) * ${glitter.toFixed(2)}; } }\n${b}`);
  // the mirror reaches the sides of the picture (it used to fade out there into a dark strip)
  f = f.replace('vec2 edge = smoothstep(0.0, 0.028, ruv) * (1.0 - smoothstep(0.972, 1.0, ruv));', 'vec2 edge = smoothstep(vec2(-0.12, 0.0), vec2(-0.06, 0.028), ruv) * (1.0 - smoothstep(vec2(1.06, 0.972), vec2(1.12, 1.0), ruv));');
  // a low sun mostly glances off the water: little of it reaches the bed
  f = f.replace('    bodyRefr += scatterTerm;', '    bodyRefr *= mix(0.28, 1.0, smoothstep(0.03, 0.36, L.y)); bodyRefr += scatterTerm;');
  material.fragmentShader = f; for (const k of ['uWvTex', 'uWvWin', 'uWvOn']) material.uniforms[k] = u[k]; material.userData.brajWaves = true; material.needsUpdate = true; return true;
}
