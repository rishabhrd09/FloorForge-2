import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { buildSpecies } from './plant-builders.js';
import { GRADES } from './environment.js';
import { createTerrainSampler } from './lake-city/terrain.js';
import { DrivableActiva } from './lake-city/activa.js';
import { LakeCityController } from './lake-city/index.js';
import { RealisticAvatar } from './bungalow-live/avatar.js';
import { s2t } from './lake-city/geo.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const cityScene = JSON.parse(readFileSync(resolve(ROOT, 'examples/gallery/bungalow-lake-city/scene.json'), 'utf8'));
const bp2Scene = JSON.parse(readFileSync(resolve(ROOT, 'examples/gallery/bungalow-part-2/scene.json'), 'utf8'));
const origScene = JSON.parse(readFileSync(resolve(ROOT, 'examples/gallery/bungalow/scene.json'), 'utf8'));
const spec = cityScene.lakeCityWorld;

function assertFiniteGeo(geo, label) {
  const pos = geo?.attributes?.position;
  assert.ok(pos && pos.count > 0, `Empty geometry for ${label}`);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(
      Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
      `Non-finite vertex in ${label} at ${i}`,
    );
  }
}

function makeStubViewer(data) {
  const root = new THREE.Group();
  const context = new THREE.Group();
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial());
  const camera = new THREE.PerspectiveCamera(48, 1.6, 0.1, 1500);
  const controls = {
    maxDistance: 160,
    target: new THREE.Vector3(),
    update() {},
  };
  const walker = {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    onGround: true,
    optionalBVHs: [],
    bounds: new THREE.Box3(new THREE.Vector3(-20, -2, -30), new THREE.Vector3(30, 12, 20)),
    teleport(pos, yaw = 0, pitch = 0) {
      this.position.copy(pos);
      this.yaw = yaw;
      this.pitch = pitch;
    },
    update() {},
  };
  const mats = new Map();
  return {
    data,
    root,
    context,
    groundMesh,
    camera,
    controls,
    walker,
    canvas: null,
    renderer: null,
    scene: new THREE.Scene(),
    sun: new THREE.DirectionalLight('#ffffff', 2),
    gradeName: 'day',
    mode: 'solid',
    time: 0,
    paused: true,
    dirty: false,
    synth: null,
    vegetation: null,
    materials: {
      get(name) {
        if (!mats.has(name)) mats.set(name, new THREE.MeshStandardMaterial({ color: '#a06050', roughness: 0.78 }));
        return mats.get(name);
      },
      loaded: mats,
    },
    setGrade(g) { this.gradeName = g; },
    setMode(m) { this.mode = m; },
    leaveWalk() { this.mode = 'solid'; },
    applyVisibility() {},
    updateLights() {},
    onStatus() {},
    onModeChange() {},
  };
}

test('lakeCityWorld opt-in isolation: enabled ONLY on bungalow-lake-city', () => {
  assert.equal(Boolean(cityScene.lakeCityWorld?.enabled), true);
  assert.equal(Boolean(cityScene.bungalowInteractive?.enabled), false);
  assert.equal(Boolean(bp2Scene.lakeCityWorld?.enabled), false);
  assert.equal(Boolean(origScene.lakeCityWorld?.enabled), false);
  assert.ok(GRADES.sunset, 'sunset (Santorini Alpenglow) lighting grade exists');
  assert.ok(GRADES.aurora, 'aurora (Norway / Iceland Northern Lights) lighting grade exists');
  for (const k of ['day', 'golden', 'dusk', 'night', 'overcast']) {
    assert.ok(GRADES[k], `Existing grade ${k} preserved`);
  }
});

test('all 9 additive botanical species produce valid non-empty finite geometries', () => {
  const newSpecies = [
    'italian_cypress',
    'weeping_willow',
    'sakura_blossom',
    'bamboo_stalk',
    'bougainvillea_cascade',
    'ivy_curtain',
    'cloud_olive',
    'cycad_palm',
    'variegated_bush',
  ];
  for (const sp of newSpecies) {
    const built = buildSpecies(sp, 2026, {});
    const geos = Object.values(built?.parts || {}).filter(Boolean);
    assert.ok(geos.length > 0, `No geometry returned for species ${sp}`);
    for (let i = 0; i < geos.length; i++) {
      assertFiniteGeo(geos[i], `${sp}[${i}]`);
      geos[i].dispose();
    }
  }
});

