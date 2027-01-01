// What makes the people of Dream Lake City move like people, measured on the pure parts: hands that reach what they
// hold, eyes that lead the head, blinks that are never in step, feet that stay where they are put.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RealisticAvatar, REST } from './bungalow-live/avatar.js';
import { limbReach, poseHelm, poseRowing, strokeLean, wheelGrip } from './lake-city/boat-pose.js';
import { createCastMaterial, FigureMesh, LAYER } from './dream-city/cast.js';
import { CastAir, airUniforms, smoothCaps } from './dream-city/cast-life.js';
import { SEAT_BACK, planSeat, settleHands } from './lake-city/seat-sequence.js';
import { B as BONE, characterTelemetry, loadPeopleAssets, restHand, settleShoulders } from './lake-city/people-kit.js';
import { AvatarLook } from './lake-city/avatar-look.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const local = (av, bone) => { const p = bone.getWorldPosition(V(0, 0, 0)); return av.group.worldToLocal(p); };

// a rowboat's oars: locks ahead of the rower at the gunwale, handles inboard of them. Rower frame: -Z ahead.
const LOCK = [0.64, 0.22, -0.30], INBOARD = 0.50;
function oars(hull, seat, phase, out) {
  const sweep = -Math.cos(phase), a = 0.20 - 0.50 * sweep, lift = -0.04 * Math.sin(phase);
  const turn = hull.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI));
  for (const side of [-1, 1]) {
    const h = V(side * (LOCK[0] - Math.cos(a) * INBOARD), LOCK[1] + lift + 0.03, LOCK[2] - Math.sin(a) * INBOARD), ax = V(side * LOCK[0], LOCK[1], LOCK[2]).sub(h).normalize();
    out[side < 0 ? 'left' : 'right'] = h.applyQuaternion(turn).add(seat); out[side < 0 ? 'leftAxis' : 'rightAxis'] = ax.applyQuaternion(turn);
  }
  out.sweep = sweep; out.drive = Math.max(0, Math.sin(phase)); return out;
}

test('limb reach: exact inside the arm, straight and short beyond it, the elbow on the asked side', () => {
  const mid = V(0, 0, 0), end = V(0, 0, 0), a = REST.uArmLen, b = REST.fArmLen;
  for (const t of [V(0.1, -0.3, -0.25), V(0.2, 0.05, -0.4), V(-0.1, -0.2, 0.1)]) {
    const miss = limbReach(V(0, 0, 0), t, V(0.4, -0.7, 0.4), a, b, mid, end);
    assert.ok(miss < 1e-9 && end.distanceTo(t) < 1e-9); assert.ok(Math.abs(mid.length() - a) < 1e-9 && Math.abs(mid.distanceTo(end) - b) < 1e-9);
    const off = mid.clone().addScaledVector(t, -mid.dot(t) / t.lengthSq()); assert.ok(off.dot(V(0.4, -0.7, 0.4)) > 0);
  }
  const miss = limbReach(V(0, 0, 0), V(0, 0, -2), V(0, -1, 0), a, b, mid, end); assert.ok(miss > 1.4 && end.length() < a + b && end.length() > (a + b) * 0.99);
  limbReach(V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), a, b, mid, end); assert.ok(Number.isFinite(mid.x + mid.y + mid.z + end.x + end.y + end.z));
});

