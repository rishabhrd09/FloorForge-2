// The masonry of Kansa Mahal: walls, bastions, vaults and floors of dressed stone, in one material that knows its own
// coursing. Each vertex also carries how much sky it sees and the lamplight that falls on it (baked from the lamps of its
// room), so the halls under the ground are lit by their oil lamps and by nothing else.
import * as THREE from 'three';
import { clamp } from '../util.js';
import { chainCompile } from '../lake-city/pbr.js';
import { worldPos } from '../dream-city/vrindavan-kit.js';

export const FORT = { ashlar: 0, basalt: 1, dressed: 2, paving: 3, rock: 4, iron: 5, brass: 6, timber: 7, lime: 8, cloth: 9, water: 10 };
const TAU = Math.PI * 2;

export function createFortMaterial(u, uNight) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }); m.name = 'krishna-fort';
  return chainCompile(m, 'krishna-fort-v5', (sh) => {
    worldPos(sh, 'attribute vec2 aFuv;\nattribute vec2 aFk;\nattribute vec4 aGlow;\nattribute vec4 aGdir;\nvarying vec2 vFuv;\nvarying vec2 vFk;\nvarying vec3 vGlow;\nvarying vec3 vGdir;', 'vFuv = aFuv; vFk = aFk; vGlow = aGlow.rgb * aGlow.rgb * 16.0; vGdir = aGdir.xyz;');
    sh.uniforms.uT = u.uT; sh.uniforms.uRainK = u.uRainK; sh.uniforms.uNight = uNight;
    const lights = THREE.ShaderChunk.lights_fragment_begin.replaceAll('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= smoothstep(0.02, 0.2, vFk.y);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFuv;\nvarying vec2 vFk;\nvarying vec3 vGlow;\nvarying vec3 vGdir;\nuniform float uT, uRainK, uNight;\nfloat fH, fR, fM;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float k = floor(vFk.x + 0.5), d = length(vViewPosition), near = 1.0 - smoothstep(12.0, 42.0, d); vec3 p = vKP, n = normalize(vKN); fH = 0.0; fR = 0.88; fM = 0.0;
  float big = kF(p * 0.21), mid = kN(p * 1.7 + 4.0), fine = kN(p * 11.0), grit = kN(p * 47.0);
  if (k < 1.5 || (k > 2.5 && k < 3.5) || k > 7.5 && k < 8.5) {
    vec2 c = k < 0.5 ? vec2(0.92, 0.44) : k < 1.5 ? vec2(1.36, 0.62) : k < 3.5 ? vec2(0.94, 0.94) : vec2(0.62, 0.3);
    float row = floor(vFuv.y / c.y), jit = kH(vec3(row, 1.7, 2.3)), ux = vFuv.x / c.x + jit * 7.0 + (k > 2.5 && k < 3.5 ? 0.0 : 0.16 * sin(row * 2.4 + floor(vFuv.x / (c.x * 5.0))));
    vec2 id = vec2(floor(ux), row), f = vec2(fract(ux), fract(vFuv.y / c.y)), e = min(f, 1.0 - f) * c; float m = min(e.x, e.y), fw = max(fwidth(vFuv.x), fwidth(vFuv.y)), see = 1.0 - smoothstep(0.03, 0.2, fw);
    float joint = smoothstep(0.0, 0.012 + fw * 0.9, m - 0.004 - 0.006 * fine), tone = kH(vec3(id, 3.0)), warm = kH(vec3(id, 9.0));
    diffuseColor.rgb *= mix(1.0, 0.8 + 0.38 * tone, 0.35 + 0.65 * see); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.02, 0.8), 0.5 * warm * see); diffuseColor.rgb *= mix(1.0, mix(k > 2.5 && k < 3.5 ? 0.62 : 0.44, 1.0, joint), see);
    fH = (joint * 0.02 + smoothstep(0.0, 0.09, m) * 0.012 * (k < 1.5 ? 1.0 : 0.3)) * see + (mid * 0.02 + fine * 0.006 + grit * 0.0022) * near; if (k > 2.5 && k < 3.5) fR = 0.7;
    if (k > 7.5) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 1.0, 0.94), 0.5) * (0.9 + 0.2 * mid); }
  } else if (k < 2.5) { fH = (mid * 0.008 + fine * 0.004 + grit * 0.0014) * near; diffuseColor.rgb *= 0.9 + 0.2 * mid; fR = 0.74; }
  else if (k < 4.5) { float s = kF(p * vec3(1.1, 1.7, 1.1)), q = kF(p * 3.4 + 8.0), cr = smoothstep(0.05, 0.0, abs(kN(p * 1.3 + 2.0) - 0.5)); fH = s * 0.16 + q * 0.06 + grit * 0.004 * near - cr * 0.01; diffuseColor.rgb *= (0.6 + 0.6 * s + 0.24 * (q - 0.5)) * (1.0 - 0.12 * cr); fR = 0.95; }
  else if (k < 5.5) { fM = 0.72; fR = 0.5 + 0.3 * mid; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.085, 0.035), 0.55 * smoothstep(0.45, 0.8, fine * 0.5 + mid * 0.6)); fH = fine * 0.002 * near; }
  else if (k < 6.5) { fM = 1.0; fR = 0.26 + 0.16 * mid; }
  else if (k < 7.5) { float g = kN(vec3(vFuv.x * 34.0, vFuv.y * 1.7, 2.0)); diffuseColor.rgb *= 0.68 + 0.42 * mix(0.5, g, near) + 0.16 * mid; fH = g * 0.004 * near; fR = 0.7; }
  else if (k < 9.5) { float w = sin(vFuv.x * 190.0) * sin(vFuv.y * 190.0) * (1.0 - smoothstep(3.0, 9.0, d)); diffuseColor.rgb *= 0.95 + 0.05 * w; fR = 0.82; }
  else { fR = 0.06; float r = kN(vec3(p.xz * 2.6, uT * 0.5)), r2 = kN(vec3(p.xz * 7.0 + 4.0, uT * 0.8)); fH = (r * 0.03 + r2 * 0.008); }
  if (k < 4.5) {                                       // weather: streaks under ledges, dust and damp at the foot, lichen
    float out1 = smoothstep(0.5, 0.95, vFk.y), up = abs(n.y), streak = kN(vec3(p.x * 2.3 + p.z * 2.3, p.y * 0.16, 3.0)), l = smoothstep(0.64, 0.82, kN(p * 0.9 + 31.0));
    diffuseColor.rgb *= 0.82 + 0.34 * big; diffuseColor.rgb *= 1.0 - out1 * (1.0 - up) * 0.34 * smoothstep(0.52, 0.86, streak); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.14), 0.16 * l * near);
    float damp = (1.0 - out1) * smoothstep(0.55, 0.8, big * 0.6 + mid * 0.45); diffuseColor.rgb *= 1.0 - 0.3 * damp; fR *= 1.0 - 0.42 * damp;
  }
  float wet = clamp(uRainK, 0.0, 1.0) * smoothstep(0.5, 0.9, vFk.y); diffuseColor.rgb *= 1.0 - 0.26 * wet; fR *= 1.0 - 0.5 * wet * smoothstep(0.3, 0.9, n.y);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = fR;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = fM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 fN0 = normal; normal = kBump(normal, -vViewPosition, fH, 1.0 - smoothstep(40.0, 110.0, length(vViewPosition)));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float gl = dot(vGlow, vGlow); if (gl > 1e-7) {
    vec3 gd = normalize((viewMatrix * vec4(vGdir + vec3(1e-5), 0.0)).xyz), V = normalize(vViewPosition); float lam = clamp(dot(normal, gd), 0.0, 1.0) / max(dot(fN0, gd), 0.22), sp = pow(clamp(dot(normal, normalize(gd + V)), 0.0, 1.0), mix(70.0, 10.0, fR)) * (1.0 - fR);
    float fl = 1.0 + 0.045 * sin(uT * 8.7 + vKP.x * 1.9) + 0.035 * sin(uT * 13.1 + vKP.z * 1.3); vec3 g = vGlow * fl * mix(1.0, uNight, smoothstep(0.4, 0.8, vFk.y));
    totalEmissiveRadiance += g * (diffuseColor.rgb * mix(1.0, min(lam, 1.8), vFk.x > 3.5 && vFk.x < 4.5 ? 0.6 : 0.85) * (1.0 - 0.6 * fM) + sp * mix(vec3(0.5), diffuseColor.rgb * 3.0, fM));
  }
}`)
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float sk = vFk.y * mix(1.0, 0.72, step(vFk.y, 0.98)); reflectedLight.indirectDiffuse *= sk; reflectedLight.indirectSpecular *= mix(sk, 1.0, 0.1 * step(9.5, vFk.x)); }');
  });
}

/** Collects masonry in the fort's own frame (u east, v north, z up) and bakes the lamps of the current room into it. */
export class Masonry {
  constructor(ox, oy) { this.ox = ox; this.oy = oy; this.pos = []; this.nor = []; this.col = []; this.uv = []; this.fk = []; this.gl = []; this.gd = []; this.idx = []; this.n = 0; this.sky = 1; this.lamps = []; this.amb = [0, 0, 0]; this.cell = 0; this.dark = null; }
  /** Everything built inside `fn` is lit by `lamps` [{ p, c, i, r }] and sees `sky` (0..1) of the sky. */
  room({ lamps = [], sky = 1, amb = [0, 0, 0], cell = 0.9, dark = null }, fn) { const s = [this.lamps, this.sky, this.amb, this.cell, this.dark]; this.lamps = lamps; this.sky = sky; this.amb = amb; this.cell = lamps.length ? cell : 0; this.dark = dark; try { return fn(); } finally { [this.lamps, this.sky, this.amb, this.cell, this.dark] = s; } }
  vert(x, y, z, nx, ny, nz, c, kind, u, v, sky) {
    this.pos.push(this.ox + x, z, -(this.oy + y)); this.nor.push(nx, nz, -ny); const k = this.dark ? this.dark(x, y, z, nx, ny, nz) : 1; this.col.push(c[0] * k, c[1] * k, c[2] * k); this.uv.push(u, v); this.fk.push(kind, sky);
    let r = this.amb[0], g = this.amb[1], b = this.amb[2], dx = 0, dy = 0, dz = 1e-3;
    for (const L of this.lamps) { const ax = L.p[0] - x, ay = L.p[1] - y, az = L.p[2] - z, d2 = ax * ax + ay * ay + az * az, d = Math.sqrt(d2) + 1e-4; if (d > L.r) continue; const nl = (ax * nx + ay * ny + az * nz) / d, w = clamp(nl * 0.86 + 0.14, 0, 1), f = (L.i * w * (1 - (d / L.r) ** 2) ** 2) / (0.35 + d2); r += L.c[0] * f; g += L.c[1] * f; b += L.c[2] * f; const q = f / d; dx += ax * q; dy += ay * q; dz += az * q; }
    this.gl.push(r, g, b); const l = Math.hypot(dx, dy, dz) || 1; this.gd.push(dx / l, dz / l, -dy / l); return this.n++;
  }
  /** Quad a b c d, counter-clockwise from its visible side. uv in metres: [ua, va, ub, vb, uc, vc, ud, vd] or null for planar. */
  quad(a, b, c, d, col, { kind = FORT.ashlar, top = col, uv = null, nor = null, sky = this.sky, skyTop = sky, cell = this.cell } = {}) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    const P = (p) => (Math.abs(nz) > 0.72 ? [p[0], p[1]] : [Math.abs(nx) > Math.abs(ny) ? p[1] : p[0], p[2] / Math.max(0.6, Math.sqrt(1 - nz * nz))]), U = uv || [...P(a), ...P(b), ...P(c), ...P(d)];
    const e1 = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])), e2 = Math.max(Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])), N = cell ? clamp(Math.ceil(e1 / cell), 1, 64) : 1, M = cell ? clamp(Math.ceil(e2 / cell), 1, 64) : 1, base = this.n;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const s = i / N, t = j / M, w0 = (1 - s) * (1 - t), w1 = s * (1 - t), w2 = s * t, w3 = (1 - s) * t, L = (k) => a[k] * w0 + b[k] * w1 + c[k] * w2 + d[k] * w3; let n = [nx, ny, nz];
      if (nor) { n = [0, 1, 2].map((k) => nor[0][k] * w0 + nor[1][k] * w1 + nor[2][k] * w2 + nor[3][k] * w3); const q = Math.hypot(...n) || 1; n = n.map((v) => v / q); }
      this.vert(L(0), L(1), L(2), n[0], n[1], n[2], t === 0 ? col : t === 1 ? top : [0, 1, 2].map((k) => col[k] + (top[k] - col[k]) * t), kind, U[0] * w0 + U[2] * w1 + U[4] * w2 + U[6] * w3, U[1] * w0 + U[3] * w1 + U[5] * w2 + U[7] * w3, sky + (skyTop - sky) * t);
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const p = base + j * (N + 1) + i, q = p + N + 1; this.idx.push(p, p + 1, q + 1, p, q + 1, q); }
  }
  tri(a, b, c, col, o = {}) { this.quad(a, b, c, c, col, { ...o, cell: 0 }); }
  /** Axis-aligned box; `faces` picks from n e s w t b. */
  box(x0, y0, z0, x1, y1, z1, col, { faces = 'neswt', top = col, foot = null, ...o } = {}) {
    const f = foot || col;
    if (faces.includes('s')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], f, { ...o, top: col }); if (faces.includes('e')) this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], f, { ...o, top: col });
    if (faces.includes('n')) this.quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], f, { ...o, top: col }); if (faces.includes('w')) this.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], f, { ...o, top: col });
    if (faces.includes('t')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], top, o); if (faces.includes('b')) this.quad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], col, o);
  }
  obox(cx, cy, hx, hy, yaw, z0, z1, col, { faces = 'neswt', top = col, ...o } = {}) { const c = Math.cos(yaw), s = Math.sin(yaw), p = (a, b, z) => [cx + a * c - b * s, cy + a * s + b * c, z], q = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]], nm = 'senw'; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; if (faces.includes(nm[i])) this.quad(p(...a, z0), p(...b, z0), p(...b, z1), p(...a, z1), col, { ...o, uv: [0, z0, 2 * (i % 2 ? hy : hx), z0, 2 * (i % 2 ? hy : hx), z1, 0, z1] }); } if (faces.includes('t')) this.quad(p(...q[0], z1), p(...q[1], z1), p(...q[2], z1), p(...q[3], z1), top, o); if (faces.includes('b')) this.quad(p(...q[3], z0), p(...q[2], z0), p(...q[1], z0), p(...q[0], z0), col, o); }
  /** Vertical extrusion of a counter-clockwise outline, `taper` scaling its top about the centroid. */
  prism(pts, z0, z1, col, { taper = 1, topCol = col, cap = true, foot = null, smooth = false, ...o } = {}) {
    const n = pts.length, cx = pts.reduce((a, p) => a + p[0], 0) / n, cy = pts.reduce((a, p) => a + p[1], 0) / n, T = pts.map(([x, y]) => [cx + (x - cx) * taper, cy + (y - cy) * taper]); let run = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], A = T[i], B = T[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nr = smooth ? [a, b, b, a].map((p) => { const q = Math.hypot(p[0] - cx, p[1] - cy) || 1; return [(p[0] - cx) / q, (p[1] - cy) / q, 0]; }) : null; this.quad([...a, z0], [...b, z0], [...B, z1], [...A, z1], foot || col, { ...o, top: col, nor: nr, uv: [run, z0, run + l, z0, run + l, z1, run, z1] }); run += l; }
    if (cap) for (let i = 1; i < n - 1; i++) this.tri([...T[0], z1], [...T[i], z1], [...T[i + 1], z1], topCol, o);
  }
  /** Stacked rings [[radius, z], ...] round (cx, cy); `sides` corners. */
  lathe(cx, cy, prof, sides, col, { phase = 0, smooth = sides > 10, ...o } = {}) {
    const C = (i) => (typeof col === 'function' ? col(i) : col); for (let i = 0; i < prof.length - 1; i++) { const [r0, z0] = prof[i], [r1, z1] = prof[i + 1], sl = Math.hypot(r1 - r0, z1 - z0) || 1; let v0 = z0, v1 = Math.abs(z1 - z0) > 0.02 ? z1 : z0 + sl; if (z1 < z0) { v0 = -z0; v1 = -z1; } for (let k = 0; k < sides; k++) { const a = phase + (k / sides) * TAU, b = phase + ((k + 1) / sides) * TAU, p = (r, t, z) => [cx + Math.cos(t) * r, cy + Math.sin(t) * r, z], nr = smooth ? [a, b, b, a].map((t) => [(Math.cos(t) * (z1 - z0)) / sl, (Math.sin(t) * (z1 - z0)) / sl, (r0 - r1) / sl]) : null, R = Math.max(r0, r1) * (TAU / sides); this.quad(p(r0, a, z0), p(r0, b, z0), p(r1, b, z1), p(r1, a, z1), C(i), { ...o, nor: nr, uv: [k * R, v0, (k + 1) * R, v0, (k + 1) * R, v1, k * R, v1] }); } }
  }
  tube(pts, r, col, { sides = 6, kind = FORT.iron, ...o } = {}) {
    let up = [0, 0, 1]; const n = pts.length, rings = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; t = t.map((v) => v / l); if (Math.abs(t[2]) > 0.95) up = [1, 0, 0]; else up = [0, 0, 1]; let s = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; const q = Math.hypot(...s) || 1; s = s.map((v) => v / q); const w = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]; return Array.from({ length: sides }, (_, k) => { const g = (k / sides) * TAU, e = s.map((v, j) => v * Math.cos(g) + w[j] * Math.sin(g)); return { p: p.map((v, j) => v + e[j] * r), n: e }; }); });
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const k1 = (k + 1) % sides, A = rings[i][k], B = rings[i][k1], C = rings[i + 1][k1], D = rings[i + 1][k]; const f1 = (B.p[0] - A.p[0]) * 0; void f1; this.quad(A.p, D.p, C.p, B.p, col, { ...o, kind, nor: [A.n, D.n, C.n, B.n], cell: 0 }); }
  }
  /** The inside of a barrel vault running along u ('u') or v ('v') from s0 to s1, spanning t0..t1, springing at zs. */
  vault(axis, s0, s1, t0, t1, zs, rise, col, { seg = 14, pointed = 0, hole = null, ...o } = {}) {
    const mid = (t0 + t1) / 2, h = (t1 - t0) / 2, P = []; let arc = 0; for (let i = 0; i <= seg; i++) { const a = Math.PI * (i / seg), t = mid - Math.cos(a) * h, z = zs + Math.sin(a) ** (1 - pointed * 0.2) * rise, nt = Math.cos(a) * rise, nz = -Math.sin(a) * h, l = Math.hypot(nt, nz) || 1; if (i) arc += Math.hypot(t - P[i - 1].t, z - P[i - 1].z); P.push({ t, z, n: [nt / l, nz / l], arc }); }
    const v3 = (s, p) => (axis === 'u' ? [s, p.t, p.z] : [p.t, s, p.z]), n3 = (p) => (axis === 'u' ? [0, p.n[0], p.n[1]] : [p.n[0], 0, p.n[1]]); let cuts = [s0, s1]; if (hole) cuts = [s0, hole.s0, hole.s1, s1];
    for (let q = 0; q < cuts.length - 1; q++) for (let i = 0; i < seg; i++) { const a = P[i], b = P[i + 1]; if (hole && q === 1 && a.t > hole.t0 - 0.02 && b.t < hole.t1 + 0.02) continue; const A = v3(cuts[q], a), B = v3(cuts[q + 1], a), C = v3(cuts[q + 1], b), D = v3(cuts[q], b), uv = [cuts[q], a.arc, cuts[q + 1], a.arc, cuts[q + 1], b.arc, cuts[q], b.arc]; if (axis === 'u') this.quad(D, C, B, A, col, { ...o, nor: [n3(b), n3(b), n3(a), n3(a)], uv: [uv[6], uv[7], uv[4], uv[5], uv[2], uv[3], uv[0], uv[1]] }); else this.quad(A, B, C, D, col, { ...o, nor: [n3(a), n3(a), n3(b), n3(b)], uv }); }
    return P;
  }
  /** The half-round end wall above the springing line of a vault, facing along `dir` (+1 / -1 on the vault's axis); `open` leaves out an arch below. */
  tympanum(axis, s, dir, t0, t1, zs, rise, col, { seg = 14, ...o } = {}) { const mid = (t0 + t1) / 2, h = (t1 - t0) / 2; for (let i = 0; i < seg; i++) { const p = (k) => { const a = Math.PI * (k / seg); return [mid - Math.cos(a) * h, zs + Math.sin(a) * rise]; }, a = p(i), b = p(i + 1), v3 = (t, z) => (axis === 'u' ? [s, t, z] : [t, s, z]), q = [v3(a[0], zs), v3(b[0], zs), v3(b[0], b[1]), v3(a[0], a[1])], flip = axis === 'u' ? dir < 0 : dir > 0; this.quad(...(flip ? [q[1], q[0], q[3], q[2]] : q), col, o); } }
  /**
   * A wall with arched openings. It runs from (ax, ay) to (bx, by); its face looks to the right of that direction.
   * openings: [{ s, w, zs, zt }] centre along the wall, width, springing and crown. `depth` turns the reveal inwards.
   */
  archWall(ax, ay, bx, by, z0, z1, col, openings, { depth = 0.6, seg = 10, reveal = col, back = false, sill = null, trim = null, ...o } = {}) {
    const L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L, nx = dy, ny = -dx, P = (s, z, e = 0) => [ax + dx * s - nx * e, ay + dy * s - ny * e, z], face = (s0, za, s1, zb, e, flip) => { const q = [P(s0, za, e), P(s1, za, e), P(s1, zb, e), P(s0, zb, e)], uv = [s0, za, s1, za, s1, zb, s0, zb]; if (flip) this.quad(q[1], q[0], q[3], q[2], col, { ...o, uv: [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]] }); else this.quad(...q, col, { ...o, uv }); };
    const ops = [...openings].sort((a, b) => a.s - b.s), sides = back ? [[0, false], [depth, true]] : [[0, false]];
    for (const [e, flip] of sides) {
      let s = 0; for (const w of ops) { const a = w.s - w.w / 2, b = w.s + w.w / 2; if (a - s > 1e-3) face(s, z0, a, z1, e, flip); const zb = w.z0 ?? z0; if (zb - z0 > 1e-3) face(a, z0, b, zb, e, flip);
        for (let i = 0; i < seg; i++) { const g = (k) => { const t = Math.PI * (k / seg); return [w.s - (Math.cos(t) * w.w) / 2, w.zs + Math.sin(t) ** 0.86 * (w.zt - w.zs)]; }, p = g(i), q = g(i + 1), Q = [P(p[0], p[1], e), P(q[0], q[1], e), P(q[0], z1, e), P(p[0], z1, e)], uv = [p[0], p[1], q[0], q[1], q[0], z1, p[0], z1]; if (flip) this.quad(Q[1], Q[0], Q[3], Q[2], col, { ...o, uv: [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]] }); else this.quad(...Q, col, { ...o, uv }); }
        s = b; }
      if (L - s > 1e-3) face(s, z0, L, z1, e, flip);
    }
    for (const w of ops) { const a = w.s - w.w / 2, b = w.s + w.w / 2, zb = w.z0 ?? z0; this.quad(P(a, zb, 0), P(a, zb, depth), P(a, w.zs, depth), P(a, w.zs, 0), reveal, o); this.quad(P(b, zb, depth), P(b, zb, 0), P(b, w.zs, 0), P(b, w.zs, depth), reveal, o); if (w.z0 !== undefined && zb > z0) this.quad(P(a, zb, 0), P(b, zb, 0), P(b, zb, depth), P(a, zb, depth), sill || reveal, o);
      for (let i = 0; i < seg; i++) { const g = (k) => { const t = Math.PI * (k / seg); return [w.s - (Math.cos(t) * w.w) / 2, w.zs + Math.sin(t) ** 0.86 * (w.zt - w.zs)]; }, p = g(i), q = g(i + 1); this.quad(P(p[0], p[1], 0), P(p[0], p[1], depth), P(q[0], q[1], depth), P(q[0], q[1], 0), reveal, o);
        if (trim) { const r = trim.w || 0.22, m = [w.s, w.zs], out = ([x, z]) => { const vx = x - m[0], vz = z - m[1], l = Math.hypot(vx, vz) || 1; return [x + (vx / l) * r, z + (vz / l) * r]; }, P2 = out(p), Q2 = out(q), e = -(trim.d || 0.07); this.quad(P(p[0], p[1], e), P(q[0], q[1], e), P(Q2[0], Q2[1], e), P(P2[0], P2[1], e), trim.col, { ...o, kind: FORT.dressed }); this.quad(P(P2[0], P2[1], e), P(Q2[0], Q2[1], e), P(Q2[0], Q2[1], 0), P(P2[0], P2[1], 0), trim.col, { ...o, kind: FORT.dressed }); this.quad(P(q[0], q[1], e), P(p[0], p[1], e), P(p[0], p[1], 0), P(q[0], q[1], 0), trim.col, { ...o, kind: FORT.dressed }); } }
      if (trim) for (const sx of [-1, 1]) { const x0 = sx < 0 ? a - (trim.w || 0.22) : b, x1 = x0 + (trim.w || 0.22), e = -(trim.d || 0.07); this.quad(P(x0, zb, e), P(x1, zb, e), P(x1, w.zs, e), P(x0, w.zs, e), trim.col, { ...o, kind: FORT.dressed }); this.quad(P(x0, zb, 0), P(x0, zb, e), P(x0, w.zs, e), P(x0, w.zs, 0), trim.col, { ...o, kind: FORT.dressed }); this.quad(P(x1, zb, e), P(x1, zb, 0), P(x1, w.zs, 0), P(x1, w.zs, e), trim.col, { ...o, kind: FORT.dressed }); } }
  }
  build() {
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); A('position', this.pos, 3); A('normal', this.nor, 3); A('color', this.col, 3); A('aFuv', this.uv, 2); A('aFk', this.fk, 2);
    // lamplight as the square root of its value over 16, direction as signed bytes: four bytes each, so any later merge keeps them
    const n = this.n, gl = new Uint8Array(n * 4), gd = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { gl[i * 4 + k] = Math.round(255 * Math.sqrt(clamp(this.gl[i * 3 + k] / 16, 0, 1))); gd[i * 4 + k] = Math.round(clamp(this.gd[i * 3 + k], -1, 1) * 127); } g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 4, true)); g.setAttribute('aGdir', new THREE.BufferAttribute(gd, 4, true));
    g.setIndex(this.n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); this.tris = this.idx.length / 3; for (const k of ['pos', 'nor', 'col', 'uv', 'fk', 'gl', 'gd', 'idx']) this[k] = null; return g;
  }
}
