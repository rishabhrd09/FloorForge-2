// Shri Krishna's World and the Vrindavan corner of Dream Lake City: water builders, the walkable ground beneath Kansa
// Mahal, the living cast and its switch, the tour, and the whole world's life from construction to dispose.
import { dressVisitor } from './krishna-world/visitor.js';
import { RealisticAvatar } from './bungalow-live/avatar.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { createBrajMaterials, createKit, lotusFountain } from './dream-city/vrindavan-kit.js';
import { buildSanctuary, gyanFalls } from './dream-city/vrindavan-sanctuary.js';
import { createLivingCast } from './dream-city/vrindavan-avatars.js';
import { VRINDAVAN_LOOKS, COURT_LOOKS } from './dream-city/vrindavan-figures.js';
import { buildMathura } from './krishna-world/mathura.js';
import { buildTour, shotAt } from './krishna-world/tour.js';
import { KrishnaWorld } from './krishna-world/index.js';
import { createJugnu, createPushpa, nikunj } from './krishna-world/nikunj.js';
import { DreamCity } from './dream-city/index.js';
import { LakeCityController } from './lake-city/index.js';

const ROOT = resolve(import.meta.dirname, '../../..'), load = (slug) => JSON.parse(readFileSync(resolve(ROOT, `examples/gallery/${slug}/scene.json`), 'utf8'));
const scene = load('gokul-vrindavan-dwarka'), spec = scene.lakeCityWorld, kw = spec.krishnaWorld, dreamScene = load('dream-lake-city'), dream = dreamScene.lakeCityWorld.dream;
const flat = { landHeight: () => 0, seaDistance: () => 50 }, drawn = (root) => { let n = 0; root.traverseVisible((o) => { if (o.isMesh || o.isPoints || o.isLine) n++; }); return n; };
const finite = (g, label) => { const a = g.attributes.position.array; assert.ok(a.length > 0, `${label} is empty`); assert.ok(a.every(Number.isFinite), `${label} has a broken vertex`); };

function stubViewer(data) {
  const walker = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, pitch: 0, onGround: true, optionalBVHs: [], bounds: new THREE.Box3(new THREE.Vector3(-20, -2, -30), new THREE.Vector3(30, 12, 20)), teleport(p, yaw = 0, pitch = 0) { this.position.copy(p); this.yaw = yaw; this.pitch = pitch; }, update() {} }, mats = new Map();
  return { data, root: new THREE.Group(), context: new THREE.Group(), groundMesh: new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial()), camera: new THREE.PerspectiveCamera(48, 1.6, 0.1, 1500), controls: { maxDistance: 160, enabled: true, target: new THREE.Vector3(), update() {} }, walker, canvas: null, renderer: null, scene: new THREE.Scene(), sun: new THREE.DirectionalLight('#ffffff', 2), gradeName: 'day', mode: 'solid', time: 0, paused: true, dirty: false, synth: null, vegetation: null,
    materials: { get(n) { if (!mats.has(n)) mats.set(n, new THREE.MeshStandardMaterial({ color: '#a06050' })); return mats.get(n); }, loaded: mats }, setGrade(g) { this.gradeName = g; }, setMode(m) { this.mode = m; }, leaveWalk() { this.mode = 'solid'; }, applyVisibility() {}, updateLights() {}, onStatus() {}, onModeChange() {} };
}

