// Water that finds its own way down the mountain (Krishna Gyan's jharna, the lotus fountains).
//
// Nothing here is drawn by hand. Parcels of water are let go at the springs and run over the finished rock (the same
// distance field the cliff was polygonised from): gravity pulls them, the stone holds them up and slows them, a sharp lip
// lets them fly, a ledge breaks and scatters them, and a pool ends them. What they did is then what is seen:
//   strands   each parcel's track as a soft ribbon that carries its own travel time, so the pattern on it moves at the
//             speed the water really had there: slow and glassy on a lip, stretched and white after six metres of air
//   drops     thrown where a parcel struck or tore apart, on real parabolas, each flown ahead of time so that it ends on
//             the stone or the water it hits and never passes through
//   wet       how near any point of the rock is to running water: dark, shining stone and moss exactly there
// All of it is worked out once, when the place is built. A frame only moves the clock.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

export const GRAVITY = 9.81;
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mixf = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- two small tiling textures, made once ----------------------------------------------------------------------------------
const N = 512, W = N - 1, hash = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Value noise that repeats every `p` cells. */
const tiled = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), m = (q) => ((q % p) + p) % p; return mixf(mixf(hash(m(i), m(j), s), hash(m(i + 1), m(j), s), u), mixf(hash(m(i), m(j + 1), s), hash(m(i + 1), m(j + 1), s), u), v); };
const texture = (data) => { const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
const made = {}, once = (k, f) => (made[k] ||= f());

/**
 * What falling water is made of. +v runs downstream.
 *   r  clumps: water torn apart by the air falls as comets, a dense head and a tail of drops left behind
 *   g  threads   b  slow billows (mist)   a  froth: rafts of bubbles on a pool
 */
export function waterTexture() {
  return once('water', () => {
    const rnd = mulberry32(0x3a7e4), R = new Float32Array(N * N), T = new Float32Array(N * N), out = new Uint8Array(N * N * 4), lay = (F, i, j, v) => { const q = (i & W) + N * (j & W); F[q] = 1 - (1 - F[q]) * (1 - v); };
    for (let c = 0; c < 780; c++) {
      const x = rnd() * N, y = rnd() * N, big = rnd() ** 2.2, r = 3.5 + 12 * big, L = 36 + 150 * big + 60 * rnd(), amp = 0.3 + 0.5 * rnd(), sway = (rnd() - 0.5) * 9, ph = rnd() * 9;
      for (let j = -Math.ceil(r); j < L; j++) { const t = Math.max(0, j / L), w = (j < 0 ? Math.sqrt(Math.max(0, 1 - (j / r) ** 2)) : (1 - t) ** 0.65) * r * (0.75 + 0.5 * tiled(j * 0.11 + ph, c * 0.37, 64, 5)), m = x + sway * t * t; if (w < 0.6) continue; for (let i = Math.ceil(m - w); i <= m + w; i++) { const e = (i - m) / w; lay(R, i, Math.round(y - j), amp * (1 - e * e) * (1 - t) ** 0.9 * (0.55 + 0.75 * tiled(i * 0.22, j * 0.13 + ph, 256, 6))); } }
    }
    for (let c = 0; c < 900; c++) { const x = rnd() * N, y = rnd() * N, L = 40 + 150 * rnd() ** 1.4, w = 0.9 + 2.2 * rnd() ** 2, amp = 0.3 + 0.5 * rnd(), lean = (rnd() - 0.5) * 5; for (let j = 0; j < L; j++) { const t = j / L, m = x + lean * t * t; for (let i = Math.floor(m - w); i <= Math.ceil(m + w); i++) { const a = Math.max(0, 1 - Math.abs(i - m) / (w + 0.5)); if (a) lay(T, i, Math.round(y - j), amp * a * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.15) * 0.5) * (1 - t * t)); } } }
    // froth: bubbles of three sizes, bright at the rims, drawn together in rafts
    const cells = [13, 27, 58].map((p, k) => { const X = new Float64Array(p * p), Y = new Float64Array(p * p); for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) { X[i + p * j] = hash(i, j, 11 + k); Y[i + p * j] = hash(i, j, 23 + k); } return { p, X, Y, wrap: Int16Array.from({ length: p + 16 }, (_, q) => (q - 8 + p) % p), amp: [0.34, 0.36, 0.3][k] }; });
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, q = i + N * j, wu = 1.6 * (tiled(u * 7, v * 7, 7, 51) - 0.5), wv = 1.6 * (tiled(u * 7, v * 7, 7, 52) - 0.5); let f = 0;
      for (let k = 0; k < 3; k++) {
        const { p, X, Y, wrap, amp } = cells[k], x = u * p + wu * (3 - k), y = v * p + wv * (3 - k), ci = Math.floor(x), cj = Math.floor(y); let d1 = 81, d2 = 81;
        for (let b = -1; b <= 1; b++) { const row = p * wrap[cj + b + 8]; for (let a = -1; a <= 1; a++) { const at = wrap[ci + a + 8] + row, dx = ci + a + X[at] - x, dy = cj + b + Y[at] - y, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } }
        f += amp * (1 - soft(0.02, 0.34, Math.sqrt(d2) - Math.sqrt(d1)));
      }
      const bil = 0.5 * tiled(u * 5, v * 5, 5, 31) + 0.27 * tiled(u * 11, v * 11, 11, 32) + 0.15 * tiled(u * 23, v * 23, 23, 33) + 0.08 * tiled(u * 47, v * 47, 47, 34);
      out[q * 4] = 255 * clamp(R[q], 0, 1); out[q * 4 + 1] = 255 * clamp(T[q], 0, 1); out[q * 4 + 2] = 255 * soft(0.2, 0.8, bil); out[q * 4 + 3] = 255 * clamp(f * 1.15 * (0.55 + 0.75 * tiled(u * 9, v * 9, 9, 41)), 0, 1);
    }
    return texture(out);
  });
}

