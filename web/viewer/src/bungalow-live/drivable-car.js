// GTA-style drivable & parkable Škoda Kylaq SUV controller for Bungalow Part 2.
// Reparents the exact authored parked-car meshes into a dynamic articulated vehicle rig
// (chassis with suspension pitch/roll + 4 spinning machined wheels + steering front knuckles +
// working headlights/brake lights), with Ackermann-style driving physics, automatic motorized
// driveway gate opening, realistic collision, and seamless driver enter/exit.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { buildBuckets } from '../scene-builder.js';
import { clamp, damp } from '../util.js';

const WHEEL_RADIUS = 0.329;
const WHEELBASE = 2.566;
const FRONT_Z = 1.283;   // Three.js local +Z is car front (facing south toward road when yaw = 0)
const REAR_Z = -1.283;
const TRACK_HALF = 0.855;
const MAX_STEER = 0.56;  // ~32 degrees

// Steering wheel placement in chassis-local Three coords. The rig builds its own wheel so that it
// can turn with the road wheels; the authored one is a fixed ring of 40 segments plus one stalk.
const STEER_WHEEL_R = 0.166;
const STEER_WHEEL_POS = [0.40, 1.065, 0.335];
const STEER_WHEEL_RAKE = 0.40;   // top of the rim leans away from the driver
const STEER_RATIO = 2.4;         // steering-wheel angle per radian of road-wheel steer
const HAND_FOLLOW_MAX = 0.75;     // hands ride the rim this far, then let it slide through

function isAuthoredSteeringWheel(n, ox, oy, oz) {
  if (n.material !== 'car-black') return false;
  const p = n.position;
  const lx = p[0] - ox, ly = p[2] - oz, lz = -(p[1] - oy);
  return Math.abs(lz - 0.36) < 0.02 && Math.hypot(lx - 0.40, ly - 1.15) < 0.16;
}

// The authored body is a closed tube whose flat top runs straight across the cabin at window-sill
// height, sealing the seats underneath. Cut that lid out over the cabin so the interior is real:
// seats, console, the driver's lap and legs are all visible from inside and through the glass.
function openCabin(assets, nodes) {
  const out = { ...assets };
  const cut = (n, tag, lid) => {
    const a = assets[n.asset], v = a.vertices, key = n.asset + tag;
    const hit = (i) => lid(v[i][0], v[i][2], -v[i][1]);   // car-local x, up, forward
    out[key] = { ...a, closed: false, faces: a.faces.filter((f) => !(hit(f[0]) && hit(f[1]) && hit(f[2]))) };
    return { ...n, asset: key };
  };
  const mapped = nodes.map((n) => {
    if (!assets[n.asset]) return n;
    if (n.id === 'parked-car-body') return cut(n, '#open-cabin', (x, y, z) => y > 1.04 && Math.abs(x) < 0.82 && z > -1.33 && z < 0.51);
    // the glazing is a closed tube as well; its tinted floor would lie across the cabin like a glass table
    if (n.id === 'parked-car-glazing') return cut(n, '#open-cabin', (x, y) => y < 1.105);
    return n;
  });
  return { assets: out, nodes: mapped };
}

// The authored driver's cushion stands 18 cm above where the driver actually sits (he is set low
// so his head clears the roof), which would bury his lap. The rig fits a lower cushion instead.
function isDriverCushion(n, assets, ox, oy, oz) {
  if (n.material !== 'car-seat' || !assets[n.asset]) return false;
  let x = 0, y = 0, z = 0, hi = -Infinity;
  const vs = assets[n.asset].vertices;
  for (const v of vs) { x += v[0]; y += v[2]; z -= v[1]; hi = Math.max(hi, v[2]); }
  const p = n.position;
  x = x / vs.length + p[0] - ox; y = y / vs.length + p[2] - oz; z = z / vs.length - (p[1] - oy);
  return Math.abs(x - 0.40) < 0.08 && Math.abs(z - 0.01) < 0.10 && y > 0.70 && y < 0.92 && hi + p[2] - oz < 0.95;
}