test('waterfall and lotus fountain builders make flowing sheets, pools, spray and solid stone', () => {
  const mats = createBrajMaterials(null), K = createKit({ mats, name: 'water-test', seed: 7, sampler: flat }), group = new THREE.Group();
  K.inFrame(0, 0, 0, 0, 1, () => { gyanFalls(K, {}); }); K.inFrame(0, -20, 0, 0, 1, () => { lotusFountain(K, 0, 0, 0, {}); }); const H = K.done(group), names = group.children.map((m) => m.name);
  for (const k of ['falls', 'pools', 'rock', 'spray']) assert.ok(names.some((n) => n.endsWith(k)), `no ${k} mesh: ${names}`); for (const m of group.children) finite(m.geometry, m.name);
  const fall = group.children.find((m) => m.name.endsWith('falls')); fall.geometry.computeBoundingBox(); assert.ok(fall.geometry.boundingBox.max.y - fall.geometry.boundingBox.min.y > 6, 'the great fall is lower than 6 m'); assert.ok(H.obstacleGeometry.attributes.position.count > 0, 'cliffs and basins must be solid'); H.dispose(); mats.dispose?.();
});

test('Krishna Gyan sanctuary of Dream Lake City builds from its spec with sound, seats and sunbeams', () => {
  const g = dream.vrindavan.sanctuary; assert.ok(g, 'dream.vrindavan.sanctuary is missing'); const braj = createBrajMaterials(null), S = buildSanctuary({ lc: {}, viewer: {}, spec: dreamScene.lakeCityWorld, dream, sampler: flat, shared: null, city: null, braj });
  assert.ok(drawn(S.group) > 4); assert.ok(S.sounds.some((s) => s.clip === 'waterfall') && S.sounds.some((s) => s.clip === 'fountain'), 'waterfall and fountain must be heard'); assert.ok(S.walkGeometry && S.obstacleGeometry); S.updateLighting('golden', 0, {}); S.update(0.016, 1, {});
  // the makhan courtyard: its eaves shut the low sun out, so in the golden hour the walls hand the glow on, and only then
  const [bx, by] = dream.vrindavan.living.people.find((p) => p.id === 'bal-krishna').at, near = () => S.lightDefs.filter((d) => Math.hypot(d.pos.x - bx, d.pos.z + by) < 9).reduce((m, d) => Math.max(m, d.intensity), 0);
  S.updateLighting('day', 0, {}); const day = near(); S.updateLighting('golden', 0, {}); assert.ok(near() > 20 && day < 1, `glow by day ${day}, in the golden hour ${near()}`); S.dispose();
});

test('A postcard with an hour of its own is taken at that hour, and the next one gets the usual light back', () => {
  const log = [], viewer = { gradeName: 'day', setGrade: (g) => log.push(g) }, lc = { setTimeOfDay: (h) => log.push(h) }, city = { viewer, lc }, on = (p) => DreamCity.prototype.onPreset.call(city, p), own = dreamScene.lakeCityWorld.presets.filter((p) => p.hour !== undefined);
  assert.deepEqual(own.map((p) => p.id).sort(), ['dream_gokul_living_courtyard', 'dream_lotus_talab'], 'only postcards of Gokul carry an hour'); on(own[0]); assert.deepEqual(log, [own[0].hour]); assert.equal(lc.timeOfDay, own[0].hour);
  on({ grade: 'day' }); on({ grade: 'day' }); assert.deepEqual(log, [own[0].hour, 'day']); viewer.gradeName = 'golden'; on(own[0]); on({ grade: 'golden' }); assert.equal(log.length, 2, 'nothing else touches the light');
});

