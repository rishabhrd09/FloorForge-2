import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {buildBuckets} from './scene-builder.js';
import {describeOpenings, OpeningController} from './openings.js';
import {liftNodeIds} from './lift.js';
import {Walker} from './walker.js';
import {buildContext} from './context.js';

function runtime(slug) {
  const data=JSON.parse(readFileSync(new URL(`../../../examples/gallery/${slug}/scene.json`,import.meta.url)));
  const descriptors=describeOpenings(data);
  const moving=new Set(descriptors.flatMap(d=>d.parts.flatMap(p=>p.ids)));
  const liftIds=liftNodeIds(data.lift_model);
  const materials={tileSize:()=>[1,1],descriptor:()=>({kind:'tile'})};
  const buckets=buildBuckets({...data,nodes:data.nodes.filter(n=>!moving.has(n.id)&&!liftIds.has(n.id))},materials);
  const arrays=buckets.filter(b=>b.collide).map(b=>b.geometry.attributes.position.array);
  const positions=new Float32Array(arrays.reduce((sum,a)=>sum+a.length,0)); let offset=0;
  for(const a of arrays){positions.set(a,offset);offset+=a.length;}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const walker=new Walker(geo,{min:new THREE.Vector3(-5,-2,-22),max:new THREE.Vector3(20,10,5)});
  const viewer={data,walker,materials,root:new THREE.Group(),addBucket(b,g){const m=new THREE.Mesh(b.geometry);g.add(m);return m;}};
  const controller=new OpeningController(viewer,descriptors);
  return {data,walker,controller};
}
function openDoors(c){for(const item of c.items)if(item.kind!=='window'){item.value=1;item.goal=1;c.pose(item);}c.syncGeometry();}
function route(w,points,z=.1,minY=-.35){
  w.teleport(new THREE.Vector3(points[0][0],z,-points[0][1]));
  for(const [x,y] of points.slice(1)){
    let dist=Infinity;
    for(let i=0;i<900;i++){
      const dx=x-w.position.x,dz=-y-w.position.z;dist=Math.hypot(dx,dz);
      if(dist<.07)break;
      w.yaw=Math.atan2(-dx,-dz);w.update(1/90,{forward:Math.min(1,dist*4),strafe:0});
    }
    assert.ok(dist<.07,`blocked towards ${x},${y}; feet=${w.position.toArray().join(',')}`);
    assert.ok(w.onGround && w.position.y>minY,`must remain supported (y=${w.position.y.toFixed(3)})`);
  }
}
const common={
  kitchen:[[4.8,6.5],[4.8,5.8],[4.5,4.15],[3.72,4.1],[3.72,2.8]],
  store:[[3.56,4.275],[1.917,4.275],[1.917,2.6]],
  master:[[6.15,7.4],[6.05,8.5],[6.05,9.5],[4.75,9.5],[3.75,10.5]],
  bathroom:[[3,13.15],[4.7,13.15]],
  caregiver:[[6.2,7.4],[6.4,8.55],[7.7428,8.55],[7.7428,12],[8.6536,12]],
  attachedWC:[[8.6536,12],[8.6536,13.05],[7.35,13.05]],
  lightwell:[[7.7428,10.35],[7.7428,11.1],[6.5,11.1]],
  // Approach the basin at the far end; do not ask the walker to pass through it.
  washGully:[[.7,1.0],[.7,2.0],[.7,3.8]],
  stairs:[[2,5.6],[.70,5.6],[.70,8.35],[4,8.35]],
};
for(const p13Slug of ['tirumala-3','tirumala-4'])test(`${p13Slug} P13: full-size walking route around both bed ends and along retained east forecourt`,()=>{
  const {data,walker:w,controller:c}=runtime(p13Slug);openDoors(c);
  const floors=buildBuckets({...data,nodes:data.nodes.filter(n=>n.id==='g-care-floor')},
    {tileSize:()=>[1,1],descriptor:()=>({kind:'tile'})});
  const bounds=new THREE.Box3();for(const b of floors)bounds.union(b.geometry.boundingBox);
  assert.ok(Math.abs(bounds.max.x-bounds.min.x-3.4296)<1e-5);
  assert.ok(Math.abs(bounds.max.z-bounds.min.z-4.0856)<1e-5);
  route(w,[[6.35,6.8],[6.35,5.3],[6.35,3],[6.55,2.2],[8.5,2.2],[8.5,5.3],[6.35,5.3]]);
  route(w,[[8.5,.6],[6.5,.6],[3.5,.6],[.7,.6],[.7,2],[.7,3.8]]);
});
test('Tirumala 4: defaults to empty car porch (defaultCarVisible=false) and exposes calibrated reference cameras',()=>{
  const {data}=runtime('tirumala-4');
  assert.equal(data.defaultCarVisible,false);
  assert.equal(data.tirumala4,true);
  for(const cam of ['ref_r07_east_northwest','ref_r11_ne_corner','ref_r08_north_garden','ref_v01_east_court_road','ref_r09_colony_junction','ref_r14_wall_pole_paving','veranda_north_garden_outlook','care_recliner_eye_level','living_sofa_eye_level']){
    assert.ok(data.cameras[cam],`missing Tirumala 4 camera ${cam}`);
  }
});
for(const slug of ['tirumala-2','tirumala-3','tirumala-4']){
  test(`${slug}: every interior shortcut starts grounded and clear with doors closed or open`,()=>{
    const {data,walker:w,controller:c}=runtime(slug);
    for(const open of [false,true]){
      if(open)openDoors(c);
      for(const [name,cam] of Object.entries(data.cameras).filter(([,cam])=>cam.enter_walk)){
        const [x,y,z]=cam.position;
        w.teleport(new THREE.Vector3(x,z-1.63,-y));
        for(let i=0;i<90;i++)w.update(1/90,{forward:0,strafe:0});
        assert.ok(w.onGround && Math.abs(w.position.y-(z-1.63))<.02,`${name} floor support: ${w.position.toArray()}, intended ${cam.position}`);
        assert.ok(Math.hypot(w.position.x-x,w.position.z+y)<.05,`${name} starts in collision (${open?'open':'closed'}): ${w.position.toArray()}, intended ${cam.position}`);
      }
    }
  });
  test(`${slug}: hall-facing wood conceals glass until opened; both clear the entrance`,()=>{
    const {walker:w,controller:c}=runtime(slug);
    const glass=c.items.find(i=>i.id==='icu-glass-living'),wood=c.items.find(i=>i.id==='icu-glass-living-wood');
    const normal=new THREE.Vector3(glass.axis.z,0,-glass.axis.x);
    const eye=glass.center.clone().addScaledVector(normal,1);eye.y=1.1;
    const ray=new THREE.Ray(eye,normal.clone().negate());
    const owner=()=>{
      const hit=c.bvh.raycastFirst(ray,THREE.DoubleSide,.01,2);
      if(!hit)return null;
      const vertex=c.geometry.index.getX(hit.faceIndex*3)*3;
      return c.chunks.find(chunk=>vertex>=chunk.offset&&vertex<chunk.offset+chunk.source.length)?.owner;
    };
    for(const i of [wood,glass]){i.value=0;c.pose(i);}c.syncGeometry();
    assert.equal(owner(),wood.id,'closed wood must be the first layer seen from the hall');
    wood.value=1;c.pose(wood);c.syncGeometry();
    assert.equal(owner(),glass.id,'opening wood must reveal the glass, still closed');
    glass.value=1;c.pose(glass);c.syncGeometry();
    assert.equal(owner(),null,'both parked layers must leave the central route open');
  });
  test(`${slug}: ICU wooden handle remains reachable when panels are parked`,()=>{
    const {walker:w,controller:c}=runtime(slug);openDoors(c);
    const item=c.items.find(i=>i.id==='icu-glass-living-wood');
    const handle=item.handle.clone().applyMatrix4(item.parts[0].group.matrixWorld);
    const normal=new THREE.Vector3(item.axis.z,0,-item.axis.x);
    const feet=handle.clone().addScaledVector(normal,.95);feet.y=.05;
    w.teleport(feet);
    for(let i=0;i<90;i++)w.update(1/60,{forward:0,strafe:0});
    assert.ok(w.onGround && Math.abs(w.position.y)<.02);
    const direction=handle.clone().sub(w.eyePosition(new THREE.Vector3())).normalize();
    w.yaw=Math.atan2(-direction.x,-direction.z);w.pitch=Math.asin(direction.y);
    c.updateTarget();
    assert.equal(c.target?.id,item.id,'aiming at the parked timber handle selects it independently');
    assert.ok(c.interact());
    for(let i=0;i<90;i++)c.update(1/60);
    assert.equal(item.value,0);assert.equal(c.items.find(i=>i.id==='icu-glass-living').value,1);
  });
  test(`${slug}: every ground-level door is operable; closed/open collision agrees`,()=>{
    const {data,walker:w,controller:c}=runtime(slug);
    for(const o of data.opening_model.openings.filter(o=>o.sill===0&&o.kind!=='cased-opening')){
      const items=c.items.filter(i=>i.id===o.id||i.id.startsWith(o.id+'-'));
      assert.ok(items.length,`missing motion: ${o.id}`);
      const d=items[0],normal=new THREE.Vector3(-d.axis.z,0,d.axis.x),center=d.center.clone();center.y=d.base+1;
      const from=center.clone().addScaledVector(normal,.2),to=center.clone().addScaledVector(normal,-.2);
      for(const i of items){i.value=0;c.pose(i);}c.syncGeometry();
      assert.equal(w.sees(from,to,.01),false,`${o.id} closed must block`);
      for(const i of items){i.value=1;c.pose(i);}c.syncGeometry();
      assert.equal(w.sees(from,to,.01),true,`${o.id} open must clear aperture centre`);
    }
  });
  test(`${slug}: actual walking capsule traverses approved rooms with car parked`,async t=>{
    const {walker:w,controller:c}=runtime(slug);openDoors(c);
    const routes={...common,...(slug==='tirumala-2'?{
      arrival:[[8.5,.3],[8.5,2.25],[6.3,2.25],[6.3,5.7]],
      ICU:[[6.2,7.4],[6.5,7.65],[7.725,7.65],[8.75,7.65]],
      ICUVeranda:[[8.1,2.30],[7.8,2.60],[7.8,4]],
      drawing:[[11.58,.3],[11.58,7.5],[10.9,7.7],[10.9,8.55]],
    }:{
      arrival:[[9.415,.3],[9.415,7.4],[6.2,7.4]],
      ICU:[[6.4,7],[6.5,6.2],[6.5,5.46],[6.5,3.91]],
      ICUVeranda:[[8.2,6.9],[8.15,6.4],[8.15,6.1],[7.85,5.5]],
      drawing:[[9,7.4],[8.95,8.4],[8.95,9.1]],
    })};
    for(const [name,points] of Object.entries(routes))await t.test(name,()=>{
      route(w,points);
      if(name==='stairs'){
        assert.ok(Math.abs(w.position.y-3.15)<.005,'reach the approved top landing');
        assert.ok(w.ceilingClear(w.position,2.2)>2.05,'stair landing needs unobstructed headroom');
      }
    });
  });
  test(`${slug}: porch, house and veranda use their specified floor levels`,()=>{
    const {walker:w}=runtime(slug);
    for(const [x,y,height] of [[11.65,1.8,-.1524],[4,1,0],...(slug==='tirumala-2'?[[6.3,2.5,0]]:[[9.4,7.4,0]])]){
      w.teleport(new THREE.Vector3(x,.1,-y));
      for(let i=0;i<120;i++)w.update(1/60,{forward:0,strafe:0});
      assert.ok(w.onGround&&Math.abs(w.position.y-height)<.004,`unexpected feet height ${w.position.y} at ${x},${y}`);
    }
  });
  test(`${slug}: walk upstairs, through every upper room and onto open terrace`,async t=>{
    const {data,walker:w,controller:c}=runtime(slug);openDoors(c);
    if(data.storeys<2)return;
    const routes={
      stairToGallery:{z:.1,points:[[2,5.6],[.7,5.6],[.7,8.35],[4,8.35],[5.7,8.35],[7.3,8.35]]},
      master:{points:[[6,8.35],[6,9.65],[4.8,9.65],[3.8,10.5]]},
      ensuite:{points:[[3,13.1],[4.4,13.1]]},
      office:{points:[[7.7,9.8],[7.7,12],[8.9,12]]},
      guest:{points:[[7.7,8.95],[8.8,8.95],[8.8,10.4]]},
      sharedBath:{points:[[7.7,12],[7.7,13.1]]},
      terrace:{points:[[7.3,8.35],[7.3,5.4],[7.3,4.1],[6.2,3.1],[5.7,2.8]]},
      sideTerrace:{points:slug==='tirumala-2'?[[7.3,7.3],[8.8,7.3],[9.4,7.3],[9.4,5.7]]:[[7.3,7.3],[8.8,7.3],[9.4,7.3],[9.4,6.7]]},
    };
    for(const [name,r] of Object.entries(routes))await t.test(name,()=>{
      route(w,r.points,r.z??3.558);
      assert.ok(Math.abs(w.position.y-3.508)<.04,`${name} must stay at first-floor level`);
    });
  });
}

