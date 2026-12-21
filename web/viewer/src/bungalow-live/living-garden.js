// Lightweight living garden simulation for Bungalow Part 2 ONLY:
//   - Activates traveling wind-gust fronts & tall-tree cantilever sway (ffRealWind = 1)
//   - Syncs physical grass parting (ffActorPos) with walker & vehicle
//   - Delicate fluttering garden butterflies above rose bed, flowing grass meadow, lawn & Tulsi court
//   - Gently drifting sunlit canopy leaves descending from the mango, neem & ashoka trees
//   - Serene distant soaring birds gliding high across the warm sky
import * as THREE from 'three';

function makeWingGeo(span, chord, dir) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(dir * span * 0.45, chord * 0.65, dir * span * 1.02, chord * 0.52, dir * span * 0.94, chord * 0.05);
  s.bezierCurveTo(dir * span * 0.88, -chord * 0.20, dir * span * 0.72, -chord * 0.56, dir * span * 0.40, -chord * 0.46);
  s.bezierCurveTo(dir * span * 0.16, -chord * 0.36, dir * span * 0.05, -chord * 0.12, 0, 0);
  const g = new THREE.ShapeGeometry(s, 6);
  g.rotateX(-Math.PI / 2);
  return g;
}

export class LivingGardenAmbience {
  constructor(viewer) {
    this.viewer = viewer;
    this.group = new THREE.Group();
    this.group.name = 'bp2-living-garden';
    this.geometries = [];
    this.materials = [];
    this.butterflies = [];
    this.leaves = [];
    this.birds = [];
    this._dummy = new THREE.Object3D();

    // Activate realistic traveling wind-gust fronts on trees, shrubs & flowing grass!
    const vu = viewer.vegetation?.uniforms;
    if (vu?.ffRealWind) {
      vu.ffRealWind.value = 1.0;
      vu.ffWind.value = 1.15;
    }

    this._buildButterflies();
    this._buildDriftingLeaves();
    this._buildDistantBirds();
    viewer.root.add(this.group);
  }

  _buildButterflies() {
    const leftGeo = makeWingGeo(0.052, 0.044, -1);
    const rightGeo = makeWingGeo(0.052, 0.044, 1);
    const bodyGeo = new THREE.CylinderGeometry(0.003, 0.0025, 0.028, 6);
    bodyGeo.rotateX(Math.PI / 2);
    this.geometries.push(leftGeo, rightGeo, bodyGeo);

    const bodyMat = new THREE.MeshStandardMaterial({ color: '#241c17', roughness: 0.8 });
    const palette = [
      new THREE.MeshStandardMaterial({ color: '#e68c2e', roughness: 0.55, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: '#f4e3a4', roughness: 0.52, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: '#e8b44c', roughness: 0.52, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: '#f7f2dc', roughness: 0.50, side: THREE.DoubleSide }),
    ];
    this.materials.push(bodyMat, ...palette);

    // Three.js coords: (planX, planZ, -planY)
    const anchors = [
      { cx: 0.10, cy: 0.35, cz: 6.80, rx: 1.45, rz: 2.30, speed: 0.52, phase: 0.4, mat: 0 },   // Front rose bed
      { cx: -2.60, cy: 0.25, cz: -1.30, rx: 1.75, rz: 1.85, speed: 0.46, phase: 2.1, mat: 1 }, // Flowing west meadow
      { cx: -2.40, cy: 0.30, cz: -5.40, rx: 1.55, rz: 1.40, speed: 0.42, phase: 3.9, mat: 2 }, // Tirumala lotus court
      { cx: 11.20, cy: 0.32, cz: 6.40, rx: 2.80, rz: 2.10, speed: 0.48, phase: 1.3, mat: 3 },  // Front lawn
      { cx: 8.95, cy: 0.40, cz: -21.20, rx: 1.65, rz: 1.55, speed: 0.44, phase: 5.0, mat: 0 }, // Rear Tulsi court
      { cx: 13.40, cy: 0.22, cz: 1.15, rx: 2.60, rz: 0.65, speed: 0.50, phase: 2.8, mat: 1 },  // Front facade flowers
    ];

    for (const a of anchors) {
      const root = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const wingL = new THREE.Mesh(leftGeo, palette[a.mat]);
      const wingR = new THREE.Mesh(rightGeo, palette[a.mat]);
      root.add(body, wingL, wingR);
      this.group.add(root);
      this.butterflies.push({ ...a, root, wingL, wingR, prevX: a.cx, prevZ: a.cz });
    }
  }

