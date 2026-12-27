// The Braj building kit: everything the sacred landscapes are made of, on top of the Vrindavan precinct's mesh builder.
//   stone    marble and sandstone (heritage PBR sets), brass, plaster, thatch, timber, clay — few draws, vertex colours
//   rock     boulders and cliffs polygonised from rounded blocks, with strata, cracks, moss and wet faces
//   water    falls and overflows simulated over the stone itself (./vrindavan-flow.js), pools with caustics over pebbles
//   air      fountain jets on real parabolas, drifting mist, slanting sun shafts, lamp flames
// Authored in plan metres (x east, y north, z up), emitted in scene space (x, z, -y). One kit = one place; it culls as one.
import * as THREE from 'three';
import { chainCompile, getHeritageMarbleTex, getHeritageSandstoneTex, patchBotanicalCard } from '../lake-city/pbr.js';
import { mulberry32 } from '../util.js';
import { FISH_GLSL, GLITTER_GLSL, WAVE_GLSL, createWaveUniforms } from './vrindavan-water.js';
import { isFlora } from './vrindavan-flora.js';
import { AIR_FRAG, AIR_VERT, STRAND_FRAG, STRAND_VERT, flight, stoneTexture, waterTexture } from './vrindavan-flow.js';
import { C, Colliders, Frame, LIT, Mesher, PAL, bloom, clamp, flameGeometry, hash3, mix, mul } from './vrindavan.js';

export * from './vrindavan-vocab.js';
export { C, Frame, LIT, PAL, bloom, clamp, hash3, mix, mul };
const GLOW = { golden: 1, sunset: 0.55 };      // how much low sun the lime-washed walls hand on (lights of kind 'bounce')
export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const UV_METAL = 64;

// ---- noise ------------------------------------------------------------------------------------------------------------
const h3 = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const a = lerp(lerp(h3(i, j, k), h3(i + 1, j, k), u), lerp(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), b = lerp(lerp(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), lerp(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v);
  return lerp(a, b, w);
}
export const GLSL_NOISE = /* glsl */`
float kH(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float kN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(mix(kH(i), kH(i+vec3(1,0,0)), f.x), mix(kH(i+vec3(0,1,0)), kH(i+vec3(1,1,0)), f.x), f.y), mix(mix(kH(i+vec3(0,0,1)), kH(i+vec3(1,0,1)), f.x), mix(kH(i+vec3(0,1,1)), kH(i+vec3(1,1,1)), f.x), f.y), f.z); }
float kF(vec3 p){ return kN(p) * 0.55 + kN(p * 2.07 + 3.1) * 0.29 + kN(p * 4.3 + 7.7) * 0.16; }
vec3 kBump(vec3 n, vec3 vp, float h, float k){ vec3 dx = dFdx(vp), dy = dFdy(vp), r1 = cross(dy, n), r2 = cross(n, dx); float d = dot(dx, r1); vec3 q = abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2) * k; return dot(q, q) > 1e-16 ? normalize(q) : n; }
`;
export const worldPos = (sh, decl = '', extra = '') => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vKP;\nvarying vec3 vKN;\n${decl}`).replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n{ vec4 kp = vec4(transformed, 1.0); vec3 kn = objectNormal;\n#ifdef USE_INSTANCING\nkp = instanceMatrix * kp; kn = mat3(instanceMatrix) * kn;\n#endif\nvKP = (modelMatrix * kp).xyz; vKN = normalize(mat3(modelMatrix) * kn);\n${extra} }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vKP;\nvarying vec3 vKN;\n${GLSL_NOISE}`);
};

// ---- rock -------------------------------------------------------------------------------------------------------------
/**
 * Boulders and cliffs as one skin: stones = [{ c: [x, y, z], r: [rx, ry, rz], yaw, tilt, sq }] (sq 2 = egg, 6 = block).
 * cuts = [{ p: [[x, y, z], ...], r }] are beds that running water has worn smooth in it; block = [across, deep, high, step] breaks
 * the face into jointed courses. Returns a mesh in plan space { pos, nor, idx } and dist(x, y, z), metres to its skin.
 */
export function rockMesh(stones, cell, { blend = 0.35, rough = 0.32, freq = 0.75, strata = 0.12, seed = 0, floor = -1e9, cuts = [], block = null } = {}) {
  const S = stones.map((s) => { const cy = Math.cos(s.yaw || 0), sy = Math.sin(s.yaw || 0), ct = Math.cos(s.tilt || 0), st = Math.sin(s.tilt || 0); return { ...s, cy, sy, ct, st, n: s.sq || 3.2, m: Math.min(...s.r), R: Math.hypot(...s.r) }; });
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const s of S) for (let e = 0; e < 3; e++) { const r = Math.min(s.R, Math.max(...s.r) * 1.25) + rough + blend * 0.3; lo[e] = Math.min(lo[e], s.c[e] - r); hi[e] = Math.max(hi[e], s.c[e] + r); }
  lo[2] = Math.max(lo[2], floor);
  const one = (s, x, y, z) => {
    let a = x - s.c[0], b = y - s.c[1], c = z - s.c[2]; const u = a * s.cy + b * s.sy, v = -a * s.sy + b * s.cy; a = u * s.ct + c * s.st; c = -u * s.st + c * s.ct; b = v;
    const X = Math.abs(a / s.r[0]), Y = Math.abs(b / s.r[1]), Z = Math.abs(c / s.r[2]), k = Math.pow(X ** s.n + Y ** s.n + Z ** s.n, 1 / s.n);
    return k < 1e-6 ? -s.m : (k - 1) * Math.min(s.m * 1.5, Math.hypot(a, b, c) / k);
  };
  const shape = (x, y, z, L) => { let d = 1e9; for (const s of L) { const e = one(s, x, y, z), h = Math.max(0, blend - Math.abs(d - e)); d = Math.min(d, e) - (h * h) / (blend * 4); } return d; };
  const worn = cuts.flatMap(({ p, r }) => p.slice(1).map((b, i) => ({ a: p[i], e: [b[0] - p[i][0], b[1] - p[i][1], b[2] - p[i][2]], r }))).map((c) => ({ ...c, l: c.e[0] ** 2 + c.e[1] ** 2 + c.e[2] ** 2 || 1 }));
  const carve = (x, y, z, d) => { for (const { a, e, r, l } of worn) { const X = x - a[0], Y = y - a[1], Z = z - a[2], t = clamp((X * e[0] + Y * e[1] + Z * e[2]) / l, 0, 1); if (Math.hypot(X - e[0] * t, Y - e[1] * t, Z - e[2] * t) > r + 1.5) continue; const c = r + 0.16 * (noise3(x * 1.1, y * 1.1, z * 1.1) - 0.5) - Math.hypot(X - e[0] * t, Y - e[1] * t, Z - e[2] * t), h = Math.max(0, 0.22 - Math.abs(d - c)); d = Math.max(d, c) + (h * h) / 0.88; } return d; };
  // beds and joints: courses of blocks, half a stone apart, each standing a little proud of the next or behind it
  const course = (x, y, z) => { const w = noise3(x * 0.31 + seed, y * 0.31, z * 0.31) - 0.5, v = z + x * 0.1 + w * 1.5 * block[2], l = Math.floor(v / block[2]), a = Math.floor((x * 0.96 + y * 0.28 + w * 1.4) / block[0] + h3(l, 1, seed)), b = Math.floor((y * 0.96 - x * 0.28 - w) / block[1] + h3(l, 2, seed)); return (h3(a, b, l * 7 + seed) - 0.5) * block[3]; };
  const skin = (x, y, z) => { const q = freq, a = noise3(x * q + seed, y * q, z * q * 1.15) - 0.5, b = Math.abs(noise3(x * q * 2.3, y * q * 2.3 + seed, z * q * 2.6) - 0.5), c = noise3(x * q * 5.1, y * q * 5.1, z * q * 5.6 + seed) - 0.5; const t = z * 0.95 + x * 0.16 + y * 0.1 + (noise3(x * 0.3, y * 0.3, z * 0.3 + seed) - 0.5) * 3.6; return rough * (a * 1.25 - (0.25 - b) * 0.75 + c * 0.34) + strata * (Math.abs((t - Math.floor(t)) - 0.5) - 0.25) * 2 * clamp(noise3(x * 0.5 + 9, y * 0.5, z * 0.5) * 2.4 - 0.7, 0, 1) + (block ? course(x, y, z) : 0); };
  const n = [0, 1, 2].map((e) => Math.ceil((hi[e] - lo[e]) / cell) + 3), o = lo.map((v) => v - cell), [nx, ny, nz] = n, B = 4, g = new Float32Array(nx * ny * nz).fill(9), at = (i, j, k) => i + nx * (j + ny * k), reach = cell * B * 0.87;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const x = o[0] + (i0 + 1.5) * cell, y = o[1] + (j0 + 1.5) * cell, z = o[2] + (k0 + 1.5) * cell, L = S.filter((s) => Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) < s.R + reach + blend + rough + 0.4); if (!L.length) continue;
    const mid = worn.length ? carve(x, y, z, shape(x, y, z, L)) : shape(x, y, z, L), far = Math.abs(mid) > reach * 1.7 + rough + strata + blend + (block ? block[3] * 0.5 : 0);
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) { if (far) { g[at(i, j, k)] = mid; continue; } const X = o[0] + i * cell, Y = o[1] + j * cell, Z = o[2] + k * cell; const d = shape(X, Y, Z, L) - skin(X, Y, Z); g[at(i, j, k)] = worn.length ? carve(X, Y, Z, d) : d; }
  }
  const id = new Int32Array(g.length).fill(-1), pos = [], nor = [], idx = [], YS = nx, ZS = nx * ny, G = (q) => g[q];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = at(i, j, k), c8 = [G(q), G(q + 1), G(q + YS), G(q + YS + 1), G(q + ZS), G(q + ZS + 1), G(q + ZS + YS), G(q + ZS + YS + 1)], s0 = c8[0] < 0; if (c8.every((v) => (v < 0) === s0)) continue;
    let c = 0, x = 0, y = 0, z = 0; for (const [a, b] of EDGE) { const pa = c8[a], pb = c8[b]; if ((pa < 0) === (pb < 0)) continue; const t = pa / (pa - pb); c++; x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; }
    id[q] = pos.length / 3; pos.push(o[0] + (i + x / c) * cell, o[1] + (j + y / c) * cell, o[2] + (k + z / c) * cell);
    const nX = c8[1] + c8[3] + c8[5] + c8[7] - c8[0] - c8[2] - c8[4] - c8[6], nY = c8[2] + c8[3] + c8[6] + c8[7] - c8[0] - c8[1] - c8[4] - c8[5], nZ = c8[4] + c8[5] + c8[6] + c8[7] - c8[0] - c8[1] - c8[2] - c8[3], l = Math.hypot(nX, nY, nZ) || 1; nor.push(nX / l, nY / l, nZ / l);
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = at(i, j, k), s = g[q] < 0; if (s !== g[q + 1] < 0) quad(id[q - YS - ZS], id[q - ZS], id[q], id[q - YS], s); if (s !== g[q + YS] < 0) quad(id[q - 1 - ZS], id[q - 1], id[q], id[q - ZS], s); if (s !== g[q + ZS] < 0) quad(id[q - 1 - YS], id[q - YS], id[q], id[q - 1], s); }
  const dist = (x, y, z) => { const u = (x - o[0]) / cell, v = (y - o[1]) / cell, w = (z - o[2]) / cell, i = Math.floor(u), j = Math.floor(v), k = Math.floor(w); if (i < 0 || j < 0 || k < 0 || i > nx - 2 || j > ny - 2 || k > nz - 2) return 9; const a = u - i, b = v - j, q = at(i, j, k), m = (e) => lerp(lerp(g[e], g[e + 1], a), lerp(g[e + YS], g[e + YS + 1], a), b); return lerp(m(q), m(q + ZS), w - k); };
  return { pos, nor, idx, dist };
}
const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

// ---- materials (one set for every kit that shares it) --------------------------------------------------------------------
export const MATTER = { plain: 0, plaster: 1, thatch: 2, timber: 3, cloth: 4, clay: 5, earth: 6, leaf: 7 };
const SKY = { day: 1, overcast: 0.8, golden: 0.86, sunset: 0.55, dusk: 0.24, night: 0.12, aurora: 0.14 };
const SHAFT = { day: 0.5, overcast: 0.12, golden: 1, sunset: 0.55, dusk: 0, night: 0.0, aurora: 0 };

