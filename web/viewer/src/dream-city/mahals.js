// Dream Lake City — mahals module (placeholder; see ./index.js for the module contract).
import * as THREE from 'three';

export function buildLivingMahals(ctx) {
  void ctx;
  const group = new THREE.Group();
  group.name = 'dream-mahals';
  return { group, dispose() {} };
}
