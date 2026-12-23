// Distant versions of the figures: true edge-collapse simplification (meshoptimizer, shipped with three.js, MIT) on the
// very triangles seen close up, weighing normals, face texture and colour zones, so a face stays a face, a garland a
// garland and a pleat a pleat at eight metres and at thirty. The simplifier is a small WebAssembly module that is ready
// long before the figures are built; if it is not (or a browser has none), the clustered versions stand until it is.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

let state = MeshoptSimplifier.supported ? 0 : -1; const waiting = [];
export const simplifierReady = MeshoptSimplifier.supported ? MeshoptSimplifier.ready.then(() => { state = 1; for (const f of waiting.splice(0)) f(); }, () => { state = -1; waiting.length = 0; }) : Promise.resolve();
export const LOD_TRIS = { far: 21000, dist: 6500 };
const W = [0.35, 0.35, 0.35, 0.9, 0.9, 0.8, 0.8, 0.8];

/** Refines built.far and built.dist in place. `skip`: ranges [v0, v1) never seen from afar (lashes); `keep`: small parts that must not be pruned (eyes, a feather). */
export function refineLods(built, { skip = [], keep = [], far = LOD_TRIS.far, dist = LOD_TRIS.dist } = {}) {
  const run = () => {
    const g = built.full, P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, M = g.attributes.aMask.array, nv = g.attributes.position.count;
    const A = new Float32Array(nv * 8), drop = new Uint8Array(nv); for (const [a, b] of skip) drop.fill(1, a, b); for (const [a, b] of keep) drop.fill(2, a, b);
    for (let i = 0; i < nv; i++) {
      const o = i * 8, face = M[i * 4 + 3] < 48 && M[i * 4] > 127 ? 1 : 0;      // (the skin layer: only there does the texture place matter)
      A[o] = N[i * 3] / 127; A[o + 1] = N[i * 3 + 1] / 127; A[o + 2] = N[i * 3 + 2] / 127; A[o + 3] = face * U[i * 2] / 65535; A[o + 4] = face * U[i * 2 + 1] / 65535;
      A[o + 5] = M[i * 4] / 255; A[o + 6] = M[i * 4 + 1] / 255; A[o + 7] = M[i * 4 + 2] / 255;
    }
    const src = g.index.array, ix = [], own = []; for (let t = 0; t < src.length; t += 3) { const d = drop[src[t]]; if (d !== 1) (d ? own : ix).push(src[t], src[t + 1], src[t + 2]); }
    const T = nv < 65536 ? Uint16Array : Uint32Array, cut = (from, tris, err, flags) => MeshoptSimplifier.simplifyWithAttributes(from, P, 3, A, 8, W, null, Math.min(from.length, tris * 3), err, flags)[0];
    const O = Uint32Array.from(own), n = O.length / 3, f0 = cut(Uint32Array.from(ix), far - n, 0.02, ['Prune']), oD = n ? cut(O, Math.round(n * 0.3), 0.012) : O, d0 = cut(f0, dist - oD.length / 3, 0.06, ['Prune']), f = [...f0, ...O], d = [...d0, ...oD];
    built.far.setIndex(new THREE.BufferAttribute(T.from(f), 1)); built.dist.setIndex(new THREE.BufferAttribute(T.from(d), 1)); standAlone(built.dist); built.refined = true;
  };
  if (state === 1) run(); else if (state === 0) waiting.push(run);
  return built;
}

/** Gives a distant version just the vertices it draws, in buffers of its own, so the close one can leave the card. */
export function standAlone(geo) {
  const ix = geo.index.array, n = geo.attributes.position.count, to = new Int32Array(n).fill(-1), from = []; for (const i of ix) if (to[i] < 0) { to[i] = from.length; from.push(i); }
  geo.dispose();
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name], k = a.itemSize, src = a.array, out = new src.constructor(from.length * k); for (let j = 0; j < from.length; j++) for (let e = 0; e < k; e++) out[j * k + e] = src[from[j] * k + e];
    geo.setAttribute(name, new THREE.BufferAttribute(out, k, a.normalized));
  }
  geo.setIndex(new THREE.BufferAttribute(from.length < 65536 ? Uint16Array.from(ix, (i) => to[i]) : Uint32Array.from(ix, (i) => to[i]), 1)); return geo;
}

const _fine = new WeakMap();
/**
 * One Loop subdivision of a kit garment, so a shawl's edge or a sleeve is a curve and not a polygon close up. Smoothed in
 * the welded surface (UV seams stay closed), borders by the border rule; every attribute is carried along.
 */
