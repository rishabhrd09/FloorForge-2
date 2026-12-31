import assert from 'node:assert/strict';
import test from 'node:test';
import { BOAT_STEP, FixedStepper, FloatResponse, HULLS, OAR, WakeTrail, bladePoint, makeCraftState, oarPose, stepCraft, wakeSource } from './boat-dynamics.js';
import { RIPPLE, RIPPLE_SIM_FRAG, bankLookup, drawBankMap, rippleC2, rippleKeep } from './ripple-sim.js';

const OPEN = { sd: () => -20, surface: () => 0, splash: () => {} };

/** Drive a route given as [seconds, input] at a display rate; long frames can be injected. */
function drive(kind, route, hz, { env = OPEN, hitch = null } = {}) {
  const st = makeCraftState(0, 0, 0), clock = new FixedStepper(BOAT_STEP, 6), H = HULLS[kind];
  const trail = new WakeTrail({ spacing: H.stamp.gap, speed: H.waveSpeed, gain: H.trailGain });
  const splashes = []; let t = 0, wall = 0, peak = 0;
  const e = { ...env, splash: (x, y, r, h, f) => splashes.push([t, x, y, r, h, f]) };
  const total = route.reduce((a, r) => a + r[0], 0), input = (s) => { for (const [d, i] of route) { if (s < d) return i; s -= d; } return route[route.length - 1][1]; };
  while (wall < total - 1e-9) {
    let dt = 1 / hz; if (hitch && wall < hitch[0] && wall + dt >= hitch[0]) dt = hitch[1];
    const cmd = input(wall); wall += dt;
    clock.advance(dt, (h) => { stepCraft(st, kind, cmd, h, e); t += h; peak = Math.max(peak, Math.abs(st.speed)); trail.advance(t, st.x, st.y, st.yaw, wakeSource(kind, st.speed, st.throttle).height); });
  }
  return { st, trail, splashes, t, peak };
}
const W = { forward: 1, steer: 0, run: false }, LEFT = { forward: 1, steer: -1, run: false }, NONE = { forward: 0, steer: 0, run: false }, BACK = { forward: -1, steer: 0, run: false };
const ROUTE = [[4, W], [3, LEFT], [2, W], [4, NONE], [3, BACK], [2, NONE]];

test('a boat takes the same course at 30, 60 and 120 frames a second', () => {
  for (const kind of ['riva', 'rowboat']) {
    const ref = drive(kind, ROUTE, 60);
    for (const hz of [30, 120]) {
      const r = drive(kind, ROUTE, hz);
      assert.ok(Math.hypot(r.st.x - ref.st.x, r.st.y - ref.st.y) < (kind === 'riva' ? 1.2 : 0.4), `${kind} @${hz}: ends ${Math.hypot(r.st.x - ref.st.x, r.st.y - ref.st.y).toFixed(2)} m away`);
      assert.ok(Math.abs(r.st.yaw - ref.st.yaw) < 0.08, `${kind} @${hz}: heading`);
      assert.ok(Math.abs(r.trail.count - ref.trail.count) <= 3, `${kind} @${hz}: wake samples ${r.trail.count} vs ${ref.trail.count}`);
      assert.ok(Math.abs(r.splashes.length - ref.splashes.length) <= 6, `${kind} @${hz}: splashes ${r.splashes.length} vs ${ref.splashes.length}`);
    }
  }
});

test('starting, stopping and reversing carry momentum', () => {
  for (const kind of ['riva', 'rowboat']) {
    const early = drive(kind, [[0.25, W]], 60).st.speed, cruise = drive(kind, [[8, W]], 60).st.speed;
    assert.ok(early < cruise * 0.45, `${kind} builds up speed (${early.toFixed(2)} of ${cruise.toFixed(2)})`);
    const glide = drive(kind, [[8, W], [1, NONE]], 60).st.speed, still = drive(kind, [[8, W], [25, NONE]], 60).st.speed;
    assert.ok(glide > cruise * 0.3, `${kind} glides on after the power is off`); assert.ok(Math.abs(still) < 0.2, `${kind} comes to rest (${still})`);
    assert.ok(drive(kind, [[8, BACK]], 60).st.speed < -0.3, `${kind} goes astern`);
  }
});

