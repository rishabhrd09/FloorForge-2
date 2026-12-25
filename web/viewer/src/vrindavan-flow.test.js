// The falls and the fountain of Krishna Gyan are simulated, not drawn: water leaves a spring, obeys gravity, meets stone and
// ends in a pool. These tests hold the simulation to that. Every length is metres, every time seconds.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GRAVITY, flight, landings, runWater, waterNear, waterTexture, stoneTexture } from './dream-city/vrindavan-flow.js';
import { createBrajMaterials, createKit, lotusFountain } from './dream-city/vrindavan-kit.js';
import { gyanFalls, gyanLawn } from './dream-city/vrindavan-sanctuary.js';
import { upperFalls } from './krishna-world/gyan.js';

const mats = createBrajMaterials(null), kit = () => createKit({ mats, name: 't', seed: 7, sampler: { landHeight: () => 0 } });
/** Builds with a kit and hands back what the simulation gave it. */
const spy = (fn, k = 1) => { const K = kit(), water = K.water; let got = null; K.water = (tracks, dist, opts) => { got = { tracks, dist, opts }; return water(tracks, dist, opts); }; K.inFrame(0, 0, 0, 0, k, () => fn(K)); return { K, ...got }; };
const LOWER = spy((K) => gyanFalls(K)), UPPER = spy((K) => upperFalls(K), 1.3);

test('water let go over nothing falls as a stone does', () => {
  const none = () => 99, spring = { at: [0, 0, 10], dir: [0, -1], w: 0, v: 2, n: 1, fat: 0.1, air: 0 };
  const [t] = runWater(none, [spring], { floor: 0, seed: 1, drag: 0 }), e = t.p.at(-1), T = Math.sqrt((2 * 10) / GRAVITY);
  assert.ok(Math.abs(e[3] - T) < 0.12, `ten metres took ${e[3].toFixed(2)} s, not ${T.toFixed(2)}`);
  assert.ok(Math.abs(-e[1] - 2 * T) < 0.8, `it carried ${(-e[1]).toFixed(2)} m, not ${(2 * T).toFixed(2)}`);
  for (let i = 2; i < t.p.length; i++) assert.ok(t.p[i][8] <= t.p[i - 1][8] + 1e-6, 'it gathers speed all the way down');
});

test('a drop is timed to the surface it lands on, stone or water', () => {
  const floor = (x, y, z) => z, T = flight(floor, [0, 0, 1], [0, 0, 0], { floor: -5 }); assert.ok(Math.abs(T - Math.sqrt(2 / GRAVITY)) < 0.06, `${T}`);
  assert.ok(flight(() => 99, [0, 0, 1], [0, 0, 3], { floor: 0 }) > 0.8, 'thrown up, it comes down later');
});

for (const [name, S, floor] of [['the three leaps', LOWER, 0.06], ['the great leap', UPPER, 5.4]]) test(`${name}: every parcel runs down to the water and never through the rock`, () => {
  assert.ok(S.tracks.length > 70, `${S.tracks.length} parcels`); let deep = 0, n = 0, still = 0;
  for (const t of S.tracks) {
    for (const p of t.p) { n++; assert.ok(p.every(Number.isFinite)); if (S.dist(p[0], p[1], p[2]) < -0.12) deep++; }
    for (let i = 1; i < t.p.length; i++) assert.ok(t.p[i][3] > t.p[i - 1][3], 'time runs forward');
    if (!t.end) still++; else assert.ok(t.p.at(-1)[2] < t.p[0][2], 'it ends lower than it began');
  }
  assert.ok(deep / n < 0.02, `${deep} of ${n} points lie inside the stone`); assert.ok(still <= S.tracks.length * 0.03, `${still} parcels never came down`);
  const low = S.tracks.filter((t) => t.end && t.p.at(-1)[2] < floor + 0.12).length; assert.ok(low > S.tracks.length * 0.45, `only ${low} of ${S.tracks.length} reach the foot`);
  const free = S.tracks.flatMap((t) => t.p).filter((p) => p[5] < 0.5).length / n; assert.ok(free > 0.4, `it falls free for ${(free * 100).toFixed(0)}% of its way`);
});

