// Dream Lake City — lawn ground and lawn blades that read as one surface.
//
// Ground: a Dream-only patch on the valley terrain's own material (lake-city/terrain.js calls patchDreamLawnGround).
// Where the terrain is dry green lawn it adds broad tone patches (lush, dry straw, clover), a fine blade grain and
// matching bump read from the terrain's own grass texture at two finer, rotated scales (mipmapped, so no shimmer and
// no new texture), and mowing stripes on the lawns beside buildings. 0 draws, 0 textures, one program.
//
// Blades: the lawn carpet (makeLawnCarpet) is a grid of lawn cells over the Dream lawn zones, built once at boot; the
// city's one meadow InstancedMesh re-fills its nearest instances from it when the camera moves, dense close by and
// thinning with distance, with short soft blades coloured from the terrain colour under them and the same tone field.
import * as THREE from 'three';
import { chainCompile } from '../lake-city/pbr.js';
import { grassZoneBlocked } from './veg-grass.js';

// Broad lawn tone shared by the ground and the blades (scene-space xz, metres) so both always agree.
export const DL_LAWN_GLSL = /* glsl */`
float dlH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float dlN(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dlH(i), dlH(i + vec2(1.0, 0.0)), u.x), mix(dlH(i + vec2(0.0, 1.0)), dlH(i + vec2(1.0, 1.0)), u.x), u.y); }
vec3 dlTone(vec2 p, float mown) {
  float a = dlN(p * 0.13) * 0.6 + dlN(p * 0.41 + 5.3) * 0.4;
  float dry = smoothstep(0.64, 0.9, dlN(p * 0.06 - 3.1) * 0.75 + dlN(p * 0.83 + 1.7) * 0.25) * (1.0 - 0.7 * mown);
  float clo = smoothstep(0.62, 0.86, dlN(p * 0.21 + 9.7) * 0.8 + dlN(p * 1.3) * 0.2);
  vec3 t = vec3(0.9 + 0.2 * a);
  t = mix(t, vec3(1.3, 1.12, 0.6), dry * 0.5);
  t = mix(t, vec3(0.8, 1.0, 0.92), clo * 0.45);
  return t;
}`;

const f3 = (v) => Number(v).toFixed(3);

/** Scene-space lawn boxes [x0, z0, x1, z1, mown] from the Dream grass zones (plan y -> scene -z). */
export function lawnBoxes(zones) {
  return zones.slice(0, 8).map((z) => {
    const [x0, y0, x1, y1] = z.box;
    return [x0, -y1, x1, -y0, z.mown ? 1 : 0];
  });
}

/**
 * Chain the lawn surface onto the valley terrain material (Dream only). `zones` from dreamGrassZones(); the ones marked
 * `mown` (lawns beside buildings) get mowing stripes.
 */
