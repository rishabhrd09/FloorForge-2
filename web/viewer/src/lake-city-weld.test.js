import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { weldGeometry, weldStatics } from './lake-city/weld.js';
import { packFaceAtlas } from './dream-city/vrindavan-heads.js';
import { standAlone } from './dream-city/vrindavan-lod.js';

const merged = () => {
  const g = new THREE.SphereGeometry(1, 48, 32).toNonIndexed(), n = g.attributes.position.count, nrm = new Int8Array(n * 4), col = new Uint8Array(n * 4).fill(200);
  for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) nrm[i * 4 + e] = Math.round(g.attributes.normal.array[i * 3 + e] * 127);
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  return g;
};
const corners = (g) => { const out = []; const n = g.index ? g.index.count : g.attributes.position.count; for (let i = 0; i < n; i++) { const k = g.index ? g.index.array[i] : i; for (const nm of ['position', 'normal', 'uv', 'color']) { const a = g.attributes[nm]; for (let e = 0; e < a.itemSize; e++) out.push(a.array[k * a.itemSize + e]); } } return out; };

test('welding shares corners and changes nothing that is drawn', () => {
  const g = merged(), was = corners(g), n = g.attributes.position.count, saved = weldGeometry(g);
  assert.ok(saved > 0 && g.index && g.index.count === n && g.attributes.position.count < n * 0.45, `${g.attributes.position.count} of ${n}`);
  assert.deepEqual(corners(g), was); assert.ok(g.attributes.normal.normalized && g.attributes.color.normalized);
  assert.equal(weldGeometry(g), 0, 'an indexed geometry is left alone');
});

test('a range that an interior theme repaints stays a range of its own', () => {
  const g = merged(), n = g.attributes.position.count, spans = [{ role: 'deep', start: 300, count: 1200 }, { role: 'soft', start: n - 900, count: 900 }], was = corners(g);
  const paint = (geo, v) => { const c = geo.attributes.color; spans.forEach((s, i) => { for (let k = s.start; k < s.start + s.count; k++) c.array[k * 4] = v + i; }); };
  const plain = merged(); { const c = plain.attributes.color; for (let k = 300; k < 1500; k++) c.array[k * 4] = 10; for (let k = n - 900; k < n; k++) c.array[k * 4] = 11; }
  weldGeometry(g, spans); assert.deepEqual(corners(g), was); assert.equal(spans[0].role, 'deep'); assert.ok(spans[0].count < 1200);
  paint(g, 10); assert.deepEqual(corners(g), corners(plain), 'repainting after the weld paints the same triangles');
});

test('only the standing city is welded', () => {
  const root = new THREE.Group(), city = new THREE.Group(), other = new THREE.Group(); city.name = 'lake-city-static-merged'; other.name = 'dream-vehicles';
  const a = new THREE.Mesh(merged()), b = new THREE.Mesh(merged()), c = new THREE.Mesh(merged()); c.geometry.attributes.color.setUsage(THREE.DynamicDrawUsage); city.add(a, c); other.add(b); root.add(city, other);
  const r = weldStatics([root, null]); assert.equal(r.meshes, 1); assert.ok(a.geometry.index && !b.geometry.index && !c.geometry.index);
});

test('the face atlas keeps its light to the grey level and its colour closely', () => {
  const w = 64, h = 32, px = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set([150 + x, 140 + y * 2, 120 + (x >> 1), 255], (y * w + x) * 4);
  const p = packFaceAtlas(px, w, h); assert.equal(p.width, w); assert.equal(p.height, 48); assert.equal(p.data.length, w * 48);
  for (let y = 0; y < h; y += 5) for (let x = 0; x < w; x += 7) {
    const l = p.data[y * w + x], cb = p.data[(h + (y >> 1)) * w + (x >> 1)] - 128, cr = p.data[(h + (y >> 1)) * w + (x >> 1) + w / 2] - 128, o = (y * w + x) * 4;
    [l + 1.402 * cr, l - 0.344136 * cb - 0.714136 * cr, l + 1.772 * cb].forEach((v, e) => assert.ok(Math.abs(v - px[o + e]) < 4, `${x},${y} ${e}: ${v} for ${px[o + e]}`));
  }
});

test('a distant figure stands on its own vertices', () => {
  const full = new THREE.SphereGeometry(1, 40, 30), dist = new THREE.BufferGeometry(); for (const k in full.attributes) dist.setAttribute(k, full.attributes[k]);
  const ix = Array.from(full.index.array).filter((_, i) => Math.floor(i / 3) % 9 === 0); dist.setIndex(ix.slice()); standAlone(dist);
  assert.ok(dist.attributes.position.count < full.attributes.position.count && dist.attributes.position !== full.attributes.position); assert.ok(dist.index.array instanceof Uint16Array);
  ix.forEach((k, i) => { for (let e = 0; e < 3; e++) assert.equal(dist.attributes.position.array[dist.index.array[i] * 3 + e], full.attributes.position.array[k * 3 + e]); });
});

test('an index that fits in sixteen bits is kept in sixteen, and draws the same triangles', () => {
  const g = new THREE.PlaneGeometry(1, 1, 20, 20), ix = Uint32Array.from(g.index.array); g.setIndex(new THREE.BufferAttribute(ix, 1));
  assert.equal(weldGeometry(g), ix.byteLength / 2); assert.ok(g.index.array instanceof Uint16Array); assert.deepEqual([...g.index.array], [...ix]); assert.equal(weldGeometry(g), 0);
});
