import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildBuckets } from './scene-builder.js';
import { describeOpenings, OpeningController } from './openings.js';
import { LiftController, liftNodeIds } from './lift.js';
import { Walker } from './walker.js';

const FT = 0.3048;
const lm = (xf, yf) => [(40 - yf) * FT, (50 - xf) * FT];

function makeLiftRuntime() {
  const data = JSON.parse(readFileSync(new URL('../../../examples/gallery/villa-tirumala-part-3/scene.json', import.meta.url)));
  const descriptors = describeOpenings(data);
  const moving = new Set(descriptors.flatMap((d) => d.parts.flatMap((p) => p.ids)));
  const liftIds = liftNodeIds(data.lift_model);
  const materials = { tileSize: () => [1, 1], descriptor: () => ({ kind: 'tile' }) };
  const staticNodes = data.nodes.filter((n) => !moving.has(n.id) && !liftIds.has(n.id));
  const buckets = buildBuckets({ ...data, nodes: staticNodes }, materials);
  const arrays = buckets.filter((b) => b.collide).map((b) => b.geometry.attributes.position.array);
  const positions = new Float32Array(arrays.reduce((sum, a) => sum + a.length, 0));
  let offset = 0;
  for (const a of arrays) { positions.set(a, offset); offset += a.length; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const walker = new Walker(geo, { min: new THREE.Vector3(-5, -2, -22), max: new THREE.Vector3(20, 12, 5) });
  const viewer = {
    data,
    walker,
    materials,
    root: new THREE.Group(),
    dirty: false,
    addBucket(b, g) {
      const m = new THREE.Mesh(b.geometry);
      m.userData = { bucket: b };
      g.add(m);
      return m;
    },
  };
  const openings = new OpeningController(viewer, descriptors);
  const lift = new LiftController(viewer, data.lift_model);
  return { data, walker, openings, lift };
}

function stepSim(lift, walker, seconds, dt = 1 / 60) {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) {
    lift.update(dt);
    walker.update(dt, { forward: 0, strafe: 0 });
  }
}

function walkToFt(lift, walker, ptsFt, dt = 1 / 90) {
  for (const [xf, yf] of ptsFt) {
    const [tx, ty] = lm(xf, yf);
    let dist = Infinity;
    for (let i = 0; i < 900; i++) {
      lift.update(dt);
      const dx = tx - walker.position.x;
      const dz = -ty - walker.position.z;
      dist = Math.hypot(dx, dz);
      if (dist < 0.07) break;
      walker.yaw = Math.atan2(-dx, -dz);
      walker.update(dt, { forward: Math.min(1, dist * 4), strafe: 0 });
    }
    assert.ok(dist < 0.07, `blocked walking to (${xf}, ${yf}); feet=${walker.position.toArray().map((v) => v.toFixed(3)).join(',')}`);
    assert.ok(walker.onGround, `walker must stay supported on floor at (${xf}, ${yf})`);
  }
}