for (const preset of ['nathan', 'companion']) test(`rowing: ${preset} keeps both palms on the oars through the stroke, on a rolling hull`, () => {
  const av = new RealisticAvatar(preset), o = {}; let leanCatch = 0, leanFinish = 0, bendCatch = 0, bendFinish = 0, seatDrift = 0; const last = V(0, 0, 0); let jump = 0, n = 0;
  for (let k = 0; k <= 120; k++) {
    const phase = (k / 120) * TAU, hull = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05 * Math.sin(phase * 2), 0.8, 0.09 * Math.sin(phase * 3), 'YXZ')), seat = V(12, -1.0 + 0.05 * Math.sin(phase), 40); oars(hull, seat, phase, o);
    const r = poseRowing(av, { dt: 1 / 60, seat, hull, leftHand: o.left, rightHand: o.right, leftAxis: o.leftAxis, rightAxis: o.rightAxis, sweep: o.sweep, drive: o.drive });
    assert.ok(r.left < 0.012 && r.right < 0.012, `palms off the oars by ${r.left.toFixed(3)} / ${r.right.toFixed(3)} m at ${phase.toFixed(2)}`);
    for (const [arm, side] of [[av.armL, -1], [av.armR, 1]]) {
      const sh = local(av, arm.shoulder), el = local(av, arm.elbow), wr = local(av, arm.wrist); assert.ok(el.y < sh.y + 0.02, 'elbows hang below the shoulders'); assert.ok(el.x * side > 0.12, `elbow outside the ribs, ${el.x}`); assert.ok(wr.z < 0.02, 'hands stay ahead of the body');
      const q = arm.wrist.quaternion, bend = 2 * Math.acos(Math.min(1, Math.abs(q.w))); assert.ok(bend < 0.9, `wrist bent ${bend.toFixed(2)} rad`);
    }
    for (const leg of [av.legL, av.legR]) { const kn = local(av, leg.knee), an = local(av, leg.ankle); assert.ok(kn.y > an.y && an.y > 0.06 && an.y < 0.16, `foot on the boards ${an.y}`); assert.ok(leg.knee.rotation.x < 0.02); }
    const hip = local(av, av.hips), lean = r.lean, el = 2 * Math.acos(Math.min(1, Math.abs(av.armL.elbow.quaternion.w)));
    if (k === 0) { leanCatch = lean; bendCatch = el; } if (k === 60) { leanFinish = lean; bendFinish = el; }
    if (n++) { const e = local(av, av.armL.elbow); jump = Math.max(jump, e.distanceTo(last)); last.copy(e); } else last.copy(local(av, av.armL.elbow));
    seatDrift = Math.max(seatDrift, Math.abs(hip.y - (0.36 + REST.thighRadius + 0.015 + 0.01) * (av.rig.scale.x)));
  }
  assert.ok(leanCatch > 0.3 && leanFinish < -0.1, `leans into the catch ${leanCatch.toFixed(2)} and back at the finish ${leanFinish.toFixed(2)}`);
  assert.ok(bendFinish > bendCatch + 0.6, 'arms straight at the catch, drawn in at the finish'); assert.ok(jump < 0.05, `no elbow pop: ${jump.toFixed(3)} m in one of 120 steps`); assert.ok(seatDrift < 0.02, `sits on the thwart: ${seatDrift}`);
});

test('rowing: a handle out of reach straightens the arm and never breaks the body', () => {
  const av = new RealisticAvatar('nathan'), hull = new THREE.Quaternion(), seat = V(0, 0, 0);
  const r = poseRowing(av, { seat, hull, leftHand: V(-0.3, 0.2, -3), rightHand: V(0.3, 0.2, -3), facing: 'bow', sweep: -1 }); assert.ok(r.left > 1 && r.lean <= 0.82);
  poseRowing(av, { seat, hull, leftHand: V(NaN, 0, 0), rightHand: V(0.2, 0.2, 0.1), sweep: NaN, drive: Infinity, dt: NaN });
  poseRowing(av, { seat, hull, leftHand: V(-0.2, 0.2, -0.4), rightHand: V(0.2, 0.2, -0.4) }); for (const b of av.bones) for (const x of b.quaternion.toArray()) assert.ok(Number.isFinite(x), b.name);
  for (let s = -1; s < 1; s += 0.01) assert.ok(Math.abs(strokeLean(s + 0.01) - strokeLean(s)) < 0.02);
});

test('helm: the hands shuffle round a turning wheel, one of them always holding', () => {
  const av = new RealisticAvatar('nathan'), hull = new THREE.Quaternion(), seat = V(0, 0, 0), wheel = { center: V(0, 0.32, -0.40), axis: V(0, 0.42, 0.90).normalize(), radius: 0.17, angle: 0 }, a = {}, b = {}; let prev = null;
  for (let t = -4; t <= 4.001; t += 0.02) {
    wheelGrip(t, false, a); wheelGrip(t, true, b); assert.ok(Math.min(a.lift, b.lift) < 1e-9, 'never both off the rim'); assert.ok(a.angle > -1.0 && a.angle < 0.36 && b.angle < 1.0 && b.angle > -0.36);
    if (prev) { if (!prev[1] && !a.lift) assert.ok(Math.abs(a.angle - prev[0] - 0.02) < 1e-9, 'a holding hand goes with the rim'); assert.ok(Math.abs(a.angle - prev[0]) < 0.13); } prev = [a.angle, a.lift];
    wheel.angle = t; const r = poseHelm(av, { seat, hull, wheel, steer: Math.max(-1, Math.min(1, t)), throttle: 0.5 }); assert.ok(r.left < 0.02 && r.right < 0.02, `hands ${r.left} ${r.right} at ${t}`);
    for (const [arm, side] of [[av.armL, -1], [av.armR, 1]]) { const e = local(av, arm.elbow); assert.ok(e.x * side > 0.05 && e.y < local(av, arm.shoulder).y + 0.02); }
  }
  wheelGrip(0, false, a); wheelGrip(0, true, b); assert.ok(Math.abs(a.angle) < 1e-9 && Math.abs(b.angle) < 1e-9 && !a.lift && !b.lift);
});

