// Dream Lake City — physically plausible surface life for the built city (plaster, stone, paving, timber, roofs,
// street furniture). Opt-in: the Lake City controller calls patchRealSurfaces() only when Dream is enabled.
//
// One shader patch, chained onto the city's existing opaque Standard / Physical materials before the first compile
// (so the boot prewarm sees it and the program count stays as it was: every material keeps its own program key, with
// one more tag). Per material, a class picked from its name (lime-wash, limestone, sandstone, marble, flagstone,
// teak, roof clay ...) sets six strengths in two uniforms; the code path is the same for all. Everything is
// world-space and filtered by mipmaps (the shared detail texture of ./real-detail.js), so nothing shimmers:
//   * fine grain micro-normal (lime-wash sand, chiselled stone, honed vs polished) + matching roughness variation;
//   * very soft large-scale tonal variation (no two metres of wall quite the same);
//   * faint vertical rain streaking on walls;
//   * a slightly darker, damper band where walls meet the ground, fading up over ~1.8 m (height above the terrain from
//     a small height texture read off the terrain mesh itself);
//   * monsoon: wet darkening and gloss on floors and the foot of walls from the shared rain uniform.
//   * soft contact occlusion on floors under the nearest residents (positions fed by the cast each frame);
//   * see-through glazing: Fresnel opacity + full-strength sky reflection (a second, tiny patch on glass materials).
// Interiors (curtains, rugs, interior floors) are left alone so rain never wets a living-room floor.
// Cost: one 263 x 213 half-float height texture (~0.11 MB, read off the terrain grid) + the shared detail texture (~0.35 MB); 0 draws; per pixel
// about ten texture fetches on patched surfaces. Every patched material is restored on dispose().
import * as THREE from 'three';
import { chainCompile } from '../lake-city/pbr.js';
import { REAL_DETAIL_GLSL, acquireRealDetail, releaseRealDetail } from './real-detail.js';

const TAG = 'dream-real1';
const GLASS_TAG = 'dream-glass1';
// [grain, tone, roughVar, streak] [ground, wet, polish, on] [texture contrast, texture relief depth (m), procedural
// tiles (untextured roofs), painted-metal response]
const CLASSES = {
  plaster: [[0.36, 0.16, 0.10, 1.0], [1.0, 0.8, 0, 1], [0.35, 0.0012, 0, 0]],
  // villa walls and floors: the floors are laid with stone slabs (minus the third number: slabs of 0.8 m per texture unit)
  villa: [[0.36, 0.16, 0.10, 1.0], [1.0, 0.8, 0, 1], [0.35, 0.0012, -3.25, 0]],
  villaFloor: [[0.36, 0.16, 0.10, 1.0], [1.0, 0.8, 0, 1], [0.35, 0.0012, -2.5, 0]],
  stone: [[0.28, 0.13, 0.08, 0.6], [1.0, 0.7, 0, 1], [0.75, 0.0045, 0, 0]],
  rustic: [[0.30, 0.08, 0.06, 0.4], [1.0, 0.8, 0, 1], [0.85, 0.006, 0, 0]],
  sandstone: [[0.30, 0.12, 0.08, 0.6], [1.0, 0.8, 0, 1], [0.8, 0.005, 0, 0]],
  marble: [[0.05, 0.05, 0.04, 0.2], [0.6, 0.5, 1, 1], [0.55, 0.0022, 0, 0]],
  paving: [[0.24, 0.10, 0.10, 0.0], [0.0, 1.0, 0, 1], [0.8, 0.0045, 0, 0]],
  timber: [[0.12, 0.10, 0.10, 0.3], [0.8, 0.6, 0, 1], [0.6, 0.003, 0, 0]],
  roof: [[0.20, 0.12, 0.08, 0.5], [0.0, 0.7, 0, 1], [0.75, 0.005, 1, 0]],
  generic: [[0.16, 0.07, 0.06, 0.4], [0.8, 0.5, 0, 1], [0.4, 0.002, 0, 1]],
  neutral: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
};
// never patched (plants, water, ground, sky, people: other owners or their own shading)
const SKIP = /veg|leaf|foliage|tree|grass|lawn|flower|bloom|hedge|plant|canopy|shrub|petal|botan|kadamba|garland|spray|ivy|wisteria|moss|card|water|terrain|mountain|sky|cloud|snow|aurora|flame|diya|cast|figure|avatar|story|steam|fog|mist|rangoli/i;
// patched with the neutral class (no visible change: the whole effect sits behind one uniform branch), only so that a
// material sharing a program with a patched one keeps sharing it: interiors, glazing frames, lamps, textiles, vehicles
const NEUTRAL = /glow|led|lamp|window|glass|vehicle|boat|tram|activa|bicycle|cart|silk|cloth|pennant|flag-?cloth|bunting|curtain|durrie|rug|fabric|cushion|pillow|quilt|mattress|soil|kota|floor-|-int-|interior|book|pvc|fan\b/i;
// see-through glazing (alpha-blended, no transmission): Fresnel-weighted opacity so the sky reflects at grazing angles
const GLASS = /glass|glazing|pane\b/i;
const GLASS_SKIP = /cart|ride|vehicle|boat|tram|activa|bottle|jar|lamp|lantern|chai|cup|tumbler/i;
const classOf = (name) => {
  const n = name.toLowerCase();
  if (/vlc-villas-stucco/.test(n)) return 'villa';
  if (/villas-limestone/.test(n)) return 'villaFloor';
  if (/whitewash|render|plaster|stucco|lime/.test(n)) return 'plaster';
  if (/marble/.test(n)) return 'marble';
  if (/sandstone/.test(n)) return 'sandstone';
  if (/drystone|dry-stone|rubble|stoneclad/.test(n)) return 'rustic';
  if (/flagstone|paver|hex|cobble|pebble|paving|plaza|road|asphalt|piazza|step/.test(n)) return 'paving';
  if (/limestone|stone|travertine|granite/.test(n)) return 'stone';
  if (/teak|wood|timber|deck|plank|pergola/.test(n)) return 'timber';
  if (/roof|tile|clay/.test(n)) return 'roof';
  return 'generic';
};

