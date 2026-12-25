// Gokul · Vrindavan & Kansa Mahal — Shri Krishna's World (opt-in: scene.lakeCityWorld.krishnaWorld.enabled).
//
// KrishnaWorld is a sibling of DreamCity on the same engine: it inherits the module contract, the culling, the graphics
// tiers, travel and cameras (see dream-city/index.js) and brings its own land (terrain.js), realms and interface:
//   gokul      dream-city/gokul.js (Nand Bhavan and the village) + khamba.js (84 pillars, the churning court, the ponds)
//   vrindavan  dream-city/vrindavan.js (mandir, kund, ghat, groves) + gyan.js (the falls and the lotus fountains)
//   mathura    mathura.js (fortress, bridge, Darbar, Karagar, the hidden passage and its river gate)
//   dwarka     dwarka.js (the golden city by the sea)
//   river      river.js (the open sea, wooden naukas, lamps on the water)
// The city's own layers are inert stand-ins (stubs.js). Nothing here runs for any other sample.
import * as THREE from 'three';
import { DreamCity } from '../dream-city/index.js';
import { buildGokul } from '../dream-city/gokul.js';
import { buildVrindavan } from '../dream-city/vrindavan.js';
import { createBrajMaterials } from '../dream-city/vrindavan-kit.js';
import { createBrajSound } from '../dream-city/vrindavan-sound.js';
import { buildNature } from '../dream-city/vrindavan-nature.js';
import { buildFlora } from '../dream-city/vrindavan-flora.js';
import { buildLens } from '../dream-city/vrindavan-lens.js';
import { guardFinite } from '../lake-city/pbr.js';
import { groundColorAt } from './terrain.js';
import { buildKhamba } from './khamba.js';
import { buildGyan } from './gyan.js';
import { buildMathura } from './mathura.js';
import { buildDwarka } from './dwarka.js';
import { buildRiver, dressBoat, pruneCityWater } from './river.js';
import { dressVisitor } from './visitor.js';
import { buildKrishnaLiving } from './living.js';
import { buildTour } from './tour.js';
import { buildKrishnaUI } from './ui.js';

const TRAVEL_KEYS = new Map([['1', 0], ['2', 1], ['3', 2], ['4', 3], ['5', 4], ['6', 5], ['7', 6], ['8', 7], ['9', 8], ['0', 9], ['-', 10]]);
const DROPPED = new Set(['g', 't', 'i', 'k', 'm', 'o', 'j', 'u']);   // city controls that mean nothing here

/** Halls where the carved stone of the kit must not catch the open sky: the Darbar, and everything below the fort. */
function roofedRooms(w) {
  const m = w.mathura, [x, y] = m.center, d = m.darbar.rect, z = m.darbar.floorZ, T = m.tunnel;
  return [{ min: [x + d[0], z - 0.05, -(y + d[3]) + 1], max: [x + d[2], z + m.darbar.h + 0.2, -(y + d[1])], k: 0.5, sun: 0.35 }, { min: [x - 52, m.dungeon.floorZ - 1, -(y + 46)], max: [x + 52, m.z - 0.3, -(y - 46)], k: 0.05, sun: 0 }, { min: [x + T.u - 2, m.dungeon.floorZ - 1, -(y + T.gateV - 0.6)], max: [x + T.u + 2, m.z, -(y + 45)], k: 0.05, sun: 0 }];
}

export class KrishnaWorld extends DreamCity {
  constructor(lc, viewer, spec) {
    super(lc, viewer, spec);
    this.krishna = spec.krishnaWorld;
    this.dream = this._ctx.dream = this.krishna;
    this.group.name = 'krishna-world'; this.liveGroup.name = 'krishna-world-live';
    this.realmId = null; this._realmTick = 0; this._bellIn = 5; this._roofs = roofedRooms(this.krishna);
  }

