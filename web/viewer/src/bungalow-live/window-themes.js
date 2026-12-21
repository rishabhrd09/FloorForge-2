// Live optional Panoramic Window Design Theme Switcher for Bungalow Part 2 ONLY.
// Lets the user toggle live between:
//   1. 'heritage'      — Default sculpted limestone lotus arches (5 front windows) & bronze French casements
//   2. 'tirumala-blue' — Villa Tirumala / Villa Aurelia 2nd-Floor Coastal-Slate Blue panoramic windows:
//                        ONLY 2 GRAND FRONT WINDOWS (Drawing 4.80 m + Office 4.40 m) & merged wide panoramic
//                        windows across side/rear/terrace elevations + matching blue upper terrace doors!
//   3. 'vintage-blue'  — Same clean panoramic 2-window front & wide merged modern shapes in deep Vintage
//                        Peacock-Indigo patina with antique-brass accents & slim warm-limestone modern brows!
import * as THREE from 'three';

export const WINDOW_STYLES = [
  { id: 'heritage', label: 'Heritage arches', shortLabel: 'Heritage', swatch: '#b89f74' },
  { id: 'tirumala-blue', label: 'Tirumala coastal blue (wide)', shortLabel: 'Tirumala Blue', swatch: '#31617b' },
  { id: 'vintage-blue', label: 'Vintage peacock blue (wide)', shortLabel: 'Vintage Blue', swatch: '#1e4b61' },
];

// Fast static box merger per (floor, matKey, cls) with world-aligned UVs matching FloorForge wall textures!
class BoxBatcher {
  constructor() {
    this.buckets = new Map();
    this._box = new THREE.BoxGeometry(1, 1, 1);
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._nMat = new THREE.Matrix3();
    this._v = new THREE.Vector3();
    this._n = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
  }

  addBox(floor, matKey, cls, cx, cy, cz, sx, sy, sz, rotY, tile = [1, 1]) {
    if (sx <= 1e-4 || sy <= 1e-4 || sz <= 1e-4) return;
    const key = `${floor}|${matKey}|${cls}`;
    let b = this.buckets.get(key);
    if (!b) {
      b = { floor, matKey, cls, pos: [], nor: [], uv: [], idx: [], vCount: 0 };
      this.buckets.set(key, b);
    }
    this._p.set(cx, cy, cz);
    this._q.setFromAxisAngle(this._up, rotY);
    this._s.set(sx, sy, sz);
    this._m.compose(this._p, this._q, this._s);
    this._nMat.getNormalMatrix(this._m);

    const gPos = this._box.attributes.position;
    const gNor = this._box.attributes.normal;
    const gIdx = this._box.index.array;
    const invU = 1 / (tile[0] || 1);
    const invV = 1 / (tile[1] || 1);
    const base = b.vCount;
    for (let i = 0; i < gPos.count; i++) {
      this._v.fromBufferAttribute(gPos, i).applyMatrix4(this._m);
      this._n.fromBufferAttribute(gNor, i).applyMatrix3(this._nMat).normalize();
      b.pos.push(this._v.x, this._v.y, this._v.z);
      b.nor.push(this._n.x, this._n.y, this._n.z);
      // World-aligned box UV projection so replacement masonry piers match FloorForge wall stucco seamlessly!
      const ax = Math.abs(this._n.x), ay = Math.abs(this._n.y), az = Math.abs(this._n.z);
      if (ay >= ax && ay >= az) b.uv.push(this._v.x * invU, -this._v.z * invV);
      else if (ax >= az) b.uv.push(-this._v.z * invU, this._v.y * invV);
      else b.uv.push(this._v.x * invU, this._v.y * invV);
    }
    for (let i = 0; i < gIdx.length; i++) b.idx.push(base + gIdx[i]);
    b.vCount += gPos.count;
  }

  buildGroup(name, resolveMat, geos) {
    const group = new THREE.Group();
    group.name = name;
    for (const b of this.buckets.values()) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      geo.computeBoundingSphere();
      geos.push(geo);
      const mat = resolveMat(b.matKey);
      const mesh = new THREE.Mesh(geo, mat);
      const isGlass = b.matKey === 'glass' || b.matKey === 'frosted';
      mesh.castShadow = !isGlass;
      mesh.receiveShadow = !isGlass;
      mesh.userData.winFloor = b.floor;
      mesh.userData.winCls = b.cls;
      mesh.userData.liveMatKey = b.matKey;
      group.add(mesh);
    }
    this._box.dispose();
    return group;
  }
}

