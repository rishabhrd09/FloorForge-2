import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildContactShade } from './dream-city/contact-shade.js';

test('every footprint lays one quad on its ground, a hand wider than itself and turned with it', () => {
  const snow = { value: 0 };
  const m = buildContactShade([
    { x: 10, y: 20, z: -0.5, hx: 0.8, hy: 0.25, yaw: Math.PI / 2, k: 0.5 },
    { x: -3, y: 4, z: 1, hx: 0.3, hy: 0.3, yaw: 0, k: 0.5, round: true },
    { x: NaN, y: 0, z: 0, hx: 1, hy: 1, yaw: 0, k: 0.5 },
  ], { snow });
  const p = m.geometry.attributes.position, box = new THREE.Box3().setFromArray(p.array.slice(0, 12));
  assert.equal(p.count, 8, 'the broken one is left out');
  assert.ok(Math.abs(box.min.y + 0.488) < 1e-5 && Math.abs(box.max.y + 0.488) < 1e-5, 'flat, just above the paving');
  const size = box.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.x - 1.1) < 1e-5 && Math.abs(size.z - 2.2) < 1e-5, `turned a quarter (${size.x} x ${size.z})`);
  assert.ok(Math.abs((box.min.x + box.max.x) / 2 - 10) < 1e-5 && Math.abs((box.min.z + box.max.z) / 2 + 20) < 1e-5);
  const a = new THREE.Vector3().fromBufferAttribute(p, 0), b = new THREE.Vector3().fromBufferAttribute(p, 1), c = new THREE.Vector3().fromBufferAttribute(p, 2);
  assert.ok(b.sub(a).cross(c.sub(a)).y > 0, 'faces up');
  assert.equal(m.material.uniforms.uSnow, snow, 'snow is the city\'s own');
  assert.equal(m.material.depthWrite, false);
  assert.equal(m.castShadow, false);
  assert.equal(buildContactShade([]), null);
});
