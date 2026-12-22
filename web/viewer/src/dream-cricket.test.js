// Himshikhar Cricket (Dream Lake City): ball physics, bat and stump contact, shot naming, scoring and the classical
// (dependency-free) swing detector. Pure modules only — no DOM, no WebGL.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL, G, STEP, PITCH, SURFACE, createBall, stepBall, solveRelease, collideBat, collideStumps, speedOf, makePose,
} from './dream-city/cricket-ball.js';
import { planSwing, swingPose, batFromAxis } from './dream-city/cricket-swing.js';
import { classifyShot, fieldAngle, createMatch, recordBall, runsFromFielding, chaseState, oversText, makeBoundary } from './dream-city/cricket-rules.js';
import { createMotionTracker, trackFrame, swingToStroke, SMALL_W as W, SMALL_H as H, OneEuro } from './dream-city/cricket-vision.js';

const launch = (s, p, v, w = [0, 0, 0], seam = 0) => {
  Object.assign(s, { x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], wx: w[0], wy: w[1], wz: w[2], seam, seamDev: 0, bounces: 0, rolling: false, hitBat: false, t: 0 });
  return s;
};
const flyToGround = (s) => { while (s.t < 10) { if (stepBall(s, STEP)) return s; } return s; };

// ---------------------------------------------------------------------------------------------------------------------
test('slow lob matches the drag-free range and time of flight', () => {
  const v0 = 3, el = 45 * Math.PI / 180, z0 = 1;
  const s = flyToGround(launch(createBall(), [0, 0, z0 + BALL.radius], [v0 * Math.cos(el), 0, v0 * Math.sin(el)]));
  const vz = v0 * Math.sin(el), T = (vz + Math.sqrt(vz * vz + 2 * G * z0)) / G, X = v0 * Math.cos(el) * T;
  assert.ok(Math.abs(s.bounceT - T) / T < 0.01, `T ${s.bounceT} vs ${T}`);
  assert.ok(Math.abs(s.bounceX - X) / X < 0.015, `X ${s.bounceX} vs ${X}`);
});

test('drag shortens a fast delivery by a plausible amount', () => {
  const v0 = 38, z0 = 2.1;
  const s = launch(createBall(), [0, 0, z0 + BALL.radius], [v0, 0, 0]);
  let vx = v0;
  while (!stepBall(s, STEP)) vx = s.vx;
  const T = Math.sqrt(2 * z0 / G), X = v0 * T;
  assert.ok(s.bounceX < X && s.bounceX > X * 0.9, `range ${s.bounceX.toFixed(2)} vs drag-free ${X.toFixed(2)}`);
  // horizontal speed follows dv/dx = -k v with k = rho Cd A / 2m (about 12 % lost over 24 m)
  const k = 0.5 * 1.12 * 0.4 * BALL.area / BALL.mass;
  assert.ok(Math.abs(vx - v0 * Math.exp(-k * s.bounceX)) < 0.15, `vx ${vx}`);
});

test('a vertical drop rebounds with the strip restitution and never gains energy', () => {
  const s = launch(createBall(), [4, 0, 2], [0, 0, 0]);          // on the strip, short of the hard band
  while (!stepBall(s, STEP)) { /* fall */ }
  const vin = Math.sqrt(2 * G * (2 - BALL.radius));
  assert.ok(Math.abs(s.vz / vin - SURFACE.pitch.e) < 0.03, `e ${s.vz / vin}`);
  // an oblique, spinning bounce: translational + rotational energy must not grow
  const b = launch(createBall(), [6, 0, 0.4], [-30, 0, -6], [0, -60, 0]);
  const I = 0.4 * BALL.radius ** 2;
  const E = (q) => 0.5 * (q.vx ** 2 + q.vy ** 2 + q.vz ** 2) + 0.5 * I * (q.wx ** 2 + q.wy ** 2 + q.wz ** 2) + G * q.z;
  const e0 = E(b);
  while (!stepBall(b, STEP)) { /* fly */ }
  assert.ok(E(b) <= e0 + 1e-6, `energy ${e0} -> ${E(b)}`);
  assert.ok(b.vz > 0 && b.vx < 0);
});

