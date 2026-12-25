// The flowers of Braj: models, stands of plants near and far, garlands, warm-up and clean-up.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBrajMaterials, createKit } from './dream-city/vrindavan-kit.js';
import { gyanFalls } from './dream-city/vrindavan-sanctuary.js';
import { FLORA, buildFlora, createFlora, floraGeometry, hang, isFlora } from './dream-city/vrindavan-flora.js';

const camera = (x, y, z, tx, ty, tz) => { const c = new THREE.PerspectiveCamera(55, 1.6, 0.1, 900); c.position.set(x, z, -y); c.lookAt(tx, tz, -ty); c.updateMatrixWorld(); return c; };
const row = (n, gap = 2) => Array.from({ length: n }, (_, i) => [i * gap, 0, 1]).flat();
const shown = (F, kind) => F.stands.find((s) => s.kind === kind).mesh.map((m) => (m.visible ? m.count : 0));

test('every plant has a full and a light model: finite, indexed, bounded, standing on the ground', () => {
  for (const kind of FLORA) for (const light of [false, true]) {
    const g = floraGeometry(kind, light), p = g.attributes.position, n = g.index.count / 3; assert.ok(n > 8, `${kind} has ${n} triangles`); assert.ok(n < 20000, `${kind} is too heavy: ${n}`);
    for (const a of ['position', 'normal', 'color', 'uv']) { assert.ok(g.attributes[a], `${kind} lacks ${a}`); assert.equal(g.attributes[a].count, p.count); for (let i = 0; i < g.attributes[a].array.length; i++) assert.ok(Number.isFinite(g.attributes[a].array[i]), `${kind} ${a}[${i}]`); }
    for (let i = 0; i < g.index.count; i++) assert.ok(g.index.getX(i) < p.count);
    g.computeBoundingBox(); const b = g.boundingBox, S = g.boundingSphere; assert.ok(S && S.radius > 0.05 && S.radius < 8, `${kind} radius ${S?.radius}`);
    if (!['lata', 'bel', 'jhalar', 'mala', 'gajra', 'kamal', 'kumud'].includes(kind)) { assert.ok(b.min.y < 0.03 && b.min.y > -0.5, `${kind} foot at ${b.min.y}`); assert.ok(b.max.y > 0.004); }
    g.dispose();
  }
});

test('the light model is much lighter and stands as high as the full one', () => {
  for (const kind of FLORA) { const [a, b] = [false, true].map((l) => { const g = floraGeometry(kind, l); g.computeBoundingBox(); const r = [g.index.count / 3, g.boundingBox.max.y]; g.dispose(); return r; }); assert.ok(b[0] < a[0] * 0.55, `${kind}: ${b[0]} of ${a[0]}`); assert.ok(Math.abs(a[1] - b[1]) < 0.3 * Math.max(a[1], 0.25), `${kind}: ${a[1].toFixed(2)} and ${b[1].toFixed(2)} m`); }
});

test('plants are the same on every load', () => { const a = floraGeometry('parijat'), b = floraGeometry('parijat'); assert.deepEqual(a.attributes.position.array, b.attributes.position.array); a.dispose(); b.dispose(); });

test('near plants are full, distant ones light, those behind or beyond are not drawn; bounds hold all that is', () => {
  const F = createFlora({ data: { beds: { genda: row(200), doob: row(200) } }, ground: () => 0.5 }); assert.deepEqual(F.count, { genda: 200, doob: 200 });
  F.update(camera(0, 0, 2, 10, 0, 1)); const [near, far] = shown(F, 'genda'); assert.ok(near > 3 && near < 30, `near ${near}`); assert.ok(far > 20 && near + far < 90, `far ${far}`);
  const s = F.stands[0], g = s.geo[0]; for (const m of s.mesh) { const M = new THREE.Matrix4(), p = new THREE.Vector3(); for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); p.setFromMatrixPosition(M); assert.ok(m.boundingSphere.containsPoint(p)); assert.ok(Math.abs(p.y - 0.48) < 1e-5, 'stands on the ground'); } } assert.ok(g.boundingSphere);
  F.update(camera(60, 0, 2, 300, 0, 1)); const ahead = shown(F, 'genda').reduce((a, b) => a + b); F.update(camera(60, 0, 2, 60, 300, 1)); assert.ok(shown(F, 'genda').reduce((a, b) => a + b) < ahead);
  F.update(camera(0, 900, 2, 0, 1200, 1)); assert.deepEqual(shown(F, 'genda'), [0, 0]); assert.equal(F.telemetry().draws, 0); F.dispose();
});