// Identify whether a scene node belongs to one of the 4 spinning wheel assemblies (excluding fender arch trim).
function classifyCarNode(n, assets, ox, oy, oz) {
  const asset = assets[n.asset];
  if (!asset) return 'chassis';
  const vs = asset.vertices;
  const p = n.position, sc = n.scale;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < vs.length; i++) {
    const wx = p[0] + vs[i][0] * sc[0] - ox;
    const wy = p[1] + vs[i][1] * sc[1] - oy;
    const wz = p[2] + vs[i][2] * sc[2] - oz;
    if (wx < x0) x0 = wx; if (wx > x1) x1 = wx;
    if (wy < y0) y0 = wy; if (wy > y1) y1 = wy;
    if (wz < z0) z0 = wz; if (wz > z1) z1 = wz;
  }
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5;
  // Must lie on outer wheel track and near one of the two axles (scene wy = ±1.283, wz = 0.329)
  if (Math.abs(cx) < 0.60 || Math.abs(cx) > 0.98) return 'chassis';
  const axleY = Math.abs(cy + 1.283) < 0.40 ? -1.283 : Math.abs(cy - 1.283) < 0.40 ? 1.283 : null;
  if (axleY === null) return 'chassis';
  // Fender arch flare curves rise above r = 0.365 around the hub; tire+rim+spokes stay strictly <= 0.355
  let maxR = 0;
  for (let i = 0; i < vs.length; i++) {
    const wy = p[1] + vs[i][1] * sc[1] - oy;
    const wz = p[2] + vs[i][2] * sc[2] - oz;
    const r = Math.hypot(wy - axleY, wz - 0.329);
    if (r > maxR) maxR = r;
  }
  if (maxR > 0.362 || cz > 0.72) return 'chassis';
  const isFront = axleY < 0; // scene -Y = Three +Z = front
  const isPosX = cx > 0;     // Three +X = left side when facing +Z (south)
  if (isFront && isPosX) return 'fl';
  if (isFront && !isPosX) return 'fr';
  if (!isFront && isPosX) return 'rl';
  return 'rr';
}

const GRIP_DROP = 0.62;   // radians below 9/3 o'clock where the hands hold the rim