/** Rooms that see little of the sky: [{ min, max, k, sun }] in world space scale the sky light and the sun on whatever stands inside. */
function dimPatch(sh, boxes) {
  if (!sh.vertexShader.includes('varying vec3 vKP;')) worldPos(sh);
  const v = (p) => `vec3(${p.map((n) => Number(n).toFixed(2)).join(', ')})`, body = boxes.map((b) => `{ vec3 a = smoothstep(${v(b.min)}, ${v(b.min)} + 0.25, p) * smoothstep(${v(b.max)}, ${v(b.max)} - 0.25, p); float w = a.x * a.y * a.z; k = mix(k, vec2(${b.k.toFixed(3)}, ${(b.sun ?? 0).toFixed(3)}), w); }`).join('\n');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvec2 kDim(vec3 p) { vec2 k = vec2(1.0);\n${body}\nreturn k; }`)
    .replace('#include <lights_fragment_begin>', `vec2 kDm = kDim(vKP);\n${THREE.ShaderChunk.lights_fragment_begin.replaceAll('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= kDm.y;')}`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= kDm.x; reflectedLight.indirectSpecular *= kDm.x;');
}

export function createBrajMaterials(shared = null, { dim = null } = {}) {
  const u = { uT: { value: 0 }, uAir: { value: 1 }, uAirCol: { value: new THREE.Color('#ffffff') }, uShaft: { value: 0.5 }, uRainK: shared?.uRain || { value: 0 }, ...createWaveUniforms(shared) }, own = [];
  const keep = (m) => { own.push(m); return m; }, marble = getHeritageMarbleTex(), sand = getHeritageSandstoneTex();
  const stone = (pbr, k, env) => chainCompile(keep(new THREE.MeshStandardMaterial({ vertexColors: true, map: pbr?.map || null, normalMap: pbr?.normalMap || null, roughnessMap: pbr?.roughnessMap || null, normalScale: new THREE.Vector2(k, k), roughness: pbr ? 1 : 0.6, metalness: 0, envMapIntensity: env })), 'braj-stone1', (sh) => {
    sh.uniforms.uRainK = u.uRainK;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRainK;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nfloat kMetal = 0.0;\n#ifdef USE_ROUGHNESSMAP\nkMetal = step(${(UV_METAL / 2).toFixed(1)}, vRoughnessMapUv.x);\n#endif\nroughnessFactor = mix(roughnessFactor * (1.0 - 0.46 * clamp(uRainK, 0.0, 1.0)), 0.16 + roughnessFactor * 0.34, kMetal);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, kMetal);');
  });
  const mats = { u, marble: stone(marble, 0.26, 0.88), sandstone: stone(sand, 0.44, 0.82) };
  // plaster, thatch, timber, clay and the rest in one draw: a vertex attribute says what each triangle is made of
  mats.matter = chainCompile(keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 })), 'braj-matter1', (sh) => {
    worldPos(sh, 'attribute float aKind;\nvarying float vKind;', 'vKind = aKind;'); sh.uniforms.uRainK = u.uRainK;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKind;\nuniform float uRainK;\nfloat kH1, kR;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float k = floor(vKind + 0.5), d = length(vViewPosition), near = 1.0 - smoothstep(9.0, 32.0, d); kH1 = 0.0; kR = 0.86;
  vec3 p = vKP, n = normalize(vKN), side = normalize(vec3(-n.z, 0.0, n.x) + vec3(1e-4, 0.0, 0.0)), down = normalize(cross(n, side));
  if (k > 0.5 && k < 1.5) {                       // lime and mud plaster: hand-smoothed swells, straw flecks, damp and dust low down
    float a = kF(p * 1.1), b = kN(p * 9.0), c = kN(p * vec3(70.0, 30.0, 70.0)); kH1 = (a * 0.05 + b * 0.007 + c * 0.0016 * near);
    diffuseColor.rgb *= 0.86 + 0.24 * a + 0.09 * (b - 0.5) - 0.1 * near * smoothstep(0.72, 0.9, c); kR = 0.93;
  } else if (k > 1.5 && k < 2.5) {                // thatch: combed straw running down the slope, layer upon layer
    float s = dot(p, side), t = dot(p, down), w = kN(vec3(s * 62.0, t * 3.2, 1.7)), v = kN(vec3(s * 17.0, t * 1.4, 5.1)), lay = fract(t * 2.1 + v * 0.5);
    kH1 = (w * 0.012 * near + v * 0.02 + lay * 0.03); diffuseColor.rgb *= (0.62 + 0.5 * mix(0.5, w, near) + 0.24 * v) * (0.76 + 0.3 * lay); kR = 0.96;
  } else if (k > 2.5 && k < 3.5) {                // timber: grain along the longer way of each member
    vec3 q = abs(n.y) > 0.7 ? p.xzy : p; float g = kN(vec3(dot(q, side) * 40.0, q.y * 2.4, dot(q, down) * 1.6)), r = kN(vec3(q.x * 5.0, q.y * 0.7, q.z * 5.0));
    kH1 = g * 0.004 * near; diffuseColor.rgb *= 0.72 + 0.36 * mix(0.5, g, near) + 0.2 * r; kR = 0.72;
  } else if (k > 3.5 && k < 4.5) { float w = sin(dot(p, side) * 620.0) * sin(dot(p, down) * 620.0) * (1.0 - smoothstep(1.5, 5.0, d)); diffuseColor.rgb *= 0.95 + 0.07 * w; kR = 0.8; }
  else if (k > 4.5 && k < 5.5) { float r = kN(vec3(p.y * 130.0, 1.0, 2.0)), a = kN(p * 6.0); kH1 = r * 0.0012 * near; diffuseColor.rgb *= 0.86 + 0.2 * a + 0.08 * (r - 0.5) * near; kR = 0.68; }
  else if (k > 5.5 && k < 6.5) { float a = kF(p * 0.8), b = kN(p * 14.0), c = kN(p * 46.0); kH1 = a * 0.05 + b * 0.012 * near + c * 0.004 * near; diffuseColor.rgb *= 0.74 + 0.36 * a + 0.22 * (b - 0.5) + 0.2 * (c - 0.5) * near; kR = 0.97; }
  else if (k > 6.5) { diffuseColor.rgb *= 0.86 + 0.28 * kN(p * 5.0); kR = 0.62; }
  float wet = clamp(uRainK, 0.0, 1.0) * smoothstep(-0.2, 0.8, n.y); diffuseColor.rgb *= 1.0 - 0.28 * wet; kR *= 1.0 - 0.4 * wet;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = kR;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (kH1 > 0.0) normal = kBump(normal, -vViewPosition, kH1, 1.0);');
  });
  mats.garden = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 })); if (shared) patchBotanicalCard(mats.garden, shared, { translucency: 0.24, swayAmp: 0.055 });
  mats.leaf = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, side: THREE.DoubleSide })); if (shared) patchBotanicalCard(mats.leaf, shared, { translucency: 0.4, swayAmp: 0.06 });
  // lotus leaves and flowers ride the live waves; close by, the leaves carry beads of water
  chainCompile(mats.leaf, 'braj-float4', (sh) => { for (const k of ['uWvTex', 'uWvWin', 'uWvOn']) sh.uniforms[k] = u[k]; const D = `${WAVE_GLSL}\nvarying vec4 vFw;`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${D}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 fw = (modelMatrix * vec4(transformed, 1.0)).xyz; vec4 wv = wvAt(vec3(fw.x, uWvWin.w, fw.z)) * step(uWvWin.w - 0.1, fw.y) * step(fw.y, uWvWin.w + 0.75); transformed.y += clamp(wv.z * 0.2, -0.06, 0.06); vNormal = normalize(normalMatrix * (objectNormal + vec3(-wv.x, 0.0, -wv.y) * 0.8)); vFw = vec4(fw, uWvOn * step(abs(fw.y - uWvWin.w - 0.03), 0.075) * step(0.6, objectNormal.y)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vFw; float bH(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nfloat bead = 0.0; { float bd = length(vViewPosition); if (vFw.w > 0.5 && bd < 7.0) { vec2 g = vFw.xz * 26.0, i = floor(g), o = fract(g) - 0.5 - 0.5 * (vec2(bH(i + 3.0), bH(i + 7.0)) - 0.5); float r = 0.1 + 0.22 * bH(i + 11.0), q = length(o) / r; bead = step(0.72, bH(i)) * (1.0 - smoothstep(0.86, 1.0, q)) * smoothstep(7.0, 4.0, bd); vec3 bn = normalize((viewMatrix * vec4(o.x / r, sqrt(max(0.05, 1.0 - q * q)), o.y / r, 0.0)).xyz); normal = normalize(mix(normal, bn, bead * 0.6)); } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.66, step(0.5, vFw.w));')
      .replace('#include <lights_physical_fragment>', 'roughnessFactor = mix(roughnessFactor, 0.12, bead); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25 + 0.05, bead);\n#include <lights_physical_fragment>'); });
  // cliffs: broken quartzite laid on from three sides, moss where it can lie, and dark stone with a film of water running down it beside the falls (aWet)
  mats.rock = chainCompile(keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 })), 'braj-rock7', (sh) => {
    worldPos(sh, 'attribute float aWet;\nvarying float vWet;', 'vWet = aWet;'); Object.assign(sh.uniforms, { uRainK: u.uRainK, uT: u.uT, uStone: { value: stoneTexture() }, uWater: { value: waterTexture() } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWet;\nuniform float uRainK, uT;\nuniform sampler2D uStone, uWater;\nfloat rM, rW, rV;\nvec3 rN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 p = vKP, n = normalize(vKN); float d = length(vViewPosition);
  // the beds dip a little, as the hill's do
  vec3 q = vec3(p.x, p.y + p.x * 0.11 - p.z * 0.07, p.z), w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
  vec4 X = texture2D(uStone, q.zy * 0.34 + 0.13), Y = texture2D(uStone, q.xz * 0.34 + 0.57), Z = texture2D(uStone, q.xy * 0.34), X2 = texture2D(uStone, q.zy * 1.37 + 0.3), Y2 = texture2D(uStone, q.xz * 1.37), Z2 = texture2D(uStone, q.xy * 1.37 + 0.7);
  float big = kF(p * 0.3), mid = kF(p * 1.5 + 9.0), hollow = dot(w, vec3(X.b, Y.b, Z.b)), hollow2 = dot(w, vec3(X2.b, Y2.b, Z2.b)), tone = dot(w, vec3(X.a, Y.a, Z.a)), tone2 = dot(w, vec3(X2.a, Y2.a, Z2.a)), grain = 1.0 - smoothstep(10.0, 46.0, d);
  vec3 lean = w.x * vec3(0.0, X.y - 0.5, X.x - 0.5) + w.y * vec3(Y.x - 0.5, 0.0, Y.y - 0.5) + w.z * vec3(Z.x - 0.5, Z.y - 0.5, 0.0), lean2 = w.x * vec3(0.0, X2.y - 0.5, X2.x - 0.5) + w.y * vec3(Y2.x - 0.5, 0.0, Y2.y - 0.5) + w.z * vec3(Z2.x - 0.5, Z2.y - 0.5, 0.0);
  diffuseColor.rgb *= mix(vec3(0.8, 0.8, 0.84), vec3(1.2, 1.1, 0.95), clamp(big * 0.7 + mid * 0.3 + (tone - 0.5) * 0.9, 0.0, 1.0)) * (0.86 + 0.5 * (tone - 0.5) + 0.34 * (tone2 - 0.5) * grain + 0.14);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.84, 0.66), 0.55 * smoothstep(0.52, 0.72, kN(p * 0.7 + 40.0) + (tone - 0.5) * 0.3));      // iron in the stone
  rV = mix(1.0, smoothstep(0.08, 0.52, hollow), 0.62) * mix(1.0, smoothstep(0.05, 0.55, hollow2), 0.4 * grain); diffuseColor.rgb *= rV * (0.9 + 0.35 * smoothstep(0.5, 0.95, hollow));
  float lich = smoothstep(0.6, 0.74, kN(p * 3.1 + 5.0) + (tone2 - 0.5) * 0.2) * smoothstep(-0.2, 0.5, n.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.48, 0.38), lich * 0.3 * (1.0 - vWet));
  // moss lies on the treads, creeps along the open joints, hangs in green stains below the ledges, and keeps to the edge of the water
  float edge = vWet * (1.0 - smoothstep(0.62, 0.95, vWet)); rM = smoothstep(0.3, 0.7, n.y + (mid - 0.5) * 1.1 + edge * 0.7 + (0.5 - hollow) * 0.8) * smoothstep(0.2, 0.46, big + edge * 0.35 + 0.08);
  rM = max(rM, 0.85 * smoothstep(0.5, 0.72, kN(vec3(p.x * 0.9, p.y * 0.16, p.z * 0.9) + 13.0) * 0.75 + (0.5 - hollow) * 0.7 + n.y * 0.12 + edge * 0.25) * smoothstep(0.36, 0.58, big + 0.06 + edge * 0.2)); rM *= 1.0 - smoothstep(0.8, 1.0, vWet);
  // it grows in cushions, each with its lit crown and dark seams, and finer sprigs on those
  vec2 mu = p.xz + p.y * vec2(0.37, 0.29); float cush = texture2D(uWater, mu * 0.83).a, sprig = texture2D(uWater, mu * 3.1 + 0.4).a, close = 1.0 - smoothstep(5.0, 24.0, d), crown = clamp(0.12 + cush * 0.6 + (sprig - 0.3) * 0.34 * close, 0.0, 1.0);
  vec3 moss = mix(vec3(0.034, 0.082, 0.016), mix(vec3(0.115, 0.2, 0.036), vec3(0.19, 0.235, 0.05), kN(p * 1.3 + 3.0)), clamp(kF(p * 5.0) * 0.5 + crown * 0.62, 0.0, 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, moss * (0.7 + 0.6 * hollow2), rM * 0.94);
  if (close > 0.0) { float e = 0.02; vec2 gm = vec2(texture2D(uWater, (mu + vec2(e, 0.0)) * 0.83).a - cush, texture2D(uWater, (mu + vec2(0.0, e)) * 0.83).a - cush) * 1.6 + vec2(texture2D(uWater, (mu + vec2(e * 0.4, 0.0)) * 3.1 + 0.4).a - sprig, texture2D(uWater, (mu + vec2(0.0, e * 0.4)) * 3.1 + 0.4).a - sprig) * 0.8; lean2 = mix(lean2, vec3(-gm.x, 0.0, -gm.y) * close * 0.7, rM); }
  rW = clamp(max(vWet * smoothstep(0.06, 0.42, vWet + (mid - 0.5) * 0.4), uRainK * 0.7), 0.0, 1.0) * (1.0 - rM * 0.55); diffuseColor.rgb *= 1.0 - 0.56 * rW;
  // a film of water runs down the wet face in threads, quicker where it is steep
  float run = 0.0; if (rW > 0.12) { float side = w.x > w.z ? p.z : p.x; run = texture2D(uWater, vec2(side * 0.7 + lean.y * 0.12, -p.y * 0.34 - uT * (0.3 + 0.5 * (1.0 - n.y)))).g * smoothstep(0.35, 0.95, vWet); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.63, 0.66), run * 0.2); lean2 *= 1.0 - 0.7 * rW * smoothstep(0.4, 0.9, vWet); lean2.xz += (run - 0.2) * 0.12 * rW; }
  rN = normalize(n + lean * 1.9 * (1.0 - 0.62 * rM) + lean2 * 1.15 * grain * (1.0 - 0.35 * rW));
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.86, 0.97, rM), 0.27, rW);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(rN, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= mix(0.55, 1.0, rV);');
  });
  // falling water: strands of the simulation, each lit as the torn, scattering thing it is (or as glass, where it is still whole)
  mats.fall = chainCompile(keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0, transparent: true, depthWrite: false })), 'braj-fall13', (sh) => {
    worldPos(sh, STRAND_VERT.decl); Object.assign(sh.uniforms, { uT: u.uT, uWater: { value: waterTexture() }, uSunDir: u.uSunDir });
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', STRAND_VERT.normal).replace('#include <begin_vertex>', STRAND_VERT.begin);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFall;\nvarying vec3 vRun;\nuniform float uT;\nuniform sampler2D uWater;\nuniform vec3 uSunDir;\nfloat fA, fH, fW;')
      .replace('#include <color_fragment>', `#include <color_fragment>${STRAND_FRAG}\nif (fA < 0.006) discard;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.07, 0.75, fW);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = kBump(normal, -vViewPosition, fH, 0.8);')
      // light enters foam and comes out all round, from behind most of all
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ float back = pow(max(dot(normalize(vKP - cameraPosition), uSunDir), 0.0), 3.0); reflectedLight.directDiffuse = reflectedLight.directDiffuse * 0.72 + diffuseColor.rgb * directLight.color * fW * (0.05 + 0.2 * back); }
#endif`)
      .replace('#include <opaque_fragment>', 'diffuseColor.a = clamp(max(diffuseColor.a, min(dot(totalSpecular, vec3(0.3)), 0.8) * smoothstep(0.0, 0.35, 1.0 - vFall.x * vFall.x) * (1.0 - fW)), 0.0, 1.0);\n#include <opaque_fragment>');
  });
  // pools: the bed (steps, slabs, pebbles, weed) and gliding fish seen through moving water, the banks and trees mirrored in it,
  // caustics where the waves focus the sun; wind ripples plus the live waves of ./vrindavan-water.js. aFlow.w: 0 clear falls pool, 1 village pond
  mats.pool = chainCompile(keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.05, metalness: 0, envMapIntensity: 1.15 })), 'braj-pool14', (sh) => {
    worldPos(sh, 'attribute vec4 aPool;\nattribute vec4 aFlow;\nvarying vec4 vPool;\nvarying vec4 vFlow;', 'vPool = aPool; vFlow = aFlow;'); sh.uniforms.uT = u.uT; sh.uniforms.uRainK = u.uRainK; sh.uniforms.uWater = { value: waterTexture() }; for (const k of ['uWvTex', 'uWvWin', 'uWvOn', 'uFish', 'uFishB', 'uFishN', 'uSunDir', 'uSunCol']) sh.uniforms[k] = u[k];
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vPool; varying vec4 vFlow; uniform float uT, uRainK; uniform sampler2D uWater; uniform vec3 uSunDir; vec2 wG; float wF, wK; vec2 wS; vec3 wV;
uniform vec3 uSunCol;
${WAVE_GLSL}
${GLITTER_GLSL}
${FISH_GLSL}
float kN(vec3 x);
float kC(vec2 p){ vec2 w = vec2(kN(vec3(p * 0.9, uT * 0.22)), kN(vec3(p * 0.9 + 17.0, uT * 0.19))) * 1.5; float a = 1.0 - abs(kN(vec3(p * 1.35 + w, uT * 0.34)) * 2.0 - 1.0), b = 1.0 - abs(kN(vec3(mat2(0.8, -0.6, 0.6, 0.8) * p * 1.9 - w, uT * 0.41 + 5.0)) * 2.0 - 1.0); return pow(a, 7.0) * 0.8 + pow(b, 8.0) * 0.6; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 p = vKP.xz - vFlow.xy * uT; float depth = vPool.x, shore = vPool.y, r = length(vPool.zw), k = vFlow.z, pond = step(0.5, vFlow.w), dist = length(cameraPosition - vKP); vec2 rd = vPool.zw / max(r, 0.05); wK = pond;
  vec4 wv = wvAt(vKP); vec2 e2 = (vKP.xz - uWvWin.xy) * uWvWin.z; e2 = min(e2, 1.0 - e2); float near = uWvOn * step(0.03, min(e2.x, e2.y)) * step(abs(vKP.y - uWvWin.w), 0.3);
  // which way the bank lies (from the shore distance carried by the mesh)
  { vec2 dx = dFdx(vKP.xz), dy = dFdy(vKP.xz); float a = dFdx(shore), b = dFdy(shore), det = dx.x * dy.y - dx.y * dy.x; wS = abs(det) > 1e-12 ? vec2(a * dy.y - b * dx.y, b * dx.x - a * dy.x) / det : vec2(0.0); wS /= max(length(wS), 1e-3); }
  float calm = mix(1.0, 0.62, pond), fine = 1.0 - smoothstep(7.0, 26.0, dist);
  float w1 = sin(dot(p, vec2(2.1, 1.3)) - uT * 1.7 + 2.0 * kN(vec3(p * 0.6, uT * 0.15))), w2 = sin(dot(p, vec2(-3.4, 4.6)) + uT * 2.1), n1 = kN(vec3(p * 2.3, uT * 0.55)) - 0.5, n2 = kN(vec3(p * 6.5 + 7.0, uT * 0.9)) - 0.5, n3 = kN(vec3(p * 2.3 + 31.0, uT * 0.5)) - 0.5, n4 = kN(vec3(p * 6.5 + 47.0, uT * 0.8)) - 0.5, n5 = kN(vec3(p.x * 17.0, p.y * 13.0, uT * 1.7)) - 0.5;
  float puff = smoothstep(0.3, 0.75, kN(vec3(p * 0.16 - uT * 0.05, uT * 0.03)));
  float ring = sin(r * 9.0 - uT * 7.0) * exp(-r * (0.42 + 0.7 * max(0.0, 1.0 - k))) * k * smoothstep(0.1, 0.8, r) * (1.0 - 0.8 * near);
  wG = (vec2(2.1, 1.3) * w1 * 0.006 + vec2(-3.4, 4.6) * w2 * 0.0025 + vec2(n1 + 0.5 * n2, n3 + 0.5 * n4) * 0.062 * (0.45 + 0.9 * puff) + vec2(n5, -n5) * 0.03 * puff * fine) * calm + rd * ring * 0.17 + wv.xy * 1.7 + (vec2(kN(vec3(p * 9.0, uT * 4.0)), kN(vec3(p * 9.0 + 5.0, uT * 4.0))) - 0.5) * 0.16 * uRainK * (1.0 - 0.6 * near);
  vec3 V = normalize(cameraPosition - vKP); wV = V; vec2 perM = (V.xz / max(sqrt(1.77 - 1.0 + V.y * V.y), 0.45)) * -1.0 + wG * 0.95; float bShore = shore + dot(perM, wS) * depth, stepI = floor(max(bShore, 0.0) / 0.36 + 0.2), onStep = pond * (1.0 - step(2.0, stepI)) * step(0.02, shore);
  // the bed: dressed stone where the steps run on under water, then pebbles, silt and weed
  float dB = mix(depth, min(depth, 0.17 + 0.16 * stepI), onStep); vec2 b = vKP.xz + perM * dB;
  vec2 cell = b * 3.4, ic = floor(cell), fc = fract(cell); float md = 9.0, hs = 0.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); float h = kH(vec3(ic + g, 3.0)); vec2 c = g + 0.5 + 0.38 * (vec2(h, kH(vec3(ic + g, 8.0))) - 0.5) - fc; float dd = dot(c, c); if (dd < md) { md = dd; hs = h; } }
  float big = kN(vec3(b * 0.7, 1.0)), grit = kN(vec3(b * 21.0, 2.0)); vec3 bed = mix(vec3(0.07, 0.085, 0.065), mix(vec3(0.27, 0.25, 0.18), vec3(0.15, 0.2, 0.17), hs), smoothstep(0.42, 0.1, md)) * (0.75 + 0.5 * big);
  vec3 silt = mix(vec3(0.15, 0.13, 0.085), vec3(0.085, 0.11, 0.05), smoothstep(0.35, 0.7, big * 0.7 + 0.3 * grit)) * (0.82 + 0.36 * grit), slab = vec3(0.42, 0.33, 0.21) * (0.78 + 0.3 * kN(vec3(b * 2.2, 5.0)) + 0.14 * grit); slab = mix(slab, vec3(0.12, 0.17, 0.06), 0.25 + 0.5 * smoothstep(0.4, 0.75, kN(vec3(b * 1.7, 9.0))));
  slab *= mix(1.0, 0.4, smoothstep(0.9, 1.0, fract(max(bShore, 0.0) / 0.36 + 0.2))); bed = mix(mix(bed, mix(silt, bed, 0.3 * smoothstep(0.5, 0.8, big)), pond), slab, onStep);
  // caustics: the standing net, and the live waves' own crests focusing on the bed beneath them
  vec2 sunO = uSunDir.xz / max(sqrt(0.77 + uSunDir.y * uSunDir.y), 0.6); vec4 wb = wvAt(vec3(b.x + sunO.x * dB, vKP.y, b.y + sunO.y * dB)); float day = smoothstep(0.02, 0.35, uSunDir.y);
  float ca = clamp(kC(b * 1.5) + clamp(wb.z * 13.0, -0.45, 1.6) * smoothstep(0.02, 0.4, dB), 0.0, 1.8) * exp(-dB * 0.55) * day; bed *= mix(0.72, 0.62, pond) + mix(1.9, 1.35, pond) * ca;
  vec4 fi = vec4(0.0); if (near > 0.5 && uFishN > 0) { float sh; fi = wFish(vKP.xz, perM, depth, -sunO, sh); bed *= 1.0 - sh; }
  float tr = 1.0 / max(sqrt(0.77 + V.y * V.y) / 1.33, 0.35); vec3 ab = mix(vec3(1.35, 0.62, 0.8), vec3(1.5, 0.78, 1.5), pond); vec3 T = exp(-ab * dB * (0.6 + 0.4 * tr)), deep = mix(mix(vec3(0.032, 0.085, 0.066), vec3(0.014, 0.05, 0.046), smoothstep(0.6, 2.2, depth)), vec3(0.03, 0.075, 0.042), pond);
  diffuseColor.rgb = bed * T + deep * (1.0 - T.r) * mix(1.1, 0.95, pond);
  { vec3 Tf = exp(-ab * 0.34 * (0.6 + 0.4 * tr)); diffuseColor.rgb = mix(diffuseColor.rgb, fi.rgb * (0.6 + 0.6 * ca + 0.25 * day) * Tf + deep * (1.0 - Tf.r), fi.a); }   // a fish swims nearer the surface than the bed: less water over it
  // where water comes down it drives air under: the pool turns milky there, boils white, and sends rafts of bubbles outwards that thin to lace and go
  float f1 = kN(vec3(p * 5.0 - rd * uT * 0.8, uT * 0.7)), reach = 0.2 + 2.3 * k * k, near2 = smoothstep(reach * 1.25, 0.0, r), ph = fract(uT * 0.22), ph2 = fract(uT * 0.22 + 0.5); vec2 go = rd * (0.5 + 0.9 * k);
  float ra = texture2D(uWater, (p - go * ph) * 0.42).a, rb = texture2D(uWater, (p - go * ph2) * 0.42 + 0.37).a, raft = mix(ra, rb, abs(ph * 2.0 - 1.0)), fine2 = texture2D(uWater, (p - go * ph) * 1.7).a, boil = texture2D(uWater, p * 0.9 + vec2(uT * 0.21, -uT * 0.17)).b;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.52, 0.47) * (0.6 + 0.6 * boil), near2 * near2 * 0.6 * step(0.01, k));
  float heart = smoothstep(reach * 0.55, 0.0, r + (boil - 0.5) * reach * 0.5) * step(0.01, k); wF = clamp(max(heart * (0.55 + 0.6 * fine2 + 0.3 * boil), smoothstep(1.02 - 0.8 * near2, 1.3 - 0.8 * near2, raft * 0.8 + fine2 * 0.35 + 0.25 * (f1 - 0.5)) * near2 * 1.4)
    + smoothstep(0.1 + 0.05 * f1, 0.0, shore + wv.z * 0.15) * 0.3 * smoothstep(0.35, 0.7, f1 * 0.6 + boil * 0.4) + wv.w * smoothstep(0.22, 0.6, raft * 0.6 + fine2 * 0.4 + wv.w * 0.35), 0.0, 1.0);
  wF *= mix(0.42, 1.0, smoothstep(0.2, 0.62, max(k, max(wv.w, 1.0 - near2 * step(0.01, k)))));      // a thread of water makes a wreath of bubbles, not a boil
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.96, 0.97), wF * 0.9);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.05, 0.7, wF);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(normalize(vec3(-wG.x, 1.0, -wG.y)), 0.0)).xyz) * (gl_FrontFacing ? 1.0 : -1.0);')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( STANDARD )
{ // what stands round the water is mirrored in it: the near bank's own steps, then the dark crowns of the trees, then the sky
  vec3 rN = normalize(vec3(-wG.x, 1.0, -wG.y)), R = reflect(-wV, rN); float ry = max(R.y, 0.0), rh = max(length(R.xz), 1e-3); vec2 rd2 = R.xz / rh;
  float az = atan(R.z, R.x), gap = smoothstep(0.36, 0.56, kN(vec3(az * 2.6, vKP.x * 0.03, vKP.z * 0.03))), crown = mix(0.05, 0.17 + 0.16 * kN(vec3(az * 6.0, vKP.x * 0.04, vKP.z * 0.04)), gap) + 0.05 * kN(vec3(az * 24.0, ry * 16.0, 3.0)), tree = smoothstep(crown + 0.04, crown - 0.04, ry) * mix(0.8, 0.92, wK);
  float to = -dot(rd2, wS), t = vPool.y / max(to, 0.12), up = t * ry / rh, bank = smoothstep(0.1, 0.3, to) * smoothstep(0.62, 0.52, up) * wK, tread = 0.72 + 0.4 * step(0.42, fract(up / 0.19)); vec3 sunE = vec3(0.0);
  #if NUM_DIR_LIGHTS > 0
  sunE = directionalLights[0].color;
  #endif
  vec3 leafy = vec3(0.045, 0.075, 0.022) * (0.6 + 0.8 * kN(vec3(az * 40.0, ry * 50.0, 1.0))); float face = max(dot(uSunDir.xz, -rd2), 0.0);
  radiance = mix(radiance, (iblIrradiance * 0.32 + sunE * (0.1 + 0.55 * face)) * leafy, tree); radiance = mix(radiance, (iblIrradiance * 0.32 + sunE * 0.318 * (face * 0.9 + 0.35 * uSunDir.y * step(tread, 0.8))) * vec3(0.46, 0.36, 0.23) * tread, bank * 0.9);
  // sparkles where a ripple happens to mirror the sun (only where the sun itself reaches: read back from the lit colour)
  float wd = length(vViewPosition), lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.0)) / max(dot(diffuseColor.rgb * uSunCol, vec3(1.0)) * 0.35 * max(uSunDir.y, 0.05), 1e-4), 0.0, 1.0);
  if (uSunDir.y > 0.0 && wd < 60.0) reflectedLight.directSpecular += uSunCol * wvGlint(vKP.xz, wV, uSunDir, wG * 0.8, 0.055 + 0.05 * wK, uT, wd, wd * 0.0011 / max(wV.y, 0.1)) * lit * (1.0 - uRainK) * (1.0 - wF) * mix(7.0, 3.0, smoothstep(0.1, 0.45, uSunDir.y));
}
#endif`);
  });
  // drops in flight and drifting mist, in one cloud of points
  mats.air = keep(new THREE.ShaderMaterial({ uniforms: { uT: u.uT, uAir: u.uAir, uAirCol: u.uAirCol, uPx: { value: 900 }, uSeen: { value: 1 }, uBow: { value: 0 }, uSunDir: u.uSunDir, uWater: { value: waterTexture() } }, transparent: true, depthWrite: false, vertexShader: AIR_VERT, fragmentShader: AIR_FRAG }));
  mats.shaft = keep(new THREE.ShaderMaterial({ uniforms: { uT: u.uT, uShaft: u.uShaft, uAirCol: u.uAirCol }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'attribute vec2 aS; attribute vec4 aAx; varying vec2 vS; varying vec3 vP; varying float vD; void main(){ vS = aS; vec3 a = normalize(aAx.xyz), v = normalize(cameraPosition - position), s = normalize(cross(a, v) + vec3(1e-4)); vP = position + s * aAx.w; vec4 mv = modelViewMatrix * vec4(vP, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }', fragmentShader: /* glsl */`
uniform float uT, uShaft; uniform vec3 uAirCol; varying vec2 vS; varying vec3 vP; varying float vD; ${GLSL_NOISE}
void main(){ float e = pow(max(0.0, 1.0 - abs(vS.x * 2.0 - 1.0)), 1.3), l = smoothstep(0.0, 0.3, vS.y) * smoothstep(1.0, 0.45, vS.y), n = 0.55 + 0.7 * kN(vec3(vP.x * 1.1, vP.y * 0.25 - uT * 0.05, vP.z * 1.1 + uT * 0.04)); float a = e * l * n * uShaft * 0.11 * smoothstep(1.0, 6.0, vD); if (a < 0.002) discard; gl_FragColor = vec4(uAirCol * vec3(1.0, 0.86, 0.58) * a, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));
  mats.glow = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
  mats.flame = keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  mats.flame.onBeforeCompile = (sh) => { sh.uniforms.uTime = u.uT; sh.vertexShader = `uniform float uTime;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{ float ph = instanceMatrix[3][0] * 7.31 + instanceMatrix[3][2] * 5.17, fl = sin(uTime * 11.0 + ph) * 0.55 + sin(uTime * 17.3 + ph * 1.7) * 0.45, up = step(0.01, transformed.y); transformed.x += up * fl * transformed.y * 0.14; transformed.y *= 1.0 + up * 0.2 * fl; }
#endif`); };
  mats.flame.customProgramCacheKey = () => 'braj-flame';
  if (dim?.length) for (const k of ['marble', 'sandstone', 'matter']) chainCompile(mats[k], `braj-dim-${dim.length}`, (sh) => dimPatch(sh, dim));
  const air = { day: '#ffffff', overcast: '#dfe6ea', golden: '#ffe0b4', sunset: '#ffbf9a', dusk: '#9fb0dc', night: '#9db4e6', aurora: '#9fd8cf' };
  mats.setGrade = (grade, rain = 0, lit = LIT[grade] ?? 0) => { u.uAir.value = SKY[grade] ?? 1; u.uAirCol.value.set(air[grade] || '#ffffff'); u.uShaft.value = (SHAFT[grade] ?? 0.5) * (1 - 0.9 * Math.min(1, rain)); mats.glow.color.setScalar(0.8 + 1.15 * lit); mats.flame.color.setScalar(0.45 + 0.6 * lit); };
  mats.dispose = () => { for (const m of own) m.dispose(); };
  return mats;
}

// A mesher whose triangles know what they are made of (see MATTER): `R.kind = 'thatch'` applies to what follows.
class Matter extends Mesher {
  constructor(f, jit) { super(f, jit); this.kinds = []; this._k = 0; }
  set kind(v) { this._pad(); this._k = MATTER[v] ?? 0; }
  get kind() { return this._k; }
  _pad() { while (this.kinds.length < this.n) this.kinds.push(this._k); }
  build() { this._pad(); const g = super.build(); g.setAttribute('aKind', new THREE.BufferAttribute(new Uint8Array(this.kinds), 1)); return g; }
}

const unit2 = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

/** A track as water shows it: it bends round what it strikes, it does not break at an angle, and stays on the outside of the stone. */
function bend(p, dist) {
  let q = p.map((v) => v.slice()); for (let k = 0; k < 2; k++) { const o = q; q = o.map((v, i) => (i === 0 || i === o.length - 1 ? v : v.map((x, c) => (c < 3 ? x * 0.5 + (o[i - 1][c] + o[i + 1][c]) * 0.25 : x)))); }
  const e = 0.05; for (const v of q) { const d = dist(v[0], v[1], v[2]); if (d > 0.05) continue; const g = [dist(v[0] + e, v[1], v[2]) - d, dist(v[0], v[1] + e, v[2]) - d, dist(v[0], v[1], v[2] + e) - d], l = Math.hypot(...g) || 1; for (let c = 0; c < 3; c++) v[c] += (g[c] / l) * Math.min(0.3, 0.06 - d); }
  return q;
}

/** One place's builder. `K.done(group)` turns what was authored into meshes and returns the live handle. */
export function createKit({ mats, name = 'braj', seed = 1, sampler = null }) {
  const f = new Frame(), K = {
    f, name, mats, sampler, M: new Mesher(f, 0.035, { uv: 'stone', rows: 8, ao: true }), S: new Mesher(f, 0.05, { uv: 'stone', rows: 10, ao: true }), B: new Mesher(f, 0.02, { uv: 'metal', rows: 8 }),
    F: new Mesher(f, 0.05, { uv: 'sway' }), V: new Mesher(f, 0.05, { uv: 'sway' }), R: new Matter(f, 0.05), G: new Mesher(f, 0), col: new Colliders(f), rnd: mulberry32(seed), flames: [], lights: [], plants: [], flora: [], grass: [], sounds: [],
    rocks: { pos: [], nor: [], col: [], wet: [], idx: [] }, falls: { pos: [], nor: [], a: [], run: [], seed: [], idx: [] }, pools: { pos: [], a: [], b: [], idx: [] }, air: { pos: [], vel: [], life: [] }, shafts: { pos: [], s: [], ax: [], idx: [] },
  };
  const P = (x, y, z) => [f.x(x, y), f.z(z), -f.y(x, y)];
  K.flame = (x, y, z, s = 1) => { K.flames.push(f.x(x, y), f.y(x, y), f.z(z), s * f.k); };
  K.light = (x, y, z, color, distance, base, priority = 1, kind = 'lamp') => { K.lights.push({ x: f.x(x, y), y: f.y(x, y), z: f.z(z), color, distance, base, priority, kind }); };
  K.sound = (x, y, z, clip, o = {}) => { K.sounds.push({ id: `${name}-${clip}-${K.sounds.length}`, clip, pos: P(x, y, z), refDist: 4, maxDist: 60, rolloff: 1.4, gain: 0.1, filt: clip === 'waterfall' ? 'lowpass' : 'bandpass', freq: clip === 'waterfall' ? 920 : 1300, q: 0.5, ...o }); };
  K.inFrame = (ox, oy, oz, yaw, k, fn) => { const sv = [f.ox, f.oy, f.oz, f.yaw, f.k]; f.set(f.x(ox, oy), f.y(ox, oy), f.z(oz), f.yaw + yaw, f.k * k); try { return fn(); } finally { f.set(...sv); } };
  K.plant = (species, x, y, scale = 1, z = undefined) => { if (isFlora(species)) K.flora.push({ species, x: f.x(x, y), y: f.y(x, y), scale }); /* drawn by vrindavan-flora.js */ else K.plants.push({ species, x: f.x(x, y), y: f.y(x, y), ...(z === undefined ? {} : { z: f.z(z) }), scale, curated: true }); };

  /** A flowering plant at a height of its own: `yaw` turns its face (+z out), `lean` lays it along a slope. */
  K.sprout = (species, x, y, z, scale, yaw, lean = 0) => { K.flora.push({ species, x: f.x(x, y), y: f.y(x, y), z: f.z(z), scale: scale * f.k, yaw: f.yaw + yaw, lean }); };

  /** Boulders and cliffs. wetAt(x, y, z) -> 0..1 darkens and polishes the stone beside water, or flow(m) lets water run over the finished stone first and returns that; solid adds a coarse collider. */
  K.rock = (stones, cell, { color = '#8c8576', dark = '#5f5b53', wetAt = null, flow = null, solid = true, ...o } = {}) => {
    const m = rockMesh(stones, cell, o); if (flow) wetAt = flow(m); const R = K.rocks, base = R.pos.length / 3, a = C(color), b = C(dark);
    for (let i = 0; i < m.pos.length; i += 3) { const [x, y, z] = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], q = P(x, y, z), nx = m.nor[i], ny = m.nor[i + 1]; R.pos.push(...q); R.nor.push(nx * f.c - ny * f.s, m.nor[i + 2], -(nx * f.s + ny * f.c)); const c = mix(b, a, clamp(0.35 + 0.9 * noise3(x * 0.4, y * 0.4, z * 0.7), 0, 1)); R.col.push(...c); R.wet.push(wetAt ? clamp(wetAt(x, y, z), 0, 1) : 0); }
    for (const i of m.idx) R.idx.push(base + i);
    if (solid) { const c = rockMesh(stones, Math.max(cell * 2.2, 0.4), { ...o, rough: 0.05, strata: 0, block: null }); for (const i of c.idx) K.col._p(K.col.obst, [c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2]]); }
    return m;
  };

  /** One ribbon of water through pts = [[x, y, z, time, air, touch], ...], `half` metres to either side (a number or per point); clear 1 = glass, 0 = as torn as its air says. */
  K.strand = (pts, half, { seed = K.rnd(), face = null } = {}) => {
    const W = K.falls, n = pts.length, base = W.pos.length / 3; for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1, q = P(p[0], p[1], p[2]), w = (Array.isArray(half) ? half[i] : half) * f.k, m = face ? face(p, i) : [t[0], t[1], Math.abs(t[2]) + 0.2 * l], ml = Math.hypot(...m) || 1;
      for (const s of [-1, 1]) { W.pos.push(...q); W.nor.push((m[0] * f.c - m[1] * f.s) / ml, m[2] / ml, -(m[0] * f.s + m[1] * f.c) / ml); W.a.push(s, p[3], w, p[4]); W.run.push((t[0] * f.c - t[1] * f.s) / l, t[2] / l, -(t[0] * f.s + t[1] * f.c) / l, p[5]); W.seed.push(seed); }
      if (i) { const e = base + (i - 1) * 2; W.idx.push(e, e + 1, e + 3, e, e + 3, e + 2); }
    }
  };
  /** The tracks of runWater() as strands, and the drops they throw, each flown to where it lands. */
  K.water = (tracks, dist, { pools = [], floor = 0.06, spray = 1, size = 0.017, thin = 1 } = {}) => {
    const R = K.rnd, o = { pools, floor, k: f.k }, out = (p, v, s) => { const T = flight(dist, p, v, o); if (T > 0.07) K.drop(p, v, T, s); };
    for (const t of tracks) {
      let since = 0; const n = t.p.length, half = t.p.map((p, i) => { since = p[5] > 0.5 ? since * 0.6 : since + (i ? p[3] - t.p[i - 1][3] : 0); return thin * t.fat * (0.62 + 0.42 * p[5] + 0.75 * Math.min(1.1, since)) * smooth(-0.35, 1.6, i) * (i > n - 2 ? 1.25 : 1); });
      const run = bend(t.p, dist); if (t.end) { const e = run.at(-1), q = run.at(-2), l = Math.hypot(e[0] - q[0], e[1] - q[1], e[2] - q[2]), c = Math.min(0.5, 0.32 / (l + 1e-6)); if (n > 2) { run.splice(-1, 0, q.map((v, i) => lerp(e[i], v, c))); half.splice(-1, 0, half.at(-1)); } run.at(-1)[4] = 2; }      // (an `air` of 2: the strand is gone, there is only spray)
      K.strand(run, half, { face: (p) => [p[6] * 0.25, -Math.abs(p[7]) - 1.2, 1.1] });
      // drops torn off in the air, and the crown each blow sends up
      for (let i = 1; i < n - 1; i++) { const p = t.p[i], air = p[5] < 0.5 ? 1 : 0.16; if (R() < 1.15 * spray * air * (0.35 + p[4])) { const j = 0.5 + 0.09 * Math.hypot(p[6], p[7], p[8]), h = half[i] * 0.9; out([p[0] + (R() - 0.5) * h * 2, p[1] + (R() - 0.5) * h, p[2]], [p[6] + (R() - 0.5) * j * 1.6, p[7] + (R() - 0.65) * j, p[8] + (R() - 0.4) * j], size * (0.5 + 1.1 * R() ** 2)); } }
      for (const [x, y, z, a, b, c, v] of t.hits) for (let q = Math.floor(spray * Math.min(5, v * 0.75) + R()); q > 0; q--) { const e = v * (0.14 + 0.3 * R()), w = v * 0.24, th = R() * TAU; out([x + a * 0.05, y + b * 0.05, z + c * 0.05], [a * e + Math.cos(th) * w * R(), b * e + Math.sin(th) * w * R(), c * e + 0.7 * R()], size * (0.45 + 1.0 * R() ** 2)); }
      if (t.end) { const [x, y, z, v] = t.end; K.mist(x, y - 0.06, z - 0.1, { n: Math.round(1 + spray * Math.min(2.4, v * 0.3)), r: 0.2, rise: 0.05 * v + 0.12, size: 0.34 + 0.04 * v, alpha: 0.34, drift: [0, -0.12], life: [0.7, 0.7] }); for (let q = Math.floor(spray * (2 + Math.min(8, v * 0.9)) * (z <= floor + 0.05 ? 1.3 : 0.8)); q > 0; q--) { const th = R() * TAU, r = t.fat * 1.2 * Math.sqrt(R()), e = v * (0.1 + 0.27 * R() ** 1.5), w = v * (0.05 + 0.15 * R()); out([x + Math.cos(th) * r, y + Math.sin(th) * r, z + 0.03], [Math.cos(th) * w, Math.sin(th) * w, e], size * (0.5 + 1.2 * R() ** 2)); } }
    }
  };

  let poolKind = 0; const poolVert = (x, y, z, depth, shore, imp, flow) => { let best = 1e9, dx = 99, dy = 0, k = 0; for (const [ix, iy, s] of imp) { const d = Math.hypot(x - ix, y - iy); if (d / Math.max(0.2, s) < best) { best = d / Math.max(0.2, s); dx = x - ix; dy = y - iy; k = s; } } K.pools.pos.push(...P(x, y, z)); const wx = dx * f.c - dy * f.s, wy = dx * f.s + dy * f.c; K.pools.a.push(depth, shore, wx * f.k, -wy * f.k); K.pools.b.push(flow[0] * f.c - flow[1] * f.s, -(flow[0] * f.s + flow[1] * f.c), k, poolKind); return K.pools.pos.length / 3 - 1; };
  /** A pool with a star-shaped outline round `c`; impacts [[x, y, strength], ...] are where water lands. */
  K.pool = (c, outline, z, { depth = 1.2, impacts = [], flow = [0, 0], rings = 9, edge = 0.12, kind = 'pool' } = {}) => {
    const n = outline.length, ids = []; poolKind = kind === 'talab' ? 1 : 0;
    // open water big enough to carry waves is on record for the living water (vrindavan-water.js)
    if (depth >= 0.3 && n > 11) { const sc = (x, y) => { const q = P(x, y, 0); return [q[0], q[2]]; }; (mats.bodies ||= []).push({ name, kind: kind === 'pool' && depth > 1.4 ? 'plunge' : kind, poly: outline.map(([x, y]) => sc(x, y)), y: f.z(z), depth: depth * f.k, impacts: impacts.map(([x, y, k]) => [...sc(x, y), k * f.k]) }); } const o = poolVert(c[0], c[1], z, depth, 9, impacts, flow);
    for (let r = 1; r <= rings; r++) { const t = r / rings, row = []; for (let i = 0; i < n; i++) { const [px, py] = outline[i], x = lerp(c[0], px, t), y = lerp(c[1], py, t), sh = Math.hypot(px - x, py - y); row.push(poolVert(x, y, z, lerp(edge, depth, smooth(0, Math.min(2.6, depth * 2.2), sh)), sh, impacts, flow)); } ids.push(row); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; K.pools.idx.push(o, ids[0][i], ids[0][j]); for (let r = 1; r < rings; r++) K.pools.idx.push(ids[r - 1][i], ids[r][i], ids[r][j], ids[r - 1][i], ids[r][j], ids[r - 1][j]); } poolKind = 0;
  };
  /** Running water along a path at its own heights [[x, y, z], ...]. */
  K.stream = (path, width, { depth = 0.35, speed = 0.9, impacts = [] } = {}) => {
    const cv = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), n = Math.max(4, Math.ceil(cv.getLength() / 0.6)), pts = cv.getSpacedPoints(n); let prev = null;
    for (let i = 0; i <= n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], [hx, hy] = unit2(b.x - a.x, b.y - a.y), w = (Array.isArray(width) ? lerp(width[0], width[1], i / n) : width) * (0.9 + 0.2 * noise3(i * 0.4, 3, path[0][0])), row = []; for (let j = 0; j <= 6; j++) { const s = j / 6 - 0.5, sh = (0.5 - Math.abs(s)) * w; row.push(poolVert(pts[i].x + hy * s * w, pts[i].y - hx * s * w, pts[i].z, lerp(0.05, depth, smooth(0, 0.5, sh)), sh, impacts, [hx * speed, hy * speed])); } if (prev) for (let j = 0; j < 6; j++) K.pools.idx.push(prev[j], prev[j + 1], row[j + 1], prev[j], row[j + 1], row[j]); prev = row; }
    return pts.map((p) => [p.x, p.y, p.z]);
  };

  /** One drop: where it starts, how fast (metres here per second), how long until it lands, how big; it comes round again after a short rest. */
  K.drop = (p, v, life, size) => { const A = K.air, k = f.k; A.pos.push(...P(p[0], p[1], p[2])); A.vel.push((v[0] * f.c - v[1] * f.s) * k, v[2] * k, -(v[0] * f.s + v[1] * f.c) * k, life * (1.02 + 0.3 * K.rnd())); A.life.push(life, K.rnd(), size * k, 0); };
  /** Droplets thrown from a point: up at `v` m/s, outwards at `out`, in `arms` directions (0 = all round). */
  K.jet = (x, y, z, { n = 60, v = 3, out = 0.4, arms = 0, jitter = 0.12, size = 0.03, r = 0, fall = 0 } = {}) => {
    for (let i = 0; i < n; i++) { const a = arms ? (Math.floor(K.rnd() * arms) / arms) * TAU + (K.rnd() - 0.5) * jitter * 0.6 : K.rnd() * TAU, vz = v * (1 + (K.rnd() - 0.5) * jitter), o = out * (arms ? 1 + (K.rnd() - 0.5) * jitter : 0.35 + 0.65 * K.rnd()), g = 9.81 / f.k; K.drop([x + Math.cos(a) * r, y + Math.sin(a) * r, z], [Math.cos(a) * o, Math.sin(a) * o, vz], Math.max(0.12, (vz + Math.sqrt(Math.max(0, vz * vz + 2 * g * fall))) / g), size * (0.6 + 0.8 * K.rnd())); }
  };
  /** Spray hanging over the foot of a fall. */
  K.mist = (x, y, z, { n = 26, r = 1.4, rise = 0.7, size = 1.5, alpha = 0.11, drift = [0, 0], life = [2.6, 2.6] } = {}) => { const A = K.air; for (let i = 0; i < n; i++) { const a = K.rnd() * TAU, d = Math.sqrt(K.rnd()) * r; A.pos.push(...P(x + Math.cos(a) * d, y + Math.sin(a) * d, z + K.rnd() * 0.4)); A.vel.push(drift[0] + (K.rnd() - 0.5) * 0.3, rise * (0.4 + 0.8 * K.rnd()), -drift[1] + (K.rnd() - 0.5) * 0.3, alpha); A.life.push(life[0] + life[1] * K.rnd(), K.rnd(), size * (0.7 + 0.6 * K.rnd()) * f.k, 1); } };
  /** A slanting beam of sunlight from `top` along `dir`. */
  K.shaft = (top, dir, len, w) => { const H = K.shafts, b = H.pos.length / 3, d = P(top[0] + dir[0], top[1] + dir[1], top[2] + dir[2]), o = P(...top), ax = [d[0] - o[0], d[1] - o[1], d[2] - o[2]]; for (let i = 0; i <= 6; i++) { const t = i / 6, k = w * (0.7 + 1.1 * t); for (const e of [-0.5, 0.5]) { H.pos.push(...P(top[0] + dir[0] * len * t, top[1] + dir[1] * len * t, top[2] + dir[2] * len * t)); H.s.push(e + 0.5, t); H.ax.push(...ax, e * k); } if (i) { const q = b + (i - 1) * 2; H.idx.push(q, q + 2, q + 3, q, q + 3, q + 1); } } };

  /** Meshes, colliders, lights and the per-frame handle. */
  K.done = (group, { shadows = true, detail = 150, liveRange = 90 } = {}) => {
    const geos = [], stat = [], far = [], live = [], tris = {}, add = (nm, g, m, o = {}) => { geos.push(g); const mesh = new THREE.Mesh(g, m); mesh.name = `${name}-${nm}`; mesh.castShadow = shadows && o.shadow !== false; mesh.receiveShadow = o.receive !== false; mesh.matrixAutoUpdate = false; Object.assign(mesh.userData, { noSpeckCull: true }); g.computeBoundingSphere(); group.add(mesh); (o.live ? live : o.far ? far : stat).push(mesh); tris[nm] = (g.index ? g.index.count : g.attributes.position.count) / 3; if (o.order) mesh.renderOrder = o.order; return mesh; };
    if (K.M.n || K.B.n) { if (K.B.n) K.M.append(K.B, 1.16); add('marble', K.M.build(), mats.marble); } if (K.S.n) add('sandstone', K.S.build(), mats.sandstone); if (K.R.n) add('matter', K.R.build(), mats.matter);
    if (K.F.n) add('garden', K.F.build(), mats.garden, { far: true }); if (K.V.n) add('leaves', K.V.build(), mats.leaf, { far: true }); if (K.G.n) add('glow', K.G.build(), mats.glow, { shadow: false });
    const mk = (attrs, idx) => { const g = new THREE.BufferGeometry(); for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); if (idx) g.setIndex(idx); return g; }, up = (n) => { const a = new Float32Array(n); for (let i = 1; i < n; i += 3) a[i] = 1; return a; };
    if (K.rocks.pos.length) add('rock', mk({ position: [K.rocks.pos, 3], normal: [K.rocks.nor, 3], color: [K.rocks.col, 3], aWet: [K.rocks.wet, 1] }, K.rocks.idx), mats.rock);
    if (K.pools.pos.length) add('pools', mk({ position: [K.pools.pos, 3], normal: [up(K.pools.pos.length), 3], aPool: [K.pools.a, 4], aFlow: [K.pools.b, 4] }, K.pools.idx), mats.pool, { shadow: false });
    if (K.falls.pos.length) add('falls', mk({ position: [K.falls.pos, 3], normal: [K.falls.nor, 3], aFall: [K.falls.a, 4], aRun: [K.falls.run, 4], aSeed: [K.falls.seed, 1] }, K.falls.idx), mats.fall, { shadow: false, order: 3 });
    if (K.shafts.pos.length) add('shafts', mk({ position: [K.shafts.pos, 3], aS: [K.shafts.s, 2], aAx: [K.shafts.ax, 4] }, K.shafts.idx), mats.shaft, { shadow: false, receive: false, order: 5, live: true });
    let shafts = live[0] || null;
    if (K.air.pos.length) { const g = mk({ position: [K.air.pos, 3], aVel: [K.air.vel, 4], aLife: [K.air.life, 4] }); geos.push(g); g.computeBoundingSphere(); g.boundingSphere.radius += 4; const p = new THREE.Points(g, mats.air); p.name = `${name}-spray`; p.renderOrder = 4; p.matrixAutoUpdate = false; p.userData.noSpeckCull = true; group.add(p); live.push(p); }
    const nF = K.flames.length / 4; let flames = null; if (nF) { const g = flameGeometry(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), box = new THREE.Box3(); geos.push(g); flames = new THREE.InstancedMesh(g, mats.flame, nF); for (let i = 0; i < nF; i++) { const k = K.flames[i * 4 + 3]; p.set(K.flames[i * 4], K.flames[i * 4 + 2], -K.flames[i * 4 + 1]); box.expandByPoint(p); flames.setMatrixAt(i, m4.compose(p, q, s.set(k, k, k))); } box.expandByScalar(0.5); flames.boundingBox = box; flames.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); flames.name = `${name}-flames`; flames.renderOrder = 3; flames.userData.noSpeckCull = true; group.add(flames); }
    const lightDefs = K.lights.map((l) => ({ pos: new THREE.Vector3(l.x, l.z, -l.y), color: l.color, distance: l.distance, decay: 1.6, intensity: 0, priority: l.priority, base: l.base, kind: l.kind }));
    const box = new THREE.Box3(); for (const m of [...stat, ...far]) box.expandByObject(m); const mid = box.getCenter(new THREE.Vector3()), rad = box.getSize(new THREE.Vector3()).length() * 0.5;
    let lit = 0, warm = false, off = false; const show = (m, v) => { if (m.visible === v) return; m.visible = v; if (!v) m.geometry.dispose(); };   // (out of sight it gives its buffers back; they are sent again on the way in)
    const handle = {
      name, group, lightDefs, plants: K.plants, grassObstacles: K.grass, sounds: K.sounds, tris, center: mid, radius: rad, walkGeometry: K.col.geo(K.col.walk), obstacleGeometry: K.col.geo(K.col.obst), solids: [...stat, ...far], draws: () => group.children.filter((m) => m.visible).length,
      update(eye) { if (off) return; const d = eye ? Math.max(0, eye.distanceTo(mid) - rad) : 0; for (const m of far) show(m, warm || d < detail * (m.visible ? 1.06 : 1)); for (const m of live) show(m, warm || (d < liveRange && (m !== shafts || mats.u.uShaft.value > 0.03))); if (flames) show(flames, warm || (d < detail && lit > 0.04)); },
      updateLighting(grade, rain, state) { const L = LIT[grade] ?? (state?.night || state?.dark ? 1 : 0); lit = Math.max(L, Math.min(0.3, (rain || 0) * 0.3)); for (const d of lightDefs) d.intensity = d.base * 9 * (d.kind === 'always' ? 1 : d.kind === 'sanctum' ? Math.max(lit, 0.32) : d.kind === 'bounce' ? (GLOW[grade] || 0) * (1 - Math.min(1, rain || 0)) : lit); handle.alwaysLit = lightDefs.some((d) => d.kind === 'always'); if (flames && handle.alwaysLit) lit = Math.max(lit, 0.6); },
      setPrewarmVisible(on) { warm = Boolean(on); handle.update(null); },
      dispose() { for (const g of geos) g.dispose(); flames?.dispose(); handle.walkGeometry.dispose(); handle.obstacleGeometry.dispose(); group.removeFromParent(); off = true; },
    };
    handle.updateLighting('day', 0); return handle;
  };
  return K;
}

