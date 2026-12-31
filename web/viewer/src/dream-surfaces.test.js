// Dream Lake City — the surfaces a visitor stands next to: tree bark and the villas' stone floors.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DL_SOLID as S } from './dream-city/veg-atlas.js';
import { buildDreamSpecies } from './dream-city/veg-species.js';
import { makeDreamLeafMaterial } from './dream-city/veg-material.js';
import { createRealSurfaces } from './dream-city/real-surfaces.js';

const compile = (m) => { const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s, null); return s; };

test('the bark of a thick trunk turns over at a corner of the stem: no side of it is a smear', () => {
  for (const name of ['tree_shade', 'neem', 'weeping_willow', 'sakura_blossom', 'alpine_fir']) {
    let seen = 0, flat = 0, stuck = 0;
    for (const g of Object.values(buildDreamSpecies(name, 7).parts)) {
      const uv = g.attributes.uv, p = g.attributes.position, ix = g.index;
      for (let k = 0; k < ix.count; k += 3) {
        const v = [0, 1, 2].map((j) => ix.getX(k + j));
        const U = v.map((i) => (uv.getX(i) - S.u0) / S.su), V = v.map((i) => (uv.getY(i) - S.v0) / S.sv);
        // the wood only: inside the bark cell, below its white snow rows
        if (Math.min(...U, ...V) < 0 || Math.max(...U) > 1 || Math.max(...V) > 0.9) continue;
        const [a, b, c] = v.map((i) => new THREE.Vector3().fromBufferAttribute(p, i));
        const long = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
        if (b.sub(a).cross(c.sub(a)).length() < 1e-6) continue;
        seen++;
        if (Math.max(...U) - Math.min(...U) < 1e-3) flat++;
        // half the bark cell is 1.6 m of stem: a long piece must show at least a quarter of its own length
        if (long > 0.15 && (Math.max(...V) - Math.min(...V)) * 2 * 1.6 < long * 0.25) stuck++;
      }
    }
    assert.ok(seen > 100, `${name}: ${seen} pieces of bark`);
    assert.equal(flat, 0, `${name}: ${flat} of ${seen} pieces show one column of the bark across their whole width`);
    assert.equal(stuck, 0, `${name}: ${stuck} of ${seen} pieces show one line of the bark along their whole height`);
  }
});

test('close bark takes no derivative inside its branch and leaves the material one program', () => {
  const u = Object.fromEntries(['ffTime', 'ffWind', 'ffWindDir', 'ffRain', 'ffSunDir', 'ffSunColor', 'ffWinterFrost'].map((k) => [k, { value: 0 }]));
  const a = makeDreamLeafMaterial(u, null), b = makeDreamLeafMaterial(u, null);
  assert.equal(a.customProgramCacheKey(), b.customProgramCacheKey());
  const f = compile(a).fragmentShader;
  const branches = [...f.matchAll(/if \(_bark > 0\.01\) \{([\s\S]*?)\n  \}/g)].map((m) => m[1]);
  assert.equal(branches.length, 2, 'colour and relief');
  for (const s of branches) assert.doesNotMatch(s, /dFd[xy]|fwidth|texture2D/, 'undefined there on Metal and on some phones');
});

test('villa floors are stone slabs; walls, other houses and the materials given back are untouched', () => {
  const root = new THREE.Group(), map = new THREE.Texture(), mats = {};
  for (const n of ['vlc-villas-stucco', 'vlc-merged-villas-limestone+villas-jaisalmer', 'vlc-town-plaster', 'vlc-villas-paver']) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ map })); m.name = n; root.add(m); mats[n] = m.material;
  }
  const before = Object.values(mats).map((m) => m.onBeforeCompile);
  const rs = createRealSurfaces({ lc: { spec: { bounds: [0, 0, 10, 10] } } });
  rs.apply([root]);
  assert.equal(rs.classOf(mats['vlc-villas-stucco']), 'villa');
  assert.equal(rs.classOf(mats['vlc-merged-villas-limestone+villas-jaisalmer']), 'villaFloor');
  const k = Object.fromEntries(Object.entries(mats).map(([n, m]) => [n, compile(m).uniforms.uDrK3.value.z]));
  // units of the wall texture per slab: 2.6 m and 2 m a tile, both 0.8 m a slab
  assert.ok(Math.abs(2.6 / -k['vlc-villas-stucco'] - 0.8) < 0.01, `${k['vlc-villas-stucco']}`);
  assert.ok(Math.abs(2 / -k['vlc-merged-villas-limestone+villas-jaisalmer'] - 0.8) < 0.01);
  assert.ok(k['vlc-town-plaster'] >= 0 && k['vlc-villas-paver'] >= 0, 'no slabs elsewhere');
  rs.dispose();
  assert.deepEqual(Object.values(mats).map((m) => m.onBeforeCompile), before);
});