test('Kansa Mahal: the courts, stair, Karagar, cistern and river passage are one unbroken walk', () => {
  const braj = createBrajMaterials(null), M = buildMathura({ lc: {}, viewer: {}, spec, dream: kw, sampler: flat, shared: null, city: null, braj }), solid = (g) => { const q = g.clone(); q.setIndex(Array.from({ length: q.attributes.position.count }, (_, i) => i)); return new MeshBVH(q); };
  for (const o of M.group.children) o.traverse((m) => { if (m.isMesh) finite(m.geometry, m.name); }); const walk = solid(M.walkGeometry), wall = solid(M.obstacleGeometry), m = kw.mathura, [ox, oy] = m.center, down = new THREE.Vector3(0, -1, 0);
  const floor = (x, y, z) => { const h = walk.raycastFirst(new THREE.Ray(new THREE.Vector3(x, z + 1.2, -y), down), THREE.DoubleSide); return h ? h.point.y : null; };
  const clear = (a, b) => { const p = new THREE.Vector3(a[0], a[2] + 1, -a[1]), q = new THREE.Vector3(b[0], b[2] + 1, -b[1]), d = q.clone().sub(p), l = d.length(), h = wall.raycastFirst(new THREE.Ray(p, d.normalize()), THREE.DoubleSide); return !h || h.distance > l; };
  const T = m.tunnel, S = m.stair, D = m.dungeon, sx = (S.rect[0] + S.rect[2]) / 2, gy = (D.gallery[1] + D.gallery[3]) / 2, cx = D.cistern[0] + 1.6;
  const sill = [0.3, 0.9].map((d) => floor(ox, oy + kw.mathura.gate.v + 2.2 + d, kw.mathura.z)); assert.ok(Math.abs(sill[0] - kw.mathura.z) < 0.01 && Math.abs(sill[1] - kw.mathura.z + 0.15) < 0.01, `Hathi Pol: the sill lies at ${sill}`);      // a step down to the road, not an open edge
  // gate -> outer court -> inner court -> stair -> vestibule -> gallery -> cistern walk -> passage -> river gate
  const route = [[0, m.half[1] + 3.2] /* the outer step: before it lies the royal road, on the ground itself */, [0, 30], [0, 8], [0, S.rect[1] - 1.6], [sx, S.rect[1] - 1.6], [sx, S.rect[3] - 0.4], [sx, gy], [-13, gy], [D.gallery[2] - 1, gy], [cx, gy], [cx, D.cistern[3] - 1.4], [T.u, D.cistern[3] - 1.4], [T.u, T.v1], [T.u, T.v2], [T.u, T.gateV - 1]];
  let z = m.z, low = 9; const seen = []; for (let i = 0; i < route.length - 1; i++) { const a = route[i], b = route[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4)); let prev = null;
    for (let k = 0; k <= n; k++) { const x = ox + a[0] + ((b[0] - a[0]) * k) / n, y = oy + a[1] + ((b[1] - a[1]) * k) / n, f = floor(x, y, z); assert.ok(f !== null, `no floor at ${(x - ox).toFixed(1)}, ${(y - oy).toFixed(1)} (leg ${i})`); assert.ok(Math.abs(f - z) < 0.75, `step of ${(f - z).toFixed(2)} m at ${(x - ox).toFixed(1)}, ${(y - oy).toFixed(1)} (leg ${i})`); z = f; low = Math.min(low, z); const p = [x, y, z]; if (prev) assert.ok(clear(prev, p), `blocked at ${(x - ox).toFixed(1)}, ${(y - oy).toFixed(1)}, z ${z.toFixed(2)} (leg ${i})`); prev = p; } seen.push(z); }
  assert.ok(Math.abs(low - D.floorZ) < 0.1, `the Karagar floor is at ${low}`); assert.ok(Math.abs(z - T.exitZ) < 0.1, `the passage ends at ${z}`); assert.ok(m.z - low >= 5.9);
  // walls of the passage hold the walker in, and nothing of the world above is visible from inside
  const deep = M.group.getObjectByName('kansa-mahal-underground'); assert.ok(deep, 'underground masonry missing'); const shell = new MeshBVH(deep.geometry.clone()), eye = new THREE.Vector3(ox + T.u, D.floorZ + 1.6, -(oy + 40)); let open = 0; for (let i = 0; i < 160; i++) { const a = i * 2.39996, y = 1 - (2 * (i + 0.5)) / 160, r = Math.sqrt(1 - y * y), h = shell.raycastFirst(new THREE.Ray(eye, new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)), THREE.FrontSide); if (!h) open++; } assert.equal(open, 0, `${open} of 160 sight lines leave the passage`);
  assert.ok(M.made.underground(ox + T.u, oy + 40, D.floorZ + 1)); assert.ok(!M.made.underground(ox, oy + 30, m.z + 1.6)); M.dispose();
});