  /** A postcard brings its own light: the atmosphere of that light comes with it, so the bar, the clock and the world agree. */
  onPreset(p) {
    super.onPreset(p); const g = this.viewer.gradeName;
    if (p?.atmosphere) this.setAtmosphere(p.atmosphere, { quiet: true });      // (some name the very hour they were taken at)
    else if (p?.grade === g && (this._chosen?.grade !== g || this._aimed)) { const id = { day: 'gokul-morning', golden: 'gyan-afternoon', dusk: 'sandhya-aarti', night: 'sharad-purnima' }[g]; if (!id || !this.setAtmosphere(id, { quiet: true })) { this.atmosphereId = null; this._chosen = { grade: g, hour: this.lc.timeOfDay }; } }
    this.modules.living?.cue?.(p?.id); this.modules.ui?.sync?.();
  }

  buildWorld() {
    this._ctx.sampler = this.lc.sampler; this._ctx.shared = this.lc.sharedUniforms;
    this.mats = this._ctx.braj = createBrajMaterials(this.lc.sharedUniforms, { dim: this._roofs }); this.mats.setGrade('day', 0);
    this._add('gokul', buildGokul, this.group);
    this._add('khamba', buildKhamba, this.group);
    this._add('vrindavan', buildVrindavan, this.group);
    this._add('gyan', buildGyan, this.group);
    this._add('mathura', buildMathura, this.group);
    this._add('dwarka', buildDwarka, this.group);
    this._add('river', buildRiver, this.group);
    pruneCityWater(this.lc.water);
    const world = this._order.slice(), P = this.krishna.planting;
    world.push({ plants: (P?.plants || []).map(([species, x, y, scale]) => ({ species, x, y, scale, curated: true })) });
    const g = groundColorAt(this.lc.sampler, this.lc.terrain.mask);
    this._finishWorld(world, { zones: this._meadows(world), groundColor: (x, y) => g(x, y), keep: null, wild: true });
  }

  /** Where the grass carpet grows: every open meadow of the walkable valley, clear of paths, buildings, ponds and banks. */
  _meadows(world) {
    const { spec } = this, s = this.lc.sampler, mask = this.lc.terrain.mask, [x0, y0, x1, y1] = [-250, -228, 124, 128], C = 0.5, nx = Math.ceil((x1 - x0) / C), ny = Math.ceil((y1 - y0) / C), solid = new Uint8Array(nx * ny);
    const fill = (cx, cy, hx, hy, yaw, r) => { const c = Math.cos(yaw), sn = Math.sin(yaw), R = r || Math.hypot(hx, hy); for (let j = Math.max(0, Math.floor((cy - R - y0) / C)); j < Math.min(ny, (cy + R - y0) / C); j++) for (let i = Math.max(0, Math.floor((cx - R - x0) / C)); i < Math.min(nx, (cx + R - x0) / C); i++) { const dx = x0 + (i + 0.5) * C - cx, dy = y0 + (j + 0.5) * C - cy; if (r ? dx * dx + dy * dy < r * r : Math.abs(dx * c + dy * sn) < hx && Math.abs(-dx * sn + dy * c) < hy) solid[j * nx + i] = 1; } };
    for (const o of world.flatMap((m) => m.grassObstacles || [])) if (o.hx > 60 && o.hy > 40) continue; /* the village's outline: its houses, courts and lanes are each on the list */ else if (o.kind === 'circle') fill(o.cx, o.cy, 0, 0, 0, o.r + (o.pad ?? 0.2)); else fill(o.cx, o.cy, o.hx + (o.pad ?? 0.2), o.hy + (o.pad ?? 0.2), o.yaw || 0, 0);
    const w = this.krishna; for (const S of [...(w.gokul.surfaces || []), ...(w.mathura.surfaces || []), ...(w.dwarka.surfaces || [])]) { if (S.base === 'grass') continue; const xs = S.poly.map((p) => p[0]), ys = S.poly.map((p) => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys); fill((a + b) / 2, (c + d) / 2, (b - a) / 2 + 0.2, (d - c) / 2 + 0.2, 0, 0); }
    for (const t of w.talabs) fill(t.center[0], t.center[1], 0, 0, 0, Math.max(t.rx, t.ry) + 2.2);
    const wz = spec.lake.waterZ, openZ = (x, y) => { const i = Math.floor((x - x0) / C), j = Math.floor((y - y0) / C); if (i < 0 || j < 0 || i >= nx || j >= ny || solid[j * nx + i] || mask.at(x, y, 0) > 0.34 || mask.at(x, y, 1) > 0.1 || mask.at(x, y, 3) > 0.3) return NaN; const z = s.landHeight(x, y); return z < wz + 0.62 || z > 16 ? NaN : z; };
    // tiles, so the ground far from any path is not stored: the carpet is grown only within reach of the walkable land
    const zones = [], T = 34; for (let y = y0; y < y1; y += T) for (let x = x0; x < x1; x += T) { const cx = x + T / 2, cy = y + T / 2; if (s.seaDistance(cx, cy) < -T * 0.75 || s.landHeight(cx, cy) > 24) continue; zones.push({ box: [x, y, Math.min(x1, x + T), Math.min(y1, y + T)], h: 1.12, holes: [], lines: [], openZ }); }
    return zones;
  }