test('swing: the seam angle sets which way the ball moves in the air', () => {
  const run = (seam) => { const s = launch(createBall(), [18.5, 0, 2.0], [-36, 0, 0.5], [0, 0, 0], seam); while (s.x > 2 && !stepBall(s, STEP)) { /* fly */ } return s.y; };
  const out = run(0.35), inn = run(-0.35), none = run(0);
  assert.ok(Math.abs(none) < 1e-9);
  assert.ok(out > 0.05 && inn < -0.05, `${out} ${inn}`);
  assert.ok(Math.abs(out + inn) < 1e-6, 'symmetric');
});

test('release solver lands the ball on the chosen spot', () => {
  const v = [0, 0, 0];
  for (const [tx, ty, spd] of [[6.4, -0.2, 38], [1.0, 0, 40], [10.5, 0.1, 39], [3.5, 0.15, 23]]) {
    const t = solveRelease([18.4, -0.3, 2.15], [tx, ty], spd, [0, 0, 0], 0, v);
    assert.ok(Number.isFinite(t));
    const s = flyToGround(launch(createBall(), [18.4, -0.3, 2.15], v));
    assert.ok(Math.hypot(s.bounceX - tx, s.bounceY - ty) < 0.03, `${s.bounceX},${s.bounceY} vs ${tx},${ty}`);
    assert.ok(Math.abs(speedOf({ vx: v[0], vy: v[1], vz: v[2] }) - spd) < 1e-6);
  }
});

test('a 150 km/h ball cannot tunnel through a still bat', () => {
  const v = 150 / 3.6;
  const bat = makePose();
  batFromAxis([1.0, 0, 0.85], [0, 0, -1], [1, 0, 0], bat);
  for (const h of [STEP, 1 / 240]) {
    for (const [y, z] of [[0, 0.4], [0.03, 0.2], [-0.04, 0.6]]) {
      const s = launch(createBall(), [4, y, z], [-v, 0, 0]);
      let hit = false;
      while (s.t < 0.3 && !hit) {
        const x0 = s.x, y0 = s.y, z0 = s.z;
        s.vz = 0; s.x += s.vx * h; s.t += h;          // straight line: isolate the collision test
        hit = collideBat(s, x0, y0, z0, bat, bat, h);
      }
      assert.ok(hit, `missed the bat at h=${h} y=${y} z=${z}`);
      // the bat is free to recoil (apparent mass falls towards the handle), so the ball either rebounds or is
      // smothered — but it never carries on through the blade
      assert.ok(s.vx > -0.1 * v, `still travelling at ${s.vx}`);
      assert.ok(s.x > 1.0, 'stopped at the face, not behind it');
      assert.equal(s.contact.face, 1);
    }
  }
});

