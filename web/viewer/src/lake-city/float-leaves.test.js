import assert from 'node:assert/strict';
import test from 'node:test';
import { FloatLeaves } from './float-leaves.js';
const wind = { windDirX: 0.84, windDirZ: 0.54, windStrength: 1, rain: 0 }, lake = (x, y, pad = 0) => (Math.hypot(x, y) < 40 + pad ? { id: 'lago-sereno', waterZ: -1.35 } : null), eye = { x: 0, y: 1, z: 0 };
const run = (f, secs, dt, o = {}) => { for (let t = 0; t < secs; t += dt) f.update(dt, t, eye, { wind, ...o }); return f; };

test('leaves float on the water, drift with the wind and stop at the bank', () => {
  const f = run(new FloatLeaves({ bodyAt: lake }), 2, 1 / 60), a = f.leaves.map((l) => [l.x, l.y]); assert.ok(f.live > 50); run(f, 40, 1 / 60); let dx = 0, dy = 0, n = 0;
  f.leaves.forEach((l, i) => { assert.ok(!l.on || lake(l.x, l.y)); const m = Math.hypot(l.x - a[i][0], l.y - a[i][1]); if (m < 6) { dx += l.x - a[i][0]; dy += l.y - a[i][1]; n++; } });
  assert.ok(n > 25 && dx / n > 0.2 && dy / n < -0.1, `drift ${(dx / n).toFixed(2)}, ${(dy / n).toFixed(2)}`); f.dispose();
});

test('a hull parts them, and the frame rate does not change where they go', () => {
  const at = (dt) => { const f = new FloatLeaves({ bodyAt: lake }); for (let i = 0; i < Math.round(4 / dt); i++) { const t = i * dt; f.update(dt, t, eye, { wind, hull: { x: 0, y: -12 + 5 * t, yaw: 0, speed: 5, halfLength: 3, halfBeam: 0.9 } }); } return f; };
  const f = at(1 / 60), g = at(1 / 30); for (const l of f.leaves) if (l.on && Math.abs(l.y - 8) < 2.9) assert.ok(Math.abs(l.x) > 0.85, 'no leaf under the boat');
  let e = 0; f.leaves.forEach((l, i) => { e = Math.max(e, Math.hypot(l.x - g.leaves[i].x, l.y - g.leaves[i].y)); }); assert.ok(e < 0.35, `apart by ${e.toFixed(2)} m`);
});

test('no leaves on ice or on land', () => { const f = run(new FloatLeaves({ bodyAt: lake }), 1, 1 / 30, { freeze: () => 1 }); assert.equal(f.live, 0); const g = run(new FloatLeaves({ bodyAt: () => null }), 1, 1 / 30); assert.equal(g.live, 0); });

test('after a jump to another view the leaves are there at once, near and far', () => {
  const f = run(new FloatLeaves({ bodyAt: (x, y, pad) => ({ id: 'lago-sereno', waterZ: -1.35 }) }), 1, 1 / 30); f.update(1 / 30, 1, { x: 300, y: 1, z: 80 }, { wind }); f.update(1 / 30, 1, { x: 300, y: 1, z: 80 }, { wind });
  assert.ok(f.live > 90, `${f.live}`); assert.ok(f.leaves.some((l) => Math.hypot(l.x - 300, l.y + 80) < 6));
});