  buildLive() {
    this._restoreIndices();
    this._add('living', buildKrishnaLiving, this.liveGroup);
    this._add('flora', buildFlora, this.liveGroup);
    this._add('nature', (ctx) => buildNature(ctx, { lake: true, trees: ctx.dream.planting.plants.map(([species, x, y, scale]) => ({ species, x, y, scale })), cast: () => this.modules.living?.cast }), this.liveGroup);   // water, petals, grass: lc.waterFx
    this._brajSound();
    this._add('tour', buildTour, this.liveGroup);
    this._add('lens', (ctx) => buildLens(ctx, { people: () => (this.modules.living?.enabled ? this.modules.living.cast?.people || [] : []), tour: () => this.modules.tour }), this.liveGroup);
    this.liveLightDefs = ['living', 'tour'].flatMap((k) => this.modules[k]?.lightDefs || []);
    const lc = this.lc, w = this.viewer.walker;
    if (w?.bounds) { w.bounds.min.y = this.krishna.mathura.dungeon.floorZ - 3.5; w.bounds.max.y = 60; }
    dressBoat(this._ctx);
    // the city's scooter, porch lamps and winter controls stay out of this world
    if (lc.activa) { lc.activa.group.visible = false; lc.activa.position?.set?.(900, 0, -900); }
    lc.porchLanternsOn = false; lc._porchSwitchPos?.set?.(900, 0, -900); for (const l of lc._porchLights || []) l.pos.set(900, 0, -900);
    if (this.viewer._lcSolidGroup) this.viewer._lcSolidGroup.visible = false;
    for (const g of [this.group, this.liveGroup, lc.terrain?.group]) guardFinite(g);
  }

  _brajSound() {
    const audio = this.lc.audio, L = this.modules.living; if (!audio?.addEmitters) return;
    audio.addEmitters(this._order.flatMap((m) => m.sounds || []));
    const player = L?.cast?.people.find((e) => e.p.act === 'flute')?.fig.root.position;
    this.brajSound = createBrajSound(audio, { flute: player ? [player.x, player.y + 1.5, player.z] : null });
    this.on('peacock-call', (e) => this.brajSound?.call(e.pos)); this.on('temple-bell', (e) => this.brajSound?.bell(e.pos));
  }

  mountUI() {
    // the engine's hints name the city's scooter and tram; here there are only feet and a wooden boat
    this.lc._vName = (t) => (typeof t === 'string' ? t.replace(/ · [GT] (Activa|Tram)/g, '').replace(/Mahogany Riva Launch|Mahogany Riva|Wooden Rowboat/g, 'Wooden nauka').replace(/V Avatar/g, 'V Walk') : t);
    this._visitorCloth = (this.lc.avatars || []).flatMap((av) => Object.values(dressVisitor(av) || {}));
    this._add('ui', buildKrishnaUI, this.liveGroup);
    if (typeof window !== 'undefined') { const onKey = (e) => this._onKey(e); window.addEventListener('keydown', onKey, true); this._listeners.push([window, 'keydown', onKey, true]); }
    this.setAtmosphere(this.krishna.defaultAtmosphere, { quiet: true });
  }