// ---------------------------------------------------------------------------------------------------------- the gait
const { createSculptedPerson, stepPersonPose, B } = await import('./lake-city/people-kit.js');
const { ankleRoll, GAIT, PeopleGait } = await import('./lake-city/people-gait.js');
const { BLINK, EYE_YAW, LiveFace, aimAhead } = await import('./lake-city/live-face.js');

/** Walks a kit figure along a path and measures, from its bones alone, how far the part of the foot that carries weight moves over the ground. */
function stroll(p, { fps = 60, speed = () => 0.9, turn = () => 0, secs = 12, hs = 1, stride = 1.0, grade = 0 }) {
  const dt = 1 / fps, v = V(0, 0, 0), feet = [0, 1].map(() => ({ x: 0, z: 0, on: false, slide: 0, worst: 0, n: 0, air: 0 })), out = { slide: 0, under: 0, steps: 0, minKnee: 9, maxKnee: 0, pelvis: [9, -9], jump: 0, end: null }; let x = 0, z = 0, yaw = 0, phase = 0, last = null;
  for (let i = 0; i < secs * fps; i++) {
    const t = i * dt, s = speed(t); yaw += turn(t) * dt; x -= Math.sin(yaw) * s * dt; z -= Math.cos(yaw) * s * dt; const mb = Math.min(1, Math.sqrt(s / 0.9)); if (mb > 0.01) phase += (s * dt / (stride * hs)) * TAU;
    p.root.position.set(x, 3 + grade * -z, z); p.root.rotation.set(0, yaw, 0); stepPersonPose(p, dt, t, { mode: 'walk', phase: 1, walkPhase: phase, moveBlend: mb, curSpeed: s, bodyYaw: yaw }); p.root.updateMatrixWorld(true);
    for (let k = 0; k < 2; k++) {
      const f = p.gait.f[k], bone = p.bones[k ? B.FOOT_R : B.FOOT_L], e = feet[k]; const ground = 3 + grade * -f.z;
      // whichever of heel and ball is lower carries the weight
      const heel = v.set(0, -GAIT.ankle, GAIT.heel).applyMatrix4(bone.matrixWorld).clone(), ball = V(0, -GAIT.ankle, GAIT.ball).applyMatrix4(bone.matrixWorld), which = heel.y < ball.y ? 0 : 1, c = which ? ball : heel;
      if (t > 1) out.under = Math.max(out.under, 3 - grade * z - Math.min(heel.y, ball.y) - Math.abs(grade) * 0.6);
      if (f.air) { e.on = false; } else { if (!e.on || e.which !== which) { e.on = true; e.which = which; e.x = c.x; e.z = c.z; out.steps++; } else if (t > 1) out.slide = Math.max(out.slide, Math.hypot(c.x - e.x, c.z - e.z)); }
      const kn = -p.bones[k ? B.SHIN_R : B.SHIN_L].rotation.x; if (t > 1) { out.minKnee = Math.min(out.minKnee, kn); out.maxKnee = Math.max(out.maxKnee, kn); } void ground;
    }
    const hy = p.bones[B.HIPS].position.y; if (t > 2) { out.pelvis[0] = Math.min(out.pelvis[0], hy); out.pelvis[1] = Math.max(out.pelvis[1], hy); if (last !== null) out.jump = Math.max(out.jump, Math.abs(hy - last)); } last = hy;
  }
  out.end = p.bones.map((b) => b.quaternion.toArray()).flat(); return out;
}
const kitPerson = (over = {}) => createSculptedPerson({ id: 'test', skinMesh: 'skin_male_young', garment: 'garment_modern_shirt', hair: 'hair_man_modern', heightScale: 1, ...over }, null, { materials: [] });

