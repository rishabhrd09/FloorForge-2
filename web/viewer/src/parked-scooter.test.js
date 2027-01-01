import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('./lake-city/activa.js', import.meta.url), 'utf8');
const at = src.indexOf('\n  stepParked(dt) {'), stepParked = new Function(`return { ${src.slice(at, src.indexOf('\n  }\n', at) + 4).trim()} }.stepParked;`)();

const scooter = () => ({ position: { x: 1, y: 0, z: 2 }, yaw: 0, speed: 0, riderActive: false, steps: 0, step(dt) { this.steps++; this.last = dt; } });
const run = (s, n) => { const before = s.steps; for (let i = 0; i < n; i++) stepParked.call(s, 1 / 60); return s.steps - before; };

test('a parked scooter settles at full rate, then checks its ground one frame in six', () => {
  const s = scooter();
  assert.equal(run(s, 110), 110, 'the stand, the lean and the springs come to rest first');
  run(s, 30);
  assert.equal(run(s, 60), 10);
  assert.equal(s.last, 1 / 60, 'each check is an ordinary step');
});

test('moving, turning, rolling or riding it brings back every frame at once', () => {
  for (const change of [(s) => { s.position.x += 0.01; }, (s) => { s.yaw = 0.3; }, (s) => { s.speed = 0.5; }, (s) => { s.riderActive = true; }]) {
    const s = scooter(); run(s, 200); change(s);
    assert.equal(run(s, 60), 60);
  }
});
