// Shared PBR palette calibration, neutral pooled TextureSynth cache, chained shader patching,
// shoreline capillary wet/algae band, height-masked tactile rain puddles with concentric drop ripples,
// and alpha-tested botanical card textures for Villa Lago (Bungalow Lake City).
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { GLSL_WIND_GUST_FN } from './physics.js';

export const DIELECTRIC_MIN_Y = 0.032;
export const DIELECTRIC_MAX_Y = 0.84;
export const WATER_Z_DEFAULT = -1.35;

// Shared unified wind & weather state so water ripples, foliage sway, grass parting & botanical cards stay synchronized.
export function createSharedLookdevUniforms(waterZ = WATER_Z_DEFAULT) {
  return {
    uTime: { value: 0 },
    uRain: { value: 0 },
    uWet: { value: 0 },          // water still on the ground: follows a shower late and outlasts it (stepGroundWet)
    uWaterZ: { value: waterZ },
    uWindDir: { value: new THREE.Vector2(0.84, 0.54) },
    uWindStrength: { value: 1.0 },
    uGustPhase: { value: 0.0 },
    uSunDir: { value: new THREE.Vector3(-0.76, 0.47, 0.45).normalize() },
    uSunCol: { value: new THREE.Color('#fff2dc') },
    uClockHour: { value: 16.0 },
    uActorPos: { value: new THREE.Vector4(0, -999, 0, 0) },
    uCitySnow: { value: 0.0 },
  };
}

// How wet the ground is (0..1) while `rain` falls: the first drops darken it over some ten seconds, and once the rain has
// passed it takes about a minute and a half to dry, the low spots last (the paving shaders fill those first).
export function stepGroundWet(wet, rain, dt) {
  const h = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.25) : 0;
  return rain > wet ? Math.min(rain, rain - (rain - wet) * Math.exp(-h / 4) + h * 0.01) : Math.max(rain, wet - h / 90);
}

export function linearLuminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Clamps a linear RGB triplet so its effective linear luminance Y lies strictly inside [minY, maxY]
// while preserving hue saturation (allows rich warm wood/petal B < 0.03 when Y >= 0.032).
export function clampDielectricLinear(arr, minY = DIELECTRIC_MIN_Y, maxY = DIELECTRIC_MAX_Y) {
  let r = Math.max(0, Number(arr[0]) || 0);
  let g = Math.max(0, Number(arr[1]) || 0);
  let b = Math.max(0, Number(arr[2]) || 0);
  const y = linearLuminance(r, g, b);
  if (y < 1e-6) return [minY, minY, minY];
  if (y < minY) {
    const k = minY / y;
    r *= k; g *= k; b *= k;
  } else if (y > maxY) {
    const k = maxY / y;
    r *= k; g *= k; b *= k;
  }
  const hi = Math.max(r, g, b);
  if (hi > 0.98) {
    const yNow = linearLuminance(r, g, b);
    const t = Math.max(0, Math.min(1, (0.98 - yNow) / Math.max(1e-5, hi - yNow)));
    r = yNow + (r - yNow) * t;
    g = yNow + (g - yNow) * t;
    b = yNow + (b - yNow) * t;
  }
  return [r, g, b];
}

const _tmpCol = new THREE.Color();
export function calibratedRgb(hexOrArr, mul = 1.0, minY = DIELECTRIC_MIN_Y, maxY = DIELECTRIC_MAX_Y) {
  let raw;
  if (Array.isArray(hexOrArr)) {
    raw = [hexOrArr[0] * mul, hexOrArr[1] * mul, hexOrArr[2] * mul];
  } else {
    _tmpCol.set(hexOrArr);
    raw = [_tmpCol.r * mul, _tmpCol.g * mul, _tmpCol.b * mul];
  }
  return clampDielectricLinear(raw, minY, maxY);
}

function _hashCode(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

// Safely chains a material onBeforeCompile hook without clobbering existing patches (macro, wet, CSM, etc.)
// AND preserves distinct collision-free customProgramCacheKey values across materials with prior hooks.
export function chainCompile(material, keyTag, patchFn) {
  if (!material) return material;
  const prevCompile = material.onBeforeCompile;
  const hasOwnKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  const prevKeyFn = hasOwnKey ? material.customProgramCacheKey : null;
  const baseKey = prevKeyFn
    ? String(prevKeyFn.call(material) || '')
    : (typeof prevCompile === 'function' && prevCompile !== THREE.Material.prototype.onBeforeCompile
        ? `orig-${_hashCode(prevCompile.toString())}`
        : '');
  const combinedKey = baseKey ? `${baseKey}|${keyTag}` : keyTag;
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') prevCompile.call(material, shader, renderer);
    patchFn(shader, renderer);
  };
  material.customProgramCacheKey = () => combinedKey;
  material.needsUpdate = true;
  return material;
}

// One bad pixel (NaN / inf) is enough for the bloom's mip chain to turn the whole frame black. A sub-pixel sliver of a
// triangle seen edge-on can interpolate its varyings to NaN even where every vertex is sound: such a pixel goes dark.
export const FINITE_COLOR = /* glsl */`if (any(isnan(gl_FragColor.rgb)) || any(isinf(gl_FragColor.rgb)) || !(dot(gl_FragColor.rgb, vec3(1.0)) < 6.0e4)) gl_FragColor.rgb = vec3(0.04);
#include <tonemapping_fragment>`;

/** Gives every lit material below `root` the finite-colour guard (once per material, before its first compile). */
export function guardFinite(root) {
  const seen = new Set(); let n = 0;
  root?.traverse?.((o) => {
    for (const m of [].concat(o.material || [])) {
      if (seen.has(m) || m.userData?.finiteGuard || !m.isMeshStandardMaterial) continue; seen.add(m);
      if (String(m.customProgramCacheKey?.()).startsWith('dlc-cast-v2')) continue;   // the figures bring their own
      m.userData.finiteGuard = true; n++;
      chainCompile(m, 'finite', (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>', FINITE_COLOR); });
    }
  });
  return n;
}

// Clamps all opaque, non-emissive, non-metallic (metalness < 0.65) dielectric vertex colors & material colors
// under rootGroup so effective post-(color * vertexColor * instanceColor) linear luminance Y lies in [minY, maxY].
export function sanitizeDielectricMeshes(rootGroup, minY = DIELECTRIC_MIN_Y, maxY = DIELECTRIC_MAX_Y) {
  if (!rootGroup) return 0;
  const touchedMats = new Set();
  const touchedGeos = new Set();
  let fixedCount = 0;
  rootGroup.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData?.skipDielectricSanitize) return;
    const m = o.material;
    if (m.isShaderMaterial || m.transparent || m.isPointsMaterial || (m.metalness ?? 0) >= 0.65) return;
    const isEm = (m.emissiveIntensity || 0) > 0.08 && m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05;
    if (isEm) return;
    if (!m.color) return;
    const hasVC = Boolean(m.vertexColors && o.geometry?.attributes?.color);
    const hasIC = Boolean(o.isInstancedMesh && o.instanceColor);
    if (!hasVC && !hasIC) {
      if (touchedMats.has(m)) return;
      touchedMats.add(m);
      const y = linearLuminance(m.color.r, m.color.g, m.color.b);
      if (y < minY || y > maxY) {
        const [r, g, b] = clampDielectricLinear([m.color.r, m.color.g, m.color.b], minY, maxY);
        m.color.setRGB(r, g, b);
        fixedCount++;
      }
      return;
    }
    if (hasVC && !hasIC) {
      const ca = o.geometry.attributes.color;
      if (touchedGeos.has(ca)) return;
      touchedGeos.add(ca);
      const mr = m.color.r, mg = m.color.g, mb = m.color.b;
      let dirty = false;
      for (let i = 0; i < ca.count; i++) {
        const er = ca.getX(i) * mr, eg = ca.getY(i) * mg, eb = ca.getZ(i) * mb;
        const y = linearLuminance(er, eg, eb);
        if (y < minY - 1e-4 || y > maxY + 1e-4) {
          const [cr, cg, cb] = clampDielectricLinear([er, eg, eb], minY, maxY);
          ca.setXYZ(
            i,
            mr > 1e-4 ? Math.min(1, cr / mr) : cr,
            mg > 1e-4 ? Math.min(1, cg / mg) : cg,
            mb > 1e-4 ? Math.min(1, cb / mb) : cb,
          );
          dirty = true;
        }
      }
      if (dirty) { ca.needsUpdate = true; fixedCount++; }
      return;
    }
    if (hasIC && !hasVC) {
      const ic = o.instanceColor;
      const mr = m.color.r, mg = m.color.g, mb = m.color.b;
      let dirty = false;
      for (let i = 0; i < o.count; i++) {
        const er = ic.getX(i) * mr, eg = ic.getY(i) * mg, eb = ic.getZ(i) * mb;
        const y = linearLuminance(er, eg, eb);
        if (y < minY - 1e-4 || y > maxY + 1e-4) {
          const [cr, cg, cb] = clampDielectricLinear([er, eg, eb], minY, maxY);
          ic.setXYZ(
            i,
            mr > 1e-4 ? Math.min(1, cr / mr) : cr,
            mg > 1e-4 ? Math.min(1, cg / mg) : cg,
            mb > 1e-4 ? Math.min(1, cb / mb) : cb,
          );
          dirty = true;
        }
      }
      if (dirty) { ic.needsUpdate = true; fixedCount++; }
      return;
    }
    if (hasIC && hasVC) {
      const ca = o.geometry.attributes.color;
      const ic = o.instanceColor;
      const mr = m.color.r, mg = m.color.g, mb = m.color.b;
      // Measure mean vertex color so instanceColor can be clamped safely without mutating shared geometry inconsistently.
      let vr = 0, vg = 0, vb = 0;
      const step = Math.max(1, Math.floor(ca.count / 64));
      let n = 0;
      for (let v = 0; v < ca.count; v += step) { vr += ca.getX(v); vg += ca.getY(v); vb += ca.getZ(v); n++; }
      const ar = n ? vr / n : 1, ag = n ? vg / n : 1, ab = n ? vb / n : 1;
      let dirty = false;
      for (let i = 0; i < o.count; i++) {
        const er = ic.getX(i) * ar * mr, eg = ic.getY(i) * ag * mg, eb = ic.getZ(i) * ab * mb;
        const y = linearLuminance(er, eg, eb);
        if (y < minY - 1e-4 || y > maxY + 1e-4) {
          const [cr, cg, cb] = clampDielectricLinear([er, eg, eb], minY, maxY);
          const dr = ar * mr, dg = ag * mg, db = ab * mb;
          ic.setXYZ(
            i,
            dr > 1e-4 ? Math.min(1, cr / dr) : cr,
            dg > 1e-4 ? Math.min(1, cg / dg) : cg,
            db > 1e-4 ? Math.min(1, cb / db) : cb,
          );
          dirty = true;
        }
      }
      if (dirty) { ic.needsUpdate = true; fixedCount++; }
    }
  });
  return fixedCount;
}

// Neutral luminance-centered TextureSynth pool shared across ALL Lake City modules.
// Eliminates linear albedo squaring (map * vertexColor) AND collapses ~142 synth calls -> ~12 pooled sets!
const NEUTRAL_HI_KINDS = new Set(['hexpaver', 'cobble', 'grass', 'stone']);
export function getNeutralTex(viewer, kind, { params = null, normal = null, hi = null } = {}) {
  const synth = viewer?.synth;
  if (!synth || !kind) return null;
  const wantHi = hi !== null ? hi : NEUTRAL_HI_KINDS.has(kind);
  const maxSize = wantHi
    ? (viewer.qualityName === 'ultra' ? 1024 : 512)
    : 512;
  // High-value neutral sRGB tones (~0.88 / ~0.76 linear) keep mean linear reflectance ~0.92 so
  // vertexColors express true physical linear albedo without squaring dark values.
  return synth.make(kind, {
    base: '#f4f4f4',
    alt: '#dedede',
    params: params || null,
    seed: 0,
    normal: normal ?? null,
    maxSize,
    neutral: true,
  });
}

// World-space wet capillary darkening + biofilm/algae band (0..0.45 m above waterZ).
// Applied to embankments, piers, bridge abutments, Bhojtal ghats, and Aare dry-stone walls.
const SHORE_NOISE_GLSL = /* glsl */`
float vlcSH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vlcSN(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(vlcSH(i), vlcSH(i + vec2(1.0, 0.0)), u.x), mix(vlcSH(i + vec2(0.0, 1.0)), vlcSH(i + vec2(1.0, 1.0)), u.x), u.y); }
`;