/** Broken quartzite, as Govardhan's own: uneven beds, snapped across into blocks that stand proud or lie back, chipped faces, grain. rg normal, b hollows, a the tone of each block. */
export function stoneTexture() {
  return once('stone', () => {
    const H = new Float32Array(N * N), A = new Float32Array(N * N), out = new Uint8Array(N * N * 4), rnd = mulberry32(0x51a7e);
    const split = (lo, hi, few) => { const c = [0]; let v = 0; while (v < 1) { v += lo + (hi - lo) * rnd() ** few; c.push(v); } const k = c.at(-1); return c.map((q) => q / k); }, find = (c, v) => { let a = 0, b = c.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (c[m] <= v) a = m; else b = m - 1; } return a; };
    // two courses of splitting: thick beds with wide blocks, and thin flags within them
    const course = (lo, hi, wl, wh, sd) => { const rows = split(lo, hi, 1.8); return { rows, cols: rows.slice(1).map(() => split(wl, wh, 1.5)), shift: rows.map(() => rnd()), sd }; }, C1 = course(0.05, 0.24, 0.1, 0.46, 51), C2 = course(0.02, 0.085, 0.045, 0.3, 61);
    const block = (Q, u, v) => { const w = v - Math.floor(v), r = find(Q.rows, w), x = u + Q.shift[r], xx = x - Math.floor(x), c = find(Q.cols[r], xx), a = (w - Q.rows[r]) / (Q.rows[r + 1] - Q.rows[r]) - 0.5, b = (xx - Q.cols[r][c]) / (Q.cols[r][c + 1] - Q.cols[r][c]) - 0.5; return [(hash(r, c, Q.sd) - 0.5) + a * (hash(r, c, Q.sd + 1) - 0.75) * 0.6 + b * (hash(r, c, Q.sd + 2) - 0.5) * 0.8, hash(r, c, Q.sd + 3) - 0.5]; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, q = i + N * j, n1 = tiled(u * 5, v * 5, 5, 3) - 0.5, n2 = tiled(u * 5, v * 5, 5, 4) - 0.5, n3 = tiled(u * 21, v * 21, 21, 5) - 0.5, n4 = tiled(u * 21, v * 21, 21, 6) - 0.5, x = u + n1 * 0.12 + n3 * 0.018, y = v + n2 * 0.11 + n4 * 0.014, [a, ta] = block(C1, x, y), [b, tb] = block(C2, x + 0.31, y + 0.17);
      // chips: small planes knocked off at every angle
      let d1 = 9, I = 0, J = 0, ox = 0, oy = 0; { const p = 38, X = u * p + n3 * 1.5, Y = v * p + n4 * 1.5, ci = Math.floor(X), cj = Math.floor(Y); for (let f = -1; f <= 1; f++) for (let e = -1; e <= 1; e++) { const ii = ((ci + e) % p + p) % p, jj = ((cj + f) % p + p) % p, dx = X - (ci + e + hash(ii, jj, 71)), dy = Y - (cj + f + hash(ii, jj, 72)), d = dx * dx + dy * dy; if (d < d1) { d1 = d; I = ii; J = jj; ox = dx; oy = dy; } } }
      const worn = soft(0.3, 0.7, tiled(u * 4, v * 4, 4, 8)), chip = (hash(I, J, 73) - 0.5) * 0.5 + ox * (hash(I, J, 74) - 0.5) + oy * (hash(I, J, 75) - 0.5);
      H[q] = a * (0.55 + 0.45 * worn) + b * 0.42 * (0.35 + 0.65 * (1 - worn)) + chip * 0.17 + 0.5 * (tiled(u * 9, v * 9, 9, 7) - 0.5) + 0.1 * (tiled(u * 96, v * 96, 96, 9) - 0.5) + 0.06 * (tiled(u * 190, v * 190, 190, 10) - 0.5); A[q] = ta * 0.9 + tb * 0.5 + (hash(I, J, 76) - 0.5) * 0.12;
    }
    // how deep each point lies below its neighbourhood
    const blur = (F, ax) => { const B = new Float32Array(N * N), r = 9; for (let l = 0; l < N; l++) { let s = 0; const at = (k) => (ax ? F[l + N * (k & W)] : F[(k & W) + N * l]); for (let k = -r; k <= r; k++) s += at(k); for (let k = 0; k < N; k++) { B[ax ? l + N * k : k + N * l] = s / (2 * r + 1); s += at(k + r + 1) - at(k - r); } } return B; }, S = blur(blur(H, 0), 1);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = i + N * j, gx = (H[((i + 1) & W) + N * j] - H[((i - 1) & W) + N * j]) * 2.1, gy = (H[i + N * ((j + 1) & W)] - H[i + N * ((j - 1) & W)]) * 2.1, l = Math.hypot(gx, gy, 1); out[q * 4] = 127.5 - 127.5 * gx / l; out[q * 4 + 1] = 127.5 - 127.5 * gy / l; out[q * 4 + 2] = 255 * clamp(0.5 + (H[q] - S[q]) * 0.62, 0, 1); out[q * 4 + 3] = 255 * clamp(0.5 + A[q] * 0.62, 0, 1); }
    return texture(out);
  });
}

