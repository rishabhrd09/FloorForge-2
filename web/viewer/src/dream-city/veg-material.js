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

// Bark at arm's length: the atlas holds 128 texels for 1.6 m of trunk, a smear from closer than some six metres. There
// the plates between the furrows are drawn from the trunk's own coordinates instead (metres round and up the stem):
// long corky ridges, flakes or fibres by bark kind, with their relief, fading into the atlas as they shrink to a pixel.
const f4 = (x) => x.toFixed(5);
const BARK_FN = `
vec2 dvHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float dvPlates(vec2 p, vec2 cell) {
  p.x += sin(p.y * 23.0 + p.x * 9.0) * 0.006 + sin(p.y * 61.0 + p.x * 31.0) * 0.0024;
  vec2 g = p / cell, ip = floor(g), fp = g - ip; float a = 9.0, b = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j)), r = o + 0.05 + dvHash(ip + o) * 0.9 - fp; float d = dot(r, r);
    if (d < a) { b = a; a = d; } else b = min(b, d);
  }
  return smoothstep(0.02, 0.4, sqrt(b) - sqrt(a));
}
float dvPores(vec2 p, vec2 cell) {   // smooth bark (cherry, birch): short level rows of breathing pores
  vec2 g = p / cell; g.x += dvHash(vec2(floor(g.y), 7.0)).x * 9.0; g.y += 0.35 * sin(g.x * 1.3);
  vec2 ip = floor(g), f = g - ip, h = dvHash(ip); float w = 0.14 + 0.3 * fract(h.x * 17.0);
  return step(0.62, h.x) * (1.0 - smoothstep(w * 0.6, w, abs(f.x - 0.5))) * (1.0 - smoothstep(0.08, 0.24, abs(f.y - 0.3 - 0.4 * h.y)));
}
float dvBark(vec2 p, vec2 cell, float fine) {   // fine: 0 once the small cracks are thinner than a pixel
  if (cell.x < 0.0) return 1.0 - 0.75 * dvPores(p, vec2(0.085, 0.021)) - 0.35 * dvPores(p + 1.7, vec2(0.04, 0.012));
  float h = dvPlates(p, cell) * 0.72 + 0.17;
  if (fine > 0.01) h += (dvPlates(p + 3.7, cell * 0.36) - 0.6) * 0.28 * fine;
  return h;
}`;
const BARK_COLOR = `
  vec2 _bq = (vMapUv - vec2(${f4(S.u0)}, ${f4(S.v0)})) / vec2(${f4(S.su)}, ${f4(S.sv)}), _bk = floor(_bq * 2.0);
  vec2 _bp = (_bq * 2.0 - _bk) * vec2(0.45, 1.6), _bx = dFdx(_bp), _by = dFdy(_bp);
  bool _bs = _bk.x > 0.5 && _bk.y < 0.5, _bg = false;
  float _bw = max(length(vec2(_bx.x, _by.x)), length(vec2(_bx.y, _by.y)) * 0.5), _bf = 1.0 - smoothstep(0.003, 0.008, _bw);
  float _bark = _vSolid * step(0.0, min(_bq.x, _bq.y)) * step(_bq.x, 1.0) * step(_bq.y, 0.9)
    * (1.0 - (_bs ? smoothstep(0.004, 0.011, _bw) : smoothstep(0.010, 0.021, _bw)));
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
    _bg = _bs && vColor.g > vColor.r * 1.04;   // a green cane (bamboo): clean skin
  #endif
  vec2 _bc = _bs ? vec2(-1.0) : _bk.y < 0.5 ? vec2(0.034, 0.12) : _bk.x < 0.5 ? vec2(0.046, 0.075) : vec2(0.017, 0.26);
  float _bh = 1.0;
  if (_bark > 0.01) {
    if (_bg) _bark *= 0.0; else _bh = dvBark(_bp, _bc, _bf);
    vec3 _bt = _bs ? vec3(0.6, 0.565, 0.505) : _bk.y < 0.5 ? vec3(0.235, 0.208, 0.172) : _bk.x < 0.5 ? vec3(0.36, 0.225, 0.158) : vec3(0.19, 0.122, 0.083);
    #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
      _bt *= vColor.rgb;
    #endif
    float _bn = dvHash(floor(_bp * 420.0)).x;
    diffuseColor.rgb = mix(diffuseColor.rgb, _bt * (_bs ? 0.12 + 0.88 * _bh : 0.24 + 0.92 * _bh) * (0.9 + 0.2 * _bn), _bark * (_bs ? 0.72 : 0.88));
  }`;
const BARK_NORMAL = `#include <normal_fragment_maps>
  vec3 _bdx = dFdx(-vViewPosition), _bdy = dFdy(-vViewPosition);
  if (_bark > 0.01) {
    // the relief by its height one pixel over and one pixel up (no derivative inside the branch)
    float _bz = (_bs ? 0.0025 : 0.011) * _bark, _hx = (dvBark(_bp + _bx, _bc, _bf) - _bh) * _bz, _hy = (dvBark(_bp + _by, _bc, _bf) - _bh) * _bz;
    vec3 _r1 = cross(_bdy, normal), _r2 = cross(normal, _bdx); float _bd = dot(_bdx, _r1);
    normal = normalize(abs(_bd) * normal - sign(_bd) * (_hx * _r1 + _hy * _r2));
  }`;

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
        .replace('uniform float ffRain;', `uniform float ffRain;${BARK_FN}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef USE_MAP${BARK_COLOR}
#endif`)
        .replace('#include <normal_fragment_maps>', `#ifdef USE_MAP
${BARK_NORMAL}
#else
#include <normal_fragment_maps>
#endif`)
        .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
  float _vSolid = ${SOLID('vMapUv')};
  // a spray right in front of the eye thins out instead of filling the view with one leaf
  diffuseColor.a *= mix(smoothstep(0.28, 0.75, length(vViewPosition)), 1.0, _vSolid);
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
  // the crown seen from its shaded side: sun on the other face of the leaves still comes through
  float _thru = smoothstep(0.15, -0.75, dot(normal, _sv)) * 0.3;
  float _elev = smoothstep(-0.04, 0.22, ffSunDir.y);
  // thin leaves transmit a warm yellow-green; thick dark interior clusters (low vertex value) transmit less
  vec3 _tc = diffuseColor.rgb * vec3(1.12, 1.18, 0.62);
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
    _tc *= smoothstep(0.08, 0.34, dot(vColor.rgb, vec3(0.3, 0.55, 0.15)));
  #endif
  outgoingLight += _tc * ffSunColor * (_back * 1.15 + _wrap + _thru) * ${translucency.toFixed(3)} * _elev * (1.0 - _vSolid);
}
#include <opaque_fragment>`);
    }
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = () => `dream-veg-7-${leaf ? 'leaf' : 'bark'}-${translucency.toFixed(2)}`;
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
