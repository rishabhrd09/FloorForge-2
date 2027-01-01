import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { RANGE, RangeBake, RangeFirs, carveRange, gully, shadeRange } from './dream-mountains.js';

const ring = (rise) => {
  const A = 220, R = 60, n = (A + 1) * (R + 1), base = new Float32Array(n), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let r = 0; r <= R; r++) for (let a = 0; a <= A; a++) { const i = r * (A + 1) + a, t = (a / A) * Math.PI * 2, q = 372 + 700 * (r / R) ** 1.24; pos[i * 3] = Math.cos(t) * q; pos[i * 3 + 2] = -Math.sin(t) * q; base[i] = pos[i * 3 + 1] = rise(q); }
  carveRange(base, pos, nor, col, A, R); return { A, R, n, base, pos, nor, col };
};

test('a gully is bounded, smooth and runs down the slope', () => {
  const e = [0, 0, 0], f = [0, 0, 0]; let along = 0, across = 0;
  for (let i = 0; i < 900; i++) {
    const x = (i % 30) * 0.31, y = Math.floor(i / 30) * 0.29; gully(x, y, 1, 0, e); assert.ok(Math.abs(e[0]) <= 1.0001 && e.every(Number.isFinite)); gully(x + 1e-3, y, 1, 0, f);
    assert.ok(Math.abs(f[0] - e[0]) < 0.02, 'no steps between cells'); across += Math.abs(f[0] - e[0]); gully(x, y + 1e-3, 1, 0, f); along += Math.abs(f[0] - e[0]);
  }
  assert.ok(across > along * 1.5, 'stripes change across the slope more than along it');
});

test('the carved range closes on itself, keeps its foot and gets ribs up high', () => {
  const g = ring((q) => Math.max(0, q - 420) * 0.45), w = g.A + 1;
  for (let r = 0; r <= g.R; r++) for (const c of [0, 1, 2]) assert.ok(Math.abs(g.nor[(r * w) * 3 + c] - g.nor[(r * w + g.A) * 3 + c]) < 0.02, 'no crease where the ring closes');
  for (let a = 0; a < w * 3; a++) assert.equal(g.pos[a * 3 + 1], g.base[a], 'the foot still meets the valley floor');
  let rough = 0; const r = 40; for (let a = 1; a < g.A; a++) rough += Math.abs(g.pos[(r * w + a) * 3 + 1] * 2 - g.pos[(r * w + a - 1) * 3 + 1] - g.pos[(r * w + a + 1) * 3 + 1]);
  assert.ok(rough / g.A > 0.5, 'a plain slope is no longer plain'); assert.ok(g.nor.every(Number.isFinite) && g.col.every((v) => v >= 0 && v <= 1));
});

test('one small texture, baked once, and a shader that finds every hook it needs', () => {
  assert.ok(RANGE.texW * RANGE.texH * 4 * 4 / 3 < 6 * 1024 * 1024); const b = new RangeBake(new THREE.BufferGeometry()), calls = [];
  const r = { domElement: null, autoClear: false, shadowMap: { autoUpdate: true }, getRenderTarget: () => 'before', setRenderTarget: (t) => calls.push(t), render: () => calls.push('render') };
  assert.equal(b.bake(r), true); b.bake(r); assert.deepEqual(calls, [b.target, 'render', 'before']); assert.equal(r.shadowMap.autoUpdate, true); b.dispose();
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; shadeRange(sh, { uRange: { value: null } });
  assert.equal((sh.fragmentShader.match(/texture2D\( ?uRange/g) || []).length, 1, 'one read a pixel');
});

test('firs stand on the slope, below the tree line, in one small geometry', () => {
  const g = ring((q) => Math.max(0, q - 400) * 0.4), f = new RangeFirs({}), n = f.plant(g.pos, g.nor, g.col, g.A, g.R); assert.ok(n > 1500, `${n} firs`);
  assert.ok(f.geometry.index.count / 3 * n < 260000); const e = f.sectors[0].instanceMatrix.array; for (let i = 0; i < f.sectors[0].count; i++) { const h = e[i * 16 + 13]; assert.ok(h > 1 && h < 90); }
  assert.equal(new Set(f.sectors.map((m) => m.material)).size, 1); f.dispose();
});
