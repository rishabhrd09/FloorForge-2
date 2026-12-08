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
import { mulberry32 } from '../util.js';
import {
  addCyl, addSphere, buildBucketGeo, makeBucket, pointInPoly, polyBounds,
  pushQuad, pushTri, rgb, s2t, signedDistPoly,
} from './geo.js';

const LAKE_VERT = /* glsl */`
attribute float aDepth;
attribute float aShore;
attribute float aFade;
varying vec3 vWorld;
varying vec4 vReflProj;
varying float vDepth;
varying float vShore;
varying float vFade;
uniform mat4 uReflMatrix;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vReflProj = uReflMatrix * wp;
  vDepth = aDepth;
  vShore = aShore;
  vFade = aFade;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const LAKE_FRAG = /* glsl */`
precision highp float;
varying vec3 vWorld;
varying vec4 vReflProj;
varying float vDepth;
varying float vShore;
varying float vFade;

uniform float uTime;
uniform float uRain;
uniform float uUsePlanar;
uniform float uPlanarMix;
uniform float uOpacity;
uniform float uCalm;
uniform float uGlacial;
uniform vec2 uFlowDir;
uniform sampler2D uReflTex;
uniform vec3 uShallowCol;
uniform vec3 uDeepCol;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uFogCol;
uniform float uFogDensity;

float h2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x),
             mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y);
}
float waveH(vec2 p, float t, vec2 flow) {
  vec2 fp = p - flow * t;
  // Slightly wind-elongated Lugano / Lungern alpine wavelets + fine capillary sparkle
  vec2 wA = vec2(fp.x * 0.34, fp.y * 0.62);
  vec2 wB = vec2(fp.x * 0.88, fp.y * 1.38);
  float w = 0.0;
  w += n2(wA + vec2(t * 0.22, t * 0.13)) * 0.42;
  w += n2(wB - vec2(t * 0.29, -t * 0.21)) * 0.27;
  w += n2(fp * 2.15 + vec2(-t * 0.48, t * 0.35)) * 0.18;
  w += n2(fp * 4.85 + vec2(t * 0.74, t * 0.56)) * 0.09;
  w += n2(fp * 9.40 - vec2(t * 0.92, -t * 0.68)) * 0.04;
  return w;
}
float rainRipples(vec2 p, float t) {
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float sc = i == 0 ? 0.58 : 0.92;
    vec2 cell = floor(p * sc);
    vec2 f = fract(p * sc) - 0.5;
    float rnd = h2(cell + float(i) * 31.7);
    float age = fract(t * (0.85 + rnd * 0.45) + rnd);
    vec2 center = (vec2(h2(cell + 4.1), h2(cell + 9.3)) - 0.5) * 0.45;
    float d = length(f - center);
    float ring = sin((d - age * 0.48) * 58.0) * exp(-abs(d - age * 0.48) * 18.0) * (1.0 - age);
    sum += ring;
  }
  return sum;
}