for (const slug of ['tirumala-11', 'tirumala-12']) {
  test(`${slug}: Walker traverses 4ft north gully, verandah, ICU sliders, master & terraces cleanly`,()=>{
    const {data,walker:w,controller:c}=runtime(slug);
    openDoors(c);
    const FT=0.3048;
    const lm=(xf,yf)=>[(40-yf)*FT,(50-xf)*FT];
    // Ground floor key routes (including 4ft Blue-White Alley north gully with terracotta pots!)
    route(w,[lm(21,2.2),lm(14,2.2),lm(6.5,2.2),lm(1.8,2.2)],0.1);
    route(w,[lm(5.0,2.2),lm(5.0,6.5)],0.1);
    route(w,[lm(30,5.5),lm(21,5.5),lm(21,12.5)],0.1);
    route(w,[lm(30,5.5),lm(30,12.0)],0.1);
    route(w,[lm(21,20.5),lm(28,20.5)],0.1);
    route(w,[lm(21,24.0),lm(16,29.0),lm(10,32.0)],0.1);
    // First-floor & second-floor terrace sliders
    route(w,[lm(42.5,16.0),lm(34.0,16.0)],3.25);
    route(w,[lm(27.75,4.0),lm(27.75,12.0)],6.40);
    // Every enter_walk camera starts grounded & collision-free
    for(const [name,cam] of Object.entries(data.cameras||{}).filter(([,cm])=>cm.enter_walk)){
      const [x,y,z]=cam.position;
      w.teleport(new THREE.Vector3(x,z-(cam.eye_height_above_ffl_m ?? 1.63),-y));
      for(let i=0;i<60;i++)w.update(1/90,{forward:0,strafe:0});
      assert.ok(w.onGround && Math.abs(w.position.y - cam.floor*data.floor_height)<.10 && Math.hypot(w.position.x-x,w.position.z+y)<.1,`${name} walk spawn blocked`);
    }
  });
}

