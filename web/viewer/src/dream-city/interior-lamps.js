// Dream Lake City — lamp-lit showcase interiors.
//
// The Lake City engine lights a walk-in showcase home with two warm fill lights that follow the camera, so every room
// reads evenly lit. The Dream designs export their own lamp positions (entry.lampAnchors: [u, v, z] in the design's
// frame, room lights first, then exterior lanterns; floorforge/dream_bungalow_kit.py). Inside such a home this drives
// the engine's virtual light defs instead: the lamps nearest the player on the current storey become warm point
// sources with an inverse-square falloff (pools of light, darker corners at dusk), and the first engine fill light
// stays on as a soft room ambience (strong by day, so a day room keeps its window-light character).
// Nothing here creates a GPU light: the defs feed the engine's fixed pool of PointLights (lake-city/index.js
// _updateLightPool), so the light count, and with it every shader program, stays exactly as compiled at boot.
// The pool's size is a quality setting; `lampCount` (how many lamps may be lit at once) can be changed at runtime.
import * as THREE from 'three';
import { s2t } from '../lake-city/geo.js';

const MAX_LAMPS = 6;
const LAMP_COLOR = 0xffb874;          // ~2700 K incandescent
const FILL_DAY = 0xffe6c8, FILL_DUSK = 0xffd2a0;
// per grade: [lamp candela, fill intensity]
const LEVELS = { day: [2.4, 15], overcast: [4.5, 12], golden: [6, 10], sunset: [9, 7], dusk: [12, 4.2], night: [13, 3.2], aurora: [13, 3.2] };

