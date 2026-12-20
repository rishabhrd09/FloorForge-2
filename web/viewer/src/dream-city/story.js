// Dream Lake City — story module (placeholder; see ./index.js for the module contract).
import * as THREE from 'three';

export function buildStory(ctx) {
  void ctx;
  const group = new THREE.Group();
  group.name = 'dream-story';
  return { group, dispose() {} };
}
