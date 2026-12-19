// Steam off the chai: soft camera-facing puffs, all of them in one draw, each living a few seconds. A puff leaves
// the surface where it was born, rises with buoyancy that dies away, swells and thins, is carried round by a
// divergence-free curl-noise field (so the plume curls and wisps the way steam does instead of climbing a straight
// line) and leans with the shared wind. All of that is evaluated in the vertex shader from time, so the CPU only
// moves emitters (the cup the player carries).
//
// Steam is lit by scattering, not by surfaces: a sky ambient term, the sun through a forward-scattering phase
// function (a plume against a low sun glows; each emitter says how much of its plume the sun reaches) and up to four
// warm lamps the same way (the tapri's bare bulb behind the patila lights the plume from behind at dusk). A puff
// fades in where it leaves the surface (no hard line where its card meets the chai) and fades out close to the lens
// rather than filling the frame. An emitter that moves (a cup being carried) leaves its puffs behind it.

import * as THREE from 'three';
import { chainCompile } from './pbr.js';

export const MAX_EMITTERS = 8;
const MAX_LAMPS = 4;

// emitters: [{ pos: THREE.Vector3 (scene), count, radius, rise, size0, size1, life, curl, strength, sunVis }]
export function buildSteam(emitters, sharedUniforms = null, { seed = 7 } = {}) {
  const list = emitters.slice(0, MAX_EMITTERS);
  const total = list.reduce((n, e) => n + (e.count | 0), 0);
  const pos = new Float32Array(total * 4 * 3);
  const uv = new Float32Array(total * 4 * 2);
  const seedA = new Float32Array(total * 4 * 4);
  const index = new Uint16Array(total * 6);
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  let q = 0;
  list.forEach((e, ei) => {
    for (let k = 0; k < (e.count | 0); k++, q++) {
      const ph = (k + rnd() * 0.6) / e.count, spd = rnd(), ang = rnd();
      for (let c = 0; c < 4; c++) {
        const v = q * 4 + c;
        pos[v * 3] = corners[c][0]; pos[v * 3 + 1] = corners[c][1]; pos[v * 3 + 2] = 0;
        uv[v * 2] = corners[c][0] + 0.5; uv[v * 2 + 1] = corners[c][1] + 0.5;
        seedA[v * 4] = ph; seedA[v * 4 + 1] = spd; seedA[v * 4 + 2] = ang; seedA[v * 4 + 3] = ei;
      }
      const i = q * 6, b = q * 4;
      index[i] = b; index[i + 1] = b + 1; index[i + 2] = b + 2; index[i + 3] = b; index[i + 4] = b + 2; index[i + 5] = b + 3;
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('aSteam', new THREE.BufferAttribute(seedA, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);

  const u = {
    uSteamEmit: { value: Array.from({ length: MAX_EMITTERS }, () => new THREE.Vector4(0, -999, 0, 0)) },
    uSteamShape: { value: Array.from({ length: MAX_EMITTERS }, () => new THREE.Vector4(0.1, 1, 0.1, 0.4)) },
    uSteamMotion: { value: Array.from({ length: MAX_EMITTERS }, () => new THREE.Vector4(3, 0.15, 1, 0)) },
    uSteamVel: { value: Array.from({ length: MAX_EMITTERS }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uSteamSun: { value: new THREE.Color(3, 2.9, 2.7) },
    uSteamLamp: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, -999, 0, 0)) },
    uSteamLampCol: { value: new THREE.Color('#ffb066') },
    uSteamAmb: { value: new THREE.Color(0.9, 0.92, 0.95) },
    uSteamOpacity: { value: 1 },
    uTime: sharedUniforms?.uTime || { value: 0 },
    uWindDir: sharedUniforms?.uWindDir || { value: new THREE.Vector2(0.84, 0.54) },
    uWindStrength: sharedUniforms?.uWindStrength || { value: 1 },
    uSunDir: sharedUniforms?.uSunDir || { value: new THREE.Vector3(-0.76, 0.47, 0.45).normalize() },
  };
  list.forEach((e, i) => {
    u.uSteamEmit.value[i].set(e.pos.x, e.pos.y, e.pos.z, e.strength ?? 1);
    u.uSteamShape.value[i].set(e.radius ?? 0.1, e.rise ?? 1, e.size0 ?? 0.1, e.size1 ?? 0.45);
    u.uSteamMotion.value[i].set(e.life ?? 3, e.curl ?? 0.16, e.sunVis ?? 1, 0);
  });

  const material = new THREE.MeshBasicMaterial({ color: '#f3f0ea', transparent: true, depthWrite: false, fog: true });
  material.name = 'vlc-chai-steam';
  chainCompile(material, 'vlc-steam-v1', (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
#define STEAM_EMITTERS ${MAX_EMITTERS}
#define STEAM_LAMPS ${MAX_LAMPS}
attribute vec4 aSteam;
uniform vec4 uSteamEmit[STEAM_EMITTERS];
uniform vec4 uSteamShape[STEAM_EMITTERS];
uniform vec4 uSteamMotion[STEAM_EMITTERS];
uniform vec4 uSteamVel[STEAM_EMITTERS];
uniform vec4 uSteamLamp[STEAM_LAMPS];
uniform vec3 uSteamLampCol;
uniform vec3 uSteamAmb;
uniform vec3 uSteamSun;
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform vec3 uSunDir;
varying vec3 vSteamLight;
varying float vSteamA;
varying vec2 vSteamUv;
varying float vSteamSeed;
varying vec2 vSteamFloor;
varying float vSteamAge;
varying vec2 vSteamSunUv;
// the curl of the potential (sin(y + 1.3 cos z), sin(z + 1.1 cos x), sin(x + 0.9 cos y)): smooth and divergence-free
vec3 steamCurl(vec3 p) {
  float a = cos(p.y + 1.3 * cos(p.z)), b = cos(p.z + 1.1 * cos(p.x)), c = cos(p.x + 0.9 * cos(p.y));
  float dAdz = a * (-1.3 * sin(p.z)), dBdx = b * (-1.1 * sin(p.x)), dCdy = c * (-0.9 * sin(p.y));
  return vec3(dCdy - b, dAdz - c, dBdx - a);
}
float steamPhase(float mu, float g) { float g2 = g * g; return (1.0 - g2) / (12.566 * pow(max(1e-3, 1.0 + g2 - 2.0 * g * mu), 1.5)); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
int se = int(aSteam.w + 0.5);
vec4 sEm = uSteamEmit[se];
vec4 sSh = uSteamShape[se];
vec4 sMo = uSteamMotion[se];
float sLife = sMo.x * (0.75 + 0.5 * aSteam.y);
float sAge = fract(uTime / sLife + aSteam.x);
float sCycle = floor(uTime / sLife + aSteam.x);
float sAng = fract(aSteam.z + sCycle * 0.618) * 6.2832;
// buoyant rise that slows as the puff cools
float sH = sSh.y * (1.0 - exp(-2.4 * sAge)) / (1.0 - exp(-2.4));
vec3 sP = sEm.xyz + vec3(cos(sAng), 0.0, sin(sAng)) * sSh.x * sqrt(fract(aSteam.z * 7.31 + sCycle * 0.37));
sP.y += sH;
sP -= uSteamVel[se].xyz * (sAge * sLife);
vec3 sq = vec3(sP.x * 3.1, sP.y * 2.3 - uTime * 0.9, sP.z * 3.1) + aSteam.z * 11.0;
sP += (steamCurl(sq) + 0.5 * steamCurl(sq * 2.1 + 5.0)) * sMo.y * (0.25 + sAge);
sP.xz += uWindDir * uWindStrength * (0.10 * sH + 0.22 * sAge * sAge);
float sSize = mix(sSh.z, sSh.w, sqrt(sAge)) * (0.8 + 0.4 * aSteam.y);
float sRot = sAng + sAge * (aSteam.y - 0.5) * 2.0;
vec2 sc = vec2(cos(sRot) * position.x - sin(sRot) * position.y, sin(sRot) * position.x + cos(sRot) * position.y) * sSize;
vec3 sRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
vec3 sUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
vec3 sWorld = sP + sRight * sc.x + sUp * sc.y;
vec3 sToEye = normalize(cameraPosition - sP);
// the card's own axes on screen, and the sun's direction across it (the side of a puff facing the sun is the lit one)
vec3 sEx = cos(sRot) * sRight + sin(sRot) * sUp, sEy = -sin(sRot) * sRight + cos(sRot) * sUp;
vSteamSunUv = vec2(dot(uSunDir, sEx), dot(uSunDir, sEy));
vSteamAge = sAge;
// single scattering through the phase function, plus a floor for the light a dense puff scatters many times (lit
// from the viewer's side it still glows, like a cloud)
vec3 sLight = uSteamAmb + uSteamSun * sMo.z * (0.22 + steamPhase(dot(-uSunDir, sToEye), 0.55));
for (int i = 0; i < STEAM_LAMPS; i++) {
  vec4 L = uSteamLamp[i];
  if (L.w <= 0.0) continue;
  vec3 d = sP - L.xyz;
  float d2 = dot(d, d);
  sLight += uSteamLampCol * L.w * (0.22 + steamPhase(dot(normalize(d), sToEye), 0.5)) / (0.04 + d2);
}
vSteamLight = sLight;
vSteamA = sEm.w * smoothstep(0.0, 0.06, sAge) * pow(1.0 - sAge, 1.5);
vSteamUv = uv;
vSteamSeed = aSteam.z + sCycle * 0.13;
vSteamFloor = vec2(sWorld.y, sEm.y);
transformed = sWorld;`)
      .replace('#include <project_vertex>', `vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
gl_Position = projectionMatrix * mvPosition;
vSteamA *= smoothstep(0.18, 0.75, -mvPosition.z);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uSteamOpacity;
varying vec3 vSteamLight;
varying float vSteamA;
varying vec2 vSteamUv;
varying float vSteamSeed;
varying vec2 vSteamFloor;
varying float vSteamAge;
varying vec2 vSteamSunUv;
float steamHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float steamNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), w = f * f * (3.0 - 2.0 * f);
  return mix(mix(steamHash(i), steamHash(i + vec2(1.0, 0.0)), w.x), mix(steamHash(i + vec2(0.0, 1.0)), steamHash(i + vec2(1.0, 1.0)), w.x), w.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 sd = vSteamUv * 2.0 - 1.0;
float sr = dot(sd, sd);
// a soft puff torn into wisps that churn as it ages (value-noise fbm in the card's frame, seeded per puff)
vec2 sq2 = sd * 1.6 + vec2(vSteamSeed * 17.3, vSteamSeed * 29.1 - vSteamAge * 1.4);
float sn = 0.55 * steamNoise(sq2) + 0.30 * steamNoise(sq2 * 2.07 + 3.1) + 0.15 * steamNoise(sq2 * 4.13 + 7.7);
float sShape = exp(-sr * 2.4) * (1.0 - smoothstep(0.5, 1.0, sr));
float sPuff = sShape * smoothstep(0.28, 0.78, sn + 0.30 * sShape - 0.18 * vSteamAge);
// lit side toward the sun, a little brighter on top from the sky
float sSide = 0.62 + 0.38 * clamp(dot(sd, vSteamSunUv) * 0.8 + 0.5, 0.0, 1.0);
diffuseColor.rgb *= vSteamLight * mix(1.0, sSide, 0.7) * (0.92 + 0.08 * sd.y);
diffuseColor.a *= sPuff * vSteamA * uSteamOpacity * smoothstep(vSteamFloor.y, vSteamFloor.y + 0.05, vSteamFloor.x);
if (diffuseColor.a < 0.002) discard;`);
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'vlc-chai-steam';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;
  mesh.userData.skipPlanarRefl = true;

  return {
    mesh,
    uniforms: u,
    count: total,
    // move emitter i (scene coordinates) and set how much it steams (0 off)
    setEmitter(i, x, y, z, strength = null) {
      const e = u.uSteamEmit.value[i];
      if (!e) return;
      e.x = x; e.y = y; e.z = z;
      if (strength !== null) e.w = strength;
    },
    strength(i) { return u.uSteamEmit.value[i]?.w ?? 0; },
    // how much of emitter i's plume the sun reaches (0..1), and how fast the emitter moves (scene, m/s)
    setSunVis(i, v) { const m = u.uSteamMotion.value[i]; if (m) m.z = v; },
    setVelocity(i, x, y, z) { u.uSteamVel.value[i]?.set(x, y, z, 0); },
    setLamps(lamps, color = null) {
      for (let i = 0; i < MAX_LAMPS; i++) {
        const l = lamps[i];
        if (l) u.uSteamLamp.value[i].set(l.pos.x, l.pos.y, l.pos.z, l.intensity ?? 1);
        else u.uSteamLamp.value[i].w = 0;
      }
      if (color) u.uSteamLampCol.value.set(color);
    },
    // light (radiance scales, linear): { ambient, sun (sun colour x intensity), lamp (scales every lamp), opacity }
    setLight({ ambient = null, sun = null, lamp = null, opacity = null } = {}) {
      if (ambient !== null) u.uSteamAmb.value.copy(ambient);
      if (sun !== null) u.uSteamSun.value.copy(sun);
      if (lamp !== null) for (const l of u.uSteamLamp.value) if (l.y > -900) l.w = lamp;
      if (opacity !== null) u.uSteamOpacity.value = opacity;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
