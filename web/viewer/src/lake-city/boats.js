// Watercraft fleet & calm interactive Boat Glide mode [B] on Lago Sereno:
//   - Moored bobbing wooden & yellow Alpine rowboats (Zell am See style!)
//   - 3 graceful white moored sailboats with curved canvas sails (Santorini calm!)
//   - Iconic Lake Como varnished-mahogany & cream Italian RIVA launch (Varenna!)
//   - Drivable Wooden Rowboat (with animated twin oars!) OR Mahogany Riva Launch!
import * as THREE from 'three';
import { clamp, damp } from '../util.js';
import { addBeam, addBox, addCyl, buildBucketGeo, makeBucket, pushQuad, pushTri, rgb, s2t } from './geo.js';
import { patchWindCloth } from './pbr.js';
import { sampleHullBuoyancy } from './physics.js';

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

function buildRivaLaunchMesh(sharedUniforms = null) {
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
  // Sleek low-slung chrome-framed wrap-around Riva Aquarama panoramic windshield (clear sightline from Captain helm view!)
  pushQuad(glassB, [-0.88, 0.72, 0.80], [0.88, 0.72, 0.80], [0.80, 0.36, 1.11], [-0.80, 0.36, 1.11], [0, 0.7, 0.7],
    [0, 0], [1, 0], [1, 1], [0, 1], cGlass);
  addBeam(chromeB, [-0.88, 0.72, 0.80], [-0.80, 0.36, 1.11], 0.024, cChr);
  addBeam(chromeB, [0.88, 0.72, 0.80], [0.80, 0.36, 1.11], 0.024, cChr);
  addBeam(chromeB, [-0.80, 0.36, 1.11], [0.80, 0.36, 1.11], 0.024, cChr);
  addBeam(chromeB, [-0.80, 0.36, 1.11], [-0.86, -0.22, 0.80], 0.022, cChr);
  addBeam(chromeB, [0.80, 0.36, 1.11], [0.86, -0.22, 0.80], 0.022, cChr);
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
  return { group: grp, geos: [...parts.map((p) => p.g), penGeo], mats: [...parts.map((p) => p.m), penMat] };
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
  };
  const sailShared = {
    hull: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30 }),
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
    sail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
  };
  if (sharedUniforms) {
    patchWindCloth(sailShared.sail, sharedUniforms, { amp: 0.14, freq: 4.8, pinMode: 'uvx' });
  }
  materials.push(rowShared.hull, rowShared.trim, sailShared.hull, sailShared.wood, sailShared.sail);

  // Moored decorative rowboats & graceful sailboats batched into InstancedMeshes!
  const mooredRowEntries = [];
  const mooredRowCfgs = spec.boats?.mooredRowboats || [];
  let rowHullInst = null, rowTrimInst = null;
  if (mooredRowCfgs.length) {
    const protoW = buildRowboatMesh('wood', false, rowShared);
    // Use white neutral vertex colors on instanced hull so setColorAt drives wood vs yellow cleanly
    const hg = protoW.geos[0], tg = protoW.geos[1];
    const colAttr = hg.getAttribute('color');
    if (colAttr) {
      for (let k = 0; k < colAttr.count; k++) colAttr.setXYZ(k, 1, 1, 1);
      colAttr.needsUpdate = true;
    }
    geometries.push(hg, tg);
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
      mooredRowEntries.push({ x: p.x, z: p.z, baseZ: waterZ, yaw: cfg.yaw || 0, phase: i * 1.37, amp: 0.025 });
      rowBox.expandByPoint(new THREE.Vector3(p.x - 3.5, p.y - 1.0, p.z - 3.5));
      rowBox.expandByPoint(new THREE.Vector3(p.x + 3.5, p.y + 2.0, p.z + 3.5));
      rowHullInst.setColorAt(i, cfg.color === 'yellow' ? cYel : cWood);
    }
    const rowSphere = rowBox.getBoundingSphere(new THREE.Sphere());
    rowHullInst.boundingSphere = rowSphere.clone();
    rowTrimInst.boundingSphere = rowSphere.clone();
    rowHullInst.frustumCulled = true; rowTrimInst.frustumCulled = true;
    if (rowHullInst.instanceColor) rowHullInst.instanceColor.needsUpdate = true;
    group.add(rowHullInst, rowTrimInst);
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
      mooredSailEntries.push({ x: p.x, z: p.z, baseZ: waterZ, yaw: cfg.yaw || 0, scale: sc, phase: i * 2.1 + 0.5, amp: 0.032 });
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
        const buoy = sampleHullBuoyancy(m.x, -m.z, m.yaw, time, {
          halfLength: 1.65, halfBeam: 0.58, calm: 0.56, rain, freeze, shoreDist: 6.0, windStrength: windStr,
        });
        _mDummy.position.set(m.x, m.baseZ + buoy.heave, m.z);
        _mDummy.rotation.set(withPitch ? buoy.pitch * 0.85 : 0, m.yaw, buoy.roll * 0.95);
        _mDummy.scale.setScalar(1);
        _mDummy.updateMatrix();
        rowHullInst.setMatrixAt(i, _mDummy.matrix);
        rowTrimInst.setMatrixAt(i, _mDummy.matrix);
      }
      rowHullInst.instanceMatrix.needsUpdate = true;
      rowTrimInst.instanceMatrix.needsUpdate = true;
    }
    if (sailHullInst && sailWoodInst && sailCanvasInst) {
      for (let i = 0; i < mooredSailEntries.length; i++) {
        const m = mooredSailEntries[i];
        const buoy = sampleHullBuoyancy(m.x, -m.z, m.yaw, time, {
          halfLength: 2.3 * m.scale, halfBeam: 0.78 * m.scale, calm: 0.52, rain, freeze, shoreDist: 10.0, windStrength: windStr,
        });
        _mDummy.position.set(m.x, m.baseZ + buoy.heave, m.z);
        _mDummy.rotation.set(withPitch ? buoy.pitch * 0.82 : 0, m.yaw, buoy.roll * 1.05);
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
  const heroRow = buildRowboatMesh('wood', true, rowShared);
  const heroRiva = buildRivaLaunchMesh(sharedUniforms);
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
    x: spec.boats.rowboatSpawn[0], y: spec.boats.rowboatSpawn[1], yaw: Math.PI, speed: 0, oarPhase: 0, roll: 0, pitch: 0,
  };
  const rivaState = {
    x: spec.boats.rivaSpawn[0], y: spec.boats.rivaSpawn[1], yaw: -Math.PI * 0.42, speed: 0, roll: 0, pitch: 0,
  };
  let craft = 'riva'; // 'riva' | 'rowboat'
  let _rippleTick = 0;

  const syncMesh = (mesh, st, time, roll = 0, pitch = 0, motionMul = 1.0, isRiva = true) => {
    const rain = sharedUniforms?.uRain?.value ?? 0;
    const windStr = sharedUniforms?.uWindStrength?.value ?? 1.0;
    const freeze = clamp(1.0 - motionMul, 0, 1);
    const shore = Math.max(0.5, -(sampler.lakeWaterSD?.(st.x, st.y) ?? -10));
    const buoy = sampleHullBuoyancy(st.x, st.y, st.yaw, time, {
      halfLength: isRiva ? 2.65 : 1.65,
      halfBeam: isRiva ? 0.92 : 0.58,
      calm: 0.52,
      rain,
      freeze,
      shoreDist: shore,
      windStrength: windStr,
    });
    mesh.position.copy(s2t(st.x, st.y, waterZ + buoy.heave));
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = st.yaw;
    mesh.rotation.x = pitch + buoy.pitch * 0.88;
    mesh.rotation.z = roll + buoy.roll * 0.92;
  };
  syncMesh(heroRow.group, rowState, 0, 0, 0, 1.0, false);
  syncMesh(heroRiva.group, rivaState, 0, 0, 0, 1.0, true);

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
    updateIdle(time, freeze = 0) {
      const motionMul = Math.max(0, 1 - freeze);
      updateMooredInstances(time, true, motionMul);
      syncMesh(heroRow.group, rowState, time, 0, 0, motionMul, false);
      syncMesh(heroRiva.group, rivaState, time, 0, 0, motionMul, true);
      wakeMat.opacity = damp(wakeMat.opacity, 0, 4, 0.016);
    },
    stepDrive(dt, input, time, freeze = 0, opts = null) {
      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      const motionMul = Math.max(0, 1 - freeze);
      updateMooredInstances(time, true, motionMul);
      const st = this.getActiveState();
      const isRiva = craft === 'riva';
      const maxSpd = isRiva ? (input.run ? 11.5 : 8.2) : (input.run ? 4.4 : 3.1);
      const fwdIn = clamp(input.forward || 0, -1, 1);

      // Hydrodynamic physics: engine/oar thrust + quadratic water drag (F_d = -cd * v * |v| - cl * v)!
      let thrust = 0;
      let oarNod = 0;
      if (isRiva) {
        thrust = fwdIn >= 0 ? fwdIn * (input.run ? 11.2 : 7.6) : fwdIn * 4.4;
      } else {
        // Rhythmic oar-stroke pull surges right when blades dip into water (cos(oarPhase) > 0)
        const strokeFreq = 1.6 + Math.abs(st.speed) * 1.35;
        rowState.oarPhase += safeDt * (Math.abs(fwdIn) > 0.05 ? strokeFreq * 1.55 : strokeFreq * 0.55);
        const pullPhase = Math.max(0, Math.cos(rowState.oarPhase));
        const surge = 0.52 + 0.88 * pullPhase;
        thrust = fwdIn >= 0 ? fwdIn * 3.9 * surge : fwdIn * 2.1 * surge;
        oarNod = Math.abs(fwdIn) > 0.05 ? (pullPhase - 0.35) * 0.028 * Math.sign(fwdIn) : 0;
      }
      const quadDrag = isRiva ? (0.068 * st.speed * Math.abs(st.speed) + 0.42 * st.speed) : (0.28 * st.speed * Math.abs(st.speed) + 0.65 * st.speed);
      st.speed = clamp(st.speed + (thrust - quadDrag) * safeDt, -maxSpd * 0.38, maxSpd);
      if (Math.abs(fwdIn) < 0.01 && Math.abs(st.speed) < 0.03) st.speed = 0;

      const steer = clamp((input.strafe || 0) - (input.turn || 0), -1, 1);
      const turnRate = (isRiva ? 1.15 : 1.45) * (0.45 + 0.55 * Math.min(1, Math.abs(st.speed) / 2.2));
      st.yaw -= steer * turnRate * safeDt;

      // Forward direction in FloorForge Z-up plan (Three local -Z maps to plan +Y when yaw=0!)
      const fx = -Math.sin(st.yaw), fy = Math.cos(st.yaw);
      const rx = Math.cos(st.yaw), ry = Math.sin(st.yaw);
      const nx = st.x + fx * st.speed * safeDt;
      const ny = st.y + fy * st.speed * safeDt;
      const clearance = isRiva ? -3.4 : -2.2;
      const waterSD = sampler.navigableWaterSD || sampler.lakeWaterSD;
      if (waterSD(nx, ny) < clearance) {
        st.x = nx; st.y = ny;
      } else {
        // Gentle slide along shoreline / island / Raj Niwas palace plinth edge
        if (waterSD(nx, st.y) < clearance) st.x = nx;
        else if (waterSD(st.x, ny) < clearance) st.y = ny;
        st.speed *= 0.45;
      }
      // Animate twin rowing oars in rowboat mode & inject oar-dip shallow-water ripples!
      const onRipple = opts?.onRipple;
      if (!isRiva && heroRow.oarL && heroRow.oarR) {
        const sweep = Math.sin(rowState.oarPhase) * (0.1 + Math.min(0.42, Math.abs(st.speed) * 0.16));
        const dip = Math.cos(rowState.oarPhase) * (0.05 + Math.min(0.18, Math.abs(st.speed) * 0.08));
        heroRow.oarL.rotation.set(0, sweep, dip);
        heroRow.oarR.rotation.set(0, -sweep, -dip);
        if (onRipple && freeze < 0.25 && Math.cos(rowState.oarPhase) > 0.72 && Math.abs(st.speed) > 0.25) {
          for (const side of [-1, 1]) {
            onRipple(st.x + rx * side * 1.45, st.y + ry * side * 1.45, 0.78, 0.28);
          }
        }
      }
      // Inject live bow/stern hull ripples into GPU 2D Shallow-Water Wave simulator!
      _rippleTick++;
      if (onRipple && freeze < 0.25 && Math.abs(st.speed) > 0.35 && (_rippleTick % 2 === 0)) {
        const spdNorm = clamp(Math.abs(st.speed) / (isRiva ? 9.0 : 3.5), 0.12, 1.0);
        const bowOff = isRiva ? 2.4 : 1.3;
        const sternOff = isRiva ? -2.6 : -1.4;
        onRipple(st.x + fx * bowOff, st.y + fy * bowOff, isRiva ? 1.35 : 0.90, 0.44 * spdNorm);
        onRipple(st.x + fx * sternOff, st.y + fy * sternOff, isRiva ? 1.55 : 0.95, -0.34 * spdNorm);
      }

      // Smoothly damped hull carving bank + planing bow-rise pitch (Riva) or rowing stroke nod!
      const targetRoll = clamp(-steer * Math.min(1, Math.abs(st.speed) / 5.5) * (isRiva ? 0.125 : 0.055), -0.15, 0.15);
      const targetPitch = isRiva ? clamp(st.speed * 0.0115 + (fwdIn > 0 ? 0.018 * fwdIn : 0), -0.04, 0.105) : oarNod;
      st.roll = damp(st.roll || 0, targetRoll, 6.5, safeDt);
      st.pitch = damp(st.pitch || 0, targetPitch, 5.5, safeDt);
      syncMesh(heroRow.group, rowState, time, !isRiva ? rowState.roll : 0, !isRiva ? rowState.pitch : 0, motionMul, false);
      syncMesh(heroRiva.group, rivaState, time, isRiva ? rivaState.roll : 0, isRiva ? rivaState.pitch : 0, motionMul, true);

      // Subtle trailing white water wake behind active craft (fades cleanly if lake is frozen)
      const wScale = 0.8 + Math.abs(st.speed) * 0.28;
      wakeMesh.position.copy(s2t(st.x - fx * (isRiva ? 3.2 : 1.8), st.y - fy * (isRiva ? 3.2 : 1.8), waterZ + 0.03));
      wakeMesh.scale.set(wScale * 0.85, 1, wScale * 1.4);
      wakeMesh.rotation.y = st.yaw;
      const wakeFade = freeze > 0.35 ? 0 : Math.max(0, 1 - freeze / 0.35);
      wakeMat.opacity = clamp(Math.abs(st.speed) / 9.0, 0, 0.42) * wakeFade;
      return { speedKmh: Math.abs(st.speed) * 3.6, craft };
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
