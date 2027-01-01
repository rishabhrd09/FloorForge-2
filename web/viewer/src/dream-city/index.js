// Dream Lake City — opt-in extension of the Lake City engine (active only when scene.lakeCityWorld.dream.enabled).
//
// Bungalow Lake City never constructs this class, so its behaviour, draw calls and shaders stay untouched.
//
// MODULE CONTRACT
// ---------------
// Every module is a factory `build<Name>(ctx)` returning a plain object. ctx = { lc, viewer, spec, dream, sampler, shared, city }
//   lc      LakeCityController            spec   scene.lakeCityWorld            dream   spec.dream
//   sampler terrain sampler (landHeight(x, y), isWater(x, y, margin), heightAt)  shared  shared lookdev uniforms
//   city    this DreamCity (public API below)
// Coordinates: plan metres (x east, y north, z up); scene = s2t(x, y, z) = Vector3(x, z, -y).
//
// World modules (built before the forest, the static draw merge and the walk BVH):
//   group              THREE.Group  everything the module draws. Static opaque vertex-colour meshes with identity
//                                   transforms are folded into the shared static draws automatically.
//   walkGeometry       BufferGeometry (position only, scene coords) the avatar can stand on            [optional]
//   obstacleGeometry   BufferGeometry (position only, scene coords) solid walls / colliders            [optional]
//   plants             [{ species, x, y, z?, scale, curated: true }] planted by the shared forest       [optional]
//   grassObstacles     [{ kind: 'obb'|'circle', cx, cy, hx, hy, yaw, r }] no 3D grass blades here       [optional]
//   lightDefs          [{ pos: Vector3(scene), color: 0xrrggbb, distance, decay, intensity, priority }] [optional]
//                      (mutate .intensity in updateLighting; the pooled point lights pick the nearest)
// Live modules (built after avatars, vehicles and ambient life exist): same shape, plus anything they need.
// All modules may implement:
//   update(dt, time, state)        state = DreamCity.state (see _refreshState)
//   updateLighting(grade, rain, state)
//   interactables                  [{ id, pos: [x, y, z], radius, label, enabled?(), onUse(), priority? }] -> [E] prompt
//   setPrewarmVisible(on)          reveal hidden layers while shaders are compiled at boot
//   telemetry()                    small JSON-safe object
//   dispose()
import * as THREE from 'three';
import { quantizeStaticGeometry } from '../lake-city/geometry-quantize.js';
import { guardFinite } from '../lake-city/pbr.js';
import { s2t } from '../lake-city/geo.js';
import { buildDreamGardens } from './gardens.js';
import { buildVrindavan } from './vrindavan.js';
import { buildLivingMahals } from './mahals.js';
import { buildRestaurant } from './restaurant.js';
import { buildTownscape } from './townscape.js';
import { buildStadium } from './stadium.js';
// >>> dream-gokul: the village of Nand Bhavan (gokul.js)
import { buildGokul } from './gokul.js';
// <<< dream-gokul
// >>> dream-krishna-gyan: the waterfall garden and lotus talab, and the living layer of Vrindavan and Gokul
import { buildSanctuary, lawnZones } from './vrindavan-sanctuary.js';
import { buildFlora } from './vrindavan-flora.js';
import { buildVrindavanAvatars } from './vrindavan-avatars.js';
import { createBrajSound } from './vrindavan-sound.js';
import { buildNature } from './vrindavan-nature.js';
import { buildLens } from './vrindavan-lens.js';
// <<< dream-krishna-gyan
import { buildCast } from './cast.js';
import { buildStory } from './story.js';
import { buildVehicles } from './vehicles.js';
import { buildGameplay } from './gameplay.js';
import { buildCinema } from './cinema.js';
// >>> dream-cricket (Himshikhar batting simulator; builds nothing until the player walks out to bat)
import { buildCricket } from './cricket.js';
// <<< dream-cricket
import { buildDreamUI } from './ui.js';
import { createInteriorLamps } from './interior-lamps.js';
import { createRealSurfaces } from './real-surfaces.js';
import { dreamGrassZones } from './veg-grass.js';
import { heroLawnKeep, terrainColorLookup } from './veg-lawn.js';

const DARK_GRADES = new Set(['dusk', 'night', 'aurora']);
const DOWN = new THREE.Vector3(0, -1, 0);
// Projected-size cull: props under SPECK_PX pixels across are skipped; nothing with a bounding radius above
// SPECK_MAX_RADIUS metres is ever considered. 3 px (back at 3.9 px) was A/B-checked on the hero, walk, boat,
// panorama, aerial and winter views: only sub-4-pixel dots differ.
const SPECK_PX = 3;
const SPECK_MAX_RADIUS = 4;
// Layer-mask hides are shared by two culls; an object comes back only when neither still wants it hidden.
const HIDE_SPECK = 1, HIDE_FAR = 2;
// Far cull (see _sectorCull): small moving things are skipped once their height on screen drops under the pixel
// threshold (back at 1.25x); walk-in interiors and the hero home's indoor plants by plain distance.
const FAR_SHOW = 1.25;
// GPU residency (see _residency)
const RESIDENCY_CHECK = 30;       // frames between checks
const RESIDENCY_SETTLE = 12;      // frames after a prewarm until every module has hidden what is out of its range
const RESIDENCY_EVICT = 3;        // consecutive hidden checks before the buffers go (~1.5 s at 60 fps)
// Graphics tiers (setGraphicsTier). Standard is the budgeted default. Ultra, for strong GPUs, only resizes buffers and
// widens distances the engine already has: render resolution (supersampled up to 2x), sun-shadow cascade maps (2x
// per side), the lake's planar reflection and refraction targets (2x per side), projected-size and far culls,
// resident detail / shadow distances and how many interior lamps light a room at once. No material, define or light
// count changes, so switching never compiles a shader program. All of it is undone on 'standard' and on dispose.
const TIER_KEY = 'floorforge.dreamLakeCity.graphicsTier';
const ULTRA = { pixelRatio: 2, maxPixels: 8294400, csm: 2, refl: 2, speckPx: 1.5, cull: 1.6, residents: 1.8, lamps: 6 };

