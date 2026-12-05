// Interactive Front-Lawn Cricket mode for Bungalow Part 2.
// Places a rolled backyard turf pitch with painted popping/bowling creases, two 3-stump
// wooden wickets with independent physics-driven bails & stumps, Kashmir-willow cricket bat,
// stitched crimson leather cricket ball with 3D Magnus swing/spin/bounce physics & trajectory
// ribbon, animated companion bowler/batter, and synthesized Web Audio willow/stump sound effects.
import * as THREE from 'three';
import { clamp, damp } from '../util.js';
import { RealisticAvatar } from './avatar.js';

const GRAVITY = 9.81;
const BALL_RADIUS = 0.036;
const STUMP_H = 0.71;
const STUMP_R = 0.017;
const STUMP_GAP = 0.095;

// Subtle zero-dependency Web Audio willow crack & stump rattle synthesizer (fails silently if blocked/headless).
function playCricketSound(kind) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    playCricketSound._ctx ||= new AudioCtx();
    const ctx = playCricketSound._ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    if (kind === 'hit' || kind === 'six') {
      // Crisp resonant willow knock
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'six' ? 320 : 260, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.085);
      gain.gain.setValueAtTime(kind === 'six' ? 0.34 : 0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (kind === 'bowled') {
      // Wooden stump clatter (3 staggered knocks)
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(420 - i * 65, now + i * 0.045);
        osc.frequency.exponentialRampToValueAtTime(110, now + i * 0.045 + 0.07);
        gain.gain.setValueAtTime(0.16, now + i * 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.08);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + i * 0.045);
        osc.stop(now + i * 0.045 + 0.09);
      }
    } else if (kind === 'bounce') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.05);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    }
  } catch { /* audio optional */ }
}

// Sculpted Kashmir-willow cricket bat (handle top at y=0, blade extending along -Y to y=-0.85 m)
function createCricketBat() {
  const g = new THREE.Group();
  const willowMat = new THREE.MeshStandardMaterial({ color: '#e0c08c', roughness: 0.48 });
  const spineMat = new THREE.MeshStandardMaterial({ color: '#cfab72', roughness: 0.50 });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#242a32', roughness: 0.86 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: '#b5282c', roughness: 0.55 });

  // Rubber-gripped cane handle (length 0.28 m)
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0165, 0.28, 14), gripMat);
  handle.position.set(0, -0.14, 0);
  handle.castShadow = true;
  g.add(handle);
  // Subtle red splice accent ring
  const splice = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.025, 14), tapeMat);
  splice.position.set(0, -0.27, 0);
  g.add(splice);

  // Main willow blade (0.108 m wide × 0.56 m long × 0.036 m thick)
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.555, 0.030), willowMat);
  blade.position.set(0, -0.56, 0);
  blade.castShadow = true; blade.receiveShadow = true;
  g.add(blade);
  // Sculpted sweet-spot rear spine ridge
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.50, 0.024), spineMat);
  spine.position.set(0, -0.57, 0.018);
  g.add(spine);
  // Crisp tapered shoulders joining handle to blade
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.055, 0.026), willowMat);
    sh.position.set(s * 0.028, -0.295, 0);
    sh.rotation.z = s * -0.52;
    g.add(sh);
  }
  // Subtle branding chevron sticker on blade face
  const sticker = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.14, 0.004), tapeMat);
  sticker.position.set(0, -0.45, -0.016);
  g.add(sticker);

  g.userData.dispose = () => {
    g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    willowMat.dispose(); spineMat.dispose(); gripMat.dispose(); tapeMat.dispose();
  };
  return g;
}

// Stitched glossy crimson leather cricket ball
function createCricketBall() {
  const g = new THREE.Group();
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: '#91161b', roughness: 0.26, metalness: 0.04, clearcoat: 0.65, clearcoatRoughness: 0.18,
  });
  const seamMat = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.72 });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 20, 16), leatherMat);
  sphere.castShadow = true;
  g.add(sphere);
  const seam = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS * 1.01, 0.0032, 8, 28), seamMat);
  g.add(seam);
  g.userData.dispose = () => {
    sphere.geometry.dispose(); seam.geometry.dispose(); leatherMat.dispose(); seamMat.dispose();
  };
  return g;
}

