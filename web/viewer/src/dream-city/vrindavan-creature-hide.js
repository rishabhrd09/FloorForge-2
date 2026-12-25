// One material for every animal of Braj, so a herd or a flock stays one draw call. The kind number of a vertex says what
// it is made of:
//   0 short coat (patches, the lie of the hair, wet muzzle and bare skin by weight)   1 bare skin, the inside of an ear
//   2 horn, hoof, bill and scaled leg   3 eye   4 cloth and flowers   5 brass   6 feather of the peacock's train
//   8 plumage as a surface   9 long hair, lashes, the tail's switch   11 a bird's face   12 one contour or flight feather
// Coats answer light as hair does (two soft streaks across the strands, a little light through the edge); feathers carry
// barbs, and their blue is structural: teal where light and eye meet, violet at a glancing angle.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

const NOISE = `
float bh(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(mix(bh(i), bh(i+vec3(1,0,0)), f.x), mix(bh(i+vec3(0,1,0)), bh(i+vec3(1,1,0)), f.x), f.y), mix(mix(bh(i+vec3(0,0,1)), bh(i+vec3(1,0,1)), f.x), mix(bh(i+vec3(0,1,1)), bh(i+vec3(1,1,1)), f.x), f.y), f.z); }`;

/** Hair in a tile: r fine hairs along v, g locks of hair, b soft cloudy noise, a pebbled skin. Tiles both ways. */
export function furTile(n = 256) {
  const rnd = mulberry32(90417), F = [0, 1, 2, 3].map(() => new Float32Array(n * n)), at = (x, y) => (((x % n) + n) % n) + n * (((y % n) + n) % n);
  const stroke = (f, count, len, wide, amp, bend) => { for (let k = 0; k < count; k++) { let x = rnd() * n; const y0 = rnd() * n, L = len * (0.6 + 0.8 * rnd()), a = amp * (0.4 + rnd()) * (rnd() < 0.42 ? -1 : 1), sl = (rnd() - 0.5) * bend; for (let j = 0; j < L; j++) { x += sl * Math.sin(j * 0.05 + k); const q = Math.sin((Math.PI * j) / L), xi = Math.floor(x), fx = x - xi; for (let e = -wide; e <= wide; e++) f[at(xi + e, Math.floor(y0 + j))] += a * q * Math.max(0, 1 - Math.abs(e - fx + 0.5) / (wide + 0.6)); } } };
  stroke(F[0], n * 17, 46, 0, 1, 0.5); stroke(F[1], n * 2.4, 80, 3, 1, 0.8);
  for (let o = 0, s = 4, amp = 1; o < 4; o++, s *= 2, amp *= 0.55) { const g = Float32Array.from({ length: s * s }, rnd); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x / n) * s, v = (y / n) * s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), h = (c, d) => g[(c % s) + s * (d % s)]; F[2][x + n * y] += amp * ((h(i, j) * (1 - p) + h(i + 1, j) * p) * (1 - q) + (h(i, j + 1) * (1 - p) + h(i + 1, j + 1) * p) * q); } }
  const c = 18, P = Array.from({ length: c * c }, () => [rnd(), rnd()]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x / n) * c, v = (y / n) * c, i = Math.floor(u), j = Math.floor(v); let d1 = 9, d2 = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = P[((i + a + c) % c) + c * ((j + b + c) % c)], d = Math.hypot(i + a + q[0] - u, j + b + q[1] - v); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } F[3][x + n * y] = Math.min(1, (d2 - d1) * 2.2); }
  const out = new Uint8Array(n * n * 4);
  F.forEach((f, e) => { let m = 0, s = 0; for (const v of f) m += v; m /= f.length; for (const v of f) s += (v - m) ** 2; s = Math.sqrt(s / f.length) || 1; const k = e === 3 ? 0.3 : 0.21; for (let i = 0; i < f.length; i++) out[i * 4 + e] = Math.max(0, Math.min(255, Math.round((0.5 + ((f[i] - m) / s) * k) * 255))); });
  return out;
}

