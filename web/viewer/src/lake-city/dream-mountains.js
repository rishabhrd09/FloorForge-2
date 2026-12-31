import * as THREE from 'three';
import { noise2, smoothstep } from './geo.js';
// Dream Lake City's mountain range. Water and ice cut real mountains: gullies run straight down the slope, branch, and
// leave sharp ribs between them; snow lies in the hollows and on the ledges and slides off the steep rock. The same rule
// is applied twice. On the mesh it carves the large gullies, so the skyline is cut by them. Then, once at start-up, the
// GPU carves the finer ones into a single texture laid around the ring (normal, snow, trees), with every fir of the
// forest belt as a small cone. A mountain pixel afterwards costs one texture read and a little noise, and mip levels keep
// the far ridges crisp without shimmer. Only Dream Lake City uses this file.

export const RANGE = Object.freeze({ segA: 440, segR: 104, texW: 2048, texH: 512 });

const cellHash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
/** Smooth stripes across `d`, one phase per cell: value in [-1, 1] and its slope. Written to out[0..2]. */
export function gully(px, py, dx, dy, out) {
  const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy; let v = 0, gx = 0, gy = 0, w = 0;
  for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
    const h = cellHash(ix + i, iy + j), ox = fx - i - ((h & 0xffff) / 65535 - 0.5) * 0.9, oy = fy - j - ((h >>> 16) / 65535 - 0.5) * 0.9;
    const k = Math.exp(-2.2 * (ox * ox + oy * oy)), a = (ox * dx + oy * dy) * 6.2831853, s = Math.sin(a) * 6.2831853;
    v += Math.cos(a) * k; gx -= s * dx * k; gy -= s * dy * k; w += k;
  }
  out[0] = v / w; out[1] = gx / w; out[2] = gy / w; return out;
}

const ridged = (px, py) => { let sum = 0, amp = 0.55, f = 1, w = 1; for (let o = 0; o < 3; o++) { let n = 1 - Math.abs(noise2(px * f, py * f) * 2 - 1); n = n * n * w; w = Math.max(0.25, Math.min(1, n * 1.8)); sum += n * amp; f *= 2.12; amp *= 0.48; } return sum; };

/** Height, normal and tint of the ring. `base` holds the uncarved heights, so an external height map can replace it. */
export function carveRange(base, pos, nor, col, segA, segR) {
  const n = segA + 1, tot = n * (segR + 1), h = new Float32Array(tot), gx = new Float32Array(tot), gz = new Float32Array(tot), e = [0, 0, 0];
  for (let i = 0; i < tot; i++) {
    const x = pos[i * 3], y = -pos[i * 3 + 2], b = base[i], r = Math.floor(i / n) / segR, hi = smoothstep(58, 170, b) * smoothstep(0.02, 0.2, r);
    h[i] = b + (hi > 0 ? hi * (ridged(x * 0.0094 + 7.3, y * 0.0094 - 2.1) - 0.42) * 46 + hi * hi * 38 : 0);
  }
  const slopes = () => {
    for (let r = 0; r <= segR; r++) for (let a = 0; a < n; a++) {
      const i = r * n + a, al = r * n + (a ? a - 1 : segA - 1), ar = r * n + (a < segA ? a + 1 : 1), rd = Math.max(0, r - 1) * n + a, ru = Math.min(segR, r + 1) * n + a;
      const ax = pos[ar * 3] - pos[al * 3], az = pos[ar * 3 + 2] - pos[al * 3 + 2], ah = h[ar] - h[al], bx = pos[ru * 3] - pos[rd * 3], bz = pos[ru * 3 + 2] - pos[rd * 3 + 2], bh = h[ru] - h[rd], d = ax * bz - az * bx || 1;
      gx[i] = (ah * bz - az * bh) / d; gz[i] = (ax * bh - ah * bx) / d;
    }
  };
  // three generations of gullies, each finding its way down the slope the last one left
  for (const [len, amp] of [[168, 15], [82, 8.5], [41, 4.2]]) {
    slopes();
    for (let i = n; i < tot; i++) {
      const s = Math.hypot(gx[i], gz[i]), r = Math.floor(i / n) / segR, k = amp * smoothstep(0.10, 0.75, s) * smoothstep(30, 105, h[i]) * smoothstep(0.05, 0.22, r); if (k < 0.02) continue;
      const m = Math.min(1, s * 1.7) / Math.max(s, 1e-4); gully(pos[i * 3] / len, pos[i * 3 + 2] / len, -gz[i] * m, gx[i] * m, e); h[i] += k * (e[0] - 0.25);
    }
  }
  slopes();
  for (let i = 0; i < tot; i++) {
    const l = 1 / Math.hypot(gx[i], 1, gz[i]), r = Math.floor(i / n), a = i - r * n, at = (dr, da) => h[Math.max(0, Math.min(segR, r + dr)) * n + (((a + da) % segA) + segA) % segA];
    pos[i * 3 + 1] = h[i]; nor[i * 3] = -gx[i] * l; nor[i * 3 + 1] = l; nor[i * 3 + 2] = -gz[i] * l;
    // sky seen from here: a valley floor between high walls is dimmer than a crest
    const hollow = (at(3, 0) + at(-3, 0) + at(0, 4) + at(0, -4)) * 0.25 - h[i];
    col[i * 3] = Math.max(0.42, Math.min(1, 0.92 - hollow * 0.022)); col[i * 3 + 1] = noise2(pos[i * 3] * 0.0062 + 3.1, pos[i * 3 + 2] * 0.0062); col[i * 3 + 2] = noise2(pos[i * 3] * 0.021, pos[i * 3 + 2] * 0.021 + 9.7);
  }
}