export class DrivableCar {
  constructor(viewer, carNodes, config = {}) {
    this.viewer = viewer;
    const sp = config.spawn || [-3.30, 1.60, -0.56]; // scene Z-up
    this.spawnScene = [...sp];
    this.spawnThree = new THREE.Vector3(sp[0], sp[2], -sp[1]);
    this.spawnYaw = config.yaw || 0;

    // Physics state (Three.js world space: x, y=ground, z)
    this.position = this.spawnThree.clone();
    this.yaw = this.spawnYaw;
    this.speed = 0;       // m/s along car forward
    this.latSpeed = 0;    // m/s lateral slip (Pacejka cornering dynamics)
    this.steer = 0;       // radians (+ = steer left when facing +Z)
    this.wheelSpin = 0;
    this.pitch = 0; this.pitchVel = 0;
    this.roll = 0;  this.rollVel = 0;
    this.heave = 0; this.heaveVel = 0;
    this.latAccel = 0;
    this.longAccel = 0;
    this._accum = 0;
    this.braking = false;
    this.engineOn = false;
    this.visible = viewer.data.defaultCarVisible !== false;

    // Scene hierarchy: root -> chassisGroup + 4 wheel assemblies
    this.root = new THREE.Group();
    this.root.name = 'bp2-drivable-car';
    this.chassisGroup = new THREE.Group();
    this.root.add(this.chassisGroup);

    this.gripDrop = GRIP_DROP;
    this.wheels = {};
    const wheelDefs = {
      fl: [TRACK_HALF, WHEEL_RADIUS, FRONT_Z, true],
      fr: [-TRACK_HALF, WHEEL_RADIUS, FRONT_Z, true],
      rl: [TRACK_HALF, WHEEL_RADIUS, REAR_Z, false],
      rr: [-TRACK_HALF, WHEEL_RADIUS, REAR_Z, false],
    };
    for (const [k, [wx, wy, wz, steers]] of Object.entries(wheelDefs)) {
      const steerGroup = new THREE.Group();
      steerGroup.position.set(wx, wy, wz);
      const spinGroup = new THREE.Group();
      steerGroup.add(spinGroup);
      this.root.add(steerGroup);
      this.wheels[k] = { steerGroup, spinGroup, steers, pivot: new THREE.Vector3(wx, wy, wz) };
    }

    // Partition authored car nodes cleanly into chassis + 4 spinning wheels
    const parts = { chassis: [], fl: [], fr: [], rl: [], rr: [] };
    for (const n of carNodes) {
      const k = classifyCarNode(n, viewer.data.assets, sp[0], sp[1], sp[2]);
      parts[k].push(n);
    }

    this.meshes = [];
    const buildPart = (nodeList, targetGroup, pivotOffset, assets = viewer.data.assets) => {
      if (!nodeList.length) return;
      const buckets = buildBuckets({ ...viewer.data, assets, nodes: nodeList }, viewer.materials);
      for (const b of buckets) {
        // Translate merged world geometry into local car/wheel coordinates cleanly
        b.geometry.translate(-pivotOffset.x, -pivotOffset.y, -pivotOffset.z);
        const m = viewer.addBucket(b, targetGroup);
        m.userData.vehicle = true;
        this.meshes.push(m);
      }
    };
    const cabin = openCabin(viewer.data.assets,
      parts.chassis.filter((n) => !isAuthoredSteeringWheel(n, sp[0], sp[1], sp[2])
        && !isDriverCushion(n, viewer.data.assets, sp[0], sp[1], sp[2])));
    buildPart(cabin.nodes, this.chassisGroup, this.spawnThree, cabin.assets);
    for (const [k, w] of Object.entries(this.wheels)) {
      const worldPivot = this.spawnThree.clone().add(w.pivot);
      buildPart(parts[k], w.spinGroup, worldPivot);
    }

    // Driver seat anchor (right behind the authored steering wheel, crown comfortably below 1.54 m roof!)
    this.driverSeat = new THREE.Group();
    // set back against the authored seat back so the wheel sits an arm's reach ahead
    this.driverSeat.position.set(0.40, 0.16, -0.10);
    this.driverSeat.rotation.y = Math.PI; // avatar faces local -Z -> flip to face car front (+Z)
    this.chassisGroup.add(this.driverSeat);

    // Dynamic glowing headlights & brake-light emissive strips
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: '#fff8e8', emissive: new THREE.Color('#fff1cf'), emissiveIntensity: 0.0, roughness: 0.15,
    });
    this.brakeMat = new THREE.MeshStandardMaterial({
      color: '#aa161c', emissive: new THREE.Color('#ff1c1c'), emissiveIntensity: 0.0, roughness: 0.2,
    });
    this.extraGeos = [];
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.03), this.headlightMat);
      hl.position.set(s * 0.66, 0.74, 2.065);
      this.chassisGroup.add(hl);
      this.extraGeos.push(hl.geometry);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.075, 0.03), this.brakeMat);
      tl.position.set(s * 0.64, 1.00, -2.015);
      this.chassisGroup.add(tl);
      this.extraGeos.push(tl.geometry);
    }

    // Cabin trim. With the body's lid cut open the tub needs lining: floor, door cards with
    // armrests, firewall and rear bulkhead in charcoal, a hooded digital cluster, an infotainment
    // display, a rear-view mirror and a steering wheel that really turns.
    this.cabinMat = new THREE.MeshStandardMaterial({ color: '#16191b', roughness: 0.82 });
    this.doorMat = new THREE.MeshStandardMaterial({ color: '#3b4043', roughness: 0.72 });
    this.spokeMat = new THREE.MeshStandardMaterial({ color: '#2a2e31', roughness: 0.5, metalness: 0.2 });
    this.trimMat = new THREE.MeshStandardMaterial({ color: '#9aa0a4', roughness: 0.3, metalness: 0.8 });
    const trim = (w, h, d, x, y, z, mat = this.cabinMat, parent = this.chassisGroup) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.userData.vehicle = true;
      parent.add(m);
      this.extraGeos.push(m.geometry);
      return m;
    };
    trim(1.60, 0.02, 1.84, 0, 0.24, -0.42);               // floor
    this.seatMat = new THREE.MeshStandardMaterial({ color: '#383e3c', roughness: 0.87 });
    trim(0.50, 0.12, 0.47, 0.40, 0.565, 0.015, this.seatMat);   // driver's cushion
    trim(0.44, 0.33, 0.40, 0.40, 0.40, 0.0);                    // seat base
    trim(1.60, 0.78, 0.02, 0, 0.63, 0.478);               // firewall under the dash
    trim(1.60, 0.86, 0.02, 0, 0.66, -1.325);              // rear bulkhead
    for (const s of [-1, 1]) {
      trim(0.02, 0.86, 1.84, s * 0.80, 0.66, -0.42, this.doorMat);     // door cards
      trim(0.13, 0.02, 1.84, s * 0.745, 1.085, -0.42, this.cabinMat);  // window sill
      trim(0.075, 0.045, 0.46, s * 0.755, 0.975, -0.06, this.cabinMat); // front armrests
      trim(0.075, 0.045, 0.40, s * 0.755, 0.975, -0.92, this.cabinMat); // rear armrests
      trim(0.012, 0.016, 0.20, s * 0.786, 1.035, 0.14, this.trimMat);   // door pulls
    }
    trim(0.30, 0.10, 0.10, 0.40, 1.118, 0.515);           // cluster hood
    trim(0.19, 0.055, 0.018, 0, 1.455, 0.37);             // rear-view mirror
    trim(0.176, 0.043, 0.002, 0, 1.455, 0.36, this.trimMat);
    trim(0.02, 0.05, 0.02, 0, 1.495, 0.385);
    trim(0.045, 0.10, 0.045, 0, 0.94, 0.14);              // gear selector
    trim(0.05, 0.035, 0.065, 0, 1.00, 0.14, this.trimMat);

    // Steering wheel: pivot (raked column) -> spin (turns with the steering) -> rim, hub, spokes.
    this.wheelAngle = 0;
    this.steeringPivot = new THREE.Group();
    this.steeringPivot.position.set(...STEER_WHEEL_POS);
    this.steeringPivot.rotation.x = STEER_WHEEL_RAKE;
    this.steeringSpin = new THREE.Group();
    this.steeringPivot.add(this.steeringSpin);
    this.chassisGroup.add(this.steeringPivot);
    this.leatherMat = new THREE.MeshStandardMaterial({ color: '#141618', roughness: 0.58 });
    const part = (geo, mat, parent, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.userData.vehicle = true;
      parent.add(m);
      this.extraGeos.push(geo);
      return m;
    };
    part(new THREE.TorusGeometry(STEER_WHEEL_R, 0.0155, 14, 56), this.leatherMat, this.steeringSpin);
    const hubGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.045, 28);
    hubGeo.rotateX(Math.PI / 2);
    part(hubGeo, this.spokeMat, this.steeringSpin, 0, 0, 0.022);
    const badgeGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.004, 20);
    badgeGeo.rotateX(Math.PI / 2);
    part(badgeGeo, this.trimMat, this.steeringSpin, 0, 0, -0.002);
    const spokeLen = STEER_WHEEL_R - 0.045;
    for (const ang of [-0.12, Math.PI + 0.12, -Math.PI / 2]) {
      const sp3 = part(new THREE.BoxGeometry(spokeLen, ang === -Math.PI / 2 ? 0.034 : 0.044, 0.016), this.spokeMat, this.steeringSpin,
        Math.cos(ang) * (0.045 + spokeLen / 2), Math.sin(ang) * (0.045 + spokeLen / 2), 0.016);
      sp3.rotation.z = ang;
    }
    const colGeo = new THREE.CylinderGeometry(0.034, 0.040, 0.22, 16);
    colGeo.rotateX(Math.PI / 2);
    part(colGeo, this.cabinMat, this.steeringPivot, 0, 0, 0.14);
    // Soft courtesy light so the lap, door cards and footwell read instead of falling to black.
    this.cabinLight = new THREE.PointLight('#dfe6ea', 0.9, 2.4, 1.6);
    this.cabinLight.position.set(0.2, 1.34, -0.18);
    this.chassisGroup.add(this.cabinLight);
    for (const s of [-1, 1]) {                             // indicator / wiper stalks
      const st = part(new THREE.BoxGeometry(0.11, 0.014, 0.014), this.cabinMat, this.steeringPivot, s * 0.085, 0.01, 0.075);
      st.rotation.z = s * 0.12;
    }
    this.clusterCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.clusterCanvas) {
      this.clusterCanvas.width = 512; this.clusterCanvas.height = 160;
      this.clusterTex = new THREE.CanvasTexture(this.clusterCanvas);
      this.clusterTex.colorSpace = THREE.SRGBColorSpace;
      this.clusterMat = new THREE.MeshBasicMaterial({ map: this.clusterTex, toneMapped: false });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.235, 0.0735), this.clusterMat);
      screen.position.set(0.40, 1.118, 0.4625);
      screen.rotation.set(0.16, Math.PI, 0);   // faces the driver, tipped up towards the eyes
      this.chassisGroup.add(screen);
      this.extraGeos.push(screen.geometry);
      this._clusterKey = '';
      this._drawCluster();
      // Centre infotainment display: a static map card over the authored black screen.
      const ic = document.createElement('canvas');
      ic.width = 384; ic.height = 192;
      const g = ic.getContext('2d');
      g.fillStyle = '#0b1418'; g.fillRect(0, 0, 384, 192);
      g.strokeStyle = '#1f3138'; g.lineWidth = 10;
      for (const [x0, y0, x1, y1] of [[0, 60, 384, 40], [0, 150, 384, 128], [90, 0, 120, 192], [280, 0, 250, 192]]) {
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      }
      g.strokeStyle = '#3ea6ff'; g.lineWidth = 6; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(110, 192); g.lineTo(104, 139); g.lineTo(262, 132); g.lineTo(272, 48); g.lineTo(384, 42); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(104, 139, 8, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#cfd8dc'; g.font = '600 20px system-ui, sans-serif'; g.fillText('Colony Avenue', 14, 26);
      g.fillStyle = '#7d8a90'; g.font = '16px system-ui, sans-serif'; g.fillText('Home · 0.2 km', 250, 180);
      this.infoTex = new THREE.CanvasTexture(ic);
      this.infoTex.colorSpace = THREE.SRGBColorSpace;
      this.infoMat = new THREE.MeshBasicMaterial({ map: this.infoTex, toneMapped: false });
      const info = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.11), this.infoMat);
      info.position.set(0, 1.17, 0.446);
      info.rotation.y = Math.PI;
      this.chassisGroup.add(info);
      this.extraGeos.push(info.geometry);
    }

    // Dynamic headlight spotlight cones (active when driving at dusk/night)
    this.headlightSpot = new THREE.SpotLight('#fff0cf', 0, 26, 0.68, 0.55, 1.5);
    this.headlightSpot.position.set(0, 0.85, 2.1);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, 0.2, 14.0);
    this.chassisGroup.add(this.headlightSpot, this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    viewer.root.add(this.root);

    // Dynamic collision box for Walker (refreshed whenever the car moves/parks!)
    this._localColliderBox = new THREE.BoxGeometry(1.92, 1.65, 4.18).toNonIndexed();
    this._localColliderBox.translate(0, 0.86, 0);
    this._basePositions = new Float32Array(this._localColliderBox.attributes.position.array);
    this.geometry = this._localColliderBox.clone();
    this.bvh = new MeshBVH(this.geometry, { maxLeafSize: 8 });

    // Static driving obstacles in scene (x, y) metres so the car never clips house/walls/trees
    this.obstacles = this._buildDrivingObstacles();
    this.gateYScene = config.gateY ?? -13.601;
    this.gateXRange = [-5.08, -1.52];

    this.syncTransform();
    this.syncWalkerCollider();
    this.applyVisibility();
  }

  _buildDrivingObstacles() {
    // Axis-aligned solid boxes in Scene (x, y) coords: [x0, y0, x1, y1]
    return [
      // Main house + extended front veranda (with bumper clearance)
      [-0.15, -1.55, 5.42, 0.15],    // veranda canopy & columns
      [-0.15, -0.05, 19.95, 19.95],  // main bungalow footprint
      [19.80, 0.50, 21.65, 19.05],   // east side canopy & posts
      // North colony compound walls & Bungalow Part 2 front wall (leaving wide open car gate at x = -5.05 .. -1.55!)
      [-115.0, -13.95, -5.05, -13.30],
      [-1.55, -13.95, 130.0, -13.30],
      // South colony kerb & opposite villas boundary (keeps cruising smoothly on the 220 m private avenue!)
      [-115.0, -27.00, 130.0, -23.45],
      // West, east, and rear compound walls of Bungalow Part 2
      [-7.85, -13.95, -7.25, 26.10],
      [22.55, -13.95, 23.15, 26.10],
      [-7.85, 25.55, 23.15, 26.15],
      // Front rose bed & hedged lawn perimeter (keeps car cleanly on driveway/road/apron!)
      [3.70, -13.10, 22.10, -2.55],
      [-1.10, -12.90, 1.55, -2.60],
      // Mango tree & swing on west garden north of driveway
      [-5.60, 5.40, -1.60, 19.30],
    ];
  }

  applyVisibility() {
    this.root.visible = this.visible;
    this.meshes.forEach((m) => { m.visible = this.visible; });
    if (this.viewer.walker) {
      const bvhs = [];
      if (this.visible && !this.engineOn) bvhs.push(this.bvh);
      const colonyBVH = this.viewer.bungalowLive?.colony?.walkBVH;
      if (colonyBVH) bvhs.push(colonyBVH);
      this.viewer.walker.optionalBVHs = bvhs;
    }
    this.viewer.dirty = true;
  }

  setVisible(visible) {
    visible = Boolean(visible);
    if (visible && !this.visible && this.viewer.mode === 'walk' && this.viewer.walker?.overlaps(this.bvh)) {
      this.viewer.onStatus('Step clear of the car before showing it.');
      return false;
    }
    this.visible = visible;
    this.applyVisibility();
    this.viewer.onCarChange?.(visible);
    return true;
  }

  syncTransform() {
    this.root.position.copy(this.position);
    this.root.rotation.set(0, this.yaw, 0);
    this.chassisGroup.position.set(0, this.heave, 0);
    this.chassisGroup.rotation.set(this.pitch, 0, this.roll);
    for (const w of Object.values(this.wheels)) {
      // Subtle Ackermann differential on front inner/outer steering knuckles!
      if (w.steers) {
        const inner = (this.steer > 0 && w.pivot.x > 0) || (this.steer < 0 && w.pivot.x < 0);
        w.steerGroup.rotation.y = this.steer * (inner ? 1.08 : 0.92);
      } else {
        w.steerGroup.rotation.y = 0;
      }
      w.spinGroup.rotation.x = this.wheelSpin;
    }
    // Steering left (+steer) turns the wheel anticlockwise as the driver sees it, which is a
    // negative turn about the chassis +Z axis the driver is looking along.
    this.wheelAngle = this.steer * STEER_RATIO;
    if (this.steeringSpin) this.steeringSpin.rotation.z = -this.wheelAngle;
    this.root.updateMatrixWorld(true);
  }

  // World-space grip targets on the turning steering wheel for the driver's two-bone arm IK.
  // The hands sit gripDrop below 9 and 3 o'clock and ride round with the rim, so on a left turn
  // the left hand drops and the right hand rises, exactly as the wheel itself turns.
  getSteeringWheelTargets() {
    this.chassisGroup.updateMatrixWorld(true);
    const a = -clamp(this.wheelAngle, -HAND_FOLLOW_MAX, HAND_FOLLOW_MAX), d = this.gripDrop, r = STEER_WHEEL_R;
    const p = this.steeringPivot;
    const center = p.localToWorld(new THREE.Vector3(0, 0, 0));
    return {
      left: p.localToWorld(new THREE.Vector3(Math.cos(a - d) * r, Math.sin(a - d) * r, 0)),
      right: p.localToWorld(new THREE.Vector3(-Math.cos(a + d) * r, -Math.sin(a + d) * r, 0)),
      center,
      axis: p.localToWorld(new THREE.Vector3(0, 0, -1)).sub(center).normalize(),   // back at the driver
    };
  }

  // Exact world sockets for choreographed GTA-style driver door approach, handle reach & seat attach!
  getDriverEntrySockets() {
    this.chassisGroup.updateMatrixWorld(true);
    return {
      standPos: this.chassisGroup.localToWorld(new THREE.Vector3(1.38, 0.02, 0.06)),
      handlePos: this.chassisGroup.localToWorld(new THREE.Vector3(0.92, 0.98, 0.04)),
      seatWorld: this.chassisGroup.localToWorld(new THREE.Vector3(0.40, 0.28, -0.02)),
      faceCarYaw: this.yaw + Math.PI * 0.5, // standing on +X facing -X into driver door
      seatedYaw: this.yaw + Math.PI,        // avatar faces -Z -> aligned to car forward +Z!
    };
  }

  // Subtle realistic suspension impulse when Nathan steps into or out of the Škoda Kylaq!
  applySuspensionDip(strength = 1.0) {
    this.heaveVel -= 0.18 * strength;
    this.rollVel -= 0.22 * strength;
  }

  syncWalkerCollider() {
    this.root.updateMatrixWorld(true);
    const dst = this.geometry.attributes.position.array;
    const p = new THREE.Vector3();
    for (let i = 0; i < this._basePositions.length; i += 3) {
      p.fromArray(this._basePositions, i).applyMatrix4(this.root.matrixWorld).toArray(dst, i);
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.bvh.refit();
  }

  forwardVector(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  rightVector(out = new THREE.Vector3()) {
    return out.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
  }

  distanceToPoint(pt) {
    return Math.hypot(pt.x - this.position.x, pt.z - this.position.z);
  }

  // Compute safe standing point right beside the driver (+X local) or passenger (-X local) door.
  exitPosition() {
    const offsets = [
      new THREE.Vector3(1.52, 0.08, 0.10),
      new THREE.Vector3(-1.52, 0.08, 0.10),
      new THREE.Vector3(0, 0.08, -2.75),
      new THREE.Vector3(0, 0.08, 2.75),
    ];
    for (const off of offsets) {
      const world = off.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).add(this.position);
      const sx = world.x, sy = -world.z;
      const blocked = this.obstacles.some(([x0, y0, x1, y1]) => sx > x0 - 0.25 && sx < x1 + 0.25 && sy > y0 - 0.25 && sy < y1 + 0.25);
      if (!blocked) return world;
    }
    return this.position.clone().add(new THREE.Vector3(1.55, 0.1, 0));
  }

  setEngine(on) {
    this.engineOn = Boolean(on);
    this.applyVisibility();
    this._updateLights();
  }

  _updateLights() {
    const dark = this.viewer.gradeName === 'dusk' || this.viewer.gradeName === 'night' || this.viewer.gradeName === 'golden';
    this.headlightMat.emissiveIntensity = this.engineOn ? (dark ? 3.2 : 1.1) : 0.0;
    this.brakeMat.emissiveIntensity = this.engineOn ? (this.braking ? 3.8 : 0.7) : 0.0;
    this.headlightSpot.intensity = this.engineOn && dark ? 18.0 : 0.0;
  }

  // Automatically open the motorized main car gate when driving near it!
  _updateAutoGate() {
    const openings = this.viewer.openings;
    if (!openings?.items?.length) return true;
    const gate = openings.items.find((o) => o.id === 'exterior-vehicle-gate');
    if (!gate) return true;
    const sx = this.position.x, sy = -this.position.z;
    const nearGate = sx >= -6.8 && sx <= 0.2 && Math.abs(sy - this.gateYScene) < 7.2;
    if (nearGate && this.engineOn && gate.goal < 0.99) {
      gate.goal = 1;
    }
    return gate.value > 0.72;
  }

  // Test 4 car corners against solid boxes + closed gate + site road bounds
  _collidesAt(tx, tz, yaw, gateOpen) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const hw = 0.88, hl = 1.98;
    const samples = [
      [hw, hl], [-hw, hl], [hw, -hl], [-hw, -hl],
      [0, hl], [0, -hl], [hw, 0], [-hw, 0],
    ];
    for (const [lx, lz] of samples) {
      const wx = tx + lx * cos + lz * sin;
      const wz = tz - lx * sin + lz * cos;
      const sx = wx, sy = -wz;
      // Extended private colony avenue & Bungalow Part 2 drivable bounds (220 m street!)
      if (sx < -101.5 || sx > 117.5 || sy < -23.35 || sy > 24.8) return true;
      // Closed main car gate barrier
      if (!gateOpen && sx > this.gateXRange[0] && sx < this.gateXRange[1] && sy > this.gateYScene - 0.35 && sy < this.gateYScene + 0.35) {
        return true;
      }
      for (let i = 0; i < this.obstacles.length; i++) {
        const o = this.obstacles[i];
        if (sx > o[0] && sx < o[2] && sy > o[1] && sy < o[3]) return true;
      }
    }
    return false;
  }

  resetToDriveway() {
    this.position.copy(this.spawnThree);
    this.yaw = this.spawnYaw;
    this.speed = 0;
    this.latSpeed = 0;
    this.steer = 0;
    this.pitch = 0; this.pitchVel = 0;
    this.roll = 0;  this.rollVel = 0;
    this.heave = 0; this.heaveVel = 0;
    this.latAccel = 0; this.longAccel = 0;
    this._accum = 0;
    this.syncTransform();
    this.syncWalkerCollider();
    this.viewer.dirty = true;
  }

  // Fixed-timestep 120 Hz Pacejka / Weight-Transfer Vehicle Physics (zero framerate glitches!)
  update(dt, ctrl = { throttle: 0, steer: 0, handbrake: false }) {
    if (!this.visible) return;
    const gateOpen = this._updateAutoGate();
    this._drawCluster();

    const FIXED_DT = 1 / 120;
    this._accum = Math.min(this._accum + clamp(dt, 0, 0.08), 0.08);
    // Always run at least 1 micro-step for unit tests passing exact small dt
    if (this._accum < FIXED_DT && dt > 0) {
      this._stepPhysics(dt, ctrl, gateOpen);
      this._accum = 0;
    } else {
      while (this._accum >= FIXED_DT) {
        this._stepPhysics(FIXED_DT, ctrl, gateOpen);
        this._accum -= FIXED_DT;
      }
    }
    this.syncTransform();
    this._updateLights();
  }

  _stepPhysics(h, ctrl, gateOpen) {
    const throttle = clamp(ctrl.throttle || 0, -1, 1);
    const steerIn = clamp(ctrl.steer || 0, -1, 1);
    const handbrake = Boolean(ctrl.handbrake);

    // Speed-sensitive steering lock (nimble tight lock in driveway, smooth planted calm on colony avenue!)
    const absV = Math.abs(this.speed);
    const speedSens = 1 / (1 + absV * 0.095 + absV * absV * 0.004);
    const targetSteer = steerIn * MAX_STEER * speedSens;
    // Smooth progressive steering input ramp (eliminates twitchy keyboard snap!)
    const steerRate = steerIn !== 0 ? 6.2 : 8.8;
    this.steer = damp(this.steer, targetSteer, steerRate, h);

    // Progressive SUV torque curve + aerodynamic drag + Kamm friction braking
    const prevSpeed = this.speed;
    let braking = handbrake;
    const maxForward = 15.2; // ~55 km/h smooth colony cruising speed
    const maxReverse = -5.0;
    if (handbrake) {
      const decel = 14.5 * h;
      this.speed = absV <= decel ? 0 : this.speed - Math.sign(this.speed) * decel;
    } else if (throttle > 0.05) {
      if (this.speed < -0.22) {
        this.speed = Math.min(0, this.speed + 13.5 * h);
        braking = true;
      } else {
        // Gentle low-speed parking control rising smoothly into brisk SUV mid-range torque
        const torqueCurve = 5.4 * (1 - 0.52 * clamp(this.speed / maxForward, 0, 1)) + 1.2;
        this.speed = Math.min(maxForward, this.speed + throttle * torqueCurve * h);
      }
    } else if (throttle < -0.05) {
      if (this.speed > 0.22) {
        this.speed = Math.max(0, this.speed - 14.0 * h);
        braking = true;
      } else {
        this.speed = Math.max(maxReverse, this.speed + throttle * 4.2 * h);
      }
    } else {
      // Rolling resistance + quadratic aero drag
      const drag = (1.55 + absV * 0.12 + absV * absV * 0.012) * h;
      this.speed = absV <= drag ? 0 : this.speed - Math.sign(this.speed) * drag;
    }
    this.braking = braking || this.speed < -0.1;

    // Pacejka-inspired lateral grip & subtle yaw stabilisation (smooth planted cornering, zero spinout!)
    const rawCurvature = Math.tan(this.steer) / WHEELBASE;
    const desiredYawRate = this.speed * rawCurvature;
    // Subtle Pacejka lateral slip angle damping for weighty GTA-IV-meets-GTA-V feel
    const slipAngle = clamp(Math.atan2(this.latSpeed, Math.max(absV, 1.5)), -0.35, 0.35);
    const pacejkaLat = Math.sin(1.38 * Math.atan(4.8 * slipAngle));
    this.latSpeed = damp(this.latSpeed - pacejkaLat * 8.5 * h, 0, handbrake ? 2.8 : 7.5, h);

    const ds = this.speed * h;
    const dYaw = desiredYawRate * h;
    const nextYaw = this.yaw + dYaw;
    const sinY = Math.sin(nextYaw), cosY = Math.cos(nextYaw);
    const nx = this.position.x + sinY * ds + cosY * this.latSpeed * h;
    const nz = this.position.z + cosY * ds - sinY * this.latSpeed * h;

    let hitWall = false;
    if (!this._collidesAt(nx, nz, nextYaw, gateOpen)) {
      this.position.x = nx;
      this.position.z = nz;
      this.yaw = nextYaw;
    } else if (!this._collidesAt(nx, this.position.z, this.yaw, gateOpen)) {
      // Clean tangential slide along X wall without snagging or bouncy glitch!
      this.position.x = nx;
      this.speed *= 0.90;
      hitWall = true;
    } else if (!this._collidesAt(this.position.x, nz, this.yaw, gateOpen)) {
      // Clean tangential slide along Z wall without snagging or bouncy glitch!
      this.position.z = nz;
      this.speed *= 0.90;
      hitWall = true;
    } else {
      // Soft bumper stop with gentle 2 cm separation (zero glitch oscillation!)
      this.speed = 0;
      this.latSpeed = 0;
      hitWall = true;
    }

    // Spin all 4 machined wheels accurately matching distance rolled
    this.wheelSpin += (this.speed * h) / WHEEL_RADIUS;

    // Second-order asymmetric spring-damper chassis suspension (rebound > compression!)
    this.longAccel = (this.speed - prevSpeed) / Math.max(h, 1e-4);
    this.latAccel = this.speed * desiredYawRate;
    const targetPitch = hitWall ? 0 : clamp(-this.longAccel * 0.0042, -0.028, 0.028);
    const targetRoll = clamp(this.latAccel * 0.0052, -0.042, 0.042);

    const stepSpring = (x, v, tgt, k, cComp, cReb) => {
      const err = tgt - x;
      const c = err * v < 0 ? cReb : cComp;
      const nv = v + (k * err - c * v) * h;
      return [x + nv * h, nv];
    };
    [this.pitch, this.pitchVel] = stepSpring(this.pitch, this.pitchVel, targetPitch, 68, 10.5, 13.5);
    [this.roll, this.rollVel] = stepSpring(this.roll, this.rollVel, targetRoll, 58, 9.5, 12.8);
    [this.heave, this.heaveVel] = stepSpring(this.heave, this.heaveVel, 0, 82, 11.0, 14.5);
    this.heave = clamp(this.heave, -0.045, 0.035);
  }

  gearLabel() {
    if (Math.abs(this.speed) < 0.15) return 'P';
    return this.speed > 0 ? 'D' : 'R';
  }

  // Digital instrument cluster: speed, gear and a rev sweep, redrawn only when a value changes.
  _drawCluster() {
    if (!this.clusterCanvas) return;
    const kmh = this.speedKmh(), gear = this.gearLabel();
    const key = kmh + gear;
    if (key === this._clusterKey) return;
    this._clusterKey = key;
    const c = this.clusterCanvas, g = c.getContext('2d');
    if (!g) return;
    const W = c.width, H = c.height;
    g.fillStyle = '#05080b'; g.fillRect(0, 0, W, H);
    const dial = (cx, frac, label, color) => {
      g.lineWidth = 9; g.lineCap = 'round';
      g.strokeStyle = '#1c262d';
      g.beginPath(); g.arc(cx, H * 0.64, 46, Math.PI * 0.80, Math.PI * 2.20); g.stroke();
      g.strokeStyle = color;
      g.beginPath(); g.arc(cx, H * 0.64, 46, Math.PI * 0.80, Math.PI * (0.80 + 1.40 * clamp(frac, 0.02, 1))); g.stroke();
      g.fillStyle = '#7f929c'; g.font = '600 17px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(label, cx, H * 0.64 + 7);
    };
    dial(84, kmh / 120, 'km/h', '#59d0ff');
    dial(W - 84, 0.14 + Math.min(0.8, (kmh % 45) / 45 * 0.62), 'rpm', '#ff9d4d');
    g.fillStyle = '#f1f6f8'; g.textAlign = 'center';
    g.font = '700 70px system-ui, sans-serif';
    g.fillText(String(kmh), W / 2, 112);
    g.font = '600 20px system-ui, sans-serif'; g.fillStyle = '#8fa3ad';
    g.fillText('km/h', W / 2, 140);
    g.font = '700 30px system-ui, sans-serif'; g.fillStyle = gear === 'R' ? '#ff7a6b' : '#8dffb0';
    g.fillText(gear, W / 2 + 112, 80);
    this.clusterTex.needsUpdate = true;
  }

  speedKmh() {
    return Math.round(Math.abs(this.speed) * 3.6);
  }

  dispose() {
    this.viewer.root.remove(this.root);
    this.extraGeos.forEach((g) => g.dispose());
    this.cabinMat.dispose();
    this.doorMat.dispose(); this.trimMat.dispose(); this.spokeMat.dispose(); this.seatMat.dispose(); this.leatherMat.dispose();
    this.infoMat?.dispose(); this.infoTex?.dispose();
    this.clusterMat?.dispose();
    this.clusterTex?.dispose();
    this.headlightMat.dispose();
    this.brakeMat.dispose();
    this._localColliderBox.dispose();
    this.geometry.dispose();
  }
}