// ---- the simulation --------------------------------------------------------------------------------------------------------
/**
 * Lets water go at the springs and follows it over the stone.
 *   dist(x, y, z)  metres to the rock (negative inside), +z up      k  metres in the world per metre here (gravity is real)
 *   springs        [{ at: [x, y, z], dir: [dx, dy], w, v, n, fat }]: n parcels across a lip w wide, leaving at v m/s
 *   pools          [{ c: [x, y], r: [a, b], z }]: standing water that ends a fall; floor: the level of the lowest one
 * Returns tracks: { p: [[x, y, z, time, air, touch, vx, vy, vz], ...], hits: [[x, y, z, nx, ny, nz, speed], ...], end, fat }.
 * air: how torn and white the water is (0 clear .. 1 froth); touch: 1 on the stone, 0 in flight.
 */
export function runWater(dist, springs, { pools = [], floor = 0.06, seed = 5, k = 1, drag = 0.85, skin = 0.05 } = {}) {
  const rnd = mulberry32(seed), bell = () => (rnd() + rnd() + rnd()) / 1.5 - 1, dt = 1 / 120, g = GRAVITY / k, tracks = [], n = [0, 0, 1];
  const face = (x, y, z) => { const e = 0.09; n[0] = dist(x + e, y, z) - dist(x - e, y, z); n[1] = dist(x, y + e, z) - dist(x, y - e, z); n[2] = dist(x, y, z + e) - dist(x, y, z - e); const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; };
  for (const s of springs) for (let i = 0; i < s.n; i++) {
    const L = Math.hypot(s.dir[0], s.dir[1]) || 1, dx = s.dir[0] / L, dy = s.dir[1] / L, u = bell(), v0 = s.v * (0.8 + 0.4 * rnd()); let x = s.at[0] - dy * u * s.w * 0.5, y = s.at[1] + dx * u * s.w * 0.5, z = s.at[2], vx = dx * v0, vy = dy * v0, vz = 0;
    for (let q = 0; q < 50 && dist(x, y, z) < skin; q++) z += 0.05; for (let q = 0; q < 30 && dist(x, y, z) > skin + 0.06 && !s.free; q++) z -= 0.05;
    let t = 0, air = s.air ?? 0, touch = 1, stop = 0, shove = 0, deep = 0, last = 1e9; const p = [], hits = [], keep = () => { p.push([x, y, z, t, clamp(air, 0, 1), touch, vx, vy, vz]); last = 0; }; let end = null; keep();
    while (t < 16) {
      t += dt; vz -= g * dt; let sp = Math.hypot(vx, vy, vz); const d = dist(x, y, z), was = touch; let struck = 0;
      if (d < skin + deep) {
        face(x, y, z); const vn = vx * n[0] + vy * n[1] + vz * n[2];
        if (vn < 0) { const hit = -vn, back = hit > 1.1 ? 1.08 + 0.16 * rnd() : 1; vx -= back * vn * n[0]; vy -= back * vn * n[1]; vz -= back * vn * n[2]; if (hit > 1.1) { struck = hit; hits.push([x, y, z, n[0], n[1], n[2], hit]); air = Math.min(1, air + 0.13 * hit); const a = rnd() * TAU, e = 0.2 * hit * rnd(), c = Math.cos(a) * e, f = Math.sin(a) * e; vx += c; vy += f * 0.6; } }
        const e = Math.min(0.04, skin + deep - d); x += n[0] * e; y += n[1] * e; z += n[2] * e; const f = Math.exp(-drag * sp * dt); vx *= f; vy *= f; vz *= f; touch = 1; air *= Math.exp(-0.5 * dt);
      } else if (was && d < skin + deep + 0.1) { face(x, y, z); vx -= n[0] * 4 * dt; vy -= n[1] * 4 * dt; vz -= n[2] * 4 * dt; }      // a film clings to the stone round a gentle lip, and lets go of a sharp one
      else { touch = 0; air = Math.min(1, air + 0.62 * dt * (0.4 + sp * 0.16)); const f = 1 - 0.012 * sp * dt; vx *= f; vy *= f; vz *= f; }
      const z0 = z; x += vx * dt; y += vy * dt; z += vz * dt; sp = Math.hypot(vx, vy, vz); last += sp * dt;
      const pool = pools.find((q) => z <= q.z && z0 > q.z - 0.3 && Math.hypot((x - q.c[0]) / q.r[0], (y - q.c[1]) / q.r[1]) < 1);
      if ((pool && t > 0.35) || z < floor) { z = pool ? pool.z : floor; keep(); end = [x, y, z, sp, pool ? pools.indexOf(pool) : -1]; break; }
      // where it cannot run on, it fills the hollow until it goes over
      if (sp < 0.35 && touch) { stop += dt; if (stop > 0.12) { if (++shove > 16) break; stop = 0; deep = Math.min(1.2, deep + 0.08); const a = Math.atan2(dy, dx) + (rnd() - 0.5) * 2; vx += Math.cos(a) * 0.5; vy += Math.sin(a) * 0.5; } } else { stop = 0; if (sp > 0.7) deep *= Math.exp(-1.5 * dt); }
      if (struck > 2 || last > 0.13 + 0.035 * sp || touch !== was) keep();
    }
    if (p.length < 4) continue;
    for (let r = 0; r < 2; r++) for (let q = 1; q < p.length - 1; q++) for (const e of [0, 1, 2, 4, 5]) p[q][e] = p[q][e] * 0.5 + (p[q - 1][e] + p[q + 1][e]) * 0.25;
    tracks.push({ p, hits, end, fat: s.fat * (0.65 + 0.7 * rnd()), spring: s });
  }
  return tracks;
}