test('the land is cut away beneath Kansa Mahal, so the ground can never show through its halls', () => {
  const holes = kw.land.holes, m = kw.mathura, [ox, oy] = m.center, D = m.dungeon; for (const r of [D.gallery, D.cistern, D.treasury, D.vestibule, m.stair.rect]) assert.ok(holes.some((h) => { const q = h.rect || h; return q[0] <= ox + r[0] && q[1] <= oy + r[1] && q[2] >= ox + r[2] && q[3] >= oy + r[3]; }), `no opening over ${r}`);
});

test('Avatars: the living cast is on by default and costs nothing when it is off', () => {
  for (const [label, data] of [['Krishna’s World', kw.living], ['Dream Lake City', dream.vrindavan.living]]) {
    assert.equal(data.defaultVisible, true, `${label}: avatars must start on`); const cast = createLivingCast(data, { groundAt: (x, y, z) => z ?? 0, looks: { ...VRINDAVAN_LOOKS, ...COURT_LOOKS }, name: 'test-cast' }), root = new THREE.Group(); root.add(cast.group);
    for (const id of ['bal-krishna', 'balram', 'yashoda', 'nand-baba']) assert.ok(data.people.some((p) => p.id === id || p.fig === id), `${label}: ${id} is missing`); assert.ok(cast.herds.length && cast.flocks.length, `${label}: cattle and peacocks are missing`);
    cast.setVisible(true); const eye = new THREE.Vector3(data.people[0].at[0], 1.6, -data.people[0].at[1] + 4); cast.update(0.016, 1, eye, null); assert.ok(drawn(root) > 0, `${label}: nobody is there`); cast.setVisible(false); cast.update(0.016, 1.1, eye, null); assert.equal(drawn(root), 0, `${label}: the switch leaves draw calls behind`); cast.setVisible(true); cast.update(0.016, 1.2, eye, null); assert.ok(drawn(root) > 0); cast.dispose();
  }
});

test('the tour visits all four realms in smooth shots and gives the camera back', () => {
  const log = [], viewer = stubViewer(scene), city = { atmosphereId: 'gokul-morning', modules: {}, emit: (e, p) => log.push([e, p]), setAtmosphere(id) { this.atmosphereId = id; }, setCamera(e, a, f) { viewer.camera.position.set(e[0], e[2], -e[1]); viewer.controls.target.set(a[0], a[2], -a[1]); viewer.camera.fov = f; } };
  const tour = buildTour({ lc: {}, viewer, dream: kw, city }); assert.deepEqual([...new Set(kw.tour.map((s) => s.realm))].sort(), ['dwarka', 'gokul', 'mathura', 'vrindavan']); const home = viewer.camera.position.set(3, 4, 5).clone(); assert.ok(tour.start()); assert.ok(tour.playing); assert.equal(viewer.controls.enabled, false);
  const visited = new Set(); let last = null; for (let i = 0; i < 20000 && tour.playing; i++) { const k = tour.index; tour.update(1 / 30); if (!tour.playing) break; visited.add(tour.index); const p = viewer.camera.position; if (last && k === tour.index) assert.ok(p.distanceTo(last) < 1.2, `the camera jumps inside shot ${k}`); last = p.clone(); }
  assert.equal(visited.size, kw.tour.length); assert.equal(tour.playing, false); assert.ok(viewer.camera.position.distanceTo(home) < 1e-6); assert.equal(viewer.controls.enabled, true); assert.equal(city.atmosphereId, 'gokul-morning'); assert.ok(log.filter(([e, p]) => e === 'tour' && p.playing).length >= kw.tour.length); const s = shotAt(kw.tour[0], 1); assert.deepEqual(s.eye.map((v) => +v.toFixed(6)), kw.tour[0].to.eye);
});

