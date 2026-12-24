// The Yamuna and the western sea: wooden naukas at the ghats and under way, the drivable one, lamps set afloat at
// dusk, and the open water beyond the edge of the engine's own lake surface.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { addBeam, addBox, addCyl, addSphere, buildBucketGeo, makeBucket, pushQuad, pushTri, rgb } from '../lake-city/geo.js';
import { chainCompile } from '../lake-city/pbr.js';
import { sampleHullBuoyancy } from '../lake-city/physics.js';
import { GLSL_NOISE, worldPos } from '../dream-city/vrindavan-kit.js';
import { definePlace } from './place.js';

const WOOD = rgb('#7d5636'), WOODD = rgb('#54371f'), WOODL = rgb('#b98a58'), SAFF = rgb('#d97a1e'), CRIM = rgb('#a02a34'), CREAM = rgb('#efe0be'), MARI = rgb('#f0a01e'), JAS = rgb('#f6f0dc'), BRASS = rgb('#d0a24c'), MAT = rgb('#b79a63'), BLUE = rgb('#23568f');

/** Lines of a Yamuna nauka of length L and beam W: half beam, sheer and keel at t in -1..1 (stern .. prow). */
export const hullAt = (t, L, W) => { const a = Math.abs(t), w = (W / 2) * Math.pow(Math.max(0, 1 - Math.pow(a, 2.7)), 0.72) + 0.012, up = t > 0 ? 0.62 : 0.44; return { y: (t * L) / 2, w, zt: 0.34 + up * Math.pow(a, 2.5) * (L / 6), zb: -0.2 + 0.52 * Math.pow(a, 3.2) * (L / 6) }; };