test('a still camera costs nothing and the draws stay at two a kind', () => {
  const F = createFlora({ data: { beds: { genda: row(60), mogra: row(60), jangli: row(60) } } }), c = camera(0, 0, 2, 10, 0, 1); assert.equal(F.update(c), true); const v = F.stands.map((s) => s.mesh[0].instanceMatrix.version); assert.equal(F.update(c), false); c.position.x += 0.3; assert.equal(F.update(c), false); assert.deepEqual(F.stands.map((s) => s.mesh[0].instanceMatrix.version), v); assert.ok(F.telemetry().draws <= 6); assert.equal(F.group.children.length, 6); F.dispose();
});

test('trees cast shadows and keep them behind the camera; low flowers do neither', () => {
  const F = createFlora({ data: { beds: { genda: [0, 30, 1] }, trees: [['champa', 0, 30, 1]] }, trees: [{ species: 'parijat', x: 4, y: 30, scale: 0.9 }, { species: 'neem', x: 0, y: 0, scale: 1 }] }); assert.deepEqual(F.count, { genda: 1, champa: 1, parijat: 1 }); assert.deepEqual(F.trees.map((t) => t.species), ['champa', 'parijat']);
  F.update(camera(0, 0, 2, 0, -50, 2)); assert.equal(shown(F, 'champa').reduce((a, b) => a + b), 1); assert.equal(shown(F, 'genda').reduce((a, b) => a + b), 0); for (const s of F.stands) for (const m of s.mesh) assert.equal(m.castShadow, s.kind !== 'genda'); F.dispose();
});

test('a garland hangs from hook to hook in half-metre lengths, lowest in its middle', () => {
  const ends = [], M = new THREE.Vector3(); hang([0, 0, 3, 4, 0, 3, 0.5], (m) => { for (const x of [-0.25, 0.25]) ends.push(M.set(x, 0, 0).applyMatrix4(m).clone()); });
  assert.ok(ends.length >= 14); assert.ok(ends[0].distanceTo(new THREE.Vector3(0, 3, 0)) < 0.02); assert.ok(ends.at(-1).distanceTo(new THREE.Vector3(4, 3, 0)) < 0.02); for (let i = 1; i < ends.length - 1; i += 2) assert.ok(ends[i].distanceTo(ends[i + 1]) < 0.02, 'lengths join'); assert.ok(Math.abs(Math.min(...ends.map((p) => p.y)) - 2.5) < 0.04);
  const F = createFlora({ data: { malas: [['mala', 0, 0, 3, 4, 0, 3, 0.5], ['gajra', 0, 1, 3, 0, 1, 1.5, 0]] } }); assert.ok(F.count.mala >= 7 && F.count.gajra === 3); F.dispose();
});

test('warm-up shows one of every model, then gives the frame back; dispose frees every buffer', () => {
  const F = createFlora({ data: { beds: { genda: row(5), kans: row(5) }, set: [['kamal', 5, 5, -0.6, 1, 0]], trees: [['nariyal', 9, 9, 1]] } }), gone = new Set(); for (const s of F.stands) { for (const g of s.geo) g.addEventListener('dispose', () => gone.add(g)); for (const m of s.mesh) m.addEventListener('dispose', () => gone.add(m)); }
  F.setPrewarmVisible(true); for (const s of F.stands) for (const m of s.mesh) assert.ok(m.visible && m.count > 0 && !m.frustumCulled); F.setPrewarmVisible(false); F.update(camera(0, 600, 2, 0, 900, 2)); for (const s of F.stands) for (const m of s.mesh) assert.ok(m.frustumCulled); assert.deepEqual(shown(F, 'genda'), [0, 0]);
  const parent = new THREE.Group(); parent.add(F.group); F.dispose(); assert.equal(gone.size, F.stands.length * 4); assert.equal(parent.children.length, 0);
});