export function createInteriorLamps(viewer) {
  const defs = [];
  for (let i = 0; i < MAX_LAMPS; i++) defs.push({ pos: new THREE.Vector3(), color: LAMP_COLOR, distance: 6.5, decay: 2, intensity: 0, priority: 6.5, dreamLamp: true, key: null });
  const homes = new Map();             // placement id -> { lamps: [{ p: Vector3, floor }] } (built on the first visit)
  const pick = new Int32Array(MAX_LAMPS);
  const lastPick = new Int32Array(MAX_LAMPS).fill(-1);
  const lastFocus = new THREE.Vector3(1e9, 1e9, 1e9);
  let lampCount = 4, lit = false, lastHome = null, lastFloor = -1, lastGrade = '';
  const stats = { home: null, floor: -1, lamps: 0, anchors: 0, hidden: 0 };
  // Lamps have no shadows, so a lamp behind a wall would light this room through it. Each lamp of the storey is
  // tested once per ~0.6 m of player movement with one ray against the walk surfaces (walker.sees); a lamp the
  // player cannot see (another room, behind a partition) is not lit. Lamps beyond REACH are skipped without a ray.
  const REACH2 = 11 * 11, _eye = new THREE.Vector3(), _to = new THREE.Vector3(), visFocus = new THREE.Vector3(1e9, 1e9, 1e9);
  let visHome = null, visFloor = -1;
  function refreshVisibility(home, pl, floorIdx, focus) {
    if (visHome === pl.id && visFloor === floorIdx && visFocus.distanceToSquared(focus) < 0.36) return false;
    visHome = pl.id; visFloor = floorIdx; visFocus.copy(focus);
    const w = viewer.walker;
    let hidden = 0;
    _eye.copy(focus);
    for (let i = 0; i < home.lamps.length; i++) {
      const L = home.lamps[i];
      if (L.floor !== floorIdx) { home.vis[i] = 0; continue; }
      const d2 = (L.p.x - focus.x) ** 2 + (L.p.z - focus.z) ** 2;
      if (d2 > REACH2) { home.vis[i] = 0; hidden++; continue; }
      if (!w?.sees) { home.vis[i] = 1; continue; }
      // aim a little short of the lamp (its shade or the ceiling it hangs from must not count as a wall)
      _to.copy(L.p).sub(_eye); const len = _to.length();
      _to.multiplyScalar(Math.max(0, len - 0.45) / (len || 1)).add(_eye);
      const v = w.sees(_eye, _to, 0.1) ? 1 : 0;
      home.vis[i] = v; if (!v) hidden++;
    }
    stats.hidden = hidden;
    return true;
  }

  function homeOf(pl) {
    let h = homes.get(pl.id);
    if (h) return h;
    const list = pl.entry?.lampAnchors || [];
    const wf = [...(pl.walkFloors || [])].sort((a, b) => a.floor - b.floor);
    const [u0, v0, u1, v1] = pl.coreBounds || [-1e9, -1e9, 1e9, 1e9];
    const lamps = [];
    for (const a of list) {
      const [u, v, z] = a;
      // exterior lanterns light gardens, not rooms (there are no shadows to stop them at the wall)
      if (u < u0 - 0.2 || u > u1 + 0.2 || v < v0 - 0.2 || v > v1 + 0.2) continue;
      // storey: above that floor's walk level, up to just past the next one (a pendant hangs from the ceiling there)
      let floor = -1;
      for (let i = 0; i < wf.length; i++) {
        const lo = wf[i].pos[2], hi = wf[i + 1] ? wf[i + 1].pos[2] + 0.1 : 1e9;
        if (z > lo && z <= hi) { floor = wf[i].floor; break; }
      }
      if (floor < 0) continue;
      const nextZ = wf.find((f) => f.floor === floor + 1)?.pos[2];
      // a ceiling-mounted anchor glows from its shade, a little below the ceiling
      const zl = nextZ !== undefined && z > nextZ - 0.45 ? z - 0.42 : z;
      const x = pl.cx + u * pl.cosY - v * pl.sinY, y = pl.cy + u * pl.sinY + v * pl.cosY;
      lamps.push({ p: s2t(x, y, pl.zGround + zl), floor });
    }
    h = { lamps, vis: new Uint8Array(lamps.length).fill(1) };
    homes.set(pl.id, h);
    return h;
  }

  let orig = null;                     // the engine fill's own colour / reach, restored when we hand it back
  function off(fills) {
    let was = false;
    if (orig && fills) { fills[0].color = orig.color; fills[0].distance = orig.distance; }
    for (const d of defs) { if (d.intensity > 0) was = true; d.intensity = 0; }
    lit = false; lastHome = null; lastFloor = -1; lastPick.fill(-1); visHome = null;
    stats.home = null; stats.floor = -1; stats.lamps = 0;
    return was;
  }

  /**
   * Called from LakeCityController._syncShowcaseWalkIn. Returns null when it does not handle this home (the engine's
   * own two fill lights then work as before), else whether the light pool must be re-assigned now.
   */
  function sync(inside, focus, fills) {
    const pl = inside?.placement;
    if (!pl || inside.floorIdx >= 2 || !pl.entry?.lampAnchors?.length) { off(fills); return null; }
    const home = homeOf(pl);
    if (!home.lamps.length) { off(fills); return null; }
    orig ||= { color: fills[0].color, distance: fills[0].distance };
    const grade = viewer.gradeName || 'day';
    const [cd, fillI] = LEVELS[grade] || LEVELS.day;
    const dark = grade === 'dusk' || grade === 'night' || grade === 'aurora' || grade === 'sunset';
    // the K nearest lamps of this storey (insertion into a tiny sorted list: no allocation)
    const n = Math.min(lampCount, MAX_LAMPS);
    refreshVisibility(home, pl, inside.floorIdx, focus);
    let k = 0;
    const dist = _dist;
    for (let i = 0; i < home.lamps.length; i++) {
      const L = home.lamps[i];
      if (L.floor !== inside.floorIdx || !home.vis[i]) continue;
      const d = (L.p.x - focus.x) ** 2 + (L.p.z - focus.z) ** 2 + 0.3 * (L.p.y - focus.y) ** 2;
      let j = Math.min(k, n);
      if (j === n && d >= dist[n - 1]) continue;
      if (j === n) j--;
      while (j > 0 && dist[j - 1] > d) { dist[j] = dist[j - 1]; pick[j] = pick[j - 1]; j--; }
      dist[j] = d; pick[j] = i;
      if (k < n) k++;
    }
    let changed = !lit || lastHome !== pl.id || lastFloor !== inside.floorIdx || grade !== lastGrade;
    for (let i = 0; i < MAX_LAMPS; i++) {
      const d = defs[i];
      if (i < k) {
        const L = home.lamps[pick[i]];
        if (lastPick[i] !== pick[i]) { changed = true; lastPick[i] = pick[i]; }
        d.pos.copy(L.p); d.key = L; // the lamp itself, not this def, is what holds a light (light-fade.js)
        // the farther of the lit lamps are dimmer, so the pool hand-over between rooms is soft
        d.intensity = cd * (i < 2 ? 1 : 0.8);
      } else {
        if (d.intensity > 0) changed = true;
        d.intensity = 0; lastPick[i] = -1;
      }
    }
    // room ambience: the first engine fill, high under the ceiling over the player; the second is not needed
    const floorY = pl.zGround + (inside.floorIdx === 0 ? 0.6 : 3.9);
    fills[0].pos.set(focus.x, Math.max(focus.y + 0.9, floorY + 2.55), focus.z);
    fills[0].intensity = fillI;
    fills[0].color = dark ? FILL_DUSK : FILL_DAY;
    fills[0].distance = dark ? 9 : 18;
    fills[1].intensity = 0;
    if (lastFocus.distanceToSquared(focus) > 2.25) { lastFocus.copy(focus); changed = true; }
    lit = true; lastHome = pl.id; lastFloor = inside.floorIdx; lastGrade = grade;
    stats.home = pl.id; stats.floor = inside.floorIdx; stats.lamps = k; stats.anchors = home.lamps.length;
    return changed;
  }
  const _dist = new Float64Array(MAX_LAMPS);

  return {
    defs,
    sync,
    get lampCount() { return lampCount; },
    set lampCount(n) { lampCount = Math.max(1, Math.min(MAX_LAMPS, n | 0)); lastPick.fill(-1); },
    telemetry: () => ({ ...stats, lampCount }),
    dispose() { off(null); homes.clear(); },
  };
}
