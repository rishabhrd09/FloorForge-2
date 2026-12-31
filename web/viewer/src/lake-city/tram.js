// Outer-rim Ferrovia dei Ciliegi — Sakura Scenic Village Tramway & Halt Station
// Inspired directly by Video 1 (00:01–00:06 "Empty Japan village" blue-hour station):
//   - Single grassy/ballasted narrow-gauge rail curving along the far northern forest fringe
//     (zero roads, zero cars — central village stays 100% tranquil pedestrian!)
//   - Minimal cantilevered bronze & warm-teak slatted soffit Sakura Lakeside Halt Station
//     with glowing warm glass waiting shelter, yellow tactile edge & wooden platform bench
//   - Animated vintage mint-green & cream single-car electric local railcar with glowing
//     amber headlights, red tail lights, lit cabin windows & smooth 6 s dwell pause at station!
import * as THREE from 'three';
import {
  Frame2D, addBeam, addBox, addCyl, addPathRibbon, addRotBox, addSphere,
  buildBucketGeo, makeBucket, rgb, s2t, samplePolyline,
} from './geo.js';
import { getNeutralTex } from './pbr.js';

export function buildSakuraTram(viewer, spec, sampler) {
  const cfg = spec.districts.sakuraTram;
  const group = new THREE.Group();
  group.name = 'lake-city-sakura-tram';
  const geometries = [];
  const materials = [];
  if (!cfg?.enabled) {
    return { group, walkGeometry: null, tramSeats: [], update() {}, updateLighting() {}, getPassengerCamera() { return null; }, dispose() {} };
  }

  const pts = cfg.trackPoints;
  const zTrack = (x, y) => Math.max(sampler.landHeight(x, y), cfg.stationZ);

  // ---- 1. Single Mossy Narrow-Gauge Rail Bed, Timber Sleepers & Twin Steel Rails ----
  const ballastB = makeBucket(), tieB = makeBucket(), railB = makeBucket();
  addPathRibbon(ballastB, pts, 2.35, zTrack, { zOffset: 0.05, skirt: 0.25, col: rgb('#8f8b82'), tileU: 1.4, tileV: 1.4 });
  const smps = samplePolyline(pts, 0.78);
  const cTie = rgb('#5b4634'), cSteel = rgb('#9ea6ae');
  const gauge = 0.62; // half-gauge (~1.24 m scenic rail)
  for (let i = 0; i < smps.length; i++) {
    const s = smps[i];
    const z = zTrack(s.x, s.y) + 0.07;
    const yaw = Math.atan2(s.ty, s.tx);
    addRotBox(tieB, s.x, s.y, z, 0.20, 1.88, 0.09, yaw, cTie, 1.0);
    if (i < smps.length - 1) {
      const n = smps[i + 1];
      const zn = zTrack(n.x, n.y) + 0.14;
      for (const side of [-1, 1]) {
        addBeam(railB,
          [s.x + s.nx * side * gauge, s.y + s.ny * side * gauge, z + 0.07],
          [n.x + n.nx * side * gauge, n.y + n.ny * side * gauge, zn],
          0.036, cSteel, 5);
      }
    }
  }

  // ---- 2. Minimal Cantilevered Teak-Soffit Sakura Lakeside Halt Station ----
  const [sx, sy] = cfg.stationPos;
  const sz = cfg.stationZ;
  const stConcB = makeBucket(), stTeakB = makeBucket(), stDarkB = makeBucket();
  const stYellowB = makeBucket(), stGlassB = makeBucket(), stGlowB = makeBucket();
  const walkB = makeBucket();
  const f = new Frame2D(sx, sy, sz, 0.0);

  // Elevated concrete station platform alongside south edge of track (y = sy-2.4 .. sy+1.9)
  f.box(stConcB, -9.5, -2.6, -0.5, 9.5, 1.85, 0.56, rgb('#c9c5bc'), 2.0, 0.85);
  f.box(walkB, -9.5, -2.6, 0.44, 9.5, 1.85, 0.56);
  // Crisp yellow Japanese tactile platform safety line!
  f.box(stYellowB, -9.2, 1.24, 0.55, 9.2, 1.56, 0.585, rgb('#e6c242'), 1.2);
  // Wide entry ramp descending gently on the south side toward forest loop trail
  for (let s = 0; s < 4; s++) {
    f.box(stConcB, -3.2, -3.95 + s * 0.34, -0.5, 3.2, -2.6, 0.14 * (s + 1), rgb('#d4cfc4'));
    f.box(walkB, -3.2, -3.95 + s * 0.34, 0.14 * (s + 1) - 0.1, 3.2, -2.6, 0.14 * (s + 1));
  }
  // Dramatic sloped cantilevered bronze roof with warm slatted-teak wood soffit (Video 1 00:01!)
  for (const cu of [-6.0, -1.8, 1.8, 6.0]) {
    f.box(stDarkB, cu - 0.12, -1.65, 0.56, cu + 0.12, -1.41, 3.65, rgb('#2c2d30'));
  }
  f.box(stDarkB, -7.8, -2.55, 3.62, 7.8, 1.65, 3.88, rgb('#2c2d30'));
  // Warm teak slats under cantilevered roof!
  for (let v = -2.35; v <= 1.45; v += 0.24) {
    f.box(stTeakB, -7.55, v - 0.07, 3.54, 7.55, v + 0.07, 3.62, rgb('#9f6d42'), 1.2);
  }
  // Glowing glass waiting shelter booth at right half of platform
  f.box(stDarkB, 1.4, -2.15, 0.56, 5.8, 0.15, 3.54, rgb('#36383b'));
  f.box(stGlassB, 1.62, -2.20, 0.72, 5.58, 0.20, 3.35, rgb('#ffe6ba'));
  // Sculpted warm-teak & dark-iron waiting bench on platform (facing North +V toward Sakura Tram!)
  const tramSeats = [];
  for (const bu of [-2.4]) {
    for (const lu of [bu - 0.72, bu + 0.72]) {
      f.box(stDarkB, lu - 0.05, -1.28, 0.56, lu + 0.05, -0.78, 1.00, rgb('#2c2d30'));
      f.box(stDarkB, lu - 0.04, -1.30, 1.00, lu + 0.04, -1.22, 1.42, rgb('#2c2d30'));
    }
    for (const bv of [-1.16, -1.00, -0.84]) {
      f.box(stTeakB, bu - 0.88, bv - 0.055, 0.98, bu + 0.88, bv + 0.055, 1.03, rgb('#9f6d42'), 1.2);
    }
    for (const bh of [1.16, 1.32]) {
      f.box(stTeakB, bu - 0.88, -1.26, bh - 0.055, bu + 0.88, -1.20, bh + 0.055, rgb('#9f6d42'), 1.2);
    }
    const p = s2t(...f.pt(bu, -0.96, 0.56));
    const stand = s2t(...f.pt(bu, -0.15, 0.56));
    tramSeats.push({
      id: 'seat-sakura-platform-bench',
      label: 'Sakura Halt Platform Bench',
      position: p,
      pos: p,
      standPos: stand,
      floor: 0,
      seatH: 0.47,
      seatTop: 0.47,
      yaw: 0,
      style: 'chair',
      roomId: 'outdoors',
      outdoor: true,
    });
  }
  // Glowing warm recessed soffit downlights along the cantilevered station ceiling!
  for (const lu of [-5.2, -2.6, 0.0, 2.8, 5.2]) {
    f.cyl(stGlowB, lu, 0.45, 3.49, 3.54, 0.14, 0.14, 8, rgb('#ffe3a6'));
  }
  // Classic countryside backlit wooden station nameboard with crisp printed canvas typography
  f.box(stDarkB, -7.8, 0.85, 0.56, -7.68, 0.97, 2.35, rgb('#2c2d30'));
  f.box(stDarkB, -6.2, 0.85, 0.56, -6.08, 0.97, 2.35, rgb('#2c2d30'));
  f.box(stDarkB, -7.88, 0.84, 1.70, -6.00, 0.98, 2.30, rgb('#252a2e'));
  if (typeof document !== 'undefined') {
    const sc = document.createElement('canvas');
    sc.width = 512; sc.height = 160;
    const sctx = sc.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#f6f1e4';
      sctx.fillRect(0, 0, 512, 160);
      sctx.fillStyle = '#3b8c6b';
      sctx.fillRect(0, 118, 512, 16);
      sctx.fillStyle = '#1e2724';
      sctx.font = 'bold 42px system-ui, sans-serif';
      sctx.textAlign = 'center';
      sctx.fillText('SAKURA HALT', 256, 68);
      sctx.font = '600 22px system-ui, sans-serif';
      sctx.fillStyle = '#4a5a54';
      sctx.fillText('VILLA LAGO · FERROVIA DEI CILIEGI', 256, 104);
      const signTex = new THREE.CanvasTexture(sc);
      signTex.colorSpace = THREE.SRGBColorSpace;
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex, color: '#ffffff', emissive: new THREE.Color('#fff2d2'),
        emissiveMap: signTex, emissiveIntensity: 0.72, roughness: 0.35,
      });
      materials.push(signMat, signTex);
      const sg = new THREE.PlaneGeometry(1.78, 0.52);
      geometries.push(sg);
      const sp = f.pt(-6.94, 0.82, 2.00);
      const sm = new THREE.Mesh(sg, signMat);
      sm.position.copy(s2t(sp[0], sp[1], sp[2]));
      sm.rotation.y = f.yaw;
      group.add(sm);
      const sp2 = f.pt(-6.94, 1.00, 2.00);
      const sm2 = new THREE.Mesh(sg, signMat);
      sm2.position.copy(s2t(sp2[0], sp2[1], sp2[2]));
      sm2.rotation.y = f.yaw + Math.PI;
      group.add(sm2);
    }
  }

  const gravTex = getNeutralTex(viewer, 'gravel');
  const concTex = getNeutralTex(viewer, 'concrete');
  const woodTex = getNeutralTex(viewer, 'wood');
  const stGlowMat = new THREE.MeshStandardMaterial({ color: '#fff6de', emissive: new THREE.Color('#ffd07d'), emissiveIntensity: 0.7, roughness: 0.22 });
  const stGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#ffe8bf', emissive: new THREE.Color('#ffc466'), emissiveIntensity: 0.3,
    roughness: 0.08, transparent: true, opacity: 0.62, side: THREE.DoubleSide,
  });
  const addStatic = (bk, mat, cast = true) => {
    if (!bk.pos.length) return;
    const g = buildBucketGeo(bk);
    geometries.push(g);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = cast; m.receiveShadow = true;
    group.add(m);
  };
  const mBal = new THREE.MeshStandardMaterial({ vertexColors: true, map: gravTex?.map || null, roughness: 0.95 });
  const mTie = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const mRail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30, metalness: 0.85 });
  const mConc = new THREE.MeshStandardMaterial({ vertexColors: true, map: concTex?.map || null, roughness: 0.82 });
  const mTeak = new THREE.MeshStandardMaterial({ vertexColors: true, map: woodTex?.map || null, roughness: 0.54 });
  const mDark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.52 });
  const mYel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  materials.push(mBal, mTie, mRail, mConc, mTeak, mDark, mYel, stGlowMat, stGlassMat);

  addStatic(ballastB, mBal, false);
  addStatic(tieB, mTie, false);
  addStatic(railB, mRail, false);
  addStatic(stConcB, mConc, true);
  addStatic(stTeakB, mTeak, true);
  addStatic(stDarkB, mDark, true);
  addStatic(stYellowB, mYel, false);
  addStatic(stGlassB, stGlassMat, false);
  addStatic(stGlowB, stGlowMat, false);

  // ---- 3. Vintage Mint-Green & Cream Single-Car Electric Local Railcar! ----
  // Local frame: +X length (12.2 m), +Y width (2.6 m), +Z height (0 = rail top)
  const carGroup = new THREE.Group();
  carGroup.name = 'vlc-sakura-railcar';
  const mintB = makeBucket(), creamB = makeBucket(), roofB = makeBucket();
  const darkB = makeBucket(), winB = makeBucket(), headB = makeBucket(), tailB = makeBucket();
  const cMint = rgb('#42a87a'), cMintAccent = rgb('#6bc484'), cCream = rgb('#f4f0e4');
  const cRoof = rgb('#d4d2cc'), cChassis = rgb('#2b2f33');

  // Undercarriage chassis + twin bogies + 4 wheelsets
  addBox(darkB, -5.6, -1.08, 0.28, 5.6, 1.08, 0.86, cChassis);
  for (const bx of [-3.6, 3.6]) {
    addBox(darkB, bx - 1.15, -0.95, 0.22, bx + 1.15, 0.95, 0.65, cChassis);
    for (const wx of [bx - 0.72, bx + 0.72]) {
      for (const wy of [-0.64, 0.64]) {
        addBox(darkB, wx - 0.28, wy - 0.08, 0.0, wx + 0.28, wy + 0.08, 0.56, rgb('#444a50'));
      }
    }
  }
  // Iconic Japanese countryside mint-green & warm-cream livery (Video 1 00:04!)
  addBox(mintB, -6.05, -1.28, 0.86, 6.05, 1.28, 1.78, cMint);
  addBox(creamB, -6.05, -1.28, 1.78, 6.05, 1.28, 2.02, cCream);
  addBox(mintB, -6.05, -1.28, 2.02, 6.05, 1.28, 3.12, cMintAccent);
  addBox(roofB, -5.92, -1.18, 3.12, 5.92, 1.18, 3.38, cRoof);
  // Roof AC pods & slim folded electric pantograph
  addBox(roofB, -2.6, -0.78, 3.38, 2.6, 0.78, 3.66, rgb('#c4c2bc'));
  addBox(darkB, 3.5, -0.65, 3.38, 4.4, 0.65, 3.60, cChassis);

  // Warm illuminated passenger side windows & twin front/rear cab windshields!
  for (let wx = -4.8; wx <= 4.8; wx += 1.6) {
    addBox(winB, wx - 0.58, -1.31, 1.98, wx + 0.58, -1.26, 2.84, rgb('#ffe2a8'));
    addBox(winB, wx - 0.58, 1.26, 1.98, wx + 0.58, 1.31, 2.84, rgb('#ffe2a8'));
  }
  for (const endX of [-6.08, 6.08]) {
    const s = Math.sign(endX);
    addBox(winB, endX - 0.02, -0.96, 1.96, endX + 0.02, 0.96, 2.88, rgb('#ffe8be'));
    // Yellow round village head-mark crest on center nose
    addBox(stYellowB.pos ? creamB : creamB, endX + s * 0.01, -0.34, 1.18, endX + s * 0.04, 0.34, 1.72, rgb('#edd15a'));
    // Dual warm glowing amber headlights + subtle red tail markers!
    const lb = s > 0 ? headB : tailB;
    const lc = s > 0 ? rgb('#ffe49c') : rgb('#ff4d3c');
    for (const ly of [-0.78, 0.78]) {
      addSphere(lb, endX + s * 0.04, ly, 1.44, 0.10, 0.16, 0.16, 7, 5, lc);
    }
    // Lower cowcatcher bumper
    addBox(darkB, endX - 0.14, -1.16, 0.52, endX + 0.14, 1.16, 0.86, cChassis);
  }

  const mMint = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.55, envMapIntensity: 1.2 });
  const mCream = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.50 });
  const mWin = new THREE.MeshStandardMaterial({ color: '#8ba4b4', emissive: new THREE.Color('#ffcb74'), emissiveIntensity: 1.2, roughness: 0.12 });
  const mHead = new THREE.MeshStandardMaterial({ color: '#fff5d0', emissive: new THREE.Color('#ffd373'), emissiveIntensity: 5.5, roughness: 0.15 });
  const mTail = new THREE.MeshStandardMaterial({ color: '#ff6654', emissive: new THREE.Color('#ff3824'), emissiveIntensity: 3.0, roughness: 0.2 });
  materials.push(mMint, mCream, mWin, mHead, mTail);

  for (const [bk, mat] of [[mintB, mMint], [creamB, mCream], [roofB, mConc], [darkB, mDark], [winB, mWin], [headB, mHead], [tailB, mTail]]) {
    const g = buildBucketGeo(bk);
    geometries.push(g);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = mat !== mWin && mat !== mHead && mat !== mTail;
    carGroup.add(m);
  }
  group.add(carGroup);

  // Build cumulative arc-length table for smooth constant-speed spline motion & station dwell!
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const totalLen = cum[cum.length - 1] || 1;
  // Find arc-length parameter closest to Sakura Lakeside Halt station (-18, 121.5)
  let stationS = totalLen * 0.45, bestD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - sx, pts[i][1] - (sy + 3.0));
    if (d < bestD) { bestD = d; stationS = cum[i]; }
  }

  const sampleAt = (sDist) => {
    const d = Math.max(8, Math.min(totalLen - 8, sDist));
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] < d) i++;
    const seg = Math.max(1e-4, cum[i + 1] - cum[i]);
    const f0 = (d - cum[i]) / seg;
    const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f0;
    const y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f0;
    const tx = (pts[i + 1][0] - pts[i][0]) / seg;
    const ty = (pts[i + 1][1] - pts[i][1]) / seg;
    return { x, y, z: zTrack(x, y) + 0.14, tx, ty };
  };

  // Start tram parked serenely RIGHT beside the Sakura Lakeside Halt station at t=0 for postcard renders!
  let curPos = sampleAt(stationS - 3.5);
  const placeTram = (sp) => {
    curPos = sp;
    carGroup.position.copy(s2t(sp.x, sp.y, sp.z));
    // Local +X -> Three +X, plan tangent (tx, ty) -> Three (tx, 0, -ty)
    carGroup.rotation.y = Math.atan2(sp.ty, sp.tx);
  };
  placeTram(curPos);

  const cycleDur = 68.0; // seconds per gentle scenic round-trip + dwell pause at Sakura Halt!
  function update(time) {
    const phase = (time % cycleDur) / cycleDur;
    let sDist;
    if (phase < 0.14) {
      // Calm dwell right beside Sakura Lakeside Halt platform!
      sDist = stationS - 3.5;
    } else if (phase < 0.48) {
      // Smooth ease-in-out depart east under cherry blossoms
      const u = (phase - 0.14) / 0.34;
      const e = u * u * (3 - 2 * u);
      sDist = (stationS - 3.5) + e * (totalLen - 18 - (stationS - 3.5));
    } else if (phase < 0.82) {
      // Glide smoothly all the way west past the station & flower hills
      const u = (phase - 0.48) / 0.34;
      const e = u * u * (3 - 2 * u);
      sDist = (totalLen - 18) - e * (totalLen - 36);
    } else {
      // Approach smoothly east back into Sakura Lakeside Halt!
      const u = (phase - 0.82) / 0.18;
      const e = u * u * (3 - 2 * u);
      sDist = 18 + e * ((stationS - 3.5) - 18);
    }
    placeTram(sampleAt(sDist));
  }

  function updateLighting(gradeName, rain = 0) {
    const dark = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora';
    stGlowMat.emissiveIntensity = gradeName === 'night' ? 6.2 : dark ? 5.2 : gradeName === 'golden' ? 2.4 : 0.7 + rain * 1.4;
    stGlassMat.emissiveIntensity = dark ? 2.1 : gradeName === 'golden' ? 0.9 : 0.15 + rain * 0.4;
    mWin.emissiveIntensity = dark ? 3.2 : gradeName === 'golden' ? 1.4 : 0.35 + rain * 0.6;
    mHead.emissiveIntensity = dark ? 7.5 : 3.2;
  }

  function getPassengerCamera() {
    // Serene front-side panoramic window view glancing slightly forward & south across the valley!
    const eye = s2t(curPos.x + curPos.tx * 2.5 - curPos.ty * 1.9, curPos.y + curPos.ty * 2.5 + curPos.tx * 1.9, curPos.z + 2.35);
    const tgt = s2t(curPos.x + curPos.tx * 22.0 + curPos.ty * 10.0, curPos.y + curPos.ty * 22.0 - curPos.tx * 10.0, curPos.z + 1.2);
    return { eye, target: tgt, fov: 56 };
  }

  const walkGeo = buildBucketGeo(walkB, { withColor: false });
  geometries.push(walkGeo);

  return {
    group,
    carGroup,
    farLamps: { soffit: stGlowMat, window: mWin, head: mHead, tail: mTail },   // for the far stand-in of Dream Lake City
    walkGeometry: walkGeo,
    tramSeats,
    update,
    updateLighting,
    getPassengerCamera,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
