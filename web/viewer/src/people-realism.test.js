// What makes the people of Dream Lake City move like people, measured on the pure parts: hands that reach what they
// hold, eyes that lead the head, blinks that are never in step, feet that stay where they are put.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RealisticAvatar, REST } from './bungalow-live/avatar.js';
import { limbReach, poseHelm, poseRowing, strokeLean, wheelGrip } from './lake-city/boat-pose.js';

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