const VERT_PARS = /* glsl */`
varying vec3 vDrW;`;
const VERT_MAIN = /* glsl */`
{
  vec4 drWp = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    drWp = batchingMatrix * drWp;
  #endif
  #ifdef USE_INSTANCING
    drWp = instanceMatrix * drWp;
  #endif
  vDrW = ( modelMatrix * drWp ).xyz;
}`;
const FRAG_PARS = /* glsl */`
varying vec3 vDrW;
uniform sampler2D uDrGroundTex;
uniform vec4 uDrGround;
uniform vec4 uDrK;
uniform vec4 uDrK2;
uniform vec4 uDrK3;
uniform float uDrRain;
uniform float uDrSnow;
uniform vec4 uDrFeet[8];
float drWetFloor = 0.0;   // set in main: damp floors reflect the street (darker) rather than the open sky
float drHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
${REAL_DETAIL_GLSL}`;
// Glass: keep the body (tint) at its own opacity, add the specular reflection at full strength (premultiplied through
// the blend), and close the pane towards grazing angles the way real glazing does. Balustrade glass gets a faint green
// edge tint at grazing angles (soda-lime float glass seen through its thickness).
const GLASS_PARS = /* glsl */`
uniform vec4 uDrGlass;   // x: grazing opacity, y: spec gain, z: tint at grazing, w: normal-incidence darkening
uniform vec3 uDrGlassTint;`;
const GLASS_MAIN = /* glsl */`
{
  float drNv = clamp( abs( dot( normalize( normal ), normalize( vViewPosition ) ) ), 0.0, 1.0 );
  float drF = pow( 1.0 - drNv, 5.0 );
  vec3 drSpec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
  vec3 drBody = max( outgoingLight - drSpec, vec3( 0.0 ) );
  drBody *= mix( vec3( 1.0 ), uDrGlassTint, smoothstep( 0.0, 0.6, 1.0 - drNv ) * uDrGlass.z );
  float drA = clamp( mix( diffuseColor.a * ( 1.0 + uDrGlass.w ), 0.97, drF * uDrGlass.x ), 0.02, 1.0 );
  outgoingLight = drBody * ( 1.0 - uDrGlass.w * 0.5 ) + drSpec * uDrGlass.y / drA;
  diffuseColor.a = drA;
}`;
const FRAG_MAIN = /* glsl */`
if ( uDrK2.w > 0.5 ) {
  vec3 nW = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
  float drMetal = smoothstep( 0.4, 0.8, metalnessFactor );
  float drUp = nW.y;
  float drWall = 1.0 - smoothstep( 0.35, 0.75, abs( drUp ) );
  float drFloor = smoothstep( 0.7, 0.92, drUp );
  float drFp = length( vViewPosition ) * 0.0011;   // about one pixel, in metres
  // height above the terrain under this point
  vec2 drGuv = ( vec2( vDrW.x, - vDrW.z ) - uDrGround.xy ) * uDrGround.zw;
  float drHa = vDrW.y - texture2D( uDrGroundTex, clamp( drGuv, 0.0, 1.0 ) ).r;
  // tone: very soft blotches (~0.3-1.3 m) over a finer mottle (2-8 cm)
  vec4 drB = drTri( vDrW, nW, 0.2 );
  vec4 drM = drTri( vDrW, nW, 0.77 );
  // pale, freshly limewashed walls show every mark: keep tone, streaks and joint contrast gentle on bright surfaces
  float drPale = 1.0 - 0.7 * smoothstep( 0.45, 0.8, dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) );
  float drTone = ( ( drB.a - 0.5 ) + ( drM.b - 0.5 ) * 0.5 ) * uDrK.y * ( 1.0 - drMetal * 0.7 ) * drPale;
  vec3 drCol = diffuseColor.rgb * ( 1.0 + drTone );
  // the surface's own texture, read against its local average a few mips up: joints, pits and block-to-block tone are
  // deepened (contrast), and the dark lines become real grooves (relief, below). Mip-consistent, so it never shimmers.
  float drRatio = 1.0;
  vec3 drRelief = vec3( 0.0 );
  #ifdef USE_MAP
  if ( uDrK3.x + uDrK3.y > 0.0 ) {
    const vec3 drLw = vec3( 0.2126, 0.7152, 0.0722 );
    vec2 drSx = dFdx( vMapUv ), drSy = dFdy( vMapUv );
    float drLa = max( dot( texture2D( map, vMapUv, 3.5 ).rgb, drLw ), 1e-3 );
    float drL0 = dot( texture2D( map, vMapUv ).rgb, drLw );
    drRatio = clamp( drL0 / drLa, 0.3, 1.6 );
    float drH0 = smoothstep( 0.45, 1.05, drRatio );
    float drHx = smoothstep( 0.45, 1.05, dot( texture2D( map, vMapUv + drSx ).rgb, drLw ) / drLa ) - drH0;
    float drHy = smoothstep( 0.45, 1.05, dot( texture2D( map, vMapUv + drSy ).rgb, drLw ) / drLa ) - drH0;
    drRelief = vec3( drHx, drHy, 1.0 ) * uDrK3.y;
    drCol *= pow( drRatio, uDrK3.x * ( 1.0 - drMetal ) * drPale );
  }
  #endif
  // faint vertical rain streaks on walls (stretched along the fall line)
  vec2 drT = normalize( vec2( - nW.z, nW.x ) + vec2( 1e-4 ) );
  vec2 drSuv = vec2( dot( vDrW.xz, drT ) * 0.55, vDrW.y * 0.045 );
  float drSt = texture2D( uDrDetail, drSuv ).a * texture2D( uDrDetail, drSuv * vec2( 2.0, 1.0 ) + 0.31 ).b * 2.0;
  drCol *= 1.0 - smoothstep( 0.62, 0.95, drSt ) * drWall * uDrK.w * ( 1.0 - drMetal ) * 0.2 * drPale;
  // where walls meet the ground: a damp, darker band, a crisp contact line, and a soft darkening up the first ~1.8 m
  float drGnd = drWall * step( -0.6, drHa ) * uDrK2.x;
  float drBand = drGnd * ( 1.0 - smoothstep( 0.03, 0.42, drHa ) );
  float drFoot = drGnd * ( 1.0 - smoothstep( 0.0, 1.8, drHa ) );
  float drLine = drGnd * ( 1.0 - smoothstep( 0.0, 0.07, drHa ) );
  drCol *= ( 1.0 - drBand * 0.22 ) * ( 1.0 - drFoot * 0.10 ) * ( 1.0 - drLine * 0.2 );
  drCol = mix( drCol, drCol * vec3( 0.94, 0.96, 0.92 ), drBand * 0.6 );
  // undersides (eaves, balconies, lintels) see little sky
  drCol *= 1.0 - 0.13 * smoothstep( -0.35, -0.8, drUp ) * ( 1.0 - drMetal ) * step( 0.01, uDrK.y );
  // untextured roofs: clay tile courses (lip shadow under each course, barrel profile across, per-tile tone)
  vec3 drTileN = vec3( 0.0 );
  if ( uDrK3.z > 0.0 && drUp > 0.2 && drUp < 0.97 ) {
    float sl = sqrt( max( 1.0 - drUp * drUp, 1e-3 ) );
    float cv = vDrW.y / ( 0.28 * sl );
    float trow = floor( cv );
    float tu = dot( vDrW.xz, drT ) / 0.23 + 0.5 * mod( trow, 2.0 );
    float vis = 1.0 - smoothstep( 0.01, 0.05, drFp );
    float lip = smoothstep( 0.78, 0.97, fract( cv ) );
    float th = drHash( vec2( floor( tu ), trow ) );
    drCol *= mix( 0.95, ( 1.0 - lip * 0.38 ) * ( 0.95 + 0.07 * cos( 6.2831853 * tu ) ) * ( 1.0 + ( th - 0.5 ) * 0.18 ), vis );
    drTileN = vec3( drT.x, 0.0, drT.y ) * sin( 6.2831853 * tu ) * 0.4 * vis;
  }
  // painted cast iron and steel (dark, non-metallic paint on street furniture): satin paint with orange peel, worn
  // lighter on the most curved edges; bare brass / bronze / steel: brushed roughness and a little tarnish
  float drLum = dot( drCol, vec3( 0.2126, 0.7152, 0.0722 ) );
  float drPaint = uDrK3.w * ( 1.0 - smoothstep( 0.03, 0.08, drLum ) ) * ( 1.0 - drMetal );
  float drWear = 0.0;
  float drCurv = length( fwidth( nW ) ) / max( length( fwidth( vDrW ) ), 1e-4 );
  if ( drPaint > 0.0 ) {
    drWear = smoothstep( 14.0, 45.0, drCurv ) * smoothstep( 0.45, 0.7, drM.a ) * drPaint;
    drCol = mix( drCol, drCol * 1.8 + vec3( 0.025, 0.02, 0.016 ), drWear * 0.5 );
  }
  // villa floors: honed ivory slabs of 0.8 m laid square to the house, hairline joints, faint grey veins that break at
  // every joint; the polish picks up windows and lamps from the room's own probe
  float drSlab = 0.0, drSlabR = 0.2;
  #ifdef USE_MAP
  if ( uDrK3.z < 0.0 ) {
    drSlab = smoothstep( 0.9, 0.97, drUp );
    vec2 drQ = vMapUv * - uDrK3.z, drE = min( fract( drQ ), 1.0 - fract( drQ ) );
    vec2 drJw = max( vec2( 0.003 ), fwidth( drQ ) * 0.9 ), drJs = ( 1.0 - smoothstep( drJw * 0.5, drJw * 1.4, drE ) ) * min( vec2( 1.0 ), 0.0065 / drJw );
    float drId = drHash( floor( drQ ) ), drJ = max( drJs.x, drJs.y );
    vec2 drVp = vDrW.xz * 0.31 + drId * 7.3;
    float drVn = texture2D( uDrDetail, drVp ).a + ( texture2D( uDrDetail, drVp * 2.7 + 0.4 ).b - 0.5 ) * 0.4;
    float drVein = ( 1.0 - smoothstep( 0.0, 0.05, abs( drVn - 0.5 ) ) ) * smoothstep( 0.35, 0.65, texture2D( uDrDetail, drVp * 0.6 + 0.7 ).a );
    vec3 drStone = drCol * vec3( 0.86, 0.835, 0.79 ) * ( 0.96 + 0.08 * drId ) * ( 0.95 + 0.1 * drVn ) * ( 1.0 - 0.13 * drVein );
    drCol = mix( drCol, drStone * ( 1.0 - 0.42 * drJ ), drSlab );
    drSlabR = 0.17 + 0.07 * drId + 0.4 * drJ;
    drRelief.xy *= 1.0 - drSlab;
  }
  #endif
  // soft contact occlusion under the nearest residents' feet (scene x, scene z, ground y, strength)
  if ( drFloor > 0.0 ) {
    for ( int i = 0; i < 8; i ++ ) {
      vec4 f = uDrFeet[ i ];
      vec2 d = vDrW.xz - f.xy;
      drCol *= 1.0 - f.w * drFloor * exp( - dot( d, d ) * 10.0 ) * ( 1.0 - smoothstep( 0.04, 0.3, abs( vDrW.y - f.z ) ) );
    }
  }
  // monsoon: porous floors and the foot of walls darken; water stands only in the low spots (joints, dips)
  float drWet = uDrRain * ( 1.0 - clamp( uDrSnow, 0.0, 1.0 ) ) * uDrK2.y * ( drFloor * 0.9 + drWall * ( 0.25 + 0.5 * drBand ) ) * ( 1.0 - drMetal );
  float drLow = smoothstep( 0.9, 0.62, drRatio );
  float drPud = max( smoothstep( 0.56, 0.7, 1.0 - drB.a ), drLow * 0.9 ) * drFloor;
  drCol *= 1.0 - drWet * ( 0.42 + 0.25 * drLow );
  drWetFloor = drWet * drFloor * ( 1.0 - 0.5 * drPud );
  diffuseColor.rgb = drCol;
  roughnessFactor = clamp( roughnessFactor + ( drM.b - 0.5 ) * uDrK.z + ( 1.0 - drRatio ) * 0.25 * uDrK3.x - drBand * 0.05 - uDrK2.z * 0.04, 0.04, 1.0 );
  roughnessFactor = mix( roughnessFactor, drSlabR, drSlab );
  roughnessFactor = mix( roughnessFactor, 0.30 + ( drM.b - 0.5 ) * 0.16 + drWear * 0.2, drPaint );
  roughnessFactor = clamp( roughnessFactor + ( texture2D( uDrDetail, vec2( dot( vDrW.xz, drT ) * 0.35, vDrW.y * 9.0 ) ).b - 0.5 ) * 0.14 * drMetal * uDrK3.w, 0.04, 1.0 );
  roughnessFactor = mix( roughnessFactor, min( roughnessFactor, mix( 0.58, 0.06, drPud ) ), drWet );
  // relief from the texture (flattened where water stands), then fine grain (plaster sand, chisel, honed stone, paint)
  float drFlat = 1.0 - drWet * drPud;
  #ifdef USE_MAP
  if ( drRelief.z > 0.0 ) {
    vec3 drVx = dFdx( - vViewPosition ), drVy = dFdy( - vViewPosition );
    vec3 drR1 = cross( drVy, normal ), drR2 = cross( normal, drVx );
    float drDet = dot( drVx, drR1 ) * faceDirection;
    vec3 drGrad = sign( drDet ) * ( drRelief.x * drR1 + drRelief.y * drR2 ) * drFlat;
    float drGl = length( drGrad );
    drGrad *= min( 1.0, 0.7 * abs( drDet ) / max( drGl, 1e-30 ) );   // never tip the normal past ~35 degrees
    vec3 drNr = abs( drDet ) * normal - drGrad;
    if ( dot( drNr, drNr ) > 1e-24 && abs( drDet ) > 0.0 ) normal = normalize( drNr );
  }
  #endif
  vec3 drN = drTriNormal( vDrW, nW, 2.2, ( uDrK.x * ( 1.0 - drMetal * 0.8 ) * ( 1.0 - drPaint * 0.75 ) * ( 1.0 - 0.92 * drSlab ) + drPaint * 0.03 ) * ( 1.0 - drWet * 0.6 ) * drFlat );
  normal = normalize( normal + ( viewMatrix * vec4( drN - nW + drTileN, 0.0 ) ).xyz );
}`;