test('Krishna’s World lives and dies cleanly inside the lake engine', () => {
  const viewer = stubViewer(scene), ctrl = new LakeCityController(viewer, spec), w = ctrl.krishna; assert.ok(w instanceof KrishnaWorld); assert.equal(ctrl.dream, w, 'the engine drives it through the same hooks');
  for (const k of ['gokul', 'khamba', 'vrindavan', 'gyan', 'mathura', 'dwarka', 'river', 'living', 'tour']) assert.ok(w.modules[k], `module ${k} did not build`); assert.ok(viewer.walker.optionalBVHs.includes(ctrl.walkBVH)); assert.ok(viewer.walker.bounds.min.y < kw.mathura.dungeon.floorZ - 1);
  assert.equal(w.avatarsVisible, true); assert.equal(w.setAvatarsVisible(false), false); w.update(0.016, 1); assert.equal(drawn(w.modules.living.group), 0); assert.equal(w.setAvatarsVisible(true), true);
  for (const a of kw.atmospheres) { assert.equal(w.setAtmosphere(a.id), true); assert.equal(w.atmosphereId, a.id); assert.equal(ctrl.rainTarget > 0.5, a.rain); w.update(0.016, 2); } assert.equal(w.setAtmosphere('nowhere'), false);
  // the hour one chose stays, though rain easing or a new quality level lights the world again
  w.setAtmosphere('gyan-afternoon'); const hour = ctrl.timeOfDay; assert.equal(hour, kw.atmospheres.find((q) => q.id === 'gyan-afternoon').hour); w.updateLighting(viewer.gradeName, 0); assert.equal(ctrl.timeOfDay, hour);
  // a postcard in golden light brings the golden hour with it, and one in the morning brings the morning back
  for (const [id, a] of [['kw_makhan_courtyard', 'gokul-morning'], ['kw_krishna_gyan', 'radha-krishna-godhuli'], ['kw_dwarka_ghat', 'gyan-afternoon'], ['kw_bansuri', 'neel-sandhya'], ['kw_yamuna_aarti', 'sandhya-aarti'], ['kw_kamal_talab', 'gokul-morning']]) { const p = spec.presets.find((q) => q.id === id); viewer.gradeName = p.grade; w.onPreset(p); assert.equal(w.atmosphereId, a, id); }
  // the river gate: dark from across the river, and the lamp-lit passage itself from near by, never a slab or a hole
  const gate = ['kansa-mahal-underground', 'river-gate-dark'].map((n) => { let o = null; w.modules.mathura.group.traverse((q) => { if (q.name === n) o = q; }); return o; }), at = kw.mathura.tunnel, gx = kw.mathura.center[0] + at.u, gy = kw.mathura.center[1] + at.gateV; assert.ok(gate[0] && gate[1]);
  for (const [eye, deep] of [[[gx, gy + 6], true], [[gx, gy + 160], false]]) { viewer.camera.position.set(eye[0], 2, -eye[1]); w.modules.mathura.update(0.016, 3, null); assert.deepEqual(gate.map((g) => g.visible), [deep, !deep]); }
  // every fast-travel stop has a floor under it, at the height the plan gives
  const down = new THREE.Vector3(0, -1, 0); for (const s of kw.fastTravel) { const z = s.z ?? ctrl.sampler.landHeight(...s.pos), h = ctrl.walkBVH.raycastFirst(new THREE.Ray(new THREE.Vector3(s.pos[0], z + 1.2, -s.pos[1]), down), THREE.DoubleSide); assert.ok(h && Math.abs(h.point.y - z) < 0.9, `${s.id}: floor at ${h?.point.y.toFixed(2)}, plan says ${z.toFixed(2)}`); }
  // everybody who stands has the floor right under the feet: nobody hovers over a courtyard or is sunk in a step
  const under = (x, y, z) => ctrl.walkBVH.raycastFirst(new THREE.Ray(new THREE.Vector3(x, z, -y), down), THREE.DoubleSide)?.point.y ?? null; let stood = 0;
  for (const e of w.modules.living.cast.people) { if (e.p.route || e.p.ride !== undefined || e.p.aux?.seat || e.p.y !== undefined) continue; const y = e.fig.root.position.y, h = under(...e.p.at, y + 1.9) ?? ctrl.sampler.landHeight(...e.p.at); assert.ok(Math.abs(h - y) < 0.06, `${e.id} stands at ${y.toFixed(2)}, the floor is at ${h.toFixed(2)}`); if (e.p.act !== 'splash' && e.p.z !== undefined) assert.ok(Math.abs(e.p.z - y) < 0.13, `${e.id} stands at ${y.toFixed(2)}, the plan says ${e.p.z}`); stood++; } assert.ok(stood > 20, `${stood} standing people`);
  // nothing the static parts drew with outlives the world, the copies the engine made of them included
  const held = new Map(); for (const g of w.staticGroups) for (const o of g.children) if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !held.has(o.geometry)) { held.set(o.geometry, o.name); o.geometry.addEventListener('dispose', () => held.delete(o.geometry)); } assert.ok(held.size > 5);
  for (const p of spec.presets) assert.equal(ctrl.applyPreset(p.id), true); ctrl.dispose(); assert.deepEqual([...held.values()], []); assert.equal(viewer.context.visible, true); assert.equal(viewer.walker.optionalBVHs.length, 0); assert.equal(viewer.camera.far, 1500);
});

