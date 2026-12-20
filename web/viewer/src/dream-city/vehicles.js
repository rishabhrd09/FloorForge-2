// Dream Lake City — vehicles module (placeholder; see ./index.js for the module contract).
import * as THREE from 'three';

export function buildVehicles(ctx) {
  void ctx;
  const group = new THREE.Group();
  group.name = 'dream-vehicles';
  return { group, dispose() {} };
}
