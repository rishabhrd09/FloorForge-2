import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { RealisticAvatar, REST, SEAT_CLEARANCE, seatedHipsHeight } from './bungalow-live/avatar.js';
import { DrivableCar } from './bungalow-live/drivable-car.js';
import { LawnCricketGame, pitchFurnitureNodes } from './bungalow-live/cricket.js';
import { solveTwoBoneIK, springDamper } from './bungalow-live/ik.js';
import { SeatManager } from './bungalow-live/seats.js';
import { PrivateColonyStreet } from './bungalow-live/colony-street.js';
import { LivingGardenAmbience } from './bungalow-live/living-garden.js';
import { WINDOW_STYLES, WindowThemeController } from './bungalow-live/window-themes.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const bp2Scene = JSON.parse(readFileSync(resolve(ROOT, 'examples/gallery/bungalow-part-2/scene.json'), 'utf8'));
const origScene = JSON.parse(readFileSync(resolve(ROOT, 'examples/gallery/bungalow/scene.json'), 'utf8'));

function stubViewer(data) {
  const root = new THREE.Group();
  const mats = new Map();
  const materials = {
    tileSize() { return 1; },
    descriptor() { return {}; },
    get(name) {
      if (!mats.has(name)) mats.set(name, new THREE.MeshStandardMaterial({ color: '#cccccc' }));
      return mats.get(name);
    },
  };
  const gate = { id: 'exterior-vehicle-gate', value: 0, goal: 0 };
  return {
    data,
    root,
    materials,
    meshes: [],
    gradeName: 'day',
    mode: 'walk',
    dirty: false,
    walker: { optionalBVHs: [], overlaps: () => false },
    openings: { items: [gate] },
    addBucket(b, parent = root) {
      const m = new THREE.Mesh(b.geometry, materials.get(b.material));
      m.userData = { bucket: b };
      parent.add(m);
      this.meshes.push(m);
      return m;
    },
    onStatus() {},
    onCarChange() {},
  };
}

test('bungalowInteractive opt-in flag is enabled ONLY on Bungalow Part 2, not original Bungalow', () => {
  assert.equal(Boolean(bp2Scene.bungalowInteractive?.enabled), true);
  assert.equal(Boolean(origScene.bungalowInteractive?.enabled), false);
});

test('RealisticAvatar builds anatomically proportioned rig and animates locomotion, driving, and cricket cleanly', () => {
  const av = new RealisticAvatar('nathan');
  av.setVisible(true);
  av.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(av.group);
  const height = box.max.y - box.min.y;
  assert.ok(height > 1.68 && height < 1.90, `Unexpected avatar height: ${height}`);
  assert.equal(av.eyes.length, 2);
  assert.equal(av.eyelids.length, 2);

  // Walking cycle advances smoothly with opposing limb phases
  for (let i = 0; i < 30; i++) {
    av.updateLocomotion(1 / 60, {
      position: { x: 0, y: 0, z: -i * 0.04 },
      yaw: 0,
      pitch: 0.1,
      velocity: { x: 0, y: 0, z: -2.4 },
      onGround: true,
      running: false,
    });
  }
  assert.ok(av.walkPhase > 1.0);
  assert.ok(Math.abs(av.legL.hip.rotation.x + av.legR.hip.rotation.x) < 0.25);

  // Verify true THREE.SkinnedMesh binding & valid bone weights across all 3 continuous body meshes
  // (30 bones: the original 20-bone body rig plus eyes, upper lids and three finger bones per hand)
  for (const sm of [av.teeMesh, av.bareBodyMesh, av.lowerMesh]) {
    assert.equal(sm.isSkinnedMesh, true);
    assert.equal(sm.skeleton.bones.length, 30);
  }

  // Seated drive with 2-bone steering wheel IK, car transition, all 5 sit postures & cricket swing/bowl
  av.updateSeatedDrive(1 / 60, 0.35, 8.0, 1.2, 0.5, {
    left: new THREE.Vector3(-0.14, 1.15, -0.36),
    right: new THREE.Vector3(0.14, 1.15, -0.36),
  });
  assert.ok(Number.isFinite(av.armL.shoulder.quaternion.x) && av.legL.hip.rotation.x > 1.0);

  av.updateCarTransition(1 / 60, { phase: 'enter', t: 0.45, handleWorld: new THREE.Vector3(-0.35, 1.05, -0.25) });
  assert.ok(Number.isFinite(av.hips.position.y));

  for (const style of ['chair', 'sofa', 'bed', 'swing', 'lawn']) {
    av.updateSeatedRelax(1 / 60, { style, blend: 1, swingAngle: 0.12 });
    assert.ok(Number.isFinite(av.hips.position.y) && av.legL.hip.rotation.x > 1.0, `Bad sit pose for ${style}`);
  }

  av.updateCricketBat(1 / 60, { swingProgress: 0.5, shotDir: 0.4, loft: 0.8 });
  assert.ok(Number.isFinite(av.spine.rotation.y));

  av.updateCricketBowl(1 / 60, { phase: 0.75, runSpeed: 4.2 });
  assert.ok(Number.isFinite(av.armR.shoulder.rotation.x));
  av.dispose();
});