// City-wide shadow filtering. The engine's PCF rotates its five taps per pixel by interleaved-gradient noise, which is
// meant to be resolved by a temporal filter this renderer does not have: on every penumbra (chairs, wicker, decks,
// walls under foliage) it shows as a fixed screen-door grid. While Dream Lake City is loaded, the shared shadow chunk
// uses one fixed rotation instead (a smooth five-tap penumbra). Same program keys, so no new variants; installed by
// the controller before Dream compiles anything and restored when Dream is disposed (refcounted).
const PCF_NOISE = 'interleavedGradientNoise( gl_FragCoord.xy ) * PI2';
let shadowFixRefs = 0;
let shadowChunkOrig = null;
export function installDreamShadowFix() {
  if (shadowFixRefs++ === 0) {
    shadowChunkOrig = THREE.ShaderChunk.shadowmap_pars_fragment;
    if (shadowChunkOrig.includes(PCF_NOISE)) THREE.ShaderChunk.shadowmap_pars_fragment = shadowChunkOrig.replace(PCF_NOISE, '0.9');
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--shadowFixRefs === 0 && shadowChunkOrig) { THREE.ShaderChunk.shadowmap_pars_fragment = shadowChunkOrig; shadowChunkOrig = null; }
  };
}

/**
 * Builds the shared resources and returns { apply(roots), dispose(), telemetry() }.
 * apply() patches every eligible material found under the given roots (call before the first render).
 */