// ---- planting and water flowers ---------------------------------------------------------------------------------------------
/** An open lotus: three whorls of cupped, veined petals round a ring of stamens and the flat-topped seed head. */
export function lotus(K, x, y, z, r = 0.16, { col = PAL.lotus, open = 1, bud = false } = {}) {
  const V = K.V, TS = [0, 0.24, 0.48, 0.68, 0.84, 0.94, 1], NT = 6, NS = 4, base = mix(PAL.lotusPale, C('#f3ecc8'), 0.5), tipC = mix(col, mul(col, 0.8), 0.5); V.swayFn = null; V.sway = 0.12;
  const whorls = bud ? [[0.62, 5, 1.36, 0.2], [0.58, 4, 1.46, 0.18]] : [[1.0, 8, 0.12, 0.25], [0.96, 8, 0.5, 0.23], [0.74, 7, 0.86, 0.19]];
  whorls.forEach(([k, n, lift, wide], q0) => { for (let i = 0; i < n; i++) {
    // a petal is a spoon: it leaves the heart low, rises along its length and turns its tip out (or in, when closed)
    const a = ((i + 0.5 * (q0 % 2)) / n) * TAU + q0 * 0.37 + 0.1 * (K.rnd() - 0.5), e0 = lerp(1.35, lift, open) + 0.12 * (K.rnd() - 0.5), ca = Math.cos(a), sa = Math.sin(a), L = r * k * (1.12 + 0.1 * K.rnd()), W = r * wide * (0.94 + 0.12 * K.rnd()), spine = [[r * 0.09, r * 0.03, e0]];
    for (let t = 1; t <= NT; t++) { const u = (TS[t] + TS[t - 1]) / 2, dl = L * (TS[t] - TS[t - 1]), e = Math.min(bud ? 2.3 : 1.72, e0 + (bud ? 1.1 : 0.7) * u - (bud ? 0 : 0.5 * u ** 4)), [d, h] = spine[t - 1]; spine.push([d + Math.cos(e) * dl, h + Math.sin(e) * dl, e]); }
    const at = (t, s) => { const u = TS[t], [d, h, e] = spine[t], w = W * (0.3 + 0.7 * Math.sin(Math.min(1, u / 0.58) * Math.PI * 0.5)) * (u > 0.58 ? Math.max(0, 1 - ((u - 0.58) / 0.42) ** 1.9) ** 0.72 : 1), c = (s * s) * w * 0.6; return [x + ca * (d - Math.sin(e) * c) - sa * s * w, y + sa * (d - Math.sin(e) * c) + ca * s * w, z + h + Math.cos(e) * c]; };
    const P = []; for (let t = 0; t <= NT; t++) for (let g = 0; g <= NS; g++) P.push(at(t, (g / NS) * 2 - 1)); const v0 = V.n, m = NS + 1;
    for (let t = 0; t <= NT; t++) for (let g = 0; g <= NS; g++) {
      const A = P[Math.min(NT, t + 1) * m + (t === NT ? NS / 2 : g)], B = P[Math.max(0, t - 1) * m + g], G = P[t * m + Math.min(NS, g + 1)], H = P[t * m + Math.max(0, g - 1)], f = t === NT ? spine[NT][2] : 0; let nx, ny, nz;
      if (t === NT) { nx = -Math.sin(f) * ca; ny = -Math.sin(f) * sa; nz = Math.cos(f); } else { const ux = A[0] - B[0], uy = A[1] - B[1], uz = A[2] - B[2], vx = G[0] - H[0], vy = G[1] - H[1], vz = G[2] - H[2]; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; }
      const l = Math.hypot(nx, ny, nz) || 1, u = TS[t], c = mul(mix(base, u > 0.7 ? mix(col, tipC, (u - 0.7) / 0.3) : col, clamp((u - 0.1) * 1.3, 0, 1) ** 1.2), (g === NS / 2 ? 0.9 : g % 2 ? 1.06 : 0.96)), p = P[t * m + g]; V.vert(p[0], p[1], p[2], nx / l, ny / l, nz / l, c);
    }
    for (let t = 0; t < NT; t++) for (let g = 0; g < NS; g++) { const b = v0 + t * m + g; V.idx.push(b, b + 1, b + m + 1); if (t < NT - 1 || g < NS) V.idx.push(b, b + m + 1, b + m); }
  } });
  if (bud) return;
  V.lathe(x, y, [[r * 0.07, z + r * 0.04], [r * 0.15, z + r * 0.27], [r * 0.155, z + r * 0.3], [0.001, z + r * 0.305]], 10, C('#c9c04a'), { smooth: true });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.2 * K.rnd(), o = r * (0.2 + 0.06 * K.rnd()), h = r * (0.26 + 0.08 * K.rnd()), ca = Math.cos(a), sa = Math.sin(a), w = r * 0.014; V.quad([x + ca * r * 0.12 + sa * w, y + sa * r * 0.12 - ca * w, z + r * 0.05], [x + ca * r * 0.12 - sa * w, y + sa * r * 0.12 + ca * w, z + r * 0.05], [x + ca * o - sa * w * 1.7, y + sa * o + ca * w * 1.7, z + h], [x + ca * o + sa * w * 1.7, y + sa * o - ca * w * 1.7, z + h], C('#e7b53c'), C('#f4d26a')); }
}
/** A round lily pad with its notch. */
export function lilyPad(K, x, y, z, r, yaw = 0) {
  const V = K.V, n = 26; V.sway = 0.02; const c = mix(PAL.pad, PAL.leafLight, K.rnd() * 0.55), warm = mix(c, C('#8a6a34'), 0.25 + 0.4 * K.rnd()), wob = K.rnd() * 6, o = V.vert(x, y, z + 0.014, 0, 0, 1, mix(mul(c, 1.3), C('#cdd48a'), 0.25));
  for (const [k, up] of [[0.5, 0.012], [0.93, 0.013], [1, 0.03]]) for (let i = 0; i <= n; i++) { const a = yaw + 0.14 + (i / n) * (TAU - 0.28), q = r * k * (1 + 0.025 * Math.sin(a * 5 + wob)), vein = i % 2 ? 0.86 : 1.12, cl = k === 1 ? warm : mul(c, vein * (k < 0.9 ? 1.08 : 0.94)); V.vert(x + Math.cos(a) * q, y + Math.sin(a) * q, z + up + 0.006 * Math.sin(a * 3 + wob) * k, 0, 0, 1, cl); }
  for (let i = 0; i < n; i++) V.idx.push(o, o + 1 + i, o + 2 + i); for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const p = o + 1 + k * (n + 1) + i, q = p + n + 1; V.idx.push(p, q, q + 1, p, q + 1, p + 1); }
}
/** Lotuses and pads scattered over a pool: inside(x, y) says where. */
export function lotusPatch(K, x0, y0, x1, y1, z, n, inside, { white = 0.3, scale = 1 } = {}) {
  const at = []; let tries = 0; while (at.length < n && tries++ < n * 30) { const x = lerp(x0, x1, K.rnd()), y = lerp(y0, y1, K.rnd()), r = (0.22 + 0.2 * K.rnd()) * scale; if (!inside(x, y, r) || at.some((q) => Math.hypot(q[0] - x, q[1] - y) < (q[2] + r) * 0.95)) continue; at.push([x, y, r]); lilyPad(K, x, y, z, r, K.rnd() * TAU); if (K.rnd() < 0.42) { const s = K.rnd(); const h = 0.06 + 0.18 * K.rnd(); K.V.sway = 0.05; K.V.tube([[x, y, z], [x + 0.02, y, z + h]], 0.012, 5, PAL.padDark, { caps: false }); lotus(K, x + 0.02, y, z + h, (0.13 + 0.07 * K.rnd()) * scale, { col: s < white ? PAL.jasmine : s < 0.75 ? PAL.lotus : C('#e87fa6'), open: 0.6 + 0.4 * K.rnd(), bud: K.rnd() < 0.2 }); } }
}
const blade = (V, x, y, z, h, a, lean, w, c) => { const ca = Math.cos(a), sa = Math.sin(a), p = (t, s) => [x + ca * lean * t * t - sa * s, y + sa * lean * t * t + ca * s, z + h * t]; const j = V.jit; V.swayFn = (X, Y, Z) => clamp((Z - z) / h, 0, 1) * 0.9; V.quad(p(0, -w), p(0, w), p(0.5, w * 0.9), p(0.5, -w * 0.9), mul(c, 0.7), c); V.tri(p(0.5, -w * 0.9), p(0.5, w * 0.9), p(1, 0), mul(c, 1.15)); V.jit = j; };
/** Reeds and bulrushes at the water's edge. */
export function reeds(K, x, y, z, { n = 22, r = 0.6, h = 1.3 } = {}) { const V = K.V; for (let i = 0; i < n; i++) { const a = K.rnd() * TAU, d = Math.sqrt(K.rnd()) * r, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d, H = h * (0.65 + 0.5 * K.rnd()); blade(V, X, Y, z, H, K.rnd() * TAU, 0.25 * H * K.rnd(), 0.014, mix(C('#5d7f35'), C('#8a9a4c'), K.rnd())); if (i % 4 === 0) { V.swayFn = null; V.sway = 0.6; V.tube([[X, Y, z], [X, Y, z + H * 1.05]], 0.006, 4, C('#7c8a48'), { caps: false }); V.tube([[X, Y, z + H * 0.9], [X, Y, z + H * 1.05]], 0.02, 6, C('#6a4326')); } } V.swayFn = null; }
/** A banana clump: broad torn leaves arching from sheathed stems. */
export function banana(K, x, y, z, s = 1, stems = 3) {
  const V = K.V; for (let q = 0; q < stems; q++) { const a0 = K.rnd() * TAU, X = x + (q ? Math.cos(a0) * 0.5 * s : 0), Y = y + (q ? Math.sin(a0) * 0.5 * s : 0), H = (1.7 + 0.9 * K.rnd()) * s * (q ? 0.8 : 1); V.swayFn = null; V.sway = 0.05; V.tube([[X, Y, z - 0.05], [X, Y, z + H * 0.5], [X + 0.03, Y, z + H]], (t) => (0.11 - 0.05 * t) * s, 8, (t) => mix(C('#8f9a56'), C('#6f8f3c'), t), { caps: false });
    for (let i = 0; i < 7; i++) { const a = a0 + i * 2.4, L = (1.35 + 0.6 * K.rnd()) * s, up = i < 2 ? 1.25 : 0.85, ca = Math.cos(a), sa = Math.sin(a), c = mix(C('#5f9a36'), C('#86b84a'), K.rnd()), P = (t) => [L * t * (0.9 - 0.12 * t), H + L * (up * t - 1.05 * t * t)], n = 6; V.swayFn = (X1, Y1) => clamp(Math.hypot(X1 - X, Y1 - Y) / L, 0, 1) * 0.8;
      for (let k = 0; k < n; k++) { const t0 = 0.12 + (k / n) * 0.88, t1 = 0.12 + ((k + 1) / n) * 0.88, w0 = 0.27 * s * Math.sin(Math.PI * Math.min(1, t0 * 0.9 + 0.08)) ** 0.7, w1 = k === n - 1 ? 0 : 0.27 * s * Math.sin(Math.PI * Math.min(1, t1 * 0.9 + 0.08)) ** 0.7, [d0, h0] = P(t0), [d1, h1] = P(t1); for (const e of [1, -1]) { const A = [X + ca * d0, Y + sa * d0, z + h0], B = [X + ca * d1, Y + sa * d1, z + h1], g = 0.94, Cc = [X + ca * lerp(d0, d1, g) - sa * w1 * e, Y + sa * lerp(d0, d1, g) + ca * w1 * e, z + h1 - w1 * 0.35], D = [X + ca * d0 - sa * w0 * e, Y + sa * d0 + ca * w0 * e, z + h0 - w0 * 0.35]; if (e > 0) V.quad(A, B, Cc, D, c, mul(c, 0.82)); else V.quad(D, Cc, B, A, mul(c, 0.82), c); } }
      V.tube([[X, Y, z + H], ...[0.3, 0.6, 0.95].map((t) => { const [d, h] = P(t); return [X + ca * d, Y + sa * d, z + h + 0.012]; })], (t) => (0.02 - 0.014 * t) * s, 5, C('#a8b86a'), { caps: false }); } }
  V.swayFn = null;
}
/** A leafy clump in flower: lance leaves from the root, five-petalled heads nodding above them. */
export function flowers(K, x, y, z, r = 0.45, pal = [PAL.marigold, PAL.marigoldY], { h = 0.5, n = 15 } = {}) {
  const V = K.V, sw = (X, Y, Z) => clamp((Z - z) / h, 0, 1) * 0.7;
  for (let i = 0; i < n * 2.2; i++) { const a = K.rnd() * TAU, d = Math.sqrt(K.rnd()) * r * 0.8; blade(V, x + Math.cos(a) * d, y + Math.sin(a) * d, z - 0.02, h * (0.45 + 0.4 * K.rnd()), a + (K.rnd() - 0.5), r * (0.25 + 0.5 * K.rnd()), 0.028 + 0.018 * K.rnd(), mix(PAL.leafDark, PAL.leafLight, 0.25 + 0.75 * K.rnd())); }
  V.swayFn = sw; for (let i = 0; i < n; i++) { const a = K.rnd() * TAU, d = Math.sqrt(K.rnd()) * r, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d, Z = z + h * (0.72 + 0.4 * K.rnd()) - d * 0.3, s = 0.042 + 0.024 * K.rnd(), c = pal[Math.floor(K.rnd() * pal.length)], tx = Math.cos(a) * 0.35, ty = Math.sin(a) * 0.35, a0 = K.rnd() * TAU; V.tube([[X - tx * 0.12, Y - ty * 0.12, z + h * 0.3], [X, Y, Z]], 0.005, 3, PAL.leafDark, { caps: false }); for (let k = 0; k < 6; k++) { const b = a0 + (k / 6) * TAU, p = (q, e, u) => { const ux = Math.cos(b + e) * q, uy = Math.sin(b + e) * q; return [X + ux, Y + uy, Z + u - ux * tx - uy * ty]; }; V.quad(p(0, 0, 0), p(s * 0.9, -0.42, s * 0.3), p(s * 1.25, 0, s * 0.2), p(s * 0.9, 0.42, s * 0.3), mul(c, 0.72), c); } V.lathe(X, Y, [[s * 0.36, Z + s * 0.05], [s * 0.2, Z + s * 0.4], [0.0005, Z + s * 0.45]], 5, mix(c, PAL.marigoldY, 0.6), { smooth: true }); }
  V.swayFn = null;
}
/** Creepers hanging over an edge from (x, y, z), `len` down. */
export function creeper(K, x, y, z, len, { flowers = null, spread = 0.5, n = 5 } = {}) { const V = K.V; for (let i = 0; i < n; i++) { const X = x + (K.rnd() - 0.5) * spread, Y = y + (K.rnd() - 0.5) * spread, L = len * (0.5 + 0.6 * K.rnd()), k = Math.max(3, Math.round(L / 0.14)); V.swayFn = (a, b, Z) => clamp((z - Z) / len, 0, 1) * 0.8; V.tube([[X, Y, z], [X + 0.03, Y + 0.02, z - L * 0.5], [X, Y, z - L]], 0.006, 4, C('#4d5a2a'), { caps: false }); for (let j = 0; j < k; j++) { const h = z - (j / k) * L, a = j * 2.4, w = 0.05 + 0.03 * K.rnd(), c = mix(PAL.leaf, PAL.leafLight, K.rnd()), dx = Math.cos(a), dy = Math.sin(a); V.quad([X, Y, h], [X + dx * w - dy * w * 0.6, Y + dy * w + dx * w * 0.6, h - w * 0.4], [X + dx * w * 2, Y + dy * w * 2, h - w * 1.3], [X + dx * w + dy * w * 0.6, Y + dy * w - dx * w * 0.6, h - w * 0.5], c); if (flowers && K.rnd() < 0.3) bloom(V, X + dx * w * 1.6, Y + dy * w * 1.6, h, 0.035, flowers[Math.floor(K.rnd() * flowers.length)]); } } V.swayFn = null; }
/** Ferns on ledges and at the feet of rocks. */
export function fern(K, x, y, z, s = 0.5) { const V = K.V, n = 9; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + K.rnd() * 0.5, L = s * (0.8 + 0.4 * K.rnd()), c = mix(C('#3f7a2c'), C('#7ba845'), K.rnd()), ca = Math.cos(a), sa = Math.sin(a), P = (t) => [L * t, L * (0.95 * t - 0.95 * t * t) * 1.15]; V.swayFn = (X, Y) => clamp(Math.hypot(X - x, Y - y) / L, 0, 1) * 0.6; for (let k = 0; k < 7; k++) { const t0 = 0.08 + k / 7.6, t1 = t0 + 0.12, w = L * 0.2 * (1 - t0) + 0.01, [d0, h0] = P(t0), [d1, h1] = P(t1); for (const e of [1, -1]) V.tri([x + ca * d0, y + sa * d0, z + h0], [x + ca * d1, y + sa * d1, z + h1], [x + ca * (d1 + w * 0.4) - sa * w * e, y + sa * (d1 + w * 0.4) + ca * w * e, z + h1 - w * 0.2], c); } } V.swayFn = null; }

