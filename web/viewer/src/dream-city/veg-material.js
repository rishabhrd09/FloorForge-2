// Dream Lake City — the foliage and bark shading of every Dream tree, shrub and hedge (veg-species.js geometry).
// Built on the engine's vegetation uniforms (vegetation.js: ffTime / ffWind / ffWindDir / ffRain / ffSunDir /
// ffWinterFrost), which the Lake City controller keeps in step with its shared wind (lake-city/index.js
// _syncSharedUniforms). The gust field is the very function the meadow and hero-lawn grass sample
// (physics.js vlcSampleWindGust), so lawns, shrubs and crowns lean together and a gust front visibly crosses the city.
//
// Wind is hierarchical, all in the vertex shader, driven by the aSway weight the builders write (0 at the root
// collar, rising along trunk and limbs; conifers and clipped shrubs are written stiffer, willow curtains softer
// and longer):
//   1. trunk / whole crown: a slow downwind lean that follows the gust envelope plus a damped pendulum sway;
//   2. branches: a smooth spatial phase field, so neighbouring limbs bob out of step;
//   3. leaves (foliage only): fast flutter along the card normal, scaled by the gust's flutter envelope and by the
//      card's free edge (the cell-local uv.y, 0 at the twig), faded out with distance so far crowns never shimmer.
// Wood and foliage share terms 1 and 2 exactly, so leaves stay on their twigs.
//
// Fragment: two-sided "puffy" normals (no back-face flip: builders write normals transferred from the crown volume),
// coverage-preserving mips (veg-atlas.js) so distant crowns keep their coverage, backlit translucency + wrap lighting (leaves glow when the
// sun is behind them), winter frost on upward faces, and a wet monsoon look (darker, glossier) with rain.
import * as THREE from 'three';
import { GLSL_WIND_GUST_FN } from '../lake-city/physics.js';
import { DL, DL_ALPHA_TEST, DL_ROWS, DL_SOLID, cellRect, makeDreamLeafAtlas } from './veg-atlas.js';

const VERT_HEAD = `#include <common>
attribute float aSway;
uniform float ffTime;
uniform float ffWind;
uniform vec2 ffWindDir;
uniform float ffRain;
uniform vec4 ffActorPos;
${GLSL_WIND_GUST_FN}`;

const S = DL_SOLID;
const NO_ACTOR = { value: new THREE.Vector4(0, -999, 0, 0) };
// GLSL: 1 inside the solid (bark / snow) atlas cell
const BOX = (r, uv) => `(step(${r[0].toFixed(4)}, ${uv}.x) * step(${uv}.x, ${(r[0] + r[2]).toFixed(4)}) * step(${r[1].toFixed(4)}, ${uv}.y) * step(${uv}.y, ${(r[1] + r[3]).toFixed(4)}))`;
// solid cells: bark / snow, and the ground litter (lies on the soil: never flutters or transmits light)
const SOLID = (uv) => `min(1.0, ${BOX([S.u0, S.v0, S.su, S.sv], uv)} + ${BOX(cellRect(DL.litter), uv)})`;

const vertWind = (leaf) => `#include <begin_vertex>
{
  #ifdef USE_INSTANCING
    vec3 _vB = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    mat3 _vIm = mat3(modelMatrix) * mat3(instanceMatrix);
  #else
    vec3 _vB = (modelMatrix * vec4(transformed, 1.0)).xyz;
    mat3 _vIm = mat3(modelMatrix);
  #endif
  vec3 _vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #ifdef USE_INSTANCING
    _vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  #endif
  // the gust that already ran through the grass reaches the limbs later, the thin ends last
  vec2 _vG = vlcSampleWindGust(_vB.xz, ffTime - 0.55 * min(aSway, 1.4), ffWindDir, ffWind, ffRain);
  vec2 _wn = normalize(ffWindDir + vec2(1e-4));
  vec2 _wp = vec2(-_wn.y, _wn.x);
  float _s = clamp(aSway, 0.0, 2.0);
  // 1. trunk & crown: gust lean + damped pendulum (period ~4-7 s, slower for tall / heavy crowns)
  float _ph = ffTime * 1.05 + _vB.x * 0.23 + _vB.z * 0.19;
  float _s2 = _s * _s;
  float _lean = (_vG.x * 0.085 + sin(_ph) * 0.045 * (0.3 + _vG.x) + sin(_ph * 0.43 + 1.7) * 0.03 * _vG.x) * _s2;
  float _side = cos(_ph * 0.77 + _vB.z * 0.11) * 0.032 * (0.3 + _vG.x) * _s2;
  // 2. branches: smooth phase field over the crown (continuous, so cards never tear)
  float _bp = dot(_vW, vec3(0.61, 0.37, 0.53)) + ffTime * 1.7;
  float _br = (sin(_bp) * 0.55 + sin(_bp * 1.73 + 2.1) * 0.45) * 0.03 * (0.25 + _vG.x) * _s;
  float _bob = sin(_bp * 1.31 + 0.6) * 0.018 * (0.25 + _vG.x) * _s;
  vec3 _off = vec3(_wn.x * (_lean + _br) + _wp.x * (_side + _br * 0.6), _bob - abs(_lean) * 0.16, _wn.y * (_lean + _br) + _wp.y * (_side + _br * 0.6));
  ${leaf ? `// 3. leaf flutter at the card's free edge, gust-driven, faded with distance
  float _tip = fract(uv.y * ${DL_ROWS.toFixed(1)}) * (1.0 - ${SOLID('uv')});
  float _fd = 1.0 - smoothstep(35.0, 80.0, distance(cameraPosition, _vW));
  float _fl = (0.22 + 0.78 * _vG.y) * _tip * _fd * min(_s, 1.2);
  float _lp = dot(_vW, vec3(5.3, 4.1, 4.7));
  vec3 _wN = normalize(_vIm * objectNormal);
  _off += _wN * (sin(ffTime * 7.3 + _lp) * 0.6 + sin(ffTime * 11.9 + _lp * 1.37) * 0.4) * 0.028 * _fl;
  _off.xz += _wn * sin(ffTime * 5.1 + _lp * 0.7) * 0.014 * _fl;
  // 4. a walker brushing past: low sprays within ~0.6 m nod away (ffActorPos = feet + radius, set by the controller)
  if (ffActorPos.w > 0.05) {
    vec2 _ta = _vW.xz - ffActorPos.xz;
    float _da = length(_ta), _dh = _vW.y - ffActorPos.y;
    if (_da < 0.6 && _dh > -0.4 && _dh < 1.1) {
      float _k = 1.0 - _da / 0.6;
      _k = _k * _k * min(_s * 3.0, 1.0) * (1.0 - smoothstep(0.7, 1.1, _dh)) * (1.0 - ${SOLID('uv')});
      _off.xz += (_da > 0.01 ? _ta / _da : _wn) * _k * 0.07;
      _off.y -= _k * 0.025;
    }
  }` : ''}
  transformed += vec3(
    dot(_vIm[0], _off) / max(1e-4, dot(_vIm[0], _vIm[0])),
    dot(_vIm[1], _off) / max(1e-4, dot(_vIm[1], _vIm[1])),
    dot(_vIm[2], _off) / max(1e-4, dot(_vIm[2], _vIm[2]))
  );
}`;

