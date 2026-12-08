// Watercraft fleet & calm interactive Boat Glide mode [B] on Lago Sereno:
//   - Moored bobbing wooden & yellow Alpine rowboats (Zell am See style!)
//   - 3 graceful white moored sailboats with curved canvas sails (Santorini calm!)
//   - Iconic Lake Como varnished-mahogany & cream Italian RIVA launch (Varenna!)
//   - Drivable Wooden Rowboat (with animated twin oars!) OR Mahogany Riva Launch!
import * as THREE from 'three';
import { clamp, damp } from '../util.js';
import { addBeam, addBox, addCyl, buildBucketGeo, makeBucket, pushQuad, pushTri, rgb, s2t } from './geo.js';

function buildRowboatMesh(colorKey = 'wood', withOars = false, sharedMats = null) {
  const grp = new THREE.Group();
  const hullB = makeBucket(), trimB = makeBucket();
  const cHull = colorKey === 'yellow' ? rgb('#e6b946') : rgb('#8b5936');
  const cIn = rgb('#694328');
  const cSeat = rgb('#c29568');

  // Sculpted tapered wooden skiff hull (length 3.6 m along local +Y, beam 1.28 m)
  const stations = [
    [-1.80, 0.12, 0.06, 0.44],
    [-1.25, 0.48, -0.10, 0.40],
    [-0.45, 0.64, -0.14, 0.38],
    [0.45,  0.64, -0.14, 0.38],
    [1.25,  0.46, -0.09, 0.42],
    [1.85,  0.04, 0.08, 0.50],
  ];
  for (let i = 0; i < stations.length - 1; i++) {
    const [y0, w0, zb0, zt0] = stations[i];
    const [y1, w1, zb1, zt1] = stations[i + 1];
    for (const s of [-1, 1]) {
      const b0 = [s * w0 * 0.65, y0, zb0], b1 = [s * w1 * 0.65, y1, zb1];
      const t0 = [s * w0, y0, zt0], t1 = [s * w1, y1, zt1];
      if (s > 0) {
        pushQuad(hullB, b0, b1, t1, t0, [1, 0, 0.15], [0, 0], [1, 0], [1, 1], [0, 1], cHull);
        pushQuad(trimB, t0, t1, b1, b0, [-1, 0, 0.2], [0, 0], [1, 0], [1, 1], [0, 1], cIn);
      } else {
        pushQuad(hullB, b1, b0, t0, t1, [-1, 0, 0.15], [0, 0], [1, 0], [1, 1], [0, 1], cHull);
        pushQuad(trimB, t1, t0, b0, b1, [1, 0, 0.2], [0, 0], [1, 0], [1, 1], [0, 1], cIn);
      }
    }
    pushQuad(trimB, [-w0 * 0.65, y0, zb0 + 0.04], [w0 * 0.65, y0, zb0 + 0.04],
      [w1 * 0.65, y1, zb1 + 0.04], [-w1 * 0.65, y1, zb1 + 0.04], [0, 0, 1],
      [0, 0], [1, 0], [1, 1], [0, 1], cIn);
  }
  // 3 transverse wooden bench thwarts
  for (const [sy, sw] of [[-0.95, 0.48], [0.0, 0.60], [0.95, 0.46]]) {
    addBox(trimB, -sw, sy - 0.16, 0.22, sw, sy + 0.16, 0.27, cSeat);
  }

  const hg = buildBucketGeo(hullB), tg = buildBucketGeo(trimB);
  const hm = sharedMats?.hull || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 1.1 });
  const tm = sharedMats?.trim || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 });
  const mh = new THREE.Mesh(hg, hm); mh.castShadow = true; mh.receiveShadow = true;
  const mt = new THREE.Mesh(tg, tm); mt.castShadow = true;
  grp.add(mh, mt);

  const geos = [hg, tg], mats = sharedMats ? [] : [hm, tm];
  let oarL = null, oarR = null;
  if (withOars) {
    const makeOar = (side) => {
      const og = new THREE.Group();
      og.position.set(side * 0.62, 0.39, -0.05);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.85, 6), tm);
      shaft.rotation.z = -side * Math.PI * 0.5;
      shaft.position.set(side * 0.62, 0, 0);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.022, 0.13), tm);
      blade.position.set(side * 1.48, 0, 0);
      og.add(shaft, blade);
      geos.push(shaft.geometry, blade.geometry);
      grp.add(og);
      return og;
    };
    oarL = makeOar(-1);
    oarR = makeOar(1);
  }
  return { group: grp, oarL, oarR, geos, mats };
}

