// Inert stand-ins for the lake city's own layers (villas, market, tram, Diwali, ...) while Krishna's World is loaded.
// The controller keeps calling them exactly as before; each one owns an empty group and answers "nothing here".
import * as THREE from 'three';

const nothing = () => {};

export function krishnaStub(name) {
  const group = new THREE.Group(); group.name = `krishna-no-${name}`; group.visible = false;
  const list = Object.freeze([]);
  return {
    stub: true, group, walkGeometry: null, obstacleGeometry: null, lightDefs: list, nonShadowObjects: list,
    // villas
    showcasePlacements: list, villaSeats: list, villaPlants: list, apronExclusions: list, updateShowcaseStreaming: () => null, findInsideShowcase: () => null, preloadShowcaseAt: nothing, applyInteriorTheme: nothing, activeTheme: null,
    // districts, paths, bridges, market, heritage, lakeside
    districtPlants: list, planterPlants: list, planterObstacles: list, setSantoriniPaverMode: nothing, benchObstacles: list, benchSeats: list,
    audioAnchors: undefined, marketObstacles: list, marketSeats: list, stallAnchors: list, heritagePlants: list, heritageObstacles: list, heritageSeats: list, rajpathSamples: list, tajInfo: null, v3Plants: list, v3Seats: list, extraObstacles: list,
    // tram
    tramSeats: list, getPassengerCamera: () => null,
    // festivals and seasons
    isEnabled: () => false, isDecorEnabled: () => false, setEnabled: () => false, setDecorEnabled: () => false, setOption: () => false, setScope: (v) => v, getState: () => ({ enabled: false }), setPrewarmVisible: nothing,
    // ambient life
    residents: list, allResidents: list, baseResidentCount: 0, activeResidentCount: () => 0, awareness: () => null, peacockDrink: null, emitParticle: nothing,
    getActiveCount: () => 0, getTotalCount: () => 0, getDensityKey: () => 'none', avatars: list,
    update: nothing, updateLighting: nothing, dispose() { group.removeFromParent(); },
  };
}