test('a walking resident plants the feet: under 1 cm of slide a stance at any pace and frame rate, turning, and uphill', () => {
  for (const [name, o] of [['stroll 60', {}], ['30 fps', { fps: 30 }], ['120 fps', { fps: 120 }], ['slow', { speed: () => 0.45, stride: 0.8 }], ['brisk', { speed: () => 1.35, stride: 1.25 }], ['curve', { turn: () => 0.5 }], ['ramp', { grade: 0.08 }], ['stop and go', { speed: (t) => 0.9 * Math.min(1, Math.max(0, Math.sin(t * 0.9) * 2)), secs: 20 }]]) {
    const r = stroll(kitPerson(), o); assert.ok(r.slide < 0.01, `${name}: a planted foot slid ${(r.slide * 100).toFixed(2)} cm`); assert.ok(r.under < 0.012, `${name}: feet ${(r.under * 100).toFixed(1)} cm under the ground`);
    assert.ok(r.steps > 10 && r.minKnee > -0.05 && r.maxKnee > 0.5 && r.maxKnee < 1.5, `${name}: knees ${r.minKnee.toFixed(2)}..${r.maxKnee.toFixed(2)}`); assert.ok(r.pelvis[1] - r.pelvis[0] < 0.095, `${name}: pelvis moves ${(r.pelvis[1] - r.pelvis[0]).toFixed(3)} m`);
  }
});
test('back in the picture after walking on unseen, the feet start under the body, not where they last stood', () => {
  const back = (reset, gap, ph) => {
    const p = kitPerson(); let z = 0, t = 0, worst = 0;
    const step = () => { z -= 0.9 / 60; ph += (0.9 / 60) * TAU; t += 1 / 60; p.root.position.set(0, 0, z); stepPersonPose(p, 1 / 60, t, { mode: 'walk', phase: 1, walkPhase: ph, moveBlend: 1, curSpeed: 0.9, bodyYaw: 0 }); };
    for (let i = 0; i < 180; i++) step();
    p.gait.maxSlide = 0; z -= gap; ph += gap * TAU; if (reset) p.gait.reset();
    for (let i = 0; i < 90; i++) { step(); worst = Math.max(worst, p.gait.maxSlide, p.gait.f[0].slide, p.gait.f[1].slide); }
    return worst;
  };
  // (2 cm: the first step after a start; from the second on it is under 1 cm, as above)
  let kept = 0, lost = 0; for (const gap of [0.3, 0.5, 0.65]) for (const ph of [0, 1.5, 3, 4.5]) { kept = Math.max(kept, back(true, gap, ph)); lost = Math.max(lost, back(false, gap, ph)); }
  assert.ok(kept < 0.02, `slid ${(kept * 100).toFixed(1)} cm`); assert.ok(lost > 0.5, 'without the reset the feet are dragged along');
});
test('the hip of the leading leg goes forward and the shoulders turn against it', () => {
  const p = kitPerson(); let hip = 0, sh = 0; stroll(p, { secs: 3 });
  for (let i = 0; i < 60; i++) { const ph = i / 60 * TAU; stepPersonPose(p, 1 / 60, 3, { mode: 'walk', walkPhase: ph, moveBlend: 1, bodyYaw: 0, feet: false }); p.root.rotation.set(0, 0, 0); p.root.updateMatrixWorld(true); const z = (b) => p.bones[b].getWorldPosition(V(0, 0, 0)).z; const lead = Math.sin(ph); hip += lead * (z(B.THIGH_R) - z(B.THIGH_L)); sh += lead * (z(B.UARM_R) - z(B.UARM_L)); }
  assert.ok(hip > 0.2, `left hip ahead with the left leg: ${hip}`); assert.ok(sh < -0.2, `left shoulder back with it: ${sh}`);
});
test('someone standing turns by stepping, one foot at a time, and comes to rest square under the hips', () => {
  const p = kitPerson(); let both = 0, yaw = 0; for (let i = 0; i < 600; i++) { yaw = Math.min(1.8, i * 0.01); p.root.rotation.set(0, yaw, 0); p.root.position.set(0, 0, 0); stepPersonPose(p, 1 / 60, i / 60, { mode: 'idle', bodyYaw: yaw }); if (p.gait.f[0].air && p.gait.f[1].air) both++; }
  assert.equal(both, 0); assert.ok(p.gait.steps >= 4 && p.gait.steps < 20, `${p.gait.steps} steps`); for (const f of p.gait.f) assert.ok(!f.air && Math.abs(f.yaw - yaw) < 0.55 && Math.hypot(f.x, f.z) < 0.2);
  const o = V(0, 0, 0); ankleRoll(0, 1, o); assert.ok(o.length() < 1e-9); ankleRoll(-0.5, 1, o); assert.ok(o.y > 0.03 && o.z < 0, 'the ankle rises and goes forward over the ball'); ankleRoll(0.3, 1, o); assert.ok(o.y > 0);
});

