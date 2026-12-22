// Dream Lake City — Himshikhar Cricket: the bat's path through a stroke (pure maths, no DOM/GL).
//
// A stroke is an arc: the sweet spot swings about a pivot near the batter's shoulders in a plane spanned by the bat
// axis at contact (r) and the direction the face is travelling at contact (t, = the face normal). The plan puts the
// sweet spot on the point where the ball will be when the batter means to hit it, at the time the batter means to hit
// it; the ball-flight physics then decides what really happens: a well-timed swing meets the ball in the middle, an
// early one meets it rising with the face turned up (in the air, to leg), a late one low with the face shut, and a
// badly misjudged one misses, takes an edge, the toe or the splice. Downswing angle follows u^k so the bat accelerates
// smoothly into the ball; the follow-through decays exponentially from the contact speed.

import { BAT } from './cricket-ball.js';
import { offSign } from './cricket-rules.js';

const D2R = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Front-foot / back-foot hitting zone (metres in front of the stumps) for a stroke and the ball's pitching point. */
export function hittingX(kind, bounceX) {
  const full = !(bounceX > 6.2);
  if (kind === 'cut' || kind === 'pull') return 0.82;
  if (kind === 'sweep') return 1.75;
  if (kind === 'defence') return full ? 1.55 : 0.95;
  return full ? 1.65 : 1.05;
}

function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; }
function cross(a, b, o) { o[0] = a[1] * b[2] - a[2] * b[1]; o[1] = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; return o; }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Plan a stroke.
 *  stroke   { kind: 'drive'|'defence'|'cut'|'pull'|'sweep'|'leave', aim (field angle deg, + off side), power, loft }
 *  hand     'right' | 'left'
 *  tContact sim time the batter means to hit the ball
 *  path     { at(t, out) -> pitch position, timeAtX(x) -> t | NaN, bounceX }
 *  opts     { lateralError (m), reach: [yMin, yMax] relative to the leg stump line, stanceY }
 * Returns a swing object for swingPose, or null for a leave.
 */
export function planSwing(stroke, hand, tContact, path, opts = {}) {
  if (!stroke || stroke.kind === 'leave') return null;
  const kind = stroke.kind;
  const os = offSign(hand);
  const xh = hittingX(kind, path.bounceX);
  let tArr = path.timeAtX(xh);
  if (!Number.isFinite(tArr)) tArr = tContact;
  // assistance: the bat is drawn towards where the ball really is at the moment of the swing (1 = always the middle)
  const assist = clamp(opts.assist ?? 0.6, 0, 1);
  const tAim = tArr + clamp(tContact - tArr, -0.07, 0.07) * assist;
  const C = path.at(tAim, [0, 0, 0]);
  if (assist > 0) C[0] = clamp(C[0], 0.35, 2.4);
  // lateral reach: the batter can get to a ball about a metre outside off, but not far down leg
  const offReach = 1.05, legReach = 0.55;
  const yRel = C[1] * os;                    // + = towards the off side
  const reachY = clamp(yRel, -legReach, offReach);
  C[1] = reachY * os + (opts.lateralError || 0);
  C[2] = clamp(C[2], kind === 'sweep' ? 0.12 : 0.1, 1.9);
  const reachable = Math.abs(yRel - reachY) < 0.02;
  // timing changes where the ball goes: early -> pulled round to leg, late -> steered to the off side
  const early = tContact - tArr;             // < 0 early, > 0 late (seconds)
  let aim = stroke.aim + clamp(early * 420, -38, 38);
  if (kind === 'defence') aim = clamp(aim, -25, 25);
  // the ball leaves between the face normal and its mirror image off the face: turn the face only part of the way
  const faceAim = aim * 0.66;
  const a = [Math.cos(faceAim * D2R), os * Math.sin(faceAim * D2R), 0];
  const loft = clamp(stroke.loft || 0, 0, 1);
  const psi = (kind === 'defence' ? -12 : kind === 'sweep' ? 4 + 25 * loft : -7 + 32 * loft) * D2R;
  const tv = norm([a[0] * Math.cos(psi), a[1] * Math.cos(psi), Math.sin(psi)]);
  const cross_ = kind === 'cut' || kind === 'pull' || kind === 'sweep';
  let r = kind === 'defence' ? 0.88 : cross_ ? 0.92 : 1.0;
  let rv;
  if (!cross_) {
    // vertical bat, hands a little ahead of the blade; a high ball pushes the arc flatter (the pivot stays near the
    // shoulders, ~1.55 m)
    let beta = 12 * D2R;
    const cosMax = (1.6 - C[2]) / r;
    if (Math.cos(beta) > cosMax) beta = Math.acos(clamp(cosMax, 0.15, 1));
    rv = [-a[0] * Math.sin(beta), -a[1] * Math.sin(beta), -Math.cos(beta)];
  } else {
    // across the line: the blade points towards the bowler's side of the aim, tilted down
    const tilt = (kind === 'sweep' ? 42 : 24) * D2R;
    let h = [a[1], -a[0], 0];
    if (h[0] < 0) { h[0] = -h[0]; h[1] = -h[1]; }
    rv = [h[0] * Math.cos(tilt), h[1] * Math.cos(tilt), -Math.sin(tilt)];
  }
  // make r perpendicular to t
  const d = dot(rv, tv);
  rv = norm([rv[0] - tv[0] * d, rv[1] - tv[1] * d, rv[2] - tv[2] * d]);
  const pivot = [C[0] - rv[0] * r, C[1] - rv[1] * r, C[2] - rv[2] * r];
  const power = clamp(stroke.power ?? 0.6, 0, 1);
  const vss = kind === 'defence' ? 2.6 + 2 * power : kind === 'sweep' ? 10 + 8 * power : cross_ ? 12 + 12 * power : 11 + 14 * power;
  const w = vss / r;
  const alphaB = kind === 'defence' ? -0.75 : cross_ ? -2.1 : -2.55;
  const Td = Math.max(0.2, 1.3 * Math.abs(alphaB) / w);
  const k = w * Td / Math.abs(alphaB);
  const alphaF = kind === 'defence' ? 0.18 : cross_ ? 2.3 : 2.0;
  const n = cross(rv, tv, [0, 0, 0]);       // plane normal (bat local x at contact)
  return {
    kind, hand, aim, loft, power, early, soft: kind === 'defence' ? 0.4 : 1, reachable, tArr, tContact, C, pivot, r, rv, tv, n,
    w, alphaB, Td, k, alphaF, tau: alphaF / w, t0: tContact - Td,
    // the front foot strides to the pitch of the ball; back-foot strokes go back and across
    frontFoot: kind === 'drive' || kind === 'defence' || kind === 'sweep' ? xh > 1.3 : false,
  };
}