export function createRealSurfaces({ lc }) {
  const detail = acquireRealDetail();
  const sharedU = lc?.sharedUniforms || {};
  const ground = buildGroundTexture(lc);
  const common = {
    uDrDetail: { value: detail },
    uDrGroundTex: { value: ground.tex },
    uDrGround: { value: ground.rect },
    uDrRain: sharedU.uWet || sharedU.uRain || { value: 0 },   // the water on the ground, not the rain in the air
    uDrSnow: sharedU.uCitySnow || { value: 0 },
    uDrFeet: { value: new Float32Array(32) },
  };
  const patched = new Map();     // material -> { onBeforeCompile, key, hadKey }
  const byClass = {};

  function patch(mat, cls) {
    const prev = { onBeforeCompile: mat.onBeforeCompile, key: mat.customProgramCacheKey, hadKey: Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') };
    const [k1, k2, k3] = CLASSES[cls];
    const uK = { value: new THREE.Vector4(...k1) }, uK2 = { value: new THREE.Vector4(...k2) };
    // procedural tiles only where the roof has no texture of its own
    const uK3 = { value: new THREE.Vector4(k3[0], k3[1], mat.map && k3[2] > 0 ? 0 : k3[2], k3[3]) };
    chainCompile(mat, TAG, (shader) => {
      Object.assign(shader.uniforms, common);
      shader.uniforms.uDrK = uK; shader.uniforms.uDrK2 = uK2; shader.uniforms.uDrK3 = uK3;
      let vs = shader.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}`);
      vs = vs.includes('#include <project_vertex>') ? vs.replace('#include <project_vertex>', `#include <project_vertex>${VERT_MAIN}`) : vs.replace(/}\s*$/, `${VERT_MAIN}\n}`);
      shader.vertexShader = vs;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>${FRAG_PARS}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${FRAG_MAIN}`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 1.0 - 0.55 * drWetFloor;');
    });
    patched.set(mat, { ...prev, cls });
    byClass[cls] = (byClass[cls] || 0) + 1;
  }

  function patchGlass(mat, rail) {
    const prev = { onBeforeCompile: mat.onBeforeCompile, key: mat.customProgramCacheKey, hadKey: Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') };
    const uG = { value: new THREE.Vector4(0.85, 1.0, rail ? 0.55 : 0.15, rail ? 0.0 : 0.25) };
    const uT = { value: rail ? new THREE.Color(0.62, 0.82, 0.72) : new THREE.Color(0.80, 0.88, 0.90) };
    chainCompile(mat, GLASS_TAG, (shader) => {
      shader.uniforms.uDrGlass = uG; shader.uniforms.uDrGlassTint = uT;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>${GLASS_PARS}`)
        .replace('#include <opaque_fragment>', `${GLASS_MAIN}\n#include <opaque_fragment>`);
    });
    patched.set(mat, prev);
    byClass[rail ? 'glassRail' : 'glass'] = (byClass[rail ? 'glassRail' : 'glass'] || 0) + 1;
  }

  function glassEligible(o, m) {
    if (!m || !m.isMeshStandardMaterial || patched.has(m) || !m.transparent || (m.transmission || 0) > 0 || m.map || m.alphaMap) return false;
    if (o.isSkinnedMesh) return false;
    const nm = `${m.name || ''} ${o.name || ''}`;
    return GLASS.test(nm) && !GLASS_SKIP.test(nm) && (m.opacity ?? 1) < 0.6;
  }

  function eligible(o, m) {
    if (!m || !(m.isMeshStandardMaterial) || m.isShaderMaterial || patched.has(m)) return false;
    if (m.transparent || m.alphaTest > 0 || m.alphaHash || m.wireframe || m.userData?.__vlcBotCard || m.userData?.__vlcBotParams) return false;
    if (o.isSkinnedMesh || o.isPoints || o.isLine) return false;
    const key = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? String(m.customProgramCacheKey() || '') : '';
    if (/botcard|veg|leaf|grass|terrain|water|cloth|glass|glow|lantern/i.test(key)) return false;
    if (SKIP.test(o.name || '') || SKIP.test(m.name || '')) return false;
    return NEUTRAL.test(`${o.name || ''} ${m.name || ''}`) ? 'neutral' : true;
  }

  return {
    apply(roots) {
      const neutral = [];
      for (const root of roots) {
        root?.traverse((o) => {
          if (!o.isMesh) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (glassEligible(o, m)) { patchGlass(m, /rail|balustr|parapet|guard/i.test(`${m.name || ''} ${o.name || ''}`)); continue; }
            const el = eligible(o, m);
            if (!el) continue;
            if (el === 'neutral') { neutral.push(m); continue; }
            const tag = `${m.name || ''} ${o.userData?.heroWetMat || ''} ${o.userData?.matBase || ''} ${o.name || ''}`;
            patch(m, m.metalness > 0.6 ? 'generic' : classOf(tag));
          }
        });
      }
      for (const m of neutral) if (!patched.has(m)) patch(m, 'neutral');
      return byClass;
    },
    // contact occlusion: up to 8 x (scene x, scene z, ground y, strength); writers zero the unused slots
    feet: common.uDrFeet.value,
    telemetry: () => ({ materials: patched.size, byClass: { ...byClass }, groundTex: [ground.w, ground.h] }),
    classOf: (m) => patched.get(m)?.cls || null,
    dispose() {
      for (const [m, prev] of patched) {
        m.onBeforeCompile = prev.onBeforeCompile;
        if (prev.hadKey) m.customProgramCacheKey = prev.key; else delete m.customProgramCacheKey;
        m.needsUpdate = true;
      }
      patched.clear();
      ground.tex.dispose();
      releaseRealDetail();
    },
  };
}

