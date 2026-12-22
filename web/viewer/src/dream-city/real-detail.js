// Dream Lake City — one shared, mipmapped micro-detail texture for people and built surfaces.
//
// 256 x 256 RGBA8, tileable, generated once (deterministic), ~0.35 MB with mips:
//   rg  tangent-space micro-normal of a fine grain height field (features 1-4 texels)
//   b   medium grain (features 4-16 texels): roughness / heather / per-stone variation
//   a   soft blotches (features 16-64 texels): large-scale tonal variation
// Because it is mipmapped (and anisotropically filtered) the detail fades to its average with distance instead of
// aliasing, which is what the old analytic sin() weaves on clothing did. Refcounted: the first user creates it, the
// last release() disposes it.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

const N = 256;
let tex = null, users = 0;

// tileable value noise: lattice of `period` cells over the tile, smooth interpolation, wrap at the tile edge
function octave(out, period, amp, rnd) {
  const lat = new Float32Array(period * period);
  for (let i = 0; i < lat.length; i++) lat[i] = rnd();
  const cell = N / period;
  for (let y = 0; y < N; y++) {
    const fy = y / cell, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
    const y0 = (iy % period) * period, y1 = ((iy + 1) % period) * period;
    for (let x = 0; x < N; x++) {
      const fx = x / cell, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
      const x0 = ix % period, x1 = (ix + 1) % period;
      const a = lat[y0 + x0] + (lat[y0 + x1] - lat[y0 + x0]) * sx;
      const b = lat[y1 + x0] + (lat[y1 + x1] - lat[y1 + x0]) * sx;
      out[y * N + x] += (a + (b - a) * sy) * amp;
    }
  }
}

function fbm(periods, seed) {
  const out = new Float32Array(N * N);
  const rnd = mulberry32(seed);
  let total = 0;
  periods.forEach((p, i) => { const amp = 1 / (1 + i * 0.6); octave(out, p, amp, rnd); total += amp; });
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < out.length; i++) { out[i] /= total; lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo || 1);
  return out;
}

function build() {
  const fine = fbm([64, 128, 256], 0x51a7e);
  const mid = fbm([16, 32, 64], 0x2b0d5);
  const blot = fbm([4, 8, 16], 0x7c3f1);
  const data = new Uint8Array(N * N * 4);
  const k = 2.2;     // micro-normal slope per unit height per texel
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const dx = fine[y * N + ((x + 1) % N)] - fine[y * N + ((x + N - 1) % N)];
      const dy = fine[((y + 1) % N) * N + x] - fine[((y + N - 1) % N) * N + x];
      let nx = -dx * k, ny = -dy * k;
      const l = Math.hypot(nx, ny, 1);
      nx /= l; ny /= l;
      data[i * 4] = Math.round((nx * 0.5 + 0.5) * 255);
      data[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[i * 4 + 2] = Math.round(mid[i] * 255);
      data[i * 4 + 3] = Math.round(blot[i] * 255);
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.name = 'dream-real-detail';
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** The shared detail texture (created on first use). Pair every call with releaseRealDetail(). */
export function acquireRealDetail() {
  if (!tex) tex = build();
  users++;
  return tex;
}

export function releaseRealDetail() {
  if (users > 0 && --users === 0 && tex) { tex.dispose(); tex = null; }
}

// GLSL helpers shared by the cast and the surface patch. `drTri` samples the texture tri-planarly in a given space;
// the weights are sharpened so a wall reads one projection, not a blur of three.
export const REAL_DETAIL_GLSL = /* glsl */`
uniform sampler2D uDrDetail;
vec4 drTri(vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(4.0));
  w /= (w.x + w.y + w.z + 1e-5);
  vec4 tx = texture2D(uDrDetail, p.zy * s);
  vec4 ty = texture2D(uDrDetail, p.xz * s);
  vec4 tz = texture2D(uDrDetail, p.xy * s);
  return tx * w.x + ty * w.y + tz * w.z;
}
// a tangent-space micro-normal (rg) blended tri-planarly into a world/rest-space normal (whiteout-style, small slopes)
vec3 drTriNormal(vec3 p, vec3 n, float s, float k) {
  vec3 w = pow(abs(n), vec3(4.0));
  w /= (w.x + w.y + w.z + 1e-5);
  vec2 gx = texture2D(uDrDetail, p.zy * s).rg * 2.0 - 1.0;
  vec2 gy = texture2D(uDrDetail, p.xz * s).rg * 2.0 - 1.0;
  vec2 gz = texture2D(uDrDetail, p.xy * s).rg * 2.0 - 1.0;
  vec3 d = vec3(0.0, gx.y, gx.x) * w.x + vec3(gy.x, 0.0, gy.y) * w.y + vec3(gz.x, gz.y, 0.0) * w.z;
  return normalize(n + d * k);
}
`;