const PARS = `
varying vec4 vHide;
varying vec4 vPatch;
varying vec3 vRest;
varying vec4 vCol;
varying vec3 vAx;
varying vec3 vAy;
uniform sampler2D uFur;
float hKind = 0.0, hH = 0.0, hRough = 0.6, hMetal = 0.0, hSheen = 0.0, hSpec = 1.0, hWrap = 0.0, hHair = 0.0, hThin = 0.0, hIri = 0.0, hGreen = 0.0, hEye = 0.0, hBump = 0.0;
vec3 hT = vec3(0.0, 1.0, 0.0), hTint = vec3(1.0), hTilt = vec3(0.0);
${NOISE}
// structural colour by the angle between light and eye: c = 1 where they meet; g = 1 for the green-gold of the back
vec3 hIris(float c, float g) {
  vec3 blue = mix(vec3(0.075, 0.012, 0.27), mix(vec3(0.006, 0.042, 0.33), vec3(0.002, 0.17, 0.33), smoothstep(0.72, 1.0, c)), smoothstep(0.10, 0.5, c));
  vec3 gold = mix(vec3(0.32, 0.10, 0.02), mix(vec3(0.03, 0.26, 0.06), vec3(0.30, 0.30, 0.05), smoothstep(0.6, 0.98, c)), smoothstep(0.12, 0.5, c));
  return mix(blue, gold, g);
}
vec3 hView(vec3 d) { return d.x * vAx + d.y * vAy + d.z * cross(vAx, vAy); }`;

