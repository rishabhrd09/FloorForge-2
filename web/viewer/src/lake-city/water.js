// Photorealistic animated water engine for Villa Lago:
//   - Lago Sereno + 3 Extended Grand Lakes (Lago Thun, Lago Brienz · Bhojtal, Surya Sarovar):
//     high-res real-time PLANAR MIRROR REFLECTION (reflecting Monte Aurora, Eiger, Monch,
//     Raj Niwas floating marble palace, Surya Mahal, villas & dancing Aurora Borealis!),
//     Lugano/Lungern wind-elongated capillary ripples, depth-graded optical emerald-turquoise
//     shallows -> deep alpine sapphire, caustics, shore meniscus foam & live rain ripples!
//   - 3 Interlaken Glacial-Flour Milky-Turquoise Aare River channels (animated downstream flow!)
//   - 4 Major Ponds (incl. crystal-clear Interlaken Japanese Koi Pond w/ 14 animated swimming Koi!),
//     5 Shared Pocket Ponds, 3 Canals & 3 Trickling Rills
//   - Multi-tier NE Forest Spring dual waterfall cascade & Bellagio Piazza fountain plumes
//   - Instanced lily pads, lotus blooms & dusk/aurora floating candle-lotus diya lanterns
//   - 5 sculpted gliding white swans with subtle expanding wake rings.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../util.js';
import {
  addCyl, addSphere, buildBucketGeo, makeBucket, pointInPoly, polyBounds,
  pushQuad, pushTri, rgb, s2t, signedDistPoly,
} from './geo.js';
import { bleedAlphaCanvas, makeFloatingPetalTex } from './pbr.js';
import { GLSL_WIND_GUST_FN, evalGerstnerWave, waveSlopeToLocalPitchRoll } from './physics.js';
import { BASINS, LAKE_SURFACE_FRAG, makeWaveTileTexture } from './lake-surface.js';
import { cruiser, swan } from './boat-models.js';
import { WakeRibbons, makeWakeMaterial } from './wake-ribbons.js';
import { RIPPLE, RIPPLE_SIM_FRAG, RIPPLE_SIM_VERT, bankLookup, drawBankMap, rippleC2, rippleKeep } from './ripple-sim.js';

// Lengyel oblique near-plane clipping (modifies reflection camera projection row 2 in-place
// with ZERO renderer.clippingPlanes toggling and ZERO dual-shader compilation stall!).
const _clipPlane = new THREE.Plane();
const _clipVec = new THREE.Vector4();
const _clipQ = new THREE.Vector4();
/** Where the evening's diyas float off a ghat (plan metres): dense by the steps, sparse farther out, none on the stone. */
export function ghatDiyas({ center, yaw, waterLen, halfWidth }, n = 22) {
  const c = Math.cos(yaw), s = Math.sin(yaw), h = (k) => { const v = Math.sin(k * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
  return Array.from({ length: n }, (_, i) => {
    const out = waterLen + 1.4 + 20 * ((i + 0.5 * h(i)) / n) ** 1.5, side = (h(i + 40) * 2 - 1) * (halfWidth * 0.55 + out * 0.22);
    return [center[0] + c * out - s * side, center[1] + s * out + c * side];
  });
}

export function applyObliqueNearPlane(reflCam, worldPlaneY, margin = 0.025) {
  _clipPlane.set(new THREE.Vector3(0, 1, 0), -(worldPlaneY - margin));
  _clipPlane.applyMatrix4(reflCam.matrixWorldInverse);
  _clipVec.set(_clipPlane.normal.x, _clipPlane.normal.y, _clipPlane.normal.z, _clipPlane.constant);
  // Reflected camera must sit strictly below the clip plane (_clipVec.w < 0) so s > 0 keeps above-water
  // points in ndcZ in [-1, +1] while clipping submerged geometry at ndcZ < -1.
  if (_clipVec.w >= -0.05) return false;
  const e = reflCam.projectionMatrix.elements;
  _clipQ.set(
    (Math.sign(_clipVec.x) + e[8]) / e[0],
    (Math.sign(_clipVec.y) + e[9]) / e[5],
    -1.0,
    (1.0 + e[10]) / e[14],
  );
  const denom = _clipVec.dot(_clipQ);
  if (!(denom > 1e-4) || !Number.isFinite(denom)) return false;
  const s = 2.0 / denom;
  e[2] = _clipVec.x * s;
  e[6] = _clipVec.y * s;
  e[10] = _clipVec.z * s + 1.0;
  e[14] = _clipVec.w * s;
  return true;
}

function mergeWaterGeos(geos) {
  const valid = geos.filter((g) => g?.attributes?.position?.count > 0);
  if (!valid.length) return null;
  let total = 0;
  for (const g of valid) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const depth = new Float32Array(total);
  const shore = new Float32Array(total);
  const fade = new Float32Array(total);
  let off = 0;
  for (const g of valid) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, off * 3);
    depth.set(g.attributes.aDepth.array, off);
    shore.set(g.attributes.aShore.array, off);
    fade.set(g.attributes.aFade.array, off);
    off += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
  out.setAttribute('aShore', new THREE.BufferAttribute(shore, 1));
  out.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
  out.computeBoundingSphere();
  return out;
}

const LAKE_VERT = /* glsl */`
attribute float aDepth;
attribute float aShore;
attribute float aFade;
varying vec3 vWorld;
varying float vPlaneY;
varying vec4 vReflProj;
varying float vDepth;
varying float vShore;
varying float vFade;
varying vec2 vGerstnerGrad;
varying float vGerstnerH;
uniform mat4 uReflMatrix;
uniform float uTime;
uniform float uCalm;
uniform float uRain;
uniform float uFreeze;
uniform float uIsPond;
uniform float uWaveScale;
uniform float uWindStrength;

void main() {
  vec4 baseWp = modelMatrix * vec4(position, 1.0);
  vPlaneY = baseWp.y;
  // Planar reflection projects cleanly from the calm horizontal mirror plane before per-pixel normal distortion
  vReflProj = uReflMatrix * baseWp;

  // Layer 1: 4-wave Trochoidal Gerstner vertex displacement (1:1 twin of physics.js evalGerstnerWave!)
  float calmMul = 1.0 - clamp(uCalm, 0.0, 1.0) * 0.62;
  float rainMul = 1.0 + clamp(uRain, 0.0, 1.0) * 0.62;
  float freezeAtten = 1.0 - smoothstep(0.0, 0.72, clamp(uFreeze, 0.0, 1.0));
  float shoreAtten = smoothstep(0.45, 5.5, max(0.0, aShore));
  float env = calmMul * rainMul * freezeAtten * shoreAtten * uWaveScale * (1.0 - uIsPond) * (0.72 + 0.34 * max(0.0, uWindStrength));

  vec3 disp = vec3(0.0);
  vec2 gGrad = vec2(0.0);
  if (env > 1e-4) {
    vec2 p = baseWp.xz;
    // Wave 0: primary wind swell (lambda = 16.0 m)
    {
      vec2 d = vec2(0.84, 0.54);
      float a = 0.044 * env;
      float ph = 0.3927 * dot(d, p) - 1.335 * uTime;
      float s = sin(ph), c = cos(ph);
      disp.x += 0.42 * a * d.x * c;
      disp.y += a * s;
      disp.z += 0.42 * a * d.y * c;
      gGrad += d * (0.3927 * a * c);
    }
    // Wave 1: secondary oblique swell (lambda = 10.6 m)
    {
      vec2 d = vec2(0.48, 0.877);
      float a = 0.030 * env;
      float ph = 0.5928 * dot(d, p) - 1.640 * uTime;
      float s = sin(ph), c = cos(ph);
      disp.x += 0.38 * a * d.x * c;
      disp.y += a * s;
      disp.z += 0.38 * a * d.y * c;
      gGrad += d * (0.5928 * a * c);
    }
    // Wave 2: cross-wind chop (lambda = 7.2 m)
    {
      vec2 d = vec2(0.951, -0.309);
      float a = 0.019 * env;
      float ph = 0.8727 * dot(d, p) - 1.990 * uTime;
      float s = sin(ph), c = cos(ph);
      disp.x += 0.32 * a * d.x * c;
      disp.y += a * s;
      disp.z += 0.32 * a * d.y * c;
      gGrad += d * (0.8727 * a * c);
    }
    // Wave 3: short wind wavelet (lambda = 4.8 m)
    {
      vec2 d = vec2(-0.26, 0.966);
      float a = 0.012 * env;
      float ph = 1.3090 * dot(d, p) - 2.437 * uTime;
      float s = sin(ph), c = cos(ph);
      disp.x += 0.26 * a * d.x * c;
      disp.y += a * s;
      disp.z += 0.26 * a * d.y * c;
      gGrad += d * (1.3090 * a * c);
    }
  }

  vec4 wp = vec4(baseWp.xyz + disp, 1.0);
  vWorld = wp.xyz;
  vGerstnerGrad = gGrad;
  vGerstnerH = disp.y;
  vDepth = aDepth;
  vShore = aShore;
  vFade = aFade;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

// Layer 2, the local waves (boats, oars, rain, taps), is a sliding wave grid: see ripple-sim.js.
// The liquid part of the shader comes in two versions: the original one below, which Bungalow Lake City keeps, and the
// surface of Dream Lake City (lake-surface.js). They share the head, the winter ice and the closing fog and alpha.
const LAKE_HEAD = /* glsl */`
precision highp float;
varying vec3 vWorld;
varying float vPlaneY;
varying vec4 vReflProj;
varying float vDepth;
varying float vShore;
varying float vFade;
varying vec2 vGerstnerGrad;

uniform float uTime;
uniform float uRain;
uniform float uFreeze;
uniform float uDiwali;
uniform float uUsePlanar;
uniform float uPlanarMix;
uniform float uReflPlaneY;
uniform float uOpacity;
uniform float uCalm;
uniform float uGlacial;
uniform float uIsPond;
uniform vec2 uFlowDir;
uniform vec2 uWindDir;
uniform float uGustPhase;
uniform sampler2D uReflTex;
uniform sampler2D uDepthTex;
uniform sampler2D uUnderTex;
uniform sampler2D uRippleTex;
uniform float uHasRipple;
uniform vec2 uRippleOrigin;
uniform float uRippleSize;
uniform vec2 uRippleTexel;
uniform float uHasDepth;
uniform float uHasUnder;
uniform vec2 uInvRes;
uniform vec2 uDepthRes;
uniform float uCamNear;
uniform float uCamFar;
uniform vec3 uShallowCol;
uniform vec3 uDeepCol;
uniform vec3 uSigmaAbs;
uniform vec3 uScatterCol;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uSunIntensity;
uniform vec3 uSkyAmbient;
uniform vec3 uFogCol;
uniform float uFogDensity;

const float WATER_IOR = 1.333;
const float WATER_F0  = 0.0204; // ((1.333 - 1.0) / (1.333 + 1.0))^2

float linearizeDepth(float d, float nearZ, float farZ) {
  float z = d * 2.0 - 1.0;
  return (2.0 * nearZ * farZ) / max(1e-4, farZ + nearZ - z * (farZ - nearZ));
}

float h2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 h22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x),
             mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y);
}

// Fast 1-pass exact-bisector 2D Voronoi edge-distance for Lake Baikal / glacier pressure cracks & frost veins
float iceCrack(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  vec2 r1 = vec2(0.0), r2 = vec2(1.0, 0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = 0.12 + 0.76 * h22(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) {
        d2 = d1; r2 = r1;
        d1 = d;  r1 = r;
      } else if (d < d2) {
        d2 = d;  r2 = r;
      }
    }
  }
  vec2 diff = r2 - r1;
  float dl = max(length(diff), 1e-4);
  return dot(0.5 * (r1 + r2), diff / dl);
}

// Wind-aligned domain-warped sastrugi snow-drift height field for sculpted winter glacier dunes
float snowDriftH(vec2 p, vec2 wn, vec2 wpPerp) {
  vec2 uv = vec2(dot(p, wn) * 0.042, dot(p, wpPerp) * 0.115);
  vec2 warp = vec2(n2(uv * 1.4 + vec2(2.3, -1.7)), n2(uv * 1.4 + vec2(-3.1, 4.9))) * 0.65;
  float dune1 = n2(uv + warp);
  float dune2 = n2(uv * vec2(2.3, 3.1) - warp * 0.6 + vec2(5.1, 1.9));
  float ridge = pow(clamp(dune1 * 0.64 + dune2 * 0.36, 1e-4, 1.0), 1.15);
  float ripple = n2(vec2(dot(p, wn) * 0.28, dot(p, wpPerp) * 0.72) + warp * 1.4) * 0.14;
  return ridge * 0.86 + ripple;
}

float rainRipples(vec2 p, float t) {
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    float sc = i == 0 ? 1.18 : (i == 1 ? 1.88 : 2.85);
    vec2 cell = floor(p * sc);
    vec2 f = fract(p * sc) - 0.5;
    float rnd = h2(cell + float(i) * 31.7);
    float age = fract(t * (1.05 + rnd * 0.55) + rnd);
    vec2 center = (vec2(h2(cell + 4.1 + float(i)), h2(cell + 9.3 + float(i))) - 0.5) * 0.42;
    float d = length(f - center);
    float front = age * 0.46;
    float ring = sin((d - front) * 62.0) * exp(-abs(d - front) * 16.5) * (1.0 - age) * smoothstep(0.015, 0.06, d);
    sum += ring * (i == 2 ? 0.55 : 0.85);
  }
  return sum;
}

`;

const LAKE_LIQUID = /* glsl */`
// 5-scale physical anisotropic alpine lake wave spectrum (tightly wind-aligned horizontal wave trains -> ZERO egg-carton polka-dots!):
//   1) Primary & secondary asymmetric trochoidal wind swells (stretched 4.5x cross-wind)
//   2) Tightly aligned oblique gravity wave trains (+/-14 deg, stretched 5.2x cross-wind -> elongated horizontal liquid ribbons!)
//   3) Medium wind-driven gravity-capillary ripples (stretched 5.8x cross-wind, smooth Nyquist rolloff past 18-85 m)
//   4) Gentle close-range tactile breeze texture (5-26 m, zero pixel sparkle)
//   5) Shore-parallel refracted lapping wavelets + glacial river rapids
float waveH(vec2 p, float t, vec2 flow, vec2 wdir, float gust, float dist, float shoreD, float glacial) {
  vec2 fp = p - flow * t;
  vec2 wn = normalize(wdir + vec2(1e-4));
  vec2 wp = vec2(-wn.y, wn.x);
  float uA = dot(fp, wn), vA = dot(fp, wp);
  // Tight +/-14 deg directional wind spread (cos 14 = 0.970, sin 14 = 0.242) prevents egg-carton bumps
  float c1U = uA * 0.970 + vA * 0.242;
  float c1V = -uA * 0.242 + vA * 0.970;
  float c2U = uA * 0.970 - vA * 0.242;
  float c2V = uA * 0.242 + vA * 0.970;
  float gBoost = 0.86 + 0.18 * sin(gust + uA * 0.045);
  // Broad low-frequency phase warp curves wave crests organically without breaking them into round dots
  float pWarp = (n2(vec2(uA * 0.11, vA * 0.045) - vec2(t * 0.05, 0.0)) - 0.5) * 1.55;
  float w = 0.0;

  // 1. Primary & secondary asymmetric trochoidal wind swells (long horizontal ridges, broad troughs)
  float sw1 = max(1e-4, sin(uA * 0.92 - t * 1.10 + sin(vA * 0.16) * 0.85 + pWarp) * 0.5 + 0.5);
  float sw2 = max(1e-4, sin(c2U * 1.38 - t * 1.45 + cos(c2V * 0.20) * 0.72 - pWarp * 0.60) * 0.5 + 0.5);
  w += pow(sw1, 1.55) * 0.34 + pow(sw2, 1.48) * 0.22;

  // 2. Elongated horizontal gravity chop (stretched ~5x cross-wind -> authentic Lake Como horizontal banding!)
  float ch1 = max(1e-4, sin(c1U * 2.55 - t * 1.95 + sin(c1V * 0.34 + t * 0.28) * 0.90 + pWarp * 0.75) * 0.5 + 0.5);
  float ch2 = max(1e-4, sin(c2U * 3.45 - t * 2.30 + cos(c2V * 0.42 - t * 0.34) * 0.80) * 0.5 + 0.5);
  w += (pow(ch1, 1.42) * 0.165 + pow(ch2, 1.38) * 0.115) * gBoost;
  w += n2(vec2(uA * 0.95, vA * 0.19) - vec2(t * 0.34, -t * 0.06)) * 0.14 * gBoost;

  // 3. Anisotropic gravity-capillary ripple bands (stretched 5.5x cross-wind, smooth Nyquist attenuation)
  float capW = 1.0 - smoothstep(18.0, 88.0, dist);
  if (capW > 0.01) {
    float cp1 = sin(uA * 4.90 - t * 2.65 + sin(vA * 0.72 - t * 0.32) * 0.85 + pWarp * 0.6) * 0.5 + 0.5;
    float cp2 = sin(c1U * 6.40 - t * 3.05 + cos(c1V * 0.92 + t * 0.38) * 0.75) * 0.5 + 0.5;
    float capAniso = cp1 * 0.048 + cp2 * 0.032 + n2(vec2(c2U * 2.25, c2V * 0.40) - vec2(t * 0.48, t * 0.10)) * 0.036;
    w += capAniso * capW * gBoost;
  }

  // 4. Subtle close-range breeze filaments (strictly stretched along crests, fading by 26 m -> zero distant shimmer)
  float micW = 1.0 - smoothstep(5.0, 26.0, dist);
  if (micW > 0.01) {
    float m1 = sin(uA * 9.2 - t * 3.45 + sin(vA * 1.45) * 0.70) * 0.5 + 0.5;
    w += m1 * 0.014 * micW;
  }
  if (shoreD < 5.2 && dist < 95.0) {
    float shEnv = (1.0 - smoothstep(0.45, 5.2, shoreD)) * smoothstep(0.0, 0.22, shoreD);
    float lap = max(1e-4, sin(shoreD * 3.5 - t * 1.85 + n2(fp * 0.75) * 2.0) * 0.5 + 0.5);
    w += pow(lap, 1.58) * 0.088 * shEnv;
  }
  if (glacial > 0.05 && dist < 130.0) {
    vec2 fd = length(flow) > 0.001 ? normalize(flow) : wn;
    vec2 fpp = vec2(-fd.y, fd.x);
    vec2 ruv = vec2(dot(p, fd) * 0.72 - t * 2.35, dot(p, fpp) * 1.35);
    float rEddy = n2(ruv) * 0.16 + n2(ruv * 2.15 + vec2(-t * 1.4, 2.7)) * 0.10;
    w += rEddy * glacial * (1.0 - smoothstep(55.0, 130.0, dist));
  }
  return w;
}

// High-contrast animated dual-layer refracted sunlight caustic web evaluated on underwater bed world XZ
float causticNet(vec2 p, float t) {
  vec2 p1 = p * 1.42 + vec2(t * 0.30, -t * 0.21);
  vec2 p2 = mat2(0.80, -0.60, 0.60, 0.80) * p * 1.96 + vec2(-t * 0.24, t * 0.32);
  vec2 w1 = p1 + vec2(sin(p1.y * 1.75 + t * 0.90), cos(p1.x * 1.65 - t * 0.82)) * 0.44;
  vec2 w2 = p2 + vec2(cos(p2.y * 1.55 - t * 0.76), sin(p2.x * 1.85 + t * 0.98)) * 0.40;
  float c1 = 1.0 - abs(n2(w1) * 2.0 - 1.0);
  float c2 = 1.0 - abs(n2(w2) * 2.0 - 1.0);
  float web1 = pow(clamp(c1 * c2 * 1.65, 1e-4, 1.0), 2.4);
  float web2 = pow(clamp(1.0 - abs(n2(w1 * 1.95 + vec2(3.7, -2.1)) - n2(w2 * 1.90 - vec2(1.4, 4.2))) * 3.0, 1e-4, 1.0), 2.2);
  return clamp(web1 * 0.85 + web2 * 0.55, 0.0, 1.45);
}

