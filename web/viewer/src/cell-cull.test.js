// A city-wide merged mesh is skipped only when none of its triangles can be in the picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { CellCull, PAD, packBoxes, wantsCells } from './lake-city/cell-cull.js';
import { mulberry32 } from './util.js';

const town = (seed, clusters, per = 60) => {
  const r = mulberry32(seed), pos = [];
  for (let c = 0; c < clusters; c++) { const cx = (r() - 0.5) * 700, cz = (r() - 0.5) * 700; for (let i = 0; i < per; i++) { const x = cx + r() * 9, y = r() * 8, z = cz + r() * 9; for (let k = 0; k < 3; k++) pos.push(x + r(), y + r(), z + r()); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
};
const frustumAt = (r) => { const cam = new THREE.PerspectiveCamera(30 + r() * 40, 1.4, 0.1, 900); cam.position.set((r() - 0.5) * 500, 1 + r() * 30, (r() - 0.5) * 500); cam.rotation.set((r() - 0.5) * 0.6, r() * 6.283, 0, 'YXZ'); cam.updateMatrixWorld(); return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); };
const settle = (cull) => { let n = 0; while (cull.step(500)) if (++n > 1e5) throw new Error('never done'); };

test('boxes never hide a mesh with a triangle in view, and do hide the ones that are elsewhere', () => {
  const r = mulberry32(5), cull = new CellCull(), group = new THREE.Group();
  for (let i = 0; i < 12; i++) group.add(new THREE.Mesh(town(i + 1, 2 + i), new THREE.MeshStandardMaterial()));
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardMaterial(), 80);
  for (let i = 0; i < 80; i++) inst.setMatrixAt(i, new THREE.Matrix4().setPosition((i % 3) * 200 - 200 + r() * 6, 1, r() * 6));
  group.add(inst); group.updateMatrixWorld(true);
  cull.adopt([group]); settle(cull);
  assert.ok(cull.stats.meshes >= 12);
  let skipped = 0, asked = 0; const v = new THREE.Vector3(), m = new THREE.Matrix4();
  for (let k = 0; k < 160; k++) {
    const F = frustumAt(r);
    for (const o of group.children) {
      asked++;
      if (o.intersectsFrustum(F)) continue;
      skipped++;
      if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); assert.ok(!F.containsPoint(v.setFromMatrixPosition(m)), 'an instance in view was hidden'); } continue; }
      const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) assert.ok(!F.containsPoint(v.fromBufferAttribute(P, i)), 'a vertex in view was hidden');
    }
  }
  assert.ok(skipped > asked * 0.15, `${skipped} of ${asked} left out`);
});

test('a mesh that moves, or whose instances are rewritten, is judged by its sphere again', () => {
  const cull = new CellCull(), r = mulberry32(9), o = new THREE.Mesh(town(3, 3), new THREE.MeshStandardMaterial()), inst = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 3), group = new THREE.Group().add(o, inst);
  for (let i = 0; i < 3; i++) inst.setMatrixAt(i, new THREE.Matrix4().setPosition(i * 200 - 200, 0, 0));
  group.updateMatrixWorld(true); cull.adopt([group]); settle(cull);
  let F; const hidden = (x) => { for (let i = 0; i < 4000; i++) { F = frustumAt(r); if (!x.intersectsFrustum(F) && F.intersectsObject(x)) return true; } return false; };
  assert.ok(hidden(o)); o.position.x = 5; o.updateMatrixWorld(true); assert.equal(o.intersectsFrustum(F), F.intersectsObject(o));
  assert.ok(hidden(inst)); inst.instanceMatrix.needsUpdate = true; assert.equal(inst.intersectsFrustum(F), F.intersectsObject(inst));
  cull.dispose(); assert.equal(Object.hasOwn(o, 'intersectsFrustum'), false);
});

test('only meshes whose vertices stay where the arrays say are measured', () => {
  const big = town(1, 4), std = new THREE.MeshStandardMaterial(), sh = new THREE.ShaderMaterial();
  assert.equal(wantsCells(new THREE.Mesh(big, std)), true);
  assert.equal(wantsCells(new THREE.Mesh(big, sh)), false);
  assert.equal(wantsCells(new THREE.Mesh(big, sh), () => true), true);
  assert.equal(wantsCells(new THREE.Mesh(new THREE.BoxGeometry(), std)), false, 'a small thing keeps its sphere');
  const free = new THREE.Mesh(big, std); free.frustumCulled = false; assert.equal(wantsCells(free), false);
  assert.equal(packBoxes(Array.from({ length: 300 }, (_, i) => [i * 14, 0, 0, i * 14 + 14, 3, 14]), 40).length, 40);
});

const measured = (geo) => { const cull = new CellCull(), o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial()); new THREE.Group().add(o); o.updateMatrixWorld(true); cull.adopt([o]); settle(cull); assert.equal(cull.stats.meshes, 1); return { o, boxes: cull.meshes.get(o) }; };
const frustumOf = (cam) => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));

