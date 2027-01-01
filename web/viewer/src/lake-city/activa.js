// Realistic Drivable & Parkable Honda Activa-Inspired Scooter for Villa Lago (Bungalow Lake City).
// Authentic Activa 6G / 125 proportions (~1.83 m L x 0.70 m W x 1.16 m H, wheelbase 1.26 m, seat 0.76 m):
//   - Clearcoated sculpted body panels (4 live colors: Pearl Ivory, Matte Sage, Slate Blue, Burgundy)
//   - Stitched warm-tan leather dual saddle, chrome pillion grab rail & front fender garnish
//   - Matte-charcoal ribbed flat footboard, inner leg shield, side exhaust muffler w/ heat shield
//   - Articulated steering fork (25 deg rake) w/ 12" front & 10" rear spoked alloy wheels
//   - Backlit analog-digital canvas speedometer dash, twin chrome stalk mirrors & brake levers
//   - Warm LED headlamp + real dynamic dusk light projection, glowing tail lamp & brake light
//   - Animated retractable side stand tilting naturally (~9.5 deg) whenever parked!
//   - Realistic Avatar Rider IK: 2-bone Arm IK locked onto turning handlebar grips, feet flat on
//     footboard while riding, LEFT FOOT planting smoothly onto the ground to balance when stopped!
//   - 120 Hz fixed-timestep corner banking/lean physics + dual-raycast BVH bridge/slope pitch +
//     park-anywhere persistence + [C] first-person handlebar view + shoreline & steep-stair safety!
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp } from '../util.js';
import { raycastGroundBVH, springDamper } from '../bungalow-live/ik.js';
import { s2t } from './geo.js';

const WHEELBASE = 1.26;
const FRONT_R = 0.235;
const REAR_R = 0.205;
const RAKE = THREE.MathUtils.degToRad(23);
const STAND_LEAN = THREE.MathUtils.degToRad(9.5); // leans left (+Z roll when facing -Z)
const FIXED_DT = 1 / 120;

const PAINT_PALETTE = {
  ivory:    { label: 'Pearl Ivory', color: '#e6e1d6' },
  sage:     { label: 'Matte Sage',  color: '#95a594' },
  slate:    { label: 'Slate Blue',  color: '#6c8299' },
  burgundy: { label: 'Burgundy',    color: '#7a333d' },
};

function normalizeForMerge(rawGeo, matrix, color = null) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  g.applyMatrix4(matrix);
  const count = g.attributes.position.count;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  if (color) {
    const colArr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colArr[i * 3] = color.r;
      colArr[i * 3 + 1] = color.g;
      colArr[i * 3 + 2] = color.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && !(color && key === 'color')) g.deleteAttribute(key);
  }
  return g;
}

function mergeStaticChildren(container, geosList, { remapMat = null, absorbGroups = [] } = {}) {
  const buckets = new Map();
  const collect = (parent, parentMatrix) => {
    for (const ch of [...parent.children]) {
      if (!ch.isMesh || !ch.geometry || !ch.material || Array.isArray(ch.material)) continue;
      ch.updateMatrix();
      const mat4 = parentMatrix ? parentMatrix.clone().multiply(ch.matrix) : ch.matrix.clone();
      const mapped = remapMat?.get(ch.material) || null;
      const targetMat = mapped ? mapped.mat : ch.material;
      const key = targetMat.uuid;
      if (!buckets.has(key)) buckets.set(key, { mat: targetMat, vc: Boolean(mapped), entries: [] });
      buckets.get(key).entries.push({ mesh: ch, parent, mat4, color: mapped ? mapped.color : null });
    }
  };
  collect(container, null);
  for (const sub of absorbGroups) {
    if (!sub) continue;
    sub.updateMatrix();
    collect(sub, sub.matrix);
  }
  for (const { mat, vc, entries } of buckets.values()) {
    if (entries.length < 2 && !vc && entries[0].parent === container) continue;
    const parts = [];
    let cast = false;
    for (const e of entries) {
      if (e.mesh.castShadow) cast = true;
      parts.push(normalizeForMerge(e.mesh.geometry, e.mat4, vc ? e.color : null));
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (!merged) continue;
    for (const e of entries) e.parent.remove(e.mesh);
    merged.computeBoundingSphere();
    geosList.push(merged);
    const out = new THREE.Mesh(merged, mat);
    out.castShadow = cast;
    out.receiveShadow = true;
    container.add(out);
  }
}

function makeSpeedoTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#151c24';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#6ec8e8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 76, 52, Math.PI * 0.92, Math.PI * 2.08);
  ctx.stroke();
  ctx.fillStyle = '#eaf6ff';
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (0.95 + (i / 8) * 1.1);
    const x0 = 128 + Math.cos(a) * 42, y0 = 76 + Math.sin(a) * 42;
    const x1 = 128 + Math.cos(a) * 50, y1 = 76 + Math.sin(a) * 50;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  ctx.strokeStyle = '#ff6b42';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(128, 76); ctx.lineTo(100, 44); ctx.stroke();
  ctx.fillStyle = '#8ef0c4';
  ctx.font = 'bold 14px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('ACTIVA · VILLA LAGO', 128, 114);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makePlateTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 192; c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#f8f6ef';
  ctx.fillRect(0, 0, 192, 64);
  ctx.strokeStyle = '#202428';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 184, 56);
  ctx.fillStyle = '#1d2226';
  ctx.font = 'bold 28px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VL · 01', 96, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildSpokedWheel(radius, width, tireMat, alloyMat, hubMat, geos) {
  const wg = new THREE.Group();
  const tubeR = radius * 0.28;
  const torusR = radius - tubeR;
  const tireGeo = new THREE.TorusGeometry(torusR, tubeR, 12, 24);
  tireGeo.rotateY(Math.PI * 0.5);
  tireGeo.scale(width / (tubeR * 2), 1, 1);
  geos.push(tireGeo);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wg.add(tire);

  const rimGeo = new THREE.CylinderGeometry(torusR * 0.88, torusR * 0.88, width * 0.72, 18, 1, true);
  rimGeo.rotateZ(Math.PI * 0.5);
  const spGeo = new THREE.BoxGeometry(width * 0.34, torusR * 1.62, 0.024);
  const hubGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width * 0.84, 12);
  hubGeo.rotateZ(Math.PI * 0.5);
  const alloyCol = alloyMat.vertexColors ? new THREE.Color('#b4bcc4') : (alloyMat.color || new THREE.Color('#b4bcc4'));
  const hubCol = hubMat.color || new THREE.Color('#383c42');
  const alloyParts = [normalizeForMerge(rimGeo, new THREE.Matrix4(), alloyCol)];
  const mTmp = new THREE.Matrix4();
  for (let i = 0; i < 5; i++) {
    mTmp.makeRotationX((i / 5) * Math.PI);
    alloyParts.push(normalizeForMerge(spGeo, mTmp, alloyCol));
  }
  alloyParts.push(normalizeForMerge(hubGeo, new THREE.Matrix4(), hubCol));
  rimGeo.dispose(); spGeo.dispose(); hubGeo.dispose();
  const mergedAlloy = mergeGeometries(alloyParts, false);
  alloyParts.forEach((p) => p.dispose());
  if (mergedAlloy) {
    geos.push(mergedAlloy);
    wg.add(new THREE.Mesh(mergedAlloy, alloyMat));
  }
  return wg;
}