test('villa-tirumala-part-3 travelable 3-floor lift: open doors, enter cabin, ride G -> 1 -> 2 -> G, and call across floors', () => {
  const { walker, openings, lift } = makeLiftRuntime();
  for (const item of openings.items) {
    if (item.kind !== 'window') { item.value = 1; item.goal = 1; openings.pose(item); }
  }
  openings.syncGeometry();

  // 1. Stand outside Ground Floor lift doors (x_ft=19, y_ft=30.5) facing South toward lift (y_ft=33)
  const [sx, sy] = lm(19.0, 30.5);
  const [dx, dy] = lm(19.0, 33.0);
  walker.teleport(new THREE.Vector3(sx, 0.1, -sy));
  stepSim(lift, walker, 0.5);
  const eye = walker.eyePosition(new THREE.Vector3());
  const dir = new THREE.Vector3(dx, eye.y - 0.1, -dy).sub(eye).normalize();
  walker.yaw = Math.atan2(-dir.x, -dir.z);
  walker.pitch = Math.asin(dir.y);

  // Targetable & closed doors physically block walking into the shaft
  assert.equal(lift.findTarget(eye, dir)?.floor, 0);
  const [cabX, cabY] = lm(19.0, 36.5);
  assert.equal(walker.sees(new THREE.Vector3(sx, 1.0, -sy), new THREE.Vector3(cabX, 1.0, -cabY), 0.05), false, 'closed lift doors must block shaft entry');

  // 2. Press F to open Ground Floor lift doors -> walk straight INSIDE cabin!
  assert.equal(lift.interact(), true);
  stepSim(lift, walker, 1.2);
  assert.equal(lift.state, 'idle');
  assert.ok(lift.getFloor(0).open > 0.99, 'Ground floor lift doors should open fully');

  walkToFt(lift, walker, [[19.0, 32.5], [19.0, 36.2]]);
  assert.equal(lift.isWalkerInside(), true, 'walker should stand cleanly inside Ground Floor lift cabin');
  assert.ok(Math.abs(walker.position.y - 0.02) < 0.04, `expected cabin floor height ~0.02, got ${walker.position.y}`);

  // 3. Press 1 -> close doors, ride smoothly UP to Floor 1 (3.15 m), auto-open F1 doors, exit onto F1 Home ICU!
  assert.equal(lift.handleKey('Digit1'), true);
  let sawMovingUp = false;
  for (let i = 0; i < 420; i++) {
    lift.update(1 / 60);
    walker.update(1 / 60, { forward: 0, strafe: 0 });
    if (lift.state === 'moving') {
      sawMovingUp = true;
      assert.equal(walker.onGround, true, 'rider must stay smoothly supported during upward travel');
      assert.equal(lift.getFloor(0).open, 0, 'Ground doors must be closed while cabin is moving');
    }
  }
  assert.ok(sawMovingUp, 'lift must enter moving state when travelling G -> 1');
  assert.equal(lift.currentFloor, 1);
  assert.equal(lift.state, 'idle');
  assert.ok(lift.getFloor(1).open > 0.99, 'First floor doors must open automatically on arrival');
  assert.ok(Math.abs(walker.position.y - 3.17) < 0.04, `expected F1 cabin floor ~3.17, got ${walker.position.y}`);

  // Walk OUT of lift onto First Floor Lift Foyer & straight into First Floor Home ICU Hall!
  walkToFt(lift, walker, [[19.0, 31.0], [19.5, 25.0], [19.5, 19.0]]);
  assert.equal(lift.isWalkerInside(), false);
  assert.ok(Math.abs(walker.position.y - 3.15) < 0.05, `expected F1 slab ~3.15, got ${walker.position.y}`);

  // 4. Walk back into lift on First Floor -> press 2 -> ride UP to Second Floor (6.30 m) -> exit onto F2 Studio!
  walkToFt(lift, walker, [[19.5, 26.0], [19.0, 31.0], [19.0, 36.2]]);
  assert.equal(lift.isWalkerInside(), true);
  assert.equal(lift.handleKey('Digit2'), true);
  stepSim(lift, walker, 5.5);
  assert.equal(lift.currentFloor, 2);
  assert.equal(lift.state, 'idle');
  assert.ok(lift.getFloor(2).open > 0.99, 'Second floor doors must open on arrival');
  assert.ok(Math.abs(walker.position.y - 6.32) < 0.04, `expected F2 cabin floor ~6.32, got ${walker.position.y}`);

  walkToFt(lift, walker, [[19.0, 31.0], [18.0, 26.0], [18.0, 18.0]]);
  assert.equal(lift.isWalkerInside(), false);
  assert.ok(Math.abs(walker.position.y - 6.30) < 0.05, `expected F2 slab ~6.30, got ${walker.position.y}`);

  // 5. Walk back into lift on Second Floor -> press G -> ride all the way DOWN to Ground Floor (0.0 m) -> exit!
  walkToFt(lift, walker, [[18.0, 27.0], [19.0, 31.0], [19.0, 36.2]]);
  assert.equal(lift.isWalkerInside(), true);
  assert.equal(lift.handleKey('KeyG'), true);
  stepSim(lift, walker, 7.5);
  assert.equal(lift.currentFloor, 0);
  assert.equal(lift.state, 'idle');
  assert.ok(lift.getFloor(0).open > 0.99, 'Ground floor doors must open on return');
  assert.ok(Math.abs(walker.position.y - 0.02) < 0.04, `expected Ground cabin floor ~0.02, got ${walker.position.y}`);

  walkToFt(lift, walker, [[19.0, 31.0], [19.0, 27.0]]);
  assert.equal(lift.isWalkerInside(), false);

  // 6. Remote call test: send empty cabin to Floor 2, then call it from Floor 1 via interact() (F key)!
  lift.callTo(2);
  stepSim(lift, walker, 7.5);
  assert.equal(lift.currentFloor, 2);
  const [f1x, f1y] = lm(19.0, 30.8);
  walker.teleport(new THREE.Vector3(f1x, 3.25, -f1y));
  stepSim(lift, walker, 0.5);
  const eye1 = walker.eyePosition(new THREE.Vector3());
  const dir1 = new THREE.Vector3(dx, eye1.y - 0.1, -dy).sub(eye1).normalize();
  walker.yaw = Math.atan2(-dir1.x, -dir1.z);
  walker.pitch = Math.asin(dir1.y);
  assert.equal(lift.interact(), true, 'pressing F outside Floor 1 lift should call cabin from Floor 2');
  stepSim(lift, walker, 5.5);
  assert.equal(lift.currentFloor, 1);
  assert.ok(lift.getFloor(1).open > 0.99, 'called lift must open doors on Floor 1');

  lift.dispose();
});
