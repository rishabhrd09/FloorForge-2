// The animals of Braj, by one import: cattle and deer (./vrindavan-creature-cattle.js), peafowl and water birds
// (./vrindavan-creature-fowl.js), the one material they all share (./vrindavan-creature-hide.js) and the tools they are
// grown with (./vrindavan-creature-mesh.js, ./vrindavan-creature-gait.js). One draw call per herd or flock, three levels
// of detail; everything is generated, nothing is loaded.
export { blobMesh } from './vrindavan-creature-mesh.js';
export { createHideMaterial } from './vrindavan-creature-hide.js';
export { COATS, CREATURE_DETAIL, buildHerd } from './vrindavan-creature-cattle.js';
export { buildFlock } from './vrindavan-creature-fowl.js';