function buildRivaLaunchMesh() {
  // Iconic Varenna / Lake Como glossy varnished-mahogany & cream Italian runabout (length 6.4 m, beam 2.15 m)!
  const grp = new THREE.Group();
  const mahogB = makeBucket(), hullB = makeBucket(), leatherB = makeBucket(), chromeB = makeBucket(), glassB = makeBucket();
  const cMah = rgb('#8a431b');
  const cCream = rgb('#f3efe6');
  const cAqua = rgb('#246269');
  const cLeath = rgb('#d9bfa0');
  const cChr = rgb('#e4e7ec');
  const cGlass = rgb('#8fb8cc');

  const st = [
    [-3.05, 0.78, -0.14, 0.66],
    [-1.80, 1.02, -0.22, 0.72],
    [-0.20, 1.08, -0.24, 0.78],
    [1.35,  0.96, -0.20, 0.84],
    [2.45,  0.56, -0.08, 0.90],
    [3.28,  0.04, 0.14, 0.96],
  ];
  for (let i = 0; i < st.length - 1; i++) {
    const [y0, w0, zb0, zt0] = st[i], [y1, w1, zb1, zt1] = st[i + 1];
    const zm0 = (zb0 + zt0) * 0.42, zm1 = (zb1 + zt1) * 0.42;
    for (const s of [-1, 1]) {
      const b0 = [s * w0 * 0.72, y0, zb0], b1 = [s * w1 * 0.72, y1, zb1];
      const m0 = [s * w0 * 0.96, y0, zm0], m1 = [s * w1 * 0.96, y1, zm1];
      const t0 = [s * w0, y0, zt0], t1 = [s * w1, y1, zt1];
      if (s > 0) {
        pushQuad(hullB, b0, b1, m1, m0, [1, 0, -0.2], [0, 0], [1, 0], [1, 1], [0, 1], cCream);
        pushQuad(mahogB, m0, m1, t1, t0, [1, 0, 0.1], [0, 0], [1, 0], [1, 1], [0, 1], cMah);
      } else {
        pushQuad(hullB, b1, b0, m0, m1, [-1, 0, -0.2], [0, 0], [1, 0], [1, 1], [0, 1], cCream);
        pushQuad(mahogB, m1, m0, t0, t1, [-1, 0, 0.1], [0, 0], [1, 0], [1, 1], [0, 1], cMah);
      }
    }
    // Foredeck & stern sunpad glossy varnished mahogany
    if (i >= 2 || i === 0) {
      pushQuad(mahogB, [-w0, y0, zt0], [w0, y0, zt0], [w1, y1, zt1], [-w1, y1, zt1], [0, 0, 1],
        [0, 0], [1, 0], [1, 1], [0, 1], cMah);
      // Cream stripe seam inlay down foredeck centerline
      if (i >= 2) {
        pushQuad(hullB, [-0.07, y0, zt0 + 0.012], [0.07, y0, zt0 + 0.012], [0.05, y1, zt1 + 0.012], [-0.05, y1, zt1 + 0.012],
          [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cCream);
      }
    }
  }
  // Transom stern closure
  pushQuad(mahogB, [0.78, -3.05, 0.66], [-0.78, -3.05, 0.66], [-0.56, -3.05, -0.14], [0.56, -3.05, -0.14], [0, -1, 0],
    [0, 0], [1, 0], [1, 1], [0, 1], cMah);
  // Cockpit well side gunwales, turquoise water-stripe, plush stitched leather seats & dashboard
  addBox(mahogB, -1.04, -1.85, 0.25, -0.78, 1.0, 0.78, cMah);
  addBox(mahogB, 0.78, -1.85, 0.25, 1.04, 1.0, 0.78, cMah);
  addBox(mahogB, -0.82, -1.85, 0.18, 0.82, 1.0, 0.26, rgb('#6a3a1d'));
  addBox(leatherB, -0.76, -1.72, 0.26, 0.76, -1.08, 0.56, cLeath);
  addBox(leatherB, -0.76, -1.82, 0.48, 0.76, -1.62, 0.88, cLeath);
  addBox(leatherB, -0.76, -0.45, 0.26, 0.76, 0.15, 0.56, cLeath);
  addBox(leatherB, -0.76, -0.58, 0.48, 0.76, -0.36, 0.88, cLeath);
  // Aft sunpad cushion over varnished stern
  addBox(leatherB, -0.76, -2.86, 0.66, 0.76, -1.92, 0.78, cLeath);
  // Subtle chrome-framed wrap-around Riva panoramic windshield!
  pushQuad(glassB, [-0.88, 0.72, 0.80], [0.88, 0.72, 0.80], [0.80, 0.36, 1.24], [-0.80, 0.36, 1.24], [0, 0.7, 0.7],
    [0, 0], [1, 0], [1, 1], [0, 1], cGlass);
  addBeam(chromeB, [-0.88, 0.72, 0.80], [-0.80, 0.36, 1.24], 0.028, cChr);
  addBeam(chromeB, [0.88, 0.72, 0.80], [0.80, 0.36, 1.24], 0.028, cChr);
  addBeam(chromeB, [-0.80, 0.36, 1.24], [0.80, 0.36, 1.24], 0.030, cChr);
  addBeam(chromeB, [-0.80, 0.36, 1.24], [-0.86, -0.22, 0.80], 0.024, cChr);
  addBeam(chromeB, [0.80, 0.36, 1.24], [0.86, -0.22, 0.80], 0.024, cChr);
  // Chrome bow pennant staff & steering wheel
  addCyl(chromeB, 0, 3.02, 0.94, 1.28, 0.022, 0.014, 6, cChr);
  addCyl(chromeB, -0.34, 0.42, 0.72, 0.96, 0.16, 0.16, 12, cChr);
  // Thin aqua boot-stripe accent
  addBox(hullB, -0.82, -2.95, 0.12, 0.82, 2.2, 0.17, cAqua);

  const mk = (b, m) => { const g = buildBucketGeo(b); const mesh = new THREE.Mesh(g, m); grp.add(mesh); return { g, m, mesh }; };
  const parts = [
    mk(mahogB, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.14, clearcoat: 0.96, clearcoatRoughness: 0.06, envMapIntensity: 1.7 })),
    mk(hullB, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.24, clearcoat: 0.55, envMapIntensity: 1.3 })),
    mk(leatherB, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })),
    mk(chromeB, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.92, envMapIntensity: 1.8 })),
    mk(glassB, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, transparent: true, opacity: 0.42, side: THREE.DoubleSide })),
  ];
  parts.forEach((p, idx) => { if (idx < 4) { p.mesh.castShadow = true; p.mesh.receiveShadow = true; } });
  return { group: grp, geos: parts.map((p) => p.g), mats: parts.map((p) => p.m) };
}