const COLOUR = `{
  hKind = floor(vHide.x + 0.5);
  float dist = length(vViewPosition), ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  vec3 col = vCol.rgb * vCol.rgb, pat = vPatch.rgb * vPatch.rgb; float ao = vCol.a;
  if (hKind < 0.5) {
    // ---- the coat. The lie of the hair: back and down over the trunk, down the legs, down the face to the muzzle
    vec3 fx = cross(vAx, vAy), nv = normalize(vNormal), n = vec3(dot(nv, vAx), dot(nv, vAy), dot(nv, fx)), w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
    float leg = smoothstep(0.66, 0.5, vRest.y), face = smoothstep(-0.98, -1.12, vRest.z) * (1.0 - leg), th = mix(mix(0.38, 1.4, leg), -1.05, face), c = cos(th), s = sin(th);
    vec2 sd = vec2(vRest.y * c + vRest.z * s * sign(0.5 - face), vRest.z * c - vRest.y * s);
    vec4 fa = texture2D(uFur, vec2(vRest.y * cos(0.38) + vRest.z * sin(0.38), vRest.z * cos(0.38) - vRest.y * sin(0.38)) * 8.0);
    vec4 fb = texture2D(uFur, vec2(face > leg ? vRest.y * 0.5 + vRest.z * 0.866 : vRest.z, face > leg ? vRest.z * 0.5 - vRest.y * 0.866 : vRest.y) * 8.0);
    vec4 F = mix(fa, fb, max(leg, face)) * w.x + texture2D(uFur, vRest.xz * 8.0) * w.y + texture2D(uFur, vRest.xy * 8.0) * w.z;
    hT = normalize(hView(vec3(0.0, -s, c)));
    float near = 1.0 - smoothstep(3.0, 12.0, dist), wet = smoothstep(0.35, 0.6, vPatch.a), bare = smoothstep(0.1, 0.3, vPatch.a) * (1.0 - wet);
    // patches: clouds of colour whose edges run out hair by hair, with flecks beyond them; the chital's rows of spots
    vec3 q = vRest + vHide.y * 7.3; q += 0.10 * (vec3(bn(q * 5.0), bn(q * 5.0 + 9.0), bn(q * 5.0 + 17.0)) - 0.5);
    float n0 = bn(q * vec3(3.2, 2.8, 2.4)) * 0.7 + bn(q * 7.0) * 0.3, tooth = (F.r - 0.5) * 0.10 + (F.g - 0.5) * 0.16;
    float at = 1.0 - vHide.z, patchy = smoothstep(at - 0.035, at + 0.035, n0 + tooth * (0.35 + 0.65 * vHide.w));
    if (vHide.w > 0.5 && vHide.w < 1.5) { float fl = bn(q * 38.0) * 0.62 + bn(q * 90.0) * 0.38; patchy = mix(patchy, 1.0 - patchy, smoothstep(0.725, 0.765, fl + (F.g - 0.5) * 0.20 + (F.r - 0.5) * 0.06 + 0.10 * (0.5 - abs(n0 - at) * 3.0)) * 0.9); }
    if (vHide.w > 1.5) { vec3 g = vRest * vec3(15.0, 15.0, 11.5); g.z += floor(g.y) * 0.5; vec3 k = fract(g) - 0.5; k.yz += (vec2(bh(floor(g.xyz)), bh(floor(g.yzx))) - 0.5) * 0.3; patchy = smoothstep(0.25, 0.17, length(k.yz) + tooth) * smoothstep(0.5, 0.62, vRest.y) * smoothstep(1.24, 1.16, vRest.y) * smoothstep(-0.62, -0.5, vRest.z); }
    col = mix(col, pat, patchy * (1.0 - max(wet, bare)));
    // tips catch the light, roots lie in shade; locks part over the bend of the body
    float tuft = (F.r - 0.5) * near + (F.g - 0.5) * 0.7;
    col *= (0.98 + tuft * 0.42 + (F.b - 0.5) * 0.16) * mix(vec3(1.0), vec3(1.05, 0.98, 0.9), (F.g - 0.5) * 0.8);
    // dust of the lanes on the lower legs
    col = mix(col, vec3(0.30, 0.22, 0.145), 0.34 * smoothstep(0.42, 0.06, vRest.y) * (0.5 + F.b * 0.6) * (1.0 - vHide.z * 0.0));
    hH = tuft * 0.0011; hRough = 0.72 - F.r * 0.1; hSpec = 0.32; hSheen = 0.8; hWrap = 0.26; hHair = 1.0; hTint = sqrt(max(col, vec3(0.0)));
    // (the outline is hair, not a cut edge)
    float ed = smoothstep(0.34, 0.02, ndv) * near; if (ed > 0.02 && F.r * 0.7 + F.g * 0.5 < ed * 0.72 * (1.0 - wet)) discard;
    if (bare > 0.0) { col = mix(col, vCol.rgb * vCol.rgb * (0.86 + 0.3 * F.a), bare); hHair *= 1.0 - bare; hRough = mix(hRough, 0.5, bare); hSheen *= 1.0 - bare; }
    if (wet > 0.0) {
      // the muzzle: pebbled, wet, black or rose
      vec4 M = texture2D(uFur, vRest.xy * 15.0 + 0.3) * (w.z + w.y * 0.5) + texture2D(uFur, vRest.zy * 15.0) * (w.x + w.y * 0.5);
      col = mix(col, vCol.rgb * vCol.rgb * (0.7 + 0.55 * M.a), wet); hH = mix(hH, (M.a - 0.5) * 0.0007 * (1.0 - smoothstep(0.35, 1.3, dist)), wet); hRough = mix(hRough, 0.30 - 0.06 * M.a, wet); hSpec = mix(hSpec, 1.2, wet); hHair *= 1.0 - wet; hSheen *= 1.0 - wet;
    }
  } else if (hKind < 1.5) { vec4 F = texture2D(uFur, vRest.yz * 9.0); col *= 0.88 + 0.26 * F.b; col *= 0.8 + 0.4 * F.g; hH = (F.g - 0.5) * 0.0006; hRough = 0.62; hSpec = 0.4; hWrap = 0.35; hThin = 0.8; hTint = vec3(0.85, 0.24, 0.14); }
  else if (hKind < 2.5) { float g = bn(vec3(vRest.x * 26.0, vRest.y * 150.0, vRest.z * 60.0)), r = 0.5 + 0.5 * sin((vRest.y * 0.8 + vRest.z * 0.6 + g * 0.012) * 420.0); if (vHide.w > 0.5) { r = smoothstep(0.1, 0.35, abs(fract(vRest.y * 190.0 + 0.5 * step(0.0, vRest.z - vHide.z)) - 0.5) * 2.0); g = 0.6; } if (vHide.w < -0.5) { r = 0.5; g = 0.55 + 0.2 * bn(vRest * 120.0); } col *= 0.72 + 0.26 * g + 0.2 * r; hH = r * 0.0004; hRough = 0.58 - 0.1 * r; hSpec = 0.6; }
  else if (hKind < 3.5) {
    // ---- the eye: a deep iris, a broad level pupil in cattle, round in birds; wet
    vec3 d = normalize(vRest); float bird = step(0.5, vHide.y), a = acos(clamp(d.x, -1.0, 1.0)), ir = mix(1.02, 0.98, bird), an = atan(d.y, d.z);
    vec2 pq = mix(vec2(d.y / 0.27, d.z / 0.50), vec2(d.y, d.z) / 0.42, bird); float pu = smoothstep(1.12, 0.9, length(pq)), fib = bn(vec3(an * 9.0, a * 5.0, 1.0));
    vec3 iris = col * (0.45 + 1.0 * fib) * (0.55 + 0.9 * smoothstep(0.1, 0.9, a)) * smoothstep(ir + 0.03, ir - 0.2, a);
    vec3 white = mix(vec3(0.42, 0.33, 0.27), vec3(0.62, 0.55, 0.48), smoothstep(1.1, 1.5, a));
    col = mix(mix(iris, vec3(0.004, 0.004, 0.007), pu), white, smoothstep(ir - 0.03, ir + 0.07, a)); ao = mix(1.0, ao, 0.5);
    col *= 0.35 + 0.65 * smoothstep(0.62, -0.1, d.y); hRough = 0.045; hSpec = 1.6; hEye = 1.0;
  } else if (hKind < 4.5) { col *= 0.86 + 0.28 * bn(vRest * 160.0); hRough = 0.8; hSheen = 0.3; hWrap = 0.25; }
  else if (hKind < 5.5) { hRough = 0.3 + 0.12 * bn(vRest * 90.0); hMetal = 1.0; }
  else if (hKind < 6.5) {
    // ---- a train feather: vRest = (across the vane, along it from the eye's centre, half width), metres
    float x = vRest.x, y = vRest.y, hw = vRest.z, ax = abs(x), fork = step(0.5, vHide.w), sd = vHide.z, front = step(0.5, vHide.y);
    vec2 eq = vec2(x / 0.0335, (y + 0.003) / 0.0385); float ex_ = x / 0.006; eq.y += 0.10 * exp(-(ex_ * ex_)) * step(0.0, y); float e = length(eq) + fork * 9.0;
    float root = smoothstep(-0.1, -0.9, y), b = (y - ax * (1.15 + 0.5 * root)) * 150.0 + 1.3 * bn(vec3(x * 40.0, y * 26.0, sd)), aa = fwidth(b), id = floor(b), r1 = bh(vec3(id, sd, step(0.0, x))), strand = 1.0 - abs(fract(b) - 0.5) * 2.0;
    float far = smoothstep(0.35, 1.2, aa), reach = hw * mix(0.70 + 0.30 * r1, 0.78, far) * (1.0 - 0.35 * root), loose = smoothstep(1.32, 1.75, e) * smoothstep(0.06, 0.55, ax / max(hw, 1e-3));
    // the tip: rounded round its eye with a fringe of short barbs; or a swallow's fork, the long feathers of the rim
    float tip = fork > 0.5 ? y - ax * 1.5 - 0.004 : length(vec2(x / 0.056, y / 0.062)) - 0.86 - 0.16 * r1; if ((fork > 0.5 || y > 0.0) && tip > 0.0) discard;
    if (ax > reach && ax > 0.0022) discard;
    if (strand < loose * (0.62 + 0.5 * r1) * (1.0 - far)) discard;
    float c = ndv; vec3 bronze = vec3(0.235, 0.145, 0.032), green = mix(vec3(0.20, 0.17, 0.02), vec3(0.026, 0.19, 0.06), smoothstep(0.25, 0.95, c));
    vec3 f = mix(green, bronze, clamp(0.2 + 0.32 * sin(ax * 150.0 + y * 34.0 + r1) + 0.28 * smoothstep(-0.05, -0.5, y), 0.0, 1.0));
    f = mix(f, vec3(0.05, 0.26, 0.20) , 0.5 * smoothstep(-0.75, -1.1, y));
    float eye = 1.0 - fork;
    if (e < 1.42) f = mix(vec3(0.34, 0.30, 0.055), green, smoothstep(1.26, 1.42, e));
    if (e < 1.26) f = mix(vec3(0.10, 0.24, 0.05), vec3(0.34, 0.30, 0.055), smoothstep(1.14, 1.24, e));
    if (e < 1.12) f = mix(vec3(0.46, 0.20, 0.045), vec3(0.10, 0.24, 0.05), smoothstep(1.02, 1.12, e));
    if (e < 0.76) f = mix(mix(vec3(0.0, 0.19, 0.42), vec3(0.0, 0.44, 0.44), smoothstep(0.3, 0.9, c)), vec3(0.46, 0.20, 0.045), smoothstep(0.68, 0.76, e));
    if (e < 0.47) f = mix(mix(vec3(0.07, 0.01, 0.20), vec3(0.012, 0.012, 0.15), c), vec3(0.0, 0.22, 0.42), smoothstep(0.40, 0.47, e));
    float shaft = smoothstep(0.0024, 0.0010, ax) * smoothstep(0.0, -0.03, y);
    f *= mix(0.62 + 0.62 * strand, 1.0, far); f = mix(f, vec3(0.40, 0.34, 0.20), shaft * 0.85);
    vec3 back = mix(vec3(0.30, 0.25, 0.19), vec3(0.15, 0.12, 0.09), smoothstep(0.003, 0.03, ax)) * (0.8 + 0.4 * strand);
    col = mix(back, f, front); hH = strand * 0.0004 * (1.0 - far); hIri = front * 0.55 * (1.0 - shaft); hGreen = e < 0.76 ? 0.25 : 1.0; hMetal = front * mix(0.30, 0.55, step(e, 1.2)) * (1.0 - shaft); hRough = 0.42; hSpec = 0.7; hWrap = 0.25; hThin = 0.5; hTint = mix(vec3(0.10, 0.12, 0.03), f, 0.6); hTilt = vec3(0.0); ao = mix(1.0, ao, 0.6);
  } else if (hKind < 8.5) {
    // ---- plumage as a surface: small overlapping scallops; iridescent by weight (vPatch.a), barred by vHide.z
    vec2 g = vec2(vRest.x + vRest.z * 0.7, vRest.y + vRest.z * 0.55) * vec2(70.0, 84.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 k = fract(g) - vec2(0.5, 0.15); float fine = 1.0 - smoothstep(2.0, 8.0, dist);
    float sc = smoothstep(0.66, 0.34, length(k)) * fine + 0.5 * (1.0 - fine), bar = smoothstep(-0.15, 0.3, sin(vRest.z * 190.0 + bn(vRest * 60.0) * 5.0)); vec4 F = texture2D(uFur, vRest.zy * 12.0);
    col = mix(col * (0.91 + 0.13 * sc + (F.g - 0.5) * 0.16), pat, vHide.z * bar);
    float ir = vPatch.a; hGreen = smoothstep(0.55, 0.85, ir); ir = smoothstep(0.0, 0.35, ir); col = mix(col, hIris(ndv, hGreen) * (0.45 + 0.65 * sc), ir); hIri = ir * 0.8; hMetal = 0.45 * ir; hRough = mix(0.72, 0.44, ir); hH = sc * 0.0003 * fine; hSheen = 0.35 * (1.0 - ir); hWrap = 0.25; hSpec = 0.5;
  } else if (hKind < 9.5) { hT = normalize(hView(normalize(vRest + vec3(0.0, 1e-4, 0.0)))); hHair = 0.6; hRough = 0.6; hSpec = 0.3; hWrap = 0.35; hTint = sqrt(max(col, vec3(0.0))) + 0.08; }
  else if (hKind < 11.5) {
    // ---- a bird's face: vRest = the point from the eye's centre (out, up, back), metres. vHide.y: 0 peacock, 1 crane, 2 plain
    float y = vRest.y, z = vRest.z, ed = (texture2D(uFur, vRest.zy * 26.0).r - 0.5) * 0.0022; vec4 F = texture2D(uFur, vRest.zy * 30.0);
    if (vHide.y < 0.5) {
      float over = smoothstep(0.0032, 0.0016, abs(y - 0.0098 + 26.0 * (z - 0.002) * (z - 0.002)) + ed) * smoothstep(-0.031, -0.026, z) * smoothstep(0.018, 0.012, z);
      float under = smoothstep(1.06, 0.94, length(vec2((z - 0.0035) / 0.0155, (y + 0.0098 + 7.0 * (z - 0.003) * (z - 0.003)) / 0.0062)) + ed * 90.0);
      float lore = smoothstep(0.0030, 0.0016, abs(y - 0.0008 - z * 0.05) + ed) * smoothstep(0.013, 0.008, z);
      vec3 blue = hIris(ndv, 0.0) * (0.42 + 0.5 * F.g); float wh = max(over, under) * (1.0 - lore * step(under, 0.5));
      col = mix(mix(blue, vec3(0.006, 0.008, 0.02), lore), vec3(0.74, 0.72, 0.66) * (0.84 + 0.2 * F.a), wh); hIri = 0.8 * (1.0 - wh) * (1.0 - lore); hMetal = 0.4 * (1.0 - wh) * (1.0 - lore); hRough = mix(0.46, 0.62, wh); hH = mix(F.g * 0.0005, F.a * 0.0003, wh);
    } else { col *= 0.84 + 0.3 * F.g; hRough = 0.7; hH = (vHide.y < 1.5 ? F.a : F.g) * 0.0004; hSheen = 0.3; }
    hWrap = 0.2; hSpec = 0.6;
  } else {
    // ---- one feather: vRest = (across -1..1, along 0..1, half width m); vHide = (kind, style, tint, length dm)
    float u = vRest.x, v = vRest.y, hw = vRest.z, L = max(vHide.w * 0.1, 0.002), st = floor(vHide.y + 0.5), au = abs(u);
    float round_ = st > 3.5 ? 0.74 : st > 0.5 && st < 1.5 ? 0.36 : 0.5, ow = sqrt(max(0.0, 1.0 - pow(max(v - round_, 0.0) / (1.0 - round_), 2.0))) * (0.7 + 0.3 * smoothstep(0.0, 0.2, v));
    float dens = 0.42 / clamp(hw, 0.004, 0.03) * 24.0, b = (v * L - au * hw * (st > 3.5 ? 1.7 : 0.8)) * dens, aa = fwidth(b), far = smoothstep(0.35, 1.1, aa), id = floor(b), rr = bh(vec3(id, step(0.0, u) + 3.0, floor(hw * 9000.0) + L * 700.0)), strand = 1.0 - abs(fract(b) - 0.5) * 2.0;
    float edge = ow - au - 0.16 * rr * (1.0 - far) * step(0.12, v) + (v > 0.985 ? -1.0 : 0.0); if (edge < 0.0) discard;
    float shaft = smoothstep(1.0, 0.4, au * hw / 0.00055) * (1.0 - far) * smoothstep(1.0, 0.8, v), rim = smoothstep(0.30, 0.02, min(edge, (1.0 - v) * 1.6)), gl = mix(0.8 + 0.36 * strand, 1.0, far);
    if (st < 0.5) { col *= gl * (0.90 + 0.12 * v); col = mix(col, col * mix(0.45, 1.5, step(0.0, vHide.z)), abs(vHide.z) * rim); hRough = 0.72; hSheen = 0.35; }
    else if (st < 1.5) { hGreen = vHide.z; float wisp = bh(vec3(floor(u * 5.0 + 0.4 * sin(v * 7.0)), hw * 8000.0, L * 300.0)); col = hIris(clamp(ndv + (strand - 0.5) * 0.14 + (wisp - 0.5) * 0.10, 0.0, 1.0), hGreen) * gl * (0.80 + 0.26 * v) * (0.86 + 0.28 * wisp) * (1.0 - 0.12 * rim) * vCol.rgb * vCol.rgb; hIri = 0.85 * vCol.b; hMetal = 0.42; hRough = 0.44; }
    else if (st < 2.5) { hGreen = 1.0; col = hIris(ndv, 1.0) * gl * mix(1.0, 0.75, v); col = mix(col, vec3(0.004, 0.02, 0.018), smoothstep(0.42, 0.05, min(edge, (1.0 - v) * 1.5))); hIri = 0.9; hMetal = 0.45; hRough = 0.4; }
    else if (st < 3.5) { float br = smoothstep(-0.25, 0.25, sin((v * L * 400.0 + sin(u * 2.4 + L * 900.0) * 1.1 + au * 0.8) * (vHide.z > 0.0 ? vHide.z : 1.15))); col = mix(vec3(0.40, 0.31, 0.205), vec3(0.075, 0.056, 0.042), br) * gl; hRough = 0.7; hSheen = 0.3; }
    else { col *= gl * (0.86 + 0.2 * smoothstep(0.0, 0.5, u)); col = mix(col, col * 0.4, vHide.z * smoothstep(0.55, 0.95, v)); hRough = 0.55; hSheen = 0.2; hThin = 0.35; hTint = col; }
    col = mix(col, st > 0.5 && st < 2.5 ? col * 0.6 : col * 1.35 + 0.05, shaft * 0.8); hH = strand * 0.00025 * (1.0 - far); hWrap = 0.25; hSpec = 0.6;
  }
  diffuseColor.rgb = max(col, vec3(0.0)) * mix(0.32, 1.0, ao); hSpec *= ao; hIri *= ao; hHair *= ao;
}`;

