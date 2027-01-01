import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { buildSpecies } from './plant-builders.js';
import { patchFoliage } from './vegetation.js';
import { GRADES } from './environment.js';
import { createTerrainSampler } from './lake-city/terrain.js';
import { buildBoats } from './lake-city/boats.js';
import { DrivableActiva } from './lake-city/activa.js';
import { LakeCityController } from './lake-city/index.js';
import { computeSlopedPedestrianSteps } from './lake-city/villas.js';
import { Walker } from './walker.js';
import { REST, RealisticAvatar } from './bungalow-live/avatar.js';
import { raycastGroundBVH } from './bungalow-live/ik.js';
import { Frame2D, makeBucket, s2t } from './lake-city/geo.js';
import { KULHAD_H, KULHAD_NEST, addChaiKit, kulhadProfile } from './lake-city/chai-kit.js';
import { buildSteam } from './lake-city/steam.js';
import { mulberry32 } from './util.js';
import { applyObliqueNearPlane } from './lake-city/water.js';
import { snapLightTarget } from './lake-city/csm.js';
import { LakeCityAudio, computeActivaCvtRpm } from './lake-city/audio.js';
import { PEACOCK_NECK_RIG, deformPeacockLocal } from './lake-city/life.js';
import { BIRD_WING_BEAT, buildAtmosphere } from './lake-city/atmosphere.js';
import { LakeCityAssetPack, decodePng16Gray, releasePMREMScratchAfterUse } from './lake-city/assets.js';
import { stripUnusedUVs } from './lake-city/geometry-quantize.js';
import { RealismTelemetry } from './lake-city/realism.js';
import { bleedAlphaCanvas, clampDielectricLinear, linearLuminance, chainCompile, patchArchitecturalGlass, patchIridescentPlumage, patchShorelineWetBand, patchTactilePaving, patchWindCloth } from './lake-city/pbr.js';
import { GERSTNER_WAVES, evalGerstnerWave, sampleHullBuoyancy, sampleWindGust, stepLiquidSlosh, stepPendulum, waveSlopeToLocalPitchRoll } from './lake-city/physics.js';
import { liftDarkTexels } from './foliage-textures.js';
import { VERTEX_RM_ENV_SCALE, VERTEX_RM_NORMAL_SCALE, decorateVertexRMDebugMaterial, mergeStaticDraws, splitVertexRoughMetal } from './lake-city/draw-merge.js';
import { createSharedLookdevUniforms, patchBotanicalCard } from './lake-city/pbr.js';
import { unpackNormalRGBA } from './lake-city/compressed-textures.js';
import { Environment } from './environment.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';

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

test('Golden Mile ground-probe accuracy, continuous ramps, carriage west lane, obstacles & dismount finite Y', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // 1. raycastGroundBVH scans optionalBVHs cleanly & is a safe no-op when empty
  assert.equal(raycastGroundBVH({ bvh: null, optionalBVHs: [] }, 0, 1, 0), null);
  const ponteHit = raycastGroundBVH(viewer.walker, -140.2, 2.2, 75.8, 1.5, 3.0);
  assert.ok(ponteHit && Number.isFinite(ponteHit.y), 'Expected BVH hit on Ponte dei Fiori crown');
  // Ponte dei Fiori crown world z = -0.45 + 1.54 + 0.32 = 1.41 m
  assert.ok(Math.abs(ponteHit.y - 1.41) <= 0.03, `Expected Ponte crown ~1.41 m, got ${ponteHit.y}`);

  // 2. Front Activa wheel planted at <= 3 mm ground contact (fixes 2.5 cm floating front wheel!)
  ctrl.activa.position.set(0, 0, 0);
  ctrl.activa.yaw = 0; ctrl.activa.pitch = 0; ctrl.activa.roll = 0; ctrl.activa.suspBounce = 0;
  ctrl.activa._syncTransform();
  ctrl.activa.group.updateMatrixWorld(true);
  const fwCenter = ctrl.activa.frontWheel.getWorldPosition(new THREE.Vector3());
  const frontTireBottom = fwCenter.y - 0.235;
  assert.ok(Math.abs(frontTireBottom) <= 0.004, `Front tire bottom should sit within 4 mm of y=0, got ${frontTireBottom * 1000} mm`);

  // 3. Activa bridge probe & full Golden Mile 5-landmark waypoints stay within <= 3 cm ground error
  ctrl.toggleActiva();
  const gmWaypoints = [
    [-3.3, -4.2],     // Villa Aurelia veranda forecourt
    [10.0, -21.0],    // Grand Promenade north
    [10.0, -34.0],    // North Grand Bridge arch
    [-42.0, -21.5],   // Punta Bellagio promenade (clear of fountain basin)
    [-139.0, -38.8],  // North Quay connector foot
    [-141.9, -42.9],  // North Quay approach ramp midpoint
    [-144.8, -47.0],  // North Quay ramp crest
    [-145.0, -55.0],  // North Quay west bypass around Wisteria Villa
    [-140.2, -60.0],  // Ponte dei Fiori north end ramp
    [-140.2, -75.8],  // Ponte dei Fiori west lane beside parked carriage
    [-140.2, -91.8],  // Ponte dei Fiori south end ramp
    [-126.4, -95.0],  // South Quay ramp crest
    [-123.8, -101.7], // South Quay ramp midpoint
    [-121.2, -108.4], // South Promenade connector foot
    [16.0, -140.5],   // Hohematte park fountain apron north
    [10.0, -105.0],   // South Grand Bridge arch
  ];
  for (const [px, py] of gmWaypoints) {
    assert.equal(ctrl.activa._canOccupyPlan(px, py), true, `Golden Mile waypoint (${px}, ${py}) must be passable`);
    const probed = ctrl.activa._probeGroundY(px, -py, 2.0);
    assert.ok(Number.isFinite(probed), `Ground probe at (${px}, ${py}) must be finite`);
    ctrl.activa.position.set(px, probed, -py);
    for (let k = 0; k < 25; k++) ctrl.activa.step(1 / 60, { forward: 0, strafe: 0, turn: 0, run: false });
    const postErr = Math.abs(ctrl.activa.position.y - ctrl.activa._probeGroundY(px, -py, ctrl.activa.position.y));
    assert.ok(postErr <= 0.03, `Ground error at (${px}, ${py}) exceeded 3 cm: ${(postErr * 100).toFixed(2)} cm`);
  }

  // 4. Solid obstacle colliders reject clipping into carriage, Hohematte basin/walls, cafe tables & Bellagio fountain
  assert.equal(ctrl.activa._canOccupyPlan(-137.70, -75.6), false, 'Carriage body must block Activa');
  assert.equal(ctrl.activa._canOccupyPlan(-129.4, -91.6), false, 'South quay cafe table must block Activa');
  assert.equal(ctrl.activa._canOccupyPlan(16.0, -148.0), false, 'Hohematte fountain basin must block Activa');
  assert.equal(ctrl.activa._canOccupyPlan(-42.0, -16.5), false, 'Bellagio fountain basin must block Activa');
  assert.equal(ctrl.activa._canOccupyPlan(-137.4, -53.2), false, 'Wisteria Villa must block Activa');
  assert.equal(ctrl.activa._canOccupyPlan(-250.0, -90.0), false, 'Extended lake water must block Activa');

  // 5. Dismount yields finite numeric Y (fixes {y, normal} object -> NaN regression!)
  ctrl.activa.position.set(-140.2, 1.41, 75.8);
  ctrl.dismountActiva();
  assert.equal(typeof viewer.walker.position.y, 'number');
  assert.ok(Number.isFinite(viewer.walker.position.y), `Expected finite dismount Y, got ${viewer.walker.position.y}`);

  ctrl.dispose();
});

test('Shared sampler.surfaceAt, wet-vs-dry Activa grip, CVT acoustics & spatial audio telemetry', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // Probe distinct surface IDs across the city
  const probes = [
    [6.0, 6.0],       // interior (Hero Villa)
    [0.0, -6.0],      // hexpaver (Hero garden forecourt)
    [-140.0, -75.8],  // cobble (Ponte dei Fiori)
    [-6.0, -28.0],    // wood_deck (Hero pier)
    [16.0, -141.0],   // stone (Hohematte fountain apron)
    [0.0, -60.0],     // water (Lago Sereno)
    [-80.0, 60.0],    // grass (open park lawn)
  ];
  const seen = new Set();
  for (const [x, y] of probes) {
    const s = ctrl.sampler.surfaceAt(x, y);
    assert.ok(s && s.id && s.gripDry > 0 && s.gripWet > 0 && s.gripWet <= s.gripDry);
    seen.add(s.id);
    ctrl.audio.triggerFootstep(s.id, { wet: false, running: false });
  }
  assert.ok(seen.size >= 6, `Expected >= 6 distinct surface IDs, got ${[...seen].join(', ')}`);
  const audioTel = ctrl.audio.getTelemetry();
  assert.ok(audioTel.recentTriggers.length >= 6, 'Expected footstep foley triggers recorded in audio telemetry');
  assert.ok(audioTel.distinctSurfaces.length >= 5, `Expected >= 5 distinct audio surfaces, got ${audioTel.distinctSurfaces.join(', ')}`);

  // Wet vs dry Activa braking distance: rain=1 must brake noticeably further (lower grip)
  const measureBrake = (rain) => {
    ctrl.activa.riderActive = true;
    ctrl.activa.setRainLevel(rain);
    ctrl.activa.position.set(20, ctrl.sampler.landHeight(20, -18.5), 18.5);
    ctrl.activa.yaw = -Math.PI * 0.5;
    ctrl.activa.speed = 7.5;
    const x0 = ctrl.activa.position.x;
    for (let i = 0; i < 240 && ctrl.activa.speed > 0.05; i++) {
      ctrl.activa.step(1 / 60, { forward: -1, strafe: 0, turn: 0, run: false });
    }
    return Math.abs(ctrl.activa.position.x - x0);
  };
  const dryDist = measureBrake(0);
  const wetDist = measureBrake(1);
  assert.ok(wetDist > dryDist * 1.2, `Expected wet braking (${wetDist.toFixed(2)} m) > 1.2x dry (${dryDist.toFixed(2)} m)`);

  // CVT RPM curve monotonicity (idle -> clutch engage -> cruise/boost)
  const rpmIdle = computeActivaCvtRpm(0, 0);
  const rpmLaunch = computeActivaCvtRpm(12, 0.7);
  const rpmFast = computeActivaCvtRpm(38, 1.0);
  assert.ok(rpmIdle >= 1400 && rpmIdle <= 2000, `Unexpected idle RPM: ${rpmIdle}`);
  assert.ok(rpmLaunch > rpmIdle + 800 && rpmFast > rpmLaunch, `CVT RPM should climb: ${rpmIdle} -> ${rpmLaunch} -> ${rpmFast}`);

  ctrl.dispose();
});

test('PBR dielectric calibration, zero foliage emissive cheats & scene draw-call budget (< 300)', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // Clamp helper strictly obeys Y in [0.03, 0.85] including warm wood / near-black / pure white
  for (const hex of ['#000000', '#0c2114', '#1a1c1e', '#8a431b', '#ffffff', '#fbfaf7']) {
    const c = new THREE.Color(hex);
    const out = clampDielectricLinear([c.r, c.g, c.b]);
    const y = linearLuminance(out[0], out[1], out[2]);
    assert.ok(y >= 0.03 && y <= 0.85, `Clamped ${hex} Y=${y.toFixed(4)} out of [0.03, 0.85]`);
  }

  // Zero constant emissive cheats on botanical foliage, flowers & wisteria in v3 & districts
  for (const name of ['vlc-v3-foliage', 'vlc-v3-leaf-cards', 'vlc-v3-flowers', 'vlc-v3-wisteria', 'vlc-v3-sycamore-canopy', 'vlc-dist-ivy', 'vlc-dist-boug', 'vlc-dist-bloom']) {
    const m = ctrl.group.getObjectByName(name);
    if (!m?.material) continue;
    assert.equal(m.material.emissiveIntensity || 0, 0, `Botanical mesh ${name} must have emissiveIntensity === 0`);
  }

  // After rain lighting update, botanical emissive stays strictly 0
  ctrl.setRain(true);
  ctrl.updateLighting('overcast');
  for (const name of ['vlc-v3-flowers', 'vlc-v3-wisteria']) {
    const m = ctrl.group.getObjectByName(name);
    if (m?.material) assert.equal(m.material.emissiveIntensity, 0, `${name} stayed non-emissive in overcast rain`);
  }

  // Count total effectively-visible renderable Lake City meshes (whole-world unculled; camera frustum culls ~40-50%)
  const isEffVis = (o) => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
  let lcDraws = 0;
  ctrl.group.traverse((o) => {
    if ((o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine) && isEffVis(o)) lcDraws++;
  });
  assert.ok(lcDraws < 245, `Expected batched whole-world Lake City draws < 245 (frustum-culled main pass well under 300), got ${lcDraws}`);

  // Activa chassis batching keeps scooter draw calls compact (<= 30 vs 76 legacy)
  let activaDraws = 0;
  ctrl.activa.group.traverse((o) => { if (o.isMesh) activaDraws++; });
  assert.ok(activaDraws <= 30, `Expected merged Activa chassis draws <= 30, got ${activaDraws}`);

  ctrl.dispose();
});

test('Oblique near-plane, texel-snapped CSM, continuous clock, camera collision, boat pier transition & assets pack', async () => {
  // 1. Oblique near-plane modifies projection matrix row 2 cleanly and guards degenerate clips
  const cam = new THREE.PerspectiveCamera(48, 1.6, 0.2, 2000);
  cam.position.set(0, -10, 20);
  cam.lookAt(0, 4, -20);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const origM2 = cam.projectionMatrix.elements[2];
  const origM10 = cam.projectionMatrix.elements[10];
  applyObliqueNearPlane(cam, -1.32, 0.04);
  assert.ok(cam.projectionMatrix.elements.every(Number.isFinite), 'Oblique projection matrix must remain finite');
  assert.ok(cam.projectionMatrix.elements[10] !== origM10 || cam.projectionMatrix.elements[2] !== origM2, 'Oblique clip should update row 2');

  // 2. Texel-snapping invariance in light-space XY plane for sub-texel target jitter
  const ldir = new THREE.Vector3(-0.76, 0.47, 0.45).normalize();
  const lRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), ldir).normalize();
  const lUp = new THREE.Vector3().crossVectors(ldir, lRight).normalize();
  const texel = (2 * 22) / 2048;
  const base = snapLightTarget(new THREE.Vector3(10.0, 0, -20.0), ldir, 22, 2048, new THREE.Vector3());
  const jittered = base.clone().addScaledVector(lRight, texel * 0.25).addScaledVector(lUp, -texel * 0.22);
  const snapped = snapLightTarget(jittered, ldir, 22, 2048, new THREE.Vector3());
  assert.ok(Math.abs(snapped.dot(lRight) - base.dot(lRight)) < 1e-5, 'Light-space X must snap to identical texel');
  assert.ok(Math.abs(snapped.dot(lUp) - base.dot(lUp)) < 1e-5, 'Light-space Y must snap to identical texel');

  // 3. Offline Hybrid Option C asset pack returns immediately in Node with zero fetch errors
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  const res = await ctrl.assetPackReady;
  assert.equal(res.mode, 'offline-procedural');

  // 4. Generated Hybrid Option C EXR skies & 16-bit PNG DEM decode cleanly with Three.js & Web DecompressionStream
  const assetsDir = resolve(ROOT, 'examples/gallery/bungalow-lake-city/assets');
  const assetManifest = JSON.parse(readFileSync(resolve(assetsDir, 'manifest.json'), 'utf8'));
  const demBuf = readFileSync(resolve(assetsDir, assetManifest.terrain.height16));
  const dem = await decodePng16Gray(demBuf.buffer.slice(demBuf.byteOffset, demBuf.byteOffset + demBuf.byteLength));
  assert.equal(dem.width, 1024);
  assert.equal(dem.height, 1024);
  assert.ok(ctrl.terrain.applyExternalDEM(dem, assetManifest.terrain), 'applyExternalDEM should update mountain mesh cleanly');

  const exrLoader = new EXRLoader();
  exrLoader.setDataType(THREE.FloatType);
  for (const k of ['day', 'golden', 'overcast']) {
    const eb = readFileSync(resolve(assetsDir, assetManifest.sky[k]));
    const parsed = exrLoader.parse(eb.buffer.slice(eb.byteOffset, eb.byteOffset + eb.byteLength));
    assert.equal(parsed.width, 256);
    assert.equal(parsed.height, 128);
    assert.ok(Number.isFinite(parsed.data[0]) && parsed.data[0] >= 0);
  }

  // 5. Continuous time-of-day, Villa Aurelia porch lantern ritual, camera collision pullback & pier boat docking
  for (const hr of [5.8, 7.2, 13.5, 17.4, 18.8, 20.2, 21.8]) {
    ctrl.setTimeOfDay(hr);
    assert.equal(ctrl.sharedUniforms.uClockHour.value, hr);
  }
  const origLantern = ctrl.porchLanternsOn;
  ctrl.togglePorchLanterns();
  assert.equal(ctrl.porchLanternsOn, !origLantern);

  // Raycast directly through Wisteria Villa should pull chase camera forward!
  const pulled = ctrl.resolveCameraCollision(s2t(-144.8, -53.2, 1.5), s2t(-132.0, -53.2, 1.5), 0.28);
  assert.equal(ctrl._lastCamCollided, true, 'Camera ray through Wisteria Villa must trigger collision pullback');
  assert.ok(pulled.x < -142.0, `Expected pulled-back camera x < -142, got ${pulled.x}`);

  // Seamless Activa -> Boat -> Dock transition at Hero Pier
  ctrl.toggleActiva();
  const pier = ctrl.boats.nearestPier(-6.0, -24.0, 22);
  assert.ok(pier, 'Expected Hero Pier within 22 m');
  ctrl.boardBoatAtPier(pier);
  assert.equal(ctrl.boating, true);
  assert.equal(ctrl.ridingActiva, false);
  ctrl.dockBoatAtPier(pier);
  assert.equal(ctrl.boating, false);
  assert.equal(ctrl.avatarMode, true);
  assert.ok(Number.isFinite(viewer.walker.position.y));

  // Verify zero orphaned pillar lights & canonical presentation block in rebuilt scene.json
  assert.equal((cityScene.lights || []).filter((l) => l.kind === 'pillar' && (l.position || l.pos || [0, 0, 0])[1] < -13.5).length, 0);
  assert.ok(cityScene.presentation?.lighting?.day?.sun >= 4.0);
  assert.equal(spec.assetsBase, 'assets');

  ctrl.dispose();
});

test('Regression suite: chainCompile cache isolation, continuous clock plain-object EXRs, dry residents, dielectric sweep, pier yaw & continuous bridge ride', () => {
  // 1. chainCompile preserves distinct pre-existing onBeforeCompile callbacks (zero program cache collision!)
  const matA = new THREE.MeshStandardMaterial();
  matA.onBeforeCompile = (sh) => { sh.fragmentShader += '// patch-alpha'; };
  const matB = new THREE.MeshStandardMaterial();
  matB.onBeforeCompile = (sh) => { sh.fragmentShader += '// patch-beta'; };
  chainCompile(matA, 'vlc-csm3', () => {});
  chainCompile(matB, 'vlc-csm3', () => {});
  assert.notEqual(matA.customProgramCacheKey(), matB.customProgramCacheKey(), 'Distinct prior onBeforeCompile hooks must not share program cache key');

  // 1b. patchShorelineWetBand / patchTactilePaving / patchBotanicalCard include all GLSL-inlined params in cache keys
  fakeShoreCheck: {
    const u = { uWaterZ: { value: -1.35 }, uRain: { value: 0 }, uTime: { value: 0 }, uWindDir: { value: new THREE.Vector2(1, 0) }, uWindStrength: { value: 1 }, uGustPhase: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff') } };
    const s1 = patchShorelineWetBand(new THREE.MeshStandardMaterial(), u, { algaeStrength: 0.52, maxRise: 0.45 });
    const s2 = patchShorelineWetBand(new THREE.MeshStandardMaterial(), u, { algaeStrength: 0.52, maxRise: 0.46 });
    assert.notEqual(s1.customProgramCacheKey(), s2.customProgramCacheKey(), 'Distinct maxRise must produce distinct program cache keys');
    const p1 = patchTactilePaving(new THREE.MeshStandardMaterial(), u, { porosity: 0.6, mossAmt: 0.2, puddleBias: 0.0, crownPolish: 0.10 });
    const p2 = patchTactilePaving(new THREE.MeshStandardMaterial(), u, { porosity: 0.6, mossAmt: 0.2, puddleBias: -0.08, crownPolish: 0.18 });
    assert.notEqual(p1.customProgramCacheKey(), p2.customProgramCacheKey(), 'Distinct puddleBias/crownPolish must produce distinct program cache keys');
    break fakeShoreCheck;
  }

  // 2. Environment.setContinuousTime accepts plain-object exrPMREMs with rebuildSky=false AND clamps late-night >= 21.8h (no dawn wrap!)
  const fakeEnv = Object.create(Environment.prototype);
  fakeEnv.scene = new THREE.Scene();
  fakeEnv.solarDir = new THREE.Vector3(-0.76, 0.47, 0.45).normalize();
  fakeEnv.sunDir = fakeEnv.solarDir.clone();
  fakeEnv.center = new THREE.Vector3();
  fakeEnv.radius = 50;
  fakeEnv.sun = new THREE.DirectionalLight();
  fakeEnv.sunTarget = new THREE.Object3D();
  fakeEnv.moon = new THREE.DirectionalLight();
  fakeEnv.bounce = new THREE.HemisphereLight();
  fakeEnv.fog = new THREE.FogExp2('#c4def3', 0.00038);
  fakeEnv.skyScene = new THREE.Scene();
  fakeEnv.sky = Object.assign(new THREE.Object3D(), { material: { uniforms: { turbidity: { value: 0 }, rayleigh: { value: 0 }, mieCoefficient: { value: 0 }, mieDirectionalG: { value: 0 }, sunPosition: { value: new THREE.Vector3() } } } });
  fakeEnv.twilight = Object.assign(new THREE.Object3D(), { material: { uniforms: { sunDir: { value: new THREE.Vector3() }, zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, belt: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, glowWidth: { value: 0 }, halo: { value: 0 } } } });
  fakeEnv.envGround = { material: { color: new THREE.Color() } };
  fakeEnv.renderSky = () => {};
  const stDay = fakeEnv.setContinuousTime(16.1, { exrPMREMs: {}, rebuildSky: false });
  assert.equal(stDay.grade, 'day');
  const stNight = fakeEnv.setContinuousTime(21.6, { exrPMREMs: {}, rebuildSky: false });
  assert.equal(stNight.grade, 'night');
  assert.equal(fakeEnv.gradeName, 'night');
  const stLate = fakeEnv.setContinuousTime(22.0, { exrPMREMs: {}, rebuildSky: false });
  assert.equal(stLate.grade, 'night', '22:00 must stay night, never wrap back to 5:30 AM dusk');
  assert.ok(stLate.elevation <= -17.5, `Expected late-night sun elevation <= -17.5, got ${stLate.elevation}`);
  const stMax = fakeEnv.setContinuousTime(22.5, { exrPMREMs: {}, rebuildSky: false });
  assert.equal(stMax.grade, 'night');
  // 2b. A world tuned for photographed skies dims the drawn one to match, and leaves every other world as it was.
  const drawn = new THREE.Texture(), photo = new THREE.Texture();
  fakeEnv.envTarget = { texture: drawn }; fakeEnv.probe = null; fakeEnv.scene.environment = drawn;
  const plain = fakeEnv.setContinuousTime(14.8, { rebuildSky: false });
  assert.equal(fakeEnv.scene.environmentIntensity, plain.env, 'the drawn sky keeps its full light by default');
  fakeEnv.ownSkyLevel = { day: 0.25, golden: 0.36 };
  fakeEnv.setContinuousTime(14.8, { rebuildSky: false });
  assert.ok(Math.abs(fakeEnv.scene.environmentIntensity - plain.env * 0.25) < 1e-9, 'the drawn day sky is dimmed');
  fakeEnv.setContinuousTime(14.8, { rebuildSky: false, exrPMREMs: { day: { texture: photo } } });
  assert.equal(fakeEnv.scene.environment, photo);
  assert.equal(fakeEnv.scene.environmentIntensity, plain.env, 'a photographed sky is used at its own level');

  // 3. Oblique near-plane ACTIVELY applies on all above-water presets, clips submerged points (ndcZ < -1),
  //    and never clips any in-frustum landmark (Monte Aurora summit in kawaguchiko_peak, Taj Palace in taj_lake_palace_udaipur).
  for (const [pid, visiblePt] of [
    ['kawaguchiko_peak', [16, -640, 242]],
    ['taj_lake_palace_udaipur', [-48, -97, 14]],
    ['hero_bungalow', [10, 10, 8]],
  ]) {
    const pr = spec.presets.find((p) => p.id === pid);
    const cam = new THREE.PerspectiveCamera(pr.fov, 1280 / 800, 0.05, 3200);
    cam.position.copy(s2t(...pr.eye));
    cam.lookAt(s2t(...pr.target));
    cam.updateMatrixWorld(true);
    const rc = cam.clone();
    rc.position.y = 2 * spec.lake.waterZ - cam.position.y;
    const ld = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); ld.y = -ld.y;
    const ud = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); ud.y = -ud.y;
    rc.up.copy(ud);
    rc.lookAt(rc.position.clone().add(ld));
    rc.updateMatrixWorld(true);
    rc.updateProjectionMatrix();
    const applied = applyObliqueNearPlane(rc, spec.lake.waterZ, 0.025);
    assert.equal(applied, true, `Oblique near-plane must actively apply on ${pid}`);
    const pv = s2t(...visiblePt).applyMatrix4(rc.matrixWorldInverse);
    const pClip = new THREE.Vector4(pv.x, pv.y, pv.z, 1).applyMatrix4(rc.projectionMatrix);
    assert.ok(pClip.z / pClip.w <= 1.0 && pClip.z / pClip.w >= -1.0, `${pid} visible landmark clipped at ndcZ=${(pClip.z / pClip.w).toFixed(3)}`);
    const subW = cam.position.clone().addScaledVector(new THREE.Vector3(ld.x, 0, ld.z).normalize(), 24);
    subW.y = spec.lake.waterZ - 0.5;
    const sv = subW.applyMatrix4(rc.matrixWorldInverse);
    const sClip = new THREE.Vector4(sv.x, sv.y, sv.z, 1).applyMatrix4(rc.projectionMatrix);
    assert.ok(sClip.z / sClip.w < -1.0, `${pid} submerged geometry failed oblique clip: ndcZ=${(sClip.z / sClip.w).toFixed(3)}`);
  }

  // 4. Zero wet or inside-Wisteria-Villa ambient resident route positions & zero dielectric albedo violations
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  for (const res of ctrl.life.residents) {
    const segs = res.route.segs;
    for (const seg of segs) {
      for (let k = 0; k < 8; k++) {
        const t = k / 8;
        const rx = seg.a[0] + (seg.b[0] - seg.a[0]) * t;
        const ry = seg.a[1] + (seg.b[1] - seg.a[1]) * t;
        if (res.zBridge) {
          assert.ok(ry <= -57.9, `Bridge resident entered Wisteria Villa at y=${ry.toFixed(2)}`);
        } else {
          assert.equal(ctrl.sampler.isWater(rx, ry, 0), false, `Resident walked on water at (${rx.toFixed(1)}, ${ry.toFixed(1)})`);
        }
      }
    }
  }
  let badDielectrics = 0;
  for (const sweepRoot of [ctrl.group, ctrl.avatar.group]) sweepRoot.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const m = o.material;
    // Merged draws (lake-city/draw-merge.js) carry metalness per vertex in aVlcRM.y: classify those per vertex.
    const vrm = o.geometry?.attributes?.aVlcRM || null;
    if (m.isShaderMaterial || m.transparent || m.isPointsMaterial || (!vrm && (m.metalness ?? 0) >= 0.65)) return;
    const isEm = (m.emissiveIntensity || 0) > 0.08 && m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05;
    if (isEm) return;
    const ca = m.vertexColors ? o.geometry?.attributes?.color : null;
    const ic = (o.isInstancedMesh && o.instanceColor) ? o.instanceColor : null;
    if (ca && !ic) {
      for (let i = 0; i < ca.count; i += Math.max(1, Math.floor(ca.count / (vrm ? 4000 : 200)))) {
        if (vrm && vrm.getY(i) >= 0.65) continue;
        const y = linearLuminance(ca.getX(i) * m.color.r, ca.getY(i) * m.color.g, ca.getZ(i) * m.color.b);
        if (y < 0.029 || y > 0.851) { badDielectrics++; break; }
      }
    } else if (!ca && !ic) {
      const y = linearLuminance(m.color.r, m.color.g, m.color.b);
      if (y < 0.029 || y > 0.851) badDielectrics++;
    }
  });
  assert.equal(badDielectrics, 0, `Expected 0 dielectric meshes outside [0.03, 0.85], found ${badDielectrics}`);

  // 5. East-facing pier-peninsula returns real name and DRY landward landingPlan (not sideways in water!)
  const penPier = ctrl.boats.nearestPier(-56, -49, 10);
  assert.equal(penPier?.label, 'Punta Bellagio Riva Pier');
  assert.equal(ctrl.sampler.isWater(penPier.landingPlan[0], penPier.landingPlan[1], 0), false, 'Peninsula pier landingPlan must be dry land');

  // 6. Continuous Activa drive (NO teleport!) across Ponte dei Fiori west lane, South Quay & North Grand Bridge with ground error <= 3 cm
  ctrl.toggleActiva();
  const driveAndCheck = (from, to) => {
    const y0 = ctrl.activa._probeGroundY(from[0], -from[1], ctrl.sampler.landHeight(from[0], from[1]) + 0.6);
    ctrl.activa.position.set(from[0], y0, -from[1]);
    ctrl.activa.yaw = Math.atan2(-(to[0] - from[0]), to[1] - from[1]);
    ctrl.activa.speed = 0;
    let maxErr = 0;
    for (let s = 0; s < 18 * 60; s++) {
      const px = ctrl.activa.position.x, py = -ctrl.activa.position.z;
      const dist = Math.hypot(to[0] - px, to[1] - py);
      if (dist < 1.3) return { ok: true, maxErr };
      const wantYaw = Math.atan2(-(to[0] - px), to[1] - py);
      const diff = ((wantYaw - ctrl.activa.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      ctrl.activa.step(1 / 60, { forward: dist < 3.5 ? 0.45 : 0.80, strafe: 0, turn: Math.max(-1, Math.min(1, diff * 2.5)), run: false });
      const gy = ctrl.activa._probeGroundY(ctrl.activa.position.x, ctrl.activa.position.z, ctrl.activa.position.y);
      maxErr = Math.max(maxErr, Math.abs(ctrl.activa.position.y - gy));
    }
    return { ok: false, maxErr };
  };
  for (const [label, a, b] of [
    ['N ramp up', [-139.0, -38.8], [-144.8, -47.0]],
    ['N ramp up (west off-center)', [-139.8, -38.8], [-145.6, -47.0]],
    ['Ponte dei Fiori W lane', [-140.2, -58.2], [-140.2, -93.8]],
    ['S quay to ramp top', [-140.2, -93.8], [-126.4, -95.0]],
    ['S ramp down', [-126.4, -95.0], [-121.2, -108.4]],
    ['S ramp down (east off-center)', [-126.4, -94.4], [-120.5, -108.4]],
    ['SouthProm to Hohematte', [16.0, -131.2], [16.0, -140.0]],
    ['North Grand Bridge', [10.0, -24.0], [10.0, -50.0]],
  ]) {
    const r = driveAndCheck(a, b);
    assert.equal(r.ok, true, `Continuous drive leg '${label}' failed to reach target`);
    assert.ok(r.maxErr <= 0.03, `Leg '${label}' ground error ${(r.maxErr * 100).toFixed(2)} cm > 3.0 cm`);
  }

  ctrl.dispose();
});

test('Polish round regression: 4-part human residents, Activa batching, prewarmShaders srgb-linear RT & smooth projective water depth', () => {
  const viewer = makeStubViewer(cityScene);
  const compiled = [];
  const rendered = [];
  let curRT = null;
  viewer.renderer = {
    capabilities: { getMaxAnisotropy: () => 8 },
    shadowMap: { autoUpdate: false, needsUpdate: false },
    getRenderTarget: () => curRT,
    setRenderTarget(rt) { curRT = rt; },
    getClearColor: (c) => c.set(0, 0, 0),
    getClearAlpha: () => 1,
    setClearColor() {},
    clear() {},
    compile(grp, cam, tgt) { compiled.push({ grp, tgt, rt: curRT }); },
    render(sc) { rendered.push({ override: sc.overrideMaterial?.type || null, rt: curRT }); },
  };
  const ctrl = new LakeCityController(viewer, spec);

  // 1. Sculpted 30-bone human residents (replacing low-poly primitive cylinders) + midground Hohematte placement
  ctrl.applyPreset('hohematte_turquoise_fountain', { applyMood: true });
  ctrl.syncForCapture(1.5);
  const resGrp = ctrl.life.group.getObjectByName('vlc-life-residents');
  assert.ok(resGrp && resGrp.children.length === ctrl.life.residents.length, 'Every resident must be a sculpted 30-bone character inside vlc-life-residents');
  let skinnedCount = 0;
  resGrp.traverse((o) => { if (o.isSkinnedMesh) skinnedCount++; });
  assert.equal(skinnedCount, ctrl.life.residents.length * 3, 'Each sculpted resident must use exactly 3 SkinnedMeshes (skin+eyes+lashes, garment, hair)');
  const hohCam = s2t(3.5, -155.8, 1.55);
  const p3 = new THREE.Vector3();
  let minDist = Infinity;
  for (const res of ctrl.life.residents) {
    res.person.root.getWorldPosition(p3);
    assert.ok(Number.isFinite(p3.x) && Number.isFinite(p3.y) && Number.isFinite(p3.z), 'Resident position must be finite');
    minDist = Math.min(minDist, p3.distanceTo(hohCam));
  }
  assert.ok(minDist >= 15.0, `Expected Hohematte residents in midground (>= 15 m from lens), got ${minDist.toFixed(2)} m`);

  // 2. Activa draw call budget <= 20 while preserving interactive anchors & steering
  let activaDraws = 0;
  ctrl.activa.group.traverseVisible((o) => { if (o.isMesh) activaDraws++; });
  assert.ok(activaDraws <= 20, `Expected tightened Activa draws <= 20, got ${activaDraws}`);
  assert.ok(ctrl.activa.headLightAnchor && ctrl.activa.paintMat && ctrl.activa.headlampMat && ctrl.activa.taillampMat);

  // 3. prewarmShaders binds a non-null HalfFloat RT BEFORE r.compile() so Three.js WebGLPrograms compiles
  //    outputColorSpace='srgb-linear' & NoToneMapping matching EffectComposer & water.reflRT, excludes
  //    THREE.Light objects from compileTargets, runs main+CSM+depthOnly scratch passes, and restores state.
  assert.ok(ctrl.water.depthOnlyMat, 'water.depthOnlyMat must be exposed for shader pre-warming');
  compiled.length = 0;
  rendered.length = 0;
  ctrl.prewarmShaders();
  assert.ok(compiled.length >= 10, `Expected >= 10 compile targets, got ${compiled.length}`);
  assert.ok(compiled.every((c) => c.rt && c.rt.texture?.type === THREE.HalfFloatType),
    'prewarmShaders must bind HalfFloat scratchRT BEFORE r.compile() so outputColorSpace matches EffectComposer');
  assert.equal(curRT, null, 'prewarmShaders must restore previous renderTarget');
  let lightsInTargets = 0;
  for (const c of compiled) c.grp.traverse((o) => { if (o.isLight) lightsInTargets++; });
  assert.equal(lightsInTargets, 0, 'compileTargets must not include THREE.Light objects (would double NUM_POINT_LIGHTS in Three.js compile)');
  assert.deepEqual(rendered.map((r) => r.override), [null, 'MeshDepthMaterial', 'MeshBasicMaterial']);
  assert.equal(ctrl.avatar.group.visible, false);
  assert.equal(ctrl._handLantern.visible, false);
  assert.equal(ctrl.water.group.visible, true);
  assert.equal(ctrl.atmosphere.group.visible, true);
  assert.equal(viewer.scene.overrideMaterial, null);
  // Error-path restoration check
  viewer.renderer.render = () => { throw new Error('simulated WebGL failure'); };
  assert.doesNotThrow(() => ctrl.prewarmShaders());
  assert.equal(curRT, null);
  assert.equal(ctrl.avatar.group.visible, false);
  assert.equal(ctrl.water.group.visible, true);
  assert.equal(ctrl.atmosphere.group.visible, true);
  assert.equal(viewer.scene.overrideMaterial, null);

  // 4. Water shader uses exact projective bilinear depth blend (no jagged colD < 12.0 or cC < 40.0 step)
  const lakeFrag = ctrl.water.lakeMesh?.material?.fragmentShader || '';
  assert.ok(!lakeFrag.includes('if (colD < 12.0)') && !lakeFrag.includes('if (cC < 40.0)'),
    'Hard depth-threshold cutoffs must be removed to eliminate jagged Kawaguchiko depth seams');
  assert.ok(lakeFrag.includes('uDepthRes') && lakeFrag.includes('eyeAbove') && lakeFrag.includes('vertD') && lakeFrag.includes('contactW'),
    'Water fragment shader must use manual 2x2 bilinear uDepthRes & projective vertical water column depth');
  assert.ok(ctrl.water.lakeMesh?.material?.uniforms?.uDepthRes, 'Water material must expose uDepthRes uniform');
  // Single-pass guard on translucent DoubleSide spray/mist/wake meshes
  const wfCascade = ctrl.water.group.getObjectByName('vlc-waterfall-cascades');
  assert.equal(wfCascade?.material?.forceSinglePass, true, 'Waterfall cascade material should use forceSinglePass');
  const mistMesh = ctrl.atmosphere.group.getObjectByName('vlc-valley-mist');
  assert.equal(mistMesh?.material?.forceSinglePass, true, 'Valley mist billboards should use forceSinglePass');

  // 5. Frustum-culling hygiene on marina sailboats & butterflies + daytime fireflies hidden
  const sbHull = ctrl.lakesideV3.group.getObjectByName('vlc-v3-marina-sailboats-hull');
  assert.equal(sbHull?.frustumCulled, true);
  assert.ok(Number.isFinite(sbHull?.geometry?.boundingSphere?.radius) && sbHull.geometry.boundingSphere.radius > 1);
  const fireflies = ctrl.atmosphere.group.getObjectByName('vlc-fireflies');
  assert.equal(fireflies?.visible, false, 'Fireflies must stay hidden during daytime');
  const butterflies = ctrl.atmosphere.group.getObjectByName('vlc-butterflies');
  assert.equal(butterflies?.frustumCulled, true, 'Hokkaido butterflies must be frustum-culled');

  // 6. Alpha-card RGB dilation prevents mipmap dark fringing while preserving alpha === 0 & strict no-op at minLinearY=0
  const makeMockCanvas = (w, h, data) => {
    let getCalls = 0, putCalls = 0;
    const buf = new Uint8ClampedArray(data);
    return {
      width: w, height: h,
      getCalls: () => getCalls, putCalls: () => putCalls,
      data: buf,
      getContext: () => ({
        getImageData: () => { getCalls++; return { data: buf, width: w, height: h }; },
        putImageData: (img) => { putCalls++; buf.set(img.data); },
      }),
    };
  };
  const noopCv = makeMockCanvas(2, 2, [20, 24, 18, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  liftDarkTexels(noopCv, 0);
  assert.equal(noopCv.getCalls(), 0, 'liftDarkTexels with minLinearY=0 must be a 100% no-op');
  const liftCv = makeMockCanvas(2, 2, [20, 24, 18, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  liftDarkTexels(liftCv, 0.052);
  assert.equal(liftCv.putCalls(), 1);
  assert.ok(liftCv.data[1] >= 58, `Dark opaque green should lift above 58 sRGB, got ${liftCv.data[1]}`);
  assert.equal(liftCv.data[7], 0, 'Transparent pixel alpha must remain 0');
  assert.ok(liftCv.data[5] >= 58, `Transparent neighbor must receive bled RGB (got G=${liftCv.data[5]}) to prevent black mipmap bleed`);
  const bleedCv = makeMockCanvas(2, 2, [180, 210, 160, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  bleedAlphaCanvas(bleedCv, [220, 224, 212], 0.42);
  assert.equal(bleedCv.data[7], 0, 'bleedAlphaCanvas must preserve transparent alpha === 0');
  assert.ok(bleedCv.data[4] >= 160 && bleedCv.data[5] >= 180, 'bleedAlphaCanvas must bleed lifted RGB into transparent neighbors');

  // 7. EXR PMREM conversion enforces cubeSize=256 (envMapCubeUVHeight=1024) matching env.renderSky(), through a
  //    persistent copy of three's equirect -> cube conversion (same shader name, no per-call material)
  const assetsSrc = readFileSync(resolve(ROOT, 'web/viewer/src/lake-city/assets.js'), 'utf8');
  assert.ok(assetsSrc.includes('new EquirectToCube(256)') && assetsSrc.includes("name: 'CubemapFromEquirect'") && assetsSrc.includes('fromCubemap'),
    'assets.js must convert EXRs via 256px cubemap so envMapCubeUVHeight=1024 matches env.renderSky()');

  ctrl.dispose();
});

test('Photorealistic water & ponds: physical day/night irradiance across all pondMats, Snell HalfFloat refraction, on-demand pond planar reflections, wet lakebed & natural cobbles', () => {
  const viewer = makeStubViewer(cityScene);
  let curRT = null;
  const rtDraws = [];
  viewer.renderer = {
    capabilities: { getMaxAnisotropy: () => 8 },
    shadowMap: { autoUpdate: false, needsUpdate: false },
    getRenderTarget: () => curRT,
    setRenderTarget(rt) { curRT = rt; },
    getClearColor: (c) => c.set(0, 0, 0),
    getClearAlpha: () => 1,
    setClearColor() {},
    clear() {},
    compile() {},
    render(sc) { rtDraws.push({ rt: curRT, override: sc.overrideMaterial }); },
  };
  const ctrl = new LakeCityController(viewer, spec);

  // 1. ALL pondMats + lakes + waterfall/plunge shaders respond to day / dusk / night / aurora (zero glowing night ponds!)
  assert.ok(ctrl.water.pondMats.length >= 6, `Expected >= 6 pond/canal/rill materials, got ${ctrl.water.pondMats.length}`);
  ctrl.water.updateLighting('day', 0);
  for (const m of ctrl.water.pondMats) {
    assert.ok(m.uniforms.uSunIntensity.value >= 0.8, 'Day pond uSunIntensity must be bright');
    assert.ok(m.uniforms.uSkyAmbient.value.length() >= 0.5, 'Day pond uSkyAmbient must be bright');
  }
  ctrl.water.updateLighting('dusk', 0);
  for (const m of ctrl.water.pondMats) {
    assert.ok(m.uniforms.uSunIntensity.value <= 0.05, `Dusk pond ${m.userData.pondId} sunIntensity too bright: ${m.uniforms.uSunIntensity.value}`);
    const amb = m.uniforms.uSkyAmbient.value;
    assert.ok(Math.max(amb.x, amb.y, amb.z) <= 0.07, `Dusk pond ${m.userData.pondId} skyAmbient too bright: ${amb.toArray()}`);
  }
  ctrl.water.updateLighting('night', 0);
  for (const m of [...ctrl.water.allWaterMats, ctrl.water.wfMat, ctrl.water.plungeFoamMat]) {
    assert.ok(m.uniforms.uSunIntensity.value <= 0.02, `Night water uSunIntensity too bright: ${m.uniforms.uSunIntensity.value}`);
    const amb = m.uniforms.uSkyAmbient.value;
    assert.ok(Math.max(amb.x, amb.y, amb.z) <= 0.04, `Night water uSkyAmbient too bright: ${amb.toArray()}`);
  }
  ctrl.water.updateLighting('aurora', 0);
  for (const m of ctrl.water.pondMats) {
    assert.ok(m.uniforms.uSunIntensity.value <= 0.03, 'Aurora pond uSunIntensity must stay dark');
    const amb = m.uniforms.uSkyAmbient.value;
    assert.ok(Math.max(amb.x, amb.y, amb.z) <= 0.05, 'Aurora pond uSkyAmbient must stay dark');
  }
  // Physical optical differentiation: crystal-clear Koi pond vs garden pond vs Lago Sereno vs glacial Aare
  const koiMat = ctrl.water.group.getObjectByName('vlc-pond-forest-spring-pond')?.material;
  const lilyMat = ctrl.water.group.getObjectByName('vlc-pond-east-lily-pond')?.material;
  const aareMat = ctrl.water.group.getObjectByName('vlc-water-aare-west-reach')?.material;
  assert.ok(koiMat && lilyMat && aareMat);
  assert.ok(koiMat.uniforms.uSigmaAbs.value.x < 0.35 && lilyMat.uniforms.uSigmaAbs.value.x > 0.45,
    'Koi spring pond must have lower Beer-Lambert absorption than garden ponds');
  assert.ok(aareMat.uniforms.uScatterCol.value.y > ctrl.water.lakeMesh.material.uniforms.uScatterCol.value.y * 2.0,
    'Glacial Fiume Aare must have higher volume scatter than deep alpine Lago Sereno');

  // 2. sceneDepthRT is HalfFloat LinearFilter color + DepthTexture, rendered with overrideMaterial = null for Snell refraction
  assert.ok(ctrl.water.sceneDepthRT, 'sceneDepthRT must exist');
  assert.equal(ctrl.water.sceneDepthRT.texture.type, THREE.HalfFloatType, 'sceneDepthRT color attachment must be HalfFloatType');
  assert.equal(ctrl.water.sceneDepthRT.texture.minFilter, THREE.LinearFilter, 'sceneDepthRT color must use LinearFilter');
  assert.ok(ctrl.water.sceneDepthRT.depthTexture, 'sceneDepthRT must keep DepthTexture');
  rtDraws.length = 0;
  ctrl.applyPreset('hero_bungalow', { applyMood: true });
  ctrl.syncForCapture(1.5);
  const depthDraw = rtDraws.find((d) => d.rt === ctrl.water.sceneDepthRT);
  assert.ok(depthDraw, 'Expected sceneDepthRT render during syncForCapture');
  assert.equal(depthDraw.override, null, 'sceneDepthRT must render opaque scene with overrideMaterial = null (zero extra shader compiles)');
  assert.equal(ctrl.water.lakeMesh.material.uniforms.uHasUnder.value, 1.0, 'uHasUnder must be 1.0 when sceneDepthRT succeeds');
  assert.equal(ctrl.water.lakeMesh.material.uniforms.uUnderTex.value, ctrl.water.sceneDepthRT.texture, 'uUnderTex must bind sceneDepthRT.texture');

  // 3. On-demand pondReflRT skips completely on lake/hero presets (0.00 ms!) and activates on nearby frustum-visible ponds
  assert.ok(ctrl.water.pondReflRT && ctrl.water.pondReflRT.texture.type === THREE.HalfFloatType);
  assert.equal(ctrl.water.getActivePondId(), null, 'hero_bungalow must NOT render pondReflRT');
  assert.equal(rtDraws.some((d) => d.rt === ctrl.water.pondReflRT), false, 'Zero pondReflRT draws on hero_bungalow');

  rtDraws.length = 0;
  ctrl.applyPreset('kawaguchiko_peak', { applyMood: true });
  ctrl.syncForCapture(1.5);
  assert.equal(ctrl.water.getActivePondId(), null, 'kawaguchiko_peak must NOT render pondReflRT');
  assert.equal(rtDraws.some((d) => d.rt === ctrl.water.pondReflRT), false, 'Zero pondReflRT draws on kawaguchiko_peak');

  rtDraws.length = 0;
  ctrl.applyPreset('east_lily_pond', { applyMood: true });
  ctrl.syncForCapture(1.5);
  assert.equal(ctrl.water.getActivePondId(), 'east-lily-pond', 'east_lily_pond must activate planar pond reflection');
  assert.equal(rtDraws.some((d) => d.rt === ctrl.water.pondReflRT), true, 'Expected pondReflRT draw on east_lily_pond');
  assert.equal(lilyMat.uniforms.uUsePlanar.value, 1.0, 'Active east-lily-pond must set uUsePlanar = 1.0');
  assert.equal(koiMat.uniforms.uUsePlanar.value, 0.0, 'Non-active koi pond must keep uUsePlanar = 0.0');

  rtDraws.length = 0;
  ctrl.applyPreset('interlaken_koi_waterfall', { applyMood: true });
  ctrl.syncForCapture(1.5);
  assert.equal(ctrl.water.getActivePondId(), 'forest-spring-pond', 'interlaken_koi_waterfall must activate planar pond reflection on Koi pond');
  assert.equal(koiMat.uniforms.uUsePlanar.value, 1.0, 'Active Koi pond must set uUsePlanar = 1.0');
  assert.equal(lilyMat.uniforms.uUsePlanar.value, 0.0, 'Non-active lily pond must reset uUsePlanar = 0.0');

  // 4. Submerged terrain bed attribute aSubmerged, local aWaterZ rims/stepping stones, organic Koi boulders, natural cobbles & animated waterfall/plunge shaders
  const terrMesh = ctrl.terrain.group.getObjectByName('vlc-valley-terrain');
  const subAttr = terrMesh?.geometry?.attributes?.aSubmerged;
  const posAttr = terrMesh?.geometry?.attributes?.position;
  assert.ok(subAttr && subAttr.count === posAttr.count, 'terrainGeo must carry per-vertex aSubmerged');
  let posCount = 0, negCount = 0;
  for (let i = 0; i < subAttr.count; i++) {
    const v = subAttr.getX(i);
    assert.ok(Number.isFinite(v), `Non-finite aSubmerged at ${i}`);
    if (v > 0.1) posCount++;
    if (v < -1.0) negCount++;
  }
  assert.ok(posCount > 5000 && negCount > 20000, `Expected both submerged (${posCount}) and dry (${negCount}) terrain vertices`);
  // Point-level accuracy on hero lawn (dry), Lago Sereno (-1.35), elevated Koi pond (+0.28), and park lawn (dry)
  const nearestSub = (px, py) => {
    let bestD = Infinity, bestV = 0;
    for (let i = 0; i < posAttr.count; i++) {
      const dx = posAttr.getX(i) - px, dy = (-posAttr.getZ(i)) - py;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; bestV = subAttr.getX(i); }
    }
    return bestV;
  };
  assert.ok(nearestSub(7.5, 4.0) < -2.0, `Hero lawn must be dry, got aSubmerged=${nearestSub(7.5, 4.0)}`);
  assert.ok(nearestSub(-80.0, 60.0) < -2.0, `Park lawn must be dry, got aSubmerged=${nearestSub(-80.0, 60.0)}`);
  assert.ok(nearestSub(-35.0, -76.0) > 1.5, `Lago Sereno center must be submerged, got aSubmerged=${nearestSub(-35.0, -76.0)}`);
  assert.ok(nearestSub(58.0, 100.0) > 0.5, `Elevated Koi pond (+0.28) center must be submerged, got aSubmerged=${nearestSub(58.0, 100.0)}`);

  for (const [grp, name] of [
    [ctrl.terrain.group, 'vlc-embankments'],
    [ctrl.bridges.group, 'vlc-props-rock'],
    [ctrl.paths.group, 'vlc-paths-pondStone'],
  ]) {
    const m = grp.getObjectByName(name);
    const wz = m?.geometry?.attributes?.aWaterZ;
    assert.ok(wz && wz.count === m.geometry.attributes.position.count, `${name} must carry per-vertex aWaterZ`);
  }

  const koiRocks = ctrl.heritage.group.getObjectByName('vlc-heritage-koi-rocks');
  assert.ok(koiRocks?.geometry?.attributes?.normal?.count > 1000, 'High-detail smooth Koi waterfall boulders must exist');
  const pebInst = ctrl.bridges.group.getObjectByName('vlc-crystal-pebbles');
  assert.ok(pebInst?.userData?.keepInUnderPass === true, 'Spiaggia pebbles must remain visible in underwater refraction pass');
  assert.ok(pebInst.material.roughness >= 0.55, 'Dry Spiaggia cobbles must have matte base roughness >= 0.55');
  // Verify zero pastel Easter-egg pink/lavender/cyan saturation on pebbles (in perceptual sRGB HSL)
  const tmpC = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
  for (let i = 0; i < pebInst.count; i++) {
    pebInst.getColorAt(i, tmpC);
    tmpC.convertLinearToSRGB().getHSL(hsl);
    assert.ok(hsl.s <= 0.25, `Pebble ${i} sRGB saturation ${hsl.s.toFixed(2)} too high (Easter-egg pastel!)`);
  }

  const wfCascade = ctrl.water.group.getObjectByName('vlc-waterfall-cascades');
  const wfPlunge = ctrl.water.group.getObjectByName('vlc-waterfall-plunge-foam');
  assert.ok(wfCascade?.material?.isShaderMaterial && wfCascade.material.forceSinglePass === true);
  assert.ok(wfPlunge?.material?.isShaderMaterial && wfPlunge.material.forceSinglePass === true);
  assert.ok(ctrl.water.group.getObjectByName('vlc-koi-bodies')?.userData?.keepInUnderPass === true);
  assert.ok(ctrl.water.group.getObjectByName('vlc-lily-pads')?.isInstancedMesh);

  // 5. patchShorelineWetBand cache key isolation for waterZ override & useVertexWaterZ
  const u = { uWaterZ: { value: -1.35 }, uRain: { value: 0 } };
  const shDef = patchShorelineWetBand(new THREE.MeshStandardMaterial(), u, { algaeStrength: 0.5, maxRise: 0.45 });
  const shWz = patchShorelineWetBand(new THREE.MeshStandardMaterial(), u, { algaeStrength: 0.5, maxRise: 0.45, waterZ: 0.28 });
  const shV = patchShorelineWetBand(new THREE.MeshStandardMaterial(), u, { algaeStrength: 0.5, maxRise: 0.45, useVertexWaterZ: true });
  assert.notEqual(shDef.customProgramCacheKey(), shWz.customProgramCacheKey());
  assert.notEqual(shDef.customProgramCacheKey(), shV.customProgramCacheKey());
  assert.notEqual(shWz.customProgramCacheKey(), shV.customProgramCacheKey());

  // 6. Regression guards: water.update() preserves dusk/night/aurora caps, grazing vertical reflection ribbons,
  //    uReflPlaneY elevation gate, indexed smooth pebbles & granite rock shader chaining.
  viewer.env = {
    sunDir: new THREE.Vector3(0.2, -0.07, 0.9).normalize(),
    sun: { intensity: 0.20, color: new THREE.Color('#8fa6d8') },
    fog: { color: new THREE.Color('#394f7a'), density: 0.00072 },
  };
  ctrl.water.updateLighting('dusk', 0);
  ctrl.water.update(1.5, viewer.camera, 0, 10);
  assert.ok(ctrl.water.lakeMesh.material.uniforms.uSunIntensity.value <= 0.031,
    `water.update() must not clobber dusk uSunIntensity above 0.03 (got ${ctrl.water.lakeMesh.material.uniforms.uSunIntensity.value})`);
  ctrl.water.updateLighting('aurora', 0);
  ctrl.water.update(1.5, viewer.camera, 0, 11);
  assert.ok(ctrl.water.pondMats[0].uniforms.uSunIntensity.value <= 0.021,
    `water.update() must not clobber aurora uSunIntensity above 0.02 (got ${ctrl.water.pondMats[0].uniforms.uSunIntensity.value})`);

  const lakeFrag = ctrl.water.lakeMesh.material.fragmentShader;
  assert.ok(lakeFrag.includes('nLong') && lakeFrag.includes('nVertRefl'),
    'LAKE_FRAG must use longitudinal slope nLong/nVertRefl so horizontal lake views produce vertical reflection ribbons');
  assert.ok(lakeFrag.includes('uReflPlaneY') && lakeFrag.includes('planeOk'),
    'LAKE_FRAG must gate planar reflections by uReflPlaneY to prevent elevation leakage on merged pocket ponds/canals');
  assert.ok(pebInst.geometry.index && pebInst.geometry.index.count > 200,
    'Spiaggia cobble geometry must be indexed smooth-normal geometry (zero flat-shaded non-indexed facets)');
  assert.ok(koiRocks.material.userData?.__vlcGranite && koiRocks.material.userData?.__vlcShoreWet,
    'Koi waterfall boulders must chain patchGraniteRock + patchShorelineWetBand');
  const propRocks = ctrl.bridges.group.getObjectByName('vlc-props-rock');
  assert.ok(propRocks?.material?.userData?.__vlcGranite && propRocks?.material?.userData?.__vlcShoreWet,
    'Pond/cascade boulders in bridges-props must chain patchGraniteRock + patchShorelineWetBand');

  ctrl.dispose();
});

test('Tamed non-shiny water gloss, per-lake winter glacier snow/ice shader, smooth freeze animation & prewarmed winter snowfall', () => {
  const viewer = makeStubViewer(cityScene);
  let curRT = null;
  let snowSeenVisibleInCompile = false;
  viewer.renderer = {
    capabilities: { getMaxAnisotropy: () => 8 },
    shadowMap: { autoUpdate: false, needsUpdate: false },
    getRenderTarget: () => curRT,
    setRenderTarget(rt) { curRT = rt; },
    getClearColor: (c) => c.set(0, 0, 0),
    getClearAlpha: () => 1,
    setClearColor() {},
    clear() {},
    compile(grp) {
      const sn = grp?.getObjectByName?.('vlc-winter-snow');
      if (sn && sn.visible) snowSeenVisibleInCompile = true;
    },
    render() {},
  };
  const ctrl = new LakeCityController(viewer, spec);

  // 1. Tamed liquid Fresnel (<= 0.50 rough-surface cap, zero 0.94 chrome cap, zero + 0.03 * uCalm floor) & Smith-masked GGX sun path
  const lakeFrag = ctrl.water.lakeMesh?.material?.fragmentShader || '';
  assert.ok(!lakeFrag.includes('mix(0.94, 0.50'), 'Legacy 0.94 chrome mirror Fresnel cap must be removed');
  assert.ok(!lakeFrag.includes('+ 0.03 * uCalm'), 'Legacy + 0.03 * uCalm mirror floor boost must be removed');
  const capMatch = lakeFrag.match(/baseLakeCap\s*=\s*mix\(([\d.]+),\s*([\d.]+),\s*lowSun\)/);
  assert.ok(capMatch, 'LAKE_FRAG must define calibrated day/golden baseLakeCap');
  const [, dayFres, goldenFres] = capMatch.map(Number);
  assert.ok(dayFres <= 0.52 && goldenFres <= 0.46, `Expected restrained day (${dayFres}) & golden (${goldenFres}) Fresnel caps`);
  const fresMatch = lakeFrag.match(/mix\(mix\(baseLakeCap,\s*([\d.]+),\s*overcastAmt\),\s*([\d.]+),\s*uGlacial\)/);
  assert.ok(fresMatch, 'LAKE_FRAG must define calibrated overcast/glacial maxFres');
  const [, overcastFres, glacialFres] = fresMatch.map(Number);
  assert.ok(overcastFres <= 0.50 && glacialFres <= 0.40, `Expected overcast (${overcastFres}) & glacial (${glacialFres}) Fresnel caps lowered`);
  assert.ok(lakeFrag.includes('Dggx * gSmith') && lakeFrag.includes('glintRaw * 1.45'),
    'LAKE_FRAG must use Smith-masked GGX & soft specular compression');
  assert.ok(lakeFrag.includes('uniform float uFreeze;') && lakeFrag.includes('iceCrack(') && lakeFrag.includes('snowDriftH(') && lakeFrag.includes('freezeFront'),
    'LAKE_FRAG must include uFreeze glacier ice cracks, sastrugi snow drifts & freezeFront');
  assert.ok(!lakeFrag.includes('nightReflBounce'), 'Matte snow drifts must not receive planar mirror reflections');

  // 2. Default boot state: ALL water bodies strictly liquid (uFreeze === 0) & winter snowfall hidden (0 draws!)
  const snowObj = ctrl.atmosphere.group.getObjectByName('vlc-winter-snow');
  assert.ok(snowObj && snowObj.isPoints, 'vlc-winter-snow Points batch must exist');
  assert.equal(snowObj.visible, false, 'vlc-winter-snow must be hidden in default summer/liquid mode');
  const allIds = ['lago-sereno', 'lago-thun', 'lago-brienz-bhojtal', 'surya-sarovar', 'aare-rivers', 'ponds'];
  const bootState = ctrl.getLakeFrozenState();
  for (const id of allIds) {
    assert.equal(bootState[id], false, `Default boot state for ${id} must be liquid (false)`);
    for (const m of ctrl.water.lakeFreezeGroups[id].mats) {
      assert.equal(m.uniforms.uFreeze.value, 0, `Default uFreeze for ${id} must be 0`);
    }
  }
  assert.ok(ctrl.water.allWaterMats.every((m) => m.uniforms.uFreeze.value === 0));

  // Prewarm compiles vlc-winter-snow and restores visible === false
  ctrl.prewarmShaders();
  assert.equal(snowSeenVisibleInCompile, true, 'prewarmShaders must prewarm vlc-winter-snow');
  assert.equal(snowObj.visible, false, 'prewarmShaders must restore vlc-winter-snow.visible to false');

  // 3. Per-lake independent freeze isolation: freezing ONLY lago-sereno leaves all other 5 bodies strictly at 0
  assert.equal(ctrl.setLakeFrozen('nonexistent-lake', true), false, 'Unknown lake id must return false safely');
  assert.equal(ctrl.setLakeFrozen('lago-sereno', true), true);
  assert.equal(ctrl.water.lakeFreezeGroups['lago-sereno'].mats[0].uniforms.uFreeze.value, 1);
  for (const otherId of ['lago-thun', 'lago-brienz-bhojtal', 'surya-sarovar', 'aare-rivers', 'ponds']) {
    assert.equal(ctrl.getLakeFrozenState()[otherId], false, `${otherId} must remain liquid when only lago-sereno freezes`);
    for (const m of ctrl.water.lakeFreezeGroups[otherId].mats) {
      assert.equal(m.uniforms.uFreeze.value, 0, `${otherId} uFreeze must stay 0 when only lago-sereno freezes`);
    }
  }
  // Swan wake hidden on frozen lago-sereno while motorboat trails on liquid Surya Sarovar / Brienz stay visible
  assert.equal(ctrl.water.swanWakeInst.visible, false, 'Swan wakes must hide when lago-sereno is frozen');
  assert.equal(ctrl.water.wakeBoatTrailInst.visible, true, 'Motorboat V-wakes stay visible while Surya Sarovar & Brienz are liquid');
  // Snowfall auto-activates when freezing a lake
  assert.equal(snowObj.visible, true, 'Winter snowfall must activate when a lake is frozen and snowfall is enabled');

  // Snowfall toggle & rain suppression edge cases
  ctrl.setWinterSnowfall(false);
  assert.equal(snowObj.visible, false, 'setWinterSnowfall(false) must hide snowfall even while lakes are frozen');
  // Freezing only surya-sarovar immediately zeroes its 2 motorboat wake trail scales while keeping Brienz's wake trail non-zero
  ctrl.setLakeFrozen('surya-sarovar', true);
  assert.equal(snowObj.visible, false, 'Freezing another lake must respect user snowfall OFF preference');
  {
    const wm = new THREE.Matrix4();
    const col0Len = (m) => Math.hypot(m.elements[0], m.elements[1], m.elements[2]);
    ctrl.water.wakeBoatTrailInst.getMatrixAt(0, wm);
    assert.equal(col0Len(wm), 0, 'Surya Sarovar motorboat 0 wake trail must scale to 0 immediately when Surya Sarovar freezes');
    ctrl.water.wakeBoatTrailInst.getMatrixAt(2, wm);
    assert.ok(col0Len(wm) > 0.5, 'Liquid Brienz motorboat 2 wake trail must remain full scale when only Surya Sarovar freezes');
  }
  ctrl.setWinterSnowfall(true);
  assert.equal(snowObj.visible, true, 'setWinterSnowfall(true) must re-enable snowfall');
  ctrl.setRain(true);
  assert.equal(snowObj.visible, false, 'Rain must suppress winter snowfall cleanly');
  ctrl.setRain(false);
  assert.equal(snowObj.visible, true, 'Turning rain off resumes winter snowfall while frozen');

  // Switching to a rainy preset suppresses winter snowfall immediately, and aurora grade immediately tints snowfall
  ctrl.applyPreset('monsoon_home_garden', { applyMood: true });
  assert.equal(snowObj.visible, false, 'Applying a rainy preset must suppress winter snowfall immediately');
  ctrl.applyPreset('kawaguchiko_peak', { applyMood: true });
  assert.equal(snowObj.visible, true, 'Applying a dry preset restores winter snowfall while frozen');
  ctrl.updateLighting('aurora');
  assert.equal(snowObj.material.color.getHexString(), 'd4f8f4', 'Aurora grade must immediately tint winterSnow material');
  ctrl.updateLighting('day');

  // uIsPond separates pond Fresnel (0.60) from lakes (0.62) & glacial Fiume Aare (0.38) independently of planar availability
  assert.equal(ctrl.water.lakeMesh.material.uniforms.uIsPond.value, 0, 'Lake material must have uIsPond === 0');
  assert.ok(ctrl.water.pondMats.every((m) => m.uniforms.uIsPond.value === 1), 'All pond/canal/rill materials must have uIsPond === 1');

  // Driving/idling a boat on frozen Lago Sereno zeroes vertical wave bobbing (no bobbing through solid glacier ice!)
  ctrl.boats.stepDrive(0.016, { forward: 0, strafe: 0, turn: 0, run: false }, 1.23, 1.0);
  const frozenY1 = ctrl.boats.getActiveMesh().position.y;
  ctrl.boats.stepDrive(0.016, { forward: 0, strafe: 0, turn: 0, run: false }, 2.71, 1.0);
  const frozenY2 = ctrl.boats.getActiveMesh().position.y;
  assert.equal(frozenY1, frozenY2, 'Hero boat must not bob vertically when Lago Sereno is frozen (freeze === 1)');

  // Freezing brienz too hides all motorboat V-wakes
  ctrl.setLakeFrozen('lago-brienz-bhojtal', true);
  assert.equal(ctrl.water.wakeBoatTrailInst.visible, false, 'All motorboat V-wakes must hide when Surya Sarovar & Brienz are frozen');

  // 4. Freeze all & thaw all
  assert.equal(ctrl.setLakeFrozen('all', true), true);
  for (const id of allIds) {
    assert.equal(ctrl.getLakeFrozenState()[id], true, `'all' must mark ${id} frozen`);
    for (const m of ctrl.water.lakeFreezeGroups[id].mats) {
      assert.equal(m.uniforms.uFreeze.value, 1, `'all' must set ${id} uFreeze === 1`);
    }
  }
  assert.equal(ctrl.setLakeFrozen('all', false), true);
  for (const id of allIds) {
    assert.equal(ctrl.getLakeFrozenState()[id], false, `Thaw 'all' must restore ${id} to false`);
    for (const m of ctrl.water.lakeFreezeGroups[id].mats) {
      assert.equal(m.uniforms.uFreeze.value, 0, `Thaw 'all' must restore ${id} uFreeze === 0`);
    }
  }
  assert.equal(snowObj.visible, false, 'Thawing all lakes must hide snowfall cleanly');
  assert.equal(ctrl.water.swanWakeInst.visible, true, 'Thawing restores swan wakes');
  assert.equal(ctrl.water.wakeBoatTrailInst.visible, true, 'Thawing restores motorboat wakes');

  // 5. Smooth live uFreeze transition (~1.3 s) when unpaused + instant snap in syncForCapture() + toggleGlacierAll()
  viewer.paused = false;
  ctrl.setLakeFrozen('lago-thun', true, { instant: false });
  const thunMat = ctrl.water.lakeFreezeGroups['lago-thun'].mats[0];
  assert.equal(thunMat.uniforms.uFreeze.value, 0, 'Non-instant live freeze starts at 0');
  for (let s = 1; s <= 15; s++) ctrl.updateWorld(0.04, s * 0.04); // 0.60 s elapsed
  assert.ok(thunMat.uniforms.uFreeze.value > 0.2 && thunMat.uniforms.uFreeze.value < 0.85,
    `Expected mid-transition uFreeze in (0.2, 0.85) at 0.6s, got ${thunMat.uniforms.uFreeze.value}`);
  ctrl.syncForCapture(2.0);
  assert.equal(thunMat.uniforms.uFreeze.value, 1, 'syncForCapture must snap uFreeze immediately to target');

  viewer.paused = true;
  ctrl.setLakeFrozen('all', false, { instant: true });
  assert.equal(ctrl.toggleGlacierAll(), true);
  assert.equal(ctrl.getLakeFrozenState()['lago-sereno'], true);
  assert.equal(ctrl.toggleGlacierAll(), false);
  assert.equal(ctrl.getLakeFrozenState()['lago-sereno'], false);

  ctrl.dispose();
});

test('Boat multi-view camera switcher ([C] & Boat HUD), same-position Boat->Avatar & Boat->Activa transitions (liquid & frozen)', () => {
  // Lightweight mock DOM & window for testing Boat HUD buttons and keyboard [C]
  const winListeners = new Map();
  const makeEl = (tag) => {
    const attrs = new Map();
    const classes = new Set();
    const el = {
      tagName: tag.toUpperCase(),
      children: [],
      dataset: {},
      style: {},
      hidden: false,
      value: '',
      _text: '',
      _html: '',
      parentElement: null,
      classList: { toggle(k, on) { if (on) classes.add(k); else classes.delete(k); } },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k); },
      appendChild(ch) { ch.parentElement = el; el.children.push(ch); return ch; },
      append(...items) { for (const ch of items) el.appendChild(ch); },
      remove() {
        if (el.parentElement) {
          const i = el.parentElement.children.indexOf(el);
          if (i >= 0) el.parentElement.children.splice(i, 1);
        }
      },
      contains(t) { return t === el || el.children.some((c) => c.contains?.(t)); },
      blur() {},
      focus() {},
      getContext() { return null; },
      addEventListener() {},
      removeEventListener() {},
      querySelector(sel) {
        if (sel === '[data-actions]') return el._actionsRow || null;
        if (sel === '[data-spd]') return el._spdEl || null;
        if (sel === '[data-unit]') return el._unitEl || null;
        if (sel === '[data-sub]') return el._subEl || null;
        return null;
      },
      set innerHTML(v) {
        el._html = String(v);
        if (el._html === '') el.children.length = 0;
        if (el._html.includes('data-actions')) {
          el._spdEl = makeEl('strong');
          el._unitEl = makeEl('span');
          el._subEl = makeEl('div');
          el._actionsRow = makeEl('div');
        }
      },
      get innerHTML() { return el._html; },
      set textContent(v) { el._text = String(v); },
      get textContent() { return el._text; },
    };
    return el;
  };
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const headEl = makeEl('head');
  const parentEl = makeEl('div');
  const canvasEl = makeEl('canvas');
  parentEl.appendChild(canvasEl);
  globalThis.document = {
    head: headEl,
    activeElement: null,
    getElementById: () => null,
    createElement: (tag) => makeEl(tag),
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.window = {
    addEventListener(evt, fn) {
      if (!winListeners.has(evt)) winListeners.set(evt, []);
      winListeners.get(evt).push(fn);
    },
    removeEventListener(evt, fn) {
      const arr = winListeners.get(evt);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchKey(key) {
      let prevented = false;
      const ev = {
        key, metaKey: false, ctrlKey: false, altKey: false, repeat: false,
        target: canvasEl,
        preventDefault() { prevented = true; },
        stopImmediatePropagation() {},
      };
      for (const fn of [...(winListeners.get('keydown') || [])]) fn(ev);
      return prevented;
    },
  };

  let ctrl;
  try {
    const viewer = makeStubViewer(cityScene);
    viewer.canvas = canvasEl;
    ctrl = new LakeCityController(viewer, spec);

    // 1. Boat camera view cycling: 'chase' -> 'helm' -> 'angle' -> 'chase' via API, [C] key, AND Boat HUD button
    ctrl.toggleBoat('riva');
    assert.equal(ctrl.boating, true);
    assert.equal(ctrl.boatViewMode, 'chase');
    assert.equal(ctrl.avatar.visible, true);
    assert.equal(ctrl.avatar.firstPerson, false);
    const posChase = viewer.camera.position.clone();

    const boatButtons = () => ctrl.cardEl.querySelector('[data-actions]').children;
    const labels0 = boatButtons().map((b) => b.textContent);
    assert.ok(labels0.includes('Mahogany Riva'), 'Boat HUD must include Mahogany Riva');
    assert.ok(labels0.includes('Rowboat'), 'Boat HUD must include Rowboat');
    assert.ok(labels0.includes('View: 3rd Person [C]'), `Expected View button in Boat HUD, got ${labels0.join(', ')}`);
    assert.ok(labels0.includes('Avatar [V]'), 'Boat HUD must include Avatar [V]');
    assert.ok(labels0.includes('Activa [G]'), 'Boat HUD must include Activa [G]');
    assert.ok(labels0.includes('Exit [Esc]'), 'Boat HUD must include Exit [Esc]');

    // Press [C] -> Captain 1st-Person Helm view
    assert.equal(globalThis.window.dispatchKey('c'), true, 'Pressing C in Boat mode must be handled');
    assert.equal(ctrl.boatViewMode, 'helm');
    assert.equal(ctrl.avatar.visible, false, 'Captain helm view must hide avatar head from lens');
    assert.equal(ctrl.avatar.firstPerson, true);
    ctrl.updateWalkFrame(1 / 60);
    const posHelm = viewer.camera.position.clone();
    const seatW = ctrl.boats.getSeatWorld();
    assert.ok(Math.abs(posHelm.y - (seatW.y + 0.64)) < 0.08, `Helm camera height ${posHelm.y} should sit near captain eye ${seatW.y + 0.64}`);
    assert.ok(posHelm.distanceTo(posChase) > 3.5, 'Helm view must differ distinctly from Chase view');
    assert.ok(boatButtons().some((b) => b.textContent === 'View: Captain [C]'), 'Boat HUD button must update to View: Captain [C]');

    // Click View button on Boat HUD -> 3rd-Angle Low 3/4 Bow view
    const viewBtn = boatButtons().find((b) => b.textContent.startsWith('View:'));
    viewBtn.onclick({ preventDefault() {}, stopPropagation() {} });
    assert.equal(ctrl.boatViewMode, 'angle');
    assert.equal(ctrl.avatar.visible, true, '3rd-Angle bow view must keep captain visible');
    assert.equal(ctrl.avatar.firstPerson, false);
    ctrl.updateWalkFrame(1 / 60);
    const posAngle = viewer.camera.position.clone();
    assert.ok(posAngle.distanceTo(posChase) > 4.0 && posAngle.distanceTo(posHelm) > 3.5,
      '3rd-Angle bow camera must be distinct from both Chase and Helm cameras');
    assert.ok(posAngle.distanceTo(seatW) < 10.0, '3rd-Angle bow camera must stay close to boat');
    assert.ok(boatButtons().some((b) => b.textContent === 'View: 3rd Angle [C]'));

    // Cycle back to 'chase'
    assert.equal(ctrl.cycleBoatView(), 'chase');
    assert.equal(ctrl.avatar.visible, true);

    // 2. Boat -> Avatar & Boat -> Activa on LIQUID lake near Punta Bellagio Riva Pier ([-43.5, -49])
    const rivaSt = ctrl.boats.getActiveState();
    rivaSt.x = -43.5; rivaSt.y = -49.0; rivaSt.yaw = -Math.PI * 0.42; rivaSt.speed = 0;
    ctrl.toggleAvatar();
    assert.equal(ctrl.boating, false);
    assert.equal(ctrl.avatarMode, true);
    const avPlanX = viewer.walker.position.x, avPlanY = -viewer.walker.position.z;
    const distFromBoatLiquid = Math.hypot(avPlanX - (-43.5), avPlanY - (-49.0));
    const distFromVilla = Math.hypot(avPlanX - 2.63, avPlanY - (-15.2));
    assert.equal(ctrl.sampler.isWater(avPlanX, avPlanY, 0), false, 'Boat->Avatar on liquid lake must land dry');
    assert.ok(distFromBoatLiquid < 22, `Expected Boat->Avatar near Punta Bellagio pier (<22 m), got ${distFromBoatLiquid.toFixed(1)} m`);
    assert.ok(distFromVilla > 35, `Must NOT teleport back to Villa Aurelia (dist ${distFromVilla.toFixed(1)} m)`);

    // Re-enter Boat on liquid lake -> press Activa [G] button on Boat HUD
    ctrl.toggleBoat('riva');
    ctrl.boats.getActiveState().x = -43.5;
    ctrl.boats.getActiveState().y = -49.0;
    const activaHudBtn = boatButtons().find((b) => b.textContent === 'Activa [G]');
    assert.ok(activaHudBtn);
    activaHudBtn.onclick({ preventDefault() {}, stopPropagation() {} });
    assert.equal(ctrl.boating, false);
    assert.equal(ctrl.ridingActiva, true);
    const acX = ctrl.activa.position.x, acY = -ctrl.activa.position.z;
    assert.equal(ctrl.sampler.isWater(acX, acY, 0), false, 'Boat->Activa on liquid lake must land dry');
    assert.equal(ctrl.activa._canOccupyPlan(acX, acY), true, 'Boat->Activa landing must be rideable');
    assert.ok(Math.hypot(acX - (-43.5), acY - (-49.0)) < 22, 'Boat->Activa must spawn at nearest pier/shore to boat, NOT Villa Aurelia');

    // 3. Liquid lake FAR from piers (55, -75) -> spiral search lands on nearest dry shore
    ctrl.toggleBoat('riva');
    ctrl.boats.getActiveState().x = 55.0;
    ctrl.boats.getActiveState().y = -75.0;
    ctrl.toggleActiva();
    const farX = ctrl.activa.position.x, farY = -ctrl.activa.position.z;
    assert.equal(ctrl.sampler.isWater(farX, farY, 0), false, 'Mid-lake Boat->Activa spiral landing must be dry');
    assert.equal(ctrl.activa._canOccupyPlan(farX, farY), true, 'Mid-lake spiral landing must be rideable');
    assert.ok(Math.hypot(farX - 55.0, farY - (-75.0)) < 55, 'Mid-lake spiral landing must find nearest shore within 55 m');

    // 4. Boat -> Avatar & Boat -> Activa on FROZEN lake -> directly onto frozen glacier ice beside the boat!
    // (-20, -68) is deep open Lago Sereno water (12.4 m from shore/islands)
    ctrl.setLakeFrozen('lago-sereno', true);
    ctrl.toggleBoat('riva');
    ctrl.boats.getActiveState().x = -20.0;
    ctrl.boats.getActiveState().y = -68.0;
    ctrl.boats.getActiveState().yaw = 0.0;
    ctrl.toggleAvatar();
    assert.equal(ctrl.boating, false);
    assert.equal(ctrl.avatarMode, true);
    const fAvX = viewer.walker.position.x, fAvY = -viewer.walker.position.z;
    const fAvDist = Math.hypot(fAvX - (-20.0), fAvY - (-68.0));
    assert.ok(ctrl.sampler.isFrozenIceAt(fAvX, fAvY, 0.2), 'Boat->Avatar on frozen lake must land on frozen glacier ice');
    assert.ok(fAvDist >= 2.2 && fAvDist <= 4.6, `Expected Avatar beside boat (2.2..4.6 m), got ${fAvDist.toFixed(2)} m`);
    assert.ok(Math.abs(viewer.walker.position.y - (spec.lake.waterZ + 0.015)) <= 0.05);

    // Avatar standing on frozen ice -> toggleActiva() mounts Activa RIGHT on the ice!
    ctrl.toggleActiva();
    assert.equal(ctrl.ridingActiva, true);
    assert.ok(Math.hypot(ctrl.activa.position.x - fAvX, (-ctrl.activa.position.z) - fAvY) < 2.0,
      'Starting Activa while Avatar stands on frozen ice must place Activa at Avatar ice location');
    assert.ok(ctrl.sampler.isFrozenIceAt(ctrl.activa.position.x, -ctrl.activa.position.z, 0.2));

    // Boat -> Activa directly on frozen Lago Sereno beside the boat
    ctrl.toggleBoat('riva');
    ctrl.boats.getActiveState().x = -20.0;
    ctrl.boats.getActiveState().y = -68.0;
    ctrl.boats.getActiveState().yaw = 0.0;
    ctrl.toggleActiva();
    assert.equal(ctrl.ridingActiva, true);
    const fAcX = ctrl.activa.position.x, fAcY = -ctrl.activa.position.z;
    const fAcDist = Math.hypot(fAcX - (-20.0), fAcY - (-68.0));
    assert.ok(ctrl.sampler.isFrozenIceAt(fAcX, fAcY, 0.2), 'Boat->Activa on frozen lake must land directly on frozen glacier ice');
    assert.ok(fAcDist >= 2.2 && fAcDist <= 4.6, `Expected Activa beside boat (2.2..4.6 m), got ${fAcDist.toFixed(2)} m`);
    assert.ok(Math.abs(ctrl.activa.position.y - (spec.lake.waterZ + 0.015)) <= 0.025);

    // 5. Orbit -> Avatar still spawns at Villa Aurelia (backward compatibility)
    ctrl.exitToOrbit();
    ctrl.toggleAvatar();
    const sp = spec.avatar.spawn;
    assert.ok(Math.hypot(viewer.walker.position.x - sp[0], (-viewer.walker.position.z) - sp[1]) < 0.5,
      'Orbit->Avatar must preserve Villa Aurelia spawn');
  } finally {
    ctrl?.dispose();
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
  }
});

test('Per-lake walkable & drivable glacier ice colliders, shore<->ice transitions, Raj Niwas protection, snow spray/audio & safe thaw rescue', () => {
  const viewer = makeStubViewer(cityScene);
  const dummyGeo = new THREE.PlaneGeometry(1, 1);
  dummyGeo.rotateX(-Math.PI / 2);
  dummyGeo.translate(0, -999, 0);
  viewer.walker = new Walker(dummyGeo, new THREE.Box3(new THREE.Vector3(-20, -2, -30), new THREE.Vector3(30, 12, 20)));
  const ctrl = new LakeCityController(viewer, spec);

  const allIds = ['lago-sereno', 'lago-thun', 'lago-brienz-bhojtal', 'surya-sarovar', 'aare-rivers', 'ponds'];
  const wz = spec.lake.waterZ;

  // 1. Every iceFloorGeo triangle has strict upward normal (+Y) so Walker.groundHeight always catches it
  const tri = new THREE.Triangle(), nrm = new THREE.Vector3();
  for (const id of allIds) {
    const cols = ctrl.terrain.waterColliderGeos[id];
    assert.ok(cols?.barrierGeo && cols?.iceFloorGeo, `Missing waterColliderGeos for ${id}`);
    const p = cols.iceFloorGeo.attributes.position;
    assert.ok(p.count >= 18, `Empty iceFloorGeo for ${id}`);
    for (let i = 0; i < p.count; i += 3) {
      tri.a.fromBufferAttribute(p, i);
      tri.b.fromBufferAttribute(p, i + 1);
      tri.c.fromBufferAttribute(p, i + 2);
      tri.getNormal(nrm);
      assert.ok(nrm.y > 0.99, `Ice triangle in ${id} has non-upward normal y=${nrm.y}`);
    }
  }

  // 2. Default boot (all liquid): barrierBVH active, iceFloorBVH absent, Activa blocked on open Lago Sereno (-20, -68)
  for (const id of allIds) {
    const pair = ctrl._waterBodyBVHs[id];
    assert.equal(viewer.walker.optionalBVHs.includes(pair.barrierBVH), true, `${id} barrierBVH must be active when liquid`);
    assert.equal(viewer.walker.optionalBVHs.includes(pair.iceFloorBVH), false, `${id} iceFloorBVH must NOT be active when liquid`);
  }
  assert.equal(ctrl.activa._canOccupyPlan(-20, -68), false, 'Liquid Lago Sereno must block Activa');
  assert.equal(ctrl.sampler.surfaceAt(-20, -68).id, 'water');

  // Real Walker stopped by liquid Lago Sereno shoreline barrier
  viewer.walker.teleport(s2t(0, -21, -0.55), Math.PI, 0);
  for (let i = 0; i < 120; i++) viewer.walker.update(1 / 60, { forward: 1, strafe: 0, run: true });
  assert.ok(-viewer.walker.position.z > -25.0, `Liquid Lago Sereno barrier must stop Walker near shore, got y=${(-viewer.walker.position.z).toFixed(2)}`);

  // 3. Freeze ONLY lago-sereno: isolated BVH swap, surfaceAt === 'ice', other lakes stay blocked!
  assert.equal(ctrl.setLakeFrozen('lago-sereno', true), true);
  assert.equal(viewer.walker.optionalBVHs.includes(ctrl._waterBodyBVHs['lago-sereno'].iceFloorBVH), true);
  assert.equal(viewer.walker.optionalBVHs.includes(ctrl._waterBodyBVHs['lago-sereno'].barrierBVH), false);
  for (const otherId of ['lago-thun', 'lago-brienz-bhojtal', 'surya-sarovar', 'aare-rivers', 'ponds']) {
    assert.equal(viewer.walker.optionalBVHs.includes(ctrl._waterBodyBVHs[otherId].barrierBVH), true, `${otherId} barrierBVH must remain active`);
    assert.equal(viewer.walker.optionalBVHs.includes(ctrl._waterBodyBVHs[otherId].iceFloorBVH), false, `${otherId} iceFloorBVH must remain inactive`);
  }
  assert.equal(ctrl.activa._canOccupyPlan(-20, -68), true, 'Frozen Lago Sereno must allow Activa');
  assert.equal(ctrl.activa._canOccupyPlan(256, -64), false, 'Liquid Lago Brienz · Bhojtal must stay blocked');
  assert.equal(ctrl.activa._canOccupyPlan(78, 26), false, 'Liquid East Lily Pond must stay blocked');
  assert.equal(ctrl.sampler.surfaceAt(-20, -68).id, 'ice');
  assert.equal(ctrl.sampler.surfaceAt(-20, -68).gripDry, 0.44);

  // Raj Niwas plinth blocks BOTH Activa and real Walker on frozen Lago Sereno
  assert.equal(ctrl.activa._canOccupyPlan(-46, -96), false, 'Raj Niwas plinth must block Activa on frozen Lago Sereno');
  viewer.walker.teleport(s2t(-24, -96, wz + 0.02), Math.PI * 0.5, 0);
  for (let i = 0; i < 180; i++) viewer.walker.update(1 / 60, { forward: 1, strafe: 0, run: true });
  assert.ok(viewer.walker.position.x > -31.5, `Raj Niwas obstacle must stop Walker outside plinth, got x=${viewer.walker.position.x.toFixed(2)}`);

  // 4. Real Walker walks smoothly from dry shore -> onto frozen Lago Sereno -> back up onto dry shore
  viewer.walker.teleport(s2t(0, -21, -0.55), Math.PI, 0);
  let maxAir = 0;
  for (let i = 0; i < 240; i++) {
    viewer.walker.update(1 / 60, { forward: 1, strafe: 0, run: true });
    maxAir = Math.max(maxAir, viewer.walker.airTime);
  }
  assert.ok(-viewer.walker.position.z < -34.0, `Walker should walk smoothly onto frozen Lago Sereno, reached planY=${(-viewer.walker.position.z).toFixed(1)}`);
  assert.ok(Math.abs(viewer.walker.position.y - (wz + 0.015)) <= 0.02, `Walker ice height err: ${viewer.walker.position.y}`);
  assert.equal(viewer.walker.onGround, true);
  assert.equal(maxAir, 0, 'Walker shore->ice transition must have zero drop gap');
  viewer.walker.yaw = 0;
  for (let i = 0; i < 280; i++) viewer.walker.update(1 / 60, { forward: 1, strafe: 0, run: true });
  assert.ok(-viewer.walker.position.z > -20.0, `Walker should walk back onto dry shore, reached planY=${(-viewer.walker.position.z).toFixed(1)}`);
  assert.ok(viewer.walker.position.y > -0.7, 'Walker should climb back to dry shore elevation');

  // 5. Activa drives smoothly over frozen Lago Sereno (<= 2 cm ground err) + shore->ice + snow spray & ice audio
  ctrl.toggleActiva();
  ctrl.activa.teleportToPlan(0, -19, Math.PI); // Start on dry promenade heading south onto frozen Lago Sereno
  let maxIceErr = 0;
  for (let i = 0; i < 260; i++) {
    viewer.time += 1 / 60;
    ctrl.activa.step(1 / 60, { forward: 1, strafe: 0, turn: 0, run: false });
    if (ctrl.sampler.isFrozenIceAt(ctrl.activa.position.x, -ctrl.activa.position.z, -1.5)) {
      maxIceErr = Math.max(maxIceErr, Math.abs(ctrl.activa.position.y - (wz + 0.015)));
    }
  }
  assert.ok(-ctrl.activa.position.z < -35.0, `Activa should drive onto frozen Lago Sereno, reached planY=${(-ctrl.activa.position.z).toFixed(1)}`);
  assert.ok(maxIceErr <= 0.02, `Activa ice tire error ${(maxIceErr * 100).toFixed(2)} cm > 2.0 cm`);

  // Verify 'snow' particles & 'ice' audio telemetry when riding/walking on frozen ice
  viewer.readInput = () => ({ forward: 1, strafe: 0, turn: 0, run: false });
  ctrl.activa.speed = 6.0;
  for (let i = 0; i < 20; i++) {
    viewer.time += 1 / 60;
    ctrl.updateWalkFrame(1 / 60);
    ctrl.updateWorld(1 / 60, viewer.time);
  }
  const sprayObj = ctrl.life.group.getObjectByName('vlc-surface-particles');
  assert.equal(sprayObj?.visible, true, 'Driving Activa on frozen ice must emit visible snow spray particles');
  ctrl.audio.triggerFootstep('ice', { wet: 0, running: false });
  assert.ok(ctrl.audio.getTelemetry().distinctSurfaces.includes('ice'), 'Audio telemetry must record distinct ice surface');

  // 6. Safe Thaw Rescue for BOTH riding Activa AND walking Avatar
  assert.ok(ctrl.sampler.isWater(ctrl.activa.position.x, -ctrl.activa.position.z, 0), 'Activa should be out on frozen lake before thaw');
  ctrl.setLakeFrozen('lago-sereno', false);
  assert.equal(ctrl.sampler.isWater(ctrl.activa.position.x, -ctrl.activa.position.z, 0), false,
    'Thawing Lago Sereno must rescue riding Activa cleanly back onto dry shore');
  assert.equal(viewer.walker.optionalBVHs.includes(ctrl._waterBodyBVHs['lago-sereno'].barrierBVH), true);
  assert.equal(viewer.walker.optionalBVHs.includes(ctrl._waterBodyBVHs['lago-sereno'].iceFloorBVH), false);

  // Thaw rescue for walking Avatar standing on frozen Lago Sereno (-20, -68)
  ctrl.setLakeFrozen('lago-sereno', true);
  ctrl.exitToOrbit();
  ctrl.toggleAvatar();
  viewer.walker.teleport(s2t(-20, -68, wz + 0.02), 0, 0);
  assert.equal(ctrl.sampler.isWater(viewer.walker.position.x, -viewer.walker.position.z, 0), true);
  ctrl.setLakeFrozen('lago-sereno', false);
  assert.equal(ctrl.sampler.isWater(viewer.walker.position.x, -viewer.walker.position.z, 0), false,
    'Thawing Lago Sereno must rescue walking Avatar cleanly back onto dry shore');

  // 7. Dispose removes ALL barrierBVH and iceFloorBVH entries cleanly
  ctrl.dispose();
  for (const id of allIds) {
    const pair = ctrl._waterBodyBVHs[id];
    assert.equal(viewer.walker.optionalBVHs.includes(pair.barrierBVH), false);
    assert.equal(viewer.walker.optionalBVHs.includes(pair.iceFloorBVH), false);
  }
  dummyGeo.dispose();
});

test('Frozen/liquid mouth containment, pier/jetty clearance, under-bridge ice/thaw/G-key safety, outer-lake landings & Riva helm clearance', () => {
  const viewer = makeStubViewer(cityScene);
  const dummyGeo = new THREE.PlaneGeometry(1, 1);
  dummyGeo.rotateX(-Math.PI / 2);
  dummyGeo.translate(0, -999, 0);
  viewer.walker = new Walker(dummyGeo, new THREE.Box3(new THREE.Vector3(-20, -2, -30), new THREE.Vector3(30, 12, 20)));
  const ctrl = new LakeCityController(viewer, spec);
  const wz = spec.lake.waterZ;

  // 1. Frozen Lago Sereno + LIQUID Aare West/East & Canals: Walker & Activa must stop cleanly at the frozen/liquid boundary
  ctrl.setLakeFrozen('lago-sereno', true);
  for (const [label, sx, sy, yaw] of [
    ['Aare West mouth', -115, -75, Math.PI * 0.5],
    ['Aare East mouth', 118, -81, -Math.PI * 0.5],
    ['East Canal mouth', 76, -32, 0],
    ['South Cove Channel mouth', -18, -115, Math.PI],
  ]) {
    viewer.walker.teleport(s2t(sx, sy, wz + 0.015), yaw, 0);
    for (let i = 0; i < 360; i++) viewer.walker.update(1 / 60, { forward: 1, strafe: 0, run: true });
    assert.equal(
      ctrl.sampler.waterBodyAt(viewer.walker.position.x, -viewer.walker.position.z, 0)?.id,
      'lago-sereno',
      `Walker on frozen Lago Sereno must NOT walk into liquid ${label}`,
    );
    assert.ok(viewer.walker.position.y >= wz - 0.05, `Walker must not sink underwater at ${label}`);
  }
  // Frozen Lago Thun + LIQUID Aare West
  ctrl.setLakeFrozen('all', false);
  ctrl.setLakeFrozen('lago-thun', true);
  viewer.walker.teleport(s2t(-195, -75, wz + 0.015), -Math.PI * 0.5, 0);
  for (let i = 0; i < 360; i++) viewer.walker.update(1 / 60, { forward: 1, strafe: 0, run: true });
  assert.equal(ctrl.sampler.waterBodyAt(viewer.walker.position.x, -viewer.walker.position.z, 0)?.id, 'lago-thun');

  // Activa must NOT leak from frozen Lago Sereno into liquid Aare West under Ponte dei Fiori
  ctrl.setLakeFrozen('all', false);
  ctrl.setLakeFrozen('lago-sereno', true);
  ctrl.toggleActiva();
  ctrl.activa.teleportToPlan(-115, -75, Math.PI * 0.5);
  for (let i = 0; i < 360; i++) ctrl.activa.step(1 / 60, { forward: 1, strafe: 0, turn: 0, run: false });
  assert.equal(ctrl.sampler.waterBodyAt(ctrl.activa.position.x, -ctrl.activa.position.z, 0)?.id, 'lago-sereno');

  // 2. Activa glides cleanly around low-clearance piers & Lugano Jetty on frozen Lago Sereno (no +62 cm vaulting!)
  for (const [label, sx, sy] of [['pier-hero', -16, -29], ['Lugano Jetty', -122, -30]]) {
    ctrl.activa.teleportToPlan(sx, sy, -Math.PI * 0.5);
    let maxY = -99;
    for (let i = 0; i < 240; i++) {
      ctrl.activa.step(1 / 60, { forward: 1, strafe: 0, turn: 0, run: false });
      maxY = Math.max(maxY, ctrl.activa.position.y);
    }
    assert.ok(Math.abs(maxY - (wz + 0.015)) < 0.03, `Activa vaulted onto ${label}: maxY=${maxY.toFixed(3)}`);
  }

  // 3. Elevation-aware surfaceAt(x, y, z) under bridges vs on top of bridges + under-bridge thaw rescue!
  ctrl.activa.teleportToPlan(0, -38, -Math.PI * 0.5);
  for (let i = 0; i < 240; i++) {
    const res = ctrl.activa.step(1 / 60, { forward: 1, strafe: 0, turn: 0, run: false });
    assert.equal(res.surface?.id, 'ice', 'Driving on frozen ice under bridge-north-island must remain surface "ice"');
  }
  ctrl.setLakeFrozen('aare-rivers', true);
  ctrl.activa.teleportToPlan(-139, -75, 0);
  assert.equal(ctrl.sampler.surfaceAt(-139, -75, ctrl.activa.position.y).id, 'ice');
  assert.equal(ctrl.sampler.surfaceAt(-139, -75, 1.41).id, 'cobble');
  ctrl.setLakeFrozen('aare-rivers', false);
  assert.equal(ctrl.sampler.isWater(ctrl.activa.position.x, -ctrl.activa.position.z, 0), false,
    'Thawing Fiume Aare must rescue Activa sitting on ice underneath Ponte dei Fiori');
  assert.ok(ctrl.activa.position.y > 0.25, 'Rescued Activa must land ON TOP of Ponte dei Fiori quay/ramp, not underneath');

  // Riding ON TOP of Ponte dei Fiori must NOT be falsely rescued during thaw
  ctrl.setLakeFrozen('aare-rivers', true);
  ctrl.activa.position.copy(s2t(-139, -75.8, 1.41));
  ctrl.activa._syncTransform();
  ctrl.setLakeFrozen('aare-rivers', false);
  assert.ok(Math.abs(ctrl.activa.position.x - (-139)) < 0.2 && Math.abs(ctrl.activa.position.y - 1.41) < 0.1);

  // 4. Pressing [G] while Avatar stands ON TOP of Ponte dei Fiori above frozen Aare must NOT drop Activa onto ice
  ctrl.setLakeFrozen('aare-rivers', true);
  ctrl.activa.recallToVilla();
  ctrl.exitToOrbit();
  ctrl.toggleAvatar();
  viewer.walker.teleport(s2t(-139, -75.8, 1.45), 0, 0);
  ctrl.toggleActiva();
  assert.ok(ctrl.activa.position.y > -0.7, 'toggleActiva() from elevated bridge deck must NOT drop Activa onto ice below');

  // 5. Safe dismount alongside Raj Niwas plinth chooses open ice side, never inside plinth
  ctrl.exitToOrbit();
  ctrl.setLakeFrozen('lago-sereno', true);
  ctrl.toggleActiva();
  ctrl.activa.teleportToPlan(-29.2, -96.0, 0);
  ctrl.dismountActiva();
  assert.equal(
    ctrl.activa.isBlockedByStructure(viewer.walker.position.x, -viewer.walker.position.z, { onIceLevel: true }),
    false,
    'Dismounting Activa beside Raj Niwas must land outside plinth',
  );

  // 6. Boat -> Activa from distant liquid outer lakes lands on nearest dry shore, NEVER teleporting to Villa Aurelia
  ctrl.setLakeFrozen('all', false);
  for (const [name, bx, by] of [['Lago Thun', -290, -100], ['Lago Brienz', 295, -70], ['Surya Sarovar', 0, -280]]) {
    ctrl.toggleBoat('riva');
    ctrl.boats.getActiveState().x = bx;
    ctrl.boats.getActiveState().y = by;
    ctrl.toggleActiva();
    const lx = ctrl.activa.position.x, ly = -ctrl.activa.position.z;
    assert.equal(ctrl.sampler.isWater(lx, ly, 0), false, `${name} Boat->Activa must land dry`);
    assert.equal(ctrl.activa._canOccupyPlan(lx, ly), true, `${name} Boat->Activa landing must be rideable`);
    assert.ok(Math.hypot(lx - (-6), ly - (-21.5)) > 100, `${name} Boat->Activa must NOT teleport to Villa Aurelia`);
  }

  // 7. Riva helm view clears windshield rail & invisible barrierBVH never pulls back Boat angle camera
  ctrl.toggleBoat('riva');
  ctrl.boats.getActiveState().x = -20; ctrl.boats.getActiveState().y = -68; ctrl.boats.getActiveState().yaw = 0;
  ctrl.boats.updateIdle(0, 0);
  ctrl.boatViewMode = 'chase';
  ctrl.cycleBoatView(); // -> 'helm'
  const cvHelm = ctrl._computeBoatCamVectors(0, 0);
  const rivaMesh = ctrl.boats.getActiveMesh();
  rivaMesh.updateMatrixWorld(true);
  const localEye = rivaMesh.worldToLocal(cvHelm.eye.clone());
  const barTopElevDeg = Math.atan2(1.134 - localEye.y, Math.abs(-0.36 - localEye.z)) * (180 / Math.PI);
  assert.ok(barTopElevDeg < -10, `Riva chrome windshield rail must sit well below helm horizon, got ${barTopElevDeg.toFixed(1)} deg`);

  ctrl.toggleBoat('rowboat');
  ctrl.boats.getActiveState().x = 0; ctrl.boats.getActiveState().y = -26.5; ctrl.boats.getActiveState().yaw = 0;
  ctrl.boats.updateIdle(0, 0);
  ctrl.boatViewMode = 'angle';
  ctrl.camPitch = 0.08;
  const cvRow = ctrl._computeBoatCamVectors(0, 0);
  ctrl.resolveCameraCollision(cvRow.tgt, cvRow.eye, 0.28);
  assert.equal(ctrl._lastCamCollided, false, 'Invisible shoreline barrierBVH must NOT trigger ghost Boat camera collision');

  // 8. Continuous frozen waterway crossing (Lago Sereno -> Fiume Aare -> Lago Thun) & unobstructed liquid Ponte dei Fiori walk
  ctrl.exitToOrbit();
  ctrl.setLakeFrozen('all', true);
  viewer.walker.teleport(s2t(-115, -75, wz + 0.015), Math.PI * 0.5, 0);
  for (let i = 0; i < 900; i++) viewer.walker.update(1 / 60, { forward: 1, strafe: 0, run: true });
  assert.equal(ctrl.sampler.waterBodyAt(viewer.walker.position.x, -viewer.walker.position.z, 0)?.id, 'lago-thun');

  ctrl.toggleActiva();
  ctrl.activa.teleportToPlan(-115, -75, Math.PI * 0.5);
  for (let i = 0; i < 720; i++) ctrl.activa.step(1 / 60, { forward: 1, strafe: 0, turn: 0, run: true });
  assert.equal(ctrl.sampler.waterBodyAt(ctrl.activa.position.x, -ctrl.activa.position.z, 0)?.id, 'lago-thun');

  ctrl.setLakeFrozen('all', false);
  viewer.walker.teleport(s2t(-140.2, -62.0, 1.15), Math.PI, 0);
  for (let i = 0; i < 420; i++) viewer.walker.update(1 / 60, { forward: 1, strafe: 0, run: true });
  assert.ok(-viewer.walker.position.z < -88.0, 'Liquid Aare mouth seals must leave Ponte dei Fiori deck 100% unobstructed');

  ctrl.dispose();
  dummyGeo.dispose();
});

test('Polish: flat clear-radius walkway Boat->Activa/Avatar landings (planter rejection) & frozen snow-edge alpha / terrain frost apron', () => {
  const viewer = makeStubViewer(cityScene);
  const dummyGeo = new THREE.PlaneGeometry(1, 1);
  dummyGeo.rotateX(-Math.PI / 2);
  dummyGeo.translate(0, -999, 0);
  viewer.walker = new Walker(dummyGeo, new THREE.Box3(new THREE.Vector3(-20, -2, -30), new THREE.Vector3(30, 12, 20)));
  const ctrl = new LakeCityController(viewer, spec);
  const walkwayIds = new Set(['cobble', 'stone', 'hexpaver', 'gravel']);

  // 1. All 12 Lake Garda raised planters have solid BVH tops (> landZ + 0.34) & block Activa
  assert.ok(ctrl.paths.planterObstacles.length >= 12, 'Expected Lake Garda planter obstacle footprints');
  const culpritLandZ = ctrl.sampler.landHeight(33.58, -130.33);
  const culpritHit = raycastGroundBVH(viewer.walker, 33.58, culpritLandZ + 1.24, 130.33, 1.4, 3.0);
  const culpritGy = typeof culpritHit === 'number' ? culpritHit : culpritHit?.y;
  assert.ok(
    culpritGy > culpritLandZ + 0.34,
    `South Promenade planter at (33.58, -130.33) must register raised BVH top > landZ + 0.34, got dZ=${(culpritGy - culpritLandZ).toFixed(3)}`,
  );
  assert.equal(ctrl.activa._canOccupyPlan(33.58, -130.33), false, 'Culprit South Promenade planter must block Activa');

  // 2. Boat -> Activa & Boat -> Avatar near South Promenade planters land on flat open walkways with 1.1 m clear radius
  for (const [bx, by] of [[33.58, -118.0], [34.0, -121.0], [38.0, -120.0], [74.0, -120.0]]) {
    for (const forActiva of [true, false]) {
      ctrl.exitToOrbit();
      ctrl.toggleBoat('riva');
      ctrl.boats.getActiveState().x = bx;
      ctrl.boats.getActiveState().y = by;
      ctrl.boats.getActiveState().yaw = Math.PI;
      if (forActiva) ctrl.toggleActiva();
      else ctrl.toggleAvatar();
      const lx = forActiva ? ctrl.activa.position.x : viewer.walker.position.x;
      const ly = forActiva ? -ctrl.activa.position.z : -viewer.walker.position.z;
      const lz = forActiva ? ctrl.activa.position.y : viewer.walker.position.y;
      const landZ = ctrl.sampler.landHeight(lx, ly);
      const surf = ctrl.sampler.surfaceAt(lx, ly, lz);
      assert.equal(ctrl.sampler.isWater(lx, ly, 0), false, `Landing from (${bx},${by}) must be dry`);
      assert.ok(lz <= landZ + 0.34, `Landing elevation (${lz.toFixed(2)}) must not sit atop raised obstacle > ${(landZ + 0.34).toFixed(2)}`);
      assert.ok(walkwayIds.has(surf.id), `Expected open promenade walkway near (${bx},${by}), got surface '${surf.id}' at (${lx.toFixed(2)},${ly.toFixed(2)})`);
      // Verify full 1.1 m clear radius around landing point has no elevated obstacle > nLandZ + 0.34
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const nx = lx + Math.cos(a) * 1.1;
        const ny = ly + Math.sin(a) * 1.1;
        const nlz = ctrl.sampler.landHeight(nx, ny);
        const h = raycastGroundBVH(viewer.walker, nx, nlz + 1.24, -ny, 1.4, 3.0);
        const ngy = typeof h === 'number' ? h : (h?.y ?? nlz + 0.04);
        assert.ok(ngy <= nlz + 0.34, `1.1 m clear radius violated at (${nx.toFixed(2)},${ny.toFixed(2)}): dZ=${(ngy - nlz).toFixed(2)}`);
      }
      for (const po of ctrl.paths.planterObstacles) {
        const dx = Math.max(0, Math.abs(lx - po.cx) - po.hx);
        const dy = Math.max(0, Math.abs(ly - po.cy) - po.hy);
        assert.ok(Math.hypot(dx, dy) >= 1.05, `Landing (${lx.toFixed(2)},${ly.toFixed(2)}) clipped too close to planter (${po.cx},${po.cy})`);
      }
    }
  }

  // 3. Pure BVH raised 0.65 m slab (NOT in extraObstacles) is still rejected across its footprint + 1.1 m clear radius
  const baseLand = ctrl.findSafeLandingNear(34.0, -121.0, { allowFrozenIce: false, forActiva: true });
  const slabLandZ = ctrl.sampler.landHeight(baseLand.x, baseLand.y);
  const slabGeo = new THREE.BoxGeometry(2.0, 0.65, 2.0);
  slabGeo.translate(baseLand.x, slabLandZ + 0.325, -baseLand.y);
  const slabBVH = new MeshBVH(slabGeo);
  viewer.walker.optionalBVHs.push(slabBVH);
  try {
    const shifted = ctrl.findSafeLandingNear(34.0, -121.0, { allowFrozenIce: false, forActiva: true });
    const distFromSlabEdge = Math.hypot(
      Math.max(0, Math.abs(shifted.x - baseLand.x) - 1.0),
      Math.max(0, Math.abs(shifted.y - baseLand.y) - 1.0),
    );
    assert.ok(distFromSlabEdge >= 1.0, `Expected >= 1.0 m clearance from synthetic raised BVH slab, got ${distFromSlabEdge.toFixed(2)} m`);
  } finally {
    const si = viewer.walker.optionalBVHs.indexOf(slabBVH);
    if (si >= 0) viewer.walker.optionalBVHs.splice(si, 1);
    slabGeo.dispose();
  }

  // 4. Verified pier landing (step 2, within 26 m) remains preferred near piers
  const pierLand = ctrl.findSafeLandingNear(-6.0, -34.0, { allowFrozenIce: false, forActiva: true });
  assert.equal(pierLand.label, 'Villa Aurelia Boat Pier');

  // 4b. Lugano tulip beds, Lugano monument & lakeside benches also carry solid BVH tops (> landZ + 0.34) & block landings
  assert.ok(ctrl.heritage.heritageObstacles.length >= 7, 'Expected 6 Lugano tulip beds + Lugano monument obstacles');
  assert.ok(ctrl.bridges.benchObstacles.length >= 10, 'Expected outdoor & scenic lakeside bench obstacles');
  const lugBeds = spec.heritage?.luganoPromenade?.tulipBeds || [];
  const lugMon = spec.heritage?.luganoPromenade?.monument?.pos || [-122.2, -13.4];
  for (const [label, ox, oy] of [
    [`Lugano tulip bed (${lugBeds[1].pos})`, lugBeds[1].pos[0], lugBeds[1].pos[1]],
    [`South Lugano tulip bed (${lugBeds[4].pos})`, lugBeds[4].pos[0], lugBeds[4].pos[1]],
    [`Lugano monument (${lugMon})`, lugMon[0], lugMon[1]],
    ['Scenic bench (-78,-21.2)', -78, -21.2],
  ]) {
    const lz = ctrl.sampler.landHeight(ox, oy);
    const h = raycastGroundBVH(viewer.walker, ox, lz + 1.8, -oy, 1.8, 3.6);
    const gy = typeof h === 'number' ? h : h?.y;
    assert.ok(gy > lz + 0.34, `${label} must register elevated BVH top > landZ + 0.34, got dZ=${(gy - lz).toFixed(3)}`);
    assert.equal(ctrl.activa._canOccupyPlan(ox, oy), false, `${label} must block Activa`);
  }
  const tulipBeds = spec.heritage?.luganoPromenade?.tulipBeds || [];
  for (const [bx, by] of [[-107, -30], [-101, -30], [109, -30], [-2, -112]]) {
    for (const forActiva of [true, false]) {
      const land = ctrl.findSafeLandingNear(bx, by, { allowFrozenIce: false, forActiva });
      assert.equal(ctrl.sampler.isWater(land.x, land.y, 0), false);
      for (const tb of tulipBeds) {
        const dx = Math.max(0, Math.abs(land.x - tb.pos[0]) - (tb.w * 0.5 + 0.14));
        const dy = Math.max(0, Math.abs(land.y - tb.pos[1]) - (tb.d * 0.5 + 0.14));
        assert.ok(Math.hypot(dx, dy) >= 1.0, `Landing (${land.x.toFixed(2)},${land.y.toFixed(2)}) from (${bx},${by}) clipped tulip bed (${tb.pos})`);
      }
    }
  }
  // Non-finite input guard on findSafeLandingNear
  const nanLand = ctrl.findSafeLandingNear(Number.NaN, undefined, { allowFrozenIce: false, forActiva: true });
  assert.ok(Number.isFinite(nanLand.x) && Number.isFinite(nanLand.y) && Number.isFinite(nanLand.z));

  // 5. Water LAKE_FRAG tightens frozen snow alpha right down to 0..6 mm while preserving liquid 8.5 cm feather
  const serenoMat = ctrl.water.group.getObjectByName('vlc-lago-sereno').material;
  assert.ok(serenoMat.fragmentShader.includes('smoothstep(0.0, 0.085, safeDepth)'), 'Liquid 8.5 cm feather must remain intact');
  assert.ok(serenoMat.fragmentShader.includes('smoothstep(0.0, 0.006, safeDepth)'), 'Frozen ice alpha must tighten down to 6 mm');
  assert.ok(serenoMat.fragmentShader.includes('smoothstep(-0.02, 0.008, safeDepth)'), 'Frozen ice alpha must seal contact edge right up to embankments');

  // 6. Terrain exact per-vertex water-body attributes + uLakeFreeze / uFrostSnowCol & embankment frost hook
  const terrMesh = ctrl.terrain.group.getObjectByName('vlc-valley-terrain');
  assert.ok(terrMesh.geometry.attributes.aWaterSD, 'terrainGeo must expose exact per-vertex aWaterSD');
  assert.ok(terrMesh.geometry.attributes.aWaterW1 && terrMesh.geometry.attributes.aWaterW2,
    'terrainGeo must expose per-vertex water-body freeze weight attributes (zero AABB river-mouth leakage)');
  assert.equal(ctrl.terrain.terrainFreezeUniforms.uLakeFreeze.value, 0, 'Default liquid boot must keep terrain uLakeFreeze === 0');
  assert.deepEqual(ctrl.terrain.terrainFreezeUniforms.uOuterFreeze.value.toArray(), [0, 0, 0, 0]);
  assert.equal(ctrl.terrain.terrainFreezeUniforms.uPondFreeze.value, 0);

  const mockTerrShader = {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <worldpos_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <opaque_fragment>\n}',
  };
  ctrl.terrain.terrainMat.onBeforeCompile(mockTerrShader);
  assert.equal(mockTerrShader.uniforms.uLakeFreeze, ctrl.terrain.terrainFreezeUniforms.uLakeFreeze);
  assert.equal(mockTerrShader.uniforms.uOuterFreeze, ctrl.terrain.terrainFreezeUniforms.uOuterFreeze);
  assert.equal(mockTerrShader.uniforms.uPondFreeze, ctrl.terrain.terrainFreezeUniforms.uPondFreeze);
  assert.equal(mockTerrShader.uniforms.uFrostSnowCol, ctrl.terrain.terrainFreezeUniforms.uFrostSnowCol);
  assert.ok(mockTerrShader.fragmentShader.includes('uniform float uLakeFreeze;'));
  assert.ok(mockTerrShader.fragmentShader.includes('vec3(0.76, 0.80, 0.85)'));
  assert.ok(mockTerrShader.fragmentShader.includes('roughnessFactor = mix(roughnessFactor, 0.86, _tFrost)'));
  assert.ok(mockTerrShader.fragmentShader.includes('_sd > -0.35'));
  assert.ok(mockTerrShader.fragmentShader.includes('uFrostSnowCol'), 'Frozen apron must match LAKE_FRAG shore snow radiance across presets');

  const mockEmbShader = {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <worldpos_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <opaque_fragment>\n}',
  };
  ctrl.terrain.embMat.onBeforeCompile(mockEmbShader);
  assert.equal(mockEmbShader.uniforms.uVlcShoreFreeze, ctrl.terrain.terrainFreezeUniforms.uLakeFreeze,
    'embMat shoreline wet band must suppress wet gloss/algae & dust step snow when lake is frozen');

  // Aurora lighting syncs uFrostSnowCol to arctic cyan (b > r) matching LAKE_FRAG
  ctrl.updateLighting('aurora');
  const aurSnow = ctrl.terrain.terrainFreezeUniforms.uFrostSnowCol.value;
  assert.ok(aurSnow.z > aurSnow.x && aurSnow.z > 0.15, `Expected arctic cyan uFrostSnowCol under Aurora, got (${aurSnow.toArray().join(',')})`);
  ctrl.updateLighting('day');

  // Instant Lago Sereno freeze sets uLakeFreeze = 1 while outer lakes & ponds remain 0
  ctrl.setLakeFrozen('lago-sereno', true, { instant: true });
  assert.equal(ctrl.terrain.terrainFreezeUniforms.uLakeFreeze.value, 1);
  assert.deepEqual(ctrl.terrain.terrainFreezeUniforms.uOuterFreeze.value.toArray(), [0, 0, 0, 0]);
  assert.equal(ctrl.terrain.terrainFreezeUniforms.uPondFreeze.value, 0);

  // Smooth animated thaw ramps uLakeFreeze smoothly during live updateWorld and snaps cleanly on syncForCapture
  viewer.paused = false;
  ctrl.setLakeFrozen('lago-sereno', false, { instant: false });
  for (let i = 0; i < 12; i++) ctrl.updateWorld(0.05, 0.05 * (i + 1));
  const midF = ctrl.terrain.terrainFreezeUniforms.uLakeFreeze.value;
  assert.ok(midF > 0.05 && midF < 0.95, `Expected intermediate live thaw uLakeFreeze in (0.05, 0.95), got ${midF}`);
  ctrl.syncForCapture(2.0);
  assert.equal(ctrl.terrain.terrainFreezeUniforms.uLakeFreeze.value, 0, 'syncForCapture must snap terrain uLakeFreeze to thawed 0');

  // Scalar updateFreeze edge-case clamping
  assert.equal(ctrl.terrain.updateFreeze(-0.5), 0);
  assert.equal(ctrl.terrain.terrainFreezeUniforms.uLakeFreeze.value, 0);
  assert.equal(ctrl.terrain.updateFreeze(2.5), 1);
  assert.equal(ctrl.terrain.terrainFreezeUniforms.uLakeFreeze.value, 1);
  assert.equal(ctrl.terrain.updateFreeze(0.0), 0);

  ctrl.dispose();
  dummyGeo.dispose();
});

test('Open Lakeside Market + Curated Serene Articulated Residents (<=14 locals, 6-part joints, toggleable solo mode, umbrellas, lanterns, diyas & peacocks)', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // 1. Open Lakeside Market district with chai steam, fairy lights, stalls & obstacle colliders
  assert.ok(ctrl.market, 'Expected LakeCityController.market initialized');
  assert.ok(ctrl.market.stallAnchors.length >= 12, `Expected >= 12 market stalls, got ${ctrl.market.stallAnchors.length}`);
  assert.ok(ctrl.market.group.getObjectByName('vlc-market-wood'), 'Expected market wood mesh');
  assert.ok(ctrl.market.group.getObjectByName('vlc-market-fabric'), 'Expected market fabric awning mesh');
  assert.ok(ctrl.market.group.getObjectByName('vlc-market-wares'), 'Expected market wares mesh');
  assert.ok(ctrl.market.group.getObjectByName('vlc-market-brass'), 'Expected market brass mesh');
  assert.ok(ctrl.market.group.getObjectByName('vlc-market-glow'), 'Expected market fairy-light glow mesh');
  assert.ok(ctrl.market.group.getObjectByName('vlc-market-steam'), 'Expected chai steam particle emitter');
  // Grand Promenade in front of market remains 100% open & rideable for Activa!
  assert.equal(ctrl.activa._canOccupyPlan(33.2, -18.5), true, 'Grand Promenade in front of market must stay clear for Activa');
  assert.equal(ctrl.activa._canOccupyPlan(54.0, -14.0), true, 'Verona central Activa connector must stay clear');
  // Solid stall body blocks Activa clipping through chai stall
  assert.equal(ctrl.activa._canOccupyPlan(30.0, -5.4), false, 'Chai stall must block Activa');

  // 2. Curated serene population (<= 14 locals) with Blender-sculpted 30-bone fair North Indian rigs (schoolboy, boy, young men, sober adults, women!), umbrellas & lanterns
  assert.ok(ctrl.life.residents.length >= 8 && ctrl.life.residents.length <= 14, `Expected serene curated resident count in [8, 14], got ${ctrl.life.residents.length}`);
  const resGroup = ctrl.life.group.getObjectByName('vlc-life-residents');
  assert.ok(resGroup && resGroup.children.length === ctrl.life.residents.length, 'Expected vlc-life-residents group with 1 sculpted 30-bone rig per resident');
  const archetypes = new Set(ctrl.life.residents.map((r) => r.archetype));
  for (const need of ['schoolboy', 'boy_casual', 'young_man', 'sober_adult', 'young_woman', 'sober_woman']) {
    assert.ok(archetypes.has(need), `Expected Normal Mode resident archetype "${need}"`);
  }
  const umbInst = ctrl.life.group.getObjectByName('vlc-life-umbrellas');
  const lanInst = ctrl.life.group.getObjectByName('vlc-life-hand-lanterns');
  assert.ok(umbInst?.isInstancedMesh && lanInst?.isInstancedMesh, 'Expected umbrella and lantern InstancedMeshes');

  // Solo peaceful mode: setResidentsVisible(false) hides all sculpted residents while keeping peacocks & diyas active!
  assert.equal(ctrl.setResidentsVisible(false), false);
  ctrl.syncForCapture(1.2);
  assert.equal(resGroup.visible, false);
  assert.equal(ctrl.life.group.getObjectByName('vlc-life-peacock-body')?.visible, true, 'Hiding residents must keep peacocks active');
  assert.equal(ctrl.setResidentsVisible(true), true);

  // Midday dry: umbrellas & dusk lanterns hidden
  ctrl.setRain(false);
  ctrl.setTimeOfDay(13.0);
  ctrl.syncForCapture(1.0);
  assert.equal(umbInst.visible, false, 'Umbrellas should hide in dry midday');
  assert.equal(lanInst.visible, false, 'Handheld lanterns should hide in midday');

  // Rainy sunset/dusk: umbrellas open AND handheld lanterns + floating diyas glow!
  ctrl.setRain(true);
  ctrl.setTimeOfDay(19.2);
  ctrl.syncForCapture(2.5);
  assert.equal(umbInst.visible, true, 'Umbrellas must open automatically in Rain');
  assert.equal(lanInst.visible, true, 'Handheld lanterns must glow automatically at evening/dusk');

  // 3. 50+ Floating terracotta diyas on open Lago Sereno water
  assert.ok(ctrl.life.diyas.length >= 50, `Expected >= 50 floating diyas, got ${ctrl.life.diyas.length}`);
  const diyaBoats = ctrl.life.group.getObjectByName('vlc-life-diya-boats');
  const diyaFlames = ctrl.life.group.getObjectByName('vlc-life-diya-flames');
  assert.equal(diyaBoats?.visible, true, 'Floating diyas must appear during golden/sunset/dusk/aurora');
  assert.equal(diyaFlames?.visible, true, 'Floating diya flames must glow during golden/sunset/dusk/aurora');
  for (const d of ctrl.life.diyas) {
    assert.equal(ctrl.sampler.isWater(d.bx, d.by, 0.5), true, `Floating diya at (${d.bx},${d.by}) must be in water`);
  }

  // 4. Green beautiful peacocks on dry gardens with body + animated fan tail
  assert.ok(ctrl.life.peacocks.length >= 8, `Expected >= 8 green peacocks, got ${ctrl.life.peacocks.length}`);
  const pBody = ctrl.life.group.getObjectByName('vlc-life-peacock-body');
  const pPlume = ctrl.life.group.getObjectByName('vlc-life-peacock-plume');
  assert.ok(pBody?.isInstancedMesh && pPlume?.isInstancedMesh, 'Expected peacock body and plume InstancedMeshes');
  for (const pk of ctrl.life.peacocks) {
    assert.equal(ctrl.sampler.isWater(pk.cx, pk.cy, 0.2), false, `Peacock at (${pk.cx},${pk.cy}) must be on dry land`);
  }

  // 5. Photoreal Cinema Mode hides every toyish/low-poly entity while preserving glowing floating diyas & reflections!
  ctrl.setPhotorealCinemaMode(true);
  ctrl.setTimeOfDay(21.6);
  ctrl.syncForCapture(3.0);
  assert.equal(ctrl.life.group.getObjectByName('vlc-life-residents')?.visible, false, 'Cinema mode hides resident characters');
  assert.equal(ctrl.life.group.getObjectByName('vlc-life-peacock-body')?.visible, false, 'Cinema mode hides low-poly peacocks');
  assert.equal(ctrl.water.group.getObjectByName('vlc-swans-body')?.visible, false, 'Cinema mode hides low-poly swans');
  assert.equal(ctrl.lakesideV3.group.getObjectByName('vlc-v3-horse')?.visible, false, 'Cinema mode hides low-poly horse');
  assert.equal(ctrl.market.group.visible, false, 'Cinema mode hides low-poly stalls');
  assert.equal(diyaFlames?.visible, true, 'Cinema mode keeps shimmering floating diyas active');

  ctrl.dispose();
});

test('Diwali Mode: 0 draws when OFF, <=9 draws ON, sub-options, auto-twilight & override restore, freeze damping & prewarmShaders', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  const countVisible = (obj) => {
    let n = 0;
    const walk = (o, vis) => {
      const v = vis && o.visible;
      if (!v) return;
      if (o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine || o.isLineSegments) n++;
      for (const c of o.children || []) walk(c, v);
    };
    walk(obj, true);
    return n;
  };

  // 1. Default boot: Diwali OFF, 0 visible Diwali meshes, 0 active Diwali PointLights, default draw count < 245
  assert.equal(ctrl.getDiwaliState().enabled, false, 'Diwali must default OFF at boot');
  assert.equal(ctrl.diwali.group.visible, false);
  assert.equal(countVisible(ctrl.diwali.group), 0, 'Diwali OFF must emit 0 draw calls');
  assert.ok(countVisible(ctrl.group) < 245, `Expected default draw count < 245, got ${countVisible(ctrl.group)}`);
  assert.ok(ctrl.diwali.lightDefs.every((l) => l.intensity === 0), 'Diwali PointLights must be 0 when OFF');
  assert.equal(ctrl.getTelemetry().diwali.enabled, false);

  // 2. prewarmShaders compiles all 8 Diwali meshes and restores visible=false even on thrown error
  let sawDiwaliVisibleInCompile = false;
  let diwaliDrawsAtCompile = 0;
  const origRenderer = viewer.renderer;
  viewer.renderer = {
    shadowMap: { autoUpdate: false, needsUpdate: false },
    getRenderTarget: () => null,
    setRenderTarget: () => {},
    render: () => {},
    compile: (grp) => {
      if (grp === ctrl.diwali.group) {
        sawDiwaliVisibleInCompile = grp.visible;
        diwaliDrawsAtCompile = countVisible(grp);
      }
    },
  };
  ctrl.prewarmShaders();
  assert.equal(sawDiwaliVisibleInCompile, true, 'prewarmShaders must temporarily reveal Diwali meshes during compile');
  assert.ok(diwaliDrawsAtCompile >= 10 && diwaliDrawsAtCompile <= 11, `Expected 10..11 Diwali draws compiled, got ${diwaliDrawsAtCompile}`);
  assert.equal(ctrl.diwali.group.visible, false, 'prewarmShaders must restore Diwali group.visible = false');
  assert.equal(ctrl.diwaliAvatars.group.visible, false, 'prewarmShaders must restore Diwali avatars group.visible = false');
  // Error path restoration
  viewer.renderer.compile = () => { throw new Error('synthetic prewarm fault'); };
  ctrl.prewarmShaders();
  assert.equal(ctrl.diwali.group.visible, false, 'prewarmShaders finally block must restore Diwali group.visible = false after error');
  assert.equal(ctrl.diwaliAvatars.group.visible, false, 'prewarmShaders finally block must restore Diwali avatars group.visible = false after error');
  viewer.renderer = origRenderer;

  // 3. Turning Diwali ON auto-shifts day -> dusk, emits <= 11 Diwali decor draws, enables Diwali lights & keeps planar reflections ON
  assert.equal(viewer.gradeName, 'day');
  assert.equal(ctrl.setDiwaliMode(true), true);
  assert.equal(ctrl.getDiwaliState().enabled, true);
  assert.equal(viewer.gradeName, 'dusk', 'Auto Diwali Twilight should shift day -> dusk');
  const onDraws = countVisible(ctrl.diwali.group);
  assert.ok(onDraws >= 10 && onDraws <= 11, `Expected 10..11 Diwali decor draw calls when ON, got ${onDraws}`);
  const glowMesh = ctrl.diwali.group.getObjectByName('vlc-diwali-diya-glow');
  assert.ok(glowMesh?.isInstancedMesh, 'vlc-diwali-diya-glow bounced candlelight batch must exist');
  assert.equal(glowMesh.userData.skipPlanarRefl, true, 'Ground diya glow disks skip planar mirror pass');
  assert.ok(countVisible(ctrl.group) < 295, `Expected whole-world draw count < 295 with Diwali ON + 12 sculpted avatars, got ${countVisible(ctrl.group)}`);
  assert.ok(ctrl.diwali.lightDefs.some((l) => l.intensity > 5), 'Diwali PointLights must illuminate palaces/villa when ON');

  // Verify planar reflections stay enabled for lake diyas, flames, fairy lights & sky lanterns
  for (const name of ['vlc-diwali-lake-diyas', 'vlc-diwali-diya-flames', 'vlc-diwali-fairy-lights', 'vlc-diwali-sky-lanterns']) {
    const obj = ctrl.diwali.group.getObjectByName(name);
    assert.ok(obj, `Missing Diwali mesh ${name}`);
    assert.equal(obj.userData.skipPlanarRefl, false, `${name} must reflect in Lago Sereno planar mirror`);
  }

  // Verify calibrated dielectric range across all Diwali StandardMaterials (zero white-clip!)
  ctrl.diwali.group.traverse((o) => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (!m || !m.isMeshStandardMaterial) continue;
      const lum = 0.2126 * m.color.r + 0.7152 * m.color.g + 0.0722 * m.color.b;
      if ((m.metalness ?? 0) < 0.2) {
        assert.ok(lum >= 0.025 && lum <= 0.85, `Diwali material on ${o.name} out of dielectric [0.025, 0.85]: lum=${lum.toFixed(3)}`);
      }
    }
  });

  // 4. Independent sub-option switches + flame uniforms + unknown-key guard
  const flames = ctrl.diwali.group.getObjectByName('vlc-diwali-diya-flames');
  const bowls = ctrl.diwali.group.getObjectByName('vlc-diwali-diya-bowls');
  const lakeDiyas = ctrl.diwali.group.getObjectByName('vlc-diwali-lake-diyas');
  const lanterns = ctrl.diwali.group.getObjectByName('vlc-diwali-sky-lanterns');
  const fireworks = ctrl.diwali.group.getObjectByName('vlc-diwali-fireworks');
  assert.equal(ctrl.setDiwaliOption('bogusKey', false), false);
  assert.equal(ctrl.setDiwaliOption('fireworks', false), true);
  assert.equal(fireworks.visible, false);
  assert.equal(ctrl.setDiwaliOption('lanterns', false), true);
  assert.equal(lanterns.visible, false);
  assert.equal(ctrl.setDiwaliOption('diyas', false), true);
  assert.equal(bowls.visible, false);
  assert.equal(flames.material.uniforms.uShowStatic.value, 0.0);
  assert.equal(flames.material.uniforms.uShowLake.value, 1.0);
  assert.equal(flames.visible, true, 'Flames remain visible while floating lakeDiyas are ON');
  assert.equal(ctrl.setDiwaliOption('lakeDiyas', false), true);
  assert.equal(lakeDiyas.visible, false);
  assert.equal(flames.visible, false, 'Flames hide when both diyas & lakeDiyas are OFF');
  ctrl.setDiwaliOption('diyas', true);
  ctrl.setDiwaliOption('lakeDiyas', true);
  ctrl.setDiwaliOption('lanterns', true);
  ctrl.setDiwaliOption('fireworks', true);

  // 5. Frozen Lago Sereno halts floating lake diya drift while liquid water animates smoothly
  const mA = new THREE.Matrix4(), mB = new THREE.Matrix4();
  const pA = new THREE.Vector3(), pB = new THREE.Vector3();
  ctrl.diwali.update(1.0, { serenoFreeze: 0, gradeName: 'dusk' });
  lakeDiyas.getMatrixAt(0, mA); pA.setFromMatrixPosition(mA);
  ctrl.diwali.update(4.0, { serenoFreeze: 0, gradeName: 'dusk' });
  lakeDiyas.getMatrixAt(0, mB); pB.setFromMatrixPosition(mB);
  assert.ok(pA.distanceTo(pB) > 0.05, 'Liquid lake diyas should drift gently over time');

  ctrl.diwali.update(1.0, { serenoFreeze: 1, gradeName: 'dusk' });
  lakeDiyas.getMatrixAt(0, mA); pA.setFromMatrixPosition(mA);
  ctrl.diwali.update(4.0, { serenoFreeze: 1, gradeName: 'dusk' });
  lakeDiyas.getMatrixAt(0, mB); pB.setFromMatrixPosition(mB);
  assert.ok(pA.distanceTo(pB) < 1e-5, 'Frozen Lago Sereno must halt floating lake diya drift');

  // 6. Clean restore of pre-Diwali grade when OFF without override, AND preserve grade when user overrode mood
  ctrl.setDiwaliMode(false);
  assert.equal(viewer.gradeName, 'day', 'Disabling Diwali must restore pre-Diwali day grade');
  assert.equal(countVisible(ctrl.diwali.group), 0, 'Disabling Diwali must drop visible Diwali draws back to 0');
  assert.ok(ctrl.diwali.lightDefs.every((l) => l.intensity === 0));

  ctrl.setDiwaliMode(true);
  assert.equal(viewer.gradeName, 'dusk');
  ctrl.setTimeOfDay(21.6); // User manually chooses night while Diwali is ON
  assert.equal(viewer.gradeName, 'night');
  ctrl.setDiwaliMode(false);
  assert.equal(viewer.gradeName, 'night', 'User mood override during Diwali must be preserved on disable');

  // 7. Key 'k' hotkey toggles Diwali via _bindEvents when window is present
  const prevWin = globalThis.window;
  const listeners = new Map();
  globalThis.window = {
    addEventListener(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt).push(fn);
    },
    removeEventListener(evt, fn) {
      const arr = listeners.get(evt);
      if (arr) { const idx = arr.indexOf(fn); if (idx >= 0) arr.splice(idx, 1); }
    },
    innerWidth: 1280,
    innerHeight: 720,
  };
  try {
    const ctrlK = new LakeCityController(makeStubViewer(cityScene), spec);
    assert.equal(ctrlK.getDiwaliState().enabled, false);
    const kd = listeners.get('keydown') || [];
    for (const fn of kd) fn({ key: 'k', repeat: false, metaKey: false, ctrlKey: false, altKey: false, target: {}, preventDefault() {}, stopImmediatePropagation() {} });
    assert.equal(ctrlK.getDiwaliState().enabled, true, 'Pressing K hotkey must toggle Diwali ON');
    for (const fn of kd) fn({ key: 'k', repeat: false, metaKey: false, ctrlKey: false, altKey: false, target: {}, preventDefault() {}, stopImmediatePropagation() {} });
    assert.equal(ctrlK.getDiwaliState().enabled, false, 'Pressing K hotkey again must toggle Diwali OFF');
    ctrlK.dispose();
  } finally {
    globalThis.window = prevWin;
  }

  ctrl.dispose();
});

test('Hollow multi-level walkable Raj Niwas Mahal + continuous Villa Aurelia -> Rajpath Setu -> Rooftop path, wall colliders & sightlines', () => {
  const viewer = makeStubViewer(cityScene);
  const dummyGeo = new THREE.PlaneGeometry(1, 1);
  dummyGeo.rotateX(-Math.PI / 2);
  dummyGeo.translate(0, -999, 0);
  viewer.walker = new Walker(dummyGeo, new THREE.Box3(new THREE.Vector3(-20, -2, -30), new THREE.Vector3(30, 12, 20)));
  const ctrl = new LakeCityController(viewer, spec);

  const tf = ctrl.heritage.tajInfo.frame;
  const deckW = ctrl.heritage.tajInfo.deckW;
  const roofW = ctrl.heritage.tajInfo.roofW;
  const rPts = ctrl.heritage.rajpathSamples;
  const pMid = rPts[Math.floor(rPts.length / 2)];
  assert.ok(rPts.length >= 25, 'Expected dense Rajpath Setu centerline samples');

  // Verify >= 2.5 m boat clearance under Rajpath Setu central span
  const wz = spec.lake?.waterZ ?? -1.35;
  const midClearance = (pMid.z - 0.28) - wz;
  assert.ok(midClearance >= 2.5, `Expected >= 2.5 m boat clearance under Rajpath Setu crown, got ${midClearance.toFixed(2)} m`);

  // Verify surfaceAt classifies Isola Walk, Rajpath Setu & Raj Niwas marble floors as stone
  assert.equal(ctrl.sampler.surfaceAt(2.4, -70.5, -0.10).id, 'stone');
  assert.equal(ctrl.sampler.surfaceAt(pMid.x, pMid.y, pMid.z).id, 'stone');
  const courtPt = tf.pt(0, -3.9, deckW);
  assert.equal(ctrl.sampler.surfaceAt(courtPt[0], courtPt[1], deckW).id, 'stone');

  const walkLeg = (p0, p1, maxSteps = 420) => {
    viewer.walker.teleport(s2t(p0[0], p0[1], p0[2]), 0, 0);
    const tgt = s2t(p1[0], p1[1], p1[2]);
    let stuck = 0;
    for (let i = 0; i < maxSteps; i++) {
      const dx = tgt.x - viewer.walker.position.x;
      const dz = tgt.z - viewer.walker.position.z;
      if (Math.hypot(dx, dz) < 0.45) return { ok: true, y: viewer.walker.position.y };
      viewer.walker.yaw = Math.atan2(-dx, -dz);
      const px = viewer.walker.position.x, pz = viewer.walker.position.z;
      viewer.walker.update(0.05, { forward: 1, strafe: 0, run: false });
      if (Math.hypot(viewer.walker.position.x - px, viewer.walker.position.z - pz) < 0.005) stuck++;
      else stuck = 0;
      if (stuck > 18) break;
    }
    return { ok: false, y: viewer.walker.position.y, dist: Math.hypot(tgt.x - viewer.walker.position.x, tgt.z - viewer.walker.position.z) };
  };

  // Continuous walk from Villa Aurelia -> Grand Promenade -> bridge-north-island -> Isola Lotus Walk -> Rajpath Setu -> Inside Raj Niwas -> Rooftop!
  const legs = [
    ['Villa Aurelia -> Promenade', [2.63, -15.2, -0.55], [2.63, -19.5, -0.50]],
    ['Promenade -> bridge-north-island south', [2.63, -19.5, -0.50], [10.0, -19.5, -0.50]],
    ['Across bridge-north-island', [10.0, -21.0, -0.50], [10.0, -57.5, -0.50]],
    ['Isola Lotus Walk leg 1', [10.0, -57.5, -0.52], [6.2, -62.2, -0.52]],
    ['Isola Lotus Walk leg 2', [6.2, -62.2, -0.52], [2.4, -70.5, -0.52]],
    ['Isola Lotus Walk -> Rajpath Landing', [2.4, -70.5, -0.52], [-2.0, -81.2, -0.50]],
    ['Rajpath Setu SE -> Crown', [-2.0, -81.2, -0.50], [pMid.x, pMid.y, pMid.z + 0.05]],
    ['Rajpath Setu Crown -> Raj Niwas Forecourt', [pMid.x, pMid.y, pMid.z + 0.05], tf.pt(14.8, 0.0, deckW + 0.05)],
    ['Forecourt -> Through East Torana Gate -> Courtyard', tf.pt(14.8, 0.0, deckW + 0.05), tf.pt(10.5, 0.0, deckW + 0.05)],
    ['Courtyard -> Inside Open Bangladar Pavilion', tf.pt(-6.6, 0.0, deckW + 0.05), tf.pt(-9.2, 0.0, deckW + 0.40)],
    ['Courtyard -> Inside Hollow NW Royal Suite -> Mandir', tf.pt(-6.6, 4.4, deckW + 0.05), tf.pt(-7.0, 6.95, deckW + 0.05)],
    ['NW Royal Suite -> Sacred Mandir Alcove', tf.pt(-7.0, 6.95, deckW + 0.05), tf.pt(-0.8, 6.95, deckW + 0.05)],
    ['Courtyard -> Inside Hollow South Darbar Hall', tf.pt(-3.6, -3.9, deckW + 0.05), tf.pt(-3.6, -6.4, deckW + 0.05)],
    ['Darbar Hall -> West Lake Jharokha Balcony', tf.pt(-8.5, -6.4, deckW + 0.05), tf.pt(-8.5, -9.0, deckW + 0.05)],
    ['Darbar Hall -> Center Lake Jharokha Balcony', tf.pt(0.0, -6.4, deckW + 0.05), tf.pt(0.0, -9.0, deckW + 0.05)],
    ['Courtyard -> Staircase Portal 4 -> Stair Foot', tf.pt(6.6, -3.9, deckW + 0.05), tf.pt(6.6, -5.85, deckW + 0.05)],
    ['Marble Staircase Flight 1 -> Mid-Landing', tf.pt(6.6, -5.85, deckW + 0.05), tf.pt(12.2, -5.85, deckW + 3.26)],
    ['Mid-Landing -> Flight 2 -> Upper Rooftop Terrace', tf.pt(12.2, -7.52, deckW + 3.28), tf.pt(5.5, -7.52, roofW + 0.05)],
    ['Upper Rooftop -> Open 3rd-Storey Maharaja Pavilion', tf.pt(5.5, -7.52, roofW + 0.05), tf.pt(0.0, -6.65, roofW + 0.05)],
  ];
  for (const [label, a, b] of legs) {
    const res = walkLeg(a, b);
    assert.equal(res.ok, true, `Walker failed on '${label}': ${JSON.stringify(res)}`);
  }
  assert.ok(viewer.walker.position.y > 6.8, `Expected walker on Upper Rooftop Terrace (~7.02 m), got y=${viewer.walker.position.y.toFixed(2)}`);

  // Solid colliders must prevent falling into reflecting pool, clipping solid Darbar walls, or walking off rooftop parapet
  assert.equal(walkLeg(tf.pt(10.5, 0.0, deckW + 0.05), tf.pt(3.0, 0.0, deckW + 0.05)).ok, false, 'Pool rim must keep Walker out of Lotus Pool');
  assert.equal(walkLeg(tf.pt(-3.6, -6.4, deckW + 0.05), tf.pt(-3.6, -10.5, deckW + 0.05)).ok, false, 'Solid Darbar South Wall must block clipping');
  assert.equal(walkLeg(tf.pt(0.0, -6.65, roofW + 0.05), tf.pt(0.0, -10.5, roofW + 0.05)).ok, false, 'Rooftop parapet must keep Walker from falling off');

  // Heritage palace seats registered for [E] Sit interaction
  const palaceSeatIds = new Set(ctrl.seats.seats.map((s) => s.id));
  for (const reqId of ['seat-raj-pool-n1', 'seat-raj-bangladar', 'seat-raj-niwas-takht', 'seat-raj-suite-bed']) {
    assert.ok(palaceSeatIds.has(reqId), `Expected sittable palace seat '${reqId}' registered in SeatManager`);
  }

  // Postcard camera sightlines to Raj Niwas stay >= 6 m clear of Rajpath Setu
  for (const pid of ['taj_lake_palace_udaipur', 'northern_lights_lake_palace', 'taj_palace_pool_pavilion']) {
    const pr = spec.presets.find((p) => p.id === pid);
    const eye = s2t(...pr.eye), tgt = s2t(...pr.target);
    const dir = tgt.clone().sub(eye).normalize();
    const len = eye.distanceTo(tgt);
    for (const rp of rPts) {
      const pt = s2t(rp.x, rp.y, rp.z + 1.0);
      const v = pt.clone().sub(eye);
      const proj = v.dot(dir);
      if (proj <= 0 || proj >= len) continue;
      const perp = v.clone().addScaledVector(dir, -proj).length();
      assert.ok(perp >= 6.0, `Rajpath Setu intrudes on '${pid}' sightline (${perp.toFixed(2)} m)`);
    }
  }

  // taj_palace_pool_pavilion lens & frustum must have zero near-field occlusion (e.g. parasol canopy in front of lens)
  ctrl.heritage.group.updateMatrixWorld(true);
  ctrl.diwali?.group?.updateMatrixWorld?.(true);
  {
    const pr = spec.presets.find((p) => p.id === 'taj_palace_pool_pavilion');
    const rc = new THREE.Raycaster();
    rc.near = 0.05;
    rc.far = 30;
    for (const aspect of [16 / 10, 16 / 9]) {
      const cam = new THREE.PerspectiveCamera(pr.fov, aspect, 0.1, 1000);
      cam.position.copy(s2t(...pr.eye));
      cam.lookAt(s2t(...pr.target));
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      for (let ix = -2; ix <= 2; ix++) {
        for (let iy = -2; iy <= 2; iy++) {
          rc.setFromCamera(new THREE.Vector2(ix * 0.4, iy * 0.4), cam);
          const hit = rc.intersectObject(ctrl.heritage.group, true)[0];
          if (hit) {
            assert.ok(hit.distance >= 4.5, `taj_palace_pool_pavilion (aspect=${aspect.toFixed(2)}) occluded at NDC(${(ix * 0.4).toFixed(1)},${(iy * 0.4).toFixed(1)}) by '${hit.object.name}' at ${hit.distance.toFixed(2)} m`);
            if (ix === 0 && iy === 0) {
              assert.ok(hit.distance >= 18.0, `taj_palace_pool_pavilion center ray blocked early by '${hit.object.name}' at ${hit.distance.toFixed(2)} m`);
            }
          }
        }
      }
    }
    // Verify South Forecourt Silk Divan cushion & frame airspace (0.04 m spacing < 0.09 m pole diameter -> zero blind spots!) is free of parasol poles
    for (let vOff = -0.36; vOff <= 0.361; vOff += 0.04) {
      const a = s2t(...tf.pt(9.68, -3.35 + vOff, deckW + 1.2));
      const b = s2t(...tf.pt(11.52, -3.35 + vOff, deckW + 1.2));
      const d = b.clone().sub(a);
      rc.set(a, d.clone().normalize());
      rc.near = 0;
      rc.far = d.length();
      const hits = rc.intersectObject(ctrl.heritage.group, true);
      assert.equal(hits.length, 0, `South Forecourt Silk Divan airspace pierced by '${hits[0]?.object?.name}' at vOff=${vOff.toFixed(2)}`);
    }
    // Verify parasol canopy clears South Darbar North wall & carved Jali panel (v = -4.88, z = deckW + 2.25) and East Torana Gate South Pier (u = 13.15)
    for (const [pA, pB, desc] of [
      [tf.pt(7.8, -4.86, deckW + 2.25), tf.pt(13.2, -4.86, deckW + 2.25), 'South Darbar North wall / Jali clearance strip'],
      [tf.pt(13.12, -4.8, deckW + 2.25), tf.pt(13.12, -2.0, deckW + 2.25), 'East Torana Gate South Pier clearance strip'],
    ]) {
      const a = s2t(...pA), b = s2t(...pB), d = b.clone().sub(a);
      rc.set(a, d.clone().normalize());
      rc.near = 0;
      rc.far = d.length();
      const fabricHits = rc.intersectObject(ctrl.heritage.group, true).filter((h) => h.object.name === 'vlc-heritage-fabric');
      assert.equal(fabricHits.length, 0, `Parasol canopy clips ${desc}`);
    }
    // Verify sitting on seat-raj-pool-e1 has zero foreground parasol pole/canopy obstruction between seated camera and Avatar (d < 1.95 m)
    const seatE1 = ctrl.heritage.heritageSeats.find((s) => s.id === 'seat-raj-pool-e1');
    assert.ok(seatE1, 'seat-raj-pool-e1 must exist');
    const sp = seatE1.position;
    const sa = seatE1.yaw + 0.35;
    const rawSeatEye = new THREE.Vector3(sp.x + Math.sin(sa) * 3.1, sp.y + 1.95, sp.z + Math.cos(sa) * 3.1);
    const seatTgt = new THREE.Vector3(sp.x, sp.y + 1.05, sp.z);
    const resSeatEye = ctrl.resolveCameraCollision(seatTgt, rawSeatEye, 0.28);
    const seatCam = new THREE.PerspectiveCamera(54, 16 / 10, 0.1, 1000);
    seatCam.position.copy(resSeatEye);
    seatCam.lookAt(seatTgt);
    seatCam.updateMatrixWorld();
    seatCam.updateProjectionMatrix();
    rc.near = 0.05;
    rc.far = 1.95;
    for (let ix = -16; ix <= 16; ix++) {
      for (let iy = -4; iy <= 4; iy++) {
        rc.setFromCamera(new THREE.Vector2(ix / 16, iy / 4), seatCam);
        const hit = rc.intersectObject(ctrl.heritage.group, true)[0];
        assert.equal(hit, undefined, `seat-raj-pool-e1 seated camera foreground occluded at NDC(${(ix / 16).toFixed(2)},${(iy / 4).toFixed(2)}) by '${hit?.object?.name}' at ${hit?.distance?.toFixed(2)} m`);
      }
    }
    // Verify raj-niwas-courtyard Large View (16:9, walk fov=56) has zero near-field canopy edge clipping (< 3.5 m)
    ctrl.goToPalaceSpot('raj-niwas-courtyard');
    const courtCam = new THREE.PerspectiveCamera(56, 16 / 9, 0.1, 1000);
    courtCam.position.copy(viewer.camera.position);
    courtCam.quaternion.copy(viewer.camera.quaternion);
    courtCam.updateMatrixWorld();
    courtCam.updateProjectionMatrix();
    rc.near = 0.05;
    rc.far = 3.5;
    for (let ix = -6; ix <= 6; ix++) {
      for (let iy = -3; iy <= 3; iy++) {
        rc.setFromCamera(new THREE.Vector2(ix / 6, iy / 3), courtCam);
        const fabricHit = rc.intersectObject(ctrl.heritage.group, true).find((h) => h.object.name === 'vlc-heritage-fabric');
        assert.equal(fabricHit, undefined, `raj-niwas-courtyard (16:9) near-field fabric intrudes at NDC(${(ix / 6).toFixed(2)},${(iy / 3).toFixed(2)}) at ${fabricHit?.distance?.toFixed(2)} m`);
      }
    }
  }

  // True continuous NO-TELEPORT walk from Villa Aurelia all the way up onto Raj Niwas Upper Rooftop Terrace!
  ctrl.goToPalaceSpot('bungalow-to-palace');
  const contWaypoints = [
    ['Promenade', [2.63, -19.5]],
    ['North bridge start', [10.0, -19.5]],
    ['North bridge mid', [10.0, -39.5]],
    ['North bridge end', [10.0, -57.5]],
    ['Isola walk 1', [6.2, -62.2]],
    ['Isola walk 2', [2.4, -70.5]],
    ['Isola walk 3', [0.8, -76.5]],
    ['Rajpath head', [-2.0, -81.2]],
    ['Rajpath q1', [rPts[7].x, rPts[7].y]],
    ['Rajpath crown', [pMid.x, pMid.y]],
    ['Rajpath q3', [rPts[21].x, rPts[21].y]],
    ['Rajpath end', [rPts[rPts.length - 1].x, rPts[rPts.length - 1].y]],
    ['Forecourt', tf.pt(15.0, 0.0, deckW)],
    ['East Torana Gate', tf.pt(13.6, 0.0, deckW)],
    ['Courtyard East', tf.pt(10.5, 0.0, deckW)],
    ['Courtyard East Promenade', tf.pt(8.35, -1.8, deckW)],
    ['Courtyard SE', tf.pt(8.35, -4.0, deckW)],
    ['Courtyard South', tf.pt(-3.6, -4.0, deckW)],
    ['Darbar Hall Center', tf.pt(-3.6, -6.2, deckW)],
    ['Darbar -> Stair Pass', tf.pt(5.2, -5.85, deckW)],
    ['Stair Lobby', tf.pt(6.6, -5.85, deckW)],
    ['Flight 1 Top', tf.pt(12.2, -5.85, deckW + 3.26)],
    ['East Mid-Landing Turn', tf.pt(12.2, -7.52, deckW + 3.26)],
    ['Flight 2 -> Rooftop', tf.pt(5.5, -7.52, roofW)],
    ['Maharaja Baradari Rooftop', tf.pt(0.0, -6.65, roofW)],
  ];
  for (const [label, pt] of contWaypoints) {
    const tx = pt[0], tz = -pt[1];
    let ok = false, stuck = 0;
    for (let i = 0; i < 600; i++) {
      const dx = tx - viewer.walker.position.x, dz = tz - viewer.walker.position.z;
      if (Math.hypot(dx, dz) < 0.45) { ok = true; break; }
      viewer.walker.yaw = Math.atan2(-dx, -dz);
      const px = viewer.walker.position.x, pz = viewer.walker.position.z;
      viewer.walker.update(0.05, { forward: 1, strafe: 0, run: false });
      if (Math.hypot(viewer.walker.position.x - px, viewer.walker.position.z - pz) < 0.005) stuck++;
      else stuck = 0;
      if (stuck > 22) break;
    }
    assert.equal(ok, true, `Continuous no-teleport walk stalled at '${label}' (pos=${viewer.walker.position.toArray().map((n) => n.toFixed(2))})`);
  }
  assert.ok(viewer.walker.position.y > 6.8, `Expected continuous no-teleport walk to reach Rooftop (~7.02 m), got y=${viewer.walker.position.y.toFixed(2)}`);

  ctrl.dispose();
  dummyGeo.dispose();
});

test('goToPalaceSpot fast-travel, Rajpath Setu Activa traversal + polite inner-gate stop & scene.json spec invariance', () => {
  // Confirm layout spec counts (including approved South Raj Niwas Bridge, North Boat Ghat & 3 connected outer scenic trails)
  assert.equal(spec.bridges.length, 9);
  assert.equal(spec.paths.length, 25);
  assert.equal(spec.presets.length, 42);
  assert.equal(spec.villas.length, 10);
  assert.equal(spec.piers.length, 5);

  const viewer = makeStubViewer(cityScene);
  const dummyGeo = new THREE.PlaneGeometry(1, 1);
  dummyGeo.rotateX(-Math.PI / 2);
  dummyGeo.translate(0, -999, 0);
  viewer.walker = new Walker(dummyGeo, new THREE.Box3(new THREE.Vector3(-20, -2, -30), new THREE.Vector3(30, 12, 20)));
  const ctrl = new LakeCityController(viewer, spec);

  // 1. All 8 fast-travel exploration spots enter walk mode & land on solid BVH floors
  const expectedY = {
    'bungalow-to-palace': [-0.75, -0.45],
    'raj-niwas-courtyard': [0.40, 0.70],
    'raj-niwas-charbagh': [0.45, 0.72],
    'raj-niwas-verandah': [0.45, 0.72],
    'raj-niwas-boat-ghat': [0.45, 0.72],
    'raj-niwas-darbar': [0.42, 0.72],
    'raj-niwas-rooftop': [6.90, 7.22],
    'surya-mahal': [-0.60, -0.25],
  };
  for (const [id, [minY, maxY]] of Object.entries(expectedY)) {
    assert.equal(ctrl.goToPalaceSpot(id), true, `goToPalaceSpot('${id}') must succeed`);
    assert.equal(ctrl.avatarMode, true);
    assert.equal(ctrl.ridingActiva, false);
    const y = viewer.walker.position.y;
    assert.ok(Number.isFinite(y) && y >= minY && y <= maxY, `Spot '${id}' landed at unexpected y=${y.toFixed(2)}`);
    // Step 4 locomotion frames to verify foot-IK stays grounded & NEVER inverts legs after 7.4 m elevation jump!
    for (let f = 0; f < 4; f++) {
      ctrl.avatar.updateLocomotion(1 / 60, {
        position: viewer.walker.position, yaw: viewer.walker.yaw, velocity: { x: 0, y: 0, z: 0 }, onGround: true, walker: viewer.walker,
      });
    }
    ctrl.avatar.group.updateMatrixWorld(true);
    const hipY = ctrl.avatar.hips.getWorldPosition(new THREE.Vector3()).y;
    const ankLY = ctrl.avatar.legL.ankle.getWorldPosition(new THREE.Vector3()).y;
    const ankRY = ctrl.avatar.legR.ankle.getWorldPosition(new THREE.Vector3()).y;
    assert.ok(ankLY < hipY - 0.5 && ankRY < hipY - 0.5, `Spot '${id}' foot-IK inverted legs (hip=${hipY.toFixed(2)}, L=${ankLY.toFixed(2)}, R=${ankRY.toFixed(2)})`);
    assert.ok(Math.abs(ankLY - y) < 0.25 && Math.abs(ankRY - y) < 0.25, `Spot '${id}' ankles detached from floor y=${y.toFixed(2)} (L=${ankLY.toFixed(2)}, R=${ankRY.toFixed(2)})`);
  }
  assert.equal(ctrl.sampler.surfaceAt(viewer.walker.position.x, -viewer.walker.position.z, viewer.walker.position.y).id, 'stone', 'Surya Mahal courtyard must classify as stone');
  assert.equal(ctrl.goToPalaceSpot('invalid-spot-id'), false);

  // 2. Activa rides cleanly across Rajpath Setu to Raj Niwas East Forecourt & stops politely at inner Torana Gate
  const tf = ctrl.heritage.tajInfo.frame;
  const deckW = ctrl.heritage.tajInfo.deckW;
  const rPts = ctrl.heritage.rajpathSamples;
  for (const frac of [0, 0.25, 0.5, 0.75, 1.0]) {
    const s = rPts[Math.min(rPts.length - 1, Math.floor(frac * (rPts.length - 1)))];
    ctrl.activa.teleportToPlan(s.x, s.y, 0, s.z);
    assert.equal(ctrl.activa._canOccupyPlan(s.x, s.y), true, `Activa must occupy Rajpath Setu at frac=${frac}`);
    assert.ok(Math.abs(ctrl.activa.position.y - s.z) <= 0.03, `Activa ground err on Rajpath Setu frac=${frac} exceeded 3 cm`);
  }
  const fc = tf.pt(15.2, 0.0, deckW);
  const inner = tf.pt(13.2, 0.0, deckW);
  ctrl.activa.riderActive = true;
  ctrl.activa.teleportToPlan(-1.5, -80.5, Math.atan2(-(rPts[4].x + 1.5), -(-(rPts[4].y + 80.5))), -0.50);
  let reachedCrown = false, reachedForecourt = false, sawInnerHint = false;
  for (let step = 0; step < 300; step++) {
    const px = ctrl.activa.position.x, py = -ctrl.activa.position.z;
    let bestIdx = 0, bestD = Infinity;
    for (let i = 0; i < rPts.length; i++) {
      const d = Math.hypot(px - rPts[i].x, py - rPts[i].y);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    if (bestIdx >= 12 && bestIdx <= 16) reachedCrown = true;
    const tgt = bestIdx < rPts.length - 2 ? rPts[Math.min(rPts.length - 1, bestIdx + 2)] : { x: inner[0], y: inner[1] };
    ctrl.activa.yaw = Math.atan2(-(tgt.x - px), -((-tgt.y) - (-py)));
    ctrl.activa.step(0.05, { forward: 1, strafe: 0, run: false });
    if (Math.hypot(ctrl.activa.position.x - fc[0], (-ctrl.activa.position.z) - fc[1]) < 2.2) reachedForecourt = true;
    if (ctrl.activa.hintMessage === 'Park Activa [E] to walk inside Raj Niwas Mahal') { sawInnerHint = true; break; }
  }
  assert.equal(reachedCrown, true, 'Activa must ride over Rajpath Setu crown');
  assert.equal(reachedForecourt, true, 'Activa must reach Raj Niwas East Forecourt');
  assert.equal(sawInnerHint, true, 'Activa must stop politely at Raj Niwas inner Torana gate with walk-inside hint');

  ctrl.dispose();
  dummyGeo.dispose();
});

test('Physics kernels: 4-wave Gerstner trochoids, 3-point hull buoyancy, intermittent wind gusts, damped pendulum & GTA6 liquid slosh', () => {
  // 1. Non-folding Gerstner steepness bound sum(Q * k * A) < 1.0
  const steepSum = GERSTNER_WAVES.reduce((acc, w) => acc + w.steep * w.k * w.amp, 0);
  assert.ok(steepSum > 0 && steepSum < 0.6, `Expected Gerstner steepness sum in (0, 0.6), got ${steepSum}`);

  // 2. Open-lake Gerstner wave produces finite non-zero heave, orbital shift & unit normal, and damps to 0 at shore/freeze
  let maxAbsH = 0, maxOrb = 0;
  for (let i = 0; i < 40; i++) {
    const w = evalGerstnerWave(12.5 + i * 0.7, -55.0 - i * 0.4, i * 0.25, { calm: 0.45, rain: 0.2, freeze: 0, shoreDist: 16 });
    assert.ok(Number.isFinite(w.height) && Number.isFinite(w.dx) && Number.isFinite(w.dz));
    const nLen = Math.hypot(w.nx, w.ny, w.nz);
    assert.ok(Math.abs(nLen - 1.0) < 1e-5, `Expected unit Gerstner normal, got |n|=${nLen}`);
    assert.ok(w.ny > 0.5, 'Gerstner surface normal must point predominantly upward');
    maxAbsH = Math.max(maxAbsH, Math.abs(w.height));
    maxOrb = Math.max(maxOrb, Math.hypot(w.dx, w.dz));
  }
  assert.ok(maxAbsH > 0.025 && maxAbsH < 0.25, `Expected realistic alpine wave amplitude, got ${maxAbsH}`);
  assert.ok(maxOrb > 0.008, `Expected trochoidal horizontal orbital motion > 0.008 m, got ${maxOrb}`);

  const atShore = evalGerstnerWave(10, -25, 4.2, { shoreDist: 0.1, freeze: 0 });
  assert.equal(atShore.height, 0, 'Gerstner amplitude must damp cleanly to 0 at shoreline edge');
  const frozen = evalGerstnerWave(10, -60, 4.2, { shoreDist: 20, freeze: 1.0 });
  assert.equal(frozen.height, 0, 'Gerstner amplitude must damp cleanly to 0 on frozen glacier ice');
  const nanSafe = evalGerstnerWave(Number.NaN, undefined, Number.NaN);
  assert.ok(Number.isFinite(nanSafe.height) && Number.isFinite(nanSafe.ny));

  // 3. 3-point hull buoyancy returns realistic finite heave, pitch & roll coupled to wave phase
  const bLiquid = sampleHullBuoyancy(8, -60, 0.5, 2.4, { halfLength: 2.65, halfBeam: 0.92, freeze: 0 });
  const bFrozen = sampleHullBuoyancy(8, -60, 0.5, 2.4, { halfLength: 2.65, halfBeam: 0.92, freeze: 1 });
  assert.ok(Number.isFinite(bLiquid.heave) && Number.isFinite(bLiquid.pitch) && Number.isFinite(bLiquid.roll));
  assert.equal(bFrozen.heave, 0);
  assert.equal(bFrozen.pitch, 0);
  assert.equal(bFrozen.roll, 0);

  // 4. Intermittent traveling wind gusts exhibit both calm lulls & occasional peak gusts + thresholded leaf flutter
  let minGust = Infinity, maxGust = -Infinity, minFlut = Infinity, maxFlut = -Infinity;
  for (let i = 0; i < 160; i++) {
    const g = sampleWindGust(14.0, -18.0, i * 0.25, { rain: 0, windStrength: 1.0 });
    minGust = Math.min(minGust, g.gust);
    maxGust = Math.max(maxGust, g.gust);
    minFlut = Math.min(minFlut, g.leafFlutter);
    maxFlut = Math.max(maxFlut, g.leafFlutter);
  }
  assert.ok(minGust < 0.25, `Expected calm wind lulls < 0.25, got minGust=${minGust.toFixed(3)}`);
  assert.ok(maxGust > 0.65, `Expected peak gust surges > 0.65, got maxGust=${maxGust.toFixed(3)}`);
  assert.ok(minFlut < 0.02, `Expected quiet tree leaves during lulls (minFlut < 0.02), got ${minFlut.toFixed(3)}`);
  assert.ok(maxFlut > 0.45, `Expected lively leaf flutter during gusts (maxFlut > 0.45), got ${maxFlut.toFixed(3)}`);

  // 5. Damped 2-axis pendulum swings under acceleration impulse and converges back to rest
  const pend = { ax: 0, az: 0, vx: 0, vz: 0 };
  for (let i = 0; i < 12; i++) stepPendulum(pend, { accelX: 5.5, accelZ: -3.2 }, 0.016);
  const peakAngle = Math.hypot(pend.ax, pend.az);
  assert.ok(peakAngle > 0.08 && peakAngle <= 0.75, `Expected pendulum swing under accel, got ${peakAngle.toFixed(3)}`);
  for (let i = 0; i < 240; i++) stepPendulum(pend, { accelX: 0, accelZ: 0 }, 0.016);
  assert.ok(Math.hypot(pend.ax, pend.az) < 0.02, 'Pendulum must damp smoothly back toward vertical equilibrium');
  stepPendulum(pend, { accelX: Number.NaN, accelZ: Infinity }, 0.016);
  assert.ok(Number.isFinite(pend.ax) && Number.isFinite(pend.az));

  // 6. GTA6-inspired liquid slosh integrator spikes on impulse, decays cleanly & clamps fillLevel
  const slosh = { tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, rippleAmp: 0.05, fillLevel: 0.75 };
  stepLiquidSlosh(slosh, { accelX: 4.0, impulse: 0.72, fillLevel: 1.5 }, 0.016);
  assert.ok(slosh.rippleAmp > 0.15, `Expected motion-driven ripple spike, got ${slosh.rippleAmp.toFixed(3)}`);
  assert.ok(slosh.fillLevel <= 0.95 && slosh.fillLevel >= 0.05, 'Fill level must clamp cleanly to [0.05, 0.95]');
  const peakRipple = slosh.rippleAmp;
  for (let i = 0; i < 120; i++) stepLiquidSlosh(slosh, { accelX: 0, accelZ: 0, impulse: 0 }, 0.016);
  assert.ok(slosh.rippleAmp < peakRipple * 0.5, 'Liquid ripples must decay smoothly under viscous damping');
});

test('Fluid physics & shaders: LAKE_VERT Gerstner waves, GPU shallow-water ripple click raycast, architectural glass & wind cloth', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // 1. LAKE_VERT & LAKE_FRAG wire 4-wave Gerstner vertex displacement + GPU 2D shallow-water ripple sampling
  const serenoMat = ctrl.water.group.getObjectByName('vlc-lago-sereno').material;
  assert.ok(serenoMat.vertexShader.includes('vGerstnerGrad'), 'LAKE_VERT must emit analytical Gerstner wave gradient');
  assert.ok(serenoMat.vertexShader.includes('vPlaneY'), 'LAKE_VERT must pass undisplaced plane elevation for planar reflection');
  assert.ok(serenoMat.fragmentShader.includes('uRippleTex'), 'LAKE_FRAG must sample GPU 2D shallow-water ripple heightfield');
  assert.ok(serenoMat.uniforms.uWaveScale.value === 1.0, 'Lago Sereno must run full Gerstner wave scale');

  // 2. Ripple impulse queue guards NaN, clamps burst size & screen-click raycast triggers ripples on liquid lake (and rejects frozen ice!)
  assert.equal(ctrl.water.addRipple(Number.NaN, -40), false);
  assert.equal(ctrl.water.addRipple(8, -50, 1.2, 0.8), true);
  assert.ok(ctrl.water.getPendingRippleCount() >= 1);
  // Point camera directly down at open Lago Sereno water (away from bridges)
  viewer.camera.position.set(22, 14, 48);
  viewer.camera.lookAt(22, -1.35, 48);
  viewer.camera.updateMatrixWorld(true);
  viewer.camera.updateProjectionMatrix();
  assert.equal(ctrl.triggerWaterRippleAtScreen(0, 0), true, 'Clicking open liquid Lago Sereno must inject a shallow-water ripple');
  assert.equal(ctrl.triggerWaterRippleAtScreen(Number.NaN, 0), false);
  // Clicking the solid stone deck of bridge-north-island at plan (10, -52) must NOT punch through to water underneath!
  viewer.camera.position.set(10, 14, 52);
  viewer.camera.lookAt(10, -1.35, 52);
  viewer.camera.updateMatrixWorld(true);
  assert.equal(ctrl.triggerWaterRippleAtScreen(0, 0), false, 'Clicking solid bridge deck above water must be occluded by BVH');
  // Restore open water aim and verify frozen & mid-transition glacier crust both reject liquid clicks!
  viewer.camera.position.set(22, 14, 48);
  viewer.camera.lookAt(22, -1.35, 48);
  viewer.camera.updateMatrixWorld(true);
  ctrl.water.lakeFreezeGroups['lago-sereno'].current = 0.45;
  assert.equal(ctrl.triggerWaterRippleAtScreen(0, 0), false, 'Clicking mid-freeze crust (uFreeze >= 0.35) must NOT inject liquid water ripples');
  ctrl.water.lakeFreezeGroups['lago-sereno'].current = 0;
  ctrl.setLakeFrozen('lago-sereno', true, { instant: true });
  assert.equal(ctrl.triggerWaterRippleAtScreen(0, 0), false, 'Clicking frozen glacier ice must NOT inject liquid water ripples');
  ctrl.setLakeFrozen('lago-sereno', false, { instant: true });

  // 3. Architectural glass Fresnel + interior parallax shader compiles cleanly on neighbor villas & lakeside townhouses
  const villaGlass = ctrl.villas.group.getObjectByName('vlc-villas-glassDay').material;
  const villaWarm = ctrl.villas.group.getObjectByName('vlc-villas-winWarm').material;
  const v3Win = ctrl.lakesideV3.group.getObjectByName('vlc-v3-windows').material;
  for (const [label, mat] of [['villas-glassDay', villaGlass], ['villas-winWarm', villaWarm], ['v3-windows', v3Win]]) {
    const mockS = {
      uniforms: {},
      vertexShader: '#include <common>\nvoid main() {\n#include <worldpos_vertex>\n}',
      fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n#include <opaque_fragment>\n',
    };
    mat.onBeforeCompile(mockS);
    assert.ok(mockS.fragmentShader.includes('_glF') && mockS.fragmentShader.includes('_backUV'), `${label} must inject Schlick Fresnel + interior parallax`);
    assert.ok(mat.customProgramCacheKey().includes('vlc-archglass'), `${label} must expose distinct architectural glass cache key`);
  }

  // 4. Wind cloth compiles on sailboats + Riva pennant, and boat stepDrive emits live ripple wakes & quadratic drag!
  const pennant = ctrl.boats.group.getObjectByName('vlc-riva-pennant');
  assert.ok(pennant?.material?.userData?.__vlcWindCloth, 'Riva bow pennant must exist with aerodynamic wind-cloth shader');
  const emittedRipples = [];
  ctrl.boats.setCraft('riva');
  for (let i = 0; i < 30; i++) {
    ctrl.boats.stepDrive(0.033, { forward: 1, strafe: 0.3, run: false }, i * 0.033, 0, {
      onRipple: (x, y, r, s) => emittedRipples.push([x, y, r, s]),
    });
  }
  assert.ok(emittedRipples.length > 5, `Expected moving Riva to emit live hull wake ripples, got ${emittedRipples.length}`);
  const cruiseSpd = ctrl.boats.getActiveState().speed;
  assert.ok(cruiseSpd > 3.5, `Expected Riva cruise speed > 3.5 m/s, got ${cruiseSpd.toFixed(2)}`);
  for (let i = 0; i < 60; i++) ctrl.boats.stepDrive(0.033, { forward: 0, strafe: 0, run: false }, 1.0 + i * 0.033, 0);
  assert.ok(ctrl.boats.getActiveState().speed < cruiseSpd * 0.45, 'Hydrodynamic drag must decelerate coasting boat smoothly');

  // Rowboat oars emit twin oar-dip ripples
  const rowRipples = [];
  ctrl.boats.setCraft('rowboat');
  for (let i = 0; i < 40; i++) {
    ctrl.boats.stepDrive(0.033, { forward: 1, strafe: 0, run: false }, i * 0.033, 0, {
      onRipple: (x, y, r, s) => rowRipples.push([x, y, r, s]),
    });
  }
  assert.ok(rowRipples.length > 4, `Expected rowing Rowboat to emit oar-dip & hull ripples, got ${rowRipples.length}`);

  // Direct helper safety checks
  const dummyM = new THREE.MeshStandardMaterial();
  patchWindCloth(dummyM, ctrl.sharedUniforms);
  patchArchitecturalGlass(dummyM, ctrl.sharedUniforms);
  patchIridescentPlumage(dummyM);
  assert.ok(dummyM.customProgramCacheKey().includes('vlc-irid'));
  dummyM.dispose();

  ctrl.dispose();
});

test('City-wide 3D meadow grass, realistic Indian peacocks w/ articulated legs + terracotta bowl, Activa fork dive & Avatar pendulum lantern', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // 1. City-wide 3D curved-blade meadow grass: 1 draw call, lush coverage, strictly dry open lawns (zero water / hero plot / paved overlap!)
  const mg = ctrl.meadowGrass;
  assert.ok(mg?.mesh?.isInstancedMesh, 'vlc-meadow-grass must be a single InstancedMesh draw call');
  assert.ok(mg.clumpCount >= 10000, `Expected rich city-wide 3D grass coverage (>= 10,000 clumps), got ${mg.clumpCount}`);
  const sampleStep = Math.max(1, Math.floor(mg.clumps.length / 400));
  for (let i = 0; i < mg.clumps.length; i += sampleStep) {
    const [cx, cy] = mg.clumps[i];
    assert.equal(ctrl.sampler.isWater(cx, cy, 0.5), false, `Meadow grass clump (${cx.toFixed(1)},${cy.toFixed(1)}) must not spawn in water`);
    assert.equal(ctrl.sampler.isInHeroPlot(cx, cy, 0.2), false, `Meadow grass must not double-stack inside hero plot (${cx.toFixed(1)},${cy.toFixed(1)})`);
    assert.equal(ctrl.sampler.surfaceAt(cx, cy, ctrl.sampler.landHeight(cx, cy)).id, 'grass', `Meadow grass clump must sit strictly on grass surface`);
  }
  // Actor grass-parting uniform syncs cleanly when Avatar walks or Activa rides!
  assert.equal(ctrl.sharedUniforms.uActorPos.value.w, 0, 'No grass parting in idle orbit view');
  ctrl.toggleActiva();
  ctrl._syncSharedUniforms(1.0);
  assert.ok(ctrl.sharedUniforms.uActorPos.value.w > 0.7, 'Activa must set uActorPos radius for 3D grass wheel parting');
  ctrl.dismountActiva();
  ctrl._syncSharedUniforms(1.2);
  assert.ok(ctrl.sharedUniforms.uActorPos.value.w > 0.5, 'Walking Avatar must set uActorPos radius for 3D grass footstep parting');
  ctrl.exitToOrbit();

  // 2. Photorealistic Indian peacocks: articulated 2-leg InstancedMesh, curved feather plume, iridescent shader, terracotta water bowl & Cinema Mode hiding!
  const pBody = ctrl.life.group.getObjectByName('vlc-life-peacock-body');
  const pLegs = ctrl.life.group.getObjectByName('vlc-life-peacock-legs');
  const pPlume = ctrl.life.group.getObjectByName('vlc-life-peacock-plume');
  const pBowl = ctrl.life.group.getObjectByName('vlc-life-peacock-bowl');
  const pBowlWater = ctrl.life.group.getObjectByName('vlc-life-peacock-bowl-water');
  assert.ok(pBody?.isInstancedMesh && pLegs?.isInstancedMesh && pPlume?.isInstancedMesh);
  assert.equal(pLegs.count, ctrl.life.peacocks.length * 2, 'Each peacock must have 2 articulated stepping legs');
  assert.ok(pBody.material.userData?.__vlcIrid && pPlume.material.userData?.__vlcIrid, 'Peacock plumage must use structural iridescence shader');
  assert.ok(pBowl?.isMesh && pBowlWater?.isMesh, 'Villa Aurelia garden terracotta peacock water bowl + GTA6 liquid surface must exist');

  // Verify bowl slosh updates across a full drinking cycle
  let sawDrinkRipple = false;
  for (let s = 0; s < 160; s++) {
    ctrl.life.update(0.05, s * 0.22, { clockHour: 15, gradeName: 'day', rain: 0 });
    if (ctrl.life.bowlSloshState.rippleAmp > 0.25) sawDrinkRipple = true;
  }
  assert.equal(sawDrinkRipple, true, 'Hero garden peacock drinking cycle must excite terracotta water bowl ripples');

  // Cinema Mode hides all peacock meshes cleanly (body, articulated legs & plume)
  ctrl.setPhotorealCinemaMode(true);
  ctrl.syncForCapture(0.5);
  assert.equal(pBody.visible, false);
  assert.equal(pLegs.visible, false);
  assert.equal(pPlume.visible, false);
  ctrl.setPhotorealCinemaMode(false);

  // 3. Activa longitudinal weight-transfer physics (throttle squat > 0, braking fork dive < 0!)
  ctrl.activa.riderActive = true;
  ctrl.activa.teleportToPlan(0, -18.5, Math.PI * 0.5);
  let maxAccelPitch = -1, minBrakePitch = 1;
  for (let i = 0; i < 40; i++) {
    ctrl.activa.step(0.025, { forward: 1, strafe: 0, run: false });
    maxAccelPitch = Math.max(maxAccelPitch, ctrl.activa.accelPitch);
  }
  for (let i = 0; i < 25; i++) {
    ctrl.activa.step(0.025, { forward: -1, strafe: 0, run: false });
    minBrakePitch = Math.min(minBrakePitch, ctrl.activa.accelPitch);
  }
  assert.ok(maxAccelPitch > 0.008, `Expected Activa throttle rear-squat pitch > 0.008 rad, got ${maxAccelPitch.toFixed(4)}`);
  assert.ok(minBrakePitch < -0.015, `Expected Activa braking fork-dive pitch < -0.015 rad, got ${minBrakePitch.toFixed(4)}`);

  // 4. Avatar handheld lantern swings physically with damped pendulum physics in night/aurora walk
  ctrl.toggleAvatar();
  ctrl._avatarAccel.set(4.5, 0, -3.0);
  for (let i = 0; i < 15; i++) ctrl._syncHandLantern('aurora', 0.02, i * 0.02);
  assert.equal(ctrl._handLantern.visible, true);
  assert.ok(Math.hypot(ctrl._handLantern.rotation.x, ctrl._handLantern.rotation.z) > 0.05, 'Handheld lantern must swing via damped pendulum physics');

  ctrl.dispose();
});

test('Review regressions: waveSlopeToLocalPitchRoll, watertight sails/hedges/spruce/tulips, collision-free peacocks & clean mode transitions', () => {
  // 1. Local wave-slope pitch/roll rotates cleanly with yaw (0, pi/2, pi, -pi/2)
  const w0 = waveSlopeToLocalPitchRoll(0.0, 0.2, 0);
  assert.ok(Math.abs(w0.pitch - 0.2) < 1e-6 && Math.abs(w0.roll) < 1e-6, 'yaw=0: +nz maps to +pitch');
  const w90 = waveSlopeToLocalPitchRoll(0.0, 0.2, Math.PI * 0.5);
  assert.ok(Math.abs(w90.pitch) < 1e-6 && Math.abs(w90.roll - 0.2) < 1e-6, 'yaw=pi/2: +nz maps to +roll');
  const w180 = waveSlopeToLocalPitchRoll(0.0, 0.2, Math.PI);
  assert.ok(Math.abs(w180.pitch + 0.2) < 1e-6 && Math.abs(w180.roll) < 1e-6, 'yaw=pi: +nz flips pitch sign');
  const wM90 = waveSlopeToLocalPitchRoll(0.2, 0.0, -Math.PI * 0.5);
  assert.ok(Math.abs(wM90.pitch + 0.2) < 1e-6 && Math.abs(wM90.roll) < 1e-6, 'yaw=-pi/2: +nx maps to -pitch');

  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // 2. Watertight sailboats (zero shared-position UV discontinuity that splits cloth under wind!)
  const sailMesh = ctrl.boats.group.getObjectByName('vlc-boats-moored-sail-canvas');
  assert.ok(sailMesh?.geometry?.attributes?.position && sailMesh.geometry.attributes.uv, 'Moored sailboat sails must exist');
  const sPos = sailMesh.geometry.attributes.position;
  const sUv = sailMesh.geometry.attributes.uv;
  const seenVerts = new Map();
  let uvTears = 0;
  for (let i = 0; i < sPos.count; i++) {
    const k = `${Math.round(sPos.getX(i) * 1000)},${Math.round(sPos.getY(i) * 1000)},${Math.round(sPos.getZ(i) * 1000)}`;
    const u = sUv.getX(i), v = sUv.getY(i);
    assert.ok(u >= -1e-4 && u <= 1.0001 && v >= -1e-4 && v <= 1.0001, `Sail UV out of [0,1]: (${u}, ${v})`);
    if (seenVerts.has(k)) {
      const [pu, pv] = seenVerts.get(k);
      if (Math.hypot(u - pu, v - pv) > 0.05) uvTears++;
    } else {
      seenVerts.set(k, [u, v]);
    }
  }
  assert.equal(uvTears, 0, `Sailboat mesh must have 0 shared-vertex UV tears under wind cloth, found ${uvTears}`);

  // 3. Wind-patched 3D foliage meshes (hedges, spruce, Lugano tulips) have continuous height UVs in [0, 1]
  // (the static draw merge may have folded a part into a merged batch: look it up wherever it now lives).
  const findPart = (name) => {
    let hit = null;
    ctrl.group.traverse((o) => { if (!hit && o.isMesh && (o.name === name || o.userData?.mergedFrom?.includes(name))) hit = o; });
    return hit;
  };
  for (const [label, obj] of [
    ['villas-hedge', findPart('vlc-villas-hedge')],
    ['v3-spruce', findPart('vlc-v3-spruce')],
    ['lugano-tulip-stems', findPart('vlc-heritage-tulip-stems')],
    ['lugano-tulip-cups', findPart('vlc-heritage-tulip-cups')],
  ]) {
    assert.ok(obj?.geometry?.attributes?.uv, `${label} must have UV attribute`);
    const uvs = obj.geometry.attributes.uv;
    let minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < uvs.count; i++) {
      const v = uvs.getY(i);
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    assert.ok(minV >= -1e-4 && maxV <= 1.0001, `${label} UV.y must remain inside [0, 1], got [${minV.toFixed(3)}, ${maxV.toFixed(3)}]`);
    assert.ok(maxV > 0.5, `${label} UV.y must span tip height > 0.5 for wind sway, got ${maxV.toFixed(3)}`);
  }

  // 4. Patch shaders use full world-to-local inverse transform & preserve evening glass glow
  const penMat = ctrl.boats.group.getObjectByName('vlc-riva-pennant').material;
  const mockCloth = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <begin_vertex>\n',
    fragmentShader: '',
  };
  penMat.onBeforeCompile(mockCloth);
  assert.ok(mockCloth.vertexShader.includes('mat3(modelMatrix)'), 'patchWindCloth must inverse-transform non-instanced rotated meshes via modelMatrix');

  const warmGlass = ctrl.villas.group.getObjectByName('vlc-villas-winWarm').material;
  const mockGlass = {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <worldpos_vertex>\n}',
    fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n#include <opaque_fragment>\n',
  };
  warmGlass.onBeforeCompile(mockGlass);
  assert.ok(mockGlass.fragmentShader.includes('_pbrLit') && mockGlass.fragmentShader.includes('_glN'), 'patchArchitecturalGlass must separate emissive from reflection and apply blown-glass normal wave');

  // 5. All 10 peacocks have 0 water/hedge/tree/villa collisions & folded tail sweeps cleanly above grass (not upturned!)
  assert.equal(ctrl.life.peacocks.length, 10, 'All 10 Indian blue peacocks must spawn on dry lawns');
  const heroHedges = (cityScene.vegetation || []).filter((v) => v.species === 'hedge');
  for (let i = 0; i < ctrl.life.peacocks.length; i++) {
    const p = ctrl.life.peacocks[i];
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const x = p.cx + Math.cos(a) * p.rx, y = p.cy + Math.sin(a) * p.ry;
      assert.equal(ctrl.sampler.isWater(x, y, 0.35), false, `Peacock #${i} orbit enters water at (${x.toFixed(1)}, ${y.toFixed(1)})`);
      for (const h of heroHedges) {
        const [hx, hy] = h.position, [sx, sy] = h.size;
        const rot = -(h.rotation || 0), dx = x - hx, dy = y - hy;
        const lx = dx * Math.cos(rot) - dy * Math.sin(rot), ly = dx * Math.sin(rot) + dy * Math.cos(rot);
        assert.equal(Math.abs(lx) < sx * 0.5 + 0.35 && Math.abs(ly) < sy * 0.5 + 0.35, false, `Peacock #${i} clips hedge ${h.id}`);
      }
      for (const v of spec.villas) {
        const dx = x - v.center[0], dy = y - v.center[1];
        const yaw = -(v.yaw || 0), lx = dx * Math.cos(yaw) - dy * Math.sin(yaw), ly = dx * Math.sin(yaw) + dy * Math.cos(yaw);
        assert.equal(Math.abs(lx) < v.size[0] * 0.5 + 0.7 && Math.abs(ly) < v.size[1] * 0.5 + 0.7, false, `Peacock #${i} clips villa ${v.id}`);
      }
    }
  }
  const pPlume = ctrl.life.group.getObjectByName('vlc-life-peacock-plume');
  const plumePos = pPlume.geometry.attributes.position;
  let tipZ = 0, maxY = -1;
  for (let i = 0; i < plumePos.count; i++) {
    if (Math.abs(plumePos.getX(i)) < 0.05 && plumePos.getY(i) > maxY) {
      maxY = plumePos.getY(i);
      tipZ = plumePos.getZ(i);
    }
  }
  assert.ok(tipZ > 0.04, `Peacock plume tip Z curve must be positive (+Z droop toward grass when folded), got ${tipZ.toFixed(3)}`);

  // 6. Rapid mode transitions reset Activa suspension & Avatar pendulum/accel with zero phantom impulses
  ctrl.toggleActiva();
  for (let i = 0; i < 20; i++) ctrl.activa.step(0.025, { forward: 1, strafe: 0, run: false });
  assert.ok(ctrl.activa.speed > 1.5);
  ctrl.dismountActiva();
  assert.equal(ctrl.activa.speed, 0);
  assert.equal(ctrl.activa._prevSpeed, 0, 'dismountActiva must zero _prevSpeed to prevent phantom braking jolt');
  assert.equal(ctrl.activa.accelPitch, 0, 'dismountActiva must reset accelPitch cleanly');
  ctrl.activa.step(0.025, null);
  assert.ok(Math.abs(ctrl.activa.accelPitch) < 1e-4, 'Parked Activa must stay level after dismount');

  ctrl._avatarAccel.set(8, 0, -8);
  ctrl._lanternPendulum.ax = 0.35;
  ctrl._lanternPendulum.vx = 2.0;
  ctrl.toggleBoat('riva');
  assert.equal(ctrl._avatarAccel.lengthSq(), 0, 'Mode switch must reset _avatarAccel');
  assert.equal(ctrl._lanternPendulum.ax, 0, 'Mode switch must reset pendulum angle');
  assert.equal(ctrl._lanternPendulum.vx, 0, 'Mode switch must reset pendulum velocity');

  // 7. Heritage shikaras & lakeside-v3 marina boats freeze flat when their lakes freeze
  ctrl.setLakeFrozen('all', true, { instant: true });
  ctrl.syncForCapture(2.5);
  assert.ok(ctrl.water.getLakeFreezeValue('lago-sereno') > 0.99);
  ctrl.setLakeFrozen('all', false, { instant: true });

  ctrl.dispose();
});

test('Sit on any bench (correct outward orientation), Raj Niwas interior lake-gazing seats, zero-fall roaming, Diwali glow & realistic walk/avatar', () => {
  const viewer = makeStubViewer(cityScene);
  const dummyGeo = new THREE.PlaneGeometry(1, 1);
  dummyGeo.rotateX(-Math.PI / 2);
  dummyGeo.translate(0, -999, 0);
  viewer.walker = new Walker(dummyGeo, new THREE.Box3(new THREE.Vector3(-20, -2, -30), new THREE.Vector3(30, 12, 20)));
  viewer.keys = new Set();
  const ctrl = new LakeCityController(viewer, spec);

  // 1. ALL city benches, café chairs, tram platform bench & 14 palace/heritage seats are registered in SeatManager!
  const seatIds = new Set(ctrl.seats.seats.map((s) => s.id));
  for (const id of [
    'seat-prom-hero', 'seat-prom-west', 'seat-prom-villa', 'seat-prom-east', 'seat-punta-bellagio', 'seat-prom-cove',
    'seat-sakura-platform-bench',
    'seat-raj-pool-n1', 'seat-raj-pool-e1',
    'seat-raj-bangladar', 'seat-raj-bangladar-lake-s', 'seat-raj-bangladar-lake-n',
    'seat-raj-jharokha-west', 'seat-raj-jharokha-east',
    'seat-raj-niwas-takht', 'seat-raj-suite-bed', 'seat-raj-nw-window',
    'seat-raj-rooftop-south', 'seat-raj-rooftop-north', 'seat-raj-ne-chhatri',
    'seat-rajpath-chhatri', 'seat-surya-courtyard',
  ]) {
    assert.ok(seatIds.has(id), `Expected sittable seat '${id}' to be registered in SeatManager`);
  }
  assert.ok(ctrl.seats.seats.some((s) => s.id.startsWith('seat-market-cafe-')), 'Market café chairs must be registered');
  assert.ok(ctrl.seats.seats.some((s) => s.id.startsWith('seat-ponte-cafe-')), 'Ponte dei Fiori café chairs must be registered');

  // 2. Verify lakeside bench geometry backrest sits BEHIND the seated avatar (-v side, NOT +v forward!)
  // Sample ray from chest height above seat-prom-west in forward direction (-sin(yaw), 0, -cos(yaw)): must NOT hit bench backrest at < 0.45 m!
  const promWest = ctrl.seats.seats.find((s) => s.id === 'seat-prom-west');
  const rc = new THREE.Raycaster();
  const fwd = new THREE.Vector3(-Math.sin(promWest.yaw), 0, -Math.cos(promWest.yaw)).normalize();
  const back = fwd.clone().negate();
  const chestOrigin = new THREE.Vector3(promWest.position.x, promWest.position.y + 0.72, promWest.position.z);
  ctrl.bridges.group.updateMatrixWorld(true);
  rc.set(chestOrigin, fwd);
  rc.near = 0.02;
  rc.far = 0.55;
  assert.equal(rc.intersectObject(ctrl.bridges.group, true).length, 0, 'Bench forward gaze must be completely unobstructed (no reversed backrest!)');
  rc.set(chestOrigin, back);
  rc.near = 0.02;
  rc.far = 0.55;
  assert.ok(rc.intersectObject(ctrl.bridges.group, true).length > 0, 'Bench backrest must sit behind the seated avatar');

  // 3. Raj Niwas interior lake-gazing seat & 1st/3rd person view toggle ([C]) + clear stand-up ([E])
  assert.equal(ctrl.goToPalaceSpot('raj-niwas-lake-sit'), true, 'goToPalaceSpot("raj-niwas-lake-sit") must sit inside NW Royal Suite Lake-View Arch');
  assert.ok(ctrl.seated && ctrl.seated.seat.id === 'seat-raj-nw-window');
  assert.equal(ctrl.seatedFirstPerson, true, 'raj-niwas-lake-sit opens directly in 1st-person seated lake-gazing view');
  // Camera in NW Royal Suite Arch 1st-person view looks North (-Z Three.js) straight out over Lago Sereno & Alps!
  const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(viewer.camera.quaternion);
  assert.ok(lookDir.z < -0.75, `NW Royal Suite lake-gazing camera must face North over Lago Sereno (-Z Three.js), got z=${lookDir.z.toFixed(2)}`);
  assert.equal(ctrl.toggleSeatedView(), false, 'toggleSeatedView() must switch cleanly to 3rd-person');
  assert.equal(ctrl.avatar.group.visible, true);
  assert.equal(ctrl.toggleSeatedView(), true, 'toggleSeatedView() must switch back to 1st-person');
  assert.equal(ctrl.avatar.group.visible, false);
  assert.equal(ctrl.standUpFromSeat(), true, 'standUpFromSeat() must exit seat cleanly onto NW Royal Suite floor');
  assert.equal(ctrl.seated, null);
  assert.ok(viewer.walker.position.y > 0.35 && viewer.walker.position.y < 0.75, `Expected stand-up on palace floor (~0.51 m), got y=${viewer.walker.position.y.toFixed(2)}`);
  // Also confirm West Jharokha faces South (+Z Three.js) cleanly when sat on directly
  const jharW = ctrl.seats.seats.find((s) => s.id === 'seat-raj-jharokha-west');
  assert.equal(ctrl.sitOnSeat(jharW, { firstPerson: true, instant: true }), true);
  assert.ok(new THREE.Vector3(0, 0, -1).applyQuaternion(viewer.camera.quaternion).z > 0.75, 'West Jharokha 1P gaze must face South');
  assert.equal(ctrl.standUpFromSeat(), true);

  // Test standing up from EVERY heritage/palace seat keeps walker dry and safe (never in water!)
  const waterZ = spec.lake.waterZ;
  for (const s of ctrl.heritage.heritageSeats) {
    assert.equal(ctrl.sitOnSeat(s, { instant: true }), true, `sitOnSeat('${s.id}') must succeed`);
    assert.equal(ctrl.standUpFromSeat(), true, `standUpFromSeat('${s.id}') must succeed`);
    assert.ok(viewer.walker.position.y > waterZ + 0.5, `Standing from '${s.id}' must stay dry above lake, got y=${viewer.walker.position.y.toFixed(2)}`);
  }

  // 4. Dense Raj Niwas roaming & anti-fall safety test (including NW courtyard, Bangladar lake edge, Jharokha balconies, Darbar furniture, Rooftop)
  const tf = ctrl.heritage.tajInfo.frame;
  const deckW = ctrl.heritage.tajInfo.deckW;
  const roofW = ctrl.heritage.tajInfo.roofW;
  ctrl.goToPalaceSpot('raj-niwas-courtyard');
  const palaceRoamTargets = [
    ['NW Courtyard Sealed Corridor', tf.pt(-10.5, 5.48, deckW)],
    ['NW Suite Portal Entry', tf.pt(-8.2, 5.48, deckW)],
    ['NW Royal Suite Interior', tf.pt(-7.8, 6.85, deckW)],
    ['NW Suite -> Mandir Pass', tf.pt(-4.3, 6.85, deckW)],
    ['Sacred Mandir Alcove Front', tf.pt(-0.8, 6.85, deckW)],
    ['Mandir Exit to Courtyard', tf.pt(-0.8, 5.48, deckW)],
    ['West Courtyard North', tf.pt(-6.6, 4.05, deckW)],
    ['Bangladar Approach', tf.pt(-7.2, 0.0, deckW)],
    ['Bangladar Center', tf.pt(-9.2, 0.0, deckW + 0.36)],
    ['Bangladar Exit', tf.pt(-6.6, -2.5, deckW)],
    ['Courtyard SW', tf.pt(-6.4, -4.0, deckW)],
    ['Darbar Central Portal', tf.pt(-3.6, -4.0, deckW)],
    ['Darbar Center (front of Takht)', tf.pt(-3.6, -6.2, deckW)],
    ['Darbar West Nave', tf.pt(-8.5, -6.5, deckW)],
    ['West Jharokha Alcove', tf.pt(-8.5, -7.8, deckW)],
    ['Darbar Return Center', tf.pt(-3.6, -6.2, deckW)],
    ['East Jharokha Alcove', tf.pt(0.0, -7.8, deckW)],
    ['Darbar East Pass', tf.pt(5.2, -5.85, deckW)],
    ['Stair Lobby', tf.pt(6.6, -5.85, deckW)],
    ['Stair Flight 1 Top', tf.pt(12.2, -5.85, deckW + 3.26)],
    ['Stair Mid-Landing South', tf.pt(12.2, -7.52, deckW + 3.26)],
    ['Rooftop Entry', tf.pt(5.5, -7.52, roofW)],
    ['Rooftop Baradari', tf.pt(0.0, -6.65, roofW)],
    ['Rooftop West Overlook', tf.pt(-10.0, -6.65, roofW)],
  ];
  // Walk from East gate around north side of Lotus Pool (clear of pool coping & divans) into NW courtyard, NW Suite, Mandir, Bangladar, Darbar & Rooftop!
  const toNW = [
    ['East Court NE', tf.pt(8.6, 4.05, deckW)],
    ['North Pool Deck', tf.pt(2.0, 4.05, deckW)],
    ['North Pool West', tf.pt(-6.6, 4.05, deckW)],
    ['NW Corridor Entry', tf.pt(-6.6, 5.48, deckW)],
    ...palaceRoamTargets,
  ];
  for (const [label, pt] of toNW) {
    const tx = pt[0], tz = -pt[1];
    let ok = false, stuck = 0;
    for (let i = 0; i < 650; i++) {
      const dx = tx - viewer.walker.position.x, dz = tz - viewer.walker.position.z;
      if (Math.hypot(dx, dz) < 0.55) { ok = true; break; }
      viewer.walker.yaw = Math.atan2(-dx, -dz);
      const px = viewer.walker.position.x, pz = viewer.walker.position.z;
      viewer.walker.update(0.05, { forward: 1, strafe: 0, run: false });
      ctrl._enforceSafeWalkFooting(viewer.walker);
      assert.ok(viewer.walker.position.y > waterZ + 0.4, `Walker fell toward water at '${label}' (y=${viewer.walker.position.y.toFixed(2)})`);
      if (Math.hypot(viewer.walker.position.x - px, viewer.walker.position.z - pz) < 0.004) stuck++;
      else stuck = 0;
      if (stuck > 25) break;
    }
    assert.equal(ok, true, `Raj Niwas roaming stalled at '${label}' (pos=${viewer.walker.position.toArray().map((n) => n.toFixed(2))})`);
  }
  // Pushing aggressively against West perimeter jali rail & South Jharokha lake ledge must NEVER fall into Lago Sereno!
  for (const [edgeName, startPt, pushYaw] of [
    ['West NW perimeter', tf.pt(-12.2, 4.8, deckW), Math.PI * 0.5 - ctrl.heritage.tajInfo.yaw],
    ['West Jharokha ledge', tf.pt(-8.5, -8.35, deckW + 0.06), Math.PI - ctrl.heritage.tajInfo.yaw],
    ['Rooftop South parapet', tf.pt(0.0, -7.6, roofW), Math.PI - ctrl.heritage.tajInfo.yaw],
  ]) {
    viewer.walker.teleport(s2t(...startPt), pushYaw, 0);
    ctrl._lastSafeWalkPos = viewer.walker.position.clone();
    for (let i = 0; i < 60; i++) {
      viewer.walker.update(0.05, { forward: 1, strafe: 0, run: true });
      ctrl._enforceSafeWalkFooting(viewer.walker);
      assert.ok(viewer.walker.position.y > waterZ + 0.4, `Pushing against ${edgeName} caused a fall (y=${viewer.walker.position.y.toFixed(2)})`);
    }
  }

  // 5. Normal First-Person Walk Mode (viewer.mode = 'walk', avatarMode = false) realism, anti-fall & [E] sit/stand without latched KeyE!
  ctrl.exitAllInteractive();
  viewer.mode = 'walk';
  viewer.walker.teleport(new THREE.Vector3(promWest.standPos.x, promWest.standPos.y, promWest.standPos.z), promWest.yaw, 0);
  ctrl._lastSafeWalkPos = viewer.walker.position.clone();
  viewer.readInput = () => ({ forward: 0.8, strafe: 0, run: false });
  let camMoved = false;
  const startCamX = viewer.camera.position.x;
  for (let i = 0; i < 20; i++) {
    assert.equal(ctrl.updateWalkFrame(0.033), true, 'Normal walk mode must be handled by _updateFirstPersonWalk');
    if (Math.abs(viewer.camera.position.x - startCamX) > 0.05) camMoved = true;
  }
  assert.equal(camMoved, true, 'Normal walk mode must move first-person camera smoothly');
  assert.ok(ctrl._fpGaitPhase > 0.3, 'Normal walk mode must advance organic human gait head-bob phase');
  // Anti-fall check in Normal Walk Mode: teleporting directly into liquid Lago Sereno immediately recovers safely!
  const beforeSafe = ctrl._lastSafeWalkPos.clone();
  viewer.walker.position.set(16, waterZ - 0.6, 55);
  assert.equal(ctrl._enforceSafeWalkFooting(viewer.walker), true, 'Liquid water immersion must trigger instant safe footing recovery');
  assert.ok(viewer.walker.position.distanceTo(beforeSafe) < 0.05, 'Anti-fall recovery must restore last safe footing');
  // Sit from Normal Walk Mode clears KeyE cleanly and defaults to 1st-person seated view
  viewer.keys.add('KeyE');
  assert.equal(ctrl.sitOnSeat(promWest), true);
  assert.equal(viewer.keys.has('KeyE'), false, 'sitOnSeat must clear KeyE from viewer.keys');
  assert.equal(ctrl.seatedFirstPerson, true, 'Sitting from Normal Walk Mode defaults to 1st-person seated view');
  viewer.keys.add('KeyE');
  assert.equal(ctrl.standUpFromSeat(), true);
  assert.equal(viewer.keys.has('KeyE'), false, 'standUpFromSeat must clear KeyE from viewer.keys');

  // 6. Avatar biomechanical walking physics: world-space stance foot-locking, stop-step settling, landing knee compression & pivot turn
  ctrl.avatar.snapPose(new THREE.Vector3(0, 0, 0), 0);
  for (let i = 0; i < 15; i++) {
    ctrl.avatar.updateLocomotion(0.025, {
      position: new THREE.Vector3(0, 0, 0), yaw: i * 0.05, velocity: { x: 0, y: 0, z: 0 },
      onGround: true, turnRate: 2.2, forwardAccel: 0, walker: viewer.walker,
    });
  }
  assert.ok(ctrl.avatar.pivotBlend > 0.35, `Expected stationary turn-in-place pivotBlend > 0.35, got ${ctrl.avatar.pivotBlend}`);
  assert.ok(Number.isFinite(ctrl.avatar.spine.rotation.x) && Number.isFinite(ctrl.avatar.neck.rotation.y));

  // Stroll along solid Promenade deck -> stance foot-locking must engage on planted sneaker!
  ctrl.avatar.snapPose(promWest.standPos.clone(), promWest.yaw);
  let sawFootLock = false;
  for (let i = 0; i < 45; i++) {
    const pos = promWest.standPos.clone().add(new THREE.Vector3(i * 0.04, 0, 0));
    ctrl.avatar.updateLocomotion(0.025, {
      position: pos, yaw: -Math.PI * 0.5, velocity: { x: 1.6, y: 0, z: 0 },
      onGround: true, running: false, walker: viewer.walker,
    });
    if (ctrl.avatar._footLockL.blend > 0.1 || ctrl.avatar._footLockR.blend > 0.1) sawFootLock = true;
  }
  assert.equal(sawFootLock, true, 'Grounded avatar strolling must engage world-space stance foot-locking IK');
  // Natural stop-step settling moves mid-stride walkPhase cleanly toward neutral double-support (multiple of PI)
  ctrl.avatar.walkPhase = 0.85;
  ctrl.avatar.speedBlend = 0.35;
  for (let i = 0; i < 20; i++) {
    ctrl.avatar.updateLocomotion(0.03, {
      position: promWest.standPos.clone(), yaw: 0, velocity: { x: 0, y: 0, z: 0 },
      onGround: true, walker: viewer.walker,
    });
  }
  const distToNeutral = Math.min(Math.abs(ctrl.avatar.walkPhase - Math.PI), Math.abs(ctrl.avatar.walkPhase));
  assert.ok(distToNeutral < 0.35, `Expected stop-step settling near neutral standing phase, got phase=${ctrl.avatar.walkPhase.toFixed(2)}`);
  // Landing knee compression deepens knee flexion & lowers hips safely
  ctrl.avatar.updateLocomotion(0.02, { position: promWest.standPos.clone(), yaw: 0, velocity: { x: 0, y: 0, z: 0 }, onGround: true, landDip: 0 });
  const restHipY = ctrl.avatar.hips.position.y;
  ctrl.avatar.updateLocomotion(0.02, { position: promWest.standPos.clone(), yaw: 0, velocity: { x: 0, y: 0, z: 0 }, onGround: true, landDip: 0.10 });
  assert.ok(ctrl.avatar.hips.position.y < restHipY - 0.04, 'Landing compression must lower hips & absorb impact cleanly');
  // Grounded walk physics wrapper leaves Walker global settings intact
  const prevWalkSpd = viewer.walker.s.walkSpeed;
  ctrl._stepGroundedWalk(viewer.walker, 0.03, { forward: 1, strafe: 0, run: false }, { id: 'stone' }, true);
  assert.equal(viewer.walker.s.walkSpeed, prevWalkSpd, '_stepGroundedWalk must restore Walker walkSpeed');

  // 7. Diwali Mode: billboard flames (zero crossed-quad X-crease), Gerstner lake diya sync, & water uDiwali uniform toggle
  const flameMesh = ctrl.diwali.group.getObjectByName('vlc-diwali-diya-flames');
  assert.ok(flameMesh.material.vertexShader.includes('toCamXZ') && flameMesh.material.vertexShader.includes('rightW'), 'Diwali flames must use camera-facing cylindrical Y-axis billboarding');
  assert.equal(ctrl.water.lakeMesh.material.uniforms.uDiwali.value, 0, 'uDiwali must be 0 when Diwali OFF');
  ctrl.setDiwaliMode(true);
  assert.equal(ctrl.water.lakeMesh.material.uniforms.uDiwali.value, 1, 'uDiwali must switch to 1 when Diwali ON');
  ctrl.setDiwaliMode(false);
  assert.equal(ctrl.water.lakeMesh.material.uniforms.uDiwali.value, 0, 'uDiwali must return to 0 when Diwali OFF');

  ctrl.dispose();
  dummyGeo.dispose();
});

test('Hero peacock drinks with a real neck dip: beak tip meets the bowl water at each sip apex & ripples start at the beak; vendors staff chai, pottery & spice stalls', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  const life = ctrl.life;
  const hero = life.peacocks.findIndex((p) => p.hasBowl);
  assert.ok(hero >= 0, 'Expected the hero garden peacock beside the terracotta bowl');
  const body = life.group.getObjectByName('vlc-life-peacock-body');
  const water = life.group.getObjectByName('vlc-life-peacock-bowl-water');

  // Same instanced structure & draw calls: one body InstancedMesh + one material; the neck pose is a per-instance attribute.
  const peacockMeshes = [];
  life.group.traverse((o) => { if (o.isMesh && o.name.startsWith('vlc-life-peacock')) peacockMeshes.push(o.name); });
  assert.deepEqual(peacockMeshes.sort(), ['vlc-life-peacock-body', 'vlc-life-peacock-bowl', 'vlc-life-peacock-bowl-water', 'vlc-life-peacock-legs', 'vlc-life-peacock-plume']);
  assert.ok(body.isInstancedMesh && body.count === life.peacocks.length && !Array.isArray(body.material));
  const poseAttr = body.geometry.getAttribute('aPkPose');
  assert.ok(poseAttr?.isInstancedBufferAttribute && poseAttr.itemSize === 3 && poseAttr.count >= life.peacocks.length);
  // The neck articulation patches the body material's own vertex stage (fragment iridescence untouched).
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  body.material.onBeforeCompile(shader, null);
  assert.ok(shader.vertexShader.includes('attribute vec3 aPkPose') && (shader.vertexShader.match(/transformed\.yz = vec2/g) || []).length === 3,
    'Peacock neck/head hinge must be applied in the body vertex shader');
  assert.ok(shader.fragmentShader.includes('_irFres') && body.material.customProgramCacheKey().includes('vlc-irid'));

  const uni = water.material.uniforms;
  const beakRest = new THREE.Vector3(...PEACOCK_NECK_RIG.beakTip);
  const m = new THREE.Matrix4(), hip = new THREE.Vector3();
  const dt = 1 / 60;
  const dips = [];
  let cur = null;
  for (let k = Math.round(14 * 60); k <= Math.round(21 * 60); k++) {
    life.update(dt, k * dt, { clockHour: 15, gradeName: 'day', rain: 0 });
    body.getMatrixAt(hero, m);
    const pose = [poseAttr.getX(hero), poseAttr.getY(hero), poseAttr.getZ(hero)];
    // Beak tip exactly as rendered: instance matrix + CPU mirror of the body vertex shader's neck/head hinge.
    const tip = deformPeacockLocal(beakRest, PEACOCK_NECK_RIG.parts.head, pose).applyMatrix4(m);
    const lx = tip.x - water.position.x, lz = tip.z - water.position.z;
    const waterY = water.position.y + 0.055 + (0.148 - 0.055) * Math.min(1, Math.max(0, uni.uFillLevel.value))
      + lx * uni.uSloshTilt.value.x + lz * uni.uSloshTilt.value.y;
    const f = {
      tipY: tip.y, dy: tip.y - waterY, r: Math.hypot(lx, lz), pose,
      rippleOff: Math.hypot(uni.uRippleOrigin.value.x - lx, uni.uRippleOrigin.value.y - lz),
      hipAboveGround: hip.setFromMatrixPosition(m).y - ctrl.sampler.landHeight(hip.x, -hip.z),
    };
    // One dip = contiguous frames with the beak tip over the basin; its lowest frame is the sip apex.
    if (f.r < 0.30) {
      if (!cur) cur = { apex: f, maxAmp: 0 };
      if (f.tipY < cur.apex.tipY) cur.apex = f;
      cur.maxAmp = Math.max(cur.maxAmp, life.bowlSloshState.rippleAmp);
    } else if (cur) { dips.push(cur); cur = null; }
  }
  if (cur) dips.push(cur);
  assert.ok(dips.length >= 1, 'Hero peacock must dip its beak into the bowl during its drinking window');
  for (const { apex, maxAmp } of dips) {
    assert.ok(Math.abs(apex.dy) <= 0.01, `Beak tip must be within 1 cm of the bowl water at the sip apex, got ${(apex.dy * 100).toFixed(2)} cm`);
    assert.ok(apex.rippleOff <= 0.03, `Ripple must originate within 3 cm of the beak tip, got ${(apex.rippleOff * 100).toFixed(2)} cm`);
    assert.ok(maxAmp > 0.25, 'Beak contact must excite the bowl ripples');
    assert.ok(Math.abs(apex.pose[1]) > 0.5, 'The dip must come from the articulated neck, not a rigid body pitch');
    assert.ok(apex.hipAboveGround > 0.35, `Peacock must stay standing (not sink) while drinking, hip at ${apex.hipAboveGround.toFixed(3)} m`);
  }
  // All other peacocks keep their rest neck pose.
  for (let i = 0; i < life.peacocks.length; i++) {
    if (i === hero) continue;
    assert.deepEqual([poseAttr.getX(i), poseAttr.getY(i), poseAttr.getZ(i)], [0, 0, 0]);
  }

  // Open-market artisans stand behind stall anchors 0, 2, 4 = chai, pottery & spice (as documented in life.js / market.js).
  const anchors = ctrl.market.stallAnchors;
  assert.deepEqual([0, 2, 4].map((k) => anchors[k].label), ['chai-tapri', 'artisan-pottery', 'spice-apothecary']);
  const vendors = life.residents.filter((r) => r.role === 'vendor');
  assert.equal(vendors.length, 3);
  for (const k of [0, 2, 4]) {
    const [vx, vy] = anchors[k].vendorPos;
    assert.ok(vendors.some((v) => Math.hypot(v.fixedX - vx, v.fixedY - vy) < 1e-6), `Expected a vendor behind ${anchors[k].label}`);
  }
  ctrl.dispose();
});

test('Wheeling lake birds flap between an up and a down wing angle without ever inverting (single instanced draw call)', () => {
  const atm = buildAtmosphere({}, spec);
  atm.updateLighting('day', 0);
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(0, 30, 60);
  const birds = atm.group.getObjectByName('vlc-wheeling-birds');
  assert.ok(birds?.isInstancedMesh && birds.count >= 2 && birds.count % 2 === 0, 'Birds must stay one InstancedMesh with 2 wing instances per bird');
  // Wing triangle: the vertex farthest out along X is the tip; the other two form the hinge (body long axis).
  const gp = birds.geometry.getAttribute('position');
  const verts = Array.from({ length: gp.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(gp, i));
  const tipLocal = verts.reduce((a, b) => (b.x > a.x ? b : a));
  const hinge = verts.filter((v) => v !== tipLocal).sort((a, b) => a.z - b.z); // [nose (-Z), tail (+Z)]
  const hingeMid = new THREE.Vector3(0, 0, tipLocal.z);
  const mR = new THREE.Matrix4(), mL = new THREE.Matrix4();
  const w = (v, mat) => v.clone().applyMatrix4(mat);
  const period = (2 * Math.PI) / BIRD_WING_BEAT.rate;
  let minEl = Infinity, maxEl = -Infinity;
  for (let k = 0; k <= 96; k++) {
    atm.update(10 + (k / 96) * period, cam, 0, 15, 0);
    assert.equal(birds.visible, true);
    for (let b = 0; b < birds.count / 2; b++) {
      birds.getMatrixAt(2 * b, mR);
      birds.getMatrixAt(2 * b + 1, mL);
      assert.ok(mR.determinant() > 0 && mL.determinant() > 0, 'Wing instance matrices must be proper rotations (no mirroring / negative scale)');
      for (const h of hinge) assert.ok(w(h, mR).distanceTo(w(h, mL)) < 1e-5, 'Both wings must hinge on the same body axis');
      const nose = w(hinge[0], mR), tail = w(hinge[1], mR), root = w(hingeMid, mR);
      const tipR = w(tipLocal, mR).sub(root), tipL = w(tipLocal, mL).sub(root);
      const zAx = tail.sub(nose).normalize();
      const xAx = tipR.clone().sub(tipL).projectOnPlane(zAx).normalize();
      const yAx = new THREE.Vector3().crossVectors(zAx, xAx); // body up
      assert.ok(yAx.y > 0.5, 'Bird body must stay upright');
      for (const tip of [tipR, tipL]) {
        const el = Math.asin(tip.normalize().dot(yAx));
        minEl = Math.min(minEl, el);
        maxEl = Math.max(maxEl, el);
      }
    }
  }
  assert.ok(minEl > 0, `Wings must never dip through level into an inverted V, min elevation ${(minEl * 180 / Math.PI).toFixed(2)} deg`);
  assert.ok(maxEl < Math.PI * 0.45, `Wings must not fold over the back, max elevation ${(maxEl * 180 / Math.PI).toFixed(2)} deg`);
  assert.ok(maxEl - minEl > 0.4, 'Wings must visibly beat between the down and up angles');
  atm.dispose();
});

test('Asset manifest registers the icy footstep foot_ice like the other OGG-Opus foley clips', () => {
  const assetsDir = resolve(ROOT, 'examples/gallery/bungalow-lake-city/assets');
  const man = JSON.parse(readFileSync(resolve(assetsDir, 'manifest.json'), 'utf8'));
  assert.equal(man.audio.foot_ice, 'audio/foot_ice.ogg');
  for (const [clipId, rel] of Object.entries(man.audio)) {
    assert.equal(rel, `audio/${clipId}.ogg`);
    assert.ok(man.files[rel], `${rel} must have a checksummed files entry`);
  }
  const entry = man.files['audio/foot_ice.ogg'];
  const bytes = readFileSync(resolve(assetsDir, 'audio/foot_ice.ogg'));
  assert.equal(bytes.length, entry.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256);
  assert.equal(bytes.subarray(0, 4).toString('latin1'), 'OggS');
  assert.ok(bytes.includes(Buffer.from('OpusHead')), 'foot_ice must be an Ogg Opus stream');
  assert.equal(Object.values(man.files).reduce((sum, f) => sum + f.bytes, 0), man.totalBytes);
  // Offline/file:// mode registers no clips: the icy step uses the procedural 'ice' fallback path.
  const audio = new LakeCityAudio();
  audio.triggerFootstep('ice', { wet: 0 });
  assert.deepEqual(audio.getTelemetry().registeredExternalClips, []);
  assert.ok(audio.getTelemetry().distinctSurfaces.includes('ice'));
});

test('Audio wires rain_bed (follows rain, silent when dry) & breeze (gentle) loops, foot_ice clip, with procedural fallback', async () => {
  class MockParam {
    constructor(v = 0) { this.value = v; this.events = []; }
    setValueAtTime(v, t) { this.events.push(['set', v, t]); this.value = v; return this; }
    linearRampToValueAtTime(v, t) { this.events.push(['linear', v, t]); return this; }
    exponentialRampToValueAtTime(v, t) { this.events.push(['exp', v, t]); return this; }
    setTargetAtTime(v, t, tc) { this.events.push(['target', v, t, tc]); return this; }
    cancelScheduledValues() { return this; }
  }
  class MockNode {
    constructor(ctx, kind) { this.kind = kind; this.outputs = new Set(); ctx.nodes.push(this); }
    connect(dest) { this.outputs.add(dest); return dest; }
    disconnect() { this.outputs.clear(); }
  }
  class MockSource extends MockNode {
    constructor(ctx, kind) { super(ctx, kind); this.buffer = null; this.loop = false; this.started = false; this.stopAt = null; this.playbackRate = new MockParam(1); }
    start(when = 0) { this.started = true; this.startAt = when; }
    stop(when = 0) { this.stopAt = when; }
  }
  class MockAudioContext {
    constructor() { this.nodes = []; this.currentTime = 0; this.sampleRate = 48000; this.destination = new MockNode(this, 'destination'); this.listener = {}; }
    createGain() { const n = new MockNode(this, 'gain'); n.gain = new MockParam(1); return n; }
    createBiquadFilter() { const n = new MockNode(this, 'biquad'); n.frequency = new MockParam(350); n.Q = new MockParam(1); return n; }
    createConvolver() { return new MockNode(this, 'convolver'); }
    createPanner() { const n = new MockNode(this, 'panner'); n.positionX = new MockParam(); n.positionY = new MockParam(); n.positionZ = new MockParam(); return n; }
    createOscillator() { const n = new MockSource(this, 'osc'); n.frequency = new MockParam(440); return n; }
    createBufferSource() { return new MockSource(this, 'buffer'); }
    createBuffer(ch, len, sr) { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: (c) => d[c] }; }
    decodeAudioData(ab) { return Promise.resolve({ clipUrl: ab.clipUrl, duration: 3 }); }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  const reaches = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), [...a.outputs].some((o) => reaches(o, b, seen))));
  const lastTarget = (param) => param.events.filter((e) => e[0] === 'target').at(-1);
  const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };
  const urls = { rain_bed: 'assets/audio/rain_bed.ogg', breeze: 'assets/audio/breeze.ogg', foot_ice: 'assets/audio/foot_ice.ogg' };
  let fetches = 0;
  const okFetch = async (url) => { fetches++; return { ok: true, arrayBuffer: async () => Object.assign(new ArrayBuffer(8), { clipUrl: url }) }; };

  // 1. Clips arrive over HTTP: the rain & breeze beds play the decoded loops through the existing ambience gains.
  const audio = new LakeCityAudio({ AudioContextClass: MockAudioContext, fetchImpl: okFetch });
  audio.registerExternalClips(urls);
  assert.equal(audio.ctx, null, 'No AudioContext (and no playback) before the user enables sound');
  assert.equal(fetches, 0);
  audio.setEnabled(true);
  await settle();
  const ctx = audio.ctx;
  assert.deepEqual(audio.getTelemetry().ambienceBeds, { rain_bed: 'clip', breeze: 'clip' });
  const master = audio.masterGain;
  for (const [id, gainNode] of [['rain_bed', audio.rainGain], ['breeze', audio.breezeGain]]) {
    const src = ctx.nodes.find((n) => n.buffer?.clipUrl === urls[id]);
    assert.ok(src?.started && src.loop && src.stopAt === null, `${id} clip must play as a seamless loop`);
    assert.ok(reaches(src, gainNode) && reaches(gainNode, master) && reaches(master, ctx.destination), `${id} must route via its ambience gain -> master`);
    assert.ok(!ctx.nodes.some((n) => n.kind === 'panner' && reaches(src, n)), `${id} must be non-positional`);
  }
  const procBeds = ctx.nodes.filter((n) => n.kind === 'buffer' && n.buffer === audio._noiseBuf && (reaches(n, audio.rainGain) || reaches(n, audio.breezeGain)));
  assert.equal(procBeds.length, 2);
  assert.ok(procBeds.every((n) => n.stopAt !== null), 'Procedural noise beds must be stopped once their clips take over');

  audio.update(0.8, false, 0, {});
  const [, rainOn, , rainTc] = lastTarget(audio.rainGain.gain);
  assert.ok(rainOn > 0.05 && rainTc >= 0.1, `Rain bed must fade up with the rain level (target ${rainOn}, tc ${rainTc})`);
  audio.update(0, false, 0, {});
  const [, rainDry, , dryTc] = lastTarget(audio.rainGain.gain);
  assert.equal(rainDry, 0, 'Rain bed must be silent when dry');
  assert.ok(dryTc >= 0.1, 'Rain bed must fade out smoothly');
  const [, breezeLvl] = lastTarget(audio.breezeGain.gain);
  assert.ok(breezeLvl > 0 && breezeLvl < 0.06, `Breeze must be a gentle low-level bed, got ${breezeLvl}`);

  // foot_ice clip plays for icy steps once decoded.
  audio.triggerFootstep('ice', { wet: 0 });
  assert.ok(ctx.nodes.some((n) => n.buffer?.clipUrl === urls.foot_ice && n.started), 'Icy footsteps must play the foot_ice clip');

  // Mute ramps the beds down.
  audio.setEnabled(false);
  assert.equal(lastTarget(audio.rainGain.gain)[1], 0);
  assert.equal(lastTarget(audio.breezeGain.gain)[1], 0);
  audio.dispose();

  // 2. Clips missing / failing: procedural beds keep playing and still follow the rain level.
  const fallback = new LakeCityAudio({ AudioContextClass: MockAudioContext, fetchImpl: async () => ({ ok: false }) });
  fallback.registerExternalClips(urls);
  fallback.setEnabled(true);
  await settle();
  assert.deepEqual(fallback.getTelemetry().ambienceBeds, { rain_bed: 'procedural', breeze: 'procedural' });
  const fctx = fallback.ctx;
  const fRain = fctx.nodes.find((n) => n.kind === 'buffer' && n.buffer === fallback._noiseBuf && reaches(n, fallback.rainGain));
  assert.ok(fRain?.started && fRain.loop && fRain.stopAt === null);
  fallback.update(0.5, false, 0, {});
  assert.ok(lastTarget(fallback.rainGain.gain)[1] > 0);
  const nBefore = fctx.nodes.length;
  fallback.triggerFootstep('ice', { wet: 0 });
  assert.ok(fctx.nodes.slice(nBefore).some((n) => n.kind === 'buffer' && n.buffer === fallback._noiseBuf && n.started), 'Missing foot_ice must fall back to the procedural ice step');
  fallback.dispose();
});

// ---------- R4 static draw merge (lake-city/draw-merge.js) ----------

// A unit box translated in its geometry (merged meshes must have an identity local transform).
function mergeBox(x, material, name) {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.clearGroups(); // multi-material groups are never merged
  g.translate(x, 0, 0);
  const m = new THREE.Mesh(g, material);
  m.name = name;
  return m;
}
const physicalShader = () => ({ vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader, uniforms: {} });

test('Draw merge folds materials that differ only in roughness/metalness/colour into one per-vertex draw', () => {
  const grp = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#ff0000', roughness: 0.3, metalness: 0 });
  const steel = new THREE.MeshStandardMaterial({ color: '#00ff00', roughness: 0.8, metalness: 1 });
  grp.add(mergeBox(0, red, 'vlc-a'), mergeBox(3, steel, 'vlc-b'));
  const res = mergeStaticDraws({ groups: [grp] });
  assert.equal(res.merged, 1);
  assert.equal(res.removed, 2);
  assert.equal(res.savedDraws, 1);
  assert.equal(grp.children.length, 0, 'sources leave their module group');
  const mesh = res.group.children[0];
  const g = mesh.geometry;
  assert.equal(g.attributes.position.count, 48);
  assert.ok(g.index, 'indexed sources stay indexed');
  assert.equal(g.attributes.uv, undefined, 'untextured batches drop texture coordinates');
  const rm = g.attributes.aVlcRM;
  assert.ok(rm && rm.itemSize === 4 && rm.normalized && rm.array instanceof Uint8Array);
  // Part 1 (first 24 vertices): red, rough 0.3, dielectric. Part 2: green, rough 0.8, metal.
  assert.deepEqual([...rm.array.slice(0, 4)], [Math.round(0.3 * 255), 0, 64, 128]);
  assert.deepEqual([...rm.array.slice(24 * 4, 24 * 4 + 4)], [Math.round(0.8 * 255), 255, 64, 128]);
  assert.deepEqual([g.attributes.color.getX(0), g.attributes.color.getY(0), g.attributes.color.getZ(0)], [1, 0, 0]);
  assert.deepEqual([g.attributes.color.getX(30), g.attributes.color.getY(30), g.attributes.color.getZ(30)], [0, 1, 0]);
  const mat = mesh.material;
  assert.ok(mat.vertexColors && mat.color.getHex() === 0xffffff && mat.userData.__vlcMergedRM && mat.userData.__vlcVertexRM);
  assert.match(mat.customProgramCacheKey(), /vlc-vrm4/);
  assert.equal(mat.envMapIntensity, 1);
  // 1.0 is exact in both scaled channels.
  assert.equal(64 / 255 * VERTEX_RM_ENV_SCALE, 1);
  assert.equal(128 / 255 * VERTEX_RM_NORMAL_SCALE, 1);
  res.dispose();
});

test('Draw merge leaves materials a lighting update animates on their own, restoring the probed values', () => {
  const grp = new THREE.Group();
  const a = new THREE.MeshStandardMaterial({ roughness: 0.3 });
  const wet = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  grp.add(mergeBox(0, a, 'vlc-a'), mergeBox(3, wet, 'vlc-wet'));
  const res = mergeStaticDraws({ groups: [grp], probeDynamic: (check) => { wet.roughness = 0.2; check(); wet.color.set('#123456'); check(); } });
  assert.equal(res.merged, 0);
  assert.equal(res.dynamicMaterials, 1);
  assert.equal(grp.children.length, 2);
  assert.equal(wet.roughness, 0.8, 'probe values are rolled back');
  assert.equal(wet.color.getHex(), 0xffffff);
});

test('Draw merge env factor: scene-lit parts keep the grade intensity, own-envMap parts keep their own', () => {
  // three.js feeds envMap-less materials scene.environmentIntensity, so their envMapIntensity must not leak in.
  const grp = new THREE.Group();
  grp.add(mergeBox(0, new THREE.MeshStandardMaterial({ envMapIntensity: 3 }), 'vlc-a'), mergeBox(3, new THREE.MeshStandardMaterial({ envMapIntensity: 0.2, roughness: 0.4 }), 'vlc-b'));
  const res = mergeStaticDraws({ groups: [grp] });
  const rm = res.group.children[0].geometry.attributes.aVlcRM.array;
  assert.equal(rm[2], 64);
  assert.equal(rm[24 * 4 + 2], 64);
  const env = new THREE.Texture();
  const grp2 = new THREE.Group();
  grp2.add(mergeBox(0, new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 2 }), 'vlc-c'), mergeBox(3, new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 0.5, roughness: 0.4 }), 'vlc-d'));
  const res2 = mergeStaticDraws({ groups: [grp2] });
  const rm2 = res2.group.children[0].geometry.attributes.aVlcRM.array;
  assert.equal(rm2[2], 128);
  assert.equal(rm2[24 * 4 + 2], 32);
  assert.equal(res2.group.children[0].material.envMapIntensity, 1);
  // The patched shader scales the uniform instead of replacing it.
  const sh = physicalShader();
  res2.group.children[0].material.onBeforeCompile(sh, null);
  assert.ok(sh.fragmentShader.includes('( envMapIntensity * vVlcRM.z )'));
  assert.ok(!sh.fragmentShader.includes('#include <envmap_physical_pars_fragment>'));
  assert.ok(sh.fragmentShader.includes('float roughnessFactor = vVlcRM.x;') && sh.fragmentShader.includes('float metalnessFactor = vVlcRM.y;'));
  assert.ok(sh.fragmentShader.includes('#define normalScale vec2( vVlcRM.w )'));
  assert.ok(sh.vertexShader.includes('attribute vec4 aVlcRM;'));
  res.dispose(); res2.dispose();
});

test('Draw merge folds DoubleSide parts into mirrored FrontSide copies only when a batch mixes sides', () => {
  const grp = new THREE.Group();
  grp.add(mergeBox(0, new THREE.MeshStandardMaterial({ roughness: 0.3 }), 'vlc-front'), mergeBox(3, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), 'vlc-double'));
  const res = mergeStaticDraws({ groups: [grp] });
  const mesh = res.group.children[0];
  assert.equal(mesh.material.side, THREE.FrontSide);
  const g = mesh.geometry;
  assert.equal(g.attributes.position.count, 24 + 48);
  // Mirrored copy: same positions, negated normals, reversed winding.
  const N = g.attributes.normal, P = g.attributes.position, I = g.index;
  assert.equal(N.getX(48), -N.getX(24));
  assert.equal(P.getX(48), P.getX(24));
  const faceNormal = (t) => {
    const [a, b, c] = [I.getX(t * 3), I.getX(t * 3 + 1), I.getX(t * 3 + 2)].map((i) => new THREE.Vector3().fromBufferAttribute(P, i));
    return new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
  };
  assert.ok(faceNormal(12).dot(faceNormal(24)) < -0.99, 'mirrored triangle faces the other way');
  res.dispose();

  const grp2 = new THREE.Group();
  grp2.add(mergeBox(0, new THREE.MeshStandardMaterial({ roughness: 0.3, side: THREE.DoubleSide }), 'vlc-d1'), mergeBox(3, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), 'vlc-d2'));
  const res2 = mergeStaticDraws({ groups: [grp2] });
  assert.equal(res2.group.children[0].material.side, THREE.DoubleSide);
  assert.equal(res2.group.children[0].geometry.attributes.position.count, 48, 'all-DoubleSide batches are not duplicated');
  res2.dispose();
});

test('Draw merge keeps texture coordinates for textured batches and splits back per value for export', () => {
  const grp = new THREE.Group();
  const tex = new THREE.Texture();
  grp.add(mergeBox(0, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3 }), 'vlc-a'), mergeBox(3, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, metalness: 1 }), 'vlc-b'));
  const res = mergeStaticDraws({ groups: [grp] });
  const g = res.group.children[0].geometry;
  assert.ok(g.attributes.uv, 'a map reads texture coordinates');
  const parts = splitVertexRoughMetal(g).sort((p, q) => p.roughness - q.roughness);
  assert.equal(parts.length, 2);
  assert.ok(Math.abs(parts[0].roughness - 0.3) <= 1 / 255 && parts[0].metalness === 0);
  assert.ok(Math.abs(parts[1].roughness - 0.8) <= 1 / 255 && parts[1].metalness === 1);
  for (const part of parts) {
    assert.equal(part.envMapIntensity, 1);
    assert.equal(part.normalScale, 1);
    assert.equal(part.geometry.index.count, 36);
    assert.equal(part.geometry.attributes.aVlcRM, undefined);
  }
  // Every exported triangle keeps the vertices of its own source box.
  const P = parts[1].geometry.attributes.position, I = parts[1].geometry.index;
  for (let i = 0; i < I.count; i++) assert.ok(P.getX(I.getX(i)) > 2);
  assert.equal(splitVertexRoughMetal(new THREE.BoxGeometry()), null);
  res.dispose();
});

test('Draw merge joins differently tuned botanical cards through per-vertex card parameters', () => {
  const shared = createSharedLookdevUniforms();
  const grp = new THREE.Group();
  const hedge = patchBotanicalCard(new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }), shared, { translucency: 0.18, swayAmp: 0.012 });
  const ivy = patchBotanicalCard(new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), shared, { translucency: 0.28, swayAmp: 0.015, droopWeight: 0.5 });
  assert.match(hedge.customProgramCacheKey(), /^vlc-botcard2-0\.180-0\.0120-0\.00$/);
  grp.add(mergeBox(0, hedge, 'vlc-hedge'), mergeBox(3, ivy, 'vlc-ivy'));
  // Without the per-vertex card patch the cards keep their own programs.
  assert.equal(mergeStaticDraws({ groups: [grp] }).merged, 0);
  const res = mergeStaticDraws({ groups: [grp], botcardPatch: (m) => patchBotanicalCard(m, shared, { perVertex: true }) });
  assert.equal(res.merged, 1);
  const mesh = res.group.children[0];
  assert.match(mesh.material.customProgramCacheKey(), /^vlc-botcard3-attr\|vlc-vrm4$/);
  assert.equal(mesh.material.side, THREE.DoubleSide);
  assert.ok(mesh.geometry.attributes.uv, 'the card patch bends by uv.y');
  const bot = mesh.geometry.attributes.aVlcBot.array;
  assert.deepEqual([...bot.slice(0, 3)], [Math.round(0.18 * 255), Math.round(0.012 / 0.25 * 255), 0]);
  assert.deepEqual([...bot.slice(24 * 4, 24 * 4 + 3)], [Math.round(0.28 * 255), Math.round(0.015 / 0.25 * 255), Math.round(0.5 * 255)]);
  const sh = physicalShader();
  mesh.material.onBeforeCompile(sh, null);
  assert.ok(sh.vertexShader.includes('attribute vec4 aVlcBot;') && sh.vertexShader.includes('float _bDroop = aVlcBot.z;'));
  assert.ok(sh.fragmentShader.includes('* vVlcBotTrans * _sunElev'));
  // The constant-baked variant is unchanged.
  const sh2 = physicalShader();
  hedge.onBeforeCompile(sh2, null);
  assert.ok(!sh2.vertexShader.includes('aVlcBot') && sh2.fragmentShader.includes('* 0.180 * _sunElev'));
  res.dispose();
});

test('Lookdev views read merged roughness/metalness per vertex', () => {
  const grp = new THREE.Group();
  grp.add(mergeBox(0, new THREE.MeshStandardMaterial({ roughness: 0.3 }), 'vlc-a'), mergeBox(3, new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 1 }), 'vlc-b'));
  const res = mergeStaticDraws({ groups: [grp] });
  const src = res.group.children[0].material;
  const fc = decorateVertexRMDebugMaterial(new THREE.MeshBasicMaterial({ vertexColors: true }), src, 'albedo_fc');
  assert.equal(fc.customProgramCacheKey(), 'ff-dbg-fc-vrm');
  const sh = { vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader, uniforms: {} };
  fc.onBeforeCompile(sh, null);
  assert.ok(sh.fragmentShader.includes('vVlcRM.y >= 0.65') && sh.vertexShader.includes('vVlcRM = vec4( aVlcRM.xyz'));
  const rough = decorateVertexRMDebugMaterial(new THREE.MeshBasicMaterial(), src, 'roughness');
  assert.equal(rough.customProgramCacheKey(), 'ff-dbg-rough-vrm');
  const plain = new THREE.MeshBasicMaterial();
  assert.equal(decorateVertexRMDebugMaterial(plain, new THREE.MeshStandardMaterial(), 'albedo_fc'), plain);
  assert.equal(plain.customProgramCacheKey(), new THREE.MeshBasicMaterial().customProgramCacheKey());
  res.dispose();
});

test('Packed asset normal maps read back as RGBA normals for GLB export (z rebuilt like the shader)', () => {
  const data = new Uint8Array([128, 128, 255, 128, 0, 0, 200, 90]);
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGFormat, THREE.UnsignedByteType);
  assert.equal(unpackNormalRGBA(tex), null, 'only textures packed by toPackedNormalTexture');
  tex.userData.vlcPackedNormal = true;
  const out = unpackNormalRGBA(tex);
  assert.equal(out.width, 2);
  assert.equal(out.height, 2);
  assert.deepEqual([...out.pixels.slice(0, 4)], [128, 128, 255, 255], 'a flat texel points straight out');
  assert.deepEqual([...out.pixels.slice(4, 8)], [255, 128, 128, 255], 'a grazing texel has z = 0');
  const [r, g, b] = out.pixels.slice(12, 15);
  const n = [r / 127.5 - 1, g / 127.5 - 1, b / 127.5 - 1];
  assert.ok(Math.abs(Math.hypot(...n) - 1) < 0.02, 'rebuilt normals are unit length');
});

test('Peacocks stroll their loops at a bounded speed even late in a session (loop angle is integrated per frame)', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  const body = ctrl.life.group.getObjectByName('vlc-life-peacock-body');
  const n = ctrl.life.peacocks.length;
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  const prev = [];
  const dt = 1 / 30;
  let maxSpeed = 0;
  // 20 minutes in: with angle = time * speed(t) every fan/drink transition jumped the bird along its loop by
  // (elapsed time x change of speed factor).
  for (let f = 0; f < 30 * 40; f++) {
    ctrl.life.update(dt, 1200 + f * dt, { clockHour: 15, gradeName: 'day', rain: 0 });
    for (let i = 0; i < n; i++) {
      body.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      if (prev[i]) maxSpeed = Math.max(maxSpeed, p.distanceTo(prev[i]) / dt);
      prev[i] = (prev[i] || new THREE.Vector3()).copy(p);
    }
  }
  assert.ok(maxSpeed < 2.5, `A peacock moved at ${maxSpeed.toFixed(2)} m/s`);
  ctrl.dispose();
});

// A flat walk that turns into a ramp: a stand-in for the walker BVH the avatar's foot IK raycasts against.
function rampWalker(slope = 0.12, rampStart = 3) {
  const groundY = (x, z) => Math.max(0, -z - rampStart) * slope;
  return {
    groundY,
    bvh: {
      raycastFirst(ray) {
        const y = groundY(ray.origin.x, ray.origin.z);
        const d = ray.origin.y - y;
        return d < 0 ? null : { distance: d, point: new THREE.Vector3(ray.origin.x, y, ray.origin.z), face: { normal: new THREE.Vector3(0, 1, 0) } };
      },
    },
  };
}

// Bungalow Part 2 style calls (measured velocity, turn rate, walker): straight, a left turn, then up the ramp.
function strollAvatar(av, walker, { frames = 180, bodyLean = null, onFrame = null } = {}) {
  const pos = new THREE.Vector3();
  let yaw = 0;
  for (let f = 0; f < frames; f++) {
    const turn = f >= 60 && f < 100 ? 0.9 : 0;
    yaw += turn / 60;
    pos.x -= Math.sin(yaw) * 1.7 / 60;
    pos.z -= Math.cos(yaw) * 1.7 / 60;
    const y0 = pos.y;
    pos.y = walker.groundY(pos.x, pos.z);
    av.updateLocomotion(1 / 60, {
      position: pos.clone(), yaw, pitch: 0.1, velocity: { x: -Math.sin(yaw) * 1.7, y: (pos.y - y0) * 60, z: -Math.cos(yaw) * 1.7 },
      onGround: true, running: false, turnRate: turn, walker, bodyLean,
    });
    onFrame?.(f, av);
  }
}

test('Shared avatar: an opt-in bodyLean survives the update and is applied before the foot IK, and Bungalow Part 2 poses exactly as before', () => {
  // Bungalow Part 2 never passes bodyLean: never any group roll/pitch, and the same pose values as before the option.
  const bp2 = new RealisticAvatar('nathan');
  const snap = [];
  strollAvatar(bp2, rampWalker(), {
    onFrame: (f, a) => {
      assert.ok(a.group.rotation.x === 0 && a.group.rotation.z === 0, `Frame ${f}: a Bungalow Part 2 avatar leaned`);
      if (f === 89 || f === 179) snap.push(a.hips.position.y, a.spine.quaternion.z, a.legL.hip.quaternion.x, a.legR.knee.quaternion.x, a.legL.ankle.quaternion.x);
    },
  });
  const BP2_POSE = [0.97786, -0.01946, 0.0403, -0.07519, -0.04002, 0.92877, -0.00669, 0.0266, -0.33886, -0.04446];
  snap.forEach((v, i) => assert.ok(Math.abs(v - BP2_POSE[i]) < 2e-5, `Bungalow Part 2 pose value ${i} changed: ${v} (was ${BP2_POSE[i]})`));

  // Positive roll leans left (-X when facing -Z), negative pitch leans forward.
  const still = new RealisticAvatar('nathan');
  still.updateLocomotion(1 / 60, { position: new THREE.Vector3(), yaw: 0, velocity: { x: 0, y: 0, z: 0 }, onGround: true, bodyLean: { pitch: -0.06, roll: 0.05 } });
  still.group.updateMatrixWorld(true);
  const head = still.head.getWorldPosition(new THREE.Vector3());
  assert.ok(head.x < -0.05 && head.z < -0.12, `Lean direction wrong: head at (${head.x.toFixed(3)}, ${head.z.toFixed(3)})`);

  // The lean stays on the group after each update, and planted soles sit as close to the ground as without it.
  const soleError = (bodyLean) => {
    const av = new RealisticAvatar('nathan');
    const walker = rampWalker(0);
    let worst = 0;
    strollAvatar(av, walker, {
      frames: 200,
      bodyLean,
      onFrame: (f, a) => {
        if (bodyLean) assert.ok(a.group.rotation.x === bodyLean.pitch && a.group.rotation.z === bodyLean.roll, `Frame ${f}: lean overwritten`);
        if (f < 60) return;
        a.group.updateMatrixWorld(true);
        for (const [leg, lock] of [[a.legL, a._footLockL], [a.legR, a._footLockR]]) {
          if (lock.blend < 0.6) continue;
          const heel = new THREE.Vector3(0, -REST.ankleY, 0.065).applyMatrix4(leg.ankle.matrixWorld);
          const toe = new THREE.Vector3(0, -REST.ankleY, -0.205).applyMatrix4(leg.ankle.matrixWorld);
          worst = Math.max(worst, Math.abs(Math.min(heel.y - walker.groundY(heel.x, heel.z), toe.y - walker.groundY(toe.x, toe.z))));
        }
      },
    });
    return worst;
  };
  const plain = soleError(null);
  const leaned = soleError({ pitch: -0.08, roll: 0.06, spineBank: 0.3 });
  assert.ok(leaned <= plain + 0.005 && leaned < 0.03, `Leaning lifts or sinks planted soles: ${(leaned * 100).toFixed(2)} cm vs ${(plain * 100).toFixed(2)} cm upright`);
});

// Scripted stand-in for the walker in Lake City avatar mode: walks forward at the stroll speed, turning, climbing and
// crouching as `script` says, on ground that follows it (only downward foot probes hit it, so cameras see open air).
function scriptAvatarWalker(viewer, script) {
  const w = viewer.walker;
  let groundBase = w.position.y;
  Object.assign(w, {
    s: { walkSpeed: 1.72, runSpeed: 4.35, accel: 8.4, eye: 1.62, crouchEye: 1.08 },
    crouching: false,
    landDip: 0,
    bvh: {
      raycastFirst: (ray) => (ray.direction.y < -0.5 && ray.origin.y >= groundBase
        ? { distance: ray.origin.y - groundBase, point: new THREE.Vector3(ray.origin.x, groundBase, ray.origin.z), face: { normal: new THREE.Vector3(0, 1, 0) } }
        : null),
    },
    update(dt) {
      this.yaw += (script.yawRate || 0) * dt;
      const speed = script.crouch ? 1.2 : 1.72;
      this.velocity.set(-Math.sin(this.yaw) * speed, 0, -Math.cos(this.yaw) * speed);
      this.position.x += this.velocity.x * dt;
      this.position.z += this.velocity.z * dt;
      this.position.y += (script.grade || 0) * speed * dt;
      groundBase = this.position.y;
      this.crouching = Boolean(script.crouch);
      this.onGround = true;
    },
  });
  viewer.readInput = () => ({ forward: 1, strafe: 0, run: false });
  return w;
}

test('Lake City avatar stroll: leans into turns and up the walked grade, climbs, crouches with the walker and looks where the camera looks', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.toggleAvatar();
  const script = { yawRate: 0, grade: 0, crouch: false };
  const w = scriptAvatarWalker(viewer, script);
  const frames = (n, each = null) => { for (let i = 0; i < n; i++) { ctrl.updateWalkFrame(1 / 60); each?.(); } };
  const av = ctrl.avatar;

  frames(60);
  const hipsFlat = av.hips.rotation.x;
  const neckLevel = av.neck.rotation.x;
  assert.ok(Math.abs(av.group.rotation.z) < 0.01 && Math.abs(av.group.rotation.x) < 0.01, 'Walking straight on the level must not lean');

  // A left turn (yaw rising): the whole body leans left, into the turn, and keeps that lean through the avatar update.
  script.yawRate = 1.6;
  frames(40);
  assert.ok(av.group.rotation.z > 0.03, `Expected a lean into the left turn, got roll ${av.group.rotation.z.toFixed(3)}`);
  // One yaw spring (the avatar's): the body faces close to its path and the turn rate is the real one.
  assert.ok(Math.abs(w.yaw - av.group.rotation.y) < 0.14, `Body lags its walking direction by ${(w.yaw - av.group.rotation.y).toFixed(3)} rad in a turn`);
  assert.ok(Math.abs(ctrl._avatarYawVel - 1.6) < 0.3, `Turn rate ${ctrl._avatarYawVel.toFixed(2)} rad/s should match the 1.6 rad/s walked`);
  assert.equal(av.group.rotation.z, ctrl._avatarLean.roll, 'The avatar update must keep the handed-over lean');
  script.yawRate = 0;
  frames(40);
  assert.ok(Math.abs(av.group.rotation.z) < 0.01, 'The turn lean must settle once walking straight');

  // Up a 12% ramp: climbing posture (the walker keeps velocity.y at 0) and a forward lean.
  script.grade = 0.12;
  let hipsRamp = 0;
  frames(90, () => { hipsRamp = av.hips.rotation.x; });
  assert.ok(ctrl._avatarLocoVel.y > 0.14, `Climb speed handed to the avatar ${ctrl._avatarLocoVel.y.toFixed(3)} m/s must pass its 0.14 m/s climbing threshold`);
  assert.ok(hipsRamp < hipsFlat - 0.015, `Climbing posture must pitch the pelvis (flat ${hipsFlat.toFixed(3)}, ramp ${hipsRamp.toFixed(3)})`);
  assert.ok(av.group.rotation.x < -0.015, `Walking uphill must lean the body forward, got pitch ${av.group.rotation.x.toFixed(3)}`);
  script.grade = 0;
  frames(60);

  // Ctrl crouch: the walker crouches, so does the avatar.
  script.crouch = true;
  frames(40);
  assert.ok(av.crouchBlend > 0.9, `Avatar must crouch with the walker, crouchBlend ${av.crouchBlend.toFixed(2)}`);
  script.crouch = false;
  frames(60);

  // Vertical drag raises the camera: the head looks down with it.
  ctrl.camPitch = 0.7;
  frames(60);
  assert.ok(ctrl._avatarHeadPitch < -0.4 && av.neck.rotation.x < neckLevel - 0.1,
    `Head must follow the camera down (head pitch ${ctrl._avatarHeadPitch.toFixed(2)}, neck ${av.neck.rotation.x.toFixed(3)} vs ${neckLevel.toFixed(3)})`);
  ctrl.dispose();
});

test('Koi keep their vertex-coloured pattern: hi-red patches and paler fins over each fish\'s own body colour', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  const bodies = ctrl.water.group.getObjectByName('vlc-koi-bodies');
  const tails = ctrl.water.group.getObjectByName('vlc-koi-tails');
  assert.ok(bodies?.isInstancedMesh && tails?.isInstancedMesh);
  assert.equal(bodies.material.vertexColors, true, 'Koi material must read the pattern vertex colours');
  const col = bodies.geometry.attributes.color;
  const swatches = new Map();
  for (let i = 0; i < col.count; i++) swatches.set([col.getX(i), col.getY(i), col.getZ(i)].map((v) => v.toFixed(2)).join(','), [col.getX(i), col.getY(i), col.getZ(i)]);
  assert.ok(swatches.size >= 3, `Expected body, patch and fin colours, found ${swatches.size}`);
  const tints = new Set();
  const c = new THREE.Color(), t = new THREE.Color();
  for (let i = 0; i < bodies.count; i++) {
    bodies.getColorAt(i, c);
    tails.getColorAt(i, t);
    assert.ok(c.equals(t), `Koi ${i}: tail colour must match its body`);
    tints.add(c.getHexString());
    for (const [r, g, b] of swatches.values()) {
      const y = linearLuminance(r * c.r, g * c.g, b * c.b);
      assert.ok(y > 0.03 && y < 0.85, `Koi ${i}: albedo luminance ${y.toFixed(3)} outside [0.03, 0.85]`);
    }
  }
  assert.ok(tints.size >= 3, `Expected several koi varieties, found ${tints.size}`);
  ctrl.dispose();
});

test('Asset pack fetches only the texture slots Lake City consumes', async () => {
  const pack = new LakeCityAssetPack({ renderer: null, dirty: false }, { assetsBase: 'http://127.0.0.1:9/assets' });
  pack.mode = 'http-hybrid';
  const manifest = { textures: { stone_normal: { webp: 'textures/stone_normal.webp' }, stone_ao_curv: { webp: 'textures/stone_ao_curv.webp' } } };
  const prevFetch = globalThis.fetch;
  const prevLoad = THREE.TextureLoader.prototype.load;
  const requested = [];
  globalThis.fetch = async () => ({ ok: true, json: async () => manifest });
  THREE.TextureLoader.prototype.load = function (url, onLoad) { requested.push(url); onLoad(new THREE.Texture()); };
  try {
    const ready = [];
    await pack.load({ onTextureReady: (slot) => ready.push(slot), textureSlots: new Set(['stone_normal']) });
    assert.deepEqual(ready, ['stone_normal']);
    assert.deepEqual(requested, ['http://127.0.0.1:9/assets/textures/stone_normal.webp']);
  } finally {
    globalThis.fetch = prevFetch;
    THREE.TextureLoader.prototype.load = prevLoad;
    pack.dispose?.();
  }
});

test('Realism telemetry is opt-in and measures the stroll: walking footsteps, planted-foot drift, sole contact, root jumps and falls', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.toggleAvatar();
  const w = scriptAvatarWalker(viewer, {});
  const frames = (n) => { for (let i = 0; i < n; i++) ctrl.updateWalkFrame(1 / 60); };
  frames(30);
  assert.equal(ctrl.getRealismTelemetry().frames, 0, 'Nothing is sampled until realism telemetry is turned on');

  ctrl.setRealismTelemetry(true);
  frames(240);
  let t = ctrl.getRealismTelemetry();
  assert.equal(t.frames, 240);
  assert.ok(t.footsteps.count >= 8 && Object.keys(t.footsteps.surfaces).length >= 1, `Walking must trigger footsteps, got ${JSON.stringify(t.footsteps)}`);
  assert.ok(t.footSkate.steps >= 4 && Number.isFinite(t.footSkate.maxCm), `Expected planted steps measured, got ${JSON.stringify(t.footSkate)}`);
  assert.ok(t.soleSamples > 0 && t.soleGroundErrMaxCm < 10, `Planted soles must sit near the ground, got ${t.soleGroundErrMaxCm} cm`);
  assert.equal(t.rootJumps, 0, 'Steady walking must not jump the root');
  assert.equal(t.falls, 0);
  assert.equal(t.camOccludedFrames, 0, 'Open ground must never occlude the chase camera');
  const { visible, awareness, ...counts } = t.residents;
  assert.deepEqual(counts, { total: ctrl.life.residents.length, shown: ctrl.life.residents.length, soloMode: false });
  assert.ok(Number.isInteger(visible) && visible >= 0 && visible <= ctrl.life.residents.length, `residents in view: ${visible}`);
  assert.ok(awareness && Number.isFinite(awareness.headTurnMaxDeg) && Number.isFinite(awareness.yieldMaxM), `awareness summary: ${JSON.stringify(awareness)}`);
  assert.ok(ctrl.life.residents.length <= 10, 'At most 10 residents city-wide');

  // A 2 m snap in one frame is a root jump; stepping into liquid lake water is a fall the safe-footing guard rescues.
  w.position.x += 2.0;
  frames(1);
  const waterZ = spec.lake.waterZ;
  w.position.set(16, waterZ - 0.6, 55);
  frames(1);
  ctrl.setResidentsVisible(false);
  t = ctrl.getRealismTelemetry();
  assert.ok(t.rootJumps >= 1 && t.rootJumpMaxM > 1.5, `Expected the 2 m snap counted, got ${t.rootJumps} (${t.rootJumpMaxM} m)`);
  assert.equal(t.falls, 1, 'Stepping into the lake must count one rescued fall');
  assert.deepEqual({ ...t.residents, awareness: null }, { total: ctrl.life.residents.length, shown: 0, soloMode: true, visible: 0, awareness: null });

  ctrl.setRealismTelemetry(false);
  frames(10);
  assert.equal(ctrl.getRealismTelemetry().frames, t.frames, 'Turning telemetry off stops sampling');
  ctrl.dispose();
});

// A walker the test steers like a player: speed, heading and Shift, eased at the real walker's acceleration, over a
// height field whose steps it snaps up and down in one frame as the real walker does (flat unless given).
function commandedAvatarWalker(viewer, cmd, heightAt = () => 0) {
  const w = viewer.walker;
  Object.assign(w, {
    s: { walkSpeed: 1.72, runSpeed: 4.35, accel: 8.4, eye: 1.62, crouchEye: 1.08 },
    crouching: false,
    landDip: 0,
    bvh: {
      raycastFirst: (ray) => {
        const g = heightAt(ray.origin.x, ray.origin.z);
        return ray.direction.y < -0.5 && ray.origin.y >= g
          ? { distance: ray.origin.y - g, point: new THREE.Vector3(ray.origin.x, g, ray.origin.z), face: { normal: new THREE.Vector3(0, 1, 0) } }
          : null;
      },
    },
    update(dt) {
      this.yaw = cmd.yaw;
      const tvx = -Math.sin(this.yaw) * cmd.speed, tvz = -Math.cos(this.yaw) * cmd.speed;
      let dvx = tvx - this.velocity.x, dvz = tvz - this.velocity.z;
      const dv = Math.hypot(dvx, dvz), maxDv = 8.4 * dt;
      if (dv > maxDv) { dvx *= maxDv / dv; dvz *= maxDv / dv; }
      this.velocity.set(this.velocity.x + dvx, 0, this.velocity.z + dvz);
      this.position.x += this.velocity.x * dt;
      this.position.z += this.velocity.z * dt;
      this.position.y = heightAt(this.position.x, this.position.z);
      this.onGround = true;
    },
  });
  viewer.readInput = () => ({ forward: cmd.speed > 0 ? 1 : 0, strafe: 0, run: Boolean(cmd.run) });
  return w;
}

// The sole of a planted foot against a height field: how deep its deepest point is in the ground and how far its
// nearest point is above it (heel end, ankle, ball, toe tip).
function soleAgainst(leg, heightAt) {
  leg.ankle.updateWorldMatrix(true, false);
  let sink = 0, gap = Infinity;
  for (const z of [0.065, 0, -0.13, -0.205]) {
    const q = new THREE.Vector3(0, -REST.ankleY, z).applyMatrix4(leg.ankle.matrixWorld);
    const above = q.y - heightAt(q.x, q.z);
    sink = Math.max(sink, -above);
    gap = Math.min(gap, Math.max(0, above));
  }
  return { sink, gap };
}

test('Foot planter (Spot 1 script): planted feet hold still on the ground through a walk, a stop, turns in place, a Shift burst and a curve', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.toggleAvatar();
  const yawEast = -Math.PI / 2;
  const cmd = { speed: 0, yaw: yawEast, run: false };
  const w = commandedAvatarWalker(viewer, cmd);
  w.position.set(-8, 0, 18.6);
  w.yaw = yawEast;
  ctrl._resetAvatarMotionState();
  ctrl.avatar.snapPose?.(w.position, yawEast);
  const fp = ctrl.footPlanter;
  const av = ctrl.avatar;
  const kinds = { strike: 0, step: 0 };
  let worst = { sink: 0, gap: 0 };
  const frames = (n, each = null) => {
    for (let i = 0; i < n; i++) {
      each?.(i);
      ctrl.updateWalkFrame(1 / 60);
      for (const e of fp.events) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
      fp.feet.forEach((f, k) => {
        if (f.mode !== 'plant') return;
        const c = soleAgainst(k ? av.legR : av.legL, () => 0);
        worst = { sink: Math.max(worst.sink, c.sink), gap: Math.max(worst.gap, c.gap) };
      });
    }
  };
  frames(30);
  ctrl.setRealismTelemetry(true);
  cmd.speed = 1.72; frames(180);                                     // walk east
  const walkStrikes = kinds.strike;
  cmd.speed = 0; frames(90);                                         // planted stop
  const stepsBeforeTurn = kinds.step;
  cmd.yaw = yawEast + Math.PI / 2; frames(120);                      // 90 deg turn in place
  const turnSteps = kinds.step - stepsBeforeTurn;
  cmd.yaw += Math.PI; frames(150);                                   // 180 deg pivot
  cmd.speed = 4.35; cmd.run = true; frames(70);                      // Shift burst
  cmd.speed = 0; cmd.run = false; frames(60);
  cmd.speed = 1.72; frames(200, () => { cmd.yaw += 0.5 / 60; });    // curve
  cmd.speed = 0; frames(90);
  const t = ctrl.getRealismTelemetry();

  assert.ok(walkStrikes >= 6, `Walking 5 m must plant heel strikes, got ${walkStrikes}`);
  assert.ok(turnSteps >= 2, `A 90 deg turn in place must be stepped round, got ${turnSteps} steps`);
  assert.ok(t.footSkate.steps >= 30, `Expected the stances measured, got ${t.footSkate.steps}`);
  assert.ok(t.footSkate.maxCm <= 0.5, `Planted feet must not slide (gate 2 cm), worst stance ${t.footSkate.maxCm} cm`);
  assert.ok(t.soleGroundErrMaxCm <= 0.5, `Planted soles must stand on the ground (gate 3 cm), worst ${t.soleGroundErrMaxCm} cm`);
  assert.ok(t.stanceCoverage >= 0.97, `Feet must be down through the gait's stance, coverage ${t.stanceCoverage}`);
  assert.ok(worst.sink <= 0.003 && worst.gap <= 0.005, `Against the ground itself: sink ${worst.sink.toFixed(4)} m, gap ${worst.gap.toFixed(4)} m`);
  assert.equal(t.rootJumps, 0, 'Nothing in the script may jump the root');
  assert.ok(t.footsteps.count >= Math.max(2, t.footSkate.steps * 0.5), `Footsteps must follow the contacts, got ${t.footsteps.count} for ${t.footSkate.steps} stances`);
  // Standing at the end: both feet down beside the body, facing (about) where it faces.
  for (const f of fp.feet) {
    assert.equal(f.mode, 'plant');
    const dYaw = Math.atan2(Math.sin(f.yaw - av.visualYaw), Math.cos(f.yaw - av.visualYaw));
    assert.ok(Math.abs(dYaw) < 0.5, `A standing foot faces ${dYaw.toFixed(2)} rad off the body`);
    assert.ok(Math.hypot(f.ax - w.position.x, f.az - w.position.z) < 0.3, 'A standing foot stays under the body');
  }
  assert.ok(av.footContacts.every((c) => c.planted && c.soleGround?.length === 4), 'Contacts expose the planted state and the ground under each sole point');
  ctrl.dispose();
});

test('Foot planter over a lip, a kerb, a ramp, a kerb down and stairs: no sole sinks, planted soles rest on the ground, strides adjust at edges, the body rides over step snaps', () => {
  // East along z = 18.6 from x = -8: a 3.4 cm lip, a 12 cm kerb, a 12 % ramp, a 12 cm kerb down, three 15 cm stairs.
  const heightAt = (x) => {
    let y = 0;
    if (x >= -6.0) y += 0.034;
    if (x >= -4.0) y += 0.12;
    if (x >= -2.0) y += Math.min(x + 2.0, 2.0) * 0.12;
    if (x >= 1.0) y -= 0.12;
    for (let k = 0; k < 3; k++) if (x >= 3.0 + k * 0.3) y += 0.15;
    return y;
  };
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.toggleAvatar();
  const yawEast = -Math.PI / 2;
  const cmd = { speed: 0, yaw: yawEast, run: false };
  const w = commandedAvatarWalker(viewer, cmd, heightAt);
  w.position.set(-8, 0, 18.6);
  w.yaw = yawEast;
  ctrl._resetAvatarMotionState();
  ctrl.avatar.snapPose?.(w.position, yawEast);
  const fp = ctrl.footPlanter;
  const av = ctrl.avatar;
  let worst = { sink: 0, gap: 0 };
  let shifted = 0, walkerSnap = 0, bodyStep = 0;
  let prevW = w.position.y, prevBody = null;
  const frames = (n) => {
    for (let i = 0; i < n; i++) {
      ctrl.updateWalkFrame(1 / 60);
      fp.feet.forEach((f, k) => {
        if (f.landing && (f.shF !== 0 || f.shR !== 0)) shifted++;
        if (f.mode !== 'plant') return;
        const c = soleAgainst(k ? av.legR : av.legL, heightAt);
        worst = { sink: Math.max(worst.sink, c.sink), gap: Math.max(worst.gap, c.gap) };
      });
      walkerSnap = Math.max(walkerSnap, Math.abs(w.position.y - prevW));
      prevW = w.position.y;
      if (prevBody !== null) bodyStep = Math.max(bodyStep, Math.abs(av.group.position.y - prevBody));
      prevBody = av.group.position.y;
    }
  };
  frames(30);
  ctrl.setRealismTelemetry(true);
  cmd.speed = 1.72; frames(520);                  // up and over everything, onto the top stair
  cmd.speed = 0; frames(90);
  cmd.yaw = yawEast + Math.PI; frames(150);       // turn round on the top stair
  cmd.speed = 1.72; frames(420);                  // back down the stairs, up the kerb, down the ramp, kerb and lip
  cmd.speed = 0; frames(90);
  const t = ctrl.getRealismTelemetry();

  assert.ok(w.position.x < -4.5, `The walk must come back past the kerb, ended at x = ${w.position.x.toFixed(2)}`);
  assert.ok(worst.sink <= 0.005, `No planted sole point may sink into the ground, worst ${(worst.sink * 100).toFixed(2)} cm`);
  assert.ok(worst.gap <= 0.012, `Planted soles must rest on the ground, worst gap ${(worst.gap * 100).toFixed(2)} cm`);
  assert.ok(shifted > 0, 'Strides landing across an edge must be lengthened or shortened onto one surface');
  assert.ok(t.footSkate.maxCm <= 0.5, `Planted feet must not slide, worst ${t.footSkate.maxCm} cm`);
  assert.ok(t.soleGroundErrMaxCm <= 1.0, `Telemetry sole error ${t.soleGroundErrMaxCm} cm`);
  assert.ok(walkerSnap >= 0.1, `The walker must snap up and down steps for this test to mean anything (${walkerSnap.toFixed(3)} m)`);
  assert.ok(bodyStep <= 0.05, `The body must ride over step snaps, not jump with them: ${bodyStep.toFixed(3)} m in one frame`);
  assert.equal(t.rootJumps, 0, 'The (step-smoothed) root must not jump');
  ctrl.dispose();
});

test('Realism telemetry catches what it is there to catch: a sliding planted foot, a sole sunk in the ground or hovering, but not a heel rolling up over a planted toe', () => {
  const tel = new RealismTelemetry();
  tel.enabled = true;
  const mkLeg = () => { const ankle = new THREE.Object3D(); ankle.position.set(0, REST.ankleY, 0); return { ankle }; };
  const av = {
    legL: mkLeg(), legR: mkLeg(), walkPhase: 0, speedBlend: 0, airBlend: 0, crouchBlend: 0,
    footContacts: [{ planted: true, soleGround: [0, 0, 0, 0] }, { planted: false, soleGround: null }],
    footGroundL: 0, footGroundR: 0,
  };
  const root = new THREE.Vector3();
  const frame = () => tel.sampleAvatar(av, { rootPos: root, speed: 0 });
  const stance = (n, each) => {
    av.footContacts[0].planted = true;
    for (let i = 0; i < n; i++) { each(i); frame(); }
    av.footContacts[0].planted = false;
    frame();
  };
  const ankle = av.legL.ankle;
  // A heel rising about the toe tip (push-off): the toe stays put, so the stance has not slid.
  stance(20, (i) => {
    const p = -0.5 * (i / 19);
    ankle.rotation.set(p, 0, 0);
    // keep the toe tip (0, -h, -0.205) where it was: ankle = toe - R(p) * (0, -h, -0.205)
    const local = new THREE.Vector3(0, -REST.ankleY, -0.205).applyEuler(ankle.rotation);
    ankle.position.set(0 - local.x, 0 - local.y, -0.205 - local.z);
  });
  let snap = tel.snapshot();
  assert.ok(snap.footSkate.maxCm < 0.1, `A heel rolling over a planted toe is not a slide, measured ${snap.footSkate.maxCm} cm`);
  assert.ok(snap.soleGroundErrMaxCm < 0.1, `... nor off the ground, measured ${snap.soleGroundErrMaxCm} cm`);
  // A flat foot dragged 5 mm a frame for 10 frames: 4.5 cm of skate.
  ankle.rotation.set(0, 0, 0);
  stance(10, (i) => ankle.position.set(0.005 * i, REST.ankleY, 0));
  snap = tel.snapshot();
  assert.ok(snap.footSkate.maxCm >= 4, `A dragged foot must show as skate, measured ${snap.footSkate.maxCm} cm`);
  // The toe tip 2 cm into a step that rises under it: sinking, even with the heel on the ground.
  av.footContacts[0].soleGround = [0, 0, 0, 0.02];
  stance(3, () => ankle.position.set(0, REST.ankleY, 0));
  snap = tel.snapshot();
  assert.ok(snap.soleGroundErrMaxCm >= 1.9, `A sole point inside the ground must count, measured ${snap.soleGroundErrMaxCm} cm`);
  // A foot hovering 2.5 cm over flat ground.
  tel.reset();
  tel.enabled = true;
  av.footContacts[0].soleGround = [0, 0, 0, 0];
  stance(3, () => ankle.position.set(0, REST.ankleY + 0.025, 0));
  snap = tel.snapshot();
  assert.ok(snap.soleGroundErrMaxCm >= 2.4, `A hovering planted foot must count, measured ${snap.soleGroundErrMaxCm} cm`);
});

// A walker that moves as the real one does from the input it is given (heading, forward/strafe, Shift), over a
// height field (flat unless given).
function inputAvatarWalker(viewer, heightAt = () => 0) {
  const w = viewer.walker;
  Object.assign(w, {
    s: { walkSpeed: 1.72, runSpeed: 4.35, accel: 8.4, eye: 1.62, crouchEye: 1.08, radius: 0.27, turnSpeed: 2.2 },
    crouching: false,
    landDip: 0,
    eyeY: 1.62,
    bvh: {
      raycastFirst: (ray) => {
        const g = heightAt(ray.origin.x, ray.origin.z);
        return ray.direction.y < -0.5 && ray.origin.y >= g
          ? { distance: ray.origin.y - g, point: new THREE.Vector3(ray.origin.x, g, ray.origin.z), face: { normal: new THREE.Vector3(0, 1, 0) } }
          : null;
      },
    },
    update(dt, input) {
      this.yaw += Math.max(-1, Math.min(1, input.turn || 0)) * this.s.turnSpeed * dt;
      const speed = input.run ? this.s.runSpeed : this.s.walkSpeed;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      let mx = -fx * (input.forward || 0) + fz * (input.strafe || 0);
      let mz = -fz * (input.forward || 0) - fx * (input.strafe || 0);
      const ml = Math.hypot(mx, mz);
      if (ml > 1) { mx /= ml; mz /= ml; }
      const k = 1 - Math.exp(-this.s.accel * dt);
      this.velocity.x += (mx * speed - this.velocity.x) * k;
      this.velocity.z += (mz * speed - this.velocity.z) * k;
      this.position.x += this.velocity.x * dt;
      this.position.z += this.velocity.z * dt;
      this.position.y = heightAt(this.position.x, this.position.z);
      this.onGround = true;
      this.eyeY = this.position.y + 1.62;
    },
  });
  return w;
}

async function benchSitStand(startU, startV, label, { treeAt = null } = {}) {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.toggleAvatar();
  const bench = ctrl.seats.seats.find((s) => s.id === 'seat-prom-hero');
  assert.ok(bench?.bench, 'Promenade benches carry their armrest geometry');
  const groundY = bench.position.y;
  const w = inputAvatarWalker(viewer, () => groundY);
  let input = { forward: 0, strafe: 0, run: false };
  viewer.readInput = () => input;
  const fwd = new THREE.Vector3(-Math.sin(bench.yaw), 0, -Math.cos(bench.yaw));
  const right = new THREE.Vector3(Math.cos(bench.yaw), 0, -Math.sin(bench.yaw));
  const start = bench.position.clone().addScaledVector(fwd, startV).addScaledVector(right, startU);
  w.position.set(start.x, groundY, start.z);
  w.yaw = bench.yaw + Math.PI;
  let trees = null;
  if (treeAt) {
    // a tree where the walk round the near end of the bench would go: the walk takes the far end instead
    const { buildTreeCamera } = await import('./lake-city/tree-camera.js');
    const p = bench.position.clone().addScaledVector(right, treeAt[0]).addScaledVector(fwd, treeAt[1]);
    trees = buildTreeCamera([{ x: p.x, z: p.z, y0: groundY - 0.14, r: 0.22, top: groundY + 2.6, cy: groundY + 2.4, cr: 3, species: 'sakura_blossom' }]);
    // and the bench's own collision box (bridges-props.js), which the stand spot keeps just clear of
    const { MeshBVH } = await import('three-mesh-bvh');
    const box = new THREE.BoxGeometry(1.78, 0.86, 0.56);
    box.applyMatrix4(new THREE.Matrix4().makeRotationY(bench.yaw).setPosition(bench.position.x, groundY + 0.43, bench.position.z));
    w.surfaces = [trees.walkBvh, new MeshBVH(box)];
  }
  const side = treeAt ? -Math.sign(startU) : Math.sign(startU);
  ctrl._resetAvatarMotionState();
  ctrl.avatar.snapPose(w.position, w.yaw);
  for (let i = 0; i < 30; i++) ctrl.updateWalkFrame(1 / 60);
  ctrl.setRealismTelemetry(true);
  assert.equal(ctrl.sitOnSeat(bench), true);
  const phases = new Set();
  const prev = ctrl.avatar.group.position.clone();
  let maxRootStep = 0, frames = 0, insideBench = 0, maxHandStep = 0;
  let prevHand = null;
  const step = () => {
    ctrl.updateWalkFrame(1 / 60);
    frames++;
    const ph = ctrl._seatSeq?.phase || (ctrl.seated ? 'seated' : 'walk');
    phases.add(ph);
    // the armrest hand, from sitting down to standing up: it moves at a hand's pace, never pops
    const arm = (ctrl._seatSeq?.plan || ctrl.seated?.seq)?.arm;
    if (arm && (ph === 'lower' || ph === 'seated' || ph === 'rise')) {
      const hand = (arm.side > 0 ? ctrl.avatar.armR : ctrl.avatar.armL).socket.getWorldPosition(new THREE.Vector3());
      if (prevHand) maxHandStep = Math.max(maxHandStep, hand.distanceTo(prevHand));
      prevHand = hand;
    } else prevHand = null;
    const p = ctrl.avatar.group.position;
    maxRootStep = Math.max(maxRootStep, p.distanceTo(prev));
    prev.copy(p);
    const d = w.position.clone().sub(bench.position);
    if (Math.abs(d.dot(right)) < 0.88 + 0.2 && Math.abs(d.dot(fwd)) < 0.28 + 0.2) insideBench++;
  };
  while (!ctrl.seated && frames < 900) step();
  assert.ok(ctrl.seated, `${label}: must sit within 15 s (phases ${[...phases].join(', ')})`);
  for (const ph of ['approach', 'turn', 'lower']) assert.ok(phases.has(ph), `${label}: the sit must ${ph} (saw ${[...phases].join(', ')})`);
  assert.equal(insideBench, 0, `${label}: the walk to the bench must go round it, not through it`);
  const slot = ctrl.seated.seat.position;
  const along = slot.clone().sub(bench.position).dot(right);
  assert.ok(Math.abs(Math.abs(along) - 0.4) < 0.01 && Math.sign(along) === side, `${label}: sits beside the armrest on the side it came from, or the far side when a tree is in the way (u = ${along.toFixed(2)})`);
  const feetSeated = ctrl.footPlanter.feet.map((f) => new THREE.Vector3(f.ax, f.ay, f.az));
  assert.ok(ctrl.footPlanter.feet.every((f) => f.mode === 'plant'), 'The feet stay planted while sitting');
  for (let i = 0; i < 120; i++) step();
  {
    // the thighs near level over the front slat and the feet flat under the knees, not stretched out ahead
    for (const leg of [ctrl.avatar.legL, ctrl.avatar.legR]) {
      const hip = leg.hip.getWorldPosition(new THREE.Vector3()), knee = leg.knee.getWorldPosition(new THREE.Vector3());
      const slope = THREE.MathUtils.radToDeg(Math.asin((hip.y - knee.y) / hip.distanceTo(knee))); assert.ok(slope < 22, `${label}: the thigh slopes ${slope.toFixed(1)} deg down`);
    }
    // a resting arm, sitting back against the backrest: the upper arm hangs beside the body (not hitched up behind
    // it, not winged out), the forearm sloping down to the hand at the front of the armrest
    const arm = ctrl.seated.seq.arm, A = arm.side > 0 ? ctrl.avatar.armR : ctrl.avatar.armL;
    const sh = A.shoulder.getWorldPosition(new THREE.Vector3()), el = A.elbow.getWorldPosition(new THREE.Vector3());
    const wr = A.wrist.getWorldPosition(new THREE.Vector3());
    const up = el.clone().sub(sh), fa = wr.clone().sub(el);
    const upperFromVert = THREE.MathUtils.radToDeg(up.angleTo(new THREE.Vector3(0, -1, 0)));
    const foreBelowHoriz = THREE.MathUtils.radToDeg(Math.asin(-fa.y / fa.length()));
    const elbowOut = up.dot(right) * arm.side;
    assert.ok(upperFromVert < 42, `${label}: the seated upper arm hangs (${upperFromVert.toFixed(1)} deg from vertical)`);
    assert.ok(foreBelowHoriz > 15 && foreBelowHoriz < 50, `${label}: the forearm slopes down to the armrest (${foreBelowHoriz.toFixed(1)} deg)`);
    assert.ok(elbowOut > 0 && elbowOut < 0.1, `${label}: the elbow stays by the body (${(elbowOut * 100).toFixed(1)} cm out)`);
    assert.ok(wr.clone().sub(sh).dot(fwd) > 0.03, `${label}: the hand rests ahead of the shoulder`);
  }
  input = { forward: 0, strafe: 0, run: false };
  assert.equal(ctrl.standUpFromSeat(), true);
  assert.equal(ctrl._seatSeq?.phase, 'rise');
  while (ctrl._seatSeq && frames < 2000) step();
  const feetStood = ctrl.footPlanter.feet.map((f) => new THREE.Vector3(f.ax, f.ay, f.az));
  feetSeated.forEach((p, k) => assert.ok(p.distanceTo(feetStood[k]) < 0.002, `${label}: foot ${k} must not move from sitting down to standing up`));
  assert.ok(ctrl.avatar.group.position.distanceTo(w.position) < 0.01, `${label}: standing up ends where the walk carries on`);
  for (let i = 0; i < 40; i++) step();
  input = { forward: 1, strafe: 0, run: false };
  for (let i = 0; i < 60; i++) step();
  const t = ctrl.getRealismTelemetry();
  assert.ok(maxRootStep < 0.04, `${label}: the body must move continuously (largest step ${maxRootStep.toFixed(3)} m/frame)`);
  assert.ok(maxHandStep < 0.05, `${label}: the armrest hand takes hold and lets go smoothly (largest step ${maxHandStep.toFixed(3)} m/frame)`);
  assert.equal(t.rootJumps, 0, `${label}: no root jump (max excess ${t.rootJumpMaxM} m)`);
  assert.ok(t.footSkate.maxCm <= 0.5, `${label}: planted feet never slide, worst ${t.footSkate.maxCm} cm`);
  assert.ok(t.armrest && t.armrest.frames >= 120, `${label}: the hand rests on the armrest the whole time seated (${t.armrest?.frames} frames)`);
  assert.equal(t.armrest.overFrames, t.armrest.frames, `${label}: the palm stays over the armrest`);
  assert.ok(t.armrest.gapMinCm >= -1.0 && t.armrest.gapMaxCm <= 1.0, `${label}: the palm rests on the armrest top (gap ${t.armrest.gapMinCm}..${t.armrest.gapMaxCm} cm)`);
  ctrl.dispose();
  trees?.dispose();
}

test('Tree colliders: trunks are solid cylinders (those on a walkway stay passable on foot), crowns give the shoulder camera a ceiling', async () => {
  const { buildTreeCamera, pathRibbonTest } = await import('./lake-city/tree-camera.js');
  const { speciesCameraInfo } = await import('./lake-city/forest.js');
  const { buildSpecies } = await import('./plant-builders.js');
  const sak = speciesCameraInfo(buildSpecies('sakura_blossom', 2026 + 'sakura_blossom'.length * 37, {}));
  assert.ok(sak.trunkR > 0.18 && sak.trunkR < 0.3, `cherry trunk radius from its base ring (${sak.trunkR})`);
  assert.ok(sak.canopyY > 2.2 && sak.canopyY < 3.2 && sak.canopyR > 2.5, `cherry crown starts above head height (${sak.canopyY}, r ${sak.canopyR})`);
  assert.equal(speciesCameraInfo(buildSpecies('shrub_round', 7, {})), null, 'shrubs have no trunk');
  const onPath = pathRibbonTest([{ points: [[0, 0], [20, 0]], width: 3 }]);
  assert.equal(onPath(10, 1.0, 0.2), true, 'a trunk inside the ribbon is on the path');
  assert.equal(onPath(10, 2.2, 0.2), false, 'a trunk past the kerb is not');
  const tree = (x, z, extra = {}) => ({ x, z, y0: 0, r: 0.25, top: 2.8, cy: 2.6, cr: 3.5, species: 'sakura_blossom', ...extra });
  const tc = buildTreeCamera([tree(5, -6), tree(10, -1)], { onPath });
  assert.equal(tc.trunks, 2);
  assert.deepEqual(tc.onPaths.map((p) => [p.x, p.y]), [[10, 1]], 'the trunk on the walkway is set apart');
  const ray = new THREE.Ray(new THREE.Vector3(5, 1.2, -9), new THREE.Vector3(0, 0, 1));
  const hit = tc.walkBvh.raycastFirst(ray, THREE.DoubleSide);
  assert.ok(hit && Math.abs(hit.distance - (3 - 0.25)) < 0.03, `a ray meets the solid trunk at its bark (${hit?.distance})`);
  assert.equal(tc.walkBvh.raycastFirst(new THREE.Ray(new THREE.Vector3(10, 1.2, -4), new THREE.Vector3(0, 0, 1)), THREE.DoubleSide), null, 'the walkway trunk is not in the walk collider');
  assert.ok(tc.pathBvh.raycastFirst(new THREE.Ray(new THREE.Vector3(10, 1.2, -4), new THREE.Vector3(0, 0, 1)), THREE.DoubleSide), 'but it still stops a camera');
  assert.equal(tc.ceilingAt(5, -6 + 2), 2.6, 'under the crown the ceiling is its underside');
  assert.ok(tc.ceilingAt(5, -6 + 3.6) > 3.5, 'it lifts away at the rim');
  assert.equal(tc.ceilingAt(40, 40), Infinity, 'open sky elsewhere');
  tc.dispose();
});

test('Bench (Spot 1): [E] walks to the promenade bench, turns round, sits beside an armrest with a hand on it, stands up again; the body never jumps and the feet hold', async () => {
  await benchSitStand(0.9, 1.6, 'from the front');
  await benchSitStand(-0.6, -1.1, 'from behind');
  await benchSitStand(-0.6, -1.1, 'from behind, a tree at the near end', { treeAt: [-1.45, 0.73] });
});

test('Avatar switch (P), three times mid-walk: the next body takes over mid-stride on the same planted feet; every body was built and patched up front', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  assert.ok(ctrl.avatars.length >= 2, 'Lake City keeps more than one playable avatar');
  for (const a of ctrl.avatars) {
    assert.equal(a.group.parent, viewer.root, 'Every playable avatar is in the scene (hidden) from boot, so prewarm compiles it');
    assert.ok(a.materials.some((m) => String(m.customProgramCacheKey?.()).includes('lc-look1')), 'Every avatar wears the Lake City cloth look');
  }
  ctrl.toggleAvatar();
  const yawEast = -Math.PI / 2;
  const cmd = { speed: 0, yaw: yawEast, run: false };
  const w = commandedAvatarWalker(viewer, cmd);
  w.position.set(-8, 0, 18.6);
  w.yaw = yawEast;
  ctrl._resetAvatarMotionState();
  ctrl.avatar.snapPose(w.position, yawEast);
  for (let i = 0; i < 30; i++) ctrl.updateWalkFrame(1 / 60);
  ctrl.setRealismTelemetry(true);
  cmd.speed = 1.72;
  const seen = [ctrl.avatar.preset];
  for (let i = 0; i < 300; i++) {
    if (i === 70 || i === 140 || i === 210) {
      const planted = ctrl.footPlanter.feet.filter((f) => f.mode === 'plant').map((f) => ({ f, x: f.ax, y: f.ay, z: f.az }));
      const prevAv = ctrl.avatar, phase = prevAv.walkPhase, blend = prevAv.speedBlend;
      assert.equal(ctrl.switchAvatar(), true);
      assert.notEqual(ctrl.avatar, prevAv);
      assert.equal(prevAv.group.visible, false);
      assert.equal(ctrl.avatar.group.visible, true);
      assert.equal(ctrl.avatar.walkPhase, phase, 'The gait carries on from the same phase');
      assert.equal(ctrl.avatar.speedBlend, blend);
      assert.equal(ctrl.footPlanter.avatar, ctrl.avatar);
      assert.equal(ctrl.avatar.footContacts, prevAv.footContacts, 'The contacts are handed over, not rebuilt');
      ctrl.updateWalkFrame(1 / 60);
      for (const p of planted) {
        if (p.f.mode !== 'plant') continue;
        assert.ok(Math.hypot(p.f.ax - p.x, p.f.ay - p.y, p.f.az - p.z) < 1e-6, 'A planted foot stays where it is through a switch');
        const leg = p.f.index ? ctrl.avatar.legR : ctrl.avatar.legL;
        const a = leg.ankle.getWorldPosition(new THREE.Vector3());
        assert.ok(Math.hypot(a.x - p.f.tx, a.y - p.f.ty, a.z - p.f.tz) < 0.003, 'The new leg reaches the planted foot');
      }
      seen.push(ctrl.avatar.preset);
      continue;
    }
    ctrl.updateWalkFrame(1 / 60);
  }
  cmd.speed = 0;
  for (let i = 0; i < 90; i++) ctrl.updateWalkFrame(1 / 60);
  const t = ctrl.getRealismTelemetry();
  assert.deepEqual(seen, ['nathan', 'companion', 'nathan', 'companion']);
  assert.equal(t.avatar.switches, 3);
  assert.ok(t.footSkate.steps >= 12 && t.footSkate.maxCm <= 0.5, `Stances across the switches hold (worst ${t.footSkate.maxCm} cm over ${t.footSkate.steps})`);
  assert.equal(t.rootJumps, 0);
  assert.ok(t.soleGroundErrMaxCm <= 0.5, `Soles stay on the ground through the switches (${t.soleGroundErrMaxCm} cm)`);
  // not while seated or riding
  ctrl.seated = { seat: { yaw: 0 } };
  assert.equal(ctrl.switchAvatar(), false);
  ctrl.seated = null;
  ctrl.dispose();
});

test('Rain soaks the avatar clothes from the shoulders down (wet hems from splashes), not under a roof, and dries slowly; cloth creases follow the bend; all by uniforms', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.toggleAvatar();
  const w = inputAvatarWalker(viewer, () => 0);
  viewer.readInput = () => ({ forward: 1, strafe: 0, run: false });
  const look = ctrl._looks.get(ctrl.avatar);
  assert.equal(look.fabrics.length, 4, 'Tee, trim, joggers and socks wear the cloth look');
  // the patch: one key per garment, the soak and crease code, this avatar's uniforms
  const fabric = look.fabrics[0];
  assert.match(fabric.customProgramCacheKey(), /^bp2-fabric-.*\|lc-look1$/);
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader, defines: {} };
  fabric.onBeforeCompile(shader, null);
  assert.ok(shader.fragmentShader.includes('lcWetMask') && shader.fragmentShader.includes('lcCrease') && shader.fragmentShader.includes('roughnessFactor *= mix(1.0, 0.58, lcWetM)'));
  assert.equal(shader.uniforms.lcWet, look.uniforms.lcWet, 'Soaking is a uniform shared by the garments');
  const hair0 = look.hair.mat.roughness;
  ctrl.setRain(true);
  for (let i = 0; i < 25 * 30; i++) ctrl.updateWalkFrame(1 / 30);
  assert.ok(look.uniforms.lcWet.value > 0.4 && look.uniforms.lcWet.value < 0.6, `25 s of rain soaks about half way (${look.uniforms.lcWet.value.toFixed(2)})`);
  assert.ok(look.uniforms.lcSplash.value > 0.9, 'Walking on wet ground wets the hems');
  assert.ok(look.hair.mat.roughness < hair0 * 0.75, 'Damp hair turns glossier');
  assert.equal(ctrl.getRealismTelemetry().avatar.wetness, +look.uniforms.lcWet.value.toFixed(3));
  // under a roof it stops soaking in
  viewer.walker.optionalBVHs = [{ raycastFirst: (ray) => (ray.direction.y > 0.5 ? { distance: 2.5 } : null) }];
  const wet0 = look.uniforms.lcWet.value;
  for (let i = 0; i < 10 * 30; i++) ctrl.updateWalkFrame(1 / 30);
  assert.equal(ctrl._sheltered, true);
  assert.ok(look.uniforms.lcWet.value <= wet0 + 1e-6, 'Under a roof the clothes do not get wetter');
  viewer.walker.optionalBVHs = [];
  ctrl.setRain(false);
  for (let i = 0; i < 30 * 30; i++) ctrl.updateWalkFrame(1 / 30);
  assert.ok(look.uniforms.lcWet.value < wet0 && look.uniforms.lcWet.value > wet0 - 0.2, 'Clothes dry slowly once the rain stops');
  // a proof capture can hold the wetness
  ctrl.setAvatarWetness(1, 1);
  assert.equal(look.uniforms.lcWet.value, 1);
  ctrl.setAvatarWetness(null);
  // creases: a straight leg has none at the knee, a seated knee a deep one at the back
  const knee = look.joints.findIndex((j) => j.name === 'kneeL');
  ctrl.avatar.snapPose(new THREE.Vector3(), 0);
  ctrl.avatar.group.updateMatrixWorld(true);
  look.updateCreases();
  assert.ok(look.uniforms.lcJointBend.value[knee].w < 0.05, 'A straight knee does not crease');
  ctrl.avatar.updateSeatedRelax(1 / 60, { style: 'chair', blend: 1, seatTop: 0.47 });
  look.updateCreases();
  const kb = look.uniforms.lcJointBend.value[knee];
  assert.ok(kb.w > 0.6, `A seated knee creases (${kb.w.toFixed(2)})`);
  assert.ok(kb.z > 0.8, `...on the back of the knee (inside of the bend ${kb.x.toFixed(2)}, ${kb.z.toFixed(2)})`);
  const hip = look.joints.findIndex((j) => j.name === 'hipL');
  assert.ok(look.uniforms.lcJointBend.value[hip].z < -0.8, 'A seated hip creases across the front of the lap');
  ctrl.dispose();
});

test('Third-person camera sits over the right shoulder 3.2 m back, widens 56 -> 60 deg with speed; C cycles shoulder, first person and the foot-plant view', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.toggleAvatar();
  const yawEast = -Math.PI / 2;
  const cmd = { speed: 0, yaw: yawEast, run: false };
  const w = commandedAvatarWalker(viewer, cmd);
  w.position.set(-8, 0, 18.6);
  w.yaw = yawEast;
  ctrl._resetAvatarMotionState();
  ctrl.avatar.snapPose(w.position, yawEast);
  ctrl.setRealismTelemetry(true);
  for (let i = 0; i < 90; i++) ctrl.updateWalkFrame(1 / 60);
  const cam = viewer.camera;
  const fwd = new THREE.Vector3(-Math.sin(yawEast), 0, -Math.cos(yawEast));
  const right = new THREE.Vector3(Math.cos(yawEast), 0, -Math.sin(yawEast));
  const rel = cam.position.clone().sub(w.position);
  const shoulderY = w.position.y + 1.5;
  const back = -rel.dot(fwd), side = rel.dot(right), up = cam.position.y - shoulderY;
  const pitch = ctrl.camPitch;
  assert.ok(Math.abs(side - 0.42) < 0.03, `Camera 0.42 m right of the body's line (${side.toFixed(3)})`);
  assert.ok(Math.abs(Math.hypot(back, up) - 3.2) < 0.05, `Camera 3.2 m back from the shoulder (${Math.hypot(back, up).toFixed(3)})`);
  assert.ok(Math.abs(Math.atan2(up, back) - pitch) < 0.02, 'Pitched by camPitch');
  const look = cam.getWorldDirection(new THREE.Vector3());
  assert.ok(Math.abs(look.dot(right)) < 0.02, 'It looks parallel to the walk (the body sits left of centre)');
  assert.ok(Math.abs(cam.fov - 56) < 0.2, `56 deg standing (${cam.fov.toFixed(2)})`);
  cmd.speed = 4.35; cmd.run = true;
  viewer.readInput = () => ({ forward: 1, strafe: 0, run: true });
  for (let i = 0; i < 150; i++) ctrl.updateWalkFrame(1 / 60);
  assert.ok(Math.abs(cam.fov - 60) < 0.3, `60 deg at a sprint (${cam.fov.toFixed(2)})`);
  cmd.speed = 0; cmd.run = false;
  viewer.readInput = () => ({ forward: 0, strafe: 0, run: false });
  for (let i = 0; i < 90; i++) ctrl.updateWalkFrame(1 / 60);
  assert.equal(ctrl.cycleAvatarCamera(), 'fp');
  assert.equal(ctrl.avatarFirstPerson, true);
  assert.equal(ctrl.cycleAvatarCamera(), 'foot');
  assert.equal(ctrl.avatarFirstPerson, false);
  for (let i = 0; i < 120; i++) ctrl.updateWalkFrame(1 / 60);
  const rf = cam.position.clone().sub(w.position);
  assert.ok(Math.abs(rf.y - 0.55) < 0.03 && Math.abs(rf.dot(right) - 2.2) < 0.05, `Foot-plant view 0.55 m up, 2.2 m to the side (${rf.y.toFixed(2)}, ${rf.dot(right).toFixed(2)})`);
  assert.equal(ctrl.cycleAvatarCamera(), 'ots');
  const t = ctrl.getRealismTelemetry();
  assert.equal(t.camClipFrames, 0);
  assert.ok(t.camera.fovMin >= 49.9 && t.camera.fovMax <= 60.01, `FOV range ${t.camera.fovMin}-${t.camera.fovMax}`);
  ctrl.dispose();
});

test('EXR grade skies keep one resident PMREM, re-rendered in place for the grade asked for', () => {
  const calls = [];
  const rt = { texture: new THREE.Texture(), dispose() {} };
  const pmrem = { fromEquirectangular(tex, target = null) { calls.push([tex, target]); return target || rt; } };
  // No renderer.render: the pack takes three's direct equirect path (the cube conversion needs WebGL).
  const pack = new LakeCityAssetPack({ renderer: {}, env: { pmrem }, dirty: false }, { assetsBase: 'http://127.0.0.1:9/assets' });
  const src = {};
  for (const key of ['day', 'golden', 'overcast']) {
    src[key] = new THREE.DataTexture(new Uint16Array(8), 2, 1, THREE.RGBAFormat, THREE.HalfFloatType);
    pack._skySources.set(key, src[key]);
  }
  let disposed = 0;
  for (const t of Object.values(src)) t.addEventListener('dispose', () => { disposed++; });
  assert.equal(pack.skyPMREM('day'), rt);
  assert.equal(pack.skyPMREM('day'), rt);
  assert.equal(calls.length, 1, 'Asking again for the resident grade renders nothing');
  assert.deepEqual(calls[0], [src.day, null], 'The first sky allocates its render target');
  assert.equal(pack.skyPMREM('golden'), rt);
  assert.deepEqual(calls[1], [src.golden, rt], 'Another grade re-renders into the same render target');
  assert.equal(pack.skyPMREM('nope'), null);
  assert.equal(disposed, 2, 'Each conversion releases the equirect GPU copy');
  assert.ok(src.day.image.data instanceof Uint16Array, 'The decoded EXR stays on the CPU for the next conversion');
  assert.equal(pack._ownedRTs.filter((x) => x === rt).length, 1);
  pack.dispose();
  assert.equal(pack.skyPMREM('day'), null, 'A disposed pack renders nothing');
});

test('PMREM scratch release frees the ping-pong target after each generation and restores the generator', () => {
  let freed = 0;
  const fromScene = function () { return 'scene-rt'; };
  const pmrem = { _pingPongRenderTarget: { dispose() { freed++; } }, fromScene, fromCubemap() { return 'cube-rt'; } };
  const restore = releasePMREMScratchAfterUse(pmrem);
  assert.equal(freed, 1, 'An already allocated scratch target is released at once');
  assert.equal(pmrem.fromScene(), 'scene-rt');
  assert.equal(pmrem.fromCubemap(), 'cube-rt');
  assert.equal(freed, 3);
  assert.deepEqual(releasePMREMScratchAfterUse(pmrem)(), undefined, 'Wrapping twice is a no-op');
  assert.equal(pmrem.fromScene(), 'scene-rt');
  assert.equal(freed, 4, 'The second wrap did not stack another release');
  restore();
  assert.equal(pmrem.fromScene, fromScene, 'dispose restores the generator');
  assert.equal(pmrem.__vlcScratchRelease, undefined);
  assert.equal(releasePMREMScratchAfterUse(null)(), undefined);
});

test('stripUnusedUVs drops uv only where no material could sample it', () => {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  const skip = new THREE.Group();
  scene.add(root, skip);
  root.add(skip);
  const box = () => new THREE.BoxGeometry(1, 1, 1);
  const plain = new THREE.Mesh(box(), new THREE.MeshStandardMaterial());
  const mapped = new THREE.Mesh(box(), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
  const customMat = new THREE.MeshStandardMaterial();
  customMat.onBeforeCompile = () => {};
  const custom = new THREE.Mesh(box(), customMat);
  const shared = box();
  const inside = new THREE.Mesh(shared, new THREE.MeshStandardMaterial());
  const outside = new THREE.Mesh(shared, new THREE.MeshStandardMaterial());
  const skipped = new THREE.Mesh(box(), new THREE.MeshStandardMaterial());
  const flagged = new THREE.Mesh(box(), new THREE.MeshStandardMaterial());
  flagged.userData.keepUV = true;
  const depthMapped = new THREE.Mesh(box(), new THREE.MeshStandardMaterial());
  depthMapped.customDepthMaterial = new THREE.MeshDepthMaterial({ alphaMap: new THREE.Texture() });
  root.add(plain, mapped, custom, inside, flagged, depthMapped);
  scene.add(outside);
  skip.add(skipped);
  const stats = stripUnusedUVs(scene, [root], { skipRoots: [skip] });
  assert.equal(plain.geometry.attributes.uv, undefined, 'A map-less built-in material needs no uv');
  for (const [name, m] of Object.entries({ mapped, custom, inside, skipped, flagged, depthMapped })) {
    assert.ok(m.geometry.attributes.uv, `${name} must keep its uv`);
  }
  assert.equal(stats.geometries, 1);
  assert.equal(stats.savedBytes, 24 * 2 * 4);
});

test('Chai corner (Spot 3): a turned kit stands on the counter, the tapri kettle and cup are their own meshes, curl-noise steam is one draw lit by scattering and shaded under the awning', () => {
  // 1. The kit on its own: outward-facing surfaces, all of it on the counter top, nested cups clear of each other.
  const B = { wood: makeBucket(), wares: makeBucket(), brass: makeBucket(), glow: makeBucket(), liquid: makeBucket(), ember: makeBucket() };
  const hd = 1.0, hw = 1.7, oz = 0.2;
  const kit = addChaiKit(B, new Frame2D(30, -5.4, oz, 0), { top: 0.94, cy: -hd + 0.40, rnd: mulberry32(7) });
  let tris = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), fn = new THREE.Vector3();
  for (const [name, bk] of Object.entries(B)) {
    const nt = bk.pos.length / 9;
    tris += nt;
    let flipped = 0;
    for (let t = 0; t < nt; t++) {
      a.fromArray(bk.pos, t * 9); b.fromArray(bk.pos, t * 9 + 3); c.fromArray(bk.pos, t * 9 + 6);
      fn.subVectors(b, a).cross(c.clone().sub(a));
      if (fn.lengthSq() < 1e-14) continue;
      n.fromArray(bk.nor, t * 9).add(c.fromArray(bk.nor, t * 9 + 3)).add(c.fromArray(bk.nor, t * 9 + 6));
      if (fn.dot(n) < 0) flipped++;
    }
    assert.equal(flipped, 0, `${name}: every face winds the way its shading normals point`);
  }
  assert.ok(tris > 3000 && tris < 9000, `kit stays light: ${tris} triangles`);
  for (const name of ['wares', 'liquid', 'ember']) {
    const P = B[name].pos;
    for (let i = 0; i < P.length; i += 3) {
      const u = P[i] - 30, v = -P[i + 2] + 5.4, z = P[i + 1];
      assert.ok(Math.abs(u) <= hw + 0.04 && v >= -hd - 0.04 && v <= -hd + 0.84 && z >= oz + 0.94 - 1e-6, `${name} vertex on the counter (u ${u.toFixed(2)} v ${v.toFixed(2)} z ${z.toFixed(2)})`);
    }
  }
  const prof = kulhadProfile(0).clay;
  const rAt = (pts, z) => { for (let i = 0; i + 1 < pts.length; i++) { const [r0, z0] = pts[i], [r1, z1] = pts[i + 1]; if ((z - z0) * (z - z1) <= 0 && z0 !== z1) return r0 + ((r1 - r0) * (z - z0)) / (z1 - z0); } return null; };
  const outer = prof.slice(1, 8), inner = prof.slice(10, 14);
  for (let z = KULHAD_NEST + 0.004; z <= 0.077; z += 0.002) {
    const up = rAt(outer, z - KULHAD_NEST), down = rAt(inner, z);
    if (up !== null && down !== null) assert.ok(up <= down + 0.0003, `nested cup clears the one below at z ${z.toFixed(3)}: ${up.toFixed(4)} vs ${down.toFixed(4)}`);
  }
  const full = kulhadProfile(0.8);
  const zl = full.liquid[0][1];
  assert.ok(zl > 0.012 && zl < KULHAD_H - 0.01, 'poured chai sits inside the cup, below the lip');
  const patila = kit.steam.find((src) => src.kind === 'patila');
  assert.ok(patila && patila.pos[2] > oz + 0.94 + 0.2, 'the patila steams from its chai, above the chulha');

  // 2. The steam patch applies to MeshBasicMaterial's own shader: puffs are placed and lit in the vertex shader.
  const shared = createSharedLookdevUniforms();
  const st = buildSteam([
    { pos: new THREE.Vector3(1, 2, 3), count: 5, radius: 0.08, rise: 0.9 },
    { pos: new THREE.Vector3(4, 2, 3), count: 3, radius: 0.02, rise: 0.4, strength: 0 },
  ], shared);
  assert.equal(st.count, 8);
  assert.equal(st.mesh.geometry.index.count, 8 * 6, 'two triangles a puff, one draw');
  const ids = new Set(); const sa = st.mesh.geometry.attributes.aSteam;
  for (let i = 0; i < sa.count; i++) ids.add(sa.getW(i));
  assert.deepEqual([...ids].sort(), [0, 1]);
  const shader = { uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.basic.uniforms), vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
  st.mesh.material.onBeforeCompile(shader, null);
  assert.match(shader.vertexShader, /vec3 steamCurl\(vec3 p\)/);
  assert.match(shader.vertexShader, /transformed = sWorld;/);
  assert.doesNotMatch(shader.vertexShader, /#include <project_vertex>/, 'the puff is projected by the patch itself');
  assert.match(shader.fragmentShader, /diffuseColor\.a \*= sPuff/);
  assert.equal(shader.uniforms.uTime, shared.uTime, 'puffs run on the shared clock');
  assert.equal(shader.uniforms.uWindDir, shared.uWindDir, 'and lean with the shared wind');
  st.setEmitter(1, 5, 6, 7, 0.4); st.setVelocity(1, 0.5, 0, 0); st.setSunVis(1, 0.25);
  assert.deepEqual(st.uniforms.uSteamEmit.value[1].toArray(), [5, 6, 7, 0.4]);
  assert.equal(st.uniforms.uSteamVel.value[1].x, 0.5);
  assert.equal(st.uniforms.uSteamMotion.value[1].z, 0.25);
  st.dispose();

  // 3. In the city: both chai stalls carry the kit; the tapri's kettle and the ritual cup are their own meshes.
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  const m = ctrl.market;
  assert.ok(m.chai?.kettle?.mesh?.isMesh && m.chai.kulhad?.group, 'tapri kettle and ritual kulhad exist');
  assert.equal(m.chai.kulhad.group.visible, false, 'the ritual cup waits off stage');
  const kp = m.chai.kettle.mesh.position;
  const counterTop = ctrl.sampler.landHeight(30, -5.4) + 0.025 + 0.94;
  assert.ok(Math.hypot(kp.x - 30, -kp.z + 5.4) < 1.2 && Math.abs(kp.y - counterTop) < 0.08, `kettle rests on the tapri counter (${kp.toArray().map((x) => x.toFixed(2))} vs top ${counterTop.toFixed(2)})`);
  const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  let draws = 0;
  m.group.traverse((o) => { if (o.isMesh && shown(o)) draws++; });
  assert.ok(draws <= 12, `market draws within the P4 budget: ${draws}`);
  const live = m.steam.uniforms.uSteamEmit.value.filter((e) => e.y > -900);
  assert.equal(live.length, 6, 'patila + waiting cup at each chai stall, plus the pour and carried-cup slots');
  assert.equal(m.steam.strength(m.chai.steamSlots.pour), 0, 'the ritual slots start silent');
  assert.equal(m.steam.strength(m.chai.steamSlots.cup), 0);
  // 4. Sun overhead: the awning shades the plume. A low sun from the side reaches under it.
  ctrl.sharedUniforms.uSunDir.value.set(0, 1, 0);
  m.update(0, { clockHour: 12 });
  assert.equal(m.steam.uniforms.uSteamMotion.value[0].z, 0, 'plume shaded by the awning at noon');
  ctrl.sharedUniforms.uSunDir.value.set(-1, 0.12, 0).normalize();
  m.update(0, { clockHour: 17.6 });
  assert.equal(m.steam.uniforms.uSteamMotion.value[0].z, 1, 'low western sun lights the plume under the awning');
  // cool evening air thickens the steam; the bulb over the patila scatters into it at dusk
  m.updateLighting('dusk', 0);
  m.update(0, { clockHour: 18.9 });
  assert.equal(m.steam.uniforms.uSteamOpacity.value, 1);
  assert.ok(m.steam.uniforms.uSteamLamp.value[0].w > 0.5, 'bulb lights the steam at dusk');
  m.update(0, { clockHour: 13 });
  assert.ok(m.steam.uniforms.uSteamOpacity.value < 0.8, 'thinner in warm midday air');
  m.chai.kulhad.setFill(0.8);
  assert.ok(m.chai.kulhad.liquid.visible && m.chai.kulhad.liquid.position.y > 0.012 && m.chai.kulhad.liquid.position.y < KULHAD_H);
  ctrl.dispose();
});

test('Chai ritual (Spot 3): [E] at the tapri pours a kulhad, the hand takes it, carries it to a lakeside café chair, sips facing the lake, sets it on the table and stands; nothing pops and every sound is placed', (tc) => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.toggleAvatar();
  ctrl.promptEl = { hidden: true, textContent: '' };
  const chai = ctrl.chai;
  assert.ok(chai.ok, 'the tapri has its kettle, cup and stream');
  const groundY = chai.customer.y;
  const w = inputAvatarWalker(viewer, () => groundY);
  let input = { forward: 0, strafe: 0, run: false };
  viewer.readInput = () => input;
  // the market's sounds: placed at the tapri's patila and chime and over the square
  const at = ctrl.market.audioAnchors;
  const tel0 = ctrl.audio.getTelemetry();
  for (const id of ['chai_simmer', 'chai_steam_hiss', 'wind_chimes', 'bazaar_bed']) assert.ok(tel0.hrtfEmitters.includes(id), `${id} is an HRTF emitter`);
  assert.ok(at.simmer.distanceTo(new THREE.Vector3(29.38, at.simmer.y, 5.4)) < 0.6 && at.chimes.y > groundY + 1.9, 'the simmer is at the patila, the chime hangs under the awning');
  // start a few steps off to the side of the counter, facing away from it
  w.position.set(chai.customer.x + 1.6, groundY, chai.customer.z + 1.1);
  w.yaw = 0.4;
  ctrl._resetAvatarMotionState();
  ctrl.avatar.snapPose(w.position, w.yaw);
  let t = 0, frames = 0;
  const av = ctrl.avatar;
  const phases = [];
  const prevRoot = av.group.position.clone();
  let maxRoot = 0, maxHand = 0, prevHand = null, popAt = "", maxCupOff = 0, minLip = Infinity, pourSteam = 0, streamFrames = 0;
  // the chai-wallah (the tapri's vendor, life.js) makes it: his hands must be on the kettle and the cup as they move
  const wallah = chai._vendorRes();
  assert.ok(wallah && Math.hypot(wallah.fixedX - chai.chai.kit.vendorPos[0], wallah.fixedY - chai.chai.kit.vendorPos[1]) < 1e-6, 'the chai-wallah stands at the counter');
  const vendorErr = { kettle: 0, cup: 0, kettleFrames: 0, cupFrames: 0, step: 0 };
  let prevVendorHands = null;
  const step = () => {
    ctrl.updateWalkFrame(1 / 60);
    t += 1 / 60;
    frames++;
    viewer.time = t;
    chai.update(1 / 60, t);
    ctrl.life.update(1 / 60, t, { clockHour: 17.6, residentsVisible: true, playerPos: w.position });
    if (wallah.hands) {
      const [hl, hr] = wallah.hands.map((h) => new THREE.Vector3(...h));
      if (['lift', 'pour', 'return'].includes(chai.phase)) {
        vendorErr.kettle = Math.max(vendorErr.kettle, hr.distanceTo(chai.kettle.localToWorld(new THREE.Vector3(0, 0.232, 0))));
        vendorErr.kettleFrames++;
      }
      const H = chai.constructor.HANDS;
      if (chai.phase === 'order' && chai.t > H.cupReach && chai.t < H.cupReach + H.cupCarry) {
        // at the cup's side towards him: 5.5 cm off its axis, 4.5 cm up
        vendorErr.cup = Math.max(vendorErr.cup, Math.abs(hl.distanceTo(chai.cup.group.localToWorld(new THREE.Vector3(0, 0.045, 0))) - 0.055));
        vendorErr.cupFrames++;
      }
      if (prevVendorHands) vendorErr.step = Math.max(vendorErr.step, hl.distanceTo(prevVendorHands[0]), hr.distanceTo(prevVendorHands[1]));
      prevVendorHands = [hl, hr];
    }
    const ph = chai.phase || (ctrl._seatSeq ? `seat-${ctrl._seatSeq.phase}` : ctrl.seated ? 'seated-only' : 'walk');
    if (phases[phases.length - 1] !== ph) phases.push(ph);
    maxRoot = Math.max(maxRoot, av.group.position.distanceTo(prevRoot));
    prevRoot.copy(av.group.position);
    const hand = av.armR.socket.getWorldPosition(new THREE.Vector3());
    // the hand's own movement, apart from the body carrying it (a walking arm swings ~3 cm a frame)
    const handRel = hand.clone().sub(av.group.position);
    if (prevHand && handRel.distanceTo(prevHand) > maxHand) { maxHand = handRel.distanceTo(prevHand); popAt = `${ph} f${frames} t${chai.t.toFixed(2)}`; }
    prevHand = handRel;
    if (chai.holding) {
      // the cup stays in the hand: its axis a cup's radius off the palm socket
      const cupMid = chai.cup.group.localToWorld(new THREE.Vector3(0, 0.045, 0));
      maxCupOff = Math.max(maxCupOff, cupMid.distanceTo(hand));
      if (chai._sipAmount() > 0.99) {
        // the cup's rim nearest the face against the lips (the head joint's frame: 2.7 cm down, 8.9 cm forward)
        const rim = chai.cup.group.localToWorld(new THREE.Vector3(0, 0.0875, 0.0375));
        minLip = Math.min(minLip, rim.distanceTo(av.head.localToWorld(new THREE.Vector3(0, -0.027, -0.089))));
      }
    }
    if (chai.stream.visible) streamFrames++;
    pourSteam = Math.max(pourSteam, chai.chai.steam.strength(chai.chai.steamSlots.pour));
  };
  for (let i = 0; i < 20; i++) step();
  ctrl._updateWalkContextPrompt(w);
  assert.equal(ctrl.promptEl.textContent, 'Chai at the tapri [E]', 'the tapri offers chai near its counter');
  assert.equal(chai.start(), true);
  let fillAfterPour = 0;
  while (chai.phase !== 'seated' && frames < 2400) {
    step();
    if (chai.phase === 'return' && !fillAfterPour) fillAfterPour = chai.cupFill;
  }
  assert.equal(chai.phase, 'seated', `sat down with the chai within 40 s (phases ${phases.join(' > ')})`);
  for (const ph of ['approach', 'turn', 'order', 'lift', 'pour', 'return', 'serve', 'take', 'raise', 'carry']) assert.ok(phases.includes(ph), `the ritual goes through ${ph} (${phases.join(' > ')})`);
  assert.ok(Math.abs(fillAfterPour - 0.86) < 0.02, `the pour fills the kulhad (${fillAfterPour.toFixed(3)})`);
  assert.ok(vendorErr.kettleFrames > 200 && vendorErr.kettle < 0.02, `the chai-wallah's hand is on the kettle's handle while it moves (${(vendorErr.kettle * 100).toFixed(1)} cm at worst over ${vendorErr.kettleFrames} frames)`);
  assert.ok(vendorErr.cupFrames > 30 && vendorErr.cup < 0.02, `and on the cup as he carries it (${(vendorErr.cup * 100).toFixed(1)} cm at worst)`);
  assert.ok(vendorErr.step < 0.06, `his hands never jump (${(vendorErr.step * 100).toFixed(1)} cm/frame at most)`);
  tc.diagnostic(`spot3 chai-wallah: hand on kettle ${(vendorErr.kettle * 100).toFixed(2)} cm, on cup ${(vendorErr.cup * 100).toFixed(2)} cm, largest hand step ${(vendorErr.step * 100).toFixed(2)} cm/frame`);
  assert.ok(streamFrames > 100, `the stream runs through the pour (${streamFrames} frames)`);
  assert.ok(pourSteam > 0.5, 'steam rises off the pour');
  const seat = ctrl.seated.seat;
  assert.ok(seat.sequence && seat.id.startsWith('seat-market-cafe-'), `carried to a lakeside café chair (${seat.id})`);
  assert.ok(Math.cos(seat.yaw) < -0.99, 'the chair faces the lake (south)');
  assert.ok(chai._tableFor(seat), 'its table is at the right hand');
  // a café guest sits on the far lakeside table's west chair (its second): neither the ritual nor the sit prompt offers it
  const guestChair = ctrl.seats.seats.find((s) => s.id === 'seat-market-cafe-3-1');
  assert.ok(guestChair && ctrl.residentOnSeat(guestChair), 'a café guest (life.js) sits on seat-market-cafe-3-1');
  assert.ok(!ctrl.residentOnSeat(seat), 'the ritual chair is free');
  assert.ok(!chai.chairsFrom(guestChair.position).includes(guestChair), 'the ritual never carries the chai to an occupied chair');
  const nextTo = guestChair.position.clone().add(new THREE.Vector3(0, 0, 0.62));
  const offered = ctrl._nearestFreeSeat(nextTo, 2.75);
  assert.ok(offered && offered !== guestChair && !ctrl.residentOnSeat(offered), `standing by the guest offers a free chair (${offered?.id})`);
  // sip a few times
  const sips0 = ctrl.audio.lastTriggers.filter((e) => e.kind === 'chai_sip').length;
  for (let i = 0; i < 60 * 14; i++) step();
  const sips = ctrl.audio.lastTriggers.filter((e) => e.kind === 'chai_sip').length - sips0;
  assert.ok(sips >= 1 && chai.cupFill < 0.8, `sips by the lake (${sips} sips, fill ${chai.cupFill.toFixed(2)})`);
  assert.ok(minLip < 0.02, `the cup's rim comes up to the lips (${(minLip * 100).toFixed(1)} cm away)`);
  assert.ok(chai.chai.steam.strength(chai.chai.steamSlots.cup) > 0.2, 'the cup in hand steams');
  // [E]: the cup goes down on the table, the hand lets go, and up
  assert.equal(chai.holdingSeated, true);
  assert.equal(chai.putDownThenStand(), true);
  while (chai.puttingDown && frames < 4800) step();
  assert.equal(ctrl._seatSeq?.phase, 'rise', 'stands up once the cup is down');
  while (ctrl._seatSeq && frames < 4800) step();
  for (let i = 0; i < 40; i++) step();
  const T = seat.table, cup = chai.cup.group.position;
  assert.ok(chai.cupOnTable && !chai.holding && chai.cup.group.visible, 'the kulhad stays on the table');
  assert.ok(Math.abs(cup.y - T.y) < 0.002 && Math.hypot(cup.x - T.x, cup.z - T.z) < 0.45, `standing on the table top (${(cup.y - T.y).toFixed(4)} m, ${Math.hypot(cup.x - T.x, cup.z - T.z).toFixed(2)} m from its middle)`);
  assert.ok(maxRoot <= 0.04, `the body never jumps (largest root step ${maxRoot.toFixed(3)} m/frame)`);
  assert.ok(chai.rootStepMax <= 0.1, `ritual root watch ${chai.rootStepMax}`);
  assert.ok(maxHand < 0.06, `the hand never pops (largest step ${maxHand.toFixed(3)} m/frame at ${popAt})`);
  assert.ok(maxCupOff < 0.07, `the cup stays in the hand (${maxCupOff.toFixed(3)} m off the palm)`);
  // every ritual sound placed at the counter or the table
  const kinds = ctrl.audio.lastTriggers.filter((e) => e.kind.startsWith('chai_'));
  for (const k of ['chai_clink_clay', 'chai_sizzle', 'chai_pour', 'chai_clink_metal', 'chai_sip']) assert.ok(kinds.some((e) => e.kind === k), `${k} sounded`);
  for (const e of kinds) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.z), `${e.kind} has a position`);
  const tableClinks = kinds.filter((e) => e.kind === 'chai_clink_clay' && Math.hypot(e.x - T.x, e.z - T.z) < 0.6);
  assert.ok(tableClinks.length === 1, 'one clink as the cup meets the table');

  // a second round, walked away from mid-pour: everything goes back where it lives
  w.position.copy(chai.customer).add(new THREE.Vector3(0.2, 0, 0.3));
  w.yaw = chai.faceYaw;
  assert.equal(chai.start(), true);
  while (chai.phase !== 'pour' && frames < 7000) step();
  assert.equal(chai.phase, 'pour');
  input = { forward: 1, strafe: 0, run: false };
  for (let i = 0; i < 45; i++) step();
  assert.equal(chai.phase, null, 'holding a move key walks away from the counter');
  assert.ok(!chai.stream.visible && !chai.cup.group.visible, 'the stream stops and the cup is gone');
  assert.ok(chai.kettle.position.distanceTo(chai.kettleRest) < 1e-6, 'the kettle is back on the counter');
  ctrl.dispose();
});

test('NPC awareness (Spot 3): residents glance at Nathan inside 4 m and lose interest when he stands still, a walker steps at least 0.4 m aside without popping, and at most 5 residents are in view at the Chai Corner', (tc) => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  const life = ctrl.life;
  const dt = 1 / 60;
  let t = 0;
  let player = null;
  const tick = (secs, each = null) => {
    for (let i = 0; i < Math.round(secs * 60); i++) {
      t += dt;
      if (each) each(i);
      life.update(dt, t, { clockHour: 17.6, residentsVisible: true, playerPos: player ? new THREE.Vector3(player.x, 0, -player.y) : null });
    }
  };
  const walkTo = (to, secs, also = null) => {
    const from = { ...player };
    tick(secs, (i) => {
      const k = Math.min(1, (i + 1) / (secs * 60));
      player = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
      also?.(i);
    });
  };

  // 1. the chai-wallah turns to Nathan as he walks up to the counter's side, then loses interest once he stands still
  const vendor = life.residents.filter((r) => r.role === 'vendor')
    .sort((a, b) => Math.hypot(a.fixedX - 30, a.fixedY + 5.4) - Math.hypot(b.fixedX - 30, b.fixedY + 5.4))[0];
  assert.ok(Math.hypot(vendor.fixedX - 30, vendor.fixedY + 5.4) < 1.2, 'a vendor stands at the chai tapri');
  player = { x: 35.5, y: -9.5 };
  tick(1);
  assert.ok(vendor.aw.lookW < 0.05, `no look from ${Math.hypot(player.x - vendor.px, player.y - vendor.py).toFixed(1)} m`);
  let prevHead = vendor.headYaw, maxHeadStep = 0;
  const watchHead = () => { maxHeadStep = Math.max(maxHeadStep, Math.abs(vendor.headYaw - prevHead)); prevHead = vendor.headYaw; };
  walkTo({ x: 31.4, y: -7.0 }, 3.2, watchHead);
  tick(1.0, watchHead);
  const d1 = Math.hypot(player.x - vendor.px, player.y - vendor.py);
  assert.ok(d1 < 4, `Nathan is within 4 m of the chai-wallah (${d1.toFixed(2)} m)`);
  assert.ok(vendor.aw.turnMax >= 10 * Math.PI / 180, `the chai-wallah's head turns towards him (${(vendor.aw.turnMax * 180 / Math.PI).toFixed(1)}°)`);
  assert.ok(vendor.aw.lookW > 0.6, 'and keeps looking while he arrives');
  assert.ok(maxHeadStep < 0.05, `the head turns smoothly (largest step ${maxHeadStep.toFixed(3)} rad/frame)`);
  tick(10);
  assert.ok(vendor.aw.lookW < 0.4, `a glance, not a stare: interest fades while he stands still (look ${vendor.aw.lookW.toFixed(2)})`);
  walkTo({ x: 30.9, y: -6.9 }, 0.8);
  tick(1.2);
  assert.ok(vendor.aw.lookW > 0.5, `moving again catches the eye again (look ${vendor.aw.lookW.toFixed(2)})`);
  walkTo({ x: 30.9, y: -12.5 }, 4);
  tick(3);
  assert.ok(vendor.aw.lookW < 0.05, 'out of range, the vendor goes back to work');

  // 2. the café guest glances at Nathan walking past in front of the lakeside tables
  const guest = life.residents.find((r) => r.role === 'seated' && Math.hypot(r.fixedX - 35.4, r.fixedY + 13.96) < 0.1);
  assert.ok(guest, 'the lakeside café guest sits at (35.4, -13.96)');
  guest.aw.turnMax = 0;
  player = { x: 32.4, y: -16.4 };
  tick(0.5);
  walkTo({ x: 38.6, y: -16.4 }, 5.5);
  assert.ok(guest.aw.turnMax >= 10 * Math.PI / 180, `the guest's head follows him (${(guest.aw.turnMax * 180 / Math.PI).toFixed(1)}°)`);

  // 3. a promenade walker with Nathan standing on its line steps aside
  const walker = life.residents.find((r) => r.role === 'walk' && !r.zBridge && r.route.segs.some((s) => s.len >= 9 && Math.abs(s.a[1] + 18.5) < 1.5 && Math.abs(s.b[1] + 18.5) < 1.5));
  assert.ok(walker, 'a walker strolls the Grand Promenade by the market');
  const seg = walker.route.segs.find((s) => s.len >= 9 && Math.abs(s.a[1] + 18.5) < 1.5 && Math.abs(s.b[1] + 18.5) < 1.5);
  const tx = (seg.b[0] - seg.a[0]) / seg.len, ty = (seg.b[1] - seg.a[1]) / seg.len;
  walker.d = seg.start + 0.4;
  walker.curSpeed = walker.spd;
  walker.curYaw = Math.atan2(-tx, ty);
  // keep clear of its lake-gazing pauses (sin(t * 0.14 + phase) > 0.8) for the next 20 s
  t = (Math.PI + 0.3 - walker.pausePhase) / 0.14 + 2 * Math.PI / 0.14 * 4;
  const at = (d) => ({ x: seg.a[0] + tx * (d - seg.start), y: seg.a[1] + ty * (d - seg.start) });
  const p0 = at(seg.start + 4.4);
  player = { x: p0.x + ty * 0.1, y: p0.y - tx * 0.1 };            // 10 cm to the walker's right of its line
  walker.aw.yieldMax = 0;
  let prev = null, maxStep = 0, minGap = Infinity, wet = 0, passed = false;
  tick(14, (i) => {
    if (i === 0) return;                                          // still where part 2 left it (it was moved above)
    const cur = { x: walker.px, y: walker.py };
    if (prev) maxStep = Math.max(maxStep, Math.hypot(cur.x - prev.x, cur.y - prev.y));
    prev = cur;
    minGap = Math.min(minGap, Math.hypot(cur.x - player.x, cur.y - player.y));
    if (ctrl.sampler.isWater(cur.x, cur.y, 0)) wet++;
    if ((cur.x - player.x) * tx + (cur.y - player.y) * ty > 1.5) passed = true;
  });
  assert.ok(passed, 'the walker gets past him');
  assert.ok(walker.aw.yieldMax >= 0.4, `it steps aside at least 0.4 m (${walker.aw.yieldMax.toFixed(2)} m)`);
  assert.ok(minGap >= 0.5, `and passes with room (${minGap.toFixed(2)} m at the closest)`);
  assert.ok(maxStep < 0.035, `without a pop (largest move ${maxStep.toFixed(3)} m/frame)`);
  assert.equal(wet, 0, 'and never onto the water');
  const stats = life.awareness();
  player = { x: player.x, y: player.y + 40 };                     // he walks off (the route loops back past his spot)
  tick(4);
  assert.ok(Math.abs(walker.aw.off) < 0.05, `then drifts back to its line (${walker.aw.off.toFixed(2)} m off)`);
  assert.ok(stats.yieldMaxM >= 0.4 && stats.headTurnMaxDeg >= 10, `the summary reports both (${JSON.stringify(stats)})`);

  // 4. the Spot 3 cameras see at most 5 residents
  const cam = new THREE.PerspectiveCamera(60, 1280 / 800, 0.1, 2000);
  const view = (eye, eyeH, tgt, tgtH) => {
    const H = (x, y) => ctrl.sampler.landHeight(x, y);
    cam.position.set(eye[0], H(eye[0], eye[1]) + eyeH, -eye[1]);
    cam.lookAt(tgt[0], H(tgt[0], tgt[1]) + tgtH, -tgt[1]);
    cam.updateMatrixWorld();
    return ctrl.visibleResidents(cam);
  };
  player = { x: 30.2, y: -6.76 };
  tick(0.5);
  const seen = {
    customer: view([30.0, -8.0], 1.6, [30.0, -5.4], 1.05),
    side45: view([33.2, -7.4], 1.6, [30.0, -5.4], 1.05),
    lakeView: view([31.2, -13.96], 1.15, [31.2, -24.0], 0.8),
  };
  for (const [k, n] of Object.entries(seen)) assert.ok(n >= 0 && n <= 5, `${k} camera sees ${n} residents (at most 5)`);
  assert.ok(seen.customer >= 1, 'the customer camera sees the chai-wallah');
  tc.diagnostic(`spot3 awareness: vendor turn ${(vendor.aw.turnMax * 180 / Math.PI).toFixed(1)}°, guest turn ${(guest.aw.turnMax * 180 / Math.PI).toFixed(1)}°, `
    + `yield ${walker.aw.yieldMax.toFixed(2)} m, closest pass ${minGap.toFixed(2)} m, largest walker move ${(maxStep * 100).toFixed(1)} cm/frame, visible ${JSON.stringify(seen)}`);
  ctrl.dispose();
});

test('Natural walk & athletic run biomechanics: straight mid-stance walk, flight-phase run, zero crouch squat, and gimbal-free knee pole', () => {
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.toggleAvatar();
  const yawEast = -Math.PI / 2;
  const cmd = { speed: 0, yaw: yawEast, run: false };
  const w = commandedAvatarWalker(viewer, cmd);
  w.position.set(-8, 0, 18.6);
  w.yaw = yawEast;
  ctrl._resetAvatarMotionState();
  ctrl.avatar.snapPose(w.position, yawEast);
  const av = ctrl.avatar;
  const fp = ctrl.footPlanter;
  for (let i = 0; i < 30; i++) ctrl.updateWalkFrame(1 / 60);

  // 1. Steady brisk walking on flat ground: upright mid-stance leg (no bent-knee crouch) & minimal pelvisDrop
  cmd.speed = 1.72;
  for (let i = 0; i < 90; i++) ctrl.updateWalkFrame(1 / 60);
  let walkMaxDrop = 0, walkMinMidStanceKnee = Infinity, walkMaxHipsY = 0;
  for (let i = 0; i < 120; i++) {
    ctrl.updateWalkFrame(1 / 60);
    walkMaxDrop = Math.max(walkMaxDrop, fp.pelvisDrop);
    walkMaxHipsY = Math.max(walkMaxHipsY, av.hips.position.y);
    if (fp.feet[0].mode === 'plant' && Math.abs(Math.sin(av.walkPhase)) < 0.25) {
      walkMinMidStanceKnee = Math.min(walkMinMidStanceKnee, Math.abs(av.legL.knee.rotation.x));
    }
  }
  assert.ok(walkMaxDrop <= 0.025, `Flat walking must not crouch-squat via pelvisDrop (got ${(walkMaxDrop * 100).toFixed(2)} cm)`);
  assert.ok(walkMaxHipsY >= REST.hipsY - 0.015, `Walking mid-stance must vault near full rest height (got ${walkMaxHipsY.toFixed(3)} vs ${REST.hipsY.toFixed(3)})`);
  assert.ok(walkMinMidStanceKnee <= 0.32, `Walking mid-stance knee must pass nearly straight (got ${(walkMinMidStanceKnee * 180 / Math.PI).toFixed(1)} deg)`);

  // 2. Steady athletic running on flat ground: true airborne flight phase, zero gorilla squat, zero backward knee inversion!
  cmd.speed = 4.35; cmd.run = true;
  for (let i = 0; i < 90; i++) ctrl.updateWalkFrame(1 / 60);
  let runMaxDrop = 0, flightFrames = 0, maxKneeYRel = -Infinity, minRunHipsY = Infinity, maxRunHipsY = -Infinity;
  const hp = new THREE.Vector3(), kn = new THREE.Vector3();
  for (let i = 0; i < 120; i++) {
    ctrl.updateWalkFrame(1 / 60);
    runMaxDrop = Math.max(runMaxDrop, fp.pelvisDrop);
    minRunHipsY = Math.min(minRunHipsY, av.hips.position.y);
    maxRunHipsY = Math.max(maxRunHipsY, av.hips.position.y);
    if (fp.feet[0].mode === 'swing' && fp.feet[1].mode === 'swing') flightFrames++;
    for (const leg of [av.legL, av.legR]) {
      leg.hip.getWorldPosition(hp);
      leg.knee.getWorldPosition(kn);
      maxKneeYRel = Math.max(maxKneeYRel, kn.y - hp.y);
    }
  }
  assert.ok(runMaxDrop <= 0.025, `Flat running must not collapse into a pelvisDrop squat (got ${(runMaxDrop * 100).toFixed(2)} cm)`);
  assert.ok(flightFrames >= 24, `Athletic running at 4.35 m/s must exhibit a real airborne flight phase (got ${flightFrames}/120 frames)`);
  assert.ok(maxRunHipsY - minRunHipsY >= 0.035, `Running spring-mass COM bounce must exceed 3.5 cm (got ${((maxRunHipsY - minRunHipsY) * 100).toFixed(1)} cm)`);
  assert.ok(maxKneeYRel < -0.18, `Running knee must never invert behind/above the hip via gimbal flip (highest knee-hip Y = ${maxKneeYRel.toFixed(3)} m)`);
  ctrl.dispose();
});

test('Aesthetic village refactor: alpine_fir/silver_birch species, clear yellow-free footpaths, off-lane tulips, London/alpine villas & 3-tier leaf wind shader', () => {
  // 1. New additive winter-alpine & Kyoto autumn botanical species produce valid non-empty finite geometries
  for (const sp of ['alpine_fir', 'silver_birch', 'japanese_maple', 'snowy_alpine_fir']) {
    const built = buildSpecies(sp, 2026, {});
    const geos = Object.values(built?.parts || {}).filter(Boolean);
    assert.ok(geos.length >= 2, `Expected wood + foliage parts for ${sp}`);
    if (sp === 'snowy_alpine_fir') assert.ok(built.parts.flowers, 'snowy_alpine_fir must include sculpted snow pillows');
    for (let i = 0; i < geos.length; i++) {
      assertFiniteGeo(geos[i], `${sp}[${i}]`);
      geos[i].dispose();
    }
  }

  // 2. Footpaths have ZERO yellow strips, ZERO white border lines, and unified single-color terracotta red promenades & piazzas
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  assert.equal(ctrl.paths.group.getObjectByName('vlc-paths-hexYellow'), undefined, 'Yellow hex strips must be removed from footpaths');
  // Grand Promenade & South Promenade & Bellagio Piazza classify strictly as single-color terracotta hexpaver across their full width
  for (const [px, py, label] of [
    [-112.0, -19.8, 'west grand promenade center'],
    [-112.0, -17.6, 'west grand promenade north edge'],
    [-112.0, -21.8, 'west grand promenade south edge'],
    [20.0, -18.5, 'central grand promenade'],
    [-42.0, -23.0, 'bellagio piazza outer ring'],
    [-72.0, -40.0, 'peninsula walk'],
    [10.0, -131.0, 'south promenade'],
  ]) {
    assert.equal(ctrl.sampler.surfaceAt(px, py).id, 'hexpaver', `${label} (${px},${py}) must be unified terracotta hexpaver`);
  }
  assert.equal(ctrl.sampler.surfaceAt(-139.2, -31.0).id, 'cobble', 'Ponte dei Fiori connector remains single-color stone cobble');
  // Flush level canal crossings (zero white speed-bump hump!) on Grand Promenade
  for (const bid of ['bridge-east-canal', 'bridge-west-canal']) {
    const br = spec.bridges.find((b) => b.id === bid);
    assert.ok(br && br.style === 'canal_flush' && br.archRise === 0, `${bid} must be flush level canal_flush crossing`);
  }
  assert.equal(ctrl.sampler.surfaceAt(76.0, -19.5).id, 'hexpaver', 'East Canal flush crossing classifies as continuous terracotta hexpaver');
  assert.equal(ctrl.sampler.surfaceAt(-95.0, -19.5).id, 'hexpaver', 'West Canal flush crossing classifies as continuous terracotta hexpaver');
  // Dedicated Red / Grey footpath toggle strictly for Via del Tramonto (blue-and-white Santorini alley)
  const santGrey = ctrl.paths.group.getObjectByName('vlc-paths-santorini');
  const santRed = ctrl.paths.group.getObjectByName('vlc-paths-santorini-red');
  assert.ok(santGrey && santRed, 'Expected both grey and red meshes for Via del Tramonto toggle');
  assert.equal(santGrey.visible, true);
  assert.equal(santRed.visible, false);
  assert.equal(ctrl.sampler.surfaceAt(-18.0, 2.0).id, 'cobble');
  ctrl.setSantoriniPaverMode('red');
  assert.equal(santGrey.visible, false);
  assert.equal(santRed.visible, true);
  assert.equal(ctrl.sampler.surfaceAt(-18.0, 2.0).id, 'hexpaver');
  ctrl.setSantoriniPaverMode('grey');
  assert.equal(santGrey.visible, true);
  assert.equal(santRed.visible, false);
  assert.equal(ctrl.sampler.surfaceAt(-18.0, 2.0).id, 'cobble');
  const lug = spec.heritage.luganoPromenade;
  assert.ok(lug.monument.pos[1] > -15.0, `Lugano monument must sit north of Grand Promenade curb, got y=${lug.monument.pos[1]}`);
  for (const tb of lug.tulipBeds.slice(0, 4)) {
    assert.ok(tb.pos[1] > -17.0, `North-shore tulip bed (${tb.pos}) must sit off the Grand Promenade walking lane`);
  }

  // 3. Curated 7 neighbor bungalows (+ 1 Hero = 8 total): Alpine Timber Villa, Enterable Furnished Pebble-Cove Bungalow, Santorini Passage & Flagship BP2!
  const archSet = new Set(spec.villas.map((v) => v.archetype));
  assert.ok(archSet.has('alpine_chalet'), 'Expected architectural Swiss-modern alpine_chalet archetype in village villas');
  assert.ok(archSet.has('como_loggia'), 'Expected flagship Lakefront BP2 como_loggia archetype in village villas');
  assert.ok(archSet.has('santorini_step'), 'Expected white-and-blue coastal passage santorini_step archetype preserved');
  assert.ok(archSet.has('classic_bp2'), 'Expected flagship Villa Aurelia classic_bp2 archetype preserved');
  assert.ok(archSet.has('pebble_cove_bp2'), 'Expected enterable furnished pebble_cove_bp2 bungalow by crystal pebbles');
  // Zero villas crowding Surya Mahal's expanded Jodhpuri sandstone courtyard
  for (const v of spec.villas) {
    assert.ok(!(v.center[0] > 118 && v.center[0] < 192 && v.center[1] > 2 && v.center[1] < 48),
      `Villa ${v.id} at (${v.center}) must not crowd Surya Mahal Jodhpuri courtyard`);
  }
  assert.equal(ctrl.sampler.surfaceAt(139.0, 26.0).id, 'stone', 'Surya Mahal expanded Jodhpuri West Courtyard must classify as stone');
  assert.equal(ctrl.sampler.surfaceAt(144.0, -27.5).id, 'interior', 'Furnished Pebble-Cove Bungalow floor must classify as interior');
  const pcVilla = spec.villas.find((v) => v.id === 'v-pebble-cove');
  assert.ok(pcVilla && pcVilla.size[0] >= 20.5 && pcVilla.size[1] >= 15.0, 'Expanded Villa Cristallo resort bungalow must span >= 20.5x15.0 m');
  assert.ok(ctrl.seats.seats.some((s) => s.id === 'seat-pebble-bungalow-sofa'), 'Furnished Pebble-Cove Bungalow indoor sofa seat must be registered');
  assert.ok(ctrl.seats.seats.some((s) => s.id === 'seat-pebble-bungalow-swing'), 'Furnished Pebble-Cove Bungalow verandah swing must be registered');
  assert.ok(ctrl.seats.seats.some((s) => s.id === 'seat-pebble-verandah-lounge'), 'Villa Cristallo verandah lakefront lounge sofa must be registered');
  assert.ok(ctrl.seats.seats.some((s) => s.id === 'seat-pebble-garden-pergola'), 'Villa Cristallo bougainvillea garden pergola seat must be registered');
  // Dense Swiss mountain-foot snow zones active near mountains while village & Hokkaido flower hill stay snow-free
  assert.ok(ctrl.sampler.swissSnowWeight(-150.0, 96.0) > 0.65, 'NW Swiss foothill snow zone must have dense snow');
  assert.ok(ctrl.sampler.swissSnowWeight(150.0, 98.0) > 0.65, 'NE Swiss foothill snow zone must have dense snow');
  assert.equal(ctrl.sampler.swissSnowWeight(0.0, -10.0), 0, 'Central hero village lawn must stay snow-free in daylight');
  assert.equal(ctrl.sampler.swissSnowWeight(-104.0, 96.0), 0, 'Hokkaido flower hill must stay snow-free');

  // 4. Opt-in 3-tier tree leaf wind & winter frost shader compiles cleanly with USE_UV guard & stays off on BP2 default
  const stubVegU = {
    ffTime: { value: 0 }, ffWind: { value: 1 }, ffWindDir: { value: new THREE.Vector2(1, 0) },
    ffGustPhase: { value: 0 }, ffRain: { value: 0 }, ffRealWind: { value: 1 }, ffWinterFrost: { value: 0.85 },
    ffSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5) }, ffSunColor: { value: new THREE.Color('#fff2d8') },
  };
  viewer.vegetation = { uniforms: stubVegU };
  const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
  patchFoliage(leafMat, stubVegU, { translucency: 0.45 });
  const mockShader = {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
    fragmentShader: '#include <common>\n#include <normal_fragment_begin>\n#include <color_fragment>\n#include <opaque_fragment>\n',
  };
  leafMat.onBeforeCompile(mockShader);
  assert.ok(mockShader.vertexShader.includes('brPh') && mockShader.vertexShader.includes('#ifdef USE_UV'), 'patchFoliage must include 3-tier out-of-phase brPh + USE_UV guard');
  assert.ok(mockShader.fragmentShader.includes('ffWinterFrost'), 'patchFoliage must include opt-in ffWinterFrost');
  leafMat.dispose();
  ctrl.dispose();
  assert.equal(stubVegU.ffWinterFrost.value, 0, 'dispose() must reset ffWinterFrost to 0');
});

test('Center lake golden-hour physics realism & 3-span sculpted stone-arch center bridges', () => {
  const spec = cityScene.lakeCityWorld;
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // 1. Lago Sereno anisotropic wave physics, Smith-GGX sun path, rough-surface Fresnel & deeper alpine absorption
  const lakeMat = ctrl.water.lakeMesh.material;
  const frag = lakeMat.fragmentShader;
  assert.ok(frag.includes('gSmith') && frag.includes('fresRoughAtten') && frag.includes('troughAO') && frag.includes('langmuir'),
    'LAKE_FRAG must include Smith-masked GGX, rough-surface Fresnel, wave-trough AO, and Langmuir streaks');
  assert.ok(lakeMat.uniforms.uSigmaAbs.value.x >= 0.65 && lakeMat.uniforms.uSigmaAbs.value.y >= 0.20,
    'Lago Sereno Beer-Lambert absorption must yield rich deep alpine water instead of pale pool cyan');
  ctrl.water.updateLighting('golden', 0);
  assert.ok(lakeMat.uniforms.uCalm.value <= 0.50, `Golden-hour Lago Sereno uCalm must stay textured (<= 0.50), got ${lakeMat.uniforms.uCalm.value}`);
  assert.ok(lakeMat.uniforms.uSunIntensity.value <= 0.56, `Golden-hour sun specular energy must be restrained (<= 0.56), got ${lakeMat.uniforms.uSunIntensity.value}`);
  // Higher-resolution Lago Sereno mesh for crisper 3D trochoidal Gerstner waves
  const lakeVerts = ctrl.water.lakeMesh.geometry.attributes.position.count;
  assert.ok(lakeVerts >= 35000, `Lago Sereno mesh must be finely subdivided (>= 35k verts), got ${lakeVerts}`);

  // 2. Center lake grand bridges (bridge-north-island, bridge-south-island, bridge-cypress-1):
  //    exact walkable archZ(t) elevation preserved + rich stone arch/voussoir/cutwater masonry & zero NaNs
  const bridgeMeshes = [];
  ctrl.bridges.group.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.geometry?.attributes?.position) bridgeMeshes.push(o);
  });
  if (ctrl.staticMerge?.group) {
    ctrl.staticMerge.group.traverse((o) => {
      if (o.isMesh && !o.isInstancedMesh && o.geometry?.attributes?.position) bridgeMeshes.push(o);
    });
  }
  assert.ok(bridgeMeshes.length >= 2, 'Expected bridge/merged masonry & iron meshes');
  for (const m of bridgeMeshes) {
    const posAttr = m.geometry.attributes.position;
    const norAttr = m.geometry.attributes.normal;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i), py = posAttr.getY(i), pz = posAttr.getZ(i);
      assert.ok(Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz), `${m.name} position must be finite`);
      if (norAttr) {
        const nl = Math.hypot(norAttr.getX(i), norAttr.getY(i), norAttr.getZ(i));
        assert.ok(Number.isFinite(nl) && nl > 0.5, `${m.name} normal must be non-degenerate`);
      }
    }
  }
  // 3. Submerged underwater lakebed roughness must be matte (zero fake underwater air-sun specular glitter!)
  const terrMesh = ctrl.terrain.group.getObjectByName('vlc-valley-terrain');
  assert.ok(terrMesh?.material, 'Terrain mesh must exist');
  const mockTerrShader = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <worldpos_vertex>\nvoid main(){}',
    fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\nvoid main(){}',
  };
  terrMesh.material.onBeforeCompile(mockTerrShader);
  assert.ok(mockTerrShader.fragmentShader.includes('mix(0.24, 0.94, _tSubBed)'),
    'Submerged lakebed roughness must transition to matte 0.94 so underwater cobbles never emit air-specular confetti');
  // Verify exact walkable arch curve continuity along North & South Grand Bridges
  const walkMesh = new THREE.Mesh(ctrl.bridges.walkGeometry, new THREE.MeshBasicMaterial());
  const ray = new THREE.Raycaster();
  for (const brId of ['bridge-north-island', 'bridge-south-island']) {
    const br = spec.bridges.find((b) => b.id === brId);
    assert.ok(br, `Missing ${brId}`);
    for (const frac of [0.05, 0.25, 0.50, 0.75, 0.95]) {
      const px = br.start[0] + (br.end[0] - br.start[0]) * frac;
      const py = br.start[1] + (br.end[1] - br.start[1]) * frac;
      const expectedZ = br.baseZ + Math.sin(frac * Math.PI) * br.archRise;
      ray.set(new THREE.Vector3(px, expectedZ + 2.0, -py), new THREE.Vector3(0, -1, 0));
      const hits = ray.intersectObject(walkMesh, false);
      assert.ok(hits.length > 0, `No walkable deck hit on ${brId} at t=${frac}`);
      assert.ok(Math.abs(hits[0].point.y - expectedZ) <= 0.025,
        `${brId} deck height error at t=${frac}: got ${hits[0].point.y.toFixed(3)} vs expected ${expectedZ.toFixed(3)}`);
    }
  }
  walkMesh.material.dispose();
  ctrl.dispose();
});

test('Open-ended enterable Surya Mahal Royal Water Territory: East-Canal homes removed, Private Mahal Lake, 3-Tier Jharna, Aqueduct & 3-level hollow Mahal', () => {
  const spec = cityScene.lakeCityWorld;
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // 1. Both East-Canal homes (v-ne-1 & v-ne-2) removed; entire Mahal arrival & water-court territory (x: 82..136, y: -17..+22) free of villas!
  assert.equal(spec.villas.some((v) => v.id === 'v-ne-1' || v.id === 'v-ne-2'), false, 'v-ne-1 and v-ne-2 must be removed');
  for (const v of spec.villas) {
    assert.ok(!(v.center[0] > 82 && v.center[0] < 136 && v.center[1] > -17 && v.center[1] < 22),
      `Villa ${v.id} at (${v.center}) must not occupy the open-ended Surya Mahal water territory`);
  }

  // 2. Private Mahal Small Lake (surya-mahal-sarovar) carved cleanly below its waterZ with live Jharna plunge foam!
  const sarovar = spec.majorPonds.find((p) => p.id === 'surya-mahal-sarovar');
  assert.ok(sarovar, 'surya-mahal-sarovar private Mahal lake must exist in majorPonds');
  const hLake = ctrl.sampler.heightAt(104.5, -1.5);
  assert.ok(hLake < sarovar.waterZ - 0.8, `Private Mahal lake basin must be carved below waterZ, got ${hLake}`);
  assert.ok(ctrl.water.group.getObjectByName('vlc-pond-surya-mahal-sarovar'), 'Private Mahal lake water mesh must exist');
  assert.ok(ctrl.water.group.getObjectByName('vlc-jharna-plunge-foam'), 'Internal Jharna plunge foam mesh must exist');
  assert.ok(ctrl.heritage.group.getObjectByName('vlc-surya-jharna-jets'), 'Batched Surya Mahal water-jet mesh must exist');

  // 3. Hollow 3-level Surya Mahal walkable on Ground Floor (Sukh Niwas, Vastu Sabha, Jal-Bhandar), 2nd Floor, Rooftop & Jal-Mandapa Causeway!
  assert.equal(ctrl.sampler.surfaceAt(150.0, 26.0).id, 'interior', 'Surya Mahal interior floor must classify as interior');
  assert.equal(ctrl.sampler.surfaceAt(127.4, -5.2).id, 'stone', 'Surya Mahal Internal Fountain Court must classify as stone');
  assert.equal(ctrl.sampler.surfaceAt(104.5, -1.5).id, 'stone', 'Surya Jal-Mandapa causeway island must classify as stone');
  const walkMesh = new THREE.Mesh(ctrl.heritage.walkGeometry, new THREE.MeshBasicMaterial());
  const ray = new THREE.Raycaster();
  const z0 = spec.heritage.leelaPalace.z ?? -0.58;
  for (const [label, px, py, probeZ, minY, maxY] of [
    ['Jal-Mandapa Pavilion', 104.5, -1.5, 1.5, -0.45, -0.20],
    ['Internal Fountain Court', 124.0, -5.2, 1.5, z0 + 0.05, z0 + 0.25],
    ['Sukh Niwas Durbar Hall (Ground)', 149.5, 22.0, 1.8, z0 + 0.10, z0 + 0.25],
    ['Vastu & Jyotisha Sabha (South)', 149.5, 16.0, 1.8, z0 + 0.10, z0 + 0.25],
    ['Jal-Bhandar North Wing', 149.5, 36.0, 1.8, z0 + 0.10, z0 + 0.25],
    ['2nd Floor Hawa-Jharokha Gallery', 149.5, 22.0, z0 + 5.0, z0 + 3.55, z0 + 3.80],
    ['3rd Floor Surya-Chhatri Rooftop', 149.5, 22.0, z0 + 12.0, z0 + 9.85, z0 + 10.10],
  ]) {
    ray.set(new THREE.Vector3(px, probeZ, -py), new THREE.Vector3(0, -1, 0));
    const hits = ray.intersectObject(walkMesh, false);
    assert.ok(hits.length > 0 && hits[0].point.y >= minY && hits[0].point.y <= maxY,
      `Expected walkable floor at '${label}' in [${minY.toFixed(2)}, ${maxY.toFixed(2)}], got ${hits[0]?.point?.y?.toFixed(2)}`);
  }
  walkMesh.material.dispose();

  // 4. All new interactive Surya Mahal & Jal-Mandapa seats registered cleanly!
  for (const sid of ['seat-surya-jal-mandapa', 'seat-surya-jharna-court', 'seat-surya-durbar-takht', 'seat-surya-jyotisha', 'seat-surya-jhoola', 'seat-surya-rooftop']) {
    assert.ok(ctrl.seats.seats.some((s) => s.id === sid), `Missing interactive palace seat '${sid}'`);
  }

  // 5. Dense Swiss snow area remains cleanly on the OTHER (north-east mountain) side of Surya Mahal
  assert.equal(ctrl.sampler.swissSnowWeight(104.5, -1.5), 0, 'Private Mahal Lake court must stay warm & snow-free');
  assert.ok(ctrl.sampler.swissSnowWeight(150.0, 98.0) > 0.65, 'NE dense Swiss snow zone must remain behind Surya Mahal');

  ctrl.dispose();
});

test('Dream City Master Overhaul (Phases 1–6): 8 curated bungalows, grounded trees, fluid channels, Winter Snow & Christmas mode, and City-Wide Grand Diwali', () => {
  const spec = cityScene.lakeCityWorld;
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  const countVis = (obj) => {
    let n = 0;
    const walk = (o, v) => {
      const ok = v && o.visible;
      if (!ok) return;
      if (o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine || o.isLineSegments) n++;
      for (const c of o.children || []) walk(c, ok);
    };
    walk(obj, true);
    return n;
  };

  // Phase 1: 10 curated neighbor estates + 1 Hero Villa Aurelia = 11 total homes
  assert.equal(spec.villas.length, 10, `Expected 10 curated neighbor estates (+ 1 Hero = 11), got ${spec.villas.length}`);

  // Phase 2 & 3: Optical flowing palace water channels, fountain splash spray & clean Surya Mahal Flight 2 stairwell carve-out
  assert.ok(ctrl.heritage.group.getObjectByName('vlc-palace-channels'), 'Expected animated optical vlc-palace-channels mesh');
  assert.ok(ctrl.heritage.group.getObjectByName('vlc-surya-fountain-spray'), 'Expected concentric basin splash vlc-surya-fountain-spray mesh');
  assert.ok(ctrl.heritage.group.getObjectByName('vlc-surya-jharna-jets'), 'Expected ballistic vlc-surya-jharna-jets mesh');
  const walkMesh = new THREE.Mesh(ctrl.heritage.walkGeometry, new THREE.MeshBasicMaterial());
  const ray = new THREE.Raycaster();
  const z0 = spec.heritage.leelaPalace.z ?? -0.58;
  // Probe Surya Mahal Flight 2 Mid-Landing (leela center=[154,26], yaw=-PI/2: local u=-13.5, v=-2.0 -> scene [152.0, 39.5])
  ray.set(new THREE.Vector3(152.0, z0 + 8.5, -39.5), new THREE.Vector3(0, -1, 0));
  const midHits = ray.intersectObject(walkMesh, false);
  assert.ok(midHits.length > 0 && midHits[0].point.y > z0 + 6.5 && midHits[0].point.y < z0 + 7.2,
    `Expected Surya Mahal Flight 2 Mid-Landing hit around z0+6.81, got ${midHits[0]?.point?.y?.toFixed(2)}`);
  // Probe Flight 2a mid-stair (local u=-10.0, v=-3.2 -> scene [150.8, 36.0]) to confirm Flight 2a stairwell carve-out!
  ray.set(new THREE.Vector3(150.8, z0 + 6.5, -36.0), new THREE.Vector3(0, -1, 0));
  const f2aHits = ray.intersectObject(walkMesh, false);
  assert.ok(f2aHits.length > 0 && f2aHits[0].point.y > z0 + 4.8 && f2aHits[0].point.y < z0 + 5.8,
    `Expected Surya Mahal Flight 2a stair hit around z0+5.2, got ${f2aHits[0]?.point?.y?.toFixed(2)}`);
  walkMesh.material.dispose();

  // Phase 4: Next-gen curated trees — zero floating trunks & disciplined density
  const audit = ctrl.forest.treeGroundAudit;
  assert.ok(audit && audit.floatingCount === 0, `Expected 0 floating tree trunks, got ${JSON.stringify(audit)}`);
  assert.ok(audit.total <= 420, `Expected pruned tree/shrub count <= 420, got ${audit.total}`);

  // Phase 5: Full-City Winter Snow & Christmas Wonderland Mode
  assert.equal(ctrl.getWinterSnowState().citySnowMode, false, 'Winter Snow City Mode must default OFF');
  assert.equal(countVis(ctrl.winterChristmas.group), 0, 'Christmas decor must emit 0 draw calls when OFF');
  ctrl.setWinterSnowCityMode(true, { instant: true });
  assert.equal(ctrl.getWinterSnowState().citySnowMode, true);
  assert.equal(ctrl.sharedUniforms.uCitySnow.value, 1, 'uCitySnow must reach 1 in instant Winter Snow City Mode');
  const frzState = ctrl.getLakeFrozenState();
  assert.equal(frzState['lago-sereno'], true, 'All lakes must freeze in Winter Snow City Mode');
  assert.equal(frzState['lago-thun'], true);
  assert.equal(frzState.ponds, true);
  const xmasDraws = countVis(ctrl.winterChristmas.group);
  assert.ok(xmasDraws >= 4 && xmasDraws <= 5, `Expected 4..5 Christmas draws when ON, got ${xmasDraws}`);
  assert.equal(ctrl.sampler.surfaceAt(0, 46).id, 'ice', 'Outdoor lawn must report winter snow/ice crunch surface');
  assert.equal(ctrl.sampler.surfaceAt(16, -18).id, 'hexpaver', 'Swept winter promenade center stays walkable hexpaver');
  assert.equal(ctrl.sampler.surfaceAt(4, 12).id, 'interior', 'Hero Villa Aurelia interior must stay dry interior');
  ctrl.setChristmasDecor(false);
  assert.equal(countVis(ctrl.winterChristmas.group), 2, 'Turning Christmas Decor OFF hides trees/ornaments/lights while keeping natural winter icicles & chimney smoke');
  assert.equal(ctrl.winterChristmas.group.getObjectByName('vlc-xmas-evergreen')?.visible, false);
  ctrl.setWinterSnowCityMode(false, { instant: true });
  assert.equal(ctrl.sharedUniforms.uCitySnow.value, 0, 'Turning Winter Snow Mode OFF must restore uCitySnow to 0');
  assert.equal(countVis(ctrl.winterChristmas.group), 0);

  // Phase 6: Modular Diwali Mode — zero hand lanterns, zero path-center diyas, 11 Anar/Chakri plazas & sculpted 30-bone Indian avatars!
  assert.equal(ctrl.life.residents.length, 10, 'Normal Mode base residents must stay <= 10');
  assert.equal(ctrl.getRealismTelemetry().residents.total, 10);
  assert.equal(countVis(ctrl.diwaliAvatars.group), 0, 'Sculpted Diwali avatars must emit 0 draw calls when Diwali is OFF');
  ctrl.setDiwaliMode(true);
  ctrl.syncForCapture(1.2);
  assert.equal(ctrl.getDiwaliState().scope, 'grand', 'Diwali should default to City-Wide Grand scope');
  assert.ok(ctrl.diwali.stats.staticDiyaCount >= 1800, `Expected >= 1800 Grand Diwali static diyas, got ${ctrl.diwali.stats.staticDiyaCount}`);
  assert.equal(ctrl.diwali.stats.pathCenterDiyaCount, 0, `Expected 0 diyas in walking path centers, got ${ctrl.diwali.stats.pathCenterDiyaCount}`);
  assert.ok(ctrl.diwali.stats.crackerPlazaCount >= 10, `Expected >= 10 safe-distance Anar/Chakri plazas, got ${ctrl.diwali.stats.crackerPlazaCount}`);
  assert.ok(ctrl.diwali.stats.groundCrackerSparks >= 900, `Expected >= 900 Anar/Chakri sparks, got ${ctrl.diwali.stats.groundCrackerSparks}`);
  assert.ok(ctrl.diwali.stats.urliCount >= 8, `Expected >= 8 brass Urli bowls, got ${ctrl.diwali.stats.urliCount}`);
  assert.ok(ctrl.diwali.stats.kandilCount >= 20, `Expected >= 20 hanging Akash-Kandil lanterns, got ${ctrl.diwali.stats.kandilCount}`);

  // Zero handheld lanterns anywhere in Diwali Mode (neither NPCs nor player avatar!)
  assert.equal(ctrl.life.group.getObjectByName('vlc-life-hand-lanterns')?.visible, false, 'NPC handheld lanterns must be hidden in Diwali Mode');
  assert.equal(ctrl._handLantern.visible, false, 'Player handheld lantern must be hidden in Diwali Mode');

  // Sculpted 30-bone Indian Diwali avatars + Population Flexibility (Solo=0 / Intimate=6 / Festive=12 / Grand=16)
  assert.equal(ctrl.diwaliAvatars.getActiveCount(), 12, 'Default Festive Diwali should activate 12 sculpted Indian avatars');
  assert.equal(ctrl.getRealismTelemetry().festivalCrowd.sculptedCount, 12);
  ctrl.setDiwaliOption('crowdDensity', 'intimate');
  ctrl.syncForCapture(1.25);
  assert.equal(ctrl.diwaliAvatars.getActiveCount(), 6, 'Intimate crowdDensity must activate 6 sculpted Indian avatars');
  ctrl.setDiwaliOption('crowdDensity', 'grand');
  ctrl.syncForCapture(1.26);
  assert.equal(ctrl.diwaliAvatars.getActiveCount(), 16, 'Grand crowdDensity must activate 16 sculpted Indian avatars');
  ctrl.setDiwaliOption('crowdDensity', 'solo');
  ctrl.syncForCapture(1.27);
  assert.equal(ctrl.diwaliAvatars.getActiveCount(), 0, 'Solo crowdDensity must show 0 festive avatars');
  ctrl.setDiwaliOption('crowdDensity', 'festive');
  ctrl.syncForCapture(1.28);

  // Independent Cracker & Decor Modular Flexibility
  const gcPoints = ctrl.diwali.group.getObjectByName('vlc-diwali-ground-crackers');
  const kandils = ctrl.diwali.group.getObjectByName('vlc-diwali-kandils');
  assert.ok(gcPoints?.visible && kandils?.visible, 'Ground crackers & hanging Kandils must be visible in Diwali Mode');
  assert.equal(ctrl.setDiwaliOption('fireworks', false), true);
  assert.equal(ctrl.diwali.group.getObjectByName('vlc-diwali-fireworks')?.visible, false, 'Sky fireworks must toggle off independently');
  assert.equal(gcPoints.visible, true, 'Anars & Chakris must remain active when sky fireworks are off');
  assert.equal(ctrl.setDiwaliOption('anars', false), true);
  assert.equal(gcPoints.visible, true, 'Chakris remain active when Anars are turned off');
  assert.equal(ctrl.setDiwaliOption('chakris', false), true);
  assert.equal(gcPoints.visible, false, 'Ground crackers hide when both Anars and Chakris are off');
  assert.equal(ctrl.setDiwaliOption('decor', false), true);
  assert.equal(kandils.visible, false, 'Decor toggle must hide hanging Kandils, Torans & Rangolis independently');
  ctrl.setDiwaliOption('decor', true);
  ctrl.setDiwaliOption('anars', true);
  ctrl.setDiwaliOption('chakris', true);
  ctrl.setDiwaliOption('fireworks', true);
  assert.equal(ctrl.setDiwaliOption('crackerIntensity', 'calm'), true);
  assert.equal(ctrl.getDiwaliState().crackerIntensity, 'calm');
  ctrl.setDiwaliOption('crackerIntensity', 'grand');

  assert.ok(countVis(ctrl.diwali.group) <= 11, `Diwali decor draw count must stay <= 11, got ${countVis(ctrl.diwali.group)}`);
  ctrl.setDiwaliScope('palace');
  ctrl.syncForCapture(1.3);
  assert.ok(ctrl.diwaliAvatars.getActiveCount() <= 10 && ctrl.diwaliAvatars.getActiveCount() >= 6, 'Palace-Only Diwali should keep curated core palace/hero avatars');
  ctrl.setDiwaliMode(false);
  ctrl.syncForCapture(1.4);
  assert.equal(countVis(ctrl.diwali.group), 0, 'Turning Diwali OFF must emit 0 decor draw calls');
  assert.equal(countVis(ctrl.diwaliAvatars.group), 0, 'Turning Diwali OFF must emit 0 avatar draw calls');
  assert.equal(ctrl.life.activeResidentCount(), 10);

  ctrl.dispose();
});

test('Bridges, Lush 2-Tier East Canal, Expanded 3.5x Raj Niwas Resort & Seamless Outer Mountain Landscape Overhaul', () => {
  const spec = cityScene.lakeCityWorld;
  const viewer = makeStubViewer(cityScene);
  const dummyGeo = new THREE.PlaneGeometry(1, 1);
  dummyGeo.rotateX(-Math.PI / 2);
  dummyGeo.translate(0, -999, 0);
  viewer.walker = new Walker(dummyGeo, new THREE.Box3(new THREE.Vector3(-120, -4, -180), new THREE.Vector3(120, 18, 120)));
  const ctrl = new LakeCityController(viewer, spec);

  // 1. Pillar 1 — District-Harmonized Artisanal Bridge Surfaces (Venetian Travertine, Pietra Dura, Dutch Herringbone Brick & Kyoto Cedar)
  assert.ok(ctrl.bridges.group.getObjectByName('vlc-props-travertine'), 'North/South Grand Bridges must render Venetian travertine mosaic');
  assert.ok(ctrl.bridges.group.getObjectByName('vlc-props-pietraDura'), 'Raj Niwas South Bridge must render Makrana marble Pietra Dura mosaic');
  assert.ok(ctrl.bridges.group.getObjectByName('vlc-props-dutchBrick'), 'East/West Canal Bridges must render Dutch herringbone clinker-brick');
  assert.equal(ctrl.bridges.group.getObjectByName('vlc-props-basalt'), undefined, 'Dark road-asphalt basalt bridge bucket must be removed');
  assert.ok(ctrl.bridges.walkGeometry.attributes.position.count > 0, 'Bridges must emit valid walkable geometry');
  const walkMesh = new THREE.Mesh(ctrl.bridges.walkGeometry, new THREE.MeshBasicMaterial());
  const ray = new THREE.Raycaster();
  for (const brId of ['bridge-north-island', 'bridge-south-island', 'bridge-raj-south']) {
    const br = spec.bridges.find((b) => b.id === brId);
    assert.ok(br, `Expected bridge ${brId}`);
    assert.ok(br.archRise >= 1.18 && br.archRise <= 1.32, `${brId} sleek low-camber archRise expected ~1.22..1.24, got ${br.archRise}`);
    for (const frac of [0.1, 0.5, 0.9]) {
      const px = br.start[0] + (br.end[0] - br.start[0]) * frac;
      const py = br.start[1] + (br.end[1] - br.start[1]) * frac;
      const expectedZ = br.baseZ + Math.sin(frac * Math.PI) * br.archRise;
      ray.set(new THREE.Vector3(px, expectedZ + 2.0, -py), new THREE.Vector3(0, -1, 0));
      const hits = ray.intersectObject(walkMesh, false);
      assert.ok(hits.length > 0 && Math.abs(hits[0].point.y - expectedZ) <= 0.025,
        `${brId} walkable arch height mismatch at t=${frac}`);
    }
  }
  walkMesh.material.dispose();

  // 2. Pillar 2 — Lush 2-Tier East Canal & Stepped Sandstone Waterfall Weir (zero dry gully poke-through!)
  const ec = spec.canals.find((c) => c.id === 'east-canal');
  assert.ok(ec && ec.width >= 5.5 && typeof ec.upperWaterZ === 'number', 'East canal must be widened 2-tier optical canal');
  for (const ty of [-22, -14, -6, 2, 8, 13]) {
    const localWZ = ty > ec.weirY ? ec.upperWaterZ : ec.waterZ;
    const bedZ = ctrl.sampler.heightAt(76.1, ty);
    assert.ok(bedZ <= localWZ - 0.55, `East canal bed at y=${ty} (${bedZ.toFixed(2)}) must lie >= 0.55 m below waterZ (${localWZ.toFixed(2)})`);
  }
  assert.ok(ctrl.water.group.getObjectByName('vlc-east-canal-weir-veil'), 'East canal animated weir waterfall veil must exist');
  assert.ok(ctrl.water.group.getObjectByName('vlc-east-canal-weir-foam'), 'East canal animated weir foam must exist');

  // 3. Pillar 3 — Grand Expanded 3.5x Raj Niwas Lake-Palace Resort, Charbagh Garden, Outer Verandah & Interactive Boat Pier
  const taj = ctrl.heritage.tajInfo;
  assert.ok(taj?.islandBounds && (taj.islandBounds[2] - taj.islandBounds[0]) >= 50 && (taj.islandBounds[3] - taj.islandBounds[1]) >= 32,
    'Expanded Raj Niwas island bounds must span >= 50x32 m');
  assert.ok(ctrl.heritage.group.getObjectByName('vlc-heritage-charbagh-grass'), 'Charbagh emerald lawn parterres mesh must exist');
  for (const seatId of ['seat-raj-south-verandah-1', 'seat-raj-north-tea-1', 'seat-raj-sheesh-south', 'seat-raj-charbagh-w', 'seat-raj-rooftop-west']) {
    assert.ok(ctrl.heritage.heritageSeats.some((s) => s.id === seatId), `Expected expanded Raj Niwas seat '${seatId}'`);
  }
  // Verify [B] boat nearestPier recognizes pier-raj-niwas directly from the North Boat Arrival Ghat!
  const rajPier = ctrl.boats.nearestPier(-43.0, -79.4, 24.0);
  assert.equal(rajPier?.id, 'pier-raj-niwas', 'Boat system must dock cleanly at Raj Niwas North Royal Boat Arrival Ghat');

  // 4. Pillar 4 — Smooth Zero-Crater Outer Mountain Foothills & Connected Outer Trails
  const mtn = ctrl.terrain.group.getObjectByName('vlc-mountain-amphitheatre');
  assert.ok(mtn?.geometry?.attributes?.position, 'Mountain ring geometry must exist');
  const mp = mtn.geometry.attributes.position;
  const ringSegA = 276;
  let maxInnerStep = 0;
  for (let ia = 0; ia <= ringSegA; ia++) {
    const h0 = mp.getY(0 * (ringSegA + 1) + ia);
    const h1 = mp.getY(1 * (ringSegA + 1) + ia);
    const h2 = mp.getY(2 * (ringSegA + 1) + ia);
    maxInnerStep = Math.max(maxInnerStep, Math.abs(h1 - h0), Math.abs(h2 - h1));
  }
  assert.ok(maxInnerStep < 3.8, `Expected smooth crater-free mountain foothill transition (< 3.8 m), got max step ${maxInnerStep.toFixed(2)} m`);
  for (const pid of ['outer-west-lakeshore', 'outer-south-sarovar-trail', 'outer-east-brienz-trail']) {
    assert.ok(spec.paths.some((p) => p.id === pid), `Expected connected outer scenic trail '${pid}'`);
  }

  // 5. Scene-wide Geometry Integrity — zero NaN/Inf positions and zero [0,0,0] normals (prevents HalfFloat Bloom blackouts!)
  let auditedMeshes = 0;
  ctrl.group.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const pos = obj.geometry.attributes?.position;
    const nor = obj.geometry.attributes?.normal;
    if (!pos) return;
    auditedMeshes++;
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
        `Non-finite position in ${obj.name || 'unnamed'} at v=${i}`);
      if (nor) {
        const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
        const l2 = nx * nx + ny * ny + nz * nz;
        assert.ok(Number.isFinite(l2) && l2 > 1e-4,
          `Zero/NaN normal in ${obj.name || 'unnamed'} at v=${i}: [${nx}, ${ny}, ${nz}]`);
      }
    }
  });
  assert.ok(auditedMeshes >= 30, `Expected >= 30 audited meshes, got ${auditedMeshes}`);
  // Exhaustive check on vlc-v3-granite (every single vertex!)
  const granMesh = ctrl.lakesideV3?.group?.getObjectByName('vlc-v3-granite');
  if (granMesh?.geometry?.attributes?.normal) {
    const gn = granMesh.geometry.attributes.normal;
    for (let i = 0; i < gn.count; i++) {
      const l2 = gn.getX(i) ** 2 + gn.getY(i) ** 2 + gn.getZ(i) ** 2;
      assert.ok(Number.isFinite(l2) && l2 > 0.5, `Granite degenerate normal at v=${i}`);
    }
  }

  ctrl.dispose();
  dummyGeo.dispose();
});

test('Physically-based Diwali firecracker streaks, optical fairy lights, palace pools & multi-tier fountain waterworks', () => {
  const spec = cityScene.lakeCityWorld;
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // 1. Raj Niwas & Surya Mahal Optical Pools, Multi-Tier Ballistic Jets & GPU Airborne Droplets
  const tajPool = ctrl.heritage.group.getObjectByName('vlc-water-taj-courtyard-pool');
  const chevPool = ctrl.heritage.group.getObjectByName('vlc-water-leela-chevron-pool');
  const jets = ctrl.heritage.group.getObjectByName('vlc-surya-jharna-jets');
  const drops = ctrl.heritage.group.getObjectByName('vlc-heritage-fountain-droplets');
  assert.ok(tajPool?.material?.isShaderMaterial, 'Raj Niwas courtyard pool must use physically-based optical ShaderMaterial');
  assert.ok(chevPool?.material?.isShaderMaterial, 'Surya Mahal chevron pool must use physically-based optical ShaderMaterial');
  assert.ok(jets?.material?.isShaderMaterial && jets.geometry.attributes.position.count > 4000, 'Raj Niwas + Surya Mahal multi-tier ballistic jets must exist');
  assert.ok(drops?.isInstancedMesh && drops.count >= 400, `Expected >= 400 GPU fountain droplets/mist instances, got ${drops?.count}`);
  assert.equal(drops.userData.skipPlanarRefl, true, 'Micro fountain droplets skip planar reflection pass');

  // Verify Raj Niwas West Mughal Charbagh fountain (world x ~ -72.5, z ~ +96) now has active ballistic jets!
  const jPos = jets.geometry.attributes.position;
  let rajJetVerts = 0;
  for (let i = 0; i < jPos.count; i++) {
    const x = jPos.getX(i), z = jPos.getZ(i);
    if (x < -64 && x > -82 && z > 88 && z < 104) rajJetVerts++;
  }
  assert.ok(rajJetVerts >= 400, `Expected Raj Niwas West Charbagh lotus fountain ballistic jets (>=400 verts), got ${rajJetVerts}`);

  // Verify dual-light daylight vs Diwali warm backlight transitions on palace water & Jharna waterfall
  ctrl.heritage.updateLighting('day', 0, false);
  ctrl.water.updateLighting('day', 0, false);
  const dayWarm = tajPool.material.uniforms.uWarmGlow.value;
  const wfDayWarm = ctrl.water.wfMat.uniforms.uWarmGlow.value;
  ctrl.heritage.updateLighting('dusk', 0, true);
  ctrl.water.updateLighting('dusk', 0, true);
  assert.ok(tajPool.material.uniforms.uWarmGlow.value > dayWarm * 4.0, 'Diwali twilight must strongly engage warm palace pool/fountain lighting');
  assert.ok(ctrl.water.wfMat.uniforms.uWarmGlow.value > wfDayWarm * 4.0, 'Diwali twilight must illuminate Jharna waterfall Chini-Khana backlighting');

  // 2. Velocity-Aligned Motion-Blurred Firecracker Streaks, Optical Fairy Lights & Dynamic Plaza Glow Pools
  ctrl.setDiwaliMode(true);
  ctrl.syncForCapture(2.4);
  const fw = ctrl.diwali.group.getObjectByName('vlc-diwali-fireworks');
  const gc = ctrl.diwali.group.getObjectByName('vlc-diwali-ground-crackers');
  const fairy = ctrl.diwali.group.getObjectByName('vlc-diwali-fairy-lights');
  assert.ok(fw?.isInstancedMesh && fw.geometry.attributes.aHead && fw.geometry.attributes.aTail, 'Aerial fireworks must be velocity-aligned InstancedMesh streaks');
  assert.ok(gc?.isInstancedMesh && gc.geometry.attributes.aHead && gc.geometry.attributes.aTail, 'Anars & Chakris must be velocity-aligned InstancedMesh streaks');
  assert.ok(fairy?.material?.transparent && fairy.material.blending === THREE.AdditiveBlending, 'Jhalaar fairy lights must use additive optical filament glow');
  assert.ok(ctrl.diwali.stats.crackerGlowPools >= 18, `Expected >= 18 dynamic firecracker ground bounce pools, got ${ctrl.diwali.stats.crackerGlowPools}`);

  // Confirm active Anar/Chakri streaks have real non-zero velocity stretch |head - tail| and finite coords
  const gcH = gc.geometry.attributes.aHead;
  const gcT = gc.geometry.attributes.aTail;
  const gcM = gc.geometry.attributes.aMeta;
  let activeStreaks = 0;
  let stretchedStreaks = 0;
  for (let i = 0; i < gc.count; i++) {
    const a = gcM.getY(i);
    if (a > 0.05) {
      activeStreaks++;
      const dx = gcH.getX(i) - gcT.getX(i);
      const dy = gcH.getY(i) - gcT.getY(i);
      const dz = gcH.getZ(i) - gcT.getZ(i);
      const len = Math.hypot(dx, dy, dz);
      assert.ok(Number.isFinite(len), `Non-finite streak length at i=${i}`);
      if (gcM.getZ(i) < 1.5 && len > 0.04) stretchedStreaks++;
    }
  }
  assert.ok(activeStreaks >= 300, `Expected >= 300 active Anar/Chakri streaks at t=2.4s, got ${activeStreaks}`);
  assert.ok(stretchedStreaks >= 250, `Expected >= 250 velocity-stretched motion streaks (>4 cm), got ${stretchedStreaks}`);

  ctrl.setDiwaliMode(false);
  ctrl.dispose();
});

test('Realistic Fair North Indian 30-bone avatars: 4 sculpted bodies, 9 modern/festive outfits, 6 hairstyles, schoolboy/boy/young/sober/woman archetypes, 3 draws/char & opt-in hero face polish', async () => {
  const { loadPeopleAssets } = await import('./lake-city/people-kit.js');
  const geos = loadPeopleAssets();
  const expectedMeshes = [
    'skin_male_young', 'skin_male_sober', 'skin_boy', 'skin_female',
    'garment_saree', 'garment_kurti_jeans', 'garment_sober_dress', 'garment_lehenga',
    'garment_kurta_pyjama', 'garment_modern_shirt', 'garment_sober_jacket',
    'garment_school_boy', 'garment_boy_casual',
    'hair_boy_neat', 'hair_man_modern', 'hair_man_sober',
    'hair_woman_waves', 'hair_woman_half_up', 'hair_woman_sleek_bun',
  ];
  for (const name of expectedMeshes) {
    assert.ok(geos[name]?.attributes?.position?.count > 500, `Expected sculpted 30-bone asset mesh "${name}"`);
    if (name.startsWith('skin_') || name.startsWith('garment_')) {
      assert.ok(geos[name].attributes.aPartMask, `Mesh "${name}" must store zone masks in aPartMask (keeping dielectric vertex-color audits clean)`);
    }
  }

  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  ctrl.syncForCapture(1.2);

  // 1. All 10 Normal Mode residents are real 30-bone sculpted characters (3 draws each = 30 draws total)
  const resGrp = ctrl.life.group.getObjectByName('vlc-life-residents');
  assert.ok(resGrp && resGrp.visible, 'Sculpted Normal Mode residents must be visible at boot');
  assert.equal(ctrl.life.residents.length, 10);
  for (const res of ctrl.life.residents) {
    assert.equal(res.person.bones.length, 30, `${res.id} must have full 30-bone MakeHuman skeleton`);
    assert.equal(res.person.meshes.length, 3, `${res.id} must use exactly 3 SkinnedMeshes (skin+eyes+lashes, garment, hair)`);
    for (const m of res.person.meshes) {
      assert.equal(m.material.shadowSide, THREE.BackSide, `${m.name} must set shadowSide=BackSide for zero mid-ride shadow compiles`);
      assert.ok(Math.abs(m.bindMatrix.elements[0] - res.person.heightScale) < 1e-4, `${m.name} bindMatrix must capture rig heightScale (${res.person.heightScale}) so boys/women render at authentic heights`);
    }
  }
  const schoolboy = ctrl.life.residents.find((r) => r.id === 'arav-schoolboy');
  assert.ok(schoolboy && schoolboy.person.heightScale < 0.86, 'Schoolboy must use authentic youthful heightScale');
  const sbHeadWorld = new THREE.Vector3();
  schoolboy.person.root.updateMatrixWorld(true);
  schoolboy.person.bones[5].getWorldPosition(sbHeadWorld); // head bone
  const sbHeadH = sbHeadWorld.y - schoolboy.person.root.position.y;
  assert.ok(sbHeadH > 1.15 && sbHeadH < 1.48, `Schoolboy head height must reflect youthful scale (~1.30 m), got ${sbHeadH.toFixed(2)} m`);

  // 2. Seated café guests keep shoe soles grounded near paving height (no floor sinking!)
  const seated = ctrl.life.residents.filter((r) => r.role === 'seated');
  assert.equal(seated.length, 2);
  const footWorld = new THREE.Vector3();
  for (const g of seated) {
    g.person.root.updateMatrixWorld(true);
    g.person.bones[16].getWorldPosition(footWorld); // footL
    const groundY = g.person.root.position.y;
    const soleY = footWorld.y - 0.098 * g.person.heightScale;
    assert.ok(Math.abs(soleY - groundY) < 0.055, `Seated guest ${g.id} sole error ${(Math.abs(soleY - groundY) * 100).toFixed(1)} cm exceeds 5.5 cm`);
  }

  // 3. Diwali Mode activates 3-draw/char sculpted family members including cute boys & sober adults
  ctrl.setDiwaliMode(true);
  ctrl.syncForCapture(1.5);
  assert.equal(resGrp.visible, false, 'Normal Mode residents hide cleanly during Diwali Mode');
  assert.equal(ctrl.diwaliAvatars.getActiveCount(), 12);
  let diwMeshes = 0;
  ctrl.diwaliAvatars.group.traverseVisible((o) => { if (o.isSkinnedMesh) diwMeshes++; });
  assert.equal(diwMeshes, 36, '12 active Diwali sculpted avatars must emit exactly 36 draw calls (3 per character)');
  assert.ok(ctrl.diwaliAvatars.avatars.some((a) => a.cfg.skinMesh === 'skin_boy' && a.active), 'Core Diwali family cast must include cute North Indian boys');
  assert.ok(ctrl.diwaliAvatars.avatars.some((a) => a.cfg.garment === 'garment_sober_jacket' && a.active), 'Core Diwali cast must include dignified sober adult blazers');

  // 4. Lake City hero personas get opt-in clean fair North Indian face polish (never touching BP2!)
  for (const av of ctrl.avatars) {
    assert.equal(av.skinMesh.material.userData.__lcNorthIndianFace, true, `Lake City hero ${av.preset} must have North Indian face polish applied`);
  }

  ctrl.setDiwaliMode(false);
  ctrl.dispose();
});

test('Bungalow Lake City Tirumala-12 interiors, 10 royal side/rear windows, Jaisalmer stairs & live multi-theme switching across all bungalows', async () => {
  // 1. Scene exports 7 curated interior themes & 5 customizable groups (leaving Dining & Kitchen untouched)
  assert.equal(cityScene.finishPresets.length, 7, 'Expected 7 full-city interior themes');
  assert.deepEqual(
    cityScene.finishPresets.map((p) => p.id),
    ['curated', 'jaisalmer', 'walnut', 'emerald', 'jade', 'indigo', 'rose'],
  );
  assert.deepEqual(
    cityScene.finishOptions.map((g) => g.id),
    ['g-drawing', 'g-office', 'f-lounge', 'bedrooms', 'villas'],
  );
  for (const grp of cityScene.finishOptions) {
    assert.equal(grp.default, 'curated', `Group ${grp.id} must default to 'curated'`);
    assert.equal(grp.options.length, 7, `Group ${grp.id} must expose all 7 theme choices`);
  }
  // Distinct curated default palettes on Drawing, Office, Family Lounge
  assert.notEqual(cityScene.materials['g-drawing-deep'].color, cityScene.materials['g-office-deep'].color);
  assert.notEqual(cityScene.materials['g-drawing-deep'].color, cityScene.materials['f-lounge-deep'].color);
  assert.notEqual(cityScene.materials['g-office-deep'].color, cityScene.materials['f-lounge-deep'].color);

  // 2. All 10 Villa Aurelia side/rear tall windows have royal antique-gold lotus fanlights; Dining & Kitchen untouched
  const upgradedWins = [
    'g-guest-east', 'g-master-east-1', 'g-master-east-2', 'g-office-east',
    'f-bed3-east-1', 'f-bed3-east-2', 'f-bed4-west-1', 'f-bed4-west-2',
    'f-lounge-rear-1', 'f-lounge-rear-2',
  ];
  for (const wid of upgradedWins) {
    const goldNodes = cityScene.nodes.filter((n) => n.owner === wid && n.material === 'bp2-antique-gold');
    assert.ok(goldNodes.length >= 4, `Window ${wid} must include antique-gold lotus fanlight nodes (got ${goldNodes.length})`);
  }
  for (const untouched of ['g-dining-rear-1', 'g-kitchen-west-1']) {
    const goldNodes = cityScene.nodes.filter((n) => n.owner === untouched && n.material === 'bp2-antique-gold');
    assert.equal(goldNodes.length, 0, `Dining/Kitchen window ${untouched} must remain untouched`);
  }

  // 3. Lake City neighbor bungalows & Villa Cristallo carry Jaisalmer gold steps + live themeSpans surviving draw-merge & quantization
  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);
  const themedMeshes = [];
  for (const root of [ctrl.villas.group, ctrl.staticMerge?.group].filter(Boolean)) {
    root.traverse((o) => {
      if (o.isMesh && o.userData?.themeSpans?.length && o.geometry?.attributes?.color) {
        themedMeshes.push(o);
      }
    });
  }
  assert.ok(themedMeshes.length >= 1, 'Villa themeSpans must survive static draw-merge onto rendered meshes');
  const totalVillaSpans = themedMeshes.reduce((acc, m) => acc + m.userData.themeSpans.filter((s) => s.villaIdx !== undefined).length, 0);
  assert.ok(totalVillaSpans >= 30, `Expected >= 30 live-themed villa interior/drape/cushion spans, got ${totalVillaSpans}`);

  // Confirm Jaisalmer gold stair mesh exists (direct or merged into staticMerge)
  let hasJaisalmer = false;
  for (const root of [ctrl.villas.group, ctrl.staticMerge?.group].filter(Boolean)) {
    root.traverse((o) => {
      if (o.isMesh && (o.name === 'vlc-villas-jaisalmer' || (o.userData?.mergedFrom || []).includes('vlc-villas-jaisalmer'))) {
        hasJaisalmer = true;
      }
    });
  }
  assert.equal(hasJaisalmer, true, 'Jaisalmer gold honey-coloured stair geometry must exist on Lake City villas');

  // Helper to sample first villa theme span's RGB
  const sampleSpanRgb = () => {
    for (const m of themedMeshes) {
      const sp = m.userData.themeSpans.find((s) => s.villaIdx !== undefined && s.role === 'deep');
      if (!sp) continue;
      const c = m.geometry.attributes.color;
      return [c.getX(sp.start), c.getY(sp.start), c.getZ(sp.start)];
    }
    return null;
  };
  const rgbCurated = sampleSpanRgb();
  assert.ok(rgbCurated, 'Must find a deep-upholstery span on Villa Cristallo');

  const nIndigo = ctrl.applyInteriorTheme({ villas: 'indigo' });
  assert.ok(nIndigo >= 30, `applyInteriorTheme('indigo') must update >= 30 spans (got ${nIndigo})`);
  assert.equal(ctrl.villas.activeTheme, 'indigo');
  const rgbIndigo = sampleSpanRgb();
  assert.ok(
    Math.hypot(rgbIndigo[0] - rgbCurated[0], rgbIndigo[1] - rgbCurated[1], rgbIndigo[2] - rgbCurated[2]) > 0.04,
    'Switching villas theme from curated to indigo must visibly change vertex colors',
  );

  ctrl.applyInteriorTheme({ villas: 'rose' });
  assert.equal(ctrl.villas.activeTheme, 'rose');
  const rgbRose = sampleSpanRgb();
  assert.ok(
    Math.hypot(rgbRose[0] - rgbIndigo[0], rgbRose[1] - rgbIndigo[1], rgbRose[2] - rgbIndigo[2]) > 0.08,
    'Switching villas theme from indigo to rose must visibly change vertex colors',
  );

  ctrl.applyInteriorTheme({ villas: 'curated' });
  assert.equal(ctrl.villas.activeTheme, 'curated');
  const rgbBack = sampleSpanRgb();
  assert.ok(
    Math.hypot(rgbBack[0] - rgbCurated[0], rgbBack[1] - rgbCurated[1], rgbBack[2] - rgbCurated[2]) < 0.02,
    'Switching back to curated must restore original curated vertex colors',
  );

  // 4. Verify FloorForgeViewer.prototype.setFinishes updates merged Villa Aurelia _lcSolidGroup (including Uint8 quantized buffers!) & notifies LakeCityController
  const hadWin = 'window' in globalThis;
  const prevWin = globalThis.window;
  if (!globalThis.window) globalThis.window = {};
  let FloorForgeViewer;
  try {
    ({ FloorForgeViewer } = await import('./index.js'));
  } finally {
    if (!hadWin) delete globalThis.window;
    else globalThis.window = prevWin;
  }
  const mockSolidGeo = new THREE.BoxGeometry(1, 1, 1);
  const vCnt = mockSolidGeo.attributes.position.count;
  const u8Col = new Uint8Array(vCnt * 4).fill(255);
  mockSolidGeo.setAttribute('color', new THREE.BufferAttribute(u8Col, 4, true));
  const mockSolidMesh = new THREE.Mesh(mockSolidGeo, new THREE.MeshStandardMaterial({ vertexColors: true }));
  mockSolidMesh.userData.themeSpans = [{ bMat: 'g-drawing-deep', start: 0, count: vCnt }];
  const mockSolidGroup = new THREE.Group();
  mockSolidGroup.add(mockSolidMesh);
  const mockViewer = {
    data: cityScene,
    finishChoices: Object.fromEntries(cityScene.finishOptions.map((g) => [g.id, g.default])),
    meshes: [],
    _lcSolidGroup: mockSolidGroup,
    lakeCity: ctrl,
    clay: false,
    renderer: { shadowMap: { needsUpdate: false } },
    materials: {
      get: (name) => ({ color: new THREE.Color(cityScene.materials[name]?.color || '#cccccc') }),
    },
    applyVisibility() {},
    clearProbes() {},
    finishControls: { sync() {} },
  };
  const okSet = FloorForgeViewer.prototype.setFinishes.call(mockViewer, { 'g-drawing': 'rose', villas: 'emerald' });
  assert.equal(okSet, true, 'Viewer.setFinishes must succeed for valid Lake City themes');
  assert.equal(ctrl.villas.activeTheme, 'emerald', 'Viewer.setFinishes must live-sync LakeCityController villas theme');
  const roseRef = new THREE.Color(cityScene.materials['bp2-rose-deep'].color);
  assert.ok(Math.abs(u8Col[0] / 255 - roseRef.r) < 0.02, 'Merged quantized Uint8 hero solid batch must update red channel live');
  assert.ok(Math.abs(u8Col[1] / 255 - roseRef.g) < 0.02, 'Merged quantized Uint8 hero solid batch must update green channel live');
  assert.ok(Math.abs(u8Col[2] / 255 - roseRef.b) < 0.02, 'Merged quantized Uint8 hero solid batch must update blue channel live');
  mockSolidGeo.dispose();
  mockSolidMesh.material.dispose();

  ctrl.dispose();
});

test('Four user-approved showcase villas (Grand 40x60, Villa Azure Coastal, Villa Aurelia, Bungalow Part 2), hero grass culling, sliced prewarm & tab pause', async () => {
  const expectedSlugs = [
    'grand-40x60-duplex',
    'coastal-mediterranean-villa',
    'villa-aurelia',
    'bungalow-part-2',
  ];
  assert.ok(spec.showcaseVillas?.villas, 'spec.showcaseVillas.villas must be embedded');
  assert.equal(spec.showcaseVillas.villas['my-desired-home'], undefined, 'Unapproved my-desired-home must be excluded');
  for (const slug of expectedSlugs) {
    assert.ok(spec.villas.some((v) => v.showcaseId === slug), `Showcase house '${slug}' must be placed in spec.villas`);
    const entry = spec.showcaseVillas.villas[slug];
    assert.ok(entry && entry.tris > 5000 && entry.binZlibB64?.length > 1000, `Showcase house '${slug}' must have non-empty compressed mesh payload`);
    assert.ok(entry.boundary?.tris >= 600 && entry.boundary?.binZlibB64?.length > 200, `Showcase house '${slug}' must include separate boundary wall payload`);
  }

  const viewer = makeStubViewer(cityScene);
  const ctrl = new LakeCityController(viewer, spec);

  // 1. Verify showcase glass railings, courtyard pool water & finite non-NaN villa geometry + draw budget
  let hasRailGlass = false, hasPoolWater = false, hasCobalt = false, hasHedge = false;
  let totalVillaVerts = 0;
  for (const root of [ctrl.villas.group, ctrl.staticMerge?.group].filter(Boolean)) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      const mergedFrom = o.userData?.mergedFrom || [];
      const names = [o.name, ...mergedFrom];
      if (names.includes('vlc-villas-railGlass')) hasRailGlass = true;
      if (names.includes('vlc-villas-poolWater')) hasPoolWater = true;
      if (names.includes('vlc-villas-cobalt')) hasCobalt = true;
      if (names.includes('vlc-villas-hedge')) hasHedge = true;
      if (names.some((n) => n.startsWith('vlc-villas-'))) {
        const pos = o.geometry.attributes.position;
        totalVillaVerts += pos.count;
        for (let i = 0; i < Math.min(pos.count, 100); i++) {
          assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
            `Non-finite position in ${o.name}`);
        }
      }
    });
  }
  assert.equal(hasRailGlass, true, 'Showcase balconies/sky-terraces must emit vlc-villas-railGlass');
  assert.equal(hasPoolWater, true, 'Villa Azure Coastal & Grand 40x60 pools must emit vlc-villas-poolWater');
  assert.equal(hasCobalt, true, 'Villa Azure Coastal cobalt shutters/tiles must emit vlc-villas-cobalt');
  assert.equal(hasHedge, true, 'Ornamental Italian boxwood terrace borders must emit vlc-villas-hedge');
  assert.ok(totalVillaVerts > 150000, `Expected >150k villa vertices with 4 approved showcase houses, got ${totalVillaVerts}`);

  // Draw calls in default daytime view must stay well within budget (< 250)
  let visibleDraws = 0;
  ctrl.group.traverse((o) => {
    if (!o.isMesh && !o.isPoints && !o.isLine) return;
    let p = o;
    while (p) { if (!p.visible) return; p = p.parent; }
    visibleDraws++;
  });
  assert.ok(visibleDraws < 245, `Default visible Lake City draw calls (${visibleDraws}) must stay < 245`);

  // 2. Sliced prewarm in simulated browser env compiles core synchronously, completes async slices & restores visibility
  let compileCount = 0;
  let renderCount = 0;
  let curRT = null;
  viewer.renderer = {
    shadowMap: { autoUpdate: true, needsUpdate: false },
    getRenderTarget: () => curRT,
    setRenderTarget: (rt) => { curRT = rt; },
    compile: () => { compileCount++; },
    render: () => { renderCount++; },
  };
  const hadWin = 'window' in globalThis;
  const prevWin = globalThis.window;
  globalThis.window = {};
  try {
    const p = ctrl.prewarmShadersSliced();
    assert.ok(compileCount >= 1 && renderCount >= 1, 'Core pass of prewarmShadersSliced must run synchronously');
    const syncCompiles = compileCount;
    await p;
    assert.ok(compileCount > syncCompiles, 'Async background slices of prewarmShadersSliced must compile optional layers');
    assert.equal(curRT, null, 'prewarmShadersSliced must restore renderTarget to null');
    assert.equal(ctrl.diwali.group.visible, false, 'prewarmShadersSliced must restore Diwali visibility');
    assert.equal(ctrl.diwaliAvatars.group.visible, false, 'prewarmShadersSliced must restore Diwali avatars visibility');
    assert.equal(ctrl.winterChristmas.group.visible, false, 'prewarmShadersSliced must restore Winter Christmas visibility');

    // Edge case: disposing mid-sliced-prewarm must settle cleanly without throwing
    const ctrl2 = new LakeCityController(viewer, spec);
    const p2 = ctrl2.prewarmShadersSliced();
    ctrl2.dispose();
    await p2;
  } finally {
    if (!hadWin) delete globalThis.window;
    else globalThis.window = prevWin;
  }

  // 3. Hero grass.js distance culling hides mesh when camera is distant and reveals when near
  const { buildLawn } = await import('./grass.js');
  const grassMesh = buildLawn([{
    polygon: [[-5, -5], [5, -5], [5, 5], [-5, 5]],
    z: -0.6,
    heightScale: 1,
  }], 0.2, { ffTime: { value: 0 }, ffWind: { value: 1 } }, '#5b7a36');
  assert.ok(grassMesh, 'buildLawn must build lawn mesh');
  grassMesh.userData.update({ position: new THREE.Vector3(0, 1.6, 0) });
  assert.equal(grassMesh.visible, true, 'Hero grass must be visible near the lawn');
  grassMesh.userData.update({ position: new THREE.Vector3(120, 40, 120) });
  assert.equal(grassMesh.visible, false, 'Hero grass must cull itself when camera is far away');
  grassMesh.geometry.dispose();
  grassMesh.material.dispose();

  // 4. FloorForgeViewer.prototype.tick skips render when _tabPaused is true
  const hadWin2 = 'window' in globalThis;
  const prevWin2 = globalThis.window;
  if (!globalThis.window) globalThis.window = {};
  let FloorForgeViewer;
  try {
    ({ FloorForgeViewer } = await import('./index.js'));
  } finally {
    if (!hadWin2) delete globalThis.window;
    else globalThis.window = prevWin2;
  }
  let tickedRender = 0;
  const fakeTickViewer = {
    disposed: false,
    data: {},
    paused: false,
    _tabPaused: true,
    dirty: true,
    composer: { render: () => { tickedRender++; } },
    last: 0,
    time: 0,
    frames: 0,
  };
  const prevRAF = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 0;
  try {
    FloorForgeViewer.prototype.tick.call(fakeTickViewer, 16);
    assert.equal(tickedRender, 0, 'tick() must not render when _tabPaused is true');
    fakeTickViewer._tabPaused = false;
    fakeTickViewer._sceneLoading = true;
    FloorForgeViewer.prototype.tick.call(fakeTickViewer, 32);
    assert.equal(tickedRender, 0, 'tick() must not render while _sceneLoading is true during setSceneAsync()');
  } finally {
    globalThis.requestAnimationFrame = prevRAF;
  }

  ctrl.dispose();
});

test('Review regressions: prewarmShadersSliced race safety, resolveAssetsBase at Studio root, createAsync + abort, TextureSynth.clearCache, skeleton disposal & single-pass terrain parity', async () => {
  const spec = cityScene.lakeCityWorld;
  const viewer = makeStubViewer(cityScene);

  // 1. Single-pass sampleTerrainVertex must match heightAt bit-for-bit across all water & land biomes
  const { createTerrainSampler } = await import('./lake-city/terrain.js');
  const sampler = createTerrainSampler(spec);
  const vOut = {};
  for (let y = -320; y <= 220; y += 30) {
    for (let x = -340; x <= 340; x += 30) {
      const zRef = sampler.heightAt(x, y);
      sampler.sampleTerrainVertex(x, y, vOut);
      assert.equal(vOut.z, zRef, `sampleTerrainVertex diverged from heightAt at (${x},${y})`);
    }
  }

  // 2. resolveAssetsBase works in Studio root '/', /samples/..., editable /builds/<id>/, /demo/, standalone /preview.html, and LakeCityAssetPack.load() fallback!
  const { resolveAssetsBase, LakeCityAssetPack } = await import('./lake-city/assets.js');
  const hadWin = 'window' in globalThis;
  const prevWin = globalThis.window;
  const prevFetch = globalThis.fetch;
  globalThis.window = {
    location: { protocol: 'http:', href: 'http://127.0.0.1:8765/', origin: 'http://127.0.0.1:8765', pathname: '/' },
  };
  try {
    assert.equal(
      resolveAssetsBase({ assetsBase: 'assets', slug: 'bungalow-lake-city' }, { sceneBaseUrl: '/samples/bungalow-lake-city/' }),
      'http://127.0.0.1:8765/samples/bungalow-lake-city/assets',
    );
    assert.equal(
      resolveAssetsBase({ assetsBase: 'assets', slug: 'bungalow-lake-city' }, null),
      'http://127.0.0.1:8765/samples/bungalow-lake-city/assets',
    );
    // Editable /builds/<id>/ and /demo/ copies must route directly to /samples/<slug>/assets (zero 404s, KTX2 active!)
    assert.equal(
      resolveAssetsBase({ assetsBase: 'assets', slug: 'bungalow-lake-city' }, { sceneBaseUrl: '/builds/0123456789abcdef01234567/' }),
      'http://127.0.0.1:8765/samples/bungalow-lake-city/assets',
    );
    assert.equal(
      resolveAssetsBase({ assetsBase: 'assets', slug: 'bungalow-lake-city' }, { sceneBaseUrl: '/demo/' }),
      'http://127.0.0.1:8765/samples/bungalow-lake-city/assets',
    );
    globalThis.window.location = {
      protocol: 'http:',
      href: 'http://127.0.0.1:8765/builds/0123456789abcdef01234567/preview.html',
      origin: 'http://127.0.0.1:8765',
      pathname: '/builds/0123456789abcdef01234567/preview.html',
    };
    assert.equal(
      resolveAssetsBase({ assetsBase: 'assets', slug: 'bungalow-lake-city' }, null),
      'http://127.0.0.1:8765/samples/bungalow-lake-city/assets',
    );
    // Standalone HTTP server serving preview.html at root keeps relative /assets
    globalThis.window.location = {
      protocol: 'http:',
      href: 'http://127.0.0.1:41234/preview.html',
      origin: 'http://127.0.0.1:41234',
      pathname: '/preview.html',
    };
    assert.equal(
      resolveAssetsBase({ assetsBase: 'assets', slug: 'bungalow-lake-city' }, null),
      'http://127.0.0.1:41234/assets',
    );
    // Fallback in LakeCityAssetPack.load(): a variant subfolder missing its own assets/ falls back to /samples/<slug>/assets
    const fetchedUrls = [];
    globalThis.fetch = async (url) => {
      fetchedUrls.push(String(url));
      if (String(url) === 'http://127.0.0.1:8765/samples/bungalow-lake-city/assets/manifest.json') {
        return { ok: true, json: async () => ({ schema: 'vlc.assets/1' }) };
      }
      return { ok: false, status: 404 };
    };
    globalThis.window.location = {
      protocol: 'http:',
      href: 'http://127.0.0.1:8765/',
      origin: 'http://127.0.0.1:8765',
      pathname: '/',
    };
    const fbPack = new LakeCityAssetPack(
      { sceneBaseUrl: '/samples/bungalow-lake-city/variants/B/', dirty: false },
      { assetsBase: 'assets', slug: 'bungalow-lake-city' },
    );
    const fbRes = await fbPack.load();
    assert.equal(fbRes.mode, 'http-hybrid', 'Variant subfolder missing local assets must fall back to published sample assets');
    assert.equal(fbPack.baseUrl, 'http://127.0.0.1:8765/samples/bungalow-lake-city/assets');
    assert.deepEqual(fetchedUrls, [
      'http://127.0.0.1:8765/samples/bungalow-lake-city/variants/B/assets/manifest.json',
      'http://127.0.0.1:8765/samples/bungalow-lake-city/assets/manifest.json',
    ]);
    fbPack.dispose();
  } finally {
    globalThis.fetch = prevFetch;
    if (!hadWin) delete globalThis.window;
    else globalThis.window = prevWin;
  }

  // 3. LakeCityController.createAsync yields across phases & handles mid-build abort cleanly
  const abortedProgress = [];
  const abortedCtrl = await LakeCityController.createAsync(viewer, spec, {
    onProgress: (label) => abortedProgress.push(label),
    yieldFn: () => Promise.resolve(),
    isAborted: () => abortedProgress.length >= 2,
  });
  assert.equal(abortedCtrl, null, 'createAsync must return null cleanly when aborted mid-build');
  assert.equal(abortedProgress.length, 2);

  const phasesSeen = [];
  const ctrl = await LakeCityController.createAsync(viewer, spec, {
    onProgress: (label) => phasesSeen.push(label),
    yieldFn: () => Promise.resolve(),
  });
  assert.ok(ctrl instanceof LakeCityController, 'createAsync must build a full LakeCityController');
  assert.ok(phasesSeen.length >= 6, `Expected >= 6 yielded build phases, got ${phasesSeen.length}`);

  // 4. prewarmShadersSliced race safety & ghost-shadow invalidation:
  //    (a) user toggling Diwali & Winter Snow mid-prewarm keeps them ON!
  //    (b) Slice 2 avatar shadow render re-sets renderer.shadowMap.needsUpdate = true after hiding avatars!
  let curRT = null;
  let shadowRenders = 0;
  viewer.renderer = {
    shadowMap: { autoUpdate: false, needsUpdate: false },
    getRenderTarget: () => curRT,
    setRenderTarget: (rt) => { curRT = rt; },
    compile: () => {},
    render: () => {
      if (viewer.renderer.shadowMap.needsUpdate) {
        shadowRenders++;
        viewer.renderer.shadowMap.needsUpdate = false;
      }
    },
  };
  const hadWin2 = 'window' in globalThis;
  const prevWin2 = globalThis.window;
  globalThis.window = {};
  try {
    const prewarmPromise = ctrl.prewarmShadersSliced();
    ctrl.setDiwaliMode(true);
    ctrl.setWinterSnowCityMode(true, { instant: true });
    await prewarmPromise;
    assert.equal(ctrl.diwali.group.visible, true, 'User-enabled Diwali must stay visible after prewarmShadersSliced finishes');
    assert.equal(ctrl.winterChristmas.group.visible, true, 'User-enabled Winter Snow must stay visible after prewarmShadersSliced finishes');
    assert.ok(shadowRenders >= 2, 'Expected both core pass and Slice 2 avatar pass to render shadows');
    assert.equal(viewer.renderer.shadowMap.needsUpdate, true, 'Slice 2 must invalidate shadowMap.needsUpdate after hiding prewarmed avatars');
  } finally {
    if (!hadWin2) delete globalThis.window;
    else globalThis.window = prevWin2;
  }

  // 4b. No forest tree trunk may spawn inside ANY neighbor/showcase villa footprint!
  const { buildForest } = await import('./lake-city/forest.js');
  const stubVegMat = new THREE.MeshStandardMaterial();
  const forestCheck = buildForest(
    { q: { veg: 1.0 }, synth: null, vegetation: { materials: true, uniforms: {}, partMaterial: () => stubVegMat } },
    spec,
    sampler,
    ctrl.villas?.villaPlants || [],
  );
  assert.ok(forestCheck.trees.length >= 200, `Expected >= 200 forest trees audited, got ${forestCheck.trees.length}`);
  for (const v of spec.villas) {
    const [cx, cy] = v.center;
    const hw = v.size[0] * 0.5, hd = v.size[1] * 0.5;
    const c = Math.cos(-(v.yaw || 0)), s = Math.sin(-(v.yaw || 0));
    for (const t of forestCheck.trees) {
      const dx = t.x - cx, dy = (-t.z) - cy;
      const lu = dx * c - dy * s, lv = dx * s + dy * c;
      assert.ok(
        !(Math.abs(lu) < hw && Math.abs(lv) < hd),
        `Forest tree (${t.species} at [${t.x.toFixed(1)}, ${(-t.z).toFixed(1)}]) spawns inside villa ${v.id}`,
      );
    }
  }
  forestCheck.dispose();
  stubVegMat.dispose();

  // 4c. FloorForgeViewer.prototype.setSceneAsync honours shouldAbort() immediately between yielded sub-steps
  const hadWin3 = 'window' in globalThis;
  const prevWin3 = globalThis.window;
  if (!globalThis.window) globalThis.window = {};
  let FloorForgeViewerRef;
  try {
    ({ FloorForgeViewer: FloorForgeViewerRef } = await import('./index.js'));
  } finally {
    if (!hadWin3) delete globalThis.window;
    else globalThis.window = prevWin3;
  }
  let abortFlag = false;
  const stepsHit = [];
  const fakeAsyncV = {
    disposed: false,
    _sceneLoadSeq: 0,
    _sceneLoading: false,
    _sceneStepPrepare: () => { stepsHit.push('prepare'); return { isLC: true }; },
    _sceneStepHeroVegetation: () => { stepsHit.push('veg'); abortFlag = true; },
    _sceneStepHeroWalkerAndOpenings: () => { stepsHit.push('walker'); },
    _sceneStepHeroSolidBatch: () => { stepsHit.push('solid'); },
    _sceneStepFinalize: () => { stepsHit.push('finalize'); },
  };
  const appliedAborted = await FloorForgeViewerRef.prototype.setSceneAsync.call(
    fakeAsyncV,
    { nodes: [] },
    null,
    { shouldAbort: () => abortFlag },
  );
  assert.equal(appliedAborted, false, 'setSceneAsync must return false when shouldAbort flips true');
  assert.deepEqual(stepsHit, ['prepare', 'veg'], 'setSceneAsync must stop right after the step where shouldAbort became true');
  assert.equal(fakeAsyncV._sceneLoading, false, 'setSceneAsync must clear _sceneLoading on shouldAbort');

  // 5. SkinnedMesh skeleton.dispose() runs during LakeCityController.dispose() (prevents +12 boneTexture leaks/reload!)
  let skelDisposed = 0;
  const seenSkels = new Set();
  for (const root of [ctrl.life.group, ctrl.diwaliAvatars.group, ...ctrl.avatars.map((a) => a.group)]) {
    root.traverse((o) => {
      if (o.isSkinnedMesh && o.skeleton && !seenSkels.has(o.skeleton)) {
        seenSkels.add(o.skeleton);
        const orig = o.skeleton.dispose.bind(o.skeleton);
        o.skeleton.dispose = () => { skelDisposed++; orig(); };
      }
    });
  }
  assert.ok(seenSkels.size >= 12, `Expected >= 12 skinned skeletons across avatars & residents, got ${seenSkels.size}`);
  ctrl.dispose();
  assert.equal(skelDisposed, seenSkels.size, `Every SkinnedMesh skeleton (${seenSkels.size}) must be disposed on dispose(), got ${skelDisposed}`);

  // 6. TextureSynth.clearCache() disposes all render targets while preserving compiled shader programs
  const { TextureSynth } = await import('./textures.js');
  let rtDisposed = 0;
  const fakeSynth = Object.create(TextureSynth.prototype);
  fakeSynth.targets = [{ dispose: () => { rtDisposed++; } }, { dispose: () => { rtDisposed++; } }];
  fakeSynth.owners = new Map([['t1', {}]]);
  fakeSynth.recipes = new Map([['t1', {}]]);
  fakeSynth.cache = new Map([['k1', { map: 't1' }]]);
  fakeSynth.programs = new Map([['stone', { keep: true }]]);
  fakeSynth.clearCache();
  assert.equal(rtDisposed, 2);
  assert.equal(fakeSynth.targets.length, 0);
  assert.equal(fakeSynth.cache.size, 0);
  assert.equal(fakeSynth.owners.size, 0);
  assert.equal(fakeSynth.recipes.size, 0);
  assert.equal(fakeSynth.programs.size, 1, 'clearCache must preserve compiled synth shader programs');
});

test('Full 3D Walk-In Showcase Villas: SE lakeside row, center-open vs outside-boundary walls, open gates, multi-floor BVH, indoor lights & LRU disposal', () => {
  const viewer = makeStubViewer(cityScene);
  const dummyGeo = new THREE.PlaneGeometry(1, 1);
  dummyGeo.rotateX(-Math.PI / 2);
  dummyGeo.translate(0, -999, 0);
  viewer.walker = new Walker(dummyGeo, new THREE.Box3(new THREE.Vector3(-200, -5, -200), new THREE.Vector3(200, 25, 200)));
  const ctrl = new LakeCityController(viewer, spec);

  // 1. All 9 approved showcase placements (including 3 SE lakeside row + SW Bungalow Part 2 + West Lakefront) are walk-in
  const pls = ctrl.villas.showcasePlacements || [];
  assert.equal(pls.length, 9, `Expected 9 walk-in showcase villa placements, got ${pls.length}`);
  const expectedBoundaryIds = ['v-se-lake-azure', 'v-se-lake-aurelia', 'v-se-lake-grand', 'v-south-lake', 'v-alpine-nw', 'v-west-lake', 'v-back-west'];
  const expectedCenterOpenIds = ['v-santorini-crest', 'v-back-east'];
  for (const id of [...expectedBoundaryIds, ...expectedCenterOpenIds]) {
    const pl = pls.find((p) => p.id === id);
    assert.ok(pl, `Missing walk-in placement ${id}`);
    assert.equal(pl.ownBoundary, expectedBoundaryIds.includes(id), `${id} ownBoundary mismatch`);
  }
  // 1b. All 3 source-backed showcase compound walls (Grand 40x60, Villa Azure Coastal, Villa Aurelia) must be fresh source-baked
  for (const slug of ['grand-40x60-duplex', 'coastal-mediterranean-villa', 'villa-aurelia']) {
    const entry = spec.showcaseVillas?.villas?.[slug];
    assert.equal(entry?.boundary?.sourceBaked, true, `${slug} compound boundary must have sourceBaked === true`);
  }
  // Translucent lake-view glass mesh is emitted for walk-in showcase windows
  assert.ok(
    ctrl.villas.group.getObjectByName('vlc-villas-showcaseGlass') || ctrl.staticMerge?.group?.getObjectByName('vlc-villas-showcaseGlass'),
    'Expected translucent vlc-villas-showcaseGlass for showcase villa windows',
  );

  // 2. Zero showcase BVHs mounted before approaching (zero boot cost!)
  assert.equal(pls.filter((p) => p.bvh).length, 0, 'Showcase BVHs must load lazily on approach, not at boot');

  // 3. Test real Walker floor grounding on G, F1, and Upper/Roof Terrace across ALL 4 approved house models
  const testIds = ['v-se-lake-azure', 'v-se-lake-aurelia', 'v-se-lake-grand', 'v-alpine-nw'];
  for (const id of testIds) {
    const pl = pls.find((p) => p.id === id);
    const anchor = new THREE.Vector3(pl.cx, pl.zGround + 1.0, -pl.cy);
    ctrl._syncShowcaseWalkIn(anchor);
    assert.ok(pl.bvh, `${id} walkable BVH must mount on approach`);
    assert.ok(viewer.walker.optionalBVHs.includes(pl.bvh), `${id} BVH must register on viewer.walker.optionalBVHs`);
    // Outside/new placement BVH must include BOTH house collider + compound boundary wall collider
    const expectedVerts = pl.entry.collider.icount + pl.entry.boundary.collider.icount;
    assert.equal(pl.bvhGeo.attributes.position.count, expectedVerts, `${id} BVH must include compound boundary wall triangles`);

    for (const wf of pl.walkFloors) {
      const [lu, lv, lw] = wf.pos;
      const wx = pl.cx + lu * pl.cosY - lv * pl.sinY;
      const wy = pl.cy + lu * pl.sinY + lv * pl.cosY;
      const wz = pl.zGround + lw;
      const g = viewer.walker.groundHeight(new THREE.Vector3(wx, wz + 0.05, -wy), 0.8);
      assert.ok(g !== null && Math.abs(g - wz) < 0.45,
        `${id} floor ${wf.floor} (${wf.roomId}) expected solid walkable floor near ${wz.toFixed(2)}, got ${g}`);
    }
  }

  // 3b. Center-row showcase villa (v-santorini-crest) must have ZERO boundary wall triangles in its BVH,
  //     while outside-row Villa Azure (v-se-lake-azure) blocks solid boundary wall and leaves open pedestrian gate passable!
  const centerGrand = pls.find((p) => p.id === 'v-santorini-crest');
  ctrl._syncShowcaseWalkIn(new THREE.Vector3(centerGrand.cx, centerGrand.zGround + 1.0, -centerGrand.cy));
  assert.equal(centerGrand.bvhGeo.attributes.position.count, centerGrand.entry.collider.icount,
    'Center-row villa BVH must NOT contain compound boundary wall triangles');

  const azure = pls.find((p) => p.id === 'v-se-lake-azure');
  ctrl._syncShowcaseWalkIn(new THREE.Vector3(azure.cx, azure.zGround + 1.0, -azure.cy));
  const toWorld = (pl, [lu, lv, lw]) => new THREE.Vector3(
    pl.cx + lu * pl.cosY - lv * pl.sinY,
    pl.zGround + lw,
    -(pl.cy + lu * pl.sinY + lv * pl.cosY),
  );
  const bvhMesh = new THREE.Mesh(azure.bvhGeo, new THREE.MeshBasicMaterial());
  const ray = new THREE.Raycaster();
  // Ray aimed at solid front wall panel (u=0.40, outside v=-14.0 -> inside v=-10.0, z=0.80) MUST hit front boundary wall!
  const wallFrom = toWorld(azure, [0.40, -14.0, 0.80]);
  const wallTo = toWorld(azure, [0.40, -10.0, 0.80]);
  ray.set(wallFrom, wallTo.clone().sub(wallFrom).normalize());
  ray.far = 3.5;
  const wallHits = ray.intersectObject(bvhMesh, false);
  assert.ok(wallHits.length > 0 && wallHits[0].distance < 2.5, 'Solid front compound wall of Villa Azure must block walk-through');
  // Ray aimed straight through open pedestrian gate (u=3.06, v=-14.0 -> -10.0, z=0.80) MUST pass freely!
  const gateFrom = toWorld(azure, [3.06, -14.0, 0.80]);
  const gateTo = toWorld(azure, [3.06, -10.0, 0.80]);
  ray.set(gateFrom, gateTo.clone().sub(gateFrom).normalize());
  ray.far = 3.5;
  const gateHits = ray.intersectObject(bvhMesh, false);
  assert.equal(gateHits.length, 0, 'Open pedestrian gate of Villa Azure compound wall must stay completely clear for walk-in');
  bvhMesh.material.dispose();

  // 3c. Every boundary-equipped showcase villa must have a recessed ground plinth skirt (min[2] <= -0.40),
  //     smooth walk-in gate steps/ramps from the boulevard right through every open gate (including sloped
  //     hillside v-back-west and Villa Aurelia main gate!), real continuous Walker.update() walk-in/walk-out,
  //     and unobstructed front gate access (zero Lugano tulip bed obstacles blocking v-west-lake gates).
  for (const id of expectedBoundaryIds) {
    const pl = pls.find((p) => p.id === id);
    assert.ok(pl.entry.boundary.min[2] <= -0.40, `${id} boundary pack must extend <= -0.40 m below ground to prevent slope floating`);
    ctrl._syncShowcaseWalkIn(new THREE.Vector3(pl.cx, pl.zGround + 1.0, -pl.cy));
    const walkStartDv = id === 'v-back-west' ? -5.0 : id === 'v-west-lake' ? -5.0 : -2.6;
    for (const [gu0, gu1, gv] of (pl.entry.boundary.gateOpenings || [])) {
      const gMid = (gu0 + gu1) * 0.5;
      let prevH = null;
      let maxStep = 0;
      for (let dv = walkStartDv; dv <= 1.8; dv += 0.25) {
        const pt = toWorld(pl, [gMid, gv + dv, 0]);
        pt.y = prevH !== null ? (pl.zGround + prevH) : (ctrl.sampler.landHeight(pt.x, -pt.z) + 0.06);
        const gh = viewer.walker.groundHeight(pt, 2.0);
        const hVal = gh !== null ? (gh - pl.zGround) : (ctrl.sampler.landHeight(pt.x, -pt.z) - pl.zGround);
        if (prevH !== null) maxStep = Math.max(maxStep, Math.abs(hVal - prevH));
        prevH = hVal;
      }
      assert.ok(maxStep <= 0.22, `${id} open gate [${gu0},${gu1}] must step smoothly from boulevard through gate (<= 0.22 m), got ${maxStep.toFixed(2)} m`);

      // Real continuous Walker.update() walk-in from boulevard/promenade right through the open gate into the yard!
      const pStart = toWorld(pl, [gMid, gv + walkStartDv, 0]);
      pStart.y = ctrl.sampler.landHeight(pStart.x, -pStart.z) + 0.08;
      viewer.walker.teleport(pStart, pl.yaw || 0, 0);
      let maxDvIn = walkStartDv;
      let maxWalkStep = 0;
      let prevY = viewer.walker.position.y;
      for (let s = 0; s < 320; s++) {
        viewer.walker.update(1 / 60, { forward: 1, strafe: 0, turn: 0, run: false, crouch: false, jump: false });
        maxWalkStep = Math.max(maxWalkStep, Math.abs(viewer.walker.position.y - prevY));
        prevY = viewer.walker.position.y;
        const dx = viewer.walker.position.x - pl.cx;
        const dy = (-viewer.walker.position.z) - pl.cy;
        const lv = -dx * pl.sinY + dy * pl.cosY;
        if (lv - gv > maxDvIn) maxDvIn = lv - gv;
        if (lv - gv >= 2.0) break;
      }
      assert.ok(maxDvIn >= 2.0, `${id} open gate [${gu0},${gu1}] blocked continuous Walker walk-in from boulevard (reached dv=${maxDvIn.toFixed(2)} m)`);
      assert.ok(maxWalkStep <= 0.22, `${id} open gate [${gu0},${gu1}] Walker vertical jump exceeded 0.22 m (${maxWalkStep.toFixed(3)} m)`);

      // For sloped hillside v-back-west, also verify smooth continuous Walker walk-out back down to the boulevard
      // AND verify the exact walkable apron surface hugs the rendered hillside mesh cleanly (never < +3 cm grass
      // poke-through, never > +27 cm blocky raised concrete box!).
      if (id === 'v-back-west') {
        const downRay = new THREE.Ray();
        for (let dv = -4.2; dv <= -0.1; dv += 0.25) {
          const pCheck = toWorld(pl, [gMid, gv + dv, 0]);
          const meshZ = ctrl.sampler.terrainMeshHeight(pCheck.x, -pCheck.z);
          downRay.origin.set(pCheck.x, meshZ + 3.0, pCheck.z);
          downRay.direction.set(0, -1, 0);
          const hit = ctrl.walkBVH.raycastFirst(downRay, THREE.DoubleSide);
          assert.ok(hit, `v-back-west apron missing walkable surface at dv=${dv.toFixed(2)}`);
          const clearance = hit.point.y - meshZ;
          assert.ok(
            clearance >= 0.03 && clearance <= 0.27,
            `v-back-west gate [${gu0},${gu1}] apron clearance at dv=${dv.toFixed(2)} must hug hillside [0.03..0.27 m], got ${clearance.toFixed(3)} m`,
          );
        }
        // Pedestrian gate must bridge cleanly behind the piers into the front arrival steps with ZERO -15 cm trench dip!
        if ((gu1 - gu0) < 2.10) {
          for (const dvIn of [0.24, 0.30, 0.35]) {
            const pIn = toWorld(pl, [gMid, gv + dvIn, 0]);
            downRay.origin.set(pIn.x, pl.zGround + 2.0, pIn.z);
            downRay.direction.set(0, -1, 0);
            const hitIn = ctrl.walkBVH.raycastFirst(downRay, THREE.DoubleSide);
            assert.ok(hitIn, `v-back-west pedestrian threshold landing missing at dv=+${dvIn.toFixed(2)}`);
            const relZ = hitIn.point.y - pl.zGround;
            assert.ok(
              relZ >= 0.02 && relZ <= 0.08,
              `v-back-west pedestrian threshold at dv=+${dvIn.toFixed(2)} must bridge cleanly at +0.02..+0.08 m (no trench dip), got ${relZ.toFixed(3)} m`,
            );
          }
        }
        viewer.walker.yaw = (pl.yaw || 0) + Math.PI;
        let minDvOut = maxDvIn;
        let maxOutStep = 0;
        let prevOutY = viewer.walker.position.y;
        for (let s = 0; s < 320; s++) {
          viewer.walker.update(1 / 60, { forward: 1, strafe: 0, turn: 0, run: false, crouch: false, jump: false });
          maxOutStep = Math.max(maxOutStep, Math.abs(viewer.walker.position.y - prevOutY));
          prevOutY = viewer.walker.position.y;
          const dx = viewer.walker.position.x - pl.cx;
          const dy = (-viewer.walker.position.z) - pl.cy;
          const lv = -dx * pl.sinY + dy * pl.cosY;
          if (lv - gv < minDvOut) minDvOut = lv - gv;
          if (lv - gv <= walkStartDv + 0.2) break;
        }
        assert.ok(minDvOut <= walkStartDv + 0.2, `v-back-west gate [${gu0},${gu1}] blocked Walker walk-out to boulevard (reached dv=${minDvOut.toFixed(2)} m)`);
        assert.ok(maxOutStep <= 0.22, `v-back-west gate [${gu0},${gu1}] walk-out vertical drop exceeded 0.22 m (${maxOutStep.toFixed(3)} m)`);
      }
    }
  }
  // 3c-ii. Zero 3D meadow grass or path verge grass tufts poking through paved gate aprons/ramps,
  //        and zero raised limestone lip blade cutting across the v-back-west terracotta driveway ramp toe/sill!
  const apronExcl = ctrl.villas?.apronExclusions || [];
  assert.ok(apronExcl.length >= 14, `Expected >= 14 gate apron grass exclusions across 7 bounded villas, got ${apronExcl.length}`);
  let grassInsideApron = 0;
  for (const [gx, gy] of (ctrl.meadowGrass?.clumps || [])) {
    for (const ob of apronExcl) {
      const y = -(ob.yaw || 0);
      const dx = gx - ob.cx, dy = gy - ob.cy;
      const lx = dx * Math.cos(y) - dy * Math.sin(y);
      const ly = dx * Math.sin(y) + dy * Math.cos(y);
      if (Math.abs(lx) < ob.hx && Math.abs(ly) < ob.hy) {
        grassInsideApron++;
        break;
      }
    }
  }
  assert.equal(grassInsideApron, 0, `3D meadow grass must never poke through paved gate aprons/ramps, found ${grassInsideApron}`);
  // Verify NO path verge grass tuft (vlc-paths-edge-tufts) sits inside v-back-west's driveway ramp footprint!
  const backWest = pls.find((p) => p.id === 'v-back-west');
  const bwDriveGate = backWest.entry.boundary.gateOpenings.find(([u0, u1]) => (u1 - u0) > 2.0);
  assert.ok(bwDriveGate, 'Expected wide driveway gate on v-back-west');
  const bwDriveU0 = bwDriveGate[0] + 0.10;
  const bwDriveU1 = bwDriveGate[1] - 0.10;
  const tuftMesh = ctrl.paths.group.getObjectByName('vlc-paths-edge-tufts');
  assert.ok(tuftMesh && tuftMesh.geometry?.attributes?.position, 'Expected vlc-paths-edge-tufts mesh');
  let vergeTuftOnDrive = 0;
  {
    const pos = tuftMesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i), wy = -pos.getZ(i);
      const lu = wx - backWest.cx, lv = wy - backWest.cy;
      if (lu > bwDriveU0 && lu < bwDriveU1 && lv > bwDriveGate[2] - 4.4 && lv < bwDriveGate[2] + 0.2) {
        vergeTuftOnDrive++;
      }
    }
  }
  assert.equal(vergeTuftOnDrive, 0, `Path verge grass tufts must not poke through v-back-west driveway ramp, found ${vergeTuftOnDrive} verts`);
  // Verify NO merged static limestone end-cap triangle bridges across the terracotta paver interior [uIL, uIR] of v-back-west driveway ramp
  let staticMeshCount = 0;
  let limeBridgeOnDrive = 0;
  const checkMeshForBridge = (m) => {
    if (!m.isMesh || !m.geometry?.attributes?.position) return;
    if (m.name === 'vlc-villas-paver') return;
    const pos = m.geometry.attributes.position;
    const idx = m.geometry.index;
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    staticMeshCount++;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      const u0 = pos.getX(i0) - backWest.cx, u1 = pos.getX(i1) - backWest.cx, u2 = pos.getX(i2) - backWest.cx;
      const v0 = (-pos.getZ(i0)) - backWest.cy, v1 = (-pos.getZ(i1)) - backWest.cy, v2 = (-pos.getZ(i2)) - backWest.cy;
      const zMax = Math.max(pos.getY(i0), pos.getY(i1), pos.getY(i2)) - backWest.zGround;
      const vMid = (v0 + v1 + v2) / 3;
      const minU = Math.min(u0, u1, u2), maxU = Math.max(u0, u1, u2);
      const bridgesCenter = minU < bwDriveGate[0] + 0.05 && maxU > bwDriveGate[1] - 0.05;
      if (!bridgesCenter) continue;
      if (vMid >= bwDriveGate[2] - 4.8 && vMid <= bwDriveGate[2] - 0.05) {
        limeBridgeOnDrive++;
      } else if (Math.abs(vMid - (bwDriveGate[2] + 0.22)) < 0.02 && zMax > 0.044) {
        limeBridgeOnDrive++;
      }
    }
  };
  ctrl.villas.group.traverse(checkMeshForBridge);
  ctrl.staticMerge?.group?.traverse(checkMeshForBridge);
  assert.ok(staticMeshCount > 0, 'Expected villa/merged static meshes to inspect for ramp end-cap lip');
  assert.equal(limeBridgeOnDrive, 0, `Limestone end-cap must not bridge across v-back-west terracotta driveway ramp interior, found ${limeBridgeOnDrive} tris`);
  const westLake = pls.find((p) => p.id === 'v-west-lake');
  for (const [gu0, gu1, gv] of (westLake.entry.boundary.gateOpenings || [])) {
    const gMid = (gu0 + gu1) * 0.5;
    for (const dOut of [1.2, 2.5, 3.6]) {
      const wx = westLake.cx + gMid * westLake.cosY - (gv - dOut) * westLake.sinY;
      const wy = westLake.cy + gMid * westLake.sinY + (gv - dOut) * westLake.cosY;
      for (const ob of (ctrl.heritage?.heritageObstacles || [])) {
        if (ob.label === 'lugano-tulip-bed') {
          const dx = Math.abs(wx - ob.cx), dy = Math.abs(wy - ob.cy);
          assert.ok(dx > ob.hx || dy > ob.hy, `Lugano tulip bed at (${ob.cx},${ob.cy}) must not block v-west-lake gate walkway at (${wx.toFixed(1)},${wy.toFixed(1)})`);
        }
      }
    }
  }
  // 3d. Diwali fairy lights on Villa Azure SE must hug real house coreBounds (z > 2.2 m never floating over open front courtyard)
  const fairyMesh = ctrl.diwali?.group?.getObjectByName('vlc-diwali-fairy-lights');
  assert.ok(fairyMesh && fairyMesh.isInstancedMesh, 'Expected vlc-diwali-fairy-lights InstancedMesh');
  const azureYardMinV = azure.entry.boundary.bounds[1];
  const azureFacadeTrimV = azure.entry.coreBounds[1] - 0.32;
  assert.ok(azureFacadeTrimV - azureYardMinV >= 3.0, 'Expected >= 3 m open front courtyard on Villa Azure SE');
  const tmpM = new THREE.Matrix4();
  const tmpP = new THREE.Vector3();
  let floatingCourtyardFairies = 0;
  for (let i = 0; i < fairyMesh.count; i++) {
    fairyMesh.getMatrixAt(i, tmpM);
    tmpP.setFromMatrixPosition(tmpM);
    const dx = tmpP.x - azure.cx;
    const dy = (-tmpP.z) - azure.cy;
    const lu = dx * azure.cosY + dy * azure.sinY;
    const lv = -dx * azure.sinY + dy * azure.cosY;
    const lw = tmpP.y - azure.zGround;
    if (Math.abs(lu) <= 7.8 && lv >= azureYardMinV && lv <= azureFacadeTrimV && lw > 2.2) {
      floatingCourtyardFairies++;
    }
  }
  assert.equal(floatingCourtyardFairies, 0, `Villa Azure SE must have 0 Diwali fairy lights floating above its front courtyard, found ${floatingCourtyardFairies}`);

  // 3e. Sloped pedestrian step planner handles synthetic edge cases safely (never emits > 0.21 m risers or degenerate pavers)
  for (const [span, rise, expectSteps] of [
    [1.10, 0.13, true],
    [1.10, 0.45, true],
    [1.10, 0.80, false],
    [1.40, 0.90, false],
    [4.46, 1.03, true],
    [5.50, 1.60, true],
  ]) {
    const plan = computeSlopedPedestrianSteps(-span, 0, -rise, 0);
    if (!expectSteps) {
      assert.equal(plan, null, `Steep short span=${span}, rise=${rise} must fall back to smooth ramp (null)`);
    } else {
      assert.ok(plan && plan.steps.length >= 2, `Expected valid step plan for span=${span}, rise=${rise}`);
      assert.ok(plan.nomRise <= 0.21, `Nominal riser ${plan.nomRise.toFixed(3)} m must stay <= 0.21 m`);
      assert.ok(plan.topTread >= 0.22, `topTread ${plan.topTread.toFixed(3)} m must stay >= 0.22 m`);
      for (const st of plan.steps) {
        const paverDepth = (st.vs1 - 0.015) - (st.vs0 + 0.055);
        assert.ok(paverDepth >= 0.14, `Step ${st.s} terracotta paver depth (${paverDepth.toFixed(3)} m) must stay >= 0.14 m`);
      }
    }
  }

  // 3f. Diwali compound-wall fairy lights on Villa Aurelia (v-west-lake, v-se-lake-aurelia) must sit directly on the
  //     actual front compound wall line (gv = -7.315), NEVER floating 0.5 m in front over the Jaisalmer entry steps;
  //     and sloped hillside v-back-west must have zero floating ground diyas or floating driveway-ramp Rangoli!
  for (const vaId of ['v-west-lake', 'v-se-lake-aurelia']) {
    const vaPl = pls.find((p) => p.id === vaId);
    const vaWallV = vaPl.entry.boundary.gateOpenings[0][2];
    let onWall = 0;
    let floatingInFront = 0;
    for (let i = 0; i < fairyMesh.count; i++) {
      fairyMesh.getMatrixAt(i, tmpM);
      tmpP.setFromMatrixPosition(tmpM);
      const dx = tmpP.x - vaPl.cx;
      const dy = (-tmpP.z) - vaPl.cy;
      const lu = dx * vaPl.cosY + dy * vaPl.sinY;
      const lv = -dx * vaPl.sinY + dy * vaPl.cosY;
      const lw = tmpP.y - vaPl.zGround;
      if (lu >= vaPl.entry.boundary.bounds[0] - 0.2 && lu <= vaPl.entry.boundary.bounds[2] + 0.2 && lw > 1.2 && lw < 2.2) {
        if (Math.abs(lv - vaWallV) <= 0.12) onWall++;
        else if (lv >= vaPl.entry.boundary.bounds[1] - 0.1 && lv < vaWallV - 0.25) floatingInFront++;
      }
    }
    assert.equal(floatingInFront, 0, `${vaId} must have 0 boundary fairy lights floating in front of compound wall, found ${floatingInFront}`);
    assert.ok(onWall >= 6, `${vaId} expected >= 6 boundary fairy lights seated on compound wall line gv=${vaWallV}, got ${onWall}`);
  }
  const diyaBowls = ctrl.diwali?.group?.getObjectByName('vlc-diwali-diya-bowls');
  assert.ok(diyaBowls && diyaBowls.isInstancedMesh, 'Expected vlc-diwali-diya-bowls InstancedMesh');
  let floatingBwDiyas = 0;
  for (let i = 0; i < diyaBowls.count; i++) {
    diyaBowls.getMatrixAt(i, tmpM);
    tmpP.setFromMatrixPosition(tmpM);
    const lu = tmpP.x - backWest.cx;
    const lv = (-tmpP.z) - backWest.cy;
    const lw = tmpP.y - backWest.zGround;
    if (Math.abs(lu) < 10 && Math.abs(lv) < 12 && lw < 1.0) {
      const meshZ = ctrl.sampler.terrainMeshHeight(tmpP.x, -tmpP.z);
      if (Math.abs(tmpP.y - meshZ) > 0.16) floatingBwDiyas++;
    }
  }
  assert.equal(floatingBwDiyas, 0, `Sloped v-back-west must have 0 floating/buried ground diyas, found ${floatingBwDiyas}`);
  const rangMesh = ctrl.diwali?.group?.getObjectByName('vlc-diwali-rangoli');
  assert.ok(rangMesh?.geometry?.attributes?.position, 'Expected vlc-diwali-rangoli mesh');
  {
    const rPos = rangMesh.geometry.attributes.position;
    let floatingBwRangoli = 0;
    for (let q = 0; q < rPos.count; q += 6) {
      let cxR = 0, cyR = 0, czR = 0;
      for (let k = 0; k < 6; k++) { cxR += rPos.getX(q + k); cyR += rPos.getY(q + k); czR += rPos.getZ(q + k); }
      cxR /= 6; cyR /= 6; czR /= 6;
      const lu = cxR - backWest.cx;
      const lv = (-czR) - backWest.cy;
      if (Math.abs(lu) < 7 && lv >= bwDriveGate[2] - 3.5 && lv <= bwDriveGate[2] - 0.2 && (cyR - backWest.zGround) > -0.05) {
        floatingBwRangoli++;
      }
    }
    assert.equal(floatingBwRangoli, 0, `v-back-west must not float a horizontal Diwali Rangoli over its sloped driveway ramp, found ${floatingBwRangoli}`);
  }
  // 3g. Winter Christmas wreaths on freshly source-baked Villa Azure & Grand 40x60 sit proud of the real porch canopy fascia
  const xmasEver = ctrl.winterChristmas?.group?.getObjectByName('vlc-xmas-evergreen');
  assert.ok(xmasEver?.geometry?.attributes?.position, 'Expected vlc-xmas-evergreen mesh');
  for (const [id, fasciaDelta] of [['v-se-lake-azure', -2.38], ['v-se-lake-grand', -1.82]]) {
    const pl = pls.find((p) => p.id === id);
    const fasciaV = pl.entry.coreBounds[1] + fasciaDelta;
    const pos = xmasEver.geometry.attributes.position;
    let proudVerts = 0;
    for (let i = 0; i < pos.count; i++) {
      const dx = pos.getX(i) - pl.cx;
      const dy = (-pos.getZ(i)) - pl.cy;
      const lu = dx * pl.cosY + dy * pl.sinY;
      const lv = -dx * pl.sinY + dy * pl.cosY;
      const lw = pos.getY(i) - pl.zGround;
      if (Math.abs(lu - pl.entryU) < 0.5 && lw >= 3.2 && lw <= 4.1 && lv <= fasciaV) proudVerts++;
    }
    assert.ok(proudVerts >= 12, `${id} winter wreath must sit proud in front of source-baked porch fascia v=${fasciaV.toFixed(2)}, found ${proudVerts} verts`);
  }

  // 4. Pooled warm indoor lights activate inside Ground Floor of Villa Azure Coastal, stay OFF in outer front courtyard & Roof Terrace
  const f0 = azure.walkFloors.find((f) => f.floor === 0);
  const f2 = azure.walkFloors.find((f) => f.floor === 2);
  const pYard = toWorld(azure, [0.40, -10.5, 0.2]);
  ctrl._syncShowcaseWalkIn(pYard);
  assert.equal(ctrl._showcaseIndoorLights[0].intensity, 0, 'Indoor fill lights must stay off in open front courtyard behind boundary wall');

  const pG = toWorld(azure, f0.pos);
  ctrl._syncShowcaseWalkIn(pG);
  assert.ok(ctrl._insideShowcase?.placement?.id === 'v-se-lake-azure' && ctrl._insideShowcase.floorIdx === 0);
  assert.ok(ctrl._showcaseIndoorLights[0].intensity >= 18, 'Indoor fill light must illuminate showcase ground floor');

  const pTerr = toWorld(azure, f2.pos);
  ctrl._syncShowcaseWalkIn(pTerr);
  assert.equal(ctrl._insideShowcase?.floorIdx, 2, 'Roof terrace must detect floorIdx === 2');
  assert.equal(ctrl._showcaseIndoorLights[0].intensity, 0, 'Indoor fill lights must turn off on open roof terrace');

  // 5. Smart Walk-In spawn drops right inside Villa Azure Coastal when viewing it (instead of Hero Bungalow)
  const sp = ctrl.getNearbyShowcaseWalkSpawn(
    new THREE.Vector3(azure.cx, azure.zGround + 4.0, -(azure.cy + 16.0)),
    new THREE.Vector3(azure.cx, azure.zGround + 2.0, -azure.cy),
  );
  assert.ok(sp && sp.title.includes('Villa Azure'), `Expected smart walk-in spawn inside Villa Azure, got ${sp?.title}`);

  // 6. LRU eviction keeps active showcase BVHs bounded (<= 3) when touring far across the valley, and dispose removes all
  const farVisited = ['v-se-lake-azure', 'v-se-lake-aurelia', 'v-se-lake-grand', 'v-alpine-nw', 'v-west-lake', 'v-back-west', 'v-santorini-crest', 'v-back-east'];
  for (const id of farVisited) {
    const pl = pls.find((p) => p.id === id);
    ctrl._syncShowcaseWalkIn(new THREE.Vector3(pl.cx, pl.zGround + 1.0, -pl.cy));
  }
  assert.ok(pls.filter((p) => p.bvh).length <= 3, `LRU cap must keep <=3 showcase BVHs active, got ${pls.filter((p) => p.bvh).length}`);

  ctrl.dispose();
  assert.equal(pls.filter((p) => p.bvh).length, 0, 'dispose() must evict all showcase BVHs');
  dummyGeo.dispose();
});

test('a sailing boat never walks the lake outline for the waves under the moored boats', () => {
  const world = JSON.parse(readFileSync(new URL('../../../examples/gallery/dream-lake-city/scene.json', import.meta.url), 'utf8')).lakeCityWorld, sampler = createTerrainSampler(world);
  let asked = 0; const count = (fn) => (...a) => { asked++; return fn(...a); };
  sampler.lakeWaterSD = count(sampler.lakeWaterSD); sampler.navigableWaterSD = count(sampler.navigableWaterSD);
  const boats = buildBoats(world, sampler), sail = (water) => {
    boats.linkWater(water); boats.setCraft('riva'); boats.wakes.riva.clear();
    Object.assign(boats.getActiveState(), { x: -43.5, y: -49, yaw: -1.32, speed: 0, slip: 0, yawRate: 0, throttle: 0 });   // out from the pier, turning
    for (let f = 0; f < 600; f++) boats.stepDrive(1 / 60, { forward: 1, steer: 0.25, strafe: 0, turn: 0, run: false }, f / 60, 0, {});
    const { x, y } = boats.getActiveState(); asked = 0; let felt = 0;
    for (let k = 0; k < 150; k++) felt = Math.max(felt, Math.abs(boats.rockAt(x - 20 + (k * 37) % 40, y - 20 + (k * 53) % 41, 0, 0.5, 0.2).heave));
    return [asked, felt];
  };
  const [plan] = sail(null), [map, felt] = sail({ openAt: () => true, setHullRock() {}, getSurfaceState: () => ({ calm: 0.5, waveScale: 1 }) });
  assert.ok(felt > 5e-3, `the waves are felt (${felt})`); assert.ok(plan > 1000, `without the map the outline is walked ${plan} times for one frame`);
  assert.equal(map, 0, 'with the map it is not walked at all');
  boats.dispose();
});
