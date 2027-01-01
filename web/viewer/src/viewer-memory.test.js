// Memory the viewer must not hold: buffers no pass reads, and light maps of rooms left long ago.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('./index.js', import.meta.url), 'utf8');
// the method as it stands in the viewer (index.js itself needs a page to load)
const method = (name) => { const at = src.indexOf(`\n  ${name}(`); assert.ok(at > 0, name); const end = src.indexOf('\n  }\n', at) + 4; return new Function('THREE', `return { ${src.slice(at, end).trim()} }.${name};`); };

test('a lake world keeps the last rooms only, maps of another hour go first, and every dropped map is freed', () => {
  const trim = method('_trimProbes')({}), freed = [];
  const probe = (k) => ({ dispose: () => freed.push(k) });
  const v = { gradeName: 'day', probes: new Map() };
  for (const k of ['a|dusk', 'b|day', 'c|dusk', 'd|day', 'e|day', 'f|day', 'g|day', 'h|day']) { v.probes.set(k, probe(k)); trim.call(v, 6); }
  assert.deepEqual(freed, ['a|dusk', 'c|dusk']);
  v.probes.set('i|day', probe('i|day')); trim.call(v, 6);
  assert.deepEqual(freed, ['a|dusk', 'c|dusk', 'b|day'], 'then the room seen longest ago');
  assert.equal([...v.probes.keys()].at(-1), 'i|day', 'the newest always stays');
});

test('N8AO does not draw see-through objects again in a lake world, and keeps its own choice elsewhere', () => {
  const f = method('_aoTransparency')({});
  const ao = () => ({ configuration: { transparencyAware: true }, autoDetectTransparency: true });
  const lake = { aoPass: ao(), _lcOptimized: true }; f.call(lake);
  assert.deepEqual([lake.aoPass.configuration.transparencyAware, lake.aoPass.autoDetectTransparency], [false, false]);
  lake._lcOptimized = false; f.call(lake);
  assert.equal(lake.aoPass.autoDetectTransparency, true, 'the next world gets it back');
  f.call({ _lcOptimized: true });
  const prepare = src.slice(src.indexOf('  _sceneStepPrepare('), src.indexOf('  _sceneStepPrepare(') + 900);
  assert.match(prepare, /this\._lcOptimized = isLC;\s+this\._aoTransparency\(\);/, 'set again for every scene, since the passes outlive it');
});

test('a room is measured on a clean buffer, whatever room was measured before it', async () => {
  const { Environment } = await import('./environment.js');
  const seen = [], map = () => ({ texture: {}, dispose() {} });
  const env = Object.assign(Object.create(Environment.prototype), {
    renderer: { autoClear: false, shadowMap: { autoUpdate: true } }, scene: { environment: 'sky', backgroundIntensity: 1 }, envTarget: { texture: 'sky' },
    grade: { env: 0.4, bounce: 0.3 }, bounce: { intensity: 1 }, pmrem: { fromCubemap: map }, probeTarget: map(),
    probeCamera: { position: { copy() {} }, update: (r) => seen.push(r.autoClear) }, probeStats: async () => null,
  });
  env.captureProbe({}); env.captureProbe({});
  assert.deepEqual(seen, [true, true, true, true], 'two passes for each of two rooms, all of them clearing first');
  assert.equal(env.renderer.autoClear, false, 'and the picture chain gets its own setting back');
  assert.equal(env.scene.environment, 'sky');
});