test('one slow frame neither teleports the boat nor loses its wake', () => {
  const a = drive('riva', ROUTE, 60), b = drive('riva', ROUTE, 60, { hitch: [5.0, 0.35] });
  assert.ok(Number.isFinite(b.st.x + b.st.y + b.st.yaw));
  const T = b.trail; let gap = 0;
  for (let n = 1; n < T.count; n++) { const i = (T.head - n + T.capacity) % T.capacity, j = (i - 1 + T.capacity) % T.capacity; gap = Math.max(gap, Math.hypot(T.x[i] - T.x[j], T.y[i] - T.y[j])); }
  assert.ok(gap > 0.1, 'there is a track to check');
  assert.ok(gap < 1.2, `the track stays continuous (${gap.toFixed(2)} m)`); assert.ok(Math.abs(a.trail.count - b.trail.count) < 12);
});

test('a jump to another pier starts a new wake', () => {
  const T = new WakeTrail({ spacing: 0.5, speed: 2.4 }); let t = 0;
  for (let i = 0; i < 300; i++) { t += 1 / 60; T.advance(t, i * 0.12, 0, -Math.PI / 2, 0.1); }
  assert.ok(T.count > 50); let seen = 0; for (let x = 10; x < 34; x += 0.5) seen = Math.max(seen, Math.abs(T.elevation(x, 3, t))); assert.ok(seen > 1e-3, 'a wake before the jump');
  T.advance(t + 1 / 60, 500, 500, 0, 0.1); assert.equal(T.count, 0);
  for (let i = 0; i < 60; i++) { t += 1 / 60; T.advance(t + 1 / 60, 500 + i * 0.12, 500, 0, 0.1); }
  for (let n = 0; n < T.count; n++) assert.ok(T.x[(T.head - 1 - n + T.capacity) % T.capacity] >= 499, 'every new sample is at the new pier');
  for (let k = 1; k < 10; k++) assert.equal(Math.abs(T.elevation(36 + 46 * k, 50 * k, t + 1)) < 1e-6, true, 'nothing between the two places');
});

test('a wake arrives when a wave has had time to get there, bends with the course and dies away', () => {
  const r = drive('riva', [[6, W], [3, LEFT]], 60), T = r.trail, n = T.count; assert.ok(n > 60);
  const peakAt = (x, y, from, to) => { let best = 0, when = 0; for (let t = from; t < to; t += 0.05) { const h = Math.abs(T.elevation(x, y, t)); if (h > best) { best = h; when = t; } } return [best, when]; };
  // Straight north along x = 0: a point 4 m abeam is reached before one 10 m abeam, and more strongly.
  const near = peakAt(4, 20, 0, 24), far = peakAt(10, 20, 0, 24);
  assert.ok(near[0] > far[0] && far[0] > 0.001, `weaker with distance (${near[0].toFixed(3)}, ${far[0].toFixed(3)} m)`);
  assert.ok(far[1] - near[1] > 6 / HULLS.riva.waveSpeed * 0.6, `later with distance (${near[1].toFixed(1)} s, ${far[1].toFixed(1)} s)`);
  assert.ok(peakAt(4, 20, 30, 40)[0] < near[0] * 0.05, 'gone half a minute later');
  assert.ok(near[0] < 0.2, 'stays within a hand of the still lake');
});

test('one blade entry gives one entry splash, on the side that pulls', () => {
  const r = drive('rowboat', [[12, W]], 60), strokes = r.st.entries;
  assert.ok(strokes >= 8 && strokes <= 30, `about a stroke every second and a half on each side (${strokes})`);
  const big = r.splashes.filter((s) => s[5] > 0.3).length; assert.ok(big <= strokes + 2, `${big} splashes for ${strokes} entries`);
  const st = makeCraftState(0, 0, 0), sides = [0, 0];
  for (const s of [-1, 1]) { const p = bladePoint(st, s, oarPose(0.2, 1), OAR.tip); sides[(s + 1) / 2] = p.x; }
  assert.ok(sides[0] < -0.9 && sides[1] > 0.9, 'port blade to port, starboard blade to starboard');
});

