// One gust field for the whole city: a gust runs through the grass, then the shrubs, then the crowns.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLSL_WIND_GUST_FN } from './lake-city/physics.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const speeds = (glsl, clock) => [...glsl.matchAll(new RegExp(`(?:- |\\+ |\\()${clock} \\* (0\\.\\d+)`, 'g'))].map((m) => Number(m[1])).slice(0, 4);

test('the garden shrubs read the same moving gusts as the rest of the city, only later', () => {
  const garden = read('./vegetation.js');
  const field = speeds(GLSL_WIND_GUST_FN, 't');
  assert.equal(field.length, 4);
  assert.deepEqual(speeds(garden, 'ffT'), field, 'a different speed would drift out of step within minutes');
  const lag = (src, re) => { const m = src.match(re); assert.ok(m, String(re)); return Number(m[1]); };
  const grass = read('./lake-city/meadow-grass.js'), tree = read('./dream-city/veg-material.js'), flower = read('./lake-city/pbr.js');
  assert.match(grass, /vlcSampleWindGust\(_gi\.xz, uMgTime, /, 'the grass feels it first');
  const f = lag(flower, /vlcSampleWindGust\(_bw\.xz, uBotTime - (0\.\d+) \* _tip/), s = lag(garden, /ffT = ffTime - (0\.\d+) \* min\(aSway/), c = lag(tree, /vlcSampleWindGust\(_vB\.xz, ffTime - (0\.\d+) \* min\(aSway/);
  assert.ok(0 < f && f < s && s < c && c < 1, `flowers ${f} s, shrubs ${s} s, crowns ${c} s`);
});
