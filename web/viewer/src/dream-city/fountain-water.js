// Dream Lake City — water in the big stone fountain on the lakeside lawn: the basins ripple outward from where the
// water falls, with a tiled floor and a net of light seen through them, froth under the overflow, and streams that
// visibly run. Two small patches on the fountain's existing materials; no texture, no extra draw, one clock.
import { chainCompile } from '../lake-city/pbr.js';

const NOISE = /* glsl */`
float fwH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float fwN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( fwH( i ), fwH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( fwH( i + vec2( 0.0, 1.0 ) ), fwH( i + 1.0 ), f.x ), f.y ); }`;

/** Basin surface. `fall` = scene (x, z) of the axis the water falls round, `lip` = radius of the overflow into the lower basin, `crown` = radius the upper streams land at, `split` = scene height between the two surfaces. */
export function patchBasinWater(material, uTime, { fall, lip, crown, split }) {
  chainCompile(material, 'dream-fountain-basin-1', (shader) => {
    shader.uniforms.fwTime = uTime; shader.uniforms.fwFall = { value: [fall[0], fall[1], lip, crown] }; shader.uniforms.fwSplit = { value: split };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFw = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFw; uniform float fwTime; uniform vec4 fwFall; uniform float fwSplit; vec3 fwG; float fwFoam;
${NOISE}
vec2 fwWave( vec2 r, float d, float r0 ) {   // slope of the rings running out from radius r0
  float a = 0.055 / ( 1.0 + 1.1 * abs( d - r0 ) ), n = fwN( r * 1.7 + fwTime * 0.25 ) * 5.0;
  float s = cos( d * 17.0 - fwTime * 7.4 + n ) * a + cos( d * 31.0 - fwTime * 10.6 + n * 1.7 ) * a * 0.55;
  vec2 e = vec2( 0.045, 0.0 ), q = r * 5.5 + vec2( fwTime * 0.7, -fwTime * 0.5 );
  float c = fwN( q );
  return r / max( d, 0.05 ) * s + vec2( fwN( q + e.xy * 5.5 ) - c, fwN( q + e.yx * 5.5 ) - c ) * 0.14;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 r = vFw.xz - fwFall.xy; float d = length( r ), up = step( fwSplit, vFw.y ), r0 = mix( fwFall.z, fwFall.w, up );
  vec2 sl = fwWave( r, d, r0 ); fwG = vec3( sl.x, 0.0, sl.y );
  vec2 f = vFw.xz + sl * 2.4, cell = f / 0.16, g = abs( fract( cell ) - 0.5 );   // the tiled floor, bent by the ripples
  float far = 1.0 - smoothstep( 0.25, 0.9, max( fwidth( cell.x ), fwidth( cell.y ) ) );
  float grout = smoothstep( 0.43, 0.48, max( g.x, g.y ) ) * far, tone = mix( 0.5, fwH( floor( cell ) ), far );
  vec2 k = f * 2.6; float web = pow( 1.0 - abs( fwN( k + fwTime * 0.35 ) - fwN( k * 1.3 - fwTime * 0.28 + 4.0 ) ), 9.0 );
  vec3 floorCol = mix( vec3( 0.045, 0.34, 0.40 ), vec3( 0.13, 0.58, 0.60 ), tone ) * ( 1.0 - 0.38 * grout ) * ( 0.72 + 0.62 * web );
  float ring = 1.0 - smoothstep( 0.10, 0.42, abs( d - r0 - 0.08 ) );
  fwFoam = ring * smoothstep( 0.36, 0.72, fwN( r * 9.0 - fwTime * vec2( 1.3, 0.9 ) ) * 0.65 + fwN( r * 21.0 + fwTime * 1.6 ) * 0.35 );
  diffuseColor.rgb = mix( floorCol, vec3( 0.86, 0.93, 0.93 ), fwFoam * 0.8 );
  diffuseColor.a = max( diffuseColor.a, 0.94 );
}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normal - ( viewMatrix * vec4( fwG, 0.0 ) ).xyz * ( 1.0 - 0.6 * fwFoam ) );')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.7, fwFoam );');
  });
  return material;
}

/** Falling streams (tubes with uv.x along the flow): strands and gaps run with the water, thinning toward the end. */
export function patchFountainStream(material, uTime) {
  chainCompile(material, 'dream-fountain-stream-1', (shader) => {
    shader.uniforms.fwTime = uTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFwUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFwUv = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vFwUv; uniform float fwTime;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float run = fwN( vec2( vFwUv.x * 13.0 - fwTime * 5.2, vFwUv.y * 5.0 ) ) * 0.6 + fwN( vec2( vFwUv.x * 34.0 - fwTime * 9.5, vFwUv.y * 9.0 ) ) * 0.4;
  diffuseColor.a *= mix( 1.35, 0.35 + 1.5 * smoothstep( 0.30, 0.72, run ), smoothstep( 0.0, 0.45, vFwUv.x ) ); }`);
  });
  return material;
}