export function patchShorelineWetBand(material, sharedUniforms, {
  algaeStrength = 0.42,
  maxRise = 0.45,
  waterZ = null,
  useVertexWaterZ = false,
  freezeUniform = null,
  pondFreezeUniform = null,
  frostSnowColUniform = null,
} = {}) {
  if (!material || material.userData?.__vlcShoreWet) return material;
  material.userData ||= {};
  material.userData.__vlcShoreWet = true;
  const hasFreeze = Boolean(freezeUniform);
  const wzSuffix = useVertexWaterZ ? '-vwz' : (waterZ !== null && Number.isFinite(waterZ) ? `-z${Number(waterZ).toFixed(2)}` : '');
  const key = `vlc-shore-${algaeStrength.toFixed(3)}-${maxRise.toFixed(3)}${wzSuffix}${hasFreeze ? '-frz' : ''}`;
  const localWzUniform = (waterZ !== null && Number.isFinite(waterZ)) ? { value: Number(waterZ) } : null;
  return chainCompile(material, key, (shader) => {
    shader.uniforms.uVlcWaterZ = localWzUniform || sharedUniforms.uWaterZ;
    shader.uniforms.uVlcShoreRain = sharedUniforms.uRain;
    if (hasFreeze) {
      shader.uniforms.uVlcShoreFreeze = freezeUniform;
      shader.uniforms.uVlcPondFreeze = pondFreezeUniform || { value: 0 };
      shader.uniforms.uVlcFrostSnowCol = frostSnowColUniform || { value: new THREE.Vector3(0.82, 0.85, 0.88) };
    }
    if (!shader.vertexShader.includes('vVlcShoreWP')) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>${useVertexWaterZ ? '\nattribute float aWaterZ;\nvarying float vVlcWaterZ;' : ''}\nvarying vec3 vVlcShoreWP;${hasFreeze ? '\nvarying vec3 vVlcShoreWN;' : ''}`,
        )
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 _swP = modelMatrix * vec4(transformed, 1.0);${hasFreeze ? '\nvec3 _swN = mat3(modelMatrix) * objectNormal;' : ''}
#ifdef USE_INSTANCING
  _swP = modelMatrix * instanceMatrix * vec4(transformed, 1.0);${hasFreeze ? '\n  _swN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;' : ''}
#endif
vVlcShoreWP = _swP.xyz;${hasFreeze ? '\nvVlcShoreWN = normalize(_swN);' : ''}${useVertexWaterZ ? '\nvVlcWaterZ = aWaterZ;' : ''}`);
    }
    const wzExpr = useVertexWaterZ ? 'vVlcWaterZ' : 'uVlcWaterZ';
    const freezeDecl = hasFreeze
      ? 'varying vec3 vVlcShoreWN;\nuniform float uVlcShoreFreeze;\nuniform float uVlcPondFreeze;\nuniform vec3 uVlcFrostSnowCol;\n'
      : '';
    const embFreezeExpr = hasFreeze
      ? (useVertexWaterZ ? '(abs(vVlcWaterZ - uVlcWaterZ) < 0.05 ? uVlcShoreFreeze : uVlcPondFreeze)' : 'uVlcShoreFreeze')
      : '0.0';
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vVlcShoreWP;${useVertexWaterZ ? '\nvarying float vVlcWaterZ;' : ''}
${freezeDecl}uniform float uVlcWaterZ;
uniform float uVlcShoreRain;
${shader.fragmentShader.includes('vlcSN(') ? '' : SHORE_NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float _swStepFrost = 0.0;
float _swEmbF = ${embFreezeExpr};
{
  float _swNoise = vlcSN(vVlcShoreWP.xz * 1.45) * 0.65 + vlcSN(vVlcShoreWP.xz * 4.8 + 3.1) * 0.35;
  float _hAbove = vVlcShoreWP.y - ${wzExpr} - (_swNoise - 0.5) * 0.09;
  float _capRise = ${(maxRise).toFixed(3)} + uVlcShoreRain * 0.14;
  float _wetBand = (1.0 - smoothstep(-0.04, _capRise, _hAbove)) * (1.0 - _swEmbF * 0.86);
  float _subZone = 1.0 - smoothstep(0.0, 0.22, _hAbove);
  if (_wetBand > 0.002) {
    // Wet porous masonry darkening (0.48x in splash zone, smooth capillary fade up to maxRise)
    float _dark = mix(1.0, mix(0.68, 0.48, _subZone), _wetBand);
    diffuseColor.rgb *= _dark;
    // Subtle olive-emerald biofilm / algae belt strictly in 0..0.24 m waterline zone
    float _algNoise = vlcSN(vVlcShoreWP.xz * 3.2 + vec2(vVlcShoreWP.y * 6.0, 7.4));
    float _algae = _subZone * smoothstep(0.28, 0.78, _algNoise) * ${algaeStrength.toFixed(3)} * (1.0 - _swEmbF * 0.92);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.044, 0.072, 0.034), _algae);
    float _lumS = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    if (_lumS < 0.032) diffuseColor.rgb *= (0.032 / max(_lumS, 1e-4));
  }${hasFreeze ? `
  if (_swEmbF > 0.01) {
    float _upStep = smoothstep(0.65, 0.85, vVlcShoreWN.y) * (1.0 - smoothstep(0.12, 0.24, _hAbove));
    _swStepFrost = clamp(_swEmbF * _upStep, 0.0, 1.0);
    if (_swStepFrost > 0.002) {
      vec3 _stepSnow = clamp(vec3(0.76, 0.80, 0.85) * (0.96 + 0.06 * _swNoise), vec3(0.0), vec3(0.84));
      diffuseColor.rgb = mix(diffuseColor.rgb, _stepSnow, _swStepFrost);
    }
  }` : ''}
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{
  float _swNoiseR = vlcSN(vVlcShoreWP.xz * 1.45) * 0.65 + vlcSN(vVlcShoreWP.xz * 4.8 + 3.1) * 0.35;
  float _hAboveR = vVlcShoreWP.y - ${wzExpr} - (_swNoiseR - 0.5) * 0.09;
  float _wetR = (1.0 - smoothstep(-0.04, ${(maxRise).toFixed(3)} + uVlcShoreRain * 0.14, _hAboveR)) * (1.0 - _swEmbF);
  float _subR = 1.0 - smoothstep(0.0, 0.22, _hAboveR);
  if (_wetR > 0.002) {
    float _targetR = mix(0.26, 0.09 + 0.08 * _swNoiseR, _subR);
    roughnessFactor = mix(roughnessFactor, min(roughnessFactor, _targetR), _wetR);
  }${hasFreeze ? `
  if (_swStepFrost > 0.002) {
    roughnessFactor = mix(roughnessFactor, 0.86, _swStepFrost);
  }` : ''}
}`);
    if (hasFreeze) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `{
  if (_swStepFrost > 0.002) {
    vec3 _stepTarget = uVlcFrostSnowCol * 0.96;
    vec3 _stepExtra = max(vec3(0.0), outgoingLight - _stepTarget);
    outgoingLight = mix(outgoingLight, _stepTarget + _stepExtra * 0.65, _swStepFrost * 0.92);
  }
}
#include <opaque_fragment>`);
    }
  });
}

// World-space stratified alpine granite detail shader (quartz speckle, dark rock fissures,
// velvety crown moss & scale-invariant Mikkelsen micro-bump relief — eliminates smooth Play-Doh rocks!).
export function patchGraniteRock(material, { mossStrength = 0.62, relief = 0.34 } = {}) {
  if (!material || material.userData?.__vlcGranite) return material;
  material.userData ||= {};
  material.userData.__vlcGranite = true;
  return chainCompile(material, `vlc-granite-${mossStrength.toFixed(2)}-${relief.toFixed(2)}`, (shader) => {
    if (!shader.vertexShader.includes('vVlcRockWP')) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vVlcRockWP;\nvarying vec3 vVlcRockWN;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 _rkP = modelMatrix * vec4(transformed, 1.0);
vec3 _rkN = mat3(modelMatrix) * objectNormal;
#ifdef USE_INSTANCING
  _rkP = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  _rkN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;
#endif
vVlcRockWP = _rkP.xyz;
vVlcRockWN = normalize(_rkN);`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vVlcRockWP;
varying vec3 vVlcRockWN;
${shader.fragmentShader.includes('vlcSN(') ? '' : SHORE_NOISE_GLSL}
float vlcRkFbm(vec2 p) {
  mat2 r1 = mat2(0.80, -0.60, 0.60, 0.80);
  mat2 r2 = mat2(0.54, 0.84, -0.84, 0.54);
  float v = vlcSN(p) * 0.52;
  v += vlcSN(r1 * p * 2.13 + vec2(4.7, 1.9)) * 0.30;
  v += vlcSN(r2 * p * 4.47 + vec2(-2.3, 6.1)) * 0.18;
  return v;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float _rkRelief = 0.0;
float _rkMoss = 0.0;
{
  // Triplanar-blended rotated fBm eliminates vertical UV stretching & axis-aligned grid artifacts!
  vec3 _tw = pow(abs(vVlcRockWN), vec3(3.0));
  _tw /= max(1e-4, _tw.x + _tw.y + _tw.z);
  float _fXY = vlcRkFbm(vVlcRockWP.xy * 1.45);
  float _fZY = vlcRkFbm(vVlcRockWP.zy * 1.45 + vec2(3.1, -1.7));
  float _fXZ = vlcRkFbm(vVlcRockWP.xz * 1.45 + vec2(-2.4, 5.2));
  float _fbm = _fZY * _tw.x + _fXZ * _tw.y + _fXY * _tw.z;

  float _gXY = vlcRkFbm(vVlcRockWP.xy * 5.4 + vec2(1.7, 4.3));
  float _gZY = vlcRkFbm(vVlcRockWP.zy * 5.4 + vec2(-3.2, 2.1));
  float _gXZ = vlcRkFbm(vVlcRockWP.xz * 5.4 + vec2(5.1, -2.8));
  float _grain = _gZY * _tw.x + _gXZ * _tw.y + _gXY * _tw.z;

  // Natural inclined alpine granite bedding strata & subtle weathered crevice shading
  float _strata = sin((vVlcRockWP.y * 3.8 + vVlcRockWP.x * 0.55) + _fbm * 4.4) * 0.5 + 0.5;
  float _crev = smoothstep(0.42, 0.16, _fbm * 0.72 + _strata * 0.28);
  float _lichen = smoothstep(0.64, 0.82, _fbm) * smoothstep(0.25, 0.78, vVlcRockWN.y);

  // Authentic weathered granite mineral palette (warm quartz/feldspar speckles, cool slate pockets)
  vec3 _granVar = mix(vec3(0.84, 0.85, 0.87), vec3(1.14, 1.11, 1.04), _grain * 0.62 + _strata * 0.38);
  diffuseColor.rgb *= _granVar;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.15, 1.13, 1.05), _lichen * 0.34);
  diffuseColor.rgb *= (1.0 - _crev * 0.28);

  // Velvety olive-emerald alpine moss thriving organically on upward-facing boulder crowns & shelves
  float _mNoise = vlcRkFbm(vVlcRockWP.xz * 1.15 + vec2(4.8, -2.1));
  _rkMoss = smoothstep(0.44, 0.82, vVlcRockWN.y + (_mNoise - 0.5) * 0.38) * smoothstep(0.36, 0.72, _mNoise) * ${(mossStrength).toFixed(3)};
  vec3 _mossCol = mix(vec3(0.052, 0.098, 0.036), vec3(0.105, 0.165, 0.052), _grain);
  diffuseColor.rgb = mix(diffuseColor.rgb, _mossCol, _rkMoss);

  float _lumR = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  if (_lumR < 0.032) diffuseColor.rgb *= (0.032 / max(_lumR, 1e-4));
  // Smooth organic rock relief height (continuous C1 fBm + strata -> zero blocky grid lines!)
  _rkRelief = _fbm * 0.62 + _strata * 0.28 + _grain * 0.10;
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.92, _rkMoss * 0.75);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 _rdpx = dFdx(vViewPosition);
  vec3 _rdpy = dFdy(vViewPosition);
  float _rdhx = dFdx(_rkRelief);
  float _rdhy = dFdy(_rkRelief);
  vec3 _rr1 = cross(_rdpy, normal);
  vec3 _rr2 = cross(normal, _rdpx);
  float _rdet = dot(_rdpx, _rr1);
  float _rdFade = 1.0 - smoothstep(14.0, 48.0, length(vViewPosition));
  if (abs(_rdet) > 1e-6 && _rdFade > 0.01) {
    vec3 _rGrad = sign(_rdet) * (_rdhx * _rr1 + _rdhy * _rr2);
    vec3 _rPert = normalize(abs(_rdet) * normal - _rGrad * (${(relief * 0.42).toFixed(3)} * _rdFade));
    if (all(equal(_rPert, _rPert))) normal = _rPert;
  }
}`);
  });
}