test('createTerrainSampler yields finite heights with carved lake & ponds below waterZ', () => {
  const sampler = createTerrainSampler(spec);
  const wz = spec.lake.waterZ;

  // Hero plot sits flat at GROUND_Z (-0.60)
  const hHero = sampler.heightAt(7.5, 4.0);
  assert.ok(Math.abs(hHero - spec.groundZ) < 0.05, `Hero plot height ${hHero} != ${spec.groundZ}`);

  // Deep Lago Sereno basin sits well below waterZ (away from Isola dei Fiori around x=10,y=-76)
  const hLake = sampler.heightAt(-35, -76);
  assert.ok(Number.isFinite(hLake) && hLake < wz - 0.8, `Lake basin not recessed: ${hLake} vs ${wz}`);
  assert.equal(sampler.isWater(-35, -76), true);

  // Island Isola dei Fiori rises cleanly above waterZ
  const hIsland = sampler.heightAt(10, -76);
  assert.ok(Number.isFinite(hIsland) && hIsland > wz + 0.5, `Island not above water: ${hIsland}`);

  // Every major and pocket pond center is recessed below its own water surface level
  for (const pond of [...spec.majorPonds, ...spec.pocketPonds]) {
    const [cx, cy] = pond.center;
    const pwz = pond.waterZ ?? wz;
    const hp = sampler.heightAt(cx, cy);
    assert.ok(Number.isFinite(hp) && hp < pwz - 0.15, `Pond ${pond.id} center height ${hp} >= ${pwz}`);
  }

  // Extended twin lakes (Lago Thun, Lago Brienz · Bhojtal, Surya Sarovar) & Aare River channels carved below waterZ
  for (const [label, tx, ty] of [
    ['lago-thun', -254, -82],
    ['lago-brienz-bhojtal', 256, -64],
    ['surya-sarovar', 0, -246],
    ['aare-west-reach', -162, -78],
    ['aare-east-reach', 164, -48],
    ['aare-south-channel', -18, -184],
  ]) {
    const hz = sampler.heightAt(tx, ty);
    assert.ok(Number.isFinite(hz) && hz < wz - 0.8, `${label} not carved below waterZ: ${hz} vs ${wz}`);
    assert.equal(sampler.isWater(tx, ty), true, `${label} should report isWater=true`);
  }

  // Broad grid check for NaN/Infinity across expanded valley
  for (let x = -340; x <= 340; x += 40) {
    for (let y = -320; y <= 220; y += 40) {
      assert.ok(Number.isFinite(sampler.heightAt(x, y)), `Non-finite terrain height at (${x},${y})`);
    }
  }
});