// ---------------------------------------------------------------------------------------------------------- the eyes
test('blinks: uneven, whole, about a dozen to twenty a minute, and never in step between people', () => {
  const N = 12, F = Array.from({ length: N }, (_, i) => new LiveFace(i + 1)), dt = 1 / 60; let together = 0, any = 0; const gaps = []; const lastAt = new Float64Array(N), full = new Set();
  for (let i = 0; i < 600 / dt; i++) { let shut = 0; for (let k = 0; k < N; k++) { const f = F[k], b = f.blinks; f.update(dt, 0, 0); if (f.blinks > b) { gaps.push(i * dt - lastAt[k]); lastAt[k] = i * dt; } if (f.shut > 0.98) full.add(k); if (f.shut > 0.5) shut++; } if (shut) any++; if (shut > 3) together++; }
  const rate = F.reduce((s, f) => s + f.rate, 0) / N, mean = gaps.reduce((a, b) => a + b, 0) / gaps.length, sd = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length); assert.ok(rate > 11 && rate < 22, `${rate.toFixed(1)} a minute`); assert.ok(sd / mean > 0.45, `spread ${(sd / mean).toFixed(2)}`); assert.equal(full.size, N, 'everybody shuts the eyes fully'); assert.ok(together / any < 0.01, `in step ${together} of ${any}`);
  const len = BLINK.down + BLINK.shut + BLINK.up; assert.ok(len > 0.2 && len < 0.4 && BLINK.up > BLINK.down * 1.5);
});
test('the eyes arrive before the head: gaze leads a turn, then turns back in the head to hold the point', () => {
  const f = new LiveFace(3), dt = 1 / 60; let head = 0, eyeAt = null, headAt = null, peak = 0; for (let i = 0; i < 90; i++) f.update(dt, 0, 0, 0, 0, 1);
  for (let i = 0; i < 180; i++) { head += (0.7 - head) * (1 - Math.exp(-3 * dt)); f.update(dt, head, 0, 0.7, 0, 1); const gaze = head + f.eyeYaw; peak = Math.max(peak, f.eyeYaw); if (eyeAt === null && Math.abs(gaze - 0.7) < 0.12) eyeAt = i * dt; if (headAt === null && Math.abs(head - 0.7) < 0.12) headAt = i * dt; assert.ok(Math.abs(f.eyeYaw) <= EYE_YAW + 1e-6); }
  assert.ok(eyeAt !== null && headAt - eyeAt > 0.2, `eyes ${eyeAt}, head ${headAt}`); assert.ok(peak > 0.35 && Math.abs(f.eyeYaw) < 0.1, `eyes back in the middle: ${f.eyeYaw}`);
  let h = 0.2; const target = 0.6, h1 = h + (target - h) * (1 - Math.exp(-3 * dt)); assert.ok(Math.abs(aimAhead(h1, h, dt) - target) < 0.02, 'the follower\'s target is found from its motion');
});
test('the same person lives the same minute at 30, 60 and 120 frames a second', () => {
  const run = (fps) => { const f = new LiveFace(9), dt = 1 / fps, at = []; for (let i = 0; i < 60 * fps; i++) { const b = f.blinks; f.update(dt, 0, 0, 0, 0, 1); if (f.blinks > b) at.push((i + 1) * dt); } return { at, n: f.blinks, j: f.jumps }; }, a = run(30), b = run(60), c = run(120);
  assert.ok(Math.abs(a.n - c.n) <= 1 && Math.abs(b.n - c.n) <= 1, `${a.n} ${b.n} ${c.n}`); for (let i = 0; i < Math.min(8, a.at.length); i++) assert.ok(Math.abs(a.at[i] - c.at[i]) < 0.12, `blink ${i}: ${a.at[i]} ${c.at[i]}`);
  const legs = [30, 60, 120].map((fps) => stroll(kitPerson(), { fps, secs: 6 })); for (const l of legs) assert.ok(Math.abs(l.pelvis[0] - legs[2].pelvis[0]) < 0.012, 'the pelvis dips the same');
});