const BAKE_FRAG = /* glsl */`
precision highp float; precision highp int;
varying vec3 vW; varying vec3 vN; varying vec3 vC;
vec2 h22(ivec2 q) { uvec2 v = uvec2(q) * uvec2(1597334673u, 3812015801u); uint n = (v.x ^ v.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; return vec2(float(n & 65535u), float(n >> 16)) / 65535.0; }
float n2(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(h22(i).x, h22(i + ivec2(1, 0)).x, u.x), mix(h22(i + ivec2(0, 1)).x, h22(i + ivec2(1, 1)).x, u.x), u.y); }
vec3 gully(vec2 p, vec2 d) {
  ivec2 ip = ivec2(floor(p)); vec2 fp = fract(p); vec3 v = vec3(0.0); float w = 0.0;
  for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) {
    vec2 o = fp - vec2(float(i), float(j)) - (h22(ip + ivec2(i, j)) - 0.5) * 0.9; float k = exp(-2.2 * dot(o, o)), a = dot(o, d) * 6.2831853;
    v += vec3(cos(a), -sin(a) * 6.2831853 * d) * k; w += k;
  }
  return v / w;
}
void main() {
  vec2 p = vW.xz; float alt = vW.y; vec3 n = normalize(vN); vec2 g = -n.xz / max(n.y, 0.2), d = vec2(0.0); float hgt = 0.0;
  float rough = smoothstep(35.0, 120.0, alt), len = 23.0, amp = 2.5;
  for (int o = 0; o < 4; o++) {
    vec2 s = g + d; float sl = length(s); vec2 dir = vec2(-s.y, s.x) * (min(1.0, sl * 1.7) / max(sl, 1e-3));
    vec3 e = gully(p / len + float(o) * 17.3, dir); float k = amp * smoothstep(0.12, 0.8, sl) * rough;
    hgt += (e.x - 0.25) * k; d += e.yz * k / len; len *= 0.49; amp *= 0.47;
  }
  // tilted beds of rock: thin ledges that hold a line of snow across every cliff
  float bed = dot(vec3(p.x, alt, p.y), vec3(0.16, 0.96, -0.23)) + n2(p * 0.03) * 9.0, ledge = (sin(bed * 0.92) * 0.6 + sin(bed * 2.3 + 1.7) * 0.4) * smoothstep(0.25, 0.75, n2(p * 0.021 + 40.0));
  vec2 q = g + d; float steep = length(q), big = n2(p * 0.0125 + 5.0), mid = n2(p * 0.045 - 3.0), fine = n2(p * 0.31);
  float line = 76.0 + (big - 0.5) * 46.0 + (mid - 0.5) * 22.0 + (fine - 0.5) * 9.0 + hgt * 5.0 - 12.0 * clamp(-n.z, 0.0, 1.0);
  float hold = steep + hgt * 0.11 - ledge * 0.16 + (mid - 0.5) * 0.36 + (fine - 0.5) * 0.22 - smoothstep(line + 10.0, line + 90.0, alt) * 0.40;
  float snow = smoothstep(line - 3.0, line + 7.0, alt) * (1.0 - smoothstep(1.16, 1.46, hold));
  // the forest belt: each fir a cone, thinning out towards the tree line and leaving pastures open below
  float belt = (1.0 - smoothstep(line - 32.0, line - 14.0, alt)) * smoothstep(0.44, 0.60, vC.g * 0.62 + vC.b * 0.36 + (fine - 0.5) * 0.10 + 0.04 + smoothstep(18.0, 60.0, alt) * 0.16) * (1.0 - smoothstep(1.15, 1.6, steep)) * smoothstep(2.5, 9.0, alt);
  float tree = 0.0; vec2 lean = vec2(0.0); ivec2 c = ivec2(floor(p / 4.4)); vec2 f = fract(p / 4.4);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 r = h22(c + ivec2(i, j)), o = f - vec2(float(i), float(j)) - 0.5 - (r - 0.5) * 0.8; float size = 0.52 + 0.34 * fract(r.x * 7.13 + r.y * 3.7), k = 1.0 - length(o) / size;
    if (k > 0.0 && fract(r.x * 13.7 + r.y * 5.1) < belt - 0.14) { float t = 0.34 + 0.66 * k; if (t > tree) { tree = t; lean = o / max(length(o), 1e-3); } }
  }
  q += lean * (tree > 0.0 ? 0.62 : 0.0); snow *= 1.0 - step(0.01, tree);
  vec3 N = normalize(vec3(-q.x, 1.0, -q.y));
  gl_FragColor = vec4(N.xz * 0.5 + 0.5, snow, tree);
}`;

