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
import { raycastGroundBVH, springDamper } from '../bungalow-live/ik.js';
import { s2t } from './geo.js';
import { chainCompile, createSharedLookdevUniforms, patchBotanicalCard, patchTactilePaving, patchWinterSnowRoof, sanitizeDielectricMeshes, stepGroundWet } from './pbr.js';
import { sampleWindGust, stepPendulum } from './physics.js';
import { buildMeadowGrass } from './meadow-grass.js';
import { LakeCityCSM } from './csm.js';
import { PassScheduler } from './pass-scheduler.js';
import { LampSlots, TopN } from '../light-fade.js';
import { quantizeStaticGeometry, stripUnusedUVs } from './geometry-quantize.js';
import { decorateVertexRMDebugMaterial, mergeStaticDraws } from './draw-merge.js';
import { CellCull } from './cell-cull.js';
import { weldStatics } from './weld.js';
import { buildAmbientLife } from './life.js';
import { LakeCityAssetPack, releasePMREMScratchAfterUse } from './assets.js';
import { LakeCityCompressedTextures, isPackedNormalTexture, toPackedNormalTexture } from './compressed-textures.js';
import { createTerrainSampler, buildTerrain } from './terrain.js';
import { buildWater } from './water.js';
import { buildPaths } from './paths.js';
import { buildBridgesAndProps } from './bridges-props.js';
import { buildBoats } from './boats.js';
import { BoatAudio } from './boat-audio.js';
import { FlowerHill } from '../dream-city/flower-hill.js';
import { FloatLeaves } from './float-leaves.js';
import { HULLS } from './boat-dynamics.js';
import { poseHelm, poseRowing } from './boat-pose.js';
import { buildVillasAndLandmarks, clearShowcaseDecodeCache } from './villas.js';
import { buildDistricts } from './districts.js';
import { buildOpenMarket } from './market.js';
import { buildHeritagePalaces } from './palaces-heritage.js';
import { buildDiwaliLayer } from './diwali.js';
import { buildDiwaliAvatarsLayer } from './diwali-avatars.js';
import { characterTelemetry, patchHeroAvatarNorthIndianFace } from './people-kit.js';
import { buildWinterChristmasLayer } from './winter-christmas.js';
import { buildLakesideV3 } from './lakeside-v3.js';
import { buildForest } from './forest.js';
import { buildSakuraTram } from './tram.js';
import { buildAtmosphere } from './atmosphere.js';
import { LakeCityAudio } from './audio.js';
import { DrivableActiva } from './activa.js';
import { RealismTelemetry } from './realism.js';
import { FootPlanter } from './foot-planter.js';
import { AvatarLook, stepWetness } from './avatar-look.js';
import { buildTreeCamera, pathRibbonTest } from './tree-camera.js';
import { BENCH_META, LOWER_S, RISE_S, SEAT_RECLINE, applyTrunkLean, armrestContact, armrestReach, lowerCurves, planSeat, reachArmrest, settleHands, riseCurves, stepArmWeight } from './seat-sequence.js';
import { ChaiRitual } from './chai-ritual.js';
import { DreamCity } from '../dream-city/index.js';
import { KrishnaWorld } from '../krishna-world/index.js';
import { krishnaStub } from '../krishna-world/stubs.js';
import { buildKrishnaTerrain, createKrishnaSampler } from '../krishna-world/terrain.js';
// >>> dream-real: fixed-rotation shadow filtering while Dream Lake City is loaded (inert for Bungalow Lake City)
import { installDreamShadowFix } from '../dream-city/real-surfaces.js';
// <<< dream-real