test('Sculpted avatar asset: realistic height, healthy proportions, sound skinning and IK-ready rest pose', () => {
  const av = new RealisticAvatar('nathan');
  av.setVisible(true);
  av.group.updateMatrixWorld(true);

  // Height 1.78-1.80 m in shoes, soles on y = 0
  assert.ok(REST.crownY > 1.775 && REST.crownY < 1.805, `crown ${REST.crownY}`);
  const box = new THREE.Box3();
  for (const m of Object.values(av.meshes)) box.union(m.geometry.boundingBox);
  assert.ok(Math.abs(box.min.y) < 0.004, `soles at ${box.min.y}`);
  assert.ok(Math.abs(box.max.y - REST.crownY) < 0.05);

  // Real sculpted topology rather than deformed primitives: dense skin, dedicated face parts
  assert.ok(av.skinMesh.geometry.attributes.position.count > 20000);
  for (const part of ['skin.skin', 'skin.sock', 'shirt.shirt', 'shirt.shirtTrim', 'joggers', 'eyes', 'lashes', 'hairShells',
    'shoes.shoeUpper', 'shoes.shoeSole']) {
    assert.ok(av.meshes[part]?.isSkinnedMesh, `missing skinned part ${part}`);
  }
  assert.ok(av.skinMesh.geometry.attributes.uv, 'skin needs UVs for the painted albedo');

  // Healthy athletic build, not a stick figure
  const half = (mesh, yLo, yHi, axis) => {
    const p = mesh.geometry.attributes.position;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y < yLo || y > yHi) continue;
      const v = axis === 'x' ? p.getX(i) : p.getZ(i);
      lo = Math.min(lo, v); hi = Math.max(hi, v);
    }
    return hi - lo;
  };
  const shoulderY = av.armL.shoulder.getWorldPosition(new THREE.Vector3()).y;
  const shoulderWidth = half(av.teeMesh, shoulderY - 0.06, shoulderY + 0.03, 'x');
  assert.ok(shoulderWidth > 0.46 && shoulderWidth < 0.62, `shoulder width ${shoulderWidth}`);
  assert.ok(REST.thighRadius > 0.085 && REST.thighRadius < 0.125, `thigh radius ${REST.thighRadius}`);
  const kneeY = REST.hipY - REST.thighLen;
  const calfDepth = half(av.lowerMesh, kneeY - 0.20, kneeY - 0.10, 'z');
  assert.ok(calfDepth > 0.12, `calf/trouser depth ${calfDepth}`);
  assert.ok(Math.abs(REST.thighLen - REST.shinLen) < 0.06 && REST.thighLen > 0.40);
  assert.ok(REST.uArmLen > 0.24 && REST.fArmLen > 0.23);

  // Skin integrity: weights normalised, indices in range, on every mesh
  for (const [name, m] of Object.entries(av.meshes)) {
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i += 7) {
      const sum = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
      assert.ok(Math.abs(sum - 1) < 0.02, `${name} weight sum ${sum}`);
      assert.ok(Math.max(si.getX(i), si.getY(i), si.getZ(i), si.getW(i)) < 30);
    }
  }

  // Rest pose is axis aligned for the analytical IK: limb children sit straight below their parents
  for (const limb of [av.armL, av.armR]) {
    assert.ok(Math.hypot(limb.elbow.position.x, limb.elbow.position.z) < 1e-4);
    assert.ok(Math.hypot(limb.wrist.position.x, limb.wrist.position.z) < 1e-4);
  }
  for (const leg of [av.legL, av.legR]) {
    assert.ok(Math.hypot(leg.knee.position.x, leg.knee.position.z) < 1e-4);
    assert.ok(Math.hypot(leg.ankle.position.x, leg.ankle.position.z) < 1e-4);
  }
  // Handedness: armL / legL are on -X with the character facing -Z, eyes look forward
  assert.ok(av.armL.shoulder.getWorldPosition(new THREE.Vector3()).x < -0.15);
  assert.ok(av.armR.shoulder.getWorldPosition(new THREE.Vector3()).x > 0.15);
  assert.ok(av.eyes[0].getWorldPosition(new THREE.Vector3()).z < -0.08);
  assert.ok(av.armR.socket.parent === av.armR.wrist, 'bat socket must ride the right hand');

  // Gripping closes the fingers towards the palm, and arm IK keeps the biceps facing forward
  const tipBefore = av.armR.fingers.mid.getWorldPosition(new THREE.Vector3());
  av.setGrip(1);
  av.group.updateMatrixWorld(true);
  const tipAfter = av.armR.fingers.mid.getWorldPosition(new THREE.Vector3());
  assert.ok(tipAfter.x < tipBefore.x - 0.01, 'right-hand fingers should curl towards the palm (-X)');
  av._zeroJoints();
  av.group.position.set(0, 0, 0);
  av.group.rotation.set(0, 0, 0);
  const reach = av.armR.shoulder.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -0.15, -0.38));
  av.applyTwoBoneIKWorld(av.armR.shoulder, av.armR.elbow, REST.uArmLen, REST.fArmLen, reach, new THREE.Vector3(0.6, -0.5, 0.6).normalize(), 1);
  av.group.updateMatrixWorld(true);
  assert.ok(av.armR.wrist.getWorldPosition(new THREE.Vector3()).distanceTo(reach) < 0.01, 'arm IK reaches its target');
  const bicepsFront = new THREE.Vector3(0, 0, -1).applyQuaternion(av.armR.shoulder.getWorldQuaternion(new THREE.Quaternion()));
  assert.ok(bicepsFront.z < 0, 'upper arm must not be twisted backwards by the elbow pole');

  // First-person (in-car driver view) hides only what would sit in front of the lens
  av.setFirstPerson(true);
  assert.equal(av.meshes.hairShells.visible, false);
  assert.equal(av.meshes.eyes.visible, false);
  assert.equal(av.skinMesh.visible, true, 'arms and hands stay visible on the wheel');
  av.setFirstPerson(false);
  assert.equal(av.meshes.hairShells.visible, true);

  // Blink drives the upper-lid bones
  av.blinkTimer = 0;
  av._updateBlink(0.05);
  assert.ok(Math.abs(av.eyelids[0].rotation.x) > 0.05);

  const companion = new RealisticAvatar('companion');
  assert.equal(companion.skeleton.bones.length, 30);
  companion.dispose();
  av.dispose();
});