test('the stone is wet where water runs, dry away from it, and plants keep out of the stream', () => {
  const near = waterNear(LOWER.tracks), run = LOWER.tracks.flatMap((t) => t.p.map((p) => p.slice(0, 3))); for (const p of run.filter((_, i) => i % 17 === 0)) assert.ok(near(...p) < 0.35);
  assert.ok(near(13, 9, 3) > 1.5, 'the far shoulder of the cliff is dry');
  const W = LOWER.K.rocks.wet; assert.ok(W.some((w) => w > 0.8) && W.filter((w) => w < 0.05).length > W.length * 0.3, 'some shines, much is dry');
  const ferns = LOWER.K.flora.filter((f) => f[0] === 'fern' || f.kind === 'fern' || f.species === 'fern'); for (const f of ferns) { const [x, y, z] = Array.isArray(f) ? f.slice(1, 4) : [f.x, f.y, f.z]; assert.ok(near(x, y, z) > 0.3, `a fern stands in the water at ${[x, y, z].map((v) => v.toFixed(1))}`); }
});

test('each pool is stirred where its fall comes down, and the great plunge is the strongest', () => {
  const at = landings(LOWER.tracks, -1, 7, 1.15); assert.ok(at.length >= 4 && at.length <= 7); for (const [x, y, k] of at) assert.ok(Math.hypot(x / 9.5, y / 7) < 1 && k > 0 && k <= 1.3, `${[x, y, k]}`);
  const best = at.reduce((a, b) => (b[2] > a[2] ? b : a)); assert.ok(Math.abs(best[0]) < 2.4, `the heaviest water falls at x ${best[0].toFixed(1)}`);
});

test('the fountain throws real parabolas: every jet rises, lands inside the basin, and thins as it falls', () => {
  const K = kit(), strands = [], drops = [], s0 = K.strand, d0 = K.drop; K.strand = (p, h, o) => { strands.push({ p, h }); return s0(p, h, o); }; K.drop = (p, v, life, size) => { drops.push([p, v, life, size]); return d0(p, v, life, size); };
  lotusFountain(K, 0, 0, 0, { R: 3.25, bowls: [1.55, 1.02, 0.58], jet: 3.5 });
  assert.ok(strands.length > 40, `${strands.length} streams`); let arcs = 0;
  for (const { p, h } of strands) {
    const z = p.map((q) => q[2]), top = Math.max(...z), rise = top - z[0]; for (const q of p) assert.ok(Math.hypot(q[0], q[1]) < 3.25, 'it stays within the basin');
    for (const w of h) assert.ok(w > 0 && w < 0.13, `a stream ${w} m wide`);
    if (rise > 0.6 && Math.hypot(p[0][0], p[0][1]) > 2) { arcs++; assert.ok(Math.hypot(p.at(-1)[0], p.at(-1)[1]) < 1.4, 'the jet lands in the lowest bowl'); }
    // second differences of height over time are the pull of the earth
    for (let i = 4; i < p.length - 1; i++) { const [a, b, c] = [p[i - 1], p[i], p[i + 1]], d1 = b[3] - a[3], d2 = c[3] - b[3]; if (Math.abs(d1 - d2) > 1e-6 || d1 < 1e-4) continue; assert.ok(Math.abs((c[2] - 2 * b[2] + a[2]) / (d1 * d1) + 9.81) < 0.2, 'gravity bends it'); }
  }
  assert.equal(arcs, 12); assert.ok(drops.length > 500); for (const [, , life, size] of drops) assert.ok(life > 0 && life < 2.5 && size > 0.002 && size < 0.03);
});

test('grass grows up to the brink of the pool and the dais, never on them', () => {
  const sp = { center: [100, 50], yaw: 0, fountain: { pos: [100, 36.8] }, mandap: { pos: [87.6, 41.8] }, dais: { local: [2.35, -5.75] } }, L = gyanLawn(sp), on = (x, y) => L.some((o) => Math.hypot(100 + x - o.cx, 50 + y - o.cy) < o.r);
  for (const [x, y] of [[0, 0], [-6, 0.4], [6, 0.4], [2.35, -5.75], [0, -13.2], [-12.4, -8.2]]) assert.ok(on(x, y), `${[x, y]} is bare`); for (const [x, y] of [[5.6, -6.4], [-5.2, -5.4], [10.5, -2]]) assert.ok(!on(x, y), `${[x, y]} is lawn`);
});

test('the two water textures are small, finite and shared', () => {
  for (const [f, size] of [[waterTexture, 512], [stoneTexture, 512]]) { const t = f(); assert.equal(t, f()); assert.ok(t instanceof THREE.Texture); assert.equal(t.image.width, size); assert.equal(t.image.data.length, size * size * 4); for (let c = 0; c < 4; c++) { let lo = 255, hi = 0; for (let i = c; i < t.image.data.length; i += 4) { lo = Math.min(lo, t.image.data[i]); hi = Math.max(hi, t.image.data[i]); } assert.ok(hi - lo > 60, `channel ${c} is flat`); } }
});