test('tirumala-11: Photorealistic Colony context applies redHexPaths & constructs existingPlotGroup',()=>{
  const data=JSON.parse(readFileSync(new URL('../../../examples/gallery/tirumala-11/scene.json',import.meta.url)));
  assert.equal(data.context?.lakeCitySurroundings,false);
  assert.equal(data.context?.redHexPaths,true);
  const dummyViewer={
    materials:{cache:new Map(),get:()=>new THREE.MeshStandardMaterial()},
    synth:{make:()=>({map:null,normalMap:null,roughnessMap:null})},
    vegetation:null,
  };
  const ctx=buildContext(dummyViewer,data);
  assert.ok(ctx?.userData?.redHexColonyContext?.redHexPaths,'expected photorealistic redHexColonyContext metadata');
  assert.equal(ctx?.userData?.lakeVillaContext,undefined,'must use photorealistic Tirumala Colony context, not blue-domed lake villa context');
  const ex=ctx.userData.existingPlotGroup;
  assert.ok(ex && ex.isGroup,'expected existingPlotGroup for Site: Existing plot toggle');
  assert.equal(ex.visible,false,'existingPlotGroup must start hidden in Proposed mode');
  assert.ok(ex.children.length>=3,'existingPlotGroup must contain existing plot turf & compound wall meshes');
  ctx.userData.dispose?.();
});

