// Dream Lake City — Himshikhar Cricket: batting simulator and stadium tour (opt-in Dream module).
//
// Nothing is built until the player walks out to bat (or opens the tour): with the mode off the module is an empty
// group, two interactables and a key listener that returns at once — zero draws, zero GPU memory, zero programs.
// On entry it builds 14 people-kit figures in whites (3 draws each), a bat, ball, stumps and bails, a trail, compiles
// their programs before the first ball, owns the camera and the input, and on exit gives everything back.
//
// Pieces: cricket-ball.js (flight, bounce, bat and stump contact at 960 Hz), cricket-swing.js (the bat's arc),
// cricket-rules.js (shot names, scoring, formats), cricket-players.js (figures, IK, the bowling action, fielders,
// keeper, umpire), cricket-vision.js (webcam: pose model or motion fallback), cricket-ui.js (HUD and panels).
//
// Pitch frame: origin at the striker's middle stump on the turf, +x towards the bowler (east), +y north, +z up.

import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  BALL, STEP, KMH, PITCH, createBall, copyBall, stepBall, solveRelease, collideBat, collideStumps, speedOf,
  makePose as makeBatPose, copyPose, lerpPose, qRotate,
} from './cricket-ball.js';
import { planSwing, swingPose, batFromAxis, swingAngle, swingPoseAt } from './cricket-swing.js';
import { FORMATS, createMatch, recordBall, classifyShot, makeBoundary, runsFromFielding, offSign, chaseState, oversText } from './cricket-rules.js';
import {
  createKit, Figure, makePose, planBowler, bowlerPose, ballInHand, gaitPose, gaitCycle, fielderPose, keeperPose, umpirePose,
  batterPose, buildBatGeometry, buildBallGeometry, BOWLER_TYPES, wrapAngle, RIG,
} from './cricket-players.js';
import {
  OneEuro, createMotionTracker, trackFrame, toGrey, captureBackground, swingToStroke, poseToBat, makeBatReading,
  createCamera, startPoseWorker, loadPoseLandmarker, SMALL_W, SMALL_H, LM,
} from './cricket-vision.js';
import { createCricketUI, CAMERAS } from './cricket-ui.js';

const D2R = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const STORE = 'floorforge.dreamLakeCity.cricket';
const ASSIST = { match: { scale: 1, assist: 0.45 }, club: { scale: 0.72, assist: 0.7 }, learner: { scale: 0.5, assist: 1 } };
const DEFAULTS = { hand: 'right', bowler: 'mix', arm: 'right', wicket: 'over', assist: 'club', format: 'nets', follow: 'on', replays: 'wickets' };
const MIX = ['fast', 'swing', 'offspin', 'legspin'];
const REC_FRAMES = 900;
const TRAIL_N = 512;

// Field settings for a right-hander (off side = -y); mirrored for a left-hander. [x, y] in the pitch frame.
const FIELD = {
  pace: [[-15.5, -1.9], [-15, -3.7], [-8.5, -11], [3, -25], [15, -29], [32, -13], [32, 12], [14, 27], [-36, 30]],
  spin: [[-1.6, -1.1], [2, -23], [13, -27], [29, -10], [56, -24], [29, 10], [11, 25], [0, 26], [-32, 36]],
};
const NAMES = ['Arjun', 'Vikram', 'Sameer', 'Rohan', 'Kabir', 'Imran', 'Dev', 'Kunal', 'Aditya', 'Neel'];

