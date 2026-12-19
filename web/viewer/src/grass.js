// Instanced lawn grass: curved tapered blades in clumps, scattered only inside generated lawn polygons.
import * as THREE from 'three';
import { mulberry32, pointInPolygon, polygonArea, polygonBounds } from './util.js';

function clumpGeometry(baseColor) {
  const rnd = mulberry32(4242);
  const pos = [], col = [], nor = [], sway = [], idx = [];
  const base = new THREE.Color(baseColor || '#5b7a36');
  const dark = base.clone().multiplyScalar(.45), tipCol = base.clone().lerp(new THREE.Color('#c9c77e'), .35);
  const blades = 10;
  for (let b = 0; b < blades; b++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * .075;
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r;
    const h = .07 + rnd() * .09;
    const w = .0045 + rnd() * .003;
    const lean = rnd() * Math.PI * 2, bend = .2 + rnd() * .55;
    const facing = rnd() * Math.PI;
    const sx = Math.cos(facing), sz = Math.sin(facing);
    const lx = Math.cos(lean), lz = Math.sin(lean);
    const rows = [0, .35, .7, 1];
    const start = pos.length / 3;
    const tint = .85 + rnd() * .3;
    rows.forEach((t, k) => {
      const y = h * t, off = bend * h * t * t;
      const cx = ox + lx * off, cz = oz + lz * off;
      const ww = w * (1 - Math.pow(t, 1.4));
      const c = dark.clone().lerp(base, Math.min(1, t * 1.6)).lerp(tipCol, Math.max(0, t - .55) * 1.4).multiplyScalar(tint);
      const n = [lx * .25, .95, lz * .25];
      if (k < rows.length - 1) {
        pos.push(cx - sx * ww, y, cz - sz * ww, cx + sx * ww, y, cz + sz * ww);
        col.push(c.r, c.g, c.b, c.r, c.g, c.b); nor.push(...n, ...n); sway.push(t * t, t * t);
      } else { pos.push(cx, y, cz); col.push(c.r, c.g, c.b); nor.push(...n); sway.push(1); }
    });
    // rows: 0:(s,s+1) 1:(s+2,s+3) 2:(s+4,s+5) tip: s+6
    for (let k = 0; k < 2; k++) { const a0 = start + k * 2; idx.push(a0, a0 + 1, a0 + 3, a0, a0 + 3, a0 + 2); }
    idx.push(start + 4, start + 5, start + 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  g.setIndex(idx);
  return g;
}

export function buildLawn(lawns, density, uniforms, baseColor) {
  const perM2 = 70 * density;
  const rnd = mulberry32(90210);
  const points = [];
  for (const lawn of lawns) {
    const poly = lawn.polygon;
    if (!poly || poly.length < 3) continue;
    const holes = lawn.holes || [];
    const area = polygonArea(poly) - holes.reduce((s, h) => s + polygonArea(h), 0);
    const n = Math.min(60000, Math.round(area * perM2));
    const [x0, y0, x1, y1] = polygonBounds(poly);
    let tries = 0;
    for (let i = 0; i < n && tries < n * 4; tries++) {
      const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
      if (!pointInPolygon(x, y, poly) || holes.some((h) => pointInPolygon(x, y, h))) continue;
      points.push([x, y, lawn.z ?? 0, Math.max(.2, Math.min(2, lawn.heightScale ?? 1))]);
      i++;
    }
  }
  if (!points.length) return null;
  const geo = clumpGeometry(baseColor);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .82, metalness: 0 });
  material.name = 'plant-foliage-lawn';
  const local = {
    ffFadeNear: { value: 14 },
    ffFadeFar: { value: 30 },
    ffWindDir: { value: new THREE.Vector2(0.84, 0.54) },
    ffRain: { value: 0 },
    ffRealWind: { value: 0 },
    ffWinterFrost: { value: 0 },
    ffActorPos: { value: new THREE.Vector4(0, -999, 0, 0) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, local, uniforms, { ffFadeNear: local.ffFadeNear, ffFadeFar: local.ffFadeFar });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aSway;
uniform float ffTime; uniform float ffWind; uniform float ffFadeNear; uniform float ffFadeFar;
uniform vec2 ffWindDir; uniform float ffRain; uniform float ffRealWind; uniform float ffWinterFrost; uniform vec4 ffActorPos;
varying float vFfLawnSway;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFfLawnSway = aSway;
{
  vec3 ffI = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float fade = 1.0 - smoothstep(ffFadeNear, ffFadeFar, distance(cameraPosition, ffI));
  float snowTuck = 1.0 - clamp(ffWinterFrost, 0.0, 1.0) * 0.65;
  if (ffRealWind > 0.5) {
    if (fade <= 0.001) {
      transformed *= 0.0;
    } else {
      vec2 wn = normalize(ffWindDir + vec2(1e-4));
      vec2 wp = vec2(-wn.y, wn.x);
      float along = dot(ffI.xz, wn);
      float across = dot(ffI.xz, wp);
      float f1 = sin(along * 0.085 - ffTime * 0.65 + sin(across * 0.055 + ffTime * 0.22) * 1.3) * 0.5 + 0.5;
      float f2 = sin(along * 0.16 - ffTime * 1.15 - across * 0.07 + 1.9) * 0.5 + 0.5;
      float lull = sin(ffTime * 0.29 + along * 0.015) * 0.5 + 0.5;
      float peak = smoothstep(0.32, 0.90, (f1 * 0.6 + f2 * 0.4) * (0.48 + 0.62 * lull));
      float gust = min(1.85, (0.16 + clamp(ffRain, 0.0, 1.0) * 0.34 + pow(max(peak, 1e-4), 1.65) * 1.25) * ffWind) * (1.0 - clamp(ffWinterFrost, 0.0, 1.0) * 0.55);
      float ph = ffTime * 1.9 + ffI.x * 0.72 + ffI.z * 0.58;
      float bend = (gust * 0.024 + sin(ph) * 0.015 * gust) * aSway;
      float crossB = cos(ph * 0.88) * 0.010 * gust * aSway;
      vec3 wDisp = vec3(wn.x * bend + wp.x * crossB, -abs(bend) * 0.28, wn.y * bend + wp.y * crossB);
      // Physical radial grass parting beneath Nathan's footsteps & Activa wheels!
      if (ffActorPos.w > 0.05 && abs(ffI.y - ffActorPos.y) < 1.2) {
        vec2 toBlade = ffI.xz - ffActorPos.xz;
        float ad = length(toBlade);
        if (ad < ffActorPos.w) {
          float push = (1.0 - ad / ffActorPos.w);
          push = push * push * aSway;
          vec2 pushDir = ad > 0.01 ? (toBlade / ad) : wn;
          wDisp.x += pushDir.x * push * 0.11;
          wDisp.z += pushDir.y * push * 0.11;
          wDisp.y -= push * 0.055;
        }
      }
      mat3 im = mat3(modelMatrix) * mat3(instanceMatrix);
      float sX2 = max(1e-4, dot(im[0], im[0]));
      float sY2 = max(1e-4, dot(im[1], im[1]));
      float sZ2 = max(1e-4, dot(im[2], im[2]));
      transformed.y *= fade * snowTuck;
      transformed += vec3(dot(im[0], wDisp) / sX2, (dot(im[1], wDisp) / sY2) * fade * snowTuck, dot(im[2], wDisp) / sZ2);
    }
  } else {
    float ph = ffTime * 1.6 + ffI.x * .8 + ffI.z * .6;
    float s = aSway * ffWind * (.7 + .3 * sin(ffTime * .4 + ffI.x * .1));
    transformed.x += (sin(ph) * .018 + sin(ffTime * 7.0 + ffI.z * 5.0) * .004) * s;
    transformed.z += cos(ph * .9) * .014 * s;
    transformed.y *= fade;
  }
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float ffWinterFrost;
varying float vFfLawnSway;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (ffWinterFrost > 0.01) {
  float ffSn = clamp(ffWinterFrost * (0.72 + 0.28 * vFfLawnSway), 0.0, 0.94);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.77, 0.81, 0.85), ffSn);
}`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  material.customProgramCacheKey = () => 'ff-lawn';
  const mesh = new THREE.InstancedMesh(geo, material, points.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  points.forEach(([x, y, z, heightScale], i) => {
    q.setFromAxisAngle(up, rnd() * Math.PI * 2);
    const k = .75 + rnd() * .6;
    s.set(k, k * (.8 + rnd() * .5) * heightScale, k);
    const tz = -y;
    p.set(x, z, tz);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minY) minY = z;
    if (z > maxY) maxY = z;
    if (tz < minZ) minZ = tz;
    if (tz > maxZ) maxZ = tz;
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
    const v = .82 + rnd() * .3;
    c.setRGB(v * (.96 + rnd() * .1), v, v * (.9 + rnd() * .12));
    mesh.setColorAt(i, c);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.name = 'lawn-grass';
  mesh.userData.update = (camera) => {
    // Walk mode keeps blades out to ~30 m; distant orbit views rely on the lawn texture.
    const d = camera.position.y;
    const far = d > 12 ? 14 : 30;
    local.ffFadeNear.value = d > 12 ? 6 : 14;
    local.ffFadeFar.value = far;
    // Skip submitting ~1.3M vertex instances whenever the entire hero lawn is beyond ffFadeFar!
    const cp = camera.position;
    const dx = cp.x < minX ? minX - cp.x : cp.x > maxX ? cp.x - maxX : 0;
    const dy = cp.y < minY ? minY - cp.y : cp.y > maxY ? cp.y - maxY : 0;
    const dz = cp.z < minZ ? minZ - cp.z : cp.z > maxZ ? cp.z - maxZ : 0;
    const lim = far + 1.5;
    mesh.visible = (dx * dx + dy * dy + dz * dz) <= lim * lim;
  };
  return mesh;
}