const FRAG_HEAD = `#include <common>
uniform vec3 ffSunDir;
uniform vec3 ffSunColor;
uniform float ffWinterFrost;
uniform float ffRain;`;

/**
 * Patch a MeshStandardMaterial with the Dream foliage shading. leaf: alpha-tested foliage cards (flutter, mip-alpha,
 * translucency); otherwise bark (shares the trunk / branch wind only).
 */
export function patchDreamFoliage(material, uniforms, { leaf = true, translucency = 0.5 } = {}) {
  material.onBeforeCompile = (shader) => {
    for (const k of ['ffTime', 'ffWind', 'ffWindDir', 'ffRain', 'ffSunDir', 'ffSunColor', 'ffWinterFrost']) shader.uniforms[k] = uniforms[k];
    shader.uniforms.ffActorPos = uniforms.ffActorPos || NO_ACTOR;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERT_HEAD)
      .replace('#include <begin_vertex>', vertWind(leaf));
    let fs = shader.fragmentShader
      .replace('#include <common>', FRAG_HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  #ifndef FLAT_SHADED
  if (ffWinterFrost > 0.01) {
    vec3 _upV = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float _up = smoothstep(0.05, 0.7, dot(normalize(vNormal), _upV));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.83, 0.87), clamp(ffWinterFrost * (0.12 + 0.78 * _up), 0.0, 0.86));
  }
  #endif
  diffuseColor.rgb *= 1.0 - 0.16 * clamp(ffRain, 0.0, 1.0);
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.55, clamp(ffRain, 0.0, 1.0));`);
    if (leaf) {
      fs = fs
        .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
  float _vSolid = ${SOLID('vMapUv')};
#else
  float _vSolid = 0.0;
#endif`)
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  // a leaf mat is a broken, many-facing surface: its sun glint is soft and partial, never a white sheet
  reflectedLight.directSpecular *= 0.18 * (1.0 - _vSolid) + _vSolid;
  reflectedLight.indirectSpecular *= 0.4 + 0.6 * _vSolid;`)
        .replace('#include <opaque_fragment>', `{
  vec3 _sv = normalize((viewMatrix * vec4(ffSunDir, 0.0)).xyz);
  float _back = pow(max(dot(normalize(-vViewPosition), _sv), 0.0), 3.0);
  float _wrap = max(0.0, (dot(normal, _sv) + 0.5) / 1.5) * 0.22;
  float _elev = smoothstep(-0.04, 0.22, ffSunDir.y);
  // thin leaves transmit a warm yellow-green; thick dark interior clusters (low vertex value) transmit less
  vec3 _tc = diffuseColor.rgb * vec3(1.12, 1.18, 0.62);
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
    _tc *= smoothstep(0.08, 0.34, dot(vColor.rgb, vec3(0.3, 0.55, 0.15)));
  #endif
  outgoingLight += _tc * ffSunColor * (_back * 1.15 + _wrap) * ${translucency.toFixed(3)} * _elev * (1.0 - _vSolid);
}
#include <opaque_fragment>`);
    }
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = () => `dream-veg-5-${leaf ? 'leaf' : 'bark'}-${translucency.toFixed(2)}`;
  material.userData.dreamVeg = leaf ? 'leaf' : 'bark';
  return material;
}

/** The Dream vegetation material (foliage, bark and snow from one atlas), made once per Vegetation (lazyMaterial). */
export function makeDreamLeafMaterial(uniforms, renderer) {
  const tex = makeDreamLeafAtlas(renderer);
  const m = new THREE.MeshStandardMaterial({
    map: tex, vertexColors: true, alphaTest: DL_ALPHA_TEST, side: THREE.DoubleSide,
    roughness: 0.6, metalness: 0, envMapIntensity: 0.6,
  });
  m.name = 'plant-foliage-dreamLeaf';
  m.userData.ownedTexture = tex;
  return patchDreamFoliage(m, uniforms, { leaf: true, translucency: 0.55 });
}