export function patchDreamLawnGround(material, zones, { stadium = null } = {}) {
  const boxes = lawnBoxes(zones.filter((z) => z.mown));
  const boxGlsl = boxes.map((b) => `    _dlIn = max(_dlIn, _dlBox(_p, vec4(${f3(b[0])}, ${f3(b[1])}, ${f3(b[2])}, ${f3(b[3])})));`).join('\n');
  // the cricket outfield keeps its own groomed turf (terrain.js dream-cricket-far)
  const B = stadium?.center ? (stadium.boundary || {}) : null;
  const ckGlsl = B ? `_dlLawn *= smoothstep(0.98, 1.06, length((_p * vec2(1.0, -1.0) - vec2(${f3(stadium.center[0])}, ${f3(stadium.center[1])})) / vec2(${f3((B.rx ?? 64) + (B.fenceOffset ?? 3.3))}, ${f3((B.ry ?? 48) + (B.fenceOffset ?? 3.3))})));` : '';
  chainCompile(material, 'dream-veg-lawn-v1', (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${DL_LAWN_GLSL}
float _dlBox(vec2 p, vec4 b) { vec2 d = max(b.xy - p, p - b.zw); return 1.0 - smoothstep(-1.5, 0.0, max(d.x, d.y)); }`)
      .replace('#include <roughnessmap_fragment>', `float _dlLawn = 0.0, _dlRelief = 0.0;
{
  vec2 _p = vTerrWP.xz;
  vec3 _c = diffuseColor.rgb;
  float _gr = _c.g / max(1e-4, max(_c.r, _c.b));
  _dlLawn = smoothstep(1.1, 1.35, _gr) * (1.0 - _tWetRim) * (1.0 - smoothstep(-1.2, -0.5, vSubDepth)) * (1.0 - _tCitySn) * (1.0 - _tFrost);
  ${ckGlsl}
  if (_dlLawn > 0.003) {
    float _dlIn = 0.0;
${boxGlsl}
    vec3 _tone = dlTone(_p, 0.0);
    // blade grain: the terrain's grass texture again at two finer, rotated scales, minus its own blurred mean
    #ifdef USE_MAP
      vec2 _q1 = mat2(0.8, -0.6, 0.6, 0.8) * _p * 0.83;
      vec2 _q2 = mat2(0.34, 0.94, -0.94, 0.34) * _p * 2.3;
      float _g1 = dot(texture2D(map, _q1).rgb - texture2D(map, _q1, 5.0).rgb, vec3(0.333));
      float _g2 = dot(texture2D(map, _q2).rgb - texture2D(map, _q2, 5.0).rgb, vec3(0.333));
      float _grain = (_g1 * 1.7 + _g2 * 1.1 * (1.0 - smoothstep(4.0, 16.0, length(vViewPosition)))) * (1.0 - 0.5 * smoothstep(10.0, 45.0, length(vViewPosition)));
    #else
      float _grain = 0.0;
    #endif
    _dlRelief = _grain;
    // mowing stripes on the lawns beside buildings (alternate 1.4 m swaths)
    float _sw = _p.x / 1.4 + dlN(_p * 0.05) * 0.6;
    float _sf = fwidth(_sw);
    float _st = clamp((abs(fract(_sw) - 0.5) - 0.25) / max(_sf, 1e-3), -1.0, 1.0);
    vec3 _lc = _c * _tone * (1.0 + _grain * 1.8) * (1.0 + 0.07 * _st * _dlIn);
    diffuseColor.rgb = mix(_c, _lc, _dlLawn);
  }
}
#include <roughnessmap_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (_dlLawn > 0.003) {
  // bump from the blade grain (fades out with distance, where the mip-mapped grain flattens anyway)
  vec3 _dpx = dFdx(vViewPosition), _dpy = dFdy(vViewPosition);
  float _dhx = dFdx(_dlRelief), _dhy = dFdy(_dlRelief);
  vec3 _r1 = cross(_dpy, normal), _r2 = cross(normal, _dpx);
  float _det = dot(_dpx, _r1);
  float _bf = (1.0 - smoothstep(3.0, 14.0, length(vViewPosition))) * _dlLawn;
  if (abs(_det) > 1e-7 && _bf > 0.01) {
    vec3 _sg = sign(_det) * (_dhx * _r1 + _dhy * _r2);
    vec3 _pn = normalize(abs(_det) * normal - _sg * 0.035 * _bf);
    if (all(equal(_pn, _pn))) normal = _pn;
  }
}`);
  });
  return material;
}

/**
 * The lawn carpet: a coarse grid over every Dream lawn zone, each cell marked lawn or not (the meadow's own open-grass
 * test + the zone's holes and lines), with its ground height, the terrain colour there and the zone's blade height.
 * fill() writes instance matrices/colours for the cells near a camera position (nearest rings densest).
 */
export function makeLawnCarpet(zones, { openZ, groundColor, keep = null, cell = 0.5 } = {}) {
  const grids = [];
  for (const zn of zones) {
    const [x0, y0, x1, y1] = zn.box;
    const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), ny = Math.max(1, Math.ceil((y1 - y0) / cell));
    const z = new Float32Array(nx * ny).fill(NaN), col = new Uint8Array(nx * ny * 3);
    let n = 0;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell;
        if (grassZoneBlocked(zn, x, y)) continue;
        if (keep && !keep(x, y)) continue;
        // zones overlap (a garden inside a meadow): a spot already carpeted by an earlier zone is not grown twice
        let dup = false;
        for (const g of grids) {
          const gi = Math.floor((x - g.x0) / cell), gj = Math.floor((y - g.y0) / cell);
          if (gi >= 0 && gj >= 0 && gi < g.nx && gj < g.ny && g.z[gj * g.nx + gi] === g.z[gj * g.nx + gi]) { dup = true; break; }
        }
        if (dup) continue;
        const gz = zn.openZ ? zn.openZ(x, y) : openZ(x, y);   // a zone may bring its own open-ground test (Gokul, Krishna Gyan)
        if (gz !== gz) continue;
        const k = j * nx + i;
        z[k] = gz;
        const c = groundColor ? groundColor(x, y) : null;
        col[k * 3] = Math.min(255, Math.round((c ? c[0] : 0.08) * 255 * 2));
        col[k * 3 + 1] = Math.min(255, Math.round((c ? c[1] : 0.16) * 255 * 2));
        col[k * 3 + 2] = Math.min(255, Math.round((c ? c[2] : 0.04) * 255 * 2));
        n++;
      }
    }
    if (n) grids.push({ x0, y0, nx, ny, z, col, h: zn.h ?? 1, n });
  }
  return { grids, cell, cells: grids.reduce((s, g) => s + g.n, 0) };
}

// Hash for the carpet (deterministic per cell and slot, so a cell always grows the same tufts).
const hash = (i, j, s) => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(s + 1, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * Write the carpet's tufts near (px, py) (plan metres) into instance arrays from slot k0 on; returns the new count.
 * Density is full out to `near`, thins to nothing at `far`; tufts about to be thinned out shrink first, so a refill
 * after the camera moves changes nothing you can see. slots = tufts per cell at full density.
 */
export function fillLawnCarpet(carpet, px, py, mats, cols, k0, cap, { near = 7, far = 24, slots = 6, wild = false } = {}) {
  const { grids, cell } = carpet;
  let k = k0;
  const far2 = far * far;
  for (const g of grids) {
    const i0 = Math.max(0, Math.floor((px - far - g.x0) / cell)), i1 = Math.min(g.nx - 1, Math.floor((px + far - g.x0) / cell));
    const j0 = Math.max(0, Math.floor((py - far - g.y0) / cell)), j1 = Math.min(g.ny - 1, Math.floor((py + far - g.y0) / cell));
    for (let j = j0; j <= j1 && k < cap; j++) {
      for (let i = i0; i <= i1; i++) {
        const c = j * g.nx + i, z = g.z[c];
        if (z !== z) continue;
        const cx = g.x0 + (i + 0.5) * cell, cy = g.y0 + (j + 0.5) * cell;
        const d2 = (cx - px) * (cx - px) + (cy - py) * (cy - py);
        if (d2 > far2) continue;
        const d = Math.sqrt(d2);
        const dens = d <= near ? 1 : Math.max(0, 1 - (d - near) / (far - near)) ** 1.6;
        const gi = Math.round(g.x0 / cell) + i, gj = Math.round(g.y0 / cell) + j;
        for (let s = 0; s < slots; s++) {
          const r = hash(gi, gj, s);
          if (r * 0.94 >= dens) continue;
          if (k >= cap) break;
          const fh = Math.min(1, (dens - r * 0.94) / 0.14);
          const x = cx + (hash(gi, gj, s + 17) - 0.5) * cell, y = cy + (hash(gi, gj, s + 31) - 0.5) * cell;
          const yaw = hash(gi, gj, s + 47) * 6.2832, w = 0.8 + hash(gi, gj, s + 59) * 0.5;
          let h = g.h * (0.72 + hash(gi, gj, s + 71) * 0.6) * (0.25 + 0.75 * fh);
          if (wild) h *= wildHeight(x, y);
          const cs = Math.cos(yaw) * w, sn = Math.sin(yaw) * w, o = k * 16;
          mats[o] = cs; mats[o + 1] = 0; mats[o + 2] = -sn; mats[o + 3] = 0;
          mats[o + 4] = 0; mats[o + 5] = h; mats[o + 6] = 0; mats[o + 7] = 0;
          mats[o + 8] = sn; mats[o + 9] = 0; mats[o + 10] = cs; mats[o + 11] = 0;
          mats[o + 12] = x; mats[o + 13] = z - 0.005; mats[o + 14] = -y; mats[o + 15] = 1;
          if (cols) {
            const t = 0.9 + hash(gi, gj, s + 83) * 0.2;
            cols[k * 3] = (g.col[c * 3] / 510) * t; cols[k * 3 + 1] = (g.col[c * 3 + 1] / 510) * t; cols[k * 3 + 2] = (g.col[c * 3 + 2] / 510) * t;
          }
          k++;
        }
      }
    }
  }
  return k;
}

/** The wild meadow stands uneven: knee-high drifts, grazed hollows (plan metres -> height factor). */
export function wildHeight(x, y) {
  const a = Math.sin(x * 0.31 + 1.7 * Math.sin(y * 0.17)) * Math.cos(y * 0.27 - 1.3 * Math.sin(x * 0.13)), b = Math.sin(x * 0.83 + y * 0.51) * Math.sin(y * 0.94 - x * 0.37);
  return Math.max(0.42, 0.92 + 0.42 * a + 0.2 * b);
}

/**
 * A tuft of the wild meadow (krishna-world): 13 long curved blades, one seed stalk and one small flower (attribute aPart:
 * 0 blade, 1 stalk, 1.2 its seed head, 2 flower stem, 3 petals), which the shader shows only on some tufts.
 */
export function buildWildTuftGeo() {
  let seed = 41183;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pos = [], col = [], nor = [], sway = [], part = [], idx = [];
  const strip = (ox, oz, h, w, lean, bend, facing, rows, shade, id) => {
    const sx = Math.cos(facing), sz = Math.sin(facing), lx = Math.cos(lean), lz = Math.sin(lean), start = pos.length / 3; let tip = null;
    rows.forEach((t, k) => {
      const y = h * (t - 0.22 * bend * t * t), off = bend * h * t * t, cx = ox + lx * off, cz = oz + lz * off, last = k === rows.length - 1, ww = last ? 0 : w * (1 - 0.72 * t ** 2.2), c = shade(t), n = [lx * 0.34 + sz * 0.2, 0.9, lz * 0.34 - sx * 0.2];
      if (last) { pos.push(cx, y, cz); col.push(...c); nor.push(...n); sway.push(1); part.push(id); tip = [cx, y, cz]; } else { pos.push(cx - sx * ww, y, cz - sz * ww, cx + sx * ww, y, cz + sz * ww); col.push(...c, ...c); nor.push(...n, ...n); sway.push(t ** 1.6, t ** 1.6); part.push(id, id); }
    });
    for (let k = 0; k < rows.length - 2; k++) { const a = start + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } const a = start + (rows.length - 2) * 2; idx.push(a, a + 1, a + 2); return tip;
  };
  for (let b = 0; b < 13; b++) {
    const a = (b / 13) * Math.PI * 2 + (rnd() - 0.5) * 0.9, r = 0.012 + Math.sqrt(rnd()) * 0.15, h = 0.11 + rnd() * 0.13, tint = 0.86 + rnd() * 0.28, warm = rnd(), lean = a + (rnd() - 0.5) * 1.6;
    strip(Math.cos(a) * r, Math.sin(a) * r, h, 0.0046 + rnd() * 0.0034, lean, 0.25 + rnd() * 0.75, lean + Math.PI / 2 + (rnd() - 0.5) * 1.2, [0, 0.36, 0.7, 1], (t) => { const v = (0.34 + 1.02 * Math.min(1, t * 1.25)) * tint; return [v * (1 + 0.16 * t * warm), v, v * (1 - 0.24 * t * warm)]; }, 0);
  }
  { // a seed stalk with its nodding panicle: two crossed narrow leaves of grain
    const top = strip(0.03, 0.02, 0.3, 0.0016, 1.1, 0.26, 2.6, [0, 0.5, 1], (t) => [1.1 + 0.3 * t, 1.05, 0.62], 1);
    for (const f of [0.4, 0.4 + Math.PI / 2]) { const sx = Math.cos(f), sz = Math.sin(f), s = pos.length / 3; for (const [u, v, w] of [[0, -0.045, 0], [-1, -0.005, 0.0062], [1, -0.005, 0.0062], [0, 0.034, 0]]) { pos.push(top[0] + sx * u * w + 0.012 * v * 20 * Math.cos(1.1), top[1] + v, top[2] + sz * u * w + 0.012 * v * 20 * Math.sin(1.1)); col.push(1, 1, 1); nor.push(0.2, 0.9, 0.2); sway.push(1); part.push(1.2); } idx.push(s, s + 2, s + 1, s + 1, s + 2, s + 3); }
  }
  { // a meadow flower: five petals round a low cup, tilted to the light
    const top = strip(-0.04, 0.03, 0.2, 0.0014, 3.9, 0.18, 0.6, [0, 0.5, 1], () => [0.8, 1, 0.6], 2), m = pos.length / 3; pos.push(top[0], top[1] - 0.001, top[2]); col.push(1, 1, 1); nor.push(0, 1, 0); sway.push(1); part.push(3);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, s = pos.length / 3; for (const [d, r, z] of [[-0.42, 0.0105, 0.0035], [0.42, 0.0105, 0.0035], [0, 0.0155, 0.0055]]) { pos.push(top[0] + Math.cos(a + d) * r, top[1] + z + 0.25 * r * Math.cos(a), top[2] + Math.sin(a + d) * r); col.push(1, 1, 1); nor.push(Math.cos(a) * 0.3, 0.92, Math.sin(a) * 0.3); sway.push(1); part.push(3); } idx.push(m, s, s + 1, s, s + 2, s + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(idx);
  return g;
}

/**
 * Short, fine, soft lawn tuft (Dream): 14 narrow curved blades. Vertex colours are multipliers on the instance colour
 * (the terrain colour under the tuft): dark at the root, where it meets the darker ground under the blades, lighter
 * and warmer at the tips.
 */
export function buildDreamLawnClumpGeo() {
  let seed = 90211;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pos = [], col = [], nor = [], sway = [], idx = [];
  const blades = 14;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + (rnd() - 0.5) * 0.8;
    const r = 0.01 + Math.sqrt(rnd()) * 0.13;
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r;
    const h = 0.075 + rnd() * 0.075;
    const w = 0.0055 + rnd() * 0.004;
    const lean = a + (rnd() - 0.5) * 1.4;
    const bend = 0.2 + rnd() * 0.6;
    const facing = rnd() * Math.PI;
    const sx = Math.cos(facing), sz = Math.sin(facing);
    const lx = Math.cos(lean), lz = Math.sin(lean);
    const start = pos.length / 3;
    const tint = 0.9 + rnd() * 0.2, warm = rnd();
    [0, 0.5, 1].forEach((t, k) => {
      const y = h * t, off = bend * h * t * t;
      const cx = ox + lx * off, cz = oz + lz * off;
      const ww = w * (1 - Math.pow(t, 1.5));
      const v = (0.55 + 0.75 * Math.min(1, t * 1.4)) * tint;
      const c = [v * (1 + 0.12 * t * warm), v, v * (1 - 0.18 * t * warm)];
      const n = [lx * 0.3, 0.95, lz * 0.3];
      if (k < 2) {
        pos.push(cx - sx * ww, y, cz - sz * ww, cx + sx * ww, y, cz + sz * ww);
        col.push(...c, ...c); nor.push(...n, ...n); sway.push(t * t, t * t);
      } else {
        pos.push(cx, y, cz); col.push(...c); nor.push(...n); sway.push(1);
      }
    });
    idx.push(start, start + 1, start + 3, start, start + 3, start + 2, start + 2, start + 3, start + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  g.setIndex(idx);
  return g;
}

/** Terrain colour lookup (plan x, y -> linear rgb) read off the built valley terrain grid. */
export function terrainColorLookup(terrainMesh) {
  const geo = terrainMesh?.geometry;
  const P = geo?.attributes.position, C = geo?.attributes.color;
  if (!P || !C) return null;
  const p = P.array, c = C.array;
  let nx = 1;
  while (nx < P.count && p[nx * 3 + 2] === p[2]) nx++;
  const ny = Math.round(P.count / nx);
  const x0 = p[0], x1 = p[(nx - 1) * 3], y0 = -p[2], y1 = -p[((ny - 1) * nx) * 3 + 2];
  const out = [0, 0, 0];
  return (x, y) => {
    const fx = Math.min(nx - 1.001, Math.max(0, ((x - x0) / (x1 - x0)) * (nx - 1)));
    const fy = Math.min(ny - 1.001, Math.max(0, ((y - y0) / (y1 - y0)) * (ny - 1)));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    for (let ch = 0; ch < 3; ch++) {
      const a = c[(j * nx + i) * 3 + ch], b = c[(j * nx + i + 1) * 3 + ch];
      const d = c[((j + 1) * nx + i) * 3 + ch], e = c[((j + 1) * nx + i + 1) * 3 + ch];
      out[ch] = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + e * u) * v;
    }
    return out;
  };
}

/**
 * The house's own garden (scene data: bounds and lawn polygons) has paths, beds and terraces the city's sampler does
 * not know: inside its bounds the carpet grows only on its lawns. Returns keep(x, y), or null without data.
 */
export function heroLawnKeep(data) {
  const b = data?.bounds, lawns = (data?.lawns || []).filter((l) => l.polygon?.length >= 3);
  if (!b || b.length < 6) return null;
  const inPoly = (poly, x, y) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  return (x, y) => {
    if (x < b[0] - 0.3 || x > b[3] + 0.3 || y < b[1] - 0.3 || y > b[4] + 0.3) return true;
    for (const l of lawns) if (inPoly(l.polygon, x, y) && !(l.holes || []).some((h) => h?.length >= 3 && inPoly(h, x, y))) return true;
    return false;
  };
}