test('Seated poses rest the thighs on top of the seat surface with zero cushion clipping', () => {
  const av = new RealisticAvatar('nathan');
  av.setVisible(true);
  const lowestThighPoint = () => {
    // underside of the thigh capsule between hip and knee, in avatar space
    av.group.updateMatrixWorld(true);
    let low = Infinity;
    for (const leg of [av.legL, av.legR]) {
      const hip = leg.hip.getWorldPosition(new THREE.Vector3());
      const knee = leg.knee.getWorldPosition(new THREE.Vector3());
      // only the part of the thigh that lies over the seat (rear two thirds)
      const mid = hip.clone().lerp(knee, 0.66);
      low = Math.min(low, hip.y - REST.thighRadius, mid.y - REST.thighRadius);
    }
    return low;
  };
  // The veranda jhoola cushion top is 0.62 m; the old rig put the hip centre at 0.58 m, inside it.
  for (const [style, seatTop] of [['swing', 0.62], ['sofa', 0.44], ['chair', 0.45], ['bed', 0.52], ['lawn', 0]]) {
    av.updateSeatedRelax(1 / 60, { style, blend: 1, seatTop });
    const hipJointY = av.legL.hip.getWorldPosition(new THREE.Vector3()).y;
    assert.ok(Math.abs(hipJointY - (seatTop + REST.thighRadius + SEAT_CLEARANCE)) < 1e-3, `${style}: hip joint ${hipJointY}`);
    assert.ok(Math.abs(av.hips.position.y - seatedHipsHeight(seatTop)) < 1e-6);
    if (style !== 'lawn') {
      const low = lowestThighPoint();
      assert.ok(low >= seatTop - 0.035, `${style}: thigh underside ${low} cuts into seat top ${seatTop}`);
    }
  }
  av.dispose();

  // SeatManager measures the real surface by raycast and falls back to catalogue heights headless
  const viewer = stubViewer(bp2Scene);
  const sm = new SeatManager(viewer);
  const jhoola = sm.seats.find((s) => s.id === 'g-verandah/jhoola');
  assert.ok(Math.abs(sm.measureSeatTop(jhoola) - 0.62) < 1e-6, 'headless fallback for the jhoola cushion top');
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.9), new THREE.MeshBasicMaterial());
  const sofa = sm.seats.find((s) => s.id === 'g-drawing/sofa');
  cushion.position.set(sofa.position.x, sofa.position.y + 0.37, sofa.position.z);
  cushion.updateMatrixWorld(true);
  viewer.meshes.push(cushion);
  assert.ok(Math.abs(sm.measureSeatTop(sofa) - 0.42) < 1e-3, 'raycast finds the cushion top');
  assert.equal(sofa.seatTopMeasured, true);
  assert.equal(sm.measureSeatTop(sm.makeGroundSeat(new THREE.Vector3(12, -0.588, 7), 0)), 0);
});