// Authentic 3-stump wooden wicket set with 2 independent physics-enabled wooden bails!
function createWicketSet(woodMat, bailMat) {
  const root = new THREE.Group();
  const stumps = [];
  const bails = [];
  const stumpGeo = new THREE.CylinderGeometry(STUMP_R, STUMP_R * 1.05, STUMP_H, 12);
  const capGeo = new THREE.SphereGeometry(STUMP_R, 12, 8);
  const bailGeo = new THREE.CylinderGeometry(0.0085, 0.0085, STUMP_GAP * 0.94, 10);
  bailGeo.rotateZ(Math.PI / 2);

  for (let i = -1; i <= 1; i++) {
    const sg = new THREE.Group();
    sg.position.set(i * STUMP_GAP, 0, 0);
    const pole = new THREE.Mesh(stumpGeo, woodMat);
    pole.position.y = STUMP_H * 0.5;
    pole.castShadow = true; pole.receiveShadow = true;
    sg.add(pole);
    const cap = new THREE.Mesh(capGeo, woodMat);
    cap.position.y = STUMP_H;
    sg.add(cap);
    root.add(sg);
    stumps.push({
      group: sg,
      baseX: i * STUMP_GAP,
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      knocked: false,
    });
  }
  for (const bx of [-STUMP_GAP * 0.5, STUMP_GAP * 0.5]) {
    const bg = new THREE.Mesh(bailGeo, bailMat);
    bg.position.set(bx, STUMP_H + 0.011, 0);
    bg.castShadow = true;
    root.add(bg);
    bails.push({
      mesh: bg,
      basePos: new THREE.Vector3(bx, STUMP_H + 0.011, 0),
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      knocked: false,
    });
  }

  const reset = () => {
    for (const s of stumps) {
      s.group.position.set(s.baseX, 0, 0);
      s.group.rotation.set(0, 0, 0);
      s.vel.set(0, 0, 0); s.angVel.set(0, 0, 0);
      s.knocked = false;
    }
    for (const b of bails) {
      b.mesh.position.copy(b.basePos);
      b.mesh.rotation.set(0, 0, 0);
      b.vel.set(0, 0, 0); b.angVel.set(0, 0, 0);
      b.knocked = false;
    }
  };

  const shatter = (impactDirLocal, speed = 10) => {
    for (const s of stumps) {
      s.knocked = true;
      const spread = (Math.random() - 0.5) * 2.2;
      s.vel.set(impactDirLocal.x * speed * 0.28 + spread, 1.4 + Math.random() * 1.4, impactDirLocal.z * speed * 0.32);
      s.angVel.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 9);
    }
    for (const b of bails) {
      b.knocked = true;
      b.vel.set(
        impactDirLocal.x * speed * 0.45 + (Math.random() - 0.5) * 3.4,
        3.2 + Math.random() * 2.4,
        impactDirLocal.z * speed * 0.45 + (Math.random() - 0.5) * 1.8,
      );
      b.angVel.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 18);
    }
  };

  const update = (dt) => {
    for (const s of stumps) {
      if (!s.knocked) continue;
      s.vel.y -= GRAVITY * dt;
      s.group.position.addScaledVector(s.vel, dt);
      s.group.rotation.x += s.angVel.x * dt;
      s.group.rotation.y += s.angVel.y * dt;
      s.group.rotation.z += s.angVel.z * dt;
      if (s.group.position.y < 0.02) {
        s.group.position.y = 0.02;
        s.vel.y = Math.abs(s.vel.y) * 0.25;
        s.vel.x *= 0.65; s.vel.z *= 0.65;
        s.angVel.multiplyScalar(0.65);
      }
    }
    for (const b of bails) {
      if (!b.knocked) continue;
      b.vel.y -= GRAVITY * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.angVel.x * dt;
      b.mesh.rotation.y += b.angVel.y * dt;
      b.mesh.rotation.z += b.angVel.z * dt;
      if (b.mesh.position.y < 0.015) {
        b.mesh.position.y = 0.015;
        b.vel.y = Math.abs(b.vel.y) * 0.35;
        b.vel.x *= 0.72; b.vel.z *= 0.72;
        b.angVel.multiplyScalar(0.72);
      }
    }
  };

  const dispose = () => { stumpGeo.dispose(); capGeo.dispose(); bailGeo.dispose(); };
  return { root, stumps, bails, reset, shatter, update, dispose };
}

const DEFAULT_BOUNDARY = { minX: 4.4, maxX: 21.5, minY: -11.3, maxY: -3.1 };

// Scene nodes of garden furniture standing on the cricket lawn (Bungalow Part 2 only). The viewer
// builds these as a separate group so the game can move them off the pitch while it is active.
export function pitchFurnitureNodes(data) {
  const live = data?.bungalowInteractive;
  if (!live?.enabled || !Array.isArray(data.nodes)) return [];
  const B = live.cricket?.boundary || DEFAULT_BOUNDARY;
  return data.nodes.filter((n) => n.role === 'outdoor-furniture' && Array.isArray(n.position)
    && n.position[0] > B.minX && n.position[0] < B.maxX && n.position[1] > B.minY && n.position[1] < B.maxY);
}

export const DELIVERY_TYPES = ['auto', 'fast', 'outswing', 'inswing', 'spin', 'yorker'];

