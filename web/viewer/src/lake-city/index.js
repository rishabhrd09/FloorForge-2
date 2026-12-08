// Master interactive controller for Villa Lago · Bungalow Lake City.
// Strictly opt-in via scene.lakeCityWorld.enabled === true — zero impact on any other FloorForge sample!
//
// Orchestrates:
//   - Carved continuous valley terrain + Monte Aurora snow peak + striated Lake Garda cliffs
//   - Lago Sereno animated GLSL water + real-time planar mirror reflection + 9 ponds + canals + swans
//   - 22 connected car-free 4-tier pathways + wet monsoon rain puddle PBR shader + Lake Garda planters
//   - 8 climbable arched footbridges + 4 teak piers + amphitheatre + 1,400 crystal pastel pebbles
//   - 25 neighbor bungalows (6 archetypes, 3-tier boundary spectrum: 14 ZERO-BOUNDARY open gardens!)
//   - 6 landmarks + Via del Tramonto + Scalinata Azzurra + Terrazza Infinito + Borgo Pietra + Limonaia
//   - Bosco Smeraldo forest + Viale Verde neem tunnel + Arashiyama bamboo grove + Hokkaido flower hills
//   - Outer-rim electric vintage mint Sakura Tram & cantilevered teak-soffit Lakeside Halt Station
//   - Live Monsoon / Alpine Rain Ambience [R] + Sunset Alpenglow + 24-hour sun scrubber + Web Audio
//   - Realistic V5 Skinned Human Avatar (Nathan) [V] + Sit Anywhere [E]
//   - Realistic Drivable & Parkable Honda Activa Scooter [G] / [E] (2-bone IK, lean, [C] handlebar view)
//   - Calm Boat Glide [B] (Mahogany Riva Launch / Wooden Rowboat) + Scenic Sakura Tram Ride [T]
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { clamp, damp } from '../util.js';
import { RealisticAvatar } from '../bungalow-live/avatar.js';
import { SeatManager } from '../bungalow-live/seats.js';
import { raycastGroundBVH } from '../bungalow-live/ik.js';
import { s2t } from './geo.js';
import { createTerrainSampler, buildTerrain } from './terrain.js';
import { buildWater } from './water.js';
import { buildPaths } from './paths.js';
import { buildBridgesAndProps } from './bridges-props.js';
import { buildBoats } from './boats.js';
import { buildVillasAndLandmarks } from './villas.js';
import { buildDistricts } from './districts.js';
import { buildHeritagePalaces } from './palaces-heritage.js';
import { buildLakesideV3 } from './lakeside-v3.js';
import { buildForest } from './forest.js';
import { buildSakuraTram } from './tram.js';
import { buildAtmosphere } from './atmosphere.js';
import { LakeCityAudio } from './audio.js';
import { DrivableActiva } from './activa.js';

const STYLE_ID = 'vlc-live-style-v1';
const CSS = `
.vlc-root{position:absolute;inset:0;pointer-events:none;z-index:6;font:500 12px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;color:#f7f5f0}
.vlc-toolbar.vlc-floating{position:absolute;right:14px;top:12px;pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:6px 9px;border-radius:12px;background:rgba(17,24,22,.82);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(12px);box-shadow:0 8px 24px rgba(0,0,0,.30);max-width:calc(100% - 28px)}
.vlc-toolbar.vlc-docked{margin-inline-start:auto;pointer-events:auto;display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px;padding:0;background:transparent;border:none;box-shadow:none}
.vlc-btn{appearance:none;pointer-events:auto;cursor:pointer;display:inline-flex;align-items:center;gap:5px;min-block-size:29px;padding:4px 9px;border-radius:7px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.09);color:#f7f5f0;font:600 11.5px/1.2 system-ui,sans-serif;white-space:nowrap}
.vlc-btn[aria-pressed="true"]{background:#d9a85b;color:#141817;border-color:#f4d399}
.vlc-docked .vlc-btn{min-block-size:32px;padding:6px 10px;border-radius:6px;border:1px solid #cfd5ca;background:#f9f8f1eb;color:#243b2d;font:600 12px/1.2 system-ui,sans-serif}
.vlc-docked .vlc-btn[aria-pressed="true"]{background:#243b2d;color:#fff;border-color:#243b2d;box-shadow:inset 0 -2px 0 #d9a85b}
.vlc-btn:hover{filter:brightness(1.08)}
.vlc-kbd{display:inline-block;padding:1px 4px;border-radius:3px;font:600 9.5px/1.25 system-ui;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.24);color:inherit}
.vlc-docked .vlc-kbd{background:rgba(36,59,45,.10);border-color:rgba(36,59,45,.25)}
.vlc-select{min-block-size:29px;max-width:168px;padding:3px 7px;border-radius:7px;border:1px solid rgba(255,255,255,.24);background:rgba(20,28,26,.88);color:#f7f5f0;font:600 11.5px system-ui;pointer-events:auto;cursor:pointer}
.vlc-docked .vlc-select{min-block-size:32px;border:1px solid #cfd5ca;background:#f9f8f1eb;color:#243b2d}
.vlc-select option{background:#18211f;color:#f7f5f0}
.vlc-prompt{position:absolute;left:50%;bottom:72px;transform:translateX(-50%);pointer-events:auto;cursor:pointer;padding:9px 18px;border-radius:10px;border:1px solid rgba(244,211,153,.80);background:rgba(16,24,22,.88);color:#fff;font:600 13px system-ui;backdrop-filter:blur(10px);box-shadow:0 8px 22px rgba(0,0,0,.36)}
.vlc-prompt[hidden]{display:none}
.vlc-card{position:absolute;right:16px;bottom:64px;pointer-events:auto;min-width:225px;max-width:295px;padding:11px 14px;border-radius:12px;background:rgba(16,23,21,.86);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(12px);box-shadow:0 10px 26px rgba(0,0,0,.34)}
.vlc-card[hidden]{display:none}
.vlc-speed{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:6px}
.vlc-speed strong{font-size:26px;font-weight:750;font-variant-numeric:tabular-nums}
.vlc-row{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;align-items:center}
.vlc-meta{font-size:11px;opacity:.85;line-height:1.35}
.vlc-swatch{width:18px;height:18px;border-radius:999px;border:2px solid rgba(255,255,255,.45);cursor:pointer;padding:0}
.vlc-swatch[aria-pressed="true"]{border-color:#ffd77a;transform:scale(1.16)}
.vlc-sun-wrap{display:inline-flex;align-items:center;gap:4px;padding:0 5px;font-size:10.5px;pointer-events:auto}
.vlc-sun{width:68px;accent-color:#d9a85b;cursor:pointer}
`;