  _buildDriftingLeaves() {
    const s = new THREE.Shape();
    s.moveTo(0, -0.045);
    s.quadraticCurveTo(0.026, 0, 0, 0.048);
    s.quadraticCurveTo(-0.026, 0, 0, -0.045);
    const geo = new THREE.ShapeGeometry(s, 5);
    this.geometries.push(geo);

    const mat = new THREE.MeshStandardMaterial({
      color: '#d9c46c',
      roughness: 0.68,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.materials.push(mat);

    // Tree canopy spawn anchors in Three.js coords: mango, front neem, ashoka, rear neem, rear mango
    const canopies = [
      { x: -5.69, y: 4.8, z: -6.90, r: 2.4 },
      { x: 19.03, y: 6.0, z: 9.19, r: 2.8 },
      { x: 4.34, y: 5.4, z: 12.84, r: 1.1 },
      { x: 3.80, y: 5.2, z: -23.38, r: 2.2 },
      { x: 20.03, y: 5.4, z: -23.28, r: 2.4 },
    ];

    const count = 26;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    const col = new THREE.Color();
    const leafColors = ['#c9b95a', '#9eb556', '#d8a852', '#89a44b', '#e6c97a'];

    for (let i = 0; i < count; i++) {
      const c = canopies[i % canopies.length];
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = ((i * 37) % 100) / 100 * c.r;
      const cycle = 7.5 + ((i * 19) % 55) * 0.1;
      const phase = ((i * 53) % 100) / 100 * cycle;
      this.leaves.push({
        x0: c.x + Math.cos(ang) * rad,
        y0: c.y + (((i * 13) % 10) - 5) * 0.14,
        z0: c.z + Math.sin(ang) * rad,
        cycle,
        phase,
        drift: 0.55 + ((i * 17) % 10) * 0.06,
        flutter: 2.2 + ((i * 23) % 10) * 0.25,
        scale: 0.72 + ((i * 11) % 10) * 0.055,
      });
      col.set(leafColors[i % leafColors.length]);
      mesh.setColorAt(i, col);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.leafMesh = mesh;
    this.group.add(mesh);
  }

  _buildDistantBirds() {
    const lw = makeWingGeo(0.46, 0.18, -1);
    const rw = makeWingGeo(0.46, 0.18, 1);
    const body = new THREE.ConeGeometry(0.055, 0.34, 6);
    body.rotateX(Math.PI / 2);
    this.geometries.push(lw, rw, body);

    const mat = new THREE.MeshStandardMaterial({ color: '#3b3733', roughness: 0.85, side: THREE.DoubleSide });
    this.materials.push(mat);

    const orbits = [
      { cx: 8, cy: 21.5, cz: -6, rx: 32, rz: 24, speed: 0.11, phase: 0.2, flapPhase: 0.0 },
      { cx: 12, cy: 23.2, cz: -10, rx: 35, rz: 26, speed: 0.105, phase: 0.42, flapPhase: 1.9 },
      { cx: 4, cy: 25.0, cz: -2, rx: 40, rz: 30, speed: 0.09, phase: 3.1, flapPhase: 3.4 },
    ];
    for (const o of orbits) {
      const root = new THREE.Group();
      const b = new THREE.Mesh(body, mat);
      const wingL = new THREE.Mesh(lw, mat);
      const wingR = new THREE.Mesh(rw, mat);
      root.add(b, wingL, wingR);
      this.group.add(root);
      this.birds.push({ ...o, root, wingL, wingR });
    }
  }

  update(dt, time, actorPos = null) {
    // 1. Dynamic realistic afternoon breeze & traveling wind-gust fronts!
    const vu = this.viewer.vegetation?.uniforms;
    const windAngle = 0.56 + Math.sin(time * 0.055) * 0.38;
    const wx = Math.cos(windAngle);
    const wz = Math.sin(windAngle);
    const breeze = 1.08 + Math.sin(time * 0.27) * 0.26 + Math.sin(time * 0.63 + 1.4) * 0.16;
    if (vu) {
      if (vu.ffRealWind) vu.ffRealWind.value = 1.0;
      if (vu.ffWind) vu.ffWind.value = breeze;
      if (vu.ffWindDir) vu.ffWindDir.value.set(wx, wz);
      if (vu.ffActorPos) {
        if (actorPos) vu.ffActorPos.value.set(actorPos.x, actorPos.y, actorPos.z, 0.85);
        else vu.ffActorPos.value.set(0, -999, 0, 0);
      }
    }

    // 2. Fluttering garden butterflies
    for (const bf of this.butterflies) {
      const u = time * bf.speed + bf.phase;
      const x = bf.cx + Math.sin(u) * bf.rx + Math.sin(u * 2.3) * 0.22;
      const z = bf.cz + Math.sin(u * 0.72 + 1.1) * bf.rz + Math.cos(u * 1.9) * 0.18;
      const y = bf.cy + Math.sin(u * 2.9 + bf.phase) * 0.16 + Math.cos(u * 1.4) * 0.08;
      const dx = x - bf.prevX;
      const dz = z - bf.prevZ;
      if (dx * dx + dz * dz > 1e-8) {
        bf.root.rotation.y = Math.atan2(dx, dz);
      }
      bf.prevX = x;
      bf.prevZ = z;
      bf.root.position.set(x, y, z);
      const flap = Math.sin(time * 17.5 + bf.phase * 4.0) * 0.85 + 0.18;
      bf.wingL.rotation.z = -flap;
      bf.wingR.rotation.z = flap;
    }

    // 3. Drifting sunlit canopy leaves
    const d = this._dummy;
    for (let i = 0; i < this.leaves.length; i++) {
      const lf = this.leaves[i];
      const frac = ((time + lf.phase) % lf.cycle) / lf.cycle;
      const fallY = lf.y0 - frac * (lf.y0 + 0.56);
      const swayX = Math.sin(time * lf.flutter + i) * 0.42 + wx * frac * lf.drift * 3.4;
      const swayZ = Math.cos(time * lf.flutter * 0.85 + i * 1.7) * 0.38 + wz * frac * lf.drift * 3.4;
      d.position.set(lf.x0 + swayX, Math.max(-0.57, fallY), lf.z0 + swayZ);
      d.rotation.set(
        Math.sin(time * lf.flutter + i) * 1.1,
        time * 1.3 + i,
        Math.cos(time * lf.flutter * 0.9 + i) * 1.2,
      );
      const fade = frac < 0.08 ? frac / 0.08 : frac > 0.90 ? (1 - frac) / 0.10 : 1;
      const sc = lf.scale * Math.max(0.01, fade);
      d.scale.set(sc, sc, sc);
      d.updateMatrix();
      this.leafMesh.setMatrixAt(i, d.matrix);
    }
    this.leafMesh.instanceMatrix.needsUpdate = true;

    // 4. Distant soaring sky birds
    for (const bd of this.birds) {
      const a = time * bd.speed + bd.phase;
      const x = bd.cx + Math.cos(a) * bd.rx;
      const z = bd.cz + Math.sin(a) * bd.rz;
      const y = bd.cy + Math.sin(a * 2.0 + bd.flapPhase) * 0.95;
      const vx = -Math.sin(a) * bd.rx;
      const vz = Math.cos(a) * bd.rz;
      bd.root.position.set(x, y, z);
      bd.root.rotation.set(0, Math.atan2(vx, vz), Math.sin(a) * 0.14);
      // Graceful glide interspersed with gentle wingbeats
      const glideWave = Math.sin(time * 0.55 + bd.flapPhase);
      const flap = glideWave > 0.35 ? Math.sin(time * 6.8 + bd.flapPhase) * 0.48 : 0.08;
      bd.wingL.rotation.z = -flap;
      bd.wingR.rotation.z = flap;
    }
  }

  dispose() {
    const vu = this.viewer.vegetation?.uniforms;
    if (vu) {
      if (vu.ffRealWind) vu.ffRealWind.value = 0;
      if (vu.ffWind) vu.ffWind.value = 1;
      if (vu.ffActorPos) vu.ffActorPos.value.set(0, -999, 0, 0);
    }
    this.group.removeFromParent();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