function mergePositionOnly(geos) {
  const list = geos.filter((g) => g?.attributes?.position?.count > 0);
  if (!list.length) return null;
  let total = 0;
  for (const g of list) total += (g.index ? g.index.count : g.attributes.position.count);
  const out = new Float32Array(total * 3);
  let o = 0;
  for (const g of list) {
    const p = g.attributes.position;
    const n = g.index ? g.index.count : p.count;
    for (let i = 0; i < n; i++) {
      const vi = g.index ? g.index.getX(i) : i;
      out[o++] = p.getX(vi); out[o++] = p.getY(vi); out[o++] = p.getZ(vi);
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(out, 3));
  return merged;
}

export class DreamCity {
  constructor(lc, viewer, spec) {
    this.lc = lc;
    this.viewer = viewer;
    this.spec = spec;
    this.dream = spec.dream;
    this.group = new THREE.Group();
    this.group.name = 'dream-city';
    this.liveGroup = new THREE.Group();
    this.liveGroup.name = 'dream-city-live';
    this.modules = {};
    this._order = [];
    this._listeners = [];
    this._events = new Map();
    this.storyMode = false;
    this.challengeMode = false;
    this.cleanCinema = false;
    this.atmosphereId = null;
    this.state = {
      dt: 0, time: 0, grade: 'day', hour: 12, night: 0, dark: false, rain: 0, snow: 0, story: false, storyBlend: 0, challenge: false,
      cinema: false, mode: 'orbit', vehicle: null, playerPos: null, playerYaw: 0, camera: viewer.camera, focus: new THREE.Vector3(),
    };
    this._ctx = { lc, viewer, spec, dream: this.dream, sampler: lc.sampler, shared: lc.sharedUniforms, city: this };
    // projected-size cull (see _speckCull): 0 switches it off
    this.speckPx = SPECK_PX;
    this._speckList = []; this._speckHidden = new Map(); this._speckTick = 0; this._speckBuilt = 0; this._speckReady = false;
    this._speckCam = new THREE.Vector3(1e9, 0, 0); this._speckFov = 0; this._speckV = new THREE.Vector3();
    this._hide = new Map(); // object -> { mask, bits } (layer-mask hides, see _hideBits)
    this._far = []; this._farSig = ''; this._farTick = 0; this._farCam = new THREE.Vector3(1e9, 0, 0); this._farFov = 0; this._farV = new THREE.Vector3();
    this._farStats = { entries: 0, hidden: 0, meshesHidden: 0 }; this._resKick = false;
    this.farCull = true; // false restores everything the far cull and the shadow skip leave out (A/B checks)
    this._shV = new THREE.Vector3(); this._sunCache = null; this._skipCasterFn = (o, sun) => this._skipCaster(o, sun);
    this.graphicsTier = 'standard'; this._cullK = 1; this._tierBase = null;
    this._res = null; this._resTick = 0; this._resBuilt = 0; this._resWasReady = false; this._resSettle = -1; this._resStats = { tracked: 0, releases: 0, heldBackMB: 0 };
  }

  // ---- construction ---------------------------------------------------------------------------------------------
  _add(name, factory, parent) {
    let mod = null;
    try {
      mod = factory(this._ctx) || null;
    } catch (err) {
      console.error(`[dream-city] module "${name}" failed to build`, err);
    }
    if (!mod) return null;
    this.modules[name] = mod;
    this._order.push(mod);
    if (mod.group) parent.add(mod.group);
    return mod;
  }

  /** Static world (architecture, gardens): before the forest, the static draw merge and the walk BVH exist. */
  buildWorld() {
    this._ctx.sampler = this.lc.sampler;
    this._ctx.shared = this.lc.sharedUniforms;
    this._add('gardens', buildDreamGardens, this.group);
    this._add('vrindavan', buildVrindavan, this.group);
    this._add('mahals', buildLivingMahals, this.group);
    this._add('restaurant', buildRestaurant, this.group);
    this._add('townscape', buildTownscape, this.group);
    this._add('stadium', buildStadium, this.group);
    // >>> dream-gokul
    this._add('gokul', buildGokul, this.group);
    // <<< dream-gokul
    guardFinite(this._add('sanctuary', buildSanctuary, this.group)?.group);
    const world = [this.modules.gardens, this.modules.vrindavan, this.modules.mahals, this.modules.restaurant, this.modules.townscape, this.modules.stadium, /* dream-gokul */ this.modules.gokul, this.modules.sanctuary].filter(Boolean);
    // fine lawn grass on the Dream lawns: scattered by the city's one instanced meadow (lake-city/meadow-grass.js)
    this._finishWorld(world, {
      zones: [...dreamGrassZones(this.spec.dream), ...lawnZones(this.spec.dream.vrindavan?.greenery?.lawns, this.lc.sampler)],
      groundColor: terrainColorLookup(this.lc.terrain?.group?.getObjectByName?.('vlc-valley-terrain')),
      keep: heroLawnKeep(this.viewer.data),
    });
  }

  /** What every world shares once its modules stand: colliders, planting, lawns, lights, static merge lists, walk probe. */
  _finishWorld(world, lawns) {
    this.walkGeometry = mergePositionOnly(world.map((m) => m.walkGeometry));
    this.obstacleGeometry = mergePositionOnly(world.map((m) => m.obstacleGeometry));
    this.plants = world.flatMap((m) => m.plants || []);
    const zones = (this.spec.clearZones || []).map((z) => ({ kind: 'obb', cx: z.cx, cy: z.cy, hx: z.hx, hy: z.hy, yaw: z.yaw || 0, pad: 0.2 }));
    this.grassObstacles = [...zones, ...world.flatMap((m) => m.grassObstacles || [])];
    this.grassPlanting = { points: world.flatMap((m) => m.grassPoints || []), ...lawns };
    // lamp-lit showcase interiors: virtual lights the engine's fixed pool picks from (no GPU light is added)
    this.interiorLamps = createInteriorLamps(this.viewer);
    this.worldLightDefs = [...world.flatMap((m) => m.lightDefs || []), ...this.interiorLamps.defs];
    // The static draw merge folds direct mesh children only, so it is handed every world module's own group.
    this.staticGroups = [this.group, ...world.map((m) => m.group).filter(Boolean)];
    // The static draw merge keeps a batch index-free only when every source is: the city's own sources are, and one
    // indexed Dream mesh would add a 4-byte index per vertex to the whole batch. Dream's static meshes barely share
    // vertices (flat-shaded masonry), so they are handed over non-indexed.
    const deindex = { meshes: 0, kept: 0, vertsBefore: 0, vertsAfter: 0 };
    this._deindexed = [];
    const seenGeo = new Set();
    for (const g of this.staticGroups) {
      for (const o of g.children) {
        const geo = o.geometry;
        if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !geo?.index || seenGeo.has(geo)) continue;
        seenGeo.add(geo);
        const dynamic = Object.values(geo.attributes).some((at) => at.isInterleavedBufferAttribute || (at.usage !== undefined && at.usage !== THREE.StaticDrawUsage));
        if (dynamic || o.material?.isShaderMaterial || Object.keys(geo.morphAttributes || {}).length) { deindex.kept++; continue; }
        deindex.vertsBefore += geo.attributes.position.count;
        this._deindexed.push({ mesh: o, index: geo.index.array, verts: geo.attributes.position.count });
        const flat = geo.toNonIndexed();
        flat.userData = geo.userData;
        flat.boundingBox = geo.boundingBox; flat.boundingSphere = geo.boundingSphere;
        o.geometry = flat;
        geo.dispose();
        deindex.meshes++;
        deindex.vertsAfter += flat.attributes.position.count;
      }
    }
    this.staticDeindex = deindex;
    if (this.walkGeometry) {
      this._walkProbe = new THREE.Mesh(this.walkGeometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      this._walkProbe.updateMatrixWorld();
      this._ray = new THREE.Raycaster();
    }
  }

  /**
   * A de-indexed mesh the static merge left on its own (own shader patch, own textures) gains nothing from being
   * flat: it gets its shared vertices and index back, attribute by attribute (already quantized), before the first
   * upload. Lossless: flat vertex i is original vertex index[i].
   */
  _restoreIndices() {
    const st = this.staticDeindex;
    st.reindexed = 0; st.reindexSavedBytes = 0;
    this._flatGeo = []; // what is still on its own here is ours to free: its module only knows the geometry it built
    for (const { mesh, index, verts } of this._deindexed || []) {
      const geo = mesh.geometry;
      if (mesh.parent) this._flatGeo.push(geo);
      if (!mesh.parent || geo.index || geo.attributes.position?.count !== index.length) continue; // folded into a batch
      let before = 0, after = index.byteLength;
      for (const [name, at] of Object.entries(geo.attributes)) {
        const n = at.itemSize, src = at.array, dst = new src.constructor(verts * n);
        for (let i = 0, sI = 0; i < index.length; i++, sI += n) {
          const d = index[i] * n;
          for (let k = 0; k < n; k++) dst[d + k] = src[sI + k];
        }
        before += src.byteLength; after += dst.byteLength;
        const next = new THREE.BufferAttribute(dst, n, at.normalized);
        next.gpuType = at.gpuType;
        geo.setAttribute(name, next);
      }
      geo.setIndex(new THREE.BufferAttribute(index, 1));
      st.reindexed++;
      st.reindexSavedBytes += before - after;
    }
    this._deindexed = null;
  }

  /** Standing height (plan z) at a plan position: the highest Dream walk surface there, else the terrain. */
  standHeight(x, y) {
    let z = this.lc.sampler.landHeight(x, y);
    if (this._walkProbe) {
      this._ray.set(s2t(x, y, z + 40), DOWN);
      const hit = this._ray.intersectObject(this._walkProbe, false)[0];
      if (hit && hit.point.y > z) z = hit.point.y;
    }
    return z;
  }

  /**
   * Surface realism for the built city (./real-surfaces.js): called by the controller once its static merge and CSM
   * patches are done, before the first compile. Skips terrain, water, sky, vegetation, people and vehicles.
   */
  patchRealSurfaces(roots) {
    const lc = this.lc;
    this.realSurfaces ||= createRealSurfaces({ lc });
    const skip = new Set([lc.terrain?.group, lc.water?.group, lc.atmosphere?.group, lc.forest?.group, lc.meadowGrass?.mesh, lc.life?.group,
      lc.boats?.group, lc.tram?.group, lc.activa?.group, lc.diwali?.group, lc.winterChristmas?.group, this.liveGroup].filter(Boolean));
    const keep = [];
    const walk = (o) => { if (skip.has(o)) return; if (o.isMesh) keep.push(o); for (const c of o.children) walk(c); };
    for (const r of roots) if (r) walk(r);
    const holder = { traverse: (fn) => keep.forEach(fn) };
    return this.realSurfaces.apply([holder]);
  }

  /** Characters, vehicles, gameplay, cinema and UI: after avatars, the scooter and ambient life exist. */
  buildLive() {
    this._restoreIndices();
    this._add('cast', buildCast, this.liveGroup);
    this._add('story', buildStory, this.liveGroup);
    // Krishna, Balram, Yashoda Maiya, Nand Baba, the gopis, the children, cattle and peacocks: shown by default (setAvatarsVisible)
    guardFinite(this._add('living', buildVrindavanAvatars, this.liveGroup)?.group);
    this._add('flora', buildFlora, this.liveGroup);   // the flowers of Vrindavan and Gokul
    if (this.modules.sanctuary) this._add('nature', (ctx) => buildNature(ctx, { mats: this.modules.sanctuary.mats, trees: this.modules.sanctuary.plants, cast: () => this.modules.living?.cast }), this.liveGroup);   // the ponds' living water: lc.waterFx
    this._add('lens', (ctx) => buildLens(ctx, { people: () => (this.modules.living?.enabled ? this.modules.living.cast?.people || [] : []) }), this.liveGroup);
    this._brajSound();
    this._add('vehicles', buildVehicles, this.liveGroup);
    // Vehicles are built after the city's own quantize pass: give their rigid meshes the same compact normals/colours.
    if (this.modules.vehicles?.group) this.liveQuantize = quantizeStaticGeometry([this.modules.vehicles.group]);
    this._add('gameplay', buildGameplay, this.liveGroup);
    this._add('cinema', buildCinema, this.liveGroup);
    // >>> dream-cricket
    this._add('cricket', buildCricket, this.liveGroup);
    // <<< dream-cricket
    this.liveLightDefs = ['cast', 'story', 'vehicles', 'gameplay'].flatMap((k) => this.modules[k]?.lightDefs || []);
  }

  mountUI() {
    this._add('ui', buildDreamUI, this.liveGroup);
    try { if (localStorage.getItem('floorforge.dreamLakeCity.powerSaver') === '1') this.setPowerSaver(true, { persist: false }); } catch { /* private mode */ }
    try { if (localStorage.getItem(TIER_KEY) === 'ultra' && !this.powerSaver) this.setGraphicsTier('ultra', { persist: false }); } catch { /* private mode */ }
    const onKey = (e) => this._onKey(e);
    window.addEventListener('keydown', onKey, true);
    this._listeners.push([window, 'keydown', onKey, true]);
  }

  // ---- tiny event bus (modules talk through the city, never to each other directly) ------------------------------
  on(evt, fn) {
    if (!this._events.has(evt)) this._events.set(evt, new Set());
    this._events.get(evt).add(fn);
    return () => this._events.get(evt)?.delete(fn);
  }

  emit(evt, payload) {
    const set = this._events.get(evt);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (err) { console.error(`[dream-city] listener for "${evt}" failed`, err); }
    }
  }

  // ---- public API ------------------------------------------------------------------------------------------------
  /** Player mode: 'orbit' | 'walk' | 'scooter' | 'bicycle' | 'golfCart' | 'boat' | 'tram' | 'seated'. */
  playerMode() {
    const lc = this.lc;
    if (lc.ridingActiva) return this.modules.vehicles?.activeKind?.() || 'scooter';
    if (lc.boating) return 'boat';
    if (lc.ridingTram) return 'tram';
    if (lc.seated) return 'seated';
    if (lc.avatarMode) return 'walk';
    return 'orbit';
  }

  /** Plan-space position [x, y, z] of the player (avatar, vehicle, boat) or null while orbiting. */
  playerPlanPos() {
    const lc = this.lc;
    let p = null;
    if (lc.ridingActiva) p = lc.activa.position;
    else if (lc.boating) p = lc.boats.getSeatWorld?.();
    else if (lc.ridingTram) p = this.viewer.camera?.position;
    else if (lc.avatarMode || lc.seated) p = this.viewer.walker?.position;
    return p ? [p.x, -p.z, p.y] : null;
  }

  /** Put the avatar on foot at a plan position (enters avatar mode when needed). */
  teleportAvatar(x, y, { z = null, yaw = 0, snapCam = true } = {}) {
    const lc = this.lc;
    const w = this.viewer.walker;
    if (!w) return false;
    if (lc.ridingActiva || lc.boating || lc.ridingTram || lc.seated || !lc.avatarMode) {
      if (lc.avatarMode) lc.exitAllInteractive?.();
      lc.toggleAvatar();
    }
    const gz = z ?? (this.standHeight(x, y) + 0.06);
    w.teleport?.(s2t(x, y, gz), yaw, 0);
    lc._resetAvatarMotionState?.();
    lc.avatar?.snapPose?.(w.position, w.yaw);
    if (snapCam) lc._snapChaseCam?.(w.position, w.yaw, 3.6, 1.55);
    lc._syncShowcaseWalkIn?.(w.position);
    lc._updateLightPool?.(true);
    lc._updateAdaptiveShadow?.(true);
    lc.water?.invalidateReflection?.();
    this.viewer.dirty = true;
    this.emit('teleport', { x, y, z: gz });
    return true;
  }

  /** Nearest free standing point to an authored walk-in spot (the scene's own spot can sit on a chair). */
  _clearSpot(x, y, z) {
    const w = this.viewer.walker;
    if (!w?.groundHeight || !w.collide) return [x, y];
    for (const r of [0, 0.6, 1.1, 1.6]) {
      for (let k = 0; k < (r ? 8 : 1); k++) {
        const px = x + Math.cos(k * Math.PI / 4) * r, py = y + Math.sin(k * Math.PI / 4) * r;
        const p = s2t(px, py, z);
        const g = w.groundHeight(p, 0.3);
        if (g === null || Math.abs(g - z) > 0.12) continue;
        p.y = g;
        const [cx, cz] = w.collide(p);
        if (Math.hypot(cx, cz) < 0.01) return [px, py];
      }
    }
    return [x, y];
  }

  /** Jump to a home: view = 'exterior' | 0 | 1 | 2 (ground / upper / terrace walk-in). */
  async visitHome(homeId, view = 'exterior') {
    const lc = this.lc;
    const home = (this.dream.homes || []).find((h) => h.id === homeId);
    if (!home) return false;
    if (home.hero) {
      if (view === 'exterior') return lc.applyPreset('hero_bungalow');
      // the hero home is the scene's own house (not a streamed showcase placement): its indoor spots are the scene's
      // >>> route-fix: hero roof terrace jump (spec.dream.homes[hero].terrace; the scene's walk spots stop at the upper floor)
      if (Number(view) === 2 && home.terrace?.pos) {
        const [tx, ty, tz] = home.terrace.pos;
        const [sx, sy] = this._clearSpot(tx, ty, tz);
        const ok = this.teleportAvatar(sx, sy, { z: tz + 0.06, yaw: ((home.terrace.yawDeg || 0) * Math.PI) / 180 });
        this.viewer.onStatus?.(`${home.title} · ${home.terrace.label || 'Roof Terrace'}`);
        return ok;
      }
      // <<< route-fix
      const spot = (this.viewer.data?.walk?.floors || []).find((f) => f.floor === Number(view));
      if (spot?.position) {
        const [sx, sy] = this._clearSpot(spot.position[0], spot.position[1], spot.position[2]);
        const ok = this.teleportAvatar(sx, sy, { z: spot.position[2] + 0.06, yaw: ((spot.yaw_deg || 0) * Math.PI) / 180 });
        this.viewer.onStatus?.(`${home.title} · ${['Ground Floor', 'Upper Floor'][spot.floor] || 'Walk-in'} · F opens doors`);
        return ok;
      }
      const sp = this.spec.avatar?.spawn || [2.63, -15.2, -0.6];
      return this.teleportAvatar(sp[0], sp[1], { z: sp[2] + 0.06, yaw: this.spec.avatar?.yaw || 0 });
    }
    const pl = (lc.villas?.showcasePlacements || []).find((p) => p.id === homeId);
    const [cx, cy] = home.center;
    const yaw = home.yaw || 0;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    if (view !== 'exterior' && !pl) {
      // a procedural bungalow (no streamed showcase interior) is still an open, furnished ground floor: step inside it
      const g = this.viewer.walker?.groundHeight?.(s2t(cx, cy, (home.z ?? -0.6) + 1.6), 2.6);
      if (g === null || g === undefined) return false;
      const [sx, sy] = this._clearSpot(cx, cy, g);
      const ok = this.teleportAvatar(sx, sy, { z: g + 0.06, yaw });
      this.viewer.onStatus?.(`${home.title} · Walk-in`);
      return ok;
    }
    if (view === 'exterior') {
      const depth = (pl ? pl.hd : 9) + 15;
      const eye = [cx + s * depth - c * 7.5, cy - c * depth - s * 7.5, (pl?.zGround ?? -0.6) + 4.6];
      lc.exitAllInteractive?.();
      this.setCamera(eye, [cx, cy, (pl?.zGround ?? -0.6) + 4.2], 42);
      this.viewer.onStatus?.(`${home.title}`);
      return true;
    }
    const floor = (pl.walkFloors || []).find((f) => f.floor === Number(view)) || pl.walkFloors?.[0];
    if (!floor) return false;
    const [u, v, w] = floor.pos;
    const x = cx + u * c - v * s, y = cy + u * s + v * c;
    await lc.villas.preloadShowcaseAt?.(x, y, this.viewer.walker);
    const ok = this.teleportAvatar(x, y, { z: pl.zGround + w + 0.05, yaw: yaw + ((floor.yawDeg || 0) * Math.PI) / 180 });
    this.viewer.onStatus?.(`${home.title} · ${floor.label || 'Walk-in'}`);
    return ok;
  }

  /** Free orbit camera at plan-space eye / target. */
  setCamera(eye, target, fov = 46) {
    const v = this.viewer;
    if (v.mode === 'walk') v.leaveWalk?.();
    v.mode = 'solid';
    const e = s2t(eye[0], eye[1], eye[2]);
    const t = s2t(target[0], target[1], target[2]);
    v.camera.fov = fov;
    v.camera.position.copy(e);
    v.camera.up.set(0, 1, 0);
    v.camera.lookAt(t);
    v.camera.updateProjectionMatrix();
    if (v.controls) { v.controls.target.copy(t); v.controls.update(); }
    this.lc._syncShowcaseWalkIn?.(e);
    this.lc._updateLightPool?.(true);
    this.lc._updateAdaptiveShadow?.(true);
    this.lc.water?.invalidateReflection?.();
    v.dirty = true;
  }

  /** A postcard preset flagged `story` switches story mode on (presets never switch it off); one with an `hour` is taken at that hour of its grade. */
  onPreset(preset) {
    if (preset?.story) this.setStoryMode(true);
    const v = this.viewer, lc = this.lc, grade = v?.gradeName; if (!preset || preset.grade !== grade) { this._ownHour = false; return; }
    if (preset.hour !== undefined) { lc.setTimeOfDay?.(preset.hour); lc.timeOfDay = preset.hour; this._ownHour = true; }
    else if (this._ownHour) { this._ownHour = false; v.setGrade?.(grade); }      // (the next postcard gets the grade's usual light back)
  }

  setStoryMode(on) {
    on = Boolean(on);
    if (this.storyMode === on) return;
    this.storyMode = on;
    this.modules.story?.setEnabled?.(on);
    this.lc.updateLighting?.(this.viewer.gradeName || 'day');
    this.emit('story', on);
    this.modules.ui?.sync?.();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(on ? 'Vrindavan story mode · painterly light, fireflies and petals' : 'Story mode off');
  }

  setChallengeMode(on) {
    on = Boolean(on);
    if (this.challengeMode === on) return;
    this.challengeMode = on;
    this.modules.gameplay?.setChallengeMode?.(on);
    this.emit('challenge', on);
    this.modules.ui?.sync?.();
    this.viewer.dirty = true;
    this.viewer.onStatus?.(on ? 'Challenge Mode · open the quest book to begin' : 'Free Roam · wander at your own pace');
  }

  setCleanCinema(on) {
    on = Boolean(on);
    if (this.cleanCinema === on) return;
    this.cleanCinema = on;
    this.modules.ui?.setHidden?.(on);
    this.modules.gameplay?.setHudHidden?.(on);
    for (const el of [this.lc.promptEl, this.lc.cardEl]) if (el) el.style.visibility = on ? 'hidden' : '';
    this.emit('cinema', on);
    this.viewer.dirty = true;
  }

  /** The Avatars switch: Krishna, Balram, Yashoda Maiya, Nand Baba, the gopis, children, cattle and peacocks. On by default. */
  get avatarsVisible() { return Boolean(this.modules.living?.enabled); }

  setAvatarsVisible(on) {
    const L = this.modules.living;
    if (!L || L.enabled === Boolean(on)) return this.avatarsVisible;
    L.setEnabled(on);
    this.emit('avatars', L.enabled);
    this.viewer.onStatus?.(L.enabled ? 'Avatars on · Vrindavan and Gokul are full of life' : 'Avatars off · the village and gardens to yourself');
    this.modules.ui?.sync?.();
    return L.enabled;
  }

  // The bansuri under the waterfall, a tanpura, peacock calls, and the garden's own water (heard once sound is on).
  _brajSound() {
    const audio = this.lc.audio, L = this.modules.living;
    if (!audio?.addEmitters) return;
    audio.addEmitters(this.modules.sanctuary?.sounds || []);
    const player = L?.cast?.people.find((e) => e.p.act === 'flute')?.fig.root.position;
    this.brajSound = createBrajSound(audio, { flute: player ? [player.x, player.y + 1.5, player.z] : null });
    this.on('peacock-call', (e) => this.brajSound?.call(e.pos));
  }

  /** Atmosphere preset from spec.dream.atmospheres (time of day + weather / festival / story modes). */
  setAtmosphere(id) {
    const a = (this.dream.atmospheres || []).find((x) => x.id === id);
    if (!a) return false;
    const lc = this.lc;
    const m = a.modes || {};
    if (Boolean(lc.diwali?.isEnabled?.()) !== Boolean(m.diwali)) lc.setDiwaliMode?.(Boolean(m.diwali), { applyTwilight: false });
    const winter = lc.getWinterSnowState?.();
    if (Boolean(winter?.citySnowMode ?? winter?.cityMode ?? winter?.enabled) !== Boolean(m.glacier)) lc.setWinterSnowCityMode?.(Boolean(m.glacier));
    if ((lc.rainTarget > 0.5) !== Boolean(m.rain)) lc.setRain?.(Boolean(m.rain));
    if (m.aurora) { if (this.viewer.gradeName !== 'aurora') lc.toggleAurora?.(); } else if (this.viewer.gradeName === 'aurora') lc.toggleAurora?.();
    if (!m.aurora) {
      if (a.grade === 'overcast') this.viewer.setGrade?.('overcast');
      else lc.setTimeOfDay?.(a.hour);
    }
    this.setStoryMode(Boolean(m.story));
    this.atmosphereId = id;
    lc.updateLighting?.(this.viewer.gradeName || 'day');
    this.modules.ui?.sync?.();
    this.viewer.onStatus?.(`Atmosphere · ${a.label}`);
    this.viewer.dirty = true;
    return true;
  }

  /**
   * "Cool & quiet" mode: caps rendering at 30 fps and native-or-lower pixel density so laptops stay cool and quiet.
   * Simulation is time-based, so motion speed is unchanged. Remembered across visits.
   */
  setPowerSaver(on, { persist = true } = {}) {
    // the two are opposites: a cool, quiet laptop and a strong desktop GPU
    if (on && this.graphicsTier === 'ultra') this.setGraphicsTier('standard', { persist });
    this.powerSaver = Boolean(on);
    const v = this.viewer;
    v.frameCapMs = this.powerSaver ? 1000 / 30 : 0;
    if (this._basePixelRatio == null) this._basePixelRatio = v.q?.pixelRatio ?? 1;
    if (v.q) v.q.pixelRatio = this.powerSaver ? Math.min(1, this._basePixelRatio) : this._basePixelRatio;
    v.resized = true;
    v.dirty = true;
    if (persist) { try { localStorage.setItem('floorforge.dreamLakeCity.powerSaver', this.powerSaver ? '1' : '0'); } catch { /* private mode */ } }
    this.modules.ui?.sync?.();
    return this.powerSaver;
  }

  /**
   * Graphics tier: 'standard' (default, within the city's budgets) or 'ultra' (strong GPUs; see ULTRA above).
   * Remembered across visits unless persist is false. Returns the tier now active.
   */
  setGraphicsTier(tier, { persist = true } = {}) {
    const ultra = tier === 'ultra';
    if (ultra && this.powerSaver) this.setPowerSaver(false, { persist });
    const prev = this.graphicsTier;
    this.graphicsTier = ultra ? 'ultra' : 'standard';
    if (persist) { try { localStorage.setItem(TIER_KEY, this.graphicsTier); } catch { /* private mode */ } }
    if (prev !== this.graphicsTier) this._applyTier(ultra);
    this.modules.ui?.sync?.();
    return this.graphicsTier;
  }

  _applyTier(ultra) {
    const v = this.viewer, lc = this.lc;
    // the standard sizes, read once from the engine itself
    const base = (this._tierBase ||= {
      csm: (lc.csm?.cascades || []).map((c) => c.size),
      refl: lc.water?.reflRT ? [lc.water.reflRT.width, lc.water.reflRT.height] : null,
    });
    // render resolution: the viewer caps Lake City at 1.25x (and never above the display's own density); Ultra
    // supersamples like the viewer's own Ultra quality does, bounded to 8.3 Mpx (4K) of drawing buffer
    if (ultra) {
      const self = this;
      v.resize = function resizeUltra() {
        Object.getPrototypeOf(this).resize.call(this);
        if (self.graphicsTier !== 'ultra') return;
        const c = this.canvas, w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight);
        const ratio = Math.min(ULTRA.pixelRatio, Math.max(1.5, window.devicePixelRatio || 1), Math.max(1, Math.sqrt(ULTRA.maxPixels / (w * h))));
        this.renderer.setPixelRatio(ratio);
        this.renderer.setSize(w, h, false);
        this.composer.setSize(w, h, false);
      };
    } else if (Object.prototype.hasOwnProperty.call(v, 'resize')) delete v.resize;
    v.resized = true;
    // sun-shadow cascades: same texture formats, bigger maps (the uniforms and the snapping follow the size)
    const csm = lc.csm;
    if (csm?.cascades?.length && base.csm.length === csm.cascades.length) {
      csm.cascades.forEach((c, i) => {
        const size = base.csm[i] * (ultra ? ULTRA.csm : 1);
        if (c.size === size) return;
        c.size = size;
        c.rt.setSize(size, size);
        csm.uniforms.uCsmTexel.value.setComponent(i, 1 / size);
        c.lastCenter.set(1e9, 1e9, 1e9);
        c.lastRenderFrame = -100;
      });
      csm.sunCache?.invalidate?.();
    }
    // the lake's planar reflection and its refraction (scene depth) target
    const water = lc.water;
    if (base.refl && water?.reflRT) {
      const k = ultra ? ULTRA.refl : 1, w = base.refl[0] * k, h = base.refl[1] * k;
      water.reflRT.setSize(w, h);
      water.sceneDepthRT?.setSize(w, h);
      for (const m of water.allWaterMats || []) m.uniforms?.uDepthRes?.value.set(w, h);
      water.invalidateReflection?.();
    }
    this.speckPx = ultra ? ULTRA.speckPx : SPECK_PX;
    this._cullK = ultra ? ULTRA.cull : 1;
    lc.forest?.setLodScale?.(ultra ? 2.4 : 1);   // full-detail tree crowns reach farther on Ultra
    lc.meadowGrass?.setDetailScale?.(ultra ? 1.6 : 1);   // and the lawn's blades
    this._sectorCull(true);
    this.modules.cast?.setDetailScale?.(ultra ? ULTRA.residents : 1);
    this.modules.living?.setDetailScale?.(ultra ? ULTRA.residents : 1);
    if (this.interiorLamps) this.interiorLamps.lampCount = ultra ? ULTRA.lamps : 4;
    this._speckCull(true);
    lc._updateLightPool?.(true);
    lc._updateAdaptiveShadow?.(true);
    v.dirty = true;
    v.onStatus?.(ultra ? 'Ultra detail · sharper shadows, reflections and distant detail (needs a strong GPU)' : 'Standard detail');
  }

  // ---- per-frame --------------------------------------------------------------------------------------------------
  _refreshState(dt, time) {
    const st = this.state;
    const lc = this.lc;
    st.dt = dt; st.time = time;
    st.grade = this.viewer.gradeName || 'day';
    st.hour = lc.timeOfDay ?? 12;
    st.dark = DARK_GRADES.has(st.grade);
    const nightTarget = st.dark ? 1 : (st.grade === 'sunset' ? 0.55 : 0);
    st.night += (nightTarget - st.night) * Math.min(1, dt * 2.5);
    st.rain = lc.rainLevel || 0;
    st.snow = lc.snowLevel || 0;
    st.story = this.storyMode;
    st.storyBlend += ((this.storyMode ? 1 : 0) - st.storyBlend) * Math.min(1, dt * 1.6);
    st.challenge = this.challengeMode;
    st.cinema = this.cleanCinema;
    st.mode = this.playerMode();
    st.vehicle = lc.ridingActiva ? st.mode : null;
    const p = lc.ridingActiva ? lc.activa.position : ((lc.avatarMode || lc.seated) && !lc.boating ? this.viewer.walker?.position : null);
    st.playerPos = p || null;
    st.playerYaw = lc.ridingActiva ? lc.activa.yaw : (this.viewer.walker?.yaw || 0);
    st.camera = this.viewer.camera;
    st.focus.copy(p || this.viewer.camera.position);
    return st;
  }

  /**
   * Distance culls for two base-engine groups that are invisible from aerial distances yet cost ~65 draw calls there:
   * the parked scooter and the hero home's potted plants. Only ever re-shows what it hid itself.
   */
  _farCull() {
    const cam = this.viewer.camera.position;
    const lc = this.lc;
    const cull = (this._culled ||= { scooter: false, plants: false });
    const apply = (key, group, far, allowShow) => {
      if (!group) return;
      if (far) {
        if (group.visible) { group.visible = false; cull[key] = true; }
      } else if (cull[key]) {
        cull[key] = false;
        if (allowShow) group.visible = true;
      }
    };
    const a = lc.activa;
    if (a?.group && a.position) {
      const d2 = (cam.x - a.group.position.x) ** 2 + (cam.y - a.group.position.y) ** 2 + (cam.z - a.group.position.z) ** 2;
      apply('scooter', a.group, !lc.ridingActiva && d2 > ((cull.scooter ? 150 : 170) * this._cullK) ** 2, true);
    }
    const veg = this.viewer.vegetation?.group;
    const hd2 = cam.x * cam.x + cam.y * cam.y + cam.z * cam.z; // the hero home sits on the plan origin
    apply('plants', veg, hd2 > ((cull.plants ? 230 : 250) * this._cullK) ** 2, !this.viewer.clay);
  }

  /**
   * Projected-size cull: a small lit prop (a mooring cleat, a tram handrail, a koi, a market jar) whose bounding sphere
   * covers less than `speckPx` pixels on screen is skipped in every pass until the camera comes closer. It works on
   * layer masks, which nothing else in the engine animates, so it never fights a module's own `visible` logic, and it
   * only ever restores masks it cleared itself. Glowing, additive and unlit materials are left alone (a sub-pixel
   * flame still feeds the bloom), and so is anything large. Hysteresis: hidden below speckPx, back at 1.3x.
   */
  _speckCandidates() {
    const list = this._speckList;
    list.length = 0;
    const lit = (m) => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)
      && m.blending === THREE.NormalBlending && !m.emissiveMap && !(m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0);
    this.viewer.scene.traverse((o) => {
      if (!o.isMesh || o.isBatchedMesh || !o.geometry || o.userData.noSpeckCull) return;
      const m = o.material;
      if (Array.isArray(m) ? !m.every(lit) : !lit(m)) return;
      if (o.isInstancedMesh && o.count > 4096) return;
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const r = g.boundingSphere.radius;
      if (!(r > 0) || (!o.isInstancedMesh && r > SPECK_MAX_RADIUS)) return;
      list.push(o);
    });
  }

  /**
   * The room light probe compiles two programs the first time a home is entered: the sky drawn as a cube background
   * for the capture, and the 16x8 metering reduction. The probe's own capture is run once here, after the boot
   * prewarm, so those exist before the first step indoors. It runs through the real code path (the program variants
   * depend on the scene's lights and shadows) but with a camera whose view volume is two millimetres deep, so nearly
   * nothing is drawn, and its targets are released afterwards: the first real capture creates them as before.
   */
  _warmRoomProbe() {
    if (this._roomProbeWarm) return;
    this._roomProbeWarm = true;
    const v = this.viewer, env = v.env;
    if (!v.renderer || !env?.captureProbe || !env.envTarget?.texture || env.probeTarget) return;
    let rt = null, out = null;
    const done = () => {
      out?.dispose?.(); out = null;
      if (!rt) return;
      if (env.probeTarget === rt) { env.probeTarget = null; env.probeCamera = null; }
      rt.dispose(); rt = null;
    };
    try {
      rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      env.probeTarget = rt;
      env.probeCamera = new THREE.CubeCamera(0.001, 0.003, rt);
      out = env.captureProbe(v.camera.position);
      Promise.resolve(out.statsReady).then(done, done);
      v.dirty = true;
    } catch (err) {
      console.warn('[dream-city] room probe warm-up skipped', err);
      done();
    }
  }

  _speckCull(force) {
    const v = this.viewer;
    const cam = v.camera;
    if (!cam?.isPerspectiveCamera) return;
    const px = this.speckPx;
    const hidden = this._speckHidden;
    // wait for the boot prewarm (and any later one): it must see every object
    const pr = this.lc.prewarmReady;
    if (pr !== this._speckWait) {
      this._speckWait = pr; this._speckReady = false;
      Promise.resolve(pr).then(() => { if (this._speckWait === pr) { this._speckReady = true; this._warmRoomProbe(); } });
    }
    if (!(px > 0) || !this._speckReady) {
      if (hidden.size) { for (const o of hidden.keys()) this._showBits(o, HIDE_SPECK); hidden.clear(); }
      return;
    }
    const c = cam.position;
    const tick = this._speckTick++;
    const moved = (c.x - this._speckCam.x) ** 2 + (c.y - this._speckCam.y) ** 2 + (c.z - this._speckCam.z) ** 2 > 9 || cam.fov !== this._speckFov;
    if (!force && !moved && tick % 8) return;
    if (!this._speckList.length || tick - this._speckBuilt > 240) { this._speckCandidates(); this._speckBuilt = tick; }
    this._speckCam.copy(c); this._speckFov = cam.fov;
    // pixels per metre at 1 m; an object of radius r at distance d spans 2 r k / d pixels
    const k = v.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / (cam.zoom || 1);
    const hideK = (px / (2 * k)) ** 2, showK = (px * 1.3 / (2 * k)) ** 2; // (r / d)^2 thresholds
    const p = this._speckV;
    for (const o of this._speckList) {
      const was = hidden.has(o);
      const lim = was ? showK : hideK;
      const sph = o.geometry.boundingSphere;
      const e = o.matrixWorld.elements;
      let big = false;
      if (o.isInstancedMesh) {
        // any instance large enough keeps the draw (zero-scaled instances are parked ones)
        const a = o.instanceMatrix.array;
        const ms2 = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
        const r2 = sph.radius * sph.radius * ms2;
        for (let i = 0, n = o.count * 16; i < n; i += 16) {
          const s2 = a[i] * a[i] + a[i + 1] * a[i + 1] + a[i + 2] * a[i + 2];
          if (s2 < 1e-10) continue;
          p.set(a[i + 12], a[i + 13], a[i + 14]).applyMatrix4(o.matrixWorld);
          const d2 = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2;
          if (r2 * s2 >= lim * d2) { big = true; break; }
        }
      } else {
        p.copy(sph.center).applyMatrix4(o.matrixWorld);
        const s2 = Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]);
        const d2 = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2;
        big = sph.radius * sph.radius * s2 >= lim * d2;
      }
      if (big) {
        if (was) { hidden.delete(o); this._showBits(o, HIDE_SPECK); }
      } else if (!was && (o.layers.mask !== 0 || this._hide.has(o))) {
        hidden.set(o, true);
        this._hideBits(o, HIDE_SPECK);
      }
    }
  }

  /** Layer-mask hide shared by the speck and far culls: the original mask comes back once no bit wants it hidden. */
  _hideBits(o, bit) {
    const h = this._hide.get(o);
    if (h) { h.bits |= bit; return; }
    this._hide.set(o, { mask: o.layers.mask, bits: bit });
    o.layers.mask = 0;
  }

  _showBits(o, bit) {
    const h = this._hide.get(o);
    if (!h || !(h.bits & bit)) return;
    h.bits &= ~bit;
    if (h.bits) return;
    o.layers.mask = h.mask;
    this._hide.delete(o);
  }

  /**
   * Far cull entries (Dream only). Things the engine and the Dream modules keep drawing city-wide although they are a
   * few pixels from most places: the engine's ambient residents and its peacock, the Dream bicycles and garden carts,
   * the small animated pieces at the Vrindavan mandir (swing, pennant, bells, flames), the walk-in interiors of
   * showcase villas the player has left, and the hero home's indoor plants. Rebuilt whenever what exists changes
   * (interiors stream in and out).
   */
  _farSignature() {
    const lc = this.lc;
    const res = lc.life?.group?.getObjectByName?.('vlc-life-residents');
    const pls = lc.villas?.showcasePlacements || [];
    let sig = `${res?.children.length || 0}|${this.viewer.vegetation?.group?.children.length || 0}|${this.modules.vehicles?.group?.children.length || 0}`;
    for (const pl of pls) if (pl.interiorGroup) sig += `|${pl.id}:${pl.interiorGroup.children.length}`;
    if (this._heroIndoor && this._heroIndoor.src !== this.viewer._lcStaticMerged) sig += '|hero';
    if (this._heroScreensSrc !== this.viewer._lcOpeningMerged) sig += '|openings';
    return sig;
  }

  _farEntries() {
    // start clean: nothing stays hidden by an entry that may no longer exist
    for (const e of this._far) if (e.hidden) for (const o of e.meshes) this._showBits(o, HIDE_FAR);
    const list = this._far;
    list.length = 0;
    const lc = this.lc;
    const meshesOf = (root) => { const out = []; root.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) out.push(o); }); return out; };
    const centreOf = (o) => {
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      return g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    };
    const add = (meshes, opts) => { if (meshes.length) list.push({ meshes, ref: null, inst: null, pos: null, size: 0, px: 0, dist: 0, hidden: false, ...opts }); };
    // engine ambient residents (three draws each: skin, garment, hair): a figure's height on screen
    const res = lc.life?.group?.getObjectByName?.('vlc-life-residents');
    for (const root of res?.children || []) add(meshesOf(root), { ref: root, size: 1.75, px: 14 });
    // the engine's peacock and its bird bath (five draws in the hero garden)
    const peacock = [];
    lc.life?.group?.children.forEach((o) => { if (/^vlc-life-peacock/.test(o.name) && (o.isMesh || o.isPoints)) peacock.push(o); });
    const body = peacock.find((o) => o.isInstancedMesh) || null;
    if (body) add(peacock, { inst: body, size: 1.2, px: 9 });
    // Dream rides: parked bicycles / carts and the two live rigs (the one being ridden is always close)
    for (const c of this.modules.vehicles?.group?.children || []) {
      if (!/^dlc-(parked|ride)-/.test(c.name)) continue;
      add(meshesOf(c), { ref: c, size: 2.4, px: 14 });
    }
    // Vrindavan: the swing, pennant, bells and flame / floating-diya points (the glow and the kund stay)
    const live = this.modules.vrindavan?.group?.getObjectByName?.('vrindavan-live');
    const glow = live?.getObjectByName?.('vrindavan-glow');
    if (live && glow) {
      const small = live.children.filter((o) => o !== glow && o.name !== 'vrindavan-kund-water').flatMap(meshesOf);
      add(small, { pos: centreOf(glow), size: 4, px: 14 });
    }
    // walk-in interiors of showcase villas: only ever seen through their windows
    for (const pl of lc.villas?.showcasePlacements || []) {
      if (!pl.interiorGroup) continue;
      add(meshesOf(pl.interiorGroup), { pos: s2t(pl.cx, pl.cy, (pl.zGround ?? -0.6) + 3), dist: 110 });
    }
    // the hero home's indoor plants (veg-floor<N>); its garden plants stay with the whole vegetation group
    for (const c of this.viewer.vegetation?.group?.children || []) {
      if (!/^veg-floor\d/.test(c.name) || !c.geometry) continue;
      add([c], { pos: centreOf(c), dist: 90 });
    }
    // the hero home's furnishings: merged draws whose every vertex sits inside an enclosed room (rugs, lamps, art,
    // cane furniture, kitchen and bath fittings) are only window-sized glimpses from across the lake. They are the
    // viewer's own meshes (outside the city's residency), so their buffers are released here.
    const indoor = this._heroIndoorMeshes();
    if (indoor.length) add(indoor, { pos: new THREE.Vector3(), dist: 120, release: true });
    // its fly screens and wire mesh: near-clear double-sided layers (two draws each) that vanish into the glass
    const v = this.viewer;
    this._heroScreensSrc = v._lcOpeningMerged;
    const screens = [...(v._lcStaticMerged || []), ...(v._lcOpeningMerged || [])].filter((m) => m?.isMesh && /wire-mesh|insect-mesh/.test(m.name) && !indoor.includes(m));
    if (screens.length) add(screens, { pos: new THREE.Vector3(), dist: 120 });
    this._farStats.entries = list.length;
    this._resBuilt = -1e9; // the residency map must learn about streamed-in meshes
  }

  /**
   * The hero home's merged draws that are invisible from far away (classified once per batch): those whose every
   * vertex sits inside an enclosed room (rugs, lamps, art, cane furniture, kitchen and bath fittings), and its metal
   * hardware (brass handles, hinges, window and door fittings), which sits within a wall's thickness of one.
   */
  _heroIndoorMeshes() {
    const v = this.viewer;
    const meshes = [...(v._lcStaticMerged || []), ...(v._lcOpeningMerged || [])];
    const cache = (this._heroClass ||= new WeakMap());
    const open = /verandah|veranda|terrace|yard|pergola|porch|balcon|court|garden/i;
    const rooms = (this._heroRooms ||= (v.data?.rooms || []).filter((r) => Array.isArray(r.polygon) && r.polygon.length >= 3 && !open.test(`${r.kind || ''} ${r.name || ''}`)));
    if (!rooms.length) return [];
    // distance (metres) from a plan point to the nearest enclosed room; 0 inside one
    const roomDist = (x, y) => {
      let best = Infinity;
      for (const r of rooms) {
        const P = r.polygon;
        let inside = false;
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
          const [xi, yi] = P[i], [xj, yj] = P[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
          const dx = xj - xi, dy = yj - yi, l2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / l2));
          best = Math.min(best, Math.hypot(x - xi - t * dx, y - yi - t * dy));
        }
        if (inside) return 0;
      }
      return best;
    };
    const p = new THREE.Vector3();
    const metal = /brass|gold|bronze|copper|chrome/i;
    const classify = (m) => {
      const pos = m.geometry.attributes.position;
      m.updateMatrixWorld();
      const step = Math.max(1, Math.floor(pos.count / 6000));
      let n = 0, outside = 0, near = 0;
      for (let i = 0; i < pos.count; i += step) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const d = roomDist(p.x, -p.z);
        n++;
        if (d > 0.03) outside++;
        if (d <= 0.35) near++;
      }
      // wholly indoors, or metal hardware (handles, hinges, fittings, inlay) all but a few vertices within a wall's
      // thickness of a room: centimetre-sized at any distance this applies from
      return outside === 0 || (metal.test(m.name) && near >= n * 0.97);
    };
    const list = [];
    for (const m of meshes) {
      if (!m?.isMesh || !m.geometry?.attributes?.position?.count) continue;
      let c = cache.get(m);
      if (c === undefined) { c = classify(m); cache.set(m, c); }
      if (c) list.push(m);
    }
    this._heroIndoor = { src: v._lcStaticMerged, list };
    this._farStats.heroIndoor = list.map((m) => m.name);
    return list;
  }

  _sectorCull(force) {
    const v = this.viewer;
    const cam = v.camera;
    if (!cam?.isPerspectiveCamera) return;
    if (!this._speckReady || !this.farCull) {
      // the boot prewarm must see everything
      for (const e of this._far) if (e.hidden) { e.hidden = false; for (const o of e.meshes) this._showBits(o, HIDE_FAR); }
      return;
    }
    const tick = this._farTick++;
    if (force || tick % 60 === 0) {
      const sig = this._farSignature();
      if (sig !== this._farSig || force) { this._farSig = sig; this._farEntries(); force = true; }
    }
    const c = cam.position;
    const moved = (c.x - this._farCam.x) ** 2 + (c.y - this._farCam.y) ** 2 + (c.z - this._farCam.z) ** 2 > 1 || cam.fov !== this._farFov;
    if (!force && !moved && tick % 6) return;
    this._farCam.copy(c); this._farFov = cam.fov;
    const k = v.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / (cam.zoom || 1);
    const K = this._cullK;
    const p = this._farV;
    let nHidden = 0, nMeshes = 0;
    for (const e of this._far) {
      if (e.ref) p.setFromMatrixPosition(e.ref.matrixWorld);
      else if (e.inst) {
        const a = e.inst.instanceMatrix.array;
        p.set(a[12], a[13], a[14]).applyMatrix4(e.inst.matrixWorld);
      } else p.copy(e.pos);
      const d = Math.sqrt((p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2);
      // size entries: hidden once shorter than px on screen; distance entries: beyond dist (both widened on Ultra)
      const lim = e.dist ? e.dist * K : e.size * k * K / e.px;
      const far = e.hidden ? d > lim / FAR_SHOW : d > lim;
      if (far !== e.hidden) {
        e.hidden = far;
        for (const o of e.meshes) {
          if (far) {
            this._hideBits(o, HIDE_FAR);
            if (e.release) o.geometry.dispose(); // three.js uploads it again from the CPU arrays when it is next drawn
          } else this._showBits(o, HIDE_FAR);
        }
        if (far) this._resKick = true;
      }
      if (e.hidden) { nHidden++; nMeshes += e.meshes.length; }
    }
    this._farStats.hidden = nHidden; this._farStats.meshesHidden = nMeshes;
  }

  /**
   * Sun shadow refreshes (walk, ride and boat modes) redraw every moving caster in the light's long frustum: bobbing
   * boats across the lake, a parked scooter, a far rider. A caster is left out of a refresh when its whole shadow -
   * from its bounding sphere down-sun for as far as its height can throw it at this sun altitude - misses the fitted
   * map. Installed on the engine's sun shadow cache (lake-city/sun-shadow-cache.js); never changes what lands on the map.
   */
  _skipCaster(o, sun) {
    const sc = sun.shadow?.camera;
    const g = o.geometry;
    if (!sc || !g || !this.farCull) return false;
    let sph = o.isInstancedMesh ? o.boundingSphere : g.boundingSphere;
    if (o.isInstancedMesh && !sph) { o.computeBoundingSphere(); sph = o.boundingSphere; }
    if (!sph || !(sph.radius >= 0)) return false;
    const c = this._shV.copy(sph.center).applyMatrix4(o.matrixWorld);
    const e = o.matrixWorld.elements;
    const r = sph.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
    const t = sun.target.position, s = sun.position;
    let dx = s.x - t.x, dy = s.y - t.y, dz = s.z - t.z;
    const h = Math.hypot(dx, dz);
    if (h < 1e-3) return false;
    const tanAlt = Math.max(0.05, dy / h);
    dx /= h; dz /= h;
    // the shadow runs from the caster away from the sun, as long as its top (above the map's ground plane) can throw it
    const len = Math.min(600, (2 * r + Math.max(0, c.y - t.y)) / tanAlt);
    const px = t.x - c.x, pz = t.z - c.z;
    const along = Math.max(0, Math.min(len, -(px * dx + pz * dz)));
    const qx = px + dx * along, qz = pz + dz * along;
    const half = Math.max(Math.abs(sc.right - sc.left), Math.abs(sc.top - sc.bottom)) * 0.5 * Math.SQRT2;
    return Math.hypot(qx, qz) > half + r + 2;
  }

  /**
   * GPU residency: the vertex and index buffers of a Lake City / Dream mesh that has stayed hidden for a few checks (a
   * story figure outside story mode, a festival or winter set out of season, a parked ride, a resident off duty) are
   * handed back to the driver; three.js uploads them again from the untouched CPU arrays the first frame the mesh is
   * drawn. Programs, materials and textures are never touched (so nothing compiles), a geometry shared with anything
   * visible or outside the city's own group is never released, and right after a boot prewarm (which draws everything
   * once) the hidden ones are released at once. Dream-only: Bungalow Lake City keeps everything resident.
   */
  _residencyScan() {
    const prev = this._res;
    const geos = new Map();
    const outside = new Set();
    const root = this.lc.group || this.group;
    const walk = (o, inside) => {
      if (o === root) inside = true;
      const g = o.geometry;
      if (g && (o.isMesh || o.isPoints || o.isLine)) {
        if (inside && !o.userData.keepResident) {
          let e = geos.get(g);
          if (!e) {
            const p = prev?.get(g);
            geos.set(g, e = { owners: [], hidden: p?.hidden || 0, held: p?.held || 0 });
          }
          e.owners.push(o);
        } else outside.add(g);
      }
      for (const c of o.children) walk(c, inside);
    };
    walk(this.viewer.scene, false);
    for (const g of outside) geos.delete(g);
    this._res = geos;
    let held = 0;
    for (const e of geos.values()) held += e.held;
    this._resStats.tracked = geos.size;
    this._resStats.heldBackMB = +(held / 1048576).toFixed(2);
  }

  _residency() {
    if (!this._speckReady) { this._resWasReady = false; return; }
    const tick = this._resTick++;
    if (!this._resWasReady) this._resSettle = tick + RESIDENCY_SETTLE;
    // what a (boot) prewarm drew and nobody sees goes back at once: on the first frame after it, and again when the plant
    // beds, herds, flocks and figures have had their first updates, which is when they hide what is out of range
    const sweep = !this._resWasReady || tick === this._resSettle;
    this._resWasReady = true;
    // the far cull asks for an immediate pass: what it hides goes back to the driver at once
    const regular = sweep || tick % RESIDENCY_CHECK === 0;
    if (!regular && !this._resKick) return;
    this._resKick = false;
    if (!this._res || sweep || tick - this._resBuilt > RESIDENCY_CHECK * 20) { this._residencyScan(); this._resBuilt = tick; }
    const st = this._resStats;
    const hide = this._hide;
    for (const [g, e] of this._res) {
      let shown = false, far = false;
      for (const o of e.owners) {
        if (hide.size && (hide.get(o)?.bits & HIDE_FAR)) { far = true; continue; }
        let a = o;
        while (a && a.visible) a = a.parent;
        if (!a) { shown = true; break; }
      }
      if (shown) {
        if (e.held) { st.heldBackMB = +(st.heldBackMB - e.held / 1048576).toFixed(2); e.held = 0; }
        e.hidden = 0;
        continue;
      }
      if (!regular && !far) continue; // an extra pass for the far cull must not age anything else faster
      e.hidden = sweep || far ? RESIDENCY_EVICT : e.hidden + 1;
      if (e.hidden !== RESIDENCY_EVICT || e.held) continue; // released once per hidden spell
      let bytes = g.index ? g.index.array.byteLength : 0;
      for (const at of Object.values(g.attributes)) bytes += at.isInterleavedBufferAttribute ? 0 : at.array.byteLength;
      g.dispose();
      e.held = bytes;
      st.releases++;
      st.heldBackMB = +(st.heldBackMB + bytes / 1048576).toFixed(2);
    }
  }

  update(dt, time) {
    const st = this._refreshState(dt, time);
    this._farCull();
    this._speckCull(false);
    this._sectorCull(false);
    const sunCache = this.lc.csm?.sunCache || null;
    if (sunCache !== this._sunCache) {
      if (this._sunCache) { delete this._sunCache.dreamSkipCaster; delete this._sunCache.wholeOnly; }
      if (sunCache) { sunCache.dreamSkipCaster = this._skipCasterFn; sunCache.wholeOnly = true; }
      this._sunCache = sunCache;
    }
    this._residency();
    this.brajSound?.update(this.avatarsVisible);
    for (const m of this._order) {
      if (!m.update || m._dreamFailed) continue;
      try {
        m.update(dt, time, st);
      } catch (err) {
        // One faulty module must never stall the whole world: report once and park it.
        m._dreamFailed = true;
        console.error('[dream-city] module update failed and was parked', err);
      }
    }
  }

  updateLighting(grade, rain) {
    const st = this.state;
    st.grade = grade; st.dark = DARK_GRADES.has(grade); st.rain = rain;
    for (const m of this._order) m.updateLighting?.(grade, rain, st);
  }

  /** Nearest enabled interactable for the [E] context prompt, or null. `pos` is the walker's scene position. */
  contextPrompt(pos) {
    if (!pos) return null;
    const px = pos.x, py = -pos.z, pz = pos.y;
    let best = null;
    let bestScore = Infinity;
    for (const m of this._order) {
      const list = typeof m.interactables === 'function' ? m.interactables() : m.interactables;
      if (!list) continue;
      for (const it of list) {
        if (it.enabled && !it.enabled()) continue;
        const d = Math.hypot(px - it.pos[0], py - it.pos[1]);
        if (d > (it.radius || 2.4) || Math.abs(pz - (it.pos[2] ?? pz)) > 2.6) continue;
        const score = d - (it.priority || 0);
        if (score < bestScore) { best = it; bestScore = score; }
      }
    }
    if (!best) return null;
    return { text: `${best.label} [E]`, action: () => { best.onUse?.(); this.emit('interact', best); } };
  }

  _onKey(e) {
    if (this.lc._disposed || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    if (e.key === 'Escape' && this.cleanCinema) { e.preventDefault(); e.stopPropagation(); this.setCleanCinema(false); return; }
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    let used = true;
    if (k === 'z') this.setCleanCinema(!this.cleanCinema);
    else if (k === 'm') this.setChallengeMode(!this.challengeMode);
    else if (k === 'o') this.setStoryMode(!this.storyMode);
    else if (k === 'x') this.setAvatarsVisible(!this.avatarsVisible);
    else if (k === 'j') this.modules.vehicles?.toggleRide?.('bicycle');
    else if (k === 'u') this.modules.vehicles?.toggleRide?.('golfCart');
    else if (k === 'q') this.modules.ui?.toggleDrawer?.('play');
    // facing a door of the hero home, F stays the engine's open/close key (the photo shutter must not swallow it)
    else if (k === 'f' && this.challengeMode && !(this.viewer.mode === 'walk' && this.viewer.openings?.target)) this.modules.gameplay?.takePhoto?.();
    else if (k >= '1' && k <= '4' && !this.lc.isInteractiveActive?.()) this.modules.ui?.toggleDrawer?.(['play', 'atmosphere', 'homes', 'cinema'][Number(k) - 1]);
    else if (k === 'tab') this.modules.ui?.toggleDrawer?.();
    else used = this.modules.cinema?.onKey?.(e) || false;
    if (used) { e.preventDefault(); e.stopPropagation(); }
  }

  setPrewarmVisible(on) {
    for (const m of this._order) m.setPrewarmVisible?.(on);
  }
  /** The living layers and the village's near detail, for the boot's shadow pass: their shadow shaders are ready before the first walk. */
  prewarmShadows(on) {
    for (const m of this._order) m.prewarmShadows?.(on);
  }

  telemetry() {
    const out = { powerSaver: Boolean(this.powerSaver), graphicsTier: this.graphicsTier, realSurfaces: this.realSurfaces?.telemetry(), interiorLamps: this.interiorLamps?.telemetry(), staticDeindex: this.staticDeindex, gpuResidency: this._resStats, farCull: this._farStats, storyMode: this.storyMode, challengeMode: this.challengeMode, cleanCinema: this.cleanCinema, atmosphere: this.atmosphereId, playerMode: this.playerMode() };
    for (const [name, m] of Object.entries(this.modules)) {
      if (m.telemetry) out[name] = m.telemetry();
    }
    return out;
  }

  dispose() {
    // hand the engine its standard buffers back first, while its shadow and water targets still exist
    if (this.graphicsTier === 'ultra') this.setGraphicsTier('standard', { persist: false });
    for (const [t, evt, fn, opts] of this._listeners) t.removeEventListener(evt, fn, opts);
    this._listeners.length = 0;
    if (this._sunCache) { delete this._sunCache.dreamSkipCaster; delete this._sunCache.wholeOnly; this._sunCache = null; }
    for (const [o, h] of this._hide) o.layers.mask = h.mask;
    this._hide.clear();
    this._speckHidden.clear();
    this._far.length = 0;
    this._speckList.length = 0;
    this._res = null;
    this._events.clear();
    for (const m of [...this._order].reverse()) {
      try { m.dispose?.(); } catch (err) { console.error('[dream-city] dispose failed', err); }
    }
    this._order.length = 0;
    for (const g of this._flatGeo || []) g.dispose();
    this._flatGeo = null;
    this.modules = {};
    this.brajSound?.dispose();
    this.brajSound = null;
    this.realSurfaces?.dispose();
    this.realSurfaces = null;
    this.interiorLamps?.dispose();
    this.interiorLamps = null;
    this._walkProbe?.material.dispose();
    this.walkGeometry?.dispose();
    this.obstacleGeometry?.dispose();
    if (this.powerSaver) this.setPowerSaver(false, { persist: false }); // never leak the cap into the next project
    this.group.removeFromParent();
    this.liveGroup.removeFromParent();
  }
}