test('tirumala-12: colony garden and court share the site with the retained house frontage', () => {
  const data = JSON.parse(readFileSync(new URL('../../../examples/gallery/tirumala-12/scene.json', import.meta.url)));
  const viewer = {
    materials: {cache: new Map(), get: () => new THREE.MeshStandardMaterial()},
    synth: {make: () => ({map: null, normalMap: null, roughnessMap: null})},
    vegetation: null,
  };
  const ctx = buildContext(viewer, data);
  try {
    assert.equal(ctx.userData.lakeVillaContext, undefined);
    for (const name of ['courtSurface', 'courtLine', 'colonyLawn', 'hexPath', 'turf', 'clayPot', 'cobalt']) {
      const mesh = ctx.getObjectByName('colony-' + name);
      assert.ok(mesh?.geometry.attributes.position.count, name);
    }
    const bounds = key => new THREE.Box3().setFromObject(ctx.getObjectByName('colony-' + key));
    const xmax = data.bounds[3];
    const cobalt = bounds('cobalt');
    assert.ok(cobalt.containsPoint(new THREE.Vector3(xmax + 1.22, -.44, .98)));
    assert.ok(cobalt.containsPoint(new THREE.Vector3(xmax + .26, -.44, -9.4)));
    assert.ok(bounds('clayPot').containsPoint(new THREE.Vector3(xmax + .26, -.44, -7.6)));
    assert.equal(ctx.userData.existingPlotGroup.visible, false);
  } finally {
    ctx.userData.dispose();
  }
});