test('a 150 km/h ball cannot tunnel through the stumps; it passes over the bails', () => {
  const v = 150 / 3.6;
  for (const h of [STEP, 1 / 240]) {
    for (const [y, idx] of [[-0.0968, 0], [0, 1], [0.0968, 2], [0.05, 1]]) {
      const s = launch(createBall(), [2, y, 0.3], [-v, 0, 0]);
      let hit = -1;
      while (s.x > -1 && hit < 0) { const x0 = s.x, y0 = s.y, z0 = s.z; s.x += s.vx * h; hit = collideStumps(s, x0, y0, z0, 0); }
      if (y === 0.05) assert.ok(hit === 1 || hit === 2); else assert.equal(hit, idx);
      assert.ok(s.x > -0.06, 'stopped at the stump');
    }
    const hi = launch(createBall(), [2, 0, PITCH.bailZ + 0.06], [-v, 0, 0]);
    let hit = -1;
    while (hi.x > -1 && hit < 0) { const x0 = hi.x, y0 = hi.y, z0 = hi.z; hi.x += hi.vx * h; hit = collideStumps(hi, x0, y0, z0, 0); }
    assert.equal(hit, -1);
    const wide = launch(createBall(), [2, 0.2, 0.3], [-v, 0, 0]);
    hit = -1;
    while (wide.x > -1 && hit < 0) { const x0 = wide.x, y0 = wide.y, z0 = wide.z; wide.x += wide.vx * h; hit = collideStumps(wide, x0, y0, z0, 0); }
    assert.equal(hit, -1);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// A full delivery, a planned stroke, the swept bat, the shot name.
function deliver(target, speed) {
  const rel = [18.6, -0.25, 2.1], v = [0, 0, 0];
  solveRelease(rel, target, speed, [0, 0, 0], 0, v);
  const s = launch(createBall(), rel, v);
  const pts = [], p = launch(createBall(), rel, v);
  while (p.t < 3 && p.x > -2) { stepBall(p, STEP); pts.push([p.t, p.x, p.y, p.z]); }
  const path = {
    bounceX: p.bounceX,
    at(t, o) { const i = Math.min(pts.length - 1, Math.max(0, Math.round(t / STEP) - 1)); o[0] = pts[i][1]; o[1] = pts[i][2]; o[2] = pts[i][3]; return o; },
    timeAtX(x) { for (const q of pts) if (q[1] <= x) return q[0]; return NaN; },
  };
  return { s, path };
}
function play(target, speed, stroke, dt = 0, xHit = 1.65) {
  const { s, path } = deliver(target, speed);
  const sw = planSwing(stroke, 'right', path.timeAtX(xHit) + dt, path, { assist: 0.6 });
  const a = makePose(), b = makePose();
  swingPose(sw, 0, a);
  let hit = false, stump = -1;
  while (s.t < 2.5) {
    const x0 = s.x, y0 = s.y, z0 = s.z;
    stepBall(s, STEP);
    swingPose(sw, s.t, b);
    if (!s.hitBat && collideBat(s, x0, y0, z0, a, b, STEP, sw.soft)) hit = true;
    a.p = [...b.p]; a.q = [...b.q];
    if (stump < 0 && !s.hitBat) { stump = collideStumps(s, x0, y0, z0, 0); if (stump >= 0) break; }
    if (s.hitBat && s.t > sw.tContact + 0.05) break;
  }
  const c = s.contact;
  const name = hit ? classifyShot({ contact: true, swung: true, face: c.face, exit: [s.vx, s.vy, s.vz], exitSpeed: speedOf(s), batAxis: [0, 0, -1], contactZ: c.z, hand: 'right', batSpeed: c.batSpeed, intent: stroke.kind }).id : null;
  return { hit, stump, name, ang: fieldAngle(s.vx, s.vy, 'right'), kmh: speedOf(s) * 3.6, face: c.face };
}

test('a well-timed straight drive goes back past the bowler off the middle', () => {
  const r = play([6.0, -0.1], 37, { kind: 'drive', aim: 0, power: 0.8, loft: 0 });
  assert.ok(r.hit && r.face === 1, JSON.stringify(r));
  assert.ok(Math.abs(r.ang) < 15 && r.kmh > 80, JSON.stringify(r));
  assert.equal(r.name, 'straight-drive');
});

test('a cover drive goes through the off side; a forward defence is soft', () => {
  const c = play([5.5, -0.4], 37, { kind: 'drive', aim: 55, power: 0.8, loft: 0 });
  assert.ok(c.hit && c.ang > 35 && c.ang < 80, JSON.stringify(c));
  const d = play([6.0, -0.1], 37, { kind: 'defence', aim: 0, power: 0.2, loft: 0 });
  assert.ok(d.hit && d.kmh < 50, JSON.stringify(d));
  assert.equal(d.name, 'forward-defence');
});

test('a very late swing misses and the ball hits the stumps', () => {
  const r = play([6.0, 0], 37, { kind: 'drive', aim: 0, power: 0.8, loft: 0 }, 0.3);
  assert.equal(r.hit, false);
  assert.ok(r.stump >= 0);
});

test('shot names from exit direction and bat', () => {
  const base = { contact: true, swung: true, face: 1, batAxis: [0, 0, -1], contactZ: 0.5, hand: 'right', batSpeed: 20 };
  const at = (deg, sp = 30, elev = 0) => { const a = deg * Math.PI / 180; return [Math.cos(a) * sp, -Math.sin(a) * sp, Math.tan(elev * Math.PI / 180) * sp]; };
  assert.equal(classifyShot({ ...base, exit: at(2), exitSpeed: 30 }).id, 'straight-drive');
  assert.equal(classifyShot({ ...base, exit: at(55), exitSpeed: 30 }).id, 'cover-drive');
  assert.equal(classifyShot({ ...base, exit: at(-25), exitSpeed: 30 }).id, 'on-drive');
  assert.equal(classifyShot({ ...base, exit: at(55, 30, 30), exitSpeed: 34 }).id, 'lofted-cover-drive');
  const cross = { ...base, batAxis: [0, 0.9, -0.3] };
  assert.equal(classifyShot({ ...cross, exit: at(85), exitSpeed: 30 }).id, 'cut');
  assert.equal(classifyShot({ ...cross, exit: at(-80), exitSpeed: 30, contactZ: 1.0 }).id, 'pull');
  assert.equal(classifyShot({ ...cross, exit: at(-80), exitSpeed: 30, contactZ: 1.5 }).id, 'hook');
  assert.equal(classifyShot({ ...cross, exit: at(-80), exitSpeed: 25, contactZ: 0.3, lowStance: true }).id, 'sweep');
  assert.equal(classifyShot({ ...base, face: 2, exit: at(170), exitSpeed: 30 }).name, 'Edge');
  assert.equal(classifyShot({ contact: false, swung: true }).id, 'miss');
  assert.equal(classifyShot({ contact: false, swung: false }).id, 'leave');
  // a left-hander mirrors the field
  assert.equal(classifyShot({ ...base, hand: 'left', exit: [at(55)[0], -at(55)[1], 0], exitSpeed: 30 }).id, 'cover-drive');
});

test('scoring: runs, extras, wickets, overs, milestones and chases', () => {
  const m = createMatch('t2');
  recordBall(m, { runs: 4, boundary: 4 });
  recordBall(m, { runs: 0, extra: 'wide' });
  recordBall(m, { runs: 1 });
  recordBall(m, { runs: 0, wicket: 'bowled' });
  assert.equal(m.runs, 6); assert.equal(m.wickets, 1); assert.equal(m.balls, 3); assert.equal(oversText(m.balls), '0.3');
  assert.deepEqual(m.lastSix, ['4', 'Wd', '1', 'W']);
  recordBall(m, { runs: 0, wicket: 'caught' });
  const r = recordBall(m, { runs: 0, wicket: 'caught' });
  assert.ok(r.done && m.result.startsWith('All out'));
  const n = createMatch('nets');
  let ms = null;
  for (let i = 0; i < 9; i++) ms = recordBall(n, { runs: 6, boundary: 6 }).milestone || ms;
  assert.equal(ms, 50);
  assert.ok(!n.done);
  const c = createMatch('chase');
  assert.deepEqual(chaseState(c), { need: 31, balls: 18 });
  for (let i = 0; i < 5; i++) recordBall(c, { runs: 6, boundary: 6 });
  const w = recordBall(c, { runs: 1 });
  assert.ok(w.done && /Won/.test(c.result));
  // fielding time -> runs
  assert.equal(runsFromFielding(1.0, 10), 0);
  assert.equal(runsFromFielding(4.0, 30), 1);
  assert.ok(runsFromFielding(9, 60) >= 2);
  const rope = makeBoundary();
  assert.ok(rope.k(10.06, 0) < 0.01 && rope.k(10.06 + 70, 0) > 1);
});

// ---------------------------------------------------------------------------------------------------------------------
// Classical tracker on synthetic frames: a striped "bat" sweeping across a textured background.
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function scene() {
  const r = rng(7), bg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) bg[i] = 90 + ((r() * 40) | 0);
  for (let y = 12; y < H; y++) for (let x = 30; x < 50; x++) bg[y * W + x] = 150 + ((x * 7 + y * 3) % 11);
  return bg;
}
function draw(f, base, cx, cy, ang) {
  f.set(base);
  for (let s = -14; s <= 14; s += 0.5) for (let w = -2; w <= 2; w++) {
    const x = Math.round(cx + Math.cos(ang) * s - Math.sin(ang) * w), y = Math.round(cy + Math.sin(ang) * s + Math.cos(ang) * w);
    if (x >= 0 && y >= 0 && x < W && y < H) f[y * W + x] = (Math.round(s) & 2) ? 240 : 30;
  }
}
function swingEvents(path, dur = 0.5, fps = 30) {
  const st = createMotionTracker(), base = scene(), f = new Uint8Array(W * H), evs = [], n = Math.round(dur * fps);
  for (let i = 0; i < 20; i++) { const p = path(0); draw(f, base, p[0], p[1], p[2]); trackFrame(st, f, i / fps); }
  for (let i = 0; i <= n + 10; i++) { const p = path(Math.min(1, i / n)); draw(f, base, p[0], p[1], p[2]); const e = trackFrame(st, f, (20 + i) / fps); if (e) evs.push({ ...e, at: (20 + i) / fps }); }
  return evs;
}
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));