/** A nauka in plan coordinates (prow to +y, waterline at 0). `awning` puts a reed-mat hood over the after half. */
export function naukaGeometry({ L = 7.2, W = 1.7, awning = true, lamp = true, benches = [-0.34, 0.12, 0.44], col = WOOD } = {}) {
  const b = makeBucket(), n = 22, ring = (t, k = 1, lift = 0) => { const h = hullAt(t, L, W), w = h.w * k; return [[0, h.y, h.zb + lift], [w * 0.52, h.y, h.zb + 0.03 + lift], [w * 0.86, h.y, h.zb + (h.zt - h.zb) * 0.42 + lift * 0.6], [w, h.y, h.zt]]; };
  for (let i = 0; i < n; i++) {
    const t0 = -1 + (2 * i) / n, t1 = t0 + 2 / n, A = ring(t0), B = ring(t1), Ai = ring(t0, 0.93, 0.05), Bi = ring(t1, 0.93, 0.05), u0 = ((t0 + 1) * L) / 2, u1 = ((t1 + 1) * L) / 2, vs = [0, 0.32, 0.62, 0.98];
    for (const s of [1, -1]) for (let k = 0; k < 3; k++) {
      const m = (p) => [p[0] * s, p[1], p[2]], q = [m(A[k]), m(B[k]), m(B[k + 1]), m(A[k + 1])], r = [m(Bi[k]), m(Ai[k]), m(Ai[k + 1]), m(Bi[k + 1])], uv = [[u0, vs[k]], [u1, vs[k]], [u1, vs[k + 1]], [u0, vs[k + 1]]], uw = [uv[1], uv[0], uv[3], uv[2]], nz = [0, -0.75, -0.2][k], nx = [0.15, 0.7, 1][k] * s, c = k === 2 ? col : WOODD, l = Math.hypot(nx, nz);
      if (s > 0) { pushQuad(b, ...q, [nx / l, 0, nz / l || -1], ...uv, c); pushQuad(b, ...r, [-nx / l, 0, -nz / l || 1], ...uw, WOODL); } else { pushQuad(b, q[1], q[0], q[3], q[2], [nx / l, 0, nz / l || -1], uv[1], uv[0], uv[3], uv[2], c); pushQuad(b, r[1], r[0], r[3], r[2], [-nx / l, 0, -nz / l || 1], uw[1], uw[0], uw[3], uw[2], WOODL); }
    }
    for (const s of [1, -1]) { const g0 = hullAt(t0, L, W), g1 = hullAt(t1, L, W); addBeam(b, [g0.w * s, g0.y, g0.zt], [g1.w * s, g1.y, g1.zt], 0.032, WOODD, 6); addBeam(b, [g0.w * s * 1.005, g0.y, g0.zt - 0.11], [g1.w * s * 1.005, g1.y, g1.zt - 0.11], 0.017, i % 2 ? SAFF : CRIM, 5); }
  }
  // floor boards, thwarts, fore and after decks
  for (let i = 3; i < n - 3; i++) { const t0 = -1 + (2 * i) / n, t1 = t0 + 2 / n, a = hullAt(t0, L, W), c = hullAt(t1, L, W), z = 0.07, k = 0.74; pushQuad(b, [-a.w * k, a.y, z], [a.w * k, a.y, z], [c.w * k, c.y, z], [-c.w * k, c.y, z], [0, 0, 1], [0, 0], [a.w * 2, 0], [a.w * 2, 0.3], [0, 0.3], WOODL); }
  for (const t of benches) { const h = hullAt(t, L, W); addBox(b, -h.w * 0.95, h.y - 0.13, 0.25, h.w * 0.95, h.y + 0.13, 0.3, WOODL); }
  for (const s of [1, -1]) { const m = 6; for (let i = 0; i < m; i++) { const t0 = s * (0.7 + (0.29 * i) / m), t1 = s * (0.7 + (0.29 * (i + 1)) / m), a = hullAt(t0, L, W), c = hullAt(t1, L, W), za = a.zt - 0.03, zc = c.zt - 0.03, q = [[-a.w, a.y, za], [a.w, a.y, za], [c.w, c.y, zc], [-c.w, c.y, zc]], uv = [[0, 0], [a.w * 2, 0], [a.w * 2, 0.2], [0, 0.2]]; if (s > 0) pushQuad(b, ...q, [0, 0, 1], ...uv, WOODL); else pushQuad(b, q[1], q[0], q[3], q[2], [0, 0, 1], uv[1], uv[0], uv[3], uv[2], WOODL); } }
  // painted eye, garland and lamp at the prow; a rudder oar at the stern
  const p = hullAt(0.93, L, W), q = hullAt(0.76, L, W), NC = 40; for (const s of [1, -1]) { addSphere(b, s * (q.w + 0.004), q.y, q.zt - 0.2, 0.012, 0.085, 0.05, 10, 5, CREAM); addSphere(b, s * (q.w + 0.012), q.y + 0.01, q.zt - 0.2, 0.01, 0.034, 0.036, 8, 5, BLUE); }
  for (let i = 0; i <= NC; i++) { const t = i / NC, s = t < 0.5 ? -1 : 1, k = Math.abs(t * 2 - 1), h = hullAt(0.95 - k * 0.5, L, W), sag = 0.07 * Math.abs(Math.sin(k * Math.PI * 4)); addSphere(b, s * (h.w + 0.035), h.y, h.zt - 0.04 - sag, 0.036, 0.036, 0.034, 6, 4, i % 3 ? MARI : JAS); }
  if (lamp) { addCyl(b, 0, p.y - 0.16, p.zt - 0.04, p.zt + 0.2, 0.02, 0.014, 7, BRASS); addCyl(b, 0, p.y - 0.16, p.zt + 0.2, p.zt + 0.25, 0.03, 0.075, 10, BRASS); }
  { const h = hullAt(-0.86, L, W); addBeam(b, [0.18, h.y + 0.5, h.zt + 0.5], [0.36, h.y - 1.0, -0.12], 0.024, WOODL, 6); addBox(b, 0.33, h.y - 1.32, -0.34, 0.37, h.y - 0.86, 0.02, WOODD); }
  if (awning) {
    const y0 = -L * 0.33, y1 = L * 0.05, m = 12, H = 1.42, P = (i, y, k = 1) => { const a = Math.PI * (i / m), h = hullAt((y * 2) / L, L, W); return [-Math.cos(a) * h.w * k, y, 0.34 + Math.sin(a) ** 0.8 * H * k]; };
    for (let j = 0; j < 4; j++) { const ya = y0 + ((y1 - y0) * j) / 4, yb = y0 + ((y1 - y0) * (j + 1)) / 4; for (let i = 0; i < m; i++) { const A = P(i, ya), B = P(i + 1, ya), D = P(i + 1, yb), E = P(i, yb), a = Math.PI * ((i + 0.5) / m), nn = [-Math.cos(a), 0, Math.sin(a)], uv = [[200 + i * 0.25, ya], [200.25 + i * 0.25, ya], [200.25 + i * 0.25, yb], [200 + i * 0.25, yb]], c = j === 3 || j === 0 ? (i % 2 ? SAFF : CRIM) : MAT; pushQuad(b, B, A, E, D, nn, uv[1], uv[0], uv[3], uv[2], c); pushQuad(b, A, B, D, E, nn.map((v) => -v), ...uv, c.map((v) => v * 0.6)); } }
    for (const y of [y0, (y0 + y1) / 2, y1]) for (let i = 0; i < m; i++) addBeam(b, P(i, y, 1.01), P(i + 1, y, 1.01), 0.022, WOODD, 5); for (let i = 1; i < m; i++) addSphere(b, ...P(i, y1 + 0.03, 1.02), 0.035, 0.035, 0.035, 6, 4, i % 2 ? MARI : JAS);
  }
  return buildBucketGeo(b);
}