// ---- fountains and shelters -------------------------------------------------------------------------------------------------
/** A carved lotus bowl; returns its rim height. */
/** Round off the shading of the vertices added to a mesh builder since n0: faces meeting within the crease share a normal. */
export function smoothSince(M, n0, crease = 0.45) {
  const at = new Map(), P = M.pos, N = M.nor, n1 = P.length / 3; for (let i = n0; i < n1; i++) { const k = `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`; const l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }
  const out = new Float32Array((n1 - n0) * 3); for (const l of at.values()) for (const i of l) { let a = 0, b = 0, c = 0; const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2]; for (const j of l) if (x * N[j * 3] + y * N[j * 3 + 1] + z * N[j * 3 + 2] > crease) { a += N[j * 3]; b += N[j * 3 + 1]; c += N[j * 3 + 2]; } const L = Math.hypot(a, b, c) || 1; out[(i - n0) * 3] = a / L; out[(i - n0) * 3 + 1] = b / L; out[(i - n0) * 3 + 2] = c / L; }
  for (let i = 0; i < out.length; i++) N[n0 * 3 + i] = out[i];
}
function lotusBowl(K, x, y, z, R, h, petals, col = mul(PAL.marbleCool, 1.6)) {
  const M = K.M, n0 = M.pos.length / 3, jit = M.jit; M.jit = 0; M.lathe(x, y, [[R * 0.2, z], [R * 0.34, z + h * 0.12], [R * 0.72, z + h * 0.42], [R * 0.97, z + h * 0.86], [R, z + h], [R * 0.93, z + h], [R * 0.8, z + h * 0.8], [R * 0.1, z + h * 0.72]], Math.max(40, petals * 5), (i) => (i > 4 ? mul(PAL.marbleShade, 0.8) : i > 2 ? col : PAL.marbleWarm), { smooth: true });
  // two whorls of cupped petals, each a small curved sheet drawn to a point
  for (const [off, r0, r1, z1, wk] of [[0, 0.42, 1.12, 1.1, 0.62], [0.5, 0.3, 1.02, 0.82, 0.62]]) for (let i = 0; i < petals; i++) {
    const a = ((i + off) / petals) * TAU, W = (TAU / petals) * wk, at = (u, v) => { const w = W * (v < 0.58 ? 0.8 + 0.2 * Math.sin((v / 0.58) * Math.PI / 2) : Math.max(0, 1 - ((v - 0.58) / 0.42) ** 2.4) ** 0.52), r = R * lerp(r0, r1, v) + R * 0.085 * (1 - u * u) * Math.sin(Math.PI * Math.min(1, v * 1.05)) + R * 0.012 * Math.max(0, 1 - Math.abs(u) * 5) * v, zz = z + h * (z1 * v ** 1.7 + 0.05 + 0.07 * u * u * v); return [x + Math.cos(a + u * w) * r, y + Math.sin(a + u * w) * r, zz]; };
    const N = R > 0.8 ? 10 : R > 0.45 ? 7 : 5, L = R > 0.8 ? 11 : R > 0.45 ? 8 : 6; for (let p = 0; p < N; p++) for (let q = 0; q < L; q++) { const u0 = (p / N) * 2 - 1, u1 = ((p + 1) / N) * 2 - 1, v0 = q / L, v1 = (q + 1) / L, ca = mul(col, 0.86 + 0.14 * v0), cb = mul(col, 0.86 + 0.14 * v1); /* lit from below by the water */ M.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), ca, cb); if (v0 >= 0.55) M.quad(at(u1, v0), at(u0, v0), at(u0, v1), at(u1, v1), mul(ca, 0.8), mul(cb, 0.8)); }
  }
  smoothSince(M, n0); M.jit = jit;
  return z + h;
}
/**
 * Tiered lotus fountain standing in its own round basin. bowls: radii from the lowest up; jet: m/s of the plume; arcs: how
 * many clear jets leap from the basin into the lowest bowl. Every stream is a real parabola: what leaves a lip at half a
 * metre a second lands where it must, thins as it gathers speed, and breaks into beads on the way.
 */