test('DrivableActiva builds, switches colors, rides, banks, poses rider with 2-bone IK & respects safety bounds', () => {
  const sampler = createTerrainSampler(spec);
  const viewer = makeStubViewer(cityScene);
  const activa = new DrivableActiva(viewer, spec, sampler);

  // Paint swatches switch cleanly
  const colors = activa.getColorOptions();
  assert.ok(colors.length >= 4);
  for (const c of colors) {
    activa.setColor(c.id);
    assert.equal(activa.colorKey, c.id);
  }
  activa.setColor('ivory');

  // Position on open flat Grand Promenade and accelerate + steer right to verify speed & corner lean
  const start = s2t(-40, -18.5, sampler.heightAt(-40, -18.5));
  activa.position.copy(start);
  activa.yaw = -Math.PI * 0.5; // heading +X along promenade
  activa.riderActive = true;
  let lastRes;
  for (let i = 0; i < 90; i++) {
    lastRes = activa.step(1 / 60, { forward: 1, strafe: 0.6, run: false }, viewer.walker);
  }
  assert.ok(lastRes.speedKmh > 12, `Expected Activa to accelerate, got ${lastRes.speedKmh} km/h`);
  assert.ok(Math.abs(activa.roll) > 0.03, `Expected Activa corner banking, got ${activa.roll}`);
  assert.ok(activa.position.distanceTo(start) > 2.0, 'Activa should move forward along promenade');

  // Rider 2-bone handlebar IK and left-foot-down balance pose stay finite both moving and stopped
  const av = new RealisticAvatar('nathan');
  av.setVisible(true);
  activa.poseRider(av, 1 / 60);
  assert.ok(Number.isFinite(av.armL.shoulder.quaternion.x) && Number.isFinite(av.armR.shoulder.quaternion.x));
  activa.speed = 0;
  activa.poseRider(av, 1 / 60);
  assert.ok(Number.isFinite(av.legL.hip.rotation.x) && Number.isFinite(av.hips.position.y));

  // Shoreline safety check: driving straight south into Lago Sereno stops cleanly & stays dry
  const edge = s2t(-40, -21.8, sampler.heightAt(-40, -21.8));
  activa.position.copy(edge);
  activa.yaw = Math.PI; // heading -Y (south into lake; Three.js +Z)
  activa.speed = 6.0;
  let brakedAtShore = false;
  for (let i = 0; i < 60; i++) {
    const r = activa.step(1 / 60, { forward: 1, strafe: 0, run: false }, viewer.walker);
    if (r.braking) brakedAtShore = true;
  }
  assert.equal(sampler.isWater(activa.position.x, -activa.position.z), false, 'Activa must not drive into deep water');
  assert.equal(brakedAtShore, true, 'Activa should brake cleanly at shoreline');

  // Steep-stair safety check: entering pedestrian-only stairs is rejected with a friendly park [E] hint
  const sz = activa._stairZones[0];
  assert.ok(sz, 'Expected pedestrian stair exclusion zones');
  const allowedOnStairs = activa._canOccupyPlan((sz.x0 + sz.x1) * 0.5, (sz.y0 + sz.y1) * 0.5);
  assert.equal(allowedOnStairs, false);
  assert.ok(activa.hintMessage.includes('[E]'), `Expected park [E] hint, got "${activa.hintMessage}"`);

  // Recall returns scooter to hero villa side apron
  activa.recallToVilla();
  const sp = spec.activa.spawn;
  assert.ok(Math.hypot(activa.position.x - sp[0], -activa.position.z - sp[1]) < 0.25);

  av.dispose();
  activa.dispose();
});

test('LakeCityController constructs full world, applies presets, toggles Activa & restores viewer state on dispose()', () => {
  const viewer = makeStubViewer(cityScene);
  const origBoundsMin = viewer.walker.bounds.min.clone();
  const origBoundsMax = viewer.walker.bounds.max.clone();

  const ctrl = new LakeCityController(viewer, spec);
  assert.equal(viewer.context.visible, false);
  assert.equal(viewer.groundMesh.visible, false);
  assert.ok(viewer.controls.maxDistance >= 400);
  assert.ok(viewer.camera.far >= 2000);
  assert.ok(viewer.walker.optionalBVHs.includes(ctrl.walkBVH));

  // Default landing hero frames lakes cleanly & Aurora toggle switches grade to 'aurora'
  assert.equal(ctrl.applyDefaultHero({ applyGrade: true }), true);
  assert.equal(viewer.gradeName, spec.defaultHero.grade);
  assert.ok(Math.hypot(viewer.camera.position.x - spec.defaultHero.eye[0], viewer.camera.position.y - spec.defaultHero.eye[2]) < 0.25);
  ctrl.toggleAurora();
  assert.equal(viewer.gradeName, 'aurora');
  assert.equal(ctrl.atmosphere.auroraGroup.visible, true);

  // Applying a sunset + rain preset sets grade, rain & camera cleanly
  const sunsetPreset = spec.presets.find((p) => p.grade === 'sunset' && p.rain) || spec.presets.find((p) => p.grade === 'sunset');
  assert.ok(sunsetPreset, 'Expected a sunset preset');
  const ok = ctrl.applyPreset(sunsetPreset.id);
  assert.equal(ok, true);
  assert.equal(viewer.gradeName, 'sunset');
  assert.equal(ctrl.rainTarget, sunsetPreset.rain ? 1.0 : 0.0);

  // Toggling Activa & dismounting cleanly
  ctrl.toggleActiva();
  assert.equal(ctrl.ridingActiva, true);
  ctrl.dismountActiva();
  assert.equal(ctrl.ridingActiva, false);

  // Dispose restores every single viewer field & removes BVH
  ctrl.dispose();
  assert.equal(viewer.context.visible, true);
  assert.equal(viewer.groundMesh.visible, true);
  assert.equal(viewer.controls.maxDistance, 160);
  assert.equal(viewer.camera.far, 1500);
  assert.equal(viewer.walker.optionalBVHs.includes(ctrl.walkBVH), false);
  assert.ok(viewer.walker.bounds.min.distanceTo(origBoundsMin) < 1e-6);
  assert.ok(viewer.walker.bounds.max.distanceTo(origBoundsMax) < 1e-6);
});