function mergePositionGeos(geos) {
  const valid = geos.filter((g) => g?.attributes?.position?.count > 0);
  let total = 0;
  for (const g of valid) {
    total += g.index ? g.index.count : g.attributes.position.count;
  }
  const out = new Float32Array(total * 3);
  let off = 0;
  for (const g of valid) {
    const p = g.attributes.position;
    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) {
        const k = idx[i];
        out[off++] = p.getX(k); out[off++] = p.getY(k); out[off++] = p.getZ(k);
      }
    } else {
      for (let i = 0; i < p.count; i++) {
        out[off++] = p.getX(i); out[off++] = p.getY(i); out[off++] = p.getZ(i);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
  return geo;
}

export class LakeCityController {
  constructor(viewer, spec) {
    this.viewer = viewer;
    this.spec = spec;
    this.listeners = [];
    this.group = new THREE.Group();
    this.group.name = 'villa-lago-lake-city';

    // Save & expand opt-in camera / ground / context / fog bounds (restored cleanly in dispose!)
    this._origContextVis = viewer.context ? viewer.context.visible : true;
    this._origGroundVis = viewer.groundMesh ? viewer.groundMesh.visible : true;
    this._origMaxDist = viewer.controls ? viewer.controls.maxDistance : 160;
    this._origMaxPolar = viewer.controls ? viewer.controls.maxPolarAngle : Math.PI * 0.49;
    this._origFar = viewer.camera ? viewer.camera.far : 1500;
    this._origFogColor = viewer.env?.fog?.color ? viewer.env.fog.color.clone() : null;
    this._origFogDensity = viewer.env?.fog ? viewer.env.fog.density : null;
    this._origShadowAuto = viewer.renderer?.shadowMap ? viewer.renderer.shadowMap.autoUpdate : null;
    this._origAoMode = viewer.q?.aoMode || null;
    if (viewer.context) viewer.context.visible = false;
    if (viewer.groundMesh) viewer.groundMesh.visible = false;
    if (viewer.renderer?.shadowMap) {
      viewer.renderer.shadowMap.autoUpdate = false;
      viewer.renderer.shadowMap.needsUpdate = true;
    }
    if (viewer.aoPass?.setQualityMode && viewer.qualityName === 'high') {
      viewer.aoPass.setQualityMode('Low');
    }
    if (viewer.controls) {
      viewer.controls.maxDistance = 680;
      // Allow upward-looking ground-level vistas (Lake Como lawn, Aurora Borealis overhead, snow peaks!)
      viewer.controls.maxPolarAngle = Math.PI * 0.78;
    }
    if (viewer.camera) {
      viewer.camera.far = 3200;
      viewer.camera.updateProjectionMatrix();
    }

    // Build all modular lake city layers deterministically
    this.sampler = createTerrainSampler(spec);
    this.terrain = buildTerrain(viewer, spec, this.sampler);
    this.water = buildWater(viewer, spec, this.sampler);
    this.paths = buildPaths(viewer, spec, this.sampler);
    this.bridges = buildBridgesAndProps(viewer, spec, this.sampler);
    this.boats = buildBoats(spec, this.sampler);
    this.villas = buildVillasAndLandmarks(viewer, spec, this.sampler);
    this.districts = buildDistricts(viewer, spec, this.sampler);
    this.heritage = buildHeritagePalaces(viewer, spec, this.sampler);
    this.lakesideV3 = buildLakesideV3(viewer, spec, this.sampler, this.terrain.group);
    this.tram = buildSakuraTram(viewer, spec, this.sampler);
    const extraPlants = [
      ...(this.paths.planterPlants || []),
      ...(this.villas.villaPlants || []),
      ...(this.districts.districtPlants || []),
      ...(this.heritage.heritagePlants || []),
      ...(this.lakesideV3.v3Plants || []),
    ];
    this.forest = buildForest(viewer, spec, this.sampler, extraPlants);
    this.atmosphere = buildAtmosphere(viewer, spec);
    this.audio = new LakeCityAudio();
    this.activa = new DrivableActiva(viewer, spec, this.sampler);

    this.group.add(
      this.terrain.group,
      this.water.group,
      this.paths.group,
      this.bridges.group,
      this.boats.group,
      this.villas.group,
      this.districts.group,
      this.heritage.group,
      this.lakesideV3.group,
      this.tram.group,
      this.forest.group,
      this.atmosphere.group,
      this.activa.group,
    );
    viewer.root.add(this.group);

    // Unified walkable BVH registered on viewer.walker.optionalBVHs so Nathan & Activa stay grounded
    // across carved valley terrain, arched bridges, teak piers, stairs, stepping stones & open lawns!
    this._walkMerged = mergePositionGeos([
      this.terrain.walkGeometry,
      this.paths.walkGeometry,
      this.bridges.walkGeometry,
      this.bridges.obstacleGeometry,
      this.villas.walkGeometry,
      this.villas.obstacleGeometry,
      this.districts.walkGeometry,
      this.districts.obstacleGeometry,
      this.heritage.walkGeometry,
      this.heritage.obstacleGeometry,
      this.lakesideV3.walkGeometry,
      this.lakesideV3.obstacleGeometry,
      this.tram.walkGeometry,
    ]);
    this.walkBVH = new MeshBVH(this._walkMerged, { maxLeafSize: 8 });
    if (viewer.walker) {
      viewer.walker.optionalBVHs ||= [];
      viewer.walker.optionalBVHs.push(this.walkBVH);
      const wb = spec.walkBounds || [-158, -184, 158, 134];
      this._origWalkBounds = viewer.walker.bounds
        ? { min: viewer.walker.bounds.min.clone(), max: viewer.walker.bounds.max.clone() }
        : null;
      if (viewer.walker.bounds) {
        viewer.walker.bounds.min.set(wb[0], -4.5, -wb[3]);
        viewer.walker.bounds.max.set(wb[2], 24.0, -wb[1]);
      }
    }

    // Reused Realistic V5 Skinned Avatar (Nathan) + extended Sit-Anywhere manager (indoor + outdoor!)
    this.avatar = new RealisticAvatar(spec.avatar?.preset || 'nathan');
    this.avatar.setVisible(false);
    viewer.root.add(this.avatar.group);

    // Handheld brass-and-glass glowing hurricane lantern for Nathan during Aurora / Night forest walks!
    this._handLantern = new THREE.Group();
    this._handLantern.name = 'vlc-avatar-hand-lantern';
    this._handLanternRes = [];
    const hlBrass = new THREE.MeshStandardMaterial({ color: '#cfa44c', roughness: 0.24, metalness: 0.90 });
    const hlGlass = new THREE.MeshStandardMaterial({
      color: '#fff4d4', emissive: new THREE.Color('#ffaa38'), emissiveIntensity: 8.5, roughness: 0.14,
    });
    const hlBaseG = new THREE.CylinderGeometry(0.085, 0.10, 0.055, 10);
    const hlBodyG = new THREE.CylinderGeometry(0.072, 0.068, 0.18, 10);
    const hlCapG = new THREE.CylinderGeometry(0.032, 0.105, 0.065, 10);
    const hlBailG = new THREE.TorusGeometry(0.075, 0.008, 6, 12, Math.PI);
    this._handLanternRes.push(hlBrass, hlGlass, hlBaseG, hlBodyG, hlCapG, hlBailG);
    const hlBase = new THREE.Mesh(hlBaseG, hlBrass); hlBase.position.y = -0.24;
    const hlBody = new THREE.Mesh(hlBodyG, hlGlass); hlBody.position.y = -0.125;
    const hlCap = new THREE.Mesh(hlCapG, hlBrass); hlCap.position.y = -0.01;
    const hlBail = new THREE.Mesh(hlBailG, hlBrass); hlBail.position.y = 0.01;
    this._handLanternLight = {
      pos: new THREE.Vector3(),
      color: 0xff9d30,
      distance: 16,
      decay: 1.5,
      intensity: 0,
      priority: 5.0,
    };
    this._handLantern.add(hlBase, hlBody, hlCap, hlBail);
    this._handLantern.position.set(0.32, 0.96, -0.22);
    this._handLantern.visible = false;
    this.avatar.group.add(this._handLantern);

    // Central Pooled PointLight Manager: replaces 35 static unpooled PointLights with max 8 dynamic slots
    // (6 on balanced, 4 on performance) assigned to the highest-impact nearest active lights around camera!
    const poolCount = viewer.qualityName === 'performance' ? 4 : viewer.qualityName === 'balanced' ? 6 : 8;
    this._lightDefs = [
      ...(this.districts.lightDefs || []),
      ...(this.heritage.lightDefs || []),
      ...(this.lakesideV3.lightDefs || []),
      this.activa.headLight,
      this._handLanternLight,
    ];
    this._lightPool = [];
    for (let i = 0; i < poolCount; i++) {
      const pl = new THREE.PointLight('#ffca78', 0, 24, 1.5);
      pl.castShadow = false;
      pl.name = `vlc-pool-light-${i}`;
      this.group.add(pl);
      this._lightPool.push(pl);
    }
    this._lastPoolPos = new THREE.Vector3(1e9, 1e9, 1e9);
    this._lastShadowTarget = new THREE.Vector3(1e9, 1e9, 1e9);
    this._tmpFwd = new THREE.Vector3();
    this._tmpFocus = new THREE.Vector3();

    // Register non-essential micro-detail meshes to skip during the lake planar-reflection pass
    const reflSkip = [];
    const skipNames = new Set(['vlc-paths-bloomPink', 'vlc-paths-bloomCoral', 'vlc-paths-foliageLow', 'vlc-dist-ivy', 'vlc-dist-boug']);
    this.group.traverse((o) => {
      if (o.userData?.skipPlanarRefl || skipNames.has(o.name)) reflSkip.push(o);
    });
    this.water.setReflectionSkipList?.(reflSkip);

    this.seats = new SeatManager(viewer);
    for (const s of spec.outdoorSeats || []) {
      const p = s2t(s.pos[0], s.pos[1], s.pos[2]);
      this.seats.seats.push({
        id: s.id,
        label: s.label,
        position: p,
        pos: p,
        floor: 0,
        seatH: 0.44,
        seatTop: 0.44,
        yaw: s.yaw || 0,
        style: s.style || 'chair',
        roomId: 'outdoors',
        outdoor: true,
      });
    }

    // Interactive state flags (all OFF by default so clean architectural Hero loads cleanly!)
    this.avatarMode = false;
    this.ridingActiva = false;
    this.fpActiva = false;
    this.boating = false;
    this.ridingTram = false;
    this.seated = null;
    this.rainTarget = 0;
    this.rainLevel = 0;
    this.timeOfDay = 16.0;
    this._frameCount = 0;
    this._heroInitDone = false;
    this._heroHexRoughOrig = new Map();
    this._lastShadowR = 0;

    // Chase camera state
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camYawOff = 0;
    this.camPitch = 0.22;
    this._dragLook = false;
    this._lastMouse = { x: 0, y: 0 };
    this._promptAction = null;

    this._mountUI();
    this._bindEvents();
    this.updateLighting(viewer.gradeName || 'day');
    this._syncUI();
  }

  // ---- Weather & Lighting Synchronization ----
  setRain(on) {
    this.rainTarget = on ? 1.0 : 0.0;
    if (this.viewer.paused) this.rainLevel = this.rainTarget;
    this.updateLighting(this.viewer.gradeName || 'day');
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(on ? 'Monsoon / Alpine Rain Ambience active · wet glossy hex pavers & drifting valley mist' : 'Rain Ambience off');
  }

  setTimeOfDay(hour) {
    const h = clamp(Number(hour) || 12, 5.0, 22.5);
    this.timeOfDay = h;
    let grade = 'day';
    if (h < 6.4) grade = 'dusk';
    else if (h < 7.8) grade = 'golden';
    else if (h < 16.6) grade = 'day';
    else if (h < 18.0) grade = 'golden';
    else if (h < 19.2) grade = 'sunset';
    else if (h < 20.4) grade = 'dusk';
    else grade = 'night';
    if (this.viewer.gradeName !== grade) this.viewer.setGrade(grade);
    else this.updateLighting(grade);
    this.viewer.dirty = true;
  }

  updateLighting(gradeName = this.viewer.gradeName || 'day') {
    const r = this.rainLevel;
    // Crisp alpine lake-valley atmospheric perspective (default FloorForge fog is calibrated for 25 m plots
    // and would wash out Lago Sereno & distant snow-capped Monte Aurora at 540 m!).
    const fog = this.viewer.env?.fog;
    if (fog) {
      const fogSpec = {
        day:      { color: '#c4def3', density: 0.00038 },
        golden:   { color: '#ead2ba', density: 0.00048 },
        sunset:   { color: '#cf7c90', density: 0.00052 },
        dusk:     { color: '#394f7a', density: 0.00072 },
        night:    { color: '#10192b', density: 0.00090 },
        aurora:   { color: '#09222d', density: 0.00052 },
        overcast: { color: '#b5c2ca', density: 0.00098 },
      }[gradeName] || { color: '#c4def3', density: 0.00042 };
      const col = new THREE.Color(fogSpec.color);
      if (r > 0.01) {
        const rainFog = new THREE.Color(gradeName === 'dusk' || gradeName === 'night' || gradeName === 'aurora' ? '#2c3c58' : gradeName === 'sunset' ? '#9e697d' : '#9eb0bc');
        col.lerp(rainFog, r * 0.45);
      }
      fog.color.copy(col);
      fog.density = fogSpec.density + r * 0.00085;
    }

    this.terrain.updateLighting(gradeName, r);
    this.water.updateLighting(gradeName, r);
    this.paths.updateLighting(gradeName, r);
    this.bridges.updateLighting(gradeName, r);
    this.villas.updateLighting(gradeName, r);
    this.districts.updateLighting(gradeName, r);
    this.heritage.updateLighting(gradeName, r);
    this.lakesideV3.updateLighting(gradeName, r);
    this.tram.updateLighting(gradeName, r);
    this.atmosphere.updateLighting(gradeName, r);
    this.activa.updateLighting(gradeName, r);
    this._syncHandLantern(gradeName);
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();

    // Also make Villa Aurelia's OWN terracotta hex pavers & yellow border glisten wet in Rain Mode!
    const cache = this.viewer.materials?.cache;
    if (cache) {
      for (const [key, mat] of cache.entries()) {
        const base = key.split('|')[0];
        if (['hb-hex', 'hb-hex-yellow', 'bp2-step-stone', 'lc-limestone', 'floor-red-oxide'].includes(base)) {
          if (!this._heroHexRoughOrig.has(key)) this._heroHexRoughOrig.set(key, mat.roughness ?? 0.78);
          const orig = this._heroHexRoughOrig.get(key);
          mat.roughness = orig * (1 - r * 0.78);
          mat.envMapIntensity = 1.0 + r * 1.45;
        }
      }
    }
  }

  setVisible(on) {
    const show = Boolean(on);
    if (this.group.visible !== show) {
      this.group.visible = show;
      this.viewer.dirty = true;
    }
    if (this.viewer.groundMesh) this.viewer.groundMesh.visible = !show;
    if (this.viewer.context && this.viewer.context.visible) this.viewer.context.visible = false;
  }

  // Assign the N nearest / highest-impact active virtual lights to the pooled GPU PointLights.
  _updateLightPool(force = false) {
    if (!this._lightPool?.length) return;
    const cam = this.viewer.camera;
    if (!cam) return;
    if (!force && cam.position.distanceToSquared(this._lastPoolPos) < 4.0) return;
    this._lastPoolPos.copy(cam.position);
    this.activa.syncHeadLightPos?.();
    if (this._handLantern?.visible && this._handLanternLight.intensity > 0) {
      this._handLantern.getWorldPosition(this._handLanternLight.pos);
    }
    this._tmpFwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    this._tmpFocus.copy(cam.position).addScaledVector(this._tmpFwd, 12);

    const active = [];
    for (let i = 0; i < this._lightDefs.length; i++) {
      const d = this._lightDefs[i];
      if (!d || d.intensity <= 0.05) continue;
      const dCamSq = cam.position.distanceToSquared(d.pos);
      const dFocSq = this._tmpFocus.distanceToSquared(d.pos);
      const effSq = Math.min(dCamSq, dFocSq);
      const prio = d.priority || 1.0;
      const score = (prio * d.intensity * Math.sqrt(Math.max(4, d.distance))) / (4 + effSq * 0.04);
      active.push({ d, score });
    }
    active.sort((a, b) => b.score - a.score);
    for (let i = 0; i < this._lightPool.length; i++) {
      const pl = this._lightPool[i];
      const item = active[i];
      if (item) {
        pl.position.copy(item.d.pos);
        pl.color.setHex(item.d.color);
        pl.distance = item.d.distance;
        pl.decay = item.d.decay;
        pl.intensity = item.d.intensity;
      } else {
        pl.intensity = 0;
      }
    }
  }

  // Adaptive dirty-only sun shadow frustum: avoids re-rasterizing the entire city shadow map on static frames!
  _updateAdaptiveShadow(force = false) {
    const env = this.viewer.env;
    const cam = this.viewer.camera;
    const sm = this.viewer.renderer?.shadowMap;
    if (!env?.sun?.shadow?.camera || !cam) return;
    const alt = cam.position.y;
    const desiredR = alt > 42 ? 260 : alt > 18 ? 145 : 72;
    const tx = alt > 42 ? 6 : clamp(cam.position.x, -120, 120);
    const tz = alt > 42 ? 26 : clamp(cam.position.z, -120, 145);
    const rChanged = Math.abs(desiredR - this._lastShadowR) > 14;
    const drifted = (tx - this._lastShadowTarget.x) ** 2 + (tz - this._lastShadowTarget.z) ** 2 > 144;
    const movingActor = this.isInteractiveActive() && (this._frameCount % 4 === 0);
    if (force || rChanged || drifted) {
      this._lastShadowR = desiredR;
      this._lastShadowTarget.set(tx, 0, tz);
      const sc = env.sun.shadow.camera;
      sc.left = -desiredR; sc.right = desiredR; sc.top = desiredR; sc.bottom = -desiredR;
      sc.far = desiredR * 4 + 120;
      sc.updateProjectionMatrix();
      env.sunTarget.position.set(tx, 0, tz);
      const lightDir = env.sunDir.y > 0.05 ? env.sunDir : new THREE.Vector3(env.sunDir.x, 0.35, env.sunDir.z).normalize();
      env.sun.position.set(tx, 0, tz).addScaledVector(lightDir, desiredR * 2 + 45);
      if (sm) sm.needsUpdate = true;
    } else if (movingActor && sm) {
      sm.needsUpdate = true;
    }
  }

  // ---- Default Grand Lakefront Hero Landing Camera (so opening preview immediately showcases lakes!) ----
  applyDefaultHero({ applyGrade = false } = {}) {
    const dh = this.spec.defaultHero || {
      eye: [-72.0, -142.0, 34.0],
      target: [0.0, -38.0, 1.5],
      fov: 48,
      grade: 'golden',
    };
    const v = this.viewer;
    v.sideView = false;
    v.fitHeld = null;
    v.zoomAnim = null;
    this.setVisible(true);
    if (applyGrade && dh.grade && v.gradeName !== dh.grade) {
      v.setGrade(dh.grade);
    } else {
      this.updateLighting(v.gradeName || 'day');
    }
    const eye = s2t(dh.eye[0], dh.eye[1], dh.eye[2]);
    const tgt = s2t(dh.target[0], dh.target[1], dh.target[2]);
    v.camera.fov = dh.fov || 48;
    v.camera.position.copy(eye);
    v.camera.up.set(0, 1, 0);
    v.camera.lookAt(tgt);
    v.camera.updateProjectionMatrix();
    if (v.controls) {
      v.controls.enabled = true;
      v.controls.target.copy(tgt);
      v.controls.update();
    }
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    if (this.viewSel) this.viewSel.value = '';
    this._syncUI();
    v.dirty = true;
    v.onStatus?.('Villa Lago · Bungalow Lake City · Twin lakes, Fiume Aare, Raj Niwas & Surya Mahal');
    return true;
  }

  toggleAurora() {
    const next = this.viewer.gradeName === 'aurora' ? 'golden' : 'aurora';
    this.viewer.setGrade(next);
    this.updateLighting(next);
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(next === 'aurora'
      ? 'Aurora Borealis · dancing Northern Lights reflected over Lago Sereno & Raj Niwas'
      : 'Golden hour alpine lake lighting');
  }

  // ---- Postcard Scene Presets ----
  applyPreset(id, { applyMood = true } = {}) {
    const p = (this.spec.presets || []).find((x) => x.id === id);
    if (!p) return false;
    this.exitAllInteractive();
    const v = this.viewer;
    if (v.mode === 'walk') v.leaveWalk();
    v.mode = 'solid';
    v.focus = false;
    v.sideView = false;
    v.fitHeld = null;
    v.zoomAnim = null;
    v.applyVisibility?.();
    this.setVisible(true);
    if (applyMood) {
      if (p.grade && v.gradeName !== p.grade) v.setGrade(p.grade);
      this.rainTarget = p.rain ? 1.0 : 0.0;
      if (v.paused) this.rainLevel = this.rainTarget;
      this.updateLighting(v.gradeName);
    }
    const eye = s2t(p.eye[0], p.eye[1], p.eye[2]);
    const tgt = s2t(p.target[0], p.target[1], p.target[2]);
    v.camera.fov = p.fov || 48;
    v.camera.position.copy(eye);
    v.camera.up.set(0, 1, 0);
    v.camera.lookAt(tgt);
    v.camera.updateProjectionMatrix();
    if (v.controls) {
      v.controls.target.copy(tgt);
      v.controls.update();
    }
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    if (this.viewSel) this.viewSel.value = id;
    this._syncUI();
    v.dirty = true;
    v.onStatus?.(`Villa Lago · ${p.label}`);
    return true;
  }

  // ---- Interactive Modes: Avatar [V], Activa [G]/[E], Boats [B], Sakura Tram [T], Sit [E] ----
  isInteractiveActive() {
    return Boolean(this.avatarMode || this.ridingActiva || this.boating || this.ridingTram);
  }

  _focusCanvas() {
    if (typeof document !== 'undefined' && document.activeElement && document.activeElement !== this.viewer.canvas) {
      if (document.activeElement.tagName === 'BUTTON' || document.activeElement.tagName === 'SELECT') {
        document.activeElement.blur?.();
      }
    }
    this.viewer.canvas?.focus?.({ preventScroll: true });
  }

  _ensureWalkMode() {
    if (this.viewer.mode !== 'walk') {
      this.viewer.setMode('walk');
      this.viewer.onModeChange?.('walk');
    }
    this.viewer.hud?.show?.(false);
    this.setVisible(true);
    this._focusCanvas();
  }

  exitToOrbit() {
    this._dragLook = false;
    this.viewer.keys?.clear?.();
    this.exitAllInteractive();
    if (this.viewer.mode !== 'solid') {
      this.viewer.setMode('solid');
      this.viewer.onModeChange?.('solid');
    }
    if (this.viewer.controls) this.viewer.controls.enabled = true;
    this.water.invalidateReflection?.();
    this._updateAdaptiveShadow(true);
    this.viewer.dirty = true;
    this.viewer.onStatus?.('Orbit exploration mode · V Avatar · G Activa · B Boat · T Tram');
  }

  exitAllInteractive() {
    this.avatarMode = false;
    this.ridingActiva = false;
    this.fpActiva = false;
    this.activa.riderActive = false;
    this.boating = false;
    this.ridingTram = false;
    this.seated = null;
    this._dragLook = false;
    this.avatar.setVisible(false);
    this.avatar.setFirstPerson(false);
    this._setPrompt(null);
    this._syncUI();
  }

  onLeaveWalk() {
    this.exitAllInteractive();
  }

  toggleAvatar() {
    if (this.avatarMode && !this.ridingActiva && !this.boating && !this.ridingTram) {
      this.exitToOrbit();
      return;
    }
    this.ridingActiva = false;
    this.activa.riderActive = false;
    this.boating = false;
    this.ridingTram = false;
    this.seated = null;
    this.fpActiva = false;
    this._ensureWalkMode();
    const sp = this.spec.avatar?.spawn || [2.63, -15.2, -0.60];
    this.viewer.walker?.teleport?.(s2t(sp[0], sp[1], sp[2] + 0.06), this.spec.avatar?.yaw || 0, 0);
    this.avatarMode = true;
    this.avatar.setVisible(true);
    this.avatar.setFirstPerson(false);
    this.camYawOff = 0; this.camPitch = 0.22;
    this._snapChaseCam(this.viewer.walker.position, this.viewer.walker.yaw, 3.6, 1.55);
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.('Avatar Stroll · WASD / Arrows walk · Shift run · Drag look · E sit/mount · G Activa · Esc exit');
  }

  toggleActiva() {
    if (this.ridingActiva) {
      this.dismountActiva();
      return;
    }
    this.boating = false;
    this.ridingTram = false;
    this.seated = null;
    this._ensureWalkMode();
    this.avatarMode = true;
    this.ridingActiva = true;
    this.activa.riderActive = true;
    this.avatar.setVisible(!this.fpActiva);
    this.avatar.setFirstPerson(this.fpActiva);
    this.camYawOff = 0; this.camPitch = 0.20;
    this._snapChaseCam(this.activa.position, this.activa.yaw, 3.4, 1.45);
    this.updateLighting(this.viewer.gradeName);
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.('Riding Activa · W/S or ↑/↓ throttle · A/D or ←/→ steer · Shift boost · C view · H light · L horn · E park · Esc exit');
  }

  dismountActiva() {
    if (!this.ridingActiva) return;
    this.ridingActiva = false;
    this.fpActiva = false;
    this.activa.riderActive = false;
    this.activa.speed = 0;
    const dm = this.activa.getDismountWorld();
    const gy = raycastGroundBVH(this.viewer.walker, dm.x, dm.y + 0.6, dm.z, 1.0, 1.6);
    if (gy !== null) dm.y = gy;
    this.viewer.walker?.teleport?.(dm, this.activa.yaw, 0);
    this.avatar.setVisible(true);
    this.avatar.setFirstPerson(false);
    this.updateLighting(this.viewer.gradeName);
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.('Activa parked on side stand · Press E nearby to ride again · Esc exit');
  }

  _snapBoatCam() {
    const st = this.boats.getActiveState();
    const seatW = this.boats.getSeatWorld();
    const dist = this.boats.craft === 'riva' ? 8.2 : 5.6;
    this._snapChaseCam(seatW, st.yaw, dist, 1.8);
  }

  toggleBoat(craft = null) {
    if (this.boating && (!craft || craft === this.boats.craft)) {
      this.boating = false;
      this.toggleAvatar();
      return;
    }
    if (craft) this.boats.setCraft(craft);
    this.ridingActiva = false;
    this.activa.riderActive = false;
    this.ridingTram = false;
    this.seated = null;
    this.fpActiva = false;
    this._ensureWalkMode();
    this.avatarMode = true;
    this.boating = true;
    this.avatar.setVisible(true);
    this.avatar.setFirstPerson(false);
    this.camYawOff = 0; this.camPitch = 0.24;
    this._snapBoatCam();
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(`Boat Glide (${this.boats.craft === 'riva' ? 'Mahogany Riva Launch' : 'Wooden Rowboat'}) · WASD / Arrows steer · Shift faster · B or Esc exit`);
  }

  toggleTram() {
    if (this.ridingTram) {
      this.exitToOrbit();
      return;
    }
    this.ridingActiva = false;
    this.activa.riderActive = false;
    this.boating = false;
    this.seated = null;
    this._ensureWalkMode();
    this.avatarMode = false;
    this.ridingTram = true;
    this.avatar.setVisible(false);
    const pc = this.tram.getPassengerCamera?.();
    if (pc) {
      this.viewer.camera.fov = pc.fov;
      this.viewer.camera.updateProjectionMatrix();
      this.viewer.camera.position.copy(pc.eye);
      this.viewer.camera.up.set(0, 1, 0);
      this.viewer.camera.lookAt(pc.target);
    }
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.('Riding Sakura Scenic Village Tram · Press T or Esc to exit');
  }

  _snapChaseCam(pos, yaw, dist, height) {
    const a = yaw + this.camYawOff;
    const eye = new THREE.Vector3(
      pos.x + Math.sin(a) * dist * Math.cos(this.camPitch),
      pos.y + height + Math.sin(this.camPitch) * dist,
      pos.z + Math.cos(a) * dist * Math.cos(this.camPitch),
    );
    const tgt = new THREE.Vector3(pos.x, pos.y + 1.15, pos.z);
    this.camPos.copy(eye);
    this.camLook.copy(tgt);
    this.viewer.camera.position.copy(eye);
    this.viewer.camera.lookAt(tgt);
  }

  _syncHandLantern(gradeName = this.viewer.gradeName || 'day') {
    if (!this._handLantern) return;
    const darkWalk = this.avatarMode && !this.ridingActiva && !this.boating
      && (gradeName === 'aurora' || gradeName === 'night');
    this._handLantern.visible = Boolean(darkWalk && this.avatar.group.visible);
    if (this._handLantern.visible) {
      this._handLanternLight.intensity = gradeName === 'aurora' ? 18 : 16;
      const handBone = this.avatar.bones?.[13];
      if (handBone) {
        this.avatar.group.updateMatrixWorld(true);
        const wp = new THREE.Vector3();
        handBone.getWorldPosition(wp);
        this.avatar.group.worldToLocal(wp);
        this._handLantern.position.copy(wp).add(new THREE.Vector3(0.03, -0.02, -0.04));
      } else {
        this._handLantern.position.set(0.32, 0.94, -0.20);
      }
      this._handLantern.getWorldPosition(this._handLanternLight.pos);
    } else {
      this._handLanternLight.intensity = 0;
    }
  }

  // ---- Per-Frame Update Hooks ----
  updateWorld(dt, time) {
    this._frameCount++;
    if (Math.abs(this.rainLevel - this.rainTarget) > 0.002) {
      this.rainLevel = damp(this.rainLevel, this.rainTarget, 2.8, Math.max(0.016, dt));
      this.updateLighting(this.viewer.gradeName || 'day');
    }
    if (!this.ridingActiva) this.activa.step(dt, null);
    if (!this.boating) this.boats.updateIdle(time);
    this.heritage.update(time);
    this.lakesideV3.update(time);
    this.tram.update(time);
    this._syncHandLantern(this.viewer.gradeName || 'day');
    this.atmosphere.update(time, this.viewer.camera, this.rainLevel);
    this._updateLightPool(this.ridingActiva && this.activa.headLight.intensity > 0);
    this._updateAdaptiveShadow(false);
    this.water.update(time, this.viewer.camera, this.rainLevel, this._frameCount);
    this.audio.update(this.rainLevel, this.ridingActiva, Math.abs(this.activa.speed) * 3.6);
  }

  // Deterministic capture helper used by Playwright screenshot & virtual tour scripts.
  syncForCapture(time = 0) {
    this.rainLevel = this.rainTarget;
    this.updateLighting(this.viewer.gradeName || 'day');
    this.heritage.update(time);
    this.lakesideV3.update(time);
    this.tram.update(time);
    this._syncHandLantern(this.viewer.gradeName || 'day');
    if (!this.boating) this.boats.updateIdle(time);
    if (this.ridingActiva) this.activa.poseRider(this.avatar, 0.016);
    else this.activa._syncTransform();
    this.atmosphere.update(time, this.viewer.camera, this.rainLevel);
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    this.water.update(time, this.viewer.camera, this.rainLevel, ++this._frameCount);
    this.viewer.vegetation?.update(time, this.viewer.camera);
    this.viewer.updateLights?.();
    this.viewer.dirty = true;
  }

  // Returns true when taking over walk-mode camera & locomotion from Viewer.tick().
  updateWalkFrame(dt) {
    const v = this.viewer;
    if (!this.avatarMode && !this.ridingActiva && !this.boating && !this.ridingTram) return false;
    const input = v.readInput ? v.readInput() : { forward: 0, strafe: 0, run: false };

    if (this.ridingTram) {
      const pc = this.tram.getPassengerCamera();
      if (pc) {
        v.camera.fov = pc.fov;
        v.camera.updateProjectionMatrix();
        v.camera.position.copy(pc.eye);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(pc.target);
      }
      this._updateHudCard('TRAM', 'Sakura Line', 'Scenic outer-rim loop · T or Esc exit');
      this._setPrompt(null);
      return true;
    }

    if (this.boating) {
      const res = this.boats.stepDrive(dt, input, v.time);
      const st = this.boats.getActiveState();
      const seatW = this.boats.getSeatWorld();
      this.avatar.group.position.copy(seatW).add(new THREE.Vector3(0, -0.50, 0));
      this.avatar.group.rotation.set(0, st.yaw, 0);
      const boatSteer = clamp((input.strafe || 0) - (input.turn || 0), -1, 1);
      this.avatar.updateSeatedRelax(dt, { style: 'chair', blend: 1, lookYaw: -boatSteer * 0.4 });
      const dist = this.boats.craft === 'riva' ? 8.2 : 5.6;
      const a = st.yaw + this.camYawOff;
      const aimEye = new THREE.Vector3(
        seatW.x + Math.sin(a) * dist * Math.cos(this.camPitch),
        seatW.y + 1.8 + Math.sin(this.camPitch) * dist,
        seatW.z + Math.cos(a) * dist * Math.cos(this.camPitch),
      );
      const aimTgt = new THREE.Vector3(seatW.x, seatW.y + 0.65, seatW.z);
      this.camPos.lerp(aimEye, 1 - Math.exp(-7 * dt));
      this.camLook.lerp(aimTgt, 1 - Math.exp(-9 * dt));
      v.camera.fov = 56; v.camera.updateProjectionMatrix();
      v.camera.position.copy(this.camPos);
      v.camera.up.set(0, 1, 0);
      v.camera.lookAt(this.camLook);
      this._updateHudCard(`${Math.round(res.speedKmh)}`, 'km/h', `${this.boats.craft === 'riva' ? 'Mahogany Riva' : 'Wooden Rowboat'} · WASD / Arrows`);
      this._setPrompt(null);
      return true;
    }

    if (this.ridingActiva) {
      const res = this.activa.step(dt, input);
      this.activa.poseRider(this.avatar, dt);
      if (this.fpActiva) {
        this.avatar.setVisible(false);
        const eye = this.activa.getFirstPersonEye();
        const fwd = new THREE.Vector3(-Math.sin(this.activa.yaw), -0.14 + this.activa.pitch, -Math.cos(this.activa.yaw));
        v.camera.fov = 68; v.camera.updateProjectionMatrix();
        v.camera.position.copy(eye);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(eye.clone().addScaledVector(fwd, 12));
      } else {
        this.avatar.setVisible(true);
        const a = this.activa.yaw + this.camYawOff;
        const dist = 3.45 + Math.min(0.85, res.speedKmh * 0.02);
        const aimEye = new THREE.Vector3(
          this.activa.position.x + Math.sin(a) * dist * Math.cos(this.camPitch),
          this.activa.position.y + 1.48 + Math.sin(this.camPitch) * dist,
          this.activa.position.z + Math.cos(a) * dist * Math.cos(this.camPitch),
        );
        const aimTgt = new THREE.Vector3(this.activa.position.x, this.activa.position.y + 1.05, this.activa.position.z);
        this.camPos.lerp(aimEye, 1 - Math.exp(-9 * dt));
        this.camLook.lerp(aimTgt, 1 - Math.exp(-12 * dt));
        v.camera.fov = 56; v.camera.updateProjectionMatrix();
        v.camera.position.copy(this.camPos);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(this.camLook);
      }
      this._updateHudCard(`${Math.round(res.speedKmh)}`, 'km/h', res.hint || 'Activa · E park · C view');
      this._setPrompt(res.hint ? { text: res.hint, action: () => this.dismountActiva() } : null);
      return true;
    }

    // ---- Avatar Stroll / Sit Anywhere Mode ----
    const w = v.walker;
    if (this.seated) {
      const s = this.seated.seat;
      const sp = s.position || s.pos;
      const seatH = s.outdoor ? (s.seatH ?? 0.44) : this.seats.measureSeatTop(s);
      this.seated.swingPhase += dt * 1.9;
      const swAng = s.style === 'swing' ? Math.sin(this.seated.swingPhase) * 0.16 : 0;
      this.avatar.group.position.set(sp.x, sp.y, sp.z);
      this.avatar.group.rotation.set(0, s.yaw, 0);
      this.avatar.updateSeatedRelax(dt, { style: s.style, blend: 1, swingAngle: swAng, seatTop: seatH });
      const a = s.yaw + this.camYawOff + 0.35;
      const aimEye = new THREE.Vector3(sp.x + Math.sin(a) * 3.1, sp.y + 1.95, sp.z + Math.cos(a) * 3.1);
      const aimTgt = new THREE.Vector3(sp.x, sp.y + 1.05, sp.z);
      this.camPos.lerp(aimEye, 1 - Math.exp(-7 * dt));
      this.camLook.lerp(aimTgt, 1 - Math.exp(-8 * dt));
      v.camera.position.copy(this.camPos);
      v.camera.lookAt(this.camLook);
      this._setPrompt({ text: `Stand up [E] · ${s.label}`, action: () => { this.seated = null; } });
      return true;
    }

    // Standard smooth avatar walking with terrain foot IK
    w.update(dt, input);
    const vel = w.velocity || { x: 0, y: 0, z: 0 };
    const spd = Math.hypot(vel.x, vel.z);
    if (spd > 0.15) {
      const moveYaw = Math.atan2(-vel.x, -vel.z);
      this.avatar.group.rotation.y = damp(this.avatar.group.rotation.y, moveYaw, 10, dt);
      this.camYawOff = damp(this.camYawOff, 0, 6, dt);
    } else {
      this.avatar.group.rotation.y = w.yaw;
    }
    this._updateHudCard(
      `${Math.round(spd * 3.6)}`,
      input.run && spd > 2.8 ? 'km/h · Run' : 'km/h',
      'WASD / Arrows walk · Shift run · Drag look · Esc exit',
    );
    this.avatar.group.position.copy(w.position);
    this.avatar.updateLocomotion(dt, {
      position: w.position, yaw: this.avatar.group.rotation.y, pitch: w.pitch,
      velocity: vel, onGround: w.onGround, running: Boolean(input.run && spd > 2.8), walker: w,
    });
    const a = w.yaw + this.camYawOff;
    const dist = 3.45;
    const aimEye = new THREE.Vector3(
      w.position.x + Math.sin(a) * dist * Math.cos(this.camPitch),
      w.position.y + 1.62 + Math.sin(this.camPitch) * dist,
      w.position.z + Math.cos(a) * dist * Math.cos(this.camPitch),
    );
    const aimTgt = new THREE.Vector3(w.position.x, w.position.y + 1.32, w.position.z);
    this.camPos.lerp(aimEye, 1 - Math.exp(-10 * dt));
    this.camLook.lerp(aimTgt, 1 - Math.exp(-12 * dt));
    v.camera.fov = 56; v.camera.updateProjectionMatrix();
    v.camera.position.copy(this.camPos);
    v.camera.up.set(0, 1, 0);
    v.camera.lookAt(this.camLook);

    // Context-sensitive [E] prompt: Mount Activa OR Sit Anywhere!
    if (this.activa.distanceTo(w.position) < 2.95) {
      this._setPrompt({ text: 'Ride Activa [E]', action: () => this.toggleActiva() });
    } else {
      const seat = this.seats.findNearest(w.position, 2.25);
      if (seat) {
        this._setPrompt({
          text: `Sit · ${seat.label} [E]`,
          action: () => { this.seated = { seat, swingPhase: 0 }; },
        });
      } else {
        this._setPrompt(null);
      }
    }
    return true;
  }

  // ---- Clean Docked UI Toolbar ----
  _mountUI() {
    if (typeof document === 'undefined' || !this.viewer.canvas) return;
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const parent = this.viewer.canvas.parentElement;
    if (!parent) return;
    if (typeof getComputedStyle === 'function' && getComputedStyle(parent).position === 'static') {
      parent.style.position = 'relative';
    }

    this.uiRoot = document.createElement('div');
    this.uiRoot.className = 'vlc-root';
    parent.appendChild(this.uiRoot);

    const hostBar = parent.querySelector(':scope > .tools')
      || this.viewer.canvas.closest?.('#home-panel')?.querySelector('.canvas-tools');
    this.toolbar = document.createElement('div');
    this.toolbar.className = `vlc-toolbar ${hostBar ? 'vlc-docked' : 'vlc-floating'}`;
    this.toolbar.setAttribute('aria-label', 'Villa Lago interactive controls');

    const mkBtn = (label, kbd, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vlc-btn';
      b.innerHTML = kbd ? `${label} <span class="vlc-kbd">${kbd}</span>` : label;
      b.setAttribute('aria-pressed', 'false');
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
        b.blur?.();
        this._focusCanvas();
      };
      this.toolbar.appendChild(b);
      return b;
    };

    // 22 Postcard City Views picker
    this.viewSel = document.createElement('select');
    this.viewSel.className = 'vlc-select';
    this.viewSel.setAttribute('aria-label', 'Villa Lago postcard views');
    const ph = document.createElement('option');
    ph.value = ''; ph.textContent = 'City Views…';
    this.viewSel.appendChild(ph);
    for (const p of this.spec.presets || []) {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = p.label;
      this.viewSel.appendChild(o);
    }
    this.viewSel.onchange = () => {
      if (this.viewSel.value) this.applyPreset(this.viewSel.value);
      this.viewSel.blur?.();
      this._focusCanvas();
    };
    this.toolbar.appendChild(this.viewSel);

    // Compact 24-hour sun scrubber
    const sunWrap = document.createElement('label');
    sunWrap.className = 'vlc-sun-wrap';
    sunWrap.title = 'Time of day mood scrubber';
    sunWrap.innerHTML = '<span>☀</span>';
    this.sunSlider = document.createElement('input');
    this.sunSlider.type = 'range'; this.sunSlider.className = 'vlc-sun';
    this.sunSlider.min = '5.5'; this.sunSlider.max = '22.0'; this.sunSlider.step = '0.2'; this.sunSlider.value = '16.0';
    this.sunSlider.oninput = () => this.setTimeOfDay(this.sunSlider.value);
    this.sunSlider.onchange = () => { this.sunSlider.blur?.(); this._focusCanvas(); };
    sunWrap.appendChild(this.sunSlider);
    this.toolbar.appendChild(sunWrap);

    this.btnAvatar = mkBtn('Avatar', 'V', () => this.toggleAvatar());
    this.btnActiva = mkBtn('Activa', 'G', () => this.toggleActiva());
    this.btnBoat = mkBtn('Boat', 'B', () => this.toggleBoat());
    this.btnTram = mkBtn('Tram', 'T', () => this.toggleTram());
    this.btnRain = mkBtn('Rain', 'R', () => this.setRain(this.rainTarget < 0.5));
    this.btnSunset = mkBtn('Sunset', '', () => this.viewer.setGrade(this.viewer.gradeName === 'sunset' ? 'golden' : 'sunset'));
    this.btnAurora = mkBtn('Aurora', 'N', () => this.toggleAurora());
    this.btnAudio = mkBtn('Sound', '', () => { this.audio.setEnabled(!this.audio.enabled); this._syncUI(); });

    (hostBar || this.uiRoot).appendChild(this.toolbar);

    // Contextual action prompt ([E] Sit / Mount Activa / Park)
    this.promptEl = document.createElement('button');
    this.promptEl.type = 'button';
    this.promptEl.className = 'vlc-prompt';
    this.promptEl.hidden = true;
    this.promptEl.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._promptAction?.();
      this.promptEl.blur?.();
      this._focusCanvas();
    };
    this.uiRoot.appendChild(this.promptEl);

    // Compact speedometer & Activa/Boat customization card
    this.cardEl = document.createElement('div');
    this.cardEl.className = 'vlc-card';
    this.cardEl.hidden = true;
    this.cardEl.innerHTML = `
      <div class="vlc-speed"><strong data-spd>0</strong><span data-unit>km/h</span></div>
      <div class="vlc-meta" data-sub></div>
      <div class="vlc-row" data-actions></div>
    `;
    this.uiRoot.appendChild(this.cardEl);
  }

  _setPrompt(cfg) {
    if (!this.promptEl) return;
    if (!cfg) {
      this.promptEl.hidden = true;
      this._promptAction = null;
      return;
    }
    this.promptEl.textContent = cfg.text;
    this.promptEl.hidden = false;
    this._promptAction = cfg.action;
  }

  _updateHudCard(val, unit, sub) {
    if (!this.cardEl) return;
    this.cardEl.querySelector('[data-spd]').textContent = val;
    this.cardEl.querySelector('[data-unit]').textContent = unit;
    this.cardEl.querySelector('[data-sub]').textContent = sub;
  }

  _syncUI() {
    this.btnAvatar?.setAttribute('aria-pressed', String(this.avatarMode && !this.ridingActiva && !this.boating));
    this.btnActiva?.setAttribute('aria-pressed', String(this.ridingActiva));
    this.btnBoat?.setAttribute('aria-pressed', String(this.boating));
    this.btnTram?.setAttribute('aria-pressed', String(this.ridingTram));
    this.btnRain?.setAttribute('aria-pressed', String(this.rainTarget > 0.5));
    this.btnSunset?.setAttribute('aria-pressed', String(this.viewer.gradeName === 'sunset'));
    this.btnAurora?.setAttribute('aria-pressed', String(this.viewer.gradeName === 'aurora'));
    this.btnAudio?.setAttribute('aria-pressed', String(this.audio.enabled));

    if (!this.cardEl) return;
    const actRow = this.cardEl.querySelector('[data-actions]');
    const addMiniTo = (row, txt, fn, pressed = false) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'vlc-btn'; b.textContent = txt;
      b.setAttribute('aria-pressed', String(pressed));
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
        b.blur?.();
        this._focusCanvas();
      };
      row.appendChild(b);
    };
    if (this.ridingActiva) {
      this.cardEl.hidden = false;
      actRow.innerHTML = '';
      addMiniTo(actRow, this.fpActiva ? '3rd Person [C]' : 'Handlebar [C]', () => { this.fpActiva = !this.fpActiva; this._syncUI(); }, this.fpActiva);
      addMiniTo(actRow, 'Light [H]', () => { this.activa.toggleHeadlight(); this.updateLighting(); this._syncUI(); }, this.activa.headlightOn);
      addMiniTo(actRow, 'Horn [L]', () => this.audio.beepHorn());
      addMiniTo(actRow, 'Park [E]', () => this.dismountActiva());
      addMiniTo(actRow, 'Recall', () => this.activa.recallToVilla());
      addMiniTo(actRow, 'Exit [Esc]', () => this.exitToOrbit());
      for (const opt of this.activa.getColorOptions()) {
        const sw = document.createElement('button');
        sw.type = 'button'; sw.className = 'vlc-swatch'; sw.style.background = opt.color;
        sw.title = opt.label;
        sw.setAttribute('aria-pressed', String(this.activa.colorKey === opt.id));
        sw.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.activa.setColor(opt.id);
          this._syncUI();
          sw.blur?.();
          this._focusCanvas();
        };
        actRow.appendChild(sw);
      }
    } else if (this.boating) {
      this.cardEl.hidden = false;
      actRow.innerHTML = '';
      for (const [id, lbl] of [['riva', 'Mahogany Riva'], ['rowboat', 'Rowboat']]) {
        addMiniTo(actRow, lbl, () => {
          this.boats.setCraft(id);
          this._snapBoatCam();
          this.water.invalidateReflection?.();
          this._syncUI();
        }, this.boats.craft === id);
      }
      addMiniTo(actRow, 'Exit [Esc]', () => this.exitToOrbit());
    } else if (this.ridingTram) {
      this.cardEl.hidden = false;
      actRow.innerHTML = '';
      this._updateHudCard('TRAM', 'Sakura Line', 'Scenic outer-rim loop · T or Esc exit');
      addMiniTo(actRow, 'Exit Tram [Esc]', () => this.exitToOrbit());
    } else if (this.avatarMode) {
      this.cardEl.hidden = false;
      actRow.innerHTML = '';
      this._updateHudCard('0', 'km/h', 'WASD / Arrows walk · Shift run · Drag look · Esc exit');
      addMiniTo(actRow, 'Activa [G]', () => this.toggleActiva());
      addMiniTo(actRow, 'Boat [B]', () => this.toggleBoat());
      addMiniTo(actRow, 'Exit [Esc]', () => this.exitToOrbit());
    } else {
      this.cardEl.hidden = true;
    }
  }

  _on(target, evt, fn, opts) {
    if (!target?.addEventListener) return;
    target.addEventListener(evt, fn, opts);
    this.listeners.push([target, evt, fn, opts]);
  }

  _bindEvents() {
    if (typeof window === 'undefined') return;
    this._on(window, 'keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (e.key === 'Escape' && this.isInteractiveActive()) {
        e.preventDefault();
        this.exitToOrbit();
        return;
      }
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'v') { e.preventDefault(); this.toggleAvatar(); }
      else if (k === 'g') { e.preventDefault(); this.toggleActiva(); }
      else if (k === 'b') { e.preventDefault(); this.toggleBoat(); }
      else if (k === 't') { e.preventDefault(); this.toggleTram(); }
      else if (k === 'r') { e.preventDefault(); this.setRain(this.rainTarget < 0.5); }
      else if (k === 'n') { e.preventDefault(); this.toggleAurora(); }
      else if (k === 'e') {
        if (this.ridingActiva) { e.preventDefault(); this.dismountActiva(); }
        else if (this._promptAction) { e.preventDefault(); this._promptAction(); this._focusCanvas(); }
      } else if (k === 'c' && this.ridingActiva) {
        e.preventDefault(); this.fpActiva = !this.fpActiva; this._syncUI(); this._focusCanvas();
      } else if (k === 'h' && this.ridingActiva) {
        e.preventDefault(); this.activa.toggleHeadlight(); this.updateLighting(); this._syncUI(); this._focusCanvas();
      } else if (k === 'l' && this.ridingActiva) {
        e.preventDefault(); this.audio.beepHorn();
      }
    });
    const c = this.viewer.canvas;
    this._on(c, 'pointerdown', (e) => {
      if (this.avatarMode || this.ridingActiva || this.boating) {
        this._dragLook = true; this._lastMouse = { x: e.clientX, y: e.clientY };
      }
    });
    this._on(window, 'pointermove', (e) => {
      if (!this._dragLook) return;
      const dx = e.clientX - this._lastMouse.x, dy = e.clientY - this._lastMouse.y;
      this._lastMouse = { x: e.clientX, y: e.clientY };
      if (this.avatarMode && !this.ridingActiva && !this.boating && !this.seated && this.viewer.walker) {
        this.viewer.walker.yaw -= dx * 0.0052;
      } else {
        this.camYawOff -= dx * 0.006;
      }
      this.camPitch = clamp(this.camPitch + dy * 0.004, -0.05, 0.72);
    });
    const endDrag = () => { this._dragLook = false; };
    this._on(window, 'pointerup', endDrag);
    this._on(window, 'pointercancel', endDrag);
    this._on(window, 'blur', endDrag);
  }

  dispose() {
    for (const [t, evt, fn, opts] of this.listeners) t.removeEventListener(evt, fn, opts);
    this.listeners.length = 0;
    this.toolbar?.remove();
    this.uiRoot?.remove();
    this.viewer.root?.remove(this.group);
    this.viewer.root?.remove(this.avatar.group);
    if (this.viewer.walker?.optionalBVHs) {
      const idx = this.viewer.walker.optionalBVHs.indexOf(this.walkBVH);
      if (idx >= 0) this.viewer.walker.optionalBVHs.splice(idx, 1);
    }
    if (this._origWalkBounds && this.viewer.walker?.bounds) {
      this.viewer.walker.bounds.min.copy(this._origWalkBounds.min);
      this.viewer.walker.bounds.max.copy(this._origWalkBounds.max);
    }
    // Restore original viewer defaults cleanly!
    if (this.viewer.context) this.viewer.context.visible = this._origContextVis;
    if (this.viewer.groundMesh) this.viewer.groundMesh.visible = this._origGroundVis;
    if (this.viewer.controls) {
      this.viewer.controls.maxDistance = this._origMaxDist;
      this.viewer.controls.maxPolarAngle = this._origMaxPolar;
    }
    if (this.viewer.camera) {
      this.viewer.camera.far = this._origFar;
      this.viewer.camera.updateProjectionMatrix();
    }
    if (this.viewer.env?.fog && this._origFogColor && this._origFogDensity !== null) {
      this.viewer.env.fog.color.copy(this._origFogColor);
      this.viewer.env.fog.density = this._origFogDensity;
    }
    if (this.viewer.renderer?.shadowMap && this._origShadowAuto !== null) {
      this.viewer.renderer.shadowMap.autoUpdate = this._origShadowAuto;
      this.viewer.renderer.shadowMap.needsUpdate = true;
    }
    if (this.viewer.aoPass?.setQualityMode && this._origAoMode) {
      this.viewer.aoPass.setQualityMode(this._origAoMode);
    }
    this._walkMerged?.dispose();
    this.terrain.dispose();
    this.water.dispose();
    this.paths.dispose();
    this.bridges.dispose();
    this.boats.dispose();
    this.villas.dispose();
    this.districts.dispose();
    this.heritage.dispose();
    this.lakesideV3.dispose();
    this.tram.dispose();
    this.forest.dispose();
    this.atmosphere.dispose();
    this.activa.dispose();
    for (const r of this._handLanternRes || []) r.dispose?.();
    this.avatar.dispose?.();
    this.audio.dispose();
  }
}
