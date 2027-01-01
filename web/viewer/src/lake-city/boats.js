// Watercraft fleet & calm interactive Boat Glide mode [B] on Lago Sereno:
//   - Moored bobbing wooden & yellow Alpine rowboats (Zell am See style!)
//   - 3 graceful white moored sailboats with curved canvas sails (Santorini calm!)
//   - Iconic Lake Como varnished-mahogany & cream Italian RIVA launch (Varenna!)
//   - Drivable Wooden Rowboat (with animated twin oars!) OR Mahogany Riva Launch!
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from '../util.js';
import { addBeam, addCyl, buildBucketGeo, makeBucket, pushQuad, pushTri, rgb, s2t } from './geo.js';
import { patchWindCloth } from './pbr.js';
import { sampleHullBuoyancy } from './physics.js';
import { launch, launchLid, skiff, skiffLid, sloopHull } from './boat-models.js';
import { BOAT_STEP, FixedStepper, FloatResponse, HULLS, OAR, WakeTrail, makeCraftState, oarPose, stepCraft, wakeSource } from './boat-dynamics.js';

// Water knows nothing of hulls: seen from above it would lie inside an open boat. A lid across the opening, written to
// the depth buffer only and after everything opaque, keeps it out.
const makeLidMaterial = () => new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true });
function lidMesh(m) { m.renderOrder = -40; m.castShadow = m.receiveShadow = false; m.userData.skipPlanarRefl = true; m.name = 'vlc-boat-lid'; return m; }

function buildRowboatMesh(withOars = false, sharedMats = null) {
  const grp = new THREE.Group();
  const hullB = makeBucket(), trimB = makeBucket(), lidB = makeBucket();
  // Moored boats get their colour per instance, so their planking is modelled white.
  skiff(hullB, trimB, { hullCol: withOars ? '#96623b' : '#ffffff' });
  skiffLid(lidB);

  const hg = buildBucketGeo(hullB), tg = buildBucketGeo(trimB);
  const hm = sharedMats?.hull || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 1.1 });
  const tm = sharedMats?.trim || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 });
  const mh = new THREE.Mesh(hg, hm); mh.castShadow = true; mh.receiveShadow = true;
  const mt = new THREE.Mesh(tg, tm); mt.castShadow = true;
  grp.add(mh, mt);

  const lg = buildBucketGeo(lidB, { withColor: false });
  grp.add(lidMesh(new THREE.Mesh(lg, sharedMats?.lid || makeLidMaterial())));

  const geos = [hg, tg, lg], mats = sharedMats ? [] : [hm, tm];
  let oarL = null, oarR = null;
  if (withOars) {
    // One spoon-bladed oar about its row-lock: rotation order YZX is sweep, dip, then feather (see oarPose).
    const makeOar = (side) => {
      const og = new THREE.Group();
      og.rotation.order = 'YZX';
      og.position.set(side * OAR.lockX, OAR.lockZ, -OAR.lockY);
      const len = OAR.tip - 0.30 - OAR.inboard;
      const parts = [
        new THREE.CylinderGeometry(0.019, 0.024, len, 8).rotateZ(-side * Math.PI * 0.5).translate(side * (OAR.inboard + len / 2), 0, 0),
        new THREE.CylinderGeometry(0.017, 0.017, 0.20, 8).rotateZ(-side * Math.PI * 0.5).translate(side * (OAR.grip), 0, 0),
        new THREE.CylinderGeometry(0.031, 0.031, 0.10, 8).rotateZ(-side * Math.PI * 0.5),
      ];
      const blade = new THREE.BoxGeometry(0.50, 0.016, 0.15, 6, 1, 4);
      const bp = blade.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const u = (bp.getX(i) * side + 0.25) / 0.5, w = 0.42 + 0.58 * Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.5) - 0.18 * Math.max(0, u - 0.86) / 0.14;
        const z = bp.getZ(i) * w;
        bp.setXYZ(i, bp.getX(i), bp.getY(i) - 0.016 * u * u + z * z * 2.4, z);
      }
      blade.translate(side * (OAR.tip - 0.25), 0, 0);
      parts.push(blade);
      const cols = [rgb('#b98a57'), rgb('#6b4527'), rgb('#3b2a1c'), rgb('#c79a63')];
      parts.forEach((g, k) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(cols[k], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); });
      const merged = mergeGeometries(parts); parts.forEach((g) => g.dispose()); merged.computeVertexNormals();
      const mesh = new THREE.Mesh(merged, tm); mesh.castShadow = true; mesh.name = 'vlc-oar';
      og.add(mesh);
      geos.push(merged);
      grp.add(og);
      return og;
    };
    oarL = makeOar(-1);
    oarR = makeOar(1);
  }
  return { group: grp, oarL, oarR, geos, mats };
}