export class LawnCricketGame {
  constructor(viewer, playerAvatar, config = {}) {
    this.viewer = viewer;
    this.player = playerAvatar;
    this.active = false;

    // Ground surface height of Bungalow Part 2 front-lawn (Three Y = -0.588)
    const gY = config.groundY ?? -0.588;
    this.groundY = gY;

    // Pitch endpoints in Three.js world space (x, y, z = -sceneY). The strip runs the full length
    // of the front lawn (12 m between the wickets): the batter takes guard at the driveway end
    // looking east down the pitch, with the house along the left of the frame. That end is used
    // for batting because the broadcast camera needs room behind the stumps, and only the
    // driveway side has it (the east side stops at the boundary wall).
    const batScene = config.batterCrease || [5.9, -7.2];
    const bowlScene = config.bowlerCrease || [17.9, -7.2];
    this.runUp = config.runUp ?? 4.0;                         // metres the bowler runs in
    // Umpire's-eye camera just behind the bowler's stumps: any further back and the garden's neem
    // tree (and then the boundary wall) stands between the lens and the pitch.
    this.bowlerCameraBack = config.bowlerCameraBack ?? 1.6;
    this.batterStumpsPos = new THREE.Vector3(batScene[0], gY, -batScene[1]);
    this.bowlerStumpsPos = new THREE.Vector3(bowlScene[0], gY, -bowlScene[1]);

    // Unit vector from bowler -> batter (delivery travel direction) & lateral right vector
    this.pitchVec = this.batterStumpsPos.clone().sub(this.bowlerStumpsPos);
    this.pitchLen = this.pitchVec.length();
    this.toBatter = this.pitchVec.clone().normalize();
    this.toBowler = this.toBatter.clone().negate();
    this.pitchRight = new THREE.Vector3().crossVectors(this.toBatter, new THREE.Vector3(0, 1, 0)).normalize();
    this.pitchYawToBowler = Math.atan2(-this.toBowler.x, -this.toBowler.z);
    this.pitchYawToBatter = Math.atan2(-this.toBatter.x, -this.toBatter.z);

    // Standing crease positions
    this.batterPos = this.batterStumpsPos.clone().addScaledVector(this.toBowler, 1.0).addScaledVector(this.pitchRight, 0.24);
    this.bowlerCreasePos = this.bowlerStumpsPos.clone().addScaledVector(this.toBatter, 0.85).addScaledVector(this.pitchRight, -0.45);
    this.bowlerRunupStart = this.bowlerCreasePos.clone().addScaledVector(this.toBowler, this.runUp);

    // Build 3D cricket scene group (hidden when cricket mode is OFF -> zero clutter on lawn!)
    this.group = new THREE.Group();
    this.group.name = 'bp2-lawn-cricket';
    this.group.visible = false;
    this.geometries = [];
    this.materials = [];

    const trackGeo = (g) => { this.geometries.push(g); return g; };
    const trackMat = (m) => { this.materials.push(m); return m; };

    // Rolled turf cricket pitch mat with crisp white painted creases
    const pitchGroup = new THREE.Group();
    const mid = this.batterStumpsPos.clone().add(this.bowlerStumpsPos).multiplyScalar(0.5);
    pitchGroup.position.set(mid.x, gY + 0.008, mid.z);
    pitchGroup.rotation.y = Math.atan2(this.toBatter.x, this.toBatter.z);
    this.group.add(pitchGroup);

    const turfMat = trackMat(new THREE.MeshStandardMaterial({ color: '#b7a57a', roughness: 0.94 }));
    const creaseMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f7f5f0', roughness: 0.85 }));
    // Regulation cross-section: 3.05 m wide strip, popping crease 1.22 m in front of the stumps,
    // return creases 2.64 m apart. Only the length is shortened to fit the lawn.
    const turfMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.05, 0.012, this.pitchLen + 2.6)), turfMat);
    turfMesh.receiveShadow = true;
    pitchGroup.add(turfMesh);
    // Scuffed, drier patches where batters take guard and bowlers land
    const wornMat = trackMat(new THREE.MeshStandardMaterial({ color: '#a8946a', roughness: 0.97 }));
    const wornGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.004, 2.3));

    // Popping, bowling and return creases at both ends
    for (const s of [-1, 1]) {
      const zStump = s * (this.pitchLen * 0.5);
      const zPop = zStump - s * 1.22;
      const worn = new THREE.Mesh(wornGeo, wornMat);
      worn.position.set(0, 0.0065, zStump - s * 1.0);
      worn.receiveShadow = true;
      pitchGroup.add(worn);
      const popLine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.05, 0.016, 0.05)), creaseMat);
      popLine.position.set(0, 0.003, zPop);
      pitchGroup.add(popLine);
      const bowlLine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.64, 0.016, 0.05)), creaseMat);
      bowlLine.position.set(0, 0.003, zStump);
      pitchGroup.add(bowlLine);
      for (const side of [-1, 1]) {
        const ret = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.016, 2.44)), creaseMat);
        ret.position.set(side * 1.32, 0.003, zStump - s * 0.0);
        pitchGroup.add(ret);
      }
    }

    // White boundary rope just inside the lawn hedges
    const B = this.boundary = config.boundary || DEFAULT_BOUNDARY;
    const ropeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.7 }));
    const inset = 0.42, rx0 = B.minX + inset, rx1 = B.maxX - inset, ry0 = B.minY + inset, ry1 = B.maxY - inset;
    for (const [ax, ay, bx, by] of [[rx0, ry0, rx1, ry0], [rx1, ry0, rx1, ry1], [rx1, ry1, rx0, ry1], [rx0, ry1, rx0, ry0]]) {
      const len = Math.hypot(bx - ax, by - ay);
      const geo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, len, 8));
      geo.rotateZ(Math.PI / 2);
      const rope = new THREE.Mesh(geo, ropeMat);
      rope.position.set((ax + bx) / 2, gY + 0.03, -(ay + by) / 2);
      rope.rotation.y = Math.atan2(by - ay, bx - ax);
      rope.castShadow = true;
      this.group.add(rope);
    }

    // Two authentic 3-stump wooden wicket sets
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#dfc08a', roughness: 0.52 }));
    const bailMat = trackMat(new THREE.MeshStandardMaterial({ color: '#c4985a', roughness: 0.45 }));
    this.batterWickets = createWicketSet(woodMat, bailMat);
    this.batterWickets.root.position.copy(this.batterStumpsPos);
    this.batterWickets.root.rotation.y = Math.atan2(this.toBowler.x, this.toBowler.z);
    this.group.add(this.batterWickets.root);

    this.bowlerWickets = createWicketSet(woodMat, bailMat);
    this.bowlerWickets.root.position.copy(this.bowlerStumpsPos);
    this.bowlerWickets.root.rotation.y = Math.atan2(this.toBatter.x, this.toBatter.z);
    this.group.add(this.bowlerWickets.root);

    // Pitch bounce aim indicator ring on the turf
    const ringGeo = trackGeo(new THREE.RingGeometry(0.11, 0.17, 28));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffe169', transparent: true, opacity: 0.78, side: THREE.DoubleSide }));
    this.bounceMarker = new THREE.Mesh(ringGeo, ringMat);
    this.bounceMarker.position.set(mid.x, gY + 0.025, mid.z);
    this.bounceMarker.visible = false;
    this.group.add(this.bounceMarker);

    // Bat, ball, trajectory ribbon & companion avatar
    this.bat = createCricketBat();
    this.ball = createCricketBall();
    this.ball.visible = false;
    this.group.add(this.ball);

    // Luminous trajectory trail showing ball flight cleanly across the lawn!
    this.maxTrail = 44;
    this.trailPositions = new Float32Array(this.maxTrail * 3);
    this.trailCount = 0;
    const trailGeo = trackGeo(new THREE.BufferGeometry());
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    const trailMat = trackMat(new THREE.LineBasicMaterial({ color: '#fff2b8', transparent: true, opacity: 0.85 }));
    this.trailLine = new THREE.Line(trailGeo, trailMat);
    this.trailLine.frustumCulled = false;
    this.group.add(this.trailLine);

    this.companion = new RealisticAvatar('companion');
    this.companion.setVisible(false);
    this.group.add(this.companion.group);

    viewer.root.add(this.group);

    // Match & physics state
    this.role = 'batting'; // 'batting' | 'bowling'
    this.deliveryMode = 'auto';
    this.phase = 'ready';  // 'ready' | 'runup' | 'flight' | 'hit' | 'resolved'
    this.score = { runs: 0, wickets: 0, balls: 0, fours: 0, sixes: 0 };
    this.overLog = [];     // ball-by-ball symbols for the current over
    this.lastTiming = '';
    this.lastEvent = 'Press B to face a delivery · Space / Click to bat';
    this.lastBadge = '';
    this.badgeTimer = 0;

    // Ball dynamics
    this.ballPos = new THREE.Vector3();
    this.ballVel = new THREE.Vector3();
    this.ballSwing = 0;   // lateral Magnus acceleration (m/s^2 along pitchRight)
    this.ballSpin = 0;    // lateral deviation kick on bounce
    this.ballBounced = false;
    this.ballHit = false;
    this.ballPassedCrease = false;
    this.hitStartPos = new THREE.Vector3();
    this.hitMaxHeight = 0;
    this.phaseTimer = 0;
    this.runupPhase = 0;
    this.swingProgress = 0;
    this.swinging = false;
    this.swingDir = 0;
    this.swingLoft = 0;
    this.swingQueued = false;
    this.aimX = 0.0; // -0.55..+0.55 lateral line across stumps
    this.aimZ = this._lengthToAim(3.4); // fraction of the pitch from the bowler's stumps where the ball lands
    this.onStateChange = null;
  }

  // Roll the strip: lawn grass blades standing on the pitch are flattened while a match is on and
  // put back afterwards, so the surface reads as a prepared wicket rather than long grass.
  _rollPitch(on) {
    const lawn = this.viewer.vegetation?.lawn;
    if (!lawn?.isInstancedMesh) return;
    if (on && !this._rolled) {
      const m = new THREE.Matrix4(), p = new THREE.Vector3();
      const mid = this.batterStumpsPos.clone().add(this.bowlerStumpsPos).multiplyScalar(0.5);
      const halfLen = this.pitchLen * 0.5 + 1.3;
      this._rolled = [];
      for (let i = 0; i < lawn.count; i++) {
        lawn.getMatrixAt(i, m);
        p.setFromMatrixPosition(m).sub(mid);
        if (Math.abs(p.dot(this.toBatter)) > halfLen || Math.abs(p.dot(this.pitchRight)) > 1.56) continue;
        this._rolled.push([i, m.clone()]);
        lawn.setMatrixAt(i, m.scale(p.set(1, 0.04, 1)));
      }
      lawn.instanceMatrix.needsUpdate = true;
    } else if (!on && this._rolled) {
      for (const [i, m] of this._rolled) lawn.setMatrixAt(i, m);
      lawn.instanceMatrix.needsUpdate = true;
      this._rolled = null;
    }
  }

  // Bowling lengths are thought of as metres short of the batter's stumps (yorker ~1, good length
  // ~3.4, short ~5); the marker itself is stored as a fraction of the pitch.
  _lengthToAim(metresFromBatterStumps) {
    return 1 - metresFromBatterStumps / this.pitchLen;
  }

  enter(role = 'batting') {
    this.active = true;
    this.role = role;
    this.group.visible = true;
    if (this.viewer.pitchFurniture) this.viewer.pitchFurniture.visible = false;   // chairs off the pitch
    this._rollPitch(true);
    this.companion.setVisible(true);
    this.player.setVisible(true);
    this.batterWickets.reset();
    this.bowlerWickets.reset();
    this._equipRole();
    this._resetDeliveryState();
    this.lastEvent = role === 'batting'
      ? 'Ready at the crease! Press B to bowl · Space / Click to swing · A/D aim · W loft'
      : 'Bowling mode! Aim with A/D & W/S · Press Space / B to bowl at the stumps';
    this.onStateChange?.();
    this.viewer.dirty = true;
  }

  leave() {
    if (!this.active) return;
    this.active = false;
    this.group.visible = false;
    if (this.viewer.pitchFurniture) this.viewer.pitchFurniture.visible = true;
    this._rollPitch(false);
    this.companion.setVisible(false);
    this.ball.visible = false;
    this.bounceMarker.visible = false;
    if (this.bat.parent) this.bat.parent.remove(this.bat);
    this.viewer.dirty = true;
  }

  setRole(role) {
    if (role !== 'batting' && role !== 'bowling') return;
    this.role = role;
    this._equipRole();
    this._resetDeliveryState();
    this.lastEvent = role === 'batting'
      ? 'Batting at the lawn crease · Press B to bowl, Space / Click to swing'
      : 'Bowling from the far end · Aim with A/D & W/S · Press Space / B to bowl';
    this.onStateChange?.();
  }

  setDeliveryMode(mode) {
    if (DELIVERY_TYPES.includes(mode)) {
      this.deliveryMode = mode;
      this.onStateChange?.();
    }
  }

  resetMatch() {
    this.score = { runs: 0, wickets: 0, balls: 0, fours: 0, sixes: 0 };
    this.overLog = [];
    this.lastBadge = '';
    this.lastEvent = 'New innings started on Bungalow Part 2 lawn!';
    this.batterWickets.reset();
    this.bowlerWickets.reset();
    this._resetDeliveryState();
    this.onStateChange?.();
  }

  _equipRole() {
    if (this.bat.parent) this.bat.parent.remove(this.bat);
    const batter = this.role === 'batting' ? this.player : this.companion;
    const bowler = this.role === 'batting' ? this.companion : this.player;
    // Attach bat cleanly to batter's right hand grip socket
    batter.armR.socket.add(this.bat);
    this.bat.position.set(0, 0.03, -0.01);
    this.bat.rotation.set(0.28, 0.12, 0.08);
    // Position both players on their creases
    batter.group.position.copy(this.batterPos);
    batter.group.rotation.set(0, this.pitchYawToBowler, 0);
    batter.visualYaw = this.pitchYawToBowler;
    bowler.group.position.copy(this.bowlerRunupStart);
    bowler.group.rotation.set(0, this.pitchYawToBatter, 0);
    bowler.visualYaw = this.pitchYawToBatter;
  }

  _resetDeliveryState() {
    this.phase = 'ready';
    this.phaseTimer = 0;
    this.runupPhase = 0;
    this.swinging = false;
    this.swingProgress = 0;
    this.ballHit = false;
    this.ballBounced = false;
    this.ballPassedCrease = false;
    this.ball.visible = false;
    this.trailCount = 0;
    this.trailLine.geometry.setDrawRange(0, 0);
    const bowler = this.role === 'batting' ? this.companion : this.player;
    bowler.group.position.copy(this.bowlerRunupStart);
    bowler.group.rotation.set(0, this.pitchYawToBatter, 0);
    this.bounceMarker.visible = this.role === 'bowling';
    this._updateBounceMarker();
  }

  _updateBounceMarker() {
    const p = this.bowlerStumpsPos.clone()
      .addScaledVector(this.toBatter, this.pitchLen * this.aimZ)
      .addScaledVector(this.pitchRight, this.aimX);
    this.bounceMarker.position.set(p.x, this.groundY + 0.024, p.z);
  }

  // Trigger bowling run-up (called by B key, Bowl button, or Space in bowling mode)
  startDelivery() {
    if (!this.active) return;
    if (this.phase !== 'ready' && this.phase !== 'resolved') return;
    this.batterWickets.reset();
    this.bowlerWickets.reset();
    this.phase = 'runup';
    this.phaseTimer = 0;
    this.runupPhase = 0;
    this.swinging = false;
    this.swingProgress = 0;
    this.ballHit = false;
    this.ballBounced = false;
    this.ballPassedCrease = false;
    this.trailCount = 0;
    this.trailLine.geometry.setDrawRange(0, 0);

    // Choose delivery parameters
    const choices = ['fast', 'outswing', 'inswing', 'spin', 'yorker'];
    const kind = this.deliveryMode === 'auto'
      ? choices[this.score.balls % choices.length]
      : this.deliveryMode;
    this._activeDelivery = kind;

    if (this.role === 'batting') {
      // Vary realistic pitch target & line around the stumps for exciting batting!
      this.aimX = (Math.random() - 0.5) * 0.22;
      this.aimZ = this._lengthToAim(kind === 'yorker' ? 0.95 + Math.random() * 0.25 : kind === 'spin' ? 2.8 : 3.0 + Math.random() * 1.6);
      this._updateBounceMarker();
      this.bounceMarker.visible = true;
    } else {
      this.bounceMarker.visible = true;
      this._updateBounceMarker();
    }

    const label = { fast: 'Fast Seam', outswing: 'Outswinger', inswing: 'Inswinger', spin: 'Leg-Spin', yorker: 'Yorker' }[kind] || 'Seam';
    this.lastEvent = `Incoming ${label} delivery...`;
    this.onStateChange?.();
  }

  // Trigger bat swing (Space or Canvas Click during batting!)
  triggerSwing(dirInput = 0, loftInput = false) {
    if (!this.active || this.role !== 'batting') return;
    if (this.phase === 'ready' || this.phase === 'resolved') {
      this.startDelivery();
      return;
    }
    if (this.swinging) return;
    this.swinging = true;
    this.swingProgress = 0.01;
    this.swingDir = clamp(dirInput, -1, 1);
    this.swingLoft = loftInput ? 1.0 : 0.25;
  }

  _releaseBall() {
    const bowler = this.role === 'batting' ? this.companion : this.player;
    const kind = this._activeDelivery || 'fast';
    // Release cleanly over the shoulder close to the bowling stumps (~1.86 m above grass)
    this.ballPos.copy(bowler.group.position).add(new THREE.Vector3(0, 1.86, 0)).addScaledVector(this.pitchRight, -0.06);

    // Compute realistic initial velocity to hit bounceMarker cleanly under real gravity!
    const target = this.bounceMarker.position.clone();
    target.y = this.groundY + BALL_RADIUS;
    const speedByKind = { fast: 18.0, outswing: 16.5, inswing: 16.5, spin: 12.0, yorker: 18.5 };
    const horizSpeed = speedByKind[kind] || 14.5;
    const delta = target.clone().sub(this.ballPos);
    const horizDist = Math.hypot(delta.x, delta.z);
    const flightT = Math.max(0.24, horizDist / horizSpeed);

    // Magnus swing in flight (compensated slightly at release so it curves cleanly onto line!)
    this.ballSwing = kind === 'outswing' ? -2.4 : kind === 'inswing' ? 2.4 : 0.0;
    this.ballSpin = kind === 'spin' ? 2.1 : 0.0;

    const vx = delta.x / flightT - this.pitchRight.x * 0.5 * this.ballSwing * flightT;
    const vz = delta.z / flightT - this.pitchRight.z * 0.5 * this.ballSwing * flightT;
    const vy = (delta.y + 0.5 * GRAVITY * flightT * flightT) / flightT;
    this.ballVel.set(vx, vy, vz);
    this.ball.position.copy(this.ballPos);
    this.ball.visible = true;
    this.phase = 'flight';
    this.phaseTimer = 0;
  }

  _recordTrail() {
    if (this.trailCount >= this.maxTrail) {
      this.trailPositions.copyWithin(0, 3);
      this.trailCount = this.maxTrail - 1;
    }
    const o = this.trailCount * 3;
    this.trailPositions[o] = this.ballPos.x;
    this.trailPositions[o + 1] = this.ballPos.y;
    this.trailPositions[o + 2] = this.ballPos.z;
    this.trailCount++;
    this.trailLine.geometry.attributes.position.needsUpdate = true;
    this.trailLine.geometry.setDrawRange(0, this.trailCount);
  }

  _strikeBall(timingQuality, dirInput, loftAmount) {
    // timingQuality in [0..1]: 1 = sweet-spot middle of bat!
    this.ballHit = true;
    const off = this.swingProgress - 0.44;
    this.lastTiming = timingQuality > 0.86 ? 'Perfect timing' : off < 0 ? 'Early' : 'Late';
    this.phase = 'hit';
    this.phaseTimer = 0;
    this.hitStartPos.copy(this.ballPos);
    this.hitMaxHeight = this.ballPos.y;
    this.bounceMarker.visible = false;

    const power = 7.5 + timingQuality * 13.8 + loftAmount * 3.8; // up to ~25 m/s -> soaring SIX over hedges!
    // Shot direction centered back down the ground (toBowler) rotated by dirInput (±55 deg)
    const angle = dirInput * 0.92 + (1 - timingQuality) * (Math.random() - 0.5) * 0.45;
    const shotHoriz = this.toBowler.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle).normalize();
    const elevDeg = loftAmount > 0.6
      ? (24 + timingQuality * 16)
      : (4 + timingQuality * 11);
    const elev = THREE.MathUtils.degToRad(elevDeg);

    this.ballVel.set(
      shotHoriz.x * Math.cos(elev) * power,
      Math.sin(elev) * power,
      shotHoriz.z * Math.cos(elev) * power,
    );
    this.ballSwing = 0;
    this.ballSpin = 0;
    this.ballBounced = false;
    playCricketSound(timingQuality > 0.72 && loftAmount > 0.6 ? 'six' : 'hit');
  }

  _resolveDelivery(runs, badge, text, wicket = false) {
    if (this.phase === 'resolved') return;
    this.phase = 'resolved';
    this.phaseTimer = 0;
    this.score.balls += 1;
    this.score.runs += runs;
    if (runs === 4) this.score.fours += 1;
    if (runs === 6) this.score.sixes += 1;
    if (wicket) this.score.wickets += 1;
    if (this.score.balls % 6 === 1) this.overLog = [];
    this.overLog.push(wicket ? 'W' : runs === 0 ? '•' : String(runs));
    if (this.ballHit && this.lastTiming) text = `${this.lastTiming} · ${text}`;
    this.lastBadge = badge;
    this.badgeTimer = 2.6;
    this.lastEvent = text;
    this.onStateChange?.();
  }

  // Broadcast-style cameras in the manner of console cricket games: a fixed, raised, long-lens view
  // straight down the pitch from behind the batter's stumps (or the umpire's end when bowling). It never follows the mouse; after a hit it lifts and pans with the ball.
  cameraPose(outPos, outLook) {
    if (this.role === 'batting') {
      outPos.copy(this.batterStumpsPos)
        .addScaledVector(this.toBatter, 6.2)
        .addScaledVector(this.pitchRight, -0.40);
      outPos.y = this.groundY + 3.3;
      outLook.copy(this.batterStumpsPos).addScaledVector(this.toBowler, 5.2);
      outLook.y = this.groundY + 0.55;
      if (this.phase === 'hit') {
        outPos.y = this.groundY + 4.3;
        outLook.lerp(this.ballPos, 0.78);
        outLook.y = Math.max(this.groundY + 0.4, Math.min(outLook.y, this.groundY + 5.5));
      }
    } else {
      outPos.copy(this.bowlerStumpsPos)
        .addScaledVector(this.toBowler, this.bowlerCameraBack)
        .addScaledVector(this.pitchRight, 0.35);
      outPos.y = this.groundY + 2.5;
      outLook.copy(this.bowlerStumpsPos).addScaledVector(this.toBatter, this.pitchLen * 0.45);
      outLook.y = this.groundY + 0.4;
      if (this.phase === 'hit') outLook.lerp(this.ballPos, 0.5);
    }
  }

  // Long lens for the set-piece view, opening up to keep a struck ball in frame.
  cameraFov() {
    if (this.role === 'batting') return this.phase === 'hit' ? 46 : 36;
    return 50;
  }

  overText() {
    return this.overLog.join(' ');
  }

  oversText() {
    return `${Math.floor(this.score.balls / 6)}.${this.score.balls % 6}`;
  }

  update(dt, input = {}) {
    if (!this.active) return;
    this.phaseTimer += dt;
    if (this.badgeTimer > 0) this.badgeTimer = Math.max(0, this.badgeTimer - dt);

    // Allow aiming the pitch marker cleanly during bowling ready state
    if (this.role === 'bowling' && (this.phase === 'ready' || this.phase === 'resolved')) {
      const dx = (input.strafe || 0) * dt * 0.9;
      const dz = (input.forward || 0) * dt * 0.30;
      if (Math.abs(dx) + Math.abs(dz) > 1e-4) {
        this.aimX = clamp(this.aimX + dx, -0.42, 0.42);
        this.aimZ = clamp(this.aimZ + dz, this._lengthToAim(5.6), this._lengthToAim(0.7));
        this._updateBounceMarker();
      }
    }

    const batter = this.role === 'batting' ? this.player : this.companion;
    const bowler = this.role === 'batting' ? this.companion : this.player;

    // 1. Run-up & animated overarm delivery
    if (this.phase === 'runup') {
      // the run to the crease takes 0.64 of the phase, at about 4.4 m/s
      this.runupPhase = Math.min(1, this.runupPhase + dt * 0.64 * 4.4 / this.runUp);
      const runT = clamp(this.runupPhase / 0.64, 0, 1);
      bowler.group.position.lerpVectors(this.bowlerRunupStart, this.bowlerCreasePos, runT);
      bowler.group.rotation.set(0, this.pitchYawToBatter, 0);
      bowler.updateCricketBowl(dt, { phase: this.runupPhase, runSpeed: 4.2 });
      if (this.runupPhase >= 0.76) {
        this._releaseBall();
      }
    } else if (this.phase === 'flight' && this.runupPhase < 1) {
      // Smooth bowling follow-through after release
      this.runupPhase = Math.min(1, this.runupPhase + dt * 1.1);
      bowler.updateCricketBowl(dt, { phase: this.runupPhase, runSpeed: 2.0 });
    } else {
      bowler.updateCricketBowl(dt, { phase: 0 });
    }

    // 2. Batter stance & shot animation (plus AI batter response when user is bowling!)
    if (this.swinging) {
      this.swingProgress += dt * 3.1;
      if (this.swingProgress >= 1) {
        this.swinging = false;
        this.swingProgress = 0;
      }
    }
    const watchYaw = this.ball.visible
      ? clamp(this.ballPos.clone().sub(batter.group.position).dot(this.pitchRight) * 0.25, -0.45, 0.45)
      : 0;
    batter.updateCricketBat(dt, {
      swingProgress: this.swingProgress,
      shotDir: this.swingDir,
      loft: this.swingLoft,
      watchYaw,
    });

    // 3. Real 3D Cricket Ball Physics (sub-stepped for accurate bounce, bat-contact & stump-hit!)
    if (this.phase === 'flight' || this.phase === 'hit') {
      const subSteps = 4;
      const h = dt / subSteps;
      for (let s = 0; s < subSteps; s++) {
        // Gravity + air drag + Magnus swing
        this.ballVel.y -= GRAVITY * h;
        const speed = this.ballVel.length();
        // a delivery keeps its pace through the air; a struck ball is damped so shots stay in the garden
        const drag = (this.phase === 'flight' ? 0.007 : 0.022) * speed * h;
        this.ballVel.multiplyScalar(Math.max(0.9, 1 - drag));
        if (this.phase === 'flight' && !this.ballBounced && Math.abs(this.ballSwing) > 1e-4) {
          this.ballVel.addScaledVector(this.pitchRight, this.ballSwing * h);
        }
        this.ballPos.addScaledVector(this.ballVel, h);
        if (this.phase === 'hit' && this.ballPos.y > this.hitMaxHeight) {
          this.hitMaxHeight = this.ballPos.y;
        }

        // Turf bounce with realistic lawn restitution (keeps yorkers/good-length balls at true stump height!)
        if (this.ballPos.y <= this.groundY + BALL_RADIUS) {
          this.ballPos.y = this.groundY + BALL_RADIUS;
          if (Math.abs(this.ballVel.y) > 0.65) {
            const rest = this.phase === 'flight' ? (this._activeDelivery === 'spin' ? 0.60 : 0.55) : 0.44;
            this.ballVel.y = Math.abs(this.ballVel.y) * rest;
            this.ballVel.x *= 0.89;
            this.ballVel.z *= 0.89;
            if (this.phase === 'flight' && !this.ballBounced) {
              this.ballBounced = true;
              if (Math.abs(this.ballSpin) > 1e-4) {
                this.ballVel.addScaledVector(this.pitchRight, this.ballSpin);
              }
              playCricketSound('bounce');
            }
          } else {
            this.ballVel.y = 0;
            this.ballVel.x *= Math.max(0, 1 - 1.8 * h);
            this.ballVel.z *= Math.max(0, 1 - 1.8 * h);
          }
        }

        // Flight-phase checks: AI batter swing, player bat contact, and stump collision!
        if (this.phase === 'flight') {
          const distFromBatterCrease = this.ballPos.clone().sub(this.batterPos).dot(this.toBowler);

          // In Bowling mode: AI companion decides to swing when ball approaches popping crease
          if (this.role === 'bowling' && !this.swinging && distFromBatterCrease < 2.2 && distFromBatterCrease > 0.6) {
            // Good yorkers or sharp spin right on middle stump have a real chance to beat the AI bat!
            const onStumps = Math.abs(this.aimX) < 0.14;
            const beatChance = onStumps && (this.aimZ > this._lengthToAim(1.6) || this._activeDelivery === 'spin') ? 0.48 : 0.22;
            if (Math.random() > beatChance) {
              this.swinging = true;
              this.swingProgress = 0.28;
              this.swingDir = (Math.random() - 0.5) * 1.1;
              this.swingLoft = Math.random() > 0.65 ? 0.9 : 0.25;
            }
          }

          // Bat-ball collision check during the responsive active swing strike window (swingProgress 0.10..0.78)
          if (this.swinging && this.swingProgress >= 0.10 && this.swingProgress <= 0.78 && !this.ballHit) {
            const dxBat = Math.abs(distFromBatterCrease);
            const dyBat = Math.abs(this.ballPos.y - (this.groundY + 0.65));
            const dzLat = Math.abs(this.ballPos.clone().sub(this.batterStumpsPos).dot(this.pitchRight));
            if (dxBat < 1.15 && dyBat < 0.95 && dzLat < 0.85) {
              // Peak timing quality when swingProgress ≈ 0.44 and ball is right at the crease!
              const timing = clamp(1 - Math.abs(this.swingProgress - 0.44) * 1.8 - dxBat * 0.35, 0.28, 1.0);
              this._strikeBall(timing, this.swingDir, this.swingLoft);
              break;
            }
          }

          // Stump collision check (BOWLED!!)
          const relStump = this.ballPos.clone().sub(this.batterStumpsPos);
          const alongS = Math.abs(relStump.dot(this.toBowler));
          const latS = Math.abs(relStump.dot(this.pitchRight));
          if (alongS < 0.14 && latS < (STUMP_GAP + STUMP_R + BALL_RADIUS + 0.03) && this.ballPos.y <= this.groundY + STUMP_H + 0.04) {
            const localDir = new THREE.Vector3(0, 0.25, -1);
            this.batterWickets.shatter(localDir, this.ballVel.length());
            this.ballVel.multiplyScalar(0.32);
            playCricketSound('bowled');
            this._resolveDelivery(0, 'BOWLED!', 'Clean bowled! Wooden stumps & bails scattered across the lawn!', true);
            break;
          }

          // Ball passed harmlessly past wicketkeeper
          if (relStump.dot(this.toBatter) > 1.3 || this.phaseTimer > 2.6) {
            this._resolveDelivery(0, 'DOT BALL', 'Dot ball · Press B or Space for the next delivery.');
            break;
          }
        }
      }

      this.ball.position.copy(this.ballPos);
      this.ball.rotation.x += this.ballVel.length() * dt * 12;
      this._recordTrail();

      // Resolve struck ball once it reaches boundary or slows to a stop
      if (this.phase === 'hit') {
        const travel = Math.hypot(this.ballPos.x - this.hitStartPos.x, this.ballPos.z - this.hitStartPos.z);
        const sx = this.ballPos.x, sy = -this.ballPos.z;
        const B = this.boundary;
        const leftLawn = sx < B.minX || sx > B.maxX || sy > B.maxY || sy < B.minY;
        if (leftLawn && !this.ballBounced && travel > 7.2) {
          this._resolveDelivery(6, 'SIX!', `HUGE SIX! Cleared the front lawn boundary (${travel.toFixed(1)} m)!`);
        } else if (leftLawn && travel > 6.5) {
          this._resolveDelivery(4, 'FOUR!', `CRISP FOUR! Raced to the lawn hedge boundary (${travel.toFixed(1)} m)!`);
        } else if (this.phaseTimer > 2.8 || (this.ballVel.length() < 0.55 && this.phaseTimer > 0.6)) {
          const runs = travel > 7.0 ? 3 : travel > 4.2 ? 2 : travel > 1.8 ? 1 : 0;
          const label = runs === 0 ? 'DEFENDED' : `${runs} RUN${runs > 1 ? 'S' : ''}`;
          this._resolveDelivery(runs, label, `${label} played into the front garden (${travel.toFixed(1)} m).`);
        }
      }
    }

    this.batterWickets.update(dt);
    this.bowlerWickets.update(dt);
  }

  dispose() {
    this._rollPitch(false);
    if (this.bat.parent) this.bat.parent.remove(this.bat);
    this.bat.userData.dispose?.();
    this.ball.userData.dispose?.();
    this.batterWickets.dispose();
    this.bowlerWickets.dispose();
    this.companion.dispose();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.viewer.root.remove(this.group);
  }
}