test('classical tracker: still frames give no swing', () => {
  assert.equal(swingEvents(() => [46, 30, 1.4]).length, 0);
});

test('classical tracker names the stroke and fires early in the swing', () => {
  const cases = [
    ['drive', (u) => { const e = ease(u); return [58 - 18 * e, 8 + 44 * e, 1.4]; }, (s) => s.kind === 'drive' && Math.abs(s.aim) < 25],
    ['cut', (u) => { const e = ease(u); return [40 + 34 * e, 26 + 4 * e, 0.2]; }, (s) => s.kind === 'cut'],
    ['pull', (u) => { const e = ease(u); return [70 - 60 * e, 24 + 4 * e, 0.2]; }, (s) => s.kind === 'pull'],
    ['defence', (u) => { const e = ease(u); return [46 - 2 * e, 34 + 8 * e, 1.5]; }, (s) => s.kind === 'defence'],
  ];
  for (const [name, path, ok] of cases) {
    const evs = swingEvents(path, name === 'defence' ? 0.6 : 0.5);
    const commit = evs.find((e) => e.type === 'commit');
    const done = evs.find((e) => e.type === 'swing');
    assert.ok(commit && done, `${name}: events ${evs.map((e) => e.type)}`);
    // the stroke is chosen at the commit (mid-swing) and the end of the motion agrees
    for (const e of [commit, done]) assert.ok(ok(swingToStroke(e, 'right')), `${name} ${e.type}: ${JSON.stringify(swingToStroke(e, 'right'))}`);
    // the swing starts at t = 20/30 s; the commit must come within ~0.3 s so the stroke can still meet the ball
    if (name !== 'defence') assert.ok(commit.at - 20 / 30 < 0.3, `${name}: commit late ${commit.at - 20 / 30}`);
    if (name === 'cut') assert.equal(swingToStroke(commit, 'left').kind, 'pull', 'a left-hander mirrors');
  }
});

