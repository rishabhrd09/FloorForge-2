// Photorealistic Modular City-Wide Grand & Palace Diwali Festival Layer for Villa Lago (Bungalow Lake City).
// Tightly batched into <= 10 GPU draw calls when ON, and ZERO draw calls (group.visible = false) when OFF!
//   1. vlc-diwali-diya-bowls      : InstancedMesh (~2,800+ pinched-spout earthen terracotta oil lamps; strictly OFF path centers!)
//   2. vlc-diwali-diya-flames     : InstancedMesh (ALL static + Urli + floating flames, camera-facing cylindrical billboard GLSL)
//   3. vlc-diwali-diya-glow       : InstancedMesh (warm flickering bounced-candlelight pools on marble, stone & lake)
//   4. vlc-diwali-fairy-lights    : InstancedMesh (~5,800+ warm 2400K champagne-gold jhalaar curtains & architecture)
//   5. vlc-diwali-torans          : Batched Mesh (marigold & mango-leaf torans + hammered brass Urlis + Anar/Chakri cones)
//   6. vlc-diwali-rangoli         : Batched Mesh (crisp ceremonial Lotus Mandala Rangoli canvas decals)
//   7. vlc-diwali-lake-diyas      : InstancedMesh (~400+ Gerstner-riding floating lotus-leaf diyas on Lago Sereno, Mahal Lake & ponds)
//   8. vlc-diwali-sky-lanterns    : InstancedMesh (72 slowly rising warm rice-paper Akash Deep sky lanterns)
//   9. vlc-diwali-fireworks       : Points (14 staggered 4-archetype ballistic shells + 11 safe-distance Anar & Chakri plazas!)
//  10. vlc-diwali-kandils         : InstancedMesh (Hanging Rajasthani Akash-Kandil geometric star paper lanterns under verandahs/chhatris)
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  addCyl, addSphere, buildBucketGeo, Frame2D, makeBucket, pushQuad, pushTri, samplePolyline, s2t,
} from './geo.js';
import { calibratedRgb, makeRangoliTex } from './pbr.js';
import { evalGerstnerWave, waveSlopeToLocalPitchRoll } from './physics.js';

// ---- Custom GLSL Camera-Facing Cylindrical-Billboard Blackbody Diya Flame Shader (ZERO X-crease artifacts!) ----
const FLAME_VERT = /* glsl */`
attribute float aPhase;
attribute float aKind;
attribute float aScope;
uniform float uTime;
uniform float uShowStatic;
uniform float uShowLake;
uniform float uMaxScope;
uniform vec2 uWindDir;
uniform float uWindStrength;
varying vec2 vUv;
varying float vFlick;
varying float vShow;
varying float vPhase;

void main() {
  vUv = uv;
  vPhase = aPhase;
  float show = (aKind < 0.5 ? uShowStatic : uShowLake) * step(aScope, uMaxScope + 0.1);
  vShow = show;
  if (show < 0.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float f1 = sin(uTime * 7.2 + aPhase * 6.2831);
  float f2 = cos(uTime * 12.9 + aPhase * 11.7);
  float f3 = sin(uTime * 2.8 + aPhase * 4.3);
  vFlick = clamp(0.86 + 0.12 * f1 + 0.07 * f2, 0.66, 1.16);

  // Extract world origin & uniform scale from instanceMatrix, then cylindrical-billboard around world +Y
  // so flames stay full & crease-free from every viewing angle (and inside planar lake reflections!).
  vec3 originW = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float instS = max(0.25, length((modelMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz));
  vec2 toCamXZ = cameraPosition.xz - originW.xz;
  float camLen = length(toCamXZ);
  vec2 fwdXZ = camLen > 1e-4 ? (toCamXZ / camLen) : vec2(0.0, 1.0);
  vec3 rightW = vec3(fwdXZ.y, 0.0, -fwdXZ.x);

  float tip = pow(clamp(uv.y, 0.0, 1.0), 1.55);
  vec2 wn = normalize(uWindDir + vec2(1e-4));
  float draft = (0.012 * uWindStrength + f3 * 0.013 + f1 * 0.008) * tip;
  float crossW = cos(uTime * 3.6 + aPhase * 8.1) * 0.010 * tip;
  vec3 bendW = vec3(wn.x * draft - wn.y * crossW, 0.0, wn.y * draft + wn.x * crossW);

  float sx = position.x * (0.94 + 0.08 * (1.0 - abs(f1)));
  float sy = position.y * (0.90 + 0.18 * vFlick);
  vec3 wp = originW + rightW * (sx * instS) + vec3(0.0, sy * instS, 0.0) + bendW * instS;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const FLAME_FRAG = /* glsl */`
precision highp float;
uniform float uIntensity;
uniform float uTime;
varying vec2 vUv;
varying float vFlick;
varying float vShow;
varying float vPhase;

void main() {
  if (vShow < 0.01) discard;
  // Centered flame teardrop silhouette in UV space (u in [-1,1], v in [0,1])
  float y = vUv.y;
  // Subtle serpentine upper tip dance for lifelike real oil-lamp wick flame
  float tipWave = sin(y * 7.5 - uTime * 9.5 + vPhase * 12.0) * 0.08 * pow(y, 1.9);
  float x = (vUv.x - 0.5) * 2.0 + tipWave;

  // Authentic ghee-wick teardrop profile: rounded bulb right above wick (y~0.24), sleek pointed taper to y~0.94
  float width = sin(pow(clamp(y, 0.0, 1.0), 0.78) * 3.14159) * mix(0.86, 0.24, pow(y, 1.2));
  float nx = x / max(0.055, width);
  float bodyDist = length(vec2(nx, (y - 0.30) * 1.48));
  float tearMask = smoothstep(1.04, 0.24, abs(nx)) * smoothstep(0.03, 0.13, y) * smoothstep(0.97, 0.48, y);

  // Authentic blackbody candle/ghee flame temperature zones:
  //   - Cool indigo-blue oxidation collar hugging cotton wick base
  //   - Luminous white-ivory incandescent heart -> rich molten saffron-gold -> warm burnt-amber upper tip
  float coreMask = exp(-bodyDist * bodyDist * 5.6) * smoothstep(0.09, 0.24, y);
  float midMask = tearMask * smoothstep(0.05, 0.20, y);
  float blueWick = exp(-pow((y - 0.11) / 0.068, 2.0)) * exp(-x * x * 16.0) * 0.42;

  // Delicate exponential atmospheric warm aureole around the flame (strictly soft, zero flat circle edge!)
  float rHalo = length(vec2(x * 0.88, (y - 0.32) * 1.28));
  float halo = exp(-rHalo * rHalo * 5.4) * 0.22;

  vec3 cCore = vec3(1.62, 1.42, 1.02);
  vec3 cGold = vec3(1.36, 0.72, 0.15);
  vec3 cTip  = vec3(0.92, 0.26, 0.03);
  vec3 cBlue = vec3(0.16, 0.34, 0.88);

  vec3 col = mix(cGold, cTip, smoothstep(0.30, 0.84, y)) * midMask;
  col = mix(col, cCore, clamp(coreMask * 0.94, 0.0, 1.0));
  col += cBlue * blueWick;
  col += vec3(0.96, 0.46, 0.09) * halo;

  float alpha = clamp((midMask * 0.94 + coreMask * 0.88 + halo * 0.62) * uIntensity * vFlick, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col * uIntensity * vFlick, alpha);
}
`;

// ---- Custom GLSL Flickering Warm Bounced-Candlelight & Firecracker Illumination Surface Pool Shader ----
const GLOW_VERT = /* glsl */`
attribute float aPhase;
attribute float aKind;
attribute float aScope;
uniform float uTime;
uniform float uShowStatic;
uniform float uShowLake;
uniform float uShowCrackers;
uniform float uMaxScope;
varying vec2 vUv;
varying float vFlick;
varying float vShow;
varying float vKind;