test('Analytical two-bone IK solves exact Law-of-Cosines joint lengths and springDamper converges smoothly', () => {
  const root = new THREE.Vector3(0, 0.90, 0);
  const target = new THREE.Vector3(0, 0.18, -0.10);
  const pole = new THREE.Vector3(0, 0, -1);
  const lenA = 0.45, lenB = 0.43;
  const ik = solveTwoBoneIK(root, target, pole, lenA, lenB);
  assert.ok(Math.abs(ik.mid.distanceTo(root) - lenA) < 1e-4);
  assert.ok(Math.abs(ik.end.distanceTo(ik.mid) - lenB) < 1e-4);
  assert.ok(ik.end.distanceTo(target) < 1e-4);

  let s = { value: 0, velocity: 0 };
  for (let i = 0; i < 90; i++) s = springDamper(s.value, s.velocity, 1.0, 0.12, 1 / 60);
  assert.ok(Math.abs(s.value - 1.0) < 0.005);
});

test('SeatManager indexes veranda swing, sofas, beds, chairs & outdoor seats plus dynamic lawn sit', () => {
  const viewer = stubViewer(bp2Scene);
  const sm = new SeatManager(viewer);
  const ids = new Set(sm.seats.map((s) => s.id));
  assert.ok(ids.has('g-verandah/jhoola'), 'Missing front veranda swing seat');
  assert.ok(ids.has('g-drawing/sofa'), 'Missing drawing hall sofa seat');
  assert.ok(ids.has('g-master/bed'), 'Missing master bedroom bed seat');
  assert.ok(ids.has('g-verandah/lounge-chair-1'), 'Missing veranda lounge chair seat');
  assert.ok(ids.has('outdoor/lawn-chairs'), 'Missing front lawn chair seat');
  assert.ok(ids.has('outdoor/west-swing'), 'Missing west garden swing seat');
  const groundSeat = sm.makeGroundSeat(new THREE.Vector3(12.0, -0.588, 7.0), 0.5);
  assert.equal(groundSeat.style, 'lawn');
  assert.equal(groundSeat.label, 'Front Lawn');
});

test('PrivateColonyStreet builds exterior neighbor villas & walkable avenue and restores context on dispose', () => {
  const viewer = stubViewer(bp2Scene);
  viewer.context = new THREE.Group();
  viewer.context.visible = true;
  const colony = new PrivateColonyStreet(viewer);
  assert.equal(viewer.context.visible, false, 'Generic placeholder context should hide while private colony is mounted');
  assert.ok(colony.meshes.length >= 10, 'Expected batched colony villa & street meshes');
  assert.ok(colony.walkBVH, 'Expected walkable colony road/footpath BVH');
  colony.dispose();
  assert.equal(viewer.context.visible, true, 'Original context visibility must restore on dispose');
});