// Full-City Winter Snow Blanket shader patch (0.0 cost & pixel-identical when uCitySnow <= 0.01!):
// Accumulates calibrated matte winter snow (linear Y <= 0.83, roughness 0.86) on upward-facing
// exterior roofs, parapets, cornices, pergolas, bridge decks, garden stones & Hero Villa Aurelia eaves,
// while excluding indoor sheltered interiors (Hero Villa Aurelia, Surya Mahal, Raj Niwas, Pebble Cove).
export function patchWinterSnowRoof(material, sharedUniforms, {
  minNormalY = 0.54,
  maxNormalY = 0.86,
  snowStrength = 0.94,
} = {}) {
  if (!material || material.userData?.__vlcSnowRoofPatched || !sharedUniforms) return material;
  if (material.transparent || material.isShaderMaterial || (material.metalness ?? 0) >= 0.65) return material;
  const isEm = (material.emissiveIntensity || 0) > 0.12 && material.emissive && (material.emissive.r + material.emissive.g + material.emissive.b) > 0.08;
  if (isEm) return material;
  material.userData ||= {};
  material.userData.__vlcSnowRoofPatched = true;
  const snowUniform = sharedUniforms.uCitySnow || { value: 0.0 };
  const key = `vlc-snowroof-${minNormalY.toFixed(2)}-${maxNormalY.toFixed(2)}-${snowStrength.toFixed(2)}`;
  return chainCompile(material, key, (shader) => {
    shader.uniforms.uVlcCitySnow = snowUniform;
    if (!shader.vertexShader.includes('vVlcSnWP')) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vVlcSnWP;\nvarying vec3 vVlcSnWN;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 _snP = modelMatrix * vec4(transformed, 1.0);
vec3 _snN = mat3(modelMatrix) * objectNormal;
#ifdef USE_INSTANCING
  _snP = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  _snN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;
#endif
vVlcSnWP = _snP.xyz;
vVlcSnWN = normalize(_snN);`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vVlcSnWP;
varying vec3 vVlcSnWN;
uniform float uVlcCitySnow;
${shader.fragmentShader.includes('vlcSN(') ? '' : SHORE_NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float _vlcSnCov = 0.0;
if (uVlcCitySnow > 0.01) {
  float _pX = vVlcSnWP.x;
  float _pY = -vVlcSnWP.z;
  float _hY = vVlcSnWP.y;
  // Keep indoor enterable interiors 100% cozy and snow-free while blanketing roofs, eaves, terraces & gardens!
  float _inHero = step(0.22, _pX) * step(_pX, 19.60) * step(0.22, _pY) * step(_pY, 19.60) * step(_hY, 6.08);
  float _inSurya = step(143.0, _pX) * step(_pX, 157.6) * step(10.8, _pY) * step(_pY, 41.2) * step(_hY, 6.52);
  float _inPebble = step(136.5, _pX) * step(_pX, 151.5) * step(-33.6, _pY) * step(_pY, -21.4) * step(_hY, 2.95);
  float _inRajCore = step(-59.5, _pX) * step(_pX, -31.0) * step(-103.5, _pY) * step(_pY, -84.5) * step(_hY, 5.45);
  float _inRajCourt = step(-51.5, _pX) * step(_pX, -37.5) * step(-98.2, _pY) * step(_pY, -89.8);
  float _inRajSheesh = step(-64.4, _pX) * step(_pX, -59.0) * step(-108.5, _pY) * step(_pY, -83.5) * step(_hY, 5.45);
  float _inRaj = clamp(_inRajCore * (1.0 - _inRajCourt) + _inRajSheesh, 0.0, 1.0);
  float _inShelter = clamp(_inHero + _inSurya + _inPebble + _inRaj, 0.0, 1.0);
  if (_inShelter < 0.5) {
    float _snDrift = vlcSN(vVlcSnWP.xz * 0.28) * 0.62 + vlcSN(vVlcSnWP.xz * 1.45 + 4.7) * 0.38;
    float _snUp = smoothstep(${minNormalY.toFixed(3)}, ${maxNormalY.toFixed(3)}, vVlcSnWN.y + (_snDrift - 0.5) * 0.16);
    _vlcSnCov = clamp(uVlcCitySnow * _snUp * ${snowStrength.toFixed(3)}, 0.0, 0.95);
    if (_vlcSnCov > 0.004) {
      vec3 _snCol = clamp(vec3(0.75, 0.79, 0.83) * (0.95 + 0.08 * _snDrift), vec3(0.0), vec3(0.835));
      diffuseColor.rgb = mix(diffuseColor.rgb, _snCol, _vlcSnCov);
    }
  }
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (_vlcSnCov > 0.004) {
  roughnessFactor = mix(roughnessFactor, 0.86, _vlcSnCov);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (_vlcSnCov > 0.02) {
  normal = normalize(mix(normal, nonPerturbedNormal, _vlcSnCov * 0.72));
}`);
  });
}

// Tactile paving shader patch:
//   - Traffic-polished paver centers / micro-variation
//   - Curb-corner damp moss & drifted blossom flecks along low/edge crevices
//   - Height-masked rain puddles (reads roughnessMap.a ORM+Height when available!)
//   - Animated concentric raindrop ripples perturbing normal inside standing puddles!
//   - Winter City Snow Mode: brushed-clear damp walking center + snow-packed joints & edge drifts!
export function patchTactilePaving(material, sharedUniforms, {
  porosity = 0.60,
  mossAmt = 0.26,
  puddleBias = 0.0,
  crownPolish = 0.14,
} = {}) {
  if (!material || material.userData?.__vlcTactile) return material;
  material.userData ||= {};
  material.userData.__vlcTactile = true;
  const snowUniform = sharedUniforms.uCitySnow || { value: 0.0 };
  return chainCompile(material, `vlc-pave2-${porosity.toFixed(3)}-${mossAmt.toFixed(3)}-${puddleBias.toFixed(3)}-${crownPolish.toFixed(3)}`, (shader) => {
    shader.uniforms.uRainWet = sharedUniforms.uWet || sharedUniforms.uRain;
    shader.uniforms.uPaveRain = sharedUniforms.uRain;
    shader.uniforms.uPaveTime = sharedUniforms.uTime;
    shader.uniforms.uPaveSnow = snowUniform;
    if (!shader.vertexShader.includes('vVlcWP')) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vVlcWP;\nvarying vec3 vVlcWN;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 _pvW = modelMatrix * vec4(transformed, 1.0);
vec3 _pvN = mat3(modelMatrix) * objectNormal;
#ifdef USE_INSTANCING
  _pvW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  _pvN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;
#endif
vVlcWP = _pvW.xyz;
vVlcWN = normalize(_pvN);`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vVlcWP;
varying vec3 vVlcWN;
uniform float uRainWet;
uniform float uPaveRain;
uniform float uPaveTime;
uniform float uPaveSnow;
float vlcPH(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vlcPN(vec2 x){ vec2 i=floor(x),f=fract(x); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(vlcPH(i),vlcPH(i+vec2(1.0,0.0)),u.x),mix(vlcPH(i+vec2(0.0,1.0)),vlcPH(i+vec2(1.0,1.0)),u.x),u.y); }
vec2 vlcPuddleRipples(vec2 wp, float t) {
  vec2 grad = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    float sc = i == 0 ? 1.15 : 1.85;
    vec2 g = wp * sc;
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    float r = vlcPH(cell + float(i) * 19.3);
    float age = fract(t * (0.95 + r * 0.55) + r);
    vec2 c = (vec2(vlcPH(cell + 3.7), vlcPH(cell + 8.9)) - 0.5) * 0.44;
    vec2 d = f - c;
    float dist = length(d) + 1e-4;
    float wave = dist - age * 0.46;
    float env = exp(-abs(wave) * 24.0) * (1.0 - age) * smoothstep(0.02, 0.08, dist);
    grad += (d / dist) * cos(wave * 68.0) * env;
  }
  return grad;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float _vlcTexH = 0.55;
float _vlcPuddle = 0.0;
float _vlcPaveSnow = 0.0;
float _vlcUp = smoothstep(0.55, 0.90, vVlcWN.y);
#ifdef USE_ROUGHNESSMAP
  _vlcTexH = texture2D(roughnessMap, vRoughnessMapUv).a;
#endif
{
  float _mac = vlcPN(vVlcWP.xz * 0.14) * 0.58 + vlcPN(vVlcWP.xz * 0.52 + 5.7) * 0.28 + vlcPN(vVlcWP.xz * 1.9 + 1.3) * 0.14;
  float _clayTint = vlcPN(vVlcWP.xz * 1.35 + 3.1);
  // Subtle organic stone/kiln-clay macro-variation (breaks up large single-color plazas without crushing reflectance)
  diffuseColor.rgb *= (0.91 + 0.18 * _mac) * mix(vec3(0.955, 0.985, 1.015), vec3(1.045, 0.990, 0.955), _clayTint);

  // Damp moss nestled inside low paver mortar joints & curb edges (linear Y ~ 0.082)
  float _joint = 1.0 - smoothstep(0.12, 0.52, _vlcTexH);
  float _mossPatch = smoothstep(0.54, 0.82, vlcPN(vVlcWP.xz * 0.42 + 11.2));
  float _mossMask = _joint * _mossPatch * _vlcUp * ${(mossAmt).toFixed(3)} * (0.75 + 0.65 * uRainWet) * (1.0 - uPaveSnow * 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.095, 0.038), clamp(_mossMask, 0.0, 0.55));

  // Delicate organic drifted blush sakura petals (~2 cm ellipses, NEVER blocky 18 cm square tiles!)
  vec2 _pGrid = vVlcWP.xz * 5.2;
  vec2 _pId = floor(_pGrid);
  float _pCell = vlcPH(_pId);
  float _petalZone = smoothstep(0.66, 0.88, vlcPN(vVlcWP.xz * 0.09 + 2.1)) * (1.0 - uPaveSnow);
  if (_pCell > 0.965 && _petalZone > 0.25 && _vlcUp > 0.7) {
    vec2 _pOff = fract(_pGrid) - vec2(0.24 + 0.52 * vlcPH(_pId + 4.1), 0.24 + 0.52 * vlcPH(_pId + 9.7));
    float _pAng = _pCell * 6.28318;
    float _ca = cos(_pAng), _sa = sin(_pAng);
    vec2 _pRot = vec2(_pOff.x * _ca - _pOff.y * _sa, (_pOff.x * _sa + _pOff.y * _ca) * 1.65);
    float _pDot = smoothstep(0.11, 0.045, length(_pRot));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.48, 0.56), _pDot * 0.52 * _petalZone);
  }

  // Height-masked standing puddles: fill mortar hollows & low depressions first (frozen off in Snow Mode)
  float _effRain = uRainWet * (1.0 - clamp(uPaveSnow, 0.0, 1.0));
  if (_effRain > 0.01) {
    float _basin = vlcPN(vVlcWP.xz * 0.24) * 0.62 + vlcPN(vVlcWP.xz * 0.78 + 4.3) * 0.38 + ${(puddleBias).toFixed(3)};
    float _waterLevel = _effRain * 0.76 + (_basin - 0.5) * 0.68;
    _vlcPuddle = smoothstep(0.0, 0.22, _waterLevel - _vlcTexH * 0.62) * _vlcUp * smoothstep(0.08, 0.45, _effRain);
    // Physical porous wet darkening (water fills micro-pores, reducing diffuse back-scatter)
    float _dampDark = mix(1.0, ${(porosity).toFixed(3)}, _effRain * (0.68 + 0.32 * _vlcPuddle));
    diffuseColor.rgb *= _dampDark;
    float _lumW = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    if (_lumW < 0.030) diffuseColor.rgb *= (0.030 / max(_lumW, 1e-4));
  }

  // Winter Snow City Mode: snow packs into paver mortar joints + soft drifted winter blankets while brushed tracks reveal stone!
  if (uPaveSnow > 0.01) {
    float _pInHero = step(0.22, vVlcWP.x) * step(vVlcWP.x, 19.60) * step(0.22, -vVlcWP.z) * step(-vVlcWP.z, 19.60) * step(vVlcWP.y, 6.08);
    if (_pInHero < 0.5) {
      float _snDrift = vlcPN(vVlcWP.xz * 0.22) * 0.58 + vlcPN(vVlcWP.xz * 0.85 + 3.4) * 0.42;
      float _jointSnow = _joint * 0.88;
      float _bankDrift = smoothstep(0.26, 0.72, _snDrift + (0.52 - _vlcTexH) * 0.36);
      _vlcPaveSnow = clamp(uPaveSnow * _vlcUp * max(_jointSnow, _bankDrift * 0.86), 0.0, 0.90);
      vec3 _pSnCol = clamp(vec3(0.75, 0.79, 0.84) * (0.95 + 0.07 * _snDrift), vec3(0.0), vec3(0.835));
      // Subtle winter dampness on the swept-clear terracotta/stone walking center
      diffuseColor.rgb *= mix(1.0, 0.84, uPaveSnow * (1.0 - _vlcPaveSnow));
      diffuseColor.rgb = mix(diffuseColor.rgb, _pSnCol, _vlcPaveSnow);
    }
  }
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{
  // Traffic-polished stone/cobble crown centers (slightly smoother on raised faces)
  float _crown = smoothstep(0.55, 0.92, _vlcTexH) * _vlcUp;
  float _wearBand = smoothstep(0.32, 0.78, vlcPN(vVlcWP.xz * 0.18 - 3.4));
  roughnessFactor = clamp(roughnessFactor - _crown * _wearBand * ${(crownPolish).toFixed(3)}, 0.22, 0.98);
  float _effRainR = uRainWet * (1.0 - clamp(uPaveSnow, 0.0, 1.0));
  if (_effRainR > 0.01) {
    float _wetFilmR = mix(0.24, 0.028, _vlcPuddle);
    roughnessFactor = mix(roughnessFactor, min(roughnessFactor, _wetFilmR), _effRainR * (0.72 + 0.28 * _vlcPuddle));
  }
  if (_vlcPaveSnow > 0.01) {
    roughnessFactor = mix(roughnessFactor, 0.86, _vlcPaveSnow);
  } else if (uPaveSnow > 0.01) {
    roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.42), uPaveSnow * 0.55);
  }
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (_vlcPuddle > 0.04) {
  // Standing puddle flattens underlying stone micro-normal toward flat horizontal + animated concentric rain ripples!
  vec3 _upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec2 _rip = vlcPuddleRipples(vVlcWP.xz, uPaveTime) * 0.085 * uPaveRain;
  vec3 _ripWorld = normalize(vec3(-_rip.x, 1.0, -_rip.y));
  vec3 _ripView = normalize((viewMatrix * vec4(_ripWorld, 0.0)).xyz);
  normal = normalize(mix(normal, mix(_upView, _ripView, 0.92), _vlcPuddle * 0.88));
} else if (_vlcPaveSnow > 0.04) {
  normal = normalize(mix(normal, nonPerturbedNormal, _vlcPaveSnow * 0.72));
}`);
  });
}