  setAvatarsVisible(on) {
    const L = this.modules.living; if (!L || L.enabled === Boolean(on)) return this.avatarsVisible;
    L.setEnabled(on); this.emit('avatars', L.enabled); this.modules.ui?.sync?.(); this.viewer.dirty = true;
    this.viewer.onStatus?.(L.enabled ? 'Avatars on · all four realms are full of life' : 'Avatars off · the four realms to yourself');
    return L.enabled;
  }

  setAtmosphere(id, { quiet = false } = {}) {
    const a = this.krishna.atmospheres.find((x) => x.id === id); if (!a) return false; const { lc, viewer } = this;
    if ((lc.rainTarget > 0.5) !== Boolean(a.rain)) lc.setRain?.(Boolean(a.rain)); this._aim(a.light || null); this._byHand = !quiet;
    if (a.grade === 'overcast') { lc.timeOfDay = a.hour; viewer.setGrade?.('overcast'); } else lc.setTimeOfDay?.(a.hour);
    this.atmosphereId = id; this.mood = a.mood; this.modules.living?.setMood?.(a.mood); this.modules.river?.setMood?.(a.mood);
    lc._continuousClockActive = a.grade !== 'overcast';   // (keep the hour that was chosen, not the nominal hour of the grade)
    lc.updateLighting?.(viewer.gradeName || 'day'); lc.timeOfDay = a.hour; this._chosen = { grade: viewer.gradeName || 'day', hour: a.hour }; this.modules.ui?.sync?.(); if (!quiet) viewer.onStatus?.(`${a.label} · ${a.line}`); viewer.dirty = true; return true;
  }

  /**
   * An atmosphere may set the sun in a quarter of its own and tune the hours about it (`light`: az, the plan azimuth in
   * degrees, 0 east, 90 north; the rest as scene.presentation.lighting). Everything goes back when another one is chosen.
   */
  _aim(light) {
    const { env, data } = this.viewer, P = data?.presentation; if (!light && !this._aimed) return; if (!this._sky) this._sky = { dir: env?.solarDir?.clone?.() || null, lighting: P?.lighting };
    const { dir, lighting } = this._sky, { az = null, clock = {}, ...grades } = light || {}; this._aimed = Boolean(light); this.lc._lastSkyRebuildHour = -9;
    if (dir) { env.solarDir.copy(dir); if (az !== null) { const a = (az * Math.PI) / 180, q = Math.hypot(dir.x, dir.z); env.solarDir.set(Math.cos(a) * q, dir.y, -Math.sin(a) * q); } }
    if (P) { if (!light) P.lighting = lighting; else { P.lighting = { ...lighting, clock: { ...lighting?.clock } }; for (const k in grades) P.lighting[k] = { ...lighting?.[k], ...grades[k] }; for (const h in clock) P.lighting.clock[h] = { ...lighting?.clock?.[h], ...clock[h] }; } }
  }

  /** Golden hour for where one is: in the garden of the falls the sun stands so that it lights Radha and Krishna and the water behind them. */
  get goldenHere() { const g = this.krishna.gyan, c = this.viewer.camera?.position, near = g && c && Math.hypot(c.x - g.center[0], -c.z - g.center[1]) < 48; return near && this.krishna.atmospheres.some((a) => a.id === 'radha-krishna-godhuli') ? 'radha-krishna-godhuli' : 'gyan-afternoon'; }

  /** Fast travel: the walker stands at the stop, looking the way the plan says. A stop may lend its own light, unless one has been chosen by hand; it is given back on leaving. */
  travel(id) {
    const s = this.krishna.fastTravel.find((x) => x.id === id); if (!s) return false;
    this.modules.tour?.stop?.(); this.teleportAvatar(s.pos[0], s.pos[1], { z: s.z ?? null, yaw: s.yaw });
    const L = this._lent; if (s.atmosphere) { if (!this._byHand && this.atmosphereId !== s.atmosphere) { this._lent = { from: this.atmosphereId, to: s.atmosphere }; this.setAtmosphere(s.atmosphere, { quiet: true }); } } else if (L) { this._lent = null; if (L.from && this.atmosphereId === L.to) this.setAtmosphere(L.from, { quiet: true }); }
    this.viewer.onStatus?.(s.label); this.emit('travel', s); return true;
  }

