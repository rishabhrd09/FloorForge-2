// The open-water surface of Dream Lake City.
//
// One small tile, made at start-up from a wind-aligned wave spectrum, holds the slopes of short waves (R, G), the light
// net those waves throw on the bed (B, by following refracted rays) and the squared slope (A). Read at several sizes
// and headings, each moving at the speed waves of that length really have, it gives detail at every distance for five
// texture reads. What a pixel is too coarse to show is not lost: the tile's own mip levels say how much slope went
// missing, and that becomes roughness, so far water dims, blurs and glitters the way it does in life.
import * as THREE from 'three';

export const TILE_N = 256;
export const SLOPE_RANGE = 4; // the byte range covers ±4 times the rms slope
const LIGHT_RANGE = 5;

/** Slopes with unit rms, wind along +x. Exposed for tests: { sx, sy, light } as Float32Array of TILE_N². */
export function buildWaveTile(n = TILE_N, seed = 11) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const sx = new Float32Array(n * n), sy = new Float32Array(n * n), sin = new Float32Array(n);
  for (let i = 0; i < n; i++) sin[i] = Math.sin((i / n) * Math.PI * 2);
  const waves = [];
  for (let kx = 0; kx <= 24; kx++) for (let ky = -20; ky <= 20; ky++) {
    const k = Math.hypot(kx, ky); if (k < 3 || k > 26 || kx === 0) continue;
    const th = Math.atan2(ky, kx), spread = Math.pow(Math.cos(th), k < 9 ? 6 : 2.6); // long waves keep to the wind, short ones scatter
    if (rnd() > 0.10 + 0.55 * spread * Math.pow(6 / Math.max(6, k), 0.9)) continue;
    waves.push([kx, ky, Math.pow(k, -1.15) * Math.sqrt(spread) * (0.45 + 1.1 * rnd()), Math.floor(rnd() * n)]);
  }
  for (const [kx, ky, a, p] of waves) {
    const gx = a * kx / Math.hypot(kx, ky), gy = a * ky / Math.hypot(kx, ky);
    for (let j = 0; j < n; j++) { let ph = (((ky * j + p) % n) + n) % n; for (let i = 0, o = j * n; i < n; i++, o++) { const c = sin[ph]; sx[o] += gx * c; sy[o] += gy * c; ph += kx; if (ph >= n) ph -= n; } }
  }
  let m = 0; for (let i = 0; i < n * n; i++) m += sx[i] * sx[i] + sy[i] * sy[i];
  const q = 1 / Math.sqrt(m / (n * n)); for (let i = 0; i < n * n; i++) { sx[i] *= q; sy[i] *= q; }
  // Light net: four rays per texel bend with the slope and land on the bed; where many land it is bright.
  const light = new Float32Array(n * n), bend = 5.2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
    const fx = i + (k & 1) * 0.5, fy = j + (k >> 1) * 0.5, i1 = (i + 1) % n, j1 = (j + 1) % n, wx = (k & 1) * 0.5, wy = (k >> 1) * 0.5;
    const S = (f) => (f[j * n + i] * (1 - wx) + f[j * n + i1] * wx) * (1 - wy) + (f[j1 * n + i] * (1 - wx) + f[j1 * n + i1] * wx) * wy;
    const x = fx - S(sx) * bend + n * 4, y = fy - S(sy) * bend + n * 4, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, A = a % n, B = b % n, C = (A + 1) % n, D = (B + 1) % n;
    light[B * n + A] += (1 - u) * (1 - v) * 0.25; light[B * n + C] += u * (1 - v) * 0.25; light[D * n + A] += (1 - u) * v * 0.25; light[D * n + C] += u * v * 0.25;
  }
  const soft = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let t = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) t += light[((j + b + n) % n) * n + ((i + a + n) % n)] * (a && b ? 1 : a || b ? 2 : 4); soft[j * n + i] = t / 16; }
  return { sx, sy, light: soft, waves: waves.length };
}