test('villa-tirumala-part-3: all carport gates, main double doors & sliders open from outside/inside and full 3-floor walk-in succeeds', () => {
  const { data, walker: w, controller: c } = runtime('villa-tirumala-part-3');
  const FT = 0.3048;
  const lm = (xf, yf) => [(40 - yf) * FT, (50 - xf) * FT];
  // 1. Every exterior brown gate, main double door & glass slider must be targetable (F/tap) while closed!
  const targetChecks = [
    [[44.5, -3.2], [44.5, 0.0], -0.45, 'north-vehicle-gate'],
    [[44.5, 2.5], [44.5, 0.0], -0.15, 'north-vehicle-gate'],
    [[53.2, 12.0], [50.0, 12.0], -0.45, 'east-sliding-car-gate'],
    [[52.6, 3.0], [50.0, 3.0], -0.45, 'east-walk-gate'],
    [[47.2, 3.0], [50.0, 3.0], -0.15, 'east-walk-gate'],
    [[20.5, 6.4], [20.5, 9.0], 0.10, 'main_double_doors'],
    [[20.5, 7.8], [20.5, 9.0], 0.10, 'main_double_doors'],
    [[20.5, 11.5], [20.5, 9.0], 0.10, 'main_double_doors'],
    [[37.2, 16.2], [35.0, 16.2], 0.10, 'east_grand_doors'],
    [[32.8, 16.2], [35.0, 16.2], 0.10, 'east_grand_doors'],
    [[27.8, 6.8], [27.8, 9.0], 0.10, 'living_verandah_slider'],
    [[29.5, 6.8], [29.5, 9.0], 3.25, 'f1_icu_north_slider'],
    [[38.5, 15.5], [36.0, 15.5], 3.25, 'f1_icu_east_slider'],
  ];
  for (const [fromFt, lookFt, zFeet, expectedId] of targetChecks) {
    const [fx, fy] = lm(...fromFt);
    const [tx, ty] = lm(...lookFt);
    w.teleport(new THREE.Vector3(fx, zFeet, -fy));
    for (let i = 0; i < 60; i++) w.update(1 / 90, { forward: 0, strafe: 0 });
    const eye = w.eyePosition(new THREE.Vector3());
    const dir = new THREE.Vector3(tx, eye.y - 0.12, -ty).sub(eye).normalize();
    const hit = c.findTarget(eye, dir);
    assert.equal(hit?.id, expectedId, `Expected ${expectedId} from ${fromFt}, got ${hit?.id}`);
  }
  // 2. Open all gates, main double doors & sliders and walk end-to-end from streets through all 3 floors!
  openDoors(c);
  const walkPts = (ptsFt, z = 0.10, minY = -0.35) => route(w, ptsFt.map(p => lm(...p)), z, minY);
  // Street -> North carport gate -> Car porch -> Verandah steps -> Verandah -> Main double doors -> Living Hall
  walkPts([[44.5, -5.0], [44.5, -1.5], [44.5, 2.8], [40.8, 2.8], [40.8, 6.4], [37.0, 6.4], [20.5, 6.4], [20.5, 11.5]], -0.50, -0.70);
  // Street -> East pedestrian steps & gate -> Car porch -> Verandah -> Main double doors -> Living Hall
  walkPts([[54.0, 3.0], [51.0, 3.0], [47.5, 3.0], [40.8, 3.0], [40.8, 6.4], [37.0, 6.4], [20.5, 6.4], [20.5, 11.5]], -0.50, -0.70);
  // Street -> East sliding carport gate -> Car porch
  walkPts([[55.0, 12.0], [51.5, 12.0], [49.0, 12.0]], -0.50, -0.70);
  // Covered Entry / Verandah -> NW Separate Drawing Room (`drawing_verandah_door`) -> small private door (`drawing_living_door`) -> Central Living Hall -> Common Bath (`powder_room_door`)!
  walkPts([[20.5, 6.4], [15.5, 6.4], [14.8, 11.6], [19.5, 11.6], [19.5, 16.2], [11.0, 16.2], [6.2, 16.2]], 0.10);
  // Car Porch -> East Entrance Verandah Steps -> East Entrance Verandah -> 5'0" Grand East Double Doors -> Central Living Hall -> NE Pooja Mandir -> Open Dining/Kitchen promenade (away from stairs!) -> Store!
  walkPts([[41.2, 16.2], [37.2, 16.2], [32.5, 16.2], [32.2, 11.2], [32.5, 16.2], [32.5, 22.8], [32.5, 30.2], [39.0, 30.2], [39.0, 35.5]], -0.15, -0.35);
  // North Raj Niwas Verandah -> Living slider -> Central Living Hall -> East Entrance Verandah wrap-around!
  walkPts([[27.8, 6.8], [27.8, 11.2], [20.5, 11.2], [20.5, 16.0]], 0.10);
  walkPts([[37.0, 6.8], [37.0, 11.0], [37.0, 16.2]], 0.10);
  // Open Kitchen-Dining connection (`x=34..36', y=22.5..30.5'`) must be wide open, while Drawing Room South wall (y=14') stays solid!
  assert.equal(w.sees(new THREE.Vector3(lm(31.5, 23.0)[0], 1.4, -lm(31.5, 23.0)[1]), new THREE.Vector3(lm(39.0, 23.0)[0], 1.4, -lm(39.0, 23.0)[1]), 0.05), true, 'Open Kitchen-Dining sightline must be completely open');
  assert.equal(w.sees(new THREE.Vector3(lm(12.0, 12.5)[0], 1.2, -lm(12.0, 12.5)[1]), new THREE.Vector3(lm(12.0, 15.5)[0], 1.2, -lm(12.0, 15.5)[1]), 0.05), false, 'Drawing Room South wall at y=14 must stay solid');
  walkPts([[44.2, 28.0], [44.2, 35.0], [48.35, 35.0], [48.35, 22.0], [48.35, 18.0]], 0.10);
  // Living -> Grand Ground Master Suite -> Dressing -> Bath & Ground -> Floor 1 stairs
  walkPts([[20.5, 22.0], [19.0, 27.6], [12.5, 27.6], [8.0, 28.0], [12.5, 26.0], [12.5, 21.0], [7.5, 21.0]], 0.10);
  walkPts([[34.3, 31.5], [34.3, 38.2], [23.6, 38.2], [23.6, 31.5]], 0.10);
  // Floor 1: Home ICU, Verandah, Open Terrace, Caregiver, ICU Bath, Enlarged SW Suite, SE Guest/Study & F1->F2 stairs
  walkPts([[19.5, 26.0], [19.5, 19.5], [25.0, 15.0], [25.5, 10.2], [29.5, 10.2], [29.5, 6.8], [33.0, 6.8]], 3.25);
  walkPts([[33.5, 15.5], [38.5, 15.5], [40.0, 15.5]], 3.25);
  walkPts([[12.5, 15.0], [12.5, 11.2], [7.0, 11.2]], 3.25);
  walkPts([[12.5, 16.5], [7.0, 16.5]], 3.25);
  walkPts([[19.0, 24.0], [13.0, 23.8], [13.0, 28.0], [4.8, 28.0], [4.8, 23.0]], 3.25);
  walkPts([[34.3, 28.0], [38.5, 28.0], [40.0, 26.0], [40.0, 21.5]], 3.25);
  walkPts([[34.3, 31.5], [34.3, 38.2], [23.6, 38.2], [23.6, 31.5]], 3.25);
  // Floor 2: Coastal Studio & both rooftop terraces
  walkPts([[18.0, 28.0], [18.0, 20.0], [14.0, 16.0], [8.5, 16.0]], 6.40);
  walkPts([[29.0, 14.0], [29.0, 6.0]], 6.40);
  // 3. Every enter_walk camera + walkStart spawns grounded & collision-free!
  const walkCams = [...Object.entries(data.cameras || {}).filter(([, cm]) => cm.enter_walk), ['walkStart', data.walkStart]];
  for (const [name, cam] of walkCams) {
    const [x, y, z] = cam.position;
    w.teleport(new THREE.Vector3(x, z - (cam.eye_height_above_ffl_m ?? 1.63), -y));
    for (let i = 0; i < 60; i++) w.update(1 / 90, { forward: 0, strafe: 0 });
    assert.ok(w.onGround && Math.abs(w.position.y - cam.floor * data.floor_height) < 0.10 && Math.hypot(w.position.x - x, w.position.z + y) < 0.10,
      `${name} walk spawn blocked (y=${w.position.y.toFixed(3)}, drift=${Math.hypot(w.position.x - x, w.position.z + y).toFixed(3)})`);
  }
});