test('the ghat diyas float on open water, off the stone steps', async () => {
  const { ghatDiyas } = await import('./lake-city/water.js');
  const { default: fs } = await import('node:fs');
  const world = JSON.parse(fs.readFileSync(new URL('../../../examples/gallery/dream-lake-city/scene.json', import.meta.url))).lakeCityWorld;
  const g = world.dream.vrindavan.ghat, poly = world.extendedLakes.find((l) => l.id === 'lago-brienz-bhojtal').polygon;
  const inside = (x, y) => { let k = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a) k = !k; } return k; };
  const at = ghatDiyas(g);
  assert.equal(at.length, 22);
  for (const [x, y] of at) {
    assert.ok(inside(x, y), `${x.toFixed(1)}, ${y.toFixed(1)} is on land`);
    assert.ok((x - g.center[0]) * Math.cos(g.yaw) + (y - g.center[1]) * Math.sin(g.yaw) > g.waterLen + 1, 'clear of the steps');
  }
  for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) > 0.4, 'no two in one place');
});

test('a waiting sun shadow is drawn with the whole scene on, never by a pass that hides the leaves', async () => {
  const { SunShadowCache } = await import('./lake-city/sun-shadow-cache.js');
  const drawn = [], sun = {}, sm = { autoUpdate: false, needsUpdate: false, render() { drawn.push('three'); } };
  const c = new SunShadowCache({ renderer: { getContext() {}, capabilities: { isWebGL2: true }, shadowMap: sm }, env: { sun } });
  c._full = () => drawn.push('sun'); c.install();
  c.wholeOnly = true; c.request('full', 0);
  sm.partialScene = true; sm.render([sun], {}, {}); sm.render([sun], {}, {});
  assert.deepEqual(drawn, [], 'the near cascade and the mirror leave it waiting');
  sm.partialScene = false; sm.render([sun], {}, {});
  assert.deepEqual(drawn, ['sun']);
  delete c.wholeOnly; c.request('full', 1); sm.partialScene = true; sm.render([sun], {}, {});
  assert.deepEqual(drawn, ['sun', 'sun'], 'every other world keeps its order');
});

test('the sakura tramway is two meshes from afar and itself again from near, with nothing lost or left behind', async () => {
  const { buildSakuraTram } = await import('./lake-city/tram.js');
  const { buildTramFar } = await import('./dream-city/vehicles.js');
  const trackPoints = [[-60, 40], [-20, 34], [0, 33], [30, 36], [70, 44]];
  const tram = buildSakuraTram({}, { districts: { sakuraTram: { enabled: true, trackPoints, stationPos: [0, 30], stationZ: 1.4 } } }, { landHeight: () => 1.4 });
  const own = [...tram.group.children.filter((o) => o.isMesh), ...tram.carGroup.children];
  const cam = new THREE.PerspectiveCamera(50, 1.6);
  const far = buildTramFar(tram, trackPoints, { value: new THREE.Vector2(1, 1) }, { value: new THREE.Vector2(1, 1) });
  const seen = () => { let n = 0; tram.group.traverseVisible((o) => { if (o.isMesh) n++; }); return n; };
  const tris = (o) => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  const at = (x, y) => { cam.position.set(x, 3, -y); far.update(cam, 1); return seen(); };
  assert.equal(at(0, 28), own.length, 'near: the real tram');
  const glass = own.filter((o) => o.material.transparent);
  assert.equal(at(0, -60), 2 + glass.length, 'far: track, railcar and the glass of the booth');
  const solid = own.filter((o) => !o.material.transparent);
  assert.equal(tris(far.track.mesh) + tris(far.wagon.mesh), solid.reduce((n, o) => n + tris(o), 0), 'no part is left out');
  const box = (F, parts) => { const a = new THREE.Box3().setFromObject(F.mesh, true), b = new THREE.Box3(); for (const o of parts) b.expandByObject(o, true); return a.min.distanceTo(b.min) + a.max.distanceTo(b.max); };
  assert.ok(box(far.track, far.track.parts) < 1e-3 && box(far.wagon, far.wagon.parts) < 1e-3, 'in the same place');
  assert.equal(at(0, -30), seen(), 'no flicker between the two limits');
  far.dispose();
  assert.equal(seen(), own.length, 'dispose brings the real parts back and takes its own away');
  tram.dispose();
});

test('after a boot prewarm, what the modules hide in their first frames leaves the graphics card before play, not 90 frames in', async () => {
  const { DreamCity } = await import('./dream-city/index.js');
  const scene = new THREE.Scene(), group = new THREE.Group(); scene.add(group);
  const mesh = (visible) => { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); m.visible = visible; m.freed = 0; m.geometry.addEventListener('dispose', () => m.freed++); group.add(m); return m; };
  const off = mesh(false), herd = mesh(true), seen = mesh(true);
  const d = Object.assign(Object.create(DreamCity.prototype), { viewer: { scene }, group, lc: { group }, _hide: new Map(), _speckReady: false, _res: null, _resTick: 0, _resBuilt: 0, _resWasReady: false, _resKick: false, _resSettle: -1, _resStats: { tracked: 0, releases: 0, heldBackMB: 0 } });
  d._residency(); d._speckReady = true;
  d._residency(); assert.deepEqual([off.freed, herd.freed], [1, 0], 'first frame: only what was already hidden');
  herd.visible = false;                                       // its module's first update
  for (let i = 0; i < 20; i++) d._residency();
  assert.deepEqual([off.freed, herd.freed, seen.freed], [1, 1, 0]);
  seen.visible = false;                                       // later on, in play, a hidden thing waits its three checks
  for (let i = 0; i < 25; i++) d._residency();
  assert.equal(seen.freed, 0);
  for (let i = 0; i < 90; i++) d._residency();
  assert.equal(seen.freed, 1);
});