export function smoothSurface(geo) {
  if (_fine.has(geo)) return _fine.get(geo);
  const A = geo.attributes, P = A.position.array, IX = geo.index.array, n = P.length / 3, C = (A.aPartMask || A.color).array;
  const weld = new Uint32Array(n), seen = new Map(); let nw = 0;
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; let w = seen.get(k); if (w === undefined) seen.set(k, (w = nw++)); weld[i] = w; }
  const W = new Float64Array(nw * 3); for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) W[weld[i] * 3 + e] = P[i * 3 + e];
  // the welded edges with the corners facing them
  const E = new Map(), ek = (a, b) => (a < b ? a * nw + b : b * nw + a);
  for (let t = 0; t < IX.length; t += 3) for (let c = 0; c < 3; c++) { const a = weld[IX[t + c]], b = weld[IX[t + (c + 1) % 3]], o = weld[IX[t + (c + 2) % 3]]; if (a === b) continue; const k = ek(a, b), e = E.get(k); if (e) e.o.push(o); else E.set(k, { a: Math.min(a, b), b: Math.max(a, b), o: [o] }); }
  const sum = new Float64Array(nw * 3), val = new Uint16Array(nw), bs = new Float64Array(nw * 3), bn = new Uint16Array(nw), mid = new Map();
  for (const [k, { a, b, o }] of E) {
    const inner = o.length === 2, m = [0, 0, 0];
    for (let e = 0; e < 3; e++) {
      m[e] = inner ? 0.375 * (W[a * 3 + e] + W[b * 3 + e]) + 0.125 * (W[o[0] * 3 + e] + W[o[1] * 3 + e]) : 0.5 * (W[a * 3 + e] + W[b * 3 + e]);
      sum[a * 3 + e] += W[b * 3 + e]; sum[b * 3 + e] += W[a * 3 + e]; if (!inner) { bs[a * 3 + e] += W[b * 3 + e]; bs[b * 3 + e] += W[a * 3 + e]; }
    }
    val[a]++; val[b]++; if (!inner) { bn[a]++; bn[b]++; } mid.set(k, m);
  }
  const V = new Float64Array(nw * 3);
  for (let i = 0; i < nw; i++) for (let e = 0; e < 3; e++) {
    const p = W[i * 3 + e];
    if (bn[i] === 2) V[i * 3 + e] = 0.75 * p + 0.125 * bs[i * 3 + e];
    else if (bn[i] || !val[i]) V[i * 3 + e] = p;
    else { const k = val[i], q = 0.375 + 0.25 * Math.cos((2 * Math.PI) / k), beta = (0.625 - q * q) / k; V[i * 3 + e] = (1 - k * beta) * p + beta * sum[i * 3 + e]; }
  }
  const cap = n + E.size * 2 + IX.length, pos = new Float32Array(cap * 3), nrm = new Int8Array(cap * 3), uv = new A.uv.array.constructor(cap * 2), msk = new C.constructor(cap * 3), si = new Uint8Array(cap * 4), sw = new Uint8Array(cap * 4);
  const N = A.normal.array, U = A.uv.array, SI = A.skinIndex.array, SW = A.skinWeight.array, whole = Number.isInteger(U[0]) && !(U instanceof Float32Array);
  for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) pos[i * 3 + e] = V[weld[i] * 3 + e];
  nrm.set(N); uv.set(U); msk.set(C); si.set(SI); sw.set(SW);
  let nv = n; const made = new Map(), ix = new Uint32Array(IX.length * 4); let q = 0;
  const half = (a, b) => {
    const k = a < b ? a * n + b : b * n + a, h = made.get(k); if (h !== undefined) return h;
    const v = nv++, m = mid.get(ek(weld[a], weld[b])) || [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]]; made.set(k, v);
    let l = 0; for (let e = 0; e < 3; e++) { pos[v * 3 + e] = m[e]; msk[v * 3 + e] = (C[a * 3 + e] + C[b * 3 + e]) / 2; l += (N[a * 3 + e] + N[b * 3 + e]) ** 2; }
    l = Math.sqrt(l); for (let e = 0; e < 3; e++) nrm[v * 3 + e] = l > 25 ? Math.round(((N[a * 3 + e] + N[b * 3 + e]) / l) * 127) : N[a * 3 + e];   // (two normals that cancel out: keep one)
    for (let e = 0; e < 2; e++) { const x = (U[a * 2 + e] + U[b * 2 + e]) / 2; uv[v * 2 + e] = whole ? Math.round(x) : x; }
    const w = new Map(); for (const s of [a, b]) for (let j = 0; j < 4; j++) if (SW[s * 4 + j]) w.set(SI[s * 4 + j], (w.get(SI[s * 4 + j]) || 0) + SW[s * 4 + j]);
    const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), total = top.reduce((s, x) => s + x[1], 0) || 1; let left = 255;
    top.forEach(([bone, x], j) => { const r = j === top.length - 1 ? left : Math.min(left, Math.round((x / total) * 255)); si[v * 4 + j] = bone; sw[v * 4 + j] = r; left -= r; });
    return v;
  };
  for (let t = 0; t < IX.length; t += 3) { const a = IX[t], b = IX[t + 1], c = IX[t + 2], ab = half(a, b), bc = half(b, c), ca = half(c, a); for (const i of [a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca]) ix[q++] = i; }
  const at = (array, size) => ({ array: array.slice(0, nv * size), count: nv });
  const out = { attributes: { position: at(pos, 3), normal: at(nrm, 3), uv: at(uv, 2), aPartMask: at(msk, 3), skinIndex: at(si, 4), skinWeight: at(sw, 4) }, index: { array: ix, count: ix.length } };
  _fine.set(geo, out); return out;
}
