import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FLOWER_BEDS, FlowerHill, flowerShare, layFlowerRows } from '../dream-city/flower-hill.js';

const hill = { stairX: -104, x0: -142, x1: -68, y0: 74, y1: 118 };

test('flower rows: every bed planted, the boardwalk clear, the same plants every time', () => {
  const a = layFlowerRows(hill), b = layFlowerRows(hill);
  assert.deepEqual(a, b);
  assert.ok(a.length > 1800 && a.length < 5200, `${a.length}`);
  for (let i = 0; i < FLOWER_BEDS.length; i++) assert.ok(a.filter((p) => p.bed === i).length > 100, FLOWER_BEDS[i].id);
  for (const p of a) { assert.ok(Number.isFinite(p.x + p.y)); assert.ok(Math.abs(p.x - hill.stairX) >= 2.4); assert.ok(p.y < hill.y1); }
});

test('flower beds: all plants close by, an even share from afar, none under snow or across the valley', () => {
  assert.equal(flowerShare(0), 1); assert.ok(flowerShare(80) < 0.5); assert.equal(flowerShare(130), 0);
  const f = new FlowerHill({ hill, sampler: { landHeight: () => 2 }, material: new THREE.MeshBasicMaterial() }), drawn = () => f.group.visible ? f.meshes.reduce((n, m) => n + m.count, 0) : 0;
  assert.ok(f.meshes.length <= 6);
  const at = (x, y, z, w) => { for (let i = 0; i < 4; i++) f.update(0.1, { x, y, z }, w); return drawn(); };
  assert.equal(at(-104, 4, -90), f.count); assert.ok(at(-104, 4, 10) < f.count * 0.6); assert.equal(at(100, 4, 100), 0); assert.equal(at(-104, 4, -90, 1), 0);
  const tris = f.meshes.reduce((n, m) => n + m.userData.full * m.geometry.index.count / 3, 0); assert.ok(tris < 260000, `${tris}`);
  f.dispose();
});