test('DrivableCar separates 4 spinning/steering wheels, drives through auto-opening gate, and exits safely', () => {
  const viewer = stubViewer(bp2Scene);
  const carNodes = bp2Scene.nodes.filter((n) => n.owner === 'parked-car');
  const car = new DrivableCar(viewer, carNodes, bp2Scene.bungalowInteractive.car);

  // All 4 wheels + chassis populated from authored Škoda Kylaq nodes
  assert.ok(car.chassisGroup.children.length > 0);
  for (const k of ['fl', 'fr', 'rl', 'rr']) {
    assert.ok(car.wheels[k].spinGroup.children.length > 0, `Wheel ${k} has no meshes`);
  }

  const startZ = car.position.z;
  car.setEngine(true);
  // Drive straight south down driveway toward the main car gate
  for (let i = 0; i < 120; i++) {
    car.update(1 / 60, { throttle: 1, steer: 0, handbrake: false });
  }
  assert.ok(car.position.z > startZ + 3.0, 'Car did not accelerate south down driveway');
  assert.ok(car.wheelSpin > 8.0, 'Wheels did not spin proportionally to forward travel');

  // Approach gate triggers automatic opening and lets car cruise onto the middle of the south street!
  const gate = viewer.openings.items[0];
  for (let i = 0; i < 180; i++) {
    car.update(1 / 60, { throttle: 0.7, steer: 0, handbrake: false });
    if (gate.goal === 1) gate.value = Math.min(1, gate.value + 0.05);
    if (car.position.z > 17.5) break;
  }
  assert.equal(gate.goal, 1, 'Main car gate did not auto-open when car approached');
  assert.ok(car.position.z > 16.0, `Car should drive cleanly out onto the street, got z=${car.position.z}`);

  // Steering turns front wheels and turns cleanly east along the wide neighborhood street!
  const yawBefore = car.yaw;
  for (let i = 0; i < 45; i++) {
    car.update(1 / 60, { throttle: 0.7, steer: 1, handbrake: false });
  }
  assert.ok(car.wheels.fl.steerGroup.rotation.y > 0.15, 'Front-left wheel did not steer');
  assert.ok(car.yaw > yawBefore + 0.12, `Car heading did not turn under Ackermann steering (yaw=${car.yaw})`);

  // Safe exit point lies outside car body beside the door
  const exit = car.exitPosition();
  const distFromCenter = Math.hypot(exit.x - car.position.x, exit.z - car.position.z);
  assert.ok(distFromCenter > 1.2 && distFromCenter < 3.0);

  car.resetToDriveway();
  assert.ok(car.position.distanceTo(car.spawnThree) < 1e-4);
  car.dispose();
});

test('LawnCricketGame places pitch on front lawn, simulates real delivery physics, batting hits, and bowled wickets', () => {
  const viewer = stubViewer(bp2Scene);
  const player = new RealisticAvatar('nathan');
  const game = new LawnCricketGame(viewer, player, bp2Scene.bungalowInteractive.cricket);

  game.enter('batting');
  assert.equal(game.active, true);
  assert.equal(game.group.visible, true);

  // Verify pitch stumps lie cleanly inside Bungalow Part 2 front-lawn (x: 4.63..21.33, y_scene: -11.09..-3.33)
  for (const pt of [game.batterStumpsPos, game.bowlerStumpsPos]) {
    const sx = pt.x, sy = -pt.z;
    assert.ok(sx > 5.0 && sx < 20.5 && sy > -10.8 && sy < -3.6, `Stumps outside front lawn: (${sx}, ${sy})`);
  }

  // Test real bowled / flight physics with timed bat swing
  game.setDeliveryMode('fast');
  game.startDelivery();
  assert.equal(game.phase, 'runup');

  let struck = false;
  for (let i = 0; i < 240; i++) {
    if (game.phase === 'flight' && !game.swinging) {
      const dist = game.ballPos.clone().sub(game.batterPos).dot(game.toBowler);
      if (dist < 1.35 && dist > 0.25) {
        game.triggerSwing(0.15, true);
      }
    }
    game.update(1 / 60);
    if (game.ballHit) struck = true;
    if (game.phase === 'resolved') break;
  }
  assert.equal(struck, true, 'Timed bat swing should make clean contact with incoming delivery');
  assert.equal(game.score.balls, 1);

  // Test clean BOWLED stump-shattering physics on a straight yorker with no swing
  game.resetMatch();
  game.setDeliveryMode('yorker');
  game.startDelivery();
  game.aimX = 0.0; // dead on middle stump!
  game._updateBounceMarker();
  for (let i = 0; i < 220; i++) {
    game.update(1 / 60);
    if (game.phase === 'resolved') break;
  }
  assert.equal(game.score.wickets, 1, 'Unplayed straight yorker should shatter stumps (BOWLED)');
  assert.equal(game.lastBadge, 'BOWLED!');
  assert.ok(game.batterWickets.bails.every((b) => b.knocked), 'Bails should fly off stumps when bowled');

  game.leave();
  assert.equal(game.group.visible, false);
  game.dispose();
  player.dispose();
});

