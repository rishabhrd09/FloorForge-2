// Shares the corners of the merged city: the static merge writes every triangle with three vertices of its own, so a
// vertex of a smooth surface stands in the buffer five or six times over. This pass keeps each distinct vertex once and
// draws through an index. Nothing is rounded or moved: two corners are one only when every byte of every attribute
// agrees, and the triangles keep their order, so the picture is the same to the bit at two thirds of the memory (and
// the vertex cache has something to do).
import * as THREE from 'three';

/** Direct or nested meshes of these groups stand still for good; their colours change by `themeSpans` only. */
export const WELD_GROUPS = Object.freeze(['lake-city-terrain', 'hero-solid-merged', 'lake-city-static-merged', 'lake-city-villas', 'lake-city-water', 'lake-city-diwali', 'lake-city-heritage', 'lake-city-open-market', 'lake-city-bridges-props', 'lake-city-lakeside-v3', 'lake-city-winter-christmas']);

/** An index of 32 bits over fewer than 65 536 vertices says the same in 16. */
function narrowIndex(geo) {
  const ix = geo.index; if (!(ix.array instanceof Uint32Array) || geo.attributes.position.count > 65535 || ix.usage !== THREE.StaticDrawUsage) return 0;
  geo.dispose(); geo.setIndex(new THREE.BufferAttribute(Uint16Array.from(ix.array), 1)); return ix.array.byteLength / 2;
}

/**
 * Welds one non-indexed geometry in place. `spans` ({ start, count } vertex ranges written to later, e.g. by an interior
 * theme) stay contiguous: corners are only shared inside a range, and the ranges are moved to the new numbering.
 * @returns {number} bytes saved (0: left as it was)
 */
export function weldGeometry(geo, spans = null) {
  const pos = geo?.attributes?.position; if (pos && geo.index) return narrowIndex(geo);
  if (!pos || geo.isInstancedBufferGeometry || Object.keys(geo.morphAttributes || {}).length) return 0;
  const n = pos.count, src = [];
  for (const name in geo.attributes) {
    const a = geo.attributes[name], w = a.itemSize * (a.array?.BYTES_PER_ELEMENT || 0);
    if (a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.usage !== THREE.StaticDrawUsage || !w || w & 3 || a.array.byteOffset & 3 || a.count !== n || a.array.length !== n * a.itemSize) return 0;
    src.push({ name, a, w: w >> 2, u: new Uint32Array(a.array.buffer, a.array.byteOffset, (n * w) >> 2) });
  }
  if (n % 3 || n > 0x3fffffff) return 0;
  const cuts = new Set([0, n]); for (const s of spans || []) { cuts.add(Math.max(0, Math.min(n, s.start))); cuts.add(Math.max(0, Math.min(n, s.start + s.count))); }
  const edges = [...cuts].sort((a, b) => a - b), at = new Map(), remap = new Uint32Array(n), keep = new Uint32Array(n); let m = 0;
  for (let e = 0; e + 1 < edges.length; e++) {
    const from = edges[e], to = edges[e + 1]; at.set(from, m);
    let cap = 16; while (cap < (to - from) * 2) cap *= 2; const table = new Int32Array(cap).fill(-1), mask = cap - 1;
    for (let i = from; i < to; i++) {
      let h = 0x811c9dc5; for (const { u, w } of src) for (let k = i * w, z = k + w; k < z; k++) { h = Math.imul(h ^ u[k], 0x01000193); h ^= h >>> 15; }
      h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); let s = (h ^ (h >>> 16)) & mask;
      for (;;) {
        const j = table[s]; if (j < 0) { table[s] = m; keep[m] = i; remap[i] = m++; break; }
        const o = keep[j]; let same = true;
        for (const { u, w } of src) { for (let k = 0; k < w; k++) if (u[i * w + k] !== u[o * w + k]) { same = false; break; } if (!same) break; }
        if (same) { remap[i] = j; break; }
        s = (s + 1) & mask;
      }
    }
  }
  at.set(n, m);
  let stride = 0; for (const { w } of src) stride += w * 4;
  const before = n * stride, after = m * stride + n * (m > 65535 ? 4 : 2); if (after > before * 0.94) return 0;
  geo.dispose();                                                                    // (whatever is on the card already goes with the old buffers)
  for (const { name, a, w, u } of src) {
    const out = new a.array.constructor(m * a.itemSize), v = new Uint32Array(out.buffer);
    for (let j = 0; j < m; j++) for (let k = 0; k < w; k++) v[j * w + k] = u[keep[j] * w + k];
    const b = new THREE.BufferAttribute(out, a.itemSize, a.normalized); b.name = a.name; b.gpuType = a.gpuType; geo.setAttribute(name, b);
  }
  geo.setIndex(new THREE.BufferAttribute(m > 65535 ? remap : Uint16Array.from(remap), 1));
  for (const s of spans || []) { const a = at.get(Math.max(0, Math.min(n, s.start))), z = at.get(Math.max(0, Math.min(n, s.start + s.count))); s.start = a; s.count = z - a; }
  return before - after;
}

/** Welds the standing city under `roots` (see WELD_GROUPS). Small meshes are not worth the walk. */
export function weldStatics(roots, { minVertices = 6000 } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0, seen = new Set(); let saved = 0, meshes = 0;
  for (const root of roots) root?.traverse((g) => {
    if (!WELD_GROUPS.includes(g.name)) return;
    g.traverse((o) => {
      const geo = o.geometry; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || !geo?.attributes?.position || seen.has(geo)) return; seen.add(geo);
      if (geo.attributes.position.count < minVertices) return;
      const own = o.userData.themeSpans, kept = geo.userData?.themeSpans, spans = own || kept || null, s = weldGeometry(geo, spans);
      if (s && kept && own && kept !== own) geo.userData.themeSpans = own;
      if (s) { saved += s; meshes++; }
    });
  });
  return { meshes, savedMB: +(saved / 1048576).toFixed(1), ms: Math.round((typeof performance !== 'undefined' ? performance.now() : 0) - t0) };
}