function makePleatedDrapeGeometry(width, height) {
  // Smooth pleated fabric panel (6 soft waves) hanging from rail to floor
  const segsX = 24;
  const segsY = 6;
  const g = new THREE.BoxGeometry(width, height, 0.022, segsX, segsY, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = (x / width) + 0.5;
    const v = (y / height) + 0.5; // 0 = floor, 1 = rail
    const pleat = Math.sin(u * Math.PI * 10.0) * (0.026 + 0.012 * (1 - v));
    // Gentle pinch at mid-height tieback (v ~ 0.36)
    const pinch = 1.0 - 0.16 * Math.exp(-Math.pow((v - 0.36) / 0.14, 2));
    pos.setX(i, x * pinch);
    pos.setZ(i, z + pleat);
  }
  g.computeVertexNormals();
  return g;
}

export class WindowThemeController {
  constructor(viewer, config = {}) {
    this.viewer = viewer;
    const isArr = Array.isArray(config);
    this.schedule = isArr ? config : (Array.isArray(config?.windows) ? config.windows : []);
    this.curtains = isArr ? [] : (Array.isArray(config?.curtains) ? config.curtains : []);
    this.altBoxes = isArr ? [] : (Array.isArray(config?.altBoxes) ? config.altBoxes : []);
    const hWinIds = !isArr && Array.isArray(config?.heritageWindowIds)
      ? config.heritageWindowIds
      : this.schedule.filter((w) => w.kind === 'window').map((w) => w.id);
    const gIds = !isArr && Array.isArray(config?.glazedIds)
      ? config.glazedIds
      : this.schedule.filter((w) => w.kind === 'glazed').map((w) => w.id);

    this.windowIds = new Set(hWinIds);
    this.glazedIds = new Set(gIds);
    this.style = 'heritage';
    this.geometries = [];
    this.materials = {};
    this.themeGroups = {};
    this.panoramicWallsGroup = null;
    this.liveCurMeshes = [];
    this._origDoorMats = new Map();
    this._cutState = { cut: false, floor: 0 };
    this.onChange = null;

    if (!this.schedule.length) return;
    this._initMaterials();
    this.panoramicWallsGroup = this._buildPanoramicWallsAndCurtains();
    if (this.panoramicWallsGroup) {
      this.panoramicWallsGroup.visible = false;
      viewer.root.add(this.panoramicWallsGroup);
    }
    this.themeGroups['tirumala-blue'] = this._buildVariant('tirumala-blue');
    this.themeGroups['vintage-blue'] = this._buildVariant('vintage-blue');
    for (const grp of Object.values(this.themeGroups)) {
      grp.visible = false;
      viewer.root.add(grp);
    }
  }

  _initMaterials() {
    const clip = this.viewer.materials?.clipPlane ? [this.viewer.materials.clipPlane] : [];
    const std = (opts) => new THREE.MeshStandardMaterial({ ...opts, clippingPlanes: clip });
    const glass = new THREE.MeshPhysicalMaterial({
      color: '#b8d3da',
      roughness: 0.04,
      metalness: 0.08,
      transparent: true,
      opacity: 0.21,
      ior: 1.5,
      reflectivity: 0.64,
      envMapIntensity: 1.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      clippingPlanes: clip,
    });
    const frosted = new THREE.MeshPhysicalMaterial({
      color: '#dce6e8',
      roughness: 0.36,
      metalness: 0.02,
      transparent: true,
      opacity: 0.56,
      ior: 1.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      clippingPlanes: clip,
    });

    this.materials = {
      // Exact Villa Tirumala / Villa Aurelia Second-Floor Coastal-Slate Blue palette
      tirumalaFrame: std({ color: '#31617b', roughness: 0.36, metalness: 0.16 }),
      tirumalaDeep: std({ color: '#244b60', roughness: 0.40, metalness: 0.18 }),
      // Deeper Vintage Peacock-Indigo Patina + Dusty-Teal inner sash for Vintage Blue theme
      vintageFrame: std({ color: '#1e4b61', roughness: 0.40, metalness: 0.14 }),
      vintageSash: std({ color: '#2c627a', roughness: 0.35, metalness: 0.15 }),
      // Shared refined architectural trims
      sillStone: std({ color: '#ece7dd', roughness: 0.50, metalness: 0.0 }),
      warmLimestone: std({ color: '#e4dac8', roughness: 0.52, metalness: 0.0 }),
      soffitTeak: std({ color: '#7a5436', roughness: 0.54, metalness: 0.0 }),
      brass: std({ color: '#c69e52', roughness: 0.26, metalness: 0.88 }),
      glass,
      frosted,
    };
  }