function buildSailboatMesh(scale = 1.0, sharedMats = null) {
  const grp = new THREE.Group();
  const hullB = makeBucket(), woodB = makeBucket(), sailB = makeBucket();
  const cW = rgb('#f6f4ef'), cTrim = rgb('#2b589c'), cWood = rgb('#8a5a36'), cSail = rgb('#fbf8f2');
  addBox(hullB, -0.78, -2.2, -0.10, 0.78, 1.4, 0.48, cW);
  pushTri(hullB, [-0.78, 1.4, 0.48], [0.78, 1.4, 0.48], [0, 2.95, 0.56], [0, 0, 1], [0, 0], [1, 0], [0.5, 1], cW);
  pushQuad(hullB, [-0.78, 1.4, -0.1], [0, 2.95, 0.15], [0, 2.95, 0.56], [-0.78, 1.4, 0.48], [-1, 0.4, 0], [0, 0], [1, 0], [1, 1], [0, 1], cTrim);
  pushQuad(hullB, [0.78, 1.4, 0.48], [0, 2.95, 0.56], [0, 2.95, 0.15], [0.78, 1.4, -0.1], [1, 0.4, 0], [0, 0], [1, 0], [1, 1], [0, 1], cTrim);
  // Mast & boom
  addCyl(woodB, 0, 0.35, 0.48, 6.4, 0.06, 0.035, 8, cWood);
  addBeam(woodB, [0, 0.35, 1.25], [0, -2.15, 1.25], 0.04, cWood);
  // Gently billowed mainsail & jib sail
  const belly = 0.34;
  pushTri(sailB, [0, 0.35, 6.25], [belly, -0.9, 1.35], [0, 0.35, 1.32], [1, 0, 0], [0, 1], [1, 0], [0, 0], cSail);
  pushTri(sailB, [0, 0.35, 6.25], [0, -2.12, 1.32], [belly, -0.9, 1.35], [1, 0, 0], [0, 1], [1, 0], [0, 0], cSail);
  pushTri(sailB, [0, 0.42, 5.45], [0, 2.75, 0.65], [belly * 0.55, 1.4, 0.95], [1, 0, 0], [0, 1], [1, 0], [0, 0], cSail);

  const hg = buildBucketGeo(hullB), wg = buildBucketGeo(woodB), sg = buildBucketGeo(sailB);
  const hm = sharedMats?.hull || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30 });
  const wm = sharedMats?.wood || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const sm = sharedMats?.sail || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const mh = new THREE.Mesh(hg, hm); mh.castShadow = true;
  const mw = new THREE.Mesh(wg, wm); mw.castShadow = true;
  const ms = new THREE.Mesh(sg, sm); ms.castShadow = true;
  grp.add(mh, mw, ms);
  grp.scale.setScalar(scale);
  return { group: grp, geos: [hg, wg, sg], mats: sharedMats ? [] : [hm, wm, sm] };
}