function buildRivaLaunchMesh(sharedUniforms = null, lidMat = null) {
  // Iconic Varenna / Lake Como glossy varnished-mahogany & cream Italian runabout (length 6.4 m, beam 2.15 m)!
  const grp = new THREE.Group();
  const mahogB = makeBucket(), hullB = makeBucket(), leatherB = makeBucket(), chromeB = makeBucket(), glassB = makeBucket();
  launch({ mahogany: mahogB, hull: hullB, leather: leatherB, chrome: chromeB, glass: glassB });

  const mk = (b, m) => { const g = buildBucketGeo(b); const mesh = new THREE.Mesh(g, m); grp.add(mesh); return { g, m, mesh }; };
  const parts = [
    mk(mahogB, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.14, clearcoat: 0.96, clearcoatRoughness: 0.06, envMapIntensity: 1.7 })),
    mk(hullB, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.24, clearcoat: 0.55, envMapIntensity: 1.3 })),
    mk(leatherB, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })),
    mk(chromeB, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.92, envMapIntensity: 1.8 })),
    mk(glassB, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, transparent: true, opacity: 0.42, side: THREE.DoubleSide })),
  ];
  const lidB = makeBucket(); launchLid(lidB);
  const lidGeo = buildBucketGeo(lidB, { withColor: false });
  grp.add(lidMesh(new THREE.Mesh(lidGeo, lidMat || makeLidMaterial())));
  parts.forEach((p, idx) => { if (idx < 4) { p.mesh.castShadow = true; p.mesh.receiveShadow = true; } });
  // Fluttering cloth bow pennant (inspired by Lake Como / Swiss launch burgees!) mounted on bow staff
  const penGeo = new THREE.PlaneGeometry(0.46, 0.24, 6, 2);
  // Pin left edge (u=0) at bow staff and stream aft along local +Z
  penGeo.translate(0.23, 0, 0);
  penGeo.rotateY(-Math.PI * 0.5);
  const penMat = new THREE.MeshStandardMaterial({
    color: '#c83434', roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide,
  });
  if (sharedUniforms) patchWindCloth(penMat, sharedUniforms, { amp: 0.065, freq: 7.4, pinMode: 'uvx' });
  const pennant = new THREE.Mesh(penGeo, penMat);
  pennant.name = 'vlc-riva-pennant';
  pennant.position.copy(s2t(0, 3.02, 1.16));
  pennant.userData.skipPlanarRefl = true;
  grp.add(pennant);
  return { group: grp, trim: parts[3].m, geos: [...parts.map((p) => p.g), penGeo, lidGeo], mats: [...parts.map((p) => p.m), penMat] };
}

function buildSailboatMesh(scale = 1.0, sharedMats = null) {
  const grp = new THREE.Group();
  const hullB = makeBucket(), woodB = makeBucket(), sailB = makeBucket();
  const cWood = rgb('#8a5a36'), cSail = rgb('#fbf8f2');
  sloopHull(hullB, woodB);
  // Mast & boom
  addCyl(woodB, 0, 0.35, 0.48, 6.4, 0.06, 0.035, 8, cWood);
  addBeam(woodB, [0, 0.35, 1.25], [0, -2.15, 1.25], 0.04, cWood);
  // Watertight subdivided curved mainsail & jib sail (consistent pinned luff u=0 -> single apex UV [1, 0.5] at clew!)
  const addCurvedSail = (pHead, pTack, pClew, bellyAmt, segs = 4) => {
    const pt = (u, v) => {
      // Barycentric triangle: u=0 along pinned luff (pTack..pHead), u=1 at free clew (pClew), v=0 bottom .. v=1 head
      const a = v * (1 - u); // weight on pHead
      const b = (1 - v) * (1 - u); // weight on pTack
      const c = u; // weight on pClew
      const billow = bellyAmt * Math.sin(Math.min(1, u * 1.15) * Math.PI) * Math.sin((1 - u) * Math.PI * 0.5 + 0.15) * Math.sin((0.15 + 0.78 * v) * Math.PI);
      return [
        pHead[0] * a + pTack[0] * b + pClew[0] * c + billow,
        pHead[1] * a + pTack[1] * b + pClew[1] * c,
        pHead[2] * a + pTack[2] * b + pClew[2] * c,
      ];
    };
    const uvAt = (u, v) => [u, v * (1 - u) + 0.5 * u];
    for (let iu = 0; iu < segs; iu++) {
      const u0 = iu / segs, u1 = (iu + 1) / segs;
      for (let iv = 0; iv < segs; iv++) {
        const v0 = iv / segs, v1 = (iv + 1) / segs;
        if (iu === segs - 1) {
          pushTri(sailB, pt(u0, v0), pClew, pt(u0, v1), [1, 0, 0], uvAt(u0, v0), [1, 0.5], uvAt(u0, v1), cSail);
        } else {
          pushQuad(sailB, pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), [1, 0, 0], uvAt(u0, v0), uvAt(u1, v0), uvAt(u1, v1), uvAt(u0, v1), cSail);
        }
      }
    }
  };
  addCurvedSail([0, 0.35, 6.25], [0, 0.35, 1.32], [0, -2.12, 1.32], 0.34, 4);
  addCurvedSail([0, 0.42, 5.45], [0, 2.75, 0.65], [0, 0.55, 0.92], 0.20, 3);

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