/** The carved detail of the whole ring in one RGBA8 texture: normal x/z, snow, trees. Filled once on the GPU. */
export class RangeBake {
  constructor(geometry) {
    this.geometry = geometry; this.ready = false; this.ms = 0;
    this.target = new THREE.WebGLRenderTarget(RANGE.texW, RANGE.texH, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 8 });
    this.texture = this.target.texture; this.texture.name = 'vlc-range-detail';
  }
  bake(renderer) {
    if (this.ready || !renderer?.setRenderTarget) return this.ready;
    const t0 = performance.now(), prev = renderer.getRenderTarget(), auto = renderer.autoClear, sh = renderer.shadowMap?.autoUpdate;
    const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending, fragmentShader: BAKE_FRAG, vertexShader: 'attribute vec3 color; varying vec3 vW; varying vec3 vN; varying vec3 vC; void main() { vW = position; vN = normal; vC = color; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }' });
    const mesh = new THREE.Mesh(this.geometry, mat), scene = new THREE.Scene(); mesh.frustumCulled = false; scene.add(mesh);
    try { renderer.autoClear = true; if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.target); renderer.render(scene, new THREE.Camera()); this.ready = true; } finally { renderer.setRenderTarget(prev); renderer.autoClear = auto; if (renderer.shadowMap) renderer.shadowMap.autoUpdate = sh; scene.remove(mesh); mat.dispose(); }
    if (!this._watch) { this._watch = () => { this.ready = false; }; this._canvas = renderer.domElement; this._canvas?.addEventListener?.('webglcontextrestored', this._watch); }
    this.ms = performance.now() - t0; return this.ready;
  }
  dispose() { this._canvas?.removeEventListener?.('webglcontextrestored', this._watch); this.target.dispose(); }
}