test('Lawn cricket: full-lawn 12 m strip, deliveries land on their marker, fixed broadcast cameras, cleared pitch', () => {
  const viewer = stubViewer(bp2Scene);
  viewer.pitchFurniture = new THREE.Group();
  const player = new RealisticAvatar('nathan');
  const game = new LawnCricketGame(viewer, player, bp2Scene.bungalowInteractive.cricket);
  assert.ok(game.pitchLen >= 11.5, `pitch should span the lawn, got ${game.pitchLen.toFixed(2)} m`);

  // Everyone, including the bowler at the top of the run-up, stays inside the boundary rope
  const B = game.boundary;
  for (const p of [game.batterPos, game.bowlerCreasePos, game.bowlerRunupStart, game.batterStumpsPos, game.bowlerStumpsPos]) {
    assert.ok(p.x > B.minX + 0.3 && p.x < B.maxX - 0.3 && -p.z > B.minY + 0.3 && -p.z < B.maxY - 0.3, `off the lawn: ${p.x}, ${-p.z}`);
  }

  // Garden furniture on the strip is lifted off the pitch for the match and returned afterwards
  const loose = pitchFurnitureNodes(bp2Scene);
  assert.ok(loose.length > 0 && loose.every((n) => n.role === 'outdoor-furniture'));
  assert.equal(pitchFurnitureNodes(origScene).length, 0, 'original Bungalow must keep every node in its static scene');
  game.enter('batting');
  assert.equal(viewer.pitchFurniture.visible, false);

  // A delivery pitches where it was aimed (within the swing and drag allowance) for every type
  for (const kind of ['fast', 'spin', 'yorker']) {
    game.setDeliveryMode(kind);
    game.startDelivery();
    let landed = null;
    for (let i = 0; i < 400 && !landed; i++) {
      game.update(1 / 120);
      if (game.ballBounced) landed = game.ballPos.clone();
      if (game.phase === 'resolved') break;
    }
    assert.ok(landed, `${kind}: ball never pitched`);
    const miss = Math.hypot(landed.x - game.bounceMarker.position.x, landed.z - game.bounceMarker.position.z);
    assert.ok(miss < 0.75, `${kind}: pitched ${miss.toFixed(2)} m from the marker`);
    for (let i = 0; i < 500 && game.phase !== 'resolved'; i++) game.update(1 / 60);
  }
  assert.equal(game.overLog.length, 3, 'each ball is logged for the over summary');
  assert.equal(game.overText().split(' ').length, 3);

  // Batting camera: fixed behind the stumps on the pitch axis, raised, long lens, looking down the pitch
  game.resetMatch();
  const pos = new THREE.Vector3(), look = new THREE.Vector3();
  game.cameraPose(pos, look);
  const behind = pos.clone().sub(game.batterStumpsPos).dot(game.toBatter);
  assert.ok(behind > 4.5 && behind < 8, `camera ${behind.toFixed(2)} m behind the stumps`);
  assert.ok(Math.abs(pos.clone().sub(game.batterStumpsPos).dot(game.pitchRight)) < 0.8, 'camera sits on the pitch axis');
  assert.ok(pos.y - game.groundY > 2.6, 'camera is raised above the batter');
  assert.ok(look.clone().sub(game.batterStumpsPos).dot(game.toBowler) > 3, 'camera looks down the pitch');
  assert.ok(game.cameraFov() <= 40, 'set-piece view uses a long lens');
  const again = new THREE.Vector3();
  game.cameraPose(again, look);
  assert.ok(again.distanceTo(pos) < 1e-9, 'camera pose does not drift between calls');

  game.setRole('bowling');
  game.cameraPose(pos, look);
  assert.ok(pos.clone().sub(game.bowlerStumpsPos).dot(game.toBowler) > 1, 'bowling camera sits behind the bowler\'s stumps');
  assert.ok(-pos.z > -11.5 && pos.x < 22.6, 'bowling camera stays inside the east boundary wall');

  game.leave();
  assert.equal(viewer.pitchFurniture.visible, true);
  game.dispose();
  player.dispose();
});