export function makeWaveTileTexture() {
  // half floats: with 8 bits the still reflections close to the eye showed the steps between levels as contour lines
  const n = TILE_N, { sx, sy, light } = buildWaveTile(n), d = new Uint16Array(n * n * 4), hf = (v) => THREE.DataUtils.toHalfFloat(Math.max(0, Math.min(1, v)));
  for (let i = 0; i < n * n; i++) {
    d[i * 4] = hf(sx[i] / SLOPE_RANGE * 0.5 + 0.5); d[i * 4 + 1] = hf(sy[i] / SLOPE_RANGE * 0.5 + 0.5); d[i * 4 + 2] = hf(light[i] / LIGHT_RANGE);
    d[i * 4 + 3] = hf((sx[i] * sx[i] + sy[i] * sy[i]) / (SLOPE_RANGE * SLOPE_RANGE));
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  t.name = 'vlc-wave-tile';
  return t;
}

/** What makes one lake different from the next. fetch: how long the waves have grown; streak: wind lanes; warm: evening light held on the water; silt: suspended glacial flour. */
export const BASINS = {
  'lago-sereno': { fetch: 0.85, streak: 0.35, warm: 0.0, silt: 0.0, sigmaAbs: [0.60, 0.185, 0.150], scatter: [0.0085, 0.046, 0.064] },
  'lago-thun': { fetch: 1.45, streak: 1.0, warm: 0.0, silt: 0.05, sigmaAbs: [0.50, 0.130, 0.095], scatter: [0.010, 0.056, 0.096] },
  'lago-brienz-bhojtal': { fetch: 1.10, streak: 0.55, warm: 0.45, silt: 0.22, sigmaAbs: [0.52, 0.095, 0.105], scatter: [0.022, 0.108, 0.112] },
  'surya-sarovar': { fetch: 0.75, streak: 0.25, warm: 0.60, silt: 0.08, sigmaAbs: [0.50, 0.105, 0.098], scatter: [0.015, 0.082, 0.096] },
  'aare-rivers': { fetch: 0.60, streak: 0.0, warm: 0.0, silt: 1.0 },
  pond: { fetch: 0.45, streak: 0.0, warm: 0.0, silt: 0.0 },
};

export const LAKE_SURFACE_FRAG = /* glsl */`
uniform sampler2D uWaveTile;
uniform mat4 uReflMatrix;
uniform float uWindStrength;
uniform vec4 uBasin; // fetch, streak, warm, silt
varying float vGerstnerH;

// One reading of the tile: slope turned back to world axes, and the slope variance this pixel cannot resolve.
vec2 tileWave(vec2 p, vec2 dir, float size, float speed, float w, inout float lost) {
  vec2 side = vec2(-dir.y, dir.x);
  vec4 t = texture2D(uWaveTile, vec2(dot(p, dir) - speed * uTime, dot(p, side)) / size, 0.55); // a touch coarser than the pixel: calm, never sparkling noise
  vec2 s = (t.rg * 2.0 - 1.0) * ${SLOPE_RANGE.toFixed(1)};
  lost += w * w * max(t.a * ${(SLOPE_RANGE * SLOPE_RANGE).toFixed(1)} - dot(s, s), 0.0);
  return (dir * s.x + side * s.y) * w;
}
vec2 turn(vec2 v, float c, float s) { return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }

float lightNet(vec2 p, vec2 wn, float size) {
  vec2 a = texture2D(uWaveTile, (vec2(dot(p, wn), dot(p, vec2(-wn.y, wn.x))) - vec2(0.34, 0.05) * uTime) / size).bb;
  vec2 b = texture2D(uWaveTile, (turn(p, 0.42, 0.907) + vec2(0.13, -0.27) * uTime) / (size * 0.73)).bb;
  return min(a.x, b.x) * ${LIGHT_RANGE.toFixed(1)};
}

void main() {
  vec2 wp = vWorld.xz;
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 V = toEye / dist;
  vec3 L = normalize(uSunDir);
  float vh = max(length(V.xz), 1e-3);
  vec2 eyeDir = V.xz / vh; // along the water, towards whoever is looking

  float sunElev = smoothstep(-0.02, 0.28, L.y);
  float directTerm = pow(max(1e-4, L.y), 0.55) * sunElev;
  vec3 waterIrrad = uSunCol * uSunIntensity * directTerm * 0.85 + uSkyAmbient;
  float dayLift = smoothstep(0.05, 0.28, max(waterIrrad.r, max(waterIrrad.g, waterIrrad.b)));
  float lowSun = smoothstep(0.34, 0.05, L.y) * smoothstep(-0.02, 0.04, L.y);
  float liquid = 1.0 - smoothstep(0.0, 0.72, uFreeze);

  // ---- Wind on the water: the gust that bends the trees, arriving a moment later, torn into cat's paws --------------
  vec2 wn = normalize(uWindDir + vec2(1e-4));
  vec2 wpPerp = vec2(-wn.y, wn.x);
  float along = dot(wp, wn), across = dot(wp, wpPerp);
  float gust = vlcSampleWindGust(wp, uTime - 0.8, uWindDir, uWindStrength, uRain).x;
  float paw = n2(vec2(along * 0.050 - uTime * 0.17, across * 0.115)) * 0.65 + n2(vec2(along * 0.13 - uTime * 0.36, across * 0.31) + 7.7) * 0.35;
  float lee = mix(0.30, 1.0, smoothstep(0.4, 9.0 + 8.0 * uBasin.x, vShore));
  float breeze = mix(3.9, 0.35, clamp(uCalm, 0.0, 1.0)) * (0.55 + 0.45 * uBasin.x);
  float U = breeze * lee * (0.40 + 0.75 * smoothstep(0.28, 0.72, paw) + 0.95 * gust * smoothstep(0.22, 0.70, paw + gust * 0.25)) + uRain * 1.1;
  float mss = (0.0011 + 0.0046 * U) * liquid; // mean square slope of a wind-roughened surface

  // ---- Local waves: boats, blades, drops, paddling feet ------------------------------------------------------------
  vec2 localGrad = vec2(0.0);
  float localH = 0.0, wakeFoam = 0.0, slick = 0.0;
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
      localGrad = vec2(rR - rL, rU - rD) / (2.0 * uRippleTexel.x * uRippleSize) * 1.25 * rMask;
      localH = rC.r * rMask; wakeFoam = rC.b * rMask; slick = rC.a * rMask;
    }
  }
  mss *= 1.0 - 0.80 * slick; // the smooth lane a hull leaves
  mss += wakeFoam * 0.012;

  // ---- Wind waves in three bands -----------------------------------------------------------------------------------
  float rmsAll = sqrt(mss), lost = 0.0;
  float fetch = uBasin.x;
  vec2 grad = tileWave(wp, turn(wn, 0.985, 0.174), 21.0 * fetch, 2.15 * sqrt(fetch), rmsAll * 0.40, lost);
  grad += tileWave(wp + 31.7, turn(wn, 0.883, -0.469), 13.7 * fetch, 1.70 * sqrt(fetch), rmsAll * 0.34, lost);
  grad += tileWave(wp, turn(wn, 0.961, -0.276), 4.9, 1.02, rmsAll * 0.48, lost);
  grad += tileWave(wp + 5.3, turn(wn, 0.899, 0.438), 3.1, 0.78, rmsAll * 0.42, lost);
  grad += tileWave(wp, turn(wn, 0.996, 0.087), 1.31, 0.46, rmsAll * 0.56, lost);
  grad += vGerstnerGrad * 1.1 + localGrad;

  // Wavelets that turn to face the shore and run up it.
  float shoreFade = (1.0 - smoothstep(0.5, 4.6, vShore)) * (1.0 - smoothstep(30.0, 90.0, dist)) * liquid;
  float lapPhase = 0.0;
  if (shoreFade > 0.01 && uGlacial < 0.3) {
    vec2 px = dFdx(wp), py = dFdy(wp);
    float det = px.x * py.y - px.y * py.x;
    vec2 gs = vec2(dFdx(vShore) * py.y - dFdy(vShore) * px.y, dFdy(vShore) * px.x - dFdx(vShore) * py.x) / (abs(det) > 1e-9 ? det : 1e-9);
    gs /= max(length(gs), 0.35);
    float bendN = n2(wp * 0.33) * 5.0 + n2(wp * 1.1 + 3.1) * 1.3;
    lapPhase = 5.2 * vShore + 1.55 * uTime + bendN;
    float lap = max(0.0, 0.5 + 0.5 * n2(wp * 0.21 - uTime * 0.05) - 0.25);
    grad += gs * cos(lapPhase) * lap * shoreFade * smoothstep(0.05, 0.5, vShore) * (0.035 + 0.030 * lee * (1.0 - uCalm));
  }
  if (uRain > 0.01 && dist < 70.0) {
    float rFade = 1.0 - smoothstep(16.0, 70.0, dist), rEps = 0.03;
    float r0 = rainRipples(wp, uTime), rx = rainRipples(wp + vec2(rEps, 0.0), uTime), rz = rainRipples(wp + vec2(0.0, rEps), uTime);
    grad += vec2(rx - r0, rz - r0) / rEps * 0.0085 * uRain * rFade;
    lost += 0.004 * uRain * (1.0 - rFade);
  }
  // River: standing riffles and boils carried downstream.
  float boil = 0.0;
  if (uGlacial > 0.05) {
    vec2 fd = length(uFlowDir) > 0.001 ? normalize(uFlowDir) : wn, fpp = vec2(-fd.y, fd.x);
    vec2 q = wp - uFlowDir * uTime;
    grad += tileWave(q, fd, 6.2, 0.0, 0.075 * uGlacial, lost) + tileWave(q * 1.03 + 9.0, turn(fd, 0.80, 0.60), 2.7, 0.2, 0.060 * uGlacial, lost);
    boil = n2(vec2(dot(q, fd) * 0.32, dot(q, fpp) * 0.62)) * 0.6 + n2(vec2(dot(q, fd) * 0.9, dot(q, fpp) * 1.7) + 4.0) * 0.4;
  }
  grad *= liquid;

  // Seen low across the water, the far side of every wavelet hides behind its crest: what is left leans towards you.
  float sigma2 = lost + 0.00045;
  float sigma = sqrt(sigma2);
  float gE = dot(grad, eyeDir);
  float hidden = 0.92 * V.y / vh;
  gE = min(gE, hidden) - sigma * 0.75 * exp(-1.3 * V.y / (sigma + 1e-3));
  grad += eyeDir * (gE - dot(grad, eyeDir));
  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
  float ndv = max(dot(N, V), 0.004);

  // ---- Depth of water behind this pixel (bilinear, projective) -----------------------------------------------------
  vec2 suv = clamp(gl_FragCoord.xy * uInvRes, 0.002, 0.998);
  float waterLin = max(linearizeDepth(gl_FragCoord.z, uCamNear, uCamFar), 0.05);
  float eyeAbove = max(cameraPosition.y - vWorld.y, 0.05);
  float effDepth = max(0.02, vDepth);
  float rawVertD = -1.0, fgSafe = 1.0;
  if (uHasDepth > 0.5) {
    vec2 dRes = max(uDepthRes, vec2(64.0)), invD = 1.0 / dRes, tc = suv * dRes - 0.5, baseI = floor(tc), f = clamp(tc - baseI, 0.0, 1.0);
    vec4 sd = vec4(texture2D(uDepthTex, (baseI + vec2(0.5, 0.5)) * invD).r, texture2D(uDepthTex, (baseI + vec2(1.5, 0.5)) * invD).r,
                   texture2D(uDepthTex, (baseI + vec2(0.5, 1.5)) * invD).r, texture2D(uDepthTex, (baseI + vec2(1.5, 1.5)) * invD).r);
    vec4 lin = vec4(linearizeDepth(sd.x, uCamNear, uCamFar), linearizeDepth(sd.y, uCamNear, uCamFar), linearizeDepth(sd.z, uCamNear, uCamFar), linearizeDepth(sd.w, uCamNear, uCamFar));
    vec4 vd = mix(vec4(-1.0), (lin - waterLin) / waterLin * eyeAbove, step(sd, vec4(0.99999)));
    if (min(min(vd.x, vd.y), min(vd.z, vd.w)) <= 0.002) fgSafe = 0.16;
    vec4 bw = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y) * step(vec4(0.0005), vd) * (1.0 - smoothstep(vec4(10.0), vec4(22.0), vd));
    float sumW = dot(bw, vec4(1.0));
    if (sumW > 0.001) {
      float vertD = dot(max(vec4(0.0), vd), bw) / sumW;
      rawVertD = vertD;
      float contactW = mix(0.80, 0.98, 1.0 - smoothstep(0.08, 0.75, vertD)) * smoothstep(0.0, 0.30, sumW) * (1.0 - smoothstep(2.4, 7.0, vertD)) * (1.0 - smoothstep(45.0, 140.0, dist));
      effDepth = mix(effDepth, max(0.002, vertD), contactW);
    }
  }

  // ---- Looking in: Snell's window on the bed, coloured by the water it passes through -------------------------------
  vec3 Ng = normalize(vec3(-grad.x * 1.15, 1.0, -grad.y * 1.15));
  vec3 refrRay = refract(-V, Ng, 1.0 / WATER_IOR);
  vec3 flatRay = refract(-V, vec3(0.0, 1.0, 0.0), 1.0 / WATER_IOR);
  vec3 bedShift = (refrRay / max(0.25, -refrRay.y) - flatRay / max(0.25, -flatRay.y)) * min(effDepth, 2.6);
  vec2 shiftScr = (viewMatrix * vec4(bedShift.x, 0.0, bedShift.z, 0.0)).xy;
  shiftScr.y += dot(bedShift.xz, -eyeDir) * V.y * 0.6;
  float refractScale = 0.62 / max(waterLin, 1.2) * smoothstep(0.01, 0.20, effDepth) * fgSafe;
  vec2 refrUv = clamp(suv + shiftScr * refractScale, 0.002, 0.998), safeUv = suv;
  float safeDepth = effDepth, underW = 0.0;
  if (uHasUnder > 0.5 && uHasDepth > 0.5) {
    float sRefr = texture2D(uDepthTex, refrUv).r, sMid = texture2D(uDepthTex, mix(suv, refrUv, 0.5)).r;
    float refrVertD = sRefr < 0.99999 ? ((linearizeDepth(sRefr, uCamNear, uCamFar) - waterLin) / waterLin) * eyeAbove : -1.0;
    float midVertD = sMid < 0.99999 ? ((linearizeDepth(sMid, uCamNear, uCamFar) - waterLin) / waterLin) * eyeAbove : -1.0;
    // Something shallower lies along the bent ray (an oar blade, a stone): it bends only by the water above it, so look
    // again with that depth. Without this, shards of the blade were scattered across the deep water beside it.
    if (refrVertD < effDepth * 0.7) {
      refrUv = mix(suv, refrUv, clamp(refrVertD / effDepth, 0.0, 1.0)); sRefr = texture2D(uDepthTex, refrUv).r;
      refrVertD = sRefr < 0.99999 ? ((linearizeDepth(sRefr, uCamNear, uCamFar) - waterLin) / waterLin) * eyeAbove : -1.0;
    }
    underW = 1.0 - smoothstep(155.0, 260.0, dist);
    if (refrVertD > 0.010 && midVertD > 0.004 && refrVertD < 26.0) {
      safeUv = refrUv;
      // over an even bed the smooth depth is the better one: single texels of the refracted read drew contour lines
      safeDepth = mix(effDepth, refrVertD, smoothstep(0.10, 0.45, abs(refrVertD - effDepth) / max(effDepth, 0.05)) * mix(0.60, 0.94, 1.0 - smoothstep(0.08, 0.75, refrVertD)) * (1.0 - smoothstep(2.4, 7.0, refrVertD)) * (1.0 - smoothstep(45.0, 140.0, dist)));
    } else if (rawVertD <= 0.002) underW = 0.0;
  }
  // Clear shallows close by: polarised eyes and still water at the edge let you see in (ghat steps, pebbles, koi).
  float seeIn = (1.0 - smoothstep(0.8, 2.1, safeDepth)) * (1.0 - smoothstep(28.0, 80.0, dist)) * smoothstep(0.08, 0.26, V.y) * (1.0 - uRain * 0.6);
  float cosT = sqrt(max(0.08, 1.0 - (1.0 - ndv * ndv) / (WATER_IOR * WATER_IOR)));
  float pathLen = safeDepth / max(cosT, 0.35);
  vec3 absorb = uSigmaAbs * (1.0 + uBasin.w * 0.9);
  vec3 transUp = exp(-absorb * pathLen);
  float sunCosT = sqrt(max(0.14, 1.0 - (1.0 - max(L.y, 0.0) * max(L.y, 0.0)) / (WATER_IOR * WATER_IOR)));
  vec3 transDown = exp(-absorb * (safeDepth / sunCosT));
  vec2 bedWp = wp + refrRay.xz * (safeDepth / max(0.25, -refrRay.y));

  // Light held in the water itself. Steep faces turned to the sun glow a little; silt clouds and air bubbles brighten it.
  vec3 inWater = uScatterCol * (1.0 + uBasin.w * 0.35);
  vec3 scatterTerm = inWater * waterIrrad * (1.0 - transUp);
  float glow = pow(clamp(dot(V.xz, -L.xz) * 0.5 + 0.5, 0.0, 1.0), 2.0) * smoothstep(0.02, 0.16, vGerstnerH * 0.8 + localH + 0.35 * max(0.0, -gE)) * smoothstep(0.4, 2.0, safeDepth) * smoothstep(0.03, 0.26, L.y);
  scatterTerm += uScatterCol * vec3(1.6, 1.9, 1.5) * uSunCol * uSunIntensity * glow * (1.0 - uRain * 0.7) * (1.0 - uIsPond * 0.6);
  float aerated = clamp(wakeFoam * 1.4, 0.0, 1.0);
  scatterTerm = mix(scatterTerm, (inWater * 2.2 + vec3(0.030, 0.095, 0.100)) * waterIrrad, aerated * 0.62);

  // Sunlight drawn into a net by the waves, only where the sun does reach the bed.
  float netMask = smoothstep(0.06, 0.34, L.y) * (1.0 - uRain * 0.8) * smoothstep(0.03, 0.22, safeDepth) * (1.0 - smoothstep(1.1, 3.2, safeDepth)) * (1.0 - uGlacial * 0.7) * (1.0 - smoothstep(20.0, 60.0, dist)) * liquid;
  float net = 0.0;
  if (netMask > 0.01) net = lightNet(bedWp, wn, mix(1.9, 4.6, smoothstep(0.1, 1.8, safeDepth))) - 0.72;

  vec3 procBed = vec3(0.17, 0.165, 0.13) * (0.80 + 0.36 * n2(bedWp * 1.65)) * waterIrrad * transDown;
  vec3 waterBody = procBed * transUp + scatterTerm;
  if (underW > 0.001) {
    vec3 underCol = texture2D(uUnderTex, safeUv).rgb;
    // Only sunlit bed takes the net: a shaded stone stays quiet.
    float lit = smoothstep(0.10, 0.42, dot(underCol, vec3(0.3, 0.5, 0.2)) / max(0.05, dot(waterIrrad, vec3(0.3, 0.5, 0.2))));
    float netGain = 1.0 + clamp(net, -0.35, 2.2) * netMask * lit * uSunIntensity * 1.15;
    vec3 bodyRefr = underCol * mix(1.0, 0.72, smoothstep(0.0, 0.10, safeDepth)) * transUp * mix(vec3(0.62), transDown, 0.78) * netGain;
    bodyRefr *= mix(0.32, 1.0, dayLift) * (1.0 + 0.55 * seeIn);
    waterBody = mix(waterBody, bodyRefr + scatterTerm, underW);
  }
  if (uGlacial > 0.01) {
    float milky = smoothstep(0.30, 0.78, boil);
    waterBody = mix(waterBody, vec3(0.105, 0.270, 0.262) * waterIrrad, (0.26 + milky * 0.40) * uGlacial);
  }

  // ---- Looking off: the mirror, bent wave by wave -------------------------------------------------------------------
  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + 0.002;
  float ry = clamp(R.y, 0.0, 1.0);
  vec3 skyRefl = mix(uSkyHorizon * mix(0.86, 0.74, lowSun), uSkyZenith, pow(max(1e-4, ry), 0.46));
  if (uUsePlanar < 0.5) {
    float canopyBand = 1.0 - smoothstep(0.03, 0.24, ry), canopyVar = 0.78 + 0.44 * n2(vec2(atan(R.z, R.x) * 4.5, 1.7));
    vec3 canopyCol = vec3(0.055, 0.095, 0.052) * canopyVar * clamp(waterIrrad * 1.15 + uSkyAmbient * 0.5, vec3(0.008), vec3(1.0));
    vec3 warmBounce = vec3(0.46, 0.25, 0.08) * (0.28 + 0.72 * canopyVar) * (1.0 - dayLift) * (0.38 + uDiwali * 0.72);
    skyRefl = mix(skyRefl, canopyCol + warmBounce, canopyBand * 0.72);
  }
  vec3 reflCol = skyRefl;
  float planeOk = 1.0 - smoothstep(0.05, 0.14, abs(vPlaneY - uReflPlaneY));
  if (uUsePlanar > 0.5 && planeOk > 0.01) {
    // The mirror image is looked up where the bent ray goes, taking what it meets to stand about this far off.
    float far = mix(5.0, 44.0, smoothstep(5.0, 45.0, dist)) * clamp(0.16 + vShore * 0.06, 0.16, 1.0);
    vec3 base = vec3(vWorld.x, vPlaneY, vWorld.z);
    float spread = min(sigma * 1.7 + 0.006, 0.20);
    vec3 acc = vec3(0.0); float aw = 0.0;
    for (int i = 0; i < 4; i++) {
      float k = i == 0 ? -0.9 : (i == 1 ? -0.3 : (i == 2 ? 0.35 : 1.1));
      vec3 Ri = normalize(R + vec3(eyeDir.x * -0.15 * k * spread, k * spread * 1.15, eyeDir.y * -0.15 * k * spread)); Ri.y = abs(Ri.y);
      vec4 q = uReflMatrix * vec4(base + Ri * far, 1.0);
      vec2 ruv = q.xy / max(q.w, 1e-3) * 0.5 + 0.5, over = max(vec2(0.0), abs(ruv - 0.5) - 0.497);
      float w = (i == 1 || i == 2 ? 1.0 : 0.62), inside = 1.0 - smoothstep(0.0, 0.16, max(over.x, over.y));
      acc += mix(skyRefl, texture2D(uReflTex, clamp(ruv, 0.003, 0.997)).rgb, inside) * w; aw += w;
    }
    vec3 planar = acc / aw;
    // The sun's own disc is drawn below; here the brightest sky only rolls off softly.
    float knee = mix(2.6, mix(1.25, 0.95, lowSun), dayLift);
    planar = planar / (1.0 + max(vec3(0.0), planar - vec3(knee)) * mix(0.18, 0.62, dayLift));
    reflCol = mix(skyRefl, planar, uPlanarMix * planeOk);
  }
  reflCol *= mix(vec3(1.0), vec3(1.16, 1.02, 0.84), uBasin.z * lowSun);
  reflCol *= mix(0.95 + uDiwali * 0.10, 0.97, dayLift);

  // Fresnel over the waves inside the pixel (Bruneton et al. 2010): rough water at the horizon never turns to chrome.
  float fres = WATER_F0 + (1.0 - WATER_F0) * pow(1.0 - ndv, 5.0 * exp(-2.69 * sigma)) / (1.0 + 22.7 * pow(sigma, 1.5));
  fres = clamp(fres, WATER_F0, 0.90) * mix(0.45, 1.0, smoothstep(0.0, 0.12, safeDepth));
  fres *= mix(1.0, 0.55, aerated) * (1.0 - 0.58 * seeIn);
  vec3 col = mix(waterBody, reflCol, fres);

  // ---- Sun on the wavelets: near ones flash one by one, far ones run together into a path of light --------------------
  vec3 H = normalize(L + V);
  vec3 dNx = dFdx(N), dNy = dFdy(N);
  float a2S = clamp(2.0 * sigma2 + min(dot(dNx, dNx) + dot(dNy, dNy), 0.5) * 0.42 + 0.0007 + uRain * 0.01, 0.0010, 0.40);
  float ndh = max(dot(N, H), 0.0), ndl = max(dot(N, L), 0.0);
  float denS = ndh * ndh * (a2S - 1.0) + 1.0;
  float kSm = sqrt(a2S) * 0.5, gSmith = (ndv / (ndv * (1.0 - kSm) + kSm)) * (ndl / max(1e-4, ndl * (1.0 - kSm) + kSm));
  float specF = WATER_F0 + (1.0 - WATER_F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  float glint = a2S / (denS * denS) * specF * gSmith / (4.0 * max(ndv, 0.06));
  glint = glint / (1.0 + glint * mix(0.40, 0.52, lowSun));
  col += uSunCol * uSunIntensity * glint * smoothstep(-0.02, 0.10, L.y) * (1.0 - uRain * 0.8) * liquid * (1.0 - aerated * 0.8);

  // ---- White water: only where water is stirred or runs out on a bank ------------------------------------------------
  vec2 fWp = wp - uFlowDir * uTime * 0.6;
  float fA = n2(fWp * 2.3 + vec2(n2(fWp * 0.9), n2(fWp * 0.9 + 7.3)) * 1.1 + uTime * 0.10), fB = n2(fWp * 6.6 - uTime * 0.16), fC = n2(fWp * 15.0 + 2.2);
  float cells = fA * 0.46 + fB * 0.34 + fC * 0.20;
  float nearF = 1.0 - smoothstep(40.0, 120.0, dist), foam = 0.0;
  foam = (1.0 - smoothstep(0.012, 0.13, safeDepth)) * smoothstep(0.004, 0.03, safeDepth) * smoothstep(0.42, 0.66, cells) * 0.34 * (0.4 + 0.6 * lee);
  if (shoreFade > 0.01 && uGlacial < 0.3) foam += pow(max(0.0, 0.5 + 0.5 * sin(lapPhase + 0.7)), 9.0) * (1.0 - smoothstep(0.10, 1.05, vShore)) * smoothstep(0.40, 0.62, cells) * shoreFade * (0.50 - 0.34 * uCalm);
  // Long lanes the wind draws down an open lake: smooth water with a thread of froth.
  float lane = smoothstep(0.74, 0.92, n2(vec2(along * 0.018 - uTime * 0.02, across * 0.30 + sin(along * 0.05) * 0.6)));
  foam += lane * uBasin.y * smoothstep(6.0, 22.0, vShore) * smoothstep(1.4, 3.0, U) * smoothstep(0.52, 0.72, cells) * 0.22 * nearF;
  if (uGlacial > 0.05) foam += smoothstep(0.66, 0.90, boil * 0.72 + cells * 0.36) * 0.30 * uGlacial * nearF;
  if (wakeFoam > 0.004) {
    float sheet = smoothstep(0.98 - wakeFoam * 1.02, 1.22 - wakeFoam * 0.76, cells + 0.26);
    // Even the thick part is bubbles, not paint: brighter ropes, thinner water between them.
    float ropes = smoothstep(0.30, 0.74, fB * 0.45 + fC * 0.30 + n2(fWp * 4.1 + vec2(fA, fB) * 1.7) * 0.25);
    foam = max(foam, sheet * smoothstep(0.004, 0.09, wakeFoam) * (0.30 + 0.62 * wakeFoam) * mix(0.62, 1.38, ropes));
  }
  foam = clamp(foam, 0.0, 0.92) * liquid;
  vec3 foamCol = vec3(0.80, 0.83, 0.84) * clamp(waterIrrad * (0.82 + 0.30 * max(0.0, dot(N, L))), vec3(0.02), vec3(1.05));
  col = mix(col, foamCol, foam * 0.86);
`;