// The air between here and the slope: blue scattering, and a warm glow around the sun. Forest and snow share it.
const AIR = /* glsl */`
uniform vec3 uHazeCol, uMieCol, uSunDir; uniform float uHazeAmt, uMieAmt, uDreamFogK, uRangeSnow;
vec3 rangeAir(vec3 light, vec3 wp, float veil) {
  vec3 ray = wp - cameraPosition; float dist = length(ray); ray /= max(dist, 1e-4);
  float h = max(0.0, 0.5 * (cameraPosition.y + wp.y)), ct = dot(ray, normalize(uSunDir)), g2 = 0.5776;
  float rT = (1.0 - exp(-max(0.0, dist - 190.0) * 0.00088 * exp(-h / 340.0))) * uHazeAmt, hg = (1.0 - g2) / max(0.08, pow(1.0 + g2 - 1.52 * ct, 1.5) * 12.566);
  float mT = (1.0 - exp(-max(0.0, dist - 230.0) * 0.00065 * exp(-h / 145.0))) * uMieAmt * clamp(0.35 + hg * 1.45, 0.25, 1.75);
  vec3 air = mix(uHazeCol, uMieCol, clamp(mT / max(rT + mT, 1e-4), 0.0, 0.72)) * clamp(uSunDir.y * 1.8 + 0.42, 0.14, 1.0);
  return clamp(mix(light, air, clamp((rT * 1.35 + mT * 0.38) * veil, 0.0, 0.5)), vec3(0.0), vec3(10.0));
}`;
const FOG = /* glsl */`#ifdef USE_FOG
{
  float fd = vFogDepth * uDreamFogK;
  #ifdef FOG_EXP2
    float ff = 1.0 - exp(-fogDensity * fogDensity * fd * fd);
  #else
    float ff = smoothstep(fogNear, fogFar, fd);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, ff);
}
#endif`;