// Staggered evening house window lighting hook: modulates emissive per world-space building/window cell
// so neighbor bungalow & townhouse windows wake up gradually across 17:30..20:30!
// `rooms`: the geometry carries real room numbers (window-rooms.js), so a lamp, a half-drawn blind and a dark house
// belong to whole windows. Otherwise blocks of world space decide.
const WINDOW_ROOM_VARYING = 'varying vec2 vWinRoom;';
export function patchStaggeredWindows(material, sharedUniforms, { rooms = false } = {}) {
  if (!material || material.userData?.__vlcStagWin) return material;
  material.userData ||= {};
  material.userData.__vlcStagWin = true;
  if (rooms) {
    return chainCompile(material, 'vlc-stagger-win-rooms', (shader) => {
      shader.uniforms.uClockHour = sharedUniforms.uClockHour;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${WINDOW_ROOM_VARYING}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWinRoom = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${WINDOW_ROOM_VARYING}\nuniform float uClockHour;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float _r = floor(vWinRoom.x + 0.002) / 64.0;                       // who lives here
  float _r2 = fract(_r * 37.7 + 0.13), _r3 = fract(_r * 17.3 + 0.41);
  float _onEvening = smoothstep(17.1 + _r * 2.1, 17.7 + _r * 2.1, uClockHour);
  float _onMorning = 1.0 - smoothstep(5.6 + _r * 1.1, 6.4 + _r * 1.1, uClockHour);
  float _bed = 1.0 - (1.0 - step(0.5, _r)) * smoothstep(21.3 + _r * 1.6, 21.6 + _r * 1.6, uClockHour);   // half of them turn in before midnight
  float _home = step(0.28, _r) * _bed;                                // some rooms stay dark all evening
  float _tw = clamp(max(_onEvening, _onMorning * 0.65), 0.0, 1.0);
  float _fall = 0.66 + 0.44 * smoothstep(0.0, 1.0, vWinRoom.y);       // the lamp hangs from the ceiling
  float _hem = 1.0 - 0.62 * fract(_r * 53.1), _blind = step(0.55, _r3) * smoothstep(_hem, _hem + max(fwidth(vWinRoom.y), 1e-3) * 1.5, vWinRoom.y);
  float _level = mix(0.32 + 0.68 * _r, (0.05 + 0.95 * _home) * (0.42 + 0.76 * _r2) * _fall * (1.0 - 0.48 * _blind), _tw);
  totalEmissiveRadiance *= _level * mix(vec3(1.12, 0.82, 0.54), vec3(1.0, 0.98, 0.90), fract(_r * 91.3));
}`);
    });
  }
  return chainCompile(material, 'vlc-stagger-win', (shader) => {
    shader.uniforms.uClockHour = sharedUniforms.uClockHour;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWinWP;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 _winP = modelMatrix * vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  _winP = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
#endif
vWinWP = _winP.xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWinWP;
uniform float uClockHour;
float _winH(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 _cell = floor(vWinWP * vec3(0.45, 0.40, 0.45));
  float _r = _winH(_cell);
  // Staggered activation across dusk transition + warm-to-amber lamp temperature variety
  float _onEvening = smoothstep(17.1 + _r * 2.1, 17.7 + _r * 2.1, uClockHour);
  float _onMorning = 1.0 - smoothstep(5.6 + _r * 1.1, 6.4 + _r * 1.1, uClockHour);
  float _curtainOff = step(0.14, _r); // ~14% of rooms stay quietly unlit
  float _twFactor = max(_onEvening, _onMorning * 0.65);
  // Respect non-clock grade overrides (when emissiveIntensity is already boosted high at dusk/aurora/rain)
  float _stagger = mix(0.32 + 0.68 * _r, (0.18 + 0.82 * _curtainOff) * (0.45 + 0.55 * _r), clamp(_twFactor, 0.0, 1.0));
  vec3 _tempShift = mix(vec3(1.06, 0.90, 0.72), vec3(0.96, 1.02, 1.08), _r * 0.55);
  totalEmissiveRadiance *= _stagger * _tempShift;
}`);
  });
}

// Unified botanical alpha-card shader patch: ZERO constant emissive, view-dependent subsurface
// translucency + physically intermittent traveling wind gusts & occasional gust-triggered leaf flutter!
// perVertex: read translucency / sway / droop from the aVlcBot attribute (x, y * BOTCARD_SWAY_SCALE, z) instead of baking
// them into the program, so differently tuned cards can share one draw (draw-merge.js).
export const BOTCARD_SWAY_SCALE = 0.25;
export function patchBotanicalCard(material, sharedUniforms, { translucency = 0.36, swayAmp = 0.045, droopWeight = 0.0, perVertex = false } = {}) {
  if (!material || material.userData?.__vlcBotCard) return material;
  material.userData ||= {};
  material.userData.__vlcBotCard = true;
  material.userData.__vlcBotParams = { translucency, swayAmp, droopWeight, perVertex: Boolean(perVertex) };
  const droopX = perVertex ? '_bDroop' : (droopWeight).toFixed(2);
  const swayX = perVertex ? '_bSway' : (swayAmp).toFixed(4);
  const transX = perVertex ? 'vVlcBotTrans' : (translucency).toFixed(3);
  const key = perVertex ? 'vlc-botcard3-attr' : `vlc-botcard2-${translucency.toFixed(3)}-${swayAmp.toFixed(4)}-${droopWeight.toFixed(2)}`;
  return chainCompile(material, key, (shader) => {
    shader.uniforms.uBotTime = sharedUniforms.uTime;
    shader.uniforms.uBotRain = sharedUniforms.uRain;
    shader.uniforms.uBotWindDir = sharedUniforms.uWindDir;
    shader.uniforms.uBotWindStr = sharedUniforms.uWindStrength;
    shader.uniforms.uBotGust = sharedUniforms.uGustPhase;
    shader.uniforms.uBotSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uBotSunCol = sharedUniforms.uSunCol;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uBotTime;
uniform float uBotRain;
uniform vec2 uBotWindDir;
uniform float uBotWindStr;
uniform float uBotGust;
${perVertex ? 'attribute vec4 aVlcBot;\nvarying float vVlcBotTrans;' : ''}
${shader.vertexShader.includes('vlcSampleWindGust(') ? '' : GLSL_WIND_GUST_FN}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{${perVertex ? `
  float _bDroop = aVlcBot.z;
  float _bSway = aVlcBot.y * ${BOTCARD_SWAY_SCALE.toFixed(2)};
  vVlcBotTrans = aVlcBot.x;` : ''}
  vec3 _bw = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #ifdef USE_INSTANCING
    _bw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  #endif
  float _tip = clamp(mix(uv.y, 1.0 - uv.y, ${droopX}), 0.0, 1.0);
  vec2 _wg = vlcSampleWindGust(_bw.xz, uBotTime - 0.22 * _tip, uBotWindDir, uBotWindStr, uBotRain); // a stem bends first, its flower a moment later
  float _gust = _wg.x;
  float _flutEnv = _wg.y;
  vec2 _wn = normalize(uBotWindDir + vec2(1e-4));
  vec2 _wp = vec2(-_wn.y, _wn.x);
  // Gentle ambient breeze shimmer + lively gust-coupled petal/leaf rustle!
  float _ph = uBotTime * 1.42 + _bw.x * 0.58 + _bw.z * 0.44 + _bw.y * 0.85;
  float _lean = (_gust * 0.58 + sin(_ph) * 0.42 * _gust) * ${swayX} * _tip;
  float _cross = cos(_ph * 0.82 + _bw.z * 0.35) * 0.34 * _gust * ${swayX} * _tip;
  float _flutAmp = 0.24 + 0.76 * _flutEnv;
  float _rustle = (sin(uBotTime * 5.8 + _bw.x * 4.3 + _bw.z * 3.7) * 0.56
                 + cos(uBotTime * 9.8 + _bw.y * 5.9 + _bw.x * 2.1) * 0.30
                 + sin(uBotTime * 13.4 + _bw.z * 6.1) * 0.14)
                * 0.36 * _flutAmp * ${swayX} * _tip;
  vec3 _wOff = vec3(
    _wn.x * (_lean + _rustle) + _wp.x * _cross,
    -abs(_lean) * 0.22 * (1.0 - ${droopX}) + _rustle * 0.24,
    _wn.y * (_lean + _rustle) + _wp.y * _cross
  );
  #ifdef USE_INSTANCING
    mat3 _im = mat3(modelMatrix) * mat3(instanceMatrix);
  #else
    mat3 _im = mat3(modelMatrix);
  #endif
  transformed += vec3(
    dot(_im[0], _wOff) / max(1e-4, dot(_im[0], _im[0])),
    dot(_im[1], _wOff) / max(1e-4, dot(_im[1], _im[1])),
    dot(_im[2], _wOff) / max(1e-4, dot(_im[2], _im[2]))
  );
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uBotSunDir;
uniform vec3 uBotSunCol;${perVertex ? '\nvarying float vVlcBotTrans;' : ''}`)
      .replace('#include <opaque_fragment>', `{
  vec3 _sunV = normalize((viewMatrix * vec4(uBotSunDir, 0.0)).xyz);
  // vViewPosition = -mvPosition (surface->camera), so normalize(-vViewPosition) is look ray (camera->surface).
  // Backlit foliage translucency peaks when looking toward the sun: dot(lookRay, toSun) -> +1.
  float _back = pow(max(dot(normalize(-vViewPosition), _sunV), 0.0), 2.6);
  float _wrap = max(0.0, (dot(normal, _sunV) + 0.45) / 1.45) * 0.35;
  float _sunElev = smoothstep(-0.04, 0.22, uBotSunDir.y);
  outgoingLight += diffuseColor.rgb * uBotSunCol * (_back + _wrap) * ${transX} * _sunElev;
}
#include <opaque_fragment>`);
  });
}

// Aerodynamic wind-cloth shader for sailboat sails, bow pennants, canopies & lakeside sheer curtains.
// Uses intermittent traveling gust fronts + trailing-edge traveling wave flutter (0 extra draw calls!).
export function patchWindCloth(material, sharedUniforms, { amp = 0.085, freq = 5.4, pinMode = 'uvx' } = {}) {
  if (!material || material.userData?.__vlcWindCloth) return material;
  material.userData ||= {};
  material.userData.__vlcWindCloth = true;
  const pinExpr = pinMode === 'top'
    ? 'smoothstep(0.0, 0.85, 1.0 - uv.y)'
    : pinMode === 'bottom'
      ? 'smoothstep(0.0, 0.85, uv.y)'
      : 'smoothstep(0.0, 0.85, uv.x)';
  return chainCompile(material, `vlc-cloth-${amp.toFixed(3)}-${freq.toFixed(2)}-${pinMode}`, (shader) => {
    shader.uniforms.uClothTime = sharedUniforms.uTime;
    shader.uniforms.uClothRain = sharedUniforms.uRain;
    shader.uniforms.uClothWindDir = sharedUniforms.uWindDir;
    shader.uniforms.uClothWindStr = sharedUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uClothTime;
uniform float uClothRain;
uniform vec2 uClothWindDir;
uniform float uClothWindStr;
${shader.vertexShader.includes('vlcSampleWindGust(') ? '' : GLSL_WIND_GUST_FN}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec3 _cw = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #ifdef USE_INSTANCING
    _cw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  #endif
  float _free = ${pinExpr};
  vec2 _cg = vlcSampleWindGust(_cw.xz, uClothTime, uClothWindDir, uClothWindStr, uClothRain);
  float _billow = (0.35 + 0.65 * _cg.x) * (0.45 + 0.55 * sin(uClothTime * 1.4 + _cw.x * 0.25 + _cw.z * 0.22));
  float _ripple = sin(uv.x * 8.2 + uv.y * 3.6 - uClothTime * ${freq.toFixed(2)} + _cw.x * 0.6) * (0.32 + 0.82 * _cg.y);
  // Combine smooth transverse surface-normal wave flutter with subtle downwind aerodynamic billow!
  vec3 _locN = length(objectNormal) > 1e-4 ? normalize(objectNormal) : vec3(1.0, 0.0, 0.0);
  vec2 _wn = normalize(uClothWindDir + vec2(1e-4));
  vec3 _wOff = vec3(_wn.x * _billow * 0.42, _ripple * 0.14, _wn.y * _billow * 0.42) * ${amp.toFixed(4)} * _free;
  #ifdef USE_INSTANCING
    mat3 _im = mat3(modelMatrix) * mat3(instanceMatrix);
  #else
    mat3 _im = mat3(modelMatrix);
  #endif
  vec3 _locWind = vec3(
    dot(_im[0], _wOff) / max(1e-4, dot(_im[0], _im[0])),
    dot(_im[1], _wOff) / max(1e-4, dot(_im[1], _im[1])),
    dot(_im[2], _wOff) / max(1e-4, dot(_im[2], _im[2]))
  );
  transformed += _locN * (_ripple * 0.68 * ${amp.toFixed(4)} * _free) + _locWind;
}`);
  });
}

// Physically realistic Architectural Glass shader (0 extra draw calls!):
//   - True Schlick Fresnel (F0 = 0.04 for glass) -> crisp sky/garden mirror at oblique angles,
//     clear look-through into a 3D parallax interior room box straight-on!
//   - Procedural interior room depth (walls, ceiling, sheer linen side curtains, warm lamp depth)
//     + subtle hand-rolled glass normal micro-wave so facades never look like flat blue stickers!
export function patchArchitecturalGlass(material, sharedUniforms, {
  roomScale = 2.4,
  curtainAmt = 0.52,
  warmBoost = 0.35,
  rooms = false,   // room numbers in uv (window-rooms.js): curtains hang at the window's own edges
} = {}) {
  if (!material || material.userData?.__vlcArchGlass) return material;
  material.userData ||= {};
  material.userData.__vlcArchGlass = true;
  return chainCompile(material, `vlc-archglass-${roomScale.toFixed(2)}-${curtainAmt.toFixed(2)}-${warmBoost.toFixed(2)}${rooms ? '-rooms' : ''}`, (shader) => {
    shader.uniforms.uGlClock = sharedUniforms.uClockHour;
    shader.uniforms.uGlSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uGlSunCol = sharedUniforms.uSunCol;
    shader.uniforms.uGlRain = sharedUniforms.uRain;
    if (!shader.vertexShader.includes('vVlcGlWP')) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vVlcGlWP;\nvarying vec3 vVlcGlWN;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 _glP = modelMatrix * vec4(transformed, 1.0);
vec3 _glN = mat3(modelMatrix) * objectNormal;
#ifdef USE_INSTANCING
  _glP = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  _glN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;
#endif
vVlcGlWP = _glP.xyz;
vVlcGlWN = normalize(_glN);`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vVlcGlWP;
varying vec3 vVlcGlWN;
uniform float uGlClock;
uniform vec3 uGlSunDir;
uniform vec3 uGlSunCol;
uniform float uGlRain;
float _glH(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // Subtle blown-glass thermal pane wave breaks flat-sticker reflections into authentic curved glass!
  float _gw1 = sin(vVlcGlWP.x * 3.7 + vVlcGlWP.z * 3.1 + vVlcGlWP.y * 2.4) * 0.016;
  float _gw2 = cos(vVlcGlWP.y * 4.9 - vVlcGlWP.x * 2.6 + vVlcGlWP.z * 2.8) * 0.014;
  normal = normalize(normal + vec3(_gw1, _gw2, 0.0));
}`)
      .replace('#include <opaque_fragment>', `{
  vec3 _glV = normalize(cameraPosition - vVlcGlWP);
  vec3 _glNBase = normalize(vVlcGlWN);
  // Subtle blown-glass world-space micro-wave gives live organic ripples in window sky reflections!
  float _gwW1 = sin(vVlcGlWP.x * 3.7 + vVlcGlWP.z * 3.1 + vVlcGlWP.y * 2.4) * 0.022;
  float _gwW2 = cos(vVlcGlWP.y * 4.9 - vVlcGlWP.x * 2.6 + vVlcGlWP.z * 2.8) * 0.018;
  vec3 _glUp = abs(_glNBase.y) > 0.92 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 _glRight = normalize(cross(_glUp, _glNBase));
  vec3 _glOrthoUp = normalize(cross(_glNBase, _glRight));
  vec3 _glN = normalize(_glNBase + _glRight * _gwW1 + _glOrthoUp * _gwW2);
  float _glNdv = max(dot(_glN, _glV), 0.02);
  // Real dielectric architectural glass Fresnel (F0 = 0.04 at normal -> 0.92 at grazing + soft double-pane sheen)
  float _glF = clamp(0.04 + 0.92 * pow(1.0 - _glNdv, 5.0), 0.04, 0.92);

  // Tangent basis on window plane for raycast 3D interior room parallax
  vec3 _glLocV = vec3(dot(-_glV, _glRight), dot(-_glV, _glOrthoUp), dot(-_glV, _glNBase));
  ${rooms ? `vec2 _glCellUV = vec2(fract(vWinRoom.x + 0.002) / 0.98, vWinRoom.y);
  float _glSeed = floor(vWinRoom.x + 0.002) / 64.0;` : `vec2 _glCellUV = fract(vec2(dot(vVlcGlWP, _glRight), dot(vVlcGlWP, _glOrthoUp)) / ${roomScale.toFixed(2)});
  vec3 _glRoomId = floor(vVlcGlWP * vec3(0.32, 0.30, 0.32));
  float _glSeed = _glH(_glRoomId);`}

  // Single-ray interior box intersection (back wall at z = -0.82, ceiling/floor at y = 0..1)
  float _invZ = 1.0 / max(0.20, abs(_glLocV.z));
  vec2 _backUV = clamp(_glCellUV + _glLocV.xy * (_invZ * 0.58), 0.0, 1.0);
  float _wallShade = 0.52 + 0.48 * smoothstep(0.10, 0.88, _backUV.y);
  float _sideVign = smoothstep(0.0, 0.22, _backUV.x) * smoothstep(1.0, 0.78, _backUV.x);
  // Subtle pleated sheer linen curtains framing left & right edges of each room
  float _curtEdge = max(smoothstep(0.26, 0.02, _glCellUV.x), smoothstep(0.74, 0.98, _glCellUV.x));
  float _pleat = 0.82 + 0.18 * sin(_glCellUV.x * 46.0 + _glSeed * 12.0);
  float _curt = _curtEdge * _pleat * ${curtainAmt.toFixed(2)} * step(0.18, _glSeed);

  // Warm shadowed interior room palette (plaster wall + wood furniture depth + soft warm pendant)
  float _dayVis = smoothstep(-0.04, 0.26, uGlSunDir.y);
  vec3 _roomWall = mix(vec3(0.048, 0.046, 0.044), vec3(0.155, 0.138, 0.116), _wallShade * _sideVign) * (0.45 + 0.55 * _dayVis);
  vec3 _curtCol = vec3(0.38, 0.35, 0.31) * (0.38 + 0.62 * _dayVis);
  vec3 _interior = mix(_roomWall, _curtCol, _curt * 0.74);
  // Subtle interior ceiling lamp warmth (brightens naturally toward dusk / golden hour / rain)
  float _lampMask = exp(-length((_backUV - vec2(0.5, 0.58)) * vec2(2.2, 2.8)) * 2.2);
  float _eveGlow = max(smoothstep(16.6, 18.4, uGlClock), (1.0 - smoothstep(5.5, 7.2, uGlClock)) * 0.65);
  float _warmLit = clamp(_eveGlow * 0.85 + uGlRain * 0.28 + ${warmBoost.toFixed(2)} * 0.22, 0.0, 1.15);
  _interior += vec3(0.95, 0.64, 0.30) * _lampMask * _warmLit * (0.42 + 0.58 * _glSeed);

  // Crisp analytic sky + horizon + subtle ground bounce reflection (strictly excluding window self-emissive!)
  vec3 _glR = reflect(-_glV, _glN);
  vec3 _skyTop = mix(vec3(0.04, 0.09, 0.18), vec3(0.24, 0.46, 0.76), _dayVis);
  vec3 _skyHor = mix(vec3(0.10, 0.13, 0.20), vec3(0.64, 0.74, 0.84), _dayVis);
  vec3 _gndRefl = mix(vec3(0.03, 0.04, 0.03), vec3(0.18, 0.24, 0.16), _dayVis);
  vec3 _glEnv = _glR.y >= 0.0
    ? mix(_skyHor, _skyTop, clamp(pow(max(_glR.y, 1e-4), 0.65), 0.0, 1.0))
    : mix(_skyHor * 0.75, _gndRefl, clamp(-_glR.y * 2.2, 0.0, 1.0));
  vec3 _pbrLit = max(vec3(0.0), outgoingLight - totalEmissiveRadiance);
  vec3 _glRefl = mix(_glEnv, _pbrLit, 0.50);

  // Double-pane glass optical composite: Fresnel sky/garden reflection + transmitted 3D room + preserved evening glow!
  float _reflMix = clamp(max(_glF, 0.16 * _dayVis), 0.04, 0.92);
  vec3 _transEm = totalEmissiveRadiance * mix(0.62, 1.0, _sideVign) * (1.0 - _glF * 0.35);
  vec3 _glassComposite = mix(_interior, _glRefl, _reflMix) + _transEm;
  outgoingLight = mix(outgoingLight, _glassComposite, 0.88);
}
#include <opaque_fragment>`);
  });
}