test('loose cloth answers the shared gusts alike at 30, 60 and 120 frames a second, and settles', () => {
  const run = (fps) => {
    const air = new CastAir(), res = { x: 12, y: -18, yaw: 0.7, u: { uAir: { value: new THREE.Vector4() } } }, dt = 1 / fps; let most = 0;
    for (let i = 0; i < 12 * fps; i++) { air.begin([res], dt, 40 + i * dt, 0, 1); air.step(res, dt, false); most = Math.max(most, Math.hypot(res.air.x, res.air.z)); }
    return { x: res.air.x, z: res.air.z, most };
  };
  const a = run(30), b = run(60), c = run(120);
  for (const q of [a, c]) assert.ok(Math.hypot(q.x - b.x, q.z - b.z) < 0.004, `cloth differs by ${Math.hypot(q.x - b.x, q.z - b.z)} m`);
  assert.ok(b.most > 0.01 && b.most <= 0.1201, `lean ${b.most}`);
});

test('rain soaks clothes slowly, an umbrella keeps them nearly dry, a roof dries them', () => {
  const air = new CastAir(), mk = (umb) => { const r = { x: 0, y: 0, yaw: 0, u: { uAir: { value: new THREE.Vector4() } } }; r.air = air.make(); r.air.umb = umb; return r; };
  const open = mk(0), under = mk(1); air.rain = 1;
  for (let i = 0; i < 60 * 40; i++) { air.step(open, 1 / 60, false); air.step(under, 1 / 60, false); }
  assert.ok(open.u.uAir.value.z > 0.9 && under.u.uAir.value.z < 0.13);
  const wet = open.u.uAir.value.z; for (let i = 0; i < 60 * 60; i++) air.step(open, 1 / 60, true);
  assert.ok(open.u.uAir.value.z < wet * 0.5);
});

test('the figure shader takes the weather and light passes, and the classical figures keep their own', () => {
  const src = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
  const everyday = createCastMaterial(airUniforms()), a = src(); everyday.onBeforeCompile(a);
  assert.ok(a.uniforms.uAir && a.vertexShader.includes('uniform vec4 uAir;') && a.fragmentShader.includes('uAir.z'));
  assert.ok(a.fragmentShader.includes('isnan'), 'the guard against a bad pixel stays');
  const own = createCastMaterial({}, { fragment: (s) => s, vertex: (s) => s }), b = src(); own.onBeforeCompile(b);
  assert.ok(!b.fragmentShader.includes('uAir') && !b.vertexShader.includes('uAir'));
  assert.notEqual(everyday.customProgramCacheKey(), own.customProgramCacheKey());
});

test('shoulders settle by the same amount on both sides and the arms keep their length', () => {
  const av = new RealisticAvatar('nathan'), at = (n) => av.bones.find((b) => b.name === n), L = at('uarmL'), R = at('uarmR');
  const x0 = L.position.x, f0 = at('farmL').position.length(); settleShoulders(av.bones, 0.024, 0.008);
  assert.ok(Math.abs(L.position.x + R.position.x) < 1e-6 && Math.abs(Math.abs(x0 - L.position.x) - 0.024) < 1e-9);
  assert.equal(at('farmL').position.length(), f0);
});

test('the character telemetry adds up faces, blinks and foot slide', () => {
  const f = new LiveFace(4); for (let i = 0; i < 3600; i++) f.update(1 / 60, 0, 0);
  const t = characterTelemetry([[{ face: f, gait: { steps: 7, maxSlide: 0.004 } }, { }], null], f);
  assert.equal(t.count, 3); assert.equal(t.activeFaces, 2); assert.equal(t.steps, 7); assert.equal(t.maxFootSlideCm, 0.4);
  assert.ok(t.blinksPerMinute >= 6 && t.blinksPerMinute <= 32, `${t.blinksPerMinute}`);
});