const _footFx = new THREE.Vector3();
const _camDirTmp = new THREE.Vector3();
const _bodyRayDir = new THREE.Vector3();
const _bodyRayAlong = new THREE.Vector3();
const _seatRouteO = new THREE.Vector3();
const _seatRouteA = new THREE.Vector3();
const _camTgtTmp = new THREE.Vector3();
const _camEyeTmp = new THREE.Vector3();
const _npcFrustum = new THREE.Frustum();
const _npcViewProj = new THREE.Matrix4();
const _npcSphere = new THREE.Sphere();
const STEP_SMOOTH_OMEGA = 13;    // 1/s: the body catches up with a kerb or stair snap in about a quarter second
// Third-person over-the-shoulder camera: 3.2 m back from a pivot 0.42 m right of the neck, widening from 56 to
// 60 deg with speed; the foot-plant proof camera (C cycles it in) 0.55 m up, 2.2 m to the side.
const OTS = { back: 3.2, shoulder: 0.42, pivotY: 1.5, lookAhead: 6, pitch0: 0.12, fov0: 56, fov1: 60, pad: 0.18, minDist: 0.22, clear: 0.15, canopyClear: 0.6 };
const FOOT_CAM = { side: 2.2, height: 0.55, fov: 50 };
const AVATAR_CAMS = ['ots', 'fp', 'foot'];
// Bones a pose fade carries over between the seat transitions and walking (the legs belong to the foot planter).
const FADE_SKIP = new Set(['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']);
// Carry one avatar's motion over to another of the same class mid-stride: gait phase, blends, springs, foot locks.
function copyAvatarMotion(from, to) {
  for (const [k, v] of Object.entries(from)) {
    if (k === 'visible' || k === 'firstPerson' || k === 'preset' || k === 'footContacts') continue;
    if (typeof v === 'number' || typeof v === 'boolean' || v === null) { to[k] = v; continue; }
    const t = to[k];
    if (v && t && Object.getPrototypeOf(v) === Object.prototype && Object.getPrototypeOf(t) === Object.prototype
      && Object.values(v).every((x) => typeof x === 'number' || typeof x === 'boolean')) Object.assign(t, v);
  }
}
const _fadeQ = new THREE.Quaternion();
const smooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Skin maps every playable avatar shares with the first (same images; the eye texture differs per character).
const SHARED_AVATAR_SLOTS = ['map', 'roughnessMap', 'normalMap'];
function shareAvatarMaps(base, av) {
  if (base === av) return;
  for (let i = 0; i < av.materials.length; i++) {
    const m = av.materials[i], bm = base.materials[i];
    if (!m || !bm) continue;
    for (const slot of SHARED_AVATAR_SLOTS) {
      const t = m[slot], bt = bm[slot];
      if (!t || !bt || t === bt) continue;
      const same = (t.image?.src && t.image.src === bt.image?.src) || (slot === 'normalMap' && m === av.skinMesh?.material);
      if (!same) continue;
      m[slot] = bt;
      m.needsUpdate = true;
      t.dispose();
      const k = av.textures.indexOf(t);
      if (k >= 0) av.textures.splice(k, 1);
    }
  }
}
const STYLE_ID = 'vlc-live-style-v1';
const CSS = `
.vlc-root{position:absolute;inset:0;pointer-events:none;z-index:6;font:500 12px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;color:#f7f5f0}
.vlc-toolbar.vlc-floating{position:absolute;right:14px;top:12px;pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:6px 9px;border-radius:12px;background:rgba(17,24,22,.82);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(12px);box-shadow:0 8px 24px rgba(0,0,0,.30);max-width:calc(100% - 28px)}
.vlc-toolbar.vlc-docked{margin-inline-start:auto;pointer-events:auto;display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px;padding:0;background:transparent;border:none;box-shadow:none}
.vlc-btn{appearance:none;pointer-events:auto;cursor:pointer;display:inline-flex;align-items:center;gap:5px;min-block-size:29px;padding:4px 9px;border-radius:7px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.09);color:#f7f5f0;font:600 11.5px/1.2 system-ui,sans-serif;white-space:nowrap}
.vlc-btn[aria-pressed="true"]{background:#d9a85b;color:#141817;border-color:#f4d399}
.vlc-docked .vlc-btn{min-block-size:28px;padding:4px 7.5px;border-radius:6px;border:1px solid #cfd5ca;background:#f9f8f1eb;color:#243b2d;font:600 11.2px/1.2 system-ui,sans-serif}
.vlc-docked .vlc-btn[aria-pressed="true"]{background:#243b2d;color:#fff;border-color:#243b2d;box-shadow:inset 0 -2px 0 #d9a85b}
.vlc-btn:hover{filter:brightness(1.08)}
.vlc-kbd{display:inline-block;padding:1px 4px;border-radius:3px;font:600 9.5px/1.25 system-ui;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.24);color:inherit}
.vlc-docked .vlc-kbd{background:rgba(36,59,45,.10);border-color:rgba(36,59,45,.25)}
.vlc-select{min-block-size:28px;max-width:146px;padding:3px 6px;border-radius:7px;border:1px solid rgba(255,255,255,.24);background:rgba(20,28,26,.88);color:#f7f5f0;font:600 11px system-ui;pointer-events:auto;cursor:pointer}
.vlc-docked .vlc-select{min-block-size:28px;border:1px solid #cfd5ca;background:#f9f8f1eb;color:#243b2d}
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
.vlc-sun{width:58px;accent-color:#d9a85b;cursor:pointer}
.vlc-btn.vlc-glacier-on{background:linear-gradient(135deg,#cde8f8,#e8f5ff);color:#0f2636;border-color:#9fd3f0}
.vlc-docked .vlc-btn.vlc-glacier-on{background:#1b4965;color:#eef8ff;border-color:#1b4965;box-shadow:inset 0 -2px 0 #8fd3f4}
.vlc-docked .vlc-btn.vlc-glacier-on .vlc-kbd{background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.36);color:#eef8ff}
.vlc-glacier-pop{position:absolute;pointer-events:auto;width:274px;max-height:calc(100vh - 96px);overflow-y:auto;padding:12px 13px;border-radius:13px;background:rgba(14,22,28,.88);border:1px solid rgba(190,226,248,.28);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 14px 34px rgba(0,0,0,.44);color:#f2f8fc;z-index:12}
.vlc-glacier-pop[hidden]{display:none}
.vlc-gp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;padding-bottom:7px;border-bottom:1px solid rgba(255,255,255,.12)}
.vlc-gp-title{font:700 12.5px/1.2 system-ui,sans-serif;letter-spacing:.01em;color:#eaf6ff}
.vlc-gp-sub{font:500 10.5px/1.25 system-ui,sans-serif;color:rgba(216,236,248,.76);margin-top:2px}
.vlc-gp-list{display:flex;flex-direction:column;gap:5px;margin-bottom:9px}
.vlc-gp-item{appearance:none;width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#eef6fb;font:600 11.5px/1.25 system-ui,sans-serif;cursor:pointer;text-align:left;transition:background .15s,border-color .15s}
.vlc-gp-item:hover{background:rgba(255,255,255,.12)}
.vlc-gp-item[aria-checked="true"]{background:rgba(164,218,248,.22);border-color:rgba(182,228,255,.55);color:#ffffff}
.vlc-gp-pill{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:999px;font:650 10px/1.25 system-ui,sans-serif;background:rgba(36,118,136,.32);border:1px solid rgba(110,196,214,.35);color:#b8e6f0;white-space:nowrap}
.vlc-gp-item[aria-checked="true"] .vlc-gp-pill{background:rgba(224,244,255,.92);border-color:#ffffff;color:#123247}
.vlc-gp-foot{display:flex;flex-wrap:wrap;gap:5px;padding-top:8px;border-top:1px solid rgba(255,255,255,.12)}
.vlc-gp-foot .vlc-btn{flex:1 1 auto;justify-content:center;font-size:11px;min-block-size:28px;padding:4px 7px}
.vlc-glacier-pop .vlc-btn[aria-pressed="true"]{background:#c5e7fb;color:#0e2536;border-color:#e4f5ff}
.vlc-btn.vlc-diwali-on{background:linear-gradient(135deg,#e8b44c,#f5d682);color:#1f1407;border-color:#fae09c;box-shadow:0 0 12px rgba(235,176,68,.38)}
.vlc-docked .vlc-btn.vlc-diwali-on{background:#6b3410;color:#ffebc2;border-color:#d89c3a;box-shadow:inset 0 -2px 0 #f4c65c}
.vlc-docked .vlc-btn.vlc-diwali-on .vlc-kbd{background:rgba(255,224,156,.18);border-color:rgba(255,224,156,.42);color:#ffebc2}
.vlc-diwali-pop{position:absolute;pointer-events:auto;width:304px;max-height:calc(100vh - 96px);overflow-y:auto;padding:12px 14px;border-radius:14px;background:rgba(20,15,12,.90);border:1px solid rgba(242,196,104,.38);backdrop-filter:blur(15px);-webkit-backdrop-filter:blur(15px);box-shadow:0 16px 38px rgba(0,0,0,.52),0 0 24px rgba(230,162,48,.12);color:#fdf6e8;z-index:13}
.vlc-diwali-pop[hidden]{display:none}
.vlc-dp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px;padding-bottom:8px;border-bottom:1px solid rgba(242,196,104,.20)}
.vlc-dp-title{font:700 13px/1.2 system-ui,sans-serif;letter-spacing:.01em;color:#fce4a8}
.vlc-dp-sub{font:500 10.5px/1.25 system-ui,sans-serif;color:rgba(246,222,178,.74);margin-top:2px}
.vlc-dp-master{appearance:none;width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;margin-bottom:8px;border-radius:9px;border:1px solid rgba(242,196,104,.42);background:rgba(242,196,104,.12);color:#fff6e2;font:700 12px/1.2 system-ui,sans-serif;cursor:pointer;transition:background .15s,border-color .15s}
.vlc-dp-master[aria-checked="true"]{background:linear-gradient(135deg,rgba(232,172,62,.92),rgba(246,208,118,.94));border-color:#fff0be;color:#1f1306}
.vlc-dp-pill{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font:700 10px/1.25 system-ui,sans-serif;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.20);color:#f3dfc0}
.vlc-dp-master[aria-checked="true"] .vlc-dp-pill{background:#231407;border-color:#231407;color:#fce2a2}
.vlc-dp-list{display:flex;flex-direction:column;gap:4px;margin-bottom:10px}
.vlc-dp-item{appearance:none;width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5.5px 9px;border-radius:8px;border:1px solid rgba(242,196,104,.16);background:rgba(255,255,255,.05);color:#f7ead3;font:600 11.2px/1.25 system-ui,sans-serif;cursor:pointer;text-align:left;transition:background .15s,border-color .15s}
.vlc-dp-item:hover{background:rgba(242,196,104,.14)}
.vlc-dp-item[aria-checked="true"]{background:rgba(232,172,62,.22);border-color:rgba(245,204,116,.54);color:#fff8ea}
.vlc-dp-item[aria-checked="true"] .vlc-dp-pill{background:#f2c96b;border-color:#fce2a4;color:#241506}
.vlc-dp-sec{font:700 10px/1.2 system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em;color:rgba(242,204,132,.76);margin:8px 0 6px}
.vlc-spot-grid{display:grid;grid-template-columns:1fr;gap:5px}
.vlc-spot-btn{appearance:none;width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6.5px 10px;border-radius:8px;border:1px solid rgba(242,196,104,.24);background:rgba(255,244,220,.07);color:#fdf2dc;font:600 11.2px/1.25 system-ui,sans-serif;cursor:pointer;text-align:left;transition:background .15s,border-color .15s}
.vlc-spot-btn:hover{background:rgba(242,196,104,.22);border-color:rgba(245,206,120,.65);color:#ffffff}
.vlc-atmo-pop{position:absolute;pointer-events:auto;width:272px;max-height:calc(100vh - 96px);overflow-y:auto;padding:12px 13px;border-radius:13px;background:rgba(16,22,26,.90);border:1px solid rgba(255,255,255,.22);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 14px 34px rgba(0,0,0,.46);color:#f4f7fa;z-index:12}
.vlc-atmo-pop[hidden]{display:none}
.vlc-mood-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:5px;margin-bottom:9px}
.vlc-mood-btn{appearance:none;padding:6px 8px;border-radius:8px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#eef4f8;font:600 11.2px/1.2 system-ui,sans-serif;cursor:pointer;text-align:center}
.vlc-mood-btn:hover{background:rgba(255,255,255,.15)}
.vlc-mood-btn[aria-pressed="true"]{background:#d9a85b;border-color:#f5d599;color:#141817}
.vlc-atmo-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:7px;margin-top:6px;border-top:1px solid rgba(255,255,255,.12);font:600 11px system-ui}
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

// Objects photoreal cinema mode hides by name (kept out of the static draw merge so the toggle still finds them).
const PHOTOREAL_HIDE_NAMES = new Set([
  'vlc-life-residents',
  'vlc-life-umbrellas', 'vlc-life-hand-lanterns',
  'vlc-life-peacock-body', 'vlc-life-peacock-legs', 'vlc-life-peacock-plume',
  'vlc-contact-shadows',
  'vlc-swans-body', 'vlc-swans-beak', 'vlc-swans-wake',
  'vlc-v3-horse', 'vlc-v3-carriage',
]);

export class LakeCityController {
  static async createAsync(viewer, spec, { onProgress = null, yieldFn = null, isAborted = null } = {}) {
    const lc = new LakeCityController(viewer, spec, true);
    const stepYield = yieldFn || (() => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((r) => setTimeout(r, 0))));
    const phases = lc._createBuildPhases(viewer, spec);
    for (let i = 0; i < phases.length; i++) {
      if (isAborted?.()) {
        lc.dispose();
        return null;
      }
      const [label, fn] = phases[i];
      onProgress?.(label, (i + 1) / phases.length);
      fn();
      if (i + 1 < phases.length) await stepYield();
    }
    if (isAborted?.()) {
      lc.dispose();
      return null;
    }
    return lc;
  }

  constructor(viewer, spec, _deferBuild = false) {
    this.viewer = viewer;
    this.spec = spec;
    this.listeners = [];
    this.group = new THREE.Group();
    this.group.name = 'villa-lago-lake-city';
    this._disposed = false;
    this.prewarmReady = Promise.resolve();
    // >>> dream-real: Dream only; released in dispose()
    this._dreamShadowFix = spec?.dream?.enabled || spec?.krishnaWorld?.enabled ? installDreamShadowFix() : null;
    // <<< dream-real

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

    if (!_deferBuild) {
      for (const [, fn] of this._createBuildPhases(viewer, spec)) fn();
    }
  }

  _createBuildPhases(viewer, spec) {
    let allExtraObs = null;
    // krishna-world brings its own land and people: the city's layers stand aside for inert stand-ins of the same shape
    const kw = spec.krishnaWorld?.enabled ? spec.krishnaWorld : null;
    return [
      ['Carving valley terrain…', () => {
        // Shared synchronized wind, sun, weather & world-clock uniforms across water, foliage, paving & windows
        this.sharedUniforms = createSharedLookdevUniforms(spec.lake?.waterZ ?? -1.32);
        // Build all modular lake city layers deterministically
        this.sampler = kw ? createKrishnaSampler(spec) : createTerrainSampler(spec);
        this.terrain = kw ? buildKrishnaTerrain(viewer, spec, this.sampler, this.sharedUniforms) : buildTerrain(viewer, spec, this.sampler, this.sharedUniforms);
      }],
      ['Building lake, paths & bridges…', () => {
        this.water = buildWater(viewer, spec, this.sampler, this.sharedUniforms);
        this.sampler.setFrozenLookup((id) => this.water.isBodyFrozen?.(id) ?? false);
        this.paths = kw ? krishnaStub('paths') : buildPaths(viewer, spec, this.sampler, this.sharedUniforms);
        this.bridges = kw ? krishnaStub('bridges') : buildBridgesAndProps(viewer, spec, this.sampler, this.sharedUniforms);
        this.boats = buildBoats(spec, this.sampler, this.sharedUniforms);
        this.boats.linkWater(this.water);
      }],
      ['Placing showcase villas & districts…', () => {
        this.villas = kw ? krishnaStub('villas') : buildVillasAndLandmarks(viewer, spec, this.sampler, this.sharedUniforms);
        this.districts = kw ? krishnaStub('districts') : buildDistricts(viewer, spec, this.sampler, this.sharedUniforms);
        this.market = kw ? krishnaStub('market') : buildOpenMarket(viewer, spec, this.sampler, this.sharedUniforms);
      }],
      ['Building lakeside heritage & tram…', () => {
        this.heritage = kw ? krishnaStub('heritage') : buildHeritagePalaces(viewer, spec, this.sampler, this.sharedUniforms);
        this.diwali = kw ? krishnaStub('diwali') : buildDiwaliLayer(viewer, spec, this.sampler, this.heritage, this.sharedUniforms);
        this.winterChristmas = kw ? krishnaStub('winterChristmas') : buildWinterChristmasLayer(viewer, spec, this.sampler, this.sharedUniforms);
        this.lakesideV3 = kw ? krishnaStub('lakesideV3') : buildLakesideV3(viewer, spec, this.sampler, this.terrain.group, this.sharedUniforms);
        this.tram = kw ? krishnaStub('tram') : buildSakuraTram(viewer, spec, this.sampler);
        // Opt-in Dream Lake City extension (scene.lakeCityWorld.dream): never constructed for Bungalow Lake City.
        this.dream = spec.dream?.enabled ? new DreamCity(this, viewer, spec) : null;
        // Shri Krishna's World (scene.lakeCityWorld.krishnaWorld): four realms on the same engine, in the same place in the build
        if (kw) this.dream = this.krishna = new KrishnaWorld(this, viewer, spec);
        this.dream?.buildWorld();
        if (spec.dream?.enabled) { this.floatLeaves = new FloatLeaves({ bodyAt: (x, y, pad) => this.sampler.waterBodyAt(x, y, pad) }); this.group.add(this.floatLeaves.mesh); }
      }],
      ['Planting lakeside forests & avatars…', () => {
        const extraPlants = [
          ...(this.paths.planterPlants || []),
          ...(this.villas.villaPlants || []),
          ...(this.districts.districtPlants || []),
          ...(this.heritage.heritagePlants || []),
          ...(this.lakesideV3.v3Plants || []),
          ...(this.dream?.plants || []),
        ];
        this.forest = buildForest(viewer, spec, this.sampler, extraPlants);
        this.treeCam = buildTreeCamera(this.forest.trees, { onPath: pathRibbonTest(spec.paths) });
        if (spec.dream?.enabled && spec.districts?.hokkaidoHill && viewer.vegetation) { this.flowerHill = new FlowerHill({ hill: spec.districts.hokkaidoHill, sampler: this.sampler, material: viewer.vegetation.lazyMaterial('dreamLeaf') }); this.group.add(this.flowerHill.group); }
        if (spec.dream?.enabled) viewer.env.gradeOverrides = { overcast: { twilight: { zenith: '#8f9ba3', horizon: '#c0c9ce', glow: '#e4e6e4', glowStrength: 0.22, glowWidth: 0.3, belt: '#b4bec4', ground: '#5b6250', level: 1, halo: false } } };
        // The drawn day sky measured 4 times (golden: 3 times) the light of the photographed skies the city is tuned for: an
        // offline copy, which has only the drawn one, had pale shade and no depth, and a served one until its sky arrived.
        if (spec.dream?.enabled) viewer.env.ownSkyLevel = { day: 0.25, golden: 0.36 };
        this.atmosphere = buildAtmosphere(viewer, spec);
        const fountainObs = (spec.piazzas || [])
          .filter((p) => p.fountain)
          .map((p) => ({ kind: 'circle', cx: p.center[0], cy: p.center[1], r: 2.28, label: 'bellagio-fountain' }));
        allExtraObs = [
          ...(this.lakesideV3.extraObstacles || []),
          ...(this.paths.planterObstacles || []),
          ...(this.heritage.heritageObstacles || []),
          ...(this.bridges.benchObstacles || []),
          ...(this.market.marketObstacles || []),
          ...fountainObs,
        ];
        // Playable avatars on the shared 30-bone skeleton (P switches): constructed BEFORE ambient life & Diwali
        // avatars so every sculpted citizen borrows the hero's ALREADY-RESIDENT BC7 skin maps (0 MB extra body VRAM!).
        const heroPreset = spec.avatar?.preset || 'nathan';
        const rosterPresets = [heroPreset, ...(spec.avatar?.roster || ['companion'])].filter((p, i, a) => a.indexOf(p) === i);
        this.avatars = rosterPresets.map((preset) => new RealisticAvatar(preset));
        this.avatar = this.avatars[0];
        for (const av of this.avatars) {
          shareAvatarMaps(this.avatar, av);
          sanitizeDielectricMeshes(av.group);
          // Opt-in Lake City clean fair North Indian facial refinement (zero grey stubble, never touches BP2!)
          patchHeroAvatarNorthIndianFace(av, av.preset === 'companion'
            ? { skinTint: '#f2d8c0', groomShadow: 0.16 }
            : { skinTint: '#fbe4d0', groomShadow: 0.0 });
          av.setVisible(false);
          viewer.root.add(av.group);
        }
      }],
      ['Growing meadow grass & ambient life…', () => {
        this.life = kw ? krishnaStub('life') : buildAmbientLife(viewer, spec, this.sampler, allExtraObs, this.market.stallAnchors || [], this.avatar);
        const grassObs = [...allExtraObs, ...(this.villas.apronExclusions || []), ...(this.dream?.grassObstacles || [])];
        this.meadowGrass = buildMeadowGrass(viewer, spec, this.sampler, this.sharedUniforms, grassObs, this.dream?.grassPlanting /* >>> dream-veg: Dream lawns <<< */);
        this.audio = new LakeCityAudio();
        this.audio.setMarketSources(this.market.audioAnchors);
        // [E] at the tapri: chai poured, carried to a lakeside café chair and sipped there
        this.chai = new ChaiRitual(this);
        this.activa = new DrivableActiva(viewer, spec, this.sampler);
        this.activa.setExtraObstacles(allExtraObs);
        this.activa.setRajpathSamples(this.heritage.rajpathSamples || []);

        this.group.add(
          this.terrain.group,
          this.water.group,
          this.paths.group,
          this.bridges.group,
          this.boats.group,
          this.villas.group,
          this.districts.group,
          this.market.group,
          this.heritage.group,
          this.diwali.group,
          this.winterChristmas.group,
          this.lakesideV3.group,
          this.tram.group,
          this.forest.group,
          this.atmosphere.group,
          this.life.group,
          this.meadowGrass.group,
          this.activa.group,
        );
        if (this.dream) this.group.add(this.dream.group, this.dream.liveGroup);
        // Guarantee every opaque non-emissive dielectric Lake City vertex/material color sits in linear Y [0.032, 0.84].
        sanitizeDielectricMeshes(this.group);
        viewer.root.add(this.group);
      }],
      ['Optimizing shadows & draw calls…', () => {
        this._initCsmAndDrawMerges(viewer);
      }],
      ['Preparing walkable valley & lighting…', () => {
        this._finalizeLakeCityInit(viewer, spec);
      }],
    ];
  }

  _initCsmAndDrawMerges(viewer) {
    // Safe opt-in 3-split texel-snapped Cascaded Shadow Maps (never mutates global THREE.ShaderChunk)
    this.csm = new LakeCityCSM(viewer);
    // At most one heavy off-screen refresh (shadow cascades, sun shadow, planar/pond reflection) per frame.
    this.passScheduler = new PassScheduler();
    this.csm.scheduler = this.passScheduler;
    this.water.setPassScheduler?.(this.passScheduler);
    const csmPatchGroups = [
      this.terrain.group, this.paths.group, this.bridges.group,
      this.villas.group, this.districts.group, this.market.group, this.heritage.group, this.lakesideV3.group,
      ...(this.dream ? [this.dream.group] : []),
    ];
    const seenCsmMats = new Set();
    const skipCsmNames = new Set([
      'vlc-v3-flowers', 'vlc-v3-wisteria', 'vlc-v3-leaf-cards', 'vlc-v3-lamp-glow',
      'vlc-v3-step-led', 'vlc-v3-windows', 'vlc-paths-bloomCard', 'vlc-paths-edge-tufts',
      'vlc-v3-sycamore-canopy', 'vlc-mountain-amphitheatre', 'vlc-range-firs',
    ]);
    // Fewer draws: fold static same-shader parts of the district modules together (roughness/metalness per vertex).
    // Must run before CSM patching, quantisation and the first upload; modules' lighting updates are probed so
    // materials they animate (rain-wet roughness, env boosts) stay separate. window.__vlcNoDrawMerge = true (set
    // before load) keeps every part on its own, for A/B checks.
    const drawMergeOn = !globalThis.__vlcNoDrawMerge;
    this.staticMerge = mergeStaticDraws({
      groups: drawMergeOn ? [this.villas.group, this.districts.group, this.paths.group, this.bridges.group, this.heritage.group, this.lakesideV3.group, ...(this.dream ? this.dream.staticGroups : [])] : [],
      excludeNames: new Set([...skipCsmNames, ...PHOTOREAL_HIDE_NAMES, 'vlc-v3-cobble', 'vlc-v3-drystone', 'vlc-paths-hex', 'vlc-water-scala-blu-pool-1']),
      botcardPatch: (m) => patchBotanicalCard(m, this.sharedUniforms, { perVertex: true }),
      probeDynamic: (check) => {
        for (const [grade, rain, diwali] of [['day', 0, false], ['night', 1, true], ['golden', 0.5, false], ['overcast', 1, false], ['dusk', 0.25, true]]) {
          this.villas.updateLighting?.(grade, rain);
          this.districts.updateLighting?.(grade, rain);
          this.paths.updateLighting?.(grade, rain);
          this.bridges.updateLighting?.(grade, rain);
          this.heritage.updateLighting?.(grade, rain, diwali);
          this.lakesideV3.updateLighting?.(grade, rain);
          this.dream?.updateLighting(grade, rain);
          check();
        }
      },
    });
    if (this.staticMerge.group) {
      this.group.add(this.staticMerge.group);
      csmPatchGroups.push(this.staticMerge.group);
    }
    for (const grp of csmPatchGroups) {
      grp.traverse((o) => {
        if (!o.isMesh || !o.receiveShadow || skipCsmNames.has(o.name)) return;
        const m = o.material;
        if (m && m.isMeshStandardMaterial && !m.transparent && !seenCsmMats.has(m)) {
          seenCsmMats.add(m);
          this.csm.patchMaterial(m);
          if (o.name !== 'vlc-valley-terrain' && !m.userData?.__vlcTactile && !(m.alphaTest > 0)) {
            patchWinterSnowRoof(m, this.sharedUniforms);
          }
        }
      });
    }
    // Patch Villa Aurelia hero solid-batch materials for crisp C0/C1/C2 contact shadows, tactile rain puddles & opt-in Winter Snow roofs!
    const wetHeroKeys = new Set(['hb-hex', 'hb-hex-yellow', 'bp2-step-stone', 'lc-limestone', 'floor-red-oxide']);
    this._patchHeroSolidGroup = (rootGrp) => {
      if (!rootGrp) return;
      rootGrp.traverse((o) => {
        if (!o.isMesh || !o.receiveShadow || !o.material || !o.material.isMeshStandardMaterial || o.material.transparent) return;
        if (!seenCsmMats.has(o.material)) {
          seenCsmMats.add(o.material);
          this.csm.patchMaterial(o.material);
        }
        const tag = String(o.userData?.heroWetMat || o.userData?.matBase || o.name || '');
        if ([...wetHeroKeys].some((k) => tag.includes(k))) {
          patchTactilePaving(o.material, this.sharedUniforms, { porosity: 0.54, mossAmt: 0.22, puddleBias: 0.04, crownPolish: 0.14 });
        } else if (!o.material.userData?.__vlcTactile && !(o.material.alphaTest > 0)) {
          patchWinterSnowRoof(o.material, this.sharedUniforms);
        }
      });
    };
    // Same draw merge for the hero villa's static batch (before its CSM/puddle patches; wet materials stay apart).
    this.heroMerge = viewer._lcSolidGroup && drawMergeOn ? mergeStaticDraws({
      groups: [viewer._lcSolidGroup],
      into: viewer._lcSolidGroup,
      excludeMesh: (o) => [...wetHeroKeys].some((k) => String(o.userData?.heroWetMat || o.userData?.matBase || o.name || '').includes(k)),
      onMerged: (mesh, sources) => {
        // The viewer disposes and raycasts its static batch list: swap the sources for the merged mesh.
        const list = viewer._lcStaticMerged;
        for (const src of sources) {
          const i = list ? list.indexOf(src) : -1;
          if (i >= 0) list.splice(i, 1);
          src.geometry.dispose();
          if (src.userData?.ownedMat && src.userData.baseMaterial && src.userData.baseMaterial !== mesh.material) src.userData.baseMaterial.dispose();
        }
        mesh.userData.baseMaterial = mesh.material;
        mesh.userData.ownedMat = mesh.material.userData?.__vlcMergedRM === true;
        list?.push(mesh);
      },
      name: 'hero-solid-merged-static',
    }) : null;
    this._patchHeroSolidGroup(viewer._lcSolidGroup);
    if (viewer.materials?.cache) {
      for (const [key, mat] of viewer.materials.cache.entries()) {
        const base = key.split('|')[0];
        if (wetHeroKeys.has(base)) {
          patchTactilePaving(mat, this.sharedUniforms, { porosity: 0.54, mossAmt: 0.22, puddleBias: 0.04, crownPolish: 0.14 });
        }
      }
    }
    // >>> dream-real: Dream Lake City's surface realism (dream-city/real-surfaces.js) chains one more patch onto the
    // built city's opaque materials before the first compile. Bungalow Lake City has no this.dream: untouched.
    if (this.dream) this.dream.patchRealSurfaces([this.group, viewer._lcSolidGroup]);
    // <<< dream-real
    // Non-shadow-casting / transparent / alpha-card micro-objects skipped during CSM & water depth passes
    const lifeNonShadow = [
      ...(Array.isArray(this.life.nonShadowObjects) ? this.life.nonShadowObjects : []),
      ...(Array.isArray(this.market.nonShadowObjects) ? this.market.nonShadowObjects : []),
      ...(Array.isArray(this.diwali.nonShadowObjects) ? this.diwali.nonShadowObjects : []),
      ...(Array.isArray(this.winterChristmas.nonShadowObjects) ? this.winterChristmas.nonShadowObjects : []),
    ];
    this._csmHideList = [this.water.group, this.atmosphere.group, this.meadowGrass?.mesh, ...lifeNonShadow].filter(Boolean);
    this.group.traverse((o) => {
      if (o.isMesh && (skipCsmNames.has(o.name) || o.material?.transparent || o.name.startsWith('vlc-water-'))) {
        this._csmHideList.push(o);
      }
    });
    const mtnMesh = this.terrain.group.getObjectByName('vlc-mountain-amphitheatre');
    this.water.setDepthHideList?.([this.atmosphere.group, mtnMesh, this.meadowGrass?.mesh, ...lifeNonShadow].filter(Boolean));
  }

  _finalizeLakeCityInit(viewer, spec) {
    // Unified walkable BVH registered on viewer.walker.optionalBVHs so Nathan & Activa stay grounded
    // across carved valley terrain, arched bridges, teak piers, stairs, stepping stones & open lawns!
    this._walkMerged = mergePositionGeos([
      this.terrain.walkGeometry,
      this.paths.walkGeometry,
      this.paths.obstacleGeometry,
      this.bridges.walkGeometry,
      this.bridges.obstacleGeometry,
      this.villas.walkGeometry,
      this.villas.obstacleGeometry,
      this.districts.walkGeometry,
      this.districts.obstacleGeometry,
      this.market.walkGeometry,
      this.market.obstacleGeometry,
      this.heritage.walkGeometry,
      this.heritage.obstacleGeometry,
      this.lakesideV3.walkGeometry,
      this.lakesideV3.obstacleGeometry,
      this.tram.walkGeometry,
      this.dream?.walkGeometry,
      this.dream?.obstacleGeometry,
    ]);
    this.walkBVH = new MeshBVH(this._walkMerged, { maxLeafSize: 8 });
    // Pre-build per-body { barrierBVH, iceFloorBVH } ONCE at init so freezing/thawing any lake swaps colliders in < 0.05 ms!
    this._waterBodyBVHs = {};
    this._invisibleBarrierBVHs = new Set();
    for (const [bodyId, cols] of Object.entries(this.terrain.waterColliderGeos || {})) {
      const barrierBVH = cols.barrierGeo?.attributes?.position?.count > 0
        ? new MeshBVH(cols.barrierGeo, { maxLeafSize: 8 }) : null;
      const iceFloorBVH = cols.iceFloorGeo?.attributes?.position?.count > 0
        ? new MeshBVH(cols.iceFloorGeo, { maxLeafSize: 8 }) : null;
      this._waterBodyBVHs[bodyId] = { barrierBVH, iceFloorBVH };
      if (barrierBVH) this._invisibleBarrierBVHs.add(barrierBVH);
    }
    if (viewer.walker) {
      viewer.walker.optionalBVHs ||= [];
      viewer.walker.optionalBVHs.push(this.walkBVH);
      // tree trunks are solid (the cameras read the walker's colliders too)
      if (this.treeCam?.walkBvh) viewer.walker.optionalBVHs.push(this.treeCam.walkBvh);
      const wb = spec.walkBounds || [-158, -184, 158, 134];
      this._origWalkBounds = viewer.walker.bounds
        ? { min: viewer.walker.bounds.min.clone(), max: viewer.walker.bounds.max.clone() }
        : null;
      if (viewer.walker.bounds) {
        viewer.walker.bounds.min.set(wb[0], -4.5, -wb[3]);
        viewer.walker.bounds.max.set(wb[2], 24.0, -wb[1]);
      }
    }
    this._syncFrozenColliders();

    this._looks = new Map(this.avatars.map((av) => [av, new AvatarLook(av)]));
    this._wet = { level: 0, splash: 0 };
    this._wetOverride = null;
    this._sheltered = false;
    this._shelterTimer = 0;
    this.avatarSwitches = 0;
    this.avatarCam = 'ots';
    this._seatSeq = null;
    this._poseFade = null;
    this._ots = { pivot: new THREE.Vector3(), shoulder: new THREE.Vector3(), dir: new THREE.Vector3(), eye: new THREE.Vector3(), tgt: new THREE.Vector3(), side: OTS.shoulder };
    this._castDir = new THREE.Vector3();
    // World-space foot contacts (heel-toe roll, planted stance, idle stepping); see foot-planter.js.
    this.footPlanter = new FootPlanter(this.avatar);
    this._idleYaw = null;

    // Blender-sculpted 30-bone GTA-6-style Indian festive avatars (strictly hidden unless Diwali Mode is ON!)
    this.diwaliAvatars = this.krishna ? krishnaStub('diwaliAvatars') : buildDiwaliAvatarsLayer(spec, this.sampler, this.heritage, this.avatar);
    this.group.add(this.diwaliAvatars.group);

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
    // Grounded Villa Aurelia daily-ritual porch & pergola lanterns (toggleable with [E] near veranda!)
    this.porchLanternsOn = true;
    this._porchLights = [
      { pos: s2t(2.63, -0.6, 2.35), color: 0xffc670, distance: 16, decay: 1.6, intensity: 0, priority: 3.2 },
      { pos: s2t(-3.30, -7.2, 1.95), color: 0xffbe62, distance: 14, decay: 1.6, intensity: 0, priority: 2.6 },
    ];
    this._porchSwitchPos = s2t(2.63, -1.6, -0.55);
    // 2 reusable pooled warm interior fill lights for walk-in showcase sample villas (0 extra WebGL PointLights!)
    this._showcaseIndoorLights = [
      { pos: new THREE.Vector3(), color: 0xffd89f, distance: 18, decay: 1.35, intensity: 0, priority: 5.5 },
      { pos: new THREE.Vector3(), color: 0xffe4bc, distance: 16, decay: 1.45, intensity: 0, priority: 5.0 },
    ];
    this._insideShowcase = null;
    this._lastIndoorLightPos = new THREE.Vector3(1e9, 1e9, 1e9);

    const poolCount = viewer.qualityName === 'performance' ? 4 : viewer.qualityName === 'balanced' ? 6 : 8;
    this._lightDefs = [
      ...(this.districts.lightDefs || []),
      ...(this.market.lightDefs || []),
      ...(this.heritage.lightDefs || []),
      ...(this.diwali.lightDefs || []),
      ...(this.winterChristmas.lightDefs || []),
      ...(this.lakesideV3.lightDefs || []),
      ...(this.dream?.worldLightDefs || []),
      ...this._porchLights,
      ...this._showcaseIndoorLights,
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
    this._poolTop = new TopN(poolCount);
    this._poolSlots = new LampSlots(this._lightPool, (pl, d) => {
      pl.position.copy(d.pos);
      pl.color.setHex(d.color);
      pl.distance = d.distance;
      pl.decay = d.decay;
      return d.intensity;
    });
    this._lastPoolPos = new THREE.Vector3(1e9, 1e9, 1e9);
    this._lastPoolFwd = new THREE.Vector3(0, 0, -1);
    this._lastShadowTarget = new THREE.Vector3(1e9, 1e9, 1e9);
    this._tmpFwd = new THREE.Vector3();
    this._tmpFocus = new THREE.Vector3();

    // Register non-essential micro-detail meshes to skip during the lake planar-reflection pass
    const reflSkip = [];
    const skipNames = new Set([
      'vlc-paths-bloomCard', 'vlc-paths-edge-tufts', 'vlc-paths-foliageLow',
      'vlc-dist-ivy', 'vlc-dist-boug', 'vlc-v3-flowers', 'vlc-v3-leaf-cards',
    ]);
    this.group.traverse((o) => {
      if (o.userData?.skipPlanarRefl || skipNames.has(o.name)) reflSkip.push(o);
    });
    // The hero garden's lawn blades (~0.95 M instanced triangles, a few cm tall) cannot show in the 640x400 lake
    // mirror, where the lawn reads as its ground surface; they were ~21% of the reflection pass's triangles.
    viewer.vegetation?.group?.traverse?.((o) => { if (o.name === 'lawn-grass') reflSkip.push(o); });
    this.water.setReflectionSkipList?.(reflSkip);

    this.seats = new SeatManager(viewer);
    for (const s of spec.outdoorSeats || []) {
      const yaw = s.yaw || 0;
      const p = s2t(s.pos[0], s.pos[1], s.pos[2]);
      const isBench = !(s.style === 'swing' || s.id === 'seat-amphitheatre' || s.id === 'seat-bellagio-cafe' || s.id === 'seat-infinity-pool');
      const seatH = isBench ? 0.47 : 0.44;
      // Forward outward stand-up position 0.88 m in front of bench/seat along (-sin(yaw), +cos(yaw)) in plan!
      const stand = s2t(s.pos[0] - Math.sin(yaw) * 0.88, s.pos[1] + Math.cos(yaw) * 0.88, s.pos[2]);
      this.seats.seats.push({
        id: s.id,
        label: s.label,
        position: p,
        pos: p,
        standPos: stand,
        floor: 0,
        seatH,
        seatTop: seatH,
        yaw,
        style: s.style || 'chair',
        roomId: 'outdoors',
        outdoor: true,
        ...(isBench ? { bench: { ...BENCH_META, seatV: 0 } } : {}),
      });
    }
    for (const extraSeatList of [
      this.bridges.benchSeats,
      this.tram.tramSeats,
      this.market.marketSeats,
      this.lakesideV3.v3Seats,
      this.heritage.heritageSeats,
      this.villas.villaSeats,
    ]) {
      for (const s of extraSeatList || []) {
        this.seats.seats.push(s);
      }
    }

    // Interactive state flags (all OFF by default so clean architectural Hero loads cleanly!)
    this.avatarMode = false;
    this.avatarFirstPerson = false;
    this.seatedFirstPerson = false;
    this.ridingActiva = false;
    this.fpActiva = false;
    this.boating = false;
    this.boatViewMode = 'chase'; // 'chase' | 'helm' | 'angle'
    this.ridingTram = false;
    this.seated = null;
    this.santoriniPaverMode = 'grey';
    this._preSitPos = null;
    this._preSitAvatarMode = false;
    this._lastSafeWalkPos = null;
    this._fpYaw = null;
    this._fpPitch = null;
    this._fpEyeY = null;
    this._fpGaitPhase = 0;
    this._fpBreathTime = 0;
    this._fpLastFootHalf = -1;
    this.rainTarget = 0;
    this.rainLevel = 0;
    this.groundWet = 0; this._wetShown = 0; // see _stepGroundWet
    this.winterSnowfall = false;
    this._snowUserDisabled = false;
    this.snowLevel = 0;
    this.citySnowMode = false;
    this.citySnowTarget = 0;
    this.citySnowLevel = 0;
    this.glacierOpen = false;
    this.diwaliOpen = false;
    this.atmoOpen = false;
    this._preDiwaliGrade = null;
    this._diwaliAppliedTwilight = false;
    this._diwaliUserOverrodeGrade = false;
    this.photorealCinemaMode = false;
    this.residentsVisible = true;
    this.timeOfDay = 16.0;
    this._frameCount = 0;
    this._heroInitDone = false;
    this._heroHexRoughOrig = new Map();
    this._lastShadowR = 0;

    // 2nd-order critically damped chase camera + collision pullback state
    this.camPos = new THREE.Vector3();
    this.camVel = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camLookVel = new THREE.Vector3();
    this.camYawOff = 0;
    this.camPitch = 0.22;
    this._camFov = 56;
    this._avatarYawVel = 0;
    this._prevAvatarVel = new THREE.Vector3();
    this._avatarAccel = new THREE.Vector3();
    this._prevAvatarY = null;
    this._walkSlopeLean = 0;
    // Whole-body lean handed to the avatar (it applies it before its foot IK). spineBank 0.3 keeps the torso's own
    // outward turn bank small, so the body leans into turns from the feet while the head stays near level.
    this._avatarLean = { pitch: 0, roll: 0, spineBank: 0.3 };
    this._avatarClimbVy = 0;
    this._avatarHeadPitch = 0;
    this._avatarLocoVel = { x: 0, y: 0, z: 0 };
    // Step smoothing (see the walk loop): the body's lag below (or above) the walker after a kerb or stair snap.
    this._avatarRoot = new THREE.Vector3();
    this._stepOffset = 0;
    this._stepOffsetV = 0;
    this._prevStepY = null;
    this._prevStepX = 0;
    this._prevStepZ = 0;
    this.realism = new RealismTelemetry();
    this._realismCamOccluded = false;
    this._lanternPendulum = { ax: 0, az: 0, vx: 0, vz: 0 };
    this._waterClickStart = null;
    this._waterClickRay = new THREE.Raycaster();
    this._waterClickNdc = new THREE.Vector2();
    this._camRay = new THREE.Raycaster();
    this._lastCamCollided = false;
    this._lastFootHalf = -1;
    this._sprayAccum = 0;
    this._dragLook = false;
    this._lastMouse = { x: 0, y: 0 };
    this._promptAction = null;
    // EXR grade skies (HTTP asset pack): looked up by grade; the pack keeps only the requested one on the GPU.
    this._exrPMREMs = { get: (grade) => this.assetPack?.skyPMREM?.(grade) || null };
    this._lastSkyRebuildHour = 16.0;
    this._continuousClockActive = false;

    this._disposed = false;
    this.prewarmReady = Promise.resolve();

    // GPU memory: Int8 normals + Uint8 vertex colours on static meshes, before anything is uploaded.
    // Terrain is skipped (bespoke multi-attribute layout sampled by its own shader patches).
    this.geometryQuantizeStats = quantizeStaticGeometry(
      [this.group, viewer._lcSolidGroup, viewer.vegetation?.group, ...(viewer.meshes || [])],
      { skipRoots: [this.terrain?.group, ...this.avatars.map((a) => a.group)] },
    );
    this.geometryQuantizeStats.uvStrip = stripUnusedUVs(
      viewer.scene,
      [this.group, viewer._lcSolidGroup, viewer.vegetation?.group],
      { skipRoots: [this.terrain?.group, ...this.avatars.map((a) => a.group)] },
    );

    // Dream Lake City characters, vehicles, gameplay & cinema (need the avatars, scooter, seats and ambient life above).
    if (this.dream) {
      this.dream.buildLive();
      this._lightDefs.push(...this.dream.liveLightDefs);
    }
    this._mountUI();
    this._bindEvents();
    this.dream?.mountUI();
    this._syncSharedUniforms(0);
    this.updateLighting(viewer.gradeName || 'day');
    this._syncUI();

    this._restorePMREM = releasePMREMScratchAfterUse(viewer.env?.pmrem);

    // Progressive Hybrid Option C asset loader (silently stays offline-procedural on file:// & Node!)
    this.assetPack = new LakeCityAssetPack(viewer, spec);
    this.compressedTextures = new LakeCityCompressedTextures(viewer);
    this.assetPackReady = this.assetPack.load({
      terrain: this.terrain,
      audio: this.audio,
      onSkyReady: (gradeKey) => {
        if (this.viewer.gradeName === gradeKey && this.viewer.env?.applyExternalPMREM) {
          const rt = this._exrPMREMs.get(gradeKey);
          if (rt) this.viewer.env.applyExternalPMREM(rt);
        }
      },
      // stone_ao_curv stays in the manifest for the stonework pass; nothing samples it yet, so it is not loaded.
      textureSlots: new Set(['cobble_normal', 'stone_normal', 'hexpaver_normal']),
      onTextureReady: (slot, tex) => {
        // Optional baked relief normal enhancement on paving/masonry over HTTP (avoid shader recompile when replacing existing map)
        let packed = null;
        const swapNormal = (m) => {
          if (!m) return;
          const had = Boolean(m.normalMap);
          // Synthesised Lake City normals are packed RG8: hand over an RG copy so the program stays the same.
          let next = tex;
          if (isPackedNormalTexture(m.normalMap) && !isPackedNormalTexture(tex)) {
            if (!packed) {
              packed = toPackedNormalTexture(tex);
              if (packed) this.assetPack?._ownedTextures?.push(packed);
            }
            if (!packed) return;
            next = packed;
          }
          m.normalMap = next;
          if (!had) m.needsUpdate = true;
        };
        if (slot === 'cobble_normal') swapNormal(this.lakesideV3.group.getObjectByName('vlc-v3-cobble')?.material);
        else if (slot === 'stone_normal') swapNormal(this.lakesideV3.group.getObjectByName('vlc-v3-drystone')?.material);
        else if (slot === 'hexpaver_normal') swapNormal(this.paths.group.getObjectByName('vlc-paths-hex')?.material);
      },
    }).catch(() => ({ mode: 'offline-procedural', loaded: {} }));
    // HTTP only: swap synthesised maps and leaf atlases for baked GPU-compressed copies of the same content.
    this.compressedTexturesReady = this.assetPackReady.then(() => {
      const pack = this.assetPack;
      if (!pack || pack.mode !== 'http-hybrid' || !pack.manifest) return null;
      return this.compressedTextures.load({ baseUrl: pack.baseUrl, manifest: pack.manifest });
    }).catch(() => null);
  }

  // Export hook (web/viewer/src/export.js): plain RGBA rows for a texture Lake City has GPU-compressed.
  readTextureRGBA(texture) {
    return this.compressedTextures?.readTextureRGBA(texture) || null;
  }

  // Pre-warm all Lake City, hero solid-batch, vegetation, avatar (SkinnedMesh), spray/rain/aurora,
  // CSM depth, water scene-depth & WebGLShadowMap shader programs once at cold boot so live Activa
  // rides, walk/boat transitions, and preset switches suffer ZERO mid-ride shader compile stalls.
  /** Dream Lake City and Krishna's World: the merged city shares its corners before it first goes to the graphics card. */
  weldStatics() {
    if (this._welded || !this.dream) return this._welded || null;
    return (this._welded = weldStatics([this.group, this.viewer?._lcSolidGroup]));
  }

  prewarmShaders() {
    this.weldStatics();
    const v = this.viewer;
    const r = v?.renderer;
    const cam = v?.camera;
    if (!r || !cam || !v.scene || typeof r.compile !== 'function') return;

    const prevOverride = v.scene.overrideMaterial;
    const prevRT = r.getRenderTarget();
    const prevShadowAuto = r.shadowMap.autoUpdate;
    const prewarmAvatars = (this.avatars || [this.avatar]).filter((a) => a?.group);
    const prevAvatarState = prewarmAvatars.map((a) => [a, a.group.visible, a.group.position.clone()]);
    const prevLanternVis = this._handLantern?.visible ?? false;
    const prevBg = v.scene.background;

    // Exclude this._lightPool PointLights from compileTargets so Three.js renderer.compile(grp, cam, v.scene)
    // does NOT push them a second time on top of targetScene (v.scene) and double NUM_POINT_LIGHTS!
    const compileTargets = [
      ...(this.group?.children || []).filter((c) => !c.isLight),
      ...(this.avatars || [this.avatar]).map((a) => a?.group),
      v._lcSolidGroup,
      v.vegetation?.group,
    ].filter(Boolean);
    const savedCull = [];
    const hiddenAtScratch = [];
    const revealedForPrewarm = [];
    const revealTemp = (o) => { if (o && !o.visible) { o.visible = true; revealedForPrewarm.push(o); } };
    const sprayObj = this.life?.group?.getObjectByName('vlc-surface-particles') || null;
    const prevSprayVis = sprayObj?.visible ?? false;
    const winterSnowObj = this.atmosphere?.group?.getObjectByName('vlc-winter-snow') || this.atmosphere?.winterSnow || null;
    const prevSnowVis = winterSnowObj?.visible ?? false;
    const diwAv0 = this.diwaliAvatars?.avatars?.[0] || null;
    const prevDiwAv0Pos = diwAv0 ? diwAv0.root.position.clone() : null;
    const scratchRT = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false,
    });

    try {
      // 1. Bind a non-null HalfFloat RT BEFORE r.compile() so Three.js WebGLPrograms.getParameters()
      //    uses outputColorSpace = ColorManagement.workingColorSpace ('srgb-linear'), matching
      //    EffectComposer & water.reflRT identically (eliminates wasted 'srgb' boot compiles AND
      //    guarantees hidden/frustum-culled meshes like avatar, spray, winter snow, diwali, dusk/rain life props, moths, rain, boats prewarm!).
      if (winterSnowObj) winterSnowObj.visible = true;
      this.diwali?.setPrewarmVisible?.(true);
      this.diwaliAvatars?.setPrewarmVisible?.(true);
      this.winterChristmas?.setPrewarmVisible?.(true);
      this.dream?.setPrewarmVisible(true);
      for (const nm of ['vlc-life-hand-lanterns', 'vlc-life-umbrellas', 'vlc-life-diya-boats', 'vlc-life-diya-flames']) {
        revealTemp(this.life?.group?.getObjectByName(nm));
      }
      if (this.atmosphere?.group) {
        this.atmosphere.group.traverse((o) => { if (o.isMesh || o.isPoints || o.isInstancedMesh) revealTemp(o); });
      }
      v.scene.overrideMaterial = null;
      r.setRenderTarget(scratchRT);
      for (const grp of compileTargets) r.compile(grp, cam, v.scene);
      // Prewarm twilight sky dome mesh so shifting day/golden -> dusk/sunset/night/Diwali triggers 0 shader compiles!
      if (v.env?.twilight && v.env?.skyScene) {
        const hadTw = v.env.twilight.parent === v.env.skyScene;
        if (!hadTw) v.env.skyScene.add(v.env.twilight);
        try { r.compile(v.env.twilight, cam, v.env.skyScene); } finally { if (!hadTw) v.env.skyScene.remove(v.env.twilight); }
      }

      // 2. Real 1-shot 4x4 scratch render with avatar + handLantern + spray visible inside sun frustum
      //    so Skeleton.boneTexture initializes, WebGLShadowMap compiles every unique shadow-depth
      //    variant (Mesh/InstancedMesh/SkinnedMesh/alphaTest), and CSM + water scene-depth
      //    overrideMaterial programs are pre-cached!
      const sunTgt = v.env?.sunTarget?.position || cam.position;
      if (diwAv0) {
        diwAv0.root.position.copy(sunTgt);
        diwAv0.root.updateMatrixWorld(true);
      }
      for (const a of prewarmAvatars) {
        a.group.visible = true;
        a.group.position.copy(sunTgt);
        if (this._handLantern && a === this.avatar) this._handLantern.visible = true;
        a.group.updateMatrixWorld(true);
        a.group.traverse((o) => {
          if (o.isMesh || o.isSkinnedMesh) {
            savedCull.push([o, o.frustumCulled]);
            o.frustumCulled = false;
          }
        });
      }
      // Temporarily un-cull every castShadow alphaTest mesh PLUS 1 representative per
      // (mesh/instanced/instancedColor/skinned, castShadow, side, hasNormal, customDepth) combo
      // so WebGLShadowMap, CSM _depthMat, and water depthOnlyMat pre-compile every shader variant!
      const seenDepthKinds = new Set();
      for (const grp of [this.group, v._lcSolidGroup, v.vegetation?.group].filter(Boolean)) {
        grp.traverse((o) => {
          if (!o.isMesh || !o.frustumCulled) return;
          const m = o.material;
          if (!m || Array.isArray(m) || m.transparent || m.isShaderMaterial) return;
          const isAlpha = Boolean(o.castShadow && m.alphaTest > 0);
          const meshKind = o.isInstancedMesh ? (o.instanceColor ? 'IC' : 'I') : o.isSkinnedMesh ? 'S' : 'M';
          const sideKind = m.side === THREE.DoubleSide ? 'DS' : 'FS';
          const norKind = o.geometry?.attributes?.normal ? 'N' : '0';
          const kind = `${meshKind}|${o.castShadow ? 'CS' : 'NC'}|${sideKind}|${norKind}|${o.customDepthMaterial ? 'C' : 'D'}`;
          if (isAlpha || !seenDepthKinds.has(kind)) {
            if (!isAlpha) seenDepthKinds.add(kind);
            savedCull.push([o, true]);
            o.frustumCulled = false;
          }
        });
      }
      const hideIfVis = (o) => { if (o && o.visible) { o.visible = false; hiddenAtScratch.push(o); } };
      // Skip non-shadow water/atmosphere during the 4x4 shadow+skinning scratch pass
      hideIfVis(this.water?.group);
      hideIfVis(this.atmosphere?.group);
      if (sprayObj) sprayObj.visible = true;

      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = true;
      r.setRenderTarget(scratchRT);
      r.render(v.scene, cam);
      if (this.csm?._depthMat) {
        v.scene.overrideMaterial = this.csm._depthMat;
        v.scene.background = null;
        r.shadowMap.needsUpdate = false;
        r.render(v.scene, cam);
      }
      if (this.water?.depthOnlyMat) {
        v.scene.overrideMaterial = this.water.depthOnlyMat;
        v.scene.background = null;
        r.render(v.scene, cam);
      }
      // Prewarm GPU ping-pong 2D shallow-water ripple simulator so first boat wake / water click triggers 0 compiles!
      this.water?.prewarmRipples?.(r);
      this.terrain?.rangeBake?.bake(r);
    } catch {
      // Safe fallback in minimal/headless contexts
    } finally {
      if (sprayObj) sprayObj.visible = prevSprayVis;
      if (winterSnowObj) winterSnowObj.visible = prevSnowVis;
      if (diwAv0 && prevDiwAv0Pos) {
        diwAv0.root.position.copy(prevDiwAv0Pos);
        diwAv0.root.updateMatrixWorld(true);
      }
      this.diwali?.setPrewarmVisible?.(false);
      this.diwaliAvatars?.setPrewarmVisible?.(false);
      this.winterChristmas?.setPrewarmVisible?.(false);
      this.dream?.setPrewarmVisible(false);
      for (let i = revealedForPrewarm.length - 1; i >= 0; i--) revealedForPrewarm[i].visible = false;
      for (let i = hiddenAtScratch.length - 1; i >= 0; i--) hiddenAtScratch[i].visible = true;
      for (const [o, fc] of savedCull) o.frustumCulled = fc;
      for (const [a, vis, pos] of prevAvatarState) {
        a.group.visible = vis;
        a.group.position.copy(pos);
        a.group.updateMatrixWorld(true);
      }
      if (this._handLantern) this._handLantern.visible = prevLanternVis;
      v.scene.overrideMaterial = prevOverride;
      v.scene.background = prevBg;
      r.setRenderTarget(prevRT);
      r.shadowMap.autoUpdate = prevShadowAuto;
      r.shadowMap.needsUpdate = true;
      scratchRT.dispose();
    }
  }

  // Interactive cold-boot prewarm: compiles immediately visible core geometry, shadows, CSM & water
  // synchronously so frame 1 paints without flicker, then yields to the browser main thread across
  // compact chunks (scheduler.yield / setTimeout(0)) for hidden optional modes (Atmosphere, Avatars,
  // Diwali, Winter Christmas). Eliminates multi-second startup UI hangs while preserving zero mid-ride stalls!
  prewarmShadersSliced() {
    this.weldStatics();
    if (typeof window === 'undefined' || window.__ffSyncPrewarm) {
      this.prewarmShaders();
      this.prewarmReady = Promise.resolve();
      return this.prewarmReady;
    }
    const v = this.viewer;
    const r = v?.renderer;
    const cam = v?.camera;
    if (!r || !cam || !v.scene || typeof r.compile !== 'function') {
      this.prewarmReady = Promise.resolve();
      return this.prewarmReady;
    }

    const yieldSlice = () => (globalThis.scheduler?.yield
      ? globalThis.scheduler.yield()
      : new Promise((resolve) => setTimeout(resolve, 0)));

    const optionalGroups = new Set([
      this.diwali?.group,
      this.diwaliAvatars?.group,
      this.winterChristmas?.group,
      this.atmosphere?.group,
    ].filter(Boolean));
    const coreTargets = [
      ...(this.group?.children || []).filter((c) => !c.isLight && !optionalGroups.has(c)),
      v._lcSolidGroup,
      v.vegetation?.group,
    ].filter(Boolean);

    const scratchRT = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false,
    });

    const runCorePass = () => {
      const prevOverride = v.scene.overrideMaterial;
      const prevRT = r.getRenderTarget();
      const prevShadowAuto = r.shadowMap.autoUpdate;
      const prevBg = v.scene.background;
      const savedCull = [];
      const hiddenAtScratch = [];
      try {
        v.scene.overrideMaterial = null;
        r.setRenderTarget(scratchRT);
        this.dream?.prewarmShadows(true);
        for (const grp of coreTargets) r.compile(grp, cam, v.scene);
        if (v.env?.twilight && v.env?.skyScene) {
          const hadTw = v.env.twilight.parent === v.env.skyScene;
          if (!hadTw) v.env.skyScene.add(v.env.twilight);
          try { r.compile(v.env.twilight, cam, v.env.skyScene); } finally { if (!hadTw) v.env.skyScene.remove(v.env.twilight); }
        }
        const seenDepthKinds = new Set();
        for (const grp of [this.group, v._lcSolidGroup, v.vegetation?.group].filter(Boolean)) {
          grp.traverse((o) => {
            if (!o.isMesh || !o.frustumCulled || !o.visible) return;
            const m = o.material;
            if (!m || Array.isArray(m) || m.transparent || m.isShaderMaterial) return;
            const isAlpha = Boolean(o.castShadow && m.alphaTest > 0);
            const meshKind = o.isInstancedMesh ? (o.instanceColor ? 'IC' : 'I') : o.isSkinnedMesh ? 'S' : 'M';
            const sideKind = m.side === THREE.DoubleSide ? 'DS' : 'FS';
            const norKind = o.geometry?.attributes?.normal ? 'N' : '0';
            const kind = `${meshKind}|${o.castShadow ? 'CS' : 'NC'}|${sideKind}|${norKind}|${o.customDepthMaterial ? 'C' : 'D'}`;
            if (isAlpha || !seenDepthKinds.has(kind)) {
              if (!isAlpha) seenDepthKinds.add(kind);
              savedCull.push([o, true]);
              o.frustumCulled = false;
            }
          });
        }
        const hideIfVis = (o) => { if (o && o.visible) { o.visible = false; hiddenAtScratch.push(o); } };
        hideIfVis(this.water?.group);
        hideIfVis(this.atmosphere?.group);
        r.shadowMap.autoUpdate = false;
        r.shadowMap.needsUpdate = true;
        r.setRenderTarget(scratchRT);
        r.render(v.scene, cam);
        if (this.csm?._depthMat) {
          v.scene.overrideMaterial = this.csm._depthMat;
          v.scene.background = null;
          r.shadowMap.needsUpdate = false;
          r.render(v.scene, cam);
        }
        if (this.water?.depthOnlyMat) {
          v.scene.overrideMaterial = this.water.depthOnlyMat;
          v.scene.background = null;
          r.render(v.scene, cam);
        }
        this.water?.prewarmRipples?.(r);
      this.terrain?.rangeBake?.bake(r);
      } catch {
        // Safe fallback in minimal/headless contexts
      } finally {
        this.dream?.prewarmShadows(false);
        for (let i = hiddenAtScratch.length - 1; i >= 0; i--) hiddenAtScratch[i].visible = true;
        for (const [o, fc] of savedCull) o.frustumCulled = fc;
        v.scene.overrideMaterial = prevOverride;
        v.scene.background = prevBg;
        r.setRenderTarget(prevRT);
        r.shadowMap.autoUpdate = prevShadowAuto;
        r.shadowMap.needsUpdate = true;
      }
    };

    runCorePass();

    const compileSlice = (fn) => {
      if (this._disposed || (v.lakeCity && v.lakeCity !== this)) return;
      const prevRT = r.getRenderTarget();
      const prevOverride = v.scene.overrideMaterial;
      const prevShadowAuto = r.shadowMap.autoUpdate;
      const prevBg = v.scene.background;
      try {
        v.scene.overrideMaterial = null;
        r.setRenderTarget(scratchRT);
        fn();
      } catch {
        // Safe fallback
      } finally {
        v.scene.overrideMaterial = prevOverride;
        v.scene.background = prevBg;
        r.setRenderTarget(prevRT);
        r.shadowMap.autoUpdate = prevShadowAuto;
      }
    };

    this.prewarmReady = (async () => {
      try {
        // Slice 1: Atmosphere (rain/snow/aurora) & hidden dusk/rain life props
        await yieldSlice();
        compileSlice(() => {
          const revealed = [];
          const rev = (o) => { if (o && !o.visible) { o.visible = true; revealed.push(o); } };
          try {
            if (this.atmosphere?.group) {
              this.atmosphere.group.traverse((o) => { if (o.isMesh || o.isPoints || o.isInstancedMesh) rev(o); });
              r.compile(this.atmosphere.group, cam, v.scene);
            }
            for (const nm of ['vlc-life-hand-lanterns', 'vlc-life-umbrellas', 'vlc-life-diya-boats', 'vlc-life-diya-flames', 'vlc-surface-particles']) {
              const obj = this.life?.group?.getObjectByName(nm);
              if (obj) { rev(obj); r.compile(obj, cam, v.scene); }
            }
          } finally {
            for (let i = revealed.length - 1; i >= 0; i--) revealed[i].visible = false;
          }
        });

        // Slice 2: Skinned Avatars + hand lantern boneTexture & shadow-depth init (safe if user already activated avatar!)
        await yieldSlice();
        compileSlice(() => {
          const userActive = Boolean(this.avatarMode || this.ridingActiva || this.boating || this.ridingTram);
          const prewarmAvatars = (this.avatars || [this.avatar]).filter((a) => a?.group && (!userActive || !a.group.visible));
          if (!prewarmAvatars.length) return;
          const prevAv = prewarmAvatars.map((a) => [a, a.group.visible, a.group.position.clone()]);
          const prevLan = this._handLantern?.visible ?? false;
          const touchLantern = !userActive && Boolean(this._handLantern);
          const savedCull = [];
          const hidden = [];
          let shadowRendered = false;
          const sunTgt = v.env?.sunTarget?.position || cam.position;
          try {
            for (const a of prewarmAvatars) {
              a.group.visible = true;
              a.group.position.copy(sunTgt);
              if (touchLantern && a === this.avatar) this._handLantern.visible = true;
              a.group.updateMatrixWorld(true);
              a.group.traverse((o) => {
                if (o.isMesh || o.isSkinnedMesh) { savedCull.push([o, o.frustumCulled]); o.frustumCulled = false; }
              });
              r.compile(a.group, cam, v.scene);
            }
            if (!userActive) {
              for (const g of [this.water?.group, this.atmosphere?.group]) {
                if (g && g.visible) { g.visible = false; hidden.push(g); }
              }
              r.shadowMap.autoUpdate = false;
              r.shadowMap.needsUpdate = true;
              r.render(v.scene, cam);
              shadowRendered = true;
            }
          } finally {
            for (let i = hidden.length - 1; i >= 0; i--) hidden[i].visible = true;
            for (const [o, fc] of savedCull) o.frustumCulled = fc;
            for (const [a, vis, pos] of prevAv) {
              if (!this.avatarMode && !this.ridingActiva && !this.boating && !this.ridingTram) {
                a.group.visible = vis;
                a.group.position.copy(pos);
                a.group.updateMatrixWorld(true);
              }
            }
            if (touchLantern && !this.avatarMode) this._handLantern.visible = prevLan;
            // Invalidate the static sun shadow map after hiding prewarmed avatars so no ghost human shadow stays baked on the lawn!
            if (shadowRendered) {
              r.shadowMap.needsUpdate = true;
              v.dirty = true;
            }
          }
        });

        // Slice 3: Diwali & Diwali Avatars (never hides/teleports if user already enabled Diwali!)
        await yieldSlice();
        compileSlice(() => {
          if (this.diwali?.getState?.()?.enabled) return;
          const diwAv0 = this.diwaliAvatars?.avatars?.[0] || null;
          const prevPos = diwAv0 ? diwAv0.root.position.clone() : null;
          const sunTgt = v.env?.sunTarget?.position || cam.position;
          try {
            this.diwali?.setPrewarmVisible?.(true);
            this.diwaliAvatars?.setPrewarmVisible?.(true);
            if (diwAv0) { diwAv0.root.position.copy(sunTgt); diwAv0.root.updateMatrixWorld(true); }
            if (this.diwali?.group) r.compile(this.diwali.group, cam, v.scene);
            if (this.diwaliAvatars?.group) r.compile(this.diwaliAvatars.group, cam, v.scene);
          } finally {
            if (diwAv0 && prevPos && !this.diwali?.getState?.()?.enabled) {
              diwAv0.root.position.copy(prevPos);
              diwAv0.root.updateMatrixWorld(true);
            }
            this.diwali?.setPrewarmVisible?.(false);
            this.diwaliAvatars?.setPrewarmVisible?.(false);
          }
        });

        // Slice 4: Winter Christmas (never overrides if user already toggled city snow!)
        await yieldSlice();
        compileSlice(() => {
          if (this.citySnowMode) return;
          try {
            this.winterChristmas?.setPrewarmVisible?.(true);
            this.dream?.setPrewarmVisible(true);
            if (this.winterChristmas?.group) r.compile(this.winterChristmas.group, cam, v.scene);
            if (this.dream) { r.compile(this.dream.group, cam, v.scene); r.compile(this.dream.liveGroup, cam, v.scene); }
          } finally {
            this.winterChristmas?.setPrewarmVisible?.(false);
            this.dream?.setPrewarmVisible(false);
          }
        });

        // Slice 5: the shadow programs of what stands in the dream districts. three.js keys them on the lamps counted in
        // the frame before, so a plain frame comes first and the shadows are drawn with the next.
        if (this.dream) {
          await yieldSlice();
          compileSlice(() => {
            r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.render(v.scene, cam);
            // One of every kind of caster, the lightest of its kind. All of them share three.js' one depth material, which
            // looks for its program again only when it is told to: hence the note on each.
            const kinds = new Map(), undo = [], set = (o, k, val) => { const was = o[k]; o[k] = val; undo.push(() => { o[k] = was; }); };
            const note = (o) => {
              const m = o.material; if (!o.isMesh || !o.castShadow || !m || Array.isArray(m)) return;
              const g = o.geometry.attributes, k = [o.isInstancedMesh ? (o.instanceColor ? 'IC' : 'I') : o.isSkinnedMesh ? 'S' : 'M', m.side, m.shadowSide, Boolean(m.map), m.alphaTest > 0, Boolean(g.normal), Boolean(g.color), o.customDepthMaterial?.uuid].join('|');
              const had = kinds.get(k); if (!had || (g.position?.count || 0) < (had.geometry.attributes.position?.count || 0)) kinds.set(k, o);
            };
            try {
              this.dream.prewarmShadows(true);
              v.scene.traverseVisible(note); for (const g of [this.dream.group, this.dream.liveGroup]) g?.traverse(note);
              for (const o of kinds.values()) {
                for (let q = o; q; q = q.parent) if (!q.visible) set(q, 'visible', true);
                set(o, 'frustumCulled', false); set(o, 'onBeforeShadow', (_r, _o, _c, _s, _g, depth) => { depth.needsUpdate = true; });
              }
              r.shadowMap.needsUpdate = true; r.render(v.scene, cam);
            } finally {
              while (undo.length) undo.pop()();
              this.dream.prewarmShadows(false); r.shadowMap.needsUpdate = true; v.dirty = true;
            }
          });
        }
      } finally {
        scratchRT.dispose();
      }
    })();
    return this.prewarmReady;
  }

  _syncSharedUniforms(time = 0) {
    const u = this.sharedUniforms;
    if (!u) return;
    u.uTime.value = time;
    u.uRain.value = this.rainLevel;
    if (u.uWet) u.uWet.value = this.groundWet;
    u.uClockHour.value = this.timeOfDay;
    if (u.uCitySnow) u.uCitySnow.value = this.citySnowLevel;
    const gustPhase = time * 0.55 + Math.sin(time * 0.21) * 1.4;
    u.uGustPhase.value = gustPhase;
    u.uWindStrength.value = 0.85 + this.rainLevel * 0.65;
    // Sync active actor world position & parting radius so 3D grass bends physically under footsteps & Activa wheels!
    if (u.uActorPos) {
      if (this.ridingActiva && this.activa?.position) {
        const p = this.activa.position;
        u.uActorPos.value.set(p.x, p.y, p.z, 0.92);
      } else if ((this.avatarMode || this.viewer.mode === 'walk') && !this.boating && !this.ridingTram && this.viewer.walker?.position) {
        const p = this.viewer.walker.position;
        u.uActorPos.value.set(p.x, p.y, p.z, 0.65);
      } else {
        u.uActorPos.value.set(0, -999, 0, 0);
      }
    }
    const env = this.viewer.env;
    if (env?.sunDir) u.uSunDir.value.copy(env.sunDir).normalize();
    if (env?.sun?.color) u.uSunCol.value.copy(env.sun.color);
    const vu = this.viewer.vegetation?.uniforms;
    if (vu) {
      vu._externalGustSync = true;
      if (vu.ffRealWind) vu.ffRealWind.value = 1.0;
      if (vu.ffRain) vu.ffRain.value = this.rainLevel;
      if (vu.ffWinterFrost) {
        const serF = this.water?.getLakeFreezeValue?.('lago-sereno') || 0;
        vu.ffWinterFrost.value = Math.max(serF, this.citySnowLevel);
      }
      if (vu.ffActorPos && u.uActorPos) vu.ffActorPos.value.copy(u.uActorPos.value);
      if (vu.ffWindDir) vu.ffWindDir.value.copy(u.uWindDir.value);
      if (vu.ffGustPhase) vu.ffGustPhase.value = gustPhase;
      if (vu.ffWind) vu.ffWind.value = u.uWindStrength.value;
      if (vu.ffSunDir) vu.ffSunDir.value.copy(u.uSunDir.value);
      if (vu.ffSunColor) vu.ffSunColor.value.copy(u.uSunCol.value).multiplyScalar(Math.min(1.5, (env?.sun?.intensity ?? 3) / 3));
    }
  }

  onHeroOpeningBatchRebuilt(openingGroup) {
    this._patchHeroSolidGroup?.(openingGroup || this.viewer._lcOpeningGroup);
  }

  _applyHeroWetRoughness(r, roughDrop = 0.78, envBoost = 1.45) {
    const WET = new Set(['hb-hex', 'hb-hex-yellow', 'bp2-step-stone', 'lc-limestone', 'floor-red-oxide']);
    const applyOne = (key, mat) => {
      if (!mat) return;
      if (!this._heroHexRoughOrig.has(key)) this._heroHexRoughOrig.set(key, mat.roughness ?? 0.78);
      mat.roughness = this._heroHexRoughOrig.get(key) * (1 - r * roughDrop);
      mat.envMapIntensity = 1.0 + r * envBoost;
    };
    const cache = this.viewer.materials?.cache;
    if (cache) {
      for (const [key, mat] of cache.entries()) {
        if (WET.has(key.split('|')[0])) applyOne(key, mat);
      }
    }
    if (this.viewer._lcSolidGroup) {
      this.viewer._lcSolidGroup.traverse((o) => {
        const wk = o.userData?.heroWetMat;
        if (o.isMesh && wk && WET.has(wk)) {
          applyOne(`solid|${o.uuid}`, o.userData.baseMaterial || o.material);
        }
      });
    }
  }

  togglePorchLanterns() {
    this.porchLanternsOn = !this.porchLanternsOn;
    this._syncPorchLights(this.viewer.gradeName || 'day');
    this._updateLightPool(true);
    this.viewer.dirty = true;
    this.viewer.onStatus?.(`${this.dream ? 'Villa Lago' : 'Villa Aurelia'} veranda & garden lanterns ${this.porchLanternsOn ? 'ON' : 'OFF'}`);
    return this.porchLanternsOn;
  }

  _syncPorchLights(gradeName = 'day') {
    if (!this._porchLights) return;
    const evening = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora'
      || this.timeOfDay >= 17.5 || this.timeOfDay <= 6.8;
    const inten = this.porchLanternsOn
      ? (evening ? 16.0 : gradeName === 'golden' || this.rainLevel > 0.3 ? 8.5 : 1.5)
      : 0;
    for (const pl of this._porchLights) pl.intensity = inten;
  }

  // Dream Lake City and Krishna's World: the ground gets wet a little after the rain starts and dries long after it stops.
  // The shaders read uWet every frame; the few material values set from script follow in small steps.
  _stepGroundWet(dt) {
    const wet = this.dream && dt !== null ? stepGroundWet(this.groundWet, this.rainLevel, dt) : this.rainLevel;
    this.groundWet = wet;
    if (dt === null || !this.dream || (Math.abs(wet - this._wetShown) < 0.03 && !(wet !== this._wetShown && (wet === 0 || wet === 1)))) return;
    this._wetShown = wet;
    const grade = this.viewer.gradeName || 'day';
    this.paths.updateLighting(grade, this.rainLevel, wet);
    this.villas.updateLighting(grade, this.rainLevel, wet);
    this.districts.updateLighting(grade, this.rainLevel, wet);
    this._applyHeroWetRoughness(wet, 0.78, 1.45);
  }

  // Lightweight per-frame rain transition (avoids expensive shadow/pool/reflection rebuilds every frame!)
  _updateRainOnly(r) {
    const gradeName = this.viewer.gradeName || 'day';
    this.sharedUniforms.uRain.value = r;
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
      fog.color.set(fogSpec.color);
      if (r > 0.01) {
        const rainHex = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'aurora' ? '#2c3c58' : gradeName === 'sunset' ? '#9e697d' : '#9eb0bc';
        fog.color.lerp(new THREE.Color(rainHex), r * 0.45);
      }
      fog.density = fogSpec.density + r * 0.00085;
    }
    const diwaliOn = Boolean(this.diwali?.isEnabled?.());
    this.water.updateLighting(gradeName, r, diwaliOn);
    this.heritage.updateLighting(gradeName, r, diwaliOn);
    this.paths.updateLighting(gradeName, r, this.dream ? this.groundWet : r);
    this.lakesideV3.updateLighting(gradeName, r);
    this.bridges.updateLighting(gradeName, r);
    this.market.updateLighting(gradeName, r);
    this.activa.setRainLevel(r);
    this._syncPorchLights(gradeName);
    if (!this.dream) this._applyHeroWetRoughness(r, 0.72, 1.25);
  }

  // ---- Weather & Lighting Synchronization ----
  _computeSnowTarget() {
    if (this.rainTarget > 0.5) return 0.0;
    return this.winterSnowfall ? 1.0 : 0.0;
  }

  _syncFrozenColliders() {
    const walker = this.viewer?.walker;
    if (!walker) return;
    walker.optionalBVHs ||= [];
    const list = walker.optionalBVHs;
    let anyOuterFrozen = false;
    for (const [bodyId, pair] of Object.entries(this._waterBodyBVHs || {})) {
      const frozen = Boolean(this.water?.isBodyFrozen?.(bodyId));
      if (frozen && (bodyId === 'lago-thun' || bodyId === 'lago-brienz-bhojtal' || bodyId === 'surya-sarovar' || bodyId === 'aare-rivers')) {
        anyOuterFrozen = true;
      }
      const want = frozen ? pair.iceFloorBVH : pair.barrierBVH;
      const drop = frozen ? pair.barrierBVH : pair.iceFloorBVH;
      if (drop) {
        const di = list.indexOf(drop);
        if (di >= 0) list.splice(di, 1);
      }
      if (want && !list.includes(want)) list.push(want);
    }
    if (walker.bounds) {
      const wb = anyOuterFrozen ? [-335, -305, 335, 160] : (this.spec.walkBounds || [-158, -184, 158, 134]);
      walker.bounds.min.set(wb[0], -4.5, -wb[3]);
      walker.bounds.max.set(wb[2], 24.0, -wb[1]);
    }
  }

  setLakeFrozen(id, frozen, { instant = false } = {}) {
    const ok = this.water?.setLakeFrozen?.(id, Boolean(frozen), { instant: Boolean(instant || this.viewer.paused) });
    if (!ok) return false;
    this.terrain?.updateFreeze?.(this.water);
    this._syncFrozenColliders();
    let rescueNote = '';
    if (!frozen) {
      // Safe Thaw Rescue: relocate any actor/scooter standing or driving AT water/ice level over newly thawed water cleanly ashore!
      // Checking elevation (< waterZ + 0.35) ensures actors riding UNDER Ponte dei Fiori ARE rescued while actors ON TOP of bridges are untouched!
      const ax = this.activa.position.x, ay = -this.activa.position.z;
      const aBody = this.sampler.waterBodyAt(ax, ay, 0.0);
      const activaOnThawedWater = Boolean(
        aBody && !this.sampler.isFrozenIceAt(ax, ay, 0.0)
        && this.activa.position.y < aBody.waterZ + 0.35,
      );
      if (this.ridingActiva) {
        if (activaOnThawedWater) {
          const land = this.findSafeLandingNear(ax, ay, { allowFrozenIce: false, forActiva: true });
          this.activa.teleportToPlan(land.x, land.y, this.activa.yaw, land.z);
          if (this.fpActiva) {
            const eye = this.activa.getFirstPersonEye();
            const fwd = new THREE.Vector3(-Math.sin(this.activa.yaw), -0.14, -Math.cos(this.activa.yaw));
            this.viewer.camera.position.copy(eye);
            this.viewer.camera.up.set(0, 1, 0);
            this.viewer.camera.lookAt(eye.x + fwd.x * 12, eye.y + fwd.y * 12, eye.z + fwd.z * 12);
          } else {
            this._snapChaseCam(this.activa.position, this.activa.yaw, 3.4, 1.45);
          }
          rescueNote = ` · Activa moved safely ashore (${land.label})`;
        }
      } else {
        // Also keep a parked Activa from sitting submerged after thawing
        if (activaOnThawedWater) {
          const land = this.findSafeLandingNear(ax, ay, { allowFrozenIce: false, forActiva: true });
          this.activa.teleportToPlan(land.x, land.y, this.activa.yaw, land.z);
        }
        if (this.avatarMode && !this.boating && !this.ridingTram && !this.seated && this.viewer.walker) {
          const w = this.viewer.walker;
          const px = w.position.x, py = -w.position.z;
          const body = this.sampler.waterBodyAt(px, py, 0.0);
          if (body && !this.sampler.isFrozenIceAt(px, py, 0.0) && w.position.y < body.waterZ + 0.45) {
            const land = this.findSafeLandingNear(px, py, { allowFrozenIce: false, forActiva: false });
            w.teleport?.(s2t(land.x, land.y, land.z), w.yaw, 0);
            this.avatar.group.position.copy(w.position);
            this._snapChaseCam(w.position, w.yaw, 3.6, 1.55);
            rescueNote = ` · Returned safely ashore (${land.label})`;
          }
        }
      }
    }
    const anyFrozen = Boolean(this.water?.hasAnyFrozenTarget?.());
    if (anyFrozen) {
      if (!this._snowUserDisabled) this.winterSnowfall = true;
    } else {
      this.winterSnowfall = false;
      this._snowUserDisabled = false;
    }
    const snowTgt = this._computeSnowTarget();
    if (instant || this.viewer.paused) {
      this.snowLevel = snowTgt;
      this.atmosphere?.setSnowLevel?.(this.snowLevel, this.rainLevel);
    }
    this.water?.invalidateReflection?.();
    this._syncUI();
    this.viewer.dirty = true;
    const grpLabel = id === 'all'
      ? 'All lakes & waterways'
      : (this.water?.lakeFreezeGroups?.[id]?.label || id);
    this.viewer.onStatus?.(frozen
      ? `❄ ${grpLabel} converted into winter glacier snow & white ice (walk & ride Activa on ice!)`
      : `${grpLabel} thawed back to alpine water${rescueNote}`);
    return true;
  }

  getLakeFrozenState() {
    return this.water?.getLakeFrozenState?.() || {
      'lago-sereno': false,
      'lago-thun': false,
      'lago-brienz-bhojtal': false,
      'surya-sarovar': false,
      'aare-rivers': false,
      'ponds': false,
    };
  }

  setWinterSnowfall(enabled) {
    const on = Boolean(enabled);
    this.winterSnowfall = on;
    this._snowUserDisabled = !on;
    const snowTgt = this._computeSnowTarget();
    if (this.viewer.paused) {
      this.snowLevel = snowTgt;
      this.atmosphere?.setSnowLevel?.(this.snowLevel, this.rainLevel);
    }
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(on
      ? (this.rainTarget > 0.5 ? '❄ Snowfall enabled (paused while Rain is active)' : '❄ Gentle winter glacier snowfall active')
      : 'Winter snowfall paused');
    return this.winterSnowfall;
  }

  setWinterSnowCityMode(enabled, { instant = false, withChristmas = null } = {}) {
    const on = Boolean(enabled);
    this.citySnowMode = on;
    this.citySnowTarget = on ? 1.0 : 0.0;
    if (withChristmas !== null) this.winterChristmas?.setDecorEnabled?.(Boolean(withChristmas));
    this.winterChristmas?.setEnabled?.(on);
    this.setLakeFrozen('all', on, { instant });
    if (on) {
      this._snowUserDisabled = false;
      this.winterSnowfall = true;
    } else {
      this.winterSnowfall = false;
      this._snowUserDisabled = false;
    }
    if (instant || this.viewer.paused) {
      this.citySnowLevel = this.citySnowTarget;
      this.snowLevel = this._computeSnowTarget();
      if (this.sharedUniforms?.uCitySnow) this.sharedUniforms.uCitySnow.value = this.citySnowLevel;
      this.sampler?.setCitySnow?.(this.citySnowLevel > 0.35);
      this.atmosphere?.setSnowLevel?.(this.snowLevel, this.rainLevel);
    }
    const grade = this.viewer.gradeName || 'day';
    this.winterChristmas?.update?.(this.viewer.time || 0, grade);
    this._syncSharedUniforms(this.viewer.time || 0);
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water?.invalidateReflection?.();
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(on
      ? '❄ Full-City Snowy Winter Christmas Mode ON · Glacier lakes, snow-blanketed roofs, warm 2400K garlands & trees'
      : 'Full-City Winter Snow Mode OFF · Restored clear alpine valley');
    return on;
  }

  setChristmasDecor(enabled) {
    const on = Boolean(this.winterChristmas?.setDecorEnabled?.(Boolean(enabled)));
    this.winterChristmas?.update?.(this.viewer.time || 0, this.viewer.gradeName || 'day');
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this._syncUI();
    this.viewer.dirty = true;
    return on;
  }

  getWinterSnowState() {
    return {
      citySnowMode: Boolean(this.citySnowMode),
      citySnowLevel: Number(this.citySnowLevel || 0),
      christmasDecor: Boolean(this.winterChristmas?.isDecorEnabled?.()),
      snowfall: Boolean(this.winterSnowfall),
      frozenLakes: this.getLakeFrozenState(),
    };
  }

  toggleGlacierAll() {
    const st = this.getLakeFrozenState();
    const allMainFrozen = ['lago-sereno', 'lago-thun', 'lago-brienz-bhojtal', 'surya-sarovar'].every((k) => Boolean(st[k]));
    const next = !allMainFrozen;
    this.setLakeFrozen('all', next);
    return next;
  }

  _positionPopover(popEl, btnEl, defaultW = 274, defaultH = 310) {
    if (!popEl || !btnEl || !this.uiRoot) return;
    if (typeof btnEl.getBoundingClientRect !== 'function') return;
    const br = btnEl.getBoundingClientRect();
    const rr = this.uiRoot.getBoundingClientRect();
    const popW = popEl.offsetWidth || defaultW;
    const popH = popEl.offsetHeight || defaultH;
    const left = clamp(br.left - rr.left + br.width * 0.5 - popW * 0.5, 10, Math.max(10, rr.width - popW - 10));
    const top = clamp(br.bottom - rr.top + 8, 8, Math.max(8, rr.height - popH - 10));
    popEl.style.left = `${Math.round(left)}px`;
    popEl.style.top = `${Math.round(top)}px`;
  }

  _positionGlacierPopover() {
    this._positionPopover(this.glacierPopover, this.btnGlacier, 274, 310);
  }

  _setGlacierPopoverOpen(open) {
    this.glacierOpen = Boolean(open);
    if (this.glacierOpen) {
      this._setDiwaliPopoverOpen(false);
      this._setAtmoPopoverOpen(false);
    }
    if (this.glacierPopover) {
      this.glacierPopover.hidden = !this.glacierOpen;
      if (this.glacierOpen) this._positionGlacierPopover();
    }
    this.btnGlacier?.setAttribute('aria-expanded', String(this.glacierOpen));
  }

  _toggleGlacierPopover() {
    this._setGlacierPopoverOpen(!this.glacierOpen);
  }

  _setDiwaliPopoverOpen(open) {
    this.diwaliOpen = Boolean(open);
    if (this.diwaliOpen) {
      if (this.glacierOpen) this._setGlacierPopoverOpen(false);
      if (this.atmoOpen) this._setAtmoPopoverOpen(false);
    }
    if (this.diwaliPopover) {
      this.diwaliPopover.hidden = !this.diwaliOpen;
      if (this.diwaliOpen) this._positionPopover(this.diwaliPopover, this.btnDiwali, 304, 420);
    }
    this.btnDiwali?.setAttribute('aria-expanded', String(this.diwaliOpen));
  }

  _toggleDiwaliPopover() {
    this._setDiwaliPopoverOpen(!this.diwaliOpen);
  }

  _setAtmoPopoverOpen(open) {
    this.atmoOpen = Boolean(open);
    if (this.atmoOpen) {
      if (this.glacierOpen) this._setGlacierPopoverOpen(false);
      if (this.diwaliOpen) this._setDiwaliPopoverOpen(false);
    }
    if (this.atmoPopover) {
      this.atmoPopover.hidden = !this.atmoOpen;
      if (this.atmoOpen) this._positionPopover(this.atmoPopover, this.btnAtmosphere, 272, 260);
    }
    this.btnAtmosphere?.setAttribute('aria-expanded', String(this.atmoOpen));
  }

  _toggleAtmoPopover() {
    this._setAtmoPopoverOpen(!this.atmoOpen);
  }

  // ---- Photorealistic Diwali Mode API & One-Click Palace/Path Exploration ----
  setDiwaliMode(enabled, { applyTwilight = true, instant = false } = {}) {
    const on = Boolean(enabled);
    const wasOn = Boolean(this.diwali?.isEnabled?.());
    if (on && !wasOn) {
      this._preDiwaliGrade = this.viewer.gradeName || 'day';
      this._diwaliAppliedTwilight = false;
      this._diwaliUserOverrodeGrade = false;
    }
    this.diwali?.setEnabled?.(on);
    const st = this.getDiwaliState();
    if (on && applyTwilight && st.autoTwilight) {
      const cur = this.viewer.gradeName || 'day';
      if (cur === 'day' || cur === 'overcast' || cur === 'golden') {
        this._diwaliAppliedTwilight = true;
        this.viewer.setGrade?.('dusk');
      }
    } else if (!on && wasOn) {
      if (this._diwaliAppliedTwilight && !this._diwaliUserOverrodeGrade && this._preDiwaliGrade) {
        if (this.viewer.gradeName !== this._preDiwaliGrade) {
          this.viewer.setGrade?.(this._preDiwaliGrade);
        }
      }
      this._diwaliAppliedTwilight = false;
      this._diwaliUserOverrodeGrade = false;
    }
    const grade = this.viewer.gradeName || 'day';
    this.diwali?.update?.(this.viewer.time || 1.5, {
      serenoFreeze: this.water?.getLakeFreezeValue?.('lago-sereno') || 0,
      gradeName: grade,
    });
    this._syncLifeCrowd(this.viewer.time || 1.5, grade);
    this.updateLighting(grade, { refreshShadow: !instant });
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(on
      ? '🪔 Diwali Festival Mode ON · Terracotta diyas, jhalaar curtains, floating lake lamps, sky lanterns & fireworks'
      : 'Diwali Mode OFF');
    return on;
  }

  _isDiwaliCrowdActive() {
    const d = this.getDiwaliState();
    return Boolean(d.enabled && d.scope !== 'palace' && d.festivalCrowd !== false);
  }

  _syncLifeCrowd(time = 1.5, grade = this.viewer.gradeName || 'day') {
    const serenoFreeze = this.water?.getLakeFreezeValue?.('lago-sereno') || 0;
    const dState = this.getDiwaliState();
    this.life?.update?.(0.016, time, {
      clockHour: this.timeOfDay,
      gradeName: grade,
      rain: this.rainLevel,
      serenoFreeze,
      cinematicPure: this.photorealCinemaMode,
      residentsVisible: this.residentsVisible,
      festivalCrowd: this._isDiwaliCrowdActive(),
      diwaliMode: Boolean(dState.enabled),
      activa: this.activa,
      avatar: this.avatar,
      avatarVisible: Boolean(!this.photorealCinemaMode && this.avatar?.group?.visible && this.avatarMode && !this.ridingActiva && !this.boating),
      playerPos: null,
    });
    this.diwaliAvatars?.update?.(0.016, time, {
      diwaliEnabled: Boolean(dState.enabled),
      diwaliScope: dState.scope || 'grand',
      crowdDensity: dState.crowdDensity || 'festive',
      cinematicPure: this.photorealCinemaMode,
      residentsVisible: this.residentsVisible,
      playerPos: null,
      anarsEnabled: Boolean(dState.anars),
    });
  }

  setDiwaliScope(scope) {
    const s = this.diwali?.setScope?.(scope) || (scope === 'palace' ? 'palace' : 'grand');
    if (this.diwali?.isEnabled?.()) {
      const grade = this.viewer.gradeName || 'dusk';
      this.diwali.update(this.viewer.time || 1.5, {
        serenoFreeze: this.water?.getLakeFreezeValue?.('lago-sereno') || 0,
        gradeName: grade,
      });
      this._syncLifeCrowd(this.viewer.time || 1.5, grade);
      this._updateLightPool(true);
      this.water?.invalidateReflection?.();
    }
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(s === 'palace'
      ? '🪔 Serene Palace-Only Diwali · Raj Niwas, Surya Mahal & Villa Aurelia path illuminated'
      : '🪔 City-Wide Grand Diwali · Entire lake city illuminated with fireworks, Anar crackers & festive avatars');
    return s;
  }

  setDiwaliOption(key, value) {
    const isStringOpt = key === 'scope' || key === 'crackerIntensity' || key === 'crowdDensity';
    const ok = Boolean(this.diwali?.setOption?.(key, isStringOpt ? value : Boolean(value)));
    if (!ok) return false;
    if (this.diwali?.isEnabled?.()) {
      const grade = this.viewer.gradeName || 'dusk';
      this.diwali.update(this.viewer.time || 1.5, {
        serenoFreeze: this.water?.getLakeFreezeValue?.('lago-sereno') || 0,
        gradeName: grade,
      });
      this._syncLifeCrowd(this.viewer.time || 1.5, grade);
      this._updateLightPool(true);
      this.water?.invalidateReflection?.();
    }
    this._syncUI();
    this.viewer.dirty = true;
    return true;
  }

  getDiwaliState() {
    return this.diwali?.getState?.() || {
      enabled: false,
      scope: 'grand',
      diyas: true,
      lakeDiyas: true,
      decor: true,
      lanterns: true,
      fireworks: true,
      anars: true,
      chakris: true,
      groundCrackers: true,
      crackerIntensity: 'grand',
      crowdDensity: 'festive',
      festivalCrowd: true,
      autoTwilight: true,
    };
  }

  goToPalaceSpot(spotId) {
    const taj = this.heritage?.tajInfo;
    const tf = taj?.frame;
    const deckW = taj?.deckW ?? 1.85;
    const roofW = taj?.roofW ?? (deckW + 6.52);
    const tyaw = taj?.yaw || 0;
    const lp = this.spec.heritage?.leelaPalace;
    const lz = (lp?.z ?? -0.58) + 0.18;
    const spots = {
      'bungalow-to-palace': {
        pos: [2.63, -15.2, -0.56],
        yaw: Math.PI, // Facing South straight down the diya-lit path from Villa Aurelia to Raj Niwas!
        label: 'Walk: Villa Aurelia → Isola Lotus Walk → Rajpath Setu → Raj Niwas',
      },
      'raj-niwas-courtyard': tf ? {
        pos: tf.pt(11.4, 0.0, deckW + 0.04),
        yaw: Math.PI * 0.5 - tyaw, // Inside East Torana Gate facing West across shimmering Lotus Pool & Bangladar Pavilion!
        label: 'Raj Niwas Mahal · Makrana Marble Courtyard & Lotus Reflecting Pool',
      } : null,
      'raj-niwas-darbar': tf ? {
        pos: tf.pt(-3.6, -6.32, deckW + 0.06),
        yaw: Math.PI - tyaw, // Inside Hollow South Grand Darbar Hall facing sculpted Peacock Takht & Sheesh Mahal alcoves!
        camDist: 2.30,
        camH: 1.38,
        camPitch: 0.08,
        label: 'Raj Niwas Mahal · Grand Darbar Hall & Sheesh Mahal',
      } : null,
      'raj-niwas-rooftop': tf ? {
        pos: tf.pt(0.0, -6.65, roofW + 0.04),
        yaw: -tyaw, // On Open Upper Rooftop Chhatri Terrace inside Maharaja Baradari Pavilion overlooking the lake city!
        label: 'Raj Niwas Mahal · Upper Rooftop Chhatri Terrace & Maharaja Pavilion',
      } : null,
      'raj-niwas-lake-sit': tf ? {
        pos: tf.pt(-5.10, 6.78, deckW + 0.04),
        yaw: -tyaw,
        seatId: 'seat-raj-nw-window',
        firstPersonSeat: true,
        label: 'Raj Niwas Mahal · Seated Inside Royal Lake Suite Arch Observing Lago Sereno',
      } : null,
      'raj-niwas-charbagh': tf ? {
        pos: tf.pt(-21.2, 0.0, deckW + 0.04),
        yaw: Math.PI * 0.5 - tyaw, // Stepping out of Sheesh Mahal facing West across Charbagh Lotus Fountain & Sunset Chhatri!
        label: 'Raj Niwas Mahal · West Mughal Charbagh Rose & Lotus Lake Garden',
      } : null,
      'raj-niwas-verandah': tf ? {
        pos: tf.pt(1.2, -11.8, deckW + 0.04),
        yaw: Math.PI - tyaw, // On South Outer Marble Lake Verandah facing South across Lago Sereno toward Monte Aurora!
        label: 'Raj Niwas Mahal · 360° Outer Marble Lake Verandah & Sunset Terrace',
      } : null,
      'raj-niwas-boat-ghat': tf ? {
        pos: tf.pt(4.0, 14.2, deckW + 0.04),
        yaw: -tyaw, // At North Royal Boat Arrival Gate overlooking pier-raj-niwas & Villa Aurelia!
        label: 'Raj Niwas Mahal · North Royal Boat Arrival Ghat',
      } : null,
      'surya-mahal': lp ? {
        pos: [lp.center[0] + 6.2, lp.center[1], lz],
        yaw: -Math.PI * 0.5, // Facing East over black-and-white chevron pool & Bhojtal!
        label: 'Surya Mahal · Leela Palace Udaipur Courtyard',
      } : null,
    };
    const spot = spots[spotId];
    if (!spot) return false;
    if (this.ridingActiva) this.activa.stopParked?.();
    this.ridingActiva = false;
    this.activa.riderActive = false;
    this.boating = false;
    this.ridingTram = false;
    this.seated = null;
    this.santoriniPaverMode = 'grey';
    this.fpActiva = false;
    this._resetAvatarMotionState();
    this._setDiwaliPopoverOpen(false);
    this._ensureWalkMode();
    const wp = s2t(spot.pos[0], spot.pos[1], spot.pos[2]);
    this.viewer.walker?.teleport?.(wp, spot.yaw, 0);
    if (this.viewer.walker) {
      const hit = raycastGroundBVH(this.viewer.walker, wp.x, wp.y + 0.85, wp.z, 1.1, 2.5);
      const gy = typeof hit === 'number' ? hit : hit?.y;
      if (gy !== null && gy !== undefined && Number.isFinite(gy)) {
        this.viewer.walker.position.y = gy;
      }
    }
    this.avatarMode = true;
    this.avatarFirstPerson = false;
    this.avatar.setVisible(true);
    this.avatar.setFirstPerson(false);
    this.avatar.snapPose?.(this.viewer.walker.position, spot.yaw);
    this.avatar.updateLocomotion?.(0.016, {
      position: this.viewer.walker.position,
      yaw: spot.yaw,
      pitch: 0,
      velocity: { x: 0, y: 0, z: 0 },
      onGround: true,
      walker: this.viewer.walker,
    });
    this._lastSafeWalkPos = this.viewer.walker?.position ? this.viewer.walker.position.clone() : null;
    this.viewer.camera?.up?.set(0, 1, 0);
    this.camYawOff = 0;
    this.camPitch = spot.camPitch ?? 0.18;
    if (spot.seatId) {
      const targetSeat = this.seats.seats.find((s) => s.id === spot.seatId);
      if (targetSeat) {
        this.sitOnSeat(targetSeat, { firstPerson: Boolean(spot.firstPersonSeat), instant: true });
      }
    } else {
      this._snapChaseCam(this.viewer.walker.position, spot.yaw, spot.camDist ?? 3.3, spot.camH ?? 1.48);
    }
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water?.invalidateReflection?.();
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(spot.seatId
      ? `${spot.label} · Drag to look around · C 1st/3rd person · E stand & roam`
      : `${spot.label} · WASD walk · C 1st/3rd view · E sit · Esc orbit`);
    return true;
  }

  setRain(on) {
    this.rainTarget = on ? 1.0 : 0.0;
    if (this.viewer.paused) {
      this.rainLevel = this.rainTarget; this.groundWet = this.rainLevel;
      this.snowLevel = this._computeSnowTarget();
      this.atmosphere?.setSnowLevel?.(this.snowLevel, this.rainLevel);
    }
    this.updateLighting(this.viewer.gradeName || 'day');
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(on ? 'Monsoon / Alpine Rain Ambience active · wet glossy hex pavers & drifting valley mist' : 'Rain Ambience off');
  }

  setTimeOfDay(hour) {
    if (this.diwali?.isEnabled?.()) this._diwaliUserOverrodeGrade = true;
    const h = clamp(Number(hour) || 12, 5.0, 22.5);
    this.timeOfDay = h;
    this.sharedUniforms.uClockHour.value = h;
    this._continuousClockActive = true;
    const rebuildSky = Math.abs(h - this._lastSkyRebuildHour) >= 0.45;
    if (rebuildSky) this._lastSkyRebuildHour = h;
    let grade = 'day';
    if (this.viewer.env?.setContinuousTime) {
      const state = this.viewer.env.setContinuousTime(h, {
        overridesByGrade: this.viewer.data?.presentation?.lighting || null,
        exrPMREMs: this._exrPMREMs,
        rebuildSky,
      });
      grade = state?.grade || this.viewer.env.gradeName || 'day';
      this.viewer.gradeName = grade;
      this.viewer.applyGrade?.();
    } else {
      if (h < 6.4) grade = 'dusk';
      else if (h < 7.8) grade = 'golden';
      else if (h < 16.6) grade = 'day';
      else if (h < 18.0) grade = 'golden';
      else if (h < 19.2) grade = 'sunset';
      else if (h < 20.4) grade = 'dusk';
      else grade = 'night';
      if (this.viewer.gradeName !== grade) this.viewer.setGrade(grade);
    }
    this._syncSharedUniforms(this.viewer.time || 0);
    this.updateLighting(grade, { refreshShadow: rebuildSky, preserveFog: Boolean(this.viewer.env?.setContinuousTime) });
    this._syncUI();
    this.viewer.dirty = true;
  }

  updateLighting(gradeName = this.viewer.gradeName || 'day', { refreshShadow = true, preserveFog = false } = {}) {
    const r = this.rainLevel;
    if (!this.dream) this.groundWet = r;
    const wet = this._wetShown = this.groundWet;
    // Sync nominal clock hour when preset switches grade explicitly (outside manual continuous scrubber)
    if (!this._continuousClockActive) {
      const nomHour = { day: 14.8, golden: 17.6, sunset: 18.9, dusk: 20.0, night: 21.6, aurora: 22.0, overcast: 13.5 }[gradeName];
      if (nomHour !== undefined) {
        this.timeOfDay = nomHour;
        if (this.sunSlider) this.sunSlider.value = String(clamp(nomHour, 5.5, 22.0));
      }
    }
    this._continuousClockActive = false;
    this._syncSharedUniforms(this.viewer.time || 0);
    // Apply loaded EXR sky PMREM for matching grade when served over HTTP
    const exrRT = this.viewer.env?.applyExternalPMREM ? this._exrPMREMs?.get(gradeName) : null;
    if (exrRT) this.viewer.env.applyExternalPMREM(exrRT);
    // Crisp alpine lake-valley atmospheric perspective (default FloorForge fog is calibrated for 25 m plots
    // and would wash out Lago Sereno & distant snow-capped Monte Aurora at 540 m!).
    const fog = this.viewer.env?.fog;
    if (fog && !preserveFog) {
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
    } else if (fog && preserveFog && r > 0.01) {
      const rainFog = new THREE.Color(gradeName === 'dusk' || gradeName === 'night' || gradeName === 'aurora' ? '#2c3c58' : gradeName === 'sunset' ? '#9e697d' : '#9eb0bc');
      fog.color.lerp(rainFog, r * 0.45);
      fog.density += r * 0.00085;
    }

    const diwaliOn = Boolean(this.diwali?.isEnabled?.());
    this.terrain.updateLighting(gradeName, r);
    this.water.updateLighting(gradeName, r, diwaliOn);
    this.terrain.updateFreeze?.(this.water);
    this.paths.updateLighting(gradeName, r, wet);
    this.bridges.updateLighting(gradeName, r);
    this.villas.updateLighting(gradeName, r, wet);
    this.districts.updateLighting(gradeName, r, wet);
    this.market.updateLighting(gradeName, r);
    this.heritage.updateLighting(gradeName, r, diwaliOn);
    this.diwali?.updateLighting?.(gradeName);
    this.lakesideV3.updateLighting(gradeName, r);
    this.tram.updateLighting(gradeName, r);
    this.atmosphere.updateLighting(gradeName, r);
    this.activa.updateLighting(gradeName, r);
    this._syncPorchLights(gradeName);
    this._syncHandLantern(gradeName);
    this.dream?.updateLighting(gradeName, r);
    this._updateLightPool(true);
    if (refreshShadow) this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();

    // Also make Villa Aurelia's OWN terracotta hex pavers & yellow border (both base cache & merged solid batch) glisten wet in Rain Mode!
    this._applyHeroWetRoughness(wet, 0.78, 1.45);
  }

  applyInteriorTheme(finishChoices = null) {
    const key = finishChoices?.villas || this.viewer?.finishChoices?.villas || 'curated';
    const updated = this.villas?.applyInteriorTheme?.(key, [this.staticMerge?.group]) || 0;
    this.water?.invalidateReflection?.();
    this.viewer.dirty = true;
    return updated;
  }

  setPhotorealCinemaMode(on = true) {
    const pure = Boolean(on);
    this.photorealCinemaMode = pure;
    this.group.traverse((o) => {
      if (PHOTOREAL_HIDE_NAMES.has(o.name)) o.visible = !pure;
    });
    if (this.market?.group) this.market.group.visible = !pure;
    if (this.activa?.group) this.activa.group.visible = !pure;
    if (pure && this.avatar) this.avatar.setVisible(false);
    this.water?.invalidateReflection?.();
    this.viewer.dirty = true;
    return pure;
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

  // Give the pooled GPU PointLights to the N nearest / highest-impact lamps. With `dt` (the frame loop) a slot changes
  // lamps by fading (light-fade.js) and a lamp that is already lit is preferred a little, so walking past a row of
  // lanterns never switches one off between two frames. Without it (camera cuts, presets, captures) it is immediate.
  _updateLightPool(force = false, dt = null) {
    if (!this._lightPool?.length) return;
    const cam = this.viewer.camera;
    if (!cam) return;
    const moved = cam.position.distanceToSquared(this._lastPoolPos);
    const cut = dt === null || moved > 64;   // no walk, ride or boat covers 8 m between two rankings: a jump
    this._poolAge = dt === null ? 0 : (this._poolAge || 0) + dt;
    this._tmpFwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const due = force || moved >= 4.0 || (this._poolAge > 0.25 && (moved > 0.09 || this._tmpFwd.dot(this._lastPoolFwd) < 0.985));
    if (this._handLantern?.visible && this._handLanternLight.intensity > 0) {
      this._handLantern.getWorldPosition(this._handLanternLight.pos);
    }
    if (due || this.ridingActiva) this.activa.syncHeadLightPos?.();
    if (due) {
      this._poolAge = 0;
      this._lastPoolPos.copy(cam.position);
      this._lastPoolFwd.copy(this._tmpFwd);
      this._tmpFocus.copy(cam.position).addScaledVector(this._tmpFwd, 12);
      const top = this._poolTop;
      top.reset();
      for (let i = 0; i < this._lightDefs.length; i++) {
        const d = this._lightDefs[i];
        if (!d || d.intensity <= 0.05) continue;
        const dCamSq = cam.position.distanceToSquared(d.pos);
        const dFocSq = this._tmpFocus.distanceToSquared(d.pos);
        const effSq = Math.min(dCamSq, dFocSq);
        const prio = d.priority || 1.0;
        const score = (prio * d.intensity * Math.sqrt(Math.max(4, d.distance))) / (4 + effSq * 0.04);
        top.offer(d, !cut && this._poolSlots.holds(d) ? score * 1.3 : score);
      }
      this._poolSlots.want(top.items, top.count, cut);
    }
    if (!cut) this._poolSlots.step(dt);
  }

  // 3-split texel-snapped CSM + primary sun frustum update (covers full Golden Mile [-220..220]).
  _updateAdaptiveShadow(force = false) {
    const movingActor = this.isInteractiveActive();
    if (this.csm) {
      this.csm.update(force, this._frameCount, movingActor, this._csmHideList);
      return;
    }
    const env = this.viewer.env;
    const cam = this.viewer.camera;
    const sm = this.viewer.renderer?.shadowMap;
    if (!env?.sun?.shadow?.camera || !cam) return;
    if (force && sm) sm.needsUpdate = true;
  }

  // Viewer lookdev hook (index.js _makeDebugMaterial): merged draws read roughness/metalness per vertex
  // (draw-merge.js), and the normals view of a packed RG normal map needs saturate(), which MeshNormalMaterial's
  // fragment shader (no <common> chunk in three r186) lacks.
  decorateDebugMaterial(debugMaterial, src, mode) {
    const m = decorateVertexRMDebugMaterial(debugMaterial, src, mode);
    if (mode === 'normals' && m?.isMeshNormalMaterial && isPackedNormalTexture(m.normalMap)) {
      chainCompile(m, 'vlc-dbg-rg-normal', (shader) => {
        shader.fragmentShader = `#ifndef saturate\n#define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\n${shader.fragmentShader}`;
      });
    }
    return m;
  }

  syncDebugUI(mode = 'none') {
    if (this.debugSel && this.debugSel.value !== mode) this.debugSel.value = mode;
    this.csm?.setDebug?.(mode === 'cascades');
    this.terrain?.setMountainDebug?.(mode);
  }

  // Opt-in realism telemetry (lake-city/realism.js): turning it on starts a fresh measurement.
  setRealismTelemetry(on = true) {
    this.realism.enabled = Boolean(on);
    if (this.realism.enabled) this.realism.reset();
    return this.realism.enabled;
  }

  // Residents a camera can see: inside its frustum (a 0.9 m sphere about the body's middle) and within `maxDist`.
  // Occlusion is ignored, so this counts high. Solo mode and the cinema mode show none.
  visibleResidents(camera = this.viewer.camera, maxDist = 60) {
    if (!camera || !this.life || !this.residentsVisible || this.photorealCinemaMode) return 0;
    camera.updateMatrixWorld();
    _npcFrustum.setFromProjectionMatrix(_npcViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = camera.getWorldPosition(_camEyeTmp);
    const list = this.life.allResidents || this.life.residents || [];
    const activeN = this.life?.activeResidentCount ? this.life.activeResidentCount() : list.length;
    let n = 0;
    for (let i = 0; i < activeN; i++) {
      const r = list[i];
      if (!r || r.wx === undefined) continue;
      _npcSphere.center.set(r.wx, r.wy + 0.9, r.wz);
      _npcSphere.radius = 0.9;
      if (_npcSphere.center.distanceTo(eye) < maxDist && _npcFrustum.intersectsSphere(_npcSphere)) n++;
    }
    return n;
  }

  getRealismTelemetry() {
    const baseTotal = this.life?.baseResidentCount ?? (this.life?.residents?.length || 0);
    const dState = this.getDiwaliState();
    const diwaliOn = Boolean(dState.enabled);
    const diwaliActive = this.diwaliAvatars?.getActiveCount ? this.diwaliAvatars.getActiveCount() : 0;
    const shownBase = (this.residentsVisible && !this.photorealCinemaMode && !diwaliOn) ? baseTotal : 0;
    const shownActive = diwaliOn ? diwaliActive : shownBase;
    return {
      ...this.realism.snapshot(),
      residents: {
        total: baseTotal,
        shown: shownBase,
        soloMode: !this.residentsVisible,
        visible: this.visibleResidents(),
        awareness: this.life?.awareness?.() || null,
      },
      festivalCrowd: {
        active: diwaliOn && diwaliActive > 0,
        density: dState.crowdDensity || 'festive',
        sculptedCount: diwaliActive,
        extra: diwaliOn ? diwaliActive : 0,
        totalActive: shownActive,
      },
      activeMode: this.ridingActiva ? 'activa' : this.boating ? 'boat' : this.ridingTram ? 'tram' : this.seated ? 'seated' : this._seatSeq ? `seat-${this._seatSeq.phase}` : this.avatarMode ? 'walk' : 'orbit',
      characters: characterTelemetry([
        this.residentsVisible ? this.life?.residents?.map((r) => r.person) : null, this.dream?.modules?.cast?.people?.(),
      ], this._looks?.get(this.avatar)?.face),
      avatar: {
        preset: this.avatar?.preset || null,
        roster: (this.avatars || []).map((a) => a.preset),
        switches: this.avatarSwitches,
        camera: this.avatarFirstPerson ? 'fp' : this.avatarCam,
        wetness: +((this._wetOverride || this._wet).level).toFixed(3),
        hemWetness: +((this._wetOverride || this._wet).splash).toFixed(3),
        sheltered: this._sheltered,
      },
    };
  }

  getTelemetry() {
    const actorPos = this.ridingActiva
      ? this.activa.position
      : this.boating
        ? this.boats.getSeatWorld()
        : this.viewer.walker?.position || this.viewer.camera?.position;
    const surface = actorPos && this.sampler?.surfaceAt
      ? this.sampler.surfaceAt(actorPos.x, -actorPos.z, actorPos.y)
      : null;
    return {
      activeMode: this.ridingActiva ? 'activa' : this.boating ? 'boat' : this.ridingTram ? 'tram' : this.avatarMode ? 'walk' : 'orbit',
      boatViewMode: this.boatViewMode,
      surface,
      camCollided: this._lastCamCollided,
      camFov: this._camFov,
      csm: this.csm?.getStats?.() || null,
      passScheduler: this.passScheduler?.getStats?.() || null,
      refraction: this.water?.getRefractionStats?.() || null,
      geometryQuantize: this.geometryQuantizeStats || null,
      staticMerge: this.staticMerge ? {
        merged: this.staticMerge.merged, removed: this.staticMerge.removed, savedDraws: this.staticMerge.savedDraws,
        programsSaved: this.staticMerge.programsSaved, dynamicMaterials: this.staticMerge.dynamicMaterials,
      } : null,
      heroMerge: this.heroMerge ? { merged: this.heroMerge.merged, removed: this.heroMerge.removed, savedDraws: this.heroMerge.savedDraws } : null,
      compressedTextures: this.compressedTextures?.getStats?.() || null,
      assetMode: this.assetPack?.mode || 'offline-procedural',
      assetsLoaded: this.assetPack?.loaded || null,
      audio: this.audio?.getTelemetry?.() || null,
      porchLanternsOn: this.porchLanternsOn,
      clockHour: this.timeOfDay,
      rainLevel: this.rainLevel,
      frozenLakes: this.getLakeFrozenState(),
      citySnow: this.getWinterSnowState(),
      winterSnowfall: this.winterSnowfall,
      snowLevel: this.snowLevel,
      diwali: this.getDiwaliState(),
      interiorThemes: {
        choices: { ...(this.viewer?.finishChoices || {}) },
        villasActive: this.villas?.activeTheme || 'curated',
      },
      ...(this.dream ? { dream: this.dream.telemetry() } : {}),
    };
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
    v.onStatus?.(this.krishna ? `${this.spec.title} · press Q to travel, N for the tour` : 'Villa Lago · Bungalow Lake City · Twin lakes, Fiume Aare, Raj Niwas & Surya Mahal');
    return true;
  }

  toggleAurora() {
    if (this.diwali?.isEnabled?.()) this._diwaliUserOverrodeGrade = true;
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
      if (p.grade && v.gradeName !== p.grade) {
        if (this.diwali?.isEnabled?.()) this._diwaliUserOverrodeGrade = true;
        v.setGrade(p.grade);
      }
      this.rainTarget = p.rain ? 1.0 : 0.0;
      this.groundWet = this.rainTarget; // a cut to a rainy postcard: it has been raining there for a while
      if (v.paused) {
        this.rainLevel = this.rainTarget; this.groundWet = this.rainLevel;
        this.snowLevel = this._computeSnowTarget();
        this.atmosphere?.setSnowLevel?.(this.snowLevel, this.rainLevel);
      }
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
    this._syncShowcaseWalkIn(eye);
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    if (this.viewSel) this.viewSel.value = id;
    this._syncUI();
    v.dirty = true;
    v.onStatus?.(this.krishna ? p.label : `Villa Lago · ${p.label}`);
    this.dream?.onPreset(p);
    return true;
  }

  // ---- Interactive Modes: Avatar [V], Activa [G]/[E], Boats [B], Sakura Tram [T], Sit [E] ----
  isInteractiveActive() {
    return Boolean(this.avatarMode || this.ridingActiva || this.boating || this.ridingTram || this.seated);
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
    this.viewer.onStatus?.(this._vName('Orbit exploration mode · V Avatar · G Activa · B Boat · T Tram'));   // >>> dream-vehname <<<
  }

  _resetAvatarMotionState() {
    this._avatarYawVel = 0;
    this.footPlanter?.reset();
    this._idleYaw = null;
    this._stepOffset = 0;
    this._stepOffsetV = 0;
    this._prevStepY = null;
    this._prevAvatarVel.set(0, 0, 0);
    this._avatarAccel.set(0, 0, 0);
    this._prevAvatarY = null;
    this._walkSlopeLean = 0;
    this._avatarLean.pitch = 0;
    this._avatarLean.roll = 0;
    this._avatarClimbVy = 0;
    this._avatarHeadPitch = 0;
    this._lanternPendulum.ax = 0;
    this._lanternPendulum.az = 0;
    this._lanternPendulum.vx = 0;
    this._lanternPendulum.vz = 0;
    if (this.avatar?.group) {
      this.avatar.group.rotation.x = 0;
      this.avatar.group.rotation.z = 0;
    }
    if (this._handLantern) this._handLantern.rotation.set(0, 0, 0);
  }

  exitAllInteractive() {
    if (this.ridingActiva) this.activa.stopParked?.();
    this.avatarMode = false;
    this.avatarFirstPerson = false;
    this.seatedFirstPerson = false;
    this.ridingActiva = false;
    this.fpActiva = false;
    this.activa.riderActive = false;
    this.boating = false;
    this.ridingTram = false;
    this.seated = null;
    this.santoriniPaverMode = 'grey';
    this._seatSeq = null;
    this.chai?.reset();
    this._poseFade = null;
    this.avatarCam = 'ots';
    this._preSitPos = null;
    this._dragLook = false;
    this._fpYaw = null;
    this._fpPitch = null;
    this._fpEyeY = null;
    this._resetAvatarMotionState();
    this.avatar.setVisible(false);
    this.avatar.setFirstPerson(false);
    this.viewer.camera?.up?.set(0, 1, 0);
    this._setPrompt(null);
    this._syncUI();
  }

  // Sit comfortably on ANY bench, café chair, veranda swing, or Raj Niwas lakeside seat!
  sitOnSeat(seat, { firstPerson = null, instant = false } = {}) {
    if (!seat) return false;
    if (!instant && (seat.bench || seat.sequence) && this.avatarMode && !this.ridingActiva && !this.boating && !this.ridingTram && !this.seated && this.viewer.walker) {
      return this._beginSeatApproach(seat);
    }
    this._seatSeq = null;
    this._poseFade = null;
    if (this.viewer.mode !== 'walk') this._ensureWalkMode();
    this.viewer.keys?.clear?.();
    const w = this.viewer.walker;
    this._preSitPos = w?.position ? w.position.clone() : null;
    this._preSitAvatarMode = this.avatarMode;
    this._resetAvatarMotionState();
    this.seated = { seat, swingPhase: 0, enterBlend: instant ? 1 : 0.18 };
    // Default to 1st-person seated lake-gazing when sitting from Normal Walk Mode;
    // in Avatar Mode keep 3rd-person (or honor explicit firstPerson flag), toggleable anytime with [C]!
    this.seatedFirstPerson = firstPerson !== null ? Boolean(firstPerson) : !this.avatarMode;
    this.camYawOff = 0;
    this.camPitch = this.seatedFirstPerson ? 0.09 : (seat.indoorView ? 0.14 : 0.22);
    const sp = seat.position || seat.pos;
    if (sp) {
      this.avatar.group.position.set(sp.x, sp.y, sp.z);
      this.avatar.group.rotation.set(0, seat.yaw, 0);
      this.avatar.setVisible(!this.seatedFirstPerson);
      this.avatar.setFirstPerson(this.seatedFirstPerson);
      const seatH = seat.outdoor ? (seat.seatH ?? 0.44) : this.seats.measureSeatTop(seat);
      this.avatar.updateSeatedRelax(0.016, { style: seat.style, blend: this.seated.enterBlend, swingAngle: 0, seatTop: seatH });
      if (instant) {
        const cv = this._computeSeatedCam(seat, seatH, 0);
        this.camPos.copy(cv.eye);
        this.camVel.set(0, 0, 0);
        this.camLook.copy(cv.tgt);
        this.camLookVel.set(0, 0, 0);
        this.viewer.camera.fov = cv.fov;
        this.viewer.camera.updateProjectionMatrix();
        this.viewer.camera.position.copy(cv.eye);
        this.viewer.camera.up.set(0, 1, 0);
        this.viewer.camera.lookAt(cv.tgt);
      }
    }
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(`Seated · ${seat.label} · Drag to look around · C ${this.seatedFirstPerson ? '3rd Person' : '1st-Person Lake View'} · E stand up`);
    return true;
  }

  toggleSeatedView() {
    if (!this.seated) return false;
    this.viewer.keys?.delete?.('KeyC');
    this.seatedFirstPerson = !this.seatedFirstPerson;
    this.camYawOff = 0;
    this.camPitch = this.seatedFirstPerson ? 0.09 : (this.seated.seat?.indoorView ? 0.14 : 0.22);
    this.avatar.setVisible(!this.seatedFirstPerson);
    this.avatar.setFirstPerson(this.seatedFirstPerson);
    const s = this.seated.seat;
    const seatH = s.outdoor ? (s.seatH ?? 0.44) : this.seats.measureSeatTop(s);
    const cv = this._computeSeatedCam(s, seatH, 0);
    this.camPos.copy(cv.eye);
    this.camVel.set(0, 0, 0);
    this.camLook.copy(cv.tgt);
    this.camLookVel.set(0, 0, 0);
    this._camFov = cv.fov;
    this.viewer.camera.fov = cv.fov;
    this.viewer.camera.updateProjectionMatrix();
    this.viewer.camera.position.copy(cv.eye);
    this.viewer.camera.up.set(0, 1, 0);
    this.viewer.camera.lookAt(cv.tgt);
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(this.seatedFirstPerson
      ? `1st-Person Seated View · ${s.label} · Drag to gaze across the lake · C 3rd Person · E stand up`
      : `3rd-Person Seated View · ${s.label} · Drag to orbit · C 1st Person · E stand up`);
    return this.seatedFirstPerson;
  }

  standUpFromSeat() {
    if (!this.seated) return false;
    if (this.avatarMode && !this.ridingActiva && !this.boating && !this.ridingTram && this.viewer.walker) return this._beginSeatRise();
    this.viewer.keys?.delete?.('KeyE');
    const s = this.seated.seat;
    const w = this.viewer.walker;
    this.seated = null;
    this.santoriniPaverMode = 'grey';
    this.seatedFirstPerson = false;
    this._resetAvatarMotionState();
    if (w) {
      let dest = null;
      const candidates = [];
      if (s?.standPos) candidates.push(s.standPos.clone());
      if (this._preSitPos) candidates.push(this._preSitPos.clone());
      if (s?.position) {
        candidates.push(new THREE.Vector3(
          s.position.x - Math.sin(s.yaw || 0) * 0.92,
          s.position.y,
          s.position.z - Math.cos(s.yaw || 0) * 0.92,
        ));
      }
      for (const c of candidates) {
        const hit = raycastGroundBVH(w, c.x, c.y + 0.9, c.z, 1.0, 2.2);
        const gy = typeof hit === 'number' ? hit : hit?.y;
        const py = (gy !== null && gy !== undefined && Number.isFinite(gy)) ? gy : c.y;
        const body = this.sampler?.waterBodyAt?.(c.x, -c.z, 0.0);
        const frozen = this.sampler?.isFrozenIceAt?.(c.x, -c.z, 0.0);
        if (body && !frozen && py < body.waterZ + 0.18) continue;
        dest = new THREE.Vector3(c.x, py, c.z);
        break;
      }
      if (dest) {
        w.teleport?.(dest, s?.yaw ?? w.yaw, 0);
        this._lastSafeWalkPos = w.position.clone();
      }
      this._fpYaw = w.yaw;
      this._fpPitch = 0;
      this._fpEyeY = w.eyeY;
      this.avatar.setFirstPerson(Boolean(this.avatarMode && this.avatarFirstPerson));
      this.avatar.setVisible(Boolean(this.avatarMode && !this.avatarFirstPerson));
      this.avatar.snapPose?.(w.position, w.yaw);
      if (this.avatarMode && !this.avatarFirstPerson) {
        this.camYawOff = 0;
        this.camPitch = 0.20;
        this._snapChaseCam(w.position, w.yaw, 3.4, 1.52);
      } else if (!this.avatarMode) {
        this.viewer.camera.position.set(w.position.x, w.eyeY, w.position.z);
        this.viewer.camera.rotation.order = 'YXZ';
        this.viewer.camera.rotation.set(0, w.yaw, 0);
      }
    }
    this._preSitPos = null;
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(`Stood up from ${s?.label || 'seat'} · WASD walk · E interact`);
    return true;
  }

  // ---- Sitting down and standing up as one movement (avatar mode; see seat-sequence.js) ----
  _beginSeatApproach(seat) {
    const w = this.viewer.walker;
    const radius = w.s?.radius ?? 0.27;
    let plan = planSeat(seat, w.position, { radius });
    if (!plan) return false;
    // a tree, post or bin in the way round the near end of the bench: sit at the other end
    if (plan.arm && !this._seatRouteClear(w.position, plan, radius)) {
      const alt = planSeat(seat, w.position, { radius, side: -plan.arm.side });
      if (alt && this._seatRouteClear(w.position, alt, radius)) plan = alt;
    }
    // a table, a cart or a chair across the way: go round it through one point to the side
    if (!this._seatRouteClear(w.position, plan, radius)) {
      const via = this._seatDetour(w.position, plan, radius);
      if (via) plan.waypoints.unshift(via);
    }
    if (this.avatarFirstPerson) {
      this.avatarFirstPerson = false;
      this.avatarCam = 'ots';
      this.avatar.setFirstPerson(false);
      this.avatar.setVisible(true);
    }
    this._seatSeq = { phase: 'approach', plan, wp: 0, time: 0, best: Infinity, stuck: 0, turnTime: 0 };
    this.viewer.keys?.delete?.('KeyE');
    this._setPrompt(null);
    this._syncUI();
    this.viewer.onStatus?.(`Sitting on ${seat.label} · any move key cancels`);
    return true;
  }

  // Whether the walk to a seat is open: each waypoint has room for the body, and nothing solid crosses the legs
  // between them at knee or chest height.
  _seatRouteClear(from, plan, radius) {
    const surfaces = this.viewer.walker?.surfaces;
    if (!surfaces?.length) return true;
    const ray = this._seatRay ||= new THREE.Ray();
    const cast = (o, dx, dz, far) => {
      ray.origin.copy(o);
      ray.direction.set(dx, 0, dz);
      for (const bvh of surfaces) {
        const h = bvh?.raycastFirst?.(ray, THREE.DoubleSide, 0, far);
        if (h && h.distance <= far) return true;
      }
      return false;
    };
    const o = _seatRouteO, a = _seatRouteA;
    let prev = from;
    for (const wp of plan.waypoints) {
      for (const up of [0.45, 1.1]) {
        o.set(wp.x, wp.y + up, wp.z);
        // the body's own radius: the stand spot in front of a bench is planned just clear of it
        for (let k = 0; k < 8; k++) if (cast(o, Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4), radius)) return false;
        a.set(wp.x - prev.x, 0, wp.z - prev.z);
        const len = a.length();
        if (len > 0.1) {
          a.divideScalar(len);
          o.set(prev.x, wp.y + up, prev.z);
          if (cast(o, a.x, a.z, len)) return false;
        }
      }
      prev = wp;
    }
    return true;
  }

  // One point off to the side of the walk to a seat from which all of it is clear, the shortest such way round;
  // null if there is none within a few metres.
  // Whether one of the city's seated residents (life.js café guests) sits on this seat.
  residentOnSeat(seat) {
    const sp = seat?.position;
    if (!sp) return false;
    return (this.life?.residents || []).some((r) => r.role === 'seated' && Math.hypot(r.fixedX - sp.x, -r.fixedY - sp.z) < 0.35);
  }

  // The nearest seat (as SeatSystem.findNearest picks) that no resident is sitting on.
  _nearestFreeSeat(worldPos, maxDist) {
    let best = null, bestD = maxDist;
    for (const s of this.seats.seats) {
      if (Math.abs(s.position.y - worldPos.y) > 1.35 || this.residentOnSeat(s)) continue;
      const d = Math.hypot(s.position.x - worldPos.x, s.position.z - worldPos.z);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  _seatDetour(from, plan, radius) {
    const first = plan.waypoints[0];
    const dx = first.x - from.x, dz = first.z - from.z, len = Math.hypot(dx, dz);
    if (len < 0.5) return null;
    const px = -dz / len, pz = dx / len;
    let best = null, bestLen = Infinity;
    for (const t of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      for (const off of [0.6, 1.0, 1.5, 2.1, 2.8]) {
        for (const sgn of [1, -1]) {
          const vx = from.x + dx * t + px * off * sgn, vz = from.z + dz * t + pz * off * sgn;
          const total = Math.hypot(vx - from.x, vz - from.z) + Math.hypot(first.x - vx, first.z - vz);
          if (total >= bestLen) continue;
          const via = new THREE.Vector3(vx, Math.max(from.y, first.y), vz);
          if (this._seatRouteClear(from, { waypoints: [via, ...plan.waypoints] }, radius)) { best = via; bestLen = total; }
        }
      }
    }
    return best;
  }

  // The input that walks the body to the bench and turns it round (the player moving takes over and cancels).
  _seatApproachInput(dt, w, input) {
    const q = this._seatSeq;
    if (q.phase !== 'approach' && q.phase !== 'turn') return input;
    if (Math.abs(input.forward || 0) > 0.05 || Math.abs(input.strafe || 0) > 0.05 || Math.abs(input.turn || 0) > 0.05 || input.jump) {
      this._seatSeq = null;
      this.viewer.onStatus?.('Sitting cancelled');
      return input;
    }
    q.time += dt;
    const spd = Math.hypot(w.velocity?.x || 0, w.velocity?.z || 0);
    const out = this._seatInput || (this._seatInput = { forward: 0, strafe: 0, turn: 0, run: false, crouch: false, jump: false });
    out.forward = 0;
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    if (q.phase === 'approach') {
      const pts = q.plan.waypoints;
      let tgt = pts[q.wp];
      let dist = Math.hypot(tgt.x - w.position.x, tgt.z - w.position.z);
      if (q.wp < pts.length - 1 && dist < 0.35) { q.wp++; q.best = Infinity; q.stuck = 0; tgt = pts[q.wp]; dist = Math.hypot(tgt.x - w.position.x, tgt.z - w.position.z); }
      const last = q.wp === pts.length - 1;
      if (dist < q.best - 0.01) { q.best = dist; q.stuck = 0; } else q.stuck += dt;
      if ((last && (dist < 0.05 || (dist < 0.14 && spd < 0.25))) || q.stuck > 1.2 || q.time > 10) {
        q.phase = 'turn';
        q.turnTime = 0;
      } else {
        const want = Math.atan2(-(tgt.x - w.position.x), -(tgt.z - w.position.z));
        w.yaw += clamp(wrap(want - w.yaw), -3.4 * dt, 3.4 * dt);
        const align = Math.cos(wrap(want - w.yaw));
        out.forward = clamp(dist * (last ? 2.2 : 3.0), last ? 0.16 : 0.4, 1) * clamp((align - 0.3) / 0.6, 0, 1);
        return out;
      }
    }
    // turn round on the spot to face the way the seat faces; the feet step round
    q.turnTime += dt;
    const dYaw = wrap(q.plan.yaw - w.yaw);
    w.yaw += clamp(dYaw, -2.4 * dt, 2.4 * dt);
    const bodyOff = Math.abs(wrap(q.plan.yaw - (this.avatar.visualYaw ?? w.yaw)));
    const stepping = this.footPlanter.feet.some((f) => f.mode !== 'plant');
    if ((Math.abs(dYaw) < 0.02 && bodyOff < 0.08 && !stepping && spd < 0.06 && q.turnTime > 0.25) || q.turnTime > 2.5) q.phase = 'ready';
    return out;
  }

  _beginSeatLower(w) {
    const q = this._seatSeq;
    const d = Math.hypot(w.position.x - q.plan.stand.x, w.position.z - q.plan.stand.z);
    if (d > 0.4) {
      this._seatSeq = null;
      this.viewer.onStatus?.(`Couldn't get to ${q.plan.seat.label}`);
      return;
    }
    w.velocity?.set?.(0, w.velocity.y || 0, 0);
    q.phase = 'lower';
    q.t = 0;
    q.r0 = this._avatarRoot.clone();
    q.yaw0 = this.avatar.visualYaw ?? q.plan.yaw;
    this._preSitPos = w.position.clone();
    this._preSitAvatarMode = true;
    this._capturePoseFade(0.3);
    this._setPrompt(null);
  }

  _beginSeatRise() {
    const w = this.viewer.walker;
    const s = this.seated.seat;
    let plan = this.seated.seq;
    let r1;
    if (plan) {
      r1 = w.position.clone();                       // the walker never left the spot it sat down from
    } else {
      // a seat taken directly (a camera preset, a first-person sit): stand up in front of it, where the walker fits
      r1 = this._seatStandSpot(s);
      if (!r1) return false;
      w.teleport?.(r1, s.yaw ?? w.yaw, 0);
      const sp = s.position || s.pos;
      plan = {
        seat: s, yaw: s.yaw || 0, slot: new THREE.Vector3(sp.x, sp.y, sp.z), stand: r1, arm: null,
        seatTop: s.outdoor ? (s.seatH ?? 0.44) : this.seats.measureSeatTop(s),
      };
      this.footPlanter.reset();                      // the feet plant where the seated pose has them
    }
    w.yaw = plan.yaw;
    this.viewer.keys?.delete?.('KeyE');
    this._seatSeq = { phase: 'rise', plan, t: 0, r0: this.avatar.group.position.clone(), r1, yaw0: plan.yaw, armW: plan.arm ? (this.seated.armW ?? 1) : 0 };
    this.seated = null;
    this.santoriniPaverMode = 'grey';
    this.seatedFirstPerson = false;
    this.avatarFirstPerson = false;
    if (this.avatarCam === 'fp') this.avatarCam = 'ots';
    this.avatar.setFirstPerson(false);
    this.avatar.setVisible(true);
    this._setPrompt(null);
    this._syncUI();
    return true;
  }

  // Where to stand up to from a seat the body did not walk to: the seat's stand position, where the walk started, or
  // in front of it; on ground, not in open water.
  _seatStandSpot(s) {
    const w = this.viewer.walker;
    const candidates = [];
    if (s?.standPos) candidates.push(s.standPos.clone());
    if (this._preSitPos) candidates.push(this._preSitPos.clone());
    if (s?.position) candidates.push(new THREE.Vector3(s.position.x - Math.sin(s.yaw || 0) * 0.92, s.position.y, s.position.z - Math.cos(s.yaw || 0) * 0.92));
    for (const c of candidates) {
      const hit = raycastGroundBVH(w, c.x, c.y + 0.9, c.z, 1.0, 2.2);
      const gy = typeof hit === 'number' ? hit : hit?.y;
      const py = (gy !== null && gy !== undefined && Number.isFinite(gy)) ? gy : c.y;
      const body = this.sampler?.waterBodyAt?.(c.x, -c.z, 0.0);
      const frozen = this.sampler?.isFrozenIceAt?.(c.x, -c.z, 0.0);
      if (body && !frozen && py < body.waterZ + 0.18) continue;
      return new THREE.Vector3(c.x, py, c.z);
    }
    return null;
  }

  // One frame of sitting down or standing up: the root travels between the stand spot and the seat, the seated
  // pose blends in or out, the trunk leans to keep the weight over the feet, the feet hold, the hand works the
  // armrest. Nothing jumps: it starts from where the body is and ends where the walk carries on.
  _updateSeatTransition(dt, w) {
    const v = this.viewer;
    const q = this._seatSeq;
    const plan = q.plan;
    const av = this.avatar;
    const lowering = q.phase === 'lower';
    q.t = Math.min(1, q.t + clamp(dt, 0, 0.05) / (lowering ? LOWER_S : RISE_S));
    const c = lowering ? lowerCurves(q.t) : riseCurves(q.t);
    const root = this._avatarRoot.lerpVectors(q.r0, lowering ? plan.slot : q.r1, c.move);
    const yaw = q.yaw0 + Math.atan2(Math.sin(plan.yaw - q.yaw0), Math.cos(plan.yaw - q.yaw0)) * smooth01(0, 0.3, q.t);
    av.group.position.copy(root);
    av.group.rotation.set(0, yaw, 0);
    av.setVisible(true);
    av.updateSeatedRelax(dt, { style: plan.seat?.style || 'chair', blend: c.blend, seatTop: plan.seatTop });
    applyTrunkLean(av, c.lean - (plan.arm ? SEAT_RECLINE * c.recline : 0));
    if (this._poseFade) this._applyPoseFade(dt);
    this.footPlanter.update(dt, { walker: w, root, yaw, hold: true, place: lowering ? plan.feet : null });
    settleHands(av, c.blend);
    // the hand works the armrest while it can reach it, taking hold and letting go at a hand's pace
    q.armW = plan.arm ? stepArmWeight(q.armW ?? (lowering ? 0 : 1), c.arm * armrestReach(av, plan.arm.side, plan.arm.contact), clamp(dt, 0, 0.05)) : 0;
    const armW = q.armW;
    if (plan.arm) reachArmrest(av, plan.arm.side, plan.arm.contact, armW, -0.22 * c.blend);
    this.chai?.postFeet(av, dt);
    this._avatarAccel.set(0, 0, 0);
    this._prevAvatarVel.set(0, 0, 0);
    this._stepAvatarCamera(root, w.yaw, 0, dt);
    if (this.realism.enabled) {
      const cc = this._sampleCameraClip();
      this.realism.sampleAvatar(av, { rootPos: root, speed: 0, dt, camOccluded: cc.occluded, camClip: cc.clip, fov: v.camera.fov });
      if (plan.arm && armW > 0.99) this.realism.sampleSeat(armrestContact(av, plan.arm, plan.yaw));
    }
    this._updateHudCard('SEAT', lowering ? 'Sitting' : 'Standing', `${plan.seat?.label || 'Bench'}`);
    if (q.t >= 1) {
      if (lowering) this._finishSeatLower(w);
      else this._finishSeatRise(w);
    }
    return true;
  }

  _finishSeatLower(w) {
    const plan = this._seatSeq.plan;
    const armW = this._seatSeq.armW ?? 1;
    this._seatSeq = null;
    this.seated = { seat: plan.seat, seq: plan, swingPhase: 0, enterBlend: 1, armW };
    this.seatedFirstPerson = false;
    this.camYawOff = 0;
    this.camPitch = 0.22;
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(`Seated · ${plan.seat.label} · Drag to look around · C 1st-Person Lake View · E stand up`);
  }

  _finishSeatRise(w) {
    const q = this._seatSeq;
    this._seatSeq = null;
    const av = this.avatar;
    av.visualYaw = w.yaw;
    if (av.yawSpring) { av.yawSpring.value = w.yaw; av.yawSpring.velocity = 0; }
    if (av.turnSpring) { av.turnSpring.value = 0; av.turnSpring.velocity = 0; }
    this._idleYaw = null;
    this._prevStepY = null;
    this._stepOffset = q.r1.y - w.position.y;
    this._stepOffsetV = 0;
    this._prevAvatarY = null;
    this._lastSafeWalkPos = w.position.clone();
    this._fpYaw = w.yaw;
    this._fpPitch = 0;
    this._fpEyeY = w.eyeY;
    this._preSitPos = null;
    this._capturePoseFade(0.35);
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(`Stood up from ${q.plan.seat?.label || 'seat'} · WASD walk · E interact`);
  }

  // Hand the pose over between two animation sources over `duration` seconds (seat transitions and walking): every
  // bone but the legs (the foot planter's) eases from the pose it had to the new one.
  _capturePoseFade(duration) {
    const av = this.avatar;
    const qs = av.bones.map((b) => b.quaternion.clone());
    this._poseFade = { avatar: av, quats: qs, hips: av.hips.position.clone(), t: 0, duration };
  }

  _applyPoseFade(dt) {
    const f = this._poseFade;
    const av = this.avatar;
    if (!f || f.avatar !== av) { this._poseFade = null; return; }
    f.t += clamp(dt, 0, 0.05);
    const k = smooth01(0, f.duration, f.t);
    if (k >= 1) { this._poseFade = null; return; }
    av.bones.forEach((b, i) => {
      if (FADE_SKIP.has(b.name)) return;
      b.quaternion.copy(_fadeQ.copy(f.quats[i]).slerp(b.quaternion, k));
    });
    av.hips.position.lerpVectors(f.hips, av.hips.position, k);
    av.group.updateMatrixWorld(true);
  }

  // C in avatar mode: over the shoulder -> first person -> foot-plant side view -> over the shoulder.
  cycleAvatarCamera(mode = null) {
    const cur = this.avatarFirstPerson ? 'fp' : (this.avatarCam || 'ots');
    const next = mode && AVATAR_CAMS.includes(mode) ? mode : AVATAR_CAMS[(AVATAR_CAMS.indexOf(cur) + 1) % AVATAR_CAMS.length];
    this.avatarCam = next;
    this.avatarFirstPerson = next === 'fp';
    this.avatar.setVisible(!this.avatarFirstPerson);
    this.avatar.setFirstPerson(this.avatarFirstPerson);
    if (next === 'ots' && this.viewer.walker) this._snapOtsCam(this._avatarRoot.lengthSq() ? this._avatarRoot : this.viewer.walker.position, this.viewer.walker.yaw);
    this._syncUI();
    this.viewer.dirty = true;
    return next;
  }

  // P: the next playable avatar takes over on foot, mid-stride: the same place, facing, gait phase, blends and
  // springs, the same pose on every bone, and the feet keep their planted contacts. Nothing compiles or uploads
  // (every avatar was built, patched and prewarmed at boot).
  switchAvatar(index = null) {
    const roster = this.avatars || [];
    if (roster.length < 2) return false;
    if (this.ridingActiva || this.boating || this.ridingTram || this.seated || this._seatSeq) {
      this.viewer.onStatus?.('Switch avatars while on foot');
      return false;
    }
    const from = this.avatar;
    const i = Number.isInteger(index) ? index : (roster.indexOf(from) + 1) % roster.length;
    const to = roster[i];
    if (!to || to === from) return false;
    copyAvatarMotion(from, to);
    to.group.position.copy(from.group.position);
    to.group.quaternion.copy(from.group.quaternion);
    from.bones.forEach((b, k) => {
      const t = to.bones[k];
      t.position.copy(b.position);
      t.quaternion.copy(b.quaternion);
      t.scale.copy(b.scale);
    });
    to.setFirstPerson(Boolean(from.firstPerson));
    to.setVisible(Boolean(from.visible));
    from.setVisible(false);
    from.setFirstPerson(false);
    if (this._handLantern && this._handLantern.parent === from.group) to.group.add(this._handLantern);
    this.footPlanter.rebind(to);
    this.avatar = to;
    this._poseFade = null;
    to.group.updateMatrixWorld(true);
    this._applyAvatarLook(0);
    this.avatarSwitches++;
    this._syncUI();
    this.viewer.dirty = true;
    const name = to.preset === 'nathan' ? 'Nathan' : to.preset === 'companion' ? 'the companion' : to.preset;
    this.viewer.onStatus?.(`Now walking as ${name} · P switches avatar`);
    return true;
  }

  // Wet cloth and creases on the avatar in play: rain soaks in unless the body is under a roof (checked a few times
  // a second), splashes wet the hems while walking on wet ground, and the creases follow this frame's pose.
  _applyAvatarLook(dt) {
    const look = this._looks?.get(this.avatar);
    if (!look) return;
    if (dt > 0) {
      const w = this.viewer.walker;
      this._shelterTimer -= dt;
      if (this._shelterTimer <= 0 && this.avatar.group.visible) {
        this._shelterTimer = 0.3;
        const p = this.avatar.group.position;
        _camTgtTmp.set(p.x, p.y + 1.85, p.z);
        this._sheltered = this.rainLevel > 0.02 && this._castWorld(_camTgtTmp, 0, 1, 0, 14) < 14;
      }
      const moving = this.avatarMode && !this.seated && !this._seatSeq ? Math.hypot(w?.velocity?.x || 0, w?.velocity?.z || 0) : 0;
      const exposed = this.avatarMode || this.ridingActiva || this.boating;
      if (exposed) stepWetness(this._wet, dt, { rain: this.rainLevel, sheltered: this._sheltered || this.ridingTram, speed: moving, groundWet: this.groundWet });
    }
    if (dt > 0 && this.avatar.group.visible && !this._seatSeq) {
      const w = this.viewer.walker;
      this._near ||= [null, null];
      this._near[0] = this.residentsVisible ? this.life?.residents : null; this._near[1] = this.dream?.modules?.cast?.residents?.() || null;
      look.notice(dt, this._near, this.avatarMode ? Math.hypot(w?.velocity?.x || 0, w?.velocity?.z || 0) : 0);
      look.turnToInterest(dt);
    }
    const wet = this._wetOverride || this._wet;
    look.setWetness(wet.level, wet.splash);
    if (this.avatar.group.visible) look.updateCreases();
  }

  // Proof captures: hold the clothes at a given wetness (null hands back to the rain).
  setAvatarWetness(level = null, splash = 0) {
    this._wetOverride = level === null ? null : { level: clamp(level, 0, 1), splash: clamp(splash, 0, 1) };
    this._applyAvatarLook(0);
    this.viewer.dirty = true;
  }

  _computeSeatedCam(s, seatH, breath = 0) {
    const sp = s.position || s.pos;
    if (this.seatedFirstPerson) {
      // Unobstructed anatomical eye-level seated gaze (seatH + 0.78 m) right over the lake, floating diyas & peaks!
      const fwdX = -Math.sin(s.yaw), fwdZ = -Math.cos(s.yaw);
      const eye = new THREE.Vector3(
        sp.x + fwdX * 0.20,
        sp.y + seatH + 0.78 + breath * 0.0035,
        sp.z + fwdZ * 0.20,
      );
      const lookYaw = s.yaw + clamp(this.camYawOff, -2.35, 2.35);
      const lookPitch = clamp(-this.camPitch + 0.03, -0.58, 0.72);
      const cp = Math.cos(lookPitch);
      const tgt = new THREE.Vector3(
        eye.x - Math.sin(lookYaw) * cp * 14,
        eye.y + Math.sin(lookPitch) * 14,
        eye.z - Math.cos(lookYaw) * cp * 14,
      );
      return { eye, tgt, fov: 62, firstPerson: true };
    }
    const a = s.yaw + this.camYawOff + (s.indoorView ? 0.55 : 0.35);
    const dist = s.indoorView ? 2.15 : 3.10;
    const elev = s.indoorView ? 1.48 : 1.95;
    const rawEye = new THREE.Vector3(
      sp.x + Math.sin(a) * dist * Math.cos(clamp(this.camPitch - 0.18, -0.25, 0.65)),
      sp.y + elev + Math.sin(clamp(this.camPitch - 0.18, -0.25, 0.65)) * dist * 0.65,
      sp.z + Math.cos(a) * dist * Math.cos(clamp(this.camPitch - 0.18, -0.25, 0.65)),
    );
    const tgt = new THREE.Vector3(sp.x, sp.y + 1.05, sp.z);
    return { eye: this.resolveCameraCollision(tgt, rawEye, 0.24), tgt, fov: 54, firstPerson: false };
  }

  // Continuous anti-fall & liquid-water recovery for BOTH Avatar Mode [V] and Normal Walk Mode [W]:
  // guarantees you can NEVER fall into liquid water or glitch through a Raj Niwas / bridge deck!
  _enforceSafeWalkFooting(w) {
    if (!w || !this.sampler) return false;
    const px = w.position.x, py = -w.position.z;
    const body = this.sampler.waterBodyAt?.(px, py, 0.0);
    const frozen = this.sampler.isFrozenIceAt?.(px, py, 0.0);
    const inLiquidWater = Boolean(body && !frozen && w.position.y < body.waterZ + 0.14);
    const fellOut = w.position.y < -3.45;
    if (inLiquidWater || fellOut) {
      let safe = this._lastSafeWalkPos ? this._lastSafeWalkPos.clone() : null;
      if (safe) {
        const sBody = this.sampler.waterBodyAt?.(safe.x, -safe.z, 0.0);
        const sFrz = this.sampler.isFrozenIceAt?.(safe.x, -safe.z, 0.0);
        if (sBody && !sFrz && safe.y < sBody.waterZ + 0.14) safe = null;
      }
      if (!safe) {
        const land = this.findSafeLandingNear(px, py, { allowFrozenIce: true, forActiva: false });
        safe = s2t(land.x, land.y, land.z);
      }
      w.position.copy(safe);
      w.velocity.set(0, 0, 0);
      w.onGround = true;
      w.eyeY = safe.y + (w.crouching ? w.s.crouchEye : w.s.eye);
      if (this.avatarMode) this.avatar.snapPose?.(safe, w.yaw);
      return true;
    }
    if (w.onGround && !inLiquidWater) {
      if (!this._lastSafeWalkPos) this._lastSafeWalkPos = w.position.clone();
      else this._lastSafeWalkPos.copy(w.position);
    }
    return false;
  }

  setResidentsVisible(on) {
    this.residentsVisible = Boolean(on);
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(this.residentsVisible
      ? 'Calm village residents visible (10 articulated locals)'
      : 'Solo peaceful mode · City residents hidden (peacocks & wildlife active)');
    return this.residentsVisible;
  }

  // Toggle ONLY the blue-and-white Santorini alley (Via del Tramonto) footpath between Grey stone cobble & Red terracotta hex-pavers
  setSantoriniPaverMode(mode) {
    const next = mode === 'red' ? 'red' : 'grey';
    this.santoriniPaverMode = this.paths?.setSantoriniPaverMode?.(next) || next;
    this.sampler?.setSantoriniRed?.(this.santoriniPaverMode === 'red');
    this.water?.invalidateReflection?.();
    this._syncUI();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(this.santoriniPaverMode === 'red'
      ? 'Blue-and-white Santorini alley footpath switched to terracotta red'
      : 'Blue-and-white Santorini alley footpath switched to grey Cycladic stone');
    return this.santoriniPaverMode;
  }

  // Grounded human walking dynamics for Bungalow Lake City (Avatar [V] & Normal Walk [W]):
  // natural stroll speed (6.2 km/h), weighty start/stop inertia, glacier-ice grip & sharp-turn pivot moderation!
  _stepGroundedWalk(w, dt, input, surfPre, isAvatar = false) {
    const origWalk = w.s.walkSpeed, origRun = w.s.runSpeed, origAccel = w.s.accel;
    const moving = Math.abs(input.forward || 0) > 0.05 || Math.abs(input.strafe || 0) > 0.05;
    w.s.walkSpeed = 1.72;
    w.s.runSpeed = 4.35;
    w.s.accel = surfPre?.id === 'ice' ? 5.2 : (moving ? 8.4 : 6.8);
    let effInput = input;
    if (isAvatar && moving && w.onGround !== false) {
      const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw);
      let mx = -fx * (input.forward || 0) + fz * (input.strafe || 0);
      let mz = -fz * (input.forward || 0) - fx * (input.strafe || 0);
      const ml = Math.hypot(mx, mz);
      if (ml > 1e-4) {
        mx /= ml; mz /= ml;
        const avYaw = this.avatar.group.rotation.y || w.yaw;
        const curFx = -Math.sin(avYaw), curFz = -Math.cos(avYaw);
        const cosAlign = mx * curFx + mz * curFz;
        if (cosAlign < 0.35) {
          const turnScale = 0.56 + 0.44 * clamp((cosAlign + 1) * 0.5, 0, 1);
          effInput = { ...input, forward: (input.forward || 0) * turnScale, strafe: (input.strafe || 0) * turnScale };
        }
      }
    }
    w.update(dt, effInput);
    w.s.walkSpeed = origWalk;
    w.s.runSpeed = origRun;
    w.s.accel = origAccel;
  }

  // Realistic, grounded Normal First-Person Walk Mode ([W]) inside Bungalow Lake City:
  // asymmetric human gait head-bob, subtle breathing at rest, damped look/stairs, surface-specific footsteps,
  // anti-fall water protection, AND full [E] sit-on-any-bench / Raj Niwas interaction!
  _updateFirstPersonWalk(dt, input) {
    const v = this.viewer;
    const w = v.walker;
    if (!w) return false;
    const safeDt = clamp(dt, 0.002, 0.05);
    this._fpBreathTime += safeDt;

    const surfBefore = this.sampler?.surfaceAt ? this.sampler.surfaceAt(w.position.x, -w.position.z, w.position.y) : { id: 'stone', label: 'Stone' };
    this._stepGroundedWalk(w, safeDt, input, surfBefore, false);
    this._enforceSafeWalkFooting(w);

    const vel = w.velocity || { x: 0, y: 0, z: 0 };
    const spd = Math.hypot(vel.x, vel.z);
    const running = Boolean(input.run && spd > 2.4);

    // Distance-coupled organic human gait phase (matches real footstep cadence!)
    const strideLen = running ? 2.04 : 1.28;
    if (w.onGround && spd > 0.08) {
      this._fpGaitPhase += (spd * safeDt / strideLen) * Math.PI * 2;
      const halfIdx = Math.floor((this._fpGaitPhase + 0.14) / Math.PI);
      if (halfIdx !== this._fpLastFootHalf && spd > 0.36) {
        this._fpLastFootHalf = halfIdx;
        const surf = this.sampler?.surfaceAt ? this.sampler.surfaceAt(w.position.x, -w.position.z, w.position.y) : surfBefore;
        this.audio.triggerFootstep(surf.id, { wet: this.groundWet, running });
        if (this.life?.emitParticle && (surf.id === 'ice' || this.rainLevel > 0.30 || surf.id === 'gravel')) {
          const pKind = surf.id === 'ice' ? 'snow' : this.rainLevel > 0.30 ? 'spray' : 'dust';
          this.life.emitParticle(w.position, new THREE.Vector3(-vel.x * 0.14, 0.32, -vel.z * 0.14), pKind);
        }
      }
    }

    // Smooth camera orientation & eye-height micro-damping (zero raw staircase stutter!)
    if (this._fpYaw === null || Math.abs(this._fpYaw - w.yaw) > 1.5) this._fpYaw = w.yaw;
    if (this._fpPitch === null) this._fpPitch = w.pitch;
    if (this._fpEyeY === null || Math.abs(this._fpEyeY - w.eyeY) > 0.65) this._fpEyeY = w.eyeY;
    this._fpYaw = damp(this._fpYaw, w.yaw, 24, safeDt);
    this._fpPitch = damp(this._fpPitch, w.pitch, 24, safeDt);
    this._fpEyeY = damp(this._fpEyeY, w.eyeY, 18, safeDt);

    // Asymmetric human gait head-bob (distinct heel-strike load + smooth mid-stance arc) + subtle breathing at rest!
    const bobAmp = clamp(spd / (running ? 4.8 : 2.3), 0, 1) * (w.onGround ? 1 : 0);
    const gp = this._fpGaitPhase;
    const asymVert = (-0.015 * Math.cos(gp * 2.0) + 0.005 * Math.sin(gp * 2.0) - 0.003 * Math.cos(gp * 4.0)) * (running ? 1.55 : 1.0) * bobAmp;
    const breathY = Math.sin(this._fpBreathTime * 1.55) * 0.0042 * (1 - bobAmp * 0.6);
    const sideSway = Math.cos(gp) * (running ? 0.022 : 0.014) * bobAmp;
    const pitchNod = -Math.sin(gp * 2.0) * (running ? 0.0055 : 0.0028) * bobAmp;
    const strideRoll = Math.cos(gp) * (running ? 0.0068 : 0.0038) * bobAmp - clamp((input.strafe || 0) * 0.009, -0.012, 0.012) * bobAmp;

    const cam = v.camera;
    cam.position.set(
      w.position.x + Math.cos(this._fpYaw) * sideSway,
      this._fpEyeY + asymVert + breathY - (w.landDip || 0),
      w.position.z - Math.sin(this._fpYaw) * sideSway,
    );
    cam.rotation.order = 'YXZ';
    cam.rotation.set(clamp(this._fpPitch + pitchNod, -1.45, 1.45), this._fpYaw, strideRoll);
    const wantFov = (v.walkFov || 62) + (running ? 3.5 : 0);
    if (Math.abs(cam.fov - wantFov) > 0.05) {
      cam.fov = damp(cam.fov, wantFov, 7, safeDt);
      cam.updateProjectionMatrix();
    }

    const f = v.levelOf?.(w.position.y);
    if (f !== undefined && f !== v.floor) { v.floor = f; v.onFloorChange?.(f); }
    v.hudUpdate?.();
    v.openings?.updateTarget?.();
    v.adapt?.(safeDt);
    v.updateProbe?.();

    // Context-sensitive [E] prompts in Normal Walk Mode too (Sit on ANY bench / Raj Niwas seat, Board Boat, Ride Activa!)
    this._updateWalkContextPrompt(w);
    return true;
  }

  _updateWalkContextPrompt(w) {
    const nearPierW = this.boats.nearestPier?.(w.position.x, -w.position.z, 8.5);
    const nearPorch = this._porchSwitchPos && w.position.distanceTo(this._porchSwitchPos) < 2.6;
    const dreamPrompt = this.dream?.contextPrompt(w.position) || null;
    if (dreamPrompt) {
      this._setPrompt(dreamPrompt);
    } else if (this.activa.distanceTo(w.position) < 2.95) {
      this._setPrompt({ text: 'Ride Activa [E]', action: () => this.toggleActiva() });
    } else if (nearPierW) {
      this._setPrompt({ text: `Board Boat at ${nearPierW.label} [E]`, action: () => this.boardBoatAtPier(nearPierW) });
    } else if (nearPorch) {
      this._setPrompt({
        text: `${this.porchLanternsOn ? 'Dim' : 'Light'} ${this.dream ? 'Villa Lago' : 'Villa Aurelia'} Lanterns [E]`,
        action: () => this.togglePorchLanterns(),
      });
    } else if (this.chai?.canOffer(w.position)) {
      this._setPrompt({ text: 'Chai at the tapri [E]', action: () => this.chai.start() });
    } else {
      let seat = this.seats.findNearest(w.position, 2.75);
      if (seat && this.residentOnSeat(seat)) seat = this._nearestFreeSeat(w.position, 2.75);
      if (seat) {
        this._setPrompt({
          text: `Sit · ${seat.label} [E]`,
          action: () => this.sitOnSeat(seat),
        });
      } else {
        this._setPrompt(null);
      }
    }
  }

  onLeaveWalk() {
    this.exitAllInteractive();
  }

  // Smart Safe Landing Finder for Boat -> Avatar, Boat -> Activa, Ice-Avatar -> Activa & Safe Thaw Rescue.
  findSafeLandingNear(planX, planY, { allowFrozenIce = true, forActiva = false, boatYaw = null } = {}) {
    const walker = this.viewer?.walker;
    const groundZ = (tx, ty, fallbackZ) => {
      const hit = raycastGroundBVH(walker, tx, fallbackZ + 1.2, -ty, 1.4, 3.0);
      const gy = typeof hit === 'number' ? hit : hit?.y;
      return (gy !== null && gy !== undefined && Number.isFinite(gy)) ? gy : fallbackZ;
    };
    if (!Number.isFinite(planX) || !Number.isFinite(planY)) {
      const fx = -6.0, fy = -21.5;
      const fz = groundZ(fx, fy, (this.sampler?.landHeight?.(fx, fy) ?? -0.60) + 0.04);
      return { x: fx, y: fy, z: fz, onIce: false, label: 'Villa Aurelia shore' };
    }
    const isStructBlocked = (tx, ty, opts) => Boolean(this.activa?.isBlockedByStructure?.(tx, ty, opts));
    const walkBounds = this.spec.walkBounds || [-158, -184, 158, 134];
    const inDryWalkBounds = (tx, ty) => (
      tx >= walkBounds[0] + 1.5 && tx <= walkBounds[2] - 1.5
      && ty >= walkBounds[1] + 1.5 && ty <= walkBounds[3] - 1.5
    );

    // 1. Directly on frozen glacier ice (beside boat when disembarking a boat, or right here if standing on ice!)
    if (allowFrozenIce && this.sampler?.isFrozenIceAt?.(planX, planY, 0.2)) {
      const yaw = boatYaw !== null ? boatYaw : (this.boats?.getActiveState?.()?.yaw ?? 0);
      const fx = -Math.sin(yaw), fy = Math.cos(yaw);
      const rx = Math.cos(yaw), ry = Math.sin(yaw);
      const candidates = [];
      if (boatYaw === null) {
        candidates.push([planX, planY]);
        for (const d of [1.4, 2.4, 3.4]) {
          candidates.push(
            [planX + rx * d, planY + ry * d],
            [planX - rx * d, planY - ry * d],
            [planX + fx * d, planY + fy * d],
            [planX - fx * d, planY - fy * d],
          );
        }
      } else {
        // Offsets 2.4-3.6 m beside boat hull (starboard, port, stern, bow, diagonals)
        for (const d of [2.8, 3.4, 2.4, 3.6, 4.4]) {
          candidates.push(
            [planX + rx * d, planY + ry * d],
            [planX - rx * d, planY - ry * d],
            [planX - fx * (d + 1.1), planY - fy * (d + 1.1)],
            [planX + fx * (d + 1.3), planY + fy * (d + 1.3)],
            [planX + (rx + fx) * (d * 0.78), planY + (ry + fy) * (d * 0.78)],
            [planX + (-rx + fx) * (d * 0.78), planY + (-ry + fy) * (d * 0.78)],
          );
        }
      }
      // Prefer strict open glacier ice (pad = -0.25) first, then shoreline verge (pad = 0.2)
      for (const pad of [-0.25, 0.2]) {
        for (const [tx, ty] of candidates) {
          const fr = this.sampler.isFrozenIceAt(tx, ty, pad);
          if (!fr) continue;
          if (this.sampler.isLiquidWaterAt?.(tx, ty, forActiva ? 0.45 : 0.2)) continue;
          if (isStructBlocked(tx, ty, { onIceLevel: true })) continue;
          if (forActiva && !this.activa._canOccupyPlan(tx, ty)) continue;
          const z = pad < 0
            ? fr.waterZ + 0.03
            : Math.max(fr.waterZ + 0.015, groundZ(tx, ty, fr.waterZ + 0.03));
          return { x: tx, y: ty, z, onIce: true, label: 'frozen glacier ice' };
        }
      }
    }

    // 2. Nearest pier within 26 m with dry, obstacle-free landing
    const pier = this.boats?.nearestPier?.(planX, planY, 26);
    if (pier?.landingPlan) {
      const [lx, ly] = pier.landingPlan;
      if (
        !this.sampler.isWater(lx, ly, forActiva ? 0.6 : 0.2)
        && !isStructBlocked(lx, ly)
        && (forActiva ? this.activa._canOccupyPlan(lx, ly) : inDryWalkBounds(lx, ly))
      ) {
        const z = groundZ(lx, ly, this.sampler.landHeight(lx, ly) + 0.04);
        return { x: lx, y: ly, z, onIce: false, label: pier.label };
      }
    }

    // 3. Outward spiral search for nearest flat, obstacle-free dry shoreline (rejecting raised planters/walls,
    //    checking a 1.1 m clear radius, and preferring open walkways over random lawn edges at similar distance).
    const radii = [3, 6, 9, 12, 15, 19, 24, 30, 40, 52, 68, 86, 110];
    const dryPad = forActiva ? 1.3 : 0.85;
    const WALKWAY_SURFACES = new Set(['cobble', 'stone', 'hexpaver', 'gravel']);
    const MAX_ELEV_ABOVE_LAND = 0.34;
    const CLEAR_RADIUS = 1.1;
    const WALKWAY_PREF_DIST = 6.5;
    const isNorthPonteQuay = (tx, ty) => (
      (tx >= -146.4 && tx <= -131.2 && ty >= -61.6 && ty <= -57.8)
      || (tx >= -146.4 && tx <= -143.3 && ty >= -57.8 && ty <= -47.2)
      || (tx >= -146.4 && tx <= -131.2 && ty >= -48.7 && ty <= -47.2)
    );
    const isSouthPonteQuay = (tx, ty) => (tx >= -145.6 && tx <= -126.4 && ty >= -103.6 && ty <= -89.2);
    const isPonteQuayDeck = (tx, ty, gy) => (
      (isNorthPonteQuay(tx, ty) && gy >= 0.24 && gy <= 0.68)
      || (isSouthPonteQuay(tx, ty) && gy >= 0.28 && gy <= 0.68)
    );
    const hasClearFlatGround = (tx, ty, gy, landZ) => {
      const onQuay = isPonteQuayDeck(tx, ty, gy);
      if (!onQuay && gy > landZ + MAX_ELEV_ABOVE_LAND) {
        return false;
      }
      const sampleClear = (nx, ny) => {
        if (isStructBlocked(nx, ny)) return false;
        const nLandZ = this.sampler.landHeight(nx, ny);
        const nGy = groundZ(nx, ny, nLandZ + 0.04);
        if (onQuay) return isPonteQuayDeck(nx, ny, nGy) && Math.abs(nGy - gy) <= 0.28;
        return nGy <= nLandZ + MAX_ELEV_ABOVE_LAND;
      };
      for (let k = 0; k < 12; k++) {
        const ca = (k / 12) * Math.PI * 2;
        if (!sampleClear(tx + Math.cos(ca) * CLEAR_RADIUS, ty + Math.sin(ca) * CLEAR_RADIUS)) return false;
      }
      for (let k = 0; k < 4; k++) {
        const ca = ((k + 0.5) / 4) * Math.PI * 2;
        if (!sampleClear(tx + Math.cos(ca) * (CLEAR_RADIUS * 0.5), ty + Math.sin(ca) * (CLEAR_RADIUS * 0.5))) return false;
      }
      return true;
    };
    const trySpiralFrom = (ox, oy, rs) => {
      let best = null;
      let firstValidR = null;
      for (const r of rs) {
        if (firstValidR !== null && r > firstValidR + WALKWAY_PREF_DIST) break;
        const steps = r === 0 ? 1 : (r <= 24 ? 24 : 16);
        for (let i = 0; i < steps; i++) {
          const ang = (i / steps) * Math.PI * 2;
          const tx = ox + Math.cos(ang) * r;
          const ty = oy + Math.sin(ang) * r;
          if (this.sampler.isWater(tx, ty, dryPad)) continue;
          if (isStructBlocked(tx, ty)) continue;
          if (forActiva ? !this.activa._canOccupyPlan(tx, ty) : !inDryWalkBounds(tx, ty)) continue;
          const landZ = this.sampler.landHeight(tx, ty);
          const gy = groundZ(tx, ty, landZ + 0.04);
          if (!hasClearFlatGround(tx, ty, gy, landZ)) continue;
          const surfId = this.sampler?.surfaceAt?.(tx, ty, gy)?.id || 'grass';
          const isWalkway = WALKWAY_SURFACES.has(surfId);
          const isWellDry = !this.sampler.isWater(tx, ty, dryPad + 0.8);
          const score = r - (isWalkway ? WALKWAY_PREF_DIST : 0) - (isWellDry ? 0.5 : 0);
          if (firstValidR === null) firstValidR = r;
          if (!best || score < best.score) {
            best = { x: tx, y: ty, z: gy, onIce: false, label: 'nearest shore', score, isWalkway, isWellDry };
          }
        }
        // Once we have a comfortably dry open walkway on this ring, no larger ring can beat its score.
        if (best && best.isWalkway && best.isWellDry) break;
      }
      return best ? { x: best.x, y: best.y, z: best.z, onIce: false, label: best.label } : null;
    };
    const directHit = trySpiralFrom(planX, planY, radii);
    if (directHit) return directHit;

    // 3b. For distant liquid outer lakes (Lago Thun, Lago Brienz · Bhojtal, Surya Sarovar), clamp search seed
    // onto the nearest edge of walkBounds so we ALWAYS land on the nearest shore rather than teleporting to Villa Aurelia!
    const clampX = clamp(planX, walkBounds[0] + 4.0, walkBounds[2] - 4.0);
    const clampY = clamp(planY, walkBounds[1] + 4.0, walkBounds[3] - 4.0);
    const clampedHit = trySpiralFrom(clampX, clampY, [0, 3, 6, 9, 12, 15, 19, 24, 30, 42, 56, 72]);
    if (clampedHit) return clampedHit;

    // Final dry fallback (Villa Aurelia waterfront terrace)
    const fx = -6.0, fy = -21.5;
    const fz = groundZ(fx, fy, this.sampler.landHeight(fx, fy) + 0.04);
    return { x: fx, y: fy, z: fz, onIce: false, label: 'Villa Aurelia shore' };
  }

  toggleAvatar() {
    if (this.avatarMode && !this.ridingActiva && !this.boating && !this.ridingTram) {
      this.exitToOrbit();
      return;
    }
    const fromBoat = this.boating;
    const boatSt = fromBoat ? this.boats.getActiveState() : null;
    if (this.ridingActiva) this.activa.stopParked?.();
    this.ridingActiva = false;
    this.activa.riderActive = false;
    this.boating = false;
    this.ridingTram = false;
    this.seated = null;
    this.santoriniPaverMode = 'grey';
    this.fpActiva = false;
    this._resetAvatarMotionState();
    this._ensureWalkMode();
    let statusMsg = 'Avatar Stroll · WASD / Arrows walk · Shift run · Ctrl crouch · Drag look · E sit/mount · G Activa · Esc exit';
    if (fromBoat && boatSt) {
      const land = this.findSafeLandingNear(boatSt.x, boatSt.y, { allowFrozenIce: true, forActiva: false, boatYaw: boatSt.yaw });
      this.viewer.walker?.teleport?.(s2t(land.x, land.y, land.z), boatSt.yaw, 0);
      statusMsg = land.onIce
        ? 'Stepped onto frozen glacier ice beside boat · WASD walk · G Activa · Esc exit'
        : `Stepped ashore near boat (${land.label}) · WASD walk · G Activa · Esc exit`;
    } else {
      const sp = this.spec.avatar?.spawn || [2.63, -15.2, -0.60];
      this.viewer.walker?.teleport?.(s2t(sp[0], sp[1], sp[2] + 0.06), this.spec.avatar?.yaw || 0, 0);
    }
    this.avatarMode = true;
    this.avatar.setVisible(true);
    this.avatar.setFirstPerson(false);
    this.avatar.snapPose?.(this.viewer.walker.position, this.viewer.walker.yaw);
    this.viewer.camera?.up?.set(0, 1, 0);
    this.camYawOff = 0; this.camPitch = OTS.pitch0;
    this.avatarCam = 'ots';
    this._snapChaseCam(this.viewer.walker.position, this.viewer.walker.yaw, 3.6, 1.55);
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(this._vName(statusMsg));   // >>> dream-vehname <<<
  }

  toggleActiva() {
    if (this.ridingActiva) {
      this.dismountActiva();
      return;
    }
    const fromBoat = this.boating;
    const boatSt = fromBoat ? this.boats.getActiveState() : null;
    const w = this.viewer.walker;
    const walkerFrozen = (this.avatarMode && !this.boating && !this.ridingTram && !this.seated && w)
      ? this.sampler?.isFrozenIceAt?.(w.position.x, -w.position.z, 0.0)
      : null;
    // Only treat Avatar as standing on frozen ice when physically AT ice elevation (NOT up on Ponte dei Fiori / a pier!)
    const fromAvatarOnIce = Boolean(walkerFrozen && w.position.y <= walkerFrozen.waterZ + 0.35);
    this.boating = false;
    this.ridingTram = false;
    this.seated = null;
    this.santoriniPaverMode = 'grey';
    this._resetAvatarMotionState();
    this._ensureWalkMode();
    this.avatarMode = true;
    this.ridingActiva = true;
    this.activa.riderActive = true;
    let statusMsg = 'Riding Activa · W/S or ↑/↓ throttle · A/D or ←/→ steer · Shift boost · C view · H light · L horn · E park · Esc exit';
    if (fromBoat && boatSt) {
      const land = this.findSafeLandingNear(boatSt.x, boatSt.y, { allowFrozenIce: true, forActiva: true, boatYaw: boatSt.yaw });
      this.activa.teleportToPlan(land.x, land.y, boatSt.yaw, land.z);
      statusMsg = land.onIce
        ? 'Honda Activa started on frozen ice beside boat! · W/S throttle · A/D steer · C view · E park'
        : `Honda Activa started near boat (${land.label})! · W/S throttle · A/D steer · C view · E park`;
    } else if (fromAvatarOnIce && w) {
      const land = this.findSafeLandingNear(w.position.x, -w.position.z, { allowFrozenIce: true, forActiva: true, boatYaw: null });
      this.activa.teleportToPlan(land.x, land.y, w.yaw, land.z);
      statusMsg = 'Honda Activa started on frozen glacier ice! · W/S throttle · A/D steer · C view · E park';
    }
    this.avatar.setVisible(!this.fpActiva);
    this.avatar.setFirstPerson(this.fpActiva);
    this.viewer.camera?.up?.set(0, 1, 0);
    this.camYawOff = 0; this.camPitch = 0.20;
    // Dream Lake City: an eased step-on keeps the camera gliding across instead of snapping (undefined in Lake City)
    if (!this.dream?.modules.vehicles?.beginMount?.()) this._snapChaseCam(this.activa.position, this.activa.yaw, 3.4, 1.45);
    this.updateLighting(this.viewer.gradeName);
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(this._vName(statusMsg));   // >>> dream-vehname <<<
  }

  dismountActiva() {
    if (!this.ridingActiva) return;
    if (this.dream?.modules.vehicles?.interceptDismount?.()) return; // Dream Lake City: brake + eased step-off first
    const wasFp = this.fpActiva;
    this.ridingActiva = false;
    this.fpActiva = false;
    this.activa.stopParked?.();
    this._resetAvatarMotionState();
    const upAxis = new THREE.Vector3(0, 1, 0);
    const localOffsets = [
      new THREE.Vector3(-0.92, 0, 0.05),
      new THREE.Vector3(0.92, 0, 0.05),
      new THREE.Vector3(0, 0, 1.25),
      new THREE.Vector3(0, 0, 0),
    ];
    let dm = this.activa.position.clone();
    for (const loc of localOffsets) {
      const cand = this.activa.position.clone().add(loc.clone().applyAxisAngle(upAxis, this.activa.yaw));
      const hit = raycastGroundBVH(this.viewer.walker, cand.x, cand.y + 0.6, cand.z, 1.2, 2.0);
      const gy = typeof hit === 'number' ? hit : hit?.y;
      const frozenDm = this.sampler?.isFrozenIceAt?.(cand.x, -cand.z, 0.0);
      if (gy !== null && gy !== undefined && Number.isFinite(gy)) cand.y = gy;
      else if (frozenDm) cand.y = frozenDm.waterZ + 0.015;
      else if (this.sampler) cand.y = this.sampler.landHeight(cand.x, -cand.z) + 0.04;
      const onIceLevel = Boolean(frozenDm && cand.y <= frozenDm.waterZ + 0.35);
      const body = this.sampler?.waterBodyAt?.(cand.x, -cand.z, 0.0);
      const inLiquid = Boolean(body && !frozenDm && cand.y < body.waterZ + 0.35);
      const inStruct = Boolean(this.activa.isBlockedByStructure?.(cand.x, -cand.z, { onIceLevel }));
      if (!inLiquid && !inStruct) {
        dm = cand;
        break;
      }
    }
    dm = this.dream?.modules.vehicles?.dismountSpot?.() || dm; // Dream Lake City: validated step-off spot
    this.viewer.walker?.teleport?.(dm, this.activa.yaw, 0);
    this.avatar.setVisible(true);
    this.avatar.setFirstPerson(false);
    this.avatar.snapPose?.(dm, this.activa.yaw);
    this.viewer.camera?.up?.set(0, 1, 0);
    if (wasFp) this._snapChaseCam(dm, this.activa.yaw, 3.6, 1.55);
    this.updateLighting(this.viewer.gradeName);
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(this._vName('Activa parked on side stand · Press E nearby to ride again · Esc exit'));   // >>> dream-vehname <<<
  }

  // Seamless grounded Activa/walk -> Boat transition at a nearby pier!
  boardBoatAtPier(pier) {
    if (this.ridingActiva) {
      this.ridingActiva = false;
      this.fpActiva = false;
      this.activa.stopParked?.();
    }
    this._resetAvatarMotionState();
    if (pier) this.boats.positionNearPier?.(pier);
    this.toggleBoat(this.boats.craft);
    this.viewer.onStatus?.(`Boarded ${this.boats.craft === 'riva' ? 'Mahogany Riva' : 'Wooden Rowboat'} from ${pier?.label || 'pier'} · WASD glide · C view · E dock`);
  }

  // Seamless Boat -> Pier walk landing transition when gliding near a pier!
  dockBoatAtPier(pier) {
    const p = pier || this.boats.nearestPier?.(this.boats.getActiveState().x, this.boats.getActiveState().y, 24);
    this.boating = false;
    this._resetAvatarMotionState();
    this._ensureWalkMode();
    const land = p?.landingPlan || [-6.0, -21.5];
    const lz = this.sampler.landHeight(land[0], land[1]) + 0.06;
    const wp = s2t(land[0], land[1], lz);
    const hit = raycastGroundBVH(this.viewer.walker, wp.x, wp.y + 0.8, wp.z, 1.2, 2.2);
    const gy = typeof hit === 'number' ? hit : hit?.y;
    if (gy !== null && gy !== undefined && Number.isFinite(gy)) wp.y = gy;
    this.viewer.walker?.teleport?.(wp, 0, 0);
    this.avatarMode = true;
    this.avatar.setVisible(true);
    this.avatar.setFirstPerson(false);
    this.avatar.snapPose?.(this.viewer.walker.position, this.viewer.walker.yaw);
    this.viewer.camera?.up?.set(0, 1, 0);
    this._snapChaseCam(wp, 0, 3.5, 1.55);
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(`Docked at ${p?.label || 'pier'} · Stepped ashore`);
  }

  _defaultBoatCamPitch(mode = this.boatViewMode) {
    return mode === 'helm' ? 0.16 : mode === 'angle' ? 0.08 : 0.24;
  }

  cycleBoatView() {
    const order = ['chase', 'helm', 'angle'];
    const idx = order.indexOf(this.boatViewMode);
    this.boatViewMode = order[(idx + 1) % order.length];
    if (this.boating) {
      this.camYawOff = 0;
      this.camPitch = this._defaultBoatCamPitch(this.boatViewMode);
      const isHelm = this.boatViewMode === 'helm';
      this.avatar.setVisible(!isHelm);
      this.avatar.setFirstPerson(isHelm);
      this._snapBoatCam();
      this._syncUI();
      this._focusCanvas();
      this.viewer.dirty = true;
      const lbl = isHelm
        ? 'Captain 1st-Person Helm'
        : this.boatViewMode === 'angle'
          ? '3rd-Angle Low 3/4 Bow'
          : '3rd-Person Chase';
      this.viewer.onStatus?.(this._vName(`Boat view: ${lbl} · C switch · V Avatar · G Activa`));   // >>> dream-vehname <<<
    }
    return this.boatViewMode;
  }

  _computeBoatCamVectors(speedKmh = 0, boatSteer = 0) {
    const st = this.boats.getActiveState();
    const seatW = this.boats.getSeatWorld();
    const isRiva = this.boats.craft === 'riva';
    if (this.boatViewMode === 'helm') {
      const boatMesh = this.boats.getActiveMesh();
      const fwdX = -Math.sin(st.yaw), fwdZ = -Math.cos(st.yaw);
      const eye = new THREE.Vector3(seatW.x + fwdX * 0.14, seatW.y + 0.64, seatW.z + fwdZ * 0.14);
      const lookYaw = st.yaw + this.camYawOff;
      const boatPitch = (boatMesh?.rotation?.x || 0) * 0.65;
      const boatRoll = (boatMesh?.rotation?.z || 0) * 0.55;
      const lookPitch = clamp(0.14 - this.camPitch * 0.85 + boatPitch, -0.45, 0.58);
      const cp = Math.cos(lookPitch);
      const tgt = new THREE.Vector3(
        eye.x - Math.sin(lookYaw) * cp * 14,
        eye.y + Math.sin(lookPitch) * 14,
        eye.z - Math.cos(lookYaw) * cp * 14,
      );
      // Anchor boat roll to hull heading st.yaw so looking left/right from helm keeps natural horizon tilt
      const up = new THREE.Vector3(
        -Math.sin(boatRoll) * Math.cos(st.yaw),
        Math.cos(boatRoll),
        Math.sin(boatRoll) * Math.sin(st.yaw),
      ).normalize();
      return { mode: 'helm', eye, tgt, up, fov: 64 + Math.min(5.0, (speedKmh / 40) * 5.0) };
    }
    if (this.boatViewMode === 'angle') {
      // Cinematic low three-quarter angle off the starboard-forward bow framing captain + boat + mountains
      const a = st.yaw - 0.72 + this.camYawOff;
      const dist = (isRiva ? 5.6 : 4.2) + Math.min(0.75, speedKmh * 0.02);
      const eye = new THREE.Vector3(
        seatW.x - Math.sin(a) * dist * Math.cos(this.camPitch * 0.45),
        seatW.y + 1.05 + Math.sin(this.camPitch) * 1.4,
        seatW.z - Math.cos(a) * dist * Math.cos(this.camPitch * 0.45),
      );
      const tgt = new THREE.Vector3(
        seatW.x - Math.sin(st.yaw) * 0.45,
        seatW.y + 0.55,
        seatW.z - Math.cos(st.yaw) * 0.45,
      );
      return { mode: 'angle', eye, tgt, up: new THREE.Vector3(0, 1, 0), fov: 54 + Math.min(4.0, (speedKmh / 40) * 4.0) };
    }
    // Default 'chase': behind-boat spring-damped chase camera
    const dist = (isRiva ? 8.2 : 5.6) + Math.min(1.1, speedKmh * 0.03);
    const a = st.yaw + this.camYawOff;
    const lookAhead = -boatSteer * Math.min(1.4, Math.abs(st.speed) * 0.20);
    const eye = new THREE.Vector3(
      seatW.x + Math.sin(a) * dist * Math.cos(this.camPitch),
      seatW.y + 1.85 + Math.sin(this.camPitch) * dist,
      seatW.z + Math.cos(a) * dist * Math.cos(this.camPitch),
    );
    const tgt = new THREE.Vector3(
      seatW.x - Math.sin(st.yaw) * 1.1 + Math.cos(st.yaw) * lookAhead,
      seatW.y + 0.65,
      seatW.z - Math.cos(st.yaw) * 1.1 - Math.sin(st.yaw) * lookAhead,
    );
    return { mode: 'chase', eye, tgt, up: new THREE.Vector3(0, 1, 0), fov: 56 + Math.min(5.0, (speedKmh / 40) * 5.0) };
  }

  /** Whoever is in the boat works it: both hands on the oars facing the stern, or on the wheel facing the bow. */
  _poseInBoat(dt, seat, steer, res) {
    const b = this.boats, hull = b.getActiveMesh(), h = (this._boatHands ||= {
      l: new THREE.Vector3(), r: new THREE.Vector3(), la: new THREE.Vector3(), ra: new THREE.Vector3(),
      wheel: { center: new THREE.Vector3(), axis: new THREE.Vector3(), radius: 0.17, angle: 0 },
    });
    if (b.craft === 'rowboat') {
      // Facing the stern, the left hand holds the starboard oar.
      b.getOarGrip(1, h.l, h.la); b.getOarGrip(-1, h.r, h.ra);
      const s = b.stroke;
      poseRowing(this.avatar, { dt, seat, hull, leftHand: h.l, rightHand: h.r, leftAxis: h.la, rightAxis: h.ra,
        sweep: (s.port.pull + s.star.pull) * 0.5, drive: Math.max(s.port.drive, s.star.drive), floor: 0.33, lookYaw: steer * 0.5 });
    } else {
      poseHelm(this.avatar, { dt, seat, hull, wheel: b.getWheel(h.wheel), steer: -steer, throttle: Math.max(0, res?.throttle || 0), floor: 0.30 });
    }
  }

  _snapBoatCam() {
    const isHelm = this.boatViewMode === 'helm';
    this.avatar.setVisible(!isHelm);
    this.avatar.setFirstPerson(isHelm);
    const cv = this._computeBoatCamVectors(0, 0);
    const eye = isHelm ? cv.eye : this.resolveCameraCollision(cv.tgt, cv.eye, 0.28);
    this.camPos.copy(eye);
    this.camVel.set(0, 0, 0);
    this.camLook.copy(cv.tgt);
    this.camLookVel.set(0, 0, 0);
    this._camFov = cv.fov;
    this.viewer.camera.fov = cv.fov;
    this.viewer.camera.updateProjectionMatrix();
    this.viewer.camera.position.copy(eye);
    this.viewer.camera.up.copy(cv.up);
    this.viewer.camera.lookAt(cv.tgt);
  }

  toggleBoat(craft = null) {
    if (this.boating && (!craft || craft === this.boats.craft)) {
      this.toggleAvatar();
      return;
    }
    if (craft) this.boats.setCraft(craft);
    if (this.ridingActiva) this.activa.stopParked?.();
    this.ridingActiva = false;
    this.activa.riderActive = false;
    this.ridingTram = false;
    this.seated = null;
    this.santoriniPaverMode = 'grey';
    this.fpActiva = false;
    this._resetAvatarMotionState();
    this._ensureWalkMode();
    this.avatarMode = true;
    this.boating = true;
    this.camYawOff = 0; this.camPitch = this._defaultBoatCamPitch(this.boatViewMode);
    this._snapBoatCam();
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    this._syncUI();
    this._focusCanvas();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(this._vName(`Boat Glide (${this.boats.craft === 'riva' ? 'Mahogany Riva Launch' : 'Wooden Rowboat'}) · WASD steer · C view · V Avatar · G Activa · Esc exit`));   // >>> dream-vehname <<<
  }

  toggleTram() {
    if (this.ridingTram) {
      this.exitToOrbit();
      return;
    }
    if (this.ridingActiva) this.activa.stopParked?.();
    this.ridingActiva = false;
    this.activa.riderActive = false;
    this.boating = false;
    this.seated = null;
    this.santoriniPaverMode = 'grey';
    this._resetAvatarMotionState();
    this._ensureWalkMode();
    this.avatarMode = false;
    this.ridingTram = true;
    this.avatar.setVisible(false);
    this.avatar.setFirstPerson(false);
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

  // Raycast chase camera from anchor -> desired eye against hero & Lake City BVHs so camera never clips inside solid walls/bridges!
  _cameraColliderBVHs() {
    const walker = this.viewer?.walker;
    const bvhs = [];
    if (walker?.bvh) bvhs.push(walker.bvh);
    if (Array.isArray(walker?.optionalBVHs)) {
      for (const b of walker.optionalBVHs) {
        // Skip invisible water-edge pedestrian barrier ribbons so boat/walk cameras never snap against open air!
        if (this._invisibleBarrierBVHs?.has(b)) continue;
        bvhs.push(b);
      }
    }
    // trunks planted on a walkway stay passable on foot, but a camera still pushes in front of one (the solid
    // trunks come in with the walker's colliders)
    if (this.treeCam?.pathBvh) bvhs.push(this.treeCam.pathBvh);
    return bvhs;
  }

  // Over the shoulder the collision line runs from the shoulder offset, so a trunk or post behind the body's other
  // side can hide the body while that line is clear. If something stands between the body (`body`, its centre)
  // and the lens, bring the lens in along its own line to the same depth, in front of it. Returns `eye`.
  _keepBodyInView(body, origin, eye, pad, minDist) {
    if (!body) return eye;
    const dir = _bodyRayDir.subVectors(eye, body);
    const bd = dir.length();
    if (bd < 0.3) return eye;
    dir.divideScalar(bd);
    this._camRay.set(body, dir);
    this._camRay.near = 0.12;
    this._camRay.far = bd;
    let hit = bd;
    for (const bvh of this._cameraColliderBVHs()) {
      const h = bvh?.raycastFirst?.(this._camRay.ray, THREE.DoubleSide);
      if (h && h.distance >= 0.12 && h.distance < hit) hit = h.distance;
    }
    if (hit >= bd) return eye;
    const along = _bodyRayAlong.subVectors(eye, origin);
    const cur = along.length();
    if (cur < 1e-4) return eye;
    eye.copy(origin).addScaledVector(along, Math.max(minDist, cur * Math.max(0, (hit - pad) / bd)) / cur);
    this._lastCamCollided = true;
    return eye;
  }

  // Realism telemetry: is solid geometry between the look target and the camera (the camera inside or behind a
  // wall)? resolveCameraCollision keeps the camera at least 0.55 m from its target, so a closer wall can still cut in.
  _cameraOccluded(origin, eye) {
    const dir = eye.clone().sub(origin);
    const dist = dir.length();
    if (dist < 0.14) return false;
    dir.divideScalar(dist);
    this._camRay.set(origin, dir);
    for (const bvh of this._cameraColliderBVHs()) {
      const hit = bvh?.raycastFirst?.(this._camRay.ray, THREE.DoubleSide);
      if (hit && hit.distance >= 0.12 && hit.distance < dist - 0.02) return true;
    }
    return false;
  }

  // Nearest world hit (m) along a unit direction from `origin` within `far`, or Infinity.
  _castWorld(origin, dx, dy, dz, far) {
    this._camRay.set(origin, this._castDir.set(dx, dy, dz));
    this._camRay.near = 0;
    this._camRay.far = far;
    let best = Infinity;
    for (const bvh of this._cameraColliderBVHs()) {
      const hit = bvh?.raycastFirst?.(this._camRay.ray, THREE.DoubleSide);
      if (hit && hit.distance < best && hit.distance <= far) best = hit.distance;
    }
    return best;
  }

  // Keep a camera at least `radius` from walls beside, above and below it (the near plane is 0.05 m out, so this
  // also keeps it from cutting into them); returns whether anything had to move.
  _clearCameraSides(eye, dir, radius = OTS.clear) {
    const rx = -dir.z, rz = dir.x, rl = Math.hypot(rx, rz) || 1;
    let moved = false;
    for (const [dx, dy, dz] of [[rx / rl, 0, rz / rl], [-rx / rl, 0, -rz / rl], [0, 1, 0], [0, -1, 0]]) {
      const d = this._castWorld(eye, dx, dy, dz, radius);
      if (d < radius) { eye.x -= dx * (radius - d); eye.y -= dy * (radius - d); eye.z -= dz * (radius - d); moved = true; }
    }
    return moved;
  }

  resolveCameraCollision(origin, desiredEye, pad = 0.28, minDist = 0.55) {
    const out = desiredEye.clone();
    this._lastCamCollided = false;
    const dir = out.clone().sub(origin);
    const maxDist = dir.length();
    if (maxDist > 0.08) {
      dir.divideScalar(maxDist);
      this._camRay.set(origin, dir);
      this._camRay.near = 0.12;
      this._camRay.far = maxDist;
      let bestDist = maxDist;
      const bvhs = this._cameraColliderBVHs();
      for (const bvh of bvhs) {
        if (!bvh?.raycastFirst) continue;
        const hit = bvh.raycastFirst(this._camRay.ray, THREE.DoubleSide);
        if (hit && hit.distance >= 0.12 && hit.distance < bestDist) {
          bestDist = hit.distance;
        }
      }
      if (bestDist < maxDist) {
        const clamped = Math.max(minDist, bestDist - pad);
        out.copy(origin).addScaledVector(dir, clamped);
        this._lastCamCollided = true;
      }
    }
    // Keep camera strictly above terrain & local lake/pond/ice surface
    if (this.sampler) {
      const body = this.sampler.waterBodyAt?.(out.x, -out.z, 0.0);
      const waterFloor = (body?.waterZ ?? this.spec.lake?.waterZ ?? -1.32) + 0.42;
      const groundFloor = Math.max(waterFloor, this.sampler.heightAt(out.x, -out.z) + 0.34);
      if (out.y < groundFloor) {
        out.y = groundFloor;
        this._lastCamCollided = true;
      }
    }
    return out;
  }

  _stepSpringCam(aimEye, aimTgt, dt, { eyeHL = 0.11, lookHL = 0.075, fovTarget = 56, vibeY = 0, origin = null, minDist = 0.55, body = null } = {}) {
    const colOrigin = origin || aimTgt;
    const safeEye = this._keepBodyInView(body, colOrigin, this.resolveCameraCollision(colOrigin, aimEye, 0.28, minDist), 0.28, minDist);
    const hitDesired = this._lastCamCollided;
    const sDt = clamp(dt, 0.001, 0.05);
    const sx = springDamper(this.camPos.x, this.camVel.x, safeEye.x, eyeHL, sDt);
    const sy = springDamper(this.camPos.y, this.camVel.y, safeEye.y, eyeHL, sDt);
    const sz = springDamper(this.camPos.z, this.camVel.z, safeEye.z, eyeHL, sDt);
    this.camPos.set(sx.value, sy.value, sz.value);
    this.camVel.set(sx.velocity, sy.velocity, sz.velocity);
    // Re-check final spring position immediately so fast turns never transiently enter a wall!
    const finalEye = this._keepBodyInView(body, colOrigin, this.resolveCameraCollision(colOrigin, this.camPos, 0.24, minDist), 0.24, minDist);
    this._lastCamCollided = hitDesired || this._lastCamCollided;
    if (origin) {
      // over the shoulder the lens can pass close beside a wall: keep it clear of the sides too
      _camDirTmp.subVectors(aimTgt, finalEye).normalize();
      if (this._clearCameraSides(finalEye, _camDirTmp)) this._lastCamCollided = true;
    }
    this.camPos.copy(finalEye);

    const lx = springDamper(this.camLook.x, this.camLookVel.x, aimTgt.x, lookHL, sDt);
    const ly = springDamper(this.camLook.y, this.camLookVel.y, aimTgt.y, lookHL, sDt);
    const lz = springDamper(this.camLook.z, this.camLookVel.z, aimTgt.z, lookHL, sDt);
    this.camLook.set(lx.value, ly.value, lz.value);
    this.camLookVel.set(lx.velocity, ly.velocity, lz.velocity);

    this._camFov = damp(this._camFov, fovTarget, 6.5, sDt);
    const cam = this.viewer.camera;
    if (Math.abs(cam.fov - this._camFov) > 0.02) {
      cam.fov = this._camFov;
      cam.updateProjectionMatrix();
    }
    cam.position.set(this.camPos.x, this.camPos.y + vibeY, this.camPos.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.camLook.x, this.camLook.y + vibeY * 0.5, this.camLook.z);
  }

  _snapChaseCam(pos, yaw, dist, height) {
    if (this.avatarMode && !this.ridingActiva && !this.boating && !this.ridingTram && !this.seated && !this.avatarFirstPerson) {
      this._snapOtsCam(pos, yaw);
      return;
    }
    const a = yaw + this.camYawOff;
    const rawEye = new THREE.Vector3(
      pos.x + Math.sin(a) * dist * Math.cos(this.camPitch),
      pos.y + height + Math.sin(this.camPitch) * dist,
      pos.z + Math.cos(a) * dist * Math.cos(this.camPitch),
    );
    const tgt = new THREE.Vector3(pos.x, pos.y + 1.15, pos.z);
    const eye = this.resolveCameraCollision(tgt, rawEye, 0.28);
    this.camPos.copy(eye);
    this.camVel.set(0, 0, 0);
    this.camLook.copy(tgt);
    this.camLookVel.set(0, 0, 0);
    this.viewer.camera.position.copy(eye);
    this.viewer.camera.lookAt(tgt);
  }

  // Third person over the shoulder (see OTS): a pivot at neck height on the body's centre line, a shoulder point to
  // its right (pulled in when a wall is closer), the camera back from the shoulder along the view direction
  // (pitched by camPitch), looking parallel to the walk so the body sits left of centre.
  _otsRig(root, yaw, out = this._ots) {
    const a = yaw + this.camYawOff;
    const fx = -Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
    out.pivot.set(root.x, root.y + OTS.pivotY, root.z);
    let side = OTS.shoulder;
    const hit = this._castWorld(out.pivot, rx, 0, rz, side + OTS.pad);
    if (hit < side + OTS.pad) side = Math.max(0, hit - OTS.pad);
    // ease the offset back out rather than snapping when the wall ends
    out.side = side < out.side ? side : out.side + Math.min(side - out.side, 0.02);
    out.shoulder.set(out.pivot.x + rx * out.side, out.pivot.y, out.pivot.z + rz * out.side);
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    out.dir.set(fx * cp, -sp, fz * cp);
    out.eye.copy(out.shoulder).addScaledVector(out.dir, -OTS.back);
    out.tgt.copy(out.shoulder).addScaledVector(out.dir, OTS.lookAhead);
    // under a tree the lens stays clear below the crown (a level shot) instead of grazing the blossom
    const ceil = this.treeCam ? this.treeCam.ceilingAt(out.eye.x, out.eye.z) - OTS.canopyClear : Infinity;
    if (out.eye.y > ceil) out.eye.y = Math.max(ceil, out.pivot.y + 0.05);
    return out;
  }

  _snapOtsCam(root, yaw) {
    this._ots.side = OTS.shoulder;
    const rig = this._otsRig(root, yaw);
    const eye = this._keepBodyInView(rig.pivot, rig.shoulder, this.resolveCameraCollision(rig.shoulder, rig.eye, 0.28, OTS.minDist), 0.28, OTS.minDist);
    this._clearCameraSides(eye, rig.dir);
    this.camPos.copy(eye);
    this.camVel.set(0, 0, 0);
    this.camLook.copy(rig.tgt);
    this.camLookVel.set(0, 0, 0);
    this._camFov = OTS.fov0;
    const cam = this.viewer.camera;
    cam.fov = OTS.fov0;
    cam.updateProjectionMatrix?.();
    cam.position.copy(eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(rig.tgt);
  }

  // Third-person cameras for avatar walking and the seat transitions: over the shoulder, or the foot-plant side view.
  _stepAvatarCamera(root, yaw, spd, dt, { running = false, vibeY = 0 } = {}) {
    if (this.avatarCam === 'foot') {
      const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const tgt = _camTgtTmp.set(root.x + fx * 0.15, root.y + 0.3, root.z + fz * 0.15);
      const eye = _camEyeTmp.set(root.x + rx * FOOT_CAM.side + fx * 0.15, root.y + FOOT_CAM.height, root.z + rz * FOOT_CAM.side + fz * 0.15);
      this._stepSpringCam(eye, tgt, dt, { eyeHL: 0.16, lookHL: 0.1, fovTarget: FOOT_CAM.fov, origin: tgt, minDist: 0.6 });
      this._camClipCheckOrigin = tgt;
      return;
    }
    const rig = this._otsRig(root, yaw);
    const fov = OTS.fov0 + (OTS.fov1 - OTS.fov0) * clamp((spd - 1.0) / 3.35, 0, 1);
    this._stepSpringCam(rig.eye, rig.tgt, dt, { eyeHL: running ? 0.09 : 0.1, lookHL: 0.075, fovTarget: fov, vibeY, origin: rig.shoulder, minDist: OTS.minDist, body: rig.pivot });
    this._camClipCheckOrigin = rig.pivot;
  }

  // Realism telemetry: a camera frame clips if the lens is within 6 cm of a surface (the near plane is 5 cm out) or
  // the body's head is hidden from it.
  _sampleCameraClip() {
    const cam = this.viewer.camera;
    let clip = false;
    cam.getWorldDirection(_camDirTmp);
    const rx = -_camDirTmp.z, rz = _camDirTmp.x, rl = Math.hypot(rx, rz) || 1;
    for (const [dx, dy, dz] of [[rx / rl, 0, rz / rl], [-rx / rl, 0, -rz / rl], [0, 1, 0], [0, -1, 0], [_camDirTmp.x, _camDirTmp.y, _camDirTmp.z]]) {
      if (this._castWorld(cam.position, dx, dy, dz, 0.06) < 0.06) { clip = true; break; }
    }
    const occluded = !clip && this._camClipCheckOrigin ? this._cameraOccluded(this._camClipCheckOrigin, cam.position) : false;
    return { clip, occluded };
  }

  // Interactive click/tap water ripples via raycast onto any unoccluded liquid lake, river, canal or pond!
  triggerWaterRippleAtScreen(ndcX, ndcY, radius = 1.35, strength = 0.92) {
    const cam = this.viewer?.camera;
    const meshes = this.water?.waterMeshes;
    if (!cam || !Array.isArray(meshes) || !meshes.length) return false;
    if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY)) return false;
    this._waterClickNdc.set(clamp(ndcX, -1, 1), clamp(ndcY, -1, 1));
    this._waterClickRay.setFromCamera(this._waterClickNdc, cam);
    const hits = this._waterClickRay.intersectObjects(meshes, false);
    if (!hits.length) return false;
    const waterHit = hits[0];
    // Occlusion check against solid hero, terrain, villa, bridge & palace BVHs so clicks on buildings/bridges
    // NEVER pass through solid walls to stamp phantom ripples behind them!
    const walker = this.viewer?.walker;
    const occluders = [];
    if (walker?.bvh) occluders.push(walker.bvh);
    if (Array.isArray(walker?.optionalBVHs)) {
      for (const b of walker.optionalBVHs) {
        if (this._invisibleBarrierBVHs?.has(b)) continue;
        occluders.push(b);
      }
    }
    if (this.walkBVH && !occluders.includes(this.walkBVH)) occluders.push(this.walkBVH);
    for (let i = 0; i < occluders.length; i++) {
      const bvh = occluders[i];
      if (!bvh?.raycastFirst) continue;
      const solidHit = bvh.raycastFirst(this._waterClickRay.ray, THREE.DoubleSide);
      if (solidHit && solidHit.distance > 0.05 && solidHit.distance < waterHit.distance - 0.15) {
        return false;
      }
    }
    const pt = waterHit.point;
    const planX = pt.x, planY = -pt.z;
    if (this.sampler?.isFrozenIceAt?.(planX, planY, 0.0)) return false;
    // Also check live mid-transition uFreeze so thawing/freezing glacier crust rejects liquid clicks!
    const wBody = this.sampler?.waterBodyAt?.(planX, planY, 0.0);
    if (wBody && (this.water?.getLakeFreezeValue?.(wBody.id) ?? 0) >= 0.35) return false;
    return Boolean(this.water.addRipple?.(planX, planY, radius, strength, { priority: true }));
  }

  _syncHandLantern(gradeName = this.viewer.gradeName || 'day', dt = 0.016, time = 0) {
    if (!this._handLantern) return;
    // Strictly ZERO handheld lanterns during Diwali Mode!
    const darkWalk = !this.diwali?.isEnabled?.() && this.avatarMode && !this.ridingActiva && !this.boating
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
      // Physical 2-axis damped pendulum swing driven by Nathan's acceleration & lakeside wind gusts!
      const avPos = this.avatar.group.position;
      const yaw = this.avatar.group.rotation.y || 0;
      const wg = sampleWindGust(avPos.x, avPos.z, time, { rain: this.rainLevel, windStrength: this.sharedUniforms?.uWindStrength?.value ?? 1.0 });
      const cy = Math.cos(-yaw), sy = Math.sin(-yaw);
      const axLoc = this._avatarAccel.x * cy - this._avatarAccel.z * sy;
      const azLoc = this._avatarAccel.x * sy + this._avatarAccel.z * cy;
      const wxLoc = (wg.dirX * cy - wg.dirZ * sy) * wg.gust;
      const wzLoc = (wg.dirX * sy + wg.dirZ * cy) * wg.gust;
      stepPendulum(this._lanternPendulum, {
        accelX: axLoc, accelZ: azLoc, windX: wxLoc, windZ: wzLoc, lengthM: 0.26, damping: 3.6, maxAngle: 0.44,
      }, dt);
      this._handLantern.rotation.set(this._lanternPendulum.ax, 0, this._lanternPendulum.az);
      this._handLantern.getWorldPosition(this._handLanternLight.pos);
    } else {
      this._handLanternLight.intensity = 0;
    }
  }

  // ---- Per-Frame Update Hooks ----
  // Dream Lake City: the city-wide merged parts learn where they stand and are left out of passes that cannot see them.
  // A shader prewarm must meet everything, so this starts after the boot's and pauses during any later one.
  _stepCellCull() {
    const c = (this.cellCull ||= new CellCull()), pr = this.prewarmReady;
    if (this._cellWait !== pr) {
      this._cellWait = pr; c.on = false;
      Promise.resolve(pr).then(() => {
        if (this._cellWait !== pr || this._disposed) return;
        c.on = true;
        c.adopt([this.terrain, this.paths, this.bridges, this.villas, this.districts, this.market, this.heritage, this.lakesideV3, this.tram, this.forest, this.water, this.staticMerge, this.dream].map((m) => m?.group),
          (o) => /^vlc-(water-rills|water-pockets-canals|palace-channels)$/.test(o.name));
      });
    }
    c.stepShare();
  }

  updateWorld(dt, time) {
    this._frameCount++;
    this.passScheduler?.beginFrame(this._frameCount);
    this.compressedTextures?.update();
    this.forest.updateLod?.(this.viewer.camera?.position);
    if (Math.abs(this.rainLevel - this.rainTarget) > 0.002) {
      this.rainLevel = damp(this.rainLevel, this.rainTarget, 2.8, Math.max(0.016, dt));
      // Lightweight rain fade (zero shadow/pool/reflection thrash per frame!)
      this._updateRainOnly(this.rainLevel);
      if (Math.abs(this.rainLevel - this.rainTarget) <= 0.002) {
        this.rainLevel = this.rainTarget;
        this.water.invalidateReflection?.();
      }
    }
    if (this.groundWet !== this.rainLevel) this._stepGroundWet(dt);
    const snowTgt = this._computeSnowTarget();
    if (Math.abs(this.snowLevel - snowTgt) > 0.002) {
      this.snowLevel = damp(this.snowLevel, snowTgt, 2.8, Math.max(0.016, dt));
      if (Math.abs(this.snowLevel - snowTgt) <= 0.002) this.snowLevel = snowTgt;
    } else {
      this.snowLevel = snowTgt;
    }
    if (Math.abs(this.citySnowLevel - this.citySnowTarget) > 0.002) {
      this.citySnowLevel = damp(this.citySnowLevel, this.citySnowTarget, 2.6, Math.max(0.016, dt));
      if (Math.abs(this.citySnowLevel - this.citySnowTarget) <= 0.002) this.citySnowLevel = this.citySnowTarget;
    } else {
      this.citySnowLevel = this.citySnowTarget;
    }
    this.sampler?.setCitySnow?.(this.citySnowLevel > 0.35);
    this._syncSharedUniforms(time);
    const serenoFreeze = this.water.getLakeFreezeValue?.('lago-sereno') || 0;
    if (!this.ridingActiva) this.activa.stepParked(dt);
    if (this.spec.dream?.enabled) this._stepCellCull();
    if (!this.boating) this.boats.updateIdle(time, serenoFreeze, dt);
    this.heritage.update(time, serenoFreeze);
    const grade = this.viewer.gradeName || 'day';
    this.diwali?.update?.(time, { serenoFreeze, gradeName: grade });
    this.winterChristmas?.update?.(time, grade);
    this.lakesideV3.update(time, this.water);
    this.tram.update(time);
    this.market.update(time, { gradeName: grade, rain: this.rainLevel, clockHour: this.timeOfDay });
    this.chai?.update(dt, time);
    this._syncHandLantern(grade, dt, time);
    const playerPos = this.ridingActiva ? this.activa.position : (this.avatarMode && !this.boating ? this.viewer.walker?.position : null);
    const dStateLive = this.getDiwaliState();
    this.life.update(dt, time, {
      clockHour: this.timeOfDay,
      gradeName: grade,
      rain: this.rainLevel,
      serenoFreeze,
      cinematicPure: this.photorealCinemaMode,
      residentsVisible: this.residentsVisible,
      festivalCrowd: this._isDiwaliCrowdActive(),
      diwaliMode: Boolean(dStateLive.enabled),
      activa: this.activa,
      avatar: this.avatar,
      avatarVisible: Boolean(!this.photorealCinemaMode && this.avatar?.group?.visible && this.avatarMode && !this.ridingActiva && !this.boating),
      playerPos,
    });
    this.diwaliAvatars?.update?.(dt, time, {
      diwaliEnabled: Boolean(dStateLive.enabled),
      diwaliScope: dStateLive.scope || 'grand',
      crowdDensity: dStateLive.crowdDensity || 'festive',
      cinematicPure: this.photorealCinemaMode,
      residentsVisible: this.residentsVisible,
      playerPos,
      anarsEnabled: Boolean(dStateLive.anars),
    });
    if (this.realism.enabled) this.realism.samplePeacock(this.life.peacockDrink);
    this.dream?.update(dt, time);
    this.meadowGrass?.update(this.viewer.camera);
    this.atmosphere.update(time, this.viewer.camera, this.rainLevel, this.timeOfDay, this.snowLevel);
    const streamFocus = (this.viewer.mode === 'walk' && this.viewer.walker && !this.ridingActiva && !this.boating)
      ? this.viewer.walker.position
      : (playerPos || this.viewer.camera?.position);
    const indoorLightDirty = this._syncShowcaseWalkIn(streamFocus);
    this._updateLightPool(Boolean((this.ridingActiva && this.activa.headLight.intensity > 0) || indoorLightDirty), dt);
    this._updateAdaptiveShadow(false);
    const waterFocus = this.boating ? this.boats.getActiveMesh?.()?.position : null;
    this.water.update(time, this.viewer.camera, this.rainLevel, this._frameCount, dt, waterFocus, this.boating ? HULLS[this.boats.craft].waveSpeed : undefined);
    if (this.floatLeaves) {
      const u = this.sharedUniforms, w = this._leafWind ||= {}, b = this.boats.getActiveState?.(), h = HULLS[this.boats.craft], o = this._leafHull ||= {};
      w.windDirX = u?.uWindDir?.value?.x ?? 0.84; w.windDirZ = u?.uWindDir?.value?.y ?? 0.54; w.windStrength = u?.uWindStrength?.value ?? 1; w.rain = this.rainLevel;
      if (this.boating && b) { o.x = b.x; o.y = b.y; o.yaw = b.yaw; o.speed = b.speed; o.halfLength = h.halfLength; o.halfBeam = h.halfBeam; }
      this.floatLeaves.update(dt, time, this.viewer.camera.position, { wind: w, calm: this.water.getSurfaceState?.('lago-sereno')?.calm, rain: this.rainLevel, freeze: this._leafFreeze ||= (id) => this.water.getLakeFreezeValue?.(id) || 0, hull: this.boating ? o : null, rockAt: this.boats.rockAt });
    }
    this.flowerHill?.update(dt, this.viewer.camera.position, this.viewer.vegetation?.uniforms?.ffWinterFrost?.value || 0);
    this.terrain?.updateFreeze?.(this.water);
    if (this.terrain?.rangeBake?.ready === false) this.terrain.rangeBake.bake(this.viewer.renderer); // first frame, a new height map, or a restored context
    const surfId = this.activa.currentSurface?.id || 'stone';
    const dStateAudio = this.getDiwaliState();
    this.audio.update(this.rainLevel, this.ridingActiva && !this.activa.silentDrive, Math.abs(this.activa.speed) * 3.6, {
      camera: this.viewer.camera,
      surfaceId: surfId,
      throttle: this.ridingActiva ? clamp(Math.abs(this.activa.speed) / 9, 0, 1) : 0,
      clockHour: this.timeOfDay,
      diwaliActive: Boolean(dStateAudio.enabled),
      diwaliFireworks: Boolean(dStateAudio.enabled && dStateAudio.fireworks),
      wind: this.sharedUniforms?.uWindStrength?.value ?? 1,
    });
    {
      const b = this.boats, st = b?.getActiveState?.(), q = this._boatSound ||= {};
      q.active = Boolean(this.boating && st); q.craft = b?.craft; q.speed = st?.speed || 0; q.throttle = st?.throttle || 0;
      q.stroke = b?.stroke; q.blades = q.active ? b.events.blades : 0; q.frozen = serenoFreeze > 0.25;
      (this.boatAudio ||= new BoatAudio(this.audio)).update(q);
    }
  }

  // Stream nearby walk-in showcase villas (lazy BVH + HTTP furnished interior) and position pooled warm indoor fill lights.
  _syncShowcaseWalkIn(focusPos) {
    if (!focusPos || !this.villas?.updateShowcaseStreaming) return false;
    const prevId = this._insideShowcase?.placement?.id || null;
    const prevFloor = this._insideShowcase?.floorIdx ?? -1;
    const inside = this.villas.updateShowcaseStreaming(focusPos, this.viewer.walker);
    this._insideShowcase = inside || null;
    const curId = inside?.placement?.id || null;
    const curFloor = inside?.floorIdx ?? -1;

    // >>> dream-lamps: Dream Lake City lights a showcase home from its own lamp anchors (dream-city/interior-lamps.js);
    // null = not a lamp-anchored Dream home, the fill lights below work as before
    if (this.dream?.interiorLamps && this._showcaseIndoorLights?.length === 2) {
      const lampDirty = this.dream.interiorLamps.sync(inside, focusPos, this._showcaseIndoorLights);
      if (lampDirty !== null) return lampDirty || prevId !== curId || prevFloor !== curFloor;
    }
    // <<< dream-lamps
    if (this._showcaseIndoorLights?.length === 2) {
      if (inside && inside.floorIdx < 2) {
        const grade = this.viewer.gradeName || 'day';
        const dark = grade === 'dusk' || grade === 'night' || grade === 'sunset' || grade === 'aurora';
        const floorY = inside.placement.zGround + (inside.floorIdx === 0 ? 0.6 : 3.9);
        const ceilY = Math.max(focusPos.y + 0.9, floorY + 2.55);
        this._showcaseIndoorLights[0].pos.set(focusPos.x, ceilY, focusPos.z);
        this._showcaseIndoorLights[0].intensity = dark ? 28.0 : 22.0;
        const cam = this.viewer.camera;
        if (cam) {
          this._tmpFwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
          this._showcaseIndoorLights[1].pos.set(
            focusPos.x + this._tmpFwd.x * 3.4,
            ceilY - 0.15,
            focusPos.z + this._tmpFwd.z * 3.4,
          );
          this._showcaseIndoorLights[1].intensity = dark ? 20.0 : 15.0;
        }
        const movedFar = this._lastIndoorLightPos.distanceToSquared(focusPos) > 6.25;
        if (prevId !== curId || prevFloor !== curFloor || movedFar) {
          this._lastIndoorLightPos.copy(focusPos);
          return true;
        }
      } else if (this._showcaseIndoorLights[0].intensity > 0 || prevId !== null) {
        this._showcaseIndoorLights[0].intensity = 0;
        this._showcaseIndoorLights[1].intensity = 0;
        this._lastIndoorLightPos.set(1e9, 1e9, 1e9);
        return true;
      }
    }
    return false;
  }

  // When clicking "Walk in" while viewing or standing near any showcase villa, spawn right inside that villa
  // (instead of teleporting 150 m back to the Hero Bungalow) with its walkable BVH immediately mounted!
  getNearbyShowcaseWalkSpawn(camPos, targetPos) {
    const placements = this.villas?.showcasePlacements;
    if (!placements?.length) return null;
    const ref = targetPos || camPos;
    if (!ref) return null;

    // 1. If camera is already inside a showcase house (e.g. from a terrace or walk-in preset), walk right there!
    if (camPos) {
      const insideCam = this.villas.findInsideShowcase?.(camPos.x, -camPos.z, camPos.y);
      if (insideCam) {
        this.villas.updateShowcaseStreaming(camPos, this.viewer.walker);
        const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.viewer.camera.quaternion);
        const yaw = Math.atan2(-dir.x, -dir.z);
        return {
          pos: new THREE.Vector3(camPos.x, Math.max(insideCam.placement.zGround + 0.1, camPos.y - 1.55), camPos.z),
          yaw,
          title: insideCam.placement.title,
        };
      }
    }

    // 2. Otherwise check if the user is orbiting within 32 m of a showcase villa (closer than Hero Bungalow)
    const refX = ref.x, refY = -ref.z;
    const heroDist = Math.hypot(refX - 9.9, refY - 9.9);
    let best = null;
    let bestDist = 32.0;
    for (const pl of placements) {
      const d = Math.hypot(refX - pl.cx, refY - pl.cy);
      if (d < bestDist) { bestDist = d; best = pl; }
    }
    if (!best || heroDist < bestDist) return null;

    const anchorPos = s2t(best.cx, best.cy, best.zGround + 1.0);
    this.villas.updateShowcaseStreaming(anchorPos, this.viewer.walker);
    const f0 = (best.walkFloors || []).find((f) => f.floor === 0) || best.walkFloors?.[0];
    const [lu, lv, lw] = f0?.pos || [best.entryU || 0, 0, 0.62];
    const wx = best.cx + lu * best.cosY - lv * best.sinY;
    const wy = best.cy + lu * best.sinY + lv * best.cosY;
    const wz = best.zGround + lw;
    return {
      pos: s2t(wx, wy, wz),
      yaw: best.yaw || 0,
      title: best.title,
    };
  }

  // Deterministic capture helper used by Playwright screenshot & virtual tour scripts.
  syncForCapture(time = 0) {
    this._syncShowcaseWalkIn(this.viewer.camera?.position);
    this.rainLevel = this.rainTarget; this.groundWet = this.rainLevel;
    this.water.snapFreezeTargets?.();
    this.terrain?.updateFreeze?.(this.water);
    this.snowLevel = this._computeSnowTarget();
    this.citySnowLevel = this.citySnowTarget;
    this.sampler?.setCitySnow?.(this.citySnowLevel > 0.35);
    this._syncSharedUniforms(time);
    const grade = this.viewer.gradeName || 'day';
    this.updateLighting(grade);
    const serenoFreeze = this.water.getLakeFreezeValue?.('lago-sereno') || 0;
    this.heritage.update(time, serenoFreeze);
    this.diwali?.update?.(time, { serenoFreeze, gradeName: grade });
    this.winterChristmas?.update?.(time, grade);
    this.lakesideV3.update(time, this.water);
    this.tram.update(time);
    this.market.update(time, { gradeName: grade, rain: this.rainLevel, clockHour: this.timeOfDay });
    this._syncHandLantern(grade, 0.016, time);
    this.meadowGrass?.update(this.viewer.camera);
    if (!this.boating) this.boats.updateIdle(time, serenoFreeze, 0);
    if (this.ridingActiva) this.activa.poseRider(this.avatar, 0.016);
    else this.activa._syncTransform();
    const dStateCap = this.getDiwaliState();
    this.life.update(0.016, time, {
      clockHour: this.timeOfDay,
      gradeName: grade,
      rain: this.rainLevel,
      serenoFreeze,
      cinematicPure: this.photorealCinemaMode,
      residentsVisible: this.residentsVisible,
      festivalCrowd: this._isDiwaliCrowdActive(),
      diwaliMode: Boolean(dStateCap.enabled),
      activa: this.activa,
      avatar: this.avatar,
      avatarVisible: Boolean(!this.photorealCinemaMode && this.avatar?.group?.visible && this.avatarMode && !this.ridingActiva && !this.boating),
      playerPos: this.ridingActiva ? this.activa.position : null,
    });
    this.diwaliAvatars?.update?.(0.016, time, {
      diwaliEnabled: Boolean(dStateCap.enabled),
      diwaliScope: dStateCap.scope || 'grand',
      crowdDensity: dStateCap.crowdDensity || 'festive',
      cinematicPure: this.photorealCinemaMode,
      residentsVisible: this.residentsVisible,
      playerPos: this.ridingActiva ? this.activa.position : null,
      anarsEnabled: Boolean(dStateCap.anars),
    });
    this.atmosphere.update(time, this.viewer.camera, this.rainLevel, this.timeOfDay, this.snowLevel);
    this._updateLightPool(true);
    this._updateAdaptiveShadow(true);
    this.water.invalidateReflection?.();
    this.water.update(time, this.viewer.camera, this.rainLevel, ++this._frameCount, 0.016);
    this.viewer.vegetation?.update(time, this.viewer.camera);
    this.viewer.updateLights?.();
    this.viewer.dirty = true;
  }

  // Returns true when taking over walk-mode camera & locomotion from Viewer.tick().
  updateWalkFrame(dt) {
    const handled = this._updateWalkFrame(dt);
    if (handled && (this.avatarMode || this.ridingActiva || this.boating || this.seated)) this._applyAvatarLook(clamp(dt, 0, 0.1));
    return handled;
  }

  _updateWalkFrame(dt) {
    const v = this.viewer;
    const input = v.readInput ? v.readInput() : { forward: 0, strafe: 0, run: false };
    if (!this.avatarMode && !this.ridingActiva && !this.boating && !this.ridingTram && !this.seated) {
      if (v.mode === 'walk' && v.walker) return this._updateFirstPersonWalk(dt, input);
      return false;
    }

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
      const st0 = this.boats.getActiveState();
      const bBody = this.sampler?.waterBodyAt?.(st0.x, st0.y, 0.2);
      const boatFreeze = this.water.getLakeFreezeValue?.(bBody?.id || 'lago-sereno') || 0;
      const res = this.boats.stepDrive(dt, input, v.time, boatFreeze, {
        onRipple: this._onBoatWave ||= (px, py, rad, height, extra) => this.water.addWave?.(px, py, rad, height, extra),
      });
      const st = this.boats.getActiveState();
      const seatW = this.boats.getSeatWorld();
      const boatSteer = clamp((input.strafe || 0) - (input.turn || 0), -1, 1);
      this._poseInBoat(dt, seatW, boatSteer, res);
      const isHelm = this.boatViewMode === 'helm';
      this.avatar.setVisible(!isHelm);
      this.avatar.setFirstPerson(isHelm);
      const cv = this._computeBoatCamVectors(res.speedKmh, boatSteer);
      if (isHelm) {
        this._camFov = damp(this._camFov, cv.fov, 6.5, dt);
        if (Math.abs(v.camera.fov - this._camFov) > 0.02) {
          v.camera.fov = this._camFov;
          v.camera.updateProjectionMatrix();
        }
        this.camPos.copy(cv.eye);
        this.camLook.copy(cv.tgt);
        v.camera.position.copy(cv.eye);
        v.camera.up.copy(cv.up);
        v.camera.lookAt(cv.tgt);
      } else {
        this._stepSpringCam(cv.eye, cv.tgt, dt, {
          eyeHL: this.boatViewMode === 'angle' ? 0.13 : 0.16,
          lookHL: 0.11,
          fovTarget: cv.fov,
        });
      }
      const dockPier = this.boats.nearestPier?.(st.x, st.y, 13.5);
      const viewTag = isHelm ? 'Captain' : this.boatViewMode === 'angle' ? '3rd Angle' : '3rd Person';
      this._updateHudCard(`${Math.round(res.speedKmh)}`, 'km/h', `${this.boats.craft === 'riva' ? 'Mahogany Riva' : 'Wooden Rowboat'} · ${viewTag} [C] · V Avatar · G Activa`);
      this._setPrompt(dockPier ? { text: `Dock at ${dockPier.label} [E]`, action: () => this.dockBoatAtPier(dockPier) } : null);
      return true;
    }

    if (this.ridingActiva) {
      const res = this.activa.step(dt, input);
      this.activa.poseRider(this.avatar, dt);
      const surf = res.surface || this.activa.currentSurface;
      const spdAbs = Math.abs(this.activa.speed);
      // Emit surface-matched snow spray (frozen glacier ice), tire spray (rain), gravel dust, or kicked sakura petals!
      if (spdAbs > 1.8 && this.life?.emitParticle) {
        this._sprayAccum += dt * Math.min(28, spdAbs * (surf?.id === 'ice' ? 3.0 : this.rainLevel > 0.22 ? 3.2 : surf?.id === 'gravel' ? 2.4 : 0.7));
        if (this._sprayAccum >= 1.0) {
          this._sprayAccum -= 1.0;
          const rw = this.activa.getRearTireWorld();
          const backVel = new THREE.Vector3(Math.sin(this.activa.yaw) * spdAbs * 0.25, 0.55 + spdAbs * 0.06, Math.cos(this.activa.yaw) * spdAbs * 0.25);
          const nearSakura = (-this.activa.position.z > -28 && -this.activa.position.z < -16 && this.activa.position.x > 20 && this.activa.position.x < 50);
          if (surf?.id === 'ice') this.life.emitParticle(rw, backVel, 'snow');
          else if (this.rainLevel > 0.22) this.life.emitParticle(rw, backVel, 'spray');
          else if (surf?.id === 'gravel') this.life.emitParticle(rw, backVel, 'dust');
          else if (nearSakura || surf?.id === 'cobble') this.life.emitParticle(rw, backVel, 'petal');
        }
      }
      const vibeAmp = (surf?.vibeAmp ?? 0.0022) * clamp(spdAbs / 8.0, 0, 1.3);
      const vibeFreq = surf?.vibeFreq ?? 18;
      const vibeY = Math.sin((v.time || 0) * vibeFreq) * vibeAmp;
      const spdFov = 56 + clamp((res.speedKmh - 4) / 38, 0, 1) * 8.0; // smooth 56° -> 64° speed FOV!

      if (this.fpActiva) {
        this.avatar.setVisible(false);
        const eye = this.activa.getFirstPersonEye();
        const fwd = new THREE.Vector3(-Math.sin(this.activa.yaw + this.activa.steer * 0.22), -0.14 + this.activa.pitch, -Math.cos(this.activa.yaw + this.activa.steer * 0.22));
        this._camFov = damp(this._camFov, 66 + clamp(res.speedKmh / 42, 0, 1) * 6.0, 6.5, dt);
        v.camera.fov = this._camFov; v.camera.updateProjectionMatrix();
        v.camera.position.set(eye.x, eye.y + vibeY * 1.2, eye.z);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(eye.x + fwd.x * 12, eye.y + fwd.y * 12, eye.z + fwd.z * 12);
      } else {
        this.avatar.setVisible(true);
        // Subtle dynamic turn look-ahead shifts target gently into the curve!
        const steerAhead = this.activa.steer * clamp(spdAbs / 5.5, 0, 1.0);
        const a = this.activa.yaw + this.camYawOff - steerAhead * 0.28;
        const dreamCam = this.activa.dreamCam; // Dream Lake City bicycle / garden cart framing (undefined on the scooter)
        const dist = (dreamCam ? dreamCam.dist : 3.45) + Math.min(0.85, res.speedKmh * 0.02);
        const aimEye = new THREE.Vector3(
          this.activa.position.x + Math.sin(a) * dist * Math.cos(this.camPitch),
          this.activa.position.y + (dreamCam ? dreamCam.height : 1.48) + Math.sin(this.camPitch) * dist,
          this.activa.position.z + Math.cos(a) * dist * Math.cos(this.camPitch),
        );
        const latShift = -Math.sin(steerAhead) * 0.95;
        const fwdShift = clamp(spdAbs * 0.14, 0, 1.3);
        const aimTgt = new THREE.Vector3(
          this.activa.position.x - Math.sin(this.activa.yaw) * fwdShift + Math.cos(this.activa.yaw) * latShift,
          this.activa.position.y + (dreamCam ? dreamCam.look : 1.05),
          this.activa.position.z - Math.cos(this.activa.yaw) * fwdShift - Math.sin(this.activa.yaw) * latShift,
        );
        this._stepSpringCam(aimEye, aimTgt, dt, { eyeHL: 0.11, lookHL: 0.07, fovTarget: spdFov, vibeY });
      }
      const gripTag = this.rainLevel > 0.25 ? ' · Wet' : '';
      const nearPier = spdAbs < 2.2 ? this.boats.nearestPier?.(this.activa.position.x, -this.activa.position.z, 9.5) : null;
      this._updateHudCard(`${Math.round(res.speedKmh)}`, 'km/h', res.hint || `${surf?.label || 'Paving'}${gripTag} · E park · C view`);
      if (res.hint) {
        this._setPrompt({ text: res.hint, action: () => this.dismountActiva() });
      } else if (nearPier) {
        this._setPrompt({ text: `Park Activa & Board Boat at ${nearPier.label} [E]`, action: () => this.boardBoatAtPier(nearPier) });
      } else {
        this._setPrompt(null);
      }
      return true;
    }

    // ---- Avatar Stroll / Sit Anywhere Mode (supports ANY bench & 1st/3rd-person Raj Niwas lake-gazing!) ----
    const w = v.walker;
    if (this._seatSeq && (this._seatSeq.phase === 'lower' || this._seatSeq.phase === 'rise')) return this._updateSeatTransition(dt, w);
    if (this.seated) {
      this._avatarAccel.set(0, 0, 0);
      this._prevAvatarVel.set(0, 0, 0);
      this._prevAvatarY = null;
      this._prevStepY = null;
      this._stepOffset = 0;
      this._stepOffsetV = 0;
      const s = this.seated.seat;
      const sp = s.position || s.pos;
      const seatH = s.outdoor ? (s.seatH ?? 0.44) : this.seats.measureSeatTop(s);
      this.seated.swingPhase = (this.seated.swingPhase || 0) + dt * 1.9;
      this.seated.enterBlend = Math.min(1, (this.seated.enterBlend ?? 1) + dt * 3.4);
      const swAng = s.style === 'swing' ? Math.sin(this.seated.swingPhase) * 0.16 : 0;
      const breath = Math.sin((v.time || 0) * 1.55);
      this.avatar.group.position.set(sp.x, sp.y, sp.z);
      this.avatar.group.rotation.set(0, s.yaw, 0);
      this.avatar.setVisible(!this.seatedFirstPerson);
      this.avatar.setFirstPerson(this.seatedFirstPerson);
      this.avatar.updateSeatedRelax(dt, {
        style: s.style,
        blend: this.seated.enterBlend,
        lookYaw: clamp(this.camYawOff * 0.35, -0.45, 0.45),
        lookPitch: clamp(-this.camPitch * 0.35, -0.30, 0.30),
        swingAngle: swAng,
        seatTop: seatH,
      });
      const seq = this.seated.seq;
      if (seq) {
        if (seq.arm) applyTrunkLean(this.avatar, -SEAT_RECLINE);
        this.footPlanter.update(dt, { walker: w, root: this.avatar.group.position, yaw: s.yaw, hold: true });
        settleHands(this.avatar);
        if (seq.arm) {
          this.seated.armW = stepArmWeight(this.seated.armW ?? 1, 1, clamp(dt, 0, 0.05));
          reachArmrest(this.avatar, seq.arm.side, seq.arm.contact, this.seated.armW, -0.22);
        }
      }
      this.chai?.postFeet(this.avatar, dt);
      const cv = this._computeSeatedCam(s, seatH, breath);
      if (cv.firstPerson) {
        this._camFov = damp(this._camFov, cv.fov, 6.5, dt);
        if (Math.abs(v.camera.fov - this._camFov) > 0.02) {
          v.camera.fov = this._camFov;
          v.camera.updateProjectionMatrix();
        }
        this.camPos.copy(cv.eye);
        this.camLook.copy(cv.tgt);
        v.camera.position.copy(cv.eye);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(cv.tgt);
      } else {
        this._stepSpringCam(cv.eye, cv.tgt, dt, { eyeHL: 0.15, lookHL: 0.11, fovTarget: cv.fov });
      }
      if (this.realism.enabled && seq) {
        this.realism.sampleAvatar(this.avatar, { rootPos: this.avatar.group.position, speed: 0, dt });
        if (seq.arm && this.seated.armW > 0.99) this.realism.sampleSeat(armrestContact(this.avatar, seq.arm, s.yaw));
      }
      this._updateHudCard('SEAT', this.seatedFirstPerson ? '1st Person' : '3rd Person', `${s.label} · Drag look · C view · E stand`);
      if (this.chai?.puttingDown) this._setPrompt(null);
      else if (this.chai?.holdingSeated) this._setPrompt({ text: 'Put the kulhad down & stand up [E]', action: () => this.chai.putDownThenStand() });
      else this._setPrompt({ text: 'Stand up [E]', action: () => this.standUpFromSeat() });
      return true;
    }

    // Grounded human avatar walking with world-space foot-locking IK, slope sneakers, anti-fall safety & inertia!
    const surfPre = this.sampler?.surfaceAt ? this.sampler.surfaceAt(w.position.x, -w.position.z, w.position.y) : { id: 'stone', label: 'Stone' };
    // walking to a bench and turning round to sit steer the walker as the player would
    const walkInput = this._seatSeq ? this._seatApproachInput(dt, w, input) : this.chai?.steering ? this.chai.input(dt, w, input) : input;
    this._stepGroundedWalk(w, dt, walkInput, surfPre, true);
    const rescuedFromFall = this._enforceSafeWalkFooting(w);
    // Keep indoor exposure adaptation, room probes & Villa Aurelia door [F] prompt active while strolling!
    v.openings?.updateTarget?.();
    v.adapt?.(dt);
    v.updateProbe?.();

    const vel = w.velocity || { x: 0, y: 0, z: 0 };
    const safeWalkDt = clamp(dt, 0.004, 0.05);
    this._avatarAccel.set(
      clamp((vel.x - this._prevAvatarVel.x) / safeWalkDt, -12, 12),
      0,
      clamp((vel.z - this._prevAvatarVel.z) / safeWalkDt, -12, 12),
    );
    this._prevAvatarVel.set(vel.x, vel.y || 0, vel.z);
    const spd = Math.hypot(vel.x, vel.z);
    const running = Boolean(input.run && spd > 2.4);
    // Face the walking direction while moving, the look direction at rest. The avatar's own critically damped spring
    // turns the body; a second spring here, restarted every frame from the yaw the avatar had just overwritten, fought
    // it: in a steady turn the body lagged ~20 deg behind its path and the turn rate driving lean and bank grew ~3x.
    let yawTarget = spd > 0.15 ? Math.atan2(-vel.x, -vel.z) : w.yaw;
    // Turning in place is led by the feet: the body turns at most ~150 deg/s so the stepping planner keeps up
    // (the avatar's own yaw spring would swing it round in a quarter of a second over planted feet).
    if (spd > 0.15 || this._idleYaw === null) {
      this._idleYaw = this.avatar.visualYaw ?? yawTarget;
    }
    if (spd <= 0.15) {
      const dYaw = Math.atan2(Math.sin(yawTarget - this._idleYaw), Math.cos(yawTarget - this._idleYaw));
      this._idleYaw += clamp(dYaw, -2.6 * safeWalkDt, 2.6 * safeWalkDt);
      yawTarget = this._idleYaw;
    }
    if (spd > 0.15) this.camYawOff = damp(this.camYawOff, 0, 6, dt);
    this._avatarYawVel = this.avatar.yawSpring?.velocity ?? 0;
    // Project linear acceleration along Nathan's forward facing direction for realistic start/stop weight transfer!
    const avFwdX = -Math.sin(this.avatar.group.rotation.y);
    const avFwdZ = -Math.cos(this.avatar.group.rotation.y);
    const forwardAccel = this._avatarAccel.x * avFwdX + this._avatarAccel.z * avFwdZ;
    // Whole-body lean along the walked grade (bridges, stairs, Raj Niwas, hills) and into turns, handed to the avatar
    // as bodyLean: it is applied before the foot IK (writing the group rotation here was undone by updateLocomotion).
    // Climb speed comes from the walked height change (the walker keeps velocity.y at 0 while grounded, so the
    // avatar's climbing posture never fired), smoothed over stair steps; the grade follows it, so steps don't twitch.
    const grounded = w.onGround !== false;
    const dyWalk = this._prevAvatarY === null ? 0 : w.position.y - this._prevAvatarY;
    this._prevAvatarY = w.position.y;
    const climbVyRaw = grounded && Math.abs(dyWalk) < 0.6 ? clamp(dyWalk / Math.max(dt, 0.004), -12, 12) : 0;
    this._avatarClimbVy = damp(this._avatarClimbVy, climbVyRaw, grounded ? 3 : 10, safeWalkDt);
    const walkGrade = grounded && spd > 0.5 ? clamp(Math.atan2(this._avatarClimbVy, spd), -0.35, 0.35) : 0;
    this._walkSlopeLean = damp(this._walkSlopeLean, clamp(walkGrade * 0.24, -0.07, 0.09), 10, safeWalkDt);
    // Positive roll leans left and a positive yaw velocity turns left: lean in by a quarter of the centripetal tilt.
    const turnLean = clamp(Math.atan(spd * this._avatarYawVel / 9.81) * 0.25, -0.08, 0.08);
    this._avatarLean.pitch = damp(this._avatarLean.pitch, -this._walkSlopeLean, 10, safeWalkDt);
    this._avatarLean.roll = damp(this._avatarLean.roll, turnLean, 10, safeWalkDt);
    // The head looks where the camera looks: vertical drag moves camPitch (walker.pitch stays put in avatar mode).
    const headPitchTarget = this.avatarFirstPerson
      ? clamp(-this.camPitch + 0.14, -0.78, 0.78)
      : clamp((OTS.pitch0 - this.camPitch) * 0.9, -0.45, 0.3);
    this._avatarHeadPitch = damp(this._avatarHeadPitch, headPitchTarget, 6, safeWalkDt);
    this._avatarLocoVel.x = vel.x;
    this._avatarLocoVel.y = this._avatarClimbVy;
    this._avatarLocoVel.z = vel.z;
    const surf = this.sampler?.surfaceAt ? this.sampler.surfaceAt(w.position.x, -w.position.z, w.position.y) : { id: 'stone', label: 'Stone' };
    this._updateHudCard(
      `${Math.round(spd * 3.6)}`,
      running ? 'km/h · Run' : 'km/h',
      `${(this.dream && this._insideShowcase?.floorLabel) || surf.label} · WASD walk · C camera · P switch · ${this.dream && !this.sampler?.isInHeroPlot?.(w.position.x, -w.position.z, 1.5) ? '' : 'F door · '}E sit · Esc`, // Dream: only the hero home has operable doors
    );
    this.avatar.setVisible(!this.avatarFirstPerson);
    this.avatar.setFirstPerson(this.avatarFirstPerson);
    // Step smoothing: the walker snaps up a kerb or down a stair in one frame; the body follows over a few frames
    // (the planted feet keep their ground and the legs take up the difference), while slopes, falls and jumps pass
    // straight through. A snap is a height change in one grounded frame steeper than a walkable slope explains.
    if (this._prevStepY !== null && grounded) {
      const dyStep = w.position.y - this._prevStepY;
      const slopeDy = spd * safeWalkDt * 0.45 + 0.012;
      const moved = Math.hypot(w.position.x - this._prevStepX, w.position.z - this._prevStepZ);
      if (Math.abs(dyStep) > slopeDy && Math.abs(dyStep) < 0.45 && moved < 1.0) {
        this._stepOffset = clamp(this._stepOffset - dyStep, -0.45, 0.45);
      }
    }
    this._prevStepY = w.position.y;
    this._prevStepX = w.position.x;
    this._prevStepZ = w.position.z;
    if (this._stepOffset !== 0 || this._stepOffsetV !== 0) {
      const om = STEP_SMOOTH_OMEGA;
      const j = this._stepOffsetV + om * this._stepOffset;
      const ek = Math.exp(-om * safeWalkDt);
      this._stepOffset = (this._stepOffset + j * safeWalkDt) * ek;
      this._stepOffsetV = (this._stepOffsetV - om * j * safeWalkDt) * ek;
      if (Math.abs(this._stepOffset) < 2e-4 && Math.abs(this._stepOffsetV) < 2e-3) { this._stepOffset = 0; this._stepOffsetV = 0; }
    }
    const root = this._avatarRoot.set(w.position.x, w.position.y + this._stepOffset, w.position.z);
    this.avatar.group.position.copy(root);
    this.avatar.updateLocomotion(dt, {
      position: root, yaw: yawTarget, pitch: this._avatarHeadPitch,
      velocity: this._avatarLocoVel, onGround: w.onGround, crouching: Boolean(w.crouching), running,
      turnRate: this._avatarYawVel,
      forwardAccel,
      landDip: w.landDip || 0,
      rain: this.rainLevel,
      walker: null,                     // the foot planter below owns the legs
      bodyLean: this._avatarLean,
      naturalGait: true,
    });
    this._looks.get(this.avatar)?.hangArms();
    if (this._poseFade) this._applyPoseFade(dt);
    this.chai?.preFeet(this.avatar);
    this.footPlanter.update(dt, { walker: w, root: w.position, yaw: this.avatar.visualYaw, yawRate: this.avatar.yawSpring?.velocity ?? 0, velocity: this._avatarLocoVel });
    this.chai?.postFeet(this.avatar, dt);
    // Footstep foley, splashes and dust on the frame each foot touches down (heel strikes while walking, the softer
    // shuffle of a standing step), on the surface under that foot.
    if (w.onGround !== false) {
      for (const ev of this.footPlanter.events) {
        const fSurf = this.sampler?.surfaceAt ? this.sampler.surfaceAt(ev.x, -ev.z, w.position.y) : surf;
        const shuffle = ev.kind === 'step';
        this.audio.triggerFootstep(fSurf.id, { wet: this.groundWet, running: running && !shuffle, gain: shuffle ? 0.55 : 1 });
        this.realism.footstep(fSurf.id);
        if (!shuffle && this.life?.emitParticle && (fSurf.id === 'ice' || this.rainLevel > 0.30 || fSurf.id === 'gravel')) {
          const pKind = fSurf.id === 'ice' ? 'snow' : this.rainLevel > 0.30 ? 'spray' : 'dust';
          _footFx.set(ev.x, w.position.y, ev.z);
          this.life.emitParticle(_footFx, new THREE.Vector3(-vel.x * 0.15, 0.35, -vel.z * 0.15), pKind);
        }
      }
    }
    if (this.avatarFirstPerson) {
      const gp = Number.isFinite(this.avatar.walkPhase) ? this.avatar.walkPhase : 0;
      const bobM = clamp(spd / (running ? 4.8 : 2.3), 0, 1) * (w.onGround ? 1 : 0);
      const asymY = (-0.015 * Math.cos(gp * 2.0) + 0.005 * Math.sin(gp * 2.0)) * (running ? 1.5 : 1.0) * bobM;
      const breathY = Math.sin((v.time || 0) * 1.55) * 0.004 * (1 - bobM * 0.6);
      const sideS = Math.cos(gp) * (running ? 0.020 : 0.013) * bobM;
      const eye = new THREE.Vector3(
        w.position.x + Math.cos(w.yaw) * sideS,
        w.eyeY + asymY + breathY - (w.landDip || 0),
        w.position.z - Math.sin(w.yaw) * sideS,
      );
      const lookPitch = clamp(-this.camPitch + 0.14, -0.78, 0.78);
      const cp = Math.cos(lookPitch);
      const tgt = new THREE.Vector3(
        eye.x - Math.sin(w.yaw) * cp * 14,
        eye.y + Math.sin(lookPitch) * 14,
        eye.z - Math.cos(w.yaw) * cp * 14,
      );
      this._camFov = damp(this._camFov, running ? 65 : 61, 6.5, dt);
      if (Math.abs(v.camera.fov - this._camFov) > 0.02) {
        v.camera.fov = this._camFov;
        v.camera.updateProjectionMatrix();
      }
      v.camera.position.copy(eye);
      v.camera.up.set(0, 1, 0);
      v.camera.lookAt(tgt);
    } else {
      // over the shoulder (or the foot-plant side view), following the body's step-smoothed height
      const gp = Number.isFinite(this.avatar.walkPhase) ? this.avatar.walkPhase : (v.time || 0) * 7.0;
      const walkVibe = spd > 0.45 ? (-Math.cos(gp * 2.0) * (running ? 0.009 : 0.0035)) : 0;
      this._stepAvatarCamera(this._avatarRoot, w.yaw, spd, dt, { running, vibeY: walkVibe });
    }
    if (this.realism.enabled) {
      const cc = this.avatarFirstPerson ? null : this._sampleCameraClip();
      this.realism.sampleAvatar(this.avatar, {
        rootPos: this._avatarRoot, speed: spd, dt, onGround: grounded, fell: rescuedFromFall,
        camPullback: !this.avatarFirstPerson && this._lastCamCollided,
        camOccluded: Boolean(cc?.occluded),
        camClip: Boolean(cc?.clip),
        fov: v.camera.fov,
      });
    }

    if (this._seatSeq?.phase === 'ready') {
      this._beginSeatLower(w);
      return true;
    }
    // Context-sensitive [E] prompt: Mount Activa, Board Boat at Pier, Villa Aurelia Lantern Switch, or Sit on ANY Bench/Seat!
    if (this.chai?.busy) this._setPrompt(null);
    else if (!this._seatSeq) this._updateWalkContextPrompt(w);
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
    this.btnActiva = mkBtn(this.dream ? 'Scooter' : 'Activa', 'G', () => this.toggleActiva());   // >>> dream-vehname <<<
    this.btnBoat = mkBtn('Boat', 'B', () => this.toggleBoat());
    this.btnTram = mkBtn('Tram', 'T', () => this.toggleTram());
    this.btnRain = mkBtn('Rain', 'R', () => this.setRain(this.rainTarget < 0.5));
    this.btnGlacier = mkBtn('Glacier', 'I', () => this._toggleGlacierPopover());
    this.btnGlacier.setAttribute('aria-haspopup', 'dialog');
    this.btnGlacier.setAttribute('aria-expanded', 'false');
    this.btnGlacier.setAttribute('aria-controls', 'vlc-glacier-popover');
    this.btnDiwali = mkBtn('Diwali', 'K', () => this._toggleDiwaliPopover());
    this.btnDiwali.setAttribute('aria-haspopup', 'dialog');
    this.btnDiwali.setAttribute('aria-expanded', 'false');
    this.btnDiwali.setAttribute('aria-controls', 'vlc-diwali-popover');
    this.btnAtmosphere = mkBtn('Atmosphere', '', () => this._toggleAtmoPopover());
    this.btnAtmosphere.setAttribute('aria-haspopup', 'dialog');
    this.btnAtmosphere.setAttribute('aria-expanded', 'false');
    this.btnAtmosphere.setAttribute('aria-controls', 'vlc-atmo-popover');
    this.btnSunset = mkBtn('Sunset', '', () => {
      if (this.diwali?.isEnabled?.()) this._diwaliUserOverrodeGrade = true;
      const next = this.viewer.gradeName === 'sunset' ? 'golden' : 'sunset';
      this.viewer.setGrade(next);
      this.updateLighting(next);
      this._syncUI();
    });
    this.btnAurora = mkBtn('Aurora', 'N', () => this.toggleAurora());
    this.btnAudio = mkBtn('Sound', '', () => { this.audio.setEnabled(!this.audio.enabled); this._syncUI(); });

    // Diagnostic Lookdev view picker (Clay, Albedo, Dielectric [0.03..0.85], Roughness, Normals, Shadow Cascades)
    this.debugSel = document.createElement('select');
    this.debugSel.className = 'vlc-select';
    this.debugSel.style.maxWidth = '126px';
    this.debugSel.setAttribute('aria-label', 'Diagnostic lookdev view');
    for (const [val, lbl] of [
      ['none', 'Lookdev: Lit'],
      ['clay', 'Clay'],
      ['albedo', 'Unlit Albedo'],
      ['albedo_fc', 'Albedo [0.03..0.85]'],
      ['roughness', 'Roughness'],
      ['normals', 'Normals'],
      ['cascades', 'Shadow Cascades'],
    ]) {
      const o = document.createElement('option');
      o.value = val; o.textContent = lbl;
      this.debugSel.appendChild(o);
    }
    this.debugSel.onchange = () => {
      this.viewer.setDebugView?.(this.debugSel.value);
      this.debugSel.blur?.();
      this._focusCanvas();
    };
    this.toolbar.appendChild(this.debugSel);

    (hostBar || this.uiRoot).appendChild(this.toolbar);

    // Compact frosted-glass Per-Lake Winter Glacier Snow & White Ice popover panel
    this.glacierPopover = document.createElement('div');
    this.glacierPopover.id = 'vlc-glacier-popover';
    this.glacierPopover.className = 'vlc-glacier-pop';
    this.glacierPopover.setAttribute('role', 'dialog');
    this.glacierPopover.setAttribute('aria-label', 'Per-lake winter glacier snow and ice controls');
    this.glacierPopover.hidden = true;
    this.glacierPopover.onclick = (e) => e.stopPropagation();
    this.glacierPopover.onpointerdown = (e) => e.stopPropagation();
    const gpHead = document.createElement('div');
    gpHead.className = 'vlc-gp-head';
    gpHead.innerHTML = '<div><div class="vlc-gp-title">❄ Winter Snow &amp; Glacier Ice</div><div class="vlc-gp-sub">Full snowy Christmas city or per-lake white ice</div></div>';
    this.glacierPopover.appendChild(gpHead);

    // Master 1-Click Full-City Snowy Winter & Christmas Wonderland Toggle
    this.btnCitySnowMaster = document.createElement('button');
    this.btnCitySnowMaster.type = 'button';
    this.btnCitySnowMaster.className = 'vlc-gp-item';
    this.btnCitySnowMaster.dataset.citySnowMaster = 'true';
    this.btnCitySnowMaster.style.marginBottom = '6px';
    this.btnCitySnowMaster.style.fontWeight = '700';
    this.btnCitySnowMaster.setAttribute('role', 'switch');
    this.btnCitySnowMaster.setAttribute('aria-checked', 'false');
    const csLbl = document.createElement('span');
    csLbl.textContent = '❄ Snowy Winter City Mode';
    this._citySnowPill = document.createElement('span');
    this._citySnowPill.className = 'vlc-gp-pill';
    this._citySnowPill.textContent = 'OFF';
    this.btnCitySnowMaster.append(csLbl, this._citySnowPill);
    this.btnCitySnowMaster.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.setWinterSnowCityMode(!this.citySnowMode);
    };
    this.glacierPopover.appendChild(this.btnCitySnowMaster);

    this.btnChristmasDecor = document.createElement('button');
    this.btnChristmasDecor.type = 'button';
    this.btnChristmasDecor.className = 'vlc-gp-item';
    this.btnChristmasDecor.dataset.christmasDecor = 'true';
    this.btnChristmasDecor.style.marginBottom = '8px';
    this.btnChristmasDecor.setAttribute('role', 'switch');
    this.btnChristmasDecor.setAttribute('aria-checked', 'true');
    const cdLbl = document.createElement('span');
    cdLbl.textContent = '🎄 Christmas Lights & Trees';
    this._xmasDecorPill = document.createElement('span');
    this._xmasDecorPill.className = 'vlc-gp-pill';
    this._xmasDecorPill.textContent = 'ON';
    this.btnChristmasDecor.append(cdLbl, this._xmasDecorPill);
    this.btnChristmasDecor.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.setChristmasDecor(!this.winterChristmas?.isDecorEnabled?.());
    };
    this.glacierPopover.appendChild(this.btnChristmasDecor);

    const gpList = document.createElement('div');
    gpList.className = 'vlc-gp-list';
    this._glacierRows = new Map();
    const lakeRows = [
      ['lago-sereno', 'Lago Sereno'],
      ['lago-thun', 'Lago Thun'],
      ['lago-brienz-bhojtal', 'Lago Brienz · Bhojtal'],
      ['surya-sarovar', 'Surya Sarovar'],
      ['aare-rivers', 'Fiume Aare'],
      ['ponds', 'Ponds & Canals'],
    ];
    for (const [lid, lbl] of lakeRows) {
      const rowBtn = document.createElement('button');
      rowBtn.type = 'button';
      rowBtn.className = 'vlc-gp-item';
      rowBtn.dataset.lakeId = lid;
      rowBtn.setAttribute('role', 'switch');
      rowBtn.setAttribute('aria-checked', 'false');
      const nameSpan = document.createElement('span');
      nameSpan.textContent = lbl;
      const pillSpan = document.createElement('span');
      pillSpan.className = 'vlc-gp-pill';
      pillSpan.textContent = 'Liquid';
      rowBtn.append(nameSpan, pillSpan);
      rowBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cur = Boolean(this.getLakeFrozenState()[lid]);
        this.setLakeFrozen(lid, !cur);
      };
      gpList.appendChild(rowBtn);
      this._glacierRows.set(lid, { btn: rowBtn, pill: pillSpan });
    }
    this.glacierPopover.appendChild(gpList);

    const gpFoot = document.createElement('div');
    gpFoot.className = 'vlc-gp-foot';
    const mkPopBtn = (txt, action, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vlc-btn';
      b.dataset.action = action;
      b.textContent = txt;
      b.setAttribute('aria-pressed', 'false');
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      };
      gpFoot.appendChild(b);
      return b;
    };
    this.btnFreezeAll = mkPopBtn('Freeze All Lakes', 'freeze-all', () => this.setLakeFrozen('all', true));
    this.btnThawAll = mkPopBtn('Thaw All', 'thaw-all', () => this.setLakeFrozen('all', false));
    this.btnSnowfall = mkPopBtn('❄ Snowfall', 'snowfall', () => this.setWinterSnowfall(!this.winterSnowfall));
    this.glacierPopover.appendChild(gpFoot);
    this.uiRoot.appendChild(this.glacierPopover);

    // Warm obsidian-and-gold Diwali Mode & Royal Palace Exploration popover
    this.diwaliPopover = document.createElement('div');
    this.diwaliPopover.id = 'vlc-diwali-popover';
    this.diwaliPopover.className = 'vlc-diwali-pop';
    this.diwaliPopover.setAttribute('role', 'dialog');
    this.diwaliPopover.setAttribute('aria-label', 'Diwali festival lighting and royal palace exploration');
    this.diwaliPopover.hidden = true;
    this.diwaliPopover.onclick = (e) => e.stopPropagation();
    this.diwaliPopover.onpointerdown = (e) => e.stopPropagation();

    const dpHead = document.createElement('div');
    dpHead.className = 'vlc-dp-head';
    dpHead.innerHTML = '<div><div class="vlc-dp-title">🪔 Diwali Festival &amp; Raj Niwas</div><div class="vlc-dp-sub">Earthen diyas, jhalaar lights, lake lamps &amp; walkable Mahal</div></div>';
    this.diwaliPopover.appendChild(dpHead);

    this.btnDiwaliMaster = document.createElement('button');
    this.btnDiwaliMaster.type = 'button';
    this.btnDiwaliMaster.className = 'vlc-dp-master';
    this.btnDiwaliMaster.dataset.diwaliMaster = 'true';
    this.btnDiwaliMaster.setAttribute('role', 'switch');
    this.btnDiwaliMaster.setAttribute('aria-checked', 'false');
    const dpMasterLbl = document.createElement('span');
    dpMasterLbl.textContent = '🪔 Diwali Mode';
    this._diwaliMasterPill = document.createElement('span');
    this._diwaliMasterPill.className = 'vlc-dp-pill';
    this._diwaliMasterPill.textContent = 'OFF';
    this.btnDiwaliMaster.append(dpMasterLbl, this._diwaliMasterPill);
    this.btnDiwaliMaster.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.setDiwaliMode(!this.diwali?.isEnabled?.());
    };
    this.diwaliPopover.appendChild(this.btnDiwaliMaster);

    // City-Wide Grand Diwali vs Serene Palace-Only Diwali scope switcher
    const dpScopeRow = document.createElement('div');
    dpScopeRow.style.display = 'flex';
    dpScopeRow.style.gap = '6px';
    dpScopeRow.style.marginBottom = '8px';
    const mkScopeBtn = (scId, txt) => {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'vlc-btn';
      sb.style.flex = '1 1 0';
      sb.style.justifyContent = 'center';
      sb.dataset.diwaliScope = scId;
      sb.textContent = txt;
      sb.setAttribute('aria-pressed', String(scId === 'grand'));
      sb.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.setDiwaliScope(scId);
      };
      dpScopeRow.appendChild(sb);
      return sb;
    };
    this.btnDiwaliGrand = mkScopeBtn('grand', 'City-Wide Grand');
    this.btnDiwaliPalace = mkScopeBtn('palace', 'Palace Only');
    this.diwaliPopover.appendChild(dpScopeRow);

    // Modular Population Flexibility (Sculpted Indian Festive Avatars: Solo 0 / Intimate 6 / Festive 12 / Grand 16)
    const mkSegRow = (labelTxt, optKey, items) => {
      const lbl = document.createElement('div');
      lbl.className = 'vlc-dp-sec';
      lbl.style.marginTop = '4px';
      lbl.textContent = labelTxt;
      this.diwaliPopover.appendChild(lbl);
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.gap = '4px';
      row.style.marginBottom = '8px';
      const map = new Map();
      for (const [valId, txt] of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'vlc-btn';
        b.style.flex = '1 1 0';
        b.style.justifyContent = 'center';
        b.style.padding = '4px 5px';
        b.style.fontSize = '11px';
        b.dataset[optKey] = valId;
        b.textContent = txt;
        b.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.setDiwaliOption(optKey, valId);
        };
        row.appendChild(b);
        map.set(valId, b);
      }
      this.diwaliPopover.appendChild(row);
      return map;
    };
    this._diwaliCrowdBtns = mkSegRow('Festive People (Indian Attire)', 'crowdDensity', [
      ['solo', 'Solo'],
      ['intimate', '6'],
      ['festive', '12'],
      ['grand', '16'],
    ]);
    this._diwaliCrackerBtns = mkSegRow('Crackers & Pyrotechnics Power', 'crackerIntensity', [
      ['calm', 'Calm'],
      ['vibrant', 'Vibrant'],
      ['grand', 'Grand'],
    ]);

    const dpList = document.createElement('div');
    dpList.className = 'vlc-dp-list';
    this._diwaliOptRows = new Map();
    for (const [optKey, optLbl] of [
      ['diyas', 'Diyas & Jhalaar Lights'],
      ['lakeDiyas', 'Floating Lake Diyas'],
      ['decor', 'Rangoli, Torans, Urlis & Kandils'],
      ['anars', 'Plaza Anar Fountains'],
      ['chakris', 'Spinning Ground Chakris'],
      ['fireworks', 'Aerial Sky Fireworks'],
      ['lanterns', 'Rising Sky Lanterns'],
      ['autoTwilight', 'Auto Diwali Twilight'],
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vlc-dp-item';
      btn.dataset.diwaliOpt = optKey;
      btn.setAttribute('role', 'switch');
      btn.setAttribute('aria-checked', 'true');
      const spN = document.createElement('span');
      spN.textContent = optLbl;
      const spP = document.createElement('span');
      spP.className = 'vlc-dp-pill';
      spP.textContent = 'ON';
      btn.append(spN, spP);
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cur = Boolean(this.getDiwaliState()[optKey]);
        this.setDiwaliOption(optKey, !cur);
      };
      dpList.appendChild(btn);
      this._diwaliOptRows.set(optKey, { btn, pill: spP });
    }
    this.diwaliPopover.appendChild(dpList);

    const dpSec = document.createElement('div');
    dpSec.className = 'vlc-dp-sec';
    dpSec.textContent = 'Explore & Walk Inside';
    this.diwaliPopover.appendChild(dpSec);

    const spotGrid = document.createElement('div');
    spotGrid.className = 'vlc-spot-grid';
    this._spotBtns = new Map();
    for (const [spotId, spotLbl, spotSub] of [
      ['bungalow-to-palace', 'Walk: Bungalow → Raj Niwas', 'Diya path'],
      ['raj-niwas-courtyard', 'Enter Raj Niwas Mahal', 'Courtyard'],
      ['raj-niwas-charbagh', 'Raj Niwas · Charbagh Garden', 'Gardens'],
      ['raj-niwas-verandah', 'Raj Niwas · 360° Lake Verandah', 'Verandah'],
      ['raj-niwas-boat-ghat', 'Raj Niwas · Royal Boat Ghat', 'Boat Pier'],
      ['raj-niwas-lake-sit', 'Sit in Raj Niwas · Lake View', 'Jharokha'],
      ['raj-niwas-darbar', 'Darbar Hall & Sheesh Mahal', 'Interior'],
      ['raj-niwas-rooftop', 'Raj Niwas Rooftop Chhatris', 'Terrace'],
      ['surya-mahal', 'Surya Mahal · Leela Court', 'Court'],
    ]) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'vlc-spot-btn';
      sb.dataset.palaceSpot = spotId;
      const sL = document.createElement('span');
      sL.textContent = spotLbl;
      const sR = document.createElement('span');
      sR.className = 'vlc-dp-pill';
      sR.textContent = spotSub;
      sb.append(sL, sR);
      sb.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.goToPalaceSpot(spotId);
      };
      spotGrid.appendChild(sb);
      this._spotBtns.set(spotId, sb);
    }
    this.diwaliPopover.appendChild(spotGrid);
    this.uiRoot.appendChild(this.diwaliPopover);

    // Compact Atmosphere & Lighting Mood popover (7 lighting moods, 24h slider, Rain, Sound)
    this.atmoPopover = document.createElement('div');
    this.atmoPopover.id = 'vlc-atmo-popover';
    this.atmoPopover.className = 'vlc-atmo-pop';
    this.atmoPopover.setAttribute('role', 'dialog');
    this.atmoPopover.setAttribute('aria-label', 'Atmosphere, lighting moods, rain and sound controls');
    this.atmoPopover.hidden = true;
    this.atmoPopover.onclick = (e) => e.stopPropagation();
    this.atmoPopover.onpointerdown = (e) => e.stopPropagation();

    const apHead = document.createElement('div');
    apHead.className = 'vlc-gp-head';
    apHead.innerHTML = '<div><div class="vlc-gp-title">☀ Atmosphere &amp; Moods</div><div class="vlc-gp-sub">Lighting mood, 24h sun, rain &amp; audio</div></div>';
    this.atmoPopover.appendChild(apHead);

    const moodGrid = document.createElement('div');
    moodGrid.className = 'vlc-mood-grid';
    this._atmoMoodBtns = new Map();
    for (const [mId, mLbl] of [
      ['day', 'Daylight'],
      ['golden', 'Golden Hour'],
      ['sunset', 'Sunset'],
      ['dusk', 'Dusk'],
      ['night', 'Night'],
      ['aurora', 'Aurora'],
      ['overcast', 'Overcast'],
    ]) {
      const mb = document.createElement('button');
      mb.type = 'button';
      mb.className = 'vlc-mood-btn';
      mb.dataset.grade = mId;
      mb.textContent = mLbl;
      mb.setAttribute('aria-pressed', 'false');
      mb.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.diwali?.isEnabled?.()) this._diwaliUserOverrodeGrade = true;
        this.viewer.setGrade?.(mId);
        this.updateLighting(mId);
        this._syncUI();
        this.viewer.dirty = true;
      };
      moodGrid.appendChild(mb);
      this._atmoMoodBtns.set(mId, mb);
    }
    this.atmoPopover.appendChild(moodGrid);

    const apSliderRow = document.createElement('div');
    apSliderRow.className = 'vlc-atmo-row';
    const apLbl = document.createElement('span');
    apLbl.textContent = '24h Time';
    this.atmoSunSlider = document.createElement('input');
    this.atmoSunSlider.type = 'range';
    this.atmoSunSlider.className = 'vlc-sun';
    this.atmoSunSlider.style.width = '148px';
    this.atmoSunSlider.min = '5.5';
    this.atmoSunSlider.max = '22.0';
    this.atmoSunSlider.step = '0.2';
    this.atmoSunSlider.value = String(clamp(this.timeOfDay || 16.0, 5.5, 22.0));
    this.atmoSunSlider.setAttribute('aria-label', '24-hour sun time slider');
    this.atmoSunSlider.oninput = () => this.setTimeOfDay(this.atmoSunSlider.value);
    apSliderRow.append(apLbl, this.atmoSunSlider);
    this.atmoPopover.appendChild(apSliderRow);

    const apFoot = document.createElement('div');
    apFoot.className = 'vlc-gp-foot';
    const mkAtmoBtn = (txt, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vlc-btn';
      b.textContent = txt;
      b.setAttribute('aria-pressed', 'false');
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      };
      apFoot.appendChild(b);
      return b;
    };
    this.atmoRainBtn = mkAtmoBtn('Rain [R]', () => this.setRain(this.rainTarget < 0.5));
    this.atmoAudioBtn = mkAtmoBtn('Sound', () => { this.audio.setEnabled(!this.audio.enabled); this._syncUI(); });
    this.atmoResidentsBtn = mkAtmoBtn('Residents', () => this.setResidentsVisible(!this.residentsVisible));
    this.atmoPopover.appendChild(apFoot);

    // Dedicated Red / Grey footpath toggle strictly for Via del Tramonto (blue-and-white Santorini alley!)
    const apAlleyRow = document.createElement('div');
    apAlleyRow.className = 'vlc-atmo-row';
    const apAlleyLbl = document.createElement('span');
    apAlleyLbl.textContent = 'Blue-White Alley';
    const apAlleyGrp = document.createElement('div');
    apAlleyGrp.style.display = 'flex';
    apAlleyGrp.style.gap = '6px';
    const mkAlleyBtn = (mode, txt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vlc-btn';
      b.dataset.santoriniMode = mode;
      b.textContent = txt;
      b.setAttribute('aria-pressed', String(this.santoriniPaverMode === mode));
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.setSantoriniPaverMode(mode);
      };
      apAlleyGrp.appendChild(b);
      return b;
    };
    this.atmoAlleyGreyBtn = mkAlleyBtn('grey', 'Grey Path');
    this.atmoAlleyRedBtn = mkAlleyBtn('red', 'Red Path');
    apAlleyRow.append(apAlleyLbl, apAlleyGrp);
    this.atmoPopover.appendChild(apAlleyRow);
    this.uiRoot.appendChild(this.atmoPopover);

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

  // >>> dream-vehname: in the Dream city the ridden rig is a bicycle, a garden cart or a plain scooter: name it so
  _vName(s) {
    if (!this.dream || typeof s !== 'string' || !s.includes('Activa')) return s;
    const sh = this.activa?.P?.short?.replace(/^the /, '');
    const n = sh ? sh.charAt(0).toUpperCase() + sh.slice(1) : 'Scooter';
    return s.replace(/G Activa/g, 'G Scooter').replace(/Honda Activa/g, n).replace(/Activa/g, n);
  }
  // <<< dream-vehname

  _setPrompt(cfg) {
    if (!this.promptEl) return;
    if (cfg && this.dream) cfg = { ...cfg, text: this._vName(cfg.text) };   // >>> dream-vehname <<<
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
    this.cardEl.querySelector('[data-sub]').textContent = this.dream ? this._vName(sub) : sub;   // >>> dream-vehname <<<
  }

  _syncUI() {
    this.btnAvatar?.setAttribute('aria-pressed', String(this.avatarMode && !this.ridingActiva && !this.boating));
    this.btnActiva?.setAttribute('aria-pressed', String(this.ridingActiva));
    this.btnBoat?.setAttribute('aria-pressed', String(this.boating));
    this.btnTram?.setAttribute('aria-pressed', String(this.ridingTram));
    this.btnRain?.setAttribute('aria-pressed', String(this.rainTarget > 0.5));
    const frozenState = this.getLakeFrozenState();
    const anyFrozen = Object.values(frozenState).some(Boolean) || Boolean(this.citySnowMode);
    if (this.btnGlacier) {
      this.btnGlacier.setAttribute('aria-pressed', String(anyFrozen));
      this.btnGlacier.setAttribute('aria-expanded', String(this.glacierOpen));
      this.btnGlacier.classList.toggle('vlc-glacier-on', anyFrozen);
    }
    if (this.btnCitySnowMaster) {
      this.btnCitySnowMaster.setAttribute('aria-checked', String(Boolean(this.citySnowMode)));
      if (this._citySnowPill) this._citySnowPill.textContent = this.citySnowMode ? 'ON' : 'OFF';
    }
    if (this.btnChristmasDecor) {
      const decOn = Boolean(this.winterChristmas?.isDecorEnabled?.());
      this.btnChristmasDecor.setAttribute('aria-checked', String(decOn));
      if (this._xmasDecorPill) this._xmasDecorPill.textContent = decOn ? 'ON' : 'OFF';
    }
    if (this._glacierRows) {
      for (const [lid, { btn, pill }] of this._glacierRows.entries()) {
        const isF = Boolean(frozenState[lid]);
        btn.setAttribute('aria-checked', String(isF));
        pill.textContent = isF ? '❄ Snow & Ice' : 'Liquid';
      }
    }
    if (this.btnSnowfall) {
      this.btnSnowfall.setAttribute('aria-pressed', String(Boolean(this.winterSnowfall && this.rainTarget < 0.5)));
    }
    const dState = this.getDiwaliState();
    if (this.btnDiwali) {
      this.btnDiwali.setAttribute('aria-pressed', String(Boolean(dState.enabled)));
      this.btnDiwali.setAttribute('aria-expanded', String(this.diwaliOpen));
      this.btnDiwali.classList.toggle('vlc-diwali-on', Boolean(dState.enabled));
    }
    if (this.btnDiwaliMaster) {
      this.btnDiwaliMaster.setAttribute('aria-checked', String(Boolean(dState.enabled)));
      if (this._diwaliMasterPill) this._diwaliMasterPill.textContent = dState.enabled ? 'ON' : 'OFF';
    }
    if (this.btnDiwaliGrand) this.btnDiwaliGrand.setAttribute('aria-pressed', String(dState.scope !== 'palace'));
    if (this.btnDiwaliPalace) this.btnDiwaliPalace.setAttribute('aria-pressed', String(dState.scope === 'palace'));
    if (this._diwaliCrowdBtns) {
      const curD = dState.crowdDensity || 'festive';
      for (const [k, b] of this._diwaliCrowdBtns.entries()) b.setAttribute('aria-pressed', String(curD === k));
    }
    if (this._diwaliCrackerBtns) {
      const curC = dState.crackerIntensity || 'grand';
      for (const [k, b] of this._diwaliCrackerBtns.entries()) b.setAttribute('aria-pressed', String(curC === k));
    }
    if (this._diwaliOptRows) {
      for (const [k, { btn, pill }] of this._diwaliOptRows.entries()) {
        const on = Boolean(dState[k]);
        btn.setAttribute('aria-checked', String(on));
        pill.textContent = on ? 'ON' : 'OFF';
      }
    }
    if (this.btnAtmosphere) {
      this.btnAtmosphere.setAttribute('aria-expanded', String(this.atmoOpen));
      this.btnAtmosphere.setAttribute('aria-pressed', String(this.atmoOpen));
    }
    if (this._atmoMoodBtns) {
      const curGrade = this.viewer.gradeName || 'day';
      for (const [mId, mb] of this._atmoMoodBtns.entries()) {
        mb.setAttribute('aria-pressed', String(curGrade === mId));
      }
    }
    if (this.atmoSunSlider) {
      this.atmoSunSlider.value = String(clamp(this.timeOfDay || 16.0, 5.5, 22.0));
    }
    this.atmoRainBtn?.setAttribute('aria-pressed', String(this.rainTarget > 0.5));
    this.atmoAudioBtn?.setAttribute('aria-pressed', String(this.audio.enabled));
    this.atmoResidentsBtn?.setAttribute('aria-pressed', String(this.residentsVisible));
    this.atmoAlleyGreyBtn?.setAttribute('aria-pressed', String(this.santoriniPaverMode !== 'red'));
    this.atmoAlleyRedBtn?.setAttribute('aria-pressed', String(this.santoriniPaverMode === 'red'));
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
      addMiniTo(actRow, 'Horn [L]', () => { if (!this.dream?.modules.vehicles?.horn?.()) this.audio.beepHorn(); });
      addMiniTo(actRow, 'Park [E]', () => this.dismountActiva());
      addMiniTo(actRow, 'Recall', () => this.activa.recallToVilla());
      addMiniTo(actRow, this.santoriniPaverMode === 'red' ? 'Alley: Red' : 'Alley: Grey',
        () => this.setSantoriniPaverMode(this.santoriniPaverMode === 'red' ? 'grey' : 'red'),
        this.santoriniPaverMode === 'red');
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
      for (const [id, lbl] of this.krishna ? [] : [['riva', 'Mahogany Riva'], ['rowboat', 'Rowboat']]) {   // (one wooden nauka on the Yamuna)
        addMiniTo(actRow, lbl, () => {
          this.boats.setCraft(id);
          this._snapBoatCam();
          this.water.invalidateReflection?.();
          this._syncUI();
        }, this.boats.craft === id);
      }
      const viewLbl = this.boatViewMode === 'helm'
        ? 'View: Captain [C]'
        : this.boatViewMode === 'angle'
          ? 'View: 3rd Angle [C]'
          : 'View: 3rd Person [C]';
      addMiniTo(actRow, viewLbl, () => this.cycleBoatView(), this.boatViewMode !== 'chase');
      addMiniTo(actRow, this.krishna ? 'Walk [V]' : 'Avatar [V]', () => this.toggleAvatar());
      if (!this.krishna) addMiniTo(actRow, this.dream ? 'Scooter [G]' : 'Activa [G]', () => this.toggleActiva());
      if (this.krishna) { const fs = Boolean(this.krishna.modules.ui?.fullscreen); addMiniTo(actRow, fs ? 'Exit Full [F]' : 'Full Screen [F]', () => this.krishna.modules.ui?.toggleFullscreen?.(), fs); }
      addMiniTo(actRow, 'Exit [Esc]', () => this.exitToOrbit());
    } else if (this.ridingTram) {
      this.cardEl.hidden = false;
      actRow.innerHTML = '';
      this._updateHudCard('TRAM', 'Sakura Line', 'Scenic outer-rim loop · T or Esc exit');
      addMiniTo(actRow, 'Exit Tram [Esc]', () => this.exitToOrbit());
    } else if (this.seated) {
      this.cardEl.hidden = false;
      actRow.innerHTML = '';
      this._updateHudCard('SEAT', this.seatedFirstPerson ? '1st Person' : '3rd Person', `${this.seated.seat?.label || 'Bench'} · Drag look · C view · E stand`);
      addMiniTo(actRow, this.seatedFirstPerson ? '3rd Person [C]' : 'Lake Eye View [C]', () => this.toggleSeatedView(), this.seatedFirstPerson);
      addMiniTo(actRow, 'Stand Up [E]', () => this.standUpFromSeat());
      addMiniTo(actRow, 'Exit [Esc]', () => this.exitToOrbit());
    } else if (this.avatarMode) {
      this.cardEl.hidden = false;
      actRow.innerHTML = '';
      this._updateHudCard('0', 'km/h', 'WASD / Arrows walk · Shift run · C camera · P switch · E sit · Esc exit');
      const camLabel = { ots: 'Shoulder', fp: '1st Person', foot: 'Foot Cam' }[this.avatarFirstPerson ? 'fp' : this.avatarCam] || 'Shoulder';
      addMiniTo(actRow, `${camLabel} [C]`, () => this.cycleAvatarCamera(), this.avatarCam !== 'ots' || this.avatarFirstPerson);
      if ((this.avatars?.length || 0) > 1) addMiniTo(actRow, 'Switch [P]', () => this.switchAvatar());
      if (!this.krishna) addMiniTo(actRow, this.santoriniPaverMode === 'red' ? 'Alley: Red' : 'Alley: Grey',
        () => this.setSantoriniPaverMode(this.santoriniPaverMode === 'red' ? 'grey' : 'red'),
        this.santoriniPaverMode === 'red');
      if (!this.krishna) addMiniTo(actRow, this.dream ? 'Scooter [G]' : 'Activa [G]', () => this.toggleActiva());
      addMiniTo(actRow, 'Boat [B]', () => this.toggleBoat());
      if (this.krishna) { const fs = Boolean(this.krishna.modules.ui?.fullscreen); addMiniTo(actRow, fs ? 'Exit Full [F]' : 'Full Screen [F]', () => this.krishna.modules.ui?.toggleFullscreen?.(), fs); }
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
      if (e.key === 'Escape' && (this.glacierOpen || this.diwaliOpen || this.atmoOpen)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (this.glacierOpen) this._setGlacierPopoverOpen(false);
        if (this.diwaliOpen) this._setDiwaliPopoverOpen(false);
        if (this.atmoOpen) this._setAtmoPopoverOpen(false);
        this._focusCanvas();
      }
    }, true);
    this._on(window, 'keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (e.key === 'Escape') {
        if (this.glacierOpen || this.diwaliOpen || this.atmoOpen) {
          e.preventDefault();
          if (this.glacierOpen) this._setGlacierPopoverOpen(false);
          if (this.diwaliOpen) this._setDiwaliPopoverOpen(false);
          if (this.atmoOpen) this._setAtmoPopoverOpen(false);
          this._focusCanvas();
          return;
        }
        if (this.isInteractiveActive()) {
          e.preventDefault();
          this.exitToOrbit();
          return;
        }
      }
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'v') { e.preventDefault(); this.toggleAvatar(); }
      else if (k === 'g') { e.preventDefault(); this.toggleActiva(); }
      else if (k === 'b') { e.preventDefault(); this.toggleBoat(); }
      else if (k === 't') { e.preventDefault(); this.toggleTram(); }
      else if (k === 'r') { e.preventDefault(); this.setRain(this.rainTarget < 0.5); }
      else if (k === 'i') { e.preventDefault(); this.toggleGlacierAll(); }
      else if (k === 'k') { e.preventDefault(); this.setDiwaliMode(!this.diwali?.isEnabled?.()); }
      else if (k === 'n') { e.preventDefault(); this.toggleAurora(); }
      else if (k === 'p' && this.avatarMode) { e.preventDefault(); this.switchAvatar(); this._focusCanvas(); }
      else if (k === 'e') {
        if (this.ridingActiva) {
          e.preventDefault();
          this.viewer.keys?.delete?.('KeyE');
          if (this._promptAction && Math.abs(this.activa.speed) < 2.2) this._promptAction();
          else this.dismountActiva();
        } else if (this._promptAction) {
          e.preventDefault();
          this.viewer.keys?.delete?.('KeyE');
          this._promptAction();
          this._focusCanvas();
        }
      } else if (k === 'c' && this.ridingActiva) {
        e.preventDefault(); this.viewer.keys?.delete?.('KeyC'); this.fpActiva = !this.fpActiva; this._syncUI(); this._focusCanvas();
      } else if (k === 'c' && this.boating) {
        e.preventDefault(); this.viewer.keys?.delete?.('KeyC'); this.cycleBoatView();
      } else if (k === 'c' && this.seated) {
        e.preventDefault(); this.toggleSeatedView();
      } else if (k === 'c' && this.avatarMode && !this.ridingTram) {
        e.preventDefault();
        this.viewer.keys?.delete?.('KeyC');
        this.cycleAvatarCamera();
        this._focusCanvas();
      } else if (k === 'h' && this.ridingActiva) {
        e.preventDefault(); this.activa.toggleHeadlight(); this.updateLighting(); this._syncUI(); this._focusCanvas();
      } else if (k === 'l' && this.ridingActiva) {
        e.preventDefault(); if (!this.dream?.modules.vehicles?.horn?.()) this.audio.beepHorn();
      }
    });
    const c = this.viewer.canvas;
    this._on(c, 'pointerdown', (e) => {
      if (e.button === 0 || e.pointerType === 'touch') {
        this._waterClickStart = { x: e.clientX, y: e.clientY };
      }
      if (this.avatarMode || this.ridingActiva || this.boating || this.seated) {
        this._dragLook = true; this._lastMouse = { x: e.clientX, y: e.clientY };
      }
    });
    this._on(c, 'pointerup', (e) => {
      if (!this._waterClickStart || !c) return;
      const distPx = Math.hypot(e.clientX - this._waterClickStart.x, e.clientY - this._waterClickStart.y);
      this._waterClickStart = null;
      if (distPx < 6) {
        const rect = c.getBoundingClientRect?.();
        if (rect && rect.width > 0 && rect.height > 0) {
          const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          this.triggerWaterRippleAtScreen(ndcX, ndcY);
        }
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
      const minP = (this.boating && this.boatViewMode === 'helm') || (this.seated && this.seatedFirstPerson) || (this.avatarMode && this.avatarFirstPerson) ? -0.58 : -0.05;
      const maxP = (this.boating && this.boatViewMode === 'helm') || (this.seated && this.seatedFirstPerson) || (this.avatarMode && this.avatarFirstPerson) ? 0.65 : 0.72;
      this.camPitch = clamp(this.camPitch + dy * 0.004, minP, maxP);
    });
    const endDrag = () => { this._dragLook = false; };
    this._on(window, 'pointerup', endDrag);
    this._on(window, 'pointercancel', endDrag);
    this._on(window, 'blur', endDrag);
    if (typeof document !== 'undefined') {
      this._on(document, 'pointerdown', (e) => {
        const tgt = e.target;
        if (this.glacierOpen && !(this.glacierPopover?.contains(tgt) || this.btnGlacier?.contains(tgt))) {
          this._setGlacierPopoverOpen(false);
        }
        if (this.diwaliOpen && !(this.diwaliPopover?.contains(tgt) || this.btnDiwali?.contains(tgt))) {
          this._setDiwaliPopoverOpen(false);
        }
        if (this.atmoOpen && !(this.atmoPopover?.contains(tgt) || this.btnAtmosphere?.contains(tgt))) {
          this._setAtmoPopoverOpen(false);
        }
      });
    }
    this._on(window, 'resize', () => {
      if (this.glacierOpen) this._positionGlacierPopover();
      if (this.diwaliOpen) this._positionPopover(this.diwaliPopover, this.btnDiwali, 304, 420);
      if (this.atmoOpen) this._positionPopover(this.atmoPopover, this.btnAtmosphere, 272, 260);
    });
  }

  dispose() {
    this._disposed = true;
    this.cellCull?.dispose();
    this.dream?.dispose();
    this.dream = null;
    // >>> dream-real
    this._dreamShadowFix?.();
    this._dreamShadowFix = null;
    // <<< dream-real
    for (const [t, evt, fn, opts] of this.listeners) t.removeEventListener(evt, fn, opts);
    this.listeners.length = 0;
    this._restorePMREM?.();
    this._restorePMREM = null;
    this.toolbar?.remove();
    this.uiRoot?.remove();
    this.viewer.root?.remove(this.group);
    for (const a of this.avatars || (this.avatar ? [this.avatar] : [])) {
      if (a?.group) this.viewer.root?.remove(a.group);
    }
    if (this.viewer.walker?.optionalBVHs) {
      const list = this.viewer.walker.optionalBVHs;
      const dropBVH = (b) => {
        if (!b) return;
        const idx = list.indexOf(b);
        if (idx >= 0) list.splice(idx, 1);
      };
      dropBVH(this.walkBVH);
      dropBVH(this.treeCam?.walkBvh);
      for (const pair of Object.values(this._waterBodyBVHs || {})) {
        dropBVH(pair.barrierBVH);
        dropBVH(pair.iceFloorBVH);
      }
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
    const vu = this.viewer.vegetation?.uniforms;
    if (vu) {
      vu._externalGustSync = false;
      if (vu.ffRealWind) vu.ffRealWind.value = 0;
      if (vu.ffRain) vu.ffRain.value = 0;
      if (vu.ffWinterFrost) vu.ffWinterFrost.value = 0;
      if (vu.ffActorPos) vu.ffActorPos.value.set(0, -999, 0, 0);
    }
    this.compressedTextures?.dispose?.();
    this.staticMerge?.dispose?.();
    this.heroMerge?.dispose?.();
    this.assetPack?.dispose?.();
    this.csm?.dispose?.();
    this.meadowGrass?.dispose?.();
    this.life?.dispose?.();
    this._walkMerged?.dispose?.();
    this.terrain?.dispose?.();
    this.water?.dispose?.();
    this.paths?.dispose?.();
    this.bridges?.dispose?.();
    this.boats?.dispose?.();
    this.villas?.dispose?.();
    clearShowcaseDecodeCache();
    this.districts?.dispose?.();
    this.chai?.dispose?.();
    this.market?.dispose?.();
    this.heritage?.dispose?.();
    this.diwali?.dispose?.();
    this.diwaliAvatars?.dispose?.();
    this.winterChristmas?.dispose?.();
    this.lakesideV3?.dispose?.();
    this.tram?.dispose?.();
    this.flowerHill?.dispose();
    this.forest?.dispose?.();
    this.treeCam?.dispose?.();
    this.atmosphere?.dispose?.();
    this.activa?.dispose?.();
    for (const r of this._handLanternRes || []) r.dispose?.();
    for (const a of this.avatars || (this.avatar ? [this.avatar] : [])) a?.dispose?.();
    if (this.viewer?.env?.gradeOverrides) this.viewer.env.gradeOverrides = null;
    if (this.viewer?.env?.ownSkyLevel) this.viewer.env.ownSkyLevel = null;
    this.boatAudio?.dispose?.();
    this.floatLeaves?.dispose();
    this.audio?.dispose?.();
  }
}