void main() {
  vec2 wp = vWorld.xz;
  float dist = length(cameraPosition - vWorld);
  vec3 L = normalize(uSunDir);

  // Physical downwelling irradiance entering water (bright ~1.0 sunny day, ~0.55 overcast,
  // ~0.35-0.55 golden/sunset, 0.015-0.05 dusk/night/aurora -> obsidian mirror at night!)
  float sunElev = smoothstep(-0.02, 0.28, L.y);
  float directTerm = pow(max(1e-4, L.y), 0.55) * sunElev;
  vec3 waterIrrad = uSunCol * uSunIntensity * directTerm * 0.85 + uSkyAmbient;
  float dayLift = smoothstep(0.05, 0.28, max(waterIrrad.r, max(waterIrrad.g, waterIrrad.b)));

  // Spatially varying wind-gust patches ("cat's paws") with continuous live open-water ripple floor (zero flat mirror puddles!)
  vec2 wn = normalize(uWindDir + vec2(1e-4));
  vec2 wpPerp = vec2(-wn.y, wn.x);
  vec2 gustUv = vec2(dot(wp, wn) * 0.018 - uTime * 0.036, dot(wp, wpPerp) * 0.034);
  float gPatchRaw = n2(gustUv) * 0.62 + n2(gustUv * 2.15 + vec2(4.3, -2.7)) * 0.38;
  float shelter = smoothstep(0.35, 7.5, vShore);
  float shoreRippleFloor = mix(0.70, 0.42, uCalm);
  float openFloor = mix(0.78, 0.42, smoothstep(0.50, 0.88, uCalm));
  float windPatch = mix(shoreRippleFloor, mix(openFloor, 2.05, smoothstep(0.14, 0.86, gPatchRaw)), shelter);
  windPatch = mix(windPatch, 0.64 + 0.42 * gPatchRaw, uCalm * 0.44);
  float windRough = clamp(0.24 + windPatch * 0.28 * (1.0 - uCalm * 0.48) + uRain * 0.26, 0.12, 0.84);

  // Distance-adaptive gradient filter keeps crisp horizontal liquid ripples up close and clean horizons
  float distAtten = 1.0 - smoothstep(38.0, 275.0, dist) * 0.64;
  float eps = mix(0.115, 0.52, clamp(dist / 185.0, 0.0, 1.0));
  float amp = mix(0.172, 0.048, uCalm) * windPatch * (1.0 + uRain * 0.42 + uGlacial * 0.52) * distAtten;
  // Local waves: slope of the sliding wave grid, the foam lying on it and the smooth lane a hull leaves.
  vec2 localGrad = vec2(0.0);
  float rippleCrest = 0.0, wakeFoam = 0.0, slick = 0.0;
  if (uHasRipple > 0.5 && uFreeze < 0.72) {
    vec2 rUv = (wp - uRippleOrigin) / max(1.0, uRippleSize);
    float rEdge = min(min(rUv.x, 1.0 - rUv.x), min(rUv.y, 1.0 - rUv.y));
    float rMask = smoothstep(0.01, 0.08, rEdge);
    if (rMask > 0.005) {
      float rL = texture2D(uRippleTex, rUv - vec2(uRippleTexel.x, 0.0)).r;
      float rR = texture2D(uRippleTex, rUv + vec2(uRippleTexel.x, 0.0)).r;
      float rD = texture2D(uRippleTex, rUv - vec2(0.0, uRippleTexel.y)).r;
      float rU = texture2D(uRippleTex, rUv + vec2(0.0, uRippleTexel.y)).r;
      vec4 rC = texture2D(uRippleTex, rUv);
      localGrad = vec2(rR - rL, rU - rD) / (2.0 * uRippleTexel.x * uRippleSize) * 1.35 * rMask;
      rippleCrest = clamp(max(0.0, rC.r) * 4.0 + length(localGrad) * 0.35 - 0.02, 0.0, 0.6) * rMask;
      wakeFoam = rC.b * rMask;
      slick = rC.a * rMask;
    }
  }
  amp *= 1.0 - 0.62 * slick;
  float h0 = waveH(wp, uTime, uFlowDir, uWindDir, uGustPhase, dist, vShore, uGlacial);
  float hx = waveH(wp + vec2(eps, 0.0), uTime, uFlowDir, uWindDir, uGustPhase, dist, vShore, uGlacial);
  float hz = waveH(wp + vec2(0.0, eps), uTime, uFlowDir, uWindDir, uGustPhase, dist, vShore, uGlacial);
  float waveCrest = clamp((h0 - 0.44) * 2.45, -1.0, 1.0);
  float troughAO = mix(0.80, 1.04, smoothstep(-0.72, 0.70, waveCrest));
  vec2 grad = vec2(hx - h0, hz - h0) / eps * amp + vGerstnerGrad * 1.35;
  grad += localGrad;
  if (uRain > 0.01 && dist < 82.0) {
    float rFade = 1.0 - smoothstep(22.0, 82.0, dist);
    float rEps = 0.035;
    float r0 = rainRipples(wp, uTime);
    float rx = rainRipples(wp + vec2(rEps, 0.0), uTime);
    float rz = rainRipples(wp + vec2(0.0, rEps), uTime);
    grad += vec2(rx - r0, rz - r0) / rEps * 0.0095 * uRain * rFade;
  }
  // Damp surface wave motion smoothly to glass-still as lake freezes into winter glacier ice
  grad *= (1.0 - smoothstep(0.0, 0.72, uFreeze));
  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = max(dot(N, V), 0.001);

  // Exact manual 2x2 projective bilinear scene-depth reconstruction at uDepthRes
  vec2 suv = clamp(gl_FragCoord.xy * uInvRes, 0.002, 0.998);
  float waterLin = max(linearizeDepth(gl_FragCoord.z, uCamNear, uCamFar), 0.05);
  float eyeAbove = max(cameraPosition.y - vWorld.y, 0.05);
  float effDepth = max(0.02, vDepth);
  float rawVertD = -1.0;
  float fgSafe = 1.0;
  if (uHasDepth > 0.5) {
    vec2 dRes = max(uDepthRes, vec2(64.0));
    vec2 invD = 1.0 / dRes;
    vec2 tc = suv * dRes - 0.5;
    vec2 baseI = floor(tc);
    vec2 frac = clamp(tc - baseI, 0.0, 1.0);
    vec2 uv00 = clamp((baseI + vec2(0.5, 0.5)) * invD, 0.002, 0.998);
    vec2 uv10 = clamp((baseI + vec2(1.5, 0.5)) * invD, 0.002, 0.998);
    vec2 uv01 = clamp((baseI + vec2(0.5, 1.5)) * invD, 0.002, 0.998);
    vec2 uv11 = clamp((baseI + vec2(1.5, 1.5)) * invD, 0.002, 0.998);
    float s00 = texture2D(uDepthTex, uv00).r;
    float s10 = texture2D(uDepthTex, uv10).r;
    float s01 = texture2D(uDepthTex, uv01).r;
    float s11 = texture2D(uDepthTex, uv11).r;
    float v00 = s00 < 0.99999 ? ((linearizeDepth(s00, uCamNear, uCamFar) - waterLin) / waterLin) * eyeAbove : -1.0;
    float v10 = s10 < 0.99999 ? ((linearizeDepth(s10, uCamNear, uCamFar) - waterLin) / waterLin) * eyeAbove : -1.0;
    float v01 = s01 < 0.99999 ? ((linearizeDepth(s01, uCamNear, uCamFar) - waterLin) / waterLin) * eyeAbove : -1.0;
    float v11 = s11 < 0.99999 ? ((linearizeDepth(s11, uCamNear, uCamFar) - waterLin) / waterLin) * eyeAbove : -1.0;
    float minV4 = min(min(v00, v10), min(v01, v11));
    if (minV4 <= 0.002) fgSafe = 0.16;
    float bw00 = (1.0 - frac.x) * (1.0 - frac.y) * step(0.0005, v00) * (1.0 - smoothstep(10.0, 22.0, v00));
    float bw10 = frac.x * (1.0 - frac.y) * step(0.0005, v10) * (1.0 - smoothstep(10.0, 22.0, v10));
    float bw01 = (1.0 - frac.x) * frac.y * step(0.0005, v01) * (1.0 - smoothstep(10.0, 22.0, v01));
    float bw11 = frac.x * frac.y * step(0.0005, v11) * (1.0 - smoothstep(10.0, 22.0, v11));
    float sumW = bw00 + bw10 + bw01 + bw11;
    if (sumW > 0.001) {
      float vertD = (max(0.0, v00) * bw00 + max(0.0, v10) * bw10 + max(0.0, v01) * bw01 + max(0.0, v11) * bw11) / sumW;
      rawVertD = vertD;
      // Exact contact depth right down to 0.0 m at shoreline & pier/stone edges (prevents hard opaque polygon steps!)
      float shallowTrust = mix(0.76, 0.97, 1.0 - smoothstep(0.08, 0.75, vertD));
      float contactW = shallowTrust * smoothstep(0.0, 0.30, sumW) * (1.0 - smoothstep(1.4, 5.2, vertD)) * (1.0 - smoothstep(38.0, 125.0, dist));
      effDepth = mix(effDepth, max(0.002, vertD), contactW);
    }
  }

  // Orientation-invariant transverse (nView3.x) + longitudinal (nLong) wave slope:
  // keeps vertical liquid reflection ribbons crisp EVEN at 0-deg grazing lake pitch!
  vec3 nView3 = (viewMatrix * vec4(N.x, 0.0, N.z, 0.0)).xyz;
  vec2 viewHoriz = vec2(V.x, V.z);
  float vhLen = length(viewHoriz);
  vec2 vFwdXZ = vhLen > 1e-4 ? (viewHoriz / vhLen) : vec2(0.0, 1.0);
  float nLong = dot(N.xz, vFwdXZ);
  float nVertRefl = nLong * mix(1.0, 0.55, clamp(V.y, 0.0, 1.0)) + nView3.y * 0.45;
  vec2 nRefrScreen = vec2(nView3.x, nView3.y + nLong * 0.35 * (1.0 - clamp(V.y, 0.0, 1.0)));

  // True Snell screen-space underwater refraction with 2-tap foreground-object bleed rejection!
  float refractScale = smoothstep(0.015, 0.22, effDepth) * clamp(effDepth * 0.022, 0.002, 0.030) * distAtten * mix(1.0, 0.54, uCalm) * fgSafe;
  vec2 refrUv = clamp(suv + nRefrScreen * refractScale, 0.002, 0.998);
  vec2 safeUv = suv;
  float safeDepth = effDepth;
  float underW = 0.0;
  if (uHasUnder > 0.5 && uHasDepth > 0.5) {
    float sRefr = texture2D(uDepthTex, refrUv).r;
    float sMid  = texture2D(uDepthTex, mix(suv, refrUv, 0.5)).r;
    float refrVertD = sRefr < 0.99999 ? ((linearizeDepth(sRefr, uCamNear, uCamFar) - waterLin) / waterLin) * eyeAbove : -1.0;
    float midVertD  = sMid  < 0.99999 ? ((linearizeDepth(sMid,  uCamNear, uCamFar) - waterLin) / waterLin) * eyeAbove : -1.0;
    if (refrVertD > 0.010 && midVertD > 0.004 && refrVertD < 26.0) {
      safeUv = refrUv;
      float rTrust = mix(0.55, 0.92, 1.0 - smoothstep(0.08, 0.75, refrVertD));
      safeDepth = mix(effDepth, refrVertD, rTrust * (1.0 - smoothstep(1.4, 5.2, refrVertD)) * (1.0 - smoothstep(38.0, 125.0, dist)));
      underW = 1.0 - smoothstep(155.0, 260.0, dist);
    } else if (rawVertD > 0.002) {
      // Above-water foreground object (boat, pier, bridge, stepping stone, boulder) at refrUv -> clean fallback to suv!
      safeUv = suv;
      safeDepth = effDepth;
      underW = 1.0 - smoothstep(155.0, 260.0, dist);
    }
  }

  // Snell refracted underwater ray & two-way Beer-Lambert RGB transmittance
  vec3 refrRay = refract(-V, N, 1.0 / WATER_IOR);
  float sin2I = max(0.0, 1.0 - ndv * ndv);
  float cosT = sqrt(max(0.08, 1.0 - sin2I / (WATER_IOR * WATER_IOR)));
  float pathLen = safeDepth / max(cosT, 0.35);
  vec3 transUp = exp(-uSigmaAbs * pathLen);
  float sunCosT = sqrt(max(0.14, 1.0 - (1.0 - max(L.y, 0.0) * max(L.y, 0.0)) / (WATER_IOR * WATER_IOR)));
  vec3 transDown = exp(-uSigmaAbs * (safeDepth / sunCosT));

  // Reconstructed underwater world bed position for refracted sunlight caustics
  vec2 bedWp = wp + refrRay.xz * (safeDepth / max(0.25, -refrRay.y));
  vec3 scatterTerm = uScatterCol * waterIrrad * (1.0 - transUp);

  float caustMask = smoothstep(0.06, 0.34, L.y) * uSunIntensity * (1.0 - uRain * 0.72)
                  * smoothstep(0.025, 0.14, safeDepth) * (1.0 - smoothstep(0.65, 1.65, safeDepth))
                  * (1.0 - uGlacial * 0.72) * (1.0 - smoothstep(28.0, 72.0, dist));
  float caust = caustMask > 0.008 ? causticNet(bedWp, uTime) : 0.0;

  // Fallback lit procedural alpine river-stone bed when sceneDepthRT is unavailable or far on horizon
  float bedGrain = 0.80 + 0.36 * n2(bedWp * 1.65);
  vec3 procBed = vec3(0.17, 0.17, 0.14) * bedGrain * waterIrrad * transDown;
  if (caust > 0.001) procBed += uSunCol * transDown * caust * caustMask * 0.22;
  vec3 bodyProc = procBed * transUp + scatterTerm;

  vec3 waterBody = bodyProc;
  if (underW > 0.001) {
    vec3 underCol = texture2D(uUnderTex, safeUv).rgb;
    // Wet submerged stone/sand darkening + physically faithful two-way Beer-Lambert attenuation
    vec3 transBed = transUp * mix(vec3(0.56), transDown, 0.72);
    vec3 bodyRefr = underCol * transBed;
    if (caust > 0.001) {
      // Gentle shallow-water sunlight caustics strictly near shores, cobbles & koi ponds (zero mid-lake sparkle speckle!)
      bodyRefr += (underCol * 0.75 + vec3(0.10, 0.11, 0.08)) * uSunCol * transDown * transUp * caust * caustMask * 0.56;
    }
    // At dusk/night/aurora, restrain bright shore floodlights on submerged sand so night water reads obsidian-navy
    bodyRefr *= mix(0.32, 1.0, dayLift);
    bodyRefr += scatterTerm;
    waterBody = mix(bodyProc, bodyRefr, underW);
  }

  // Interlaken glacial rock-flour volume streaks & rapid white froth (Fiume Aare — physically lit!)
  if (uGlacial > 0.01) {
    vec2 fdir = length(uFlowDir) > 0.001 ? normalize(uFlowDir) : vec2(1.0, 0.0);
    vec2 fperp = vec2(-fdir.y, fdir.x);
    vec2 fuv = vec2(dot(wp, fdir) * 0.11 - uTime * 0.96, dot(wp, fperp) * 0.58);
    float streak1 = n2(fuv);
    float streak2 = n2(fuv * vec2(1.95, 2.45) + vec2(-uTime * 0.68, 3.7));
    float milky = smoothstep(0.28, 0.84, streak1 * 0.56 + streak2 * 0.44);
    float rapid = pow(max(1e-4, smoothstep(0.68, 0.94, streak1 * streak2 * 1.44)), 1.9);
    vec3 flourTint = vec3(0.085, 0.255, 0.255) * waterIrrad;
    vec3 rapidCol  = vec3(0.76, 0.82, 0.84) * waterIrrad;
    waterBody = mix(waterBody, max(waterBody * 0.80, flourTint), milky * 0.46 * uGlacial);
    waterBody = mix(waterBody, rapidCol, rapid * 0.52 * uGlacial);
  }

  // Subtle physical wave-trough darkening & thin-crest backlit emerald subsurface translucency!
  waterBody *= mix(1.0, troughAO, (1.0 - uIsPond * 0.5) * (1.0 - uGlacial * 0.5));
  if (uGlacial < 0.25 && uIsPond < 0.5) {
    float sssBack = pow(clamp(dot(V, normalize(-L + N * 0.45)), 0.0, 1.0), 4.5);
    float sssMask = smoothstep(0.08, 0.68, waveCrest) * smoothstep(0.45, 2.4, safeDepth)
                  * smoothstep(0.03, 0.26, L.y) * (1.0 - uRain * 0.65) * distAtten;
    waterBody += vec3(0.018, 0.095, 0.088) * uSunCol * uSunIntensity * sssBack * sssMask * 0.34;
  }

  // Analytic sky reflection (+ grounded horizon tree-canopy silhouette for non-planar distant ponds)
  // + oblique-clipped HalfFloat planar mirror reflection with multi-tap anisotropic wind-rippled breakup!
  float lowSun = smoothstep(0.34, 0.05, L.y) * smoothstep(-0.02, 0.04, L.y);
  vec3 R = reflect(-V, N);
  float ry = clamp(R.y, 0.0, 1.0);
  vec3 skyRefl = mix(uSkyHorizon * mix(0.72, 0.62, lowSun), uSkyZenith, pow(max(1e-4, ry), 0.46));
  if (uUsePlanar < 0.5) {
    float canopyBand = 1.0 - smoothstep(0.03, 0.24, ry);
    float canopyVar = 0.78 + 0.44 * n2(vec2(atan(R.z, R.x) * 4.5, 1.7));
    vec3 canopyCol = vec3(0.055, 0.095, 0.052) * canopyVar * clamp(waterIrrad * 1.15 + uSkyAmbient * 0.5, vec3(0.008), vec3(1.0));
    // Warm architectural palace & diya horizon bounce on small canals/rills at twilight & Diwali
    vec3 warmBounce = vec3(0.46, 0.25, 0.08) * (0.28 + 0.72 * canopyVar) * (1.0 - dayLift) * (0.38 + uDiwali * 0.72);
    skyRefl = mix(skyRefl, canopyCol + warmBounce, canopyBand * 0.72);
  }
  vec3 reflCol = skyRefl;
  float planeOk = 1.0 - smoothstep(0.05, 0.14, abs(vPlaneY - uReflPlaneY));
  if (uUsePlanar > 0.5 && planeOk > 0.01 && vReflProj.w > 0.001) {
    vec2 ruv = vReflProj.xy / vReflProj.w * 0.5 + 0.5;
    float rAmp = mix(1.22, 0.52, uCalm) * distAtten * (1.0 + uGlacial * 0.44);
    // Anisotropic wave-slope refraction slices mirror reflections into silky horizontal liquid bands!
    ruv.x += nView3.x * 0.056 * rAmp;
    ruv.y += (nVertRefl * 0.145 + abs(nVertRefl) * 0.050) * rAmp;
    vec2 edge = smoothstep(0.0, 0.028, ruv) * (1.0 - smoothstep(0.972, 1.0, ruv));
    vec2 rCl = clamp(ruv, 0.002, 0.998);
    vec3 planar = texture2D(uReflTex, rCl).rgb;
    float nightShimmer = clamp((1.0 - dayLift) + uDiwali * 0.45, 0.0, 1.0);
    // Multi-tap anisotropic reflection filter: breaks flat sky puddles into soft velvety horizontal liquid stripes
    // in daylight & golden hour, while preserving broken golden lamp/diya columns at dusk/night/Diwali!
    float vSpread = (0.010 + windRough * 0.022 + abs(nVertRefl) * 0.032) * rAmp;
    float hSpread = (0.003 + windRough * 0.006) * rAmp * dayLift;
    vec3 pUp = texture2D(uReflTex, clamp(rCl + vec2(hSpread, vSpread), 0.002, 0.998)).rgb;
    vec3 pDn = texture2D(uReflTex, clamp(rCl - vec2(hSpread, vSpread * 1.28), 0.002, 0.998)).rgb;
    vec3 pSoft = planar * 0.42 + (pUp + pDn) * 0.29;
    if (nightShimmer > 0.12) {
      vec3 pStreak = planar * 0.50 + max(planar, max(pUp, pDn)) * 0.22 + (pUp + pDn) * 0.14;
      float warmPeak = smoothstep(0.28, 1.15, max(pStreak.r, pStreak.g));
      vec3 pNight = mix(pSoft, pStreak * (1.0 + uDiwali * 0.24 * warmPeak), 0.45 + 0.55 * warmPeak);
      planar = mix(pSoft, pNight, nightShimmer);
    } else {
      planar = mix(planar, pSoft, clamp(0.38 + windRough * 0.72, 0.38, 0.95));
    }
    // Strong anti-glare HDR roll-off on bright Preetham golden-hour/daylight sky mirror pixels (zero white/chrome sky puddles!)
    float hdrKnee = mix(2.35, mix(0.72, 0.44, lowSun), dayLift);
    float hdrSlope = mix(0.22, mix(0.72, 1.22, lowSun), dayLift);
    planar = planar / (1.0 + max(vec3(0.0), planar - vec3(hdrKnee)) * hdrSlope);
    float pLum = dot(planar, vec3(0.2126, 0.7152, 0.0722));
    planar *= mix(1.0, 0.60, lowSun * dayLift * (1.0 - uDiwali * 0.65) * smoothstep(0.24, 0.78, pLum));
    planar *= mix(1.0, 0.84, (1.0 - lowSun) * dayLift * smoothstep(0.55, 1.05, pLum));
    // Physical wave-normal zenith-vs-horizon elevation modulation breaks uniform cloudless sky reflections
    // into alive horizontal rippled lake bands instead of flat smooth mirror polygons!
    float rTilt = clamp(nVertRefl * 5.2, -1.0, 1.0);
    float skyLike = smoothstep(0.18, 0.56, pLum) * dayLift * (1.0 - uIsPond * 0.45);
    planar *= mix(1.0, mix(0.70, 1.16, smoothstep(-0.75, 0.75, -rTilt)), 0.28 + 0.42 * skyLike);
    vec3 skySteered = mix(skyRefl * 0.86, planar, 1.0 - skyLike * 0.26 * (1.0 - uCalm * 0.45));
    reflCol = mix(skyRefl, skySteered, edge.x * edge.y * uPlanarMix * planeOk);
  }
  // Real Lake Como / Lake Brienz "cat's paw" & wave-face reflection contrast:
  // camera-facing wave fronts expose deep rich alpine water while tilted wave backs catch soft broken sky/mountain tints!
  float gustMatte = clamp((windPatch - 0.46) * 0.38, 0.0, 0.46);
  vec3 deepWindSky = mix(uSkyHorizon * 0.50, uSkyZenith * 0.76, 0.64);
  reflCol = mix(reflCol, deepWindSky, gustMatte * dayLift);
  reflCol *= mix(0.80, 1.04, smoothstep(-0.70, 0.68, waveCrest));
  reflCol *= mix(0.92 + uDiwali * 0.12, mix(0.82, 0.68, lowSun), dayLift);

  // Energy-conserving rough-surface Schlick Fresnel + wave-front water-depth exposure:
  // camera-facing slopes lower local Fresnel to reveal rich deep alpine water, eliminating the flat glass-mirror look!
  float overcastAmt = clamp(max(uRain, smoothstep(0.36, 0.22, uSunIntensity) * smoothstep(0.18, 0.36, uSkyAmbient.b)), 0.0, 1.0);
  float fresRaw = WATER_F0 + (1.0 - WATER_F0) * pow(max(1e-4, 1.0 - ndv), 5.0);
  float fresRoughAtten = 1.0 - windRough * 0.36 * (1.0 - ndv) * dayLift;
  float frontSlope = clamp(nLong * 3.2, -1.0, 1.0);
  float waveFaceFres = mix(1.12, 0.56, smoothstep(-0.65, 0.65, frontSlope) * dayLift * (1.0 - uIsPond * 0.5));
  float duskMirrorBoost = (1.0 - dayLift) * (1.0 - overcastAmt) * (1.0 - uGlacial) * (0.30 + uDiwali * 0.08);
  float baseLakeCap = mix(0.38, 0.29, lowSun);
  float lakeMaxFres = mix(mix(baseLakeCap, 0.38, overcastAmt), 0.30, uGlacial) + duskMirrorBoost;
  float maxFres = uIsPond > 0.5 ? mix(0.48 + duskMirrorBoost * 0.65, 0.42, overcastAmt) : lakeMaxFres;
  float fres = clamp(fresRaw * fresRoughAtten * waveFaceFres, WATER_F0, maxFres);
  fres *= mix(0.48, 1.0, smoothstep(0.0, 0.14, safeDepth));
  // Subtle interactive ripple-crest specular catch so boat wakes & clicked ripples read crisp even in calm shade
  vec3 col = mix(waterBody, reflCol, fres);
  if (rippleCrest > 0.02) {
    col += mix(uSkyHorizon, vec3(0.92, 0.78, 0.54), uDiwali * (1.0 - dayLift)) * rippleCrest * 0.10 * mix(0.35, 0.75, dayLift);
  }

  // Silky Smith-masked Toksvig-AA GGX liquid sun sheen (100% confetti-free velvety warm sun path!)
  vec3 dNdx = dFdx(N);
  vec3 dNdy = dFdy(N);
  float nVar = min(dot(dNdx, dNdx) + dot(dNdy, dNdy), 0.64);
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float ndl = max(dot(N, L), 0.0);
  float specF = WATER_F0 + (1.0 - WATER_F0) * pow(max(1e-4, 1.0 - max(dot(H, V), 0.0)), 5.0);
  float baseRough = mix(0.245, 0.185, uCalm) + uRain * 0.08;
  float rSpec = clamp(sqrt(baseRough * baseRough + nVar * 10.5 + clamp(dist / 220.0, 0.0, 0.28) * 0.06), 0.165, 0.66);
  float a2S = rSpec * rSpec;
  float denS = ndh * ndh * (a2S - 1.0) + 1.0;
  float Dggx = a2S / max(1e-4, 3.14159265 * denS * denS);
  // Smith geometric shadowing-masking keeps golden-hour wave troughs rich & dark
  float kSm = rSpec * 0.5;
  float gV = ndv / max(1e-4, ndv * (1.0 - kSm) + kSm);
  float gL = ndl / max(1e-4, ndl * (1.0 - kSm) + kSm);
  float gSmith = gV * gL;
  float goldenSpecAtten = mix(1.0, 0.34, lowSun);
  float glintRaw = Dggx * gSmith * specF * ndl * 0.095 * goldenSpecAtten * smoothstep(-0.15, 0.60, waveCrest);
  float sunGlitter = glintRaw / (1.0 + glintRaw * 1.45);
  col += uSunCol * sunGlitter * smoothstep(-0.02, 0.14, L.y) * uSunIntensity * (1.0 - uRain * 0.68);

  // Organic domain-warped frothy lacy shore, pier/rock contact, lapping wavelets & subtle open-water Langmuir wind streaks
  vec2 fWp = wp - uFlowDir * uTime * 0.45;
  vec2 fWarp = vec2(n2(fWp * 0.92 + uTime * 0.14), n2(fWp * 0.92 - uTime * 0.11 + 7.3)) * 0.62;
  float fCell1 = n2((fWp + fWarp) * 2.6 + uTime * 0.15);
  float fCell2 = n2((fWp - fWarp * 0.7) * 6.2 - uTime * 0.21);
  float lacy = smoothstep(0.40, 0.80, fCell1 * 0.58 + fCell2 * 0.42);
  float lacyFine = smoothstep(0.48, 0.84, fCell2);
  float foamDist = 1.0 - smoothstep(42.0, 120.0, dist);
  float depthContact = (1.0 - smoothstep(0.015, 0.22, safeDepth)) * smoothstep(0.006, 0.045, safeDepth) * (0.30 + 0.70 * lacy);
  float shoreEdge = (1.0 - smoothstep(0.0, (0.36 + uGlacial * 0.78) * (0.50 + 0.88 * fCell1), vShore)) * lacy * (0.34 + uGlacial * 0.36) * foamDist;
  float lapWave = pow(max(1e-4, sin(vShore * 3.1 - uTime * 1.75 + fCell1 * 3.4)), 6.0)
                * (1.0 - smoothstep(0.35, 3.4, vShore)) * smoothstep(0.06, 0.40, vShore) * (1.0 - uGlacial) * (0.24 + 0.52 * lacyFine) * foamDist;
  float langmuirUv = dot(wp, wpPerp) * 0.26 + sin(dot(wp, wn) * 0.08 - uTime * 0.14) * 0.85;
  float langmuir = pow(max(1e-4, n2(vec2(dot(wp, wn) * 0.045 - uTime * 0.06, langmuirUv))), 4.5)
                 * smoothstep(4.5, 16.0, vShore) * smoothstep(0.85, 1.85, windPatch) * (1.0 - uCalm) * (1.0 - uIsPond) * foamDist * 0.16;
  float foam = clamp(max(depthContact * 0.58, shoreEdge) + lapWave * 0.40 + langmuir, 0.0, 0.82);
  // White water from a hull or a blade: a sheet where it is dense, breaking into cells and streaks as it thins out.
  if (wakeFoam > 0.004) {
    float cells = n2((wp + fWarp * 0.8) * 1.55 + 3.1) * 0.46 + fCell1 * 0.30 + fCell2 * 0.24;
    float sheet = smoothstep(1.02 - wakeFoam * 1.05, 1.30 - wakeFoam * 0.80, cells + 0.28);
    foam = max(foam, sheet * smoothstep(0.004, 0.10, wakeFoam) * (0.42 + 0.58 * wakeFoam) * 1.45);
  }
  vec3 foamCol = mix(vec3(0.76, 0.80, 0.82), uSkyHorizon, 0.22) * clamp(waterIrrad * 1.04 + vec3(0.025), vec3(0.025), vec3(1.06));
  col = mix(col, foamCol, foam * 0.52);

`;

const LAKE_CLOSE = /* glsl */`
  // ---- Per-Lake Winter Glacier Snow & Translucent White Ice Layer (0 cost when uFreeze <= 0.005) ----
  float freezeFront = 0.0;
  if (uFreeze > 0.005) {
    // Organic shoreline-inward + frost-island freeze progression during live 0 -> 1 transition
    float frostPatchN = n2(wp * 0.048 + vec2(3.7, -2.1)) * 0.62 + n2(wp * 0.14 - vec2(1.9, 4.3)) * 0.38;
    float shoreDelay = clamp(smoothstep(0.0, 42.0, vShore) * 0.72 + frostPatchN * 0.28, 0.0, 1.0);
    freezeFront = smoothstep(0.0, 1.0, uFreeze * 1.45 - shoreDelay * 0.45);

    if (freezeFront > 0.001) {
      // Physically scaled winter glacier irradiance matching Three.js PBR white villas under AgX (zero grey mud, <2% clip!)
      float isAuroraNight = 1.0 - dayLift;
      vec3 skyHemi = mix(uSkyAmbient, uSkyHorizon * 0.58 + uSkyZenith * 0.42, 0.36) * 1.48;
      // Diffuse arctic starlight & emerald-cyan Aurora hemisphere bounce (strictly 0.0 mirror reflection on snow drifts!)
      vec3 arcticNightFill = (uSkyHorizon * 1.65 + uSkyZenith * 0.65 + uSunCol * 0.075 + vec3(0.055, 0.088, 0.128)) * isAuroraNight;
      float sunElevIce = smoothstep(-0.02, 0.15, L.y);
      vec3 snowSunCol = mix(uSunCol, vec3(0.98, 0.96, 0.94), 0.36);
      vec3 iceIrrad = snowSunCol * uSunIntensity * mix(0.62, 1.35, sunElevIce) * smoothstep(-0.02, 0.12, L.y) * (1.0 - uRain * 0.45) + skyHemi + arcticNightFill;

      // 1. Deep translucent glacial ice slab base (luminous pale glacier cyan-white near shores -> deep alpine glacier sapphire-blue in basins)
      vec3 iceRefr = refract(-V, vec3(0.0, 1.0, 0.0), 1.0 / 1.309);
      float iceDepthF = smoothstep(0.22, 4.4, safeDepth) * smoothstep(0.4, 15.0, vShore);
      float iceCloud = n2(wp * 0.16 + iceRefr.xz * 0.34) * 0.58 + n2(wp * 0.48 - vec2(2.1, 3.4)) * 0.42;
      float iceBubbles = smoothstep(0.54, 0.86, n2(wp * 0.85 + iceRefr.xz * 0.18));
      vec3 glacierIceAlb = mix(vec3(0.58, 0.76, 0.85), vec3(0.26, 0.50, 0.72), iceDepthF * (0.70 + 0.30 * (1.0 - iceCloud)));
      glacierIceAlb = mix(glacierIceAlb, vec3(0.76, 0.86, 0.92), smoothstep(0.52, 0.86, iceCloud) * 0.32 + iceBubbles * 0.16);
      vec3 glacierIce = glacierIceAlb * iceIrrad;

      // 2. 3D Parallax-layered jagged Baikal/Glacier pressure cracks & crystalline frost veins (organic domain-warped faults!)
      float crackDistFade = 1.0 - smoothstep(85.0, 290.0, dist);
      float fineDistFade  = 1.0 - smoothstep(30.0, 125.0, dist);
      vec2 crackWarp1 = vec2(n2(wp * 0.095 + vec2(1.4, -2.8)) - 0.5, n2(wp * 0.095 + vec2(-5.2, 3.7)) - 0.5) * 0.82;
      vec2 crackWarp2 = vec2(n2(wp * 0.31 + vec2(7.1, -4.3)) - 0.5, n2(wp * 0.31 + vec2(-2.9, 6.4)) - 0.5) * 0.30;
      vec2 cw = crackWarp1 + crackWarp2;
      float cMainSurf = iceCrack(wp * 0.082 + cw * 0.65);
      float cMainDeep = iceCrack(wp * 0.082 + cw * 0.65 + iceRefr.xz * 0.055);
      float cSecSurf  = iceCrack(wp * 0.175 + cw);
      float cSecDeep  = iceCrack(wp * 0.175 + cw + iceRefr.xz * 0.036);
      float cFine     = iceCrack(wp * 0.42 + cw * 1.45);
      float crackGate = smoothstep(0.28, 0.74, n2(wp * 0.055 + vec2(-3.4, 2.2)));
      float surfMain = (1.0 - smoothstep(0.005, 0.024 + dist * 0.00028, cMainSurf)) * crackDistFade;
      float deepMain = (1.0 - smoothstep(0.010, 0.068 + dist * 0.00048, cMainDeep)) * crackDistFade;
      float surfSec  = (1.0 - smoothstep(0.005, 0.022 + dist * 0.00026, cSecSurf)) * crackDistFade * (0.45 + 0.55 * crackGate);
      float deepSec  = (1.0 - smoothstep(0.010, 0.056 + dist * 0.00042, cSecDeep)) * crackDistFade * (0.45 + 0.55 * crackGate);
      float fineCrack = (1.0 - smoothstep(0.004, 0.020 + dist * 0.00032, cFine)) * fineDistFade * 0.55;
      vec3 deepCrackCol = vec3(0.40, 0.78, 0.94) * iceIrrad * 1.28;
      vec3 surfCrackCol = vec3(0.88, 0.94, 0.98) * iceIrrad * 1.22;
      glacierIce = mix(glacierIce, deepCrackCol, clamp(deepMain * 0.72 + deepSec * 0.45, 0.0, 0.85));
      glacierIce = mix(glacierIce, surfCrackCol, clamp(surfMain * 0.88 + surfSec * 0.58 + fineCrack * 0.48, 0.0, 0.94));

      // Soft frosted sheen on exposed wind-scoured glacier ice patches (capped <= 0.18, never glossy mirror!)
      vec3 iceRefl = mix(reflCol, skyRefl * 0.90, 0.54) * mix(0.85, 0.94, dayLift);
      float fresIce = clamp(WATER_F0 + (0.18 - WATER_F0) * pow(max(1e-4, 1.0 - max(V.y, 0.001)), 4.0), 0.015, 0.18);
      glacierIce = mix(glacierIce, iceRefl, fresIce);

      // 3. Wind-sculpted matte white powder snow drifts (sastrugi) & hoarfrost blanket (~70-78% lake coverage,
      //    leaving sweeping natural wind-scoured windows of pale frosted glacier blue-white ice & pressure cracks!)
      float sEps = mix(0.24, 0.85, clamp(dist / 220.0, 0.0, 1.0));
      float sH0 = snowDriftH(wp, wn, wpPerp);
      float sHx = snowDriftH(wp + vec2(sEps, 0.0), wn, wpPerp);
      float sHz = snowDriftH(wp + vec2(0.0, sEps), wn, wpPerp);
      float sSlopeAmp = 2.45 * (1.0 - smoothstep(90.0, 340.0, dist) * 0.52);
      vec3 snowN = normalize(vec3(-(sHx - sH0) / sEps * sSlopeAmp, 1.0, -(sHz - sH0) / sEps * sSlopeAmp));

      vec2 bankUv = vec2(dot(wp, wn) * 0.014, dot(wp, wpPerp) * 0.028);
      vec2 bankWarp = vec2(n2(bankUv * 1.6 + vec2(3.1, -1.9)), n2(bankUv * 1.6 + vec2(-2.4, 5.3))) * 0.55;
      float bankN = n2(bankUv + bankWarp + vec2(1.7, -3.2)) * 0.62 + n2(bankUv * 2.2 - bankWarp * 0.4 + vec2(-4.1, 2.8)) * 0.38;
      float shoreSnow = 1.0 - smoothstep(0.0, 3.8, vShore);
      float edgeSnow = 1.0 - smoothstep(0.0, 0.45, safeDepth);
      float snowCover = clamp(smoothstep(0.41, 0.67, bankN * 0.68 + sH0 * 0.42) + max(shoreSnow, edgeSnow * 0.85), 0.0, 1.0);

      // Strictly calibrated matte powder snow albedo [0.72, 0.82] linear with sculpted 3D sastrugi shadows & gentle highlight rolloff
      float ndlSnow = max(dot(snowN, L), 0.0);
      float wrapNdl = clamp((dot(snowN, L) + 0.34) / 1.34, 0.0, 1.0);
      float snowSunVis = smoothstep(-0.02, 0.14, L.y) * uSunIntensity * (1.0 - uRain * 0.50);
      vec3 snowAlbedo = mix(vec3(0.72, 0.76, 0.81), vec3(0.80, 0.81, 0.82), smoothstep(0.28, 0.76, sH0));
      float auroraDriftShade = 0.86 + 0.24 * max(dot(snowN, normalize(vec3(0.18, 0.62, -0.76))), 0.0);
      vec3 coolShadow = snowAlbedo * (skyHemi * vec3(0.86, 0.95, 1.12) + arcticNightFill * 1.45 * auroraDriftShade) * mix(0.76, 1.08, sH0);
      vec3 warmSunlit = coolShadow + snowAlbedo * snowSunCol * snowSunVis * mix(0.95, 1.68, wrapNdl);
      float ridgeLit = smoothstep(0.04, 0.72, wrapNdl * 0.58 + ndlSnow * 0.42);
      vec3 snowCol = mix(coolShadow, warmSunlit, ridgeLit);
      snowCol = snowCol / (1.0 + max(vec3(0.0), snowCol - vec3(1.55)) * 0.48);

      // Sparse, smooth view-modulated distance-attenuated frost crystal micro-glint on sunlit snow (0 mirror reflection!)
      float sparkFade = (1.0 - smoothstep(6.0, 36.0, dist)) * snowSunVis * snowCover;
      if (sparkFade > 0.01) {
        vec2 spCell = floor(wp * 9.5);
        vec2 spRnd = h22(spCell);
        vec2 spDir = normalize(spRnd * 2.0 - 1.0 + vec2(1e-4));
        float viewPhase = pow(max(1e-4, 0.5 + 0.5 * sin(dot(V.xz, spDir) * 14.0 + spRnd.y * 6.283185)), 10.0);
        float spark = step(0.965, spRnd.x) * viewPhase * smoothstep(0.18, 0.72, wrapNdl);
        snowCol += snowSunCol * spark * sparkFade * 0.55;
      }

      vec3 frozenCol = mix(glacierIce, snowCol, snowCover);
      float frostRim = smoothstep(0.14, 0.42, snowCover) * (1.0 - smoothstep(0.42, 0.72, snowCover));
      frozenCol = mix(frozenCol, snowCol * 0.98 + vec3(0.04, 0.07, 0.09) * iceIrrad, frostRim * 0.42);
      col = mix(col, frozenCol, freezeFront);
    }
  }

  // Height-aware exponential distance fog matching viewer Environment.fog
  float fogF = 1.0 - exp(-(uFogDensity * dist) * (uFogDensity * dist));
  col = mix(col, uFogCol, clamp(fogF, 0.0, 0.92));

  // Anti-ghosting alpha: smooth 8.5 cm capillary wet-edge feather over pebbles & shore, opaque snow/ice when frozen!
  float opticalOpaque = 1.0 - dot(transUp, vec3(0.25, 0.45, 0.30));
  float alphaFallback = mix(uOpacity * 0.38, uOpacity, clamp(smoothstep(0.03, 0.62, effDepth) * 0.65 + opticalOpaque * 0.45, 0.0, 1.0));
  alphaFallback = clamp(alphaFallback + fres * 0.36 + foam * 0.24, uOpacity * 0.32, 0.985);
  float alphaRefr = smoothstep(0.0, 0.085, safeDepth);
  float fadeClamped = clamp(vFade, 0.0, 1.0);
  float alphaLiquid = mix(alphaFallback, alphaRefr, underW) * fadeClamped;
  float alphaIce = smoothstep(0.0, 0.006, safeDepth) * fadeClamped;
  float alphaFrozen = mix(alphaIce, fadeClamped, smoothstep(0.18, 0.72, freezeFront));
  float alpha = mix(alphaLiquid, alphaFrozen, freezeFront);
  if (freezeFront > 0.01) {
    alpha = max(alpha, freezeFront * smoothstep(-0.02, 0.008, safeDepth) * fadeClamped);
  }
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(col, alpha);
}`;
const LAKE_FRAG = LAKE_HEAD + LAKE_LIQUID + LAKE_CLOSE;
// Dream: after sunset the ice takes the same dim light as the snow on its banks (the shared version lifts it for the eye).
const DREAM_LAKE_CLOSE = LAKE_CLOSE.replace('* isAuroraNight;', '* isAuroraNight * 0.24;').replace('uSkyZenith * 0.42, 0.36) * 1.48;', 'uSkyZenith * 0.42, 0.36) * mix(0.62, 1.48, dayLift);');
const DREAM_LAKE_FRAG = LAKE_HEAD + GLSL_WIND_GUST_FN + LAKE_SURFACE_FRAG + DREAM_LAKE_CLOSE;

const WATERFALL_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNorm;
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform float uCitySnow;
void main() {
  vUv = uv;
  vec3 pos = position;
  float drop = 1.0 - clamp(uv.y, 0.0, 1.0);
  float fluid = 1.0 - smoothstep(0.45, 0.85, uCitySnow);
  // Subtle real aerodynamic sheet flutter & breeze drift building downward under gravity
  float wave = sin(drop * 9.0 - uTime * 7.2 + uv.x * 6.5) * 0.042 * drop * drop * fluid;
  pos.z += wave;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vec2 wd = normalize(uWindDir + vec2(1e-4));
  wp.xz += wd * (0.065 * uWindStrength * drop * drop * fluid);
  vWorld = wp.xyz;
  vNorm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const WATERFALL_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNorm;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uSunIntensity;
uniform vec3 uSkyAmbient;
uniform vec3 uSkyHorizon;
uniform vec3 uFogCol;
uniform float uFogDensity;
uniform float uCitySnow;
uniform float uWarmGlow;

float wfH2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float wfN2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(wfH2(i), wfH2(i + vec2(1.0, 0.0)), u.x),
             mix(wfH2(i + vec2(0.0, 1.0)), wfH2(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  float dist = length(cameraPosition - vWorld);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNorm);
  if (!gl_FrontFacing) N = -N;

  float sunElev = smoothstep(-0.02, 0.28, L.y);
  vec3 waterIrrad = uSunCol * uSunIntensity * pow(max(1e-4, L.y), 0.55) * sunElev * 0.85 + uSkyAmbient;

  float drop = 1.0 - clamp(vUv.y, 0.0, 1.0);
  float freeze = smoothstep(0.45, 0.88, uCitySnow);
  float flowSpd = 1.0 - freeze * 0.97;
  // Gravity-accelerated downward velocity v(y) = sqrt(v0^2 + 2gh) stretches hundreds of silky parallel liquid threads!
  float gCoord = vUv.y * (1.2 + 1.45 * sqrt(drop + 0.06));
  float sway = sin(drop * 7.5 - uTime * 3.1 * flowSpd + vUv.x * 18.0) * 0.06 * (1.0 - freeze * 0.85);
  // High-frequency fine silky vertical water filaments (zero low-freq cloudy cow-spot blotches!)
  float s1 = wfN2(vec2(vUv.x * 26.0 + sway, gCoord * 1.45 + uTime * 2.8 * flowSpd));
  float s2 = wfN2(vec2(vUv.x * 62.0 - sway * 0.6, gCoord * 3.10 + uTime * 4.2 * flowSpd));
  float s3 = wfN2(vec2(vUv.x * 124.0 + 4.3, gCoord * 6.20 + uTime * 5.8 * flowSpd));
  float ribbons = smoothstep(0.24, 0.82, s1 * 0.38 + s2 * 0.38 + s3 * 0.24);
  float strands = pow(max(1e-4, smoothstep(0.28, 0.88, s2 * 0.52 + s3 * 0.48)), 1.65);
  // Crisp aerated whitewater at top weir lip & turbulent plunge base; crystal-clear silky threads across mid-curtain
  // revealing the 7 glowing Mughal Chini-Khana oil-lamp niches behind the Jharna!
  float crestBoost = smoothstep(0.84, 0.99, vUv.y) * 0.42 + smoothstep(0.66, 0.99, drop) * 0.54;
  float foamAmt = clamp(ribbons * 0.54 + strands * 0.44 + crestBoost + freeze * 0.22, 0.0, 1.0);

  // Sculpted winter icicle stalactite teeth when Snowy City Mode is ON
  float icicleCut = mix(1.0, smoothstep(0.18, 0.72, sin(vUv.x * 58.0) * 0.35 + 0.65 - drop * 0.52), freeze);
  float edgeNoise = (s1 - 0.5) * 0.09 + (s2 - 0.5) * 0.05;
  float sideMask = smoothstep(0.0, 0.14, vUv.x + edgeNoise) * smoothstep(1.0, 0.86, vUv.x - edgeNoise);
  float vertMask = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
  float alpha = sideMask * vertMask * icicleCut * mix(0.20, 0.84, foamAmt);
  if (alpha < 0.015) discard;

  vec3 baseWater = mix(vec3(0.22, 0.46, 0.50), vec3(0.70, 0.84, 0.92), freeze);
  vec3 whiteFoam = mix(vec3(0.88, 0.92, 0.95), uSkyHorizon, 0.14);
  vec3 col = mix(baseWater, whiteFoam, foamAmt) * clamp(waterIrrad * 1.10 + vec3(0.025), vec3(0.025), vec3(1.20));

  // Sunlit spray, backlit Fresnel sparkle sheen & warm Chini-Khana Mughal lamp transmission at dusk/Diwali!
  vec3 H = normalize(L + V);
  float spec = pow(max(1e-4, dot(N, H)), mix(36.0, 64.0, freeze)) * smoothstep(0.0, 0.22, L.y) * uSunIntensity * 0.50;
  float backSpark = pow(max(0.0, dot(-V, L)), 3.2) * sunElev * 0.30 * (0.4 + 0.6 * foamAmt);
  float fres = 0.05 + 0.90 * pow(1.0 - abs(dot(N, V)), 3.0);
  float thinVeil = (1.0 - foamAmt * 0.50) * (1.0 - abs(vUv.x - 0.5) * 1.10);
  vec3 warmChini = vec3(1.12, 0.66, 0.22) * uWarmGlow * (0.18 * thinVeil + 0.46 * strands + 0.32 * fres) * (1.0 - sunElev * 0.65);
  col += uSunCol * (spec * (0.4 + 0.6 * foamAmt) + backSpark) + warmChini;

  float fogF = 1.0 - exp(-(uFogDensity * dist) * (uFogDensity * dist));
  col = mix(col, uFogCol, clamp(fogF, 0.0, 0.92));
  gl_FragColor = vec4(min(col, vec3(1.15)), alpha);
}`;