/** The range as the eye sees it: baked relief lit by the city's own sun and sky, then the air in between. */
export function shadeRange(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMtnW;\nvarying vec2 vRing;\nvarying vec3 vTint;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMtnW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRing = uv;\nvTint = color;');
  const f = (a, b) => { if (!shader.fragmentShader.includes(a)) throw new Error(`mountain shader: ${a} missing`); shader.fragmentShader = shader.fragmentShader.replace(a, b); };
  f('#include <common>', /* glsl */`#include <common>
${AIR}
uniform sampler2D uRange; uniform vec3 uDreamAlpen, uDreamMoon, uDreamSnowFill; uniform float uMtnDebug, uDreamShadowBlue;
varying vec3 vMtnW; varying vec2 vRing; varying vec3 vTint;
vec3 _rN; float _rSnow, _rTree;
float _rh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float _rn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(_rh(i), _rh(i + vec2(1.0, 0.0)), u.x), mix(_rh(i + vec2(0.0, 1.0)), _rh(i + vec2(1.0)), u.x), u.y); }`);
  f('#include <color_fragment>', /* glsl */`{
  vec4 b = texture2D(uRange, vRing); vec2 nx = b.rg * 2.0 - 1.00392; _rN = vec3(nx.x, sqrt(max(0.03, 1.0 - dot(nx, nx))), nx.y); _rSnow = b.b; _rTree = b.a;
  float alt = vMtnW.y, tilt = length(nx) / _rN.y, near = 1.0 - smoothstep(260.0, 900.0, length(vMtnW - cameraPosition));
  float grain = mix(0.5, _rn(vec2(vMtnW.x + vMtnW.z, alt * 1.7) * 0.55), near), bed = sin(dot(vMtnW, vec3(0.16, 0.96, -0.23)) * mix(0.19, 0.33, vTint.g) + vTint.b * 13.0) * 0.5 + 0.5;
  // one baked texel is two metres of slope: nearer than a kilometre the edge of the snow is torn by the rock itself,
  // tongues down the fall line and patches a metre or two across, instead of a soft blend
  float torn = 1.0 - smoothstep(420.0, 1150.0, length(vMtnW - cameraPosition));
  if (torn > 0.01) {
    vec2 q = vec2(abs(vRing.x - 0.5) * 3600.0, alt);
    float n = _rn(q * vec2(0.17, 0.075)) * 0.46 + _rn(q * vec2(0.55, 0.21) + 7.7) * 0.32 + _rn(q * vec2(1.7, 0.7) + 3.1) * 0.22;
    _rSnow = mix(_rSnow, smoothstep(0.38, 0.62, _rSnow + (n - 0.5) * 0.62), torn * 0.92); grain = mix(grain, n, 0.6 * torn);
  }
  vec3 rock = mix(vec3(0.062, 0.058, 0.055), vec3(0.205, 0.186, 0.166), clamp(bed * 0.26 + grain * 0.40 + vTint.b * 0.55 - 0.08, 0.0, 1.0));
  vec3 grass = mix(vec3(0.092, 0.150, 0.048), vec3(0.190, 0.245, 0.088), clamp(vTint.b * 0.8 + grain * 0.35 - 0.1, 0.0, 1.0));
  grass = mix(grass, vec3(0.128, 0.142, 0.070), smoothstep(48.0, 88.0, alt) * 0.7);
  vec3 ground = mix(grass, rock, max(smoothstep(0.84, 1.24, tilt + (grain - 0.5) * 0.3), smoothstep(70.0, 100.0, alt + (vTint.b - 0.5) * 34.0)));
  float isTree = min(1.0, _rTree * 2.9), top = clamp((_rTree - 0.34) * 1.5, 0.0, 1.0);
  vec3 fir = mix(vec3(0.020, 0.037, 0.022), mix(vec3(0.040, 0.072, 0.034), vec3(0.066, 0.094, 0.038), vTint.g), top) * (0.80 + 0.40 * vTint.b);
  vec3 snow = mix(vec3(0.86, 0.90, 0.95), vec3(0.95, 0.96, 0.97), clamp(vTint.b * 0.7 + grain * 0.4, 0.0, 1.0)) * mix(vec3(1.0), diffuse, 0.12);
  // a winter fall reaches down over the pastures and dusts the firs from above
  float fall = uRangeSnow * smoothstep(0.50, 0.74, _rN.y); _rSnow = max(_rSnow, fall * mix(0.94, 0.55 * top + 0.12, isTree));
  diffuseColor.rgb = mix(mix(ground, fir, isTree), snow, _rSnow) * mix(1.0, vTint.r, 0.55);
}`);
  f('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.96, 0.62, _rSnow);');
  f('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(_rN, 0.0)).xyz);');
  f('#include <opaque_fragment>', /* glsl */`if (uMtnDebug > 1.5) {
  float y = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); outgoingLight = y < 0.01 ? vec3(0.0, 0.02, 1.0) : y > 0.97 ? vec3(1.0, 0.01, 0.0) : vec3(0.02, 0.14 + 0.55 * y, 0.03);
} else if (uMtnDebug > 0.5) outgoingLight = diffuseColor.rgb;
else {
  vec3 L = normalize(uSunDir);
  float sun = dot(_rN, L), shade = 1.0 - smoothstep(-0.05, 0.40, sun), open = (0.42 + 0.58 * _rN.y) * vTint.r;
  // snow in its own shade is lit by the blue sky and by the bright field around it: never grey, never flat
  outgoingLight *= mix(vec3(1.0), vec3(0.84, 0.95, 1.14) * (0.45 + 0.75 * open), _rSnow * uDreamShadowBlue * shade);
  outgoingLight += diffuseColor.rgb * uDreamSnowFill * _rSnow * (1.0 - smoothstep(0.10, 0.80, sun)) * open * vec3(0.78, 0.90, 1.08);
  outgoingLight += uDreamAlpen * _rSnow * smoothstep(-0.15, 0.55, sun) * smoothstep(40.0, 160.0, vMtnW.y) + uDreamMoon * _rSnow * open;
  outgoingLight = rangeAir(outgoingLight, vMtnW, 1.0 - 0.45 * _rSnow);
}
#include <opaque_fragment>`);
  f('#include <fog_fragment>', `if (uMtnDebug < 0.5) {\n${FOG}\n}`);
}

