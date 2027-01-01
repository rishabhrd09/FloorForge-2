import assert from 'node:assert/strict';
import test from 'node:test';
import { BASINS, LAKE_SURFACE_FRAG, TILE_N, buildWaveTile, makeWaveTileTexture } from './lake-surface.js';
import { launch, launchLid, skiff, skiffLid, sloopHull, cruiser, swan } from './boat-models.js';
import { WakeRibbons, makeWakeMaterial } from './wake-ribbons.js';

test('the wave tile is seamless, unit-rms, leans with the wind and conserves light', () => {
  const { sx, sy, light } = buildWaveTile(), n = TILE_N; let v = 0, vx = 0, l = 0, seam = 0, inside = 0;
  for (let i = 0; i < n * n; i++) { v += sx[i] ** 2 + sy[i] ** 2; vx += sx[i] ** 2; l += light[i]; }
  for (let j = 0; j < n; j++) { seam += Math.abs(sx[j * n] - sx[j * n + n - 1]); inside += Math.abs(sx[j * n + 100] - sx[j * n + 99]); }
  assert.ok(Math.abs(v / (n * n) - 1) < 1e-3); assert.ok(vx / v > 0.6 && vx / v < 0.97, `along-wind share ${(vx / v).toFixed(2)}`);
  assert.ok(Math.abs(l / (n * n) - 1) < 1e-3, 'every ray that enters lands on the bed'); assert.ok(seam < inside * 1.8, 'no step at the edge');
});

test('the tile stays small', () => { const t = makeWaveTileTexture(); assert.ok(t.image.data.byteLength * 4 / 3 < 720 * 1024); assert.equal(t.generateMipmaps, true); t.dispose(); });

test('every basin has a character of its own', () => {
  const ids = Object.keys(BASINS), sig = ids.map((k) => JSON.stringify(BASINS[k])); assert.equal(new Set(sig).size, ids.length);
  assert.ok(BASINS['lago-thun'].fetch > BASINS['lago-sereno'].fetch); assert.ok(BASINS['aare-rivers'].silt > BASINS['lago-brienz-bhojtal'].silt);
  assert.match(LAKE_SURFACE_FRAG, /vlcSampleWindGust\(wp, uTime - /, 'the lake feels the same gust as the trees, a moment later');
  assert.ok(!/texture2D\(uReflTex[^;]*\bdFdx/.test(LAKE_SURFACE_FRAG));
});

test('hulls and swans are finite and closed to the eye', () => {
  const B = () => ({ pos: [], nor: [], uv: [], col: [] }), all = [];
  const add = (fn, k) => { const bs = Array.from({ length: k }, B); fn(...bs); all.push(...bs); };
  add(skiff, 2); add(skiffLid, 1); add(sloopHull, 2); add(cruiser, 1); add(swan, 2); add(launchLid, 1);
  const L = { mahogany: B(), hull: B(), leather: B(), chrome: B(), glass: B() }; launch(L); all.push(...Object.values(L)); let tris = 0;
  for (const b of all) {
    assert.ok(b.pos.length && b.pos.every(Number.isFinite) && b.nor.every(Number.isFinite)); assert.equal(b.pos.length, b.col.length); tris += b.pos.length / 9; let against = 0;
    for (let i = 0; i < b.pos.length; i += 9) { const p = b.pos, a = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], c = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]; const w = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]; if (w[0] * b.nor[i] + w[1] * b.nor[i + 1] + w[2] * b.nor[i + 2] < 0 && Math.hypot(...w) > 1e-7) against++; }
    assert.ok(against <= Math.max(6, b.pos.length / 9 * 0.03), `${against} faces look the wrong way`);
  }
  assert.ok(tris < 30000, `${tris} triangles for the whole fleet`);
});

test('a wake ribbon bends with the course and fades behind', () => {
  const R = new WakeRibbons([{ at: (t, o) => { o.x = 20 * Math.cos(t * 0.2); o.y = 20 * Math.sin(t * 0.2); }, beam: 2, life: 10, tile: 7, arm: 0.6, lane: 0.8 }], makeWakeMaterial(), 20);
  R.update(0, 3, () => 0, 1); const P = R.geometry.attributes.position.array, C = R.geometry.attributes.color.array, w = (r) => Math.hypot(P[(r * 7) * 3] - P[(r * 7 + 6) * 3], P[(r * 7) * 3 + 2] - P[(r * 7 + 6) * 3 + 2]);
  assert.ok(w(18) > w(2) * 3, 'it opens out'); for (let r = 0; r <= 20; r++) assert.ok(Math.abs(Math.hypot(P[(r * 7 + 3) * 3], P[(r * 7 + 3) * 3 + 2]) - 20) < 1e-3, 'its spine lies on the track');
  assert.ok(C[(20 * 7) * 4 + 3] < 0.01 && C[(4 * 7) * 4 + 3] > 0.2); R.update(0, 3, () => 0, 0); assert.ok(C.every((x, i) => i % 4 !== 3 || x === 0), 'nothing on ice');
});
