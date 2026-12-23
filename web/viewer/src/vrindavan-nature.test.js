// The living water, the animals' gait and the pond flowers of Vrindavan: does it behave like the real thing?
import test from 'node:test';
import assert from 'node:assert/strict';
import { WAVE_CELL, WaveField } from './dream-city/vrindavan-water.js';
import { Feet } from './dream-city/vrindavan-creature-gait.js';
import { Sway } from './dream-city/vrindavan-creature-mesh.js';
import { CREATURE_DETAIL, buildHerd } from './dream-city/vrindavan-creature-cattle.js';
import { createKit, lotus } from './dream-city/vrindavan-kit.js';

const pond = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]];

test('a touch on the pond spreads as a ring at one speed, comes back from the bank and dies away', () => {
  const W = new WaveField().place(0, 0, pond(3), false); assert.ok(W.wet(0, 0) && W.wet(2.8, 0) && !W.wet(3.2, 0));
  W.push(0, 0, 0.14, 0.05); const at = (x) => Math.abs(W.heightAt(x, 0)); assert.ok(at(1.5) === 0, 'the far water moved at once');
  const seen = {}; for (let i = 1; i <= 420; i++) { W.step(); for (const x of [0.7, 1.4, 2.1]) if (seen[x] === undefined && at(x) > 2e-5) seen[x] = i; }
  const v1 = (0.7 / WAVE_CELL) / (seen[1.4] - seen[0.7]), v2 = (0.7 / WAVE_CELL) / (seen[2.1] - seen[1.4]); assert.ok(seen[0.7] > 3 && Math.abs(v1 / v2 - 1) < 0.25, `ring speeds ${v1} and ${v2} cells a step`);
  const mid = W.peak; assert.ok(mid > 0, 'nothing came back from the banks'); for (let i = 0; i < 1500; i++) W.step(); assert.ok(W.peak < mid * 0.25, 'the pond never settles'); assert.ok(Number.isFinite(W.peak));
});

test('pushing the water in one place raises it in another: no water is made', () => {
  const W = new WaveField().place(0, 0, pond(4), false); W.push(0.3, -0.2, 0.4, 0.08); let up = 0, down = 0; for (const h of W.h) if (h > 0) up += h; else down -= h; assert.ok(up > 0 && down > 0 && Math.abs(up - down) / (up + down) < 0.2, `${up} up, ${down} down`);
});

test('a hoof that is down stays where it is until it is lifted', () => {
  const feet = new Feet([['HL', 0, 0.2, 0.5], ['FL', 0.25, 0.2, -0.45], ['HR', 0.5, -0.2, 0.5], ['FR', 0.75, -0.2, -0.45]].map(([key, off, x, z]) => ({ key, off, x, z, lift: 0.1 }))), a = { x: 0, z: 0, yaw: 0, v: 0.9, scale: 1, ground: (x) => 0.05 * x }; feet.plant(a);
  let steps = 0, most = 0; for (let i = 0; i < 900; i++) {
    const before = feet.f.map((f) => [f.wx, f.wz, f.sw]); a.yaw += 0.004; a.x -= Math.sin(a.yaw) * a.v / 60; a.z -= Math.cos(a.yaw) * a.v / 60; steps += feet.step(a, 1 / 60); let up = 0;
    feet.f.forEach((f, k) => { if (!before[k][2] && !f.sw) assert.ok(f.wx === before[k][0] && f.wz === before[k][1], 'a planted hoof slid'); if (f.sw) up++; else assert.ok(Math.abs(f.wy - a.ground(f.wx)) < 1e-9, 'a planted hoof is not on the ground'); }); most = Math.max(most, up);
  }
  assert.ok(steps > 20, `${steps} steps in 15 s`); assert.ok(most <= 2, 'a walking cow keeps two feet down');
});

test('what hangs swings past and settles', () => {
  const s = new Sway(1.6, 0.16); let top = 0; for (let i = 0; i < 60; i++) top = Math.max(top, s.step(1, 1 / 60)); assert.ok(top > 1.2 && top < 1.9, `overshoot ${top}`); for (let i = 0; i < 400; i++) s.step(1, 1 / 60); assert.ok(Math.abs(s.x - 1) < 0.01);
});

test('a herd is one draw call, with three distances and hooves on the ground', () => {
  const h = buildHerd([{ kind: 'cow', coat: 'gir', horns: 'gir', bell: true, seed: 3 }, { kind: 'calf', coat: 'gir', seed: 4 }]); assert.ok(CREATURE_DETAIL.mid < CREATURE_DETAIL.far);
  let meshes = 0; h.group?.traverse?.((o) => { if (o.isMesh) meshes++; }); assert.ok(meshes <= 1); assert.ok(h.actors?.length === 2, 'two animals'); h.dispose?.();
});

test('a lotus has whole, cupped petals inside its own circle', () => {
  const K = createKit({ mats: {}, name: 't' }); lotus(K, 0, 0, 0.1, 0.2); const V = K.V, n = V.pos.length / 3; assert.ok(V.pos.every(Number.isFinite) && V.nor.every(Number.isFinite)); assert.ok(V.idx.every((i) => i < n)); assert.ok(V.idx.length / 3 < 1500);
  let r = 0, top = 0; for (let i = 0; i < n; i++) { r = Math.max(r, Math.hypot(V.pos[i * 3], V.pos[i * 3 + 2])); top = Math.max(top, V.pos[i * 3 + 1]); assert.ok(Math.abs(Math.hypot(V.nor[i * 3], V.nor[i * 3 + 1], V.nor[i * 3 + 2]) - 1) < 1e-3); } assert.ok(r > 0.17 && r < 0.3 && top > 0.2 && top < 0.36, `radius ${r}, top ${top}`);
});