const LIGHTS = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace('vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', `vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	float hNL = dot( geometryNormal, directLight.direction ); vec3 hIrr = irradiance, hHv = normalize( directLight.direction + geometryViewDir + vec3( 1e-5 ) );
	if ( hWrap > 0.0 ) hIrr = clamp( ( hNL + hWrap ) / ( 1.0 + hWrap ), 0.0, 1.0 ) * directLight.color * mix( vec3( 1.0 ), vec3( 1.0, 0.86, 0.74 ), clamp( 1.0 - hNL * 2.5, 0.0, 1.0 ) );
	if ( hHair > 0.0 ) {
		vec3 hA = normalize( hT + geometryNormal * 0.16 ), hB = normalize( hT - geometryNormal * 0.12 ); float a1 = dot( hA, hHv ), a2 = dot( hB, hHv ), lit = smoothstep( -0.1, 0.45, hNL );
		reflectedLight.directSpecular += directLight.color * lit * hHair * ( pow( max( 1.0 - a1 * a1, 0.0 ), 46.0 ) * 0.022 * vec3( 1.0, 0.96, 0.9 ) + pow( max( 1.0 - a2 * a2, 0.0 ), 10.0 ) * 0.035 * hTint );
		float rimL = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ) * smoothstep( 0.2, -0.75, dot( directLight.direction, geometryViewDir ) );
		reflectedLight.directDiffuse += directLight.color * rimL * 0.32 * ( hTint * 0.7 + 0.12 ) * smoothstep( -0.75, 0.1, hNL );
	}
	if ( hIri > 0.0 ) { float nh = saturate( dot( geometryNormal, hHv ) ), vh = saturate( dot( geometryViewDir, hHv ) ); reflectedLight.directSpecular += directLight.color * smoothstep( -0.05, 0.3, hNL ) * hIri * hIris( pow( vh, 1.6 ), hGreen ) * ( pow( nh, 9.0 ) * 0.16 + pow( nh, 60.0 ) * 0.34 ); }
	if ( hThin > 0.0 ) reflectedLight.directDiffuse += directLight.color * hTint * hThin * 0.09 * saturate( -hNL );
	if ( hEye > 0.0 ) { vec3 hC = normalize( geometryViewDir + normalize( vec3( -0.55, 0.8, 0.25 ) ) * 0.85 ); reflectedLight.directSpecular += directLight.color * smoothstep( 0.9915, 0.9955, dot( geometryNormal, hC ) ) * 0.28; }`)
  .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );', 'reflectedLight.directDiffuse += hIrr * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );');