export class DrivableActiva {
  constructor(viewer, spec, sampler, colorKey = null) {
    this.viewer = viewer;
    this.spec = spec;
    this.sampler = sampler;
    this.cfg = spec.activa || {};
    this.geometries = [];
    this.materials = [];

    const start = this.cfg.spawn || [-3.30, -4.20, (spec.groundZ ?? -0.60) + 0.036];
    this.spawnPos = s2t(start[0], start[1], start[2]);
    this.spawnYaw = this.cfg.yaw ?? Math.PI;

    // Physics state (Three.js Y-up coords, facing local -Z when yaw = 0!)
    this.position = this.spawnPos.clone();
    this.yaw = this.spawnYaw;
    this.pitch = 0;
    this.speed = 0;       // m/s forward
    this.steer = 0;       // rad handlebar angle (+left / -right)
    this.roll = STAND_LEAN;
    this.rollVel = 0;
    this.suspBounce = 0;
    this.suspVel = 0;
    this.accelPitch = 0;     // dynamic longitudinal weight-transfer pitch (braking fork dive / accel squat!)
    this.accelPitchVel = 0;
    this._prevSpeed = 0;
    this._rideClock = 0;
    this.braking = false;
    this.headlightOn = true;
    this.riderActive = false;
    this.footDownBlend = 1.0; // 1 = left foot planted on ground, 0 = tucked on footboard
    this.standAngle = 1.0;    // 1 = deployed down, 0 = retracted
    this.accum = 0;
    this.rainLevel = 0;
    this.currentSurface = { id: 'hexpaver', label: 'Hex Paver', gripDry: 1.0, gripWet: 0.68, vibeAmp: 0.0022, vibeFreq: 18 };
    this._extraObstacles = [];
    this.hintMessage = '';
    this.colorKey = colorKey && PAINT_PALETTE[colorKey] ? colorKey : (this.cfg.defaultColor || 'ivory');

    // Collect obstacle discs / steep-stair exclusion zones for safe riding
    this._villaBoxes = (spec.villas || []).map((v) => ({
      cx: v.center[0], cy: v.center[1],
      hx: v.size[0] * 0.5 + 0.55, hy: v.size[1] * 0.5 + 0.55,
      c: Math.cos(-(v.yaw || 0)), s: Math.sin(-(v.yaw || 0)),
    }));
    // Solid lake/island/peninsula architectural obstacles (Raj Niwas floating palace plinth, conservatory, belvedere, campanile)
    this._lakeObstacles = [];
    this._rajNiwas = null;
    this._rajpathPts = [];
    const taj = spec.heritage?.tajLakePalace;
    if (taj?.center && taj?.size) {
      const yaw = taj.yaw || 0;
      const ty = -yaw;
      const cY = Math.cos(yaw), sY = Math.sin(yaw);
      const ib = Array.isArray(taj.islandBounds) && taj.islandBounds.length === 4
        ? taj.islandBounds
        : [-14.0, -8.75, 14.0, 8.75];
      this._rajNiwas = {
        cx: taj.center[0], cy: taj.center[1],
        hw: 14.0, hd: 8.75,
        c: Math.cos(ty), s: Math.sin(ty),
      };
      // On frozen ice level, exact asymmetric expanded island plinth OBB blocks Activa outside the Makrana marble walls;
      // at elevated deck level, Activa rides seamlessly along Rajpath Setu onto East Forecourt (u: +14.1..+17.45) and stops at inner Torana gate!
      const uMid = (ib[0] + ib[2]) * 0.5;
      const vMid = (ib[1] + ib[3]) * 0.5;
      this._lakeObstacles.push({
        kind: 'obb',
        cx: taj.center[0] + uMid * cY - vMid * sY,
        cy: taj.center[1] + uMid * sY + vMid * cY,
        hx: (ib[2] - ib[0]) * 0.5 + 0.90,
        hy: (ib[3] - ib[1]) * 0.5 + 0.90,
        c: Math.cos(ty), s: Math.sin(ty), label: 'raj-niwas', iceOnly: true,
      });
    }
    for (const lm of spec.landmarks || []) {
      if (!lm?.pos) continue;
      if (lm.kind === 'conservatory') {
        const ly = -(lm.yaw || 0);
        this._lakeObstacles.push({ kind: 'obb', cx: lm.pos[0], cy: lm.pos[1], hx: 9.0, hy: 11.4, c: Math.cos(ly), s: Math.sin(ly), label: lm.id });
      } else if (lm.kind === 'belvedere') {
        this._lakeObstacles.push({ kind: 'circle', cx: lm.pos[0], cy: lm.pos[1], r: 5.95, label: lm.id });
      } else if (lm.kind === 'campanile') {
        const ly = -(lm.yaw || 0);
        this._lakeObstacles.push({ kind: 'obb', cx: lm.pos[0], cy: lm.pos[1], hx: 3.1, hy: 3.1, c: Math.cos(ly), s: Math.sin(ly), label: lm.id });
      }
    }
    // Low-clearance wooden piers & Lugano Jetty pilings (z ~ -0.73..-0.82 m, only ~0.55 m above frozen lake ice!)
    // Active only when riding on ice level so Activa glides cleanly around piers instead of vaulting onto the deck.
    for (const pr of spec.piers || []) {
      if (!pr?.pos) continue;
      const yaw = pr.yaw || 0;
      const len = pr.length || 9.0;
      const hw = (pr.width || 3.0) * 0.5;
      const vMid = (-len + 0.2) * 0.5;
      const cx = pr.pos[0] - vMid * Math.sin(yaw);
      const cy = pr.pos[1] + vMid * Math.cos(yaw);
      this._lakeObstacles.push({
        kind: 'obb', cx, cy,
        hx: hw + 0.65, hy: (len + 0.2) * 0.5 + 0.65,
        c: Math.cos(-yaw), s: Math.sin(-yaw),
        label: pr.id || 'pier', iceOnly: true,
      });
    }
    const lugJetty = spec.heritage?.luganoPromenade?.jetty;
    if (lugJetty?.start && lugJetty?.end) {
      const [sx, sy] = lugJetty.start, [ex, ey] = lugJetty.end;
      const len = Math.hypot(ex - sx, ey - sy);
      const yaw = Math.atan2(ey - sy, ex - sx);
      const hw = (lugJetty.width || 3.2) * 0.5;
      const cyN = Math.cos(-yaw), syN = Math.sin(-yaw);
      this._lakeObstacles.push({
        kind: 'obb', cx: (sx + ex) * 0.5, cy: (sy + ey) * 0.5,
        hx: len * 0.5 + 0.65, hy: hw + 0.65,
        c: cyN, s: syN, label: 'lugano-jetty', iceOnly: true,
      });
      const tU = len - 1.1;
      this._lakeObstacles.push({
        kind: 'obb', cx: sx + tU * Math.cos(yaw), cy: sy + tU * Math.sin(yaw),
        hx: 1.5 + 0.65, hy: hw + 2.4 + 0.65,
        c: cyN, s: syN, label: 'lugano-jetty-head', iceOnly: true,
      });
    }
    this._heroHouse = spec.heroHouse || [0, 0, 19.812, 19.812];
    const sc = spec.districts?.scalinataAzzurra;
    const hk = spec.districts?.hokkaidoHill;
    this._stairZones = [
      // Steep pedestrian-only stairs (Activa gently pauses & invites player to park [E]!)
      sc ? { x0: sc.x - sc.width * 0.65, x1: sc.x + sc.width * 0.65, y0: sc.yBottom - 0.5, y1: sc.yTop + 0.5, name: 'Scalinata Azzurra stairs' } : null,
      hk ? { x0: hk.stairX - 2.6, x1: hk.stairX + 2.6, y0: hk.y0 + 1.0, y1: hk.y1 + 2.0, name: 'Hokkaido flower hill stairs' } : null,
      { x0: -21.2, x1: -14.8, y0: -13.5, y1: 34.5, name: 'Via del Tramonto narrow steps' },
    ].filter(Boolean);

    this.group = new THREE.Group();
    this.group.name = 'vlc-drivable-activa';
    this._buildMesh();
    this._syncTransform();
  }