test('the visitor walks in a kurta: whole cloth, over the legs in every stride, on the engine\'s own cloth materials', () => {
  for (const preset of ['nathan', 'companion']) {
    const av = new RealisticAvatar(preset), out = dressVisitor(av), g = out.kurta.geometry, P = g.attributes.position, W = g.attributes.skinWeight.array; assert.equal(dressVisitor(av), null, 'dressed twice');
    assert.equal(out.kurta.material, av.meshes['shirt.shirt'].material); assert.equal(out.kurtaTrim.material, av.meshes['shirt.shirtTrim'].material); assert.equal(av.materials.length, new RealisticAvatar(preset).materials.length);
    for (let i = 0; i < P.count; i++) assert.ok(Math.abs(W[i * 4] + W[i * 4 + 1] + W[i * 4 + 2] - 1) < 1e-6);
    const v = new THREE.Vector3(), skinned = (m) => { const Q = m.geometry.attributes.position, S = new Float32Array(Q.count * 3); for (let i = 0; i < Q.count; i++) m.applyBoneTransform(i, v.fromBufferAttribute(Q, i)).toArray(S, i * 3); return S; }, J = av.meshes.joggers.geometry.attributes.position, pos = new THREE.Vector3(); let bare = 0, seen = 0;
    for (let f = 0; f < 60; f++) {
      pos.z -= 1.5 / 30; av.updateLocomotion(1 / 30, { position: pos.clone(), yaw: 0, velocity: { x: 0, y: 0, z: -1.5 } }); if (f < 30 || f % 3) continue; av.group.updateMatrixWorld(true); const K = skinned(out.kurta), L = skinned(av.meshes.joggers);
      let worst = 0; const ix = g.index.array; for (let e = 0; e < ix.length; e += 3) { const a = ix[e], b = ix[e + 1]; const rest = Math.hypot(P.getX(a) - P.getX(b), P.getY(a) - P.getY(b), P.getZ(a) - P.getZ(b)), now = Math.hypot(K[a * 3] - K[b * 3], K[a * 3 + 1] - K[b * 3 + 1], K[a * 3 + 2] - K[b * 3 + 2]); worst = Math.max(worst, now - rest); } assert.ok(worst < 0.06, `${preset}: the cloth is pulled ${(worst * 100).toFixed(1)} cm`);
      // no point of a thigh stands out of the cloth: the nearest kurta vertex on its side of the body lies further out along the leg's own normal
      const N = av.meshes.joggers.geometry.attributes.normal, n = new THREE.Vector3(); for (let i = 0; i < J.count; i += 3) { const y = J.getY(i); if (y < 0.64 || y > 0.94 || N.getZ(i) > -0.6) continue; n.fromBufferAttribute(N, i).normalize(); let best = 9, k0 = -1; for (let k = 0; k < P.count; k++) { if (P.getZ(k) > -0.04) continue; const d = Math.hypot(K[k * 3] - L[i * 3], K[k * 3 + 1] - L[i * 3 + 1]); if (d < best) { best = d; k0 = k; } } if (best > 0.03) continue; seen++; if (K[k0 * 3 + 2] > L[i * 3 + 2]) bare++; }
    }
    assert.ok(seen > 300 && bare === 0, `${preset}: ${bare} of ${seen} points of the thighs stand out of the cloth`);
  }
});