test('the world module takes its own planting and the flowering trees of the others, or stands down', () => {
  const city = { _order: [{ flora: [{ species: 'champa', x: 3, y: 4, scale: 0.8 }] }, {}] }, sampler = { landHeight: () => 1.5 }; const F = buildFlora({ dream: { planting: { flora: { beds: { genda: [0, 0, 1] } } } }, city, sampler }); assert.deepEqual(F.count, { genda: 1, champa: 1 }); F.update(); F.dispose();
  assert.equal(buildFlora({ dream: {}, city: { _order: [] }, sampler }), null); assert.ok(isFlora('parijat') && !isFlora('neem') && !isFlora('constructor'));
});

test('the cliff of the falls is green: ferns on its ledges, creepers over its lips, bushes at its foot, none in the water', () => {
  const K = createKit({ mats: createBrajMaterials(null), name: 'cliff', seed: 7, sampler: null }); K.inFrame(100, 50, 2, 0, 1.3, () => gyanFalls(K)); const by = (...k) => K.flora.filter((f) => k.includes(f.species)), at = (f) => [(f.x - 100) / 1.3, (f.y - 50) / 1.3, f.z === undefined ? 0 : (f.z - 2) / 1.3];
  assert.ok(by('fern').length > 80 && by('jhalar', 'bel').length > 25 && by('gudhal', 'mogra', 'champa', 'parijat').length > 12); for (const f of K.flora) assert.ok(isFlora(f.species) && f.scale > 0.2 && f.scale < 2.4);
  for (const f of by('jhalar', 'bel')) { const [x, y, z] = at(f); assert.ok(z > 1 && f.lean >= 0 && f.lean < 1.2 && Math.cos(f.yaw) > 0, 'a creeper looks out of the rock'); assert.ok(!(Math.abs(x) < 1.2 && y < 6.6 && z > 5.7), 'and leaves the fall clear'); }
  for (const f of by('gudhal', 'mogra', 'champa', 'parijat')) { const [x, y] = at(f); assert.ok(Math.hypot(x / 9.2, y / 6.6) > 1, 'no bush stands in the pool'); }
  const F = createFlora({ trees: K.flora, ground: () => 2 }); assert.ok(F.count.fern > 80); assert.ok(F.trees.every((t) => !['fern', 'jhalar'].includes(t.species))); F.dispose();
  const H = createFlora({ trees: K.flora, ground: () => 99 }); assert.equal(H.count.fern, undefined, 'nothing grows inside the hill'); H.dispose();
});

test('the woods of Braj are light enough to cloth every hill: few triangles far off, no shadows there, none behind the back', () => {
  const beds = {}; for (const k of ['tamal', 'arjun', 'palash']) beds[k] = Array.from({ length: 400 }, (_, i) => [((i * 37) % 800) - 400, 40 + ((i * 91) % 500), 1.2]).flat(); for (const k of Object.keys(beds)) { const g = floraGeometry(k, true); assert.ok(g.index.count / 3 < 450, `${k}: ${g.index.count / 3}`); g.dispose(); }
  const F = createFlora({ data: { beds } }); F.update(camera(0, 0, 3, 0, 200, 3)); const ahead = F.stands.reduce((n, s) => n + shown(F, s.kind)[1], 0); assert.ok(ahead > 500 && F.telemetry().tris < 500000, `${ahead}, ${F.telemetry().tris}`); for (const s of F.stands) assert.deepEqual(s.mesh.map((m) => m.castShadow), [true, false]);
  F.update(camera(0, 0, 3, 0, -200, 3)); assert.ok(F.stands.reduce((n, s) => n + shown(F, s.kind)[1], 0) < ahead * 0.35); F.dispose();
});