/** Where a drop thrown from p at v comes down: seconds until it meets the stone or the water. Its flight is a plain parabola. */
export function flight(dist, p, v, { pools = [], floor = 0.06, k = 1, most = 2.4 } = {}) {
  const g = GRAVITY / k; for (let t = 1 / 45; t < most; t += 1 / 45) { const x = p[0] + v[0] * t, y = p[1] + v[1] * t, z = p[2] + v[2] * t - 0.5 * g * t * t; if (z < floor || (t > 0.06 && dist(x, y, z) < 0.01)) return t; const vz = v[2] - g * t; if (vz < 0 && pools.some((q) => z <= q.z && z > q.z - 0.25 && Math.hypot((x - q.c[0]) / q.r[0], (y - q.c[1]) / q.r[1]) < 1)) return t; } return most;
}

/** Metres from any point to the nearest running water, on a coarse grid (exact enough for wet stone and for keeping plants out). */
export function waterNear(tracks, { cell = 0.42, reach = 3 } = {}) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of tracks) for (const p of t.p) for (let e = 0; e < 3; e++) { lo[e] = Math.min(lo[e], p[e]); hi[e] = Math.max(hi[e], p[e]); } if (!(hi[0] > lo[0])) return () => reach;
  for (let e = 0; e < 3; e++) { lo[e] -= reach; hi[e] += reach; } const [nx, ny, nz] = lo.map((v, e) => Math.ceil((hi[e] - v) / cell) + 2), D = new Float32Array(nx * ny * nz).fill(reach), at = (i, j, l) => i + nx * (j + ny * l), idx = (v, e) => Math.round((v - lo[e]) / cell);
  for (const t of tracks) t.p.forEach((p, q) => { const b = t.p[q + 1] || p, m = Math.max(1, Math.ceil(Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]) / cell)); for (let r = 0; r < m; r++) { const f = r / m, i = at(idx(mixf(p[0], b[0], f), 0), idx(mixf(p[1], b[1], f), 1), idx(mixf(p[2], b[2], f), 2)); if (i >= 0 && i < D.length) D[i] = 0; } });
  // two chamfer sweeps
  const near = []; for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (c < 0 || (c === 0 && (b < 0 || (b === 0 && a < 0)))) near.push([a, b, c, Math.hypot(a, b, c) * cell]);
  for (const dir of [1, -1]) for (let l = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const I = dir > 0 ? i : nx - 1 - i, J = dir > 0 ? j : ny - 1 - j, K = dir > 0 ? l : nz - 1 - l, q = at(I, J, K); let d = D[q]; for (const [a, b, c, w] of near) { const x = I + a * dir, y = J + b * dir, z = K + c * dir; if (x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz) d = Math.min(d, D[at(x, y, z)] + w); } D[q] = d; }
  return (x, y, z) => { const u = (x - lo[0]) / cell, v = (y - lo[1]) / cell, w = (z - lo[2]) / cell, i = Math.floor(u), j = Math.floor(v), l = Math.floor(w); if (i < 0 || j < 0 || l < 0 || i >= nx - 1 || j >= ny - 1 || l >= nz - 1) return reach; const a = u - i, b = v - j, c = w - l, m = (q) => mixf(mixf(D[at(i, j, q)], D[at(i + 1, j, q)], a), mixf(D[at(i, j + 1, q)], D[at(i + 1, j + 1, q)], a), b); return mixf(m(l), m(l + 1), c); };
}