test('standing inside a box: the mesh is drawn whichever way the visitor looks', () => {
  const { o, boxes } = measured(town(4, 5, 200)), cam = new THREE.PerspectiveCamera(46, 1.4, 0.1, 900);
  for (let i = 0; i < boxes.length; i += 6) for (let a = 0; a < 16; a++) for (const pitch of [-1.2, 0, 1.2]) {
    cam.position.set((boxes[i] + boxes[i + 3]) / 2, (boxes[i + 1] + boxes[i + 4]) / 2, (boxes[i + 2] + boxes[i + 5]) / 2);
    cam.rotation.set(pitch, a * Math.PI / 8, 0, 'YXZ'); cam.updateMatrixWorld();
    assert.equal(o.intersectsFrustum(frustumOf(cam)), true);
  }
});

test('in the sun\'s view and in the lake\'s mirror (a tilted near plane), nothing the pass would draw is left out', () => {
  const r = mulberry32(21), { o } = measured(town(8, 7, 120)), P = o.geometry.attributes.position, c = new THREE.Vector4(), M = new THREE.Matrix4();
  // clip space decides, as it does on the GPU: a triangle is gone only when all three corners are beyond one plane
  const drawn = (m) => { for (let t = 0; t < P.count; t += 3) { const out = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 3; k++) { c.set(P.getX(t + k), P.getY(t + k), P.getZ(t + k), 1).applyMatrix4(m); if (c.x < -c.w) out[0]++; if (c.x > c.w) out[1]++; if (c.y < -c.w) out[2]++; if (c.y > c.w) out[3]++; if (c.z < -c.w) out[4]++; if (c.z > c.w) out[5]++; } if (!out.includes(3)) return true; } return false; };
  let left = 0, kept = 0;
  for (let i = 0; i < 300; i++) {
    let cam;
    if (i % 2) { cam = new THREE.OrthographicCamera(-40, 40, 40, -40, 1, 400); cam.position.set((r() - 0.5) * 600, 120, (r() - 0.5) * 600); cam.lookAt(cam.position.x + r() * 90, 0, cam.position.z + r() * 90); cam.updateMatrixWorld(); }
    else {
      cam = new THREE.PerspectiveCamera(50, 1.4, 0.1, 900); cam.position.set((r() - 0.5) * 500, -2 - r() * 5, (r() - 0.5) * 500); cam.rotation.set(r() * 0.4, r() * 6.283, 0, 'YXZ'); cam.updateMatrixWorld();
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.5).applyMatrix4(cam.matrixWorldInverse), e = cam.projectionMatrix.elements, C = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), q = new THREE.Vector4((Math.sign(C.x) + e[8]) / e[0], (Math.sign(C.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      C.multiplyScalar(2 / C.dot(q)); e[2] = C.x; e[6] = C.y; e[10] = C.z + 1; e[14] = C.w;
    }
    if (o.intersectsFrustum(frustumOf(cam))) kept++; else { left++; assert.equal(drawn(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), false); }
  }
  assert.ok(left > 60 && kept > 20, `${left} left out, ${kept} drawn`);
});

test('the boxes are padded by more than the wind can bend anything', () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8'), num = (re, src) => { const m = src.match(re); assert.ok(m, String(re)); return m.slice(1).map(Number); };
  const [G] = num(/float gust = min\((\d\.\d+), \(0\.14/, read('./lake-city/physics.js')), tree = read('./dream-city/veg-material.js'), S = 2;
  const [a, b, b0, c] = num(/_lean = \(_vG\.x \* ([\d.]+) \+ sin\(_ph\) \* ([\d.]+) \* \(([\d.]+) \+ _vG\.x\) \+ sin\(_ph \* 0\.43 \+ 1\.7\) \* ([\d.]+)/, tree);
  const [sd] = num(/_side = cos\([^;]*?\) \* ([\d.]+) \* \(0\.3 \+ _vG\.x\)/, tree), [br] = num(/\* 0\.45\) \* ([\d.]+) \* \(0\.25 \+ _vG\.x\) \* _s;/, tree);
  const lean = (G * a + b * (b0 + G) + G * c) * S * S, side = sd * (0.3 + G) * S * S, bough = br * (0.25 + G) * S, flutter = 0.06;
  const most = Math.hypot(lean + bough, side + bough * 0.6) + flutter;
  assert.ok(most > 0.5 && most < PAD, `the wind can move a crown ${most.toFixed(2)} m, the boxes allow ${PAD} m`);
});

test('measuring takes the same share of time on a slow device, and stops once done', () => {
  const run = (frame) => {
    const cull = new CellCull(), roots = [...Array(12).keys()].map((k) => { const o = new THREE.Mesh(town(k, 6, 400), new THREE.MeshStandardMaterial()); new THREE.Group().add(o); o.updateMatrixWorld(true); return o; });
    let t = 0, calls = 0; const clock = { now: () => { calls++; return (t += 0.4); } }; cull.adopt(roots);
    let frames = 0; while (cull.stats.left && frames < 5000) { cull.stepShare(0.04, clock); frames++; t += frame; }
    assert.equal(cull.stats.left, 0); const was = calls; cull.stepShare(0.04, clock); assert.equal(calls, was); return frames;
  };
  const fast = run(1000 / 60), slow = run(1000); assert.ok(slow <= 4 && slow < fast, `${fast} frames at 60 a second, ${slow} at one a second`);
});