export function buildBoats(spec, sampler) {
  const group = new THREE.Group();
  group.name = 'lake-city-boats';
  const geometries = [];
  const materials = [];
  const waterZ = spec.lake.waterZ;

  // Shared boat materials reduce redundant shader program variants
  const rowShared = {
    hull: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 1.1 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }),
  };
  const sailShared = {
    hull: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30 }),
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
    sail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
  };
  materials.push(rowShared.hull, rowShared.trim, sailShared.hull, sailShared.wood, sailShared.sail);

  // Moored decorative rowboats & graceful sailboats
  const moored = [];
  for (let i = 0; i < (spec.boats?.mooredRowboats || []).length; i++) {
    const cfg = spec.boats.mooredRowboats[i];
    const rb = buildRowboatMesh(cfg.color || 'wood', false, rowShared);
    rb.group.position.copy(s2t(cfg.pos[0], cfg.pos[1], waterZ));
    rb.group.rotation.y = cfg.yaw || 0;
    group.add(rb.group);
    geometries.push(...rb.geos); materials.push(...rb.mats);
    moored.push({ group: rb.group, baseZ: waterZ, phase: i * 1.37, amp: 0.025, baseYaw: cfg.yaw || 0 });
  }
  for (let i = 0; i < (spec.boats?.sailboats || []).length; i++) {
    const cfg = spec.boats.sailboats[i];
    const sb = buildSailboatMesh(cfg.scale || 1.0, sailShared);
    sb.group.position.copy(s2t(cfg.pos[0], cfg.pos[1], waterZ));
    sb.group.rotation.y = cfg.yaw || 0;
    group.add(sb.group);
    geometries.push(...sb.geos); materials.push(...sb.mats);
    moored.push({ group: sb.group, baseZ: waterZ, phase: i * 2.1 + 0.5, amp: 0.032, baseYaw: cfg.yaw || 0 });
  }

  // Interactive hero Rowboat & glossy Italian Riva Launch!
  const heroRow = buildRowboatMesh('wood', true, rowShared);
  const heroRiva = buildRivaLaunchMesh();
  geometries.push(...heroRow.geos, ...heroRiva.geos);
  materials.push(...heroRow.mats, ...heroRiva.mats);
  group.add(heroRow.group, heroRiva.group);

  const wakeGeo = new THREE.RingGeometry(0.55, 1.35, 20);
  wakeGeo.rotateX(-Math.PI / 2);
  const wakeMat = new THREE.MeshBasicMaterial({
    color: '#eaf7f9', transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide,
  });
  geometries.push(wakeGeo); materials.push(wakeMat);
  const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
  group.add(wakeMesh);

  const rowState = {
    x: spec.boats.rowboatSpawn[0], y: spec.boats.rowboatSpawn[1], yaw: Math.PI, speed: 0, oarPhase: 0,
  };
  const rivaState = {
    x: spec.boats.rivaSpawn[0], y: spec.boats.rivaSpawn[1], yaw: -Math.PI * 0.42, speed: 0,
  };
  let craft = 'riva'; // 'riva' | 'rowboat'

  const syncMesh = (mesh, st, time, roll = 0, pitch = 0) => {
    const bob = Math.sin(time * 1.85 + st.x * 0.1) * 0.025;
    mesh.position.copy(s2t(st.x, st.y, waterZ + bob));
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = st.yaw;
    mesh.rotation.x = pitch + Math.sin(time * 1.45) * 0.015;
    mesh.rotation.z = roll + Math.cos(time * 1.25) * 0.018;
  };
  syncMesh(heroRow.group, rowState, 0);
  syncMesh(heroRiva.group, rivaState, 0);

  return {
    group,
    get craft() { return craft; },
    setCraft(next) { craft = next === 'rowboat' ? 'rowboat' : 'riva'; },
    getActiveState() { return craft === 'riva' ? rivaState : rowState; },
    getActiveMesh() { return craft === 'riva' ? heroRiva.group : heroRow.group; },
    getSeatWorld() {
      const m = this.getActiveMesh();
      m.updateMatrixWorld(true);
      const local = craft === 'riva' ? new THREE.Vector3(-0.32, 0.56, 0.08) : new THREE.Vector3(0, 0.30, 0.0);
      return m.localToWorld(local);
    },
    updateIdle(time) {
      for (const m of moored) {
        m.group.position.y = m.baseZ + Math.sin(time * 1.6 + m.phase) * m.amp;
        m.group.rotation.z = Math.sin(time * 1.15 + m.phase) * 0.028;
        m.group.rotation.x = Math.cos(time * 1.35 + m.phase) * 0.018;
      }
      syncMesh(heroRow.group, rowState, time);
      syncMesh(heroRiva.group, rivaState, time);
      wakeMat.opacity = damp(wakeMat.opacity, 0, 4, 0.016);
    },
    stepDrive(dt, input, time) {
      for (const m of moored) {
        m.group.position.y = m.baseZ + Math.sin(time * 1.6 + m.phase) * m.amp;
        m.group.rotation.z = Math.sin(time * 1.15 + m.phase) * 0.028;
      }
      const st = this.getActiveState();
      const maxSpd = craft === 'riva' ? (input.run ? 11.5 : 8.2) : (input.run ? 4.4 : 3.1);
      const accel = craft === 'riva' ? 6.5 : 3.2;
      const targetSpd = input.forward > 0 ? input.forward * maxSpd : input.forward * (maxSpd * 0.35);
      st.speed = damp(st.speed, targetSpd, input.forward !== 0 ? accel * 0.45 : 1.1, dt);
      const steer = clamp((input.strafe || 0) - (input.turn || 0), -1, 1);
      const turnRate = (craft === 'riva' ? 1.15 : 1.45) * (0.45 + 0.55 * Math.min(1, Math.abs(st.speed) / 2.2));
      st.yaw -= steer * turnRate * dt;

      // Forward direction in FloorForge Z-up plan (Three local -Z maps to plan +Y when yaw=0!)
      const fx = -Math.sin(st.yaw), fy = Math.cos(st.yaw);
      const nx = st.x + fx * st.speed * dt;
      const ny = st.y + fy * st.speed * dt;
      const clearance = craft === 'riva' ? -3.4 : -2.2;
      const waterSD = sampler.navigableWaterSD || sampler.lakeWaterSD;
      if (waterSD(nx, ny) < clearance) {
        st.x = nx; st.y = ny;
      } else {
        // Gentle slide along shoreline / island / Raj Niwas palace plinth edge
        if (waterSD(nx, st.y) < clearance) st.x = nx;
        else if (waterSD(st.x, ny) < clearance) st.y = ny;
        st.speed *= 0.45;
      }
      // Animate twin rowing oars in rowboat mode
      if (craft === 'rowboat' && heroRow.oarL && heroRow.oarR) {
        rowState.oarPhase += dt * (1.2 + Math.abs(st.speed) * 1.6);
        const sweep = Math.sin(rowState.oarPhase) * (0.1 + Math.min(0.42, Math.abs(st.speed) * 0.16));
        const dip = Math.cos(rowState.oarPhase) * (0.05 + Math.min(0.18, Math.abs(st.speed) * 0.08));
        heroRow.oarL.rotation.set(0, sweep, dip);
        heroRow.oarR.rotation.set(0, -sweep, -dip);
      }
      const roll = clamp(-steer * Math.min(1, Math.abs(st.speed) / 6) * (craft === 'riva' ? 0.11 : 0.05), -0.14, 0.14);
      const pitch = craft === 'riva' ? clamp(st.speed * 0.011, -0.04, 0.09) : 0;
      syncMesh(heroRow.group, rowState, time, craft === 'rowboat' ? roll : 0, 0);
      syncMesh(heroRiva.group, rivaState, time, craft === 'riva' ? roll : 0, pitch);

      // Subtle trailing white water wake behind active craft
      const wScale = 0.8 + Math.abs(st.speed) * 0.28;
      wakeMesh.position.copy(s2t(st.x - fx * (craft === 'riva' ? 3.2 : 1.8), st.y - fy * (craft === 'riva' ? 3.2 : 1.8), waterZ + 0.03));
      wakeMesh.scale.set(wScale * 0.85, 1, wScale * 1.4);
      wakeMesh.rotation.y = st.yaw;
      wakeMat.opacity = clamp(Math.abs(st.speed) / 9.0, 0, 0.42);
      return { speedKmh: Math.abs(st.speed) * 3.6, craft };
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