/** Where the water comes down on each pool, gathered into a few places: [x, y, strength]. */
export function landings(tracks, pool = -1, most = 6, reach = 1.1) {
  const L = []; for (const t of tracks) if (t.end && t.end[4] === pool) { const [x, y, , v] = t.end, e = L.find((q) => Math.hypot(q[0] / q[2] - x, q[1] / q[2] - y) < reach); if (e) { e[0] += x; e[1] += y; e[2]++; e[3] += v * t.fat; } else L.push([x, y, 1, v * t.fat]); }
  return L.sort((a, b) => b[3] - a[3]).slice(0, most).map(([x, y, n, e]) => [x / n, y / n, clamp(0.4 + e * 0.034, 0.4, 1.3)]);
}

// ---- how it looks ----------------------------------------------------------------------------------------------------------
/** Strands: soft ribbons that always face the eye round their own run. aFall = side, travel time, half width, air; aRun = direction, clearness. */
export const STRAND_VERT = { decl: 'attribute vec4 aFall;\nattribute vec4 aRun;\nattribute float aSeed;\nvarying vec4 vFall;\nvarying vec3 vRun;', normal: /* glsl */`
vec3 fwT = normalize(aRun.xyz), fwV = normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz), fwS = cross(fwT, fwV); float fwL = length(fwS); fwS /= max(fwL, 0.12);
vec3 objectNormal = normalize(normal * 0.75 + fwS * aFall.x * 0.62 + fwV * 0.25);`, begin: 'vec3 transformed = position + fwS * aFall.x * aFall.z;\nvFall = aFall; vRun = vec3(aRun.w, aSeed, smoothstep(0.1, 0.42, fwL));' };
export const STRAND_FRAG = /* glsl */`
{
  float s = vFall.x, w = vFall.z, air = min(vFall.w, 1.0), gone = clamp(vFall.w - 1.0, 0.0, 1.0), x = s * w, tt = vFall.y - uT, sd = vRun.y, body = 1.0 - s * s;
  // the pattern rides on travel time: it moves as fast as the water did, and stretches as the water gathers speed
  vec4 a = texture2D(uWater, vec2(x * 0.5 + sd, tt * 0.62 + sd * 7.3)), b = texture2D(uWater, vec2(x * 1.05 - sd * 1.7 + 0.31, tt * 0.95 + sd * 3.1)), c = texture2D(uWater, vec2(x * 0.17 + sd * 2.3, tt * 0.3 + sd));
  float clump = a.r * 0.58 + b.r * 0.52, thread = max(b.g, a.g), surge = c.b - 0.5, white = smoothstep(0.05, 0.62, air + 0.3 * (clump - 0.5) + 0.2 * surge), away = smoothstep(4.0, 22.0, length(vViewPosition));
  // torn water: dense in the heart of the strand, thinning to comets and single threads at its sides and the further it falls, wrapped in its own fine spray; it comes in surges
  float lo = 0.3 + 0.2 * air, torn = smoothstep(lo, lo + 0.62, 0.6 * body + 0.85 * (clump - 0.36) + 0.62 * surge); torn = max(torn * (0.82 + 0.16 * clump), 0.3 * air * body * body); torn = max(torn, thread * 0.34 * (1.0 - 0.5 * away) * smoothstep(0.0, 0.5, body));
  // unbroken water is nearly all glass: it shows by its sheen, a little body and the ripples running down it
  float glassy = smoothstep(0.0, 0.4, body) * (0.13 + 0.3 * thread * thread + 0.2 * clump * clump + 0.1 * (1.0 - body));
  fA = mix(glassy, torn, white) * vRun.z * (1.0 - gone); fH = (clump * 0.8 + thread * 0.2) * 0.05 * (1.0 - white) * mix(1.0, 0.3, smoothstep(2.5, 9.0, length(vViewPosition))); fW = white;
  float lit = smoothstep(0.16, 0.86, clump * 0.95 + 0.4 * surge + 0.12 * body + 0.12 * thread), spark = smoothstep(0.62, 0.92, max(a.r, b.r) + 0.12 * surge);      // (the densest bursts catch the sun)
  // no two strands are alike: from far off that is what keeps a fall from being a white wall, with the dark rock showing between
  float near = 1.0 - 0.75 * away, veil = fract(sd * 5.31); fA *= mix(1.0, 0.34 + 0.66 * veil, 0.72 - 0.3 * near); lit *= 1.0 - 0.42 * (1.0 - near) * (1.0 - fract(sd * 3.17));
  vec3 snow = mix(vec3(0.31, 0.45, 0.54), vec3(1.0, 1.01, 1.02), lit) * (0.74 + 0.26 * fract(sd * 9.7)) * (1.0 + 0.4 * spark);      // (some strands run behind the others)
  diffuseColor.rgb = mix(vec3(0.34, 0.47, 0.46), snow, white); diffuseColor.a = fA;
}`;