test('F is full screen and L is Time & Light, in the world as on the bar, and typing in a field triggers neither', () => {
  const calls = [], w = { lc: {}, viewer: { mode: 'orbit' }, modules: { ui: { toggleFullscreen: () => calls.push('full'), toggleDrawer: (id) => calls.push(id) } } };
  const key = (k, over = {}) => KrishnaWorld.prototype._onKey.call(w, { key: k, target: null, preventDefault() {}, stopPropagation() { calls.push('.'); }, ...over });
  key('f'); key('L'); key('l', { target: { tagName: 'INPUT' } }); key('f', { metaKey: true }); key('f', { repeat: true }); assert.deepEqual(calls, ['full', '.', 'mood', '.']);
  const ui = readFileSync(new URL('./krishna-world/ui.js', import.meta.url), 'utf8'); for (const t of ["'Full Screen'", "'Time & Light'", "'Golden Hour'", "Toggle full screen during walk, boat or orbit (F)", "B.golden = toggle("]) assert.ok(ui.includes(t), `${t} is gone from the bar`);
  assert.equal(kw.atmospheres.find((a) => a.id === 'gyan-afternoon').grade, 'golden');
});

test('the bansuri has its own golden and blue hour: the sun turns for it, and turns back', () => {
  const dir = new THREE.Vector3(0.8, 0.4, 0.3).normalize(), lighting = { clock: { 20: { exp: 1.3 } }, dusk: { env: 1.3 } }, set = [];
  const w = Object.create(KrishnaWorld.prototype); Object.assign(w, { krishna: kw, modules: {}, atmosphereId: null, emit() {}, teleportAvatar() {}, viewer: { gradeName: 'day', env: { solarDir: dir.clone() }, data: { presentation: { lighting } }, camera: null } }); w.lc = { rainTarget: 0, setTimeOfDay: (h) => set.push([h, w.viewer.env.solarDir.clone(), w.viewer.data.presentation.lighting]) };
  const plan = (v) => ((Math.atan2(-v.z, v.x) * 180) / Math.PI + 360) % 360, light = (id) => kw.atmospheres.find((a) => a.id === id).light;
  w.setAtmosphere('gokul-morning', { quiet: true }); assert.ok(set[0][1].distanceTo(dir) < 1e-9 && set[0][2] === lighting);
  for (const id of ['radha-krishna-godhuli', 'neel-sandhya']) { w.setAtmosphere(id, { quiet: true }); const [, d, L] = set.at(-1); assert.ok(Math.abs(plan(d) - light(id).az) < 1e-6, id); assert.ok(Math.abs(d.y - dir.y) < 1e-9 && L !== lighting && L.clock['20'].exp); }
  assert.deepEqual(lighting, { clock: { 20: { exp: 1.3 } }, dusk: { env: 1.3 } }, 'the world\u2019s own light is never written on');
  w.setAtmosphere('sandhya-aarti', { quiet: true }); assert.ok(set.at(-1)[1].distanceTo(dir) < 1e-9 && set.at(-1)[2] === lighting, 'and everything is put back');
  // the stop at Krishna Gyan lends its light and takes it back, but never against a light chosen by hand
  w.setAtmosphere('gokul-morning', { quiet: true }); w.travel('ft-krishna-gyan'); assert.equal(w.atmosphereId, 'radha-krishna-godhuli'); w.travel('ft-gokul-gate'); assert.equal(w.atmosphereId, 'gokul-morning');
  w.setAtmosphere('sharad-purnima'); w.travel('ft-krishna-gyan'); assert.equal(w.atmosphereId, 'sharad-purnima'); w.travel('ft-gokul-gate'); assert.equal(w.atmosphereId, 'sharad-purnima');
  w.viewer.camera = { position: new THREE.Vector3(kw.gyan.center[0], 3, -kw.gyan.center[1]) }; assert.equal(w.goldenHere, 'radha-krishna-godhuli'); w.viewer.camera.position.x += 200; assert.equal(w.goldenHere, 'gyan-afternoon');
});