function sailGeometry(L) { // a tall bellied sail of saffron and cream with a crimson border
  const b = makeBucket(), y = L * 0.12, H = 5.4, nx = 10, nz = 14, W = 1.75; addBeam(b, [0, y, 0.05], [0, y, H + 0.5], 0.055, WOOD, 8); addBeam(b, [-W * 0.86, y + 0.1, H + 0.06], [W * 0.86, y + 0.1, H + 0.06], 0.035, WOODL, 7); addSphere(b, 0, y, H + 0.6, 0.07, 0.07, 0.1, 8, 6, BRASS);
  const P = (i, j) => { const u = i / nx, v = j / nz, w = W * (1 - 0.18 * v); return [(u - 0.5) * 2 * w, y + 0.12 + Math.sin(u * Math.PI) * Math.sin(0.25 + v * 2.6) * 0.55, 1.0 + v * (H - 0.95)]; }; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], c = i === 0 || i === nx - 1 || j === 0 || j === nz - 1 ? CRIM : j === 4 || j === 9 ? SAFF : CREAM, uv = [[300 + i * 0.3, j * 0.3], [300.3 + i * 0.3, j * 0.3], [300.3 + i * 0.3, j * 0.3 + 0.3], [300 + i * 0.3, j * 0.3 + 0.3]], g = (i - nx / 2) / nx; pushQuad(b, q[1], q[0], q[3], q[2], [g * 1.1, 0.9, 0.1], uv[1], uv[0], uv[3], uv[2], c); pushQuad(b, ...q, [-g * 1.1, -0.9, -0.1], ...uv, c); }
  for (const s of [-1, 1]) { addBeam(b, P(s < 0 ? 0 : nx, 0), [s * 0.7, -L * 0.2, 0.4], 0.008, CREAM, 4); addBeam(b, [s * W * 0.84, y + 0.1, H + 0.06], [s * 0.6, -L * 0.3, 0.42], 0.007, CREAM, 4); } return buildBucketGeo(b);
}