  _track(geo, mat, parent, cast = true) {
    this.geometries.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  _buildMesh() {
    const paintHex = (PAINT_PALETTE[this.colorKey] || PAINT_PALETTE.ivory).color;
    this.paintMat = new THREE.MeshPhysicalMaterial({
      color: paintHex, roughness: 0.19, metalness: 0.08,
      clearcoat: 0.92, clearcoatRoughness: 0.08, envMapIntensity: 1.55,
    });
    // Calibrated dielectric dark plastic/rubber (linear luminance Y >= 0.032)
    const darkPlastic = new THREE.MeshStandardMaterial({ color: '#383c42', roughness: 0.68, metalness: 0.04 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#33363b', roughness: 0.88, metalness: 0.0 });
    const seatLeather = new THREE.MeshStandardMaterial({ color: '#8f5a38', roughness: 0.58 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#e6eaef', roughness: 0.14, metalness: 0.94, envMapIntensity: 1.8 });
    const alloyMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.28, metalness: 0.82 });
    const bodyTrimMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.68, metalness: 0.04 });
    const metalTrimMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.22, metalness: 0.86, envMapIntensity: 1.6 });
    const mufflerMat = new THREE.MeshStandardMaterial({ color: '#2b2e32', roughness: 0.48, metalness: 0.72 });
    const visorMat = new THREE.MeshPhysicalMaterial({ color: '#1b242c', roughness: 0.08, transparent: true, opacity: 0.78 });
    this.headlampMat = new THREE.MeshStandardMaterial({
      color: '#fff9e6', emissive: new THREE.Color('#ffe2a4'), emissiveIntensity: 0.9, roughness: 0.12,
    });
    this.taillampMat = new THREE.MeshStandardMaterial({
      color: '#b81d22', emissive: new THREE.Color('#ff2920'), emissiveIntensity: 0.4, roughness: 0.2,
    });
    const blinkMat = new THREE.MeshStandardMaterial({
      color: '#e69b28', emissive: new THREE.Color('#ff9d1c'), emissiveIntensity: 0.18, roughness: 0.22,
    });
    const speedoTex = makeSpeedoTexture();
    const plateTex = makePlateTexture();
    const speedoMat = new THREE.MeshStandardMaterial({
      map: speedoTex, color: '#ffffff', emissive: new THREE.Color('#5ec8e8'), emissiveIntensity: 0.65, roughness: 0.2,
    });
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, color: '#ffffff', roughness: 0.45 });
    this.materials.push(
      this.paintMat, darkPlastic, rubberMat, seatLeather, chromeMat, alloyMat, bodyTrimMat, metalTrimMat,
      mufflerMat, visorMat, this.headlampMat, this.taillampMat, blinkMat, speedoMat, plateMat,
    );
    if (speedoTex) this.materials.push(speedoTex);
    if (plateTex) this.materials.push(plateTex);

    // Hierarchy: group -> leanGroup -> bodyGroup + forkGroup + sideStand
    this.leanGroup = new THREE.Group();
    this.group.add(this.leanGroup);
    this.bodyGroup = new THREE.Group();
    this.leanGroup.add(this.bodyGroup);

    // Rear wheel at z = +0.58 m (rear of origin), y = REAR_R
    this.rearWheel = buildSpokedWheel(REAR_R, 0.098, rubberMat, alloyMat, darkPlastic, this.geometries);
    this.rearWheel.position.set(0, REAR_R, 0.56);
    this.bodyGroup.add(this.rearWheel);

    // Lower chassis underbelly + flat matte-charcoal ribbed footboard (z: -0.34 .. +0.26, y = 0.24)
    const floor = this._track(new THREE.BoxGeometry(0.42, 0.09, 0.64), darkPlastic, this.bodyGroup);
    floor.position.set(0, 0.215, -0.06);
    for (let rx = -0.15; rx <= 0.151; rx += 0.06) {
      const rib = this._track(new THREE.BoxGeometry(0.018, 0.012, 0.50), rubberMat, this.bodyGroup, false);
      rib.position.set(rx, 0.264, -0.05);
    }
    // Clearcoated lower side skirt rails hugging the footboard
    for (const s of [-1, 1]) {
      const sk = this._track(new THREE.BoxGeometry(0.055, 0.13, 0.62), this.paintMat, this.bodyGroup);
      sk.position.set(s * 0.225, 0.21, -0.04);
    }

    // Sculpted front Activa leg-shield apron (smooth curved clearcoated metal shell, zero boxy slabs!)
    const apronShape = new THREE.Shape();
    apronShape.moveTo(-0.21, -0.28);
    apronShape.quadraticCurveTo(-0.23, 0.04, -0.18, 0.31);
    apronShape.quadraticCurveTo(0, 0.35, 0.18, 0.31);
    apronShape.quadraticCurveTo(0.23, 0.04, 0.21, -0.28);
    apronShape.quadraticCurveTo(0, -0.31, -0.21, -0.28);
    const apronGeo = new THREE.ExtrudeGeometry(apronShape, {
      depth: 0.09, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.032, bevelSegments: 4,
    });
    apronGeo.center();
    const apron = this._track(apronGeo, this.paintMat, this.bodyGroup);
    apron.position.set(0, 0.56, -0.45);
    apron.rotation.x = 0.31;
    const nose = this._track(new THREE.SphereGeometry(0.21, 20, 14), this.paintMat, this.bodyGroup);
    nose.scale.set(0.96, 1.38, 0.48);
    nose.position.set(0, 0.56, -0.48);
    // Iconic Activa swept chrome V-shaped front apron crest & flush amber turn indicators!
    for (const s of [-1, 1]) {
      const vBar = this._track(new THREE.BoxGeometry(0.145, 0.028, 0.025), chromeMat, this.bodyGroup, false);
      vBar.position.set(s * 0.068, 0.61, -0.572);
      vBar.rotation.z = s * 0.24;
      vBar.rotation.y = -s * 0.18;
      const ind = this._track(new THREE.SphereGeometry(0.048, 12, 8), blinkMat, this.bodyGroup, false);
      ind.scale.set(1.25, 0.72, 0.45);
      ind.position.set(s * 0.155, 0.65, -0.545);
      ind.rotation.y = -s * 0.42;
      ind.rotation.z = s * 0.18;
    }
    const fenderTrim = this._track(new THREE.BoxGeometry(0.10, 0.022, 0.04), chromeMat, this.bodyGroup, false);
    fenderTrim.position.set(0, 0.41, -0.555);
    // Inner dark-charcoal leg shield facing rider's knees + small bag hook
    const inner = this._track(new THREE.BoxGeometry(0.38, 0.54, 0.045), darkPlastic, this.bodyGroup);
    inner.position.set(0, 0.55, -0.37);
    inner.rotation.x = 0.30;
    const hook = this._track(new THREE.TorusGeometry(0.024, 0.007, 6, 12), chromeMat, this.bodyGroup, false);
    hook.position.set(0, 0.67, -0.33);

    // Classic sleek Honda Activa rear metal body shell (integrated smooth tapered side cowls!)
    const rearCore = this._track(new THREE.BoxGeometry(0.35, 0.34, 0.70), this.paintMat, this.bodyGroup);
    rearCore.position.set(0, 0.50, 0.44);
    for (const s of [-1, 1]) {
      const cowl = this._track(new THREE.SphereGeometry(0.24, 20, 14), this.paintMat, this.bodyGroup);
      cowl.scale.set(0.36, 0.80, 1.78);
      cowl.position.set(s * 0.165, 0.505, 0.46);
      // Sleek chrome "Activa" side spear strip hugging panel contour
      const spear = this._track(new THREE.BoxGeometry(0.012, 0.020, 0.48), chromeMat, this.bodyGroup, false);
      spear.position.set(s * 0.252, 0.545, 0.45);
    }
    // Front under-seat step panel
    const underSeat = this._track(new THREE.BoxGeometry(0.38, 0.42, 0.12), darkPlastic, this.bodyGroup);
    underSeat.position.set(0, 0.46, 0.14);
    underSeat.rotation.x = -0.18;

    // Plush contoured warm-tan stitched dual leather saddle (seat top y ~ 0.76 m!)
    const seatMain = this._track(new THREE.BoxGeometry(0.34, 0.11, 0.68), seatLeather, this.bodyGroup);
    seatMain.position.set(0, 0.72, 0.42);
    const seatRound = this._track(new THREE.SphereGeometry(0.20, 12, 8), seatLeather, this.bodyGroup);
    seatRound.scale.set(0.88, 0.34, 1.92);
    seatRound.position.set(0, 0.755, 0.42);

    // Sculpted chrome pillion grab rail curving neatly around the tail!
    for (const s of [-1, 1]) {
      const arm = this._track(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), chromeMat, this.bodyGroup);
      arm.rotation.x = Math.PI * 0.5 - 0.14;
      arm.position.set(s * 0.16, 0.77, 0.74);
    }
    const barRear = this._track(new THREE.TorusGeometry(0.16, 0.017, 8, 14, Math.PI), chromeMat, this.bodyGroup);
    barRear.rotation.x = Math.PI * 0.5;
    barRear.position.set(0, 0.795, 0.88);

    // Glowing tail-lamp cluster, amber rear blinkers, mudguard & "VL · 01" plaque
    const tail = this._track(new THREE.BoxGeometry(0.20, 0.10, 0.06), this.taillampMat, this.bodyGroup, false);
    tail.position.set(0, 0.60, 0.86);
    for (const s of [-1, 1]) {
      const rb = this._track(new THREE.BoxGeometry(0.055, 0.075, 0.05), blinkMat, this.bodyGroup, false);
      rb.position.set(s * 0.13, 0.60, 0.84);
    }
    const rFend = this._track(new THREE.BoxGeometry(0.18, 0.26, 0.04), darkPlastic, this.bodyGroup);
    rFend.position.set(0, 0.38, 0.83);
    rFend.rotation.x = -0.28;
    const rPlate = this._track(new THREE.BoxGeometry(0.17, 0.065, 0.012), plateMat, this.bodyGroup, false);
    rPlate.position.set(0, 0.42, 0.865);
    rPlate.rotation.x = -0.28;

    // Right-side compact exhaust muffler + brushed chrome heat shield + left rear spring shock
    const muff = this._track(new THREE.CylinderGeometry(0.052, 0.062, 0.46, 10), mufflerMat, this.bodyGroup);
    muff.rotation.x = Math.PI * 0.5 + 0.14;
    muff.position.set(0.20, 0.25, 0.52);
    const shield = this._track(new THREE.BoxGeometry(0.018, 0.068, 0.32), chromeMat, this.bodyGroup, false);
    shield.position.set(0.258, 0.26, 0.52);
    shield.rotation.x = 0.14;
    const shock = this._track(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 8), alloyMat, this.bodyGroup);
    shock.position.set(-0.14, 0.36, 0.56);

    // ---- Articulated Front Steering Fork, Headlight Cowl, Handlebar, Mirrors & Speedo ----
    this.forkPivot = new THREE.Group();
    this.forkPivot.position.set(0, 0.86, -0.46);
    this.forkPivot.rotation.x = RAKE;
    this.bodyGroup.add(this.forkPivot);

    this.forkSteer = new THREE.Group();
    this.forkPivot.add(this.forkSteer);

    // Counter-rotate stem bottom so wheel offsets cleanly below steering column
    const stem = this._track(new THREE.CylinderGeometry(0.028, 0.032, 0.62, 8), chromeMat, this.forkSteer);
    stem.position.set(0, -0.24, 0);
    for (const s of [-1, 1]) {
      const leg = this._track(new THREE.CylinderGeometry(0.020, 0.022, 0.44, 8), alloyMat, this.forkSteer);
      leg.position.set(s * 0.095, -0.45, -0.02);
    }
    // Curved clearcoated front metal mudguard fender + front wheel planted at exact 0.4 mm ground contact!
    // (0.86 - 0.687*cos(23°) + 0.02*sin(23°) = 0.2354 m vs FRONT_R = 0.235 m)
    const fFend = this._track(new THREE.CylinderGeometry(FRONT_R + 0.055, FRONT_R + 0.055, 0.15, 14, 1, true, -0.9, 1.85), this.paintMat, this.forkSteer);
    fFend.rotation.z = Math.PI * 0.5;
    fFend.rotation.x = -RAKE;
    fFend.position.set(0, -0.687, -0.02);

    this.frontWheel = buildSpokedWheel(FRONT_R, 0.092, rubberMat, alloyMat, darkPlastic, this.geometries);
    this.frontWheel.position.set(0, -0.687, -0.02);
    this.forkSteer.add(this.frontWheel);

    // Sculpted Activa handlebar headlamp cowl (level with horizon by undoing RAKE!)
    const headUnit = new THREE.Group();
    headUnit.position.set(0, 0.11, 0.0);
    headUnit.rotation.x = -RAKE;
    this.forkSteer.add(headUnit);

    // Sleek beveled trapezoidal Activa headlamp cowl (rounded contours!)
    const cowlShape = new THREE.Shape();
    cowlShape.moveTo(-0.185, -0.075);
    cowlShape.quadraticCurveTo(-0.195, 0.04, -0.135, 0.085);
    cowlShape.quadraticCurveTo(0, 0.105, 0.135, 0.085);
    cowlShape.quadraticCurveTo(0.195, 0.04, 0.185, -0.075);
    cowlShape.quadraticCurveTo(0, -0.095, -0.185, -0.075);
    const cowlGeo = new THREE.ExtrudeGeometry(cowlShape, {
      depth: 0.15, bevelEnabled: true, bevelThickness: 0.036, bevelSize: 0.024, bevelSegments: 4,
    });
    cowlGeo.center();
    const cowlMain = this._track(cowlGeo, this.paintMat, headUnit);
    cowlMain.position.set(0, 0.02, 0.0);
    const visor = this._track(new THREE.SphereGeometry(0.135, 16, 10), visorMat, headUnit, false);
    visor.scale.set(1.12, 0.55, 0.24);
    visor.position.set(0, 0.125, -0.052);
    visor.rotation.x = 0.48;
    // Bright signature curved Activa LED headlamp with slim chrome bezel!
    const bezel = this._track(new THREE.SphereGeometry(0.108, 16, 10), chromeMat, headUnit, false);
    bezel.scale.set(1.18, 0.56, 0.26);
    bezel.position.set(0, 0.018, -0.092);
    const lamp = this._track(new THREE.SphereGeometry(0.098, 16, 10), this.headlampMat, headUnit, false);
    lamp.scale.set(1.16, 0.52, 0.24);
    lamp.position.set(0, 0.018, -0.100);
    // Dynamic warm LED projection beam (driven via Lake City's central PointLight pool!)
    this.headLightAnchor = new THREE.Object3D();
    this.headLightAnchor.position.set(0, -0.08, -1.65);
    headUnit.add(this.headLightAnchor);
    this.headLight = {
      pos: new THREE.Vector3(),
      color: 0xffe5a8,
      distance: 14,
      decay: 1.8,
      intensity: 0,
      priority: 4.0,
    };

    // Backlit analog-digital speedometer facing the rider (+Z)
    const speedo = this._track(new THREE.PlaneGeometry(0.22, 0.11), speedoMat, headUnit, false);
    speedo.position.set(0, 0.105, 0.08);
    speedo.rotation.x = -0.82;

    // Handlebar grips (exact IK anchors for Nathan's left & right hands!) + brake levers + twin mirrors!
    this.gripL = new THREE.Object3D();
    this.gripR = new THREE.Object3D();
    for (const s of [-1, 1]) {
      const bar = this._track(new THREE.CylinderGeometry(0.014, 0.014, 0.20, 8), chromeMat, headUnit);
      bar.rotation.z = Math.PI * 0.5;
      bar.position.set(s * 0.24, 0.015, 0.04);
      const grip = this._track(new THREE.CylinderGeometry(0.019, 0.019, 0.125, 10), rubberMat, headUnit);
      grip.rotation.z = Math.PI * 0.5;
      grip.position.set(s * 0.32, 0.015, 0.055);
      grip.rotation.y = s * 0.14;
      const lever = this._track(new THREE.BoxGeometry(0.11, 0.012, 0.012), alloyMat, headUnit, false);
      lever.position.set(s * 0.29, 0.015, -0.015);
      // Twin chrome-stalk oval rearview mirrors
      const stalk = this._track(new THREE.CylinderGeometry(0.006, 0.006, 0.20, 6), chromeMat, headUnit);
      stalk.position.set(s * 0.23, 0.17, 0.02);
      stalk.rotation.z = -s * 0.34;
      const mirCase = this._track(new THREE.BoxGeometry(0.11, 0.068, 0.024), darkPlastic, headUnit);
      mirCase.position.set(s * 0.29, 0.26, 0.03);
      mirCase.rotation.y = s * 0.22;
      const mirGlass = this._track(new THREE.PlaneGeometry(0.095, 0.054), chromeMat, headUnit, false);
      mirGlass.position.set(s * 0.29, 0.26, 0.044);
      mirGlass.rotation.y = s * 0.22;
    }
    this.gripL.position.set(-0.32, 0.018, 0.055);
    this.gripR.position.set(0.32, 0.018, 0.055);
    headUnit.add(this.gripL, this.gripR);

    // Seat & First-Person Handlebar Camera anchors
    this.seatAnchor = new THREE.Object3D();
    this.seatAnchor.position.set(0, 0.74, 0.26);
    this.bodyGroup.add(this.seatAnchor);

    this.fpEyeAnchor = new THREE.Object3D();
    this.fpEyeAnchor.position.set(0, 1.56, 0.06);
    this.bodyGroup.add(this.fpEyeAnchor);

    // Animated retractable left-side stand!
    this.sideStand = new THREE.Group();
    this.sideStand.position.set(-0.18, 0.18, 0.16);
    const stRod = this._track(new THREE.CylinderGeometry(0.011, 0.013, 0.25, 6), darkPlastic, this.sideStand);
    stRod.position.set(0, -0.12, 0);
    const stFoot = this._track(new THREE.BoxGeometry(0.05, 0.014, 0.04), darkPlastic, this.sideStand);
    stFoot.position.set(0, -0.24, 0);
    this.bodyGroup.add(this.sideStand);

    // Batch static child meshes with vertex-colored matte/metallic trim & folded headUnit (keeps all anchors,
    // spinning wheels, steering fork, retracting side-stand & live paintMat/headlamp/taillamp switching intact!).
    const remapMat = new Map([
      [darkPlastic, { mat: bodyTrimMat, color: darkPlastic.color }],
      [rubberMat, { mat: bodyTrimMat, color: rubberMat.color }],
      [seatLeather, { mat: bodyTrimMat, color: seatLeather.color }],
      [chromeMat, { mat: metalTrimMat, color: chromeMat.color }],
      [alloyMat, { mat: metalTrimMat, color: new THREE.Color('#b4bcc4') }],
      [mufflerMat, { mat: metalTrimMat, color: mufflerMat.color }],
    ]);
    mergeStaticChildren(this.bodyGroup, this.geometries, { remapMat });
    mergeStaticChildren(this.forkSteer, this.geometries, { remapMat, absorbGroups: [headUnit] });
    mergeStaticChildren(this.sideStand, this.geometries, { remapMat });
  }

  setExtraObstacles(list = []) {
    this._extraObstacles = (list || []).map((o) => {
      if (o.kind === 'obb') {
        const y = -(o.yaw || 0);
        return { kind: 'obb', cx: o.cx, cy: o.cy, hx: (o.hx || 0.5) + 0.36, hy: (o.hy || 0.5) + 0.36, c: Math.cos(y), s: Math.sin(y), label: o.label || '' };
      }
      return { kind: 'circle', cx: o.cx, cy: o.cy, r: (o.r || 0.8) + 0.38, label: o.label || '' };
    });
  }

  setRajpathSamples(samples = []) {
    this._rajpathPts = Array.isArray(samples) ? samples.map((s) => [s.x, s.y]) : [];
  }

  setRainLevel(rain = 0) {
    this.rainLevel = clamp(Number(rain) || 0, 0, 1);
  }

  setColor(key) {
    if (!PAINT_PALETTE[key]) return;
    this.colorKey = key;
    this.paintMat.color.set(PAINT_PALETTE[key].color);
  }

  getColorOptions() {
    return Object.entries(PAINT_PALETTE).map(([id, v]) => ({ id, label: v.label, color: v.color }));
  }

  toggleHeadlight() {
    this.headlightOn = !this.headlightOn;
    return this.headlightOn;
  }

  stopParked() {
    this.riderActive = false;
    this.speed = 0;
    this._prevSpeed = 0;
    this.accelPitch = 0;
    this.accelPitchVel = 0;
    this.suspBounce = 0;
    this.suspVel = 0;
    this.braking = false;
    this._syncTransform();
  }

  recallToVilla() {
    this.position.copy(this.spawnPos);
    this.yaw = this.spawnYaw;
    this.speed = 0;
    this.steer = 0;
    this.pitch = 0;
    this.roll = this.riderActive ? 0 : STAND_LEAN;
    this.rollVel = 0;
    this.suspBounce = 0;
    this.suspVel = 0;
    this.accelPitch = 0;
    this.accelPitchVel = 0;
    this._prevSpeed = 0;
    this.braking = false;
    this._syncTransform();
  }

  teleportToPlan(planX, planY, yaw = this.yaw, hintZ = null) {
    const wx = planX;
    const wz = -planY;
    const frozen = this.sampler?.isFrozenIceAt?.(planX, planY, 0.0);
    const hasHint = hintZ !== null && hintZ !== undefined && Number.isFinite(hintZ);
    const fallbackY = hasHint
      ? hintZ
      : frozen
        ? frozen.waterZ + 0.015
        : (this.sampler ? this.sampler.landHeight(planX, planY) + 0.04 : this.spawnPos.y);
    let gy = this._probeGroundY(wx, wz, fallbackY);
    if (!frozen && !hasHint && this.viewer?.walker) {
      // Catch raised stone quays / terraces sitting ~0.6..1.2 m above carved bank height on dry-land teleports
      const hitHi = raycastGroundBVH(this.viewer.walker, wx, fallbackY + 0.6, wz, 1.4, 2.5);
      const yHi = typeof hitHi === 'number' ? hitHi : hitHi?.y;
      if (yHi !== null && yHi !== undefined && Number.isFinite(yHi) && yHi > gy) gy = yHi;
    }
    this.position.set(wx, gy, wz);
    this.yaw = yaw;
    this.speed = 0;
    this.steer = 0;
    this.pitch = 0;
    this.roll = this.riderActive ? 0 : STAND_LEAN;
    this.rollVel = 0;
    this.suspBounce = 0;
    this.suspVel = 0;
    this.accelPitch = 0;
    this.accelPitchVel = 0;
    this._prevSpeed = 0;
    this.braking = false;
    this._syncTransform();
  }

  distanceTo(worldPos) {
    const dx = worldPos.x - this.position.x;
    const dz = worldPos.z - this.position.z;
    return Math.hypot(dx, dz);
  }

  getDismountWorld() {
    // Step off smoothly on the left side (-X local) of the parked scooter
    const off = new THREE.Vector3(-0.92, 0, 0.05).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    return this.position.clone().add(off);
  }

  getFirstPersonEye(out = new THREE.Vector3()) {
    this.group.updateMatrixWorld(true);
    return this.fpEyeAnchor.getWorldPosition(out);
  }

  isBlockedByStructure(px, py, { onIceLevel = false } = {}) {
    const hh = this._heroHouse;
    if (px > hh[0] - 0.65 && px < hh[2] + 0.65 && py > hh[1] - 0.65 && py < hh[3] + 0.65) return true;
    for (const vb of this._villaBoxes) {
      const dx = px - vb.cx, dy = py - vb.cy;
      const lx = dx * vb.c - dy * vb.s, ly = dx * vb.s + dy * vb.c;
      if (Math.abs(lx) < vb.hx && Math.abs(ly) < vb.hy) return true;
    }
    for (const ob of this._lakeObstacles || []) {
      if (ob.iceOnly && !onIceLevel) continue;
      const dx = px - ob.cx, dy = py - ob.cy;
      if (ob.kind === 'circle') {
        if (dx * dx + dy * dy < ob.r * ob.r) return true;
      } else {
        const lx = dx * ob.c - dy * ob.s, ly = dx * ob.s + dy * ob.c;
        if (Math.abs(lx) < ob.hx && Math.abs(ly) < ob.hy) return true;
      }
    }
    for (const ob of this._extraObstacles) {
      // Ponte dei Fiori vintage carriage sits 2.75 m overhead on the bridge deck — never blocks ice travel underneath!
      if (onIceLevel && ob.label === 'carriage') continue;
      const dx = px - ob.cx, dy = py - ob.cy;
      if (ob.kind === 'circle') {
        if (dx * dx + dy * dy < ob.r * ob.r) return true;
      } else {
        const lx = dx * ob.c - dy * ob.s, ly = dx * ob.s + dy * ob.c;
        if (Math.abs(lx) < ob.hx && Math.abs(ly) < ob.hy) return true;
      }
    }
    return false;
  }

  _canOccupyPlan(px, py) {
    this.hintMessage = '';
    const onIce = Boolean(this.sampler?.isFrozenIceAt?.(px, py, 0.45));
    const hitsLiquid = this.sampler?.isLiquidWaterAt
      ? Boolean(this.sampler.isLiquidWaterAt(px, py, 0.45))
      : Boolean(!onIce && this.sampler?.isWater?.(px, py, 0.45));
    const wb = onIce && !hitsLiquid
      ? [-335, -305, 335, 160]
      : (this.spec.walkBounds || [-156, -182, 156, 132]);
    if (px < wb[0] + 1.5 || px > wb[2] - 1.5 || py < wb[1] + 1.5 || py > wb[3] - 1.5) return false;
    // Check steep pedestrian stairs -> friendly hint to park & walk!
    for (const sz of this._stairZones) {
      if (px >= sz.x0 && px <= sz.x1 && py >= sz.y0 && py <= sz.y1) {
        this.hintMessage = `Park Activa [E] to climb ${sz.name} on foot`;
        return false;
      }
    }
    // Check Hero Villa, neighbor villas, Raj Niwas lake palace plinth, piers/jetties (on ice) & dynamic landmark obstacles
    const onIceLevel = Boolean(onIce && this.position.y < -0.5);
    if (!onIceLevel && this._rajNiwas) {
      const rn = this._rajNiwas;
      const dx = px - rn.cx, dy = py - rn.cy;
      const lu = dx * rn.c - dy * rn.s, lv = dx * rn.s + dy * rn.c;
      // Stop Activa politely at the inner East Royal Torana Gate so visitor walks inside Raj Niwas Mahal on foot!
      if (lu > -(rn.hw + 2.2) && lu < rn.hw + 0.15 && Math.abs(lv) < rn.hd + 2.0) {
        this.hintMessage = 'Park Activa [E] to walk inside Raj Niwas Mahal';
        return false;
      }
    }
    if (this.isBlockedByStructure(px, py, { onIceLevel })) return false;
    // Stay dry out of liquid lake/ponds EXCEPT when riding on frozen glacier ice OR across an elevated rideable bridge/quay!
    if (hitsLiquid) {
      // Never grant elevated bridge passage when currently riding at low ice elevation underneath!
      if (this.position.y < -0.78) return false;
      const checkSeg = (ax, ay, bx, by, width) => {
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
        const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, -0.10, 1.10);
        const cx = ax + t * dx, cy = ay + t * dy;
        return Math.hypot(px - cx, py - cy) < width * 0.5 - 0.18;
      };
      let onBridge = (this.spec.bridges || []).some((br) => br.activa && checkSeg(br.start[0], br.start[1], br.end[0], br.end[1], br.width));
      if (!onBridge) {
        // Rideable v2/v3 heritage & floral bridges + Ponte dei Fiori North/South quays & approach ramps!
        onBridge = checkSeg(-139.0, -94.0, -139.0, -58.0, 4.9)
          || checkSeg(-30.5, -172.0, -5.5, -172.0, 3.9)
          || (px >= -146.8 && px <= -130.8 && py >= -62.0 && py <= -46.8)
          || (px >= -146.8 && px <= -141.8 && py >= -47.0 && py <= -43.3)
          || (px >= -146.0 && px <= -126.0 && py >= -104.0 && py <= -88.8)
          || (px >= -126.2 && px <= -122.35 && py >= -100.45 && py <= -93.2)
          || checkSeg(-143.40, -44.60, -139.0, -38.8, 4.0)
          || checkSeg(-124.15, -99.80, -121.2, -108.4, 3.8);
      }
      // Rideable Rajpath Setu curved Makrana-marble causeway & Raj Niwas East Arrival Forecourt!
      if (!onBridge) {
        const rPts = this._rajpathPts.length >= 2
          ? this._rajpathPts
          : [[-2.0, -81.2], [-9.2, -88.2], [-16.0, -92.5], [-23.8, -94.6], [-28.8, -95.0]];
        for (let i = 0; i < rPts.length - 1; i++) {
          if (checkSeg(rPts[i][0], rPts[i][1], rPts[i + 1][0], rPts[i + 1][1], 3.45)) {
            onBridge = true;
            break;
          }
        }
        if (!onBridge && this._rajNiwas) {
          const rn = this._rajNiwas;
          const dx = px - rn.cx, dy = py - rn.cy;
          const lu = dx * rn.c - dy * rn.s, lv = dx * rn.s + dy * rn.c;
          if (lu >= rn.hw + 0.10 && lu <= rn.hw + 3.45 && Math.abs(lv) <= 2.65) onBridge = true;
        }
      }
      if (!onBridge && this.spec.heritage?.aareSwiss) {
        const { coveredBridge: cb, eastStoneBridge: eb } = this.spec.heritage.aareSwiss;
        for (const [b, defYaw, defSpan, defW] of [[cb, 0, 26, 4.4], [eb, -1.25, 26, 4.2]]) {
          if (!b?.pos) continue;
          const ang = (b.yaw ?? defYaw) + Math.PI * 0.5;
          const hs = (b.span || defSpan) * 0.5 + 0.6;
          const ux = Math.cos(ang) * hs, uy = Math.sin(ang) * hs;
          if (checkSeg(b.pos[0] - ux, b.pos[1] - uy, b.pos[0] + ux, b.pos[1] + uy, b.width || defW)) {
            onBridge = true;
            break;
          }
        }
      }
      if (!onBridge) return false;
    }
    return true;
  }

  _probeGroundY(wx, wz, refY) {
    const walker = this.viewer?.walker;
    if (walker) {
      // raycastGroundBVH returns { y, normal } (not a bare number) — unwrap hit.y!
      // Keep probeUp tight (+0.18 + 0.68 = +0.86 m) so front tire never snaps onto the flat top of 1.4..2.4 m obstacle boxes.
      const hit = raycastGroundBVH(walker, wx, refY + 0.18, wz, 0.68, 2.0);
      const y = typeof hit === 'number' ? hit : hit?.y;
      if (y !== null && y !== undefined && Number.isFinite(y)) return y;
    }
    const frozen = this.sampler?.isFrozenIceAt?.(wx, -wz, 0.45);
    if (frozen) return frozen.waterZ + 0.015;
    if (this.sampler) return this.sampler.landHeight(wx, -wz) + 0.04;
    return this.spawnPos.y;
  }

  getRearTireWorld(out = new THREE.Vector3()) {
    this.group.updateMatrixWorld(true);
    return out.set(0, 0.02, 0.56).applyMatrix4(this.group.matrixWorld);
  }

  // Parked and settled, it feels for the ground under it (three rays) ten times a second instead of every frame.
  stepParked(dt) {
    const p = this.position, r = this._rest ||= { x: NaN, z: NaN, yaw: NaN, t: 0, n: 0 };
    if (this.riderActive || this.speed !== 0 || r.x !== p.x || r.z !== p.z || r.yaw !== this.yaw) { r.x = p.x; r.z = p.z; r.yaw = this.yaw; r.t = 0; }
    r.t += Math.max(0, dt) || 0;
    if (r.t > 2 && ++r.n % 6) return;
    this.step(dt, null);
  }

  step(dt, input = null) {
    if (this.dreamHooks) input = this.dreamHooks.input(this, input, dt); // Dream Lake City only (unset in Lake City)
    const stepDt = Math.min(0.05, Math.max(0, dt));
    this.accum += stepDt;
    const surf = this.sampler?.surfaceAt
      ? this.sampler.surfaceAt(this.position.x, -this.position.z, this.position.y)
      : this.currentSurface;
    this.currentSurface = surf;
    const grip = THREE.MathUtils.lerp(surf.gripDry ?? 1.0, surf.gripWet ?? 0.68, this.rainLevel);
    const maxV = ((input?.run ? (this.cfg.boostSpeedKmh || 42) : (this.cfg.maxSpeedKmh || 32)) / 3.6)
      * (surf.id === 'grass' ? 0.78 : surf.id === 'gravel' ? 0.86 : surf.id === 'ice' ? 0.88 : 1.0);
    const throttle = this.riderActive && input ? input.forward : 0;
    const steerIn = this.riderActive && input ? clamp(-(input.strafe || 0) + (input.turn || 0), -1, 1) : 0; // A/Left -> steer +left

    while (this.accum >= FIXED_DT) {
      this.accum -= FIXED_DT;
      const dtF = FIXED_DT;

      // Speed-sensitive handlebar steering angle (slightly gentler authority on wet/loose surfaces)
      const maxSteer = THREE.MathUtils.degToRad(clamp(32 - Math.abs(this.speed) * 2.1, 11, 32));
      this.steer = damp(this.steer, steerIn * maxSteer, 8 + 3 * grip, dtF);

      this.braking = false;
      if (throttle > 0.02) {
        const accelScale = 0.42 + 0.58 * grip;
        const accel = (this.speed < 0 ? 11.0 * grip : 5.2 * accelScale * (1 - clamp(this.speed / maxV, 0, 0.92)));
        this.speed = Math.min(maxV, this.speed + throttle * accel * dtF);
      } else if (throttle < -0.02) {
        if (this.speed > 0.35) {
          this.speed = Math.max(0, this.speed - 10.5 * grip * (-throttle) * dtF);
          this.braking = true;
        } else {
          // Gentle rider foot-paddle reverse (-1.4 m/s)
          this.speed = Math.max(-1.4, this.speed + throttle * 2.8 * dtF);
        }
      } else {
        // Gentle rolling drag (higher on grass/gravel, lively glide on glacier snow/ice)
        const surfDrag = surf.id === 'grass' ? 2.8 : surf.id === 'gravel' ? 2.3 : surf.id === 'ice' ? 1.65 : 1.85;
        const drag = this.riderActive ? surfDrag : 6.0;
        this.speed = damp(this.speed, 0, drag, dtF);
        if (Math.abs(this.speed) < 0.02) this.speed = 0;
      }
      // Dream Lake City manners (dreamSpeedCap is never set in Lake City): <0 hold still, else a forward speed cap
      if (this.dreamSpeedCap !== undefined && this.riderActive) {
        if (this.dreamSpeedCap < 0) {
          this.speed = Math.sign(this.speed) * Math.max(0, Math.abs(this.speed) - 6.5 * dtF);
          if (Math.abs(this.speed) > 0.2) this.braking = true;
        } else if (this.speed > this.dreamSpeedCap) {
          this.speed = Math.max(this.dreamSpeedCap, this.speed - 5.2 * dtF);
          this.braking = true;
        }
      }

      // Bicycle kinematics: turn yaw scaled modestly by tire grip
      const yawRate = (this.speed / WHEELBASE) * Math.tan(this.steer) * (0.68 + 0.24 * grip);
      this.yaw += yawRate * dtF;

      // Forward vector in Three.js Y-up (local -Z)
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const nextX = this.position.x + fx * this.speed * dtF;
      const nextZ = this.position.z + fz * this.speed * dtF;
      const nextPlanX = nextX, nextPlanY = -nextZ;
      if (this._canOccupyPlan(nextPlanX, nextPlanY)) {
        this.position.x = nextX;
        this.position.z = nextZ;
      } else {
        // Smooth sliding deflection
        if (this._canOccupyPlan(nextPlanX, -this.position.z)) this.position.x = nextX;
        else if (this._canOccupyPlan(this.position.x, nextPlanY)) this.position.z = nextZ;
        this.speed *= 0.25;
        this.braking = true;
      }

      // Wheel rotation exact to travelled arc length!
      const ds = this.speed * dtF;
      this.frontWheel.rotation.x -= ds / FRONT_R;
      this.rearWheel.rotation.x -= ds / REAR_R;

      // Authentic dynamic two-wheeler banking/lean angle in turns (or parked side-stand tilt!)
      let targetRoll = STAND_LEAN;
      if (this.riderActive) {
        const latAccel = this.speed * yawRate; // +left turn -> lean left (+Z roll when facing -Z)
        const maxRoll = 0.39 * (0.68 + 0.32 * grip);
        targetRoll = clamp(Math.atan2(latAccel, 9.81) * 1.15, -maxRoll, maxRoll);
        if (Math.abs(this.speed) < 0.35) targetRoll = THREE.MathUtils.degToRad(3.2); // subtle left foot-down rest lean!
      }
      const sr = springDamper(this.roll, this.rollVel, targetRoll, 0.14, dtF);
      this.roll = sr.value; this.rollVel = sr.velocity;

      // Subtle suspension dive under braking, longitudinal weight-transfer pitch (fork dive / rear squat) & road bump compliance!
      const lonAccel = clamp((this.speed - this._prevSpeed) / dtF, -12, 8);
      this._prevSpeed = this.speed;
      this._rideClock += dtF * (1.0 + Math.abs(this.speed) * 1.4);
      const bump = this.riderActive && Math.abs(this.speed) > 0.6
        ? Math.sin(this._rideClock * (surf.vibeFreq || 16) * 0.45) * (surf.vibeAmp || 0.0022) * clamp(Math.abs(this.speed) / 7.5, 0, 1.2)
        : 0;
      const targetSusp = (this.braking ? -0.024 : clamp(lonAccel * 0.0018, -0.012, 0.010)) + bump;
      const ss = springDamper(this.suspBounce, this.suspVel, targetSusp, 0.10, dtF);
      this.suspBounce = ss.value; this.suspVel = ss.velocity;

      // Positive X rotation lifts local -Z (nose up on throttle squat); negative dips nose forward on braking!
      const targetAccelPitch = this.riderActive ? clamp(lonAccel * 0.0068, -0.062, 0.042) : 0;
      const sp = springDamper(this.accelPitch, this.accelPitchVel, targetAccelPitch, 0.11, dtF);
      this.accelPitch = sp.value; this.accelPitchVel = sp.velocity;
    }

    // Dual front/rear BVH ground probes for tight tire contact (<= 2.5 cm) & smooth arched-bridge pitch!
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const yC = this._probeGroundY(this.position.x, this.position.z, this.position.y);
    const yF = this._probeGroundY(this.position.x + fx * 0.62, this.position.z + fz * 0.62, yC);
    const yR = this._probeGroundY(this.position.x - fx * 0.58, this.position.z - fz * 0.58, yC);
    const chordY = (yF + yR) * 0.5;
    // Clamp front/rear chord near center ground (models suspension compliance on sharp ramp hinges
    // and prevents underbelly clipping into convex bridge crests).
    const targetY = (Math.abs(yF - yC) < 0.35 && Math.abs(yR - yC) < 0.35)
      ? clamp(chordY, yC - 0.015, yC + 0.015)
      : yC;
    const dampedY = damp(this.position.y, targetY, 36, stepDt);
    // Clamp tracking lag on continuous slopes/ramps so tires never float or sink at cruise speed!
    this.position.y = Math.abs(targetY - this.position.y) <= 0.45
      ? clamp(clamp(dampedY, targetY - 0.012, targetY + 0.012), yC - 0.024, yC + 0.024)
      : dampedY;
    const rawPitch = (Math.abs(yF - yR) < 0.55) ? Math.atan2(yF - yR, WHEELBASE) : 0;
    const targetPitch = clamp(rawPitch, -0.34, 0.34);
    this.pitch = damp(this.pitch, targetPitch, 20, stepDt);

    // Smoothly fold side stand up when rider mounts & deploy down when parked!
    this.standAngle = damp(this.standAngle, this.riderActive ? 0.0 : 1.0, 12, stepDt);
    this.footDownBlend = damp(this.footDownBlend, Math.abs(this.speed) < 0.45 ? 1.0 : 0.0, 9, stepDt);

    this._syncTransform();
    return {
      speedKmh: Math.abs(this.speed) * 3.6,
      braking: this.braking,
      hint: this.hintMessage,
      surface: surf,
      throttle,
      grip,
      rainLevel: this.rainLevel,
    };
  }

  _syncTransform() {
    this.group.position.copy(this.position);
    this.group.rotation.order = 'YXZ';
    this.group.rotation.y = this.yaw;
    this.group.rotation.x = this.pitch;
    this.leanGroup.rotation.x = this.accelPitch;
    this.leanGroup.rotation.z = this.roll;
    this.bodyGroup.position.y = this.suspBounce;
    this.forkSteer.rotation.y = this.steer;
    // Deploy side stand downward & outward when parked; tuck back horizontally when riding
    this.sideStand.rotation.set(this.standAngle === 0 ? 1.48 : (1 - this.standAngle) * 1.48, 0, -this.standAngle * 0.36);
    // Bright brake light glow when braking/slowing!
    this.taillampMat.emissiveIntensity = this.braking ? 5.8 : this.riderActive ? 2.1 : 0.35;
  }

  // Exact two-bone Arm IK + foot-down balance posing for Nathan (RealisticAvatar) riding the Activa!
  poseRider(avatar, dt) {
    if (!avatar) return;
    this.group.updateMatrixWorld(true);
    const seatW = this.seatAnchor.getWorldPosition(new THREE.Vector3());
    const gripLW = this.gripL.getWorldPosition(new THREE.Vector3());
    const gripRW = this.gripR.getWorldPosition(new THREE.Vector3());

    avatar.group.position.copy(seatW).add(new THREE.Vector3(0, -0.50, 0));
    avatar.group.rotation.order = 'YXZ';
    avatar.group.rotation.set(this.pitch, this.yaw, this.roll * 0.88);
    avatar.group.updateMatrixWorld(true);

    avatar.idleTime = (avatar.idleTime || 0) + dt;
    avatar._zeroJoints();
    avatar.hips.position.set(0, 0.525, 0.01);
    // Relaxed upright scooter rider posture with inertial acceleration/braking torso lean
    const spdFrac = clamp(Math.abs(this.speed) / 9.0, 0, 1);
    const inertLean = clamp(-this.accelPitch * 1.45, -0.08, 0.11);
    avatar.hips.rotation.set(-0.08 - spdFrac * 0.06, 0, 0);
    avatar.spine.rotation.set(-0.08 - spdFrac * 0.06 - inertLean, 0, -this.roll * 0.16);
    avatar.spine1.rotation.set(-0.05 - inertLean * 0.6, 0, -this.roll * 0.10);
    avatar.spine2.rotation.set(0.02, 0, 0);
    avatar.neck.rotation.set(0.10, this.steer * 0.42, 0);
    avatar.head.rotation.set(0.08, this.steer * 0.52, -this.roll * 0.25);
    avatar._updateBlink?.(dt, this.steer, 0);

    // Right leg tucked squarely ONTO the ribbed flat Activa footboard inside side sill!
    avatar.legR.hip.rotation.set(1.38, 0.02, -0.03);
    avatar.legR.knee.rotation.set(-1.52, 0, 0);
    avatar.legR.ankle.rotation.set(0.16, 0, 0);

    // Left leg tucks onto footboard when riding, extends DOWN to plant shoe flat on ground when stopped!
    const fd = this.footDownBlend;
    avatar.legL.hip.rotation.set(1.38 * (1 - fd) + 0.34 * fd, -0.02 + 0.14 * fd, 0.03 - 0.26 * fd);
    avatar.legL.knee.rotation.set(-1.52 * (1 - fd) - 0.26 * fd, 0, 0);
    avatar.legL.ankle.rotation.set(0.16 * (1 - fd) - 0.08 * fd, 0, 0.14 * fd);

    // Closed hands wrapped around rubber grips via live 2-bone Arm IK!
    avatar.setGrip?.(0.95, 0.95);
    avatar.group.updateMatrixWorld(true);
    const uLen = avatar.armL.elbow.position.length() || 0.285;
    const fLen = avatar.armL.wrist.position.length() || 0.255;
    const worldQ = new THREE.Quaternion();
    avatar.group.getWorldQuaternion(worldQ);
    const poleL = new THREE.Vector3(-0.62, -0.65, 0.45).applyQuaternion(worldQ).normalize();
    const poleR = new THREE.Vector3(0.62, -0.65, 0.45).applyQuaternion(worldQ).normalize();
    for (const [arm, target, pole, side] of [[avatar.armL, gripLW, poleL, -1], [avatar.armR, gripRW, poleR, 1]]) {
      const sh = arm.shoulder.getWorldPosition(new THREE.Vector3());
      const reach = target.clone().sub(sh).normalize();
      const wristTgt = target.clone().addScaledVector(reach, -0.055);
      avatar.applyTwoBoneIKWorld(arm.shoulder, arm.elbow, uLen, fLen, wristTgt, pole, 1.0);
      arm.wrist.rotation.set(-0.22, 0, side * 0.20);
    }
    this.dreamHooks?.pose?.(this, avatar, dt); // Dream Lake City only: eased step-on / step-off blend
  }

  updateLighting(gradeName, rain = 0) {
    this.rainLevel = clamp(Number(rain) || 0, 0, 1);
    const dark = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora';
    const on = this.headlightOn && (this.riderActive || dark || rain > 0.3);
    this.headlampMat.emissiveIntensity = on ? (dark ? 7.8 : 3.2) : 0.25;
    this.headLight.intensity = (on && this.riderActive && (dark || gradeName === 'golden' || rain > 0.35))
      ? (gradeName === 'night' ? 18 : dark ? 14 : 6) : 0;
    if (this.headLight.intensity > 0 && this.headLightAnchor) {
      this.group.updateMatrixWorld(true);
      this.headLightAnchor.getWorldPosition(this.headLight.pos);
    }
  }

  syncHeadLightPos() {
    if (this.headLight.intensity > 0 && this.headLightAnchor) {
      this.headLightAnchor.getWorldPosition(this.headLight.pos);
    }
  }

  dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