export function createHideMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.62, metalness: 0, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color('#fff2dc'), specularIntensity: 0.5 });
  const tile = new THREE.DataTexture(furTile(256), 256, 256); tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.minFilter = THREE.LinearMipmapLinearFilter; tile.magFilter = THREE.LinearFilter; tile.generateMipmaps = true; tile.anisotropy = 4; tile.needsUpdate = true; tile.name = 'vrindavan-fur';
  const time = { value: 0 }, wind = { value: new THREE.Vector2(0.4, 0.25) }; Object.assign(mat.userData, { time, wind, tile });
  mat.addEventListener('dispose', () => tile.dispose());
  mat.onBeforeCompile = (s) => {
    s.uniforms.uFur = { value: tile }; s.uniforms.uHideT = time; s.uniforms.uHideW = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aHide; attribute vec4 aPatch; attribute vec4 aRest; attribute vec4 aCol; uniform float uHideT; uniform vec2 uHideW;
varying vec4 vHide; varying vec4 vPatch; varying vec3 vRest; varying vec4 vCol; varying vec3 vAx; varying vec3 vAy;`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
{ vec3 ex = vec3(1.0, 0.0, 0.0), ey = vec3(0.0, 1.0, 0.0);
  #ifdef USE_SKINNING
    ex = (skinMatrix * vec4(ex, 0.0)).xyz; ey = (skinMatrix * vec4(ey, 0.0)).xyz;
  #endif
  vAx = normalize((modelViewMatrix * vec4(ex, 0.0)).xyz + vec3(1e-6)); vAy = normalize((modelViewMatrix * vec4(ey, 0.0)).xyz + vec3(1e-6)); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vHide = aHide * 32.0; vPatch = aPatch; vRest = aRest.xyz * 4.0; vCol = aCol;
{ float kd = floor(vHide.x + 0.5), ph = position.x * 23.0 + position.y * 17.0 + position.z * 9.0, gust = uHideW.x + uHideW.y * sin(uHideT * 0.9 + position.x * 0.7);
  // the wind in the plumage: train feathers nod from their roots, single feathers lift at the tip, long hair stirs
  if (kd > 5.5 && kd < 6.5) { float k = clamp(1.0 + vRest.y / 1.35, 0.0, 1.0); transformed += normal * k * k * 0.016 * gust * sin(uHideT * 2.3 + position.x * 9.0 + position.z * 3.0); transformed.x += k * k * 0.006 * gust * sin(uHideT * 3.7 + ph); }
  else if (kd > 11.5) transformed += normal * vRest.y * vRest.y * vHide.w * 0.012 * gust * max(0.0, sin(uHideT * 4.1 + ph));
  else if (kd > 8.5 && kd < 9.5) transformed.xz += 0.0035 * gust * vec2(sin(uHideT * 3.1 + ph), cos(uHideT * 2.7 + ph)) * vHide.z; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <lights_physical_pars_fragment>', LIGHTS)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = hRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = hMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), hx = dFdx(hH), hy = dFdy(hH); vec3 bv = abs(det) * normal - sign(det) * (hx * r1 + hy * r2); float bl = dot(bv, bv); if (bl > 1e-30 && abs(det) > 1e-20 && abs(hx) + abs(hy) < 0.01) normal = normalize(mix(normal, bv * inversesqrt(bl), 0.8)); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor *= hSheen * (0.15 + 0.85 * sqrt(max(diffuseColor.rgb, vec3(0.0)))); material.specularColor *= hSpec * 2.0; material.specularF90 = mix(min(1.0, material.specularF90 * hSpec * 2.0), 1.0, hMetal); material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, hMetal);');
  };
  mat.customProgramCacheKey = () => 'vrindavan-hide-v4';
  return mat;
}