// View-angle structural iridescence shader for Indian Blue Peacock (Pavo cristatus) plumage:
// real peacock feathers shift from deep cobalt/royal-blue at normal incidence to luminous
// turquoise-emerald and warm bronze-gold shimmer at grazing angles via keratin thin-film optics!
export function patchIridescentPlumage(material, { strength = 0.62, shiftScale = 1.0 } = {}) {
  if (!material || material.userData?.__vlcIrid) return material;
  material.userData ||= {};
  material.userData.__vlcIrid = true;
  return chainCompile(material, `vlc-irid-${strength.toFixed(2)}-${shiftScale.toFixed(2)}`, (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `{
  vec3 _irV = normalize(vViewPosition);
  vec3 _irN = normalize(normal);
  float _irNdv = clamp(abs(dot(_irN, _irV)), 0.0, 1.0);
  float _irFres = pow(1.0 - _irNdv, 2.2);
  // Thin-film structural interference shift: royal cobalt -> cyan-teal -> emerald-gold sheen
  vec3 _irTeal = vec3(0.06, 0.42, 0.46);
  vec3 _irGold = vec3(0.46, 0.36, 0.08);
  vec3 _irTint = mix(_irTeal, _irGold, smoothstep(0.32, 0.88, _irFres * ${shiftScale.toFixed(2)}));
  float _irLum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
  // Strictly energy-conserving iridescence scaled by actual scene illumination (stays dark at night!)
  float _irLightScale = clamp(_irLum * 2.1, 0.0, 1.15);
  outgoingLight = mix(outgoingLight, outgoingLight * 0.72 + _irTint * _irLightScale, _irFres * ${strength.toFixed(3)});
}
#include <opaque_fragment>`);
  });
}

