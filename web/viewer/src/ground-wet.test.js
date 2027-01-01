import test from 'node:test';
import assert from 'node:assert/strict';
import { createSharedLookdevUniforms, stepGroundWet } from './lake-city/pbr.js';

const run = (wet, rain, seconds, fps) => { for (let i = 0; i < Math.round(seconds * fps); i++) wet = stepGroundWet(wet, rain, 1 / fps); return wet; };

test('the ground gets wet after the rain begins and dries long after it ends', () => {
  assert.ok(createSharedLookdevUniforms().uWet, 'the shaders have a wetness of their own');
  const early = run(0, 1, 1, 60);
  assert.ok(early > 0.1 && early < 0.4, `one second of rain darkens it a little (${early})`);
  assert.equal(run(0, 1, 40, 60), 1, 'and it ends fully wet');
  const later = run(1, 0, 30, 60);
  assert.ok(later > 0.6 && later < 0.7, `half a minute after the shower it is still wet (${later})`);
  assert.equal(run(1, 0, 95, 60), 0, 'and it ends dry');
});

test('drying does not depend on the frame rate, and a bad step does no harm', () => {
  for (const [wet, rain, s] of [[0, 1, 4], [1, 0, 20], [0.2, 0.6, 3]]) {
    const at60 = run(wet, rain, s, 60);
    for (const fps of [30, 144]) assert.ok(Math.abs(run(wet, rain, s, fps) - at60) < 0.004);
  }
  for (const dt of [NaN, undefined, -1, Infinity]) assert.equal(stepGroundWet(0.4, 0, dt), 0.4);
  assert.ok(stepGroundWet(1, 0, 60) > 0.99, 'a tab that slept a minute does not skip the drying');
  let wet = 0; for (let i = 0; i < 5000; i++) { wet = stepGroundWet(wet, Math.max(0, Math.sin(i / 200)), 1 / 30); assert.ok(wet >= 0 && wet <= 1); }
});