// ---- the firs that stand up from the slope ----
const FIRS = 7600, SECTORS = 4;
function firGeometry() {
  // four skirts of branches: ragged tips that catch the light, each skirt shading the one below it
  const pos = [], nor = [], col = [], idx = [], K = 8;
  [[0.05, 0.250, 0.42], [0.21, 0.205, 0.58], [0.40, 0.150, 0.76], [0.60, 0.095, 1.0]].forEach(([y0, r, y1], t) => {
    const b = pos.length / 3;
    for (let k = 0; k < K; k++) { const a = (k + t * 0.37) / K * Math.PI * 2, tip = k % 2 === 0, j = tip ? 1.12 + 0.14 * Math.sin(k * 2.4 + t * 1.7) : 0.62; pos.push(Math.cos(a) * r * j, y0 + (tip ? -0.022 : 0.028), Math.sin(a) * r * j); nor.push(Math.cos(a) * 0.76, 0.65, Math.sin(a) * 0.76); const c = tip ? 1.0 : 0.62; col.push(c, c, c); }
    pos.push(0, y1, 0); nor.push(0, 1, 0); const c = t === 3 ? 1.0 : 0.30; col.push(c, c, c);
    for (let k = 0; k < K; k++) idx.push(b + k, b + K, b + (k + 1) % K);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

/** Fir trees over the lower slopes, denser and taller near the city, in four sectors so those behind you cost nothing. */
export class RangeFirs {
  constructor(uniforms) {
    this.geometry = firGeometry(); this.group = new THREE.Group(); this.group.name = 'vlc-range-forest';
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.7 });
    this.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMtnW; varying float vTop;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMtnW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vTop = normal.y * color.r;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${AIR}\nvarying vec3 vMtnW; varying float vTop;`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.90), uRangeSnow * smoothstep(0.34, 0.80, vTop) * 0.85);')
        .replace('#include <opaque_fragment>', 'outgoingLight = rangeAir(outgoingLight, vMtnW, 1.0);\n#include <opaque_fragment>').replace('#include <fog_fragment>', FOG);
    };
    this.material.customProgramCacheKey = () => 'vlc-range-firs-1';
    this.sectors = Array.from({ length: SECTORS }, () => { const m = new THREE.InstancedMesh(this.geometry, this.material, Math.ceil(FIRS / SECTORS * 1.5)); m.name = 'vlc-range-firs'; m.count = 0; m.castShadow = m.receiveShadow = false; m.userData.noQuantize = true; m.setColorAt(0, new THREE.Color()); this.group.add(m); return m; });
  }
  plant(pos, nor, col, segA, segR) {
    let seed = 20251; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, n = segA + 1, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    for (const x of this.sectors) x.count = 0; let planted = 0;
    for (let i = 0; i < FIRS * 4 && planted < FIRS; i++) {
      const a = rnd() * segA, r = (0.035 + 0.40 * Math.pow(rnd(), 1.25)) * segR, ia = Math.min(segA - 1, Math.floor(a)), ir = Math.floor(r), u = a - ia, v = r - ir, k = ir * n + ia;
      const at = (arr, o) => (arr[k * 3 + o] * (1 - u) + arr[(k + 1) * 3 + o] * u) * (1 - v) + (arr[(k + n) * 3 + o] * (1 - u) + arr[(k + n + 1) * 3 + o] * u) * v;
      const h = at(pos, 1), ny = at(nor, 1), big = at(col, 1), mid = at(col, 2), line = 66 + (mid - 0.5) * 24, belt = smoothstep(0.42, 0.62, big * 0.62 + mid * 0.36 + 0.04 + smoothstep(18, 60, h) * 0.16) * smoothstep(3, 10, h) * (1 - smoothstep(line - 14, line + 6, h));
      if (ny < 0.62 || rnd() > belt * 0.96 + (h > 5 && h < line ? 0.02 : 0)) continue;
      const mesh = this.sectors[Math.min(SECTORS - 1, Math.floor(a / segA * SECTORS))]; if (mesh.count >= mesh.instanceMatrix.count) continue;
      const tall = (9 + 8 * rnd()) * (1 - 0.35 * smoothstep(line - 34, line, h)); p.set(at(pos, 0), h - 0.7, at(pos, 2)); q.setFromAxisAngle(up, rnd() * 6.283); s.set(tall * (0.82 + 0.35 * rnd()), tall, tall * (0.82 + 0.35 * rnd()));
      mesh.setMatrixAt(mesh.count, m.compose(p, q, s)); const l = 0.75 + 0.5 * rnd(), warm = Math.pow(rnd(), 6); c.setRGB((0.036 + 0.05 * warm) * l, (0.068 + 0.02 * warm) * l, (0.034 - 0.012 * warm) * l); mesh.setColorAt(mesh.count++, c); planted++;
    }
    for (const x of this.sectors) { x.instanceMatrix.needsUpdate = true; x.instanceColor.needsUpdate = true; x.computeBoundingSphere(); }
    return planted;
  }
  dispose() { this.sectors.forEach((m) => m.dispose()); this.geometry.dispose(); this.material.dispose(); }
}