// Bleed opaque RGB into transparent pixels (leaving alpha untouched) + optionally lift dark opaque texels.
// Prevents WebGL LinearMipmapLinearFilter from blending alpha-tested card edges with (0,0,0,0) black!
export function bleedAlphaCanvas(cv, fallbackRgb = [220, 224, 212], minLinearY = 0) {
  const ctx = cv?.getContext?.('2d');
  if (!ctx?.getImageData || !ctx?.putImageData) return cv;
  const w = cv.width | 0, h = cv.height | 0;
  if (w <= 0 || h <= 0) return cv;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const toLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const total = w * h;
  const filled = new Uint8Array(total);
  let sumR = 0, sumG = 0, sumB = 0, sumN = 0;
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    if (d[i + 3] < 8) continue;
    if (minLinearY > 0) {
      let r = toLin(d[i] / 255), g = toLin(d[i + 1] / 255), b = toLin(d[i + 2] / 255);
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (y < minLinearY) {
        if (y < 1e-5) { r = minLinearY; g = minLinearY; b = minLinearY; }
        else { const k = minLinearY / y; r = Math.min(1, r * k); g = Math.min(1, g * k); b = Math.min(1, b * k); }
        d[i] = Math.min(255, Math.round(toSrgb(r) * 255));
        d[i + 1] = Math.min(255, Math.round(toSrgb(g) * 255));
        d[i + 2] = Math.min(255, Math.round(toSrgb(b) * 255));
      }
    }
    filled[p] = 1;
    sumR += d[i]; sumG += d[i + 1]; sumB += d[i + 2]; sumN++;
  }
  const fbR = sumN ? Math.round(sumR / sumN) : fallbackRgb[0];
  const fbG = sumN ? Math.round(sumG / sumN) : fallbackRgb[1];
  const fbB = sumN ? Math.round(sumB / sumN) : fallbackRgb[2];
  const nextFilled = new Uint8Array(total);
  const tmpRgb = new Uint8ClampedArray(total * 3);
  for (let pass = 0; pass < 3; pass++) {
    nextFilled.set(filled);
    let anyNew = false;
    for (let y = 0; y < h; y++) {
      const y0 = y > 0 ? y - 1 : 0, y1 = y + 1 < h ? y + 1 : h - 1;
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (filled[p]) continue;
        const x0 = x > 0 ? x - 1 : 0, x1 = x + 1 < w ? x + 1 : w - 1;
        let nr = 0, ng = 0, nb = 0, nc = 0;
        for (let ny = y0; ny <= y1; ny++) {
          const row = ny * w;
          for (let nx = x0; nx <= x1; nx++) {
            const np = row + nx;
            if (!filled[np]) continue;
            const ni = np * 4;
            nr += d[ni]; ng += d[ni + 1]; nb += d[ni + 2]; nc++;
          }
        }
        if (nc > 0) {
          tmpRgb[p * 3] = Math.round(nr / nc);
          tmpRgb[p * 3 + 1] = Math.round(ng / nc);
          tmpRgb[p * 3 + 2] = Math.round(nb / nc);
          nextFilled[p] = 2;
          anyNew = true;
        }
      }
    }
    if (!anyNew) break;
    for (let p = 0; p < total; p++) {
      if (nextFilled[p] === 2) {
        const i = p * 4;
        d[i] = tmpRgb[p * 3];
        d[i + 1] = tmpRgb[p * 3 + 1];
        d[i + 2] = tmpRgb[p * 3 + 2];
        filled[p] = 1;
      }
    }
  }
  for (let p = 0; p < total; p++) {
    if (!filled[p]) {
      const i = p * 4;
      d[i] = fbR; d[i + 1] = fbG; d[i + 2] = fbB;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// High-craft procedural canvas alpha-tested botanical card textures (work 100% offline in file://!).
export function makeFlowerSprayCardTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);
  const rnd = mulberry32(41723);
  // Slender arching botanical stems & narrow basal foliage blades so flower beds read organic, never blocky!
  ctx.lineCap = 'round';
  const blooms = [];
  for (let i = 0; i < 24; i++) {
    const f = i / 23;
    const angle = (f - 0.5) * 1.9 + (rnd() - 0.5) * 0.22;
    const len = 62 + rnd() * 124;
    const bx = 128 + (rnd() - 0.5) * 76;
    const by = 248;
    const tx = Math.max(24, Math.min(232, bx + Math.sin(angle) * len * 0.65));
    const ty = Math.max(24, Math.min(208, by - Math.cos(angle) * len));
    blooms.push([tx, ty, 12 + rnd() * 11, 5 + (i % 3)]);
    ctx.strokeStyle = 'rgba(182,206,162,0.92)';
    ctx.lineWidth = 2.4 + rnd() * 1.4;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + tx) * 0.5 + (rnd() - 0.5) * 18, (by + ty) * 0.54, tx, ty);
    ctx.stroke();
    // Delicate paired lance leaves along lower/mid stem
    if (i % 2 === 0) {
      const lx = bx + (tx - bx) * 0.42;
      const ly = by + (ty - by) * 0.42;
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(angle + s * 0.72);
        ctx.fillStyle = 'rgba(176,204,154,0.94)';
        ctx.beginPath();
        ctx.ellipse(s * 12, 0, 14, 4.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  // Fine delicate multi-petal garden blossoms (geraniums, petunias, cosmos & dahlias — vertexColors set hue!)
  for (let i = 0; i < blooms.length; i++) {
    const [cx, cy, pr, pCount] = blooms[i];
    const shade = 232 + Math.floor(rnd() * 22);
    for (let p = 0; p < pCount; p++) {
      const pa = (p / pCount) * Math.PI * 2 + rnd() * 0.35;
      const px = cx + Math.cos(pa) * pr * 0.62;
      const py = cy + Math.sin(pa) * pr * 0.62;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(pa);
      const gr = ctx.createRadialGradient(-pr * 0.15, 0, 1, 0, 0, pr * 0.74);
      gr.addColorStop(0, `rgba(${shade},${shade},${shade},0.99)`);
      gr.addColorStop(0.72, `rgba(${shade - 16},${shade - 16},${shade - 12},0.96)`);
      gr.addColorStop(1, `rgba(${shade - 32},${shade - 32},${shade - 26},0.0)`);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 0.66, pr * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Delicate warm golden stamen eye
    ctx.fillStyle = 'rgba(238,220,162,0.96)';
    ctx.beginPath();
    ctx.arc(cx, cy, pr * 0.21, 0, Math.PI * 2);
    ctx.fill();
  }
  bleedAlphaCanvas(c, [232, 232, 224], 0.50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function makeWisteriaRacemeCardTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 192; c.height = 384;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 192, 384);
  const rnd = mulberry32(88217);
  // Central slender hanging peduncle stem (pale luminous neutral so vertexColors control exact dielectric albedo)
  ctx.strokeStyle = 'rgba(198,206,184,0.88)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(96, 12);
  ctx.quadraticCurveTo(104, 190, 94, 362);
  ctx.stroke();
  // Tapered cascading wisteria raceme florets (broad dense crown -> delicate hanging lilac tip!)
  const rows = 26;
  for (let r = 0; r < rows; r++) {
    const f = r / (rows - 1);
    const y = 20 + f * 336;
    const spread = (1 - Math.pow(f, 1.15)) * 58 + 7;
    const florets = Math.max(2, Math.round((1 - f * 0.72) * 8));
    for (let k = 0; k < florets; k++) {
      const fx = 96 + (rnd() - 0.5) * 2 * spread;
      const fy = y + (rnd() - 0.5) * 14;
      const rx = (11 + rnd() * 7) * (1 - f * 0.35);
      const ry = (15 + rnd() * 9) * (1 - f * 0.30);
      const val = Math.round(188 + f * 58 + (rnd() - 0.5) * 28);
      const cv = Math.max(150, Math.min(252, val));
      const gr = ctx.createRadialGradient(fx - rx * 0.2, fy - ry * 0.2, 1, fx, fy, ry);
      gr.addColorStop(0, `rgba(${cv},${cv},${cv},0.98)`);
      gr.addColorStop(0.72, `rgba(${cv - 24},${cv - 26},${cv - 18},0.92)`);
      gr.addColorStop(1, `rgba(${cv - 40},${cv - 44},${cv - 30},0.0)`);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.ellipse(fx, fy, rx, ry, (rnd() - 0.5) * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  bleedAlphaCanvas(c, [224, 220, 228], 0.42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function makeGrassTuftCardTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 128, 128);
  const rnd = mulberry32(55109);
  for (let i = 0; i < 22; i++) {
    const bx = 18 + (i / 21) * 92 + (rnd() - 0.5) * 6;
    const tipX = bx + (rnd() - 0.5) * 34;
    const tipY = 18 + rnd() * 58;
    const w = 3.2 + rnd() * 3.0;
    const gr = ctx.createLinearGradient(bx, 128, tipX, tipY);
    gr.addColorStop(0, 'rgba(198,214,178,0.98)');
    gr.addColorStop(0.55, 'rgba(222,236,204,0.96)');
    gr.addColorStop(1, 'rgba(240,248,224,0.0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.5, 128);
    ctx.quadraticCurveTo((bx + tipX) * 0.5, (128 + tipY) * 0.48, tipX, tipY);
    ctx.quadraticCurveTo((bx + tipX) * 0.5 + w * 0.35, (128 + tipY) * 0.52, bx + w * 0.5, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Tiny clover leaves at tuft base for soft curb-to-lawn organic transition
  for (let k = 0; k < 5; k++) {
    const cx = 24 + rnd() * 80, cy = 86 + rnd() * 26;
    ctx.fillStyle = 'rgba(208,228,188,0.94)';
    for (let l = 0; l < 3; l++) {
      const a = l * 2.094 + rnd() * 0.4;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  bleedAlphaCanvas(c, [212, 226, 194], 0.52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function makeFloatingPetalTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 64, 64);
  // Delicate notched sakura/wisteria oval petal with translucent edge
  const gr = ctx.createRadialGradient(32, 34, 4, 32, 32, 26);
  gr.addColorStop(0, 'rgba(255,232,242,0.98)');
  gr.addColorStop(0.68, 'rgba(248,204,226,0.90)');
  gr.addColorStop(1, 'rgba(242,188,218,0.0)');
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.moveTo(32, 54);
  ctx.bezierCurveTo(10, 44, 10, 18, 25, 12);
  ctx.lineTo(32, 18);
  ctx.lineTo(39, 12);
  ctx.bezierCurveTo(54, 18, 54, 44, 32, 54);
  ctx.closePath();
  ctx.fill();
  bleedAlphaCanvas(c, [250, 216, 234], 0.55);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// Helper: append a pair of crossed angled botanical alpha-tested quads into a bucket (Z-up coords).
export function addCrossedCard(out, cx, cy, cz, w, h, yaw, col, tilt = 0.18, droop = false) {
  const hw = w * 0.5;
  const zBot = droop ? cz - h : cz;
  const zTop = droop ? cz : cz + h;
  const c0 = droop ? [col[0] * 1.04, col[1] * 1.04, col[2] * 1.04] : [col[0] * 0.90, col[1] * 0.90, col[2] * 0.90];
  const c1 = droop ? [col[0] * 0.86, col[1] * 0.86, col[2] * 0.86] : col;
  for (let p = 0; p < 2; p++) {
    const a = yaw + p * (Math.PI * 0.5);
    const ux = Math.cos(a) * hw, uy = Math.sin(a) * hw;
    const nx = -Math.sin(a), ny = Math.cos(a);
    const lean = (p === 0 ? tilt : -tilt) * h;
    // Upright tufts stay anchored at zBot and flare at zTop; drooping wisteria stays anchored at zTop and swings at zBot.
    const bLean = droop ? lean : 0;
    const tLean = droop ? 0 : lean;
    const b0 = [cx - ux + nx * bLean, cy - uy + ny * bLean, zBot];
    const b1 = [cx + ux + nx * bLean, cy + uy + ny * bLean, zBot];
    const t1 = [cx + ux + nx * tLean, cy + uy + ny * tLean, zTop];
    const t0 = [cx - ux + nx * tLean, cy - uy + ny * tLean, zTop];
    // Bent upward-biased spherical normal prevents harsh flat card shading flips
    const n = [nx * 0.35, ny * 0.35, 0.936];
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    out.pos.push(
      b0[0], b0[2], -b0[1], b1[0], b1[2], -b1[1], t1[0], t1[2], -t1[1],
      b0[0], b0[2], -b0[1], t1[0], t1[2], -t1[1], t0[0], t0[2], -t0[1],
    );
    for (let k = 0; k < 6; k++) out.nor.push(n[0], n[2], -n[1]);
    out.uv.push(
      uvs[0][0], uvs[0][1], uvs[1][0], uvs[1][1], uvs[2][0], uvs[2][1],
      uvs[0][0], uvs[0][1], uvs[2][0], uvs[2][1], uvs[3][0], uvs[3][1],
    );
    out.col.push(
      c0[0], c0[1], c0[2], c0[0], c0[1], c0[2], c1[0], c1[1], c1[2],
      c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], c1[0], c1[1], c1[2],
    );
  }
}

// ---- Cached Procedural Heritage PBR Texture Generators (Node-safe, VRAM-lean ~8 MB total) ----
const _heritageTexCache = new Map();

function _makeHeightMaps(size, heightAt, roughAt, strength = 2.4) {
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size; nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d');
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size; rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');
  if (!nCtx || !rCtx) return { normalMap: null, roughnessMap: null };

  const hGrid = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      hGrid[y * size + x] = heightAt(x / size, v);
    }
  }
  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const nd = nImg.data, rd = rImg.data;
  const at = (x, y) => hGrid[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      nd[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;

      const rv = Math.max(0.08, Math.min(0.98, roughAt(x / size, v, hGrid[y * size + x])));
      const rb = Math.round(rv * 255);
      rd[idx] = rb; rd[idx + 1] = rb; rd[idx + 2] = rb; rd[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.needsUpdate = true;
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.needsUpdate = true;
  return { normalMap, roughnessMap };
}

function _tileNoise(u, v, freq, seed = 0) {
  const x = u * freq, y = v * freq;
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (ix, iy) => {
    const mx = ((ix % freq) + freq) % freq;
    const my = ((iy % freq) + freq) % freq;
    const n = Math.sin(mx * 127.1 + my * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

// 1. Tileable Veined Makrana Ashlar Marble PBR set (neutral-high calibrated sRGB so vertexColors control exact albedo!)
export function getHeritageMarbleTex() {
  if (typeof document === 'undefined') return null;
  if (_heritageTexCache.has('marble')) return _heritageTexCache.get('marble');
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(S, S);
  const d = img.data;
  const rows = 8, cols = 4;
  const blockH = (u, v) => {
    const ry = v * rows;
    const ri = Math.floor(ry);
    const fy = ry - ri;
    const shift = (ri % 2) * 0.5;
    const rx = (u * cols + shift) % cols;
    const ci = Math.floor(rx);
    const fx = rx - ci;
    const jointY = Math.min(fy, 1 - fy);
    const jointX = Math.min(fx, 1 - fx) * (rows / cols);
    const joint = Math.min(jointX, jointY);
    const bevel = Math.min(1, joint / 0.042);
    const bid = ((ri * 17 + ci * 31) % 23) / 23;
    const n1 = _tileNoise(u, v, 8, 1.3);
    const n2 = _tileNoise(u, v, 16, 4.7);
    const n3 = _tileNoise(u, v, 32, 9.2);
    const vein = Math.pow(Math.abs(Math.sin((u * 2.0 + v * 1.0 + n1 * 0.55 + n2 * 0.22) * Math.PI * 3.0)), 0.35);
    return { bevel, bid, vein, grain: n2 * 0.6 + n3 * 0.4 };
  };
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const { bevel, bid, vein, grain } = blockH(u, v);
      // Neutral-warm ashlar luminance (~0.84..0.94 sRGB) so vertexColor sets true weathered Makrana ivory
      const tone = 228 + (bid - 0.5) * 14 + (grain - 0.5) * 8 - (1 - vein) * 20;
      const grout = 0.78 + 0.22 * bevel;
      const r = Math.max(150, Math.min(246, Math.round(tone * grout)));
      const g = Math.max(146, Math.min(244, Math.round((tone - 2) * grout)));
      const b = Math.max(138, Math.min(238, Math.round((tone - 7) * grout)));
      const i = (y * S + x) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const { normalMap, roughnessMap } = _makeHeightMaps(
    256,
    (u, v) => {
      const { bevel, vein, grain } = blockH(u, v);
      return bevel * 0.72 + vein * 0.14 + grain * 0.14;
    },
    (u, v) => {
      const { bevel, vein, grain } = blockH(u, v);
      // Physical honed-to-weathered Makrana marble roughness [0.48..0.82] (eliminates shiny bathroom-tile glare!)
      return bevel < 0.45 ? 0.84 : 0.48 + (1 - vein) * 0.14 + grain * 0.12;
    },
    1.35,
  );
  const res = { map, normalMap, roughnessMap };
  _heritageTexCache.set('marble', res);
  return res;
}

// 2. Tileable Weathered Jaisalmer Carved Honey Sandstone PBR set (512 albedo + 256 normal/rough)
export function getHeritageSandstoneTex() {
  if (typeof document === 'undefined') return null;
  if (_heritageTexCache.has('sandstone')) return _heritageTexCache.get('sandstone');
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(S, S);
  const d = img.data;
  const rows = 10, cols = 4;
  const sandH = (u, v) => {
    const ry = v * rows;
    const ri = Math.floor(ry);
    const fy = ry - ri;
    const shift = (ri % 2) * 0.5;
    const rx = (u * cols + shift) % cols;
    const ci = Math.floor(rx);
    const fx = rx - ci;
    const joint = Math.min(Math.min(fy, 1 - fy), Math.min(fx, 1 - fx) * (rows / cols));
    const bevel = Math.min(1, joint / 0.055);
    const bid = ((ri * 29 + ci * 13 + ri * ci * 7) % 19) / 19;
    const strata = Math.sin((v * 24 + _tileNoise(u, v, 8, 2.7) * 1.4) * Math.PI) * 0.5 + 0.5;
    const grit = _tileNoise(u, v, 32, 6.1) * 0.65 + _tileNoise(u, v, 64, 11.4) * 0.35;
    const pit = grit < 0.22 ? (0.22 - grit) * 2.5 : 0;
    return { bevel, bid, strata, grit, pit };
  };
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const { bevel, bid, strata, grit, pit } = sandH(u, v);
      const base = 224 + (bid - 0.5) * 26 + (strata - 0.5) * 14 + (grit - 0.5) * 14 - pit * 22;
      const grout = 0.68 + 0.32 * bevel;
      const i = (y * S + x) * 4;
      d[i] = Math.max(120, Math.min(246, Math.round(base * grout)));
      d[i + 1] = Math.max(112, Math.min(238, Math.round((base - 8) * grout)));
      d[i + 2] = Math.max(98, Math.min(224, Math.round((base - 20) * grout)));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const { normalMap, roughnessMap } = _makeHeightMaps(
    256,
    (u, v) => {
      const { bevel, strata, grit, pit } = sandH(u, v);
      return bevel * 0.65 + strata * 0.14 + grit * 0.21 - pit * 0.25;
    },
    (u, v) => {
      const { bevel, grit } = sandH(u, v);
      return bevel < 0.45 ? 0.92 : 0.68 + grit * 0.22;
    },
    2.4,
  );
  const res = { map, normalMap, roughnessMap };
  _heritageTexCache.set('sandstone', res);
  return res;
}

// 3. Tileable Udaipur Royal Pietra Dura Inlaid Marble Palace Floor PBR set
export function getPietraDuraTex() {
  if (typeof document === 'undefined') return null;
  if (_heritageTexCache.has('pietraDura')) return _heritageTexCache.get('pietraDura');
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Calibrated honed Makrana cream-ivory marble base
  ctx.fillStyle = '#ddd5c6';
  ctx.fillRect(0, 0, S, S);
  const rnd = mulberry32(99104);
  // Subtle natural marble clouding & veining
  for (let i = 0; i < 48; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(155,144,126,0.16)' : 'rgba(232,226,214,0.20)';
    ctx.lineWidth = 1.5 + rnd() * 4.0;
    ctx.beginPath();
    const y0 = rnd() * S;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(S * 0.33, y0 + (rnd() - 0.5) * 90, S * 0.66, y0 + (rnd() - 0.5) * 90, S, y0 + (rnd() - 0.5) * 40);
    ctx.stroke();
  }

  // Outer carved slate-jasper inlaid border frame
  ctx.strokeStyle = '#7e3a32';
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, S - 36, S - 36);
  ctx.strokeStyle = '#c0984c';
  ctx.lineWidth = 4;
  ctx.strokeRect(32, 32, S - 64, S - 64);

  // Corner floral jade & ochre inlay rosettes
  for (const [cx, cy] of [[56, 56], [S - 56, 56], [56, S - 56], [S - 56, S - 56]]) {
    ctx.fillStyle = '#3f6a56';
    ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c89b48';
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
  }

  // Central Pietra Dura 8-point lotus star medallion (Taj Lake Palace courtyard & Darbar floor!)
  const cx = S * 0.5, cy = S * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.rotate(k * Math.PI * 0.25);
    ctx.fillStyle = k === 0 ? '#cfc4b0' : '#d8cfc0';
    ctx.strokeStyle = '#8b3e34';
    ctx.lineWidth = 6;
    ctx.fillRect(-124, -124, 248, 248);
    ctx.strokeRect(-124, -124, 248, 248);
    ctx.restore();
  }
  // 16 inlaid semi-precious lotus petals (muted malachite, jasper crimson, lapis & ochre)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#8c3430' : '#3a6856';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.quadraticCurveTo(16, -68, 0, -108);
    ctx.quadraticCurveTo(-16, -68, 0, -24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c9a050';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#c79c48';
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e2dacb';
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Crisp stone slab hairline joints
  ctx.strokeStyle = 'rgba(98,90,78,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, S - 3, S - 3);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const { normalMap, roughnessMap } = _makeHeightMaps(
    256,
    (u, v) => {
      const edge = Math.min(Math.min(u, 1 - u), Math.min(v, 1 - v));
      const r = Math.hypot(u - 0.5, v - 0.5);
      const ring = Math.abs(r - 0.24) < 0.015 ? -0.14 : 0;
      return Math.min(1, edge / 0.025) * 0.80 + ring + _tileNoise(u, v, 16, 3.1) * 0.08;
    },
    (u, v) => {
      const edge = Math.min(Math.min(u, 1 - u), Math.min(v, 1 - v));
      // Silk-honed palace Pietra Dura marble floor [0.40..0.76] (rich soft sheen, zero blinding mirror streaks!)
      return edge < 0.02 ? 0.78 : 0.40 + _tileNoise(u, v, 12, 7.2) * 0.14;
    },
    1.3,
  );
  const res = { map, normalMap, roughnessMap };
  _heritageTexCache.set('pietraDura', res);
  return res;
}

// 3b. Venetian & Lake Como Warm Honey-Cream Travertine + Geometric Verona Stone Inlay Bridge Deck PBR set
//     UV layout: u = across bridge width [0..1], v = along bridge span (repeating cleanly every ~3.4 m!)
export function getVenetianTravertineTex() {
  if (typeof document === 'undefined') return null;
  if (_heritageTexCache.has('venetianTravertine')) return _heritageTexCache.get('venetianTravertine');
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const rnd = mulberry32(84217);
  // Warm honed Istrian / Roman travertine base (strictly inside linear dielectric [0.18, 0.72])
  ctx.fillStyle = '#d7ccb8';
  ctx.fillRect(0, 0, S, S);

  // Staggered ashlar travertine stone blocks across the central pedestrian walk [68..444]
  const rows = 8;
  const rh = S / rows;
  const travTones = ['#dcd2bf', '#d2c6b1', '#e0d7c5', '#cabfa9', '#d8ceba', '#cfc3ad'];
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    const cols = r % 2 === 0 ? [68, 162, 256, 350, 444] : [68, 118, 212, 300, 394, 444];
    for (let k = 0; k < cols.length - 1; k++) {
      const x0 = cols[k], x1 = cols[k + 1];
      ctx.fillStyle = travTones[Math.floor(rnd() * travTones.length)];
      ctx.fillRect(x0 + 1.5, y0 + 1.5, x1 - x0 - 3, rh - 3);
      // Natural horizontal travertine sedimentary mineral striations
      for (let st = 0; st < 4; st++) {
        ctx.fillStyle = st % 2 === 0 ? 'rgba(136,124,106,0.10)' : 'rgba(238,232,220,0.12)';
        const sy = y0 + 5 + rnd() * (rh - 10);
        ctx.fillRect(x0 + 4, sy, x1 - x0 - 8, 1.5 + rnd() * 2.5);
      }
      // Honed stone ashlar joint
      ctx.strokeStyle = 'rgba(118,108,94,0.52)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, rh - 2);
    }
  }

  // Bilateral Venetian Verona rose-terracotta & slate-taupe decorative runner bands framing both sides!
  for (const [bx0, bx1, innerEdge] of [[0, 68, 68], [444, 512, 444]]) {
    ctx.fillStyle = '#c8bca7';
    ctx.fillRect(bx0, 0, bx1 - bx0, S);
    // Warm Verona terracotta stone strip
    const tx0 = bx0 === 0 ? 14 : 464;
    ctx.fillStyle = '#a46450';
    ctx.fillRect(tx0, 0, 34, S);
    // Subtle ashlar stone joints across border runner
    for (let r = 0; r < rows; r++) {
      const ry = r * rh;
      ctx.strokeStyle = 'rgba(104,90,76,0.55)';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(bx0, ry); ctx.lineTo(bx1, ry); ctx.stroke();
      // Subtle cream-gold inlaid square pips inside Verona border
      ctx.fillStyle = '#dcd0b8';
      ctx.fillRect(tx0 + 12, ry + rh * 0.5 - 5, 10, 10);
    }
    // Crisp dark-taupe serpentine pencil inlay separating border from ashlar travertine field
    ctx.fillStyle = '#6f675d';
    ctx.fillRect(innerEdge - (bx0 === 0 ? 6 : 0), 0, 6, S);
  }

  // Elegant Florentine / Venetian inlaid diamond-medallion centerline (repeats seamlessly every tile!)
  for (const cy of [S * 0.25, S * 0.75]) {
    const cx = S * 0.5;
    // Outer taupe-stone diamond collar
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#6d665c';
    ctx.beginPath();
    ctx.moveTo(0, -68); ctx.lineTo(68, 0); ctx.lineTo(0, 68); ctx.lineTo(-68, 0); ctx.closePath();
    ctx.fill();
    // Cream-ivory travertine bevel frame
    ctx.fillStyle = '#e0d6c2';
    ctx.beginPath();
    ctx.moveTo(0, -58); ctx.lineTo(58, 0); ctx.lineTo(0, 58); ctx.lineTo(-58, 0); ctx.closePath();
    ctx.fill();
    // Warm Verona rose-terracotta inner lozenge
    ctx.fillStyle = '#9f5d4b';
    ctx.beginPath();
    ctx.moveTo(0, -44); ctx.lineTo(44, 0); ctx.lineTo(0, 44); ctx.lineTo(-44, 0); ctx.closePath();
    ctx.fill();
    // Subtle sage-serpentine 4-petal geometric rosette + honey-ochre center stone
    ctx.fillStyle = '#647664';
    ctx.beginPath();
    ctx.moveTo(0, -28); ctx.lineTo(10, -10); ctx.lineTo(28, 0); ctx.lineTo(10, 10);
    ctx.lineTo(0, 28); ctx.lineTo(-10, 10); ctx.lineTo(-28, 0); ctx.lineTo(-10, -10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c49c56';
    ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Delicate double Verona-stone connecting runner linking centerline medallions
  ctx.fillStyle = 'rgba(159,93,75,0.72)';
  ctx.fillRect(S * 0.5 - 3, 0, 6, S * 0.25 - 66);
  ctx.fillRect(S * 0.5 - 3, S * 0.25 + 66, 6, S * 0.5 - 132);
  ctx.fillRect(S * 0.5 - 3, S * 0.75 + 66, 6, S * 0.25 - 66);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const { normalMap, roughnessMap } = _makeHeightMaps(
    256,
    (u, v) => {
      const rowF = (v * 8) % 1;
      const hJoint = Math.min(rowF, 1 - rowF) < 0.032 ? 0.25 : 1.0;
      const bEdge = (Math.abs(u - 68 / 512) < 0.012 || Math.abs(u - 444 / 512) < 0.012) ? 0.35 : 1.0;
      return hJoint * bEdge * (0.82 + _tileNoise(u, v, 20, 4.3) * 0.14);
    },
    (u, v) => {
      const rowF = (v * 8) % 1;
      const inJoint = Math.min(rowF, 1 - rowF) < 0.032;
      return inJoint ? 0.88 : 0.52 + _tileNoise(u, v, 14, 9.1) * 0.16;
    },
    1.5,
  );
  const res = { map, normalMap, roughnessMap };
  _heritageTexCache.set('venetianTravertine', res);
  return res;
}

// 3c. Warm Hand-Laid Dutch Herringbone Terracotta-Rose Clinker Brick PBR set (Amsterdam / Bruges canal bridges!)
export function getDutchHerringboneBrickTex() {
  if (typeof document === 'undefined') return null;
  if (_heritageTexCache.has('dutchHerringbone')) return _heritageTexCache.get('dutchHerringbone');
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Warm sand-lime mortar bed
  ctx.fillStyle = '#9c9284';
  ctx.fillRect(0, 0, S, S);
  const rnd = mulberry32(61409);
  // Warm kiln-fired Dutch waalformaat clinker brick palette (harmonizes seamlessly with terracotta promenades!)
  const brickPal = ['#a45946', '#975040', '#b16750', '#8d4c3e', '#ab604b', '#9e5c4a', '#b67159', '#884f44'];
  // Exact seamless 45-degree-offset herringbone brick weave on an integer grid (unit u = 32 px, brick = 2u x 1u = 64x32)
  const u = 32;
  const N = S / u; // 16 cells across -> wraps seamlessly on both X and Y!
  const drawBrick = (gx, gy, horiz) => {
    const col = brickPal[Math.floor(rnd() * brickPal.length)];
    const w = (horiz ? 2 : 1) * u - 4;
    const h = (horiz ? 1 : 2) * u - 4;
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const px = gx * u + 2 + ox;
        const py = gy * u + 2 + oy;
        if (px + w < 0 || px > S || py + h < 0 || py > S) continue;
        ctx.fillStyle = col;
        ctx.fillRect(px, py, w, h);
        // Subtle hand-molded top bevel & kiln patina
        ctx.fillStyle = 'rgba(240,224,204,0.10)';
        ctx.fillRect(px + 2, py + 2, w - 4, 3);
        ctx.fillStyle = 'rgba(54,34,26,0.12)';
        ctx.fillRect(px + 2, py + h - 4, w - 4, 2.5);
      }
    }
  };
  for (let iy = 0; iy < N; iy++) {
    for (let ix = 0; ix < N; ix++) {
      // Exact disjoint 2x1 herringbone partition on Z/4Z: H at d≡0 covers {0,1}, V at d≡3 covers {3,2}!
      const phase = ((ix - iy) % 4 + 4) % 4;
      if (phase === 0) drawBrick(ix, iy, true);
      else if (phase === 3) drawBrick(ix, iy, false);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const { normalMap, roughnessMap } = _makeHeightMaps(
    256,
    (u0, v0) => {
      const gx = (u0 * 16) % 1, gy = (v0 * 16) % 1;
      const edge = Math.min(Math.min(gx, 1 - gx), Math.min(gy, 1 - gy));
      return (edge < 0.08 ? 0.30 : 0.85) + _tileNoise(u0, v0, 24, 5.7) * 0.14;
    },
    (u0, v0) => {
      const gx = (u0 * 16) % 1, gy = (v0 * 16) % 1;
      const edge = Math.min(Math.min(gx, 1 - gx), Math.min(gy, 1 - gy));
      return edge < 0.08 ? 0.90 : 0.66 + _tileNoise(u0, v0, 18, 2.9) * 0.16;
    },
    1.7,
  );
  const res = { map, normalMap, roughnessMap };
  _heritageTexCache.set('dutchHerringbone', res);
  return res;
}

// 4. Recessed Arched Rajasthani Heritage Window Texture (replaces flat yellow sticker boxes!)
export function makeHeritageWindowTex() {
  if (typeof document === 'undefined') return null;
  if (_heritageTexCache.has('heritageWin')) return _heritageTexCache.get('heritageWin');
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Deep shadowed sandstone/marble arched recess reveal
  ctx.fillStyle = '#241b14';
  ctx.fillRect(0, 0, S, S);

  // Scalloped multi-foil arched chamber opening filled with warm vertically-graded interior glow
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(26, S - 16);
  ctx.lineTo(26, 98);
  ctx.quadraticCurveTo(26, 48, 72, 42);
  ctx.quadraticCurveTo(100, 18, 128, 16);
  ctx.quadraticCurveTo(156, 18, 184, 42);
  ctx.quadraticCurveTo(230, 48, 230, 98);
  ctx.lineTo(230, S - 16);
  ctx.closePath();
  ctx.clip();

  // Realistic vertical interior chamber depth: deep vaulted shadow at crown -> warm amber lantern glow below!
  const gr = ctx.createLinearGradient(0, 16, 0, S - 16);
  gr.addColorStop(0.0, '#3a2214');
  gr.addColorStop(0.28, '#8a4d1e');
  gr.addColorStop(0.62, '#dc9842');
  gr.addColorStop(0.86, '#f6cc7a');
  gr.addColorStop(1.0, '#c2792c');
  ctx.fillStyle = gr;
  ctx.fillRect(20, 12, S - 40, S - 24);

  // Soft interior chandelier lamp bloom & subtle draped sheer curtain shadows on left/right edges
  const lamp = ctx.createRadialGradient(128, 168, 8, 128, 168, 88);
  lamp.addColorStop(0.0, 'rgba(255, 240, 198, 0.72)');
  lamp.addColorStop(0.55, 'rgba(240, 175, 82, 0.25)');
  lamp.addColorStop(1.0, 'rgba(120, 58, 16, 0.0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(20, 12, S - 40, S - 24);

  // Sheer side drapery silhouettes
  const drapeL = ctx.createLinearGradient(26, 0, 74, 0);
  drapeL.addColorStop(0, 'rgba(42,22,14,0.68)');
  drapeL.addColorStop(1, 'rgba(42,22,14,0.0)');
  ctx.fillStyle = drapeL;
  ctx.fillRect(26, 16, 52, S - 32);
  const drapeR = ctx.createLinearGradient(230, 0, 182, 0);
  drapeR.addColorStop(0, 'rgba(42,22,14,0.68)');
  drapeR.addColorStop(1, 'rgba(42,22,14,0.0)');
  ctx.fillStyle = drapeR;
  ctx.fillRect(178, 16, 52, S - 32);

  // Fine carved teak / stone window mullions & upper lattice transom
  ctx.strokeStyle = '#332216';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 18); ctx.lineTo(128, S - 16);
  ctx.moveTo(26, 118); ctx.lineTo(230, 118);
  ctx.moveTo(26, 182); ctx.lineTo(230, 182);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (const x of [76, 180]) {
    ctx.beginPath(); ctx.moveTo(x, 42); ctx.lineTo(x, S - 16); ctx.stroke();
  }
  ctx.restore();

  // Subtle carved stone reveal frame edge
  ctx.strokeStyle = '#6c5a46';
  ctx.lineWidth = 7;
  ctx.strokeRect(6, 6, S - 12, S - 12);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _heritageTexCache.set('heritageWin', tex);
  return tex;
}

// 5. Ceremonial Hindu Diwali Lotus Mandala Rangoli Decal Texture (512x512 alpha-bled!)
export function makeRangoliTex() {
  if (typeof document === 'undefined') return null;
  if (_heritageTexCache.has('rangoli')) return _heritageTexCache.get('rangoli');
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, S, S);
  const cx = S * 0.5, cy = S * 0.5;
  ctx.save();
  ctx.translate(cx, cy);

  // Outer chalk-ivory scalloped kolam lace border ring
  ctx.fillStyle = '#481b1e';
  ctx.beginPath(); ctx.arc(0, 0, 232, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f0e0ba';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(0, 0, 224, 0, Math.PI * 2); ctx.stroke();

  // 24 outer rice-flour kolam dots & marigold-leaf scalloped petals
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = '#f2e5c6';
    ctx.beginPath(); ctx.arc(0, -240, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i % 2 === 0 ? '#dc8c22' : '#26695e';
    ctx.beginPath();
    ctx.moveTo(0, -162);
    ctx.quadraticCurveTo(18, -192, 0, -218);
    ctx.quadraticCurveTo(-18, -192, 0, -162);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Deep vermilion-kumkum ring
  ctx.fillStyle = '#9c2628';
  ctx.beginPath(); ctx.arc(0, 0, 166, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8b648';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 162, 0, Math.PI * 2); ctx.stroke();

  // 16 blooming saffron & rose-magenta lotus petals
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#e59a28' : '#b23254';
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.quadraticCurveTo(28, -108, 0, -154);
    ctx.quadraticCurveTo(-28, -108, 0, -58);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f5e4be';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  // Inner peacock-teal ring + 8 golden turmeric inner lotus petals
  ctx.fillStyle = '#1f5e5c';
  ctx.beginPath(); ctx.arc(0, 0, 82, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = '#f0bc42';
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.quadraticCurveTo(18, -48, 0, -76);
    ctx.quadraticCurveTo(-18, -48, 0, -22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Luminous vermilion & ivory lotus heart
  ctx.fillStyle = '#b42c28';
  ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f6e7c4';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#f4cb58';
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  bleedAlphaCanvas(c, [180, 96, 48], 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _heritageTexCache.set('rangoli', tex);
  return tex;
}

// 6. Photorealistic Alpha-Tested Indian Blue Peacock Plume & Iridescent Ocelli Texture (512x512!)
// Paints radiating delicate emerald-bronze feather shafts, feathery fine barbules & layered
// sapphire/turquoise/copper-gold ocelli eye-spots matching real Pavo cristatus plumage!
export function makePeacockPlumeTex() {
  if (typeof document === 'undefined') return null;
  if (_heritageTexCache.has('peacockPlume')) return _heritageTexCache.get('peacockPlume');
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, S, S);
  const rnd = mulberry32(62917);
  const ox = S * 0.5, oy = S * 0.94;

  // Helper: draw one realistic wispy peacock train feather with central rachis, radiating barbules & iridescent ocellus
  const drawFeather = (ang, len, eyeScale, hueShift) => {
    const sa = Math.sin(ang), ca = Math.cos(ang);
    const tipX = ox + sa * len;
    const tipY = oy - ca * len;
    const px = ca, py = sa; // perpendicular to shaft

    // Central slender golden-olive feather rachis
    ctx.strokeStyle = 'rgba(138, 152, 76, 0.88)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Fine translucent iridescent emerald-bronze barbules radiating outward along shaft!
    const nBarbs = Math.round(len * 0.28);
    for (let b = 4; b < nBarbs; b++) {
      const f = b / nBarbs;
      const sx = ox + sa * (len * f);
      const sy = oy - ca * (len * f);
      const barbLen = (9 + 20 * Math.pow(f, 0.72) * (1.0 - 0.25 * f * f)) * eyeScale;
      const gTone = Math.round(124 + 46 * f + hueShift * 18);
      const rTone = Math.round(38 + 64 * Math.pow(f, 1.4));
      const bTone = Math.round(62 + 32 * (1 - f));
      for (const side of [-1, 1]) {
        const bx = sx + (px * side * 0.72 + sa * 0.68) * barbLen;
        const by = sy + (py * side * 0.72 - ca * 0.68) * barbLen;
        ctx.strokeStyle = `rgba(${rTone},${gTone},${bTone},${(0.62 + 0.30 * f).toFixed(2)})`;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
    }

    // Concentric iridescent peacock ocellus ("eye-spot") near feather tip:
    // outer fringed bronze-emerald aura -> burnished copper-gold ring -> luminous turquoise oval -> deep sapphire-indigo heart!
    const ex = ox + sa * (len * 0.90);
    const ey = oy - ca * (len * 0.90);
    const rx = 18.5 * eyeScale;
    const ry = 23.5 * eyeScale;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(ang);

    // Feathered emerald-bronze outer oval
    const gOut = ctx.createRadialGradient(0, 0, rx * 0.25, 0, 0, ry * 1.12);
    gOut.addColorStop(0.0, 'rgba(66,148,96,0.98)');
    gOut.addColorStop(0.72, 'rgba(156,126,52,0.94)');
    gOut.addColorStop(0.92, 'rgba(42,118,74,0.72)');
    gOut.addColorStop(1.0, 'rgba(42,118,74,0.0)');
    ctx.fillStyle = gOut;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.08, ry * 1.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Burnished golden-bronze ring
    ctx.fillStyle = 'rgba(206,162,56,0.96)';
    ctx.beginPath();
    ctx.ellipse(0, 1.5 * eyeScale, rx * 0.76, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iridescent turquoise-teal inner ring
    ctx.fillStyle = 'rgba(32,166,158,0.98)';
    ctx.beginPath();
    ctx.ellipse(0, 3.0 * eyeScale, rx * 0.56, ry * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep notched sapphire-royal-blue eye pupil
    ctx.fillStyle = 'rgba(24,54,132,0.99)';
    ctx.beginPath();
    ctx.ellipse(0, 5.0 * eyeScale, rx * 0.34, ry * 0.37, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tiny bright cyan-emerald specular notch inside pupil
    ctx.fillStyle = 'rgba(84,202,196,0.88)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.10, 2.0 * eyeScale, rx * 0.11, ry * 0.10, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // 3 staggered radial tiers of train feathers (back longest -> mid -> inner dense coverts)
  const tiers = [
    { count: 15, minLen: 365, maxLen: 432, spread: 1.24, eyeScale: 0.96 },
    { count: 11, minLen: 265, maxLen: 325, spread: 1.12, eyeScale: 0.86 },
    { count: 8,  minLen: 175, maxLen: 220, spread: 0.96, eyeScale: 0.74 },
  ];
  for (const tier of tiers) {
    for (let k = 0; k < tier.count; k++) {
      const f = tier.count > 1 ? (k / (tier.count - 1)) * 2 - 1 : 0;
      const ang = f * tier.spread + (rnd() - 0.5) * 0.04;
      const arch = 0.86 + 0.14 * Math.cos(f * Math.PI * 0.5);
      const len = (tier.minLen + rnd() * (tier.maxLen - tier.minLen)) * arch;
      drawFeather(ang, len, tier.eyeScale, (rnd() - 0.5) * 0.6);
    }
  }

  // Dense emerald-green base covert feathers anchoring the fan cleanly to the peacock's rump
  const baseGr = ctx.createRadialGradient(ox, oy - 12, 8, ox, oy - 18, 92);
  baseGr.addColorStop(0, 'rgba(32,102,62,0.98)');
  baseGr.addColorStop(0.68, 'rgba(42,124,72,0.92)');
  baseGr.addColorStop(1, 'rgba(42,124,72,0.0)');
  ctx.fillStyle = baseGr;
  ctx.beginPath();
  ctx.ellipse(ox, oy - 22, 96, 62, 0, 0, Math.PI * 2);
  ctx.fill();

  bleedAlphaCanvas(c, [48, 128, 82], 0.055);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _heritageTexCache.set('peacockPlume', tex);
  return tex;
}