void main() {
  vec2 wp = vWorld.xz;
  float eps = 0.13;
  float amp = mix(0.072, 0.019, uCalm) * (1.0 + uRain * 0.65 + uGlacial * 0.55);
  float h0 = waveH(wp, uTime, uFlowDir);
  float hx = waveH(wp + vec2(eps, 0.0), uTime, uFlowDir);
  float hz = waveH(wp + vec2(0.0, eps), uTime, uFlowDir);
  vec2 grad = vec2(hx - h0, hz - h0) / eps * amp;
  if (uRain > 0.01) {
    float r0 = rainRipples(wp, uTime);
    float rx = rainRipples(wp + vec2(0.05, 0.0), uTime);
    float rz = rainRipples(wp + vec2(0.0, 0.05), uTime);
    grad += vec2(rx - r0, rz - r0) * 0.042 * uRain;
  }
  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = max(dot(N, V), 0.0);

  // Depth-graded crystal emerald-turquoise shallows -> deep alpine jade-sapphire
  float dNorm = clamp(vDepth / 2.65, 0.0, 1.0);
  vec3 waterBody = mix(uShallowCol, uDeepCol, pow(dNorm, 0.70));

  // Interlaken glacial-flour milky-turquoise scattering & flowing downstream silk streaks!
  if (uGlacial > 0.01) {
    vec2 fdir = length(uFlowDir) > 0.001 ? normalize(uFlowDir) : vec2(1.0, 0.0);
    vec2 fperp = vec2(-fdir.y, fdir.x);
    vec2 fuv = vec2(dot(wp, fdir) * 0.11 - uTime * 0.95, dot(wp, fperp) * 0.56);
    float streak1 = n2(fuv);
    float streak2 = n2(fuv * vec2(1.8, 2.3) + vec2(-uTime * 0.65, 3.7));
    float milky = smoothstep(0.32, 0.85, streak1 * 0.55 + streak2 * 0.45);
    float rapid = pow(smoothstep(0.68, 0.96, streak1 * streak2 * 1.45), 2.0);
    float dayGlow = clamp(uSunDir.y * 2.1 + 0.36, 0.24, 1.0);
    waterBody = mix(waterBody, mix(uShallowCol * 1.24, vec3(0.46, 0.96, 0.90), 0.35), milky * 0.42 * uGlacial * dayGlow);
    waterBody = mix(waterBody, vec3(0.92, 0.99, 0.99), rapid * 0.48 * uGlacial * dayGlow);
  }

  // Subtle sunlit animated underwater caustic shimmer in turquoise shallows
  float causticMask = (1.0 - smoothstep(0.0, 0.58, dNorm)) * clamp(uSunDir.y * 2.2, 0.10, 1.0);
  if (causticMask > 0.01) {
    float c1 = n2(wp * 1.45 + vec2(uTime * 0.35, -uTime * 0.25));
    float c2 = n2(wp * 1.95 - vec2(uTime * 0.28, uTime * 0.41));
    float caust = pow(clamp(1.0 - abs(c1 - c2) * 3.8, 0.0, 1.0), 3.0);
    waterBody += vec3(0.28, 0.46, 0.42) * caust * causticMask * 0.44;
  }

  // Analytic sky reflection + high-res real-time planar mirror reflection
  vec3 R = reflect(-V, N);
  float ry = clamp(R.y, 0.0, 1.0);
  vec3 skyRefl = mix(uSkyHorizon * 0.72, uSkyZenith, pow(ry, 0.45));
  vec3 reflCol = skyRefl;
  if (uUsePlanar > 0.5 && vReflProj.w > 0.001) {
    vec2 ruv = vReflProj.xy / vReflProj.w * 0.5 + 0.5;
    ruv += N.xz * mix(0.034, 0.011, uCalm);
    vec2 edge = smoothstep(0.0, 0.025, ruv) * (1.0 - smoothstep(0.975, 1.0, ruv));
    vec3 planar = texture2D(uReflTex, clamp(ruv, 0.002, 0.998)).rgb;
    reflCol = mix(skyRefl, planar, edge.x * edge.y * uPlanarMix);
  }

  // Schlick Fresnel (crisp low-angle mirror reflection of peaks, Raj Niwas & Northern Lights;
  // rich jewel turquoise-sapphire water depth from high aerial panoramas!)
  float f0 = mix(0.04, 0.14, uCalm) * (1.0 - uGlacial * 0.55);
  float maxFres = uUsePlanar > 0.5 ? mix(0.88, 0.46, uGlacial) : 0.44;
  float fres = clamp(f0 + (1.0 - f0) * pow(1.0 - ndv, 3.3), 0.0, maxFres);
  vec3 col = mix(waterBody, reflCol, fres);

  // Crisp twinkling sun specular glitter trail
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);
  float specBroad = pow(max(dot(N, H), 0.0), 96.0) * 0.42;
  float specSharp = pow(max(dot(N, H), 0.0), 620.0) * 2.4;
  col += uSunCol * (specBroad + specSharp) * smoothstep(-0.08, 0.14, L.y);

  // Crisp Lake Como triple-band white lapping shoreline wavelets & meniscus foam (Photos 1, 4, 8!)
  float foamNoise = n2((wp - uFlowDir * uTime * 0.5) * 2.1 + uTime * 0.24);
  float foamW = (0.78 + uGlacial * 1.05) + foamNoise * 0.68;
  float contactFoam = (1.0 - smoothstep(0.0, foamW, vShore)) * (0.34 + 0.30 * foamNoise + uGlacial * 0.26);
  float waveBand = pow(max(0.0, sin(vShore * 2.8 - uTime * 1.85 + foamNoise * 3.2)), 5.0)
                 * (1.0 - smoothstep(0.5, 4.6, vShore)) * smoothstep(0.08, 0.55, vShore) * (1.0 - uGlacial) * 0.44;
  float foam = clamp(contactFoam + waveBand * (0.55 + 0.45 * foamNoise), 0.0, 0.95);
  col = mix(col, mix(vec3(0.93, 0.98, 1.0), uSkyHorizon, 0.24), foam * 0.74);

  // Exponential distance fog matching viewer Environment.fog
  float dist = length(cameraPosition - vWorld);
  float fogF = 1.0 - exp(-(uFogDensity * dist) * (uFogDensity * dist));
  col = mix(col, uFogCol, clamp(fogF, 0.0, 0.92));

  // Clearer translucency over shallow pebble cove, stepping stones & Interlaken Koi pond!
  float alpha = mix(uOpacity * 0.52, uOpacity, smoothstep(0.04, 0.68, vDepth));
  alpha = clamp(alpha + fres * 0.28 + foam * 0.22, uOpacity * 0.45, 0.98) * clamp(vFade, 0.0, 1.0);
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(col, alpha);
}`;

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
    const e0 = Math.min(1, u / 0.19);
    const e1 = Math.min(1, (1 - u) / 0.19);
    const s = Math.min(e0, e1);
    return s * s * (3 - 2 * s);
  };
  const pos = [], depth = [], shore = [], fade = [];
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const na = norms[i], nb = norms[i + 1];
    const fa = fadeAt(i), fb = fadeAt(i + 1);
    for (let s = 0; s < crossSegs; s++) {
      const f0 = -1 + (2 * s) / crossSegs;
      const f1 = -1 + (2 * (s + 1)) / crossSegs;
      const p00 = [a[0] + na[0] * hw * f0, a[1] + na[1] * hw * f0];
      const p10 = [b[0] + nb[0] * hw * f0, b[1] + nb[1] * hw * f0];
      const p11 = [b[0] + nb[0] * hw * f1, b[1] + nb[1] * hw * f1];
      const p01 = [a[0] + na[0] * hw * f1, a[1] + na[1] * hw * f1];
      const sh0 = (1 - Math.abs(f0)) * hw;
      const sh1 = (1 - Math.abs(f1)) * hw;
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
  const cW = rgb('#f7f5f0');
  const cBeak = rgb('#e58b2e');
  addSphere(whiteB, 0, 0, 0.14, 0.24, 0.42, 0.18, 10, 6, cW);
  addSphere(whiteB, -0.15, -0.05, 0.24, 0.10, 0.30, 0.14, 8, 5, cW);
  addSphere(whiteB, 0.15, -0.05, 0.24, 0.10, 0.30, 0.14, 8, 5, cW);
  addCyl(whiteB, 0, -0.38, 0.14, 0.26, 0.11, 0.02, 6, cW);
  const neckPts = [
    [0, 0.30, 0.20, 0.07],
    [0, 0.36, 0.36, 0.058],
    [0, 0.32, 0.54, 0.050],
    [0, 0.34, 0.69, 0.048],
    [0, 0.41, 0.78, 0.052],
  ];
  for (let i = 0; i < neckPts.length - 1; i++) {
    const a = neckPts[i], b = neckPts[i + 1];
    addSphere(whiteB, (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5,
      (a[3] + b[3]) * 0.5, 0.07, 0.10, 7, 5, cW);
  }
  addSphere(whiteB, 0, 0.44, 0.80, 0.06, 0.085, 0.06, 8, 5, cW);
  addSphere(beakB, 0, 0.54, 0.785, 0.028, 0.065, 0.024, 6, 4, cBeak);

  const wg = buildBucketGeo(whiteB);
  const bg = buildBucketGeo(beakB);
  const wm = sharedMats?.white || new THREE.MeshStandardMaterial({ color: '#f9f7f2', roughness: 0.42, envMapIntensity: 0.9 });
  const bm = sharedMats?.beak || new THREE.MeshStandardMaterial({ color: '#e5882a', roughness: 0.45 });
  const m1 = new THREE.Mesh(wg, wm); m1.castShadow = true;
  const m2 = new THREE.Mesh(bg, bm);
  grp.add(m1, m2);

  const wakeGeo = new THREE.RingGeometry(0.38, 0.52, 14);
  wakeGeo.rotateX(-Math.PI / 2);
  const wakeMat = sharedMats?.wake || new THREE.MeshBasicMaterial({
    color: '#e5f5f7', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide,
  });
  const wake = new THREE.Mesh(wakeGeo, wakeMat);
  wake.position.set(0, 0.02, 0.12);
  grp.add(wake);
  return { group: grp, wake, geos: [wg, bg, wakeGeo], mats: sharedMats ? [] : [wm, bm, wakeMat] };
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

export function buildWater(viewer, spec, sampler) {
  const rnd = mulberry32(spec.seed ^ 0x51a7c3);
  const group = new THREE.Group();
  group.name = 'lake-city-water';
  const geometries = [];
  const materials = [];
  const waterMeshes = [];

  // Real-time planar reflection target shared by Lago Sereno + extended grand lakes + Aare rivers.
  // Sized 512 (768 on ultra) and throttled during live interaction so GPU stays silky smooth!
  const canPlanar = Boolean(viewer.renderer && typeof viewer.renderer.render === 'function' && viewer.qualityName !== 'performance');
  const reflSize = viewer.qualityName === 'ultra' ? 768 : 512;
  const reflRT = canPlanar ? new THREE.WebGLRenderTarget(reflSize, reflSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
  }) : null;
  const reflCam = new THREE.PerspectiveCamera();
  const reflMat4 = new THREE.Matrix4();
  const reflPlaneY = spec.lake.waterZ;
  const _lookDir = new THREE.Vector3();
  const _upDir = new THREE.Vector3();
  const _lookAt = new THREE.Vector3();
  const _lastReflPos = new THREE.Vector3(1e9, 1e9, 1e9);
  const _lastReflQuat = new THREE.Quaternion();
  let reflSkipList = [];

  const makeWaterMat = ({
    shallow, deep, opacity = 0.92, calm = 0.55, planar = false,
    planarMix = 0.94, glacial = 0.0, flowDir = [0, 0],
  }) => {
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRain: { value: 0 },
        uUsePlanar: { value: planar && reflRT ? 1.0 : 0.0 },
        uPlanarMix: { value: planarMix },
        uOpacity: { value: opacity },
        uCalm: { value: calm },
        uGlacial: { value: glacial },
        uFlowDir: { value: new THREE.Vector2(flowDir[0], flowDir[1]) },
        uReflTex: { value: reflRT ? reflRT.texture : null },
        uReflMatrix: { value: reflMat4 },
        uShallowCol: { value: new THREE.Color(shallow) },
        uDeepCol: { value: new THREE.Color(deep) },
        uSkyZenith: { value: new THREE.Color('#4a86c8') },
        uSkyHorizon: { value: new THREE.Color('#c8dff0') },
        uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.5).normalize() },
        uSunCol: { value: new THREE.Color('#fff1d6') },
        uFogCol: { value: new THREE.Color('#c3d3e4') },
        uFogDensity: { value: 0.0005 },
      },
      vertexShader: LAKE_VERT,
      fragmentShader: LAKE_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    materials.push(m);
    return m;
  };

  // ---- 1. Lago Sereno Grand Mirror Lake ----
  const lakeGeo = buildPolygonWaterGeo(
    spec.lake.polygon,
    spec.lake.waterZ,
    (x, y) => Math.max(0.02, spec.lake.waterZ - sampler.heightAt(x, y)),
    (x, y) => Math.max(0, -sampler.lakeWaterSD(x, y)),
    3.6,
  );
  geometries.push(lakeGeo);
  const lakeMat = makeWaterMat({
    shallow: '#22d4be', deep: '#0c4f82', opacity: 0.91, calm: 0.66, planar: true, planarMix: 0.95,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.renderOrder = 1;
  lakeMesh.name = 'vlc-lago-sereno';
  group.add(lakeMesh);
  waterMeshes.push(lakeMesh);

  // ---- 1b. Extended Grand Twin Lakes (Lago Thun, Lago Brienz · Bhojtal, Surya Sarovar) ----
  const extLakeMats = [];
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
    const styleDef = lk.style === 'brienz_turquoise'
      ? { shallow: '#2ae2cf', deep: '#0d6d82', calm: 0.72, planarMix: 0.88 }
      : lk.style === 'alpine_lungern'
      ? { shallow: '#27cf9e', deep: '#0c595e', calm: 0.78, planarMix: 0.94 }
      : { shallow: '#1fc8be', deep: '#0a487a', calm: 0.68, planarMix: 0.92 };
    const m = makeWaterMat({ ...styleDef, opacity: 0.94, planar: true });
    extLakeMats.push({ style: lk.style, mat: m });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 1;
    mesh.name = `vlc-${lk.id}`;
    group.add(mesh);
    waterMeshes.push(mesh);
  }

  // ---- 1c. Interlaken Glacial-Flour Milky-Turquoise Aare River Channels (mitered & mouth-feathered!) ----
  const aareMats = [];
  for (const rv of spec.aareRivers || []) {
    const g = buildStripWaterGeo(rv.points, rv.width + 2.2, rv.waterZ + 0.008, 1.45, 6, true);
    geometries.push(g);
    const p0 = rv.points[0], p1 = rv.points[rv.points.length - 1];
    // Plan (dx, dy) -> Three.js XZ (dx, -dy)
    const dx = p1[0] - p0[0], dz = -(p1[1] - p0[1]);
    const dl = Math.hypot(dx, dz) || 1;
    const spd = (rv.flowSpeed || 0.85) * 1.35;
    const m = makeWaterMat({
      shallow: '#35f0dc',
      deep: '#0fa6b4',
      opacity: 0.95,
      calm: 0.34,
      planar: true,
      planarMix: 0.48,
      glacial: 0.92,
      flowDir: [(dx / dl) * spd, (dz / dl) * spd],
    });
    aareMats.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    mesh.name = `vlc-water-${rv.id}`;
    group.add(mesh);
    waterMeshes.push(mesh);
  }

  // ---- 2. Four Major Ponds (incl. crystal-clear Interlaken Japanese Koi Pond!) ----
  const pondMats = [];
  for (const pd of spec.majorPonds) {
    const bb = polyBounds(pd.polygon);
    const pGeo = buildPolygonWaterGeo(
      pd.polygon, pd.waterZ,
      (x, y) => Math.max(0.05, pd.waterZ - sampler.heightAt(x, y)),
      (x, y) => Math.max(0, -signedDistPoly(x, y, pd.polygon, bb)),
      2.0,
    );
    geometries.push(pGeo);
    const isKoi = pd.id === 'forest-spring-pond';
    const palette = isKoi
      ? { shallow: '#569c5d', deep: '#244f33', calm: 0.84, opacity: 0.62 }
      : pd.style === 'mirror'
      ? { shallow: '#2c6c6e', deep: '#14333b', calm: 0.88, opacity: 0.92 }
      : { shallow: '#39a998', deep: '#1a5554', calm: 0.72, opacity: 0.92 };
    const pm = makeWaterMat({ ...palette, planar: false });
    pondMats.push(pm);
    const mesh = new THREE.Mesh(pGeo, pm);
    mesh.renderOrder = isKoi ? 2 : 1;
    mesh.name = `vlc-pond-${pd.id}`;
    group.add(mesh);
    waterMeshes.push(mesh);
  }

  // ---- 3. Five Shared Pocket Garden Ponds ----
  const pocketMat = makeWaterMat({ shallow: '#42b8a4', deep: '#1d5e59', opacity: 0.90, calm: 0.80, planar: false });
  pondMats.push(pocketMat);
  for (const pd of spec.pocketPonds) {
    const bb = polyBounds(pd.polygon);
    const g = buildPolygonWaterGeo(
      pd.polygon, pd.waterZ,
      (x, y) => Math.max(0.08, pd.waterZ - sampler.heightAt(x, y)),
      (x, y) => Math.max(0, -signedDistPoly(x, y, pd.polygon, bb)),
      1.4,
    );
    geometries.push(g);
    const m = new THREE.Mesh(g, pocketMat);
    m.renderOrder = 1;
    m.name = `vlc-pond-${pd.id}`;
    group.add(m);
    waterMeshes.push(m);
  }

  // ---- 4. Meandering Canals & Trickling Stone Rills ----
  for (const c of spec.canals) {
    const g = buildStripWaterGeo(c.points, c.width, c.waterZ, 0.95);
    geometries.push(g);
    const m = new THREE.Mesh(g, pocketMat);
    m.renderOrder = 1;
    m.name = `vlc-water-${c.id}`;
    group.add(m);
    waterMeshes.push(m);
  }
  const rillMat = makeWaterMat({ shallow: '#52c9b8', deep: '#297a74', opacity: 0.85, calm: 0.35, planar: false });
  pondMats.push(rillMat);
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
    g.computeBoundingSphere();
    geometries.push(g);
    const m = new THREE.Mesh(g, rillMat);
    m.renderOrder = 1;
    m.name = `vlc-water-${r.id}`;
    group.add(m);
    waterMeshes.push(m);
  }

  // ---- 5. Interlaken Multi-Tier Rock Cascade Dual Waterfall & Bellagio Fountain Plumes ----
  let wfTex = null;
  if (typeof document !== 'undefined') {
    const wc = document.createElement('canvas');
    wc.width = 64; wc.height = 128;
    const wctx = wc.getContext('2d');
    if (wctx) {
      for (let i = 0; i < 28; i++) {
        const sx = 5 + (i / 27) * 54;
        const edge = Math.sin((i / 27) * Math.PI);
        const gr = wctx.createLinearGradient(0, 0, 0, 128);
        gr.addColorStop(0.0, `rgba(225,250,252,${(0.18 * edge).toFixed(3)})`);
        gr.addColorStop(0.22, `rgba(242,253,255,${(0.84 * edge).toFixed(3)})`);
        gr.addColorStop(0.85, `rgba(250,255,255,${(0.92 * edge).toFixed(3)})`);
        gr.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        wctx.fillStyle = gr;
        wctx.fillRect(sx - 1.5, 0, 2.2 + (i % 3), 128);
      }
      wfTex = new THREE.CanvasTexture(wc);
      wfTex.wrapS = THREE.RepeatWrapping;
      wfTex.wrapT = THREE.RepeatWrapping;
      wfTex.colorSpace = THREE.SRGBColorSpace;
      materials.push(wfTex);
    }
  }
  const wfMat = new THREE.MeshPhysicalMaterial({
    color: '#eefbfc', map: wfTex, roughness: 0.20, transparent: true, opacity: 0.84,
    depthWrite: false, side: THREE.DoubleSide, emissive: '#b8e8ec', emissiveIntensity: 0.16,
  });
  materials.push(wfMat);
  const makeCascadeSheet = (w, h, curveZ) => {
    const g = new THREE.PlaneGeometry(w, h, 4, 10);
    const cp = g.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const yy = cp.getY(i);
      const t = (h * 0.5 - yy) / h;
      cp.setZ(i, t * t * curveZ);
    }
    g.computeVertexNormals();
    geometries.push(g);
    return g;
  };
  const wfPos = spec.heritage?.koiGarden?.waterfallPos || [59.0, 108.4];
  // Prominent multi-tier Interlaken foamy waterfall chutes clearly parted between rugged granite ledges!
  const cascade = new THREE.Mesh(makeCascadeSheet(2.85, 2.75, 1.25), wfMat);
  cascade.position.copy(s2t(wfPos[0] - 0.6, wfPos[1] - 1.25, 1.48));
  cascade.rotation.y = -0.32;
  group.add(cascade);
  // Upper stepped tier chute cascading from high mossy cliff ledge right into the middle pool
  const cascadeHi = new THREE.Mesh(makeCascadeSheet(2.15, 2.35, 0.95), wfMat);
  cascadeHi.position.copy(s2t(wfPos[0] + 0.2, wfPos[1] + 0.45, 3.25));
  cascadeHi.rotation.y = -0.35;
  group.add(cascadeHi);
  // Twin left silk veil spill cascading directly into emerald Koi water
  const cascadeSide = new THREE.Mesh(makeCascadeSheet(1.65, 2.15, 0.85), wfMat);
  cascadeSide.position.copy(s2t(wfPos[0] - 3.3, wfPos[1] - 0.95, 1.25));
  cascadeSide.rotation.y = -0.18;
  group.add(cascadeSide);
  // Frothy white waterfall plunge foam apron
  const wfFoamGeo = new THREE.RingGeometry(0.25, 2.75, 24);
  wfFoamGeo.rotateX(-Math.PI / 2);
  geometries.push(wfFoamGeo);
  const wfFoam = new THREE.Mesh(wfFoamGeo, wfMat);
  wfFoam.position.copy(s2t(wfPos[0] - 1.1, wfPos[1] - 2.35, 0.31));
  wfFoam.renderOrder = 3;
  group.add(wfFoam);

  // ---- 5b. 14 Animated Swimming Japanese Koi Fish (Interlaken Friendship Pond!) ----
  const koiCfg = spec.heritage?.koiGarden;
  const koiList = [];
  if (koiCfg) {
    const kc = koiCfg.pondCenter || [58.0, 100.0];
    const kwz = koiCfg.waterZ ?? 0.28;
    const count = koiCfg.koiCount || 14;
    const koiSharedMats = [
      new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.25, metalness: 0.08, side: THREE.DoubleSide,
        emissive: new THREE.Color('#693c08'), emissiveIntensity: 0.22,
      }),
      new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.25, metalness: 0.08, side: THREE.DoubleSide,
        emissive: new THREE.Color('#4a1b14'), emissiveIntensity: 0.22,
      }),
    ];
    materials.push(...koiSharedMats);
    for (let i = 0; i < count; i++) {
      const sc = 0.92 + rnd() * 0.48;
      const koi = makeKoiMesh(i, sc, koiSharedMats[i % 2]);
      geometries.push(...koi.geos);
      materials.push(...koi.mats);
      group.add(koi.group);
      // Place extra hero koi right along the foreground viewing bank (near [52..59, 95..102])!
      const isHero = i < 5;
      koiList.push({
        ...koi,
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
  }

  // Bellagio Fountain Piazza delicate vertical plume + splash ring
  const fPlume = new THREE.Group();
  const fpCenter = spec.piazzas[0].center;
  const jetGeo = new THREE.CylinderGeometry(0.05, 0.14, 2.2, 8, 1, true);
  geometries.push(jetGeo);
  const mainJet = new THREE.Mesh(jetGeo, wfMat);
  mainJet.position.copy(s2t(fpCenter[0], fpCenter[1], 1.75));
  fPlume.add(mainJet);
  const splashGeo = new THREE.RingGeometry(0.45, 1.55, 24);
  splashGeo.rotateX(-Math.PI / 2);
  geometries.push(splashGeo);
  const splashRing = new THREE.Mesh(splashGeo, wfMat);
  splashRing.position.copy(s2t(fpCenter[0], fpCenter[1], 0.12));
  fPlume.add(splashRing);
  group.add(fPlume);

  // ---- 6. Instanced Lily Pads, Lotus Blossoms & Dusk/Aurora Floating Diya-Lotus Lanterns ----
  const padGeo = new THREE.CircleGeometry(0.32, 12, 0.25, Math.PI * 1.84);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({ color: '#386834', roughness: 0.56, side: THREE.DoubleSide });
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
        lanternLocs.push([x, y, wz + 0.03, rnd() * Math.PI * 2]);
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
  // Floating lanterns around Isola dei Fiori cove
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    lanternLocs.push([10 + Math.cos(a) * 21.5, -70 + Math.sin(a) * 16.0, spec.lake.waterZ + 0.03, i * 1.1]);
  }
  // Ceremonial Udaipur floating lotus diyas shimmering around Raj Niwas floating lake palace!
  const taj = spec.heritage?.tajLakePalace;
  if (taj) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.18;
      const rx = taj.size[0] * 0.5 + 4.8 + (i % 2) * 2.2;
      const ry = taj.size[1] * 0.5 + 4.4 + (i % 3) * 1.6;
      lanternLocs.push([taj.center[0] + Math.cos(a) * rx, taj.center[1] + Math.sin(a) * ry, spec.lake.waterZ + 0.03, i * 0.85]);
    }
  }
  // Bhojtal Raja Bhoj Raj Ghat floating evening diyas
  for (let i = 0; i < 8; i++) {
    lanternLocs.push([194.0 + (i % 3) * 3.2, -3.5 + i * 2.7, spec.lake.waterZ + 0.03, i * 1.3]);
  }

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  if (padLocs.length) {
    const inst = new THREE.InstancedMesh(padGeo, padMat, padLocs.length);
    padLocs.forEach(([x, y, z, s, rot], i) => {
      q4.setFromAxisAngle(up, rot);
      m4.compose(s2t(x, y, z), q4, new THREE.Vector3(s, 1, s));
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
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

  // ---- 7. Gliding White Swans on Lago Sereno (shared materials!) ----
  const swanShared = {
    white: new THREE.MeshStandardMaterial({ color: '#f9f7f2', roughness: 0.42, envMapIntensity: 0.9 }),
    beak: new THREE.MeshStandardMaterial({ color: '#e5882a', roughness: 0.45 }),
    wake: new THREE.MeshBasicMaterial({
      color: '#e5f5f7', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide,
    }),
  };
  materials.push(swanShared.white, swanShared.beak, swanShared.wake);
  const swans = (spec.boats?.swans || []).map((cfg) => {
    const sw = makeSwanMesh(swanShared);
    geometries.push(...sw.geos);
    materials.push(...sw.mats);
    group.add(sw.group);
    return { ...cfg, ...sw };
  });

  // ---- 7b. 3 Gliding Lake Como Motorboats Carving Long White Foaming V-Wakes (shared hull/wake GPU resources!) ----
  const wakeBoats = [];
  const sharedBoatHullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.08 });
  let sharedWakeTex = null;
  if (typeof document !== 'undefined') {
    const wc = document.createElement('canvas');
    wc.width = 128; wc.height = 256;
    const wctx = wc.getContext('2d');
    if (wctx) {
      wctx.fillStyle = '#000000';
      wctx.fillRect(0, 0, 128, 256);
      for (let y = 0; y < 256; y++) {
        const f = y / 255;
        const lenFade = Math.pow(Math.max(0, 1.0 - f), 1.65) * Math.min(1.0, f * 14.0 + 0.35);
        const armOff = 6 + f * 48;
        const armW = 5 + f * 12;
        const cVal = Math.round(185 * lenFade * Math.pow(1 - f, 0.55));
        const cGr = wctx.createLinearGradient(64 - armOff * 0.65, y, 64 + armOff * 0.65, y);
        cGr.addColorStop(0.0, 'rgba(0,0,0,0)');
        cGr.addColorStop(0.5, `rgba(${cVal},${Math.min(255, cVal + 18)},${Math.min(255, cVal + 24)},1)`);
        cGr.addColorStop(1.0, 'rgba(0,0,0,0)');
        wctx.fillStyle = cGr;
        wctx.fillRect(0, y, 128, 1);
        for (const s of [-1, 1]) {
          const cx = 64 + s * armOff;
          const rip = 0.72 + 0.28 * Math.sin(y * 0.55 + s * 1.4);
          const aVal = Math.round(238 * lenFade * rip);
          const gr = wctx.createLinearGradient(cx - armW, y, cx + armW, y);
          gr.addColorStop(0, 'rgba(0,0,0,0)');
          gr.addColorStop(0.5, `rgba(${aVal},${aVal},${Math.min(255, aVal + 10)},1)`);
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          wctx.fillStyle = gr;
          wctx.fillRect(Math.max(0, cx - armW), y, armW * 2, 1);
        }
      }
      sharedWakeTex = new THREE.CanvasTexture(wc);
      sharedWakeTex.colorSpace = THREE.SRGBColorSpace;
      materials.push(sharedWakeTex);
    }
  }
  const sharedWakeMat = new THREE.MeshBasicMaterial({
    map: sharedWakeTex, vertexColors: true, transparent: true, opacity: 0.78,
    depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  materials.push(sharedBoatHullMat, sharedWakeMat);
  const sharedBoatHullGeo = (() => {
    const hb = makeBucket();
    const cW = rgb('#f7f8fa'), cNavy = rgb('#1b4570'), cGlass = rgb('#4a7696');
    addCyl(hb, 0, 0.2, 0.0, 0.52, 0.92, 1.02, 6, cW);
    pushTri(hb, [-1.02, 0.9, 0.52], [1.02, 0.9, 0.52], [0, 3.05, 0.64], [0, 0, 1], [0, 0], [1, 0], [0.5, 1], cW);
    pushQuad(hb, [-1.02, -2.1, 0.0], [1.02, -2.1, 0.0], [1.02, 0.9, 0.52], [-1.02, 0.9, 0.52], [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cW);
    addCyl(hb, 0, -0.35, 0.52, 0.78, 0.85, 0.78, 6, cNavy);
    for (const sx of [-0.62, 0.62]) {
      for (const sy of [-0.95, 0.45]) addCyl(hb, sx, sy, 0.65, 1.65, 0.03, 0.03, 5, cGlass);
    }
    pushQuad(hb, [-0.72, -1.08, 1.66], [0.72, -1.08, 1.66], [0.72, 0.58, 1.66], [-0.72, 0.58, 1.66], [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cW);
    return buildBucketGeo(hb);
  })();
  const sharedWakeGeo = (() => {
    const wGeo = new THREE.PlaneGeometry(7.2, 52.0, 4, 10);
    wGeo.rotateX(-Math.PI / 2);
    const wp = wGeo.attributes.position;
    const wCol = new Float32Array(wp.count * 3);
    for (let i = 0; i < wp.count; i++) {
      const f = (wp.getZ(i) + 26.0) / 52.0;
      const fade = Math.pow(Math.max(0, 1.0 - f), 1.85);
      wCol[i * 3] = fade; wCol[i * 3 + 1] = fade; wCol[i * 3 + 2] = fade;
    }
    wGeo.setAttribute('color', new THREE.BufferAttribute(wCol, 3));
    return wGeo;
  })();
  geometries.push(sharedBoatHullGeo, sharedWakeGeo);
  const makeWakeBoat = () => {
    const bg = new THREE.Group();
    const hMesh = new THREE.Mesh(sharedBoatHullGeo, sharedBoatHullMat);
    hMesh.castShadow = true;
    bg.add(hMesh);
    const wMesh = new THREE.Mesh(sharedWakeGeo, sharedWakeMat);
    wMesh.position.set(0, 0.055, 28.0);
    wMesh.renderOrder = 3;
    wMesh.userData.skipPlanarRefl = true;
    bg.add(wMesh);
    return { group: bg, wakeMat: sharedWakeMat };
  };
  const wakePaths = [
    // Gliding horizontally across Surya Sarovar right in front of Como Sycamore Lawn & Petunia Hedge (Photos 1, 4 & 6!)
    { cx: -96, cy: -238, rx: 52, ry: 9, spd: 0.085, ph: 1.55 },
    { cx: 52,  cy: -244, rx: 56, ry: 9, spd: -0.075, ph: 0.72 },
    // Distant graceful cruiser gliding across eastern Lago Brienz · Bhojtal
    { cx: 256, cy: -74,  rx: 28, ry: 72, spd: 0.055, ph: 1.2 },
  ];
  for (const cfg of wakePaths) {
    const wb = makeWakeBoat();
    group.add(wb.group);
    wakeBoats.push({ ...cfg, ...wb });
  }

  // ---- 7c. Floating White-Petal Drift on Rainy Fiume Aare Under Ponte dei Fiori (Photo 9!) ----
  const petGeo = new THREE.CircleGeometry(0.11, 5);
  petGeo.rotateX(-Math.PI / 2);
  const petMat = new THREE.MeshBasicMaterial({ color: '#f7c5df', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
  geometries.push(petGeo); materials.push(petMat);
  const aarePetals = new THREE.InstancedMesh(petGeo, petMat, 96);
  for (let i = 0; i < 96; i++) {
    const px = -152 + rnd() * 28;
    const py = -86 + rnd() * 21;
    const s = 0.65 + rnd() * 1.1;
    q4.setFromAxisAngle(up, rnd() * Math.PI * 2);
    m4.compose(s2t(px, py, spec.lake.waterZ + 0.03), q4, new THREE.Vector3(s, 1, s * 1.4));
    aarePetals.setMatrixAt(i, m4);
  }
  aarePetals.instanceMatrix.needsUpdate = true;
  aarePetals.renderOrder = 3;
  aarePetals.userData.skipPlanarRefl = true;
  group.add(aarePetals);

  const allWaterMats = [lakeMat, ...extLakeMats.map((e) => e.mat), ...aareMats, ...pondMats];
  let lastReflFrame = -100;
  let reflDirty = true;

  function renderPlanarReflection(camera, frameCount) {
    if (!reflRT || !viewer.renderer || !camera) return;
    if (camera.position.y <= reflPlaneY + 0.08) return;
    if (!viewer.paused && !reflDirty) {
      const moved = camera.position.distanceToSquared(_lastReflPos) > 0.01
        || Math.abs(camera.quaternion.dot(_lastReflQuat)) < 0.99985;
      const minGap = moved ? 3 : 8;
      if (frameCount - lastReflFrame < minGap) return;
    }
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

    reflMat4.multiplyMatrices(reflCam.projectionMatrix, reflCam.matrixWorldInverse);

    const prevVis = waterMeshes.map((m) => m.visible);
    waterMeshes.forEach((m) => { m.visible = false; });
    const prevSkipVis = reflSkipList.map((m) => m.visible);
    for (let i = 0; i < reflSkipList.length; i++) reflSkipList[i].visible = false;

    // Avoid toggling renderer.clippingPlanes here: changing NUM_CLIPPING_PLANES between 0 and 1
    // forces Three.js to compile and maintain duplicate GLSL shader programs for EVERY material!
    // Underwater terrain beds are single-sided (+Y) so backface culling skips them automatically from below.
    const prevRT = r.getRenderTarget();
    const prevShadowAuto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    try {
      r.setRenderTarget(reflRT);
      r.clear();
      r.render(viewer.scene, reflCam);
    } finally {
      r.setRenderTarget(prevRT);
      r.shadowMap.autoUpdate = prevShadowAuto;
      for (let i = 0; i < waterMeshes.length; i++) waterMeshes[i].visible = prevVis[i];
      for (let i = 0; i < reflSkipList.length; i++) reflSkipList[i].visible = prevSkipVis[i];
    }
  }

  function update(time, camera, rain = 0, frameCount = 0) {
    for (const m of allWaterMats) {
      m.uniforms.uTime.value = time;
      m.uniforms.uRain.value = rain;
      if (viewer.env) {
        m.uniforms.uSunDir.value.copy(viewer.env.sunDir);
        m.uniforms.uSunCol.value.copy(viewer.env.sun.color);
        m.uniforms.uFogCol.value.copy(viewer.env.fog.color);
        m.uniforms.uFogDensity.value = viewer.env.fog.density;
      }
    }
    if (wfTex) wfTex.offset.y = (time * 1.15) % 1;

    // Gentle swan spline gliding & wake pulse
    for (const sw of swans) {
      const a = time * sw.speed + sw.phase;
      const x = sw.center[0] + Math.cos(a) * sw.rx;
      const y = sw.center[1] + Math.sin(a) * sw.ry;
      const dx = -Math.sin(a) * sw.rx;
      const dy = Math.cos(a) * sw.ry;
      const bob = Math.sin(time * 2.2 + sw.phase) * 0.015;
      sw.group.position.copy(s2t(x, y, spec.lake.waterZ + bob));
      sw.group.rotation.y = Math.atan2(-dx, dy);
      const ws = 0.92 + 0.18 * Math.sin(time * 2.4 + sw.phase);
      sw.wake.scale.set(ws, 1, ws * 1.25);
    }

    // Gliding Lake Como motorboats with crisp white foaming V-wakes!
    for (const wb of wakeBoats) {
      const a = time * wb.spd + wb.ph;
      const x = wb.cx + Math.cos(a) * wb.rx;
      const y = wb.cy + Math.sin(a) * wb.ry;
      const dx = -Math.sin(a) * wb.rx * wb.spd;
      const dy = Math.cos(a) * wb.ry * wb.spd;
      wb.group.position.copy(s2t(x, y, spec.lake.waterZ + Math.sin(time * 2.5 + wb.ph) * 0.02));
      wb.group.rotation.y = Math.atan2(-dx, dy);
    }

    // Animated swimming Japanese Koi fish undulating under Interlaken spring pond!
    for (const k of koiList) {
      const a = time * k.spd + k.phase;
      const x = k.cx + Math.cos(a) * k.rx;
      const y = k.fig8 ? k.cy + Math.sin(a * 2) * k.ry * 0.65 : k.cy + Math.sin(a) * k.ry;
      const dx = -Math.sin(a) * k.rx * k.spd;
      const dy = (k.fig8 ? Math.cos(a * 2) * 2 * k.ry * 0.65 : Math.cos(a) * k.ry) * k.spd;
      k.group.position.copy(s2t(x, y, k.z + Math.sin(time * 1.9 + k.phase) * 0.014));
      k.group.rotation.y = Math.atan2(-dx, dy);
      k.tail.rotation.y = Math.sin(time * 7.8 + k.phase) * 0.34;
    }

    // Soft bobbing on floating lotus lanterns
    if (lanternBases && lanternGlows) {
      lanternLocs.forEach(([x, y, z, ph], i) => {
        const dz = Math.sin(time * 1.4 + ph) * 0.014;
        const ox = Math.cos(time * 0.25 + ph) * 0.12;
        m4.compose(s2t(x + ox, y, z + dz), q4.identity(), new THREE.Vector3(1, 1, 1));
        lanternBases.setMatrixAt(i, m4);
        m4.compose(s2t(x + ox, y, z + dz + 0.06), q4.identity(), new THREE.Vector3(1, 1, 1));
        lanternGlows.setMatrixAt(i, m4);
      });
      lanternBases.instanceMatrix.needsUpdate = true;
      lanternGlows.instanceMatrix.needsUpdate = true;
    }

    // Gentle pulse on fountain plume & waterfall plunge foam
    mainJet.scale.set(1, 0.94 + 0.08 * Math.sin(time * 6.5), 1);
    const rs = 0.9 + 0.14 * Math.sin(time * 4.2);
    splashRing.scale.set(rs, 1, rs);
    const wfS = 0.92 + 0.12 * Math.sin(time * 5.6);
    wfFoam.scale.set(wfS * 1.25, 1, wfS * 0.82);

    renderPlanarReflection(camera, frameCount);
  }

  function updateLighting(gradeName, rain = 0) {
    const themes = {
      day:      { zen: '#0d5bb8', hor: '#a8d9f8', shal: '#14c9ba', deep: '#073f78', calm: 0.56, lant: 0.15, aShal: '#28e6d2', aDeep: '#0a8fa6' },
      golden:   { zen: '#245ea6', hor: '#f7c994', shal: '#1ec2b2', deep: '#0a4470', calm: 0.80, lant: 2.6,  aShal: '#26d8c4', aDeep: '#0a8396' },
      sunset:   { zen: '#35327d', hor: '#ff8a5c', shal: '#229fa6', deep: '#10325d', calm: 0.84, lant: 5.4,  aShal: '#28b8b8', aDeep: '#126478' },
      dusk:     { zen: '#0a1c4a', hor: '#556ca0', shal: '#1b5a6c', deep: '#091d38', calm: 0.88, lant: 6.0,  aShal: '#1e8892', aDeep: '#0c4356' },
      night:    { zen: '#040914', hor: '#162238', shal: '#103640', deep: '#061220', calm: 0.90, lant: 6.8,  aShal: '#145a64', aDeep: '#082735' },
      aurora:   { zen: '#041226', hor: '#0d4a4e', shal: '#0c5258', deep: '#031324', calm: 0.94, lant: 6.8,  aShal: '#158f8a', aDeep: '#073642' },
      overcast: { zen: '#6e8291', hor: '#bcc8d0', shal: '#1fa6ae', deep: '#0f5c6c', calm: 0.46, lant: 1.6,  aShal: '#26c4c6', aDeep: '#127c8c' },
    };
    const t = themes[gradeName] || themes.day;
    for (const m of allWaterMats) {
      m.uniforms.uSkyZenith.value.set(t.zen);
      m.uniforms.uSkyHorizon.value.set(t.hor);
      m.uniforms.uCalm.value = Math.max(0.22, t.calm - rain * 0.24);
    }
    lakeMat.uniforms.uShallowCol.value.set(t.shal);
    lakeMat.uniforms.uDeepCol.value.set(t.deep);
    for (const e of extLakeMats) {
      if (gradeName === 'aurora' || gradeName === 'night') {
        e.mat.uniforms.uShallowCol.value.set(t.shal);
        e.mat.uniforms.uDeepCol.value.set(t.deep);
      } else if (e.style === 'brienz_turquoise') {
        e.mat.uniforms.uShallowCol.value.set(gradeName === 'day' ? '#2ce5d2' : t.shal);
        e.mat.uniforms.uDeepCol.value.set(gradeName === 'day' ? '#0d6f86' : t.deep);
      } else if (e.style === 'alpine_lungern') {
        e.mat.uniforms.uShallowCol.value.set(gradeName === 'day' ? '#27d19f' : t.shal);
        e.mat.uniforms.uDeepCol.value.set(gradeName === 'day' ? '#0b5c60' : t.deep);
      } else {
        e.mat.uniforms.uShallowCol.value.set(t.shal);
        e.mat.uniforms.uDeepCol.value.set(t.deep);
      }
    }
    for (const am of aareMats) {
      am.uniforms.uShallowCol.value.set(t.aShal);
      am.uniforms.uDeepCol.value.set(t.aDeep);
      am.uniforms.uCalm.value = Math.max(0.20, 0.36 - rain * 0.12);
    }
    for (const wb of wakeBoats) {
      wb.wakeMat.opacity = gradeName === 'night' || gradeName === 'aurora' ? 0.16 : 0.56;
    }
    lanternGlowMat.emissiveIntensity = t.lant;
    wfMat.opacity = gradeName === 'night' || gradeName === 'aurora' ? 0.42 : 0.82;
  }

  return {
    group,
    lakeMesh,
    update,
    updateLighting,
    setReflectionSkipList(list) { reflSkipList = Array.isArray(list) ? list : []; },
    invalidateReflection() { reflDirty = true; lastReflFrame = -100; },
    dispose() {
      reflRT?.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