export function buildCricket(ctx) {
  const { lc, viewer, spec, city } = ctx;
  const S = spec?.dream?.stadium;
  if (!S?.center || !viewer) return null;
  const [cx, cy] = S.center;
  const Z = S.fieldZ ?? 1.6;
  const TZ = Z + 0.045;
  const HALF = (S.pitch?.length ?? 20.12) / 2;
  const OX = cx - HALF, OY = cy;                         // the striker's middle stump (plan)
  const rope = makeBoundary({ centreX: HALF, centreY: 0, rx: S.boundary?.rx ?? 64, ry: S.boundary?.ry ?? 48 });
  const pav = S.pavilion?.center || [cx, cy - 58];
  const group = new THREE.Group();
  group.name = 'dream-cricket';

  // ---- persistent settings ----------------------------------------------------------------------------------------
  const settings = { ...DEFAULTS };
  try { Object.assign(settings, JSON.parse(globalThis.localStorage?.getItem(STORE) || '{}')); } catch { /* private mode */ }
  for (const k of Object.keys(settings)) if (!(k in DEFAULTS)) delete settings[k];
  const saveSettings = () => { try { globalThis.localStorage?.setItem(STORE, JSON.stringify(settings)); } catch { /* private mode */ } };

  let G = null;                 // everything built while the mode is on
  let active = false, mode = 'bat', entering = false;

  // =================================================================================================================
  // Build / tear down
  // =================================================================================================================
  function build() {
    const g = {
      root: new THREE.Group(), kit: createKit(), res: { materials: [] }, geos: [], mats: [], figures: [],
      pose: makePose(), listeners: [], timers: [],
    };
    g.root.name = 'dream-cricket-live';
    // the pitch frame inside the scene: plan (OX + x, OY + y, TZ + z) -> scene (x, z, -y) + offset
    g.root.position.set(OX, TZ, -OY);
    group.add(g.root);
    const fig = (role, opts) => { const f = new Figure(g.kit, role, { ...opts, resources: g.res }); g.root.add(f.root); g.figures.push(f); return f; };
    g.bowler = fig('bowler', { skin: 1 });
    g.keeper = fig('keeper', { skin: 2 });
    g.umpire = fig('umpire', { skin: 3 });
    g.striker = fig('batter', { skin: 0 });
    g.nonStriker = fig('batter', { skin: 4, hs: 0.98 });
    g.fielders = [];
    for (let i = 0; i < 9; i++) g.fielders.push(fig(i % 3 === 2 ? 'fielderSober' : 'fielder', { skin: (i * 3 + 5) % 6, hs: 0.95 + ((i * 37) % 9) / 100 }));
    for (const f of g.figures) for (const m of f.meshes) { m.castShadow = true; m.receiveShadow = true; }
    // bats (striker + non-striker): one instanced draw
    const batGeo = buildBatGeometry();
    const batMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
    g.bats = new THREE.InstancedMesh(batGeo, batMat, 2);
    g.bats.name = 'dream-cricket-bats'; g.bats.castShadow = true; g.bats.frustumCulled = false;
    g.root.add(g.bats);
    // ball
    const ballGeo = buildBallGeometry();
    const ballMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 });
    g.ball = new THREE.Mesh(ballGeo, ballMat);
    g.ball.name = 'dream-cricket-ball'; g.ball.castShadow = true; g.ball.frustumCulled = false;
    g.root.add(g.ball);
    // stumps (3) and bails (2): one instanced draw of a unit cylinder
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
    const ash = new THREE.MeshStandardMaterial({ color: '#e8d7b4', roughness: 0.55 });
    g.stumps = new THREE.InstancedMesh(cyl, ash, 5);
    g.stumps.name = 'dream-cricket-stumps'; g.stumps.castShadow = true; g.stumps.frustumCulled = false;
    g.root.add(g.stumps);
    // ball trail (replay) and pitch-map marker
    const trailGeo = new THREE.BufferGeometry();
    g.trailPos = new Float32Array(TRAIL_N * 3);
    trailGeo.setAttribute('position', new THREE.BufferAttribute(g.trailPos, 3));
    trailGeo.setDrawRange(0, 0);
    const trailMat = new THREE.LineBasicMaterial({ color: '#ffd58a', transparent: true, opacity: 0.9, depthWrite: false });
    g.trail = new THREE.Line(trailGeo, trailMat);
    g.trail.frustumCulled = false; g.trail.visible = false; g.trail.renderOrder = 5;
    g.root.add(g.trail);
    const ringGeo = new THREE.RingGeometry(0.09, 0.14, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#ff6a5a', transparent: true, opacity: 0.85, depthWrite: false });
    g.mark = new THREE.Mesh(ringGeo, ringMat);
    g.mark.visible = false; g.mark.renderOrder = 5; g.mark.frustumCulled = false;
    g.root.add(g.mark);
    g.geos.push(batGeo, ballGeo, cyl, trailGeo, ringGeo);
    g.mats.push(batMat, ballMat, ash, trailMat, ringMat);
    // runtime state
    g.eyeP = [1.16, 0.12, 1.62];
    g.batPose = makeBatPose(); g.batPrev = makeBatPose(); g.nsBat = makeBatPose(); g.tmpPose = makeBatPose();
    g.ballS = createBall(); g.pred = createBall();
    g.path = { n: 0, t: new Float32Array(1200), x: new Float32Array(1200), y: new Float32Array(1200), z: new Float32Array(1200), bounceX: NaN, at: null, timeAtX: null };
    g.path.at = (t, out) => pathAt(g.path, t, out);
    g.path.timeAtX = (x) => pathTimeAtX(g.path, x);
    g.fly = { n: 0, t: new Float32Array(600), x: new Float32Array(600), y: new Float32Array(600), z: new Float32Array(600), bounceT: Infinity, ropeT: Infinity, ropeAir: false };
    g.rec = new Float32Array(REC_FRAMES * recStride(g));
    g.recN = 0; g.recHead = 0;
    g.stumpState = [0, 1, 2, 3, 4].map(() => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, wx: 0, wy: 0, rx: 0, ry: 0, live: false }));
    g.fState = g.fielders.map((f, i) => ({ x: 0, y: 0, hd: 0, v: 0, ph: (i * 0.37) % 1, act: 'idle', actT: 0, homeX: 0, homeY: 0, lookHd: null, tx: 0, ty: 0, tz: 0, goalX: 0, goalY: 0, run: 0 }));
    g.kState = { x: -15, y: 0, hd: 0, crouch: 1, shift: 0, gx: NaN, gy: NaN, gz: NaN, v: 0, ph: 0 };
    g.uState = { x: PITCH.length + 1.9, y: 0.18, hd: Math.PI, sig: null, sigT: 0, lean: 0, v: 0, ph: 0 };
    g.nsState = { x: PITCH.length - 1.0, y: 1.1, hd: Math.PI, v: 0, ph: 0, run: 0 };
    g.bwState = { x: 0, y: 0, hd: Math.PI, v: 0, ph: 0 };
    return g;
  }

  function destroy() {
    if (!G) return;
    for (const f of G.figures) f.dispose();
    for (const m of G.res.materials) m.dispose();
    G.kit.dispose();
    for (const x of G.geos) x.dispose();
    for (const x of G.mats) x.dispose();
    G.bats.dispose(); G.stumps.dispose();
    G.root.removeFromParent();
    group.clear();
    G = null;
  }

  // =================================================================================================================
  // Coordinates
  // =================================================================================================================
  const toScene = (x, y, z, out) => out.set(OX + x, TZ + z, -(OY + y));
  const _C = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qc = new THREE.Quaternion().setFromRotationMatrix(_C);
  const _p3 = new THREE.Vector3(), _s3 = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
  /** Bat pose (pitch frame) -> instance matrix in the pitch group. */
  function batMatrix(pose, out) {
    _q.set(pose.q[0], pose.q[1], pose.q[2], pose.q[3]).premultiply(_qc);
    _p3.set(pose.p[0], pose.p[2], -pose.p[1]);
    return out.compose(_p3, _q, _s3);
  }

  // =================================================================================================================
  // Prediction path (the delivery as the physics will play it) and the post-contact flight for fielding
  // =================================================================================================================
  function pathAt(P, t, out) {
    if (!P.n) { out[0] = 0; out[1] = 0; out[2] = 0; return out; }
    if (t <= P.t[0]) { out[0] = P.x[0]; out[1] = P.y[0]; out[2] = P.z[0]; return out; }
    let lo = 0, hi = P.n - 1;
    if (t >= P.t[hi]) { out[0] = P.x[hi]; out[1] = P.y[hi]; out[2] = P.z[hi]; return out; }
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.t[m] <= t) lo = m; else hi = m; }
    const u = (t - P.t[lo]) / (P.t[hi] - P.t[lo]);
    out[0] = lerp(P.x[lo], P.x[hi], u); out[1] = lerp(P.y[lo], P.y[hi], u); out[2] = lerp(P.z[lo], P.z[hi], u);
    return out;
  }
  function pathTimeAtX(P, x) {
    for (let i = 1; i < P.n; i++) if (P.x[i] <= x) { const u = (P.x[i - 1] - x) / Math.max(1e-6, P.x[i - 1] - P.x[i]); return lerp(P.t[i - 1], P.t[i], u); }
    return NaN;
  }
  function predict(from, t0) {
    const P = G.path, s = copyBall(G.pred, from);
    P.n = 0; P.bounceX = NaN;
    let k = 0;
    while (P.n < P.t.length && s.t - from.t < 2.6 && s.x > -4) {
      stepBall(s, STEP);
      if (++k % 4) continue;
      P.t[P.n] = t0 + (s.t - from.t); P.x[P.n] = s.x; P.y[P.n] = s.y; P.z[P.n] = s.z; P.n++;
    }
    P.bounceX = s.bounceX;
  }
  /** After the bat: where the ball goes with nobody stopping it (16 ms samples, up to 9 s). */
  function predictFlight(from) {
    const F = G.fly, s = copyBall(G.pred, from);
    F.n = 0; F.bounceT = Infinity; F.ropeT = Infinity; F.ropeAir = false;
    const b0 = s.bounces;
    let acc = 0;
    while (F.n < F.t.length && s.t - from.t < 9) {
      stepBall(s, STEP);
      if (s.bounces > b0 && F.bounceT === Infinity) F.bounceT = s.t - from.t;
      if (F.ropeT === Infinity && rope.k(s.x, s.y) >= 1) { F.ropeT = s.t - from.t; F.ropeAir = s.bounces === b0 && s.z > 0.2; }
      acc += STEP;
      if (acc >= 1 / 60) {
        acc -= 1 / 60;
        F.t[F.n] = s.t - from.t; F.x[F.n] = s.x; F.y[F.n] = s.y; F.z[F.n] = s.z; F.n++;
      }
      if (s.rolling && Math.hypot(s.vx, s.vy) < 0.05) break;
      if (F.ropeT < Infinity && s.t - from.t > F.ropeT + 0.3) break;
    }
  }

  // =================================================================================================================
  // Match flow
  // =================================================================================================================
  const M = {
    phase: 'idle', simT: 0, scale: 1, plan: null, type: 'fast', ballNo: 0, rng: mulberry32(7), delivery: null,
    swing: null, stroke: null, contact: null, outcome: null, deadT: 0, betweenT: 0, match: createMatch('nets'),
    releaseT: 0, release: [0, 0, 0], speedKmh: 0, timing: null, shotName: '', bowled: -1, caught: null, fielding: null,
    paused: false, lastReplay: null, auto: false, wide: false, noBall: false, acc: 0, contactT: NaN, live: false,
  };

  function bowlerTypeFor(n) {
    if (settings.bowler !== 'mix') return settings.bowler;
    return MIX[Math.floor(n / 6) % MIX.length];
  }

  /** Choose the next delivery: type, speed, length and line, swing / spin. Deterministic per ball. */
  function chooseDelivery(n) {
    const rng = mulberry32(0x5eed + n * 7919);
    const type = bowlerTypeFor(n);
    const T = BOWLER_TYPES[type];
    const os = offSign(settings.hand);
    const spin = type === 'offspin' || type === 'legspin';
    const plans = spin
      ? [['good length', 3.6, 0.2, 5], ['full', 2.3, 0.05, 2], ['flighted outside off', 3.1, 0.55, 2], ['quicker, straighter', 4.2, -0.05, 1]]
      : [['good length outside off', 6.4, 0.18, 5], ['full on the stumps', 4.2, 0.0, 2], ['yorker', 1.0, 0.0, 1], ['short ball', 10.6, 0.05, 1], ['back of a length', 8.2, 0.3, 2], ['full on the pads', 3.6, -0.18, 1]];
    let tot = 0; for (const p of plans) tot += p[3];
    let r = rng() * tot, pick = plans[0];
    for (const p of plans) { if ((r -= p[3]) <= 0) { pick = p; break; } }
    const [label, len, line] = pick;
    const wide = rng() < 0.03;
    const noBall = !wide && rng() < 0.025;
    const lineY = (wide ? 1.25 : line + (rng() - 0.5) * 0.12) * os;   // + off side
    const lenX = len + (rng() - 0.5) * (spin ? 0.5 : 0.9);
    const kmh = lerp(T.speed[0], T.speed[1], rng());
    let seam = 0, w = [0, 0, 0], seamDev = 0;
    const armSign = settings.arm === 'left' ? -1 : 1;
    if (type === 'swing') {
      const out = rng() < 0.6;                       // outswing (away from the bat) or inswing
      seam = (out ? 1 : -1) * os * 0.36;
      seamDev = (rng() - 0.5) * 0.5;
    } else if (type === 'fast') {
      seam = (rng() - 0.5) * 0.14;
      seamDev = (rng() - 0.5) * 0.7;
      w = [0, -35, 0];                               // backspin keeps a fast ball skidding on
    } else if (spin) {
      // off-break from a right-armer turns from off to leg; a leg-break the other way (a left-armer mirrors)
      // turn direction d (+y / -y); side-spin about the line of flight: the bottom of the ball moves against d, so
      // friction at the bounce throws it towards d (about 4-5 degrees off a dry strip)
      const into = (type === 'offspin' ? 1 : -1) * armSign;
      const d = into * -os;
      w = [-d * 170, 50, -d * 30];
      seamDev = d * (type === 'legspin' ? 0.25 : 0.15);
    }
    return { n, type, label, len: lenX, lineY, kmh, seam, w, seamDev, wide, noBall, side: settings.wicket, arm: settings.arm };
  }

  function newMatch() {
    M.match = createMatch(settings.format);
    M.ballNo = 0;
    if (G) { setupField(); syncScore(); }
    M.phase = 'between'; M.betweenT = 1.2;
    ui?.setBall({ shot: 'Take guard', speed: null });
  }

  function setupField() {
    const os = offSign(settings.hand);
    const d = chooseDelivery(M.ballNo);
    const spin = d.type === 'offspin' || d.type === 'legspin';
    const F = spin ? FIELD.spin : FIELD.pace;
    G.fState.forEach((f, i) => {
      const [x, y] = F[i];
      // FIELD lists the off side as -y for a right-hander; a left-hander mirrors
      f.homeX = x; f.homeY = os < 0 ? y : -y;
      if (!M.live) { f.x = x; f.y = f.homeY; }
      f.hd = Math.atan2(-f.homeY, 0.5 - f.homeX);
      f.act = 'idle'; f.v = 0;
    });
    const K = G.kState;
    // standing up to the stumps for the spinners, well back (a touch towards the slips) for pace
    K.x = spin ? -0.85 : -15.5; K.y = spin ? 0 : 0.3 * os; K.crouch = spin ? 1 : 0.8;
  }

  function startDelivery() {
    const d = chooseDelivery(M.ballNo);
    M.delivery = d; M.type = d.type;
    M.plan = planBowler({ type: d.type, arm: d.arm, side: d.side, hs: G.bowler.hs });
    if (d.noBall) { const sh = 0.32; for (const c of M.plan.contacts) if (c.kind === 'back' || c.kind === 'front' || c.kind === 'follow' || c.kind === 'settle') c.a += sh; for (const k of M.plan.keys) if (k.t >= -0.01) k.a += sh; M.plan.aF += sh; }
    M.simT = M.plan.t0 - 0.6;
    M.phase = 'runup';
    M.swing = null; M.stroke = null; M.contact = null; M.outcome = null; M.bowled = -1; M.caught = null; M.fielding = null;
    M.timing = null; M.shotName = ''; M.contactT = NaN; M.acc = 0; M.live = true; M.pendingSwipe = null;
    M.release = null;
    resetStumps();
    G.uState.sig = null;
    G.recN = 0; G.recHead = 0; G.trail.visible = false; G.mark.visible = false;
    setupField();
    const spin = d.type === 'offspin' || d.type === 'legspin';
    ui?.setBall({ shot: mode === 'tour' ? `${BOWLER_TYPES[d.type].label}` : 'Watch the bowler', speed: null,
      bowler: `${BOWLER_TYPES[d.type].label} · ${d.arm === 'left' ? 'left' : 'right'} arm ${d.side === 'round' ? 'round' : 'over'} the wicket${settings.assist === 'learner' ? ` · ${d.label}` : ''}` });
    ui?.setTiming(null);
    // fielders walk in with the bowler
    void spin;
  }

  /** Pre-compute the release point by posing the bowler at release, then solve the launch for the chosen spot. */
  function prepareRelease() {
    const d = M.delivery, plan = M.plan;
    bowlerPose(G.pose, plan, plan.tR);
    G.bowler.apply(G.pose);
    const rel = ballInHand(G.bowler, plan, [0, 0, 0]);
    const v = [0, 0, 0];
    const target = [d.len, d.lineY];
    solveRelease(rel, target, d.kmh / KMH, d.w, d.seam, v);
    M.release = { p: rel, v };
  }

  function releaseBall() {
    if (!M.release) prepareRelease();
    const s = G.ballS;
    const { p, v } = M.release;
    const d = M.delivery;
    s.x = p[0]; s.y = p[1]; s.z = p[2]; s.vx = v[0]; s.vy = v[1]; s.vz = v[2];
    s.wx = d.w[0]; s.wy = d.w[1]; s.wz = d.w[2]; s.seam = d.seam; s.seamDev = d.seamDev;
    s.bounces = 0; s.rolling = false; s.hitBat = false; s.t = 0; s.bounceX = NaN; s.bounceY = NaN; s.bounceT = NaN;
    M.releaseT = M.simT;
    M.speedKmh = d.kmh;
    predict(s, M.simT);
    M.phase = 'live';
    ui?.setBall({ speed: d.kmh });
    if (M.auto) autoBat();
  }

  // ---- strokes ------------------------------------------------------------------------------------------------------
  /** A stroke from any input. realLead: seconds (real time) until the batter means to meet the ball. */
  function playStroke(stroke, realLead = 0.14) {
    if (!G || mode !== 'bat' && !M.auto) return false;
    if (M.swing || M.stroke) return false;
    if (!(M.phase === 'live' || (M.phase === 'runup' && M.simT > M.plan.tR - 0.4))) return false;
    if (M.phase === 'live' && G.ballS.x < -0.4) return false;
    M.stroke = stroke;
    if (stroke.kind === 'leave') { M.shotName = 'Leave'; ui?.setBall({ shot: 'Leave' }); return true; }
    if (M.phase !== 'live') { M.queued = { stroke, realLead, at: performance.now() }; return true; }
    planStroke(stroke, realLead);
    return true;
  }

  function planStroke(stroke, realLead) {
    const tContact = M.simT + Math.max(0.02, realLead) * M.scale;
    const lat = settings.assist === 'learner' ? 0 : (M.rng() - 0.5) * (settings.assist === 'match' ? 0.05 : 0.025);
    M.swing = planSwing(stroke, settings.hand, tContact, G.path, { assist: ASSIST[settings.assist].assist, lateralError: lat });
    if (M.swing) {
      M.timing = clamp(M.swing.early / 0.07, -1, 1);
      ui?.setTiming(M.timing);
      // the downswing starts from where the bat is now
      copyPose(G.batFrom, G.batPose);
      M.swingBlend0 = M.simT;
    }
  }

  function autoBat() {
    // the tour's batter: a sensible stroke for the length, decent timing
    const d = M.delivery, rng = mulberry32(0xbad + d.n * 31);
    const os = offSign(settings.hand);
    const short = d.len > 8, wideOff = d.lineY * os > 0.45;
    let stroke;
    if (rng() < 0.16) stroke = { kind: 'leave' };
    else if (short) stroke = wideOff ? { kind: 'cut', aim: 80, power: 0.8, loft: 0 } : { kind: 'pull', aim: -65, power: 0.8, loft: 0.2 };
    else if (rng() < 0.3) stroke = { kind: 'defence', aim: 0, power: 0.2, loft: 0 };
    else stroke = { kind: 'drive', aim: wideOff ? 50 : d.lineY * os < -0.1 ? -30 : 0, power: 0.6 + rng() * 0.4, loft: rng() < 0.25 ? 0.8 : 0 };
    const tArr = G.path.timeAtX(stroke.kind === 'cut' || stroke.kind === 'pull' ? 0.82 : d.len > 6.2 ? 1.05 : 1.65);
    const err = (rng() - 0.5) * 0.04;
    M.autoStroke = { stroke, at: tArr - 0.16 + err, lead: 0.16 };
  }

  // ---- bat pose over time -----------------------------------------------------------------------------------------
  const STANCE = { grip: [1.03, 0.13, 0.8], toe: [0.96, -0.02, 0.05] };
  const _ax = [0, 0, 0], _gp = [0, 0, 0];
  function stancePose(out) {
    const os = offSign(settings.hand);
    _gp[0] = STANCE.grip[0]; _gp[1] = -os * STANCE.grip[1]; _gp[2] = STANCE.grip[2];
    _ax[0] = STANCE.toe[0] - _gp[0]; _ax[1] = -os * STANCE.toe[1] - _gp[1]; _ax[2] = STANCE.toe[2] - _gp[2];
    return batFromAxis(_gp, _ax, [1, 0.25 * os, 0], out);
  }
  function backliftPose(out, high = 0) {
    const os = offSign(settings.hand);
    _gp[0] = 0.98; _gp[1] = -os * (0.24 + 0.05 * high); _gp[2] = 1.12 + 0.3 * high;
    _ax[0] = -0.55; _ax[1] = os * 0.35; _ax[2] = 0.75 + 0.3 * high;
    return batFromAxis(_gp, _ax, [0.3, os * 0.9, -0.2], out);
  }
  const _pa = makeBatPose(), _pb = makeBatPose();
  /** The bat at sim time t (plan clock), for drawing and for the collision sweep. */
  function batPoseAt(t, out) {
    const plan = M.plan;
    if (M.swing) {
      const sw = M.swing;
      const a = swingAngle(sw, t);
      swingPoseAt(sw, a, out);
      // ease in from wherever the bat was when the stroke began
      const u = smooth(M.swingBlend0, Math.max(M.swingBlend0 + 0.05, sw.t0 + 0.03), t);
      if (u < 1) lerpPose(G.batFrom, out, u, out);
      return out;
    }
    if (tracked.ok && trackingMode !== 'off') { copyPose(out, tracked.pose); return out; }
    const lift = plan ? smooth(plan.tR - 0.45, plan.tR - 0.05, t) : 0;
    const leave = M.stroke?.kind === 'leave' ? smooth(0, 0.25, t - (M.releaseT || 0) - 0.15) : 0;
    stancePose(_pa);
    if (lift <= 0 && leave <= 0) return copyPose(out, _pa);
    backliftPose(_pb, leave);
    return lerpPose(_pa, _pb, Math.max(lift, leave), out);
  }

  // ---- stumps -------------------------------------------------------------------------------------------------------
  function resetStumps() {
    const gap = PITCH.stumpGap;
    G.stumpState.forEach((s, i) => {
      s.live = false; s.vx = s.vy = s.vz = 0; s.wx = s.wy = 0; s.rx = s.ry = 0;
      if (i < 3) { s.x = 0; s.y = (i - 1) * gap; s.z = 0; }
      else { s.x = 0; s.y = (i === 3 ? -0.5 : 0.5) * gap; s.z = PITCH.stumpH + 0.008; }
    });
    writeStumps();
  }
  const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _se = new THREE.Euler(), _ss = new THREE.Vector3(), _sp = new THREE.Vector3();
  function writeStumps() {
    for (let i = 0; i < 5; i++) {
      const s = G.stumpState[i];
      if (i < 3) {
        // rotate about the base: rx (towards -y), ry (towards -x)
        _se.set(s.rx, 0, s.ry, 'XYZ'); _sq.setFromEuler(_se);
        _ss.set(PITCH.stumpR, PITCH.stumpH, PITCH.stumpR);
        const h = PITCH.stumpH / 2;
        _sp.set(0, h, 0).applyQuaternion(_sq).add(_v.set(s.x, s.z, -s.y));
        _sm.compose(_sp, _sq, _ss);
      } else {
        _se.set(Math.PI / 2 + s.rx, 0, s.ry, 'XYZ'); _sq.setFromEuler(_se);
        _ss.set(0.0075, PITCH.stumpGap * 0.98, 0.0075);
        _sp.set(s.x, s.z, -s.y);
        _sm.compose(_sp, _sq, _ss);
      }
      G.stumps.setMatrixAt(i, _sm);
    }
    G.stumps.instanceMatrix.needsUpdate = true;
  }
  function hitStumps(idx, s) {
    const sp = Math.hypot(s.vx, s.vy);
    G.stumpState.forEach((st, i) => {
      const k = i === idx ? 1 : i < 3 ? 0.35 : 0.9;
      st.live = true;
      if (i < 3) { st.wy = -clamp(sp * 0.4, 2, 9) * k * Math.sign(-s.vx || -1); st.wx = s.vy * 0.25 * k + (i - 1) * 0.6 * k; }
      else { st.vx = s.vx * 0.22 + (M.rng() - 0.5) * 1.5; st.vy = s.vy * 0.2 + (i === 3 ? -1 : 1) * 1.1; st.vz = 2.6 + M.rng() * 1.6; st.wx = 18 * (M.rng() - 0.5); st.wy = 22 * (M.rng() - 0.5); }
    });
    sound('stumps', 1);
  }
  function stepStumps(dt) {
    let any = false;
    for (let i = 0; i < 5; i++) {
      const s = G.stumpState[i];
      if (!s.live) continue;
      any = true;
      if (i < 3) {
        // a falling stick: tip angle accelerates under gravity once knocked, stops lying on the ground
        const ang = Math.hypot(s.rx, s.ry);
        const gacc = 3 * 9.81 / (2 * PITCH.stumpH) * Math.sin(Math.min(ang, 1.5));
        const d0 = ang > 1e-4 ? s.rx / ang : Math.sign(s.wx || 1e-3) * 0.3, d1 = ang > 1e-4 ? s.ry / ang : Math.sign(s.wy || 1e-3);
        s.wx += d0 * gacc * dt; s.wy += d1 * gacc * dt;
        s.rx += s.wx * dt; s.ry += s.wy * dt;
        if (Math.hypot(s.rx, s.ry) > 1.45) { const k = 1.45 / Math.hypot(s.rx, s.ry); s.rx *= k; s.ry *= k; s.wx *= -0.15; s.wy *= -0.15; if (Math.hypot(s.wx, s.wy) < 0.3) s.live = false; }
      } else {
        s.vz -= 9.81 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        s.rx += s.wx * dt; s.ry += s.wy * dt;
        if (s.z < 0.008) { s.z = 0.008; s.vz = -s.vz * 0.3; s.vx *= 0.6; s.vy *= 0.6; s.wx *= 0.5; s.wy *= 0.5; if (Math.abs(s.vz) < 0.3) { s.vz = 0; if (Math.hypot(s.vx, s.vy) < 0.1) s.live = false; } }
      }
    }
    if (any) writeStumps();
  }

  // ---- fielding -----------------------------------------------------------------------------------------------------
  const runDist = (T) => (T <= 0 ? 0 : T < 1 ? 3.4 * T * T : 3.4 + 6.8 * (T - 1));
  function planFielding() {
    predictFlight(G.ballS);
    const F = G.fly, rng = mulberry32(0xf1e1d + M.ballNo * 13);
    const people = G.fState.map((f, i) => ({ who: i, x: f.x, y: f.y, react: 0.32 }));
    people.push({ who: 'keeper', x: G.kState.x, y: G.kState.y, react: 0.15 });
    let best = null;
    // catches: before the first bounce, at a catchable height
    for (let i = 0; i < F.n; i++) {
      const t = F.t[i];
      if (t >= F.bounceT || t >= F.ropeT) break;
      const z = F.z[i];
      if (z > 2.9 || z < 0.15) continue;
      for (const p of people) {
        const d = Math.hypot(F.x[i] - p.x, F.y[i] - p.y) - (p.who === 'keeper' ? 1.4 : 1.15);
        const margin = (t - p.react) - inverseRun(Math.max(0, d));
        if (margin >= 0 && (!best || t < best.t)) best = { kind: 'catch', who: p.who, i, t, margin, x: F.x[i], y: F.y[i], z };
      }
      if (best) break;
    }
    if (best) {
      const hard = clamp(1 - best.margin / 0.6, 0, 1) * 0.5 + clamp((speedOf(G.ballS) - 22) / 25, 0, 0.3);
      best.held = rng() > hard * 0.85;
      if (!best.held) best = null;
    }
    if (!best) {
      // ground fielding before the rope
      for (let i = 0; i < F.n && !best; i++) {
        const t = F.t[i];
        if (t >= F.ropeT) break;
        if (F.z[i] > 0.9 || t < F.bounceT && F.z[i] > 0.4) continue;
        for (const p of people) {
          const d = Math.hypot(F.x[i] - p.x, F.y[i] - p.y) - 0.7;
          const margin = (t - p.react) - inverseRun(Math.max(0, d));
          if (margin >= 0) { best = { kind: 'field', who: p.who, i, t, margin, x: F.x[i], y: F.y[i], z: F.z[i] }; break; }
        }
      }
      if (!best && F.n) {
        if (F.ropeT < Infinity) best = { kind: F.ropeAir ? 'six' : 'four', t: F.ropeT };
        else { const i = F.n - 1; let bp = people[0], bd = Infinity; for (const p of people) { const d = Math.hypot(F.x[i] - p.x, F.y[i] - p.y); if (d < bd) { bd = d; bp = p; } } best = { kind: 'field', who: bp.who, i, t: F.t[i] + Math.max(0, inverseRun(bd - 0.7) + bp.react - F.t[i]), x: F.x[i], y: F.y[i], z: 0.04 }; }
      }
    }
    M.fielding = best;
    if (best) best.t0 = M.simT;
    if (best && best.kind !== 'four' && best.kind !== 'six') {
      // runs: by how long the ball takes to get back to a keeper standing up at the stumps
      const throwDist = Math.hypot(best.x - 0, best.y);
      best.runs = best.kind === 'catch' ? 0 : runsFromFielding(best.t + 0.45, Math.min(throwDist, Math.hypot(best.x - PITCH.length, best.y)));
      if (best.who !== 'keeper') {
        const f = G.fState[best.who];
        f.goalX = best.x; f.goalY = best.y; f.act = 'run'; f.run = 1; f.arrive = M.simT + best.t;
      }
    }
  }
  function inverseRun(d) { return d < 3.4 ? Math.sqrt(d / 3.4) : 1 + (d - 3.4) / 6.8; }

  // =================================================================================================================
  // Per-frame simulation
  // =================================================================================================================
  const _rel = [0, 0, 0], _o3 = [0, 0, 0], _o4 = [0, 0, 0];
  function simulate(realDt) {
    const plan = M.plan;
    // time scale assist: slows the world as the ball arrives (never the bowler's run-up)
    const want = (M.phase === 'live' && !M.contact && G.ballS.x > -2) || (M.phase === 'runup' && M.simT > plan.tR - 0.35) ? ASSIST[settings.assist].scale : 1;
    M.scale += (want - M.scale) * Math.min(1, realDt * 6);
    const dt = realDt * M.scale;
    // queued key stroke from before release / tour batter
    if (M.phase === 'live' && M.queued) { const q = M.queued; M.queued = null; planStroke(q.stroke, Math.max(0.05, q.realLead - (performance.now() - q.at) / 1000)); }
    if (M.autoStroke && M.phase === 'live' && M.simT >= M.autoStroke.at) { const a = M.autoStroke; M.autoStroke = null; M.stroke = a.stroke; if (a.stroke.kind !== 'leave') planStroke(a.stroke, a.lead / Math.max(0.1, M.scale)); }
    if (M.phase === 'runup') {
      if (!M.release && M.simT > plan.tR - 0.5) prepareRelease();
      M.simT += dt;
      if (M.simT >= plan.tR) { M.simT = plan.tR; releaseBall(); }
    } else if (M.phase === 'live' || M.phase === 'inplay') {
      M.acc += dt;
      const s = G.ballS;
      while (M.acc >= STEP) {
        M.acc -= STEP;
        const t1 = M.simT + STEP;
        const x0 = s.x, y0 = s.y, z0 = s.z;
        const b0 = s.bounces;
        if (M.phase === 'live') batPoseAt(M.simT, G.batPrev);
        stepBall(s, STEP);
        M.simT = t1;
        if (s.bounces > b0 && s.vz > 0.6 && b0 < 3) sound('bounce', clamp(s.vz / 6, 0.15, 1));
        if (M.phase === 'live') {
          batPoseAt(M.simT, G.batPose);
          if (!s.hitBat && collideBat(s, x0, y0, z0, G.batPrev, G.batPose, STEP, M.swing ? M.swing.soft : 0.6)) onContact();
          else if (!s.hitBat || s.vx < 0) {
            const hit = M.bowled < 0 && s.x < 0.4 && s.x > -0.4 ? collideStumps(s, x0, y0, z0, 0) : -1;
            if (hit >= 0) {
              M.bowled = hit; hitStumps(hit, s);
              s.vx *= -0.25; s.vy *= 0.5; s.vz *= 0.5;
              endBall(s.hitBat ? { wicket: 'bowled', label: 'Played on!' } : { wicket: 'bowled', label: 'Bowled!' });
              break;
            }
          }
          // the keeper takes it
          if (M.phase === 'live' && s.x < G.kState.x + 0.35) {
            const K = G.kState;
            // the gloves cover ~1.5 m either side (a dive) up to head height; a ball on the second bounce is gathered too
            if (Math.abs(s.y - (K.y + K.shift)) < 1.5 && s.z < 2.4) { M.caught = s.hitBat ? 'keeper' : null; endBall(s.hitBat ? { wicket: 'caught', label: 'Caught behind!' } : { runs: 0, label: M.stroke?.kind === 'leave' ? 'Left alone' : M.swing ? 'Beaten!' : 'Through to the keeper', quiet: true }); s.held = 'keeper'; break; }
          }
          if (s.x < -25 || s.t > 4) { endBall({ runs: 0, label: 'Past everyone' }); break; }
        } else if (M.phase === 'inplay') {
          const Fb = M.fielding;
          if (Fb && Fb.kind !== 'four' && Fb.kind !== 'six' && M.simT - Fb.t0 >= Fb.t) {
            if (Fb.kind === 'catch') { endBall({ wicket: 'caught', label: 'Caught!', catcher: Fb.who }); s.held = Fb.who; break; }
            // fielded: the fielder gathers and throws
            s.held = Fb.who;
            if (Fb.who !== 'keeper') { const f = G.fState[Fb.who]; f.act = 'stoop'; f.actT = 0; f.v = 0; }
            endBall({ runs: Fb.runs, label: Fb.runs ? `${Fb.runs} run${Fb.runs > 1 ? 's' : ''}` : 'Fielded', fielded: true });
            break;
          }
          if (Fb && (Fb.kind === 'four' || Fb.kind === 'six') && M.simT - Fb.t0 >= Fb.t) {
            endBall({ runs: Fb.kind === 'six' ? 6 : 4, boundary: Fb.kind === 'six' ? 6 : 4, label: Fb.kind === 'six' ? 'SIX!' : 'FOUR!' });
            break;
          }
        }
      }
    } else if (M.phase === 'dead') {
      M.simT += dt;
      M.deadT += realDt;
      // a thrown-in ball flies to the keeper
      const th = M.throwIn;
      if (th) {
        const u = clamp((M.simT - th.t0) / th.T, 0, 1);
        if (M.simT >= th.t0) {
          const s = G.ballS; s.held = null;
          s.x = lerp(th.x0, th.x1, u); s.y = lerp(th.y0, th.y1, u); s.z = lerp(th.z0, th.z1, u) + Math.sin(Math.PI * u) * th.arc;
          if (u >= 1) { s.held = 'keeper'; M.throwIn = null; }
        }
      }
      const minDead = M.outcome?.wicket || M.outcome?.boundary ? 2.6 : 1.6;
      if (M.deadT > minDead && !M.throwIn) afterBall();
    } else if (M.phase === 'between') {
      M.betweenT -= realDt;
      M.simT += dt;
      if (M.betweenT <= 0) {
        if (M.match.done) { M.phase = 'over'; ui?.toast(M.match.result || 'Innings over', 'New innings starts a fresh one', 4000); }
        else startDelivery();
      }
    }
    stepStumps(dt);
  }

  function onContact() {
    const s = G.ballS, c = s.contact;
    M.contact = { t: M.simT, face: c.face, x: c.x, y: c.y, z: c.z };
    M.contactT = M.simT;
    const axis = qRotate(G.batPose.q, 0, 1, 0, [0, 0, 0]);
    const info = { contact: true, swung: Boolean(M.swing), face: c.face, exit: [s.vx, s.vy, s.vz], exitSpeed: speedOf(s), batAxis: axis, contactZ: c.z, hand: settings.hand, batSpeed: c.batSpeed, intent: M.stroke?.kind };
    const shot = classifyShot(info);
    M.shotName = shot.name;
    const quality = c.face === 1 ? clamp(c.e / 0.5, 0, 1) : 0.35;
    sound('bat', quality, c.batSpeed);
    ui?.setBall({ shot: shot.name });
    if (M.swing) ui?.setTiming(M.timing);
    M.phase = 'inplay';
    planFielding();
    // edges carrying to the keeper / slips are taken there; fielders react
    for (const f of G.fState) { if (f.act !== 'run') { f.act = 'look'; } }
    if (settings.follow === 'on' && camId === 'pov' && mode === 'bat' && speedOf(s) > 9) { followCam = true; followT = 0; }
  }

  function endBall(o) {
    if (M.phase === 'dead') return;
    M.phase = 'dead'; M.deadT = 0; M.outcome = o;
    const d = M.delivery;
    const res = { runs: o.runs || 0, extra: d.wide ? 'wide' : d.noBall ? 'noball' : null, wicket: o.wicket || null, boundary: o.boundary || 0 };
    if (d.wide && !M.contact && !o.wicket) res.extra = 'wide';
    if (d.noBall && res.wicket) res.wicket = null;           // no wicket off a no-ball
    const r = recordBall(M.match, res);
    M.lastResult = { ...res, label: o.label, symbol: r.symbol };
    // umpire
    const U = G.uState;
    U.sig = res.wicket ? 'out' : res.boundary === 6 ? 'six' : res.boundary === 4 ? 'four' : res.extra === 'wide' ? 'wide' : res.extra === 'noball' ? 'noball' : null;
    U.sigT = 0;
    if (U.sig === 'out' && res.wicket === 'bowled') U.sig = null; // bowled needs no signal
    // throw-in after a fielded ball
    if (o.fielded && M.fielding && M.fielding.who !== 'keeper') {
      const f = M.fielding, s = G.ballS;
      const toKeeper = Math.hypot(f.x, f.y) < Math.hypot(f.x - PITCH.length, f.y);
      const x1 = toKeeper ? -0.6 : PITCH.length + 0.6, y1 = toKeeper ? 0.3 : -0.3;
      const dist = Math.hypot(x1 - f.x, y1 - f.y);
      M.throwIn = { t0: M.simT + 0.75, T: dist / 26, x0: f.x, y0: f.y, z0: 1.9, x1, y1, z1: 1.0, arc: dist * 0.045 };
      const F = G.fState[f.who]; F.throwAt = M.simT + 0.45; F.throwHd = Math.atan2(y1 - f.y, x1 - f.x);
      G.kState.x = -0.7; G.kState.crouch = 0;
      void s;
    }
    let sub = '';
    if (r.milestone) { sub = `${r.milestone} for the batter!`; sound('applause', 1); }
    else if (res.boundary) sound('applause', res.boundary === 6 ? 0.9 : 0.6);
    else if (res.wicket) sound('applause', 0.35);
    if (!o.quiet || res.extra) {
      const head = res.extra === 'wide' ? 'Wide' : res.extra === 'noball' ? 'No ball' : o.label;
      ui?.toast(head, sub || (M.shotName && !res.wicket ? M.shotName : ''), res.boundary || res.wicket ? 2200 : 1400);
    }
    if (!M.contact && !o.wicket) ui?.setBall({ shot: o.label });
    syncScore();
    const wantReplay = settings.replays === 'on' || (settings.replays === 'wickets' && (res.wicket || res.boundary));
    M.replayAfter = wantReplay && mode === 'bat';
    M.lastReplay = { n: G.recN };
  }

  function afterBall() {
    M.live = false;
    followCam = false;
    M.swing = null; M.stroke = null;          // back into the stance for the next ball
    if (M.replayAfter) { M.replayAfter = false; startReplay(); return; }
    M.phase = 'between';
    M.betweenT = mode === 'tour' ? 1.5 : 1.1;
    M.ballNo++;
    G.ballS.held = 'bowler';
    G.kState.crouch = 1;
  }

  function syncScore() {
    const m = M.match;
    const f = m.format;
    const ch = chaseState(m);
    const title = `HIMSHIKHAR · ${f.label.toUpperCase()}`;
    const extra = ch ? `need ${ch.need} from ${ch.balls}` : Number.isFinite(f.overs) ? `of ${f.overs} ov` : '';
    ui?.setScore(m, title, extra);
    updateScoreboard();
  }

  // =================================================================================================================
  // Figures each frame
  // =================================================================================================================
  const _bp = [0, 0, 0];
  function poseFigures(time, realDt) {
    const P = G.pose, plan = M.plan, t = M.simT, os = offSign(settings.hand);
    const ball = G.ballS;
    // --- bowler
    const B = G.bwState;
    if (plan && (M.phase === 'runup' || t < plan.tEnd - 0.3)) {
      bowlerPose(P, plan, Math.max(plan.t0 - 0.5, t));
      B.x = P.bx; B.y = P.by; B.hd = Math.PI; B.v = 0;
    } else {
      // walk back to the mark (or stand there)
      const mark = M.plan ? M.plan.contacts[0] : null;
      const mx = mark ? PITCH.length - mark.a : 40, my = mark ? M.plan.mirror * M.plan.lAt(mark.a, -5) : -0.8;
      const dx = mx - B.x, dy = my - B.y, d = Math.hypot(dx, dy);
      const sp = d > 0.4 ? Math.min(3.0, d) : 0;
      if (d > 0.4) B.hd = Math.atan2(dy, dx); else B.hd += wrapAngle(Math.PI - B.hd) * Math.min(1, realDt * 3);
      B.v += (sp - B.v) * Math.min(1, realDt * 3);
      B.x += Math.cos(B.hd) * B.v * realDt; B.y += Math.sin(B.hd) * B.v * realDt;
      B.ph = (B.ph + realDt / gaitCycle(B.v)) % 1;
      gaitPose(P, B, G.bowler.hs);
      if (M.phase === 'between' && M.betweenT < 0.05 && d > 0.5) { B.x = mx; B.y = my; }
    }
    G.bowler.apply(P);
    // --- ball (in the bowler's hand, flying, or held)
    if (M.phase === 'runup' || M.phase === 'between' || M.phase === 'over' || M.phase === 'idle' || ball.held === 'bowler') {
      if (plan && M.phase === 'runup') ballInHand(G.bowler, plan, _bp);
      else G.bowler.palm(plan?.mirror < 0 ? 0 : 1, _bp, 0.03);
      G.ball.position.set(_bp[0], _bp[2], -_bp[1]);
    } else if (ball.held === 'keeper') {
      G.keeper.palm(1, _bp, 0.02); G.ball.position.set(_bp[0], _bp[2], -_bp[1]);
    } else if (typeof ball.held === 'number' && !M.throwIn) {
      const f = G.figures[G.figures.indexOf(G.fielders[ball.held])];
      f.palm(1, _bp, 0.03); G.ball.position.set(_bp[0], _bp[2], -_bp[1]);
    } else G.ball.position.set(ball.x, ball.z, -ball.y);
    // ball spin (visual)
    if (M.phase === 'live' || M.phase === 'inplay') {
      const w = Math.hypot(ball.wx, ball.wy, ball.wz);
      if (w > 0.1) { _v.set(ball.wx, ball.wz, -ball.wy).normalize(); _q.setFromAxisAngle(_v, w * realDt * M.scale); G.ball.quaternion.premultiply(_q); }
    }
    // --- striker
    const bat = G.batPose;
    if (M.phase !== 'live' && M.phase !== 'inplay') batPoseAt(t, bat);
    const sw = M.swing;
    const front = _front, back = _back;
    front[0] = 1.42; front[1] = 0.3 * -os; front[2] = 0; front[3] = 0;
    back[0] = 0.86; back[1] = 0.34 * -os; back[2] = 0; back[3] = 0;
    const stb = _stb;
    stb.hand = settings.hand; stb.stride = 0; stb.low = 0; stb.open = 0; stb.lean = 0; stb.bend = 0; stb.shiftX = 0; stb.shiftY = 0; stb.hdYaw = 0; stb.hdPitch = 0;
    if (sw) {
      const k = smooth(sw.t0 - 0.12, sw.tContact - 0.05, t);
      if (sw.frontFoot) {
        const fx = clamp(sw.C[0] - 0.3, 1.3, 2.25), fy = sw.C[1] + 0.24 * -os;
        front[0] = lerp(1.42, fx, k); front[1] = lerp(front[1], fy, k); front[2] = Math.sin(Math.PI * k) * 0.08;
        stb.stride = k; stb.lean = 0.25 * k;
      } else {
        back[0] = lerp(0.86, 0.6, k); back[1] = lerp(back[1], sw.C[1] + 0.5 * -os, k); back[2] = Math.sin(Math.PI * k) * 0.06;
        stb.open = 0.6 * k;
      }
      if (sw.kind === 'sweep') stb.low = k;
      stb.open += 0.5 * smooth(sw.tContact - 0.05, sw.tContact + 0.25, t);
      stb.shiftX = (lerp(1.14, (front[0] + back[0]) / 2, k) - 1.14) * 0.6;
    }
    // tracked head movement moves the whole upper body (lean, step across) and a crouch lowers the hips
    stb.shiftX += head.x * 0.9; stb.shiftY += head.y * 0.9;
    if (head.z < 0) stb.low = Math.max(stb.low, clamp(-head.z / 0.45, 0, 1));
    stb.feet = _feet;
    batterPose(P, stb, bat, G.striker.hs);
    G.striker.apply(P);
    // the swing is planned for the bat; where the arms cannot reach it the body goes with the hands (two passes)
    for (let pass = 0; pass < 2; pass++) {
      qRotate(bat.q, 0, 1, 0, _ax3);
      let ex = 0, ey = 0, ez = 0;
      for (let sd = 0; sd < 2; sd++) {
        const along = sd === (os < 0 ? 0 : 1) ? -0.085 : 0.035;
        G.striker.palm(sd, _bp, 0);
        ex += bat.p[0] + _ax3[0] * along - _bp[0]; ey += bat.p[1] + _ax3[1] * along - _bp[1]; ez += bat.p[2] + _ax3[2] * along - _bp[2];
      }
      ex *= 0.5; ey *= 0.5; ez *= 0.5;
      const e = Math.hypot(ex, ey, ez);
      if (e < 0.05) break;
      const k = Math.min(1, 0.4 / e) * 0.9;
      P.px += ex * k; P.py += ey * k; P.pz += clamp(ez * k, -0.25, 0.08);
      G.striker.apply(P);
    }
    G.striker.eyes(G.eyeP);
    // --- non-striker: backs up as the bowler delivers; carries the bat in the bottom hand
    const N = G.nsState;
    let nsV = 0;
    if (M.phase === 'runup' && t > (plan?.tR ?? 0) - 0.6) nsV = 1.4;
    else if (M.phase === 'live') nsV = Math.max(0, 1.4 - (t - M.releaseT) * 2);
    N.v += (nsV - N.v) * Math.min(1, realDt * 4);
    N.x += -N.v * realDt; N.hd = Math.PI;
    if (M.phase === 'between' || M.phase === 'idle') { N.x += (PITCH.length + 0.9 - N.x) * Math.min(1, realDt * 0.8); N.v = 0; }
    N.y = (plan ? -plan.mirror * Math.sign(plan.lD || -1) : 1) * 1.1;
    N.ph = (N.ph + realDt / gaitCycle(N.v)) % 1;
    gaitPose(P, N, G.nonStriker.hs);
    // bat held in the right hand, blade down, a little forward
    P.arms[1].mode = 1; P.arms[1].x = N.x - 0.25; P.arms[1].y = N.y - 0.18; P.arms[1].z = 0.82; P.arms[1].pole = NS_POLE; P.arms[1].grip = 0.85; P.arms[1].fing = null;
    G.nonStriker.apply(P);
    G.nonStriker.palm(1, _bp, 0);
    batFromAxis(_bp, NS_AXIS, NS_FACE, G.nsBat);
    // --- keeper
    const K = G.kState;
    keeperFrame(K, t, realDt);
    keeperPose(P, K, time, G.keeper.hs);
    G.keeper.apply(P);
    // --- umpire
    const U = G.uState;
    U.sigT += realDt;
    U.lean = M.phase === 'runup' && t > (plan?.tR ?? 0) - 0.5 ? 1 : M.phase === 'live' ? 1 : 0;
    U.y = (plan ? -plan.mirror * Math.sign(plan.lD || -1) : 1) * 0.15;
    umpirePose(P, U, time, G.umpire.hs);
    G.umpire.apply(P);
    // --- fielders
    for (let i = 0; i < G.fState.length; i++) { const f = G.fState[i]; fielderFrame(f, i, t, realDt); fielderPose(P, f, time, G.fielders[i].hs); G.fielders[i].apply(P); }
    // bats
    G.bats.setMatrixAt(0, batMatrix(bat, _m4));
    G.bats.setMatrixAt(1, batMatrix(G.nsBat, _m4));
    G.bats.instanceMatrix.needsUpdate = true;
  }
  const _front = [0, 0, 0, 0], _back = [0, 0, 0, 0], _feet = [_front, _back];
  const _stb = { hand: 'right', feet: _feet };
  const NS_POLE = [0.3, -1, -0.5], NS_AXIS = [-0.35, 0.05, -1], NS_FACE = [-1, 0, 0];
  const _ax3 = [0, 0, 0];

  function keeperFrame(K, t, dt) {
    const plan = M.plan, ball = G.ballS;
    if (M.phase === 'runup' && plan) K.crouch += ((t > plan.tR - 0.15 ? 0.6 : 1) - K.crouch) * Math.min(1, dt * 6);
    else if (M.phase === 'live') {
      K.crouch += (0.35 - K.crouch) * Math.min(1, dt * 5);
      // move across to the line and put the gloves where the ball will arrive
      const tk = pathTimeAtX(G.path, K.x + 0.3);
      if (Number.isFinite(tk) && !ball.hitBat) {
        const at = pathAt(G.path, tk, _o3);
        K.shift += (clamp(at[1] - K.y, -1.4, 1.4) - K.shift) * Math.min(1, dt * 7);
        const near = smooth(0.45, 0.05, tk - t);
        K.gx = lerp(K.x + 0.4, at[0], near); K.gy = lerp(K.y + K.shift, at[1], near); K.gz = lerp(0.65, at[2], near);
      }
    } else if (M.phase === 'between') { K.crouch += (1 - K.crouch) * Math.min(1, dt * 2); K.shift *= 0.9; K.gx = NaN; }
    else if (M.phase === 'dead' && ball.held === 'keeper') { K.gx = NaN; K.crouch += (0.1 - K.crouch) * Math.min(1, dt * 3); }
    else if (M.phase === 'dead' && M.throwIn) {
      const th = M.throwIn;
      K.gx = th.x1; K.gy = th.y1; K.gz = th.z1; K.crouch += (0 - K.crouch) * Math.min(1, dt * 3);
    }
  }

  function fielderFrame(f, i, t, dt) {
    const plan = M.plan;
    f.actT += dt;
    // look at the ball / the striker
    const bx = G.ballS.x, by = G.ballS.y;
    f.lookHd = Math.atan2(by - f.y, bx - f.x);
    if (f.act === 'run') {
      const dx = f.goalX - f.x, dy = f.goalY - f.y, d = Math.hypot(dx, dy);
      const left = Math.max(0.05, (f.arrive ?? t) - t);
      const want = d < 0.3 ? 0 : clamp(d / left * 1.15, 2, 7.2);
      f.v += (want - f.v) * Math.min(1, dt * 4);
      if (d > 0.05) f.hd += wrapAngle(Math.atan2(dy, dx) - f.hd) * Math.min(1, dt * 10);
      const step = Math.min(d, f.v * dt);
      if (d > 1e-3) { f.x += dx / d * step; f.y += dy / d * step; }
      if (d < 0.3 && M.phase === 'inplay' && M.fielding?.kind === 'catch') { f.act = 'catch'; f.actT = 0; f.tx = M.fielding.x; f.ty = M.fielding.y; f.tz = M.fielding.z; }
    } else if (f.act === 'stoop') {
      f.v = 0;
      if (f.throwAt && t >= f.throwAt) { f.act = 'throw'; f.actT = 0; f.hd = f.throwHd; f.throwAt = 0; }
    } else if (f.act === 'throw') {
      if (f.actT > 0.9) { f.act = 'idle'; f.actT = 0; }
    } else if (f.act === 'catch') {
      if (f.actT > 1.4) { f.act = 'clap'; f.actT = 0; }
    } else {
      // walking in with the bowler, back to the mark between balls
      const walkIn = M.phase === 'runup' && plan && t > plan.tR - 2.2;
      const goalX = walkIn ? f.homeX + (0 - f.homeX) * 0.07 : f.homeX, goalY = walkIn ? f.homeY * 0.93 : f.homeY;
      const dx = goalX - f.x, dy = goalY - f.y, d = Math.hypot(dx, dy);
      const want = d > 0.25 ? clamp(d * 0.9, 0.6, (M.phase === 'between' || M.phase === 'dead') ? 3.2 : 1.6) : 0;
      f.v += (want - f.v) * Math.min(1, dt * 3);
      if (f.v > 0.2) { f.hd += wrapAngle(Math.atan2(dy, dx) - f.hd) * Math.min(1, dt * 5); f.x += Math.cos(f.hd) * f.v * dt; f.y += Math.sin(f.hd) * f.v * dt; }
      else f.hd += wrapAngle(Math.atan2(-f.y, 1 - f.x) - f.hd) * Math.min(1, dt * 2);
      f.act = walkIn || (M.phase === 'live') ? 'ready' : (f.act === 'clap' && f.actT < 2 ? 'clap' : 'idle');
    }
    f.ph = (f.ph + dt / gaitCycle(f.v)) % 1;
  }

  // =================================================================================================================
  // Cameras
  // =================================================================================================================
  let camId = 'pov', followCam = false, followT = 0, orbitA = -2.1, orbitDrag = 0;
  const look = { yaw: 0, pitch: 0, userT: -10, dragging: false };
  const head = { x: 0, y: 0, z: 0 };            // head offset from tracking (pitch frame)
  const camState = { eye: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 60, init: false };
  const savedCam = { near: 0.1, fov: 50 };

  function setCam(id) {
    if (id === 'orbit' && mode !== 'tour') id = 'aerial';
    camId = id; followCam = false;
    ui?.setCamera(id);
    camState.init = false;
  }

  function camPose(eye, tgt) {
    const os = offSign(settings.hand);
    const ball = G.ballS;
    switch (camId) {
      case 'pov': {
        // the striker's eyes: stance height, head movement from tracking and from the stroke
        // the striker's own eyes: the figure carries the stance, the stride into the stroke and (through the pose)
        // the player's tracked lean and crouch, so the view and the body never disagree
        const E = G.eyeP;
        // a deep lunge would put the lens down beside the ball: keep it behind the front pad and above waist-plus height
        eye[0] = Math.min(E[0], 1.42) + 0.03; eye[1] = E[1]; eye[2] = Math.max(E[2], 1.22) + eyeLift;
        // look: down the pitch at the bowler's release point, plus the player's look offset
        const yaw = look.yaw, pitch = look.pitch;
        const dirx = Math.cos(pitch) * Math.cos(yaw), diry = Math.cos(pitch) * Math.sin(yaw), dirz = Math.sin(pitch);
        const bx = PITCH.length - eye[0], bz = 2.0 - eye[2];
        const basePitch = Math.atan2(bz, bx) - 0.04;
        // rotate the look offset onto the base direction (towards +x with basePitch)
        const cp = Math.cos(basePitch), sp = Math.sin(basePitch);
        const fx = dirx * cp - dirz * sp, fz = dirx * sp + dirz * cp;
        tgt[0] = eye[0] + fx * 10; tgt[1] = eye[1] + diry * 10; tgt[2] = eye[2] + fz * 10;
        // eyes on the ball: as it comes down the pitch the gaze drops onto it, so the bat, gloves and pads come into
        // view at the moment of the stroke (the player's own look offsets still apply on top)
        if (gaze > 0.01) {
          const b = ball;
          let gx = b.x - eye[0], gy = b.y - eye[1], gz = b.z - eye[2];
          const gl = Math.hypot(gx, gy, gz) || 1;
          gx /= gl; gy /= gl; gz /= gl;
          let dx = fx, dy = diry, dz = fz;
          dx += (gx - dx) * gaze; dy += (gy - dy) * gaze; dz += (gz - dz) * gaze;
          const dl = Math.hypot(dx, dy, dz) || 1;
          tgt[0] = eye[0] + dx / dl * 10; tgt[1] = eye[1] + dy / dl * 10; tgt[2] = eye[2] + dz / dl * 10;
        }
        return 62;
      }
      case 'broadcast': eye[0] = PITCH.length + 24; eye[1] = 1.0; eye[2] = 9.5; tgt[0] = 0.4; tgt[1] = 0; tgt[2] = 1.0; return 15;
      case 'side': eye[0] = HALF + 2; eye[1] = -44; eye[2] = 6; tgt[0] = HALF - 2; tgt[1] = 0; tgt[2] = 1.0; return 30;
      // stump cam in the non-striker's middle stump: the bowler sweeps past and the ball runs away to the batter
      case 'stump': eye[0] = PITCH.length - 0.06; eye[1] = 0; eye[2] = 0.5; tgt[0] = 0; tgt[1] = 0; tgt[2] = 0.75; return 46;
      case 'pavilion': eye[0] = HALF; eye[1] = (pav[1] - OY) + 6; eye[2] = (S.pavilion?.floorZ ?? 2.3) + 4.4 - TZ + 1.6; tgt[0] = HALF - 3; tgt[1] = 0; tgt[2] = 0.6; return 40;
      case 'orbit': {
        const R = 58, a = orbitA;
        eye[0] = HALF + Math.cos(a) * R; eye[1] = Math.sin(a) * R * 0.85; eye[2] = 16; tgt[0] = HALF; tgt[1] = 0; tgt[2] = 0.5; return 42;
      }
      default: {        // aerial
        eye[0] = HALF - 20; eye[1] = -30; eye[2] = 36; tgt[0] = HALF - 2; tgt[1] = 0; tgt[2] = 0; return 44;
      }
    }
    void ball;
  }
  let eyeLift = 0;            // calibration: the player's real eye height minus the figure's

  const _eye = [0, 0, 0], _tgt = [0, 0, 0], _ce = new THREE.Vector3(), _ct = new THREE.Vector3();
  let gaze = 0;
  function driveCamera(realDt) {
    const cam = viewer.camera;
    {
      const b = G.ballS;
      const live = M.phase === 'live' || (M.phase === 'inplay' && M.simT - M.contactT < 0.35);
      const want = live && performance.now() - look.userT > 1500 ? smooth(15, 2.5, b.x) * 0.8 : 0;
      gaze += (want - gaze) * Math.min(1, realDt * (want > gaze ? 14 : 3));
    }
    let fov = camPose(_eye, _tgt);
    if (followCam && !M.paused) followT += realDt;
    if (followCam && followT > 0.35) {
      // after a shot (and a beat to see it off the bat): rise behind the batter and follow the ball into the field
      const b = G.ballS;
      const dx = b.x - 0.5, dy = b.y, d = Math.max(1, Math.hypot(dx, dy));
      _eye[0] = -9 + clamp(b.x * 0.25, -6, 12); _eye[1] = b.y * 0.2; _eye[2] = 8 + Math.min(10, d * 0.12);
      _tgt[0] = b.x; _tgt[1] = b.y; _tgt[2] = b.z * 0.6;
      fov = 46;
      void dy;
    }
    if (replay.on) { replayCamera(_eye, _tgt); fov = replay.fov; }
    toScene(_eye[0], _eye[1], _eye[2], _ce);
    toScene(_tgt[0], _tgt[1], _tgt[2], _ct);
    const snap = !camState.init || camId === 'pov' && (!followCam || followT <= 0.35) && !replay.on;
    const k = snap ? 1 : 1 - Math.exp(-realDt * (followCam ? 3.5 : 6));
    if (snap) { camState.eye.copy(_ce); camState.tgt.copy(_ct); camState.fov = fov; camState.init = true; }
    else { camState.eye.lerp(_ce, k); camState.tgt.lerp(_ct, k); camState.fov += (fov - camState.fov) * k; }
    cam.position.copy(camState.eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(camState.tgt);
    // 14 cm: the collar and the hidden head never cross the lens, while the bat, gloves and pads (40 cm +) stay in view
    const near = camId === 'pov' && (!followCam || followT <= 0.35) && !replay.on ? 0.14 : savedCam.near;
    if (cam.fov !== camState.fov || cam.near !== near) { cam.fov = camState.fov; cam.near = near; cam.updateProjectionMatrix(); }
    // the striker's own head is hidden in the first-person view
    const pov = camId === 'pov' && (!followCam || followT < 0.6) && !replay.on;
    if (G.striker.headHidden !== pov) G.striker.hideHead(pov);
    viewer.dirty = true;
  }

  // =================================================================================================================
  // Replay: every figure's bones, the ball, bats and stumps are recorded each frame from just before release
  // =================================================================================================================
  function recStride(g) { return 1 + 4 + 14 + 35 + g.figures.length * (4 + 3 + 30 * 4); }
  function record() {
    const g = G, st = recStride(g);
    if (g.recN >= REC_FRAMES) return;
    let o = g.recN * st;
    const R = g.rec;
    R[o++] = M.simT;
    R[o++] = g.ball.position.x; R[o++] = g.ball.position.y; R[o++] = g.ball.position.z; R[o++] = 1;
    for (let bi = 0; bi < 2; bi++) { const p = bi ? g.nsBat : g.batPose; R[o++] = p.p[0]; R[o++] = p.p[1]; R[o++] = p.p[2]; R[o++] = p.q[0]; R[o++] = p.q[1]; R[o++] = p.q[2]; R[o++] = p.q[3]; }
    for (let i = 0; i < 5; i++) { g.stumps.getMatrixAt(i, _m4); _m4.decompose(_p3, _q, _v2); R[o++] = _p3.x; R[o++] = _p3.y; R[o++] = _p3.z; R[o++] = _q.x; R[o++] = _q.y; R[o++] = _q.z; R[o++] = _q.w; }
    for (const f of g.figures) {
      const r = f.root;
      R[o++] = r.position.x; R[o++] = r.position.y; R[o++] = r.position.z; R[o++] = r.rotation.y;
      const h = f.bones[0].position; R[o++] = h.x; R[o++] = h.y; R[o++] = h.z;
      for (let b = 0; b < 30; b++) { const q = f.bones[b].quaternion; R[o++] = q.x; R[o++] = q.y; R[o++] = q.z; R[o++] = q.w; }
    }
    g.recN++;
  }
  function playFrame(i) {
    const g = G, st = recStride(g), R = g.rec;
    let o = i * st;
    o++;
    g.ball.position.set(R[o], R[o + 1], R[o + 2]); o += 4;
    for (let bi = 0; bi < 2; bi++) { const p = bi ? g.nsBat : g.batPose; p.p[0] = R[o++]; p.p[1] = R[o++]; p.p[2] = R[o++]; p.q[0] = R[o++]; p.q[1] = R[o++]; p.q[2] = R[o++]; p.q[3] = R[o++]; }
    for (let k = 0; k < 5; k++) { _p3.set(R[o], R[o + 1], R[o + 2]); _q.set(R[o + 3], R[o + 4], R[o + 5], R[o + 6]); o += 7; g.stumps.getMatrixAt(k, _m4); _m4.decompose(_v, _sq, _v2); _m4.compose(_p3, _q, _v2); g.stumps.setMatrixAt(k, _m4); }
    g.stumps.instanceMatrix.needsUpdate = true;
    for (const f of g.figures) {
      f.root.position.set(R[o], R[o + 1], R[o + 2]); f.root.rotation.set(0, R[o + 3], 0); o += 4;
      f.bones[0].position.set(R[o], R[o + 1], R[o + 2]); o += 3;
      for (let b = 0; b < 30; b++) { f.bones[b].quaternion.set(R[o], R[o + 1], R[o + 2], R[o + 3]); o += 4; }
    }
    g.bats.setMatrixAt(0, batMatrix(g.batPose, _m4)); g.bats.setMatrixAt(1, batMatrix(g.nsBat, _m4)); g.bats.instanceMatrix.needsUpdate = true;
  }
  const replay = { on: false, f: 0, speed: 0.4, fov: 20, end: 0, saved: null };
  function startReplay() {
    if (!G.recN) { afterBallContinue(); return; }
    // start ~0.7 s before release
    const st = recStride(G);
    let first = 0;
    for (let i = 0; i < G.recN; i++) if (G.rec[i * st] >= M.releaseT - 0.7) { first = i; break; }
    replay.on = true; replay.f = first; replay.first = first; replay.end = G.recN - 1;
    replay.speedKmh = M.speedKmh;
    G.trail.visible = true;
    const bx = G.ballS.bounceX;
    if (Number.isFinite(bx)) { G.mark.position.set(bx, 0.004, -G.ballS.bounceY); G.mark.visible = true; }
    const bounceLen = Number.isFinite(bx) ? `pitched ${(bx).toFixed(1)} m from the stumps` : 'full toss';
    ui?.setReplay(true, `${Math.round(M.speedKmh)} km/h · ${bounceLen}${M.shotName ? ` · ${M.shotName}` : ''}`);
    camState.init = false;
  }
  function stopReplay() {
    replay.on = false;
    G.trail.visible = false; G.mark.visible = false;
    ui?.setReplay(false);
    camState.init = false;
    afterBallContinue();
  }
  function afterBallContinue() {
    M.swing = null; M.stroke = null;
    M.phase = 'between'; M.betweenT = 0.9; M.ballNo++; G.ballS.held = 'bowler'; G.kState.crouch = 1;
  }
  function stepReplay(realDt) {
    const st = recStride(G), R = G.rec;
    const tNow = R[Math.floor(replay.f) * st];
    replay.f = Math.min(replay.end, replay.f + realDt * 60 * replay.speed * (tNow > (M.contactT || M.releaseT + 0.8) + 0.8 ? 2.2 : 1));
    const i = Math.floor(replay.f);
    playFrame(i);
    // trail: ball positions from the release to now
    let n = 0;
    for (let k = replay.first; k <= i && n < TRAIL_N; k++) {
      if (R[k * st] < M.releaseT) continue;
      const o = k * st + 1;
      G.trailPos[n * 3] = R[o]; G.trailPos[n * 3 + 1] = R[o + 1]; G.trailPos[n * 3 + 2] = R[o + 2]; n++;
    }
    G.trail.geometry.setDrawRange(0, n);
    G.trail.geometry.attributes.position.needsUpdate = true;
    if (replay.f >= replay.end) stopReplay();
  }
  function replayCamera(eye, tgt) {
    // broadcast angle, tightening onto the striker as the ball arrives
    const st = recStride(G), R = G.rec, o = Math.floor(replay.f) * st + 1;
    const bx = R[o], by = -R[o + 2], bz = R[o + 1];
    eye[0] = PITCH.length + 16; eye[1] = 1.2; eye[2] = 6.2;
    tgt[0] = lerp(2, bx, 0.25); tgt[1] = by * 0.3; tgt[2] = 1.0 + bz * 0.15;
    replay.fov = lerp(13, 20, smooth(10, 2, bx));
  }

  // =================================================================================================================
  // Sound (synthesised; only when the city's ambient sound is on)
  // =================================================================================================================
  function sound(kind, amt = 1, extra = 0) {
    const A = lc?.audio;
    if (!A?.enabled || !A.ctx || !A.masterGain) return;
    const ac = A.ctx, t = ac.currentTime;
    const out = ac.createGain(); out.connect(A.masterGain);
    if (A.reverbSend) { const w = ac.createGain(); w.gain.value = 0.18; out.connect(w).connect(A.reverbSend); }
    const noise = (dur, f, q) => {
      const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      const r = mulberry32(n + Math.round(f));
      for (let i = 0; i < n; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / n, 3);
      const src = ac.createBufferSource(); src.buffer = buf;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      src.connect(bp); return { src, out: bp };
    };
    if (kind === 'bat') {
      // willow on leather: a woody knock, brighter and louder from the middle
      const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(lerp(700, 1350, amt), t); o.frequency.exponentialRampToValueAtTime(380, t + 0.09);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * (0.35 + amt * 0.65) * clamp(extra / 18, 0.4, 1.2), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.18);
      const n = noise(0.06, 2400, 1.2); const ng = ac.createGain(); ng.gain.value = 0.25 * amt; n.out.connect(ng).connect(out); n.src.start(t);
    } else if (kind === 'bounce') {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.08);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28 * amt, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.14);
    } else if (kind === 'stumps') {
      for (const [f, d] of [[1800, 0], [2600, 0.03], [1400, 0.07]]) {
        const n = noise(0.12, f, 6); const ng = ac.createGain(); ng.gain.value = 0.5; n.out.connect(ng).connect(out); n.src.start(t + d);
      }
    } else if (kind === 'applause') {
      // restrained: a soft wash of claps rising and fading over ~2.5 s
      const dur = 2.6, n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      const r = mulberry32(99);
      for (let i = 0; i < n; i++) { const u = i / n; const env = Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u) ** 0.5; d[i] = (r() * 2 - 1) * env * (r() < 0.12 ? 1 : 0.25); }
      const src = ac.createBufferSource(); src.buffer = buf;
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const g = ac.createGain(); g.gain.value = 0.22 * amt;
      src.connect(hp).connect(g).connect(out); src.start(t);
    }
    setTimeout(() => out.disconnect(), 3200);
  }

  // =================================================================================================================
  // The scoreboard building: the live score painted into the stadium's sign atlas while the mode is on
  // =================================================================================================================
  let boardSaved = null;
  function updateScoreboard() {
    const face = city.modules?.stadium?.scoreboardFace;
    const cv = face?.canvas?.(), tex = face?.texture?.();
    if (!cv || !tex) return;
    const g = cv.getContext('2d');
    const [x0, y0, w, h] = face.rect;
    if (!boardSaved) boardSaved = g.getImageData(x0, y0, w, h);
    const m = M.match;
    g.fillStyle = '#20382b'; g.fillRect(x0, y0, w, h);
    g.strokeStyle = '#efe8d4'; g.lineWidth = 4; g.strokeRect(x0 + 8, y0 + 8, w - 16, h - 16);
    g.fillStyle = '#efe8d4'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 30px Georgia, "Times New Roman", serif';
    g.fillText('HIMSHIKHAR', x0 + w / 2, y0 + 36);
    const rows = [['TOTAL', String(m.runs)], ['WICKETS', String(m.wickets)], ['OVERS', oversText(m.balls)]];
    rows.forEach(([label, val], i) => {
      const yy = y0 + 92 + i * 62;
      g.textAlign = 'left'; g.fillStyle = '#efe8d4'; g.font = 'bold 20px Georgia, "Times New Roman", serif';
      g.fillText(label, x0 + 40, yy);
      g.fillStyle = '#0d1712'; g.fillRect(x0 + 250, yy - 24, 188, 48);
      g.fillStyle = '#ffe9a8'; g.textAlign = 'center'; g.font = 'bold 34px "Courier New", monospace';
      g.fillText(val, x0 + 344, yy + 2);
    });
    g.fillStyle = '#efe8d4'; g.font = 'italic 16px Georgia, "Times New Roman", serif'; g.textAlign = 'center';
    const ch = chaseState(m);
    g.fillText(ch ? `TARGET ${m.format.target} · NEED ${ch.need} FROM ${ch.balls}` : `LAST 6: ${m.lastSix.join(' ') || '—'}`, x0 + w / 2, y0 + h - 34);
    tex.needsUpdate = true;
  }
  function restoreScoreboard() {
    const face = city.modules?.stadium?.scoreboardFace;
    const cv = face?.canvas?.(), tex = face?.texture?.();
    if (cv && tex && boardSaved) { cv.getContext('2d').putImageData(boardSaved, face.rect[0], face.rect[1]); tex.needsUpdate = true; }
    boardSaved = null;
  }

  // ---- the stadium's own striker-end stumps are hidden while ours can be knocked over --------------------------------
  let hiddenStumps = null;
  function hideStaticStumps(on) {
    const sg = city.modules?.stadium?.group;
    if (on && !hiddenStumps && sg) {
      hiddenStumps = [];
      const sx = OX, sy = OY;
      sg.updateMatrixWorld(true);
      sg.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position) return;
        const pos = o.geometry.attributes.position;
        if (pos.count > 400000) return;
        const geo = o.geometry;
        if (!geo.boundingBox) geo.computeBoundingBox();
        _box.copy(geo.boundingBox).applyMatrix4(o.matrixWorld);
        if (!_box.containsPoint(_v.set(sx, TZ + 0.3, -sy))) return;
        const changed = [];
        for (let i = 0; i < pos.count; i++) {
          _v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          const px = _v.x, py = -_v.z, pz = _v.y;
          if (Math.abs(px - sx) < 0.03 && Math.abs(py - sy) < 0.135 && pz > TZ - 0.13 && pz < TZ + 0.75) changed.push(i, pos.getX(i), pos.getY(i), pos.getZ(i));
        }
        if (!changed.length) return;
        // collapse those vertices under the turf
        _v.set(sx, TZ - 0.2, -sy);
        _m4.copy(o.matrixWorld).invert();
        _v.applyMatrix4(_m4);
        for (let k = 0; k < changed.length; k += 4) pos.setXYZ(changed[k], _v.x, _v.y, _v.z);
        pos.needsUpdate = true;
        hiddenStumps.push({ pos, changed });
      });
    } else if (!on && hiddenStumps) {
      for (const { pos, changed } of hiddenStumps) {
        for (let k = 0; k < changed.length; k += 4) pos.setXYZ(changed[k], changed[k + 1], changed[k + 2], changed[k + 3]);
        pos.needsUpdate = true;
      }
      hiddenStumps = null;
    }
  }
  const _box = new THREE.Box3();

  // =================================================================================================================
  // Camera tracking (opt-in)
  // =================================================================================================================
  let trackingMode = 'off';                       // 'off' | 'motion' | 'pose'
  let cam = null, poseWorker = null, poseMain = null, motion = null, smallCv = null, smallCtx = null;
  const tracked = { ok: false, pose: makeBatPose(), lastT: 0, conf: 0, reading: makeBatReading(), prevTip: [0, 0, 0], prevT: 0, tipV: [0, 0, 0] };
  const filt = { gx: new OneEuro(1.4, 0.05), gy: new OneEuro(1.4, 0.05), gz: new OneEuro(1.4, 0.05), ax: new OneEuro(1.6, 0.08), ay: new OneEuro(1.6, 0.08), az: new OneEuro(1.6, 0.08), hx: new OneEuro(0.9, 0.02), hy: new OneEuro(0.9, 0.02), hz: new OneEuro(0.9, 0.02) };
  const calib = { neutral: null, scale: 1, stage: null, t0: 0, samples: [], bgT: 0 };
  let lastPose = null;

  async function cameraOn(kind) {
    if (cam?.on) return;
    trackingMode = kind === 'pose' ? 'pose' : 'motion';
    setTrackUI('Starting the camera…');
    cam = createCamera({ onFrame: onVideoFrame, onLost: () => { cameraOff('The camera stopped. Batting with keys and mouse.'); } });
    try {
      await cam.start();
    } catch (err) {
      cam = null; trackingMode = 'off';
      setTrackUI(`Camera not available (${err?.name === 'NotAllowedError' ? 'permission denied' : err?.message || 'error'}). Keys and mouse still work.`);
      return;
    }
    if (!active) { cameraOff(); return; }
    motion = createMotionTracker();
    smallCv = document.createElement('canvas'); smallCv.width = SMALL_W; smallCv.height = SMALL_H;
    smallCtx = smallCv.getContext('2d', { willReadFrequently: true });
    if (trackingMode === 'pose') {
      setTrackUI('Loading the pose model…');
      try {
        poseWorker = await startPoseWorker(onPoseResult, { onStatus: (s) => setTrackUI(s) });
      } catch {
        try { poseMain = (await loadPoseLandmarker({ onStatus: (s) => setTrackUI(s) })).landmarker; } catch (err2) {
          trackingMode = 'motion';
          setTrackUI(`Pose model unavailable offline (${String(err2?.message || err2).slice(0, 60)}). Using motion tracking.`);
        }
      }
      if (!active) { cameraOff(); return; }
    }
    setTrackUI(trackingMode === 'pose' ? 'Tracking your body. Press Calibrate and hold your stance.' : 'Tracking your swing. Press Calibrate: step out of view, then take your stance.');
  }

  function cameraOff(msg) {
    poseWorker?.terminate(); poseWorker = null;
    try { poseMain?.close?.(); } catch { /* already closed */ }
    poseMain = null;
    cam?.stop(); cam = null;
    trackingMode = 'off'; tracked.ok = false; motion = null; smallCv = null; smallCtx = null; lastPose = null;
    calib.stage = null;
    head.x = head.y = head.z = 0;
    for (const f of Object.values(filt)) f.reset();
    setTrackUI(msg || 'Camera off.');
  }

  function setTrackUI(status, progress = null) {
    const label = trackingMode === 'pose' ? (tracked.ok ? 'Body tracking' : 'Body tracking · looking for you') : trackingMode === 'motion' ? 'Motion tracking' : 'Keys & mouse';
    ui?.setTracking({ cameraOn: Boolean(cam?.on), label, status, progress, canCalibrate: true });
  }

  let busy = false;
  const visionLog = [];            // recent swing events (diagnostics / automated checks only; nothing leaves the page)
  function onVideoFrame(video, tSec) {
    if (!active || !cam?.on) return;
    // small greyscale copy for the motion tracker (and the background plate), mirrored like a selfie
    smallCtx.drawImage(video, 0, 0, SMALL_W, SMALL_H);
    const img = smallCtx.getImageData(0, 0, SMALL_W, SMALL_H);
    const grey = motion._grey || (motion._grey = new Uint8Array(SMALL_W * SMALL_H));
    toGrey(img.data, SMALL_W, SMALL_H, grey, true);
    const ev = trackFrame(motion, grey, tSec);
    if (ev && visionLog.length < 200) visionLog.push({ t: +tSec.toFixed(3), type: ev.type, kind: ev.kind, side: ev.side, phase: M.phase });
    if (calib.stage === 'bg') { captureBackground(motion, grey, calib.bgN ? 0.3 : 1); calib.bgN = (calib.bgN || 0) + 1; }
    if (trackingMode === 'motion') {
      if (motion.head.ok) {
        const hx = filt.hx.filter((motion.head.x - (calib.neutral?.x ?? 0.5)) * -1.6, tSec), hz = filt.hz.filter(-(motion.head.y - (calib.neutral?.y ?? 0.25)) * 1.2, tSec);
        head.y = clamp(hx, -0.6, 0.6); head.z = clamp(hz, -0.5, 0.4);
      }
      // 'commit' comes 4-6 frames into the swing, when the path already tells a drive from a cut or a pull;
      // 'swing' (the end of the motion) only stands in for a swing too short to commit
      if (ev && (ev.type === 'commit' || ev.type === 'swing') && calib.stage !== 'bg') onMotionSwing(ev, tSec);
    }
    if (trackingMode === 'pose') {
      if (poseWorker && !busy) {
        busy = true;
        createImageBitmap(video).then((bm) => { if (poseWorker) poseWorker.post(bm, tSec * 1000); else { bm.close(); busy = false; } }).catch(() => { busy = false; });
      } else if (poseMain) {
        try { const r = poseMain.detectForVideo(video, tSec * 1000); onPoseResult({ t: tSec * 1000, world: r.worldLandmarks?.[0], image: r.landmarks?.[0] }); } catch { /* skip frame */ }
      }
    }
    drawPreview(video);
    calibrationStep(tSec);
  }

  function onMotionSwing(ev, tSec) {
    const stroke = swingToStroke(ev, settings.hand);
    if (stroke.kind === 'defence' && ev.power < 0.05) return;
    // a real downswing reaches the ball ~0.25-0.3 s after it starts; t0 is when the motion began
    const lead = Math.max(0.04, ev.t0 + 0.28 - tSec);
    if (playStroke(stroke, lead)) { flashStroke(stroke); M.cameraStrokes = (M.cameraStrokes || 0) + 1; }
  }

  function onPoseResult(r) {
    busy = false;
    if (!active) return;
    const tSec = r.t / 1000;
    lastPose = r;
    const R = tracked.reading;
    if (!r.world || !poseToBat(r.world, settings.hand, R).ok) { tracked.ok = false; if (tSec - tracked.lastT > 0.6) setTrackUI('Tracking lost — step back into view.'); return; }
    if (!tracked.ok) setTrackUI('Tracking you.');
    tracked.ok = true; tracked.lastT = tSec;
    const n = calib.neutral;
    const sc = calib.scale;
    // grip relative to the hips (metres) -> the striker's stance in the pitch frame
    const os = offSign(settings.hand);
    const gx = filt.gx.filter(R.grip[0] - R.hips[0], tSec), gy = filt.gy.filter(R.grip[1] - R.hips[1], tSec), gz = filt.gz.filter(R.grip[2] - R.hips[2], tSec);
    const ax = filt.ax.filter(R.axis[0], tSec), ay = filt.ay.filter(R.axis[1], tSec), az = filt.az.filter(R.axis[2], tSec);
    const lead = 0.06;                     // predict ~2 frames ahead to hide the camera latency
    const px = gx + filt.gx.dx * lead, py = gy + filt.gy.dx * lead, pz = gz + filt.gz.dx * lead;
    const hipX = 1.12, hipY = 0.3 * -os, hipZ = 0.92;
    _gp[0] = hipX + px * sc; _gp[1] = hipY + py * sc; _gp[2] = hipZ + pz * sc;
    _ax[0] = ax; _ax[1] = ay; _ax[2] = az;
    batFromAxis(_gp, _ax, R.face, tracked.pose);
    // head: 1:1 parallax from the calibrated neutral
    if (n) {
      head.x = clamp(filt.hx.filter((R.head[0] - n.head[0]) * sc, tSec), -0.5, 0.6);
      head.y = clamp(filt.hy.filter((R.head[1] - n.head[1]) * sc, tSec), -0.6, 0.6);
      head.z = clamp(filt.hz.filter((R.head[2] - n.head[2]) * sc, tSec), -0.6, 0.35);
    }
    // swing detection: the sweet spot's speed
    const tip = [_gp[0] + _ax[0] * 0.56, _gp[1] + _ax[1] * 0.56, _gp[2] + _ax[2] * 0.56];
    const dt = Math.max(1 / 90, tSec - tracked.prevT);
    if (tracked.prevT) for (let k = 0; k < 3; k++) tracked.tipV[k] = lerp(tracked.tipV[k], (tip[k] - tracked.prevTip[k]) / dt, 0.6);
    tracked.prevTip = tip; tracked.prevT = tSec;
    const v = tracked.tipV, sp = Math.hypot(v[0], v[1], v[2]);
    if (sp > 4.5 && !M.swing && !M.stroke && (M.phase === 'live' || M.phase === 'runup')) {
      const horiz = Math.hypot(v[0], v[1]);
      const crossBat = Math.abs(az) < 0.55 && horiz > Math.abs(v[2]);
      const aim = Math.atan2(v[1] * os, Math.max(0.3, v[0])) / D2R;
      const stroke = crossBat ? (aim > 0 ? { kind: 'cut', aim: 80, power: clamp(sp / 12, 0, 1), loft: 0 } : { kind: 'pull', aim: -70, power: clamp(sp / 12, 0, 1), loft: v[2] > 1 ? 0.6 : 0 })
        : sp < 6 ? { kind: 'defence', aim: clamp(aim, -20, 20), power: 0.2, loft: 0 } : { kind: 'drive', aim: clamp(aim, -70, 80), power: clamp(sp / 14, 0.3, 1), loft: v[2] > 2 ? 0.8 : 0 };
      if (playStroke(stroke, 0.09)) flashStroke(stroke);
    }
  }

  function flashStroke(s) { if (s.kind) ui?.setBall({ shot: s.kind === 'drive' ? 'Driving…' : s.kind === 'defence' ? 'Defending…' : `${s.kind[0].toUpperCase()}${s.kind.slice(1)}…` }); }

  function startCalibration() {
    if (!cam?.on) return;
    calib.stage = trackingMode === 'motion' ? 'bg' : 'hold';
    calib.t0 = performance.now() / 1000; calib.samples = []; calib.bgN = 0;
    setTrackUI(calib.stage === 'bg' ? 'Step out of view for two seconds…' : 'Take your stance and hold still for two seconds…', 0);
  }
  function calibrationStep(tSec) {
    if (!calib.stage) return;
    const now = performance.now() / 1000, el = now - calib.t0;
    if (calib.stage === 'bg') {
      setTrackUI('Step out of view for two seconds…', clamp(el / 2, 0, 1));
      if (el > 2) { calib.stage = 'hold'; calib.t0 = now; calib.samples = []; }
      return;
    }
    if (calib.stage === 'hold') {
      setTrackUI('Take your stance and hold still…', clamp(el / 2.5, 0, 1));
      if (trackingMode === 'pose' && tracked.ok) calib.samples.push({ head: [...tracked.reading.head], sw: tracked.reading.shoulderW });
      if (trackingMode === 'motion' && motion?.head.ok) calib.samples.push({ x: motion.head.x, y: motion.head.y });
      if (el > 2.5) {
        const S2 = calib.samples;
        if (!S2.length) { calib.stage = null; setTrackUI('Could not see you — stand 2–3 m back with your upper body in view, then calibrate again.'); return; }
        if (trackingMode === 'pose') {
          const avg = (f) => S2.reduce((a, s) => a + f(s), 0) / S2.length;
          calib.neutral = { head: [avg((s) => s.head[0]), avg((s) => s.head[1]), avg((s) => s.head[2])] };
          calib.scale = clamp(0.36 / Math.max(0.2, avg((s) => s.sw)), 0.7, 1.4);
        } else {
          calib.neutral = { x: S2.reduce((a, s) => a + s.x, 0) / S2.length, y: S2.reduce((a, s) => a + s.y, 0) / S2.length };
        }
        for (const f of Object.values(filt)) f.reset();
        calib.stage = null;
        setTrackUI('Calibrated. Swing when the ball arrives.');
        ui?.toast('Calibrated', 'Your head moves the view; your swing plays the shot', 1800);
      }
    }
  }

  const BONES2D = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [0, 11], [0, 12]];
  function drawPreview(video) {
    const cv = ui?.canvas;
    if (!cv || ui.panel !== 'track') return;
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    g.save(); g.translate(W, 0); g.scale(-1, 1);       // mirrored like a selfie
    g.drawImage(video, 0, 0, W, H);
    g.restore();
    g.lineWidth = 3;
    if (trackingMode === 'pose' && lastPose?.image) {
      const L = lastPose.image;
      g.strokeStyle = '#7fe0a0';
      for (const [a, b] of BONES2D) { g.beginPath(); g.moveTo((1 - L[a].x) * W, L[a].y * H); g.lineTo((1 - L[b].x) * W, L[b].y * H); g.stroke(); }
      // the bat, from the wrists along the tracked axis
      const wr = L[settings.hand === 'left' ? LM.wrL : LM.wrR];
      g.strokeStyle = '#ffd58a'; g.lineWidth = 5;
      const a = tracked.reading.axis;
      g.beginPath(); g.moveTo((1 - wr.x) * W, wr.y * H); g.lineTo((1 - wr.x) * W + a[1] * -90, wr.y * H - a[2] * 90); g.stroke();
    } else if (motion) {
      // motion energy centroid and flow direction
      g.fillStyle = 'rgba(255,213,138,.85)';
      g.beginPath(); g.arc(motion.cx * W, motion.cy * H, 6 + motion.energy * 200, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ffd58a';
      g.beginPath(); g.moveTo(motion.cx * W, motion.cy * H); g.lineTo(motion.cx * W + motion.fx * W * 0.05, motion.cy * H + motion.fy * H * 0.05); g.stroke();
      if (motion.head.ok) { g.strokeStyle = '#7fe0a0'; g.beginPath(); g.arc(motion.head.x * W, motion.head.y * H, 14, 0, Math.PI * 2); g.stroke(); }
    }
  }

  // =================================================================================================================
  // Input: keys, swipes, drag to look
  // =================================================================================================================
  const KEYSTROKE = { ' ': ['drive', 0], s: ['drive', 0], d: ['drive', 50], a: ['drive', -35], q: ['cut', 80], e: ['pull', -70], z: ['sweep', -85], f: ['defence', 0], x: ['leave', 0] };
  function onKey(e) {
    if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    let used = true;
    if (replay.on && (k === ' ' || k === 'Enter' || k === 'Escape')) stopReplay();
    else if (k === 'Escape') { if (ui?.panel) ui.toggle(null); else exit(); }
    else if (k >= '1' && k <= '6') setCam(CAMERAS[Number(k) - 1].id);
    else if (k === 'o') setCam(mode === 'tour' ? 'orbit' : 'aerial');
    else if (k === 'r') { if (!e.repeat && (M.phase === 'between' || M.phase === 'over') && G?.recN) startReplay(); }
    else if (k === 'p') M.paused = !M.paused;
    else if (k === 'h') ui?.toggle('help');
    else if (k === 'c' && mode === 'bat') ui?.toggle('track');
    else if (k === 'ArrowLeft') { look.yaw += 0.12; look.userT = performance.now(); }
    else if (k === 'ArrowRight') { look.yaw -= 0.12; look.userT = performance.now(); }
    else if (k === 'ArrowUp') { look.pitch = clamp(look.pitch + 0.08, -1.2, 1.2); look.userT = performance.now(); }
    else if (k === 'ArrowDown') { look.pitch = clamp(look.pitch - 0.08, -1.2, 1.2); look.userT = performance.now(); }
    else if (KEYSTROKE[k] && mode === 'bat' && !e.repeat) {
      const [kind, aim] = KEYSTROKE[k];
      const stroke = { kind, aim, power: kind === 'defence' ? 0.2 : 0.85, loft: e.shiftKey ? 0.9 : 0 };
      if (playStroke(stroke, 0.12)) flashStroke(stroke);
    } else if (['w', 'Tab', 'm', 'j', 'u', 'g', 'v', 'b', 'n', 'l', 'k', 'i', 't', 'y', '7', '8', '9', '0'].includes(k)) used = true; // swallow world keys
    else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  const onKeyUp = (e) => { if (active) e.stopImmediatePropagation(); };

  const drag = { id: null, x: 0, y: 0, t: 0, sx: 0, sy: 0, st: 0, samples: [] };
  function onPointerDown(e) {
    if (!active) return;
    if (replay.on) { stopReplay(); e.stopImmediatePropagation(); return; }
    drag.id = e.pointerId; drag.x = drag.sx = e.clientX; drag.y = drag.sy = e.clientY; drag.t = drag.st = performance.now();
    look.dragging = true; look.userT = performance.now();
    viewer.canvas.setPointerCapture?.(e.pointerId);
    e.stopImmediatePropagation(); e.preventDefault();
  }
  function onPointerMove(e) {
    if (!active || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY; drag.t = performance.now();
    const ballLive = M.phase === 'live' || (M.phase === 'runup' && M.simT > (M.plan?.tR ?? 0) - 0.5);
    const fast = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) / Math.max(1, drag.t - drag.st);
    if (camId === 'orbit') orbitA -= dx * 0.005;
    else if (!(ballLive && mode === 'bat' && fast > 0.9)) {
      const k = (viewer.camera.fov * D2R) / Math.max(200, viewer.canvas.clientHeight);
      look.yaw += dx * k; look.pitch = clamp(look.pitch + dy * k, -1.2, 1.2);
    }
    look.userT = performance.now();
    e.stopImmediatePropagation();
  }
  function onPointerUp(e) {
    if (!active || drag.id !== e.pointerId) return;
    drag.id = null; look.dragging = false;
    const dt = Math.max(1, performance.now() - drag.st);
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    const speed = Math.hypot(dx, dy) / dt;          // px / ms
    const ballLive = M.phase === 'live' || (M.phase === 'runup' && M.simT > (M.plan?.tR ?? 0) - 0.5);
    if (mode === 'bat' && ballLive && (speed > 0.9 || dt < 220 && Math.hypot(dx, dy) < 12)) {
      // a fast swipe: direction picks the stroke (screen right = the batter's off side for a right-hander)
      const sw = { side: Math.abs(dx) > 30 ? Math.sign(dx) : 0, dx: dx / 400, dy: dy / 400, cross: Math.abs(dx) > Math.abs(dy) * 1.5, power: clamp(speed / 3, 0.3, 1), loft: dy < -40 ? 0.8 : 0, kind: Math.hypot(dx, dy) < 12 ? 'drive' : Math.abs(dx) > Math.abs(dy) * 1.5 ? 'cross' : 'drive' };
      const stroke = swingToStroke(sw, settings.hand);
      if (playStroke(stroke, 0.05)) flashStroke(stroke);
    }
    viewer.canvas.releasePointerCapture?.(e.pointerId);
    e.stopImmediatePropagation();
  }
  function onWheel(e) {
    if (!active) return;
    if (camId === 'orbit') orbitA -= e.deltaY * 0.002;
    else { look.yaw -= e.deltaY * 0.0022; look.userT = performance.now(); }
    e.preventDefault(); e.stopImmediatePropagation();
  }
  function onVisibility() { if (document.hidden && cam?.on) cameraOff('The camera turned off when you left the tab.'); }

  // =================================================================================================================
  // Enter / exit
  // =================================================================================================================
  let ui = null;
  const saved = { avatars: [], uiHidden: false };
  async function enter(m = 'bat') {
    if (active || entering) return;
    entering = true;
    mode = m === 'tour' ? 'tour' : 'bat';
    try {
      // take the camera like the cinema does
      if (lc.isInteractiveActive?.()) lc.exitAllInteractive?.();
      if (viewer.mode === 'walk') viewer.leaveWalk?.();
      viewer.mode = 'solid';
      viewer.focus = false; viewer.sideView = false; viewer.fitHeld = null; viewer.zoomAnim = null;
      if (viewer.controls) viewer.controls.enabled = false;
      savedCam.near = viewer.camera.near; savedCam.fov = viewer.camera.fov;
      ui = createCricketUI(viewer, {
        onExit: () => exit(), onCamera: (id) => setCam(id), onSetting: (k, v) => setSetting(k, v), onReplay: () => { if ((M.phase === 'between' || M.phase === 'over') && G?.recN) startReplay(); },
        onReplaySkip: () => replay.on && stopReplay(), onNewMatch: () => newMatch(), onCameraOn: (k) => cameraOn(k), onCameraOff: () => cameraOff(), onCalibrate: () => startCalibration(),
      });
      ui?.setLoading(true, mode === 'tour' ? 'Opening the ground…' : 'Walking out to the middle…');
      ui?.setSettings(settings);
      ui?.setMode(mode);
      city.modules?.ui?.setHidden?.(true);
      city.modules?.gameplay?.setHudHidden?.(true);
      for (const a of lc.avatars || [lc.avatar]) if (a?.group) { saved.avatars.push([a.group, a.group.visible]); a.group.visible = false; }
      await new Promise((r) => requestAnimationFrame(() => r()));
      G = build();
      G.batFrom = makeBatPose();
      M.auto = mode === 'tour';
      active = true;
      resetStumps();
      hideStaticStumps(true);
      newMatch();
      setupField();
      startDelivery();
      M.phase = 'between'; M.betweenT = 1.6;
      setCam(mode === 'tour' ? 'broadcast' : 'pov');
      // place everyone once, then compile every program before the first frame is seen
      poseFigures(0, 0.016);
      driveCamera(0.016);
      const r = viewer.renderer;
      try {
        if (r?.compileAsync) await r.compileAsync(G.root, viewer.camera, viewer.scene);
        else r?.compile?.(G.root, viewer.camera, viewer.scene);
      } catch (err) { console.warn('[cricket] prewarm compile failed', err); }
      ui?.setLoading(false);
      ui?.toast(mode === 'tour' ? 'Stadium tour' : 'Take guard', mode === 'tour' ? 'Cameras 1–6 · O orbit · drag to look' : 'Space to drive · drag to look · H for help', 2600);
      setTrackUI(null);
      city.emit?.('cricket', { active: true, mode });
    } catch (err) {
      console.error('[cricket] failed to start', err);
      exit();
    } finally { entering = false; }
  }

  function exit() {
    if (!active && !G && !ui) return;
    active = false;
    cameraOff();
    replay.on = false;
    hideStaticStumps(false);
    restoreScoreboard();
    destroy();
    ui?.dispose(); ui = null;
    for (const [g, v] of saved.avatars) g.visible = v;
    saved.avatars.length = 0;
    city.modules?.ui?.setHidden?.(Boolean(city.cleanCinema));
    city.modules?.gameplay?.setHudHidden?.(Boolean(city.cleanCinema));
    const cam = viewer.camera;
    cam.near = savedCam.near; cam.fov = savedCam.fov; cam.updateProjectionMatrix();
    const ctl = viewer.controls;
    if (ctl) {
      ctl.enabled = true;
      cam.getWorldDirection(_v);
      ctl.target.copy(cam.position).addScaledVector(_v, 24);
      ctl.update();
    }
    viewer.settle = performance.now(); viewer.dirty = true;
    M.phase = 'idle';
    city.emit?.('cricket', { active: false });
  }

  function setSetting(k, v) {
    if (!(k in DEFAULTS)) return;
    settings[k] = v; saveSettings();
    if (k === 'format') newMatch();
    if (k === 'hand' && G) { setupField(); }
  }

  // listeners live for the module's lifetime but do nothing while the mode is off
  const canvas = viewer.canvas;
  const L = [];
  const on = (t, e, f, o) => { t?.addEventListener(e, f, o); L.push([t, e, f, o]); };
  on(window, 'keydown', onKey, true);
  on(window, 'keyup', onKeyUp, true);
  on(canvas, 'pointerdown', onPointerDown, true);
  on(canvas, 'pointermove', onPointerMove, true);
  on(canvas, 'pointerup', onPointerUp, true);
  on(canvas, 'pointercancel', onPointerUp, true);
  on(canvas, 'wheel', onWheel, { capture: true, passive: false });
  on(document, 'visibilitychange', onVisibility);

  // =================================================================================================================
  // Module
  // =================================================================================================================
  const gate = [pav[0] + 7, pav[1] + 9, Z];
  const interactables = [
    { id: 'cricket-bat', pos: [OX + 1.2, OY, Z], radius: 6, label: 'Bat at Himshikhar', priority: 0.5, enabled: () => !active && !entering, onUse: () => enter('bat') },
    { id: 'cricket-gate', pos: gate, radius: 5, label: 'Bat at Himshikhar', priority: 0.2, enabled: () => !active && !entering, onUse: () => enter('bat') },
    { id: 'cricket-tour', pos: [pav[0] - 4, pav[1] + 7, Z], radius: 4, label: 'Watch a spell from the pavilion', priority: 0.1, enabled: () => !active && !entering, onUse: () => enter('tour') },
  ];

  let frames = 0;
  return {
    group,
    interactables,
    enter, exit,
    get active() { return active; },
    update(dt, time) {
      if (!active || !G) return;
      const realDt = Math.min(0.05, dt || 0.016);
      // ease the first-person look back to the bowler when he starts in (unless the player is looking around)
      if (camId === 'pov' && M.phase === 'runup' && performance.now() - look.userT > 1200) {
        const k = Math.min(1, realDt * 2.5);
        look.yaw -= wrapAngle(look.yaw) * k; look.pitch -= look.pitch * k;
        look.yaw = wrapAngle(look.yaw);
      }
      if (camId === 'orbit' && !drag.id) orbitA += realDt * 0.06;
      if (replay.on) { stepReplay(realDt); driveCamera(realDt); return; }
      if (!M.paused) {
        simulate(realDt);
        poseFigures(time, realDt * (M.phase === 'live' || M.phase === 'inplay' ? M.scale : 1));
        if (M.live && G.recN < REC_FRAMES && M.simT >= (M.plan?.tR ?? 0) - 1.0) record();
      }
      // the tour's auto-director cycles cameras between balls
      if (mode === 'tour' && M.phase === 'between' && M.betweenT < 0.2 && !M.directed && camId !== 'orbit') {
        M.directed = true;
        setCam(['broadcast', 'side', 'pov', 'stump', 'broadcast', 'aerial', 'pavilion'][(M.ballNo + 1) % 7]);
      }
      if (M.phase === 'runup') M.directed = false;
      driveCamera(realDt);
      frames++;
    },
    telemetry() {
      if (!active || !G) return { active: false };
      const st = M.match;
      return {
        active, mode, phase: M.phase, camera: camId, ball: M.ballNo, type: M.type, speedKmh: Math.round(M.speedKmh), shot: M.shotName,
        timing: M.timing == null ? null : +M.timing.toFixed(2), score: `${st.runs}/${st.wickets}`, overs: oversText(st.balls),
        tracking: trackingMode, trackingOk: tracked.ok, figures: G.figures.length, frames, scale: +M.scale.toFixed(2),
      };
    },
    /** Test / automation hooks (headless verification). */
    debug: {
      M, settings, get G() { return G; }, playStroke, setCam, startReplay, stopReplay, newMatch, setSetting,
      jump(t) { M.simT = t; }, head, look,
      poseAt(t) { M.simT = t; poseFigures(0, 0.016); },
      get ui() { return ui; }, cameraOn, cameraOff, startCalibration, visionLog,
      get tracking() { return { mode: trackingMode, on: Boolean(cam?.on), ok: tracked.ok, head: { ...head }, calib: calib.stage }; },
    },
    dispose() {
      exit();
      for (const [t, e, f, o] of L) t?.removeEventListener(e, f, o);
      L.length = 0;
      group.removeFromParent();
    },
  };
}