test('LakeCityController pools PointLights, supports Arrow-key steering, v2/v3 bridges & clean Escape exit', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // Verify static 35 PointLights were replaced by <= 8 pooled GPU PointLights
  let realPointLights = 0;
  ctrl.group.traverse((o) => { if (o.isPointLight) realPointLights++; });
  ctrl.avatar.group.traverse((o) => { if (o.isPointLight) realPointLights++; });
  assert.ok(realPointLights <= 8, `Expected <= 8 pooled PointLights, found ${realPointLights}`);
  assert.ok(ctrl._lightDefs.length >= 25, `Expected virtual light defs preserved, got ${ctrl._lightDefs.length}`);

  // Move to Santorini Scala Blu at dusk -> pooled lights activate nearby
  assert.equal(ctrl.applyPreset('santorini_blue_hour_steps'), true);
  ctrl.syncForCapture(1.0);
  const litPool = ctrl._lightPool.filter((l) => l.intensity > 0.1);
  assert.ok(litPool.length >= 6, `Expected >= 6 active pooled lights at Scala Blu dusk, got ${litPool.length}`);

  // Activa ArrowLeft (input.turn = +1) steers left cleanly & v2/v3 bridges are rideable
  const start = s2t(-40, -18.5, ctrl.sampler.heightAt(-40, -18.5));
  ctrl.activa.position.copy(start);
  ctrl.activa.yaw = -Math.PI * 0.5;
  ctrl.activa.riderActive = true;
  const yawBefore = ctrl.activa.yaw;
  for (let i = 0; i < 45; i++) ctrl.activa.step(1 / 60, { forward: 1, strafe: 0, turn: 1, run: false });
  assert.ok(ctrl.activa.yaw > yawBefore + 0.05, `Expected ArrowLeft (turn=1) to steer Activa left, yaw ${yawBefore} -> ${ctrl.activa.yaw}`);
  assert.equal(ctrl.activa._canOccupyPlan(-139.0, -75.8), true, 'Ponte dei Fiori should be rideable by Activa');
  assert.equal(ctrl.activa._canOccupyPlan(-18.0, -172.0), true, 'Surya Channel Bridge should be rideable by Activa');

  // Boat ArrowRight (input.turn = -1) steers right cleanly
  const boatSt = ctrl.boats.getActiveState();
  const boatYaw0 = boatSt.yaw;
  for (let i = 0; i < 30; i++) ctrl.boats.stepDrive(1 / 60, { forward: 1, strafe: 0, turn: -1, run: false }, i / 60);
  assert.ok(boatSt.yaw < boatYaw0 - 0.05, `Expected ArrowRight (turn=-1) to steer boat right, yaw ${boatYaw0} -> ${boatSt.yaw}`);

  // All 4 interactive modes report isInteractiveActive(), outdoor seats never crash findNearest(), and exitToOrbit() exits cleanly
  ctrl.toggleAvatar();
  assert.equal(ctrl.isInteractiveActive(), true);
  // Move Nathan far from parked Activa so seats.findNearest() checks every indoor + outdoor seat without throwing
  viewer.walker.position.set(-40, 0, 18.5);
  assert.doesNotThrow(() => ctrl.seats.findNearest(viewer.walker.position, 2.25));
  for (const s of ctrl.seats.seats) {
    assert.ok(s.position && Number.isFinite(s.position.y), `Seat ${s.id} must have valid .position Vector3`);
  }
  const outSeat = ctrl.seats.seats.find((s) => s.outdoor);
  assert.ok(outSeat, 'Expected outdoor seats registered');
  ctrl.seated = { seat: outSeat, swingPhase: 0 };
  assert.doesNotThrow(() => ctrl.updateWalkFrame(1 / 60));
  ctrl.seated = null;

  ctrl.toggleBoat('riva');
  assert.equal(ctrl.boating, true);
  assert.ok(viewer.camera.position.distanceTo(ctrl.boats.getSeatWorld()) < 14, 'Boat toggle should snap camera near Riva');
  ctrl.toggleTram();
  assert.equal(ctrl.ridingTram, true);
  ctrl.exitToOrbit();
  assert.equal(ctrl.isInteractiveActive(), false);
  assert.equal(viewer.mode, 'solid');
  assert.equal(viewer.controls.enabled, true);

  ctrl.dispose();
});