test('the arch of flowers frames the two and leaves them room; lamps on stone and water; fireflies only after sunset', () => {
  const mats = createBrajMaterials(null), K = createKit({ mats, name: 'nikunj-test', seed: 5, sampler: flat }), { local, r } = kw.gyan.dais, group = new THREE.Group(); K.inFrame(0, 0, 0, 0, 1, () => nikunj(K, { dais: local, r, fy: -13.2 }));
  assert.ok(K.flames.length > 60, `${K.flames.length} lamps`); assert.ok(K.lights.length === 5 && K.flora.filter((f) => f.species === 'kachnar').length === 5);
  const P = [...K.V.pos], F = K.F.pos; for (const a of [P, F]) for (let i = 0; i < a.length; i += 3) { const x = a[i] - local[0], y = -a[i + 2] - local[1], z = a[i + 1]; assert.ok(Number.isFinite(x + y + z)); if (y > -2 && y < 2 && z > 0.45 && z < 1.75) assert.ok(Math.abs(x) > 1.2 || y > 0.2, `flowers in front of them at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`); }
  const H = K.done(group); for (const m of group.children) finite(m.geometry, m.name); const tris = Object.values(H.tris).reduce((a, b) => a + b, 0); assert.ok(tris < 150000, `${tris} triangles`); H.dispose();
  const J = createJugnu({ at: [0, 0, 0] }), cam = new THREE.Vector3(3, 2, 3); for (const [g, on] of [['day', false], ['overcast', false], ['dusk', true], ['night', true]]) { J.updateLighting(g, 0); J.update(0.016, 1, cam, null); assert.equal(J.mesh.visible, on, g); } J.updateLighting('dusk', 1); J.update(0.016, 1, cam, null); assert.equal(J.mesh.visible, false, 'not in the rain'); J.dispose();
  // petals about the two, by day too: one draw, plain instancing (the geometry packer keeps nothing else), gone from afar and in the rain
  const Q = createPushpa({ at: [0, 0, 0], n: 60 }), at = new THREE.Matrix4(), p = new THREE.Vector3(); assert.ok(Q.mesh.isInstancedMesh && Q.mesh.count === 60 && Object.keys(Q.mesh.geometry.attributes).sort().join() === 'normal,position'); finite(Q.mesh.geometry, 'petal');
  for (let i = 0; i < 60; i++) { Q.mesh.getMatrixAt(i, at); p.setFromMatrixPosition(at); assert.ok(Math.hypot(p.x, p.z) <= 3.2 && p.y === 0); } Q.updateLighting('day', 0); Q.update(0.016, 2, cam); assert.ok(Q.mesh.visible && Q.uniforms.uPT.value === 2); Q.update(0.016, 2, new THREE.Vector3(80, 0, 0)); assert.equal(Q.mesh.visible, false); Q.updateLighting('overcast', 1); Q.update(0.016, 2, cam); assert.equal(Q.mesh.visible, false, 'nor petals in the rain'); Q.dispose();
});
