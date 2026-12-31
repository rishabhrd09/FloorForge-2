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
    let seen = 0, flat = 0;
    for (const g of Object.values(buildDreamSpecies(name, 7).parts)) {
      const uv = g.attributes.uv, p = g.attributes.position, ix = g.index;
      for (let k = 0; k < ix.count; k += 3) {
        const v = [0, 1, 2].map((j) => ix.getX(k + j));
        const U = v.map((i) => (uv.getX(i) - S.u0) / S.su), V = v.map((i) => (uv.getY(i) - S.v0) / S.sv);
        // the wood only: inside the bark cell, below its white snow rows
        if (Math.min(...U, ...V) < 0 || Math.max(...U) > 1 || Math.max(...V) > 0.9) continue;
        const [a, b, c] = v.map((i) => new THREE.Vector3().fromBufferAttribute(p, i));
        if (b.sub(a).cross(c.sub(a)).length() < 1e-6) continue;
        seen++;
        if (Math.max(...U) - Math.min(...U) < 1e-3) flat++;
      }
    }
    assert.ok(seen > 100, `${name}: ${seen} pieces of bark`);
    assert.equal(flat, 0, `${name}: ${flat} of ${seen} pieces show one column of the bark across their whole width`);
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