/** Middle of the seat tops and the launch's steering wheel, in boat space (Three axes: bow along -Z). */
const SEAT = { riva: new THREE.Vector3(-0.32, 0.56, 0.08), rowboat: new THREE.Vector3(0, 0.27, 0) };
const WHEEL = { center: new THREE.Vector3(-0.32, 0.90, -0.32), radius: 0.17, tilt: 0.44 };
const rivaTrim = (riva) => riva.trim;

export function buildBoats(spec, sampler, sharedUniforms = null) {
  const group = new THREE.Group();
  group.name = 'lake-city-boats';
  const geometries = [];
  const materials = [];
  const waterZ = spec.lake.waterZ;

  // Shared boat materials reduce redundant shader program variants
  const rowShared = {
    hull: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 1.1 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }),
    lid: makeLidMaterial(),
  };
  const sailShared = {
    hull: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30 }),
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
    sail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
  };
  if (sharedUniforms) {
    patchWindCloth(sailShared.sail, sharedUniforms, { amp: 0.14, freq: 4.8, pinMode: 'uvx' });
  }
  materials.push(rowShared.hull, rowShared.trim, rowShared.lid, sailShared.hull, sailShared.wood, sailShared.sail);

  const bodyAt = (pos) => sampler.waterBodyAt?.(pos[0], pos[1], 0.5)?.id || 'lago-sereno';
  // What the water is doing where a hull floats: the same calm, wave scale and wind the lake is drawn with.
  let water = null;
  const FALLBACK = { calm: 0.52, waveScale: 1 };
  const surfaceOf = (body) => water?.getSurfaceState?.(body) || FALLBACK;
  // The steered hulls' wakes, as places and times: moored boats rock when a crest actually reaches them.
  const wakes = {
    riva: new WakeTrail({ spacing: HULLS.riva.stamp.gap, speed: HULLS.riva.waveSpeed, gain: HULLS.riva.trailGain }),
    rowboat: new WakeTrail({ spacing: HULLS.rowboat.stamp.gap, speed: HULLS.rowboat.waveSpeed, gain: HULLS.rowboat.trailGain }),
  };
  let simTime = 0;
  let lastDt = 1 / 60;
  const openWater = (x, y) => (sampler.lakeWaterSD?.(x, y) ?? -1) < 0.4 || (sampler.navigableWaterSD?.(x, y) ?? -1) < 0.4;
  const wakeOpts = { minAge: 0, open: openWater };
  const localWave = (x, y, minAge = 0) => {
    wakeOpts.minAge = minAge;
    return (wakes.riva.count ? wakes.riva.elevation(x, y, simTime, wakeOpts) : 0) + (wakes.rowboat.count ? wakes.rowboat.elevation(x, y, simTime, wakeOpts) : 0);
  };
  const _rock = { heave: 0, pitch: 0, roll: 0 };
  // Heave and slope of the local waves under a hull, from three points (bow, port quarter, starboard quarter).
  const rockAt = (x, y, yaw, halfLength, halfBeam, minAge = 0) => {
    _rock.heave = _rock.pitch = _rock.roll = 0;
    if (!wakes.riva.count && !wakes.rowboat.count) return _rock;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const b = localWave(x - s * halfLength, y + c * halfLength, minAge);
    const p = localWave(x + s * halfLength * 0.8 - c * halfBeam, y - c * halfLength * 0.8 - s * halfBeam, minAge);
    const q = localWave(x + s * halfLength * 0.8 + c * halfBeam, y - c * halfLength * 0.8 + s * halfBeam, minAge);
    _rock.heave = (b + p + q) / 3; _rock.pitch = Math.atan2(b - (p + q) * 0.5, halfLength * 1.8); _rock.roll = Math.atan2(q - p, halfBeam * 2);
    return _rock;
  };

  // Moored decorative rowboats & graceful sailboats batched into InstancedMeshes!
  const mooredRowEntries = [];
  const mooredRowCfgs = spec.boats?.mooredRowboats || [];
  let rowHullInst = null, rowTrimInst = null, rowLidInst = null;
  if (mooredRowCfgs.length) {
    const protoW = buildRowboatMesh(false, rowShared);
    const [hg, tg, lg] = protoW.geos;
    geometries.push(hg, tg, lg);
    rowLidInst = lidMesh(new THREE.InstancedMesh(lg, rowShared.lid, mooredRowCfgs.length));
    rowHullInst = new THREE.InstancedMesh(hg, rowShared.hull, mooredRowCfgs.length);
    rowTrimInst = new THREE.InstancedMesh(tg, rowShared.trim, mooredRowCfgs.length);
    rowHullInst.castShadow = true; rowHullInst.receiveShadow = true;
    rowTrimInst.castShadow = true;
    rowHullInst.name = 'vlc-boats-moored-row-hull';
    rowTrimInst.name = 'vlc-boats-moored-row-trim';
    const cWood = new THREE.Color('#8b5936'), cYel = new THREE.Color('#d8ae42');
    const rowBox = new THREE.Box3();
    for (let i = 0; i < mooredRowCfgs.length; i++) {
      const cfg = mooredRowCfgs[i];
      const p = s2t(cfg.pos[0], cfg.pos[1], waterZ);
      mooredRowEntries.push({ x: p.x, z: p.z, baseZ: waterZ, yaw: cfg.yaw || 0, body: bodyAt(cfg.pos), rock: new FloatResponse(0.78, 0.15), radius: 1.5 });
      rowBox.expandByPoint(new THREE.Vector3(p.x - 3.5, p.y - 1.0, p.z - 3.5));
      rowBox.expandByPoint(new THREE.Vector3(p.x + 3.5, p.y + 2.0, p.z + 3.5));
      rowHullInst.setColorAt(i, cfg.color === 'yellow' ? cYel : cWood);
    }
    const rowSphere = rowBox.getBoundingSphere(new THREE.Sphere());
    rowHullInst.boundingSphere = rowSphere.clone();
    rowTrimInst.boundingSphere = rowSphere.clone();
    rowLidInst.boundingSphere = rowSphere.clone();
    rowHullInst.frustumCulled = true; rowTrimInst.frustumCulled = true;
    if (rowHullInst.instanceColor) rowHullInst.instanceColor.needsUpdate = true;
    group.add(rowHullInst, rowTrimInst, rowLidInst);
  }

  const mooredSailEntries = [];
  const mooredSailCfgs = spec.boats?.sailboats || [];
  let sailHullInst = null, sailWoodInst = null, sailCanvasInst = null;
  if (mooredSailCfgs.length) {
    const protoS = buildSailboatMesh(1.0, sailShared);
    const [hg, wg, sg] = protoS.geos;
    geometries.push(hg, wg, sg);
    sailHullInst = new THREE.InstancedMesh(hg, sailShared.hull, mooredSailCfgs.length);
    sailWoodInst = new THREE.InstancedMesh(wg, sailShared.wood, mooredSailCfgs.length);
    sailCanvasInst = new THREE.InstancedMesh(sg, sailShared.sail, mooredSailCfgs.length);
    for (const im of [sailHullInst, sailWoodInst, sailCanvasInst]) {
      im.castShadow = true;
      im.frustumCulled = false;
      group.add(im);
    }
    sailHullInst.name = 'vlc-boats-moored-sail-hull';
    sailWoodInst.name = 'vlc-boats-moored-sail-wood';
    sailCanvasInst.name = 'vlc-boats-moored-sail-canvas';
    const sailBox = new THREE.Box3();
    for (let i = 0; i < mooredSailCfgs.length; i++) {
      const cfg = mooredSailCfgs[i];
      const sc = cfg.scale || 1.0;
      const p = s2t(cfg.pos[0], cfg.pos[1], waterZ);
      mooredSailEntries.push({ x: p.x, z: p.z, baseZ: waterZ, yaw: cfg.yaw || 0, scale: sc, body: bodyAt(cfg.pos), rock: new FloatResponse(0.46, 0.12), radius: 2.0 * sc });
      const pad = 6.0 * sc;
      sailBox.expandByPoint(new THREE.Vector3(p.x - pad, p.y - 1.5, p.z - pad));
      sailBox.expandByPoint(new THREE.Vector3(p.x + pad, p.y + 12.0 * sc, p.z + pad));
    }
    const sailSphere = sailBox.getBoundingSphere(new THREE.Sphere());
    for (const im of [sailHullInst, sailWoodInst, sailCanvasInst]) {
      im.boundingSphere = sailSphere.clone();
      im.frustumCulled = true;
    }
  }
  const _mDummy = new THREE.Object3D();
  const updateMooredInstances = (time, withPitch = true, motionMul = 1.0) => {
    const rain = sharedUniforms?.uRain?.value ?? 0;
    const windStr = sharedUniforms?.uWindStrength?.value ?? 1.0;
    const freeze = clamp(1.0 - motionMul, 0, 1);
    if (rowHullInst && rowTrimInst) {
      for (let i = 0; i < mooredRowEntries.length; i++) {
        const m = mooredRowEntries[i];
        const sf = surfaceOf(m.body);
        const buoy = sampleHullBuoyancy(m.x, -m.z, m.yaw, time, {
          halfLength: 1.65, halfBeam: 0.58, calm: sf.calm, waveScale: sf.waveScale, rain, freeze, shoreDist: 6.0, windStrength: windStr,
        });
        const w = rockAt(m.x, -m.z, m.yaw, 1.5, 0.55), k = m.rock.step(w.heave * motionMul, w.pitch * motionMul, w.roll * motionMul, lastDt);
        _mDummy.position.set(m.x, m.baseZ + buoy.heave + k[0], m.z);
        _mDummy.rotation.set(withPitch ? buoy.pitch * 0.85 + k[2] : 0, m.yaw, buoy.roll * 0.95 + k[4]);
        _mDummy.scale.setScalar(1);
        _mDummy.updateMatrix();
        rowHullInst.setMatrixAt(i, _mDummy.matrix);
        rowTrimInst.setMatrixAt(i, _mDummy.matrix);
        rowLidInst.setMatrixAt(i, _mDummy.matrix);
      }
      rowHullInst.instanceMatrix.needsUpdate = true;
      rowTrimInst.instanceMatrix.needsUpdate = true;
      rowLidInst.instanceMatrix.needsUpdate = true;
    }
    if (sailHullInst && sailWoodInst && sailCanvasInst) {
      for (let i = 0; i < mooredSailEntries.length; i++) {
        const m = mooredSailEntries[i];
        const sf = surfaceOf(m.body);
        const buoy = sampleHullBuoyancy(m.x, -m.z, m.yaw, time, {
          halfLength: 2.3 * m.scale, halfBeam: 0.78 * m.scale, calm: sf.calm, waveScale: sf.waveScale, rain, freeze, shoreDist: 10.0, windStrength: windStr,
        });
        const w = rockAt(m.x, -m.z, m.yaw, 2.1 * m.scale, 0.75 * m.scale), k = m.rock.step(w.heave * motionMul, w.pitch * 0.8 * motionMul, w.roll * 0.8 * motionMul, lastDt);
        _mDummy.position.set(m.x, m.baseZ + buoy.heave + k[0], m.z);
        _mDummy.rotation.set(withPitch ? buoy.pitch * 0.82 + k[2] : 0, m.yaw, buoy.roll * 1.05 + k[4]);
        _mDummy.scale.setScalar(m.scale);
        _mDummy.updateMatrix();
        sailHullInst.setMatrixAt(i, _mDummy.matrix);
        sailWoodInst.setMatrixAt(i, _mDummy.matrix);
        sailCanvasInst.setMatrixAt(i, _mDummy.matrix);
      }
      sailHullInst.instanceMatrix.needsUpdate = true;
      sailWoodInst.instanceMatrix.needsUpdate = true;
      sailCanvasInst.instanceMatrix.needsUpdate = true;
    }
  };
  updateMooredInstances(0, true);

  // Interactive hero Rowboat & glossy Italian Riva Launch!
  const heroRow = buildRowboatMesh(true, rowShared);
  const heroRiva = buildRivaLaunchMesh(sharedUniforms, rowShared.lid);
  geometries.push(...heroRow.geos, ...heroRiva.geos);
  materials.push(...heroRow.mats, ...heroRiva.mats);
  group.add(heroRow.group, heroRiva.group);

  // A turned wheel for the launch: separate from the hull, because it is seen turning in the driver's hands.
  const wheelGeo = new THREE.TorusGeometry(WHEEL.radius, 0.014, 8, 28);
  const wheel = new THREE.Mesh(mergeGeometries([wheelGeo, ...[0, 1, 2].map((i) => new THREE.CylinderGeometry(0.008, 0.011, WHEEL.radius, 6).translate(0, WHEEL.radius / 2, 0).rotateZ(i * Math.PI * 2 / 3))]), rivaTrim(heroRiva));
  wheelGeo.dispose();
  { const n = wheel.geometry.attributes.position.count, c = new Float32Array(n * 3).fill(0.86); wheel.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  wheel.position.copy(WHEEL.center); wheel.rotation.order = 'XYZ'; wheel.rotation.x = -WHEEL.tilt; wheel.name = 'vlc-riva-wheel';
  heroRiva.group.add(wheel); geometries.push(wheel.geometry);

  const rowState = makeCraftState(spec.boats.rowboatSpawn[0], spec.boats.rowboatSpawn[1], Math.PI);
  const rivaState = makeCraftState(spec.boats.rivaSpawn[0], spec.boats.rivaSpawn[1], -Math.PI * 0.42);
  let craft = 'riva'; // 'riva' | 'rowboat'
  const stepper = new FixedStepper(BOAT_STEP, 6);
  const KEYS = ['x', 'y', 'roll', 'pitch'];
  // The pose drawn lies between the last two fixed steps, so motion stays even when the display is not a multiple of 60.
  const shown = { riva: { ...rivaState }, rowboat: { ...rowState } };
  const before = { riva: { ...rivaState }, rowboat: { ...rowState } };
  const keep = (to, st) => { for (const k of KEYS) to[k] = st[k]; to.yaw = st.yaw; to.phase = st.phase; to.effortL = st.effortL; to.effortR = st.effortR; to.speed = st.speed; };
  let helm = 0; // steering wheel angle, radians, + to the driver's left

  const syncMesh = (mesh, st, time, motionMul = 1.0, isRiva = true) => {
    const rain = sharedUniforms?.uRain?.value ?? 0;
    const windStr = sharedUniforms?.uWindStrength?.value ?? 1.0;
    const freeze = clamp(1.0 - motionMul, 0, 1);
    const shore = Math.max(0.5, -(sampler.lakeWaterSD?.(st.x, st.y) ?? -10));
    const H = isRiva ? HULLS.riva : HULLS.rowboat;
    if (st._x === undefined || Math.hypot(st.x - st._x, st.y - st._y) > 6) st.body = bodyAt([st.x, st.y]), st._x = st.x, st._y = st.y;
    const sf = surfaceOf(st.body);
    const buoy = sampleHullBuoyancy(st.x, st.y, st.yaw, time, {
      halfLength: H.halfLength, halfBeam: H.halfBeam, calm: sf.calm, waveScale: sf.waveScale, rain, freeze, shoreDist: shore, windStrength: windStr,
    });
    // Its own fresh wake never lifts a hull; one it crosses a few seconds later does.
    const w = rockAt(st.x, st.y, st.yaw, H.halfLength * 0.85, H.halfBeam, 3.5);
    const k = st.rock.step(w.heave * motionMul, w.pitch * motionMul, w.roll * motionMul, lastDt);
    // Up on the plane a launch rides a little higher.
    const lift = isRiva ? 0.055 * clamp((Math.abs(st.speed) - 3) / 5, 0, 1) : 0;
    mesh.position.copy(s2t(st.x, st.y, waterZ + buoy.heave + k[0] + lift));
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(st.pitch + buoy.pitch * 0.88 + k[2], st.yaw, st.roll + buoy.roll * 0.92 + k[4]);
  };
  shown.riva.rock = new FloatResponse(0.62, 0.22); shown.rowboat.rock = new FloatResponse(0.80, 0.17);
  const poseOars = (st) => {
    for (const side of [-1, 1]) {
      const e = side < 0 ? st.effortL : st.effortR, o = oarPose(st.phase, e), g = side < 0 ? heroRow.oarL : heroRow.oarR;
      g.rotation.set(o.feather * Math.PI * 0.5 * side, side * o.sweep, -side * o.dip);
      const q = side < 0 ? stroke.port : stroke.star; q.pull = o.pull; q.drive = o.drive;
    }
  };
  const stroke = { port: { pull: 0, drive: 0 }, star: { pull: 0, drive: 0 } };
  poseOars(rowState);
  syncMesh(heroRow.group, shown.rowboat, 0, 1.0, false);
  syncMesh(heroRiva.group, shown.riva, 0, 1.0, true);

  // Anything a hull can run into: banks and islands from the water map, then moored boats and the other craft as discs.
  const waterSD = sampler.navigableWaterSD || sampler.lakeWaterSD;
  let other = null;
  const obstacles = (x, y) => {
    let d = waterSD(x, y);
    if (d < -14) d = -14;
    for (const m of mooredRowEntries) d = Math.max(d, m.radius - Math.hypot(x - m.x, y + m.z));
    for (const m of mooredSailEntries) d = Math.max(d, m.radius - Math.hypot(x - m.x, y + m.z));
    if (other) d = Math.max(d, (other === rivaState ? 1.6 : 1.1) - Math.hypot(x - other.x, y - other.y));
    return d;
  };
  let emit = null, driveOpts = null;
  const NO_HANDS = { forward: 0, strafe: 0, turn: 0, run: false };
  const env = {
    sd: obstacles,
    surface: (x, y) => localWave(x, y, 1.2),
    splash: (x, y, radius, height, foam) => emit?.(x, y, radius, height, { foam, slick: 0 }),
  };
  const events = { blades: 0, bump: 0 };
  const _tmp = new THREE.Vector3();

  return {
    group,
    get craft() { return craft; },
    setCraft(next) { craft = next === 'rowboat' ? 'rowboat' : 'riva'; },
    getActiveState() { return craft === 'riva' ? rivaState : rowState; },
    getActiveMesh() { return craft === 'riva' ? heroRiva.group : heroRow.group; },
    getSeatWorld() {
      const m = this.getActiveMesh();
      m.updateMatrixWorld(true);
      return m.localToWorld(_tmp.copy(craft === 'riva' ? SEAT.riva : SEAT.rowboat).clone());
    },
    nearestPier(px, py, maxDist = 18) {
      let best = null;
      for (const pier of spec.piers || []) {
        const root = pier.anchor || pier.pos || pier.start;
        if (!root) continue;
        const yaw = pier.yaw || 0;
        const outX = Math.sin(yaw), outY = -Math.cos(yaw);
        const len = pier.length || 8;
        const tip = pier.tip || [root[0] + outX * len, root[1] + outY * len];
        const dRoot = Math.hypot(px - root[0], py - root[1]);
        const dTip = Math.hypot(px - tip[0], py - tip[1]);
        const d = Math.min(dRoot, dTip);
        if (d <= maxDist && (!best || d < best.dist)) {
          best = {
            id: pier.id || 'pier',
            label: pier.name || pier.label || pier.id || 'Lakeside Pier',
            yaw,
            root,
            tip,
            outDir: [outX, outY],
            // Step ashore cleanly behind the pier root along its actual landward axis (works for N/S/E/W piers!)
            landingPlan: [root[0] - outX * 2.1, root[1] - outY * 2.1],
            dist: d,
          };
        }
      }
      return best;
    },
    positionNearPier(pier) {
      if (!pier) return;
      const st = this.getActiveState();
      const tip = pier.tip || pier.root;
      const [ox, oy] = pier.outDir || [Math.sin(pier.yaw || 0), -Math.cos(pier.yaw || 0)];
      const waterSD = sampler.navigableWaterSD || sampler.lakeWaterSD;
      const candidates = [
        [tip[0] + ox * 3.6 - oy * 2.0, tip[1] + oy * 3.6 + ox * 2.0],
        [tip[0] + ox * 3.6 + oy * 2.0, tip[1] + oy * 3.6 - ox * 2.0],
        [tip[0] + ox * 4.8, tip[1] + oy * 4.8],
      ];
      for (const [tx, ty] of candidates) {
        if (!waterSD || waterSD(tx, ty) < -2.2) {
          st.x = tx; st.y = ty; st.speed = 0;
          break;
        }
      }
    },
    /** The lake the boats float on (water.js), for its live calm and wave scale. */
    linkWater(w) { water = w || null; wakeOpts.open = water?.openAt || openWater; water?.setHullRock?.(rockAt); },
    /** Handles, wheel and stroke in world space, for whoever sits in the boat. side: -1 port, +1 starboard. */
    getOarGrip(side, out, axis = null) {
      const o = side < 0 ? heroRow.oarL : heroRow.oarR;
      o.updateWorldMatrix(true, false);
      out.set(side * OAR.grip, 0, 0).applyMatrix4(o.matrixWorld);
      if (axis) axis.set(side, 0, 0).transformDirection(o.matrixWorld);
      return out;
    },
    get stroke() { return stroke; },
    getWheel(out) {
      heroRiva.group.updateWorldMatrix(true, false);
      out.center.copy(WHEEL.center).applyMatrix4(heroRiva.group.matrixWorld);
      out.axis.set(0, Math.sin(WHEEL.tilt), Math.cos(WHEEL.tilt)).transformDirection(heroRiva.group.matrixWorld);
      out.radius = WHEEL.radius; out.angle = helm;
      return out;
    },
    get wakes() { return wakes; },
    get events() { return events; },
    /** Height of the boats' own waves at a plan point (m). */
    localWaveAt(x, y) { return localWave(x, y); },
    rockAt,
    updateIdle(time, freeze = 0, dt = 1 / 60) {
      const st = this.getActiveState();
      // Left to itself a hull keeps gliding and settles; the hand on the oar or the throttle is simply gone.
      if (dt > 0 && (Math.abs(st.speed) > 0.03 || Math.abs(st.slip) > 0.03 || Math.abs(st.pitch) + Math.abs(st.roll) > 0.002)) { this.stepDrive(dt, NO_HANDS, time, freeze, driveOpts); return; }
      const motionMul = Math.max(0, 1 - freeze);
      lastDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.1);
      simTime += lastDt;
      st.speed = st.slip = 0;
      updateMooredInstances(time, true, motionMul);
      keep(shown.rowboat, rowState); keep(before.rowboat, rowState); syncMesh(heroRow.group, shown.rowboat, time, motionMul, false);
      keep(shown.riva, rivaState); keep(before.riva, rivaState); syncMesh(heroRiva.group, shown.riva, time, motionMul, true);
      poseOars(rowState);
    },
    stepDrive(dt, input, time, freeze = 0, opts = null) {
      const motionMul = Math.max(0, 1 - freeze);
      const isRiva = craft === 'riva';
      const st = this.getActiveState();
      const H = HULLS[craft], prev = before[craft], out = shown[craft];
      lastDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.1);
      other = isRiva ? rowState : rivaState;
      if (opts) driveOpts = opts;
      emit = freeze < 0.25 ? opts?.onRipple || null : null;
      if (Math.hypot(st.x - prev.x, st.y - prev.y) > 5) { keep(prev, st); stepper.reset(); wakes[craft].clear(); } // put somewhere else: nothing to blend from
      const steer = clamp((input.strafe || 0) - (input.turn || 0), -1, 1);
      const cmd = { forward: clamp(input.forward || 0, -1, 1), steer, run: Boolean(input.run) };
      const entries0 = st.entries;
      const alpha = stepper.advance(dt, (h) => {
        keep(prev, st);
        simTime += h;
        stepCraft(st, craft, cmd, h, env);
        const src = wakeSource(craft, st.speed, st.throttle);
        const s = Math.sin(st.yaw), c = Math.cos(st.yaw), dir = st.speed < 0 ? -1 : 1;
        // Every so many metres of travel (never "every other frame") the hull leaves its mark on the water.
        wakes[craft].advance(simTime, st.x, st.y, st.yaw, freeze < 0.25 ? src.height : 0, emit ? (x, y, h2) => {
          emit(x - s * H.bow * dir, y + c * H.bow * dir, H.stamp.bow, h2, { foam: src.foam * 0.30, slick: 0, foamRadius: H.stamp.bow * 0.8 });
          emit(x - s * H.stern * dir, y + c * H.stern * dir, H.stamp.stern, -h2 * 0.9, { foam: src.foam, slick: Math.min(1, src.height * 9), foamRadius: H.stamp.foam });
        } : null);
      });
      events.blades = st.entries - entries0;
      for (const k of KEYS) out[k] = prev[k] + (st[k] - prev[k]) * alpha;
      let dyaw = (st.yaw - prev.yaw) % (Math.PI * 2);
      if (dyaw > Math.PI) dyaw -= Math.PI * 2; else if (dyaw < -Math.PI) dyaw += Math.PI * 2;
      out.yaw = prev.yaw + dyaw * alpha;
      let dph = st.phase - prev.phase; if (dph < -0.5) dph += 1; else if (dph > 0.5) dph -= 1;
      out.phase = (prev.phase + dph * alpha + 1) % 1;
      out.effortL = prev.effortL + (st.effortL - prev.effortL) * alpha; out.effortR = prev.effortR + (st.effortR - prev.effortR) * alpha;
      out.speed = st.speed;
      updateMooredInstances(time, true, motionMul);
      const idle = isRiva ? 'rowboat' : 'riva';
      keep(shown[idle], isRiva ? rowState : rivaState);
      syncMesh(heroRow.group, shown.rowboat, time, motionMul, false);
      syncMesh(heroRiva.group, shown.riva, time, motionMul, true);
      poseOars(shown.rowboat);
      if (isRiva) { helm += (-steer * 1.9 - helm) * (1 - Math.exp(-lastDt * 5)); wheel.rotation.z = helm; }
      return { speedKmh: Math.abs(st.speed) * 3.6, craft, helm, throttle: st.throttle };
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