const PLUNGE_FOAM_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const PLUNGE_FOAM_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
varying vec3 vWorld;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uSunIntensity;
uniform vec3 uSkyAmbient;
uniform vec3 uSkyHorizon;
uniform vec3 uFogCol;
uniform float uFogDensity;
uniform float uCitySnow;
uniform float uWarmGlow;

float pfH2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float pfN2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(pfH2(i), pfH2(i + vec2(1.0, 0.0)), u.x),
             mix(pfH2(i + vec2(0.0, 1.0)), pfH2(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  if (r >= 0.995) discard;
  float frz = smoothstep(0.45, 0.88, uCitySnow);
  float flow = 1.0 - frz * 0.96;
  // 100% singularity-free isotropic 2D Cartesian boiling whitewater foam (ZERO radial spokes at r=0!)
  vec2 qA = vWorld.xz * 1.45 + vec2(uTime * 0.65 * flow, -uTime * 0.42 * flow);
  vec2 qB = vWorld.xz * 2.85 + vec2(-uTime * 0.58 * flow, uTime * 0.72 * flow);
  vec2 warp = vec2(pfN2(qA + vec2(2.3, -1.7)), pfN2(qA + vec2(-3.1, 4.2))) * 0.85;
  float n1 = pfN2(qA + warp);
  float n2 = pfN2(qB - warp * 0.75);
  float n3 = pfN2(vWorld.xz * 6.2 + warp * 1.2 + uTime * 0.9 * flow);
  float lacy = smoothstep(0.32, 0.82, n1 * 0.42 + n2 * 0.36 + n3 * 0.22);

  // Soft boiling aerated plunge foam + organic rippled outer foam fringes (freezes into frosted ice apron in winter!)
  float core = (1.0 - smoothstep(0.10, 0.62, r)) * (0.36 + 0.64 * lacy);
  float rings = pow(max(1e-4, sin(r * 15.0 - uTime * 4.8 * flow + (n1 - 0.5) * 3.8) * 0.5 + 0.5), 3.0)
              * smoothstep(0.18, 0.42, r) * (1.0 - smoothstep(0.50, 0.96, r)) * (0.28 + 0.72 * lacy);
  float radialFade = 1.0 - smoothstep(0.46, 0.96, r);
  float foam = clamp((core * 0.76 + rings * 0.54) * radialFade * (1.0 - frz * 0.35), 0.0, 0.78);
  if (foam < 0.01) discard;

  float dist = length(cameraPosition - vWorld);
  vec3 L = normalize(uSunDir);
  float sunElev = smoothstep(-0.02, 0.28, L.y);
  vec3 waterIrrad = uSunCol * uSunIntensity * pow(max(1e-4, L.y), 0.55) * sunElev * 0.85 + uSkyAmbient;
  vec3 col = mix(vec3(0.84, 0.89, 0.91), uSkyHorizon, 0.14) * clamp(waterIrrad * 1.12 + vec3(0.025), vec3(0.025), vec3(1.22));
  // Warm golden twilight/Diwali palace & Chini-Khana reflection catch on boiling plunge foam
  col += vec3(1.04, 0.64, 0.22) * uWarmGlow * (0.30 + 0.70 * core) * (1.0 - sunElev * 0.68) * 0.42;
  float fogF = 1.0 - exp(-(uFogDensity * dist) * (uFogDensity * dist));
  col = mix(col, uFogCol, clamp(fogF, 0.0, 0.92));
  gl_FragColor = vec4(min(col, vec3(1.08)), foam);
}`;

function makeLilyPadTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128, cy = 128, R = 108;
  // Organic slightly scalloped water-lily pad silhouette with smooth rounded V-sinus cleft
  ctx.save();
  ctx.beginPath();
  const cleftHalf = 0.24; // ~14 deg half-angle
  const steps = 84;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = cleftHalf + t * (Math.PI * 2 - cleftHalf * 2);
    // Smooth slight botanical waviness along margin & gentle rounded lobe pinch near cleft
    const lobeRound = Math.min(1, Math.min(t, 1 - t) * 7.5);
    const rr = R * (0.955 + 0.032 * Math.sin(a * 7.0 + 0.6) + 0.018 * Math.cos(a * 13.0)) * (0.78 + 0.22 * lobeRound);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(cx + 10, cy);
    ctx.lineTo(x, y);
  }
  ctx.quadraticCurveTo(cx + 26, cy - 12, cx + 10, cy);
  ctx.closePath();

  // Rich botanical variegated olive/jade green gradient with warm bronze rim
  const gr = ctx.createRadialGradient(cx - 6, cy - 4, 4, cx, cy, R);
  gr.addColorStop(0.0, '#82a450');
  gr.addColorStop(0.22, '#5c8a3e');
  gr.addColorStop(0.68, '#467435');
  gr.addColorStop(0.90, '#4f6d34');
  gr.addColorStop(1.0, '#7a6338');
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.clip();

  // Subtle sun-dappled variegation across leaf blade
  const rnd = mulberry32(73129);
  for (let i = 0; i < 28; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 14 + rnd() * (R - 24);
    const rx = cx + Math.cos(a) * d, ry = cy + Math.sin(a) * d;
    const rad = 10 + rnd() * 22;
    const sg = ctx.createRadialGradient(rx, ry, 1, rx, ry, rad);
    sg.addColorStop(0, i % 3 === 0 ? 'rgba(134,162,84,0.22)' : 'rgba(104,136,68,0.16)');
    sg.addColorStop(1, 'rgba(104,136,68,0.0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine branching radial leaf veins radiating from central petiole
  ctx.lineCap = 'round';
  const veins = 19;
  for (let v = 0; v < veins; v++) {
    const a = cleftHalf + 0.14 + (v / (veins - 1)) * (Math.PI * 2 - cleftHalf * 2 - 0.28);
    const len = R * (0.86 + 0.06 * Math.sin(v * 2.1));
    const mx = cx + Math.cos(a + 0.04) * len * 0.55;
    const my = cy + Math.sin(a + 0.04) * len * 0.55;
    const ex = cx + Math.cos(a) * len;
    const ey = cy + Math.sin(a) * len;
    ctx.strokeStyle = 'rgba(164,192,104,0.44)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
    // Dichotomous outer fork veins
    for (const sgn of [-1, 1]) {
      const fa = a + sgn * 0.15;
      ctx.strokeStyle = 'rgba(154,182,98,0.28)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(cx + Math.cos(fa) * len * 0.94, cy + Math.sin(fa) * len * 0.94);
      ctx.stroke();
    }
  }
  // Central pale petiole knot
  ctx.fillStyle = 'rgba(176,196,118,0.75)';
  ctx.beginPath();
  ctx.arc(cx + 4, cy, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  bleedAlphaCanvas(c, [96, 134, 72], 0.075);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function buildPolygonWaterGeo(poly, z, depthFn, shoreFn, gridStep = 3.2) {
  const bb = polyBounds(poly);
  const nx = Math.max(4, Math.ceil((bb[2] - bb[0]) / gridStep));
  const ny = Math.max(4, Math.ceil((bb[3] - bb[1]) / gridStep));
  const pos = [], depth = [], shore = [];
  for (let iy = 0; iy < ny; iy++) {
    const y0 = bb[1] + (iy / ny) * (bb[3] - bb[1]);
    const y1 = bb[1] + ((iy + 1) / ny) * (bb[3] - bb[1]);
    const ym = (y0 + y1) * 0.5;
    for (let ix = 0; ix < nx; ix++) {
      const x0 = bb[0] + (ix / nx) * (bb[2] - bb[0]);
      const x1 = bb[0] + ((ix + 1) / nx) * (bb[2] - bb[0]);
      const xm = (x0 + x1) * 0.5;
      if (
        !pointInPoly(xm, ym, poly, bb) &&
        !pointInPoly(x0, y0, poly, bb) &&
        !pointInPoly(x1, y0, poly, bb) &&
        !pointInPoly(x1, y1, poly, bb) &&
        !pointInPoly(x0, y1, poly, bb)
      ) continue;
      const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      const ds = pts.map(([px, py]) => Math.max(0.02, depthFn(px, py)));
      const ss = pts.map(([px, py]) => Math.max(0.0, shoreFn(px, py)));
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(pts[k][0], z, -pts[k][1]);
        depth.push(ds[k]);
        shore.push(ss[k]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  const fade = new Float32Array(depth.length).fill(1.0);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  g.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
  g.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  g.computeBoundingSphere();
  return g;
}

// Continuous mitered water strip (zero diagonal cracks on curves!) with optional soft mouth feathering.
function buildStripWaterGeo(pts, width, z, depthVal = 0.85, crossSegs = 1, featherEnds = false) {
  const hw = width * 0.5 + 0.75;
  const n = pts.length;
  const norms = [];
  const cumLen = [0];
  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    if (i > 0) cumLen.push(cumLen[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const dx = next[0] - prev[0], dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    norms.push([-dy / len, dx / len]);
  }
  const totalLen = Math.max(1e-3, cumLen[n - 1]);
  const fadeAt = (i) => {
    if (!featherEnds) return 1.0;
    const u = cumLen[i] / totalLen;
    // Ultra-smooth 30% mouth feathering dissolves river channels cleanly into lakes with ZERO rectangular cut-off!
    const e0 = Math.min(1, u / 0.30);
    const e1 = Math.min(1, (1 - u) / 0.30);
    const s = Math.min(e0, e1);
    return s * s * (3 - 2 * s);
  };
  const pos = [], depth = [], shore = [], fade = [];
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const na = norms[i], nb = norms[i + 1];
    const fa = fadeAt(i), fb = fadeAt(i + 1);
    const hwA = featherEnds ? hw * (1.0 + (1.0 - fa) * 0.22) : hw;
    const hwB = featherEnds ? hw * (1.0 + (1.0 - fb) * 0.22) : hw;
    for (let s = 0; s < crossSegs; s++) {
      const f0 = -1 + (2 * s) / crossSegs;
      const f1 = -1 + (2 * (s + 1)) / crossSegs;
      const p00 = [a[0] + na[0] * hwA * f0, a[1] + na[1] * hwA * f0];
      const p10 = [b[0] + nb[0] * hwB * f0, b[1] + nb[1] * hwB * f0];
      const p11 = [b[0] + nb[0] * hwB * f1, b[1] + nb[1] * hwB * f1];
      const p01 = [a[0] + na[0] * hwA * f1, a[1] + na[1] * hwA * f1];
      const sh0 = (1 - Math.abs(f0)) * hwA;
      const sh1 = (1 - Math.abs(f1)) * hwB;
      const d0 = depthVal * (0.28 + 0.72 * (1 - Math.abs(f0)));
      const d1 = depthVal * (0.28 + 0.72 * (1 - Math.abs(f1)));
      const quad = [p00, p10, p11, p01];
      const ss = crossSegs === 1 ? [0.05, 0.05, 0.05, 0.05] : [sh0, sh0, sh1, sh1];
      const dd = crossSegs === 1 ? [depthVal, depthVal, depthVal, depthVal] : [d0, d0, d1, d1];
      const ff = [fa, fb, fb, fa];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(quad[k][0], z, -quad[k][1]);
        depth.push(dd[k]);
        shore.push(ss[k]);
        fade.push(ff[k]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  g.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
  g.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  g.computeBoundingSphere();
  return g;
}

function makeSwanMesh(sharedMats = null) {
  const grp = new THREE.Group();
  const whiteB = makeBucket();
  const beakB = makeBucket();
  swan(whiteB, beakB);

  const wg = buildBucketGeo(whiteB);
  const bg = buildBucketGeo(beakB);
  const wm = sharedMats?.white || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, envMapIntensity: 0.8 });
  const bm = sharedMats?.beak || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.40 });
  const m1 = new THREE.Mesh(wg, wm); m1.castShadow = true;
  const m2 = new THREE.Mesh(bg, bm);
  grp.add(m1, m2);

  return { group: grp, geos: [wg, bg], mats: sharedMats ? [] : [wm, bm] };
}

// Sculpted Japanese Nishikigoi (Koi) fish for Interlaken Friendship Garden pond!
function makeKoiMesh(variant = 0, scale = 1.0, sharedMat = null) {
  const grp = new THREE.Group();
  const bodyB = makeBucket();
  const tailB = makeBucket();
  // Yamabuki gold-orange, Kohaku crimson-white, Platinum pearl-white, Sanke orange-ivory
  const palettes = [
    [rgb('#f49a1e'), rgb('#ffd064'), rgb('#fff5df')],
    [rgb('#f7f4ec'), rgb('#e83b26'), rgb('#f7f4ec')],
    [rgb('#f5f3ec'), rgb('#e2e5ea'), rgb('#ffffff')],
    [rgb('#ef6c26'), rgb('#f6efe2'), rgb('#ffd8a2')],
    // Instanced pond koi: multipliers for each fish's instance colour (body takes it as is, patches turn it hi-red,
    // fins stay a shade paler), so one shared mesh shows Kohaku, gold, platinum and orange fish.
    [rgb('#ffffff'), rgb('#ed4a30'), rgb('#fbf3e8')],
  ];
  const [cMain, cPatch, cFin] = palettes[variant % palettes.length];
  // Sleek tapered Koi body (local +Y = nose, -Y = tail!)
  addSphere(bodyB, 0, 0.06, 0, 0.11, 0.36, 0.085, 8, 5, cMain);
  addSphere(bodyB, 0, 0.22, 0.015, 0.082, 0.16, 0.065, 7, 4, cPatch);
  addSphere(bodyB, 0, -0.08, 0.018, 0.088, 0.14, 0.068, 7, 4, cPatch);
  // Wide translucent-looking swept pectoral fins (distinctive from above!)
  pushTri(bodyB, [-0.08, 0.14, -0.01], [-0.26, 0.02, -0.02], [-0.07, -0.02, -0.01], [0, 0, 1], [0, 0], [1, 0], [0, 1], cFin);
  pushTri(bodyB, [0.08, 0.14, -0.01], [0.07, -0.02, -0.01], [0.26, 0.02, -0.02], [0, 0, 1], [0, 0], [0, 1], [1, 0], cFin);
  // Flowing forked caudal tail (separate pivot for smooth rhythmic swimming!)
  pushTri(tailB, [0, 0, 0], [-0.02, -0.26, 0.06], [0.02, -0.18, 0], [1, 0, 0], [0, 0], [1, 1], [0.5, 0], cFin);
  pushTri(tailB, [0, 0, 0], [0.02, -0.26, -0.05], [-0.02, -0.26, 0.06], [0, 0, 1], [0, 0], [1, 0], [0, 1], cFin);
  pushTri(tailB, [0, 0, 0], [-0.11, -0.27, 0.01], [0.11, -0.27, 0.01], [0, 0, 1], [0, 0], [0, 1], [1, 1], cFin);

  const bg = buildBucketGeo(bodyB);
  const tg = buildBucketGeo(tailB);
  const mat = sharedMat || new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.25, metalness: 0.08, side: THREE.DoubleSide,
    emissive: new THREE.Color(variant % 2 === 0 ? '#693c08' : '#4a1b14'),
    emissiveIntensity: 0.22,
  });
  const body = new THREE.Mesh(bg, mat);
  const tail = new THREE.Mesh(tg, mat);
  tail.position.copy(s2t(0, -0.25, 0));
  grp.add(body, tail);
  grp.scale.setScalar(scale);
  grp.userData.skipPlanarRefl = true;
  return { group: grp, tail, geos: [bg, tg], mats: sharedMat ? [] : [mat] };
}

export function buildWater(viewer, spec, sampler, sharedUniforms = null) {
  const rnd = mulberry32(spec.seed ^ 0x51a7c3);
  const group = new THREE.Group();
  group.name = 'lake-city-water';
  const geometries = [];
  const materials = [];
  const waterMeshes = [];

  // Aspect-matched HalfFloatType planar reflection RT (ultra 1280x1280 gives tack-sharp 4K vertical & landscape mirror reflections!).
  const canPlanar = Boolean(viewer.renderer && typeof viewer.renderer.render === 'function' && viewer.qualityName !== 'performance');
  const reflW = viewer.qualityName === 'ultra' ? 1280 : viewer.qualityName === 'balanced' ? 480 : 640;
  const reflH = viewer.qualityName === 'ultra' ? 1280 : viewer.qualityName === 'balanced' ? 300 : 400;
  const reflRT = canPlanar ? new THREE.WebGLRenderTarget(reflW, reflH, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
  }) : null;
  // Independent half-res scene color+depth RT (HalfFloat LinearFilter color + NearestFilter DepthTexture)
  // for true Snell screen-space underwater refraction, bed caustics & pier/boat contact meniscus!
  // Never sample composer.inputBuffer.depthTexture during RenderPass (that triggers a WebGL2 feedback loop!).
  let sceneDepthRT = null;
  let depthOnlyMat = null;
  let pondReflRT = null;
  if (canPlanar) {
    const dt = new THREE.DepthTexture(reflW, reflH);
    dt.type = THREE.UnsignedIntType;
    dt.format = THREE.DepthFormat;
    dt.minFilter = THREE.NearestFilter;
    dt.magFilter = THREE.NearestFilter;
    sceneDepthRT = new THREE.WebGLRenderTarget(reflW, reflH, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: dt,
    });
    // Kept exposed for prewarmShaders() compatibility; runtime refraction pass renders with overrideMaterial = null.
    depthOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthTest: true });
    // Lightweight on-demand planar mirror RT for elevated/garden ponds (0.00 ms when no pond is nearby & in frustum!)
    pondReflRT = new THREE.WebGLRenderTarget(384, 240, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
  }

  // Grab-pass refraction. Instead of re-rendering the whole opaque scene into sceneDepthRT whenever the camera moves
  // (~170 draws on almost every moving frame), copy the main pass's own opaque colour + depth into sceneDepthRT once
  // per frame, right before the first water surface draws. Water is transparent (renderOrder >= 1), so every opaque
  // object is already in the composer input buffer at that point. One full-screen draw at 640x400 replaces the pass.
  // The legacy re-render stays as the fallback whenever the main pass doesn't render into a depth-textured target.
  let grabScene = null;
  let grabCam = null;
  let grabMat = null;
  if (sceneDepthRT) {
    grabMat = new THREE.ShaderMaterial({
      name: 'vlc-water-grab-copy',
      uniforms: { tColor: { value: null }, tDepth: { value: null } },
      vertexShader: 'varying vec2 vUv;\nvoid main() {\n  vUv = uv;\n  gl_Position = vec4(position.xy, 0.0, 1.0);\n}',
      fragmentShader: 'uniform sampler2D tColor;\nuniform sampler2D tDepth;\nvarying vec2 vUv;\n'
        + 'void main() {\n  gl_FragColor = vec4(texture2D(tColor, vUv).rgb, 1.0);\n  gl_FragDepth = texture2D(tDepth, vUv).r;\n}',
      depthTest: true,
      depthWrite: true,
      depthFunc: THREE.AlwaysDepth,
      toneMapped: false,
    });
    grabScene = new THREE.Scene();
    grabScene.name = 'vlc-water-grab';
    const grabQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grabMat);
    grabQuad.frustumCulled = false;
    grabScene.add(grabQuad);
    grabCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  if (grabScene && typeof viewer.renderer?.compile === 'function') {
    try { viewer.renderer.compile(grabScene, grabCam); } catch { /* compiled lazily on first grab */ }
  }
  let _grabSupported = null; // null = not yet known, true = main pass offers colour + depth, false = legacy re-render
  let _sceneRenderSerial = 0; // bumped by every render of viewer.scene (main, reflections, shadow cascades)
  let _grabSerial = -1;
  let _grabCount = 0;
  let _legacyDepthCount = 0;
  const _grabRejects = { noTarget: 0, noDepthTexture: 0, multisampled: 0, last: '' };
  let passScheduler = null;
  let _refractionMode = 'auto'; // 'auto' = grab when available; 'legacy' = always re-render (A/B verification only)
  const _prevSceneBeforeRender = viewer.scene?.onBeforeRender;
  if (grabScene && viewer.scene) {
    viewer.scene.onBeforeRender = function vlcCountSceneRender(...args) {
      _sceneRenderSerial++;
      return _prevSceneBeforeRender?.apply(this, args);
    };
  }

  // Called from the first water surface's onBeforeRender inside a render of viewer.scene. Water meshes are hidden in
  // the reflection and shadow passes, so in practice this only fires in the main pass; it still checks the camera.
  function grabOpaqueScene(renderer, scene, camera) {
    if (!grabScene || _refractionMode === 'legacy' || _grabSerial === _sceneRenderSerial || camera !== viewer.camera) return;
    const rt = renderer.getRenderTarget();
    if (!rt || rt === sceneDepthRT || !rt.depthTexture || rt.samples > 0) {
      const why = !rt ? 'noTarget' : rt.samples > 0 ? 'multisampled' : 'noDepthTexture';
      _grabRejects[why] = (_grabRejects[why] || 0) + 1;
      _grabRejects.last = `${why} ${rt ? `${rt.width}x${rt.height}` : 'canvas'} serial=${_sceneRenderSerial}`;
      // Auxiliary renders of the scene with the main camera (e.g. N8AO's transparency-aware pass renders transparent
      // objects into its own depth-less targets) are simply ignored. Only a main pass drawn straight to the canvas
      // means there is nothing to grab, and the legacy re-render must take over.
      if (!rt) _grabSupported = false;
      return;
    }
    _grabSerial = _sceneRenderSerial;
    grabMat.uniforms.tColor.value = rt.texture;
    grabMat.uniforms.tDepth.value = rt.depthTexture;
    renderer.setRenderTarget(sceneDepthRT);
    renderer.render(grabScene, grabCam);
    renderer.setRenderTarget(rt);
    _grabSupported = true;
    _grabCount++;
  }

  // Layer 2: the sliding wave grid (two small half-float targets, height / velocity / foam / slick; see ripple-sim.js)
  const RIPPLE_RES = RIPPLE.res;
  const RIPPLE_WORLD_SIZE = RIPPLE.size;
  const RIPPLE_TEXEL_WORLD = RIPPLE_WORLD_SIZE / RIPPLE_RES;
  const RIPPLE_SIM_DT = RIPPLE.dt;
  const MAX_RIPPLE_IMPULSES = RIPPLE.maxImpulses;
  const rippleImpulses = [];
  const rippleImpulsesB = [];
  for (let i = 0; i < MAX_RIPPLE_IMPULSES; i++) { rippleImpulses.push(new THREE.Vector4(0, 0, 1, 0)); rippleImpulsesB.push(new THREE.Vector4(0, 0, 1, 0)); }
  let bankTex = null, openAt = null, rippleSpeed = RIPPLE.speed, rippleSeed = 0;
  const pendingRipples = [];
  let rippleRT0 = null, rippleRT1 = null, ripplePing = 0, rippleReady = false;
  let rippleScene = null, rippleCam = null, rippleGeo = null, rippleMat = null;
  const rippleOrigin = new THREE.Vector2(-RIPPLE_WORLD_SIZE * 0.5, -RIPPLE_WORLD_SIZE * 0.5);
  const _rippleLastOrigin = rippleOrigin.clone();
  let _rippleHasOrigin = false;
  let _rippleAccum = 0;
  let _lastRippleClock = 0;
  const _clickFocusWorld = new THREE.Vector3();
  let _clickFocusUntil = -1;
  let _hasPriorityRipple = false;
  const _plungeAt = [0, 0, 0];

  if (canPlanar) {
    const rtOpts = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    };
    rippleRT0 = new THREE.WebGLRenderTarget(RIPPLE_RES, RIPPLE_RES, rtOpts);
    rippleRT1 = new THREE.WebGLRenderTarget(RIPPLE_RES, RIPPLE_RES, rtOpts);
    rippleScene = new THREE.Scene();
    rippleCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    rippleGeo = new THREE.PlaneGeometry(2, 2);
    const bank = drawBankMap(spec);
    openAt = bankLookup(bank);
    bankTex = new THREE.DataTexture(bank.data, bank.width, bank.height, THREE.RedFormat, THREE.UnsignedByteType);
    bankTex.minFilter = bankTex.magFilter = THREE.LinearFilter;
    bankTex.unpackAlignment = 1;
    bankTex.needsUpdate = true;
    rippleMat = new THREE.ShaderMaterial({
      uniforms: {
        uPrevTex: { value: rippleRT0.texture },
        uTexel: { value: new THREE.Vector2(1 / RIPPLE_RES, 1 / RIPPLE_RES) },
        uShiftUv: { value: new THREE.Vector2(0, 0) },
        uWorldOrigin: { value: rippleOrigin.clone() },
        uWorldSize: { value: RIPPLE_WORLD_SIZE },
        uImpulseCount: { value: 0 },
        uImpulses: { value: rippleImpulses },
        uImpulsesB: { value: rippleImpulsesB },
        uBankTex: { value: bankTex },
        uBankRect: { value: new THREE.Vector4(...bank.rect) },
        uC2: { value: rippleC2(RIPPLE.speed) },
        uKeep: { value: new THREE.Vector4(rippleKeep(RIPPLE.decay / 2), rippleKeep(RIPPLE.foamDecay), rippleKeep(RIPPLE.slickDecay), RIPPLE.smooth) },
        uRainRate: { value: 0 },
        uSeed: { value: 0 },
      },
      vertexShader: RIPPLE_SIM_VERT,
      fragmentShader: RIPPLE_SIM_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    const rQuad = new THREE.Mesh(rippleGeo, rippleMat);
    rQuad.frustumCulled = false;
    rippleScene.add(rQuad);
  }

  // One disturbance of the local waves, in metres: `height` is the depth of the dent (or hump), foam and slick are 0..1.
  function addWave(planX, planY, radius, height, extra = null, priority = false) {
    if (!Number.isFinite(planX) || !Number.isFinite(planY)) return false;
    const rad = Math.max(0.28, Math.min(6.0, Number.isFinite(radius) ? radius : 1.0));
    const h = Math.max(-0.3, Math.min(0.3, Number.isFinite(height) ? height : 0));
    const foam = Math.max(0, Math.min(1, extra?.foam || 0)), slick = Math.max(0, Math.min(1, extra?.slick || 0));
    if (Math.abs(h) < 1e-5 && foam < 0.01 && slick < 0.01) return false;
    // Three.js world XZ (x = planX, z = -planY)
    const entry = [planX, -planY, rad, h, foam, slick, Math.max(0.28, extra?.foamRadius || rad)];
    if (priority) {
      pendingRipples.unshift(entry);
      _hasPriorityRipple = true;
      // Pull the window towards far taps, so a ring spawns wherever the lake is touched.
      const cx = rippleOrigin.x + RIPPLE_WORLD_SIZE * 0.5;
      const cz = rippleOrigin.y + RIPPLE_WORLD_SIZE * 0.5;
      if (!_rippleHasOrigin || Math.abs(planX - cx) > 30 || Math.abs(-planY - cz) > 30) {
        _clickFocusWorld.set(planX, 0, -planY);
        _clickFocusUntil = _lastRippleClock + 4.5;
      }
    } else pendingRipples.push(entry);
    if (pendingRipples.length > RIPPLE.queue) pendingRipples.length = RIPPLE.queue;
    return true;
  }
  // The older call, with a unitless strength (taps, swans, fountains, other worlds' boats).
  function addRipple(planX, planY, radius = 1.15, strength = 0.65, { priority = false } = {}) {
    const str = Math.max(-1.0, Math.min(1.0, Number.isFinite(strength) ? strength : 0.65));
    if (Math.abs(str) < 1e-4) return false;
    return addWave(planX, planY, Number.isFinite(radius) ? radius : 1.15, -str * RIPPLE.legacyHeight, null, priority);
  }

  function prewarmRipples(renderer) {
    if (!renderer || !rippleRT0 || !rippleRT1 || !rippleScene || !rippleCam || !rippleMat) return;
    const prevRT = renderer.getRenderTarget();
    const prevAuto = renderer.autoClear;
    try {
      renderer.autoClear = true;
      for (const rt of [rippleRT0, rippleRT1]) {
        renderer.setRenderTarget(rt);
        renderer.clearColor();
      }
      rippleMat.uniforms.uPrevTex.value = rippleRT0.texture;
      rippleMat.uniforms.uImpulseCount.value = 0;
      rippleMat.uniforms.uShiftUv.value.set(0, 0);
      renderer.setRenderTarget(rippleRT1);
      renderer.render(rippleScene, rippleCam);
      ripplePing = 1;
      rippleReady = true;
    } catch {
      rippleReady = false;
    } finally {
      renderer.autoClear = prevAuto;
      renderer.setRenderTarget(prevRT);
    }
  }

  function stepRippleSim(camera, rain = 0, time = 0, focusWorld = null, stepDt = RIPPLE_SIM_DT, speed = RIPPLE.speed) {
    _lastRippleClock = time;
    if (!rippleRT0 || !rippleRT1 || !rippleMat || !viewer.renderer) return false;
    // Preserve live ripple heightfield when paused/capturing instead of blanking out ripples!
    if (viewer.paused) return rippleReady;

    // Fixed 60 Hz PDE accumulator keeps wave speed & damping framerate-independent on 60/120/144 Hz displays!
    _rippleAccum = Math.min(RIPPLE_SIM_DT * 2.5, _rippleAccum + Math.max(0, stepDt));
    let substeps = 0;
    while (_rippleAccum >= RIPPLE_SIM_DT - 1e-6 && substeps < 2) {
      _rippleAccum -= RIPPLE_SIM_DT;
      substeps++;
    }
    if (substeps === 0 && _hasPriorityRipple) {
      substeps = 1;
      _rippleAccum = 0;
    }
    if (substeps === 0) return rippleReady;
    _hasPriorityRipple = false;

    const r = viewer.renderer;
    // Center the 96x96 m simulation window around active boat, recent far water click, or camera forward lake point,
    // quantized to exact texel size so shifting world coordinates transfers wave crests cleanly without smearing!
    let fx = 0, fz = 62;
    if (focusWorld && Number.isFinite(focusWorld.x) && Number.isFinite(focusWorld.z)) {
      fx = focusWorld.x;
      fz = focusWorld.z;
    } else if (time <= _clickFocusUntil) {
      fx = _clickFocusWorld.x;
      fz = _clickFocusWorld.z;
    } else if (camera) {
      _lookDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const ahead = Math.min(28, Math.max(8, Math.abs(camera.position.y - reflPlaneY) * 1.4));
      fx = camera.position.x + _lookDir.x * ahead;
      fz = camera.position.z + _lookDir.z * ahead;
    }
    const snapX = Math.round((fx - RIPPLE_WORLD_SIZE * 0.5) / RIPPLE_TEXEL_WORLD) * RIPPLE_TEXEL_WORLD;
    const snapZ = Math.round((fz - RIPPLE_WORLD_SIZE * 0.5) / RIPPLE_TEXEL_WORLD) * RIPPLE_TEXEL_WORLD;
    rippleOrigin.set(snapX, snapZ);
    let shiftU = 0, shiftV = 0;
    if (_rippleHasOrigin) {
      shiftU = (rippleOrigin.x - _rippleLastOrigin.x) / RIPPLE_WORLD_SIZE;
      shiftV = (rippleOrigin.y - _rippleLastOrigin.y) / RIPPLE_WORLD_SIZE;
    }
    _rippleLastOrigin.copy(rippleOrigin);
    _rippleHasOrigin = true;

    // Live physical waterfall & weir plunge impulses into the 2D shallow-water wave equation (Surya Jharna, East Canal Weir & Koi Falls!)
    if ((lakeFreezeGroups?.ponds?.current ?? 0) < 0.35 && pendingRipples.length < MAX_RIPPLE_IMPULSES) {
      const jh = spec.heritage?.leelaPalace?.waterCourt?.jharnaCenter || [124.0, 6.2];
      const ec = (spec.canals || []).find((c) => c.id === 'east-canal');
      const wf = spec.heritage?.koiGarden?.waterfallPos || [59.0, 108.4];
      const plungePts = [
        [jh[0] - 4.6, -(jh[1] + Math.sin(time * 3.7) * 2.1), 1.35, 0.28],
        [wf[0] - 1.1, -(wf[1] - 2.35), 1.15, 0.24],
        ...(ec && typeof ec.weirY === 'number' ? [[76.2 + Math.sin(time * 4.3) * 1.6, -(ec.weirY - 0.85), 1.10, 0.22]] : []),
      ];
      for (let i = 0; i < plungePts.length && pendingRipples.length < MAX_RIPPLE_IMPULSES; i++) {
        const [px, pz, rad, amp] = plungePts[i];
        if (time < _plungeAt[i] && _plungeAt[i] - time < 1) continue;
        if (px > rippleOrigin.x + 3 && px < rippleOrigin.x + RIPPLE_WORLD_SIZE - 3
          && pz > rippleOrigin.y + 3 && pz < rippleOrigin.y + RIPPLE_WORLD_SIZE - 3) {
          _plungeAt[i] = time + 0.11 + 0.05 * Math.sin(time * 9.5 + i * 2.1);
          pendingRipples.push([px, pz, rad, -amp * RIPPLE.legacyHeight * 1.6, 0.42, 0, rad * 1.25]);
        }
      }
    }

    const prevRT = r.getRenderTarget();
    const prevAuto = r.autoClear;
    try {
      r.autoClear = false;
      rippleMat.uniforms.uWorldOrigin.value.copy(rippleOrigin);
      // The grid runs at the wave speed of the hull being steered; it changes hands over about a second.
      rippleSpeed += (speed - rippleSpeed) * (1 - Math.exp(-substeps * RIPPLE_SIM_DT * 3));
      rippleMat.uniforms.uC2.value = rippleC2(rippleSpeed);
      rippleMat.uniforms.uRainRate.value = rain > 0.05 ? rain * 0.0018 : 0;
      for (let s = 0; s < substeps; s++) {
        const readRT = ripplePing === 0 ? rippleRT0 : rippleRT1;
        const writeRT = ripplePing === 0 ? rippleRT1 : rippleRT0;
        rippleMat.uniforms.uPrevTex.value = readRT.texture;
        rippleMat.uniforms.uShiftUv.value.set(s === 0 ? shiftU : 0, s === 0 ? shiftV : 0);
        // Up to twelve sources a step; what is left waits for the next one, so a slow frame loses none of a boat's track.
        const nImp = Math.min(MAX_RIPPLE_IMPULSES, pendingRipples.length);
        for (let i = 0; i < nImp; i++) {
          const p = pendingRipples[i];
          rippleImpulses[i].set(p[0], p[1], p[2], p[3]);
          rippleImpulsesB[i].set(p[4] || 0, p[5] || 0, p[6] || p[2], 0);
        }
        pendingRipples.splice(0, nImp);
        rippleMat.uniforms.uImpulseCount.value = nImp;
        rippleSeed = (rippleSeed + 17.31) % 977;
        rippleMat.uniforms.uSeed.value = rippleSeed;
        r.setRenderTarget(writeRT);
        r.render(rippleScene, rippleCam);
        ripplePing = 1 - ripplePing;
      }
      rippleReady = true;
    } catch {
      rippleReady = false;
    } finally {
      r.autoClear = prevAuto;
      r.setRenderTarget(prevRT);
    }
    return rippleReady;
  }

  function getWaveHeightAndNormal(planX, planY, time, bodyId = 'lago-sereno') {
    const fz = lakeFreezeGroups[bodyId]?.current || 0;
    const shore = bodyId === 'lago-sereno' ? Math.max(0, -sampler.lakeWaterSD(planX, planY)) : 12.0;
    const wMat = bodyId === 'lago-sereno' ? lakeMat : (extLakeById.get(bodyId) || lakeMat);
    return evalGerstnerWave(planX, planY, time, {
      calm: wMat?.uniforms?.uCalm?.value ?? 0.52,
      rain: wMat?.uniforms?.uRain?.value ?? 0,
      freeze: fz,
      shoreDist: shore,
      waveScale: wMat?.uniforms?.uWaveScale?.value ?? 1.0,
      windStrength: sharedUniforms?.uWindStrength?.value ?? 1.0,
    });
  }
  // What anything afloat needs to know about a water body: the calm and wave scale it is being drawn with right now.
  const _surface = { calm: 0.52, waveScale: 1 };
  function getSurfaceState(bodyId = 'lago-sereno') {
    const m = bodyId === 'lago-sereno' ? lakeMat : (extLakeById.get(bodyId) || (bodyId === 'aare-rivers' ? aareMats[0] : null) || lakeMat);
    _surface.calm = m?.uniforms?.uCalm?.value ?? 0.52;
    _surface.waveScale = m?.uniforms?.uWaveScale?.value || 1;
    return _surface;
  }
  const reflCam = new THREE.PerspectiveCamera();
  const reflMat4 = new THREE.Matrix4();
  const pondReflCam = new THREE.PerspectiveCamera();
  const pondReflMat4 = new THREE.Matrix4();
  const reflPlaneY = spec.lake.waterZ;
  const _lookDir = new THREE.Vector3();
  const _upDir = new THREE.Vector3();
  const _lookAt = new THREE.Vector3();
  const _lastReflPos = new THREE.Vector3(1e9, 1e9, 1e9);
  const _lastReflQuat = new THREE.Quaternion();
  const _lastPondPos = new THREE.Vector3(1e9, 1e9, 1e9);
  const _lastPondQuat = new THREE.Quaternion();
  const _projScreenMat = new THREE.Matrix4();
  const _camFrustum = new THREE.Frustum();
  let reflSkipList = [];

  // Dream Lake City's own water surface; the other worlds keep theirs.
  const waveTile = spec.dream?.enabled ? makeWaveTileTexture() : null;
  if (waveTile) materials.push(waveTile);

  const makeWaterMat = ({
    shallow, deep, sigmaAbs = [0.46, 0.115, 0.095], scatter = [0.014, 0.062, 0.091],
    opacity = 0.92, calm = 0.55, planar = false, usePondRefl = false, isPond = false,
    planarMix = 0.94, glacial = 0.0, flowDir = [0, 0], waveScale = 0.0, basin = null,
  }) => {
    const B = waveTile ? (BASINS[basin] || (isPond ? BASINS.pond : BASINS['lago-sereno'])) : null;
    if (B?.sigmaAbs) { sigmaAbs = B.sigmaAbs; scatter = B.scatter; }
    if (B && planar) planarMix = Math.max(planarMix, 0.96);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRain: { value: 0 },
        uFreeze: { value: 0.0 },
        uDiwali: { value: 0.0 },
        uUsePlanar: { value: planar && reflRT ? 1.0 : 0.0 },
        uPlanarMix: { value: planarMix },
        uReflPlaneY: { value: reflPlaneY },
        uOpacity: { value: opacity },
        uCalm: { value: calm },
        uGlacial: { value: glacial },
        uIsPond: { value: isPond ? 1.0 : 0.0 },
        uWaveScale: { value: waveScale },
        uWindStrength: sharedUniforms ? sharedUniforms.uWindStrength : { value: 1.0 },
        uFlowDir: { value: new THREE.Vector2(flowDir[0], flowDir[1]) },
        uWindDir: sharedUniforms ? sharedUniforms.uWindDir : { value: new THREE.Vector2(0.84, 0.54) },
        uGustPhase: sharedUniforms ? sharedUniforms.uGustPhase : { value: 0 },
        uReflTex: { value: usePondRefl ? (pondReflRT ? pondReflRT.texture : null) : (reflRT ? reflRT.texture : null) },
        uReflMatrix: { value: usePondRefl ? pondReflMat4 : reflMat4 },
        uDepthTex: { value: null },
        uUnderTex: { value: null },
        uRippleTex: { value: rippleRT0 ? rippleRT0.texture : null },
        uHasRipple: { value: 0.0 },
        uRippleOrigin: { value: rippleOrigin.clone() },
        uRippleSize: { value: RIPPLE_WORLD_SIZE },
        uRippleTexel: { value: new THREE.Vector2(1 / RIPPLE_RES, 1 / RIPPLE_RES) },
        uHasDepth: { value: 0.0 },
        uHasUnder: { value: 0.0 },
        uInvRes: { value: new THREE.Vector2(1 / 1280, 1 / 800) },
        uDepthRes: { value: new THREE.Vector2(reflW, reflH) },
        uCamNear: { value: 0.05 },
        uCamFar: { value: 3200.0 },
        uShallowCol: { value: new THREE.Color(shallow) },
        uDeepCol: { value: new THREE.Color(deep) },
        uSigmaAbs: { value: new THREE.Vector3(sigmaAbs[0], sigmaAbs[1], sigmaAbs[2]) },
        uScatterCol: { value: new THREE.Vector3(scatter[0], scatter[1], scatter[2]) },
        uSkyZenith: { value: new THREE.Color('#1a5ea8') },
        uSkyHorizon: { value: new THREE.Color('#a8d0ee') },
        uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.5).normalize() },
        uSunCol: { value: new THREE.Color('#fff1d6') },
        uSunIntensity: { value: 1.05 },
        uSkyAmbient: { value: new THREE.Vector3(0.30, 0.40, 0.52) },
        uFogCol: { value: new THREE.Color('#c3d3e4') },
        uFogDensity: { value: 0.0005 },
      },
      vertexShader: LAKE_VERT,
      fragmentShader: waveTile ? DREAM_LAKE_FRAG : LAKE_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    if (waveTile) { m.uniforms.uWaveTile = { value: waveTile }; m.uniforms.uBasin = { value: new THREE.Vector4(B.fetch, B.streak, B.warm, B.silt) }; }
    m.userData.baseCalm = calm;
    materials.push(m);
    return m;
  };

  // ---- 1. Lago Sereno Grand Alpine Lake ----
  const lakeGeo = buildPolygonWaterGeo(
    spec.lake.polygon,
    spec.lake.waterZ,
    (x, y) => Math.max(0.02, spec.lake.waterZ - sampler.heightAt(x, y)),
    (x, y) => Math.max(0, -sampler.lakeWaterSD(x, y)),
    1.45,
  );
  geometries.push(lakeGeo);
  const lakeMat = makeWaterMat({
    shallow: '#1b5358', deep: '#061a30',
    sigmaAbs: [0.88, 0.34, 0.25], scatter: [0.0065, 0.036, 0.056],
    opacity: 0.94, calm: 0.36, planar: true, planarMix: 0.86, waveScale: 1.0, basin: 'lago-sereno',
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.renderOrder = 1;
  lakeMesh.name = 'vlc-lago-sereno';
  group.add(lakeMesh);
  waterMeshes.push(lakeMesh);

  // ---- 1b. Extended Grand Twin Lakes (Lago Thun, Lago Brienz · Bhojtal, Surya Sarovar) ----
  const extLakeMats = [];
  const extLakeById = new Map();
  for (const lk of spec.extendedLakes || []) {
    const bb = polyBounds(lk.polygon);
    const g = buildPolygonWaterGeo(
      lk.polygon,
      lk.waterZ,
      (x, y) => Math.max(0.05, lk.waterZ - sampler.heightAt(x, y)),
      (x, y) => Math.max(0, -signedDistPoly(x, y, lk.polygon, bb)),
      6.4,
    );
    geometries.push(g);
    const isBrienzOrSurya = lk.style === 'brienz_turquoise' || lk.style === 'alpine_lungern';
    const styleDef = isBrienzOrSurya
      ? {
          shallow: '#2c7c7a', deep: '#0e3c4c',
          sigmaAbs: [0.54, 0.092, 0.102], scatter: [0.021, 0.103, 0.108],
          calm: lk.style === 'alpine_lungern' ? 0.58 : 0.54, planarMix: lk.style === 'alpine_lungern' ? 0.93 : 0.89,
        }
      : {
          shallow: '#286c74', deep: '#0a2a44',
          sigmaAbs: [0.46, 0.115, 0.095], scatter: [0.014, 0.062, 0.091],
          calm: 0.54, planarMix: 0.92,
        };
    const m = makeWaterMat({ ...styleDef, opacity: 0.94, planar: true, waveScale: 0.65, basin: lk.id });
    extLakeMats.push({ id: lk.id, style: lk.style, mat: m });
    extLakeById.set(lk.id, m);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 1;
    mesh.name = `vlc-${lk.id}`;
    group.add(mesh);
    waterMeshes.push(mesh);
  }

  // ---- 1c. Interlaken Glacial-Flour Milky-Turquoise Aare River Channels (S-bend, flared & 30%-feathered!) ----
  const aareMats = [];
  for (const rv of spec.aareRivers || []) {
    const g = buildStripWaterGeo(rv.points, rv.width + 1.8, rv.waterZ + 0.002, 1.45, 6, true);
    geometries.push(g);
    const p0 = rv.points[0], p1 = rv.points[rv.points.length - 1];
    // Plan (dx, dy) -> Three.js XZ (dx, -dy)
    const dx = p1[0] - p0[0], dz = -(p1[1] - p0[1]);
    const dl = Math.hypot(dx, dz) || 1;
    const spd = (rv.flowSpeed || 0.85) * 1.35;
    const m = makeWaterMat({
      shallow: '#2d767c',
      deep: '#104152',
      sigmaAbs: [0.58, 0.13, 0.13],
      scatter: [0.026, 0.115, 0.125],
      opacity: 0.94,
      calm: 0.34,
      planar: true,
      planarMix: 0.62,
      glacial: 0.56,
      flowDir: [(dx / dl) * spd, (dz / dl) * spd],
      waveScale: 0.32,
      basin: 'aare-rivers',
    });
    aareMats.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    mesh.name = `vlc-water-${rv.id}`;
    group.add(mesh);
    waterMeshes.push(mesh);
  }

  // ---- 2. Five Major Ponds / Private Royal Lakes (incl. Surya Mahal Private Lake & Koi Pond w/ on-demand planar mirrors!) ----
  const pondMats = [];
  const pondReflCandidates = [];
  for (const pd of spec.majorPonds) {
    const bb = polyBounds(pd.polygon);
    const isMahalLake = pd.style === 'mahal_sarovar' || pd.id === 'surya-mahal-sarovar';
    const pGeo = buildPolygonWaterGeo(
      pd.polygon, pd.waterZ,
      (x, y) => Math.max(0.05, pd.waterZ - sampler.heightAt(x, y)),
      (x, y) => Math.max(0, -signedDistPoly(x, y, pd.polygon, bb)),
      isMahalLake ? 1.5 : 2.0,
    );
    geometries.push(pGeo);
    const isKoi = pd.id === 'forest-spring-pond';
    const palette = isKoi
      ? {
          shallow: '#3c5a3c', deep: '#172d1c',
          sigmaAbs: [0.26, 0.12, 0.18], scatter: [0.008, 0.024, 0.016],
          calm: 0.78, opacity: 0.74,
        }
      : isMahalLake
        ? {
            shallow: '#1f5e62', deep: '#072236',
            sigmaAbs: [0.68, 0.24, 0.20], scatter: [0.0085, 0.042, 0.058],
            calm: 0.56, opacity: 0.93,
          }
        : {
            shallow: '#2a4d3c', deep: '#11251d',
            sigmaAbs: [0.52, 0.24, 0.34], scatter: [0.010, 0.032, 0.022],
            calm: pd.style === 'mirror' ? 0.86 : 0.74, opacity: 0.92,
          };
    const pm = makeWaterMat({ ...palette, planar: false, usePondRefl: true, isPond: true, planarMix: isMahalLake ? 0.90 : 0.88 });
    pm.userData.pondId = pd.id;
    pondMats.push(pm);
    if (pd.center) {
      pondReflCandidates.push({
        id: pd.id,
        mat: pm,
        waterZ: pd.waterZ,
        sphere: new THREE.Sphere(s2t(pd.center[0], pd.center[1], pd.waterZ), isMahalLake ? 19.0 : 14.5),
        maxDist: isMahalLake ? 78.0 : 60.0,
      });
    }
    const mesh = new THREE.Mesh(pGeo, pm);
    mesh.renderOrder = isKoi ? 2 : 1;
    mesh.name = `vlc-pond-${pd.id}`;
    group.add(mesh);
    waterMeshes.push(mesh);
  }

  // ---- 3 & 4. Five Shared Pocket Garden Ponds + Meandering Canals (merged = 1 draw call!) ----
  const pocketMat = makeWaterMat({
    shallow: '#2b4d3d', deep: '#12261e',
    sigmaAbs: [0.52, 0.24, 0.34], scatter: [0.010, 0.032, 0.022],
    opacity: 0.90, calm: 0.76, planar: false, usePondRefl: true, isPond: true, planarMix: 0.86,
  });
  pocketMat.userData.pondId = 'pocket-ponds';
  pondMats.push(pocketMat);
  const pocketGeos = [];
  for (const pd of spec.pocketPonds) {
    const bb = polyBounds(pd.polygon);
    pocketGeos.push(buildPolygonWaterGeo(
      pd.polygon, pd.waterZ,
      (x, y) => Math.max(0.08, pd.waterZ - sampler.heightAt(x, y)),
      (x, y) => Math.max(0, -signedDistPoly(x, y, pd.polygon, bb)),
      1.4,
    ));
    if (pd.center) {
      pondReflCandidates.push({
        id: pd.id,
        mat: pocketMat,
        waterZ: pd.waterZ,
        sphere: new THREE.Sphere(s2t(pd.center[0], pd.center[1], pd.waterZ), 6.0),
        maxDist: 28.0,
      });
    }
  }
  for (const c of spec.canals) {
    if (typeof c.upperWaterZ === 'number' && typeof c.weirY === 'number') {
      // Split 2-tier dressed-stone East Canal cleanly at weirY so Upper Reach stays flush with East Lily Pond (-1.08 m)
      // and cascades over a carved sandstone spillway down into Lower Canal (-1.27 m) -> Lago Sereno!
      const upperPts = [];
      const lowerPts = [];
      for (let i = 0; i < c.points.length; i++) {
        const pt = c.points[i];
        if (pt[1] >= c.weirY) upperPts.push(pt);
        if (pt[1] <= c.weirY) lowerPts.push(pt);
      }
      if (upperPts.length >= 2) {
        if (upperPts[upperPts.length - 1][1] > c.weirY + 0.15) upperPts.push([76.2, c.weirY + 0.1]);
        pocketGeos.push(buildStripWaterGeo(upperPts, c.width - 0.15, c.upperWaterZ, 1.35, 4, false));
        pondReflCandidates.push({
          id: `${c.id}-upper`,
          mat: pocketMat,
          waterZ: c.upperWaterZ,
          sphere: new THREE.Sphere(s2t(76.2, c.weirY + 7.5, c.upperWaterZ), 11.0),
          maxDist: 52.0,
        });
      }
      if (lowerPts.length >= 2) {
        if (lowerPts[0][1] < c.weirY - 0.15) lowerPts.unshift([76.2, c.weirY - 0.1]);
        pocketGeos.push(buildStripWaterGeo(lowerPts, c.width - 0.15, c.waterZ, 1.35, 4, false));
        pondReflCandidates.push({
          id: `${c.id}-lower`,
          mat: pocketMat,
          waterZ: c.waterZ,
          sphere: new THREE.Sphere(s2t(76.2, c.weirY - 9.0, c.waterZ), 11.0),
          maxDist: 52.0,
        });
      }
    } else {
      pocketGeos.push(buildStripWaterGeo(c.points, c.width, c.waterZ, 1.05, 3, false));
    }
  }
  const mergedPocketGeo = mergeWaterGeos(pocketGeos);
  if (mergedPocketGeo) {
    geometries.push(mergedPocketGeo);
    const pm = new THREE.Mesh(mergedPocketGeo, pocketMat);
    pm.renderOrder = 1;
    pm.name = 'vlc-water-pockets-canals';
    group.add(pm);
    waterMeshes.push(pm);
  }
  const rillMat = makeWaterMat({
    shallow: '#2e5242', deep: '#142a22',
    sigmaAbs: [0.52, 0.24, 0.34], scatter: [0.010, 0.032, 0.022],
    opacity: 0.86, calm: 0.38, planar: false, isPond: true,
  });
  rillMat.userData.pondId = 'rills';
  pondMats.push(rillMat);
  const rillGeos = [];
  for (const r of spec.rills) {
    const pos = [], depth = [], shore = [];
    const hw = r.width * 0.5 + 0.18;
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i], b = r.points[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const za = sampler.landHeight(a[0], a[1]) - 0.18;
      const zb = sampler.landHeight(b[0], b[1]) - 0.18;
      const q = [
        [a[0] - nx * hw, za, -(a[1] - ny * hw)],
        [b[0] - nx * hw, zb, -(b[1] - ny * hw)],
        [b[0] + nx * hw, zb, -(b[1] + ny * hw)],
        [a[0] + nx * hw, za, -(a[1] + ny * hw)],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(q[k][0], q[k][1], q[k][2]);
        depth.push(0.28);
        shore.push(0.12);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    g.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
    g.setAttribute('aFade', new THREE.Float32BufferAttribute(new Float32Array(depth.length).fill(1.0), 1));
    rillGeos.push(g);
  }
  const mergedRillGeo = mergeWaterGeos(rillGeos);
  if (mergedRillGeo) {
    geometries.push(mergedRillGeo);
    const rm = new THREE.Mesh(mergedRillGeo, rillMat);
    rm.renderOrder = 1;
    rm.name = 'vlc-water-rills';
    group.add(rm);
    waterMeshes.push(rm);
  }

  // ---- 5. Interlaken Multi-Tier Rock Cascade Dual Waterfall & Bellagio Fountain Plumes ----
  const makeFlowShaderUniforms = () => ({
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.5).normalize() },
    uSunCol: { value: new THREE.Color('#fff1d6') },
    uSunIntensity: { value: 1.05 },
    uSkyAmbient: { value: new THREE.Vector3(0.30, 0.40, 0.52) },
    uSkyHorizon: { value: new THREE.Color('#a8d0ee') },
    uFogCol: { value: new THREE.Color('#c3d3e4') },
    uFogDensity: { value: 0.0005 },
    uWindDir: sharedUniforms?.uWindDir || { value: new THREE.Vector2(0.84, 0.54) },
    uWindStrength: sharedUniforms?.uWindStrength || { value: 1.0 },
    uCitySnow: sharedUniforms?.uCitySnow || { value: 0.0 },
    uWarmGlow: { value: 0.15 },
  });
  const wfMat = new THREE.ShaderMaterial({
    uniforms: makeFlowShaderUniforms(),
    vertexShader: WATERFALL_VERT,
    fragmentShader: WATERFALL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const plungeFoamMat = new THREE.ShaderMaterial({
    uniforms: makeFlowShaderUniforms(),
    vertexShader: PLUNGE_FOAM_VERT,
    fragmentShader: PLUNGE_FOAM_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  materials.push(wfMat, plungeFoamMat);
  // True ballistic weir parabola: horizontal launch x = v0 * t, vertical drop h = 0.5 * g * t^2 -> zOut ~ sqrt(drop)!
  const makeCascadeSheet = (w, h, curveZ) => {
    const g = new THREE.PlaneGeometry(w, h, 6, 14);
    const cp = g.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const yy = cp.getY(i);
      const t = Math.max(0, (h * 0.5 - yy) / h);
      cp.setZ(i, Math.pow(t, 0.62) * curveZ);
    }
    g.computeVertexNormals();
    return g;
  };
  const wfPos = spec.heritage?.koiGarden?.waterfallPos || [59.0, 108.4];
  const jhPos = spec.heritage?.leelaPalace?.waterCourt?.jharnaCenter || [124.0, 6.2];
  // Prominent multi-tier Interlaken foamy waterfall + Surya Mahal 3-Tier Internal Palace Jharna merged into 1 draw call!
  const wfSheetSpecs = [
    [2.85, 2.75, 1.25, [wfPos[0] - 0.6, wfPos[1] - 1.25, 1.48], -0.32],
    [2.15, 2.35, 0.95, [wfPos[0] + 0.2, wfPos[1] + 0.45, 3.25], -0.35],
    [1.65, 2.15, 0.85, [wfPos[0] - 3.3, wfPos[1] - 0.95, 1.25], -0.18],
    // Surya Mahal Internal 3-Tier Palace Jharna (pouring WESTWARD -Math.PI*0.5 cleanly PROUD of stone walls into Surya Jal-Sarovar!)
    [4.5, 2.35, 1.55, [jhPos[0] + 1.85, jhPos[1], 2.18], -Math.PI * 0.5],       // Upper Chadar cascade hugging marble chevron chute
    [6.6, 2.28, 1.25, [jhPos[0] - 3.15, jhPos[1], 0.02], -Math.PI * 0.5],       // Main lower Jharna veil proud in front of 7 glowing Chini-Khana niches!
    [1.65, 1.95, 1.05, [jhPos[0] - 3.05, jhPos[1] - 4.1, -0.04], -Math.PI * 0.5], // South flanking arched niche cascade
    [1.65, 1.95, 1.05, [jhPos[0] - 3.05, jhPos[1] + 4.1, -0.04], -Math.PI * 0.5], // North flanking arched niche cascade
  ];
  const wfSheetGeos = wfSheetSpecs.map(([w, h, curveZ, pos, rotY]) => {
    const g = makeCascadeSheet(w, h, curveZ);
    const m = new THREE.Matrix4().compose(
      s2t(pos[0], pos[1], pos[2]),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(m);
    return g;
  });
  const mergedWfGeo = mergeGeometries(wfSheetGeos, false);
  wfSheetGeos.forEach((g) => g.dispose());
  if (mergedWfGeo) {
    geometries.push(mergedWfGeo);
    const cascade = new THREE.Mesh(mergedWfGeo, wfMat);
    cascade.name = 'vlc-waterfall-cascades';
    group.add(cascade);
  }
  // Soft feathered frothy waterfall plunge-foam apron (continuous disc, zero hard plastic donut!)
  const wfFoamGeo = new THREE.CircleGeometry(2.85, 28);
  wfFoamGeo.rotateX(-Math.PI / 2);
  geometries.push(wfFoamGeo);
  const wfFoam = new THREE.Mesh(wfFoamGeo, plungeFoamMat);
  wfFoam.position.copy(s2t(wfPos[0] - 1.1, wfPos[1] - 2.35, 0.31));
  wfFoam.renderOrder = 3;
  wfFoam.name = 'vlc-waterfall-plunge-foam';
  group.add(wfFoam);
  // Frothy plunge foam apron where Surya Mahal's Internal Jharna pours straight into the emerald Private Mahal Lake!
  const jharnaFoam = new THREE.Mesh(wfFoamGeo, plungeFoamMat);
  jharnaFoam.position.copy(s2t(jhPos[0] - 4.6, jhPos[1], (spec.heritage?.leelaPalace?.waterCourt?.lakeWaterZ ?? -1.06) + 0.03));
  jharnaFoam.scale.set(0.95, 1, 1.75);
  jharnaFoam.renderOrder = 3;
  jharnaFoam.name = 'vlc-jharna-plunge-foam';
  group.add(jharnaFoam);

  // ---- 5b. 14 Animated Swimming Japanese Koi Fish (Instanced = 2 draw calls instead of 28!) ----
  const koiCfg = spec.heritage?.koiGarden;
  const koiList = [];
  let koiBodyInst = null, koiTailInst = null;
  let koiCenterWorld = null;
  if (koiCfg) {
    const kc = koiCfg.pondCenter || [58.0, 100.0];
    const kwz = koiCfg.waterZ ?? 0.28;
    koiCenterWorld = s2t(kc[0], kc[1], kwz);
    const count = koiCfg.koiCount || 14;
    const koiMat = new THREE.MeshStandardMaterial({
      color: '#ffffff', vertexColors: true, roughness: 0.28, metalness: 0.04, side: THREE.DoubleSide,
    });
    const proto = makeKoiMesh(4, 1.0, koiMat);
    const koiBodyGeo = proto.geos[0];
    const koiTailGeo = proto.geos[1];
    geometries.push(koiBodyGeo, koiTailGeo);
    materials.push(koiMat);
    koiBodyInst = new THREE.InstancedMesh(koiBodyGeo, koiMat, count);
    koiTailInst = new THREE.InstancedMesh(koiTailGeo, koiMat, count);
    koiBodyInst.userData.skipPlanarRefl = true;
    koiTailInst.userData.skipPlanarRefl = true;
    koiBodyInst.userData.keepInUnderPass = true;
    koiTailInst.userData.keepInUnderPass = true;
    const koiSphere = new THREE.Sphere(koiCenterWorld.clone(), 16.0);
    koiBodyInst.boundingSphere = koiSphere.clone();
    koiTailInst.boundingSphere = koiSphere.clone();
    koiBodyInst.frustumCulled = true;
    koiTailInst.frustumCulled = true;
    koiBodyInst.name = 'vlc-koi-bodies';
    koiTailInst.name = 'vlc-koi-tails';
    // Body colour per fish (Kohaku white, Yamabuki gold, platinum, orange); the tail matches its body.
    const koiTints = [new THREE.Color('#e6e2da'), new THREE.Color('#e8a640'), new THREE.Color('#dfe2e6'), new THREE.Color('#e0742c')];
    for (let i = 0; i < count; i++) {
      koiBodyInst.setColorAt(i, koiTints[i % koiTints.length]);
      koiTailInst.setColorAt(i, koiTints[i % koiTints.length]);
      const sc = 0.92 + rnd() * 0.48;
      const isHero = i < 5;
      koiList.push({
        sc,
        cx: isHero ? 53.5 + (i % 3) * 2.6 : kc[0] + (rnd() - 0.5) * 9.5,
        cy: isHero ? 96.8 + Math.floor(i / 3) * 2.8 : kc[1] + (rnd() - 0.5) * 7.2,
        rx: isHero ? 1.8 + rnd() * 1.4 : 2.1 + rnd() * 2.6,
        ry: isHero ? 1.2 + rnd() * 1.0 : 1.5 + rnd() * 2.1,
        z: kwz - 0.08 - rnd() * 0.11,
        spd: (0.28 + rnd() * 0.26) * (i % 2 === 0 ? 1 : -1),
        phase: i * 1.47 + rnd(),
        fig8: i % 3 === 0,
      });
    }
    koiBodyInst.instanceColor.needsUpdate = true;
    koiTailInst.instanceColor.needsUpdate = true;
    group.add(koiBodyInst, koiTailInst);
  }

  // Bellagio Fountain Piazza delicate vertical plume + feathered splash ring
  const fPlume = new THREE.Group();
  const fpCenter = spec.piazzas[0].center;
  const jetGeo = new THREE.CylinderGeometry(0.05, 0.14, 2.2, 8, 1, true);
  geometries.push(jetGeo);
  const mainJet = new THREE.Mesh(jetGeo, wfMat);
  mainJet.position.copy(s2t(fpCenter[0], fpCenter[1], 1.75));
  fPlume.add(mainJet);
  const splashGeo = new THREE.CircleGeometry(1.65, 24);
  splashGeo.rotateX(-Math.PI / 2);
  geometries.push(splashGeo);
  const splashRing = new THREE.Mesh(splashGeo, plungeFoamMat);
  splashRing.position.copy(s2t(fpCenter[0], fpCenter[1], 0.12));
  fPlume.add(splashRing);
  group.add(fPlume);

  // East Canal 2-Tier Stepped Sandstone Waterfall Weir Veil & Plunge Foam (reuses wfMat & plungeFoamMat -> 0 shader compiles!)
  const eastCanal = (spec.canals || []).find((c) => c.id === 'east-canal');
  if (eastCanal && typeof eastCanal.upperWaterZ === 'number' && typeof eastCanal.weirY === 'number') {
    const wy = eastCanal.weirY;
    const zHi = eastCanal.upperWaterZ;
    const zLo = eastCanal.waterZ;
    const dropH = Math.max(0.16, zHi - zLo);
    const weirVeilGeo = new THREE.PlaneGeometry((eastCanal.width || 5.8) - 0.55, dropH + 0.12, 8, 4);
    geometries.push(weirVeilGeo);
    const weirVeil = new THREE.Mesh(weirVeilGeo, wfMat);
    weirVeil.position.copy(s2t(76.2, wy - 0.22, (zHi + zLo) * 0.5 + 0.02));
    weirVeil.rotation.x = -0.34; // graceful curved spill sheet cascading southward!
    weirVeil.name = 'vlc-east-canal-weir-veil';
    group.add(weirVeil);

    const weirFoamGeo = new THREE.PlaneGeometry((eastCanal.width || 5.8) - 0.45, 1.75);
    weirFoamGeo.rotateX(-Math.PI / 2);
    geometries.push(weirFoamGeo);
    const weirFoam = new THREE.Mesh(weirFoamGeo, plungeFoamMat);
    weirFoam.position.copy(s2t(76.2, wy - 0.85, zLo + 0.025));
    weirFoam.name = 'vlc-east-canal-weir-foam';
    group.add(weirFoam);
  }

  // ---- 6. Instanced Botanical Lily Pads, Lotus Blossoms & Dusk/Aurora Floating Diya-Lotus Lanterns ----
  const padTex = makeLilyPadTex();
  if (padTex) materials.push(padTex);
  const padGeo = new THREE.PlaneGeometry(0.68, 0.68);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({
    color: padTex ? '#e4ece0' : '#4f7e3c',
    map: padTex,
    alphaTest: padTex ? 0.38 : 0.0,
    roughness: 0.34,
    metalness: 0.0,
    envMapIntensity: 1.05,
    side: THREE.DoubleSide,
  });
  const lotusGeo = new THREE.ConeGeometry(0.11, 0.11, 7);
  lotusGeo.rotateX(Math.PI);
  const lotusMat = new THREE.MeshStandardMaterial({ color: '#f7c5d8', roughness: 0.45 });
  const lanternBaseGeo = new THREE.CylinderGeometry(0.16, 0.12, 0.05, 8);
  const lanternGlowGeo = new THREE.SphereGeometry(0.082, 8, 6);
  const lanternBaseMat = new THREE.MeshStandardMaterial({ color: '#f5e1e8', roughness: 0.55 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff2cc', emissive: new THREE.Color('#ffbe5c'), emissiveIntensity: 0.3, roughness: 0.2,
  });
  geometries.push(padGeo, lotusGeo, lanternBaseGeo, lanternGlowGeo);
  materials.push(padMat, lotusMat, lanternBaseMat, lanternGlowMat);

  const padLocs = [], lotusLocs = [], lanternLocs = [];
  const scatterPond = (poly, wz, countPads, countLanterns) => {
    const bb = polyBounds(poly);
    let tries = 0, got = 0;
    while (got < countPads && tries < countPads * 8) {
      tries++;
      const x = bb[0] + rnd() * (bb[2] - bb[0]);
      const y = bb[1] + rnd() * (bb[3] - bb[1]);
      if (signedDistPoly(x, y, poly, bb) < -1.1) {
        const s = 0.68 + rnd() * 0.65;
        padLocs.push([x, y, wz + 0.025, s, rnd() * Math.PI * 2]);
        if (rnd() < 0.28) lotusLocs.push([x, y, wz + 0.085, 0.75 + rnd() * 0.5]);
        got++;
      }
    }
    let lg = 0; tries = 0;
    while (lg < countLanterns && tries < countLanterns * 10) {
      tries++;
      const x = bb[0] + rnd() * (bb[2] - bb[0]);
      const y = bb[1] + rnd() * (bb[3] - bb[1]);
      if (signedDistPoly(x, y, poly, bb) < -1.4) {
        lanternLocs.push([x, y, wz + 0.03, rnd() * Math.PI * 2, 'ponds']);
        lg++;
      }
    }
  };
  for (const pd of spec.majorPonds) {
    // Keep Interlaken Koi pond center clear & luminous so swimming koi remain unmistakably visible!
    const pads = pd.id === 'forest-spring-pond' ? 14 : pd.style === 'lotus' ? 68 : 28;
    scatterPond(pd.polygon, pd.waterZ, pads, pd.style === 'lotus' ? 12 : 6);
  }
  for (const pd of spec.pocketPonds) {
    scatterPond(pd.polygon, pd.waterZ, 22, 4);
  }
  // Floating lush lily pads, pink lotus blooms & evening canal lanterns along Upper East Canal (y = -1.2..+14.5)!
  const eastCanalSpec = (spec.canals || []).find((c) => c.id === 'east-canal');
  if (eastCanalSpec) {
    const upWZ = eastCanalSpec.upperWaterZ ?? -1.08;
    for (let i = 0; i < 20; i++) {
      const cy = -1.0 + (i / 19) * 15.2;
      const cx = 75.8 + (rnd() - 0.5) * 3.4;
      const s = 0.65 + rnd() * 0.55;
      padLocs.push([cx, cy, upWZ + 0.025, s, rnd() * Math.PI * 2]);
      if (i % 3 === 0) lotusLocs.push([cx, cy, upWZ + 0.085, 0.78 + rnd() * 0.42]);
      if (i % 5 === 2) lanternLocs.push([cx, cy, upWZ + 0.03, rnd() * Math.PI * 2, 'ponds']);
    }
  }
  // Floating lanterns around Isola dei Fiori cove
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    lanternLocs.push([10 + Math.cos(a) * 21.5, -70 + Math.sin(a) * 16.0, spec.lake.waterZ + 0.03, i * 1.1, 'lago-sereno']);
  }
  // Ceremonial Udaipur floating lotus diyas shimmering around the expanded Raj Niwas palace & Charbagh garden island!
  const taj = spec.heritage?.tajLakePalace;
  if (taj) {
    const ib = taj.islandBounds || [-taj.size[0] * 0.5, -taj.size[1] * 0.5, taj.size[0] * 0.5, taj.size[1] * 0.5];
    const icx = taj.center[0] + (ib[0] + ib[2]) * 0.5;
    const icy = taj.center[1] + (ib[1] + ib[3]) * 0.5;
    const irx = (ib[2] - ib[0]) * 0.5;
    const iry = (ib[3] - ib[1]) * 0.5;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.16;
      const rx = irx + 4.8 + (i % 2) * 2.2;
      const ry = iry + 4.4 + (i % 3) * 1.6;
      lanternLocs.push([icx + Math.cos(a) * rx, icy + Math.sin(a) * ry, spec.lake.waterZ + 0.03, i * 0.85, 'lago-sereno']);
    }
  }
  // Bhojtal Raja Bhoj Raj Ghat floating evening diyas
  for (let i = 0; i < 8; i++) {
    lanternLocs.push([194.0 + (i % 3) * 3.2, -3.5 + i * 2.7, spec.lake.waterZ + 0.03, i * 1.3, 'lago-brienz-bhojtal']);
  }

  // Dream Lake City: the diyas sent out from the Yamuna ghat's steps, a loose drift that thins out over the water
  const yg = spec.dream?.enabled ? spec.dream.vrindavan?.ghat : null;
  if (yg) lanternLocs.push(...ghatDiyas(yg).map(([x, y], i) => [x, y, yg.waterZ + 0.03, i * 1.7, 'lago-brienz-bhojtal']));

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  if (padLocs.length) {
    const inst = new THREE.InstancedMesh(padGeo, padMat, padLocs.length);
    const padTints = [
      new THREE.Color('#eef4e2'), new THREE.Color('#dce8cc'),
      new THREE.Color('#cbe0ba'), new THREE.Color('#e6dec4'),
    ];
    const eul = new THREE.Euler();
    padLocs.forEach(([x, y, z, s, rot], i) => {
      eul.set((rnd() - 0.5) * 0.055, rot, (rnd() - 0.5) * 0.055);
      q4.setFromEuler(eul);
      const sx = s * (0.93 + rnd() * 0.14);
      const sz = s * (0.93 + rnd() * 0.14);
      m4.compose(s2t(x, y, z), q4, new THREE.Vector3(sx, 1, sz));
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, padTints[i % padTints.length]);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true;
    inst.name = 'vlc-lily-pads';
    group.add(inst);
  }
  if (lotusLocs.length) {
    const inst = new THREE.InstancedMesh(lotusGeo, lotusMat, lotusLocs.length);
    lotusLocs.forEach(([x, y, z, s], i) => {
      m4.compose(s2t(x, y, z), q4.identity(), new THREE.Vector3(s, s, s));
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }
  const lanternBases = lanternLocs.length ? new THREE.InstancedMesh(lanternBaseGeo, lanternBaseMat, lanternLocs.length) : null;
  const lanternGlows = lanternLocs.length ? new THREE.InstancedMesh(lanternGlowGeo, lanternGlowMat, lanternLocs.length) : null;
  if (lanternBases && lanternGlows) {
    lanternLocs.forEach(([x, y, z], i) => {
      m4.compose(s2t(x, y, z), q4.identity(), new THREE.Vector3(1, 1, 1));
      lanternBases.setMatrixAt(i, m4);
      m4.compose(s2t(x, y, z + 0.06), q4.identity(), new THREE.Vector3(1, 1, 1));
      lanternGlows.setMatrixAt(i, m4);
    });
    lanternBases.instanceMatrix.needsUpdate = true;
    lanternGlows.instanceMatrix.needsUpdate = true;
    group.add(lanternBases, lanternGlows);
  }

  // ---- 7. Gliding White Swans on Lago Sereno (Instanced = 3 draw calls instead of 15!) ----
  const swanShared = {
    white: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, envMapIntensity: 0.8 }),
    beak: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.40 }),
  };
  const swanWakeMat = makeWakeMaterial();
  if (swanWakeMat.map) materials.push(swanWakeMat.map);
  materials.push(swanShared.white, swanShared.beak, swanWakeMat);
  const swans = spec.boats?.swans || [];
  let swanBodyInst = null, swanBeakInst = null, swanWakeInst = null;
  if (swans.length) {
    const swProto = makeSwanMesh(swanShared);
    geometries.push(...swProto.geos);
    swanBodyInst = new THREE.InstancedMesh(swProto.geos[0], swanShared.white, swans.length);
    swanBeakInst = new THREE.InstancedMesh(swProto.geos[1], swanShared.beak, swans.length);
    swanWakeInst = new WakeRibbons(swans.map((sw) => ({
      at: (t, out) => { const a = t * sw.speed + sw.phase; out.x = sw.center[0] + Math.cos(a) * sw.rx; out.y = sw.center[1] + Math.sin(a) * sw.ry; },
      beam: 0.34, life: 9, tile: 0.95, arm: 0.42, lane: 0.05,
    })), swanWakeMat, 12);
    geometries.push(swanWakeInst.geometry);
    swanBodyInst.castShadow = true;
    const swBox = new THREE.Box3();
    for (const sw of swans) {
      const rMax = Math.max(sw.rx || 8, sw.ry || 8) + 2.5;
      const sc = s2t(sw.center[0], sw.center[1], spec.lake.waterZ);
      swBox.expandByPoint(new THREE.Vector3(sc.x - rMax, sc.y - 1.0, sc.z - rMax));
      swBox.expandByPoint(new THREE.Vector3(sc.x + rMax, sc.y + 2.0, sc.z + rMax));
    }
    const swSphere = swBox.getBoundingSphere(new THREE.Sphere());
    swanBodyInst.boundingSphere = swSphere.clone();
    swanBeakInst.boundingSphere = swSphere.clone();
    swanWakeInst.geometry.boundingSphere = swSphere.clone();
    swanBodyInst.frustumCulled = true;
    swanBeakInst.frustumCulled = true;
    swanWakeInst.frustumCulled = true;
    swanBodyInst.name = 'vlc-swans-body';
    swanBeakInst.name = 'vlc-swans-beak';
    swanWakeInst.name = 'vlc-swans-wake';
    group.add(swanBodyInst, swanBeakInst, swanWakeInst);
  }

  // ---- 7b. 3 Gliding Lake Como Motorboats Carving Long White Foaming V-Wakes (shared hull/wake GPU resources!) ----
  const wakeBoats = [];
  const sharedBoatHullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.08 });
  const wakeRibbonMat = makeWakeMaterial();
  if (wakeRibbonMat.map) materials.push(wakeRibbonMat.map);
  materials.push(sharedBoatHullMat, wakeRibbonMat);
  const sharedBoatHullGeo = (() => { const hb = makeBucket(); cruiser(hb); return buildBucketGeo(hb); })();
  geometries.push(sharedBoatHullGeo);
  const wakePaths = [
    // Gliding horizontally across Surya Sarovar right in front of Como Sycamore Lawn & Petunia Hedge
    { cx: -96, cy: -238, rx: 52, ry: 9, spd: 0.085, ph: 1.55, lakeId: 'surya-sarovar' },
    { cx: 52,  cy: -244, rx: 56, ry: 9, spd: -0.075, ph: 0.72, lakeId: 'surya-sarovar' },
    // Distant graceful cruiser gliding across eastern Lago Brienz · Bhojtal
    { cx: 256, cy: -74,  rx: 28, ry: 72, spd: 0.055, ph: 1.2, lakeId: 'lago-brienz-bhojtal' },
  ];
  const wakeBoatHullInst = new THREE.InstancedMesh(sharedBoatHullGeo, sharedBoatHullMat, wakePaths.length);
  const wakeBoatTrailInst = new WakeRibbons(wakePaths.map((wp) => ({
    at: (t, out) => { const a = t * wp.spd + wp.ph; out.x = wp.cx + Math.cos(a) * wp.rx; out.y = wp.cy + Math.sin(a) * wp.ry; },
    beam: 2.2, life: 15, tile: 7, arm: 0.62, lane: 0.80,
  })), wakeRibbonMat, 26);
  geometries.push(wakeBoatTrailInst.geometry);
  wakeBoatHullInst.castShadow = true;
  const wbBox = new THREE.Box3();
  for (const wp of wakePaths) {
    const rMax = Math.max(wp.rx, wp.ry) + 60.0;
    const c = s2t(wp.cx, wp.cy, spec.lake.waterZ);
    wbBox.expandByPoint(new THREE.Vector3(c.x - rMax, c.y - 1.5, c.z - rMax));
    wbBox.expandByPoint(new THREE.Vector3(c.x + rMax, c.y + 4.0, c.z + rMax));
  }
  const wbSphere = wbBox.getBoundingSphere(new THREE.Sphere());
  wakeBoatHullInst.boundingSphere = wbSphere.clone();
  wakeBoatTrailInst.geometry.boundingSphere = wbSphere.clone();
  wakeBoatHullInst.frustumCulled = true;
  wakeBoatTrailInst.frustumCulled = true;
  wakeBoatHullInst.name = 'vlc-wake-boats';
  wakeBoatTrailInst.name = 'vlc-wake-boats-trail';
  group.add(wakeBoatHullInst, wakeBoatTrailInst);
  wakeBoats.push(...wakePaths);

  // ---- 7c. Delicate Alpha-Tested Floating Sakura/Wisteria Petals on Rainy Fiume Aare ----
  const petTex = makeFloatingPetalTex();
  if (petTex) materials.push(petTex);
  const petGeo = new THREE.PlaneGeometry(0.11, 0.13);
  petGeo.rotateX(-Math.PI / 2);
  const petMat = new THREE.MeshStandardMaterial({
    color: '#e8bad0', map: petTex, alphaTest: 0.35, roughness: 0.58, metalness: 0.0,
    transparent: !petTex, opacity: 0.90, side: THREE.DoubleSide,
  });
  geometries.push(petGeo); materials.push(petMat);
  const aarePetalSeeds = [];
  const aarePetals = new THREE.InstancedMesh(petGeo, petMat, 96);
  for (let i = 0; i < 96; i++) {
    const px = -152 + rnd() * 28;
    const py = -86 + rnd() * 21;
    const s = 0.52 + rnd() * 0.62;
    const rot = rnd() * Math.PI * 2;
    aarePetalSeeds.push([px, py, s, rot, 0.35 + rnd() * 0.45]);
    q4.setFromAxisAngle(up, rot);
    m4.compose(s2t(px, py, spec.lake.waterZ + 0.022), q4, new THREE.Vector3(s, 1, s));
    aarePetals.setMatrixAt(i, m4);
  }
  aarePetals.instanceMatrix.needsUpdate = true;
  aarePetals.boundingSphere = new THREE.Sphere(s2t(-138.0, -75.5, spec.lake.waterZ), 22.0);
  aarePetals.renderOrder = 3;
  aarePetals.userData.skipPlanarRefl = true;
  aarePetals.name = 'vlc-aare-petals';
  group.add(aarePetals);

  const allWaterMats = [lakeMat, ...extLakeMats.map((e) => e.mat), ...aareMats, ...pondMats];

  // Grab the opaque scene once per main render, right before the first water surface draws (see grabOpaqueScene).
  if (grabScene) {
    for (const wm of waterMeshes) {
      const prevHook = wm.onBeforeRender;
      wm.onBeforeRender = function vlcWaterBeforeRender(renderer, scene, camera, geometry, material, group) {
        grabOpaqueScene(renderer, scene, camera);
        if (prevHook) prevHook.call(this, renderer, scene, camera, geometry, material, group);
      };
    }
  }

  // Per-lake & water-body Winter Glacier Snow & White Ice state (default uFreeze = 0 on boot!)
  const FREEZE_DURATION_S = 1.3;
  const smoothstep01 = (x) => {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  };
  const lakeFreezeGroups = {
    'lago-sereno': { id: 'lago-sereno', label: 'Lago Sereno', isMainLake: true, mats: [lakeMat], target: 0, progress: 0, current: 0 },
    'lago-thun': { id: 'lago-thun', label: 'Lago Thun', isMainLake: true, mats: extLakeById.has('lago-thun') ? [extLakeById.get('lago-thun')] : [], target: 0, progress: 0, current: 0 },
    'lago-brienz-bhojtal': { id: 'lago-brienz-bhojtal', label: 'Lago Brienz · Bhojtal', isMainLake: true, mats: extLakeById.has('lago-brienz-bhojtal') ? [extLakeById.get('lago-brienz-bhojtal')] : [], target: 0, progress: 0, current: 0 },
    'surya-sarovar': { id: 'surya-sarovar', label: 'Surya Sarovar', isMainLake: true, mats: extLakeById.has('surya-sarovar') ? [extLakeById.get('surya-sarovar')] : [], target: 0, progress: 0, current: 0 },
    'aare-rivers': { id: 'aare-rivers', label: 'Fiume Aare Rivers', isMainLake: false, mats: aareMats, target: 0, progress: 0, current: 0 },
    'ponds': { id: 'ponds', label: 'Garden & Koi Ponds', isMainLake: false, mats: pondMats, target: 0, progress: 0, current: 0 },
  };
  const lakeFreezeIds = Object.keys(lakeFreezeGroups);
  let _lastUpdateTime = null;
  const _bodyClocks = {
    'lago-sereno': 0,
    'surya-sarovar': 0,
    'lago-brienz-bhojtal': 0,
    'aare-rivers': 0,
    'ponds': 0,
  };

  const _tmpSc = new THREE.Vector3(), _tmpTailM = new THREE.Matrix4(), _tmpTailQ = new THREE.Quaternion(), _tmpTailOff = new THREE.Vector3();
  const _wbEul = new THREE.Euler();
  let hullRock = null; // (x, y, yaw, halfLength, halfBeam) -> heave, pitch, roll of the boats' waves there
  const _swEul = new THREE.Euler(); // swan glide orientation scratch (was allocated every frame)

  const _wbWave = { calm: 0.56, rain: 0, freeze: 0, shoreDist: 14.0, waveScale: 0.72, windStrength: 1, t: 0 };
  const _wbLevel = (x, y) => spec.lake.waterZ + evalGerstnerWave(x, y, _wbWave.t, _wbWave).height;

  function _updateWakeBoatInstances() {
    const wStr = sharedUniforms?.uWindStrength?.value ?? 1.0;
    const rainVal = lakeMat?.uniforms?.uRain?.value ?? 0;
    for (let i = 0; i < wakeBoats.length; i++) {
      const wb = wakeBoats[i];
      const bf = lakeFreezeGroups[wb.lakeId]?.current || 0;
      const bTime = _bodyClocks[wb.lakeId] ?? 0;
      const a = bTime * wb.spd + wb.ph;
      const x = wb.cx + Math.cos(a) * wb.rx;
      const y = wb.cy + Math.sin(a) * wb.ry;
      const dx = -Math.sin(a) * wb.rx * wb.spd;
      const dy = Math.cos(a) * wb.ry * wb.spd;
      const yaw = Math.atan2(-dx, dy);
      const wMat = extLakeById.get(wb.lakeId) || lakeMat;
      const wv = evalGerstnerWave(x, y, bTime, {
        calm: wMat?.uniforms?.uCalm?.value ?? 0.56,
        rain: rainVal,
        freeze: bf,
        shoreDist: 14.0,
        waveScale: 0.72,
        windStrength: wStr,
      });
      const wp = s2t(x, y, spec.lake.waterZ + wv.height);
      const { pitch: wbP, roll: wbR } = waveSlopeToLocalPitchRoll(wv.nx, wv.nz, yaw);
      _wbEul.set(wbP * 0.55, yaw, wbR * 0.55, 'YXZ');
      q4.setFromEuler(_wbEul);
      m4.compose(wp, q4, _tmpSc.set(1, 1, 1));
      wakeBoatHullInst.setMatrixAt(i, m4);
      const o = _wbWave; o.calm = wMat?.uniforms?.uCalm?.value ?? 0.56; o.rain = rainVal; o.freeze = bf; o.windStrength = wStr; o.t = bTime;
      wakeBoatTrailInst.update(i, bTime, _wbLevel, bf > 0.35 ? 0 : Math.max(0, 1.0 - bf / 0.35));
    }
    wakeBoatHullInst.instanceMatrix.needsUpdate = true;
  }

  const _swWave = { calm: 0.52, rain: 0, freeze: 0, shoreDist: 10.0, waveScale: 1.0, windStrength: 1, t: 0 }, _swNext = [];
  const _swLevel = (x, y) => spec.lake.waterZ + evalGerstnerWave(x, y, _swWave.t, _swWave).height;

  function _syncFreezeUniformsAndWakes() {
    for (let i = 0; i < lakeFreezeIds.length; i++) {
      const g = lakeFreezeGroups[lakeFreezeIds[i]];
      for (let j = 0; j < g.mats.length; j++) {
        g.mats[j].uniforms.uFreeze.value = g.current;
      }
    }
    const serenoF = lakeFreezeGroups['lago-sereno'].current;
    if (swanWakeInst) swanWakeInst.visible = serenoF <= 0.35;
    if (aarePetals) aarePetals.visible = lakeFreezeGroups['aare-rivers'].current <= 0.5;
    if (wakeBoatTrailInst) {
      let anyWakeVis = false;
      for (let i = 0; i < wakeBoats.length; i++) {
        const f = lakeFreezeGroups[wakeBoats[i].lakeId]?.current || 0;
        if (f <= 0.35) { anyWakeVis = true; break; }
      }
      wakeBoatTrailInst.visible = anyWakeVis;
      _updateWakeBoatInstances();
    }
  }

  function setLakeFrozen(id, frozen, { instant = false } = {}) {
    const tgt = frozen ? 1 : 0;
    const keys = id === 'all' ? lakeFreezeIds : (lakeFreezeGroups[id] ? [id] : []);
    if (!keys.length) return false;
    const snap = Boolean(instant || viewer.paused);
    for (let i = 0; i < keys.length; i++) {
      const g = lakeFreezeGroups[keys[i]];
      g.target = tgt;
      if (snap) {
        g.progress = tgt;
        g.current = tgt;
      }
    }
    _syncFreezeUniformsAndWakes();
    reflDirty = true;
    pondReflDirty = true;
    return true;
  }

  function snapFreezeTargets() {
    for (let i = 0; i < lakeFreezeIds.length; i++) {
      const g = lakeFreezeGroups[lakeFreezeIds[i]];
      g.progress = g.target;
      g.current = g.target;
    }
    _syncFreezeUniformsAndWakes();
  }

  function getLakeFrozenState() {
    const out = {};
    for (let i = 0; i < lakeFreezeIds.length; i++) {
      const k = lakeFreezeIds[i];
      out[k] = lakeFreezeGroups[k].target >= 0.5;
    }
    return out;
  }

  function getLakeFreezeValue(id) {
    return lakeFreezeGroups[id]?.current ?? 0;
  }

  function isBodyFrozen(id) {
    const g = lakeFreezeGroups[id];
    return Boolean(g && g.target >= 0.5);
  }

  function hasAnyFrozenTarget() {
    for (let i = 0; i < lakeFreezeIds.length; i++) {
      if (lakeFreezeGroups[lakeFreezeIds[i]].target >= 0.5) return true;
    }
    return false;
  }

  let lastReflFrame = -100;
  let reflDirty = true;
  let lastPondReflFrame = -100;
  let pondReflDirty = true;
  let activePondId = null;

  function renderPlanarReflection(camera, frameCount) {
    if (!reflRT || !viewer.renderer || !camera) return;
    if (camera.position.y <= reflPlaneY + 0.08) return;
    if (!viewer.paused && !reflDirty) {
      const moved = camera.position.distanceToSquared(_lastReflPos) > 0.01
        || Math.abs(camera.quaternion.dot(_lastReflQuat)) < 0.99985;
      const minGap = moved ? 3 : 8;
      if (frameCount - lastReflFrame < minGap) return;
    }
    // One heavy off-screen pass per frame (see pass-scheduler.js); explicit invalidations always go through.
    if (passScheduler && !passScheduler.request('reflection', { force: reflDirty || viewer.paused })) return;
    lastReflFrame = frameCount;
    reflDirty = false;
    _lastReflPos.copy(camera.position);
    _lastReflQuat.copy(camera.quaternion);

    const r = viewer.renderer;
    reflCam.copy(camera);
    reflCam.position.y = 2 * reflPlaneY - camera.position.y;
    _lookDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _lookDir.y = -_lookDir.y;
    _upDir.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _upDir.y = -_upDir.y;
    reflCam.up.copy(_upDir);
    _lookAt.copy(reflCam.position).add(_lookDir);
    reflCam.lookAt(_lookAt);
    reflCam.updateMatrixWorld(true);
    reflCam.updateProjectionMatrix();

    // Save unmodified projection matrix for screen-space sampling, then apply Lengyel oblique near-plane clipping
    // (clips all submerged geometry cleanly with ZERO renderer.clippingPlanes dual-shader recompilation!).
    reflMat4.multiplyMatrices(reflCam.projectionMatrix, reflCam.matrixWorldInverse);
    applyObliqueNearPlane(reflCam, reflPlaneY, 0.025);

    const prevVis = waterMeshes.map((m) => m.visible);
    waterMeshes.forEach((m) => { m.visible = false; });
    const prevSkipVis = reflSkipList.map((m) => m.visible);
    for (let i = 0; i < reflSkipList.length; i++) reflSkipList[i].visible = false;

    const prevRT = r.getRenderTarget();
    const prevShadowAuto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false; r.shadowMap.partialScene = true;
    try {
      r.setRenderTarget(reflRT);
      r.clear();
      r.render(viewer.scene, reflCam);
    } finally {
      r.setRenderTarget(prevRT);
      r.shadowMap.autoUpdate = prevShadowAuto; r.shadowMap.partialScene = false;
      for (let i = 0; i < waterMeshes.length; i++) waterMeshes[i].visible = prevVis[i];
      for (let i = 0; i < reflSkipList.length; i++) reflSkipList[i].visible = prevSkipVis[i];
    }
  }

  // On-demand real-time planar mirror reflections for the closest nearby frustum-visible elevated/garden pond.
  // Skips completely (0.00 ms GPU cost!) whenever no elevated pond is near & inside camera frustum!
  function renderPondReflection(camera, frameCount) {
    for (let i = 0; i < pondMats.length; i++) {
      pondMats[i].uniforms.uUsePlanar.value = 0.0;
    }
    if (!pondReflRT || !viewer.renderer || !camera || !pondReflCandidates.length) {
      activePondId = null;
      return;
    }
    camera.updateMatrixWorld(false);
    _projScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _camFrustum.setFromProjectionMatrix(_projScreenMat);

    let best = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < pondReflCandidates.length; i++) {
      const c = pondReflCandidates[i];
      if (camera.position.y <= c.waterZ + 0.06) continue;
      const dSq = camera.position.distanceToSquared(c.sphere.center);
      if (dSq > c.maxDist * c.maxDist || dSq >= bestDistSq) continue;
      if (!_camFrustum.intersectsSphere(c.sphere)) continue;
      best = c;
      bestDistSq = dSq;
    }
    if (!best) {
      activePondId = null;
      return;
    }

    best.mat.uniforms.uReflTex.value = pondReflRT.texture;
    best.mat.uniforms.uReflMatrix.value = pondReflMat4;
    best.mat.uniforms.uReflPlaneY.value = best.waterZ;
    best.mat.uniforms.uUsePlanar.value = 1.0;
    best.mat.uniforms.uPlanarMix.value = 0.88;

    const switched = best.id !== activePondId;
    activePondId = best.id;
    if (!viewer.paused && !pondReflDirty && !switched) {
      const moved = camera.position.distanceToSquared(_lastPondPos) > 0.01
        || Math.abs(camera.quaternion.dot(_lastPondQuat)) < 0.99985;
      const minGap = moved ? 3 : 8;
      if (frameCount - lastPondReflFrame < minGap) return;
    }
    if (passScheduler && !passScheduler.request('pondReflection', { force: pondReflDirty || switched || viewer.paused })) return;
    lastPondReflFrame = frameCount;
    pondReflDirty = false;
    _lastPondPos.copy(camera.position);
    _lastPondQuat.copy(camera.quaternion);

    const r = viewer.renderer;
    pondReflCam.copy(camera);
    pondReflCam.position.y = 2 * best.waterZ - camera.position.y;
    _lookDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _lookDir.y = -_lookDir.y;
    _upDir.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _upDir.y = -_upDir.y;
    pondReflCam.up.copy(_upDir);
    _lookAt.copy(pondReflCam.position).add(_lookDir);
    pondReflCam.lookAt(_lookAt);
    pondReflCam.updateMatrixWorld(true);
    pondReflCam.updateProjectionMatrix();

    pondReflMat4.multiplyMatrices(pondReflCam.projectionMatrix, pondReflCam.matrixWorldInverse);
    applyObliqueNearPlane(pondReflCam, best.waterZ, 0.025);

    const prevVis = waterMeshes.map((m) => m.visible);
    waterMeshes.forEach((m) => { m.visible = false; });
    const prevSkipVis = reflSkipList.map((m) => m.visible);
    for (let i = 0; i < reflSkipList.length; i++) reflSkipList[i].visible = false;

    const prevRT = r.getRenderTarget();
    const prevShadowAuto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false; r.shadowMap.partialScene = true;
    try {
      r.setRenderTarget(pondReflRT);
      r.clear();
      r.render(viewer.scene, pondReflCam);
    } finally {
      r.setRenderTarget(prevRT);
      r.shadowMap.autoUpdate = prevShadowAuto; r.shadowMap.partialScene = false;
      for (let i = 0; i < waterMeshes.length; i++) waterMeshes[i].visible = prevVis[i];
      for (let i = 0; i < reflSkipList.length; i++) reflSkipList[i].visible = prevSkipVis[i];
    }
  }

  const _tmpDrawSz = new THREE.Vector2();
  const _tmpClearCol = new THREE.Color();
  const _lastDepthPos = new THREE.Vector3(1e9, 1e9, 1e9);
  const _lastDepthQuat = new THREE.Quaternion();
  let _depthDirty = true;
  let _depthValid = false;
  let _lastKoiDepthFrame = -100;
  let _depthHideObjects = [];

  // Renders opaque underwater scene color (HalfFloat) + depth (DepthTexture) into sceneDepthRT in ONE pass
  // with overrideMaterial = null (reuses already-compiled HalfFloat PBR programs -> 0 extra shader compiles!).
  function renderSceneDepth(camera, frameCount = 0) {
    if (!sceneDepthRT || !viewer.renderer || !camera) return false;
    const nearKoi = Boolean(koiCenterWorld && !viewer.paused
      && camera.position.distanceToSquared(koiCenterWorld) < 38.0 * 38.0
      && (frameCount - _lastKoiDepthFrame) >= 3);
    const moved = _depthDirty || nearKoi
      || camera.position.distanceToSquared(_lastDepthPos) > 1e-4
      || Math.abs(camera.quaternion.dot(_lastDepthQuat)) < 0.999995;
    if (!moved && _depthValid) return true;
    _depthDirty = false;
    if (nearKoi) _lastKoiDepthFrame = frameCount;
    _lastDepthPos.copy(camera.position);
    _lastDepthQuat.copy(camera.quaternion);
    const r = viewer.renderer;
    const hidden = [];
    for (let i = 0; i < waterMeshes.length; i++) {
      if (waterMeshes[i]?.visible) { waterMeshes[i].visible = false; hidden.push(waterMeshes[i]); }
    }
    for (let i = 0; i < _depthHideObjects.length; i++) {
      if (_depthHideObjects[i]?.visible) { _depthHideObjects[i].visible = false; hidden.push(_depthHideObjects[i]); }
    }
    // Hide distant non-underwater reflSkipList items EXCEPT keep underwater Koi fish & Spiaggia pebbles visible!
    for (let i = 0; i < reflSkipList.length; i++) {
      const o = reflSkipList[i];
      if (o?.visible && !o.userData?.keepInUnderPass) {
        o.visible = false;
        hidden.push(o);
      }
    }
    viewer.scene.traverseVisible((o) => {
      if (o.isPoints || o.isLine || (o.isMesh && (o.material?.transparent || o.material?.alphaTest > 0))) {
        o.visible = false; hidden.push(o);
      }
    });
    const prevRT = r.getRenderTarget();
    const prevOverride = viewer.scene.overrideMaterial;
    const prevBg = viewer.scene.background;
    const prevShadowAuto = r.shadowMap.autoUpdate;
    const prevFogDensity = viewer.scene.fog?.density;
    const hasClearApi = typeof r.getClearColor === 'function' && typeof r.setClearColor === 'function';
    const prevClearAlpha = hasClearApi && typeof r.getClearAlpha === 'function' ? r.getClearAlpha() : 1;
    if (hasClearApi) r.getClearColor(_tmpClearCol);
    try {
      r.shadowMap.autoUpdate = false; r.shadowMap.partialScene = true;
      viewer.scene.background = null;
      viewer.scene.overrideMaterial = null;
      // Zero uniform fog density during underwater capture (0 shader compiles!) so LAKE_FRAG never double-fogs underCol
      if (viewer.scene.fog && typeof prevFogDensity === 'number') viewer.scene.fog.density = 0;
      r.setRenderTarget(sceneDepthRT);
      if (hasClearApi) r.setClearColor(0x000000, 1);
      r.clear(true, true, false);
      r.render(viewer.scene, camera);
      _legacyDepthCount++;
      _depthValid = true;
    } catch {
      _depthValid = false;
    } finally {
      if (viewer.scene.fog && typeof prevFogDensity === 'number') viewer.scene.fog.density = prevFogDensity;
      if (hasClearApi) r.setClearColor(_tmpClearCol, prevClearAlpha);
      viewer.scene.overrideMaterial = prevOverride;
      viewer.scene.background = prevBg;
      r.shadowMap.autoUpdate = prevShadowAuto; r.shadowMap.partialScene = false;
      r.setRenderTarget(prevRT);
      for (let i = hidden.length - 1; i >= 0; i--) hidden[i].visible = true;
    }
    return _depthValid;
  }

  let _currentGrade = 'day';
  let _currentTheme = {
    zen: '#1a5ea8', hor: '#a8d0ee', sunInt: 1.05, skyAmb: [0.32, 0.40, 0.52], calm: 0.52, lant: 0.15,
  };
  function computeSunIntensity(gradeName, theme, rain = 0) {
    const rainSunMul = 1.0 - rain * 0.52;
    const isDarkGrade = gradeName === 'night' || gradeName === 'dusk' || gradeName === 'aurora';
    if (isDarkGrade) return theme.sunInt * rainSunMul;
    if (viewer.env?.sun) {
      return Math.max(0.01, Math.min(1.25, (viewer.env.sun.intensity / 4.8) * rainSunMul));
    }
    return theme.sunInt * rainSunMul;
  }

  function update(time, camera, rain = 0, frameCount = 0, dtOverride = null, focusWorld = null, waveSpeed = RIPPLE.speed) {
    // Smoothly step per-lake winter glacier uFreeze transitions (~1.3 s) & accumulate freeze-damped clocks
    const rawDt = dtOverride !== null && Number.isFinite(dtOverride)
      ? dtOverride
      : (_lastUpdateTime === null ? 0.016 : Math.max(0, time - _lastUpdateTime));
    const stepDt = Math.min(0.05, Math.max(0.001, rawDt));
    const syncClockDirectly = _lastUpdateTime === null || viewer.paused || rawDt <= 0;
    _lastUpdateTime = time;

    for (let i = 0; i < lakeFreezeIds.length; i++) {
      const g = lakeFreezeGroups[lakeFreezeIds[i]];
      if (Math.abs(g.progress - g.target) > 1e-4) {
        if (viewer.paused) {
          g.progress = g.target;
        } else {
          const delta = stepDt / FREEZE_DURATION_S;
          g.progress = g.target > g.progress
            ? Math.min(g.target, g.progress + delta)
            : Math.max(g.target, g.progress - delta);
        }
        g.current = smoothstep01(g.progress);
      } else {
        g.current = g.target;
      }
    }
    for (const key of Object.keys(_bodyClocks)) {
      const f = lakeFreezeGroups[key]?.current || 0;
      const moveScale = 1.0 - smoothstep01(f / 0.55);
      if (syncClockDirectly && f < 0.005) _bodyClocks[key] = time;
      else if (!syncClockDirectly) _bodyClocks[key] += stepDt * moveScale;
    }
    _syncFreezeUniformsAndWakes();

    // Update animated Koi BEFORE sceneDepthRT capture so refracted underwater Koi stay in exact sync!
    const pondF = lakeFreezeGroups.ponds.current;
    const koiTime = _bodyClocks.ponds;
    if (koiBodyInst && koiList.length) {
      const koiBobMul = 1.0 - pondF;
      for (let i = 0; i < koiList.length; i++) {
        const k = koiList[i];
        const a = koiTime * k.spd + k.phase;
        const x = k.cx + Math.cos(a) * k.rx;
        const y = k.fig8 ? k.cy + Math.sin(a * 2) * k.ry * 0.65 : k.cy + Math.sin(a) * k.ry;
        const dx = -Math.sin(a) * k.rx * k.spd;
        const dy = (k.fig8 ? Math.cos(a * 2) * 2 * k.ry * 0.65 : Math.cos(a) * k.ry) * k.spd;
        const yaw = Math.atan2(-dx, dy);
        const wp = s2t(x, y, k.z + Math.sin(koiTime * 1.9 + k.phase) * 0.014 * koiBobMul);
        q4.setFromAxisAngle(up, yaw);
        _tmpSc.setScalar(k.sc);
        m4.compose(wp, q4, _tmpSc);
        koiBodyInst.setMatrixAt(i, m4);
        _tmpTailOff.set(0, 0, 0.25 * k.sc).applyQuaternion(q4).add(wp);
        _tmpTailQ.setFromAxisAngle(up, yaw + Math.sin(koiTime * 7.8 + k.phase) * 0.34 * koiBobMul);
        _tmpTailM.compose(_tmpTailOff, _tmpTailQ, _tmpSc);
        koiTailInst.setMatrixAt(i, _tmpTailM);
      }
      koiBodyInst.instanceMatrix.needsUpdate = true;
      koiTailInst.instanceMatrix.needsUpdate = true;
    }

    // Once the main pass has offered its colour + depth (grab path), no off-screen scene render is needed at all.
    const hasDepth = _grabSupported === true && _refractionMode !== 'legacy' ? true : renderSceneDepth(camera, frameCount);
    if (viewer.renderer?.getDrawingBufferSize) viewer.renderer.getDrawingBufferSize(_tmpDrawSz);
    const invW = _tmpDrawSz.x > 0 ? 1 / _tmpDrawSz.x : 1 / 1280;
    const invH = _tmpDrawSz.y > 0 ? 1 / _tmpDrawSz.y : 1 / 800;

    // Live sun intensity synchronized with viewer.env while strictly honoring dusk/night/aurora caps!
    const envSunInt = computeSunIntensity(_currentGrade, _currentTheme, rain);

    for (const m of allWaterMats) {
      m.uniforms.uTime.value = time;
      m.uniforms.uRain.value = rain;
      if (hasDepth && sceneDepthRT?.depthTexture) {
        m.uniforms.uDepthTex.value = sceneDepthRT.depthTexture;
        m.uniforms.uUnderTex.value = sceneDepthRT.texture;
        m.uniforms.uHasDepth.value = 1.0;
        m.uniforms.uHasUnder.value = 1.0;
        m.uniforms.uInvRes.value.set(invW, invH);
      } else {
        m.uniforms.uDepthTex.value = null;
        m.uniforms.uUnderTex.value = null;
        m.uniforms.uHasDepth.value = 0.0;
        m.uniforms.uHasUnder.value = 0.0;
      }
      if (camera) {
        m.uniforms.uCamNear.value = camera.near || 0.05;
        m.uniforms.uCamFar.value = camera.far || 3200.0;
      }
      if (viewer.env) {
        m.uniforms.uSunDir.value.copy(viewer.env.sunDir);
        m.uniforms.uSunCol.value.copy(viewer.env.sun.color);
        m.uniforms.uSunIntensity.value = envSunInt;
        m.uniforms.uFogCol.value.copy(viewer.env.fog.color);
        m.uniforms.uFogDensity.value = viewer.env.fog.density;
      }
    }
    for (const fm of [wfMat, plungeFoamMat]) {
      fm.uniforms.uTime.value = time;
      if (viewer.env) {
        fm.uniforms.uSunDir.value.copy(viewer.env.sunDir);
        fm.uniforms.uSunCol.value.copy(viewer.env.sun.color);
        fm.uniforms.uSunIntensity.value = envSunInt;
        fm.uniforms.uFogCol.value.copy(viewer.env.fog.color);
        fm.uniforms.uFogDensity.value = viewer.env.fog.density;
      }
    }

    // Gentle instanced swan spline gliding coupled to real Gerstner waves + GPU ripple wakes!
    const serenoF = lakeFreezeGroups['lago-sereno'].current;
    const swanTime = _bodyClocks['lago-sereno'];
    const swanWakeScale = Math.max(0, 1.0 - serenoF / 0.35);
    const windStr = sharedUniforms?.uWindStrength?.value ?? 1.0;
    if (swanBodyInst && swans.length) {
      for (let i = 0; i < swans.length; i++) {
        const sw = swans[i];
        const a = swanTime * sw.speed + sw.phase;
        const x = sw.center[0] + Math.cos(a) * sw.rx;
        const y = sw.center[1] + Math.sin(a) * sw.ry;
        const dx = -Math.sin(a) * sw.rx;
        const dy = Math.cos(a) * sw.ry;
        const yaw = Math.atan2(-dx, dy);
        const wv = evalGerstnerWave(x, y, swanTime, {
          calm: lakeMat.uniforms.uCalm.value, rain, freeze: serenoF, shoreDist: 10.0, waveScale: 1.0, windStrength: windStr,
        });
        const rk = serenoF < 0.35 ? hullRock?.(x, y, yaw, 0.5, 0.22) : null; // a passing boat's waves lift the swan too
        const wp = s2t(x, y, spec.lake.waterZ + wv.height + (rk ? rk.heave : 0));
        const { pitch: swP, roll: swR } = waveSlopeToLocalPitchRoll(wv.nx, wv.nz, yaw);
        _swEul.set(swP * 0.45 + (rk ? rk.pitch * 0.8 : 0), yaw, swR * 0.45 + (rk ? rk.roll * 0.8 : 0), 'YXZ');
        q4.setFromEuler(_swEul);
        m4.compose(wp, q4, _tmpSc.set(1, 1, 1));
        swanBodyInst.setMatrixAt(i, m4);
        swanBeakInst.setMatrixAt(i, m4);
        _swWave.calm = lakeMat.uniforms.uCalm.value; _swWave.rain = rain; _swWave.freeze = serenoF; _swWave.windStrength = windStr; _swWave.t = swanTime;
        swanWakeInst.update(i, swanTime, _swLevel, swanWakeScale);
        // Paddling feet: a small push now and then (by the clock, so it does not depend on the frame rate).
        if (serenoF < 0.2 && swanTime > (_swNext[i] || 0)) { _swNext[i] = swanTime + 0.55 + 0.2 * Math.sin(i * 7.1); addWave(x, y, 0.34, -0.006); }
        else if (_swNext[i] > swanTime + 2) _swNext[i] = 0;
      }
      swanBodyInst.instanceMatrix.needsUpdate = true;
      swanBeakInst.instanceMatrix.needsUpdate = true;
    }

    // Step GPU 2D Shallow-Water Ripple Simulator (ping-pong FBOs) & bind live heightfield to water shaders!
    const hasRipple = stepRippleSim(camera, rain, time, focusWorld, stepDt, waveSpeed);
    const activeRippleRT = ripplePing === 0 ? rippleRT0 : rippleRT1;
    for (const m of allWaterMats) {
      if (hasRipple && activeRippleRT) {
        m.uniforms.uRippleTex.value = activeRippleRT.texture;
        m.uniforms.uHasRipple.value = 1.0;
        m.uniforms.uRippleOrigin.value.copy(rippleOrigin);
      } else {
        m.uniforms.uHasRipple.value = 0.0;
      }
    }

    // Wake-boat hulls & trails already updated by _syncFreezeUniformsAndWakes() above!

    // Gentle downstream drift of delicate sakura/wisteria petals on Fiume Aare under Ponte dei Fiori
    const aareTime = _bodyClocks['aare-rivers'];
    if (aarePetalSeeds.length && aarePetals.visible && (frameCount % 2 === 0 || viewer.paused)) {
      for (let i = 0; i < aarePetalSeeds.length; i++) {
        const [bx, by, s, rot, spd] = aarePetalSeeds[i];
        const driftX = -152 + (((bx + 152) - aareTime * spd) % 28 + 28) % 28;
        const driftY = by + Math.sin(aareTime * 0.7 + i) * 0.35;
        q4.setFromAxisAngle(up, rot + aareTime * 0.18 * (i % 2 === 0 ? 1 : -1));
        m4.compose(s2t(driftX, driftY, spec.lake.waterZ + 0.022), q4, _tmpSc.set(s, 1, s));
        aarePetals.setMatrixAt(i, m4);
      }
      aarePetals.instanceMatrix.needsUpdate = true;
    }

    // Gerstner-coupled bobbing & gentle wave-slope tilt on floating lotus lanterns!
    if (lanternBases && lanternGlows) {
      lanternLocs.forEach(([x, y, z, ph, bodyId = 'lago-sereno'], i) => {
        const lf = lakeFreezeGroups[bodyId]?.current || 0;
        const lTime = _bodyClocks[bodyId] ?? swanTime;
        const lantBob = 1.0 - lf;
        const wv = bodyId === 'ponds'
          ? { height: Math.sin(lTime * 1.4 + ph) * 0.012 * lantBob, nx: 0, nz: 0 }
          : evalGerstnerWave(x, y, lTime, { calm: lakeMat.uniforms.uCalm.value, rain, freeze: lf, shoreDist: 8.0, waveScale: 1.0, windStrength: windStr });
        const ox = Math.cos(lTime * 0.25 + ph) * 0.12 * lantBob;
        const lYaw = ph * 0.4;
        const { pitch: lP, roll: lR } = waveSlopeToLocalPitchRoll(wv.nx, wv.nz, lYaw);
        const rk = bodyId === 'lago-sereno' && lf < 0.35 ? hullRock?.(x + ox, y, lYaw, 0.18, 0.16) : null, lift = wv.height + (rk ? rk.heave : 0);
        _swEul.set(lP * 0.65 + (rk ? rk.pitch * 0.9 : 0), lYaw, lR * 0.65 + (rk ? rk.roll * 0.9 : 0), 'YXZ');
        q4.setFromEuler(_swEul);
        m4.compose(s2t(x + ox, y, z + lift), q4, _tmpSc.set(1, 1, 1));
        lanternBases.setMatrixAt(i, m4);
        m4.compose(s2t(x + ox, y, z + lift + 0.06), q4, _tmpSc.set(1, 1, 1));
        lanternGlows.setMatrixAt(i, m4);
      });
      lanternBases.instanceMatrix.needsUpdate = true;
      lanternGlows.instanceMatrix.needsUpdate = true;
    }

    // Gentle pulse on fountain plume & waterfall plunge foam
    mainJet.scale.set(1, 0.94 + 0.08 * Math.sin(time * 6.5), 1);
    const rs = 0.92 + 0.10 * Math.sin(time * 4.2);
    splashRing.scale.set(rs, 1, rs);
    const wfS = 0.95 + 0.08 * Math.sin(time * 5.6);
    wfFoam.scale.set(wfS * 1.18, 1, wfS * 0.86);
    const jhS = 0.94 + 0.08 * Math.sin(time * 6.2 + 1.1);
    jharnaFoam.scale.set(jhS * 0.96, 1, jhS * 1.65);

    renderPlanarReflection(camera, frameCount);
    renderPondReflection(camera, frameCount);
  }

  function updateLighting(gradeName, rain = 0, diwaliOn = false) {
    // Physically calibrated sky/ambient downwelling irradiance across EVERY water body (lakes, Aare, AND all ponds!)
    // Dusk / Night / Aurora drop downwelling irradiance to 0.01-0.05 -> obsidian mirror reflecting glowing lanterns!
    const themes = {
      day:      { zen: '#164d8e', hor: '#96bee0', sunInt: 0.96, skyAmb: [0.28, 0.37, 0.49], calm: 0.42, lant: 0.15 },
      golden:   { zen: '#1d457c', hor: '#d6a476', sunInt: 0.52, skyAmb: [0.28, 0.25, 0.23], calm: 0.46, lant: 2.6  },
      sunset:   { zen: '#23245a', hor: '#c86f58', sunInt: 0.36, skyAmb: [0.21, 0.15, 0.19], calm: 0.56, lant: 5.4  },
      dusk:     { zen: '#09173d', hor: '#3c507c', sunInt: 0.03, skyAmb: [0.024, 0.034, 0.054], calm: 0.78, lant: 6.0  },
      night:    { zen: '#02060f', hor: '#0c1526', sunInt: 0.01, skyAmb: [0.010, 0.015, 0.026], calm: 0.88, lant: 6.8  },
      aurora:   { zen: '#030e1c', hor: '#09343a', sunInt: 0.02, skyAmb: [0.012, 0.034, 0.038], calm: 0.90, lant: 6.8  },
      overcast: { zen: '#506472', hor: '#98a7b0', sunInt: 0.22, skyAmb: [0.33, 0.38, 0.42], calm: 0.36, lant: 1.6  },
    };
    const t = themes[gradeName] || themes.day;
    _currentGrade = gradeName || 'day';
    _currentTheme = t;
    const rainAmbMul = 1.0 - rain * 0.18;
    const sunInt = computeSunIntensity(_currentGrade, t, rain);
    const ambR = t.skyAmb[0] * rainAmbMul;
    const ambG = t.skyAmb[1] * rainAmbMul;
    const ambB = t.skyAmb[2] * rainAmbMul;
    const diwVal = diwaliOn ? 1.0 : 0.0;

    // Update EVERY single water material uniformly (lakes, extended lakes, Aare rivers, AND every major/pocket/rill pond!)
    for (const m of allWaterMats) {
      m.uniforms.uSkyZenith.value.set(t.zen);
      m.uniforms.uSkyHorizon.value.set(t.hor);
      m.uniforms.uSunIntensity.value = sunInt;
      m.uniforms.uSkyAmbient.value.set(ambR, ambG, ambB);
      m.uniforms.uDiwali.value = diwVal;
      const baseC = m.userData.baseCalm ?? 0.55;
      m.uniforms.uCalm.value = Math.max(0.20, Math.min(0.94, baseC * 0.55 + t.calm * 0.45 - rain * 0.22));
      if (viewer.env) {
        m.uniforms.uSunDir.value.copy(viewer.env.sunDir);
        m.uniforms.uSunCol.value.copy(viewer.env.sun.color);
        m.uniforms.uFogCol.value.copy(viewer.env.fog.color);
        m.uniforms.uFogDensity.value = viewer.env.fog.density;
      }
    }
    for (const am of aareMats) {
      am.uniforms.uCalm.value = Math.max(0.18, 0.32 - rain * 0.10);
    }
    const wfWarm = diwaliOn ? (gradeName === 'day' || gradeName === 'overcast' ? 0.42 : 1.38) : (gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora' ? 0.85 : gradeName === 'golden' ? 0.45 : 0.08);
    for (const fm of [wfMat, plungeFoamMat]) {
      fm.uniforms.uSkyHorizon.value.set(t.hor);
      fm.uniforms.uSunIntensity.value = sunInt;
      fm.uniforms.uSkyAmbient.value.set(ambR, ambG, ambB);
      if (fm.uniforms.uWarmGlow) fm.uniforms.uWarmGlow.value = wfWarm;
      if (viewer.env) {
        fm.uniforms.uSunDir.value.copy(viewer.env.sunDir);
        fm.uniforms.uSunCol.value.copy(viewer.env.sun.color);
        fm.uniforms.uFogCol.value.copy(viewer.env.fog.color);
        fm.uniforms.uFogDensity.value = viewer.env.fog.density;
      }
    }
    const dark = gradeName === 'night' || gradeName === 'aurora';
    // Lit by the scene like the rest of the water, the wakes only lose a little of their white after dark.
    wakeRibbonMat.opacity = dark ? 0.55 : 0.92; swanWakeMat.opacity = dark ? 0.5 : 0.8;
    _syncFreezeUniformsAndWakes();
    lanternGlowMat.emissiveIntensity = t.lant;
  }

  return {
    group,
    lakeMesh,
    waterMeshes,
    reflRT,
    pondReflRT,
    sceneDepthRT,
    depthOnlyMat,
    rippleRT0,
    rippleRT1,
    rippleMat,
    pondMats,
    allWaterMats,
    lakeFreezeGroups,
    wfMat,
    plungeFoamMat,
    swanWakeInst,
    wakeBoatTrailInst,
    getActivePondId() { return activePondId; },
    addRipple,
    addWave,
    setHullRock(fn) { hullRock = fn; },
    /** Is there water at a plan point? The same map the wave grid runs on; null without one. */
    get openAt() { return openAt; },
    getSurfaceState,
    getPendingRippleCount() { return pendingRipples.length; },
    getWaveHeightAndNormal,
    prewarmRipples,
    setLakeFrozen,
    snapFreezeTargets,
    getLakeFrozenState,
    getLakeFreezeValue,
    isBodyFrozen,
    hasAnyFrozenTarget,
    update,
    updateLighting,
    setReflectionSkipList(list) { reflSkipList = Array.isArray(list) ? list : []; },
    setDepthHideList(list) { _depthHideObjects = Array.isArray(list) ? list : []; },
    invalidateReflection() { reflDirty = true; pondReflDirty = true; _depthDirty = true; lastReflFrame = -100; lastPondReflFrame = -100; },
    setPassScheduler(s) { passScheduler = s || null; },
    setRefractionMode(mode) { _refractionMode = mode === 'legacy' ? 'legacy' : 'auto'; _depthDirty = true; },
    getRefractionStats() {
      return {
        mode: _grabSupported === true ? 'grab' : 'legacy-rerender',
        grabs: _grabCount,
        legacyDepthRenders: _legacyDepthCount,
        rejects: { ..._grabRejects },
      };
    },
    dispose() {
      if (grabScene && viewer.scene) viewer.scene.onBeforeRender = _prevSceneBeforeRender || (() => {});
      grabMat?.dispose();
      grabScene?.children[0]?.geometry?.dispose();
      reflRT?.dispose();
      pondReflRT?.dispose();
      sceneDepthRT?.depthTexture?.dispose();
      sceneDepthRT?.dispose();
      depthOnlyMat?.dispose();
      rippleRT0?.dispose();
      rippleRT1?.dispose();
      rippleGeo?.dispose();
      rippleMat?.dispose();
      bankTex?.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