  realmAt(x, y) { let best = null, d0 = 1e9; for (const r of this.krishna.realms) { const d = Math.hypot(x - r.center[0], y - r.center[1]) / r.radius; if (d < d0) { d0 = d; best = r; } } return d0 < 1.35 ? best : null; }

  update(dt, time) {
    this.mats.u.uT.value = time;
    super.update(dt, time); this._shelter(); if (this.mood === 'aarti' && (this._bellIn -= dt) < 0) { this._bellIn = 7 + Math.random() * 9; const p = this.krishna.realms.find((r) => r.id === this.realmId)?.center; if (p && this.realmId !== 'mathura') this.brajSound?.bell([p[0], 6, -p[1]], [392, 440, 523][Math.floor(Math.random() * 3)], 0.07); }
    if ((this._realmTick += dt) > 0.4) { this._realmTick = 0; const v = this.viewer, p = v.mode === 'walk' ? v.walker?.position : this.modules.tour?.playing ? v.camera?.position : v.controls?.target || v.camera?.position, r = p ? this.realmAt(p.x, -p.z) : null;   /* on foot: where one stands; from the air: what one looks at */ if (r && r.id !== this.realmId) { this.realmId = r.id; this.emit('realm', r); } }
  }

  /** No rain falls inside the halls or under the ground: its streaks are hidden while the camera is beneath a roof. */
  _shelter() {
    const c = this.viewer.camera?.position; if (!c) return; if (this._rainFx === undefined) this._rainFx = this.lc.atmosphere?.group?.getObjectByName?.('vlc-rain-streaks') || null; if (!this._rainFx) return;
    const roof = this._roofs.some((b) => c.x > b.min[0] && c.x < b.max[0] && c.y > b.min[1] && c.y < b.max[1] && c.z > b.min[2] && c.z < b.max[2]); if (roof) this._rainFx.layers.disableAll(); else this._rainFx.layers.set(0);
  }

  updateLighting(grade, rain) {
    this.mats?.setGrade(grade, rain); super.updateLighting(grade, rain);
    if (this.atmosphereId && this._chosen?.grade === grade) this.lc.timeOfDay = this._chosen.hour;      // (rain or a new quality level lights the world again: the clock keeps the hour that was chosen)
  }

  _onKey(e) {
    if (this.lc._disposed || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target?.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    const k = e.key.toLowerCase(), tour = this.modules.tour, stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (k === 'escape') { if (tour?.playing) { tour.stop(); stop(); } else if (this.cleanCinema) { this.setCleanCinema(false); stop(); } else if (this.modules.ui?.fallbackFullscreen) { this.modules.ui.setFullscreen(false); stop(); } else if (this.modules.ui?.closeDrawer?.()) stop(); return; }
    if (e.repeat) return;
    if (k === 'x') this.setAvatarsVisible(!this.avatarsVisible);
    else if (k === 'z') this.setCleanCinema(!this.cleanCinema);
    else if (k === 'f') this.modules.ui?.toggleFullscreen?.();
    else if (k === 'l') this.modules.ui?.toggleDrawer?.('mood');
    else if (k === 'n') { if (tour?.playing) tour.stop(); else tour?.start(); }
    else if (k === 'q') this.modules.ui?.toggleDrawer?.('travel');
    else if (TRAVEL_KEYS.has(k) && this.viewer.mode !== 'none') { const s = this.krishna.fastTravel[TRAVEL_KEYS.get(k)]; if (s) this.travel(s.id); }
    else if (k === ' ' && tour?.playing) tour.next();
    else if (!DROPPED.has(k)) return;
    stop();
  }

  telemetry() { return { ...super.telemetry(), realm: this.realmId, atmosphere: this.atmosphereId, land: this.lc.terrain?.telemetry }; }

  dispose() { super.dispose(); for (const m of this._visitorCloth || []) m.geometry.dispose(); this._visitorCloth = null; this.mats?.dispose(); this.mats = null; }
}