/** Swing angle (rad, 0 = contact) at sim time t. */
export function swingAngle(sw, t) {
  if (t <= sw.t0) return sw.alphaB;
  if (t <= sw.tContact) {
    const u = (t - sw.t0) / sw.Td;
    return sw.alphaB * (1 - Math.pow(u, sw.k));
  }
  return sw.w * sw.tau * (1 - Math.exp(-(t - sw.tContact) / sw.tau));
}

/**
 * Bat pose for a swing angle: writes pose {p (grip), q (bat local -> pitch frame)}. The bat's +y runs along the
 * radius away from the pivot, its +z (face) along the direction of travel.
 */
const _sy = [0, 0, 0], _sz = [0, 0, 0];
export function swingPoseAt(sw, alpha, pose) {
  const c = Math.cos(alpha), s = Math.sin(alpha);
  const y = _sy, z = _sz;           // scratch: called at 960 Hz while the ball is live
  for (let i = 0; i < 3; i++) { y[i] = sw.rv[i] * c + sw.tv[i] * s; z[i] = -sw.rv[i] * s + sw.tv[i] * c; }
  const gr = sw.r - BAT.sweet;
  pose.p[0] = sw.pivot[0] + y[0] * gr; pose.p[1] = sw.pivot[1] + y[1] * gr; pose.p[2] = sw.pivot[2] + y[2] * gr;
  basisToQuat(y, z, pose.q);
  return pose;
}

export function swingPose(sw, t, pose) { return swingPoseAt(sw, swingAngle(sw, t), pose); }

/** Rotation taking local axes (x = y cross z, y, z) to the given unit y and z; written as [x, y, z, w]. */
export function basisToQuat(y, z, q) {
  const x = cross(y, z, _x);
  // matrix columns x, y, z
  const m00 = x[0], m01 = y[0], m02 = z[0], m10 = x[1], m11 = y[1], m12 = z[1], m20 = x[2], m21 = y[2], m22 = z[2];
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    q[3] = 0.25 / s; q[0] = (m21 - m12) * s; q[1] = (m02 - m20) * s; q[2] = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    q[3] = (m21 - m12) / s; q[0] = 0.25 * s; q[1] = (m01 + m10) / s; q[2] = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    q[3] = (m02 - m20) / s; q[0] = (m01 + m10) / s; q[1] = 0.25 * s; q[2] = (m12 + m21) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    q[3] = (m10 - m01) / s; q[0] = (m02 + m20) / s; q[1] = (m12 + m21) / s; q[2] = 0.25 * s;
  }
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l;
  return q;
}
const _x = [0, 0, 0];

/** A bat pose from a grip point, a bat axis (grip -> toe) and a rough face direction. */
const _ya = [0, 0, 0], _za = [0, 0, 0];
export function batFromAxis(grip, axis, faceHint, pose) {
  const y = _ya, z = _za;
  y[0] = axis[0]; y[1] = axis[1]; y[2] = axis[2]; norm(y);
  z[0] = faceHint[0]; z[1] = faceHint[1]; z[2] = faceHint[2];
  const d = dot(z, y);
  z[0] -= y[0] * d; z[1] -= y[1] * d; z[2] -= y[2] * d;
  if (Math.hypot(z[0], z[1], z[2]) < 1e-4) { z[0] = 1; z[1] = 0; z[2] = 0; }
  norm(z);
  pose.p[0] = grip[0]; pose.p[1] = grip[1]; pose.p[2] = grip[2];
  basisToQuat(y, z, pose.q);
  return pose;
}