test('a hull rides a crest and settles; it never runs away', () => {
  for (const hz of [30, 60, 144]) {
    const f = new FloatResponse(0.8, 0.17); let top = 0, end = 0;
    for (let i = 0; i < hz * 12; i++) { const t = i / hz, h = t < 2 ? 0.05 * Math.sin(t * Math.PI) : 0, k = f.step(h, h * 0.3, h * 0.4, 1 / hz); top = Math.max(top, Math.abs(k[0])); end = Math.abs(k[0]); }
    assert.ok(top > 0.02 && top < 0.15, `${hz} Hz: ${top}`); assert.ok(end < 0.002, `${hz} Hz settles`);
  }
});

test('banks and piers stop a boat outside the land', () => {
  const env = { ...OPEN, sd: (x, y) => y - 12 }; // a straight bank along y = 12
  for (const kind of ['riva', 'rowboat']) { const r = drive(kind, [[14, W]], 60, { env }); assert.ok(r.st.y < 12 - HULLS[kind].clearance + 0.25, `${kind} stops at ${r.st.y.toFixed(2)}`); }
});

test('the wave grid is stable for every hull and fades in seconds, whatever the frame rate', () => {
  for (const c of [RIPPLE.speed, HULLS.riva.waveSpeed, HULLS.rowboat.waveSpeed]) assert.ok(rippleC2(c) > 0 && rippleC2(c) < 0.5, `Courant limit for ${c} m/s`);
  for (const s of [RIPPLE.foamDecay, RIPPLE.slickDecay, RIPPLE.decay]) assert.ok(Math.abs(Math.pow(rippleKeep(s), s / RIPPLE.dt) - Math.exp(-1)) < 1e-6, `a factor e in ${s} s`);
  assert.match(RIPPLE_SIM_FRAG, /uImpulses\[/); const m = drawBankMap({}); assert.ok(m.data.length >= 1 && m.width >= 1);
});

test('a wake costs little to ask about, and gives the same height as summing every ring', () => {
  const r = drive('riva', [[10, W], [4, LEFT], [6, W]], 60), T = r.trail, t = r.t + 3; let asked = 0;
  const open = (x, y) => { asked++; return x < 30 || y > 40; };
  const every = (px, py) => { // the plain sum over all rings, without any short cut
    let sum = 0;
    for (let n = 0; n < T.count; n++) {
      const i = (T.head - 1 - n + T.capacity) % T.capacity, age = t - T.t[i]; if (age > T.maxAge || age < 0) continue;
      const dx = px - T.x[i], dy = py - T.y[i], d = Math.hypot(dx, dy), q = d - T.speed * age;
      if (Math.abs(q) > 2.6 || (d > 2 && !(open(T.x[i] + dx * 0.4, T.y[i] + dy * 0.4) && open(T.x[i] + dx * 0.75, T.y[i] + dy * 0.75)))) continue;
      sum += T.h[i] * 0.21 * Math.exp(-age / 8 - d / 22 - q * q * 0.62) * Math.cos(q * 2.86) / Math.sqrt(1 + d / 1.2);
    }
    return sum * T.gain;
  };
  let live = 0;
  for (let k = 0; k < 400; k++) { const x = (k * 37) % 160 - 80, y = (k * 53) % 200 - 60, a = every(x, y), b = T.elevation(x, y, t, { open }); if (Math.abs(a) > 1e-4) live++; assert.ok(Math.abs(a - b) < 1e-9, `at ${x}, ${y}: ${a} and ${b}`); }
  assert.ok(live > 20, `some of the points are in the wake (${live})`);
  asked = 0; for (let k = 0; k < 500; k++) T.elevation(400 + k, 400, t, { open }); assert.equal(asked, 0, 'a boat the waves have not reached asks nothing');
  assert.equal(new WakeTrail().elevation(0, 0, 1, { open }), 0);
});

test('the bank map answers for the right place', () => {
  assert.equal(bankLookup(drawBankMap({})), null, 'without a map the caller asks the plan');
  // 4 x 2 cells of 10 m from (100, 0) to (140, 20): water in the north-west cell only. The first row is the north one.
  const at = bankLookup({ data: new Uint8Array([255, 0, 0, 0, 0, 60, 0, 0]), width: 4, height: 2, rect: [100, -20, 1 / 40, 1 / 20] });
  assert.equal(at(105, 15), true); assert.equal(at(105, 5), false); assert.equal(at(115, 15), false); assert.equal(at(115, 5), false);
  for (const [x, y] of [[99, 15], [141, 15], [105, 21], [105, -1]]) assert.equal(at(x, y), false, 'land all around the map');
});
