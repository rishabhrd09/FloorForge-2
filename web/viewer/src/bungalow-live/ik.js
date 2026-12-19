// Core AAA character & motion math utilities for Bungalow Part 2 live mode:
//   - Critically-damped spring dampers (scalar & shortest-path angle) for inertialized movement
//   - Exact analytical Law-of-Cosines two-bone IK solver with pole-vector plane orientation
//   - 5-stage uneven-terrain foot-placement ground raycaster against Walker BVH
import * as THREE from 'three';
import { clamp } from '../util.js';

// Critically-damped analytical spring (Holden / inertialization formulation, unconditionally stable at any dt).
export function springDamper(current, velocity, target, halflife, dt) {
  if (halflife <= 1e-4 || dt <= 0) return { value: target, velocity: 0 };
  const y = (4.0 * 0.69314718) / halflife; // exact damping constant for given half-life
  const j0 = current - target;
  const j1 = velocity + j0 * y;
  const eydt = Math.exp(-y * dt);
  return {
    value: eydt * (j0 + j1 * dt) + target,
    velocity: eydt * (velocity - j1 * y * dt),
  };
}

export function springDamperAngle(current, velocity, target, halflife, dt) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  const res = springDamper(0, velocity, diff, halflife, dt);
  return { value: current + res.value, velocity: res.velocity };
}

// Analytical Two-Bone IK solver (Law of Cosines) in parent-root space.
// Given rootPos (hip/shoulder), targetPos (ankle/wrist), poleDir (knee/elbow bend hint),
// and bone lengths a (upper) & b (lower), returns exact world/local midPos (knee/elbow),
// clamped endPos, upperDir, lowerDir, and bend interior angle.
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vP = new THREE.Vector3();

export function solveTwoBoneIK(rootPos, targetPos, poleDir, lenA, lenB, outMid = new THREE.Vector3(), outEnd = new THREE.Vector3()) {
  _vA.copy(targetPos).sub(rootPos);
  const rawDist = _vA.length();
  const minDist = Math.abs(lenA - lenB) + 0.004;
  const maxDist = lenA + lenB - 0.004;
  const dist = clamp(rawDist, minDist, maxDist);

  if (rawDist < 1e-5) {
    _vA.set(0, -1, 0);
  } else {
    _vA.divideScalar(rawDist);
  }

  // Orthogonalize pole vector against root->target axis to define exact bending plane
  _vP.copy(poleDir).addScaledVector(_vA, -poleDir.dot(_vA));
  if (_vP.lengthSq() < 1e-6) {
    _vP.set(0, 0, -1).addScaledVector(_vA, -_vA.z);
    if (_vP.lengthSq() < 1e-6) _vP.set(1, 0, 0);
  }
  _vP.normalize();

  // Exact Law of Cosines:
  //   cos(alpha) = (a^2 + c^2 - b^2) / (2 a c)
  const cosAlpha = clamp((lenA * lenA + dist * dist - lenB * lenB) / (2 * lenA * dist), -1, 1);
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  outMid.copy(rootPos)
    .addScaledVector(_vA, cosAlpha * lenA)
    .addScaledVector(_vP, sinAlpha * lenA);
  outEnd.copy(rootPos).addScaledVector(_vA, dist);

  return {
    mid: outMid,
    end: outEnd,
    upperDir: _vB.copy(outMid).sub(rootPos).normalize().clone(),
    lowerDir: _vC.copy(outEnd).sub(outMid).normalize().clone(),
    reachRatio: rawDist / (lenA + lenB),
  };
}

// Compute quaternion rotating a bone whose rest-pose shaft points along `restDir` (typically (0,-1,0))
// to align cleanly with `targetDir` while keeping its local bend axis aligned to `poleDir` (twist-free!).
const _qAlign = new THREE.Quaternion();
const _mBasis = new THREE.Matrix4();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();

export function aimBoneQuaternion(targetDir, poleDir, restDown = true, out = new THREE.Quaternion()) {
  // Convention: bone local -Y points down the limb shaft, local -Z faces forward (toward knee bend)
  if (restDown) {
    _yAxis.copy(targetDir).negate().normalize();
  } else {
    _yAxis.copy(targetDir).normalize();
  }
  // Project poleDir perpendicular to bone axis -> becomes local -Z (bend-forward direction)
  _zAxis.copy(poleDir).addScaledVector(_yAxis, -poleDir.dot(_yAxis));
  if (_zAxis.lengthSq() < 1e-6) {
    _zAxis.set(0, 0, -1).addScaledVector(_yAxis, _yAxis.z);
    if (_zAxis.lengthSq() < 1e-6) _zAxis.set(1, 0, 0);
  }
  _zAxis.normalize().negate(); // local +Z points away from pole so local -Z points toward pole!
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();
  _mBasis.makeBasis(_xAxis, _yAxis, _zAxis);
  return out.setFromRotationMatrix(_mBasis);
}

// Raycast straight down from a foot's world (x, y + probeUp, z) against Walker's MeshBVH
// to find exact stair tread / veranda step / lawn surface height & normal.
const _ray = new THREE.Ray();
const _hitNormal = new THREE.Vector3();

export function raycastGroundBVH(walker, worldX, footRefY, worldZ, probeUp = 0.55, probeDown = 0.65) {
  if (!walker) return null;
  const maxDist = probeUp + probeDown;
  _ray.origin.set(worldX, footRefY + probeUp, worldZ);
  _ray.direction.set(0, -1, 0);

  let bestHit = null;
  let bestNormal = null;
  const testBVH = (bvh) => {
    if (!bvh || typeof bvh.raycastFirst !== 'function') return;
    const hit = bvh.raycastFirst(_ray, THREE.DoubleSide);
    if (!hit || hit.distance > maxDist) return;
    if (bestHit && hit.distance >= bestHit.distance) return;
    if (hit.face?.normal) {
      _hitNormal.copy(hit.face.normal).normalize();
      if (_hitNormal.y < 0) _hitNormal.negate();
      if (_hitNormal.y < 0.62) return; // ignore vertical walls/risers
      bestNormal = _hitNormal.clone();
    } else {
      bestNormal = new THREE.Vector3(0, 1, 0);
    }
    bestHit = hit;
  };

  if (walker.bvh) testBVH(walker.bvh);
  if (Array.isArray(walker.optionalBVHs) && walker.optionalBVHs.length > 0) {
    for (let i = 0; i < walker.optionalBVHs.length; i++) testBVH(walker.optionalBVHs[i]);
  }
  if (!bestHit) return null;
  return { y: bestHit.point.y, normal: bestNormal };
}
