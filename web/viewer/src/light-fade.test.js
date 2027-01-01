import test from 'node:test';
import assert from 'node:assert/strict';
import { LampSlots, TopN } from './light-fade.js';

const lamp = (x, intensity = 20) => ({ x, intensity });
const rig = (n = 3, opts) => {
  const lights = Array.from({ length: n }, () => ({ intensity: 0, x: null }));
  const slots = new LampSlots(lights, (l, s) => { l.x = s.x; return s.intensity; }, opts);
  return { lights, slots, at: (x) => lights.filter((l) => l.x === x).reduce((a, l) => a + l.intensity, 0) };
};

test('a slot changes lamps by fading out where it stands, then in at the new place', () => {
  const { lights, slots, at } = rig(2);
  const [a, b, c] = [lamp(1), lamp(2), lamp(3)];
  slots.want([a, b], 2, true);
  assert.deepEqual(lights.map((l) => l.intensity), [20, 20]);
  slots.want([a, c], 2);
  let last = lights.map((l) => ({ ...l })), worst = 0;
  for (let i = 0; i < 90; i++) {
    slots.step(1 / 60);
    lights.forEach((l, k) => {
      if (l.x !== last[k].x) assert.ok(last[k].intensity < 0.5 && l.intensity < 0.5, 'a lit light must never move to another lamp');
      worst = Math.max(worst, Math.abs(l.intensity - last[k].intensity));
    });
    last = lights.map((l) => ({ ...l }));
    assert.equal(at(1), 20, 'a lamp that stays wanted is untouched');
  }
  assert.ok(worst < 20 * 0.06, `largest step ${worst}`);
  assert.equal(at(3), 20);
  assert.equal(at(2), 0);
});

test('fades take the same time at 30, 60 and 120 frames a second', () => {
  const run = (hz) => {
    const { slots, at } = rig(1);
    slots.want([lamp(1)], 1, true);
    slots.want([lamp(2)], 1);
    const marks = [];
    for (let i = 1; i <= hz * 1.5; i++) { slots.step(1 / hz); if (i % (hz / 10) === 0) marks.push(at(1) + at(2)); }
    return marks;
  };
  const ref = run(120);
  for (const hz of [30, 60]) run(hz).forEach((v, i) => assert.ok(Math.abs(v - ref[i]) < 1.2, `${hz} fps at ${i / 10}s: ${v} vs ${ref[i]}`));
});

test('a lamp that goes dark fades; one that dims is followed; bad time steps are ignored', () => {
  const { lights, slots } = rig(1);
  const a = lamp(1);
  slots.want([a], 1, true);
  a.intensity = 10;
  slots.step(NaN); slots.step(-1);
  assert.equal(lights[0].intensity, 20);
  slots.step(1 / 60);
  assert.ok(lights[0].intensity < 20 && lights[0].intensity > 17);
  for (let i = 0; i < 120; i++) slots.step(1 / 60);
  assert.equal(lights[0].intensity, 10);
  slots.want([], 0);
  slots.step(1 / 60);
  assert.ok(lights[0].intensity > 9 && lights[0].intensity < 10);
  for (let i = 0; i < 60; i++) slots.step(1 / 60);
  assert.equal(lights[0].intensity, 0);
});

test('a source that serves many lamps (interior lamps) is one lamp per key', () => {
  const { lights, slots, at } = rig(2);
  const s1 = { ...lamp(1), key: 'hall' }, s2 = { ...lamp(2), key: 'kitchen' };
  slots.want([s1, s2], 2, true);
  // the two sources trade lamps, as they do when the nearer one changes: nothing may move or dim
  Object.assign(s1, { x: 2, key: 'kitchen' }); Object.assign(s2, { x: 1, key: 'hall' });
  slots.want([s1, s2], 2); slots.step(1 / 60);
  assert.equal(at(1), 20); assert.equal(at(2), 20);
  // one source moves on to a lamp in the next room: the old lamp fades where it was
  Object.assign(s1, { x: 9, key: 'bedroom' });
  slots.want([s1, s2], 2); slots.step(1 / 60);
  assert.ok(at(2) > 18 && at(2) < 20, 'the kitchen lamp fades in place'); assert.equal(at(9), 0);
  for (let i = 0; i < 90; i++) slots.step(1 / 60);
  assert.equal(at(9), 20); assert.equal(at(2), 0);
  assert.equal(lights.length, 2);
});

test('a room probe borrows the lights and gives them back mid-fade', () => {
  const { lights, slots } = rig(2);
  const [a, b, c] = [lamp(1), lamp(2), lamp(3)];
  slots.want([a, b], 2, true); slots.want([a, c], 2);
  for (let i = 0; i < 10; i++) slots.step(1 / 60);
  const before = lights.map((l) => ({ ...l })), saved = slots.save();
  slots.want([lamp(7), lamp(8)], 2, true);
  slots.restore(saved);
  assert.deepEqual(lights, before);
  for (let i = 0; i < 90; i++) slots.step(1 / 60);
  assert.deepEqual(lights.map((l) => l.x).sort(), [1, 3]);
});

test('TopN keeps the best, best first, and prefers the earlier of two equals', () => {
  const t = new TopN(3);
  [['a', 1], ['b', 5], ['c', 3], ['d', 5], ['e', 4], ['f', 0]].forEach(([k, s]) => t.offer(k, s));
  assert.deepEqual(t.items.slice(0, t.count), ['b', 'd', 'e']);
  t.reset(); t.offer('z', -2);
  assert.deepEqual(t.items.slice(0, t.count), ['z']);
});