/** Drops as short streaks of motion, one shutter long; mist as slow billows that show the sun's own bow at 42 degrees. */
export const AIR_VERT = /* glsl */`
attribute vec4 aVel; attribute vec4 aLife; uniform float uT, uPx, uSeen; varying vec4 vA; varying vec3 vC; varying vec3 vR; varying vec3 vU; varying vec3 vW;
void main() {
  float life = aLife.x, kind = aLife.w, sz, a; vec3 p = position; vC = vec3(0.0); vR = vec3(0.0); vU = vec3(0.0); vW = vec3(0.0);
  if (kind < 0.5) {
    float turn = max(aVel.w, life), t = fract(uT / turn + aLife.y) * turn, q = t / life; p += aVel.xyz * t + vec3(0.0, -4.905 * t * t, 0.0); vec3 v = aVel.xyz - vec3(0.0, 9.81 * t, 0.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float d = max(-mv.z, 0.1), wide = uPx * aLife.z / d; vec2 run = (mat3(modelViewMatrix) * v).xy * 0.017 * uPx / d; float len = min(length(run), 40.0), fat = max(wide, 1.35);
    a = 0.95 * step(q, 1.0) * smoothstep(0.0, 0.05, q) * min(1.0, wide / 1.35) * smoothstep(1.0, 0.94, q) / (1.0 + 0.35 * len / max(fat, 1.0)); gl_PointSize = min(len + fat + 1.0, 64.0); vC = vec3(len > 0.01 ? run / max(length(run), 1e-4) : vec2(0.0, 1.0), fat / (len + fat + 1.0));
  } else {
    float q = fract(uT / life + aLife.y), t = q * life; p += aVel.xyz * t + vec3(sin(uT * 0.4 + aLife.y * 40.0), 0.0, cos(uT * 0.33 + aLife.y * 31.0)) * 0.25 * q; a = 0.62 * aVel.w * sin(3.14159 * q); sz = aLife.z * (0.55 + 0.9 * q);
    vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z; gl_PointSize = min(uPx * sz / max(d, 0.1), 420.0); a *= smoothstep(0.6, 3.0, d); vC = vec3(aLife.y * 7.0, aLife.y * 3.0 + uT * 0.035, 0.0);
    vW = p - cameraPosition; vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * sz; vU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * sz;
  }
  vA = vec4(a * uSeen, kind, 0.0, 0.0);
}`;
export const AIR_FRAG = /* glsl */`
uniform float uAir, uBow; uniform vec3 uAirCol, uSunDir; uniform sampler2D uWater; varying vec4 vA; varying vec3 vC; varying vec3 vR; varying vec3 vU; varying vec3 vW;
void main() {
  vec2 c = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y); float a; vec3 col = mix(vec3(dot(uAirCol, vec3(0.3, 0.55, 0.15))), uAirCol, 0.42) * uAir;      // spray is white, and only tinged by the hour
  if (vA.y < 0.5) { float w = vC.z * 0.5, along = dot(c, vC.xy), side = dot(c, vec2(-vC.y, vC.x)), q = abs(along) * 2.0, r = abs(side) / max(w * sqrt(max(1.0 - q * q, 0.02)), 1e-3); a = smoothstep(1.0, 0.2, r) * smoothstep(1.0, 0.35, q) * 0.8; }
  else {
    float r = length(c) * 2.0, n = texture2D(uWater, c * 0.34 + vC.xy).b, m = texture2D(uWater, c * 0.8 - vC.yx).b; a = exp(-r * r * 2.6) * smoothstep(1.0, 0.55, r) * (0.25 + 1.5 * smoothstep(0.22, 0.85, n * 0.7 + m * 0.4)); col *= 0.92;
    // the rainbow stands where drops send the sun back at 40.6 (violet) to 42.4 (red) degrees from the point opposite the sun
    float deg = degrees(acos(clamp(dot(normalize(vW + vR * c.x + vU * c.y), -uSunDir), -1.0, 1.0))), h = (deg - 40.4) / 2.2; vec3 bow = clamp(vec3(1.0 - abs(h - 0.95) * 2.6, 1.0 - abs(h - 0.52) * 2.7, 1.0 - abs(h - 0.12) * 2.6), 0.0, 1.0); float s = max(bow.r, max(bow.g, bow.b)) * uBow; col += bow * uAir * uBow * 0.7; a *= 1.0 + 1.6 * s + 0.25 * uBow * smoothstep(41.0, 30.0, deg);
  }
  a *= vA.x; if (a < 0.004) discard; gl_FragColor = vec4(col, min(a, 1.0));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