void main() {
  vUv = uv;
  vKind = aKind;
  float kindShow = aKind < 0.5 ? uShowStatic : (aKind < 1.5 ? uShowLake : uShowCrackers);
  float show = kindShow * step(aScope, uMaxScope + 0.1);
  vShow = show;
  if (show < 0.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float f1 = sin(uTime * (aKind > 1.5 ? 24.0 : 7.2) + aPhase * 6.2831);
  float f2 = cos(uTime * (aKind > 1.5 ? 41.0 : 12.9) + aPhase * 11.7);
  vFlick = clamp(0.84 + 0.14 * f1 + 0.08 * f2, 0.58, 1.18);
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}
`;

const GLOW_FRAG = /* glsl */`
precision highp float;
uniform float uIntensity;
varying vec2 vUv;
varying float vFlick;
varying float vShow;
varying float vKind;

void main() {
  if (vShow < 0.01 || uIntensity < 0.01) discard;
  vec2 d = (vUv - 0.5) * 2.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  // Physical inverse-square-like surface bounce irradiance tapering smoothly to zero before quad edge
  float invSq = (1.0 / (1.0 + r2 * (vKind > 1.5 ? 6.2 : 9.2))) * (1.0 - smoothstep(0.28, 1.0, r2)) * (1.0 - r2);
  vec3 cWarm = vKind < 0.5 ? vec3(0.98, 0.52, 0.13) : (vKind < 1.5 ? vec3(1.04, 0.60, 0.16) : vec3(1.24, 0.78, 0.28));
  float str = (vKind < 0.5 ? 0.34 : (vKind < 1.5 ? 0.42 : 0.68)) * uIntensity * vFlick;
  float a = clamp(invSq * str, 0.0, 0.62);
  if (a < 0.004) discard;
  gl_FragColor = vec4(cWarm * invSq * str, a);
}
`;

// ---- Custom Photorealistic Optical Filament + Soft Aureole Fairy-Light Shader (jhalaar & palace outlines) ----
const FAIRY_VERT = /* glsl */`
attribute float aPhase;
uniform float uTime;
varying vec2 vUv;
varying float vTwinkle;
varying float vDistFade;

void main() {
  vUv = uv;
  float tw = 0.80 + 0.14 * sin(uTime * 3.1 + aPhase * 17.3) + 0.06 * cos(uTime * 6.8 + aPhase * 29.1);
  vTwinkle = tw;
  vec3 centerW = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float instScale = length(vec3(instanceMatrix[0].xyz));
  float dist = length(cameraPosition - centerW);
  // Subtle perspective angular floor keeps distant Raj Niwas / Surya Mahal garlands sparkling jewel-like across the lake,
  // while close-up Villa Aurelia jhalaar bulbs read as delicate 2 cm warm tungsten glass beads with optical halo!
  float effScale = max(instScale, clamp(dist * 0.0052, instScale, instScale * 3.6));
  vDistFade = smoothstep(260.0, 40.0, dist);
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = centerW + (camRight * position.x + camUp * position.y) * effScale;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const FAIRY_FRAG = /* glsl */`
precision highp float;
uniform float uIntensity;
varying vec2 vUv;
varying float vTwinkle;
varying float vDistFade;

void main() {
  vec2 d = (vUv - 0.5) * 2.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  // Tiny incandescent 2400K tungsten filament bead (core) + silky champagne-gold optical bloom + subtle 4-point diffraction glint!
  float core = exp(-r2 * 72.0);
  float inner = exp(-r2 * 15.0) * 0.54;
  float outer = exp(-r2 * 4.4) * (1.0 - smoothstep(0.42, 1.0, r2)) * 0.22;
  float star = (exp(-abs(d.x) * 26.0) * exp(-abs(d.y) * 5.2) + exp(-abs(d.y) * 26.0) * exp(-abs(d.x) * 5.2)) * 0.24 * (1.0 - r2);
  vec3 cCore = vec3(2.25, 1.56, 0.62);
  vec3 cMid  = vec3(1.62, 0.80, 0.14);
  vec3 cHalo = vec3(1.12, 0.46, 0.06);
  vec3 col = (cCore * core + cMid * (inner + star) + cHalo * outer) * vTwinkle * uIntensity * (0.70 + 0.30 * vDistFade);
  float a = clamp((core + inner + star * 0.8 + outer) * vTwinkle * uIntensity, 0.0, 1.0);
  if (a < 0.006) discard;
  gl_FragColor = vec4(col, a);
}
`;

// ---- Custom Translucent Rice-Paper Akash Deep Sky Lantern Shader ----
const LANTERN_VERT = /* glsl */`
attribute float aPhase;
varying vec2 vUv;
varying float vPhase;
void main() {
  vUv = uv;
  vPhase = aPhase;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

const LANTERN_FRAG = /* glsl */`
precision highp float;
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;
varying float vPhase;

void main() {
  float flick = 0.88 + 0.12 * sin(uTime * 5.2 + vPhase * 9.3);
  // Bright glowing ember mouth at bottom (vUv.y ~ 0) fading softly up through translucent saffron-ivory paper dome
  float baseGlow = smoothstep(0.85, 0.02, vUv.y);
  vec3 cMouth = vec3(1.50, 1.12, 0.54);
  vec3 cPaper = vec3(1.12, 0.48, 0.12);
  vec3 cCrown = vec3(0.54, 0.18, 0.06);
  vec3 col = mix(cCrown, cPaper, smoothstep(0.95, 0.35, vUv.y));
  col = mix(col, cMouth, pow(baseGlow, 1.7));
  gl_FragColor = vec4(col * flick * uIntensity, 0.92);
}
`;

// ---- Velocity-Aligned Motion-Blurred Incandescent Spark Streak & Volumetric Burst Flash Shader ----
// Renders real shutter-exposed pyrotechnic filaments strictly aligned along 3D ballistic velocity (aHead -> aTail)
// plus soft luminous burst-apex smoke/nozzle flashes when aMeta.z > 1.5 — zero circular dot beads at any resolution!
const STREAK_VERT = /* glsl */`
attribute vec3 aHead;
attribute vec3 aTail;
attribute vec3 aColor;
attribute vec3 aMeta; // x: halfWidthM, y: alpha, z: heat (0..1) OR >1.5 for volumetric radial flash sprite
uniform float uMinAngW;
varying vec2 vLocal;
varying vec3 vColor;
varying float vAlpha;
varying float vHeat;

void main() {
  vLocal = vec2(position.x, position.y); // x in [-1, 1], y in [0, 1]
  vColor = aColor;
  vAlpha = aMeta.y;
  vHeat = aMeta.z;
  if (aMeta.y <= 0.004 || aMeta.x <= 1e-4) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 wp;
  if (aMeta.z > 1.5) {
    // Camera-facing volumetric incandescent flash / illuminated smoke puff centered at aHead
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float rad = aMeta.x;
    wp = aHead + (camRight * position.x + camUp * (position.y * 2.0 - 1.0)) * rad;
  } else {
    vec3 seg = aTail - aHead;
    float segLen = length(seg);
    vec3 dir = segLen > 1e-4 ? (seg / segLen) : vec3(0.0, -1.0, 0.0);
    vec3 midP = mix(aHead, aTail, position.y);
    vec3 toCam = normalize(cameraPosition - midP);
    vec3 side = cross(toCam, dir);
    float sideLen = length(side);
    if (sideLen < 1e-4) {
      side = normalize(cross(vec3(0.0, 1.0, 0.0), dir) + vec3(1e-4, 0.0, 0.0));
    } else {
      side /= sideLen;
    }
    float camDist = length(cameraPosition - midP);
    float halfW = max(aMeta.x, camDist * uMinAngW);
    // Extend slightly beyond head & tail by halfW so head-on sparks stay crisp rounded capsules
    vec3 pStart = aHead - dir * (halfW * 0.58);
    vec3 pEnd   = aTail + dir * (halfW * 0.36);
    wp = mix(pStart, pEnd, position.y) + side * (position.x * halfW);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const STREAK_FRAG = /* glsl */`
precision highp float;
varying vec2 vLocal;
varying vec3 vColor;
varying float vAlpha;
varying float vHeat;

void main() {
  if (vAlpha <= 0.004) discard;
  if (vHeat > 1.5) {
    // Volumetric incandescent burst-core / Anar nozzle flash + subtle warm molten-gold smoke halo
    vec2 d = vec2(vLocal.x, vLocal.y * 2.0 - 1.0);
    float r2 = dot(d, d);
    if (r2 > 1.0) discard;
    float hotCore = exp(-r2 * 14.0);
    float smokeGlow = exp(-r2 * 3.8) * (1.0 - smoothstep(0.42, 1.0, r2)) * 0.36;
    vec3 cHot = mix(vColor, vec3(2.25, 1.48, 0.48), 0.52);
    vec3 col = (cHot * hotCore * 1.35 + vColor * smokeGlow) * vAlpha;
    float a = clamp((hotCore + smokeGlow) * vAlpha, 0.0, 1.0);
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
    return;
  }

  float ax = abs(vLocal.x);
  float along = clamp(vLocal.y, 0.0, 1.0);
  // Razor-crisp tapered incandescent filament head + silky molten-amber motion-blurred tail
  float endFade = smoothstep(0.0, 0.05, along) * pow(max(0.0, 1.0 - along), 1.12);
  float headBulb = exp(-pow(along * 8.0, 2.0)) * exp(-ax * ax * 12.0);
  float spine = exp(-ax * ax * 24.0) * endFade;
  float sheath = exp(-ax * ax * 3.8) * pow(max(0.0, 1.0 - along), 1.45) * 0.38;
  // Rich AgX-calibrated Planck blackbody cooling: fiery white-gold tip -> saturated molten saffron-gold -> deep ember orange!
  float hotMix = clamp(vHeat * 0.58 * (1.0 - along * 1.45), 0.0, 0.62);
  vec3 headCol = mix(vColor, vec3(2.20, 1.50, 0.52), hotMix);
  vec3 tailCol = vColor * mix(vec3(1.0, 0.72, 0.22), vec3(0.95, 0.32, 0.04), along);
  vec3 col = (headCol * (1.75 * headBulb + 1.38 * spine) + tailCol * sheath * 1.15) * vAlpha;
  float a = clamp((headBulb * 1.05 + spine * 0.94 + sheath) * vAlpha, 0.0, 1.0);
  if (a < 0.005) discard;
  gl_FragColor = vec4(col, a);
}
`;

function makeUnitStreakQuadGeo() {
  const pos = [
    -1, 0, 0,   1, 0, 0,   1, 1, 0,
    -1, 0, 0,   1, 1, 0,  -1, 1, 0,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return g;
}

// Single camera-facing cylindrical-billboard quad geometry for volumetric teardrop diya flames (zero X-crease!)
function makeBillboardFlameGeo(w = 0.118, h = 0.205) {
  const hw = w * 0.5;
  const pos = [
    -hw, 0, 0,  hw, 0, 0,  hw, h, 0,
    -hw, 0, 0,  hw, h, 0, -hw, h, 0,
  ];
  const uv = [
    0, 0,  1, 0,  1, 1,
    0, 0,  1, 1,  0, 1,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

// Sculpted pinched-spout earthen terracotta clay diya (flared cup + pinched wick nose + dark ghee + charred cotton wick!)
function makeDiyaBowlGeo() {
  const b = makeBucket();
  const cClayBase = calibratedRgb('#9c4b1e', 1.0, 0.09, 0.22);
  const cClayMid  = calibratedRgb('#ba6026', 1.0, 0.12, 0.28);
  const cRimWarm  = calibratedRgb('#d67c34', 1.0, 0.18, 0.38);
  const cOil      = calibratedRgb('#3a2110', 1.0, 0.036, 0.075);
  const cWick     = calibratedRgb('#2d221c', 1.0, 0.032, 0.06);
  // Curved earthenware saucer profile (12 radial segments with pinched +X spout extension!)
  const segs = 12;
  const rings = [
    { r: 0.044, z: 0.000, pinch: 0.00, col: cClayBase },
    { r: 0.072, z: 0.022, pinch: 0.015, col: cClayMid },
    { r: 0.092, z: 0.048, pinch: 0.038, col: cRimWarm },
    { r: 0.082, z: 0.056, pinch: 0.034, col: cRimWarm },
    { r: 0.066, z: 0.046, pinch: 0.022, col: cOil },
  ];
  const ptAt = (ri, i) => {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const spout = Math.pow(Math.max(0, ca), 3.0) * rings[ri].pinch;
    const rad = rings[ri].r + spout;
    const lift = Math.pow(Math.max(0, ca), 4.0) * (ri >= 2 ? 0.007 : 0.0);
    return [ca * rad, sa * rad, rings[ri].z + lift];
  };
  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let i = 0; i < segs; i++) {
      const a0 = ptAt(ri, i), a1 = ptAt(ri, i + 1), b1 = ptAt(ri + 1, i + 1), b0 = ptAt(ri + 1, i);
      const am = ((i + 0.5) / segs) * Math.PI * 2;
      const n = ri >= 3 ? [0, 0, 1] : [Math.cos(am) * 0.72, Math.sin(am) * 0.72, 0.68];
      pushQuad(b, a0, a1, b1, b0, n, [0, 0], [1, 0], [1, 1], [0, 1], rings[ri].col, rings[ri].col, rings[ri + 1].col, rings[ri + 1].col);
    }
  }
  // Recessed dark glistening ghee pool + subtle cotton wick emerging toward pinched spout
  addCyl(b, 0.004, 0, 0.040, 0.048, 0.066, 0.066, 10, cOil);
  addCyl(b, 0.026, 0, 0.046, 0.064, 0.009, 0.005, 6, cWick);
  return buildBucketGeo(b);
}

// Sculpted floating scalloped lotus-leaf + delicate flat marigold petals + pinched terracotta clay diya
function makeLakeDiyaGeo() {
  const b = makeBucket();
  const cLeafDark = calibratedRgb('#2c5534', 1.0, 0.058, 0.15);
  const cLeafEdge = calibratedRgb('#3f6e44', 1.0, 0.088, 0.22);
  const cClay     = calibratedRgb('#b85f26', 1.0, 0.12, 0.28);
  const cRim      = calibratedRgb('#d67b34', 1.0, 0.18, 0.36);
  const cOil      = calibratedRgb('#3a2110', 1.0, 0.036, 0.075);
  const cPetalA   = calibratedRgb('#d97d1a', 1.0, 0.20, 0.44);
  const cPetalB   = calibratedRgb('#e4a82a', 1.0, 0.30, 0.56);
  // Gently cupped circular lotus leaf saucer (12 scalloped petals around circumference)
  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const r0 = 0.24 + (i % 2 === 0 ? 0.018 : -0.012);
    const r1 = 0.24 + ((i + 1) % 2 === 0 ? 0.018 : -0.012);
    pushTri(
      b,
      [0, 0, 0.006],
      [Math.cos(a0) * r0, Math.sin(a0) * r0, 0.022],
      [Math.cos(a1) * r1, Math.sin(a1) * r1, 0.022],
      [0, 0, 1], [0.5, 0.5], [1, 0], [1, 1], cLeafDark, cLeafEdge, cLeafEdge,
    );
  }
  // Curved terracotta earthen diya resting centered on the lotus leaf
  addCyl(b, 0, 0, 0.012, 0.048, 0.068, 0.118, 11, cClay);
  addCyl(b, 0, 0, 0.046, 0.066, 0.118, 0.126, 11, cRim);
  addCyl(b, 0, 0, 0.054, 0.062, 0.095, 0.095, 10, cOil);
  // 8 thin sculpted lotus/marigold flower petals arranged flat around the diya collar (zero blocky balls!)
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const pa = -sa, pb = ca;
    const pCol = p % 2 === 0 ? cPetalA : cPetalB;
    const base = [ca * 0.112, sa * 0.112, 0.024];
    const left = [ca * 0.168 + pa * 0.042, sa * 0.168 + pb * 0.042, 0.036];
    const right = [ca * 0.168 - pa * 0.042, sa * 0.168 - pb * 0.042, 0.036];
    const tip = [ca * 0.215, sa * 0.215, 0.042];
    pushQuad(b, base, left, tip, right, [ca * 0.22, sa * 0.22, 0.96], [0.5, 0], [0, 0.5], [0.5, 1], [1, 0.5], pCol);
  }
  return buildBucketGeo(b);
}

// ---- Custom Architectural Antique-Brass & Warm Amber Frosted-Glass Hanging Lantern Shader ----
const KANDIL_VERT = /* glsl */`
attribute float aPhase;
attribute vec3 aTint;
uniform float uTime;
varying vec2 vUv;
varying float vPhase;
varying vec3 vTint;
varying vec3 vNorm;
varying vec3 vCol;
void main() {
  vUv = uv;
  vPhase = aPhase;
  vTint = aTint;
  vCol = color;
  // Gentle breeze pendulum sway around hanging brass rod pivot (top y=0)
  float sw = sin(uTime * 1.45 + aPhase * 6.2831) * 0.042;
  float cs = cos(sw), sn = sin(sw);
  vec3 p = position;
  vec3 swayed = vec3(p.x * cs - p.y * sn, p.x * sn + p.y * cs, p.z);
  vNorm = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(swayed, 1.0);
}
`;

const KANDIL_FRAG = /* glsl */`
precision highp float;
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;
varying float vPhase;
varying vec3 vTint;
varying vec3 vNorm;
varying vec3 vCol;
void main() {
  // Antique bronze/brass hardware (rod, pagoda cap, corner ribs & finial) stays grounded dark metallic!
  if (vCol.r < 0.5) {
    float rim = 0.65 + 0.35 * abs(vNorm.y);
    gl_FragColor = vec4(vCol * rim * mix(0.65, 1.0, uIntensity), 1.0);
    return;
  }
  float flick = 0.90 + 0.10 * sin(uTime * 5.8 + vPhase * 11.7);
  // Warm glowing candle core inside hexagonal amber frosted glass (refined luxury architectural lantern!)
  float vGrad = smoothstep(0.95, 0.18, abs(vUv.y - 0.45) * 2.0);
  float edge = smoothstep(0.04, 0.18, vUv.x) * smoothstep(0.96, 0.82, vUv.x);
  vec3 cHeart = vec3(1.55, 1.18, 0.56);
  vec3 col = mix(vTint * 0.72, cHeart, vGrad * 0.68) * (0.72 + 0.28 * edge);
  gl_FragColor = vec4(col * flick * uIntensity, 0.94);
}
`;

// Sculpted Architectural Hexagonal Antique-Brass & Frosted-Amber Hanging Heritage Lantern (refined scale, pivot at y=0!)
function makeKandilGeo() {
  const b = makeBucket();
  const cBrass = [0.16, 0.11, 0.055];
  const cGlass = [1.0, 1.0, 1.0];
  // Slim antique-brass hanging rod from z=0 down to z=-0.16
  addCyl(b, 0, 0, -0.16, 0.0, 0.006, 0.006, 6, cBrass);
  // Sculpted stepped pagoda brass cap (z = -0.16..-0.23)
  addCyl(b, 0, 0, -0.19, -0.16, 0.042, 0.016, 6, cBrass);
  addCyl(b, 0, 0, -0.23, -0.19, 0.112, 0.042, 6, cBrass);
  // Warm amber frosted-glass hexagonal lantern panels (z = -0.23..-0.43)
  const segs = 6;
  const rTop = 0.094, rBot = 0.074, zTop = -0.23, zBot = -0.43;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const am = ((i + 0.5) / segs) * Math.PI * 2;
    const p0 = [Math.cos(a0) * rTop, Math.sin(a0) * rTop, zTop];
    const p1 = [Math.cos(a1) * rTop, Math.sin(a1) * rTop, zTop];
    const p2 = [Math.cos(a1) * rBot, Math.sin(a1) * rBot, zBot];
    const p3 = [Math.cos(a0) * rBot, Math.sin(a0) * rBot, zBot];
    pushQuad(b, p0, p1, p2, p3, [Math.cos(am), Math.sin(am), 0.1], [0, 1], [1, 1], [1, 0], [0, 0], cGlass);
    // Crisp dark antique-brass corner mullions framing each glass pane
    addCyl(b, Math.cos(a0) * (rTop * 0.52 + rBot * 0.48), Math.sin(a0) * (rTop * 0.52 + rBot * 0.48), zBot, zTop, 0.007, 0.007, 4, cBrass);
  }
  // Tapered antique-brass base collar & miniature drop finial (z = -0.43..-0.51)
  addCyl(b, 0, 0, -0.46, -0.43, 0.088, 0.092, 6, cBrass);
  addCyl(b, 0, 0, -0.51, -0.46, 0.012, 0.056, 6, cBrass);
  return buildBucketGeo(b);
}

// Sculpted tapered Akash Deep paper sky lantern geometry
function makeSkyLanternGeo() {
  // Smooth lathe-like tapered paper lantern (bottom mouth r=0.22 -> belly r=0.44 -> closed dome crown)
  const pts = [
    new THREE.Vector2(0.20, 0.00),
    new THREE.Vector2(0.32, 0.22),
    new THREE.Vector2(0.42, 0.56),
    new THREE.Vector2(0.40, 0.86),
    new THREE.Vector2(0.28, 1.06),
    new THREE.Vector2(0.01, 1.16),
  ];
  const g = new THREE.LatheGeometry(pts, 10);
  g.computeBoundingSphere();
  return g;
}

export function buildDiwaliLayer(viewer, spec, sampler, heritage, sharedUniforms = null) {
  const rnd = mulberry32((spec.seed || 2026) ^ 0xd1a7a1);
  const group = new THREE.Group();
  group.name = 'lake-city-diwali';
  group.visible = false; // Strictly OFF at boot -> ZERO extra draw calls until enabled!

  const geometries = [];
  const materials = [];
  const lightDefs = [];

  const options = {
    scope: 'grand', // 'grand' (City-Wide Grand Ancient Hindu Diwali) | 'palace' (Serene Palace-Only Diwali)
    diyas: true,
    lakeDiyas: true,
    decor: true,          // Rangoli, Marigold Torans, Hammered Brass Urlis & Hanging Akash-Kandil Star Lanterns
    lanterns: true,       // Rising Akash Deep sky lanterns
    fireworks: true,      // 14 staggered 4-archetype aerial fireworks shells
    anars: true,          // Safe-distance Plaza Anar spark fountains
    chakris: true,        // Safe-distance Spinning Ground Chakri wheels
    groundCrackers: true, // Synced alias for (anars || chakris)
    crackerIntensity: 'grand', // 'calm' | 'vibrant' | 'grand'
    crowdDensity: 'festive',   // 'solo' (0) | 'intimate' (6) | 'festive' (12) | 'grand' (16)
    festivalCrowd: true,       // Synced alias for crowdDensity !== 'solo'
    autoTwilight: true,
  };
  let enabled = false;
  let globalIntensity = 1.0;

  // ---- Strict Path-Center Clearance Helper (ensures ZERO path-lining diyas ever land in the walking center!) ----
  const pathSegs = [];
  for (const p of spec.paths || []) {
    if (!p?.points?.length) continue;
    const hwClear = (p.width || 2.8) * 0.5 * 0.90; // Inner 90% of EVERY walkway must stay 100% diya-free!
    for (let i = 0; i < p.points.length - 1; i++) {
      const a = p.points[i], b = p.points[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      if (l2 > 1e-4) pathSegs.push({ ax: a[0], ay: a[1], dx, dy, l2, hw: hwClear, id: p.id });
    }
  }
  const isInPathCenter = (x, y, pad = 0.0) => {
    // Villa Aurelia front garden stepping lane (x: 1.55..3.72, y: -18.2..-2.5)
    if (x > 1.48 - pad && x < 3.78 + pad && y > -18.5 && y < -2.4) return true;
    // Villa Aurelia west rose-trellis walk (x: -4.85..-1.65, y: -17.2..14.4)
    if (x > -4.92 - pad && x < -1.58 + pad && y > -17.4 && y < 14.5) return true;
    for (let i = 0; i < pathSegs.length; i++) {
      const s = pathSegs[i];
      const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.l2));
      const px = s.ax + s.dx * t, py = s.ay + s.dy * t;
      if (Math.hypot(x - px, y - py) < s.hw + pad) return true;
    }
    return false;
  };

  const wz = spec.lake?.waterZ ?? -1.35;
  const taj = heritage?.tajInfo || null;
  const tajF = taj?.frame || (spec.heritage?.tajLakePalace
    ? new Frame2D(spec.heritage.tajLakePalace.center[0], spec.heritage.tajLakePalace.center[1], wz, spec.heritage.tajLakePalace.yaw || 0)
    : null);
  const tajDeckW = taj?.deckW ?? 1.85;
  const tajRoofW = taj?.roofW ?? (tajDeckW + 6.52);

  // =========================================================================
  // 1. STATIC DIYA POSITIONS (~2,800+ terracotta diyas; scope 0 = Palace/Hero core, scope 1 = City-Wide Grand!)
  // =========================================================================
  const staticDiyasCore = []; // scope 0
  const staticDiyasCity = []; // scope 1 (strictly after scope 0 so .count switches scopes with 0 rebuilds!)
  const pushDiya = (x, y, z, s = 1.0, scope = 0) => {
    (scope > 0 ? staticDiyasCity : staticDiyasCore).push({ x, y, z, s, scope: scope > 0 ? 1 : 0 });
  };

  // A. Villa Aurelia (Hero Bungalow) — veranda edge, exact stone step corners, clear garden-verge path borders, 1st-floor & roof parapets!
  for (let x = 0.4; x <= 5.1; x += 0.78) pushDiya(x, -1.42, 0.02, 1.05);
  for (const [sy, sz] of [[-1.55, -0.15], [-1.85, -0.30], [-2.15, -0.45]]) {
    pushDiya(1.76, sy, sz, 0.95);
    pushDiya(3.50, sy, sz, 0.95);
  }
  // Front garden stepping path from Villa Aurelia veranda -> Grand Promenade:
  // Placed cleanly OUTSIDE the paved stepping walkway on the outer lawn verge (x = 1.05 & 4.21, 3.16 m clear center!)
  for (let y = -4.8; y >= -17.0; y -= 1.85) {
    if (Math.abs(y + 10.35) < 1.55) continue; // Keep front pergola Rangoli completely unobstructed!
    if (!isInPathCenter(1.05, y)) pushDiya(1.05, y, sampler.landHeight(1.05, y) + 0.03, 1.04);
    if (!isInPathCenter(4.21, y)) pushDiya(4.21, y, sampler.landHeight(4.21, y) + 0.03, 1.04);
  }
  // West Rose-Trellis walk border — pushed cleanly outside the paved drive onto outer lawn verges (4.14 m clear!)
  for (let y = -16.8; y <= 14.0; y += 3.0) {
    if (!isInPathCenter(-5.32, y)) pushDiya(-5.32, y, sampler.landHeight(-5.32, y) + 0.03, 0.95);
    if (!isInPathCenter(-1.18, y)) pushDiya(-1.18, y, sampler.landHeight(-1.18, y) + 0.03, 0.95);
  }
  // Villa Aurelia 1st-floor front terrace parapet (z ~ 4.18) & 2nd-floor roof parapet (strictly x >= 6.2 — zero floating sky diyas!)
  for (let x = 0.6; x <= 19.3; x += 1.05) {
    pushDiya(x, -0.06, 4.18, 1.0);
    if (x >= 6.2) pushDiya(x, 0.15, 7.38, 1.0);
  }
  for (let y = 0.6; y <= 19.2; y += 1.65) {
    pushDiya(-0.06, y, 4.18, 0.95);
    pushDiya(19.86, y, 4.18, 0.95);
  }

  // B. Grand Promenade — placed cleanly OUTSIDE the 4.8 m walking lane onto outer curbs / lawn verges (±2.82 m)!
  const prom = spec.paths?.[0];
  if (prom?.points) {
    const promOff = ((prom.width || 4.8) * 0.5) + 0.42;
    for (const s of samplePolyline(prom.points, 3.4)) {
      if (s.x < -118 || s.x > 118) continue;
      const lx = s.x + s.nx * promOff, ly = s.y + s.ny * promOff; // outer lakefront curb verge!
      if (!sampler.isWater(lx, ly, 0.25) && !isInPathCenter(lx, ly) && Math.abs(lx - 10.0) > 2.9) {
        pushDiya(lx, ly, sampler.landHeight(lx, ly) + 0.04, 1.06);
      }
      if (s.x >= -14 && s.x <= 26) {
        const bx = s.x - s.nx * promOff, by = s.y - s.ny * promOff; // outer garden lawn verge!
        if (!sampler.isWater(bx, by, 0.25) && !isInPathCenter(bx, by)) {
          pushDiya(bx, by, sampler.landHeight(bx, by) + 0.04, 1.02);
        }
      }
    }
  }

  // C. bridge-north-island (x = 10, y: -21.5 -> -57.5) parapet diyas!
  const brNorth = (spec.bridges || []).find((b) => b.id === 'bridge-north-island');
  if (brNorth) {
    const [bx0, by0] = brNorth.start, [bx1, by1] = brNorth.end;
    const dx = bx1 - bx0, dy = by1 - by0, span = Math.hypot(dx, dy) || 1;
    const nx = -dy / span, ny = dx / span;
    const hw = (brNorth.width || 3.4) * 0.5 - 0.08;
    for (let i = 0; i <= 22; i++) {
      const tb = i / 22;
      const px = bx0 + dx * tb, py = by0 + dy * tb;
      const pz = (brNorth.baseZ ?? -0.58) + Math.sin(tb * Math.PI) * (brNorth.archRise ?? 2.35) + 0.95;
      pushDiya(px + nx * hw, py + ny * hw, pz, 1.05);
      pushDiya(px - nx * hw, py - ny * hw, pz, 1.05);
    }
  }

  // D. Isola dei Fiori Lotus Garden Walk (cleanly outside the walkway on outer lawn verge ±1.92 m!) + Belvedere steps!
  const isolaPts = heritage?.isolaWalkPts || [];
  for (let i = 0; i < isolaPts.length; i++) {
    const p = isolaPts[i];
    const lx = p.x + p.nx * 1.92, ly = p.y + p.ny * 1.92;
    const rx = p.x - p.nx * 1.92, ry = p.y - p.ny * 1.92;
    if (!sampler.isWater(lx, ly, 0.25) && !isInPathCenter(lx, ly)) pushDiya(lx, ly, sampler.landHeight(lx, ly) + 0.04, 1.04);
    if (!sampler.isWater(rx, ry, 0.25) && !isInPathCenter(rx, ry)) pushDiya(rx, ry, sampler.landHeight(rx, ry) + 0.04, 1.04);
  }
  // Belvedere octagonal rim diyas ([10, -70])
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const bx = 10 + Math.cos(a) * 5.2, by = -70 + Math.sin(a) * 5.2;
    pushDiya(bx, by, sampler.landHeight(10, -70) + 0.64, 1.0);
  }

  // E. Rajpath Setu Royal Makrana-Marble Arched Causeway parapet diyas!
  const rpSamples = heritage?.rajpathSamples || [];
  for (let i = 0; i < rpSamples.length; i++) {
    const p = rpSamples[i];
    const hw = 1.62;
    // Both marble balustrade coping rails (skipping mid-span Chhatri opening on +n side!)
    if (!(i >= 12 && i <= 15)) {
      pushDiya(p.x + p.nx * hw, p.y + p.ny * hw, p.z + 0.96, 1.08);
    }
    pushDiya(p.x - p.nx * hw, p.y - p.ny * hw, p.z + 0.96, 1.08);
  }

  // F. RAJ NIWAS MAHAL — Courtyard, Forecourt, Torana, Pool, Bangladar, INSIDE Darbar Hall & Sheesh Mahal, Mandir, Stairs & Rooftop Chhatris!
  if (tajF) {
    const pushTaj = (u, v, w, s = 1.0) => {
      const p = tajF.pt(u, v, w);
      pushDiya(p[0], p[1], p[2], s);
    };
    // East Forecourt rails & Torana gate threshold
    for (let u = 14.3; u <= 17.0; u += 0.9) {
      pushTaj(u, -2.92, tajDeckW + 0.95, 1.05);
      pushTaj(u, 2.92, tajDeckW + 0.95, 1.05);
    }
    // Lotus Reflecting Pool marble coping surround (4 edges!)
    for (let u = -5.4; u <= 7.4; u += 1.05) {
      pushTaj(u, -3.03, tajDeckW + 0.25, 1.05);
      pushTaj(u, 3.43, tajDeckW + 0.25, 1.05);
    }
    for (let v = -2.2; v <= 2.6; v += 1.05) {
      pushTaj(-5.63, v, tajDeckW + 0.25, 1.05);
      pushTaj(7.63, v, tajDeckW + 0.25, 1.05);
    }
    // Expanded 360° Outer Lake Verandah balustrades, South Bridge Ghat, North Boat Gate, West Sheesh Mahal & Charbagh Garden!
    const [ibU0, ibV0, ibU1, ibV1] = taj?.islandBounds || [-36.5, -16.5, 16.0, 16.5];
    for (let u = ibU0 + 1.2; u <= ibU1 - 1.2; u += 2.2) {
      if (!(u > -11.6 && u < -6.3)) pushTaj(u, ibV0 + 0.25, tajDeckW + 0.95, 1.06);
      if (!(u > 1.4 && u < 6.6)) pushTaj(u, ibV1 - 0.25, tajDeckW + 0.95, 1.06);
    }
    for (let v = ibV0 + 1.4; v <= ibV1 - 1.4; v += 2.4) {
      pushTaj(ibU0 + 0.25, v, tajDeckW + 0.95, 1.06);
      if (Math.abs(v) > 3.2) pushTaj(ibU1 - 0.25, v, tajDeckW + 0.95, 1.04);
    }
    // West Sheesh Mahal Mirror Gallery ledges & West Rooftop Sunset Observatory rim
    for (const v of [-5.6, -4.2, -1.6, 0.0, 1.6, 4.2, 5.6]) {
      pushTaj(-17.52, v, tajDeckW + 0.62, 0.94);
    }
    for (let v = -11.2; v <= 11.2; v += 2.4) {
      pushTaj(-17.84, v, tajRoofW + 0.99, 1.04);
    }
    // West Mughal Charbagh Axial Water Rills & Central Octagonal Lotus Fountain rim!
    for (let u = -32.4; u <= -19.2; u += 1.8) {
      if (Math.abs(u + 26.5) > 2.8) {
        pushTaj(u, -0.44, tajDeckW + 0.10, 1.0);
        pushTaj(u, 0.44, tajDeckW + 0.10, 1.0);
      }
    }
    for (let k = 0; k < 12; k++) {
      const ka = (k / 12) * Math.PI * 2;
      pushTaj(-26.5 + Math.cos(ka) * 2.68, Math.sin(ka) * 2.68, tajDeckW + 0.63, 1.04);
    }
    // Raj Niwas South Garden Bridge (`bridge-raj-south`) parapet diyas!
    const brRajS = (spec.bridges || []).find((b) => b.id === 'bridge-raj-south');
    if (brRajS) {
      const [bx0, by0] = brRajS.start, [bx1, by1] = brRajS.end;
      const dx = bx1 - bx0, dy = by1 - by0, sp = Math.hypot(dx, dy) || 1;
      const nx = -dy / sp, ny = dx / sp, hwR = (brRajS.width || 3.2) * 0.5 - 0.06;
      for (let i = 0; i <= 12; i++) {
        const tb = i / 12;
        const px = bx0 + dx * tb, py = by0 + dy * tb;
        const pz = (brRajS.baseZ ?? -0.56) + Math.sin(tb * Math.PI) * (brRajS.archRise ?? 1.22) + 0.94;
        pushDiya(px + nx * hwR, py + ny * hwR, pz, 1.02);
        pushDiya(px - nx * hwR, py - ny * hwR, pz, 1.02);
      }
    }
    // Bangladar Pavilion entry steps & west lakeside rail diyas
    for (let v = -4.2; v <= 4.2; v += 1.2) {
      pushTaj(-7.52, v, tajDeckW + 0.37, 1.0);
      pushTaj(-12.02, v, tajDeckW + 1.17, 0.96);
    }
    // Rooftop Baradari column plinth diyas framing the panoramic viewing pavilion!
    for (const bu of [-5.1, -1.7, 1.7, 5.1]) {
      pushTaj(bu, -7.82, tajRoofW + 0.02, 0.96);
      pushTaj(bu, -5.62, tajRoofW + 0.02, 0.96);
    }
    // INSIDE Hollow South Grand Darbar Hall & Sheesh Mahal!
    for (const cu of [-10.8, -5.8, -1.4, 3.6]) {
      pushTaj(cu, -5.85, tajDeckW + 0.03, 0.95);
      pushTaj(cu, -7.55, tajDeckW + 0.03, 0.95);
    }
    // Sheesh Mahal diya ledges & Peacock Takht flanking diyas
    for (let u = -6.2; u <= -2.2; u += 0.72) pushTaj(u, -8.10, tajDeckW + 0.69, 0.92);
    for (let u = 2.0; u <= 4.9; u += 0.72) pushTaj(u, -8.10, tajDeckW + 0.69, 0.92);
    for (let v = -7.5; v <= -5.8; v += 0.55) pushTaj(-12.95, v, tajDeckW + 0.04, 0.92);
    pushTaj(-5.4, -7.35, tajDeckW + 0.29, 1.05);
    pushTaj(-1.8, -7.35, tajDeckW + 0.29, 1.05);
    // Walkable Jharokha lake-balcony rail diyas framing left & right edges (clear unobstructed central lake vista!)
    for (const ju of [-8.5, 0.0]) {
      for (const du of [-0.96, 0.96]) pushTaj(ju + du, -9.56, tajDeckW + 0.85, 0.95);
    }
    // INSIDE NW Royal Lake Suite & Sacred Marble Mandir Aarti Diyas (framing open viewing arch cleanly!)
    for (let u = -1.55; u <= -0.05; u += 0.30) pushTaj(u, 7.56, tajDeckW + 0.71, 0.85);
    for (const u of [-10.8, -9.2, -6.22, -3.98, -1.5, 0.5]) pushTaj(u, 8.38, tajDeckW + 0.85, 0.92);
    // Grand Marble Staircase edge diyas (Flight 1 & Flight 2)
    for (let s = 1; s <= 15; s += 2) {
      pushTaj(7.35 + (s / 16) * 4.10, -5.32, tajDeckW + (s / 16) * 3.26 + 0.02, 0.85);
      pushTaj(11.42 - (s / 16) * 5.0, -8.12, tajDeckW + 3.26 + (s / 16) * 3.26 + 0.02, 0.85);
    }
    // Open Upper Rooftop Chhatri Terrace merlons & 6 Chhatri plinths!
    for (let u = -13.0; u <= 13.0; u += 1.3) {
      pushTaj(u, -8.55, tajRoofW + 0.69, 1.12);
      pushTaj(u, -4.98, tajRoofW + 0.69, 1.12);
    }
    for (let u = -12.6; u <= 1.6; u += 1.45) {
      pushTaj(u, 8.46, tajDeckW + 6.26, 1.08);
    }
    for (const [cu, cv, cz] of [[-12.2, -7.2, tajRoofW], [12.2, -7.2, tajRoofW], [-12.2, 7.35, tajDeckW + 5.75], [12.4, 7.35, tajDeckW]]) {
      for (let k = 0; k < 8; k++) {
        const ka = (k / 8) * Math.PI * 2;
        pushTaj(cu + Math.cos(ka) * 1.75, cv + Math.sin(ka) * 1.75, cz + 0.35, 0.96);
      }
    }
  }

  // G. SURYA MAHAL (Leela Palace & Open-Ended Ancient Hindu Mahal Complex — All 3 Levels, Jharna, Jal-Mandapa & Courtyards!)
  const lp = spec.heritage?.leelaPalace;
  if (lp) {
    const z0 = lp.z ?? -0.58;
    const pc = lp.poolCenter || [170.5, 26.0];
    for (let dx = -7.6; dx <= 7.6; dx += 1.35) {
      pushDiya(pc[0] + dx, pc[1] - 7.35, z0 + 0.49, 1.1);
      pushDiya(pc[0] + dx, pc[1] + 7.35, z0 + 0.49, 1.1);
    }
    for (let dy = -6.0; dy <= 6.0; dy += 1.35) {
      pushDiya(pc[0] - 7.85, pc[1] + dy, z0 + 0.49, 1.1);
      pushDiya(pc[0] + 7.85, pc[1] + dy, z0 + 0.49, 1.1);
    }
    for (let dy = -13.5; dy <= 13.5; dy += 1.80) {
      pushDiya(lp.center[0] + 3.45, lp.center[1] + dy, z0 + 3.86, 1.05);
      pushDiya(lp.center[0] + 3.45, lp.center[1] + dy, z0 + 7.06, 1.05);
      pushDiya(lp.center[0] - 7.05, lp.center[1] + dy, z0 + 3.86, 1.05);
      pushDiya(lp.center[0] - 7.05, lp.center[1] + dy, z0 + 7.35, 1.08);
    }
    // Arrival Courtyard, Jharna Waterfall Basin Rim, Sculpted Lotus-Makara Fountain Ring & Jal-Mandapa Causeways!
    for (let x = 114.5; x <= 141.5; x += 2.2) {
      if (!isInPathCenter(x, 8.2)) pushDiya(x, 8.2, z0 + 0.20, 1.05);
      if (!isInPathCenter(x, 38.6)) pushDiya(x, 38.6, z0 + 0.20, 1.05);
    }
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      pushDiya(137.0 + Math.cos(a) * 3.85, 26.0 + Math.sin(a) * 3.85, z0 + 0.72, 1.02);
    }
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      pushDiya(104.5 + Math.cos(a) * 4.55, -1.5 + Math.sin(a) * 4.55, z0 + 0.56, 1.06);
    }
    for (let y = -11.5; y <= -5.8; y += 1.4) {
      pushDiya(103.05, y, z0 + 0.76, 1.0);
      pushDiya(105.95, y, z0 + 0.76, 1.0);
    }
    for (let x = 109.2; x <= 121.0; x += 1.55) {
      pushDiya(x, -2.95, z0 + 0.76, 1.0);
      pushDiya(x, -0.05, z0 + 0.76, 1.0);
    }
    for (let y = 16.0; y <= 35.0; y += 2.4) {
      pushDiya(142.85, y, z0 + 1.25, 0.96);
      pushDiya(142.85, y, z0 + 2.85, 0.96);
    }
    for (const [cxC, cyC] of [[144.2, 13.0], [156.2, 13.0], [144.2, 39.0], [156.2, 39.0]]) {
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * Math.PI * 2;
        pushDiya(cxC + Math.cos(ka) * 1.45, cyC + Math.sin(ka) * 1.45, z0 + 7.42, 0.98);
      }
    }
  }

  // H. BHOJTAL RAJ GHATS stepped water stairs & twin Chhatri plinths
  for (const ghat of spec.heritage?.bhojtalGhats || []) {
    const zLand = -0.58;
    const w = ghat.width || 18.0;
    const hw = w * 0.5;
    const gf = new Frame2D(ghat.pos[0], ghat.pos[1], zLand, ghat.yaw || 0);
    const runTotal = ghat.id === 'ghat-east-bhojtal' ? 12.2 : 6.4;
    const dropTotal = (zLand + 0.22) - (wz - 0.36);
    for (let s = 0; s < 5; s++) {
      const sv = 0.7 + ((s + 0.5) / 8) * runTotal;
      const topZ = 0.22 - ((s + 1) / 8) * dropTotal;
      if (zLand + topZ <= wz + 0.14) continue;
      for (let u = -hw + 1.2; u <= hw - 1.2; u += 2.2) {
        const gp = gf.pt(u, sv, topZ + 0.01);
        pushDiya(gp[0], gp[1], gp[2], 1.05, 0);
      }
    }
  }

  // I. Connected Curated Luxury Bungalows — Dense Verandas, Parapets & Garden Steps (scope = 1 City-Wide Grand!)
  for (const v of spec.villas || []) {
    const vz = sampler.landHeight(v.center[0], v.center[1]);
    const vf = new Frame2D(v.center[0], v.center[1], vz, v.yaw || 0);
    const hw = (v.size?.[0] || 15) * 0.5;
    const hd = (v.size?.[1] || 12) * 0.5;
    const isCris = v.id === 'v-pebble-cove';
    const scEntry = v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    const cb = (scEntry && Array.isArray(scEntry.coreBounds) && scEntry.coreBounds.length === 4) ? scEntry.coreBounds : null;
    const cu0 = cb ? cb[0] : -hw, cv0 = cb ? cb[1] : -hd, cu1 = cb ? cb[2] : hw, cv1 = cb ? cb[3] : hd;
    const bndGates = (v.ownBoundary && scEntry?.boundary?.gateOpenings) ? scEntry.boundary.gateOpenings : [];
    const bndBounds = (v.ownBoundary && scEntry?.boundary?.bounds) ? scEntry.boundary.bounds : null;
    const inGateGap = (u) => bndGates.some((g) => u >= g[0] - 0.35 && u <= g[1] + 0.35);
    const frontDiyaV = bndBounds ? (bndBounds[1] - 0.28) : (-hd - 0.55);
    const rearDiyaV = bndBounds ? (bndBounds[3] + 0.28) : (hd + 0.45);
    const uMinD = bndBounds ? (bndBounds[0] + 0.6) : (-hw + 1.0);
    const uMaxD = bndBounds ? (bndBounds[2] - 0.6) : (hw - 1.0);
    const meshH = sampler.terrainMeshHeight || sampler.landHeight;
    for (let u = uMinD; u <= uMaxD; u += 1.65) {
      const pLo = vf.pt(u, frontDiyaV, 0.0);
      const zLo = Math.max(sampler.landHeight(pLo[0], pLo[1]), meshH(pLo[0], pLo[1])) + 0.03;
      if (!sampler.isWater(pLo[0], pLo[1], 0.3) && !isInPathCenter(pLo[0], pLo[1], 0.25) && !inGateGap(u) && !(isCris && Math.abs(u + 1.2) < 2.8)) {
        pushDiya(pLo[0], pLo[1], zLo, 1.08, 1);
      }
      const pRear = vf.pt(u, rearDiyaV, 0.0);
      const zRear = Math.max(sampler.landHeight(pRear[0], pRear[1]), meshH(pRear[0], pRear[1])) + 0.03;
      if (!sampler.isWater(pRear[0], pRear[1], 0.3) && !isInPathCenter(pRear[0], pRear[1], 0.25)) pushDiya(pRear[0], pRear[1], zRear, 1.02, 1);
    }
    for (let u = cu0 + 0.8; u <= cu1 - 0.8; u += 1.65) {
      const pHi = vf.pt(u, cv0 + 0.10, isCris ? 4.30 : 3.65);
      pushDiya(pHi[0], pHi[1], pHi[2], 1.04, 1);
      if (!isCris || u <= -0.5) {
        const pTop = vf.pt(u, cv0 + (isCris ? 0.52 : 0.22), isCris ? 7.08 : 6.75);
        pushDiya(pTop[0], pTop[1], pTop[2], 1.02, 1);
      }
    }
    for (let wv = cv0 + 1.5; wv <= cv1 - 1.5; wv += 2.4) {
      pushDiya(...vf.pt(cu0 - 0.12, wv, isCris ? 4.30 : 3.65), 1.0, 1);
      pushDiya(...vf.pt(cu1 + 0.12, wv, isCris ? 4.30 : 3.65), 1.0, 1);
    }
  }

  // J. CITY-WIDE GRAND DIWALI (scope = 1): All Remaining Bridges, Piazzas, South Promenade, Höhematte Fountain & Historic Lanes!
  for (const br of spec.bridges || []) {
    if (br.id === 'bridge-north-island') continue;
    const [bx0, by0] = br.start, [bx1, by1] = br.end;
    const dx = bx1 - bx0, dy = by1 - by0, span = Math.hypot(dx, dy) || 1;
    const nx = -dy / span, ny = dx / span;
    const hw = br.style === 'canal_flush' ? ((br.width || 3.2) * 0.5 + 0.12) : ((br.width || 3.2) * 0.5 - 0.06);
    const steps = Math.max(8, Math.round(span / 1.8));
    const zS = sampler.landHeight(bx0, by0), zE = sampler.landHeight(bx1, by1);
    for (let i = 0; i <= steps; i++) {
      const tb = i / steps;
      const px = bx0 + dx * tb, py = by0 + dy * tb;
      const baseZ = br.style === 'canal_flush' ? (zS * (1 - tb) + zE * tb + 0.14) : ((br.baseZ ?? zS) + Math.sin(tb * Math.PI) * (br.archRise ?? 1.4) + 0.92);
      pushDiya(px + nx * hw, py + ny * hw, baseZ, 1.04, 1);
      pushDiya(px - nx * hw, py - ny * hw, baseZ, 1.04, 1);
    }
  }
  for (let y = -91.0; y <= -59.0; y += 2.2) {
    const u = y - (-75.8);
    const pz = -0.45 + 1.54 + Math.cos(Math.min(1, Math.abs(u) / 14.0) * Math.PI * 0.5) * 0.32 + 0.94;
    pushDiya(-141.2, y, pz, 1.04, 1);
    pushDiya(-136.8, y, pz, 1.04, 1);
  }
  for (const pz of spec.piazzas || []) {
    const [cx, cy] = pz.center;
    const r = (pz.radius || 7.2) + 0.32;
    const zP = sampler.landHeight(cx, cy) + 0.08;
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      const dx = cx + Math.cos(a) * r, dy = cy + Math.sin(a) * r;
      if (!sampler.isWater(dx, dy, 0.25) && !isInPathCenter(dx, dy)) pushDiya(dx, dy, zP, 1.06, 1);
    }
    if (pz.fountain) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        pushDiya(cx + Math.cos(a) * 2.75, cy + Math.sin(a) * 2.75, zP + 0.68, 1.0, 1);
      }
    }
  }
  {
    const zH = sampler.landHeight(16.0, -148.0) + 0.08;
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      pushDiya(16.0 + Math.cos(a) * 8.15, -148.0 + Math.sin(a) * 8.15, zH + 0.04, 1.06, 1);
    }
  }
  // City footpaths: place diyas strictly OUTSIDE the footpath (+0.48 m onto the grass/curb verge) & skip intersections!
  for (const pid of ['south-promenade', 'viale-verde', 'via-del-tramonto', 'borgo-pietra-lane', 'east-loop-connector']) {
    const pathObj = (spec.paths || []).find((p) => p.id === pid);
    if (!pathObj?.points?.length) continue;
    const hwP = (pathObj.width || 2.8) * 0.5 + 0.48;
    const stepP = pid === 'via-del-tramonto' ? 2.8 : 4.4;
    for (const s of samplePolyline(pathObj.points, stepP)) {
      for (const side of [-1, 1]) {
        const px = s.x + s.nx * side * hwP, py = s.y + s.ny * side * hwP;
        if (!sampler.isWater(px, py, 0.35) && !isInPathCenter(px, py)) {
          pushDiya(px, py, sampler.landHeight(px, py) + 0.04, 1.02, 1);
        }
      }
    }
  }

  // Hammered Antique Brass Urli floating-flower bowls — their warm central floating diyas join staticDiyas!
  const urliDefs = [
    { x: 0.92, y: -2.42, z: -0.556, r: 0.40, scope: 0 }, // Villa Aurelia steps Left
    { x: 4.36, y: -2.42, z: -0.556, r: 0.40, scope: 0 }, // Villa Aurelia steps Right
    ...(tajF ? [
      { x: tajF.pt(14.1, -2.65, tajDeckW)[0], y: tajF.pt(14.1, -2.65, tajDeckW)[1], z: tajF.pt(14.1, -2.65, tajDeckW)[2], r: 0.46, scope: 0 },
      { x: tajF.pt(14.1,  2.65, tajDeckW)[0], y: tajF.pt(14.1,  2.65, tajDeckW)[1], z: tajF.pt(14.1,  2.65, tajDeckW)[2], r: 0.46, scope: 0 },
      { x: tajF.pt(-18.6, -2.75, tajDeckW)[0], y: tajF.pt(-18.6, -2.75, tajDeckW)[1], z: tajF.pt(-18.6, -2.75, tajDeckW)[2], r: 0.44, scope: 0 },
      { x: tajF.pt(-18.6,  2.75, tajDeckW)[0], y: tajF.pt(-18.6,  2.75, tajDeckW)[1], z: tajF.pt(-18.6,  2.75, tajDeckW)[2], r: 0.44, scope: 0 },
    ] : []),
    ...(lp ? [
      { x: 143.5, y: 22.4, z: (lp.z ?? -0.58) + 0.18, r: 0.48, scope: 0 },
      { x: 143.5, y: 29.6, z: (lp.z ?? -0.58) + 0.18, r: 0.48, scope: 0 },
    ] : []),
    { x: 10.0, y: -64.4, z: sampler.landHeight(10.0, -64.4) + 0.04, r: 0.42, scope: 0 }, // Isola Belvedere
  ];
  const vCristallo = (spec.villas || []).find((v) => v.id === 'v-pebble-cove');
  if (vCristallo) {
    const vcz = sampler.landHeight(vCristallo.center[0], vCristallo.center[1]);
    const vcf = new Frame2D(vCristallo.center[0], vCristallo.center[1], vcz, vCristallo.yaw || 0);
    const hdC = (vCristallo.size?.[1] || 15.4) * 0.5;
    for (const uSide of [-3.2, 3.2]) {
      const up = vcf.pt(uSide, -hdC - 4.45, 0.06);
      if (!sampler.isWater(up[0], up[1], 0.4)) urliDefs.push({ x: up[0], y: up[1], z: up[2], r: 0.44, scope: 1 });
    }
  }
  for (const u of urliDefs) {
    pushDiya(u.x, u.y, u.z + 0.25, 1.05, u.scope);
    pushDiya(u.x + u.r * 0.42, u.y, u.z + 0.25, 0.78, u.scope);
    pushDiya(u.x - u.r * 0.42, u.y, u.z + 0.25, 0.78, u.scope);
  }

  // Final strict audit: verify zero ground-level diyas anywhere inside the walking lane center of ANY path!
  // (Elevated fountain rims / balustrades >= 0.35 m above terrain are architectural ledges, not path floor.)
  let pathCenterDiyaCount = 0;
  for (const d of [...staticDiyasCore, ...staticDiyasCity]) {
    const hAbove = d.z - sampler.landHeight(d.x, d.y);
    if (hAbove < 0.35 && isInPathCenter(d.x, d.y, -0.05)) pathCenterDiyaCount++;
  }

  const nStaticPalace = staticDiyasCore.length;
  const staticDiyas = [...staticDiyasCore, ...staticDiyasCity];

  // =========================================================================
  // 2. FLOATING LAKE DIYAS (~400+ lotus-leaf terracotta diyas across Lago Sereno, Private Mahal Lake & East Pond!)
  // =========================================================================
  const lakeDiyasCore = [];
  const lakeDiyasCity = [];
  const tryPushLakeDiya = (x, y, scope = 0, customWz = null) => {
    if (!sampler.isWater(x, y, 1.2)) return;
    if (x > -84.2 && x < -28.0 && y > -114.5 && y < -77.8) return; // clear expanded Raj Niwas palace & Charbagh island plinth
    if (Math.abs(x + 54.0) < 3.6 && y > -132.5 && y < -111.0) return; // clear Raj Niwas South Bridge
    if (Math.abs(x + 43.0) < 3.8 && y > -80.5 && y < -70.0) return;   // clear Raj Niwas North Boat Arrival Pier
    if (Math.hypot(x - 10, y + 70) < 20.8) return; // clear Isola dei Fiori
    if (x > -89 && x < -55 && y > -70 && y < -20) return; // clear Punta Bellagio
    if (Math.hypot(x - 104.5, y + 1.5) < 5.2) return; // clear Jal-Mandapa pavilion
    for (let i = 0; i < rpSamples.length; i += 3) {
      if (Math.hypot(x - rpSamples[i].x, y - rpSamples[i].y) < 3.0) return;
    }
    const body = sampler.waterBodyAt?.(x, y, 0.0);
    const localWz = customWz !== null ? customWz : (body?.waterZ ?? wz);
    (scope > 0 ? lakeDiyasCity : lakeDiyasCore).push({
      bx: x, by: y, wz: localWz, scope: scope > 0 ? 1 : 0,
      driftR: 0.44 + rnd() * 1.05,
      driftSpd: 0.14 + rnd() * 0.16,
      bobPh: rnd() * Math.PI * 2,
      phase: rnd(),
      scale: 0.90 + rnd() * 0.42,
    });
  };
  for (let i = 0; i < 84; i++) {
    const a = (i / 84) * Math.PI * 2 + rnd() * 0.08;
    const rx = 31.0 + (i % 4) * 4.4 + rnd() * 2.4;
    const ry = 20.8 + ((i + 1) % 4) * 3.4 + rnd() * 2.0;
    tryPushLakeDiya(-56.2 + Math.cos(a) * rx, -96.0 + Math.sin(a) * ry, 0);
  }
  for (let i = 0; i < 18; i++) {
    const x = -78.0 + i * 2.45 + (rnd() - 0.5) * 1.4;
    const y = -116.2 - (i % 3) * 2.8 - rnd() * 1.8;
    tryPushLakeDiya(x, y, 0);
  }
  for (let i = 0; i < 12; i++) {
    const x = -86.5 - (i % 3) * 3.2 - rnd() * 1.8;
    const y = -112.0 + i * 2.85 + (rnd() - 0.5) * 1.2;
    tryPushLakeDiya(x, y, 0);
  }
  for (let i = 0; i < 64; i++) {
    const tb = (i + 0.5) / 64;
    const side = i % 2 === 0 ? 1 : -1;
    const idx = Math.min(rpSamples.length - 1, Math.floor(tb * rpSamples.length));
    const s = rpSamples[idx];
    if (s) {
      const dist = 4.2 + (i % 4) * 2.6 + rnd() * 1.8;
      tryPushLakeDiya(s.x + s.nx * side * dist, s.y + s.ny * side * dist, 0);
    }
  }
  for (let i = 0; i < 68; i++) {
    const x = -54.0 + i * 1.68 + (rnd() - 0.5) * 3.5;
    const y = -29.5 - (i % 5) * 6.4 - rnd() * 4.5;
    tryPushLakeDiya(x, y, 0);
  }
  // Private Surya Mahal Lake (`surya-mahal-sarovar`) around Jal-Mandapa & Baori Ghats (~72 floating lamps, scope = 0!)
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2 + rnd() * 0.14;
    const rx = 6.5 + (i % 4) * 3.2 + rnd() * 1.8;
    const ry = 5.8 + ((i + 2) % 4) * 2.6 + rnd() * 1.5;
    tryPushLakeDiya(104.5 + Math.cos(a) * rx, -1.5 + Math.sin(a) * ry, 0);
  }
  // City-Wide Grand Floating Diyas (scope = 1): East Lago Sereno Bay, South Bhojtal Ghat & East Lily Pond!
  for (let i = 0; i < 86; i++) {
    const x = 22.0 + (i % 22) * 4.2 + (rnd() - 0.5) * 2.8;
    const y = -32.0 - Math.floor(i / 22) * 16.5 - rnd() * 6.0;
    tryPushLakeDiya(x, y, 1);
  }
  for (let i = 0; i < 42; i++) {
    const x = -22.0 + i * 2.1 + (rnd() - 0.5) * 2.2;
    const y = -114.5 + (i % 4) * 3.8 + rnd() * 2.4;
    tryPushLakeDiya(x, y, 1);
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 3.2 + (i % 3) * 2.4 + rnd() * 1.2;
    tryPushLakeDiya(82.0 + Math.cos(a) * r, 24.0 + Math.sin(a) * r, 1);
  }
  const nLakePalace = lakeDiyasCore.length;
  const lakeDiyas = [...lakeDiyasCore, ...lakeDiyasCity];

  // ---- Build Draw Call #1: vlc-diwali-diya-bowls (InstancedMesh) ----
  const bowlGeo = makeDiyaBowlGeo();
  geometries.push(bowlGeo);
  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0xe4dfd8, vertexColors: true, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.72,
  });
  materials.push(bowlMat);
  const nStatic = staticDiyas.length;
  const diyaBowlsInst = new THREE.InstancedMesh(bowlGeo, bowlMat, Math.max(1, nStatic));
  diyaBowlsInst.name = 'vlc-diwali-diya-bowls';
  diyaBowlsInst.castShadow = false;
  diyaBowlsInst.receiveShadow = true;
  diyaBowlsInst.frustumCulled = false;
  diyaBowlsInst.userData.skipPlanarRefl = true;

  // ---- Build Draw Call #6: vlc-diwali-lake-diyas (InstancedMesh, reflected in Lago Sereno!) ----
  const lakeBowlGeo = makeLakeDiyaGeo();
  geometries.push(lakeBowlGeo);
  const lakeBowlMat = new THREE.MeshStandardMaterial({
    color: 0xe4dfd8, vertexColors: true, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.85,
  });
  materials.push(lakeBowlMat);
  const nLake = lakeDiyas.length;
  const lakeDiyaInst = new THREE.InstancedMesh(lakeBowlGeo, lakeBowlMat, Math.max(1, nLake));
  lakeDiyaInst.name = 'vlc-diwali-lake-diyas';
  lakeDiyaInst.castShadow = false;
  lakeDiyaInst.receiveShadow = false;
  lakeDiyaInst.frustumCulled = false;
  lakeDiyaInst.userData.skipPlanarRefl = false; // Reflected on Lago Sereno water!

  // ---- Build Draw Call #2: vlc-diwali-diya-flames (Camera-facing cylindrical billboard GLSL blackbody shader!) ----
  const totalFlames = Math.max(1, nStatic + nLake);
  const flameGeo = makeBillboardFlameGeo(0.118, 0.205);
  const flamePhases = new Float32Array(totalFlames);
  const flameKinds = new Float32Array(totalFlames);
  const flameScopes = new Float32Array(totalFlames);
  for (let i = 0; i < nStatic; i++) {
    flamePhases[i] = rnd();
    flameKinds[i] = 0.0;
    flameScopes[i] = staticDiyas[i].scope || 0.0;
  }
  for (let i = 0; i < nLake; i++) {
    flamePhases[nStatic + i] = lakeDiyas[i].phase;
    flameKinds[nStatic + i] = 1.0;
    flameScopes[nStatic + i] = lakeDiyas[i].scope || 0.0;
  }
  flameGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(flamePhases, 1));
  flameGeo.setAttribute('aKind', new THREE.InstancedBufferAttribute(flameKinds, 1));
  flameGeo.setAttribute('aScope', new THREE.InstancedBufferAttribute(flameScopes, 1));
  geometries.push(flameGeo);

  const flameMat = new THREE.ShaderMaterial({
    vertexShader: FLAME_VERT,
    fragmentShader: FLAME_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uShowStatic: { value: 1.0 },
      uShowLake: { value: 1.0 },
      uMaxScope: { value: 1.0 },
      uWindDir: sharedUniforms?.uWindDir || { value: new THREE.Vector2(0.84, 0.54) },
      uWindStrength: sharedUniforms?.uWindStrength || { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  materials.push(flameMat);
  const diyaFlamesInst = new THREE.InstancedMesh(flameGeo, flameMat, totalFlames);
  diyaFlamesInst.name = 'vlc-diwali-diya-flames';
  diyaFlamesInst.frustumCulled = false;
  diyaFlamesInst.renderOrder = 4;
  diyaFlamesInst.userData.skipPlanarRefl = false; // Golden reflections on Lago Sereno!

  // Sculpted brass-foil Anar spark-fountain cones & Chakri discs on 11 SAFE-DISTANCE celebratory plazas!
  // Every plaza is strictly >= 3.4 m clear of narrow footpath centerlines & spectators!
  const crackerPlazas = [
    { id: 'villa-apron',       x: -2.0,  y: -12.8, z: sampler.landHeight(-2.0, -12.8) + 0.04,   scope: 0, tier: 0, anar: true, chakri: true },
    { id: 'villa-west-lawn',   x: -14.8, y: -12.4, z: sampler.landHeight(-14.8, -12.4) + 0.04,  scope: 1, tier: 1, anar: true, chakri: true },
    { id: 'bellagio',          x: -37.2, y: -16.8, z: sampler.landHeight(-37.2, -16.8) + 0.06,  scope: 1, tier: 0, anar: true, chakri: true },
    { id: 'isola',             x: 14.6,  y: -67.2, z: sampler.landHeight(14.6, -67.2) + 0.06,   scope: 0, tier: 0, anar: true, chakri: true },
    ...(tajF ? [
      { id: 'raj-forecourt',     x: tajF.pt(15.2, -2.25, tajDeckW + 0.02)[0],  y: tajF.pt(15.2, -2.25, tajDeckW + 0.02)[1],  z: tajF.pt(15.2, -2.25, tajDeckW + 0.02)[2],  scope: 0, tier: 0, anar: true, chakri: false },
      { id: 'raj-charbagh',      x: tajF.pt(-21.2, -9.2, tajDeckW + 0.02)[0],  y: tajF.pt(-21.2, -9.2, tajDeckW + 0.02)[1],  z: tajF.pt(-21.2, -9.2, tajDeckW + 0.02)[2],  scope: 0, tier: 1, anar: true, chakri: true },
      { id: 'raj-south-terrace', x: tajF.pt(6.2, -12.4, tajDeckW + 0.02)[0],   y: tajF.pt(6.2, -12.4, tajDeckW + 0.02)[1],   z: tajF.pt(6.2, -12.4, tajDeckW + 0.02)[2],   scope: 0, tier: 2, anar: true, chakri: true },
    ] : []),
    { id: 'cristallo-cove',    x: 132.4, y: -24.5, z: sampler.landHeight(132.4, -24.5) + 0.06,  scope: 1, tier: 1, anar: true, chakri: true },
    { id: 'surya-court',       x: 135.4, y: 21.4,  z: (lp?.z ?? -0.58) + 0.18,                  scope: 0, tier: 0, anar: true, chakri: true },
    { id: 'verona-piazza',     x: 58.5,  y: -18.5, z: sampler.landHeight(58.5, -18.5) + 0.06,   scope: 1, tier: 2, anar: true, chakri: true },
    { id: 'hohematte-apron',   x: 24.8,  y: -142.5,z: sampler.landHeight(24.8, -142.5) + 0.06,  scope: 1, tier: 2, anar: true, chakri: true },
  ];
  const crackerGlowSlots = [];
  for (let pi = 0; pi < crackerPlazas.length; pi++) {
    const cp = crackerPlazas[pi];
    if (cp.anar) crackerGlowSlots.push({ plazaIdx: pi, kind: 0, x: cp.x, y: cp.y, z: cp.z, scope: cp.scope, tier: cp.tier ?? 0, baseR: 5.4 });
    if (cp.chakri) crackerGlowSlots.push({ plazaIdx: pi, kind: 1, x: cp.x + 1.45, y: cp.y - 0.45, z: cp.z, scope: cp.scope, tier: cp.tier ?? 0, baseR: 4.8 });
  }
  const nCrackerGlows = crackerGlowSlots.length;
  const totalGlows = nStatic + nLake + nCrackerGlows;

  // ---- Build Draw Call #3: vlc-diwali-diya-glow (Flickering warm bounced-candlelight + dynamic firecracker ground pools!) ----
  const glowPhases = new Float32Array(totalGlows);
  const glowKinds = new Float32Array(totalGlows);
  const glowScopes = new Float32Array(totalGlows);
  glowPhases.set(flamePhases.subarray(0, nStatic + nLake), 0);
  glowKinds.set(flameKinds.subarray(0, nStatic + nLake), 0);
  glowScopes.set(flameScopes.subarray(0, nStatic + nLake), 0);
  for (let i = 0; i < nCrackerGlows; i++) {
    glowPhases[nStatic + nLake + i] = rnd();
    glowKinds[nStatic + nLake + i] = 2.0;
    glowScopes[nStatic + nLake + i] = crackerGlowSlots[i].scope || 0.0;
  }
  const glowGeo = new THREE.PlaneGeometry(1, 1);
  glowGeo.rotateX(-Math.PI / 2);
  glowGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(glowPhases, 1));
  glowGeo.setAttribute('aKind', new THREE.InstancedBufferAttribute(glowKinds, 1));
  glowGeo.setAttribute('aScope', new THREE.InstancedBufferAttribute(glowScopes, 1));
  geometries.push(glowGeo);
  const glowMat = new THREE.ShaderMaterial({
    vertexShader: GLOW_VERT,
    fragmentShader: GLOW_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uShowStatic: { value: 1.0 },
      uShowLake: { value: 1.0 },
      uShowCrackers: { value: 1.0 },
      uMaxScope: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  materials.push(glowMat);
  const diyaGlowInst = new THREE.InstancedMesh(glowGeo, glowMat, Math.max(1, totalGlows));
  diyaGlowInst.name = 'vlc-diwali-diya-glow';
  diyaGlowInst.frustumCulled = false;
  diyaGlowInst.renderOrder = 3;
  diyaGlowInst.userData.skipPlanarRefl = true;

  // Populate static diya bowl, flame & warm marble bounce-pool transforms once
  const _m4 = new THREE.Matrix4();
  const _q4 = new THREE.Quaternion();
  const _eul = new THREE.Euler();
  const _pos = new THREE.Vector3();
  const _sc = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nStatic; i++) {
    const d = staticDiyas[i];
    const rotY = rnd() * Math.PI * 2;
    _q4.setFromAxisAngle(_up, rotY);
    _m4.compose(s2t(d.x, d.y, d.z), _q4, _sc.set(d.s, d.s, d.s));
    diyaBowlsInst.setMatrixAt(i, _m4);
    // Offset flame slightly onto the pinched wick spout tip!
    const spX = Math.cos(rotY) * 0.024 * d.s;
    const spZ = -Math.sin(rotY) * 0.024 * d.s;
    _q4.identity();
    const fp = s2t(d.x, d.y, d.z + 0.048 * d.s);
    fp.x += spX; fp.z += spZ;
    _m4.compose(fp, _q4, _sc.set(d.s, d.s, d.s));
    diyaFlamesInst.setMatrixAt(i, _m4);
    const gp = s2t(d.x, d.y, d.z + 0.012);
    const gr = 0.72 * d.s;
    _m4.compose(gp, _q4, _sc.set(gr, 1, gr));
    diyaGlowInst.setMatrixAt(i, _m4);
  }
  diyaBowlsInst.instanceMatrix.needsUpdate = true;
  diyaFlamesInst.instanceMatrix.needsUpdate = true;
  diyaGlowInst.instanceMatrix.needsUpdate = true;
  group.add(diyaBowlsInst, diyaFlamesInst, diyaGlowInst, lakeDiyaInst);

  // =========================================================================
  // 3. CASCADING JHALAAR FAIRY LIGHTS & ARCHITECTURAL HERITAGE OUTLINES (Draw Call #4!)
  // =========================================================================
  const fairyPtsCore = []; // scope 0
  const fairyPtsCity = []; // scope 1 (strictly after core so .count toggles scopes in O(1)!)
  const addFairy = (x, y, z, s = 1.0, scope = 0) => (scope > 0 ? fairyPtsCity : fairyPtsCore).push([x, y, z, s]);
  const addCatenary = (a, b, count, sag = 0.25, s = 1.0, scope = 0) => {
    for (let i = 0; i <= count; i++) {
      const t = i / Math.max(1, count);
      const drop = Math.sin(t * Math.PI) * sag;
      addFairy(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - drop, s, scope);
    }
  };
  // A. Villa Aurelia Cascading Vertical JHALAAR Fairy-Light Curtains (cleanly split around veranda canopy so ZERO bulbs poke through porch slab!)
  for (let x = 5.75; x <= 19.45; x += 0.62) {
    const dropLen = 1.65 + (Math.sin(x * 1.45) * 0.5 + 0.5) * 1.35;
    const bulbs = Math.round(dropLen / 0.34);
    for (let k = 0; k <= bulbs; k++) {
      addFairy(x, -0.10, 4.10 - k * 0.34, 0.92);
    }
  }
  // Roof parapet outline strictly on solid 2nd-floor roof (x >= 6.2 — zero floating bulbs over open roof pergola!)
  addCatenary([6.2, -0.05, 7.36], [19.6, -0.05, 7.36], 24, 0.05, 1.05);
  addCatenary([0.1, -1.64, 3.54], [5.35, -1.64, 3.54], 16, 0.08, 1.05);
  for (let x = 0.25; x <= 5.20; x += 0.58) {
    const dropV = 0.80 + (Math.sin(x * 1.9) * 0.5 + 0.5) * 0.45;
    const nB = Math.round(dropV / 0.26);
    for (let k = 1; k <= nB; k++) addFairy(x, -1.64, 3.50 - k * 0.26, 0.85);
  }
  // B. bridge-north-island Catenary Festive String Lights
  if (brNorth) {
    const [bx0, by0] = brNorth.start, [bx1, by1] = brNorth.end;
    const dx = bx1 - bx0, dy = by1 - by0, span = Math.hypot(dx, dy) || 1;
    const nx = -dy / span, ny = dx / span;
    const hw = (brNorth.width || 3.4) * 0.5 - 0.08;
    const posts = [0.0, 0.28, 0.72, 1.0];
    for (let p = 0; p < posts.length - 1; p++) {
      const tA = posts[p], tB = posts[p + 1];
      const zA = (brNorth.baseZ ?? -0.58) + Math.sin(tA * Math.PI) * (brNorth.archRise ?? 2.35) + (p === 0 ? 1.55 : 2.35);
      const zB = (brNorth.baseZ ?? -0.58) + Math.sin(tB * Math.PI) * (brNorth.archRise ?? 2.35) + (p + 1 === 3 ? 1.55 : 2.35);
      for (const side of [-1, 1]) {
        addCatenary(
          [bx0 + dx * tA + nx * side * hw, by0 + dy * tA + ny * side * hw, zA],
          [bx0 + dx * tB + nx * side * hw, by0 + dy * tB + ny * side * hw, zB],
          14, 0.42, 1.05,
        );
      }
    }
  }
  // C. Rajpath Setu Arch Rim & Balustrade Warm-Gold Fairy Outline!
  for (let i = 0; i < rpSamples.length - 1; i++) {
    const a = rpSamples[i], b = rpSamples[i + 1];
    for (const side of [-1, 1]) {
      const off = side * 1.72;
      addFairy(a.x + a.nx * off, a.y + a.ny * off, a.z - 0.04, 1.05);
      if (i % 2 === 0) {
        addFairy((a.x + b.x) * 0.5 + a.nx * off, (a.y + b.y) * 0.5 + a.ny * off, (a.z + b.z) * 0.5 - 0.14, 0.95);
      }
    }
  }
  // D. RAJ NIWAS Architectural Heritage Warm-Amber Facade Outline Illumination!
  if (tajF) {
    // South & Courtyard cornices + 3rd-storey crown + Bangladar curved roofline + Chhatri eaves!
    addCatenary(tajF.pt(-13.8, -8.85, tajRoofW - 0.12), tajF.pt(13.8, -8.85, tajRoofW - 0.12), 42, 0.04, 1.18);
    addCatenary(tajF.pt(-13.8, -4.65, tajRoofW - 0.12), tajF.pt(13.8, -4.65, tajRoofW - 0.12), 38, 0.04, 1.12);
    addCatenary(tajF.pt(-13.8, -8.85, tajDeckW + 3.45), tajF.pt(13.8, -8.85, tajDeckW + 3.45), 36, 0.04, 1.12);
    addCatenary(tajF.pt(-5.7, -8.68, tajRoofW + 3.00), tajF.pt(5.7, -8.68, tajRoofW + 3.00), 20, 0.04, 1.22);
    addCatenary(tajF.pt(-5.7, -4.82, tajRoofW + 3.00), tajF.pt(5.7, -4.82, tajRoofW + 3.00), 20, 0.04, 1.16);
    addCatenary(tajF.pt(-13.8, 8.78, tajDeckW + 5.60), tajF.pt(2.3, 8.78, tajDeckW + 5.60), 26, 0.04, 1.15);
    addCatenary(tajF.pt(-13.8, 5.92, tajDeckW + 5.60), tajF.pt(2.3, 5.92, tajDeckW + 5.60), 24, 0.04, 1.12);
    // Bangladar curved east & west cornice lines + East Torana Gate outline
    addCatenary(tajF.pt(-7.35, -5.2, tajDeckW + 3.88), tajF.pt(-7.35, 5.2, tajDeckW + 3.88), 20, -0.35, 1.12);
    addCatenary(tajF.pt(-12.65, -5.2, tajDeckW + 3.88), tajF.pt(-12.65, 5.2, tajDeckW + 3.88), 20, -0.35, 1.12);
    addCatenary(tajF.pt(13.65, -2.85, tajDeckW + 4.42), tajF.pt(13.65, 2.85, tajDeckW + 4.42), 14, 0.04, 1.18);
    // Cascading short jhalaar drops along South Courtyard facade!
    for (let u = -12.4; u <= 12.4; u += 1.55) {
      const p = tajF.pt(u, -4.70, tajRoofW - 0.16);
      for (let k = 1; k <= 4; k++) addFairy(p[0], p[1], p[2] - k * 0.34, 0.90);
    }
    // Warm ring around all 11 Chhatri eaves (6 core + 5 expanded Charbagh & Verandah Chhatris)!
    for (const [cu, cv, cz, cr, ch] of [
      [-12.2, -7.2, tajRoofW, 1.85, 2.2], [12.2, -7.2, tajRoofW, 1.85, 2.2],
      [-12.2, 7.35, tajDeckW + 5.75, 1.72, 2.1], [12.4, 7.35, tajDeckW, 1.78, 2.6],
      [-4.1, -6.7, tajRoofW + 3.14, 1.18, 1.55], [4.1, -6.7, tajRoofW + 3.14, 1.18, 1.55],
      [-34.2, -14.2, tajDeckW, 1.95, 2.85], [-34.2, 14.2, tajDeckW, 1.95, 2.85],
      [-34.4, 0.0, tajDeckW, 2.05, 3.05], [14.3, -14.3, tajDeckW, 1.65, 2.55], [14.3, 14.3, tajDeckW, 1.65, 2.55],
    ]) {
      const cp = tajF.pt(cu, cv, cz + 0.34 + ch);
      for (let k = 0; k < 12; k++) {
        const ka = (k / 12) * Math.PI * 2;
        addFairy(cp[0] + Math.cos(ka) * cr * 1.28, cp[1] + Math.sin(ka) * cr * 1.28, cp[2] - 0.12, 1.05);
      }
    }
    // Expanded West Sheesh Mahal Roofline & South/North Torana Archway Golden Outlines!
    addCatenary(tajF.pt(-17.95, -12.1, tajRoofW - 0.10), tajF.pt(-17.95, 12.1, tajRoofW - 0.10), 34, 0.04, 1.14);
    addCatenary(tajF.pt(-11.4, -14.95, tajDeckW + 3.95), tajF.pt(-6.5, -14.95, tajDeckW + 3.95), 14, 0.04, 1.16);
    addCatenary(tajF.pt(1.5, 15.60, tajDeckW + 3.76), tajF.pt(6.5, 15.60, tajDeckW + 3.76), 14, 0.04, 1.16);
  }
  // E. SURYA MAHAL 3-storey heritage facade, West Courtyard, Jal-Mandapa & corner Chhatris warm-gold outline!
  if (lp) {
    const z0 = lp.z ?? -0.58;
    const lf = new Frame2D(lp.center[0], lp.center[1], z0, (lp.yaw || 0) - Math.PI * 0.5);
    for (const wzL of [3.70, 6.90, 9.90]) {
      addCatenary(lf.pt(-15.3, 3.42, wzL), lf.pt(15.3, 3.42, wzL), 34, 0.04, 1.18, 0);
      addCatenary(lf.pt(-15.3, -7.25, wzL), lf.pt(15.3, -7.25, wzL), 34, 0.04, 1.16, 0);
    }
    addCatenary(lf.pt(-5.6, 3.72, 11.42), lf.pt(5.6, 3.72, 11.42), 16, 0.04, 1.22, 0);
    // Cascading West Courtyard jhalaar curtains overlooking the Jharna & Lotus-Makara fountain
    for (let dy = -13.0; dy <= 13.0; dy += 2.0) {
      for (let k = 1; k <= 5; k++) addFairy(lp.center[0] - 7.15, lp.center[1] + dy, z0 + 7.25 - k * 0.38, 0.92, 0);
    }
    // Jal-Mandapa floating pavilion dome eave ring
    for (let k = 0; k < 20; k++) {
      const ka = (k / 20) * Math.PI * 2;
      addFairy(104.5 + Math.cos(ka) * 4.45, -1.5 + Math.sin(ka) * 4.45, z0 + 3.55, 1.12, 0);
    }
    // Corner Chhatri eave rings on Surya Mahal rooftop
    for (const [cxC, cyC] of [[144.2, 13.0], [156.2, 13.0], [144.2, 39.0], [156.2, 39.0]]) {
      for (let k = 0; k < 12; k++) {
        const ka = (k / 12) * Math.PI * 2;
        addFairy(cxC + Math.cos(ka) * 1.95, cyC + Math.sin(ka) * 1.95, z0 + 10.05, 1.06, 0);
      }
    }
  }
  // F. Curated Neighboring Bungalows, All Bridges & Piazzas — Full-City "Sone Ki Chidiya" Illumination (scope = 1!)
  for (const v of spec.villas || []) {
    const vz = sampler.landHeight(v.center[0], v.center[1]);
    const vf = new Frame2D(v.center[0], v.center[1], vz, v.yaw || 0);
    const hw = (v.size?.[0] || 15) * 0.5;
    const hd = (v.size?.[1] || 12) * 0.5;
    const isCris = v.id === 'v-pebble-cove';
    const scEntry = v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    const cb = (scEntry && Array.isArray(scEntry.coreBounds) && scEntry.coreBounds.length === 4) ? scEntry.coreBounds : null;
    const cu0 = cb ? cb[0] - 0.14 : -hw;
    const cv0 = cb ? cb[1] - 0.14 : -hd;
    const cu1 = cb ? cb[2] + 0.14 : hw;
    const cv1 = cb ? cb[3] + 0.14 : hd;
    const zEave = isCris ? 4.02 : (scEntry ? 4.22 : 3.62);
    // Full 4-sided warm champagne-gold fascia outlines anchored strictly to each house's real facade walls (coreBounds)!
    addCatenary(vf.pt(cu0, cv0 - 0.10, zEave), vf.pt(cu1, cv0 - 0.10, zEave), 20, 0.08, 1.08, 1);
    addCatenary(vf.pt(cu0, cv1 + 0.10, zEave), vf.pt(cu1, cv1 + 0.10, zEave), 18, 0.08, 1.05, 1);
    addCatenary(vf.pt(cu0 - 0.10, cv0, zEave), vf.pt(cu0 - 0.10, cv1, zEave), 16, 0.08, 1.04, 1);
    addCatenary(vf.pt(cu1 + 0.10, cv0, zEave), vf.pt(cu1 + 0.10, cv1, zEave), 16, 0.08, 1.04, 1);
    if (isCris) {
      // Strictly along Villa Cristallo's real upper pergola beam (-hw+0.4..-0.4, z=7.02) — zero floating east corner bulbs!
      addCatenary(vf.pt(-hw + 0.4, -hd + 0.52, 7.00), vf.pt(-0.4, -hd + 0.52, 7.00), 12, 0.05, 1.08, 1);
    } else if (v.showcaseId === 'coastal-mediterranean-villa' || v.showcaseId === 'grand-40x60-duplex') {
      const zTop = v.showcaseId === 'coastal-mediterranean-villa' ? 8.38 : 8.18;
      const uMid = (cu0 + cu1) * 0.5;
      addCatenary(vf.pt(cu0 + 0.15, cv0 + 0.08, zTop), vf.pt(uMid - 0.15, cv0 + 0.08, zTop), 12, 0.06, 1.08, 1);
    } else {
      const zTop = scEntry ? 7.05 : 6.72;
      addCatenary(vf.pt(cu0 + 0.4, cv0 + 0.35, zTop), vf.pt(cu1 - 0.4, cv0 + 0.35, zTop), 16, 0.08, 1.10, 1);
    }
    for (let u = cu0 + 0.7; u <= cu1 - 0.7; u += 1.2) {
      const fp = vf.pt(u, cv0 - 0.12, zEave - 0.06);
      const dropN = 3 + Math.round((Math.sin(u * 1.6) * 0.5 + 0.5) * 2);
      for (let k = 1; k <= dropN; k++) addFairy(fp[0], fp[1], fp[2] - k * 0.34, 0.90, 1);
    }
    // Grounded warm fairy-light trim along solid front compound wall coping (skipping open gates!)
    if (v.ownBoundary && scEntry?.boundary?.bounds) {
      const bb = scEntry.boundary.bounds;
      const gates = scEntry.boundary.gateOpenings || [];
      const bndV = gates.length ? gates[0][2] : (bb[1] + 0.08);
      const bndZ = v.showcaseId === 'villa-aurelia' ? 1.84 : (v.showcaseId === 'bungalow-part-2' ? 1.62 : 1.82);
      for (let u = bb[0] + 0.4; u <= bb[2] - 0.4; u += 0.95) {
        if (gates.some((g) => u >= g[0] - 0.20 && u <= g[1] + 0.20)) continue;
        const bp = vf.pt(u, bndV, bndZ);
        addFairy(bp[0], bp[1], bp[2], 0.86, 1);
      }
    }
  }
  // Grand festive string-light canopies over remaining bridges & Bellagio/Verona Piazzas (scope = 1!)
  for (const br of spec.bridges || []) {
    if (br.id === 'bridge-north-island' || br.style === 'canal_flush') continue;
    const [bx0, by0] = br.start, [bx1, by1] = br.end;
    const dx = bx1 - bx0, dy = by1 - by0, span = Math.hypot(dx, dy) || 1;
    const nx = -dy / span, ny = dx / span;
    const hw = (br.width || 3.2) * 0.5 - 0.06;
    const zB = br.baseZ ?? sampler.landHeight(bx0, by0);
    const rise = br.archRise ?? 1.5;
    for (const side of [-1, 1]) {
      const p0 = [bx0 + nx * side * hw, by0 + ny * side * hw, zB + 1.45];
      const pm = [(bx0 + bx1) * 0.5 + nx * side * hw, (by0 + by1) * 0.5 + ny * side * hw, zB + rise + 2.15];
      const p1 = [bx1 + nx * side * hw, by1 + ny * side * hw, zB + 1.45];
      addCatenary(p0, pm, 14, 0.35, 1.05, 1);
      addCatenary(pm, p1, 14, 0.35, 1.05, 1);
    }
  }
  for (const pz of spec.piazzas || []) {
    const [cx, cy] = pz.center;
    const r = (pz.radius || 7.2) - 0.2;
    const zP = sampler.landHeight(cx, cy) + 3.65;
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2;
      const a1 = ((k + 3) / 6) * Math.PI * 2;
      addCatenary([cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, zP], [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, zP], 14, 0.55, 1.04, 1);
    }
  }
  // Grand Promenade overhead twilight string-light swags along north lakefront (scope = 1!)
  if (prom?.points) {
    const pSmps = samplePolyline(prom.points, 12.0);
    for (let i = 0; i < pSmps.length - 1; i++) {
      const a = pSmps[i], b = pSmps[i + 1];
      if (a.x < -98 || b.x > 98) continue;
      if (Math.hypot(b.x - a.x, b.y - a.y) > 15.0) continue;
      const zA = sampler.landHeight(a.x, a.y) + 3.25;
      const zB = sampler.landHeight(b.x, b.y) + 3.25;
      addCatenary([a.x + a.nx * 2.45, a.y + a.ny * 2.45, zA], [b.x + b.nx * 2.45, b.y + b.ny * 2.45, zB], 10, 0.42, 1.02, 1);
    }
  }

  const nFairyPalace = fairyPtsCore.length;
  const fairyPts = [...fairyPtsCore, ...fairyPtsCity];

  const fairyGeo = new THREE.PlaneGeometry(0.185, 0.185);
  const nFairy = Math.max(1, fairyPts.length);
  const fairyPhases = new Float32Array(nFairy);
  for (let i = 0; i < nFairy; i++) fairyPhases[i] = rnd();
  fairyGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(fairyPhases, 1));
  geometries.push(fairyGeo);
  const fairyMat = new THREE.ShaderMaterial({
    vertexShader: FAIRY_VERT,
    fragmentShader: FAIRY_FRAG,
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 1.0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  materials.push(fairyMat);
  const fairyInst = new THREE.InstancedMesh(fairyGeo, fairyMat, nFairy);
  fairyInst.name = 'vlc-diwali-fairy-lights';
  fairyInst.frustumCulled = false;
  fairyInst.renderOrder = 4;
  fairyInst.userData.skipPlanarRefl = false; // Shimmers across Lago Sereno!
  for (let i = 0; i < fairyPts.length; i++) {
    const [fx, fy, fz, fs] = fairyPts[i];
    _q4.identity();
    _m4.compose(s2t(fx, fy, fz), _q4, _sc.set(fs, fs, fs));
    fairyInst.setMatrixAt(i, _m4);
  }
  fairyInst.instanceMatrix.needsUpdate = true;
  group.add(fairyInst);

  // =========================================================================
  // 4. MARIGOLD & MANGO-LEAF CEREMONIAL TORANS (Draw Call #4!)
  // =========================================================================
  const toranB = makeBucket();
  const cMarigoldOrg = calibratedRgb('#d66814', 1.0, 0.16, 0.36);
  const cMarigoldYel = calibratedRgb('#dfa422', 1.0, 0.28, 0.54);
  const cMarigoldDeep = calibratedRgb('#b84a10', 1.0, 0.11, 0.26);
  const cMangoLeaf = calibratedRgb('#2c5c2a', 1.0, 0.055, 0.16);
  const addToranSwag = (pA, pB, segs = 14, sag = 0.24, radius = 0.058) => {
    const r = radius * 0.72;
    const dx = pB[0] - pA[0], dy = pB[1] - pA[1];
    const span = Math.hypot(dx, dy) || 1;
    const nx = -dy / span, ny = dx / span;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const drop = Math.sin(t * Math.PI) * sag;
      const x = pA[0] + dx * t;
      const y = pA[1] + dy * t;
      const z = pA[2] + (pB[2] - pA[2]) * t - drop;
      const col = i % 3 === 0 ? cMarigoldOrg : i % 3 === 1 ? cMarigoldYel : cMarigoldDeep;
      // Ruffled twin-lobe marigold blossom cluster (eliminates smooth plastic sphere look!)
      addSphere(toranB, x, y, z, r * 1.02, r * 0.88, r * 0.86, 6, 4, col);
      addSphere(toranB, x + nx * r * 0.24, y + ny * r * 0.24, z - r * 0.18, r * 0.76, r * 0.72, r * 0.70, 6, 4, i % 2 ? cMarigoldYel : cMarigoldOrg);
      // Tapered pointed emerald mango-leaf hanging pendants
      if (i > 0 && i < segs && i % 2 === 1) {
        const lx = x, ly = y, lz = z - r * 0.8;
        const leafW = r * 0.52, leafL = r * 2.55;
        const pTop = [lx, ly, lz];
        const pL = [lx + (dx / span) * leafW, ly + (dy / span) * leafW, lz - leafL * 0.42];
        const pR = [lx - (dx / span) * leafW, ly - (dy / span) * leafW, lz - leafL * 0.42];
        const pBot = [lx, ly, lz - leafL];
        pushQuad(toranB, pTop, pL, pBot, pR, [nx, ny, 0.12], [0.5, 1], [0, 0.55], [0.5, 0], [1, 0.55], cMangoLeaf);
        pushQuad(toranB, pTop, pR, pBot, pL, [-nx, -ny, 0.12], [0.5, 1], [1, 0.55], [0.5, 0], [0, 0.55], cMangoLeaf);
      }
    }
    // End vertical marigold mala drapes framing both jambs
    for (const pEnd of [pA, pB]) {
      for (let k = 1; k <= 5; k++) {
        const mc = k % 3 === 0 ? cMarigoldDeep : k % 2 ? cMarigoldOrg : cMarigoldYel;
        addSphere(toranB, pEnd[0], pEnd[1], pEnd[2] - k * 0.125, r * 0.86, r * 0.80, r * 0.78, 6, 4, mc);
      }
    }
  };
  // Villa Aurelia veranda beam & entry door torans
  addToranSwag([0.25, -1.32, 3.24], [5.05, -1.32, 3.24], 20, 0.28, 0.072);
  addToranSwag([5.02, 1.52, 2.24], [5.02, 3.12, 2.24], 10, 0.16, 0.062);
  // Raj Niwas East, South & North Torana Gates, Bangladar Pavilion, Darbar Hall 3 Entry Portals & Mandir Toran!
  if (tajF) {
    addToranSwag(tajF.pt(13.65, -2.18, tajDeckW + 3.05), tajF.pt(13.65, 2.18, tajDeckW + 3.05), 20, 0.32, 0.078);
    addToranSwag(tajF.pt(-11.2, -14.8, tajDeckW + 3.22), tajF.pt(-6.6, -14.8, tajDeckW + 3.22), 18, 0.30, 0.074);
    addToranSwag(tajF.pt(1.6, 15.4, tajDeckW + 3.10), tajF.pt(6.4, 15.4, tajDeckW + 3.10), 18, 0.30, 0.074);
    for (const [o0, o1] of [[-10.6, -8.2], [-5.0, -2.2], [1.0, 3.8], [5.9, 7.5]]) {
      addToranSwag(tajF.pt(o0, -4.92, tajDeckW + 2.66), tajF.pt(o1, -4.92, tajDeckW + 2.66), 14, 0.20, 0.064);
    }
    for (const [b0, b1] of [[-4.3, -1.8], [-1.3, 1.3], [1.8, 4.3]]) {
      addToranSwag(tajF.pt(-7.95, b0, tajDeckW + 2.74), tajF.pt(-7.95, b1, tajDeckW + 2.74), 12, 0.20, 0.064);
    }
    addToranSwag(tajF.pt(-2.2, 6.02, tajDeckW + 2.58), tajF.pt(0.6, 6.02, tajDeckW + 2.58), 12, 0.18, 0.062);
    addToranSwag(tajF.pt(-1.42, 7.56, tajDeckW + 2.02), tajF.pt(-0.18, 7.56, tajDeckW + 2.02), 8, 0.12, 0.050);
  }
  // Surya Mahal central entrance toran
  if (lp) {
    const z0 = lp.z ?? -0.58;
    const lf = new Frame2D(lp.center[0], lp.center[1], z0, (lp.yaw || 0) - Math.PI * 0.5);
    addToranSwag(lf.pt(-4.1, 3.36, 3.15), lf.pt(4.1, 3.36, 3.15), 20, 0.36, 0.095);
  }
  // Connected neighboring villas doorway torans (strictly anchored to real porch beams — zero mid-air floating over yards!)
  for (const v of (spec.villas || []).slice(0, 12)) {
    const vz = sampler.landHeight(v.center[0], v.center[1]);
    const vf = new Frame2D(v.center[0], v.center[1], vz, v.yaw || 0);
    const hwV = (v.size?.[0] || 15) * 0.5;
    const hd = (v.size?.[1] || 11) * 0.5;
    const scEntry = v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    if (v.id === 'v-pebble-cove') {
      // Flagship Villa Cristallo: lush marigold swags attached flush along the real front colonnade (-hd + 0.36, z = 3.74)!
      for (const [u0, u1] of [[-hwV + 0.6, -3.5], [-3.3, 3.3], [3.5, hwV - 0.6]]) {
        addToranSwag(vf.pt(u0, -hd + 0.36, 3.74), vf.pt(u1, -hd + 0.36, 3.74), 16, 0.28, 0.072);
      }
    } else if (v.showcaseId === 'coastal-mediterranean-villa') {
      const eu = scEntry?.entryU ?? 3.06;
      const tv = Array.isArray(scEntry?.coreBounds) ? (scEntry.coreBounds[1] - 2.26) : -10.73;
      addToranSwag(vf.pt(eu - 1.55, tv, 3.36), vf.pt(eu + 1.55, tv, 3.36), 12, 0.22, 0.066);
    } else if (v.showcaseId === 'grand-40x60-duplex') {
      const eu = scEntry?.entryU ?? -0.97;
      const tv = Array.isArray(scEntry?.coreBounds) ? (scEntry.coreBounds[1] - 1.72) : -7.18;
      addToranSwag(vf.pt(eu - 1.35, tv, 3.32), vf.pt(eu + 1.35, tv, 3.32), 10, 0.20, 0.064);
    } else if (v.showcaseId === 'bungalow-part-2') {
      const eu = scEntry?.entryU ?? -6.83;
      addToranSwag(vf.pt(eu - 1.85, -10.92, 3.45), vf.pt(eu + 1.85, -10.92, 3.45), 14, 0.24, 0.068);
    } else if (v.showcaseId === 'villa-aurelia') {
      const cb = scEntry?.coreBounds || [-5.48, -6.38, 5.18, 7.02];
      addToranSwag(vf.pt(1.2, cb[1] - 0.10, 3.45), vf.pt(4.6, cb[1] - 0.10, 3.45), 12, 0.22, 0.064);
    } else {
      addToranSwag(vf.pt(-1.35, -hd - 0.14, 2.42), vf.pt(1.35, -hd - 0.14, 2.42), 9, 0.20, 0.068);
    }
  }
  // Sculpted Hammered Antique Brass Urli Floating-Flower Water Bowls (with floating rose & marigold petals!)
  const cBrassUrli = calibratedRgb('#c89232', 1.0, 0.24, 0.48);
  const cBrassRim  = calibratedRgb('#dfb24c', 1.0, 0.34, 0.62);
  const cUrliWater = calibratedRgb('#1a3a42', 1.0, 0.036, 0.085);
  const cRosePetal = calibratedRgb('#c42848', 1.0, 0.10, 0.26);
  for (const u of urliDefs) {
    // Sculpted lotus-flared hammered brass Urli vessel on decorative tripod foot
    addCyl(toranB, u.x, u.y, u.z, u.z + 0.06, u.r * 0.56, u.r * 0.64, 14, cBrassUrli);
    addCyl(toranB, u.x, u.y, u.z + 0.06, u.z + 0.22, u.r * 0.64, u.r * 1.02, 16, cBrassUrli);
    addCyl(toranB, u.x, u.y, u.z + 0.22, u.z + 0.26, u.r * 1.08, u.r * 1.04, 16, cBrassRim);
    // Dark glistening floating-flower water basin
    addCyl(toranB, u.x, u.y, u.z + 0.20, u.z + 0.242, u.r * 0.92, u.r * 0.92, 14, cUrliWater);
    // Floating marigold & rose blossom petals arranged around the floating diyas!
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.25;
      const pr = u.r * (0.64 + (k % 2) * 0.14);
      const pc = k % 3 === 0 ? cRosePetal : k % 2 ? cMarigoldOrg : cMarigoldYel;
      addSphere(toranB, u.x + Math.cos(a) * pr, u.y + Math.sin(a) * pr, u.z + 0.255, 0.045, 0.040, 0.022, 6, 4, pc);
    }
  }

  // Sculpted brass-foil Anar spark-fountain cones & Chakri discs on 11 SAFE-DISTANCE celebratory plazas!
  const cBrassFoil = calibratedRgb('#d6a844', 1.0, 0.32, 0.60);
  const cCrimsonFoil = calibratedRgb('#a62828', 1.0, 0.09, 0.24);
  for (const cp of crackerPlazas) {
    if (cp.anar) {
      addCyl(toranB, cp.x, cp.y, cp.z, cp.z + 0.19, 0.072, 0.018, 10, cBrassFoil);
      addCyl(toranB, cp.x, cp.y, cp.z + 0.02, cp.z + 0.08, 0.068, 0.052, 10, cCrimsonFoil);
    }
    if (cp.chakri) {
      addCyl(toranB, cp.x + 1.45, cp.y - 0.45, cp.z, cp.z + 0.028, 0.095, 0.095, 12, cBrassFoil);
      addCyl(toranB, cp.x + 1.45, cp.y - 0.45, cp.z + 0.028, cp.z + 0.040, 0.036, 0.036, 8, cCrimsonFoil);
    }
  }
  const toranGeo = buildBucketGeo(toranB);
  geometries.push(toranGeo);
  const toranMat = new THREE.MeshStandardMaterial({
    color: 0xe6e0d8, vertexColors: true, roughness: 0.72, metalness: 0.08, envMapIntensity: 0.90,
  });
  materials.push(toranMat);
  const toranMesh = new THREE.Mesh(toranGeo, toranMat);
  toranMesh.name = 'vlc-diwali-torans';
  toranMesh.castShadow = false;
  toranMesh.receiveShadow = true;
  toranMesh.userData.skipPlanarRefl = true;
  group.add(toranMesh);

  // =========================================================================
  // 4b. HANGING RAJASTHANI AKASH-KANDIL STAR PAPER LANTERNS (Draw Call #10 — NEVER in hands!)
  // =========================================================================
  const kandilPtsCore = [];
  const kandilPtsCity = [];
  const addKandil = (x, y, z, s = 1.0, scope = 0, tintIdx = 0) => {
    (scope > 0 ? kandilPtsCity : kandilPtsCore).push({ x, y, z, s, tintIdx });
  };
  // Villa Aurelia veranda soffit (strictly under solid veranda beam — zero mid-air floating walkway blockers!)
  addKandil(0.95, -1.35, 3.24, 0.96, 0, 0);
  addKandil(2.63, -1.35, 3.24, 1.04, 0, 1);
  addKandil(4.32, -1.35, 3.24, 0.96, 0, 2);
  // Raj Niwas East/South/North Torana Arches, Bangladar & West Charbagh Chhatris!
  if (tajF) {
    addKandil(...tajF.pt(13.65, 0.0, tajDeckW + 3.45), 1.18, 0, 0);
    addKandil(...tajF.pt(-8.9, -14.8, tajDeckW + 3.55), 1.12, 0, 1);
    addKandil(...tajF.pt(4.0, 15.4, tajDeckW + 3.45), 1.12, 0, 2);
    addKandil(...tajF.pt(-9.8, -2.8, tajDeckW + 3.15), 1.02, 0, 3);
    addKandil(...tajF.pt(-9.8,  2.8, tajDeckW + 3.15), 1.02, 0, 0);
    addKandil(...tajF.pt(-34.2, -14.2, tajDeckW + 2.85), 1.10, 0, 1);
    addKandil(...tajF.pt(-34.2,  14.2, tajDeckW + 2.85), 1.10, 0, 2);
    addKandil(...tajF.pt(-34.4,   0.0, tajDeckW + 3.05), 1.16, 0, 0);
  }
  // Surya Mahal central entrance arch & Jal-Mandapa pavilion
  if (lp) {
    const z0 = lp.z ?? -0.58;
    const lf = new Frame2D(lp.center[0], lp.center[1], z0, (lp.yaw || 0) - Math.PI * 0.5);
    addKandil(...lf.pt(-2.8, 3.32, 3.50), 1.15, 0, 0);
    addKandil(...lf.pt( 0.0, 3.32, 3.55), 1.22, 0, 1);
    addKandil(...lf.pt( 2.8, 3.32, 3.50), 1.15, 0, 2);
    addKandil(104.5, -1.5, z0 + 3.35, 1.18, 0, 3);
  }
  // Isola Belvedere central dome lantern
  addKandil(10.0, -70.0, sampler.landHeight(10.0, -70.0) + 3.45, 1.14, 0, 1);
  // Flagship Villa Cristallo L-verandah bays & curated city villas (strictly hung under solid porch/veranda ceilings!)
  for (const v of spec.villas || []) {
    const vz = sampler.landHeight(v.center[0], v.center[1]);
    const vf = new Frame2D(v.center[0], v.center[1], vz, v.yaw || 0);
    const hd = (v.size?.[1] || 12) * 0.5;
    const scEntry = v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    if (v.id === 'v-pebble-cove') {
      // Hung strictly beneath the solid coffered teak verandah ceiling beam (-hd + 0.55, z = 3.85)!
      for (const [ui, uu] of [-6.5, 0.0, 6.5].entries()) {
        addKandil(...vf.pt(uu, -hd + 0.55, 3.85), 1.05, 1, ui % 4);
      }
    } else if (v.showcaseId === 'coastal-mediterranean-villa') {
      const kv = Array.isArray(scEntry?.coreBounds) ? (scEntry.coreBounds[1] - 1.18) : -9.65;
      addKandil(...vf.pt(scEntry?.entryU ?? 3.06, kv, 3.35), 0.94, 1, Math.floor(rnd() * 4));
    } else if (v.showcaseId === 'grand-40x60-duplex') {
      const kv = Array.isArray(scEntry?.coreBounds) ? (scEntry.coreBounds[1] - 0.90) : -6.36;
      addKandil(...vf.pt(scEntry?.entryU ?? -0.97, kv, 3.28), 0.92, 1, Math.floor(rnd() * 4));
    } else if (v.showcaseId === 'bungalow-part-2') {
      addKandil(...vf.pt(scEntry?.entryU ?? -6.83, -10.20, 3.45), 0.96, 1, Math.floor(rnd() * 4));
    } else if (v.showcaseId === 'villa-aurelia') {
      const cb = scEntry?.coreBounds || [-5.48, -6.38, 5.18, 7.02];
      addKandil(...vf.pt(2.8, cb[1] + 0.65, 3.45), 0.94, 1, Math.floor(rnd() * 4));
    } else {
      addKandil(...vf.pt(0.0, -hd - 0.55, 2.95), 0.94, 1, Math.floor(rnd() * 4));
    }
  }
  const nKandilsPalace = kandilPtsCore.length;
  const kandilPts = [...kandilPtsCore, ...kandilPtsCity];
  const nKandils = Math.max(1, kandilPts.length);
  const kandilGeo = makeKandilGeo();
  const kPhases = new Float32Array(nKandils);
  const kTints = new Float32Array(nKandils * 3);
  // Warm 2400K antique amber / honey-gold / champagne-saffron heritage glass tones (zero flat pastel pink!)
  const kPalette = [
    [1.22, 0.68, 0.20], // Warm Honey Amber
    [1.26, 0.78, 0.28], // Champagne Gold
    [1.16, 0.52, 0.14], // Deep Saffron Glow
    [1.24, 0.72, 0.24], // Antique Brass Amber
  ];
  for (let i = 0; i < kandilPts.length; i++) {
    kPhases[i] = rnd();
    const t = kPalette[kandilPts[i].tintIdx % kPalette.length];
    kTints[i * 3] = t[0]; kTints[i * 3 + 1] = t[1]; kTints[i * 3 + 2] = t[2];
  }
  kandilGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(kPhases, 1));
  kandilGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(kTints, 3));
  geometries.push(kandilGeo);
  const kandilMat = new THREE.ShaderMaterial({
    vertexShader: KANDIL_VERT,
    fragmentShader: KANDIL_FRAG,
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 1.0 } },
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
  });
  materials.push(kandilMat);
  const kandilInst = new THREE.InstancedMesh(kandilGeo, kandilMat, nKandils);
  kandilInst.name = 'vlc-diwali-kandils';
  kandilInst.frustumCulled = false;
  kandilInst.userData.skipPlanarRefl = false;
  for (let i = 0; i < kandilPts.length; i++) {
    const k = kandilPts[i];
    _q4.setFromAxisAngle(_up, (i * 0.7) % (Math.PI * 2));
    _m4.compose(s2t(k.x, k.y, k.z), _q4, _sc.set(k.s, k.s, k.s));
    kandilInst.setMatrixAt(i, _m4);
  }
  kandilInst.instanceMatrix.needsUpdate = true;
  group.add(kandilInst);

  // =========================================================================
  // 5. CEREMONIAL LOTUS MANDALA RANGOLI DECALS (Draw Call #5!)
  // =========================================================================
  const rangoliB = makeBucket();
  const addRangoli = (cx, cy, cz, radius, yaw = 0) => {
    const rf = new Frame2D(cx, cy, cz, yaw);
    pushQuad(
      rangoliB,
      rf.pt(-radius, -radius, 0), rf.pt(radius, -radius, 0),
      rf.pt(radius, radius, 0), rf.pt(-radius, radius, 0),
      [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1],
    );
  };
  // Villa Aurelia veranda threshold & front pergola welcome court (flush ON TOP of -0.558 hex pavers!)
  addRangoli(2.63, -3.45, -0.542, 1.10, 0);
  addRangoli(2.63, -10.35, -0.542, 1.24, 0);
  // Raj Niwas East Arrival Forecourt, Courtyard Axis, South Torana & West Charbagh Rangolis!
  if (tajF) {
    addRangoli(...tajF.pt(15.4, 0.0, tajDeckW + 0.022), 1.25, taj?.yaw || 0);
    addRangoli(...tajF.pt(10.6, 0.0, tajDeckW + 0.022), 1.45, taj?.yaw || 0);
    addRangoli(...tajF.pt(-8.9, -13.2, tajDeckW + 0.022), 1.32, taj?.yaw || 0);
    addRangoli(...tajF.pt(-20.2, 0.0, tajDeckW + 0.022), 1.38, taj?.yaw || 0);
  }
  // Isola dei Fiori Belvedere & Bellagio Piazza ceremonial Rangolis
  addRangoli(10.0, -65.4, sampler.landHeight(10.0, -65.4) + 0.05, 1.18, 0);
  addRangoli(-35.4, -18.8, sampler.landHeight(-35.4, -18.8) + 0.07, 1.26, 0);
  // Surya Mahal sandstone courtyard arrival + curated neighbor villa welcome Rangolis
  if (lp) {
    addRangoli(lp.center[0] + 6.4, lp.center[1], (lp.z ?? -0.58) + 0.178, 1.48, 0);
    addRangoli(133.2, 26.0, (lp.z ?? -0.58) + 0.178, 1.38, 0);
  }
  for (const v of spec.villas || []) {
    const vz = sampler.landHeight(v.center[0], v.center[1]);
    const vf = new Frame2D(v.center[0], v.center[1], vz, v.yaw || 0);
    const hd = (v.size?.[1] || 12) * 0.5;
    const isCris = v.id === 'v-pebble-cove';
    const scEntry = v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    let rp;
    let rad = isCris ? 1.28 : 0.86;
    if (isCris) {
      rp = vf.pt(-1.2, -hd - 2.65, 0.052);
    } else if (v.ownBoundary && scEntry?.boundary?.gateOpenings?.length) {
      // Center welcome Rangoli cleanly on the main wide gate's flat entry apron (or flat inner limestone driveway court on sloped hillsides!)
      const gates = scEntry.boundary.gateOpenings;
      const bestG = gates.reduce((a, b) => ((b[1] - b[0]) > (a[1] - a[0]) ? b : a), gates[0]);
      const gMid = (bestG[0] + bestG[1]) * 0.5;
      rad = Math.min(0.88, Math.max(0.55, (bestG[1] - bestG[0]) * 0.34));
      rp = vf.pt(gMid, bestG[2] - 1.15, 0.048);
      if (Math.abs(sampler.landHeight(rp[0], rp[1]) - vz) > 0.12) {
        rad = Math.min(rad, 0.54);
        rp = vf.pt(gMid, bestG[2] + 0.56, 0.046);
      }
    } else if (scEntry) {
      const cb = scEntry.coreBounds || [-5, -6, 5, 6];
      rp = vf.pt(scEntry.entryU ?? 0, cb[1] - 2.55, 0.052);
    } else {
      rp = vf.pt(0, -hd - 1.45, 0.06);
    }
    if (!sampler.isWater(rp[0], rp[1], 0.6) && !isInPathCenter(rp[0], rp[1], 0.35)) {
      addRangoli(rp[0], rp[1], rp[2], rad, v.yaw || 0);
    }
  }
  const rangoliGeo = buildBucketGeo(rangoliB, { withColor: false });
  geometries.push(rangoliGeo);
  const rangoliTex = makeRangoliTex();
  const rangoliMat = new THREE.MeshStandardMaterial({
    map: rangoliTex || null,
    color: '#e8dec8',
    emissive: new THREE.Color('#4a240c'),
    emissiveMap: rangoliTex || null,
    emissiveIntensity: 0.25,
    transparent: true,
    alphaTest: 0.05,
    depthWrite: false,
    roughness: 0.82,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  materials.push(rangoliMat);
  const rangoliMesh = new THREE.Mesh(rangoliGeo, rangoliMat);
  rangoliMesh.name = 'vlc-diwali-rangoli';
  rangoliMesh.receiveShadow = true;
  rangoliMesh.renderOrder = 2;
  rangoliMesh.userData.skipPlanarRefl = true;
  group.add(rangoliMesh);

  // =========================================================================
  // 6. 72 RISING AKASH DEEP PAPER SKY LANTERNS (Draw Call #8 — reflected in Lago Sereno!)
  // =========================================================================
  const nLanternsPalace = 36;
  const nLanterns = 72;
  const lanternSeeds = [];
  for (let i = 0; i < nLanterns; i++) {
    lanternSeeds.push({
      bx: -135 + rnd() * 285,
      by: -155 + rnd() * 200,
      zOff: rnd() * 56,
      riseSpd: 0.44 + rnd() * 0.48,
      driftX: (rnd() - 0.5) * 0.42,
      driftY: (rnd() - 0.5) * 0.32,
      swayPh: rnd() * Math.PI * 2,
      scale: 0.84 + rnd() * 0.48,
      phase: rnd(),
    });
  }
  const lanternGeo = makeSkyLanternGeo();
  const lPhases = new Float32Array(nLanterns);
  for (let i = 0; i < nLanterns; i++) lPhases[i] = lanternSeeds[i].phase;
  lanternGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(lPhases, 1));
  geometries.push(lanternGeo);
  const lanternMat = new THREE.ShaderMaterial({
    vertexShader: LANTERN_VERT,
    fragmentShader: LANTERN_FRAG,
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 1.0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  materials.push(lanternMat);
  const skyLanternInst = new THREE.InstancedMesh(lanternGeo, lanternMat, nLanterns);
  skyLanternInst.name = 'vlc-diwali-sky-lanterns';
  skyLanternInst.frustumCulled = false;
  skyLanternInst.userData.skipPlanarRefl = false; // Reflected in Lago Sereno!
  group.add(skyLanternInst);

  // =========================================================================
  // 7. 4-ARCHETYPE BALLISTIC MULTI-SHELL AERIAL FIREWORKS (Draw Call #9!)
  //    Archetypes: 0 = Golden Willow, 1 = Brocade Crown, 2 = Double-Ring Peony, 3 = Kamuro Crackle
  //    Each shell includes ascending mortar rocket streak -> spherical/ring ballistic bloom with drag,
  //    gravity droop & physical burn-temperature cooling (white-hot core -> gold/crimson -> ember)!
  // =========================================================================
  const burstDefs = [
    // Southern alpine ridge framing Raj Niwas & Lago Sereno (scope 0 + 1) — AgX-calibrated vivid gold, crimson & brocade!
    { cx: -88,  cy: -206, cz: 46, period: 6.2, offset: 0.0, arch: 0, scope: 0, colA: [1.65, 1.08, 0.24], colB: [1.55, 0.52, 0.06] },
    { cx: -46,  cy: -214, cz: 54, period: 6.6, offset: 1.8, arch: 1, scope: 0, colA: [1.75, 1.22, 0.34], colB: [1.60, 0.64, 0.10] },
    { cx: 8,    cy: -210, cz: 48, period: 6.4, offset: 3.1, arch: 2, scope: 0, colA: [1.75, 0.32, 0.18], colB: [1.68, 1.05, 0.22] },
    { cx: -64,  cy: -222, cz: 60, period: 7.0, offset: 4.9, arch: 3, scope: 0, colA: [1.80, 1.28, 0.42], colB: [1.58, 0.68, 0.10] },
    { cx: 58,   cy: -202, cz: 46, period: 6.8, offset: 2.3, arch: 0, scope: 0, colA: [1.68, 1.06, 0.22], colB: [1.52, 0.46, 0.08] },
    // Eastern sky crowning Surya Mahal & Private Mahal Lake
    { cx: 185,  cy: -45,  cz: 48, period: 6.5, offset: 0.9, arch: 1, scope: 0, colA: [1.72, 1.16, 0.28], colB: [1.55, 0.50, 0.08] },
    { cx: 162,  cy: 78,   cz: 54, period: 7.1, offset: 3.4, arch: 2, scope: 0, colA: [1.72, 0.36, 0.20], colB: [1.68, 1.08, 0.24] },
    // Northern & Western alpine ridge framing Hero Villa Aurelia & all 7 curated estates (scope = 1 Grand Diwali!)
    { cx: -28,  cy: 192,  cz: 48, period: 6.3, offset: 0.6, arch: 0, scope: 1, colA: [1.65, 1.08, 0.24], colB: [1.55, 0.54, 0.08] },
    { cx: 38,   cy: 188,  cz: 54, period: 6.9, offset: 3.2, arch: 3, scope: 1, colA: [1.78, 1.24, 0.38], colB: [1.60, 0.64, 0.10] },
    { cx: -112, cy: 170,  cz: 50, period: 6.7, offset: 1.9, arch: 2, scope: 1, colA: [1.72, 0.34, 0.22], colB: [1.65, 1.04, 0.22] },
    { cx: 112,  cy: 174,  cz: 52, period: 7.2, offset: 4.8, arch: 1, scope: 1, colA: [1.72, 1.18, 0.30], colB: [1.56, 0.54, 0.08] },
    { cx: -190, cy: -82,  cz: 48, period: 6.4, offset: 2.5, arch: 0, scope: 1, colA: [1.65, 1.06, 0.22], colB: [1.52, 0.48, 0.08] },
    { cx: -165, cy: 48,   cz: 52, period: 7.0, offset: 5.1, arch: 3, scope: 1, colA: [1.76, 1.22, 0.36], colB: [1.58, 0.62, 0.10] },
    { cx: 18,   cy: -182, cz: 58, period: 6.6, offset: 4.4, arch: 1, scope: 1, colA: [1.75, 1.20, 0.32], colB: [1.58, 0.56, 0.10] },
  ];
  const nBursts = burstDefs.length;
  const raysPerBurst = 64;
  const segsPerRay = 3; // 3 continuous chained velocity-aligned ribbon segments per ballistic ray!
  const extraPerBurst = 2; // 0: ascending mortar comet streak, 1: burst-apex incandescent flash / smoke glow halo
  const streaksPerBurst = raysPerBurst * segsPerRay + extraPerBurst;
  const nSparks = nBursts * streaksPerBurst;
  const nRays = nBursts * raysPerBurst;
  const sparkVel = new Float32Array(nRays * 3);
  const sparkMix = new Float32Array(nRays);
  const sparkRing = new Uint8Array(nRays);
  for (let b = 0; b < nBursts; b++) {
    const arch = burstDefs[b].arch;
    for (let r = 0; r < raysPerBurst; r++) {
      const rIdx = b * raysPerBurst + r;
      const isInner = arch === 2 && r < 22;
      sparkRing[rIdx] = isInner ? 1 : 0;
      const phi = isInner
        ? Math.PI * 0.5 + (rnd() - 0.5) * 0.28
        : Math.acos(1 - 2 * ((r + 0.5) / raysPerBurst));
      const theta = isInner
        ? (r / 22) * Math.PI * 2 + b * 0.7
        : Math.PI * (1 + Math.sqrt(5)) * r + rnd() * 0.22;
      const spd = isInner ? (11.0 + rnd() * 2.6) : (arch === 3 ? (19.5 + rnd() * 7.5) : (16.5 + rnd() * 7.0));
      sparkVel[rIdx * 3] = Math.sin(phi) * Math.cos(theta) * spd;
      sparkVel[rIdx * 3 + 1] = Math.sin(phi) * Math.sin(theta) * spd;
      sparkVel[rIdx * 3 + 2] = Math.cos(phi) * spd;
      sparkMix[rIdx] = isInner ? 0.05 : (arch === 2 ? 0.92 : rnd());
    }
  }

  // =========================================================================
  // 7b. SAFE-DISTANCE PLAZA GROUND CRACKERS: VELOCITY-ALIGNED ANARS & TANGENTIAL CHAKRIS
  //     Real quadratic/exponential aerodynamic drag, stone-floor elastic bounce, pressurized nozzle flare
  //     & Newtonian tangential centripetal Chakri pinwheel physics — 1 single InstancedMesh draw call!
  // =========================================================================
  const ANAR_DRAG_K = 1.18;
  const ANAR_GRAV = 9.15;
  const CHAKRI_DRAG_K = 1.75;
  const CHAKRI_OMEGA = 26.0;
  const gcSeeds = [];
  for (let pi = 0; pi < crackerPlazas.length; pi++) {
    const cp = crackerPlazas[pi];
    if (cp.anar) {
      // 1 pressurized molten-gold nozzle flare + 28 supersonic nozzle core filaments + 126 ballistic arcing/bouncing golden sparks!
      gcSeeds.push({
        kind: 2, subKind: 0, plazaIdx: pi, scope: cp.scope, tier: cp.tier ?? 0,
        x: cp.x, y: cp.y, z: cp.z + 0.25, floorZ: cp.z + 0.015, phase: rnd(),
      });
      for (let k = 0; k < 154; k++) {
        const isCore = k < 28;
        const z0 = cp.z + 0.19;
        const floorZ = cp.z + 0.015;
        const ang = rnd() * Math.PI * 2;
        const vr = isCore ? (0.06 + rnd() * 0.26) : (0.48 + rnd() * 1.75);
        const vz = isCore ? (5.4 + rnd() * 2.8) : (4.0 + rnd() * 3.9);
        const life = isCore ? (0.40 + rnd() * 0.22) : (0.94 + rnd() * 0.58);
        // Precompute exact stone-floor impact time tHit once via 12-step bisection -> O(1) elastic bounce at runtime!
        let lo = 0.08, hi = 2.2;
        for (let it = 0; it < 12; it++) {
          const mid = 0.5 * (lo + hi);
          const dm = (1 - Math.exp(-ANAR_DRAG_K * mid)) / ANAR_DRAG_K;
          const zm = z0 + vz * dm - 0.5 * ANAR_GRAV * mid * mid;
          if (zm > floorZ) lo = mid; else hi = mid;
        }
        const tHit = hi;
        const dHit = (1 - Math.exp(-ANAR_DRAG_K * tHit)) / ANAR_DRAG_K;
        const eHit = Math.exp(-ANAR_DRAG_K * tHit);
        const vxhHit = Math.cos(ang) * vr * eHit;
        const vyhHit = Math.sin(ang) * vr * eHit;
        const vzImpact = vz * eHit - ANAR_GRAV * tHit;
        gcSeeds.push({
          kind: 0, plazaIdx: pi, scope: cp.scope, tier: cp.tier ?? 0, isCore,
          x: cp.x, y: cp.y, z: z0, floorZ,
          ang, vr, vz, life, phase: rnd(), warm: rnd(),
          tHit, hxHit: Math.cos(ang) * vr * dHit, hyHit: Math.sin(ang) * vr * dHit,
          vxhHit, vyhHit, vzBounce: Math.max(0.45, Math.min(2.2, Math.abs(vzImpact) * 0.32)),
        });
      }
    }
    if (cp.chakri) {
      // 1 white-gold spinning hub flash + 16 blazing wheel rim arc filaments + 96 Newtonian tangential pinwheel sparks!
      const cx = cp.x + 1.45, cy = cp.y - 0.45, cz = cp.z + 0.045;
      gcSeeds.push({
        kind: 2, subKind: 1, plazaIdx: pi, scope: cp.scope, tier: cp.tier ?? 0,
        x: cx, y: cy, z: cz + 0.015, floorZ: cp.z + 0.015, phase: rnd(),
      });
      for (let k = 0; k < 112; k++) {
        const isRim = k < 16;
        const arm = k % 3;
        gcSeeds.push({
          kind: 1, isRim, plazaIdx: pi, scope: cp.scope, tier: cp.tier ?? 0, arm,
          x: cx, y: cy, z: cz, floorZ: cp.z + 0.015,
          armAng: (arm / 3) * Math.PI * 2,
          angJitter: (rnd() - 0.5) * 0.22,
          vTan: isRim ? (2.2 + rnd() * 1.0) : (4.2 + rnd() * 3.4),
          vRad: isRim ? (0.4 + rnd() * 0.5) : (0.90 + rnd() * 1.35),
          vz: isRim ? (0.08 + rnd() * 0.14) : (0.30 + rnd() * 0.80),
          life: isRim ? (0.14 + rnd() * 0.08) : (0.36 + rnd() * 0.28),
          phase: rnd(), warm: rnd(),
          // Authentic pyrotechnic palette: rich molten gold, warm champagne-silver, deep amber-ruby & subtle emerald spark
          hue: k % 9 === 7 ? 2 : (k % 9 === 8 ? 3 : (k % 4 === 1 ? 1 : 0)),
        });
      }
    }
  }
  const nGc = gcSeeds.length;

  // Helper: create a 1-draw-call Velocity-Aligned Streak InstancedMesh (zero Matrix4 updates per frame!)
  const createStreakMesh = (count, name, minAngW) => {
    const n = Math.max(1, count);
    const geo = makeUnitStreakQuadGeo();
    const heads = new Float32Array(n * 3);
    const tails = new Float32Array(n * 3);
    const cols = new Float32Array(n * 3);
    const metas = new Float32Array(n * 3);
    const aHead = new THREE.InstancedBufferAttribute(heads, 3);
    const aTail = new THREE.InstancedBufferAttribute(tails, 3);
    const aColor = new THREE.InstancedBufferAttribute(cols, 3);
    const aMeta = new THREE.InstancedBufferAttribute(metas, 3);
    aHead.setUsage(THREE.DynamicDrawUsage);
    aTail.setUsage(THREE.DynamicDrawUsage);
    aColor.setUsage(THREE.DynamicDrawUsage);
    aMeta.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aHead', aHead);
    geo.setAttribute('aTail', aTail);
    geo.setAttribute('aColor', aColor);
    geo.setAttribute('aMeta', aMeta);
    geometries.push(geo);
    const mat = new THREE.ShaderMaterial({
      vertexShader: STREAK_VERT,
      fragmentShader: STREAK_FRAG,
      uniforms: { uMinAngW: { value: minAngW } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    materials.push(mat);
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.userData.skipPlanarRefl = false; // Reflected in Lago Sereno planar mirror!
    const idM = new THREE.Matrix4();
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, idM);
    mesh.instanceMatrix.needsUpdate = true;
    return { mesh, geo, mat, heads, tails, cols, metas, aHead, aTail, aColor, aMeta };
  };

  // Aerial Fireworks Velocity-Aligned Streaks (vlc-diwali-fireworks, Draw Call #9!)
  const fwBatch = createStreakMesh(nSparks, 'vlc-diwali-fireworks', 0.0018);
  const fireworksPoints = fwBatch.mesh;
  group.add(fireworksPoints);

  // Safe-Distance Ground Crackers Velocity-Aligned Streaks (vlc-diwali-ground-crackers, Draw Call #11!)
  const gcBatch = createStreakMesh(nGc, 'vlc-diwali-ground-crackers', 0.00085);
  const groundCrackersPoints = gcBatch.mesh;
  group.add(groundCrackersPoints);

  // =========================================================================
  // 8. DIWALI DYNAMIC POINTLIGHT DEFINITIONS (0 extra GPU PointLight slots!)
  // =========================================================================
  const addDiwaliLight = (pos, distance, baseIntensity, priority = 2.4, color = 0xffba52, crackerPlazaIdx = -1) => {
    lightDefs.push({
      light: { pos, color, distance, decay: 1.5, intensity: 0, priority },
      baseIntensity,
      crackerPlazaIdx,
    });
  };
  // Dynamic flickering pyrotechnic PointLights for flagship Anar/Chakri plazas (pooled cleanly into existing 8 slots!)
  for (let pi = 0; pi < crackerPlazas.length; pi++) {
    const cp = crackerPlazas[pi];
    if (cp.id === 'villa-apron' || cp.id === 'bellagio' || cp.id === 'raj-forecourt' || cp.id === 'surya-court') {
      addDiwaliLight(s2t(cp.x + 0.5, cp.y, cp.z + 1.55), 18, 22, 3.4, 0xffc864, pi);
    }
  }
  addDiwaliLight(s2t(2.63, -2.8, 2.2), 20, 18, 3.2, 0xffbe58);         // Villa Aurelia veranda & rangoli court
  addDiwaliLight(s2t(10.0, -0.5, 5.2), 22, 16, 2.6, 0xffc060);         // Villa Aurelia jhalaar facade
  addDiwaliLight(s2t(10.0, -39.5, 3.2), 26, 16, 2.2, 0xffb850);        // bridge-north-island
  addDiwaliLight(s2t(4.0, -70.5, 3.0), 24, 15, 2.2, 0xffba54);         // Isola Lotus Walk & Belvedere
  if (rpSamples.length) {
    const ms = rpSamples[Math.floor(rpSamples.length * 0.5)];
    addDiwaliLight(s2t(ms.x, ms.y, ms.z + 2.4), 26, 18, 2.8, 0xffbe5a); // Rajpath Setu mid-span Chhatri
  }
  if (tajF) {
    addDiwaliLight(s2t(...tajF.pt(14.5, 0.0, tajDeckW + 2.8)), 26, 22, 3.2, 0xffbe58);       // East Torana Gate
    addDiwaliLight(s2t(...tajF.pt(1.0, 0.2, tajDeckW + 3.0)), 28, 22, 3.0, 0xffc262);        // Courtyard Lotus Pool
    addDiwaliLight(s2t(...tajF.pt(-3.6, -6.05, tajDeckW + 3.35)), 18, 10, 3.0, 0xffb84e);    // Inside Darbar Hall & Takht (complements palace interior light without hotspot clipping!)
    addDiwaliLight(s2t(...tajF.pt(-9.2, -6.65, tajDeckW + 2.9)), 18, 18, 3.0, 0xffb84e);     // Inside Sheesh Mahal West
    addDiwaliLight(s2t(...tajF.pt(-4.5, 7.2, tajDeckW + 2.6)), 18, 16, 2.8, 0xffba54);       // Inside NW Suite & Mandir
    addDiwaliLight(s2t(...tajF.pt(0.0, -6.7, tajRoofW + 2.4)), 28, 20, 2.8, 0xffc264);       // Rooftop Chhatri Terrace
    addDiwaliLight(s2t(...tajF.pt(-15.5, 0.0, tajDeckW + 3.0)), 22, 18, 2.8, 0xffbe56);      // West Sheesh Mahal Gallery
    addDiwaliLight(s2t(...tajF.pt(-26.5, 0.0, tajDeckW + 3.8)), 34, 24, 3.0, 0xffc462);      // West Mughal Charbagh Fountain
  }
  if (lp) {
    addDiwaliLight(s2t(lp.center[0] + 10.0, lp.center[1], (lp.z ?? -0.58) + 3.8), 34, 22, 2.4, 0xffbc58); // Surya Mahal
  }

  function syncVisibility() {
    group.visible = enabled;
    const isGrand = options.scope !== 'palace';
    const showDiyas = Boolean(enabled && options.diyas);
    const showLake = Boolean(enabled && options.lakeDiyas);
    const showDecor = Boolean(enabled && options.decor);
    const showLanterns = Boolean(enabled && options.lanterns);
    const showFireworks = Boolean(enabled && options.fireworks);
    const showAnars = Boolean(enabled && options.anars);
    const showChakris = Boolean(enabled && options.chakris);
    const showCrackers = showAnars || showChakris;

    diyaBowlsInst.count = isGrand ? nStatic : nStaticPalace;
    fairyInst.count = isGrand ? fairyPts.length : nFairyPalace;
    lakeDiyaInst.count = isGrand ? nLake : nLakePalace;
    skyLanternInst.count = isGrand ? nLanterns : nLanternsPalace;
    kandilInst.count = isGrand ? kandilPts.length : nKandilsPalace;

    diyaBowlsInst.visible = showDiyas;
    fairyInst.visible = showDiyas;
    toranMesh.visible = showDecor;
    rangoliMesh.visible = showDecor;
    kandilInst.visible = showDecor;
    lakeDiyaInst.visible = showLake;
    diyaFlamesInst.visible = showDiyas || showLake;
    diyaGlowInst.visible = showDiyas || showLake || showCrackers;
    flameMat.uniforms.uShowStatic.value = showDiyas ? 1.0 : 0.0;
    flameMat.uniforms.uShowLake.value = showLake ? 1.0 : 0.0;
    flameMat.uniforms.uMaxScope.value = isGrand ? 1.0 : 0.0;
    glowMat.uniforms.uShowStatic.value = showDiyas ? 1.0 : 0.0;
    glowMat.uniforms.uShowLake.value = showLake ? 1.0 : 0.0;
    glowMat.uniforms.uShowCrackers.value = showCrackers ? 1.0 : 0.0;
    glowMat.uniforms.uMaxScope.value = isGrand ? 1.0 : 0.0;
    skyLanternInst.visible = showLanterns;
    fireworksPoints.visible = showFireworks;
    groundCrackersPoints.visible = showCrackers;

    for (const d of lightDefs) {
      if (d.crackerPlazaIdx >= 0) {
        d.light.intensity = showCrackers ? d.baseIntensity * globalIntensity : 0;
      } else {
        d.light.intensity = showDiyas ? d.baseIntensity * globalIntensity : 0;
      }
    }
  }

  function update(time = 0, { serenoFreeze = 0, gradeName = 'dusk' } = {}) {
    if (!enabled) return;
    const isGrand = options.scope !== 'palace';
    const isBrightDay = gradeName === 'day' || gradeName === 'overcast';
    globalIntensity = isBrightDay ? 0.58 : gradeName === 'golden' ? 0.85 : 1.12;
    flameMat.uniforms.uTime.value = time;
    flameMat.uniforms.uIntensity.value = globalIntensity;
    glowMat.uniforms.uTime.value = time;
    glowMat.uniforms.uIntensity.value = isBrightDay ? 0.14 : gradeName === 'golden' ? 0.56 : 1.05;
    fairyMat.uniforms.uTime.value = time;
    fairyMat.uniforms.uIntensity.value = isBrightDay ? 0.55 : 1.08;
    lanternMat.uniforms.uTime.value = time;
    lanternMat.uniforms.uIntensity.value = isBrightDay ? 0.52 : 1.05;
    kandilMat.uniforms.uTime.value = time;
    kandilMat.uniforms.uIntensity.value = isBrightDay ? 0.48 : 1.06;

    // 1. Update floating lake diyas & their matching flame + water-shimmer instances (1:1 coupled to Gerstner waves!)
    if (options.lakeDiyas && nLake > 0) {
      const frz = Math.max(0, Math.min(1, serenoFreeze));
      const motion = 1 - frz;
      const rain = sharedUniforms?.uRain?.value ?? 0;
      const wStr = sharedUniforms?.uWindStrength?.value ?? 1.0;
      const lakeActive = isGrand ? nLake : nLakePalace;
      for (let i = 0; i < lakeActive; i++) {
        const d = lakeDiyas[i];
        const a = time * d.driftSpd * motion + d.bobPh;
        const wx = d.bx + Math.cos(a) * d.driftR * motion;
        const wy = d.by + Math.sin(a * 0.84) * d.driftR * 0.72 * motion;
        const wv = evalGerstnerWave(wx, wy, time, {
          calm: 0.78, rain, freeze: frz, shoreDist: 8.5, waveScale: 1.0, windStrength: wStr,
        });
        const lYaw = a * 0.3;
        const pr = waveSlopeToLocalPitchRoll(wv.nx, wv.nz, lYaw);
        const wp = s2t(wx, wy, (d.wz ?? wz) + 0.012 + frz * 0.026 + wv.height);
        _eul.set(pr.pitch * 0.68 * motion, lYaw, pr.roll * 0.68 * motion, 'YXZ');
        _q4.setFromEuler(_eul);
        _m4.compose(wp, _q4, _sc.set(d.scale, d.scale, d.scale));
        lakeDiyaInst.setMatrixAt(i, _m4);

        _q4.identity();
        _m4.compose(_pos.set(wp.x, wp.y + 0.062 * d.scale, wp.z), _q4, _sc.set(d.scale * 1.15, d.scale * 1.15, d.scale * 1.15));
        diyaFlamesInst.setMatrixAt(nStatic + i, _m4);

        const gr = 1.18 * d.scale;
        _m4.compose(_pos.set(wp.x, wp.y + 0.014, wp.z), _q4, _sc.set(gr, 1, gr));
        diyaGlowInst.setMatrixAt(nStatic + i, _m4);
      }
      lakeDiyaInst.instanceMatrix.needsUpdate = true;
      diyaFlamesInst.instanceMatrix.needsUpdate = true;
      diyaGlowInst.instanceMatrix.needsUpdate = true;
    }

    // 2. Update 72 rising Akash Deep sky lanterns
    if (options.lanterns) {
      const lanActive = isGrand ? nLanterns : nLanternsPalace;
      for (let i = 0; i < lanActive; i++) {
        const l = lanternSeeds[i];
        const cycle = (l.zOff + time * l.riseSpd) % 58.0;
        const lz = 5.5 + cycle;
        const lx = l.bx + Math.sin(time * 0.28 + l.swayPh) * 4.2 + l.driftX * cycle * 0.25;
        const ly = l.by + Math.cos(time * 0.23 + l.swayPh) * 3.5 + l.driftY * cycle * 0.25;
        const env = Math.min(1, cycle / 5.0) * Math.min(1, (58.0 - cycle) / 6.5);
        const s = l.scale * env;
        _eul.set(Math.sin(time * 0.9 + l.swayPh) * 0.07, l.swayPh + time * 0.12, Math.cos(time * 0.8 + l.swayPh) * 0.07, 'YXZ');
        _q4.setFromEuler(_eul);
        _m4.compose(s2t(lx, ly, lz), _q4, _sc.set(s, s, s));
        skyLanternInst.setMatrixAt(i, _m4);
      }
      skyLanternInst.instanceMatrix.needsUpdate = true;
    }

    // 3. Update 14 staggered 4-archetype velocity-aligned ballistic aerial fireworks (continuous drooping ribbons + burst flash!)
    const maxTier = options.crackerIntensity === 'calm' ? 0 : options.crackerIntensity === 'vibrant' ? 1 : 2;
    const windDx = sharedUniforms?.uWindDir?.value?.x ?? 0.84;
    const windDy = sharedUniforms?.uWindDir?.value?.y ?? 0.54;
    const windSpd = (sharedUniforms?.uWindStrength?.value ?? 1.0) * 0.95;
    if (options.fireworks) {
      const fwDim = isBrightDay ? 0.35 : 1.08;
      const launchDur = 0.72;
      const activeBursts = maxTier === 0 ? Math.min(6, nBursts) : maxTier === 1 ? Math.min(10, nBursts) : nBursts;
      const { heads, tails, cols, metas, aHead, aTail, aColor, aMeta } = fwBatch;
      const evalFwPt = (bd, vx, vy, vz, age, dragK, gravK, out, off) => {
        const drag = (1.0 - Math.exp(-age * dragK)) / dragK;
        const drift = 0.32 * age * age;
        out[off] = bd.cx + vx * drag + windDx * windSpd * drift;
        out[off + 1] = bd.cz + vz * drag - 0.5 * gravK * age * age;
        out[off + 2] = -(bd.cy + vy * drag + windDy * windSpd * drift);
      };
      for (let b = 0; b < nBursts; b++) {
        const bd = burstDefs[b];
        const scopeOk = (isGrand || bd.scope === 0) && b < activeBursts;
        const ageRaw = ((time + bd.offset) % bd.period);
        const isAscending = scopeOk && ageRaw < launchDur;
        const ageBurst = ageRaw - launchDur;
        const life = bd.arch === 3 ? 4.4 : bd.arch === 0 ? 4.3 : 3.9;
        const dragK = bd.arch === 0 ? 0.84 : bd.arch === 3 ? 0.98 : 0.92;
        const gravK = bd.arch === 0 ? 2.9 : bd.arch === 3 ? 3.5 : 2.3;
        const baseSlot = b * streaksPerBurst;

        // Extra slot 0: Ascending mortar comet streak!
        {
          const o3 = baseSlot * 3;
          if (isAscending) {
            const uH = ageRaw / launchDur;
            const uT = Math.max(0, (ageRaw - 0.16) / launchDur);
            const zH = 4.0 + (bd.cz - 4.0) * (1.0 - Math.pow(1.0 - uH, 1.85));
            const zT = 4.0 + (bd.cz - 4.0) * (1.0 - Math.pow(1.0 - uT, 1.85));
            heads[o3] = bd.cx + Math.sin(uH * 9.0 + b) * 0.65;
            heads[o3 + 1] = zH;
            heads[o3 + 2] = -bd.cy;
            tails[o3] = bd.cx + Math.sin(uT * 9.0 + b) * 0.65;
            tails[o3 + 1] = zT;
            tails[o3 + 2] = -bd.cy;
            cols[o3] = 1.45; cols[o3 + 1] = 1.05; cols[o3 + 2] = 0.45;
            metas[o3] = 0.24; metas[o3 + 1] = fwDim * 0.92; metas[o3 + 2] = 0.95;
          } else {
            metas[o3 + 1] = 0.0;
          }
        }
        // Extra slot 1: Luminous burst-apex incandescent flash + brief illuminated gunpowder smoke halo!
        {
          const o3 = (baseSlot + 1) * 3;
          if (scopeOk && !isAscending && ageBurst >= 0 && ageBurst < 0.78) {
            const fEnv = Math.exp(-ageBurst * 4.8) * fwDim;
            heads[o3] = bd.cx; heads[o3 + 1] = bd.cz; heads[o3 + 2] = -bd.cy;
            tails[o3] = bd.cx; tails[o3 + 1] = bd.cz; tails[o3 + 2] = -bd.cy;
            cols[o3] = bd.colA[0] * 1.15; cols[o3 + 1] = bd.colA[1] * 1.05; cols[o3 + 2] = bd.colA[2] * 0.85;
            metas[o3] = 3.2 + ageBurst * 12.5;
            metas[o3 + 1] = fEnv * 0.62;
            metas[o3 + 2] = 2.0; // volumetric flash mode!
          } else {
            metas[o3 + 1] = 0.0;
          }
        }

        // 36 ballistic rays × 3 chained velocity-aligned curved ribbon segments
        for (let r = 0; r < raysPerBurst; r++) {
          const rIdx = b * raysPerBurst + r;
          const vx = sparkVel[rIdx * 3], vy = sparkVel[rIdx * 3 + 1], vz = sparkVel[rIdx * 3 + 2];
          const m = sparkMix[rIdx];
          const baseR = bd.colA[0] * (1 - m) + bd.colB[0] * m;
          const baseG = bd.colA[1] * (1 - m) + bd.colB[1] * m;
          const baseB = bd.colA[2] * (1 - m) + bd.colB[2] * m;
          const segSpan = bd.arch === 0 ? 0.22 : (bd.arch === 3 ? 0.25 : 0.16);
          for (let sg = 0; sg < segsPerRay; sg++) {
            const slot = baseSlot + extraPerBurst + r * segsPerRay + sg;
            const o3 = slot * 3;
            const ageH = ageBurst - sg * (segSpan * 0.90);
            const ageT = Math.max(0.0, ageH - segSpan);
            const active = scopeOk && !isAscending && ageBurst >= 0 && ageBurst < life && ageH > 0.02;
            if (!active) {
              metas[o3 + 1] = 0.0;
              continue;
            }
            const t = Math.min(1.0, ageH / life);
            evalFwPt(bd, vx, vy, vz, ageH, dragK, gravK, heads, o3);
            evalFwPt(bd, vx, vy, vz, ageT, dragK, gravK, tails, o3);
            const segFade = sg === 0 ? 1.0 : (sg === 1 ? 0.62 : 0.30);
            const crackle = (bd.arch === 1 || bd.arch === 3) && t > 0.50
              ? (0.42 + 0.58 * Math.max(0, Math.sin(time * 32.0 + rIdx * 3.7 + sg * 2.1)))
              : 1.0;
            const env = Math.min(1.0, ageH / 0.10) * Math.pow(Math.max(0.0, 1.0 - t), 1.32) * fwDim * segFade * crackle;
            const hot = Math.exp(-t * 4.8);
            const tw = 0.82 + 0.18 * Math.sin(time * 18.0 + rIdx * 1.9 + sg);
            cols[o3]     = (baseR + hot * 0.42) * tw;
            cols[o3 + 1] = (baseG * (1.0 - t * 0.34) + hot * 0.45) * tw;
            cols[o3 + 2] = (baseB * (1.0 - t * 0.58) + hot * 0.48) * tw;
            metas[o3]     = (0.28 + (1.0 - t) * 0.24) * (sg === 0 ? 1.0 : (sg === 1 ? 0.78 : 0.56));
            metas[o3 + 1] = env;
            metas[o3 + 2] = sg === 0 ? Math.max(0.15, 1.0 - t * 0.85) : Math.max(0.0, 0.45 - t * 0.45);
          }
        }
      }
      aHead.needsUpdate = true;
      aTail.needsUpdate = true;
      aColor.needsUpdate = true;
      aMeta.needsUpdate = true;
    }

    // 4. Independent Safe-Distance Plaza Ground Crackers: Velocity-Aligned Ballistic Anars (w/ Floor Bounce) & Tangential Chakris!
    const dutyLen = maxTier === 0 ? 6.5 : maxTier === 1 ? 8.2 : 9.4;
    const plazaBurnEnvs = new Float32Array(crackerPlazas.length);
    for (let pi = 0; pi < crackerPlazas.length; pi++) {
      const cp = crackerPlazas[pi];
      const ok = (isGrand || cp.scope === 0) && ((cp.tier ?? 0) <= maxTier) && (options.anars || options.chakris);
      const cyc = (time + pi * 1.9) % 11.5;
      plazaBurnEnvs[pi] = ok && cyc < dutyLen
        ? Math.min(1.0, cyc / 0.45) * Math.min(1.0, (dutyLen - cyc) / 0.75)
        : 0.0;
    }

    if (options.anars || options.chakris) {
      const gcDim = isBrightDay ? 0.52 : 1.18;
      const { heads, tails, cols, metas, aHead, aTail, aColor, aMeta } = gcBatch;

      const evalAnarPos = (s, age, out, off) => {
        if (age <= s.tHit) {
          const d = (1.0 - Math.exp(-ANAR_DRAG_K * age)) / ANAR_DRAG_K;
          const px = s.x + Math.cos(s.ang) * s.vr * d;
          const py = s.y + Math.sin(s.ang) * s.vr * d;
          const pz = Math.max(s.floorZ, s.z + s.vz * d - 0.5 * ANAR_GRAV * age * age);
          out[off] = px; out[off + 1] = pz; out[off + 2] = -py;
          return 0.0;
        }
        // Real stone-floor elastic micro-bounce!
        const dtB = age - s.tHit;
        const dB = (1.0 - Math.exp(-2.6 * dtB)) / 2.6;
        const px = s.x + s.hxHit + s.vxhHit * 0.68 * dB;
        const py = s.y + s.hyHit + s.vyhHit * 0.68 * dB;
        const pz = Math.max(s.floorZ, s.floorZ + s.vzBounce * dB - 4.9 * dtB * dtB);
        out[off] = px; out[off + 1] = pz; out[off + 2] = -py;
        return dtB;
      };

      const evalChakriPos = (s, thetaE, age, out, off) => {
        const cosE = Math.cos(thetaE), sinE = Math.sin(thetaE);
        const r0 = s.isRim ? 0.06 : 0.088;
        const x0 = s.x + cosE * r0;
        const y0 = s.y + sinE * r0;
        // True Newtonian tangential + radial spray velocity at emission instant tEmit!
        const vx = -sinE * s.vTan + cosE * s.vRad;
        const vy =  cosE * s.vTan + sinE * s.vRad;
        const d = (1.0 - Math.exp(-CHAKRI_DRAG_K * age)) / CHAKRI_DRAG_K;
        const px = x0 + vx * d;
        const py = y0 + vy * d;
        const zRaw = s.z + s.vz * d - 4.9 * age * age;
        const pz = zRaw >= s.floorZ ? zRaw : s.floorZ + Math.min(0.18, Math.abs(zRaw - s.floorZ) * 0.28);
        out[off] = px; out[off + 1] = pz; out[off + 2] = -py;
      };

      for (let i = 0; i < gcSeeds.length; i++) {
        const s = gcSeeds[i];
        const o3 = i * 3;
        const isAnar = s.kind === 0 || (s.kind === 2 && s.subKind === 0);
        const kindOk = (isAnar && options.anars) || (!isAnar && options.chakris);
        const burnEnv = kindOk ? plazaBurnEnvs[s.plazaIdx] : 0.0;
        if (burnEnv <= 0.01) {
          metas[o3 + 1] = 0.0;
          continue;
        }
        if (s.kind === 2) {
          // Tight pressurized molten-gold Anar nozzle flash / Chakri hub core flash (zero white fog ball!)
          const flick = 0.78 + 0.22 * Math.sin(time * 42.0 + s.phase * 19.0) * Math.cos(time * 27.0 + s.plazaIdx);
          heads[o3] = s.x; heads[o3 + 1] = s.z; heads[o3 + 2] = -s.y;
          tails[o3] = s.x; tails[o3 + 1] = s.z; tails[o3 + 2] = -s.y;
          cols[o3] = 2.05; cols[o3 + 1] = 1.05; cols[o3 + 2] = 0.18;
          metas[o3] = s.subKind === 0 ? (0.28 + 0.08 * flick) : (0.22 + 0.06 * flick);
          metas[o3 + 1] = burnEnv * gcDim * 0.76 * flick;
          metas[o3 + 2] = 2.0; // volumetric radial flash sprite!
          continue;
        }

        const age = ((time * (s.kind === 0 ? 1.08 : 1.0) + s.phase * s.life) % s.life);
        const t = age / s.life;
        if (s.kind === 0) {
          const dtShutter = s.isCore ? 0.052 : 0.082;
          const ageT = Math.max(0.0, age - dtShutter);
          const dtBounce = evalAnarPos(s, age, heads, o3);
          evalAnarPos(s, ageT, tails, o3);
          const bounceFade = dtBounce > 0 ? Math.max(0, 1.0 - dtBounce / 0.38) : 1.0;
          const hot = Math.exp(-t * 3.8);
          const crackle = t > 0.50 ? (0.55 + 0.45 * Math.max(0, Math.sin(time * 38.0 + i * 2.7))) : 1.0;
          // AgX-calibrated molten-gold & fiery-saffron Planck blackbody curve (low blue -> vivid glowing gold fire!)
          cols[o3]     = (1.88 + hot * 0.48) * crackle;
          cols[o3 + 1] = (s.isCore ? (1.18 + hot * 0.36) : (0.78 - t * 0.42 + hot * 0.44)) * crackle;
          cols[o3 + 2] = (s.isCore ? (0.26 + hot * 0.34) : (0.06 + hot * 0.24)) * crackle;
          metas[o3]     = (s.isCore ? 0.015 : 0.018) * (1.0 - t * 0.35);
          metas[o3 + 1] = Math.pow(Math.max(0, 1.0 - t), 1.06) * burnEnv * gcDim * bounceFade;
          metas[o3 + 2] = s.isCore ? 0.92 : Math.max(0.08, 0.85 - t * 0.78);
        } else {
          // Real Newtonian tangential Chakri emission (thetaE locked at exact emission instant tEmit = time - age!)
          const tEmit = time - age;
          const thetaE = s.armAng + CHAKRI_OMEGA * tEmit + s.angJitter;
          const dtShutter = s.isRim ? 0.040 : 0.068;
          const ageT = Math.max(0.0, age - dtShutter);
          evalChakriPos(s, thetaE, age, heads, o3);
          evalChakriPos(s, thetaE, ageT, tails, o3);
          const hot = Math.exp(-t * 4.5);
          if (s.hue === 2) {
            cols[o3] = 0.28 + hot * 0.65; cols[o3 + 1] = 1.65 + hot * 0.35; cols[o3 + 2] = 0.24 + hot * 0.32;
          } else if (s.hue === 3) {
            cols[o3] = 1.92 + hot * 0.36; cols[o3 + 1] = 0.44 + hot * 0.56; cols[o3 + 2] = 0.08 + hot * 0.22;
          } else if (s.hue === 1) {
            cols[o3] = 1.85 + hot * 0.35; cols[o3 + 1] = 1.48 + hot * 0.32; cols[o3 + 2] = 0.72 + hot * 0.38;
          } else {
            cols[o3] = 1.95 + hot * 0.40; cols[o3 + 1] = 1.02 + hot * 0.40 - t * 0.38; cols[o3 + 2] = 0.08 + hot * 0.26;
          }
          metas[o3]     = (s.isRim ? 0.017 : 0.015) * (1.0 - t * 0.32);
          metas[o3 + 1] = Math.pow(Math.max(0, 1.0 - t), 1.08) * burnEnv * gcDim;
          metas[o3 + 2] = Math.max(0.12, 0.90 - t * 0.78);
        }
      }
      aHead.needsUpdate = true;
      aTail.needsUpdate = true;
      aColor.needsUpdate = true;
      aMeta.needsUpdate = true;
    }

    // 4b. Sync dynamic flickering firecracker plaza ground-bounce illumination pools inside diyaGlowInst!
    if (nCrackerGlows > 0) {
      let glowDirty = false;
      for (let i = 0; i < nCrackerGlows; i++) {
        const g = crackerGlowSlots[i];
        const kindOk = (g.kind === 0 && options.anars) || (g.kind === 1 && options.chakris);
        const env = kindOk ? plazaBurnEnvs[g.plazaIdx] : 0.0;
        const flick = 0.84 + 0.16 * Math.sin(time * 28.0 + i * 3.1) * Math.cos(time * 19.0 + g.plazaIdx);
        const rad = env > 0.01 ? g.baseR * (0.62 + 0.38 * env) * flick : 0.0001;
        _q4.identity();
        const gp = s2t(g.x, g.y, g.z + 0.018);
        _m4.compose(gp, _q4, _sc.set(rad, 1, rad));
        diyaGlowInst.setMatrixAt(nStatic + nLake + i, _m4);
        glowDirty = true;
      }
      if (glowDirty) diyaGlowInst.instanceMatrix.needsUpdate = true;
    }

    for (const d of lightDefs) {
      if (d.crackerPlazaIdx >= 0) {
        const env = plazaBurnEnvs[d.crackerPlazaIdx] || 0;
        const flick = 0.80 + 0.20 * Math.sin(time * 31.0 + d.crackerPlazaIdx * 2.3);
        d.light.intensity = (options.anars || options.chakris) ? d.baseIntensity * globalIntensity * env * flick : 0;
      } else {
        d.light.intensity = options.diyas ? d.baseIntensity * globalIntensity : 0;
      }
    }
  }

  // Initialize dynamic instance matrices at t=1.5 once so prewarmShaders compiles clean non-degenerate bounds
  enabled = true;
  update(1.5, { serenoFreeze: 0, gradeName: 'dusk' });
  enabled = false;
  syncVisibility();

  return {
    group,
    lightDefs: lightDefs.map((d) => d.light),
    nonShadowObjects: [group],
    crackerPlazas,
    getStaticDiyas: () => staticDiyas,
    stats: {
      staticDiyaCount: nStatic,
      staticDiyaPalaceCount: nStaticPalace,
      pathCenterDiyaCount,
      lakeDiyaCount: nLake,
      fairyCount: fairyPts.length,
      lanternCount: nLanterns,
      kandilCount: kandilPts.length,
      urliCount: urliDefs.length,
      crackerPlazaCount: crackerPlazas.length,
      crackerGlowPools: nCrackerGlows,
      fireworkSparks: nSparks,
      groundCrackerSparks: nGc,
    },
    setEnabled(on) {
      enabled = Boolean(on);
      syncVisibility();
    },
    isEnabled() { return enabled; },
    setScope(scope) {
      options.scope = scope === 'palace' ? 'palace' : 'grand';
      syncVisibility();
      return options.scope;
    },
    getScope() { return options.scope; },
    setOption(key, value) {
      if (!(key in options)) return false;
      if (key === 'scope') {
        options.scope = value === 'palace' ? 'palace' : 'grand';
      } else if (key === 'crackerIntensity') {
        options.crackerIntensity = (value === 'calm' || value === 'vibrant' || value === 'grand') ? value : 'grand';
      } else if (key === 'crowdDensity') {
        options.crowdDensity = (value === 'solo' || value === 'intimate' || value === 'festive' || value === 'grand') ? value : 'festive';
        options.festivalCrowd = options.crowdDensity !== 'solo';
      } else if (key === 'festivalCrowd') {
        options.festivalCrowd = Boolean(value);
        options.crowdDensity = options.festivalCrowd ? (options.crowdDensity === 'solo' ? 'festive' : options.crowdDensity) : 'solo';
      } else if (key === 'groundCrackers') {
        const on = Boolean(value);
        options.groundCrackers = on;
        options.anars = on;
        options.chakris = on;
      } else if (key === 'anars' || key === 'chakris') {
        options[key] = Boolean(value);
        options.groundCrackers = Boolean(options.anars || options.chakris);
      } else {
        options[key] = Boolean(value);
      }
      syncVisibility();
      return true;
    },
    getState() {
      return { enabled, ...options };
    },
    // Temporarily reveal all Diwali draw calls during cold-boot prewarmShaders(), then restore cleanly!
    setPrewarmVisible(on) {
      if (on) {
        group.visible = true;
        diyaBowlsInst.count = nStatic;
        fairyInst.count = fairyPts.length;
        lakeDiyaInst.count = nLake;
        skyLanternInst.count = nLanterns;
        kandilInst.count = kandilPts.length;
        diyaBowlsInst.visible = true;
        diyaFlamesInst.visible = true;
        diyaGlowInst.visible = true;
        flameMat.uniforms.uShowStatic.value = 1.0;
        flameMat.uniforms.uShowLake.value = 1.0;
        flameMat.uniforms.uMaxScope.value = 1.0;
        glowMat.uniforms.uShowStatic.value = 1.0;
        glowMat.uniforms.uShowLake.value = 1.0;
        glowMat.uniforms.uShowCrackers.value = 1.0;
        glowMat.uniforms.uMaxScope.value = 1.0;
        fairyInst.visible = true;
        toranMesh.visible = true;
        rangoliMesh.visible = true;
        kandilInst.visible = true;
        lakeDiyaInst.visible = true;
        skyLanternInst.visible = true;
        fireworksPoints.visible = true;
        groundCrackersPoints.visible = true;
      } else {
        syncVisibility();
      }
    },
    update,
    updateLighting(gradeName) {
      if (!enabled) return;
      const isBrightDay = gradeName === 'day' || gradeName === 'overcast';
      globalIntensity = isBrightDay ? 0.58 : gradeName === 'golden' ? 0.85 : 1.12;
      flameMat.uniforms.uIntensity.value = globalIntensity;
      glowMat.uniforms.uIntensity.value = isBrightDay ? 0.14 : gradeName === 'golden' ? 0.56 : 1.05;
      fairyMat.uniforms.uIntensity.value = isBrightDay ? 0.55 : 1.08;
      lanternMat.uniforms.uIntensity.value = isBrightDay ? 0.52 : 1.05;
      kandilMat.uniforms.uIntensity.value = isBrightDay ? 0.48 : 1.06;
      rangoliMat.emissiveIntensity = isBrightDay ? 0.08 : 0.34;
      for (const d of lightDefs) {
        if (d.crackerPlazaIdx >= 0) {
          d.light.intensity = (options.anars || options.chakris) ? d.baseIntensity * globalIntensity : 0;
        } else {
          d.light.intensity = options.diyas ? d.baseIntensity * globalIntensity : 0;
        }
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
