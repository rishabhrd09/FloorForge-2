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
import { s2t } from '../lake-city/geo.js';
import { buildDreamGardens } from './gardens.js';
import { buildVrindavan } from './vrindavan.js';
import { buildLivingMahals } from './mahals.js';
import { buildCast } from './cast.js';
import { buildStory } from './story.js';
import { buildVehicles } from './vehicles.js';
import { buildGameplay } from './gameplay.js';
import { buildCinema } from './cinema.js';
import { buildDreamUI } from './ui.js';

const DARK_GRADES = new Set(['dusk', 'night', 'aurora']);
const DOWN = new THREE.Vector3(0, -1, 0);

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
    const world = [this.modules.gardens, this.modules.vrindavan, this.modules.mahals].filter(Boolean);
    this.walkGeometry = mergePositionOnly(world.map((m) => m.walkGeometry));
    this.obstacleGeometry = mergePositionOnly(world.map((m) => m.obstacleGeometry));
    this.plants = world.flatMap((m) => m.plants || []);
    const zones = (this.spec.clearZones || []).map((z) => ({ kind: 'obb', cx: z.cx, cy: z.cy, hx: z.hx, hy: z.hy, yaw: z.yaw || 0, pad: 0.2 }));
    this.grassObstacles = [...zones, ...world.flatMap((m) => m.grassObstacles || [])];
    this.worldLightDefs = world.flatMap((m) => m.lightDefs || []);
    // The static draw merge folds direct mesh children only, so it is handed every world module's own group.
    this.staticGroups = [this.group, ...world.map((m) => m.group).filter(Boolean)];
    // The static draw merge keeps a batch index-free only when every source is: the city's own sources are, and one
    // indexed Dream mesh would add a 4-byte index per vertex to the whole batch. Dream's static meshes barely share
    // vertices (flat-shaded masonry), so they are handed over non-indexed.
    const deindex = { meshes: 0, kept: 0, vertsBefore: 0, vertsAfter: 0 };
    const seenGeo = new Set();
    for (const g of this.staticGroups) {
      for (const o of g.children) {
        const geo = o.geometry;
        if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !geo?.index || seenGeo.has(geo)) continue;
        seenGeo.add(geo);
        const dynamic = Object.values(geo.attributes).some((at) => at.isInterleavedBufferAttribute || (at.usage !== undefined && at.usage !== THREE.StaticDrawUsage));
        if (dynamic || o.material?.isShaderMaterial || Object.keys(geo.morphAttributes || {}).length) { deindex.kept++; continue; }
        deindex.vertsBefore += geo.attributes.position.count;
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

  /** Characters, vehicles, gameplay, cinema and UI: after avatars, the scooter and ambient life exist. */
  buildLive() {
    this._add('cast', buildCast, this.liveGroup);
    this._add('story', buildStory, this.liveGroup);
    this._add('vehicles', buildVehicles, this.liveGroup);
    // Vehicles are built after the city's own quantize pass: give their rigid meshes the same compact normals/colours.
    if (this.modules.vehicles?.group) this.liveQuantize = quantizeStaticGeometry([this.modules.vehicles.group]);
    this._add('gameplay', buildGameplay, this.liveGroup);
    this._add('cinema', buildCinema, this.liveGroup);
    this.liveLightDefs = ['cast', 'story', 'vehicles', 'gameplay'].flatMap((k) => this.modules[k]?.lightDefs || []);
  }

  mountUI() {
    this._add('ui', buildDreamUI, this.liveGroup);
    try { if (localStorage.getItem('floorforge.dreamLakeCity.powerSaver') === '1') this.setPowerSaver(true, { persist: false }); } catch { /* private mode */ }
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

  /** A postcard preset flagged `story` switches story mode on (presets never switch it off). */
  onPreset(preset) {
    if (preset?.story) this.setStoryMode(true);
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
      apply('scooter', a.group, !lc.ridingActiva && d2 > (cull.scooter ? 150 : 170) ** 2, true);
    }
    const veg = this.viewer.vegetation?.group;
    const hd2 = cam.x * cam.x + cam.y * cam.y + cam.z * cam.z; // the hero home sits on the plan origin
    apply('plants', veg, hd2 > (cull.plants ? 230 : 250) ** 2, !this.viewer.clay);
  }

  update(dt, time) {
    const st = this._refreshState(dt, time);
    this._farCull();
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

  telemetry() {
    const out = { powerSaver: Boolean(this.powerSaver), staticDeindex: this.staticDeindex, storyMode: this.storyMode, challengeMode: this.challengeMode, cleanCinema: this.cleanCinema, atmosphere: this.atmosphereId, playerMode: this.playerMode() };
    for (const [name, m] of Object.entries(this.modules)) {
      if (m.telemetry) out[name] = m.telemetry();
    }
    return out;
  }

  dispose() {
    for (const [t, evt, fn, opts] of this._listeners) t.removeEventListener(evt, fn, opts);
    this._listeners.length = 0;
    this._events.clear();
    for (const m of [...this._order].reverse()) {
      try { m.dispose?.(); } catch (err) { console.error('[dream-city] dispose failed', err); }
    }
    this._order.length = 0;
    this.modules = {};
    this._walkProbe?.material.dispose();
    this.walkGeometry?.dispose();
    this.obstacleGeometry?.dispose();
    if (this.powerSaver) this.setPowerSaver(false, { persist: false }); // never leak the cap into the next project
    this.group.removeFromParent();
    this.liveGroup.removeFromParent();
  }
}