test('hands stay on the thighs when the feet are planted on lower ground', () => {
  for (const drop of [0, 0.12, 0.3]) {
    const av = new RealisticAvatar('nathan'); av.group.rotation.y = 0.9; av.updateSeatedRelax(1 / 60, { style: 'chair', blend: 1, seatTop: 0.5 });
    for (const leg of [av.legL, av.legR]) leg.hip.rotation.x -= drop;      // what the planter does to the thighs
    settleHands(av);
    av.group.updateMatrixWorld(true);
    for (const [arm, leg] of [[av.armL, av.legL], [av.armR, av.legR]]) {
      const h = leg.hip.getWorldPosition(V(0, 0, 0)), d = leg.knee.getWorldPosition(V(0, 0, 0)).sub(h).normalize(), p = arm.wrist.getWorldPosition(V(0, 0, 0)).sub(h);
      const off = p.clone().addScaledVector(d, -p.dot(d)).length() - REST.thighRadius;
      assert.ok(Math.abs(off - 0.03) < 0.012, `wrist ${(off * 100).toFixed(1)} cm above the thigh at ${drop}`); assert.ok(p.y > 0 || drop > 0.2);
      const f = arm.socket.getWorldPosition(V(0, 0, 0)).sub(h), palm = f.clone().addScaledVector(d, -f.dot(d)).length() - REST.thighRadius; assert.ok(Math.abs(palm) < 0.05, `palm ${palm}`);
    }
  }
});

test('sleeve heads are smoothed without moving the rest of the garment', () => {
  // a sheet over the shoulder with a ridge across it; the arm takes over from x = 0.17
  const n = 21, pos = [], idx = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) pos.push(0.05 + i * 0.01, 1.2 + j * 0.0155, -0.05 + (Math.abs(i - 12) < 2 ? 0.012 : 0));
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const m = { pos: Float32Array.from(pos), idx }, was = m.pos.slice(); smoothCaps(m, { v0: 0, v1: n * n, i0: 0, i1: idx.length }, 0.02, (i) => Math.min(1, Math.max(0, (was[i * 3] - 0.13) / 0.05)));
  let ridge = 0; for (let i = 0; i < n * n; i++) { if (was[i * 3 + 1] < 1.25 || was[i * 3] < 0.09) for (let c = 0; c < 3; c++) assert.equal(m.pos[i * 3 + c], was[i * 3 + c]); if (Math.abs(was[i * 3 + 1] - 1.4) < 0.02) ridge = Math.max(ridge, m.pos[i * 3 + 2] + 0.05); }
  assert.ok(ridge < 0.007, `ridge ${ridge}`);
});

test('kit hair knows its hairline, and the skin shader its roots', () => {
  const G = loadPeopleAssets(); let caps = 0;
  for (const [k, g] of Object.entries(G)) if (k.startsWith('hair_')) {
    const a = g.attributes.aRim, p = g.attributes.position; assert.equal(a.count, p.count); let lo = 0, hi = 0, crown = 1; for (let i = 0; i < a.count; i++) { const v = a.getX(i); if (v < 0.02) lo++; if (v > 0.98) hi++; if (p.getY(i) > 1.78) crown = Math.min(crown, v); }
    assert.ok(lo > 30 && hi > a.count * 0.2 && crown > 0.9, `${k}: ${lo} on the rim, ${hi} inside, crown ${crown}`); caps++;
  }
  assert.ok(caps >= 5);
  const av = new RealisticAvatar('nathan'); new AvatarLook(av); const r = av.skinMesh.geometry.attributes.lcRoots, p = av.skinMesh.geometry.attributes.position; let on = 0;
  for (let i = 0; i < r.count; i++) if (r.getX(i) > 0.02) { on++; assert.ok(p.getY(i) > 1.52, 'roots only on the head'); }
  assert.ok(on > 200, `${on} skin vertices carry roots`);
});