export function lotusFountain(K, x, y, z, { R = 3.2, bowls = [1.5, 1.0, 0.56], rise = 0.78, jet = 3.4, ring = 8, kerb = PAL.marble, solid = true, arcs = R > 3 ? 12 : R > 2.2 ? 8 : 0 } = {}) {
  const M = K.M, rnd = K.rnd, g = 9.81 / K.f.k, n = 48, zr = z + 0.5, zw = z + 0.36, at = (a, r, h) => [x + Math.cos(a) * r, y + Math.sin(a) * r, h]; M.lathe(x, y, [[R + 0.36, z - 0.05], [R + 0.36, z + 0.1], [R + 0.26, z + 0.16], [R + 0.22, z + 0.36], [R + 0.34, z + 0.42], [R + 0.34, zr], [R, zr], [R - 0.02, z + 0.1]], n, (i) => (i === 3 || i === 2 ? PAL.pinkLight : i > 5 ? PAL.marbleShade : kerb), { smooth: false });
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, q = (r, da, zz) => at(a + da, r, zz); M.quad(q(R + 0.263, 0, z + 0.165), q(R + 0.249, i % 2 ? 0.034 : 0.046, z + 0.26), q(R + 0.233, 0, z + 0.352), q(R + 0.249, i % 2 ? -0.034 : -0.046, z + 0.26), i % 2 ? mix(PAL.pink, PAL.marbleWarm, 0.35) : mix(INLAY, PAL.marbleWarm, 0.25)); }
  let zz = z; M.lathe(x, y, [[0.5, z], [0.5, zw + 0.12], [0.36, zw + 0.2], [0.24, zw + 0.34], [0.3, zw + 0.44]], 36, PAL.marbleWarm, { smooth: true }); zz = zw + 0.4;
  const tier = [], pools = []; bowls.forEach((r, i) => { const h = r * 0.36 + 0.06, petals = i ? 10 : 12, top = lotusBowl(K, x, y, zz, r, h, petals); tier.push({ r, h, petals, lip: top + 0.012, level: top - h * 0.05 }); pools.push([r * 0.93, top - h * 0.05]); const s = bowls[i + 1]; if (s) { M.lathe(x, y, [[r * 0.2, top - h * 0.3], [r * 0.13, top + 0.06], [r * 0.2, top + rise * r * 0.34], [r * 0.12, top + rise * r * 0.5]], 28, PAL.marble, { smooth: true }); zz = top + rise * r * 0.46; } else { M.lathe(x, y, [[r * 0.22, top - h * 0.3], [r * 0.16, top + 0.04], [0.045, top + 0.16], [0.03, top + 0.2]], 20, INLAY, { smooth: true }); zz = top + 0.2; } });
  const land = tier.map(() => []), basin = [], small = Math.min(1, R / 2.6);
  // a stream off a lip: glass as it leaves, thinner the faster it runs, beads and drops by the time it is down
  const pour = (a, i, wide, v0) => {
    const { r, lip, level } = tier[i], z1 = i ? tier[i - 1].level : zw, r0 = r * 1.05, T = Math.sqrt((2 * (lip - z1)) / g), pts = [[...at(a, r * 0.88, level + 0.004), 0, 0, 1], [...at(a, r * 0.98, lip), 0.2, 0, 1]], half = [wide * 1.9, wide * 1.6], m = Math.max(5, Math.ceil(T / 0.05));
    for (let q = 0; q <= m; q++) { const t = (q / m) * T; pts.push([...at(a, r0 + v0 * t, lip - 0.5 * g * t * t), 0.36 + t, clamp((t - 0.14) * 0.8, 0, 0.34), 0]); half.push(wide * (0.5 + 0.45 * Math.sqrt(v0 / Math.hypot(v0, g * t))) * (1 + 0.9 * Math.max(0, t - 0.22))); } K.strand(pts, half);
    const R1 = r0 + v0 * T, c = Math.cos(a), s = Math.sin(a); (i ? land[i - 1] : basin).push([...at(a, R1, 0).slice(0, 2), 0.2 + 2 * wide]);
    for (let q = Math.round((3 + 22 * T) * small * wide / 0.03); q > 0; q--) { const t = T * (0.3 + 0.7 * rnd()), v = v0 + (rnd() - 0.5) * 0.2, w = (rnd() - 0.5) * 0.24; K.drop(at(a, r0 + v0 * t, lip - 0.5 * g * t * t), [c * v - s * w, s * v + c * w, -g * t * (0.9 + 0.1 * rnd())], Math.max(0.05, T - t), 0.006 + 0.009 * rnd()); }
    for (let q = 0; q < 5; q++) { const b = rnd() * TAU, u = 0.55 + 0.9 * rnd(), w = 0.1 + 0.4 * rnd(); K.drop(at(a, R1, z1 + 0.01), [Math.cos(b) * w, Math.sin(b) * w, u], (2 * u) / g, 0.005 + 0.007 * rnd()); }
  };
  tier.forEach(({ petals, r }, i) => { for (let q = 0; q < petals; q++) { const a = ((q + 0.5) / petals) * TAU, w = 0.034 * Math.sqrt(r) + 0.004; pour(a + (rnd() - 0.5) * 0.05, i, w * (0.85 + 0.4 * rnd()), 0.5 + 0.2 * rnd()); for (const e of [-0.3, 0.3]) if (rnd() < 0.72 * small + 0.1) pour(a + (e + (rnd() - 0.5) * 0.12) * (TAU / petals), i, w * (0.28 + 0.3 * rnd()), 0.34 + 0.24 * rnd()); } });
  // the plume: a glassy column that tears at its head and falls back as rain
  if (jet) {
    const T = (jet / g) * 0.94, pts = [], half = []; for (let q = 0; q <= 12; q++) { const t = (q / 12) * T; pts.push([x + 0.012 * Math.sin(q * 1.3), y + 0.012 * Math.cos(q * 1.7), zz + jet * t - 0.5 * g * t * t, t, clamp(0.1 + q * 0.085, 0, 0.95), 0]); half.push(0.022 + 0.05 * (q / 12) ** 1.6 * small); } K.strand(pts, half);
    const f0 = zz - tier.at(-1).level, rt = tier.at(-1).r; for (let q = Math.round(330 * small); q > 0; q--) { const v = jet * (0.8 + 0.24 * rnd()), o = 0.03 + 0.42 * rnd() ** 2, a = rnd() * TAU, T1 = (v + Math.sqrt(v * v + 2 * g * f0)) / g, far = o * T1 > rt * 0.95, T2 = far ? (v + Math.sqrt(v * v + 2 * g * (zz - (tier.at(-2)?.level ?? zw)))) / g : T1; K.drop([x, y, zz], [Math.cos(a) * o, Math.sin(a) * o, v], T2, 0.006 + 0.012 * rnd() ** 2); }
    for (let q = 0; q < 70 * small; q++) { const a = rnd() * TAU, r = rt * 0.7 * Math.sqrt(rnd()), u = 0.4 + 1.0 * rnd(), w = 0.3 * rnd(), b = rnd() * TAU; K.drop(at(a, r, tier.at(-1).level + 0.01), [Math.cos(b) * w, Math.sin(b) * w, u], (2 * u) / g, 0.005 + 0.006 * rnd()); }
    K.mist(x, y, zz + 0.5 * jet * jet / (2 * g), { n: Math.round(10 * small) + 3, r: 0.4, rise: 0.15, size: 1.1 * small, alpha: 0.06 });
  }
  // clear jets leaping from little brass lotuses in the basin into the lowest bowl
  for (let q = 0; q < arcs; q++) {
    const a = ((q + 0.5) / arcs) * TAU, r0 = R - 0.34, z0 = zw + 0.1, r1 = tier[0].r * 0.6, z1 = tier[0].level, up = z1 - z0 + 0.5, vz = Math.sqrt(2 * g * up), T = (vz + Math.sqrt(vz * vz - 2 * g * (z1 - z0))) / g, vr = (r0 - r1) / T, pts = [], half = [], c = Math.cos(a), s = Math.sin(a);
    K.B.lathe(...at(a, r0, 0).slice(0, 2), [[0.07, zw - 0.05], [0.075, zw + 0.02], [0.035, zw + 0.045], [0.05, z0 - 0.015], [0.02, z0], [0.0005, z0 - 0.02]], 9, PAL.brass, { smooth: true });
    for (let e = 0; e <= 18; e++) { const t = (e / 18) * T; pts.push([...at(a, r0 - vr * t, z0 + vz * t - 0.5 * g * t * t), t, clamp((t / T - 0.4) * 0.5, 0, 0.3), 0]); half.push(0.015 + 0.01 * (t / T)); } K.strand(pts, half);
    for (let e = 0; e < 16; e++) { const t = T * (0.4 + 0.6 * rnd()), w = (rnd() - 0.5) * 0.14, v = vr * (0.95 + 0.1 * rnd()); K.drop(at(a, r0 - vr * t, z0 + vz * t - 0.5 * g * t * t), [-c * v - s * w, -s * v + c * w, vz - g * t], T - t + 0.02, 0.005 + 0.006 * rnd()); } for (let e = 0; e < 6; e++) { const b = rnd() * TAU, u = 0.5 + 0.8 * rnd(), w = 0.35 * rnd(); K.drop(at(a, r1, z1 + 0.01), [Math.cos(b) * w, Math.sin(b) * w, u], (2 * u) / g, 0.005 + 0.006 * rnd()); }
    land[0].push([...at(a, r1, 0).slice(0, 2), 0.24]);
  }
  pools.forEach(([r, lv], i) => { const o = []; for (let q = 0; q < 24; q++) o.push(at((q / 24) * TAU, r, 0).slice(0, 2)); K.pool([x, y], o, lv, { depth: 0.12, rings: 4, edge: 0.07, impacts: land[i].length ? land[i] : [[x, y, 0.35]] }); });
  const out = []; for (let i = 0; i < n; i++) out.push(at((i / n) * TAU, R - 0.01, 0).slice(0, 2)); K.pool([x, y], out, zw, { depth: 0.55, impacts: basin, rings: 8, edge: 0.4 });
  if (solid) { const c = []; for (let i = 0; i < 16; i++) c.push(at((i / 16) * TAU, R + 0.34, 0).slice(0, 2)); K.col.path(c, z, z + 1.1, true); }
  K.sound(x, y, z + 1, 'fountain', { refDist: 2.6, maxDist: 38, gain: 0.085 }); return zz;
}
const INLAY = C('#d9b25c');
/** A flat stepping stone. */
export function stepStone(K, x, y, z, r, h = 0.16) { const n = 9, a0 = K.rnd() * TAU, pts = []; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU, q = r * (0.86 + 0.24 * K.rnd()); pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.86]); } const c = mix(PAL.grey, PAL.buffDeep, K.rnd() * 0.8); K.S.prism(pts, z - h, z, mul(c, 0.85), { topCol: c, taper: 0.94 }); for (let i = 1; i < n - 1; i++) K.col.walkQuad([...pts[0], z], [...pts[i], z], [...pts[i + 1], z], [...pts[i + 1], z]); }
/** A round stepping stone with a petalled lip, pale and worn smooth, for walking out over the water. */
export function lotusStone(K, x, y, z, r, h = 0.16) {
  const n = 12, a0 = K.rnd() * TAU, c = mul(mix(PAL.marbleWarm, PAL.buffLight, 0.35 + 0.4 * K.rnd()), 0.92 + 0.06 * K.rnd()), q = (i, k = 0.97) => { const a = a0 + (i / n) * TAU; return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, z]; };
  K.S.lathe(x, y, [[r * 0.8, z - h], [r * 0.93, z - 0.1], [r, z - 0.05], [r * 0.99, z - 0.018], [r * 0.94, z], [r * 0.7, z + 0.002], [r * 0.66, z - 0.004], [r * 0.62, z + 0.002], [0.001, z + 0.003]], 48, (i) => (i < 2 ? mul(c, 0.8) : i === 5 || i === 6 ? mul(c, 0.86) : c), { smooth: true, rib: { n: 12, amp: 0.035 }, phase: a0 });
  for (let i = 1; i < n - 1; i++) K.col.walkQuad(q(0), q(i), q(i + 1), q(i + 1));
}