test('One-Euro filter smooths jitter and follows motion', () => {
  const f = new OneEuro(1.2, 0.05), r = rng(3);
  let errStill = 0;
  for (let i = 0; i < 120; i++) errStill = Math.max(errStill, i > 30 ? Math.abs(f.filter(1 + (r() - 0.5) * 0.04, i / 60) - 1) : (f.filter(1 + (r() - 0.5) * 0.04, i / 60), 0));
  assert.ok(errStill < 0.012, `still jitter ${errStill}`);
  let y = 0;
  for (let i = 0; i < 60; i++) y = f.filter(1 + i * 0.05, (120 + i) / 60);
  assert.ok(Math.abs(y - (1 + 59 * 0.05)) < 0.3, `lag ${y}`);   // ramp of 3 units/s: < 0.1 s behind
});

test('spin: side-spin turns the ball off the pitch the right way (off-break into a right-hander)', () => {
  const turn = (w) => {
    const v = [0, 0, 0];
    solveRelease([19.3, -0.3, 1.95], [3.6, -0.2], 23, w, 0, v);
    const s = launch(createBall(), [19.3, -0.3, 1.95], v, w);
    let yb = 0;
    while (s.x > 0) { const b = s.bounces; stepBall(s, STEP); if (s.bounces > b && b === 0) yb = s.y; }
    return s.y - yb;
  };
  const off = turn([-170, 50, -30]), leg = turn([170, 50, 30]);
  assert.ok(off > 0.08 && off < 0.35, `off-break ${off}`);   // towards leg (+y) for a right-hander
  assert.ok(leg < -0.08 && leg > -0.35, `leg-break ${leg}`);
});