  _resolveSceneMaterial(matKey) {
    if (this.viewer.materials?.get) return this.viewer.materials.get(matKey);
    return this.materials.sillStone;
  }

  _buildPanoramicWallsAndCurtains() {
    if (!this.altBoxes.length && !this.curtains.length) return null;
    const batch = new BoxBatcher();
    const tileOf = (name) => this.viewer.materials?.tileSize?.(name) || [1, 1];
    for (const ab of this.altBoxes) {
      const [x0, y0, z0, x1, y1, z1] = ab.b;
      const cx = (x0 + x1) * 0.5;
      const cy = (z0 + z1) * 0.5;
      const cz = -((y0 + y1) * 0.5);
      batch.addBox(ab.floor, ab.mat, ab.cls || 'clip', cx, cy, cz, x1 - x0, z1 - z0, y1 - y0, 0, tileOf(ab.mat));
    }
    const group = batch.buildGroup(
      'bp2-panoramic-walls',
      (mk) => this._resolveSceneMaterial(mk),
      this.geometries,
    );

    // Build graceful continuous brass curtain rods + twin pleated flanking drapes on wide panoramic windows!
    if (this.curtains.length) {
      const rodGeo = new THREE.CylinderGeometry(0.011, 0.011, 1.0, 12);
      rodGeo.rotateZ(Math.PI / 2);
      const finialGeo = new THREE.SphereGeometry(0.024, 12, 10);
      const brkGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8);
      brkGeo.rotateX(Math.PI / 2);
      this.geometries.push(rodGeo, finialGeo, brkGeo);

      const drapeGeoCache = new Map();
      const getDrapeGeo = (w, h) => {
        const k = `${w.toFixed(2)}x${h.toFixed(2)}`;
        if (!drapeGeoCache.has(k)) {
          const g = makePleatedDrapeGeometry(w, h);
          drapeGeoCache.set(k, g);
          this.geometries.push(g);
        }
        return drapeGeoCache.get(k);
      };

      const brassMat = this.materials.brass;
      for (const c of this.curtains) {
        const [px, py] = c.p;
        const [ux, uy] = c.uv;
        const [nx, ny] = c.nv;
        const rotY = Math.atan2(uy, ux);
        const railZ = c.zTop + 0.16;
        const drapeH = (railZ - 0.020) - (c.zFloor + 0.04);
        const drapeW = Math.min(0.46, Math.max(0.34, c.width * 0.11));
        const ext = drapeW * 0.65;
        const rodLen = c.width + ext * 2.0 + 0.10;
        const depth = c.tHalf + 0.095;
        const at = (x, d, z) => [px + ux * x + nx * d, z, -(py + uy * x + ny * d)];

        // Continuous brass curtain rail
        const rod = new THREE.Mesh(rodGeo, brassMat);
        rod.position.set(...at(c.width * 0.5, depth, railZ));
        rod.scale.set(rodLen, 1, 1);
        rod.rotation.y = rotY;
        rod.userData.winFloor = c.floor;
        rod.userData.winCls = 'opening';
        group.add(rod);

        // Left & right brass finials + wall brackets (+ center bracket on extra-wide > 3.2 m rods!)
        const brkXs = c.width >= 3.2 ? [-ext, c.width * 0.5, c.width + ext] : [-ext, c.width + ext];
        for (const bx of brkXs) {
          const brk = new THREE.Mesh(brkGeo, brassMat);
          brk.position.set(...at(bx, c.tHalf + 0.05, railZ));
          brk.rotation.y = rotY;
          brk.userData.winFloor = c.floor;
          brk.userData.winCls = 'opening';
          group.add(brk);
        }
        for (const fx of [-ext - 0.05, c.width + ext + 0.05]) {
          const fin = new THREE.Mesh(finialGeo, brassMat);
          fin.position.set(...at(fx, depth, railZ));
          fin.userData.winFloor = c.floor;
          fin.userData.winCls = 'opening';
          group.add(fin);
        }

        // Twin full-height pleated flanking linen drapes (linked to live Interior Theme curtain material!)
        const dGeo = getDrapeGeo(drapeW, drapeH);
        const curMat = this._resolveSceneMaterial(c.mat);
        const accMat = this._resolveSceneMaterial(c.accent || 'bp2-hem');
        const tieGeo = new THREE.BoxGeometry(drapeW * 0.94, 0.058, 0.110);
        this.geometries.push(tieGeo);
        for (const dx of [-drapeW * 0.30, c.width + drapeW * 0.30]) {
          const drape = new THREE.Mesh(dGeo, curMat);
          drape.position.set(...at(dx, depth, c.zFloor + 0.04 + drapeH * 0.5));
          drape.rotation.y = rotY;
          drape.castShadow = false;
          drape.receiveShadow = true;
          drape.userData.winFloor = c.floor;
          drape.userData.winCls = 'opening';
          drape.userData.liveCurtainKey = c.mat;
          group.add(drape);
          this.liveCurMeshes.push(drape);

          const tie = new THREE.Mesh(tieGeo, accMat);
          tie.position.set(...at(dx, depth, c.zFloor + 0.04 + drapeH * 0.36));
          tie.rotation.y = rotY;
          tie.userData.winFloor = c.floor;
          tie.userData.winCls = 'opening';
          tie.userData.liveCurtainKey = c.accent || 'bp2-hem';
          group.add(tie);
          this.liveCurMeshes.push(tie);
        }
      }
    }
    return group;
  }

  _buildVariant(mode) {
    const batch = new BoxBatcher();
    const isVintage = mode === 'vintage-blue';
    const frameKey = isVintage ? 'vintageFrame' : 'tirumalaFrame';
    const sashKey = isVintage ? 'vintageSash' : 'tirumalaDeep';
    const sillKey = isVintage ? 'warmLimestone' : 'sillStone';

    for (const w of this.schedule) {
      const [px, py] = w.p;
      const [ux, uy] = w.uv;
      const [nx, ny] = w.nv;
      const ow = w.width;
      const zh = w.height;
      const z0 = w.z0;
      const tHalf = w.tHalf;
      const fl = w.floor;
      const rotY = Math.atan2(uy, ux);

      const part = (x, depth, z, sx, sy, sz, matKey, cls = 'clip') => {
        const qx = px + ux * x + nx * depth;
        const qy = py + uy * x + ny * depth;
        batch.addBox(fl, matKey, cls, qx, z, -qy, sx, sz, sy, rotY);
      };

      // ---- A. Glazed French Terrace Doors (outer portal surround; moving door leaves recolored live!) ----
      if (w.kind === 'glazed') {
        const pw = 0.072;
        const pd = 2.0 * tHalf + 0.056;
        part(ow * 0.5, 0.0, z0 + zh + pw * 0.35, ow + pw * 2.0, pd, pw * 1.15, frameKey, 'clip');
        part(-pw * 0.42, 0.0, z0 + zh * 0.5, pw * 1.15, pd, zh + pw * 0.2, frameKey, 'clip');
        part(ow + pw * 0.42, 0.0, z0 + zh * 0.5, pw * 1.15, pd, zh + pw * 0.2, frameKey, 'clip');
        if (isVintage) {
          part(ow * 0.5, -tHalf - 0.032, z0 + zh + 0.015, ow + 0.04, 0.012, 0.010, 'brass', 'clip');
          if (w.openAir) {
            part(ow * 0.5, -tHalf - 0.11, z0 + zh + pw + 0.03, ow + 0.26, 0.22, 0.046, 'warmLimestone', 'overhead');
            part(ow * 0.5, -tHalf - 0.10, z0 + zh + pw + 0.002, ow + 0.20, 0.18, 0.014, 'soffitTeak', 'overhead');
          }
        }
        continue;
      }

      // ---- B. Panoramic Wide & Standard Windows ----
      const grand = !w.wet && zh >= 1.80;
      const widePan = ow >= 2.50;
      const fw = widePan ? 0.074 : (grand ? 0.064 : 0.052);
      const outerDepth = 2.0 * tHalf + (widePan ? 0.058 : (isVintage ? 0.052 : 0.046));
      const sashDepth = Math.min(0.145, 2.0 * tHalf * 0.74);

      // 1. Robust Proud Rectangular Architectural Blue Perimeter Frame (exterior + interior bold reveal!)
      part(ow * 0.5, 0.0, z0 + fw * 0.5, ow + 0.052, outerDepth, fw, frameKey, 'clip');
      part(ow * 0.5, 0.0, z0 + zh - fw * 0.5, ow + 0.052, outerDepth, fw, frameKey, 'clip');
      part(fw * 0.5 - 0.020, 0.0, z0 + zh * 0.5, fw + 0.020, outerDepth, zh, frameKey, 'clip');
      part(ow - fw * 0.5 + 0.020, 0.0, z0 + zh * 0.5, fw + 0.020, outerDepth, zh, frameKey, 'clip');

      // Stepped inner sash reveal (adds crisp shadow depth & bespoke joinery look)
      const innerT = widePan ? 0.030 : 0.026;
      part(ow * 0.5, 0.0, z0 + fw + innerT * 0.4, ow - fw * 1.6, sashDepth, innerT, sashKey, 'clip');
      part(ow * 0.5, 0.0, z0 + zh - fw - innerT * 0.4, ow - fw * 1.6, sashDepth, innerT, sashKey, 'clip');
      part(fw + innerT * 0.4, 0.0, z0 + zh * 0.5, innerT, sashDepth, zh - fw * 1.8, sashKey, 'clip');
      part(ow - fw - innerT * 0.4, 0.0, z0 + zh * 0.5, innerT, sashDepth, zh - fw * 1.8, sashKey, 'clip');

      // 2. Signature Clean Panoramic Grid Mullions (4x2 on grand front 4.4–4.8 m, 3x2 on 2.0–3.8 m, 2x2 on medium!)
      const cols = w.cols || (grand ? (ow >= 3.9 ? 4 : ow >= 1.9 ? 3 : 2) : (ow >= 3.0 ? 4 : ow >= 0.85 ? 2 : 1));
      const mullW = widePan ? 0.044 : (grand ? 0.036 : 0.030);
      const mullD = sashDepth * 0.86;
      for (let i = 1; i < cols; i++) {
        const mx = (ow * i) / cols;
        // Center structural mullion on 4-bay wide panoramic windows is slightly bolder for architectural rhythm!
        const isCenter = cols === 4 && i === 2;
        part(mx, 0.0, z0 + zh * 0.5, isCenter ? mullW * 1.28 : mullW, isCenter ? mullD * 1.08 : mullD, zh - fw * 1.8, frameKey, 'clip');
        if (isVintage && isCenter) {
          part(mx, -mullD * 0.54 - 0.004, z0 + zh * 0.5, 0.010, 0.008, zh - fw * 2.2, 'brass', 'clip');
        }
      }

      if (grand) {
        const splitFrac = isVintage ? 0.67 : 0.62;
        const hz = z0 + zh * splitFrac;
        part(ow * 0.5, 0.0, hz, ow - fw * 1.6, mullD * 1.04, widePan ? 0.044 : 0.036, frameKey, 'clip');
        if (isVintage) {
          // Subtle brushed-brass transom inlay + slender lower muntin line for refined vintage-modern proportion
          part(ow * 0.5, -mullD * 0.52 - 0.004, hz, ow - fw * 2.0, 0.008, 0.010, 'brass', 'clip');
          part(ow * 0.5, mullD * 0.52 + 0.004, hz, ow - fw * 2.0, 0.008, 0.010, 'brass', 'clip');
          const lowHz = z0 + (hz - z0) * 0.48;
          part(ow * 0.5, 0.0, lowHz, ow - fw * 1.8, mullD * 0.58, 0.020, sashKey, 'clip');
        }
        // Tactile brushed-brass architectural vertical pull handles (paired on 4-bay panoramic windows!)
        const handleXs = cols === 4
          ? [ow * 0.5 - 0.055, ow * 0.5 + 0.055]
          : cols === 3
            ? [ow / 3.0 + 0.040, (2.0 * ow) / 3.0 - 0.040]
            : [ow * 0.5 - 0.036];
        const hzPull = z0 + Math.min(zh * 0.40, 0.96);
        for (const hx of handleXs) {
          for (const side of [-1, 1]) {
            part(hx, side * (mullD * 0.5 + 0.022), hzPull, 0.012, 0.014, 0.20, 'brass', 'clip');
            part(hx, side * (mullD * 0.5 + 0.010), hzPull + 0.072, 0.010, 0.022, 0.012, 'brass', 'clip');
            part(hx, side * (mullD * 0.5 + 0.010), hzPull - 0.072, 0.010, 0.022, 0.012, 'brass', 'clip');
          }
        }
      } else if (zh >= 1.15) {
        // Medium/ribbon kitchen & pantry windows: clean horizontal bar
        const hz = z0 + zh * 0.54;
        part(ow * 0.5, 0.0, hz, ow - fw * 1.6, mullD * 0.92, 0.034, frameKey, 'clip');
        if (isVintage) {
          part(ow * 0.5, -mullD * 0.46 - 0.004, hz, ow - fw * 2.0, 0.007, 0.008, 'brass', 'clip');
        }
      }

      // 3. Crystal-Clear Low-Iron Glass (or Frosted Privacy Glass for bathrooms)
      part(ow * 0.5, 0.0, z0 + zh * 0.5, ow - fw * 1.8, 0.012, zh - fw * 1.8, w.wet ? 'frosted' : 'glass', 'opening');

      // 4. Crisp Minimalist Honed White-Stone Exterior Drip Sill + Interior Ledge
      const sillProj = widePan ? (isVintage ? 0.105 : 0.082) : (isVintage ? 0.088 : 0.064);
      const sillExtra = widePan ? 0.14 : (isVintage ? 0.11 : 0.08);
      part(ow * 0.5, -tHalf - sillProj * 0.5 + 0.008, z0 - 0.022, ow + sillExtra, sillProj + 0.018, 0.044, sillKey, 'clip');
      part(ow * 0.5, tHalf - 0.022, z0 - 0.015, ow + 0.06, 0.090, 0.030, sillKey, 'clip');

      // 5. Sleek Modern Vintage Eyebrow Hood (Vintage Blue mode ONLY — clean continuous shadow brow!)
      if (isVintage && w.openAir) {
        const browProj = widePan ? 0.24 : (grand ? 0.19 : 0.14);
        const browW = ow + (widePan ? 0.24 : 0.18);
        const browZ = z0 + zh + 0.044;
        part(ow * 0.5, -tHalf - browProj * 0.5 + 0.008, browZ + 0.022, browW, browProj + 0.016, 0.046, 'warmLimestone', 'overhead');
        part(ow * 0.5, -tHalf - browProj * 0.48, browZ - 0.008, browW - 0.06, browProj * 0.84, 0.014, 'soffitTeak', 'overhead');
        part(ow * 0.5, -tHalf - browProj - 0.002, browZ + 0.040, browW + 0.02, 0.018, 0.014, frameKey, 'overhead');
      }
    }

    return batch.buildGroup(`bp2-window-theme-${mode}`, (mk) => this.materials[mk], this.geometries);
  }

  _syncGlazedDoorLeafMaterials(mode) {
    const items = this.viewer.openings?.items || [];
    const targetMat = mode === 'tirumala-blue'
      ? this.materials.tirumalaFrame
      : mode === 'vintage-blue'
        ? this.materials.vintageFrame
        : null;

    for (const item of items) {
      const baseId = (item.id || '').split('/')[0];
      if (!this.glazedIds.has(baseId)) continue;
      for (const part of item.parts || []) {
        part.group?.traverse((obj) => {
          if (!obj.isMesh) return;
          const b = obj.userData?.bucket;
          if (!b || b.material !== 'hb-steel-window') return;
          if (!this._origDoorMats.has(obj)) this._origDoorMats.set(obj, obj.material);
          obj.material = targetMat || this._origDoorMats.get(obj);
        });
      }
    }
  }

  // Re-bind live curtain materials whenever Interior Themes change (Peacock / Monsoon / Rose)!
  syncLiveMaterials() {
    if (!this.viewer.materials?.get) return;
    const map = new Map();
    for (const g of this.viewer.data?.finishOptions || []) {
      const choice = this.viewer.finishChoices?.[g.id] ?? g.default;
      const opt = g.options?.find((o) => o.id === choice);
      for (const [src, dst] of Object.entries(opt?.materialMap || {})) map.set(src, dst);
    }
    for (const mesh of this.liveCurMeshes) {
      const key = mesh.userData?.liveCurtainKey;
      if (key) mesh.material = this.viewer.materials.get(map.get(key) || key);
    }
  }

  setStyle(styleId) {
    if (!WINDOW_STYLES.some((s) => s.id === styleId)) return false;
    this.style = styleId;
    const isHeritage = styleId === 'heritage';

    // 1. Toggle heritage window frames + old multi-bay wall middle bands + old drapes/sconces/coolers
    if (this.viewer.heritageWindowsGroup) {
      this.viewer.heritageWindowsGroup.visible = isHeritage;
    }

    // 2. Toggle panoramic replacement wall piers, clipped live room paint, wide drapes & 3 front sconces
    if (this.panoramicWallsGroup) {
      this.panoramicWallsGroup.visible = !isHeritage;
      if (!isHeritage) this.syncLiveMaterials();
    }

    // 3. Toggle moving window leaves in OpeningController (keep glazed terrace doors openable & recolored!)
    const items = this.viewer.openings?.items || [];
    for (const item of items) {
      if (!this.windowIds.has(item.id)) continue;
      for (const part of item.parts || []) {
        if (part.group) part.group.visible = isHeritage;
      }
    }
    this._syncGlazedDoorLeafMaterials(styleId);

    // 4. Show active procedural panoramic blue window theme group
    for (const [id, grp] of Object.entries(this.themeGroups)) {
      grp.visible = id === styleId;
    }

    this.applyVisibility(this._cutState.cut, this._cutState.floor);
    this.viewer.clearProbes?.();
    if (this.viewer.renderer?.shadowMap) this.viewer.renderer.shadowMap.needsUpdate = true;
    this.viewer.dirty = true;
    this.onChange?.(styleId);
    return true;
  }

  cycleStyle() {
    const idx = WINDOW_STYLES.findIndex((s) => s.id === this.style);
    const next = WINDOW_STYLES[(idx + 1) % WINDOW_STYLES.length].id;
    return this.setStyle(next) ? next : this.style;
  }

  applyVisibility(cut, floor) {
    this._cutState = { cut: Boolean(cut), floor: floor ?? 0 };
    const groups = [this.themeGroups[this.style], this.style !== 'heritage' ? this.panoramicWallsGroup : null];
    for (const grp of groups) {
      if (!grp) continue;
      grp.traverse((obj) => {
        if (!obj.isMesh) return;
        if (!cut) {
          obj.visible = true;
        } else {
          const wf = obj.userData.winFloor ?? 0;
          const cls = obj.userData.winCls;
          obj.visible = wf <= floor && cls !== 'overhead' && cls !== 'opening';
        }
      });
    }
  }

  dispose() {
    this._syncGlazedDoorLeafMaterials('heritage');
    this._origDoorMats.clear();
    if (this.viewer.heritageWindowsGroup) this.viewer.heritageWindowsGroup.visible = true;
    for (const item of this.viewer.openings?.items || []) {
      if (!this.windowIds.has(item.id)) continue;
      for (const part of item.parts || []) {
        if (part.group) part.group.visible = true;
      }
    }
    this.panoramicWallsGroup?.removeFromParent();
    for (const grp of Object.values(this.themeGroups)) grp.removeFromParent();
    for (const g of this.geometries) g.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
    this.themeGroups = {};
    this.panoramicWallsGroup = null;
    this.liveCurMeshes = [];
    this.geometries = [];
    this.materials = {};
  }
}
