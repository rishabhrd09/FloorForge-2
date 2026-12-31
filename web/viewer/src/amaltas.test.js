// Walk actual static and articulated triangles, including both U turns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Walker } from './walker.js';
import { buildBuckets } from './scene-builder.js';
import { describeOpenings, OpeningController } from './openings.js';

test('Villa Amaltas has a continuous street to studio route and a separate route to the wash court', () => {
  const data = JSON.parse(readFileSync(new URL('../../../examples/gallery/villa-amaltas/scene.json', import.meta.url)));
  const descriptors = describeOpenings(data);
  const moving = new Set(descriptors.flatMap(d => d.parts.flatMap(part => part.ids)));
  const materials = { tileSize: () => [1, 1], descriptor: id => data.materials[id] };
  const nodes = data.nodes.filter(node => !moving.has(node.id));
  const geometry = new THREE.BufferGeometry();
  const points = buildBuckets({...data, nodes}, materials).filter(b => b.collide)
    .flatMap(b => Array.from(b.geometry.attributes.position.array));
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const walker = new Walker(geometry, {
    min: new THREE.Vector3(-10,-3,-22), max: new THREE.Vector3(22,15,10)
  });
  const viewer = { data, walker, materials, root:new THREE.Group(),
    addBucket(b, group) { const mesh = new THREE.Mesh(b.geometry); group.add(mesh); return mesh; } };
  const controller = new OpeningController(viewer, descriptors);
  function open(...ids) {
    for (const id of ids) {
      const item = controller.items.find(o => o.id === id);
      assert.ok(item, id);
      item.goal = 1;
    }
    for (let i=0; i<75; i++) controller.update(1/60);
  }
  function go(x,y,level) {
    const p = walker.position;
    for (let i=0; i<230; i++) {
      const dx = x-p.x, dy = y+p.z;
      if (Math.hypot(dx,dy)<.035) break;
      walker.update(1/60,{forward:dy*2, strafe:dx*2});
    }
    assert.ok(Math.hypot(p.x-x,p.z+y)<.06, 'Blocked going to '+[x,y]+' at '+p.toArray());
    if (level!==undefined) assert.ok(Math.abs(p.y-level)<.06, 'Wrong height at '+[x,y]+', got '+p.y);
  }
  const start = () => walker.teleport(new THREE.Vector3(5.125,-.35,3.33),0);
  start();
  open('exterior-pedestrian-gate','g-stair-door','s-stair-door');
  go(5.125,.85,0);
  for (const z of [0,3.24]) {
    go(10.02,.85,z);
    go(10.02,4.42,z+1.62);
    go(11.42,4.42,z+1.62);
    go(11.42,.85,z+3.24);
  }
  go(8.33,.85,6.48);
  go(8.33,4.58,6.48);
  start();
  open('main-entry','utility-door');
  go(5.22,3.85,0);
  go(5.08,5.10);
  go(8.24,5.10);
  go(8.39,10.25);
  go(6.22,10.25,0);
  // Start each branch from an already reached point. Open the doors far
  // enough from the walker to exercise the actual opening collision meshes.
  function branch(f, from, doors, ...path) {
    const height = f*data.floor_height;
    walker.teleport(new THREE.Vector3(from[0],height,-from[1]),0);
    open(...doors);
    for (const [x,y] of path) go(x,y,height);
  }
  branch(0,[5.125,.85],[],[4.6,.81],[3.47,.81]);
  branch(0,[5.22,3.85],['salon-door'],[4.50,3.32],[4.37,2.56],[2.73,2.56]);
  branch(0,[5.08,5.1],['garden-door','g-bath-door'],[5,8.55],[1.66,8.55],[1.66,6.52]);
  branch(0,[5.08,5.1],['court-slider'],[4.85,6.95],[3.65,6.95]);
  branch(0,[8.24,5.1],['g-wc-door'],[8.56,6],[10.06,6]);
  branch(1,[11.42,.85],['u-stair-door','loggia-door'],[8.5,.86],[6.38,.86]);
  branch(1,[8.5,.86],['west-door','loggia-slider','u-bath-door'],
    [8.5,4.34],[6.66,4.34],[6.55,2.19],[5.17,2.19],[5.17,.87],[5.17,2.19],
    [3.34,2.19],[3.34,3.91],[1.65,3.91],[1.65,6.48]);
  branch(1,[8.5,4.34],['east-door','east-bath-door'],[8.5,6.96],[7.12,6.96],
    [7.12,8.57],[10.1,8.57],[10.1,7.19]);
  branch(1,[7.12,8.57],[],[1.27,8.57],[1.27,10.48]);
  branch(2,[8.33,4.58],['s-wc-door'],[8.52,6.03],[10.02,6.03]);
  branch(2,[8.33,4.58],['meeting-door','retreat-slider'],[7.23,6.4],
    [7.23,8.56],[8.32,8.56],[7.23,8.56],[3.31,8.56]);
  branch(2,[8.33,4.58],['sky-slider'],[7.72,1.55],[3.05,1.55],[3.05,.65]);
});