export function naukaMaterial() { // planks and grain follow the boat, not the world
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 0.9 });
  chainCompile(m, 'ff-nauka-v1', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vNu; varying vec3 vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNu = uv; vNo = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vNu; varying vec3 vNo;\n${GLSL_NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
      float nWood = 1.0 - step(100.0, vNu.x), nSeam = abs(fract(vNu.y / 0.155) - 0.5) * 2.0, nGrain = kF(vec3(vNo.x * 9.0, vNo.z * 4.0, vNo.y * 34.0) * vec3(1.0, 1.0, 0.16));
      diffuseColor.rgb *= mix(1.0, (0.74 + 0.5 * nGrain) * mix(1.0, 0.5, smoothstep(0.9, 0.985, nSeam)), nWood);
      float nWeave = 0.5 + 0.5 * sin(vNu.x * 190.0) * sin(vNu.y * 190.0); diffuseColor.rgb *= mix(0.86 + 0.2 * nWeave, 1.0, nWood);
      diffuseColor.rgb *= mix(vec3(0.42, 0.45, 0.42), vec3(1.0), smoothstep(-0.02, 0.1, vNo.y + 0.03 * nGrain));`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.24, roughnessFactor, smoothstep(0.0, 0.13, vNo.y));');
  });
  return m;
}

function farSea(ctx) {
  const wz = ctx.spec.lake.waterZ - 0.02, poly = ctx.spec.lake.polygon, xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), R = 1900, b = makeBucket(), q = (a, c, d, e) => pushQuad(b, [a, c, wz], [d, c, wz], [d, e, wz], [a, e, wz], [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]); q(-R, -R, x0 + 0.5, R); q(x0 + 0.5, y1 - 0.5, 430, R); q(x0 + 0.5, -R, 430, y0 + 0.5);
  const geo = buildBucketGeo(b), mat = new THREE.MeshStandardMaterial({ color: '#12363d', roughness: 0.16, metalness: 0, envMapIntensity: 1.0 }), uT = ctx.braj.u.uT, U = {};
  // the open sea takes its light from the very numbers of the water before it (follow), so the two meet without a seam: blue under the day, a road of gold under the low sun
  for (const k of ['uDeepCol', 'uScatterCol', 'uSkyZenith', 'uSkyHorizon', 'uSunCol', 'uSkyAmbient']) U[k] = { value: new THREE.Color(0.02, 0.08, 0.12) }; U.uSunDir = { value: new THREE.Vector3(0, 1, 0) }; U.uSunIntensity = { value: 1 }; U.uReflTex = { value: null }; U.uReflMatrix = { value: new THREE.Matrix4() }; U.uUsePlanar = { value: 0 };
  chainCompile(mat, 'ff-far-sea-v5', (sh) => { sh.uniforms.uT = uT; Object.assign(sh.uniforms, U); worldPos(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
        vec3 V = normalize(cameraPosition - vKP), L = uSunDir, N = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float d = length(vKP - cameraPosition), day = smoothstep(-0.02, 0.12, L.y), low = smoothstep(0.34, 0.05, L.y) * smoothstep(-0.02, 0.04, L.y), wide = smoothstep(240.0, 1300.0, d);
        float swell = kN(vec3(vKP.xz * vec2(0.012, 0.045), uT * 0.12)), chop = kN(vec3(vKP.xz * vec2(0.05, 0.16) + 7.0, uT * 0.3)), face = (swell - 0.5) * 0.7 + (chop - 0.5) * 0.6 * (1.0 - wide);
        vec3 body = uDeepCol * 1.4 + uScatterCol * (uSkyAmbient * 1.5 + uSunCol * uSunIntensity * day * max(L.y, 0.12) * 1.3) * vec3(0.8, 1.25, 1.15);
        vec3 R = reflect(-V, normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.6))); vec3 sky = mix(uSkyHorizon * mix(0.72, 0.62, low), uSkyZenith, pow(clamp(R.y, 1e-4, 1.0), 0.46));
        if (uUsePlanar > 0.5) {      // the sky as it is, out of the mirror the near water looks into
          vec4 q = uReflMatrix * vec4(vKP, 1.0); vec2 r = q.xy / max(q.w, 1e-3) * 0.5 + 0.5; r.y += 0.012 + 0.03 * face + 0.11 * day; r = clamp(r, 0.002, 0.998); vec3 m = (texture2D(uReflTex, r).rgb * 2.0 + texture2D(uReflTex, clamp(r + vec2(0.012, 0.02), 0.002, 0.998)).rgb + texture2D(uReflTex, clamp(r + vec2(-0.012, 0.035), 0.002, 0.998)).rgb) * 0.25;
          sky = m / (1.0 + max(vec3(0.0), m - vec3(mix(2.35, 0.72, day))) * 0.7) * mix(1.0, mix(0.74, 0.72, low), day); sky = mix(sky, uSkyZenith * 1.6 + uSkyHorizon * 0.12, 0.34 * day * (1.0 - low)); }
        float f = clamp(0.02 + 0.98 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0), 0.02, mix(mix(0.42, 0.17, day), mix(0.62, 0.46, day), wide)) * (1.0 - 0.55 * face); vec3 col = mix(body, sky, f);
        vec2 a = normalize(-V.xz + 1e-4), b = normalize(L.xz + 1e-4); float road = pow(max(dot(a, b), 0.0), mix(26.0, 90.0, wide)), gl = smoothstep(0.52, 0.86, kN(vec3(vKP.xz * vec2(0.09, 0.3), uT * 0.9)) * 0.6 + chop * 0.5);
        col += uSunCol * uSunIntensity * day * road * (0.05 + 0.5 * gl) * mix(0.12, 0.75, low) * smoothstep(0.55, 0.05, L.y);
        outgoingLight = col; }
      #include <opaque_fragment>`).replace('#include <common>', '#include <common>\nuniform vec3 uDeepCol, uScatterCol, uSkyZenith, uSkyHorizon, uSunCol, uSkyAmbient, uSunDir;\nuniform float uSunIntensity, uUsePlanar;\nuniform sampler2D uReflTex;\nuniform mat4 uReflMatrix;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT;'); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float d = length(vKP - cameraPosition), k = 0.085 / (1.0 + d * 0.006); vec2 p = vKP.xz * 0.11; float t = uT * 0.35;
        vec2 g = vec2(kN(vec3(p, t)) - kN(vec3(p + vec2(0.35, 0.0), t)), kN(vec3(p, t)) - kN(vec3(p + vec2(0.0, 0.35), t))) + 0.6 * vec2(kN(vec3(p * 3.1, t * 1.7)) - kN(vec3(p * 3.1 + vec2(0.35, 0.0), t * 1.7)), kN(vec3(p * 3.1, t * 1.7 + 9.0)) - kN(vec3(p * 3.1 + vec2(0.0, 0.35), t * 1.7 + 9.0)));
        normal = normalize((viewMatrix * vec4(normalize(vec3(g.x * k * 8.0, 1.0, g.y * k * 8.0)), 0.0)).xyz); roughnessFactor = 0.0; }`).replace('#include <lights_physical_fragment>', 'roughnessFactor = 0.14 + 0.22 * smoothstep(60.0, 700.0, length(vKP - cameraPosition));\n#include <lights_physical_fragment>'); });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'krishna-far-sea'; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.userData.noSpeckCull = mesh.userData.skipPlanarRefl = true;
  mesh.userData.follow = (from) => { if (from) for (const k in U) { const v = from[k]?.value; if (v === undefined || v === null) continue; if (typeof v === 'number' || v.isTexture) U[k].value = v; else U[k].value.fromArray(v.toArray()); } }; return mesh;
}

/** Closed course through plan points, walked by arc length. */
export function buildCourse(pts, n = 40) { const P = [], N = pts.length; for (let i = 0; i < N; i++) { const a = pts[(i + N - 1) % N], b = pts[i], c = pts[(i + 1) % N], d = pts[(i + 2) % N]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; P.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } } P.push(P[0]); const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = s[s.length - 1]; let cur = 0; return { len, at(d) { d = ((d % len) + len) % len; if (s[cur] > d) cur = 0; while (cur < s.length - 2 && s[cur + 1] < d) cur++; const f = (d - s[cur]) / (s[cur + 1] - s[cur] || 1), a = P[cur], b = P[cur + 1]; return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, yaw: Math.atan2(-(b[0] - a[0]), b[1] - a[1]) }; } }; }

const DIYA_VERT = /* glsl */`attribute float aS; varying float vS; varying float vD; uniform float uPx; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vS = aS; vD = -mv.z; gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * 0.62 / max(0.2, -mv.z), 2.0, 260.0); }`;
const DIYA_FRAG = /* glsl */`uniform float uT, uNight; varying float vS; varying float vD; void main(){ vec2 p = (gl_PointCoord - 0.5) * 2.0; p.y = -p.y; float fl = 0.86 + 0.14 * sin(uT * 11.0 + vS * 40.0) * sin(uT * 7.3 + vS * 91.0); vec2 q = p - vec2(0.03 * sin(uT * 6.0 + vS * 30.0) * (p.y + 0.1), 0.12);
  float w = max(1e-3, 0.07 * (1.0 - smoothstep(-0.02, 0.34, q.y)) * smoothstep(-0.16, 0.0, q.y)), core = (1.0 - smoothstep(w * 0.35, w, abs(q.x))) * step(-0.16, q.y) * step(q.y, 0.34); float r = length(p * vec2(1.0, 1.15)), halo = exp(-r * r * 9.0) * 0.55 + exp(-r * 5.0) * 0.12; float refl = exp(-abs(p.x) * 13.0) * (1.0 - smoothstep(-0.12, 0.0, p.y)) * smoothstep(-1.0, -0.25, p.y) * (0.6 + 0.4 * sin(p.y * 38.0 + uT * 4.0 + vS * 20.0));
  vec3 c = vec3(3.4, 1.75, 0.55) * core * fl * (0.45 + uNight) + vec3(1.0, 0.44, 0.11) * (halo * 1.25 + refl * 0.5) * fl * uNight; float a = 1.0 - smoothstep(0.8, 1.0, max(abs(p.x), abs(p.y))); gl_FragColor = vec4(c * a, 1.0); }`;

export function buildRiver(ctx) {
  const N = ctx.spec.nauka || { moored: [], sailing: [] }, wz = ctx.spec.lake.waterZ, rnd = mulberry32(0x5a3d);
  return definePlace(ctx, 'krishna-river', (part, group) => {
    const mat = naukaMaterial(), geo = naukaGeometry(), sail = sailGeometry(7.2), n = N.moored.length + N.sailing.length, hulls = new THREE.InstancedMesh(geo, mat, n), sails = new THREE.InstancedMesh(sail, mat, Math.max(1, N.sailing.filter((s) => s.sail).length)); hulls.name = 'yamuna-naukas'; sails.name = 'nauka-sails'; for (const m of [hulls, sails]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; group.add(m); }
    const boats = [...N.moored.map(([x, y, yaw]) => ({ x, y, yaw, moored: true, k: 0.9 + 0.16 * rnd() })), ...N.sailing.map((s, i) => ({ course: buildCourse(s.route), speed: s.speed, sail: s.sail, s: i * 40, k: s.sail ? 1.35 : 1.05 }))], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), Sc = new THREE.Vector3(); let sea = null;
    if (typeof document !== 'undefined' || true) { sea = farSea(ctx); group.add(sea); }
    const pose = (b, t, rain, wind) => { const c = b.course?.at(b.s); if (c) { b.x = c.x; b.y = c.y; b.yaw = c.yaw; } const q = sampleHullBuoyancy(b.x, b.y, b.yaw, t, { halfLength: 3.1, halfBeam: 0.8, calm: 0.42, rain, shoreDist: 9, windStrength: wind }); b.z = wz + q.heave; b.pitch = q.pitch * 0.7; b.roll = q.roll * 0.8; P.set(b.x, b.z, -b.y); E.set(b.pitch, b.yaw, b.roll); Q.setFromEuler(E); Sc.setScalar(b.k); M.compose(P, Q, Sc); };
    const step = (dt, t) => { const u = ctx.lc?.sharedUniforms, rain = u?.uRain?.value ?? 0, wind = u?.uWindStrength?.value ?? 1; let k = 0; boats.forEach((b, i) => { if (b.course) b.s += dt * b.speed; pose(b, t, rain, wind); hulls.setMatrixAt(i, M); if (b.sail) sails.setMatrixAt(k++, M); }); hulls.instanceMatrix.needsUpdate = true; sails.instanceMatrix.needsUpdate = true; }; step(0, 0);
    // lamps afloat: leaf bowls with marigolds, set out from the three ghats and carried slowly downstream
    const D = [], ghats = [[-135, -103, -59.2, -70, 58], [12, 36, -61.6, -70, 34], [-341, -326.6, -40, 24, 30]]; for (const [x0, x1, y0, y1, m] of ghats) for (let i = 0; i < m; i++) D.push({ x0, x1, y0: Math.min(y0, y1), y1: Math.max(y0, y1), x: x0 + rnd() * (x1 - x0), y: y0 + (y1 - y0) * rnd() ** 1.5, v: 0.05 + 0.06 * rnd(), s: rnd(), sea: x1 < -300 });
    const bb = makeBucket(), leaf = rgb('#5d7a34'), leaf2 = rgb('#86994a'); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, c = ((i + 1) / 9) * Math.PI * 2, p = (q, r, z) => [Math.cos(q) * r, Math.sin(q) * r, z]; pushQuad(bb, p(a, 0.03, 0.005), p(c, 0.03, 0.005), p(c, 0.105, 0.05 + 0.012 * (i % 2)), p(a, 0.105, 0.05 + 0.012 * (i % 2)), [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], i % 2 ? leaf : leaf2); pushQuad(bb, p(c, 0.03, 0.005), p(a, 0.03, 0.005), p(a, 0.105, 0.05), p(c, 0.105, 0.05), [Math.cos(a), Math.sin(a), 0], [0, 0], [1, 0], [1, 1], [0, 1], leaf); if (i % 3 === 0) addSphere(bb, ...p(a + 0.3, 0.06, 0.04), 0.03, 0.03, 0.024, 7, 4, [MARI, rgb('#c23a52'), JAS][i / 3]); } addCyl(bb, 0, 0, 0.015, 0.045, 0.022, 0.034, 8, rgb('#a5583a')); void pushTri;
    const bowlGeo = buildBucketGeo(bb), bowlMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), bowls = new THREE.InstancedMesh(bowlGeo, bowlMat, D.length), pos = new Float32Array(D.length * 3), fg = new THREE.BufferGeometry(); bowls.name = 'yamuna-diyas'; bowls.frustumCulled = false; fg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); fg.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(D.map((d) => d.s)), 1));
    const uF = { uT: ctx.braj.u.uT, uNight: { value: 0 }, uPx: { value: 900 } }, fm = new THREE.ShaderMaterial({ vertexShader: DIYA_VERT, fragmentShader: DIYA_FRAG, uniforms: uF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), flames = new THREE.Points(fg, fm); flames.name = 'yamuna-diya-flames'; flames.frustumCulled = false; flames.renderOrder = 6; group.add(bowls, flames);
    let tick = 0; const float = (dt, t) => { E.set(0, 0, 0); for (let i = 0; i < D.length; i++) { const d = D[i]; if (d.sea) { d.y += Math.sin(t * 0.07 + d.s * 9) * 0.02 * dt; d.x += Math.cos(t * 0.05 + d.s * 7) * 0.02 * dt; } else { d.x -= d.v * dt; d.y += Math.sin(t * 0.11 + d.s * 20) * 0.012 * dt; if (d.x < d.x0) d.x = d.x1; } const h = wz + 0.012 + 0.012 * Math.sin(t * 1.3 + d.s * 31); P.set(d.x, h, -d.y); E.set(0.05 * Math.sin(t * 1.1 + d.s * 17), d.s * 6.3 + t * 0.05, 0.05 * Math.cos(t * 1.4 + d.s * 11)); Q.setFromEuler(E); Sc.setScalar(1.15); M.compose(P, Q, Sc); bowls.setMatrixAt(i, M); pos[i * 3] = d.x; pos[i * 3 + 1] = h + 0.085; pos[i * 3 + 2] = -d.y; } bowls.instanceMatrix.needsUpdate = true; fg.attributes.position.needsUpdate = true; }; float(0, 0);
    return {
      boats, count: { naukas: n, diyas: D.length }, prow: new THREE.Vector3(),
      /** Plan pose of a sailing boat's after deck: where its boatman stands. */
      deck(i, along = -2.35, out = new THREE.Vector3()) { const b = boats[N.moored.length + i]; if (!b) return null; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), l = along * b.k, h = hullAt((along * 2) / 7.2, 7.2, 1.7); out.set(b.x - s * l, b.z + h.zt * b.k * 0.92 - Math.sin(b.pitch) * -l, -(b.y + c * l)); return { pos: out, yaw: b.yaw }; },
      update(dt, t, st, eye) { sea?.userData.follow(ctx.lc?.water?.allWaterMats?.[0]?.uniforms); step(Math.min(dt, 0.1), t); if (eye && ghats.some(([a, b, c, d]) => Math.hypot(eye.x - (a + b) / 2, -eye.z - (c + d) / 2) < 150)) { bowls.visible = flames.visible = true; tick += dt; if (tick > 0.03) { float(Math.min(tick, 0.2), t); tick = 0; } } else bowls.visible = flames.visible = false; const cam = ctx.viewer?.camera, H = ctx.viewer?.renderer?.domElement?.height; if (cam && H) uF.uPx.value = H / (2 * Math.tan((cam.fov * Math.PI) / 360)); },
      updateLighting(grade) { uF.uNight.value = { day: 0, overcast: 0.2, golden: 0.12, sunset: 0.5, dusk: 0.9, night: 1, aurora: 1 }[grade] ?? 0; },
      setPrewarmVisible(on) { if (on) bowls.visible = flames.visible = true; },
      telemetry: () => ({ naukas: n, diyas: D.length }), dispose() { for (const g of [geo, sail, bowlGeo, fg, sea?.geometry]) g?.dispose(); for (const m of [mat, bowlMat, fm, sea?.material]) m?.dispose(); hulls.dispose(); sails.dispose(); bowls.dispose(); },
    };
  }, { setMood() {} });
}

/** The visitor's own boat: the engine's skiff keeps its oars and handling and wears the hull of a small nauka. */
export function dressBoat(ctx) {
  const boats = ctx.lc?.boats; if (!boats) return; boats.setCraft('riva'); const riva = boats.getActiveMesh(); if (riva) riva.visible = false; boats.setCraft('rowboat'); const g = boats.getActiveMesh(); if (!g || g.userData.nauka) return;
  for (const m of g.children) if (m.isMesh) m.visible = false; const mesh = new THREE.Mesh(naukaGeometry({ L: 5.4, W: 1.36, awning: false, benches: [-0.42, 0, 0.4] }), naukaMaterial()); mesh.name = 'nauka-own'; mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); g.userData.nauka = mesh; const set = boats.setCraft.bind(boats); boats.setCraft = () => set('rowboat');
}

/** The lake builder also furnishes the city: its fountains, koi, swans and canals have no place on this river. */
export function pruneCityWater(water) {
  const g = water?.group; if (!g) return 0; const drop = /^vlc-(waterfall|jharna|koi|lily|swans|wake-boats|aare|east-canal|water-pockets|water-rills|lantern)/; let n = 0;
  g.traverse((o) => { if (o === g) return; if (drop.test(o.name || '')) { o.visible = false; o.userData.pruned = true; n++; } });
  for (const o of g.children) if (!o.name && (o.isGroup || o.isPoints || o.isInstancedMesh)) { o.visible = false; o.userData.pruned = true; n++; }
  return n;
}