test('Hands: seated palms lie flat on the thighs, driving fists wrap the rim, first-person hides the head', () => {
  const av = new RealisticAvatar('nathan');
  const holder = new THREE.Group();
  holder.add(av.group);
  for (const style of ['swing', 'chair', 'sofa']) {
    for (let i = 0; i < 3; i++) av.updateSeatedRelax(1 / 60, { style, blend: 1 });
    holder.updateMatrixWorld(true);
    for (const [arm, leg, side] of [[av.armL, av.legL, -1], [av.armR, av.legR, 1]]) {
      const wrist = arm.wrist.getWorldPosition(new THREE.Vector3());
      const hip = leg.hip.getWorldPosition(new THREE.Vector3());
      const knee = leg.knee.getWorldPosition(new THREE.Vector3());
      // wrist sits over the thigh, between hip and knee, just above its upper surface
      const t = wrist.clone().sub(hip).dot(knee.clone().sub(hip)) / knee.distanceToSquared(hip);
      assert.ok(t > 0.2 && t < 0.75, `${style}: wrist at ${t.toFixed(2)} of the thigh`);
      const lift = wrist.y - (hip.y + (knee.y - hip.y) * t);
      assert.ok(lift > REST.thighRadius * 0.9 && lift < REST.thighRadius + 0.09, `${style}: wrist ${lift.toFixed(3)} m above the thigh axis`);
      // palm faces down, fingers run forward towards the knee
      const q = arm.wrist.getWorldQuaternion(new THREE.Quaternion());
      const palm = new THREE.Vector3(-side, 0, 0).applyQuaternion(q);
      const fingers = new THREE.Vector3(0, -1, 0).applyQuaternion(q);
      assert.ok(palm.y < -0.8, `${style}: palm should face down, normal y=${palm.y.toFixed(2)}`);
      assert.ok(fingers.dot(knee.clone().sub(hip).normalize()) > 0.85, `${style}: fingers should point along the thigh`);
    }
  }

  // Driving: palm turned in towards the hub, wrist on the driver's side of the rim
  const center = new THREE.Vector3(0, 1.15, -0.45), axis = new THREE.Vector3(0, 0, 1);
  const targets = { left: new THREE.Vector3(-0.139, 1.15, -0.45), right: new THREE.Vector3(0.139, 1.15, -0.45), center, axis };
  av.updateSeatedDrive(1 / 60, 0, 0, 0, 0, targets);
  holder.updateMatrixWorld(true);
  for (const [arm, side, rim] of [[av.armL, -1, targets.left], [av.armR, 1, targets.right]]) {
    const wrist = arm.wrist.getWorldPosition(new THREE.Vector3());
    assert.ok(wrist.z > rim.z + 0.03 && wrist.distanceTo(rim) < 0.13, 'wrist is just behind the rim');
    const palm = new THREE.Vector3(-side, 0, 0).applyQuaternion(arm.wrist.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(palm.x * -side > 0.8, 'palm faces the wheel hub');
  }

  av.setFirstPerson(true);
  assert.ok(av.head.scale.x < 0.01, 'head collapses out of the first-person camera');
  av.setFirstPerson(false);
  assert.equal(av.head.scale.x, 1);
  av.dispose();
});

test('Steering wheel: turns the same way as the car and carries the hands with it', () => {
  const viewer = stubViewer(bp2Scene);
  const carNodes = bp2Scene.nodes.filter((n) => n.owner === 'parked-car');
  const car = new DrivableCar(viewer, carNodes, bp2Scene.bungalowInteractive.car);
  const local = (p) => car.chassisGroup.worldToLocal(p.clone());
  const rest = car.getSteeringWheelTargets();
  const restL = local(rest.left), restR = local(rest.right);
  // chassis-local +X is the driver's left when facing the car's front (+Z)
  assert.ok(restL.x > restR.x, 'Left hand should be on the +X side of the wheel');

  car.steer = 0.4;                    // + = steer left
  car.syncTransform();
  // Left turn = anticlockwise from the driver's seat = negative turn about chassis +Z
  assert.ok(car.steeringSpin.rotation.z < -0.5, 'Wheel must turn anticlockwise for a left turn');
  let t = car.getSteeringWheelTargets();
  assert.ok(local(t.left).y < restL.y - 0.03, 'Left hand should drop on a left turn');
  assert.ok(local(t.right).y > restR.y + 0.03, 'Right hand should rise on a left turn');

  car.steer = -0.4;                   // steer right
  car.syncTransform();
  assert.ok(car.steeringSpin.rotation.z > 0.5, 'Wheel must turn clockwise for a right turn');
  t = car.getSteeringWheelTargets();
  assert.ok(local(t.left).y > restL.y + 0.03, 'Left hand should rise on a right turn');
  assert.ok(local(t.right).y < restR.y - 0.03, 'Right hand should drop on a right turn');

  // The fixed authored wheel is gone and the cabin lid is open over the seats
  const body = carNodes.find((n) => n.id === 'parked-car-body');
  assert.ok(body && bp2Scene.assets[body.asset].closed !== false, 'Shared scene asset must stay untouched');
  car.dispose();
});

test('LivingGardenAmbience activates real wind gusts, animates butterflies/leaves/birds, and restores uniforms on dispose', () => {
  const viewer = stubViewer(bp2Scene);
  viewer.vegetation = {
    uniforms: {
      ffRealWind: { value: 0 },
      ffWind: { value: 1 },
      ffWindDir: { value: new THREE.Vector2(0.84, 0.54) },
      ffActorPos: { value: new THREE.Vector4(0, -999, 0, 0) },
    },
  };
  const lg = new LivingGardenAmbience(viewer);
  assert.equal(viewer.vegetation.uniforms.ffRealWind.value, 1.0);
  assert.ok(lg.butterflies.length >= 5);
  assert.ok(lg.leaves.length >= 20);
  assert.ok(lg.birds.length >= 2);

  lg.update(0.016, 1.0, new THREE.Vector3(-2.0, -0.55, -1.0));
  const bx0 = lg.butterflies[0].root.position.x;
  const w0 = viewer.vegetation.uniforms.ffWind.value;
  assert.equal(viewer.vegetation.uniforms.ffActorPos.value.w, 0.85);

  lg.update(0.016, 4.2, null);
  assert.notEqual(lg.butterflies[0].root.position.x, bx0);
  assert.notEqual(viewer.vegetation.uniforms.ffWind.value, w0);
  assert.equal(viewer.vegetation.uniforms.ffActorPos.value.w, 0);

  lg.dispose();
  assert.equal(viewer.vegetation.uniforms.ffRealWind.value, 0);
  assert.equal(viewer.vegetation.uniforms.ffWind.value, 1);
});

test('WindowThemeController switches all bungalow windows cleanly between Heritage, Tirumala Blue, and Vintage Blue', () => {
  const viewer = stubViewer(bp2Scene);
  viewer.heritageWindowsGroup = new THREE.Group();
  viewer.root.add(viewer.heritageWindowsGroup);
  const winPart = new THREE.Group();
  const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#333333' }));
  doorMesh.userData.bucket = { material: 'hb-steel-window' };
  const doorPart = new THREE.Group();
  doorPart.add(doorMesh);
  viewer.openings = {
    items: [
      { id: 'g-drawing-front-1', kind: 'window', parts: [{ group: winPart }] },
      { id: 'f-stair-terrace/leaf-left', kind: 'glazed', parts: [{ group: doorPart }] },
    ],
  };

  const panoramic = bp2Scene.bungalowInteractive.panoramic;
  assert.ok(panoramic && Array.isArray(panoramic.windows) && panoramic.windows.length === 21, 'Expected 19 panoramic windows + 2 glazed terrace doors');
  assert.equal(panoramic.heritageWindowIds.length, 26, 'All 26 heritage windows preserved for lossless restore');
  const wt = new WindowThemeController(viewer, panoramic);
  assert.equal(wt.style, 'heritage');
  assert.equal(wt.panoramicWallsGroup.visible, false);
  assert.equal(wt.themeGroups['tirumala-blue'].visible, false);
  assert.equal(wt.themeGroups['vintage-blue'].visible, false);

  assert.equal(wt.setStyle('tirumala-blue'), true);
  assert.equal(viewer.heritageWindowsGroup.visible, false);
  assert.equal(winPart.visible, false);
  assert.equal(wt.panoramicWallsGroup.visible, true);
  assert.equal(wt.themeGroups['tirumala-blue'].visible, true);
  assert.equal(wt.themeGroups['vintage-blue'].visible, false);
  assert.equal(doorMesh.material, wt.materials.tirumalaFrame);

  assert.equal(wt.cycleStyle(), 'vintage-blue');
  assert.equal(wt.panoramicWallsGroup.visible, true);
  assert.equal(wt.themeGroups['tirumala-blue'].visible, false);
  assert.equal(wt.themeGroups['vintage-blue'].visible, true);
  assert.equal(doorMesh.material, wt.materials.vintageFrame);

  assert.equal(wt.cycleStyle(), 'heritage');
  assert.equal(viewer.heritageWindowsGroup.visible, true);
  assert.equal(winPart.visible, true);
  assert.equal(wt.panoramicWallsGroup.visible, false);
  assert.equal(wt.themeGroups['vintage-blue'].visible, false);
  assert.notEqual(doorMesh.material, wt.materials.vintageFrame);
  assert.equal(WINDOW_STYLES.length, 3);

  wt.dispose();
});