// Terrain heights as a texture: read straight off the rendered terrain grid when it is there (no sampling cost),
// else sampled coarsely from the terrain sampler.
function buildGroundTexture(lc) {
  let b = lc?.spec?.bounds || [-330, -300, 330, 220];
  let w = 0, h = 0, data = null;
  const terr = lc?.terrain?.group?.getObjectByName?.('vlc-valley-terrain');
  const pa = terr?.geometry?.attributes?.position;
  if (pa) {
    // a regular (nx + 1) x (ny + 1) grid, row by row from its south-west corner: find nx from the first row
    let nx = 0;
    const z0 = pa.getZ(0);
    while (nx + 1 < pa.count && Math.abs(pa.getZ(nx + 1) - z0) < 1e-3) nx++;
    const W = nx + 1, H = Math.floor(pa.count / W);
    if (W > 8 && H > 8 && W * H <= pa.count) {
      const x0 = pa.getX(0), x1 = pa.getX(nx), y0 = -pa.getZ(0), y1 = -pa.getZ((H - 1) * W);
      const regular = Math.abs(pa.getX(W + 1) - pa.getX(1)) < 1e-3 && Math.abs(-pa.getZ(W) - (y0 + (y1 - y0) / (H - 1))) < 1e-2;
      if (x1 > x0 && y1 > y0 && regular) {
        w = W; h = H; b = [x0, y0, x1, y1];
        data = new Uint16Array(w * h);
        for (let i = 0; i < w * h; i++) data[i] = THREE.DataUtils.toHalfFloat(pa.getY(i));
      }
    }
  }
  if (!data) {
    w = 132; h = 106;
    data = new Uint16Array(w * h);
    const s = lc?.sampler;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = b[0] + ((b[2] - b[0]) * i) / (w - 1), y = b[1] + ((b[3] - b[1]) * j) / (h - 1);
      data[j * w + i] = THREE.DataUtils.toHalfFloat(s ? s.landHeight(x, y) : 0);
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.HalfFloatType);
  tex.name = 'dream-real-ground';
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  // texel centres sit on the grid vertices
  const sx = (b[2] - b[0]) / (w - 1), sy = (b[3] - b[1]) / (h - 1);
  const rect = new THREE.Vector4(b[0] - sx * 0.5, b[1] - sy * 0.5, 1 / (sx * w), 1 / (sy * h));
  return { tex, rect, w, h };
}