test('fingers lie side by side in the rest shape: no gap between them, and a hanging hand stays bent', () => {
  const G = loadPeopleAssets();
  for (const k of Object.keys(G).filter((q) => q.startsWith('skin_'))) for (const [mid, side] of [[BONE.MID_L, -1], [BONE.MID_R, 1]]) {
    const p = G[k].attributes.position, si = G[k].attributes.skinIndex, sw = G[k].attributes.skinWeight, z = [], pts = [];
    for (let i = 0; i < p.count; i++) { let w = 0; for (const g of ['getX', 'getY', 'getZ', 'getW']) if (si[g](i) === mid) w += sw[g](i); if (w > 0.5) pts.push([p.getX(i) * side, p.getY(i), p.getZ(i)]); }
    for (const q of pts) z.push(q[2]);
    z.sort((a, b) => a - b); const gap = Math.max(...z.slice(1).map((q, i) => q - z[i]));
    assert.ok(gap < 0.006, `${k}: widest gap between two fingers ${(gap * 1000).toFixed(1)} mm`);
    assert.ok(z[z.length - 1] - z[0] < 0.085, `${k}: the four fingers together ${((z[z.length - 1] - z[0]) * 1000).toFixed(0)} mm wide`);
  }
  const grip = new THREE.Object3D(), mid = new THREE.Object3D(), thumb = new THREE.Object3D(); restHand(grip, mid, thumb, V(0, 0, 1), false, 0); assert.equal(grip.quaternion.w, 1);
  restHand(grip, mid, thumb, V(0, 0, 1), false, 1); const open = 2 * Math.acos(grip.quaternion.w); assert.ok(open > 0.2 && open < 0.7, 'opened by a part of the bend the mesh is built with, not flat');
});

test('the kit faces close their lips: the open edges of the mouth meet within half a millimetre', () => {
  const G = loadPeopleAssets();
  for (const k of ['skin_female', 'skin_male_young', 'skin_male_sober', 'skin_boy']) {
    const p = G[k].attributes.position, L = k === 'skin_boy' ? 1.5954 : 1.5964, y = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (Math.abs(x) < 0.0075 && Math.abs(p.getY(i) - L) < 0.0027 && p.getZ(i) < -0.13 && p.getZ(i) > -0.1606 - (k === 'skin_boy' ? 0.004 : 0)) y.push(p.getY(i)); }
    assert.ok(y.length >= 6 && Math.max(...y) - Math.min(...y) < 0.0005, `${k}: ${y.length} vertices, ${((Math.max(...y) - Math.min(...y)) * 1000).toFixed(2)} mm apart`);
  }
});

test('a bench: the hips go to the backrest and each foot has its place under the knees', () => {
  const seat = { position: V(3, 0, -2), yaw: 0.7, seatH: 0.47, bench: { halfLen: 0.88, halfDepth: 0.28, armU: 0.72, armTop: 0.64, armV0: -0.24, armV1: 0.2, seatV: 0.04 } }, plan = planSeat(seat, V(4, 0, -4));
  const f = V(-Math.sin(0.7), 0, -Math.cos(0.7)), base = seat.position.clone().addScaledVector(f, -0.04), v = plan.slot.clone().sub(base).dot(f); assert.ok(Math.abs(v - SEAT_BACK) < 1e-9 && v < 0);
  assert.equal(plan.feet.length, 2); for (const [x, z] of plan.feet) { const d = V(x, 0, z).sub(base).dot(f); assert.ok(d > 0.34 && d < 0.46, `the ankle ${d.toFixed(2)} m ahead of the bench's middle: clear of its front edge, near the shin's plumb line`); assert.ok(d < plan.stand.clone().sub(base).dot(f) - 0.1); }
  assert.equal(planSeat({ position: V(0, 0, 0), yaw: 0 }, V(0, 0, -2)).feet, null, 'chairs keep the feet where the walk ended');
});

test('recomputed cloth normals keep to the side of the vertices around them: one askew normal is no chip in the cloth', () => {
  const m = new FigureMesh(25, 32), up = [0, 1, 0], id = [];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) id.push(m.vert(i * 0.02, 0, j * 0.02, ...(i === 2 && j === 2 ? [0.95, -0.31, 0] : up), [1, 0, 0], LAYER.cloth * 48, 0));
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const a = id[j * 5 + i], b = a + 1, c = a + 5, d = c + 1; m.tri(a, c, b); m.tri(b, c, d); }
  m.renormal({ v0: 0, v1: 25, i0: 0, i1: m.ni }, () => 0.9, true);
  for (let v = 0; v < 25; v++) assert.ok(m.nrm[v * 3 + 1] > 100, `vertex ${v}: ${[...m.nrm.slice(v * 3, v * 3 + 3)]}`);
});
